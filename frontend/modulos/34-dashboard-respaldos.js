/* ---------- DASHBOARD Y REPORTE EJECUTIVO ---------- */
function _destroyDashCharts(){_DASHCHARTS.forEach(c=>{try{c.destroy();}catch(e){}});_DASHCHARTS=[];}
function _paletaObras(n){
  const base=['#14213d','#0b57d0','#0f7b4d','#c9a227','#b3261e','#7c3aed','#0aa3a3','#9a6700','#6b7482','#d4468c'];
  const out=[];for(let i=0;i<n;i++)out.push(base[i%base.length]);return out;
}
/* 2026-12-05 (rendimiento): el tablero lee sólo las columnas que usa (tablero, impresión y reporte ejecutivo) y comprueba
   cada fuente. Si trabajadores, cheques, créditos o acuses fallan o llegan incompletos, no se muestran indicadores (nunca
   ceros): aviso con la causa y «Reintentar». */
const DASH_COLUMNAS={
  trabajadores:'id,obra_id,estatus,periodo_pago,sal_semanal,fecha_alta,fecha_baja,fecha_reingreso,fecha_nacimiento,docs,puesto,observaciones,movimiento_imss,fecha_mov_imss',
  cheques:'id,obra_id,estatus,tipo_pago,importe,eliminado',descuentos:'id,obra_id,trabajador_id,recurrente,activo',
  acuses:'id,trabajador_id,obra_id,categoria,subtipo,fecha_doc,anulado'};
/* Acuses IMSS de los trabajadores del tablero: mismos lotes y filtros que cargarAcusesTrabajadores, columnas acotadas. */
async function dashLeerAcuses(trabajadores){
  const ids=[...new Set((trabajadores||[]).map(w=>w.id).filter(Boolean))],lotes=[];
  for(let i=0;i<ids.length;i+=100)lotes.push(ids.slice(i,i+100));
  const respuestas=new Array(lotes.length);let siguiente=0;
  await Promise.all(Array.from({length:Math.min(4,lotes.length)},async()=>{
    for(;;){const i=siguiente++;if(i>=lotes.length)return;
      respuestas[i]=await fetchAllRows(()=>sb.from('documentos').select(DASH_COLUMNAS.acuses).eq('categoria','ACUSE_IMSS').eq('anulado',false).in('trabajador_id',lotes[i]));}
  }));
  const fallo=respuestas.find(r=>r?.error||!Array.isArray(r?.data));
  return fallo?{data:null,error:fallo.error||{message:'Respuesta incompleta de acuses'}}:{data:respuestas.flatMap(r=>r.data),error:null};
}
async function openDashboard(){
  toast('Calculando indicadores...');
  const fallo=(fuente,e)=>fuente+': '+((typeof textoError==='function'?textoError(e):e?.message)||'respuesta incompleta');
  const mostrarError=motivos=>{
    window._DASH=null;window._DASHF=null;_destroyDashCharts();
    modal(`
    <div class="m-head"><h2>📊 Dashboard ejecutivo</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><div class="fhint" role="alert" style="color:var(--red)"><b>No se pudieron comprobar los datos del tablero.</b> No se muestran indicadores con información incompleta.
      <ul>${motivos.map(m=>`<li>${esc(m)}</li>`).join('')}</ul></div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button><button class="btn dark" id="dash-reintentar" onclick="openDashboard()">Reintentar</button></div>`,'md');
    toast('No se pudo comprobar el tablero: '+motivos[0],'err');
  };
  const [{data:tw,error:eTw},{data:ch,error:eCh},{data:ds,error:eDs}]=await Promise.all([
    fetchAllRows(()=>sb.from('trabajadores').select(DASH_COLUMNAS.trabajadores).eq('eliminado',false)),fetchAllRows(()=>sb.from('cheques').select(DASH_COLUMNAS.cheques)),fetchAllRows(()=>sb.from('descuentos').select(DASH_COLUMNAS.descuentos).eq('activo',true))]);
  const motivos=[];
  if(eTw||!Array.isArray(tw))motivos.push(fallo('Trabajadores',eTw));
  if(eCh||!Array.isArray(ch))motivos.push(fallo('Cheques',eCh));
  if(eDs||!Array.isArray(ds))motivos.push(fallo('Créditos activos',eDs));
  if(motivos.length){mostrarError(motivos);return;}
  const acuses=await dashLeerAcuses(tw);
  if(acuses.error){mostrarError([fallo('Acuses IMSS',acuses.error)]);return;}
  window._DASH={tw,ch:ch.filter(c=>!c.eliminado),ds,acuses:indiceAcusesIMSS(acuses.data),leido:fechaHoraMexico()};
  modal(`
    <div class="m-head"><h2>📊 Dashboard ejecutivo</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:14px;flex-wrap:wrap">
        <label for="dash-obra" style="font-size:12px;font-weight:700;color:var(--mut)">CENTRO:</label>
        <select id="dash-obra" onchange="renderDash(this.value)" style="max-width:280px">
          <option value="">Todos los centros</option>
          ${OBRAS.map(o=>`<option value="${o.id}">${esc(o.nombre)}</option>`).join('')}
        </select>
        <span style="font-size:11px;color:var(--mut)">Datos leídos el ${esc(window._DASH.leido)} (hora de México)</span>
      </div>
      <div id="dash-body"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn" onclick="imprimirDashboard()">🖨 Imprimir / PDF para junta</button>
      <button class="btn dark" onclick="exportReporteEjecutivo()">⬇ Reporte ejecutivo para junta (Excel)</button>
    </div>`,'xl');
  await renderDash('');
}
/* Un solo cálculo para la pantalla, la impresión y el Excel. Cada indicador dice qué cuenta y de qué pantalla sale.
   Altas, reingresos y bajas siguen la regla de «Movimientos semanales» con las fechas de la ficha: quien reingresa no cuenta
   como alta nueva y los pendientes tampoco. Semanas de lunes a domingo rotuladas por fecha: cada centro numera las suyas distinto. */
