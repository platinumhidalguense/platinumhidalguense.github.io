/* ---------- MÓDULO DE CHEQUES ---------- */
function renderChqStats(){if(!$('chq-stats'))return;
  const activos=CHEQUES.filter(c=>!c.eliminado);
  const p=activos.filter(c=>c.estatus==='PENDIENTE'), e=activos.filter(c=>c.estatus==='EXPEDIDO'),
        g=activos.filter(c=>c.estatus==='ENTREGADO'), x=activos.filter(c=>c.estatus==='CANCELADO');
  const sum=a=>a.reduce((s,c)=>s+(Number(c.importe)||0),0);
  $('chq-stats').innerHTML=`
    <div class="stat a"><div class="n">${p.length}</div><div class="l">Pendientes · $${money(sum(p))}</div></div>
    <div class="stat g"><div class="n">${e.length}</div><div class="l">Expedidos · $${money(sum(e))}</div></div>
    <div class="stat b"><div class="n">${g.length}</div><div class="l">Entregados</div></div>
    <div class="stat r"><div class="n">${x.length}</div><div class="l">Cancelados</div></div>
    <div class="stat"><div class="n">${activos.length}</div><div class="l">Total cheques</div></div>`;
}
function setChqSort(k){if(CSORT.k===k)CSORT.asc=!CSORT.asc;else{CSORT.k=k;CSORT.asc=true;}
  // sincroniza el selector de consecutivo con el ordenamiento actual
  if($('chq-f-consec'))$('chq-f-consec').value=(k==='consecutivo')?(CSORT.asc?'asc':'desc'):'';
  renderCheques();}
/* v35: ordenar cheques por número consecutivo (numérico), asc o desc */
function chqOrdenConsec(v){
  if(!v){CSORT={k:'semana',asc:false};} // "sin orden" vuelve al orden por defecto (semana)
  else{CSORT={k:'consecutivo',asc:v==='asc'};}
  renderCheques();
}
function chqFiltered(){if(!$('chq-q'))return $('gq-tbody')?window.PLATINUM_GESTION_CHEQUES.filas():window.PLATINUM_CONCILIADOR_SEMANAL?.estado().data?.cheques||[];
  const q=$('chq-q').value.trim().toUpperCase(), fe=$('chq-f-estatus').value, ft=$('chq-f-tipo').value;
  let rows=CHEQUES.filter(c=>{
    if(c.eliminado)return false;
    if(fe&&c.estatus!==fe)return false;
    if(ft&&c.tipo_pago!==ft)return false;
    if(q){const hay=[c.nombre,c.curp,c.num_cheque,c.consecutivo,c.contratista,c.semana].join(' ').toUpperCase();if(!hay.includes(q))return false;}
    return true;
  });
  const k=CSORT.k;
  rows.sort((a,b)=>{
    let x=a[k],y=b[k];
    if(k==='semana'){x=parseInt(String(x).replace(/\D/g,''))||0;y=parseInt(String(y).replace(/\D/g,''))||0;}
    // consecutivo: orden NUMÉRICO (que 10 vaya después de 2, no antes) usando el
    // número que traiga; los vacíos siempre al final sin importar asc/desc
    if(k==='consecutivo'){
      const nx=String(x??'').replace(/\D/g,''),ny=String(y??'').replace(/\D/g,'');
      if(nx===''&&ny==='')return 0; if(nx==='')return 1; if(ny==='')return -1;
      return CSORT.asc?(+nx)-(+ny):(+ny)-(+nx);
    }
    if(x==null||x==='')return 1;if(y==null||y==='')return -1;
    if(typeof x==='number'&&typeof y==='number')return CSORT.asc?x-y:y-x;
    return CSORT.asc?String(x).localeCompare(String(y)):String(y).localeCompare(String(x));
  });
  return rows;
}
/* ---------- CHEQUES vs RECIBOS DE NÓMINA (2026-08-06) ----------
   Lee los recibos de nómina archivados de una semana (neto + tipo sueldo/finiquito),
   los cruza con los cheques y: crea los cheques PENDIENTES que falten (con el neto
   del recibo), avisa los que NO coinciden en monto y los que faltan de sueldo o de
   finiquito. El monto se lee del PDF ("Neto pagado"). */
