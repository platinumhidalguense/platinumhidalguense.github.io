// Arnés de interfaz del flujo de cheques (agente 4, 2026-12-07): la aplicación real en Chromium (Playwright) contra la base
// PGlite del agente 3 (scripts/soporte_cheques_pg.cjs), sin red. Archivo público: no contiene SQL de producción ni datos.
//
// Arquitectura
//  - Servidor estático en 127.0.0.1: index.html armado como scripts/construir_frontend.cjs (mismo orden, concatenación,
//    verificación de sintaxis/APP_VERSION, nombre con sha256 e integrity sha384) pero en memoria, sin escribir en el repo.
//    Con CHEQUES_E2E_EMPAQUETADO=1 sirve el index.html y assets/ publicados tal cual; con CHEQUES_E2E_REF=HEAD (o
//    cualquier referencia git) arma la página con las fuentes de esa referencia (línea base sin cambios en curso).
//  - Cualquier otra solicitud se bloquea (route.abort), salvo las librerías de CDN que se sirven desde scripts/node_modules
//    y supabase-js, que se sustituye por un DOBLE de prueba.
//  - Doble de Supabase (en la página): query builder from/select/eq/neq/gt/gte/lt/lte/like/ilike/is/in/or/not/match/filter/
//    contains/order/range/limit/single/maybeSingle/insert/upsert/update/delete/rpc/throwOnError. Cada consulta viaja con
//    context.exposeFunction al proceso Node, se traduce a SQL estilo PostgREST y se ejecuta en PGlite con el perfil
//    sintético activo (RLS y GRANT reales vía env.sql). Las peticiones se serializan (una conexión PGlite).
//  - Sesión: el perfil activo vive en Node por contexto de navegador (sobrevive a recargas). Realtime: canales en
//    memoria; los eventos se emiten a mano con h.emitir().
//  - RPC que no existen en el entorno: adaptadores de compatibilidad (padrón, calendario, conteos) escritos sobre las
//    tablas de PGlite y ejecutados como el usuario; las demás devuelven PGRST202 y quedan en el registro.
// Uso: const E=require('./soporte_cheques_e2e.cjs'); const pw=E.requerir('cheques e2e');
//      const s=await E.iniciar(pw); const h=await s.sesion({perfil:'operadorA'}); await h.entrar(); ... await s.cerrar();
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),vm=require('node:vm');
const PG=require('./soporte_cheques_pg.cjs'),{LOCAL,sinSello,clave}=require('./soporte_librerias.cjs');
const REPO=path.resolve(__dirname,'..');
const MAX_FILAS=1000; // max-rows de PostgREST en Supabase

// ---------------------------------------------------------------- disponibilidad
function cargarPlaywright(){
 for(const p of [path.join(REPO,'scripts'),'/opt/node-tools/node_modules',process.cwd()]){try{return require(require.resolve('playwright',{paths:[p]}));}catch{}}
 return null;
}
function estado(){
 const pw=cargarPlaywright();let chromium=false;
 try{chromium=!!pw&&fs.existsSync(pw.chromium.executablePath());}catch{}
 return {paquete:PG.disponible(),playwright:!!pw,chromium,pw};
}
function requerir(tema='cheques e2e'){
 const e=estado();
 const falta=[!e.paquete&&'paquete privado work/fixtures_privadas/cheques_20261207',!e.playwright&&'Playwright',e.playwright&&!e.chromium&&'Chromium de Playwright'].filter(Boolean);
 if(falta.length){console.log(`ALCANCE PÚBLICO ${tema}: falta ${falta.join(', ')}; se omite.`);process.exit(0);}
 return e.pw;
}
// Tiempo límite global: al vencer ejecuta la limpieza y termina con código 1 (nunca se cuelga).
function vigilante(ms,limpiar){
 const t=setTimeout(async()=>{console.error(`FAIL tiempo límite global (${ms} ms) agotado; se cierra navegador y servidor.`);
  try{await Promise.race([limpiar(),new Promise(r=>setTimeout(r,5000))]);}catch{}process.exit(1);},ms);
 return ()=>clearTimeout(t);
}