function dashModelo({tw,ch,ds,acuses,leido},obraId='',hoy=today()){
  const g=obraId?tw.filter(w=>w.obra_id===obraId):tw,de=e=>g.filter(w=>w.estatus===e),a=de('ACTIVO'),p=de('PENDIENTE'),b=de('BAJA');
  const dia=f=>String(f||'').slice(0,10),suma=(xs,k)=>xs.reduce((s,x)=>s+(Number(x[k])||0),0),periodo=k=>suma(a.filter(w=>(w.periodo_pago||'SEMANAL')===k),'sal_semanal');
  const movs=(desde,hasta)=>{const en=f=>dia(f)>=desde&&dia(f)<=hasta;let altas=0,reingresos=0,bajas=0;
    for(const w of g){if(en(w.fecha_reingreso))reingresos++;else if(en(w.fecha_alta)&&w.estatus!=='PENDIENTE')altas++;if(en(w.fecha_baja))bajas++;}return {altas,reingresos,bajas,dif:altas+reingresos-bajas};};
  const [anio,mes]=hoy.split('-').map(Number),iso=(y,m,d)=>new Date(Date.UTC(y,m,d)).toISOString().slice(0,10);
  const meses=[5,4,3,2,1,0].map(i=>{const desde=iso(anio,mes-1-i,1),hasta=iso(anio,mes-i,0),m=Number(desde.slice(5,7))-1;return {y:Number(desde.slice(0,4)),m,desde,hasta,label:MES[m].slice(0,3)+' '+desde.slice(2,4),...movs(desde,hasta)};});
  const lunes=retSumarDias(hoy,-((new Date(hoy+'T12:00:00Z').getUTCDay()+6)%7)),corta=f=>Number(f.slice(8,10))+' '+MES[Number(f.slice(5,7))-1].slice(0,3).toLowerCase();
  const semanas=Array.from({length:12},(_,k)=>{const desde=retSumarDias(lunes,-7*(11-k)),hasta=retSumarDias(desde,6);return {desde,hasta,label:desde.slice(0,7)===hasta.slice(0,7)?Number(desde.slice(8,10))+'–'+corta(hasta):corta(desde)+'–'+corta(hasta),...movs(desde,hasta)};});
  const mesActual=meses[5],rotMes=a.length?mesActual.bajas/a.length*100:0;
  const edades=a.map(w=>edad(w.fecha_nacimiento,new Date(hoy+'T12:00:00'))).filter(x=>x!==''),antig=a.map(w=>dia(iniAntig(w))).filter(Boolean).map(f=>Math.round((Date.parse(hoy)-Date.parse(f))/86400000/365.25*100)/100);
  const prom=xs=>xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:0,completos=a.filter(w=>docsOk(w)===DOCS.length).length;
  const chqPend=(ch||[]).filter(c=>(!obraId||c.obra_id===obraId)&&c.estatus==='PENDIENTE'),chqFin=chqPend.filter(c=>c.tipo_pago==='FINIQUITO');
  const activos=new Set(a.map(w=>w.id)),creditos=(ds||[]).filter(d=>d.recurrente&&activos.has(d.trabajador_id));
  const porCotejar=a.filter(w=>{const e=estadoAcuseIMSS(w,'ALTA',acuses);return !e.ok&&e.porCotejar;}).length,sinAcuse=a.filter(w=>!tieneAcuseAltaImportado(w,acuses)).length;
  const puestos=new Map();a.forEach(w=>{const k=puestoNombre(w)||'(SIN PUESTO)';puestos.set(k,(puestos.get(k)||0)+1);});
  const orden=[...puestos].sort((x,y)=>y[1]-x[1]),puestoTop=orden.slice(0,7),resto=orden.slice(7).reduce((s,x)=>s+x[1],0);if(resto)puestoTop.push(['Otros',resto]);
  const rangos=[{l:'< 1 año',min:0,max:1,n:0},{l:'1-3 años',min:1,max:3,n:0},{l:'3-5 años',min:3,max:5,n:0},{l:'5+ años',min:5,max:999,n:0}];
  antig.forEach(y=>{const r=rangos.find(r=>y>=r.min&&y<r.max);if(r)r.n++;});
  const repseCount={VIGENTE:0,'POR VENCER':0,VENCIDO:0,'SIN CAPTURAR':0,'NO APLICA':0};(CONTRATISTAS||[]).forEach(c=>{const est=repseEstatus(c);repseCount[est]=(repseCount[est]||0)+1;});
  const obra=OBRAS.find(o=>o.id===obraId),razones=[...new Set((obra?[obra]:OBRAS).map(o=>razonSocialEmpresa(empresaDeObra(o))))];
  const mesTxt=MES[mesActual.m].toLowerCase()+' '+mesActual.y,quincenal=periodo('QUINCENAL');
  /* k: clave · t: rótulo · v: valor · f: formato (n número, $ dinero, % porcentaje, d un decimal) · c: color · de: qué cuenta y de dónde sale */
  const indicadores=[
    {k:'activos',t:'Activos',v:a.length,f:'n',c:'g',de:'Fichas del padrón con estatus Activo.'},
    {k:'pendientes',t:'Pendientes',v:p.length,f:'n',c:'a',de:'Fichas del padrón con estatus Pendiente.'},
    {k:'bajas',t:'Bajas acumuladas',v:b.length,f:'n',c:'r',de:'Fichas del padrón con estatus Baja, de cualquier fecha.'},
    {k:'altasMes',t:'Altas nuevas de '+mesTxt,v:mesActual.altas,f:'n',c:'g',de:'Fecha de ingreso de la ficha dentro del mes, sin pendientes. Como en «Movimientos semanales», quien reingresa va aparte.'},
    {k:'reingresosMes',t:'Reingresos de '+mesTxt,v:mesActual.reingresos,f:'n',c:'g',de:'Fecha de reingreso de la ficha dentro del mes.'},
    {k:'bajasMes',t:'Bajas de '+mesTxt,v:mesActual.bajas,f:'n',c:'r',de:'Última fecha de baja de la ficha dentro del mes. Si alguien salió y volvió varias veces, todos sus ciclos están en «Movimientos semanales».'},
    {k:'rotacion',t:'Rotación del mes',v:rotMes,f:'%',c:rotMes>=5?'r':rotMes>=2?'a':'g',de:'Bajas del mes entre activos de hoy.'},
    {k:'nominaSemanal',t:'Sueldos semanales de activos',v:periodo('SEMANAL'),f:'$',c:'b',de:'Suma del neto por semana de las fichas activas. No es la nómina pagada: ésa está en Nómina → Resumen por contratista y en los cierres.'},
    ...(quincenal?[{k:'nominaQuincenal',t:'Sueldos quincenales de activos',v:quincenal,f:'$',c:'b',de:'Suma del neto por quincena de las fichas activas de pago quincenal.'}]:[]),
    {k:'cheques',t:'Cheques por expedir',v:chqPend.length,f:'n',c:'a',de:'Cheques pendientes de folio en la pantalla de Cheques, de cualquier semana.'},
    {k:'chequesMonto',t:'Importe de cheques por expedir',v:suma(chqPend,'importe'),f:'$',c:'a',de:'Suma de esos cheques.'},
    {k:'finiquitos',t:'… de ellos, de finiquito',v:chqFin.length,f:'n',c:'a',de:'Los mismos cheques por expedir cuyo pago es un finiquito.'},
    {k:'finiquitosMonto',t:'Importe de cheques de finiquito',v:suma(chqFin,'importe'),f:'$',c:'a',de:'Suma de esos cheques de finiquito.'},
    {k:'creditos',t:'Créditos de activos',v:creditos.length,f:'n',c:'r',de:'INFONAVIT, FONACOT y otros descuentos fijos vigentes de trabajadores activos.'},
    {k:'edad',t:'Edad promedio',v:Math.round(prom(edades)),f:'n',c:'',de:'Años cumplidos de los activos con fecha de nacimiento.'},
    {k:'antiguedad',t:'Antigüedad promedio (años)',v:prom(antig),f:'d',c:'',de:'Desde el último ingreso (reingreso si lo hay) de los activos.'},
    {k:'expedientes',t:'Expedientes completos',v:a.length?completos/a.length*100:0,f:'%',c:a.length&&completos/a.length>=.8?'g':'a',de:'Activos con todos los documentos marcados como entregados en su ficha.'},
    {k:'sinAcuse',t:'Sin acuse IMSS confirmado',v:sinAcuse,f:'n',c:'r',de:'Activos sin acuse de alta confirmado'+(porCotejar?'; '+porCotejar+' ya tienen un acuse importado por cotejar':'')+'.'}];
  return {obraId,hoy,leido:leido||fechaHoraMexico(),ambito:obra?.nombre||'TODOS LOS CENTROS',razones,g,a,p,b,indicadores,chqPend,chqFin,creditos,semanas,meses,puestoTop,
    porObra:OBRAS.map(o=>({id:o.id,nombre:o.nombre,n:tw.filter(w=>w.obra_id===o.id&&w.estatus==='ACTIVO').length})),rangos,repseCount,porCotejar,sinAcuse};
}
const dashValor=i=>i.f==='$'?'$'+money(i.v):i.f==='%'?i.v.toFixed(1)+'%':i.f==='d'?i.v.toFixed(1):Number(i.v).toLocaleString('es-MX');
async function renderDash(obraId){
  if(!window._DASH?.tw)return;
  _destroyDashCharts();
  const M=dashModelo(window._DASH,obraId),{indicadores,semanas,meses,puestoTop,porObra,rangos,repseCount}=M;
  window._DASHF=M;
  const tarjeta=(titulo,id)=>'<div style="background:var(--card);border:1px solid var(--border);border-radius:10px;padding:14px;min-width:0"><div style="font-size:12px;font-weight:700;color:var(--navy);margin-bottom:8px">'+titulo+'</div><div style="height:220px;position:relative;min-width:0"><canvas id="'+id+'" style="max-width:100%"></canvas></div></div>';

  $('dash-body').innerHTML=`
    <div class="stats" style="margin-bottom:16px">
      ${indicadores.map(i=>`<div class="stat ${i.c}" title="${esc(i.de)}"><div class="n">${dashValor(i)}</div><div class="l">${esc(i.t)}</div></div>`).join('')}
    </div>
    <details style="margin-bottom:14px"><summary style="cursor:pointer;font-weight:600">Qué cuenta cada cifra y de dónde sale</summary>
      <div class="tbl-wrap"><table style="min-width:0"><tbody>${indicadores.map(i=>`<tr><td><b>${esc(i.t)}</b></td><td style="white-space:normal">${esc(i.de)}</td></tr>`).join('')}</tbody></table></div></details>
    <div class="sect">Panorama visual</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:18px;margin-bottom:14px">
      ${tarjeta('ACTIVOS POR CENTRO · TODOS','ch-obra')}
      ${tarjeta('DISTRIBUCIÓN POR PUESTO'+(obraId?' · centro seleccionado':''),'ch-puesto')}
      ${tarjeta('ALTAS, REINGRESOS Y BAJAS · ÚLTIMAS 12 SEMANAS','ch-sem')}
      ${tarjeta('ALTAS, REINGRESOS Y BAJAS · ÚLTIMOS 6 MESES','ch-mes')}
      ${tarjeta('ANTIGÜEDAD DE LA PLANTILLA ACTIVA','ch-ant')}
      ${tarjeta('CUMPLIMIENTO REPSE · TODOS LOS CONTRATISTAS','ch-repse')}
    </div>
    <div class="sect">Detalle por semana (lunes a domingo)</div>
    <div style="max-height:170px;overflow:auto;border:1px solid var(--border);border-radius:8px;padding:6px 10px">
    ${semanas.map(s=>`<div style="display:grid;grid-template-columns:110px 1fr 50px;gap:8px;padding:3px 0;font-size:11.5px">
      <b>${s.label}</b><span style="color:var(--mut)">+${s.altas} altas / +${s.reingresos} reingresos / −${s.bajas} bajas</span>
      <span style="color:${s.dif>=0?'var(--green)':'var(--red)'};font-weight:700">${s.dif>=0?'+':''}${s.dif}</span></div>`).join('')}
    </div>
  `;

  try{
    if(typeof Chart==='undefined')throw new Error('Chart.js no cargó (revisa tu conexión a internet — el dashboard necesita cargar una librería externa una sola vez).');
    const legendBottom={position:'bottom',labels:{font:{size:11},boxWidth:12}};
    const baseOpt={responsive:true,maintainAspectRatio:false};
    _DASHCHARTS.push(new Chart($('ch-obra'),{type:'doughnut',data:{labels:porObra.map(x=>x.nombre),datasets:[{data:porObra.map(x=>x.n),backgroundColor:_paletaObras(porObra.length)}]},options:{...baseOpt,plugins:{legend:legendBottom}}}));
    _DASHCHARTS.push(new Chart($('ch-puesto'),{type:'doughnut',data:{labels:puestoTop.map(x=>x[0]),datasets:[{data:puestoTop.map(x=>x[1]),backgroundColor:_paletaObras(puestoTop.length)}]},options:{...baseOpt,plugins:{legend:legendBottom}}}));
    _DASHCHARTS.push(new Chart($('ch-sem'),{type:'bar',data:{labels:semanas.map(s=>s.label),datasets:[{label:'Altas',data:semanas.map(s=>s.altas),backgroundColor:'#0f7b4d'},{label:'Reingresos',data:semanas.map(s=>s.reingresos),backgroundColor:'#7fb89d'},{label:'Bajas',data:semanas.map(s=>s.bajas),backgroundColor:'#b3261e'}]},options:{...baseOpt,plugins:{legend:legendBottom}}}));
    _DASHCHARTS.push(new Chart($('ch-mes'),{type:'bar',data:{labels:meses.map(m=>m.label),datasets:[{label:'Altas',data:meses.map(m=>m.altas),backgroundColor:'#0f7b4d'},{label:'Reingresos',data:meses.map(m=>m.reingresos),backgroundColor:'#7fb89d'},{label:'Bajas',data:meses.map(m=>m.bajas),backgroundColor:'#b3261e'}]},options:{...baseOpt,plugins:{legend:legendBottom}}}));
    _DASHCHARTS.push(new Chart($('ch-ant'),{type:'bar',data:{labels:rangos.map(r=>r.l),datasets:[{label:'Trabajadores',data:rangos.map(r=>r.n),backgroundColor:'#c9a227'}]},options:{...baseOpt,plugins:{legend:{display:false}}}}));
    _DASHCHARTS.push(new Chart($('ch-repse'),{type:'doughnut',data:{labels:Object.keys(repseCount),datasets:[{data:Object.values(repseCount),backgroundColor:['#0f7b4d','#9a6700','#b3261e','#6b7482','#0b57d0']}]},options:{...baseOpt,plugins:{legend:legendBottom}}}));
  }catch(e){
    toast('No se pudieron dibujar las gráficas: '+e.message,'err');
    ['ch-obra','ch-puesto','ch-sem','ch-mes','ch-ant','ch-repse'].forEach(id=>{const c=$(id);if(c&&c.parentElement)c.parentElement.innerHTML='<div style="color:var(--mut);font-size:11.5px;padding:20px;text-align:center">No se pudo cargar la gráfica (revisa tu conexión a internet).</div>';});
  }
}
function imprimirDashboard(){
  const F=window._DASHF;
  if(!F){toast('Espera a que cargue el dashboard.','err');return;}
  const obraNom=F.ambito;
  const bar=(v,max)=>`<span style="display:inline-block;background:#eef1f5;border-radius:4px;height:9px;overflow:hidden;width:130px;vertical-align:middle;margin-right:8px"><span style="display:block;width:${max?Math.round(v/max*100):0}%;background:#14213d;height:100%"></span></span>`;
  const maxObra=Math.max(...F.porObra.map(x=>x.n),1);
  const html=`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Dashboard ejecutivo · ${esc(obraNom)}</title>
  <style>
    body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#1c2430;max-width:920px;margin:26px auto;padding:0 24px}
    h1{font-size:18px;color:#14213d;margin-bottom:2px} .sub{color:#6b7482;font-size:11px;margin-bottom:16px}
    .sect{font-size:11px;font-weight:800;color:#14213d;text-transform:uppercase;letter-spacing:.6px;border-bottom:2px solid #c9a227;padding-bottom:4px;margin:18px 0 8px}
    table{width:100%;border-collapse:collapse;font-size:11.5px} td,th{padding:4px 6px;border-bottom:1px solid #e3e6ea;text-align:left}
    .stats{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px}
    .stat{border:1px solid #e3e6ea;border-radius:7px;padding:8px 14px;min-width:112px}
    .n{font-size:16px;font-weight:800;color:#14213d} .l{font-size:9px;color:#6b7482;text-transform:uppercase;letter-spacing:.3px}
    @media print{body{margin:8mm auto}}
  </style></head><body>
  <h1>📊 Dashboard ejecutivo de personal</h1>
  <div class="sub">${esc(F.razones.join(' / '))} · ${esc(obraNom)} · Datos leídos el ${esc(F.leido)} (hora de México)</div>
  <div class="stats">
    ${F.indicadores.map(i=>`<div class="stat"><div class="n">${dashValor(i)}</div><div class="l">${esc(i.t)}</div></div>`).join('')}
  </div>
  <div class="sect">Activos por centro (todos)</div>
  <table>${F.porObra.map(x=>`<tr><td style="width:220px">${esc(x.nombre)}</td><td>${bar(x.n,maxObra)}</td><td><b>${x.n}</b></td></tr>`).join('')}</table>
  <div class="sect">Distribución por puesto${F.obraId?' · centro seleccionado':''}</div>
  <table>${F.puestoTop.map(x=>`<tr><td>${esc(x[0])}</td><td><b>${x[1]}</b></td></tr>`).join('')}</table>
  <div class="sect">Altas, reingresos y bajas · últimas 12 semanas (lunes a domingo)</div>
  <table><tr><th>Semana</th><th>Altas</th><th>Reingresos</th><th>Bajas</th><th>Dif.</th></tr>${F.semanas.map(s=>`<tr><td>${s.label}</td><td>+${s.altas}</td><td>+${s.reingresos}</td><td>−${s.bajas}</td><td>${s.dif}</td></tr>`).join('')}</table>
  <div class="sect">Altas, reingresos y bajas · últimos 6 meses</div>
  <table><tr><th>Mes</th><th>Altas</th><th>Reingresos</th><th>Bajas</th><th>Dif.</th></tr>${F.meses.map(m=>`<tr><td>${m.label}</td><td>+${m.altas}</td><td>+${m.reingresos}</td><td>−${m.bajas}</td><td>${m.dif}</td></tr>`).join('')}</table>
  <div class="sect">Antigüedad de la plantilla activa</div>
  <table>${F.rangos.map(r=>`<tr><td>${r.l}</td><td><b>${r.n}</b></td></tr>`).join('')}</table>
  <div class="sect">Cumplimiento REPSE (bitácora interna de contratistas)</div>
  <table>${Object.entries(F.repseCount).map(([k,v])=>`<tr><td>${k}</td><td><b>${v}</b></td></tr>`).join('')}</table>
  <div class="sect">Qué cuenta cada cifra y de dónde sale</div>
  <table>${F.indicadores.map(i=>`<tr><td><b>${esc(i.t)}</b></td><td>${esc(i.de)}</td></tr>`).join('')}</table>
  <p style="font-size:9.5px;color:#6b7482;margin-top:18px">Documento generado por la Base de Trabajadores PLATINUM, uso interno para junta directiva.</p>
  <script>window.onload=()=>window.print()<\/script></body></html>`;
  const win=window.open('','_blank');
  if(!win){toast('Tu navegador bloqueó la ventana. Permite ventanas emergentes para este sitio.','err');return;}
  win.document.write(html);win.document.close();
}
/* ================== REPORTE EJECUTIVO "PRO" (v25) ==================
   Nivel Excel/Power BI profesional: fórmulas REALES de Excel (COUNTIFS,
   SUMIFS, AVERAGEIFS, DATEDIF, TODAY) que recalculan solas al abrir el
   archivo — no números congelados — más tabla con filtros, encabezados
   congelados y barras de datos NATIVAS de Excel (conditional formatting,
   se ven como mini-gráficas dentro de la celda). Los objetos de gráfica
   flotante (los de "Insertar > Gráfica") requieren SheetJS Pro (de paga)
   y no están disponibles aquí porque la base se mantiene 100% gratuita;
   las barras de datos nativas son el sustituto profesional estándar
   cuando no se dispone de esa función de pago.
   Estas funciones son EXCLUSIVAS de este reporte: no tocan buildSheet(),
   ST(), BORD ni dl(), que usa el resto de la app, para no arriesgar
   ninguna otra exportación existente. ==================================== */
