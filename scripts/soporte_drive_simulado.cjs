// Google Drive simulado (17/12/2026) para probar el conector de sólo lectura sin tocar ninguna carpeta real.
// - Implementa sólo lo que la API v3 ofrece para leer: about, files.get (metadatos/contenido), files.list, files.export,
//   changes.getStartPageToken, changes.list, changes.watch y channels.stop, más el intercambio de token de cuenta de servicio.
// - Cualquier otra ruta o método queda como «violación» (la prueba exige cero).
// - Registra cada llamada con método, operación e identificador para comprobar qué se leyó y qué no.
// - Las mutaciones (subir, mover, renombrar, borrar, revocar) son acciones del «usuario de Drive» en la prueba, nunca del conector.
const crypto=require('node:crypto');
const CARPETA='application/vnd.google-apps.folder',ATAJO='application/vnd.google-apps.shortcut';
const ALCANCE='https://www.googleapis.com/auth/drive.readonly';
const md5=b=>crypto.createHash('md5').update(b).digest('hex'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const bytes=x=>x==null?Buffer.alloc(0):Buffer.isBuffer(x)?x:x instanceof Uint8Array?Buffer.from(x):Buffer.from(String(x),'utf8');

function crearDriveSimulado({llavePublica,correo='lector@prueba-ficticia.iam.gserviceaccount.com',alcanceDevuelto=null}={}){
 const items=new Map(),cambios=[],log=[],violaciones=[],acceso=new Set(),fallas=[],canales=new Map();
 let reloj=Date.parse('2026-12-01T00:00:00Z'),tokens=new Set(),nTok=0;
 const ahora=()=>new Date(reloj+=1000).toISOString();
 function visible(id,prof=0){
  const it=items.get(id);if(!it||prof>80)return false;
  if(acceso.has(id))return true;
  return (it.parents||[]).some(p=>visible(p,prof+1));
 }
 function meta(it){
  it.fueVisible=true;
  const m={id:it.id,name:it.name,mimeType:it.mimeType,parents:[...(it.parents||[])],version:String(it.version),modifiedTime:it.modifiedTime,createdTime:it.createdTime,
   webViewLink:it.enlace||`https://drive.google.com/file/d/${it.id}/view`,trashed:!!it.trashed};
  if(it.driveId)m.driveId=it.driveId;
  if(it.mimeType!==CARPETA&&!it.mimeType.startsWith('application/vnd.google-apps.')){m.size=String(it.tamano??it.contenido.length);m.md5Checksum=md5(it.contenido);if(it.conSha!==false)m.sha256Checksum=sha(it.contenido);}
  if(it.mimeType===ATAJO)m.shortcutDetails={targetId:it.destino,targetMimeType:items.get(it.destino)?.mimeType||'application/pdf'};
  return m;
 }
 const cambio=(id,silencioso)=>{if(!silencioso)cambios.push({fileId:id,time:ahora()});};
 const api={
  CARPETA,ATAJO,items,cambios,log,violaciones,acceso,fallas,canales,
  // ── Acciones del usuario de Drive (fuera del conector).
  agregar(it,{silencioso=false}={}){
   const t=ahora(),x={version:1,createdTime:t,modifiedTime:t,trashed:false,...it,contenido:bytes(it.contenido)};
   items.set(x.id,x);cambio(x.id,silencioso);return x;
  },
  modificar(id,cambiosIt,{silencioso=false,mismoContenido=false}={}){
   const it=items.get(id);Object.assign(it,cambiosIt);if('contenido' in cambiosIt)it.contenido=bytes(cambiosIt.contenido);
   it.version+=mismoContenido?1:3;it.modifiedTime=ahora();cambio(id,silencioso);return it;
  },
  mover(id,padre,{silencioso=false}={}){const it=items.get(id);it.parents=[padre];it.version++;cambio(id,silencioso);},
  papelera(id){const it=items.get(id);it.trashed=true;it.version++;cambio(id);},
  // Revocar: Drive informa el cambio como «removed» para quien pierde el acceso.
  revocar(id){const it=items.get(id);it.revocado=true;cambio(id);},
  compartir(id){acceso.add(id);},
  // Instantánea completa del «Drive real» (para comprobar que el conector no lo cambia). «fueVisible» es contabilidad del simulador.
  instantanea(){return JSON.stringify([...items.values()].map(({fueVisible,...it})=>({...it,contenido:sha(it.contenido)})).sort((a,b)=>a.id<b.id?-1:1))+'|'+[...acceso].sort().join(',');},
  fallar(regla){fallas.push(regla);},
  llamadas(op,id=null){return log.filter(l=>l.operacion===op&&(id==null||l.id===id));},
 };
 const puedeVer=id=>visible(id)&&!items.get(id)?.revocado&&!(items.get(id)?.parents||[]).some(p=>items.get(p)?.revocado);
 function respuesta(estado,cuerpo,cab={}){
  if(cuerpo instanceof Uint8Array||Buffer.isBuffer(cuerpo))return new Response(cuerpo,{status:estado,headers:{'content-length':String(cuerpo.length),...cab}});
  return new Response(cuerpo==null?null:JSON.stringify(cuerpo),{status:estado,headers:{'content-type':'application/json',...cab}});
 }
 const error=(estado,razon)=>respuesta(estado,{error:{code:estado,errors:[{reason:razon}],status:razon}});
 async function fetchSimulado(url,init={}){
  const u=new URL(url),metodo=(init.method||'GET').toUpperCase();
  if(u.origin+u.pathname==='https://oauth2.googleapis.com/token'){
   log.push({operacion:'oauth.token',metodo});
   const p=new URLSearchParams(String(init.body||'')),jwt=String(p.get('assertion')||'').split('.');
   const carga=JSON.parse(Buffer.from(jwt[1]||'','base64url').toString('utf8')||'{}');
   const firmaOk=llavePublica?crypto.verify('RSA-SHA256',Buffer.from(jwt[0]+'.'+jwt[1]),llavePublica,Buffer.from(jwt[2]||'','base64url')):true;
   api.ultimaAsercion=carga;
   if(!firmaOk||carga.scope!==ALCANCE||carga.iss!==correo)return error(400,'invalid_grant');
   const t='tok-simulado-'+(++nTok);tokens.add(t);
   return respuesta(200,{access_token:t,expires_in:3600,token_type:'Bearer',...(alcanceDevuelto?{scope:alcanceDevuelto}:{})});
  }
  if(!u.pathname.startsWith('/drive/v3/')){violaciones.push({metodo,ruta:u.pathname});return error(403,'forbidden');}
  if(!tokens.has(String(init.headers?.Authorization||'').replace(/^Bearer /,'')))return error(401,'authError');
  const ruta=u.pathname.slice('/drive/v3'.length),q=Object.fromEntries(u.searchParams);
  let m,op=null,id=null;
  if(metodo==='GET'&&ruta==='/about')op='about.get';
  else if(metodo==='GET'&&(m=/^\/files\/([^/]+)$/.exec(ruta))){id=m[1];op=q.alt==='media'?'files.get.media':'files.get';}
  else if(metodo==='GET'&&(m=/^\/files\/([^/]+)\/export$/.exec(ruta))){id=m[1];op='files.export';}
  else if(metodo==='GET'&&ruta==='/files')op='files.list';
  else if(metodo==='GET'&&ruta==='/changes/startPageToken')op='changes.getStartPageToken';
  else if(metodo==='GET'&&ruta==='/changes')op='changes.list';
  else if(metodo==='POST'&&ruta==='/changes/watch')op='changes.watch';
  else if(metodo==='POST'&&ruta==='/channels/stop')op='channels.stop';
  if(!op){violaciones.push({metodo,ruta});return error(403,'forbidden');}
  const reg={operacion:op,metodo,id,q};log.push(reg);
  const falla=fallas.find(f=>f.operacion===op&&(f.id==null||f.id===id)&&f.veces>0);
  if(falla){falla.veces--;return error(falla.estado,falla.razon||'backendError');}
  if(op==='about.get')return respuesta(200,{user:{emailAddress:correo}});
  if(op==='files.get'){
   if(!puedeVer(id))return error(404,'notFound');
   const it=items.get(id),mm=meta(it);
   if(/capabilities/.test(q.fields||''))mm.capabilities={canEdit:false,canAddChildren:false,canShare:false,canTrash:false,canDownload:true,canListChildren:true};
   return respuesta(200,mm);
  }
  if(op==='files.get.media'){
   if(!puedeVer(id))return error(404,'notFound');
   const it=items.get(id);if(it.mimeType.startsWith('application/vnd.google-apps.'))return error(403,'fileNotDownloadable');
   return respuesta(200,it.contenido);
  }
  if(op==='files.export'){
   if(!puedeVer(id))return error(404,'notFound');
   const it=items.get(id),x=it.exportaciones?.[q.mimeType];
   return x?respuesta(200,bytes(x)):error(400,'badRequest');
  }
  if(op==='files.list'){
   const k=/^'([A-Za-z0-9_-]+)' in parents and trashed = false$/.exec(q.q||'');
   if(!k)return error(400,'invalidQuery');
   if(!puedeVer(k[1]))return error(404,'notFound');
   const hijos=[...items.values()].filter(it=>it.parents?.includes(k[1])&&!it.trashed&&!it.revocado)
    .sort((a,b)=>(a.mimeType===CARPETA?0:1)-(b.mimeType===CARPETA?0:1)||(a.name<b.name?-1:a.name>b.name?1:0));
   const ini=Number(q.pageToken||0),tam=Number(q.pageSize||100),pag=hijos.slice(ini,ini+tam);
   return respuesta(200,{files:pag.map(meta),...(ini+tam<hijos.length?{nextPageToken:String(ini+tam)}:{}),incompleteSearch:false});
  }
  if(op==='changes.getStartPageToken')return respuesta(200,{startPageToken:String(cambios.length)});
  if(op==='changes.list'){
   const ini=Number(q.pageToken),tam=Number(q.pageSize||100),pag=cambios.slice(ini,ini+tam);
   // Con includeRemoved: lo que dejó de ser visible llega como «removed»; lo invisible que nunca se vio no llega.
   const lista=pag.filter(c=>items.has(c.fileId)&&(puedeVer(c.fileId)||items.get(c.fileId).fueVisible)).map(c=>puedeVer(c.fileId)?{changeType:'file',fileId:c.fileId,removed:false,time:c.time,file:meta(items.get(c.fileId))}
    :{changeType:'file',fileId:c.fileId,removed:true,time:c.time});
   return respuesta(200,{changes:lista,...(ini+tam<cambios.length?{nextPageToken:String(ini+tam)}:{newStartPageToken:String(cambios.length)})});
  }
  if(op==='changes.watch'){
   const c=JSON.parse(init.body||'{}');canales.set(c.id,{...c,activo:true});
   return respuesta(200,{kind:'api#channel',id:c.id,resourceId:'recurso-'+c.id.slice(0,8),expiration:String(reloj+7*86400000)});
  }
  if(op==='channels.stop'){const c=JSON.parse(init.body||'{}');if(canales.has(c.id))canales.get(c.id).activo=false;return respuesta(204,null);}
 }
 api.fetch=fetchSimulado;
 return api;
}
module.exports={crearDriveSimulado,CARPETA,ATAJO,ALCANCE,sha,md5};