let _RECCACHE={};
function openChequesDesdeRecibos(){
  modal(`
    <div class="m-head"><h2>🧾 Cheques vs recibos de nómina · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);font-size:12.5px;margin-bottom:10px">Compara recibos con los cheques existentes. Un recibo de sueldo no obliga a crear cheque: la nómina normal se revisa con las transferencias históricas y el flujo confirmado del sábado. Aquí sólo se preparan finiquitos positivos que no tengan cheque ni excepción de transferencia.</p>
      <div class="grid" style="grid-template-columns:1fr auto;align-items:end;gap:10px">
        <div><label>Semana</label><input id="cr-sem" value="S${isoWeek()}" placeholder="S17"></div>
        <div><button class="btn dark" onclick="crAnalizar()">Analizar recibos</button></div>
      </div>
      <div id="cr-out" style="margin-top:12px;max-height:360px;overflow:auto"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn dark hide" id="cr-btn" onclick="crCrearFaltantes()">＋ Revisar y crear finiquitos faltantes</button>
    </div>`,'lg');
}
async function crAnalizar(){
  const obraConsulta=OBRA?.id,clasificados=new Map();
  const sem=($('cr-sem').value||'').trim(); const ns=normSem(sem);
  if(!ns){toast('Escribe la semana (ej. S17).','err');return;}
  const recs=(DOCSX||[]).filter(d=>esRecibo(d)&&normSem(d.semana)===ns);
  if(!recs.length){$('cr-out').innerHTML='<div class="empty">No hay recibos de nómina archivados en la semana S'+ns+' en esta obra. Impórtalos en Pagos y conciliación → Recibos de nómina → Importar recibos PDF y XML.</div>';$('cr-btn').classList.add('hide');return;}
  $('cr-out').innerHTML=skeletonRows(Math.min(9,Math.max(3,recs.length)),'1.5fr .8fr 1fr 1fr 1fr','Descargando y leyendo '+recs.length+' recibo(s) de nómina...');
  try{for(let offset=0;offset<recs.length;offset+=100){
    const r=await sb.rpc('control_flujo_operar',{p_accion:'DOCUMENTOS_FISCALES',p_datos:{obra_id:obraConsulta,ids:recs.slice(offset,offset+100).map(d=>d.id)}});
    if(OBRA?.id!==obraConsulta||!$('cr-out'))return;
    if(r.error||r.data?.obra_id!==obraConsulta||!Array.isArray(r.data?.filas))throw Error(r.error?.message||'No se confirmó el catálogo fiscal');
    r.data.filas.forEach(d=>clasificados.set(d.id,d));
  }}catch(e){if(OBRA?.id===obraConsulta&&$('cr-out')){$('cr-out').textContent='No se pudo consultar la lectura fiscal: '+(typeof textoError==='function'?textoError(e):e.message);$('cr-btn').classList.add('hide');}return;}
  const rows=[];
  for(const d of recs){
    if(OBRA?.id!==obraConsulta||!$('cr-out'))return;
    const fiscal=clasificados.get(d.id),key=[d.id,fiscal?.archivo,fiscal?.hash].join('|');
    let info=fiscal?.trabajador_id===d.trabajador_id&&fiscal.confiable?{neto:Number(fiscal.neto),tipo:fiscal.tipo}:_RECCACHE[key];
    if(!info){
      try{if(!fiscal||fiscal.trabajador_id!==d.trabajador_id)throw Error('Documento no disponible o reasignado');
        info=await leerReciboArchivado({...d,archivo:fiscal.archivo,hash:fiscal.hash});
      }catch(e){info={neto:null,tipo:'?',err:true};}
      _RECCACHE[key]=info;
    }
    const w=WORKERS.find(x=>x.id===d.trabajador_id)||null;
    if(info.errores?.length)info={...info,err:true};
    // La lectura del contenido y el respaldo fiscal mandan sobre una etiqueta
    // antigua que pudo asignarse por defecto al importar el documento.
    const tp=info.tipo==='FINIQUITO'?'FINIQUITO':'CHEQUE';
    const chk=(CHEQUES||[]).find(c=>!c.eliminado&&c.estatus!=='CANCELADO'&&c.trabajador_id===d.trabajador_id&&normSem(c.semana)===ns&&String(c.tipo_pago||'').toUpperCase()===tp);
    let estado='OK';
    if(info.err||info.neto==null)estado='ILEGIBLE';
    else if(!['NOMINA','FINIQUITO'].includes(info.tipo))estado='REVISION_CONCEPTO';
    else if(tp==='FINIQUITO'&&w&&finTransDe(w,sem))estado='TRANSFERENCIA_FIN';
    else if(!chk)estado=tp==='FINIQUITO'?'FALTA':'REVISION_PAGO';
    else if(Math.round((Number(chk.importe)||0)*100)!==Math.round(info.neto*100))estado='NOCOINCIDE';
    if(info.tipo==='FINIQUITO'&&w&&['FALTA','OK','NOCOINCIDE'].includes(estado)){
      const respaldo=await chqResolverNeto({obra_id:OBRA.id,trabajador_id:w.id,semana:'S'+ns,tipo_pago:'FINIQUITO'});
      if(OBRA?.id!==obraConsulta||!$('cr-out'))return;
      if(respaldo.error){estado='ILEGIBLE';info={...info,err:true};}
      else{info={...info,neto:respaldo.neto};if(chk)estado=Math.round(Number(chk.importe)*100)===Math.round(info.neto*100)?'OK':'NOCOINCIDE';}
    }
    rows.push({d,w,info,tp,chk,estado});
  }
  if(OBRA?.id!==obraConsulta||!$('cr-out'))return;
  window._CR={rows,ns,sem:'S'+ns};
  const c=e=>rows.filter(x=>x.estado===e).length;
  const badge={OK:'imp-COINCIDE',FALTA:'imp-CONFLICTO',NOCOINCIDE:'imp-SINREGISTRO',ILEGIBLE:'imp-SINREGISTRO',REVISION_CONCEPTO:'imp-SINREGISTRO',REVISION_PAGO:'imp-ASIGNAR',TRANSFERENCIA_FIN:'imp-ASIGNAR'};
  const lbl={OK:'✔ coincide',FALTA:'＋ falta cheque de finiquito',NOCOINCIDE:'⚠ no coincide',ILEGIBLE:'⚠ ilegible',REVISION_CONCEPTO:'Revisar concepto mixto o no identificado',REVISION_PAGO:'Revisar pago, no exige cheque',TRANSFERENCIA_FIN:'Excepción de transferencia'};
  $('cr-out').innerHTML=`
    <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <span class="imp-tag imp-COINCIDE">${c('OK')} coinciden</span>
      <span class="imp-tag imp-SINREGISTRO">${c('NOCOINCIDE')} no coinciden</span>
      <span class="imp-tag imp-CONFLICTO">${c('FALTA')} finiquitos sin cheque</span>
      <button class="btn" onclick="PLATINUM_PAGOS_SABADO.abrir(${Number(ns)})">Revisar nómina, transferencias y pendientes</button>
      ${c('ILEGIBLE')?`<span class="imp-tag imp-SINREGISTRO">${c('ILEGIBLE')} ilegibles</span>`:''}
    </div>
    <div class="imp-row head" style="grid-template-columns:1.5fr .8fr 1fr 1fr 1fr"><span>Trabajador</span><span>Tipo</span><span>Neto recibo</span><span>Cheque</span><span>Estado</span></div>
    ${rows.map(x=>`<div class="imp-row" style="grid-template-columns:1.5fr .8fr 1fr 1fr 1fr">
      <span><b>${esc(x.w?fullName(x.w):(x.d.nombre_archivo||'—'))}</b><br><span style="color:var(--mut);font-size:11px">#${(x.w&&x.w.no_trab)??'—'}</span></span>
      <span style="font-size:11.5px">${x.info.tipo==='FINIQUITO'?'<b style="color:var(--accent)">FINIQUITO</b>':x.info.tipo==='NOMINA'?'sueldo':'Por clasificar'}</span>
      <span>${x.info.neto!=null?'$'+money(x.info.neto):'<span style="color:var(--amber)">?</span>'}</span>
      <span>${x.chk?'$'+money(x.chk.importe):'—'}</span>
      <span class="imp-tag ${badge[x.estado]}">${lbl[x.estado]}</span>
    </div>`).join('')}
    <p style="font-size:11px;color:var(--mut);margin-top:8px">Un recibo no acredita pago bancario ni obliga a crear cheque de sueldo. La revisión de pagos distingue transferencias, parciales y cheques expedidos; los pendientes eliminados o cancelados no cuentan como cheque vigente.</p>`;
  $('cr-btn').classList.toggle('hide',!rows.some(x=>x.estado==='FALTA'&&x.tp==='FINIQUITO'&&x.w&&x.info.neto>0));
}
async function crCrearFaltantes(){
  const st=window._CR||{}; const falt=(st.rows||[]).filter(x=>x.estado==='FALTA'&&x.tp==='FINIQUITO'&&x.w&&x.info.neto>0&&!finTransDe(x.w,st.sem));
  if(!falt.length){toast('No hay finiquitos faltantes con monto legible.','err');return;}
  if(!window.PLATINUM_CHEQUES_PRERREGISTRO){toast('El asistente de cheques no terminó de cargar. Recarga la página.','err');return;}
  /* Cada finiquito se revisa y confirma en el asistente: el servidor fija obligación e importe
     (PREPARAR/CONFIRMAR, idempotente). Desde aquí no se inserta ningún cheque. */
  closeModal();
  return window.PLATINUM_CHEQUES_PRERREGISTRO.crear({candidatos:falt.map(x=>({obra_id:x.w.obra_id,semana:Number(st.ns),trabajador_id:x.w.id,concepto:'FINIQUITO',nota:'neto del recibo $'+money(x.info.neto)}))});
}
/* El importe prioriza CFDI timbrado y después NOI; sin NOI, PDF individual de la
   misma obra, semana, persona Y tipo. Nunca sustituir finiquito por sueldo. */
