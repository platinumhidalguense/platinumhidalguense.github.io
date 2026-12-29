/* ---------- baja / reactivar (con cheque de finiquito) ---------- */
function doReactivar(id){
  if(!puedeEditarTrabajador()){toast('Tu usuario sólo puede consultar.','err');return;}
  // La lista abre sin sueldo, cuenta ni créditos: antes de mostrar con qué datos vuelve se lee su ficha completa.
  const personal=window.PLATINUM_PERSONAL;
  if(!personal||typeof OBRA_CARGA_COMPLETA==='undefined'||OBRA_CARGA_COMPLETA)return dibujarReingreso(id);
  const c=personal.contexto(),origen=$('modals')?.firstElementChild;
  return personal.trabajador(id,c).then(async w=>{
    if(w)await personal.seccion('descuentos',w,c);
    if(w&&personal.vigente(c)&&$('modals')?.firstElementChild===origen)dibujarReingreso(id);
  }).catch(e=>{if(personal.vigente(c))toast(e.message,'err');});
}
function dibujarReingreso(id){
  const w=WORKERS.find(x=>x.id===id);
  if(!w||w.estatus!=='BAJA'){toast('Actualiza la ficha: el trabajador ya no está en baja.','err');return;}
  window._REINGRESO={id:w.id,obra_id:w.obra_id,updated_at:w.updated_at,baja:w.fecha_baja,alta:w.fecha_alta};
  modal(`<div class="m-head"><h2>Reingreso · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><label>Fecha efectiva de reingreso</label><input id="reingreso-fecha" type="date" required>
      <p class="fhint">Selecciona el día en que realmente reingresa, incluso si es una fecha futura. No se usará automáticamente la fecha de hoy. Se conservan el alta original, la baja anterior y sus comprobantes.</p>${reingresoDatos(w)}</div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cancelar</button><button class="btn dark" id="reingreso-guardar" onclick="saveReingreso()">Confirmar reingreso</button></div>`);
}
/* Con qué datos vuelve: puesto, sueldo, cuenta y créditos son los que tenía al salir. */
function reingresoDatos(w){
  const creditos=typeof DESC==='undefined'?[]:DESC.filter(d=>d.trabajador_id===w.id&&d.recurrente&&d.activo);
  const fila=(k,v)=>`<div class="kv"><b>${k}</b><span>${esc(v||'—')}</span></div>`,pesos=v=>typeof money==='function'?'$'+money(v):String(v??'');
  return `<h3 style="margin-top:14px">Vuelve con estos datos</h3>${fila('Puesto',w.puesto)}${fila('Contratista',w.contratista)}${fila('Salario diario',pesos(w.sd))}${fila('Neto del periodo',pesos(w.sal_semanal))}${fila('Cuenta',w.cuenta||w.clabe)}
    ${creditos.map(d=>fila(d.tipo+(d.numero_credito?' '+d.numero_credito:''),pesos(d.monto)+' · se volverá a descontar')).join('')}
    <p class="fhint">Si algo cambió, al terminar podrás corregirlo.${creditos.length?' Compara la cuota de sus créditos con el aviso vigente.':''}</p>`;
}
async function saveReingreso(){
  if(!puedeEditarTrabajador()){toast('Tu usuario sólo puede consultar.','err');return;}
  const r=window._REINGRESO,btn=$('reingreso-guardar'),fecha=$('reingreso-fecha')?.value||'';
  if(!r||!btn||btn.disabled)return;
  const d=new Date(fecha+'T12:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==fecha
    ||(r.baja&&fecha<=r.baja)||(r.alta&&fecha<r.alta)){
    toast('Selecciona una fecha válida, posterior a la última baja.','err');return;
  }
  if(!r.updated_at){toast('Actualiza la ficha antes de registrar el reingreso.','err');return;}
  if(!confirm('¿Confirmar el reingreso efectivo el '+fmtD(fecha)+'? Se conservarán el alta y la baja anteriores.'))return;
  const personal=window.PLATINUM_PERSONAL,c=personal?.contexto();
  return unaVez(btn,async()=>{
    markWrite();
    const {data,error,ajeno,repetido}=await guardarCaptura('trabajadores',r.id,{estatus:'ACTIVO',fecha_reingreso:fecha,monto_finiquito:null,actualizado_por:USER.email},r.updated_at,r.enviados||(r.enviados=[]),
      {que:'el reingreso',filtro:q=>r.enviados.length?q.eq('obra_id',r.obra_id):q.eq('obra_id',r.obra_id).eq('estatus','BAJA')});
    if(error){toast(ajeno?'No se pudo completar el reingreso: la ficha cambió desde que la abriste. Actualiza antes de intentar nuevamente.':motivoNoGuardado(error,'No se pudo completar el reingreso: '),'err');return;}
    if(personal&&!personal.vigente(c))return;
    if(personal&&data[0]?.obra_id===r.obra_id)personal.aplicarFila(data[0],c);
    if(window._REINGRESO===r)window._REINGRESO=null;
    const abierta=$('reingreso-guardar')===btn;if(abierta)closeModal();
    if(OBRA?.id===r.obra_id&&(!personal||!data[0]?.obra_id))await loadObraData(r.obra_id);
    refreshCounts();
    if(typeof siguientesPasos==='function'&&data[0]?.obra_id===OBRA?.id&&!$('modals')?.firstElementChild)siguientesPasos(data[0],{msg:(repetido?'El reingreso ya había quedado guardado. ':'')+'Reingresa el '+fmtD(fecha)+'.',reingreso:true});
    else if(abierta)toast(repetido?'El reingreso ya había quedado guardado.':'Reingreso registrado para '+fmtD(fecha)+'.','ok');
  });
}

/* ---------- historial ---------- */
const IGNORE_H=['updated_at','created_at','actualizado_por','creado_por','id'];
function consultaHistorialTrabajador(trabId,campos='*',consulta=sb.from('historial')){
  const q=consulta.select(campos);return trabId?q.eq('trabajador_id',trabId):q;
}
/* Los filtros se aplican en la base y se muestra por páginas: nunca se busca sólo sobre lo ya descargado. */
const HIST_PAGINA=50;
const HIST_DATOS={BANCO:['Cuenta, CLABE, banco o tarjeta',['cuenta','clabe','banco','num_tarjeta']],SUELDO:['Sueldo',['sd','sdi','sal_semanal']],
  PUESTO:['Centro, contratista, puesto o cuadrilla',['obra_id','contratista','puesto','id_cuadrilla']],FECHAS:['Fechas de ingreso, baja o reingreso',['fecha_alta','fecha_baja','fecha_reingreso']],
  IDENTIDAD:['Nombre, CURP, RFC o NSS',['primer_apellido','segundo_apellido','nombres','curp','rfc','nss']]};
