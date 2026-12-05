import type { Metadata } from 'next';import { headers } from 'next/headers';import './globals.css';
export const metadata:Metadata={title:'Chefuniteplus — Formation scoute',description:'Inscriptions, formations et suivi des présences'};
export const dynamic='force-dynamic';
export default async function Layout({children}:{children:React.ReactNode}){await headers();return <html lang="fr"><body>{children}</body></html>;}
