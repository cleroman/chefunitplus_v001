import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis,connectRedis } from './session.js';
import { digest } from './crypto.js';
import { config } from './config.js';
export const limit=(name:string,max:number,windowMs:number,byEmail=false)=>rateLimit({windowMs,limit:max,standardHeaders:'draft-8',legacyHeaders:false,
 store:new RedisStore({prefix:'limit:'+name+':',sendCommand:async(...args:string[])=>{await connectRedis();return redis.sendCommand(args);}}),
 ...(byEmail?{keyGenerator:(req)=>digest(String(req.body?.email??'').trim().toLowerCase(),config.TOKEN_PEPPER)}:{}),
 message:{error:'Trop de tentatives. Réessayez plus tard.'}});
