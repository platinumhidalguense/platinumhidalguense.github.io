/* ---------- BLOQUES Y REUNIONES DE ENTREGA (v78) ----------------------
   Un bloque agrupa los cheques vigentes de una obra y semana. Supabase lo
   crea al expedir el primer cheque y conserva la hora real. Las reuniones
   toman una fotografía de los cheques incluidos para marcarlos uno a uno. */
// Misma regla que aplica el servidor: quien sólo consulta ve fechas y reuniones, pero no llena formularios que se rechazarán al final.
const rePuedeEscribir=()=>typeof puedeEditarTrabajador!=='function'||puedeEditarTrabajador();
function bloquesDatos(){
  const porSem=new Map();
  (CHEQUES||[]).forEach(c=>{
    if(c.eliminado)return;
    if(String(c.estatus||'').toUpperCase()==='CANCELADO')return;
    const sem=normSem(c.semana); if(!sem)return;
    if(!porSem.has(sem))porSem.set(sem,{sem,cuantos:0,monto:0,pendientes:0,expedidos:0,entregados:0,finiquitos:0,contr:new Map()});
    const b=porSem.get(sem), imp=Number(c.importe)||0, est=String(c.estatus||'').toUpperCase();
    b.cuantos++; b.monto+=imp;
    if(est==='PENDIENTE')b.pendientes++; else if(est==='EXPEDIDO')b.expedidos++; else if(est==='ENTREGADO')b.entregados++;
    if(String(c.tipo_pago||'').toUpperCase()==='FINIQUITO')b.finiquitos++;
    const k=String(c.contratista||'').trim()||'(sin contratista)';
    const x=b.contr.get(k)||{contratista:k,cuantos:0,monto:0};
    x.cuantos++; x.monto+=imp; b.contr.set(k,x);
  });
  // Semanas con registro pero sin cheques vigentes: también se muestran.
  (BLOQUES||[]).forEach(r=>{const sem=String(r.semana);
    if(!porSem.has(sem))porSem.set(sem,{sem,cuantos:0,monto:0,pendientes:0,expedidos:0,entregados:0,finiquitos:0,contr:new Map()});});
  return [...porSem.values()].map(b=>{
    const reg=(BLOQUES||[]).find(r=>String(r.semana)===b.sem)||null;
    return {...b, reg, desglose:[...b.contr.values()].sort((x,y)=>y.monto-x.monto)};
  }).sort((a,b)=>Number(b.sem)-Number(a.sem));
}
function openBloques(){
  modal(`
    <div class="m-head"><h2>📦 Cheques por semana · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="btn dark" onclick="openReunionesEntrega()">🤝 Reuniones de entrega</button><button class="btn" onclick="openChequerasFisicas()">📚 Chequeras físicas de 50</button></div>
      <p style="color:var(--mut);font-size:12.5px;margin-bottom:12px">El sistema registra la semana <b>automáticamente al expedir su primer cheque</b> en cada centro, conservando fecha y hora. Los importes siempre se calculan desde los cheques vigentes. Usa “Reuniones de entrega” para elegir una o varias semanas y confirmar cada entrega física.</p>
      <div id="bq-out"></div>
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  bqPinta();
}
/* «Semana 37», o «NOI 1» donde se paga por quincena: la clave 2701 no se muestra. */
function bqPeriodo(s){
  const b=typeof periodoBreve==='function'?periodoBreve(s,OBRA?.id):'S'+s;
  return b==='S'+s?'Semana '+s:b;
}
function bqPinta(){
  const out=$('bq-out'); if(!out)return;
  const bs=bloquesDatos();
  if(!bs.length){out.innerHTML='<div class="empty"><div class="big">📦</div>Todavía no hay cheques capturados en esta obra.</div>';return;}
  out.innerHTML=bs.map(b=>{
    const r=b.reg;
    return `<div class="card-bq" style="background:var(--card);border:1px solid var(--border);border-radius:10px;padding:14px 16px;margin-bottom:12px">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px">
        <b style="font-size:16px">${esc(bqPeriodo(b.sem))}</b>
        ${r?'':'<span class="badge PENDIENTE" style="font-size:9.5px">SIN FECHAS</span>'}
        <span style="margin-left:auto">
          ${rePuedeEscribir()?`<button class="btn" style="padding:3px 12px;font-size:12px" onclick="openBloqueFechas('${b.sem}')">${r?'✎ Editar fechas':'📅 Capturar fechas'}</button>`:''}
        </span>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">
        <div class="stat"><div class="n">${b.cuantos}</div><div class="l">Cheques</div></div>
        <div class="stat g"><div class="n">$${money(b.monto)}</div><div class="l">Monto de la semana</div></div>
        <div class="stat r"><div class="n">${b.pendientes}</div><div class="l">Sin expedir</div></div>
        <div class="stat a"><div class="n">${b.expedidos}</div><div class="l">Expedidos por entregar</div></div>
        <div class="stat b"><div class="n">${b.entregados}</div><div class="l">Entregados</div></div>
        ${b.finiquitos?`<div class="stat r"><div class="n">${b.finiquitos}</div><div class="l">Finiquitos</div></div>`:''}
      </div>
      <div class="kv"><b>Creado</b><span>${r&&r.fecha_creacion?fmtD(r.fecha_creacion):'<span style="color:var(--mut)">sin capturar</span>'}</span></div>
      ${r&&r.generado_en?`<div class="kv"><b>Detectado por el sistema</b><span>${new Date(r.generado_en).toLocaleString('es-MX')} · ${esc(r.origen_generacion||'AUTOMATICO')}</span></div>`:''}
      <div class="kv"><b>Entrega programada</b><span>${r&&r.fecha_entrega?fmtD(r.fecha_entrega):'<span style="color:var(--mut)">sin programar</span>'}</span></div>
      ${r&&r.notas?`<div class="kv"><b>Notas</b><span>${esc(r.notas)}</span></div>`:''}
      <div class="sect" style="margin-top:10px">Desglose por contratista</div>
      ${b.desglose.length?`<table class="tb"><thead><tr><th>Contratista</th><th style="text-align:right">Cheques</th><th style="text-align:right">Monto</th></tr></thead><tbody>
        ${b.desglose.map(d=>`<tr><td><b>${esc(d.contratista)}</b></td><td style="text-align:right">${d.cuantos}</td><td style="text-align:right">$${money(d.monto)}</td></tr>`).join('')}
      </tbody></table>`:'<div class="kv"><b>—</b><span>Sin cheques vigentes en esta semana.</span></div>'}
    </div>`;
  }).join('');
}
const bqVer=r=>({f1:String(r.fecha_creacion||'').slice(0,10),f2:String(r.fecha_entrega||'').slice(0,10),notas:r.notas||''});
function openBloqueFechas(sem){
  const r=(BLOQUES||[]).find(x=>String(x.semana)===String(sem))||{};
  // Lo que se vio al abrir: si otra persona lo cambia mientras tanto, se avisa en vez de encimarlo.
  window._BQ={obra:OBRA.id,semana:Number(normSem(sem)),reg:r.id?r:null,op:nuevaOperacion()};
  modal2(`
    <div class="m-head"><h2>📅 Entrega · ${esc(bqPeriodo(sem))}</h2><button class="x" onclick="closeModal2()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);font-size:12.5px;margin-bottom:12px">Solo las fechas y las notas: las cantidades y los montos salen de los cheques y no se capturan.</p>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div><label>Fecha de creación</label><input id="bq-f1" type="date" value="${r.fecha_creacion?String(r.fecha_creacion).slice(0,10):today()}"></div>
        <div><label>Entrega programada</label><input id="bq-f2" type="date" value="${r.fecha_entrega?String(r.fecha_entrega).slice(0,10):''}"></div>
      </div>
      <div class="fld" style="margin-top:10px"><label>Notas (opcional)</label><input id="bq-notas" value="${esc(r.notas||'')}" placeholder="Referencia o comentario"></div>
      <p id="bq-otro" role="alert" style="color:var(--red);font-size:12.5px;margin-top:10px"></p>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal2()">Cancelar</button>
      ${r.id?`<button class="btn danger" onclick="bqBorrar(this)">Limpiar datos manuales</button>`:''}
      <button class="btn dark" onclick="bqGuardar(this)">Guardar</button>
    </div>`,'sm');
}
/* Muestra lo que guardó la otra persona: lo que aquí no se había tocado toma su valor y lo escrito se conserva.
   Volver a guardar ya es una decisión hecha con los dos datos a la vista. */
function bqAjeno(x,actual){
  const antes=bqVer(x.reg||{}),ahora=bqVer(actual),f=v=>v?fmtD(v):'sin fecha';
  [['bq-f1','f1'],['bq-f2','f2'],['bq-notas','notas']].forEach(([id,k])=>{if($(id).value.trim()===antes[k]||(!x.reg&&k==='f1'))$(id).value=ahora[k];});
  x.reg=actual;BLOQUES=[...(BLOQUES||[]).filter(b=>b.id!==actual.id&&Number(b.semana)!==x.semana),actual];bqPinta();
  $('bq-otro').textContent=`Otra persona guardó esta semana mientras la tenías abierta: creación ${f(ahora.f1)}, entrega ${f(ahora.f2)}, notas ${ahora.notas?`«${ahora.notas}»`:'vacías'}. Todavía no se guarda lo tuyo: revisa y presiona Guardar para dejar lo que ves aquí.`;
}
async function bqAplicar(boton,cambio,listo){
  const x=window._BQ;if(!x||x.obra!==OBRA?.id)return;
  await ocupado(boton,async()=>{
    markWrite();const que='las fechas';
    let r=x.reg?await guardarCambio('bloques_cheques',x.reg.id,{...cambio,updated_at:new Date().toISOString()},x.reg.updated_at,{que,filtro:q=>q.eq('obra_id',x.obra)})
      :await guardarNuevo('bloques_cheques',{obra_id:x.obra,semana:x.semana,...cambio,updated_at:new Date().toISOString(),creado_por:USER.email},x.op,{que});
    // La semana se registró por otro lado mientras se capturaba (al expedir su primer cheque, u otra persona).
    if(r.error?.code==='23505'){
      const l=await sb.from('bloques_cheques').select('*').eq('obra_id',x.obra).eq('semana',x.semana).maybeSingle();
      if(l.data)r=l.data.fecha_entrega||l.data.notas?{...r,ajeno:true,actual:l.data}:await guardarCambio('bloques_cheques',l.data.id,{...cambio,updated_at:new Date().toISOString()},l.data.updated_at,{que});
    }
    const aqui=window._BQ===x&&!!$('bq-otro');
    if(r.error){
      if(r.ajeno&&r.actual&&aqui&&OBRA?.id===x.obra){bqAjeno(x,r.actual);return;}
      toast(r.error.code?'No se pudo guardar: '+textoError(r.error):r.error.message,'err');return;
    }
    if(OBRA?.id===x.obra)BLOQUES=[...(BLOQUES||[]).filter(b=>b.id!==r.data[0].id&&Number(b.semana)!==x.semana),r.data[0]];
    if(aqui)closeModal2();bqPinta();toast(listo,'ok');
  });
}
function bqGuardar(boton){
  const x=window._BQ;if(!x)return;
  return bqAplicar(boton,{fecha_creacion:$('bq-f1').value||today(),fecha_entrega:$('bq-f2').value||null,notas:$('bq-notas').value.trim()||null},`Fechas de entrega de ${bqPeriodo(x.semana).replace(/^Semana/,'la semana')} guardadas.`);
}
async function bqBorrar(boton){
  if(!confirm('¿Limpiar la fecha programada y las notas? La semana y sus cheques se conservan.'))return;
  return bqAplicar(boton,{fecha_entrega:null,notas:null},'Fecha programada y notas limpiadas. La semana y sus cheques se conservan.');
}
/* ---------- REUNIONES DE ENTREGA DE CHEQUES (v78) --------------------
   EXPEDIDO significa que el pago ya está cubierto y deja de ser faltante.
   ENTREGADO confirma, por separado, la recepción física en una reunión. */
const reFechaHora=v=>v?new Date(v).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'}):'—';
function reAhoraLocal(){const d=new Date(Date.now()-new Date().getTimezoneOffset()*60000);return d.toISOString().slice(0,16);}
function reError(e){const m=(e&&e.message)||String(e||'');return typeof textoError==='function'?textoError(m):m;}
async function reLeerIds(tabla,ids){
  const unicos=[...new Set((ids||[]).filter(Boolean))],out=[];
  for(let i=0;i<unicos.length;i+=200){
    const {data,error}=await sb.from(tabla).select('*').in('id',unicos.slice(i,i+200));
    if(error)return {data:out,error}; out.push(...(data||[]));
  }
  return {data:out,error:null};
}
/* Las acciones de la reunión no llevan una clave que evite repetirlas. Por eso, ante un error se vuelve a leer la reunión: si ya tiene
   lo que se pidió, quedó hecho; si no, se dice lo que respondió el servidor; y si tampoco se pudo leer, no se afirma nada. */
async function reAccion(id,nombre,datos,listo,que='el cambio'){
  let r;try{r=await sb.rpc(nombre,datos);}catch(e){r={error:e};}
  if(!r.error)return {data:r.data};
  const corte=sinRespuesta(r.error),n=await reCargar(id).catch(error=>({error}));
  if(!n.error&&listo(n))return {releida:n,ajena:!corte};
  return {releida:n.error?null:n,texto:!corte?reError(r.error):n.error?avisoDudoso(que):'No se guardó porque se cortó la conexión. Vuelve a intentarlo.',dudoso:corte&&!!n.error};
}
const reLinea=(n,cid)=>n.lineas.find(l=>l.cheque_id===cid);
function reObraNombre(id){return (OBRAS.find(o=>o.id===id)||{}).nombre||'Centro sin identificar';}
async function openReunionesEntrega(){
  if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}
  modal(`<div class="m-head"><h2>🤝 Reuniones de entrega de cheques</h2><span style="font-size:11px;color:var(--mut)">${esc((EMPRESAS[EMPRESA_ACTIVA]||{}).nombre||EMPRESA_ACTIVA)}</span><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">${rePuedeEscribir()?'<button class="btn dark" onclick="openNuevaReunionEntrega()">＋ Programar reunión</button>':''}<button class="btn" onclick="openBloques()">📦 Ver cheques por semana</button></div>
      <p style="font-size:12.5px;color:var(--mut);margin-bottom:12px"><b>Expedido</b> ya cuenta como pago cubierto. Esta pantalla documenta la entrega física: selecciona las semanas, registra la reunión y marca cada cheque al entregarlo.</p>
      <div id="re-list"><div class="empty"><span class="spin"></span> Cargando reuniones...</div></div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  const {data,error}=await fetchAllRows(()=>sb.from('reuniones_entrega_cheques').select('*').eq('empresa_codigo',EMPRESA_ACTIVA),'id');
  if(error){$('re-list').innerHTML=`<div class="empty bad">${esc(reError(error))}</div>`;return;}
  const rows=(data||[]).sort((a,b)=>new Date(b.fecha_hora)-new Date(a.fecha_hora)); window._REUNIONES_ENTREGA=rows;
  $('re-list').innerHTML=rows.length?`<div class="tbl-card" style="overflow:auto"><table><thead><tr><th>Fecha y hora</th><th>Lugar</th><th>Responsable</th><th>Estado</th><th>Creada por</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td><b>${reFechaHora(r.fecha_hora)}</b></td><td>${esc(r.lugar||'—')}</td><td>${esc(r.responsable)}</td><td>${ctrlEstado(r.estado)}</td><td>${esc(r.creada_por_email||'—')}</td><td><button class="btn" style="padding:3px 9px" onclick="openReunionEntrega('${r.id}')">Abrir</button></td></tr>`).join('')}</tbody></table></div>`
    :'<div class="empty"><div class="big">🤝</div>No hay reuniones registradas para esta razón social.</div>';
}
/* `semanas`: al terminar de expedir se abre con esas semanas del centro ya marcadas. El responsable y el lugar se toman de la última
   reunión de la razón social y se pueden cambiar. */
async function openNuevaReunionEntrega({semanas=null}={}){
  if(!rePuedeEscribir()){toast('Tu usuario sólo puede consultar las reuniones de entrega.','err');return;}
  const obraIds=obrasEmpresa().map(o=>o.id); if(!obraIds.length){toast('Esta razón social no tiene centros activos.','err');return;}
  const [br,qr,resr,ur]=await Promise.all([
    fetchAllRows(()=>sb.from('bloques_cheques').select('*').in('obra_id',obraIds),'id'),
    fetchAllRows(()=>sb.from('cheques').select('*').in('obra_id',obraIds).in('estatus',['PENDIENTE','EXPEDIDO']).or('eliminado.eq.false,eliminado.is.null'),'id'),
    fetchAllRows(()=>sb.from('reunion_cheques_entrega').select('id,cheque_id').eq('entregado',false).eq('activo',true),'id'),
    (async()=>sb.from('reuniones_entrega_cheques').select('lugar,responsable').eq('empresa_codigo',EMPRESA_ACTIVA).order('created_at',{ascending:false}).limit(1))().catch(()=>null)
  ]);
  const error=br.error||qr.error||resr.error;if(error){toast(reError(error),'err');return;}
  const reservados=new Set((resr.data||[]).map(x=>x.cheque_id));
  const bloques=(br.data||[]).map(b=>{
    const q=(qr.data||[]).filter(x=>x.obra_id===b.obra_id&&normSem(x.semana)===String(b.semana)&&!reservados.has(x.id));
    return {...b,cheques:q,total:q.reduce((s,x)=>s+(Number(x.importe)||0),0)};
  }).filter(b=>b.cheques.length).sort((a,b)=>Number(b.semana)-Number(a.semana)||reObraNombre(a.obra_id).localeCompare(reObraNombre(b.obra_id),'es'));
  window._RE_BLOQUES=bloques;
  const previa=(ur?.data||[])[0]||{},marcar=b=>b.obra_id===OBRA.id&&(semanas?semanas.includes(Number(b.semana)):b===bloques[0]);
  // Una reunión programada antes de expedir ya apartó los cheques de la semana: se abre la lista en vez de ofrecer otra.
  if(semanas&&!bloques.some(marcar)&&(qr.data||[]).some(x=>x.obra_id===OBRA.id&&semanas.includes(Number(normSem(x.semana)))&&reservados.has(x.id))){
    toast('Esos cheques ya están en una reunión de entrega. Ábrela en esta lista para registrar la entrega.');return openReunionesEntrega();
  }
  if(!bloques.length){toast('No hay semanas con cheques disponibles para programar.','err');return;}
  modal2(`<div class="m-head"><h2>＋ Programar entrega de cheques</h2><button class="x" onclick="closeModal2()">×</button></div>
    <div class="m-body"><div class="grid" style="grid-template-columns:1fr 1fr"><div><label>Fecha y hora *</label><input id="re-fecha" type="datetime-local" value="${reAhoraLocal()}"></div><div><label>Responsable *</label><input id="re-resp" value="${esc(previa.responsable||(USER&&USER.email)||'')}"></div><div class="c2"><label>Lugar</label><input id="re-lugar" placeholder="Oficina, sala o punto de entrega" value="${esc(previa.lugar||'')}">${previa.responsable||previa.lugar?'<small style="display:block;color:var(--mut)">Responsable y lugar de la última reunión programada: cámbialos si no corresponden.</small>':''}</div><div class="c2"><label>Notas</label><input id="re-notas" placeholder="Indicaciones opcionales"></div></div>
      <div class="sect" style="margin-top:14px">Semanas a entregar</div><p style="font-size:11.5px;color:var(--mut);margin:6px 0 10px">Solo aparecen cheques pendientes o expedidos que no están pendientes en otra reunión. La reunión toma todos los de cada semana marcada.</p>
      <div style="max-height:310px;overflow:auto">${bloques.map(b=>`<label style="display:flex;align-items:center;gap:10px;border:1px solid var(--border);border-radius:9px;padding:10px;margin-bottom:7px;cursor:pointer"><input class="re-bloque" type="checkbox" style="width:auto;flex:none" value="${b.id}" ${marcar(b)?'checked':''}><span style="flex:1"><b>${esc(reObraNombre(b.obra_id))} · ${typeof periodoBreve==='function'?periodoBreve(b.semana,b.obra_id):'S'+b.semana}</b><small style="display:block;color:var(--mut)">${b.cheques.length} cheque(s) disponibles${b.cheques.some(x=>x.estatus==='PENDIENTE')?` (${b.cheques.filter(x=>x.estatus==='PENDIENTE').length} sin expedir)`:''} · $${money(b.total)}${b.generado_en?' · bloque detectado '+reFechaHora(b.generado_en):''}</small></span></label>`).join('')}</div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="re-crear" onclick="crearReunionEntrega()">Crear reunión</button></div>`,'md');
}
/* La reunión que quedó creada en un intento cuya respuesta se perdió: mismos datos, mismas semanas y mismo usuario. undefined = no se pudo leer. */
async function reYaCreada(d){
  const {data,error}=await sb.from('reuniones_entrega_cheques').select('*').eq('empresa_codigo',d.p_empresa).eq('fecha_hora',d.p_fecha_hora).eq('creada_por_email',USER.email).eq('estado','PROGRAMADA');
  if(error)return;
  for(const r of (data||[]).filter(r=>r.responsable===d.p_responsable&&(r.lugar||'')===d.p_lugar&&(r.notas||null)===d.p_notas)){
    const b=await sb.from('reunion_bloques_cheques').select('bloque_id').eq('reunion_id',r.id);if(b.error)return;
    if((b.data||[]).length===d.p_bloques.length&&b.data.every(x=>d.p_bloques.includes(x.bloque_id)))return r.id;
  }
  return null;
}
async function crearReunionEntrega(){
  const btn=$('re-crear'),bloques=[...document.querySelectorAll('.re-bloque:checked')].map(x=>x.value),fecha=$('re-fecha').value,resp=$('re-resp').value.trim();
  if(!bloques.length){toast('Selecciona al menos una semana.','err');return;}if(!fecha){toast('Indica fecha y hora.','err');return;}if(!resp){toast('Indica a la persona responsable.','err');return;}
  await ocupado(btn,async()=>{
    const d={p_empresa:EMPRESA_ACTIVA,p_fecha_hora:new Date(fecha).toISOString(),p_lugar:$('re-lugar').value.trim(),p_responsable:resp,p_notas:$('re-notas').value.trim()||null,p_bloques:bloques};markWrite();
    let {data,error}=await sb.rpc('reunion_crear_entrega',d);
    if(error){
      const ya=await reYaCreada(d).catch(()=>{});
      if(!ya){toast(!sinRespuesta(error)?reError(error):ya===null?'No se creó la reunión porque se cortó la conexión. Vuelve a intentarlo.':avisoDudoso('la reunión'),'err');return;}
      data=ya;
    }
    if($('re-crear')===btn)closeModal2();await ctrlAuditar('REUNION_CHEQUES','CREAR',{empresa:EMPRESA_ACTIVA,bloques,fecha_hora:fecha},'reunion_entrega',data);toast('Reunión programada con sus semanas.','ok');await openReunionEntrega(data);
  },'Creando…');
}
async function reCargar(id){
  const [rr,lr,br]=await Promise.all([
    sb.from('reuniones_entrega_cheques').select('*').eq('id',id).eq('empresa_codigo',EMPRESA_ACTIVA).limit(1),
    fetchAllRows(()=>sb.from('reunion_cheques_entrega').select('*').eq('reunion_id',id),'id'),
    fetchAllRows(()=>sb.from('reunion_bloques_cheques').select('*').eq('reunion_id',id),'bloque_id')
  ]);
  const error=rr.error||lr.error||br.error;if(error)return {error}; const reunion=(rr.data||[])[0];if(!reunion)return {error:{message:'No se encontró la reunión en esta razón social.'}};
  const [qr,bdr]=await Promise.all([reLeerIds('cheques',(lr.data||[]).map(x=>x.cheque_id)),reLeerIds('bloques_cheques',(br.data||[]).map(x=>x.bloque_id))]);
  return {reunion,lineas:lr.data||[],cheques:qr.data||[],bloques:bdr.data||[],error:qr.error||bdr.error};
}
async function openReunionEntrega(id){
  const st=await reCargar(id);if(st.error){toast(reError(st.error),'err');return;}window._REUNION_ENTREGA=st;rePintarDetalle();
}
/* Situación de cada cheque de la reunión. Sólo los activos sin entregar detienen el cierre: un cheque liberado (con su
   motivo) o cancelado ya no se va a entregar aquí. */
const reAbierta=r=>['PROGRAMADA','EN_CURSO'].includes(r.estado)&&rePuedeEscribir();
function reFilas(st){
  const qm=new Map(st.cheques.map(q=>[q.id,q])),abierta=reAbierta(st.reunion);
  return st.lineas.map(l=>{const q=qm.get(l.cheque_id)||{},activo=l.activo!==false,cancelado=!l.entregado&&(q.estatus==='CANCELADO'||!!q.eliminado),
    porEntregar=activo&&!l.entregado&&!cancelado;
    return {l,q,activo,cancelado,porEntregar,puede:abierta&&porEntregar&&q.estatus==='EXPEDIDO'&&!!q.num_cheque&&!!q.consecutivo};})
    .sort((a,b)=>reObraNombre(a.q.obra_id).localeCompare(reObraNombre(b.q.obra_id),'es')||Number(normSem(a.q.semana)||0)-Number(normSem(b.q.semana)||0)||(Number(a.q.consecutivo)||Infinity)-(Number(b.q.consecutivo)||Infinity)||0);
}
function reResumen(filas){
  const n=f=>filas.filter(f),t=l=>l.reduce((a,x)=>a+(Number(x.q.importe)||0),0);
  const entregados=n(x=>x.l.entregado),porEntregar=n(x=>x.porEntregar),expedidos=porEntregar.filter(x=>x.q.estatus==='EXPEDIDO'),
    liberados=n(x=>!x.activo),cancelados=n(x=>x.activo&&x.cancelado);
  return {entregados,porEntregar,expedidos,sinExpedir:porEntregar.length-expedidos.length,liberados,cancelados,montoEntregado:t(entregados),montoPorEntregar:t(porEntregar)};
}
function rePintarDetalle(){
  const st=window._REUNION_ENTREGA;if(!st)return;const r=st.reunion;
  st.sel=st.sel||new Set();st.q=st.q||'';st.fallas=st.fallas||new Map();
  modal(`<div class="m-head"><h2>🤝 Entrega · ${reFechaHora(r.fecha_hora)}</h2><span id="re-estado">${ctrlEstado(r.estado)}</span><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><div class="kv"><b>Razón social</b><span>${esc((EMPRESAS[r.empresa_codigo]||{}).nombre||r.empresa_codigo)}</span></div><div class="kv"><b>Lugar / responsable</b><span>${esc(r.lugar||'Sin lugar')} · ${esc(r.responsable)}</span></div>${r.notas?`<div class="kv"><b>Notas</b><span>${esc(r.notas)}</span></div>`:''}
      <div id="re-resumen" style="display:flex;gap:9px;flex-wrap:wrap;margin:12px 0"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;align-items:center"><input id="re-buscar" type="search" placeholder="Buscar trabajador, número, cheque o centro" aria-label="Buscar en la reunión" value="${esc(st.q)}" oninput="reBuscar(this.value)" style="flex:1 1 220px;max-width:340px"><span id="re-herr" style="display:contents"></span></div>
      <div id="re-lista" class="tbl-card" style="overflow:auto;max-height:390px;isolation:isolate"><table><thead><tr><th style="width:34px"><input type="checkbox" id="re-todos" aria-label="Seleccionar los que se pueden entregar" style="width:auto" onchange="reSeleccionarTodos(this.checked)"></th><th>Centro / semana</th><th>Trabajador</th><th>Cheque</th><th>Importe</th><th>Estado</th><th>Entrega</th><th></th></tr></thead><tbody id="re-tb"></tbody></table></div>
      <div id="re-aviso"></div></div>
    <div class="m-foot" id="re-pie"></div>`,'xl');
  reRefrescar();
}
function reFila(r,x,st){
  const l=x.l,q=x.q,b='style="padding:3px 8px"',falla=st.fallas.get(l.cheque_id);
  return `<tr data-re-cheque="${esc(l.cheque_id)}"><td>${x.puede?`<input type="checkbox" class="re-sel" style="width:auto" aria-label="Seleccionar a ${esc(q.nombre)}" ${st.sel.has(q.id)?'checked':''} onchange="reSeleccionar('${q.id}',this.checked)">`:''}</td><td>${esc(reObraNombre(q.obra_id))}<small style="display:block;color:var(--mut)">${esc(typeof periodoBreve==='function'?periodoBreve(normSem(q.semana),q.obra_id):'S'+normSem(q.semana))} · ${l.origen==='MANUAL'?'Añadido':'Semana completa'}</small></td><td><b>#${q.no_trab??'—'} ${esc(q.nombre||'Cheque no disponible')}</b><small style="display:block;color:var(--mut)">${esc(q.tipo_pago||'—')} · ${esc(q.contratista||'—')}</small></td><td>${q.num_cheque?`<b>${esc(q.num_cheque)}</b><small style="display:block;color:var(--mut)">Consecutivo ${esc(q.consecutivo||'—')}</small>`:'<b style="color:var(--amber)">Sin expedir</b>'}</td><td>$${money(q.importe)}</td><td>${!x.activo?ctrlEstado('LIBERADO'):l.entregado?ctrlEstado('ENTREGADO'):x.cancelado?ctrlEstado('CHEQUE CANCELADO'):ctrlEstado(q.estatus||'PENDIENTE')}</td><td>${l.entregado?`${reFechaHora(l.entregado_en)}<small style="display:block;color:var(--mut)">${esc(l.entregado_por_email||'—')}</small>`:!x.activo?`${esc(l.observaciones||'Liberado al cancelar la reunión')}<small style="display:block;color:var(--mut)">${reFechaHora(l.liberado_en)}</small>`:falla?`<small style="color:var(--red)">${esc(falla)}</small>`:'—'}</td><td style="white-space:nowrap">${st.abierta&&x.porEntregar&&q.estatus==='PENDIENTE'?`<button class="btn" ${b} onclick="openExpedirChequeReunion('${r.id}','${q.id}')">✎ Expedir</button> `:''}${x.puede?`<button class="btn dark" ${b} data-re-entregar onclick="marcarChequeEntregado('${r.id}','${q.id}',this)">✔ Entregar</button> `:''}${st.abierta&&x.porEntregar?`<button class="btn" ${b} onclick="openLiberarChequesReunion('${r.id}',['${q.id}'])">No se presentó</button> `:''}${st.abierta&&x.porEntregar&&l.origen==='MANUAL'?`<button class="btn danger" ${b} onclick="quitarChequeReunion('${r.id}','${q.id}',this)">Quitar</button>`:''}${st.abierta&&x.activo&&l.entregado&&q.estatus==='ENTREGADO'?`<button class="btn" ${b} data-re-corregir onclick="corregirEntregaReunion('${r.id}','${q.id}')">Corregir entrega</button>`:''}</td></tr>`;
}
/* Repinta sólo el contenido: la ventana, el buscador y la posición de la lista se conservan al entregar cada cheque. */
function reRefrescar(){
  const st=window._REUNION_ENTREGA,tb=$('re-tb');if(!st||!tb)return;const r=st.reunion;st.abierta=reAbierta(r);
  const filas=reFilas(st),z=reResumen(filas),lista=$('re-lista'),alto=lista.scrollTop;
  for(const id of [...st.sel])if(!filas.some(x=>x.q.id===id&&x.puede))st.sel.delete(id);
  const t=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase(),f=t(st.q.trim()),
    ver=filas.filter(x=>!f||t([x.q.nombre,x.q.no_trab,x.q.num_cheque,x.q.consecutivo,typeof periodoBreve==='function'?periodoBreve(normSem(x.q.semana),x.q.obra_id):'S'+normSem(x.q.semana),reObraNombre(x.q.obra_id),x.q.contratista].join(' ')).includes(f));
  const s=(n,l,c='')=>`<div class="stat ${c}" style="min-width:110px;flex:1 1 110px"><div class="n">${n}</div><div class="l">${l}</div></div>`;
  $('re-estado').innerHTML=ctrlEstado(r.estado);
  $('re-resumen').innerHTML=s(filas.length,'Incluidos')+s(z.sinExpedir,'Sin expedir','a')+s(z.expedidos.length,'Expedidos por entregar','g')+s(z.entregados.length,'Entregados · $'+money(z.montoEntregado),'b')
    +(z.liberados.length?s(z.liberados.length,'Liberados sin entregar'):'')+(z.cancelados.length?s(z.cancelados.length,'Cheque cancelado','r'):'');
  const n=st.sel.size;
  $('re-herr').innerHTML=(st.abierta?`<button class="btn dark" id="re-entregar-sel" ${n?'':'disabled'} onclick="entregarSeleccionReunion('${r.id}')">✔ Entregar seleccionados (${n})</button><button class="btn" ${n?'':'disabled'} onclick="openLiberarChequesReunion('${r.id}',[...window._REUNION_ENTREGA.sel])">No se presentaron (${n})</button><button class="btn" onclick="openAgregarChequeReunion('${r.id}')">＋ Añadir cheque</button>`:'')+'<button class="btn" onclick="exportReunionEntrega()">📊 Exportar Excel</button>';
  tb.innerHTML=ver.map(x=>reFila(r,x,st)).join('')||`<tr><td colspan="8"><div class="empty">Ningún cheque coincide con la búsqueda.</div></td></tr>`;
  const todos=$('re-todos'),sel=ver.filter(x=>x.puede);todos.disabled=!sel.length;todos.checked=!!sel.length&&sel.every(x=>st.sel.has(x.q.id));
  lista.scrollTop=alto;
  $('re-aviso').innerHTML=st.abierta&&z.sinExpedir?'<p style="font-size:11.5px;color:var(--amber);margin-top:9px">Los cheques sin expedir deben recibir número y consecutivo antes de marcarse entregados.</p>':'';
  const p=z.porEntregar.length;
  $('re-pie').innerHTML=`<button class="btn" onclick="openReunionesEntrega()">← Reuniones</button>${st.abierta&&!z.entregados.length?`<button class="btn danger" onclick="cancelarReunionEntrega('${r.id}',this)">Cancelar reunión</button>`:''}${st.abierta&&z.entregados.length?(p?`<button class="btn dark" onclick="openCerrarConPendientes('${r.id}')">Cerrar con ${p} pendiente${p===1?'':'s'}</button>`:`<button class="btn dark" onclick="cerrarReunionEntrega('${r.id}',this)">Cerrar reunión</button>`):''}<button class="btn" onclick="closeModal()">Cerrar ventana</button>`;
}
function reBuscar(v){const st=window._REUNION_ENTREGA;if(!st)return;st.q=v;reRefrescar();}
function reSeleccionar(id,si){const st=window._REUNION_ENTREGA;if(!st)return;si?st.sel.add(id):st.sel.delete(id);reRefrescar();}
function reSeleccionarTodos(si){const st=window._REUNION_ENTREGA;if(!st)return;document.querySelectorAll('#re-tb .re-sel').forEach(x=>{const id=x.closest('tr').dataset.reCheque;si?st.sel.add(id):st.sel.delete(id);});reRefrescar();}
/* Vuelve a leer la reunión sin cerrar la ventana. Lo guardado ya quedó en la base aunque esta lectura falle. */
async function reActualizar(id,seguro=true){
  const st=window._REUNION_ENTREGA;if(!st||st.reunion.id!==id)return openReunionEntrega(id);
  const n=await reCargar(id);if(window._REUNION_ENTREGA!==st)return;
  if(n.error){toast((seguro?'El cambio se guardó, pero no':'No')+' se pudo actualizar la lista: '+reError(n.error),'err');return;}
  Object.assign(st,{reunion:n.reunion,lineas:n.lineas,cheques:n.cheques,bloques:n.bloques});if(typeof chqIncorporar==='function')n.cheques.forEach(q=>{const c=q.obra_id===OBRA?.id&&CHEQUES.find(x=>x.id===q.id);if(c&&c.estatus!==q.estatus)chqIncorporar(q);});
  $('re-tb')?reRefrescar():rePintarDetalle();
}
async function openAgregarChequeReunion(id){
  const obraIds=obrasEmpresa().map(o=>o.id),st=window._REUNION_ENTREGA;if(!st||st.reunion.id!==id)return;
  const [qr,resr]=await Promise.all([fetchAllRows(()=>sb.from('cheques').select('*').in('obra_id',obraIds).in('estatus',['PENDIENTE','EXPEDIDO']).or('eliminado.eq.false,eliminado.is.null'),'id'),fetchAllRows(()=>sb.from('reunion_cheques_entrega').select('id,cheque_id').eq('entregado',false).eq('activo',true),'id')]);
  const error=qr.error||resr.error;if(error){toast(reError(error),'err');return;}const usados=new Set((resr.data||[]).map(x=>x.cheque_id));
  const lista=(qr.data||[]).filter(q=>!usados.has(q.id)).sort((a,b)=>reObraNombre(a.obra_id).localeCompare(reObraNombre(b.obra_id),'es')||Number(normSem(b.semana))-Number(normSem(a.semana)));window._RE_AGREGAR=lista;
  modal2(`<div class="m-head"><h2>＋ Añadir cheques a la reunión</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body"><input id="re-q" placeholder="Buscar trabajador, número, centro o semana" oninput="reFiltrarAgregar()"><div id="re-ag-list" style="max-height:350px;overflow:auto;margin-top:10px"></div></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="re-ag-btn" onclick="agregarChequesReunion('${id}')">Añadir seleccionados</button></div>`,'md');reFiltrarAgregar();
}
function reFiltrarAgregar(){
  const out=$('re-ag-list');if(!out)return;const s=String(($('re-q')||{}).value||'').trim().toUpperCase(),l=(window._RE_AGREGAR||[]).filter(q=>!s||[q.nombre,q.no_trab,q.num_cheque,q.semana,reObraNombre(q.obra_id)].join(' ').toUpperCase().includes(s));
  out.innerHTML=l.length?l.map(q=>`<label style="display:flex;gap:9px;align-items:center;border-bottom:1px solid var(--border);padding:8px"><input class="re-ag-check" type="checkbox" style="width:auto;flex:none" value="${q.id}"><span style="flex:1"><b>#${q.no_trab??'—'} ${esc(q.nombre)}</b><small style="display:block;color:var(--mut)">${esc(reObraNombre(q.obra_id))} · ${esc(typeof periodoBreve==='function'?periodoBreve(normSem(q.semana),q.obra_id):'S'+normSem(q.semana))} · ${esc(q.estatus)} ${q.num_cheque?'#'+esc(q.num_cheque):''} · $${money(q.importe)}</small></span></label>`).join(''):'<div class="empty">No hay cheques disponibles.</div>';
}
async function agregarChequesReunion(id){
  const btn=$('re-ag-btn'),ids=[...document.querySelectorAll('.re-ag-check:checked')].map(x=>x.value);if(!ids.length){toast('Selecciona al menos un cheque.','err');return;}
  await ocupado(btn,async()=>{
    markWrite();let ok=0,errores=[];
    for(const cid of ids){const r=await reAccion(id,'reunion_agregar_cheque',{p_reunion:id,p_cheque:cid},n=>reLinea(n,cid)?.activo===true,'el cheque añadido');r.texto?errores.push(r.texto):ok++;}
    if($('re-ag-btn')===btn)closeModal2();await ctrlAuditar('REUNION_CHEQUES','AGREGAR_MANUAL',{cheques:ids,agregados:ok},'reunion_entrega',id);toast(errores.length?`Añadidos ${ok}; ${errores.length} no se pudieron confirmar: ${[...new Set(errores)].slice(0,2).join(' · ')}`:`${ok} cheque(s) añadidos.`,errores.length?'err':'ok');await reActualizar(id,!errores.length);
  },'Añadiendo…');
}
async function quitarChequeReunion(id,cid,boton){
  if(!confirm('¿Quitar este cheque añadido manualmente de la reunión? El cheque no se elimina.'))return;
  await ocupado(boton,async()=>{markWrite();const r=await reAccion(id,'reunion_quitar_cheque',{p_reunion:id,p_cheque:cid},n=>!reLinea(n,cid));if(r.texto){toast(r.texto,'err');return;}await ctrlAuditar('REUNION_CHEQUES','QUITAR_MANUAL',{cheque_id:cid},'reunion_entrega',id);toast('Cheque quitado de la reunión.','ok');await reActualizar(id);});
}
function openExpedirChequeReunion(id,cid){
  const st=window._REUNION_ENTREGA,q=st&&st.cheques.find(x=>x.id===cid);if(!q)return;
  modal2(`<div class="m-head"><h2>✎ Expedir cheque</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body"><p style="font-size:12.5px;color:var(--mut)"><b>${esc(q.nombre)}</b> · ${esc(typeof periodoBreve==='function'?periodoBreve(normSem(q.semana),q.obra_id):'S'+normSem(q.semana))} · $${money(q.importe)}</p><div class="grid" style="grid-template-columns:1fr 1fr;margin-top:12px"><div><label>Número de cheque *</label><input id="re-num" value="${esc(q.num_cheque||'')}"></div><div><label>Número consecutivo *</label><input id="re-con" value="${esc(q.consecutivo||'')}"></div></div><p id="re-sugerido" style="font-size:11.5px;color:var(--mut);margin-top:8px"></p></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="re-exp-btn" onclick="expedirChequeReunion('${id}','${cid}')">Guardar folios y expedir</button></div>`,'sm');
  if(typeof cfSugerirEn==='function')cfSugerirEn(q.obra_id,'re-num','re-con','re-sugerido');
}
/* Folios y expedición por RPC con versión (control_cheque_operar). 15/12/2026: capturar número y consecutivo de un cheque
   PENDIENTE lo expide en la misma operación (importe y obligación validados en el servidor; si no procede, no guarda nada).
   «Expedir» sólo se llama aparte si los folios ya estaban capturados. Sin escrituras directas. */
