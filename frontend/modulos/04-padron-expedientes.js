/* ---------- vista trabajadores ---------- */
/* Búsqueda del padrón por términos (04/12/2026): sin acentos, mayúsculas, puntuación ni espacios repetidos; cada término
   debe aparecer en algún dato indexado y todos son obligatorios, en cualquier orden. Filtra en memoria: ninguna consulta
   remota por tecla. Mismos datos indexados que antes: nombre, número, CURP, RFC, NSS, puesto, contratista, teléfono,
   correo, semana de ingreso y SIROC. */
function padronTextoBusqueda(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();}
/* Términos = palabras separadas por espacio, coma o punto y coma. Una palabra con puntuación interna (correo, teléfono con
   guiones, RFC con guion) es UN término que debe coincidir completo dentro de un mismo dato, como texto con espacios
   («JORGE RAMIREZ EXAMPLE TEST») o compacto («7710000004»). */
function padronTerminosBusqueda(q){
  const vistos=new Set(),out=[];
  String(q??'').split(/[\s,;]+/).forEach(palabra=>{
    const espaciado=padronTextoBusqueda(palabra);if(!espaciado||vistos.has(espaciado))return;
    vistos.add(espaciado);out.push({espaciado,compacto:espaciado.replaceAll(' ','')});
  });
  return out;
}
function padronIndiceBusqueda(w){
  // Caché por objeto: se reutiliza mientras los datos crudos no cambien (una edición o Realtime los invalida solos).
  const cache=padronIndiceBusqueda.cache||(padronIndiceBusqueda.cache=new WeakMap());
  const crudo=[fullName(w),w.no_trab,w.curp,w.rfc,w.nss,w.puesto,puestoNombre(w),w.contratista,w.telefono,w.correo,w.semana_ingreso,typeof sirocEtiqueta==='function'?sirocEtiqueta(w):''].map(v=>String(v??'')).join('\u0001');
  const previo=cache.get(w);if(previo&&previo.crudo===crudo)return previo.texto;
  // Cada dato se normaliza por separado y se une con «|»: ningún término puede coincidir entre dos datos distintos.
  const texto=crudo.split('\u0001').map(padronTextoBusqueda).filter(Boolean).join('|');
  cache.set(w,{crudo,texto});return texto;
}
function baseFiltered(personal=WORKERS){
  const terminos=padronTerminosBusqueda($('q').value), fc=$('flt-contratista').value, fp=$('f-periodo').value, fs=$('f-semana').value, fpu=$('flt-puesto')?$('flt-puesto').value:'',fsi=$('flt-siroc')?.value||'';
  return personal.filter(w=>{
    if(fc&&(fc==='__SIN__'?!!w.contratista:w.contratista!==fc))return false;
    if(fsi&&(fsi==='__SIN__'?!!w.siroc:w.siroc!==fsi))return false;
    if(fpu&&puestoNombre(w)!==fpu)return false;
    if(fp&&(w.periodo_pago||'SEMANAL')!==fp)return false;
    if(fs&&w.semana_ingreso!==fs)return false;
    if(terminos.length){const hay=padronIndiceBusqueda(w);if(!terminos.every(t=>hay.includes(t.espaciado)||hay.includes(t.compacto)))return false;}
    return true;
  });
}
function renderStats(base=baseFiltered()){
  const fc=$('flt-contratista').value, fp=$('f-periodo').value, fs=$('f-semana').value, q=$('q').value.trim(), fpu=$('flt-puesto')?$('flt-puesto').value:'';
  const filtro=[fc==='__SIN__'?'Sin contratista':fc,fpu,fp,fs?'Ingreso '+fs:'',q?`"${q}"`:''].filter(Boolean).join(' · ');
  const a=base.filter(w=>w.estatus==='ACTIVO').length, b=base.filter(w=>w.estatus==='BAJA').length,
        p=base.filter(w=>w.estatus==='PENDIENTE').length, c=base.filter(w=>w.estatus==='ACTIVO'&&String(w.cuenta).toUpperCase()==='CREAR').length,
        qn=base.filter(w=>w.estatus==='ACTIVO'&&w.periodo_pago==='QUINCENAL').length;
  $('stats').innerHTML=`
    ${filtro?`<div class="stat" style="border-left:4px solid var(--gold)"><div class="n" style="font-size:13px;padding-top:5px">${esc(filtro)}</div><div class="l">Mostrando</div></div>`:''}
    <div class="stat g"><div class="n">${a}</div><div class="l">Activos</div></div>
    <div class="stat r"><div class="n">${b}</div><div class="l">Bajas</div></div>
    <div class="stat a"><div class="n">${p}</div><div class="l">Pendientes</div></div>
    <div class="stat a"><div class="n">${c}</div><div class="l">Tarjetas por crear</div></div>
    ${qn?`<div class="stat b"><div class="n">${qn}</div><div class="l">Quincenales activos</div></div>`:''}
    <div class="stat"><div class="n">${base.length}</div><div class="l">${filtro?'Total del filtro':'Total registro'}</div></div>`;
}
function setSort(k){if(SORT.k===k)SORT.asc=!SORT.asc;else{SORT.k=k;SORT.asc=true;}renderTable();}
/* El aviso de la TABLA significa una sola cosa: el alta todavía no se ha
   presentado. Al guardar "ALTA PRESENTADA" desaparece de la fila; la falta
   del PDF del acuse se controla por separado en las alertas generales. */
