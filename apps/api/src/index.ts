import { app } from './app.js';import { redis,connectRedis } from './session.js';import { pool } from './db.js';import { config } from './config.js';
await pool.query('SELECT 1');await connectRedis();const server=app.listen(config.PORT,'0.0.0.0',()=>console.log('API Chefuniteplus disponible'));
async function stop(){server.close(async()=>{await redis.quit();await pool.end();process.exit(0);});setTimeout(()=>process.exit(1),10000).unref();}process.on('SIGTERM',stop);process.on('SIGINT',stop);