async function expedirChequeReunion(id,cid){
  const btn=$('re-exp-btn'),st=window._REUNION_ENTREGA,q=st&&st.cheques.find(x=>x.id===cid);if(!q||!btn||btn.disabled)return;
  const num=$('re-num').value.trim(),con=$('re-con').value.trim();if(!num||!con){toast('Captura el número de cheque y el consecutivo.','err');return;}
  const servicio=window.PLATINUM_CHEQUES_PRERREGISTRO?.servicio?.();if(!servicio){toast('El módulo de cheques no terminó de cargar. Recarga la página.','err');return;}
  await ocupado(btn,async()=>{
    const listo=()=>window._REUNION_ENTREGA===st&&$('re-exp-btn')===btn,tiene=x=>String(x.num_cheque||'').trim()===num&&String(x.consecutivo||'').trim()===con;markWrite();
    let actual,out,folios=false;
    try{
      // Versión y permisos del servidor (PERMISOS); la fila de la reunión puede estar desactualizada.
      const p=await servicio.permisos(q.id);actual={...q,version:p.version||q.updated_at};
      const cambia=String(q.num_cheque||'').trim()!==num||String(q.consecutivo||'').trim()!==con;
      if(cambia&&!p.puede.capturar)throw Error(p.motivo.capturar);
      if(!cambia&&!p.puede.expedir)throw Error(p.motivo.expedir);
      if(cambia){
        actual=await servicio.capturarFolios({id:q.id,version:actual.version,estatus:q.estatus},num,con);folios=true;
        Object.assign(q,actual);if(typeof chqIncorporar==='function')chqIncorporar(actual);
        if(actual.expedido)out=actual;
      }
    }catch(error){
      // Si la respuesta se perdió, el cheque ya puede estar expedido con esos folios: se comprueba antes de decir que no.
      const r=await chqTrasError(error,q.id,x=>tiene(x)&&x.estatus==='EXPEDIDO','No se guardaron folios ni se expidió: ','los folios');
      if(!r.q){toast(r.texto,'err');return;}
      Object.assign(q,r.q);if(typeof chqIncorporar==='function')chqIncorporar(r.q);out=r.q;
    }
    if(!out)try{
      out=await servicio.expedir({id:q.id,version:actual.version??actual.updated_at});
      Object.assign(q,out);if(typeof chqIncorporar==='function')chqIncorporar(out);
    }catch(error){
      const r=await chqTrasError(error,q.id,x=>x.estatus==='EXPEDIDO','','la expedición');
      if(!r.q){toast((folios?'Folios guardados, pero ':'')+'la expedición no se completó: '+r.texto,'err');if(folios&&listo()){closeModal2();await reActualizar(id);}return;}
      out=r.q;Object.assign(q,out);
    }
    if(listo())closeModal2();await ctrlAuditar('REUNION_CHEQUES','EXPEDIR',{cheque_id:cid,num_cheque:num,consecutivo:con},'reunion_entrega',id);const m=typeof chqMensajeExpedido==='function'?chqMensajeExpedido(out):{tipo:'ok',texto:'Cheque expedido.'};toast(m.texto+' Confirma la entrega en la reunión.',m.tipo);await reActualizar(id);
  });
}
async function marcarChequeEntregado(id,cid,boton){
  const st=window._REUNION_ENTREGA,q=st&&st.cheques.find(x=>x.id===cid);if(!q||st.guardando)return;
  if(!confirm(`¿Confirmar que se entregó físicamente el cheque ${q.num_cheque} a ${q.nombre}?`))return;
  st.guardando=true;markWrite();let r;
  const marcar=async()=>{r=await reAccion(id,'reunion_marcar_entregado',{p_reunion:id,p_cheque:cid},n=>!!reLinea(n,cid)?.entregado,'la entrega');};
  try{await(boton?ocupado(boton,marcar):marcar());}finally{st.guardando=false;}
  if(!r)return;
  if(r.texto){toast(r.texto,'err');if(r.releida)await reActualizar(id,false);else reRefrescar();return;}
  st.fallas?.delete(cid);await ctrlAuditar('REUNION_CHEQUES','ENTREGAR',{cheque_id:cid,num_cheque:q.num_cheque},'reunion_entrega',id);toast(`Entrega de ${q.nombre} registrada.`,'ok',{texto:'Deshacer',hacer:()=>deshacerEntregasReunion(id,[cid])});await reActualizar(id);
}
/* Entrega de varios con una sola confirmación. El servidor valida cada cheque por separado y devuelve su resultado. */
async function entregarSeleccionReunion(id){
  const st=window._REUNION_ENTREGA;if(!st||st.reunion.id!==id||st.guardando)return;
  const x=reFilas(st).filter(f=>f.puede&&st.sel.has(f.q.id)).map(f=>f.q);if(!x.length){toast('Selecciona al menos un cheque expedido.','err');return;}
  const total=x.reduce((a,q)=>a+(Number(q.importe)||0),0),nombres=x.slice(0,12).map(q=>`${q.num_cheque} · ${q.nombre} · $${money(q.importe)}`).join('\n');
  if(!confirm(`¿Confirmar que se entregaron físicamente estos ${x.length} cheques por $${money(total)}?\n\n${nombres}${x.length>12?`\n… y ${x.length-12} más`:''}`))return;
  const b=$('re-entregar-sel');st.guardando=true;st.fallas.clear();let hechos=[],dudosos=0;markWrite();
  const enviar=async()=>{
    for(let i=0;i<x.length;i+=20){
      if(b)b.innerHTML=`<span class="spin"></span> Guardando ${Math.min(i+20,x.length)} de ${x.length}...`;
      const parte=x.slice(i,i+20),r=await reAccion(id,'reunion_marcar_entregados',{p_reunion:id,p_cheques:parte.map(q=>q.id)},()=>false,'la entrega');
      for(const q of parte){
        // Con la respuesta perdida, manda lo que ya dice la reunión de cada cheque.
        if(r.texto){if(r.releida&&reLinea(r.releida,q.id)?.entregado)hechos.push(q);else{if(r.dudoso)dudosos++;st.fallas.set(q.id,r.dudoso?'No sabemos si quedó entregado: se cortó la conexión.':r.texto);}continue;}
        const z=(r.data||[]).find(d=>d.cheque_id===q.id);z?.entregado?hechos.push(q):st.fallas.set(q.id,z?.motivo||'Sin confirmación del servidor');
      }
    }
    return true;
  };
  try{if(!await(b?ocupado(b,enviar):enviar()))return;}finally{st.guardando=false;}
  hechos.forEach(q=>st.sel.delete(q.id));
  if(hechos.length)await ctrlAuditar('REUNION_CHEQUES','ENTREGAR_VARIOS',{cheques:hechos.map(q=>q.id),numeros:hechos.map(q=>q.num_cheque)},'reunion_entrega',id);
  toast(dudosos?`Quedaron registradas ${hechos.length} de ${x.length} entregas. De ${dudosos} no sabemos: se cortó la conexión. Vuelve a abrir la reunión y revisa antes de repetirlas.`:st.fallas.size?`Se entregaron ${hechos.length} de ${x.length}. Los demás conservan su estado y muestran el motivo en la lista.`:`${hechos.length===1?'1 entrega registrada':hechos.length+' entregas registradas'}.`,st.fallas.size?'err':'ok',hechos.length?{texto:'Deshacer',hacer:()=>deshacerEntregasReunion(id,hechos.map(q=>q.id))}:null);
  await reActualizar(id,!dudosos);
}
/* Entrega marcada por error con la reunión abierta: el cheque vuelve a «Expedido» y su renglón queda otra vez por entregar. */
function corregirEntregaReunion(id,cid){
  const q=window._REUNION_ENTREGA?.cheques.find(x=>x.id===cid);if(!q)return;
  return chqCorregirEntrega(q,async()=>{await ctrlAuditar('REUNION_CHEQUES','CORREGIR_ENTREGA',{cheque_id:cid,num_cheque:q.num_cheque},'reunion_entrega',id);await reActualizar(id);});
}
async function deshacerEntregasReunion(id,ids){
  const st=window._REUNION_ENTREGA;if(!st||st.reunion.id!==id||st.guardando){toast('Abre la reunión y usa «Corregir entrega» en el renglón del cheque.','err');return;}
  st.guardando=true;markWrite();const mal=[];let bien=0,quedan=0,ajenas=[];
  try{
    const n=await reCargar(id);if(n.error)throw n.error;
    const lista=n.cheques.filter(x=>ids.includes(x.id)&&x.estatus==='ENTREGADO');quedan=lista.length;
    // Si otra persona registró esa entrega antes que tú, la suya se conserva: sólo se deshace lo que marcaste.
    ajenas=lista.filter(q=>{const de=n.lineas?.find(l=>l.cheque_id===q.id)?.entregado_por_email;return de&&de!==USER?.email;});
    for(const q of lista.filter(x=>!ajenas.includes(x))){
      let out;try{out=await chqServicio().corregirEntrega({id:q.id,version:q.updated_at},'Deshecho al momento: se marcó por error');}
      catch(e){const r=await chqTrasError(e,q.id,x=>x.estatus==='EXPEDIDO','','el cambio');out=r.q;if(!out)mal.push([q.nombre,r.texto,r.dudoso]);}
      if(out){bien++;chqIncorporar(out);}
    }
  }catch(e){mal.push(['',reError(e)]);}finally{st.guardando=false;}
  if(bien)await ctrlAuditar('REUNION_CHEQUES','DESHACER_ENTREGAS',{cheques:ids,corregidos:bien},'reunion_entrega',id);
  const motivos=[...new Set(mal.map(x=>x[1]))].slice(0,3).map(m=>{const de=mal.filter(x=>x[1]===m&&x[0]);return (de.length===1?de[0][0]+': ':'')+m;});
  const otras=ajenas.length?`${ajenas.length===1?'La entrega de '+ajenas[0].nombre+' la registró otra persona y se conserva':ajenas.length+' entregas las registró otra persona y se conservan'}.`:'';
  toast([mal.length?`${mal.some(x=>x[2])?'Comprobados: ':''}${bien} de ${ids.length} volvieron a «Expedido». ${motivos.join(' · ')}`:!quedan?`${ids.length===1?'Esa entrega ya no estaba registrada':'Esas entregas ya no estaban registradas'}: no se cambió nada.`:!bien?'':bien===1?'El cheque volvió a «Expedido».':`${bien} cheques volvieron a «Expedido».`,otras].filter(Boolean).join(' '),mal.length?'err':'ok');
  // Si ya se cerró la ventana de la reunión no se reabre: taparía lo que se esté capturando.
  if($('re-tb'))await reActualizar(id);
}
const RE_MOTIVOS=['No se presentó','Se entregará otro día','El cheque tiene un dato por corregir'];
function reMotivoHtml(){return `<label>Motivo *</label><select id="re-mot">${RE_MOTIVOS.map(m=>`<option>${m}</option>`).join('')}<option value="">Otro (escríbelo)</option></select><input id="re-mot-otro" maxlength="300" placeholder="Detalle (obligatorio si eliges Otro)" style="margin-top:8px">`;}
function reMotivo(){const m=[$('re-mot').value,$('re-mot-otro').value.trim()].filter(Boolean).join(': ');if(m.length<5){toast('Escribe el motivo (mínimo 5 caracteres).','err');$('re-mot-otro').focus();return'';}return m;}
function openLiberarChequesReunion(id,ids){
  const st=window._REUNION_ENTREGA,x=st&&reFilas(st).filter(f=>f.porEntregar&&ids.includes(f.q.id)).map(f=>f.q);if(!x?.length)return;st.liberar=x.map(q=>q.id);
  modal2(`<div class="m-head"><h2>Sin entregar en esta reunión</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body"><p style="font-size:12.5px;margin-bottom:10px">${x.length===1?`<b>${esc(x[0].nombre)}</b> · cheque ${esc(x[0].num_cheque||'sin expedir')}`:`<b>${x.length} cheques</b>: ${esc(x.slice(0,6).map(q=>q.nombre).join(', '))}${x.length>6?'…':''}`}</p>${reMotivoHtml()}<p style="font-size:11.5px;color:var(--mut);margin-top:9px">El cheque no se cancela ni cambia su estado: queda libre para entregarlo en Gestión de Cheques o en otra reunión.</p></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Volver</button><button class="btn dark" id="re-lib-btn" onclick="liberarChequesReunion('${id}')">Guardar motivo</button></div>`,'sm');
}
async function liberarChequesReunion(id){
  const st=window._REUNION_ENTREGA,b=$('re-lib-btn'),ids=st?.liberar||[];if(!ids.length||!b||b.disabled)return;const motivo=reMotivo();if(!motivo)return;
  await ocupado(b,async()=>{
    markWrite();const r=await reAccion(id,'reunion_liberar_cheques',{p_reunion:id,p_cheques:ids,p_motivo:motivo},n=>ids.every(c=>{const l=reLinea(n,c);return l&&l.activo===false&&!l.entregado&&l.observaciones===motivo;}),'el motivo');
    if(r.texto){toast(r.texto,'err');return;}
    if($('re-lib-btn')===b)closeModal2();await ctrlAuditar('REUNION_CHEQUES','LIBERAR',{cheques:ids,motivo},'reunion_entrega',id);toast(`${r.data??ids.length} cheque(s) quedaron sin entregar: ${motivo}.`,'ok');await reActualizar(id);
  });
}
function openCerrarConPendientes(id){
  const st=window._REUNION_ENTREGA;if(!st)return;const z=reResumen(reFilas(st));
  modal2(`<div class="m-head"><h2>Cerrar con cheques pendientes</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body"><p style="font-size:12.5px;margin-bottom:10px">Se entregaron <b>${z.entregados.length}</b> por $${money(z.montoEntregado)}. Quedan <b>${z.porEntregar.length}</b> sin entregar por $${money(z.montoPorEntregar)}: ${esc(z.porEntregar.slice(0,8).map(x=>x.q.nombre).join(', '))}${z.porEntregar.length>8?'…':''}.</p>${reMotivoHtml()}<p style="font-size:11.5px;color:var(--mut);margin-top:9px">Los pendientes conservan su cheque y podrán entregarse en Gestión de Cheques o en otra reunión. La reunión cerrada ya no se modifica.</p></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Volver</button><button class="btn dark" id="re-cerrar-btn" onclick="cerrarConPendientes('${id}')">Cerrar la reunión</button></div>`,'sm');
}
async function cerrarConPendientes(id){
  const b=$('re-cerrar-btn');if(!b||b.disabled)return;const motivo=reMotivo();if(!motivo)return;
  await ocupado(b,async()=>{
    markWrite();const r=await reAccion(id,'reunion_cerrar_con_pendientes',{p_reunion:id,p_motivo:motivo},reCerrada,'el cierre');
    if(r.texto){toast(r.texto,'err');return;}
    if($('re-cerrar-btn')===b)closeModal2();if(!r.ajena)await ctrlAuditar('REUNION_CHEQUES','CERRAR',{sin_entregar:r.data??null,motivo},'reunion_entrega',id);toast(r.data==null?'La reunión quedó cerrada. Revisa en la lista los cheques sin entregar.':`Reunión cerrada. ${r.data} cheque(s) quedaron por entregar.`,'ok');await reActualizar(id);
  },'Cerrando…');
}
const reCerrada=n=>n.reunion.estado==='CERRADA';
async function cerrarReunionEntrega(id,boton){
  if(!confirm('¿Cerrar la reunión? Después no se podrán añadir ni modificar entregas.'))return;
  await ocupado(boton,async()=>{markWrite();const r=await reAccion(id,'reunion_cerrar_entrega',{p_reunion:id},reCerrada,'el cierre');if(r.texto){toast(r.texto,'err');return;}if(!r.ajena)await ctrlAuditar('REUNION_CHEQUES','CERRAR',{},'reunion_entrega',id);toast(r.releida?'La reunión quedó cerrada.':'Reunión cerrada: no quedan cheques pendientes.','ok');await reActualizar(id);},'Cerrando…');
}
async function cancelarReunionEntrega(id,boton){
  if(!confirm('¿Cancelar esta reunión? Los cheques se conservan y podrán incluirse en otra reunión.'))return;
  await ocupado(boton,async()=>{markWrite();const r=await reAccion(id,'reunion_cancelar_entrega',{p_reunion:id},n=>n.reunion.estado==='CANCELADA','la cancelación');if(r.texto){toast(r.texto,'err');return;}if(!r.ajena)await ctrlAuditar('REUNION_CHEQUES','CANCELAR',{},'reunion_entrega',id);toast('Reunión cancelada; los cheques quedaron disponibles.','ok');await reActualizar(id);},'Cancelando…');
}
async function exportReunionEntrega(){
  const st=window._REUNION_ENTREGA;if(!st)return;
  const r=st.reunion,filas=reFilas(st),empresa=EMPRESAS[r.empresa_codigo]||{};
  const rows=[],styles=[],hs=[];rows.push(['ACTA DE ENTREGA DE CHEQUES','','','','','','','','','','','']);styles.push(ST.title);hs.push({hpt:26});rows.push([`${empresa.nombre||r.empresa_codigo} · ${reFechaHora(r.fecha_hora)} · ${r.lugar||'Lugar no capturado'} · Responsable: ${r.responsable}`,'','','','','','','','','','','']);styles.push(ST.sub);hs.push({hpt:22});rows.push(['CENTRO','SEMANA','NO. TRAB.','TRABAJADOR','CONTRATISTA','TIPO','NÚMERO CHEQUE','CONSECUTIVO','IMPORTE','ORIGEN','ESTADO ENTREGA','ENTREGADO POR']);styles.push(ST.head);hs.push({hpt:25});
  filas.forEach(({l,q,activo,cancelado})=>{rows.push([reObraNombre(q.obra_id),typeof periodoBreve==='function'?periodoBreve(normSem(q.semana),q.obra_id):'S'+normSem(q.semana),q.no_trab??'',q.nombre||'',q.contratista||'',q.tipo_pago||'',q.num_cheque||'',q.consecutivo||'',Number(q.importe)||0,l.origen,!activo?'LIBERADO: '+(l.observaciones||'reunión cancelada'):cancelado?'CHEQUE CANCELADO':l.entregado?'ENTREGADO '+reFechaHora(l.entregado_en):q.estatus||'PENDIENTE',l.entregado_por_email||'']);styles.push([ST.cell,ST.cellC,ST.cellC,ST.cell,ST.cell,ST.cellC,ST.cellC,ST.cellC,ST.money,ST.cellC,ST.cellC,ST.cell]);hs.push(null);});
  // El total del acta es lo que sí se entregó; lo pendiente, liberado o cancelado se suma aparte.
  const datos=rows.length,suma=l=>l.reduce((a,x)=>a+(Number(x.q.importe)||0),0),z=reResumen(filas),totales=[['TOTAL ENTREGADO',z.entregados],['POR ENTREGAR',z.porEntregar],['LIBERADOS SIN ENTREGAR',z.liberados],['CHEQUES CANCELADOS',z.cancelados]].filter((x,i)=>!i||x[1].length);
  totales.forEach(([t,l])=>{rows.push(['','','','','','','',`${t} (${l.length})`,suma(l),'','','']);styles.push([ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.totalMoney,ST.total,ST.total,ST.total]);hs.push({hpt:21});});
  const ws=buildSheet(rows,styles,[24,9,10,34,20,12,18,26,13,10,30,25],[{s:{r:0,c:0},e:{r:0,c:11}},{s:{r:1,c:0},e:{r:1,c:11}}],hs);ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:2,c:0},e:{r:Math.max(2,datos-1),c:11}})};const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'ENTREGA CHEQUES');wb.__empresaPorHoja={'ENTREGA CHEQUES':r.empresa_codigo};wb.__auditObraIds=[...new Set(st.cheques.map(q=>q.obra_id).filter(Boolean))];await dl(wb,`ENTREGA_CHEQUES_${r.empresa_codigo}_${fechaMexico(r.fecha_hora)}.xlsx`);toast('Acta de entrega exportada con razón social y logotipo.','ok');
}