function fechaAcuseISO(valor){
  const s=String(valor||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';
  const d=new Date(s+'T12:00:00Z');
  return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s?s:'';
}
function indiceAcusesIMSS(documentos){
  const indice=new Map();
  (documentos||[]).forEach(d=>{
    if(d.anulado||String(d.categoria||'').trim().toUpperCase()!=='ACUSE_IMSS')return;
    if(!indice.has(d.trabajador_id))indice.set(d.trabajador_id,[]);
    indice.get(d.trabajador_id).push(d);
  });
  return indice;
}
function estadoAcuseIMSS(w,tipo='ALTA',indice){
  if(!w)return {ok:false,porCotejar:false,presentada:false};
  const baja=tipo==='BAJA',reingreso=fechaAcuseISO(w.fecha_reingreso);
  const inicio=baja?fechaAcuseISO(w.fecha_baja):[fechaAcuseISO(w.fecha_alta),reingreso].sort().pop();
  const movimiento=String(w.movimiento_imss||'').trim().toUpperCase();
  const fechaMov=fechaAcuseISO(w.fecha_mov_imss);
  const tipos=baja?['BAJA']:['ALTA','REINGRESO'];
  const docs=(indice instanceof Map?indice.get(w.id)||[]:DOCSX||[]).filter(d=>
    d.trabajador_id===w.id&&!d.anulado&&String(d.categoria||'').trim().toUpperCase()==='ACUSE_IMSS'&&tipos.includes(String(d.subtipo||'').trim().toUpperCase()));
  // Excepción corroborada: primera alta procesada el lunes y fecha laboral
  // martes/miércoles de ESA semana, con movimiento CON ACUSE y fecha exacta.
  // Nunca se aplica por tolerancia general ni reutiliza un alta para reingreso.
  const lunesCorroborado=fecha=>{
    if(baja||reingreso||!inicio||movimiento!=='ALTA CON ACUSE'||fecha!==fechaMov)return false;
    const d=new Date(inicio+'T12:00:00Z'),dia=d.getUTCDay();
    if(dia!==2&&dia!==3)return false;
    d.setUTCDate(d.getUTCDate()-(dia-1));
    return fecha===d.toISOString().slice(0,10);
  };
  const corresponde=fecha=>!!(inicio&&fecha&&((fecha>=inicio&&
    (!baja&&w.estatus==='BAJA'&&fechaAcuseISO(w.fecha_baja)?fecha<=fechaAcuseISO(w.fecha_baja):true))||lunesCorroborado(fecha)));
  const ok=docs.some(d=>corresponde(fechaAcuseISO(d.fecha_doc)));
  // La fecha de subida NUNCA prueba a qué movimiento corresponde un acuse.
  const porCotejar=!ok&&docs.some(d=>!fechaAcuseISO(d.fecha_doc)||!inicio);
  // Una modificación salarial presentada del episodio actual no equivale al
  // PDF de ALTA, pero tampoco debe rotularse como alta sin presentar.
  const declarada=(baja?['BAJA PRESENTADA','BAJA CON ACUSE']:['ALTA PRESENTADA','ALTA CON ACUSE','MODIFICACION PRESENTADA','MODIFICACION CON ACUSE']).includes(movimiento);
  // Sin fecha y sin reingreso, lo que declara la ficha sólo puede ser su único movimiento de ese tipo.
  const presentada=ok||(declarada&&(corresponde(fechaMov)||(!fechaMov&&!reingreso)));
  return {ok,porCotejar,presentada};
}
function altaImssPendiente(w,indice){
  const estado=estadoAcuseIMSS(w,'ALTA',indice);
  return !!(w&&w.estatus!=='BAJA'&&(w.fecha_reingreso||w.fecha_alta)&&!estado.presentada&&!estado.porCotejar);
}
function altaImssPresentada(w,indice){
  return estadoAcuseIMSS(w,'ALTA',indice).presentada;
}
function tieneAcuseAltaImportado(w,indice){
  return estadoAcuseIMSS(w,'ALTA',indice).ok;
}
function acuseAltaPendiente(w,indice){
  const estado=estadoAcuseIMSS(w,'ALTA',indice);
  return !!(w&&w.estatus!=='BAJA'&&estado.presentada&&!estado.ok&&!estado.porCotejar);
}
/* opciones.excluirObra: sólo los acuses archivados en OTROS centros (los del centro ya llegan con sus documentos).
   opciones.concurrencia: lotes simultáneos (4 por omisión). */
async function cargarAcusesTrabajadores(trabajadores,opciones={}){
  const ids=[...new Set((trabajadores||[]).map(w=>w.id).filter(Boolean))],lotes=[];
  for(let i=0;i<ids.length;i+=100)lotes.push(ids.slice(i,i+100));
  const respuestas=new Array(lotes.length);let siguiente=0;
  await Promise.all(Array.from({length:Math.min(Math.max(1,Number(opciones.concurrencia)||4),lotes.length)},async()=>{
    for(;;){const i=siguiente++;if(i>=lotes.length)return;
      respuestas[i]=await fetchAllRows(()=>{
        const q=sb.from('documentos').select('*').eq('categoria','ACUSE_IMSS').eq('anulado',false).in('trabajador_id',lotes[i]);
        // Otros centros o sin centro: neq excluiría los acuses con obra_id NULL.
        return opciones.excluirObra?q.or('obra_id.is.null,obra_id.neq.'+opciones.excluirObra):q;
      });
    }
  }));
  const fallo=respuestas.find(r=>r?.error||!Array.isArray(r?.data));
  return fallo?{data:[],error:fallo.error||{message:'Respuesta incompleta de acuses'}}:{data:respuestas.flatMap(r=>r.data),error:null};
}
function openResumen(){
  const cs=[...new Set(WORKERS.map(w=>w.contratista||'(SIN CONTRATISTA)'))];
  const rows=cs.map(c=>{
    const g=WORKERS.filter(w=>(w.contratista||'(SIN CONTRATISTA)')===c);
    return {c,a:g.filter(w=>w.estatus==='ACTIVO').length,b:g.filter(w=>w.estatus==='BAJA').length,p:g.filter(w=>w.estatus==='PENDIENTE').length,t:g.length};
  }).sort((x,y)=>y.a-x.a);
  const T={a:rows.reduce((s,r)=>s+r.a,0),b:rows.reduce((s,r)=>s+r.b,0),p:rows.reduce((s,r)=>s+r.p,0),t:rows.reduce((s,r)=>s+r.t,0)};
  modal(`
    <div class="m-head"><h2>📊 Resumen por contratista · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px;font-size:12.5px">Da clic en un contratista para filtrar la tabla con su gente.</p>
      <div class="sect">Activos por puesto (catálogo unificado)</div>
      ${resumenPuestosHTML()}
      <div class="sect">Por contratista</div>
      <div class="tbl-wrap"><table style="min-width:0">
        <thead><tr><th>Contratista</th><th style="text-align:right">Activos</th><th style="text-align:right">Bajas</th><th style="text-align:right">Pendientes</th><th style="text-align:right">Total</th></tr></thead>
        <tbody>
          ${(window._RES=rows)&&rows.map((r,i)=>`<tr onclick="filtrarContratista(window._RES[${i}].c)">
            <td><button type="button" class="fila-nombre">${esc(r.c)}</button></td>
            <td style="text-align:right;color:var(--green);font-weight:700">${r.a}</td>
            <td style="text-align:right;color:var(--red)">${r.b}</td>
            <td style="text-align:right;color:var(--amber)">${r.p}</td>
            <td style="text-align:right;font-weight:700">${r.t}</td></tr>`).join('')}
          <tr class="franja-total">
            <td>TOTAL</td><td style="text-align:right;color:var(--green)">${T.a}</td>
            <td style="text-align:right;color:var(--red)">${T.b}</td>
            <td style="text-align:right;color:var(--amber)">${T.p}</td>
            <td style="text-align:right">${T.t}</td></tr>
        </tbody>
      </table></div>
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'md');
}
function resumenPuestosHTML(){
  const m={};WORKERS.filter(w=>w.estatus==='ACTIVO').forEach(w=>{const k=puestoNombre(w)||'(SIN PUESTO)';m[k]=(m[k]||0)+1;});
  return Object.entries(m).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="kv"><b>${esc(k)}</b><span>${v}</span></div>`).join('');
}
function filtrarContratista(c){
  closeModal();
  const sel=$('flt-contratista'),valor=c==='(SIN CONTRATISTA)'?'__SIN__':c;
  sel.value=[...sel.options].some(o=>o.value===valor)?valor:'';
  renderTable();
}
function marcadorAcuseIMSS(w,tipo,indice){
  const baja=tipo==='BAJA',{ok,porCotejar}=estadoAcuseIMSS(w,tipo,indice);
  const nombre=baja?'Baja':w.fecha_reingreso?'Reingreso':'Alta';
  return `<span class="acuse-mark ${ok?'ok':'missing'}" title="${esc(nombre)}: ${ok?'acuse archivado del movimiento actual':porCotejar?'hay un archivo sin fecha de movimiento; verifica su correspondencia':'falta acuse del movimiento actual'}">${ok?`✓ ${nombre} con acuse`:porCotejar?`⚠ Acuse de ${nombre.toLowerCase()} por cotejar`:`⚠ Falta acuse de ${nombre.toLowerCase()}`}</span>`;
}
function marcadoresIMSS(w,indice){
  return `<span class="acuse-marks">${marcadorAcuseIMSS(w,'ALTA',indice)}${w.estatus==='BAJA'?marcadorAcuseIMSS(w,'BAJA',indice):''}</span>`;
}
function renderTable(){
  const fe=$('f-estatus').value;
  const datos=window.PLATINUM_DATOS,fuente=datos?.vista('trabajadores',WORKERS)??WORKERS;
  const base=baseFiltered(window.PLATINUM_PADRON?.personasDelCentro(fuente)??fuente);
  const rows=base.filter(w=>!fe||w.estatus===fe);
  renderStats(base);
  if(window.PLATINUM_PADRON?.render(rows))return;
  $('tbody').innerHTML='<tr><td colspan="9"><div class="empty">No se pudo cargar la vista del padrón. Recarga la plataforma.</div></td></tr>';
}
/* Búsqueda con espera breve (2026-12-05): cada tecla sólo reprograma el filtro; el padrón se dibuja 120 ms después
   de la última. El campo conserva oninput="renderTable()" en la plantilla; este escucha de captura lo intercepta antes
   para no dibujar en cada tecla. Cualquier otra llamada a renderTable() sigue siendo inmediata. */
let PADRON_BUSQUEDA_ESPERA=null;
function buscarPadron(){
  clearTimeout(PADRON_BUSQUEDA_ESPERA);
  PADRON_BUSQUEDA_ESPERA=setTimeout(()=>{PADRON_BUSQUEDA_ESPERA=null;renderTable();},120);
}
if(typeof document!=='undefined'&&typeof document.addEventListener==='function')document.addEventListener('input',e=>{
  if(e.target?.id!=='q'||e.target.closest?.('#view-trab')===null)return;
  e.stopImmediatePropagation();buscarPadron();
},true);

/* ---------- navegación entre trabajadores (flechas de la ficha) ---------- */
function navTrabajadores(){
  // usa el orden actual de la tabla; si no hay, cae a todos los de la obra por no_trab
  let ids=(window._NAVIDS||[]).filter(id=>WORKERS.some(w=>w.id===id));
  if(!ids.length)ids=[...WORKERS].sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9)).map(w=>w.id);
  return ids;
}
function abrirTrabajadorVecino(id,dir){
  const ids=navTrabajadores(); const i=ids.indexOf(id);
  if(i<0)return; const j=i+dir;
  if(j<0||j>=ids.length){toast(dir<0?'Ya es el primero del listado.':'Ya es el último del listado.');return;}
  openDetail(ids[j]);
}
/* ---------- detalle ---------- */
/* ---------- DOCUMENTOS DE LA FICHA (2026-09-02) ------------------------
   Se sacó a su propia función para poder volver a pintar SOLO este pedazo
   cuando llega la consulta dirigida del trabajador (ver refrescaDocsDe). */
