import { HttpError } from './errors.js';
export async function passwordAllowed(value:string){
 const {createHash}=await import('node:crypto');const hash=createHash('sha1').update(value).digest('hex').toUpperCase();
 // SHA-1 utilisé UNIQUEMENT pour le contrôle k-anonymat HIBP, jamais pour stocker un mot de passe.
 const response=await fetch('https://api.pwnedpasswords.com/range/'+hash.slice(0,5),{headers:{'Add-Padding':'true'},signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw new HttpError(503,'Contrôle de mot de passe indisponible');
 if((await response.text()).split('\n').some(line=>line.split(':')[0]===hash.slice(5)&&Number(line.split(':')[1])>0))throw new HttpError(400,'Choisissez un mot de passe non compromis');
}