const STX={
  cellAlt:{font:{sz:10,name:'Calibri'},fill:{fgColor:{rgb:'F6F7F9'}},border:BORD,alignment:{vertical:'center'}},
  cellAltC:{font:{sz:10,name:'Calibri'},fill:{fgColor:{rgb:'F6F7F9'}},border:BORD,alignment:{horizontal:'center',vertical:'center'}},
  moneyAlt:{font:{sz:10,name:'Calibri'},fill:{fgColor:{rgb:'F6F7F9'}},border:BORD,alignment:{horizontal:'right',vertical:'center'},numFmt:'$#,##0.00'},
  pct:{font:{sz:10,name:'Calibri'},border:BORD,alignment:{horizontal:'right',vertical:'center'},numFmt:'0.0%'},
  kpiLabel:{font:{bold:true,sz:10,color:{rgb:'14213D'},name:'Calibri'},fill:{fgColor:{rgb:'E8EFFC'}},border:BORD,alignment:{vertical:'center',indent:1}},
  kpiVal:{font:{bold:true,sz:12,color:{rgb:'0B57D0'},name:'Calibri'},border:BORD,alignment:{horizontal:'right',vertical:'center'},numFmt:'#,##0'},
  kpiValMoney:{font:{bold:true,sz:12,color:{rgb:'0F7B4D'},name:'Calibri'},border:BORD,alignment:{horizontal:'right',vertical:'center'},numFmt:'$#,##0.00'},
  kpiValPct:{font:{bold:true,sz:12,color:{rgb:'9A6700'},name:'Calibri'},border:BORD,alignment:{horizontal:'right',vertical:'center'},numFmt:'0.0%'},
};
function buildSheetPro(rows,styles,widths,merges,rowHeights){
  const ws=XLSX.utils.aoa_to_sheet(rows,{cellDates:true});
  if(widths)ws['!cols']=widths.map(w=>({wch:w}));
  if(merges)ws['!merges']=merges;
  if(rowHeights)ws['!rows']=rowHeights;
  ws['!margins']={left:0.25,right:0.25,top:0.3,bottom:0.3,header:0.1,footer:0.1};
  styles.forEach((rowSt,r)=>{
    if(!rowSt)return;
    rows[r].forEach((_,c)=>{
      const addr=XLSX.utils.encode_cell({r,c});
      if(!ws[addr])ws[addr]={t:'s',v:''};
      ws[addr].s=Array.isArray(rowSt)?(rowSt[c]||ST.cell):rowSt;
    });
  });
  return ws;
}
function cfDataBar(ref,colorHex){
  return `<conditionalFormatting sqref="${ref}"><cfRule type="dataBar" priority="1"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="FF${colorHex}"/></dataBar></cfRule></conditionalFormatting>`;
}
async function dlDashboardXlsx(wb,name,porHoja){
  let out=null,aviso='';
  if(window.JSZip)try{
    const data=XLSX.write(wb,{type:'array',bookType:'xlsx'});
    const zip=await JSZip.loadAsync(data);
    for(let idx=0;idx<wb.SheetNames.length;idx++){
      const cfg=porHoja[wb.SheetNames[idx]]; if(!cfg)continue;
      const f=`xl/worksheets/sheet${idx+1}.xml`; const file=zip.file(f); if(!file)continue;
      let xml=await file.async('string');
      if(cfg.freezeRow){
        const pane=`<pane ySplit="${cfg.freezeRow}" topLeftCell="A${cfg.freezeRow+1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${cfg.freezeRow+1}" sqref="A${cfg.freezeRow+1}"/>`;
        xml=xml.replace(/<sheetView([^>]*)\/>/,`<sheetView$1>${pane}</sheetView>`);
      }
      if(cfg.dataBars&&cfg.dataBars.length){
        const cf=cfg.dataBars.map(d=>cfDataBar(d.ref,d.color)).join('');
        if(/<\/mergeCells>/.test(xml))xml=xml.replace(/(<\/mergeCells>)/,'$1'+cf);
        else if(/<autoFilter[^>]*\/>/.test(xml))xml=xml.replace(/(<autoFilter[^>]*\/>)/,'$1'+cf);
        else xml=xml.replace(/(<\/sheetData>)/,'$1'+cf);
      }
      zip.file(f,xml);
    }
    // mismo ajuste de impresión que el resto de la app (horizontal + ajustar ancho)
    const files=Object.keys(zip.files).filter(x=>/^xl\/worksheets\/sheet\d+\.xml$/.test(x));
    for(const f of files){
      let xml=await zip.file(f).async('string');
      // Escala EDITABLE: quitamos fitToPage (bloqueaba "Ajustar al %" en Excel) y
      // usamos modo "Ajustar a N% del tamaño normal" (scale). Así el usuario puede
      // cambiar la escala de impresión. Orientación horizontal por default.
      xml=xml.replace(/<pageSetUpPr[^>]*\/>/g,'');
      const ps='<pageSetup paperSize="1" orientation="landscape" scale="100"/>';
      if(/<pageSetup[ \/>]/.test(xml))xml=xml.replace(/<pageSetup[^>]*\/>/,ps);
      else if(/<pageMargins[^>]*\/>/.test(xml))xml=xml.replace(/(<pageMargins[^>]*\/>)/,'$1'+ps);
      else{
        const ins='<pageMargins left="0.25" right="0.25" top="0.3" bottom="0.3" header="0.1" footer="0.1"/>'+ps;
        const pos=xml.search(/<(headerFooter|rowBreaks|colBreaks|drawing|ignoredErrors|tableParts|extLst)[ \/>]/);
        if(pos>=0)xml=xml.slice(0,pos)+ins+xml.slice(pos);
        else xml=xml.replace('</worksheet>',ins+'</worksheet>');
      }
      zip.file(f,xml);
    }
    await aplicarMarcaCorporativaXlsx(zip,wb);
    out=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }catch(e){console.error(e);aviso='Reporte generado, pero no fue posible incrustar la marca corporativa.';}
  await registrarExportacion(wb,name);
  if(out){
    const a=document.createElement('a');a.href=URL.createObjectURL(out);a.download=name;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }else dlPlain(wb,name);
  if(aviso)toast(aviso,'err');
}
/* Sale del mismo cálculo que la pantalla (dashModelo): mismo centro, mismas definiciones y la misma lectura. Las fórmulas
   trabajan sobre la hoja BASE y traen ya escrito el valor que mostró la pantalla. */
