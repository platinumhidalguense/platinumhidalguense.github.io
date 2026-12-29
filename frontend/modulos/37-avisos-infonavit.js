/* AVISOS INFONAVIT POR REGISTRO PATRONAL — comparación y confirmación explícita. */
let INFAVI=null;
function infAvisoNorm(s){return String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ').trim();}
function infAvisoFecha(s){
  const m=String(s||'').match(/^(\d{2})[/.](\d{2})[/.](\d{4})$/);if(!m)throw Error('Fecha de aviso no reconocida: '+s);
  const iso=`${m[3]}-${m[2]}-${m[1]}`,d=new Date(iso+'T12:00:00Z');
  if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==iso)throw Error('Fecha inválida: '+s);return iso;
}
function infAvisoPagina(items,width){
  const it=items.filter(x=>String(x.str||'').trim()).flatMap(x=>{
    const z={s:x.str.trim(),x:x.transform[4]/width,y:x.transform[5]};
    const m=z.x>=.235&&z.x<.334&&z.s.match(/^([RS]\d{11})([^\d\s].*)$/);
    return m?[{...z,s:m[1]},{...z,s:m[2],x:.35}]:[z];
  });
  const texto=it.slice().sort((a,b)=>Math.abs(a.y-b.y)<2?a.x-b.x:b.y-a.y).map(x=>x.s).join(' ');
  const anchors=it.filter(x=>x.x<0.145&&/^\d{11}$/.test(x.s)).sort((a,b)=>b.y-a.y),out=[];
  const footer=it.filter(x=>infAvisoNorm(x.s).startsWith('AVISO SOBRE EL USO')).map(x=>x.y);
  for(let i=0;i<anchors.length;i++){
    const a=anchors[i],fin=i+1<anchors.length?anchors[i+1].y+1:Math.max(a.y-95,...footer.filter(y=>y<a.y).map(y=>y+3));
    const row=it.filter(x=>x.y<=a.y+1&&x.y>fin).sort((a,b)=>Math.abs(a.y-b.y)<2?a.x-b.x:b.y-a.y);
    const col=(l,r)=>row.filter(x=>x.x>=l&&x.x<r).map(x=>x.s).join(' ').trim();
    const credito=col(.145,.235).replace(/\s/g,''),zona=row.filter(x=>x.x>=.235&&x.x<.425),esFolio=x=>/^(?:[RS]\d{10,30}|\d{2})$/.test(x.s);
    const folio=zona.filter(esFolio).map(x=>x.s).join(''),nombre=zona.filter(x=>!esFolio(x)).map(x=>x.s).join(' ');
    const tipoTexto=infAvisoNorm(col(.425,.515)),tipo=tipoTexto==='RETENCION'?'RETENCION':tipoTexto==='MODIFICACION'?'MODIFICACION':tipoTexto==='SUSPENSION'?'SUSPENSION':null;
    const mt=infAvisoNorm(col(.835,1)),modalidad=/CUOTA FIJA MENSUAL.*PESOS/.test(mt)?'CUOTA_FIJA':/VECES|VSM|UMI/.test(mt)?'VSM_UMI':/PORCENTAJE|POR CIENTO/.test(mt)?'PORCENTAJE':null;
    const valor=col(.744,.835).replace(/[$,%\s]/g,''),factor=valor?Number(valor):null;
    if(!/^\d{10}$/.test(credito)||!(/^[RS]\d{10,30}$/.test(folio))||!nombre||!tipo||!modalidad||
      (tipo!=='SUSPENSION'&&!(Number.isFinite(factor)&&factor>0)))throw Error('Lectura incompleta en NSS '+a.s+'. No se importó: revisa el formato del PDF.');
    out.push({nss:a.s,credito,folio,nombre,tipo,motivo:col(.515,.645),fecha_aviso:infAvisoFecha(col(.645,.744)),modalidad,factor});
  }
  return {texto,avisos:out};
}
async function infAvisoLeerPDF(bytes){
  if(!window.pdfjsLib)throw Error('No cargó el lector PDF. Recarga la página.');
  const doc=await pdfjsLib.getDocument({data:new Uint8Array(bytes).slice()}).promise;
  let texto='',avisos=[];
  try{
    if(doc.numPages>60)throw Error('El reporte supera 60 páginas. Divide el archivo por registro patronal.');
    for(let p=1;p<=doc.numPages;p++){
      const page=await doc.getPage(p),tc=await page.getTextContent(),r=infAvisoPagina(tc.items,page.getViewport({scale:1}).width);
      texto+=' '+r.texto;avisos.push(...r.avisos);
    }
  }finally{await doc.destroy();}
  const norm=infAvisoNorm(texto),rp=[...norm.matchAll(/REGISTRO PATRONAL\s*:\s*([A-Z0-9]{11})/g)].map(x=>x[1]);
  const tot=[...norm.matchAll(/TOTAL DE AVISOS\s*:\s*(\d+)\s+AVISOS/g)].map(x=>Number(x[1]));
  const corte=[...norm.matchAll(/CORTE DE LA INFORMACION\s*:\s*(\d{2}[/.]\d{2}[/.]\d{4})\s+(\d{2}:\d{2}:\d{2})/g)];
  if(!rp.length||new Set(rp).size!==1||!tot.length||new Set(tot).size!==1||!corte.length||
    new Set(corte.map(x=>x[1]+' '+x[2])).size!==1||avisos.length!==tot[0]||!avisos.length||
    new Set(avisos.map(x=>x.folio)).size!==avisos.length)throw Error('No se pudo validar el registro patronal, corte o total de avisos. No se guardó nada; utiliza el PDF original descargado del portal, no una imagen.');
  return {rp:rp[0],fecha_corte:infAvisoFecha(corte[0][1])+'T'+corte[0][2],avisos};
}
function infAvisoDiagnostico(r){
  const a=r.aviso,c=r.creditos||[],w=r.trabajador;
  if(!w)return (r.candidatos||[]).length?'IDENTIDAD AMBIGUA':'SIN COINCIDENCIA';
  if(w.estatus!=='ACTIVO')return 'REVISAR TRABAJADOR NO ACTIVO';
  if(c.length>1)return 'VARIOS CRÉDITOS ACTIVOS';
  if(a.tipo==='SUSPENSION')return c.length?'SUSPENSIÓN POR REVISAR':'YA SIN RETENCIÓN ACTIVA';
  if(!c.length)return 'CRÉDITO NUEVO POR REVISAR';
  const d=c[0],n=String(d.numero_credito||'').replace(/\D/g,'');
  if(!n)return 'FALTA NÚMERO EN FICHA';
  if(n!==a.credito)return 'NÚMERO DE CRÉDITO DISTINTO';
  if((d.modalidad||'CUOTA_FIJA')!==a.modalidad||Math.abs(Number(d.factor??d.cuota_mensual)-a.factor)>.00001)return 'CAMBIO DE CUOTA / MODALIDAD';
  const estimado=d.periodicidad==='QUINCENAL'?r.estimado_15:r.estimado_7;
  if(estimado!=null&&Math.abs(Number(d.monto)-Number(estimado))>.005)return 'REVISAR MONTO GUARDADO / BIMESTRE';
  return 'COINCIDE';
}
/* Atender un aviso desde su renglón: abre la ventana de la ficha con lo leído del PDF; guardar sigue siendo decisión de la persona. */
const INF_AVISO_ACCION={'CRÉDITO NUEVO POR REVISAR':['NUEVO','＋ Crear retención con estos datos'],'SUSPENSIÓN POR REVISAR':['SUSPENDER','⏸ Atender suspensión'],
  'VARIOS CRÉDITOS ACTIVOS':['FICHA','Abrir ficha'],'REVISAR TRABAJADOR NO ACTIVO':['FICHA','Abrir ficha']};
