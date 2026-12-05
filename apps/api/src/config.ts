import { z } from 'zod';
const schema = z.object({
 NODE_ENV: z.enum(['development','production','test']).default('development'),
 PORT:z.coerce.number().int().default(4000), APP_ORIGIN:z.url(),
 DATABASE_URL:z.string().min(1), REDIS_URL:z.string().min(1),
 DB_TLS:z.enum(['true','false']).default('true'),
 MFA_ENCRYPTION_KEY:z.string().regex(/^[a-fA-F0-9]{64}$/), TOKEN_PEPPER:z.string().regex(/^[a-fA-F0-9]{64}$/),
 SMTP_HOST:z.string().min(1),SMTP_PORT:z.coerce.number().int().default(587),
 SMTP_SECURE:z.enum(['true','false']).default('false'),SMTP_USER:z.string().default(''),SMTP_PASS:z.string().default(''),SMTP_FROM:z.string(),
 S3_ENDPOINT:z.url(),S3_BROWSER_ENDPOINT:z.url(),S3_REGION:z.string(),S3_BUCKET:z.string(),S3_ACCESS_KEY:z.string(),S3_SECRET_KEY:z.string(),
 CLAMAV_HOST:z.string(),CLAMAV_PORT:z.coerce.number().default(3310),
 PAYMENT_RECIPIENT_NAME:z.string(),PAYMENT_RECIPIENT_NUMBER:z.string()
});
export const config = schema.parse(process.env);
if(config.NODE_ENV==='production' && (config.DB_TLS!=='true'|| !config.APP_ORIGIN.startsWith('https://')||config.MFA_ENCRYPTION_KEY===config.TOKEN_PEPPER)) throw new Error('Configuration de production non sûre');