function fichaDocsHTML(w,exp){
  /* 04/12/2026: la ficha se arma con la consulta canónica del servidor (control_expediente_documental), no con la
     caché global DOCSX. Lista, conteos y faltantes salen de la MISMA respuesta; sin respuesta confirmada (o mientras se
     actualiza) no hay faltantes. Los originales recibidos sin registrar se muestran aparte y no cuentan como recibos. */
  if(!exp||exp.trabajador_id!==w.id)return '<p class="fhint" role="status">Consultando recibos, CFDI y acuses del expediente…</p>';
  const id=v=>String(v??'').replace(/[^0-9A-Za-z-]/g,''),wid=id(w.id);
  const docs=(exp.documentos||[]).filter(x=>x.trabajador_id===w.id);
  const ac=(exp.acuses||[]).filter(x=>x.trabajador_id===w.id);
  const re=docs.filter(x=>x.categoria==='RECIBO_NOMINA'),cf=docs.filter(x=>x.categoria==='CFDI_NOMINA');
  const n=exp.conteos||{},total=k=>Number(n[k])||0;
  const centro=o=>o&&o!==exp.obra_id?' · '+esc((typeof OBRAS!=='undefined'&&OBRAS.find(z=>z.id===o)?.nombre)||'otro centro'):'';
  const item=x=>`<div class="kv" data-ficha-documento="${id(x.id)}"><b>${esc(x.subtipo||'DOC')} ${esc(x.semana||'')}</b><span>${esc(x.nombre_archivo)} · ${fmtD(x.periodo_inicio||x.fecha_doc||x.created_at)}${x.periodo_inicio&&x.periodo_fin?' al '+fmtD(x.periodo_fin):''}${centro(x.obra_id)} <button class="btn" style="padding:2px 10px;font-size:11px;margin-left:8px" onclick="verDoc('${id(x.id)}')">📄 Ver</button> <button class="btn" style="padding:2px 8px;font-size:11px" onclick="openRenombrarDoc('${id(x.id)}','${wid}')" title="Cambiar el nombre y el tipo de movimiento (ALTA, BAJA...)">✎</button> <button class="btn danger" style="padding:2px 8px;font-size:11px" onclick="anularDoc('${id(x.id)}','${wid}')" title="Quitar del expediente (queda rastro de quién y por qué)">🗑</button></span></div>`;
  const caja=(filas,vacio)=>{const l=filas.length?filas.map(item).join(''):`<div class="kv"><b>—</b><span>${vacio}</span></div>`;
    return filas.length>8?`<div style="max-height:300px;overflow:auto;border:1px solid var(--border);border-radius:8px;margin-top:4px">${l}</div>`:l;};
  const cuenta=(cargados,k)=>exp.siguiente&&cargados<total(k)?`${total(k)} · ${cargados} cargados`:String(total(k));
  // Abrir el periodo exacto en el archivo por periodo (centro, fecha, periodicidad); sin código en atributos.
  const abrir=(texto,p)=>`<button class="btn" type="button" style="padding:2px 10px;font-size:11px;margin-left:6px" data-exp-abrir ${Object.entries(p).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>`data-${k}="${esc(v)}"`).join(' ')}>${texto}</button>`;
  // Faltantes: periodos CONCLUIDOS de los cierres que incluyen a la persona sin recibo PDF de ese periodo.
  const cierres=Array.isArray(exp.cierres)?exp.cierres:[],recSet=new Set((exp.semanas_recibo||[]).map(x=>w.id+'|'+String(x)));
  const completo=typeof OBRA_CARGA_COMPLETA==='undefined'||OBRA_CARGA_COMPLETA;
  const verificable=!exp.errorActualizar&&!exp.actualizando;
  // Con cierres: un faltante por PERIODO (concluido y sin recibo según el servidor); sin cierres, la regla del centro.
  const faltP=verificable&&cierres.length?cierresSinRecibo(cierres):null;
  const falt=!verificable?null:faltP?faltP.map(c=>Number(c.semana)):exp.centro_con_cierres?[]:completo?faltantesReciboDe(w,recSet,[]):null;
  const exigibles=new Set(cierres.filter(c=>c.concluido===true&&c.estado!=='CANCELADO').map(c=>(c.desde||'')+'|'+c.semana)).size;
  const primero=faltP?.[0]||null,repetidas=new Set((faltP||[]).map(c=>c.semana)).size!==(faltP||[]).length;
  // Mismos datos que abre el archivo por periodo desde un cierre: año, y mes/quincena si es quincenal, tomados de «desde».
  const periodoDe=c=>{const de=/^\d{4}-\d{2}-\d{2}$/.test(String(c?.desde||''))?c.desde:null,q=c?.periodo==='QUINCENAL'&&de;
    return {obra:exp.obra_id,semana:c?.semana,fecha:de,periodicidad:c?.periodo,anio:de?.slice(0,4),mes:q?Number(de.slice(5,7)):null,quincena:q?(Number(de.slice(8,10))<16?1:2):null};};
  const etiqueta=(W,c)=>'<span class="badge PENDIENTE" style="font-size:10px;margin:1px"'+(c?.desde?' title="'+esc(fmtD(c.desde)+' al '+fmtD(c.hasta))+'"':'')+'>S'+esc(W)+(repetidas&&c?.desde?' · '+esc(fmtD(c.desde)):'')+'</span>';
  const faltHtml=exp.errorActualizar
    ?`<div class="kv" role="alert" style="background:var(--amber-bg)"><b style="color:var(--amber)">Sin verificar</b><span>No se pudo actualizar el expediente: ${esc(exp.errorActualizar)}. No se calculan faltantes con datos incompletos. <button class="btn" type="button" style="padding:2px 10px;font-size:11px;margin-left:6px" data-exp-reintentar>Reintentar</button></span></div>`
    :exp.actualizando?'<p class="fhint" role="status" data-exp-actualizando>Actualizando el expediente… Los faltantes se muestran al confirmar la consulta.</p>'
    :falt===null?'<p class="fhint">La verificación de faltantes por periodo de este centro está en Pagos y conciliación.</p>'
    :falt.length?`<div class="kv" data-exp-faltantes="${falt.length}" style="background:var(--amber-bg)"><b style="color:var(--amber)">⚠ Faltan ${falt.length}</b><span>${falt.map((W,i)=>etiqueta(W,faltP?.[i])).join(' ')} ${abrir('📎 Importar recibos',primero?periodoDe(primero):{obra:exp.obra_id,semana:falt[0]})}</span></div>`
    :`<div class="kv" data-exp-faltantes="0"><b style="color:var(--green)">✔ Completos</b><span>${!cierres.length?'No falta ningún recibo de nómina de los periodos concluidos.':exigibles?`Tiene recibo PDF de ${exigibles===1?'el periodo cerrado y concluido':'los '+exigibles+' periodos cerrados y concluidos'} en que aparece.`:'Sin periodos concluidos exigibles por ahora.'}</span></div>`;
  const pend=Array.isArray(exp.pendientes_archivo)?exp.pendientes_archivo:[];
  const pendHtml=pend.length?`<div class="sect">Originales recibidos sin registrar (${pend.length})</div><p class="fhint">Ya están guardados en el archivo por periodo; no hace falta volver a subirlos. Ábrelos en su periodo para confirmar o corregir la lectura. No cuentan como recibos hasta registrarse.</p>
        ${pend.map(a=>`<div class="kv" data-exp-pendiente="${id(a.id)}"><b>${esc(a.formato||'ORIGINAL')}${a.semana?' · S'+esc(a.semana):''}${centro(a.obra_id)}</b><span>${a.desde&&a.hasta?esc(fmtD(a.desde))+' al '+esc(fmtD(a.hasta))+' · ':''}${esc(a.motivo||'Pendiente de revisión')} ${abrir('Abrir periodo',{obra:a.obra_id,semana:a.semana,fecha:a.desde,periodicidad:a.periodicidad,anio:a.anio,mes:a.mes,quincena:a.quincena})}</span></div>`).join('')}`:'';
  const rev=Array.isArray(exp.revision)?exp.revision:[];
  const revHtml=rev.length?`<div class="kv" role="note" data-exp-revision="${rev.length}" style="background:var(--amber-bg)"><b style="color:var(--amber)">Revisión</b><span>${rev.length} documento(s) archivado(s) quedaron ligados a otra ficha o centro, o su registro no existe o está anulado. No se muestran aquí ni cuentan como recibos hasta revisarse.</span></div>`:'';
  const cargados=docs.length,totalDocs=total('recibos_pdf')+total('cfdi_xml');
  const mas=exp.siguiente?`<div class="ficha-section-actions"><span class="fhint" role="status">Mostrando ${cargados} de ${totalDocs} recibos y CFDI.</span>${exp.errorMas?`<span class="fhint" role="alert">No se cargó la siguiente página: ${esc(exp.errorMas)}</span>`:''}<button class="btn" type="button" data-exp-mas ${exp.cargandoMas||exp.actualizando?'disabled aria-busy="true"':''}>${exp.cargandoMas?'Cargando…':exp.errorMas?'Reintentar':'Cargar más recibos y CFDI'}</button></div>`:'';
  return `${revHtml}<div class="sect">Acuses IMSS (${ac.length})</div>${ac.length?ac.map(item).join(''):'<div class="kv"><b>—</b><span>Sin acuses archivados. Súbelos con 📎 Importar PDFs.</span></div>'}${exp.acuses_completos===false?'<p class="fhint">Se muestran los 500 acuses más recientes.</p>':''}
        <div class="sect">Recibos de nómina PDF (${cuenta(re.length,'recibos_pdf')})</div>${faltHtml}${caja(re,'Sin representaciones PDF archivadas.')}
        <div class="sect">CFDI de nómina XML (${cuenta(cf.length,'cfdi_xml')})</div>${caja(cf,'Sin XML fiscales archivados.')}${mas}${pendHtml}`;
}
/* Trae los documentos de UN trabajador directo de la base, filtrando en el
   servidor con .eq('trabajador_id', id). Es una red de seguridad: aunque la
   carga masiva de la obra fallara o se quedara corta, la ficha SIEMPRE
   muestra lo que de verdad hay archivado de esa persona. Además es barato
   —son unas cuantas filas, no miles— y no toca ningún límite de paginación.
   Lo que llegue se mezcla en DOCSX para que el resto de la app también lo vea. */
