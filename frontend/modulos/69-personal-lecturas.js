/* Lecturas acotadas de personal. Una lectura parcial nunca certifica el centro completo. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??'');
 let alcance=null,solicitudes=new Map();
 const completos=new WeakMap();
 const metricas=[];
 const reloj=()=>performance.now();
 const clave=()=>[OBRA?.id,USER?.id,EMPRESA_ACTIVA,esVip(),esAdmin(),puedeEditarTrabajador()].join('|');
 function contexto(){
  const firma=clave();
  if(alcance?.firma!==firma||alcance?.cliente!==sb){alcance={firma,cliente:sb};solicitudes=new Map();}
  return alcance;
 }
 const vigente=c=>c===contexto()&&NAV_STEP==='trabajadores';
 function medir(ruta,modo){
  const inicio=reloj(),e={ruta,modo,solicitudes:0,paginas:0,bytes:0,red_ms:0,preparacion_ms:0,render_ms:0};
  return {
   consulta(n,ms){e.solicitudes++;e.paginas++;e.red_ms+=ms;if(n)e.bytes+=new TextEncoder().encode(JSON.stringify(n)).length;},
   preparacion(ms){e.preparacion_ms+=ms;}, render(ms){e.render_ms+=ms;},
   marca(nombre){e[nombre+'_ms']=reloj()-inicio;},
   fin(estado='ok'){e.estado=estado;e.total_ms=reloj()-inicio;metricas.push({...e});if(metricas.length>240)metricas.shift();}
  };
 }
 function leer(tabla,claveLectura,construir,medicion){
  const c=contexto(),k=tabla+':'+claveLectura;
  if(solicitudes.has(k))return solicitudes.get(k);
  const replica=window.PLATINUM_DATOS,t=replica?.iniciar();
  const p=(async()=>{
   const filas=await fetchAllRows(()=>{
    if(!vigente(c))throw Error('El contexto de lectura cambió.');
    return construir(c.cliente.from(tabla));
   },tabla==='sueldos_internos'?'trabajador_id':null,medicion?.consulta,tabla==='sueldos_internos'?{desempate:false}:{});
   if(!vigente(c))throw Error('El contexto de lectura cambió.');
   if(filas.error||!Array.isArray(filas.data))throw Error(filas.error?.message||'Lectura incompleta.');
   return {filas:filas.data,t,c,replica};
  })().finally(()=>{replica?.cerrar(t);if(solicitudes.get(k)===p)solicitudes.delete(k);});
  solicitudes.set(k,p);return p;
 }
 function aplicarFila(w,c=contexto(),confirmado=true){
  if(!vigente(c)||!w?.id||w.obra_id!==OBRA.id||w.eliminado)return null;
  const replica=window.PLATINUM_DATOS;
  const actual=WORKERS.find(x=>x.id===w.id);
  if(actual&&replica?.masReciente(actual,w))return null;
  if(replica&&(confirmado||actual?.updated_at!==w.updated_at))replica.aplicar({table:'trabajadores',eventType:actual?'UPDATE':'INSERT',new:w});
  else if(replica&&!actual)return null;
  else if(!replica)WORKERS=WORKERS.filter(x=>x.id!==w.id).concat(w);
  // La fila completa sólo queda disponible para la ficha/guardado actual.
  if(!OBRA_CARGA_COMPLETA){
   const guardada=WORKERS.find(x=>x.id===w.id);
   if(guardada?.updated_at===w.updated_at)WORKERS=WORKERS.map(x=>x.id===w.id?w:x);
  }
  if(confirmado)window.PLATINUM_PADRON?.invalidar('trabajadores');
  completos.set(w,c);
  if(!replica&&typeof renderTable==='function')renderTable();
  return w;
 }
 async function trabajador(id,c,medicion){
  const local=WORKERS.find(w=>w.id===id&&w.obra_id===OBRA?.id);
  const lecturaCentro=typeof OBRA_LECTURA_VERIFICADA!=='undefined'?OBRA_LECTURA_VERIFICADA:null;
  if(local&&(completos.get(local)===c||OBRA_CARGA_COMPLETA&&lecturaCentro?.obra===OBRA.id&&lecturaCentro?.sesion===USER.id+':'+esVip()))return local;
  const obra=OBRA.id;
  const {filas,t,replica}=await leer('trabajadores',obra+':'+id,q=>q.select('*').eq('obra_id',obra).eq('id',id).eq('eliminado',false),medicion);
  if(!vigente(c))return null;
  const w=(replica?.publicar(t,filas,'trabajadores')??filas).find(x=>x.id===id);
  if(!w||!aplicarFila(w,c,false))throw Error('La ficha cambió o ya no está disponible en este centro. Reintenta.');
  return w;
 }
 const destino={
  documentos:()=>DOCSX, pagos:()=>PAGOS, descuentos:()=>DESC, cheques:()=>CHEQUES,
  vacaciones:()=>VAC,actas:()=>ACTAS,nom035:()=>NOM,prima_pagos:()=>PRIMAS,sueldos_internos:()=>SUELDOSINT
 };
 // Pertenecen a la persona: se leen de cualquier centro y, si conserva la antigüedad, también de su ficha anterior.
 const DE_LA_PERSONA=['vacaciones','actas','nom035','prima_pagos'];
 function traslado(w,c){
  const k='traslado:'+w.obra_id+':'+w.id;
  if(typeof leerPrestacionesTraslado!=='function')return Promise.resolve(null);
  if(solicitudes.has(k))return solicitudes.get(k);
  const p=leerPrestacionesTraslado(w.obra_id,w.id).finally(()=>{if(solicitudes.get(k)===p)solicitudes.delete(k);});
  solicitudes.set(k,p);return p;
 }
 function instalar(tabla,w,filas){
  const relacion=f=>f.trabajador_id===w.id||(tabla==='cheques'&&!f.trabajador_id&&w.curp&&f.curp===w.curp&&f.obra_id===w.obra_id);
  const base=destino[tabla]().filter(f=>!relacion(f)).concat(filas);
  switch(tabla){
   case 'documentos':DOCSX=base;break;
   case 'pagos':PAGOS=base;break;
   case 'cheques':CHEQUES=base;break;
   case 'descuentos':DESC=base;break;
   case 'vacaciones':VAC=base;break;
   case 'actas':ACTAS=base;break;
   case 'nom035':NOM=base;break;
   case 'prima_pagos':PRIMAS=base;break;
   case 'sueldos_internos':SUELDOSINT=base;break;
  }
 }
 async function seccion(tabla,w,c,medicion){
  if(!destino[tabla]||tabla==='sueldos_internos'&&!esVip())return;
  const personal=DE_LA_PERSONA.includes(tabla),extrasP=personal?traslado(w,c):null;extrasP?.catch(()=>{});
  const r=await leer(tabla,w.id,q=>{
   q=q.select('*');
   if(tabla==='cheques'&&/^[A-Z0-9]{18}$/.test(w.curp||''))
    return q.eq('obra_id',w.obra_id).eq('eliminado',false).or('trabajador_id.eq.'+w.id+',and(trabajador_id.is.null,curp.eq.'+w.curp+')');
   q=q.eq('trabajador_id',w.id);
   if(tabla==='documentos')return q.eq('anulado',false);
   if(tabla==='pagos')return q; // vínculos históricos por ID, bajo RLS
   if(personal)return tabla==='prima_pagos'?q.eq('activo',true):q;
   q=q.eq('obra_id',w.obra_id);
   return tabla==='cheques'?q.eq('eliminado',false):q;
  },medicion);
  const extras=(await extrasP)?.[tabla]||[];
  if(!vigente(c))return;
  let filas=r.replica?.publicar(r.t,r.filas.filter(f=>!personal||f.obra_id===w.obra_id),tabla)??r.filas;
  if(personal){const vistos=new Set(filas.map(f=>f.id));for(const f of r.filas.concat(extras))if(!vistos.has(f.id)&&(f.obra_id!==w.obra_id||f.ficha_origen!=null)&&(tabla!=='prima_pagos'||f.activo!==false)){vistos.add(f.id);filas=filas.concat(f);}}
  instalar(tabla,w,filas.filter(f=>f.trabajador_id===w.id||(tabla==='cheques'&&!f.trabajador_id&&w.curp&&f.curp===w.curp&&f.obra_id===w.obra_id)));
  // Pagos: estado de registro y aplicación comprobados en el servidor (resolución bancaria por pago).
  if(tabla==='pagos'&&typeof sb!=='undefined'&&sb?.from){const ids=filas.filter(f=>f.trabajador_id===w.id).map(f=>f.id).filter(Boolean),mapa=window.PAGOS_RESOLUCION||(window.PAGOS_RESOLUCION=new Map());
   // Lotes de 100 pagos en paralelo (antes, uno tras otro); se publican sólo si todos responden y el contexto sigue vigente.
   try{const lotes=[];for(let i=0;i<ids.length;i+=100)lotes.push(ids.slice(i,i+100));
    const rs=await Promise.all(lotes.map(l=>sb.from('control_banco_resoluciones').select('pago_id,estado,obligacion_id,aplicacion_id,resultado').in('pago_id',l)));
    const err=rs.find(r=>r.error);if(err)throw err.error;if(!vigente(c))return;for(const r of rs)for(const x of r.data||[])mapa.set(x.pago_id,x);window.PAGOS_RESOLUCION_ERROR=null;}
   catch(e){window.PAGOS_RESOLUCION_ERROR=textoError(e)||'No se consultó la aplicación de los pagos';}}
 }
 /* Catálogo de cuadrillas del padrón ligero: una lectura por centro y contexto; se vuelve a leer si el padrón
    invalida 'cuadrillas' (cambio en vivo) o si otra lectura reemplazó CUADS. */
 let cuadLeidas=null;
 function olvidarCuadrillas(){cuadLeidas=null;}
 async function cuadrillas(c=contexto(),medicion,obra=OBRA.id){
  if(OBRA_CARGA_COMPLETA&&obra===OBRA.id)return CUADS;
  if(obra===OBRA.id&&cuadLeidas?.c===c&&cuadLeidas.obra===obra&&cuadLeidas.lista===CUADS)return CUADS;
  const r=await leer('cuadrillas',obra,q=>q.select('*').eq('obra_id',obra),medicion);
  if(!vigente(c))return [];
  if(obra!==OBRA.id)return r.filas;
  CUADS=(r.replica?.publicar(r.t,r.filas,'cuadrillas')??r.filas).filter(q=>q.obra_id===obra);
  cuadLeidas={c,obra,lista:CUADS};
  return CUADS;
 }
 /* Expediente documental de la ficha (04/12/2026): recibos PDF, CFDI XML y acuses IMSS desde la fuente canónica del
    servidor, por trabajador y centro, con conteos, periodos exigibles y originales pendientes. Sólo metadatos y
    paginado: el archivo se descarga de Storage al abrirlo. Una respuesta de otro contexto o versión se descarta. */
 const COMPROBANTES=['RECIBO_NOMINA','CFDI_NOMINA'];
 let fichaDocs=new Map(),versiones=new Map(),fichaFirma='';
 function documentosFicha(){const f=contexto().firma;if(f!==fichaFirma){fichaFirma=f;fichaDocs=new Map();versiones=new Map();}return fichaDocs;}
 // Primero los metadatos completos confirmados por la ficha: la réplica del padrón ligero puede recortar la fila de DOCSX.
 const documento=id=>documentosFicha().get(id)||DOCSX.find(d=>d.id===id)||null;
 function invalidarDocumentos(ids){documentosFicha();for(const id of new Set([].concat(ids||[]).filter(Boolean)))versiones.set(id,(versiones.get(id)||0)+1);}
 /* Refleja en DOCSX (sin columnas propias de la consulta) sólo recibos y CFDI del centro abierto: DOCSX es la caché del
    centro y alertas/legajos emparejan por su numeración. Con la carga completa sólo agrega o actualiza; en el padrón ligero,
    con el historial completo, sustituye las del trabajador. Lo de otros centros visibles queda sólo en la ficha. */
 function reflejar(w,filas,categorias,completo){
  if(!categorias.includes('ACUSE_IMSS'))filas=filas.filter(f=>f.obra_id===OBRA?.id);
  const ids=new Set(filas.map(f=>f.id)),previas=new Map(DOCSX.filter(d=>ids.has(d.id)).map(d=>[d.id,d]));
  const propia=d=>d.trabajador_id===w.id&&categorias.includes(String(d.categoria||'').trim().toUpperCase());
  const sustituir=completo&&!OBRA_CARGA_COMPLETA;
  DOCSX=DOCSX.filter(d=>!ids.has(d.id)&&!(sustituir&&propia(d))).concat(filas.map(({orden,semana_num,...f})=>({...previas.get(f.id),...f})));
 }
 async function expediente(w,c,opciones={},medicion){
  if(!vigente(c)||!w?.id||w.obra_id!==OBRA?.id)throw Error('El contexto de lectura cambió.');
  const obra=OBRA.id,cursor=opciones.cursor||null,limite=Math.min(200,Math.max(1,Number(opciones.limite)||100));
  const mapa=documentosFicha(),version=versiones.get(w.id)||0;
  const k='expediente:'+obra+':'+w.id+':'+(cursor?cursor.f+'|'+cursor.id:'inicio')+':'+limite+':'+version;
  if(solicitudes.has(k))return solicitudes.get(k);
  const p=(async()=>{
   const t=reloj();
   const r=await c.cliente.rpc('control_expediente_documental',{p_datos:{obra_id:obra,trabajador_id:w.id,limite,...(cursor?{cursor}:{})}});
   medicion?.consulta(r?.data,reloj()-t);
   if(!vigente(c)||OBRA?.id!==obra)throw Error('El contexto de lectura cambió.');
   if(r?.error)throw Error(r.error.message||'No se pudo consultar el expediente documental.');
   const d=r?.data,listas=['documentos','acuses','cierres','semanas_recibo','semanas_xml','pendientes_archivo','revision'];
   if(!d||d.obra_id!==obra||d.trabajador_id!==w.id||!listas.every(x=>Array.isArray(d[x]))||!d.conteos||typeof d.conteos!=='object')
    throw Error('Respuesta incompleta del expediente documental. Reintenta.');
   const docs=d.documentos.filter(x=>x?.id&&x.trabajador_id===w.id&&COMPROBANTES.includes(x.categoria)).map(x=>({...x,anulado:false}));
   const acuses=d.acuses.filter(x=>x?.id&&x.trabajador_id===w.id&&x.categoria==='ACUSE_IMSS').map(x=>({...x,anulado:false}));
   if(docs.length!==d.documentos.length||acuses.length!==d.acuses.length)throw Error('El expediente devolvió documentos de otra ficha. Reintenta o repórtalo.');
   // Una versión más nueva (importación o cambio en vivo) gana: esta respuesta ya no se publica.
   if(version!==(versiones.get(w.id)||0))throw Object.assign(Error('El expediente cambió mientras se consultaba.'),{obsoleta:true});
   // Metadatos para abrir/renombrar/anular; con el historial completo se retiran los que ya no son de esta ficha.
   const vigentes=new Set(docs.concat(acuses).map(x=>x.id));
   for(const [k,x] of mapa)if(x.trabajador_id===w.id&&!vigentes.has(k)&&(x.categoria==='ACUSE_IMSS'?d.acuses_completos!==false:!cursor&&!d.siguiente))mapa.delete(k);
   for(const x of docs.concat(acuses))mapa.set(x.id,x);
   reflejar(w,acuses,['ACUSE_IMSS'],d.acuses_completos!==false);
   reflejar(w,docs,COMPROBANTES,!cursor&&!d.siguiente);
   window.PLATINUM_PADRON?.invalidar('documentos');
   return {...d,documentos:docs,acuses,completo:!d.siguiente};
  })().finally(()=>{if(solicitudes.get(k)===p)solicitudes.delete(k);});
  solicitudes.set(k,p);return p;
 }
 window.PLATINUM_PERSONAL=Object.freeze({contexto,vigente,medir,leer,trabajador,seccion,cuadrillas,olvidarCuadrillas,aplicarFila,expediente,documento,invalidarDocumentos,
  metricas:()=>metricas.map(e=>({...e}))});
})();
