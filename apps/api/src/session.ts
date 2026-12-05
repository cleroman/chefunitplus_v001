import type { Request,Response,NextFunction } from 'express';
import { createClient } from 'redis';
import { config } from './config.js';
import { randomToken,digest,equal } from './crypto.js';
import { pool } from './db.js';
import { HttpError } from './errors.js';
export const redis=createClient({url:config.REDIS_URL});
let connection:ReturnType<typeof redis.connect>|undefined;
export async function connectRedis(){if(redis.isReady)return;if(!connection)connection=redis.connect();await connection;}
redis.on('error',()=>console.error(JSON.stringify({event:'redis_error'})));
export interface User {id:string;email:string;name:string;role:'admin'|'dpg'|'dp'|'trainer'|'learner';district_id:string|null;level:string;status:string;mfa_enabled:boolean;}
export interface Session{userId?:string;csrf:string;created:number;mfa:boolean;pending?:string;}
declare global { namespace Express { interface Request {session:Session; sessionKey:string; user:User;} } }
export const cookieName='__Host-cup_session';
export const options={httpOnly:true,secure:true,sameSite:'lax' as const,path:'/',maxAge:3600000};
const key=(token:string)=>'session:'+digest(token,config.TOKEN_PEPPER);
export async function save(req:Request){await redis.set(req.sessionKey,JSON.stringify(req.session),{EX:3600});}
export async function rotate(req:Request,res:Response,data:Partial<Session>={}){
 if(req.sessionKey)await redis.del(req.sessionKey);
 const token=randomToken();req.sessionKey=key(token);req.session={csrf:randomToken(),created:Date.now(),mfa:false,...data};await save(req);res.cookie(cookieName,token,options);
}
export async function loadSession(req:Request,res:Response,next:NextFunction){try{
 const token=req.cookies[cookieName];const raw=typeof token==='string'&&token.length<100?await redis.get(key(token)):null;
 if(raw){req.session=JSON.parse(raw);req.sessionKey=key(token);if(Date.now()-req.session.created>12*3600000){await rotate(req,res);}else{await redis.expire(req.sessionKey,3600);res.cookie(cookieName,token,options);}}
 else await rotate(req,res);
 next();}catch(e){next(e);}}
export function csrf(req:Request,_res:Response,next:NextFunction){
 if(['GET','HEAD','OPTIONS'].includes(req.method)){next();return;}
 if(req.get('origin')!==config.APP_ORIGIN||!equal(req.get('x-csrf-token')??'',req.session.csrf)){next(new HttpError(403,'Accès refusé'));return;}next();
}
export async function requireAuth(req:Request,_res:Response,next:NextFunction){try{
 if(!req.session.userId)throw new HttpError(401,'Authentification requise');
 const {rows}=await pool.query("SELECT id,email,name,role,district_id,level,status,mfa_enabled FROM users WHERE id=$1 AND status NOT IN ($2,'suspended')",[req.session.userId,'deleted']);
 if(!rows[0])throw new HttpError(401,'Authentification requise');req.user=rows[0];next();
 }catch(e){next(e);}}
export function requireReady(req:Request,_res:Response,next:NextFunction){
 if(['admin','dpg','dp'].includes(req.user.role)&&(!req.user.mfa_enabled||!req.session.mfa)){next(new HttpError(403,'Configuration 2FA requise'));return;}next();
}
export function roles(...allowed:User['role'][]){return(req:Request,_res:Response,next:NextFunction)=>{if(!allowed.includes(req.user.role))next(new HttpError(403,'Accès refusé'));else next();};}
export function dpgReadOnly(req:Request,_res:Response,next:NextFunction){if(req.user.role==='dpg'&&!['GET','HEAD'].includes(req.method)&&!/^\/reports\/[0-9a-f-]{36}\/validate$/.test(req.path)){next(new HttpError(403,'Accès en lecture seule'));return;}next();}
export async function revokeUser(userId:string){for await(const keys of redis.scanIterator({MATCH:'session:*',COUNT:100})){for(const k of keys){const s=await redis.get(k);if(s&&JSON.parse(s).userId===userId)await redis.del(k);}}}
