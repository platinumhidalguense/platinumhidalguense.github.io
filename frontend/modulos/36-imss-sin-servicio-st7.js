/* El expediente IMSS es una sola lista; se conservan los registros originales. Al volver de una captura se regresa a la misma lista:
   la de una persona si se entró desde su ficha (window._CTRLSALUD_DE) o la de todo el centro. */
async function openCtrlCasosIMSS(){const de=window._CTRLSALUD_DE;return openCtrlIncidentes(WORKERS.some(w=>w.id===de)?de:null);}
/* GUARDAR EN ESTE MÓDULO, EN 35 Y EN 21. Cada ventana de captura estrena operación (window._CTRLOP, ver 114): repetir el clic o volver a
   intentar tras un corte no crea otro registro. Al terminar se vuelve a la lista sólo si la ventana que guardó sigue al frente:
   con «← Volver» la persona pudo pasar a otra captura y esa no se toca. Si lo que abrió es la lista (data-lista), se leyó antes de
   que llegara lo guardado: se vuelve a leer para que salga y nadie lo capture otra vez. */
const ctrlVentana=()=>$('modals')?.lastElementChild||null;
async function ctrlTrasGuardar(ventana,abrir){
  if(ctrlVentana()===ventana&&(await abrir())!==false)return true;
  if(ctrlVentana()?.querySelector(`[data-lista~="${abrir.name}"]`))await abrir();
  return false;
}
/* Se entró desde la ficha de una persona, pero se capturó a otra: la lista de vuelta es la de todo el centro, donde sí sale lo guardado. */
function ctrlSalirDeFicha(id){if(window._CTRLSALUD_DE!==id)window._CTRLSALUD_DE=null;}
function ctrlNoGuardado(e,que='el cambio'){return sinRespuesta(e)?avisoDudoso(que):ctrlFaltaScript(e);}
/* Guarda sobre la versión que se abrió: lo que otra persona cambió mientras tanto no se pisa. Si lo que está guardado es un intento
   anterior de esta misma ventana (llegó y se perdió la respuesta), se sigue desde ahí en lugar de culpar a otra persona. */
async function ctrlCambioConVersion(tabla,id,cambio,op={enviados:[]},opciones={}){
  let r=await guardarCambio(tabla,id,cambio,op.version,opciones);
  if(r.ajeno&&r.actual&&op.enviados.some(x=>mismoDato(r.actual,x)))r=await guardarCambio(tabla,id,cambio,r.actual.updated_at,opciones);
  op.enviados.push(cambio);return r;
}
/* Nombre fijo para el mismo archivo del mismo registro: si subió y se cortó antes de ligarlo, al elegirlo otra vez se usa el que ya
   está y no queda otra copia suelta de un documento médico. */
async function ctrlRutaArchivo(carpeta,id,file){
  const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'})[file.type];
  if(!ext||file.size>8388608)throw new Error('Usa JPG, PNG, WebP o PDF de hasta 8 MB.');
  let u;
  try{const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await new Blob([id,file]).arrayBuffer()))].map(b=>b.toString(16).padStart(2,'0')).join('');u=[h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join('-');}
  catch(e){u=_uuid();}
  return `${carpeta}/${u}.${ext}`;
}
/* Sube el archivo y lo liga a su registro. Sólo da por fallido lo que comprobó: antes relee si el registro ya lo tiene. */
async function ctrlArchivarEn(bucket,ruta,file,tabla,id,campo,extra={}){
  const obra=OBRA.id,{error}=await sb.storage.from(bucket).upload(ruta,file,{contentType:file.type,upsert:false}).then(x=>x,e=>({error:e}));
  if(error&&!/already exists|duplicate/i.test(`${error.message} ${error.error||''}`)){
    const l=await sb.from(tabla).select(campo).eq('id',id).maybeSingle(),tiene=l.data?.[campo];
    if(tiene===ruta)return;
    if(tiene)throw new Error('Otra persona ya archivó este documento. Actualiza la pantalla para verlo.');
    throw new Error(sinRespuesta(error)?'Se cortó la conexión al subir el archivo. Vuelve a elegir el mismo archivo: no se duplica.':'No se pudo subir el archivo: '+textoError(error));
  }
  const r=await guardarCambio(tabla,id,{[campo]:ruta,...extra},null,{que:'el archivo',filtro:q=>q.eq('obra_id',obra).is(campo,null)});
  if(!r.error)return;
  if(r.actual?.[campo])throw new Error('Otra persona ya archivó este documento. Actualiza la pantalla para verlo.');
  throw new Error(r.dudoso?'Se cortó la conexión y no sabemos si el archivo quedó ligado a su registro. Vuelve a elegir el mismo archivo: no se duplica.'
    :'El archivo ya se subió, pero falta ligarlo a su registro. '+(r.error.code?ctrlFaltaScript(r.error)+' ':'')+'Vuelve a elegir el mismo archivo: no se duplica.');
}
/* R-4 (09/12/2026): certificados, casos IMSS y ST-7 son datos de salud (RLS: control_puede_ver_salud = ADMIN o CONTADOR).
   El permiso se consulta al servidor como en el recorrido operativo (control_rrhh_operar · PERMISOS). Sin permiso, o si no
   se pudo comprobar, no se ofrece su captura ni se envía ningún certificado a lectura; los incidentes siguen disponibles. */
async function ctrlPermisoSalud(){
  const usuario=USER?.id;if(!usuario)return {salud:false,error:'sin sesión'};
  try{
    const {data,error}=await sb.rpc('control_rrhh_operar',{p_accion:'PERMISOS',p_datos:{}});
    if(error)throw error;
    if(!data||data.usuario_id!==usuario||USER?.id!==usuario)throw new Error('la consulta de permisos pertenece a otra sesión');
    return {salud:data.salud===true};
  }catch(e){return {salud:false,error:(typeof textoError==='function'?textoError(e):e?.message||String(e))};}
}
function ctrlAvisoSinSalud(error){
  return error
    ?`No se pudo comprobar tu permiso de salud (${error}). Por seguridad no se ofrece la captura de incapacidades, certificados IMSS ni ST-7 y no se envía ningún certificado a lectura. Actualiza e intenta de nuevo.`
    :'Tu usuario no tiene permiso de salud (sólo ADMIN o CONTADOR): no puede ver ni capturar incapacidades, certificados IMSS ni ST-7, y no se envía ningún certificado a lectura. '+(puedeEditarTrabajador()?'Puedes registrar incidentes; pide a un ADMIN o CONTADOR que capture el certificado.':'Tu usuario es sólo de consulta: puedes ver los incidentes, no registrarlos.');
}
/* Lista de trabajadores para capturar un hecho: abre vacía (nunca con la primera persona elegida), activos primero y por número. */
function ctrlOpcionesTrabajador(elegido=''){
  const orden=(a,b)=>(Number(a.no_trab)||999999)-(Number(b.no_trab)||999999)||fullName(a).localeCompare(fullName(b),'es');
  const op=w=>`<option value="${w.id}" ${w.id===elegido?'selected':''}>#${w.no_trab??'—'} · ${esc(fullName(w))}${w.estatus==='ACTIVO'?'':' · '+esc(w.estatus)}</option>`;
  const activos=WORKERS.filter(w=>w.estatus==='ACTIVO').sort(orden),otros=WORKERS.filter(w=>w.estatus!=='ACTIVO').sort(orden);
  return `<option value="">— Selecciona —</option><optgroup label="Activos">${activos.map(op).join('')}</optgroup>${otros.length?`<optgroup label="Bajas y pendientes">${otros.map(op).join('')}</optgroup>`:''}`;
}
const CTRL_ESTADOS_CASO={PENDIENTE_CERTIFICADO:'Pendiente de certificado',PENDIENTE_CALIFICACION:'Pendiente de calificación',EN_SEGUIMIENTO:'En seguimiento',CERRADO:'Cerrado',DESCARTADO:'Descartado'};
/* Estado que corresponde a las fechas y al probable riesgo. Un caso cerrado o descartado no se reabre solo. */
function ctrlEstadoCasoIMSS(c,{desde,riesgo,calificacion=c.calificacion_rt}){
  if(['CERRADO','DESCARTADO'].includes(c.estado))return c.estado;
  if(!desde)return 'PENDIENTE_CERTIFICADO';
  if(riesgo&&!['SI_TRABAJO','NO_TRABAJO'].includes(calificacion))return 'PENDIENTE_CALIFICACION';
  return 'EN_SEGUIMIENTO';
}
/* previo: persona y fechas ya elegidas en «Faltas de la semana»; se pueden cambiar antes de guardar. */
async function openCtrlNuevoCasoIMSS(incidenteId='',previo=null){
  const obra=OBRA?.id,usuario=USER?.id,anterior=$('modals')?.lastElementChild,permiso=await ctrlPermisoSalud();
  if(OBRA?.id!==obra||USER?.id!==usuario||$('modals')?.lastElementChild!==anterior)return;
  if(!permiso.salud){toast(ctrlAvisoSinSalud(permiso.error),'err');return;}
  const inc=(window._CTRLINC||[]).find(x=>x.id===incidenteId);
  window._CTRLIMSS_CERT=null;window._CTRLOP=nuevaOperacion();
  modal(ctrlNav('＋ Caso IMSS','openCtrlCasosIMSS')+`<div class="m-body">
    <div style="padding:11px;border:1px solid var(--line);border-radius:9px;margin-bottom:12px"><label>Importar certificado IMSS (imagen o PDF, máximo 8 MB)</label><input id="im-archivo" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onchange="ctrlLeerCertificadoIMSS(this)"><div class="fhint">La lectura envía el documento a Gemini únicamente después de tu confirmación. Verifica el original antes de guardar; el archivo quedará privado en el expediente de incapacidad.</div><div id="im-lectura"></div></div>
    <div class="grid" style="grid-template-columns:repeat(2,1fr)">
      <div style="grid-column:span 2"><label>Trabajador</label><select id="im-w">${ctrlOpcionesTrabajador(inc?.trabajador_id||previo?.trabajador_id||window._CTRLSALUD_DE)}</select></div>
      <div><label>Tipo de caso</label><select id="im-t"><option>INCAPACIDAD</option><option>ACCIDENTE</option><option>ENFERMEDAD</option></select></div>
      <div><label>Fecha del evento (si se conoce)</label><input id="im-e" type="date" value="${inc?.fecha_hora?fechaMexico(inc.fecha_hora):''}"></div>
      <div><label>Ramo del certificado</label><select id="im-r"><option value="ENFERMEDAD_GENERAL">ENFERMEDAD GENERAL</option><option value="RIESGO_TRABAJO">RIESGO DE TRABAJO</option><option>MATERNIDAD</option><option value="SIN_CERTIFICADO">SIN CERTIFICADO</option></select></div>
      <div><label>Tipo de certificado</label><select id="im-tc"><option>INICIAL</option><option>SUBSECUENTE</option><option>ENLACE</option><option>RECAIDA</option><option value="SIN_CERTIFICADO">SIN CERTIFICADO</option></select></div>
      <div><label>Desde (certificado)</label><input id="im-d" type="date" value="${esc(inc?.incapacidad_desde||previo?.desde||'')}"></div><div><label>Hasta (certificado)</label><input id="im-h" type="date" value="${esc(inc?.incapacidad_hasta||previo?.hasta||'')}"></div>
      <div><label>Folio del certificado</label><input id="im-f" maxlength="80" value="${esc(inc?.folio_imss||'')}"></div><div><label>Folio ST-7 / ST-9</label><input id="im-st" maxlength="80" value="${esc(inc?.folio_st7||'')}"></div>
      <div style="grid-column:span 2"><label><input id="im-prt" type="checkbox" ${inc?.posible_riesgo_trabajo?'checked':''}> El documento indica probable riesgo de trabajo (pendiente de calificación)</label></div>
      <div style="grid-column:span 2"><label>Referencia interna del expediente (sin diagnóstico ni URL pública)</label><input id="im-ref" maxlength="200"></div>
      <div style="grid-column:span 2"><label>Notas operativas</label><textarea id="im-nota" rows="2" placeholder="Seguimiento administrativo, no diagnóstico"></textarea></div>
    </div><p class="fhint" style="margin-top:8px">El calendario no asigna pagador automáticamente. En enfermedad general, el subsidio IMSS procede ordinariamente desde el cuarto día sujeto a cotizaciones; la empresa sólo pagará los días que ustedes confirmen. El probable riesgo no equivale a dictamen.</p></div>
    <div id="im-pagadores" style="display:none;padding:0 16px 14px"><label>Confirma quién cubre los días de este certificado</label><div class="grid" style="grid-template-columns:repeat(2,1fr)"><div><label>Días pagados por la empresa</label><input id="im-empresa-dias" type="number" min="0" value="0" oninput="ctrlPreviewPagoCertificadoIMSS()"></div><div><label>Días de subsidio IMSS esperado</label><input id="im-imss-dias" type="number" min="0" value="0" oninput="ctrlPreviewPagoCertificadoIMSS()"></div></div><div id="im-pago-resumen" class="fhint"></div><label><input id="im-pago-confirmado" type="checkbox"> Revisé el certificado y confirmo esta distribución; los días restantes quedarán sin pago.</label></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlCasosIMSS()">Cancelar</button><button class="btn dark" onclick="unaVez(this,ctrlGuardarCasoIMSS)">Guardar caso</button></div>`,'lg');
  window._CTRLIMSS_INCIDENTE=incidenteId||null;
}
function ctrlPreviewPagoCertificadoIMSS(){
  const c=window._CTRLIMSS_CERT,d=c?.datos?.dias_autorizados||0;
  const emp=Number($('im-empresa-dias')?.value),imss=Number($('im-imss-dias')?.value);
  const valido=Number.isInteger(emp)&&Number.isInteger(imss)&&emp>=0&&imss>=0&&emp+imss<=d;
  if($('im-pago-resumen'))$('im-pago-resumen').textContent=valido?
    `${emp} empresa · ${imss} IMSS esperado · ${d-emp-imss} sin pago. Podrás ajustar fechas individuales en el calendario.`:
    `Los días deben ser enteros, no negativos y sumar como máximo ${d}.`;
}
async function ctrlLeerCertificadoIMSS(input){
  const file=input.files?.[0],box=$('im-lectura');window._CTRLIMSS_CERT=null;
  if($('im-pagadores'))$('im-pagadores').style.display='none';
  if(!file)return;
  if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)||file.size>8388608){toast('Usa JPG, PNG, WebP o PDF de hasta 8 MB.','err');input.value='';return;}
  // R-4: sin permiso de salud no se ofrece la lectura ni se envía el certificado (datos de salud) a un servicio externo.
  const permiso=await ctrlPermisoSalud();
  if(!input.isConnected)return;
  if(!permiso.salud){const aviso=ctrlAvisoSinSalud(permiso.error);input.value='';if(box)box.innerHTML=`<p class="fhint" role="alert">${esc(aviso)}</p>`;toast(aviso,'err');return;}
  if(!confirm('Esta lectura enviará el certificado —incluidos NSS y CURP— a Gemini. ¿Continuar?')){input.value='';return;}
  if(box)box.innerHTML='<p class="fhint">Leyendo el certificado…</p>';
  try{
    const imagen=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||'').split(',')[1]||'');r.onerror=reject;r.readAsDataURL(file);});
    const j=await iaLlamar('gemini-citt',{obra_id:OBRA.id,mime:file.type,imagen},90000);
    if(!j.ok||!j.datos)throw new Error(j.error||'Gemini no pudo leer el certificado.');
    const d=j.datos,limpio=x=>String(x||'').replace(/\W/g,'').toUpperCase();
    const coincidencias=WORKERS.filter(w=>(d.curp&&limpio(w.curp)===limpio(d.curp))||(d.nss&&limpio(w.nss)===limpio(d.nss)));
    if(coincidencias.length===1)$('im-w').value=coincidencias[0].id;
    else $('im-w').value='';
    $('im-d').value=d.fecha_inicio||'';$('im-h').value=d.fecha_hasta||'';
    $('im-r').value=d.ramo_certificado||'SIN_CERTIFICADO';$('im-tc').value=d.tipo_certificado||'SIN_CERTIFICADO';
    $('im-f').value=d.folio_certificado||'';$('im-prt').checked=!!d.probable_riesgo_trabajo;
    window._CTRLIMSS_CERT={file,datos:d,modelo:j.modelo};
    const campos=[['Asegurado',d.nombre_asegurado],['NSS',d.nss],['CURP',d.curp],['Folio',d.folio_certificado],['Expedido',d.fecha_expedicion],['Inicio',d.fecha_inicio],['Días autorizados',d.dias_autorizados],['Patrón',d.patron],['Unidad',d.unidad_medica_expedidora],['UMF adscripción',d.umf_adscripcion],['Delegación',d.delegacion_expedidora],['Médico',d.medico],['Matrícula',d.matricula_medico]];
    const nssDiscrepante=coincidencias.length===1&&d.nss&&coincidencias[0].nss&&limpio(d.nss)!==limpio(coincidencias[0].nss);
    if(box)box.innerHTML=`<div style="margin-top:9px;padding:9px;background:var(--amber-bg);border-radius:8px"><b>Lectura para revisar con el original</b> · ${coincidencias.length===1?`Coincide con #${coincidencias[0].no_trab}`:'No hubo coincidencia única por CURP/NSS; selección manual obligatoria.'}<br>${campos.filter(x=>x[1]!==null&&x[1]!==undefined&&x[1]!=='').map(([k,v])=>`<small style="display:inline-block;margin:3px 9px 0 0"><b>${esc(k)}:</b> ${esc(String(v))}</small>`).join('')}${nssDiscrepante?'<p class="fhint">⚠ El NSS leído no coincide con la ficha. Revisa el original; si la CURP coincide, deberás confirmar expresamente la discrepancia antes de guardar.</p>':''}${d.advertencias?.length?`<p class="fhint">⚠ ${esc(d.advertencias.join(' · '))}</p>`:''}</div>`;
    $('im-pagadores').style.display='block';ctrlPreviewPagoCertificadoIMSS();
  }catch(e){
    const mensaje=typeof textoError==='function'?textoError(e):e.message||String(e);
    if(box)box.innerHTML=`<div class="fhint" style="margin-top:8px">No se completó la lectura: ${esc(mensaje)}<br>Puedes capturar el caso manualmente o <button class="btn" style="padding:4px 8px;margin-top:6px" onclick="ctrlLeerCertificadoIMSS($('im-archivo'))">Reintentar con el mismo archivo</button>.</div>`;
    toast(mensaje,'err');
  }
}
async function ctrlSubirArchivoIMSS(casoId,trabajadorId,file){
  const ruta=await ctrlRutaArchivo(`${OBRA.id}/${trabajadorId}`,casoId,file);
  await ctrlArchivarEn('incapacidades-imss',ruta,file,CTRL_TABLAS.casosIMSS,casoId,'certificado_archivo',{certificado_mime:file.type,updated_at:new Date().toISOString()});
  await ctrlAuditar('CASOS_IMSS','ARCHIVAR_CERTIFICADO',{caso_id:casoId,archivo:ruta},'CASO_IMSS',casoId);
}
async function ctrlAdjuntarCertificadoIMSS(id,boton){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c||c.certificado_archivo)return;
  const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp,application/pdf';
  input.onchange=()=>unaVez(boton,async()=>{const file=input.files?.[0],ventana=ctrlVentana();if(!file)return;
    if(!confirm('Confirma que este archivo corresponde al certificado del caso seleccionado.'))return;
    try{markWrite();await ctrlSubirArchivoIMSS(id,c.trabajador_id,file);}catch(e){toast(e.message||e,'err');return;}
    toast('Certificado archivado.','ok');await ctrlTrasGuardar(ventana,openCtrlCasosIMSS);});
  input.click();
}
async function ctrlVerCertificadoIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c?.certificado_archivo)return;
  const {data,error}=await sb.storage.from('incapacidades-imss').createSignedUrl(c.certificado_archivo,60);
  if(error||!data?.signedUrl){toast('No se pudo abrir el certificado privado.','err');return;}
  window.open(data.signedUrl,'_blank','noopener,noreferrer');
}
function ctrlDetalleDocumentoIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c?.datos_documento)return;
  const w=WORKERS.find(x=>x.id===c.trabajador_id);
  const labels={nombre_asegurado:'Asegurado',nss:'NSS',curp:'CURP',folio_certificado:'Serie y folio',tipo_certificado:'Tipo',ramo_certificado:'Ramo',probable_riesgo_trabajo:'Probable riesgo de trabajo',fecha_inicio:'Inicio',fecha_hasta:'Hasta',dias_autorizados:'Días autorizados',fecha_expedicion:'Expedición',dias_acumulados:'Días acumulados',patron:'Patrón',unidad_medica_expedidora:'Unidad expedidora',umf_adscripcion:'UMF adscripción',delegacion_expedidora:'Delegación expedidora',delegacion_adscripcion:'Delegación adscripción',nivel_atencion:'Nivel de atención',puesto_trabajo:'Puesto',control_maternidad:'Control maternidad',medico:'Médico',matricula_medico:'Matrícula',numero_identificacion:'Identificación',agregado_medico:'Agregado médico',cve_ptal:'Clave postal',consultorio:'Consultorio',turno:'Turno',sexo:'Sexo',fecha_nacimiento:'Fecha nacimiento'};
  const d=c.datos_documento;
  modal(ctrlNav(`📋 Certificado IMSS · #${w?.no_trab??'—'}`,'openCtrlCasosIMSS')+`<div class="m-body"><p class="fhint">Datos transcritos por IA y confirmados al guardar. Ante discrepancia, prevalece el certificado original. Subsidio IMSS = esperado, no comprobado.</p>${Object.entries(labels).map(([k,l])=>`<div class="kv"><b>${esc(l)}</b><span>${esc(d[k]===true?'Sí':d[k]===false?'No':/^(ramo|tipo)_certificado$/.test(k)?textoEstado(d[k]??'—'):d[k]??'—')}</span></div>`).join('')}${d.advertencias?.length?`<p class="fhint">⚠ ${esc(d.advertencias.join(' · '))}</p>`:''}</div><div class="m-foot"><button class="btn" onclick="openCtrlCasosIMSS()">Volver</button>${c.certificado_archivo?`<button class="btn dark" onclick="ctrlVerCertificadoIMSS('${id}')">Abrir original</button>`:''}</div>`,'lg');
}
async function ctrlGuardarCasoIMSS(){
  const w=WORKERS.find(x=>x.id===$('im-w').value),d=$('im-d').value,h=$('im-h').value,r=$('im-r').value,tc=$('im-tc').value;
  if(!w){toast('Selecciona un trabajador.','err');return;}
  if((!!d)!=(!!h)){toast('Captura ambas fechas del certificado.','err');return;}
  const dias=d&&h?Math.round((Date.parse(h+'T12:00:00Z')-Date.parse(d+'T12:00:00Z'))/86400000)+1:0;
  if(dias<0||dias>365||(!d&&(r!=='SIN_CERTIFICADO'||tc!=='SIN_CERTIFICADO'))){toast('Revisa ramo, tipo y fechas del certificado.','err');return;}
  const cert=window._CTRLIMSS_CERT;
  let clasificacion=null;
  if(cert){
    const norm=x=>String(x||'').replace(/\W/g,'').toUpperCase(),dato=cert.datos;
    const curpCoincide=!!dato.curp&&!!w.curp&&norm(dato.curp)===norm(w.curp);
    const nssDiscrepante=!!dato.nss&&!!w.nss&&norm(dato.nss)!==norm(w.nss);
    if((dato.curp&&!curpCoincide)||(!curpCoincide&&nssDiscrepante)){toast('La identidad del documento no coincide con la ficha. Revisa el original; no se puede archivar en otro trabajador.','err');return;}
    if(nssDiscrepante){
      if(!confirm(`La CURP coincide con #${w.no_trab}, pero el NSS leído del certificado (${dato.nss}) difiere del registrado (${w.nss}). ¿Revisaste el original y confirmas archivar esta discrepancia sin modificar la ficha del trabajador?`))return;
      dato.advertencias=[...new Set([...(dato.advertencias||[]),'NSS del certificado distinto al registrado; CURP coincidente y discrepancia confirmada por el operador.'])];
    }
    if(d!==dato.fecha_inicio||h!==dato.fecha_hasta||dias!==dato.dias_autorizados){toast('Las fechas/días difieren de la lectura. Corrige el documento o registra manualmente; no se archivará una copia discordante.','err');return;}
    const patron=norm(dato.patron),empresa=empresaDeObra(OBRA);
    if((/JIRE/.test(patron)&&empresa!=='JIRE')||(/PLATINUM/.test(patron)&&empresa!=='PLATINUM')){toast('La razón social del certificado no corresponde a este centro de trabajo.','err');return;}
    const em=Number($('im-empresa-dias').value),im=Number($('im-imss-dias').value);
    if(!Number.isInteger(em)||!Number.isInteger(im)||em<0||im<0||em+im>dias||!$('im-pago-confirmado').checked){toast('Confirma cuántos días cubre cada parte; el resto quedará sin pago.','err');return;}
    if(r==='ENFERMEDAD_GENERAL'&&im>0&&im>Math.max(0,dias-3)&&!confirm('En enfermedad general el subsidio IMSS ordinariamente inicia el cuarto día de la incapacidad, sujeto a requisitos. ¿Tienes un soporte específico para clasificar más días como IMSS esperado?'))return;
    clasificacion={empresa:em,imss:im};
  }
  const f={obra_id:OBRA.id,trabajador_id:w.id,incidente_id:window._CTRLIMSS_INCIDENTE||null,tipo_caso:$('im-t').value,fecha_evento:$('im-e').value||null,
    ramo_certificado:r,tipo_certificado:tc,probable_riesgo_trabajo:$('im-prt').checked,
    calificacion_rt:$('im-prt').checked?'PENDIENTE':'NO_APLICA',certificado_desde:d||null,certificado_hasta:h||null,
    dias_certificados:dias,folio_certificado:$('im-f').value.trim()||null,
    folio_st7:$('im-st').value.trim()||null,referencia_evidencia:$('im-ref').value.trim()||null,
    observaciones_operativas:$('im-nota').value.trim()||null,
    estado:d?$('im-prt').checked?'PENDIENTE_CALIFICACION':'EN_SEGUIMIENTO':'PENDIENTE_CERTIFICADO'};
  if(cert){f.datos_documento=cert.datos;f.extraccion_modelo=cert.modelo||null;f.extraccion_revisada_en=new Date().toISOString();}
  const op=window._CTRLOP,ventana=ctrlVentana(),id=op.id;
  // La misma incapacidad capturada dos veces obliga a clasificar dos calendarios: si la persona ya tiene una que empieza ese día, se pregunta.
  const {data:previos,error:ePrevios}=await sb.from(CTRL_TABLAS.casosIMSS).select('id,folio_certificado,certificado_desde,certificado_hasta,fecha_evento').eq('obra_id',f.obra_id).eq('trabajador_id',w.id).is('eliminado_en',null);
  if(ePrevios){toast(ctrlFaltaScript(ePrevios),'err');return;}
  // Con el mismo folio es el mismo certificado y el servidor no lo repite: se dice cuál es, sin ofrecer registrarlo otra vez.
  const mismo=f.folio_certificado&&(previos||[]).find(x=>x.id!==id&&x.folio_certificado===f.folio_certificado);
  if(mismo){toast(`No se guardó: ${fullName(w)} ya tiene el certificado con folio ${mismo.folio_certificado}${mismo.certificado_desde?`, del ${fmtD(mismo.certificado_desde)} al ${fmtD(mismo.certificado_hasta)}`:''}. Complétalo desde la lista con «Editar».`,'err');return;}
  const otro=(previos||[]).find(x=>x.id!==id&&(d?x.certificado_desde===d:!x.certificado_desde&&(x.fecha_evento||null)===f.fecha_evento)&&(!f.folio_certificado||!x.folio_certificado||x.folio_certificado===f.folio_certificado));
  if(otro&&!confirm(`${fullName(w)} ya tiene un caso IMSS ${d?`del ${fmtD(otro.certificado_desde)} al ${fmtD(otro.certificado_hasta)}`:'sin fechas de certificado'}, ${otro.folio_certificado?'con folio '+otro.folio_certificado:'todavía sin folio'}. ¿Éste es otro distinto y quieres registrarlo también?\n\nSi es el mismo, cancela y complétalo desde la lista con «Editar».`))return;
  markWrite();const {error}=await guardarNuevo(CTRL_TABLAS.casosIMSS,f,op,{que:'el caso',ignorar:['extraccion_revisada_en']});
  if(error){toast(ctrlFaltaScript(error),'err');return;}
  await ctrlAuditar('CASOS_IMSS','REGISTRAR',{trabajador_id:w.id,ramo:r,tipo_certificado:tc,probable_rt:f.probable_riesgo_trabajo},'CASO_IMSS',id);
  window._CTRLIMSS_INCIDENTE=null;ctrlSalirDeFicha(w.id);
  if(cert){
    try{await ctrlSubirArchivoIMSS(id,w.id,cert.file);}catch(e){toast('El caso ya se guardó, pero falta archivar su certificado: usa «Adjuntar certificado» en la lista. '+(e.message||e),'err');await ctrlTrasGuardar(ventana,openCtrlCasosIMSS);return;}
    try{
      const fechas=ctrlFechasIMSS(d,h),porSemana=new Map();
      fechas.forEach((fecha,i)=>{const sem=ctrlSemanaDeIMSS(w,fecha),pagador=i<clasificacion.empresa?'EMPRESA':i<clasificacion.empresa+clasificacion.imss?'IMSS':'SIN_PAGO';
        if(!porSemana.has(sem))porSemana.set(sem,[]);porSemana.get(sem).push({fecha,pagador});});
      for(const [sem,detalle] of porSemana){const {error:e}=await sb.rpc('control_guardar_semana_imss_detalle',{
        p_caso_id:id,p_semana:sem,p_detalle:detalle,p_nota:'Distribución confirmada al importar certificado; pendiente de comprobar subsidio IMSS.',p_monto:null});if(e)throw e;}
    }catch(e){toast('Certificado archivado, pero falta la distribución de los días: revísala y complétala en Calendario. '+(sinRespuesta(e)?'Se cortó la conexión.':textoError(e)),'err');if(await ctrlTrasGuardar(ventana,openCtrlCasosIMSS))openCtrlSemanaIMSS(id);return;}
  }
  window._CTRLIMSS_CERT=null;
  toast('Caso IMSS registrado. Clasifica cada día antes de aplicarlo a nómina.','ok');if(await ctrlTrasGuardar(ventana,openCtrlCasosIMSS)&&d)openCtrlSemanaIMSS(id);
}
function openCtrlEditarCasoIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c)return;
  const w=WORKERS.find(x=>x.id===c.trabajador_id),tieneSemanas=!!c.control_casos_imss_semanas?.length;
  window._CTRLOP={version:c.updated_at,enviados:[]};
  modal(ctrlNav('✎ Editar incapacidad IMSS','openCtrlCasosIMSS')+`<div class="m-body">
    <p><b>#${w?.no_trab??'—'} ${esc(w?fullName(w):'Trabajador')}</b></p>
    <p class="fhint">Edita los datos del certificado aquí. Los días que paga cada parte se cambian en <b>Calendario</b>. ${tieneSemanas?'Para preservar incidencias y cierres, las fechas del certificado están bloqueadas mientras existan semanas distribuidas.':''}</p>
    <div class="grid" style="grid-template-columns:repeat(2,1fr)">
      <div><label>Tipo de caso</label><select id="ime-t">${['INCAPACIDAD','ACCIDENTE','ENFERMEDAD'].map(x=>`<option ${c.tipo_caso===x?'selected':''}>${x}</option>`).join('')}</select></div>
      <div><label>Fecha del evento</label><input id="ime-e" type="date" value="${c.fecha_evento||''}"></div>
      <div><label>Ramo del certificado</label><select id="ime-r">${['ENFERMEDAD_GENERAL','RIESGO_TRABAJO','MATERNIDAD','SIN_CERTIFICADO'].map(x=>`<option value="${x}" ${c.ramo_certificado===x?'selected':''}>${x.replace('RIESGO_','RIESGO DE ').replaceAll('_',' ')}</option>`).join('')}</select></div>
      <div><label>Tipo de certificado</label><select id="ime-tc">${['INICIAL','SUBSECUENTE','ENLACE','RECAIDA','SIN_CERTIFICADO'].map(x=>`<option value="${x}" ${c.tipo_certificado===x?'selected':''}>${x.replaceAll('_',' ')}</option>`).join('')}</select></div>
      <div><label>Desde</label><input id="ime-d" type="date" value="${c.certificado_desde||''}" ${tieneSemanas?'disabled':''}></div>
      <div><label>Hasta</label><input id="ime-h" type="date" value="${c.certificado_hasta||''}" ${tieneSemanas?'disabled':''}></div>
      <div><label>Folio del certificado</label><input id="ime-f" maxlength="80" value="${esc(c.folio_certificado||'')}"></div>
      <div><label>Folio ST-7</label><input id="ime-st" maxlength="80" value="${esc(c.folio_st7||'')}"></div>
      <div style="grid-column:span 2"><label><input id="ime-prt" type="checkbox" ${c.probable_riesgo_trabajo?'checked':''}> El certificado indica probable riesgo de trabajo</label></div>
      <div style="grid-column:span 2"><label>Referencia privada del expediente</label><input id="ime-ref" maxlength="200" value="${esc(c.referencia_evidencia||'')}"></div>
      <div style="grid-column:span 2"><label>Notas operativas, sin diagnóstico</label><textarea id="ime-nota" rows="2">${esc(c.observaciones_operativas||'')}</textarea></div>
    </div></div><div class="m-foot"><button class="btn" onclick="openCtrlCasosIMSS()">Cancelar</button><button class="btn dark" onclick="unaVez(this,()=>ctrlGuardarEdicionCasoIMSS('${id}'))">Guardar cambios</button></div>`,'lg');
}
async function ctrlGuardarEdicionCasoIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c)return;
  const d=$('ime-d').value,h=$('ime-h').value;
  if((!!d)!=(!!h)){toast('Captura ambas fechas del certificado.','err');return;}
  const dias=ctrlFechasIMSS(d,h).length;
  if((d&&(!dias||dias>365))||(!d&&($('ime-r').value!=='SIN_CERTIFICADO'||$('ime-tc').value!=='SIN_CERTIFICADO'))){toast('Revisa las fechas, ramo y tipo del certificado.','err');return;}
  if(c.calificacion_rt==='SI_TRABAJO'&&!$('ime-prt').checked){toast('Un dictamen de riesgo positivo no puede perder el indicador de probable riesgo.','err');return;}
  const riesgo=$('ime-prt').checked,oficial=['SI_TRABAJO','NO_TRABAJO'].includes(c.calificacion_rt),calificacion=oficial?c.calificacion_rt:riesgo?'PENDIENTE':'NO_APLICA';
  const up={estado:ctrlEstadoCasoIMSS(c,{desde:d,riesgo,calificacion}),calificacion_rt:calificacion,tipo_caso:$('ime-t').value,fecha_evento:$('ime-e').value||null,ramo_certificado:$('ime-r').value,
    tipo_certificado:$('ime-tc').value,certificado_desde:d||null,certificado_hasta:h||null,dias_certificados:dias,
    folio_certificado:$('ime-f').value.trim()||null,folio_st7:$('ime-st').value.trim()||null,
    probable_riesgo_trabajo:riesgo,referencia_evidencia:$('ime-ref').value.trim()||null,
    observaciones_operativas:$('ime-nota').value.trim()||null,updated_at:new Date().toISOString()};
  const ventana=ctrlVentana();if(!await ctrlGuardarCambioCaso(id,up))return;
  await ctrlAuditar('CASOS_IMSS','EDITAR_CERTIFICADO',{caso_id:id,ramo:up.ramo_certificado,dias_certificados:dias},'CASO_IMSS',id);
  toast('Certificado actualizado.'+(up.estado!==c.estado?' El caso quedó como «'+CTRL_ESTADOS_CASO[up.estado]+'».':''),'ok');await ctrlTrasGuardar(ventana,openCtrlCasosIMSS);
}
/* Edición y seguimiento escriben la ventana completa: si otra persona cambió el caso después de abrirla, se avisa y no se guarda. */
async function ctrlGuardarCambioCaso(id,up){
  const op=window._CTRLOP,obra=OBRA.id;markWrite();
  const r=await ctrlCambioConVersion(CTRL_TABLAS.casosIMSS,id,up,op,{que:'el caso',filtro:q=>q.eq('obra_id',obra).is('eliminado_en',null)});if(!r.error)return true;
  toast(r.actual?.eliminado_en?'No se guardó: otra persona eliminó este caso mientras lo tenías abierto.'
    :r.ajeno&&r.actual?'Otra persona cambió este caso mientras lo tenías abierto. No se guardó tu cambio: copia lo que escribiste, ciérralo y vuelve a abrirlo para ver lo nuevo.':ctrlFaltaScript(r.error),'err');return false;
}
async function ctrlArchivarCasoIMSS(id){
  if(!esAdmin()){toast('Sólo el administrador puede eliminar un caso IMSS.','err');return;}
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c)return;
  const w=WORKERS.find(x=>x.id===c.trabajador_id);
  // Dos certificados de la misma nómina comparten un solo descuento: al retirar uno, el servidor desactiva también el del otro.
  const mios=new Set((c.control_casos_imss_semanas||[]).map(s=>s.descuento_id).filter(Boolean)),otro=(window._CTRLIMSS||[]).find(x=>x.id!==id&&(x.control_casos_imss_semanas||[]).some(s=>mios.has(s.descuento_id)));
  if(otro&&!confirm(`Esta incapacidad comparte su descuento de nómina con otra${otro.folio_certificado?` (certificado ${otro.folio_certificado})`:''}, del ${fmtD(otro.certificado_desde)} al ${fmtD(otro.certificado_hasta)}.\n\nSi la retiras, el descuento de las dos se quita. Para que la otra se vuelva a descontar tendrás que retirarla también, registrarla de nuevo y aplicarla.\n\n¿Continuar?`))return;
  if(!confirm(`Primera confirmación: ¿retirar la incapacidad de ${w?fullName(w):'este trabajador'}?\n\nSe conservará una copia auditada y se desactivarán únicamente las incidencias vinculadas. Un cierre existente debe retirarse primero.`))return;
  const clave=prompt('Segunda confirmación: escribe exactamente ELIMINAR INCAPACIDAD','');
  if(clave!=='ELIMINAR INCAPACIDAD'){if(clave!==null)toast('La confirmación no coincide.','err');return;}
  const motivo=prompt('Motivo de eliminación para la bitácora (mínimo 10 caracteres):','');
  if(motivo===null)return;
  if(motivo.trim().length<10){toast('Escribe un motivo de al menos 10 caracteres.','err');return;}
  const ventana=ctrlVentana();markWrite();const {error}=await sb.rpc('control_archivar_caso_imss_admin',{
    p_caso_id:id,p_confirmacion:clave,p_motivo:motivo.trim()
  });
  if(error){toast(ctrlNoGuardado(error,'el retiro del caso'),'err');return;}
  toast('Caso retirado de la vista; registro conservado en la bitácora.','ok');
  await loadObraData(OBRA.id);await ctrlTrasGuardar(ventana,openCtrlCasosIMSS);
}
function ctrlFechasIMSS(desde,hasta){
  const out=[];if(!desde||!hasta||hasta<desde)return out;
  const d=new Date(desde+'T12:00:00Z'),fin=new Date(hasta+'T12:00:00Z');
  while(d<=fin&&out.length<366){out.push(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()+1);}
  return out;
}
/* Días que clasifica cada número del calendario. A quien cobra por quincena en un centro que numera por semanas, el corte puede partirle
   la semana: los días posteriores al corte van con la semana siguiente, la primera de su quincena. Si se quedaran en la anterior, se
   descontarían en la quincena que no es o no se descontarían. El servidor usa la misma regla. */