async function refrescaDocsDe(id){
  if(!id||!sb)return null;
  const {data,error}=await fetchAllRows(()=>sb.from('documentos').select('*')
    .eq('trabajador_id',id).eq('anulado',false));
  if(error||!data)return null;
  const conocidos=new Set((DOCSX||[]).map(d=>d.id));
  const nuevos=data.filter(d=>!conocidos.has(d.id));
  // Sustituye su caché completa: un acuse anulado/retirado no puede seguir
  // confirmando el alta por haber quedado en memoria. No toca otros expedientes.
  DOCSX=(DOCSX||[]).filter(d=>d.trabajador_id!==id).concat(data);
  return nuevos.length;
}
function fichaPagosHTML(w){
  // Pago bancario con fecha real, referencia, concepto, periodo y aplicación comprobada (resolución bancaria del servidor).
  const ps=(PAGOS||[]).filter(p=>p.trabajador_id===w.id).sort((a,b)=>String(b.fecha_pago||'').localeCompare(String(a.fecha_pago||''))||(parseInt(normSem(b.semana))||0)-(parseInt(normSem(a.semana))||0)||String(b.created_at).localeCompare(String(a.created_at)));
  const res=window.PAGOS_RESOLUCION||new Map(),APL={CONCILIADO:'Conciliado · aplicado a la obligación',CONCILIADO_REUTILIZADO:'Conciliado con pago existente',CHEQUE_CANCELADO:'Conciliado · cheque sustituido',PAGO_PARCIAL:'Aplicación parcial',VINCULACION_PENDIENTE:'Registrado · vinculación pendiente',PREVISION_POR_AUTORIZAR:'Registrado · incluye previsión: se aplica después de autorizar el cierre',AUTORIZACION_PENDIENTE:'Registrado · pendiente de conciliador autorizado',RECHAZADO_REGISTRADO:'Rechazo registrado'};
  const aplicacion=p=>{const r=res.get(p.id),x=globalThis.explicacionBanco?.(r)??r?.resultado?.explicacion;if(r)return (APL[r.estado]||String(r.estado||'').replace(/_/g,' ').toLowerCase())+(x?' · '+x:'');return p.conciliacion_archivo_id||p.banco_operacion_clave?'Registrado · aplicación por confirmar':'Registro previo sin resolución bancaria';};
  const lista=ps.map(p=>{const c=p.banco_contexto||{};return `<div class="kv" data-ficha-pago="${esc(p.id)}"><b>${esc(p.semana||'—')} · ${esc(c.concepto&&c.concepto!=='TODOS'?c.concepto:p.descripcion||'Pago')} · ${esc(p.origen||'TRANSFERENCIA')}</b><span><b>$${money(p.importe)}</b> · ${esc(fmtD(p.fecha_pago)||'fecha pendiente')} · ${esc(p.banco||'BBVA')} · <span class="badge ${String(p.estado).toUpperCase()==='RECHAZADO'?'BAJA':'ACTIVO'}">${esc(p.estado||'EXITOSO')}</span>${p.folio_lote?`<br><span style="font-size:11px;color:var(--mut)">Referencia ${esc(p.folio_lote)}${p.cuenta_mask?' · cuenta '+esc(p.cuenta_mask):''}</span>`:''}<br><span style="font-size:11px" data-ficha-aplicacion>${esc(aplicacion(p))}</span></span></div>`;}).join('');
  return `<div class="sect">Pagos bancarios importados (${ps.length})</div>${window.PAGOS_RESOLUCION_ERROR?`<p class="fhint">Aplicación no consultada: ${esc(window.PAGOS_RESOLUCION_ERROR)}</p>`:''}${ps.length?`<div style="max-height:260px;overflow:auto;border:1px solid var(--border);border-radius:8px">${lista}</div>`:'<div class="kv"><b>—</b><span>Sin pagos globales o individuales vinculados.</span></div>'}`;
}
async function refrescaPagosDe(id){
  if(!id||!sb)return 0;
  const {data,error}=await fetchAllRows(()=>sb.from('pagos').select('*').eq('trabajador_id',id));
  if(error||!data)return 0;
  PAGOS=(PAGOS||[]).filter(p=>p.trabajador_id!==id).concat(data);
  return data.length;
}
async function openFichaIncidentes(id){
  const w=WORKERS.find(x=>x.id===id);if(!w)return;
  const abierto=await openCtrlIncidentes(id);
  if(abierto===false)return;
  const input=$('salud-buscar');if(input){input.value=fullName(w);ctrlFiltrarSalud(input.value);}
}
function fichaResumenHTML(w,verificado=false){
  const cuad=CUADS.find(c=>c.id===w.id_cuadrilla);
  const programado=window.PLATINUM_PADRON?.programado(w);
  const item=(k,v)=>`<div><dt>${esc(k)}</dt><dd>${esc(v||'—')}</dd></div>`;
  return `<section class="worker-block"><h3>Relación laboral</h3><dl>${item('Puesto',puestoNombre(w))}${item('Contratista',w.contratista)}${typeof sirocsObra==='function'&&sirocsObra(w.obra_id).length?item('SIROC',sirocEtiqueta(w)||'Sin asignar'):''}${item('Cuadrilla',cuad?.nombre)}${item('Estatus registrado',w.estatus)}${item('Alta inicial',fmtD(w.fecha_alta))}${item('Última baja',fmtD(w.fecha_baja))}${item('Reingreso efectivo',fmtD(w.fecha_reingreso))}${programado?item('Vigencia',programado):''}</dl></section>
  <section class="worker-block"><h3>Estado del expediente</h3>${marcadoresIMSS(w)}${verificado&&w.estatus==='PENDIENTE'?`<div style="background:var(--amber-bg);border:1px solid #ecd9a0;border-radius:8px;padding:10px 14px;margin-bottom:16px;font-size:13px"><b style="color:var(--amber)">⏳ PENDIENTE</b> — ${(function(){if(w.pendiente_manual)return 'Pausado manualmente — <b>'+esc(w.motivo_pendiente||'SIN MOTIVO')+'</b>. No sale en proyección ni requisición y NO se reactiva solo: usa "Marcar ACTIVO" cuando se resuelva.';const f=datosFaltantes(w);return f.length?'Falta capturar: <b>'+f.join(', ')+'</b>. Al completarlo pasará a ACTIVO solo, o usa el botón "Marcar ACTIVO".':'Ya tiene todos los datos: usa el botón "Marcar ACTIVO".';})()}</div>`:''}</section>`;
}
function agruparExpedienteFicha(w,seccion,expediente){
  const d=w.docs||{},kv=(l,v)=>`<div class="kv"><b>${l}</b><span>${(v??'')||'—'}</span></div>`;
  const chq=seccion==='nomina'?CHEQUES.filter(c=>c.trabajador_id===w.id||(!c.trabajador_id&&w.curp&&c.curp===w.curp&&c.obra_id===w.obra_id)).sort((a,b)=>Number(normSem(a.semana))-Number(normSem(b.semana))):[];
  if(seccion==="identidad")return `<div class="sect">Datos personales <button class="btn" onclick="openValidar('${w.id}')">Validar identidad</button></div>
      ${kv('CURP',esc(w.curp))}${kv('RFC',esc(w.rfc))}${kv('NSS',esc(w.nss))}${kv('Fecha de nacimiento',fmtD(w.fecha_nacimiento)+(w.fecha_nacimiento?' ('+edad(w.fecha_nacimiento)+' años)':''))}${kv('Género',esc(w.genero))}${kv('Estado civil',esc(w.estado_civil))}${kv('Escolaridad',esc(w.escolaridad))}${kv('Nacionalidad',esc(w.nacionalidad))}${kv('Edo. nacimiento',esc(w.edo_nacimiento))}${kv('Dirección',esc(w.direccion))}${kv('C.P.',esc(w.cp))}${kv('Teléfono',esc(w.telefono))}${kv('Correo',esc(w.correo))}${kv('Beneficiario',esc(w.beneficiario)+((w.benef_parentesco||w.benef_telefono||(w.benef_porcentaje!=null&&w.benef_porcentaje!==''))?` <span style="color:var(--mut);font-size:11.5px">(${[w.benef_parentesco?esc(w.benef_parentesco):'',w.benef_telefono?'tel. '+esc(w.benef_telefono):'',(w.benef_porcentaje!=null&&w.benef_porcentaje!=='')?esc(w.benef_porcentaje)+'%':''].filter(Boolean).join(' · ')})</span>`:''))}`;
  if(seccion==="contratacion")return `<div class="sect">Obra y puesto</div>
      ${kv('Obra',esc(OBRA.nombre))}${typeof sirocsObra==='function'&&sirocsObra(w.obra_id).length?kv('SIROC',esc(sirocEtiqueta(w)||'Sin asignar')):''}${kv('Contratista',esc(w.contratista))}${kv('No. trabajador',w.no_trab)}${kv('Puesto',esc(puestoNombre(w)))}${kv('Funciones',esc(w.funciones))}${kv('Turno',esc(w.turno))}${kv('Semana de ingreso',esc(w.semana_ingreso))}${kv('Fecha alta',fmtD(w.fecha_alta))}${w.fecha_reingreso?kv('Fecha de reingreso',fmtD(w.fecha_reingreso)+' (la antigüedad cuenta desde aquí)'):''}${kv('Tipo de contrato',esc(camposContratoTrabajador(w,OBRA).tipo_contrato)+(camposContratoTrabajador(w,OBRA).fecha_fin_contrato?' · vence '+fmtD(camposContratoTrabajador(w,OBRA).fecha_fin_contrato):''))}${(w.estatus==='BAJA'||w.fecha_baja)?kv('Fecha baja'+(w.estatus!=='BAJA'?' anterior':''),fmtD(w.fecha_baja))+(w.estatus==='BAJA'?kv('Monto finiquito',w.monto_finiquito!=null?'$'+money(w.monto_finiquito):''):''):''}
${kv('Cuadrilla',esc(CUADS.find(c=>c.id===w.id_cuadrilla)?.nombre))}
<div class="ficha-section-actions">      <button class="btn" onclick="openContrato('${w.id}')">📄 Contrato</button>
      <button class="btn" onclick="openConstanciaLaboral('${w.id}')">📜 Constancia laboral</button>
      ${w.estatus==='PENDIENTE'?`<button class="btn" style="color:var(--green);border-color:#b7dcc8" onclick="unaVez(this,()=>doActivar('${w.id}'))">✔ Marcar ACTIVO</button>`:''}
      ${w.estatus==='ACTIVO'?`<button class="btn" style="color:#8a6d1a;border-color:#ecd9a0" onclick="openPendiente('${w.id}')">⏸ Pasar a PENDIENTE</button>
      `:''}${w.estatus!=='BAJA'?`<button class="btn" onclick="openTransferencia('${w.id}')">🔁 Transferir de obra</button>`:''}
      ${w.estatus!=='BAJA'
        ?`<button class="btn" onclick="openSeparacionDoc('${w.id}')">📄 Documento de separación</button>`
        :`<button class="btn" onclick="openRenuncia('${w.id}')">📄 Renuncia y finiquito</button>
           <button class="btn" onclick="doReactivar('${w.id}')">Reingresar en este centro</button>
           <button class="btn" onclick="openTransferencia('${w.id}',{reingreso:true})">Reingresar en otro centro</button>`}
      ${esAdmin()?`<button class="btn danger" style="background:#7a1414;border-color:#7a1414" onclick="openEliminarTrabajador('${w.id}')">🗑 Eliminar (papelera)</button>`:''}</div>`;
  if(seccion==="nomina")return `<div class="sect">Salario <button class="btn" style="padding:2px 10px;font-size:11.5px;float:right" onclick="openHistSalario('${w.id}')">📈 Historial de salario</button></div>
      ${kv('Periodo de pago',w.periodo_pago||'SEMANAL')}${kv('SD','$'+money(w.sd))}${kv('SDI','$'+esc(w.sdi??'—'))}${kv('Salario '+(w.periodo_pago==='QUINCENAL'?'quincenal':'semanal'),'$'+money(w.sal_semanal))}
      <div class="sect">Datos bancarios</div>
      ${kv('Cuenta',esc(w.cuenta))}${kv('CLABE',esc(w.clabe))}${kv('Banco',esc(w.banco))}${kv('Forma de pago',esc(w.forma_pago))}${kv('Observaciones',esc(w.observaciones))}
      ${(function(){
        /* CONTROL INTERNO SALARIAL (Bloque 2) — solo VIP.
           Esconder el recuadro no protegería nada: lo que de verdad tapa las
           cifras es la política RLS de sueldos_internos, que a quien no es VIP
           le devuelve CERO filas. Este `if` solo evita mostrar un recuadro
           vacío a quien no tiene por qué verlo. */
        if(!esVip())return '';
        const si=sueldoInternoDe(w.id)||{};
        const dif=(Number(si.sueldo_real)||0)-(Number(si.sueldo_imss)||0);
        return `<div class="sect">Control interno salarial <span class="badge PENDIENTE" style="font-size:9.5px;margin-left:6px">SOLO VIP</span></div>
        <div class="kv" style="background:var(--blue-bg)"><b>Métrica interna</b><span style="font-size:12px">Estas cifras <b>no intervienen</b> en el cálculo de nómina, ISR ni IMSS: son solo para medir la diferencia entre lo registrado y lo que se paga.</span></div>
        <div class="kv"><b>Sueldo registrado (IMSS)</b><span>${si.sueldo_imss!=null?'$'+money(si.sueldo_imss):'<span style="color:var(--mut)">sin capturar</span>'}</span></div>
        <div class="kv"><b>Sueldo real</b><span>${si.sueldo_real!=null?'$'+money(si.sueldo_real):'<span style="color:var(--mut)">sin capturar</span>'}</span></div>
        ${(si.sueldo_imss!=null&&si.sueldo_real!=null)?`<div class="kv"><b>Diferencia</b><span><b style="color:${dif>0?'var(--amber)':'var(--txt)'}">${dif>=0?'+':''}$${money(dif)}</b>${si.sueldo_imss>0?` · el real es ${Math.round((Number(si.sueldo_real)/Number(si.sueldo_imss))*100)}% del registrado`:''}</span></div>`:''}
        <div class="kv"><b></b><span><button class="btn" style="padding:3px 12px;font-size:12px" onclick="openSueldoInterno('${w.id}')">✎ Editar control interno</button>${si.actualizado_por?` <span style="color:var(--mut);font-size:11px;margin-left:8px">Última edición: ${esc(si.actualizado_por)}</span>`:''}</span></div>`;
      })()}
      <div id="fd-pagos">${fichaPagosHTML(w)}</div>
      ${window.PLATINUM_PAGO_CORREGIR?.botonFicha(w)||''}
      ${chq.length?`<div class="sect">Cheques de este trabajador (${chq.length})</div>
        ${chq.map(c=>`<div class="kv"><b>${esc(c.semana)} · ${esc(c.tipo_pago)}</b><span>$${money(c.importe)} · ${c.num_cheque?'Cheque '+esc(c.num_cheque):'sin número'} · <span class="badge ${c.estatus}">${c.estatus}</span></span></div>`).join('')}`:''}
<div class="ficha-section-actions">      ${window.PLATINUM_RRHH?`<button class="btn" onclick="conCentroCompleto(()=>PLATINUM_RRHH.abrir('importe','${w.id}'))">🔎 Explicar nómina</button>`:''}      ${window.PLATINUM_RECORRIDO?`<button class="btn" onclick="PLATINUM_RECORRIDO.abrir(null,'${w.id}',null,'${periodoPago(w)}')">Preparación de nómina</button>`:''}</div>`;
  if(seccion==="incidencias")return `<div class="ficha-section-actions"><button class="btn" onclick="openPapelesFiniquito()">Papeles de prestaciones</button><button class="btn" onclick="fichaPrestaciones('${w.id}')">Simular prestaciones para revisión</button></div>
      ${(function(){
        const fijos=DESC.filter(d=>d.trabajador_id===w.id&&d.recurrente&&d.activo);
        const inc=DESC.filter(d=>d.trabajador_id===w.id&&!d.recurrente&&d.activo).sort((a,b)=>String(b.semana).localeCompare(String(a.semana))).slice(0,8);
        return `<div class="sect">Descuentos <button class="btn" style="float:right;padding:3px 10px;font-size:11.5px;margin-top:-4px" onclick="openDescuento('${w.id}')">＋ Agregar descuento fijo</button></div>
        ${fijos.length?fijos.map(d=>`<div class="kv"><b>${esc(d.tipo)} (fijo)</b><span>${esc(retTextoActual(d,w))} · ${String(d.tipo).toUpperCase()==='INFONAVIT'?`crédito ${numeroCreditoInfonavit(d)?esc(numeroCreditoInfonavit(d)):'<b style="color:var(--amber)">⚠ número sin cotejar</b>'} · `:''}${esc(d.motivo)||'sin nota'}${exResumen(d)} <button class="btn" style="padding:2px 8px;font-size:11px;margin-left:6px" onclick="openDescuento('${w.id}','${d.id}')">✏️ Editar</button> <button class="btn" style="padding:2px 8px;font-size:11px;margin-left:6px" onclick="openAjusteRetencion('${d.id}')">＋ Días/importe</button> ${String(d.tipo).toUpperCase()==='INFONAVIT'?`<button class="btn" style="padding:2px 8px;font-size:11px;margin-left:6px" onclick="openCreditoNumero('${d.id}')">No. crédito</button>`:''} <button class="btn" style="padding:2px 8px;font-size:11px;margin-left:6px" onclick="openExcepcion('${d.id}')">⏸/×2 Periodo</button> <button class="btn danger" style="padding:2px 8px;font-size:11px;margin-left:8px" onclick="toggleDescuento('${d.id}',false)">Desactivar</button></span></div>`).join(''):'<div class="kv"><b>Fijos</b><span>Sin descuentos fijos activos</span></div>'}
        ${inc.length?inc.map(d=>`<div class="kv"><b>${esc(d.semana)} · ${esc(d.tipo)}</b><span>$${money(d.monto)} · ${esc(String(d.motivo||'').replace(/\s*·?\s*CAL:[0-9a-f-]{36}/gi,''))} <button class="btn danger" style="padding:2px 8px;font-size:11px;margin-left:8px" onclick="toggleDescuento('${d.id}',false)">Quitar</button></span></div>`).join(''):''}`;
      })()}
      ${(function(){
        const s=saldoVac(w);
        const f=fueraHoy(w);
        const nActas=ACTAS.filter(a=>a.trabajador_id===w.id&&a.activo!==false).length;
        const nomU=NOM.filter(n=>n.trabajador_id===w.id&&n.activo!==false).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))[0];
        return `<div class="sect">Vacaciones, actas y NOM-035</div>
        <div class="kv"><b>Vacaciones</b><span>Saldo <b style="color:var(--green)">${s.saldo}</b> de ${s.derecho} día(s) · ${s.anios} año(s) de antigüedad ${f?` · <span class="badge PENDIENTE">${esc(f.tipo)} hasta ${fmtD(f.fecha_fin)}</span>`:''} <button class="btn" style="padding:2px 10px;font-size:11px;margin-left:6px" onclick="openVacForm('${w.id}')">🌴 Ver / registrar</button></span></div>
        <div class="kv"><b>Actas</b><span>${nActas?nActas+' registro(s) en su expediente':'Sin actas'} <button class="btn" style="padding:2px 10px;font-size:11px;margin-left:6px" onclick="openActaForm('${w.id}')">📋 Nueva acta</button></span></div>
        <div class="kv"><b>NOM-035</b><span>${nomU?`${esc(nomU.guia)} · ${fmtD(nomU.fecha)} · <b>${esc(nomU.resultado)}</b>${nomU.requiere_atencion?' ⚠️':''}`:'Sin evaluación registrada'}</span></div>`;
      })()}`;
  if(seccion==="imss")return `<div class="sect">IMSS ${puedeEditarTrabajador()?`<button class="btn" onclick="openIMSSWorker('${w.id}')">⚙ Gestionar IMSS</button>`:''}</div>
      ${kv('Movimiento IMSS',esc(w.movimiento_imss||'SIN MOVIMIENTO'))}${kv('Fecha del movimiento',fmtD(w.fecha_mov_imss))}${kv('SBC (SDI)','$'+esc(w.sdi??'—'))}${kv('Registro patronal',esc(rpDe(w))+(tieneRPpropio(w)?' <b style="color:var(--accent)">(propio)</b>':' <span style="color:var(--mut)">(de la obra)</span>'))}${tieneRPpropio(w)?kv('Prima RT','<b style="color:var(--accent)">'+primaDe(w)+'% (propia)</b>'):''}
      <div class="sect">Incidentes e incapacidades IMSS</div>
      ${kv('Expediente de salud',`<button class="btn" onclick="openFichaIncidentes('${w.id}')">Ver incidentes, certificados, calendario y ST-7</button>`)}
      ${kv('Avisos INFONAVIT',`<button class="btn" onclick="openAvisosInfonavit('${String(w.nss||'').replace(/\D/g,'')}','${String(rpDe(w)||'').toUpperCase().replace(/[^A-Z0-9]/g,'')}')">Comparar avisos de su registro patronal</button> <small>Consulta sin modificar su crédito.</small>`)}`;
  if(seccion==="expediente")return `<div id="fd-docs">${fichaDocsHTML(w,expediente)}</div>
      <div id="fd-recepcion">${fichaRecepcionHTML(w)}</div>
      ${kv('Carpeta en Drive',w.drive_link?`<a href="${esc(w.drive_link)}" target="_blank">${esc(w.drive_link)}</a>`:'')}
<div class="ficha-section-actions"><button class="btn" onclick="fichaExportar('${w.id}')">Exportar expediente (Excel)</button>${window.PLATINUM_RRHH?`<button class="btn" onclick="PLATINUM_RRHH.abrir('expediente','${w.id}')">Expediente 360</button>`:''}</div>`;
  if(seccion==="historial")return `<div class="sect">Registro</div>
      ${kv('Capturado por',esc(w.creado_por))}${kv('Última modificación',esc(w.actualizado_por)+' · '+fmtD(w.updated_at))}
<div id="ficha-historial"></div>`;
  return fichaResumenHTML(w,true);
}
/* Documentos recibidos en papel: quien captura los marca aquí mismo, sin abrir toda la edición. */
function fichaRecepcionHTML(w){
  const d=w.docs||{},edita=puedeEditarTrabajador();
  const boton=(i,estado,texto)=>`<button type="button" class="btn" style="padding:4px 10px;font-size:12px" aria-label="${texto}: ${esc(DOCS[i])}" onclick="marcarDocFicha('${esc(w.id)}',${i},'${estado}',this)">${texto}</button>`;
  return `<div class="sect">Documentación (${docsOk(w)}/${DOCS.length} cumplidos)</div>
      ${DOCS.map((k,i)=>{const v=d[k]==='ENTREGADO'||d[k]==='NO APLICA'?d[k]:'PENDIENTE';
        return `<div class="kv" data-doc="${i}" data-estado="${v}"><b>${k}</b><span style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span>${v==='ENTREGADO'?'✅ ENTREGADO':v==='NO APLICA'?'➖ NO APLICA':'⬜ PENDIENTE'}</span>${!edita?'':v==='PENDIENTE'?boton(i,'ENTREGADO','Entregado')+boton(i,'NO APLICA','No aplica'):boton(i,'PENDIENTE','Volver a pendiente')}</span></div>`;}).join('')}`;
}
async function marcarDocFicha(id,i,estado,boton,deshace=false){
  if(boton){const visto=boton.closest('[data-doc]')?.dataset.estado;return unaVez(boton,()=>guardarDocFicha(id,i,estado,deshace,visto));}
  // «Deshacer» con la ficha ya cerrada: no hay botón que apagar.
  if(!exigeEdicion())return;
  try{await guardarDocFicha(id,i,estado,deshace);}catch(e){toast(textoNoGuardado(e,'No se confirmó el guardado: '),'err');}
}
async function guardarDocFicha(id,i,estado,deshace,visto){
  const k=DOCS[i],personal=window.PLATINUM_PERSONAL,c=personal.contexto();
  const w=await personal.trabajador(id,c);if(!w)return; // la ficha completa: la lista ligera no trae sus documentos
  const previo=(w.docs||{})[k]||'PENDIENTE';
  if(visto&&visto!==previo){window.PLATINUM_FICHA?.recepcion?.(w,i);toast(`${k}: otra persona ya lo cambió a ${previo.toLowerCase()}. Revisa y vuelve a marcarlo si hace falta.`,'err');return;}
  if(previo===estado)return;
  markWrite();
  const guardar=(docs,version)=>guardarCambio('trabajadores',id,{docs:{...(docs||{}),[k]:estado},actualizado_por:USER.email},version,{filtro:q=>q.eq('obra_id',w.obra_id)});
  let r=await guardar(w.docs,w.updated_at);
  // Alguien más guardó en esa ficha: si no tocó este documento, se marca sobre la ficha actual sin pisar lo suyo.
  if(r.ajeno&&r.actual?.obra_id===w.obra_id&&!r.actual.eliminado&&((r.actual.docs||{})[k]||'PENDIENTE')===previo)r=await guardar(r.actual.docs,r.actual.updated_at);
  if(r.error){toast(r.ajeno?'No se guardó: otra persona cambió ese documento o la ficha. Ciérrala, vuelve a abrirla y revisa.':motivoNoGuardado(r.error),'err');return;}
  if(personal.vigente(c)){personal.aplicarFila(r.data[0],c);window.PLATINUM_FICHA?.recepcion?.(r.data[0],i);}
  const dice=estado==='ENTREGADO'?'entregado':estado==='NO APLICA'?'no aplica':'pendiente';
  // Un solo «Deshacer» a la vista, el del último documento: al marcar varios seguidos los avisos taparían la ficha.
  document.querySelectorAll('#toasts [data-documento]').forEach(x=>x.remove());
  toast(deshace?`${k}: otra vez ${dice}.`:`${k}: ${dice}.`,'ok',deshace?null:{texto:'Deshacer',hacer:()=>marcarDocFicha(id,i,previo,$('ficha-personal')?.dataset.activityWorker===id?document.querySelector(`#fd-recepcion [data-doc="${i}"] button`):null,true)});
  const aviso=$('toasts').lastElementChild;aviso?.setAttribute('data-documento','');setTimeout(()=>aviso?.remove(),6000); // en el teléfono tapa «Volver»
}
function openDetail(id,mesCalendario,navegacion){
  return window.PLATINUM_FICHA?.abrir(id,mesCalendario,navegacion);
}
function fichaPrestaciones(id){return conCentroCompleto(()=>{if(window.PLATINUM_FICHA?.actual(id))openPrestaciones(id,{consulta:true});});}
function fichaExportar(id){return conCentroCompleto(()=>{if(window.PLATINUM_FICHA?.actual(id))exportExpediente(id);});}
/* v20: eliminar = mover a la papelera (eliminado=true). Solo visible/permitido
   para el administrador (esAdmin()). Pide escribir el nombre EXACTO para evitar
   un clic accidental — no hay atajo ni doble-clic que la salte. */