async function chqResolverNeto(c,opciones){
  if(!window.PLATINUM_FLOWS)return {error:'El flujo integrado no cargó. Recarga antes de expedir.'};
  return window.PLATINUM_FLOWS.resolverNeto(c,opciones);
}
function chqCapturaExistente(c,w,semana,tipo,neto){
  return !!(c?.id&&c.estatus==='PENDIENTE'&&!c.eliminado&&c.obra_id===OBRA?.id
    &&c.trabajador_id&&c.trabajador_id===w?.id&&normSem(c.semana)===normSem(semana)
    &&c.tipo_pago===tipo&&Number(c.importe)===Number(neto)&&Number(neto)>0);
}
function chqMostrarRespaldo(r,existente=false){
  const aviso=$('c-neto-fuente');if(!aviso)return;
  aviso.textContent=`Importe verificado: $${money(r.neto)} · ${typeof textoEstado==='function'?textoEstado(r.origen):r.origen} · ${typeof fechaClara==='function'?fechaClara(r.desde):r.desde} al ${typeof fechaClara==='function'?fechaClara(r.hasta):r.hasta}.`;
  if(r.advertencias?.length){const nota=document.createElement('div');nota.textContent=r.advertencias.join(' ');aviso.appendChild(nota);}
  if(r.reposicion){const nota=document.createElement('div');nota.textContent='Reposición disponible del cheque cancelado '+r.reposicion.numero+' · consecutivo '+r.reposicion.consecutivo+'. Al guardar se pedirá confirmar la reposición; el cancelado conservará su historial.';aviso.appendChild(nota);}
  if(existente){const texto=document.createElement('div');texto.textContent='Cheque existente: puedes capturar su número y consecutivo sin autorizar o reabrir el cierre. La vinculación al cierre se revisa por separado.';aviso.appendChild(texto);}
  if(!existente&&!r.reposicion&&r.expedicion&&!r.expedicion.requisitos_cierre_cumplidos){
    const texto=document.createElement('div');texto.textContent='Expedición pendiente: '+r.expedicion.pendiente;aviso.appendChild(texto);
    if(r.expedicion.cierre_id){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Revisar cierre S'+r.semana;
      b.onclick=()=>{if(confirm('Se abrirá el cierre sin guardar esta captura. Los números que acabas de escribir no se han registrado. ¿Continuar?'))window.PLATINUM_FLOWS.abrirCierre(r.expedicion.cierre_id);};aviso.appendChild(b);}
  }
}
/* Verificación de sólo lectura del cheque abierto: compara su importe guardado con NOI o recibo de la misma
   persona, semana y concepto. Nunca adopta ni guarda el importe: la corrección tiene su propio permiso. */
async function chqTraerRecibo(){
  const e=window._CHQ_FORM,previo=e&&CHEQUES.find(c=>c.id===e.id&&!c.eliminado);
  if(!previo){toast('Abre de nuevo el cheque.','err');return;}
  if(!previo.trabajador_id){toast('El cheque no tiene trabajador vinculado.','err');return;}
  const rec={id:previo.id,cierre_id:previo.cierre_id,obra_id:previo.obra_id,trabajador_id:previo.trabajador_id,semana:previo.semana,tipo_pago:previo.tipo_pago};
  const aviso=$('c-neto-fuente'),r=await chqResolverNeto(rec);
  if(!aviso||aviso!==$('c-neto-fuente')||window._CHQ_FORM!==e||rec.obra_id!==OBRA?.id)return;
  if(r.error)aviso.textContent=r.error;
  else if(Number(previo.importe)!==Number(r.neto))aviso.textContent='El respaldo '+(r.origen||'')+' indica $'+money(r.neto)+' y el cheque guarda $'+money(previo.importe)+'. No se cambiará automáticamente: revisa la conciliación o corrige el importe con su permiso.';
  else chqMostrarRespaldo(r,chqCapturaExistente(previo,{id:previo.trabajador_id},rec.semana,rec.tipo_pago,r.neto));
  if(r.diagnostico&&window.PLATINUM_ARCHIVO_RECIBOS){
   const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Revisar PDF, XML y NOI';
   b.onclick=()=>window.PLATINUM_ARCHIVO_RECIBOS.abrirCheque(rec,r.diagnostico,chqTraerRecibo,true);aviso.appendChild(b);
  }
  if(r.error){toast(r.error,'err');return;}
  toast(Number(previo.importe)===Number(r.neto)?`Importe $${money(r.neto)} verificado contra ${r.origen}.`:'El importe no coincide con el respaldo. No se modificó.',Number(previo.importe)===Number(r.neto)?'ok':'err');
}
function renderCheques(){if(!$('chq-tbody'))return $('gq-tbody')?window.PLATINUM_GESTION_CHEQUES.refrescar():window.PLATINUM_CONCILIADOR_SEMANAL?.refrescar();
  const rows=chqFiltered();
  if(!rows.length){$('chq-tbody').innerHTML='<tr><td colspan="10"><div class="empty"><div class="big">🧾</div>Sin cheques que coincidan.<br>Usa <b>＋ Nuevo cheque</b> (asistente controlado) o registra una baja con finiquito.</div></td></tr>';return;}
  $('chq-tbody').innerHTML=rows.map(c=>`
    <tr onclick="openChequeForm('${c.id}')">
      <td>${c.no_trab??''}</td>
      <td><b>${esc(c.nombre)}</b></td>
      <td>${esc(c.contratista)}</td>
      <td>${esc(c.semana)}</td>
      <td>${esc(c.periodo)}</td>
      <td>$${money(c.importe)}</td>
      <td>${c.tipo_pago==='FINIQUITO'?'<b style="color:var(--red)">FINIQUITO</b>':esc(c.tipo_pago)}</td>
      <td>${esc(c.num_cheque)||'<span style="color:var(--amber);font-weight:700">SIN NÚMERO</span>'}</td>
      <td>${esc(c.consecutivo)}</td>
      <td><span class="badge ${c.estatus}">${c.estatus}</span></td>
    </tr>`).join('');
}
/* Operaciones del cheque: sólo RPC del servidor (control_cheque_operar y cancelación), con la versión que entrega
   el servidor (PERMISOS/listar) y operacion_id estable. Transiciones: PENDIENTE → capturar folios (sigue PENDIENTE) →
   «Expedir» (registra el pago como hasta ahora) → «Marcar entregado» (acción explícita) o reunión de entrega.
   No hay selector de estatus. El alta va por el asistente controlado (89). */