function ctrlRangoIMSS(w,sem){
  const suyo=w?periodoPropioDe(w,'S'+sem):null;if(suyo)return [suyo.desde,suyo.hasta];
  const [ini,fin]=semRange(sem);if(!w||periodoPago(w)!=='QUINCENAL'||fin!==retSumarDias(ini,6))return [ini,fin];
  const [desde,hasta]=rangoRetencion(w,'S'+sem);if(ini<desde||ini>hasta)return [ini,fin];
  return [retSumarDias(ini,-7)<desde?desde:ini,fin<hasta?fin:hasta];
}
function ctrlSemanaDeIMSS(w,fecha){
  if(w&&periodoPropioDe(w,'S'+semanaNominaDe(w,fecha)))return semanaNominaDe(w,fecha);
  const sem=isoWeekDe(OBRA,new Date(fecha+'T12:00:00'));return semanaValida(sem)&&fecha>ctrlRangoIMSS(w,sem)[1]?sem+1:sem;
}
const ctrlTrabajadorIMSS=c=>WORKERS.find(x=>x.id===c.trabajador_id);
function ctrlSemanasIMSS(c){
  const w=ctrlTrabajadorIMSS(c);return [...new Set(ctrlFechasIMSS(c.certificado_desde,c.certificado_hasta)
    .map(fecha=>ctrlSemanaDeIMSS(w,fecha)))].filter(semanaValida).sort((a,b)=>a-b);
}
/* Días del certificado que no caen en ninguna semana del centro (calendario sin cargar o anteriores a la semana 1).
   Se avisan siempre: nunca se descartan en silencio. */
function ctrlDiasFueraIMSS(c){
  return ctrlFechasIMSS(c.certificado_desde,c.certificado_hasta).filter(fecha=>!semanaValida(isoWeekDe(OBRA,new Date(fecha+'T12:00:00'))));
}
function ctrlPreviewDiasIMSS(){
  const x=(window._CTRLIMSS_DIAS||[]).map(fecha=>({fecha,pagador:$('ims-dia-'+fecha)?.value||'PENDIENTE'}));
  const n=p=>x.filter(d=>d.pagador===p).length;
  const box=$('ims-resumen');if(box)box.innerHTML=`<b>${n('EMPRESA')}</b> empresa · <b>${n('IMSS')}</b> IMSS esperado · <b>${n('SIN_PAGO')}</b> sin pago · <b>${n('PENDIENTE')}</b> por clasificar`;
}
function ctrlMarcarDiasIMSS(pagador){
  (window._CTRLIMSS_DIAS||[]).forEach(fecha=>{const el=$('ims-dia-'+fecha);if(el)el.value=pagador;});
  ctrlPreviewDiasIMSS();
}
function openCtrlSemanaIMSS(id,semElegida){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c)return;
  const w=WORKERS.find(x=>x.id===c.trabajador_id),ss=[...(c.control_casos_imss_semanas||[])].sort((a,b)=>b.anio-a.anio||b.semana-a.semana);
  const semanas=ctrlSemanasIMSS(c),sem=semanas.includes(Number(semElegida))?Number(semElegida):(semanas.includes(ctrlSemanaDeIMSS(w,today()))?ctrlSemanaDeIMSS(w,today()):semanas[0]);
  const [inicio,fin]=sem?ctrlRangoIMSS(w,sem):['',''];
  const dias=ctrlFechasIMSS(inicio>c.certificado_desde?inicio:c.certificado_desde,fin<c.certificado_hasta?fin:c.certificado_hasta);
  const vigente=ss.find(s=>s.semana===sem&&s.anio===Number(inicio.slice(0,4)));
  const prev=new Map([...ss.flatMap(s=>s.detalle_dias||[]),...(vigente?.detalle_dias||[])].map(d=>[d.fecha,d.pagador]));
  window._CTRLIMSS_DIAS=dias;
  const fuera=ctrlDiasFueraIMSS(c);
  modal(ctrlNav('📅 Calendario de incapacidad','openCtrlCasosIMSS')+`<div class="m-body">
    <p><b>#${w?.no_trab??'—'} ${esc(w?fullName(w):'')}</b> · ${c.certificado_desde?`${fmtD(c.certificado_desde)}–${fmtD(c.certificado_hasta)} (${c.dias_certificados} días)`:'Certificado pendiente'}</p>
    <p class="fhint">Clasifica <b>cada día natural</b>. “IMSS esperado” no acredita un subsidio efectivamente pagado. La empresa sólo paga los días que selecciones. Ningún día se clasifica automáticamente.</p>
    ${fuera.length?`<p class="status warning" role="alert" data-ims-fuera>⚠ ${fuera.length} día(s) de este certificado (${fmtD(fuera[0])}${fuera.length>1?' a '+fmtD(fuera[fuera.length-1]):''}) no caen en ningún periodo cargado de este centro. Agrega esos periodos en Recibos PDF y XML → Calendario NOI y vuelve a abrir este calendario para clasificarlos.</p>`:''}
    ${ctrlTabla(['Semana','Empresa','IMSS esperado','Sin pago','Estado / nómina'],ss.map(s=>`<tr><td>${s.anio} · ${typeof periodoBreve==='function'?periodoBreve(s.semana):'S'+s.semana}</td><td>${s.dias_pagados_empresa}</td><td>${s.dias_imss_estimados||0}</td><td>${s.dias_sin_subsidio||0}</td><td>${ctrlEstado(s.estado)} ${s.estado==='APLICADO'?'· incidencia vinculada':`<button class="btn dark" onclick="unaVez(this,()=>ctrlAplicarSemanaIMSS('${c.id}','${s.id}'))">Aplicar a nómina</button>`}</td></tr>`),'Sin semanas distribuidas.')}
    ${semanas.length>1||ctrlSinAplicarIMSS(c).length?`<p style="margin-top:10px"><button class="btn" onclick="openCtrlTodasSemanasIMSS('${id}')">Repartir y aplicar todas las semanas de una vez</button></p>`:''}
    ${semanas.length?`<div style="margin-top:14px"><label>Semana del certificado</label><select id="ims-sem" onchange="openCtrlSemanaIMSS('${id}',this.value)">${semanas.map(n=>`<option value="${n}" ${n===sem?'selected':''}>${typeof periodoBreve==='function'?periodoBreve(n):'S'+n} · ${ctrlRangoIMSS(w,n).map(fmtD).join(' a ')}</option>`).join('')}</select></div>
      <div class="imss-calendar">${dias.map(fecha=>`<div class="imss-day"><b>${new Date(fecha+'T12:00:00Z').toLocaleDateString('es-MX',{timeZone:'UTC',weekday:'short',day:'2-digit',month:'short'})}</b><small>${fecha}</small><select id="ims-dia-${fecha}" onchange="ctrlPreviewDiasIMSS()"><option value="PENDIENTE">Por clasificar</option><option value="EMPRESA" ${prev.get(fecha)==='EMPRESA'?'selected':''}>Paga empresa</option><option value="IMSS" ${prev.get(fecha)==='IMSS'?'selected':''}>IMSS esperado</option><option value="SIN_PAGO" ${prev.get(fecha)==='SIN_PAGO'?'selected':''}>Sin pago</option></select></div>`).join('')}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn" onclick="ctrlMarcarDiasIMSS('EMPRESA')">Todos empresa</button><button class="btn" onclick="ctrlMarcarDiasIMSS('IMSS')">Todos IMSS</button><button class="btn" onclick="ctrlMarcarDiasIMSS('SIN_PAGO')">Todos sin pago</button><button class="btn" onclick="ctrlMarcarDiasIMSS('PENDIENTE')">Limpiar</button></div>
      <div id="ims-resumen" class="fhint" style="margin-top:8px"></div>
      <div style="margin-top:10px"><label>Nota de conciliación</label><input id="ims-nota" value="${esc(vigente?.nota||'')}" maxlength="500" placeholder="Razón del pago patronal o comprobante IMSS"></div>
      <p class="fhint" style="margin-top:8px">En enfermedad general, IMSS normalmente subsidia desde el cuarto día si se cumplen las semanas cotizadas; los primeros tres no se asignan a la empresa por ley. Riesgo de trabajo exige calificación del IMSS. Si ya existe cierre de esta semana, deberá retirarse y recrearse antes de cambiar importes.</p>`:'<p class="fhint">Completa primero las fechas del certificado.</p>'}
    </div><div class="m-foot"><button class="btn" onclick="openCtrlCasosIMSS()">Volver</button>${semanas.length&&window.PLATINUM_CALENDARIO?.faltasSemana?`<button class="btn" onclick="PLATINUM_CALENDARIO.faltasSemana({desde:'${dias[0]||inicio}',lunes:true,persona:'${c.trabajador_id}'})">Faltas de la semana</button>`:''}${semanas.length?`<button class="btn dark" onclick="unaVez(this,()=>ctrlGuardarSemanaIMSS('${id}'))">Guardar calendario ${typeof periodoBreve==='function'?periodoBreve(sem):'S'+sem}</button>`:''}</div>`,'lg');
  ctrlPreviewDiasIMSS();
}
/* El calendario se captura por semana, pero la nómina quincenal debe leer
   todas las fechas de su quincena. No modifica ninguna fórmula fiscal. */