async function exportReporteEjecutivo(){
  const M=window._DASHF;if(!M){toast('Espera a que cargue el dashboard.','err');return;}
  const {acuses}=window._DASH,filas=M.g,wb=XLSX.utils.book_new(),porHoja={},lastRow=Math.max(2,filas.length+1);
  wb.__auditObraIds=M.obraId?[M.obraId]:OBRAS.map(o=>o.id);
  const fecha=v=>v?new Date(v+'T12:00'):'',dato=(v,f)=>({t:'n',v:Number(v)||0,f}),dt=f=>{const [y,m,d]=f.split('-').map(Number);return `DATE(${y},${m},${d})`;};

  /* ---------- Hoja BASE: una fila por trabajador ---------- */
  const rb=[['CENTRO','ESTATUS','PUESTO','PERIODO','SALARIO PERIODO','FECHA ALTA','FECHA BAJA','FECHA NAC.','EDAD','ANTIGÜEDAD (AÑOS)','EXPEDIENTE','ACUSE IMSS','FECHA REINGRESO']];
  const sbz=[ST.head];
  filas.forEach((w,i)=>{
    const o=OBRAS.find(x=>x.id===w.obra_id),r=i+2,alt=i%2===1,ini=String(iniAntig(w)||'').slice(0,10),e=edad(w.fecha_nacimiento,new Date(M.hoy+'T12:00:00'));
    rb.push([o?o.nombre:'',w.estatus,puestoNombre(w)||'(SIN PUESTO)',w.periodo_pago||'SEMANAL',Number(w.sal_semanal)||0,fecha(w.fecha_alta),fecha(w.fecha_baja),fecha(w.fecha_nacimiento),
      e===''?'':{t:'n',v:e,f:`DATEDIF(H${r},TODAY(),"y")`,z:'0'},
      ini?{t:'n',v:Math.round((Date.parse(M.hoy)-Date.parse(ini))/86400000/365.25*100)/100,f:`ROUND((TODAY()-IF(M${r}="",F${r},M${r}))/365.25,2)`,z:'0.0'}:'',
      docsOk(w)===DOCS.length?'COMPLETO':'INCOMPLETO',tieneAcuseAltaImportado(w,acuses)?'CON ACUSE':estadoAcuseIMSS(w,'ALTA',acuses).porCotejar?'POR COTEJAR':'SIN ACUSE',fecha(w.fecha_reingreso)]);
    sbz.push(alt?[STX.cellAlt,STX.cellAltC,STX.cellAlt,STX.cellAltC,STX.moneyAlt,...Array(8).fill(STX.cellAltC)]
                :[ST.cell,ST.cellC,ST.cell,ST.cellC,ST.money,...Array(8).fill(ST.cellC)]);
  });
  const wsBase=buildSheetPro(rb,sbz,[26,11,20,11,16,12,12,12,7,14,12,12,14]);
  wsBase['!autofilter']={ref:`A1:M${lastRow}`};
  XLSX.utils.book_append_sheet(wb,wsBase,'BASE');
  porHoja['BASE']={freezeRow:1};
  const col=c=>`BASE!$${c}$2:$${c}$${lastRow}`,A_=col('A'),B=col('B'),C_=col('C'),D=col('D'),E=col('E'),F=col('F'),G=col('G'),I=col('I'),J=col('J'),K=col('K'),L=col('L'),R=col('M');
  const en=(c,d,h)=>`${c},">="&${dt(d)},${c},"<"&${dt(retSumarDias(h,1))}`,fAltas=(d,h)=>`COUNTIFS(${en(F,d,h)},${B},"<>PENDIENTE")-COUNTIFS(${en(F,d,h)},${en(R,d,h)},${B},"<>PENDIENTE")`,fRe=(d,h)=>`COUNTIFS(${en(R,d,h)})`,fBajas=(d,h)=>`COUNTIFS(${en(G,d,h)})`,ACT=`COUNTIF(${B},"ACTIVO")`;
  const titulo=t=>t+' — '+M.ambito,mes=M.meses[5];

  /* ---------- Hoja RESUMEN: los mismos indicadores de la pantalla, con su definición ---------- */
  const formulas={activos:ACT,pendientes:`COUNTIF(${B},"PENDIENTE")`,bajas:`COUNTIF(${B},"BAJA")`,altasMes:fAltas(mes.desde,mes.hasta),reingresosMes:fRe(mes.desde,mes.hasta),bajasMes:fBajas(mes.desde,mes.hasta),
    rotacion:`IFERROR(${fBajas(mes.desde,mes.hasta)}/${ACT},0)`,nominaSemanal:`SUMIFS(${E},${B},"ACTIVO",${D},"SEMANAL")`,nominaQuincenal:`SUMIFS(${E},${B},"ACTIVO",${D},"QUINCENAL")`,
    edad:`IFERROR(ROUND(AVERAGEIFS(${I},${B},"ACTIVO"),0),0)`,antiguedad:`IFERROR(ROUND(AVERAGEIFS(${J},${B},"ACTIVO"),1),0)`,expedientes:`IFERROR(COUNTIFS(${K},"COMPLETO",${B},"ACTIVO")/${ACT},0)`,
    sinAcuse:`COUNTIFS(${L},"<>CON ACUSE",${B},"ACTIVO")`};
  const rr=[],sr=[];
  rr.push(['REPORTE EJECUTIVO DE PERSONAL — '+M.razones.join(' / ').toUpperCase(),'','']); sr.push(ST.title);
  rr.push([M.ambito+' · datos leídos el '+M.leido+' (hora de México) · mismas cifras que la pantalla; edad y antigüedad se recalculan al abrir otro día','','']); sr.push(ST.sub);
  rr.push([]); sr.push(null);
  rr.push(['INDICADOR','VALOR','QUÉ CUENTA Y DE DÓNDE SALE']); sr.push([ST.head,ST.head,ST.head]);
  const nota={...ST.cell,alignment:{wrapText:true,vertical:'center'}};
  M.indicadores.forEach(i=>{const v=i.f==='%'?i.v/100:i.f==='d'?Math.round(i.v*10)/10:i.v,f=formulas[i.k];
    rr.push([i.t,f?dato(v,f):{t:'n',v},i.de]);sr.push([STX.kpiLabel,i.f==='$'?STX.kpiValMoney:i.f==='%'?STX.kpiValPct:i.f==='d'?{...STX.kpiVal,numFmt:'0.0'}:STX.kpiVal,nota]);});
  rr.push([]); sr.push(null);
  rr.push(['ACTIVOS POR CENTRO','','']); sr.push([ST.sect,ST.sect,ST.sect]);
  rr.push(['CENTRO','ACTIVOS','']); sr.push([ST.head,ST.head,ST.head]);
  const obraStart=rr.length+1,centros=M.porObra.filter(o=>M.obraId?o.id===M.obraId:true);
  centros.forEach(o=>{rr.push([o.nombre,dato(o.n,`COUNTIFS(${A_},"${o.nombre.replace(/"/g,'""')}",${B},"ACTIVO")`),'']);sr.push([ST.cell,STX.kpiVal,ST.cell]);});
  const obraEnd=rr.length;
  rr.push(['TOTAL',dato(centros.reduce((s,o)=>s+o.n,0),`SUM(B${obraStart}:B${obraEnd})`),'']); sr.push([ST.total,{...ST.totalMoney,numFmt:'#,##0'},ST.total]);
  const wsResumen=buildSheetPro(rr,sr,[44,18,96],[0,1].map(r=>({s:{r,c:0},e:{r,c:2}})));
  XLSX.utils.book_append_sheet(wb,wsResumen,'RESUMEN');
  porHoja['RESUMEN']={dataBars:[{ref:`B${obraStart}:B${obraEnd}`,color:'1F6FEB'}]};

  /* ---------- Hoja PUESTOS ---------- */
  const rp=[],sp=[];
  rp.push([titulo('DISTRIBUCIÓN DE PUESTOS, ACTIVOS'),'','']); sp.push([ST.title,ST.title,ST.title]);
  rp.push(['PUESTO','ACTIVOS','SALARIO PROMEDIO (PERIODO)']); sp.push([ST.head,ST.head,ST.head]);
  const puestoDe=w=>puestoNombre(w)||'(SIN PUESTO)',puestos=[...new Set(filas.map(puestoDe))].sort(),puestoStart=rp.length+1;
  puestos.forEach(p=>{
    const pq=p.replace(/"/g,'""'),de=M.a.filter(w=>puestoDe(w)===p);
    rp.push([p,dato(de.length,`COUNTIFS(${C_},"${pq}",${B},"ACTIVO")`),dato(de.length?de.reduce((s,w)=>s+(Number(w.sal_semanal)||0),0)/de.length:0,`IFERROR(AVERAGEIFS(${E},${C_},"${pq}",${B},"ACTIVO"),0)`)]);
    sp.push([ST.cell,STX.kpiVal,ST.money]);
  });
  const puestoEnd=rp.length;
  const wsPuestos=buildSheetPro(rp,sp,[28,10,24],[{s:{r:0,c:0},e:{r:0,c:2}}]);
  wsPuestos['!autofilter']={ref:`A2:C${puestoEnd}`};
  XLSX.utils.book_append_sheet(wb,wsPuestos,'PUESTOS');
  porHoja['PUESTOS']={freezeRow:2,dataBars:[{ref:`B${puestoStart}:B${puestoEnd}`,color:'0F7B4D'}]};

  /* ---------- Hojas ROTACION (6 meses) y SEMANAS (12, lunes a domingo): los mismos periodos de la pantalla ---------- */
  const hojaPeriodos=(nombre,encabezado,titulo1,periodos,rotulo,color,extra)=>{
    const rows=[[titulo1,...Array(encabezado.length-1).fill('')],encabezado],styles=[ST.title,ST.head],ini=3;
    periodos.forEach(x=>{const r=rows.length+1;rows.push([...rotulo(x),dato(x.altas,fAltas(x.desde,x.hasta)),dato(x.reingresos,fRe(x.desde,x.hasta)),dato(x.bajas,fBajas(x.desde,x.hasta)),...extra(x,r)]);
      styles.push(encabezado.map((h,i)=>/%/.test(h)?STX.pct:/^(DEL|AL) /.test(h)?ST.cellC:i?{...ST.cellC,numFmt:'0'}:ST.cell));});
    const ws=buildSheetPro(rows,styles,encabezado.map((h,i)=>i?Math.max(12,h.length+2):18),[{s:{r:0,c:0},e:{r:0,c:encabezado.length-1}}]);
    XLSX.utils.book_append_sheet(wb,ws,nombre);porHoja[nombre]={freezeRow:2,dataBars:[{ref:`${color[0]}${ini}:${color[0]}${rows.length}`,color:color[1]}]};
  };
  hojaPeriodos('ROTACION',['MES','ALTAS','REINGRESOS','BAJAS','DIFERENCIA','% ROTACIÓN (bajas/activos)'],titulo('ROTACIÓN DE PERSONAL, ÚLTIMOS 6 MESES'),M.meses,x=>[MES[x.m]+' '+x.y],['E','B3261E'],
    (x,r)=>[dato(x.dif,`B${r}+C${r}-D${r}`),dato(M.a.length?x.bajas/M.a.length:0,`IFERROR(D${r}/${ACT},0)`)]);
  hojaPeriodos('SEMANAS',['SEMANA','DEL (LUNES)','AL (DOMINGO)','ALTAS','REINGRESOS','BAJAS','DIFERENCIA'],titulo('ALTAS, REINGRESOS Y BAJAS, ÚLTIMAS 12 SEMANAS'),M.semanas,x=>[x.label,fecha(x.desde),fecha(x.hasta)],['G','0B57D0'],
    (x,r)=>[dato(x.dif,`D${r}+E${r}-F${r}`)]);

  try{await dlDashboardXlsx(wb,'REPORTE_EJECUTIVO_PERSONAL_'+(M.obraId?M.ambito.replace(/[^A-ZÑ0-9]+/gi,'_').slice(0,30)+'_':'')+today()+'.xlsx',porHoja);}catch(e){return;}
  toast('Reporte ejecutivo descargado: '+M.ambito+', con las cifras de la pantalla.','ok');
}

/* ---------- RESPALDO DE TRABAJADORES (fichas) ----------
   Un Excel con una hoja por centro de trabajo, una fila por trabajador y una columna por dato visible en su ficha.
   Sólo lee centros, trabajadores, cuadrillas y las fechas de ingreso/bajas/reingresos (RPC respaldo_movimientos_laborales,
   que devuelve únicamente fechas y motivo de baja): no lee acuses, recibos, XML, pagos ni documentos. El estado del
   expediente documental (INE, CURP, …) sale del propio registro del trabajador. El respaldo integral sigue disponible en
   window.PLATINUM_RESPALDO para auditoría. */
const RF_TEXTO=new Set(['CURP','RFC','NSS','C.P.','Teléfono','Cuenta','CLABE','Número de tarjeta','Registro patronal','Teléfono del beneficiario']);
const RF_DINERO=new Set(['SD','SDI (SBC)','Salario del periodo','Monto de finiquito']);
const RF_COLUMNAS_TRAB='id,obra_id,siroc,no_trab,estatus,primer_apellido,segundo_apellido,nombres,curp,rfc,nss,fecha_nacimiento,genero,estado_civil,escolaridad,nacionalidad,edo_nacimiento,direccion,cp,telefono,correo,beneficiario,benef_parentesco,benef_telefono,benef_porcentaje,contratista,id_cuadrilla,puesto,funciones,turno,area,tipo_contrato,fecha_fin_contrato,semana_ingreso,fecha_alta,fecha_reingreso,fecha_baja,motivo_baja,monto_finiquito,periodo_pago,sd,sdi,sal_semanal,forma_pago,banco,cuenta,clabe,num_tarjeta,movimiento_imss,fecha_mov_imss,registro_patronal,prima_rt,docs,observaciones,pendiente_manual,motivo_pendiente,drive_link,creado_por,actualizado_por,updated_at';
/* Ciclos laborales: cada baja abre una pareja «Baja n / Motivo de baja n / Reingreso n»; un reingreso sin baja previa
   (captura incompleta) ocupa su propia pareja con la baja vacía. Sin datos del servidor se usa lo que muestra la ficha. */
function rfCiclos(w,mov){
  let ev=Array.isArray(mov?.movimientos)?mov.movimientos.slice():null;
  if(!ev){ev=[];if(w.fecha_baja)ev.push({tipo:'BAJA',fecha:w.fecha_baja,motivo:w.motivo_baja});if(w.fecha_reingreso)ev.push({tipo:'REINGRESO',fecha:w.fecha_reingreso});}
  ev.sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha))||(a.tipo==='BAJA'?-1:1));
  const ciclos=[];
  for(const e of ev){
   if(e.tipo==='BAJA'){ciclos.push({baja:e.fecha,motivo:e.motivo||'',reingreso:''});continue;}
   const u=ciclos[ciclos.length-1];
   if(u&&!u.reingreso)u.reingreso=e.fecha;else ciclos.push({baja:'',motivo:'',reingreso:e.fecha});
  }
  return {ingreso:mov?.ingreso||w.fecha_alta||'',ciclos};
}
function rfHistorialTexto(m){
  const f=v=>v?fmtD(v):'';
  return [m.ingreso?'Ingreso '+f(m.ingreso):'',...m.ciclos.flatMap(c=>[c.baja?'Baja '+f(c.baja)+(c.motivo?' ('+c.motivo+')':''):'',c.reingreso?'Reingreso '+f(c.reingreso):''])].filter(Boolean).join(' · ');
}
function rfFila(w,obra,cuad,mov,nCiclos,banco=true){
  // Cuentas completas sólo si se piden; si no, los 4 últimos dígitos y el encabezado lo dice.
  const cta=(t,v)=>banco?[t,v]:[t+' (últimos 4)',/\d{5}/.test(String(v??''))?'•••• '+String(v).slice(-4):v];
  const f=v=>v?fmtD(v):'',seguro=(fn,alt)=>{try{return fn();}catch(e){return alt;}};
  const contrato=seguro(()=>camposContratoTrabajador(w,obra),{tipo_contrato:w.tipo_contrato,fecha_fin_contrato:w.fecha_fin_contrato});
  return [
   ['Número',w.no_trab],['Apellido paterno',w.primer_apellido],['Apellido materno',w.segundo_apellido],['Nombre(s)',w.nombres],['Estatus',w.estatus],
   ['CURP',w.curp],['RFC',w.rfc],['NSS',w.nss],['Fecha de nacimiento',f(w.fecha_nacimiento)],['Edad',w.fecha_nacimiento?seguro(()=>edad(w.fecha_nacimiento),''):''],
   ['Género',w.genero],['Estado civil',w.estado_civil],['Escolaridad',w.escolaridad],['Nacionalidad',w.nacionalidad],['Estado de nacimiento',w.edo_nacimiento],
   ['Domicilio',w.direccion],['C.P.',w.cp],['Teléfono',w.telefono],['Correo',w.correo],
   ['Beneficiario',w.beneficiario],['Parentesco del beneficiario',w.benef_parentesco],['Teléfono del beneficiario',w.benef_telefono],['Porcentaje del beneficiario',w.benef_porcentaje],
   ['Razón social',obra?.empresa_codigo],['Centro de trabajo',obra?.nombre],...(Array.isArray(obra?.sirocs)&&obra.sirocs.length?[['SIROC',(s=>s?s.nombre+(s.registro?' · '+s.registro:''):'')(obra.sirocs.find(x=>x.clave===w.siroc))]]:[]),['Contratista',w.contratista],['Cuadrilla',cuad?.nombre],
   ['Puesto',seguro(()=>puestoNombre(w),w.puesto)||w.puesto],['Funciones',w.funciones],['Turno',w.turno],['Área',w.area],
   ['Tipo de contrato',contrato.tipo_contrato],['Fin de contrato',f(contrato.fecha_fin_contrato)],['Semana de ingreso',w.semana_ingreso],
   ['Fecha de ingreso',f(mov.ingreso)],
   ...Array.from({length:nCiclos},(_,i)=>{const c=mov.ciclos[i]||{};return [['Baja '+(i+1),f(c.baja)],['Motivo de baja '+(i+1),c.motivo||''],['Reingreso '+(i+1),f(c.reingreso)]];}).flat(),
   ['Bajas registradas',mov.ciclos.filter(c=>c.baja).length],['Reingresos registrados',mov.ciclos.filter(c=>c.reingreso).length],
   ['Historial de ingresos y bajas',rfHistorialTexto(mov)],['Monto de finiquito',w.monto_finiquito],
   ['Periodicidad de pago',w.periodo_pago||'SEMANAL'],['SD',w.sd],['SDI (SBC)',w.sdi],['Salario del periodo',w.sal_semanal],
   ['Forma de pago',w.forma_pago],['Banco',w.banco],cta('Cuenta',w.cuenta),cta('CLABE',w.clabe),cta('Número de tarjeta',w.num_tarjeta),
   ['Movimiento IMSS',w.movimiento_imss||'SIN MOVIMIENTO'],['Fecha del movimiento IMSS',f(w.fecha_mov_imss)],
   ['Registro patronal',(w.registro_patronal&&String(w.registro_patronal).trim())||obra?.registro_patronal],['Prima RT',w.prima_rt??obra?.prima_rt],
   ['Observaciones',w.observaciones],['Pendiente',w.estatus==='PENDIENTE'?(w.motivo_pendiente||(w.pendiente_manual?'PAUSADO MANUALMENTE':'DATOS POR CAPTURAR')):''],
   ['Carpeta en Drive',w.drive_link],['Capturado por',w.creado_por],['Última modificación',[w.actualizado_por,w.updated_at?fmtD(w.updated_at):''].filter(Boolean).join(' · ')]
  ];
}
function rfNombreHoja(nombre,usados){
  let base=String(nombre||'CENTRO').replace(/[\[\]:*?\/\\]/g,' ').replace(/\s+/g,' ').trim().slice(0,31)||'CENTRO',n=base,i=2;
  while(usados.has(n.toUpperCase())){const suf=' ('+i++ +')';n=base.slice(0,31-suf.length)+suf;}
  usados.add(n.toUpperCase());return n;
}
/* Arma el libro: centros ordenados por razón social y nombre; trabajadores por número. Columnas del expediente
   documental = claves del campo docs de los trabajadores (estado capturado en la ficha). Las parejas de baja/reingreso
   llegan hasta el máximo de ciclos de todo el respaldo (mínimo 1), iguales en todas las hojas. */
