/* ---------- LEGAJOS PARA ENTREGA DE CHEQUES (2026-08-03) ----------
   Un solo documento para imprimir de golpe: por cada trabajador con cheque de la
   semana elegida, su RECIBO DE NÓMINA (PDF archivado en el expediente, renderizado
   a imagen con pdf.js) y, sólo si el cheque es de FINIQUITO, el documento de
   separación que corresponde al motivo de la baja ligada a ese cheque. */
/* Canoniza la semana EXACTAMENTE como norm_semana() en la base: quita todo lo
   que no sea dígito y luego el cero a la izquierda. "S08" → "8", "S8" → "8",
   8 → "8", "" → "".
   BUG QUE HABÍA: solo quitaba los no-dígitos, así que "S08" quedaba en "08" y
   nunca era igual a "8". La ficha del trabajador lista TODOS sus recibos sin
   comparar semana, por eso ahí sí se veía; los legajos comparan semana y por eso
   decían "sin recibo" con el PDF perfectamente archivado. La base ya casteaba a
   int (norm_semana), así que app y base también estaban en desacuerdo. */
const normSem=s=>{const n=String(s??'').replace(/\D/g,'');return n?String(parseInt(n,10)):'';};

/* RECIBO_NOMINA es la representación PDF imprimible; CFDI_NOMINA es el XML
   fiscal. Ambos prueban que existe un comprobante, pero no son intercambiables:
   un XML no se manda a pdf.js y un PDF no se anuncia como XML timbrado. */
const RECIBO_CATS=['RECIBO_NOMINA','CFDI_NOMINA'];
const esReciboPdf=d=>d&&!d.anulado&&String(d.categoria||'').toUpperCase()==='RECIBO_NOMINA';
const esCfdiXml=d=>d&&!d.anulado&&String(d.categoria||'').toUpperCase()==='CFDI_NOMINA';
const esComprobanteNomina=d=>esReciboPdf(d)||esCfdiXml(d);
const esRecibo=esReciboPdf;
/* sem === undefined → todos los recibos del trabajador (como la ficha).
   sem con valor      → solo los de esa semana, comparando en forma canónica. */
function recibosDe(tid,sem){
  if(!tid)return [];
  const ns=(sem===undefined||sem===null||sem==='')?null:normSem(sem);
  // Índice por trabajador, una vez por versión de DOCSX (antes: recorrer todo DOCSX por cada trabajador).
  const docs=typeof DOCSX!=='undefined'&&Array.isArray(DOCSX)?DOCSX:[];
  if(recibosDe.docs!==docs){const m=new Map();for(const d of docs)if(esRecibo(d)){let l=m.get(d.trabajador_id);if(!l)m.set(d.trabajador_id,l=[]);l.push(d);}recibosDe.docs=docs;recibosDe.m=m;}
  const propios=recibosDe.m.get(tid)||[];
  return propios.filter(d=>ns===null||normSem(d.semana)===ns);
}
function cfdisDe(tid,sem){
  if(!tid)return [];
  const ns=(sem===undefined||sem===null||sem==='')?null:normSem(sem);
  return (DOCSX||[]).filter(d=>esCfdiXml(d)&&d.trabajador_id===tid
    &&(ns===null||normSem(d.semana)===ns));
}
/* Índice "trabajador|semana" de todos los recibos archivados. Lo usan las
   alertas de recibos faltantes; se arma una vez y se consulta muchas. */
function recSetGlobal(){
  return new Set((DOCSX||[]).filter(esReciboPdf).map(d=>d.trabajador_id+'|'+normSem(d.semana)));
}
async function pdfBytesToImgs(bytes,scale){
  if(typeof pdfjsListo==='function')pdfjsListo();
  const doc=await pdfjsLib.getDocument({data:bytes}).promise; const out=[];
  for(let p=1;p<=doc.numPages;p++){
    const page=await doc.getPage(p), vp=page.getViewport({scale:scale||1.6});
    const cv=document.createElement('canvas'); cv.width=vp.width; cv.height=vp.height;
    await page.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
    out.push(cv.toDataURL('image/jpeg',0.82));
  }
  return out;
}
/* ---------- LEGAJOS · FILA MANUAL (2026-08-27) ------------------------
   ANTES: se escribía la semana, la app buscaba todos los cheques de esa semana
   y los ordenaba por número de trabajador. Ese orden NO es el de la chequera
   física, así que había que reacomodar el fajo a mano después de imprimir.
   AHORA: el usuario arma la fila trabajador por trabajador, cada uno con SU
   semana, y la fila conserva el orden de captura. No hay ningún sort. */

/* Fila de impresión: [{tid, sem, cid}] en el orden EXACTO en que se capturó. cid es el cheque: la misma persona puede
   tener en una semana su cheque de nómina y el de finiquito, y cada uno lleva su importe y sus documentos. */
function lgFila(){const f=window._LGQ=window._LGQ||{};return f[OBRA.id]=f[OBRA.id]||[];} // una fila por centro
function lgClave(r){return r.tid+'|'+r.sem+'|'+(r.cid||'');}
function lgCheques(tid,sem){
  return (CHEQUES||[]).filter(c=>!c.eliminado&&c.trabajador_id&&(!tid||c.trabajador_id===tid)
    &&normSem(c.semana)===sem&&String(c.estatus||'').toUpperCase()!=='CANCELADO');
}
/* Documento de separación de un cheque de finiquito según el motivo de SU baja (nunca el de otra relación laboral).
   La misma regla sirve a los legajos y a las chequeras de 50. */
