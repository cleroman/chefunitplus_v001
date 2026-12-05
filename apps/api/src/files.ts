import { Router } from 'express';import { z } from 'zod';import net from 'node:net';
import { S3Client,GetObjectCommand,HeadObjectCommand,CopyObjectCommand,DeleteObjectCommand } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from './config.js';import { transaction } from './db.js';import { randomToken } from './crypto.js';import { HttpError } from './errors.js';import { limit } from './limits.js';
const opts={region:config.S3_REGION,forcePathStyle:true,credentials:{accessKeyId:config.S3_ACCESS_KEY,secretAccessKey:config.S3_SECRET_KEY}};
const s3=new S3Client({...opts,endpoint:config.S3_ENDPOINT});const browser=new S3Client({...opts,endpoint:config.S3_BROWSER_ENDPOINT});
export function magic(buffer:Buffer,mime:string){if(mime==='application/pdf')return buffer.subarray(0,5).toString()==='%PDF-';if(mime==='image/png')return buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));if(mime==='image/jpeg')return buffer[0]===255&&buffer[1]===216&&buffer[2]===255;return false;}
async function antivirus(data:Buffer){await new Promise<void>((resolve,reject)=>{
 const socket=net.createConnection({host:config.CLAMAV_HOST,port:config.CLAMAV_PORT});let result='';let finished=false;
 const finish=(err?:Error)=>{if(finished)return;finished=true;socket.destroy();err?reject(err):resolve();};
 socket.setTimeout(30000,()=>finish(new Error('Scan expiré')));socket.on('error',()=>finish(new Error('Scan indisponible')));
 socket.on('connect',()=>{socket.write(Buffer.from('zINSTREAM\0'));for(let n=0;n<data.length;n+=65536){const chunk=data.subarray(n,n+65536);const len=Buffer.alloc(4);len.writeUInt32BE(chunk.length);socket.write(len);socket.write(chunk);}socket.write(Buffer.alloc(4));});
 socket.on('data',chunk=>{result+=chunk.toString();if(result.includes('\0'))finish(result.includes(': OK')?undefined:new Error('Fichier rejeté'));});socket.on('end',()=>finish(new Error('Scan incomplet')));
 });}
export const files=Router();
files.post('/files/presign',limit('uploads',20,3600000),async(req,res)=>{
 const d=z.object({mime:z.enum(['application/pdf','image/png','image/jpeg']),size:z.number().int().positive().max(5*1024*1024)}).strict().parse(req.body);if(d.mime!=='application/pdf'&&d.size>3*1024*1024)throw new HttpError(400,'Image trop volumineuse');
 const key='quarantine/'+req.user.id+'/'+randomToken();const post=await createPresignedPost(browser,{Bucket:config.S3_BUCKET,Key:key,Expires:900,Fields:{'Content-Type':d.mime},Conditions:[['content-length-range',1,d.size],['eq','$Content-Type',d.mime]]});
 const f=await transaction(req.user,async c=>(await c.query('INSERT INTO files(user_id,object_key,mime,size) VALUES($1,$2,$3,$4) RETURNING id',[req.user.id,key,d.mime,d.size])).rows[0]);res.json({fileId:f.id,...post});
});
files.post('/files/:id/finalize',limit('scan',10,3600000),async(req,res)=>{
 const id=z.uuid().parse(req.params.id);const f=await transaction(req.user,async c=>(await c.query("SELECT * FROM files WHERE id=$1 AND user_id=$2 AND status='quarantine'",[id,req.user.id])).rows[0]);if(!f)throw new HttpError(404,'Ressource introuvable');
 const head=await s3.send(new HeadObjectCommand({Bucket:config.S3_BUCKET,Key:f.object_key}));if(head.ContentLength!==f.size)throw new HttpError(400,'Taille incorrecte');
 const object=await s3.send(new GetObjectCommand({Bucket:config.S3_BUCKET,Key:f.object_key,IfMatch:head.ETag}));const data=Buffer.from(await object.Body!.transformToByteArray());
 try{if(data.length!==f.size||!magic(data,f.mime))throw new Error('Type incorrect');await antivirus(data);}catch{await transaction(req.user,c=>c.query("UPDATE files SET status='rejected' WHERE id=$1",[id]));await s3.send(new DeleteObjectCommand({Bucket:config.S3_BUCKET,Key:f.object_key}));throw new HttpError(422,'Fichier rejeté ou contrôle antivirus indisponible. Renouvelez l’envoi.');}
 const clean='private/'+req.user.id+'/'+randomToken();await s3.send(new CopyObjectCommand({Bucket:config.S3_BUCKET,Key:clean,CopySource:config.S3_BUCKET+'/'+f.object_key,CopySourceIfMatch:head.ETag,ContentType:f.mime,MetadataDirective:'REPLACE'}));
 await transaction(req.user,c=>c.query("UPDATE files SET status='clean',object_key=$1 WHERE id=$2",[clean,id]));await s3.send(new DeleteObjectCommand({Bucket:config.S3_BUCKET,Key:f.object_key}));res.json({message:'Fichier vérifié',fileId:id});
});
files.get('/files/:id/download',async(req,res)=>{
 const id=z.uuid().parse(req.params.id);const f=await transaction(req.user,async c=>(await c.query(`SELECT f.* FROM files f WHERE f.id=$1 AND f.status='clean' AND (f.user_id=$2 OR $3='admin' OR ($3='dp' AND EXISTS(SELECT 1 FROM professional_reviews r JOIN users u ON u.id=r.user_id WHERE r.file_id=f.id AND u.district_id=$4)) OR EXISTS(SELECT 1 FROM formations t WHERE t.syllabus_id=f.id))`,[id,req.user.id,req.user.role,req.user.district_id])).rows[0]);
 if(!f)throw new HttpError(404,'Ressource introuvable');res.json({url:await getSignedUrl(browser,new GetObjectCommand({Bucket:config.S3_BUCKET,Key:f.object_key,ResponseContentDisposition:'attachment'}),{expiresIn:900})});
});