// ---------------------------------------------------------------- aplicación servida
// Lectura del árbol de trabajo o de una referencia git (CHEQUES_E2E_REF=HEAD: línea base sin cambios en curso).
const cacheRef=new Map();
function leer(rel,ref=process.env.CHEQUES_E2E_REF||null,binario=false){
 if(!ref)return fs.readFileSync(path.join(REPO,rel),binario?undefined:'utf8');
 const k=ref+':'+rel;
 if(!cacheRef.has(k)){try{cacheRef.set(k,require('node:child_process').execFileSync('git',['show',k],{cwd:REPO,maxBuffer:256*1024*1024,stdio:['ignore','pipe','ignore']}));}catch{cacheRef.set(k,null);}}
 const b=cacheRef.get(k);if(b===null)throw Object.assign(Error('No existe '+k),{code:'ENOENT'});return binario?b:b.toString('utf8');
}
function existe(rel,ref=process.env.CHEQUES_E2E_REF||null){try{if(!ref){const f=path.join(REPO,rel);return fs.existsSync(f)&&!fs.statSync(f).isDirectory();}leer(rel,ref,true);return true;}catch{return false;}}
function paginaFuentes(ref=process.env.CHEQUES_E2E_REF||null){
 const manifest=JSON.parse(leer('frontend/modulos.json',ref));
 const source=manifest.modules.map(p=>leer(p,ref)).join('');
 new vm.Script(source,{filename:'platinum-app.js'});
 const versions=[...source.matchAll(/const APP_VERSION='([^']+)';/g)];
 if(versions.length!==1||versions[0][1]!==manifest.version)throw Error('APP_VERSION debe coincidir con frontend/modulos.json (igual que construir_frontend.cjs)');
 const sha=crypto.createHash('sha256').update(source).digest('hex'),sri=crypto.createHash('sha384').update(source).digest('base64');
 const entry='assets/platinum-app.'+sha.slice(0,16)+'.js';
 const template=leer('frontend/index.template.html',ref);
 if(!template.includes('<!-- PLATINUM_APP -->'))throw Error('Plantilla sin punto de entrada');
 return {html:sinSello(template.replace('<!-- PLATINUM_APP -->',`<script src="${entry}" integrity="sha384-${sri}" crossorigin="anonymous"></script>`)),entry:'/'+entry,source,version:manifest.version,sha,ref,modulos:manifest.modules};
}
const TIPOS={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.jpg':'image/jpeg'};
const PROHIBIDO=/^\/(?:work|tmp|\.git|supabase|scripts|docs)(?:\/|$)/;
function servidorEstatico({empaquetado=!!process.env.CHEQUES_E2E_EMPAQUETADO,ref=process.env.CHEQUES_E2E_REF||null}={}){
 const app=empaquetado?null:paginaFuentes(ref);
 return new Promise((res,rej)=>{
  const s=http.createServer((q,r)=>{
   const u=decodeURIComponent(new URL(q.url,'http://l').pathname);
   if(app&&(u==='/'||u==='/index.html')){r.writeHead(200,{'content-type':TIPOS['.html']});r.end(app.html);return;}
   if(app&&u===app.entry){r.writeHead(200,{'content-type':TIPOS['.js']});r.end(app.source);return;}
   const rel=path.normalize(u==='/'?'index.html':u.replace(/^\/+/,''));
   if(PROHIBIDO.test('/'+rel)||rel.startsWith('..')||path.isAbsolute(rel)||!TIPOS[path.extname(rel)]||!existe(rel,empaquetado?null:ref)){r.writeHead(404);r.end();return;}
   r.writeHead(200,{'content-type':TIPOS[path.extname(rel)]});r.end(empaquetado&&rel==='index.html'?sinSello(leer(rel,null)):leer(rel,empaquetado?null:ref,true));
  });
  s.on('error',rej);
  s.listen(0,'127.0.0.1',()=>res({s,base:'http://127.0.0.1:'+s.address().port,app,cerrar:()=>new Promise(ok=>{s.closeAllConnections?.();s.close(()=>ok());})}));
 });
}
function librerias(){
 const nm=path.join(REPO,'scripts/node_modules'),leer=f=>{try{return fs.readFileSync(path.join(nm,f),'utf8');}catch{return '/* librería no disponible en e2e */';}};
 return [['supabase-js',DOBLE_CLIENTE],['xlsx-js-style',leer('xlsx-js-style/dist/xlsx.bundle.js')],['jszip',leer('jszip/dist/jszip.min.js')],['pdf-lib',leer('pdf-lib/dist/pdf-lib.min.js')],['pdf.js','/* pdf.js no disponible en e2e */']];
}

// ---------------------------------------------------------------- doble del cliente (se ejecuta en la página)
const DOBLE_CLIENTE=String.raw`(function(){
 'use strict';
 const URL_BASE='https://e2e-local.supabase.co';
 const llamar=carga=>window.__e2eSupabase(JSON.stringify(carga)).then(t=>JSON.parse(t));
 function consulta(base){
  const ops=[];let p=null,lanzar=false;
  const url=new URL(URL_BASE+'/rest/v1/'+(base.table||('rpc/'+base.rpc)));
  const ejecutar=()=>p||(p=llamar({...base,ops}).then(r=>{if(lanzar&&r.error){const e=new Error(r.error.message);Object.assign(e,r.error);throw e;}return r;}));
  const prox=new Proxy({},{get(_,k){
   if(typeof k==='symbol')return undefined;
   if(k==='then')return (a,b)=>ejecutar().then(a,b);
   if(k==='catch')return f=>ejecutar().catch(f);
   if(k==='finally')return f=>ejecutar().finally(f);
   if(k==='url')return url;if(k==='headers')return {};
   if(k==='throwOnError')return ()=>{lanzar=true;return prox;};
   if(k==='toJSON')return undefined;
   return (...args)=>{ops.push([k,args.map(x=>typeof AbortSignal!=='undefined'&&x instanceof AbortSignal?null:x)]);return prox;};
  }});
  return prox;
 }
 const escuchasAuth=new Set();
 const sesion=async()=>{const u=JSON.parse(await window.__e2eSesion('obtener'));return u?{user:u,access_token:'e2e',refresh_token:'e2e',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600}:null;};
 const avisar=(evento,s)=>{for(const f of escuchasAuth){try{f(evento,s);}catch(e){}}};
 const RT={canales:[],emitidos:0};window.__E2E_RT=RT;
 const coincide=(filtro,fila)=>{if(!filtro)return true;const m=String(filtro).match(/^([a-z_0-9]+)=eq\.(.*)$/i);return !m||String(fila?.[m[1]])===m[2];};
 RT.emitir=(tabla,evento,nuevo,viejo)=>{let n=0;for(const c of RT.canales)for(const e of c.escuchas){const cfg=e.cfg||{};
  if(e.tipo!=='postgres_changes'||(cfg.table&&cfg.table!==tabla)||(cfg.event&&cfg.event!=='*'&&cfg.event!==evento)||!coincide(cfg.filter,evento==='DELETE'?viejo:nuevo))continue;
  n++;try{e.cb({schema:'public',table:tabla,eventType:evento,new:nuevo||{},old:viejo||{},commit_timestamp:new Date().toISOString(),errors:null});}catch(err){console.error(err);}}
  RT.emitidos+=n;return n;};
 const cliente={
  from:t=>consulta({table:t}),
  rpc:(n,params,opciones)=>consulta({rpc:n,params:params||{},opciones:opciones||{}}),
  schema:esquema=>({from:t=>consulta({table:t,esquema}),rpc:(n,params)=>consulta({rpc:n,params:params||{},esquema})}),
  auth:{
   getSession:async()=>({data:{session:await sesion()},error:null}),
   getUser:async()=>{const s=await sesion();return s?{data:{user:s.user},error:null}:{data:{user:null},error:{message:'Auth session missing!',status:400}};},
   signInWithPassword:async({email,password}={})=>{const r=JSON.parse(await window.__e2eSesion('entrar',String(email||''),String(password||'')));
    if(!r.user)return {data:{user:null,session:null},error:{message:'Invalid login credentials',status:400}};const s=await sesion();avisar('SIGNED_IN',s);return {data:{user:r.user,session:s},error:null};},
   signOut:async()=>{await window.__e2eSesion('salir');avisar('SIGNED_OUT',null);return {error:null};},
   refreshSession:async()=>{const s=await sesion();return {data:{session:s,user:s?.user||null},error:s?null:{message:'Auth session missing!'}};},
   onAuthStateChange:f=>{escuchasAuth.add(f);return {data:{subscription:{unsubscribe(){escuchasAuth.delete(f);}}}};}
  },
  storage:{from:()=>{const no=async()=>({data:null,error:{message:'Almacenamiento no disponible en la prueba e2e'}});return {download:no,upload:no,createSignedUrl:no,createSignedUrls:no,getPublicUrl:()=>({data:{publicUrl:''}}),list:async()=>({data:[],error:null}),remove:async()=>({data:[],error:null}),move:no,copy:no};}},
  functions:{invoke:async()=>({data:null,error:{message:'Funciones no disponibles en la prueba e2e'}})},
  channel:(nombre,params)=>{
   const existente=RT.canales.find(c=>c.nombre===nombre);if(existente)return existente;
   const c={nombre,params,estado:'cerrado',escuchas:[],
    on(tipo,cfg,cb){if(typeof cfg==='function'){cb=cfg;cfg={};}c.escuchas.push({tipo,cfg,cb});return c;},
    subscribe(cb){c.estado='unido';setTimeout(()=>{if(c.estado==='unido')cb&&cb('SUBSCRIBED');},0);return c;},
    unsubscribe:async()=>{c.estado='cerrado';RT.canales=RT.canales.filter(x=>x!==c);return 'ok';},
    presenceState:()=>({}),track:async()=>'ok',untrack:async()=>'ok',send:async()=>'ok'};
   RT.canales.push(c);return c;},
  removeChannel:async c=>{if(c){c.estado='cerrado';RT.canales=RT.canales.filter(x=>x!==c);}return 'ok';},
  removeAllChannels:async()=>{RT.canales=[];return [];},
  getChannels:()=>RT.canales.slice(),
  realtime:{setAuth(){},connect(){},disconnect(){}}
 };
 window.supabase={createClient:()=>cliente};
})();`;

// Antes de la aplicación: configuración local (sin pantalla de conexión), registro de avisos y diálogos.
const INIT_PAGINA=String.raw`(()=>{
 try{localStorage.setItem('platinum_cfg',JSON.stringify({url:'https://e2e-local.supabase.co',key:'e2e-'.repeat(16)}));}catch(e){}
 window.__E2E={toasts:[]};
 document.addEventListener('DOMContentLoaded',()=>{const t=document.getElementById('toasts');if(t)new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1)window.__E2E.toasts.push({t:Date.now(),clase:String(n.className||''),texto:(n.textContent||'').trim().slice(0,400)});}).observe(t,{childList:true});});
})();`;

// ---------------------------------------------------------------- traducción PostgREST → SQL
const ID=/^[a-z_][a-z0-9_]*$/i;
const q=id=>{if(!ID.test(id))throw errorPg('PGRST100','Identificador inválido: '+id);return '"'+id+'"';};
function errorPg(code,message,details=null,hint=null){const e=new Error(message);e.pg={code,message,details,hint};return e;}
function aError(e){if(e?.pg)return e.pg;return {code:e?.code||null,message:e?.message||String(e),details:e?.detail??null,hint:e?.hint??null};}
const texto=v=>v===null||v===undefined?null:typeof v==='object'?JSON.stringify(v):typeof v==='boolean'?(v?'true':'false'):String(v);
// Separa por comas de nivel superior respetando paréntesis y comillas.
function partir(s){const out=[];let d=0,cur='',com=false;for(let i=0;i<s.length;i++){const ch=s[i];if(ch==='"'&&s[i-1]!=='\\')com=!com;if(!com){if(ch==='(')d++;else if(ch===')')d--;else if(ch===','&&d===0){out.push(cur);cur='';continue;}}cur+=ch;}if(cur!=='')out.push(cur);return out;}
const sinComillas=v=>/^".*"$/.test(v)?v.slice(1,-1).replace(/\\"/g,'"'):v;
function listaPostgrest(v){if(Array.isArray(v))return v;const m=String(v).match(/^\((.*)\)$/s);return m?partir(m[1]).map(x=>sinComillas(x.trim())):[String(v)];}

function crearTraductor({ejecutar,avisar,estrictas=new Set(['cheques'])}){
 let cat=null;
 async function catalogo(){
  if(cat)return cat;
  const cols=(await ejecutar(`select c.relname t,a.attname c,format_type(a.atttypid,a.atttypmod) tipo from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind in('r','v','m','p','f') and a.attnum>0 and not a.attisdropped order by c.relname,a.attnum`)).rows;
  const fks=(await ejecutar(`select con.conname n,cl.relname t,fc.relname d,(select array_agg(a.attname::text order by k.o) from unnest(con.conkey) with ordinality k(x,o) join pg_attribute a on a.attrelid=con.conrelid and a.attnum=k.x) c,
   (select array_agg(a.attname::text order by k.o) from unnest(con.confkey) with ordinality k(x,o) join pg_attribute a on a.attrelid=con.confrelid and a.attnum=k.x) fc
   from pg_constraint con join pg_class cl on cl.oid=con.conrelid join pg_class fc on fc.oid=con.confrelid join pg_namespace n on n.oid=cl.relnamespace join pg_namespace fn on fn.oid=fc.relnamespace
   where con.contype='f' and n.nspname='public' and fn.nspname='public'`)).rows;
  const pks=(await ejecutar(`select cl.relname t,(select array_agg(a.attname::text order by k.o) from unnest(con.conkey) with ordinality k(x,o) join pg_attribute a on a.attrelid=con.conrelid and a.attnum=k.x) c
   from pg_constraint con join pg_class cl on cl.oid=con.conrelid join pg_namespace n on n.oid=cl.relnamespace where con.contype='p' and n.nspname='public'`)).rows;
  const fns=(await ejecutar(`select p.proname n,p.proargnames an,p.proargmodes am,(select array_agg(format_type(x,null) order by o) from unnest(p.proallargtypes::oid[]) with ordinality y(x,o)) at,
   (select array_agg(format_type(x,null) order by o) from unnest(p.proargtypes::oid[]) with ordinality y(x,o)) it,p.pronargs na,p.pronargdefaults nd,p.proretset rs,format_type(p.prorettype,null) rt,t.typtype tt
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_type t on t.oid=p.prorettype where n.nspname='public' and p.prokind='f'`)).rows;
  const tablas=new Map();for(const r of cols){if(!tablas.has(r.t))tablas.set(r.t,new Map());tablas.get(r.t).set(r.c,r.tipo);}
  // Tablas copiadas sólo como destino de llaves foráneas (sin ningún GRANT): su lectura se trata como no simulada.
  const sinGrant=new Set((await ejecutar(`select c.relname t from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in('r','v','m','p')
   and not has_table_privilege('authenticated',c.oid,'SELECT') and not has_table_privilege('authenticated',c.oid,'INSERT') and not has_table_privilege('authenticated',c.oid,'UPDATE')`)).rows.map(r=>r.t));
  const funciones=new Map();for(const f of fns){
   // Argumentos de entrada con nombre (PostgREST llama por nombre).
   const modos=f.am||null,nombres=f.an||[],entradas=[];let k=0;
   (f.at||f.it||[]).forEach((tipo,i)=>{const m=modos?modos[i]:'i';if(m==='i'||m==='b'||m==='v'){entradas.push({nombre:nombres[i]||null,tipo:(f.it||[])[k]||tipo,pos:k});k++;}});
   const nd=f.nd||0;entradas.forEach((a,i)=>a.opcional=i>=entradas.length-nd);
   if(!funciones.has(f.n))funciones.set(f.n,[]);funciones.get(f.n).push({entradas,retset:f.rs,ret:f.rt,tipoRet:f.tt});
  }
  cat={tablas,fks,pks:new Map(pks.map(p=>[p.t,p.c])),funciones,sinGrant};return cat;
 }
 // Expresión de columna: col, col->a->>b, con conversión ::tipo opcional (sólo en select).
 function columna(tabla,alias,expr,{enSelect=false}={}){
  const m=String(expr).trim().match(/^([a-z_][a-z0-9_]*)((?:->>?[a-z0-9_ -]+)*)(?:::([a-z0-9_ \[\]]+))?$/i);
  if(!m)throw errorPg('PGRST100','Columna no soportada por el doble: '+expr);
  const [,col,flechas,cast]=m;const cols=cat.tablas.get(tabla);
  if(!cols.has(col)){
   if(estrictas.has(tabla))throw errorPg('42703',`column ${tabla}.${col} does not exist`);
   avisar(`columna no simulada ${tabla}.${col}`);return {sql:null,tipo:'text',col,ausente:true};
  }
  let sql=(alias?alias+'.':'')+q(col),tipo=cols.get(col);
  for(const [,op,k] of String(flechas).matchAll(/(->>?)([a-z0-9_ -]+)/gi)){sql+=op+(/^\d+$/.test(k)?k:"'"+k.replace(/'/g,"''")+"'");tipo=op==='->>'?'text':'jsonb';}
  if(cast&&enSelect){sql+='::'+cast;tipo=cast;}
  const nombre=String(flechas).length?String(flechas).match(/->>?([a-z0-9_ -]+)$/i)[1]:col;
  return {sql,tipo,col,nombre};
 }
 function valor(params,v,tipo){
  if(v===null||v===undefined)return 'null';
  params.push(texto(v));
  return '$'+params.length+'::'+(tipo||'text');
 }
 function arreglo(params,vs,tipo){
  params.push(JSON.stringify(vs.map(v=>v===null||v===undefined?null:texto(v))));
  const base=String(tipo||'text').replace(/\[\]$/,'');
  return `array(select json_array_elements_text($${params.length}::json))::${base}[]`;
 }
 // Una condición PostgREST (op en texto: eq, neq, ..., is, in, cs, cd, not.xxx).
 function condicion(tabla,alias,params,col,op,val,deTexto){
  let neg=false;if(op.startsWith('not.')){neg=true;op=op.slice(4);}
  const c=columna(tabla,alias,col);
  if(c.ausente){avisar(`filtro ignorado sobre columna no simulada ${tabla}.${col}`);return 'true';}
  let s;
  const ops={eq:'=',neq:'<>',gt:'>',gte:'>=',lt:'<',lte:'<=',like:'like',ilike:'ilike',match:'~',imatch:'~*',cs:'@>',cd:'<@',ov:'&&'};
  if(op==='is'){const v=String(val).toLowerCase();s=`${c.sql} is ${v==='null'?'null':v==='true'?'true':v==='false'?'false':v==='unknown'?'unknown':(()=>{throw errorPg('PGRST100','Valor inválido para is: '+val);})()}`;}
  else if(op==='in'){const vs=listaPostgrest(val);s=`${c.sql} = any(${arreglo(params,vs,c.tipo)})`;}
  else if(op==='like'||op==='ilike'||op==='match'||op==='imatch'){const pat=op.endsWith('like')?String(val).replace(/\*/g,'%'):String(val);s=`${c.sql}::text ${ops[op]} ${valor(params,pat,'text')}`;}
  else if(op==='cs'||op==='cd'||op==='ov'){
   let v=val;if(/json/.test(c.tipo)){s=`${c.sql} ${ops[op]} ${valor(params,typeof v==='string'?v:JSON.stringify(v),'jsonb')}`;}
   else if(Array.isArray(v))s=`${c.sql} ${ops[op]} ${arreglo(params,v,c.tipo)}`;else s=`${c.sql} ${ops[op]} ${valor(params,v,c.tipo)}`;
  }
  else if(ops[op]){
   if(val===null||val===undefined)s=`${c.sql} ${ops[op]} null`;
   else s=`${c.sql} ${ops[op]} ${valor(params,deTexto&&/json/.test(c.tipo)?val:val,c.tipo)}`;
  }
  else throw errorPg('PGRST100','Operador no soportado por el doble: '+op);
  return neg?`not (${s})`:s;
 }
 function logica(tabla,alias,params,cadena,union='or'){
  const partes=partir(String(cadena)).map(x=>x.trim()).filter(Boolean).map(it=>{
   const g=it.match(/^(not\.)?(and|or)\((.*)\)$/s);
   if(g){const s=logica(tabla,alias,params,g[3],g[2]);return g[1]?`not (${s})`:s;}
   const i=it.indexOf('.');if(i<0)throw errorPg('PGRST100','Filtro inválido: '+it);
   const col=it.slice(0,i);let resto=it.slice(i+1),op;
   const neg=resto.startsWith('not.');if(neg)resto=resto.slice(4);
   const j=resto.indexOf('.');op=j<0?resto:resto.slice(0,j);const v=j<0?'':resto.slice(j+1);
   return condicion(tabla,alias,params,col,(neg?'not.':'')+op,op==='in'?v:sinComillas(v),true);
  });
  return partes.length?'('+partes.join(` ${union} `)+')':'true';
 }
 // Proyección (select) con recursos incrustados por llave foránea.
 let nAlias=0;
 function proyeccion(tabla,alias,seleccion){
  const items=partir(String(seleccion??'*').replace(/\s+(?![^"]*")/g,''));const out=[];
  for(const it of items){
   if(it==='*'){out.push(alias+'.*');continue;}
   const emb=it.match(/^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)(?:!([a-z_][a-z0-9_]*))?(?:!([a-z_]+))?\((.*)\)$/is);
   if(emb){out.push(incrustado(tabla,alias,emb[1]||emb[2],emb[2],emb[3],emb[4],emb[5]));continue;}
   const m=it.match(/^(?:([a-z_][a-z0-9_]*):)?(.+)$/i);
   const c=columna(tabla,alias,m[2],{enSelect:true});
   out.push(c.ausente?`null as ${q(m[1]||c.col)}`:`${c.sql} as ${q(m[1]||c.nombre)}`);
  }
  return out.join(',');
 }
 function incrustado(tabla,alias,nombre,rel,pista,pista2,sub){
  if(!cat.tablas.has(rel)){avisar(`recurso incrustado no simulado ${tabla}->${rel}`);return `null as ${q(nombre)}`;}
  if([pista,pista2].includes('inner'))avisar(`!inner no aplicado en ${tabla}->${rel}`);
  const h=pista&&pista!=='inner'?pista:null,a2='e'+(++nAlias);
  const ok=f=>!h||f.n===h||f.c.includes(h);
  const uno=cat.fks.find(f=>f.t===tabla&&f.d===rel&&ok(f)),muchos=cat.fks.find(f=>f.t===rel&&f.d===tabla&&ok(f));
  if(uno){const w=uno.c.map((c,i)=>`${a2}.${q(uno.fc[i])}=${alias}.${q(c)}`).join(' and ');
   return `(select row_to_json(x) from (select ${proyeccion(rel,a2,sub)} from public.${q(rel)} ${a2} where ${w} limit 1) x) as ${q(nombre)}`;}
  if(muchos){const w=muchos.c.map((c,i)=>`${a2}.${q(c)}=${alias}.${q(muchos.fc[i])}`).join(' and ');
   return `(select coalesce(json_agg(x),'[]'::json) from (select ${proyeccion(rel,a2,sub)} from public.${q(rel)} ${a2} where ${w}) x) as ${q(nombre)}`;}
  throw errorPg('PGRST200',`Could not find a relationship between '${tabla}' and '${rel}' in the schema cache`);
 }
 // Filtros, orden y rango comunes a lectura/escritura.
 function analizar(ops){
  const r={accion:'select',valores:null,opcionesEscritura:{},seleccion:null,opcionesSelect:{},filtros:[],orden:[],offset:null,limite:null,single:null,ignoradas:[]};
  for(const [m,a] of ops){
   switch(m){
    case 'select':if(r.accion==='select'){r.seleccion=a[0]??'*';r.opcionesSelect=a[1]||{};}else{r.seleccion=a[0]??'*';r.retorno=true;}break;
    case 'insert':case 'upsert':case 'update':r.accion=m;r.valores=a[0];r.opcionesEscritura=a[1]||{};break;
    case 'delete':r.accion='delete';r.opcionesEscritura=a[0]||{};break;
    case 'eq':case 'neq':case 'gt':case 'gte':case 'lt':case 'lte':case 'like':case 'ilike':case 'is':case 'in':r.filtros.push({col:a[0],op:m,val:a[1]});break;
    case 'contains':r.filtros.push({col:a[0],op:'cs',val:a[1]});break;
    case 'containedBy':r.filtros.push({col:a[0],op:'cd',val:a[1]});break;
    case 'overlaps':r.filtros.push({col:a[0],op:'ov',val:a[1]});break;
    case 'match':for(const [k,v] of Object.entries(a[0]||{}))r.filtros.push({col:k,op:'eq',val:v});break;
    case 'not':r.filtros.push({col:a[0],op:'not.'+a[1],val:a[2],texto:true});break;
    case 'filter':r.filtros.push({col:a[0],op:a[1],val:a[2],texto:true});break;
    case 'or':if(a[1]?.foreignTable||a[1]?.referencedTable){r.ignoradas.push('or en tabla incrustada');break;}r.filtros.push({or:a[0]});break;
    case 'order':if(a[1]?.foreignTable||a[1]?.referencedTable){r.ignoradas.push('order en tabla incrustada');break;}r.orden.push({col:a[0],asc:a[1]?.ascending!==false,nulos:a[1]?.nullsFirst});break;
    case 'range':if(a[2]?.foreignTable||a[2]?.referencedTable){r.ignoradas.push('range en tabla incrustada');break;}r.offset=a[0];r.limite=a[1]-a[0]+1;break;
    case 'limit':if(a[1]?.foreignTable||a[1]?.referencedTable){r.ignoradas.push('limit en tabla incrustada');break;}r.limite=a[0];break;
    case 'single':r.single='single';break;case 'maybeSingle':r.single='maybe';break;
    case 'abortSignal':case 'returns':case 'overrideTypes':case 'setHeader':break;
    default:throw errorPg('PGRST100','Método no soportado por el doble e2e: '+m);
   }
  }
  return r;
 }
 function donde(tabla,alias,params,filtros){
  const w=filtros.map(f=>f.or!==undefined?logica(tabla,alias,params,f.or,'or'):condicion(tabla,alias,params,f.col,f.op,f.texto&&f.op.replace('not.','')!=='in'?sinComillas(String(f.val)):f.val,!!f.texto));
  return w.length?' where '+w.join(' and '):'';
 }
 function ordenSql(tabla,alias,orden){
  const o=orden.map(x=>{const c=columna(tabla,alias,x.col);if(c.ausente)return null;return `${c.sql} ${x.asc?'asc':'desc'}${x.nulos===true?' nulls first':x.nulos===false?' nulls last':''}`;}).filter(Boolean);
  return o.length?' order by '+o.join(','):'';
 }
 function columnasEscritura(tabla,filas){
  const cols=cat.tablas.get(tabla),todas=[...new Set(filas.flatMap(f=>Object.keys(f||{})))];
  const malas=todas.filter(c=>!cols.has(c));
  if(malas.length){if(estrictas.has(tabla))throw errorPg('PGRST204',`Could not find the '${malas[0]}' column of '${tabla}' in the schema cache`);avisar(`columnas no simuladas omitidas al escribir ${tabla}: ${malas.join(',')}`);}
  return todas.filter(c=>cols.has(c));
 }
 async function tabla(spec){
  await catalogo();
  const t=spec.table;
  if(spec.esquema&&spec.esquema!=='public')throw errorPg('PGRST106','Esquema no expuesto: '+spec.esquema);
  const r=analizar(spec.ops||[]);r.ignoradas.forEach(x=>avisar(x+' ('+t+')'));
  if(!cat.tablas.has(t)||(r.accion==='select'&&cat.sinGrant.has(t))){
   if(r.accion!=='select')throw errorPg('42P01',`relation "public.${t}" does not exist`);
   avisar((cat.tablas.has(t)?'tabla mínima sin GRANT ':'tabla no simulada ')+t+' (lectura vacía)');
   if(r.single==='single')return {data:null,error:{code:'PGRST116',message:'JSON object requested, multiple (or no) rows returned',details:'The result contains 0 rows',hint:null},count:null,status:406};
   return {data:r.single?null:(r.opcionesSelect.head?null:[]),error:null,count:r.opcionesSelect.count?0:null,status:200};
  }
  const params=[],a='t';
  if(r.accion==='select'){
   const w=donde(t,a,params,r.filtros);
   let lim=r.limite==null?MAX_FILAS:Math.min(r.limite,MAX_FILAS);
   const base=`select ${proyeccion(t,a,r.seleccion??'*')} from public.${q(t)} ${a}${w}${ordenSql(t,a,r.orden)} limit ${Math.max(0,lim|0)}${r.offset?' offset '+(r.offset|0):''}`;
   const sql=`select coalesce(json_agg(x),'[]'::json) as data${r.opcionesSelect.count?`,(select count(*) from public.${q(t)} ${a}${w})::int as total`:''} from (${base}) x`;
   const res=(await ejecutar(sql,params,true)).rows[0];
   return final(res.data,r,res.total??null,r.opcionesSelect.head);
  }
  const ret=r.retorno?proyeccion(t,'x',r.seleccion):null;
  let sql;
  if(r.accion==='insert'||r.accion==='upsert'){
   const filas=Array.isArray(r.valores)?r.valores:[r.valores];const cols=columnasEscritura(t,filas);
   params.push(JSON.stringify(filas));
   const lista=cols.map(q).join(',');
   sql=`insert into public.${q(t)} as x (${lista}) select ${lista} from json_populate_recordset(null::public.${q(t)},$1::json)`;
   if(r.accion==='upsert'){
    const conf=r.opcionesEscritura.onConflict?String(r.opcionesEscritura.onConflict).split(',').map(s=>s.trim()):cat.pks.get(t)||['id'];
    sql+=` on conflict (${conf.map(q).join(',')}) `+(r.opcionesEscritura.ignoreDuplicates||!cols.filter(c=>!conf.includes(c)).length?'do nothing':'do update set '+cols.filter(c=>!conf.includes(c)).map(c=>`${q(c)}=excluded.${q(c)}`).join(','));
   }
  }else if(r.accion==='update'){
   const cols=columnasEscritura(t,[r.valores]);if(!cols.length)throw errorPg('PGRST100','Actualización sin columnas');
   params.push(JSON.stringify(r.valores));
   sql=`update public.${q(t)} as x set (${cols.map(q).join(',')}) = (select ${cols.map(q).join(',')} from json_populate_record(null::public.${q(t)},$1::json))`+donde(t,'x',params,r.filtros);
  }else{
   sql=`delete from public.${q(t)} as x`+donde(t,'x',params,r.filtros);
  }
  if(ret){sql=`with x as (${sql} returning *) select coalesce(json_agg(y),'[]'::json) as data,(select count(*) from x)::int as total from (select ${ret} from x) y`;}
  else sql=`with x as (${sql} returning 1) select null::json as data,(select count(*) from x)::int as total`;
  const res=(await ejecutar(sql,params,true)).rows[0];
  return final(res.data,r,r.opcionesEscritura.count?res.total:null,false,!ret);
 }
 function final(data,r,count,head,sinRetorno=false){
  if(sinRetorno)return {data:null,error:null,count,status:r.accion==='insert'?201:204};
  if(head)return {data:null,error:null,count,status:200};
  if(r.single){
   const n=Array.isArray(data)?data.length:0;
   if(n===1)return {data:data[0],error:null,count,status:200};
   if(n===0&&r.single==='maybe')return {data:null,error:null,count,status:200};
   return {data:null,error:{code:'PGRST116',message:'JSON object requested, multiple (or no) rows returned',details:`The result contains ${n} rows`,hint:null},count,status:406};
  }
  return {data,error:null,count,status:200};
 }
 async function rpc(spec){
  await catalogo();
  const nombre=spec.rpc,params=spec.params||{},claves=Object.keys(params);
  if(!ID.test(nombre))throw errorPg('PGRST100','Nombre de RPC inválido');
  const cands=(cat.funciones.get(nombre)||[]).filter(f=>claves.every(k=>f.entradas.some(a=>a.nombre===k))&&f.entradas.every(a=>a.opcional||claves.includes(a.nombre)));
  if(cands.length!==1){const e=errorPg(cands.length?'PGRST203':'PGRST202',cands.length?`Could not choose the best candidate function between: public.${nombre}`:`Could not find the function public.${nombre}(${claves.sort().join(', ')}) in the schema cache`);e.noExiste=!cands.length;throw e;}
  const f=cands[0],sqlParams=[];
  const args=claves.map(k=>{const a=f.entradas.find(x=>x.nombre===k);const v=params[k];
   if(v===null||v===undefined)return `${q(k)}=>null::${a.tipo}`;
   if(/\[\]$/.test(a.tipo))return `${q(k)}=>${Array.isArray(v)?arreglo(sqlParams,v,a.tipo):valor(sqlParams,v,a.tipo)}`;
   return `${q(k)}=>${valor(sqlParams,v,a.tipo)}`;}).join(',');
  const llamada=`public.${q(nombre)}(${args})`;
  const r=analizar(spec.ops||[]);
  if(f.retset||f.tipoRet==='c'){
   // Resultado de conjunto: admite filtros/orden/rango como una tabla.
   const cmp={eq:'=',neq:'<>',gt:'>',gte:'>=',lt:'<',lte:'<='};
   const w=r.filtros.length?' where '+r.filtros.map(x=>{
    if(x.or!==undefined||!(x.op in cmp||x.op==='in'||x.op==='is'))throw errorPg('PGRST100','Filtro sobre RPC no soportado por el doble: '+(x.op||'or'));
    if(x.op==='is')return `x.${q(x.col)} is ${x.val===null||x.val==='null'?'null':String(x.val)==='true'?'true':'false'}`;
    if(x.op==='in')return `x.${q(x.col)}::text = any(${arreglo(sqlParams,listaPostgrest(x.val),'text')})`;
    return `x.${q(x.col)}::text ${cmp[x.op]} ${valor(sqlParams,x.val,'text')}`;}).join(' and '):'';
   const ord=r.orden.length?' order by '+r.orden.map(o=>`x.${q(o.col)} ${o.asc?'asc':'desc'}`).join(','):'';
   const sql=f.retset?`select coalesce(json_agg(x),'[]'::json) as data from (select * from ${llamada} x${w}${ord}${r.limite!=null?' limit '+(r.limite|0):''}${r.offset?' offset '+(r.offset|0):''}) x`
    :`select to_json(${llamada}) as data`;
   const res=(await ejecutar(sql,sqlParams,true)).rows[0];
   return f.retset?final(res.data,r,null,false):{data:res.data,error:null,count:null,status:200};
  }
  const res=(await ejecutar(`select to_json(${llamada}) as data`,sqlParams,true)).rows[0];
  return {data:f.ret==='void'?null:res.data,error:null,count:null,status:200};
 }
 return {tabla,rpc,catalogo,invalidar:()=>{cat=null;}};
}

// ---------------------------------------------------------------- adaptadores de RPC ausentes en el entorno
// Sólo para poder navegar (padrón, calendario, conteos). Se ejecutan como el usuario (RLS activa) sobre las tablas
// de PGlite; no reproducen lógica de producción de cheques.
const ADAPTADORES={
 async control_padron_centro_rapido({p_obra},{sql}){
  const ve=(await sql('select public.app_ve_obra($1::uuid) v',[p_obra])).rows[0].v;
  if(!ve)throw errorPg('42501','Sin acceso al centro');
  const t=(await sql(`select coalesce(json_agg(w order by w.no_trab,w.id),'[]'::json) d from public.trabajadores w where w.obra_id=$1::uuid and not coalesce(w.eliminado,false)`,[p_obra])).rows[0].d;
  const casos=(await sql(`select coalesce(json_agg(c),'[]'::json) d from public.control_altas_bajas_cortas c where c.obra_id=$1::uuid`,[p_obra]).catch(()=>({rows:[{d:[]}]}))).rows[0].d;
  return {obra_id:p_obra,trabajadores:t,acuses:[],casos};
 },
 async control_conteo_centros_rapido({p_obras},{sql}){
  const r=(await sql(`select o::text id,(select count(*) from public.trabajadores w where w.obra_id=o and w.estatus<>'BAJA' and not coalesce(w.eliminado,false))::int n from unnest(array(select json_array_elements_text($1::json))::uuid[]) o`,[JSON.stringify(p_obras||[])])).rows;
  return Object.fromEntries(r.map(x=>[x.id,x.n]));
 },
 // Contrato de la migración de rendimiento: un jsonb por cierre, sin snapshot, con resumen.
 async control_cierres_resumen({p_obra,p_cierre=null},{sql}){
  return (await sql(`select coalesce(json_agg((to_jsonb(c)-'snapshot')||jsonb_build_object('resumen',jsonb_build_object('desde',c.snapshot->>'desde','hasta',c.snapshot->>'hasta','semana',c.semana,'periodo',c.periodo,
    'con_items',coalesce(jsonb_typeof(c.snapshot->'items')='array',false),
    'trabajadores',(select coalesce(jsonb_agg(distinct o.trabajador_id),'[]'::jsonb) from public.control_obligaciones_pago o where o.cierre_id=c.id),
    'numeros',(select coalesce(jsonb_agg(distinct o.numero),'[]'::jsonb) from public.control_obligaciones_pago o where o.cierre_id=c.id and o.numero is not null))) order by c.semana),'[]'::json) d
   from public.control_cierres_nomina c where c.obra_id=$1::uuid and ($2::uuid is null or c.id=$2::uuid)`,[p_obra,p_cierre])).rows[0].d;
 },
 async control_periodos_nomina({p_accion,p_datos},{sql}){
  if(p_accion!=='LISTAR')throw errorPg('P0001','Acción de calendario no disponible en la prueba e2e: '+p_accion);
  const o=p_datos?.obra_id;
  const r=(await sql(`select o.id,o.empresa_codigo,coalesce(o.semana_base,o.fecha_inicio) base,public.app_ve_obra(o.id) ve from public.obras o where o.id=$1::uuid`,[o])).rows[0];
  if(!r||!r.ve)throw errorPg('42501','Sin acceso al centro');
  const base=new Date((r.base instanceof Date?r.base.toISOString():String(r.base)).slice(0,10)+'T12:00:00Z'),dia=(n)=>{const d=new Date(base);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  const periodos=Array.from({length:30},(_,i)=>({periodo_id:crypto.createHash('md5').update(o+':'+(i+1)).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*/,'$1-$2-$3-$4-$5'),
   obra_id:o,semana:i+1,anio:Number(dia(i*7).slice(0,4)),periodicidad:'SEMANAL',clase:'ORDINARIO',numero_noi:i+1,desde:dia(i*7),hasta:dia(i*7+6),fecha_pago:dia(i*7+4),claves_compatibles:[]}));
  return {obra_id:o,empresa_codigo:r.empresa_codigo,periodos,e2e:true};
 }
};

// ---------------------------------------------------------------- base local
// CHEQUES_E2E_MIGRACIONES: 'todas' (por omisión, las privadas presentes), 'ninguna' (código actual) o 'agente3,agente1'.
function migracionesPorOmision(){const m=(process.env.CHEQUES_E2E_MIGRACIONES||'todas').trim();return m==='todas'||m==='ninguna'?m:m.split(',').map(x=>x.trim()).filter(Boolean);}
// Ajustes mínimos a STUBS del entorno (no a funciones copiadas de producción) para que la interfaz pueda recorrerlos:
//  - pagos_ahora() es SECURITY INVOKER y lee platinum_internal.prueba_reloj: el usuario necesita SELECT (producción: now()).
//  - el stub del despachador (NETO_CHEQUE) convierte la semana con ::integer y lee 'tipo'; la interfaz envía semana 'S10' y
//    tipo_pago (se normaliza con norm_semana y FINIQUITO desde tipo_pago).
// Base: con 'todas' y el soporte del agente 1 disponible (110000 sobre copias de producción y sus stubs) se usa
// scripts/soporte_cheques_obligaciones_pg.cjs; si no, el cargador común con la lista pedida.
function soporteObligaciones(){try{const O=require('./soporte_cheques_obligaciones_pg.cjs');return O.disponible()?O:null;}catch{return null;}}
async function crearBase(migraciones=migracionesPorOmision()){
 const O=migraciones==='todas'?soporteObligaciones():null;
 const env=O?await O.crear():await PG.crear({migraciones});
 env.origenE2E=O?'agente1+110000':'comun:'+(Array.isArray(migraciones)?migraciones.join(','):migraciones);
 return env;
}
async function ajustarStubs(env){
 const hechos=[];
 await env.db.exec('reset role');
 const reloj=(await env.db.query("select has_table_privilege('authenticated','platinum_internal.prueba_reloj','SELECT') p")).rows[0]?.p;
 if(!reloj){await env.db.exec('grant select on platinum_internal.prueba_reloj to authenticated');hechos.push('SELECT prueba_reloj');}
 const def=(await env.db.query("select pg_get_functiondef('platinum_internal.rpc(text,jsonb)'::regprocedure) d")).rows[0]?.d||'';
 if(def.includes('no incluida en el entorno de cheques')&&def.includes("(p_datos->>'semana')::integer")){
  await env.db.exec(def.split("(p_datos->>'semana')::integer").join("public.norm_semana(p_datos->>'semana')")
   .split("coalesce(p_datos->>'tipo','NOMINA')").join("coalesce(p_datos->>'tipo',case when p_datos->>'tipo_pago'='FINIQUITO' then 'FINIQUITO' end,'NOMINA')"));
  hechos.push('stub rpc NETO_CHEQUE: semana con norm_semana y tipo desde tipo_pago');
 }
 return hechos;
}

// ---------------------------------------------------------------- sesión de prueba (una base + un contexto de navegador)
async function iniciar(pw,{headless=true}={}){
 const servidor=await servidorEstatico();
 const navegador=await pw.chromium.launch({headless,args:['--no-proxy-server']});
 const abiertas=new Set();
 async function sesion({perfil='operadorA',env=null,migraciones=migracionesPorOmision(),estrictas,viewport={width:1366,height:900}}={}){
  const propia=!env;
  if(!env){env=await crearBase(migraciones);await env.sql("set timezone='UTC'");env.ajustesE2E=await ajustarStubs(env);}
  // Cola única por base: env.sql cambia de rol en la única conexión; dos solicitudes no pueden intercalarse.
  if(!env.__enCola){let cola=Promise.resolve();env.__enCola=fn=>{const p=cola.then(fn,fn);cola=p.catch(()=>{});return p;};}
  const enCola=env.__enCola;
  const registro=[],avisos=new Map(),reglas=[];
  const avisar=m=>avisos.set(m,(avisos.get(m)||0)+1);
  const ctx=await navegador.newContext({viewport,acceptDownloads:true,serviceWorkers:'block'});
  let activo=perfil;
  const usuario=p=>{const u=p&&PG.USUARIOS[p];return u?{id:u.id,email:u.email,role:'authenticated',aud:'authenticated',app_metadata:{provider:'email'},user_metadata:{}}:null;};
  const trad=crearTraductor({estrictas,avisar,ejecutar:(texto,params=[],comoUsuario=false)=>env.sql(texto,params,comoUsuario?activo:undefined)});
  await ctx.exposeFunction('__e2eSesion',async(accion,email,_clave)=>{
   if(accion==='entrar'){const p=Object.keys(PG.USUARIOS).find(k=>PG.USUARIOS[k]?.email===String(email).toLowerCase());activo=p||null;return JSON.stringify({user:usuario(activo)});}
   if(accion==='salir'){activo=null;return 'null';}
   return JSON.stringify(usuario(activo));
  });
  await ctx.exposeFunction('__e2eSupabase',async carga=>{
   const spec=JSON.parse(carga),n=registro.length+1,t0=Date.now();
   const entrada={n,perfil:activo,tipo:spec.rpc?'rpc':'tabla',nombre:spec.rpc||spec.table,accion:spec.rpc?(spec.params?.p_accion||''):((spec.ops||[]).find(([m])=>['insert','upsert','update','delete'].includes(m))?.[0]||'select'),params:spec.rpc?spec.params:undefined,ops:spec.ops};
   registro.push(entrada);
   const regla=reglas.find(r=>!r.agotada&&r.filtro(entrada,spec));if(regla&&regla.unaVez)regla.agotada=true;
   let res;
   try{
    if(regla?.retrasoMs)await new Promise(r=>setTimeout(r,regla.retrasoMs));
    if(regla?.errorAntes)throw errorPg(regla.errorAntes.code||'E2E01',regla.errorAntes.message||'Falla inyectada antes de ejecutar');
    res=await enCola(async()=>{
     if(!spec.rpc)return trad.tabla(spec);
     try{return await trad.rpc(spec);}
     catch(e){if(e.noExiste&&ADAPTADORES[spec.rpc]){entrada.adaptador=true;return {data:await ADAPTADORES[spec.rpc](spec.params||{},{sql:(t,p)=>env.sql(t,p,activo)}),error:null,count:null,status:200};}throw e;}
    });
    if(regla?.errorDespues)throw errorPg(regla.errorDespues.code||'E2E02',regla.errorDespues.message||'Falla inyectada después de ejecutar (la base ya confirmó)');
   }catch(e){res={data:null,error:aError(e),count:null,status:400};if(e.noExiste)entrada.noSimulada=true;}
   entrada.ms=Date.now()-t0;entrada.error=res.error;entrada.filas=Array.isArray(res.data)?res.data.length:res.data==null?0:1;
   return JSON.stringify(res);
  });
  // Diálogos: se aceptan; si un prompt pide escribir una frase de confirmación, se escribe (como lo haría la persona).
  const errores=[],consola=[],bloqueadas=[],dialogos=[];let responder=d=>{const m=d.type()==='prompt'&&d.message().match(/Escribe\s+([A-ZÁÉÍÓÚÑ0-9 ]+?)\s+para confirmar/);return m?d.accept(m[1]):d.accept();};
  const LIB=librerias();
  await ctx.route('**/*',async route=>{
   const u=route.request().url();
   if(u.startsWith(servidor.base+'/')&&!LOCAL.test(u))return route.continue();
   const lib=LIB.find(([k])=>clave(u).includes(k));
   if(lib&&(LOCAL.test(u)||/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/.test(u)))return route.fulfill({status:200,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:lib[1]});
   bloqueadas.push(u.slice(0,160));return route.abort('blockedbyclient');
  });
  await ctx.addInitScript(INIT_PAGINA);
  const page=await ctx.newPage();
  page.on('pageerror',e=>errores.push(String(e.message).slice(0,300)));
  page.on('console',m=>{if(m.type()==='error')consola.push(m.text().slice(0,300));});
  page.on('dialog',async d=>{dialogos.push({tipo:d.type(),mensaje:d.message().slice(0,400)});try{await responder(d);}catch{}});
  const h={env,page,ctx,registro,avisos,errores,consola,bloqueadas,dialogos,base:servidor.base,IDS:PG.IDS,
   get perfil(){return activo;},
   usarPerfil(p){activo=p;},
   responderDialogos(fn){responder=fn;},
   // Inyección de fallas: filtro(entrada,spec) → {retrasoMs, errorAntes:{message}, errorDespues:{message}, unaVez}
   alInvocar(filtro,regla){const r={filtro,...regla};reglas.push(r);return ()=>{r.agotada=true;};},
   sql:(texto,params=[],perfilSql)=>enCola(()=>env.sql(texto,params,perfilSql)),
   // Siembra de escenario como propietario y sin triggers (datos sintéticos de partida, no una operación de usuario).
   sembrar:texto=>enCola(async()=>{await env.db.exec('reset role');await env.db.exec('set session_replication_role=replica');try{await env.db.exec(texto);}finally{await env.db.exec('set session_replication_role=origin');}}),
   // Piezas del contrato presentes en la base local (funciones públicas y columnas de cheques).
   async contrato(){const c=await enCola(()=>trad.catalogo());return {funciones:new Set(c.funciones.keys()),cheques:new Set(c.tablas.get('cheques')?.keys()||[])};},
   // RPC desde la página (mismo camino que la interfaz: doble → PGlite con el perfil activo).
   rpcPagina:(nombre,args)=>page.evaluate(([n,a])=>sb.rpc(n,a).then(r=>({data:r.data,error:r.error})),[nombre,args]),
   ultimas:(n=4)=>registro.slice(-n).map(r=>`${r.tipo}:${r.nombre}${r.accion?'/'+r.accion:''}→${r.error?'ERR '+(r.error.code||'')+' '+String(r.error.message).slice(0,120):'ok'}`),
   rpc:(nombre,args,perfilRpc)=>enCola(()=>env.rpc(nombre,args,perfilRpc)),
   huella:()=>enCola(()=>env.huella()),
   emitir:(tabla,evento,nuevo,viejo)=>page.evaluate(([t,e,n,v])=>window.__E2E_RT.emitir(t,e,n,v),[tabla,evento,nuevo,viejo]),
   toasts:()=>page.evaluate(()=>window.__E2E?.toasts||[]).catch(()=>[]),
   async entrar({obra=PG.IDS.obraA}={}){
    await page.goto(servidor.base+'/index.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.getElementById('scr-app')?.dataset.nav==='empresa'||!document.getElementById('scr-login')?.classList.contains('hide'),null,{timeout:30000});
    const enLogin=await page.evaluate(()=>!document.getElementById('scr-login')?.classList.contains('hide'));
    if(enLogin)throw Error('La sesión del perfil '+activo+' no abrió la aplicación');
    await page.click('#empresa-selector .empresa-btn');
    await page.waitForFunction(()=>document.getElementById('scr-app')?.dataset.nav==='obra',null,{timeout:15000});
    if(obra)await h.abrirCentro(obra);
   },
   async abrirCentro(obra){
    const boton=page.locator(`.obra-tab[onclick*="${obra}"]`);
    if(!await boton.count())throw Error('El centro no aparece en la barra de centros para '+activo);
    await boton.first().click();
    await page.waitForFunction(id=>OBRA?.id===id&&document.getElementById('nav-loading')?.classList.contains('hide')&&!NAV_BUSY,obra,{timeout:30000});
   },
   async abrirGestionCheques(){
    await page.evaluate(()=>navGestionCheques());
    await page.waitForFunction(()=>chequesCentroVerificados()&&!!document.getElementById('gq-tbody')&&!document.getElementById('cs-gestion')?.hidden,null,{timeout:30000});
    await h.esperarLista();
   },
   // La lista nueva se consulta en el servidor (control_cheques_listar): espera a que no diga «Consultando…».
   esperarLista:(ms=20000)=>page.waitForFunction(()=>{const b=document.getElementById('gq-tbody');return !!b&&!/Consultando cheques/.test(b.textContent)&&!/Consultando/.test(document.getElementById('gq-progreso')?.textContent||'');},null,{timeout:ms}),
   // Filas visibles de la tabla de gestión: id, nombre, semana, importe, estatus, folios.
   filasGestion:()=>page.$$eval('#gq-tbody tr[data-cheque]',trs=>trs.map(tr=>{const td=tr.querySelectorAll('td');return {id:tr.dataset.cheque,texto:tr.innerText.replace(/\s+/g,' ').trim(),estatus:tr.querySelector('.gq-estatus .badge')?.textContent.trim()};})),
   async cerrar(){abiertas.delete(h);try{await ctx.close();}catch{}if(propia)try{await enCola(()=>env.cerrar());}catch{}}
  };
  abiertas.add(h);
  return h;
 }
 return {servidor,navegador,sesion,base:servidor.base,
  async cerrar(){for(const h of [...abiertas])await h.cerrar();try{await navegador.close();}catch{}await servidor.cerrar();}};
}

module.exports={crearBase,migracionesPorOmision,ajustarStubs,leer,estado,requerir,vigilante,iniciar,paginaFuentes,servidorEstatico,crearTraductor,ADAPTADORES,DOBLE_CLIENTE,IDS:PG.IDS,USUARIOS:PG.USUARIOS,REPO};
