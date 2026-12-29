/* ---------- Control de pagos: cheque + transferencia unificados ----------
   2026-12-07: identidad sólo por trabajador_id (nunca por nombre visible), por semana y concepto (nómina o finiquito).
   «Posible doble» sólo con cheque EXPEDIDO o ENTREGADO y transferencia EXITOSA del mismo concepto; un cheque PENDIENTE
   con transferencia se sustituye al conciliar el comprobante. Revisar abre la ruta financiera (importación bancaria). */
function cpConceptoPago(p){const c=String(p?.banco_contexto?.concepto||'').toUpperCase();return c==='FINIQUITO'?'FINIQUITO':['NOMINA','PREVISION_SOCIAL','AGUINALDO'].includes(c)?'NOMINA':'';}
function cpBuild(){
  const map=new Map(),sinVinculo=[];
  const fila=(tid,ns,concepto)=>{const k=tid+'|'+ns+'|'+concepto;let o=map.get(k);if(!o){o={tid,nombre:'',sem:ns,concepto,chq:[],pag:[],pagDudoso:[]};map.set(k,o);}return o;};
  const conceptoCheque=c=>c.tipo_pago==='FINIQUITO'?'FINIQUITO':'NOMINA';
  (CHEQUES||[]).filter(c=>!c.eliminado).forEach(c=>{const ns=normSem(c.semana);
    if(!c.trabajador_id){sinVinculo.push({tid:null,nombre:c.nombre,sem:ns,concepto:conceptoCheque(c),chq:[c],pag:[],pagDudoso:[],sinVinculo:true});return;}
    fila(c.trabajador_id,ns,conceptoCheque(c)).chq.push(c);});
  (FINTRANS||[]).forEach(f=>{if(f.trabajador_id)fila(f.trabajador_id,String(f.semana),'FINIQUITO').finTrans=f;});
  (PAGOS||[]).forEach(p=>{const ns=normSem(p.semana);
    if(!p.trabajador_id){sinVinculo.push({tid:null,nombre:p.titular,sem:ns,concepto:cpConceptoPago(p)||'NOMINA',chq:[],pag:[p],pagDudoso:[],sinVinculo:true});return;}
    const c=cpConceptoPago(p);fila(p.trabajador_id,ns,c||'NOMINA').pag.push(p);
    // Concepto desconocido: se muestra con la nómina y se coteja con un finiquito de la misma semana sólo por importe exacto.
    if(!c){const f=map.get(p.trabajador_id+'|'+ns+'|FINIQUITO');if(f)f.pagDudoso.push(p);}});
  const rows=[...map.values(),...sinVinculo];
  const est=x=>String(x.estatus||x.estado||'').toUpperCase();
  rows.forEach(o=>{
    const w=o.tid?WORKERS.find(x=>x.id===o.tid):null;o.nombre=w?fullName(w):(o.chq[0]?.nombre||o.pag[0]?.titular||o.nombre||'');o.no=w?w.no_trab:(o.chq[0]?.no_trab??null);
    const chqAct=o.chq.filter(c=>est(c)!=='CANCELADO'&&c.importe!=null&&c.importe!=='');
    const chqPagado=chqAct.filter(c=>['EXPEDIDO','ENTREGADO'].includes(est(c)));
    const pagOk=window.PLATINUM_FLOWS.pagosUnicos(o.pag.filter(p=>est(p)==='EXITOSO'));
    const dudosos=o.pagDudoso.filter(p=>est(p)==='EXITOSO'&&chqPagado.some(c=>Number(c.importe)===Number(p.importe)));
    o.dup=!!o.tid&&chqPagado.length>0&&(pagOk.length>0||dudosos.length>0);
    o.pendienteConTransf=!o.dup&&!!o.tid&&pagOk.length>0&&chqAct.some(c=>est(c)==='PENDIENTE');
    o.rech=o.pag.some(p=>est(p)==='RECHAZADO')&&!pagOk.length;
    o.chqAct=chqAct;o.chqPagado=chqPagado;o.pagOk=pagOk;
  });
  rows.sort((a,b)=>(b.dup-a.dup)||(b.pendienteConTransf-a.pendienteConTransf)||((parseInt(b.sem)||0)-(parseInt(a.sem)||0))||((a.no||9e9)-(b.no||9e9)));
  window._CP=rows;
  cpRender();
}
// Revisión de un cheque frente a una transferencia: siempre por la conciliación bancaria (aplicación, resolución y
// sustitución auditada), nunca por eliminación directa.
function cpRevisarCheque(id){
  const c=(CHEQUES||[]).find(x=>x.id===id);if(!c){toast('Cheque no encontrado.','err');return;}
  if(!window.PLATINUM_IMPORTACION_BANCARIA){toast('Recarga la plataforma para conciliar la transferencia.','err');return;}
  const n=Number(normSem(c.semana))||0,inicio=n&&typeof semRange==='function'?semRange(n)?.[0]:null;
  return window.PLATINUM_IMPORTACION_BANCARIA.abrir({obra_id:c.obra_id,semana:n,anio:Number(String(inicio||(c.created_at?fechaMexico(c.created_at):today())).slice(0,4)),
    concepto:c.tipo_pago==='FINIQUITO'?'FINIQUITO':'NOMINA',trabajador_id:c.trabajador_id});
}
function cpRender(){
  const rows=window._CP||[];
  const fs=normSem($('cp-sem')?$('cp-sem').value:'');
  const soloDup=$('cp-dup')&&$('cp-dup').checked;
  const filt=rows.filter(o=>(!fs||o.sem===fs)&&(!soloDup||o.dup||o.pendienteConTransf));
  const nDup=rows.filter(o=>o.dup).length,nPend=rows.filter(o=>o.pendienteConTransf).length,nRech=rows.filter(o=>o.rech).length;
  const money2=v=>v==null||v===''?'—':'$'+money(v);
  const estado=o=>o.dup?`<b style="color:var(--red)">⚠ POSIBLE DOBLE</b> <button class="btn danger" style="padding:1px 7px;font-size:10px" onclick="cpRevisarCheque('${esc(o.chqPagado[0].id)}')">Revisar en conciliación bancaria</button>`
    :o.pendienteConTransf?`<b style="color:var(--amber)">Transferencia registrada · cheque pendiente</b><br><span style="font-size:10px">Se sustituye al conciliar el comprobante.</span> <button class="btn" style="padding:1px 7px;font-size:10px" onclick="cpRevisarCheque('${esc(o.chqAct.find(c=>String(c.estatus||'').toUpperCase()==='PENDIENTE').id)}')">Conciliar</button>`
    :o.sinVinculo?'<b style="color:var(--amber)">Falta vincular trabajador</b>'
    :o.finTrans?(o.finTrans.estado==='CONCILIADO_BANCO'?'<b style="color:var(--green)">Finiquito conciliado</b>':`<b style="color:var(--amber)">Finiquito reportado · falta BBVA</b>${esAdmin()?` <button class="btn" style="padding:1px 7px;font-size:10px" onclick="openFiniquitoTransferenciaAdmin('${esc(o.tid)}')">Vincular pago</button>`:''}`)
    :(o.rech?'<b style="color:var(--red)">✗ rechazado</b>':'<span style="color:var(--green)">✔</span>');
  const body=filt.map(o=>`<div class="imp-row" style="grid-template-columns:1.6fr .7fr 1.3fr 1.3fr 1.2fr${o.dup?';background:var(--amber-bg)':''}">
    <span><b>${esc(o.nombre||'—')}</b>${o.no!=null?`<br><span style="color:var(--mut);font-size:11px">#${esc(o.no)}</span>`:''}</span>
    <span style="font-size:12px">${esc(typeof periodoBreve==='function'?periodoBreve(o.sem):'S'+o.sem)}<br><span style="color:var(--mut);font-size:10.5px">${o.concepto==='FINIQUITO'?'Finiquito':'Nómina'}</span></span>
    <span style="font-size:11.5px">${o.chq.length?o.chq.map(c=>`${c.tipo_pago==='FINIQUITO'?'🏁':'🧾'} ${money2(c.importe)} <span style="color:var(--mut)">${esc(c.estatus||'')}</span>`).join('<br>'):'<span style="color:var(--mut)">—</span>'}</span>
    <span style="font-size:11.5px">${o.pag.length?o.pag.map(p=>`💸 ${money2(p.importe)} <span style="color:${String(p.estado).toUpperCase()==='RECHAZADO'?'var(--red)':'var(--mut)'}">${esc(p.estado||'')}</span>`).join('<br>'):'<span style="color:var(--mut)">—</span>'}</span>
    <span style="font-size:11px">${estado(o)}</span>
  </div>`).join('');
  $('cp-out').innerHTML=`
    <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;align-items:center">
      ${nDup?`<span class="imp-tag imp-CONFLICTO" style="background:var(--red);color:#fff">⚠ ${nDup} posible(s) pago(s) doble(s)</span>`:'<span class="imp-tag imp-COINCIDE">Sin pagos dobles</span>'}
      ${nPend?`<span class="imp-tag imp-CONFLICTO">${nPend} cheque(s) pendiente(s) con transferencia</span>`:''}
      ${nRech?`<span class="imp-tag imp-CONFLICTO">${nRech} rechazado(s)</span>`:''}
      ${puedeEditarTrabajador()?'<button class="btn dark" onclick="openFiniquitoTransferenciaAdmin()">🏁 Importar comprobante de finiquito</button>':''}
      <span style="margin-left:auto;font-size:12px">Semana <input id="cp-sem" style="width:70px;padding:4px 6px" placeholder="todas" value="${$('cp-sem')?esc($('cp-sem').value):''}" oninput="cpRender()"> · <label style="font-size:12px"><input type="checkbox" id="cp-dup" style="width:auto" ${soloDup?'checked':''} onchange="cpRender()"> solo dobles o por sustituir</label></span>
    </div>
    <div class="imp-row head" style="grid-template-columns:1.6fr .7fr 1.3fr 1.3fr 1.2fr"><span>Trabajador</span><span>Sem / concepto</span><span>Cheque</span><span>Transferencia</span><span>Estado</span></div>
    ${body||'<div class="empty">Sin registros para ese filtro.</div>'}`;
}
function openControlPagos(){return window.PLATINUM_CONCILIADOR_SEMANAL?.abrir();}

async function openFiniquitoTransferenciaAdmin(trabajadorId='',semana=null){return openImportPago({obra_id:OBRA?.id,concepto:'FINIQUITO',trabajador_id:trabajadorId,...(semana?{semana:Number(semana)}:{})});}
function exportControlPagos(){
  const rows=window._CP||[]; if(!rows.length){toast('No hay datos para exportar.','err');return;}
  const aoa=[],styles=[];
  aoa.push([`CONTROL DE PAGOS — ${OBRA.nombre} — ${new Date().toLocaleDateString('es-MX')}`]);styles.push(ST.title);
  aoa.push(['NO.','TRABAJADOR','SEMANA','CHEQUE(S)','TRANSFERENCIA(S)','ALERTA']);styles.push(ST.head);
  const rs=[ST.cellC,ST.cell,ST.cellC,ST.cell,ST.cell,ST.cell];
  rows.forEach(o=>{
    const chq=o.chq.map(c=>`${c.tipo_pago==='FINIQUITO'?'FINIQUITO':'CHEQUE'} ${c.importe!=null?'$'+money(c.importe):''} (${c.estatus||''})`).join(' | ');
    const pag=o.pag.map(p=>`TRANSF ${p.importe!=null?'$'+money(p.importe):''} (${p.estado||''})`).join(' | ');
    aoa.push([o.no??'',o.nombre||'',typeof periodoBreve==='function'?periodoBreve(o.sem):'S'+o.sem,chq,pag,o.dup?'POSIBLE PAGO DOBLE':(o.rech?'RECHAZADO':'')]);styles.push(rs);
  });
  const ws=buildSheet(aoa,styles,[7,30,9,34,34,20],[{s:{r:0,c:0},e:{r:0,c:5}}],[{hpt:24},{hpt:26}]);
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:1,c:0},e:{r:1+rows.length,c:5}})};
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'CONTROL PAGOS');
  dl(wb,`CONTROL_PAGOS_${OBRA.nombre.slice(0,16).replace(/\s+/g,'_')}_${today()}.xlsx`);
  toast('Excel de control de pagos generado.','ok');
}

/* ============================================================
   CONTROL DE FOLIOS DE CHEQUE (tabla folios_cheque)
   La numeración es única POR CENTRO: cada centro tiene sus chequeras. Se comparan los consecutivos ya usados (cheques
   vigentes, cancelados, en papelera, repuestos y de aguinaldo) y se listan los saltos por rango para anotar su motivo.
   Si la lectura falla se dice «No se pudo verificar»: nunca se da por bueno un control que no se leyó.
   ============================================================ */
const _cfNum=c=>{const d=String(c==null?'':c).replace(/\D/g,'');return d===''?null:parseInt(d,10);};
const CF_MOTIVOS=['Folio dañado o mal impreso','Lo tomó dirección','Se usó en otro pago','La chequera empieza después','Extraviado, avisado al banco'];
const CF_LEJANO=1000; // un salto así casi siempre es un consecutivo mal capturado
function cfAnalizar(folios,justificados){
  const presentes=new Map(),just=new Map();let ancho=0;
  (folios||[]).forEach(f=>{const n=_cfNum(f.consecutivo);if(n==null)return;presentes.has(n)?presentes.get(n).push(f):presentes.set(n,[f]);ancho=Math.max(ancho,String(f.consecutivo).replace(/\D/g,'').length);});
  (justificados||[]).forEach(j=>{const n=_cfNum(j.numero);if(n!=null&&(!just.has(n)||j.obra_id))just.set(n,j);});
  const nums=[...presentes.keys()].sort((a,b)=>a-b),jn=[...just.keys()].sort((a,b)=>a-b),rangos=[];
  const agregar=(desde,hasta,j=null)=>{if(hasta<desde)return;const u=rangos[rangos.length-1];
    if(j&&u?.j&&u.hasta===desde-1&&u.j.motivo===j.motivo&&u.j.capturado_por===j.capturado_por){u.hasta=hasta;u.n+=hasta-desde+1;u.ids.push(j.id);return;}
    rangos.push({desde,hasta,n:hasta-desde+1,j,ids:j?[j.id]:[],lejano:!j&&hasta-desde+1>CF_LEJANO});};
  for(let k=0;k<nums.length-1;k++){let x=nums[k]+1;const b=nums[k+1];if(x>=b)continue;
    for(const n of jn){if(n<x)continue;if(n>=b)break;agregar(x,n-1);agregar(n,n,just.get(n));x=n+1;}
    agregar(x,b-1);}
  const total=l=>l.reduce((a,r)=>a+r.n,0),sin=rangos.filter(r=>!r.j),con=rangos.filter(r=>r.j);
  return {folios:folios||[],justificados:justificados||[],presentes,ancho,rangos,sin:total(sin),con:total(con),total:presentes.size,min:nums[0],max:nums[nums.length-1],
    repetidos:[...presentes].filter(([,v])=>v.length>1).map(([n,v])=>({n,v}))};
}
async function cfCargar(obra=OBRA?.id){
  const {data,error}=await sb.rpc('cheques_folios_centro',{p_obra:obra});
  if(error||!Array.isArray(data?.folios))throw Error(error?.message||'la respuesta llegó incompleta');
  return {...cfAnalizar(data.folios,data.justificados),obra};
}
async function openControlFolios(obra=OBRA?.id){
  if(!obra){toast('Selecciona un centro de trabajo.','err');return;}
  const centros=typeof obrasEmpresa==='function'?obrasEmpresa():[OBRA];
  modal(`<div class="m-head"><h2>📋 Control de folios de cheque</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><label style="display:block;max-width:420px;margin-bottom:10px">Centro<select id="cf-obra" onchange="openControlFolios(this.value)">${centros.map(o=>`<option value="${esc(o.id)}" ${o.id===obra?'selected':''}>${esc(o.nombre)}</option>`).join('')}</select></label><div id="cf-out">${skeletonRows(6,'1fr 2fr .7fr','Revisando los consecutivos del centro...')}</div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button><button class="btn dark" id="cf-xls" onclick="exportFolios()" style="display:none">⬇ Exportar Excel</button></div>`,'lg');
  const out=$('cf-out');window._CF=null;
  try{const r=await cfCargar(obra);if($('cf-out')!==out)return;window._CF=r;cfRender();cfMarcarContador(obra,r);}
  catch(e){if($('cf-out')===out)out.innerHTML=`<div class="empty" role="alert"><b style="color:var(--red)">No se pudo verificar</b><br>${esc(typeof textoError==='function'?textoError(e):e.message||e)}<br>Los saltos de folio de este centro siguen sin revisarse.<br><button class="btn dark" style="margin-top:10px" onclick="openControlFolios('${esc(obra)}')">Reintentar</button></div>`;}
}
function _cfPad(n,r=window._CF){return n==null||Number.isNaN(n)?'—':String(n).padStart(r?.ancho||1,'0');}
const cfRango=(x,r=window._CF)=>x.n===1?_cfPad(x.desde,r):`${_cfPad(x.desde,r)} – ${_cfPad(x.hasta,r)}`;
function cfRender(){
  const r=window._CF,out=$('cf-out');if(!r||!out)return;
  // Lo escrito en otros renglones se conserva al guardar uno.
  const escrito=new Map([...out.querySelectorAll('[data-cf]')].map(x=>[x.id,x.value]));
  const escribe=puedeEditarTrabajador(),quita=puedeBorrarRegistros(),col='style="grid-template-columns:1.1fr 2fr .6fr"';
  const fila=x=>x.j?`<div class="imp-row" ${col}>
      <span><b>${cfRango(x)}</b>${x.n>1?`<br><small style="color:var(--mut)">${x.n} folios</small>`:''}</span>
      <span style="font-size:12px">${esc(x.j.motivo||'—')}<br><span style="color:var(--mut);font-size:10.5px">${esc(x.j.capturado_por||'')} · ${fmtD(x.j.created_at)}${x.j.obra_id?'':' · anterior, sin centro'}</span></span>
      <span>${quita?`<button class="btn danger" style="padding:2px 8px;font-size:11px" onclick="quitarFolioJust(${x.desde},this)">Quitar</button>`:''}</span></div>`
    :`<div class="imp-row" style="grid-template-columns:1.1fr 2fr .6fr;background:var(--amber-bg)">
      <span><b>${cfRango(x)}</b><br><small style="color:var(--mut)">${x.n===1?'1 folio':x.n+' folios'}${x.lejano?` · revisa si el ${_cfPad(x.desde-1)} o el ${_cfPad(x.hasta+1)} se capturó mal`:''}</small></span>
      <span>${!escribe?'Sin motivo capturado':`${x.n>1?`<span style="display:flex;gap:6px;align-items:center;font-size:11.5px;margin-bottom:4px">del <input id="cf-de-${x.desde}" data-cf inputmode="numeric" value="${_cfPad(x.desde)}" aria-label="Primer folio" style="width:90px;padding:4px 6px"> al <input id="cf-a-${x.desde}" data-cf inputmode="numeric" value="${_cfPad(x.hasta)}" aria-label="Último folio" style="width:90px;padding:4px 6px"></span>`:''}<input id="cf-mot-${x.desde}" data-cf list="cf-motivos" maxlength="200" placeholder="Motivo (elige o escribe)" aria-label="Motivo del salto ${cfRango(x)}" style="width:100%;padding:5px 7px">`}</span>
      <span>${escribe?`<button class="btn dark" style="padding:2px 8px;font-size:11px" onclick="justificarFolio(${x.desde},this)">Guardar</button>`:''}</span></div>`;
  const sin=r.rangos.filter(x=>!x.j),con=r.rangos.filter(x=>x.j),motivos=[...new Set([...CF_MOTIVOS,...con.map(x=>String(x.j.motivo||''))])].filter(Boolean);
  out.innerHTML=`<datalist id="cf-motivos">${motivos.map(m=>`<option value="${esc(m)}"></option>`).join('')}</datalist>
    <p style="color:var(--mut);font-size:12.5px;margin-bottom:8px">${r.total?`Del consecutivo <b>${_cfPad(r.min)}</b> al <b>${_cfPad(r.max)}</b> hay <b>${r.total}</b> folios usados en este centro, contando cancelados, papelera y aguinaldo. Un salto es un folio físico que no se registró: anota por qué y deja de contar como pendiente.`:'Este centro todavía no tiene cheques con consecutivo.'}</p>
    <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
      ${r.sin?`<span class="imp-tag imp-CONFLICTO" style="background:var(--red);color:#fff">⚠ ${r.sin} folio(s) sin justificar</span>`:r.total?'<span class="imp-tag imp-COINCIDE">✔ Sin saltos pendientes</span>':''}
      ${r.con?`<span class="imp-tag imp-COINCIDE">${r.con} justificado(s)</span>`:''}
      ${r.repetidos.length?`<span class="imp-tag imp-CONFLICTO">${r.repetidos.length} repetido(s)</span>`:''}
    </div>
    ${r.repetidos.length?`<div class="sect">Consecutivos repetidos</div>${r.repetidos.slice(0,100).map(x=>`<div class="kv"><b>${_cfPad(x.n)}</b><span>${x.v.map(f=>`${esc(f.nombre||'—')} · ${esc(f.semana||f.origen||'')} · ${esc(f.estatus||'')}`).join('<br>')}</span></div>`).join('')}`:''}
    ${r.rangos.length?`<div class="imp-row head" ${col}><span>Folio saltado</span><span>Motivo</span><span></span></div>`:''}
    ${sin.map(fila).join('')}${con.map(fila).join('')}`;
  for(const [id,v] of escrito)if($(id))$(id).value=v;
  if($('cf-xls'))$('cf-xls').style.display=r.rangos.length||r.repetidos.length?'':'none';
}
/* Un solo motivo para todo el rango o para la parte que se indique. */
async function justificarFolio(desde,boton){
  const r=window._CF,x=r?.rangos.find(z=>!z.j&&z.desde===desde);if(!x||boton?.disabled)return;
  const motivo=String($('cf-mot-'+desde)?.value||'').trim(),de=x.n>1?_cfNum($('cf-de-'+desde).value):desde,a=x.n>1?_cfNum($('cf-a-'+desde).value):desde;
  if(motivo.length<3){toast('Escribe el motivo del salto.','err');return;}
  if(de==null||a==null||de<x.desde||a>x.hasta||de>a){toast(`Indica un rango entre ${_cfPad(x.desde)} y ${_cfPad(x.hasta)}.`,'err');return;}
  if(a-de+1>CF_LEJANO){toast(`Son ${a-de+1} folios. Revisa primero si algún consecutivo se capturó mal, o justifica en partes de ${CF_LEJANO}.`,'err');return;}
  markWrite();
  const filas=Array.from({length:a-de+1},(_,i)=>({numero:String(de+i),motivo:motivo.toUpperCase(),capturado_por:USER.email,obra_id:r.obra}));
  await unaVez(boton,async()=>{
    let {data,error}=await sb.from('folios_cheque').insert(filas).select('*'),nuevo=null;const repetido=/duplicate|unique/i.test(error?.message||'');
    if(error&&(repetido||sinRespuesta(error))){
      // Se perdió la respuesta, o choca con algo ya guardado: se relee antes de decir que no se guardó o que fue otra persona.
      try{nuevo=await cfCargar(r.obra);}catch(e){}
      const mios=new Map((nuevo?.justificados||[]).filter(j=>j.obra_id===r.obra&&j.capturado_por===USER.email&&j.motivo===filas[0].motivo).map(j=>[String(j.numero),j]));
      if(filas.every(f=>mios.has(f.numero))){data=filas.map(f=>mios.get(f.numero));error=null;}
    }
    if(error||data?.length!==filas.length){toast(repetido?'Otra persona ya justificó parte de ese rango. Vuelve a abrir el control de folios.':sinRespuesta(error)?nuevo?'No se guardó porque se cortó la conexión. Vuelve a guardar.':avisoDudoso('el motivo'):'No se guardó el motivo: '+(error?.message||'sin confirmación de la base'),'err');return;}
    if(window._CF===r&&$('cf-mot-'+desde))$('cf-mot-'+desde).value='';
    toast(filas.length===1?`Folio ${_cfPad(de,r)} justificado.`:`${filas.length} folios justificados (${_cfPad(de,r)} – ${_cfPad(a,r)}).`,'ok');
    if(window._CF!==r)return;window._CF=nuevo||{...cfAnalizar(r.folios,[...r.justificados,...data]),obra:r.obra};cfRender();cfMarcarContador(r.obra,window._CF);
  });
}
async function quitarFolioJust(desde,boton){
  const r=window._CF,x=r?.rangos.find(z=>z.j&&z.desde===desde);if(!x)return;
  if(!confirm(`¿Quitar la justificación de ${cfRango(x)}? Volverá a aparecer como salto pendiente.`))return;
  markWrite();
  await unaVez(boton,async()=>{
    let {data,error}=await sb.from('folios_cheque').delete().in('id',x.ids).select('id'),nuevo=null;
    if(sinRespuesta(error)){
      try{nuevo=await cfCargar(r.obra);}catch(e){toast(avisoDudoso('el cambio'),'err');return;}
      const quedan=new Set(nuevo.justificados.map(j=>j.id));if(!x.ids.some(id=>quedan.has(id))){data=x.ids.map(id=>({id}));error=null;}
    }
    if(error||!data?.length){toast('No se quitó la justificación: '+(error?.message||'tu usuario no tiene permiso para eliminar'),'err');return;}
    const ids=new Set(data.map(z=>z.id));toast(`Justificación retirada de ${ids.size} folio(s).`,'ok');
    if(window._CF!==r)return;window._CF={...cfAnalizar(r.folios,r.justificados.filter(j=>!ids.has(j.id))),obra:r.obra};cfRender();cfMarcarContador(r.obra,window._CF);
  });
}
function exportFolios(){
  const r=window._CF; if(!r)return;
  const rows=[],styles=[],centro=(OBRAS.find(o=>o.id===r.obra)||{}).nombre||'';
  rows.push([`CONTROL DE FOLIOS DE CHEQUE — ${centro} — ${new Date().toLocaleDateString('es-MX')}`]);styles.push(ST.title);
  rows.push(['DEL FOLIO','AL FOLIO','CANTIDAD','ESTADO','MOTIVO','CAPTURADO POR']);styles.push(ST.head);
  const rs=[ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cell,ST.cell];
  r.rangos.forEach(x=>{rows.push([_cfPad(x.desde),_cfPad(x.hasta),x.n,x.j?'JUSTIFICADO':'SIN JUSTIFICAR',x.j?x.j.motivo:'',x.j?x.j.capturado_por:'']);styles.push(rs);});
  r.repetidos.forEach(x=>{rows.push([_cfPad(x.n),_cfPad(x.n),x.v.length,'REPETIDO',x.v.map(f=>`${f.nombre||''} ${f.semana||f.origen||''} ${f.estatus||''}`).join(' | '),'']);styles.push(rs);});
  const ws=buildSheet(rows,styles,[14,14,11,18,44,26],[{s:{r:0,c:0},e:{r:0,c:5}}],[{hpt:24},{hpt:26}]);
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:1,c:0},e:{r:rows.length-1,c:5}})};
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'FOLIOS');
  dl(wb,`CONTROL_FOLIOS_${centro.slice(0,20).replace(/\s+/g,'_')}_${today()}.xlsx`);
  toast('Excel de folios generado.','ok');
}
/* Contador fijo en Gestión de Cheques (elemento #gq-folios): saltos sin justificar del centro abierto. */
function cfMarcarContador(obra,r,error=null){
  const b=$('gq-folios');if(!b||obra!==OBRA?.id)return;
  b.hidden=false;b.style.color=error||r?.sin||r?.repetidos?.length?'var(--red)':'var(--green)';
  b.textContent=error?'Folios sin verificar':r.sin?`⚠ ${r.sin} folio${r.sin===1?'':'s'} sin justificar`:r.repetidos.length?`⚠ ${r.repetidos.length} folio(s) repetido(s)`:r.total?'✔ Folios sin saltos':'Control de folios';
  b.title=error?'No se pudo leer el control de folios: '+(typeof textoError==='function'?textoError(error):error.message||error)+'. Ábrelo para reintentar.':'Abrir el control de folios del centro';
}
async function cfContador(){
  const obra=OBRA?.id;if(!obra||!$('gq-folios'))return;
  try{cfMarcarContador(obra,await cfCargar(obra));}catch(e){cfMarcarContador(obra,null,e);}
}
/* Siguiente folio libre del centro: el más alto usado más uno, con los mismos ceros a la izquierda. Es una propuesta; el
   servidor sigue rechazando un folio ocupado. Un folio aislado y muy lejano se ignora (suele ser una captura equivocada). */
function cfSiguiente(r){
  const sig=campo=>{const v=(r?.folios||[]).map(f=>String(f[campo]??'').trim()).filter(x=>/^\d{1,15}$/.test(x)).map(x=>({n:Number(x),a:x.length})).sort((a,b)=>b.n-a.n);
    let i=0;while(i<5&&i+1<v.length&&v[i].n-v[i+1].n>CF_LEJANO)i++;return v[i]?String(v[i].n+1).padStart(v[i].a,'0'):'';};
  return {numero:sig('num_cheque'),consecutivo:sig('consecutivo')};
}
async function cfSugerirEn(obra,idNumero,idConsecutivo,idTexto){
  const t=$(idTexto);if(!t)return;
  try{
    const s=cfSiguiente(await cfCargar(obra));if($(idTexto)!==t||!s.numero||!s.consecutivo)return;
    t.innerHTML=`Siguiente libre en el centro: cheque <b>${esc(s.numero)}</b> · consecutivo <b>${esc(s.consecutivo)}</b> `;
    const b=document.createElement('button');b.type='button';b.className='btn';b.style.cssText='padding:2px 10px;font-size:11.5px';b.textContent='Usar';
    b.onclick=()=>{for(const [id,v] of [[idNumero,s.numero],[idConsecutivo,s.consecutivo]]){const e=$(id);if(e&&!e.disabled){e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));}}};t.append(b);
  }catch(e){if($(idTexto)===t)t.textContent='';}
}
/* CONCILIACIÓN TOTAL por una semana cerrada. El esperado sale del snapshot
   inmutable del cierre/NOI; no se recalcula hoy con datos que pudieron cambiar. */
function concSemanaDefault(){
  // El cierre más reciente por la fecha de su periodo: las quincenas de JIRE vuelven a empezar en 1 cada año y su clave más alta no es la última.
  const desde=c=>{try{return String(window.PLATINUM_PERIODOS?.resolver?.(OBRA?.id,{semana:Number(c.semana)})?.desde||'');}catch(e){return '';}};
  const cs=(CIERRES||[]).filter(c=>c.estado!=='CANCELADO'&&Number(c.semana)>0).map(c=>({n:Number(c.semana),d:desde(c)})),todas=cs.every(c=>c.d);
  cs.sort((a,b)=>(todas?a.d.localeCompare(b.d):0)||a.n-b.n);
  return String(cs.length?cs[cs.length-1].n:typeof semanaVigenteCentro==='function'?semanaVigenteCentro():parseInt(normSem(semObra()))||isoWeekDe(OBRA,new Date()));
}
async function concFuentesSemana(ns){
  const n=parseInt(normSem(ns))||0;if(!n)throw new Error('Semana inválida');
  /* 2026-12-05: cheques, pagos, cierres y conciliación NOI vienen de la lectura completa del centro, que la réplica en
     vivo mantiene al día; ya no se releen completos en cada revisión (≈4.8 MB en un centro grande) ni se sustituyen
     las listas globales. Aquí se confirma el desglose del cierre de la semana y sus comprobantes. Sin la lectura
     completa del centro no se revisa nada; una respuesta de otro centro o usuario se descarta. */
  const obra=OBRA?.id,uid=USER?.id;
  const vigente=()=>!!obra&&OBRA?.id===obra&&USER?.id===uid&&OBRA_DATOS_ID===obra&&OBRA_CARGA_COMPLETA;
  if(!vigente())throw new Error('Las fuentes del centro no están verificadas. Abre de nuevo la herramienta.');
  const [,docRpc]=await Promise.all([
    window.PLATINUM_CIERRES?window.PLATINUM_CIERRES.asegurarSemana(n):Promise.resolve(true),
    sb.rpc('conciliacion_documental_semana',{p_obra:obra,p_semana:n})
  ]);
  if(!vigente())throw new Error('Cambió el centro o la sesión durante la consulta. Vuelve a abrir la revisión.');
  if(!docRpc.error)return docRpc.data||[];
  /* Compatibilidad durante el despliegue: si aún falta la migración 80,
     consulta los documentos paginados y filtrados por la obra. */
  const {data:docs,error:ed}=await fetchAllRows(()=>sb.from('documentos')
    .select('trabajador_id,categoria,semana,nombre_archivo,created_at')
    .eq('obra_id',obra).eq('anulado',false).in('categoria',RECIBO_CATS));
  if(ed)throw new Error(ed.message);
  if(!vigente())throw new Error('Cambió el centro o la sesión durante la consulta. Vuelve a abrir la revisión.');
  const m=new Map();
  (docs||[]).filter(d=>normSem(d.semana)===String(n)).forEach(d=>{
    let x=m.get(d.trabajador_id);if(!x){x={trabajador_id:d.trabajador_id,recibos_pdf:0,cfdi_xml:0,cfdi_total:0,ultimo_documento:d.created_at};m.set(d.trabajador_id,x);}
    if(String(d.categoria).toUpperCase()==='RECIBO_NOMINA')x.recibos_pdf++;
    if(String(d.categoria).toUpperCase()==='CFDI_NOMINA'){
      x.cfdi_xml++;const z=String(d.nombre_archivo||'').match(/\$\s*([\d,]+(?:\.\d+)?)/);x.cfdi_total+=z?Number(z[1].replace(/,/g,'')):0;
    }
  });
  return [...m.values()];
}
async function concBuild(){
  const ns=normSem($('conc-sem')?$('conc-sem').value:concSemanaDefault());
  if(!ns){toast('Indica una semana válida.','err');return;}
  const out=$('conc-out');if(out)out.innerHTML=skeletonRows(8,'1.4fr .8fr .8fr .8fr .8fr .8fr 1.5fr','Conciliando cierre, pagos y comprobantes...');
  const btn=$('conc-refresh');if(btn)btn.disabled=true;
  try{
    const docs=await concFuentesSemana(ns), dm=new Map((docs||[]).map(x=>[x.trabajador_id,x]));
    const cIntegrado=(CIERRES||[]).find(c=>Number(c.semana)===Number(ns)&&c.estado!=='CANCELADO');
    const integrado=cIntegrado&&window.PLATINUM_FLOWS?await window.PLATINUM_FLOWS.call('DETALLE',{cierre_id:cIntegrado.id}):null;
    window._CONC_CIERRE_INTEGRADO=cIntegrado?.id||null;
    const map=new Map(), getRow=w=>{let o=map.get(w.id);if(!o){o={w,sem:ns,chq:[],pag:[],esp:0,tipos:new Set()};map.set(w.id,o);}return o;};
    ctrlEsperadosPagoSemana(ns).forEach(e=>{const o=getRow(e.w);o.esp+=Number(e.monto)||0;if(e.revisar)o.revisar=e.revisar;o.tipos.add(e.tipo||'NOMINA');});
    (CHEQUES||[]).filter(c=>!c.eliminado&&c.trabajador_id&&normSem(c.semana)===ns&&String(c.estatus||'').toUpperCase()!=='CANCELADO')
      .forEach(c=>{const w=WORKERS.find(x=>x.id===c.trabajador_id);if(w)getRow(w).chq.push(c);});
    (PAGOS||[]).filter(p=>p.trabajador_id&&normSem(p.semana)===ns)
      .forEach(p=>{const w=WORKERS.find(x=>x.id===p.trabajador_id);if(w)getRow(w).pag.push(p);});
    dm.forEach((d,tid)=>{const w=WORKERS.find(x=>x.id===tid);if(w)getRow(w);});
    const rows=[...map.values()];
    rows.forEach(o=>{
      const d=dm.get(o.w.id)||{};
      const chqPag=o.chq.filter(c=>['EXPEDIDO','ENTREGADO'].includes(String(c.estatus||'').toUpperCase()));
      const chqPend=o.chq.filter(c=>String(c.estatus||'').toUpperCase()==='PENDIENTE');
      const transfOk=window.PLATINUM_FLOWS.pagosUnicos(o.pag.filter(p=>String(p.estado||'').toUpperCase()==='EXITOSO'));
      o.pagCheque=chqPag.reduce((s,c)=>s+(Number(c.importe)||0),0);
      o.chequePendiente=chqPend.reduce((s,c)=>s+(Number(c.importe)||0),0);
      o.pagTransf=transfOk.reduce((s,p)=>s+(Number(p.importe)||0),0);o.pagado=o.pagCheque+o.pagTransf;
      o.pdfN=Number(d.recibos_pdf)||0;o.xmlN=Number(d.cfdi_xml)||0;o.cfdiAmt=Number(d.cfdi_total)||0;
      o.info=o.revisar?[esc(o.revisar)]:[];o.flags=o.revisar?['DATOS POR REVISAR']:[]; // sin sueldo no hay esperado: nunca sale «CUADRADO»
      // Doble pago sólo del mismo concepto (nómina o finiquito); una transferencia sin concepto cuenta para la nómina y,
      // para un finiquito, sólo si coincide su importe.
      const dobleConcepto=k=>{const ch=chqPag.filter(c=>(c.tipo_pago==='FINIQUITO'?'FINIQUITO':'NOMINA')===k);
        return ch.length>0&&transfOk.some(p=>{const c=cpConceptoPago(p);return c===k||(!c&&(k==='NOMINA'||ch.some(x=>Number(x.importe)===Number(p.importe))));});};
      if(dobleConcepto('NOMINA')||dobleConcepto('FINIQUITO'))o.flags.push('DOBLE PAGO');
      if(o.esp>0.005&&o.pagado<0.005)o.flags.push(chqPend.length?'CHEQUE SIN EXPEDIR':'SIN PAGO');
      if(o.pagado>0.005&&!o.pdfN&&!o.xmlN)o.flags.push('SIN COMPROBANTE');
      if((o.pdfN||o.xmlN)&&o.pagado<0.005&&!chqPend.length)o.flags.push('COMPROBANTE SIN PAGO');
      if(o.xmlN&&o.cfdiAmt>0&&o.pagado>0.005&&Math.abs(o.pagado-o.cfdiAmt)>0.01)o.flags.push('PAGO≠CFDI XML');
      if(o.esp>0&&o.pagado>o.esp+0.01)o.flags.push('PAGO>ESPERADO');
      if(o.pagado<0.005&&o.pag.some(p=>String(p.estado||'').toUpperCase()==='RECHAZADO'))o.flags.push('TRANSF. RECHAZADA');
      if(o.pdfN&&!o.xmlN)o.info.push('PDF CARGADO · XML PENDIENTE');
      if(o.xmlN&&!o.pdfN)o.info.push('XML CARGADO · PDF PENDIENTE');
      if(integrado){
        const diag=(integrado.diagnostico.filas||[]).filter(x=>x.trabajador_id===o.w.id&&x.estado!=='COINCIDE');
        diag.forEach(x=>{if(!o.flags.includes(x.estado))o.flags.push(x.estado);});
        const os=(integrado.saldos||[]).filter(x=>x.trabajador_id===o.w.id&&x.vigente);
        if(os.length){const saldo=redondearCentavos(os.reduce((a,x)=>a+Number(x.saldo),0));
          o.info.push('SALDO POR APLICAR $'+money(saldo)+' · revisar flujo integrado');}
      }
      o.no=o.w.no_trab;
    });
    rows.sort((a,b)=>((b.flags.length>0)-(a.flags.length>0))||((a.no||9e9)-(b.no||9e9)));
    window._CONC=rows;window._CONCSEM=ns;concRender();
  }catch(e){if(out)out.innerHTML=`<div class="empty" style="color:var(--red)">No se pudo conciliar: ${esc(typeof textoError==='function'?textoError(e):e.message||e)}</div>`;}
  finally{if(btn)btn.disabled=false;}
}
function concRender(){
  const rows=window._CONC||[];
  const soloDif=$('conc-dif')&&$('conc-dif').checked;
  const filt=rows.filter(o=>!soloDif||o.flags.length),nFlag=rows.filter(o=>o.flags.length).length;
  const m2=v=>v?'$'+money(v):'—';
  window._CONCVIEW=filt;
  const body=filt.map(o=>`<div class="imp-row" style="grid-template-columns:1.5fr .8fr .8fr .8fr .72fr .72fr 1.55fr${o.flags.length?';background:var(--amber-bg)':''}">
    <span><b>${esc(fullName(o.w))}</b><br><span style="color:var(--mut);font-size:10.5px">#${o.no??'—'}</span></span>
    <span style="font-size:11.5px">${m2(o.esp)}</span>
    <span style="font-size:11.5px">${o.pagCheque?'🧾 '+m2(o.pagCheque):o.chequePendiente?'<span style="color:var(--amber)">pend. '+m2(o.chequePendiente)+'</span>':'—'}</span>
    <span style="font-size:11.5px">${o.pagTransf?'💸 '+m2(o.pagTransf):'—'}</span>
    <span style="font-size:11.5px">${o.pdfN?'<b style="color:var(--green)">✔ '+o.pdfN+'</b>':'—'}</span>
    <span style="font-size:11.5px">${o.xmlN?'<b style="color:var(--green)">✔ '+o.xmlN+'</b><br><small>'+m2(o.cfdiAmt)+'</small>':'—'}</span>
    <span style="font-size:10px">${o.flags.length?o.flags.map(f=>`<span class="imp-tag imp-CONFLICTO" style="font-size:9px">${f}</span>`).join(' '):'<span style="color:var(--green)">✔ CUADRADO</span>'}${o.info.length?'<br><span style="color:var(--mut)">'+o.info.join(' · ')+'</span>':''}</span>
  </div>`).join('');
  $('conc-out').innerHTML=`
    <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;align-items:center">
      ${nFlag?`<span class="imp-tag imp-CONFLICTO" style="background:var(--red);color:#fff">⚠ ${nFlag} con diferencia</span>`:'<span class="imp-tag imp-COINCIDE">Todo cuadra</span>'}
      <span style="font-size:11px;color:var(--mut)">${filt.length} renglón(es)</span>
      ${window._CONC_CIERRE_INTEGRADO?`<button class="btn" onclick="PLATINUM_FLOWS.abrirCierre('${window._CONC_CIERRE_INTEGRADO}')">Aprobaciones, aplicaciones y saldos</button>`:''}
    </div>
    <div class="imp-row head" style="grid-template-columns:1.5fr .8fr .8fr .8fr .72fr .72fr 1.55fr"><span>Trabajador</span><span>Esperado cierre/NOI</span><span>Cheque pagado</span><span>Transferencia</span><span>Recibo PDF</span><span>CFDI XML</span><span>Resultado</span></div>
    ${body||'<div class="empty">Sin movimientos de dinero para ese filtro.</div>'}
    <p style="font-size:11px;color:var(--mut);margin-top:8px">El <b>recibo PDF</b> y el <b>CFDI XML</b> se controlan por separado. Un PDF existente ya no aparece como “sin comprobante”; si falta el XML se muestra como seguimiento informativo. Los cheques PENDIENTES no cuentan como pagados hasta quedar EXPEDIDOS o ENTREGADOS.</p>`;
}
function openConciliacion(){return window.PLATINUM_CONCILIADOR_SEMANAL?.abrir();}

function exportConciliacion(){
  const rows=window._CONCVIEW||window._CONC||[]; if(!rows.length){toast('No hay movimientos para exportar.','err');return;}
  const aoa=[],styles=[];
  aoa.push([`CONCILIACIÓN TOTAL S${window._CONCSEM||''} — ${OBRA.nombre} — ${new Date().toLocaleDateString('es-MX')}`]);styles.push(ST.title);
  aoa.push(['NO.','TRABAJADOR','SEMANA','ESPERADO CIERRE/NOI','CHEQUE PAGADO','CHEQUE PENDIENTE','TRANSFERENCIA','RECIBO PDF','CFDI XML','TOTAL CFDI','RESULTADO']);styles.push(ST.head);
  const rs=[ST.cellC,ST.cell,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cell];
  rows.forEach(o=>{aoa.push([o.no??'',fullName(o.w),typeof periodoBreve==='function'?periodoBreve(o.sem):'S'+o.sem,o.esp||'',o.pagCheque||'',o.chequePendiente||'',o.pagTransf||'',o.pdfN,o.xmlN,o.cfdiAmt||'',o.flags.concat(o.info).join(' | ')||'CUADRADO']);styles.push(rs);});
  const ws=buildSheet(aoa,styles,[7,30,8,18,15,16,15,12,11,14,38],[{s:{r:0,c:0},e:{r:0,c:10}}],[{hpt:24},{hpt:26}]);
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:1,c:0},e:{r:1+rows.length,c:10}})};
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'CONCILIACION');
  dl(wb,`CONCILIACION_TOTAL_S${window._CONCSEM||''}_${OBRA.nombre.slice(0,16).replace(/\s+/g,'_')}_${today()}.xlsx`);
  toast('Excel de conciliación generado.','ok');
}
async function verDoc(docId){
  // También los metadatos confirmados por la ficha: la caché global puede no tenerlos en el padrón ligero.
  const d=(typeof window!=='undefined'?window:globalThis).PLATINUM_PERSONAL?.documento?.(docId)||DOCSX.find(x=>x.id===docId);
  if(!d?.archivo){toast('No encontré el archivo de ese documento. Actualiza la ficha e inténtalo de nuevo.','err');return;}
  const {data,error}=await sb.storage.from('expedientes').createSignedUrl(d.archivo,120);
  if(error||!data){toast('No se pudo abrir el documento: '+(error?error.message:''),'err');return;}
  window.open(data.signedUrl,'_blank');
}