function separacionDeCheque(m){
  const motivo=String(m?.motivo||'').trim().toUpperCase();
  if(!motivo)return {falta:'no hay un motivo de baja ligado a este cheque'};
  if(m.indemnizacion)return {motivo,falta:'separación con indemnización: requiere el convenio revisado jurídicamente'};
  if(motivo==='RENUNCIA VOLUNTARIA')return {motivo,tipo:'RENUNCIA',etiqueta:'carta de renuncia + recibo de finiquito'};
  if(motivo==='TERMINO DE CONTRATO U OBRA'||motivo==='MUTUO ACUERDO')return {motivo,tipo:'CONVENIO',etiqueta:'convenio de terminación',baja:m.fecha_baja||undefined};
  return {motivo,falta:motivo+': imprime su documento desde «Ver baja y finiquito»; no lleva renuncia'};
}
async function leerMotivosFiniquito(obra,ids){
  const out=new Map();
  for(let i=0;i<ids.length;i+=200){
    const {data,error}=await sb.rpc('control_finiquito_motivos',{p_obra:obra,p_cheques:ids.slice(i,i+200)});
    if(error)throw Error('No se pudo comprobar el motivo de la baja de los cheques de finiquito: '+error.message);
    for(const m of data||[])out.set(m.cheque_id,m);
  }
  return out;
}
/* Motivos ya consultados para la lista previa; al generar se vuelven a leer. */
async function lgLeerMotivos(actualizar=false){
  const m=window._LGM=window._LGM||new Map(),ids=[...new Set(lgFila().map(r=>lgDatos(r)).filter(x=>x.esBaja).map(x=>x.chq.id))].filter(id=>actualizar||!m.has(id));
  if(ids.length){const leidos=await leerMotivosFiniquito(OBRA.id,ids);for(const id of ids)m.set(id,leidos.get(id)||{});}
  return ids.length;
}

/* Datos de una entrada de la fila, resueltos al vuelo contra el padrón. */
function lgDatos(r){
  const w=WORKERS.find(x=>x.id===r.tid)||null;
  const recs=recibosDe(r.tid,r.sem);
  const chq=r.cid?lgCheques(r.tid,r.sem).find(c=>c.id===r.cid)||null:null;
  // Que hoy esté en BAJA no convierte un cheque de nómina en finiquito.
  const esBaja=!!(w&&chq&&String(chq.tipo_pago||'').toUpperCase()==='FINIQUITO');
  return {w,recs,chq,esBaja,nombre:w?fullName(w):'(trabajador fuera del padrón)'};
}

/* Identifica al trabajador desde lo que se escribió en el buscador: acepta el
   formato del desplegable ("#12 · JUAN PÉREZ"), solo el número, el nombre
   completo, o un fragmento si es inequívoco. */
function lgResuelve(txt){
  const t=String(txt||'').trim(); if(!t)return null;
  const norm=s=>String(s||'').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
  const m=t.match(/^#?\s*(\d+)\s*·/);
  if(m){const w=WORKERS.find(x=>String(x.no_trab)===m[1]); if(w)return w;}
  if(/^\d+$/.test(t)){const w=WORKERS.find(x=>String(x.no_trab)===t); if(w)return w;}
  const nt=norm(t);
  let w=WORKERS.find(x=>norm(fullName(x))===nt); if(w)return w;
  const hits=WORKERS.filter(x=>norm(fullName(x)).includes(nt));
  return hits.length===1?hits[0]:null;
}

function openLegajos(){
  const hoy=semanaVigenteCentro(),ultima=semObra();
  const sems=[]; for(let s=ultima;s>=1;s--)sems.push(s);
  // Quincenas de oficina (2701…) y claves NOI mayores a la semana de hoy: se ofrecen las que ya tienen cheque y la que está en curso.
  sems.unshift(...[...new Set([hoy,...(CHEQUES||[]).filter(c=>!c.eliminado).map(c=>Number(normSem(c.semana)))])].filter(s=>s>ultima).sort((a,b)=>b-a));
  const ops=WORKERS.slice().sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9))
    .map(w=>`<option value="#${w.no_trab??''} · ${esc(fullName(w))}"></option>`).join('');
  modal(`
    <div class="m-head"><h2>🗂 Legajos para entrega de cheques · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);font-size:12.5px;margin-bottom:10px">Arma la fila <b>en el mismo orden en que traes los cheques en la mano</b>: busca al trabajador, elige su semana y agrégalo. La lista <b>respeta el orden en que la capturas</b> —no se reordena sola— y el documento se imprime en ese mismo orden. Por cada cheque se adjunta su <b>recibo de nómina</b> y, sólo si el cheque es de <b>finiquito</b>, el documento que corresponde al motivo de esa baja (renuncia y recibo, o convenio de terminación).</p>
      <div class="grid" style="grid-template-columns:2.2fr .9fr auto auto;align-items:end;gap:10px">
        <div><label>Trabajador — nombre o número</label>
          <input id="lg-q" list="dl-lg-trab" placeholder="Escribe y elige de la lista..." autocomplete="off"
                 onkeydown="if(event.key==='Enter'){event.preventDefault();lgAgregar();}">
          <datalist id="dl-lg-trab">${ops}</datalist></div>
        <div><label>Semana</label><select id="lg-sem">${sems.map(s=>`<option value="${s}"${s===hoy?' selected':''}>${s>520?`Quincena ${s%100} de 20${Math.floor(s/100)}`:'Semana '+s}${s===hoy?' (en curso)':''}</option>`).join('')}</select></div>
        <div><button class="btn dark" onclick="lgAgregar()">➕ Agregar a lista</button></div>
        <div><button class="btn" onclick="lgAgregarSemana()" title="Agrega de golpe a todos los que tienen cheque de esa semana, en el orden del consecutivo de la chequera">⇩ Toda la semana</button></div>
      </div>
      <div style="margin-top:10px"><label>¿Qué imprimir?</label>
        <select id="lg-modo" style="max-width:340px" onchange="lgPinta()">
          <option value="ambos">Recibo + documento de separación (todo)</option>
          <option value="recibo">Solo recibo de nómina</option>
          <option value="renuncia">Solo documento de separación (cheques de finiquito)</option>
        </select></div>
      <div id="lg-out" style="margin-top:12px;max-height:340px;overflow:auto"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn danger" onclick="lgVaciar()">Vaciar fila</button>
      <button class="btn dark" id="lgj-btn" onclick="generarLegajos()">🖨 Generar documento</button>
    </div>`,'lg');
  lgPinta();
  const cuerpo=$('lg-out')?.parentElement;
  if(cuerpo){const acceso=document.createElement('button');acceso.className='btn dark';acceso.textContent='📚 Armar por bloques físicos de 50 consecutivos';acceso.onclick=openChequerasFisicas;cuerpo.prepend(acceso);}
}