const HIST_CLASES={ALTAS:'Altas',BAJAS:'Bajas y reingresos',FICHA:'Cambios en la ficha',DOCUMENTOS:'Documentos',CHEQUES:'Cheques',CREDITOS:'Créditos y descuentos',VACACIONES:'Vacaciones y primas',ACTAS:'Actas',ELIMINACIONES:'Eliminaciones'};
const filtroCampos=html=>'<div class="grid" data-sin-guardar style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end;margin-bottom:10px">'+html+'</div>';
const filtroCentros=(id,todos)=>'<div><label for="'+id+'">Centro</label><select id="'+id+'"><option value="">'+esc(todos)+'</option>'+OBRAS.map(o=>'<option value="'+esc(o.id)+'"'+(o.id===OBRA?.id?' selected':'')+'>'+esc(o.nombre)+'</option>').join('')+'</select></div>';
async function openHistorial(trabId,host=null){
  const w=trabId?WORKERS.find(x=>x.id===trabId):null;
  window._HIST=[];window._HISTTRAB=trabId||null;
  window._HISTQ={trabId:trabId||null,host,obra:OBRA?.id,uid:USER?.id,turno:typeof NAV_MENU_ACCION==='undefined'?null:NAV_MENU_ACCION,token:0,filtro:null,total:null,hayMas:false};
  const html=`
    <div class="m-head"><h2>🕘 Historial de cambios${trabId?' · '+esc(w?fullName(w):'trabajador'):''}</h2>
      ${host?'':'<button class="x" onclick="closeModal()" aria-label="Cerrar">×</button>'}</div>
    <div class="m-body"${host?' style="max-height:none;overflow:visible;padding:0"':''}>
      ${filtroCampos(`${trabId?'':'<div><label for="hist-persona">Persona</label><input id="hist-persona" placeholder="Nombre o número" onkeydown="if(event.key===\'Enter\')histBuscar()"></div>'+filtroCentros('hist-centro','Todos mis centros')}
        <div><label for="hist-desde">Del</label><input type="date" id="hist-desde"></div><div><label for="hist-hasta">Al</label><input type="date" id="hist-hasta"></div>
        <div><label for="hist-clase">Movimiento</label><select id="hist-clase"><option value="">Todos</option>${Object.entries(HIST_CLASES).map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')}</select></div>
        <div><label for="hist-dato">Dato que cambió</label><select id="hist-dato"><option value="">Cualquiera</option>${Object.entries(HIST_DATOS).map(([k,[t]])=>'<option value="'+k+'">'+t+'</option>').join('')}</select></div>
        <div><label for="hist-user">Usuario</label><input id="hist-user" placeholder="Correo de quien lo hizo" onkeydown="if(event.key==='Enter')histBuscar()"></div>
        <div><button class="btn dark" id="hist-buscar" onclick="histBuscar()">Buscar</button></div>`)}
      <p id="hist-cuenta" class="fhint" role="status" style="margin-bottom:8px"></p>
      <div id="hist-body"></div>
      <div style="text-align:center;margin-top:8px"><button class="btn" id="hist-mas" onclick="histBuscar(true)" hidden>Mostrar ${HIST_PAGINA} más</button></div></div>
    ${host?'':'<div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>'}`;
  if(host)host.innerHTML=html;else modal(html,'xl');
  await histBuscar();
}
function histFiltro(q){
  const v=id=>String($(id)?.value||'').trim(),f={};
  if(q.trabId)f.trabajador_id=q.trabId;else{f.texto=v('hist-persona');f.obra_id=v('hist-centro');}
  f.desde=v('hist-desde');f.hasta=v('hist-hasta');f.clase=v('hist-clase');f.usuario=v('hist-user');
  if(HIST_DATOS[v('hist-dato')])f.campos=HIST_DATOS[v('hist-dato')][1];
  return Object.fromEntries(Object.entries(f).filter(([,x])=>x!==''));
}
async function histBuscar(mas=false){
  const q=window._HISTQ;if(!q)return;
  const f=mas?q.filtro:histFiltro(q),token=++q.token,vigente=()=>window._HISTQ===q&&q.token===token&&q.obra===OBRA?.id&&q.uid===USER?.id&&$('hist-body')&&(!q.host||$('ficha-historial')===q.host)&&(typeof NAV_MENU_ACCION==='undefined'||!NAV_MENU_ACCION||q.turno===NAV_MENU_ACCION);
  if(f.desde&&f.hasta&&f.desde>f.hasta){toast('La fecha «Del» es posterior a «Al».','err');return;}
  if(!mas){q.filtro=f;q.total=null;window._HIST=[];$('hist-body').innerHTML='<div class="empty">Consultando…</div>';$('hist-cuenta').textContent='';$('hist-mas').hidden=true;}
  $('hist-mas').disabled=true;
  const {data,error}=await sb.rpc('historial_consultar',{p_datos:{...f,limite:HIST_PAGINA,desplazamiento:mas?window._HIST.length:0}});
  if(!vigente())return;
  $('hist-mas').disabled=false;
  if(error){
    const m='No se pudo consultar el historial: '+(typeof textoError==='function'?textoError(error):error.message);
    if(!mas)$('hist-body').innerHTML='<div class="empty" role="alert">'+esc(m)+'</div>';
    if(q.host&&!mas)throw Error(m);
    toast(m,'err');return;
  }
  const vistos=new Set(window._HIST.map(h=>h.id));
  window._HIST=window._HIST.concat((data?.filas||[]).filter(h=>!vistos.has(h.id)));q.hayMas=!!data?.hay_mas;
  renderHist();
  if(q.total===null){
    if(!q.hayMas){q.total=window._HIST.length;renderHistCuenta();return;}
    const t=await sb.rpc('historial_consultar',{p_datos:{...f,solo_total:true}});
    if(window._HISTQ!==q||q.filtro!==f)return;
    if(!t.error)q.total=Number(t.data?.total);
    renderHistCuenta();
  }
}
function renderHistCuenta(){
  const q=window._HISTQ,n=(window._HIST||[]).length;
  if($('hist-mas'))$('hist-mas').hidden=!q?.hayMas;
  if($('hist-cuenta'))$('hist-cuenta').textContent=!n?'':q?.hayMas?'Mostrando los '+n+' más recientes'+(Number.isFinite(q.total)&&q.total!==null?' de '+q.total.toLocaleString('es-MX'):'; hay más')+'.':'Mostrando todos: '+n+'.';
}
/* ---------- bitácora de nómina ---------- */
const AUDNOM_TIPOS={PROYECCION_NOMINA:'Proyección de nómina',FINIQUITO_CALCULADO:'Finiquito calculado',FINIQUITO_EN_PROYECCION:'Finiquito en proyección',FINIQUITO_APLICADO:'Finiquito aplicado',
  AGUINALDO_PAGADO_NOMINA_EXTRAORDINARIA:'Aguinaldo pagado en nómina extraordinaria',EXPORTACION_EXCEL:'Descarga de Excel (registro anterior)'};
const audnomTipo=t=>AUDNOM_TIPOS[t]||(t=>t.charAt(0)+t.slice(1).toLowerCase())(String(t||'').replace(/_/g,' '));
async function openBitacoraNomina(){
  if(!OBRA)return;
  window._AUDNOM=[];window._AUDNOMQ={obra:OBRA.id,nombre:OBRA.nombre,uid:USER?.id,token:0,filtro:null,total:0};
  modal(`
    <div class="m-head"><h2>🛡️ Bitácora de nómina · ${esc(OBRA.nombre)}</h2>
      <button class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px">Registro sellado de cálculos y finiquitos de este centro. No puede editarse ni borrarse desde la plataforma. Los archivos descargados se consultan en Sistema → Descargas.</p>
      ${filtroCampos(`<div><label for="audnom-tipo">Evento</label><select id="audnom-tipo"><option value="">Todos</option>${Object.entries(AUDNOM_TIPOS).map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')}</select></div>
        <div><label for="audnom-persona">Persona</label><input id="audnom-persona" placeholder="Nombre o número" onkeydown="if(event.key==='Enter')audnomBuscar()"></div>
        <div><label for="audnom-desde">Del</label><input type="date" id="audnom-desde"></div><div><label for="audnom-hasta">Al</label><input type="date" id="audnom-hasta"></div>
        <div><button class="btn dark" onclick="audnomBuscar()">Buscar</button></div>`)}
      <p id="audnom-cuenta" class="fhint" role="status" style="margin-bottom:8px"></p>
      <div id="audnom-body"></div>
      <div style="text-align:center;margin-top:8px"><button class="btn" id="audnom-mas" onclick="audnomBuscar(true)" hidden>Mostrar 100 más</button></div>
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button><button class="btn dark" onclick="exportBitacoraNomina()">⬇ Descargar lo filtrado</button></div>`,'xl');
  await audnomBuscar();
}
/* Misma consulta para la pantalla y para el Excel: filtros en la base, del más reciente al más antiguo. */
function audnomConsulta(obra,f,opciones){
  let q=sb.from('auditoria_calculos_nomina').select('*',opciones).eq('obra_id',obra);
  if(f.tipo)q=q.eq('tipo_calculo',f.tipo);
  if(f.desde)q=q.gte('created_at',f.desde+'T00:00:00-06:00');
  if(f.hasta)q=q.lte('created_at',f.hasta+'T23:59:59.999-06:00');
  if(/^#?\d+$/.test(f.persona||''))q=q.eq('trabajador_numero',Number(f.persona.replace('#','')));
  else if(f.persona)f.persona.split(/\s+/).forEach(p=>{q=q.ilike('trabajador_nombre','%'+p.replace(/[%_\\]/g,'\\$&')+'%');});
  return q.order('created_at',{ascending:false}).order('id',{ascending:false});
}
async function audnomBuscar(mas=false){
  const q=window._AUDNOMQ;if(!q||!$('audnom-body'))return;
  const v=id=>String($(id)?.value||'').trim(),f=mas?q.filtro:{tipo:v('audnom-tipo'),persona:v('audnom-persona'),desde:v('audnom-desde'),hasta:v('audnom-hasta')},token=++q.token;
  if(f.desde&&f.hasta&&f.desde>f.hasta){toast('La fecha «Del» es posterior a «Al».','err');return;}
  if(!mas){q.filtro=f;window._AUDNOM=[];$('audnom-body').innerHTML='<div class="empty">Consultando…</div>';$('audnom-cuenta').textContent='';$('audnom-mas').hidden=true;}
  const n=window._AUDNOM.length,{data,error,count}=await audnomConsulta(q.obra,f,mas?undefined:{count:'exact'}).range(n,n+99);
  if(window._AUDNOMQ!==q||q.token!==token||q.obra!==OBRA?.id||q.uid!==USER?.id||!$('audnom-body'))return;
  if(error){$('audnom-body').innerHTML='<div class="empty" role="alert">No se pudo consultar la bitácora: '+esc(typeof textoError==='function'?textoError(error):error.message)+'</div>';return;}
  if(!mas)q.total=Number(count??(data||[]).length);
  const vistos=new Set(window._AUDNOM.map(x=>x.id));window._AUDNOM=window._AUDNOM.concat((data||[]).filter(x=>!vistos.has(x.id)));
  renderBitacoraNomina();
}
function renderBitacoraNomina(){
  const data=window._AUDNOM||[],total=Math.max(window._AUDNOMQ?.total||0,data.length);
  if($('audnom-cuenta'))$('audnom-cuenta').textContent=!data.length?'':data.length<total?'Mostrando los '+data.length+' más recientes de '+total.toLocaleString('es-MX')+'.':'Mostrando todos: '+data.length+'.';
  if($('audnom-mas'))$('audnom-mas').hidden=data.length>=total;
  $('audnom-body').innerHTML=data.length?`<div class="tbl-wrap"><table><thead><tr><th>Fecha</th><th>Evento</th><th>Trabajador</th><th>Modelo</th><th>Aplicado</th><th>Ajuste NOI</th><th>Usuario</th><th>Huella</th></tr></thead><tbody>${data.map(x=>`<tr>
    <td>${fechaHoraMexico(x.created_at)}</td><td><span class="badge">${esc(audnomTipo(x.tipo_calculo))}</span><br><small>${esc(x.periodo||'')}</small></td>
    <td>${x.trabajador_numero??''} ${esc(x.trabajador_nombre||'')}</td><td>${x.monto_modelo==null?'—':'$'+money(x.monto_modelo)}</td>
    <td>${x.monto_aplicado==null?'—':'$'+money(x.monto_aplicado)}</td><td>${x.ajuste_noi==null?'—':'$'+money(x.ajuste_noi)}</td>
    <td>${esc(x.actor_email||'')}</td><td><code title="${esc(x.huella_sha256)}">${esc(String(x.huella_sha256||'').slice(0,12))}…</code></td>
  </tr>`).join('')}</tbody></table></div>`:'<div class="empty">No hay eventos con este filtro.</div>';
}
async function exportBitacoraNomina(){
  const q=window._AUDNOMQ;if(!q?.filtro)return;
  const f=q.filtro,TOPE=20000,data=[];
  if(!q.total){toast('No hay eventos para descargar con este filtro.','err');return;}
  toast('Preparando '+Math.min(q.total,TOPE).toLocaleString('es-MX')+' eventos…');
  for(let i=0;i<TOPE;i+=1000){
    const {data:d,error}=await audnomConsulta(q.obra,f).range(i,i+999);
    if(error){toast('No se descargó: '+error.message,'err');return;}
    if(q.obra!==OBRA?.id||window._AUDNOMQ!==q)return;
    data.push(...(d||[]));if((d||[]).length<1000)break;
  }
  const filtro=[f.tipo?'Evento: '+audnomTipo(f.tipo):'Todos los eventos',f.persona?'Persona: '+f.persona:'',f.desde||f.hasta?'Fechas: '+(f.desde?fmtD(f.desde):'inicio')+' a '+(f.hasta?fmtD(f.hasta):'hoy'):'Todas las fechas'].filter(Boolean).join(' · ');
  const rows=[['BITÁCORA DE NÓMINA · '+q.nombre],[filtro+' · '+data.length.toLocaleString('es-MX')+' eventos · consultado '+fechaHoraMexico()+(data.length>=TOPE?' · SÓLO LOS '+TOPE.toLocaleString('es-MX')+' MÁS RECIENTES; acota las fechas':'')],
    ['FECHA','EVENTO','PERIODO','NO. TRAB.','TRABAJADOR','MODELO','APLICADO','AJUSTE NOI','USUARIO','VERSIÓN','HUELLA SHA-256']];
  data.forEach(x=>rows.push([fechaHoraMexico(x.created_at),audnomTipo(x.tipo_calculo),x.periodo,x.trabajador_numero??'',x.trabajador_nombre,
    x.monto_modelo??'',x.monto_aplicado??'',x.ajuste_noi??'',x.actor_email,x.formula_version,x.huella_sha256]));
  const styles=[ST.title,ST.sub||ST.cell,ST.head,...data.map(()=>[ST.cell,ST.cell,ST.cell,ST.cellC,ST.cell,ST.money,ST.money,ST.money,ST.cell,ST.cell,ST.cell])];
  const ws=buildSheet(rows,styles,[20,26,22,11,32,14,14,14,28,28,66]);
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'BITACORA');
  wb.__auditObraIds=[q.obra];await dl(wb,'BITACORA_NOMINA_'+q.nombre.replace(/[^A-ZÑ0-9]+/gi,'_')+(f.tipo?'_'+f.tipo:'')+'_'+today()+'.xlsx');
}
/* ---------- descargas: quién bajó qué archivo y cuándo ---------- */
const DESCARGAS_PAGINA=50,DESCARGA_NOMBRES={CURP:'CURP',RFC:'RFC',NSS:'NSS',DOMICILIO:'domicilio',CUENTA:'cuenta',CLABE:'CLABE',TARJETA:'tarjeta',SUELDOS:'sueldos',SALUD:'salud'};
async function openDescargas(){
  window._DESC=[];window._DESCQ={obra:OBRA?.id,uid:USER?.id,token:0,filtro:null,total:0};
  const desde=retSumarDias(today(),-30);
  modal(`
    <div class="m-head"><h2>⬇ Descargas</h2><button class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px">Quién descargó qué archivo, cuándo y de qué centros. Sólo se guarda el nombre del archivo, cuántos renglones llevaba y qué clase de datos delicados incluía; no su contenido.${esVip()?'':' Aquí ves tus propias descargas; el administrador ve las de todos.'}</p>
      ${filtroCampos(`<div><label for="desc-desde">Del</label><input type="date" id="desc-desde" value="${desde}"></div><div><label for="desc-hasta">Al</label><input type="date" id="desc-hasta" value="${today()}"></div>
        ${esVip()?'<div><label for="desc-usuario">Usuario</label><input id="desc-usuario" placeholder="Correo" onkeydown="if(event.key===\'Enter\')descBuscar()"></div>':''}${filtroCentros('desc-centro','Todos los centros').replace(' selected','')}
        <div><label for="desc-texto">Archivo</label><input id="desc-texto" placeholder="Parte del nombre" onkeydown="if(event.key==='Enter')descBuscar()"></div>
        <div><button class="btn dark" onclick="descBuscar()">Buscar</button></div>`)}
      <p id="desc-cuenta" class="fhint" role="status" style="margin-bottom:8px"></p>
      <div id="desc-body"></div>
      <div style="text-align:center;margin-top:8px"><button class="btn" id="desc-mas" onclick="descBuscar(true)" hidden>Mostrar ${DESCARGAS_PAGINA} más</button></div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'xl');
  await descBuscar();
}
async function descBuscar(mas=false){
  const q=window._DESCQ;if(!q||!$('desc-body'))return;
  const v=id=>String($(id)?.value||'').trim(),f=mas?q.filtro:{desde:v('desc-desde'),hasta:v('desc-hasta'),usuario:v('desc-usuario'),obra_id:v('desc-centro'),texto:v('desc-texto')},token=++q.token;
  if(f.desde&&f.hasta&&f.desde>f.hasta){toast('La fecha «Del» es posterior a «Al».','err');return;}
  if(!mas){q.filtro=f;window._DESC=[];$('desc-body').innerHTML='<div class="empty">Consultando…</div>';$('desc-cuenta').textContent='';$('desc-mas').hidden=true;}
  const {data,error}=await sb.rpc('descargas_consultar',{p_datos:{...f,limite:DESCARGAS_PAGINA,desplazamiento:window._DESC.length}});
  if(window._DESCQ!==q||q.token!==token||q.uid!==USER?.id||!$('desc-body'))return;
  if(error){$('desc-body').innerHTML='<div class="empty" role="alert">No se pudo consultar: '+esc(typeof textoError==='function'?textoError(error):error.message)+'</div>';return;}
  q.total=Number(data?.total||0);const vistos=new Set(window._DESC.map(x=>x.id));window._DESC=window._DESC.concat((data?.filas||[]).filter(x=>!vistos.has(x.id)));
  const filas=window._DESC;
  $('desc-cuenta').textContent=!filas.length?'':filas.length<q.total?'Mostrando las '+filas.length+' más recientes de '+q.total.toLocaleString('es-MX')+'.':'Mostrando todas: '+filas.length+'.';
  $('desc-mas').hidden=filas.length>=q.total;
  const centros=ids=>{const n=(ids||[]).map(id=>OBRAS.find(o=>o.id===id)?.nombre||'otro centro');return !n.length?'—':n.length<=2?n.join(', '):'<span title="'+esc(n.join(', '))+'">'+n.length+' centros</span>';};
  $('desc-body').innerHTML=filas.length?'<div class="tbl-wrap"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Archivo</th><th>Centro</th><th>Renglones</th><th>Datos delicados</th></tr></thead><tbody>'+filas.map(x=>'<tr><td style="white-space:nowrap">'+fechaHoraMexico(x.fecha)+'</td><td>'+esc(x.usuario||'')+'</td><td style="overflow-wrap:anywhere">'+esc(x.archivo)+(x.motivo?'<br><small>'+esc(x.motivo)+'</small>':'')+'</td><td>'+(/^</.test(centros(x.centros))?centros(x.centros):esc(centros(x.centros)))+'</td><td>'+(x.renglones==null?'—':Number(x.renglones).toLocaleString('es-MX'))+'</td><td>'+esc((x.contiene||[]).map(k=>DESCARGA_NOMBRES[k]||k).join(', ')||'—')+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">No hay descargas con este filtro.</div>';
}
const CAMPOS_BANCO=['cuenta','clabe','banco','num_tarjeta'];
function renderHist(){
  const data=window._HIST||[];
  const items=data.map(h=>{
    let diff='';
    if(!h.accion.includes('ALTA')&&h.datos_antes&&h.datos_despues){
      const chs=[];
      for(const k of Object.keys(h.datos_despues)){
        if(IGNORE_H.includes(k))continue;
        const a=JSON.stringify(h.datos_antes[k]??''),b=JSON.stringify(h.datos_despues[k]??'');
        if(a!==b){
          const esBanco=CAMPOS_BANCO.includes(k);
          chs.push(`<div class="fld-ch"${esBanco?' style="background:var(--amber-bg);color:var(--txt);border-radius:5px;padding:2px 6px"':''}><b>${esBanco?'💳 ':''}${esc(campoFicha(k))}:</b> <span class="old">${esc(valorFicha(k,h.datos_antes[k]).slice(0,80))}</span><span class="new"${esBanco?' style="color:inherit"':''}>${esc(valorFicha(k,h.datos_despues[k]).slice(0,80))}</span></div>`);
        }
      }
      diff=chs.length?`<div class="hist-diff">${chs.join('')}</div>`:'';
    }
    const esCheque=h.accion.startsWith('CHEQUE');
    const revertida=h.revertida||(window._HIST||[]).some(r=>r.accion==='BAJA_REVERTIDA'&&String(r.datos_despues?.reversion_historial_id)===String(h.id));
    const canRestore=!revertida&&h.accion!=='BAJA_REVERTIDA'&&h.datos_antes&&!h.accion.includes('ALTA')&&!h.accion.startsWith('DESCUENTO')&&!h.accion.startsWith('DOCUMENTO')&&!h.accion.startsWith('VACACION')&&!h.accion.startsWith('ACTA');
    const esBaja=!esCheque&&h.datos_despues?.estatus==='BAJA'&&['ACTIVO','PENDIENTE'].includes(h.datos_antes?.estatus);
    const puedeRestaurar=canRestore&&!esCheque&&puedeEditarTrabajador()&&(esBaja||histRestaurables(h).length>0);
    return `<div class="hist-item">
      <div class="hist-top">
        <span class="badge acc-${h.accion}">${revertida?'BAJA REVERTIDA':h.accion==='UPDATE'?'MODIFICACION':h.accion}</span>
        <span class="who">${esc(h.trabajador_nombre)}</span>
        <span class="when">${fechaHoraMexico(h.fecha)} · por ${esc(h.usuario||'sistema')}</span>
        ${canRestore&&esCheque?`<button class="btn" style="margin-left:auto;padding:4px 10px;font-size:12px" disabled title="${esc(CHEQUE_SIN_RESTAURAR)}">↩ Restaurar</button><small style="flex-basis:100%;color:var(--mut)">${esc(CHEQUE_SIN_RESTAURAR)}</small>`:''}
        ${puedeRestaurar?`<button class="btn" style="margin-left:auto;padding:4px 10px;font-size:12px" onclick="restoreVersion(${h.id},false)">${esBaja?'Revertir baja por error':'↩ Restaurar'}</button>`:''}
      </div>${diff}</div>`;
  }).join('');
  $('hist-body').innerHTML=items||'<div class="empty">Sin movimientos con ese filtro.</div>';
  renderHistCuenta();
}
/* Un cheque no se restaura por actualización directa (el servidor lo rechaza): se corrige con sus operaciones. */
const CHEQUE_SIN_RESTAURAR='Los cheques se corrigen con sus operaciones: folios, importe, cancelar o reponer.';
/* Restaurar devuelve sólo lo que cambió ESE movimiento; lo que tiene su propio trámite no se regresa desde aquí. */
const HIST_NO_RESTAURA={estatus:'se corrige con Baja, Revertir baja o Reingresar',fecha_baja:'se corrige con Revertir baja',motivo_baja:'se corrige con Revertir baja',
  fecha_reingreso:'se corrige en Modificar',monto_finiquito:'se corrige en Baja y finiquito',obra_id:'se corrige con Transferir de obra',id_cuadrilla:'se asigna en Cuadrillas',
  no_trab:'se corrige en Modificar',curp:'se corrige en Modificar',rfc:'se corrige en Modificar',nss:'se corrige en Modificar',
  eliminado:'se corrige en Papelera',eliminado_en:'',eliminado_por:'',motivo_eliminacion:'',pendiente_manual:'',motivo_pendiente:''};
const CAMPO_FICHA={activo:'Vigente',motivo_anulacion:'Motivo de anulación',estatus:'Estatus',fecha_baja:'Fecha de baja',motivo_baja:'Motivo de baja',fecha_reingreso:'Fecha de reingreso',fecha_alta:'Fecha de ingreso',monto_finiquito:'Finiquito',
  obra_id:'Centro de trabajo',id_cuadrilla:'Cuadrilla',no_trab:'Número',curp:'CURP',rfc:'RFC',nss:'NSS',sd:'Salario diario',sdi:'Salario diario integrado',sal_semanal:'Sueldo neto del periodo',
  telefono:'Teléfono',correo:'Correo',cuenta:'Cuenta',clabe:'CLABE',num_tarjeta:'Número de tarjeta',banco:'Banco',forma_pago:'Forma de pago',periodo_pago:'Periodo de pago',direccion:'Domicilio',cp:'Código postal',
  primer_apellido:'Primer apellido',segundo_apellido:'Segundo apellido',nombres:'Nombres',fecha_nacimiento:'Fecha de nacimiento',edo_nacimiento:'Estado de nacimiento',genero:'Género',
  benef_parentesco:'Parentesco del beneficiario',benef_telefono:'Teléfono del beneficiario',benef_porcentaje:'Porcentaje del beneficiario',drive_link:'Carpeta de documentos',docs:'Documentos entregados',
  movimiento_imss:'Movimiento IMSS',fecha_mov_imss:'Fecha del movimiento IMSS',prima_rt:'Prima de riesgo',siroc:'SIROC',semana_ingreso:'Semana de ingreso'};
const campoFicha=k=>CAMPO_FICHA[k]||(k.charAt(0).toUpperCase()+k.slice(1)).replace(/_/g,' ');
const valorFicha=(k,v)=>v===null||v===undefined||v===''?'(vacío)':/^fecha_/.test(k)?fmtD(v):k==='obra_id'?(OBRAS.find(o=>o.id===v)?.nombre||'otro centro'):typeof v==='boolean'?(v?'Sí':'No'):typeof v==='object'?'(varios datos)':String(v);
const histIgual=(a,b)=>JSON.stringify(a??'')===JSON.stringify(b??'');
function histCambios(h){
  const a=h?.datos_antes,d=h?.datos_despues;
  if(!a||!d||a.id!==h.trabajador_id)return [];
  return Object.keys(a).filter(k=>!IGNORE_H.includes(k)&&!histIgual(a[k],d[k]));
}
const histRestaurables=h=>histCambios(h).filter(k=>!(k in HIST_NO_RESTAURA));
async function restoreVersion(histId,esCheque){
  const h=window._HIST.find(x=>x.id===histId); if(!h||!h.datos_antes)return;
  if(esCheque||String(h.accion||'').startsWith('CHEQUE')){toast(CHEQUE_SIN_RESTAURAR,'err');return;}
  if(!puedeEditarTrabajador()){toast('Tu usuario es de consulta: no puede hacer cambios.','err');return;}
  if(h.datos_despues?.estatus==='BAJA'&&['ACTIVO','PENDIENTE'].includes(h.datos_antes.estatus))return abrirReversionBaja(h.trabajador_id,h.id);
  const {data:hoy,error}=await sb.from('trabajadores').select('*').eq('id',h.trabajador_id).maybeSingle();
  if(error||!hoy){toast('No se pudo leer la ficha actual; no se cambió nada.'+(error?' '+error.message:''),'err');return;}
  // Sólo se regresa un dato que hoy sigue igual a como lo dejó este movimiento: si alguien lo volvió a cambiar, se respeta.
  const todos=histCambios(h),vigentes=[],otros=[];
  todos.forEach(k=>{
    if(k in HIST_NO_RESTAURA){if(HIST_NO_RESTAURA[k])otros.push([k,HIST_NO_RESTAURA[k]]);}
    else if(histIgual(hoy[k],h.datos_despues[k]))vigentes.push(k);
    else otros.push([k,histIgual(hoy[k],h.datos_antes[k])?'ya tiene el valor anterior':'alguien lo cambió después de este movimiento; hoy dice '+valorFicha(k,hoy[k])]);
  });
  window._RESTAURA={h,version:hoy.updated_at,hoy,cambios:Object.fromEntries(vigentes.map(k=>[k,h.datos_antes[k]??null]))};
  modal2(`<div class="m-head"><h2>Restaurar un dato anterior</h2><button class="x" onclick="closeModal2()" aria-label="Cerrar">×</button></div>
    <div class="m-body"><p><b>${esc(h.trabajador_nombre||fullName(hoy))}</b> · movimiento del ${new Date(h.fecha).toLocaleString('es-MX')} por ${esc(h.usuario||'sistema')}</p>
    ${vigentes.length?`<p style="margin:8px 0">Sólo se regresa lo que cambió en ese movimiento. El resto de la ficha queda como está hoy.</p>
      <div class="tabla-wrap"><table style="min-width:0;width:100%;overflow-wrap:anywhere"><thead><tr><th>Dato</th><th>Hoy dice</th><th>Quedará</th></tr></thead><tbody>${vigentes.map(k=>`<tr${CAMPOS_BANCO.includes(k)?' style="background:var(--amber-bg)"':''}><td>${esc(campoFicha(k))}</td><td>${esc(valorFicha(k,hoy[k]))}</td><td><b>${esc(valorFicha(k,h.datos_antes[k]))}</b></td></tr>`).join('')}</tbody></table></div>
      ${vigentes.some(k=>CAMPOS_BANCO.includes(k))?'<p style="color:var(--amber)"><b>Cambia datos bancarios:</b> confirma con la persona que esa cuenta sigue siendo la suya; si no, el pago puede rebotar.</p>':''}`
      :'<p role="alert"><b>No hay nada que restaurar de este movimiento.</b></p>'}
    ${otros.length?`<p style="margin-top:12px"><b>No se toca:</b></p><ul style="padding-left:20px">${otros.map(([k,m])=>`<li>${esc(campoFicha(k))}: ${esc(m)}.</li>`).join('')}</ul>`:''}</div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button>${vigentes.length?'<button class="btn dark" id="hist-restaurar" onclick="confirmarRestauracion()">Restaurar '+(vigentes.length===1?'este dato':'estos '+vigentes.length+' datos')+'</button>':''}</div>`,'md');
}
async function confirmarRestauracion(){
  const r=window._RESTAURA,btn=$('hist-restaurar');if(!r||!btn||btn.disabled)return;
  return unaVez(btn,async()=>{
    if(CAMPOS_BANCO.some(k=>k in r.cambios)){
      const otra=await cuentaDeOtraPersona({...r.hoy,...r.cambios},r.hoy.id);
      if(otra){toast(otra.mensaje,'err');return;}
    }
    markWrite();
    const {error,ajeno}=await guardarCambio('trabajadores',r.hoy.id,{...r.cambios,actualizado_por:USER.email},r.version);
    if(error){toast(ajeno?'No se restauró: alguien cambió la ficha mientras revisabas. Cierra y vuelve a abrir el historial.':motivoNoGuardado(error,'No se restauró: '),'err');return;}
    window._RESTAURA=null;closeModal2();closeModal();
    toast('Restaurado: '+Object.keys(r.cambios).map(campoFicha).join(', ')+'. También quedó en el historial.','ok');
    await loadObraData(OBRA.id);refreshCounts();
  });
}

/* ---------- CONTROL DE CAMBIOS DE SALARIO (2026-08-01) ----------
   Usa el historial (datos_antes/datos_despues) para ver los cambios de SD, SDI
   y salario semanal: por trabajador (desde su ficha) y global (panel + Excel),
   para controlar las modificaciones que se van haciendo gradualmente. */
const CAMPOS_SAL=['sd','sdi','sal_semanal'];
function histCambiaSalario(h){
  if(h.accion!=='MODIFICACION'||!h.datos_antes||!h.datos_despues)return false;
  return CAMPOS_SAL.some(k=>JSON.stringify(h.datos_antes[k]??'')!==JSON.stringify(h.datos_despues[k]??''));
}
/* Al IMSS sólo se avisa el cambio de SD o SDI; un cambio sólo del sueldo semanal no lleva acuse. */
function histCambiaSBC(h){return histCambiaSalario(h)&&['sd','sdi'].some(k=>Number(h.datos_antes[k]||0)!==Number(h.datos_despues[k]||0));}
/* Del historial sólo se leen los campos de sueldo, no las fichas completas. */
const HIST_SALARIO='id,trabajador_id,trabajador_nombre,obra_id,usuario,accion,fecha,a_sd:datos_antes->>sd,a_sdi:datos_antes->>sdi,a_sem:datos_antes->>sal_semanal,d_sd:datos_despues->>sd,d_sdi:datos_despues->>sdi,d_sem:datos_despues->>sal_semanal,d_mov:datos_despues->>movimiento_imss';
function histSalarioFila(h){
  const n=v=>v==null||v===''?null:Number(v);
  return {id:h.id,trabajador_id:h.trabajador_id,trabajador_nombre:h.trabajador_nombre,obra_id:h.obra_id,usuario:h.usuario,accion:h.accion,fecha:h.fecha,datos_antes:{sd:n(h.a_sd),sdi:n(h.a_sdi),sal_semanal:n(h.a_sem)},datos_despues:{sd:n(h.d_sd),sdi:n(h.d_sdi),sal_semanal:n(h.d_sem),movimiento_imss:h.d_mov}};
}
/* Qué cambios de salario ya tienen acuse: cada acuse de modificación ampara el cambio más cercano a su fecha (hasta 31
   días, porque el sueldo se puede capturar después de la fecha en que rige). Devuelve los id de historial amparados. */
function acusesPorCambio(cambios,documentos,trabajadores){
  const porT={},con=new Set();cambios.filter(histCambiaSBC).forEach(h=>(porT[h.trabajador_id]=porT[h.trabajador_id]||[]).push({id:h.id,f:fechaMexico(h.fecha)}));
  const anota=(tid,v)=>{
    const f=fechaAcuseISO(v);if(!f||!porT[tid])return;
    const x=porT[tid].map(c=>({...c,dias:Math.abs(Date.parse(c.f)-Date.parse(f))/864e5})).sort((a,b)=>a.dias-b.dias)[0];if(x.dias<=31)porT[tid].filter(c=>c.f===x.f).forEach(c=>con.add(c.id));
  };
  (documentos||[]).forEach(d=>{if(!d.anulado&&String(d.categoria||'').trim().toUpperCase()==='ACUSE_IMSS'&&/^MODIFICACION/.test(String(d.subtipo||'').trim().toUpperCase()))anota(d.trabajador_id,d.fecha_doc);});
  (trabajadores||[]).forEach(w=>{if(w.movimiento_imss==='MODIFICACION CON ACUSE')anota(w.id,w.fecha_mov_imss);});
  return con;
}
async function fetchCambiosSalario(trabId){
  const make=()=>{
    let q=sb.from('historial').select(HIST_SALARIO).eq('accion','MODIFICACION').order('fecha',{ascending:false});
    return trabId?q.eq('trabajador_id',trabId):q.in('obra_id',OBRAS.filter(o=>empresaDeObra(o)===EMPRESA_ACTIVA).map(o=>o.id));
  };
  const empresa=EMPRESA_ACTIVA;
  const {data,error}=await fetchAllRows(make);
  if(empresa!==EMPRESA_ACTIVA){toast('Cambió la empresa; vuelve a abrir el historial.','err');return null;}
  if(error){toast('Error al leer historial: '+error.message,'err');return null;}
  return (data||[]).map(histSalarioFila).filter(histCambiaSalario);
}
const _n=v=>{if(v==null||v==='')return null;const x=Number(v);return isNaN(x)?null:x;};
const _sal=(a,b,k)=>{const x=_n(a&&a[k]),y=_n(b&&b[k]);return {x,y,chg:JSON.stringify(a?.[k]??'')!==JSON.stringify(b?.[k]??'')};};
function celdaCambio(c){
  if(c.x===null&&c.y===null)return '—';
  if(!c.chg)return '$'+money(c.y??c.x);
  const imp=v=>v===null?'—':'$'+money(v); // sin sueldo capturado no es sueldo cero
  return `<span class="old">${imp(c.x)}</span> → <span class="new">${imp(c.y)}</span>`;
}
async function openHistSalario(id){
  const w=WORKERS.find(x=>x.id===id);
  modal(`<div class="m-head"><h2>📈 Historial de salario · ${esc(w?fullName(w):'')}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body" id="hs-body"><div class="empty">Cargando...</div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'md');
  const rows=await fetchCambiosSalario(id); if(rows===null)return;
  const actual=w?`<div class="kv"><b>AHORA</b><span>SD $${money(w.sd)} · SDI $${money(w.sdi)} · semanal $${money(w.sal_semanal)}</span></div>`:'';
  if(!rows.length){$('hs-body').innerHTML=actual+'<div class="empty">Sin cambios de salario registrados: su sueldo no se ha modificado desde que se capturó.</div>';return;}
  const body=rows.map(h=>{
    const a=h.datos_antes,b=h.datos_despues;
    const sd=_sal(a,b,'sd'),sdi=_sal(a,b,'sdi'),sem=_sal(a,b,'sal_semanal');
    return `<tr>
      <td style="white-space:nowrap">${fmtD(fechaMexico(h.fecha))}</td>
      <td style="text-align:right">${celdaCambio(sd)}</td>
      <td style="text-align:right">${celdaCambio(sdi)}</td>
      <td style="text-align:right">${celdaCambio(sem)}</td>
      <td style="font-size:11px">${esc(b.movimiento_imss||'')}</td>
      <td style="font-size:11px;color:var(--mut)">${esc(h.usuario||'sistema')}</td></tr>`;
  }).join('');
  $('hs-body').innerHTML=actual+`
    <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-top:8px">
      <thead><tr style="text-align:left"><th>Fecha</th><th style="text-align:right">SD</th><th style="text-align:right">SDI</th><th style="text-align:right">Semanal</th><th>Mov. IMSS</th><th>Quién</th></tr></thead>
      <tbody>${body}</tbody></table>
    <p style="font-size:11px;color:var(--mut);margin-top:8px">Cada renglón es un cambio: <span class="old">valor anterior</span> → <span class="new">valor nuevo</span>. Fuente: historial automático de la base.</p>`;
}
async function openControlSalarios(){
  toast('Leyendo cambios de salario...');
  const rows=await fetchCambiosSalario(null); if(rows===null)return;
  const {data:allW,error}=await leerPorEmpresa('trabajadores','*',q=>q.eq('eliminado',false));
  if(error){toast('Error al leer el padrón: '+error.message,'err');return;}
  const wById={}; (allW||[]).forEach(w=>wById[w.id]=w);
  const {data:docs,error:eDocs}=await cargarAcusesTrabajadores([...new Set(rows.map(h=>h.trabajador_id))].map(id=>({id})));
  if(eDocs){toast('Error al leer los acuses: '+eDocs.message,'err');return;}
  const conAcuseSet=acusesPorCambio(rows,docs,allW||[]);
  /* Situación ante el IMSS de CADA cambio: con acuse, falta (con su límite de 5 días hábiles) o no se avisa. */
  const situacion=h=>!histCambiaSBC(h)?'NO APLICA':conAcuseSet.has(h.id)?'SI':'FALTA',limiteDe=h=>ctrlHabiles(fechaMexico(h.fecha));
  const obraN=id=>{const o=OBRAS.find(x=>x.id===id);return o?o.nombre:'';};
  // el más reciente por trabajador para el resumen
  const ultimo={}; rows.forEach(h=>{if(!ultimo[h.trabajador_id])ultimo[h.trabajador_id]=h;});
  window._CTRLSAL={rows,wById,obraN,situacion,limiteDe};
  const filas=Object.values(ultimo).map(h=>{
    const w=wById[h.trabajador_id]||{}, b=h.datos_despues,a=h.datos_antes;
    const sd=_sal(a,b,'sd'),sdi=_sal(a,b,'sdi'),sem=_sal(a,b,'sal_semanal');
    const sit=situacion(h),vencido=sit==='FALTA'&&limiteDe(h)<today();
    return `<div class="imp-row" style="grid-template-columns:1.6fr 1fr 1fr 1fr 1.1fr">
      <span><b>${esc(h.trabajador_nombre)}</b><br><span style="color:var(--mut);font-size:11px">${esc(obraN(w.obra_id))} · ${fmtD(fechaMexico(h.fecha))}</span></span>
      <span style="text-align:right">${celdaCambio(sd)}</span>
      <span style="text-align:right">${celdaCambio(sdi)}</span>
      <span style="text-align:right">${celdaCambio(sem)}</span>
      <span style="font-size:11px">${sit==='SI'?'<b style="color:var(--green)">✔ acuse IMSS</b>':sit==='NO APLICA'?'<span style="color:var(--mut)">sin aviso: no cambió SD ni SDI</span>':w.estatus==='BAJA'?'<span style="color:var(--mut)">sin acuse · ya es baja</span>':`<b style="color:var(--${vencido?'red':'amber'})">⚠ falta acuse</b><br><span style="color:var(--${vencido?'red':'mut'})">${vencido?'venció':'vence'} el ${fmtD(limiteDe(h))}</span>`}</span>
    </div>`;
  });
  const faltan=Object.values(ultimo).filter(h=>situacion(h)==='FALTA'&&(wById[h.trabajador_id]||{}).estatus!=='BAJA').length;
  modal(`<div class="m-head"><h2>📈 Control de cambios de salario</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
        <span class="imp-tag imp-COINCIDE">${Object.keys(ultimo).length} trabajador(es) con cambio</span>
        <span class="imp-tag imp-CONFLICTO">${faltan} sin acuse de modificación IMSS</span>
      </div>
      <div class="imp-row head" style="grid-template-columns:1.6fr 1fr 1fr 1fr 1.1fr"><span>Trabajador · obra · último cambio</span><span style="text-align:right">SD</span><span style="text-align:right">SDI</span><span style="text-align:right">Semanal</span><span>IMSS</span></div>
      ${filas.join('')||'<div class="empty">Aún no hay cambios de salario registrados.</div>'}
      <p style="font-size:11px;color:var(--mut);margin-top:8px">Muestra el <b>último</b> cambio de cada trabajador. El Excel trae <b>todos</b> los cambios, cada uno con su acuse, NSS y registro patronal. "⚠ falta acuse" = no hay un acuse de modificación con fecha cercana a ese cambio. El límite son 5 días hábiles desde la captura, sin descontar festivos: confírmalo si el sueldo rige desde otra fecha. Para presentarlos: IMSS / INFONAVIT → Movimientos afiliatorios → Detectar movimientos.</p>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn dark" onclick="exportControlSalarios()">⬇ Exportar Excel (todos los cambios)</button>
    </div>`,'lg');
}
function exportControlSalarios(){
  const {rows,wById,obraN,situacion,limiteDe}=window._CTRLSAL||{}; if(!rows||!rows.length){toast('No hay cambios que exportar.','err');return;}
  const R=[],S=[];
  R.push(['CONTROL DE CAMBIOS DE SALARIO — '+new Date().toLocaleDateString('es-MX')]);S.push(ST.title);
  R.push(['FECHA','TRABAJADOR','OBRA','SD ANTES','SD DESPUÉS','SDI ANTES','SDI DESPUÉS','SEMANAL ANTES','SEMANAL DESPUÉS','MOV. IMSS ACTUAL','¿ACUSE MOD.?','QUIÉN','LÍMITE IMSS','NSS','REGISTRO PATRONAL']);S.push(ST.head);
  const rs=[ST.cellC,ST.cell,ST.cell,ST.money,ST.money,ST.money,ST.money,ST.money,ST.money,ST.cellC,ST.cellC,ST.cell,ST.cellC,ST.cellC,ST.cellC];
  rows.forEach(h=>{const w=wById[h.trabajador_id]||{},a=h.datos_antes,b=h.datos_despues,sit=situacion(h);
    R.push([fmtD(fechaMexico(h.fecha)),h.trabajador_nombre,obraN(w.obra_id),
      _n(a?.sd)??'',_n(b?.sd)??'',_n(a?.sdi)??'',_n(b?.sdi)??'',_n(a?.sal_semanal)??'',_n(b?.sal_semanal)??'',
      w.movimiento_imss||'',sit==='SI'?'SÍ':sit==='FALTA'?'NO':'NO APLICA',h.usuario||'sistema',sit==='FALTA'?fmtD(limiteDe(h)):'',w.nss||'',w.id?rpDe(w)||'':'']);
    S.push(rs);});
  const ws=buildSheet(R,S,[12,30,22,11,11,11,11,12,12,22,11,24,12,14,16],[{s:{r:0,c:0},e:{r:0,c:14}}],[{hpt:24},{hpt:26}]);
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:1,c:0},e:{r:1+rows.length,c:14}})};
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'CAMBIOS DE SALARIO');
  wb.__auditObraIds=[...new Set(rows.map(h=>wById[h.trabajador_id]?.obra_id).filter(Boolean))];
  dl(wb,`CONTROL_CAMBIOS_SALARIO_${today()}.xlsx`);
  toast('Excel de control de salarios generado.','ok');
}

