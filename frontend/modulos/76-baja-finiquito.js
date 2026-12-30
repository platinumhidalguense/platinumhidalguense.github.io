/* Recorrido de baja. Sólo Confirmar envía la transacción de escritura. */
const BAJA_PAPELES_CAMPOS=['fecha_alta','fecha_baja','fecha_pago','sd','dias_aguinaldo','dias_vacaciones','tabla_vacaciones',
  'aguinaldo_acreditado','dias_pendientes','credito','dias_infonavit','numero_credito','exento_ag_usado','exento_pv_usado','isr_precision','d001',
  'vacaciones_pendientes','prima_pendiente','vacaciones_anteriores','vacaciones_anticipadas','prima_anticipada'];
const BAJA_SERVICIO={CON_SERVICIO:'sí prestó servicios',SIN_SERVICIO_CONFIRMADO:'no prestó servicios',PENDIENTE:'falta verificar si prestó servicios',REVISAR:'falta revisar si prestó servicios'};
let BAJA_FLUJO=null;
// Destinos de pago de la baja. Transferencias exitosas ya importadas en su semana (CONTEXTO.transferencias_finiquito):
// si una paga este finiquito (concepto finiquito o mismo importe) no se ofrece cheque; el servidor también lo rechaza.
function bajaTransferenciasFiniquito(c,n){
  const importadas=Array.isArray(c?.transferencias_finiquito)?c.transferencias_finiquito:[];
  const cubre=importadas.filter(t=>t.concepto==='FINIQUITO'||Number(t.importe)===Number(n));
  const metodos=n===0?['SIN_PAGO']:c.transferencia?['TRANSFERENCIA']:
    c.corta&&c.servicio!=='CON_SERVICIO'||cubre.length?['GESTION_POSTERIOR']:['CHEQUE','GESTION_POSTERIOR'];
  const aviso=n>0&&!c.transferencia&&importadas.length?`<div role="alert" class="bf-aviso-transferencia" style="background:var(--amber-bg);padding:8px;border-radius:8px;margin:8px 0">
      <b>Hay ${importadas.length} transferencia(s) importada(s) en esta semana${cubre.length?' que pueden pagar este finiquito':''}.</b>
      <ul>${importadas.map(t=>`<li>$${money(t.importe)} · ${esc(typeof fechaClara==='function'?fechaClara(t.fecha||'sin fecha'):t.fecha||'sin fecha')} · ${esc(t.folio||'sin folio')} · ${t.concepto==='FINIQUITO'?'finiquito':t.concepto?esc(t.concepto):'sin concepto'}</li>`).join('')}</ul>
      ${cubre.length?'No se creará cheque: registra la baja con gestión de pago posterior y concilia la transferencia en Importar pagos bancarios.':'Revisa que no correspondan a este finiquito antes de elegir cheque.'}</div>`:'';
  return {importadas,cubre,metodos,aviso};
}

function bajaCamposPrestaciones(){
  const raiz=$('pr-out')?.closest('.m-body');
  return [...(raiz?.querySelectorAll('input[id],select[id]')||[])]
    .filter(n=>n.id!=='pr-fecha'&&(n.id.startsWith('pr-')||n.id.startsWith('f-pr-')))
    .map(n=>[n.id,n.type==='checkbox'?n.checked:n.value]);
}
function bajaTrabajadorCalculo(id){
  const s=BAJA_FLUJO;
  return s?.w.id===id&&s.host?.contains($('pr-out'))?s.w:null;
}
function bajaMotivoCalculo(id){
  const s=BAJA_FLUJO;
  return s?.w.id===id&&s.host?.contains($('pr-out'))?s.motivo:'';
}
// Ajuste al neto que ya no es redondeo: rebasa el mayor entre 1 % del cálculo y 50 pesos (misma regla en el servidor).
function bajaAjusteMayor(a){
  return a?.entradas?.noi_manual!=null&&Math.abs(redondearCentavos(a.monto_aplicado-a.monto_modelo))>Math.max(redondearCentavos(a.monto_modelo*0.01),50);
}
function bajaDescuentos(w){
  const s=BAJA_FLUJO;
  return s?.w===w&&s.c?.descuentos?s.c.descuentos:(typeof DESC!=='undefined'?DESC:[]);
}
function bajaPapelCompatible(p,e){
  const texto=new Set(['fecha_alta','fecha_baja','fecha_pago','numero_credito']);
  return !!p?.id&&JSON.stringify(p.entradas?.fuente_prestaciones??null)===JSON.stringify(e.fuente_prestaciones??null)&&BAJA_PAPELES_CAMPOS.every(k=>{
    const a=p.entradas?.[k]??'',b=e[k]??'';
    if(texto.has(k)||a===''||b==='')return String(a)===String(b);
    return Number(a)===Number(b);
  });
}
/* Días sin pagar que ya no caben en el último periodo (7 en semanal, 16 en quincenal): puede deberse otra semana, pero también ser
   un número de más (22 por 2), y se paga. Devuelve la pregunta, o nada. */
function bajaDiasDeMas(s,a){
  const n=Number(a?.entradas?.dias_salario_pendiente)||0,tope=s.c?.periodicidad==='QUINCENAL'?16:s.c?.periodo?.desde&&s.c.periodo.hasta?Math.round((Date.parse(s.c.periodo.hasta)-Date.parse(s.c.periodo.desde))/864e5)+1:7,p=s.c?.dias_semana?.propuestos;
  if(n<=tope)return '';
  return `Pusiste ${n} días trabajados por pagar ($${money(a.resultado?.salarios_pendientes)}), más de los ${tope} que tiene una ${s.c?.periodicidad==='QUINCENAL'?'quincena':tope===7?'semana':'nómina'}.${p!=null&&Number(p)!==n?` La plataforma propuso ${Number(p)}.`:''}\n\n¿De verdad se le deben ${n} días?`;
}
function bajaDesgloseRevision(s,a){
  const e=a.entradas,r=a.resultado;if(!r||e.dias_salario_pendiente==null||e.vacaciones_pendientes==null)return '';
  const p=s.c.dias_semana,v=s.c.prestaciones_fuente?.vacaciones,n=Number(v?.anteriores_dias)||0,fila=(k,x)=>`<dt>${k}</dt><dd>${x}</dd>`;
  return fila('Días trabajados por pagar',`${Number(e.dias_salario_pendiente)} · $${money(r.salarios_pendientes)}${p&&Number(p.propuestos)!==Number(e.dias_salario_pendiente)?`<br><b style="color:var(--amber)">La plataforma propuso ${Number(p.propuestos)} y pusiste ${Number(e.dias_salario_pendiente)}: revísalo.</b>`:''}`)+
    fila('Vacaciones',`$${money(r.vacaciones)} · ${Number(e.vacaciones_pendientes)} día(s) ganados y no gozados más la parte proporcional`)+
    fila('Prima vacacional',`$${money(r.prima_vacacional)}`)+
    (n?fila('Vacaciones de años anteriores',Number(e.vacaciones_anteriores)?`Se pagan ${Number(e.vacaciones_anteriores)} de ${n} día(s) pendientes según el registro`:`No se incluyen ${n} día(s) pendientes según el registro`):'')+
    (e.vacaciones_motivo?fila('Motivo del cambio en vacaciones',esc(e.vacaciones_motivo)):'')+
    (Number(r.indemnizacion?.prima_antiguedad)?fila('Prima de antigüedad',`$${money(r.indemnizacion.prima_antiguedad)}`):e.prima_antiguedad_motivo?fila('Prima de antigüedad','No se paga: '+esc(e.prima_antiguedad_motivo)):'');
}
function bajaDocumento(motivo,escenario){
  if(escenario==='SI'||escenario==='ART50')return 'Convenio de separación sujeto a revisión jurídica';
  return {
    'RENUNCIA VOLUNTARIA':'Carta de renuncia y recibo de finiquito',
    'DESPIDO JUSTIFICADO (ART. 47 LFT)':'Aviso de rescisión',
    'ABANDONO DE TRABAJO':'Acta de hechos',
    'DEFUNCION':'Documento para beneficiarios'
  }[motivo]||'Convenio de terminación y recibo';
}

