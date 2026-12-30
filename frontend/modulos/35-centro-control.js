/* ================== CONTROL EMPRESARIAL (v71) ==================
   Seis módulos enlazados por obra/razón social. El motor de nómina y
   finiquitos NO se modifica: el cierre guarda una fotografía de sus resultados
   y la conciliación los compara contra el archivo final de NOI. */
const CTRL_TABLAS={
  cierres:'control_cierres_nomina',noi:'control_conciliacion_noi',
  mov:'control_movimientos_seguridad_social',docs:'control_documentos_cumplimiento',
  costos:'control_presupuestos_obra',inc:'control_incidentes_laborales',audit:'control_bitacora',
  casosIMSS:'control_casos_imss',casosIMSSSem:'control_casos_imss_semanas',st7:'control_st7_acuses',
  altasCortas:'control_altas_bajas_cortas',cierresEliminados:'control_cierres_eliminados'
};
const FALTA_ACTIVAR='Esta función todavía no está activada en el servidor. Avisa a quien administra el sistema.';
function ctrlFaltaScript(e){
  const m=(e&&e.message)||String(e||'');
  if(/permission denied|row.level security|sin permiso|sólo el administrador/i.test(m))return (typeof textoError==='function'?textoError(m):m);
  const falta=/schema cache|does not exist|could not find|PGRST205/i.test(m);
  if(falta&&/control_casos_imss|control_aplicar_caso_imss/i.test(m))return FALTA_ACTIVAR;
  if(falta&&/control_st7_acuses/i.test(m))return FALTA_ACTIVAR;
  if(falta&&/control_altas_bajas_cortas/i.test(m))return FALTA_ACTIVAR;
  if(falta&&/control_eliminar_cierre_admin|control_cierres_eliminados/i.test(m))return FALTA_ACTIVAR;
  if(falta&&/control_cierres_nomina|control_conciliacion_noi|control_movimientos_seguridad_social|control_documentos_cumplimiento|control_presupuestos_obra|control_incidentes_laborales|control_bitacora/i.test(m))
    return FALTA_ACTIVAR;
  return (typeof textoError==='function'?textoError(m):m);
}
async function ctrlAuditar(modulo,accion,detalle={},entidadTipo=null,entidadId=null){
  if(!sb||!USER||!OBRA)return;
  try{await sb.from(CTRL_TABLAS.audit).insert({obra_id:OBRA.id,modulo,accion,entidad_tipo:entidadTipo,entidad_id:entidadId,detalle,actor_email:USER.email||''});}
  catch(e){console.warn('Bitácora control:',e);}
}
function ctrlEmpresaLinea(){
  const e=EMPRESAS[empresaDeObra(OBRA)]||EMPRESAS.PLATINUM;
  return `${esc(e.nombre)} · ${esc(OBRA.nombre)}`;
}
function ctrlEstado(v){
  const x=String(v||'').toUpperCase(),ok=/^(PAGADO|ACEPTADO|VIGENTE|COINCIDE|CERRADO)$/.test(x),
        bad=/^(RECHAZADO|VENCIDO|DIFERENCIA|SIN_NOI|SIN_PLATINUM|FATAL)$/.test(x),
        warn=/^(PENDIENTE|POR_VENCER|EN_TRAMITE|ABIERTO|REVISADO|PREPARADO)$/.test(x);
  return `<span style="display:inline-block;border-radius:12px;padding:2px 8px;font-size:10px;font-weight:800;background:${bad?'var(--red-bg)':warn?'var(--amber-bg)':ok?'var(--green-bg)':'var(--blue-bg)'};color:${bad?'var(--red)':warn?'var(--amber)':ok?'var(--green)':'var(--navy)'}">${esc(x.replaceAll('_',' ')||'—')}</span>`;
}
function ctrlTabla(headers,rows,empty='Sin registros',className=''){
  return rows.length?`<div class="tbl-card ${className}" style="margin-top:12px;overflow:auto"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    :`<div class="empty"><div class="big">📭</div>${esc(empty)}</div>`;
}
async function ctrlLeer(tabla,orden='created_at'){
  return fetchAllRows(()=>sb.from(tabla).select('*').eq('obra_id',OBRA.id),orden);
}
function ctrlNav(titulo,volver='openControlEmpresarial'){
  return `<div class="m-head"><h2>${titulo}</h2><span style="font-size:11px;color:var(--mut)">${ctrlEmpresaLinea()}</span><button class="btn" style="margin-left:auto;padding:5px 9px" onclick="${volver}()">← Volver</button><button class="x" onclick="closeModal()">×</button></div>`;
}
async function openControlEmpresarial(){
  if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}
  ctrlAuditar('CENTRO_CONTROL','ABRIR',{empresa:empresaDeObra(OBRA)});
  modal(`
    <div class="m-head"><h2>🛡️ Centro de control empresarial</h2><span style="font-size:11px;color:var(--mut)">${ctrlEmpresaLinea()}</span>
      <button class="btn" style="margin-left:auto;padding:5px 9px" onclick="openManualControl()">? Guía</button><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><div id="ctrl-home"><div class="empty"><span class="spin"></span> Preparando controles...</div></div></div>`,'lg');
  try{
    const obraId=OBRA.id,hoy=today(),r=await Promise.all([ctrlLeer(CTRL_TABLAS.cierres),
      fetchAllRows(()=>sb.from(CTRL_TABLAS.noi).select('id,estatus').eq('obra_id',obraId).neq('estatus','COINCIDE')),
      ctrlLeer(CTRL_TABLAS.mov),ctrlLeer(CTRL_TABLAS.docs),ctrlLeer(CTRL_TABLAS.inc)].map(p=>Promise.resolve(p).catch(e=>({error:e}))));
    if(OBRA?.id!==obraId||!$('ctrl-home'))return;
    const INDICADORES=[['b','Cierres en proceso',x=>x.estado!=='PAGADO'&&x.estado!=='CANCELADO'],['r','Diferencias NOI',()=>true],['a','Movimientos pendientes',x=>!['ACEPTADO','CANCELADO'].includes(x.estado)],
      ['r','Documentos vencidos o por vencer',x=>x.estado_manual==='VIGENTE'&&x.fecha_vencimiento&&(Date.parse(x.fecha_vencimiento)-Date.parse(hoy))/864e5<=(x.alerta_dias??30)],['a','Incidentes abiertos',x=>x.estado!=='CERRADO']];
    // Una consulta que falla nunca se muestra como cero: el indicador lo dice y los demás siguen disponibles.
    const fallas=r.map((x,k)=>x?.error||!Array.isArray(x?.data)?[INDICADORES[k][1],ctrlFaltaScript(x?.error||'sin respuesta')]:null).filter(Boolean);
    $('ctrl-home').innerHTML=`
      <div class="stats">
        ${INDICADORES.map(([color,nombre,cuenta],k)=>`<div class="stat ${color}"><div class="n">${r[k]?.error||!Array.isArray(r[k]?.data)?'—':r[k].data.filter(cuenta).length}</div><div class="l">${nombre}${r[k]?.error||!Array.isArray(r[k]?.data)?' · no se pudo consultar':''}</div></div>`).join('')}
      </div>
      ${fallas.length?`<div role="alert" style="margin-top:10px;padding:10px 12px;border-radius:8px;background:var(--red-bg);color:var(--red);font-size:12.5px"><b>No se pudo consultar: ${esc(fallas.map(f=>f[0]).join(', '))}.</b> No significa que estén en cero. ${esc(fallas[0][1])} <button class="btn" style="padding:3px 9px" onclick="openControlEmpresarial()">Reintentar</button></div>`:''}
      <p style="font-size:12px;color:var(--mut);margin:12px 0">Cada módulo trabaja únicamente con la razón social y centro seleccionados. Los plazos legales se controlan aparte de la regla interna de procesamiento en lunes.</p>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px">
        ${[
          ['⚙','Operación RRHH','Corte semanal, explicación de importes, expediente 360 y procesos conectados','PLATINUM_RRHH.abrir()'],
          ['🧭','Pendientes y aprobaciones','Control por empresa/obra y consolidado exclusivo del administrador','PLATINUM_FLOWS.bandeja(false)'],
          ['⚖️','Conciliador General','Fotografía y NOI, pagos BBVA, timbrados, previsión y cheques en cuatro pasos','openCtrlCierres()'],
          ['🎄','Conciliador de aguinaldo','Nómina extraordinaria: NOI, pagos BBVA en una o dos partes, timbrados y cheques','PLATINUM_CONCILIADOR_AGUINALDO.abrir()'],
          ['💳','Revisión de pagos del sábado','Pagos pendientes, transferencias y cheques sólo con confirmación desde las 12:00 CDMX','PLATINUM_PAGOS_SABADO.abrir()'],
          ['🧮','Papeles de prestaciones','Cálculos semanales, ISR preciso, propuesta D001 e histórico de consulta','openPapelesFiniquito()'],
          ['🧾','ISR mensual quincenal','Se calcula solo cada quincena: retención normal, ajuste del mes y ajuste anual; a quién se le hace e importación de NOI','openISRQuincenal()'],
          ['🧮','Ajuste anual de ISR semanal','En la última nómina semanal del año: el anual a quien viene en el desglose de NOI y el del mes de diciembre a los demás','openISRAnualSemanal()'],
          ['📒','Concentrado por contratista','Percepciones, ISR, IMSS, neto y evidencia de pago por semana','openCtrlConcentradoContratistas()'],
          ['📅','IMSS · IDSE · SUA','Altas, bajas, salarios e incapacidades con fechas y evidencias','openCtrlMovimientos()'],
          ['↔️','Altas y bajas sin servicio','Distingue registros IMSS sin trabajo efectivo de faltas y finiquitos','openCtrlAltasCortas()'],
          ['🗂️','Expediente de cumplimiento','SIROC, REPSE, contratos, opiniones, pólizas y vigencias','openCtrlDocumentos()'],
          ['📊','Costo real de obra','Nómina, previsión, finiquitos, cargas y presupuesto','openCtrlCostos()'],
          ['🦺','Incidentes, incapacidades y ST-7','Hechos, certificados, calendario, acuses y seguimiento en un solo lugar','openCtrlIncidentes()']
        ].map(x=>`<button class="btn" style="white-space:normal;text-align:left;padding:15px;min-height:94px" onclick="${x[3]}"><span aria-hidden="true" style="font-size:24px;flex:none">${x[0]}</span><span><b>${x[1]}</b><br><span style="font-size:12px;color:var(--mut)">${x[2]}</span></span></button>`).join('')}
      </div>
      <div style="margin-top:14px;padding:10px 12px;border-radius:8px;background:var(--blue-bg);font-size:11px;color:var(--mut)">
        Control operativo de apoyo. La presentación oficial en NOI, IDSE, SUA, INFONAVIT o SIROC y la calificación de riesgos corresponde al personal autorizado y a la autoridad competente.
      </div>`;
  }catch(e){$('ctrl-home').innerHTML=`<div class="empty">⚠️ ${esc(ctrlFaltaScript(e))}</div>`;}
}
function ctrlSnapshotNomina(sem,periodo){
  const [d1,d2]=semRange(sem),{act,fins}=pyCandidatos(d1,d2,periodo),items=[];
  let nomina=0,prev=0,ret=0,fini=0,neto=0;
  act.forEach(w=>{const sueldo=redondearCentavos(Number(w.sal_semanal)||0),p=redondearCentavos(difDe(w.id,'S'+sem)),r=retencionesDePeriodo(w,'S'+sem).total,n=redondearCentavos(Math.max(0,sueldo+p-r));
    nomina+=sueldo;prev+=p;ret+=r;neto+=n;items.push({trabajador_id:w.id,numero:w.no_trab,nombre:fullName(w),tipo:'NOMINA',metodo_pago:metodoPagoPredeterminado(w,'NOMINA'),sueldo_nomina:sueldo,prevision_social:p,retenciones:r,monto:n});});
  fins.forEach(w=>{const n=redondearCentavos(Number(w.monto_finiquito)||0);fini+=n;neto+=n;items.push({trabajador_id:w.id,numero:w.no_trab,nombre:fullName(w),tipo:'FINIQUITO',metodo_pago:finTransDe(w,sem)?'TRANSFERENCIA':'CHEQUE',monto:n});});
  return {obra_id:OBRA.id,empresa_codigo:empresaDeObra(OBRA),obra:OBRA.nombre,semana:sem,periodo,desde:d1,hasta:d2,formula_version:MOTOR_NOMINA_VERSION,
    total_nomina:redondearCentavos(nomina),total_prevision:redondearCentavos(prev),total_retenciones:redondearCentavos(ret),
    total_finiquitos:redondearCentavos(fini),total_neto:redondearCentavos(neto),total_trabajadores:items.length,items};
}
async function ctrlSha(valor){
  const b=valor instanceof ArrayBuffer?new Uint8Array(valor):new TextEncoder().encode(typeof valor==='string'?valor:JSON.stringify(valor));
  const h=await crypto.subtle.digest('SHA-256',b);return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function openCtrlCierres(){if(!window.PLATINUM_CONCILIADOR){toast("Actualiza la plataforma para abrir el Conciliador General.","err");return;}return window.PLATINUM_CONCILIADOR.abrir();}
async function ctrlRevisarPagosSemana(sem){
  const c=(CIERRES||[]).find(x=>Number(x.semana)===Number(sem)&&x.estado!=='CANCELADO');
  if(c&&window.PLATINUM_FLOWS)return window.PLATINUM_FLOWS.abrirCierre(c.id);
  return conciliarSemana('S'+sem);
}
function openCtrlNuevoCierre(){if(!window.PLATINUM_CONCILIADOR){toast("Actualiza la plataforma para abrir el Conciliador General.","err");return;}return window.PLATINUM_CONCILIADOR.nueva();}
async function ctrlCrearCierre(){
  if(!window.PLATINUM_FLOWS){toast('No cargó el flujo integrado. Recarga antes de crear un cierre.','err');return;}
  return window.PLATINUM_FLOWS.crearCierre();
}
async function ctrlEliminarCierre(id){
  const c=(window._CTRLCIERRES||[]).find(x=>x.id===id);if(!c)return;
  if(!esAdmin()){toast('Sólo el administrador puede eliminar cierres.','err');return;}
  if(!confirm(`Primera confirmación: ¿retirar el cierre ${typeof periodoBreve==='function'?periodoBreve(c.semana):'S'+c.semana} (${c.estado})?\n\nEl cierre y su conciliación se archivarán. Pagos, CFDI y cheques expedidos se conservan; sólo los cheques automáticos pendientes sin número se cancelan.`))return;
  const frase=`ELIMINAR S${c.semana}`;
  const escrita=prompt(`Segunda confirmación: escribe exactamente ${frase}`,'');
  if(escrita!==frase){if(escrita!==null)toast('La confirmación no coincide; no se modificó nada.','err');return;}
  const motivo=prompt('Motivo de la eliminación para la bitácora (mínimo 10 caracteres):','');
  if(motivo===null)return;
  if(motivo.trim().length<10){toast('Escribe un motivo de al menos 10 caracteres.','err');return;}
  markWrite();const {data,error}=await sb.rpc('control_eliminar_cierre_admin',{p_cierre_id:id,p_confirmacion:escrita,p_motivo:motivo.trim()});
  if(error){toast(sinRespuesta(error)?avisoDudoso('el retiro del cierre'):'No se eliminó: '+ctrlFaltaScript(error),'err');return;}
  toast(`Cierre ${typeof periodoBreve==='function'?periodoBreve(c.semana):'S'+c.semana} archivado y retirado. ${data?.cheques_conservados??0} cheque(s) conservado(s).`,'ok');
  await loadObraData(OBRA.id);openCtrlCierres();
}
async function openCtrlCierresEliminados(){
  if(!esAdmin()){toast('Sólo el administrador puede consultar este historial.','err');return;}
  const {data,error}=await ctrlLeer(CTRL_TABLAS.cierresEliminados);
  if(error){toast(ctrlFaltaScript(error),'err');return;}
  const a=(data||[]).sort((x,y)=>String(y.eliminado_en).localeCompare(String(x.eliminado_en)));
  modal(ctrlNav('🗄 Historial de cierres eliminados','openCtrlCierres')+`<div class="m-body"><p class="fhint">Archivo inalterable para auditoría. Los pagos, CFDI y cheques expedidos no se eliminan al retirar un cierre.</p>
    ${ctrlTabla(['Semana','Estado anterior','Eliminado por','Fecha','NOI archivado','Cheques vinculados','Motivo'],a.map(x=>`<tr><td>${typeof periodoBreve==='function'?periodoBreve(x.semana):'S'+x.semana} · ${esc(x.periodo)}</td><td>${ctrlEstado(x.estado_anterior)}</td><td>${esc(x.actor_email)}</td><td>${new Date(x.eliminado_en).toLocaleString('es-MX')}</td><td>${(x.conciliacion||[]).length}</td><td>${(x.cheques_vinculados||[]).length}</td><td>${esc(x.motivo)}</td></tr>`),'Sin cierres eliminados.')}</div>`,'lg');
}
async function ctrlCambiarCierre(id,estado){
  if(!window.PLATINUM_FLOWS){toast('No cargó el flujo integrado. Recarga antes de aprobar.','err');return;}
  return window.PLATINUM_FLOWS.transicion(id,estado);
}
async function openCtrlConciliacionSelector(){if(!window.PLATINUM_CONCILIADOR){toast("Actualiza la plataforma para abrir el Conciliador General.","err");return;}return window.PLATINUM_CONCILIADOR.abrir(1);}
function ctrlNormHdr(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');}
function ctrlNumero(v){
  if(typeof v==='number')return v;let s=String(v??'').trim().replace(/\s/g,'').replace(/\$/g,'');
  if(/^-?\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s))s=s.replace(/\./g,'').replace(',','.');
  else s=s.replace(/,/g,'');const n=Number(s);return isFinite(n)?n:null;
}
function ctrlPuntajeColNOI(tipo,h){
  if(!h)return 0;
  if(tipo==='no'){
    if(/^(CLAVE|NUMERO|NMERO|NOTRAB|NUMTRAB|NUMEROTRABAJADOR|NMEROTRABAJADOR|CLAVETRABAJADOR|CLAVEEMPLEADO|NUMEMPLEADO)$/.test(h))return 60;
    if(h==='IDTRABAJADOR'||h==='NOEMPLEADO')return 55;
    if((h.includes('TRABAJ')||h.includes('EMPLEAD'))&&(h.includes('NUM')||h.startsWith('NO')||h.includes('CLAVE')))return 45;
  }
  if(tipo==='neto'){
    if(/^(NETOPAGADO|TOTALNETO)$/.test(h))return h==='NETOPAGADO'?70:66;if(h==='NETOAPAGAR')return 68;
    if(h==='IMPORTENETO'||h==='NETO')return 64;if(h==='LIQUIDOAPAGAR'||h==='TOTALAPAGAR')return 58;
    if(h==='MONTO'||h==='IMPORTE')return 35;
  }
  if(tipo==='nombre'){
    if(/^(NOMBREDELTRABAJADOR|NOMBRETRABAJADOR|NOMBRECOMPLETO)$/.test(h))return 35;
    if(/^(NOMBRE|TRABAJADOR|EMPLEADO)$/.test(h))return 30;
  }
  if(tipo==='tipo'&&/^(TIPO|TIPOPAGO|TIPOCALCULO|CONCEPTO)$/.test(h))return 15;
  return 0;
}
function ctrlDetectarLayoutNOI(matriz){
  let mejor=null;
  for(let f=0;f<Math.min(matriz.length,120);f++){
    const hs=(matriz[f]||[]).map(ctrlNormHdr);let no=-1,neto=-1,nombre=-1,tipo=-1,pNo=0,pNeto=0,pNom=0,pTipo=0;
    hs.forEach((h,c)=>{const a=ctrlPuntajeColNOI('no',h),b=ctrlPuntajeColNOI('neto',h),d=ctrlPuntajeColNOI('nombre',h),e=ctrlPuntajeColNOI('tipo',h);
      if(a>pNo){pNo=a;no=c;}if(b>pNeto){pNeto=b;neto=c;}if(d>pNom){pNom=d;nombre=c;}if(e>pTipo){pTipo=e;tipo=c;}});
    if(no>=0&&neto>=0){const puntaje=pNo+pNeto+pNom+pTipo;if(!mejor||puntaje>mejor.puntaje)mejor={fila:f,no,neto,nombre,tipo,puntaje};}
  }
  return mejor;
}
/* Además de los renglones leídos, el arreglo lleva «descartadas»: [{hoja,fila,texto}] con los que parecen de una persona y no
   se pudieron leer (clave con letras, neto en blanco o escrito como texto). Los totales, encabezados repetidos y renglones
   vacíos no se listan. Así nadie desaparece de la comparación sin que se diga. */
function ctrlExtraerFilasNOI(matriz,layout,hoja){
  const filas=[],descartadas=[];let leido=0,parcial=0,fuera=0;
  const descartar=(r,f,s)=>{
    const nombre=layout.nombre>=0?String(r[layout.nombre]??'').trim():'',crudo=String(r[layout.neto]??'').trim(),m=crudo===''?null:ctrlNumero(r[layout.neto]);
    const total=r.some(v=>typeof v==='string'&&/^(SUB\s*-?\s*TOTAL|(GRAN\s+)?TOTAL(ES)?|SUMAS?)(?![A-ZÑ])/i.test(v.trim()))&&!(nombre&&/\d/.test(s));
    if(total){parcial=0;return;}
    if(!nombre&&!crudo||ctrlPuntajeColNOI('no',ctrlNormHdr(s))||ctrlPuntajeColNOI('neto',ctrlNormHdr(crudo)))return;
    if(crudo===''&&!/\d/.test(s))return; // título de departamento o firma: ni clave ni importe
    const cerca=(a,b)=>Math.abs(a-b)<.015;
    if(!nombre&&!s&&m!=null&&[leido,parcial,leido+fuera,parcial+fuera].some(x=>x&&cerca(m,x))){parcial=0;return;} // total sin rótulo
    if(m!=null)fuera+=m;
    descartadas.push({hoja,fila:f+1,texto:[nombre||'sin nombre',s?'clave '+String(r[layout.no]).trim():'sin clave',crudo===''?'sin neto':m!=null?'$'+money(m):'neto «'+crudo+'»'].join(' · ')});
  };
  const headers=(matriz[layout.fila]||[]).map(ctrlNormHdr);
  const cols={rfc:headers.findIndex(h=>/^(RFC|RFCTRABAJADOR|RFCEMPLEADO)$/.test(h)),curp:headers.findIndex(h=>/^(CURP|CURPTRABAJADOR)$/.test(h)),nss:headers.findIndex(h=>/^(NSS|NUMEROSEGURIDADSOCIAL|NUMERODESEGURIDADSOCIAL|REGISTROIMSS)$/.test(h))};
  for(let f=layout.fila+1;f<matriz.length;f++){
    const r=matriz[f]||[],s=String(r[layout.no]??'').trim().replace(/\s/g,'');
    if(!/^\d+(?:\.0+)?$/.test(s)){descartar(r,f,s);continue;}
    const no=Math.trunc(Number(s)),m=ctrlNumero(r[layout.neto]);if(!no||r[layout.neto]==null||String(r[layout.neto]).trim()===''||m==null||!Number.isFinite(m)){descartar(r,f,s);continue;}
    leido+=m;parcial+=m;
    filas.push({no,m:redondearCentavos(m),nombre:layout.nombre>=0?String(r[layout.nombre]||'').trim():'',rfc:cols.rfc>=0?r[cols.rfc]:'',curp:cols.curp>=0?r[cols.curp]:'',nss:cols.nss>=0?r[cols.nss]:'',tipo:layout.tipo>=0&&/FINIQ/i.test(String(r[layout.tipo]))?'FINIQUITO':'NOMINA',hoja,fila:f+1});
  }
  filas.descartadas=descartadas;return filas;
}
function ctrlAvisoDescartadasNOI(xs){
  if(!xs.length)return '';
  return `<div role="alert" data-noi-descartadas style="background:var(--amber-bg);border:1px solid var(--amber);border-radius:9px;padding:9px 12px;margin-bottom:10px;font-size:12.5px"><b>${xs.length===1?'1 renglón del archivo no se pudo leer y no entra':xs.length+' renglones del archivo no se pudieron leer y no entran'} en la comparación:</b><ul style="margin:6px 0 6px 18px">${xs.slice(0,15).map(x=>`<li>${esc(x.hoja)}, fila ${x.fila}: ${esc(x.texto)}</li>`).join('')}</ul>${xs.length>15?`Y ${xs.length-15} más. `:''}Si son trabajadores, corrige su clave o su neto en el archivo y vuelve a elegirlo.</div>`;
}
/* Con qué fechas y números se conoce el periodo del cierre, para comparar con lo que el archivo dice de sí mismo.
   Una fotografía quincenal guardada con número de semana lleva fechas de semana: se usan las de su quincena.
   Primero va el número NOI, que es el que se ve en pantalla (la clave interna 24 puede ser el NOI 55). */
function ctrlPeriodoEsperadoNOI(c,obra=OBRA){
  let desde=c?.snapshot?.desde||'',hasta=c?.snapshot?.hasta||'';const numeros=[Number(c?.semana)],P=window.PLATINUM_PERIODOS;
  try{
    const p=P?.resolver?.(obra?.id,c.periodo==='QUINCENAL'?{fecha:desde,periodicidad:'QUINCENAL'}:{semana:Number(c.semana)});
    if(p){if(c.periodo==='QUINCENAL'&&p.desde){desde=p.desde;hasta=p.hasta;}numeros.unshift(Number(p.numero_noi));numeros.push(Number(p.semana),Number(p.semana)%100);}
  }catch(e){}
  // El reporte puede traer el número de semana del año en vez del de la obra.
  if(c?.periodo!=='QUINCENAL')for(const f of [desde,hasta])if(f){const d=new Date(f+'T12:00Z');d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));numeros.push(Math.ceil(((d-Date.UTC(d.getUTCFullYear(),0,1))/86400000+1)/7));}
  const propios=c?.periodo==='QUINCENAL'?[]:[...new Map((P?.personas?.(obra?.id,Number(c?.semana))||[]).map(x=>[x.desde+'|'+x.hasta,{desde:x.desde,hasta:x.hasta}])).values()];
  return {desde,hasta,numeros:[...new Set(numeros)].filter(n=>n>0),obraId:obra?.id,obraNombre:obra?.nombre,propios};
}
/* La clave NOI es una referencia del archivo, no una identidad. Se conserva
   junto con el UUID y la clave de la fotografía, incluso si se renumera la ficha. */
function ctrlIdentificadorNOI(tipo,valor){
  let s=String(valor??'').trim().toUpperCase().replace(/[\s.\-]/g,'');
  if(tipo==='nss'&&/^\d{10,11}$/.test(s))s=s.padStart(11,'0');
  return (tipo==='rfc'?/^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/:tipo==='curp'?/^[A-ZÑ]{4}\d{6}[HM][A-ZÑ]{5}[A-Z0-9]\d$/:/^\d{11}$/).test(s)?s:'';
}
function ctrlNombreIdentidadNOI(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 ]/g,' ').split(/\s+/).filter(Boolean).sort().join(' ');}
function ctrlCruzarIdentidadNOI(leidas,items,workers,obraId,resueltas=[]){
  const padron=workers.filter(w=>(!w.obra_id||w.obra_id===obraId)&&!w.eliminado).map(w=>({...w,nombre:w.nombre||[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ')}));
  items.forEach(x=>{if(!padron.some(w=>w.id===x.trabajador_id))padron.push({id:x.trabajador_id,no_trab:x.numero,nombre:x.nombre});});
  const claves=['rfc','curp','nss'],idx=Object.fromEntries(claves.map(k=>[k,new Map()])),nombres=new Map();
  const add=(map,key,w)=>{if(key)map.set(key,[...(map.get(key)||[]),w]);};
  padron.forEach(w=>{claves.forEach(k=>add(idx[k],ctrlIdentificadorNOI(k,w[k]),w));add(nombres,ctrlNombreIdentidadNOI(w.nombre),w);});
  const seen=new Map(),out=[],errores=[];
  leidas.forEach(n=>{
   try{
    const ids=Object.fromEntries(claves.map(k=>[k,ctrlIdentificadorNOI(k,n[k])])),nombre=ctrlNombreIdentidadNOI(n.nombre),hits=new Map();
    claves.forEach(k=>{const a=ids[k]?idx[k].get(ids[k])||[]:[];if(a.length>1)throw Error(`Identidad ${k.toUpperCase()} duplicada en el padrón. Revisa la fila ${n.fila} de ${n.hoja}.`);a.forEach(w=>hits.set(w.id,w));});
    if(hits.size>1)throw Error(`Los identificadores de la fila ${n.fila} corresponden a personas distintas. No se importó NOI.`);
    let w=[...hits.values()][0],metodo=w?'IDENTIFICADORES':'NOMBRE_UNICO';
    if(!w&&nombre){const a=nombres.get(nombre)||[];if(a.length>1)throw Error(`Nombre ambiguo en la fila ${n.fila}. Se requiere RFC, CURP o NSS.`);w=a[0];}
    if(!nombre&&!claves.some(k=>ids[k]))throw Error(`Fila ${n.fila}: se requiere nombre, RFC, CURP o NSS. El número de trabajador por sí solo no verifica identidad.`);
    if(w){
      const distintos=claves.filter(k=>ids[k]&&ctrlIdentificadorNOI(k,w[k])&&ids[k]!==ctrlIdentificadorNOI(k,w[k]));
      const resuelta=distintos.length===1&&distintos[0]==='rfc'?resueltas.find(r=>r.trabajador_id===w.id&&r.rfc_origen===ids.rfc&&r.rfc_validado===ctrlIdentificadorNOI('rfc',w.rfc)
        &&r.curp===ids.curp&&r.nss===ids.nss&&ctrlNombreIdentidadNOI(r.nombre)===nombre):null;
      if(distintos.length&&!resuelta)throw Error(`Identificadores contradictorios en la fila ${n.fila} (#${n.no} ${n.nombre}): ${distintos.map(k=>`${k.toUpperCase()} NOI ${ids[k]} / ficha ${ctrlIdentificadorNOI(k,w[k])}`).join('; ')}. Coteja el documento y corrige la fuente equivocada; no se reemplazará la identidad automáticamente.`);
      if(nombre&&ctrlNombreIdentidadNOI(w.nombre)&&nombre!==ctrlNombreIdentidadNOI(w.nombre))throw Error(`El nombre y la identidad no concuerdan en la fila ${n.fila}. Revisa el reporte y la ficha.`);
    }
    const identidad={version:1,metodo:w?metodo:'SIN_IDENTIFICAR',...ids,nombre:n.nombre,numero_noi:n.no,numero_plataforma:w?.no_trab??null,hoja:n.hoja,fila:n.fila};
    const key=w?'UUID:'+w.id:'FUENTE:'+JSON.stringify([ids,nombre,n.no]),prev=seen.get(key);
    if(prev){if(prev.n.m!==n.m||prev.n.no!==n.no||prev.n.tipo!==n.tipo||JSON.stringify(prev.ids)!==JSON.stringify(ids)||prev.nombre!==nombre)throw Error(`El reporte repite una identidad con datos distintos en la fila ${n.fila}.`);return;}
    seen.set(key,{n,ids,nombre});out.push({n,w,identidad});
   }catch(e){errores.push({hoja:n.hoja,fila:n.fila,numero:n.no,nombre:n.nombre,mensaje:e.message});}
  });
  if(errores.length){const e=Error(errores.map(x=>x.mensaje).join('\n'));e.conflictosNOI=errores;throw e;}
  return out;
}
function ctrlTextoLayoutNOI(hojas){
  const lineas=[];
  hojas.forEach(h=>{lineas.push(`HOJA: ${h.nombre}`);h.matriz.slice(0,120).forEach((r,i)=>lineas.push(`FILA ${i+1}: `+(r||[]).slice(0,40).map((v,c)=>`C${c+1}=${String(v??'').replace(/[\t\r\n]+/g,' ').slice(0,100)}`).join('\t')));});
  return lineas.join('\n').slice(0,58000);
}
async function ctrlLayoutNOIConIA(hojas){
  const j=await iaLlamar(IA_FN.extract,{tipo:'reporte_nomina_noi',texto:ctrlTextoLayoutNOI(hojas),pista:'Ubica exclusivamente la fila de encabezados y las columnas de clave/número del trabajador, nombre y neto pagado. Los índices FILA y C son 1-based.'});
  if(!(j&&j.ok)||j.error)throw new Error(j&&j.error?j.error:'Gemini no pudo reconocer la estructura.');
  const h=hojas.find(x=>ctrlNormHdr(x.nombre)===ctrlNormHdr(j.hoja))||hojas[0];
  const layout={fila:Number(j.fila_encabezado)-1,no:Number(j.columna_clave)-1,neto:Number(j.columna_neto)-1,nombre:j.columna_nombre==null?-1:Number(j.columna_nombre)-1,tipo:j.columna_tipo==null?-1:Number(j.columna_tipo)-1,puntaje:0,porIA:true};
  if(!Number.isInteger(layout.fila)||layout.fila<0||layout.fila>=h.matriz.length||!Number.isInteger(layout.no)||layout.no<0||!Number.isInteger(layout.neto)||layout.neto<0)throw new Error('Gemini no devolvió coordenadas válidas.');
  return {hoja:h,layout};
}
async function ctrlOpenConciliacion(id){if(!window.PLATINUM_CONCILIADOR){toast("Actualiza la plataforma para abrir el Conciliador General.","err");return;}return window.PLATINUM_CONCILIADOR.abrirCierre(id,1);}
function ctrlRenderConciliacion(rows,editable=false){
  if(!rows.length)return '<div class="empty"><div class="big">⚖️</div>Aún no se importa el reporte final de NOI.</div>';
  const dif=rows.filter(x=>x.estatus!=='COINCIDE');
  return `<div class="stats"><div class="stat g"><div class="n">${rows.length-dif.length}</div><div class="l">Coinciden</div></div><div class="stat r"><div class="n">${dif.length}</div><div class="l">Diferencias / faltantes</div></div></div>
    ${ctrlTabla(['No.','Trabajador','Tipo','Método de pago','PLATINUM','NOI','Diferencia','Estado'],rows.map((x,i)=>`<tr><td>${x.trabajador_numero??'—'}${x.detalle?.identidad_noi&&Number(x.detalle.identidad_noi.numero_noi)!==Number(x.trabajador_numero)?'<br><small>NOI #'+esc(x.detalle.identidad_noi.numero_noi)+'</small>':''}</td><td>${esc(x.trabajador_nombre)}</td><td>${x.tipo_calculo}</td>
      <td>${x.detalle?.excepcion_noi?'EFECTIVO · EXCEPCIÓN AUTORIZADA':x.detalle?.sin_servicio_confirmado&&x.monto_platinum===0&&x.monto_noi===0?'SIN SERVICIO CONFIRMADO · sin pago'+(x.detalle.sin_servicio_confirmado.idse_pendiente?'<br><small>IDSE pendiente de completar</small>':''):x.tipo_calculo==='FINIQUITO'&&x.monto_platinum===0&&x.monto_noi===0?'FINIQUITO NETO $0 · sin cheque':editable?(x.tipo_calculo==='FINIQUITO'?ctrlEstado(x.metodo_pago||'CHEQUE'):'PAGO PENDIENTE · sin cheque automático'):`${ctrlEstado(x.metodo_pago||'TRANSFERENCIA')}${x.cheque_id?' <span title="Cheque vinculado">🧾</span>':x.pago_id?' <span title="Transferencia vinculada">💸</span>':''}`}</td>
      <td>${x.monto_platinum==null?'—':'$'+money(x.monto_platinum)}</td><td>${x.monto_noi==null?'—':'$'+money(x.monto_noi)}${x.detalle?.excepcion_noi?`<br><small>NOI original $${money(x.detalle.excepcion_noi.neto_original)}<br>Nómina por transferencia $${money(x.detalle.excepcion_noi.nomina_transferencia)}<br>Finiquito en efectivo $${money(x.detalle.excepcion_noi.finiquito_efectivo)}</small>`:''}</td><td style="color:${Number(x.diferencia)?'var(--red)':'var(--green)'}"><b>$${money(x.diferencia)}</b></td><td>${ctrlEstado(x.estatus)}</td></tr>`))}`;
}
/* Quien autoriza ve lo que advertía el reporte guardado, aunque lo haya guardado otra persona. */
function ctrlNotaArchivoNOI(archivos,cierre){
  const a=[...(archivos||[])].reverse().find(x=>x.etapa===1&&cierre?.archivo_noi_sha256&&x.sha256===cierre.archivo_noi_sha256),m=a?.propuesta?.aviso_archivo;
  return m?.length?`<div role="alert" data-noi-contexto-guardado style="background:var(--red-bg);border:1px solid var(--red);border-radius:8px;padding:9px 11px;margin-top:8px"><b>El reporte guardado parece de otro periodo o de otro centro:</b> ${esc(m.join('; '))}. Compruébalo antes de autorizar.</div>`:'';
}
function ctrlMetodoNOI(i,metodo){
  const st=window._CTRLNOI,r=st&&st.rows&&st.rows[i];if(!r)return;
  if(r.tipo_calculo!=='FINIQUITO')r.metodo_pago='TRANSFERENCIA';
}
async function ctrlRespaldosCeroNOI(cruces,items,cierre){
  const fuera=cruces.filter(x=>x.w&&x.n.m===0&&!items.some(i=>i.trabajador_id===x.w.id));
  if(!fuera.length)return {sinServicio:new Map(),finiquitos:new Set()};
  const {data,error}=await sb.rpc('control_noi_sin_servicio',{p_cierre:cierre.id});
  if(error||!Array.isArray(data))throw Error('No se pudo verificar el respaldo de los ceros sin servicio. No se guardó NOI. '+(error?.message||'Respuesta inválida.'));
  const sinServicio=new Map(data.map(x=>[x.trabajador_id,x]));
  const personal=fuera.filter(x=>!sinServicio.has(x.w.id)).map(x=>x.w);
  const historicos=await proyCargarHistoricos(personal);
  const suyo=w=>typeof rangoPropioDe==='function'?rangoPropioDe(w,cierre.snapshot?.desde,cierre.snapshot?.hasta):[cierre.snapshot?.desde,cierre.snapshot?.hasta];
  const fins=personal.flatMap(w=>proyFiniquitosSemana([w],...suyo(w),historicos));
  return {sinServicio,finiquitos:new Set(fins.filter(w=>w.monto_finiquito!=null&&Number(w.monto_finiquito)===0).map(w=>w.id))};
}
/* Preparar reabre el cierre: la pantalla se arma otra vez con otro objeto de cierre y sin lectura. Por eso el archivo y sus
   finiquitos se conservan aquí, y el contexto se compara por centro, usuario y cierre, no por identidad de objetos. */
