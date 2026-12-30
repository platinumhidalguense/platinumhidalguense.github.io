/* ---------- MOVIMIENTOS POR SEMANA (altas, bajas y pendientes de la semana) ---------- */
/* periodicidad (opcional): 'QUINCENAL' resuelve la nómina quincenal documentada del centro (p. ej. ADMON QUINCENAL:
   nómina 23 = 1–15 dic). Sin ella, los centros PLATINUM usan su numeración semanal (semana_base / fecha_inicio). */
/* Lo capturado en el calendario guarda en el motivo su clave interna: no se muestra. El descuento de la nómina es uno solo aunque sean
   varias faltas: se dice cuántas, para poder cotejarlo con NOI y con las actas. */
function movMotivo(d){
  const t=String(d?.motivo||'').replace(/\s*·?\s*CAL:[0-9a-f-]{36}/gi,'').trim(),a=d?.ajustes_semana,n=a?._grupo_calendario?Number(a._calculo_incidencia?.faltas)||0:0;
  return n?`${n} FALTA${n===1?'':'S'}${t?' · '+t.replace(/^AUSENCIAS CALENDARIO\s*·?\s*/i,''):''}`.replace(/ · $/,''):t;
}
function semRange(n,periodicidad){
  const sol=periodicidad==='QUINCENAL'?{semana:n,periodicidad}:{semana:n};
  if(typeof window!=='undefined'&&(window.PLATINUM_PERIODOS?.resolver(OBRA?.id,sol)||window.PLATINUM_PERIODOS?.estricto(OBRA))){const p=window.PLATINUM_PERIODOS.de(OBRA,sol);return[p.desde,p.hasta];}
  if(esClaveQuincenal(Number(n)))throw Error('La quincena '+Number(n)%100+' de 20'+Math.floor(Number(n)/100)+' no está en el calendario de este centro. Agrégala en Recibos PDF y XML → Calendario NOI.');
  // Donde las quincenas ya tienen calendario, un número que no está en él no se cuenta por semanas: la 25 daría siete días de septiembre.
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null;
  if(periodicidad==='QUINCENAL'&&P?.lista?.(OBRA?.id).some(p=>p.periodicidad==='QUINCENAL')){
    // Se dan los números que sí sirven: los descuentos se toman por el número, así que escribir sólo las fechas no basta.
    const q=P.resolver(OBRA.id,{fecha:today(),periodicidad:'QUINCENAL'}),v=q&&P.lista(OBRA.id).filter(p=>p.periodicidad==='QUINCENAL'&&(p.clase||'ORDINARIO')==='ORDINARIO'&&p.hasta<q.desde).sort((a,b)=>b.hasta.localeCompare(a.hasta))[0],f=p=>`${p.semana} (${fmtD(p.desde)} al ${fmtD(p.hasta)})`;
    throw Error('El número '+Number(n)+' no está en el calendario de quincenas de este centro.'+(q?` La quincena de hoy es la ${f(q)}${v?` y la anterior es la ${f(v)}`:''}.`:' Agrega la quincena en Recibos PDF y XML → Calendario NOI.'));
  }
  const a=new Date(semBase()+'T12:00');a.setDate(a.getDate()+(n-1)*7);
  const b=new Date(a);b.setDate(a.getDate()+6);
  return [a.toISOString().slice(0,10),b.toISOString().slice(0,10)];
}
/* Clave del periodo en curso para abrir listas y ventanas: donde todos cobran por quincena y ya tiene número propio (2701 =
   1–15 ene 2027) es la quincena; en los demás centros, la semana. Misma regla que la fotografía del conciliador. */
function semanaVigenteCentro(){return Number(typeof window!=='undefined'&&window.PLATINUM_CONCILIADOR?.semanaFotografia?.())||semObra();}
/* true donde todos los activos cobran por quincena y el centro no elige el periodo de una lista documentada (JIRE). */
function centroSoloQuincenal(){return typeof window!=='undefined'&&window.PLATINUM_CONCILIADOR?.periodicidadCentro?.()==='QUINCENAL'&&!window.PLATINUM_PERIODOS?.estricto(OBRA);}
/* true donde el centro trabaja por quincena, con o sin lista documentada: sus listas dicen «Periodo» y no «Semana». */
function centroPorQuincena(){return typeof window!=='undefined'&&window.PLATINUM_CONCILIADOR?.periodicidadCentro?.()==='QUINCENAL';}
/* Periodicidad elegida en el selector «Periodo» del mismo formulario (<prefijo>-periodo o <prefijo>-per), si existe.
   La fotografía (cc) se guarda con el número de semana aunque sea quincenal: la 40 paga la quincena 24. */
function semPeriodicidad(semId){const x=String(semId||'').replace(/-sem$/,'');if(x==='cc')return undefined;const el=typeof document!=='undefined'?document.getElementById(x+'-periodo')||document.getElementById(x+'-per'):null;return el&&el.value==='QUINCENAL'?'QUINCENAL':undefined;}
/* Junto al número: a qué quincena corresponde una clave quincenal (2701 = nómina quincenal 1 de 2027). */
function semAyuda(semId,n){
  const el=typeof document!=='undefined'?document.getElementById(semId+'-ayuda'):null;if(!el)return;
  const p=esClaveQuincenal(Number(n))?window.PLATINUM_PERIODOS?.resolver(OBRA?.id,{semana:Number(n),periodicidad:'QUINCENAL'}):null;
  el.textContent=p?`Nómina quincenal ${p.numero_noi??Number(n)%100} de ${p.anio}`:'';
}
/* v19: al cambiar el No. de semana en cualquier selector, autollena Del/Al con el
   periodo real de esa semana (según la numeración de la obra actual) y
   opcionalmente refresca la vista previa asociada. */
function semSincroniza(semId,d1Id,d2Id,cb){
  const n=parseInt($(semId).value)||isoWeek();
  let d1='',d2='',falta='';
  try{[d1,d2]=semRange(n,semPeriodicidad(semId));}catch(e){falta=e.message;} // sin fechas documentadas: se vacían, nunca quedan las del periodo anterior
  if($(d1Id))$(d1Id).value=d1;
  if($(d2Id))$(d2Id).value=d2;
  semAyuda(semId,n);if(falta){if($(semId+'-ayuda'))$(semId+'-ayuda').textContent=falta;else toast(falta,'err');}
  if(cb)cb();
}
/* Al cambiar «Periodo» (semanal / quincenal) en un centro PLATINUM con nóminas quincenales documentadas, propone el
   número vigente de esa periodicidad (quincenal: nómina del día; semanal: semana del centro) y sus fechas. */