(function(){
 'use strict';
 const destinos={CHEQUE:'Cheque pendiente',TRANSFERENCIA:'Transferencia autorizada',GESTION_POSTERIOR:'Gestión de pago posterior',SIN_PAGO:'Sin importe por pagar'};
 const identidad=s=>({obra_id:s.obra,trabajador_id:s.w.id,fecha:s.fecha,operacion_id:s.op});
 const vigente=s=>BAJA_FLUJO===s&&s.host?.isConnected&&OBRA?.id===s.obra&&USER?.id===s.usuario;
 const el=(s,id)=>s.host.querySelector('#'+id);
 async function rpc(accion,datos){
  const {data,error}=await sb.rpc('control_baja_finiquito',{p_accion:accion,p:datos});
  if(error)throw Error(typeof textoError==='function'?textoError(error):error.message);
  if(!data)throw Error('La base devolvió una respuesta incompleta.');
  return data;
 }
 function antesCerrar(contenedor=null){
  const s=BAJA_FLUJO;
  if(!s||!s.host?.isConnected||contenedor&&!contenedor.contains(s.host))return true;
  if(s.enviando)return false;
  if(s.cambios&&!s.resultado&&!confirm('Hay cambios sin guardar. ¿Cerrar y descartarlos?'))return false;
  if(globalThis._PR_NOI_AJUSTE===s.noi)globalThis._PR_NOI_AJUSTE=null;
  BAJA_FLUJO=null;
  return true;
 }
 function encabezado(w,ver){
  return `<div class="m-head"><h2>${ver?'Baja y finiquito registrados':'Baja y finiquito'}</h2>
    <button type="button" class="x" data-bf="cerrar" aria-label="Cerrar">×</button></div>
    <div class="m-body baja-finiquito"><p class="fhint"><strong>#${esc(w.no_trab??'—')} ${esc(fullName(w))}</strong> ·
      ${esc(razonSocialEmpresa(empresaDeTrabajador(w)))} · ${esc(OBRA.nombre)} · <span id="bf-estatus">${esc(w.estatus)}</span></p>
      ${ver?'':'<ol class="bf-etapas" aria-label="Pasos"><li>Datos de la baja</li><li>Calcular finiquito y vincular el papel</li><li>Revisar y confirmar</li></ol>'}
      <div id="bf-aviso" role="status" aria-live="polite"></div><section id="bf-panel"></section></div>
    <div class="m-foot" id="bf-acciones"></div>`;
 }
 function acciones(s,html){el(s,'bf-acciones').innerHTML=html;}
 function mensaje(s,txt){const a=el(s,'bf-aviso');a.textContent=txt;a.style.color='';}
 /* Lo que no deja seguir se lleva a la vista: el botón está abajo y el aviso, arriba del cálculo. */
 function impide(s,txt){mensaje(s,txt);const a=el(s,'bf-aviso');a.style.color='var(--red)';a.scrollIntoView?.({block:'center'});}
 function etapa(s,n){
  s.paso=n;
  s.host.querySelector('.m-body').scrollTop=0;
  [...s.host.querySelectorAll('.bf-etapas li')].forEach((l,i)=>l.setAttribute('aria-current',i===n-1?'step':'false'));
  mensaje(s,'');
 }
 function dibujarDatos(s){
  etapa(s,1);
  const inicio=iniAntig(s.w)||'';
  el(s,'bf-panel').innerHTML=`<h3>Datos de la baja</h3><div class="grid bf-grid">
    <div><label for="bf-fecha">Fecha efectiva de baja</label><input id="bf-fecha" type="date" min="${esc(inicio)}" max="${today()}" value="${esc(s.fecha)}"></div>
    <div><label for="bf-causal">Motivo</label><select id="bf-causal"><option value="">Elige el motivo</option>
      ${MOTIVOS_BAJA.map(m=>`<option value="${esc(m)}" ${s.motivo===m?'selected':''}>${esc(m)}</option>`).join('')}</select></div>
    <div><label for="bf-detalle">Detalle u observación</label><input id="bf-detalle" maxlength="600" value="${esc(s.detalle)}"></div></div>
    <p>Ciclo vigente desde <b>${esc(typeof fechaClara==='function'?fechaClara(inicio||'Por verificar'):inicio||'Por verificar')}</b> · ${s.w.fecha_reingreso?'Reingreso':'Alta inicial'}
      ${s.w.fecha_baja?' · Baja anterior '+esc(typeof fechaClara==='function'?fechaClara(s.w.fecha_baja):s.w.fecha_baja):''}</p><div id="bf-periodo" aria-live="polite"></div>`;
  acciones(s,'<button type="button" class="btn" data-bf="cerrar">Cancelar</button><button class="btn dark" type="button" data-bf="calcular">Continuar a cálculo</button>');
  if(s.c)periodo(s,s.c);
 }
 function periodo(s,c){
  const r=el(s,'bf-periodo');
  if(!r)return;
  r.innerHTML=`<p>${esc(c.periodicidad)} · ${esc(typeof periodoBreve==='function'?periodoBreve(c.semana_fecha):'S'+c.semana_fecha)} · ${esc(typeof fechaClara==='function'?fechaClara(c.periodo.desde):c.periodo.desde)} al ${esc(typeof fechaClara==='function'?fechaClara(c.periodo.hasta):c.periodo.hasta)}
    · ${esc(prAntiguedadLegal(c.inicio_ciclo,c.fecha).completos)} año(s) de antigüedad reconocida.</p>
    ${c.corta?`<p class="fhint">Alta o reingreso y baja en la misma ${c.periodicidad==='QUINCENAL'?'quincena':'semana'} · ${esc(BAJA_SERVICIO[c.servicio]||BAJA_SERVICIO.PENDIENTE)}.
      La coincidencia de fechas no confirma falta de servicio. <button type="button" class="btn" data-bf="servicio">Seguimiento de altas y bajas</button></p>`:''}
    ${c.protegido?'<p role="alert">Periodo protegido. Usa el flujo vigente de reapertura.</p>':''}`;
 }
 function guardarDatos(s){
  const f=el(s,'bf-fecha').value, motivo=el(s,'bf-causal').value, detalle=el(s,'bf-detalle').value.trim();
  prFechaUTC(f);
  if(!iniAntig(s.w)||f<iniAntig(s.w)||f>today())throw Error('Usa una fecha efectiva dentro del ciclo vigente, hasta hoy.');
  if(!MOTIVOS_BAJA.includes(motivo))throw Error('Elige el motivo del catálogo.');
  if(['OTRO','ABANDONO DE TRABAJO','DESPIDO JUSTIFICADO (ART. 47 LFT)'].includes(motivo)&&!detalle)throw Error('Captura la observación de esta causal.');
  if(s.fecha!==f||s.motivo!==motivo&&s.motivo){
    s.campos=[];s.papelEntrada=null;s.referencia='';s.fonacot='';s.precision='';s.motivoAjuste='';s.c=null;s.servicio=null;s.confirmacionServicio=false;
  }
  Object.assign(s,{fecha:f,motivo,detalle});
 }
 async function cargarCalculo(s){
  guardarDatos(s);
  const boton=s.host.querySelector('[data-bf="calcular"]');
  boton.disabled=true;
  mensaje(s,'Consultando ficha, periodo, créditos, NOI y papel…');
  try{
    const c=await rpc('CONTEXTO',identidad(s));
    if(!vigente(s))return;
    if(c.trabajador.id!==s.w.id||c.obra_id!==s.obra||c.fecha!==s.fecha)throw Error('La respuesta no corresponde a esta baja.');
    if(s.c?.firma&&s.c.firma!==c.firma){s.campos=[];s.papelEntrada=null;s.precision='';s.fonacot='';s.referencia='';}
    s.c=c;s.w=c.trabajador;
    window.PLATINUM_PRESTACIONES_FUENTES.registrar(s.w,s.fecha,c.prestaciones_fuente);
    periodo(s,c);
    if(c.protegido||c.conflicto_caso)throw Error(c.protegido?'Periodo protegido. Usa el flujo vigente de reapertura.':
      c.conflicto_caso?'Hay otro caso de servicio en esta semana. Revísalo antes de continuar.':'Hay aguinaldo aplicado a este periodo. Concilia la aplicación antes de continuar.');
    if(c.cheque)throw Error('Hay un cheque de finiquito vigente en esa semana. Coteja el ciclo y el importe antes de seguir.');
    if(c.corta&&s.servicio==null){dibujarServicio(s);return;}
    if(c.aguinaldo_periodo&&s.servicio!=='SI')throw Error('Hay una aplicación de aguinaldo en este periodo; revisa su cobertura antes de continuar.');
    dibujarCalculo(s);
  }finally{boton.disabled=false;}
 }
 async function refrescarFuente(s){
  if(s.paso!==2||s.servicio==='SI')return;
  guardarCampos(s);
  mensaje(s,'Actualizando faltas, aguinaldo y exención con el CFDI verificado…');
  const c=await rpc('CONTEXTO',identidad(s));
  if(!vigente(s)||s.paso!==2)return;
  if(c.trabajador.id!==s.w.id||c.obra_id!==s.obra||c.fecha!==s.fecha)throw Error('La respuesta no corresponde a esta baja.');
  s.c=c;s.w=c.trabajador;s.papelEntrada=null;
  window.PLATINUM_PRESTACIONES_FUENTES.registrar(s.w,s.fecha,c.prestaciones_fuente);
  dibujarCalculo(s);
  mensaje(s,c.prestaciones_fuente.exento_acreditado_pendiente?'La exención del pago anterior sigue pendiente. Revisa el panel de faltas y aguinaldo.':
   'Exención del aguinaldo anterior verificada ($'+money(c.prestaciones_fuente.exento_ag_usado||0)+'). Revisa el cálculo y continúa a revisión.');
 }
 // Fecha sin periodo NOI documentado en el centro: explica y lleva al calendario del centro (su razón social).
 function sinCalendario(s,error){
  const r=el(s,'bf-periodo');if(!r)return;
  r.innerHTML=`<p role="alert">${esc(error.message)}. La fecha de baja debe caer en un periodo NOI documentado de ${esc(OBRA.nombre)}.</p>
   <p class="fhint">Incorpora el periodo NOI de esa semana (número y fechas del reporte NOI) o usa una fecha de un periodo documentado.</p>
   <button type="button" class="btn" data-bf="calendario">Abrir calendario NOI del centro</button>`;
 }
 function dibujarServicio(s){
  etapa(s,1);
  el(s,'bf-panel').innerHTML=`<h3>Servicio efectivo del ciclo</h3><p>El alta o reingreso y la baja corresponden a la misma ${s.c.periodicidad==='QUINCENAL'?'quincena':'semana'}. ¿Confirmas que el trabajador no prestó servicios en este ciclo?</p><dl class="bf-resumen"><dt>Alta / reingreso</dt><dd>${esc(typeof fechaClara==='function'?fechaClara(s.c.inicio_ciclo):s.c.inicio_ciclo)}</dd><dt>Baja efectiva real</dt><dd>${esc(typeof fechaClara==='function'?fechaClara(s.fecha):s.fecha)}</dd><dt>${s.c.periodicidad==='QUINCENAL'?'Quincena':'Semana'} del centro</dt><dd>${esc(typeof periodoBreve==='function'?periodoBreve(s.c.semana_fecha):'S'+s.c.semana_fecha)} · ${esc(typeof fechaClara==='function'?fechaClara(s.c.semana_inicio):s.c.semana_inicio)}</dd></dl><p class="fhint">La coincidencia de fechas sólo activa esta pregunta. Los derechos y pagos de ciclos anteriores se conservan.</p>`;
  acciones(s,'<button type="button" class="btn" data-bf="volver">Cambiar fecha</button><button type="button" class="btn dark" data-bf="sin-servicio">Sí, sin servicio</button><button type="button" class="btn" data-bf="con-servicio">No, sí prestó servicios</button><button type="button" class="btn" data-bf="servicio-pendiente">Pendiente de verificar</button>');
 }
 function dibujarSinServicio(s){
  etapa(s,2);
  el(s,'bf-panel').innerHTML=`<h3>Resultado del ciclo confirmado sin servicio</h3><dl class="bf-resumen"><dt>Inicio del ciclo</dt><dd>${esc(typeof fechaClara==='function'?fechaClara(s.c.inicio_ciclo):s.c.inicio_ciclo)}</dd><dt>Fecha efectiva real de baja</dt><dd><strong>${esc(typeof fechaClara==='function'?fechaClara(s.fecha):s.fecha)}</strong></dd><dt>Total a pagar de este ciclo</dt><dd>$0.00</dd><dt>Destino</dt><dd>Sin pago</dd></dl><p>Se guardarán la clasificación, el papel justificativo en cero y la baja en una sola operación. No se genera cheque ni pago. Los ciclos anteriores conservan sus derechos y comprobantes.</p><label><input id="bf-confirma-servicio" type="checkbox" ${s.confirmacionServicio?'checked':''}> Confirmo que no hubo trabajo efectivo en este ciclo y que la fecha de baja mostrada es la real.</label>`;
  acciones(s,'<button type="button" class="btn" data-bf="volver">Regresar</button><button type="button" class="btn dark" id="pr-usar" data-bf="revisar">Continuar a revisión</button>');
 }
 // Datos del crédito FONACOT activo para orientar la captura; el importe del finiquito sale de NOI o de la cédula.
 function bajaFonacotAyuda(descuentos){
  const ds=(descuentos||[]).filter(d=>d.tipo==='FONACOT'&&d.activo);
  if(!ds.length)return '';
  const txt=ds.map(d=>{const m=Number(d.cuota_mensual),c=Number(d.monto);return [Number.isFinite(m)&&m>0?'cuota mensual $'+money(m):'',Number.isFinite(c)&&c>0?'retención por periodo $'+money(c):''].filter(Boolean).join(' · ')||'crédito activo';}).join(' | ');
  return `<p class="fhint">Crédito FONACOT activo: ${esc(txt)}. Captura el importe que NOI o la cédula retienen en este finiquito.</p>`;
 }
 // El tipo de separación sale del motivo y de los años cumplidos; se puede cambiar. Con «OTRO» hay que elegirlo.
 function proponerEscenario(s){
  const lista=el(s,'pr-despido');if(!lista||typeof prEscenarioSugerido!=='function')return;
  const sugerido=prEscenarioSugerido(s.motivo,prAntiguedadLegal(s.c.inicio_ciclo,s.fecha).completos);
  if(sugerido==='')lista.insertAdjacentHTML('afterbegin','<option value="">Elige el tipo de separación</option>');
  lista.value=sugerido;
  if(!['NO',''].includes(sugerido)&&el(s,'pr-planta-legal'))el(s,'pr-planta-legal').value='SI';
 }
 function dibujarCalculo(s){
  if(s.servicio==='SI')return dibujarSinServicio(s);
  etapa(s,2);
  s.noi={trabajador_id:s.w.id,estado:'LISTO',datos:s.c.noi};
  globalThis._PR_NOI_AJUSTE=s.noi;
  globalThis._PR_REVISION_ENTRADAS=null;
  const requiereFonacot=s.c.descuentos.some(d=>d.tipo==='FONACOT'&&d.activo);
  const p=s.c.papel;
  el(s,'bf-panel').innerHTML=`<h3>Calcular finiquito y vincular el papel</h3>${prFormulario(s.w,s.fecha,true,s.c.dias_semana||null)}
    <section class="bf-papel"><h4>Papel de prestaciones</h4>
      <p>${p?`Revisión ${esc(p.revision)} localizada para esta fecha · huella ${esc(p.huella)}`:'Se preparará un papel versionado.'}</p>
      ${p?'<button type="button" class="btn" data-bf="papel">Cargar datos del papel</button>':''}
      <div class="grid bf-grid">
        <div><label for="bf-precision">ISR del papel con precisión completa (opcional)</label><input id="bf-precision" type="number" step="any" min="0" value="${esc(s.precision)}"></div>
        ${requiereFonacot?`<div><label for="bf-fonacot">FONACOT retenido en el finiquito ($, obligatorio; 0 si no se retiene)</label><input id="bf-fonacot" type="number" min="0" step=".01" value="${esc(s.fonacot)}">${bajaFonacotAyuda(s.c.descuentos)}</div>`:''}
        <div><label for="bf-referencia">Referencia NOI o del soporte${requiereFonacot?' (obligatoria: soporte del FONACOT)':' cuando hay ajuste'}</label><input id="bf-referencia" maxlength="300" value="${esc(s.referencia)}"></div>
      </div><div id="bf-comparacion" class="fhint" aria-live="polite"></div>
      <button type="button" class="btn" data-bf="comparar">Comparar con el papel</button>
    </section>`;
  el(s,'pr-out').insertAdjacentHTML('beforebegin',`<section class="bf-papel bf-d001" aria-labelledby="bf-d001-titulo">
    <h4 id="bf-d001-titulo">Ajuste de redondeo D001 recomendado para NOI</h4>
    <div id="bf-d001-vista" aria-live="polite"></div>
    <p class="fhint">La propuesta conserva el neto redondeado del papel al sumar los conceptos de NOI a centavos. Requiere confirmación al continuar.</p>
    <button type="button" class="btn" id="bf-d001-aplicar" data-bf="d001" disabled>Usar D001 recomendado</button>
  </section>`);
  acciones(s,'<button type="button" class="btn" data-bf="volver">Regresar</button><button type="button" class="btn dark" id="pr-usar" data-bf="revisar">Continuar a revisión</button>');
  if(typeof prPrepararVacaciones==='function')prPrepararVacaciones(s.w,s.c.prestaciones_fuente);
  proponerEscenario(s);
  for(const [k,v] of s.campos){const n=el(s,k);if(n){if(n.type==='checkbox')n.checked=v;else n.value=v;}}
  if(el(s,'pr-validado-legal')?.checked)globalThis._PR_REVISION_ENTRADAS=prHuellaRevision();
  if(s.papelEntrada&&s.papelEntrada.id===p?.id&&s.papelEntrada.huella===p.huella)cargarPapel(s);
  else calcPrestaciones(s.w.id);
  actualizarD001(s);
  const panel=el(s,'pr-faltas-hist');
  s.evidencia=s.c.prestaciones_fuente;
  s.lectura=Promise.resolve(s.evidencia);
  panel.innerHTML=window.PLATINUM_PRESTACIONES_FUENTES.panel(s.evidencia);

 }
 function cargarPapel(s){
  const p=s.c.papel,e=p?.entradas;
  if(!e||e.fecha_alta!==s.c.inicio_ciclo||Number(e.sd)!==Number(s.w.sd))throw Error('El papel tiene otra base salarial o ciclo.');
  el(s,'f-pr-dias').value=e.dias_pendientes;
  if(el(s,'pr-dias-ok'))el(s,'pr-dias-ok').checked=false;
  for(const [k,campo] of [['pr-vac-pend','vacaciones_pendientes'],['pr-prima-pend','prima_pendiente'],['pr-vac-ant','vacaciones_anteriores'],['pr-vac-motivo','vacaciones_motivo']])
   if(el(s,k)&&e[campo]!=null&&e[campo]!=='')el(s,k).value=e[campo];
  if(el(s,'pr-vac-decision')&&Number(e.vacaciones_anteriores)>0)el(s,'pr-vac-decision').value='INCLUIR';
  el(s,'pr-isr-noi').value=p.resultado.d001;
  if(el(s,'f-pr-info-dias'))el(s,'f-pr-info-dias').value=e.dias_infonavit??'';
  el(s,'bf-precision').value=e.isr_precision??'';
  s.papelEntrada=p;
  calcPrestaciones(s.w.id);
  if(el(s,'bf-comparacion'))el(s,'bf-comparacion').textContent='Campos compatibles precargados. Revisa diferencias en días, créditos e ISR.';
 }
 function guardarCampos(s){
  s.campos=bajaCamposPrestaciones();
  s.referencia=el(s,'bf-referencia').value.trim();
  s.fonacot=el(s,'bf-fonacot')?.value??'';
  s.precision=el(s,'bf-precision').value;
 }
 function propuesta(s){
  guardarCampos(s);
  calcPrestaciones(s.w.id);
  const a=structuredClone(globalThis._PR_AUDIT);
  if(!a||a.invalido||a.trabajador_id!==s.w.id||a.periodo!==s.fecha||!Number.isFinite(a.monto_modelo)||!Number.isFinite(a.monto_aplicado))throw Error('El cálculo del finiquito está incompleto.');
  if(a.entradas.escenario_separacion==='')throw Error(a.falta_confirmar);
  if(a.requiere_noi_manual||a.requiere_revision_legal)throw Error('Confirma el neto NOI y las validaciones que corresponden a este caso.');
  const legal=a.entradas.escenario_separacion!=='NO';
  if(legal&&s.motivo!==prMotivoSeparacion(a.entradas.escenario_separacion))throw Error('La causal de la baja y el escenario jurídico no coinciden.');
  // 10/12/2026: con crédito FONACOT activo el importe retenido en el finiquito y su soporte son obligatorios (también lo exige
  // el servidor); los mensajes ahora dicen qué campo falta y qué capturar.
  const campoFon=el(s,'bf-fonacot');
  if(campoFon&&String(s.fonacot??'').trim()==='')throw Error('Falta el FONACOT del finiquito: captura en «FONACOT retenido en el finiquito» el importe que descuenta NOI o la cédula FONACOT en esta baja (escribe 0 si no se retiene).');
  const fon=campoFon?prMontoLegal(s.fonacot,'FONACOT retenido en el finiquito',{centavos:true}):0;
  if(campoFon&&s.referencia.length<3)throw Error('Falta el soporte del FONACOT: escribe en «Referencia NOI o del soporte» de dónde sale el importe (p. ej. «NOI finiquito» o «cédula FONACOT»), mínimo 3 caracteres.');
  a.resultado.fonacot=fon;
  a.monto_modelo=redondearCentavos(a.monto_modelo-fon);
  if(a.entradas.noi_manual==null)a.monto_aplicado=a.monto_modelo;
  else if(s.referencia.length<3)throw Error('Indica la referencia del neto conciliado con NOI.');
  if(a.monto_aplicado<0||a.monto_aplicado===0&&a.entradas.noi_manual==null)throw Error('Captura el neto cero sólo cuando esté confirmado.');
  a.resultado.modelo_total=a.monto_modelo;
  a.resultado.aplicado=a.monto_aplicado;
  a.ajuste_noi=redondearCentavos(a.monto_aplicado-a.monto_modelo);
  if(legal)return {a,e:null,reutiliza:false,legal};
  let e=ppfEntradas(s.w,s.fecha,a);
  e.credito=String(redondearCentavos(Number(a.resultado.infonavit||0)+fon));
  e.isr_precision=s.precision;
  if(s.papelEntrada?.id===s.c.papel?.id&&s.papelEntrada?.entradas){
    for(const k of ['fecha_pago','exento_ag_usado','exento_pv_usado'])e[k]=s.papelEntrada.entradas[k];
    // Si el D001 del papel fue automático, conserva esa modalidad al coincidir.
    if(!s.papelEntrada.entradas.d001&&Number(e.d001)===Number(s.papelEntrada.resultado.d001))e.d001='';
  }
  const r=ppfModelo(e),p=s.c.papel, reutiliza=bajaPapelCompatible(p,e);
  return {a,e:reutiliza?p.entradas:e,r,reutiliza,legal};
 }
 function actualizarD001(s){
  const vista=el(s,'bf-d001-vista'),boton=el(s,'bf-d001-aplicar');
  if(!vista||s.paso!==2)return;
  boton.disabled=true;
  try{
    const q=propuesta(s);
    if(q.legal){vista.textContent='Confirma el ISR ordinario con el respaldo de separación.';return;}
    const r=q.r,ajuste=redondearCentavos(r.d001_propuesto-r.d001);
    vista.innerHTML=`<dl class="bf-resumen">
      <dt>ISR matemático</dt><dd>$${esc(r.isr_calculado.toFixed(8))}</dd>
      <dt>ISR del papel con precisión completa</dt><dd>$${esc(r.isr_precision)}</dd>
      <dt>D001 actual</dt><dd>$${money(r.d001)}</dd>
      <dt>D001 recomendado para NOI</dt><dd><strong>$${money(r.d001_propuesto)}</strong></dd>
      <dt>Ajuste de redondeo</dt><dd>${ajuste>0?'+':ajuste<0?'−':''}$${money(Math.abs(ajuste))}</dd>
      <dt>Neto del papel antes de créditos</dt><dd>$${money(r.neto_papel)}</dd>
      <dt>Neto NOI actual antes de créditos</dt><dd>$${money(r.neto_noi)}</dd></dl>`;
    boton.disabled=!Number.isFinite(r.d001_propuesto)||r.d001_propuesto<0||r.d001_propuesto>r.bruto_noi;
  }catch(error){vista.textContent=error.message;}
 }
 function comparar(s,q){
  const p=s.c.papel;
  if(q.legal){el(s,'bf-comparacion').textContent='Se vinculará el respaldo de separación validado por el administrador.';return;}
  const diff=p&&!q.reutiliza?` Revisar cambios: D001 $ ${money(p.resultado.d001)} → $ ${money(q.r.d001)}, neto del papel $ ${money(p.resultado.neto_con_credito)} → $ ${money(q.r.neto_con_credito)}.`:'';
  el(s,'bf-comparacion').textContent=(q.reutiliza?'Se reutilizará la revisión '+p.revision+'.':p?'Se preparará una nueva revisión.':'Se preparará el primer papel.')+
    ' ISR matemático '+q.r.isr_calculado.toFixed(6)+' · D001 $'+money(q.r.d001)+' · neto del papel $'+money(q.r.neto_con_credito)+'.'+diff;
 }
 async function revisar(s){
  if(s.servicio==='SI'){
   if(!el(s,'bf-confirma-servicio')?.checked)throw Error('Confirma el ciclo sin servicio y su fecha efectiva.');
   s.confirmacionServicio=true;s.propuesta={legal:false,reutiliza:false,e:null,confirmar_isr:false,a:{monto_modelo:0,monto_aplicado:0,entradas:{noi_manual:null,escenario_separacion:'NO'}}};
   dibujarRevision(s);return;
  }
  const boton=el(s,'pr-usar');boton.disabled=true;
  const revision=s.edicion;
  try{
    const q=propuesta(s);
    if(q.a.falta_confirmar)throw Error(q.a.falta_confirmar);
    if(s.c.dias_semana)q.a.entradas.dias_salario_propuestos=Number(s.c.dias_semana.propuestos);
    if(bajaAjusteMayor(q.a)&&!esAdmin())throw Error('El neto capturado difiere $'+money(Math.abs(q.a.ajuste_noi))+' del cálculo. Un ajuste de ese tamaño requiere que el administrador revise y confirme esta baja.');
    comparar(s,q);
    const ev=await s.lectura;
    if(!vigente(s)||s.paso!==2)return;
    if(s.edicion!==revision)throw Error('Cambió la captura. Revisa el cálculo actualizado.');
    if(!ev)throw Error('No se verificaron faltas y aguinaldo del ciclo.');
    window.PLATINUM_PRESTACIONES_FUENTES.decision(ev);
    if(!q.legal&&(q.r.d001!==q.a.resultado.isr||q.r.neto_con_credito!==q.a.monto_modelo)){
      throw Error('El papel y el cálculo individual difieren. Pulsa «Usar D001 recomendado» para igualar el redondeo; si sigue igual, revisa los créditos y el neto.');
    }
    q.confirmar_isr=!!(q.e&&(q.e.d001!==''||q.e.isr_precision!=='')&&!q.reutiliza);
    if(q.confirmar_isr&&!confirm('¿Confirmas el ISR de este papel? ISR matemático '+q.r.isr_calculado.toFixed(6)+' · D001 $'+money(q.r.d001)+'.'))return;
    s.propuesta=q;
    dibujarRevision(s);
  }finally{if(boton.isConnected)boton.disabled=false;}
 }
 function dibujarRevision(s){
  const q=s.propuesta,c=s.c,n=q.a.monto_aplicado,{metodos,aviso}=bajaTransferenciasFiniquito(s.servicio==='NO'?{...c,servicio:'CON_SERVICIO'}:c,n);
  if(c.transferencia&&Number(c.transferencia.importe)!==n)throw Error('El destino por transferencia tiene otro importe. Concilia antes de confirmar.');
  etapa(s,3);
  el(s,'bf-panel').innerHTML=`<h3>Revisar y confirmar</h3><dl class="bf-resumen">
    <dt>Ciclo</dt><dd>${esc(typeof fechaClara==='function'?fechaClara(c.inicio_ciclo):c.inicio_ciclo)}</dd><dt>Fecha efectiva</dt><dd>${esc(typeof fechaClara==='function'?fechaClara(s.fecha):s.fecha)}</dd><dt>Motivo</dt><dd>${esc(s.motivo)} ${esc(s.detalle)}</dd>
    <dt>Periodo</dt><dd>${esc(c.periodicidad)} · ${esc(typeof periodoBreve==='function'?periodoBreve(c.semana_fecha):'S'+c.semana_fecha)} · ${esc(typeof fechaClara==='function'?fechaClara(c.periodo.desde):c.periodo.desde)} a ${esc(typeof fechaClara==='function'?fechaClara(c.periodo.hasta):c.periodo.hasta)}</dd>
    ${bajaDesgloseRevision(s,q.a)}
    <dt>Papel</dt><dd>${q.legal?'Respaldo jurídico revisado':q.reutiliza?'Revisión '+esc(c.papel.revision)+' · '+esc(c.papel.huella):'Se guardará revisión '+((c.papel?.revision||0)+1)}</dd>
    <dt>Neto del cálculo</dt><dd>$${money(q.a.monto_modelo)}</dd><dt>Importe que se aplicará</dt><dd><strong>$${money(n)}</strong>
      ${q.a.entradas.noi_manual!=null?' · conciliado con NOI':''}</dd><dt>Documento</dt><dd>${esc(bajaDocumento(s.motivo,q.a.entradas.escenario_separacion))}</dd>
    </dl>${aviso}<label for="bf-destino">Destino de pago</label><select id="bf-destino">${metodos.map(m=>`<option value="${m}">${destinos[m]}</option>`).join('')}</select>
    ${q.a.entradas.noi_manual!=null?`<p>Referencia: ${esc(s.referencia)}</p>${bajaAjusteMayor(q.a)?`<p role="alert" style="color:var(--amber)">El neto difiere $${money(Math.abs(q.a.ajuste_noi))} del cálculo: requiere tu visto bueno como administrador.</p><label for="bf-motivo-ajuste">Motivo del ajuste (obligatorio)</label><input id="bf-motivo-ajuste" maxlength="400" value="${esc(s.motivoAjuste)}" placeholder="Qué concepto cambia y por qué">`:''}<label class="bf-check"><input type="checkbox" id="bf-neto-confirmado"> Confirmo el neto conciliado de $ ${money(n)}</label>`:''}
    <p class="fhint">${c.corta&&c.servicio!=='CON_SERVICIO'?'Se registrará o conservará el seguimiento de servicio efectivo. ':''}
      El movimiento IMSS y la entrega o dispersión se gestionan en sus controles correspondientes.</p>`;
  acciones(s,`<button class="btn" type="button" data-bf="volver">Regresar</button><button class="btn danger" id="baja-btn" type="button" onclick="doBaja('${esc(s.w.id)}')">Confirmar baja</button>`);
 }
 function registrado(s,d){
  s.resultado=d;s.cambios=false;
  if(d.trabajador?.id===s.w.id){
    s.w=d.trabajador;
    window.PLATINUM_PERSONAL?.aplicarFila(s.w,undefined,true);
    window.PLATINUM_FICHA?.actualizar?.(s.w);
  }
  if(d.caso?.id)window.PLATINUM_DATOS?.aplicar({table:'control_altas_bajas_cortas',eventType:'UPDATE',new:d.caso});
  if(d.cheque?.id)window.PLATINUM_DATOS?.aplicar({table:'cheques',eventType:'INSERT',new:d.cheque});
  el(s,'bf-estatus').textContent=s.w.estatus;
  mensaje(s,d.recuperada?'Baja recuperada con el mismo identificador.':'Baja registrada.');
  dibujarRegistrada(s,d);
 }
 /* Lo que queda por hacer con una baja ya registrada, en el orden en que se hace. */
 function bajaPasos(s,b){
  const w=s.w,imss=estadoAcuseIMSS(w,'BAJA'),cheque=!!(b?.cheque_id||b?.destino==='CHEQUE');
  const boton=(accion,texto)=>`<button type="button" class="btn" style="flex:none" data-bf="${accion}">${texto}</button>`;
  return [
   {titulo:'Documento de separación',detalle:'Imprímelo para firma.',boton:boton('documento','Imprimir documento')},
   {titulo:'Baja ante el IMSS',hecho:imss.presentada,detalle:imss.presentada?`Anotada como presentada${w.fecha_mov_imss?' el '+esc(fmtD(w.fecha_mov_imss)):''}.${imss.ok?'':' Falta guardar el PDF del acuse en su expediente.'}`:'Todavía no está anotada. Preséntala y guarda su acuse.',
    boton:puedeEditarTrabajador()?boton('imss',imss.presentada?'Corregir':'Registrar'):''},
   {titulo:'Pago del finiquito',detalle:b?esc(destinos[b.destino]||b.destino)+'.':'Revisa cómo quedó registrado.',boton:boton('pagos',cheque?'Ver cheque':'Ver pago')}
  ];
 }
 function dibujarRegistrada(s,d){
  const b=d?.operacion_id?d:null,w=s.w;
  const fecha=b?.fecha||w.fecha_baja;
  const misma=w.estatus==='BAJA'&&w.fecha_baja===fecha;
  el(s,'bf-panel').innerHTML=`<h3>${b||misma?'Baja registrada':'Papel de prestaciones del ciclo anterior'}</h3>
    <p>${esc(fecha?(typeof fmtD==='function'?fmtD(fecha):fecha):'Fecha no disponible')} · ${esc(b?.motivo||w.motivo_baja||'Motivo por consultar')} ·
    ${b?.neto!=null?'$'+money(b.neto):misma&&w.monto_finiquito!=null?'$'+money(w.monto_finiquito):'Importe aplicado por consultar'}</p>
    ${b?`<p>${esc(destinos[b.destino]||b.destino)} ${b.cheque_id?'· cheque pendiente registrado':''}
      ${b.servicio?'· '+esc(BAJA_SERVICIO[b.servicio]||BAJA_SERVICIO.REVISAR):''}</p>${b.papel_revision?`<p class="fhint">Papel de prestaciones guardado · revisión ${esc(b.papel_revision)}.</p>`:''}`:''}
    ${(b?.correcciones||[]).map(x=>`<p class="fhint">Importe corregido de $${money(x.importe_anterior)} a <b>$${money(x.importe_nuevo)}</b> por ${esc(x.por)} el ${esc(fmtD(x.fecha))} · ${esc(x.motivo)}</p>`).join('')}
    ${misma?`<h4 style="margin-top:14px">Qué sigue</h4><ol id="bf-sigue" style="list-style:none;padding:0;margin:0">${bajaPasos(s,b).map((x,i)=>`<li style="display:flex;gap:10px;align-items:center;justify-content:space-between;border:1px solid var(--${x.hecho?'green':'line'});border-radius:8px;padding:9px 12px;margin-top:8px${x.hecho?';background:var(--green-bg)':''}"><span style="min-width:0"><b>${i+1}. ${x.hecho?'✔ ':''}${x.titulo}</b><br><span class="fhint">${x.detalle}</span></span>${x.boton}</li>`).join('')}</ol>
    <h4 style="margin-top:14px">Consultar</h4>`:''}
    ${b?.papel_id||fecha?'<button type="button" class="btn" data-bf="ver-papel">Ver papel de prestaciones</button>':''}
    <button type="button" class="btn" data-bf="expediente">Expediente</button>
    <button type="button" class="btn" data-bf="historial">Historial</button>
    ${misma?'':'<button type="button" class="btn" data-bf="pagos">Seguimiento de pago</button>'}
    ${b?.servicio?'<button type="button" class="btn" data-bf="servicio">Seguimiento de altas y bajas</button>':''}
    ${misma&&puedeEditarTrabajador()?`<h4 style="margin-top:14px">Si algo salió mal</h4>${puedeEliminarCheque()?'<button type="button" class="btn" data-bf="corregir-importe">Corregir importe</button> ':''}<button type="button" class="btn" data-bf="revertir">Revertir baja por error</button>`:''}`;
  acciones(s,'<button class="btn" type="button" data-bf="cerrar">Cerrar</button>');
 }
 async function verPapel(s){
  const b=s.resultado,f=b?.fecha||s.fecha;
  if(!b?.papel_id){(s.anidado?closeModal2:closeModal)();return ppfAbrirEditor(s.w.id,f);}
  const {data:p,error}=await sb.from('prestaciones_papeles').select('id,fecha_baja,revision,huella,entradas,resultado')
    .eq('id',b.papel_id).eq('obra_id',s.obra).eq('trabajador_id',s.w.id).single();
  if(!vigente(s))return;
  if(error||!p||p.fecha_baja!==f||p.huella!==b.papel_huella)throw Error(error?.message||'El papel no coincide con la baja confirmada.');
  const r=p.resultado;
  modal2(`<div class="m-head"><h2>Papel aplicado · revisión ${esc(p.revision)}</h2><button class="x" onclick="closeModal2()" aria-label="Cerrar">×</button></div>
    <div class="m-body"><p>#${esc(s.w.no_trab)} ${esc(fullName(s.w))} · baja efectiva ${esc(typeof fechaClara==='function'?fechaClara(p.fecha_baja):p.fecha_baja)}</p>
    <dl class="bf-resumen"><dt>ISR matemático</dt><dd>${esc(r.isr_calculado)}</dd>
    <dt>ISR del papel</dt><dd>${esc(r.isr_precision)}</dd><dt>D001</dt><dd>$${money(r.d001)}</dd>
    <dt>Neto del papel</dt><dd>$${money(r.neto_con_credito)}</dd><dt>Neto aplicado</dt><dd>$${money(b.neto)}</dd></dl>
    <p class="fhint">Huella ${esc(p.huella)}</p></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Volver a la baja</button></div>`,'md');
 }
 async function confirmar(id){
  const s=BAJA_FLUJO;
  if(!s||id!==s.w.id||s.paso!==3||s.enviando||s.resultado||!vigente(s)||!puedeEditarTrabajador())return;
  const q=s.propuesta, destino=el(s,'bf-destino').value, confirmar_neto=!!el(s,'bf-neto-confirmado')?.checked;
  if(q.a.entradas.noi_manual!=null&&!confirmar_neto){impide(s,'Confirma el neto conciliado.');return;}
  s.motivoAjuste=el(s,'bf-motivo-ajuste')?.value.trim()||'';
  if(bajaAjusteMayor(q.a)&&s.motivoAjuste.length<10){impide(s,'Escribe el motivo del ajuste al neto (mínimo 10 letras).');return;}
  const deMas=bajaDiasDeMas(s,q.a);
  if(deMas&&!confirm(deMas)){impide(s,'No se registró la baja. Pulsa «Regresar» para corregir los días trabajados por pagar.');return;}
  const payload={...identidad(s),motivo:s.motivo,detalle:s.detalle,referencia:s.referencia,destino,
    firma:s.c.firma,servicio_respuesta:s.c.corta?s.servicio:null,confirmar_sin_servicio:s.servicio==='SI'&&s.confirmacionServicio,calculo:q.a,entradas_papel:q.e,confirmar_isr:q.confirmar_isr,confirmar_neto,motivo_ajuste:s.motivoAjuste||null};
  const boton=el(s,'baja-btn');s.enviando=true;boton.disabled=true;
  try{
    if(s.intento){
      const d=await rpc('ESTADO',identidad(s));
      if(!vigente(s))return;
      if(d.estado==='REGISTRADA'){registrado(s,d);return;}
    }
    s.intento=true;
    mensaje(s,'Registrando baja, papel, finiquito y destino…');markWrite();
    const d=await rpc('CONFIRMAR',payload);
    if(!vigente(s))return;
    if(d.operacion_id!==s.op||d.estado!=='REGISTRADA')throw Error('No se pudo confirmar el registro. Consulta el estado.');
    registrado(s,d);
  }catch(error){
    if(!vigente(s))return;
    try{
      const d=await rpc('ESTADO',identidad(s));
      if(!vigente(s))return;
      if(d.estado==='REGISTRADA'){registrado(s,d);return;}
    }catch{if(vigente(s))impide(s,'No se confirmó la respuesta. Al reintentar se consultará primero la misma operación.');return;}
    impide(s,error.message);
  }finally{s.enviando=false;if(boton.isConnected)boton.disabled=false;}
 }
 async function abrir(id,o={}){
  const w=WORKERS.find(x=>x.id===id&&x.obra_id===OBRA?.id&&!x.eliminado)||
    (o.trabajador?.id===id&&o.trabajador.obra_id===OBRA?.id&&!o.trabajador.eliminado?o.trabajador:null);
  if(!w||!USER||typeof SOLO_CONTRATOS!=='undefined'&&SOLO_CONTRATOS)return;
  const ver=o.ver||w.estatus==='BAJA';
  if(!ver&&(!puedeEditarTrabajador()||!['ACTIVO','PENDIENTE'].includes(w.estatus)))return toast('No puedes registrar una baja para esta ficha.','err');
  if(BAJA_FLUJO?.host?.isConnected)return;
  const s={w,obra:w.obra_id,usuario:USER.id,fecha:o.papel?.fecha_baja||o.fecha||(ver?w.fecha_baja:today()),
    motivo:'',detalle:'',referencia:'',fonacot:'',precision:'',motivoAjuste:'',campos:o.campos||[],papelEntrada:o.papel,op:_uuid(),edicion:0};
  const html='<div id="bf-flujo">'+encabezado(w,ver)+'</div>';
  s.anidado=!o.reemplazar&&!!$('modals').querySelector('.overlay');
  if(s.anidado)modal2(html,'lg prestaciones-form baja-finiquito-form');else modal(html,'lg prestaciones-form baja-finiquito-form');
  s.host=$('bf-flujo');BAJA_FLUJO=s;
  const cerrar=()=>s.anidado?closeModal2():closeModal();
  // La casilla «He revisado…» dispara input antes que change: recalcular en medio la desmarcaba y ninguna separación con
  // prima o indemnización podía confirmarse. Su propio change ya recalcula.
  s.host.oninput=e=>{if(!s.resultado&&!ver){s.cambios=true;s.edicion++;if(s.paso===2&&e?.target?.id!=='pr-validado-legal')actualizarD001(s);}};
  s.host.onclick=async e=>{
    const accion=e.target.closest('[data-bf]')?.dataset.bf;
    if(!accion||s.enviando||!vigente(s))return;
    try{
      if(accion==='cerrar')return cerrar();
      if(accion==='calcular'){try{return await cargarCalculo(s);}catch(error){if(/calendario validado|periodo NOI/i.test(error.message))sinCalendario(s,error);throw error;}}
      if(accion==='calendario'){
        if(!antesCerrar())return;
        return window.PLATINUM_ARCHIVO_LIBRE?.abrir({obra_id:s.obra,fecha:s.fecha,calendario:true,volver:'baja',trabajador_id:s.w.id,fecha_baja:s.fecha,
          aviso:'Incorpora en «Calendario NOI» el periodo que contiene '+(typeof fechaClara==='function'?fechaClara(s.fecha):s.fecha)+' con su número y fechas del reporte NOI. Después pulsa «Volver».'});
      }
      if(['sin-servicio','con-servicio','servicio-pendiente'].includes(accion)){
       s.servicio=accion==='sin-servicio'?'SI':accion==='con-servicio'?'NO':'PENDIENTE';
       if(s.servicio!=='SI'&&s.c.aguinaldo_periodo)throw Error('Hay una aplicación de aguinaldo en este periodo; revisa su cobertura.');
       dibujarCalculo(s);return;
      }
      if(accion==='revertir')return abrirReversionBaja(s.w.id);
      if(accion==='papel'){cargarPapel(s);actualizarD001(s);return;}
      if(accion==='comparar')return comparar(s,propuesta(s));
      if(accion==='d001'){
        const q=propuesta(s);
        if(q.legal)throw Error('Confirma el ISR ordinario con el respaldo de separación.');
        el(s,'pr-isr-noi').value=q.r.d001_propuesto.toFixed(2);
        s.cambios=true;s.edicion++;actualizarD001(s);
        return mensaje(s,'D001 propuesto capturado. Se pedirá confirmación al continuar.');
      }
      if(accion==='revisar')return await revisar(s);
      if(accion==='volver'){if(s.paso===1){dibujarDatos(s);}else if(s.paso===2){if(s.servicio!=='SI')guardarCampos(s);s.servicio=null;dibujarDatos(s);}else dibujarCalculo(s);return;}
      if(accion==='corregir-importe')return await openCorregirFiniquito(s.w.id,d=>{
        if(!vigente(s))return;
        s.w=d.trabajador;if(s.resultado?.operacion_id)s.resultado={...s.resultado,neto:Number(d.correccion.importe_nuevo),correcciones:[...(s.resultado.correcciones||[]),d.correccion]};
        dibujarRegistrada(s,s.resultado);mensaje(s,'Importe corregido.');
      });
      if(accion==='imss'){
        // El control IMSS se abre encima; al cerrarlo, esta lista se lee de nuevo.
        const capa=s.host.closest?.('.overlay'),personal=window.PLATINUM_PERSONAL;
        if(personal&&!await personal.trabajador(s.w.id,personal.contexto())||!vigente(s))return;
        if(capa){capa._sigue=true;alDestapar(capa,()=>{if(!vigente(s)||!s.host.querySelector('#bf-sigue'))return;s.w={...s.w,...WORKERS.find(x=>x.id===s.w.id)};dibujarRegistrada(s,s.resultado);el(s,'bf-panel').querySelector('[data-bf="pagos"]')?.focus?.({preventScroll:true});});}
        return openIMSSWorker(s.w.id);
      }
      if(accion==='documento'){
        // La carta sustituye esta ventana: al cerrarla o imprimirla se vuelve a la baja, con su pago y su papel.
        const capa=s.host.closest?.('.overlay');if(capa&&s.resultado)capa._reabrir=()=>abrir(s.w.id,{ver:true});
        return generarBajaDoc(s.w.id);
      }
      if(accion==='ver-papel')return await verPapel(s);
      if(accion==='expediente'||accion==='historial'){cerrar();return openDetail(s.w.id,undefined,{seccion:accion});}
      if(accion==='pagos'){
        const sem=s.resultado?.semana_fecha||(s.fecha?semanaNominaDe(s.w,s.fecha):null);
        let esCheque=s.resultado?.cheque_id||s.resultado?.destino==='CHEQUE';
        // Bajas anteriores, sin la operación ligada: se busca si la persona tiene cheque de finiquito.
        if(!esCheque&&!s.resultado?.destino&&typeof loadChequesRapido==='function'){
          await loadChequesRapido(OBRA?.id);if(!vigente(s))return;
          esCheque=(CHEQUES||[]).some(c=>c.trabajador_id===s.w.id&&c.tipo_pago==='FINIQUITO');
        }
        cerrar();if(s.anidado&&typeof closeModal==='function')closeModal();
        if(!esCheque||!window.PLATINUM_CONCILIADOR_SEMANAL?.cheques)return window.PLATINUM_CONCILIADOR_SEMANAL?.abrir(null,sem);
        const obra=s.obra;await window.PLATINUM_CONCILIADOR_SEMANAL.cheques();
        // La lista termina de dibujarse después: se espera a que esta persona aparezca en su filtro para no dejar abiertos los cheques de todos.
        const lista=()=>{const n=$('gq-trabajador');return n&&[...n.options].some(o=>o.value===s.w.id)?n:null;};
        for(let i=0;i<100&&!lista()&&OBRA?.id===obra;i++)await new Promise(r=>setTimeout(r,100));
        const persona=OBRA?.id===obra?lista():null;if(persona){persona.value=s.w.id;persona.dispatchEvent(new Event('change',{bubbles:true}));}
        else if(OBRA?.id===obra)toast(`Busca a ${fullName(s.w)} en el filtro de trabajador: su cheque todavía no aparece en la lista.`);
        return;
      }
      if(accion==='servicio'){
        if(!s.resultado&&!confirm('¿Salir del borrador para consultar servicio efectivo?'))return;
        s.cambios=false;cerrar();return openCtrlAltasCortas(s.c?.semana_fecha);
      }
    }catch(error){if(vigente(s))impide(s,error.message);}
  };
  const alVerificar=e=>{
    if(BAJA_FLUJO!==s||!s.host?.isConnected){document.removeEventListener('platinum:fuente-prestaciones',alVerificar);return;}
    if(e.detail?.trabajador_id!==s.w.id||s.resultado||ver)return;
    refrescarFuente(s).catch(error=>{if(vigente(s))mensaje(s,error.message);});
  };
  document.addEventListener('platinum:fuente-prestaciones',alVerificar);
  if(!ver){dibujarDatos(s);return;}
  mensaje(s,'Consultando el registro de la baja…');
  try{
    const d=await rpc('VER',identidad(s));
    if(!vigente(s))return;
    s.w=d.trabajador;s.resultado=d.operacion||{fecha:s.fecha};mensaje(s,'');
    dibujarRegistrada(s,d.operacion);
  }catch(error){if(vigente(s)){mensaje(s,error.message);acciones(s,'<button class="btn" type="button" data-bf="cerrar">Cerrar</button>');}}
 }
 window.PLATINUM_BAJA=Object.freeze({abrir,confirmar,antesCerrar});
})();

