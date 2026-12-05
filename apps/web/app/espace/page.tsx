import { headers } from 'next/headers';import { redirect } from 'next/navigation';import Dashboard from './Dashboard';
export const dynamic='force-dynamic';
export default async function Page(){const h=await headers();let response:Response;try{response=await fetch((process.env.API_INTERNAL_URL??'http://api:4000')+'/api/auth/me',{headers:{cookie:h.get('cookie')??''},cache:'no-store',signal:AbortSignal.timeout(5000)});}catch{return <main className="legal"><h1>Service temporairement indisponible</h1><p>Réessayez dans quelques instants.</p><a href="/">Retour à la connexion</a></main>;}
if(response.status===401)redirect('/');if(!response.ok)return <main className="legal">Service temporairement indisponible.</main>;return <Dashboard initialUser={await response.json()}/>;}
