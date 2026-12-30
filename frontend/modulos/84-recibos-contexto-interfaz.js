/* Superficie única del archivo fiscal: el cierre es un vínculo posterior opcional. */
(function(root){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??'');
 let vista=null,secuencia=0;
 const recuperacionTexto=r=>`Evidencia fiscal del periodo: ${r.procesados} de ${r.total}${r.en_curso?' en curso':''} · ${r.verificados} XML verificados · ${r.revalidados} originales revalidados · ${r.releidos} originales releídos (sin timbre o lectura interrumpida)${r.pendientes.length?' · '+r.pendientes.length+' sin resolver':''}`;
 // Avance total de la carga: cuántos van, cómo quedaron y qué falta si se detuvo.
 const cargaTexto=c=>`${c.en_curso?(c.deteniendo?'Deteniendo; termina los que ya empezaron':c.esperando?'Repitiendo la lectura visual de '+c.esperando+' que coincidieron con una pausa del servicio':'Leyendo'):c.detenida?'Carga detenida':'Carga terminada'} · ${c.procesados} de ${c.total} · ${c.listos} listos o registrados · ${c.revisar} por revisar${c.fallidos?' · '+c.fallidos+' no se completaron':''}${c.repetidos?' · '+c.repetidos+' repetidos en la selección':''}${!c.en_curso&&c.sin_subir?' · '+c.sin_subir+' no se subieron: vuelve a seleccionarlos (los que ya están no se duplican)':''}`;
 const CATEGORIAS={LECTURA:'Pendientes de lectura',DISCREPANCIA:'Con discrepancias',ERROR:'Con error',DUPLICADO:'Duplicados'},
  RESULTADO={CONFIRMADO:'Confirmado',YA_EXISTENTE:'Ya existente',FALLIDO:'Fallido',PENDIENTE:'Pendiente',PROCESANDO:'Procesando'};
 const totalesTexto=t=>`Confirmados ${t.CONFIRMADO} · ya existentes ${t.YA_EXISTENTE} · fallidos ${t.FALLIDO} · pendientes ${t.PENDIENTE}`;
 function resumenTexto(r){
  return `Se confirmará el registro documental de ${r.listos.length} original(es) listos (${r.cfdi} CFDI; PDF y XML del mismo UUID son dos originales de un solo comprobante fiscal: cada uno queda en su apartado de la ficha y el importe cuenta una vez).`+
   (r.omitidos?`\nExcluidos por ti: ${r.omitidos}.`:'')+Object.entries(CATEGORIAS).map(([k,t])=>r.excluidos[k].length?`\n${t} (no se incluyen): ${r.excluidos[k].length}`:'').join('')+
   '\nCada registro conserva sus validaciones de identidad, emisor, periodo, importe, documento y permisos. No autoriza nómina, no timbra y no registra pagos.\n¿Continuar sin preguntar por cada fila?';
 }
 const etiquetas={VALIDO:'Identidad y periodo listos para confirmar',REVISAR:'Revisión pendiente',CONFLICTO:'Lectura o vínculo pendiente',ARCHIVADO:'Registrado · evidencia fiscal pendiente',VERIFICADO:'Timbrado verificado · cotejo y pago separados',RECIBIENDO:'Recibiendo original',PENDIENTE:'Lectura pendiente',FALLO:'No se completó',VINCULADO:'Vínculo documental registrado',VINCULO_PROPUESTO:'Compatible con la fotografía'};
 const CAMPO={rfc:'RFC del trabajador',rfc_emisor:'RFC de la empresa',curp:'CURP',nss:'NSS',cfdi_uuid:'Folio fiscal (UUID)',neto:'Neto',periodo:'Fechas del periodo',periodo_inicio:'Desde',periodo_fin:'Hasta'},campo=k=>CAMPO[k]||k,
  legible=t=>textoError(String(t??'')).replace(/(^|· )(rfc_emisor|rfc|curp|nss|cfdi_uuid|neto|periodo): /g,(m,a,k)=>a+campo(k)+': ');
 /* Datos que faltan: se confirma lo que sí está impreso; lo dañado se corrige viendo el original (nunca se ofrece un botón que va a fallar). */
 function pendientesLectura(f){
  const C=root.PLATINUM_CAMPOS_RECIBO,lector=root.PLATINUM_RESPALDO_RECIBO,ps=f.lectura?.pendientes||[];if(!ps.length)return '';
  const conImagen=!!f.imagen_recuperacion?.blob&&!!f.region_recuperacion_id,salida=conImagen?'Corrígelo abajo, en «Corregir con el original a la vista».':'Pulsa «Releer original» para recuperar su imagen y corregirlo, o sube el XML del mismo recibo.';
  return `<div data-rl-pendientes="${esc(f.id)}">${ps.map((p,k)=>{
   const op=p.region?[]:C.regiones(f.lectura,p.campo);
   if(p.region&&(!C.utilizable||C.utilizable(p.region,lector)))return `<p><b>${esc(campo(p.campo))}</b> · leído en la página ${esc(p.region.pagina)}: <code>${esc(p.region.valor)}</code> <button class="btn" data-rl="literal" data-id="${esc(f.id)}" data-k="${k}">Confirmar este valor</button></p>`;
   if(p.region)return `<p class="fhint"><b>${esc(campo(p.campo))}</b> · el texto impreso está dañado (<code>${esc(p.region.valor)}</code>). ${salida}</p>`;
   if(op.length)return `<details data-rl-abierto="${esc(f.id)}-region-${k}"><summary>${esc(campo(p.campo))} · elegir el valor en el original</summary><p>Abre el original y elige el renglón donde aparece.</p><select data-rl-region="${esc(f.id)}-${k}">${op.map((r,j)=>`<option value="${j}">Página ${esc(r.pagina)} · ${esc(r.texto_original)}</option>`).join('')}</select> <button class="btn" data-rl="region" data-id="${esc(f.id)}" data-k="${k}">Usar este valor</button></details>`;
   return `<p class="fhint"><b>${esc(campo(p.campo))}</b> · no aparece legible en el original. ${salida}</p>`;
  }).join('')}</div>`;
 }
 function panelVisual(f){
  if(!f.imagen_recuperacion?.blob)return '';
  f.imagen_url??=URL.createObjectURL(f.imagen_recuperacion.blob);
  return `<details data-rl-abierto="${esc(f.id)}-imagen"><summary>Corregir con el original a la vista</summary><img src="${esc(f.imagen_url)}" alt="Región real del recibo para cotejo" style="max-width:min(100%,70vw);max-height:420px;object-fit:contain"><p>Escribe sólo lo que puedas ver. Se guarda quién lo confirmó y se vuelve a cotejar con la ficha, el periodo y los importes. No cambia la ficha del trabajador.</p>
   ${f.region_recuperacion_id?`${f.propuestas_visuales?.length?`<button class="btn" data-rl="confirmar-visual" data-id="${esc(f.id)}">Confirmar lectura de esta imagen</button>`:''}
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">${(f.campos_recuperacion||[]).map(k=>`<label style="display:block">${esc(campo(k))}<input data-rl-visual="${esc(f.id)}" data-campo="${esc(k)}" maxlength="110" ${k.startsWith('periodo_')?'type="date"':k==='neto'?'inputmode="decimal" placeholder="0.00"':''}></label>`).join('')}</div>
     <button class="btn" data-rl="transcribir-visual" data-id="${esc(f.id)}" style="margin-top:8px">Guardar la corrección</button>`:'<p>La imagen no pudo archivarse o autorizarse. Reintenta la lectura antes de confirmar una corrección.</p>'}</details>`;
 }
 async function abrir(opciones={}){
  if(vista?.servicio.ocupado()){toast('Termina la carga en curso antes de cambiar de periodo.','err');return;}
  if(root.PLATINUM_CONCILIADOR?.estaCapturando()){toast('Termina la captura en curso del Conciliador.','err');return;}
  if(!USER||!OBRA)return;vista?.servicio.cerrar();
  const inicial=OBRAS.find(o=>o.id===opciones.obra_id)||OBRA,uid=USER.id,id='recibo-libre-'+(++secuencia);
  const empresa=o=>String(o.empresa_codigo||empresaDeObra(o)||'');
  // Desde la baja: abre el centro de la ficha (su razón social) en el periodo que contiene la fecha del pago anterior.
  const fechaInicial=/^\d{4}-\d{2}-\d{2}$/.test(opciones.fecha||'')?opciones.fecha:null;
  const semanaFecha=()=>{try{const suyo=opciones.trabajador_id&&root.PLATINUM_PERIODOS?.propio?.(inicial.id,opciones.trabajador_id,{fecha:fechaInicial});if(suyo)return suyo.semana;const n=isoWeekDe(inicial,new Date(fechaInicial+'T12:00'));return n>0?n:null;}catch(e){return null;}};
  const semanaInicial=Number(opciones.semana)||(fechaInicial&&semanaFecha())||semObra();
  // El año sale de la semana (la numeración sigue corriendo: 53, 54, 55…); no hay que adivinarlo ni escribir el anterior.
  const anioInicial=Number(opciones.anio)||(opciones.periodicidad!=='QUINCENAL'&&!root.PLATINUM_PERIODOS?.estricto(inicial)&&semanaInicial>0?ejercicioSemana(inicial,semanaInicial):fechaInicial?Number(fechaInicial.slice(0,4)):new Date().getFullYear());
  modal(`<section id="${id}" style="display:flex;flex:1;flex-direction:column;min-height:0;overflow:hidden">
   <div class="m-head"><h2>Recibos PDF y XML · archivo por periodo</h2><button class="x" data-rl="cerrar" aria-label="Cerrar">×</button></div>
   <div class="m-body" style="min-height:0;overflow:auto">${opciones.volver==='baja'?`<p class="fhint" data-rl-desde-baja role="note"><b>Desde la baja:</b> ${esc(opciones.aviso||'Archiva y verifica el XML timbrado del pago anterior; después pulsa «Volver» para recalcular la baja.')}</p>`:''}<p>Archiva y revisa recibos actuales o históricos, incluso sin fotografía. Este proceso no autoriza nómina ni registra pagos.</p>
    <div class="grid" data-rl-contexto style="grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px">
     <label>Empresa<select data-rl-empresa>${[...new Set(OBRAS.map(empresa))].map(e=>`<option value="${esc(e)}" ${e===empresa(inicial)?'selected':''}>${esc(EMPRESAS[e]?.corto||e)}</option>`).join('')}</select></label>
     <label>Centro<select data-rl-obra></select></label><label>Año<input type="number" min="2020" max="2100" data-rl-anio value="${anioInicial}"></label>
     <label>Periodicidad<select data-rl-per><option value="SEMANAL" ${opciones.periodicidad!=='QUINCENAL'?'selected':''}>Semanal</option><option value="QUINCENAL" ${opciones.periodicidad==='QUINCENAL'?'selected':''}>Quincenal</option></select></label>
     <label data-rl-semana-label>Semana<input data-rl-semana type="number" min="1" value="${semanaInicial}"></label>
     <label data-rl-mes-label hidden>Mes<input data-rl-mes type="number" min="1" max="12" value="${Number(opciones.mes)||new Date().getMonth()+1}"></label>
     <label data-rl-quin-label hidden>Quincena<select data-rl-quin><option value="1" ${Number(opciones.quincena)!==2?'selected':''}>Primera</option><option value="2" ${Number(opciones.quincena)===2?'selected':''}>Segunda</option></select></label>
     <label data-rl-cal-label hidden>Calendario NOI<select data-rl-cal></select></label>
    </div><button class="btn" data-rl="contexto" style="margin:10px 0">Ver los recibos de este periodo</button> <button class="btn" data-rl="verificacion">Verificar pendientes del centro</button>
    <details data-rl-cal-nuevo ${opciones.calendario?'open':''}><summary>Calendario NOI · agregar periodos</summary>
     <div data-rl-siguientes hidden style="border:1px solid var(--border);border-radius:8px;padding:10px;margin:8px 0"><p><b>Agregar los siguientes periodos.</b> Continúan la numeración que ya sigue este centro; revisa la lista contra tu calendario antes de agregarlos.</p>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));align-items:end"><label>Cuántos<select data-rl-cuantos><option>8</option><option>12</option><option selected>24</option><option>52</option></select></label>
      <button class="btn" data-rl="ver-siguientes">Ver los siguientes periodos</button></div><div data-rl-siguientes-lista></div></div>
     <p><b>Incorporar un solo periodo</b></p>
     <p>Conserva el número y las fechas del reporte NOI. No uses el folio fiscal ni la fecha de timbrado como número de periodo.</p>
     <div class="grid"><label>Número NOI<input data-rl-noi type="number" min="1" max="999"></label><label>Desde<input data-rl-desde type="date"></label><label>Hasta<input data-rl-hasta type="date"></label>
     <label>Número interno (opcional)<input data-rl-clave type="number" min="1" placeholder="Se asigna solo"></label><label>Reporte o confirmación que acredita las fechas<input data-rl-fuente maxlength="240"></label></div>
     <p class="fhint">El número interno es con el que se guardan cheques, pagos y cierres. Déjalo vacío: la plataforma asigna el que corresponde a las fechas y te lo muestra antes de guardar. La incorporación no renumera pagos ni cambia fotografías. Los periodos extraordinarios se documentan aparte.</p>
     <p class="fhint" data-rl-cal-sugerencia aria-live="polite"></p>
     <button class="btn" data-rl="incorporar-periodo">Revisar e incorporar periodo</button>
    </details>
    <p data-rl-fechas class="fhint"></p><p data-rl-mensaje role="status" aria-live="polite">Preparando contexto…</p>
    <div data-rl-entrada></div><div data-rl-lista></div>
   </div><div class="m-foot"><button class="btn" data-rl="cerrar">${opciones.volver?'Volver':'Cerrar'}</button><button class="btn" data-rl="bancos">Importar pagos bancarios</button><button class="btn" data-rl="fotografia">Archivo por fotografía</button></div></section>`,'xl');
  const host=$(id),q=s=>host.querySelector(s),v={host,opciones,usuario:uid,sucio:false,pagina:0,ocupado:false,excluir:new Set()};vista=v;
  const actual=()=>vista===v&&USER?.id===uid&&host.isConnected;
  const mensaje=t=>{if(actual())q('[data-rl-mensaje]').textContent=textoError(t);};
  const ctx=()=>({empresa_codigo:q('[data-rl-empresa]').value,anio:Number(q('[data-rl-anio]').value),periodicidad:q('[data-rl-per]').value,
   semana:q('[data-rl-per]').value==='SEMANAL'?Number(q('[data-rl-semana]').value):null,mes:q('[data-rl-per]').value==='QUINCENAL'?Number(q('[data-rl-mes]').value):null,quincena:q('[data-rl-per]').value==='QUINCENAL'?Number(q('[data-rl-quin]').value):null,
   ...(q('[data-rl-cal]').value?{periodo_id:q('[data-rl-cal]').value}:{})});
  let secCalendario=0;
  /* El año sigue a la semana capturada; en centros con calendario documentado lo define el periodo elegido. */
  function anioDeSemana(){const o=OBRAS.find(o=>o.id===q('[data-rl-obra]').value),n=Number(q('[data-rl-semana]').value);if(o&&q('[data-rl-per]').value==='SEMANAL'&&!root.PLATINUM_PERIODOS?.estricto(o)&&semanaValida(n))q('[data-rl-anio]').value=ejercicioSemana(o,n);}
  function seleccionarPeriodo(p){if(!p)return;q('[data-rl-semana]').value=p.semana;if(p.mes)q('[data-rl-mes]').value=p.mes;if(p.quincena)q('[data-rl-quin]').value=p.quincena;}
  async function catalogo(preferido=null){
   const api=root.PLATINUM_PERIODOS;if(!api)return;const g=++secCalendario,o=OBRAS.find(o=>o.id===q('[data-rl-obra]').value),anio=Number(q('[data-rl-anio]').value);let per=q('[data-rl-per]').value;
   q('[data-rl-cal]').innerHTML='';q('[data-rl-cal-label]').hidden=!api.estricto(o);
   const d=await api.cargar(o.id);if(!actual()||g!==secCalendario)return;
   q('[data-rl-cal-nuevo]').hidden=d.escritura===false; // quien sólo consulta no incorpora periodos
   if(q('[data-rl-siguientes]')){q('[data-rl-siguientes]').hidden=!(d.escritura&&d.periodos.some(p=>p.numero_noi!=null&&p.clase==='ORDINARIO'&&(api.estricto(o)||p.periodicidad==='QUINCENAL')));q('[data-rl-siguientes-lista]').innerHTML='';v.siguientes=null;}
   const disponibles=[...new Set(d.periodos.filter(p=>p.anio===anio).map(p=>p.periodicidad))];if(api.estricto(o)&&!disponibles.includes(per)&&disponibles.length===1){per=disponibles[0];q('[data-rl-per]').value=per;periodos();}
   const ps=d.periodos.filter(p=>p.anio===anio&&p.periodicidad===per),p=ps.find(p=>p.periodo_id===preferido)||ps.find(p=>o.id===inicial.id&&fechaInicial&&p.desde<=fechaInicial&&p.hasta>=fechaInicial)||ps.find(p=>o.id===inicial.id&&p.semana===Number(opciones.semana))||ps.find(p=>o.id===inicial.id&&p.numero_noi===Number(opciones.semana))||ps.find(p=>p.desde<=today()&&p.hasta>=today());
   q('[data-rl-cal]').innerHTML='<option value="">Selecciona un periodo documentado</option>'+ps.map(p=>`<option value="${esc(p.periodo_id)}">${esc(api.etiqueta(o,p))}</option>`).join('');
   q('[data-rl-cal]').value=p?.periodo_id||'';if(api.estricto(o)){seleccionarPeriodo(p);if(!p)q('[data-rl-semana]').value='';}
   q('[data-rl-semana]').disabled=api.estricto(o);q('[data-rl-mes]').disabled=api.estricto(o);q('[data-rl-quin]').disabled=api.estricto(o);
   // Siguiente nómina del centro (numeración consecutiva desde su inicio): sólo prellena campos vacíos; la referencia y la
   // confirmación siguen siendo del operador.
   const sig=api.estricto(o)&&api.propuesta?api.propuesta(o.id,{periodicidad:per,anio}):null,vacio=s=>q(s)&&!q(s).value;
   if(sig&&vacio('[data-rl-noi]')&&vacio('[data-rl-desde]')&&vacio('[data-rl-hasta]')){
    if(sig.numero_noi)q('[data-rl-noi]').value=sig.numero_noi;q('[data-rl-desde]').value=sig.desde;q('[data-rl-hasta]').value=sig.hasta;if(sig.clave_operativa&&vacio('[data-rl-clave]'))q('[data-rl-clave]').value=sig.clave_operativa;
    const h=q('[data-rl-cal-sugerencia]');if(h)h.textContent=`Siguiente nómina propuesta: ${sig.numero_noi?'NOI '+sig.numero_noi:'número NOI por confirmar (cambio de ejercicio)'} · ${fechaClara(sig.desde)} al ${fechaClara(sig.hasta)}, consecutiva a ${api.rotulo(sig.anterior)} (${fechaClara(sig.anterior.desde)} al ${fechaClara(sig.anterior.hasta)}). Verifica con el reporte NOI antes de incorporar.`;
   }
  }
  function centros(preferido){q('[data-rl-obra]').innerHTML=OBRAS.filter(o=>empresa(o)===q('[data-rl-empresa]').value).map(o=>`<option value="${esc(o.id)}" ${o.id===preferido?'selected':''}>${esc(o.nombre)}</option>`).join('');}
  function periodos(){const quin=q('[data-rl-per]').value==='QUINCENAL';q('[data-rl-semana-label]').hidden=quin;q('[data-rl-mes-label]').hidden=!quin;q('[data-rl-quin-label]').hidden=!quin;}
  centros(inicial.id);periodos();
  v.servicio=root.PLATINUM_RECIBOS_CONTEXTO.crear({vigente:actual,rpc:(...a)=>sb.rpc(...a),get storage(){return sb.storage;},hash:sha256Hex,
   leer:f=>root.PLATINUM_ARCHIVO_RECIBOS.leerArchivo(f,{sinTimbreNetoCero:true}),actualizar:root.PLATINUM_ARCHIVO_RECIBOS.actualizarDatos,archivo:(b,n)=>new File([b],n,{type:b.type}),
   vision:body=>sb.functions.invoke('gemini-extract',{body}),
   verificar:body=>sb.functions.invoke('lectura-documental',{body}),fragmento:(body,signal)=>sb.functions.invoke('gemini-extract',{body,signal}),usuario:()=>uid,
   incorporar:(f,x)=>{root.PLATINUM_CAMPOS_RECIBO.incorporar(f.lectura,x,root.PLATINUM_RESPALDO_RECIBO);root.PLATINUM_ARCHIVO_RECIBOS.actualizarDatos(f);},
   cambio:(s,busy)=>{v.ocupado=busy;if(actual())pintar(s);}});
  // Al redibujar se conservan el desplazamiento, los detalles abiertos y lo que se estaba escribiendo.
  function lugar(){
   const zona=q('[data-rl-lista]'),todos=x=>[...zona.querySelectorAll(x)],clave=x=>x.dataset.rlVisual+'|'+x.dataset.campo;
   const abiertos=new Set(todos('details[data-rl-abierto]').filter(x=>x.open).map(x=>x.dataset.rlAbierto)),arriba=zona.querySelector('.cg-table')?.scrollTop||0,cuerpo=host.querySelector('.m-body'),pos=cuerpo?.scrollTop||0;
   const textos=new Map(todos('input[data-rl-visual]').filter(x=>x.value).map(x=>[clave(x),x.value])),elegidos=new Map(todos('select[data-rl-region]').map(x=>[x.dataset.rlRegion,x.value])),foco=document.activeElement?.dataset?.rlVisual?clave(document.activeElement):null;
   return ()=>{
    for(const d of todos('details[data-rl-abierto]'))if(abiertos.has(d.dataset.rlAbierto))d.open=true;
    for(const x of todos('input[data-rl-visual]')){const t=textos.get(clave(x));if(t)x.value=t;if(foco===clave(x)&&!x.disabled)x.focus({preventScroll:true});}
    for(const x of todos('select[data-rl-region]'))if(elegidos.has(x.dataset.rlRegion))x.value=elegidos.get(x.dataset.rlRegion);
    const t=zona.querySelector('.cg-table');if(t&&arriba)t.scrollTop=arriba;if(cuerpo&&pos)cuerpo.scrollTop=pos;
   };
  }
  /* Con los recibos confirmados sigue el timbrado: se ofrece aquí cuando se llegó desde un cierre ya autorizado del Conciliador. */
  const faltaTimbrar=l=>{const c=root.PLATINUM_CONCILIADOR_SEMANAL?.estado?.().data?.detalle?.cierre;
   return !!(l&&!l.en_curso&&!l.detenido&&l.totales.total&&!l.totales.FALLIDO&&opciones.volver==='conciliador'&&opciones.cierre&&c?.id===opciones.cierre&&c.estado==='AUTORIZADO');};
  function panelLote(s){
   const res=s?.escritura&&v.servicio?.resumen?v.servicio.resumen([...v.excluir]):null,elegibles=new Set(res?v.servicio.resumen([]).listos:[]),lote=s?.lote;
   const panel=res&&(elegibles.size||lote||Object.values(res.excluidos).some(x=>x.length))?`<div data-rl-lote class="card" style="margin:8px 0;padding:8px">
     <label style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><input type="checkbox" style="width:auto" data-rl-todas ${elegibles.size&&![...v.excluir].some(x=>elegibles.has(x))?'checked':''} ${v.ocupado?'disabled':''}> Marcar o desmarcar todas las elegibles (${elegibles.size-[...v.excluir].filter(x=>elegibles.has(x)).length} de ${elegibles.size})</label>
     <button class="btn dark" data-rl="lote" ${res.listos.length&&!v.sucio?'':'disabled'}>Confirmar todos los registros listos (${res.listos.length})</button>
     <span class="fhint">${res.cfdi} CFDI · ${res.omitidos} excluidos por ti · ${res.registrados} ya registrados</span>
     <p class="fhint" data-rl-estado-actual><b>Estado actual del periodo:</b> ${res.listos.length} listos · ${res.registrados} registrados · ${Object.entries(CATEGORIAS).map(([k,t])=>res.excluidos[k].length+' '+t.toLowerCase().replace(/^con |^pendientes de /,m=>m)).join(' · ')}</p>
     ${Object.entries(CATEGORIAS).map(([k,t])=>res.excluidos[k].length?`<details data-rl-cat="${k}" data-rl-abierto="cat-${k}"><summary>${esc(t)}: ${res.excluidos[k].length}</summary><ul>${res.excluidos[k].map(x=>`<li>${esc(x.nombre)} · ${esc(legible(x.motivo))}</li>`).join('')}</ul></details>`:'').join('')}
     ${lote?`<div data-rl-lote-estado role="status" aria-live="polite"><progress max="${lote.totales.total||1}" value="${lote.totales.procesados}"></progress> <b>Último lote de confirmación:</b> ${lote.totales.procesados} de ${lote.totales.total} incluidos · ${esc(totalesTexto(lote.totales))}${!lote.en_curso&&lote.totales.FALLIDO?' · los fallidos siguen en el estado actual del periodo':''}
      ${lote.detenido?`<p class="fhint" data-rl-detenido><b>Lote detenido:</b> ${esc(lote.detenido)}</p>`:''}
      ${lote.totales.FALLIDO&&!lote.en_curso?`<button class="btn" data-rl="reintentar-fallidos">Reintentar solo fallidos (${lote.totales.FALLIDO})</button>`:''}${faltaTimbrar(lote)?'<p style="margin:8px 0 0"><button class="btn dark" data-rl="timbrar">Volver al paso 3 y marcar timbrado</button></p>':''}</div>`:''}
    </div>`:'';
   return {elegibles,lote,panel};
  }
  // Al marcar una casilla cambian sólo los contadores; la tabla se queda donde estaba.
  function contarLote(marcarTodas=false){
   const s=v.servicio.estado(),nodo=q('[data-rl-lote]');if(!nodo)return pintar(s);
   const abiertos=new Set([...nodo.querySelectorAll('details[data-rl-abierto]')].filter(x=>x.open).map(x=>x.dataset.rlAbierto));
   nodo.outerHTML=panelLote(s).panel;const nuevo=q('[data-rl-lote]');
   for(const d of nuevo?.querySelectorAll('details[data-rl-abierto]')||[])if(abiertos.has(d.dataset.rlAbierto))d.open=true;
   if(marcarTodas){for(const c of host.querySelectorAll('[data-rl-incluir]'))c.checked=!v.excluir.has(c.dataset.rlIncluir);nuevo?.querySelector('[data-rl-todas]')?.focus();}
  }
  function pintar(s){
   const volverAlLugar=lugar();
   for(const b of host.querySelectorAll('button,[data-rl-contexto] input,[data-rl-contexto] select'))b.disabled=v.ocupado;
   q('[data-rl="contexto"]').className='btn'+(v.sucio?' dark':'');
   if(root.PLATINUM_PERIODOS?.estricto(OBRAS.find(o=>o.id===q('[data-rl-obra]').value)))for(const sel of ['[data-rl-semana]','[data-rl-mes]','[data-rl-quin]'])q(sel).disabled=true;
   const c=s?.contexto;
   q('[data-rl-fechas]').textContent=c?.desde?`${c.periodicidad} · ${c.numero_noi?'Periodo NOI '+c.numero_noi+' · ':''}${fechaClara(c.desde)} al ${fechaClara(c.hasta)} · ${s.cierres.length?'Fotografía disponible para proponer vínculo':'Sin cierre · archivo independiente'}`:'';
   q('[data-rl-entrada]').innerHTML=s?`<label>PDF o XML individuales<input data-rl-files type="file" accept=".pdf,.xml" multiple ${v.ocupado||v.sucio||!s.escritura?'disabled':''}></label>${s.carga?.total?`<div data-rl-carga class="card" role="status" aria-live="polite" style="margin:8px 0;padding:8px"><progress max="${s.carga.total}" value="${s.carga.procesados}"></progress> ${esc(cargaTexto(s.carga))}</div>`:''}${v.ocupado&&(s.carga?.en_curso||s.recuperacion?.en_curso)?`<button class="btn danger" type="button" data-rl="detener" ${s.carga?.deteniendo||s.recuperacion?.deteniendo?'disabled':''}>⏹ Detener</button>`:''}`:'';
   const files=s?.archivos||[],total=Math.max(1,Math.ceil(files.length/50));v.pagina=Math.min(v.pagina,total-1);
   const {elegibles,lote,panel}=panelLote(s),choques=s&&v.servicio?.choques?.();
   const rec=s?.recuperacion,porRecuperar=s?.escritura&&v.servicio?.pendientesRecuperacion?v.servicio.pendientesRecuperacion():0;
   const recuperacion=rec||porRecuperar?`<div data-rl-recuperacion class="card" role="status" aria-live="polite" style="margin:8px 0;padding:8px">
     ${rec?`<progress max="${rec.total||1}" value="${rec.procesados}"></progress> ${esc(recuperacionTexto(rec))}
      ${rec.pendientes.length?`<details><summary>Sin resolver: ${rec.pendientes.length}</summary><ul>${rec.pendientes.map(x=>`<li>${esc(x.nombre)} · ${esc(legible(x.motivo))}</li>`).join('')}</ul></details>`:''}`:''}
     ${porRecuperar&&!rec?.en_curso?`<button class="btn" data-rl="recuperar">Recuperar lecturas y evidencia fiscal pendientes (${porRecuperar})</button>`:''}</div>`:'';
   q('[data-rl-lista]').innerHTML=recuperacion+panel+`<div class="cg-table" style="overflow:auto;max-height:48vh"><table><thead><tr><th>Original</th><th>Trabajador / periodo leído</th><th>Neto / UUID</th><th>Resultado y acciones</th></tr></thead><tbody>${files.slice(v.pagina*50,v.pagina*50+50).map(f=>{
    const d=f.datos||{},r=d.resultado||f,trab=r.trabajador||(['RECIBIENDO','PENDIENTE'].includes(f.estado)||f.lectura_interrumpida||(f.id&&!d.desde&&!d.resultado)?'Lectura pendiente':'Identidad por revisar');
    const cf=f.contexto?.desde?f.contexto:s.contexto,fechas=/^\d{4}-\d{2}-\d{2}$/.test(d.desde||'')&&/^\d{4}-\d{2}-\d{2}$/.test(d.hasta||'');
    // El servidor ubica el original en el periodo de sus fechas: se compara contra el periodo del original, no contra el selector.
    // Con la lectura pendiente (interrumpida) el servidor aún no conoce las fechas: se relee y él ubica el periodo.
    const pendiente=f.lectura_interrumpida||['RECIBIENDO','PENDIENTE'].includes(f.estado);
    const obraDe=cf?.obra_id||s.obra_id||q('[data-rl-obra]')?.value,quien=r.trabajador_id||f.trabajador_id,P=cf?.periodicidad==='SEMANAL'?root.PLATINUM_PERIODOS:null;
    // Sin persona todavía (la lectura no termina de validarse): basta con que sean los días propios de alguien en esa nómina.
    const suyo=quien?P?.propio?.(obraDe,quien,{semana:Number(cf.semana)}):P?.personas?.(obraDe,cf.semana).find(x=>d.desde>=x.desde&&d.hasta<=x.hasta); // días propios de la persona en esa nómina
    const fuera=!pendiente&&!f.documento_id&&f.id&&fechas&&cf?.desde&&(d.desde<(suyo||cf).desde||d.hasta>(suyo||cf).hasta);
    const ubicado=!pendiente&&f.id&&fechas&&!fuera&&cf!==s.contexto&&s.contexto?.desde&&cf.desde!==s.contexto.desde;
    const sug=(f.contexto_sugerido||r.contexto_sugerido);
    return `<tr><td>${esc(d.nombre||f.file?.name||'Original')}<br><button class="btn" data-rl="original" data-id="${esc(f.id||'')}" ${!f.id?'disabled':''}>Ver original</button></td>
     <td>${esc(trab)}<br>${esc(fechaClara(d.desde||'—'))} al ${esc(fechaClara(d.hasta||'—'))} · ${esc(textoEstado(d.concepto||'concepto pendiente'))}${d.concepto_fundamento?`<br><small class="fhint" data-rl-concepto-fundamento>${esc(d.concepto_fundamento)}</small>`:''}${!['NOMINA','FINIQUITO','MIXTO'].includes(d.concepto)&&d.concepto_detalle?`<br><small class="fhint" data-rl-concepto-detalle>Sin concepto legible · ${esc(d.concepto_detalle)}</small>`:''}${f.id&&!f.documento_id&&(d.formato||f.formato)==='XML'&&!d.sin_timbre&&Number(d.neto)>0&&cf?.periodicidad==='SEMANAL'&&f.concepto_por_pago===false&&!['NOMINA','FINIQUITO','MIXTO'].includes(d.concepto)&&/Concepto pendiente de lectura/.test(r.motivo||f.motivo||'')?'<br><small class="fhint" data-rl-concepto-pago>Si el XML no declara su concepto, se toma del pago de su semana por el neto exacto, con un solo tipo: conciliación NOI con su archivo o cheque físico no cancelado (su PDF toma el del XML). Con ese pago, vuelve a abrir el periodo.</small>':''}</td><td>${d.neto==null?'—':'$'+esc(d.neto)}<br><small>${esc(d.uuid||'')}</small>${d.sin_timbre?'<br><small data-rl-sin-timbre>XML sin timbre · neto 0: constancia de periodo sin pago, sin efecto fiscal</small>':''}</td>
     <td style="white-space:normal;min-width:${pendientesLectura(f)?320:220}px"><p role="status" aria-live="polite">${esc(f.asistencia?.texto||'')}</p><b>${esc(etiquetas[f.estado]||f.estado)}</b>
      ${elegibles.has(f.id)?`<label class="fhint" style="display:flex;gap:8px;align-items:center;margin:4px 0"><input type="checkbox" style="width:auto" data-rl-incluir="${esc(f.id)}" ${v.excluir.has(f.id)?'':'checked'} ${v.ocupado?'disabled':''}> Incluir en confirmación global</label>`:''}
      ${(f.lectura?.avisos_hibridos||d.avisos_hibridos||[]).filter(x=>x!==f.asistencia?.texto).map(x=>`<p class="fhint">${esc(textoError(x))}</p>`).join('')}
      ${s.escritura?pendientesLectura(f)+panelVisual(f):''}
      ${(f.lectura?.evidencia_hibrida||d.evidencia_hibrida||[]).length?`<details><summary>Fuentes complementarias por campo</summary>${(f.lectura?.evidencia_hibrida||d.evidencia_hibrida).map(x=>`<p>${esc(x.campo)} · ${esc(textoEstado(x.metodo))} · ${esc(x.valor_normalizado)} · página ${esc(x.pagina||'XML')} · ${esc(textoEstado(x.resultado||'Cotejo pendiente'))}</p>`).join('')}</details>`:''}
      ${lote?.filas?.[f.id]?`<p class="fhint" data-rl-resultado="${esc(f.id)}">Lote: ${esc(RESULTADO[lote.filas[f.id].estado]||lote.filas[f.id].estado)}${lote.filas[f.id].motivo?' · '+esc(legible(lote.filas[f.id].motivo)):''}${lote.filas[f.id].aviso?' · '+esc(lote.filas[f.id].aviso):''}</p>`:''}<p class="fhint">${esc(legible(f.motivo||d.resultado?.motivo||d.motivo||''))}</p>
      ${s.escritura?`<button class="btn" data-rl="releer" data-id="${esc(f.id||'')}" ${!f.id?'disabled':''}>Releer original</button>
       ${f.documento_id&&!d.sin_timbre?`<button class="btn" data-rl="verificar" data-id="${esc(f.id)}">Verificar timbrado</button>`:r.estado==='VALIDO'||f.estado==='VALIDO'?`<button class="btn dark" data-rl="confirmar" data-id="${esc(f.id)}">Confirmar registro</button>`:''}
       ${choques?.has(f.id)?`<p class="fhint" data-rl-choque="${esc(f.id)}" style="color:var(--amber)">⚠ ${esc(choques.get(f.id))}.</p>`:''}
       ${r.aviso_nss?`<p class="fhint" data-rl-aviso-nss="${esc(f.id)}">⚠ ${esc(r.aviso_nss)}</p>`:''}${(d.avisos_lectura||[]).map(x=>`<p class="fhint" data-rl-aviso-lectura>${esc(x)}</p>`).join('')}
       ${ubicado?`<p class="fhint" data-rl-ubicado="${esc(f.id)}">Ubicado automáticamente por sus fechas en ${cf.periodicidad==='QUINCENAL'?esc(cf.mes)+'/Q'+esc(cf.quincena):'S'+esc(cf.semana)} (${esc(fechaClara(cf.desde))} al ${esc(fechaClara(cf.hasta))}).</p>`:''}
       ${fuera?`<p class="fhint" data-rl-fuera="${esc(f.id)}">Las fechas del comprobante (${esc(fechaClara(d.desde))} al ${esc(fechaClara(d.hasta))}) no están en este periodo${sug?.desde?'; corresponden a '+(sug.periodicidad==='SEMANAL'?'S'+esc(sug.semana):esc(sug.mes)+'/Q'+esc(sug.quincena))+' ('+esc(fechaClara(sug.desde))+' al '+esc(fechaClara(sug.hasta))+')':''}. El número de nómina impreso no define la semana.</p><button class="btn dark" data-rl="reubicar" data-id="${esc(f.id)}">Mover al periodo de sus fechas</button>`:''}
       ${f.documento_id&&s.cierres.length?`<button class="btn" data-rl="vincular" data-id="${esc(f.id)}">Revisar vínculo con fotografía</button>`:''}`:''}
     </td></tr>`;}).join('')||'<tr><td colspan="4">No hay originales archivados en este periodo.</td></tr>'}</tbody></table></div>
    ${total>1?`<button class="btn" data-rl="pagina" data-page="${v.pagina-1}" ${v.pagina===0?'disabled':''}>Anterior</button> ${v.pagina+1} de ${total} <button class="btn" data-rl="pagina" data-page="${v.pagina+1}" ${v.pagina+1===total?'disabled':''}>Siguiente</button>`:''}`;
   if(v.ocupado)for(const b of host.querySelectorAll('button:not([data-rl="detener"])'))b.disabled=true;
   volverAlLugar();
  }
  async function cargar(recuperar=true){v.sucio=false;v.pagina=0;v.excluir.clear();await v.servicio.abrir(q('[data-rl-obra]').value,ctx());mensaje('Originales disponibles. Confirma los datos leídos antes de incorporarlos a la ficha.');
   // Evidencia fiscal pendiente de XML ya archivados (o XML sin timbre leídos antes): se recupera al abrir el periodo.
   if(recuperar&&v.servicio.pendientesRecuperacion()){mensaje('Recuperando lecturas interrumpidas y evidencia fiscal pendiente del periodo…');const r=await v.servicio.recuperar();if(r)mensaje(recuperacionTexto(r));}}
  host.onchange=async e=>{if(!actual()||v.ocupado)return;try{
   if(e.target.closest('[data-rl-contexto]')){v.sucio=true;if(e.target.matches('[data-rl-empresa]'))centros();periodos();pintar(v.servicio.estado());mensaje('Cambiaste el periodo. Cuando termines de elegirlo, pulsa «Ver los recibos de este periodo».');
    if(e.target.matches('[data-rl-cal]'))seleccionarPeriodo(root.PLATINUM_PERIODOS.lista(q('[data-rl-obra]').value).find(p=>p.periodo_id===e.target.value));
    else if(e.target.matches('[data-rl-semana]'))anioDeSemana();
    else if(e.target.matches('[data-rl-empresa],[data-rl-obra],[data-rl-anio],[data-rl-per]')){if(!e.target.matches('[data-rl-anio]'))anioDeSemana();await catalogo();}}
   if(e.target.matches('[data-rl-todas]')){v.excluir.clear();if(!e.target.checked)for(const id of v.servicio.resumen([]).listos)v.excluir.add(id);return contarLote(true);}
   if(e.target.matches('[data-rl-incluir]')){const id=e.target.dataset.rlIncluir??e.target.getAttribute('data-rl-incluir');if(e.target.checked)v.excluir.delete(id);else v.excluir.add(id);return contarLote();}
   if(e.target.matches('[data-rl-files]')){mensaje('Conservando originales y leyendo… Puedes detener la carga con «Detener»; no cierres esta ventana.');const c=await v.servicio.subir([...e.target.files]);mensaje((c?.detenida?cargaTexto(c)+'. ':'')+'Revisa el resultado de cada original. Los pendientes quedan conservados.');}
  }catch(e){mensaje(e.message);}};
  host.onclick=async e=>{const b=e.target.closest('[data-rl]');if(!b||!actual())return;if(b.dataset.rl==='detener')return v.servicio.detener?.();if(v.ocupado)return;const a=b.dataset.rl,archivo=b.dataset.id;try{
   if(a==='timbrar'){v.servicio.cerrar();vista=null;closeModal();await root.PLATINUM_CONCILIADOR_SEMANAL.cierre(opciones.cierre,3);return await root.PLATINUM_FLOWS.transicion(opciones.cierre,'TIMBRADO');}
   if(a==='cerrar'){v.servicio.cerrar();vista=null;closeModal();if(opciones.volver==='conciliador')return root.PLATINUM_CONCILIADOR_SEMANAL?.abrir(null,opciones.semana,opciones.cierre||null);
    if(opciones.volver==='faltantes'&&typeof openFaltanRecibos==='function')return openFaltanRecibos(opciones.semana||null);
    if(opciones.volver==='baja'&&opciones.trabajador_id)return root.PLATINUM_BAJA?.abrir(opciones.trabajador_id,{fecha:opciones.fecha_baja});
    // Desde la ficha: regresa a su expediente, que vuelve a consultar la fuente canónica (incluye lo recién registrado).
    if(opciones.volver==='ficha'&&opciones.trabajador_id&&typeof openDetail==='function'&&typeof WORKERS!=='undefined'&&WORKERS.some(w=>w.id===opciones.trabajador_id&&w.obra_id===OBRA?.id))return openDetail(opciones.trabajador_id,undefined,{seccion:'expediente'});return;}
   if(a==='contexto')return await cargar();
   if(a==='incorporar-periodo'){
    const j={...ctx(),numero_noi:Number(q('[data-rl-noi]').value),...(q('[data-rl-clave]').value?{clave_operativa:Number(q('[data-rl-clave]').value)}:{}),desde:q('[data-rl-desde]').value,hasta:q('[data-rl-hasta]').value,procedencia:{tipo:'CAPTURA_DOCUMENTADA',referencia:q('[data-rl-fuente]').value.trim()}};
    const previo=await root.PLATINUM_PERIODOS.previsar(q('[data-rl-obra]').value,{...j,confirmado:true});if(!actual())return;
    if(!confirm(`¿Incorporar periodo NOI ${j.numero_noi}, ${fechaClara(j.desde)} al ${fechaClara(j.hasta)}? Se guardará con el número interno ${previo.semana}: con él aparecerán sus cheques, pagos y cierres. Se conservará la fuente y tu usuario. No se modifican nóminas, pagos ni cierres.`))return;
    const p=await root.PLATINUM_PERIODOS.incorporar(q('[data-rl-obra]').value,{...j,confirmado:true});for(const c of ['[data-rl-noi]','[data-rl-desde]','[data-rl-hasta]','[data-rl-clave]','[data-rl-fuente]'])if(q(c))q(c).value='';await catalogo(p.periodo_id);await cargar();return;
   }
   if(a==='ver-siguientes'){
    const o=q('[data-rl-obra]').value,per=q('[data-rl-per]').value;mensaje('Preparando los siguientes periodos…');
    const s=await root.PLATINUM_PERIODOS.siguientes(o,{periodicidad:per,cantidad:Number(q('[data-rl-cuantos]').value)});if(!actual())return;v.siguientes=s;
    q('[data-rl-siguientes-lista]').innerHTML=!s.periodos.length?`<p role="alert">${esc(s.motivo||'No hay periodos por agregar.')}</p>`:`<div style="max-height:240px;overflow:auto;margin:8px 0"><table style="width:100%;min-width:0;font-size:12px"><thead><tr><th>Periodo</th><th>Fechas</th><th>Ejercicio</th><th>Número interno</th></tr></thead><tbody>${s.periodos.map(p=>`<tr><td>NOI ${esc(p.numero_noi)}</td><td>${esc(fmtD(p.desde))} al ${esc(fmtD(p.hasta))}</td><td>${esc(p.anio)}</td><td>${esc(p.semana)}</td></tr>`).join('')}</tbody></table></div>
     <label>Calendario o persona que confirma estas fechas<input data-rl-siguientes-fuente maxlength="240" placeholder="Ej. Calendario de nómina 2028, contabilidad"></label><p data-rl-siguientes-error role="alert" style="color:var(--red);margin:4px 0 0"></p><button class="btn dark" data-rl="agregar-siguientes" style="margin-top:8px">Agregar estos ${s.periodos.length} periodos</button>`;
    mensaje(s.periodos.length?'Revisa la lista; todavía no se guarda nada.':'No hay periodos por agregar.');return;
   }
   if(a==='agregar-siguientes'){
    const s=v.siguientes,o=q('[data-rl-obra]').value,referencia=q('[data-rl-siguientes-fuente]')?.value.trim()||'';if(!s?.periodos?.length)throw Error('Primero revisa la lista de periodos.');
    if(referencia.length<5){q('[data-rl-siguientes-error]').textContent='Escribe qué calendario o quién confirma estas fechas.';q('[data-rl-siguientes-fuente]').focus();return;}
    const p0=s.periodos[0],pn=s.periodos[s.periodos.length-1];if(!confirm(`¿Agregar ${s.periodos.length} periodos, del ${fmtD(p0.desde)} al ${fmtD(pn.hasta)}? No se modifican nóminas, pagos ni cierres.`))return;
    const r=await root.PLATINUM_PERIODOS.agregarSiguientes(o,{periodicidad:s.periodicidad,cantidad:s.periodos.length,firma:s.firma,confirmado:true,procedencia:{tipo:'CALENDARIO_CONSECUTIVO',referencia}});
    await catalogo();if(typeof renderCentroMeta==='function')renderCentroMeta();const listo=`${r.agregados} periodos agregados al calendario del centro.`;mensaje(listo);if(typeof toast==='function')toast(listo,'ok');return;
   }
   if(a==='verificacion'){
    const o=q('[data-rl-obra]').value;if(o!==OBRA?.id)throw Error('Abre el centro «'+(OBRAS.find(x=>x.id===o)?.nombre||'')+'» para verificar sus recibos pendientes.');
    const sem=ctx().semana||0;v.servicio.cerrar();vista=null;return root.PLATINUM_RECIBOS_VERIFICACION.abrir(sem,{volver:()=>abrir(opciones)});
   }
   if(a==='bancos'){v.servicio.cerrar();return root.PLATINUM_IMPORTACION_BANCARIA.abrir({obra_id:q('[data-rl-obra]').value,...ctx()});}
   if(a==='fotografia'){v.servicio.cerrar();return root.PLATINUM_ARCHIVO_RECIBOS.abrirPorCierre(opciones);}
   if(v.sucio)throw Error('Cambiaste el periodo: pulsa «Ver los recibos de este periodo» antes de continuar.');
   if(a==='pagina'){v.pagina=Number(b.dataset.page);return pintar(v.servicio.estado());}
   if(a==='releer')await v.servicio.reanudar(archivo);
   if(a==='confirmar-visual'||a==='transcribir-visual'){
    let datos=null;
    if(a==='transcribir-visual'){
     datos={};for(const el of host.querySelectorAll('[data-rl-visual="'+archivo+'"]')){if(!el.value.trim())continue;const k=el.dataset.campo,valor=root.PLATINUM_LECTURA_HIBRIDA.normalizar(k,el.value);if(valor==null)throw Error('Revisa '+campo(k)+': el formato no es correcto.');datos[k]=k==='neto'?valor.toFixed(2):valor;}
     if(!Object.keys(datos).length)throw Error('Escribe al menos un dato que puedas ver en el original.');
    }
    if(!confirm('¿Confirmas que estos valores aparecen en la región del original? Se guardarán tu usuario, la fecha, la imagen y los valores anteriores. Después se volverán a cotejar identidad, periodo e importes.'))return;
    await v.servicio.resolverVisual(archivo,datos);mensaje('Resolución de lectura conservada; revisa el resultado del cotejo.');
   }
   if(a==='reubicar'){
    if(!confirm('¿Mover este original al periodo del calendario del centro que contiene sus fechas? No se registra, no se paga y no cambia el cierre; después se relee en ese periodo.'))return;
    const r=await v.servicio.reubicar(archivo),c=r.contexto;
    q('[data-rl-anio]').value=c.anio;if(q('[data-rl-per]').value!==c.periodicidad)q('[data-rl-per]').value=c.periodicidad;
    if(c.periodicidad==='SEMANAL')q('[data-rl-semana]').value=c.semana;else{q('[data-rl-mes]').value=c.mes;q('[data-rl-quin]').value=c.quincena;}
    periodos();await cargar(false);
    const f=v.servicio.estado().archivos.find(x=>x.id===archivo);if(f)await v.servicio.reanudar(archivo);
    mensaje('Original movido a '+fechaClara(c.desde)+' al '+fechaClara(c.hasta)+' y releído en ese periodo.');
   }
   if(a==='confirmar'&&confirm((choque=>choque?'REVISA ANTES DE CONFIRMAR\n'+choque+'.\n\n¿Registrar también este original?\n\n':'')(v.servicio.choques?.().get(archivo))+'¿Confirmas la identidad, el concepto y las fechas leídas del original? No se registrará un pago ni se modificará el cierre.'))await v.servicio.confirmar(archivo);
   if(a==='verificar')await v.servicio.verificar(archivo);
   if(a==='recuperar'){const r=await v.servicio.recuperar();mensaje(r?recuperacionTexto(r):'No hay evidencia fiscal pendiente.');}
   if(a==='lote'){
    const r=v.servicio.resumen([...v.excluir]);if(!r.listos.length)throw Error('No hay registros listos para confirmar.');
    if(!confirm(resumenTexto(r)))return;
    const l=await v.servicio.confirmarLote([...v.excluir]);mensaje((l.detenido?'Lote detenido: '+l.detenido+' · ':'Lote terminado · ')+totalesTexto(l.totales));
   }
   if(a==='reintentar-fallidos'){const l=await v.servicio.reintentarFallidos();mensaje((l.detenido?'Lote detenido: '+l.detenido+' · ':'Reintento terminado · ')+totalesTexto(l.totales));}
   if(a==='region'){
    const f=v.servicio.estado().archivos.find(f=>f.id===archivo),p=f.lectura.pendientes[Number(b.dataset.k)],j=Number(q('[data-rl-region="'+archivo+'-'+b.dataset.k+'"]').value),r=root.PLATINUM_CAMPOS_RECIBO.regiones(f.lectura,p.campo)[j];
    if(!r)throw Error('No hay región legible. Conserva el pendiente y coteja el original o XML.');
    if(confirm('¿Confirmas que '+campo(p.campo)+' es «'+r.valor+'», de la página '+r.pagina+' del original?')){root.PLATINUM_CAMPOS_RECIBO.recuperar(f.lectura,p.campo,r);await v.servicio.completar(archivo,Number(b.dataset.k),r.valor);mensaje(campo(p.campo)+' confirmado; revisa el resultado del cotejo.');}
   }
   if(a==='literal'){
    const p=v.servicio.estado().archivos.find(f=>f.id===archivo)?.lectura?.pendientes?.[Number(b.dataset.k)];if(!p?.region)throw Error('Relee el original para recuperar este dato.');
    if(confirm('¿Confirmas que '+campo(p.campo)+' es «'+p.region.valor+'», como aparece en la página '+p.region.pagina+' del original?')){await v.servicio.completar(archivo,Number(b.dataset.k),p.region.valor);mensaje(campo(p.campo)+' confirmado; revisa el resultado del cotejo.');}
   }
   if(a==='vincular'){
    const cierres=v.servicio.estado().cierres;if(cierres.length!==1)throw Error('Hay varias fotografías compatibles; revisa su contexto antes de vincular.');
    const r=await v.servicio.vincular(archivo,cierres[0].id);mensaje(r.motivo||etiquetas[r.estado]||r.estado);
    if(r.estado==='VINCULO_PROPUESTO'&&confirm('El original coincide con la fotografía. ¿Confirmas el vínculo documental? Los importes y estados financieros se conservarán.')){const fin=await v.servicio.vincular(archivo,cierres[0].id,true);mensaje(etiquetas[fin.estado]||fin.estado);}
   }
   if(a==='original'){
    const f=v.servicio.estado().archivos.find(f=>f.id===archivo);const r=await sb.storage.from('expedientes').createSignedUrl(f.ruta,60);if(r.error)throw Error(r.error.message);
    const link=document.createElement('a');link.href=r.data.signedUrl;link.target='_blank';link.rel='noopener';link.click();
   }
  }catch(e){mensaje(e.message);}};
  try{
   if(opciones.cierre){
    const r=await sb.rpc('control_archivo_recibos',{p_accion:'PERIODOS',p_datos:{obra_id:inicial.id}});if(r.error)throw Error(r.error.message);if(!actual())return;
    const c=r.data.periodos.find(c=>c.id===opciones.cierre);if(c){q('[data-rl-anio]').value=c.desde.slice(0,4);q('[data-rl-semana]').value=c.semana;q('[data-rl-per]').value=c.periodo;anioDeSemana();
     if(c.periodo==='QUINCENAL'){q('[data-rl-mes]').value=Number(c.desde.slice(5,7));q('[data-rl-quin]').value=Number(c.desde.slice(8,10))<16?1:2;}periodos();}
   }
   await catalogo(opciones.periodo_id);await cargar();
  }catch(e){mensaje(e.message);}
 }
 // Un clic fuera de la ventana no corta una carga en curso (closeModal pregunta antes de cerrar).
 function antesCerrar(){
  if(!vista?.host?.isConnected||!vista.servicio?.ocupado())return true;
  toast('Hay una operación en curso con los recibos. Usa «Detener» o espera a que termine.','err');return false;
 }
 root.PLATINUM_ARCHIVO_LIBRE=Object.freeze({abrir,antesCerrar});
})(window);