function rfLibro(obras,trabajadores,cuadrillas,movimientos,banco=true){
  const porObra=new Map(),cuads=new Map((cuadrillas||[]).map(c=>[c.id,c])),docs=[...new Set(trabajadores.flatMap(w=>Object.keys(w.docs&&typeof w.docs==='object'?w.docs:{})))].sort((a,b)=>a.localeCompare(b,'es'));
  for(const w of trabajadores){if(!porObra.has(w.obra_id))porObra.set(w.obra_id,[]);porObra.get(w.obra_id).push(w);}
  const movs=new Map((movimientos||[]).map(m=>[m.trabajador_id,m])),ciclos=new Map(trabajadores.map(w=>[w.id,rfCiclos(w,movs.get(w.id))]));
  const nCiclos=Math.max(1,...[...ciclos.values()].map(m=>m.ciclos.length));
  const centros=obras.filter(o=>porObra.has(o.id)).sort((a,b)=>String(a.empresa_codigo).localeCompare(String(b.empresa_codigo))||String(a.nombre).localeCompare(String(b.nombre),'es'));
  const wb=XLSX.utils.book_new(),usados=new Set(),resumen=[];
  const encabezado={font:{bold:true,color:{rgb:'FFFFFF'},name:'Calibri',sz:10},fill:{fgColor:{rgb:'1F3657'}},alignment:{wrapText:true,vertical:'center',horizontal:'center'},border:{bottom:{style:'thin',color:{rgb:'FFFFFF'}}}};
  for(const o of centros){
   const lista=porObra.get(o.id).slice().sort((a,b)=>(Number(a.no_trab)||1e9)-(Number(b.no_trab)||1e9)||fullName(a).localeCompare(fullName(b),'es'));
   const filas=lista.map(w=>{const d=w.docs&&typeof w.docs==='object'?w.docs:{};return rfFila(w,o,cuads.get(w.id_cuadrilla),ciclos.get(w.id),nCiclos,banco).concat(docs.map(k=>['Expediente: '+k,d[k]??'']));});
   const cols=filas[0].map(x=>x[0]),ws={};
   cols.forEach((c,j)=>{ws[XLSX.utils.encode_cell({r:0,c:j})]={t:'s',v:c,s:encabezado};});
   filas.forEach((fila,i)=>fila.forEach(([c,v],j)=>{
    const ref=XLSX.utils.encode_cell({r:i+1,c:j});
    if(v===null||v===undefined||v===''){ws[ref]={t:'s',v:''};return;}
    if(RF_DINERO.has(c)||c==='Prima RT'||c==='Porcentaje del beneficiario'){const n=Number(v);ws[ref]=Number.isFinite(n)?{t:'n',v:n,z:c==='Prima RT'?'0.00000':'#,##0.00'}:{t:'s',v:String(v)};return;}
    if(c==='Número'||c==='Edad'||c==='Bajas registradas'||c==='Reingresos registrados'){const n=Number(v);ws[ref]=Number.isFinite(n)?{t:'n',v:n,z:'0'}:{t:'s',v:String(v)};return;}
    if(/^(Fecha |Fin de contrato|Baja \d|Reingreso \d)/.test(c)&&/^\d\d\/\d\d\/\d{4}$/.test(v)){ws[ref]={t:'n',v:xlDate(v.split('/').reverse().join('-')),z:'dd/mm/yyyy'};return;} // como texto, Excel las ordena mal
    ws[ref]={t:'s',v:String(v),...(RF_TEXTO.has(c)?{z:'@'}:{})};
   }));
   ws['!ref']=XLSX.utils.encode_range({s:{r:0,c:0},e:{r:Math.max(1,filas.length),c:cols.length-1}});
   ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:filas.length,c:cols.length-1}})};
   ws['!cols']=cols.map(c=>({wch:/Historial de ingresos/.test(c)?60:/Domicilio|Observaciones|Funciones|Beneficiario$|Centro|Puesto|Carpeta|modificación/.test(c)?38:/Motivo de baja/.test(c)?24:/Nombre|Apellido|Correo|Contratista|Cuadrilla/.test(c)?22:/CURP|CLABE|RFC/.test(c)?20:14}));
   ws['!rows']=[{hpt:30}];
   const hoja=rfNombreHoja(o.nombre,usados);XLSX.utils.book_append_sheet(wb,ws,hoja);
   resumen.push({hoja,centro:o.nombre,empresa:o.empresa_codigo,trabajadores:lista.length,activos:lista.filter(w=>w.estatus==='ACTIVO').length});
  }
  wb.__auditObraIds=centros.map(o=>o.id);
  wb.__descarga={tipo:'RESPALDO',motivo:'Fichas de trabajadores',renglones:trabajadores.length};
  return {wb,resumen,nCiclos,columnas:centros.length?wb.Sheets[wb.SheetNames[0]]:null};
}
/* Fechas de ingreso/bajas/reingresos. La primera lectura en frío del historial puede acercarse al límite de tiempo del
   servidor; si se agota, se reintenta una vez y, si vuelve a pasar, se lee centro por centro (lectura idempotente). */