function chqServicio(){const s=window.PLATINUM_CHEQUES_PRERREGISTRO?.servicio?.();if(!s)throw Error('El módulo de cheques no terminó de cargar. Recarga la página.');return s;}
function chqCurpMascara(c){const s=String(c||'').trim().toUpperCase();return s.length>=6?s.slice(0,4)+'••••••'+s.slice(-2):s?'••••':'';}
/* Las RPC devuelven un resumen (id, version, estatus, folios, importe…): se combina con la fila local completa. */
function chqIncorporar(q){
  const i=q?.id?CHEQUES.findIndex(c=>c.id===q.id):-1;
  if(i>=0&&CHEQUES[i].obra_id===OBRA?.id){
    const {version,...resto}=q,fila={...CHEQUES[i],...resto,updated_at:version??q.updated_at??CHEQUES[i].updated_at};
    window.PLATINUM_DATOS?.aplicar({table:'cheques',eventType:'UPDATE',new:fila});const j=CHEQUES.findIndex(c=>c.id===q.id);if(j>=0)CHEQUES[j]=fila;
  }
  window.PLATINUM_GESTION_CHEQUES?.refrescar();
}
function openChequeForm(id){
  if(!id){
    if(window.PLATINUM_CHEQUES_PRERREGISTRO)return window.PLATINUM_CHEQUES_PRERREGISTRO.crear({obra_id:OBRA?.id});
    toast('El asistente de cheques no terminó de cargar. Recarga la página.','err');return;
  }
  const c=CHEQUES.find(x=>x.id===id&&!x.eliminado);
  if(!c||c.obra_id!==OBRA?.id){toast('Actualiza el listado: el cheque no está disponible en este centro.','err');return;}
  const w=(WORKERS||[]).find(x=>x.id===c.trabajador_id),ro={extra:'readonly'},cid=esc(c.id);
  const estado={id:c.id,obra:c.obra_id,version:c.updated_at,permisos:null,ocupado:false,folios:[c.num_cheque,c.consecutivo].map(v=>String(v||'').trim()).join('|')};window._CHQ_FORM=estado;
  modal(`
    <div class="m-head"><h2>Cheque · ${esc(c.nombre)}</h2><span class="badge ${esc(c.estatus)}">${esc(c.estatus)}</span><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div class="grid" style="grid-template-columns:1fr 1fr 1fr">
        <div class="c2"><label>Trabajador</label><input id="c-nombre" value="${esc(c.nombre)}" readonly></div>
        ${fld('c-no_trab','No. trab.',c.no_trab??'',ro)}
        ${fld('c-curp','CURP',chqCurpMascara(c.curp||w?.curp),ro)}
        ${fld('c-contratista','Contratista',c.contratista||'',ro)}
        ${fld('c-puesto','Puesto',c.puesto||'',ro)}
        ${fld('c-semana','Semana',c.semana||'',ro)}
        ${fld('c-periodo','Periodo',c.periodo||'',ro)}
        ${fld('c-importe','Importe guardado ($)',c.importe??'',{type:'number',extra:'step="0.01" readonly'})}
        <div><label>Concepto</label><select id="c-tipo" disabled><option value="${esc(c.tipo_pago)}" selected>${c.tipo_pago==='FINIQUITO'?'FINIQUITO':'NÓMINA'}</option></select></div>
        <div style="display:flex;align-items:end"><button type="button" class="btn" style="width:100%;padding:8px;font-size:12px" onclick="chqTraerRecibo()" title="Compara con NOI o recibo de la misma semana y concepto">🧾 Verificar neto</button></div>
        <div class="c3" id="c-neto-fuente" style="font-size:12px;color:var(--amber)">Importe guardado: $${money(c.importe)}. Verificar neto sólo compara; no cambia el importe.</div>
        ${puedeEliminarCheque()&&c.estatus==='PENDIENTE'&&!c.num_cheque&&!c.consecutivo?`<div class="c3"><button type="button" class="btn" onclick="openCorregirImporteCheque('${cid}')">✎ Corregir importe manualmente</button></div>`:''}
        ${fld('c-num','Número de cheque',c.num_cheque||'',{hint:c.estatus==='PENDIENTE'?'Al guardar número y consecutivo el cheque pasa a EXPEDIDO automáticamente: el servidor valida el importe contra NOI o recibo y que la obligación no esté pagada; si no procede, no se guarda nada.':'Corregir folios no cambia el estatus: el cheque sigue '+c.estatus+'.',extra:'maxlength="80" disabled'})}
        ${fld('c-consec','No. consecutivo',c.consecutivo||'',{extra:'maxlength="80" disabled'})}
        <div class="c3" id="c-sugerido" style="font-size:12px;color:var(--mut)"></div>
        <div class="c3"><label>Observaciones</label><div id="c-obs" style="white-space:pre-wrap;font-size:12px">${esc(c.observaciones||'—')}</div></div>
        <div class="c3" id="c-permisos" role="status" style="font-size:12px">Comprobando las acciones permitidas…</div>
      </div>
    </div>
    <div class="m-foot">
      <button class="btn danger" id="c-eliminar" style="background:#7a1414;border-color:#7a1414;margin-right:auto" hidden disabled onclick="eliminarChequeErroneo('${cid}')">🗑 Eliminar captura</button>
      <button class="btn danger" id="c-cancelar" hidden disabled onclick="PLATINUM_CHEQUES_REPOSICION.cancelar('${cid}',{modo:'SIN_REPOSICION'})">Cancelar sin reponer</button>
      <button class="btn danger" id="c-reponer" hidden disabled onclick="PLATINUM_CHEQUES_REPOSICION.cancelar('${cid}',{modo:'REPOSICION'})">${c.estatus==='CANCELADO'?'Reponer':'Cancelar y reponer'}</button>
      <button class="btn" onclick="closeModal()">Volver</button>
      <button class="btn" id="c-expedir" hidden disabled onclick="chqExpedir('${cid}')">Expedir</button>
      <button class="btn" id="c-entregar" hidden disabled onclick="chqEntregar('${cid}')">Marcar entregado</button>
      <button class="btn dark" id="c-save" data-cheque-id="${cid}" disabled onclick="saveCheque('${cid}')">${c.estatus==='PENDIENTE'?'💾 Guardar y expedir':'💾 Guardar folios'}</button>
    </div>`,'md');
  for(const k of ['c-nombre','f-c-no_trab','f-c-curp','f-c-contratista','f-c-puesto','f-c-semana','f-c-periodo','f-c-importe'])if($(k))$(k).readOnly=true;
  if($('c-tipo'))$('c-tipo').disabled=true;
  return chqCargarPermisos(estado);
}
async function chqCargarPermisos(estado){
  const form=$('c-save');let p=null,error=null;
  try{p=await chqServicio().permisos(estado.id);}catch(e){error=e;}
  if(window._CHQ_FORM!==estado||$('c-save')!==form||OBRA?.id!==estado.obra)return;
  const box=$('c-permisos'),c=CHEQUES.find(x=>x.id===estado.id);
  if(error||!c){if(box)box.textContent='No se pudieron comprobar las acciones permitidas'+(error?': '+(typeof textoError==='function'?textoError(error):error.message):'')+'. Cierra y vuelve a abrir el cheque.';return;}
  estado.permisos=p;if(p.version)estado.version=p.version;
  const escribe=puedeEditarTrabajador(),folios=!!(String(c.num_cheque||'').trim()||String(c.consecutivo||'').trim());
  // Una acción no autorizada se retira del pie (no basta `hidden`); su motivo queda en la lista de abajo.
  const mostrar=(id,flag,extra=true)=>{const b=$(id);if(!b)return;const ok=escribe&&extra&&p.puede[flag];if(!ok){b.disabled=true;b.remove();return;}b.hidden=false;b.disabled=false;};
  mostrar('c-expedir','expedir');mostrar('c-entregar','entregar');mostrar('c-cancelar','cancelar');mostrar('c-reponer','reponer');mostrar('c-eliminar','eliminar',puedeEliminarCheque());
  const capturar=escribe&&p.puede.capturar;for(const k of ['f-c-num','f-c-consec','c-save'])if($(k))$(k).disabled=!capturar;
  if(capturar&&!folios&&typeof cfSugerirEn==='function')cfSugerirEn(estado.obra,'f-c-num','f-c-consec','c-sugerido');
  const cancelado=c.estatus==='CANCELADO';
  const nombres={capturar:'Capturar folios',expedir:'Expedir',entregar:'Marcar entregado',cancelar:'Cancelar sin reponer',reponer:cancelado?'Reponer':'Cancelar y reponer',eliminar:'Eliminar captura'};
  const bloqueos=Object.entries(nombres).filter(([k])=>!p.puede[k]).map(([k,n])=>`<li><b>${esc(n)}:</b> ${esc(p.motivo[k])}</li>`).join('');
  if(box)box.innerHTML=(bloqueos?`<b>Acciones no disponibles</b><ul>${bloqueos}</ul>`:'Todas las acciones del cheque están disponibles.')+
    (cancelado&&p.puede.reponer?'<p>Cheque cancelado sin reposición: <b>Reponer</b> crea su reposición PENDIENTE por el neto respaldado (NOI, recibo o CFDI timbrado) para capturar el nuevo número y consecutivo.</p>':
     !p.puede.eliminar&&folios&&(p.puede.cancelar||p.puede.reponer)?'<p>Tiene número o consecutivo: no se elimina. Usa <b>Cancelar sin reponer</b> o <b>Cancelar y reponer</b>.</p>':'')+(!escribe?'<p>Tu cuenta es de consulta.</p>':'');
}
/* Falló una operación del cheque. Si el servidor contestó, se dice su motivo. Si se perdió la respuesta, se relee el cheque: {q} cuando ya
   tiene lo que se pidió, o {texto} sin afirmar nada que no se comprobó. */
