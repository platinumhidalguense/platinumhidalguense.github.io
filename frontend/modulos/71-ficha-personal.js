/* Superficie de trabajo del expediente. Las secciones comparten la identidad confirmada. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??'');
 const secciones={
  resumen:'Resumen',identidad:'Identificación y contacto',contratacion:'Contratación y adscripción',
  nomina:'Salario y nómina',incidencias:'Incidencias y prestaciones',faltas:'Faltas históricas y acumulado',imss:'IMSS',expediente:'Expediente',historial:'Historial'
 };
 const fuentes={
  nomina:['pagos','cheques','sueldos_internos'],
  incidencias:['descuentos','vacaciones','actas','nom035','prima_pagos']
 };
 let activa=null;
 const api=()=>window.PLATINUM_PERSONAL;
 const visible=s=>activa===s&&api().vigente(s.c)&&$('ficha-personal')===s.host;
 function actual(id){return !!activa&&activa.id===id&&visible(activa);}
 /* Persona, sección y lista de la ficha abierta: modal() lo guarda para volver a ella al cerrar la herramienta. */
 function estado(){return activa&&visible(activa)?{id:activa.id,seccion:activa.seccion||'resumen',ids:activa.ids,origen:activa.origen,capa:activa.host.closest('.overlay')}:null;}
 function antesCerrar(contenedor=null){
  if(!activa||!visible(activa))return null;
  if(contenedor&&!contenedor.contains(activa.host))return null;
  const {origen,id}=activa;activa=null;
  return ()=>{
   if(origen?.isConnected)origen.focus({preventScroll:true});
   else [...($('tbody')?.querySelectorAll('[data-padron-id]')||[])].find(b=>b.dataset.padronId===(origen?.dataset?.padronId||id))?.focus({preventScroll:true});
  };
 }
 function encabezado(w){
  const estado=esc(w.estatus||'Por verificar'),periodo=esc(w.periodo_pago||'SEMANAL');
  const programado=window.PLATINUM_PADRON?.programado(w);
  return `<span class="badge ${estado}">${estado}</span> <span class="badge ${periodo}">${periodo}</span> ${programado?'<span class="badge PENDIENTE">'+esc(programado)+'</span>':''}`;
 }
 function estadoBloque(host,texto,error,reintentar){
  host.innerHTML='';
  const p=document.createElement('p');p.setAttribute('role',error?'alert':'status');p.className='fhint';p.textContent=error?textoError(texto):texto;host.appendChild(p);
  if(error){const b=document.createElement('button');b.className='btn';b.type='button';b.textContent='Reintentar';b.onclick=reintentar;host.appendChild(b);}
 }
 async function mostrar(s,seccion,enfocar=false){
  if(!visible(s)||!secciones[seccion])return;
  const turno=++s.turno;s.seccion=seccion;
  const vigente=()=>visible(s)&&turno===s.turno;
  // Leyenda de control interno: sólo VIP y sólo en el Resumen; se vuelve a colocar tras cada pintado.
  const leyenda=w=>{if(seccion==='resumen')window.PLATINUM_LEYENDA_INTERNA?.montar(cuerpo,w,vigente);};
  const met=api().medir('ficha-'+seccion,s.confirmado?'sesion':'primera');
  const encabezado=$('ficha-panel-titulo'),cuerpo=$('ficha-panel-cuerpo');
  encabezado.textContent=secciones[seccion];
  const botones=[...s.host.querySelectorAll('[data-ficha-seccion]')];
  botones.forEach(b=>b.setAttribute('aria-current',String(b.dataset.fichaSeccion===seccion)));
  $('ficha-seccion-select').value=seccion;
  cuerpo.parentElement.scrollTop=0;
  if(enfocar)encabezado.focus({preventScroll:true});
  if(seccion==='resumen'){cuerpo.innerHTML=fichaResumenHTML(s.w,!!s.confirmado);leyenda(s.w);}
  else estadoBloque(cuerpo,'Consultando '+secciones[seccion].toLowerCase()+'…',false);
  met.marca('navegable');
  try{
   s.pendiente??=api().trabajador(s.id,s.c,met);
   const w=await s.pendiente;
   if(!vigente()||!w){met.fin('descartada');return;}
   s.w=w;s.confirmado=true;
   $('ficha-personal-estado').innerHTML=estadoTrabajador(w);
   $('ficha-editar').disabled=!puedeEditarTrabajador();
   accionBaja(w);
   // La marca de reversión vive en el encabezado de la ficha: una consulta por versión del trabajador, no por sección.
   if(typeof cargarMarcaReversion==='function'&&s.marcaReversion!==(w.updated_at||''))marcaReversion(s,w);
   if(seccion==='incidencias'){
    cuerpo.innerHTML='<section id="cal-contenido" data-worker-id="'+esc(w.id)+'" aria-label="Calendario de incidencias"></section><section id="ficha-incidencias-datos"></section>';
    window.PLATINUM_CALENDARIO?.montar(w.id,s.mes);
   }
   if(seccion==='faltas'){
    // Fuente común de aguinaldo y finiquitos; su propio módulo verifica permisos en el servidor.
    if(!window.PLATINUM_FALTAS_HIST)throw Error('No cargó el módulo de faltas históricas. Recarga la plataforma.');
    await window.PLATINUM_FALTAS_HIST.montar(cuerpo,w,vigente);
    met.marca('utilizable');s.meta?.marca('utilizable');met.fin(vigente()?undefined:'descartada');return;
   }
   const destino=seccion==='incidencias'?$('ficha-incidencias-datos'):cuerpo;
   const depende=fuentes[seccion]||[];
   if(depende.length&&seccion==='incidencias')estadoBloque(destino,'Consultando descuentos y prestaciones…',false);
   if(seccion==='contratacion'||seccion==='resumen'){
    // La asignación se muestra tan pronto se confirme el catálogo de este centro.
    api().cuadrillas(s.c,met).then(()=>{if(vigente()&&seccion==='resumen'){cuerpo.innerHTML=fichaResumenHTML(w,true);leyenda(w);}})
     .catch(()=>{if(vigente()&&seccion==='resumen')cuerpo.insertAdjacentHTML('beforeend','<p class="fhint">Cuadrilla pendiente de verificación. Consulta Contratación y adscripción.</p>');});
    if(seccion==='contratacion')await api().cuadrillas(s.c,met);
   }
   await Promise.all(depende.map(tabla=>api().seccion(tabla,w,s.c,met)));
   // Expediente documental: fuente canónica del servidor; sin respuesta confirmada no se pinta ni calcula nada.
   if(seccion==='expediente'){s.exp=null;s.expTurno=(s.expTurno||0)+1;const exp=await consultarExpediente(s,w,met);if(vigente())s.exp=exp;}
   if(!vigente()){met.fin('descartada');return;}
   const t=performance.now(),html=agruparExpedienteFicha(w,seccion,seccion==='expediente'?s.exp:undefined);
   met.preparacion(performance.now()-t);
   const r=performance.now();destino.innerHTML=html;met.render(performance.now()-r);
   met.marca('utilizable');
   s.meta?.marca('utilizable');
   podar(destino);
   leyenda(w);
   if(seccion==='expediente')conectarExpediente(s);
   // Contrato firmado: arriba del expediente y al final de Contratación, donde se genera el formato. No detiene la ficha.
   if(seccion==='expediente'||seccion==='contratacion')window.PLATINUM_CONTRATOS_FIRMADOS?.montarFicha?.(cuerpo,w,vigente,seccion==='expediente').catch(()=>{});
   if(seccion==='historial'&&$('ficha-historial'))await openHistorial(w.id,$('ficha-historial'));
   met.marca('secundarios');met.fin();
  }catch(error){
   if(vigente()){
    if(!s.confirmado)s.pendiente=null;
    estadoBloque($('ficha-incidencias-datos')||cuerpo,error.message,true,()=>mostrar(s,seccion,true));
   }
   met.fin(vigente()?'error':'descartada');
  }
 }
 /* Marca de reversión en el encabezado: una consulta por versión del trabajador. Un fallo no se conserva: la
    siguiente sección vuelve a consultar. */
 function marcaReversion(s,w){
  const version=w.updated_at||'';s.marcaReversion=version;
  const fallo=()=>{if(s.marcaReversion===version)s.marcaReversion=null;};
  Promise.resolve().then(()=>cargarMarcaReversion(w)).then(()=>{if(/No se pudo consultar/.test($('ficha-reversion-aviso')?.textContent||''))fallo();},fallo);
 }
 // Las herramientas de escritura conservan además sus propias guardas.
 function podar(raiz){
  if(!puedeEditarTrabajador())raiz.querySelectorAll('[onclick]').forEach(b=>{
   if(/openIMSSWorker|openPendiente|openTransferencia|openBaja|doReactivar|doActivar|openEliminar|openDescuento|openAjusteRetencion|openCreditoNumero|openExcepcion|toggleDescuento|marcarDocFicha|openActaForm|openRenombrarDoc|anularDoc/.test(b.getAttribute('onclick')))b.remove();
  });
 }
 /* Expediente documental (04/12/2026). Una respuesta superada por un cambio posterior se vuelve a pedir; las de otra
    ficha, sección, centro o permiso se descartan. Un fallo nunca se presenta como «faltan». */
 async function consultarExpediente(s,w,met,opciones={}){
  for(let i=0;;i++){
   try{return await api().expediente(w,s.c,opciones,met);}
   catch(e){if(!e.obsoleta||i>=2)throw e;}
  }
 }
 function pintarDocs(s,enfocar){
  const host=s.host.querySelector('#fd-docs');
  if(!host||!s.exp||!visible(s)||s.seccion!=='expediente')return;
  host.innerHTML=fichaDocsHTML(s.w,s.exp);podar(host);conectarExpediente(s);
  const foco=enfocar?host.querySelector(enfocar):null;
  if(foco){foco.focus?.({preventScroll:true});foco.scrollIntoView?.({block:'nearest'});}
 }
 function conectarExpediente(s){
  const host=s.host.querySelector('#fd-docs');if(!host)return;
  const mas=host.querySelector('[data-exp-mas]'),otra=host.querySelector('[data-exp-reintentar]');
  if(mas)mas.onclick=()=>cargarMas(s);
  if(otra)otra.onclick=()=>refrescarExpediente(s);
  // Abre el periodo exacto del original o del faltante en el archivo por periodo; al cerrarlo vuelve a esta ficha.
  host.querySelectorAll('[data-exp-abrir]').forEach(b=>{b.onclick=()=>{
   if(!visible(s))return;const v=b.dataset,num=x=>Number(x)||undefined;
   openCfdiImport({obra_id:v.obra||OBRA.id,fecha:v.fecha||null,semana:num(v.semana),anio:num(v.anio),periodicidad:v.periodicidad||undefined,
    mes:num(v.mes),quincena:num(v.quincena),volver:'ficha',trabajador_id:s.id});
  };});
 }
 async function cargarMas(s){
  const exp=s.exp;if(!exp?.siguiente||exp.cargandoMas||exp.actualizando||s.seccion!=='expediente'||!visible(s))return;
  const turno=s.turno,version=s.expTurno,vigente=()=>visible(s)&&s.turno===turno&&s.expTurno===version&&s.exp===exp;
  const met=api().medir('ficha-expediente-pagina','sesion');
  exp.cargandoMas=true;exp.errorMas=null;pintarDocs(s);
  try{
   const r=await consultarExpediente(s,s.w,met,{cursor:exp.siguiente});
   if(!vigente()){met.fin('descartada');return;}
   const ids=new Set(exp.documentos.map(d=>d.id)),nuevos=r.documentos.filter(d=>!ids.has(d.id));
   s.exp={...r,documentos:exp.documentos.concat(nuevos)};
   // El foco pasa al primer documento recién cargado (o al botón, si no llegó ninguno).
   pintarDocs(s,nuevos.length?`[data-ficha-documento="${String(nuevos[0].id).replace(/[^0-9A-Za-z-]/g,'')}"] button`:'[data-exp-mas]');met.fin();
  }catch(e){
   if(!vigente()){met.fin('descartada');return;}
   exp.cargandoMas=false;exp.errorMas=textoError(e);pintarDocs(s,'[data-exp-mas]');met.fin('error');
  }
 }
 async function refrescarExpediente(s){
  if(!visible(s)||s.seccion!=='expediente')return;
  if(!s.exp)return mostrar(s,'expediente');
  const turno=s.turno,version=++s.expTurno,previo={...s.exp,actualizando:false,errorActualizar:null,cargandoMas:false,errorMas:null},vigente=()=>visible(s)&&s.turno===turno&&s.expTurno===version;
  const met=api().medir('ficha-expediente-actualizar','sesion');
  // Mientras se actualiza: lista visible, sin faltantes ni «Cargar más» (una página tardía no puede mezclarse).
  s.exp={...previo,actualizando:true};pintarDocs(s);
  try{
   // Vuelve a traer al menos tantas filas como las ya cargadas, página por página.
   let r=await consultarExpediente(s,s.w,met,{limite:200}),docs=[...r.documentos];
   for(let i=0;r.siguiente&&docs.length<previo.documentos.length&&i<50;i++){
    if(!vigente()){met.fin('descartada');return;}
    r=await consultarExpediente(s,s.w,met,{cursor:r.siguiente,limite:200});
    const ids=new Set(docs.map(d=>d.id));docs=docs.concat(r.documentos.filter(d=>!ids.has(d.id)));
   }
   if(!vigente()){met.fin('descartada');return;}
   s.exp={...r,documentos:docs};pintarDocs(s);met.fin();
  }catch(e){
   if(!vigente()){met.fin('descartada');return;}
   s.exp={...previo,errorActualizar:textoError(e)};pintarDocs(s,'[data-exp-reintentar]');met.fin('error');
  }
 }
 // Importaciones confirmadas y cambios en vivo: invalida y, si la ficha afectada muestra su expediente, lo actualiza.
 let esperaDocs=null,cambiados=new Set();
 function documentosCambiaron(ids){
  const lista=[].concat(ids||[]).filter(Boolean);if(!lista.length)return;
  api()?.invalidarDocumentos(lista);lista.forEach(id=>cambiados.add(id));
  clearTimeout(esperaDocs);
  esperaDocs=setTimeout(()=>{
   const s=activa,afectados=cambiados;cambiados=new Set();esperaDocs=null;
   if(s&&visible(s)&&afectados.has(s.id)&&s.seccion==='expediente')refrescarExpediente(s);
  },250);
 }
 const estadoTrabajador=encabezado;
 function abrir(id,mes,navegacion){
  if($('worker-form-body')){
   closeModal();
   if($('worker-form-body'))return;
  }
  const w=WORKERS.find(x=>x.id===id&&x.obra_id===OBRA?.id);
  if(!w)return;
  // Una herramienta abierta desde esta misma ficha puede volver a pedirla: se conserva la sección en la que estaba.
  const previa=typeof closeModal==='undefined'?null:closeModal.ficha;
  if(previa?.id===id&&!navegacion&&!mes)navegacion={seccion:previa.seccion,ids:previa.ids,origen:previa.origen};
  // Si la ficha ya es la ventana de arriba se dibuja de nuevo en su sitio (al terminar IMSS o la baja): otra encima repetía sus
  // identificadores y salía vacía, con un menú que no respondía. Si es la misma persona, sigue en la sección en la que estaba.
  const misma=activa&&visible(activa)?activa:null,arriba=!!misma&&$('modals')?.lastElementChild===misma.host.closest('.overlay');
  if(arriba&&misma.id===id&&!navegacion&&!mes)navegacion={seccion:misma.seccion,ids:misma.ids,origen:misma.origen};
  const c=api().contexto(),origen=navegacion?.origen??(misma?misma.origen:document.activeElement);
  const ids=[...new Set(navegacion?.ids||navTrabajadores())].filter(x=>WORKERS.some(z=>z.id===x&&z.obra_id===OBRA.id));
  if(!ids.includes(id))ids.splice(0,ids.length,id);
  const pos=ids.indexOf(id),seccion=secciones[navegacion?.seccion]?navegacion.seccion:mes?'incidencias':'resumen';
  const meta=api().medir('abrir-ficha',OBRA_CARGA_COMPLETA?'centro-completo':'padron-ligero');
  const anidada=misma?.anidada||(!arriba&&!navegacion?.origen&&!!$('modals')?.querySelector('.overlay'));
  const html=`<div id="ficha-personal" class="ficha-personal" data-activity-worker="${esc(id)}">
    <div class="m-head ficha-personal-barra"><button type="button" class="btn" onclick="${anidada?'closeModal2()':'closeModal()'}">← Volver</button>
      <div class="ficha-personal-identidad"><h2 tabindex="-1" id="ficha-personal-titulo">#${esc(w.no_trab??'—')} · ${esc(fullName(w))}</h2>
      <p>${esc(razonSocialEmpresa())} · ${esc(OBRA.nombre)}</p><div id="ficha-personal-estado">${encabezado(w)}</div><div id="ficha-reversion-aviso" role="status"></div></div>
      <div class="ficha-nav"><button type="button" class="btn" id="ficha-anterior" aria-label="Trabajador anterior" ${pos<=0?'disabled':''}>‹</button>
      <span class="pos">${pos+1} / ${ids.length}</span><button type="button" class="btn" id="ficha-siguiente" aria-label="Trabajador siguiente" ${pos===ids.length-1?'disabled':''}>›</button></div>
      <button class="btn dark" type="button" id="ficha-editar" ${puedeEditarTrabajador()?'disabled':'hidden'}>✎ Modificar</button>
      <button class="btn danger ficha-baja" type="button" id="ficha-baja" disabled hidden>Dar de baja</button>
    </div>
    <div class="ficha-personal-cuerpo">
      <nav aria-label="Secciones del trabajador" class="ficha-personal-nav">${Object.entries(secciones).map(([k,n])=>`<button type="button" class="btn" data-ficha-seccion="${k}" aria-controls="ficha-personal-panel">${n}</button>`).join('')}</nav>
      <label class="ficha-personal-selector">Sección <select id="ficha-seccion-select">${Object.entries(secciones).map(([k,n])=>`<option value="${k}">${n}</option>`).join('')}</select></label>
      <div class="m-body" id="ficha-personal-panel"><h3 tabindex="-1" id="ficha-panel-titulo"></h3><div id="worker-overview" data-activity-worker="${esc(id)}"><div id="ficha-panel-cuerpo"></div></div></div>
    </div>
  </div>`;
  if(misma?.anidada)misma.host.closest('.modal').innerHTML=html;
  else if(anidada)modal2(html,'worker-ficha');
  else modal(html,'worker-ficha');
  const s={id,c,host:$('ficha-personal'),w,origen,ids,turno:0,mes,meta,anidada};activa=s;
  meta.marca('navegable');
  s.host.querySelector('.ficha-personal-nav').onclick=e=>{const b=e.target.closest('[data-ficha-seccion]');if(b)mostrar(s,b.dataset.fichaSeccion,true);};
  $('ficha-seccion-select').onchange=e=>mostrar(s,e.target.value,false);
  $('ficha-editar').onclick=()=>openForm(id);
  $('ficha-baja').onclick=()=>openBaja(id);
  const vecino=i=>{if(visible(s)&&ids[i])abrir(ids[i],undefined,{ids,origen});};
  $('ficha-anterior').onclick=()=>vecino(pos-1);
  $('ficha-siguiente').onclick=()=>vecino(pos+1);
  $('ficha-personal-titulo').focus({preventScroll:true});
  return mostrar(s,seccion).finally(()=>{meta.fin(visible(s)&&s.confirmado?'ok':'descartada');s.meta=null;});
 }
 function accionBaja(w){
  const b=$('ficha-baja');if(!b)return;
  b.hidden=w.estatus!=='BAJA'&&(!puedeEditarTrabajador()||!['ACTIVO','PENDIENTE'].includes(w.estatus));
  b.disabled=w.obra_id!==OBRA?.id||w.eliminado===true;
  b.textContent=w.estatus==='BAJA'?'Ver baja y finiquito':'Dar de baja';
  b.onclick=()=>openBaja(w.id);
 }
 function actualizar(w){
  const s=activa;
  if(!s||!visible(s)||s.id!==w.id||w.obra_id!==OBRA?.id)return;
  s.w=w;s.pendiente=Promise.resolve(w);
  $('ficha-personal-estado').innerHTML=estadoTrabajador(w);
  accionBaja(w);
   if(typeof cargarMarcaReversion==='function')marcaReversion(s,w);
  mostrar(s,s.seccion);
 }
 // Un documento marcado desde la ficha: se repinta sólo esa lista, sin mover la pantalla ni consultar otra vez el expediente.
 function recepcion(w,i){
  const s=activa;if(!s||!visible(s)||s.id!==w.id)return;
  s.w=w;s.pendiente=Promise.resolve(w);
  const host=s.seccion==='expediente'?s.host.querySelector('#fd-recepcion'):null;if(!host)return;
  host.innerHTML=fichaRecepcionHTML(w);podar(host);
  host.querySelector(`[data-doc="${i}"] button`)?.focus?.({preventScroll:true});
 }
 window.PLATINUM_FICHA=Object.freeze({abrir,actual,estado,antesCerrar,actualizar,recepcion,documentosCambiaron});
})();