function lgAgregar(){
  const w=lgResuelve($('lg-q').value);
  if(!w){toast('No identifiqué al trabajador. Elige uno del desplegable.','err');return;}
  const sem=normSem($('lg-sem').value);
  if(!sem){toast('Elige la semana.','err');return;}
  const q=lgFila(),chs=lgCheques(w.id,sem),nuevas=(chs.length?chs.map(c=>({tid:w.id,sem,cid:c.id})):[{tid:w.id,sem,cid:null}])
    .filter(n=>!q.some(r=>lgClave(r)===lgClave(n)));
  if(!nuevas.length){toast(fullName(w)+' ya está en la fila con la semana S'+sem+'.','err');return;}
  q.push(...nuevas);                            // al final: la fila es el orden (un renglón por cheque)
  $('lg-q').value=''; $('lg-q').focus();
  lgPinta();
}

/* Alta masiva: agrega a todos los que tienen cheque de la semana elegida.
   Los agrega EN EL ORDEN DEL CONSECUTIVO DE LA CHEQUERA (no por nombre ni por
   número de trabajador), que es justo el orden físico del fajo. Después se
   pueden reacomodar a mano. */
function lgAgregarSemana(){
  const sem=normSem($('lg-sem').value); if(!sem){toast('Elige la semana.','err');return;}
  const q=lgFila(), ya=new Set(q.map(lgClave));
  const num=c=>{const n=parseInt(String(c.consecutivo??c.num_cheque??'').replace(/\D/g,''));return isNaN(n)?9e9:n;};
  const chs=lgCheques(null,sem).sort((a,b)=>num(a)-num(b));
  let add=0;
  for(const c of chs){
    const r={tid:c.trabajador_id,sem,cid:c.id},k=lgClave(r); if(ya.has(k))continue;
    ya.add(k); q.push(r); add++;
  }
  lgPinta();
  toast(add?`Agregados ${add} de la semana S${sem}, en el orden del consecutivo de cheque.`
           :`No hay cheques nuevos que agregar de la semana S${sem}.`, add?'ok':'err');
}

function lgMover(i,d){
  const q=lgFila(), j=i+d;
  if(j<0||j>=q.length)return;
  const t=q[i]; q[i]=q[j]; q[j]=t;
  lgPinta();
}
function lgQuitar(i){ lgFila().splice(i,1); lgPinta(); }
function lgVaciar(){
  if(!lgFila().length)return;
  if(!confirm('¿Vaciar la fila completa? Se pierde el orden que ya armaste.'))return;
  window._LGQ={...window._LGQ,[OBRA.id]:[]}; lgPinta();
}