async function chqTrasError(err,id,listo,prefijo='',que='el cambio'){
  const texto=typeof textoError==='function'?textoError(err):err.message;
  const corte=err?.sinRespuesta||sinRespuesta(err),motivo={texto:prefijo&&!texto.startsWith(prefijo.replace(/:\s*$/,''))?prefijo+texto:texto};
  if(!corte&&!err?.releer)return motivo;
  let r;try{r=await sb.from('cheques').select('*').eq('id',id).maybeSingle();}catch(error){r={error};}
  if(!r||r.error)return corte?{texto:avisoDudoso(que),dudoso:true}:motivo;
  return r.data&&listo(r.data)?{q:r.data}:corte?{texto:'No se guardó porque se cortó la conexión. Vuelve a intentarlo: no se va a repetir.'}:motivo;
}
/* Guardar = folios físicos (CAPTURAR_FOLIOS con versión). 15/12/2026: con número y consecutivo un cheque PENDIENTE queda
   EXPEDIDO en la misma operación del servidor (o no se guarda nada); corregir folios de un EXPEDIDO conserva su estatus.
   No entrega ni modifica nómina o importe. */
async function saveCheque(id){
  if(!id)return openChequeForm(null);
  const e=window._CHQ_FORM,btn=$('c-save');
  if(!e||e.id!==id||!btn||btn.disabled||e.ocupado)return;
  const c=CHEQUES.find(x=>x.id===id&&!x.eliminado);
  if(!c||c.obra_id!==OBRA?.id||e.obra!==OBRA?.id){toast('Cambió el centro o el cheque. Ábrelo de nuevo.','err');return;}
  if(!e.permisos?.puede?.capturar){toast(e.permisos?.motivo?.capturar||'La captura de folios no está permitida para este cheque.','err');return;}
  const numero=String($('f-c-num')?.value||'').trim(),consecutivo=String($('f-c-consec')?.value||'').trim();
  const abierta=()=>window._CHQ_FORM===e&&$('c-save')===btn;
  const listo=(texto,tipo='ok')=>{const propia=abierta();if(propia)closeModal();toast((propia?'':c.nombre+': ')+texto,tipo);window.PLATINUM_GESTION_CHEQUES.refrescar();};
  const yaEstaban=q=>listo('Los folios ya estaban guardados; el cheque está '+String(q.estatus).toLowerCase()+'.');
  if(numero===String(c.num_cheque||'').trim()&&consecutivo===String(c.consecutivo||'').trim()){
    // Un intento anterior sí se guardó y sólo se perdió la respuesta: la lista ya trae los folios y no hay nada que corregir.
    if(numero&&consecutivo&&e.folios!==numero+'|'+consecutivo){yaEstaban(c);return;}
    toast('Los folios no cambiaron.','err');return;
  }
  if(!numero!==!consecutivo){toast('Captura el número de cheque y su consecutivo juntos.','err');return;}
  e.ocupado=true;markWrite();
  try{await ocupado(btn,async()=>{
    try{
      const out=await window.PLATINUM_GESTION_CHEQUES.guardarFolios(id,numero,consecutivo,e.version);
      const m=out.expedido?chqMensajeExpedido(out):{tipo:'ok',texto:'Folios corregidos. El cheque sigue '+out.estatus+'.'};
      listo(m.texto+(out.expedido?' Marca la entrega por separado cuando ocurra.':''),m.tipo);
    }catch(err){
      const r=await chqTrasError(err,id,q=>String(q.num_cheque||'').trim()===numero&&String(q.consecutivo||'').trim()===consecutivo,'No se guardaron los folios: ','los folios');
      if(r.q){chqIncorporar(r.q);yaEstaban(r.q);}else toast(r.texto,'err');
    }
  });}finally{e.ocupado=false;}
}
/* 09/12/2026 (R-11): el aviso de expedición depende de la aplicación que devolvió el servidor. Un cheque existente cuya
   persona tiene diferencias de respaldo (p. ej. CFDI sin verificación fiscal) o sin versión autorizada queda EXPEDIDO con la
   vinculación pendiente (registrar_cheque: REVISAR_VINCULACION_CHEQUE) y la obligación conserva su saldo. */
