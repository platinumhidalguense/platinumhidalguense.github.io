/* ---------- CALCULADORA DE PRESTACIONES (LFT) ---------- */
function diasVacaciones(anios){if(anios<1)return 0;if(anios<=5)return 12+2*(anios-1);return 22+2*Math.floor((anios-6)/5);}
/* Días que reducen el aguinaldo: faltas tipo 2 e incapacidades por enfermedad general (LFT 42-II), según la fuente común. */
function desgloseAusencias(fuente,total){
  const eg=Number(fuente?.incapacidades_eg)||0;if(!eg)return 'incidencias activas del periodo laborado';
  const t2=Number(fuente?.faltas_tipo2);
  return `${Number.isFinite(t2)?t2:Math.max(0,total-eg)} falta(s) y ${eg} día(s) de incapacidad por enfermedad general`;
}
/* Días de falta injustificada que no devengaron aguinaldo en el año del
   finiquito. Solo cuenta incidencias FALTA activas, no recurrentes y ocurridas
   entre el inicio de antigüedad (o 1 de enero) y la fecha de cálculo. La semana
   de la obra es la fuente principal; created_at queda como respaldo para datos
   antiguos sin semana. */
function faltasAguinaldo(w,fechaCalculo){
  const f=fechaCalculo instanceof Date?fechaCalculo.toISOString().slice(0,10):String(fechaCalculo).slice(0,10);
  const fuente=window.PLATINUM_PRESTACIONES_FUENTES?.obtener(w,f);
  if(!fuente)throw Error('Espera la lectura de faltas y aguinaldo de esta fecha.');
  return Number(fuente.faltas);
}
function creditoInfonavitActivo(w,fecha){
  const d=(typeof bajaDescuentos==='function'?bajaDescuentos(w):(typeof DESC!=='undefined'?DESC:[])).find(d=>d.trabajador_id===w.id&&d.activo===true&&d.recurrente===true&&String(d.tipo||'').toUpperCase()==='INFONAVIT')||null;
  return d?.infonavit_avisos_historial?.length?infonavitCreditoAFecha(d,fecha||today()):d;
}
function numeroCreditoInfonavit(d){
  if(!d)return '';
  const estructurado=String(d.numero_credito||'').trim();
  if(/^\d{10}$/.test(estructurado))return estructurado;
  return String(d.motivo||'').match(/(?:^|\D)(\d{10})(?!\d)/)?.[1]||'';
}
async function prCargarAjusteNoi(id,estado){
  try{
    const w=WORKERS.find(x=>x.id===id);if(!w)return;
    const {data,error}=await sb.from('historial').select('datos_despues')
      .eq('obra_id',w.obra_id).eq('trabajador_id',id).eq('accion','AJUSTE_FINIQUITO_NOI')
      .order('fecha',{ascending:false}).order('id',{ascending:false}).limit(1).maybeSingle();
    if(globalThis._PR_NOI_AJUSTE!==estado||!$('pr-out'))return;
    if(error)throw Error(error.message);
    estado.estado='LISTO';estado.datos=data&&data.datos_despues||null;
    const a=estado.datos;
    if(a&&a.version==='AJUSTE_NOI_CONCEPTOS_V1'&&w.estatus==='BAJA'&&a.periodo===w.fecha_baja
      &&$('pr-fecha'))$('pr-fecha').value=a.periodo;
    calcPrestaciones(id);
  }catch(e){
    if(globalThis._PR_NOI_AJUSTE!==estado||!$('pr-out'))return;
    estado.estado='ERROR';estado.error=typeof textoError==='function'?textoError(e):e.message;calcPrestaciones(id);
  }
}
function prAjusteNoiAplicable(w,fecha){
  const a=globalThis._PR_NOI_AJUSTE;
  if(!a||a.trabajador_id!==w.id||a.estado!=='LISTO')return null;
  const r=a.datos,v=r&&r.validacion_noi;
  if(!r||r.version!=='AJUSTE_NOI_CONCEPTOS_V1'||!v||r.periodo!==fecha
    ||v.fecha_antiguedad!==iniAntig(w)||Number(v.sd)!==Number(w.sd))return null;
  return v;
}
/* Vacaciones y prima: proporcional del año en curso (menos lo ya disfrutado o pagado por adelantado) más lo ganado y no
   gozado. Única fórmula de la pantalla; el papel (46) y el servidor (prestaciones_calcular) usan la misma. */