async function ctrlActualizarFotoNOI(){
  const st=window._CTRLNOI,c=window._CTRL_CIERRE,obra=OBRA.id,usuario=USER?.id,flow=window.PLATINUM_FLOWS;
  if(!st?.file||!st.finiquitosFuera?.length||!c||!flow||window._CTRLNOI_FOTO)return;
  const editable=x=>['BORRADOR','REVISADO'].includes(x.estado),protegida='Solicita reapertura: la fotografía autorizada no se modifica.';
  if(!editable(c)){toast(protegida,'err');return;}
  if(!confirm('¿Preparar la fotografía actual del borrador y volver a comparar este archivo NOI? No se autoriza el cierre ni se alteran pagos.'))return;
  const completa=x=>st.finiquitosFuera.every(id=>(x?.snapshot?.items||[]).some(i=>i.trabajador_id===id&&i.tipo==='FINIQUITO'&&Number(i.monto)===0));
  const exigir=()=>{if(OBRA?.id!==obra||USER?.id!==usuario||window._CTRL_CIERRE?.id!==c.id)throw Error('Cambió el centro o el cierre; este archivo no se volvió a comparar. Abre otra vez la conciliación.');};
  const consultar=async()=>{const d=await flow.call('DETALLE',{cierre_id:c.id});exigir();return d.cierre;};
  let lista=false;const btn=$('noi-foto');window._CTRLNOI_FOTO=true;if(btn)btn.disabled=true;
  try{
    // Estado vigente sin reabrir: otra persona pudo autorizar el cierre o preparar la fotografía.
    const previo=await consultar();
    if(!editable(previo))throw Error(protegida);
    if(!completa(previo)){await flow.preparar(c.id);exigir();}
    if(!completa(window._CTRL_CIERRE)){
      if(!completa(await consultar())){toast('La fotografía no se ha aplicado. Revisa el flujo de preparación o la aprobación histórica; no se guardó NOI.','err');return;}
      await ctrlOpenConciliacion(c.id);exigir();
    }
    lista=true;
  }catch(e){toast(e.message,'err');}finally{window._CTRLNOI_FOTO=false;if($('noi-foto')===btn&&btn)btn.disabled=false;}
  if(lista)return window.PLATINUM_CONCILIADOR.releerNOI(st.file,st.hash);
}
/* Quienes tienen días propios se calculan en NOI aparte del resto: son dos reportes de la misma nómina. Se reúnen en un solo libro, cada
   uno en su hoja y sin cambiar ninguna celda, y ese libro es el original que se archiva y se compara. El libro recuerda de qué archivo salió
   cada hoja, para que al volver a leerlo se sepa lo mismo. */