function chqMensajeExpedido(out){
  const a=out?.aplicacion;
  if(a?.id)return {tipo:'ok',texto:'Cheque expedido; el pago quedó aplicado a su obligación.'};
  if(a?.informada)return {tipo:'err',texto:'Cheque expedido, pero el pago NO se aplicó a su obligación: quedó con vinculación pendiente y el saldo sigue abierto. Ocurre cuando la persona tiene diferencias de respaldo por conciliar (NOI, recibo o CFDI sin verificación fiscal) o el cierre no tiene versión autorizada vigente. Al resolverlo, una cuenta VIP lo vincula en el Conciliador del periodo › «Vincular comprobantes · vista previa».'};
  return {tipo:'ok',texto:'Cheque expedido. Revisa en los saldos del cierre si el pago quedó aplicado.'};
}
/* «Expedir» es explícito: exige folios y el servidor valida importe contra la obligación o su fuente. */
async function chqExpedir(id){
  if(!puedeEditarTrabajador()){toast('Tu cuenta es de consulta.','err');return;}
  if(window._CHQ_EXPEDIR?.ocupado){toast('La expedición está en curso.','err');return;}
  const c=CHEQUES.find(x=>x.id===id&&!x.eliminado);
  if(!c||c.obra_id!==OBRA?.id){toast('Actualiza el listado: el cheque no está disponible en este centro.','err');return;}
  let p;try{p=await chqServicio().permisos(id);}catch(err){toast('No se pudo comprobar la expedición: '+err.message,'err');return;}
  if(OBRA?.id!==c.obra_id)return;
  if(!p.puede.expedir){toast(p.motivo.expedir||'El servidor no permite expedir este cheque.','err');return;}
  const estado={id,obra:c.obra_id,version:p.version||c.updated_at,ocupado:false};window._CHQ_EXPEDIR=estado;
  modal(`<div class="m-head"><h2>Expedir cheque</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><div class="kv"><b>Trabajador</b><span>#${esc(c.no_trab??'—')} ${esc(c.nombre)}</span></div><div class="kv"><b>Semana y concepto</b><span>${esc(c.semana)} · ${c.tipo_pago==='FINIQUITO'?'Finiquito':'Nómina'}</span></div>
    <div class="kv"><b>Número de cheque</b><span>${esc(c.num_cheque)}</span></div><div class="kv"><b>Consecutivo</b><span>${esc(c.consecutivo)}</span></div><div class="kv"><b>Importe</b><span>$${money(c.importe)}</span></div>
    <p class="fhint">Al expedir, el sistema registra la aplicación del pago a la obligación autorizada si el respaldo fiscal de la persona está conciliado; si no, el cheque queda expedido con la vinculación pendiente y el saldo abierto. La entrega física es una acción aparte: «Marcar entregado» o la reunión de entrega.</p><p id="chx-error" role="alert"></p></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Volver</button><button class="btn dark" id="chx-confirmar">Expedir cheque</button></div>`,'sm');
  const btn=$('chx-confirmar');
  btn.onclick=async()=>{
    if(estado.ocupado||window._CHQ_EXPEDIR!==estado||OBRA?.id!==estado.obra)return;
    estado.ocupado=true;markWrite();
    try{await ocupado(btn,async()=>{
      let out;try{out=await chqServicio().expedir({id,version:estado.version});}
      catch(err){
        const r=await chqTrasError(err,id,q=>['EXPEDIDO','ENTREGADO'].includes(q.estatus),'','la expedición');out=r.q;
        if(!out){if($('chx-confirmar')===btn)$('chx-error').textContent=r.texto;else toast(c.nombre+': '+r.texto,'err');return;}
      }
      // La respuesta sólo cierra su propia ventana: la que se haya abierto mientras tanto no se toca.
      if(window._CHQ_EXPEDIR===estado)delete window._CHQ_EXPEDIR;
      chqIncorporar(out);const propia=$('chx-confirmar')===btn;if(propia)closeModal();
      const m=chqMensajeExpedido(out);toast((propia?'':c.nombre+': ')+m.texto+' Marca la entrega por separado cuando ocurra.',m.tipo);
    },'Expidiendo…');}finally{estado.ocupado=false;}
  };
}
/* «Marcar entregado» es explícito y separado de expedir: sólo desde EXPEDIDO, con fecha (no futura) y nota opcional.
   La reunión de entrega conserva su propio registro. */
async function chqEntregar(id){
  if(!puedeEditarTrabajador()){toast('Tu cuenta es de consulta.','err');return;}
  if(window._CHQ_ENTREGA?.ocupado){toast('La entrega está en curso.','err');return;}
  const c=CHEQUES.find(x=>x.id===id&&!x.eliminado);
  if(!c||c.obra_id!==OBRA?.id){toast('Actualiza el listado: el cheque no está disponible en este centro.','err');return;}
  let p;try{p=await chqServicio().permisos(id);}catch(err){toast('No se pudo comprobar la entrega: '+err.message,'err');return;}
  if(OBRA?.id!==c.obra_id)return;
  if(!p.puede.entregar){toast(p.motivo.entregar||'El servidor no permite marcar este cheque como entregado.','err');return;}
  const hoy=today(),estado={id,obra:c.obra_id,version:p.version||c.updated_at,ocupado:false};window._CHQ_ENTREGA=estado;
  modal(`<div class="m-head"><h2>Marcar cheque entregado</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><div class="kv"><b>Trabajador</b><span>#${esc(c.no_trab??'—')} ${esc(c.nombre)}</span></div><div class="kv"><b>Cheque</b><span>Núm. ${esc(c.num_cheque)} · consecutivo ${esc(c.consecutivo)} · $${money(c.importe)}</span></div>
    <label>Fecha de entrega<input type="date" id="che-fecha" value="${hoy}" max="${hoy}"></label><label>Nota (opcional)<input id="che-nota" maxlength="1000" placeholder="Ejemplo: entregado en obra a la persona"></label>
    <p class="fhint">Sólo registra la entrega física de un cheque ya expedido; no cambia el pago ni los folios.</p><p id="che-error" role="alert"></p></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Volver</button><button class="btn dark" id="che-confirmar">Marcar entregado</button></div>`,'sm');
  const btn=$('che-confirmar');
  btn.onclick=async()=>{
    if(estado.ocupado||window._CHQ_ENTREGA!==estado||OBRA?.id!==estado.obra)return;
    const fecha=String($('che-fecha')?.value||'').trim();if(fecha&&fecha>hoy){$('che-error').textContent='La fecha de entrega no puede ser futura.';return;}
    const datos={fecha_entrega:fecha||null,nota:$('che-nota')?.value||''};
    estado.ocupado=true;markWrite();
    try{await ocupado(btn,async()=>{
      let out;try{out=await chqServicio().entregar({id,version:estado.version},datos);}
      catch(err){
        const r=await chqTrasError(err,id,q=>q.estatus==='ENTREGADO','','la entrega');out=r.q;
        if(!out){if($('che-confirmar')===btn)$('che-error').textContent=r.texto;else toast(c.nombre+': '+r.texto,'err');return;}
      }
      if(window._CHQ_ENTREGA===estado)window._CHQ_ENTREGA=null;
      chqIncorporar(out);if($('che-confirmar')===btn)closeModal();
      toast(`Entrega de ${c.nombre} registrada.`,'ok',{texto:'Deshacer',hacer:()=>chqDeshacerEntrega({id,version:out.version??out.updated_at,nombre:c.nombre})});
    });}finally{estado.ocupado=false;}
  };
}
/* «Deshacer» del aviso: regresa en un clic la entrega que se acaba de marcar. */
async function chqDeshacerEntrega(q,alTerminar){
  markWrite();
  let out;try{out=await chqServicio().corregirEntrega(q,'Deshecho al momento: se marcó por error');}
  catch(err){const r=await chqTrasError(err,q.id,x=>x.estatus==='EXPEDIDO','No se deshizo la entrega: ','el cambio');out=r.q;if(!out)toast(r.texto,'err');}
  if(out){chqIncorporar(out);toast(`${q.nombre}: el cheque volvió a «Expedido».`,'ok');}
  await alTerminar?.();
}
/* Entrega marcada por error: vuelve a EXPEDIDO con motivo. No cancela el cheque ni cambia pago o folios.
   La usan Gestión de Cheques y la reunión de entrega abierta; el acta de una reunión cerrada no se modifica. */