function infAvisoBoton(r){
  const x=infAvisoAccion(r);if(!x||x[0]!=='FICHA'&&!puedeEditarTrabajador())return '';
  return `<button class="btn" type="button" style="margin-top:6px;padding:4px 10px;font-size:11.5px" onclick="infAvisoAtender('${esc(r.aviso.folio)}')">${esc(x[1])}</button>`;
}
/* Cuántos avisos faltan de atender, por tipo de trabajo. */
function infAvisoPendientes(rs){
  const n={nuevos:0,susp:0,cuota:0,otros:0};
  for(const r of rs){const d=infAvisoDiagnostico(r);if(['COINCIDE','YA SIN RETENCIÓN ACTIVA'].includes(d))continue;
    if(d==='CRÉDITO NUEVO POR REVISAR')n.nuevos++;else if(d==='SUSPENSIÓN POR REVISAR')n.susp++;else if(/FALTA NÚMERO|CRÉDITO DISTINTO|CAMBIO DE CUOTA|REVISAR MONTO/.test(d))n.cuota++;else n.otros++;}
  const total=n.nuevos+n.susp+n.cuota+n.otros,partes=[[n.nuevos,'crédito(s) nuevo(s)'],[n.susp,'suspensión(es)'],[n.cuota,'cambio(s) de cuota o número'],[n.otros,'por identificar']].filter(x=>x[0]).map(x=>x[0]+' '+x[1]);
  return {total,texto:total?`${total} aviso(s) sin atender: ${partes.join(', ')}.`:'Todos los avisos están atendidos.'};
}
function infAvisoAccion(r){return r?.trabajador?.id&&r.trabajador.obra_id?INF_AVISO_ACCION[infAvisoDiagnostico(r)]||null:null;}
async function infAvisoAtender(folio){
  const st=INFAVI,r=(st?.resultado||[]).find(x=>x.aviso.folio===folio),accion=infAvisoAccion(r);
  if(!accion||st.busy)return;
  if(accion[0]!=='FICHA'&&!puedeEditarTrabajador()){toast('Tu usuario es de sólo lectura.','err');return;}
  const a=r.aviso,id=r.trabajador.id,centro=r.trabajador.obra_id;
  const lista={rp:st.rp,importacion:st.actual?.id||'',buscar:$('ia-search')?.value||'',filtro:$('ia-filter')?.value||''};
  if(!OBRAS.some(o=>o.id===centro)){toast('Tu usuario no tiene acceso al centro de este trabajador.','err');return;}
  closeModal();
  if(OBRA?.id!==centro)await selectObra(centro);
  if(OBRA?.id!==centro){toast('No se pudo abrir el centro del trabajador. Inténtalo de nuevo.','err');return;}
  // Con la lectura completa del centro: sin ella, un crédito existente podría no verse y duplicarse.
  await conCentroCompleto(()=>{infAvisoFicha(accion[0],a,id);infAvisoRegreso(lista);});
}
/* Al terminar con un aviso, se haya guardado o no, vuelve la misma lista ya comparada otra vez. Usa el regreso común de las
   ventanas (closeModal.ficha): no vuelve si la persona se fue a otra pantalla o a otro centro. */
