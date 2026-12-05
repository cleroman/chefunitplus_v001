import {describe,it,expect,vi} from 'vitest';
vi.hoisted(()=>{
 Object.assign(process.env,{NODE_ENV:'test',APP_ORIGIN:'https://localhost',DATABASE_URL:'postgres://x:x@localhost/x',REDIS_URL:'redis://localhost',MFA_ENCRYPTION_KEY:'1'.repeat(64),TOKEN_PEPPER:'2'.repeat(64),SMTP_HOST:'localhost',SMTP_FROM:'a@example.test',S3_ENDPOINT:'https://storage.localhost',S3_BROWSER_ENDPOINT:'https://storage.localhost',S3_REGION:'us-east-1',S3_BUCKET:'test',S3_ACCESS_KEY:'test',S3_SECRET_KEY:'test',CLAMAV_HOST:'localhost',PAYMENT_RECIPIENT_NAME:'Test',PAYMENT_RECIPIENT_NUMBER:'Test'});
});
vi.mock('../src/limits.js',()=>({limit:()=> (_req:any,_res:any,next:any)=>next()}));
import {csrf,roles,dpgReadOnly,requireReady} from '../src/session.js';
import {magic} from '../src/files.js';
function run(fn:any,overrides:any={}){const next=vi.fn();const req={method:'POST',path:'/payments',session:{csrf:'secret'},user:{role:'dpg',mfa_enabled:true},get:(n:string)=>n==='origin'?'https://localhost':'secret',...overrides};fn(req,{},next);return next.mock.calls[0]?.[0];}
describe('Autorisations',()=>{
 it('refuse le DPG sur une écriture métier',()=>expect(run(dpgReadOnly)?.status).toBe(403));
 it('autorise la lecture DPG',()=>expect(run(dpgReadOnly,{method:'GET'})).toBeUndefined());
 it('autorise uniquement la validation de rapport explicitement listée',()=>expect(run(dpgReadOnly,{path:'/reports/11111111-1111-4111-8111-111111111111/validate'})).toBeUndefined());
 it('ne confond pas une route avec un préfixe',()=>expect(run(dpgReadOnly,{path:'/reports/11111111-1111-4111-8111-111111111111/validate/evil'})?.status).toBe(403));
 it('refuse un rôle non autorisé',()=>expect(run(roles('admin'))?.status).toBe(403));
 it('autorise un rôle listé',()=>expect(run(roles('dpg'))).toBeUndefined());
 it('refuse un DP sans MFA',()=>expect(run(requireReady,{user:{role:'dp',mfa_enabled:false}})?.status).toBe(403));
 it('refuse un DP sans second facteur validé',()=>expect(run(requireReady,{user:{role:'dp',mfa_enabled:true}})?.status).toBe(403));
 it('autorise un DP avec second facteur',()=>expect(run(requireReady,{user:{role:'dp',mfa_enabled:true},session:{mfa:true}})).toBeUndefined());
 it('autorise un apprenant sans obligation MFA',()=>expect(run(requireReady,{user:{role:'learner'}})).toBeUndefined());
});
describe('CSRF',()=>{
 it('accepte origine et jeton liés à la session',()=>expect(run(csrf)).toBeUndefined());
 it('refuse une origine différente',()=>expect(run(csrf,{get:(n:string)=>n==='origin'?'https://evil.test':'secret'})?.status).toBe(403));
 it('refuse un jeton différent',()=>expect(run(csrf,{get:(n:string)=>n==='origin'?'https://localhost':'other'})?.status).toBe(403));
 it('refuse une origine absente',()=>expect(run(csrf,{get:()=>undefined})?.status).toBe(403));
 it('n’impose pas de jeton sur GET',()=>expect(run(csrf,{method:'GET',get:()=>undefined})).toBeUndefined());
});
describe('Contrôle des signatures de fichier',()=>{
 it('accepte la signature PDF',()=>expect(magic(Buffer.from('%PDF-1.7'),'application/pdf')).toBe(true));
 it('refuse un exécutable renommé PDF',()=>expect(magic(Buffer.from('MZmalware'),'application/pdf')).toBe(false));
 it('accepte PNG et JPEG',()=>{expect(magic(Buffer.from([137,80,78,71,13,10,26,10]),'image/png')).toBe(true);expect(magic(Buffer.from([255,216,255]),'image/jpeg')).toBe(true);});
 it('refuse les formats non autorisés',()=>expect(magic(Buffer.from('<html>'),'text/html')).toBe(false));
});
