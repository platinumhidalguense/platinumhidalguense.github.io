/* Cheques: servicio de operaciones (sólo RPC), creación controlada y consulta de pagos pendientes con prerregistro.
   Contratos 07/12/2026: control_cheques_listar, control_cheque_operar, control_cheque_crear (PREPARAR/CONFIRMAR) y
   control_pagos_sabado (PENDIENTES/PRERREGISTRAR/CANCELAR_PRERREGISTRO). La versión de un cheque es su updated_at.
   El cliente nunca inserta ni actualiza cheques: el servidor decide importe, obligación, permisos e idempotencia. */
(function(root){
 'use strict';
 const ACCIONES=['eliminar','cancelar','reponer','capturar','expedir'];
 const sinAcentos=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'');
 const folio=v=>String(v??'').trim();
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
   if(r?.error)throw Error(r.error.message||'La base rechazó la operación.');
   if(!r||r.data==null||typeof r.data!=='object')throw Error('La base no confirmó la operación. Actualiza antes de reintentar.');
   return r.data;
  }
  // Una misma intención (acción + cheque + versión + datos) conserva su operacion_id hasta que el servidor responde;
  // un doble clic reutiliza la promesa en curso y un reintento tras perder la respuesta repite la misma identidad.
  function unaVez(clave,fn){
   if(enCurso.has(clave))return enCurso.get(clave);
   if(!claves.has(clave))claves.set(clave,dep.uuid());
   const p=Promise.resolve().then(()=>fn(claves.get(clave))).then(r=>{claves.delete(clave);return r;}).finally(()=>enCurso.delete(clave));
   enCurso.set(clave,p);return p;
  }
  const cheque=r=>r?.cheque||r?.fila||(r?.id?r:null);
  async function listar(datos){
   const d=await rpc('control_cheques_listar',{p_datos:datos});
   if(!Array.isArray(d.filas)||!Number.isFinite(Number(d.total)))throw Error('La lista de cheques llegó incompleta. Reintenta.');
   return {...d,total:Number(d.total),pagina:Number(d.pagina)||0,por_pagina:Number(d.por_pagina)||datos.por_pagina||100,filas:d.filas.map(normFila).filter(Boolean),conteos:d.conteos||{}};
  }
  const operar=(accion,datos)=>rpc('control_cheque_operar',{p_accion:accion,p_datos:datos});
  async function permisos(id){const r=await operar('PERMISOS',{cheque_id:id});return {...normPermisos(r),version:r.version??null};}
  function capturarFolios(q,numero,consecutivo){
   const n=folio(numero),c=folio(consecutivo);
   return unaVez(['CAPTURAR_FOLIOS',q.id,q.version??q.updated_at,n,c].join('|'),async op=>{
    const out=cheque(await operar('CAPTURAR_FOLIOS',{cheque_id:q.id,version:q.version??q.updated_at,num_cheque:n,consecutivo:c,operacion_id:op}));
    if(out?.id!==q.id||folio(out.num_cheque)!==n||folio(out.consecutivo)!==c||out.estatus!==q.estatus)throw Error('El servidor no confirmó los folios sin cambiar el estatus. Actualiza la lista.');
    return out;
   });
  }
  function expedir(q){
   return unaVez(['EXPEDIR',q.id,q.version??q.updated_at].join('|'),async op=>{
    const out=cheque(await operar('EXPEDIR',{cheque_id:q.id,version:q.version??q.updated_at,operacion_id:op}));
    if(out?.id!==q.id||out.estatus!=='EXPEDIDO')throw Error('El servidor no confirmó la expedición. Actualiza la lista antes de reintentar.');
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
    const r=await crear('CONFIRMAR',{...datos,operacion_id:op}),out=cheque(r);
    if(!out?.id||out.trabajador_id!==datos.trabajador_id||out.obra_id!==datos.obra_id||out.estatus!=='PENDIENTE'&&r.estado!=='EXISTENTE')throw Error('El servidor no confirmó el cheque creado. Actualiza antes de reintentar.');
    return {...r,cheque:out};
   });
  }
  const sabado=(accion,datos)=>rpc('control_pagos_sabado',{p_accion:accion,p_datos:datos});
  function prerregistrar(datos){return unaVez(['PRERREGISTRAR',datos.obra_id,datos.semana,datos.huella,[...datos.ids].sort().join(',')].join('|'),op=>sabado('PRERREGISTRAR',{...datos,operacion_id:op}));}
  function cancelarPrerregistro(datos){return unaVez(['CANCELAR_PRERREGISTRO',datos.prerregistro_id].join('|'),op=>sabado('CANCELAR_PRERREGISTRO',{...datos,operacion_id:op}));}
  return Object.freeze({listar,operar,permisos,capturarFolios,expedir,eliminar,crear,confirmarCreacion,sabado,prerregistrar,cancelarPrerregistro});
 }
 let servicio=null;
 const obtener=()=>servicio||(servicio=crearServicio({rpc:(...a)=>sb.rpc(...a),uuid:()=>crypto.randomUUID()}));
 // ---------- Formato compartido ----------
 const curpMascara=c=>{const s=String(c||'').trim().toUpperCase();return s.length>=6?s.slice(0,4)+'••••••'+s.slice(-2):s?'••••':'sin CURP';};
 const etiquetaTrabajador=w=>`#${w?.no_trab??'—'} · ${w?(w.nombre||fullName(w)):'—'} · CURP ${curpMascara(w?.curp)}`;
 const conceptoTexto=c=>conceptoDe({concepto:c})==='FINIQUITO'?'Finiquito':'Nómina';
 const fecha=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'';
 const periodoTexto=p=>p&&(p.desde||p.hasta)?`${fecha(p.desde)} al ${fecha(p.hasta)}`:'Periodo sin documentar';
 const importe=v=>v==null||v===''?'—':'$'+money(v);
 const vivo=(estado,host)=>root.PLATINUM_CHEQUES_PRERREGISTRO&&estado===vista&&host?.isConnected&&OBRA?.id===estado.obra&&USER?.id===estado.usuario;
 function incorporar(q){
  if(!q?.id||q.obra_id!==OBRA?.id)return;
  const i=CHEQUES.findIndex(c=>c.id===q.id);root.PLATINUM_DATOS?.aplicar({table:'cheques',eventType:i>=0?'UPDATE':'INSERT',new:q});
  const j=CHEQUES.findIndex(c=>c.id===q.id);if(j>=0)CHEQUES[j]=q;else CHEQUES.push(q);
  root.PLATINUM_GESTION_CHEQUES?.refrescar();
 }
 let vista=null;
 // ---------- Asistente de creación controlada ----------
 function trabajadoresOpciones(sel){
  return (WORKERS||[]).filter(w=>w.obra_id===OBRA?.id||!w.obra_id).slice().sort((a,b)=>(Number(a.no_trab)||9e9)-(Number(b.no_trab)||9e9))
   .map(w=>`<option value="${esc(w.id)}" ${w.id===sel?'selected':''}>${esc(etiquetaTrabajador(w))}</option>`).join('');
 }
 function crear(opciones={}){
  if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}
  if(!puedeEditarTrabajador()){toast('Tu cuenta es de consulta.','err');return;}
  const cola=(opciones.candidatos||[]).filter(x=>x?.trabajador_id&&x.obra_id===OBRA.id);
  if(opciones.candidatos&&!cola.length){toast('No hay candidatos de este centro para revisar.','err');return;}
  const estado={obra:OBRA.id,usuario:USER?.id,cola,indice:0,preparado:null,ocupado:false,inicial:cola[0]||opciones};vista=estado;
  modal(`<section id="cpr-crear"><div class="m-head"><h2>＋ Nuevo cheque pendiente · ${esc(OBRA.nombre)}</h2><button class="x" type="button" id="cpr-cerrar" aria-label="Cerrar">×</button></div>
   <div class="m-body"><p class="fhint">El servidor toma el importe autorizado y la obligación de pago. Aquí no se captura importe ni folio: el cheque nace PENDIENTE y los folios se capturan después, sin expedirlo.</p>
   <p id="cpr-cola" role="status"></p>
   <div class="grid" style="grid-template-columns:2fr 1fr 1fr;gap:10px">
    <label>Buscar trabajador<input id="cpr-buscar" placeholder="Número, nombre o CURP" autocomplete="off"></label>
    <label>Semana<input id="cpr-semana" type="number" min="1" max="53" step="1"></label>
    <label>Concepto<select id="cpr-concepto"><option value="NOMINA">Nómina</option><option value="FINIQUITO">Finiquito</option></select></label>
    <label style="grid-column:1/-1">Trabajador (por número y CURP)<select id="cpr-trabajador"><option value="">Elige al trabajador</option>${trabajadoresOpciones('')}</select></label>
   </div>
   <div id="cpr-resumen" style="margin-top:12px" aria-live="polite"></div><p id="cpr-error" role="alert"></p></div>
   <div class="m-foot"><button class="btn" type="button" id="cpr-omitir" hidden>Omitir candidato</button><button class="btn" type="button" id="cpr-volver">Volver</button><button class="btn" type="button" id="cpr-preparar">Revisar obligación</button><button class="btn dark" type="button" id="cpr-confirmar" hidden disabled>Crear cheque pendiente</button></div></section>`,'md');
  const host=$('cpr-crear'),valido=()=>vivo(estado,host);
  const limpiarResumen=()=>{estado.preparado=null;$('cpr-resumen').innerHTML='';$('cpr-confirmar').hidden=true;$('cpr-confirmar').disabled=true;$('cpr-error').textContent='';};
  function cargarCandidato(){
   const x=estado.cola[estado.indice]||estado.inicial||{};
   $('cpr-semana').value=x.semana?String(Number(String(x.semana).replace(/\D/g,''))||''):String(typeof semObra==='function'?semObra():isoWeek());
   $('cpr-concepto').value=conceptoDe(x)==='FINIQUITO'&&(x.concepto||x.tipo_pago)?'FINIQUITO':'NOMINA';
   $('cpr-trabajador').value=x.trabajador_id||'';
   $('cpr-cola').textContent=estado.cola.length?`Candidato ${estado.indice+1} de ${estado.cola.length}${x.nota?' · '+x.nota:''}. Cada creación se revisa y confirma por separado.`:'';
   $('cpr-omitir').hidden=!estado.cola.length;limpiarResumen();
  }
  $('cpr-buscar').oninput=()=>{const q=sinAcentos($('cpr-buscar').value.trim()).toUpperCase(),sel=$('cpr-trabajador'),actual=sel.value;
   sel.innerHTML='<option value="">Elige al trabajador</option>'+trabajadoresOpciones(actual);
   if(q)for(const o of [...sel.querySelectorAll('option[value]')])if(o.value&&!sinAcentos(o.textContent).toUpperCase().includes(q)&&!sinAcentos((WORKERS.find(w=>w.id===o.value)?.curp)||'').toUpperCase().includes(q))o.remove();};
  for(const id of ['cpr-semana','cpr-concepto','cpr-trabajador'])$(id).onchange=limpiarResumen;
  $('cpr-cerrar').onclick=$('cpr-volver').onclick=()=>{if(estado.ocupado)return;vista=null;closeModal();};
  $('cpr-omitir').onclick=()=>{if(estado.ocupado)return;siguiente();};
  function siguiente(){if(estado.indice+1<estado.cola.length){estado.indice++;cargarCandidato();}else{vista=null;closeModal();toast('Revisión de candidatos terminada.','ok');}}
  $('cpr-preparar').onclick=async()=>{
   if(estado.ocupado||!valido())return;limpiarResumen();
   const datos={obra_id:estado.obra,semana:Number($('cpr-semana').value),trabajador_id:$('cpr-trabajador').value,concepto:$('cpr-concepto').value};
   if(!datos.trabajador_id){$('cpr-error').textContent='Elige al trabajador por su número y CURP.';return;}
   if(!Number.isInteger(datos.semana)||datos.semana<1||datos.semana>53){$('cpr-error').textContent='Escribe una semana entre 1 y 53.';return;}
   estado.ocupado=true;$('cpr-preparar').disabled=true;$('cpr-resumen').textContent='Consultando la obligación, la evidencia y los bloqueos…';
   try{const r=await obtener().crear('PREPARAR',datos);if(!valido())return;
    if(datos.trabajador_id!==$('cpr-trabajador').value||String(datos.semana)!==$('cpr-semana').value||datos.concepto!==$('cpr-concepto').value){limpiarResumen();$('cpr-error').textContent='La selección cambió durante la consulta. Revisa de nuevo.';return;}
    pintarResumen(datos,r);
   }catch(e){if(valido()){$('cpr-resumen').innerHTML='';$('cpr-error').textContent=e.message;}}
   finally{estado.ocupado=false;if(valido())$('cpr-preparar').disabled=false;}
  };
  function pintarResumen(datos,r){
   const s=r.resumen||r,t=s.trabajador||{},o=s.obligacion||{},bloqueos=Array.isArray(r.bloqueos)?r.bloqueos:Array.isArray(s.bloqueos)?s.bloqueos:[];
   const evidencia=Array.isArray(s.evidencia)?s.evidencia:s.evidencia?[s.evidencia]:[];
   const fila=(k,v)=>`<div class="kv"><b>${esc(k)}</b><span>${esc(v??'—')}</span></div>`;
   const existente=r.estado==='EXISTENTE'&&(r.cheque||s.cheque)?.id;
   $('cpr-resumen').innerHTML=`<h3>Resumen para confirmar</h3>${fila('Trabajador',etiquetaTrabajador({no_trab:t.no_trab,nombre:t.nombre,curp:t.curp||t.curp_mascara}))}${fila('Centro',s.centro?.nombre||s.centro||OBRA.nombre)}${fila('Contratista',s.contratista)}
    ${fila('Semana','S'+(s.semana??datos.semana)+(s.ejercicio?' · ejercicio '+s.ejercicio:''))}${fila('Periodo',periodoTexto(s.periodo))}${fila('Concepto',conceptoTexto(s.concepto||datos.concepto))}
    ${fila('Importe',importe(s.importe)+(s.fuente?' · fuente: '+s.fuente:''))}${fila('Obligación',o.id?`${o.tipo?conceptoTexto(o.tipo)+' · ':''}${o.estado||'sin estado'} · importe ${importe(o.importe)} · saldo ${importe(o.saldo)}`:'Sin obligación')}
    <div class="kv"><b>Evidencia</b><span>${evidencia.length?evidencia.map(e=>esc(typeof e==='string'?e:[e.tipo,e.descripcion||e.referencia,e.importe!=null?importe(e.importe):''].filter(Boolean).join(' · '))).join('<br>'):'Sin evidencia registrada'}</span></div>
    ${bloqueos.length?`<div role="alert"><b>No se puede crear:</b><ul>${bloqueos.map(b=>`<li>${esc(typeof b==='string'?b:b.motivo||b.codigo)}</li>`).join('')}</ul></div>`:''}
    ${existente?`<p role="status"><b>Ya existe un cheque activo para esta obligación.</b> No se creará otro.</p><button type="button" class="btn" id="cpr-abrir">Abrir cheque existente</button>`:''}
    ${!bloqueos.length&&!existente?`<label style="margin-top:10px">Motivo de la creación<input id="cpr-motivo" maxlength="600" placeholder="Ejemplo: finiquito sin transferencia; se paga con cheque"></label><label style="display:flex;gap:8px;margin-top:8px"><input type="checkbox" id="cpr-revisado" style="width:auto">Revisé trabajador, centro, semana, concepto e importe.</label>`:''}`;
   if(existente){$('cpr-abrir').onclick=()=>{if(!valido())return;vista=null;const q=r.cheque||s.cheque;incorporar(q);openChequeForm(q.id);};return;}
   if(bloqueos.length||!r.huella&&!s.huella)return;
   estado.preparado={datos,huella:r.huella||s.huella};const btn=$('cpr-confirmar');btn.hidden=false;btn.disabled=false;
  }
  $('cpr-confirmar').onclick=async()=>{
   const p=estado.preparado,btn=$('cpr-confirmar');if(!p||estado.ocupado||!valido())return;
   const motivo=($('cpr-motivo')?.value||'').trim();
   if(motivo.length<10){$('cpr-error').textContent='Escribe un motivo de al menos 10 caracteres.';return;}
   if(!$('cpr-revisado')?.checked){$('cpr-error').textContent='Confirma que revisaste el resumen.';return;}
   estado.ocupado=true;btn.disabled=true;$('cpr-preparar').disabled=true;$('cpr-error').textContent='Creando el cheque pendiente…';if(typeof markWrite==='function')markWrite();
   try{const r=await obtener().confirmarCreacion({...p.datos,huella:p.huella,motivo});if(!valido())return;
    incorporar(r.cheque);toast(r.estado==='EXISTENTE'?'El cheque ya existía; no se creó otro.':'Cheque PENDIENTE creado. Captura sus folios y expídelo por separado.','ok');
    if(estado.cola.length){siguiente();return;}
    vista=null;closeModal();
   }catch(e){if(valido())$('cpr-error').textContent=e.message;}
   finally{estado.ocupado=false;if(valido()){btn.disabled=!estado.preparado;$('cpr-preparar').disabled=false;}}
  };
  cargarCandidato();
 }
 // ---------- Pendientes de pago y prerregistro ----------
 const ESTADOS_PAGO={SIN_PAGO:'Sin pago bancario exitoso',CON_PAGO:'Pago bancario exitoso',PARCIAL:'Pago parcial'};
 function montoCelda(r){
  const prov=r.importe_provisional??(r.importe_tipo==='PROVISIONAL'?r.importe:null),conf=r.importe_confirmado??(r.importe_tipo==='CONFIRMADO'?r.importe:null);
  return [`<span data-importe="provisional">${prov!=null?'Provisional '+importe(prov):'Provisional —'}</span>`,`<span data-importe="confirmado"><b>${conf!=null?'Confirmado '+importe(conf):'Confirmado —'}</b></span>`];
 }
 function pendientes(opciones={}){
  if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}
  const centros=typeof obrasEmpresa==='function'?obrasEmpresa():[OBRA];
  const estado={obra:OBRA.id,usuario:USER?.id,centro:OBRA.id,semana:Number(opciones.semana)||(typeof semObra==='function'?semObra():isoWeek()),trabajador:'',q:'',pagina:0,datos:null,seleccion:new Set(),ocupado:false,turno:0};vista=estado;
  modal(`<section id="cpr-pendientes"><div class="m-head"><h2>Pagos de nómina pendientes y prerregistro</h2><button class="x" type="button" id="cpp-cerrar" aria-label="Cerrar">×</button></div>
   <div class="m-body"><p class="fhint">Muestra quién tiene obligación de nómina sin pago bancario exitoso, aunque el resto ya esté respaldado. El prerregistro abre desde el jueves; su importe es provisional hasta confirmar NOI o recibo. Prerregistrar no crea cheques.</p>
   <div class="gq-filtros"><label>Centro<select id="cpp-centro">${centros.map(o=>`<option value="${esc(o.id)}" ${o.id===estado.centro?'selected':''}>${esc(o.nombre)}</option>`).join('')}</select></label>
   <label>Semana<input id="cpp-semana" type="number" min="1" max="53" value="${estado.semana}"></label>
   <label>Trabajador<select id="cpp-trabajador"><option value="">Todos</option>${trabajadoresOpciones('')}</select></label>
   <label class="gq-buscar">Buscar<input id="cpp-q" type="search" placeholder="Número o nombre"></label><button type="button" class="btn" id="cpp-consultar">Consultar</button></div>
   <div id="cpp-aviso" role="status"></div><div id="cpp-lista" class="gq-revision-tabla"></div><div class="lista-pagina" id="cpp-pagina" hidden></div>
   <label>Motivo del prerregistro<input id="cpp-motivo" maxlength="600" placeholder="Ejemplo: sin cuenta bancaria registrada"></label><p id="cpp-error" role="alert"></p></div>
   <div class="m-foot"><button type="button" class="btn" id="cpp-volver">Cerrar</button><button type="button" class="btn dark" id="cpp-prerregistrar" disabled>Prerregistrar seleccionados</button></div></section>`,'xl');
  const host=$('cpr-pendientes'),valido=()=>vivo(estado,host);
  $('cpp-cerrar').onclick=$('cpp-volver').onclick=()=>{if(estado.ocupado)return;vista=null;closeModal();};
  $('cpp-centro').onchange=()=>{estado.centro=$('cpp-centro').value;$('cpp-trabajador').disabled=estado.centro!==estado.obra;consultar(0);};
  $('cpp-consultar').onclick=()=>consultar(0);$('cpp-q').onkeydown=e=>{if(e.key==='Enter')consultar(0);};
  async function consultar(pagina){
   if(!valido())return;const semana=Number($('cpp-semana').value);if(!Number.isInteger(semana)||semana<1||semana>53){$('cpp-error').textContent='Escribe una semana entre 1 y 53.';return;}
   Object.assign(estado,{semana,trabajador:estado.centro===estado.obra?$('cpp-trabajador').value:'',q:sinAcentos($('cpp-q').value.trim()),pagina});estado.seleccion.clear();
   const t=++estado.turno;$('cpp-aviso').textContent='Consultando obligaciones, pagos bancarios y prerregistros…';$('cpp-error').textContent='';
   try{const d=await obtener().sabado('PENDIENTES',{obra_id:estado.centro,semana,pagina,...(estado.trabajador?{trabajador_id:estado.trabajador}:{}),...(estado.q?{q:estado.q}:{})});
    if(!valido()||t!==estado.turno)return;if(!Array.isArray(d.filas))throw Error('La consulta de pendientes llegó incompleta.');estado.datos=d;pintar();
   }catch(e){if(valido()&&t===estado.turno){$('cpp-aviso').textContent='';$('cpp-error').textContent=e.message;}}
  }
  function pintar(){
   const d=estado.datos,pre=d.prerregistro||{},habil=pre.habilitado===true,mismo=estado.centro===estado.obra,escribe=puedeEditarTrabajador();
   $('cpp-aviso').textContent=`${d.total??d.filas.length} trabajador(es) con nómina sin pago bancario exitoso en S${estado.semana}. `+(habil?'Prerregistro disponible.':'Prerregistro disponible desde '+(pre.desde?new Date(pre.desde).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'el jueves 00:00 (Ciudad de México)')+'.');
   $('cpp-lista').innerHTML=`<table aria-label="Pendientes de pago"><thead><tr><th>Elegir</th><th>Trabajador</th><th>Contratista</th><th>Concepto</th><th>Importe provisional</th><th>Importe confirmado</th><th>Pago bancario</th><th>Cheque o prerregistro</th><th>Acciones</th></tr></thead><tbody>${d.filas.map(r=>{
    const [prov,conf]=montoCelda(r),pr=r.prerregistro,chq=r.cheque,seleccionable=escribe&&habil&&mismo&&!pr&&!chq&&r.prerregistrable!==false;
    return `<tr data-trabajador="${esc(r.trabajador_id)}"><td><input type="checkbox" style="width:auto" data-cpp-sel="${esc(r.trabajador_id)}" ${seleccionable?'':'disabled'} aria-label="Prerregistrar #${esc(r.numero??r.no_trab)}" title="${esc(seleccionable?'Seleccionar para prerregistro':r.motivo||(!habil?'El prerregistro abre el jueves':pr?'Ya prerregistrado':chq?'Ya tiene cheque':'Sólo consulta'))}"></td>
     <td><b>#${esc(r.numero??r.no_trab??'—')} ${esc(r.nombre)}</b></td><td>${esc(r.contratista||'—')}</td><td>${esc(conceptoTexto(r.concepto))}</td><td>${prov}</td><td>${conf}</td>
     <td>${esc(ESTADOS_PAGO[r.pago_bancario]||r.pago_bancario||'Sin pago bancario exitoso')}</td>
     <td>${chq?`Cheque ${esc(chq.estatus||'')}${chq.num_cheque?' · '+esc(chq.num_cheque):''}`:pr?`Prerregistro ${esc(pr.estado||'')}${pr.provisional===false?' · confirmado':' · provisional'}`:'—'}${r.motivo?`<small style="display:block">${esc(r.motivo)}</small>`:''}</td>
     <td>${escribe&&mismo&&pr&&pr.id&&pr.estado!=='CANCELADO'&&!chq?`<button type="button" class="btn" data-cpp-cancelar="${esc(pr.id)}">Cancelar prerregistro</button>`:''}${escribe&&mismo&&!chq?`<button type="button" class="btn" data-cpp-crear="${esc(r.trabajador_id)}">Crear cheque…</button>`:''}</td></tr>`;}).join('')||'<tr><td colspan="9">Nadie con nómina pendiente de pago bancario para este filtro.</td></tr>'}</tbody></table>`;
   const pag=$('cpp-pagina'),por=Number(d.por_pagina)||d.filas.length||1,total=Number(d.total)||d.filas.length,n=Math.max(1,Math.ceil(total/por));pag.hidden=n<=1;
   pag.innerHTML=n>1?`<button type="button" class="btn" data-cpp-pag="-1" ${estado.pagina===0?'disabled':''}>Anterior</button><span>Página ${estado.pagina+1} de ${n}</span><button type="button" class="btn" data-cpp-pag="1" ${estado.pagina+1>=n?'disabled':''}>Siguiente</button>`:'';
   actualizarBoton();
  }
  function actualizarBoton(){$('cpp-prerregistrar').disabled=estado.ocupado||!estado.seleccion.size;$('cpp-prerregistrar').textContent=`Prerregistrar seleccionados (${estado.seleccion.size})`;}
  host.addEventListener('change',e=>{const id=e.target?.dataset?.cppSel;if(!id)return;if(e.target.checked)estado.seleccion.add(id);else estado.seleccion.delete(id);actualizarBoton();});
  host.addEventListener('click',async e=>{
   const b=e.target.closest?.('button');if(!b||!valido()||b.disabled)return;
   if(b.dataset.cppPag){if(!estado.ocupado)consultar(Math.max(0,estado.pagina+Number(b.dataset.cppPag)));return;}
   if(b.dataset.cppCrear){if(estado.ocupado)return;const r=estado.datos.filas.find(x=>x.trabajador_id===b.dataset.cppCrear);vista=null;crear({obra_id:estado.obra,semana:estado.semana,trabajador_id:r.trabajador_id,concepto:r.concepto||'NOMINA'});return;}
   if(b.dataset.cppCancelar){
    if(estado.ocupado)return;const motivo=$('cpp-motivo').value.trim();if(motivo.length<10){$('cpp-error').textContent='Escribe el motivo (10 caracteres o más) para cancelar el prerregistro.';return;}
    estado.ocupado=true;b.disabled=true;
    try{await obtener().cancelarPrerregistro({obra_id:estado.centro,semana:estado.semana,prerregistro_id:b.dataset.cppCancelar,motivo});if(valido()){toast('Prerregistro cancelado; la obligación sigue pendiente.','ok');estado.ocupado=false;await consultar(estado.pagina);}}
    catch(err){if(valido())$('cpp-error').textContent=err.message;}finally{estado.ocupado=false;if(valido())b.disabled=false;}
    return;
   }
   if(b.id==='cpp-prerregistrar'){
    if(estado.ocupado||!estado.seleccion.size)return;const motivo=$('cpp-motivo').value.trim();
    if(motivo.length<10){$('cpp-error').textContent='Escribe el motivo (10 caracteres o más).';return;}
    const ids=[...estado.seleccion];if(!confirm(`¿Prerregistrar ${ids.length} pago(s) de S${estado.semana}? El importe queda provisional y no se crea ningún cheque.`))return;
    estado.ocupado=true;actualizarBoton();if(typeof markWrite==='function')markWrite();
    try{const r=await obtener().prerregistrar({obra_id:estado.centro,semana:estado.semana,ids,huella:estado.datos.huella??null,motivo});
     if(valido()){toast(`${r.prerregistrados??ids.length} prerregistro(s) guardados con importe provisional.`,'ok');estado.ocupado=false;await consultar(estado.pagina);}}
    catch(err){if(valido())$('cpp-error').textContent=err.message;}finally{estado.ocupado=false;if(valido())actualizarBoton();}
   }
  });
  consultar(0);
 }
 root.PLATINUM_CHEQUES_PRERREGISTRO=Object.freeze({crearServicio,servicio:obtener,normFila,normPermisos,sinAcentos,curpMascara,etiquetaTrabajador,periodoTexto,conceptoTexto,crear,pendientes});
})(window);