function openEliminarTrabajador(id){return conCentroCompleto(()=>dibujarEliminarTrabajador(id));}
/* Lo que quedaría suelto si se elimina: cheques vivos, créditos y descuentos. */
function pendientesDeTrabajador(w){
  const cheques=CHEQUES.filter(c=>c.trabajador_id===w.id&&!c.eliminado&&String(c.estatus||'').toUpperCase()!=='CANCELADO');
  const creditos=DESC.filter(d=>d.trabajador_id===w.id&&d.activo&&d.recurrente),capturas=DESC.filter(d=>d.trabajador_id===w.id&&d.activo&&!d.recurrente);
  return [...cheques.map(c=>`Cheque ${c.num_cheque||'sin folio'} de $${money(c.importe)} · ${String(c.estatus||'').toLowerCase().replace(/_/g,' ')}`),
    ...creditos.map(d=>`${d.tipo}${d.numero_credito?' '+d.numero_credito:''} activo de $${money(d.monto)}`),
    ...(capturas.length?[`${capturas.length} falta(s), abono(s) o descuento(s) capturados por semana`]:[])];
}
function dibujarEliminarTrabajador(id){
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  const nombre=fullName(w),sueltos=pendientesDeTrabajador(w);
  modal(`
    <div class="m-head"><h2 style="color:var(--red)">🗑 Eliminar trabajador</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div class="franja-aviso">
        Vas a mover a <b>${esc(nombre)}</b> (${esc(w.estatus)}) a la <b>papelera</b>. No sale en ninguna
        vista, conteo, proyección ni exportación — solo tú puedes verlo y restaurarlo desde
        🗑 Papelera. Esta acción queda protegida en la base de datos: nadie más puede hacerla
        ni deshacerla, ni siquiera editando el código.
      </div>
      <div style="border:1px solid var(--${sueltos.length?'red':'line'});border-radius:8px;padding:10px 12px;margin-bottom:12px">${sueltos.length?`<b style="color:var(--red)">Tiene ${sueltos.length} pendiente(s) que quedarían sin dueño:</b><ul style="padding-left:20px;margin:4px 0">${sueltos.slice(0,12).map(x=>`<li>${esc(x)}</li>`).join('')}${sueltos.length>12?`<li>y ${sueltos.length-12} más</li>`:''}</ul>`:'<b>No tiene cheques, créditos ni descuentos pendientes.</b>'}
        <p class="fhint">La papelera es para altas capturadas por error. Si la persona sí trabajó, registra su baja: así se conservan su nómina y su finiquito.</p>${w.estatus!=='BAJA'?`<button class="btn" style="margin-top:6px" onclick="closeModal();openDetail('${id}')">Volver a su ficha para darla de baja</button>`:''}</div>
      <div><label>Motivo (obligatorio, queda en el registro)</label><input id="el-motivo" placeholder="Ej. nunca se presentó, registro duplicado, etc."></div>
      <div style="margin-top:10px"><label>Escribe el nombre completo para confirmar: <b>${esc(nombre)}</b></label>
        <input id="el-confirma" placeholder="Escribe aquí el nombre exacto" autocomplete="off"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn danger" style="background:#7a1414;border-color:#7a1414" onclick="unaVez(this,()=>eliminarTrabajador('${id}'))">🗑 Eliminar definitivamente de las vistas</button>
    </div>`,'md');
}
async function eliminarTrabajador(id){
  if(!esAdmin()){toast('Solo el administrador puede eliminar trabajadores.','err');return;}
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  const motivo=($('el-motivo').value||'').trim();
  const confirma=($('el-confirma').value||'').trim().toUpperCase();
  if(!motivo){toast('Escribe el motivo de la eliminación.','err');return;}
  if(confirma!==fullName(w).toUpperCase()){toast('El nombre no coincide exactamente. Revísalo.','err');return;}
  const sueltos=pendientesDeTrabajador(w);
  if(sueltos.length&&!confirm(`${fullName(w)} tiene ${sueltos.length} pendiente(s) (cheques, créditos o descuentos) que seguirán en el sistema sin su ficha.\n\n¿Eliminar de todos modos?`))return;
  markWrite();
  const {error}=await guardarCambio('trabajadores',id,{
    eliminado:true, eliminado_en:new Date().toISOString(), eliminado_por:USER.email,
    motivo_eliminacion:motivo.toUpperCase()
  },null,{ignorar:['eliminado_en']});
  if(error){toast(motivoNoGuardado(error,'No se eliminó: '),'err');return;}
  closeModal();toast(`${fullName(w)} se movió a la papelera.`,'ok');
  await loadObraData(OBRA.id);refreshCounts();
}
/* v20: papelera — lista TODAS las obras (vista global del administrador).
   Protegida dos veces: el botón que abre esto está oculto para las demás
   cuentas, y la política de lectura de trabajadores en la base sólo entrega
   los eliminados a la cuenta administradora. */
