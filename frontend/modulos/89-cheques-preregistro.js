/* Cheques: servicio de operaciones (sólo RPC), creación controlada y consulta de pagos pendientes con prerregistro.
   Contratos 07/12/2026: control_cheques_listar, control_cheque_operar (PERMISOS, CAPTURAR_FOLIOS, EXPEDIR, ENTREGAR,
   CORREGIR_ENTREGA, ELIMINAR), control_cheque_crear (PREPARAR/CONFIRMAR) y control_pagos_sabado (PENDIENTES/PRERREGISTRAR/
   CANCELAR_PRERREGISTRO); 21/12/2026: control_cheque_escaneo (MARCAR escaneado/sin marca). La versión es el texto `version` del servidor (listar/PERMISOS/resumen), no se reconstruye.
   El cliente nunca inserta ni actualiza cheques: el servidor decide importe, obligación, permisos e idempotencia. */
(function(root){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??''),
  periodoBreve=(n,o)=>globalThis.periodoBreve?.(n,o)??'S'+n;
 const ACCIONES=['eliminar','cancelar','reponer','capturar','expedir','entregar','corregir_entrega'];
 const sinAcentos=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'');
 const folio=v=>String(v??'').trim();
 // Resumen del servidor (id, version, estatus, folios, importe…): conserva `version` y la expone también como updated_at.
 const conVersion=x=>x&&{...x,version:x.version??x.updated_at,updated_at:x.version??x.updated_at};
 const conceptoDe=q=>String(q?.concepto||q?.tipo||q?.tipo_pago||'').toUpperCase()==='FINIQUITO'?'FINIQUITO':'NOMINA';
 function normPermisos(r){
  const p=r?.puede||{},m=r?.motivo_bloqueo||r?.motivos||{},puede={},motivo={};
  for(const a of ACCIONES){puede[a]=p[a]===true;motivo[a]=puede[a]?'':String(m[a]||'El servidor no autorizó esta acción.');}
  return {puede,motivo};
 }
 // Fila de control_cheques_listar con los nombres que usan las pantallas existentes (tipo_pago, updated_at).
 function normFila(f){
  if(!f?.id)return null;const concepto=conceptoDe(f),periodo=f.periodo&&typeof f.periodo==='object'?f.periodo:{};
  const ejercicio=Number(f.ejercicio)||Number(String(periodo.hasta||periodo.desde||'').slice(0,4))||null;
  return {...f,...normPermisos(f),concepto,tipo_pago:concepto==='FINIQUITO'?'FINIQUITO':'CHEQUE',updated_at:f.version??f.updated_at,version:f.version??f.updated_at,
   periodo,ejercicio,num_cheque:f.num_cheque??'',consecutivo:f.consecutivo??'',eliminado:f.eliminado===true,
   obligacion:f.obligacion||null,respaldo:f.respaldo||{},reposicion:f.reposicion||{}};
 }
 function crearServicio(dep){
  const claves=new Map(),enCurso=new Map();
  async function rpc(nombre,args){
   const r=await dep.rpc(nombre,args);
   if(r?.error)throw Object.assign(Error(textoError(r.error)||'La base rechazó la operación.'),{sinRespuesta:!!globalThis.sinRespuesta?.(r.error)});
   if(!r||r.data==null||typeof r.data!=='object')throw Error('La base no confirmó la operación. Actualiza antes de reintentar.');
   return r.data;
  }
  // Una misma intención (acción + cheque + versión + datos) conserva su operacion_id hasta que el servidor responde;
  // un doble clic reutiliza la promesa en curso y un reintento tras perder la respuesta repite la misma identidad.
  function unaVez(clave,fn){
   if(enCurso.has(clave))return enCurso.get(clave);
   if(!claves.has(clave))claves.set(clave,dep.uuid());
   // Se perdió la respuesta: se repite una vez con la misma identidad. Si el servidor ya lo había guardado, contesta lo mismo.
   const p=Promise.resolve().then(async()=>{const op=claves.get(clave);
    try{return await fn(op);}catch(e){if(!e?.sinRespuesta)throw e;try{return await fn(op);}catch(x){throw Object.assign(x,{releer:true});}}
   }).then(r=>{claves.delete(clave);return r;}).finally(()=>enCurso.delete(clave));
   enCurso.set(clave,p);return p;
  }
  const cheque=r=>conVersion(r?.cheque||r?.fila||(r?.id?r:null));
  async function listar(datos){
   const d=await rpc('control_cheques_listar',{p_datos:datos});
   if(!Array.isArray(d.filas)||!Number.isFinite(Number(d.total)))throw Error('La lista de cheques llegó incompleta. Reintenta.');
   return {...d,total:Number(d.total),pagina:Number(d.pagina)||0,por_pagina:Number(d.por_pagina)||datos.por_pagina||100,filas:d.filas.map(normFila).filter(Boolean),conteos:d.conteos||{}};
  }
  const operar=(accion,datos)=>rpc('control_cheque_operar',{p_accion:accion,p_datos:datos});
  async function permisos(id){const r=await operar('PERMISOS',{cheque_id:id});return {...normPermisos(r),version:r.version??null,estatus:r.estatus??null};}
  function capturarFolios(q,numero,consecutivo){
   const n=folio(numero),c=folio(consecutivo);
   return unaVez(['CAPTURAR_FOLIOS',q.id,q.version??q.updated_at,n,c].join('|'),async op=>{
    const r=await operar('CAPTURAR_FOLIOS',{cheque_id:q.id,version:q.version??q.updated_at,num_cheque:n,consecutivo:c,operacion_id:op}),out=cheque(r);
    // 15/12/2026: con número y consecutivo un cheque PENDIENTE queda EXPEDIDO en la misma operación (si la expedición no
    // procede, el servidor no guarda nada). Corregir folios de un cheque EXPEDIDO conserva su estatus.
    const expedido=r?.expedido===true,esperado=expedido?'EXPEDIDO':q.estatus;
    if(out?.id!==q.id||folio(out.num_cheque)!==n||folio(out.consecutivo)!==c||out.estatus!==esperado||(expedido&&q.estatus!=='PENDIENTE'))
     throw Error(expedido?'El servidor no confirmó la expedición al capturar los folios. Actualiza la lista.':'El servidor no confirmó los folios. Actualiza la lista.');
    Object.defineProperty(out,'expedido',{value:expedido,enumerable:false});
    if(expedido)Object.defineProperty(out,'aplicacion',{value:{informada:Object.prototype.hasOwnProperty.call(r,'aplicacion_id'),id:r.aplicacion_id||null},enumerable:false});
    return out;
   });
  }
  function expedir(q){
   return unaVez(['EXPEDIR',q.id,q.version??q.updated_at].join('|'),async op=>{
    const r=await operar('EXPEDIR',{cheque_id:q.id,version:q.version??q.updated_at,operacion_id:op}),out=cheque(r);
    if(out?.id!==q.id||out.estatus!=='EXPEDIDO')throw Error('El servidor no confirmó la expedición. Actualiza la lista antes de reintentar.');
    // 09/12/2026 (R-11): expedir no siempre aplica el pago (cheque existente con diferencias de respaldo o sin versión
    // autorizada: el servidor lo deja «vinculación pendiente»). La aplicación que devuelve el servidor viaja aparte de la fila
    // (propiedad no enumerable) para que la interfaz no afirme un pago que no se aplicó.
    Object.defineProperty(out,'aplicacion',{value:{informada:Object.prototype.hasOwnProperty.call(r,'aplicacion_id'),id:r.aplicacion_id||null},enumerable:false});
    return out;
   });
  }
  function entregar(q,{fecha_entrega=null,nota=''}={}){
   const datos={...(fecha_entrega?{fecha_entrega}:{}),...(String(nota||'').trim()?{nota:String(nota).trim()}:{})};
   return unaVez(['ENTREGAR',q.id,q.version??q.updated_at,JSON.stringify(datos)].join('|'),async op=>{
    const out=cheque(await operar('ENTREGAR',{cheque_id:q.id,version:q.version??q.updated_at,operacion_id:op,...datos}));
    if(out?.id!==q.id||out.estatus!=='ENTREGADO')throw Error('El servidor no confirmó la entrega. Actualiza la lista antes de reintentar.');
    return out;
   });
  }
  // Entrega marcada por error: el cheque vuelve a EXPEDIDO con motivo; el servidor conserva pago, folios y bitácora.
  function corregirEntrega(q,motivo){
   const texto=String(motivo||'').trim();
   return unaVez(['CORREGIR_ENTREGA',q.id,q.version??q.updated_at].join('|'),async op=>{
    const out=cheque(await operar('CORREGIR_ENTREGA',{cheque_id:q.id,version:q.version??q.updated_at,motivo:texto,operacion_id:op}));
    if(out?.id!==q.id||out.estatus!=='EXPEDIDO')throw Error('El servidor no confirmó la corrección. Actualiza la lista antes de reintentar.');
    return out;
   });
  }
  function eliminar(q,motivo){
   return unaVez(['ELIMINAR',q.id,q.version??q.updated_at].join('|'),async op=>{
    const r=await operar('ELIMINAR',{cheque_id:q.id,version:q.version??q.updated_at,motivo,operacion_id:op}),out=cheque(r);
    if(out?.id!==q.id||out.eliminado!==true)throw Error('No se confirmó el retiro de la captura.');
    return {cheque:out,obligacion:r.obligacion||null};
   });
  }
  const crear=(accion,datos)=>rpc('control_cheque_crear',{p_accion:accion,p_datos:datos});
  function confirmarCreacion(datos){
   return unaVez(['CREAR',datos.obra_id,datos.semana,datos.trabajador_id,datos.concepto,datos.huella].join('|'),async op=>{
    const r=await crear('CONFIRMAR',{...datos,operacion_id:op}),out=r?.cheque;
    const existente=['CHEQUE_EXISTENTE','EXISTENTE'].includes(r?.estado);
    if(!out?.id||!existente&&(r.estado!=='CREADO'||out.estatus!=='PENDIENTE'))throw Error('El servidor no confirmó el cheque creado. Actualiza antes de reintentar.');
    return {...r,existente,cheque:out};
   });
  }
  const sabado=(accion,datos)=>rpc('control_pagos_sabado',{p_accion:accion,p_datos:datos});
  // Prerregistro: la clave de idempotencia del servidor es clave_idempotencia (se envía también como operacion_id).
  function prerregistrar(datos){return unaVez(['PRERREGISTRAR',datos.obra_id,datos.semana,[...datos.ids].sort().join(',')].join('|'),op=>sabado('PRERREGISTRAR',{...datos,concepto:'NOMINA',clave_idempotencia:op,operacion_id:op}));}
  function cancelarPrerregistro(datos){return unaVez(['CANCELAR_PRERREGISTRO',datos.obra_id,datos.semana,datos.prerregistro_id].join('|'),op=>sabado('CANCELAR_PRERREGISTRO',{obra_id:datos.obra_id,semana:datos.semana,ids:[datos.prerregistro_id],motivo:datos.motivo,clave_idempotencia:op,operacion_id:op}));}
  // 21/12/2026: marca de cheques escaneados (control_cheque_escaneo MARCAR). Lotes de 500; el servidor es idempotente y
  // responde un resultado por cheque. Si un lote falla, el error lleva en `parcial` lo que ya confirmó el servidor.
  // `cheques`: filas {id, num_cheque, consecutivo} tal como las ve el usuario (o ids sólo para quitar la marca). Al marcar
  // se envían esos folios sin recortar (el servidor recorta ambos lados igual): si el cheque cambió desde la consulta,
  // el servidor lo rechaza (FOLIO_CAMBIADO) sin escribir.
  async function marcarEscaneo(cheques,escaneado,nota='',progreso=null){
   if(typeof escaneado!=='boolean')throw Error('Indica si se marca o se quita la marca de escaneado.');
   const porId=new Map();
   for(const x of cheques||[]){const id=String((x&&typeof x==='object'?x.id:x)??'').trim().toLowerCase();if(id&&!porId.has(id))porId.set(id,x&&typeof x==='object'?x:null);}
   const lista=[...porId.keys()];
   if(!lista.length)throw Error('Selecciona al menos un cheque.');
   if(escaneado&&lista.some(id=>!porId.get(id)))throw Error('Para marcar se necesitan los folios de cada cheque. Actualiza la lista.');
   const texto=String(nota??'').trim();if(texto.length>200)throw Error('La nota admite hasta 200 caracteres.');
   const out={escaneado,resultados:[],marcados:0,quitados:0,sin_cambio:0,rechazados:0};
   for(let i=0;i<lista.length;i+=500){
    const lote=lista.slice(i,i+500);
    const esperados=escaneado?Object.fromEntries(lote.map(id=>{const f=porId.get(id);return [id,{num_cheque:String(f.num_cheque??''),consecutivo:String(f.consecutivo??'')}];})):null;
    progreso?.(`${escaneado?'Marcando':'Quitando marca'}: ${Math.min(lista.length,i+lote.length)} de ${lista.length}…`);
    let r;
    try{
     r=await rpc('control_cheque_escaneo',{p_accion:'MARCAR',p_datos:{cheque_ids:lote,escaneado,...(esperados?{esperados}:{}),...(texto?{nota:texto}:{})}});
     const vistos=new Set((Array.isArray(r.resultados)?r.resultados:[]).map(x=>String(x?.id||'').toLowerCase()));
     if(r.escaneado!==escaneado||!Array.isArray(r.resultados)||lote.some(id=>!vistos.has(id.toLowerCase())))throw Error('El servidor no confirmó la marca de escaneo. Actualiza la lista.');
    }catch(e){if(out.resultados.length)e.parcial=out;throw e;}
    out.resultados.push(...r.resultados);
    for(const k of ['marcados','quitados','sin_cambio','rechazados'])out[k]+=Number(r[k])||0;
   }
   return out;
  }
  return Object.freeze({listar,operar,permisos,capturarFolios,expedir,entregar,corregirEntrega,eliminar,crear,confirmarCreacion,sabado,prerregistrar,cancelarPrerregistro,marcarEscaneo});
 }
 let servicio=null;
 const obtener=()=>servicio||(servicio=crearServicio({rpc:(...a)=>sb.rpc(...a),uuid:()=>crypto.randomUUID()}));
 // Motivos frecuentes: sólo se sugieren. El motivo sigue siendo obligatorio, lo elige una persona y se puede escribir otro.
 const MOTIVOS=Object.freeze(['Sin cuenta bancaria registrada','El banco rechazó la transferencia','Cuenta en trámite']);
 const listaMotivos=id=>`<datalist id="${id}">${MOTIVOS.map(m=>`<option value="${esc(m)}"></option>`).join('')}</datalist>`;
 // ---------- Formato compartido ----------
 const curpMascara=c=>{const s=String(c||'').trim().toUpperCase();return s.length>=6?s.slice(0,4)+'••••••'+s.slice(-2):s?'••••':'sin CURP';};
 const etiquetaTrabajador=w=>`#${w?.no_trab??'—'} · ${w?(w.nombre||fullName(w)):'—'} · CURP ${curpMascara(w?.curp)}`;
 const conceptoTexto=c=>conceptoDe({concepto:c})==='FINIQUITO'?'Finiquito':'Nómina';
 const fecha=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'';
 const periodoTexto=p=>p&&(p.desde||p.hasta)?`${fecha(p.desde)} al ${fecha(p.hasta)}`:'Periodo sin documentar';
 const importe=v=>v==null||v===''?'—':'$'+money(v);
 const vivo=(estado,host)=>root.PLATINUM_CHEQUES_PRERREGISTRO&&estado===vista&&host?.isConnected&&OBRA?.id===estado.obra&&USER?.id===estado.usuario;
 // Las respuestas traen un resumen del cheque: se combina con la fila local (nunca se inventa una fila parcial).
 function incorporar(q){
  const i=q?.id?CHEQUES.findIndex(c=>c.id===q.id):-1;
  if(i>=0&&CHEQUES[i].obra_id===OBRA?.id){const fila={...CHEQUES[i],...q,updated_at:q.version??q.updated_at??CHEQUES[i].updated_at};delete fila.version;root.PLATINUM_DATOS?.aplicar({table:'cheques',eventType:'UPDATE',new:fila});const j=CHEQUES.findIndex(c=>c.id===q.id);if(j>=0)CHEQUES[j]=fila;}
  root.PLATINUM_GESTION_CHEQUES?.refrescar();
 }
 let vista=null;
 // ---------- Asistente de creación controlada ----------
 function trabajadoresOpciones(sel){
  return (WORKERS||[]).filter(w=>w.obra_id===OBRA?.id||!w.obra_id).slice().sort((a,b)=>(Number(a.no_trab)||9e9)-(Number(b.no_trab)||9e9))
   .map(w=>`<option value="${esc(w.id)}" ${w.id===sel?'selected':''}>${esc(etiquetaTrabajador(w))}</option>`).join('');
 }
 const crea=()=>typeof puedeCrearCheque==='function'?puedeCrearCheque():puedeEditarTrabajador();
 function crear(opciones={}){
  if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}
  if(!puedeEditarTrabajador()){toast('Tu cuenta es de consulta.','err');return;}
  if(!crea()){toast('Los cheques los crea administración o contabilidad. En «Pendientes y prerregistro» puedes ver a quién le falta.','err');return;}
  const cola=(opciones.candidatos||[]).filter(x=>x?.trabajador_id&&x.obra_id===OBRA.id);
  if(opciones.candidatos&&!cola.length){toast('No hay candidatos de este centro para revisar.','err');return;}
  // `volver`: pantalla desde la que se abrió (Pendientes conserva semana, filtros y página).
  const terminar=()=>{vista=null;closeModal();if(typeof opciones.volver==='function'&&OBRA?.id===estado.obra)opciones.volver();};
  const estado={obra:OBRA.id,usuario:USER?.id,cola,indice:0,preparado:null,ocupado:false,inicial:cola[0]||opciones};vista=estado;
  modal(`<section id="cpr-crear"><div class="m-head"><h2>＋ Nuevo cheque pendiente · ${esc(OBRA.nombre)}</h2><button class="x" type="button" id="cpr-cerrar" aria-label="Cerrar">×</button></div>
   <div class="m-body"><p class="fhint">El servidor toma el importe autorizado y la obligación de pago. Aquí no se captura importe ni folio: el cheque nace PENDIENTE. Al capturar después su número y consecutivo queda EXPEDIDO.</p>
   <p id="cpr-cola" role="status"></p>
   <div class="grid" style="grid-template-columns:2fr 1fr 1fr;gap:10px">
    <label>Buscar trabajador<input id="cpr-buscar" placeholder="Número, nombre o CURP" autocomplete="off"></label>
    <label>Semana<input id="cpr-semana" type="number" min="1" step="1"></label>
    <label>Concepto<select id="cpr-concepto"><option value="NOMINA">Nómina</option><option value="FINIQUITO">Finiquito</option></select></label>
    <label style="grid-column:1/-1">Trabajador (por número y CURP)<select id="cpr-trabajador"><option value="">Elige al trabajador</option>${trabajadoresOpciones('')}</select></label>
   </div>
   <div id="cpr-resumen" style="margin-top:12px" aria-live="polite"></div><p id="cpr-error" role="alert"></p></div>
   <div class="m-foot"><button class="btn" type="button" id="cpr-omitir" hidden>Omitir candidato</button><button class="btn" type="button" id="cpr-volver">Volver</button><button class="btn" type="button" id="cpr-preparar">Revisar obligación</button><button class="btn dark" type="button" id="cpr-confirmar" hidden disabled>Crear cheque pendiente</button></div></section>`,'md');
  const host=$('cpr-crear'),valido=()=>vivo(estado,host);
  const limpiarResumen=()=>{estado.preparado=null;$('cpr-resumen').innerHTML='';$('cpr-confirmar').hidden=true;$('cpr-confirmar').disabled=true;$('cpr-error').textContent='';};
  function cargarCandidato(){
   const x=estado.cola[estado.indice]||estado.inicial||{};
   $('cpr-semana').value=x.semana?String(Number(String(x.semana).replace(/\D/g,''))||''):String(root.PLATINUM_CONCILIADOR?.semanaPago?.()??(typeof semObra==='function'?semObra():isoWeek()));
   $('cpr-concepto').value=conceptoDe(x)==='FINIQUITO'&&(x.concepto||x.tipo_pago)?'FINIQUITO':'NOMINA';
   $('cpr-trabajador').value=x.trabajador_id||'';
   $('cpr-cola').textContent=estado.cola.length?`Candidato ${estado.indice+1} de ${estado.cola.length}${x.nota?' · '+x.nota:''}. Cada creación se revisa y confirma por separado.`:'';
   $('cpr-omitir').hidden=!estado.cola.length;$('cpr-omitir').disabled=!estado.cola.length;limpiarResumen();
   // Con persona y semana ya elegidas (desde su renglón) la obligación se revisa sola: es una consulta, no crea nada.
   if(!estado.cola.length&&x.semana&&$('cpr-trabajador').value)$('cpr-preparar').onclick();
  }
  $('cpr-buscar').oninput=()=>{const q=sinAcentos($('cpr-buscar').value.trim()).toUpperCase(),sel=$('cpr-trabajador'),actual=sel.value;
   sel.innerHTML='<option value="">Elige al trabajador</option>'+trabajadoresOpciones(actual);
   if(q)for(const o of [...sel.querySelectorAll('option[value]')])if(o.value&&!sinAcentos(o.textContent).toUpperCase().includes(q)&&!sinAcentos((WORKERS.find(w=>w.id===o.value)?.curp)||'').toUpperCase().includes(q))o.remove();};
  for(const id of ['cpr-semana','cpr-concepto','cpr-trabajador'])$(id).onchange=limpiarResumen;
  // Mientras sólo se consulta se puede salir; mientras se crea, no.
  $('cpr-cerrar').onclick=$('cpr-volver').onclick=()=>{if(estado.ocupado===true)return;terminar();};
  $('cpr-omitir').onclick=()=>{if(estado.ocupado||!estado.cola.length)return;siguiente();};
  function siguiente(){if(estado.indice+1<estado.cola.length){estado.indice++;cargarCandidato();}else{terminar();toast('Revisión de candidatos terminada.','ok');}}
  $('cpr-preparar').onclick=async()=>{
   if(estado.ocupado||!valido())return;limpiarResumen();
   const datos={obra_id:estado.obra,semana:Number($('cpr-semana').value),trabajador_id:$('cpr-trabajador').value,concepto:$('cpr-concepto').value};
   if(!datos.trabajador_id){$('cpr-error').textContent='Elige al trabajador por su número y CURP.';return;}
   if(!semanaValida(datos.semana)){$('cpr-error').textContent='Escribe el número de semana del centro (por ejemplo, 54).';return;}
   estado.ocupado='CONSULTA';$('cpr-preparar').disabled=true;$('cpr-resumen').textContent='Consultando la obligación, la evidencia y los bloqueos…';
   try{const r=await obtener().crear('PREPARAR',datos);if(!valido())return;
    if(datos.trabajador_id!==$('cpr-trabajador').value||String(datos.semana)!==$('cpr-semana').value||datos.concepto!==$('cpr-concepto').value){limpiarResumen();$('cpr-error').textContent='La selección cambió durante la consulta. Revisa de nuevo.';return;}
    pintarResumen(datos,r);
   }catch(e){if(valido()){$('cpr-resumen').innerHTML='';$('cpr-error').textContent=e.message;}}
   finally{estado.ocupado=false;if(valido())$('cpr-preparar').disabled=false;}
  };
  // Resumen del servidor (control_cheque_crear PREPARAR): trabajador{id,numero,nombre}, centro, contratista, semana, periodo,
  // concepto, importe, fuente{origen}, obligacion, evidencia{pagos_exitosos[],aplicado}, cheque_activo, bloqueos[{codigo,mensaje}], huella.
  function pintarResumen(datos,r){
   const s=r.resumen||r,t=s.trabajador||{},o=s.obligacion||{},bloqueos=Array.isArray(s.bloqueos)?s.bloqueos:Array.isArray(r.bloqueos)?r.bloqueos:[];
   const w=(WORKERS||[]).find(x=>x.id===(t.id||datos.trabajador_id)),ev=s.evidencia||{},pagos=Array.isArray(ev)?ev:Array.isArray(ev.pagos_exitosos)?ev.pagos_exitosos:[];
   const fila=(k,v)=>`<div class="kv"><b>${esc(k)}</b><span>${esc(v??'—')}</span></div>`,fuente=typeof s.fuente==='string'?s.fuente:s.fuente?.origen||'';
   const activo=s.cheque_activo||(r.estado==='EXISTENTE'?r.cheque||s.cheque:null),centro=typeof s.centro==='string'?s.centro:s.centro?.nombre;
   // Semana anterior al primer cierre del centro: no hay cierre ni obligación; el servidor respalda con el recibo timbrado.
   const sinCierre=s.ruta==='SEMANA_SIN_CIERRE';
   const evidencia=pagos.map(p=>[p.tipo||'Pago bancario exitoso',p.folio||p.descripcion,p.fecha,p.importe!=null?importe(p.importe):''].filter(Boolean).join(' · '));
   if(Number(ev.aplicado)>0)evidencia.push('Aplicado a la obligación: '+importe(ev.aplicado));
   $('cpr-resumen').innerHTML=`<h3>Resumen para confirmar</h3>${fila('Trabajador',etiquetaTrabajador({no_trab:t.numero??t.no_trab??w?.no_trab,nombre:t.nombre||(w&&fullName(w)),curp:w?.curp}))}${fila('Centro',centro||OBRA.nombre)}${fila('Contratista',s.contratista||w?.contratista)}
    ${fila('Semana',periodoBreve(s.semana??datos.semana,datos.obra_id)+(s.ejercicio?' · ejercicio '+s.ejercicio:''))}${fila('Periodo',periodoTexto(s.periodo))}${fila('Concepto',conceptoTexto(s.concepto||datos.concepto))}
    ${fila('Importe',s.importe!=null?importe(s.importe)+(fuente?' · fuente: '+fuente:''):'Sin importe autorizado')}${fila('Obligación',o.id?`importe ${importe(o.importe)} · saldo ${importe(o.saldo)}${o.estado_cierre?' · cierre '+textoEstado(o.estado_cierre).toLowerCase():''}${o.estado?' · '+textoEstado(o.estado).toLowerCase():''}`:sinCierre?'Semana anterior al primer cierre del centro: sin cierre ni obligación':'Sin obligación')}
    ${sinCierre?`<p class="fhint" role="note">${esc(s.aviso||'Semana anterior al primer cierre del centro: el importe es el neto del recibo timbrado verificado.')} Revisa que el cheque físico no se haya emitido antes.</p>`:''}
    <div class="kv"><b>Evidencia</b><span>${evidencia.length?evidencia.map(esc).join('<br>'):'Sin pagos bancarios ni aplicaciones registrados'}</span></div>
    ${bloqueos.length?`<div role="alert"><b>No se puede crear:</b><ul>${bloqueos.map(b=>`<li>${esc(typeof b==='string'?b:b.mensaje||b.motivo||b.codigo)}</li>`).join('')}</ul></div>`:''}
    ${activo?.id?`<p role="status"><b>Ya existe un cheque activo para esta obligación</b> (${esc(activo.estatus||'')}${activo.numero||activo.num_cheque?' · núm. '+esc(activo.numero||activo.num_cheque):''}). No se creará otro.</p><button type="button" class="btn" id="cpr-abrir">Abrir cheque existente</button>`:''}
    ${!bloqueos.length&&!activo?.id?`<label style="margin-top:10px">Motivo de la creación<input id="cpr-motivo" list="cpr-motivos" autocomplete="off" maxlength="600" placeholder="Elige uno de la lista o escribe otro"></label>${listaMotivos('cpr-motivos')}<label style="display:flex;gap:8px;margin-top:8px"><input type="checkbox" id="cpr-revisado" style="width:auto">Revisé trabajador, centro, semana, concepto e importe.</label>${estado.cola.length?'':'<label style="display:flex;gap:8px;margin-top:8px"><input type="checkbox" id="cpr-folios" style="width:auto">Al crearlo, abrir la captura de número y consecutivo.</label>'}`:''}`;
   if(activo?.id){$('cpr-abrir').onclick=()=>abrirCreado(activo.id);return;}
   if(bloqueos.length||s.puede_confirmar===false||s.puede_crear===false||!(r.huella||s.huella)){if(s.puede_crear===false&&!bloqueos.length)$('cpr-error').textContent='Sólo administración o contabilidad crean cheques.';return;}
   estado.preparado={datos,huella:r.huella||s.huella};const btn=$('cpr-confirmar');btn.hidden=false;btn.disabled=false;
  }
  // El servidor devuelve un resumen del cheque creado: se recarga el centro para abrir la fila completa, sin fabricarla.
  async function abrirCreado(id){
   if(!valido())return;vista=null;
   if(!CHEQUES.some(c=>c.id===id)&&typeof loadObraData==='function')await loadObraData(estado.obra);
   if(OBRA?.id!==estado.obra)return;root.PLATINUM_GESTION_CHEQUES?.refrescar();openChequeForm(id);
  }
  $('cpr-confirmar').onclick=async()=>{
   const p=estado.preparado,btn=$('cpr-confirmar');if(!p||estado.ocupado||!valido())return;
   const motivo=($('cpr-motivo')?.value||'').trim();
   if(motivo.length<10){$('cpr-error').textContent='Escribe un motivo de al menos 10 caracteres.';return;}
   if(!$('cpr-revisado')?.checked){$('cpr-error').textContent='Confirma que revisaste el resumen.';return;}
   estado.ocupado=true;$('cpr-preparar').disabled=true;$('cpr-error').textContent='Creando el cheque pendiente…';if(typeof markWrite==='function')markWrite();
   try{const r=await ocupado(btn,()=>obtener().confirmarCreacion({...p.datos,huella:p.huella,motivo}));if(!valido())return;
    const folios=!!$('cpr-folios')?.checked;estado.preparado=null;toast(r.existente?'El cheque ya existía; no se creó otro.':'Cheque PENDIENTE creado. Al capturar su número y consecutivo quedará EXPEDIDO.','ok');
    if(typeof loadObraData==='function')await loadObraData(estado.obra);if(!valido())return;root.PLATINUM_GESTION_CHEQUES?.refrescar();
    if(estado.cola.length){siguiente();return;}
    if(folios&&r.cheque?.id){vista=null;openChequeForm(r.cheque.id);return;}
    terminar();
   }catch(e){if(valido())$('cpr-error').textContent=e.sinRespuesta?'Se cortó la conexión y no sabemos si el cheque quedó creado. Vuelve a presionar «Crear cheque pendiente»: no se va a repetir.':e.message;}
   finally{estado.ocupado=false;if(valido()){btn.disabled=!estado.preparado;$('cpr-preparar').disabled=false;}}
  };
  cargarCandidato();
 }
 // ---------- Pendientes de pago y prerregistro ----------
 const BLOQUEOS_PRERREGISTRO={SIN_SERVICIO:'Semana sin servicio o en revisión',TRANSFERENCIA_REGISTRADA:'Ya hay transferencia registrada',PAGO_APLICADO:'Ya hay pago aplicado',CHEQUE_ACTIVO:'Ya tiene cheque',
  VARIOS_CIERRES:'Aparece en varios cierres',IMPORTE_CERO:'Sin importe a pagar',YA_PRERREGISTRADO:'Ya prerregistrado',SIN_IMPORTE_PROVISIONAL:'Sin importe provisional',SIN_CALENDARIO:'Centro sin calendario',ANTES_DEL_JUEVES:'El prerregistro abre el jueves 00:00'};
 function montoCelda(r){
  const prov=r.importe_provisional??r.prerregistro?.importe_provisional??null,conf=r.importe_confirmado??r.prerregistro?.importe_confirmado??null;
  return [`<span data-importe="provisional">${prov!=null?'Provisional '+importe(prov):'Provisional —'}</span>`,`<span data-importe="confirmado"><b>${conf!=null?'Confirmado '+importe(conf):'Confirmado —'}</b></span>`];
 }
 function pendientes(opciones={}){
  if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}
  const centros=typeof obrasEmpresa==='function'?obrasEmpresa():[OBRA];
  const estado={obra:OBRA.id,usuario:USER?.id,centro:OBRA.id,semana:Number(opciones.semana)||(root.PLATINUM_CONCILIADOR?.semanaPago?.()??(typeof semObra==='function'?semObra():isoWeek())),trabajador:'',q:'',pagina:0,datos:null,seleccion:new Set(),cancelando:null,ocupado:false,turno:0};vista=estado;
  modal(`<section id="cpr-pendientes"><div class="m-head"><h2>Pagos de nómina pendientes y prerregistro</h2><button class="x" type="button" id="cpp-cerrar" aria-label="Cerrar">×</button></div>
   <div class="m-body"><p class="fhint">Muestra quién tiene obligación de nómina sin pago bancario exitoso, aunque el resto ya esté respaldado. El prerregistro abre desde el jueves; su importe es provisional hasta confirmar NOI o recibo. Prerregistrar no crea cheques.</p>
   <div class="gq-filtros" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end;margin:8px 0"><label>Centro<select id="cpp-centro">${centros.map(o=>`<option value="${esc(o.id)}" ${o.id===estado.centro?'selected':''}>${esc(o.nombre)}</option>`).join('')}</select></label>
   <label>Semana<input id="cpp-semana" type="number" min="1" value="${estado.semana}"></label>
   <label>Trabajador<select id="cpp-trabajador"><option value="">Todos</option>${trabajadoresOpciones('')}</select></label>
   <label class="gq-buscar">Buscar<input id="cpp-q" type="search" placeholder="Número o nombre"></label><button type="button" class="btn" id="cpp-consultar">Consultar</button></div>
   <div id="cpp-aviso" role="status"></div><div id="cpp-cancela" hidden></div>${crea()?'<label>Motivo del prerregistro<input id="cpp-motivo" list="cpp-motivos" autocomplete="off" maxlength="600" placeholder="Elige uno de la lista o escribe otro"></label>'+listaMotivos('cpp-motivos'):'<p class="fhint">Tu usuario consulta esta lista. Administración o contabilidad prerregistran y crean los cheques.</p>'}<p id="cpp-error" role="alert" style="color:var(--red)"></p><div id="cpp-lista" class="gq-revision-tabla"></div><div class="lista-pagina" id="cpp-pagina" hidden></div>
   </div>
   <div class="m-foot"><button type="button" class="btn" id="cpp-volver">Cerrar</button>${crea()?'<button type="button" class="btn" id="cpp-sabado" title="Crea en grupo los cheques de quienes ya están conciliados, desde el sábado 12:00">Crear varios · revisión del sábado</button>':''}<button type="button" class="btn dark" id="cpp-prerregistrar" disabled ${crea()?'':'hidden'}>Prerregistrar seleccionados</button></div></section>`,'xl');
  const host=$('cpr-pendientes'),valido=()=>vivo(estado,host);
  $('cpp-cerrar').onclick=$('cpp-volver').onclick=()=>{if(estado.ocupado)return;vista=null;closeModal();};
  if(opciones.trabajador)$('cpp-trabajador').value=opciones.trabajador;if(opciones.q)$('cpp-q').value=opciones.q;
  // Cancelar un prerregistro lleva su propio motivo y confirmación: el de prerregistrar no sirve para lo contrario.
  function pedirCancelacion(id){
   const c=$('cpp-cancela'),r=id&&estado.datos?.filas.find(x=>x.prerregistro?.id===id);estado.cancelando=r?id:null;c.hidden=!r;if(!r){c.innerHTML='';return;}
   c.innerHTML=`<div style="border:1px solid var(--amber);background:var(--amber-bg);border-radius:8px;padding:10px;margin:8px 0"><b>Cancelar el prerregistro de #${esc(r.numero??r.no_trab??'—')} ${esc(r.nombre)}</b> · ${periodoBreve(estado.semana,estado.centro)}. La nómina sigue pendiente de pago.
    <label style="display:block;margin-top:8px">Motivo de la cancelación<input id="cpp-cancela-motivo" maxlength="600" placeholder="Ejemplo: ya registró su cuenta bancaria"></label>
    <div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn" data-cpp-cancelar-no="1">No cancelar</button><button type="button" class="btn dark" data-cpp-cancelar-si="${esc(id)}">Cancelar prerregistro</button></div></div>`;
   $('cpp-cancela-motivo').focus();c.scrollIntoView?.({block:'nearest'});
  }
  $('cpp-centro').onchange=()=>{estado.centro=$('cpp-centro').value;$('cpp-trabajador').disabled=estado.centro!==estado.obra;consultar(0);};
  // Otra semana retira de inmediato la lista y lo elegido: nada se registra en una semana distinta de la que se ve.
  $('cpp-semana').onchange=()=>{++estado.turno;estado.datos=null;estado.seleccion.clear();pedirCancelacion(null);$('cpp-lista').innerHTML='';$('cpp-aviso').textContent='';$('cpp-pagina').hidden=true;actualizarBoton();consultar(0);};
  $('cpp-consultar').onclick=()=>consultar(0);$('cpp-q').onkeydown=e=>{if(e.key==='Enter')consultar(0);};
  async function consultar(pagina){
   if(!valido())return;const semana=Number($('cpp-semana').value);if(!semanaValida(semana)){$('cpp-error').textContent='Escribe el número de semana del centro (por ejemplo, 54).';return;}
   Object.assign(estado,{semana,trabajador:estado.centro===estado.obra?$('cpp-trabajador').value:'',q:sinAcentos($('cpp-q').value.trim()),pagina});estado.seleccion.clear();pedirCancelacion(null);
   const t=++estado.turno;$('cpp-aviso').textContent='Consultando obligaciones, pagos bancarios y prerregistros…';$('cpp-error').textContent='';
   try{const d=await obtener().sabado('PENDIENTES',{obra_id:estado.centro,semana,pagina,...(estado.trabajador?{trabajador_id:estado.trabajador}:{}),...(estado.q?{q:estado.q}:{})});
    if(!valido()||t!==estado.turno)return;if(!Array.isArray(d.filas))throw Error('La consulta de pendientes llegó incompleta.');estado.datos=d;pintar();
   }catch(e){if(valido()&&t===estado.turno){estado.datos=null;$('cpp-lista').innerHTML='';$('cpp-pagina').hidden=true;$('cpp-aviso').textContent='';$('cpp-error').textContent=e.message;}}
  }
  function pintar(){
   const d=estado.datos,habil=(d.prerregistro_abierto??d.prerregistro?.habilitado)===true,desde=d.prerregistro_desde??d.prerregistro?.desde,mismo=estado.centro===estado.obra,escribe=crea();
   // Sin nómina en ningún cierre la lista vacía no dice que todos cobraron: dice que aquí no hay con qué saberlo.
   const sinCierre=Number(d.conteos?.nomina??-1)===0;
   $('cpp-aviso').textContent=sinCierre?`${periodoBreve(estado.semana,estado.centro)} no tiene nómina en un cierre de este centro: aquí no se puede saber quién falta de cobrar.`:`${d.total??d.filas.length} trabajador(es) con nómina sin pago bancario exitoso en ${periodoBreve(estado.semana,estado.centro)}. `+(habil?'Prerregistro disponible.':'Prerregistro disponible desde '+(desde?new Date(desde).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'el jueves 00:00 (Ciudad de México)')+'.');
   $('cpp-lista').innerHTML=sinCierre?`<p style="margin:10px 0">No significa que todos hayan cobrado. ${mismo&&typeof conciliarSemana==='function'?`<button type="button" class="btn" id="cpp-revisar-semana">Revisar quién quedó sin pago en ${periodoBreve(estado.semana,estado.centro)}</button>`:'Abre ese centro y usa «Revisar semana».'}</p>`:`<table aria-label="Pendientes de pago"><thead><tr><th>Elegir</th><th>Trabajador</th><th>Concepto</th><th>Importe</th><th>Pago bancario</th><th>Cheque o prerregistro</th><th>Acciones</th></tr></thead><tbody>${d.filas.map(r=>{
    const [prov,conf]=montoCelda(r),pr=r.prerregistro&&r.prerregistro.estado!=='CANCELADO'?r.prerregistro:null,chq=r.cheque||(Array.isArray(r.cheques)?r.cheques.find(c=>c&&c.estatus!=='CANCELADO'&&!c.eliminado):null);
    const motivo=r.motivo_prerregistro?BLOQUEOS_PRERREGISTRO[r.motivo_prerregistro]||r.motivo_prerregistro:'',seleccionable=escribe&&habil&&mismo&&!pr&&!chq&&r.puede_prerregistrar!==false;
    return `<tr data-trabajador="${esc(r.trabajador_id)}"><td><input type="checkbox" style="width:auto" data-cpp-sel="${esc(r.trabajador_id)}" ${seleccionable?'':'disabled'} aria-label="Prerregistrar #${esc(r.numero??r.no_trab)}" title="${esc(seleccionable?'Seleccionar para prerregistro':motivo||(!habil?'El prerregistro abre el jueves':pr?'Ya prerregistrado':chq?'Ya tiene cheque':'Sólo consulta'))}"></td>
     <td><b>#${esc(r.numero??r.no_trab??'—')} ${esc(r.nombre)}</b><small style="display:block">${esc(r.contratista||'Sin contratista')}</small></td><td>${esc(conceptoTexto(r.concepto))}</td><td>${conf}<br><small>${prov}</small></td>
     <td>${r.sin_pago_bancario===false||Number(r.pagos_registrados)>0?`${esc(r.pagos_registrados??'')} pago(s) registrado(s)${r.total_bancario!=null?' · '+importe(r.total_bancario):''}`:'Sin pago bancario exitoso'}</td>
     <td>${chq?`Cheque ${esc(chq.estatus||'')}${chq.num_cheque||chq.numero?' · '+esc(chq.num_cheque||chq.numero):''}`:pr?`Prerregistro ${esc(textoEstado(pr.estado||''))}${pr.importe_confirmado!=null?' · importe confirmado':' · importe provisional'}`:'—'}${motivo&&!seleccionable?`<small style="display:block">${esc(motivo)}</small>`:''}</td>
     <td>${escribe&&mismo&&pr&&pr.id&&pr.estado==='PENDIENTE'?`<button type="button" class="btn" data-cpp-cancelar="${esc(pr.id)}">Cancelar prerregistro</button>`:''}${escribe&&mismo&&!chq?`<button type="button" class="btn" data-cpp-crear="${esc(r.trabajador_id)}">Crear cheque…</button>`:''}</td></tr>`;}).join('')||'<tr><td colspan="7">Nadie con nómina pendiente de pago bancario para este filtro.</td></tr>'}</tbody></table>`;
   const pag=$('cpp-pagina'),por=Number(d.por_pagina)||d.filas.length||1,total=Number(d.total)||d.filas.length,n=Math.max(1,Math.ceil(total/por));pag.hidden=n<=1;
   pag.innerHTML=n>1?`<button type="button" class="btn" data-cpp-pag="-1" ${estado.pagina===0?'disabled':''}>Anterior</button><span>Página ${estado.pagina+1} de ${n}</span><button type="button" class="btn" data-cpp-pag="1" ${estado.pagina+1>=n?'disabled':''}>Siguiente</button>`:'';
   actualizarBoton();
  }
  function actualizarBoton(){$('cpp-prerregistrar').disabled=estado.ocupado||!estado.seleccion.size;$('cpp-prerregistrar').textContent=`Prerregistrar seleccionados (${estado.seleccion.size})`;}
  host.addEventListener('change',e=>{const id=e.target?.dataset?.cppSel;if(!id)return;if(e.target.checked)estado.seleccion.add(id);else estado.seleccion.delete(id);actualizarBoton();});
  host.addEventListener('click',async e=>{
   const b=e.target.closest?.('button');if(!b||!valido()||b.disabled)return;
   if(b.dataset.cppPag){if(!estado.ocupado)consultar(Math.max(0,estado.pagina+Number(b.dataset.cppPag)));return;}
   if(b.dataset.cppCrear){if(estado.ocupado)return;const r=estado.datos.filas.find(x=>x.trabajador_id===b.dataset.cppCrear);vista=null;
    const regreso={semana:estado.semana,trabajador:estado.trabajador,q:estado.q,pagina:estado.pagina};
    crear({obra_id:estado.obra,semana:estado.semana,trabajador_id:r.trabajador_id,concepto:r.concepto||'NOMINA',volver:()=>pendientes(regreso)});return;}
   if(b.id==='cpp-revisar-semana'){const semana=estado.semana;vista=null;closeModal();return typeof conCentroCompleto==='function'?conCentroCompleto(()=>conciliarSemana(semana)):conciliarSemana(semana);}
   if(b.id==='cpp-sabado'){if(estado.ocupado)return;const semana=estado.semana;vista=null;closeModal();return root.PLATINUM_PAGOS_SABADO.abrir(semana);}
   if(b.dataset.cppCancelarNo){pedirCancelacion(null);return;}
   if(b.dataset.cppCancelar){if(!estado.ocupado){$('cpp-error').textContent='';pedirCancelacion(b.dataset.cppCancelar);}return;}
   if(b.dataset.cppCancelarSi){
    if(estado.ocupado)return;const motivo=$('cpp-cancela-motivo').value.trim();if(motivo.length<10){$('cpp-error').textContent='Escribe el motivo (10 caracteres o más) para cancelar el prerregistro.';return;}
    estado.ocupado=true;
    try{const r=await ocupado(b,()=>obtener().cancelarPrerregistro({obra_id:estado.centro,semana:estado.semana,prerregistro_id:b.dataset.cppCancelarSi,motivo})),no=r?.rechazados?.[0];
     if(valido()){toast(no?'No se canceló: '+({NO_ENCONTRADO:'el prerregistro ya no está en este periodo.',CHEQUE_CREADO:'ya se creó su cheque.',CUBIERTO_TRANSFERENCIA:'ya quedó cubierto con una transferencia.'}[no.motivo]||textoEstado(no.motivo)+'.'):'Prerregistro cancelado; la obligación sigue pendiente.',no?'err':'ok');estado.ocupado=false;await consultar(estado.pagina);}}
    catch(err){if(valido())$('cpp-error').textContent=err.sinRespuesta?avisoDudoso('la cancelación'):err.message;}finally{estado.ocupado=false;}
    return;
   }
   if(b.id==='cpp-prerregistrar'){
    if(estado.ocupado||!estado.seleccion.size)return;const motivo=$('cpp-motivo').value.trim();
    if(motivo.length<10){$('cpp-error').textContent='Escribe el motivo (10 caracteres o más).';return;}
    const ids=[...estado.seleccion];if(!confirm(`¿Prerregistrar ${ids.length} pago(s) de ${periodoBreve(estado.semana,estado.centro)}? El importe queda provisional y no se crea ningún cheque.`))return;
    estado.ocupado=true;if(typeof markWrite==='function')markWrite();
    try{const r=await ocupado(b,()=>obtener().prerregistrar({obra_id:estado.centro,semana:estado.semana,ids,huella:estado.datos.huella??null,motivo}));
     const creados=Array.isArray(r.creados)?r.creados.length:Number(r.prerregistrados)||0,ya=Array.isArray(r.existentes)?r.existentes.length:0,rech=Array.isArray(r.rechazados)?r.rechazados:[];
     if(valido()){toast(`${creados} prerregistro(s) con importe provisional${ya?` · ${ya} ya existían`:''}${rech.length?` · ${rech.length} rechazado(s)`:''}. No se creó ningún cheque.`,rech.length?'err':'ok');
      estado.ocupado=false;await consultar(estado.pagina);if(rech.length&&valido())$('cpp-error').textContent='Rechazados: '+rech.map(x=>`#${x.numero??'—'} ${BLOQUEOS_PRERREGISTRO[x.motivo]||x.motivo}`).join('; ');}}
    catch(err){if(valido())$('cpp-error').textContent=err.sinRespuesta?avisoDudoso('el prerregistro'):err.message;}finally{estado.ocupado=false;if(valido())actualizarBoton();}
   }
  });
  consultar(Number(opciones.pagina)||0);
 }
 root.PLATINUM_CHEQUES_PRERREGISTRO=Object.freeze({crearServicio,servicio:obtener,normFila,normPermisos,sinAcentos,curpMascara,etiquetaTrabajador,periodoTexto,conceptoTexto,crear,pendientes,MOTIVOS});
})(window);
