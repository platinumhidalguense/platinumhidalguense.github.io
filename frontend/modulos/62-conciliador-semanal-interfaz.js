/* Superficie única de pagos. Los formularios especializados se abren como
   herramientas; la selección semanal y la evidencia permanecen en este eje. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??''),
  periodoBreve=(n,o)=>globalThis.periodoBreve?.(n,o)??'S'+n;
 let tab='flujo',listaCheques=null,turnoLista=0,centroLista=null;
 let siguiente=null,local={tipo:'PERSONAS',q:'',persona:null},ultimo=null,firma=null,derivados=0,leidos=0,temporizador=null,primerAviso=0;
 /* Avisos en vivo agrupados: una sola recarga al final de la ráfaga (espera 1.2 s, máximo 3 s desde el primer aviso). */
 const ESPERA_AVISOS=1200,ESPERA_MAXIMA=3000;
 const $s=id=>$('cs-'+id),context=()=>({obra_id:OBRA?.id,usuario_id:USER?.id,visible:VIEW==='conciliador'});
 const service=window.PLATINUM_CONCILIACION_SEMANAL.useConciliacionSemanal({context,rpc:(...a)=>sb.rpc(...a),onChange:pintar});
 const boton=(text,accion,extra='',disabled=false)=>`<button class="btn" data-cs="${accion}" ${extra} ${disabled?'disabled':''}>${text}</button>`;
 const tabla=(h,r)=>ctrlTabla(h,r,'No hay registros para esta semana y filtro.');
 function sincronizarPresentacion(){
  $('scr-app')?.classList.toggle('gestion-cheques-activa',VIEW==='conciliador'&&tab==='cheques');
 }
 const importarRecibos=d=>openCfdiImport({semana:d.semana,cierre:d.detalle?.cierre?.id||null,volver:'conciliador'});
 function montarCheques(){
  const d=service.estado().data?.obra_id===OBRA?.id?service.estado().data:null;
  window.PLATINUM_GESTION_CHEQUES.montar('cs-cheques',{
   semanaFlujo:d?.semana,
   importar:()=>conCentroCompleto(()=>{if(VIEW==='conciliador'&&tab==='cheques')return d?importarRecibos(actual()):openCfdiImport({volver:'conciliador'});}),
   actualizar:()=>montarListaCheques(true),
   preparacion:d&&window.PLATINUM_RECORRIDO?.coincide(d)?()=>window.PLATINUM_RECORRIDO.abrir():null
  });
 }
 /* La tabla física no necesita calcular diagnósticos financieros al abrirse. */
 async function montarListaCheques(actualizar=false){
  const obra=OBRA?.id,usuario=USER?.id;
  if(listaCheques?.obra===obra&&listaCheques.usuario===usuario&&!actualizar)return listaCheques.promesa;
  const turno=++turnoLista,node=$('conciliador-root');
  const vigente=()=>turno===turnoLista&&OBRA?.id===obra&&USER?.id===usuario&&VIEW==='conciliador'&&tab==='cheques';
  const pintarLista=()=>{
   if(!vigente()||!node)return;
   sincronizarPresentacion();
   if(!$s('cheques')||centroLista!==obra+':'+usuario){
    centroLista=obra+':'+usuario;ultimo=null;
    node.innerHTML='<h2>⚖️ Conciliador General</h2><p class="fhint">'+esc(OBRA.nombre)+' · Cheques de todas las semanas del centro</p><div class="cg-toolbar" role="tablist" aria-label="Herramientas del Conciliador" id="cs-tabs"><button type="button" class="btn" role="tab" id="cs-tab-flujo" aria-controls="cs-flujo" aria-selected="false" tabindex="-1" data-cs="tab" data-tab="flujo">Flujo de Conciliación</button><button type="button" class="btn" role="tab" id="cs-tab-cheques" aria-controls="cs-gestion" aria-selected="true" tabindex="0" data-cs="tab" data-tab="cheques">Gestión de Cheques</button></div><section id="cs-flujo" role="tabpanel" aria-labelledby="cs-tab-flujo" hidden></section><section id="cs-gestion" role="tabpanel" aria-labelledby="cs-tab-cheques"><p id="cs-lista-estado" role="status"></p><div id="cs-cheques"></div></section>';
    node.onclick=e=>{const b=e.target.closest('[data-cs="tab"]');if(b)seguro(()=>seleccionarTab(b.dataset.tab))();};
    $s('tabs').onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();seguro(()=>seleccionarTab('flujo'))();};
   }
   montarCheques();if(typeof renderCrumbs==='function')renderCrumbs();
  };
  if(typeof chequesCentroVerificados!=='function'||chequesCentroVerificados())pintarLista();
  const estado=listaCheques={obra,usuario};
  estado.promesa=(async()=>{try{
   if(!actualizar&&(typeof chequesCentroVerificados!=='function'||chequesCentroVerificados()))return;
   if(node&&(!$s('cheques')||centroLista!==obra+':'+usuario))node.innerHTML='<h2>⚖️ Gestión de Cheques</h2><p role="status">Consultando cheques del centro…</p>';
   const ok=await loadChequesRapido(obra,actualizar);
   if(!vigente())return;
   if(!ok){
    if($s('lista-estado'))$s('lista-estado').textContent='No se pudo actualizar. Se conserva la lista anterior.';
    else if(node){node.innerHTML='<h2>Gestión de Cheques</h2><p role="alert">No se pudo verificar la lista. Esto no indica ausencia de cheques.</p><button class="btn" id="cs-reintentar-lista">Reintentar</button>';$s('reintentar-lista').onclick=seguro(()=>montarListaCheques(true));}
    return;
   }
   pintarLista();if($s('lista-estado'))$s('lista-estado').textContent='';
  }finally{if(listaCheques===estado)listaCheques=null;}})();
  return estado.promesa;
 }
 function actual(){const d=service.estado().data;if(!d||d.obra_id!==OBRA?.id||VIEW!=='conciliador')throw Error('Recupera la semana antes de continuar');return d;}
 function seguro(fn){return(...a)=>Promise.resolve().then(()=>fn(...a)).catch(e=>toast(e.message,'err'));}
 const fuentesFirma=()=>[typeof CHEQUES==='undefined'?[]:CHEQUES,typeof PAGOS==='undefined'?[]:PAGOS,typeof CIERRES==='undefined'?[]:CIERRES,typeof CTRLNOI==='undefined'?[]:CTRLNOI,typeof DOCSX==='undefined'?[]:DOCSX];
 const semanaFirma=x=>Number(String(x.semana||'').replace(/\D/g,'')),tuplaFirma=x=>[x.id,x.updated_at,x.estatus,x.estado,x.importe,x.monto_noi,x.nomina_neto,x.hash,x.snapshot_sha256];
 function firmaDatos(sem){return JSON.stringify(fuentesFirma().map(rows=>rows.filter(x=>semanaFirma(x)===sem).map(tuplaFirma)));}
 // La misma firma para la semana que se pida después, con las fuentes como están ahora: la caché la toma al pedir la
 // semana vigente (aún sin número), para no guardar una respuesta con la firma de datos que llegaron durante la consulta.
 function instantaneaDatos(){const filas=fuentesFirma().map(rows=>rows.map(x=>[semanaFirma(x),tuplaFirma(x)]));return sem=>JSON.stringify(filas.map(rows=>rows.filter(r=>r[0]===sem).map(r=>r[1])));}
 function montar(inmediato=false){if(VIEW!=='conciliador')return;if(tab==='cheques'){if(centroLista===OBRA?.id+':'+USER?.id&&$s('cheques')&&(typeof chequesCentroVerificados!=='function'||chequesCentroVerificados())){sincronizarPresentacion();window.PLATINUM_GESTION_CHEQUES?.refrescar();return;}return montarListaCheques();}if(typeof OBRA_CARGA_COMPLETA!=='undefined'&&!OBRA_CARGA_COMPLETA){
  const node=$('conciliador-root');if(node){node.innerHTML='<h2>⚖️ Conciliador General</h2><p role="status">Preparando las fuentes del flujo de conciliación…</p><button type="button" class="btn" id="cs-ir-cheques">Abrir Gestión de Cheques</button>';$s('ir-cheques').onclick=seguro(()=>abrirPestana('cheques'));}
  return conCentroCompleto(()=>{if(VIEW==='conciliador'&&tab==='flujo')return montar();});
 }
const s=service.estado();if(s.contexto&&(s.contexto.obra_id!==OBRA?.id||s.contexto.usuario_id!==USER?.id))salir();if(service.estado().data?.obra_id!==OBRA?.id&&!service.estado().loading){const p=siguiente||{};siguiente=null;return cargar(p.semana??null,p.cierre??null,p.paso);}const d=service.estado().data;if(d&&firma!==null&&(firma!==firmaDatos(d.semana)||derivados!==leidos)&&!service.estado().loading){if(window.PLATINUM_CONCILIADOR.estaCapturando()){const e=$s('actualizando');if(e)e.textContent='Hay cambios disponibles. Termina la captura y actualiza.';}else if(inmediato)return cargar(d.semana,d.detalle?.cierre.id||null,null,true);else{programarDerivados();const e=$s('actualizando');if(e)e.textContent='Hay cambios en las fuentes; actualizando en un momento…';}}const reconstruir=ultimo!==service.estado().data||!$s('stepper');pintar(service.estado());if(reconstruir&&d&&!service.estado().loading)return mostrarExpediente(d);}
 async function abrir(paso=null,semana=null,cierre=null){
  if(!OBRA)return;tab='flujo';closeModal();siguiente={paso,semana,cierre};
  if(VIEW!=='conciliador'){setView('conciliador');return;}
  siguiente=null;return cargar(cierre?null:semana??service.estado().data?.semana??null,cierre,paso);
 }
 // usarCache: sólo la navegación por el selector de semana/periodo reutiliza una lectura previa sin cambios;
 // abrir, actualizar y volver después de una escritura siempre consultan el servidor.
 async function cargar(semana,cierre=null,paso=null,conservar=false,usarCache=false){
  if(typeof OBRA_CARGA_COMPLETA!=='undefined'&&!OBRA_CARGA_COMPLETA)return conCentroCompleto(()=>{if(VIEW==='conciliador'&&tab==='flujo')return cargar(semana,cierre,paso,conservar,usarCache);});
  if(temporizador){clearTimeout(temporizador);temporizador=null;}
  window.PLATINUM_CONCILIADOR.desmontar();ultimo=null;if(!conservar)local={tipo:'PERSONAS',q:'',persona:null};
  const version=derivados,obra=OBRA?.id,usuario=USER?.id,d=await service.cargar(semana,cierre,{conservar,cache:usarCache,firma:firmaDatos,instantanea:instantaneaDatos});if(!d||OBRA?.id!==obra||USER?.id!==usuario||d.obra_id!==obra)return;
  // Centro quincenal: al entrar sin elegir periodo se abre la quincena vigente si ya tiene fotografía, no la semana de obra vacía.
  const q=semana==null&&!cierre&&!d.detalle?window.PLATINUM_CONCILIADOR.semanaFotografia?.(d.semana):null;if(q>520&&q!==d.semana&&d.semanas.some(w=>w.semana===q))return cargar(q,null,paso,conservar);
  leidos=version;firma=firmaDatos(d.semana);if(derivados!==leidos)programarDerivados();
  window._CTRLCIERRES=d.cierres;
  await mostrarExpediente(d,paso);
 }
 async function mostrarExpediente(d,paso=null){
  if(tab!=='flujo'||VIEW!=='conciliador'||service.estado().data!==d||d.obra_id!==OBRA?.id||!d.detalle)return;
  const cor=window.PLATINUM_CONCILIADOR.correccion?.(d);PLATINUM_FLOWS.cargarContexto(d.detalle,window.PLATINUM_CONCILIADOR.seguimiento?.(d)||d.permisos,cor||null);
  await window.PLATINUM_CONCILIADOR.mostrarCierre(d.detalle,d.permisos,{expediente:d.expediente,host:'cs-stepper',paso,contexto:d});
 }
 function pintar(s){
  if(tab==='cheques')return montar();
  const node=$('conciliador-root');if(!node||VIEW!=='conciliador')return;
  sincronizarPresentacion();
  if(s.loading&&s.data){const e=$s('actualizando');if(e)e.textContent='Actualizando comprobantes…';return;}if(s.loading||!s.data){
   node.innerHTML=`<h2>⚖️ Conciliador General</h2><p role="status">${s.loading?'Consultando '+(s.seleccion?.semana?periodoBreve(s.seleccion.semana):'la semana actual')+'…':esc(textoError(s.error||'Selecciona una semana.'))}</p>${s.error?boton('Reintentar','recargar')+(window.PLATINUM_PERIODOS?.estricto(OBRA)&&puedeEditarTrabajador()?'<button class="btn" data-cs="calendario-noi">Documentar periodo NOI</button>':''):''}`;
   // Un cierre que ya no existe aquí (se eliminó o es de otro centro) daría el mismo error siempre: se vuelve a la semana.
   const perdido=/ya no existe|no encontrado|otro contexto/i.test(textoError(s.error||''));
   node.onclick=e=>{if(e.target.closest('[data-cs="calendario-noi"]'))return openCfdiImport();if(e.target.closest('[data-cs="recargar"]'))seguro(()=>cargar(s.seleccion?.semana??null,perdido?null:s.seleccion?.cierre))();};return;
  }
  const d=s.data;if(ultimo===d&&$s('stepper'))return;ultimo=d;centroLista=OBRA?.id+':'+USER?.id;
  window.PLATINUM_GESTION_CHEQUES?.ocultar?.();
  const cs=d.cierres.filter(c=>c.semana===d.semana),noActual=d.modo!=='ACTUAL';
  node.innerHTML=`<style>.cs-cabecera{display:flex;gap:12px;align-items:end;flex-wrap:wrap;padding:15px 0;border-bottom:1px solid var(--border)}.cs-cabecera h2{margin:0;flex:1;min-width:230px}.cs-cabecera label{display:grid;gap:5px;min-width:180px;font-size:12px}.cs-menu{position:relative}.cs-menu[open] summary{background:var(--blue-bg)}.cs-menu-lista{position:absolute;right:0;z-index:30;min-width:250px;padding:9px;box-shadow:0 8px 26px #0003;background:var(--card);border:1px solid var(--border);border-radius:10px}.cs-menu-lista button{display:block;width:100%;text-align:left;margin:3px 0}.cs-badge{border-radius:14px;padding:4px 9px;font-size:12px;background:var(--amber-bg);color:var(--amber);border:1px solid currentColor}.cs-rojo{color:var(--red);background:var(--red-bg)}.cs-registros{max-height:52vh;overflow:auto}.cs-registros table{min-width:820px}.cs-historico{padding:10px;border:1px solid var(--amber);border-radius:9px;background:var(--amber-bg);margin:10px 0}</style>
   <style>#conciliador-root .cg-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#cs-tabs{margin:14px 0;border-bottom:1px solid var(--border);padding-bottom:10px}#cs-tabs [aria-selected="true"]{background:var(--accent);color:#fff}</style>
   <div class="cs-controles-flujo"><header class="cs-cabecera"><h2>⚖️ Conciliador General</h2><label>Semana del flujo<select id="cs-semana">${d.semanas.map(w=>`<option value="${w.semana}" ${w.semana===d.semana?'selected':''}>${w.numero_noi?'Periodo NOI '+w.numero_noi:w.semana>520?'Quincena '+w.semana%100:((typeof OBRA!=='undefined'&&OBRA?.empresa_codigo==='JIRE')?'Clave histórica S':'Semana ')+w.semana}${w.anio?' · '+w.anio:''}${w.desde?' · '+fechaClara(w.desde)+' al '+fechaClara(w.hasta):''}${w.semana===d.semana_actual?' · Actual':''}</option>`).join('')}</select></label>${cs.length>1?`<label>Periodicidad / cierre<select id="cs-periodo">${cs.map(c=>`<option value="${c.id}" ${c.id===d.detalle?.cierre.id?'selected':''}>${esc(c.periodo)} · ${esc(c.estado)}</option>`).join('')}</select></label>`:''}${boton('Importar pagos bancarios','importar-bancos')}${boton('Importar recibos PDF y XML','importar-recibos')}${boton('↻ Actualizar','recargar')}${herramientas(d)}</header>
   <p class="fhint">${esc(OBRA.nombre)} · ${esc(fechaClara(d.desde))} al ${esc(fechaClara(d.hasta))} · ${noActual?'Consulta '+(d.modo==='HISTORICO'?'histórica':'futura'):d.semana>520?'Quincena actual':'Semana actual'}</p></div>
   <div class="cg-toolbar" role="tablist" aria-label="Herramientas del Conciliador" id="cs-tabs"><button type="button" class="btn" role="tab" id="cs-tab-flujo" aria-controls="cs-flujo" aria-selected="${tab==='flujo'}" tabindex="${tab==='flujo'?0:-1}" data-cs="tab" data-tab="flujo">Flujo de Conciliación</button><button type="button" class="btn" role="tab" id="cs-tab-cheques" aria-controls="cs-gestion" aria-selected="${tab==='cheques'}" tabindex="${tab==='cheques'?0:-1}" data-cs="tab" data-tab="cheques">Gestión de Cheques</button></div><section id="cs-flujo" role="tabpanel" aria-labelledby="cs-tab-flujo" ${tab!=='flujo'?'hidden':''}>
   ${d.solo_lectura?'<div class="cs-historico" role="status">'+avisoSemana(d)+'El flujo histórico conserva sus fuentes y cierres. Importar pagos bancarios incorpora evidencia y conciliaciones complementarias sin modificar la fotografía. En Gestión de Cheques, RRHH puede corregir sólo los folios físicos sin cambiar importe ni estatus.'+(window.PLATINUM_CONCILIADOR.noiPasado?.(d)&&!window.PLATINUM_CONCILIADOR.correccion?.(d)?.abierta?'<div id="cs-noi-pendiente" style="margin-top:8px"><b>Falta guardar la conciliación NOI de '+esc(window.PLATINUM_CONCILIADOR.nombrePeriodo(d,d.semana))+'.</b> '+boton('Ir a guardar el reporte NOI','noi-pasado')+'</div>':'')+'</div>':''}
   ${resumen(d)}<p id="cs-actualizando" class="fhint" role="status"></p><div id="cs-alertas"></div>
   <details id="cs-datos" ${noActual?'open':''}><summary>Trabajadores, comprobantes y cheques · ${periodoBreve(d.semana)}</summary><div class="cg-toolbar">${[['PERSONAS','Por trabajador'],['COMPROBANTES','Globales e individuales'],['CHEQUES','Cheques y entrega']].map(([t,n])=>boton(n,'tipo',`data-tipo="${t}"`)).join('')}<input id="cs-q" value="${esc(local.q)}" placeholder="Buscar número, nombre, contratista o folio…" aria-label="Buscar en la semana"></div><div id="cs-registros" class="cs-registros"></div></details>
   <section id="cs-stepper">${d.detalle?'':'<div class="cs-historico">Esta semana aún no tiene fotografía de cierre. Sus comprobantes y cheques se pueden consultar arriba.</div>'+(!d.solo_lectura&&puedeEditarTrabajador()?boton('Crear fotografía de esta semana'+(window.PLATINUM_CONCILIADOR.periodicidadCentro?.()?' · '+window.PLATINUM_CONCILIADOR.periodicidadCentro():''),'nueva')+(window.PLATINUM_CONCILIADOR.periodicidadCentro?.()?' '+boton('Otra periodicidad u observaciones','nueva-opciones'):'')+' <button type="button" class="btn" title="Si NOI trae números o sueldos distintos a los de las fichas, corrígelos antes de la fotografía" onclick="openVerificadorNOI()">Antes: verificar números vs NOI</button>':'')}</section></section><section id="cs-gestion" role="tabpanel" aria-labelledby="cs-tab-cheques" ${tab!=='cheques'?'hidden':''}><div id="cs-cheques"></div></section>`;
  if(window.PLATINUM_RECORRIDO?.coincide(d))node.querySelector('.cs-cabecera').insertAdjacentHTML('beforeend','<button class="btn" type="button" onclick="PLATINUM_RECORRIDO.abrir()">Volver a preparación</button>');
  node.onclick=e=>{const b=e.target.closest('[data-cs]');if(b)seguro(()=>accion(b))();};
  $s('semana').onchange=e=>seguro(()=>cargar(Number(e.target.value),null,null,false,true))();
  if($s('periodo'))$s('periodo').onchange=e=>seguro(()=>cargar(d.semana,e.target.value,null,false,true))();
  $s('q').oninput=e=>{local.q=e.target.value;registros(d);};alertas(d);registros(d);
  $s('tabs').onkeydown=e=>{const keys=['ArrowLeft','ArrowRight','Home','End'];if(!keys.includes(e.key))return;e.preventDefault();const t=e.key==='Home'?'flujo':e.key==='End'?'cheques':tab==='flujo'?'cheques':'flujo';seleccionarTab(t);$s('tab-'+t).focus();};
  if(tab==='cheques')montarCheques();
  if(typeof renderCrumbs==='function')renderCrumbs();
 }
 /* Primero lo que se puede hacer con esta semana; después el alcance de la consulta. */
 function avisoSemana(d){
  const c=d.detalle?.cierre,seg=window.PLATINUM_CONCILIADOR.seguimiento?.(d),cor=window.PLATINUM_CONCILIADOR.correccion?.(d),n=d.expediente?.resumen?.noi;
  if(cor?.abierta&&(!n?.cero||cor.cambio))return'<div id="cs-seguimiento" style="margin-bottom:8px"><b>'+esc(window.PLATINUM_CONCILIADOR.nombrePeriodo(d,d.semana))+' terminó sin autorizarse y todavía se puede corregir.</b> '+(!n?.guardado?'Falta guardar su reporte NOI.':Number(n.diferencias)>0?'Tiene '+n.diferencias+' diferencia(s) con NOI.':'Algo cambió después de su fotografía.')+' '+boton('Ir al paso 1 · corregir','noi-pasado')+'</div>';
  if(seg&&['BORRADOR','REVISADO'].includes(c.estado))return'<div id="cs-seguimiento" style="margin-bottom:8px"><b>'+esc(window.PLATINUM_CONCILIADOR.nombrePeriodo(d,d.semana))+' terminó sin autorizarse.</b> '+(seg.autorizar?'Autorízala para poder timbrar y marcarla pagada.':'Falta que la autorice una persona con acceso total; después se timbra y se marca pagada.')+' Los importes no cambian. '+boton('Ir al paso 1 · autorizar','noi-pasado')+'</div>';
  if(seg)return'<div id="cs-seguimiento" style="margin-bottom:8px"><b>'+esc(window.PLATINUM_CONCILIADOR.nombrePeriodo(d,d.semana))+' quedó '+esc(c.estado)+': aún puedes terminarla.</b> Verifica recibos, marca timbrado, vincula pagos'+(seg.pagar?' y márcala pagada':'')+'. Los importes no cambian. '+boton('Ir al paso 3 · timbrados y pagos','terminar')+'</div>';
  if(d.modo==='HISTORICO'&&['BORRADOR','REVISADO'].includes(c?.estado))return'<b>Sólo lectura.</b> Esta semana quedó sin autorizar ('+esc(c.estado)+'). La corrige quien captura y la autoriza quien tiene acceso total; tu cuenta es de consulta. ';
  return'<b>Sólo lectura.</b> ';
 }
 function herramientas(d){return`<details class="cs-menu"><summary class="btn">🧰 Herramientas de Pago</summary><div class="cs-menu-lista">${boton('Control de folios y saltos','folios','',d.solo_lectura)}${boton('Reuniones de entrega','reuniones','',d.solo_lectura)}${boton('Chequeras de 50 · liberación y legajos','chequeras')}${boton('Cheques por semana','bloques','',d.solo_lectura)}${boton('Legajos para entrega','legajos')}${boton('Exportar cheques de '+periodoBreve(d.semana),'exportar-cheques')}${boton('Exportar resumen de '+periodoBreve(d.semana),'exportar-resumen')}${!d.solo_lectura?(typeof puedeCrearCheque==='function'&&!puedeCrearCheque()?'':boton('Nuevo cheque','nuevo-cheque'))+boton('Importar comprobante de finiquito','transferencia'):''}<small>Las herramientas de modificación sólo están disponibles en el contexto actual; conservan sus permisos.</small></div></details>`;}
 function resumen(d){const pendientes=d.cheques.filter(q=>q.estatus==='PENDIENTE').length,rechazos=d.transferencias.filter(p=>p.estado==='RECHAZADO'&&!p.repetido).length;return`<div class="stats" style="margin:12px 0"><div class="stat"><div class="n">${d.personas.length}</div><div class="l">Trabajadores con registros en ${periodoBreve(d.semana)}</div></div><div id="cs-rechazadas" class="stat ${rechazos?'r':'g'}"><div class="n">${rechazos}</div><div class="l">Transferencias rechazadas</div></div><div class="stat ${pendientes?'a':'g'}"><div class="n">${pendientes}</div><div class="l">Cheques pendientes de expedir</div></div><div class="stat"><div class="n">${d.cheques.filter(q=>q.estatus==='EXPEDIDO').length}</div><div class="l">Expedidos · entrega por confirmar</div></div></div>`;}
 /* Antes de pagar nadie tiene comprobante: esos avisos van en un renglón cerrado para no tapar los pasos ni a los que sí piden
    atención. En cuanto hay un pago o un cheque expedido, o si el periodo ya terminó, cada saldo pendiente vuelve a la lista. */
 function sinPagarTodavia(d){return d.modo==='ACTUAL'&&!d.transferencias.some(p=>p.estado==='EXITOSO'&&!p.repetido)&&!d.cheques.some(q=>!['PENDIENTE','CANCELADO'].includes(q.estatus));}
 function alertas(d){
  const normales=sinPagarTodavia(d)?d.alertas.filter(a=>a.tipo==='SALDO_PENDIENTE'&&a.severidad!=='ROJO'):[],avisos=d.alertas.filter(a=>!normales.includes(a)),n=new Set(normales.map(a=>a.trabajador_id||a.numero)).size;
  $s('alertas').innerHTML=(d.alertas.length&&!avisos.length?'':avisosHTML(avisos))+(n?`<details id="cs-sin-comprobante"><summary>${n===1?'1 persona sin comprobante todavía':n+' personas sin comprobante todavía'}: es normal antes de pagar</summary>${tablaAvisos(normales)}</details>`:'');
 }
 const tablaAvisos=xs=>`<div class="cs-registros" style="max-height:28vh">${tabla(['No. / trabajador','Importe','Situación'],xs.map(a=>`<tr><td>#${esc(a.numero??'—')} ${esc(a.nombre)}</td><td>$${money(a.importe)}</td><td><span class="cs-badge ${a.severidad==='ROJO'?'cs-rojo':''}">${esc(globalThis.avisoClaro?.(a.descripcion)??a.descripcion)}</span>${a.archivo_bancario_id?boton('Retomar conciliación bancaria','retomar-banco',`data-id="${a.archivo_bancario_id}"`):''}</td></tr>`))}</div>`;
 const avisosHTML=xs=>xs.length?`<details open><summary><span class="cs-badge ${xs.some(a=>a.severidad==='ROJO')?'cs-rojo':''}">${xs.length} aviso(s) de este periodo requieren revisión</span></summary>${tablaAvisos(xs)}</details>`:'<p class="fhint">No se detectaron rechazos, pendientes ni saldos faltantes en las fuentes consultadas. Una semana sin base no se certifica como pagada.</p>';
 function registros(d){
  const q=local.q.trim().toLocaleUpperCase('es-MX'),filter=r=>!q||Object.values(r).filter(x=>typeof x!=='object').join(' ').toLocaleUpperCase('es-MX').includes(q);
  let h,rows;
  if(local.tipo==='CHEQUES'){h=['No. / trabajador','Concepto','Importe','Número / consecutivo','Estatus','Acción'];rows=d.cheques.filter(filter).map(c=>`<tr><td>#${esc(c.no_trab??'—')} ${esc(c.nombre)}</td><td>${esc(c.tipo_pago)}</td><td>$${money(c.importe)}</td><td>${esc(c.num_cheque||'Sin número')} / ${esc(c.consecutivo||'Sin consecutivo')}</td><td>${esc(c.estatus)}</td><td>${boton(d.solo_lectura?'Ver detalle':'Abrir captura','cheque',`data-id="${c.id}"`)}</td></tr>`);}
  else if(local.tipo==='COMPROBANTES'){h=['No. / trabajador','Fecha / origen','Importe','Banco / cuenta','Folio','Estado','Original'];rows=d.transferencias.filter(filter).map(p=>`<tr><td>#${esc(p.numero??'—')} ${esc(p.nombre||p.titular)}</td><td>${esc(fechaClara(p.fecha||'Sin fecha'))}<br>${esc(textoEstado(p.clase))}</td><td>$${money(p.importe)}</td><td>${esc(p.banco)} · ${esc(p.cuenta||'—')}</td><td>${esc(p.folio||'Sin folio')}</td><td>${esc(textoEstado(p.estado))}${(p.resoluciones||[]).map(r=>'<br>'+esc([textoEstado(r.estado),globalThis.explicacionBanco?.(r)??r.resultado?.explicacion].filter(Boolean).join(' · '))).join('')}${p.repetido?' · evidencia repetida':''}</td><td>${p.archivo?boton('Abrir PDF','pdf',`data-id="${p.id}"`):'Sin original archivado<br>'}${window.PLATINUM_PAGO_CORREGIR&&puedeEditarTrabajador()&&p.medio!=='CHEQUE'?boton('Corregir persona o semana…','corregir-pago',`data-id="${p.id}"`):''}</td></tr>`);}
  else{h=['No. / trabajador','Contratista','Fuente / esperado','Transferencia','Cheque físico','Saldo','Situación'];rows=d.personas.filter(filter).map(p=>`<tr><td>#${esc(p.numero??'—')} ${esc(p.nombre)}</td><td>${esc(p.contratista)}</td><td>${esc(textoEstado(p.fuente))}<br>${p.esperado==null?'Por verificar':'$'+money(p.esperado)}</td><td>$${money(p.banco)}</td><td>$${money(p.cheque)}</td><td>${p.saldo==null?'Sin base':'$'+money(p.saldo)}</td><td>${esc(textoEstado(p.estado))}${p.cheques_pendientes?' · cheque sin expedir':''}${p.por_entregar?' · entrega pendiente':''}</td></tr>`);}
  $s('registros').innerHTML=tabla(h,rows);
 }
 async function accion(b){
  const d=actual(),a=b.dataset.cs;
  if(a==='tab')return seleccionarTab(b.dataset.tab);
  if(a==='importar-bancos')return openImportPago({obra_id:d.obra_id,semana:d.semana,periodicidad:d.detalle?.cierre?.periodo});
  if(a==='importar-recibos')return importarRecibos(d);
  if(a==='noi-pasado'){$s('stepper')?.querySelector('[data-cg="paso"][data-paso="1"]:not([aria-current])')?.click();$s('stepper')?.scrollIntoView?.({behavior:'smooth',block:'start'});return;}
  if(a==='terminar'){$s('stepper')?.querySelector('[data-cg="paso"][data-paso="3"]:not([aria-current])')?.click();$s('stepper')?.scrollIntoView?.({behavior:'smooth',block:'start'});return;}
  if(a==='recargar')return cargar(d.semana,d.detalle?.cierre.id||null);
  if(a==='tipo'){local.tipo=b.dataset.tipo;return registros(d);}
  if(a==='retomar-banco')return openImportPago({obra_id:d.obra_id,semana:d.semana,archivo_id:b.dataset.id});if(a==='pdf'){const p=d.transferencias.find(p=>p.id===b.dataset.id);if(p?.archivo)return PLATINUM_CONCILIADOR.archivoBancario(p.archivo);return;}
  if(a==='corregir-pago')return PLATINUM_PAGO_CORREGIR.abrir(b.dataset.id,()=>cargar(d.semana,d.detalle?.cierre.id||null));
  if(a==='exportar-cheques')return exportCheques(d.cheques);
  if(a==='exportar-resumen')return ctrlExportar('CONCILIACIÓN · S'+d.semana,['NO.','TRABAJADOR','CONTRATISTA','ESPERADO','BANCO','CHEQUE','SALDO','ESTADO'],d.personas.map(p=>[p.numero,p.nombre,p.contratista,p.esperado,p.banco,p.cheque,p.saldo,p.estado]),'CONCILIACION_S'+d.semana,'CONCILIACION');
  if(a==='chequeras')return openChequerasFisicas();if(a==='legajos')return openLegajos();
  if(a==='cheque'&&d.solo_lectura){const c=d.cheques.find(c=>c.id===b.dataset.id);if(!c)return;return modal(`<div class="m-head"><h2>Cheque · consulta ${periodoBreve(d.semana)}</h2><button class="x" onclick="closeModal()">×</button></div><div class="m-body">${tabla(['Campo','Dato'],[['Trabajador',c.nombre],['Importe','$'+money(c.importe)],['Número',c.num_cheque||'Sin número'],['Consecutivo',c.consecutivo||'Sin consecutivo'],['Estatus',c.estatus]].map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+esc(v)+'</td></tr>'))}</div>`,'md');}
  if(d.solo_lectura)throw Error('Esta semana es de consulta; vuelve a la semana actual para abrir herramientas de modificación');
  if(a==='folios')return openControlFolios();if(a==='reuniones')return openReunionesEntrega();if(a==='bloques')return openBloques();
  if(a==='nuevo-cheque')return openChequeForm(null);if(a==='transferencia')return openFiniquitoTransferenciaAdmin('',d.semana);
  if(a==='nueva'&&PLATINUM_CONCILIADOR.periodicidadCentro?.())return unaVez(b,()=>PLATINUM_FLOWS.crearCierre({semana:PLATINUM_CONCILIADOR.semanaFotografia(d.semana),periodo:PLATINUM_CONCILIADOR.periodicidadCentro()}));
  if(a==='nueva'||a==='nueva-opciones')return PLATINUM_CONCILIADOR.nueva(PLATINUM_CONCILIADOR.semanaFotografia(d.semana));
  if(a==='cheque'){const c=d.cheques.find(c=>c.id===b.dataset.id);if(!c)return;const idx=CHEQUES.findIndex(q=>q.id===c.id);if(idx<0)CHEQUES.push(c);else CHEQUES[idx]=c;return openChequeForm(c.id);}
 }
 function seleccionarTab(t){if(!['flujo','cheques'].includes(t))return;tab=t;sincronizarPresentacion();for(const k of ['flujo','cheques']){const b=$s('tab-'+k);b.setAttribute('aria-selected',String(k===t));b.tabIndex=k===t?0:-1;}$s('flujo').hidden=t!=='flujo';$s('gestion').hidden=t!=='cheques';if(typeof renderCrumbs==='function')renderCrumbs();if(typeof guardarLugar==='function')guardarLugar();if(t==='cheques')return montarListaCheques();else{window.PLATINUM_GESTION_CHEQUES?.ocultar?.();return montar();}}
 function abrirPestana(t){
  if(!OBRA)return;
  if(VIEW==='conciliador'&&$s('tab-'+t))return seleccionarTab(t);
  tab=t;
  if(VIEW!=='conciliador')return setView('conciliador');
  return montar();
 }
 function programarDerivados(){
  if(VIEW!=='conciliador'||tab!=='flujo')return;const ahora=Date.now();if(!temporizador)primerAviso=ahora;clearTimeout(temporizador);
  const centro=OBRA?.id,user=USER?.id,espera=Math.max(0,Math.min(ESPERA_AVISOS,primerAviso+ESPERA_MAXIMA-ahora));
  temporizador=setTimeout(()=>{temporizador=null;if(OBRA?.id===centro&&USER?.id===user&&VIEW==='conciliador'&&tab==='flujo')seguro(()=>montar(true))();},espera);
 }
 function invalidarDerivados(){service.invalidarCache();if(VIEW!=='conciliador')return;derivados++;programarDerivados();}
 function salir(){if(temporizador){clearTimeout(temporizador);temporizador=null;}turnoLista++;listaCheques=null;centroLista=null;derivados=0;leidos=0;tab='flujo';sincronizarPresentacion();window.PLATINUM_GESTION_CHEQUES?.salir();service.invalidar();window.PLATINUM_CONCILIADOR.desmontar();ultimo=null;firma=null;}
 window.PLATINUM_CONCILIADOR_SEMANAL=Object.freeze({invalidarDerivados,invalidarCache:()=>service.invalidarCache(),montar:seguro(()=>montar()),abrir:seguro(abrir),cierre:seguro((id,paso)=>abrir(paso??null,null,id)),salir,refrescar:seguro(()=>{const d=actual();return cargar(d.semana,d.detalle?.cierre.id||null);}),estado:()=>service.estado(),cheques:seguro(()=>abrirPestana('cheques')),flujo:seguro(()=>abrirPestana('flujo')),pestana:()=>tab});
})();