function ctrlImporteIMSSPeriodo(c,sem,edicion=null){
  const w=WORKERS.find(x=>x.id===c.trabajador_id);
  if(!w)throw Error('Trabajador no encontrado.');
  const semanal=periodoPago(w)!=='QUINCENAL';
  if(semanal){
    const [desde,hasta]=ctrlRangoIMSS(w,Number(sem)),fechas=new Set(),pagadores=new Map();
    const casos=[...new Map([c,...(window._CTRLIMSS||[])].map(x=>[x.id,x])).values()].filter(x=>x.trabajador_id===w.id&&x.obra_id===c.obra_id&&!x.eliminado_en&&x.certificado_desde&&x.certificado_hasta);
    for(const caso of casos){
      for(const fecha of ctrlFechasIMSS(caso.certificado_desde>desde?caso.certificado_desde:desde,caso.certificado_hasta<hasta?caso.certificado_hasta:hasta))fechas.add(fecha);
      const dias=caso.id===c.id&&edicion?edicion:(caso.control_casos_imss_semanas||[]).find(s=>Number(s.semana)===Number(sem))?.detalle_dias;
      for(const d of dias||[]){if(!pagadores.has(d.fecha))pagadores.set(d.fecha,new Set());pagadores.get(d.fecha).add(d.pagador);}
    }
    let sin=0;
    for(const fecha of fechas){const p=pagadores.get(fecha);if(!p||p.size!==1||![...p].every(v=>['EMPRESA','IMSS','SIN_PAGO'].includes(v)))throw Error('Completa el calendario de la semana; hay fechas pendientes o pagadores contradictorios.');if(!p.has('EMPRESA'))sin++;}
    return sin?descuentoFaltasNOI(w,0,0,undefined,sin,contextoIncidenciaNomina(w,'S'+sem,{desde,hasta})).monto:0;
  }
  const [desde,hasta]=rangoRetencion(w,'S'+sem);
  const casos=(window._CTRLIMSS||[c]).filter(x=>x.trabajador_id===w.id&&x.obra_id===w.obra_id&&!x.eliminado_en&&x.certificado_desde&&x.certificado_hasta);
  const esperadas=new Set(),pagadores=new Map();
  for(const caso of casos){
    for(const fecha of ctrlFechasIMSS(caso.certificado_desde>desde?caso.certificado_desde:desde,caso.certificado_hasta<hasta?caso.certificado_hasta:hasta))esperadas.add(fecha);
    for(const s of caso.control_casos_imss_semanas||[]){
      if(caso.id===c.id&&Number(s.semana)===Number(sem)&&edicion)continue;
      for(const d of s.detalle_dias||[]){
        if(!pagadores.has(d.fecha))pagadores.set(d.fecha,new Set());pagadores.get(d.fecha).add(d.pagador);
      }
    }
  }
  for(const d of edicion||[]){if(!pagadores.has(d.fecha))pagadores.set(d.fecha,new Set());pagadores.get(d.fecha).add(d.pagador);}
  let sin=0;
  for(const fecha of esperadas){
    const p=pagadores.get(fecha);
    if(!p||p.size!==1||![...p].every(v=>['EMPRESA','IMSS','SIN_PAGO'].includes(v)))throw Error('Completa el calendario de todo el periodo; hay fechas pendientes o pagadores contradictorios.');
    if(!p.has('EMPRESA'))sin++;
  }
  if(!sin)return 0;
  if(!semanal&&sin===ctrlFechasIMSS(desde,hasta).length)return redondearCentavos(Number(w.sal_semanal)||0);
  return ctrlTopeIMSS(descuentoFaltasNOI(w,0,0,undefined,sin,contextoIncidenciaNomina(w,'S'+sem,{desde,hasta})).monto,semanal?sueldoDelPeriodo(w,'S'+sem):w.sal_semanal,sin);
}
/* En la segunda quincena, con casi todos los días sin pago, el ISR del mes puede dejar el descuento arriba del sueldo. El servidor no lo
   acepta: se dice antes de confirmar y con los dos importes; no se recorta por su cuenta. */
function ctrlTopeIMSS(monto,sueldo,sin){
  if(Number(sueldo)>0&&monto>Number(sueldo))throw Error(`Con ${sin} días sin pago el descuento calculado es de $${money(monto)}, más que su sueldo del periodo ($${money(sueldo)}). No se puede aplicar así: revisa el importe con nómina.`);
  return monto;
}
function ctrlQuincenaIMSSAplicada(c,sem){
  const w=WORKERS.find(x=>x.id===c.trabajador_id);if(!w||periodoPago(w)!=='QUINCENAL')return false;
  const [desde]=rangoRetencion(w,'S'+sem);
  return (window._CTRLIMSS||[c]).some(x=>x.trabajador_id===w.id&&x.obra_id===w.obra_id&&!x.eliminado_en&&
    (x.control_casos_imss_semanas||[]).some(s=>s.estado==='APLICADO'&&rangoRetencion(w,'S'+s.semana)[0]===desde));
}
async function ctrlGuardarSemanaIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c||!c.certificado_desde){toast('Primero registra las fechas del certificado.','err');return;}
  const sem=Number($('ims-sem').value),dias=window._CTRLIMSS_DIAS||[];
  const detalle=dias.map(fecha=>({fecha,pagador:$('ims-dia-'+fecha)?.value||'PENDIENTE'}));
  if(!Number.isInteger(sem)||!dias.length||detalle.some(x=>x.pagador==='PENDIENTE')){
    toast('Clasifica todos los días de la semana antes de guardar.','err');return;
  }
  const sin=detalle.filter(x=>x.pagador!=='EMPRESA').length;
  const s=(c.control_casos_imss_semanas||[]).find(x=>x.semana===sem);
  const w=WORKERS.find(x=>x.id===c.trabajador_id);
  let monto=null;
  try{if(w&&(s?.estado==='APLICADO'||ctrlQuincenaIMSSAplicada(c,sem)))monto=ctrlImporteIMSSPeriodo(c,sem,detalle);}
  catch(e){toast(e.message,'err');return;}
  if(s?.estado==='APLICADO'&&(!Number.isFinite(monto)||monto<0)){
    toast('No se pudo recalcular la incidencia aplicada.','err');return;
  }
  const ventana=ctrlVentana();markWrite();const {error}=await sb.rpc('control_guardar_semana_imss_detalle',{
    p_caso_id:id,p_semana:sem,p_detalle:detalle,p_nota:$('ims-nota').value.trim()||null,p_monto:monto
  });
  if(error){toast(ctrlNoGuardado(error,'el calendario'),'err');return;}
  toast('Calendario guardado'+(s?.estado==='APLICADO'?' y descuento recalculado.':'. Revisa y aplica la incidencia a nómina.'),'ok');
  await loadObraData(OBRA.id,{trasGuardar:['descuentos']});if(await ctrlTrasGuardar(ventana,openCtrlCasosIMSS))openCtrlSemanaIMSS(id,sem);
}
/* Qué se descontará por una semana ya clasificada, o por qué todavía no se puede. Sólo consulta: no guarda nada. */
async function ctrlPreviaSemanaIMSS(c,s){
  const w=WORKERS.find(x=>x.id===c.trabajador_id);
  if(!w||w.estatus!=='ACTIVO')return {motivo:'Para aplicar automáticamente, el trabajador debe estar activo en el motor. Revisa este caso con nómina.'};
  if(!Array.isArray(s.detalle_dias)||s.detalle_dias.length!==s.dias_pagados_empresa+s.dias_sin_salario_patronal)return {motivo:'Primero clasifica todos los días del certificado en el calendario.'};
  const {data:cierres,error:eCierre}=await sb.from(CTRL_TABLAS.cierres).select('id,estado').eq('obra_id',OBRA.id).eq('semana',s.semana).in('estado',['AUTORIZADO','TIMBRADO','PAGADO']).limit(1);
  if(eCierre)return {motivo:ctrlFaltaScript(eCierre)};
  if(cierres?.length)return {motivo:(typeof periodoBreve==='function'?periodoBreve(s.semana):'S'+s.semana)+' tiene una versión autorizada. Solicita reapertura al administrador antes de aplicar esta incapacidad. No elimines comprobantes.'};
  const obraActual=OBRA.id;
  const {data:previa,error:ePrevia}=await sb.rpc('control_previsualizar_incapacidad_periodo',{p_semana_id:s.id});
  if(OBRA?.id!==obraActual)return {cambio:true};
  if(ePrevia)return {motivo:ctrlFaltaScript(ePrevia)};
  if(!previa||previa.obra_id!==obraActual||previa.trabajador_id!==w.id||!previa.firma||!Array.isArray(previa.certificados))return {motivo:'No se pudo confirmar el calendario del periodo.'};
  if(previa.incidencias_ajenas?.length){
    const faltas=(DESC||[]).filter(d=>d.trabajador_id===w.id&&d.activo&&!d.recurrente&&d.ajustes_semana?._grupo_calendario&&d.ajustes_semana._periodo_nomina?.desde===previa.desde&&d.ajustes_semana._periodo_nomina?.hasta===previa.hasta).reduce((n,d)=>n+(Number(d.ajustes_semana._calculo_incidencia?.faltas)||0),0);
    return {motivo:faltas?`Ya tiene ${faltas} falta(s) guardada(s) en la nómina del ${fmtD(previa.desde)} al ${fmtD(previa.hasta)}, y la incapacidad va primero. Anula esas faltas en el calendario de su ficha, aplica la incapacidad y vuelve a poner en «Faltas de la semana» las que no cubra el certificado.`:'Hay faltas o incidencias activas ajenas al calendario IMSS. Revisa esas incidencias; las de incapacidad se consolidarán sin duplicarse.'};
  }
  let monto;
  try{const actual={...w,...previa.trabajador};monto=Number(previa.sin_salario)===0?0:previa.quincenal&&previa.total_sin_salario?Number(previa.sueldo):ctrlTopeIMSS(descuentoFaltasNOI(actual,0,0,undefined,Number(previa.sin_salario),contextoIncidenciaNomina(actual,'S'+s.semana,{desde:previa.desde,hasta:previa.hasta})).monto,previa.sueldo,previa.sin_salario);}catch(e){return {motivo:e.message};}
  if(!Number.isFinite(monto)||monto<0||Number(previa.sin_salario)>0&&monto<=0)return {motivo:'No fue posible calcular un importe válido.'};
  return {previa,monto,w};
}
/* ¿El descuento de la incapacidad ya está en la nómina que se acaba de volver a leer, con el importe que se confirmó? */
function ctrlQuedoIMSS(w,previa,monto){
  const suyos=(DESC||[]).filter(d=>d.trabajador_id===w.id&&d.activo&&!d.recurrente&&d.ajustes_semana?._imss_certificados&&d.ajustes_semana._periodo_nomina?.desde===previa.desde&&d.ajustes_semana._periodo_nomina?.hasta===previa.hasta);
  return Math.round(suyos.reduce((a,d)=>a+Number(d.monto),0)*100)===Math.round(monto*100);
}
async function ctrlAplicarSemanaIMSS(casoId,semanaId){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===casoId),s=(c?.control_casos_imss_semanas||[]).find(x=>x.id===semanaId);
  if(!c||!s||s.estado==='APLICADO')return;
  const obraActual=OBRA.id,ventana=ctrlVentana(),{previa,monto,w,motivo,cambio}=await ctrlPreviaSemanaIMSS(c,s);
  if(cambio)return;
  if(motivo){toast(motivo,'err');return;}
  if(!confirm(`¿Aplicar el periodo ${fmtD(previa.desde)} al ${fmtD(previa.hasta)} de ${fullName(w)}?\n${previa.certificados.length} certificado(s)/calendario(s), ${previa.sin_salario} día(s) sin salario patronal en total.\nSe guardará una sola incidencia IMSS por $${money(monto)}, conservando cada certificado. Las incidencias IMSS anteriores de este periodo se consolidarán; no se sumarán dos veces. Verifica después contra NOI.`))return;
  if(OBRA?.id!==obraActual)return;
  markWrite();const {error}=await sb.rpc('control_aplicar_incapacidad_periodo_confirmado',{p_semana_id:s.id,p_monto:monto,p_firma:previa.firma});
  if(error){toast(ctrlNoGuardado(error,'la aplicación a nómina'),'err');return;}
  await loadObraData(OBRA.id,{trasGuardar:['descuentos']});if(OBRA?.id!==obraActual)return;
  // La nómina se vuelve a leer: se confirma lo que de verdad quedó, no sólo que el servidor respondió.
  const bien=ctrlQuedoIMSS(w,previa,monto);
  toast(`Incapacidad aplicada y vinculada al caso: ${previa.sin_salario} día(s), $${money(monto)} en la nómina del ${fmtD(previa.desde)} al ${fmtD(previa.hasta)}. `+(bien?'Comprobada en la nómina.':'Falta comprobarla: actualiza la página y revisa Movimientos de la semana.'),bien?'ok':'err');if(await ctrlTrasGuardar(ventana,openCtrlCasosIMSS))openCtrlSemanaIMSS(casoId);
}
/* ---------- El certificado completo de una vez: repartir los días y aplicar todas las semanas abiertas ----------
   Usa el mismo calendario y el mismo cálculo de cada semana; las semanas aplicadas o con nómina autorizada no se tocan. */
function ctrlSemanaGuardadaIMSS(c,sem){return (c.control_casos_imss_semanas||[]).find(s=>Number(s.semana)===Number(sem)&&Number(s.anio)===Number(ctrlRangoIMSS(ctrlTrabajadorIMSS(c),sem)[0].slice(0,4)));}
function ctrlSinAplicarIMSS(c){return (c.control_casos_imss_semanas||[]).filter(s=>s.estado!=='APLICADO');}
function ctrlRepartoIMSS(c,empresa,imss){
  const fechas=ctrlFechasIMSS(c.certificado_desde,c.certificado_hasta);
  if(![empresa,imss].every(n=>Number.isInteger(n)&&n>=0)||empresa+imss>fechas.length)throw Error(`Los días deben ser enteros y sumar como máximo ${fechas.length}.`);
  const porSemana=new Map(),w=ctrlTrabajadorIMSS(c);
  fechas.forEach((fecha,i)=>{const sem=ctrlSemanaDeIMSS(w,fecha);if(!semanaValida(sem))return;
    if(!porSemana.has(sem))porSemana.set(sem,[]);porSemana.get(sem).push({fecha,pagador:i<empresa?'EMPRESA':i<empresa+imss?'IMSS':'SIN_PAGO'});});
  return porSemana;
}
async function openCtrlTodasSemanasIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c)return;
  if(!c.certificado_desde){toast('Primero registra las fechas del certificado.','err');return;}
  const w=WORKERS.find(x=>x.id===c.trabajador_id),semanas=ctrlSemanasIMSS(c),total=ctrlFechasIMSS(c.certificado_desde,c.certificado_hasta).length,fuera=ctrlDiasFueraIMSS(c);
  const guardados=(c.control_casos_imss_semanas||[]).flatMap(s=>s.detalle_dias||[]),n=p=>guardados.filter(d=>d.pagador===p).length;
  const libres=semanas.filter(sem=>ctrlSemanaGuardadaIMSS(c,sem)?.estado!=='APLICADO'),faltan=libres.filter(sem=>!ctrlSemanaGuardadaIMSS(c,sem)?.detalle_dias?.length);
  modal(ctrlNav('📅 Certificado completo','openCtrlCasosIMSS')+`<div class="m-body">
    <p><b>#${w?.no_trab??'—'} ${esc(w?fullName(w):'')}</b> · ${fmtD(c.certificado_desde)} a ${fmtD(c.certificado_hasta)} · ${total} día(s) en ${semanas.length} semana(s)</p>
    ${fuera.length?`<p class="status warning" role="alert">⚠ ${fuera.length} día(s) de este certificado no caen en ningún periodo cargado de este centro. Agrégalos en Recibos PDF y XML → Calendario NOI.</p>`:''}
    <div class="sect">1. Quién paga los días</div>
    <p class="fhint">Los primeros días van a la empresa, los siguientes al IMSS y el resto queda sin pago. ${libres.length<semanas.length?'Las semanas ya aplicadas no cambian.':''}</p>
    ${libres.length?`<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin-top:8px">
      <div><label for="ict-emp">Paga la empresa</label><input id="ict-emp" type="number" min="0" max="${total}" step="1" value="${n('EMPRESA')}" oninput="ctrlVerRepartoIMSS('${id}')" style="max-width:120px"></div>
      <div><label for="ict-imss">IMSS esperado</label><input id="ict-imss" type="number" min="0" max="${total}" step="1" value="${n('IMSS')}" oninput="ctrlVerRepartoIMSS('${id}')" style="max-width:120px"></div>
      <button class="btn dark" id="ict-guardar" onclick="unaVez(this,()=>ctrlGuardarRepartoIMSS('${id}'))">Guardar en ${libres.length} semana(s)</button></div>
      <p id="ict-resumen" class="fhint" role="status" style="margin-top:8px"></p>`:'<p class="fhint">Todas las semanas de este certificado ya están aplicadas.</p>'}
    <div class="sect">2. Aplicar a nómina</div>
    ${faltan.length?`<p class="fhint">Falta clasificar ${faltan.map(s=>(typeof periodoBreve==='function'?periodoBreve(s):'S'+s)).join(', ')}: guarda primero el reparto o entra al calendario de esa semana.</p>`:''}
    <div id="ict-previa"><div class="empty"><span class="spin"></span> Calculando cada semana…</div></div></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlSemanaIMSS('${id}')">Cambiar días sueltos</button><button class="btn dark" id="ict-aplicar" disabled onclick="unaVez(this,()=>ctrlAplicarTodasIMSS('${id}'))">Aplicar a nómina</button></div>`,'lg');
  ctrlVerRepartoIMSS(id);
  const cuerpo=$('ict-previa'),filas=[];
  for(const sem of semanas){
    const s=ctrlSemanaGuardadaIMSS(c,sem);if(!s)continue;
    const r=s.estado==='APLICADO'?{aplicada:true}:await ctrlPreviaSemanaIMSS(c,s);
    if(r.cambio||$('ict-previa')!==cuerpo||!cuerpo)return;
    filas.push({sem,s,...r});
  }
  window._CTRLIMSS_TODAS={id,filas};
  cuerpo.innerHTML=ctrlTabla(['','Semana','Empresa / IMSS / sin pago','Descuento','Situación'],filas.map((f,i)=>`<tr><td>${f.previa?`<input type="checkbox" data-ict="${i}" checked onchange="ctrlTotalTodasIMSS()" aria-label="Aplicar ${typeof periodoBreve==='function'?periodoBreve(f.sem):'S'+f.sem}" style="width:auto">`:''}</td><td>${typeof periodoBreve==='function'?periodoBreve(f.sem):'S'+f.sem}<br><small>${ctrlRangoIMSS(w,f.sem).map(fmtD).join(' a ')}</small></td><td>${f.s.dias_pagados_empresa} / ${f.s.dias_imss_estimados||0} / ${f.s.dias_sin_subsidio||0}</td><td>${f.previa?'$'+money(f.monto)+(f.previa.quincenal?'<br><small>de toda la quincena</small>':''):'—'}</td><td>${f.aplicada?'Ya aplicada':f.previa?(semRange(f.sem)[0]>today()?'Lista · semana futura':'Lista para aplicar'):`<span style="color:var(--red)">${esc(f.motivo)}</span>`}</td></tr>`),'Ninguna semana está clasificada todavía.')+'<p id="ict-total" class="fhint" role="status" style="margin-top:8px"></p>';
  ctrlTotalTodasIMSS();
}
function ctrlVerRepartoIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id),box=$('ict-resumen');if(!c||!box)return;
  try{
    const empresa=Number($('ict-emp').value),imss=Number($('ict-imss').value),reparto=ctrlRepartoIMSS(c,empresa,imss),total=ctrlFechasIMSS(c.certificado_desde,c.certificado_hasta).length;
    box.innerHTML=`<b>${empresa}</b> empresa · <b>${imss}</b> IMSS esperado · <b>${total-empresa-imss}</b> sin pago.<br>`+[...reparto].map(([sem,dias])=>{const n=p=>dias.filter(d=>d.pagador===p).length;return `${typeof periodoBreve==='function'?periodoBreve(sem):'S'+sem}: ${ctrlSemanaGuardadaIMSS(c,sem)?.estado==='APLICADO'?'ya aplicada, no cambia':`${n('EMPRESA')} empresa, ${n('IMSS')} IMSS, ${n('SIN_PAGO')} sin pago`}`;}).join(' · ');
    $('ict-guardar').disabled=false;
  }catch(e){box.textContent=e.message;$('ict-guardar').disabled=true;}
}
async function ctrlGuardarRepartoIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id),ventana=ctrlVentana();if(!c)return;
  let reparto;const empresa=Number($('ict-emp').value),imss=Number($('ict-imss').value);
  try{reparto=ctrlRepartoIMSS(c,empresa,imss);}catch(e){toast(e.message,'err');return;}
  const total=ctrlFechasIMSS(c.certificado_desde,c.certificado_hasta).length,semanas=[...reparto].filter(([sem])=>ctrlSemanaGuardadaIMSS(c,sem)?.estado!=='APLICADO');
  if(c.ramo_certificado==='ENFERMEDAD_GENERAL'&&imss>Math.max(0,total-3)&&!confirm('En enfermedad general el subsidio IMSS ordinariamente inicia el cuarto día de la incapacidad, sujeto a requisitos. ¿Tienes un soporte específico para clasificar más días como IMSS esperado?'))return;
  if(!confirm(`¿Guardar este reparto en ${semanas.map(([s])=>(typeof periodoBreve==='function'?periodoBreve(s):'S'+s)).join(', ')}?\n\n${empresa} día(s) paga la empresa, ${imss} IMSS esperado y ${total-empresa-imss} sin pago. Reemplaza lo clasificado en esas semanas; todavía no descuenta nada en nómina.`))return;
  markWrite();const listas=[];let fallo='';
  for(const [sem,detalle] of semanas){
    const previo=ctrlSemanaGuardadaIMSS(c,sem);
    if(previo&&JSON.stringify((previo.detalle_dias||[]).map(d=>[d.fecha,d.pagador]))===JSON.stringify(detalle.map(d=>[d.fecha,d.pagador]))){listas.push(sem);continue;}
    let monto=null;
    try{
      if(ctrlQuincenaIMSSAplicada(c,sem))monto=ctrlImporteIMSSPeriodo(c,sem,detalle);
      const {error}=await sb.rpc('control_guardar_semana_imss_detalle',{p_caso_id:id,p_semana:sem,p_detalle:detalle,p_nota:previo?.nota||'Reparto del certificado completo.',p_monto:monto});
      if(error)throw Error(ctrlNoGuardado(error,'esa semana'));listas.push(sem);
    }catch(e){fallo=`${typeof periodoBreve==='function'?periodoBreve(sem):'S'+sem}: ${e.message||e}`;break;}
  }
  toast(fallo?`Se guardaron ${listas.map(s=>(typeof periodoBreve==='function'?periodoBreve(s):'S'+s)).join(', ')||'0 semanas'} y se detuvo en ${fallo}`:'Reparto guardado. Revisa los importes y aplícalos a nómina.',fallo?'err':'ok');
  await loadObraData(OBRA.id);if(await ctrlTrasGuardar(ventana,openCtrlCasosIMSS))await openCtrlTodasSemanasIMSS(id);
}
const ctrlElegidasIMSS=()=>[...document.querySelectorAll('[data-ict]')].filter(x=>x.checked).map(x=>window._CTRLIMSS_TODAS.filas[Number(x.dataset.ict)]);
/* En nómina quincenal dos semanas comparten un solo descuento: se suma una vez por periodo. */
const ctrlSumaPeriodosIMSS=filas=>[...new Map(filas.map(f=>[f.previa.desde+'|'+f.previa.hasta,Number(f.monto)])).values()].reduce((a,b)=>a+b,0);
function ctrlTotalTodasIMSS(){
  const e=ctrlElegidasIMSS(),b=$('ict-aplicar');if(!b)return;
  b.disabled=!e.length;b.textContent=e.length?`Aplicar ${e.length} semana(s)`:'Aplicar a nómina';
  if($('ict-total'))$('ict-total').innerHTML=e.length?`Descuento total: <b>$${money(ctrlSumaPeriodosIMSS(e))}</b> en ${e.length} semana(s).`:'';
}
/* Aplica una semana cuyo importe ya se revisó y confirmó. Se vuelve a consultar: si algo cambió desde la vista previa, no se aplica
   un importe que nadie revisó. La usan «Repartir y aplicar todo» y «Faltas de la semana». */