function lgPinta(){
  const q=lgFila(), out=$('lg-out'), btn=$('lgj-btn');
  if(!out)return;
  if(btn)btn.innerHTML=`🖨 Generar documento${q.length?' ('+q.length+')':''}`;
  if(!q.length){
    out.innerHTML='<div class="empty">La fila está vacía. Busca un trabajador, elige su semana y presiona <b>Agregar a lista</b>.</div>';
    return;
  }
  const modo=($('lg-modo')&&$('lg-modo').value)||'ambos';
  const filas=q.map(lgDatos),motivos=window._LGM||new Map();
  // El motivo se consulta una vez por cheque y la lista se vuelve a pintar con él.
  if(filas.some(x=>x.esBaja&&!motivos.has(x.chq.id))&&!lgPinta.leyendo){
    lgPinta.leyendo=true;
    lgLeerMotivos().then(n=>{lgPinta.leyendo=false;if(n&&$('lg-out')===out)lgPinta();})
      .catch(e=>{lgPinta.leyendo=false;const a=$('lg-aviso');if(a)a.textContent=typeof textoError==='function'?textoError(e):e.message;});
  }
  const separacion=x=>{const m=motivos.get(x.chq.id);if(!m)return '<b style="color:var(--amber)">separación: consultando el motivo</b>';
    const s=separacionDeCheque(m);return s.falta?`<b style="color:var(--amber)">⚠ sin documento: ${esc(s.falta)}</b>`:esc(s.etiqueta);};
  const sinRec=filas.filter(x=>!x.recs.length).length, bajas=filas.filter(x=>x.esBaja).length;
  out.innerHTML=`
    <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;align-items:center">
      <span class="imp-tag imp-COINCIDE"><b>${q.length}</b> legajo(s) en la fila</span>
      <span class="imp-tag imp-ASIGNAR">${q.length-sinRec} con recibo</span>
      ${sinRec?`<span class="imp-tag imp-CONFLICTO">${sinRec} SIN recibo archivado</span>`:''}
      ${bajas?`<span class="imp-tag imp-SINREGISTRO">${bajas} cheque(s) de finiquito → documento según su motivo</span>`:''}
      <span style="margin-left:auto;font-size:11px;color:var(--mut)">Se imprime de arriba hacia abajo, en este orden.</span>
    </div><p id="lg-aviso" role="alert" style="color:var(--red);font-size:12px"></p>
    <div class="imp-row head" style="grid-template-columns:34px 1.7fr .7fr 1fr 1fr 92px"><span>#</span><span>Trabajador</span><span>Semana</span><span>Documentos</span><span>Se imprime</span><span>Orden</span></div>
    ${filas.map((x,i)=>{
      const qué=modo==='recibo'?'solo recibo'
        :modo==='renuncia'?(x.esBaja?separacion(x):'— (no es cheque de finiquito)')
        :(x.esBaja?'recibo + '+separacion(x):'solo recibo');
      return `<div class="imp-row" style="grid-template-columns:34px 1.7fr .7fr 1fr 1fr 92px">
        <span style="font-weight:700;color:var(--mut)">${i+1}</span>
        <span><b>${esc(x.nombre)}</b> ${x.esBaja?'<span class="badge BAJA" style="font-size:9.5px">FINIQUITO</span>':''}
          <br><span style="color:var(--mut);font-size:11px">#${(x.w&&x.w.no_trab)??'—'}${x.chq?' · cheque '+esc(x.chq.num_cheque||x.chq.consecutivo||'—')+' · $'+money(x.chq.importe):' · sin cheque capturado'}</span></span>
        <span>S${esc(q[i].sem)}</span>
        <span style="font-size:11.5px">${x.recs.length
          ?`<b style="color:var(--green)">✔ ${x.recs.length} recibo${x.recs.length>1?'s':''}</b>`
          :`<b style="color:var(--amber)">⚠ sin recibo</b>`}</span>
        <span style="font-size:11.5px;color:var(--mut)">${qué}</span>
        <span style="white-space:nowrap">
          <button class="btn" style="padding:2px 7px;font-size:12px" onclick="lgMover(${i},-1)" ${i===0?'disabled':''} title="Subir">↑</button>
          <button class="btn" style="padding:2px 7px;font-size:12px" onclick="lgMover(${i},1)" ${i===q.length-1?'disabled':''} title="Bajar">↓</button>
          <button class="btn danger" style="padding:2px 7px;font-size:12px" onclick="lgQuitar(${i})" title="Quitar de la fila">✕</button>
        </span>
      </div>`;}).join('')}`;
}

async function generarLegajos(){
  const q=lgFila().slice();          // copia: el orden de la fila ES el de impresión
  if(!q.length){toast('La fila está vacía.','err');return;}
  const modo=($('lg-modo')&&$('lg-modo').value)||'ambos';
  const incRecibo=(modo==='ambos'||modo==='recibo'), incRenuncia=(modo==='ambos'||modo==='renuncia');
  const btn=$('lgj-btn');
  let body='', faltan=[], motivos=null, separaciones=0;
  const impresos=new Set();                     // dos cheques de la misma semana no repiten el mismo recibo
  if(incRenuncia&&q.some(r=>lgDatos(r).esBaja)){
    if(btn)btn.disabled=true;
    try{await lgLeerMotivos(true);motivos=window._LGM;}
    catch(e){toast(e.message,'err');if(modo==='renuncia')return;faltan.push('Documentos de separación — '+(typeof textoError==='function'?textoError(e):e.message));}
    finally{if(btn)btn.disabled=false;}
  }
  for(let i=0;i<q.length;i++){                  // índice explícito: no se reordena
    if(btn)btn.innerHTML=`<span class="spin"></span> Armando... (${i+1}/${q.length})`;
    const r=q[i], x=lgDatos(r), nombre=x.nombre;
    if(incRecibo){
      if(!x.recs.length)faltan.push(`${nombre} — S${r.sem} (sin recibo archivado)`);
      for(const d of x.recs){
        if(impresos.has(d.id))continue;impresos.add(d.id);
        try{
          const {data:blob,error}=await sb.storage.from('expedientes').download(d.archivo);
          if(error||!blob){faltan.push(`${nombre} — S${r.sem} (no se pudo descargar el recibo)`);continue;}
          const imgs=await pdfBytesToImgs(new Uint8Array(await blob.arrayBuffer()),1.6);
          body+=imgs.map(src=>`<div class="pg-img"><img src="${src}"></div>`).join('');
        }catch(e){faltan.push(`${nombre} — S${r.sem} (recibo ilegible)`);}
      }
    }
    if(motivos&&x.esBaja){
      const m=motivos.get(x.chq.id),s=separacionDeCheque(m),monto=Number(x.chq.importe)||0,fecha=domingoDeSemana(r.sem,x.w);
      if(s.falta||!monto)faltan.push(`${nombre} — S${r.sem} (${s.falta||'el cheque de finiquito no tiene importe'})`);
      else{
        separaciones++;
        body+=s.tipo==='RENUNCIA'?renunciaPagesHTML(x.w,renunciaOpts(x.w,monto,fecha)):`<div class="pg">${convenioHTML(x.w,{monto,fecha,motivo:s.motivo,baja:s.baja})}</div>`;
      }
    }
  }
  if(btn)btn.innerHTML=`🖨 Generar documento (${q.length})`;
  if(!body){toast('No se armó nada (¿ningún recibo archivado y ningún cheque de finiquito?).','err');if(faltan.length)alert('Pendientes:\n\n• '+faltan.join('\n• '));return;}
  const css=`.pg-img{page-break-after:always;text-align:center;margin:0}
.pg-img img{width:100%;max-width:800px;display:block;margin:0 auto}
${RENUNCIA_CSS}
.firmas{display:flex;justify-content:space-between;gap:26px;margin-top:80px;text-align:center}
.firmas div{flex:1;border-top:1px solid #111;padding-top:6px;font-size:11px}`;
  const html=`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Legajos ${esc(OBRA.nombre)}</title><style>${css}</style></head><body>${body}<script>window.onload=()=>setTimeout(()=>window.print(),400)<\/script></body></html>`;
  const url=URL.createObjectURL(new Blob([html],{type:'text/html'}));
  const win=window.open(url,'_blank');
  if(!win){toast('Permite ventanas emergentes para abrir el documento.','err');return;}
  toast(`Documento armado: ${q.length} legajo(s) en el orden de la fila${separaciones?` · ${separaciones} con documento de separación`:''}${faltan.length?` · ${faltan.length} pendiente(s) por revisar`:''}. Imprime o guarda como PDF.`,faltan.length?'err':'ok');
  if(faltan.length)setTimeout(()=>alert('Falta algún documento de estos legajos (importa el recibo o imprime la separación desde la ficha):\n\n• '+faltan.join('\n• ')),600);
}
/* Faltantes documentales: cuando hay cierres, el padrón exigible sale de sus
   snapshots (incluye nómina y finiquitos). Así una baja no se exige en semanas
   en las que ya no formó parte del cierre. */
