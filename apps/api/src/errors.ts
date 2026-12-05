import type { Request,Response,NextFunction } from 'express';
import { ZodError } from 'zod';
export class HttpError extends Error {constructor(public status:number,message:string){super(message);}}
export function errorHandler(err:unknown,_req:Request,res:Response,_next:NextFunction){
 if(err instanceof ZodError){res.status(400).json({error:'Données invalides',fields:err.issues.map(i=>i.path.join('.'))});return;}
 if(err instanceof HttpError){res.status(err.status).json({error:err.message});return;}
 const code=(err as {code?:string}).code;
 if(code==='23505'){res.status(409).json({error:'Opération déjà enregistrée ou conflit'});return;}
 if(code==='23503'||code==='22P02'||code==='23514'){res.status(400).json({error:'Données invalides'});return;}
 console.error(JSON.stringify({event:'server_error',code:code??'INTERNAL',at:new Date().toISOString()}));
 res.status(500).json({error:'Une erreur interne est survenue'});
}