function periodoSincroniza(x,cb){
  const per=(document.getElementById(x+'-periodo')||document.getElementById(x+'-per'))?.value,sem=document.getElementById(x+'-sem');
  if(sem&&sem.type!=='hidden'&&!window.PLATINUM_PERIODOS?.estricto(OBRA)){
   const hoy=today();
   const q=per==='QUINCENAL'?window.PLATINUM_PERIODOS?.resolver(OBRA?.id,{fecha:hoy,periodicidad:'QUINCENAL'}):null;
   // La fotografía conserva el número de semana mientras la quincena no tenga clave propia: con el 24 el servidor la rechaza.
   if(q)sem.value=String(x==='cc'&&!(q.semana>520)?semObra():q.semana);else if(per==='SEMANAL')sem.value=String(semObra());
   else if(per==='QUINCENAL'&&window.PLATINUM_PERIODOS?.lista(OBRA?.id).some(p=>p.periodicidad==='QUINCENAL'))
    toast('Falta cargar la quincena de hoy en el calendario de este centro. Agrégala en Recibos PDF y XML → Calendario NOI.','err');
   // De «Solo quincenales» a «Todos»: el 24 era la quincena 24, no la semana 24. Un número de semana escrito a mano se conserva.
   else if(per==='TODOS'&&!esClaveQuincenal(Number(sem.value))){
    const p=window.PLATINUM_PERIODOS?.resolver(OBRA?.id,{semana:Number(sem.value),periodicidad:'QUINCENAL'});
    if(p&&p.desde===document.getElementById(x+'-d1')?.value)sem.value=String(semObra());
   }
   semSincroniza(x+'-sem',x+'-d1',x+'-d2');
  }
  if(typeof cb==='function')cb();
}
function compararNumeroTrabajador(a,b){
  const numero=w=>{const s=String(w?.no_trab??'').trim();return /^\d+$/.test(s)&&Number.isSafeInteger(Number(s))?Number(s):Infinity;};
  const na=numero(a),nb=numero(b);
  if(na!==nb)return na<nb?-1:1;
  return fullName(a).localeCompare(fullName(b),'es',{numeric:true,sensitivity:'base'})||String(a?.id||'').localeCompare(String(b?.id||''));
}
/* Incidencias ya aplicadas, no créditos recurrentes. La semana es la del
   registro, no el estatus actual del trabajador ni la fecha de captura. */
function incidenciasMovimientosSemana(n,contratista=''){
  const mapa=new Map(WORKERS.filter(w=>w.obra_id===OBRA.id&&!w.eliminado).map(w=>[w.id,w]));
  return DESC.filter(d=>d.activo===true&&d.recurrente===false&&d.semana==='S'+n&&
    ['FALTA','INCIDENCIA'].includes(d.tipo)&&
    (d.obra_id===OBRA.id||(!d.obra_id&&mapa.has(d.trabajador_id))))
    .map(d=>({d,w:mapa.get(d.trabajador_id)}))
    .filter(({w})=>!contratista||w?.contratista===contratista)
    .sort((a,b)=>compararNumeroTrabajador(a.w||{},b.w||{})||
      String(a.d.created_at||'').localeCompare(String(b.d.created_at||''))||String(a.d.id).localeCompare(String(b.d.id)));
}
function movimientosSemana(n,contratista='',historial=null){
  n=Math.max(1,parseInt(n)||isoWeek());
  const [d1,d2]=semRange(n);
  // Quien lleva días propios en Parámetros de nómina entra y sale en la semana de SU nómina, igual que en la proyección.
  const suyo=w=>{const q=periodoPropioDe(w,'S'+n);return q?[q.desde,q.hasta]:[d1,d2];},enR=(w,f)=>{if(!f)return false;const [a,b]=suyo(w);return f>=a&&f<=b;};
  const propios=(...listas)=>{const g=new Map();for(const w of new Map(listas.flat().map(w=>[w.id,w])).values()){const r=suyo(w);if(r[0]!==d1||r[1]!==d2)g.set(r.join('|'),(g.get(r.join('|'))||0)+1);}
    return [...g].map(([r,k])=>`${k} persona${k===1?' lleva':'s llevan'} su nómina del ${r.split('|').map(fmtD).join(' al ')}`).join('; ');};
  const trabajadores=WORKERS.filter(w=>w.obra_id===OBRA.id&&(!contratista||w.contratista===contratista));
  const incidencias=incidenciasMovimientosSemana(n,contratista);
  /* 2026-12-15: con el historial laboral (Map id → eventos de PLATINUM_IDSE.eventosPersonas, en orden de creación) cada
     alta, baja y reingreso cuenta en la semana de SU fecha efectiva aunque la ficha ya la haya sobrescrito con un ciclo
     posterior (baja → reingreso → otra baja). Sin historial (lectura fallida) se usa sólo la ficha vigente, como antes. */
  if(historial instanceof Map){
    const altas=[],reingresos=[],pend=[],bajas=[];
    for(const w of trabajadores){
      const evs=historial.get(w.id)||[],idx=[];
      evs.forEach((e,i)=>{if(enR(w,e.fecha))idx.push(i);});
      if(!idx.length)continue;
      const ultimo=sub=>{const xs=idx.filter(i=>evs[i].subtipo===sub);return xs.length?xs[xs.length-1]:null;};
      const iRe=ultimo('REINGRESO'),iAl=ultimo('ALTA'),iBa=ultimo('BAJA');
      if(iRe!==null){
        // Quien vuelve a entrar va en reingresos y NUNCA como alta nueva; su baja previa es la anterior al reingreso.
        const previa=evs.slice(0,iRe).filter(e=>e.subtipo==='BAJA').pop();
        reingresos.push({...w,fecha_alta:evs.find(e=>e.subtipo==='ALTA')?.fecha||w.fecha_alta,fecha_reingreso:evs[iRe].fecha,fecha_baja:previa?previa.fecha:null});
      }else if(iAl!==null){
        const x={...w,fecha_alta:evs[iAl].fecha,mov_baja_misma_semana:iBa!==null&&iBa>iAl};
        (w.estatus==='PENDIENTE'?pend:altas).push(x);
      }
      // La baja que un reingreso de la misma semana deja atrás no cuenta (regresó); la posterior al reingreso, sí.
      if(iBa!==null&&!(iRe!==null&&iBa<iRe)){
        const f=evs[iBa].fecha,vigente=w.estatus==='BAJA'&&f===w.fecha_baja,despues=evs.slice(iBa+1).find(e=>e.subtipo==='REINGRESO');
        bajas.push({...w,fecha_baja:f,monto_finiquito:vigente?w.monto_finiquito:null,mov_ciclo_anterior:!vigente,mov_reingreso_posterior:despues?despues.fecha:null});
      }
    }
    for(const xs of [altas,reingresos,pend,bajas])xs.sort(compararNumeroTrabajador);
    return {n,d1,d2,altas,reingresos,pend,bajas,incidencias,propios:propios(altas,reingresos,pend,bajas,incidencias.flatMap(({w})=>w||[])),fuente:'HISTORIAL'};
  }
  /* Sólo ficha vigente. REINGRESOS: quien vuelve a entrar tras una baja. Su fecha_alta es la ORIGINAL (de hace meses), así
     que filtrando solo por fecha_alta no aparecía en ninguna parte. Va en su propio apartado y NUNCA como alta nueva. */
  const reingresos=trabajadores.filter(w=>enR(w,w.fecha_reingreso)).sort(compararNumeroTrabajador);
  const reIds=new Set(reingresos.map(w=>w.id));
  const ingresos=trabajadores.filter(w=>enR(w,w.fecha_alta)&&!reIds.has(w.id));
  const altas=ingresos.filter(w=>w.estatus!=='PENDIENTE').map(w=>({...w,mov_baja_misma_semana:w.estatus==='BAJA'&&enR(w,w.fecha_baja)})).sort(compararNumeroTrabajador); // ACTIVOS y bajas de la misma semana cuentan como alta
  const pend=ingresos.filter(w=>w.estatus==='PENDIENTE').sort(compararNumeroTrabajador);
  const bajas=trabajadores.filter(w=>enR(w,w.fecha_baja)&&!reIds.has(w.id)).sort(compararNumeroTrabajador);
  return {n,d1,d2,altas,reingresos,pend,bajas,incidencias,propios:propios(altas,reingresos,pend,bajas,incidencias.flatMap(({w})=>w||[])),fuente:'FICHA'};
}
/* Historial laboral de las fichas del centro (2026-12-15). Sólo lectura: vista historial_laboral_efectivo en lotes. */
async function movimientosHistorialCentro(obra,turno){
  const X=window.PLATINUM_IDSE,P=window.PLATINUM_PERSONAL;
  if(!X?.leerHistorial||!X?.eventosPersonas||!P)throw Error('No cargó el módulo de historial laboral. Recarga la plataforma.');
  const c=P.contexto(),fichas=WORKERS.filter(w=>w.obra_id===obra.id&&!w.eliminado);
  const filas=await X.leerHistorial(fichas.map(w=>w.id),'movimientos:'+obra.id+':'+turno,(k,t)=>{
    const e=document.getElementById('mov-estado');if(e&&e.dataset.turno===String(turno))e.textContent='Consultando historial laboral (lote '+k+' de '+t+')…';});
  return {obra:obra.id,c,eventos:X.eventosPersonas(filas,fichas),error:null};
}
/* Desde el menú (o el recorrido) se lee el historial cada vez; al cambiar de semana o de contratista dentro de la misma
   ventana se reutiliza (reusar=true). Si la lectura falla se muestra la ficha vigente con un aviso visible. */