async function chqCorregirEntrega(q,alTerminar){
  if(!puedeEditarTrabajador()){toast('Tu cuenta es de consulta.','err');return;}
  let p;try{p=await chqServicio().permisos(q.id);}catch(err){toast('No se pudo comprobar la entrega: '+err.message,'err');return;}
  if(!p.puede.corregir_entrega){toast(p.motivo.corregir_entrega,'err');return;}
  const motivos=['Se marcó a la persona equivocada','El cheque todavía no se entrega'];
  modal2(`<div class="m-head"><h2>Corregir entrega</h2><button class="x" onclick="closeModal2()">×</button></div>
    <div class="m-body"><div class="kv"><b>Trabajador</b><span>#${esc(q.no_trab??'—')} ${esc(q.nombre)}</span></div><div class="kv"><b>Cheque</b><span>Núm. ${esc(q.num_cheque)} · consecutivo ${esc(q.consecutivo)} · $${money(q.importe)}</span></div>
    <label>Motivo *<select id="chc-motivo">${motivos.map(m=>`<option>${m}</option>`).join('')}<option value="">Otro (escríbelo)</option></select></label><input id="chc-otro" maxlength="500" placeholder="Detalle (obligatorio si eliges Otro)" aria-label="Detalle del motivo" style="margin-top:8px">
    <p class="fhint">El cheque vuelve a «Expedido» para entregarlo a su dueño. No se cancela ni cambia el pago ni los folios.</p><p id="chc-error" role="alert"></p></div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Volver</button><button class="btn dark" id="chc-confirmar">Regresar a expedido</button></div>`,'sm');
  const btn=$('chc-confirmar');
  btn.onclick=async()=>{
    const motivo=[$('chc-motivo').value,$('chc-otro').value.trim()].filter(Boolean).join(': ');
    if(motivo.length<5){$('chc-error').textContent='Escribe el motivo (mínimo 5 caracteres).';$('chc-otro').focus();return;}
    markWrite();
    await ocupado(btn,async()=>{
      let out;try{out=await chqServicio().corregirEntrega({id:q.id,version:p.version},motivo);}
      catch(err){
        const r=await chqTrasError(err,q.id,x=>x.estatus==='EXPEDIDO','','la corrección');out=r.q;
        if(!out){if($('chc-confirmar')===btn)$('chc-error').textContent=r.texto;else toast(q.nombre+': '+r.texto,'err');return;}
      }
      chqIncorporar(out);if($('chc-confirmar')===btn)closeModal2();toast(`${q.nombre}: el cheque volvió a «Expedido».`,'ok');await alTerminar?.();
    });
  };
}
/* Eliminar = retiro lógico (papelera) de una captura PENDIENTE sin número, consecutivo, aplicación, entrega ni pago.
   El servidor decide (PERMISOS) y la obligación queda pendiente. Con folios se ofrece cancelar, nunca eliminar. */