async function ctrlAplicarRevisadaIMSS(c,s,monto,obra){
  const r=await ctrlPreviaSemanaIMSS(c,s);if(r.cambio||OBRA?.id!==obra)return {cambio:true};
  if(r.motivo)return {motivo:r.motivo};
  if(Math.abs(r.monto-monto)>0.004)return {motivo:`el importe cambió de $${money(monto)} a $${money(r.monto)}. Revísalo y confirma de nuevo.`};
  markWrite();const {error}=await sb.rpc('control_aplicar_incapacidad_periodo_confirmado',{p_semana_id:s.id,p_monto:r.monto,p_firma:r.previa.firma}).then(x=>x,e=>({error:e}));
  return error?{motivo:ctrlNoGuardado(error,'la aplicación de esa semana')}:{previa:r.previa,monto:r.monto};
}
async function ctrlAplicarTodasIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id),elegidas=ctrlElegidasIMSS(),ventana=ctrlVentana(),obra=OBRA.id;
  if(!c||!elegidas.length)return;
  if(!confirm(`¿Aplicar a nómina ${elegidas.length} semana(s) de ${fullName(elegidas[0].w)}?\n\n${elegidas.map(f=>`${typeof periodoBreve==='function'?periodoBreve(f.sem):'S'+f.sem} (${fmtD(f.previa.desde)} a ${fmtD(f.previa.hasta)}): ${f.previa.sin_salario} día(s) sin salario · $${money(f.monto)}`).join('\n')}\n\nTotal: $${money(ctrlSumaPeriodosIMSS(elegidas))}. Se guarda una sola incidencia IMSS por periodo y se conservan los certificados. Verifica después contra NOI.`))return;
  const hechas=[];let fallo='';
  for(const f of elegidas){
    const r=await ctrlAplicarRevisadaIMSS(c,f.s,f.monto,obra);if(r.cambio)return;
    if(r.motivo){fallo=`${typeof periodoBreve==='function'?periodoBreve(f.sem):'S'+f.sem}: ${r.motivo}`;break;}
    hechas.push(f);
  }
  const breve=f=>typeof periodoBreve==='function'?periodoBreve(f.sem):'S'+f.sem;
  await loadObraData(OBRA.id);if(OBRA?.id!==obra)return;
  const duda=hechas.filter(f=>!ctrlQuedoIMSS(f.w,f.previa,f.monto));
  toast((hechas.length?`Aplicadas: ${hechas.map(breve).join(', ')}. `:'')+(duda.length?`Falta comprobar en la nómina: ${duda.map(breve).join(', ')}; actualiza la página y revisa Movimientos de la semana. `:hechas.length?'Comprobadas en la nómina. ':'')+(fallo?'Se detuvo en '+fallo:'Las semanas quedaron vinculadas al caso.'),fallo||duda.length?'err':'ok');
  if(!await ctrlTrasGuardar(ventana,openCtrlCasosIMSS))return;if(ctrlSinAplicarIMSS((window._CTRLIMSS||[]).find(x=>x.id===id)||{}).length||fallo)await openCtrlTodasSemanasIMSS(id);
}
function openCtrlActualizarCasoIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c)return;
  window._CTRLOP={version:c.updated_at,enviados:[]};
  modal(ctrlNav('Seguimiento del caso IMSS','openCtrlCasosIMSS')+`<div class="m-body"><p class="fhint">La calificación positiva o negativa sólo se registra al contar con dictamen del IMSS. No cambies el ramo original del certificado.</p>
    <div class="grid" style="grid-template-columns:1fr 1fr"><div><label>Calificación oficial</label><select id="imu-cal"><option value="PENDIENTE">Pendiente</option><option value="SI_TRABAJO">Sí es de trabajo</option><option value="NO_TRABAJO">No es de trabajo</option><option value="NO_APLICA">No aplica</option></select></div>
    <div><label>Estado</label><select id="imu-est">${Object.entries(CTRL_ESTADOS_CASO).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></div>
    <div><label>Folio ST-7</label><input id="imu-st7" value="${esc(c.folio_st7||'')}"></div><div><label>Folio ST-9</label><input id="imu-st9" value="${esc(c.folio_st9||'')}"></div>
    <div><label>Folio ST-2 / alta médica</label><input id="imu-st2" value="${esc(c.folio_st2||'')}"></div><div><label>Folio certificado</label><input id="imu-f" value="${esc(c.folio_certificado||'')}"></div>
    <div style="grid-column:span 2"><label>Referencia del dictamen / evidencia privada</label><input id="imu-ref" value="${esc(c.referencia_evidencia||'')}"></div>
    <div style="grid-column:span 2"><label>Notas operativas (sin diagnóstico)</label><textarea id="imu-nota" rows="2">${esc(c.observaciones_operativas||'')}</textarea></div></div></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlCasosIMSS()">Cancelar</button><button class="btn dark" onclick="unaVez(this,()=>ctrlGuardarSeguimientoIMSS('${id}'))">Guardar seguimiento</button></div>`,'lg');
  $('imu-cal').value=c.calificacion_rt;$('imu-est').value=c.estado;
}
async function ctrlGuardarSeguimientoIMSS(id){
  const c=(window._CTRLIMSS||[]).find(x=>x.id===id);if(!c)return;
  const cal=$('imu-cal').value,st7=$('imu-st7').value.trim(),st9=$('imu-st9').value.trim(),ref=$('imu-ref').value.trim();
  if(['SI_TRABAJO','NO_TRABAJO'].includes(cal)&&(!c.probable_riesgo_trabajo||!(st7||st9)||!ref)){toast('Para registrar una calificación oficial, requiere probable RT, folio ST-7/ST-9 y referencia del dictamen.','err');return;}
  const up={calificacion_rt:cal,estado:$('imu-est').value,folio_st7:st7||null,folio_st9:st9||null,
    folio_st2:$('imu-st2').value.trim()||null,folio_certificado:$('imu-f').value.trim()||null,
    referencia_evidencia:ref||null,observaciones_operativas:$('imu-nota').value.trim()||null,updated_at:new Date().toISOString()};
  const ventana=ctrlVentana();if(!await ctrlGuardarCambioCaso(id,up))return;
  await ctrlAuditar('CASOS_IMSS','SEGUIMIENTO',{calificacion:cal,estado:up.estado,con_dictamen:!!ref},'CASO_IMSS',id);
  // La calificación oficial se escribe una sola vez: si el caso viene de un incidente abierto, también queda en él.
  let aviso='';
  const inc=(window._CTRLINC||[]).find(x=>x.id===c.incidente_id);
  if(inc&&['SI_TRABAJO','NO_TRABAJO'].includes(cal)&&inc.calificacion!==cal&&!['CERRADO','CANCELADO'].includes(inc.estado)){
    // Sólo si el incidente sigue como se vio: lo que otra persona calificó o cerró mientras tanto no se pisa.
    const {data:copiado,error:eInc}=await sb.from(CTRL_TABLAS.inc).update({calificacion:cal,seguimiento:'Calificación del IMSS registrada en el caso vinculado.'}).eq('id',inc.id).eq('obra_id',OBRA.id).eq('updated_at',inc.updated_at).select('id').then(x=>x,e=>({error:e}));
    aviso=eInc?' No se pudo copiar la calificación al incidente: '+ctrlNoGuardado(eInc,'la copia'):copiado?.length?' También quedó en el incidente vinculado.':' No se pudo copiar la calificación al incidente: otra persona lo cambió. Revísalo en la lista.';
  }
  toast('Seguimiento IMSS actualizado.'+aviso,/No se pudo/.test(aviso)?'err':'ok');await ctrlTrasGuardar(ventana,openCtrlCasosIMSS);
}
/* ---------- ALTAS Y BAJAS SIN SERVICIO EFECTIVO ---------- */
async function openCtrlAltasCortas(semElegida){
  const {data,error}=await ctrlLeer(CTRL_TABLAS.altasCortas);if(error){toast(ctrlFaltaScript(error),'err');return;}
  const a=(data||[]).sort((x,y)=>bajaCortaOrden(y)-bajaCortaOrden(x));window._CTRLALT=a;
  const semanaActual=semObra(),anioActual=Number(semRange(semanaActual)[0].slice(0,4));
  const semanas=[...new Set(a.map(x=>`${x.anio}|${x.semana}`))].sort((x,y)=>{
    const [ax,as]=x.split('|').map(Number),[yx,ys]=y.split('|').map(Number);
    return yx-ax||ys-as;
  });
  const actual=`${anioActual}|${semanaActual}`;
  const elegida=semElegida||window._CTRLALTSEM;
  const clave=semanas.includes(elegida)?elegida:(semanas.includes(actual)?actual:semanas[0]||actual);
  window._CTRLALTSEM=clave;
  const [anio,semana]=clave.split('|').map(Number);
  const visibles=a.filter(x=>Number(x.anio)===anio&&Number(x.semana)===semana);
  const pendientes=visibles.filter(x=>x.estado_servicio==='PENDIENTE'||x.estado_servicio==='REVISAR').length;
  modal(ctrlNav('↔️ Altas y bajas sin servicio')+`<div class="m-body" data-lista="openCtrlAltasCortas">
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end"><div><label>Semana de la obra</label><select id="ab-filtro-semana" onchange="openCtrlAltasCortas(this.value)">${(semanas.length?semanas:[actual]).map(s=>{const [y,n]=s.split('|');return `<option value="${s}" ${s===clave?'selected':''}>${typeof periodoBreve==='function'?periodoBreve(n):'S'+n} · ${y} (${a.filter(x=>Number(x.anio)===Number(y)&&Number(x.semana)===Number(n)).length})</option>`;}).join('')}</select></div>${puedeEditarTrabajador()?'<button class="btn dark" onclick="openCtrlNuevaAltaCorta()">＋ Registrar caso</button>':''}<button class="btn" onclick="ctrlExportAltasCortas()">⬇ Excel de ${typeof periodoBreve==='function'?periodoBreve(semana):'S'+semana}</button></div>
    <p class="fhint" style="margin-top:9px"><b>${typeof periodoBreve==='function'?periodoBreve(semana):'S'+semana}/${anio}:</b> ${visibles.length} caso(s), ${pendientes} por verificar. Las altas y bajas de la misma semana se registran automáticamente como <b>PENDIENTE</b>; no significan ausencia de trabajo por sí mismas. Contrasta horas, IDSE y NOI antes de confirmar.</p>
    ${ctrlTabla(['Trabajador / servicio','Base alta / baja','IDSE alta / baja','NOI: modelo y neto'],visibles.map(x=>{
      const w=WORKERS.find(t=>t.id===x.trabajador_id);
      return `<tr><td>#${w?.no_trab??'—'} ${esc(w?fullName(w):'Trabajador no visible')}<br>${ctrlEstado(x.estado_servicio)} <button class="btn" style="padding:3px 7px;margin-top:4px" onclick="openCtrlEditarAltaCorta('${x.id}')">${puedeEditarTrabajador()?'Revisar caso':'Ver caso'}</button></td>
      <td>${fmtD(x.fecha_alta_base)} / ${fmtD(x.fecha_baja_base)}</td><td>${x.fecha_alta_idse?fmtD(x.fecha_alta_idse):'Acuse pendiente'} / ${x.fecha_baja_idse?fmtD(x.fecha_baja_idse):'Acuse pendiente'}</td>
      <td>${x.fecha_alta_modelo_noi?fmtD(x.fecha_alta_modelo_noi)+' / '+fmtD(x.fecha_baja_modelo_noi):'Pendiente'}<br>${x.neto_noi==null?'NOI pendiente':'$'+money(x.neto_noi)+' · '+(x.dias_pagados_noi??'—')+' días'}</td>
      </tr>`;
    }),`Sin casos detectados en ${typeof periodoBreve==='function'?periodoBreve(semana):'S'+semana}/${anio}.`,'altas-cortas-tabla')}</div>`,'lg');
}
function bajaCortaOrden(x){return x.anio*100+x.semana;}
function openCtrlNuevaAltaCorta(){
  const yaRegistrados=new Set((window._CTRLALT||[]).map(x=>x.trabajador_id));
  const candidatos=WORKERS.filter(w=>w.fecha_alta&&w.fecha_baja&&w.fecha_baja>=w.fecha_alta&&!yaRegistrados.has(w.id));
  if(!candidatos.length){toast('Todas las altas y bajas detectadas ya tienen un caso. Usa «Revisar» en la semana correspondiente.','ok');return;}
  window._CTRLOP=nuevaOperacion();
  modal(ctrlNav('＋ Alta y baja corta','openCtrlAltasCortas')+`<div class="m-body">
    <div><label>Trabajador con alta y baja registradas</label><select id="ab-w">${candidatos.map(w=>`<option value="${w.id}">#${w.no_trab??'—'} · ${esc(fullName(w))} · ${fmtD(w.fecha_alta)} / ${fmtD(w.fecha_baja)}</option>`).join('')}</select></div>
    <div class="grid" style="grid-template-columns:repeat(2,1fr);margin-top:9px">
      <div><label>Semana de la obra</label><input id="ab-sem" type="number" min="1" value="${semObra()}"></div>
      <div><label>Situación real</label><select id="ab-est"><option>PENDIENTE</option><option value="SIN_SERVICIO_CONFIRMADO">SIN SERVICIO CONFIRMADO</option><option value="CON_SERVICIO">CON SERVICIO</option><option>REVISAR</option></select></div>
      <div><label>Fecha efectiva de alta IDSE (según acuse)</label><input id="ab-ai" type="date"></div>
      <div><label>Fecha efectiva de baja IDSE (según acuse)</label><input id="ab-bi" type="date"></div>
      <div><label>Alta usada en NOI (modelo)</label><input id="ab-an" type="date"></div>
      <div><label>Baja usada en NOI (modelo)</label><input id="ab-bn" type="date"></div>
      <div><label>Faltas usadas en NOI</label><input id="ab-f" type="number" step="0.0001" min="0"></div>
      <div><label>Neto NOI ($)</label><input id="ab-n" type="number" step="0.01" min="0"></div>
      <div><label>Días pagados según NOI</label><input id="ab-dias" type="number" step="0.0001" min="0" max="13"><small>Captura 0 si NOI indica cero días. Vacío significa pendiente, no cero.</small></div>
      <div style="grid-column:span 2"><label>Observaciones / referencia de acuses</label><textarea id="ab-nota" rows="2"></textarea></div>
    </div><p class="fhint">No inventes fechas IDSE ni captures una falta ficticia como ausencia real. El modelo NOI se registra únicamente como conciliación.</p></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlAltasCortas()">Cancelar</button><button class="btn dark" onclick="unaVez(this,ctrlGuardarAltaCorta)">Guardar</button></div>`,'lg');
}
function ctrlDatosCasoNOI(netoTexto,diasTexto,estado,maximo=7){
  const neto=String(netoTexto??'').trim()===''?null:Number(netoTexto),dias=String(diasTexto??'').trim()===''?null:Number(diasTexto);
  if(neto!==null&&(!Number.isFinite(neto)||neto<0))throw Error('Captura un neto NOI válido, sin importes negativos.');
  if(dias!==null&&(!Number.isFinite(dias)||dias<0||dias>maximo))throw Error(`Los días pagados NOI deben estar entre 0 y ${maximo}.`);
  if(estado==='SIN_SERVICIO_CONFIRMADO'&&neto===0&&dias!==0)throw Error('Faltan los días pagados NOI: captura 0 sólo si el reporte indica cero días. Si pagó días, revisa la clasificación antes de conciliar.');
  return {neto,dias};
}
/* Días de la nómina de esa semana: siete, o los que tenga en Parámetros de nómina. */
function ctrlDiasNomina(sem,w){return calendarioConParametros(w||{obra_id:OBRA.id,periodo_pago:'SEMANAL'},'S'+sem)?.dias||7;}
async function ctrlGuardarAltaCorta(){
  const w=WORKERS.find(x=>x.id===$('ab-w').value),sem=Number($('ab-sem').value);if(!w||!semanaValida(sem)){toast('Selecciona trabajador y semana válidos.','err');return;}
  const [ini,fin]=semRange(sem);
  const [pi,pf]=rangoRetencion(w,'S'+sem);
  if(w.fecha_alta>pf||w.fecha_baja<pi){toast('El alta y la baja registradas no coinciden con esa semana.','err');return;}
  const estado=$('ab-est').value,nota=$('ab-nota').value.trim();
  let noi;try{noi=ctrlDatosCasoNOI($('ab-n').value,$('ab-dias').value,estado,ctrlDiasNomina(sem,w));}catch(e){toast(e.message,'err');return;}
  if(estado==='SIN_SERVICIO_CONFIRMADO'&&!confirm('Confirma con evidencia operativa que no hubo ninguna hora de trabajo efectivo. Esta marca no elimina obligaciones legales ni fechas IMSS.'))return;
  const f={obra_id:OBRA.id,trabajador_id:w.id,anio:Number(ini.slice(0,4)),semana:sem,estado_servicio:estado,
    fecha_alta_base:w.fecha_alta,fecha_baja_base:w.fecha_baja,
    fecha_alta_idse:$('ab-ai').value||null,fecha_baja_idse:$('ab-bi').value||null,
    fecha_alta_modelo_noi:$('ab-an').value||null,fecha_baja_modelo_noi:$('ab-bn').value||null,
    faltas_modelo_noi:$('ab-f').value?Number($('ab-f').value):null,
    dias_pagados_noi:noi.dias,neto_noi:noi.neto,
    observaciones:nota||null,fuente:'CAPTURA_MANUAL'};
  const op=window._CTRLOP,ventana=ctrlVentana();
  markWrite();const {error}=await guardarNuevo(CTRL_TABLAS.altasCortas,f,op,{que:'el caso'});
  if(error){toast(ctrlFaltaScript(error),'err');return;}
  await ctrlAuditar('ALTAS_BAJAS_CORTAS','REGISTRAR',{trabajador_id:w.id,semana:sem,estado_servicio:estado},'ALTA_BAJA_CORTA',op.id);
  toast('Caso clasificado sin modificar el alta o baja original.','ok');await loadObraData(OBRA.id,{trasGuardar:['control_altas_bajas_cortas']});await ctrlTrasGuardar(ventana,openCtrlAltasCortas);
}
function openCtrlEditarAltaCorta(id){
  const x=(window._CTRLALT||[]).find(a=>a.id===id);if(!x)return;
  const w=WORKERS.find(t=>t.id===x.trabajador_id);
  window._CTRLOP={version:x.updated_at,enviados:[]};
  modal(ctrlNav(`Revisar ${typeof periodoBreve==='function'?periodoBreve(x.semana):'S'+x.semana} · #${w?.no_trab??'—'}`,'openCtrlAltasCortas')+`<div class="m-body">
    <p><b>${esc(w?fullName(w):'Trabajador')}</b> · Base: ${fmtD(x.fecha_alta_base)} / ${fmtD(x.fecha_baja_base)}</p>
    <div class="grid" style="grid-template-columns:1fr 1fr"><div><label>Situación real</label><select id="abe-est"><option>PENDIENTE</option><option value="SIN_SERVICIO_CONFIRMADO">SIN SERVICIO CONFIRMADO</option><option value="CON_SERVICIO">CON SERVICIO</option><option>REVISAR</option></select></div>
    <div><label>Neto NOI ($)</label><input id="abe-net" type="number" step="0.01" min="0" value="${x.neto_noi??''}"></div>
    <div><label>Días pagados según NOI</label><input id="abe-dias" type="number" step="0.0001" min="0" max="13" value="${x.dias_pagados_noi??''}"><small>Vacío = pendiente. Para conciliar sin servicio y neto cero, confirma 0 días según NOI.</small></div>
    <div><label>Alta efectiva IDSE</label><input id="abe-ai" type="date" value="${x.fecha_alta_idse||''}"></div><div><label>Baja efectiva IDSE</label><input id="abe-bi" type="date" value="${x.fecha_baja_idse||''}"></div>
    <div style="grid-column:span 2"><label>Observaciones / acuses</label><textarea id="abe-nota" rows="3">${esc(x.observaciones||'')}</textarea></div></div></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlAltasCortas()">${puedeEditarTrabajador()?'Cancelar':'Volver'}</button>${puedeEditarTrabajador()?`<button class="btn dark" onclick="unaVez(this,()=>ctrlActualizarAltaCorta('${id}'))">Guardar revisión</button>`:''}</div>`,'lg');
  $('abe-est').value=x.estado_servicio;
  if(!puedeEditarTrabajador())document.querySelectorAll('[id^="abe-"]').forEach(e=>{e.disabled=true;});
}
async function ctrlActualizarAltaCorta(id){
  const x=(window._CTRLALT||[]).find(a=>a.id===id);if(!x)return;
  const estado=$('abe-est').value,ai=$('abe-ai').value||null,bi=$('abe-bi').value||null;
  let noi;try{noi=ctrlDatosCasoNOI($('abe-net').value,$('abe-dias').value,estado,ctrlDiasNomina(x.semana,WORKERS.find(t=>t.id===x.trabajador_id)));}catch(e){toast(e.message,'err');return;}
  if(ai&&bi&&bi<ai){toast('La baja IDSE no puede ser anterior al alta IDSE.','err');return;}
  if(estado==='SIN_SERVICIO_CONFIRMADO'&&x.estado_servicio!==estado&&!confirm('Confirma que no hubo trabajo efectivo; conserva evidencia y acuses IMSS.'))return;
  const up={estado_servicio:estado,fecha_alta_idse:ai,fecha_baja_idse:bi,
    neto_noi:noi.neto,dias_pagados_noi:noi.dias,
    observaciones:$('abe-nota').value.trim()||null,updated_at:new Date().toISOString()};
  const op=window._CTRLOP,ventana=ctrlVentana(),obra=OBRA.id;
  markWrite();const {error}=await ctrlCambioConVersion(CTRL_TABLAS.altasCortas,id,up,op,{que:'la revisión',filtro:q=>q.eq('obra_id',obra)});
  if(error){toast(ctrlFaltaScript(error),'err');return;}
  await ctrlAuditar('ALTAS_BAJAS_CORTAS','REVISAR',{estado_servicio:estado,alta_idse:ai,baja_idse:bi},'ALTA_BAJA_CORTA',id);
  toast('Caso actualizado.','ok');await loadObraData(OBRA.id,{trasGuardar:['control_altas_bajas_cortas']});await ctrlTrasGuardar(ventana,openCtrlAltasCortas);
}
async function ctrlExportAltasCortas(){
  const [anio,semana]=String(window._CTRLALTSEM||'').split('|').map(Number);
  const a=(window._CTRLALT||[]).filter(x=>Number(x.anio)===anio&&Number(x.semana)===semana);
  await ctrlExportar(`ALTAS Y BAJAS CORTAS · S${semana}/${anio}`,['NO.','TRABAJADOR','SEMANA','SITUACIÓN','ALTA BASE','BAJA BASE','ALTA IDSE','BAJA IDSE','ALTA MODELO NOI','BAJA MODELO NOI','FALTAS MODELO NOI','DÍAS NOI','NETO NOI','NOTAS'],
    a.map(x=>{const w=WORKERS.find(t=>t.id===x.trabajador_id);return [w?.no_trab??'',w?fullName(w):'',`S${x.semana}/${x.anio}`,x.estado_servicio,x.fecha_alta_base||'',x.fecha_baja_base||'',x.fecha_alta_idse||'',x.fecha_baja_idse||'',x.fecha_alta_modelo_noi||'',x.fecha_baja_modelo_noi||'',x.faltas_modelo_noi??'',x.dias_pagados_noi??'',x.neto_noi??'',x.observaciones||''];}),
    'ALTAS_BAJAS_CORTAS','ALTAS_BAJAS_CORTAS');
}
async function openCtrlIncidentes(trabajadorId=null){
  const obra=OBRA?.id,usuario=USER?.id,menu=NAV_MENU_ACCION,anterior=$('modals')?.lastElementChild;
  if(!obra)return;
  const alcance=q=>trabajadorId?q.eq('trabajador_id',trabajadorId):q;
  ctrlAuditar('INCIDENTES_IMSS','ABRIR');
  // R-4: los incidentes no son datos de salud; casos IMSS y ST-7 sólo se consultan y ofrecen con permiso de salud.
  const incidentesP=fetchAllRows(()=>alcance(sb.from(CTRL_TABLAS.inc).select('*').eq('obra_id',obra)),'fecha_hora');
  incidentesP.catch(()=>{}); // la falla se atiende abajo en Promise.all, igual que antes
  const permiso=await ctrlPermisoSalud(),salud=permiso.salud,sinSalud={data:[],error:null};
  const [ir,cr,sr]=await Promise.all([
    incidentesP,
    salud?fetchAllRows(()=>alcance(sb.from(CTRL_TABLAS.casosIMSS).select('*,control_casos_imss_semanas(*)').eq('obra_id',obra).is('eliminado_en',null)),'created_at'):sinSalud,
    salud?fetchAllRows(()=>alcance(sb.from(CTRL_TABLAS.st7).select('*').eq('obra_id',obra)),'recibido_en'):sinSalud
  ]);
  if(OBRA?.id!==obra||USER?.id!==usuario||NAV_MENU_ACCION!==menu||$('modals')?.lastElementChild!==anterior)return false;
  const error=ir.error||cr.error||sr.error;if(error){toast(ctrlFaltaScript(error),'err');return;}
  const incidentes=(ir.data||[]).sort((a,b)=>String(b.fecha_hora).localeCompare(String(a.fecha_hora)));
  const casos=(cr.data||[]).sort((a,b)=>String(b.certificado_desde||b.created_at).localeCompare(String(a.certificado_desde||a.created_at)));
  const acuses=(sr.data||[]).sort((a,b)=>String(b.recibido_en).localeCompare(String(a.recibido_en)));
  window._CTRLINC=incidentes;window._CTRLIMSS=casos;window._CTRLST7=acuses;
  const mapa=new Map();
  function agregar(id,tipo,registro){
    const clave=id||`incidente:${registro.id}`;
    if(!mapa.has(clave))mapa.set(clave,{clave,trabajador_id:id,incidentes:[],casos:[],st7:[]});
    mapa.get(clave)[tipo].push(registro);
  }
  incidentes.forEach(x=>agregar(x.trabajador_id,'incidentes',x));
  casos.forEach(x=>agregar(x.trabajador_id,'casos',x));
  acuses.forEach(x=>agregar(x.trabajador_id,'st7',x));
  const grupos=[...mapa.values()].map(g=>{
    const w=WORKERS.find(x=>x.id===g.trabajador_id),i=g.incidentes[0];
    g.numero=w?.no_trab??i?.trabajador_numero??null;
    g.nombre=w?fullName(w):i?.trabajador_nombre||'Trabajador no visible';
    g.busqueda=`${g.numero??''} ${g.nombre} ${g.casos.map(x=>`${x.folio_certificado||''} ${x.folio_st7||''}`).join(' ')} ${g.st7.map(x=>x.folio_st7).join(' ')}`
      .normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    return g;
  }).sort((a,b)=>(Number(a.numero)||999999)-(Number(b.numero)||999999)||a.nombre.localeCompare(b.nombre,'es'));
  window._CTRLSALUD=grupos;window._CTRLSALUD_DE=trabajadorId||null;
  const de=trabajadorId?WORKERS.find(w=>w.id===trabajadorId):null; // desde la ficha, lo nuevo se abre con esa persona ya elegida; se puede cambiar
  modal(ctrlNav('🦺 Expediente único de incidentes e IMSS')+`<div class="m-body" data-lista="openCtrlCasosIMSS openCtrlST7">
    ${de?`<p style="margin-bottom:9px">Sólo se muestra a <b>#${esc(de.no_trab??'—')} · ${esc(fullName(de))}</b>. <button class="btn" style="padding:3px 9px" onclick="openCtrlIncidentes()">Ver a todo el centro</button></p>`:''}
    <div style="display:flex;gap:8px;flex-wrap:wrap">${puedeEditarTrabajador()?'<button class="btn dark" onclick="openCtrlNuevoIncidente()">＋ Incidente</button>':''}${salud?'<button class="btn dark" onclick="openCtrlNuevoCasoIMSS()">＋ Incapacidad / importar certificado</button><button class="btn" onclick="openCtrlNuevoST7()">＋ Recepción ST-7</button>':''}<button class="btn" onclick="ctrlExportIncidentes()">⬇ Excel de incidentes</button><button class="btn" onclick="openCtrlGuiaST7()">? Guía ST-7</button></div>
    ${salud?'':`<p id="salud-sin-permiso" class="fhint" role="status" style="margin-top:9px;padding:9px;background:var(--amber-bg);border-radius:8px">🔒 ${esc(ctrlAvisoSinSalud(permiso.error))}</p>`}
    <p class="fhint" style="margin-top:9px">Un expediente por trabajador reúne hechos, certificados, calendario de nómina y ST-7; cada documento conserva su fecha y folio. “Probable riesgo” no equivale a calificación del IMSS.</p>
    <div style="margin-top:10px"><label>Buscar por número, nombre o folio</label><input id="salud-buscar" type="search" placeholder="Ej. 366, Yovani, PK247642" oninput="ctrlFiltrarSalud(this.value)"><small id="salud-conteo" style="display:block;margin-top:4px;color:var(--mut)">${grupos.length} trabajador(es) · ${incidentes.filter(i=>i.estado!=='CANCELADO').length} incidente(s) · ${casos.length} caso(s) IMSS · ${acuses.length} ST-7</small></div>
    ${grupos.length?grupos.map((g,idx)=>`<div data-salud-idx="${idx}" style="border:1px solid var(--line);border-radius:10px;margin-top:12px;padding:12px">
      <div style="font-weight:800;color:var(--navy);font-size:14px">#${esc(g.numero??'—')} · ${esc(g.nombre)}</div>
      <small style="color:var(--mut)">${g.incidentes.filter(i=>i.estado!=='CANCELADO').length} incidente(s) · ${g.casos.length} certificado(s)/caso(s) · ${g.st7.length} ST-7</small>
      ${g.incidentes.map(i=>`<div style="margin-top:10px;padding:9px;border-left:3px solid var(--amber);background:var(--amber-bg);border-radius:5px"><b>🦺 Incidente · ${st7Fecha(i.fecha_hora)}</b> · ${esc(i.tipo)} · ${esc(i.severidad)} · ${ctrlEstado(i.estado)}<br><small>${i.posible_riesgo_trabajo?'Probable riesgo · ':''}${esc(i.lugar||'')} · ${esc(i.folio_st7||i.folio_imss||'Sin folio')}</small><br>${i.seguimiento?`<small style="display:block;white-space:pre-line;margin-top:4px">${esc(ctrlUltimaNota(i.seguimiento))}</small>`:''}${i.estado==='CANCELADO'?'':`<button class="btn" style="padding:4px 7px;margin-top:4px" onclick="openCtrlSeguimientoInc('${i.id}')">${i.estado==='CERRADO'?'Ver seguimiento':'Seguimiento'}</button> `}${i.estado==='CANCELADO'?'':salud?`<button class="btn" style="padding:4px 7px;margin-top:4px" onclick="ctrlAbrirCasoDesdeIncidente('${i.id}')">${g.casos.some(c=>c.incidente_id===i.id)?'Abrir calendario vinculado':'Nuevo certificado de este incidente'}</button>`:''}</div>`).join('')}
      ${g.casos.map(c=>{const ss=c.control_casos_imss_semanas||[];return `<div style="margin-top:10px;padding:9px;border-left:3px solid var(--blue);background:var(--blue-bg);border-radius:5px"><b>🏥 ${esc(c.tipo_caso||'Caso IMSS')} · ${c.certificado_desde?fmtD(c.certificado_desde)+' a '+fmtD(c.certificado_hasta):'Certificado pendiente'}</b> · ${ctrlEstado(c.estado)}<br><small>${esc((c.ramo_certificado||'').replaceAll('_',' '))} · Folio ${esc(c.folio_certificado||'pendiente')}${c.incidente_id?' · Vinculado a incidente':''}</small><br><small>${ss.map(s=>`${typeof periodoBreve==='function'?periodoBreve(s.semana):'S'+s.semana}: ${s.dias_pagados_empresa} empresa · ${s.dias_imss_estimados||0} IMSS esperado · ${s.dias_sin_subsidio||0} sin pago`).join(' | ')||'Sin distribución semanal'}</small>${ctrlSinAplicarIMSS(c).length&&!['CERRADO','DESCARTADO'].includes(c.estado)?`<br><small style="color:var(--amber);font-weight:700">⚠ ${ctrlSinAplicarIMSS(c).map(s=>(typeof periodoBreve==='function'?periodoBreve(s.semana):'S'+s.semana)).join(', ')} sin aplicar a nómina</small>`:''}<br><button class="btn" style="padding:4px 7px;margin-top:4px" onclick="openCtrlSemanaIMSS('${c.id}')">Calendario</button> ${c.certificado_desde&&(ctrlSinAplicarIMSS(c).length||!(c.control_casos_imss_semanas||[]).length)?`<button class="btn" style="padding:4px 7px;margin-top:4px" onclick="openCtrlTodasSemanasIMSS('${c.id}')">Repartir y aplicar todo</button> `:''}<button class="btn" style="padding:4px 7px;margin-top:4px" onclick="openCtrlEditarCasoIMSS('${c.id}')">Editar</button> <button class="btn" style="padding:4px 7px;margin-top:4px" onclick="openCtrlActualizarCasoIMSS('${c.id}')">Seguimiento</button>${c.datos_documento?` <button class="btn" style="padding:4px 7px;margin-top:4px" onclick="ctrlDetalleDocumentoIMSS('${c.id}')">Datos</button>`:''}${c.certificado_archivo?` <button class="btn" style="padding:4px 7px;margin-top:4px" onclick="ctrlVerCertificadoIMSS('${c.id}')">📎 Certificado</button>`:` <button class="btn" style="padding:4px 7px;margin-top:4px" onclick="ctrlAdjuntarCertificadoIMSS('${c.id}',this)">Adjuntar certificado</button>`}${esAdmin()?` <button class="btn danger" style="padding:4px 7px;margin-top:4px" onclick="unaVez(this,()=>ctrlArchivarCasoIMSS('${c.id}'))">Eliminar caso</button>`:''}</div>`;}).join('')}
      ${g.st7.map(s=>`<div style="margin-top:10px;padding:9px;border-left:3px solid var(--green);background:var(--green-bg);border-radius:5px"><b>📋 ST-7 ${esc(s.folio_st7)}</b> · Recibido ${st7Fecha(s.recibido_en)} · ${s.devuelto_en?'Devuelto '+st7Fecha(s.devuelto_en):'Pendiente de devolución'}${st7Pendientes(s)}<small>IMSS: ${st7Fecha(s.aviso_imss_en)} · STPS: ${st7Fecha(s.aviso_stps_en)} · ${s.acuse_firmado_archivo?'Acuse archivado':'Sin acuse firmado archivado'}</small><br><button class="btn" style="padding:4px 7px;margin-top:4px" onclick="ctrlImprimirAcuseST7('${s.id}')">Imprimir acuse</button>${!s.devuelto_en?` <button class="btn" style="padding:4px 7px;margin-top:4px" onclick="openCtrlEntregaST7('${s.id}')">Registrar entrega</button>`:''} <button class="btn" style="padding:4px 7px;margin-top:4px" onclick="openCtrlAvisosST7('${s.id}')">Avisos</button>${s.acuse_firmado_archivo?` <button class="btn" style="padding:4px 7px;margin-top:4px" onclick="ctrlVerAcuseST7('${s.id}')">Ver firmado</button>`:s.devuelto_en?` <label class="btn" style="padding:4px 7px;display:inline-block;cursor:pointer">Archivar firmado<input id="st7-scan-${s.id}" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" style="display:none" onchange="unaVez(this,()=>ctrlSubirAcuseST7('${s.id}'))"></label>`:''}</div>`).join('')}
    </div>`).join(''):`<div class="empty">${salud?'No hay incidentes, incapacidades ni ST-7':'No hay incidentes'} ${de?'de esta persona':'en este centro'}.</div>`}
  </div>`,'lg');
}
function ctrlFiltrarSalud(texto){
  const q=String(texto||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();let n=0;
  document.querySelectorAll('[data-salud-idx]').forEach(el=>{const g=(window._CTRLSALUD||[])[Number(el.dataset.saludIdx)],visible=!!g?.busqueda.includes(q);el.style.display=visible?'':'none';if(visible)n++;});
  if($('salud-conteo'))$('salud-conteo').textContent=`${n} trabajador(es) visibles`;
}
async function ctrlAbrirCasoDesdeIncidente(id){
  const {data,error}=await sb.from(CTRL_TABLAS.casosIMSS).select('id').eq('obra_id',OBRA.id).eq('incidente_id',id).is('eliminado_en',null).limit(1);
  if(error){toast(ctrlFaltaScript(error),'err');return;}
  if(data?.length){await openCtrlCasosIMSS();openCtrlSemanaIMSS(data[0].id);}else openCtrlNuevoCasoIMSS(id);
}
function openCtrlNuevoIncidente(){
  const local=st7InputAhora();window._CTRLOP=nuevaOperacion();
  modal(ctrlNav('＋ Incidente o incapacidad','openCtrlCasosIMSS')+`<div class="m-body"><div class="grid" style="grid-template-columns:2fr 1fr">
    <div><label>Trabajador</label><select id="ci-w">${ctrlOpcionesTrabajador(window._CTRLSALUD_DE)}</select></div><div><label>Tipo</label><select id="ci-t"><option>ACCIDENTE</option><option>INCIDENTE</option><option>ENFERMEDAD</option><option>INCAPACIDAD</option></select></div>
    <div><label>Fecha y hora</label><input id="ci-fe" type="datetime-local" value="${local}"></div><div><label>Severidad</label><select id="ci-se"><option>LEVE</option><option>MODERADA</option><option>GRAVE</option><option>FATAL</option></select></div>
    <div class="c2" style="grid-column:span 2"><label>Lugar *</label><input id="ci-lu"></div><div class="c2" style="grid-column:span 2"><label>Descripción objetiva *</label><textarea id="ci-de" rows="3"></textarea></div>
    <div><label><input id="ci-rt" type="checkbox"> Posible riesgo de trabajo</label></div><div><label>Días de incapacidad</label><input id="ci-di" type="number" min="0" value="0"></div>
    <div><label>Desde</label><input id="ci-id" type="date"></div><div><label>Hasta</label><input id="ci-ih" type="date"></div><div><label>Folio ST-7</label><input id="ci-st"></div><div><label>Folio IMSS</label><input id="ci-im"></div>
    <div><label>Testigos</label><input id="ci-te"></div><div><label>Responsable</label><input id="ci-re"></div><div class="c2" style="grid-column:span 2"><label>Acciones inmediatas</label><textarea id="ci-ac" rows="2"></textarea></div>
    <div class="c2" style="grid-column:span 2"><label>Enlace de evidencia</label><input id="ci-url" placeholder="https://..."></div></div></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlCasosIMSS()">Cancelar</button><button class="btn dark" onclick="unaVez(this,ctrlGuardarIncidente)">Guardar</button></div>`,'lg');
}
async function ctrlGuardarIncidente(){
  const w=WORKERS.find(x=>x.id===$('ci-w').value),l=$('ci-lu').value.trim(),d=$('ci-de').value.trim();if(!w||!l||!d){toast('Completa trabajador, lugar y descripción.','err');return;}
  const cuando=st7ISO('ci-fe'),desde=$('ci-id').value,hasta=$('ci-ih').value;
  if(!cuando||new Date(cuando).getTime()>Date.now()+300000){toast('Revisa la fecha y hora del hecho: no puede quedar vacía ni ser futura.','err');$('ci-fe').focus();return;}
  if(desde&&hasta&&hasta<desde){toast('La incapacidad no puede terminar antes de empezar.','err');return;}
  const f={obra_id:OBRA.id,trabajador_id:w.id,trabajador_numero:w.no_trab,trabajador_nombre:fullName(w),tipo:$('ci-t').value,fecha_hora:cuando,lugar:l,descripcion:d,severidad:$('ci-se').value,
    posible_riesgo_trabajo:$('ci-rt').checked,incapacidad_desde:$('ci-id').value||null,incapacidad_hasta:$('ci-ih').value||null,dias_incapacidad:parseInt($('ci-di').value)||ctrlFechasIMSS(desde,hasta).length,folio_st7:$('ci-st').value.trim(),folio_imss:$('ci-im').value.trim(),
    evidencia_url:$('ci-url').value.trim()||null,testigos:$('ci-te').value.trim(),acciones_inmediatas:$('ci-ac').value.trim(),responsable:$('ci-re').value.trim(),creado_por_email:USER.email||''};
  const op=window._CTRLOP,ventana=ctrlVentana();
  markWrite();const {error}=await guardarNuevo(CTRL_TABLAS.inc,f,op,{que:'el incidente'});if(error){toast(ctrlFaltaScript(error),'err');return;}
  await ctrlAuditar('INCIDENTES','REGISTRAR',{tipo:f.tipo,severidad:f.severidad,posible_rt:f.posible_riesgo_trabajo},'INCIDENTE',op.id);toast('Incidente registrado para seguimiento.','ok');ctrlSalirDeFicha(w.id);await ctrlTrasGuardar(ventana,openCtrlCasosIMSS);
}
/* El seguimiento se guarda como una lista de notas: el servidor agrega cada una con fecha, autor, estado y calificación y nunca
   borra las anteriores. La pantalla manda sólo la nota nueva. */
function ctrlUltimaNota(t){return String(t||'').split('\n\n').pop();}
const CTRL_CALIFICACION={PENDIENTE_AUTORIDAD:'Pendiente de la autoridad',SI_TRABAJO:'Sí es de trabajo',NO_TRABAJO:'No es de trabajo'};
function openCtrlSeguimientoInc(id){
  const i=(window._CTRLINC||[]).find(x=>x.id===id);if(!i)return;
  const cerrado=i.estado==='CERRADO';
  modal(ctrlNav('🦺 Seguimiento del incidente','openCtrlCasosIMSS')+`<div class="m-body"><p><b>#${esc(i.trabajador_numero??'—')} ${esc(i.trabajador_nombre||'')}</b> · ${esc(i.tipo)} · ${st7Fecha(i.fecha_hora)}<br><span class="fhint">${esc(i.descripcion||'')}</span></p>
  <div class="sect">Seguimiento anterior</div>${i.seguimiento?`<div id="cis-previo" style="white-space:pre-line;font-size:12.5px;max-height:220px;overflow:auto;border-left:3px solid var(--line);padding-left:10px">${esc(i.seguimiento)}</div>`:'<p class="fhint">Todavía no hay notas.</p>'}
  <div class="sect">${cerrado?'Reabrir o agregar una nota':'Nota nueva'}</div><div><label>Seguimiento / acciones correctivas *</label><textarea id="cis-seg" rows="4" placeholder="Se agrega a las notas anteriores; no las borra"></textarea></div><div class="grid" style="grid-template-columns:1fr 1fr;margin-top:8px"><div><label>Estado</label><select id="cis-est"><option value="EN_SEGUIMIENTO">En seguimiento</option><option value="CERRADO" ${cerrado?'selected':''}>Cerrado</option></select></div><div><label>Calificación</label><select id="cis-cal">${Object.entries(CTRL_CALIFICACION).map(([k,v])=>`<option value="${k}" ${i.calificacion===k?'selected':''}>${v}</option>`).join('')}</select></div></div></div>
  <div class="m-foot">${cerrado||!puedeEditarTrabajador()?'':`<button class="btn" style="margin-right:auto" onclick="unaVez(this,()=>ctrlCancelarIncidente('${id}'))">Cancelar incidente…</button>`}<button class="btn" onclick="openCtrlCasosIMSS()">Volver</button>${puedeEditarTrabajador()?`<button class="btn dark" id="cis-guardar" onclick="unaVez(this,()=>ctrlGuardarSeguimiento('${id}'))">Guardar nota</button>`:''}</div>`,'md');
}
/* Una nota no decide nada: si la persona no movió el estado ni la calificación, se manda sola y lo que otro cerró o calificó mientras
   tanto se respeta. Cerrar, reabrir, calificar o cancelar sí exigen que el incidente siga como se abrió. */
async function ctrlGuardarSeguimiento(id){
  const i=(window._CTRLINC||[]).find(x=>x.id===id),s=$('cis-seg').value.trim();if(!i)return;if(!s){toast('Escribe el seguimiento.','err');return;}
  const estado=$('cis-est').value,cal=$('cis-cal').value,oficial=x=>['SI_TRABAJO','NO_TRABAJO'].includes(x);
  const decide=estado!==(i.estado==='CERRADO'?'CERRADO':'EN_SEGUIMIENTO')||cal!==(CTRL_CALIFICACION[i.calificacion]?i.calificacion:'PENDIENTE_AUTORIDAD');
  if(oficial(i.calificacion)&&cal!==i.calificacion&&!confirm(`La calificación registrada es «${CTRL_CALIFICACION[i.calificacion]}». ¿Cambiarla a «${CTRL_CALIFICACION[cal]}»?`))return;
  await ctrlActualizarIncidente(id,decide?{seguimiento:s,estado,calificacion:cal,cerrado_en:estado==='CERRADO'?(i.cerrado_en||new Date().toISOString()):null}:{seguimiento:s},'SEGUIMIENTO','Nota agregada al seguimiento.');
}
/* Un incidente capturado por error se cancela con motivo: queda visible como cancelado y deja de contar. */
async function ctrlCancelarIncidente(id){
  const motivo=prompt('¿Por qué se cancela este incidente? (por ejemplo: se capturó a otra persona)','');if(motivo===null)return;
  if(motivo.trim().length<5){toast('Escribe el motivo de la cancelación.','err');return;}
  await ctrlActualizarIncidente(id,{seguimiento:motivo.trim(),estado:'CANCELADO'},'CANCELAR','Incidente cancelado. El registro se conserva con su motivo.');
}
/* ¿Esta nota ya quedó en el incidente? El servidor la agrega después de las anteriores con fecha y correo de quien la escribió. */
function ctrlNotaGuardada(actual,antes,nota){
  const t=String(actual||''),previo=String(antes||'').trim(),nuevo=previo&&t.startsWith(previo)?t.slice(previo.length):t,n='] '+nota.slice(0,4000);
  for(let k=nuevo.indexOf(n);k>=0;k=nuevo.indexOf(n,k+1)){
    const sigue=nuevo.slice(k+n.length);
    if((!sigue||sigue.startsWith('\n\n['))&&nuevo.slice(nuevo.lastIndexOf('[',k),k).toLowerCase().includes(' · '+String(USER?.email||'').toLowerCase()+' · '))return true;
  }
  return false;
}
async function ctrlActualizarIncidente(id,up,accion,listo){
  const i=(window._CTRLINC||[]).find(x=>x.id===id),obra=OBRA.id,ventana=ctrlVentana(),nota=up.seguimiento;if(!i)return false;
  const leer=()=>sb.from(CTRL_TABLAS.inc).select('*').eq('id',id).maybeSingle().then(x=>x,e=>({error:e}));
  const enviar=(cambio,filtro)=>filtro(sb.from(CTRL_TABLAS.inc).update(cambio).eq('id',id).eq('obra_id',obra)).select('*').then(x=>x,e=>({error:e}));
  const llego=x=>ctrlNotaGuardada(x?.seguimiento,i.seguimiento,nota),dudosa=()=>{i._dudosa=true;toast(avisoDudoso('la nota'),'err');return false;};
  let fila=null,r={};markWrite();
  // Si del intento anterior no se supo nada, primero se busca la nota: así no queda escrita dos veces.
  if(i._dudosa){const l=await leer();if(l.error)return dudosa();if(llego(l.data))fila=l.data;i._dudosa=false;}
  if(!fila){
    if('estado' in up)r=await enviar(up,q=>q.eq('updated_at',i.updated_at));
    else{ // la primera nota de un incidente abierto lo pasa a seguimiento, si nadie lo ha movido
      if(i.estado==='ABIERTO')r=await enviar({...up,estado:'EN_SEGUIMIENTO'},q=>q.eq('estado','ABIERTO'));
      if(!r.error&&!r.data?.length)r=await enviar(up,q=>q);
    }
    if(r.error&&!sinRespuesta(r.error)){toast(ctrlFaltaScript(r.error),'err');return false;}
    fila=r.data?.[0]||null;
  }
  if(!fila){
    const l=await leer();if(l.error)return r.error?dudosa():(toast(ctrlFaltaScript(l.error),'err'),false);
    if(llego(l.data))fila=l.data;
    else if(r.error){toast('No se guardó porque se cortó la conexión. Vuelve a guardar.','err');return false;}
    else if(!l.data){toast('Ese incidente ya no existe o tu usuario no puede verlo. Actualiza la pantalla.','err');return false;}
    else if(l.data.updated_at&&l.data.updated_at===i.updated_at){toast('No se guardó: tu usuario no puede cambiar este incidente.','err');return false;}
    else return ctrlIncidenteCambiado(i,l.data,nota,ventana,accion==='CANCELAR');
  }
  await ctrlAuditar('INCIDENTES',accion,up,'INCIDENTE',id);
  // La nota se guardó, pero lo que otra persona decidió mientras tanto se dice: el incidente no quedó como se veía.
  const esperado=up.estado||(i.estado==='ABIERTO'?'EN_SEGUIMIENTO':i.estado);
  toast(listo+(fila.estado!==esperado?` Otra persona lo cambió mientras lo tenías abierto: ahora está ${String(fila.estado).replaceAll('_',' ').toLowerCase()}.`:''),'ok');
  await ctrlTrasGuardar(ventana,openCtrlCasosIMSS);return true;
}
/* Otra persona decidió antes: se muestra cómo quedó y la nota se conserva escrita para revisarla y guardarla otra vez. */
function ctrlIncidenteCambiado(i,actual,nota,ventana,cancelaba){
  Object.assign(i,actual);const como=String(actual.estado).replaceAll('_',' ').toLowerCase()+(['SI_TRABAJO','NO_TRABAJO'].includes(actual.calificacion)?` y calificado «${CTRL_CALIFICACION[actual.calificacion]}»`:'');
  if(actual.estado==='CANCELADO'){toast('No se guardó: otra persona canceló este incidente mientras lo tenías abierto y ya no admite notas.','err');return false;}
  if(ctrlVentana()===ventana){openCtrlSeguimientoInc(i.id);if(!cancelaba)CAPTURA.restaurar($('cis-seg'),nota);}
  toast(`No se guardó: otra persona cambió este incidente mientras lo tenías abierto; ahora está ${como}. ${cancelaba?'Revisa cómo quedó antes de cancelarlo otra vez.':'Tu nota sigue escrita: revisa cómo quedó, elige otra vez el estado si hace falta y vuelve a guardar.'}`,'err');return false;
}
async function ctrlExportIncidentes(){const a=window._CTRLINC||[];await ctrlExportar('INCIDENTES E INCAPACIDADES',['FECHA','NO.','TRABAJADOR','TIPO','SEVERIDAD','POSIBLE RT','CALIFICACIÓN','DÍAS INCAPACIDAD','ST-7','IMSS','ESTADO','DESCRIPCIÓN','ACCIONES','SEGUIMIENTO'],a.map(x=>[st7Fecha(x.fecha_hora),x.trabajador_numero??'',x.trabajador_nombre,x.tipo,x.severidad,x.posible_riesgo_trabajo?'SÍ':'NO',x.calificacion,x.dias_incapacidad,x.folio_st7||'',x.folio_imss||'',x.estado,x.descripcion,x.acciones_inmediatas||'',x.seguimiento||'']),'INCIDENTES_INCAPACIDADES','INCIDENTES');}
/* ---------- ST-7: recepción, devolución y evidencia privada ---------- */
const st7Fecha=v=>v?new Date(v).toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'short',timeStyle:'short'}):'Pendiente';
// Los campos de fecha y hora se escriben y se leen en hora del centro de México, sin importar la zona del equipo.
const st7AInput=v=>new Date(new Date(v).getTime()-6*36e5).toISOString().slice(0,16);
const st7InputAhora=()=>st7AInput(new Date());
const st7ISO=id=>{const v=$(id)?.value;if(!v)return null;const d=new Date(v.slice(0,16)+':00-06:00');return Number.isNaN(d.getTime())?null:d.toISOString();};
function st7Pendientes(s){
  const avisos=[];
  if(!s.devuelto_en)avisos.push(Date.now()>new Date(s.recibido_en).getTime()+86400000?'⚠ Meta interna 24 h vencida':'Meta interna: devolver en 24 h');
  if(s.accidente_en_centro===true&&s.accidente_en){
    const t=new Date(s.accidente_en).getTime();
    if(!s.aviso_imss_en)avisos.push(Date.now()>t+86400000?'⚠ Revisar aviso IMSS 24 h':'Revisar aviso IMSS 24 h');
    if(!s.aviso_stps_en)avisos.push(Date.now()>t+259200000?'⚠ Revisar aviso STPS 72 h':'Revisar aviso STPS 72 h');
  }
  return avisos.map(x=>`<small style="display:block;color:${x.startsWith('⚠')?'var(--amber)':'var(--mut)'}">${esc(x)}</small>`).join('');
}
async function openCtrlST7(){
  return openCtrlCasosIMSS();
}
async function openCtrlNuevoST7(){
  const [ir,cr]=await Promise.all([
    fetchAllRows(()=>sb.from(CTRL_TABLAS.inc).select('id,trabajador_id,fecha_hora,tipo,folio_st7,estado,updated_at').eq('obra_id',OBRA.id),'fecha_hora'),
    fetchAllRows(()=>sb.from(CTRL_TABLAS.casosIMSS).select('id,trabajador_id,incidente_id,ramo_certificado,probable_riesgo_trabajo,certificado_desde,folio_st7,fecha_evento,updated_at').eq('obra_id',OBRA.id).is('eliminado_en',null),'created_at')
  ]);
  if(ir.error||cr.error){toast(ctrlFaltaScript(ir.error||cr.error),'err');return;}
  window._ST7VINCULOS={inc:(ir.data||[]).filter(x=>x.estado!=='CANCELADO'),casos:cr.data||[]};window._CTRLOP=nuevaOperacion();
  modal(ctrlNav('📋 Recepción de ST-7','openCtrlST7')+`<div class="m-body">
    <p class="fhint">Captura la hora <b>real</b> en que recibiste el ST-7. El servidor guarda además la hora de registro, que no podrás modificar. Confirma la identidad y el folio contra el documento original.</p>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px">
      <div style="grid-column:span 2"><label>Trabajador *</label><select id="st7-w" onchange="ctrlST7Vinculos()">${ctrlOpcionesTrabajador(window._CTRLSALUD_DE)}</select></div>
      <div><label>Incidente relacionado</label><select id="st7-inc" onchange="ctrlST7Caso();ctrlST7Precargar()"><option value="">Ninguno</option></select></div>
      <div><label>Caso IMSS relacionado</label><select id="st7-caso" onchange="ctrlST7Precargar()"><option value="">Ninguno</option></select></div>
      <div><label>Folio ST-7 *</label><input id="st7-folio" maxlength="80"></div>
      <div><label>Fecha y hora de recepción *</label><input id="st7-rec" type="datetime-local" value="${st7InputAhora()}"></div>
      <div><label>Entregado por *</label><input id="st7-de" maxlength="160" placeholder="Nombre de quien entrega"></div>
      <div><label>Recibido en la empresa por *</label><input id="st7-por" maxlength="160" placeholder="Nombre y cargo"></div>
      <div><label>Fecha y hora del accidente, si consta</label><input id="st7-acc" type="datetime-local"></div>
      <div><label>¿Ocurrió en el centro de trabajo?</label><select id="st7-centro"><option value="">No determinado</option><option value="si">Sí</option><option value="no">No</option></select></div>
      <div style="grid-column:span 2"><label>Observaciones administrativas, sin diagnóstico</label><textarea id="st7-obs" rows="2"></textarea></div>
    </div><p class="fhint">Si fue accidente en el centro: aviso escrito al IMSS dentro de 24 h del evento; aviso a STPS dentro de 72 h. Son obligaciones <b>distintas</b> de llenar/devolver el ST-7. El objetivo de devolución en 24 h desde recepción es sólo control interno.</p></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlST7()">Cancelar</button><button class="btn dark" onclick="unaVez(this,ctrlGuardarRecepcionST7)">Guardar recepción</button></div>`,'lg');
  if($('st7-w').value)ctrlST7Vinculos(); // la persona ya viene elegida: se traen su incidente y su folio
}
function ctrlST7Vinculos(){
  const id=$('st7-w').value,v=window._ST7VINCULOS||{inc:[],casos:[]};
  $('st7-inc').innerHTML='<option value="">Ninguno</option>'+v.inc.filter(x=>x.trabajador_id===id).map(x=>`<option value="${x.id}">${esc(x.tipo)} · ${st7Fecha(x.fecha_hora)}</option>`).join('');
  $('st7-caso').innerHTML='<option value="">Ninguno</option>'+v.casos.filter(x=>x.trabajador_id===id).map(x=>`<option value="${x.id}">${esc([x.folio_st7||'Caso IMSS',(x.ramo_certificado||'').replaceAll('_',' '),fmtD(x.fecha_evento||x.certificado_desde)].filter(Boolean).join(' · '))}</option>`).join('');
  // El único incidente queda elegido.
  const suyos=v.inc.filter(x=>x.trabajador_id===id);$('st7-inc').value=suyos.length===1?suyos[0].id:'';$('st7-caso').value=$('st7-caso').dataset.auto='';
  ctrlST7Caso();ctrlST7Precargar();
}
/* Propone el caso IMSS del incidente elegido, también al elegirlo a mano: el único ligado a ese incidente o, sin ligar, de riesgo de trabajo y
   posterior a él pero no a otro incidente. Con varios incidentes y ninguno elegido no propone. Lo elegido a mano, también «Ninguno», se
   conserva, salvo un caso ligado a otro incidente. */
