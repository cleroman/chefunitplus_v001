import { NextResponse } from 'next/server';import type { NextRequest } from 'next/server';
export function proxy(request:NextRequest){
 const nonce=btoa(crypto.randomUUID());
 const csp=`default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; font-src 'self'; connect-src 'self' https://storage.localhost; form-action 'self' https://storage.localhost; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`;
 const headers=new Headers(request.headers);headers.set('x-nonce',nonce);headers.set('Content-Security-Policy',csp);
 const response=NextResponse.next({request:{headers}});response.headers.set('Content-Security-Policy',csp);response.headers.set('Cache-Control','no-store');response.headers.set('Permissions-Policy',request.nextUrl.pathname==='/espace'?'camera=(self), microphone=(), geolocation=()':'camera=(), microphone=(), geolocation=()');return response;
}
export const config={matcher:['/((?!api|_next/static|_next/image|favicon.ico).*)']};
