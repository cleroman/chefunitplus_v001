import nodemailer from 'nodemailer';
import { config } from './config.js';
const mail=nodemailer.createTransport({host:config.SMTP_HOST,port:config.SMTP_PORT,secure:config.SMTP_SECURE==='true',...(config.SMTP_USER?{auth:{user:config.SMTP_USER,pass:config.SMTP_PASS}}:{})});
export async function sendMail(to:string,subject:string,text:string){await mail.sendMail({from:config.SMTP_FROM,to,subject,text});}