function infAvisoRegreso(lista){
  const capa=$('modals').querySelector('.overlay');if(!capa)return;
  capa._reabrir=()=>{const p=openAvisosInfonavit(lista.buscar,lista.rp,lista.importacion);if($('ia-filter'))$('ia-filter').value=lista.filtro;return p;};
  closeModal.ficha={obra:OBRA?.id,vista:VIEW,base:capa._reabrir};
}
function infAvisoFicha(accion,a,id){
  const w=WORKERS.find(x=>x.id===id&&x.obra_id===OBRA?.id);
  if(!w){toast('No se pudo abrir la ficha del trabajador. Abre su centro e inténtalo de nuevo.','err');return;}
  if(accion==='FICHA'){openDetail(id);return;}
  // La comparación pudo hacerse hace rato: manda lo que la ficha tiene en este momento.
  const activos=DESC.filter(d=>d.trabajador_id===id&&d.recurrente&&d.activo&&String(d.tipo).toUpperCase()==='INFONAVIT');
  if(w.estatus!=='ACTIVO'||activos.length!==(accion==='NUEVO'?0:1)){toast('La ficha cambió desde la comparación. Revísala y vuelve a comparar el aviso.','err');openDetail(id);return;}
  const datos=`Aviso ${esc(a.folio)} del ${fmtD(a.fecha_aviso)} · crédito ${esc(a.credito)}${a.motivo?' · '+esc(a.motivo):''}`;
  if(accion==='SUSPENDER'){infAvisoSuspender(w,activos[0],datos,a.credito);return;}
  openDescuento(id);
  $('ds-tipo').value='INFONAVIT';$('ds-mod').value=a.modalidad;$('ds-mensual').value=a.factor;$('ds-credito').value=a.credito;
  $('ds-motivo').value=`AVISO ${a.folio} DEL ${fmtD(a.fecha_aviso)}`;
  dsModalidad();
  const p=retPeriodoActual(retPeriodosDe(w));
  $('ds-tipo').closest('.m-body').insertAdjacentHTML('afterbegin',`<div data-aviso-infonavit style="padding:12px;background:var(--amber-bg);border-radius:8px;margin-bottom:12px"><b>Datos leídos del aviso; todavía no se guarda nada.</b><br>${datos}.<br>Compáralos con el documento original y con su fecha de recepción. ${p?`Al guardar se descontará desde el periodo de hoy: <b>${esc(p.rotulo)} (${retFechas(p)})</b>; si debe empezar después, suspende ese periodo con «⏸/×2 Periodo» en la ficha.`:''}</div>`);
}
function infAvisoSuspender(w,d,datos,credito){
  const n=numeroCreditoInfonavit(d),otro=n!==credito;
  modal(`<div class="m-head"><h2>Suspensión INFONAVIT · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal()">×</button></div><div class="m-body">
    <div data-aviso-infonavit style="padding:12px;background:var(--amber-bg);border-radius:8px;margin-bottom:12px"><b>Datos leídos del aviso; todavía no se cambia nada.</b><br>${datos}.</div>
    <p>En la ficha: crédito <b>${esc(n||'sin número')}</b> · ${esc(retTextoActual(d,w))}.</p>
    ${otro?'<p style="color:var(--red)"><b>El número de crédito de la ficha no es el del aviso.</b> Confirma que se trata del mismo crédito antes de continuar.</p>':''}
    <p class="fhint">Revisa en el documento desde qué fecha debe dejar de descontarse. «Dejar de descontar» apaga el crédito en todos los periodos cuya nómina no esté autorizada, también los anteriores que sigan abiertos; el historial se conserva. Si sólo aplica a un periodo, suspende ese periodo.</p></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cancelar</button><button class="btn" onclick="openExcepcion('${d.id}')">⏸ Suspender un periodo</button><button class="btn dark" onclick="toggleDescuento('${d.id}',false,this)">Dejar de descontar</button></div>`,'md');
}
async function openAvisosInfonavit(nss='',rpHint='',importacion=''){
  toggleSidebar(false);
  const st={empresa:EMPRESA_ACTIVA,registros:[],historial:[],actual:null,archivo:null,busy:false,filtroNss:nss,importacion};INFAVI=st;
  modal(`<div class="m-head"><h2>Avisos INFONAVIT · por registro patronal</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><p>${esc(EMPRESAS[st.empresa]?.nombre||st.empresa)}</p>
    <div style="padding:12px;background:var(--amber-bg);border-radius:8px;margin-bottom:14px"><b>Importar → revisar → confirmar cambios.</b> Al confirmar se actualizan números de crédito y cuotas con su vigencia y bitácora. No se cancela un crédito por no aparecer en el reporte. Créditos nuevos y suspensiones se atienden uno por uno con el botón de su renglón, que abre la ficha con los datos ya puestos. Las identidades ambiguas se revisan contra el documento.</div>
    <details style="margin-bottom:12px"><summary>Ayuda y fundamento</summary><p style="font-size:12px">Puedes consultar cualquier día; no existe un corte obligatorio de miércoles. La fecha de corte y la fecha del aviso no sustituyen la recepción ni la vigencia. Una suspensión por obligado solidario no equivale a crédito liquidado. El estimado usa el motor actual, sin recalibrarlo, y no determina subsidios, ausencias ni límites individuales. Antes de aplicar retenciones revisa el aviso/cédula y su vigencia conforme al art. 29 de la Ley del INFONAVIT y arts. 44 y 46 del Reglamento. <a href="https://www.diputados.gob.mx/LeyesBiblio/pdf/LIFNVT.pdf" target="_blank" rel="noopener">Ley vigente</a> · <a href="https://portalmx.infonavit.org.mx/" target="_blank" rel="noopener">Portal INFONAVIT</a>. Los originales y la fotografía de cada importación son privados e inmutables. El acceso completo a la empresa es necesario para abrir un reporte de varios centros.</p></details>
    <label>Registro patronal (incluye todos sus centros autorizados)</label><select id="ia-rp" onchange="infAvisoCambiarRP()"><option>Cargando permisos…</option></select>
    ${puedeEditarTrabajador()?`<div style="margin:12px 0"><label>Reporte de avisos original del portal · PDF con texto, máximo 2 MB</label><input id="ia-file" type="file" accept="application/pdf,.pdf" onchange="infAvisoImportar(this)"></div>`:''}
    <div id="ia-msg" role="status" style="margin:12px 0"></div><div id="ia-hist"></div>
    <div id="ia-tools" class="hide" style="margin:14px 0;display:flex;gap:8px;flex-wrap:wrap"><input id="ia-search" aria-label="Buscar aviso" placeholder="Buscar nombre, número, NSS o crédito" oninput="infAvisoRender()" style="flex:1;min-width:220px" value="${esc(nss)}"><select id="ia-filter" aria-label="Filtrar diferencias" onchange="infAvisoRender()"><option value="">Todos los avisos</option><option value="diferencias">Sólo por revisar</option><option value="SUSPENSION">Suspensiones</option></select><button class="btn" id="ia-actualizar" onclick="infAvisoActualizar()">Actualizar comparación</button><button class="btn" id="ia-original" onclick="infAvisoOriginal()">Descargar original</button></div>
    <div id="ia-confirm-bar" class="hide" style="margin:12px 0"><button class="btn dark" onclick="infAvisoPreparar()">Confirmar cambios detectados</button> <small>Primero revisa números, cuotas, recepción y fecha de aplicación.</small></div>
    <div id="ia-out"></div></div><div class="m-foot"><span style="font-size:12px;color:var(--mut)">Importar no aplica cambios: se requiere confirmación explícita.</span><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  try{
    const rps=[...new Set(OBRAS.filter(o=>o.empresa_codigo===st.empresa&&o.registro_patronal).map(o=>infAvisoNorm(o.registro_patronal).replace(/[^A-Z0-9]/g,'')))];
    for(const rp of rps){const {data,error}=await sb.rpc('infonavit_puede_ver_registro',{p_empresa:st.empresa,p_rp:rp});if(error)throw error;if(data===true)st.registros.push(rp);}
    if(INFAVI!==st||!$('ia-rp'))return;
    if(!st.registros.length)throw Error('Tu usuario no tiene acceso completo a ningún registro patronal de esta empresa.');
    $('ia-rp').innerHTML=st.registros.map(rp=>`<option value="${rp}">${rp} · ${esc(OBRAS.filter(o=>o.empresa_codigo===st.empresa&&infAvisoNorm(o.registro_patronal).replace(/[^A-Z0-9]/g,'')===rp).map(o=>o.nombre).join(' / '))}</option>`).join('');
    if(st.registros.includes(rpHint))$('ia-rp').value=rpHint;
    await infAvisoCambiarRP();
  }catch(e){if(INFAVI===st&&$('ia-msg'))$('ia-msg').textContent='No se pudo abrir: '+textoError(e);}
}
async function infAvisoCambiarRP(){
  const st=INFAVI;if(!st)return;if(st.busy){$('ia-rp').value=st.rp;return;}const rp=$('ia-rp')?.value;if(!st.registros.includes(rp))return;
  st.rp=rp;st.request=(st.request||0)+1;st.actual=null;st.archivo=null;st.historial=[];$('ia-hist').innerHTML='';$('ia-out').innerHTML='';$('ia-tools').classList.add('hide');$('ia-msg').textContent='';if($('ia-file'))$('ia-file').value='';
  await infAvisoHistorial(st,rp);
}
async function infAvisoHistorial(st,rp){
  const {data,error}=await fetchAllRows(()=>sb.from('infonavit_avisos_importaciones').select('id,archivo_nombre,fecha_corte,creado_en,estado').eq('empresa_codigo',st.empresa).eq('registro_patronal',rp));
  if(INFAVI!==st||st.rp!==rp||!$('ia-hist'))return;if(error){$('ia-msg').textContent='No se pudo consultar el historial: '+textoError(error);return;}
  st.historial=(data||[]).sort((a,b)=>b.creado_en.localeCompare(a.creado_en));
  $('ia-hist').innerHTML=`<label>Importaciones guardadas</label><select id="ia-history" onchange="infAvisoAbrir(this.value)"><option value="">Seleccionar reporte (${st.historial.length})</option>${st.historial.map(i=>`<option value="${i.id}">${esc(typeof fechaClara==='function'?fechaClara(i.fecha_corte.replace('T',' ')):i.fecha_corte.replace('T',' '))} · ${esc(i.archivo_nombre)}</option>`).join('')}</select>`;
  if(st.historial.length)await infAvisoAbrir((st.historial.find(i=>i.id===st.importacion)||st.historial[0]).id);
}
async function infAvisoAbrir(id){
  const st=INFAVI;if(!st||!id)return;if(st.busy){if($('ia-history'))$('ia-history').value=st.actual?.id||'';return;}if(!st.historial.some(i=>i.id===id))return;const rp=st.rp,request=st.request=(st.request||0)+1;
  try{
    const {data,error}=await sb.from('infonavit_avisos_importaciones').select('id,empresa_codigo,registro_patronal,archivo_nombre,archivo_sha256,fecha_corte,avisos,comparacion,creado_en').eq('id',id).eq('empresa_codigo',st.empresa).eq('registro_patronal',rp).single();if(error)throw error;
    if(INFAVI!==st||st.rp!==rp||st.request!==request||!$('ia-out'))return;
    st.actual=data;st.archivo=null;st.resultado=data.comparacion;st.fresca=false;$('ia-history').value=id;infAvisoRender();
    await infAvisoActualizar();
  }catch(e){if(INFAVI===st&&$('ia-msg'))$('ia-msg').textContent='No se pudo abrir la comparación: '+textoError(e);}
}
function infAvisoRender(){
  const st=INFAVI;if(!st?.actual||!$('ia-out'))return;const q=infAvisoNorm($('ia-search')?.value),f=$('ia-filter')?.value;
  if($('ia-confirm-bar'))$('ia-confirm-bar').classList.toggle('hide',!st.actual.id||!puedeEditarTrabajador());
  $('ia-tools').classList.remove('hide');$('ia-original').disabled=!st.actual.id;
  const all=st.resultado||[],rs=all.filter(r=>{const d=infAvisoDiagnostico(r),a=r.aviso,w=r.trabajador;
    return (!q||infAvisoNorm([a.nombre,a.nss,a.credito,w?.nombre,w?.no_trab,w?.centro].join(' ')).includes(q))&&(!f||(f==='diferencias'?!['COINCIDE','YA SIN RETENCIÓN ACTIVA'].includes(d):a.tipo===f));});
  const pend=infAvisoPendientes(all);
  // En un reporte viejo un aviso puede verse «sin atender» porque ya se aplicó otro posterior.
  const posterior=(st.historial||[]).map(i=>String(i.fecha_corte)).sort().pop(),viejo=st.actual.id&&posterior>String(st.actual.fecha_corte);
  $('ia-out').innerHTML=`<p role="status"><b style="color:var(--${pend.total?'amber':'green'})">${pend.texto}</b></p>${viejo?`<p style="color:var(--amber)">Ya importaste un reporte más reciente (corte ${esc(fmtD(posterior.slice(0,10)))}). Revisa ése primero: un aviso de aquí puede verse sin atender porque ya se aplicó otro posterior.</p>`:''}<p><b>${all.length} avisos</b> · Corte ${esc(typeof fechaClara==='function'?fechaClara(st.actual.fecha_corte.replace('T',' ')):st.actual.fecha_corte.replace('T',' '))} · ${st.fresca==='ANTERIOR'?'Comparación anterior: no se pudo actualizar y la base pudo cambiar':st.fresca?'Comparación contra la base actual (no sustituye la fotografía guardada)':'Fotografía de la base al importar'}.</p>
    <p style="font-size:12px;color:var(--mut)">Estimados al ${esc(fmtD(st.actual.fecha_corte.slice(0,10)))}, con seguro de daños y días del bimestre según el motor vigente. No son autorización de retención. ${rs.length} visibles.</p>
    <div style="overflow:auto"><table style="width:100%;font-size:12px"><thead><tr><th>No. / trabajador / centro</th><th>Aviso</th><th>Crédito del aviso / ficha</th><th>Cuota o factor: aviso / ficha</th><th>Estimado del periodo</th><th>Resultado / evidencia</th></tr></thead><tbody>${rs.map(r=>{
      const a=r.aviso,w=r.trabajador,d=(r.creditos||[])[0],modo=x=>esc(typeof textoEstado==='function'?textoEstado(x):x),status=infAvisoDiagnostico(r),ok=['COINCIDE','YA SIN RETENCIÓN ACTIVA'].includes(status),quin=w?.periodo==='QUINCENAL';
      return `<tr><td style="white-space:normal;min-width:175px"><b>${w?'#'+esc(w.no_trab??'—')+' · '+esc(w.nombre):esc(a.nombre)}</b><br>${esc(w?.centro||'Sin trabajador único en este RP')}<br><small>NSS ${esc(a.nss)}${w?' · '+esc(w.estatus):''}</small></td><td style="white-space:normal">${esc(a.tipo)}<br>${esc(typeof fechaClara==='function'?fechaClara(a.fecha_aviso):a.fecha_aviso)}<br><small>${esc(a.motivo)}</small></td><td>${esc(a.credito)}<br><small>Ficha: ${esc(d?.numero_credito||'Sin número / sin crédito activo')}</small></td><td>${a.factor==null?'No aplica':modo(a.modalidad)+' · '+money(a.factor)}<br><small>Ficha: ${d?modo(d.modalidad)+' · '+money(d.factor??d.cuota_mensual):'Sin crédito activo'}</small></td><td>${a.tipo==='SUSPENSION'?'No aplica':(w?'$'+money(quin?r.estimado_15:r.estimado_7)+' / '+(quin?'15':'7')+' días':'Sin periodo confirmado')}<br><small>Guardado actualmente: ${d?'$'+money(d.monto)+' · '+esc(d.periodicidad):'—'}</small></td><td style="white-space:normal;min-width:175px"><b style="color:var(--${ok?'green':'amber'})">${esc(status)}</b><details><summary>Ver evidencia</summary><small>Folio ${esc(a.folio)}<br>Nombre en aviso: ${esc(a.nombre)}<br>Cuota mensual en pesos sólo cuando la modalidad sea cuota fija.<br>${(r.candidatos||[]).length} coincidencia(s) en este RP; ${(r.creditos||[]).length} crédito(s) activo(s).<br>Recepción y vigencia: pendientes de aprobación. No aplicado.</small></details>${infAvisoBoton(r)}</td></tr>`;
    }).join('')||'<tr><td colspan="6">No hay avisos con ese filtro.</td></tr>'}</tbody></table></div>`;
}
async function infAvisoActualizar(){
  const st=INFAVI;if(!st?.actual||st.busy)return;const actual=st.actual;st.busy=true;$('ia-actualizar').disabled=true;
  try{const {data,error}=await sb.rpc('infonavit_comparar_avisos',{p_empresa:st.empresa,p_rp:st.rp,p_avisos:actual.avisos,p_fecha:actual.fecha_corte.slice(0,10)});if(error)throw error;
    if(INFAVI!==st||st.actual!==actual||!$('ia-out'))return;st.resultado=data;st.fresca=true;if(/^No se pudo comparar/.test($('ia-msg')?.textContent||''))$('ia-msg').textContent='';infAvisoRender();
  }catch(e){if(INFAVI===st&&$('ia-msg')){$('ia-msg').textContent='No se pudo comparar: '+textoError(e);if(st.fresca){st.fresca='ANTERIOR';infAvisoRender();}}}finally{st.busy=false;if(INFAVI===st&&$('ia-actualizar'))$('ia-actualizar').disabled=false;}
}
async function infAvisoImportar(input){
  const st=INFAVI,file=input.files?.[0];if(!st||st.busy||!file)return;
  if(!puedeEditarTrabajador()){toast('Tu usuario es de sólo lectura.','err');return;}
  const rp=st.rp;if(!rp)return;st.busy=true;input.disabled=true;$('ia-rp').disabled=true;$('ia-msg').textContent='Leyendo y validando el reporte; no se aplicarán retenciones…';
  try{
    if(file.size>2097152||file.size<5||!file.name.toLowerCase().endsWith('.pdf'))throw Error('Selecciona un PDF original de hasta 2 MB.');
    const bytes=new Uint8Array(await file.arrayBuffer()),p=await infAvisoLeerPDF(bytes);
    if(p.rp!==rp)throw Error('El PDF pertenece al registro '+p.rp+'. Selecciona ese registro antes de importar.');
    if(INFAVI!==st||!$('ia-out'))return;
    const {data,error}=await sb.rpc('infonavit_comparar_avisos',{p_empresa:st.empresa,p_rp:rp,p_avisos:p.avisos,p_fecha:p.fecha_corte.slice(0,10)});if(error)throw error;
    st.actual={...p,registro_patronal:rp,archivo_nombre:file.name};st.resultado=data;st.archivo=bytes;st.fresca=true;infAvisoRender();
    if(!confirm(`Se leyeron ${p.avisos.length} avisos del registro ${rp}. ¿Guardar PDF privado y comparación? NO cambia fichas ni nóminas.`)){$('ia-msg').textContent='Vista previa sin guardar; no se modificó ninguna retención.';return;}
    let b64='';for(let i=0;i<bytes.length;i+=8192)b64+=String.fromCharCode(...bytes.subarray(i,i+8192));
    const saved=await sb.rpc('infonavit_guardar_comparacion',{p_empresa:st.empresa,p_rp:rp,p_fecha_corte:p.fecha_corte,p_archivo_nombre:file.name.slice(0,180),p_archivo_base64:btoa(b64),p_avisos:p.avisos});if(saved.error)throw saved.error;
    st.busy=false;await infAvisoHistorial(st,rp);await infAvisoAbrir(saved.data);
    if(INFAVI===st&&$('ia-msg')){
      $('ia-msg').textContent='Comparación archivada. Revisa y confirma los cambios detectados para actualizar las fichas. Importar por sí solo no cambia retenciones.';
      await infAvisoActualizar();
      if(st.resultado.some(r=>/FALTA NÚMERO|NÚMERO DE CRÉDITO DISTINTO|CAMBIO DE CUOTA|REVISAR MONTO/.test(infAvisoDiagnostico(r))))infAvisoPreparar();
    }
  }catch(e){if(INFAVI===st&&$('ia-msg'))$('ia-msg').textContent='No se completó la importación: '+textoError(e);}
  finally{st.busy=false;if(INFAVI===st){if($('ia-file')){$('ia-file').disabled=false;$('ia-file').value='';}if($('ia-rp'))$('ia-rp').disabled=false;}}
}
async function infAvisoOriginal(){
  const st=INFAVI;if(!st?.actual?.id||st.busy)return;st.busy=true;const actual=st.actual;
  try{const {data,error}=await sb.from('infonavit_avisos_archivos').select('contenido').eq('importacion_id',actual.id).single();if(error)throw error;
    const hex=String(data?.contenido||'').replace(/^\\x/,'');if(!/^[a-f0-9]+$/i.test(hex)||hex.length%2)throw Error('Original no disponible.');
    const bytes=Uint8Array.from(hex.match(/../g),s=>parseInt(s,16));if(await sha256Hex(bytes)!==actual.archivo_sha256)throw Error('La huella del original no coincide. Descarga detenida.');
    if(typeof registrarDescarga==='function')await registrarDescarga(actual.archivo_nombre||'Aviso INFONAVIT.pdf',{tipo:'PDF',contiene:['NSS']});
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=actual.archivo_nombre;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(e){if(INFAVI===st&&$('ia-msg'))$('ia-msg').textContent='No se pudo descargar el PDF: '+textoError(e);}finally{st.busy=false;}
}
/* Confirmación de avisos: nunca ejecutar la actualización durante la lectura del archivo. */
function infAvisoPreparar(){
  const st=INFAVI;if(!st?.actual?.id||st.busy||!puedeEditarTrabajador())return;
  st.aprobacion={importacion:st.actual.id,plan:[],busy:false};
  modal2(`<div class="m-head"><h2>Confirmar cambios INFONAVIT</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body">
    <p>Se actualizarán los números faltantes o distintos y las cuotas detectadas, sólo de trabajadores activos con un crédito único. Se conservarán el documento, los valores anteriores y la bitácora.</p>
    <div class="grid" style="grid-template-columns:1fr 1fr"><div><label>Fecha real de recepción del aviso / cédula *</label><input id="ia-rec" type="date" max="${today()}" oninput="infAvisoInvalidarPlan()"></div><div><label>Aplicar en nómina desde *</label><input id="ia-desde" type="date" oninput="infAvisoInvalidarPlan()"></div></div>
    <p class="fhint">Para cambios de cuota selecciona el inicio de un periodo abierto: lunes para semanal, día 1 o 16 para quincenal. Si hay días intermedios pendientes, usa “Días/importe” en la ficha para su proporcional, sin inventar salarios. No se cambiarán cierres revisados, CFDI, pagos ni finiquitos guardados. La fecha de corte del reporte no sustituye la recepción del aviso.</p>
    <label>Motivo / referencia del respaldo *</label><input id="ia-motivo" placeholder="Ej. Actualización confirmada contra aviso del portal" maxlength="500">
    <button class="btn" id="ia-plan-btn" style="margin:12px 0" onclick="infAvisoPlan()">Revisar cambios antes de confirmar</button><div id="ia-plan-msg" role="status"></div><div id="ia-plan-out"></div>
    </div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="ia-aplicar" disabled onclick="unaVez(this,infAvisoAplicar)">Confirmar y actualizar fichas</button></div>`,'lg');
}
function infAvisoInvalidarPlan(){
  if(INFAVI?.aprobacion){INFAVI.aprobacion.plan=[];INFAVI.aprobacion.request=(INFAVI.aprobacion.request||0)+1;}
  if($('ia-aplicar'))$('ia-aplicar').disabled=true;if($('ia-plan-out'))$('ia-plan-out').innerHTML='';
}
/* Qué cambio va marcado. De cada persona sólo el aviso más reciente; el que es anterior al ya aplicado o ya se había aplicado
   queda a decisión de quien revisa, y el que el servidor rechazaría por la fecha no se puede marcar. */
function infAvisoMarcar(plan,desde){
  const dia=new Date(desde+'T12:00').getDay(),mes=Number(desde.slice(8)),fecha=x=>String(x.aviso?.fecha_aviso||'');
  return plan.map(x=>{
    const suyos=plan.filter(y=>y.descuento_id===x.descuento_id),mayor=suyos.map(fecha).sort().pop(),a=x.antes||{},b=x.despues||{},quin=b.periodicidad==='QUINCENAL';
    const dinero=['modalidad','periodicidad'].some(k=>(a[k]??null)!==(b[k]??null))||['factor','monto'].some(k=>Number(a[k]??NaN)!==Number(b[k]??NaN));
    if(dinero&&!(quin?[1,16].includes(mes):dia===1))return {marcar:false,fijo:true,nota:quin?'Cobra por quincena: para su cambio elige el día 1 o 16.':'Cobra por semana: para su cambio elige un lunes.'};
    if(x.estado==='ANTERIOR_AL_VIGENTE')return {marcar:false,nota:`Este aviso es del ${fmtD(fecha(x))} y ya se aplicó uno más reciente, del ${fmtD(x.ultimo_aviso)}.`};
    if(fecha(x)!==mayor)return {marcar:false,nota:`Hay un aviso más nuevo de esta persona, del ${fmtD(mayor)}.`};
    if(suyos.filter(y=>fecha(y)===mayor).length>1)return {marcar:false,nota:'Tiene dos avisos con la misma fecha: marca el que corresponda según el documento.'};
    if(x.estado==='YA_APLICADO')return {marcar:false,nota:'Este aviso ya se había aplicado, pero la ficha hoy trae otros datos. Márcalo si debe aplicarse otra vez.'};
    return {marcar:true,nota:''};
  });
}
/* Dos avisos de la misma persona no se aplican juntos. */
function infAvisoUno(el){
  const plan=INFAVI?.aprobacion?.plan||[],id=plan[Number(el.dataset.index)]?.descuento_id;if(!el.checked||!id)return;
  document.querySelectorAll('.ia-seleccion:checked').forEach(o=>{if(o!==el&&plan[Number(o.dataset.index)]?.descuento_id===id)o.checked=false;});
}
async function infAvisoPlan(){
  const st=INFAVI,a=st?.aprobacion;if(!a||a.busy)return;
  const recepcion=$('ia-rec').value,desde=$('ia-desde').value;
  if(!recepcion||!desde||recepcion>today()||desde<=recepcion){$('ia-plan-msg').textContent='Captura la fecha real de recepción (no puede ser futura) y la de aplicación: debe ser por lo menos el día siguiente a la recepción.';return;}
  a.busy=true;const req=a.request=(a.request||0)+1;$('ia-plan-btn').disabled=true;$('ia-aplicar').disabled=true;
  try{const {data,error}=await sb.rpc('infonavit_plan_cambios',{p_importacion:a.importacion,p_desde:desde});if(error)throw error;
    if(INFAVI!==st||st.aprobacion!==a||a.request!==req||!$('ia-plan-out'))return;
    a.plan=data||[];a.desde=desde;a.recepcion=recepcion;
    const marcas=infAvisoMarcar(a.plan,desde),listos=marcas.filter(m=>m.marcar).length;
    $('ia-plan-msg').textContent=a.plan.length?`${listos?`${listos} cambio(s) por confirmar. Desmarca los que no quieras aplicar.`:'Ningún cambio quedó marcado.'}${listos<a.plan.length?` ${a.plan.length-listos===1?'1 quedó':a.plan.length-listos+' quedaron'} sin marcar; el motivo está en su renglón.`:''}`:'No hay cambios aplicables: ya coinciden, ya se aplicaron o requieren revisión individual (crédito nuevo, suspensión o identidad ambigua).';
    $('ia-plan-out').innerHTML=`<div style="overflow:auto"><table style="width:100%;font-size:12px"><thead><tr><th>Aplicar</th><th>Trabajador / centro</th><th>Antes</th><th>Después</th></tr></thead><tbody>${a.plan.map((x,i)=>`<tr><td><input type="checkbox" class="ia-seleccion" data-index="${i}" ${marcas[i].marcar?'checked':''} ${marcas[i].fijo?'disabled':''} onchange="infAvisoUno(this)" aria-label="Aplicar cambio a ${esc(x.trabajador.nombre)}${x.aviso?.fecha_aviso?`, aviso del ${esc(fmtD(x.aviso.fecha_aviso))}`:''}" style="width:auto"></td><td style="white-space:normal">#${esc(x.trabajador.no_trab)} · ${esc(x.trabajador.nombre)}<br>${esc(x.trabajador.centro)}${x.aviso?.fecha_aviso?`<br><small>Aviso del ${esc(fmtD(x.aviso.fecha_aviso))}</small>`:''}${marcas[i].nota?`<br><b style="color:var(--amber)">${esc(marcas[i].nota)}</b>`:''}</td><td style="white-space:normal">Crédito: ${esc(x.antes.numero_credito||'Sin número')}<br>${esc(typeof textoEstado==='function'?textoEstado(x.antes.modalidad):x.antes.modalidad)} · factor ${money(x.antes.factor)}<br>Retención: $${money(x.antes.monto)} / ${esc(x.antes.periodicidad)}</td><td style="white-space:normal">Crédito: ${esc(x.despues.numero_credito)}<br>${esc(typeof textoEstado==='function'?textoEstado(x.despues.modalidad):x.despues.modalidad)} · factor ${money(x.despues.factor)}<br>Retención: $${money(x.despues.monto)} / ${esc(x.despues.periodicidad)}<br>Desde ${esc(fmtD(desde))}</td></tr>`).join('')}</tbody></table></div>`;
    $('ia-aplicar').disabled=!marcas.some(m=>!m.fijo);
  }catch(e){if(INFAVI===st&&$('ia-plan-msg'))$('ia-plan-msg').textContent='No se pudo preparar: '+fechaClara(textoError(e));}finally{a.busy=false;if(INFAVI===st&&$('ia-plan-btn'))$('ia-plan-btn').disabled=false;}
}
async function infAvisoAplicar(){
  const st=INFAVI,a=st?.aprobacion;if(!a||a.busy||!puedeEditarTrabajador())return;
  const motivo=$('ia-motivo').value.trim();
  if(motivo.length<8){$('ia-plan-msg').textContent='Indica el motivo o referencia (mínimo 8 caracteres).';return;}
  if(a.desde!==$('ia-desde').value||a.recepcion!==$('ia-rec').value||!a.plan.length){$('ia-plan-msg').textContent='Las fechas cambiaron. Vuelve a revisar el plan.';return;}
  const elegidos=[...document.querySelectorAll('.ia-seleccion:checked')].map(el=>a.plan[Number(el.dataset.index)]).filter(Boolean),dudosos=elegidos.filter(x=>x.estado);
  const seleccion=elegidos.map(x=>({folio:x.folio,descuento_id:x.descuento_id,huella:x.huella,...(x.estado?{confirmar_estado:x.estado}:{})}));
  if(!seleccion.length){$('ia-plan-msg').textContent='Selecciona al menos un cambio.';return;}
  if(!confirm(`${dudosos.length?`REVISA: marcaste ${dudosos.length} aviso(s) anterior(es) al vigente o ya aplicado(s) antes: ${dudosos.map(x=>`#${x.trabajador.no_trab} ${x.trabajador.nombre}`).join(', ')}.\n\n`:''}¿CONFIRMAR ${seleccion.length} cambio(s) desde ${fmtD(a.desde)}? Se actualizarán las fichas y la retención de periodos abiertos. Esta acción quedará en la bitácora.`))return;
  a.busy=true;st.busy=true;$('ia-aplicar').disabled=true;$('ia-plan-btn').disabled=true;let hecho=false;
  try{const {data,error}=await sb.rpc('infonavit_confirmar_cambios',{p_importacion:a.importacion,p_recepcion:a.recepcion,p_desde:a.desde,p_motivo:motivo,p_seleccion:seleccion});if(error)throw error;
    if(!data||Number(data.aplicados)!==seleccion.length)throw Error('Respuesta de confirmación incompleta; consulta la bitácora antes de reintentar.');
    markWrite();hecho=true;a.plan=[];
    // Refresca los créditos de todas las obras autorizadas, no sólo los de la obra abierta.
    if(OBRA){const r=await fetchAllRows(()=>sb.from('descuentos').select('*').eq('obra_id',OBRA.id));if(r.error)throw Error('Los cambios se guardaron, pero no se pudo refrescar la ficha: '+r.error.message);DESC=r.data||[];}
    if(INFAVI!==st||!$('ia-out'))return;if($('ia-plan-msg'))closeModal2();st.busy=false;await infAvisoActualizar();
    if($('ia-msg'))$('ia-msg').textContent=`${data.aplicados} cambio(s) confirmado(s) desde ${fmtD(a.desde)}. Fichas actualizadas; periodos anteriores conservan sus condiciones. Reabre o regenera los borradores abiertos para revisarlos.`;
  }catch(e){if(INFAVI===st&&$('ia-plan-msg'))$('ia-plan-msg').textContent=sinRespuesta(e)&&!hecho?'Se cortó la conexión y no sabemos si los cambios quedaron guardados. Pulsa «Revisar cambios antes de confirmar»: los que ya se guardaron no vuelven a salir.':(hecho?'':'No se completó la confirmación: ')+fechaClara(textoError(e));}finally{a.busy=false;st.busy=false;if(INFAVI===st){if($('ia-aplicar'))$('ia-aplicar').disabled=hecho;if($('ia-plan-btn'))$('ia-plan-btn').disabled=false;}}
}
/* FIN CONFIRMACION AVISOS */
/* FIN AVISOS INFONAVIT */

