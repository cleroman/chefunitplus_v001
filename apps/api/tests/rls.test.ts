import { PGlite } from '@electric-sql/pglite';import { readFile } from 'node:fs/promises';import {beforeAll,afterAll,it,expect,describe} from 'vitest';
const db=new PGlite();
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',DP='33333333-3333-4333-8333-333333333333',L='44444444-4444-4444-8444-444444444444',T='55555555-5555-4555-8555-555555555555',F1='66666666-6666-4666-8666-666666666666',F2='77777777-7777-4777-8777-777777777777',M='88888888-8888-4888-8888-888888888888',E='99999999-9999-4999-8999-999999999999';
beforeAll(async()=>{
 await db.exec('CREATE ROLE chefunite_owner;CREATE ROLE chefunite_app LOGIN NOSUPERUSER NOBYPASSRLS;CREATE ROLE chefunite_readonly;CREATE ROLE chefunite_audit;');
 // Même migration SQL. pgcrypto omis : gen_random_uuid natif disponible dans PostgreSQL/PGlite.
 const schema=await readFile(new URL('../db/001_schema.sql',import.meta.url),'utf8');await db.exec(schema.replace('CREATE EXTENSION IF NOT EXISTS pgcrypto;',''));
 await db.query('INSERT INTO districts(id,name) VALUES($1,\'District A\'),($2,\'District B\')',[A,B]);
 await db.query("INSERT INTO users(id,email,password_hash,name,role,district_id,status,email_verified) VALUES($1,'dp@test.test','hash','DP','dp',$4,'active',true),($2,'learner@test.test','hash','Learner','learner',$4,'active',true),($3,'trainer@test.test','hash','Trainer','trainer',$4,'active',true)",[DP,L,T,A]);
 await db.query("INSERT INTO formations(id,district_id,title,level,price,currency,published) VALUES($1,$3,'Formation A','RAS',100,'CDF',true),($2,$4,'Formation B','RAS',100,'CDF',false)",[F1,F2,A,B]);
 await db.query("INSERT INTO modules(id,formation_id,title,trainer_id,starts_at) VALUES($1,$2,'Module A',$3,now())",[M,F1,T]);
 await db.query('INSERT INTO enrollments(id,formation_id,user_id) VALUES($1,$2,$3)',[E,F1,L]);
},30000);
afterAll(()=>db.close());
async function actor(role:string,id:string,fn:()=>Promise<unknown>){await db.exec('BEGIN; SET LOCAL ROLE chefunite_app;');try{await db.query("SELECT set_config('app.role',$1,true),set_config('app.user_id',$2,true),set_config('app.district_id',$3,true)",[role,id,A]);return await fn();}finally{await db.exec('ROLLBACK');}}
describe('RLS PostgreSQL (moteur PGlite)',()=>{
 it('DP voit les formations de tous districts, ne modifie que le sien',async()=>actor('dp',DP,async()=>{expect((await db.query('SELECT id FROM formations')).rows).toHaveLength(2);expect((await db.query('UPDATE formations SET title=\'Forbidden\' WHERE id=$1 RETURNING id',[F2])).rows).toHaveLength(0);expect((await db.query('UPDATE formations SET title=\'Allowed\' WHERE id=$1 RETURNING id',[F1])).rows).toHaveLength(1);}));
 it('apprenant voit uniquement une formation publiée de son niveau',async()=>actor('learner',L,async()=>expect((await db.query('SELECT id FROM formations')).rows).toHaveLength(1)));
 it('DP ne peut insérer dans un autre district',async()=>expect(actor('dp',DP,()=>db.query("INSERT INTO formations(district_id,title,level,price,currency) VALUES($1,'Forbidden','RAS',1,'CDF')",[B]))).rejects.toThrow());
 it('DPG ne peut modifier les formations',async()=>actor('dpg',DP,async()=>expect((await db.query('UPDATE formations SET title=\'Denied\' RETURNING id')).rows).toHaveLength(0)));
 it('DPG voit les inscriptions',async()=>actor('dpg',DP,async()=>expect((await db.query('SELECT id FROM enrollments')).rows).toHaveLength(1)));
 it('apprenant ne peut déclarer un paiement pour autrui',async()=>expect(actor('learner',L,()=>db.query("INSERT INTO payments(enrollment_id,user_id,reference_hash,amount,currency) VALUES($1,$2,'hash',100,'CDF')",[E,DP]))).rejects.toThrow());
 it('apprenant peut déclarer son paiement',async()=>actor('learner',L,async()=>expect((await db.query("INSERT INTO payments(enrollment_id,user_id,reference_hash,amount,currency) VALUES($1,$2,'hash',100,'CDF') RETURNING id",[E,L])).rows).toHaveLength(1)));
 it('formateur peut pointer son module',async()=>actor('trainer',T,async()=>expect((await db.query('INSERT INTO attendance(module_id,user_id,scanned_by) VALUES($1,$2,$3) RETURNING id',[M,L,T])).rows).toHaveLength(1)));
 it('un autre formateur ne peut pointer ce module',async()=>expect(actor('trainer',DP,()=>db.query('INSERT INTO attendance(module_id,user_id,scanned_by) VALUES($1,$2,$3)',[M,L,DP]))).rejects.toThrow());
 it('un apprenant ne peut modifier son statut de paiement',async()=>actor('learner',L,async()=>expect((await db.query("UPDATE enrollments SET status='paid' WHERE id=$1 RETURNING id",[E])).rows).toHaveLength(0)));
 it('app ne peut écrire dans audit_log',async()=>expect(actor('admin',DP,()=>db.query("INSERT INTO audit_log(table_name,action) VALUES('test','INSERT')"))).rejects.toThrow());
 it('les secrets sont absents des traces',async()=>{const {rows}=await db.query<{after_data:any}>("SELECT after_data FROM audit_log WHERE table_name='users'");expect(rows.length).toBeGreaterThan(0);for(const r of rows){expect(r.after_data.password_hash).toBeUndefined();expect(r.after_data.email).toBeUndefined();expect(r.after_data.name).toBeUndefined();}});
 it('sans contexte utilisateur, aucune formation visible',async()=>{await db.exec('BEGIN;SET LOCAL ROLE chefunite_app');try{expect((await db.query('SELECT id FROM formations')).rows).toHaveLength(0);}finally{await db.exec('ROLLBACK');}});
});