async function rfMovimientos(obras){
  const leer=o=>Promise.resolve(o?sb.rpc('respaldo_movimientos_laborales',{p_obra_id:o}):sb.rpc('respaldo_movimientos_laborales')).catch(err=>({error:err})),
   agotado=r=>r?.error&&/timeout|tiempo de espera|57014/i.test(String(r.error.message||r.error.code||''));
  let r=await leer();
  if(agotado(r))r=await leer();
  if(!agotado(r))return r;
  const {data,error}=await obras;if(error||!Array.isArray(data))return r;
  const todo=[];
  for(const o of data){const x=await leer(o.id);if(x?.error||!Array.isArray(x?.data))return x;todo.push(...x.data);}
  return {data:todo,error:null};
}
async function rfDatos(){
  const uid=USER?.id;
  const centros=fetchAllRows(()=>sb.from('obras').select('id,nombre,empresa_codigo,registro_patronal,sirocs'));
  const [o,t,c,m]=await Promise.all([
   centros,
   fetchAllRows(()=>sb.from('trabajadores').select(RF_COLUMNAS_TRAB).eq('eliminado',false)),
   fetchAllRows(()=>sb.from('cuadrillas').select('id,nombre')),
   rfMovimientos(centros)]);
  const e=[o,t,c].find(r=>r.error||!Array.isArray(r.data));
  if(e)throw Error('No se pudo leer el padrón: '+(e.error?.message||'respuesta incompleta'));
  if(m?.error||!Array.isArray(m?.data))throw Error('No se pudieron leer las fechas de ingreso, bajas y reingresos: '+(m?.error?.message||'respuesta incompleta'));
  if(USER?.id!==uid)throw Error('Cambió la sesión; no se descargó el respaldo.');
  return {obras:o.data,trabajadores:t.data,cuadrillas:c.data,movimientos:m.data};
}
/* Un solo acceso al respaldo. La persona elige el alcance y ve, antes de generar, qué lleva y qué no. */
const RESPALDO_ALCANCES={
  FICHAS:{titulo:'Fichas de trabajadores',nota:'Rápido. Una hoja por centro y una fila por persona (activos, pendientes y bajas).',
    si:['Datos personales, domicilio y beneficiario','Puesto, contratista y cuadrilla','Ingreso y cada baja y reingreso, con su motivo','SD, SDI y salario del periodo','Movimiento IMSS y estado del expediente'],
    no:['Nóminas, pagos y cheques','Créditos, incidencias y aguinaldos','Acuses, recibos, PDF y XML']},
  COMPLETO:{titulo:'Completo: fichas, nóminas, pagos y cheques',nota:'Tarda varios minutos. Si alguien captura mientras se genera, vuelve a leer y puede cancelarse: conviene hacerlo fuera de horario.',
    si:['Todo lo de las fichas y sus cambios','Nóminas, NOI, obligaciones y pagos','Cheques, entregas y folios','Créditos, incidencias, vacaciones, aguinaldos y finiquitos','Centros, contratistas y calendario de periodos'],no:[]}};
