import pg from 'pg';
import { config } from './config.js';
export const pool=new pg.Pool({connectionString:config.DATABASE_URL,ssl:config.DB_TLS==='true'?{rejectUnauthorized:true}:false,max:10});
export type Actor={id:string;role:string;district_id:string|null};
export async function transaction<T>(actor:Actor,fn:(client:pg.PoolClient)=>Promise<T>):Promise<T>{
 const client=await pool.connect();try{
 await client.query('BEGIN');
 await client.query("SELECT set_config('app.user_id',$1,true),set_config('app.role',$2,true),set_config('app.district_id',$3,true)",[actor.id,actor.role,actor.district_id??'']);
 const result=await fn(client);await client.query('COMMIT');return result;
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