/* Corrección del importe de una baja ya registrada. El servidor guarda motivo, quién y valor anterior; con un cheque
   expedido o una transferencia sólo permite igualar la ficha a ese documento. */
async function openCorregirFiniquito(id,luego){
  const w=WORKERS.find(x=>x.id===id),obra=OBRA?.id,capa=()=>document.querySelector('#cf-importe')?.closest('.overlay');
  if(!w||!obra)return toast('No se encontró al trabajador en este centro.','err');
  const {data:d,error}=await sb.rpc('control_finiquito_correccion',{p_accion:'CONSULTAR',p:{obra_id:obra,trabajador_id:id}});
  if(error)return toast('No se pudo consultar el finiquito: '+error.message,'err');
  if(OBRA?.id!==obra||capa())return;
  const c=d.cheque,fijo=d.importe_fijo!=null?Number(d.importe_fijo):null,impide=d.bloqueo||(!d.puede_corregir?'Sólo administración o la contadora autorizada pueden corregir un finiquito registrado.':'');
  ($('modals').querySelector('.overlay')?modal2:modal)(`<div class="m-head"><h2>Corregir importe del finiquito</h2><button class="x" onclick="closeModal2()" aria-label="Cerrar">×</button></div>
    <div class="m-body"><p>#${esc(w.no_trab)} ${esc(fullName(w))} · baja del ${esc(fmtD(d.fecha_baja))}</p>
    <dl class="bf-resumen"><dt>Importe en la ficha</dt><dd>${d.importe_actual!=null?'$'+money(d.importe_actual):'Sin importe'}</dd>
    <dt>Cheque de finiquito</dt><dd>${c?`${esc(c.semana)} · ${esc(c.estatus)}${c.numero?' · '+esc(c.numero):''} · $${money(c.importe)}`:'Sin cheque'}</dd>
    <dt>Cálculo guardado</dt><dd>${d.importe_calculado!=null?'$'+money(d.importe_calculado):'Sin cálculo registrado'}</dd></dl>
    ${fijo!=null?`<p role="note">Este finiquito ya tiene respaldo en ${esc(d.respaldo)}: la ficha sólo se puede igualar a <b>$${money(fijo)}</b>.</p>`
      :c?'<p class="fhint">También se corrige el cheque pendiente, para que ficha y cheque digan lo mismo.</p>':''}
    <label for="cf-importe">Importe correcto ($)</label><input id="cf-importe" type="number" min="0" step=".01" value="${esc(fijo??'')}" ${fijo!=null?'readonly':''}>
    <label for="cf-motivo">Motivo de la corrección (mínimo 10 letras)</label><input id="cf-motivo" maxlength="400" placeholder="Qué estaba mal y con qué documento se comprobó">
    <p id="cf-aviso" role="alert" style="color:var(--red);margin-top:10px">${esc(impide)}</p></div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="cf-guardar" ${impide?'disabled':''}>Guardar corrección</button></div>`,'md');
  const boton=$('cf-guardar'),avisar=t=>{if($('cf-aviso'))$('cf-aviso').textContent=t;};
  boton.onclick=async()=>{
    const importe=$('cf-importe').value.trim(),motivo=$('cf-motivo').value.trim();
    if(!/^\d+(\.\d{1,2})?$/.test(importe))return avisar('Captura un importe válido con máximo dos decimales.');
    if(motivo.length<10)return avisar('Escribe el motivo de la corrección (mínimo 10 letras).');
    if(!confirm(`¿Cambiar el finiquito de ${fullName(w)} de $${money(d.importe_actual||0)} a $${money(importe)}?`))return;
    boton.disabled=true;avisar('');
    try{
      markWrite();
      const {data:r,error:e}=await sb.rpc('control_finiquito_correccion',{p_accion:'CORREGIR',p:{obra_id:obra,trabajador_id:id,importe,motivo,firma:d.firma,confirmado:true}});
      if(e)throw e;
      if(OBRA?.id===obra){window.PLATINUM_PERSONAL?.aplicarFila(r.trabajador,undefined,true);window.PLATINUM_FICHA?.actualizar?.(r.trabajador);
        if(r.cheque)window.PLATINUM_DATOS?.aplicar({table:'cheques',eventType:'UPDATE',new:r.cheque});}
      closeModal2();toast('Importe del finiquito corregido.','ok');luego?.(r);
    }catch(e){avisar('No se guardó la corrección: '+(typeof textoError==='function'?textoError(e):e.message));boton.disabled=false;}
  };
}
/* Bajas cuyo importe en la ficha no coincide con su cheque de finiquito, comparando sólo el cheque de ese mismo ciclo. */
async function openFiniquitosDistintos(){
  const obra=OBRA?.id;if(!obra)return;
  const {data:d,error}=await sb.rpc('control_finiquito_correccion',{p_accion:'DIFERENCIAS',p:{obra_id:obra}});
  if(error)return toast('No se pudo consultar: '+error.message,'err');
  if(OBRA?.id!==obra)return;
  modal(`<div class="m-head"><h2>Ficha distinta del cheque · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
    <div class="m-body"><p class="fhint">Compara cada baja con el cheque de finiquito de ese mismo ciclo. No incluye cheques de una relación laboral anterior.</p>
    ${d.filas.length?ctrlTabla(['No.','Trabajador','Baja','Ficha','Cheque','Diferencia',''],d.filas.map(f=>`<tr><td>${esc(f.numero??'—')}</td><td>${esc(f.nombre)}</td><td>${esc(fmtD(f.fecha_baja))}</td>
      <td>${f.importe_actual!=null?'$'+money(f.importe_actual):'Sin importe'}</td><td>$${money(f.cheque.importe)}<br><small>${esc(f.cheque.semana)} · ${esc(f.cheque.estatus)}</small></td>
      <td>$${money(Number(f.cheque.importe)-(Number(f.importe_actual)||0))}</td>
      <td>${d.puede_corregir?`<button class="btn" onclick="openCorregirFiniquito('${esc(f.trabajador_id)}',openFiniquitosDistintos)">Corregir</button>`:''}</td></tr>`))
      :'<div class="empty">Todas las bajas con cheque de finiquito tienen el mismo importe en la ficha.</div>'}</div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
}