function openMovimientos(n,contratista='',reusar=false){
  const obra=OBRA,h=window._MOVHIST,P=window.PLATINUM_PERSONAL;
  if(reusar&&h&&h.obra===obra?.id&&(!P||!h.c||P.vigente(h.c)))return pintarMovimientos(n,contratista,h);
  const t=window._MOVTURNO=(window._MOVTURNO||0)+1;
  window._MOVHIST=null;
  modal(`<div class="m-head"><h2>📅 Movimientos · ${esc(obra.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><p id="mov-estado" role="status" aria-live="polite" data-turno="${t}">Consultando historial laboral del centro…</p></div>`);
  return movimientosHistorialCentro(obra,t).catch(e=>({obra:obra.id,c:P?.contexto?.(),eventos:null,error:(typeof textoError==='function'?textoError(e):e?.message||String(e))})).then(r=>{
    const est=document.getElementById('mov-estado');
    if(window._MOVTURNO!==t||!est||est.dataset.turno!==String(t)||OBRA?.id!==obra.id)return;
    window._MOVHIST=r;pintarMovimientos(n,contratista,r);
  });
}
function pintarMovimientos(n,contratista,hist){
  const disponibles=[...new Set(WORKERS.filter(w=>w.obra_id===OBRA.id&&!w.eliminado).map(w=>w.contratista).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
  if(contratista&&!disponibles.includes(contratista))contratista='';
  const {n:sem,d1,d2,altas,reingresos,pend,bajas,incidencias,propios,fuente}=movimientosSemana(n,contratista,hist?.eventos||null);
  const personasInc=new Set(incidencias.map(({d})=>d.trabajador_id)).size;
  const entradas=altas.length+reingresos.length;
  const porDia={};bajas.forEach(w=>{const k=fmtD(w.fecha_baja);porDia[k]=(porDia[k]||0)+1;});
  const item=(w,extra)=>`<div class="kv"><b>#${w.no_trab??'—'}</b><span>${esc(fullName(w))} · ${esc(w.contratista)}${extra?` · <b>${extra}</b>`:''}</span></div>`;
  window._MOVSEM=sem;window._MOVCONTR=contratista;
  modal(`
    <div class="m-head"><h2>📅 Movimientos · ${esc(OBRA.nombre)}</h2>
      <div style="display:flex;align-items:center;gap:6px;margin-left:8px">
        <button class="btn" style="padding:4px 10px" onclick="openMovimientos(${sem-1},window._MOVCONTR,true)">◀</button>
        <b style="white-space:nowrap">SEMANA ${sem}</b>
        <button class="btn" style="padding:4px 10px" onclick="openMovimientos(${sem+1},window._MOVCONTR,true)">▶</button>
      </div>
      <span style="color:var(--mut);font-size:12px">${fmtD(d1)} – ${fmtD(d2)}${propios?` · ${esc(propios)}`:''}</span>
      <button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      ${fuente==='FICHA'?`<div id="mov-aviso" role="alert" style="border:1px solid var(--red,#dc2626);border-radius:8px;padding:10px 12px;margin-bottom:14px">
        <b>No se pudo consultar el historial laboral${hist?.error?': '+esc(hist.error):''}.</b> Se muestran sólo las fechas vigentes de la ficha: pueden faltar bajas o reingresos de ciclos anteriores (por ejemplo, una baja que después tuvo reingreso y otra baja).
        <button class="btn" type="button" style="margin-left:6px" onclick="openMovimientos(${sem},window._MOVCONTR)">Reintentar</button></div>`:''}
      <div style="display:flex;align-items:end;gap:12px;flex-wrap:wrap;margin-bottom:14px">
        <div style="min-width:min(100%,280px);flex:1 1 280px"><label for="mov-contratista">Contratista de esta obra</label>
          <select id="mov-contratista" onchange="openMovimientos(window._MOVSEM,this.value,true)">
            <option value="">Todos los contratistas</option>
            ${disponibles.map(c=>`<option value="${esc(c)}" ${c===contratista?'selected':''}>${esc(c)}</option>`).join('')}
          </select></div>
        <span class="fhint" style="flex:1 1 260px">${contratista?`Mostrando movimientos e incidencias de <b>${esc(contratista)}</b>.`:'Vista global de la obra; selecciona un contratista para aislar sus movimientos e incidencias.'}</span>
      </div>
      <div class="stats" style="margin-bottom:16px">
        <div class="stat g"><div class="n">+${altas.length}</div><div class="l">Altas nuevas${(function(){const m=altas.filter(x=>x.mov_baja_misma_semana).length;return m?` (${altas.length-m} vigentes + ${m} con baja misma sem.)`:'';})()}</div></div>
        <div class="stat b"><div class="n">+${reingresos.length}</div><div class="l">Reingresos (ya habían trabajado)</div></div>
        <div class="stat r"><div class="n">−${bajas.length}</div><div class="l">Bajas de la semana</div></div>
        <div class="stat a"><div class="n">${pend.length}</div><div class="l">Pendientes (aparte)</div></div>
        <div class="stat b"><div class="n">${entradas-bajas.length>=0?'+':''}${entradas-bajas.length}</div><div class="l">Diferencia neta (altas + reingresos − bajas)</div></div>
        <div class="stat a"><div class="n">${incidencias.length}</div><div class="l">Incidencias aplicadas · ${personasInc} trabajador(es)</div></div>
      </div>
      ${bajas.length?`<div class="sect">Bajas (${bajas.length})${Object.keys(porDia).length>1?` — ${Object.entries(porDia).map(([k,v])=>`${v} el ${k}`).join(', ')}`:''}</div>
        ${bajas.map(w=>item(w,'baja '+fmtD(w.fecha_baja)+(w.monto_finiquito?' · finiquito $'+money(w.monto_finiquito):'')+(w.mov_reingreso_posterior?' · reingresó '+fmtD(w.mov_reingreso_posterior):''))).join('')}`:''}
      ${altas.length?`<div class="sect">Altas nuevas (${altas.length})</div>
        ${altas.map(w=>item(w,fmtD(w.fecha_alta)+(w.mov_baja_misma_semana?' · alta y baja en la misma semana':''))).join('')}`:''}
      ${reingresos.length?`<div class="sect">Reingresos (${reingresos.length}) — ya habían trabajado antes; la antigüedad cuenta desde el reingreso</div>
        ${reingresos.map(w=>item(w,'reingresó '+fmtD(w.fecha_reingreso)+' · alta original '+fmtD(w.fecha_alta)+(w.fecha_baja?' · baja previa '+fmtD(w.fecha_baja):''))).join('')}`:''}
      ${pend.length?`<div class="sect">Pendientes (${pend.length}) — no cuentan como alta hasta activarse</div>
        ${pend.map(w=>item(w,'capturado '+fmtD(w.fecha_alta))).join('')}`:''}
      <section id="mov-incidencias" aria-label="Incidencias aplicadas de la semana">
        <div class="sect">Incidencias aplicadas (${incidencias.length}) · ${personasInc} trabajador(es)</div>
        <p class="fhint" style="margin-bottom:10px">Faltas y otras incidencias registradas en ${typeof periodoBreve==='function'?periodoBreve(sem):'S'+sem}. El importe es el descuento guardado, sin recalcularlo. No incluye créditos recurrentes ni registros cancelados.</p>
        ${incidencias.map(({d,w})=>`<article class="mov-incidencia" style="padding:12px 0;border-bottom:1px solid var(--bd)">
          <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><b>#${esc(w?.no_trab??'—')} · ${esc(w?fullName(w):'Trabajador no disponible; revisar referencia')}</b>
            <span class="badge ${d.tipo==='FALTA'?'a':'b'}">${d.tipo==='FALTA'?'Falta':'Incidencia'}</span>
            <span style="margin-left:auto;white-space:nowrap">Descuento: <b>$${money(Number(d.monto)||0)}</b></span></div>
          <div class="fhint" style="margin:4px 0">${esc(w?.contratista||'Contratista no disponible')} · ${esc(w?.puesto||'Puesto no disponible')}</div>
          <div style="overflow-wrap:anywhere;white-space:pre-wrap">${esc(movMotivo(d)||'Sin detalle registrado')}</div></article>`).join('')||'<div class="fhint">Sin incidencias aplicadas para esta semana y filtro.</div>'}
      </section>
      ${!altas.length&&!reingresos.length&&!bajas.length&&!pend.length&&!incidencias.length?'<div class="empty"><div class="big">📭</div>Sin movimientos ni incidencias en esta semana.</div>':''}
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn dark" ${entradas+bajas.length+pend.length+incidencias.length?'':'disabled'} onclick="exportMovimientos()">⬇ Exportar Excel</button>
      <button class="btn dark" ${entradas+bajas.length+pend.length+incidencias.length?'':'disabled'} onclick="exportMovimientosPDF()">📄 Exportar PDF</button>
    </div>`);
}
/* Eventos del historial ya leído para la ventana abierta (mismo centro y contexto); null = sólo ficha vigente. */
function movimientosHistorialVigente(){
  const h=window._MOVHIST,P=window.PLATINUM_PERSONAL;
  return h&&h.eventos instanceof Map&&h.obra===OBRA?.id&&(!P||!h.c||P.vigente(h.c))?h.eventos:null;
}
function exportMovimientos(){
  const contratista=window._MOVCONTR||'';
  const {n,d1,d2,altas,reingresos,pend,bajas,incidencias=[],propios}=movimientosSemana(window._MOVSEM||isoWeek(),contratista,movimientosHistorialVigente());
  const rows=[],styles=[];
  rows.push([`MOVIMIENTOS DE PERSONAL — SEMANA ${n} (${rangoTexto(d1,d2)}) — ${OBRA.nombre}${contratista?' — CONTRATISTA: '+contratista:''}${propios?` — ${propios.toUpperCase()}`:''}`]); styles.push(ST.title);
  rows.push(['MOVIMIENTO','NO. TRAB.','NOMBRE COMPLETO','CONTRATISTA','PUESTO','FECHA','ESTATUS ACTUAL','FINIQUITO']); styles.push(ST.head);
  const rA=[ST.cellC,ST.cellC,ST.cell,ST.cellC,ST.cell,ST.cellC,ST.cellC,ST.money];
  const rB=[ST.fin,ST.fin,ST.fin,ST.fin,ST.fin,ST.fin,ST.fin,ST.finMoney];
  altas.forEach(w=>{rows.push(['ALTA',w.no_trab??'',fullName(w),w.contratista,puestoNombre(w),fmtD(w.fecha_alta),w.estatus,'']);styles.push(rA);});
  reingresos.forEach(w=>{rows.push(['REINGRESO',w.no_trab??'',fullName(w),w.contratista,puestoNombre(w),fmtD(w.fecha_reingreso),w.estatus,'']);styles.push(rA);});
  pend.forEach(w=>{rows.push(['PENDIENTE',w.no_trab??'',fullName(w),w.contratista,puestoNombre(w),fmtD(w.fecha_alta),w.estatus,'']);styles.push(rA);});
  bajas.forEach(w=>{rows.push(['BAJA',w.no_trab??'',fullName(w),w.contratista,puestoNombre(w),fmtD(w.fecha_baja),w.estatus,Number(w.monto_finiquito)||'']);styles.push(rB);});
  const neto=altas.length+reingresos.length-bajas.length;
  rows.push([`TOTALES: ${altas.length} ALTAS NUEVAS · ${reingresos.length} REINGRESOS · ${bajas.length} BAJAS · ${pend.length} PENDIENTES (APARTE) · NETO ${neto>=0?'+':''}${neto}`]); styles.push(ST.total);
  const ws=buildSheet(rows,styles,[13,10,36,15,24,12,15,12],[{s:{r:0,c:0},e:{r:0,c:7}},{s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:7}}],[{hpt:26},{hpt:24}]);
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,`MOVIMIENTOS S${n}`);
  if(incidencias.length){
    // La misma lista y los mismos importes que el PDF.
    const ri=[[`INCIDENCIAS APLICADAS — SEMANA ${n} (${rangoTexto(d1,d2)}) — ${OBRA.nombre}${contratista?' — CONTRATISTA: '+contratista:''}${propios?` — ${propios.toUpperCase()}`:''}`],['NO. TRAB.','NOMBRE COMPLETO','CONTRATISTA','PUESTO','TIPO','DETALLE','DESCUENTO']],si=[ST.title,ST.head];
    incidencias.forEach(({d,w})=>{ri.push([w?.no_trab??'',w?fullName(w):'TRABAJADOR NO DISPONIBLE',w?.contratista||'',w?puestoNombre(w):'',d.tipo==='FALTA'?'FALTA':'INCIDENCIA',movMotivo(d)||'SIN DETALLE REGISTRADO',Number(d.monto)||0]);si.push([ST.cellC,ST.cell,ST.cellC,ST.cell,ST.cellC,ST.cell,ST.money]);});
    XLSX.utils.book_append_sheet(wb,buildSheet(ri,si,[10,36,15,24,13,44,14],[{s:{r:0,c:0},e:{r:0,c:6}}],[{hpt:26},{hpt:24}]),`INCIDENCIAS S${n}`);
  }
  dl(wb,`MOVIMIENTOS_SEMANA${n}_${OBRA.nombre.slice(0,16).replace(/\s+/g,'_')}${contratista?'_'+contratista.slice(0,24).replace(/[^A-ZÑ0-9]+/gi,'_'):''}.xlsx`);
  toast('Excel de movimientos generado.','ok');
}
function movimientosPDFHTML(mov,contratista=''){
  const {n,d1,d2,altas,reingresos,pend,bajas,incidencias=[],propios}=mov;
  const codigo=empresaDeObra(OBRA),empresa=CFGEMP['empresa_'+codigo]||{};
  const razon=empresa.razon||razonSocialEmpresa(codigo);
  const secciones=[['ALTAS NUEVAS',altas,'fecha_alta'],['REINGRESOS',reingresos,'fecha_reingreso'],
    ['BAJAS',bajas,'fecha_baja'],['PENDIENTES DE ALTA',pend,'fecha_alta']];
  const filas=secciones.filter(([,gente])=>gente.length).map(([titulo,gente,fecha])=>
    `<tr class="grupo"><td colspan="6">${titulo} · ${gente.length}</td></tr>`+
    gente.map(w=>`<tr><td class="numero">${esc(w.no_trab??'—')}</td><td class="nombre">${esc(fullName(w))}</td>`+
      `<td>${esc(puestoNombre(w)||'—')}</td><td>${esc(w.contratista||'—')}</td><td>${esc(cuadNombre(w)||'—')}</td><td class="fecha">${esc(fmtD(w[fecha]))}</td></tr>`).join('')).join('');
  const neto=altas.length+reingresos.length-bajas.length;
  const membrete=`<tr><td class="membrete" colspan="6"><div class="membrete-box"><img src="${logoEmpresa(codigo)}" alt="${esc(codigo)}"><div class="empresa"><b>${esc(razon)}</b><br>RFC ${esc(empresa.rfc||'—')}<br>${esc(empresa.domicilio||'')}</div></div></td></tr>`;
  const contexto=`<tr><td class="contexto" colspan="6"><b>Centro:</b> ${esc(OBRA.nombre)} &nbsp; <b>Periodo:</b> ${esc(fmtD(d1))} al ${esc(fmtD(d2))}${propios?` (${esc(propios)})`:''}${contratista?` &nbsp; <b>Contratista:</b> ${esc(contratista)}`:''}</td></tr>`;
  const tablaIncidencias=incidencias.length?`<section class="incidencias-seccion"><table class="incidencias-tabla">
    <colgroup><col style="width:8%"><col style="width:28%"><col style="width:14%"><col style="width:12%"><col style="width:25%"><col style="width:13%"></colgroup>
    <thead>${membrete}<tr><td class="titulo" colspan="6">INCIDENCIAS APLICADAS · SEMANA ${esc(n)}</td></tr>${contexto}
      <tr><td class="resumen" colspan="6">${incidencias.length} registro(s) · ${new Set(incidencias.map(({d})=>d.trabajador_id)).size} trabajador(es) · Descuentos registrados, sin recalcular.</td></tr>
      <tr class="columnas"><th>NO.</th><th>NOMBRE / PUESTO</th><th>CONTRATISTA</th><th>TIPO</th><th>DETALLE</th><th>DESCUENTO</th></tr></thead>
    <tbody>${incidencias.map(({d,w})=>`<tr><td class="numero">${esc(w?.no_trab??'—')}</td>
      <td><div class="nombre">${esc(w?fullName(w):'Trabajador no disponible; revisar referencia')}</div><div class="puesto">${esc((w?puestoNombre(w):'')||'—')}</div></td>
      <td>${esc(w?.contratista||'—')}</td><td>${d.tipo==='FALTA'?'Falta':'Incidencia'}</td>
      <td class="detalle">${esc(movMotivo(d)||'Sin detalle registrado')}</td><td class="importe">$${money(Number(d.monto)||0)}</td></tr>`).join('')}</tbody></table></section>`:'';
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Movimientos semana ${n} · ${esc(OBRA.nombre)}</title>
  <style>
  @page{size:letter portrait;margin:12mm 11mm 12mm}*{box-sizing:border-box}
  body{margin:0;color:#172033;font-family:Arial,Helvetica,sans-serif;font-size:9pt}
  .accion{position:fixed;top:12px;right:12px;background:#193659;color:#fff;border:0;border-radius:5px;padding:9px 14px;font-weight:bold;cursor:pointer}
  table{width:100%;border-collapse:collapse;table-layout:fixed}
  thead{display:table-header-group;break-inside:avoid;page-break-inside:avoid}tr{break-inside:avoid;page-break-inside:avoid}
  .membrete{border-bottom:2px solid #193659;padding-bottom:4mm}
  .membrete-box{display:flex;align-items:center;gap:6mm;min-height:20mm}
  .membrete img{width:29mm;height:17mm;object-fit:contain}
  .empresa{flex:1;min-width:0;text-align:right;font-size:7.5pt;line-height:1.3;overflow-wrap:anywhere}
  .empresa b{font-size:10pt;color:#193659}
  .titulo{font-size:13pt;font-weight:bold;color:#193659;text-align:center;padding:5mm 0 2mm}
  .contexto{font-size:8.5pt;line-height:1.5;padding-bottom:3mm}
  .contexto b{color:#193659}.resumen{font-size:8pt;color:#475569;padding-bottom:3mm}
  .columnas th{background:#193659;color:#fff;text-align:left;font-size:7.5pt;padding:2.3mm 1.5mm}
  .columnas th:first-child,.columnas th:last-child{text-align:center}
  tbody td{border-bottom:1px solid #dbe3ec;padding:2.2mm 1.5mm;vertical-align:top;overflow-wrap:anywhere;line-height:1.25}
  tbody .grupo td{background:#e9eff7;color:#193659;font-weight:bold;padding:2.4mm 1.5mm;break-after:avoid;page-break-after:avoid}
  .numero,.fecha{text-align:center;white-space:nowrap}.nombre{font-weight:bold}
  .puesto{font-size:7.5pt;color:#475569;margin-top:1mm}.detalle{white-space:pre-wrap}.importe{text-align:right;white-space:nowrap}
  .incidencias-seccion{break-before:page;page-break-before:always}
  .vacio{text-align:center;color:#64748b;padding:10mm}
  @media print{.accion{display:none}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body><button class="accion" onclick="window.print()">Imprimir / Guardar PDF</button>${filas||!incidencias.length?`<table class="movimientos-tabla">
  <colgroup><col style="width:8%"><col style="width:29%"><col style="width:20%"><col style="width:15%"><col style="width:18%"><col style="width:10%"></colgroup>
  <thead>${membrete}
  <tr><td class="titulo" colspan="6">MOVIMIENTOS DE PERSONAL · SEMANA ${esc(n)}</td></tr>
  ${contexto}
  <tr><td class="resumen" colspan="6">${altas.length} altas · ${reingresos.length} reingresos · ${bajas.length} bajas · ${pend.length} pendientes · Variación neta ${neto>=0?'+':''}${neto} · ${incidencias.length} incidencias</td></tr>
  <tr class="columnas"><th>NO.</th><th>NOMBRE COMPLETO</th><th>PUESTO</th><th>CONTRATISTA</th><th>CUADRILLA</th><th>FECHA</th></tr></thead>
  <tbody>${filas||'<tr><td class="vacio" colspan="6">Sin movimientos en esta semana.</td></tr>'}</tbody></table>`:''}${tablaIncidencias}${!filas&&incidencias.length?'<style>.incidencias-seccion{break-before:auto;page-break-before:auto}</style>':''}
  <script>window.onload=()=>setTimeout(()=>window.print(),450)<\/script></body></html>`;
}
function exportMovimientosPDF(){
  const contratista=window._MOVCONTR||'';
  const mov=movimientosSemana(window._MOVSEM||isoWeek(),contratista,movimientosHistorialVigente());
  if(!mov.altas.length&&!mov.reingresos.length&&!mov.bajas.length&&!mov.pend.length&&!mov.incidencias?.length){
    toast('No hay movimientos ni incidencias para exportar en esta semana.','err');return;
  }
  const win=window.open('','_blank');
  if(!win){toast('Permite ventanas emergentes para generar el PDF.','err');return;}
  win.document.write(movimientosPDFHTML(mov,contratista));win.document.close();
  toast('Reporte listo en hoja carta vertical. Elige “Guardar como PDF” en la impresión.','ok');
}
/* ---------- v36: ALTAS POR SEMANA (general, todas las semanas, por obra) ----------
   Como el de movimientos pero completo: todas las altas agrupadas por semana de
   ingreso (calculada con la fecha de inicio de cada obra, nunca negativa), con
   una sección por obra. Trae a todos los no-eliminados de todas las obras. */
async function openAltasSemana(){
  window._ALTASX=[];
  const empresa=EMPRESA_ACTIVA,obra=OBRA?.id,usuario=USER?.id;
  modal(`
    <div class="m-head"><h2>📆 Altas por semana (Excel)</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px;font-size:12.5px">Exporta las <b>altas</b> agrupadas por <b>semana de ingreso</b> (una sección por obra), según la fecha de alta de la ficha y el estatus que elijas abajo. <b>No incluye reingresos</b>: esos están en «Movimientos de la semana» y «Personal por semana». La semana se calcula con la fecha de inicio de cada obra, así que nunca sale negativa.</p>
      <p id="ax-estado" role="status">Verificando el padrón de esta empresa…</p>
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px">
        <div><label>Obra</label>
          <select id="ax-obra">
            <option value="">Todas las obras de esta empresa</option>
            ${OBRAS.filter(o=>empresaDeObra(o)===EMPRESA_ACTIVA).map(o=>`<option value="${o.id}">${esc(o.nombre)}</option>`).join('')}
          </select></div>
        <div><label>Incluir</label>
          <select id="ax-est">
            <option value="ACT">Solo activos</option>
            <option value="TODOS">Activos, pendientes y bajas</option>
          </select></div>
      </div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn" type="button" id="ax-reintentar" hidden>Reintentar lectura</button>
      <button class="btn dark" type="button" id="ax-exportar" onclick="exportAltasSemana()" disabled>⬇ Generar Excel</button>
    </div>`,'md');
  const estado=$('ax-estado'),exportar=$('ax-exportar'),reintentar=$('ax-reintentar');
  const cargar=async()=>{
    reintentar.hidden=true;exportar.disabled=true;estado.textContent='Verificando el padrón de esta empresa…';
    try{
      const {data,error}=await leerPorEmpresa('trabajadores','id,obra_id,no_trab,nombres,primer_apellido,segundo_apellido,contratista,puesto,fecha_alta,semana_ingreso,estatus',q=>q.eq('eliminado',false));
      if($('ax-estado')!==estado||EMPRESA_ACTIVA!==empresa||USER?.id!==usuario||OBRA?.id!==obra)return;
      if(error||!Array.isArray(data))throw Error(error?.message||'Respuesta incompleta.');
      // Los centros con calendario de NOI necesitan el suyo para saber la semana de cada alta, aunque no se hayan abierto.
      for(const o of OBRAS.filter(o=>empresaDeObra(o)===empresa&&o.tipo!=='OFICINA'&&window.PLATINUM_PERIODOS?.estricto(o)))await window.PLATINUM_PERIODOS.cargar(o.id);
      if($('ax-estado')!==estado||EMPRESA_ACTIVA!==empresa||OBRA?.id!==obra)return;
      window._ALTASX=data;exportar.disabled=!data.length;
      estado.textContent=data.length?'Padrón verificado. Elige los filtros para exportar.':'Sin trabajadores en el alcance de la empresa.';
    }catch(e){if($('ax-estado')===estado){estado.textContent='Lectura pendiente: '+(typeof textoError==='function'?textoError(e):e.message);reintentar.hidden=false;}}
  };
  reintentar.onclick=cargar;
  await cargar();
}
function exportAltasSemana(){
  const tw=window._ALTASX||[], oid=$('ax-obra').value, est=$('ax-est').value;
  let base=tw.filter(w=>w.fecha_alta);
  const sinFecha=tw.filter(w=>!w.fecha_alta&&(!oid||w.obra_id===oid)&&(est!=='ACT'||w.estatus==='ACTIVO')).length;
  if(oid)base=base.filter(w=>w.obra_id===oid);
  if(est==='ACT')base=base.filter(w=>w.estatus==='ACTIVO');
  if(!base.length){toast('No hay altas con ese filtro.','err');return;}
  const obras=oid?OBRAS.filter(o=>o.id===oid):OBRAS.filter(o=>base.some(w=>w.obra_id===o.id));
  const rows=[],styles=[];
  rows.push([`ALTAS POR SEMANA DE INGRESO — ${oid?(OBRAS.find(o=>o.id===oid)||{}).nombre:'TODAS LAS OBRAS'} — ${new Date().toLocaleDateString('es-MX')}`]); styles.push(ST.title);
  rows.push(['NO.','NOMBRE COMPLETO','CONTRATISTA','PUESTO','FECHA ALTA','ESTATUS']); styles.push(ST.head);
  const merges=[{s:{r:0,c:0},e:{r:0,c:5}}];
  const sec=(t,st)=>{merges.push({s:{r:rows.length,c:0},e:{r:rows.length,c:5}});rows.push([t]);styles.push(st);};
  let total=0;
  obras.forEach(o=>{
    const gente=base.filter(w=>w.obra_id===o.id);
    if(!gente.length)return;
    sec(`■  OBRA: ${o.nombre}  —  ${gente.length} alta(s)`, ST.title);
    const porSem={};gente.forEach(w=>{const s=rdSemDe(o,w)??0;(porSem[s]=porSem[s]||[]).push(w);});
    Object.keys(porSem).map(Number).sort((a,b)=>a-b).forEach(s=>{
      const g=porSem[s].sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9));
      sec(`◆  SEMANA ${s}  —  ${g.length} alta(s)`, ST.sect);
      g.forEach(w=>{
        total++;
        rows.push([w.no_trab??'',fullName(w),w.contratista||'',puestoNombre(w)||'',fmtD(w.fecha_alta),w.estatus]);
        styles.push([ST.cellC,ST.cell,ST.cell,ST.cell,ST.cellC,ST.cellC]);
      });
    });
  });
  merges.push({s:{r:rows.length,c:0},e:{r:rows.length,c:5}});
  rows.push([`TOTAL: ${total} alta(s)`]); styles.push(ST.total);
  const ws=buildSheet(rows,styles,[8,34,18,22,13,12],merges,[{hpt:26},{hpt:24}]);
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:1,c:0},e:{r:1,c:5}})};
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,'ALTAS POR SEMANA');
  dl(wb,`ALTAS_POR_SEMANA_${today()}.xlsx`);
  closeModal();
  toast(`Excel generado: ${total} altas por semana.${sinFecha?` ${sinFecha} ficha(s) sin fecha de alta no aparecen: captúrales la fecha.`:''}`,'ok');
}

/* ---------- CORREOS CREADOS (AtomicMail) ---------- */
function normCorreo(s){return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/ñ/g,'n').replace(/[^a-z0-9]/g,'');}
function correoCfg(){const c=CFGEMP['correo_auto']||{};return {dom:c.dominio||'atomicmail.io'};}
function crearCorreo(){
  const nom=$('f-nombres').value.trim(), pa=$('f-primer_apellido').value.trim();
  if(!nom||!pa){toast('Primero captura el nombre y el primer apellido.','err');return;}
  const {dom}=correoCfg();
  const base=normCorreo(nom.split(/\s+/)[0])+'.'+normCorreo(pa);
  const usados=new Set(WORKERS.map(x=>String(x.correo||'').toLowerCase()));
  let correo=base+'@'+dom, i=2;
  while(usados.has(correo)){correo=base+i+'@'+dom;i++;}
  $('f-correo').value=correo;
  if(navigator.clipboard)navigator.clipboard.writeText(correo).catch(()=>{});
  $('h-correo').innerHTML=`<b>${esc(correo)}</b> — dirección preparada. Configura una contraseña única directamente en AtomicMail; la plataforma no la almacena ni la exporta. Después guarda el alta.`;
  window.open('https://atomicmail.io/app/auth/sign-up','_blank','noopener,noreferrer');
  // El mismo nombre puede existir en otro centro: se avisa antes de crear la cuenta en el proveedor.
  sb.from('trabajadores').select('id').ilike('correo',correo).limit(1).then(({data})=>{
    if(data?.length&&$('f-correo')?.value===correo){$('h-correo').innerHTML=`<b style="color:var(--red)">${esc(correo)} ya lo tiene otra persona en otro centro.</b> Agrega un número antes de la arroba y usa esa dirección.`;toast('Ese correo ya lo tiene otra persona en otro centro. Agrégale un número.','err');}
  },()=>{});
  toast('Dirección generada. Completa el registro con una contraseña única en AtomicMail.','ok');
}
async function openCorreos(){
  window._MAILS=[];
  const {dom}=correoCfg();
  const obra=OBRA?.id,empresa=EMPRESA_ACTIVA,uid=USER?.id,turno=NAV_MENU_ACCION;
  const {data,error}=await leerPorEmpresa('trabajadores','id,primer_apellido,segundo_apellido,nombres,correo,obra_id,estatus',q=>q.ilike('correo','%@'+dom).order('primer_apellido'));
  if(OBRA?.id!==obra||EMPRESA_ACTIVA!==empresa||USER?.id!==uid||NAV_MENU_ACCION!==turno)return;
  if(error){toast('Error: '+error.message,'err');return;}
  window._MAILS=(data||[]);
  const obraN=id=>{const o=OBRAS.find(x=>x.id===id);return o?o.nombre:'';};
  modal(`
    <div class="m-head"><h2>✉ Correos creados (${dom})</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div style="background:var(--blue-bg);border-radius:8px;padding:10px 14px;margin-bottom:14px;font-size:13px;display:flex;align-items:center;gap:10px">
        <span>Directorio de cuentas. Las contraseñas se administran directamente con el proveedor y no se muestran ni exportan.</span>
        <span style="margin-left:auto;color:var(--mut);font-size:11.5px">${window._MAILS.length} correos</span>
      </div>
      ${window._MAILS.length?`
      <div class="imp-row head" style="grid-template-columns:1.6fr 1.4fr 1fr .5fr"><span>Trabajador</span><span>Correo</span><span>Obra</span><span></span></div>
      ${window._MAILS.map((m,i)=>`<div class="imp-row" style="grid-template-columns:1.6fr 1.4fr 1fr .5fr">
        <span><b>${esc([m.primer_apellido,m.segundo_apellido,m.nombres].filter(Boolean).join(' '))}</b> <span class="badge ${m.estatus}" style="font-size:9.5px">${m.estatus}</span></span>
        <span>${esc(m.correo)}</span>
        <span style="color:var(--mut);font-size:11.5px">${esc(obraN(m.obra_id))}</span>
        <span><button class="btn" style="padding:3px 10px;font-size:11.5px" onclick="copyTxt(window._MAILS[${i}].correo)">Copiar</button></span>
      </div>`).join('')}`
      :'<div class="empty">Aún no hay correos del dominio registrados. Usa el botón ✉ CREAR CORREO al capturar un trabajador.</div>'}
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn dark" ${window._MAILS.length?'':'disabled'} onclick="exportCorreos()">⬇ Exportar Excel</button>
    </div>`,'lg');
}
function copyTxt(t){if(navigator.clipboard)navigator.clipboard.writeText(t).then(()=>toast('Copiado: '+t,'ok')).catch(()=>toast('No se pudo copiar.','err'));}
function exportCorreos(){
  const obraN=id=>{const o=OBRAS.find(x=>x.id===id);return o?o.nombre:'';};
  const rows=[],styles=[];
  rows.push([`CORREOS CREADOS — ${new Date().toLocaleDateString('es-MX')}`]); styles.push(ST.title);
  rows.push(['NOMBRE COMPLETO','CORREO','OBRA','ESTATUS']); styles.push(ST.head);
  window._MAILS.forEach(m=>{rows.push([[m.primer_apellido,m.segundo_apellido,m.nombres].filter(Boolean).join(' '),m.correo,obraN(m.obra_id),m.estatus]);
    styles.push([ST.cell,ST.cell,ST.cell,ST.cellC]);});
  const ws=buildSheet(rows,styles,[36,34,30,12],[{s:{r:0,c:0},e:{r:0,c:3}}],[{hpt:26},{hpt:24}]);
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,'CORREOS CREADOS');
  wb.__auditObraIds=[...new Set(window._MAILS.map(m=>m.obra_id).filter(Boolean))];
  dl(wb,`CORREOS_CREADOS_${today()}.xlsx`);
  toast('Excel de correos generado.','ok');
}

