/* Archivo y lectura bancaria recuperables. No contiene fórmulas de nómina. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PLATINUM_BANCO_HISTORICO=api;})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const copia=x=>JSON.parse(JSON.stringify(x));
 const llave=r=>[String(r.titular||'').toUpperCase().replace(/\s+/g,' '),String(r.cuenta||r.mask||'').replace(/\D/g,'').slice(-4),r.fecha,r.importe,r.estado].join('|');
 function combinarPagina(previos,nuevos,core){
  // Conserva cada ocurrencia correcta, incluso dos operaciones idénticas.
  const salida=previos.map(copia),usadas=new Set();
  for(const n of nuevos){
   let i=salida.findIndex((r,j)=>!usadas.has(j)&&llave(r)===llave(n));
   if(i>=0){usadas.add(i);continue;}
   i=salida.findIndex((r,j)=>!usadas.has(j)&&!core.revisarBanco({records:[r]}).ok&&
    (!(r.cuenta||r.mask)||String(n.cuenta||n.mask||'').endsWith(String(r.cuenta||r.mask)))&&(!r.fecha||n.fecha===r.fecha)&&
    (!!(r.cuenta||r.mask)||!!r.fecha));
   if(i>=0){const r=salida[i],completa={...n,...r};for(const k of ['titular','cuenta','mask','fecha','importe','estado'])if(r[k]==null||r[k]===''||k==='importe'&&!(Number(r[k])>0))completa[k]=n[k];salida[i]=completa;usadas.add(i);}
   else{salida.push(copia(n));usadas.add(salida.length-1);}
  }
  return salida;
 }
 function crear(cfg){
  let estado=null,secuencia=0,ocupado=false,enLote=false,cacheBytes=new Map();
  const avisar=()=>cfg.onChange?.(estado,ocupado||enLote),scope=()=>cfg.context();
  const vigente=t=>estado&&t===secuencia&&scope().usuario_id===estado.usuario_id&&scope().obra_id===estado.obra_id&&scope().firma===estado.firma;
  function exigir(t){if(!vigente(t))throw Error('Cambió el centro o la sesión. Vuelve a abrir el archivo en su contexto.');}
  async function rpc(accion,j,t=secuencia){exigir(t);const r=await cfg.rpc('control_importacion_bancaria',{p_accion:accion,p_datos:j});exigir(t);if(r.error){const e=Error((typeof textoError==='function'?textoError(r.error):r.error.message)||'No se confirmó la operación bancaria');e.code=r.error.code;throw e;}if(!r.data)throw Error('Respuesta bancaria incompleta');return r.data;}
  async function tarea(fn){if(ocupado)throw Error('Espera a que termine la operación actual');const t=secuencia;ocupado=true;avisar();try{return await fn(t);}finally{ocupado=false;avisar();}}
  // Contexto por secciones: permisos mínimos primero; personas, archivos, originales anteriores y fuentes
 // se consultan por separado, paginados, con estado propio y sin bloquear el archivo de comprobantes.
 const CTX='control_importacion_contexto';
 const faltaRpc=e=>/PGRST202|42883/.test(String(e?.code||''))||/could not find the function|does not exist/i.test(String(e?.message||''));
 async function rpcCtx(accion,j,t){exigir(t);const c=estado.contexto;const r=await cfg.rpc(CTX,{p_accion:accion,p_datos:{obra_id:estado.obra_id,anio:c.anio,periodicidad:c.periodicidad,...j}});exigir(t);
  if(r.error){const e=Error((typeof textoError==='function'?textoError(r.error):r.error.message)||'No se consultó el contexto bancario');e.code=r.error.code;throw e;}if(!r.data)throw Error('Respuesta de contexto incompleta');return r.data;}
 function marcar(sec,cambios,t){if(!vigente(t))return;estado.secciones[sec]={...estado.secciones[sec],...cambios};avisar();}
 async function seccion(sec,t,fn){if(!vigente(t))return false;marcar(sec,{estado:'CARGANDO',error:null},t);
  try{await fn();marcar(sec,{estado:'LISTO'},t);return true;}catch(e){if(vigente(t))marcar(sec,{estado:'ERROR',error:e.message},t);return false;}}
 const cargadores={
  async personas(t){const todas=[];let despues=null,n=0;do{const r=await rpcCtx('PERSONAS',{despues,limite:500},t);todas.push(...r.filas);despues=r.siguiente||null;if(++n>200)throw Error('Paginación de personas sin fin');}while(despues);
   estado.personas=todas;const total=estado.totales?.personas;marcar('personas',{total:todas.length,aviso:total!=null&&total!==todas.length?'El padrón cambió durante la consulta ('+todas.length+' de '+total+'); reintenta para actualizar.':null},t);},
  async archivos(t,mas){const r=await rpcCtx('ARCHIVOS',{...(mas?estado.archivosSiguiente:{}),limite:50},t);const ids=new Set(estado.archivos.map(a=>a.id));for(const a of r.filas)if(!ids.has(a.id))estado.archivos.push(a);
   estado.archivosSiguiente=r.siguiente||null;marcar('archivos',{total:estado.archivos.length,mas:!!r.siguiente},t);},
  async anteriores(t,mas){const r=await rpcCtx('ANTERIORES',{...(mas?estado.anterioresSiguiente:{}),limite:50},t);const ids=new Set(estado.anteriores.map(a=>a.id));for(const a of r.filas)if(!ids.has(a.id))estado.anteriores.push(a);
   estado.anterioresSiguiente=r.siguiente||null;marcar('anteriores',{total:estado.anteriores.length,mas:!!r.siguiente},t);},
  // 08/12/2026: avance real por original (leídas, con trabajador, registradas, con obligación, aplicadas). «Leído» no es
  // «registrado»: sin esta sección, un original con 0 de 341 operaciones registradas se veía igual que uno terminado.
  async resumen(t){exigir(t);const c=estado.contexto;
   const r=await cfg.rpc('control_importacion_pendientes',{p_datos:{obra_id:estado.obra_id,anio:c.anio,periodicidad:c.periodicidad,limite:300}});exigir(t);
   if(r.error){if(faltaRpc(r.error)){estado.resumen={disponible:false,filas:[],totales:null};marcar('resumen',{total:null,aviso:'Servidor sin resumen de avance; se muestra el estado del archivo.'},t);return;}
    const e=Error((typeof textoError==='function'?textoError(r.error):r.error.message)||'No se consultó el avance de los originales');e.code=r.error.code;throw e;}
   estado.resumen={disponible:true,filas:r.data?.filas||[],totales:r.data?.totales||null};
   marcar('resumen',{total:estado.resumen.totales?.pendientes??null},t);}
 };
 function cargarSeccion(sec,t,mas){const p=seccion(sec,t,()=>cargadores[sec](t,mas));if(estado)estado.cargas[sec]=p;return p;}
 function iso(d){return d.toISOString().slice(0,10);}
 // Periodos a consultar: semana elegida; si no, las fechas de las operaciones leídas (lote mixto) o los días de la quincena.
 function filtroFuentes(records){const c=estado.contexto,semanas=c.semana?[Number(c.semana)]:[];
  let fechas=semanas.length?[]:[...new Set((records||[]).map(r=>r.fecha).filter(f=>/^\d{4}-\d{2}-\d{2}$/.test(f||'')))].sort();
  if(!semanas.length&&!fechas.length&&c.periodicidad==='QUINCENAL'&&c.mes){const a=Number(c.anio),m=Number(c.mes)-1,fin=new Date(Date.UTC(a,m+1,0)).getUTCDate();
   const d0=c.quincena===2?16:1,d1=c.quincena===1?15:fin;for(let d=d0;d<=d1;d+=6)fechas.push(iso(new Date(Date.UTC(a,m,d))));fechas.push(iso(new Date(Date.UTC(a,m,d1))));fechas=[...new Set(fechas)];}
  return{semanas,fechas,concepto:c.concepto&&c.concepto!=='TODOS'?c.concepto:null};}
 async function asegurarFuentes(records,t){if(estado.modo==='LEGADO')return true;const f=filtroFuentes(records);if(!f.semanas.length&&!f.fechas.length)return true;
  const llave=JSON.stringify(f);if(estado.cacheFuentes.has(llave))return estado.cacheFuentes.get(llave);
  const p=seccion('fuentes',t,async()=>{const r=await rpcCtx('FUENTES',f,t);const vistos=new Set(estado.fuentes.map(x=>x.clave));for(const x of r.fuentes||[])if(!vistos.has(x.clave)){vistos.add(x.clave);estado.fuentes.push(x);}
   marcar('fuentes',{total:estado.fuentes.length,semanas:r.semanas||f.semanas},t);});
  estado.cacheFuentes.set(llave,p);const ok=await p;if(!ok&&estado)estado.cacheFuentes.delete(llave);return ok;}
 async function prepararAsociacion(records,t){if(estado.modo==='LEGADO')return;await estado.cargas.personas;exigir(t);await asegurarFuentes(records,t);exigir(t);}
 async function abrir(contexto){const c=scope(),t=++secuencia;
  estado={...c,contexto:copia(contexto),archivos:[],archivo:null,previa:null,resultados:[],personas:[],fuentes:[],anteriores:[],archivosSiguiente:null,anterioresSiguiente:null,resumen:null,subidos:null,lotePendientes:null,
   secciones:{contexto:{estado:'CARGANDO'},archivos:{estado:'PENDIENTE'},personas:{estado:'PENDIENTE'},anteriores:{estado:'PENDIENTE'},fuentes:{estado:'PENDIENTE'},resumen:{estado:'PENDIENTE'}},cacheFuentes:new Map(),cargas:{},modo:'SECCIONES'};
  cacheBytes.clear();avisar();let d;
  try{d=await rpcCtx('CONTEXTO',{},t);}
  catch(e){if(!faltaRpc(e)){if(vigente(t))marcar('contexto',{estado:'ERROR',error:e.message},t);throw e;}
   // Compatibilidad con un servidor sin contexto por secciones.
   d=await rpc('CONTEXTO',{obra_id:c.obra_id,anio:contexto.anio,periodicidad:contexto.periodicidad},t);Object.assign(estado,d,{modo:'LEGADO'});
   for(const k of ['archivos','personas','anteriores','fuentes'])estado.secciones[k]={estado:'LISTO',total:(d[k]||[]).length};estado.secciones.contexto={estado:'LISTO'};avisar();return estado;}
  Object.assign(estado,{empresa_codigo:d.empresa_codigo,puede_importar:d.puede_importar,puede_conciliar:d.puede_conciliar,totales:d.totales||{},fecha_inicio:d.fecha_inicio});
  estado.secciones.contexto={estado:'LISTO'};avisar();
  cargarSeccion('personas',t);cargarSeccion('archivos',t);cargarSeccion('resumen',t);if(d.puede_importar)cargarSeccion('anteriores',t);asegurarFuentes([],t);
  return estado;}
 function reintentar(sec){const t=secuencia;if(!estado)return Promise.resolve(false);if(sec==='fuentes')return asegurarFuentes(estado.archivo?.propuesta?.records||[],t);if(!cargadores[sec])throw Error('Sección desconocida');
  if(sec!=='personas'&&sec!=='resumen'){if(sec==='archivos'){estado.archivos=estado.archivos.filter(a=>a.id===estado.archivo?.id);estado.archivosSiguiente=null;}else{estado.anteriores=[];estado.anterioresSiguiente=null;}}return cargarSeccion(sec,t);}
 function mas(sec){if(!estado||!['archivos','anteriores'].includes(sec))return Promise.resolve(false);if(!estado[sec+'Siguiente'])return Promise.resolve(true);return cargarSeccion(sec,secuencia,true);}
 async function seleccionar(id){return tarea(async t=>{estado.archivo=await rpc('ABRIR',{archivo_id:id},t);estado.previa=null;estado.previaError=null;estado.resultados=estado.archivo.resoluciones?.map(r=>r.resultado)||[];avisar();
   const a=estado.archivo;
   if(desactualizada(a)&&!registradas(a).length&&estado.puede_importar){try{await leerInterno(a,await bytesOriginal(a,t),t,'LECTOR_ACTUALIZADO');}catch(e){if(!vigente(t))throw e;estado.archivo.aviso_lectura='No se pudo reprocesar con el lector vigente: '+e.message;avisar();}}
   // 08/12/2026 (H6): un original archivado cuya lectura se interrumpió se lee al abrirlo, sin pulsar «Reintentar lectura».
   else if(!a.padre_id&&!a.propuesta?.records?.length&&['ARCHIVADO','ERROR'].includes(a.estado)&&estado.puede_importar){try{await leerInterno(a,await bytesOriginal(a,t),t);}catch(e){if(!vigente(t))throw e;estado.archivo.aviso_lectura='No se pudo leer el original: '+e.message;avisar();}}
   else if(desactualizada(a))estado.archivo.aviso_lectura='Lectura de una versión anterior del lector; sus operaciones registradas se conservan. Revisa las pendientes.';
   await previaAuto(t);return estado.archivo;});}
  // Versión del lector y trazabilidad: una propuesta de otra versión no se presenta como válida; se reprocesa desde el original.
  const FIN_ETAPA=new Set(['CONCILIADO','CONCILIADO_REUTILIZADO','CHEQUE_CANCELADO']);
  const versionLector=()=>cfg.core.LECTOR_VERSION||null;
  const desactualizada=a=>!!(a?.propuesta?.records?.length&&versionLector()&&a.propuesta.lector_version!==versionLector());
  const registradas=a=>(a?.resoluciones||[]).filter(r=>r.pago_id||FIN_ETAPA.has(r.estado)||r.aplicacion_id);
  const resumenLectura=p=>({lector_version:p?.lector_version||null,records:(p?.records||[]).map(r=>({titular:r.titular||'',ordenante:r.ordenante||null,mask:r.mask||String(r.cuenta||'').slice(-4),importe:r.importe,fecha:r.fecha,estado:r.estado,trabajador_id:r.trabajador_id||null}))});
  // Vista previa por tramos (servidor con desde/hasta): progreso real por operaciones, un tramo que agota el
  // tiempo se divide y se reintenta; lo ya calculado se conserva. Un servidor anterior responde completo de una vez.
  const TRAMO_PREVIA=60;
  // El primer tramo es corto: la primera consulta calcula las fuentes de las semanas implicadas, que en frío tarda varios
  // segundos (lectura de las fotografías de cierre); luego crece hasta 60 por llamada.
  const TRAMO_INICIAL=15;
  async function previaPorTramos(id,revision,t){
   const filas=[];let desde=1,total=null,tam=TRAMO_INICIAL;estado.previaProgreso={hechas:0,total:estado.archivo?.propuesta?.records?.length||null};avisar();
   try{
    for(;;){
     let r;try{r=await rpc('PREVISUALIZAR',{archivo_id:id,revision,desde,hasta:desde+tam-1},t);}
     catch(e){if((e.code==='57014'||/statement timeout/i.test(e.message))&&tam>1){tam=Math.max(1,Math.floor(tam/2));continue;}throw e;}
     exigir(t);if(r.total==null)return r;
     total=r.total;filas.push(...(r.filas||[]));estado.previaProgreso={hechas:Math.min(total,r.hasta||desde+tam-1),total};avisar();
     if(!(r.hasta<total))return{archivo_id:r.archivo_id,revision:r.revision,filas,total};
     desde=r.hasta+1;if(tam<TRAMO_PREVIA)tam=Math.min(TRAMO_PREVIA,tam*2);
    }
   }finally{if(estado)estado.previaProgreso=null;}
  }
  // Una sola operación (Resolver operación): no recalcula las demás.
  async function previaFilaInterna(i,t){const a=estado.archivo;const r=await rpc('PREVISUALIZAR',{archivo_id:a.id,revision:a.revision,desde:i+1,hasta:i+1},t);exigir(t);
   const fila=(r.filas||[]).find(x=>x.fila===i+1)||(r.total==null?(r.filas||[])[i]:null);
   if(estado.previa&&estado.previa.revision===a.revision&&!estado.previa.parcial){const k=estado.previa.filas.findIndex(x=>x.fila===i+1);if(k>=0&&fila)estado.previa.filas[k]=fila;}
   else if(estado.archivo?.id===a.id&&estado.archivo.revision===a.revision)estado.previa={archivo_id:a.id,revision:a.revision,filas:fila?[fila]:[],parcial:true};
   avisar();return fila;}
  async function previaFila(i){return tarea(t=>previaFilaInterna(i,t));}
  // Tras leer o abrir: vista previa de obligaciones sin pasos manuales. Un fallo conserva la lectura y queda visible con reintento.
  async function previaAuto(t){const a=estado.archivo;if(!a||a.padre_id||!a.propuesta?.records?.length||!estado.puede_importar)return null;
   estado.previaError=null;estado.previaCargando=true;avisar();
   try{const r=await previaPorTramos(a.id,a.revision,t);if(estado.archivo?.id===a.id&&estado.archivo.revision===a.revision)estado.previa=r;return r;}
   catch(e){if(!vigente(t))throw e;estado.previaError=e.message;return null;}finally{if(estado)estado.previaCargando=false;avisar();}}
  // Etapas comprobadas por operación: Archivado → Leído → Asociado → Registrado → Conciliado.
  function etapa(i){const a=estado?.archivo;if(!a)return null;const r=a.propuesta?.records?.[i];if(!r)return 'ARCHIVADO';
   const res=(a.resoluciones||[]).find(x=>Number(x.fila)===i+1);
   if(res&&FIN_ETAPA.has(res.estado))return 'CONCILIADO';if(res?.estado==='RECHAZADO_REGISTRADO')return 'RECHAZADO';if(res?.estado==='BANCO_PENDIENTE')return 'BANCO_PENDIENTE';
   if(res?.estado==='VINCULACION_PENDIENTE'&&res?.pago_id)return 'VINCULO';if(res?.pago_id)return 'REGISTRADO';
   if(r.estado==='RECHAZADO')return 'RECHAZADO';if(r.estado==='PENDIENTE')return 'BANCO_PENDIENTE';
   // Sin beneficiario, importe, fecha o estado legibles no es una lectura completa: no se presenta como «Leído».
   if(cfg.core.revisarBanco&&!cfg.core.revisarBanco({records:[r]}).ok)return 'INCOMPLETO';
   return r.trabajador_id?'ASOCIADO':'LEIDO';}
  async function reprocesar(){return tarea(async t=>{const a=estado.archivo;if(!a)throw Error('Selecciona un original');
   if(registradas(a).length)throw Error('Este original ya tiene operaciones registradas o conciliadas; su lectura se conserva. Corrige la pendiente desde Resolver operación.');
   await leerInterno(a,await bytesOriginal(a,t),t,'REPROCESO_SOLICITADO');await previaAuto(t);return estado.archivo;});}
  // 29/12/2026: si se pierde la respuesta, o la lectura ya es otra, se relee el original antes de decir que no se guardó. Lo
  // guardado igual a lo enviado cuenta como guardado; si es distinto queda cargada la versión vigente y se puede volver a guardar.
  const claro=m=>Object.assign(Error(m),{claro:true}),perdida=e=>globalThis.sinRespuesta?.(e)??/failed to fetch|no hay conexi[oó]n con el servidor/i.test(e?.message||'');
  async function guardar(propuesta,t=secuencia){const a=estado.archivo;let r;
   try{r=await rpc('PROPUESTA',{archivo_id:a.id,revision:a.revision,propuesta},t);}
   catch(e){const cambio=/cambió en otra sesión/.test(e.message||'');if(!cambio&&!perdida(e))throw e;
    let g;try{g=await rpc('ABRIR',{archivo_id:a.id},t);}catch(x){exigir(t);throw claro('Se cortó la conexión y no sabemos si el cambio quedó guardado. Vuelve a intentarlo: no se duplica.');}
    if(!globalThis.mismoValor?.(g.propuesta,propuesta)){
     if(g.revision===a.revision)throw claro('No se guardó porque se cortó la conexión. Vuelve a intentarlo.');
     estado.archivo=g;estado.previa=null;estado.resultados=g.resoluciones?.map(x=>x.resultado)||[];
     throw claro('Esta lectura cambió después de que la abriste. Ya se cargó como está guardada ahora: revísala y vuelve a hacer tu cambio.');}
    r=g;}
   estado.archivo=r;estado.previa=null;avisar();return estado.archivo;}
  const nombreArchivo=n=>{const x=Array.from(String(n||''));return x.length>180?x.slice(0,176).join('').trim()+'.pdf':x.join('');};
  async function archivar(bytes,nombre,contexto,t,padre,pagina){
   const sha256=await cfg.hash(bytes);exigir(t);
   let a=await rpc('INICIAR',{obra_id:estado.obra_id,contexto,nombre:nombreArchivo(nombre),sha256,tamano:bytes.byteLength,mime:'application/pdf',...(padre?{padre_id:padre,paginas:[pagina]}:{})},t);
   if(a.obra_id!==estado.obra_id)throw Error('El original pertenece a otro centro');
   if(a.estado==='SUBIENDO'){
    const r=await cfg.storage.from('conciliacion-nomina').upload(a.ruta,cfg.file(bytes,nombre),{contentType:'application/pdf',upsert:false});exigir(t);
    if(r.error&&!/already exists|duplicate/i.test(r.error.message||''))throw Error(r.error.message);
    a=await rpc('ARCHIVADO',{archivo_id:a.id},t);
   }
   cacheBytes.set(a.id,bytes.slice(0));while(cacheBytes.size>2)cacheBytes.delete(cacheBytes.keys().next().value);return a;
  }
  async function bytesOriginal(a,t){if(cacheBytes.has(a.id))return cacheBytes.get(a.id).slice(0);const r=await cfg.storage.from('conciliacion-nomina').download(a.ruta);exigir(t);if(r.error||!r.data)throw Error(r.error?.message||'No se descargó el original archivado');const b=await r.data.arrayBuffer();if(await cfg.hash(b)!==a.sha256)throw Error('La huella del original cambió');exigir(t);cacheBytes.set(a.id,b.slice(0));return b;}
  function asociar(rows){const personas=new Map();for(const f of estado.fuentes||[])personas.set(f.trabajador_id,{id:f.trabajador_id,nombre:f.nombre,cuenta:f.cuenta,clabe:f.clabe});for(const w of estado.personas||[])if(!personas.has(w.id))personas.set(w.id,w);
   return rows.map(r=>{if(r.trabajador_id)return r;const a=cfg.core.asociar(r,[...personas.values()]);return{...r,asociacion:a,trabajador_id:a.trabajador_id,seleccionado:!!a.trabajador_id,concepto:estado.archivo.contexto.concepto};});}
  // El folio de confirmación del global identifica el lote, no a cada operación: se registra como referencia del lote
  // en las operaciones que no lo traen impreso (identidad de la operación: lote + página + renglón + cuenta + importe).
  const folioDelLote=(rs,folio)=>(rs||[]).map(r=>r.folio?r:{...r,folio,folio_origen:'LOTE'});
  function reunir(p){const anteriores=new Map((p.records||[]).map(r=>[r.pagina+':'+r.ordinal_pagina+':'+llave(r),r]));return asociar(p.paginas.flatMap(pg=>pg.records.map((r,i)=>({
   ...r,...(anteriores.get(pg.numero+':'+(i+1)+':'+llave(r))||{}),pagina:pg.numero,ordinal_pagina:i+1}))));}
  async function completarInterno(pagina,t){
   const a=estado.archivo,p=copia(a.propuesta),pg=p.paginas.find(x=>x.numero===pagina);if(!pg)throw Error('No existe esa página del original');
   try{
    const bytes=await bytesOriginal(a,t),fragmento=await cfg.fragmento(bytes,pagina);exigir(t);
    const f=await archivar(fragmento,'FRAGMENTO_'+pagina+'_'+a.nombre,a.contexto,t,a.id,pagina);
    const j=await cfg.ia(f.id);exigir(t);if(!j?.ok)throw Error(j?.error||'Lectura complementaria pendiente');
    const lectura=cfg.core.validarIA(j,pg.texto||'');
    // 08/12/2026 (H5): una fila que la validación marca (titular = ordenante, importe sin evidencia literal) no se
    // incorpora; la página queda pendiente con la causa. La empresa ordenante nunca entra como beneficiaria.
    const malas=new Set((lectura.validacion.errores||[]).map(e=>/^Fila (\d+):/.exec(e)?.[1]).filter(Boolean).map(x=>Number(x)-1));
    const buenas=lectura.records.filter((_,i)=>!malas.has(i));
    if(!buenas.length)throw Error(lectura.validacion.errores.join('. ')||'No se reconocieron operaciones en el fragmento');
    pg.records=combinarPagina(pg.records||[],buenas,cfg.core);if(p.tipo==='GLOBAL'&&p.folio_lote)pg.records=folioDelLote(pg.records,p.folio_lote);pg.fragmento_id=f.id;pg.lector='TRADICIONAL_Y_COMPLEMENTARIO';pg.error=null;
    pg.pendiente=pg.records.some(r=>!cfg.core.revisarBanco({records:[r]}).ok)||malas.size>0;if(pg.pendiente)pg.error=lectura.validacion.errores.join('. ')||'Lectura complementaria incompleta';else delete pg.sin_interpretar;
   }catch(e){pg.pendiente=true;pg.error=e.message;}
   await prepararAsociacion(p.paginas.flatMap(x=>x.records||[]),t);p.records=reunir(p);p.lector_version=versionLector();
   p.validacion=validar(p);
   return guardar(p,t);
  }
  function leerPaginas(paginas){
   const global=paginas.some(x=>/RESUMEN GENERAL|GRUPO DE PAGO|TOTAL DE OPERACIONES|NUMERO DE REGISTROS/i.test(String(x.texto).normalize('NFD').replace(/[\u0300-\u036f]/g,'')));
   let esperados=null,totalEsperado=null,folioLote='';const pp=[];
   for(const x of paginas){const text=global&&!/RESUMEN GENERAL|GRUPO DE PAGO/i.test(x.texto)?'RESUMEN GENERAL '+x.texto:x.texto;
    const r=cfg.core.leerTradicional(text,cfg.legacy);if(r.esperados!=null&&global)esperados=r.esperados;if(r.totalEsperado!=null&&global)totalEsperado=r.totalEsperado;
    if(global&&r.folio&&!folioLote)folioLote=r.folio;
    const pendiente=!r.records.length||r.records.some(y=>!cfg.core.revisarBanco({records:[y]}).ok);
    pp.push({numero:x.numero,texto:x.texto,records:r.records,lector:'TRADICIONAL',pendiente,error:pendiente?'Página con lectura pendiente':null,...(global&&r.sin_interpretar?.length?{sin_interpretar:r.sin_interpretar}:{})});
   }
   return{global,esperados,totalEsperado,folioLote,pp};}
  // Los renglones que el lector no entendió se dicen siempre, aunque el PDF no traiga su número de registros.
  const validar=p=>cfg.core.revisarBanco({...p,sin_interpretar:p.paginas.flatMap(x=>x.sin_interpretar||[])},p.paginas.map(x=>x.texto||'').join('\n'));
  async function leerInterno(a,bytes,t,motivo=null,previo=null){
   if(a.propuesta?.records?.length&&!motivo&&!desactualizada(a)){
    // Original ya leído (p. ej. el mismo PDF otra vez): se abre con sus propias resoluciones, nunca con las de otro.
    const abierto=a.resoluciones?a:await rpc('ABRIR',{archivo_id:a.id},t);estado.archivo=abierto;estado.resultados=(abierto.resoluciones||[]).map(r=>r.resultado);avisar();return abierto;}
   const paginas=previo?.paginas||await cfg.paginas(bytes.slice(0));exigir(t);
   const {global,esperados,totalEsperado,folioLote,pp}=leerPaginas(paginas),tipo=global?'GLOBAL':'INDIVIDUAL';
   const previa=a.propuesta?.records?.length?[{fecha:new Date().toISOString(),revision:a.revision,motivo:motivo||'LECTOR_ACTUALIZADO',anterior:resumenLectura(a.propuesta)}]:[];
   if(global&&folioLote)for(const pg of pp)pg.records=folioDelLote(pg.records,folioLote);
   const confirmado=previo?.confirmado||a.propuesta?.periodo_confirmado||null;
   let p={tipo,...(confirmado?{periodo_confirmado:confirmado}:{}),esperados:global?esperados:null,totalEsperado:global?totalEsperado:null,folio_lote:global?folioLote||null:null,paginas:pp,records:[],lector_version:versionLector(),lecturas:[...(a.propuesta?.lecturas||[]),...previa]};
   const crudos=pp.flatMap(pg=>pg.records.map((r,i)=>({...r,pagina:pg.numero,ordinal_pagina:i+1})));await prepararAsociacion(crudos,t);
   p.records=asociar(crudos);p.validacion=validar(p);
   await guardar(p,t);
   for(const pg of pp.filter(x=>x.pendiente)){exigir(t);await completarInterno(pg.numero,t);}
   return estado.archivo;
  }
  // 29/12/2026: ¿el original es de la semana (o quincena) elegida? Se compara lo que dice su texto o su nombre («semana 38») y la
  // fecha de cada pago con el periodo. Un pago tardío es legítimo: no se bloquea, pero nada de lo que no parece del periodo se
  // registra hasta que la persona confirme expresamente que sí lo es. El siguiente día hábil cuenta como del periodo (el banco
  // aplica el lunes lo dispersado en fin de semana, o el martes si ese lunes es descanso obligatorio). Sin semana fija no hay con
  // qué comparar: cada operación busca su periodo.
  const masDias=(d,n)=>iso(new Date(Date.parse(d+'T12:00:00Z')+n*864e5)),habilSiguiente=d=>{let x=masDias(d,1);while([0,6].includes(new Date(x+'T12:00:00Z').getUTCDay())||cfg.inhabil?.(x))x=masDias(x,1);return x;};
  const claveContexto=c=>[c.periodicidad,c.anio,c.semana||'',c.mes||'',c.quincena||''].join('|');
  function compararPeriodo(p,contexto,nombre){
   const per=cfg.periodo?.(contexto,estado.obra_id);if(!per)return null;
   // Manda lo que dice el PDF; el nombre del archivo lo escribe cualquiera y sólo cuenta si el PDF no dice su semana.
   const leer=x=>globalThis.contextoArchivoNOI?.(x)||{semanas:[]},pdf=leer({filas:(p.paginas||[]).map(x=>x.texto||'').join(' \n ')}),ctx=pdf.semanas.length||pdf.desde?pdf:leer({nombre}),base={...ctx,anios:[],centros:[]};
   const texto=[...new Set([base,{...base,desde:'',hasta:''}].flatMap(x=>globalThis.contradiccionesNOI?.(x,per)||[]))];
   // Si el PDF dice la semana elegida se acepta un pago adelantado o tardío; una fecha muy lejana (otro año) se pregunta igual.
   const dice=!texto.length&&pdf.semanas.some(n=>per.numeros.includes(n)),min=dice?masDias(per.desde,-7):per.desde,max=dice?masDias(per.hasta,60):habilSiguiente(per.hasta);
   const ya=p.periodo_confirmado?.periodo===claveContexto(contexto)?p.periodo_confirmado:null,filas=new Set(),antes=new Set(),despues=new Set();let n=0;
   (p.records||[]).forEach((r,i)=>{const f=esDia(r.fecha||'')?r.fecha:null,otra=contexto.semana&&r.fuente_clave&&r.semana&&Number(r.semana)!==Number(contexto.semana);
    if(otra)return;const mal=f&&(f<min||f>max);if(mal){n++;(f<min?antes:despues).add(f);}
    if(texto.length&&!ya?.texto||mal&&!ya?.fechas?.includes(f))filas.add(i+1);});
   if(!texto.length&&!n)return null;
   const fechas=xs=>{const v=[...xs].sort().map(fechaMx);return v.length>4?'de '+v[0]+' a '+v[v.length-1]:v.join(', ');};
   return{per,filas,motivos:[...texto,...(antes.size?['trae pagos con fecha '+fechas(antes)+', antes de que empiece '+per.nombre]:[]),...(despues.size?['trae pagos con fecha '+fechas(despues)+', después de que terminó '+per.nombre]:[])],
    numero:texto.length?ctx.semanas[0]||null:null,fecha:[...antes,...despues].sort()[0]||(p.records||[]).map(r=>r.fecha).filter(f=>esDia(f||'')).sort()[0]||null,
    // Lo que queda confirmado si la persona acepta: ese texto y esas fechas; una fecha nueva vuelve a preguntar.
    acepta:{periodo:claveContexto(contexto),texto:texto.length>0,fechas:[...antes,...despues].sort()}};}
  let memoPeriodo={a:null,v:null};
  function otroPeriodo(){const a=estado?.archivo;if(!a?.propuesta?.records?.length)return null;
   if(memoPeriodo.a!==a)memoPeriodo={a,v:compararPeriodo(a.propuesta,a.contexto||{},a.nombre)};
   const v=memoPeriodo.v;if(!v?.filas.size)return null;
   // Lo ya aplicado o rechazado no se vuelve a preguntar.
   const hechas=new Set((estado.resultados||[]).filter(r=>FIN_ETAPA.has(r?.estado)||r?.estado==='RECHAZADO_REGISTRADO').map(r=>Number(r.fila)));
   return [...v.filas].some(f=>!hechas.has(f))?v:null;}
  const mayus=x=>x[0].toUpperCase()+x.slice(1),textoPeriodo=v=>mayus(v.motivos.join('; '))+'. '+mayus(v.per.nombre)+' va del '+fechaMx(v.per.desde)+' al '+fechaMx(v.per.hasta)+'.';
  function fueraDePeriodo(p){const v=otroPeriodo();return v&&v.filas.has(p.fila)&&p.estado!=='YA_CONCILIADO'?{categoria:'OTRO_PERIODO',motivo:'No parece de '+v.per.nombre+': '+v.motivos.join('; ')+'. Confírmalo en el aviso rojo del original.'}:null;}
  // La persona confirma que sí son pagos del periodo elegido. Sólo se guarda esa respuesta (quién y cuándo); la lectura no cambia.
  async function confirmarPeriodo(){return tarea(async t=>{const v=otroPeriodo();if(!v)return estado.archivo;const pv=estado.previa,rev=estado.archivo.revision;
   await guardar({...copia(estado.archivo.propuesta),periodo_confirmado:{...v.acepta,usuario_id:estado.usuario_id,fecha:new Date().toISOString()}},t);
   if(pv&&!pv.parcial&&pv.revision===rev){estado.previa={...pv,revision:estado.archivo.revision};avisar();}return estado.archivo;});}
  // Original archivado en la semana equivocada: cada operación pasa a la obligación de la misma persona en la semana que dice el
  // archivo, sólo si hay una y coincide al centavo con su nombre y cuenta. Las demás siguen sin registrarse.
  function paraMover(sem){const a=estado?.archivo,pv=estado?.previa,v=otroPeriodo();if(!v||!sem||!pv||pv.parcial||pv.revision!==a.revision)return [];
   return pv.filas.flatMap(p=>{const r=a.propuesta.records[p.fila-1];if(!v.filas.has(p.fila)||!r?.trabajador_id||r.estado!=='EXITOSO'||r.fuente_clave)return [];
    const o=(p.opciones||[]).filter(o=>Number(o.semana)===Number(sem)&&o.trabajador_id===r.trabajador_id&&o.nombre_coincide&&o.cuenta_coincide&&centavos(o.importe)===centavos(r.importe));
    return o.length===1?[{i:p.fila-1,o:o[0]}]:[];});}
  async function moverPeriodo(sem){return tarea(async t=>{const xs=paraMover(sem);if(!xs.length)throw Error('Ninguna operación coincide al centavo con lo que se debe en esa semana. Resuélvelas en «Resolver operación».');
   const p=copia(estado.archivo.propuesta);for(const {i,o} of xs)p.records[i]={...p.records[i],fuente_clave:o.clave,semana:o.semana,concepto:o.concepto};
   await guardar(p,t);await previaAuto(t);return xs.length;});}
  // Antes de archivar: el original queda ligado a su semana, así que la pregunta se hace primero. Con varios archivos, la misma
  // duda se pregunta una sola vez. Si el PDF no se puede leer aquí, se archiva como siempre y se revisa después.
  async function ubicar(bytes,nombre,t,respuestas,varios=false){
   if(!cfg.preguntarPeriodo||!cfg.periodo?.(estado.contexto,estado.obra_id))return{contexto:estado.contexto};
   let paginas,v;try{paginas=await cfg.paginas(bytes.slice(0));exigir(t);const l=leerPaginas(paginas);v=compararPeriodo({paginas:paginas,records:l.pp.flatMap(x=>x.records)},estado.contexto,nombre);}catch(e){if(!vigente(t))throw e;return{contexto:estado.contexto};}
   if(!v)return{contexto:estado.contexto,paginas};
   const otro=cfg.sugerirPeriodo?.(estado.contexto,estado.obra_id,{numero:v.numero,fecha:v.fecha})||null,k=JSON.stringify([v.motivos,otro]);
   if(!respuestas.has(k))respuestas.set(k,await cfg.preguntarPeriodo({nombre,texto:textoPeriodo(v),actual:v.per.nombre,otro:otro?.nombre||null,varios}));exigir(t);
   const r=respuestas.get(k);if(r==='CAMBIAR'&&otro)return{contexto:otro.contexto,paginas,movido:otro.nombre};
   if(r==='SI')return{contexto:estado.contexto,paginas,confirmado:{...v.acepta,usuario_id:estado.usuario_id,fecha:new Date().toISOString()}};
   return null;}
  // Resultado por archivo (08/12/2026): cada original muestra si se archivó, cuántas operaciones se leyeron, cuántas tienen
  // trabajador, cuántas quedaron listas y el error exacto si falló (antes sólo «Hay archivos pendientes; revisa su detalle»).
  const detalleArchivo=(a,nombre)=>{const recs=a?.propuesta?.records||[],pv=estado.previa?.archivo_id===a?.id&&!estado.previa?.parcial?estado.previa:null;
   return{id:a?.id||null,nombre:nombre||a?.nombre,estado:a?.estado||null,tipo:a?.propuesta?.tipo||null,operaciones:recs.length,asociadas:recs.filter(r=>r.trabajador_id).length,
    incompletas:recs.filter(r=>cfg.core.revisarBanco&&!cfg.core.revisarBanco({records:[r]}).ok).length,paginas_pendientes:(a?.propuesta?.paginas||[]).filter(p=>p.pendiente).length,
    // 11/12/2026: «listas» son sólo las que «Registrar lo listo» registraría; una vinculación pendiente sin nómina del
    // periodo no cuenta como lista (antes se contaban todas y el resultado parecía listo para conciliar).
    listas:pv?pv.filas.filter(x=>LISTAS.has(x.estado)||vinculoRegistrable(x,recs[x.fila-1]||{})).filter(x=>estado.archivo?.id!==a?.id||!fueraDePeriodo(x)).length:null,
    otro_periodo:estado.archivo?.id===a?.id&&otroPeriodo()?textoPeriodo(otroPeriodo()):null,sin_leer:(a?.propuesta?.paginas||[]).reduce((n,p)=>n+(p.sin_interpretar?.length||0),0),
    sin_fuente:pv?pv.filas.filter(x=>sinFuentePeriodo(x,recs[x.fila-1]||{})).length:null,aviso_periodo:pv&&estado.archivo?.id===a?.id?periodoSinNomina()?.texto||null:null,previa_error:estado.archivo?.id===a?.id?estado.previaError||null:null,
    repetido:!!a?.repetido};};
  async function subir(files){return tarea(async t=>{const resultados=[],respuestas=new Map();estado.subidos={en_curso:true,total:files.length,filas:resultados};avisar();
   try{
   for(const file of files){exigir(t);let a;
    try{if(!/\.pdf$/i.test(file.name))throw Error('Sólo se admiten PDF (el archivo «'+file.name+'» no termina en .pdf)');
     if(!(file.size>0))throw Error('El archivo está vacío');if(file.size>12582912)throw Error('El PDF pesa '+(file.size/1048576).toFixed(1)+' MB; el máximo es 12 MB');
     const b=await file.arrayBuffer();
     const u=await ubicar(b,file.name,t,respuestas,files.length>1);if(!u){resultados.push({id:null,nombre:file.name,cancelado:true,error:'Elige la semana o quincena de estos pagos y vuelve a subirlo.'});avisar();continue;}
     a=await archivar(b,file.name,u.contexto,t);const yaLeido=!!a.propuesta?.records?.length;estado.archivo=a;estado.previa=null;estado.resultados=[];estado.previaError=null;if(!estado.archivos.some(x=>x.id===a.id))estado.archivos.unshift(a);avisar();
     // El mismo PDF ya archivado conserva su semana: se dice cuál, y la respuesta de ahora no se le aplica a otra.
     const igual=claveContexto(a.contexto||{})===claveContexto(u.contexto);await leerInterno(a,b,t,null,{...u,confirmado:igual?u.confirmado:null});
     if(yaLeido&&igual&&u.confirmado&&otroPeriodo())await guardar({...copia(estado.archivo.propuesta),periodo_confirmado:u.confirmado},t);await previaAuto(t);
     resultados.push({...detalleArchivo(estado.archivo,file.name),repetido:yaLeido,...(igual?{}:{archivado_en:cfg.periodo?.(a.contexto,a.obra_id)?.nombre||'varios periodos'}),...(u.movido?{movido:u.movido}:{})});
    }catch(e){if(!vigente(t))throw e;if(typeof textoError==='function')e=Error(textoError(e));if(a){try{estado.archivo=await rpc('ERROR',{archivo_id:a.id,revision:estado.archivo?.id===a.id?estado.archivo.revision:a.revision,error:e.message},t);}catch{}}resultados.push({id:a?.id||null,nombre:file.name,error:e.message});}
    avisar();
   }
   }finally{if(estado?.subidos)estado.subidos.en_curso=false;}
   avisar();cargarSeccion('resumen',t);return resultados;});}
  async function completar(pagina){return tarea(async t=>{await completarInterno(pagina,t);await previaAuto(t);return estado.archivo;});}
  async function recuperar(id){return tarea(async t=>{const f=estado.anteriores?.find(x=>x.id===id);if(!f)throw Error('Original anterior no disponible en este contexto');const bytes=await bytesOriginal(f,t),u=await ubicar(bytes,f.nombre,t,new Map());if(!u)return estado.archivo;const a=await archivar(bytes,f.nombre,u.contexto,t);estado.archivo=a;estado.previa=null;estado.resultados=[];estado.previaError=null;if(!estado.archivos.some(x=>x.id===a.id))estado.archivos.unshift(a);await leerInterno(a,bytes,t,null,{...u,confirmado:claveContexto(a.contexto||{})===claveContexto(u.contexto)?u.confirmado:null});await previaAuto(t);return estado.archivo;});}
  async function reanudar(){return tarea(async t=>{const a=estado.archivo;if(!a)throw Error('Selecciona un original');await leerInterno(a,await bytesOriginal(a,t),t,a.propuesta?.records?.length?'REINTENTO_SOLICITADO':null);await previaAuto(t);return estado.archivo;});}
  // Cambiar sólo «seleccionado» conserva la vista previa con la nueva revisión para que «Confirmar todas» siga
  // disponible (H8). La huella del servidor sí incluye la casilla: las filas que pasan de desmarcadas a marcadas se
  // recalculan (una por una; con muchas, la vista previa completa) para que el pie no falle con FUENTES_CAMBIARON.
  // Cualquier otra corrección exige recalcularla completa.
  const conservarPrevia=(antes,cambios)=>{const pv=estado.previa;if(pv&&!pv.parcial&&pv.revision===antes&&Object.keys(cambios).every(k=>k==='seleccionado'))return pv;return null;};
  const FILAS_SUELTAS=8;
  async function refrescarMarcadas(indices,t){if(!indices.length||!estado.previa||estado.previa.parcial)return;const a=estado.archivo;
   if(indices.length>FILAS_SUELTAS){const r=await previaPorTramos(a.id,a.revision,t);if(estado.archivo?.id===a.id&&estado.archivo.revision===a.revision){estado.previa=r;estado.previaError=null;avisar();}return;}
   for(const i of indices)await previaFilaInterna(i,t);}
  async function editar(i,cambios){return tarea(async t=>{const p=copia(estado.archivo.propuesta);if(!p.records[i])throw Error('La operación no existe');const antes=!!p.records[i].seleccionado;p.records[i]={...p.records[i],...cambios};
   const pv=conservarPrevia(estado.archivo.revision,cambios);await guardar(p,t);if(pv){estado.previa={...pv,revision:estado.archivo.revision};avisar();if(cambios.seleccionado&&!antes)await refrescarMarcadas([i],t);}return estado.archivo;});}
  async function revisar(){return tarea(async t=>{const a=estado.archivo;estado.previa=await previaPorTramos(a.id,a.revision,t);estado.previaError=null;avisar();return estado.previa;});}
  const TRAMO_PIE=20,esTiempo=e=>e?.code==='57014'||/statement timeout/i.test(e?.message||'');
  async function confirmar(confirmaciones){return tarea(async t=>{const a=estado.archivo;if(!estado.previa||estado.previa.revision!==a.revision||estado.previa.parcial&&confirmaciones.some(c=>!estado.previa.filas.some(x=>x.fila===c.fila)))throw Error('Actualiza la vista previa antes de confirmar');
   const ajena=estado.previa.filas.filter(p=>confirmaciones.some(c=>c.fila===p.fila)).map(fueraDePeriodo).find(Boolean);if(ajena)throw Error(ajena.motivo);
   // 11/12/2026: por tramos, como el lote. Una sola llamada con cientos de operaciones excedía el límite del servidor
   // (8 s) y se revertía completa sin registrar nada. Un tramo que agota el tiempo se divide; una operación sola que lo
   // agota queda como error recuperable visible. Lo confirmado en tramos anteriores se conserva.
   let r;try{const resultados=[],cola=[];for(let i=0;i<confirmaciones.length;i+=TRAMO_PIE)cola.push(confirmaciones.slice(i,i+TRAMO_PIE));
    for(let tramo;(tramo=cola.shift());){exigir(t);
     try{const x=await rpc('CONFIRMAR',{archivo_id:a.id,revision:estado.archivo.revision,confirmado:true,confirmaciones:tramo},t);
      estado.archivo={...estado.archivo,revision:x.revision??estado.archivo.revision,estado:x.estado??estado.archivo.estado};resultados.push(...(x.resultados||[]));}
     catch(e){if(!esTiempo(e))throw e;if(tramo.length>1){const m=Math.ceil(tramo.length/2);cola.unshift(tramo.slice(0,m),tramo.slice(m));continue;}
      resultados.push({fila:tramo[0].fila,estado:'ERROR_RECUPERABLE',explicacion:'El servidor agotó su tiempo de espera; reintenta esta operación.',codigo:'57014'});}
    }
    r={archivo_id:a.id,revision:estado.archivo.revision,estado:estado.archivo.estado,resultados,errores:resultados.filter(x=>x?.estado==='ERROR_RECUPERABLE').length};}
   catch(error){
    exigir(t);let guardado;try{guardado=await rpc('ABRIR',{archivo_id:a.id},t);}catch{throw error;}
    estado.archivo=guardado;estado.previa=null;
    const porFila=new Map((guardado.resoluciones||[]).map(x=>[x.fila||x.resultado?.fila,x.resultado]));
    if(!confirmaciones.some(c=>porFila.has(c.fila)))throw error;
    r={archivo_id:a.id,recuperado:true,resultados:confirmaciones.map(c=>porFila.get(c.fila)||{fila:c.fila,estado:'ERROR_RECUPERABLE',explicacion:'No hay confirmación guardada para esta operación. Revisa y reintenta sólo este pendiente.'})};
   }
   estado.resultados=r.resultados;estado.archivo=await rpc('ABRIR',{archivo_id:a.id},t);estado.previa=null;avisar();await cfg.onConfirmed?.(r,estado);cargarSeccion('resumen',t);return r;});}
  // Marcar o desmarcar todas: un solo guardado de la propuesta (las conciliadas conservan su lectura; sólo cambia «seleccionado»).
  async function marcarTodas(valor){return tarea(async t=>{const p=copia(estado.archivo.propuesta);if(!p.records?.length)throw Error('No hay operaciones');
   if(p.records.every(r=>!!r.seleccionado===!!valor))return estado.archivo;const cambian=valor?p.records.map((r,i)=>r.seleccionado?-1:i).filter(i=>i>=0):[];
   p.records=p.records.map(r=>({...r,seleccionado:!!valor}));
   const pv=conservarPrevia(estado.archivo.revision,{seleccionado:valor});await guardar(p,t);if(pv){estado.previa={...pv,revision:estado.archivo.revision};avisar();await refrescarMarcadas(cambian,t);}return estado.archivo;});}
  // Confirmación global: sólo operaciones listas y marcadas, con la misma acción CONFIRMAR (revalidación de huellas, subtransacción
  // por operación, idempotencia del servidor). Tramos secuenciales para no exceder el límite por llamada.
  const LISTAS=new Set(['LISTO','YA_CONCILIADO']),FINALES=new Set(['CONCILIADO','CONCILIADO_REUTILIZADO','CHEQUE_CANCELADO']),TRAMO=20;
  const categoria=p=>p.estado==='DUPLICADO_EN_ARCHIVO'?'DUPLICADO':/^PAGO_(RECHAZADO|PENDIENTE|POR_VERIFICAR)$/.test(p.estado)?'BANCO':p.estado==='AGUINALDO_POR_CONCILIAR'?'AGUINALDO':p.accion_cheque==='CONFIRMAR_CANCELACION'||/CHEQUE/.test(p.estado)?'CHEQUE':['PAGO_PARCIAL','EXCEDENTE'].includes(p.estado)?'IMPORTE':p.motivo_lote==='PERIODO'?'PERIODO':'REVISION';
  // 08/12/2026 (H2): una operación sin obligación en el periodo del original sólo se registra sola (vinculación
  // pendiente) si la identidad es por cuenta (no sólo por nombre) y la persona no tiene obligaciones en otros periodos
  // cercanos: con obligaciones en otra semana es un periodo por resolver, no un pago de esta semana.
  const IDENTIDAD_FUERTE=new Set(['NOMBRE_Y_CUENTA','NOMBRE_Y_CUENTA_HISTORIAL','NOMBRE_VARIANTE_Y_CUENTA','CONFIRMADA_MANUAL','RESOLVER_OPERACION']);
  // Obligación plausible para la transferencia: termina entre 16 días antes y 3 días después de la fecha bancaria
  // (o sin fechas para juzgar: se trata como plausible). Una obligación lejana (ya liquidada) no bloquea.
  const dias=(a,b)=>(Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/864e5;
  // A quien lleva días propios (Parámetros de nómina) se le puede pagar antes de que terminen: vale una fecha bancaria dentro de sus días.
  const enSusDias=(p,r,o)=>{const q=globalThis.PLATINUM_PERIODOS?.propio?.(o.obra_id||estado?.obra_id,p.trabajador_id,{semana:Number(o.semana)});return !!q&&r.fecha>=q.desde&&r.fecha<=q.hasta;};
  const obligacionesCercanas=(p,r)=>(Array.isArray(p.opciones)?p.opciones:[]).filter(o=>o.trabajador_id===p.trabajador_id&&(!/^\d{4}-\d{2}-\d{2}$/.test(r.fecha||'')||!/^\d{4}-\d{2}-\d{2}$/.test(String(o.hasta||''))||enSusDias(p,r,o)||(d=>d>=-3&&d<=16)(dias(r.fecha,String(o.hasta)))));
  // 11/12/2026: periodo de la transferencia sin fuente. Ninguna opción de la persona cubre la semana del original (o, en
  // «Varios periodos», la fecha bancaria): no hay conciliación NOI guardada, nómina autorizada ni recibo timbrado verificado
  // de ese periodo. 23/12/2026: el orden real es conciliar NOI → dispersar → subir comprobantes → timbrar; con la conciliación
  // guardada el servidor ya da la obligación (NOI_CONCILIADO), sin esperar cierre ni timbrado. Es la causa de «Vinculación pendiente» cuando la nómina de la semana aún no se autoriza; no es error de lectura.
  const diaISO=x=>String(x||'').slice(0,10),esDia=x=>/^\d{4}-\d{2}-\d{2}$/.test(x);
  const semanaArchivo=()=>Number(estado?.archivo?.contexto?.semana)||null,etqSem=n=>globalThis.periodoBreve?.(n,estado?.obra_id)??'S'+n;
  const cubrePeriodo=(o,r,sem)=>!!o&&(sem?Number(o.semana)===sem:esDia(r.fecha||'')&&esDia(diaISO(o.desde))&&esDia(diaISO(o.hasta))&&diaISO(o.desde)<=r.fecha&&r.fecha<=diaISO(o.hasta));
  const sinFuentePeriodo=(p,r)=>p.estado==='VINCULACION_PENDIENTE'&&!!p.trabajador_id&&!(Array.isArray(p.opciones)?p.opciones:[]).some(o=>cubrePeriodo(o,r,semanaArchivo()));
  const fechaMx=x=>esDia(x)?x.slice(8,10)+'/'+x.slice(5,7)+'/'+x.slice(0,4):String(x||'');
  // Aviso del original: ninguna operación tiene obligación de su periodo. Las que no pueden registrarse solas (obligación
  // en otra semana cercana) muestran esta causa en vez de «resolver periodo»; se concilian cuando la nómina del periodo se
  // autoriza (o se incorporan sus recibos timbrados). La regla de registro (vinculoRegistrable) no cambia.
  let memoSinNomina={pv:null,rev:null,res:null};
  function periodoSinNomina(){const a=estado?.archivo,pv=estado?.previa;if(!a||!pv||pv.parcial||pv.revision!==a.revision)return null;
   if(memoSinNomina.pv===pv&&memoSinNomina.rev===a.revision)return memoSinNomina.res;
   const recs=a.propuesta?.records||[],sem=semanaArchivo(),fechas=new Set();let sin=0,res=null;
   const alguna=pv.filas.some(p=>{const r=recs[p.fila-1]||{};return cubrePeriodo(p.fuente,r,sem)||(Array.isArray(p.opciones)?p.opciones:[]).some(o=>cubrePeriodo(o,r,sem));});
   if(!alguna){for(const p of pv.filas){const r=recs[p.fila-1]||{};if(sinFuentePeriodo(p,r)){sin++;if(esDia(r.fecha||''))fechas.add(r.fecha);}}}
   if(sin){const fs=[...fechas].sort(),periodo=sem?etqSem(sem):'el periodo del '+(fs.length?fs.map(fechaMx).join(', '):'pago'),dePeriodo=('de '+periodo).replace('de el ','del ');
    // La previsión social no está en NOI: lo único que falta es autorizar el cierre.
    if(a.contexto?.concepto==='PREVISION_SOCIAL')res={operaciones:sin,semana:sem,fechas:fs,periodo,motivo:'La previsión social no está en NOI: se concilia al autorizar el cierre '+dePeriodo+'.',
     texto:'La previsión social no está en NOI: estas '+sin+' operación(es) quedan con «Vinculación pendiente» hasta que se autorice el cierre '+dePeriodo+'. Después usa «Registrar lo listo»: se conciliarán sin volver a cargar el PDF.'};
    else res={operaciones:sin,semana:sem,fechas:fs,periodo,
     motivo:'Sin conciliación NOI guardada ni recibo timbrado '+dePeriodo+' para esta persona: se concilia al guardar la conciliación NOI de ese periodo; si ya la guardaste, revisa la diferencia de su renglón.',
     texto:'Ninguna operación de este original tiene obligación '+dePeriodo+': no hay conciliación NOI guardada, nómina autorizada ni recibos timbrados de ese periodo para estas personas. '
      +'Por eso '+sin+' operación(es) quedan con «Vinculación pendiente»; no es un error de lectura. Guarda la conciliación NOI '+(sem?('de '+etqSem(sem)).replace('de NOI ','del periodo '):'de ese periodo')
      +' en el Conciliador (no hace falta autorizar ni timbrar) y después usa «Registrar lo listo»: se conciliarán sin volver a cargar el PDF. Si ya la guardaste, revisa ahí la diferencia de su renglón.'};}
   memoSinNomina={pv,rev:a.revision,res};return res;}
  // 23/12/2026: PREVISION_POR_AUTORIZAR: el depósito incluye la previsión social de la fotografía (no está en NOI). La persona y su
  // nómina ya están identificadas; el pago se registra ahora y se aplica completo al autorizar el cierre.
  // Un solo depósito por la suma exacta de lo que la persona tiene en la semana del original (nómina y finiquito): el pago se registra
  // y se reparte al autorizar; no se adivina un parcial.
  const sumaPropia=(p,r)=>{const cs=obligacionesCercanas(p,r),sem=semanaArchivo();return !!sem&&cs.length>1&&cs.every(o=>Number(o.semana)===sem)&&cs.reduce((x,o)=>x+Math.round(Number(o.importe)*100),0)===Math.round(Number(r.importe)*100);};
  const previsionRegistrable=(p,r)=>p.estado==='PREVISION_POR_AUTORIZAR'&&!!p.trabajador_id&&r.estado==='EXITOSO';
  const vinculoRegistrable=(p,r)=>previsionRegistrable(p,r)||p.estado==='VINCULACION_PENDIENTE'&&!!p.trabajador_id&&r.estado==='EXITOSO'&&p.accion_cheque!=='CONFIRMAR_CANCELACION'
   &&(IDENTIDAD_FUERTE.has(r.asociacion?.metodo)||IDENTIDAD_FUERTE.has(r.asociacion?.estado))&&(!obligacionesCercanas(p,r).length||sumaPropia(p,r));
  // Misma regla para el lote y para «Confirmar importación y conciliación» (pie): una vinculación pendiente con
  // obligación de la persona en otro periodo cercano, o con identidad sólo por nombre, no se registra sin decisión
  // individual en «Resolver operación». Devuelve la causa o null.
  function motivoVinculo(p,r){
   const fuerte=IDENTIDAD_FUERTE.has(r.asociacion?.metodo)||IDENTIDAD_FUERTE.has(r.asociacion?.estado),cercanas=obligacionesCercanas(p,r);
   const sem=Number(estado?.archivo?.contexto?.semana)||null,propias=cercanas.filter(o=>sem&&Number(o.semana)===sem),otras=cercanas.filter(o=>!(sem&&Number(o.semana)===sem));
   const lista=xs=>[...new Set(xs.map(o=>etqSem(o.semana)))].join(', ');
   if(!fuerte)return{categoria:'REVISION',motivo:'Persona identificada sólo por nombre o sin cuenta documentada'+(cercanas.length?' (tiene obligación en '+lista(cercanas)+')':'')+': confirma la identidad en «Resolver operación».'};
   if(otras.length)return{categoria:'PERIODO',motivo:'Hay una obligación de esta persona en otro periodo ('+lista(otras)+'): resuélvela en «Resolver operación».'};
   if(propias.length)return{categoria:'REVISION',motivo:'Su obligación de '+lista(propias)+' no se vinculó sola (importe, concepto o cuenta): elígela en «Resolver operación».'};
   return null;}
  const centavos=x=>Math.round(Number(x)*100);
  function bloqueoVinculo(p){const r=estado?.archivo?.propuesta?.records?.[p.fila-1]||{};
   // 23/12/2026: el depósito es el aguinaldo de la persona (importe idéntico al de su folio): no se aplica como parcial o
   // excedente de la nómina; se concilia en su folio con el mismo PDF.
   if(p.estado==='AGUINALDO_POR_CONCILIAR'){const g=p.aguinaldo||{};
    return{categoria:'AGUINALDO',motivo:'Es el aguinaldo de la persona'+(g.folio?' (folio '+g.folio+(g.ejercicio?' de '+g.ejercicio:'')+')':'')+(g.pagado?': ya está conciliado en su folio. Aquí no falta nada.':(estado?.resultados||[]).some(x=>x?.fila===p.fila&&x.pago_id)?': concílialo en el Conciliador de aguinaldo. El pago ya quedó registrado aquí, sin aplicarse a la nómina.':': súbelo en el Conciliador de aguinaldo. No se registra como pago de nómina.')};}
   if(p.estado==='FUENTE_DOCUMENTAL_CAMBIADA')return{categoria:'REVISION',motivo:'El importe de esta persona en la conciliación NOI o en su recibo cambió después de su primer pago: revisa su renglón en el Conciliador.'};
   // N2: un parcial/excedente cuyo importe coincide al centavo con OTRA obligación cercana de la misma persona es, casi
   // seguro, el pago de esa otra semana (p. ej. pago atrasado): no se aplica como parcial sin decisión individual.
   if(['PAGO_PARCIAL','EXCEDENTE'].includes(p.estado)&&p.trabajador_id&&Number.isFinite(Number(r.importe))){
    const otra=obligacionesCercanas(p,r).find(o=>o.clave!==p.fuente?.clave&&o.importe!=null&&centavos(o.importe)===centavos(r.importe));
    return otra?{categoria:'PERIODO',motivo:'El importe coincide exacto con su obligación de S'+otra.semana+(p.fuente?.semana?' (la vista previa la aplicaría a S'+p.fuente.semana+' como '+(p.estado==='EXCEDENTE'?'excedente':'pago parcial')+')':'')+': resuélvela en «Resolver operación».'}:null;}
   if(p.estado!=='VINCULACION_PENDIENTE'||!p.trabajador_id||vinculoRegistrable(p,r))return null;
   // 11/12/2026: si el periodo del original no tiene nómina autorizada ni recibos timbrados, la causa se dice tal cual (antes:
   // «obligación en otro periodo (S36)», aunque S36 ya estuviera pagada). Las categorías no cambian.
   const m=motivoVinculo(p,r),sinNomina=sinFuentePeriodo(p,r)&&periodoSinNomina();
   if(m&&sinNomina&&m.categoria==='PERIODO')return{categoria:'PERIODO',motivo:sinNomina.motivo+' Si la transferencia corresponde a otra semana, resuélvela en «Resolver operación».'};
   return m||{categoria:'REVISION',motivo:sinNomina?sinNomina.motivo:'Vinculación pendiente: revísala en «Resolver operación».'};}
  function resumenListas(){
   const a=estado?.archivo,pv=estado?.previa;if(!a||!pv||pv.parcial||pv.revision!==a.revision)return null;
   const recs=a.propuesta?.records||[],hechas=new Map((estado.resultados||[]).map(r=>[r?.fila,r])),listas=[],excluidas={CHEQUE:[],IMPORTE:[],REVISION:[],PERIODO:[],AGUINALDO:[],BANCO:[],DUPLICADO:[]};let conciliadas=0,desmarcadas=0;
   for(const p of pv.filas){const r=recs[p.fila-1]||{};
    if(FINALES.has(hechas.get(p.fila)?.estado)){conciliadas++;continue;}
    // Persona identificada y transferencia exitosa sin obligación aprobada: se registra el pago con vinculación pendiente.
    const vinculo=vinculoRegistrable(p,r);
    if(!vinculo&&(!LISTAS.has(p.estado)||p.accion_cheque==='CONFIRMAR_CANCELACION')){
     const b=p.trabajador_id?bloqueoVinculo(p):null;
     excluidas[b?b.categoria:categoria(p)].push({fila:p.fila,titular:r.titular||'Titular pendiente',motivo:b?b.motivo:p.explicacion||p.motivo||p.estado});continue;}
    const otro=r.seleccionado&&fueraDePeriodo(p);if(otro){(excluidas.OTRO_PERIODO||=[]).push({fila:p.fila,titular:r.titular||'Titular pendiente',motivo:otro.motivo});continue;}
    // Leída antes de tener fuente: el servidor ya reconoce a la persona, pero la lectura guardada no la tiene ni la marcó.
    if(!r.seleccionado){if(!r.trabajador_id&&p.trabajador_id)excluidas.REVISION.push({fila:p.fila,titular:r.titular||'Titular pendiente',motivo:'La persona se reconoció después de la lectura: marca su casilla para registrarla.'});else desmarcadas++;continue;}
    listas.push({vinculo_pendiente:vinculo,...(p.estado==='PREVISION_POR_AUTORIZAR'?{prevision:true}:{}),fila:p.fila,huella:p.huella,titular:r.titular||'',importe:r.importe});
   }
   return{listas,vinculo_pendiente:listas.filter(x=>x.vinculo_pendiente).length,excluidas,conciliadas,desmarcadas,importe:listas.reduce((x,y)=>x+(Number(y.importe)||0),0)};
  }
  // 09/12/2026 (R-9): POR_AUTORIZAR = pago registrado cuya conciliación espera a un conciliador autorizado (banco_puede_conciliar);
  // no es fallida ni «sin registrar». La clave sólo aparece cuando hay alguna (los totales anteriores conservan su forma).
  const totalesLote=l=>{const t={CONFIRMADO:0,YA_EXISTENTE:0,FALLIDO:0,PENDIENTE:0,total:0,procesados:0};for(const x of Object.values(l.filas)){t.total++;const k=x.estado==='PROCESANDO'?'PENDIENTE':x.estado;t[k]=(t[k]||0)+1;if(!['PENDIENTE','PROCESANDO'].includes(x.estado))t.procesados++;}return t;};
  const sinPermiso=e=>e?.code==='42501'||/permiso|Cambió el centro o la sesión|sesión terminó/i.test(e?.message||'');
  let loteEnCurso=null,numLote=0;
  function confirmarListas(){return loteEnCurso||=loteBanco(false).finally(()=>{loteEnCurso=null;});}
  function reintentarFallidas(){return loteEnCurso||=loteBanco(true).finally(()=>{loteEnCurso=null;});}
  function loteBanco(soloFallidas){return tarea(async t=>{
   if(!estado.archivo)throw Error('Selecciona un original');if(!estado.puede_importar)throw Error('Tu cuenta no puede importar en este centro');
   if(soloFallidas&&!estado.lote)throw Error('No hay un lote previo para reintentar');
   const id=estado.archivo.id;
   // Revalida la versión: vista previa de la revisión vigente antes de confirmar.
   if(!estado.previa||estado.previa.parcial||estado.previa.revision!==estado.archivo.revision){estado.previa=await previaPorTramos(id,estado.archivo.revision,t);avisar();}
   let res=resumenListas(),l=estado.lote,filas;
   if(soloFallidas){const f=new Set(Object.keys(l.filas).filter(k=>l.filas[k].estado==='FALLIDO').map(Number));filas=res.listas.filter(x=>f.has(x.fila));
    for(const k of f)l.filas[k]=filas.some(x=>x.fila===k)?{...l.filas[k],estado:'PENDIENTE',motivo:null}:{...l.filas[k],estado:'PENDIENTE',motivo:'Ya no está lista en la vista previa; revísala'};}
   else{l=estado.lote={id:'B'+(++numLote),archivo_id:id,filas:{},excluidas:res.excluidas};filas=res.listas;for(const x of filas)l.filas[x.fila]={estado:'PENDIENTE',titular:x.titular};}
   l.detenido=null;l.en_curso=true;l.totales=totalesLote(l);avisar();
   const detener=m=>{l.detenido||=m;};
   const anotar=(rs,repetido)=>{for(const rr of rs||[]){const f=l.filas[rr.fila];if(!f)continue;
    if(FINALES.has(rr.estado))Object.assign(f,{estado:repetido||rr.estado==='CONCILIADO_REUTILIZADO'?'YA_EXISTENTE':'CONFIRMADO',motivo:repetido?'Ya conciliada':rr.estado==='CONCILIADO_REUTILIZADO'?'Pago existente reutilizado':null});
    else if(rr.pago_id&&rr.estado==='VINCULACION_PENDIENTE')Object.assign(f,{estado:'CONFIRMADO',motivo:'Pago registrado · vinculación pendiente'});
    else if(rr.pago_id&&rr.estado==='PREVISION_POR_AUTORIZAR')Object.assign(f,{estado:'CONFIRMADO',motivo:'Pago registrado · incluye previsión social: se aplica completo después de autorizar el cierre'});
    else if(rr.pago_id&&rr.estado==='AUTORIZACION_PENDIENTE')Object.assign(f,{estado:'POR_AUTORIZAR',motivo:'Pago registrado · pendiente de conciliador autorizado'});
    else if(rr.estado==='ERROR_RECUPERABLE')Object.assign(f,{estado:'FALLIDO',motivo:rr.explicacion||'Error recuperable'});
    else Object.assign(f,{estado:'PENDIENTE',motivo:rr.explicacion||rr.estado});}};
   const enviar=async tramo=>{for(let intento=0;;intento++){
    try{return await rpc('CONFIRMAR',{archivo_id:id,revision:estado.archivo.revision,confirmado:true,confirmaciones:tramo.map(x=>({fila:x.fila,huella:x.huella}))},t);}
    catch(e){
     if(intento>0||!/FUENTES_CAMBIARON|cambió en otra sesión/.test(e.message))throw e;
     // La versión cambió: nueva vista previa; sólo siguen las que continúan listas.
     estado.archivo=await rpc('ABRIR',{archivo_id:id},t);estado.previa=await previaPorTramos(id,estado.archivo.revision,t);
     const vig=new Map(resumenListas().listas.map(x=>[x.fila,x])),quedan=[];
     for(const x of tramo){const n=vig.get(x.fila);if(n)quedan.push(n);else Object.assign(l.filas[x.fila],{estado:'PENDIENTE',motivo:'Su vista previa cambió y ya no está lista; revísala'});}
     if(!quedan.length)return null;tramo.splice(0,tramo.length,...quedan);
    }}};
   try{
    // Cola de tramos: si el servidor agota su tiempo (revierte todo el tramo), el tramo se divide y se reintenta.
    const cola=[];for(let i=0;i<filas.length;i+=TRAMO)cola.push(filas.slice(i,i+TRAMO));
    for(let tramo;(tramo=cola.shift());){
     if(!vigente(t)){detener('Cambió el centro o la sesión; el lote se detuvo sin mezclar resultados.');break;}
     for(const x of tramo)l.filas[x.fila].estado='PROCESANDO';l.totales=totalesLote(l);avisar();
     try{const r=await enviar(tramo);
      if(r){estado.archivo={...estado.archivo,revision:r.revision,estado:r.estado};anotar(r.resultados,r.repetido);for(const x of tramo)if(l.filas[x.fila].estado==='PROCESANDO')Object.assign(l.filas[x.fila],{estado:'PENDIENTE',motivo:'No marcada en el servidor'});}
     }catch(e){
      if(e.code==='57014'||/statement timeout/i.test(e.message)){
       if(tramo.length>1){const m=Math.ceil(tramo.length/2);for(const x of tramo)l.filas[x.fila].estado='PENDIENTE';cola.unshift(tramo.slice(0,m),tramo.slice(m));l.totales=totalesLote(l);avisar();continue;}
       Object.assign(l.filas[tramo[0].fila],{estado:'FALLIDO',motivo:'El servidor agotó su tiempo de espera; reintenta esta operación.'});l.totales=totalesLote(l);avisar();continue;
      }
      if(sinPermiso(e)||!vigente(t)){for(const x of tramo)Object.assign(l.filas[x.fila],{estado:'PENDIENTE',motivo:e.message});detener(e.message);break;}
      // Respuesta perdida: consulta lo guardado antes de marcar fallo.
      let g=null;const rev=estado.archivo.revision,previas=new Map((estado.archivo.resoluciones||[]).map(x=>[x.fila,x.updated_at]));try{g=await rpc('ABRIR',{archivo_id:id},t);}catch{}
      if(g)estado.archivo=g;const guardadas=new Map((g?.resoluciones||[]).map(x=>[x.fila||x.resultado?.fila,x.resultado]));
      // Un pago pendiente de vincular sólo cuenta si se guardó en este intento: subió la revisión y cambió la marca de esa fila.
      const nueva=f=>g.revision!==rev&&(!previas.has(f)||previas.get(f)!==g.resoluciones.find(x=>x.fila===f)?.updated_at);
      for(const x of tramo){const rr=guardadas.get(x.fila);if(FINALES.has(rr?.estado))Object.assign(l.filas[x.fila],{estado:'CONFIRMADO',motivo:'Respuesta recuperada del servidor'});
       else if(rr?.pago_id&&(rr.estado==='AUTORIZACION_PENDIENTE'||nueva(x.fila)&&['VINCULACION_PENDIENTE','PREVISION_POR_AUTORIZAR'].includes(rr.estado)))anotar([{...rr,fila:x.fila}]);else Object.assign(l.filas[x.fila],{estado:'FALLIDO',motivo:e.message});}
     }
     l.totales=totalesLote(l);avisar();
    }
    if(l.detenido)for(const x of Object.values(l.filas))if(x.estado==='PENDIENTE'&&!x.motivo)x.motivo=l.detenido;
    if(vigente(t)){estado.archivo=await rpc('ABRIR',{archivo_id:id},t);estado.resultados=estado.archivo.resoluciones?.map(r=>r.resultado)||[];estado.previa=null;}
    if(l.totales.CONFIRMADO+l.totales.YA_EXISTENTE+(l.totales.POR_AUTORIZAR||0))await cfg.onConfirmed?.({archivo_id:id,lote:true,resultados:estado.resultados,silencioso:enLote},estado);
    if(vigente(t)&&!enLote)cargarSeccion('resumen',t);
    return l;
   }finally{l.en_curso=false;l.totales=totalesLote(l);}
  });}
  // Un solo recorrido para varios originales (08/12/2026): cada original pendiente se abre (relectura si el lector cambió),
  // se actualiza su vista previa y se confirman sólo sus operaciones listas con la misma acción CONFIRMAR (idempotente en
  // el servidor). Lo demás queda con su causa. Es también la recuperación de los originales LEÍDOS sin registrar.
  const esPendiente=a=>a.pendiente!=null?!!a.pendiente:(a.operaciones>a.registradas&&a.estado!=='ERROR');
  const pendientes=()=>{const r=estado?.resumen;if(!r?.disponible)return (estado?.archivos||[]).filter(a=>a.estado==='LEIDO'||a.estado==='ARCHIVADO').map(a=>({...a,operaciones:null,registradas:null}));
   return r.filas.filter(esPendiente);};
  async function registrarPendientes(ids,progreso){
   if(!estado)throw Error('Abre el contexto bancario');if(!estado.puede_importar)throw Error('Tu cuenta no puede importar en este centro');
   if(ocupado||enLote)throw Error('Espera a que termine la operación actual');
   const lista=[...new Set(ids||pendientes().map(a=>a.id))];if(!lista.length)throw Error('No hay originales con operaciones sin registrar');
   const t0=secuencia,nombres=new Map([...(estado.resumen?.filas||[]),...estado.archivos].map(a=>[a.id,a.nombre]));
   const r=estado.lotePendientes={total:lista.length,hechos:0,en_curso:true,detenido:null,archivos:[],totales:{CONFIRMADO:0,YA_EXISTENTE:0,FALLIDO:0,PENDIENTE:0,POR_AUTORIZAR:0},excluidas:{CHEQUE:0,IMPORTE:0,REVISION:0,PERIODO:0,AGUINALDO:0,BANCO:0,DUPLICADO:0},desmarcadas:0};
   enLote=true;avisar();
   try{
    for(const id of lista){
     if(!vigente(t0)){r.detenido='Cambió el centro, el contexto o la sesión; el recorrido se detuvo sin mezclar resultados.';break;}
     const f={id,nombre:nombres.get(id)||id,estado:'PROCESANDO',motivo:null,confirmadas:0,ya_existentes:0,fallidas:0,pendientes:0,por_autorizar:0};r.archivos.push(f);avisar();progreso?.(r);
     try{
      await seleccionar(id);
      let res=resumenListas();
      // Una confirmación en vuelo (otra pestaña o una página recargada) puede cambiar la revisión mientras se arma la
      // vista previa: se reabre el original una vez antes de dejarlo «sin vista previa».
      if(!res&&estado.archivo?.propuesta?.records?.length&&vigente(t0)){await seleccionar(id);res=resumenListas();}
      if(!estado.archivo?.propuesta?.records?.length){f.estado='SIN_LECTURA';f.motivo=estado.archivo?.aviso_lectura||'El original no tiene operaciones legibles; revísalo y usa «Completar sólo esta página».';}
      else if(!res){f.estado='SIN_VISTA_PREVIA';f.motivo=estado.previaError||'No se construyó la vista previa; reintenta este original.';}
      else{
       for(const k of Object.keys(res.excluidas))r.excluidas[k]=(r.excluidas[k]||0)+res.excluidas[k].length;r.desmarcadas+=res.desmarcadas;
       f.excluidas=Object.fromEntries(Object.entries(res.excluidas).map(([k,v])=>[k,v.length]));
       const sinNomina=periodoSinNomina();
       if(otroPeriodo())f.otro_periodo=textoPeriodo(otroPeriodo());
       if(!res.listas.length&&f.otro_periodo){f.estado='OTRO_PERIODO';f.motivo=f.otro_periodo+' Ábrelo y confirma de qué semana es.';}
       else if(!res.listas.length&&sinNomina&&!res.conciliadas){f.estado='SIN_NOMINA';f.motivo=sinNomina.texto;}
       else if(!res.listas.length){f.estado=res.conciliadas?'SIN_PENDIENTES_LISTAS':'SIN_LISTAS';f.motivo=res.conciliadas?'Lo listo ya estaba registrado; quedan casos por revisar.':'Ninguna operación lista: revisa sus causas en el original.';}
       else{const l=await confirmarListas();
        f.confirmadas=l.totales.CONFIRMADO;f.ya_existentes=l.totales.YA_EXISTENTE;f.fallidas=l.totales.FALLIDO;f.pendientes=l.totales.PENDIENTE;f.por_autorizar=l.totales.POR_AUTORIZAR||0;
        for(const k of Object.keys(r.totales))r.totales[k]+=l.totales[k]||0;
        f.estado=l.detenido?'DETENIDO':l.totales.FALLIDO?'CON_FALLAS':'TERMINADO';f.motivo=l.detenido||null;
        if(l.totales.FALLIDO)f.falla=l.totales.FALLIDO+' operación(es) con falla'+(m=>m?' ('+m+')':'')(Object.values(l.filas).find(x=>x.estado==='FALLIDO')?.motivo);
        if(l.detenido&&sinPermiso({message:l.detenido})){r.detenido=l.detenido;}
       }
      }
     }catch(e){f.estado='ERROR';f.motivo=e.message;if(sinPermiso(e)||!vigente(t0)){r.detenido=e.message;}}
     r.hechos++;avisar();progreso?.(r);if(r.detenido)break;
    }
   }finally{enLote=false;r.en_curso=false;if(estado&&vigente(t0)){try{await cargarSeccion('resumen',t0);}catch{}}avisar();}
   // Un original que falló antes de leer sus operaciones no suma en los totales: se cuenta aparte para que el resumen lo diga.
   r.con_error=[...r.archivos.filter(f=>['ERROR','CON_FALLAS','SIN_VISTA_PREVIA','SIN_LECTURA','DETENIDO','PROCESANDO'].includes(f.estado)),...lista.filter(id=>!r.archivos.some(f=>f.id===id)).map(id=>({id,nombre:nombres.get(id)||id,estado:'SIN_PROCESAR',motivo:r.detenido}))];if(r.con_error.length)avisar();
   if(r.totales.CONFIRMADO+r.totales.YA_EXISTENTE+r.totales.POR_AUTORIZAR)await cfg.onConfirmed?.({lote:true,pendientes:true,totales:r.totales,con_error:r.con_error.length},estado);
   return r;}
  function cerrar(){secuencia++;estado=null;cacheBytes.clear();avisar();}
  return Object.freeze({abrir,reintentar,mas,seleccionar,subir,completar,recuperar,reanudar,reprocesar,etapa,desactualizada,editar,marcarTodas,revisar,previaFila,confirmar,bloqueoVinculo:p=>fueraDePeriodo(p)||bloqueoVinculo(p),otroPeriodo:()=>{const v=otroPeriodo();return v&&{...v,texto:textoPeriodo(v),otro:estado.archivo.contexto?.semana?cfg.sugerirPeriodo?.(estado.archivo.contexto,estado.obra_id,{numero:v.numero,fecha:v.fecha})||null:null};},confirmarPeriodo,paraMover:s=>paraMover(s).length,moverPeriodo,resumenListas,periodoSinNomina,confirmarListas,reintentarFallidas,
   pendientes,registrarPendientes,cerrar,estado:()=>estado,ocupado:()=>ocupado||enLote});
 }
 return Object.freeze({crear,combinarPagina,llave});
});