function prVacacionesImportes(sd,tabla,diasAnio,x={}){
  const n=k=>Number(x[k])||0,prop=sd*tabla*diasAnio/365;
  return {vacaciones:Math.max(0,prop-sd*n('vacaciones_anticipadas'))+sd*(n('vacaciones_pendientes')+n('vacaciones_anteriores')),
    prima:Math.max(0,prop*0.25-n('prima_anticipada'))+n('prima_pendiente')+sd*n('vacaciones_anteriores')*0.25};
}
/* Tipo de separación que corresponde al motivo de la baja y a los años cumplidos (LFT 162). '' obliga a elegir. */
function prEscenarioSugerido(motivo,completos){
  if(motivo==='DESPIDO JUSTIFICADO (ART. 47 LFT)')return 'JUSTIFICADO';
  if(motivo==='DEFUNCION')return 'DEFUNCION';
  if(motivo==='OTRO')return '';
  return motivo==='RENUNCIA VOLUNTARIA'&&completos>=15?'RENUNCIA15':'NO';
}
function prFechaCorta(f){return typeof fmtD==='function'?fmtD(f):String(f||'');}
/* Propone el saldo del registro una vez por fuente; lo que la persona cambie después se respeta. */
function prPrepararVacaciones(w,fuente){
  const caja=$('pr-vac'),v=fuente?.vacaciones;if(!caja)return;
  if(!v){$('pr-vac-info').textContent='La consulta no entregó el saldo de vacaciones. Actualiza la página antes de calcular.';return;}
  const firma=JSON.stringify(v);if(caja.dataset.fuente===firma)return;
  caja.dataset.fuente=firma;
  $('pr-vac-pend').value=Number(v.pendientes)||0;$('pr-prima-pend').value=(Number(v.prima_pendiente)||0).toFixed(2);
  $('pr-vac-ant').value='';$('pr-vac-decision').value='';$('pr-vac-motivo').value='';
  const n=Number(v.anteriores_dias)||0,dias=x=>{x=Math.round(Number(x)*100)/100;return `${x} día${x===1?'':'s'}`;},previos=typeof avisosFiniquitoPrevio==='function'?avisosFiniquitoPrevio(v):'';
  $('pr-vac-info').innerHTML=(v.anios?`Al ${esc(prFechaCorta(v.aniversario))} cumplió ${v.anios} año(s): ganó ${dias(v.derecho)} y una prima de $${money(v.prima_total)}. Según el registro quedan <b>${dias(v.pendientes)}</b> sin gozar y <b>$${money(v.prima_pendiente)}</b> de prima sin pagar.`
    :'Todavía no cumple un año: sólo corresponde la parte proporcional.')+
    (Number(v.anticipadas)||Number(v.prima_anticipada)?` Del año en curso ya disfrutó o cobró ${dias(v.anticipadas)} y recibió $${money(v.prima_anticipada)} de prima: se restan de la parte proporcional.`:'')+
    (v.anios&&!Number(v.registros)?' No hay ninguna vacación registrada en este ciclo: revisa el expediente antes de confirmar.':'')+(previos?'<br>'+previos:'');
  const primaAnt=Math.round(n*(Number(w.sd)||0)*25)/100,primaSola=Math.round(((Number(v.anteriores_prima)||0)-primaAnt)*100)/100;
  $('pr-vac-anteriores').hidden=!n;
  if(primaSola>0.01)$('pr-vac-info').innerHTML+=`<br><b style="color:var(--amber)">De años anteriores aparecen $${money(primaSola)} de prima sin pago registrado por días que ya gozó: no se suman. Si se deben, inclúyelos en «Prima vacacional pendiente» y escribe el motivo.</b>`;
  $('pr-vac-ant-info').innerHTML=n?`<b>Pendientes de años anteriores según el registro: ${dias(n)}</b> ($${money(n*(Number(w.sd)||0))} de vacaciones y $${money(primaAnt)} de prima). No se suman solos: decide si se pagan. <details><summary style="cursor:pointer">Ver por año</summary>${(v.anteriores||[]).map(a=>`Año ${a.anio} (cumplido el ${esc(prFechaCorta(a.cumplido))}): ${dias(a.pendiente)} de ${Number(a.derecho)} · prima $${money(a.prima)}`).join('<br>')}</details>`:'';
}
/* Lee lo confirmado. `falta` explica qué dato impide continuar a la baja; un número inválido detiene el cálculo. */
function prVacacionesCapturadas(fuente){
  const v=fuente?.vacaciones,cero={vacaciones_pendientes:0,prima_pendiente:0,vacaciones_anteriores:0,vacaciones_anteriores_decision:'',vacaciones_anticipadas:0,prima_anticipada:0,vacaciones_motivo:'',falta:''};
  if(!v||!$('pr-vac'))return {...cero,falta:v?'':'No se recibió el saldo de vacaciones. Actualiza la página antes de continuar.'};
  const max=Number(v.anteriores_dias)||0,decision=max?$('pr-vac-decision').value:'',incluir=decision==='INCLUIR';
  if($('pr-vac-ant'))$('pr-vac-ant').disabled=!incluir;
  const x={vacaciones_pendientes:prMontoLegal($('pr-vac-pend').value,'los días de vacaciones pendientes'),
    prima_pendiente:prMontoLegal($('pr-prima-pend').value,'la prima vacacional pendiente',{centavos:true}),
    vacaciones_anteriores:incluir&&$('pr-vac-ant').value!==''?prMontoLegal($('pr-vac-ant').value,'los días de años anteriores'):0,
    vacaciones_anteriores_decision:decision,vacaciones_anticipadas:Number(v.anticipadas)||0,prima_anticipada:Number(v.prima_anticipada)||0,
    vacaciones_motivo:$('pr-vac-motivo').value.trim(),falta:''};
  if(x.vacaciones_pendientes>366)throw Error('Revisa los días de vacaciones pendientes.');
  if(x.vacaciones_anteriores>max)throw Error('Los días de años anteriores no pueden pasar de '+max+', que es lo pendiente según el registro.');
  const distinto=x.vacaciones_pendientes!==Number(v.pendientes)||x.prima_pendiente!==Number(v.prima_pendiente)||x.vacaciones_anteriores>0;
  $('pr-vac-motivo').placeholder=distinto?'Obligatorio: de dónde sale el cambio':'Sólo si cambias lo propuesto';
  if(max&&!decision)x.falta='Decide si se pagan los días de vacaciones pendientes de años anteriores.';
  else if(incluir&&!x.vacaciones_anteriores)x.falta='Escribe cuántos días de años anteriores se pagan.';
  else if(distinto&&x.vacaciones_motivo.length<10)x.falta='Escribe el motivo del cambio en las vacaciones o la prima pendientes (mínimo 10 letras).';
  return x;
}
function prDiasCambiaron(id){
  if($('pr-dias-ok'))$('pr-dias-ok').checked=false;
  calcPrestaciones(id);
}
function prFormulario(w,fecha,unificado=false,diasSemana=null){
  const id=w.id,infoDesc=creditoInfonavitActivo(w,fecha);
  // 10/12/2026: la unificación de baja y finiquito (2026-11-10.3) quitó esta definición; desde entonces toda baja de una
  // persona con crédito INFONAVIT activo fallaba al abrir el cálculo con «numeroCredito is not defined».
  const numeroCredito=numeroCreditoInfonavit(infoDesc);
  return `
      <div class="grid" style="grid-template-columns:1fr 1fr 1fr 1fr">
        <div><label>Fecha de cálculo / baja</label><input id="pr-fecha" type="date" value="${esc(fecha)}" ${unificado?'readonly':''} oninput="calcPrestaciones('${id}')"></div>
        ${fld('pr-dias','Días trabajados sin pagar',diasSemana?Number(diasSemana.propuestos)||0:0,{type:'number',extra:`oninput="prDiasCambiaron('${id}')" min="0"`})}
        ${infoDesc?fld('pr-info-dias','Días INFONAVIT no retenidos','',{type:'number',ph:'Auto en baja de lunes',extra:`oninput="calcPrestaciones('${id}')" min="0" max="31" step="1"`})
          :'<div><label>Crédito INFONAVIT</label><div class="fhint" style="margin-top:5px">No hay crédito activo. No se propone ni aplica retención.</div></div>'}
        <div><label>Escenario de separación</label><select id="pr-despido" onchange="prCambiarEscenario('${id}')"><option value="NO">Finiquito ordinario (renuncia/término)</option><option value="SI">Despido injustificado · art. 48</option><option value="ART50">Supuesto arts. 49 / 52 / 947 · art. 50</option><option value="JUSTIFICADO">Despido justificado · prima art. 162</option><option value="DEFUNCION">Defunción · prima art. 162</option><option value="RENUNCIA15">Renuncia con 15 años o más · art. 162</option></select></div>
      </div>
      <style>.pr-legal[hidden]{display:none!important}.pr-legal{margin-top:14px;padding:14px;border:1px solid var(--border);border-radius:10px}.pr-legal .pr-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.pr-legal label{display:block;margin-bottom:5px}.pr-legal .pr-wide{grid-column:1/-1}.pr-legal .pr-check{display:flex;gap:8px;align-items:flex-start;text-transform:none}.pr-check input{width:auto;flex:none;margin-top:3px}@media(max-width:650px){.pr-legal .pr-grid{grid-template-columns:1fr}.pr-legal{padding:10px}}</style>
      ${diasSemana?`<section class="pr-legal" aria-label="Días trabajados de la última ${w.periodo_pago==='QUINCENAL'?'quincena':'semana'}">
        <div class="sect">Días trabajados de la última ${w.periodo_pago==='QUINCENAL'?'quincena':'semana'}</div>
        <p class="fhint">${diasSemana.desde>diasSemana.hasta?'Sin días por contar':`Del ${esc(prFechaCorta(diasSemana.desde))} al ${esc(prFechaCorta(diasSemana.hasta))}`}: ${Number(diasSemana.calendario)} día(s) menos ${Number(diasSemana.ausencias)} ausencia(s) registrada(s). Propuesta: <b>${Number(diasSemana.propuestos)} día(s)</b>.${diasSemana.nota?' '+esc(diasSemana.nota):''} Corrige el campo «Días trabajados sin pagar» si la persona trabajó otros días o ya se le pagaron.</p>
        <label class="pr-check"><input id="pr-dias-ok" type="checkbox" onchange="calcPrestaciones('${id}')">Confirmo los días trabajados sin pagar, aunque sean cero.</label>
      </section>`:''}
      <section id="pr-vac" class="pr-legal" aria-label="Vacaciones ganadas y no gozadas">
        <div class="sect">Vacaciones ganadas y no gozadas</div>
        <p class="fhint" id="pr-vac-info">Consultando el registro de vacaciones y primas…</p>
        <div class="pr-grid" style="margin-top:10px">
          <div><label>Días pendientes del último aniversario</label><input id="pr-vac-pend" type="number" min="0" step="any" value="0" oninput="calcPrestaciones('${id}')"></div>
          <div><label>Prima vacacional pendiente ($)</label><input id="pr-prima-pend" type="number" min="0" step="0.01" value="0" oninput="calcPrestaciones('${id}')"></div>
          <div class="pr-wide" id="pr-vac-anteriores" hidden><div class="fhint" id="pr-vac-ant-info" style="color:var(--amber)"></div>
            <div class="pr-grid" style="margin-top:8px"><div><label>¿Se pagan los de años anteriores? *</label><select id="pr-vac-decision" onchange="calcPrestaciones('${id}')"><option value="">Decide</option><option value="NO_INCLUIR">No se incluyen</option><option value="INCLUIR">Sí, incluir días</option></select></div>
            <div><label>Días de años anteriores que se pagan</label><input id="pr-vac-ant" type="number" min="0" step="any" disabled oninput="calcPrestaciones('${id}')"></div></div></div>
          <div class="pr-wide"><label>Motivo si cambias lo propuesto</label><input id="pr-vac-motivo" maxlength="300" placeholder="Sólo si cambias lo propuesto" oninput="calcPrestaciones('${id}')"></div>
        </div>
      </section>
      <section id="pr-prima-no" class="pr-legal" hidden aria-label="Prima de antigüedad no incluida">
        <p class="fhint" style="color:var(--amber)">Este motivo de baja genera prima de antigüedad (art. 162 LFT) y elegiste finiquito ordinario.</p>
        <label>Por qué no se paga la prima de antigüedad *</label><input id="pr-prima-motivo" maxlength="300" placeholder="Obligatorio, mínimo 10 letras" oninput="calcPrestaciones('${id}')">
      </section>
      <section id="pr-legal" class="pr-legal" hidden aria-label="Bases y validación de la separación laboral">
        <div class="sect">Indemnización / prima de antigüedad · simulación separada</div>
        <p class="fhint">No cambia el salario de la ficha ni finiquitos guardados. Confirma contrato, continuidad y percepciones reales; el SDI del IMSS no sustituye la base laboral. Un puesto en construcción no define por sí solo el contrato ni el carácter de planta.</p>
        <div class="pr-grid" style="margin-top:10px">
          <div><label>Inicio de antigüedad reconocido *</label><input id="pr-ant-legal" type="date" value="${esc(iniAntig(w)||'')}" oninput="calcPrestaciones('${id}')"></div>
          <div><label>Fecha efectiva de pago *</label><input id="pr-pago-legal" type="date" value="${today()}" oninput="calcPrestaciones('${id}')"></div>
          <div><label>Contrato para art. 50 *</label><select id="pr-contrato-legal" onchange="calcPrestaciones('${id}')"><option value="">Confirmar el contrato real</option><option value="INDETERMINADO">Tiempo indeterminado</option><option value="DETERMINADO">Tiempo determinado válido</option><option value="OBRA">Obra / otro: requiere revisión jurídica</option></select></div>
          <div><label>Trabajador de planta · prima art. 162 *</label><select id="pr-planta-legal" onchange="calcPrestaciones('${id}')"><option value="">Confirmar procedencia</option><option value="SI">Sí, procede como trabajador de planta</option><option value="NO">No procede (supuesto documentado)</option></select></div>
          <div><label>Salario diario laboral / real ($) *</label><input id="pr-sd-legal" type="number" min="0.01" step="0.000001" value="${Number(w.sd)||''}" oninput="calcPrestaciones('${id}')"></div>
          <div><label>Salario diario integrado laboral ($) *</label><input id="pr-sdi-legal" type="number" min="0.01" step="0.000001" placeholder="Base arts. 84 y 89, no SBC automático" oninput="calcPrestaciones('${id}')"></div>
          <div class="pr-wide"><details><summary style="cursor:pointer">Ayuda para integrar salario fijo</summary><div class="pr-grid" style="margin-top:8px">
            <div><label>Días anuales de aguinaldo pactados</label><input id="pr-ag-pacto" type="number" min="15" step="0.01" value="15"></div>
            <div><label>Días anuales de vacaciones pactados</label><input id="pr-vac-pacto" type="number" min="12" step="0.01" value="${diasVacaciones(Math.max(1,Math.floor(Math.max(0,(new Date(today()+'T12:00')-new Date((iniAntig(w)||today())+'T12:00'))/86400000)/365.25)))}"></div>
            <div><label>Prima vacacional pactada (%)</label><input id="pr-pv-pacto" type="number" min="25" step="0.01" value="25"></div>
            <div><label>Otras percepciones integrables por día ($)</label><input id="pr-otros-pacto" type="number" min="0" step="0.000001" value="0"></div>
            <div class="pr-wide"><button class="btn" onclick="prProponerIntegracion('${id}')">Proponer base de salario fijo</button><p class="fhint">Propuesta: SD × [1 + aguinaldo/365 + vacaciones × prima/365] + otras percepciones. No resuelve salario variable: usa el promedio documentado del art. 89 y sus integrables. Revisa prestaciones pactadas antes de aceptar.</p></div>
          </div></details></div>
          <div><label>Mínimo de referencia para prima</label><select id="pr-zona-legal" onchange="prActualizarMinimo('${id}')"><option value="GENERAL">General (vigente a la baja)</option><option value="ZLFN">Frontera norte (vigente a la baja)</option><option value="VALIDADO">Profesional u otra zona: validado</option></select></div>
          <div><label>Salario mínimo aplicable ($) *</label><input id="pr-sm-legal" type="number" min="0.01" step="0.01" value="${prMinimoDe('GENERAL',fecha)}" readonly oninput="calcPrestaciones('${id}')"></div>
          <div class="pr-wide"><label class="pr-check"><input id="pr-20-convenio" type="checkbox" onchange="calcPrestaciones('${id}')">Añadir 20 días/año por convenio expresamente validado (sólo escenario art. 48; no se presume obligación general).</label></div>
          <div><label>Último sueldo mensual ordinario ($) · sólo si hay gravado</label><input id="pr-ultimo-legal" type="number" min="0.01" step="0.01" placeholder="Importe acreditado, no SDI × 30" oninput="calcPrestaciones('${id}')"></div>
          <div><label>ISR separación NOI / validado ($)</label><input id="pr-isr-sep" type="number" min="0" step="0.01" placeholder="Vacío: propuesta art. 96 con la tarifa vigente" oninput="calcPrestaciones('${id}')"></div>
          <div><label>Exención de separación ya usada ($)</label><input id="pr-exento-usado" type="number" min="0" step="0.01" value="0" oninput="calcPrestaciones('${id}')"></div>
          <div><label>UMA diaria validada (sólo si falta en el sistema)</label><input id="pr-uma-legal" type="number" min="0.01" step="0.01" placeholder="Se toma de Valores fiscales por la fecha de pago" oninput="calcPrestaciones('${id}')"></div>
          <div class="pr-wide"><label>Referencia del dictamen / convenio / papel de trabajo *</label><input id="pr-ref-legal" maxlength="500" placeholder="Identifica el soporte revisado; no implica renuncia de derechos" oninput="calcPrestaciones('${id}')"></div>
          <div class="pr-wide"><label class="pr-check"><input id="pr-litigo-legal" type="checkbox" onchange="calcPrestaciones('${id}')">Hay salarios vencidos, intereses, indemnización especial u otros conceptos pendientes de dictamen.</label><p class="fhint">Si se marca, se bloquea aplicar este modelo simplificado. No incluye liquidaciones colectivas, riesgos de trabajo ni impuestos anuales (art. 95 LISR).</p></div>
          <div class="pr-wide"><label class="pr-check"><input id="pr-validado-legal" type="checkbox" onchange="prConfirmarRevision('${id}')">He revisado la procedencia jurídica, bases, exenciones disponibles y el desglose fiscal en NOI. Para aplicar se requiere administrador, referencia y neto NOI.</label></div>
        </div>
        <p class="fhint" style="margin-top:10px">Fundamento: <a href="https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf" target="_blank" rel="noopener">LFT</a> · <a href="https://www.diputados.gob.mx/LeyesBiblio/pdf/LISR.pdf" target="_blank" rel="noopener">LISR</a> · <a href="https://sjf2.scjn.gob.mx/detalle/ejecutoria/29478" target="_blank" rel="noopener">Procedencia de 20 días</a>. La simulación no acredita por sí sola el derecho ni sustituye dictamen o CFDI.</p>
      </section>
      ${infoDesc?`<div class="fhint" style="margin-top:8px"><b>Crédito INFONAVIT activo:</b> ${numeroCredito?`No. ${esc(numeroCredito)}`:'⚠ Falta el número de 10 dígitos: coteja el aviso'} · ${esc(typeof textoEstado==='function'?textoEstado(infoDesc.modalidad||'CUOTA_FIJA'):infoDesc.modalidad||'CUOTA_FIJA')} · factor ${Number(infoDesc.factor||0).toFixed(4)} · $${money(infoDesc.monto)} por ${esc(infoDesc.periodicidad||periodoPago(w))}. El importe diario se desglosa abajo cuando corresponda.</div>`:''}
      <div class="grid" style="grid-template-columns:1fr 1fr 2fr;margin-top:8px;align-items:end">
        <div><label id="pr-isr-label">ISR D001 NOI ($) — si se ajustó</label><input id="pr-isr-noi" type="number" min="0" step="0.01" placeholder="usar cálculo automático" oninput="calcPrestaciones('${id}')"></div>
        <div><label>Finiquito según NOI ($) — opcional</label><input id="pr-noi" type="number" step="0.01" placeholder="para cuadrar al centavo" oninput="calcPrestaciones('${id}')"></div>
        <div id="pr-isr-hint" style="font-size:11.5px;color:var(--mut);padding-bottom:8px">Si contabilidad cambió D001 en NOI, captura aquí ese ISR para recalcular el neto y dejar el ajuste visible. El finiquito según NOI, si se captura, sigue mandando sobre el modelo para el cheque.</div>
      </div>
      <div id="pr-out" style="margin-top:16px"></div>
      <div id="pr-faltas-hist" style="margin-top:12px"></div>
      ${typeof ppfTablasHTML==='function'?ppfTablasHTML(fecha):''}
      <p style="font-size:11.5px;color:var(--mut);margin-top:10px">Cálculo conforme a LFT vigente: aguinaldo 15 días (art. 87), vacaciones desde 12 días (art. 76), prima vacacional 25% (art. 80), indemnización según causal y prima de antigüedad (art. 162). Sólo si la ficha tiene <b>retención INFONAVIT activa</b> se propone un día adicional cuando la baja es lunes, independientemente de salarios pendientes; escribe 0 si ya quedó retenido en otro corte. Confirma el aviso, la cédula SUA y el detalle de NOI antes de pagar: el modelo no sustituye esa conciliación.</p>
    `;
}
function openPrestaciones(id,{consulta=false}={}){
  const w=WORKERS.find(x=>x.id===id);if(!w)return;
  globalThis._PR_REVISION_ENTRADAS=null;
  const estadoNoi={trabajador_id:id,estado:'CARGANDO'};
  globalThis._PR_NOI_AJUSTE=estadoNoi;
  modal(`
    <div class="m-head"><h2>🧮 Prestaciones de ley · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">${prFormulario(w,w.estatus==='BAJA'&&w.fecha_baja?w.fecha_baja:today())}</div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn" onclick="ppfDesdeFicha('${id}')">Papel semanal · ISR preciso</button>
      ${!consulta&&w.estatus!=='BAJA'&&puedeEditarTrabajador()?`<button class="btn dark" id="pr-usar" onclick="usarEnBaja('${id}')">Abrir baja y finiquito</button>`:''}
    </div>`,'lg prestaciones-form');
  window.PLATINUM_PRESTACIONES_FUENTES?.invalidar(w,$('pr-fecha').value);
  calcPrestaciones(id);
  estadoNoi.promesa=prCargarAjusteNoi(id,estadoNoi);

}
let PR_TOTAL=0;
function prMotivoSeparacion(escenario){
  // El catálogo SQL se conserva: art. 48/50 se guarda como OTRO y se detalla,
  // sin alterar chk_motivo_baja ni simular una renuncia/término de obra.
  return escenario==='SI'||escenario==='ART50'?'OTRO':escenario==='DEFUNCION'?'DEFUNCION':escenario==='JUSTIFICADO'?'DESPIDO JUSTIFICADO (ART. 47 LFT)':'RENUNCIA VOLUNTARIA';
}
function prCambiarEscenario(id){
  if($('pr-validado-legal'))$('pr-validado-legal').checked=false;
  if($('pr-isr-sep'))$('pr-isr-sep').value='';
  if($('pr-isr-noi'))$('pr-isr-noi').value='';
  if($('pr-noi'))$('pr-noi').value='';
  calcPrestaciones(id);
}
function prActualizarMinimo(id){
  const zona=$('pr-zona-legal').value,inp=$('pr-sm-legal');inp.readOnly=zona!=='VALIDADO';
  inp.value=prMinimoDe(zona,$('pr-fecha').value);
  calcPrestaciones(id);
}
function prMinimoDe(zona,fecha){return zona==='VALIDADO'?'':vigenciaFiscal(zona==='ZLFN'?'SM_FRONTERA':'SM_GENERAL',fecha)?.valor??'';}
function prFechaUTC(texto){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(texto||'')))throw Error('Completa las fechas de antigüedad, baja y pago.');
  const fecha=new Date(texto+'T00:00:00Z');
  if(!Number.isFinite(+fecha)||fecha.toISOString().slice(0,10)!==texto)throw Error('La fecha capturada no es válida.');
  return fecha;
}
function prSumarMeses(fecha,meses){
  const primer=new Date(Date.UTC(fecha.getUTCFullYear(),fecha.getUTCMonth()+meses,1));
  const ultimo=new Date(Date.UTC(primer.getUTCFullYear(),primer.getUTCMonth()+1,0)).getUTCDate();
  return new Date(Date.UTC(primer.getUTCFullYear(),primer.getUTCMonth(),Math.min(fecha.getUTCDate(),ultimo)));
}
function prAntiguedadLegal(desde,hasta){
  const ini=prFechaUTC(desde),baja=prFechaUTC(hasta);
  if(baja<ini)throw Error('La baja no puede ser anterior al inicio reconocido.');
  const fin=new Date(+baja+86400000); // intervalo de servicio inclusivo; sin dividir todos los años por 365.25
  let completos=fin.getUTCFullYear()-ini.getUTCFullYear();
  if(prSumarMeses(ini,completos*12)>fin)completos--;
  const aniversario=prSumarMeses(ini,completos*12),siguiente=prSumarMeses(ini,(completos+1)*12);
  const resto=(fin-aniversario)/86400000,base=(siguiente-aniversario)/86400000;
  return {completos,dias_resto:resto,dias_ano:base,anios:completos+resto/base,dias_servicio:(fin-ini)/86400000,
    anios_fiscales:completos+(fin>prSumarMeses(aniversario,6)?1:0)};
}
function prMontoLegal(valor,nombre,{positivo=false,centavos=false}={}){
  if(valor==null||String(valor).trim()==='')throw Error('Completa '+nombre+'.');
  const n=Number(valor);
  if(!Number.isFinite(n)||n<0||(positivo&&n===0)||n>1e10||(centavos&&Math.abs(n*100-Math.round(n*100))>1e-5))throw Error('Revisa '+nombre+(centavos?' (máximo dos decimales).':'.'));
  return n;
}
function prIsrMensual(base,tarifa){
  const n=redondearCentavos(base);if(n<=0)return 0;
  // Comparar por límite inferior evita huecos por fracciones de centavo entre bandas.
  const banda=[...tarifa].reverse().find(b=>n>=b[0]);
  if(!banda)throw Error('Base fuera de la tarifa mensual.');
  return banda[2]+(n-banda[0])*banda[3]/100;
}
function prCalcularSeparacion(p){
  const escenario=p.escenario;
  if(!['SI','ART50','JUSTIFICADO','RENUNCIA15','DEFUNCION'].includes(escenario))throw Error('Selecciona un escenario legal soportado.');
  const antig=prAntiguedadLegal(p.desde,p.baja),pago=prFechaUTC(p.pago),baja=prFechaUTC(p.baja);
  if(pago<baja)throw Error('El pago no puede ser anterior a la separación en este modelo.');
  if(!['SI','NO'].includes(p.planta))throw Error('Confirma si procede la prima para trabajador de planta.');
  if(escenario==='RENUNCIA15'&&antig.completos<15)throw Error('La renuncia seleccionada requiere al menos 15 años reconocidos; usa finiquito ordinario o revisa un beneficio pactado.');
  const sd=prMontoLegal(p.sd,'salario diario laboral',{positivo:true});
  const requiereBase=escenario==='SI'||escenario==='ART50';
  const sdi=requiereBase?prMontoLegal(p.sdi,'salario integrado laboral',{positivo:true}):null;
  if(requiereBase&&sdi<sd)throw Error('El integrado laboral no puede ser menor que la cuota diaria capturada.');
  const zona=p.zona;
  if(!['GENERAL','ZLFN','VALIDADO'].includes(zona))throw Error('Confirma el mínimo aplicable.');
  // Mínimo vigente en la fecha de baja; si no está capturado se detiene, nunca se reutiliza el del año anterior.
  const sm=zona==='GENERAL'?FISC(p.baja,true).sm:zona==='ZLFN'?FISC(p.baja,true).sm_frontera:prMontoLegal(p.sm,'mínimo validado',{positivo:true,centavos:true});
  let tres_meses=requiereBase?redondearCentavos(sdi*90):0,veinte_dias=0,art50_determinado=0;
  let regla='Sin 20 días automáticos · art. 48';
  if(escenario==='ART50'){
    if(p.contrato==='INDETERMINADO'){veinte_dias=redondearCentavos(20*sdi*antig.anios);regla='20 días/año · art. 50 II';}
    else if(p.contrato==='DETERMINADO'){
      art50_determinado=redondearCentavos(sdi*(antig.anios<1?antig.dias_servicio/2:180+20*(antig.anios-1)));
      regla=antig.anios<1?'Mitad del tiempo servido · art. 50 I':'6 meses primer año + 20 días/año siguientes · art. 50 I';
    }else throw Error('Art. 50 requiere confirmar contrato indeterminado o determinado válido. Obra/otros deben revisarse jurídicamente.');
  }else if(escenario==='SI'&&p.veinte_convenio){veinte_dias=redondearCentavos(20*sdi*antig.anios);regla='20 días/año pactados por convenio; no obligación automática';}
  const sd_prima=Math.max(sm,Math.min(sd,2*sm));
  const prima_antiguedad=p.planta==='SI'?redondearCentavos(12*sd_prima*antig.anios):0;
  const bruto=redondearCentavos(tres_meses+veinte_dias+art50_determinado+prima_antiguedad);
  const anioFiscal=pago.getUTCFullYear();
  const uma=vigenciaFiscal('UMA',p.pago)?.valor??prMontoLegal(p.uma,'UMA del ejercicio de pago',{positivo:true,centavos:true});
  const utilizado=prMontoLegal(p.exento_usado,'exención de separación ya utilizada',{centavos:true});
  const limite_exento=redondearCentavos(90*uma*antig.anios_fiscales);
  if(utilizado>limite_exento)throw Error('La exención usada supera el límite para los años reconocidos; revisa pagos previos.');
  const exento=redondearCentavos(Math.min(bruto,Math.max(0,limite_exento-utilizado))),gravado=redondearCentavos(bruto-exento);
  // Sin gravado no hay ISR de separación: el último sueldo mensual sólo se necesita cuando el pago rebasa la exención.
  const ultimo=gravado===0&&String(p.ultimo??'').trim()===''?null:prMontoLegal(p.ultimo,'último sueldo mensual ordinario',{positivo:true,centavos:true});
  const tarifa=vigenciaFiscal('ISR_MENSUAL',p.pago)?.valor;
  let isr_propuesto=null,tasa=null,metodo='Sin gravado de separación',isr_fuente='ART96_PROPUESTA';
  if(gravado===0)isr_propuesto=0;
  else if(tarifa){
    if(gravado<ultimo){isr_propuesto=redondearCentavos(prIsrMensual(gravado,tarifa));metodo='Tarifa mensual: gravado menor al último sueldo';}
    else{tasa=prIsrMensual(ultimo,tarifa)/ultimo;isr_propuesto=redondearCentavos(gravado*tasa);metodo='Tasa del último sueldo mensual ordinario × gravado';}
  }else metodo='Falta capturar la tarifa de ISR de esa fecha (Sistema → Valores fiscales): requiere ISR validado en NOI';
  const manual=p.isr_manual!=null&&String(p.isr_manual).trim()!=='';
  const isr=manual?prMontoLegal(p.isr_manual,'ISR de separación NOI',{centavos:true}):isr_propuesto;
  if(manual)isr_fuente='NOI_VALIDADO';
  if(isr!=null&&isr>gravado)throw Error('El ISR de separación no puede exceder su gravado en este modelo.');
  return {escenario,antig,sd,sdi,sm,sd_prima,contrato:p.contrato||null,planta:p.planta,regla,tres_meses,veinte_dias,art50_determinado,prima_antiguedad,
    bruto,anioFiscal,uma,limite_exento,exento_usado:utilizado,exento,gravado,ultimo,isr_propuesto,isr,isr_fuente,tasa,metodo,
    neto:isr==null?null:redondearCentavos(bruto-isr)};
}
function prEntradasSeparacion(){
  const v=id=>$(id)?$(id).value:'',c=id=>!!($(id)&&$(id).checked);
  return {escenario:v('pr-despido'),desde:v('pr-ant-legal'),baja:v('pr-fecha'),pago:v('pr-pago-legal'),contrato:v('pr-contrato-legal'),planta:v('pr-planta-legal'),
    sd:v('pr-sd-legal'),sdi:v('pr-sdi-legal'),zona:v('pr-zona-legal'),sm:v('pr-sm-legal'),veinte_convenio:c('pr-20-convenio'),ultimo:v('pr-ultimo-legal'),
    isr_manual:v('pr-isr-sep'),exento_usado:v('pr-exento-usado'),uma:v('pr-uma-legal'),referencia:v('pr-ref-legal').trim(),validado:c('pr-validado-legal'),litigio:c('pr-litigo-legal')};
}
function prHuellaRevision(){
  const datos=prEntradasSeparacion();delete datos.validado;
  return JSON.stringify({datos,neto:$('pr-noi').value,isr_ordinario:$('pr-isr-noi').value,dias_pendientes:$('f-pr-dias').value,vacaciones:['pr-vac-pend','pr-prima-pend','pr-vac-decision','pr-vac-ant'].map(k=>$(k)?$(k).value:null),dias_info:$('f-pr-info-dias')?$('f-pr-info-dias').value:null});
}
function prConfirmarRevision(id){
  globalThis._PR_REVISION_ENTRADAS=$('pr-validado-legal').checked?prHuellaRevision():null;
  calcPrestaciones(id);
}
function prProponerIntegracion(id){
  try{
    const sd=prMontoLegal($('pr-sd-legal').value,'salario diario laboral',{positivo:true});
    const ag=prMontoLegal($('pr-ag-pacto').value,'aguinaldo pactado'),vac=prMontoLegal($('pr-vac-pacto').value,'vacaciones pactadas'),pv=prMontoLegal($('pr-pv-pacto').value,'prima pactada');
    const antig=prAntiguedadLegal($('pr-ant-legal').value,$('pr-fecha').value),minVac=diasVacaciones(Math.max(1,antig.completos));
    if(ag<15||vac<minVac||pv<25)throw Error('La propuesta no puede usar prestaciones inferiores al mínimo aplicable: '+minVac+' días de vacaciones.');
    const otros=prMontoLegal($('pr-otros-pacto').value,'otros integrables diarios');
    $('pr-sdi-legal').value=(sd*(1+ag/365+vac*pv/100/365)+otros).toFixed(6);
    $('pr-validado-legal').checked=false;calcPrestaciones(id);
    toast('Base fija propuesta. Revisa todas las percepciones integrables; no se modificó la ficha.','ok');
  }catch(e){toast(e.message,'err');}
}
function calcPrestaciones(id){
  const w=(typeof bajaTrabajadorCalculo==='function'?bajaTrabajadorCalculo(id):null)||WORKERS.find(x=>x.id===id);
  if(!w)return;
  const cargaNoi=globalThis._PR_NOI_AJUSTE;
  if(cargaNoi&&cargaNoi.trabajador_id===id&&cargaNoi.estado!=='LISTO'){
    globalThis._PR_AUDIT={invalido:true};PR_TOTAL=NaN;
    if($('pr-usar'))$('pr-usar').disabled=true;
    $('pr-out').innerHTML=cargaNoi.estado==='ERROR'
      ?'<div class="fhint" style="color:var(--red)">No se pudieron verificar los ajustes NOI. Cierra y vuelve a abrir antes de aplicar el cálculo.</div>'
      :'<div class="fhint">Verificando ajustes NOI del trabajador…</div>';
    return;
  }
  const fechaFuente=$('pr-fecha')?.value;
  const fuente=window.PLATINUM_PRESTACIONES_FUENTES?.obtener(w,fechaFuente);
  if(!fuente){
    globalThis._PR_AUDIT={invalido:true};PR_TOTAL=NaN;
    if($('pr-usar'))$('pr-usar').disabled=true;
    const salida=$('pr-out');salida.textContent='Leyendo faltas y aguinaldo del ciclo…';
    window.PLATINUM_PRESTACIONES_FUENTES?.cargar(w,fechaFuente).then(d=>{
      if(salida.isConnected&&$('pr-out')===salida&&$('pr-fecha')?.value===fechaFuente){calcPrestaciones(id);if($('pr-faltas-hist'))$('pr-faltas-hist').innerHTML=window.PLATINUM_PRESTACIONES_FUENTES.panel(d);}
    }).catch(e=>{if(salida.isConnected&&$('pr-out')===salida&&$('pr-fecha')?.value===fechaFuente)salida.textContent=typeof textoError==='function'?textoError(e):e.message;});
    return;
  }
  const escenario=$('pr-despido').value;
  const conSeparacion=escenario!=='NO'&&escenario!=='';
  prPrepararVacaciones(w,fuente);
  if(conSeparacion&&$('pr-validado-legal').checked&&globalThis._PR_REVISION_ENTRADAS!==prHuellaRevision()){
    $('pr-validado-legal').checked=false;globalThis._PR_REVISION_ENTRADAS=null;
  }
  if($('pr-legal'))$('pr-legal').hidden=!conSeparacion;
  if($('pr-isr-label'))$('pr-isr-label').textContent=conSeparacion?'ISR ordinario NOI ($) · sin separación':'ISR D001 NOI ($) — si se ajustó';
  if($('pr-isr-hint'))$('pr-isr-hint').textContent=conSeparacion?'Captura aquí sólo el ISR de salarios/prestaciones ordinarias. El ISR de separación tiene su campo propio arriba: no dupliques el ISR total de NOI. Neto NOI debe incluir ambos bloques.':'Si contabilidad cambió D001 en NOI, captura aquí ese ISR para recalcular el neto y dejar el ajuste visible. El finiquito según NOI, si se captura, sigue mandando sobre el modelo para el cheque.';
  if($('pr-20-convenio'))$('pr-20-convenio').disabled=escenario!=='SI';
  if($('pr-contrato-legal'))$('pr-contrato-legal').disabled=escenario!=='ART50';
  if($('pr-sdi-legal'))$('pr-sdi-legal').disabled=!['SI','ART50'].includes(escenario);
  const sd=Number(w.sd)||0, sdi=Number(w.sdi)||sd;
  const infoDesc=creditoInfonavitActivo(w,$('pr-fecha').value);
  const f=$('pr-fecha').value; if(!f||!iniAntig(w)){
    globalThis._PR_AUDIT={invalido:true};PR_TOTAL=NaN;
    if($('pr-usar'))$('pr-usar').disabled=true;
    $('pr-out').innerHTML='<div class="empty">Falta la fecha de alta del trabajador.</div>';return;
  }
  const ini=new Date(iniAntig(w)+'T12:00'), fin=new Date(f+'T12:00');
  const dias=Math.max(0,Math.round((fin-ini)/86400000)+1); // días INCLUSIVOS (método contadoras: Castro 50 días ✔)
  const anios=Math.floor(dias/365.25);
  const diasAnio=Math.round(dias-anios*365.25);
  const inicioAnio=new Date(fin.getFullYear(),0,1,12); // a las 12:00, como las demás fechas: a las 00:00 sumaba un día de aguinaldo
  const diasEsteAnio=Math.max(0,Math.round((fin-Math.max(ini,inicioAnio))/86400000))+1;
  const diasPend=Number($('f-pr-dias')?.value||0);
  if(!Number.isInteger(diasPend)||diasPend<0){
    globalThis._PR_AUDIT={invalido:true};PR_TOTAL=NaN;if($('pr-usar'))$('pr-usar').disabled=true;
    $('pr-out').innerHTML='<div class="fhint" role="alert" style="color:var(--red)">Los días trabajados sin pagar deben ser días completos, sin decimales.</div>';return;
  }
  // El servidor también lo rechaza, pero hasta el final y sin decir cuál es el dato: se avisa desde aquí.
  if(diasPend>dias){
    globalThis._PR_AUDIT={invalido:true};PR_TOTAL=NaN;if($('pr-usar'))$('pr-usar').disabled=true;
    $('pr-out').innerHTML=`<div class="fhint" role="alert" style="color:var(--red)">Los días trabajados sin pagar no pueden ser más que los ${dias} día(s) que lleva trabajando en este ciclo. Escribiste ${diasPend}.</div>`;return;
  }
  const salarioPendRaw=diasPend*sd,salarioPend=redondearCentavos(salarioPendRaw);
  // NOI: el aguinaldo proporcional excluye el día de baja y los días de falta
  // injustificada registrados durante el tiempo efectivamente laborado del año.
  // Vacaciones y prima conservan los días inclusivos ya conciliados.
  const faltasAg=Math.min(Math.max(0,diasEsteAnio-1),faltasAguinaldo(w,fin));
  const diasAgAutomaticos=Math.max(0,diasEsteAnio-1-faltasAg);
  const validacionNoi=conSeparacion?null:prAjusteNoiAplicable(w,f);
  const diasAgValidos=validacionNoi&&validacionNoi.dias_aguinaldo;
  const usaDiasNoi=diasAgValidos!=null&&Number.isInteger(Number(diasAgValidos))
    &&Number(diasAgValidos)>=0&&Number(diasAgValidos)<=Math.max(0,diasEsteAnio-1);
  const diasAgAnio=usaDiasNoi?Number(diasAgValidos):diasAgAutomaticos;
  // NOI presenta y suma cada percepción del finiquito a centavos. Conservar
  // precisión interna hasta el TOTAL cambia selectivamente el neto ±$0.01.
  const aguinaldoCausadoRaw=sd*15*(diasAgAnio/365);
  const aguinaldoAcreditado=Number(fuente.aguinaldo_acreditado)||0;
  const aguinaldoRaw=Math.max(0,aguinaldoCausadoRaw-aguinaldoAcreditado);
  const cent=typeof ppfRed==='function'?ppfRed:redondearCentavos; // mismo redondeo que el papel
  const aguinaldo=cent(aguinaldoRaw);
  const diasVacAct=diasVacaciones(anios+1);
  let vacCap;
  try{vacCap=prVacacionesCapturadas(fuente);}
  catch(e){
    globalThis._PR_AUDIT={invalido:true};PR_TOTAL=NaN;
    if($('pr-usar'))$('pr-usar').disabled=true;
    $('pr-out').innerHTML=`<div class="fhint" style="color:var(--red)">${esc(e.message)}</div>`;return;
  }
  const {falta:faltaVac,...vacGuardar}=vacCap,vacImp=prVacacionesImportes(sd,diasVacAct,diasAnio,vacGuardar);
  const vacPropRaw=vacImp.vacaciones,primaVacRaw=vacImp.prima;
  const vacProp=cent(vacPropRaw),primaVac=cent(primaVacRaw);
  const diasGanados=vacGuardar.vacaciones_pendientes+vacGuardar.vacaciones_anteriores;
  let rows=[
    ['Antigüedad',`${anios} año(s) y ${diasAnio} día(s)`],
    ['Salarios pendientes',`$${money(salarioPend)} (${diasPend} días × $${money(sd)})`],
    ...(aguinaldoAcreditado?[["Aguinaldo acreditado del ciclo",`−$${money(aguinaldoAcreditado)} · ${esc(fuente.referencias.map(r=>{const ps=r.pagos||[],cg=ps.find(p=>p.evidencia==='DISPERSION_DECLARADA'&&p.comprobante_general_folio);return r.id+(cg?' · dispersión declarada con comprobante general BBVA folio '+cg.comprobante_general_folio+' (sin detalle por persona)':ps.some(p=>p.evidencia==='DISPERSION_DECLARADA')?' · dispersión declarada sin comprobante bancario':'');}).join(', '))}`]]:[]),
    ...(Number(fuente.aguinaldo_extraordinaria?.excedente)>0?[["Aguinaldo pagado de más",`$${money(fuente.aguinaldo_extraordinaria.excedente)} pagado en la nómina extraordinaria por encima de lo devengado a la baja: el aguinaldo del finiquito queda en $0 y no se descuenta de otros conceptos`]]:[]),
    ...(faltasAg?[[Number(fuente.incapacidades_eg)?'Faltas e incapacidades que reducen aguinaldo':'Faltas que reducen aguinaldo',`−${faltasAg} día(s) (${desgloseAusencias(fuente,faltasAg)})`]]:[]),
    ...(usaDiasNoi?[['Días de aguinaldo confirmados',`${diasAgAnio} días · ${esc(validacionNoi.motivo||'Validación NOI')} · cálculo automático ${diasAgAutomaticos} días; no crea ni altera incidencias`]]:[]),
    ['Aguinaldo proporcional',`$${money(aguinaldo)} (15 días × ${diasAgAnio}/365 · ${usaDiasNoi?'días validados con NOI':`sin día de baja${faltasAg?` ni ${faltasAg} día(s) de ${Number(fuente.incapacidades_eg)?'faltas e incapacidades':'falta'}`:''}`})`],
    ...(diasGanados?[['Vacaciones ganadas y no gozadas',`$${money(sd*diasGanados)} (${vacGuardar.vacaciones_pendientes} día(s) del último aniversario${vacGuardar.vacaciones_anteriores?' + '+vacGuardar.vacaciones_anteriores+' de años anteriores':''} × $${money(sd)})`]]:[]),
    [diasGanados?'Vacaciones en total':'Vacaciones proporcionales',`$${money(vacProp)} (${diasGanados?'incluye ':''}${diasVacAct} días del año en curso × ${diasAnio}/365${vacGuardar.vacaciones_anticipadas?` − ${Math.round(vacGuardar.vacaciones_anticipadas*100)/100} ya disfrutados o pagados`:''})`],
    ['Prima vacacional 25%',`$${money(primaVac)}${vacGuardar.prima_pendiente||vacGuardar.vacaciones_anteriores?` (incluye $${money(vacGuardar.prima_pendiente+sd*vacGuardar.vacaciones_anteriores*0.25)} pendientes de años cumplidos)`:''}`]
  ];
  let total=salarioPend+aguinaldo+vacProp+primaVac;
  let indemnizacion={tres_meses:0,veinte_dias:0,prima_antiguedad:0};
  let separacion=null,entradasSeparacion=null;
  if(conSeparacion){
    if($('pr-zona-legal').value!=='VALIDADO')$('pr-sm-legal').value=prMinimoDe($('pr-zona-legal').value,f);
    entradasSeparacion=prEntradasSeparacion();
    try{separacion=prCalcularSeparacion(entradasSeparacion);}
    catch(e){
      globalThis._PR_AUDIT={invalido:true};PR_TOTAL=NaN;
      if($('pr-usar'))$('pr-usar').disabled=true;
      $('pr-out').innerHTML=rows.map(r=>`<div class="kv"><b>${r[0]}</b><span>${r[1]}</span></div>`).join('')+
        `<div class="fhint" style="color:var(--amber);margin-top:10px"><b>Separación pendiente de calcular:</b> ${esc(e.message)} No hay neto autorizado para aplicar.</div>`;
      return;
    }
    indemnizacion={tres_meses:separacion.tres_meses,veinte_dias:separacion.veinte_dias,
      art50_determinado:separacion.art50_determinado,prima_antiguedad:separacion.prima_antiguedad};
    rows.push(['Antigüedad laboral reconocida',`${separacion.antig.completos} año(s) + ${separacion.antig.dias_resto} día(s) · fecha ${esc(typeof fechaClara==='function'?fechaClara(entradasSeparacion.desde):entradasSeparacion.desde)} · no modifica ficha`]);
    if(separacion.sdi!=null)rows.push(['Base integrada laboral arts. 84/89',`$${money(separacion.sdi)} diarios (capturada; SBC IMSS $${money(sdi)} sólo referencia)`]);
    rows.push(['Indemnización 3 meses',`$${money(separacion.tres_meses)}${separacion.sdi!=null?' (90 días × base laboral)':' (no aplica al escenario)'}`]);
    rows.push(['Indemnización adicional',`$${money(separacion.veinte_dias+separacion.art50_determinado)} · ${esc(separacion.regla)}`]);
    rows.push(['Prima de antigüedad art. 162',`$${money(separacion.prima_antiguedad)}${separacion.planta==='SI'?` (12 días/año × base $${money(separacion.sd_prima)}; piso $${money(separacion.sm)}, tope $${money(2*separacion.sm)})`:' (no procede, sujeto a soporte)'}`]);
    rows.push(['BRUTO SEPARACIÓN / PRIMA',`$${money(separacion.bruto)} · conceptos distintos al finiquito ordinario`]);
    rows.push(['Exento separación art. 93 XIII',`$${money(separacion.exento)} · ${separacion.antig.anios_fiscales} año(s) fiscales × 90 UMA de $${money(separacion.uma)}${separacion.exento_usado?'; usado $'+money(separacion.exento_usado):''}`]);
    rows.push(['Gravado separación',`$${money(separacion.gravado)} · límite exento único compartido por los conceptos`]);
    rows.push(['ISR separación art. 96',separacion.isr==null?'PENDIENTE: captura el ISR validado del ejercicio':`−$${money(separacion.isr)} · ${esc(separacion.metodo)}${separacion.isr_fuente==='NOI_VALIDADO'?' · NOI capturado':' · propuesta por conciliar'}${separacion.tasa!=null?'; tasa '+(separacion.tasa*100).toFixed(6)+'%':''}`]);
    if(separacion.isr_fuente==='NOI_VALIDADO'&&separacion.isr_propuesto!=null)rows.push(['ISR separación: diferencia NOI',`$${money(separacion.isr-separacion.isr_propuesto)} vs propuesta $${money(separacion.isr_propuesto)}`]);
    total+=separacion.bruto;
  }
  // ISR del finiquito (método contadoras: aguinaldo exento hasta 30 UMA, prima vac. exenta hasta 15 UMA, vacaciones gravadas, tarifa MENSUAL Anexo 8)
  // Los salarios pendientes son sueldo ordinario sin exención: entran al gravado igual que en el papel del servidor
  // (prestaciones_calcular: grav = sp + vac + ag − exag + pv − expv). Antes se omitían y el asistente proponía un ISR menor
  // que el papel, por lo que toda baja con días pendientes se detenía en «El papel y el cálculo individual difieren»
  // (simulación semanal 09/12/2026, R-5).
  const vf=FISC(fin);
  // Precisión completa hasta el ISR, igual que el papel: redondear antes cada concepto lo movía un centavo y detenía la baja.
  const exAg=Math.min(aguinaldoRaw,Math.max(0,30*vf.uma-Number(fuente.exento_ag_usado||0))), exPV=Math.min(primaVacRaw,Math.max(0,15*vf.uma-Number(fuente.vacaciones?.prima_pagada_anio||0)));
  const gravado=Math.max(0,salarioPendRaw+(aguinaldoRaw-exAg)+(primaVacRaw-exPV)+vacPropRaw);
  const isrCalculado=cent(isrMensual(gravado,true,vf.fecha)||isrMensual(redondearCentavos(gravado),true,vf.fecha));
  const faltanFiscales=['ISR_MENSUAL','UMA'].filter(k=>!vigenciaFiscal(k,vf.fecha)).map(k=>FISC.nombres[k]);
  if(faltanFiscales.length)rows.push(['Cálculo provisional',`<span style="color:var(--amber)">Falta capturar para esta fecha: ${faltanFiscales.join(' y ')}. Se usó el último valor registrado; la baja y su papel no se podrán guardar hasta que el administrador lo capture en Sistema → Valores fiscales.</span>`]);
  const isrRaw=$('pr-isr-noi')?$('pr-isr-noi').value:'';
  const isrManual=isrRaw!=='';
  const isrValidado=validacionNoi&&validacionNoi.isr;
  const usaIsrNoi=!isrManual&&isrValidado!=null;
  const isrFin=isrManual?Number(isrRaw):usaIsrNoi?Number(isrValidado):isrCalculado;
  if(!Number.isFinite(isrFin)||isrFin<0||isrFin>total||Math.abs(Math.round(isrFin*100)-isrFin*100)>1e-7){
    globalThis._PR_AUDIT={invalido:true};PR_TOTAL=NaN;
    $('pr-out').innerHTML='<div class="fhint" style="color:var(--red)">El ISR D001 debe ser un importe no negativo, con máximo dos decimales y no mayor que las percepciones.</div>';
    if($('pr-usar'))$('pr-usar').disabled=true;
    return;
  }
  if(usaIsrNoi)rows.push(['ISR validado con NOI',`$${money(isrFin)} · modelo $${money(isrCalculado)} · sólo este finiquito`]);
  rows.push(['Retención de ISR (Anexo 8, gravado $'+money(gravado)+(isrManual?' · D001 NOI capturado manualmente':usaIsrNoi?' · NOI validado':'')+')',`−$${money(isrFin)}`]);
  total-=isrFin+(separacion&&separacion.isr!=null?separacion.isr:0);
  // La retención del lunes de baja es INDEPENDIENTE de salarios pendientes.
  // Se propone un día si hay crédito activo y fecha de baja lunes; escribir 0
  // permite confirmar que el último corte ya lo cubrió, sin inventar salario.
  const infoInput=$('f-pr-info-dias');
  const infoManual=infoInput&&infoInput.value!=='';
  const diasCapturados=infoManual?Number(infoInput.value):null;
  if(infoManual&&(!Number.isInteger(diasCapturados)||diasCapturados<0||diasCapturados>31)){
    globalThis._PR_AUDIT={invalido:true};PR_TOTAL=NaN;
    $('pr-out').innerHTML='<div class="fhint" style="color:var(--red)">Los días INFONAVIT deben ser enteros entre 0 y 31.</div>';
    if($('pr-usar'))$('pr-usar').disabled=true;
    return;
  }
  const diasInfo=infoDesc?(infoManual?diasCapturados:diasInfonavitBaja(w,f)):0;
  let infoAplicado=0,infoOrigen=infoDesc?(infoManual?'CAPTURA_MANUAL':'AUTO_LUNES_BAJA'):'SIN_CREDITO';
  if(infoDesc){
    const numero=numeroCreditoInfonavit(infoDesc);
    const mod=String(infoDesc.modalidad||'CUOTA_FIJA').toUpperCase();
    const cuota=Number(infoDesc.cuota_mensual)||Number(infoDesc.factor)||0;
    rows.push(['Crédito INFONAVIT',`${numero?'No. '+esc(numero):'⚠ Número pendiente de validar'} · ${esc(mod)} · ${mod==='PORCENTAJE'?Number(infoDesc.factor||0)+'% sobre SDI':'cuota mensual $'+money(cuota)} · ${diasBimestreActual(fin)} días en bimestre`]);
  }
  if(infoDesc&&diasInfo>0){
    const infoExacta=retencionInfonavitDesdeAviso(infoDesc,w,diasInfo,fin);
    const Pinfo=perDe(w), cuotaPeriodo=montoDescuento(infoDesc,Pinfo);
    const infoModelo=infoExacta==null?redondearCentavos(cuotaPeriodo/Pinfo.dias*diasInfo):infoExacta;
    const infoValidado=validacionNoi&&validacionNoi.infonavit;
    const usaInfoNoi=infoValidado!=null&&Number.isFinite(Number(infoValidado))&&Number(infoValidado)>=0
      &&validacionNoi.credito_infonavit_id===infoDesc.id&&Number(validacionNoi.dias_infonavit)===diasInfo
      &&Number(validacionNoi.factor_infonavit)===Number(infoDesc.factor);
    const infoProp=usaInfoNoi?redondearCentavos(Number(infoValidado)):infoModelo;
    if(usaInfoNoi)rows.push(['INFONAVIT validado con NOI',`$${money(infoProp)} · modelo $${money(infoModelo)} · sólo este finiquito; aviso pendiente de cotejar`]);
    if(infoProp>0){
      rows.push([`Retención INFONAVIT (${diasInfo} día(s) × $${money(infoProp/diasInfo)} aprox.; redondeo único)`,`−$${money(infoProp)}`]);
      total-=infoProp;
      infoAplicado=infoProp;infoOrigen=(infoManual?'MANUAL_':'AUTO_LUNES_')+(infoExacta==null?'PRORRATEO_PERIODO':'AVISO_CREDITO');
      if(usaInfoNoi)infoOrigen='NOI_CONFIRMADO_POR_ADMIN';
    }
  }
  if(infoDesc&&diasInfo===0)rows.push(['Retención INFONAVIT adicional','$0.00 (sin días pendientes de retener)']);
  if(!infoDesc)rows.push(['Retención INFONAVIT','No aplica: sin crédito activo registrado']);
  // Las percepciones se suman DESPUÉS de redondear cada concepto a centavos;
  // el total mostrado coincide con los renglones, como en el reporte NOI.
  const modeloTotal=redondearCentavos(total);
  // "Finiquito según NOI" (opcional): si se captura, MANDA sobre el modelo, y el
  // cheque saldrá con ese monto exacto (lo que factura NOI). El modelo se sigue
  // mostrando para comparar el centavo.
  const noiRaw=$('pr-noi')?$('pr-noi').value:'';
  if(conSeparacion&&noiRaw!==''&&(!Number.isFinite(Number(noiRaw))||Number(noiRaw)<0||Math.abs(Number(noiRaw)*100-Math.round(Number(noiRaw)*100))>1e-5)){
    globalThis._PR_AUDIT={invalido:true};PR_TOTAL=NaN;
    if($('pr-usar'))$('pr-usar').disabled=true;
    $('pr-out').innerHTML='<div class="fhint" style="color:var(--red)">El neto NOI debe ser no negativo, con máximo dos decimales.</div>';return;
  }
  const noiV=(noiRaw!==''&&!isNaN(parseFloat(noiRaw)))?Math.round(parseFloat(noiRaw)*100)/100:null;
  const altaYBajaMismoDia=iniAntig(w)===f&&diasPend===0;
  const requiereNoiManual=altaYBajaMismoDia&&noiV==null;
  const motivoBaja=typeof bajaMotivoCalculo==='function'?bajaMotivoCalculo(id):'';
  const generaPrima=escenario==='NO'&&!['NO',''].includes(prEscenarioSugerido(motivoBaja,prAntiguedadLegal(iniAntig(w),f).completos));
  if($('pr-prima-no'))$('pr-prima-no').hidden=!generaPrima;
  const primaMotivo=generaPrima&&$('pr-prima-motivo')?$('pr-prima-motivo').value.trim():'';
  const faltaConfirmar=escenario===''?'Elige el tipo de separación que corresponde a este motivo.':
    $('pr-dias-ok')&&!$('pr-dias-ok').checked?`Confirma los días trabajados sin pagar de la última ${w.periodo_pago==='QUINCENAL'?'quincena':'semana'}, aunque sean cero.`:faltaVac||
    (generaPrima&&primaMotivo.length<10?'Este motivo genera prima de antigüedad: elige su escenario o escribe por qué no se paga.':'');
  const requiereRevisionLegal=conSeparacion&&(!esAdmin()||w.estatus==='BAJA'||!entradasSeparacion.validado||!entradasSeparacion.referencia||noiV==null||entradasSeparacion.litigio||separacion.isr==null||!isrManual);
  if($('pr-usar'))$('pr-usar').disabled=requiereNoiManual||requiereRevisionLegal;
  PR_TOTAL=separacion&&separacion.isr==null?NaN:(noiV!=null?noiV:modeloTotal);
  const dif=(noiV!=null)?Math.round((noiV-modeloTotal)*100)/100:0;
  globalThis._PR_AUDIT={
    obra_id:w.obra_id,empresa_codigo:(typeof empresaDeTrabajador==='function'?empresaDeTrabajador(w):'PLATINUM'),trabajador_id:w.id,trabajador_numero:w.no_trab,
    trabajador_nombre:(typeof fullName==='function'?fullName(w):[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ')),
    tipo_calculo:'FINIQUITO_CALCULADO',periodo:f,
    ...(conSeparacion?{formula_version:'SEPARACION_LFT_2026_V1'}:{}),
    entradas:{fuente_prestaciones:fuente,aguinaldo_acreditado:aguinaldoAcreditado,fecha_antiguedad:iniAntig(w),fecha_calculo:f,sd,sdi,dias_inclusivos:dias,anios,dias_anio:diasAnio,dias_aguinaldo_base:Math.max(0,diasEsteAnio-1),faltas_aguinaldo:faltasAg,dias_aguinaldo:diasAgAnio,
      dias_vacaciones_tabla:diasVacAct,...vacGuardar,dias_salario_pendiente:diasPend,dias_confirmados:!!$('pr-dias-ok')?.checked,
      ...(primaMotivo?{prima_antiguedad_motivo:primaMotivo}:{}),dias_infonavit_no_retenidos:diasInfo,dias_infonavit_captura_manual:!!infoManual,
      credito_infonavit_id:infoDesc?infoDesc.id:null,numero_credito_infonavit:numeroCreditoInfonavit(infoDesc)||null,
      factor_infonavit:infoDesc?Number(infoDesc.factor)||null:null,origen_infonavit:infoOrigen,
      despido_injustificado:escenario==='SI',escenario_separacion:escenario,separacion_legal:entradasSeparacion,noi_manual:noiV,isr_noi_manual:isrManual?isrFin:null,
      ...(validacionNoi?{validacion_noi:validacionNoi,dias_aguinaldo_automaticos:diasAgAutomaticos}: {})},
    resultado:{salarios_pendientes:salarioPend,aguinaldo, vacaciones:vacProp,prima_vacacional:primaVac,isr:isrFin,
      isr_calculado:isrCalculado,isr_separacion:separacion?separacion.isr:0,separacion_legal:separacion,infonavit:infoAplicado,indemnizacion,modelo_total:modeloTotal,aplicado:PR_TOTAL},
    monto_modelo:modeloTotal,monto_aplicado:PR_TOTAL,ajuste_noi:dif,falta_confirmar:faltaConfirmar,requiere_noi_manual:requiereNoiManual,requiere_revision_legal:requiereRevisionLegal
  };
  if($('pr-faltas-hist'))$('pr-faltas-hist').innerHTML=window.PLATINUM_PRESTACIONES_FUENTES.panel(fuente);
  $('pr-out').innerHTML=(faltaConfirmar?`<div class="fhint" role="status" style="color:var(--amber);margin-bottom:8px"><b>Falta confirmar:</b> ${esc(faltaConfirmar)}</div>`:'')+(altaYBajaMismoDia?`<div class="fhint" style="color:var(--amber);margin-bottom:8px">⚠ Alta y baja administrativa el mismo día, sin salario pendiente. Confirma si laboró: NOI puede registrar $0. Captura el importe validado por NOI para habilitar el uso del finiquito; no se generará un cheque por prestaciones estimadas sin esa confirmación.</div>`:'')+
    rows.map(r=>`<div class="kv"><b>${r[0]}</b><span>${r[1]}</span></div>`).join('')+
    `<div class="kv franja-total"><b>${separacion&&separacion.isr==null?'MODELO INCOMPLETO · ISR PENDIENTE':conSeparacion?'NETO MODELO · POR CONCILIAR':'TOTAL'} ${noiV!=null?'(modelo)':''}</b><span>$${money(modeloTotal)}</span></div>`+
    (noiV!=null?`<div class="kv" style="background:var(--green-bg);color:var(--txt);font-weight:800;padding:10px 8px"><b>✔ FINIQUITO NOI (este va al cheque)</b><span>$${money(noiV)}${dif?` · dif ${dif>0?'+':''}$${money(Math.abs(dif))} vs modelo`:' · idéntico al modelo'}</span></div>`:'')+
    (conSeparacion?`<div class="fhint" style="margin-top:10px;color:var(--amber)">${w.estatus==='BAJA'?'Trabajador ya dado de baja: sólo simulación, no se reemplaza el finiquito registrado.':requiereRevisionLegal?'Aplicación bloqueada: requiere administrador, referencia del soporte, revisión marcada, ISR ordinario y neto NOI; sin conceptos especiales pendientes.':'Bases revisadas; el administrador deberá confirmar antes de llevar el neto NOI a la baja.'} Las prestaciones ordinarias conservan el método ya conciliado; coteja antigüedad y salario real si son distintos. La retención mostrada no es el impuesto anual definitivo; salarios vencidos/intereses no están incluidos.</div>`:'')+
    `<div style="font-size:11px;color:var(--mut);margin-top:4px">${isrManual?`ISR ordinario automático $${money(isrCalculado)}; ISR ordinario NOI capturado $${money(isrFin)}. No incluye el ISR de separación, que tiene su campo propio. `:''}${noiV!=null?'Al aplicar se utilizará el <b>neto de NOI</b> capturado arriba; no se expide ningún cheque desde esta simulación.':'Cada percepción ordinaria se redondea a centavos antes de sumarla, como en NOI. Si el detalle emitido por NOI arroja otro ISR o importe, revísalo por concepto antes de aplicar.'}</div>`;
}
async function usarEnBaja(id){
  if(!puedeEditarTrabajador())return toast('No tienes permiso para registrar la baja.','err');
  // Lo que en el simulador quedó sin tocar no pisa lo que la baja propone (días de la semana, tipo de separación, saldos).
  const campos=bajaCamposPrestaciones().filter(([k,v])=>v!==''&&k!=='pr-dias-ok'&&!(k==='f-pr-dias'&&!(Number(v)>0))&&!(k==='pr-despido'&&v==='NO'));
  return openBaja(id,{fecha:$('pr-fecha')?.value,campos,reemplazar:true});
}