async function openPapelera(){
  if(!esAdmin()){toast('Solo el administrador tiene acceso a la papelera.','err');return;}
  const obra=OBRA?.id,uid=USER?.id,turno=typeof NAV_MENU_ACCION==='undefined'?null:NAV_MENU_ACCION;
  const {data,error}=await sb.from('trabajadores').select('*').eq('eliminado',true).order('eliminado_en',{ascending:false});
  if(obra!==OBRA?.id||uid!==USER?.id||!esAdmin()||typeof NAV_MENU_ACCION!=='undefined'&&turno!==NAV_MENU_ACCION)return;
  if(error){toast('Error al leer la papelera: '+error.message,'err');return;}
  const rows=data||[];
  modal(`
    <div class="m-head"><h2>🗑 Papelera de trabajadores</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:14px">Solo tú puedes ver esta lista — no aparecen en conteos, proyecciones ni exportaciones de nadie. Restaurar los regresa con el estatus y el número que tenían; ese número sigue ocupado en su centro hasta que lo liberes. Un alta PENDIENTE con todo completo y fecha cumplida pasa a ACTIVO.</p>
      ${rows.length?'<input placeholder="Buscar por nombre, número, CURP o centro…" aria-label="Buscar en la papelera" style="margin-bottom:10px" oninput="papeleraFiltra(this.value)">':''}
      ${rows.length?rows.map(w=>{const o=OBRAS.find(x=>x.id===w.obra_id);return `
        <div class="hist-item" data-papelera="${esc([fullName(w),w.no_trab,w.curp,o?.nombre].join(' ').toUpperCase())}">
          <div class="hist-top"><span class="who">${w.no_trab!=null?'#'+esc(w.no_trab):'Sin número ·'} ${esc(fullName(w))}</span><span class="badge ${w.estatus}">${w.estatus}</span>
            <span style="margin-left:auto;display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end">${w.no_trab!=null?`<button class="btn" onclick="unaVez(this,()=>liberarNumeroPapelera('${w.id}',${Number(w.no_trab)},this))">Liberar número</button>`:''}
            <button class="btn" onclick="unaVez(this,()=>restaurarTrabajador('${w.id}'))">♻ Restaurar</button></span></div>
          <div style="font-size:12px;color:var(--mut)">${esc(o?o.nombre:'—')} · CURP ${esc(w.curp?w.curp.slice(0,10)+'…':'sin capturar')} · eliminado ${fmtD(w.eliminado_en)} por ${esc(w.eliminado_por||'—')} · motivo: ${esc(w.motivo_eliminacion||'sin motivo')}</div>
        </div>`;}).join(''):'<div class="empty">🗑 Papelera vacía. Nada eliminado.</div>'}
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
}
function papeleraFiltra(q){
  const t=String(q||'').toUpperCase().trim();
  document.querySelectorAll('[data-papelera]').forEach(e=>{e.style.display=!t||e.dataset.papelera.includes(t)?'':'none';});
}
/* Quita sólo el número de una ficha que sigue en la papelera, para poder usarlo en el centro. */
async function liberarNumeroPapelera(id,num,boton){
  if(!esAdmin()){toast('Solo el administrador puede liberar números de la papelera.','err');return;}
  if(!confirm(`¿Liberar el número ${num}? La ficha sigue en la papelera, sin número. Si después la restauras, habrá que asignarle uno.`))return;
  markWrite();
  const {error,dudoso,ajeno}=await guardarCambio('trabajadores',id,{no_trab:null},null,{filtro:q=>q.eq('eliminado',true).eq('no_trab',num)});
  if(error&&!dudoso&&(ajeno||/^No se guardó: el registro cambió/.test(error.message)))toast('La ficha cambió desde que abriste la papelera. No se liberó nada; revísala de nuevo.','err');
  else if(error)toast(motivoNoGuardado(error,'No se pudo liberar el número: '),'err');
  else toast(`El número ${num} quedó libre.`,'ok');
  if(boton&&!boton.isConnected)return;
  openPapelera();
}
async function restaurarTrabajador(id){
  if(!esAdmin()){toast('Solo el administrador puede restaurar.','err');return;}
  const {data:w,error:eLee}=await sb.from('trabajadores').select('*').eq('id',id).maybeSingle();
  if(eLee||!w){toast('No se pudo leer la ficha para comprobar si la persona ya tiene otra. No se restauró; inténtalo de nuevo.','err');return;}
  const otras=await personaFichas(w,id);
  if(otras.fallo){toast('No se pudo comprobar si la persona ya tiene otra ficha. No se restauró; inténtalo de nuevo.','err');return;}
  otras.fichas=otras.fichas.filter(f=>!f.papelera);
  if(!confirm(otras.fichas.length||otras.otros?`Esta persona ya tiene otra ficha vigente:\n\n${personaTexto(otras)}\n\nSi la restauras quedará con dos fichas, y eso detiene su aguinaldo y parte su antigüedad. ¿Restaurar de todos modos?`
    :'¿Restaurar a este trabajador? Vuelve a aparecer en todas las vistas con su estatus original.'))return;
  markWrite();
  const {data,error}=await guardarCambio('trabajadores',id,{eliminado:false},null);
  if(error){toast(motivoNoGuardado(error,'No se restauró: '),'err');return;}
  toast(data?.[0]&&data[0].no_trab==null?'Trabajador restaurado sin número: asígnalo en su ficha.':'Trabajador restaurado.','ok');
  closeModal();
  await loadObraData(OBRA.id);refreshCounts();
  openPapelera();
}

