let csrfToken='';
export async function api<T=any>(path:string,method='GET',body?:unknown):Promise<T>{
 if(method!=='GET'){const r=await fetch('/api/auth/csrf',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw new Error('Session indisponible');csrfToken=(await r.json()).csrfToken;}
 const res=await fetch('/api'+path,{method,credentials:'same-origin',cache:'no-store',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(method==='GET'?{}:{'X-CSRF-Token':csrfToken})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await res.json();if(!res.ok)throw new Error(data.error??'Action impossible');return data;
}
export async function upload(file:File){const ticket=await api('/files/presign','POST',{mime:file.type,size:file.size});const form=new FormData();Object.entries(ticket.fields).forEach(([key,value])=>form.append(key,String(value)));form.append('file',file);const result=await fetch(ticket.url,{method:'POST',body:form,credentials:'omit'});if(!result.ok)throw new Error('Envoi impossible');await api('/files/'+ticket.fileId+'/finalize','POST',{});return ticket.fileId as string;}
