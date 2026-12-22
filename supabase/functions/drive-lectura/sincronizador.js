// Sincronización incremental de una carpeta de Drive con PLATINUM (17/12/2026). Sólo lectura en Drive.
// - Inventario inicial completo con punto de control por página (reanudable) y cursor de cambios tomado ANTES de enumerar.
// - Cambios por changes.list desde el cursor guardado (idempotente); avisos de changes.watch sólo disparan esta lectura.
// - Antes de guardar o leer cualquier archivo se confirma que pertenece al árbol de la carpeta raíz autorizada.
// - Cola acotada en el servidor; cada archivo con sus propios errores y reintentos; pausa y reanudación.
// - Nunca descarga la carpeta completa en cada pasada: sólo lo nuevo o modificado.

import {EXPORTAR,ErrorDrive} from './drive-api.js';

const extension=n=>{const m=/\.([A-Za-z0-9]{1,10})$/.exec(n||'');return m?m[1].toLowerCase():null;};
async function sha256(b){const d=new Uint8Array(await crypto.subtle.digest('SHA-256',b));return Array.from(d,x=>x.toString(16).padStart(2,'0')).join('');}
// Procesador que suele pedir la lectura de un archivo (ms), por tipo y tamaño, medido con 700 archivos reales de obra (22/12/2026).
// Sólo sirve para decidir ANTES de descargar si cabe en lo que queda de la pasada; lo que de verdad cuesta se mide al leer.
export function costoEstimado(f){
 const kb=Number(f?.tamano||0)/1024,x=String(f?.extension||'').toLowerCase();
 if(x==='pdf')return kb<=30?12:kb<=60?50:kb<=120?90:450;
 if(x==='xlsx'||x==='xlsm')return kb<=30?110:240;
 // El Excel 97-2003 se recorre completo (unos 200 ms por MB); un paquete ZIP cuesta lo que traiga dentro, hasta su propio tope.
 if(x==='xls')return Math.max(50,Math.round(kb*0.2));
 if(x==='zip')return kb<=60?50:kb<=250?180:600;
 if(x==='docx')return 50;
 if(f?.tipo==='WORKSPACE')return 150;
 return x==='xml'?6:15;
}
const CARPETA='application/vnd.google-apps.folder',ATAJO='application/vnd.google-apps.shortcut';