const respaldoTipo=()=>[...document.querySelectorAll('input[name="rf-tipo"]')].find(r=>r.checked)?.value||'FICHAS';
function respaldoPintar(){
  const h=$('rf-alcance');if(!h)return;
  const k=respaldoTipo(),a=RESPALDO_ALCANCES[k],
   no=k==='COMPLETO'?(typeof PLATINUM_RESPALDO==='undefined'?[]:PLATINUM_RESPALDO.EXCLUSIONES).map(x=>x[0]+': '+x[1]).concat('Lo que tu cuenta no puede consultar: se lista al terminar y en «Resumen del respaldo».'):a.no;
  h.innerHTML=[['Incluye',a.si],['No incluye',no]].map(([t,xs])=>'<div><div class="sect" style="margin-top:0">'+t+'</div><ul style="margin:6px 0 0;padding-left:18px;font-size:13px;line-height:1.5">'+xs.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>').join('');
}
async function exportRespaldo(){
  modal(`<div class="m-head"><h2>Respaldo en Excel</h2><button class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
   <div class="m-body"><fieldset style="border:0;padding:0;margin:0"><legend class="fhint" style="padding:0;margin-bottom:8px">¿Qué quieres respaldar? Abarca todos los centros a los que tienes acceso.</legend>
   ${Object.entries(RESPALDO_ALCANCES).map(([k,a],i)=>`<label style="display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin-bottom:8px;cursor:pointer;text-transform:none;letter-spacing:0"><input type="radio" name="rf-tipo" value="${k}" ${i?'':'checked'} onchange="respaldoPintar()" style="width:auto;margin-top:3px"><span><b style="font-size:14px;color:var(--txt)">${a.titulo}</b><br><span class="fhint">${a.nota}</span></span></label>`).join('')}</fieldset>
   <div id="rf-alcance" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:12px 0"></div>
   <label style="display:flex;gap:8px;align-items:flex-start;text-transform:none;letter-spacing:0;font-size:13px;cursor:pointer"><input type="checkbox" id="rf-banco" style="width:auto;margin-top:2px"><span>Incluir completos el número de cuenta, la CLABE y la tarjeta. Sin marcar, salen sólo los 4 últimos dígitos.</span></label>
   <p class="fhint" style="margin-top:10px">El archivo se descarga en este equipo; no se envía por correo. Lleva datos personales: guárdalo en un lugar seguro. En «Descargas» queda anotado quién lo generó y cuándo.</p>
   <p id="rf-estado" class="fhint" role="status" aria-live="polite"></p></div>
   <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button><button class="btn dark" id="rf-generar" onclick="generarRespaldo()">⬇ Generar Excel</button></div>`,'md');
  respaldoPintar();
}
function generarRespaldo(){return respaldoTipo()==='COMPLETO'?generarRespaldoCompleto():generarRespaldoFichas();}
async function generarRespaldoCompleto(){
  const b=$('rf-generar'),estado=$('rf-estado');if(!b||b.disabled)return;
  const vigente=()=>$('rf-estado')===estado,campos=document.querySelectorAll('input[name="rf-tipo"],#rf-banco');
  b.disabled=true;campos.forEach(x=>x.disabled=true);estado.textContent='Preparando el respaldo completo…';
  try{
    const r=await PLATINUM_RESPALDO.exportar({banco:!!$('rf-banco')?.checked,progreso:p=>{if(vigente())estado.textContent=p.texto;}}),f=r.archivos[0],
     fuera=[...new Set(r.omisiones.map(x=>x.fuente))];
    if(!vigente()){toast('Respaldo completo descargado: '+f.nombre);return;}
    estado.innerHTML=`<b>Respaldo completo descargado:</b> ${r.trabajadores} trabajadores, ${f.hojas.length} hojas, ${(f.bytes/1048576).toFixed(1)} MB (${esc(f.nombre)}).${fuera.length?' Sin incluir por los permisos de tu cuenta: '+esc(fuera.join(', '))+'.':''}${r.sinVinculo?` ${r.sinVinculo} registros no están ligados a una persona del padrón; van señalados.`:''}`;
  }catch(e){const m='No se generó el respaldo completo y no se descargó nada: '+(typeof textoError==='function'?textoError(e):e.message||e);if(vigente())estado.textContent=m;else toast(m,'err');}
  finally{if(b.isConnected){b.disabled=false;campos.forEach(x=>x.disabled=false);}}
}
async function generarRespaldoFichas(){
  const b=$('rf-generar'),estado=$('rf-estado');if(!b||b.disabled)return;
  b.disabled=true;estado.textContent='Leyendo el padrón de trabajadores…';
  try{
    const banco=!!$('rf-banco')?.checked;
    const d=await rfDatos();
    if(!d.trabajadores.length)throw Error('No hay trabajadores en los centros a los que tienes acceso.');
    estado.textContent='Armando el Excel…';
    const {wb,resumen}=rfLibro(d.obras,d.trabajadores,d.cuadrillas,d.movimientos,banco);
    await dl(wb,`RESPALDO_TRABAJADORES_${today()}.xlsx`);
    if($('rf-estado')===estado)estado.innerHTML=`<b>Respaldo descargado:</b> ${d.trabajadores.length} trabajadores en ${resumen.length} hojas (${resumen.map(r=>esc(r.hoja)+' '+r.trabajadores).join(' · ')}).`;
  }catch(e){if($('rf-estado')===estado)estado.textContent='No se generó el respaldo: '+(typeof textoError==='function'?textoError(e):e.message);}
  finally{if(b.isConnected)b.disabled=false;}
}