async function eliminarChequeErroneo(id){
  if(!puedeEliminarCheque()){toast('No tienes permiso para eliminar cheques.','err');return;}
  const c=CHEQUES.find(x=>x.id===id&&!x.eliminado); if(!c)return;
  if(c.obra_id!==OBRA?.id){toast('Abre el centro del cheque para retirarlo.','err');return;}
  let p;try{p=await chqServicio().permisos(id);}catch(error){toast('No se pudo comprobar si la captura puede retirarse: '+error.message,'err');return;}
  if(OBRA?.id!==c.obra_id||!CHEQUES.some(x=>x.id===id&&!x.eliminado))return;
  const folios=!!(String(c.num_cheque||'').trim()||String(c.consecutivo||'').trim()),cid=esc(id);
  if(!p.puede.eliminar){
    delete window._CHQ_ELIMINACION;
    modal(`<div class="m-head"><h2>Eliminar captura no disponible</h2><button class="x" onclick="closeModal()">×</button></div>
      <div class="m-body"><p role="alert"><b>Motivo:</b> ${esc(p.motivo.eliminar)}</p>
      ${folios?'<p>Este cheque tiene número o consecutivo: un cheque físico no se elimina. Cancélalo sin reponer o con reposición; el original conserva sus folios e historial.</p>':'<p>Sólo se retira una captura PENDIENTE sin número, consecutivo, aplicación de pago, entrega ni pago bancario exitoso.</p>'}</div>
      <div class="m-foot"><button class="btn" onclick="closeModal()">Volver</button>${puedeEditarTrabajador()&&p.puede.cancelar?`<button class="btn danger" id="del-cancelar" onclick="PLATINUM_CHEQUES_REPOSICION.cancelar('${cid}',{modo:'SIN_REPOSICION'})">Cancelar sin reponer</button>`:''}${puedeEditarTrabajador()&&p.puede.reponer?`<button class="btn danger" id="del-reponer" onclick="PLATINUM_CHEQUES_REPOSICION.cancelar('${cid}',{modo:'REPOSICION'})">${c.estatus==='CANCELADO'?'Reponer':'Cancelar y reponer'}</button>`:''}</div>`,'md');
    return;
  }
  window._CHQ_ELIMINACION={id,obra:c.obra_id,version:p.version||c.updated_at};
  modal(`
    <div class="m-head"><h2>🗑 Eliminar captura de cheque</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p class="fhint">Registro sin número ni consecutivo: se retira del listado operativo y no se marca CANCELADO. La obligación de pago queda pendiente y se conserva la auditoría.</p>
      <p style="font-size:13px">La captura irá a la <b>papelera</b>: dejará de aparecer en la lista, los conteos y las exportaciones.</p>
      <div class="kv"><b>Trabajador</b><span>${esc(c.nombre)||'—'}</span></div>
      <div class="kv"><b>Semana y concepto</b><span>${esc(c.semana)} · ${c.tipo_pago==='FINIQUITO'?'Finiquito':'Nómina'}</span></div>
      <div class="kv"><b>Importe</b><span>$${money(c.importe)}</span></div>
      <div class="kv"><b>Estatus</b><span>${esc(c.estatus)}</span></div>
      <label style="margin-top:12px">Motivo obligatorio (10 caracteres o más; queda registrado)</label>
      <input id="del-motivo" maxlength="1000" placeholder="Ej. finiquito pagado por transferencia; cheque nunca llenado">
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Volver</button>
      <button class="btn danger" style="background:#7a1414;border-color:#7a1414" id="del-chq-btn" onclick="doEliminarCheque('${cid}')">🗑 Sí, retirar captura</button>
    </div>`,'md');
}
async function doEliminarCheque(id){
  if(!puedeEliminarCheque()){toast('No tienes permiso para eliminar cheques.','err');return;}
  const motivo=String($('del-motivo')?.value||'').trim();
  if(motivo.length<10){toast('Describe el motivo del retiro (10 caracteres o más).','err');return;}
  const captura=window._CHQ_ELIMINACION;
  if(!captura||captura.id!==id||captura.obra!==OBRA?.id){toast('Vuelve a abrir la confirmación del retiro.','err');return;}
  const btn=$('del-chq-btn');if(!btn||btn.disabled)return;
  markWrite();let r;
  await ocupado(btn,async()=>{
    try{r=await chqServicio().eliminar({id,version:captura.version},motivo);}
    catch(error){const x=await chqTrasError(error,id,q=>q.eliminado===true,'No se confirmó la operación: ','el retiro');if(x.q)r={cheque:x.q,obligacion:null};else toast(x.texto,'err');}
  },'Retirando…');
  if(!r)return;
  if(window._CHQ_ELIMINACION===captura)delete window._CHQ_ELIMINACION;
  const o=r.obligacion,estado=o?.estado?(typeof textoEstado==='function'?textoEstado(o.estado):o.estado).toLowerCase():'pendiente';
  if($('del-chq-btn')===btn)closeModal();toast('Captura retirada; la obligación queda '+estado+(o?.saldo!=null?' con saldo $'+money(o.saldo):'')+'. Pagos y comprobantes conservados.','ok');
  try{
    await loadObraData(OBRA.id);
    if($('pg-out')&&PAGOIMP)pgRender();
    else if($('cp-out'))cpBuild();
  }catch(error){toast('La captura sí se retiró, pero no se pudo actualizar el listado. Recarga la página.','err');}
}
function chqTotales(filas){
  const grupo=c=>c.eliminado?'EN PAPELERA':String(c.estatus||'').toUpperCase()==='CANCELADO'?'TOTAL CANCELADO':'TOTAL VIGENTE';
  return ['TOTAL VIGENTE','TOTAL CANCELADO','EN PAPELERA'].map(nombre=>{const l=filas.filter(c=>grupo(c)===nombre);
    return {nombre,n:l.length,importe:redondearCentavos(l.reduce((a,c)=>a+(Number(c.importe)||0),0))};}).filter((t,i)=>!i||t.n);
}
function exportCheques(filas=null){
  const rows_=Array.isArray(filas)?filas:chqFiltered();
  if(!rows_.length){toast('No hay cheques con los filtros actuales.','err');return;}
  // 21/12/2026: con filas de Gestión de Cheques (traen `escaneo` del servidor) se agregan ESCANEADO y FECHA DE ESCANEO.
  const conEsc=rows_.some(c=>c&&c.escaneo&&typeof c.escaneo==='object'&&c.escaneo.estado);
  const ESC={ESCANEADO:'SÍ',REVISAR:'VOLVER A ESCANEAR',POR_ESCANEAR:'NO',NO_APLICA:'SIN FOLIOS'};
  const fEsc=v=>{const d=v?new Date(v):null;return d&&!isNaN(d.getTime())?d.toLocaleDateString('es-MX',{timeZone:'America/Mexico_City',day:'2-digit',month:'2-digit',year:'numeric'}):'';};
  const extra=c=>conEsc?[c.escaneo?.estado==='NO_APLICA'&&c.eliminado?'EN PAPELERA':ESC[c.escaneo?.estado]||'',c.escaneo?.estado==='ESCANEADO'||c.escaneo?.estado==='REVISAR'?fEsc(c.escaneo.en):'']:[];
  const rows=[],styles=[],n=conEsc?14:12;
  rows.push([`CONTROL DE CHEQUES — ${OBRA.nombre} — ${new Date().toLocaleDateString('es-MX')}`]); styles.push(ST.title);
  rows.push(['NO. TRAB.','CONTRATISTA','NOMBRE COMPLETO','PUESTO','CURP','SEMANA','PERIODO','IMPORTE','TIPO PAGO','NÚMERO DE CHEQUE','CONSECUTIVO','ESTATUS',...(conEsc?['ESCANEADO','FECHA DE ESCANEO']:[])]); styles.push(ST.head);
  const rs=[ST.cellC,ST.cellC,ST.cell,ST.cell,ST.cellC,ST.cellC,ST.cellC,ST.money,ST.cellC,ST.cellC,ST.cellC,ST.cellC,...(conEsc?[ST.cellC,ST.cellC]:[])];
  const rsP=[ST.fin,ST.fin,ST.fin,ST.fin,ST.fin,ST.fin,ST.fin,ST.finMoney,ST.fin,ST.fin,ST.fin,ST.fin,...(conEsc?[ST.fin,ST.fin]:[])];
  rows_.forEach(c=>{rows.push([c.no_trab??'',c.contratista,c.nombre,c.puesto,c.curp,c.semana,c.periodo,Number(c.importe)||0,c.tipo_pago,c.num_cheque,c.consecutivo,c.estatus,...extra(c)]);
    styles.push(c.estatus==='PENDIENTE'?rsP:rs);});
  // Un cheque cancelado (aunque ya tenga reposición) o en papelera no es dinero vigente: se suma aparte.
  chqTotales(rows_).forEach(t=>{rows.push(['','','','','','',`${t.nombre} (${t.n})`,t.importe,'','','','',...(conEsc?['','']:[])]); styles.push([ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.totalMoney,ST.total,ST.total,ST.total,ST.total,...(conEsc?[ST.total,ST.total]:[])]);});
  const ws=buildSheet(rows,styles,[9,14,36,24,20,8,24,13,12,16,13,12,...(conEsc?[18,16]:[])],[{s:{r:0,c:0},e:{r:0,c:n-1}}],[{hpt:26},{hpt:24}]);
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,'CHEQUES');
  dl(wb,`CHEQUES_${OBRA.nombre.slice(0,20).replace(/\s+/g,'_')}_${today()}.xlsx`);
  toast(`Excel de cheques generado: ${rows_.length} registros.`,'ok');
}

/* 07/12/2026 (cheques): funciones originales conservadas por compatibilidad. La ficha es de sólo lectura y el trabajador
   se elige por trabajador_id en el asistente controlado (89); la unicidad la garantiza el servidor (≤1 cheque activo por
   obligación y por centro+trabajador+semana+concepto). Ya no autocompletan por nombre ni deciden duplicados por nombre. */
function chqAutofill(){}
function chequeDuplicado(rec,idActual){
  const sem=normSem(rec&&rec.semana);
  if(!sem||!rec.trabajador_id)return null;
  if(String(rec.estatus||'').toUpperCase()==='CANCELADO')return null;
  return (CHEQUES||[]).find(c=>c.id!==idActual&&!c.eliminado&&String(c.estatus||'').toUpperCase()!=='CANCELADO'
    &&c.trabajador_id===rec.trabajador_id&&(!rec.obra_id||c.obra_id===rec.obra_id)
    &&String(c.tipo_pago||'')===String(rec.tipo_pago||'')&&normSem(c.semana)===sem)||null;
}
