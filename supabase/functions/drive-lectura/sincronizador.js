// Sincronización incremental de una carpeta de Drive con PLATINUM (17/12/2026). Sólo lectura en Drive.
// - Inventario inicial completo con punto de control por página (reanudable) y cursor de cambios tomado ANTES de enumerar.
// - Cambios por changes.list desde el cursor guardado (idempotente); avisos de changes.watch sólo disparan esta lectura.
// - Antes de guardar o leer cualquier archivo se confirma que pertenece al árbol de la carpeta raíz autorizada.
// - Cola acotada en el servidor; cada archivo con sus propios errores y reintentos; pausa y reanudación.
// - Nunca descarga la carpeta completa en cada pasada: sólo lo nuevo o modificado.

import {EXPORTAR,ErrorDrive} from './drive-api.js';

const extension=n=>{const m=/\.([A-Za-z0-9]{1,10})$/.exec(n||'');return m?m[1].toLowerCase():null;};
async function sha256(b){const d=new Uint8Array(await crypto.subtle.digest('SHA-256',b));return Array.from(d,x=>x.toString(16).padStart(2,'0')).join('');}
const CARPETA='application/vnd.google-apps.folder',ATAJO='application/vnd.google-apps.shortcut';

export function crearSincronizador({drive,servicio,clasificador,reloj=()=>Date.now(),presupuestoMs=45000,tamPagina=1000,tamCambios=500,lote=5,direccionAvisos=null,nuevoId=()=>crypto.randomUUID()}){
 const inicio=reloj(),queda=()=>presupuestoMs-(reloj()-inicio);
 const resumen={inventario:0,cambios:0,leidos:0,errores:0,rechazados:0,verificada:false,avisos:null};

 // ── Pertenencia al árbol: raíz, carpetas conocidas en PLATINUM o subida por padres (sólo metadatos).
 function crearArbol(con){
  const cache=new Map([[con.carpeta_raiz,{en:true,ruta:'',prof:0}]]);
  async function carpeta(id,profundidad=0){
   if(cache.has(id))return cache.get(id);
   const db=await servicio('ARBOL',{conexion:con.id,ids:[id]});
   if(db.carpetas?.[id]){const v={en:true,ruta:db.carpetas[id].ruta,prof:db.carpetas[id].profundidad};cache.set(id,v);return v;}
   if(profundidad>60){const v={en:false};cache.set(id,v);return v;}
   let m;try{m=await drive.padres(id);}catch(e){if(e instanceof ErrorDrive&&e.sinAcceso){const v={en:false};cache.set(id,v);return v;}throw e;}
   if(m.trashed||!m.parents?.length){const v={en:false};cache.set(id,v);return v;}
   const p=await carpeta(m.parents[0],profundidad+1);
   const v=p.en?{en:true,ruta:p.ruta?p.ruta+'/'+m.name:m.name,prof:p.prof+1}:{en:false};
   cache.set(id,v);return v;
  }
  return {carpeta,
   conocer(id,ruta,prof){cache.set(id,{en:true,ruta,prof});},
   // Ubica un archivo por su padre; devuelve el elemento listo para guardar o null si está fuera del árbol.
   async ubicar(f){
    if(!f||f.id===con.carpeta_raiz||!f.parents?.length)return null;
    const padre=f.parents[0],p=await carpeta(padre);
    if(!p.en)return null;
    if(f.mimeType===CARPETA)cache.set(f.id,{en:true,ruta:p.ruta?p.ruta+'/'+f.name:f.name,prof:p.prof+1});
    return {padre,ruta:p.ruta?p.ruta+'/'+f.name:f.name,prof:p.prof+1};
   }};
 }
 async function elemento(con,arbol,f,u){
  const tipo=f.mimeType===CARPETA?'CARPETA':f.mimeType===ATAJO?'ACCESO_DIRECTO':f.mimeType?.startsWith('application/vnd.google-apps.')?'WORKSPACE':'ARCHIVO';
  let atajo={};
  if(tipo==='ACCESO_DIRECTO'){
   // El destino sólo se considera dentro del alcance si también pertenece al árbol; nunca se lee un destino externo.
   let en=false;const d=f.shortcutDetails?.targetId;
   if(d&&/^[A-Za-z0-9_-]{10,200}$/.test(d)){
    if(f.shortcutDetails.targetMimeType===CARPETA)en=(await arbol.carpeta(d)).en;
    else{try{const m=await drive.padres(d);en=!m.trashed&&!!m.parents?.length&&(await arbol.carpeta(m.parents[0])).en;}catch(e){if(!(e instanceof ErrorDrive&&e.sinAcceso))throw e;}}
   }
   atajo={acceso_directo_destino:d||null,acceso_directo_mime:f.shortcutDetails?.targetMimeType||null,acceso_directo_en_arbol:en};
  }
  return {file_id:f.id,padre_arbol:u.padre,ruta:u.ruta,profundidad:u.prof,nombre:f.name,mime:f.mimeType,extension:tipo==='ARCHIVO'?extension(f.name):null,
   tamano:f.size!=null?Number(f.size):null,version:f.version!=null?Number(f.version):0,md5:f.md5Checksum||null,sha256:f.sha256Checksum?String(f.sha256Checksum).toLowerCase():null,
   modificado:f.modifiedTime||null,creado:f.createdTime||null,enlace:f.webViewLink||null,unidad_id:f.driveId||null,padres:f.parents||[],tipo,
   exportar_como:tipo==='WORKSPACE'?(EXPORTAR[f.mimeType]||null):null,...atajo};
 }

 async function verificar(con){
  // Confirma lectura de la raíz y reporta el acceso efectivo (sin pedir ni usar permisos de escritura).
  const [yo,raiz]=await Promise.all([drive.about(),drive.raiz(con.carpeta_raiz)]);
  if(raiz.mimeType!==CARPETA||raiz.trashed)throw Object.assign(new Error('La raíz no es una carpeta vigente'),{codigo:'RAIZ_INVALIDA'});
  const cap=raiz.capabilities||{};
  const excede=['canEdit','canAddChildren','canShare','canTrash'].filter(k=>cap[k]);
  await servicio('VERIFICADA',{conexion:con.id,identidad:yo?.user?.emailAddress||null,unidad_tipo:raiz.driveId?'UNIDAD_COMPARTIDA':'MI_UNIDAD',unidad_id:raiz.driveId||null});
  if(excede.length)await servicio('AUDITAR',{conexion:con.id,accion:'ACCESO_EXCEDE_LECTURA',detalle:{capacidades:excede}});
  resumen.verificada=true;resumen.acceso_excede_lectura=excede;
  return {unidad_id:raiz.driveId||null};
 }

 async function inventariar(con,arbol,frente){
  while(frente&&queda()>8000){
   const r=await drive.hijos(frente.carpeta,{pageToken:frente.token,pageSize:tamPagina,driveId:con.unidad_id});
   const base={carpeta:frente.carpeta,ruta:frente.ruta||'',prof:frente.profundidad||0};
   const elementos=[];
   for(const f of r.files||[]){
    if(f.trashed)continue;
    const u={padre:base.carpeta,ruta:base.ruta?base.ruta+'/'+f.name:f.name,prof:base.prof+1};
    elementos.push(await elemento(con,arbol,f,u));
   }
   const g=await servicio('INVENTARIO_PAGINA',{conexion:con.id,carpeta:frente.carpeta,token:frente.token||null,siguiente:r.nextPageToken||null,elementos});
   if(!g.ok)throw Object.assign(new Error('Punto de control del inventario distinto'),{codigo:'PUNTO_DE_CONTROL'});
   for(const x of elementos)if(x.tipo==='CARPETA')arbol.conocer(x.file_id,x.ruta,x.profundidad);
   resumen.inventario+=g.guardados;resumen.rechazados+=g.rechazados;
   frente=g.frente||null;
  }
  if(!frente)await servicio('INVENTARIO_FIN',{conexion:con.id});
  return !frente;
 }

 async function cambios(con,arbol){
  let cursor=con.cursor,frente=null;
  while(cursor&&queda()>8000){
   const r=await drive.cambios(cursor,{driveId:con.unidad_id,pageSize:tamCambios});
   const lista=[];
   for(const ch of r.changes||[]){
    if(ch.changeType&&ch.changeType!=='file')continue;
    const f=ch.file;
    if(ch.removed||!f){lista.push({file_id:ch.fileId,tipo:'SIN_ACCESO'});continue;}
    if(f.trashed){lista.push({file_id:f.id,tipo:'EN_PAPELERA'});continue;}
    // Cada cambio o movimiento vuelve a comprobar la pertenencia al árbol.
    const u=await arbol.ubicar(f);
    lista.push(u?{file_id:f.id,tipo:'EN_ARBOL',elemento:await elemento(con,arbol,f,u)}:{file_id:f.id,tipo:'FUERA_DE_ARBOL'});
   }
   const siguiente=r.nextPageToken||r.newStartPageToken||null;
   const g=await servicio('CAMBIOS',{conexion:con.id,cambios:lista,cursor:siguiente});
   resumen.cambios+=g.aplicados;resumen.rechazados+=g.rechazados;
   con.cursor=siguiente||con.cursor;
   cursor=r.nextPageToken?siguiente:null;
   frente=g.frente||null;
  }
  return frente;
 }

 async function procesar(con,arbol){
  while(queda()>10000){
   const t=await servicio('TOMAR',{conexion:con.id,n:lote});
   if(t.pausada||!t.filas?.length)return;
   for(const f of t.filas){
    if(queda()<6000)return; // el plazo vencido devuelve lo tomado a la cola
    const ctx={conexion:con.id,lote:t.lote,file_id:f.file_id,version:f.version};
    try{
     // Vuelve a confirmar versión y pertenencia antes de leer el contenido.
     const m=await drive.metadatos(f.file_id);
     const u=m.trashed?null:await arbol.ubicar(m);
     if(!u){await servicio('CAMBIOS',{conexion:con.id,cambios:[{file_id:f.file_id,tipo:m.trashed?'EN_PAPELERA':'FUERA_DE_ARBOL'}]});
      await servicio('DESCARTAR',{...ctx,motivo:'Fuera del árbol autorizado al momento de leer'});continue;}
     if(Number(m.version)!==Number(f.version)){
      await servicio('CAMBIOS',{conexion:con.id,cambios:[{file_id:f.file_id,tipo:'EN_ARBOL',elemento:await elemento(con,arbol,m,u)}]});
      await servicio('DESCARTAR',{...ctx,motivo:'Hay una versión más reciente'});continue;}
     const bytes=f.tipo==='WORKSPACE'?await drive.exportar(f.file_id,f.exportar_como):await drive.descargar(f.file_id);
     const huella=await sha256(bytes);
     if(f.tipo==='ARCHIVO'&&m.sha256Checksum&&String(m.sha256Checksum).toLowerCase()!==huella){
      await servicio('ERROR',{...ctx,error:'La huella leída no coincide con la de Drive',definitivo:false});resumen.errores++;continue;}
     const r=await clasificador.clasificar({meta:{nombre:f.nombre,ruta:f.ruta,extension:f.extension,mime:f.mime},bytes,mime:f.tipo==='WORKSPACE'?f.exportar_como:f.mime});
     await servicio('RESULTADO',{...ctx,sha256:huella,lectura:r.lectura,motivo:r.motivo,categoria:r.categoria,clasificacion:r.clasificacion,campos:r.campos});
     resumen.leidos++;
    }catch(e){
     resumen.errores++;
     const sinAcceso=e instanceof ErrorDrive&&e.sinAcceso;
     if(sinAcceso)await servicio('CAMBIOS',{conexion:con.id,cambios:[{file_id:f.file_id,tipo:'SIN_ACCESO'}]});
     // Mensajes sin contenido del archivo ni credenciales.
     const msg=e instanceof ErrorDrive?e.message:('Lectura no completada: '+String(e?.message||e).slice(0,160));
     await servicio('ERROR',{...ctx,error:msg,definitivo:sinAcceso||(e instanceof ErrorDrive&&e.estado===413),lectura:e instanceof ErrorDrive&&e.estado===413?'NO_LEIBLE':null});
    }
   }
  }
 }

 async function avisos(con){
  // Canal de avisos de cambios: se renueva un día antes de vencer. Si Google lo rechaza, la lectura programada del feed cubre.
  if(!direccionAvisos||!con.cursor)return;
  const vence=con.canal?.expira?Date.parse(con.canal.expira):0;
  if(vence-reloj()>86400000)return;
  const canal={id:nuevoId(),token:nuevoId()+nuevoId(),direccion:direccionAvisos,expira:reloj()+6*86400000};
  try{
   const r=await drive.vigilar(con.cursor,canal,{driveId:con.unidad_id});
   await servicio('CANAL',{conexion:con.id,canal:{id:canal.id,recurso:r?.resourceId||null,expira:new Date(Number(r?.expiration||canal.expira)).toISOString(),token:canal.token}});
   if(con.canal?.id&&con.canal?.recurso)await drive.detenerCanal(con.canal.id,con.canal.recurso).catch(()=>{});
   resumen.avisos='RENOVADO';
  }catch(e){resumen.avisos='NO_DISPONIBLE';await servicio('AUDITAR',{conexion:con.id,accion:'AVISOS_NO_DISPONIBLES',detalle:{estado:e?.estado||null}});}
 }

 // Una pasada acotada en tiempo. Devuelve si quedó trabajo pendiente (para continuar en otra invocación).
 async function correr(conexionId,{verificarSiempre=false}={}){
  const b=await servicio('BLOQUEAR',{conexion:conexionId,segundos:Math.ceil(presupuestoMs/1000)+30});
  if(!b.ok)return {ocupado:true};
  try{
   let [con]=await servicio('CONEXIONES',{conexion:conexionId});
   if(verificarSiempre||['SIN_AUTORIZACION','SIN_ACCESO','ERROR'].includes(con.estado)){
    const v=await verificar(con);con.unidad_id=v.unidad_id;con.estado='LISTA';
   }
   if(b.pausada)return {pausada:true,...resumen};
   const arbol=crearArbol(con);
   let frente=con.inventario?.pendientes?.[0]||null;
   const semana=7*86400000;
   if(!frente&&(!con.cursor||!con.ultimo_inventario||reloj()-Date.parse(con.ultimo_inventario)>semana)){
    // Cursor de cambios antes del inventario: lo que cambie mientras se enumera se recupera con el feed.
    const cur=con.cursor?null:(await drive.cursorInicial(con.unidad_id)).startPageToken;
    const i=await servicio('INVENTARIO_INICIO',{conexion:con.id,corrida:nuevoId(),cursor:cur});
    frente=i.frente;if(cur)con.cursor=cur;
   }
   const fc=await cambios(con,arbol);if(fc&&!frente)frente=fc;
   const terminado=await inventariar(con,arbol,frente);
   await servicio('CONCILIAR',{conexion:con.id});
   await procesar(con,arbol);
   [con]=await servicio('CONEXIONES',{conexion:conexionId});
   await avisos(con);
   const cola=await servicio('COLA',{conexion:con.id});
   return {...resumen,inventario_terminado:terminado,pendiente:!terminado||cola.pendientes>0||cola.inventario>0};
  }catch(e){
   if(e?.message==='SIN_CREDENCIALES')await servicio('SIN_ACCESO',{conexion:conexionId,motivo:'SIN_CREDENCIALES',detalle:'Falta la cuenta de servicio de sólo lectura'});
   else if(e instanceof ErrorDrive&&(e.sinAcceso||e.estado===401||e.operacion==='oauth.token'))
    await servicio('SIN_ACCESO',{conexion:conexionId,motivo:'SIN_LECTURA',detalle:'La identidad no puede leer la carpeta raíz ('+e.estado+')'});
   else await servicio('ERROR_CONEXION',{conexion:conexionId,detalle:String(e?.message||e).slice(0,200)});
   throw e;
  }finally{await servicio('LIBERAR',{conexion:conexionId,bloqueo:b.bloqueo});}
 }
 return Object.freeze({correr,verificar,resumen});
}
