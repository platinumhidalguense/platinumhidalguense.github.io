// Cliente de Google Drive de SÓLO LECTURA para PLATINUM (17/12/2026).
// Regla inviolable: no sube, crea, copia, edita, renombra, mueve, elimina, comparte, comenta ni cambia permisos.
// - Alcance OAuth fijo: drive.readonly (no es configurable).
// - Lista cerrada de operaciones: cualquier otra ruta, método, parámetro o consulta se rechaza ANTES de tocar la red.
// - changes.watch y channels.stop sólo administran el canal de avisos de cambios; no tocan archivos.
// - Registro de llamadas sin URL, identificadores, tokens ni contenido. Los intentos rechazados por la lista cerrada también
//   se registran (bloqueada=true): así el contador de operaciones de escritura mide lo que de verdad salió a la red.
// Funciona igual en Deno (función de servidor) y en Node (pruebas con Drive simulado).

export const ALCANCE='https://www.googleapis.com/auth/drive.readonly';
export const API='https://www.googleapis.com/drive/v3';
export const TOKEN_URL='https://oauth2.googleapis.com/token';
const ID=/^[A-Za-z0-9_-]{10,200}$/;
const CAMPOS_ARCHIVO='id,name,mimeType,parents,size,version,md5Checksum,sha256Checksum,modifiedTime,createdTime,webViewLink,trashed,driveId,shortcutDetails(targetId,targetMimeType)';
export const CAMPOS={ARCHIVO:CAMPOS_ARCHIVO,LISTA:'nextPageToken,incompleteSearch,files('+CAMPOS_ARCHIVO+')',
 CAMBIOS:'nextPageToken,newStartPageToken,changes(changeType,removed,fileId,time,file('+CAMPOS_ARCHIVO+'))',
 RAIZ:'id,name,mimeType,driveId,trashed,capabilities(canEdit,canAddChildren,canShare,canTrash,canDownload,canListChildren)'};

const OPERACIONES=Object.freeze({
 'files.get':{metodo:'GET',ruta:/^\/files\/[A-Za-z0-9_-]{10,200}$/,params:['fields','supportsAllDrives']},
 'files.get.media':{metodo:'GET',ruta:/^\/files\/[A-Za-z0-9_-]{10,200}$/,params:['alt','supportsAllDrives'],fijos:{alt:'media'}},
 'files.list':{metodo:'GET',ruta:/^\/files$/,params:['q','fields','pageSize','pageToken','supportsAllDrives','includeItemsFromAllDrives','corpora','driveId','orderBy']},
 'files.export':{metodo:'GET',ruta:/^\/files\/[A-Za-z0-9_-]{10,200}\/export$/,params:['mimeType']},
 'changes.getStartPageToken':{metodo:'GET',ruta:/^\/changes\/startPageToken$/,params:['supportsAllDrives','driveId']},
 'changes.list':{metodo:'GET',ruta:/^\/changes$/,params:['pageToken','fields','pageSize','includeRemoved','supportsAllDrives','includeItemsFromAllDrives','driveId','restrictToMyDrive']},
 'drives.get':{metodo:'GET',ruta:/^\/drives\/[A-Za-z0-9_-]{5,128}$/,params:['fields']},
 'about.get':{metodo:'GET',ruta:/^\/about$/,params:['fields']},
 'changes.watch':{metodo:'POST',ruta:/^\/changes\/watch$/,params:['pageToken','supportsAllDrives','includeItemsFromAllDrives','driveId','includeRemoved','restrictToMyDrive'],cuerpo:['id','type','address','token','expiration']},
 'channels.stop':{metodo:'POST',ruta:/^\/channels\/stop$/,params:[],cuerpo:['id','resourceId']},
});
// Únicas consultas de búsqueda admitidas: hijos directos de una carpeta.
const CONSULTA_HIJOS=/^'[A-Za-z0-9_-]{10,200}' in parents and trashed = false$/;
// Exportaciones de lectura por tipo de Google Workspace (máximo 10 MB por Google).
export const EXPORTAR=Object.freeze({
 'application/vnd.google-apps.document':'text/plain',
 'application/vnd.google-apps.spreadsheet':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 'application/vnd.google-apps.presentation':'text/plain',
 'application/vnd.google-apps.drawing':'image/png',
 'application/vnd.google-apps.script':'application/vnd.google-apps.script+json',
});

export class ErrorDrive extends Error{
 constructor(operacion,estado,razon){super(`Drive ${operacion}: ${estado}${razon?' '+razon:''}`);this.operacion=operacion;this.estado=estado;this.razon=razon||null;}
 // Descarga o exportación restringida por el propietario para lectores: el archivo existe y es visible, pero no se puede leer.
 get descargaRestringida(){return this.estado===403&&/cannotDownload|cannotExport|exportSizeLimit/i.test(this.razon||'');}
 get sinAcceso(){return this.estado===404||(this.estado===403&&!this.descargaRestringida&&/notFound|insufficient|forbidden|domainPolicy/i.test(this.razon||''));}
 get transitorio(){return this.estado===429||this.estado>=500||(this.estado===403&&/rateLimit|userRateLimit|backendError/i.test(this.razon||''));}
}