export function crearSincronizador({drive,servicio,clasificador,reloj=()=>Date.now(),presupuestoMs=45000,tamPagina=1000,tamCambios=500,lote=1,direccionAvisos=null,nuevoId=()=>crypto.randomUUID(),renovarCadaMs=15000,
 // Límite de procesador del servidor por ejecución: 2 s (la espera de red no cuenta). Cada pasada usa como máximo la mitad y
 // el resto de la cola sigue en la siguiente; un archivo pesado se lee solo, al inicio de una pasada.
 cpuMs=950,maxArchivos=25,cpuPorArchivoMs=14,medir=()=>(globalThis.performance?.now?.()??Date.now())}){
 const inicio=reloj(),queda=()=>presupuestoMs-(reloj()-inicio);
 const resumen={inventario:0,cambios:0,leidos:0,errores:0,rechazados:0,verificada:false,avisos:null,carpetas_perdidas:0,cambiaron_al_leer:0,devueltos:0,cpu_ms:0};
 // Bloqueo de la conexión: plazo holgado (una descarga con reintentos puede tardar más que el presupuesto) y renovación periódica.
 const PLAZO=Math.ceil(presupuestoMs/1000)+130;let bloqueo=null,renovado=0;
 async function renovar(con){
  if(!bloqueo||reloj()-renovado<renovarCadaMs)return;
  const r=await servicio('BLOQUEAR',{conexion:con.id,bloqueo,segundos:PLAZO});
  if(!r?.ok)throw Object.assign(new Error('Otra pasada tomó la conexión'),{codigo:'BLOQUEO_PERDIDO'});
  renovado=reloj();
 }

 // ── Pertenencia al árbol, comprobada EN VIVO contra Drive (memoria sólo durante esta pasada).
 // PLATINUM sólo aporta las rutas lógicas para mostrar; la decisión de si un archivo está dentro del árbol nunca depende sólo de
 // lo guardado (un aviso de movimiento perdido no permite leer un archivo que ya salió del árbol).
 // Además, sólo se consultan en Drive carpetas que ya se conocen DENTRO del árbol (enumeradas desde la raíz en esta pasada o
 // guardadas por PLATINUM): de un elemento ajeno nunca se piden metadatos; lo desconocido se trata como fuera del árbol y, si en
 // realidad está dentro, lo encuentra la enumeración desde la raíz.
 function crearArbol(con){
  const raiz=con.carpeta_raiz;let vivo,rutas,ajenas;
  function reiniciar(){vivo=new Map([[raiz,{en:true,padre:null}]]);rutas=new Map([[raiz,{ruta:'',prof:0}]]);ajenas=new Set();}
  reiniciar();
  async function conocida(id){
   if(rutas.has(id))return true;
   if(ajenas.has(id)||!/^[A-Za-z0-9_-]{10,200}$/.test(String(id)))return false;
   const db=await servicio('ARBOL',{conexion:con.id,ids:[id]});
   const c=db.carpetas?.[id];
   if(!c){ajenas.add(id);return false;}
   rutas.set(id,{ruta:c.ruta||'',prof:c.profundidad});return true;
  }
  async function enArbol(id,prof=0){
   if(vivo.has(id))return vivo.get(id).en;
   if(prof>60||!await conocida(id))return false;
   // Sólo identificador, padres, papelera y tipo de una carpeta ya conocida dentro del árbol.
   let m;try{m=await drive.padres(id);}catch(e){if(e instanceof ErrorDrive&&e.sinAcceso){vivo.set(id,{en:false,padre:null});return false;}throw e;}
   const padre=!m.trashed&&m.mimeType===CARPETA&&m.parents?.length?m.parents[0]:null;
   const en=padre?await enArbol(padre,prof+1):false;
   vivo.set(id,{en,padre});return en;
  }
  // Ruta lógica de una carpeta ya confirmada dentro del árbol (de esta pasada o de PLATINUM).
  async function ruta(id){
   if(rutas.has(id)||await conocida(id))return rutas.get(id);
   throw new Error('Ruta del árbol no resoluble');
  }
  function carpetaConfirmada(id,r,prof,padre){vivo.set(id,{en:true,padre});rutas.set(id,{ruta:r,prof});ajenas.delete(id);}
  return {enArbol,reiniciar,
   // Olvida la pertenencia confirmada (conserva rutas): antes y después de cada lectura la cadena se comprueba de nuevo en vivo,
   // así una carpeta superior que sale del árbol durante la pasada no deja leer lo que contiene.
   olvidar(){vivo=new Map([[raiz,{en:true,padre:null}]]);ajenas=new Set();},
   // Descarta sólo las conclusiones negativas (para reintentar tras confirmar carpetas nuevas en la misma página).
   olvidarAjenas(){for(const [k,v] of vivo)if(!v.en)vivo.delete(k);ajenas.clear();},
   // ¿Confirmado dentro del árbol en esta pasada? (sin llamadas a Drive)
   confirmado(id){return vivo.get(id)?.en===true;},
   // Carpeta enumerada desde una carpeta del árbol en esta pasada.
   conocer(id,r,prof,padre){carpetaConfirmada(id,r,prof,padre??vivo.get(id)?.padre??null);},
   // Ubica un elemento por su padre; devuelve su ubicación o null si no está (o no se sabe que esté) dentro del árbol.
   async ubicar(f){
    if(!f||f.id===raiz||f.trashed||!f.parents?.length)return null;
    const padre=f.parents[0];
    if(!await enArbol(padre))return null;
    const p=await ruta(padre),r=p.ruta?p.ruta+'/'+f.name:f.name;
    if(f.mimeType===CARPETA)carpetaConfirmada(f.id,r,p.prof+1,padre);
    return {padre,ruta:r,prof:p.prof+1};
   }};
 }
 async function elemento(con,arbol,f,u){
  const tipo=f.mimeType===CARPETA?'CARPETA':f.mimeType===ATAJO?'ACCESO_DIRECTO':f.mimeType?.startsWith('application/vnd.google-apps.')?'WORKSPACE':'ARCHIVO';
  let atajo={};
  if(tipo==='ACCESO_DIRECTO'){
   // El destino de un acceso directo nunca se consulta ni se lee en Drive: PLATINUM decide su alcance con su propio inventario
   // (sólo cuenta si el destino ya está inventariado dentro del árbol, donde se lee por sí mismo).
   const d=f.shortcutDetails?.targetId;
   atajo={acceso_directo_destino:d&&/^[A-Za-z0-9_-]{10,200}$/.test(d)?d:null,acceso_directo_mime:f.shortcutDetails?.targetMimeType||null};
  }
  return {file_id:f.id,padre_arbol:u.padre,ruta:u.ruta,profundidad:u.prof,nombre:f.name,mime:f.mimeType,extension:tipo==='ARCHIVO'?extension(f.name):null,
   tamano:f.size!=null?Number(f.size):null,version:f.version!=null?Number(f.version):0,md5:f.md5Checksum||null,sha256:f.sha256Checksum?String(f.sha256Checksum).toLowerCase():null,
   modificado:f.modifiedTime||null,creado:f.createdTime||null,enlace:/^https:\/\/(drive|docs)\.google\.com\//.test(String(f.webViewLink||''))?f.webViewLink:null,unidad_id:f.driveId||null,padres:f.parents||[],tipo,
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
  // Sólo se cierra una corrida abierta (al terminarla ahora o si su cierre quedó pendiente de una pasada anterior).
  const abierta=!!frente||!!con.inventario?.corrida;
  while(frente&&queda()>8000){
   await renovar(con);
   // La carpeta por enumerar debe seguir dentro del árbol (en vivo). Una subcarpeta movida fuera, en papelera o revocada
   // se marca sola (con su subárbol) y sale de la frontera; la conexión sigue. Sólo la raíz sin acceso detiene la pasada.
   let perdida=null,r=null;
   if(frente.carpeta!==con.carpeta_raiz&&!await arbol.enArbol(frente.carpeta))perdida='FUERA_DE_ARBOL';
   else{
    try{r=await drive.hijos(frente.carpeta,{pageToken:frente.token,pageSize:tamPagina,driveId:con.unidad_id});}
    catch(e){if(e instanceof ErrorDrive&&e.sinAcceso&&frente.carpeta!==con.carpeta_raiz)perdida='SIN_ACCESO';else throw e;}
   }
   if(perdida){
    const g=await servicio('INVENTARIO_CARPETA_PERDIDA',{conexion:con.id,carpeta:frente.carpeta,situacion:perdida});
    resumen.carpetas_perdidas++;arbol.reiniciar();frente=g.frente||null;continue;
   }
   const base={carpeta:frente.carpeta,ruta:frente.ruta||'',prof:frente.profundidad||0};
   const elementos=[];
   for(const f of r.files||[]){
    if(f.trashed)continue;
    const u={padre:base.carpeta,ruta:base.ruta?base.ruta+'/'+f.name:f.name,prof:base.prof+1};
    elementos.push(await elemento(con,arbol,f,u));
   }
   const g=await servicio('INVENTARIO_PAGINA',{conexion:con.id,carpeta:frente.carpeta,token:frente.token||null,siguiente:r.nextPageToken||null,elementos});
   // La frontera cambió entre tanto (p. ej. un cambio aplicado la recortó): se retoma desde la vigente sin guardar esta página.
   if(!g.ok){frente=g.pendiente||null;continue;}
   for(const x of elementos)if(x.tipo==='CARPETA')arbol.conocer(x.file_id,x.ruta,x.profundidad,base.carpeta);
   resumen.inventario+=g.guardados;resumen.rechazados+=g.rechazados;
   frente=g.frente||null;
  }
  if(!frente&&abierta)await servicio('INVENTARIO_FIN',{conexion:con.id});
  return !frente;
 }

 async function cambios(con,arbol){
  let cursor=con.cursor,frente=null,llamo=false;
  while(cursor&&queda()>8000){
   await renovar(con);
   const r=await drive.cambios(cursor,{driveId:con.unidad_id,pageSize:tamCambios});
   const lista=[],cambiados=(r.changes||[]).filter(ch=>!ch.changeType||ch.changeType==='file');
   // Un elemento que desaparece o una carpeta que cambia invalida la memoria de pertenencia de esta pasada.
   if(cambiados.some(ch=>ch.removed||!ch.file||ch.file.mimeType===CARPETA))arbol.reiniciar();
   let porUbicar=[];
   for(const ch of cambiados){
    const f=ch.file;
    if(ch.removed||!f)lista.push({file_id:ch.fileId,tipo:'SIN_ACCESO'});
    else if(f.trashed)lista.push({file_id:f.id,tipo:'EN_PAPELERA'});
    else porUbicar.push(f);
   }
   // Cada cambio o movimiento vuelve a comprobar la pertenencia al árbol. Por vueltas: una carpeta nueva confirmada en esta
   // página da a conocer a sus hijos aunque lleguen antes que ella (las carpetas se guardan antes que su contenido).
   for(let vuelta=0;vuelta<8&&porUbicar.length;vuelta++){
    const resto=[];let avanzo=false;
    for(const f of porUbicar){
     const u=await arbol.ubicar(f);
     if(u){lista.push({file_id:f.id,tipo:'EN_ARBOL',elemento:await elemento(con,arbol,f,u)});avanzo=true;}else resto.push(f);
    }
    porUbicar=resto;if(!avanzo)break;
    if(porUbicar.length)arbol.olvidarAjenas();
   }
   for(const f of porUbicar)lista.push({file_id:f.id,tipo:'FUERA_DE_ARBOL'});
   const siguiente=r.nextPageToken||r.newStartPageToken||null;
   const g=await servicio('CAMBIOS',{conexion:con.id,cambios:lista,cursor:siguiente});
   resumen.cambios+=g.aplicados;resumen.rechazados+=g.rechazados;
   con.cursor=siguiente||con.cursor;
   cursor=r.nextPageToken?siguiente:null;
   frente=g.frente||null;llamo=true;
  }
  return {llamo,frente};
 }

 async function procesar(con,arbol){
  // Lo que ya gastaron el inventario y los cambios de esta pasada (aprox. 0.03 ms por elemento guardado).
  let cpu=Math.min(cpuMs,(resumen.inventario+resumen.cambios)*0.03),tomados=0;
  while(queda()>10000&&tomados<maxArchivos&&cpu<cpuMs){
   await renovar(con);
   // De uno en uno: sólo el archivo en lectura queda tomado (un archivo que tumba la lectura no castiga a otros).
   const t=await servicio('TOMAR',{conexion:con.id,n:lote});
   if(t.pausada||!t.filas?.length)return;
   for(const f of t.filas){
    if(queda()<6000)return; // el plazo vencido devuelve lo tomado a la cola
    const ctx={conexion:con.id,lote:t.lote,file_id:f.file_id,version:f.version};
    // Si no cabe en lo que queda de procesador, vuelve a la cola sin contar intento y abre la siguiente pasada. Lo que ya se
    // interrumpió antes (tiempo o memoria del servidor) se trata como pesado: se lee solo, para que no lo tumbe el gasto de otros archivos.
    // Un reintento por otra causa (contenido, red) no corta la pasada.
    if(tomados>0&&(f.interrumpido===true||cpu+costoEstimado(f)+cpuPorArchivoMs>cpuMs)){
     await servicio('DEVOLVER',ctx);resumen.devueltos++;resumen.cpu_ms=Math.round(cpu);return;
    }
    tomados++;cpu+=cpuPorArchivoMs;
    try{
     // Vuelve a confirmar versión y pertenencia (en vivo, toda la cadena hasta la raíz) antes de leer el contenido.
     const m=await drive.metadatos(f.file_id);
     arbol.olvidar();
     const u=m.trashed?null:await arbol.ubicar(m);
     if(!u){await servicio('CAMBIOS',{conexion:con.id,cambios:[{file_id:f.file_id,tipo:m.trashed?'EN_PAPELERA':'FUERA_DE_ARBOL'}]});
      await servicio('DESCARTAR',{...ctx,motivo:'Fuera del árbol autorizado al momento de leer'});continue;}
     if(Number(m.version)!==Number(f.version)){
      await servicio('CAMBIOS',{conexion:con.id,cambios:[{file_id:f.file_id,tipo:'EN_ARBOL',elemento:await elemento(con,arbol,m,u)}]});
      await servicio('DESCARTAR',{...ctx,motivo:'Hay una versión más reciente'});continue;}
     const bytes=f.tipo==='WORKSPACE'?await drive.exportar(f.file_id,f.exportar_como):await drive.descargar(f.file_id);
     // Después de leer: si el archivo cambió de versión, de carpeta o fue a la papelera mientras tanto, la lectura no se usa.
     // Toda la cadena otra vez, en vivo: también detecta una carpeta superior que salió del árbol durante la descarga.
     const d=await drive.metadatos(f.file_id);
     arbol.olvidar();
     const u2=d.trashed?null:await arbol.ubicar(d);
     if(!u2||Number(d.version)!==Number(m.version)||String(d.parents?.[0]||'')!==String(m.parents?.[0]||'')){
      resumen.cambiaron_al_leer++;
      await servicio('DESCARTAR',{...ctx,motivo:u2?'El archivo cambió en Drive mientras se leía':'El archivo salió del árbol autorizado mientras se leía'});
      await servicio('CAMBIOS',{conexion:con.id,cambios:[u2?{file_id:f.file_id,tipo:'EN_ARBOL',elemento:await elemento(con,arbol,d,u2)}:{file_id:f.file_id,tipo:d.trashed?'EN_PAPELERA':'FUERA_DE_ARBOL'}]});
      continue;}
     const huella=await sha256(bytes);
     if(f.tipo==='ARCHIVO'&&m.sha256Checksum&&String(m.sha256Checksum).toLowerCase()!==huella){
      await servicio('ERROR',{...ctx,error:'La huella leída no coincide con la de Drive',definitivo:false});resumen.errores++;continue;}
     const antes=medir();let r;
     try{r=await clasificador.clasificar({meta:{nombre:f.nombre,ruta:f.ruta,extension:f.extension,mime:f.mime},bytes,mime:f.tipo==='WORKSPACE'?f.exportar_como:f.mime});}
     finally{cpu+=Math.max(0,medir()-antes);resumen.cpu_ms=Math.round(cpu);}
     await servicio('RESULTADO',{...ctx,sha256:huella,lectura:r.lectura,motivo:r.motivo,categoria:r.categoria,clasificacion:r.clasificacion,campos:r.campos});
     resumen.leidos++;
    }catch(e){
     if(e?.codigo==='BLOQUEO_PERDIDO')throw e;
     resumen.errores++;
     const sinAcceso=e instanceof ErrorDrive&&e.sinAcceso,restringida=e instanceof ErrorDrive&&e.descargaRestringida,grande=e instanceof ErrorDrive&&e.estado===413;
     if(sinAcceso)await servicio('CAMBIOS',{conexion:con.id,cambios:[{file_id:f.file_id,tipo:'SIN_ACCESO'}]});
     // Mensajes sin contenido del archivo ni credenciales.
     const msg=restringida?'El propietario restringió la descarga a los lectores: no se puede leer':
      e instanceof ErrorDrive?e.message:('Lectura no completada: '+String(e?.message||e).slice(0,160));
     await servicio('ERROR',{...ctx,error:msg,definitivo:sinAcceso||restringida||grande,lectura:restringida||grande?'NO_LEIBLE':null});
    }
   }
  }
 }

 async function avisos(con){
  // Canal de avisos de cambios: se renueva un día antes de vencer. Si Google lo rechaza, la lectura programada del feed cubre.
  if(!direccionAvisos||!con.cursor)return;
  const vence=con.canal?.expira?Date.parse(con.canal.expira):0;
  if(vence-reloj()>86400000)return;
  // Rechazado hace menos de 6 h: no se reintenta en cada pasada (ni se llena la bitácora).
  const fallo=con.canal?.fallo_en?Date.parse(con.canal.fallo_en):0;
  if(fallo&&reloj()-fallo<6*3600000)return;
  const canal={id:nuevoId(),token:nuevoId()+nuevoId(),direccion:direccionAvisos,expira:reloj()+6*86400000};
  try{
   const r=await drive.vigilar(con.cursor,canal,{driveId:con.unidad_id});
   await servicio('CANAL',{conexion:con.id,canal:{id:canal.id,recurso:r?.resourceId||null,expira:new Date(Number(r?.expiration||canal.expira)).toISOString(),token:canal.token}});
   if(con.canal?.id&&con.canal?.recurso)await drive.detenerCanal(con.canal.id,con.canal.recurso).catch(()=>{});
   resumen.avisos='RENOVADO';
  }catch(e){
   if(e?.codigo==='BLOQUEO_PERDIDO')throw e;
   resumen.avisos='NO_DISPONIBLE';
   await servicio('CANAL',{conexion:con.id,fallo:true});
   await servicio('AUDITAR',{conexion:con.id,accion:'AVISOS_NO_DISPONIBLES',detalle:{estado:e?.estado||null}});
  }
 }

 // Una pasada acotada en tiempo. Devuelve si quedó trabajo pendiente (para continuar en otra invocación).
 // Fases aisladas: una falla del feed de cambios o del inventario no impide leer la cola, y viceversa.
 const deConexion=e=>!(e instanceof ErrorDrive)||e.estado===401||e.operacion==='oauth.token'||e.codigo==='BLOQUEO_PERDIDO';
 async function correr(conexionId,{verificarSiempre=false}={}){
  const b=await servicio('BLOQUEAR',{conexion:conexionId,segundos:PLAZO});
  if(!b.ok)return {ocupado:true};
  bloqueo=b.bloqueo;renovado=reloj();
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
   try{const fc=await cambios(con,arbol);if(fc.llamo)frente=fc.frente;}
   catch(e){
    if(deConexion(e))throw e;
    resumen.errores++;
    if([400,404,410].includes(e.estado)&&e.operacion==='changes.list'){
     // Cursor inválido o vencido: se toma uno nuevo y se hace un inventario completo, que recupera lo que se haya perdido.
     const cur=(await drive.cursorInicial(con.unidad_id)).startPageToken;
     const i=await servicio('CURSOR_REINICIAR',{conexion:con.id,cursor:cur,corrida:nuevoId()});
     con.cursor=cur;frente=i.frente||null;resumen.cursor_reiniciado=true;
    }else await servicio('AUDITAR',{conexion:con.id,accion:'CAMBIOS_NO_DISPONIBLES',detalle:{estado:e.estado??null}});
   }
   let terminado=false;
   try{terminado=await inventariar(con,arbol,frente);}
   catch(e){
    if(deConexion(e)||e.sinAcceso)throw e; // la raíz sin acceso sí detiene la conexión
    resumen.errores++;await servicio('AUDITAR',{conexion:con.id,accion:'INVENTARIO_INTERRUMPIDO',detalle:{estado:e.estado??null}});
   }
   await servicio('CONCILIAR',{conexion:con.id});
   await procesar(con,arbol);
   // Vínculos al día (sólo base de datos), aparte y después de leer: si falla o se agota su tiempo, no detiene la lectura.
   try{const t=await servicio('REEMPAREJAR',{conexion:con.id});if(t?.archivos?.length)resumen.emparejados=(await servicio('REEMPAREJAR',{conexion:con.id,archivos:t.archivos}))?.emparejados||0;}
   catch(e){resumen.errores++;resumen.emparejar_fallo=String(e?.code||e?.message||e).slice(0,80);}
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
  }finally{await servicio('LIBERAR',{conexion:conexionId,bloqueo:b.bloqueo});bloqueo=null;}
 }
 return Object.freeze({correr,verificar,resumen});
}