/* Recibos PDF por trabajador y centro con su periodo (se arma una vez por versión de DOCSX). */
function recibosPeriodoIndice(){
  const docs=typeof DOCSX!=='undefined'&&Array.isArray(DOCSX)?DOCSX:[];
  if(recibosPeriodoIndice.docs!==docs){
    const m=new Map();
    for(const d of docs){if(!esReciboPdf(d))continue;const k=d.trabajador_id+'|'+(d.obra_id||'');if(!m.has(k))m.set(k,[]);
      m.get(k).push({pi:d.periodo_inicio||null,pf:d.periodo_fin||d.periodo_inicio||null,s:Number(normSem(d.semana))||null});}
    recibosPeriodoIndice.docs=docs;recibosPeriodoIndice.m=m;
  }
  return recibosPeriodoIndice.m;
}
/* Periodos concluidos sin recibo PDF según la consulta canónica de la ficha: uno por periodo (no por número de semana). */
function cierresSinRecibo(cierres){
  const vistos=new Set();
  return (cierres||[]).filter(c=>c&&c.estado!=='CANCELADO'&&c.concluido===true&&c.con_recibo===false)
    .sort((a,b)=>String(a.desde||'').localeCompare(String(b.desde||''))||Number(a.semana)-Number(b.semana))
    .filter(c=>{const k=(c.desde||'')+'|'+c.semana;if(vistos.has(k))return false;vistos.add(k);return true;});
}
/* Alias histórico de today(): la fecha de la Ciudad de México se calcula sólo en el módulo 00. */
function hoyMexico(){return today();}
function lunesDe(f){const d=new Date(String(f).slice(0,10)+'T12:00');
  d.setDate(d.getDate()-((d.getDay()+6)%7));return d.toISOString().slice(0,10);}