async function ctrlUnirArchivosNOI(files){
  const wb=XLSX.utils.book_new(),usados=new Set(),hojas=[],distintos=[];
  for(const f of files){
    const b=new Uint8Array(await f.arrayBuffer());if(!b.length)throw Error(`«${f.name}» está vacío.`);
    if(!distintos.some(x=>x.b.length===b.length&&x.b.every((v,i)=>v===b[i])))distintos.push({f,b});
  }
  if(distintos.length===1)return distintos[0].f;
  distintos.forEach(({f,b},a)=>{
    let origen;try{origen=XLSX.read(b,{type:'array'});}catch(e){throw Error(`«${f.name}» no se pudo abrir: ${e.message}`);}
    const nombre=String(f.name||'NOI'),base=nombre.replace(/\.[a-z0-9]{2,5}$/i,'');
    if(!origen.SheetNames.some(h=>XLSX.utils.sheet_to_json(origen.Sheets[h],{header:1}).length))throw Error(`«${nombre}» no tiene renglones.`);
    origen.SheetNames.forEach(h=>{
      let n=(origen.SheetNames.length>1?base.slice(0,14)+' '+h:base).replace(/[\[\]:*?\/\\]/g,' ').trim().slice(0,28)||'NOI',k=2;const raiz=n;
      while(usados.has(n.toUpperCase()))n=raiz.slice(0,26)+' '+(k++);
      usados.add(n.toUpperCase());XLSX.utils.book_append_sheet(wb,origen.Sheets[h],n);hojas.push({hoja:n,archivo:a,nombre});
    });
  });
  wb.Custprops={PLATINUM_NOI:encodeURIComponent(JSON.stringify(hojas))};
  return new File([XLSX.write(wb,{bookType:'xlsx',type:'array'})],distintos.map(({f})=>String(f.name||'NOI').replace(/\.[a-z0-9]{2,5}$/i,'')).join(' + ').slice(0,140)+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
/* De qué archivo salió cada hoja de un libro reunido; null si es un reporte solo. */
function ctrlOrigenHojasNOI(wb){
  let xs=null;try{xs=JSON.parse(decodeURIComponent(wb?.Custprops?.PLATINUM_NOI||'null'));}catch(e){}
  return Array.isArray(xs)&&new Set(xs.map(x=>x.archivo)).size>1?new Map(xs.map(x=>[x.hoja,x])):null;
}
/* Cada grupo se calcula aparte y el reporte de uno puede traer en ceros a quien se pagó en el otro: ese renglón no cuenta y se dice en
   pantalla. Quien trae neto en los dos se pagaría dos veces, aunque sea el mismo importe: no se elige ninguno. */
function ctrlSepararGruposNOI(leidas,{origen=null,propios=[]}={}){
  const llave=n=>JSON.stringify([n.no,ctrlNombreIdentidadNOI(n.nombre),...['rfc','curp','nss'].map(k=>ctrlIdentificadorNOI(k,n[k]))]),de=n=>origen?origen.get(n.hoja)?.archivo:n.hoja,pagos=new Map();
  for(const n of leidas)if(n.m!==0){const k=llave(n);if(!pagos.has(k))pagos.set(k,new Map());if(!pagos.get(k).has(de(n)))pagos.get(k).set(de(n),n);}
  const dobles=origen?[...pagos.values()].filter(m=>m.size>1):[];
  if(dobles.length){
    const e=Error('Hay personas con neto en los dos reportes.');
    e.conflictosNOI=dobles.map(m=>{const xs=[...m.values()],n=xs[1];return {hoja:n.hoja,fila:n.fila,numero:n.no,nombre:n.nombre,mensaje:`Trae neto en los dos reportes: ${xs.map(x=>`$${money(x.m)} en «${origen.get(x.hoja).nombre}»`).join(' y ')}. Déjalo sólo en el de sus días.`};});throw e;
  }
  const fuera=propios.length?leidas.filter(n=>n.m===0&&[...(pagos.get(llave(n))?.keys()||[])].some(k=>k!==de(n))):[],filas=leidas.filter(n=>!fuera.includes(n));
  filas.fuera=fuera;return filas;
}
async function ctrlLeerArchivoNOI(inp){
  const file=inp.files&&inp.files[0];if(!file)return;
  const contexto={obra:OBRA.id,cierre:window._CTRL_CIERRE,preview:$('noi-preview')},pasado=inp.pasado===true,corrige=inp.corrige===true;// periodo pasado: sólo se guarda la comparación; corrige: además su fotografía se puede preparar otra vez
  window._CTRLNOI=null;
  try{
    const buf=await file.arrayBuffer(),wb=XLSX.read(buf,{type:'array'});
    const hojas=wb.SheetNames.map(nombre=>({nombre,matriz:XLSX.utils.sheet_to_json(wb.Sheets[nombre],{header:1,defval:'',raw:true,blankrows:true})}));
    if(!hojas.some(h=>h.matriz.length))throw new Error('El archivo no contiene filas.');
    // Cada archivo reunido se lee por su cuenta: el que no trae encabezados reconocibles también pasa por la lectura asistida, y si no se puede se dice cuál.
    const origen=ctrlOrigenHojasNOI(wb),grupos=origen?[...new Set([...origen.values()].map(x=>x.archivo))].map(a=>hojas.filter(h=>origen.get(h.nombre)?.archivo===a)):[hojas],archivoDe=g=>origen.get(g[0].nombre).nombre;
    const detectadas=[],lecturas=[],leer=ds=>ds.map(x=>ctrlExtraerFilasNOI(x.hoja.matriz,x.layout,x.hoja.nombre));let porIA=false;
    for(const g of grupos){
      let ds=g.map(hoja=>({hoja,layout:ctrlDetectarLayoutNOI(hoja.matriz)})).filter(x=>x.layout),ls=leer(ds);
      if(!ds.length||!ls.flat().length){
        try{ds=[await ctrlLayoutNOIConIA(g)];ls=leer(ds);if(origen&&!ls.flat().length)throw Error('no trae trabajadores con un neto válido.');}
        catch(e){throw origen?Error(`«${archivoDe(g)}»: ${e.message}`):e;}
        porIA=true;
      }
      detectadas.push(...ds);lecturas.push(...ls);
    }
    const leidas=lecturas.flat(),descartadas=lecturas.flatMap(x=>x.descartadas);
    if(!leidas.length)throw new Error('Se localizaron encabezados, pero no se encontraron trabajadores con un neto válido.'+(descartadas.length?` No se pudo leer, por ejemplo, la fila ${descartadas[0].fila}: ${descartadas[0].texto}.`:''));
    // Lo que el archivo dice de sí mismo se compara con el periodo y el centro abiertos; el aviso queda también en lo guardado.
    const esperado=ctrlPeriodoEsperadoNOI(contexto.cierre),revisar=(ds,nombre)=>contradiccionesNOI(contextoArchivoNOI({filas:ds.flatMap(d=>d.hoja.matriz.slice(0,d.layout.fila)),nombre,obras:OBRAS}),esperado),
      avisos=origen?[...new Set(grupos.flatMap(g=>revisar(detectadas.filter(d=>g.includes(d.hoja)),archivoDe(g))))]:revisar(detectadas,file.name),aviso=avisos.length?{aviso_archivo:avisos}:{};
    if(OBRA.id!==contexto.obra||window._CTRL_CIERRE!==contexto.cierre||$('noi-preview')!==contexto.preview||inp.files[0]!==file)throw Error('Cambió el centro, el cierre o el archivo durante la lectura. Vuelve a seleccionar el archivo.');
    const exp=(window._CTRL_CIERRE.snapshot&&window._CTRL_CIERRE.snapshot.items)||[],out=[],usados=new Set();
    const hash=await ctrlSha(buf);
    const {data:resueltas,error:errorResueltas}=await sb.rpc('control_identidades_noi_resueltas',{p_cierre:contexto.cierre.id,p_sha:hash});
    if(errorResueltas||!Array.isArray(resueltas))throw Error('No se pudieron verificar las resoluciones de identidad del archivo: '+(errorResueltas?.message||'respuesta incompleta'));
    const separadas=ctrlSepararGruposNOI(leidas,{origen,propios:esperado.propios}),cruces=ctrlCruzarIdentidadNOI(separadas,exp,WORKERS,OBRA.id,resueltas),noi=new Map(cruces.filter(x=>x.w).map(x=>[x.w.id,x]));
    const ceros=cruces.some(x=>x.n.m===0)?await ctrlRespaldosCeroNOI(cruces,exp,contexto.cierre):{sinServicio:new Map(),finiquitos:new Set()};
    if(exp.some(x=>noi.has(x.trabajador_id)&&exp.filter(z=>z.trabajador_id===x.trabajador_id).length>1))throw Error('Una persona tiene varios conceptos en la fotografía. Se requiere un desglose NOI por concepto; no se reutilizará el mismo neto.');
    exp.forEach(x=>{const cruce=noi.get(x.trabajador_id),n=cruce?.n,w=WORKERS.find(z=>z.id===x.trabajador_id);if(n)usados.add(cruce);out.push({obra_id:OBRA.id,cierre_id:window._CTRL_CIERRE.id,trabajador_id:x.trabajador_id,
      trabajador_numero:x.numero,trabajador_nombre:x.nombre,tipo_calculo:x.tipo||'NOMINA',metodo_pago:x.tipo==='FINIQUITO'?(finTransDe(w,window._CTRL_CIERRE.semana)?'TRANSFERENCIA':'CHEQUE'):'TRANSFERENCIA',monto_platinum:redondearCentavos(Number(x.monto)-(x.tipo==='FINIQUITO'?0:Math.min(Number(x.prevision_social)||0,Number(x.monto)))),monto_noi:n?n.m:null,
      detalle:{sueldo_nomina:x.sueldo_nomina||0,prevision_social:x.prevision_social||0,retenciones:x.retenciones||0,identidad_noi:cruce?.identidad||null,archivo:file.name,hojas:detectadas.map(d=>d.hoja.nombre),lector:porIA?'IA_LAYOUT':'AUTOMATICO',...aviso},importado_por_email:USER.email||''});});
    cruces.forEach(cruce=>{if(usados.has(cruce))return;const {n,w}=cruce,sinServicio=n.m===0&&w?ceros.sinServicio.get(w.id):null;
      const finCero=n.m===0&&w&&ceros.finiquitos.has(w.id),tipo=finCero?'FINIQUITO':n.tipo;
      out.push({obra_id:OBRA.id,cierre_id:window._CTRL_CIERRE.id,trabajador_id:w?.id||null,trabajador_numero:w?.no_trab??n.no,trabajador_nombre:String(n.nombre||'NO EN SNAPSHOT'),
      tipo_calculo:tipo,metodo_pago:tipo==='FINIQUITO'?'CHEQUE':'TRANSFERENCIA',monto_platinum:sinServicio&&tipo==='NOMINA'?0:null,monto_noi:n.m,
      detalle:{identidad_noi:cruce.identidad,...(sinServicio&&tipo==='NOMINA'?{sin_servicio_confirmado:sinServicio}:{}),archivo:file.name,hoja:n.hoja,fila:n.fila,lector:porIA?'IA_LAYOUT':'AUTOMATICO',...aviso},importado_por_email:USER.email||''});});
    const {data:excepciones,error:errorExcepciones}=await sb.rpc('control_excepciones_noi',{p_cierre:contexto.cierre.id,p_sha:hash});
    if(errorExcepciones)throw errorExcepciones;
    if(!Array.isArray(excepciones))throw Error('No se pudo comprobar el alcance de las excepciones autorizadas.');
    const excepcionPorId=new Map(excepciones.map(e=>[e.trabajador_id,e]));
    if(OBRA.id!==contexto.obra||window._CTRL_CIERRE!==contexto.cierre||$('noi-preview')!==contexto.preview||inp.files[0]!==file)throw Error('Cambió el centro, el cierre o el archivo durante la lectura. Vuelve a seleccionar el archivo.');
    window._CTRLNOI={rows:out,file,hash,lector:porIA?'IA_LAYOUT':'AUTOMATICO',registrosNOI:cruces.length,contradicciones:avisos,descartadas,finiquitosFuera:[...ceros.finiquitos]};
    const prev=out.map((x,i)=>{const e=excepcionPorId.get(x.trabajador_id),aplica=e&&x.tipo_calculo==='FINIQUITO'&&x.monto_noi===Number(e.neto_original);
      const m=aplica?Number(e.finiquito_efectivo):x.monto_noi;
      return {...x,_i:i,monto_noi:m,detalle:{...x.detalle,...(aplica?{excepcion_noi:e}:{})},diferencia:redondearCentavos((x.monto_platinum||0)-(m||0)),estatus:x.monto_platinum==null?'SIN_PLATINUM':m==null?'SIN_NOI':redondearCentavos(x.monto_platinum-m)===0?'COINCIDE':'DIFERENCIA'};});
    window._CTRLNOI.porRevisar=prev.filter(x=>x.estatus!=='COINCIDE').length;
    const resumen=`<div style="background:var(--blue-bg);border:1px solid var(--border);border-radius:9px;padding:9px 12px;margin-bottom:10px;font-size:12px"><b>Lectura por identidad:</b> ${cruces.length} trabajador(es) · ${detectadas.map(d=>`${esc(d.hoja.nombre)}, encabezados fila ${d.layout.fila+1}`).join(' · ')}. Se conservan las claves de NOI y de la fotografía.${separadas.fuera.length?`<div data-noi-otro-grupo style="margin-top:4px">${separadas.fuera.length===1?'1 renglón en $0.00 no cuenta porque su neto viene':separadas.fuera.length+' renglones en $0.00 no cuentan porque su neto viene'} en el otro reporte: ${esc(separadas.fuera.slice(0,12).map(n=>`#${n.no} ${n.nombre}`).join(', '))}${separadas.fuera.length>12?` y ${separadas.fuera.length-12} más`:''}.</div>`:''}</div>`+ctrlAvisoDescartadasNOI(descartadas);
    const otro=avisos.length?`<div role="alert" data-noi-contexto style="background:var(--red-bg);border:1px solid var(--red);border-radius:9px;padding:10px 12px;margin-bottom:10px;font-size:13px"><b style="color:var(--red)">Este archivo parece de otro periodo o de otro centro.</b><ul style="margin:6px 0 6px 18px">${avisos.map(a=>`<li>${esc(a.charAt(0).toUpperCase()+a.slice(1))}.</li>`).join('')}</ul>Ábrelo y compruébalo antes de guardar. Si te equivocaste de archivo, elige el correcto.</div>`:'';
    const identidades=resueltas.length?`<div role="status" class="fhint">Identidad histórica documentada: ${resueltas.map(r=>`RFC del reporte ${esc(r.rfc_origen)} · RFC vigente ${esc(r.rfc_validado)}`).join('; ')}. Se conserva el RFC original del archivo; la resolución sólo aplica a este periodo, trabajador y huella.</div>`:'';
    const foto=identidades+(ceros.finiquitos.size?`<div role="alert" style="padding:10px;border:1px solid var(--amber);border-radius:9px;margin-bottom:8px">${ceros.finiquitos.size} finiquito(s) cero confirmado(s) aún no está(n) en la fotografía guardada. ${corrige?'Guarda esta conciliación y después pulsa «Preparar fotografía actual» para incluirlo(s).':pasado?'La fotografía de un periodo pasado no se actualiza desde aquí: quedará(n) como diferencia por revisar.':'No se omitirá su desglose de retenciones. <button class="btn" id="noi-foto" onclick="ctrlActualizarFotoNOI()">Preparar fotografía y volver a comparar</button>'}</div>`:'');
    $('noi-preview').innerHTML=otro+(porIA?IA_BANNER:'')+resumen+foto+`<div style="margin-bottom:8px"><button class="btn dark" id="noi-save" onclick="ctrlGuardarNOI()">💾 Guardar conciliación</button> <b>${esc(file.name)}</b><div class="fhint">${pasado?'Periodo pasado: se guarda la comparación con su fotografía; los pagos registrados no cambian. Un finiquito por cheque sin folio queda PENDIENTE por el neto de NOI; los cheques con folio no cambian.':'Nómina normal: pago pendiente, sin cheque automático. Desde el sábado 12:00 revisa y confirma candidatos. Finiquitos: cheque por defecto, salvo transferencia previamente autorizada. Casos sin servicio y finiquitos de neto cero: sin pago ni cheque.'}</div></div>`+ctrlRenderConciliacion(prev,!pasado);
  }catch(e){
    if(e.conflictosNOI?.length&&OBRA.id===contexto.obra&&window._CTRL_CIERRE===contexto.cierre&&$('noi-preview')===contexto.preview){
      $('noi-preview').innerHTML=`<div role="alert" style="padding:12px;border:1px solid var(--red);border-radius:9px"><b>Archivo leído: ${e.conflictosNOI.length} conflicto(s) de identidad por revisar.</b><p>No se guardó ni se sustituyó la conciliación. Las fichas y los pagos están intactos. Compara estos campos con los documentos y vuelve a importar después de corregir la fuente equivocada.</p>${ctrlTabla(['Hoja / fila','No. NOI / nombre','Diferencia'],e.conflictosNOI.map(x=>`<tr><td>${esc(x.hoja)} / ${esc(x.fila)}</td><td>#${esc(x.numero)} ${esc(x.nombre)}</td><td>${esc(x.mensaje)}</td></tr>`))}</div>`;
      toast(`Archivo leído: revisa los ${e.conflictosNOI.length} conflictos de identidad que se muestran abajo.`,'err');
    }else toast('No se pudo leer NOI: '+e.message,'err');
  }
}
async function ctrlGuardarNOI(){if(!window.PLATINUM_CONCILIADOR){toast("Actualiza la plataforma para abrir el Conciliador General.","err");return;}
  const st=window._CTRLNOI,c=window._CTRL_CIERRE;
  if(st?.contradicciones?.length&&!confirm(`ATENCIÓN: este archivo parece de otro periodo o de otro centro.\n\n${st.contradicciones.map(a=>'· '+a).join('\n')}\n\nArchivo: ${st.file?.name||''}\n¿Guardarlo de todos modos como la conciliación de ${typeof periodoBreve==='function'?periodoBreve(c?.semana):'S'+c?.semana} de ${OBRA?.nombre||''}? La advertencia queda anotada en la conciliación.`))return;
  return window.PLATINUM_CONCILIADOR.guardarNOI();}
async function ctrlExportConciliacion(){
  const c=window._CTRL_CIERRE;if(!c)return;const {data,error}=await fetchAllRows(()=>sb.from(CTRL_TABLAS.noi).select('*').eq('obra_id',OBRA.id).eq('cierre_id',c.id));
  if(error){toast('No se pudo leer la conciliación guardada: '+textoError(error),'err');return;}
  if(!(data||[]).length){toast('No hay conciliación guardada.','err');return;}
  const aviso=data.find(x=>x.detalle?.aviso_archivo?.length)?.detalle.aviso_archivo;
  data.sort((a,b)=>(Number(a.trabajador_numero)||9e9)-(Number(b.trabajador_numero)||9e9)||String(a.trabajador_nombre||'').localeCompare(String(b.trabajador_nombre||'')));
  await ctrlExportar('CONCILIACIÓN NOI'+(aviso?' · ADVERTENCIA AL GUARDAR: '+aviso.join('; '):''),['NO.','TRABAJADOR','TIPO','MÉTODO PAGO','PLATINUM','NOI','DIFERENCIA','ESTADO'],data.map(x=>[x.trabajador_numero??'',x.trabajador_nombre,x.tipo_calculo,x.metodo_pago||'TRANSFERENCIA',x.monto_platinum??'',x.monto_noi??'',x.diferencia,x.estatus]),`CONCILIACION_NOI_S${c.semana}`,'CONCILIACION_NOI');
}
async function ctrlExportCierres(){
  const a=window._CTRLCIERRES||[];await ctrlExportar('CIERRES DE NÓMINA',['SEMANA','PERIODO','ESTADO','TRABAJADORES','NÓMINA','PREVISIÓN','RETENCIONES','FINIQUITOS','NETO','REVISÓ','AUTORIZÓ'],a.map(c=>['S'+c.semana,c.periodo,c.estado,c.total_trabajadores,c.total_nomina,c.total_prevision,c.total_retenciones,c.total_finiquitos,c.total_neto,c.revisado_por_email||'',c.autorizado_por_email||'']),'CIERRES_NOMINA','CIERRE_NOMINA');
}
function ctrlLunes(f){
  const d=new Date(f+'T12:00'),dow=(d.getDay()+6)%7;d.setDate(d.getDate()-dow+(dow<=2?0:7));return d.toISOString().slice(0,10);
}
function ctrlHabiles(f,n=5){
  const d=new Date(f+'T12:00');let x=0;while(x<n){d.setDate(d.getDate()+1);if(d.getDay()!==0&&d.getDay()!==6)x++;}return d.toISOString().slice(0,10);
}
async function openCtrlMovimientos(){
  ctrlAuditar('SEGURIDAD_SOCIAL','ABRIR');const {data,error}=await ctrlLeer(CTRL_TABLAS.mov);if(error){toast(ctrlFaltaScript(error),'err');return;}
  const a=(data||[]).sort((x,y)=>String(y.fecha_efectiva).localeCompare(String(x.fecha_efectiva)));window._CTRLMOV=a;
  const editar=puedeEditarTrabajador();
  modal(ctrlNav('📅 IMSS · IDSE · SUA')+`<div class="m-body" data-lista="openCtrlMovimientos"><div style="display:flex;gap:8px;flex-wrap:wrap">${editar?`<button class="btn dark" onclick="openCtrlNuevoMovimiento()">＋ Registrar</button><button class="btn" onclick="ctrlSincronizarMovimientos()">↻ Detectar movimientos</button>`:''}<button class="btn" onclick="openCtrlIncidentes()">🏥 Expediente IMSS único</button><button class="btn" onclick="openCtrlAltasCortas()">↔️ Sin servicio</button><button class="btn" onclick="ctrlExportMovimientos()">⬇ Excel</button></div>
    <p class="fhint" style="margin-top:8px">“Proceso interno” aplica la regla lunes (solicitudes lunes-miércoles: lunes de esa semana; jueves-domingo: lunes siguiente). “Límite legal” es un control separado de 5 días hábiles y debe validarse con el calendario oficial.</p>
    ${ctrlListaMovimientos(a,editar)}</div>`,'lg');
}
/* Pide el motivo de una corrección y no cierra la ventana hasta que el servidor confirma. */
function ctrlPedirMotivo({titulo,aviso='',boton='Guardar',campos='',guardar}){
  modal2(`<div class="m-head"><h2>${esc(titulo)}</h2><button class="x" onclick="closeModal2()">×</button></div>
    <div class="m-body">${aviso?`<p style="font-size:12.5px;margin-bottom:10px">${esc(aviso)}</p>`:''}${campos}<label for="ctrl-motivo">Motivo *</label><textarea id="ctrl-motivo" rows="2" maxlength="500" placeholder="Por qué se corrige"></textarea><div id="ctrl-motivo-error" role="alert" style="color:var(--red);font-size:12.5px;margin-top:8px"></div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="ctrl-motivo-ok">${esc(boton)}</button></div>`,'md');
  const btn=$('ctrl-motivo-ok');
  btn.onclick=()=>ocupado(btn,async()=>{
    const m=$('ctrl-motivo').value.trim(),falla=t=>{const e=$('ctrl-motivo-error');if(e)e.textContent=t;else toast(t,'err');};
    if(m.length<5){falla('Escribe el motivo (mínimo 5 letras).');$('ctrl-motivo').focus();return;}
    markWrite();
    try{await guardar(m);}catch(e){falla(ctrlNoGuardado(e,'la corrección'));}
  });
}
/* Anular un acta o una evaluación NOM-035: se conserva con su motivo y deja de contar en listas, reportes y formatos. */
function registroAnular(tipo,id){
  const x=(tipo==='ACTA'?ACTAS:NOM).find(r=>r.id===id);if(!x||!puedeEditarTrabajador())return;
  const w=WORKERS.find(w=>w.id===x.trabajador_id);
  ctrlPedirMotivo({titulo:tipo==='ACTA'?'Anular '+String(x.tipo||'acta').toLowerCase():'Anular evaluación NOM-035',aviso:`${w?fullName(w)+' · ':''}${fmtD(x.fecha)}. Se conserva en el historial con tu nombre y el motivo, y deja de contar.${tipo==='ACTA'?' Si ya se firmó, guarda también el original en papel.':''}`,boton:'Anular',guardar:async motivo=>{
    const r=await sb.rpc('registro_laboral_anular',{p_tipo:tipo,p_id:id,p_motivo:motivo});if(r.error)throw r.error;
    x.activo=false;closeModal2();toast('Registro anulado.','ok');renderActasView();renderNomView();}});
}
const CTRL_PASO_ANTERIOR={ACEPTADO:'PRESENTADO',PRESENTADO:'PREPARADO',RECHAZADO:'PREPARADO',PREPARADO:'PENDIENTE'};
function openCtrlCorregirMov(id){
  const x=(window._CTRLMOV||[]).find(m=>m.id===id);if(!x)return;
  const presentado=['PRESENTADO','ACEPTADO'].includes(x.estado),anterior=CTRL_PASO_ANTERIOR[x.estado];
  modal(ctrlNav('✎ Corregir movimiento','openCtrlMovimientos')+`<div class="m-body"><p><b>${esc(x.trabajador_nombre)}</b> · ${esc(typeof CTRL_MOV_TEXTO==='object'&&CTRL_MOV_TEXTO[x.tipo]||x.tipo)} · efectiva ${fmtD(x.fecha_efectiva)} · ${ctrlEstado(x.estado)}${x.folio?` · folio ${esc(x.folio)}`:''}</p>
    <div style="display:grid;gap:8px;margin-top:14px">${presentado?`<button class="btn" onclick="ctrlCorregirMov('${id}','FOLIO')">Corregir el folio o la evidencia</button>`:''}${anterior?`<button class="btn" onclick="ctrlCorregirMov('${id}','REGRESAR')">Regresar a ${esc(anterior)}</button>`:''}<button class="btn" onclick="ctrlCorregirMov('${id}','CANCELAR')">Cancelar este movimiento</button></div>
    <p class="fhint" style="margin-top:12px">Nada se borra: queda registrado quién lo corrigió, cuándo y por qué. Esto no presenta ni cancela nada ante el IMSS.</p></div>`,'md');
}
function ctrlCorregirMov(id,accion){
  const x=(window._CTRLMOV||[]).find(m=>m.id===id);if(!x||!puedeEditarTrabajador())return;
  const ficha=['PRESENTADO','ACEPTADO'].includes(x.estado)&&CTRL_MOV_FICHA[x.tipo]&&(accion==='CANCELAR'||(accion==='REGRESAR'&&x.estado==='PRESENTADO'))?` La ficha del trabajador también deja de decir «${CTRL_MOV_FICHA[x.tipo]} PRESENTADA» y regresa a lo que decía antes.`:'';
  let dudoso=false;
  ctrlPedirMotivo({titulo:{FOLIO:'Corregir folio o evidencia',REGRESAR:'Regresar un paso',CANCELAR:'Cancelar movimiento'}[accion],aviso:`${x.trabajador_nombre} · ${typeof CTRL_MOV_TEXTO==='object'&&CTRL_MOV_TEXTO[x.tipo]||x.tipo} del ${fmtD(x.fecha_efectiva)}.${ficha}`,boton:accion==='CANCELAR'?'Cancelar movimiento':'Guardar',
    campos:accion==='FOLIO'?`<label for="ctrl-folio">Folio o acuse</label><input id="ctrl-folio" value="${esc(x.folio||'')}"><label for="ctrl-evid" style="margin-top:8px">Enlace de evidencia</label><input id="ctrl-evid" value="${esc(x.evidencia_url||'')}" style="margin-bottom:8px">`:'',
    guardar:async motivo=>{
      const nuevo={folio:$('ctrl-folio')?.value||null,evidencia_url:$('ctrl-evid')?.value||null};
      const leer=()=>sb.from(CTRL_TABLAS.mov).select('*').eq('id',id).maybeSingle();
      // Sin respuesta se relee antes de decir que falló, y también antes de repetirlo: enviarlo a ciegas regresaría dos pasos.
      const llego=async()=>{
        const l=await leer();dudoso=!!l.error;if(l.error)throw Error(avisoDudoso('la corrección'));
        return accion==='FOLIO'?mismoDato(l.data,nuevo):l.data?.estado===(accion==='CANCELAR'?'CANCELADO':CTRL_PASO_ANTERIOR[x.estado]);
      };
      const listo=dudoso&&await llego();
      // Si otra persona ya lo movió desde que se abrió la lista, repetir el paso lo regresaría dos: se avisa cómo quedó y no se envía.
      if(!listo){const {data:hoy,error}=await leer();if(error)throw error;if(!hoy||hoy.estado!==x.estado)throw Error(`No se guardó: otra persona ya cambió este movimiento${hoy?' y ahora está '+String(hoy.estado).toLowerCase():''}. Cierra esta ventana y vuelve a la lista para verlo.`);}
      const r=listo?{}:await sb.rpc('control_movimiento_ss_corregir',{p_accion:accion,p_id:id,p_datos:{motivo,version:x.updated_at,...nuevo}});
      if(r.error&&!sinRespuesta(r.error))throw r.error;
      if(r.error&&!await llego())throw Error('No se guardó porque se cortó la conexión. Vuelve a guardar.');
      if(!r.data)await loadObraData(OBRA.id,{trasGuardar:['trabajadores']}); // sin la respuesta no se sabe si cambió la ficha: se vuelve a leer
      else if(r.data.ficha_regresada){const w=WORKERS.find(w=>w.id===x.trabajador_id);if(w){w.movimiento_imss=r.data.ficha_movimiento||'SIN MOVIMIENTO';w.fecha_mov_imss=r.data.ficha_fecha||null;}renderTable();}
      closeModal2();toast('Movimiento corregido.','ok');await openCtrlMovimientos();
    }});
}
function openCtrlNuevoMovimiento(){
  window._CTRLOP=nuevaOperacion();
  modal(ctrlNav('＋ Movimiento de seguridad social','openCtrlMovimientos')+`<div class="m-body"><div class="grid" style="grid-template-columns:2fr 1fr">
    <div><label>Trabajador</label><select id="cm-w">${ctrlOpcionesTrabajador()}</select></div>
    <div><label>Movimiento</label><select id="cm-t"><option>ALTA</option><option>REINGRESO</option><option>BAJA</option><option value="MODIFICACION_SALARIO">CAMBIO DE SALARIO</option><option>INCAPACIDAD</option></select></div>
    <div><label>Fecha en que se recibió</label><input id="cm-sol" type="date" value="${today()}"></div><div><label>Fecha efectiva</label><input id="cm-efe" type="date" value="${today()}"></div>
    <div class="c2" style="grid-column:span 2"><label>Canales</label><input id="cm-can" value="IMSS, IDSE, SUA, NOI" placeholder="IMSS, IDSE, SUA, NOI, INFONAVIT"></div>
    <div class="c2" style="grid-column:span 2"><label>Observaciones</label><textarea id="cm-obs" rows="2"></textarea></div></div></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlMovimientos()">Cancelar</button><button class="btn dark" onclick="unaVez(this,ctrlGuardarMovimiento)">Guardar</button></div>`,'md');
}
async function ctrlGuardarMovimiento(){
  const w=WORKERS.find(x=>x.id===$('cm-w').value),sol=$('cm-sol').value,efe=$('cm-efe').value;if(!w||!sol||!efe){toast('Completa trabajador y fechas.','err');return;}
  const op=window._CTRLOP,ventana=ctrlVentana();
  const fila={obra_id:OBRA.id,trabajador_id:w.id,trabajador_numero:w.no_trab,trabajador_nombre:fullName(w),tipo:$('cm-t').value,fecha_solicitud:sol,fecha_efectiva:efe,
    fecha_proceso_interno:ctrlLunes(sol),fecha_limite_legal:ctrlHabiles(efe),canales:$('cm-can').value.split(',').map(x=>x.trim().toUpperCase()).filter(Boolean),observaciones:$('cm-obs').value.trim(),creado_por_email:USER.email||''};
  markWrite();const {error}=await guardarNuevo(CTRL_TABLAS.mov,fila,op,{que:'el movimiento'});if(error){toast(ctrlFaltaScript(error),'err');return;}
  await ctrlAuditar('SEGURIDAD_SOCIAL','REGISTRAR',fila,'MOVIMIENTO',op.id);toast('Movimiento registrado.','ok');await ctrlTrasGuardar(ventana,openCtrlMovimientos);
}
/* Detectar, presentar y aceptar movimientos (uno o varios con el mismo folio): 36-imss-sin-servicio-st7.js. */
async function ctrlMovEstado(id,estado,extra={}){const ventana=ctrlVentana();if(await ctrlMoverMovimientos([id],estado,extra))await ctrlTrasGuardar(ventana,openCtrlMovimientos);}
async function ctrlExportMovimientos(){const a=window._CTRLMOV||[];await ctrlExportar('MOVIMIENTOS DE SEGURIDAD SOCIAL',['NO.','TRABAJADOR','TIPO','SOLICITUD','EFECTIVA','PROCESO INTERNO','LÍMITE LEGAL','CANALES','ESTADO','FOLIO'],a.map(x=>[x.trabajador_numero??'',x.trabajador_nombre,x.tipo,x.fecha_solicitud,x.fecha_efectiva,x.fecha_proceso_interno,x.fecha_limite_legal,(x.canales||[]).join(', '),x.estado,x.folio||'']),'MOVIMIENTOS_IMSS_IDSE_SUA','SEGURIDAD_SOCIAL');}
async function openCtrlDocumentos(historial=false){
  ctrlAuditar('CUMPLIMIENTO_OBRA','ABRIR');const {data,error}=await fetchAllRows(()=>sb.from('v_control_documentos_semaforo').select('*').eq('obra_id',OBRA.id));if(error){toast(ctrlFaltaScript(error),'err');return;}
  const todos=(data||[]).sort((x,y)=>String(x.fecha_vencimiento||'9999').localeCompare(String(y.fecha_vencimiento||'9999'))),pasado=x=>['RENOVADO','ANULADO'].includes(x.estado_manual),escribe=puedeEditarTrabajador();
  const viejos=todos.filter(pasado),a=historial?todos:todos.filter(x=>!pasado(x));window._CTRLDOCS=a;
  modal(ctrlNav('🗂️ Expediente de cumplimiento')+`<div class="m-body" data-lista="openCtrlDocumentos"><div style="display:flex;gap:8px;flex-wrap:wrap">${escribe?'<button class="btn dark" onclick="openCtrlNuevoDocumento()">＋ Documento</button>':''}<button class="btn" onclick="ctrlExportDocumentos()">⬇ Excel</button>${viejos.length?`<button class="btn" onclick="openCtrlDocumentos(${!historial})">${historial?'Ocultar':'Ver'} renovados y anulados (${viejos.length})</button>`:''}</div>
  ${ctrlTabla(['Tipo','Documento / tercero','Folio','Vence','Semáforo','Responsable','Evidencia','Acción'],a.map(x=>`<tr><td>${esc(String(x.tipo||'').replaceAll('_',' '))}</td><td><b>${esc(x.titulo)}</b><br><span style="font-size:10px">${esc(x.tercero||'')}</span>${pasado(x)&&x.cambio_motivo?`<br><span style="font-size:10px;color:var(--mut)">${esc(x.cambio_motivo)} · ${esc(x.cambio_por||'')} · ${fmtD(x.cambio_en)}</span>`:''}</td><td>${esc(x.folio||'—')}</td><td>${fmtD(x.fecha_vencimiento)||'—'}</td><td>${ctrlEstado(x.semaforo)}</td><td>${esc(x.responsable||'—')}</td><td>${x.evidencia_url?`<a href="${esc(x.evidencia_url)}" target="_blank" rel="noopener">Abrir</a>`:'Pendiente'}</td><td style="white-space:nowrap">${escribe&&!pasado(x)?`<button class="btn${['VENCIDO','POR_VENCER'].includes(x.semaforo)?' dark':''}" onclick="openCtrlNuevoDocumento('${x.id}','RENOVAR')">Renovar</button> <button class="btn" onclick="openCtrlNuevoDocumento('${x.id}','CORREGIR')">Corregir</button> <button class="btn" onclick="ctrlAnularDocumento('${x.id}')">Anular</button>`:''}</td></tr>`),'Sin documentos de cumplimiento.')}</div>`,'lg');
}
/* Sin documento: captura nueva. RENOVAR guarda uno nuevo y saca al anterior de los vencidos; CORREGIR cambia el mismo renglón. */
function openCtrlNuevoDocumento(id=null,accion='NUEVO'){
  const x=id?(window._CTRLDOCS||[]).find(d=>d.id===id):null;if(id&&!x)return;
  const ren=accion==='RENOVAR',v=k=>x?esc(x[k]??''):'',sel=(o,k,def)=>o.map(t=>`<option value="${t}" ${(x?x[k]:def)===t?'selected':''}>${t.replaceAll('_',' ')}</option>`).join('');
  window._CTRLDOC={id,accion,version:x?.updated_at||null};window._CTRLOP=nuevaOperacion();
  modal(ctrlNav(ren?'🔄 Renovar documento':x?'✎ Corregir documento':'＋ Documento de cumplimiento','openCtrlDocumentos')+`<div class="m-body">${ren?`<p style="font-size:12.5px;margin-bottom:12px">Captura los datos del documento nuevo. El anterior (vence ${fmtD(x.fecha_vencimiento)||'sin fecha'}) queda como <b>RENOVADO</b> y sale de los vencidos.</p>`:''}<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
    <div><label for="cd-t">Tipo</label><select id="cd-t">${sel(['SIROC','REPSE','CONTRATO','OPINION_32D','OPINION_IMSS','OPINION_INFONAVIT','POLIZA','LICENCIA','OTRO'],'tipo','SIROC')}</select></div>
    <div><label for="cd-n">Título *</label><input id="cd-n" value="${v('titulo')}"></div><div><label for="cd-ter">Tercero / emisor</label><input id="cd-ter" value="${v('tercero')}"></div><div><label for="cd-fol">Folio${ren?' del documento nuevo':''}</label><input id="cd-fol" value="${ren?'':v('folio')}"></div>
    <div><label for="cd-em">Emisión</label><input id="cd-em" type="date" value="${ren?today():v('fecha_emision')}"></div><div><label for="cd-ve">Vencimiento${ren?' nuevo *':''}</label><input id="cd-ve" type="date" value="${ren?'':v('fecha_vencimiento')}"></div>
    <div><label for="cd-al">Alertar con días</label><input id="cd-al" type="number" min="0" max="365" value="${x?.alerta_dias??30}"></div><div><label for="cd-es">Estado</label><select id="cd-es">${sel(['VIGENTE','EN_TRAMITE','NO_APLICA','SUSPENDIDO'],'estado_manual','VIGENTE')}</select></div>
    <div><label for="cd-res">Responsable</label><input id="cd-res" value="${v('responsable')}"></div><div><label for="cd-url">Enlace evidencia</label><input id="cd-url" placeholder="https://..." value="${ren?'':v('evidencia_url')}"></div>
    <div style="grid-column:1/-1"><label for="cd-obs">Observaciones</label><textarea id="cd-obs" rows="2">${v('observaciones')}</textarea></div></div></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlDocumentos()">Cancelar</button><button class="btn dark" id="cd-ok" onclick="unaVez(this,ctrlGuardarDocumento)">${ren?'Guardar renovación':'Guardar'}</button></div>`,'md');
}
async function ctrlGuardarDocumento(){
  const c=window._CTRLDOC||{accion:'NUEVO'},titulo=$('cd-n').value.trim();if(!titulo){toast('Escribe el título.','err');return;}
  const em=$('cd-em').value,ve=$('cd-ve').value,al=parseInt($('cd-al').value);
  if(em&&ve&&ve<em){toast('El vencimiento no puede ser anterior a la emisión.','err');return;}
  if(c.accion==='RENOVAR'&&!ve){toast('Captura el vencimiento del documento nuevo.','err');return;}
  const f={obra_id:OBRA.id,tipo:$('cd-t').value,titulo,tercero:$('cd-ter').value.trim(),folio:$('cd-fol').value.trim(),fecha_emision:em||null,fecha_vencimiento:ve||null,
    alerta_dias:Number.isInteger(al)?Math.min(365,Math.max(0,al)):30,evidencia_url:$('cd-url').value.trim()||null,responsable:$('cd-res').value.trim(),estado_manual:$('cd-es').value,observaciones:$('cd-obs').value.trim(),creado_por_email:USER.email||''};
  const op=window._CTRLOP,ventana=ctrlVentana();markWrite();
  if(c.id){
    const hecho=await ctrlCambiarDocumento(c,f);if(hecho.error){toast(hecho.error,'err');return;}
    toast(c.accion==='RENOVAR'?'Documento renovado; el anterior ya no cuenta como vencido.':'Documento corregido.','ok');await ctrlTrasGuardar(ventana,openCtrlDocumentos);return;
  }
  const {error}=await guardarNuevo(CTRL_TABLAS.docs,f,op,{que:'el documento'});if(error){toast(ctrlFaltaScript(error),'err');return;}
  await ctrlAuditar('CUMPLIMIENTO_OBRA','REGISTRAR',f,'DOCUMENTO',op.id);toast('Documento guardado.','ok');await ctrlTrasGuardar(ventana,openCtrlDocumentos);
}
/* Corregir o renovar. Si se cortó la respuesta, o el servidor ve otra versión porque el intento anterior sí llegó, se relee antes de
   decir que falló: la corrección se reconoce por sus datos y la renovación por el documento que sustituye al anterior. */
async function ctrlCambiarDocumento(c,f){
  const {error}=await sb.rpc('control_documento_cumplimiento',{p_accion:c.accion,p_id:c.id,p_datos:{...f,version:c.version}});
  if(!error)return {};
  if(!sinRespuesta(error)&&!c.dudoso)return {error:ctrlFaltaScript(error)};
  const q=sb.from(CTRL_TABLAS.docs).select('*').eq('obra_id',f.obra_id),l=await(c.accion==='RENOVAR'?q.eq('sustituye_a',c.id):q.eq('id',c.id));
  c.dudoso=true;if(l.error)return {error:avisoDudoso(c.accion==='RENOVAR'?'la renovación':'la corrección')};
  if((l.data||[]).some(x=>mismoDato(x,f)))return {};
  if(c.accion==='RENOVAR'&&l.data?.length)return {error:'La renovación ya quedó guardada en el intento anterior, con los datos de entonces. Actualiza la lista y corrígela ahí.'};
  return {error:sinRespuesta(error)?'No se guardó porque se cortó la conexión. Vuelve a guardar: no se va a repetir.':ctrlFaltaScript(error)};
}
function ctrlAnularDocumento(id){
  const x=(window._CTRLDOCS||[]).find(d=>d.id===id);if(!x||!puedeEditarTrabajador())return;
  ctrlPedirMotivo({titulo:'Anular documento',aviso:`${x.titulo}${x.folio?' · folio '+x.folio:''}. Se conserva en el historial y deja de contar.${x.sustituye_a?' El documento al que renovó vuelve a quedar vigente.':''}`,boton:'Anular documento',guardar:async motivo=>{
    const r=await sb.rpc('control_documento_cumplimiento',{p_accion:'ANULAR',p_id:id,p_datos:{motivo,version:x.updated_at}});
    // Sin respuesta, o al repetir un intento que sí llegó, vale lo que quedó guardado.
    if(r.error){const l=await sb.from(CTRL_TABLAS.docs).select('estado_manual').eq('id',id).maybeSingle();if(l.error||l.data?.estado_manual!=='ANULADO')throw r.error;}
    closeModal2();toast('Documento anulado.','ok');await openCtrlDocumentos();}});
}
async function ctrlExportDocumentos(){const a=window._CTRLDOCS||[];await ctrlExportar('EXPEDIENTE DE CUMPLIMIENTO',['TIPO','TÍTULO','TERCERO','FOLIO','EMISIÓN','VENCIMIENTO','SEMÁFORO','DÍAS RESTANTES','RESPONSABLE','EVIDENCIA'],a.map(x=>[x.tipo,x.titulo,x.tercero||'',x.folio||'',x.fecha_emision||'',x.fecha_vencimiento||'',x.semaforo,x.dias_restantes??'',x.responsable||'',x.evidencia_url||'']),'EXPEDIENTE_CUMPLIMIENTO','CUMPLIMIENTO_OBRA');}
/* Dinero que ya salió en la semana: transferencias EXITOSAS (el mismo folio capturado como global e individual cuenta una
   vez) y cheques EXPEDIDOS o ENTREGADOS. Los cheques PENDIENTES se informan aparte como comprometidos. La previsión social
   sale de lo pagado —concepto del comprobante o excedente sobre el neto registrado, hasta lo autorizado— y nunca se suma
   encima de una transferencia que ya la incluía. */
function ctrlCostosReales(sem,contratista=''){
  const s=String(sem),cen=v=>Math.round((Number(v)||0)*100),deSem=x=>String(x.semana||'').replace(/\D/g,'')===s;
  const ids=new Set(WORKERS.filter(w=>!contratista||String(w.contratista||'')===contratista).map(w=>w.id)),mio=x=>contratista?ids.has(x.trabajador_id):!!x.trabajador_id;
  const exitosas=PAGOS.filter(p=>deSem(p)&&String(p.estado||'').toUpperCase()==='EXITOSO'),unicas=window.PLATINUM_FLOWS?.pagosUnicos?window.PLATINUM_FLOWS.pagosUnicos(exitosas):exitosas;
  const finPagados=new Set((FINTRANS||[]).filter(f=>f.pago_id).map(f=>f.pago_id)),concepto=p=>String(p.banco_contexto?.concepto||'').toUpperCase();
  const t={transfer:0,cheques:0,prevision:0,finiquitos:0,comprometido:0,sinVinculo:0},porTrabajador=new Map(),identificada=new Map();
  for(const p of unicas){
    if(!p.trabajador_id){if(!contratista)t.sinVinculo+=cen(p.importe);continue;}
    if(!mio(p))continue;
    if(finPagados.has(p.id)||concepto(p)==='FINIQUITO')t.finiquitos+=cen(p.importe);
    else if(concepto(p)==='PREVISION_SOCIAL'){t.prevision+=cen(p.importe);identificada.set(p.trabajador_id,(identificada.get(p.trabajador_id)||0)+cen(p.importe));}
    else porTrabajador.set(p.trabajador_id,(porTrabajador.get(p.trabajador_id)||0)+cen(p.importe));
  }
  const autorizada=new Map();DIFS.filter(d=>d.activo!==false&&deSem(d)).forEach(d=>autorizada.set(d.trabajador_id,(autorizada.get(d.trabajador_id)||0)+cen(d.monto)));
  let esperados=new Map();try{esperados=new Map(ctrlEsperadosPagoSemana('S'+s).filter(e=>e.tipo!=='FINIQUITO'&&e.monto!=null).map(e=>[e.w.id,cen(e.monto)]));}catch(e){}
  for(const [id,pagado] of porTrabajador){
    const prev=esperados.has(id)?Math.max(0,Math.min((autorizada.get(id)||0)-(identificada.get(id)||0),pagado-esperados.get(id))):0;
    t.prevision+=prev;t.transfer+=pagado-prev;
  }
  for(const c of CHEQUES){
    if(c.eliminado||!deSem(c)||!mio(c))continue;
    if(['EXPEDIDO','ENTREGADO'].includes(c.estatus))t[c.tipo_pago==='FINIQUITO'?'finiquitos':'cheques']+=cen(c.importe);
    else if(c.estatus==='PENDIENTE')t.comprometido+=cen(c.importe);
  }
  return Object.fromEntries(Object.entries(t).map(([k,v])=>[k,v/100]));
}
async function openCtrlCostos(semElegida){
  const obra=OBRA?.id;ctrlAuditar('COSTOS_OBRA','ABRIR');const {data,error}=await ctrlLeer(CTRL_TABLAS.costos);if(error){toast(ctrlFaltaScript(error),'err');return;}
  const sem=parseInt(semElegida)||(window.PLATINUM_CONCILIADOR?.semanaPago?.()??semObra());try{await window.PLATINUM_CIERRES?.asegurarSemana(sem);}catch(e){}
  let proy=null,avisoProy='';try{proy=(await proyModeloVigente(sem)).modelo.neto;}catch(e){avisoProy=e.message;}
  if(OBRA?.id!==obra)return;
  const a=data||[],b=a.find(x=>x.semana===sem&&x.periodo==='TODOS'&&!x.contratista)||{},r={...ctrlCostosReales(sem),proyeccion:proy},pres=['presupuesto_nomina','presupuesto_prevision','presupuesto_finiquitos','presupuesto_carga_patronal','presupuesto_otros'].reduce((s,k)=>s+(Number(b[k])||0),0),
    real=r.transfer+r.cheques+r.prevision+r.finiquitos+(Number(b.real_carga_patronal)||0)+(Number(b.real_otros)||0);window._CTRLCOST={obra,sem,b,r,pres,real};
  modal(ctrlNav('📊 Costo real de obra')+`<div class="m-body"><div class="grid" style="grid-template-columns:120px auto 1fr;align-items:end"><div><label>Semana</label><input id="co-sem" type="number" min="1" value="${sem}" oninput="ctrlAvisoSemanaCostos()"></div><button class="btn" onclick="ctrlCambiarSemanaCostos()">Consultar</button><button class="btn" onclick="ctrlExportCostos()">⬇ Excel</button></div>
    <div class="stats" style="margin-top:12px"><div class="stat b"><div class="n">${proy==null?'—':'$'+money(proy)}</div><div class="l">Proyectado por motor</div></div><div class="stat g"><div class="n">$${money(real)}</div><div class="l">Real pagado y capturado</div></div><div class="stat a"><div class="n">$${money(r.comprometido)}</div><div class="l">Comprometido · cheques sin expedir</div></div><div class="stat a"><div class="n">$${money(pres)}</div><div class="l">Presupuesto</div></div><div class="stat ${real>pres&&pres?'r':'g'}"><div class="n">${pres?'$'+money(pres-real):'Sin presupuesto'}</div><div class="l">Disponible / variación</div></div></div>
    <div class="grid" style="grid-template-columns:repeat(2,1fr);margin-top:12px">
      <div><label>Presupuesto nómina</label><input id="co-pn" type="number" step=".01" value="${b.presupuesto_nomina||0}"></div><div><label>Presupuesto previsión social</label><input id="co-pp" type="number" step=".01" value="${b.presupuesto_prevision||0}"></div>
      <div><label>Presupuesto finiquitos</label><input id="co-pf" type="number" step=".01" value="${b.presupuesto_finiquitos||0}"></div><div><label>Presupuesto carga patronal</label><input id="co-pc" type="number" step=".01" value="${b.presupuesto_carga_patronal||0}"></div>
      <div><label>Presupuesto otros</label><input id="co-po" type="number" step=".01" value="${b.presupuesto_otros||0}"></div><div><label>Carga patronal real (según SUA)</label><input id="co-rc" type="number" step=".01" value="${b.real_carga_patronal||0}"></div>
      <div><label>Otros reales</label><input id="co-ro" type="number" step=".01" value="${b.real_otros||0}"></div><div><label>Observaciones</label><input id="co-obs" value="${esc(b.observaciones||'')}"></div></div>
    <div class="fhint" style="margin-top:8px">Pagado de ${typeof periodoBreve==='function'?periodoBreve(sem):'S'+sem}: transferencias de nómina $${money(r.transfer)} · cheques de sueldo $${money(r.cheques)}${r.prevision?` · previsión $${money(r.prevision)}`:''} · finiquitos $${money(r.finiquitos)}. Cuentan las transferencias exitosas y los cheques expedidos o entregados; un cheque pendiente todavía no es gasto. La carga real se captura desde la determinación del SUA.${r.sinVinculo?` Hay $${money(r.sinVinculo)} en transferencias sin trabajador identificado, no incluidos.`:''}${avisoProy?` No se pudo calcular la proyección: ${esc(avisoProy)}`:''}</div></div>
    <div class="m-foot"><span id="co-aviso" class="fhint" role="status" style="color:var(--amber)"></span>${puedeEditarTrabajador()?'<button class="btn dark" id="co-guardar" onclick="unaVez(this,ctrlGuardarCosto)">💾 Guardar presupuesto y reales</button>':''}</div>`,'lg');
}
function ctrlCambiarSemanaCostos(){openCtrlCostos(parseInt($('co-sem').value)||semObra());}
// Los importes en pantalla son de la semana consultada: con otro número escrito no se guarda (reemplazaría el de esa semana).
function ctrlAvisoSemanaCostos(){
  const x=window._CTRLCOST,igual=!!x&&parseInt($('co-sem')?.value)===x.sem&&OBRA?.id===x.obra,b=$('co-guardar'),t=$('co-aviso');
  if(b&&!b.closest?.('.overlay')?.dataset?.guardando)b.disabled=!igual;if(t)t.textContent=igual?'':`Estos importes son de ${typeof periodoBreve==='function'?periodoBreve(x?.sem??'—'):'S'+(x?.sem??'—')}. Pulsa «Consultar» para ver y guardar la otra semana.`;
  return igual;
}
async function ctrlGuardarCosto(){
  if(!ctrlAvisoSemanaCostos()){toast('Pulsa «Consultar» antes de guardar: los importes en pantalla son de otra semana.','err');return;}
  const sem=window._CTRLCOST.sem,f={obra_id:OBRA.id,semana:sem,periodo:'TODOS',contratista:'',presupuesto_nomina:Number($('co-pn').value)||0,presupuesto_prevision:Number($('co-pp').value)||0,presupuesto_finiquitos:Number($('co-pf').value)||0,presupuesto_carga_patronal:Number($('co-pc').value)||0,presupuesto_otros:Number($('co-po').value)||0,real_carga_patronal:Number($('co-rc').value)||0,real_otros:Number($('co-ro').value)||0,observaciones:$('co-obs').value.trim(),creado_por_email:USER.email||''};
  const v=await sb.from(CTRL_TABLAS.costos).select('*').eq('obra_id',f.obra_id).eq('semana',sem).eq('periodo','TODOS').eq('contratista','').maybeSingle();
  if(v.error){toast(ctrlFaltaScript(v.error),'err');return;}
  // Si la respuesta de un intento anterior se perdió, lo guardado es lo propio y no lo de otra persona.
  const enviados=window._CTRLCOST.enviados||(window._CTRLCOST.enviados=[]),propio=!!v.data&&enviados.some(x=>mismoDato(v.data,x));
  if(!propio&&(v.data?.updated_at||null)!==(window._CTRLCOST.b?.updated_at||null)){toast('Otra persona guardó esta semana mientras la tenías abierta. Pulsa «Consultar» y vuelve a capturar tu cambio.','err');return;}
  enviados.push(f);markWrite();const {data,error}=await sb.from(CTRL_TABLAS.costos).upsert(f,{onConflict:'obra_id,semana,periodo,contratista'}).select('id').single();if(error){toast(sinRespuesta(error)?avisoDudoso('el presupuesto'):ctrlFaltaScript(error),'err');return;}await ctrlAuditar('COSTOS_OBRA','GUARDAR',f,'PRESUPUESTO',data.id);toast('Costo y presupuesto guardados.','ok');openCtrlCostos(sem);
}
async function ctrlExportCostos(){const x=window._CTRLCOST;if(!x)return;const b=x.b||{},r=x.r;await ctrlExportar('COSTO REAL DE OBRA',['CONCEPTO','PRESUPUESTO','REAL PAGADO'],[['Nómina',b.presupuesto_nomina||0,redondearCentavos(r.transfer+r.cheques)],['Previsión social',b.presupuesto_prevision||0,r.prevision],['Finiquitos',b.presupuesto_finiquitos||0,r.finiquitos],['Carga patronal',b.presupuesto_carga_patronal||0,b.real_carga_patronal||0],['Otros',b.presupuesto_otros||0,b.real_otros||0],['TOTAL',x.pres,x.real],['COMPROMETIDO · CHEQUES SIN EXPEDIR','',r.comprometido],['PROYECCIÓN DEL MOTOR','',r.proyeccion??'']],`COSTO_REAL_S${x.sem}`,'COSTOS_OBRA');}