function ctrlST7Caso(){
  const id=$('st7-w').value,v=window._ST7VINCULOS||{inc:[],casos:[]},suyos=v.inc.filter(x=>x.trabajador_id===id),i=suyos.find(x=>x.id===$('st7-inc').value),dia=i?fechaMexico(i.fecha_hora):'';
  const el=$('st7-caso'),mano=v.casos.find(x=>x.id===el.value);if(el.value!==(el.dataset.auto||'')&&(!i||!mano?.incidente_id||mano.incidente_id===i.id))return;
  const dias=suyos.map(x=>fechaMexico(x.fecha_hora)),suyo=f=>f?f>=dia&&!dias.some(d=>d>dia&&d<=f):suyos.length<2;
  const casos=!i&&suyos.length>1?[]:v.casos.filter(x=>x.trabajador_id===id&&(x.incidente_id?x.incidente_id===i?.id:(x.probable_riesgo_trabajo||x.ramo_certificado==='RIESGO_TRABAJO')&&suyo(x.fecha_evento||x.certificado_desde)));
  el.value=el.dataset.auto=casos.length===1?casos[0].id:'';
}
/* Trae el folio y la fecha ya capturados en el incidente o el caso; lo escrito a mano no se reemplaza. */
function ctrlST7Precargar(){
  const v=window._ST7VINCULOS||{inc:[],casos:[]},i=v.inc.find(x=>x.id===$('st7-inc').value),c=v.casos.find(x=>x.id===$('st7-caso').value);
  const poner=(id,valor)=>{const el=$(id);if(!el||el.value&&el.value!==el.dataset.auto)return;el.value=valor;el.dataset.auto=valor;};
  poner('st7-folio',i?.folio_st7||c?.folio_st7||'');
  poner('st7-acc',i?.fecha_hora?st7AInput(i.fecha_hora):'');
}
async function ctrlGuardarRecepcionST7(){
  const w=WORKERS.find(x=>x.id===$('st7-w').value),rec=st7ISO('st7-rec'),folio=$('st7-folio').value.trim(),de=$('st7-de').value.trim(),por=$('st7-por').value.trim();
  if(!w||!rec||!folio||!de||!por){toast('Completa trabajador, folio, fecha y hora, quien entrega y quien recibe.','err');return;}
  if(new Date(rec).getTime()>Date.now()+300000){toast('La recepción no puede ser futura.','err');return;}
  const up={obra_id:OBRA.id,trabajador_id:w.id,incidente_id:$('st7-inc').value||null,caso_imss_id:$('st7-caso').value||null,folio_st7:folio,
    accidente_en_centro:$('st7-centro').value===''?null:$('st7-centro').value==='si',accidente_en:st7ISO('st7-acc'),
    recibido_en:rec,recibido_de:de,recibido_por:por,observaciones:$('st7-obs').value.trim()||null};
  const op=window._CTRLOP,ventana=ctrlVentana();
  markWrite();const {error}=await guardarNuevo(CTRL_TABLAS.st7,up,op,{que:'la recepción'});
  if(error){toast(error.code==='23505'?`Ya hay una recepción con el folio ${folio} en este centro. Revísala en la lista.`
    :/inmutable/i.test(error.message)?'Esta recepción ya quedó guardada en el intento anterior y sus datos no se pueden cambiar. Vuelve a la lista y revísala.':ctrlFaltaScript(error),'err');return;}
  await ctrlAuditar('ST7','RECEPCION',{folio,recibido_en:rec},'ST7',op.id);
  // El folio se escribe una vez: el incidente y el caso vinculados que no lo tenían lo toman de aquí.
  const v=window._ST7VINCULOS||{inc:[],casos:[]},pendientes=[];
  const inc=v.inc.find(x=>x.id===up.incidente_id),caso=v.casos.find(x=>x.id===up.caso_imss_id);
  if(inc&&!inc.folio_st7)pendientes.push([CTRL_TABLAS.inc,inc,{folio_st7:folio}]);
  if(caso&&!caso.folio_st7)pendientes.push([CTRL_TABLAS.casosIMSS,caso,{folio_st7:folio,updated_at:new Date().toISOString()}]);
  let aviso='';for(const [tabla,ref,cambio] of pendientes){const {error:e}=await guardarCambio(tabla,ref.id,cambio,ref.updated_at,{que:'la copia del folio',filtro:q=>q.eq('obra_id',up.obra_id)});if(e)aviso=' Falta copiar el folio al registro vinculado: '+ctrlFaltaScript(e);}
  toast('Recepción registrada. Imprime el acuse y recaba ambas firmas.'+aviso,aviso?'err':'ok');ctrlSalirDeFicha(w.id);await ctrlTrasGuardar(ventana,openCtrlST7);
}
function openCtrlEntregaST7(id){
  const s=(window._CTRLST7||[]).find(x=>x.id===id);if(!s||s.devuelto_en)return;
  modal(ctrlNav('📋 Entrega del ST-7 contestado','openCtrlST7')+`<div class="m-body"><p>Folio <b>${esc(s.folio_st7)}</b> · recibido ${st7Fecha(s.recibido_en)}.</p>
    <p class="fhint">Registra la fecha y hora <b>real</b> de devolución del ST-7 llenado y firmado al trabajador. La captura del servidor queda separada. Imprime de nuevo el acuse para firmar esta segunda entrega.</p>
    <div><label>Fecha y hora de devolución *</label><input id="st7-dev" type="datetime-local" value="${st7InputAhora()}"></div>
    <div><label>Entregado a *</label><input id="st7-dest" maxlength="160" placeholder="Nombre del trabajador o representante"></div>
    <div><label>Entregado por *</label><input id="st7-entrega" maxlength="160" placeholder="Nombre del responsable de la empresa"></div></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlST7()">Cancelar</button><button class="btn dark" onclick="unaVez(this,()=>ctrlGuardarEntregaST7('${id}'))">Confirmar entrega</button></div>`,'md');
}
async function ctrlGuardarEntregaST7(id){
  const s=(window._CTRLST7||[]).find(x=>x.id===id),fecha=st7ISO('st7-dev'),a=$('st7-dest').value.trim(),por=$('st7-entrega').value.trim();
  if(!s||!fecha||!a||!por||new Date(fecha)<new Date(s.recibido_en)||new Date(fecha).getTime()>Date.now()+300000){toast('Revisa fecha, hora y nombres de la devolución.','err');return;}
  const obra=OBRA.id,ventana=ctrlVentana();
  markWrite();const {error,actual}=await guardarCambio(CTRL_TABLAS.st7,id,{devuelto_en:fecha,devuelto_a:a,devuelto_por:por},null,{que:'la entrega',filtro:q=>q.eq('obra_id',obra).is('devuelto_en',null)});
  if(error){toast(actual?.devuelto_en?`No se guardó: la entrega de este ST-7 ya estaba registrada (${st7Fecha(actual.devuelto_en)}, a ${actual.devuelto_a}). Vuelve a la lista para verla.`:ctrlFaltaScript(error),'err');return;}
  await ctrlAuditar('ST7','ENTREGA',{devuelto_en:fecha,devuelto_a:a},'ST7',id);toast('Devolución registrada. Imprime y firma el acuse actualizado.','ok');await ctrlTrasGuardar(ventana,openCtrlST7);
}
function openCtrlAvisosST7(id){
  const s=(window._CTRLST7||[]).find(x=>x.id===id);if(!s)return;
  modal(ctrlNav('📣 Avisos del accidente','openCtrlST7')+`<div class="m-body"><p>ST-7 ${esc(s.folio_st7)}. Capturar aquí no presenta avisos ante la autoridad: conserva los acuses oficiales por separado.</p>
    <div><label>Fecha y hora del aviso al IMSS</label><input id="st7-imss" type="datetime-local" ${s.aviso_imss_en?'disabled':''}></div>
    <div><label>Fecha y hora del aviso a STPS</label><input id="st7-stps" type="datetime-local" ${s.aviso_stps_en?'disabled':''}></div>
    <p class="fhint">IMSS: 24 h desde accidente en el centro de trabajo; fuera de él, al tener conocimiento. STPS: 72 h para aviso de accidente de trabajo. No hay plazo legal general encontrado para que el patrón devuelva el reverso del ST-7.</p></div>
    <div class="m-foot"><button class="btn" onclick="openCtrlST7()">Cancelar</button><button class="btn dark" onclick="unaVez(this,()=>ctrlGuardarAvisosST7('${id}'))">Guardar avisos capturados</button></div>`,'md');
}
async function ctrlGuardarAvisosST7(id){
  const s=(window._CTRLST7||[]).find(x=>x.id===id);if(!s)return;
  const up={};if(!s.aviso_imss_en&&$('st7-imss').value)up.aviso_imss_en=st7ISO('st7-imss');
  if(!s.aviso_stps_en&&$('st7-stps').value)up.aviso_stps_en=st7ISO('st7-stps');
  if(!Object.keys(up).length){toast('Captura al menos un aviso nuevo.','err');return;}
  if(Object.values(up).some(x=>!x||new Date(x).getTime()>Date.now()+300000)){toast('La fecha del aviso no puede ser futura.','err');return;}
  const obra=OBRA.id,ventana=ctrlVentana();
  markWrite();const {error}=await guardarCambio(CTRL_TABLAS.st7,id,up,null,{que:'el aviso',filtro:q=>Object.keys(up).reduce((x,k)=>x.is(k,null),q.eq('obra_id',obra))});
  if(error){toast(ctrlFaltaScript(error),'err');return;}
  await ctrlAuditar('ST7','AVISOS',up,'ST7',id);toast('Fechas registradas; verifica que tengas los acuses oficiales.','ok');await ctrlTrasGuardar(ventana,openCtrlST7);
}
async function ctrlSubirAcuseST7(id){
  const s=(window._CTRLST7||[]).find(x=>x.id===id),campo=$('st7-scan-'+id),file=campo?.files?.[0],ventana=ctrlVentana();if(!s||!s.devuelto_en||!file)return;
  let ruta;toast('Subiendo el acuse firmado…');
  try{
    ruta=await ctrlRutaArchivo(`${OBRA.id}/${s.trabajador_id}/${id}`,id,file);markWrite();
    await ctrlArchivarEn('st7-expedientes',ruta,file,CTRL_TABLAS.st7,id,'acuse_firmado_archivo');
  }catch(e){campo.value='';toast(e.message||e,'err');return;} // vacío: elegir otra vez el mismo archivo sí vuelve a intentarlo
  await ctrlAuditar('ST7','ACUSE_FIRMADO',{archivo:ruta},'ST7',id);toast('Acuse firmado archivado.','ok');await ctrlTrasGuardar(ventana,openCtrlST7);
}
async function ctrlVerAcuseST7(id){
  const s=(window._CTRLST7||[]).find(x=>x.id===id);if(!s?.acuse_firmado_archivo)return;
  const {data,error}=await sb.storage.from('st7-expedientes').createSignedUrl(s.acuse_firmado_archivo,60);
  if(error){toast(error.message,'err');return;}window.open(data.signedUrl,'_blank','noopener');
}
function ctrlImprimirAcuseST7(id){
  const s=(window._CTRLST7||[]).find(x=>x.id===id),w=WORKERS.find(x=>x.id===s?.trabajador_id);if(!s||!w)return;
  const codigo=empresaDeObra(OBRA),empresa=datosPatron(codigo),razon=razonSocialEmpresa(codigo),rp=rpDe(w),generado=st7Fecha(new Date());
  const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Acuse interno ST-7 ${esc(s.folio_st7)}</title><style>
    @page{size:letter portrait;margin:14mm}*{box-sizing:border-box}body{font:10pt Arial,sans-serif;color:#172033;margin:0}
    header{display:flex;align-items:center;border-bottom:2px solid #183b61;padding-bottom:5mm;gap:6mm}header img{width:28mm;height:18mm;object-fit:contain}header div{flex:1;text-align:right;font-size:8pt;line-height:1.4}header b{font-size:11pt;color:#183b61}
    h1{text-align:center;font-size:14pt;color:#183b61;margin:7mm 0 2mm}h2{font-size:10pt;color:#183b61;background:#e9eff7;padding:2mm;margin:7mm 0 3mm}
    p{margin:2mm 0;line-height:1.4}.grid{display:grid;grid-template-columns:1fr 1fr;gap:2mm 7mm}.dato{border-bottom:1px solid #d5dee8;padding:2mm 0}
    .firmas{display:grid;grid-template-columns:1fr 1fr;gap:10mm;margin-top:15mm}.firma{text-align:center;border-top:1px solid #172033;padding-top:2mm;font-size:8pt}
    .nota{margin-top:6mm;padding:3mm;border:1px solid #bbc9d9;font-size:8pt}.pie{margin-top:5mm;font-size:7pt;color:#536277}
    button{position:fixed;right:10px;top:10px;background:#183b61;color:white;border:0;padding:8px;border-radius:5px}@media print{button{display:none}}
    </style></head><body><button onclick="window.print()">Imprimir / Guardar PDF</button>
    ${avisoPatronHTML(codigo,['razon','rfc','domicilio'],empresa)}<header><img src="${logoEmpresa(codigo)}"><div><b>${esc(razon)}</b>${empresa.rfc?'<br>RFC '+esc(empresa.rfc):''}${empresa.domicilio?'<br>'+esc(empresa.domicilio):''}</div></header>
    <h1>ACUSE INTERNO DE RECEPCIÓN Y DEVOLUCIÓN · ST-7</h1><p style="text-align:center">Centro de trabajo: <b>${esc(OBRA.nombre)}</b> · Registro patronal: ${esc(rp||'Sin capturar: se captura en Sistema → Editar centro seleccionado')}</p>
    <div class="grid"><div class="dato"><b>Trabajador:</b> #${esc(w.no_trab??'—')} ${esc(fullName(w))}</div><div class="dato"><b>Folio ST-7:</b> ${esc(s.folio_st7)}</div><div class="dato"><b>Accidente referido:</b> ${st7Fecha(s.accidente_en)}</div><div class="dato"><b>Lugar:</b> ${s.accidente_en_centro===null?'No determinado':s.accidente_en_centro?'Centro de trabajo':'Fuera del centro'}</div></div>
    <h2>1. RECEPCIÓN DEL FORMATO EN LA EMPRESA</h2><p>Fecha y hora efectiva de recepción: <b>${st7Fecha(s.recibido_en)}</b></p><p>Entregado por: ${esc(s.recibido_de)} · Recibido por: ${esc(s.recibido_por)}</p><p>Capturado en la plataforma: ${st7Fecha(s.registrado_en)}. La firma acredita la entrega física indicada; la captura digital por sí sola no la sustituye.</p>
    <div class="firmas"><div class="firma">Firma de quien entrega el ST-7<br>${esc(s.recibido_de)}</div><div class="firma">Firma de quien recibe por la empresa<br>${esc(s.recibido_por)}</div></div>
    <h2>2. DEVOLUCIÓN DEL ST-7 CONTESTADO AL TRABAJADOR</h2>${s.devuelto_en?`<p>Fecha y hora efectiva de devolución: <b>${st7Fecha(s.devuelto_en)}</b></p><p>Entregado a: ${esc(s.devuelto_a)} · Entregado por: ${esc(s.devuelto_por)}</p><p>Capturado en la plataforma: ${st7Fecha(s.devolucion_registrada_en)}</p>`:'<p>Fecha y hora efectiva de devolución: __________________________ &nbsp; Entregado a: __________________________</p>'}
    <div class="firmas"><div class="firma">Firma y nombre de quien recibe el ST-7 contestado<br>${esc(s.devuelto_a||'')}</div><div class="firma">Firma de quien entrega por la empresa<br>${esc(s.devuelto_por||'')}</div></div>
    <div class="nota"><b>Alcance:</b> Acuse administrativo interno de recepción y devolución. No sustituye el formato ST-7 del IMSS, su calificación, ni el acuse oficial de avisos al IMSS o a la STPS. No implica aceptación ni rechazo de un riesgo de trabajo. Conservar dos tantos firmados y archivar la copia digital.</div>
    <div class="pie">Folio interno: ${esc(s.id)} · Generado: ${generado} · Fundamento operativo: LSS art. 51; Reglamento de Prestaciones Médicas del IMSS arts. 22–24; LFT art. 504, fr. V. Los avisos oficiales se acreditan por separado.</div>
    <script>window.onload=()=>setTimeout(()=>window.print(),450)<\/script></body></html>`;
  const win=window.open('','_blank');if(!win){toast('Permite ventanas emergentes para imprimir el acuse.','err');return;}
  win.document.write(html);win.document.close();ctrlAuditar('ST7','IMPRIMIR_ACUSE',{folio:s.folio_st7},'ST7',id);
}
function openCtrlGuiaST7(){
  modal(ctrlNav('📋 ST-7 · plazos y evidencia','openCtrlST7')+`<div class="m-body" style="line-height:1.55">
    <p><b>1.</b> Registra el momento real en que la empresa recibió el ST-7 y quién lo entregó. Imprime el acuse interno en dos tantos y recaba las dos firmas de recepción.</p>
    <p><b>2.</b> Completa el reverso del ST-7 oficial con los hechos que constan, sin diagnosticar ni calificar el riesgo. Registra la hora real de devolución al trabajador; imprime de nuevo el acuse y firma la segunda sección. Archiva el escaneo firmado.</p>
    <p><b>3.</b> Registra por separado los avisos y conserva sus acuses oficiales: accidente en el centro de trabajo, aviso escrito al IMSS dentro de <b>24 horas del evento</b> (art. 22 del Reglamento de Prestaciones Médicas); accidente de trabajo, aviso a STPS dentro de <b>72 horas</b> (art. 504, fr. V, LFT). Fuera del centro, el aviso al IMSS procede al conocer el accidente.</p>
    <p><b>Plazo de devolución del ST-7:</b> no se identificó en estas fuentes un plazo legal general de 24 o 72 horas para que el patrón conteste el reverso. Se propone <b>24 horas desde recepción como meta interna</b>, sin presentarla como ley. El IMSS permite que el trámite continúe aun si el patrón no lo llena.</p>
    <p style="font-size:11px"><a target="_blank" rel="noopener" href="https://www.imss.gob.mx/tramites/imss03008">Trámite ST-7 IMSS</a> · <a target="_blank" rel="noopener" href="https://www.imss.gob.mx/sites/all/statics/pdf/reglamentos/4045_RPMIMSS.pdf">Reglamento IMSS</a> · <a target="_blank" rel="noopener" href="https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf">LFT</a></p>
    <p class="fhint">Este acuse no tiene sello de autoridad. Si falta una firma, su fuerza probatoria es limitada; documenta la negativa o imposibilidad por medios adicionales y consulta al área jurídica.</p></div>`,'lg');
}
/* ---------- Movimientos afiliatorios (altas, reingresos, bajas y cambios de salario) ----------
   La lista vive en 35 (openCtrlMovimientos). Aquí se detectan, se presentan juntos con un folio, se reflejan en la ficha
   y se cierran cuando se importa su acuse. Con el movimiento avisado al IMSS no se inventa ningún acuse. */
const CTRL_DIAS_MOV=60;
const CTRL_MOV_TEXTO={ALTA:'Alta',REINGRESO:'Reingreso',BAJA:'Baja',MODIFICACION_SALARIO:'Cambio de salario',INCAPACIDAD:'Incapacidad'};
const CTRL_MOV_FICHA={ALTA:'ALTA',REINGRESO:'ALTA',BAJA:'BAJA',MODIFICACION_SALARIO:'MODIFICACION'};
const CTRL_MOV_ABIERTOS=['PENDIENTE','PREPARADO','RECHAZADO'];
function ctrlDiasEntre(a,b){return Math.abs(Math.round((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/86400000));}
function ctrlListaMovimientos(a,editar){
  const todos=!!window._CTRLMOV_TODOS,vivos=a.filter(x=>!['ACEPTADO','CANCELADO'].includes(x.estado)).sort((x,y)=>String(x.fecha_limite_legal).localeCompare(String(y.fecha_limite_legal)));
  const ver=todos?a:vivos,porPresentar=vivos.filter(x=>CTRL_MOV_ABIERTOS.includes(x.estado)),vencidos=porPresentar.filter(x=>x.fecha_limite_legal<today()).length,faltan=ctrlMovimientosDeFichas(a).filter(x=>x.marcar).length,corte=retSumarDias(today(),-CTRL_DIAS_MOV),acuses=indiceAcusesIMSS(DOCSX),
    antiguas=WORKERS.filter(w=>altaImssPendiente(w,acuses)&&fechaAcuseISO(w.fecha_reingreso||w.fecha_alta)<corte&&!a.some(x=>x.trabajador_id===w.id&&['ALTA','REINGRESO'].includes(x.tipo)&&x.estado!=='CANCELADO')).length;
  const boton=(texto,accion,clase='btn')=>`<button class="${clase}" style="padding:4px 9px;margin-right:5px" onclick="${/^openCtrl/.test(accion)?accion:`unaVez(this,()=>${accion})`}">${texto}</button>`;
  // La ficha ya lo da por presentado pero aquí falta el folio: se dice, para no presentarlo dos veces.
  const enFicha=x=>{const w=WORKERS.find(y=>y.id===x.trabajador_id),b=CTRL_MOV_FICHA[x.tipo];return CTRL_MOV_ABIERTOS.includes(x.estado)&&b&&[b+' PRESENTADA',b+' CON ACUSE'].includes(w?.movimiento_imss)&&fechaAcuseISO(w.fecha_mov_imss)===String(x.fecha_efectiva).slice(0,10)?'<br><small style="color:var(--amber)">En su ficha ya está como presentado: captura aquí su folio.</small>':'';};
  const acciones=x=>(!editar?'':CTRL_MOV_ABIERTOS.includes(x.estado)?boton('Presentar',`openCtrlPresentarMov(['${x.id}'])`,'btn dark')+(x.estado==='PENDIENTE'?boton('Preparado',`ctrlMovEstado('${x.id}','PREPARADO')`):'')+boton('No aplica',`ctrlDescartarMov('${x.id}')`)
    :x.estado==='PRESENTADO'?boton('Aceptado',`ctrlMovEstado('${x.id}','ACEPTADO')`,'btn dark')+boton('Rechazado',`ctrlMovEstado('${x.id}','RECHAZADO')`):x.estado==='CANCELADO'?boton('Reabrir',`ctrlMovEstado('${x.id}','PENDIENTE')`):'')
    +(editar&&!['PENDIENTE','CANCELADO'].includes(x.estado)?boton('Corregir…',`openCtrlCorregirMov('${x.id}')`):'');
  return `${editar&&faltan?`<p role="alert" style="background:var(--amber-bg);border-radius:8px;padding:9px 12px;margin-top:10px;font-size:12.5px">⚠ Faltan en esta lista <b>${faltan}</b> alta(s), reingreso(s) o baja(s) de los últimos ${CTRL_DIAS_MOV} días sin acuse. <button class="btn" style="padding:3px 9px" onclick="ctrlSincronizarMovimientos()">Revisarlos</button></p>`:''}
    ${editar&&antiguas?`<p class="fhint">Además, ${antiguas} alta(s) o reingreso(s) con más de ${CTRL_DIAS_MOV} días siguen sin presentar en su ficha. Agrégalas con «Registrar» o revísalas una por una desde la campana con «Abrir ficha».</p>`:''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px"><b>${porPresentar.length} por presentar${vencidos?` · <span style="color:var(--red)">${vencidos} fuera de plazo</span>`:''} · ${vivos.length-porPresentar.length} en espera de respuesta</b>
      <button class="btn" style="margin-left:auto" onclick="window._CTRLMOV_TODOS=!window._CTRLMOV_TODOS;openCtrlMovimientos()">${todos?'Ver sólo lo pendiente':`Ver también lo aceptado (${a.length-vivos.length})`}</button></div>
    ${editar&&ver.some(x=>vivos.includes(x))?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn" onclick="document.querySelectorAll('[data-cmv]').forEach(x=>x.checked=true)">Marcar todos</button>${porPresentar.length?'<button class="btn dark" onclick="openCtrlPresentarMov(ctrlMovMarcados())">Presentar los marcados con un folio</button>':''}${vivos.length>porPresentar.length?'<button class="btn" onclick="unaVez(this,ctrlAceptarMarcados)">Aceptar los marcados</button>':''}</div>`:''}
    ${ctrlTabla(['','Trabajador','Movimiento','Efectiva','Proceso interno','Límite legal','Canales','Estado','Acción'],ver.map(x=>`<tr><td>${editar&&vivos.includes(x)?`<input type="checkbox" data-cmv="${x.id}" style="width:auto" aria-label="Marcar a ${esc(x.trabajador_nombre)}">`:''}</td><td style="white-space:normal;min-width:200px">#${x.trabajador_numero??'—'} ${esc(x.trabajador_nombre)}${x.observaciones&&x.observaciones!=='DETECTADO DESDE LA FICHA DEL TRABAJADOR'?`<br><small style="color:var(--mut)">${esc(x.observaciones)}</small>`:''}${enFicha(x)}</td><td>${CTRL_MOV_TEXTO[x.tipo]||esc(x.tipo)}</td><td>${fmtD(x.fecha_efectiva)}</td><td>${fmtD(x.fecha_proceso_interno)}</td><td style="color:${CTRL_MOV_ABIERTOS.includes(x.estado)&&x.fecha_limite_legal<today()?'var(--red)':''}">${fmtD(x.fecha_limite_legal)}</td><td style="white-space:normal">${esc((x.canales||[]).join(' · '))}</td><td style="white-space:normal;min-width:110px">${ctrlEstado(x.estado)}${x.folio?`<br><small>${esc(x.folio)}</small>`:''}</td><td style="white-space:nowrap">${acciones(x)}</td></tr>`),todos||!a.length?'Sin movimientos registrados.':'Nada pendiente: todos los movimientos registrados están aceptados.')}`;
}
/* Altas, reingresos y bajas de las fichas que no están en la lista. Lo que ya tiene su acuse archivado no se propone;
   lo que la ficha da por presentado se muestra sin marcar. */
function ctrlMovimientosDeFichas(ya,desde=retSumarDias(today(),-CTRL_DIAS_MOV),hasta=[semRange(semObra())[1],today()].sort().pop()){
  const existe=new Set((ya||[]).map(x=>[x.trabajador_id,x.tipo,String(x.fecha_efectiva).slice(0,10)].join('|'))),indice=indiceAcusesIMSS(DOCSX),lista=[];
  WORKERS.forEach(w=>[['ALTA',w.fecha_alta],['REINGRESO',w.fecha_reingreso],['BAJA',w.fecha_baja]].forEach(([tipo,v])=>{
    const f=fechaAcuseISO(v);if(!f||f<desde||f>hasta||existe.has([w.id,tipo,f].join('|')))return;
    const baja=tipo==='BAJA',actual=baja||f===[fechaAcuseISO(w.fecha_alta),fechaAcuseISO(w.fecha_reingreso)].sort().pop(),estado=actual?estadoAcuseIMSS(w,baja?'BAJA':'ALTA',indice):{};
    const subtipos=baja?['BAJA']:['ALTA','REINGRESO'];
    if(estado.ok||(indice.get(w.id)||[]).some(d=>subtipos.includes(String(d.subtipo||'').trim().toUpperCase())&&fechaAcuseISO(d.fecha_doc)&&ctrlDiasEntre(fechaAcuseISO(d.fecha_doc),f)<=3))return;
    lista.push({w,tipo,fecha:f,solicitud:f,marcar:!estado.presentada,nota:estado.presentada?'La ficha dice que ya se presentó: márcalo sólo si quieres llevar aquí su acuse.':''});
  }));
  return lista;
}
/* Sólo los cambios de SD o SDI se avisan al IMSS; el sueldo semanal solo, no. */
async function ctrlCambiosSalarioIMSS(desde){
  const {data,error}=await fetchAllRows(()=>sb.from('historial').select(HIST_SALARIO).eq('accion','MODIFICACION').eq('obra_id',OBRA.id).gte('fecha',desde+'T06:00:00Z').order('fecha',{ascending:false}));
  return {data:(data||[]).map(histSalarioFila).filter(histCambiaSBC),error};
}
function ctrlMovimientosDeSalario(ya,cambios,docs){
  const existe=new Set((ya||[]).filter(x=>x.tipo==='MODIFICACION_SALARIO').map(x=>x.trabajador_id+'|'+String(x.fecha_solicitud).slice(0,10))),conAcuse=acusesPorCambio(cambios,docs,WORKERS),vistos=new Set(),lista=[];
  cambios.forEach(h=>{ // del más reciente al más antiguo: un aviso por persona y día
    const w=WORKERS.find(x=>x.id===h.trabajador_id),fecha=fechaMexico(h.fecha),k=h.trabajador_id+'|'+fecha;
    if(!w||w.estatus==='BAJA'||vistos.has(k)||existe.has(k)||conAcuse.has(h.id))return;vistos.add(k);
    const ingreso=[fechaAcuseISO(w.fecha_alta),fechaAcuseISO(w.fecha_reingreso)].sort().pop()||'',alIngreso=ingreso&&fecha<=retSumarDias(ingreso,7);
    const sdi=v=>Number(v)>0?'$'+money(v):'sin dato',sinSdi=!(Number(h.datos_antes.sdi)>0&&Number(h.datos_despues.sdi)>0);
    lista.push({w,tipo:'MODIFICACION_SALARIO',fecha,solicitud:fecha,editable:true,marcar:!alIngreso&&!sinSdi,cambio:`SDI ${sdi(h.datos_antes.sdi)} → ${sdi(h.datos_despues.sdi)}`,
      nota:sinSdi?'Falta el SDI de antes o el nuevo: revisa su ficha antes de presentarlo.':alIngreso?'Se capturó junto con su ingreso: márcalo sólo si no fue una corrección.':''});
  });
  return lista;
}
async function ctrlSincronizarMovimientos(){
  if(!exigeEdicion())return;
  const obra=OBRA.id,desde=retSumarDias(today(),-CTRL_DIAS_MOV);
  toast('Buscando altas, reingresos, bajas y cambios de salario…');
  const [{data:ya,error},sal]=await Promise.all([ctrlLeer(CTRL_TABLAS.mov),ctrlCambiosSalarioIMSS(desde)]);
  if(OBRA?.id!==obra)return;
  if(error){toast(ctrlFaltaScript(error),'err');return;}
  // Cada renglón lleva su id desde que se detecta: agregarlo otra vez tras un corte no crea otro movimiento.
  const lista=[...ctrlMovimientosDeFichas(ya,desde),...ctrlMovimientosDeSalario(ya,sal.data,DOCSX)].sort((a,b)=>a.fecha.localeCompare(b.fecha)).map(x=>({...x,id:_uuid()}));
  window._CTRLMOV_DET=lista;
  if(!lista.length&&!sal.error){toast(`Nada nuevo: las altas, reingresos, bajas y cambios de salario de los últimos ${CTRL_DIAS_MOV} días ya están en la lista o ya tienen su acuse.`,'ok');return;}
  modal(ctrlNav('↻ Movimientos detectados','openCtrlMovimientos')+`<div class="m-body"><p class="fhint">Salen de las fichas y del historial de salarios, del ${fmtD(desde)} a hoy. Los que ya tienen su acuse archivado no aparecen.</p>
    ${sal.error?`<p role="alert" class="status warning">⚠ No se pudieron leer los cambios de salario: ${esc(typeof textoError==='function'?textoError(sal.error):sal.error.message)}. Vuelve a intentarlo antes de darlo por completo.</p>`:''}
    ${ctrlTablaDetectados(lista,x=>x.marcar,'Nada nuevo por agregar.')}
    ${lista.some(x=>!x.marcar)?`<details style="margin-top:12px"><summary>${lista.filter(x=>!x.marcar).length} más, sin marcar: la ficha ya los da por presentados o parecen correcciones</summary>${ctrlTablaDetectados(lista,x=>!x.marcar,'')}</details>`:''}</div>
    <div class="m-foot"><button class="btn" onclick="openCtrlMovimientos()">Cancelar</button><button class="btn dark" id="cmd-ok" onclick="unaVez(this,ctrlAgregarDetectados)">Agregar los marcados</button></div>`,'lg');
}
function ctrlTablaDetectados(lista,cual,vacio){
  return ctrlTabla(['','Trabajador','Movimiento','Fecha efectiva','Límite legal'],lista.map((x,i)=>cual(x)?`<tr><td><input type="checkbox" data-cmd="${i}" style="width:auto" ${x.marcar?'checked':''} aria-label="Agregar a ${esc(fullName(x.w))}"></td><td>#${x.w.no_trab??'—'} ${esc(fullName(x.w))}${x.nota?`<br><small style="color:var(--amber)">${x.nota}</small>`:''}</td><td>${CTRL_MOV_TEXTO[x.tipo]}${x.cambio?`<br><small>${x.cambio}</small>`:''}</td><td>${x.editable?`<input type="date" id="cmd-f${i}" value="${x.fecha}" onchange="ctrlLimiteDetectado(${i})" aria-label="Fecha efectiva"><small style="display:block;color:var(--mut)">capturado ese día: corrige si el sueldo rige desde otra fecha</small>`:fmtD(x.fecha)}</td><td id="cmd-l${i}">${fmtD(ctrlHabiles(x.fecha))}</td></tr>`:'').filter(Boolean),vacio);
}
function ctrlLimiteDetectado(i){const f=$('cmd-f'+i)?.value;if(f&&$('cmd-l'+i))$('cmd-l'+i).textContent=fmtD(ctrlHabiles(f));}
async function ctrlAgregarDetectados(){
  const ins=[],obra=OBRA.id,ventana=ctrlVentana();
  for(const el of document.querySelectorAll('[data-cmd]')){
    if(!el.checked)continue;
    const x=(window._CTRLMOV_DET||[])[Number(el.dataset.cmd)],fecha=x.editable?$('cmd-f'+el.dataset.cmd).value:x.fecha;
    if(!fecha){toast('Falta la fecha efectiva de '+fullName(x.w)+'.','err');return;}
    ins.push({id:x.id,obra_id:obra,trabajador_id:x.w.id,trabajador_numero:x.w.no_trab,trabajador_nombre:fullName(x.w),tipo:x.tipo,fecha_solicitud:x.solicitud,fecha_efectiva:fecha,fecha_proceso_interno:ctrlLunes(fecha),fecha_limite_legal:ctrlHabiles(fecha),
      canales:['IMSS','IDSE','SUA','NOI'].concat(DESC.some(d=>d.trabajador_id===x.w.id&&d.tipo==='INFONAVIT'&&d.activo)?['INFONAVIT']:[]),observaciones:x.cambio||'DETECTADO DESDE LA FICHA DEL TRABAJADOR',creado_por_email:USER.email||''});
  }
  if(!ins.length){toast('Marca por lo menos un movimiento.','err');return;}
  // Se relee la lista: lo que ya llegó en un intento anterior, o agregó otra persona, no se agrega otra vez.
  const clave=x=>[x.trabajador_id,x.tipo,String(x.tipo==='MODIFICACION_SALARIO'?x.fecha_solicitud:x.fecha_efectiva).slice(0,10)].join('|'),{data:ya,error:eYa}=await ctrlLeer(CTRL_TABLAS.mov);
  if(eYa){toast(ctrlFaltaScript(eYa),'err');return;}
  const mios=new Set((ya||[]).map(x=>x.id)),hay=new Set((ya||[]).map(clave)),faltan=ins.filter(x=>!mios.has(x.id)&&!hay.has(clave(x))),previos=ins.filter(x=>mios.has(x.id)).length;
  if(faltan.length){
    markWrite();const {error}=await sb.from(CTRL_TABLAS.mov).insert(faltan).then(x=>x,e=>({error:e}));
    if(error&&!sinRespuesta(error)){toast(ctrlFaltaScript(error),'err');return;}
    if(error){
      const l=await sb.from(CTRL_TABLAS.mov).select('id').in('id',faltan.map(x=>x.id)).then(x=>x,e=>({error:e}));
      if(l.error||(l.data||[]).length<faltan.length){toast(l.error?avisoDudoso('la lista'):'No se agregaron porque se cortó la conexión. Vuelve a intentarlo: no se van a repetir.','err');return;}
    }
  }
  const listos=previos+faltan.length,ajenos=ins.length-listos;
  if(listos)await ctrlAuditar('SEGURIDAD_SOCIAL','SINCRONIZAR',{dias:CTRL_DIAS_MOV,registros:listos});
  toast((listos?listos+' movimiento(s) agregado(s).':'')+(ajenos?`${listos?' ':''}${ajenos} ya ${ajenos>1?'estaban':'estaba'} en la lista: otra persona ${ajenos>1?'los':'lo'} agregó.`:''),'ok');
  if(OBRA?.id===obra)await ctrlTrasGuardar(ventana,openCtrlMovimientos);
}
function ctrlMovMarcados(){return [...document.querySelectorAll('[data-cmv]')].filter(x=>x.checked).map(x=>x.dataset.cmv);}
function openCtrlPresentarMov(ids){
  const movs=(window._CTRLMOV||[]).filter(x=>ids.includes(x.id)&&CTRL_MOV_ABIERTOS.includes(x.estado));
  if(!movs.length){toast('Marca por lo menos un movimiento por presentar.','err');return;}
  window._CTRLMOV_PRES=movs.map(x=>x.id);
  modal(ctrlNav('📨 Registrar presentación','openCtrlMovimientos')+`<div class="m-body"><p><b>${movs.length} movimiento(s):</b> ${movs.map(x=>esc(x.trabajador_nombre)+' ('+(CTRL_MOV_TEXTO[x.tipo]||x.tipo).toLowerCase()+', '+fmtD(x.fecha_efectiva)+')').join(' · ')}</p>
    <div style="margin-top:10px"><label for="cmp-folio">Folio o número de lote *</label><input id="cmp-folio" placeholder="Folio IDSE / IMSS / SUA"></div><div style="margin-top:10px"><label for="cmp-url">Enlace de evidencia (opcional)</label><input id="cmp-url" placeholder="https://..."></div>
    <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="cmp-acep" style="width:auto"> El IMSS ya los aceptó</label><p class="fhint">Si tienes el PDF, mejor impórtalo en IMSS / INFONAVIT → Importar acuses IMSS: los acepta solo, con su folio y su lote.</p></div>
  <div class="m-foot"><button class="btn" onclick="openCtrlMovimientos()">Cancelar</button><button class="btn dark" onclick="unaVez(this,ctrlPresentarMov)">Guardar presentación</button></div>`,'md');
}
async function ctrlPresentarMov(){
  const f=$('cmp-folio').value.trim(),u=$('cmp-url').value.trim(),ventana=ctrlVentana();if(!f&&!u){toast('Captura folio o evidencia.','err');return;}
  if(await ctrlMoverMovimientos(window._CTRLMOV_PRES||[],$('cmp-acep').checked?'ACEPTADO':'PRESENTADO',{folio:f||null,evidencia_url:u||null,presentado_en:new Date().toISOString()}))await ctrlTrasGuardar(ventana,openCtrlMovimientos);
}
async function ctrlAceptarMarcados(){
  const marcados=ctrlMovMarcados(),ids=(window._CTRLMOV||[]).filter(x=>marcados.includes(x.id)&&x.estado==='PRESENTADO').map(x=>x.id),ventana=ctrlVentana();
  if(!ids.length){toast('Marca movimientos ya presentados: los demás primero se presentan con su folio.','err');return;}
  if(await ctrlMoverMovimientos(ids,'ACEPTADO'))await ctrlTrasGuardar(ventana,openCtrlMovimientos);
}
async function ctrlDescartarMov(id){
  const ventana=ctrlVentana();
  if(!confirm('¿Quitar este movimiento de los pendientes? Úsalo cuando no hay nada que avisar al IMSS. Queda en la lista como cancelado y lo puedes reabrir.'))return;
  if(await ctrlMoverMovimientos([id],'CANCELADO'))await ctrlTrasGuardar(ventana,openCtrlMovimientos);
}
/* Mueve sólo lo que sigue como se vio en la lista: si otra persona ya lo presentó, lo aceptó o lo canceló, su paso y su folio se
   respetan y se dice cómo quedó. Devuelve true cuando la lista debe volver a leerse. */
async function ctrlMoverMovimientos(ids,estado,extra={}){
  if(!exigeEdicion())return false;
  const obra=OBRA.id,movs=(window._CTRLMOV||[]).filter(x=>ids.includes(x.id)),{presentado_en,...datos}={...extra,estado};if(!movs.length)return false;
  markWrite();const {data,error}=await sb.from(CTRL_TABLAS.mov).update({estado,...extra,updated_at:new Date().toISOString()}).in('id',movs.map(x=>x.id)).in('estado',[...new Set(movs.map(x=>x.estado))]).eq('obra_id',obra).select('id').then(x=>x,e=>({error:e}));
  if(error&&!sinRespuesta(error)){toast(ctrlFaltaScript(error),'err');return false;}
  const listos=new Set((data||[]).map(x=>x.id)),visto=x=>movs.find(m=>m.id===x.id).estado;let otros=[];
  if(listos.size<movs.length){ // otra persona los movió, o el cambio llegó y sólo se perdió la respuesta: manda lo que está guardado
    const l=await sb.from(CTRL_TABLAS.mov).select('*').in('id',movs.filter(x=>!listos.has(x.id)).map(x=>x.id)).then(x=>x,e=>({error:e}));
    if(l.error&&error){toast(avisoDudoso('el cambio'),'err');return false;}
    for(const x of l.data||[])if(mismoDato(x,datos))listos.add(x.id);else otros.push(x);
    if(error&&!listos.size&&otros.every(x=>x.estado===visto(x))){toast('No se guardó porque se cortó la conexión. Vuelve a intentarlo.','err');return false;}
    otros=otros.filter(x=>x.estado!==visto(x)); // con el mismo estado no fue otra persona: el servidor no dejó cambiarlo
  }
  /* Presentar desde el Centro de control y marcarlo en la ficha son el mismo hecho: se reflejan los dos. El acuse NO se
     simula: el expediente lo sigue pidiendo hasta que se importe el PDF. */
  const avisos=listos.size&&['PRESENTADO','ACEPTADO'].includes(estado)?await ctrlFichaPresentada(movs.filter(m=>listos.has(m.id))):[];
  if(listos.size)await ctrlAuditar('SEGURIDAD_SOCIAL','CAMBIAR_ESTADO',{estado,...extra,movimientos:listos.size},'MOVIMIENTO',ids.length===1?ids[0]:undefined);
  if(listos.size<movs.length)avisos.unshift((listos.size?`Se guardaron ${listos.size} de ${movs.length}. `:'No se guardó. ')+(otros.length?`Otra persona ya cambió ${otros.length>1?'los demás':listos.size?'el otro':'este movimiento'}: `+otros.slice(0,5).map(x=>`${x.trabajador_nombre} ahora está ${String(x.estado).toLowerCase()}${x.folio?' con folio '+x.folio:''}`).join('; ')+(otros.length>5?` y ${otros.length-5} más`:'')+'.':'Actualiza la lista y revisa: el movimiento cambió o tu usuario no puede modificarlo.'));
  toast(avisos.join(' ')||`${listos.size>1?listos.size+' movimientos':'Movimiento'}: ${estado.toLowerCase()}.`,avisos.length?'err':'ok');return true;
}
async function ctrlFichaPresentada(movs){
  const avisos=[];
  for(const m of movs.slice().sort((a,b)=>String(a.fecha_efectiva).localeCompare(String(b.fecha_efectiva)))){
    const base=CTRL_MOV_FICHA[m.tipo],w=WORKERS.find(x=>x.id===m.trabajador_id),fecha=String(m.fecha_efectiva).slice(0,10),previa=fechaAcuseISO(w?.fecha_mov_imss);
    // La ficha guarda el último movimiento: no se regresa a uno anterior ni se quita un acuse ya importado.
    if(!base||!w||previa>fecha||previa===fecha&&w.movimiento_imss===base+' CON ACUSE')continue;
    const cambio={movimiento_imss:base+' PRESENTADA',fecha_mov_imss:fecha};if(w.movimiento_imss===cambio.movimiento_imss&&previa===fecha)continue;
    const fallo=await guardadoSinConfirmar(sb.from('trabajadores').update({...cambio,actualizado_por:USER.email}).eq('id',w.id).eq('obra_id',OBRA.id));
    if(fallo)avisos.push('La presentación se guardó, pero la ficha de '+fullName(w)+' no se actualizó: '+fallo);else Object.assign(w,cambio);
  }
  renderTable();return avisos;
}
/* Acuse importado: el movimiento de esa persona, tipo y fecha queda aceptado con su folio y su lote. */
async function ctrlCerrarMovimientoAcuse(w,subtipo,fecha,acuse){
  const salario=subtipo==='MODIFICACION SALARIAL',tipos=subtipo==='BAJA'?['BAJA']:salario?['MODIFICACION_SALARIO']:['ALTA','REINGRESO'];
  const {data,error}=await sb.from(CTRL_TABLAS.mov).select('id,fecha_efectiva,observaciones').eq('trabajador_id',w.id).in('tipo',tipos).in('estado',[...CTRL_MOV_ABIERTOS,'PRESENTADO']);
  if(error)return {cerrados:0,error:(typeof textoError==='function'?textoError(error):error.message)};
  // El acuse puede traer el lunes de proceso (o la fecha en que rige el salario): se toma el movimiento más cercano.
  const m=(data||[]).map(x=>({...x,dias:ctrlDiasEntre(String(x.fecha_efectiva).slice(0,10),fecha)})).filter(x=>x.dias<=(salario?31:3)).sort((a,b)=>a.dias-b.dias)[0];
  if(!m)return {cerrados:0,error:''};
  const folio=[acuse?.folio,acuse?.lote?'Lote '+acuse.lote:''].filter(Boolean).join(' · ')||'Acuse archivado en el expediente';
  const obs=[m.observaciones,m.dias?'El acuse tiene fecha '+fmtD(fecha):''].filter(Boolean).join(' · ');
  const {error:fallo}=await guardarCambio(CTRL_TABLAS.mov,m.id,{estado:'ACEPTADO',folio,observaciones:obs,updated_at:new Date().toISOString()},null,{que:'el movimiento'});
  return {cerrados:fallo?0:1,error:fallo?textoError(fallo):''};
}
/* Para la campana: bajas de los últimos 60 días que no están presentadas ni tienen acuse. */
function bajaImssPendiente(w,indice){
  const f=fechaAcuseISO(w?.fecha_baja);if(w?.estatus!=='BAJA'||!f||f<retSumarDias(today(),-CTRL_DIAS_MOV)||f>today())return false;
  const e=estadoAcuseIMSS(w,'BAJA',indice);return !e.presentada&&!e.porCotejar;
}
async function ctrlExportar(titulo,headers,data,nombre,modulo){
  if(!data.length){toast('No hay información para exportar.','err');return;}
  const rows=[[titulo+' — '+OBRA.nombre],[razonSocialEmpresa(empresaDeObra(OBRA))+' · Generado '+new Date().toLocaleString('es-MX')],headers,...data],styles=[ST.title,ST.sub,ST.head,...data.map(()=>headers.map((_,i)=>/MONTO|NETO|REAL|PRESUP|NÓMINA|PREVISIÓN|RETENCIÓN|FINIQUITO|DIFERENCIA/i.test(headers[i])?ST.money:ST.cell))];
  const ws=buildSheet(rows,styles,headers.map(h=>Math.max(12,Math.min(34,h.length+5))),[{s:{r:0,c:0},e:{r:0,c:headers.length-1}},{s:{r:1,c:0},e:{r:1,c:headers.length-1}}],[{hpt:26},{hpt:20},{hpt:28}]);
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:2,c:0},e:{r:2+data.length,c:headers.length-1}})};
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,nombre.slice(0,31));wb.__empresaPorHoja={[nombre.slice(0,31)]:empresaDeObra(OBRA)};wb.__auditObraIds=[OBRA.id];
  await dl(wb,`${nombre}_${OBRA.nombre.replace(/[^A-ZÑ0-9]+/gi,'_')}_${today()}.xlsx`);await ctrlAuditar(modulo,'EXPORTAR_EXCEL',{filas:data.length,archivo:nombre});toast('Excel generado con razón social y logotipo.','ok');
}
function openManualControl(){
  ctrlAuditar('MANUAL','ABRIR');
  modal(ctrlNav('❔ Guía rápida del Centro de control')+`<div class="m-body" style="line-height:1.55">
    <div class="sect">1. Cierre, pagos y entrega de cheques</div><p>En “Cierre de nómina → Flujo integrado” prepara la fotografía, importa NOI y lee los recibos archivados. Con la conciliación NOI guardada ya puedes subir los comprobantes del banco, sin esperar la autorización ni el timbrado; después una persona con acceso total autoriza una versión fija, sin etapa de revisión, y se timbra. Las diferencias bloquean la autorización y la aplicación de pagos. Un cheque expedido cuenta como pago registrado aunque falte entregarlo; las reuniones controlan esa entrega aparte. Los pagos parciales muestran saldo y nunca duplican un mismo comprobante global e individual. El finiquito sale por cheque salvo excepción confirmada del administrador o sustitución exacta por la contadora autorizada. Reabrir requiere solicitud y aprobación, y conserva versiones y comprobantes. Las regularizaciones históricas se presentan antes de aplicar.</p><p><button class="btn" onclick="PLATINUM_FLOWS.manual()">? Guía del flujo integrado</button></p>
    <div class="sect">2. IMSS, IDSE y SUA</div><p>Usa “Detectar movimientos” cada semana: propone las altas, reingresos, bajas y cambios de salario de los últimos 60 días que falten. Al importar el acuse del IMSS, su movimiento queda aceptado con folio y lote. La fecha interna del lunes no cambia la fecha efectiva. Para marcar presentado debes guardar folio o evidencia; varios movimientos del mismo folio se presentan juntos.</p>
    <div class="sect">3. Expediente de cumplimiento</div><p>Captura SIROC, REPSE, contratos, opiniones positivas, pólizas y licencias. El semáforo depende de la vigencia y los días de alerta. “No aplica” debe usarse solo con justificación.</p>
    <div class="sect">4. Costos de obra</div><p>Captura presupuesto semanal y la carga patronal real tomada del SUA. Transferencias, cheques, previsión y finiquitos se leen de los módulos existentes. Compara siempre el real confirmado contra la proyección.</p>
    <div class="sect">5. Expediente único de incidentes e IMSS</div><p>Busca al trabajador en una sola lista: verás juntos sus incidentes, certificados, calendarios y ST-7, sin borrar ni mezclar documentos de fechas distintas. Registra hechos, testigos y acciones sin inferir diagnósticos. Captura el ramo y tipo exactos del certificado, fechas, folio y probable riesgo. Distribuye por semana los días pagados por la empresa y los certificados sin salario patronal; después pulsa “Aplicar a nómina”, o “Repartir y aplicar todo” para hacerlo con todas las semanas del certificado de una vez; nunca registres una incapacidad como falta injustificada. Valida el neto contra NOI. Sólo registra “Sí/No de trabajo” con dictamen del IMSS; conserva ST-2 si corresponde.</p>
    <div class="sect">6. Altas y bajas sin servicio</div><p>Registra por separado lo que muestra la base, las fechas efectivas en acuses IDSE y el escenario usado en NOI. Marca “sin servicio confirmado” sólo después de verificar que no hubo horas trabajadas. La marca no cambia fechas ni cancela prestaciones o cuotas automáticamente; conserva los acuses y revisa las obligaciones que correspondan.</p>
    <div class="sect">Fuentes oficiales de referencia</div><p style="font-size:11px"><a target="_blank" rel="noopener" href="https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf">Ley Federal del Trabajo</a> · <a target="_blank" rel="noopener" href="https://www.diputados.gob.mx/LeyesBiblio/pdf/LSS.pdf">Ley del Seguro Social</a> · <a target="_blank" rel="noopener" href="https://www.imss.gob.mx/node/1407">Movimientos afiliatorios / IDSE</a> · <a target="_blank" rel="noopener" href="https://www.imss.gob.mx/siroc/informacion">SIROC</a> · <a target="_blank" rel="noopener" href="https://www.imss.gob.mx/node/73917">SUA</a> · <a target="_blank" rel="noopener" href="https://portalmx.infonavit.org.mx/">INFONAVIT</a> · <a target="_blank" rel="noopener" href="https://asinom.stps.gob.mx/upload/file/Nom030.html">NOM-030-STPS-2009</a>.</p>
    <div style="padding:10px;background:var(--amber-bg);border-radius:8px;font-size:11px">Antes de presentar, confirma días inhábiles, criterios de la autoridad y versión vigente de los sistemas oficiales. Esta guía organiza evidencia y autorizaciones; no sustituye asesoría legal ni el acuse oficial.</div></div>`,'lg');
}

/* Condiciones anteriores del mismo crédito: no sustituir historia por el aviso recién confirmado. */
function infonavitCreditoAFecha(d,fecha){
  if(!d||!Array.isArray(d.infonavit_avisos_historial)||!d.infonavit_avisos_historial.length)return d;
  const iso=fecha instanceof Date?`${fecha.getFullYear()}-${String(fecha.getMonth()+1).padStart(2,'0')}-${String(fecha.getDate()).padStart(2,'0')}`:String(fecha||today()).slice(0,10);
  const cambios=d.infonavit_avisos_historial.slice().sort((a,b)=>a.desde.localeCompare(b.desde));
  const posterior=cambios.find(x=>iso<x.desde);
  return posterior?{...d,...posterior.antes,id:d.id}:d;
}

