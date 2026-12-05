import { Router } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import { authenticator } from 'otplib';
import { randomInt } from 'node:crypto';
import QRCode from 'qrcode';
import { pool,transaction } from './db.js';
import { config } from './config.js';
import { digest,randomToken,encrypt,decrypt } from './crypto.js';
import { requireAuth,requireReady,rotate,save,redis,cookieName,options,revokeUser } from './session.js';
import { limit } from './limits.js';
import { HttpError } from './errors.js';
import { sendMail } from './mail.js';
export const auth=Router();
const email=z.email().max(254).transform(s=>s.toLowerCase().trim());
// 15 caractères sans MFA, maximum 128 ; aucune règle de composition.
const password=z.string().min(15).max(128);
import { passwordAllowed } from './password.js';
const argonOptions={type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1};
const dummy=await argon2.hash(randomToken(),argonOptions);
auth.get('/csrf',(req,res)=>res.json({csrfToken:req.session.csrf}));
auth.get('/districts',async(_req,res)=>{res.json((await pool.query('SELECT id,name FROM districts ORDER BY name')).rows);});
auth.post('/register',limit('register',3,3600000),async(req,res)=>{
 const data=z.object({email,password,name:z.string().min(2).max(120),districtId:z.uuid(),level:z.enum(['RAS','professionnel']),consent:z.literal(true),legalVersion:z.literal('privacy-2026-12-v1')}).strict().parse(req.body);
 await passwordAllowed(data.password);
 // Un doublon conserve la réponse générique et reçoit éventuellement un mail de rappel hors bande.
 const hash=await argon2.hash(data.password,argonOptions);
 const client=await pool.connect();try{await client.query('BEGIN');
 const result=await client.query(`INSERT INTO users(email,password_hash,name,district_id,level,status) VALUES($1,$2,$3,$4,$5,'pending') ON CONFLICT(email) DO NOTHING RETURNING id`,[data.email,hash,data.name,data.districtId,data.level]);
 const id=result.rows[0]?.id;if(id){await client.query('INSERT INTO user_consents(user_id,legal_version,accepted_at) VALUES($1,$2,now())',[id,data.legalVersion]);
 const code=String(randomInt(100000,1000000));await client.query(`INSERT INTO email_codes(user_id,purpose,code_hash,expires_at) VALUES($1,'email',$2,now()+interval '15 minutes')`,[id,digest(id+':email:'+code,config.TOKEN_PEPPER)]);
 await sendMail(data.email,'Confirmez votre adresse email','Votre code Chefuniteplus : '+code+' (15 minutes, 3 essais).');}
 await client.query('COMMIT');res.status(202).json({message:'Si cette adresse peut être inscrite, un email de confirmation a été envoyé.'});
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
});
auth.post('/verify-email',limit('verify-email',10,900000),async(req,res)=>{
 const d=z.object({email,code:z.string().regex(/^\d{6}$/)}).strict().parse(req.body);const c=await pool.connect();try{await c.query('BEGIN');
 const {rows}=await c.query(`SELECT u.id,u.level,e.id AS code_id,e.code_hash,e.attempts,e.expires_at FROM users u JOIN email_codes e ON e.user_id=u.id WHERE u.email=$1 AND e.purpose='email' AND e.used_at IS NULL ORDER BY e.created_at DESC LIMIT 1 FOR UPDATE OF e`,[d.email]);
 const row=rows[0];if(!row||row.attempts>=3||new Date(row.expires_at).getTime()<Date.now())throw new HttpError(400,'Code invalide ou expiré');
 await c.query('UPDATE email_codes SET attempts=attempts+1 WHERE id=$1',[row.code_id]);
 if(row.code_hash!==digest(row.id+':email:'+d.code,config.TOKEN_PEPPER)){await c.query('COMMIT');throw new HttpError(400,'Code invalide ou expiré');}
 await c.query('UPDATE email_codes SET used_at=now() WHERE id=$1',[row.code_id]);
 await c.query(`UPDATE users SET email_verified=true,status=CASE WHEN level='RAS' THEN 'active' ELSE 'pending' END WHERE id=$1`,[row.id]);
 await c.query('COMMIT');res.json({message:'Adresse confirmée'});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
auth.post('/login',limit('login-ip',20,900000),limit('login-account',5,900000,true),async(req,res)=>{
 const d=z.object({email,password:z.string().max(128)}).strict().parse(req.body);
 const {rows}=await pool.query("SELECT * FROM users WHERE email=$1 AND status NOT IN ('deleted','suspended')",[d.email]);const u=rows[0];
 const valid=await argon2.verify(u?.password_hash??dummy,d.password);
 console.log(JSON.stringify({event:'login',success:!!(u&&valid&&u.email_verified),account:digest(d.email,config.TOKEN_PEPPER),ip:req.ip,at:new Date().toISOString()}));
 if(!u||!valid||!u.email_verified)throw new HttpError(401,'Identifiants invalides');
 if(u.mfa_enabled){await rotate(req,res,{pending:u.id});res.json({requires2fa:true});return;}
 await rotate(req,res,{userId:u.id});res.json({requires2fa:false,setup2fa:['admin','dp','dpg'].includes(u.role)});
});
auth.post('/login/2fa',limit('2fa-ip',10,900000),async(req,res)=>{
 const d=z.object({code:z.string().min(6).max(80)}).strict().parse(req.body);const id=req.session.pending;
 if(!id||Date.now()-req.session.created>300000)throw new HttpError(401,'Connexion expirée');
 const count=Number(await redis.get('mfa-attempt:'+id)??0);if(count>=5)throw new HttpError(429,'Réessayez dans 15 minutes');
 const n=await redis.incr('mfa-attempt:'+id);if(n===1)await redis.expire('mfa-attempt:'+id,900);
 const {rows}=await pool.query('SELECT mfa_secret FROM users WHERE id=$1 AND mfa_enabled=true',[id]);if(!rows[0])throw new HttpError(401,'Identifiants invalides');
 authenticator.options={step:30,window:1};let valid=/^\d{6}$/.test(d.code)&&authenticator.check(d.code,decrypt(rows[0].mfa_secret,config.MFA_ENCRYPTION_KEY));
 if(valid){valid=(await redis.set('mfa-replay:'+id+':'+digest(d.code,config.TOKEN_PEPPER),'1',{NX:true,EX:120}))==='OK';}
 if(!valid){const r=await pool.query('DELETE FROM recovery_codes WHERE user_id=$1 AND code_hash=$2 RETURNING user_id',[id,digest(d.code,config.TOKEN_PEPPER)]);valid=!!r.rowCount;}
 if(!valid)throw new HttpError(401,'Identifiants invalides');await redis.del('mfa-attempt:'+id);await rotate(req,res,{userId:id,mfa:true});res.json({message:'Connecté'});
});
auth.post('/logout',requireAuth,async(req,res)=>{await redis.del(req.sessionKey);res.clearCookie(cookieName,{...options,maxAge:undefined});res.json({message:'Déconnecté'});});
auth.get('/me',requireAuth,(req,res)=>{res.json({...req.user,setup2fa:['admin','dp','dpg'].includes(req.user.role)&&!req.user.mfa_enabled});});
auth.post('/2fa/setup',requireAuth,async(req,res)=>{
 if(req.user.mfa_enabled)throw new HttpError(409,'2FA déjà activée');
 const secret=authenticator.generateSecret();req.session.pending=encrypt(secret,config.MFA_ENCRYPTION_KEY);await save(req);
 const uri=authenticator.keyuri(req.user.email,'Chefuniteplus',secret);res.json({secret,uri});
});
auth.get('/2fa/qr',requireAuth,async(req,res)=>{if(req.user.mfa_enabled||!req.session.pending)throw new HttpError(404,'Introuvable');const secret=decrypt(req.session.pending,config.MFA_ENCRYPTION_KEY);res.type('png').send(await QRCode.toBuffer(authenticator.keyuri(req.user.email,'Chefuniteplus',secret)));});
auth.post('/2fa/confirm',requireAuth,limit('mfa-confirm',5,900000),async(req,res)=>{
 const d=z.object({code:z.string().regex(/^\d{6}$/)}).strict().parse(req.body);
 if(!req.session.pending||req.user.mfa_enabled)throw new HttpError(400,'Configuration invalide');authenticator.options={step:30,window:1};
 if(!authenticator.check(d.code,decrypt(req.session.pending,config.MFA_ENCRYPTION_KEY)))throw new HttpError(400,'Code invalide');
 const codes=Array.from({length:10},()=>randomToken());await transaction(req.user,async c=>{
 await c.query('UPDATE users SET mfa_secret=$1,mfa_enabled=true WHERE id=$2',[req.session.pending,req.user.id]);
 for(const code of codes)await c.query('INSERT INTO recovery_codes(user_id,code_hash) VALUES($1,$2)',[req.user.id,digest(code,config.TOKEN_PEPPER)]);
 });await revokeUser(req.user.id);await rotate(req,res,{userId:req.user.id,mfa:true});res.json({recoveryCodes:codes});
});
auth.post('/forgot-password',limit('forgot-ip',10,3600000),limit('forgot-email',3,3600000,true),async(req,res)=>{
 const d=z.object({email}).strict().parse(req.body);const {rows}=await pool.query("SELECT id FROM users WHERE email=$1 AND status NOT IN ('deleted','suspended')",[d.email]);
 if(rows[0]){const token=randomToken();await pool.query('DELETE FROM password_resets WHERE user_id=$1',[rows[0].id]);await pool.query("INSERT INTO password_resets(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '15 minutes')",[rows[0].id,digest(token,config.TOKEN_PEPPER)]);
 try{await sendMail(d.email,'Réinitialisation du mot de passe',`Ouvrez ${config.APP_ORIGIN}/ puis utilisez « Réinitialiser » avec ce jeton : ${token}. Valide 15 minutes.`);}catch{console.error(JSON.stringify({event:'mail_failed'}));}}
 res.json({message:'Si un compte existe, un email a été envoyé'});
});
auth.post('/reset-password',limit('reset',5,900000),async(req,res)=>{
 const d=z.object({token:z.string().min(40).max(80),password}).strict().parse(req.body);await passwordAllowed(d.password);const hash=await argon2.hash(d.password,argonOptions);const c=await pool.connect();let id:string;
 try{await c.query('BEGIN');const {rows}=await c.query('DELETE FROM password_resets WHERE token_hash=$1 AND expires_at>now() RETURNING user_id',[digest(d.token,config.TOKEN_PEPPER)]);if(!rows[0])throw new HttpError(400,'Jeton invalide ou expiré');id=rows[0].user_id;await c.query('UPDATE users SET password_hash=$1 WHERE id=$2',[hash,id]);await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 await revokeUser(id);res.json({message:'Mot de passe modifié. Reconnectez-vous.'});
});
auth.get('/profile/export',requireAuth,requireReady,async(req,res)=>{const data=await transaction(req.user,async c=>({profile:req.user,registration:(await c.query('SELECT step,data,updated_at FROM registration_drafts WHERE user_id=$1',[req.user.id])).rows[0]??null,files:(await c.query('SELECT id,mime,size,status,created_at FROM files WHERE user_id=$1',[req.user.id])).rows,professionalReview:(await c.query('SELECT status,reviewed_at FROM professional_reviews WHERE user_id=$1',[req.user.id])).rows[0]??null,deletionRequests:(await c.query('SELECT requested_at,status FROM deletion_requests WHERE user_id=$1',[req.user.id])).rows,consents:(await c.query('SELECT legal_version,accepted_at FROM user_consents WHERE user_id=$1',[req.user.id])).rows,enrollments:(await c.query('SELECT id,formation_id,status,created_at FROM enrollments WHERE user_id=$1',[req.user.id])).rows,payments:(await c.query('SELECT id,enrollment_id,amount,currency,status,created_at FROM payments WHERE user_id=$1',[req.user.id])).rows,attendance:(await c.query('SELECT module_id,scanned_at FROM attendance WHERE user_id=$1',[req.user.id])).rows}));res.attachment('mes-donnees.json').json(data);});
auth.patch('/profile',requireAuth,requireReady,async(req,res)=>{const d=z.object({name:z.string().min(2).max(120)}).strict().parse(req.body);await transaction(req.user,c=>c.query('UPDATE users SET name=$1 WHERE id=$2',[d.name,req.user.id]));res.json({message:'Profil modifié'});});
auth.post('/profile/deletion-request',requireAuth,requireReady,async(req,res)=>{await transaction(req.user,c=>c.query('INSERT INTO deletion_requests(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING',[req.user.id]));res.status(202).json({message:'Demande enregistrée ; traitement après vérification des obligations de conservation.'});});