const b64url=b=>{let s='';const u=b instanceof Uint8Array?b:new TextEncoder().encode(b);for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);
 return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
function pemADer(pem){
 const b=String(pem||'').replace(/-----(BEGIN|END) PRIVATE KEY-----/g,'').replace(/\s+/g,'');
 if(!/^[A-Za-z0-9+/=]{100,}$/.test(b))throw new Error('Llave privada de la cuenta de servicio inválida');
 const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;
}

// credenciales: JSON de cuenta de servicio {client_email, private_key} (secreto de la función; nunca llega al navegador).
export function crearClienteDrive({fetch:fx=globalThis.fetch,credenciales,registrar=()=>{},esperar=ms=>new Promise(r=>setTimeout(r,ms)),ahora=()=>Date.now(),maxBytes=25_000_000,tiempoMs=20000}={}){
 if(!credenciales||!/^[^@\s]+@[^@\s]+$/.test(credenciales.client_email||'')||!credenciales.private_key)throw new Error('SIN_CREDENCIALES');
 let token=null,vence=0;
 async function obtenerToken(){
  if(token&&ahora()<vence-60000)return token;
  const iat=Math.floor(ahora()/1000);
  const cab=b64url(JSON.stringify({alg:'RS256',typ:'JWT'})),cuerpo=b64url(JSON.stringify({iss:credenciales.client_email,scope:ALCANCE,aud:TOKEN_URL,iat,exp:iat+3600}));
  const llave=await crypto.subtle.importKey('pkcs8',pemADer(credenciales.private_key),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const firma=new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',llave,new TextEncoder().encode(cab+'.'+cuerpo)));
  const t0=ahora();
  const r=await fx(TOKEN_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
   body:'grant_type='+encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')+'&assertion='+cab+'.'+cuerpo+'.'+b64url(firma),signal:AbortSignal.timeout(tiempoMs)});
  registrar({operacion:'oauth.token',metodo:'POST',estado:r.status,ms:ahora()-t0});
  if(!r.ok)throw new ErrorDrive('oauth.token',r.status,'invalid_grant');
  const j=await r.json();
  // Si Google informa el alcance concedido, debe ser exactamente el de lectura.
  if(j.scope&&String(j.scope).split(/\s+/).some(x=>x!==ALCANCE))throw new Error('ALCANCE_NO_PERMITIDO');
  token=j.access_token;vence=ahora()+Number(j.expires_in||3600)*1000;
  if(!token)throw new Error('Token de lectura vacío');
  return token;
 }
 function validar(operacion,ruta,params,cuerpo){
  const op=Object.hasOwn(OPERACIONES,operacion)?OPERACIONES[operacion]:null;
  if(!op)throw new Error('OPERACION_NO_PERMITIDA');
  if(!op.ruta.test(ruta))throw new Error('RUTA_NO_PERMITIDA');
  for(const k of Object.keys(params||{}))if(!op.params.includes(k))throw new Error('PARAMETRO_NO_PERMITIDO');
  for(const [k,v] of Object.entries(op.fijos||{}))if(params[k]!==v)throw new Error('PARAMETRO_NO_PERMITIDO');
  if(operacion==='files.list'&&!CONSULTA_HIJOS.test(params.q||''))throw new Error('CONSULTA_NO_PERMITIDA');
  if(operacion==='files.export'&&!Object.values(EXPORTAR).includes(params.mimeType))throw new Error('EXPORTACION_NO_PERMITIDA');
  if(op.metodo==='GET'&&cuerpo!=null)throw new Error('CUERPO_NO_PERMITIDO');
  if(op.metodo==='POST'){
   if(!cuerpo||Object.keys(cuerpo).some(k=>!op.cuerpo.includes(k)))throw new Error('CUERPO_NO_PERMITIDO');
   if(operacion==='changes.watch'&&(cuerpo.type!=='web_hook'||!/^https:\/\//.test(cuerpo.address||'')))throw new Error('CANAL_NO_PERMITIDO');
  }
  return op;
 }
 async function pedir(operacion,ruta,params={},{cuerpo=null,binario=false}={}){
  let op;
  try{op=validar(operacion,ruta,params,cuerpo);}
  catch(e){
   // Nunca sale a la red; queda en la bitácora como intento bloqueado (sin ruta, parámetros ni identificadores).
   const conocida=Object.hasOwn(OPERACIONES,operacion);
   registrar({operacion:conocida?operacion:'no_permitida',metodo:conocida?OPERACIONES[operacion].metodo:'OTRO',estado:0,ms:0,bloqueada:true,motivo:String(e.message).slice(0,40)});
   throw e;
  }
  const qs=new URLSearchParams(Object.entries(params).filter(([,v])=>v!==undefined&&v!==null).map(([k,v])=>[k,String(v)])).toString();
  const url=API+ruta+(qs?'?'+qs:'');
  for(let intento=0;;intento++){
   // El token se obtiene fuera del try: un alcance distinto o una credencial rechazada no se confunden con fallas de red.
   const autorizacion='Bearer '+await obtenerToken();
   const t0=ahora();let r;
   try{
    r=await fx(url,{method:op.metodo,headers:{Authorization:autorizacion,...(cuerpo?{'Content-Type':'application/json'}:{})},
     body:cuerpo?JSON.stringify(cuerpo):undefined,signal:AbortSignal.timeout(tiempoMs)});
   }catch(e){
    registrar({operacion,metodo:op.metodo,estado:0,ms:ahora()-t0});
    if(intento<3){await esperar(250*2**intento);continue;}
    throw new ErrorDrive(operacion,0,'red');
   }
   registrar({operacion,metodo:op.metodo,estado:r.status,ms:ahora()-t0});
   if(r.ok){
    if(!binario)return r.status===204?null:r.json();
    const largo=Number(r.headers.get('content-length')||0);
    if(largo>maxBytes)throw new ErrorDrive(operacion,413,'tamano');
    const b=new Uint8Array(await r.arrayBuffer());
    if(b.byteLength>maxBytes)throw new ErrorDrive(operacion,413,'tamano');
    return b;
   }
   let razon=null;try{const j=await r.json();razon=j?.error?.errors?.[0]?.reason||j?.error?.status||null;}catch{}
   const err=new ErrorDrive(operacion,r.status,razon);
   if(r.status===401&&intento===0){token=null;continue;}
   if(err.transitorio&&intento<4){await esperar(Math.min(8000,300*2**intento));continue;}
   throw err;
  }
 }
 const comunes={supportsAllDrives:true};
 return Object.freeze({
  operaciones:Object.keys(OPERACIONES),
  about:()=>pedir('about.get','/about',{fields:'user(emailAddress)'}),
  raiz:id=>{if(!ID.test(id))throw new Error('ID_NO_VALIDO');return pedir('files.get','/files/'+id,{fields:CAMPOS.RAIZ,...comunes});},
  unidad:id=>pedir('drives.get','/drives/'+id,{fields:'id,name'}),
  metadatos:id=>{if(!ID.test(id))throw new Error('ID_NO_VALIDO');return pedir('files.get','/files/'+id,{fields:CAMPOS.ARCHIVO,...comunes});},
  // Pertenencia al árbol: sólo identificador, padres, papelera y tipo de una carpeta ya conocida dentro del árbol (sin nombre).
  padres:id=>{if(!ID.test(id))throw new Error('ID_NO_VALIDO');return pedir('files.get','/files/'+id,{fields:'id,parents,trashed,mimeType',...comunes});},
  hijos:(carpeta,{pageToken=null,pageSize=1000,driveId=null}={})=>{
   if(!ID.test(carpeta))throw new Error('ID_NO_VALIDO');
   return pedir('files.list','/files',{q:`'${carpeta}' in parents and trashed = false`,fields:CAMPOS.LISTA,pageSize,pageToken:pageToken||undefined,
    supportsAllDrives:true,includeItemsFromAllDrives:true,...(driveId?{corpora:'drive',driveId}:{}),orderBy:'folder,name'});},
  descargar:id=>{if(!ID.test(id))throw new Error('ID_NO_VALIDO');return pedir('files.get.media','/files/'+id,{alt:'media',...comunes},{binario:true});},
  exportar:(id,mime)=>{if(!ID.test(id))throw new Error('ID_NO_VALIDO');return pedir('files.export','/files/'+id+'/export',{mimeType:mime},{binario:true});},
  cursorInicial:(driveId=null)=>pedir('changes.getStartPageToken','/changes/startPageToken',{...comunes,...(driveId?{driveId}:{})}),
  cambios:(pageToken,{driveId=null,pageSize=500}={})=>pedir('changes.list','/changes',{pageToken,fields:CAMPOS.CAMBIOS,pageSize,includeRemoved:true,
   supportsAllDrives:true,includeItemsFromAllDrives:true,restrictToMyDrive:false,...(driveId?{driveId}:{})}),
  vigilar:(pageToken,canal,{driveId=null}={})=>pedir('changes.watch','/changes/watch',{pageToken,supportsAllDrives:true,includeItemsFromAllDrives:true,
   includeRemoved:true,...(driveId?{driveId}:{})},{cuerpo:{id:canal.id,type:'web_hook',address:canal.direccion,token:canal.token,expiration:String(canal.expira)}}),
  detenerCanal:(id,resourceId)=>pedir('channels.stop','/channels/stop',{},{cuerpo:{id,resourceId}}),
  _pedir:pedir, // sólo para las pruebas de la lista cerrada
 });
}