function faltantesReciboDe(w,recSet,cierresTrabajador){
  if(!w)return [];
  /* cierresTrabajador (opcional): cierres que incluyen a la persona según la consulta canónica de la ficha, ya con
     `concluido` y `con_recibo` calculados en el servidor. Sin él, se toman de CIERRES (carga completa del centro). */
  const canonicos=Array.isArray(cierresTrabajador);
  /* CIERRES trae el resumen sin fotografía (control_cierres_resumen): trabajadores y números incluidos, desde/hasta. */
  /* Índice de CIERRES (resumen) por trabajador y por número, una vez por versión de CIERRES (antes: recorrer los
     renglones de cada fotografía por cada persona). Mismo criterio que la fotografía: la persona aparece por su id o
     por su número. Una fila sin resumen (lectura antigua o sin migrar) detiene el cálculo: no se infieren faltantes. */
  const indiceCierres=()=>{
    const lista=typeof CIERRES!=='undefined'&&Array.isArray(CIERRES)?CIERRES:[],memo=faltantesReciboDe.indice;
    if(memo&&memo.cs===lista)return memo;
    const vigentes=[],porId=new Map(),porNum=new Map();
    const agregar=(m,k,c)=>{let l=m.get(k);if(!l)m.set(k,l=[]);if(l[l.length-1]!==c)l.push(c);};
    for(const c of lista){
      if(c.estado==='CANCELADO')continue;
      if(!c.resumen||typeof c.resumen!=='object')throw Error('Cierre S'+(c.semana??'?')+' sin resumen verificado. Actualiza el centro antes de revisar faltantes.');
      if(!Array.isArray(c.resumen.trabajadores))continue;
      /* Fotografía sin renglones (snapshot NULL o sin arreglo items): antes no contaba como cierre del centro. El
         resumen la entrega con listas vacías; se excluye igual (un indicador explícito con_items del servidor manda). */
      const r=c.resumen,vacio=!r.trabajadores.length&&!(r.numeros||[]).length;
      if(r.con_items===false||vacio&&r.con_items!==true)continue;
      vigentes.push(c);
      for(const t of c.resumen.trabajadores)agregar(porId,t,c);
      for(const n of c.resumen.numeros||[]){const k=Number(n);if(!Number.isNaN(k))agregar(porNum,k,c);}
    }
    const orden=new Map(vigentes.map((c,i)=>[c,i]));
    return faltantesReciboDe.indice={cs:lista,vigentes,de(p){
      const a=porId.get(p.id)||[],k=Number(p.no_trab),b=Number.isNaN(k)?[]:porNum.get(k)||[];
      if(!b.length)return a;if(!a.length)return b;
      return [...new Set(a.concat(b))].sort((x,y)=>orden.get(x)-orden.get(y));
    }};
  };
  const indice=canonicos?null:indiceCierres();
  const delCentro=canonicos?[]:indice.vigentes.filter(c=>!c.obra_id||!w.obra_id||c.obra_id===w.obra_id);
  const cs=canonicos?cierresTrabajador.filter(c=>c&&c.estado!=='CANCELADO')
    :indice.de(w).filter(c=>!c.obra_id||!w.obra_id||c.obra_id===w.obra_id);
  /* Fecha del centro (Ciudad de México), igual que el servidor. */
  let hoy=null;const hoyCentro=()=>hoy??=(typeof hoyMexico==='function'?hoyMexico():today());
  if(cs.length){
    /* Sólo periodos concluidos: la semana en curso (o una futura) todavía no tiene recibo exigible. */
    const concluido=c=>typeof c.concluido==='boolean'?c.concluido
      :(h=>/^\d{4}-\d{2}-\d{2}$/.test(h)&&h<hoyCentro())(String(periodoPropioDe(w,'S'+c.semana)?.hasta||c.resumen?.hasta||''));
    /* Misma regla que el servidor: por fechas cuando el recibo y el cierre las tienen; si no, por número de semana. */
    const propios=canonicos?null:recibosPeriodoIndice().get(w.id+'|'+(w.obra_id||''));
    const tiene=c=>{
      if(typeof c.con_recibo==='boolean')return c.con_recibo;
      const suyo=periodoPropioDe(w,'S'+c.semana),de=String(suyo?.desde||c.resumen?.desde||''),ha=String(suyo?.hasta||c.resumen?.hasta||''),fechas=/^\d{4}-\d{2}-\d{2}$/.test(de)&&/^\d{4}-\d{2}-\d{2}$/.test(ha);
      if(propios?.length)return propios.some(r=>r.pi&&fechas?r.pi<=ha&&r.pf>=de:r.s===Number(c.semana));
      return recSet?recSet.has(w.id+'|'+String(Number(c.semana))):recibosDe(w.id,Number(c.semana)).length>0;
    };
    return [...new Set(cs.filter(c=>concluido(c)&&!tiene(c)).map(c=>Number(c.semana)).filter(Boolean))].sort((a,b)=>a-b);
  }
  /* Centro con cierres en los que la persona no aparece: ningún periodo le es exigible (misma regla que la ficha). */
  if(delCentro.length)return [];
  if(!w.fecha_alta)return [];
  /* En JIRE sólo se exigen periodos documentados, nunca semanas fabricadas. */
  if(typeof window!=='undefined'&&window.PLATINUM_PERIODOS?.estricto(OBRA)){
    return window.PLATINUM_PERIODOS.lista(OBRA.id).filter(p=>p.clase==='ORDINARIO'&&p.periodicidad===(w.periodo_pago||'SEMANAL')&&p.hasta<hoyCentro()&&p.hasta>=w.fecha_alta&&(!w.fecha_baja||p.desde<=w.fecha_baja)&&activoEn(w,p.desde))
      .map(p=>p.semana).filter(W=>!(recSet?recSet.has(w.id+'|'+String(W)):recibosDe(w.id,W).length));
  }
  /* Compatibilidad con obras que todavía no tienen cierres guardados. */
  if(String(w.periodo_pago||'SEMANAL')==='QUINCENAL')return [];
  const hoyW=isoWeekDe(OBRA,new Date());
  const base=new Date(semanaBaseObra(OBRA)+'T12:00');
  // Una nómina con días propios (Parámetros de nómina) empieza en su fecha, no en lunes.
  const propio=W=>typeof calendarioConParametros==='function'?calendarioConParametros(w,'S'+W)?.desde:null;
  const monISO=W=>{const p=propio(W);if(p)return p;const d=new Date(base);d.setDate(base.getDate()+(W-1)*7);return d.toISOString().slice(0,10);};
  const sW=Math.max(1,semanaNominaDe(w,w.fecha_alta));
  /* BAJAS: se procesan en LUNES. Si la baja cae en el lunes de la semana X, esa
     semana YA NO se le exige —no trabajó ni un día— ni ninguna posterior. Si la
     baja cayó entre martes y domingo, sí trabajó parte de X y ese recibo sí falta.
     La comparación se hace contra el lunes REAL de la fecha de baja, no contra el
     calendario de la obra: así aguanta que una obra tenga mal la fecha de inicio. */
  let eW=hoyW-1;
  if(w.estatus==='BAJA'&&w.fecha_baja){
    const wB=semanaNominaDe(w,w.fecha_baja);
    eW=Math.min(eW,(w.fecha_baja===(propio(wB)||lunesDe(w.fecha_baja)))?wB-1:wB);
  }
  const falt=[];
  for(let W=sW;W<=eW;W++){
    if(!activoEn(w,monISO(W)))continue;
    const tiene=recSet?recSet.has(w.id+'|'+String(W)):recibosDe(w.id,W).length>0;
    if(!tiene)falt.push(W);
  }
  return falt;
}
function openFaltanRecibos(semana=null){
  const sem=semana||((CIERRES||[]).some(c=>c.estado!=='CANCELADO'&&Number(c.semana)>0)?concSemanaDefault():semanaVigenteCentro());
  modal(`
    <div class="m-head"><h2>📋 Faltan recibos de nómina · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);font-size:12.5px;margin-bottom:10px">Revisa ${centroPorQuincena()?'un periodo cerrado':'una semana cerrada'}: toma exactamente a quienes aparecen en el cierre/NOI y confirma si tienen su <b>recibo PDF</b> archivado. El XML fiscal se muestra aparte.</p>
      <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin-bottom:10px"><div><label for="fr-sem">${centroPorQuincena()?'Periodo':'Semana'}</label><input id="fr-sem" style="width:90px" value="${centroPorQuincena()?'':'S'}${sem}"></div><button class="btn" id="fr-btn" onclick="frecCargar()">↻ Revisar</button><button class="btn dark" onclick="openCfdiImport({semana:normSem($('fr-sem').value),volver:'faltantes'})">Importar recibos PDF y XML</button></div>
      <div id="fr-out">${skeletonRows(6,'1.6fr .7fr .7fr','Verificando recibos...')}</div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn dark hide" id="fr-export" onclick="exportFaltanRecibos()">⬇ Exportar Excel</button>
    </div>`,'lg');
  frecCargar();
}
async function frecCargar(){
  const ns=normSem($('fr-sem')&&$('fr-sem').value);if(!ns){toast('Indica una semana válida.','err');return;}
  const out=$('fr-out'),btn=$('fr-btn');if(btn)btn.disabled=true;if(out)out.innerHTML=skeletonRows(6,'1.6fr .7fr .7fr','Verificando cierre y documentos...');
  try{
    const docs=await concFuentesSemana(ns),dm=new Map((docs||[]).map(x=>[x.trabajador_id,x]));
    const esperados=new Map();ctrlEsperadosPagoSemana(ns).forEach(e=>esperados.set(e.w.id,e.w));
    const todos=[...esperados.values()].sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9));
    const filas=todos.filter(w=>!(Number((dm.get(w.id)||{}).recibos_pdf)||0)).map(w=>({w,falt:[Number(ns)],xml:Number((dm.get(w.id)||{}).cfdi_xml)||0}));
    const conPdf=todos.length-filas.length,conXml=todos.filter(w=>Number((dm.get(w.id)||{}).cfdi_xml)>0).length;
    window._FALTREC=filas;window._FALTRECSEM=ns;
    $('fr-export').classList.toggle('hide',!filas.length);
    out.innerHTML=`<div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap"><span class="imp-tag imp-ASIGNAR">${todos.length} en cierre/NOI</span><span class="imp-tag imp-COINCIDE">${conPdf} con recibo PDF</span><span class="imp-tag ${filas.length?'imp-CONFLICTO':'imp-COINCIDE'}">${filas.length} faltante(s)</span><span class="imp-tag imp-ASIGNAR">${conXml} con XML fiscal</span></div>
      ${filas.length?`<div class="imp-row head" style="grid-template-columns:1.6fr .7fr .7fr"><span>Trabajador</span><span>Recibo PDF ${typeof periodoBreve==='function'?periodoBreve(ns):'S'+ns}</span><span>CFDI XML</span></div>${filas.map(x=>`<div class="imp-row" style="grid-template-columns:1.6fr .7fr .7fr"><span><b>${esc(fullName(x.w))}</b><br><small>#${x.w.no_trab??'—'} · ${esc(x.w.estatus)}</small></span><span style="color:var(--red)">FALTA</span><span>${x.xml?'✔ '+x.xml:'—'}</span></div>`).join('')}`:todos.length?`<div class="empty">✔ Los ${todos.length} trabajadores del cierre ${typeof periodoBreve==='function'?periodoBreve(ns):'S'+ns} tienen su recibo PDF archivado.</div>`:`<div class="empty">No hay personas que revisar en ${typeof periodoBreve==='function'?periodoBreve(ns):'S'+ns}: ese periodo todavía no tiene cierre guardado o no corresponde a este centro. No significa que los recibos estén completos.</div>`}`;
  }catch(e){out.innerHTML=`<div class="empty" style="color:var(--red)">No se pudo revisar: ${esc(typeof textoError==='function'?textoError(e):e.message||e)}</div>`;}
  finally{if(btn)btn.disabled=false;}
}
function exportFaltanRecibos(){
  const filas=window._FALTREC||[]; if(!filas.length)return;
  const rows=[],styles=[];
  rows.push([`RECIBOS DE NÓMINA FALTANTES S${window._FALTRECSEM||''} — ${OBRA.nombre} — ${new Date().toLocaleDateString('es-MX')}`]);styles.push(ST.title);
  rows.push(['NO.','TRABAJADOR','ESTATUS','SEMANA','RECIBO PDF','CFDI XML']);styles.push(ST.head);
  const rs=[ST.cellC,ST.cell,ST.cellC,ST.cellC,ST.cellC,ST.cellC];
  filas.forEach(x=>{rows.push([x.w.no_trab??'',fullName(x.w),x.w.estatus,'S'+window._FALTRECSEM,'FALTA',x.xml?'CARGADO':'NO CARGADO']);styles.push(rs);});
  const ws=buildSheet(rows,styles,[8,30,12,10,15,15],[{s:{r:0,c:0},e:{r:0,c:5}}],[{hpt:24},{hpt:26}]);
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:1,c:0},e:{r:1+filas.length,c:5}})};
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'FALTAN RECIBOS');
  dl(wb,`RECIBOS_FALTANTES_S${window._FALTRECSEM||''}_${OBRA.nombre.slice(0,16).replace(/\s+/g,'_')}_${today()}.xlsx`);
  toast('Excel de recibos faltantes generado.','ok');
}
function openRenuncia(id){
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  // Una baja con otro motivo no lleva carta de renuncia: se abre el documento que le corresponde.
  if(w.estatus==='BAJA'&&w.motivo_baja&&w.motivo_baja!=='RENUNCIA VOLUNTARIA')return generarBajaDoc(id);
  const registrada=w.estatus==='BAJA',corrige=puedeEditarTrabajador()&&puedeEliminarCheque();
  // La empresa es la del centro del trabajador: sus datos no se eligen ni se reescriben aquí.
  const empDefault=empresaDeTrabajador(w),cc=cartaCfg(empDefault),e=datosPatron(empDefault);
  modal(`
    <div class="m-head"><h2>📄 Renuncia y finiquito · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">${avisoPatronModal(empDefault,['razon'],e)}
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div><label>Empresa</label><input value="${esc(empDefault)}" readonly></div>
        <div><label>Monto del finiquito ($)</label><input id="rn-monto" type="number" step="0.01" value="${w.monto_finiquito??''}" ${registrada?'readonly':''}>
          ${registrada&&corrige?`<button class="btn" type="button" style="margin-top:6px" onclick="openCorregirFiniquito('${id}',()=>openRenuncia('${id}'))">Corregir importe</button>`:''}</div>
        <div class="c2" style="grid-column:span 2"><label>Razón social</label><input id="rn-razon" value="${esc(e.razon)}" readonly></div>
        <div class="c2" style="grid-column:span 2"><label>Tipo de sociedad (como aparece en la carta)</label><input id="rn-sufijo" value="${esc(cc.sufijo)}"></div>
        <div class="c2" style="grid-column:span 2"><label>Dirigida a</label><input id="rn-dest" value="${esc(cc.dest)}"></div>
        <div class="c2" style="grid-column:span 2"><label>Fecha (misma para renuncia y recibo)</label><input id="rn-f1" type="date" value="${w.fecha_baja||today()}"></div>
        ${puedeEditarTrabajador()?`<div class="c2" style="grid-column:span 2"><label style="display:flex;gap:8px;align-items:center"><input id="rn-guardar" type="checkbox" style="width:auto;flex:none"> Guardar «Dirigida a» y «Tipo de sociedad» para las próximas cartas de ${esc(empDefault)}</label></div>`:''}
      </div>
      <p style="margin-top:12px;font-size:12px;color:var(--mut)">${registrada
        ?'El monto es el de la baja registrada. <b>Imprimir no cambia ningún importe</b>; si está mal, '+(corrige?'usa «Corregir importe».':'avisa a administración o a la contadora autorizada para que lo corrija.')
        :'<b>Captura el monto del finiquito</b> (si necesitas calcularlo usa 🧮 Prestaciones). Sólo se usa para imprimir: <b>no se guarda en la ficha</b> y el documento sale marcado como borrador porque la baja no está registrada.'} Las 2 hojas salen con la misma fecha y el monto en letra, listas para imprimir o PDF.</p>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark" onclick="generarRenunciaDoc('${id}',this)">🖨 Generar e imprimir</button>
    </div>`,'md');
}
async function generarRenunciaDoc(id,boton){
  const w=WORKERS.find(x=>x.id===id);
  if(!w){toast('No se encontró al trabajador (recarga la página).','err');return;}
  const codigo=empresaDeTrabajador(w),razon=datosPatron(codigo).razon.toUpperCase();
  const sufijo=$('rn-sufijo').value.trim();
  const dest=$('rn-dest').value.trim();
  const monto=parseFloat($('rn-monto').value);
  const f1=$('rn-f1').value, f2=$('rn-f1').value; // misma fecha para renuncia y recibo
  const cc=cartaCfg(codigo);
  if(!razon){toast(avisoPatron(codigo,['razon']),'err');return;}
  if(!dest){toast('Escribe a quién va dirigida la carta.','err');$('rn-dest').focus();return;}
  if(!monto||monto<=0){toast('Indica el monto del finiquito (usa 🧮 Prestaciones si necesitas calcularlo).','err');return;}
  const registrada=w.estatus==='BAJA';
  if(registrada&&Math.abs(monto-(Number(w.monto_finiquito)||0))>0.004){toast('El monto no es el de la baja registrada. Usa «Corregir importe».','err');return;}
  let aviso='';
  if($('rn-guardar')?.checked&&(dest!==cc.dest||sufijo!==cc.sufijo)){
    const valor=cartaCfgCon(codigo,{dest,sufijo,lugar:cc.lugar}),subir=()=>sb.from('config').upsert({clave:'carta_finiquito',valor,actualizado_por:USER.email}).then(r=>r,e=>({error:e})),
      {error}=await (boton?ocupado(boton,subir):subir());
    if(error)aviso=' '+textoNoGuardado(error,'No se guardaron «Dirigida a» y «Tipo de sociedad»: ','lo de «Dirigida a» y «Tipo de sociedad»');else CFGEMP['carta_finiquito']=valor;
  }
  const nom=esc(fullName(w));
  const html=`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Renuncia y finiquito ${nom}</title>
  <style>body{font-family:'Times New Roman',serif;font-size:13.5px;line-height:1.7;color:#111;margin:0}
  .pg{max-width:700px;margin:0 auto;padding:60px 40px 40px;min-height:88vh;text-align:justify}
  h1{font-size:15px;text-align:center;letter-spacing:1px;margin-bottom:26px}
  .fecha{text-align:right;margin-bottom:26px}
  .firma{margin-top:80px;text-align:center}
  .firma .linea{border-top:1px solid #111;width:330px;margin:0 auto;padding-top:6px}
  .testigos{display:flex;justify-content:space-between;gap:40px;margin-top:70px;text-align:center}
  .testigos div{flex:1}
  .testigos .linea{border-top:1px solid #111;padding-top:6px;font-size:12px}
  @media print{.pg{page-break-after:always;min-height:auto}}
  </style></head><body>
  ${renunciaPagesHTML(w,{razon,sufijo,dest,f1,f2,monto,lugar:cc.lugar}).replaceAll('<div class="pg">','<div class="pg">'+(registrada?'':DOC_BORRADOR))}
  <script>window.onload=()=>window.print()<\/script></body></html>`;
  const win=window.open('','_blank');
  if(!win){toast('Permite ventanas emergentes para generar el documento.','err');return;}
  win.document.write(html);win.document.close();
  closeModal();toast('Renuncia y finiquito generados: guarda como PDF o imprime.'+aviso,aviso?'err':'ok');
}

