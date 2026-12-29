/* ---------- v21: CONTRATISTAS / REGISTRO REPSE ----------
   Bitácora 100% interna: NO envía, consulta ni registra nada en STPS,
   SAT o IMSS. Solo ayuda a no perder de vista el folio y la vigencia
   del registro REPSE de cada contratista. Verifica siempre el folio
   real en repse.stps.gob.mx — este módulo no lo valida por ti. */
let CONTRATISTAS_ERROR='';
async function cargarContratistas(){
  const {data,error}=await sb.from('contratistas').select('*');
  CONTRATISTAS_ERROR=error?(typeof textoError==='function'?textoError(error):error.message)||'el servidor no respondió':'';
  if(!error)CONTRATISTAS=data||[];
}
/* El nombre de contratista es único para toda la empresa y el registro automático no queda ligado a un centro: sólo puede
   hacerlo quien ve todos los centros. Las demás cuentas usan «Añadir contratista», que sí lo liga a su centro. */
async function sincronizarContratistas(){
  if(!puedeEditarTrabajador()||typeof esVip==='function'&&!esVip())return;
  // agrega solos a la tabla los contratistas nuevos que aparezcan al capturar
  // trabajadores — no borra ni modifica los que ya existen.
  const nombres=[...new Set(WORKERS.map(w=>(w.contratista||'').trim()).filter(Boolean))];
  const nuevos=nombres.filter(n=>!CONTRATISTAS.some(c=>c.nombre===n));
  if(!nuevos.length)return;
  try{
    const {error}=await sb.from('contratistas').upsert(nuevos.map(n=>({nombre:n,creado_por:USER.email})),{onConflict:'nombre',ignoreDuplicates:true});
    if(error)return;
    await cargarContratistas();
  }catch(e){/* no es crítico: se reintenta en la próxima carga */}
}
function repseEstatus(c){
  if(c.repse_no_aplica)return 'NO APLICA';
  if(!c.repse_vigencia)return 'SIN CAPTURAR';
  const hoy=today(), en30=new Date(Date.parse(hoy+'T12:00:00Z')+30*86400000).toISOString().slice(0,10);
  if(c.repse_vigencia<hoy)return 'VENCIDO';
  if(c.repse_vigencia<=en30)return 'POR VENCER';
  return 'VIGENTE';
}
async function openContratistas(){
  const obra=OBRA?.id,uid=USER?.id,turno=typeof NAV_MENU_ACCION==='undefined'?null:NAV_MENU_ACCION;
  await cargarContratistas();
  if(obra!==OBRA?.id||uid!==USER?.id||typeof NAV_MENU_ACCION!=='undefined'&&turno!==NAV_MENU_ACCION)return;
  const editar=puedeEditarTrabajador();
  modal(`
    <div class="m-head"><h2>🪪 Contratistas — Registro REPSE</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div style="background:var(--blue-bg);border-radius:8px;padding:12px 14px;margin-bottom:14px;font-size:12.5px;line-height:1.7">
        Control interno del <b>Registro de Prestadoras de Servicios Especializados u Obras Especializadas (REPSE)</b>.
        <b>Esto NO envía ni consulta nada ante STPS, SAT o IMSS</b> — es tu bitácora para no dejar vencer un registro.
        Como Platinum es constructora, no puede subcontratar personal de construcción: los trabajadores de tus
        cuadrillas se <b>absorben como personal directo</b> tuyo, por eso la mayoría de estos nombres deben marcarse
        "Absorbido (no aplica REPSE)". Solo un <b>subcontratista real de servicio especializado ajeno a la
        construcción</b> (por ejemplo TRANSELECTRICA, vinculado al SIROC de la obra donde trabaja) requiere REPSE de
        verdad. Verifica siempre el folio en <a href="https://repse.stps.gob.mx" target="_blank">repse.stps.gob.mx</a>
        y confirma con tu contador o abogado laboral cualquier duda sobre un caso específico.
      </div>
      <div class="${editar?'':'hide'}" style="margin-bottom:10px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn dark" onclick="toggleNuevoContratista()">＋ Añadir contratista</button>
        <button class="btn" style="white-space:normal" onclick="unaVez(this,marcarAbsorbidosMasivo)">✔ Marcar como "Absorbido" a todos los que no tengan REPSE capturado</button>
      </div>
      <div id="ctr-nuevo" class="hide" style="border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:12px;background:var(--bg)">
        <div class="sect" style="margin-top:0">Nuevo contratista</div>
        <div class="grid" style="grid-template-columns:2fr 1fr 1fr">
          <div><label>Nombre del contratista *</label><input id="cn-nombre" placeholder="EJ. ELECTRIFICACIONES DEL CENTRO"></div>
          <div><label>RFC (opcional)</label><input id="cn-rfc"></div>
          <div><label>Situación</label><select id="cn-tipo" onchange="$('cn-repse-campos').classList.toggle('hide',this.value!=='REPSE')">
            <option value="ABSORBIDO">Absorbido (personal directo, no aplica REPSE)</option>
            <option value="REPSE">Subcontratista real con REPSE</option>
          </select></div>
        </div>
        <div id="cn-repse-campos" class="hide">
          <div class="grid" style="grid-template-columns:1fr 1fr 1fr 1fr;margin-top:8px">
            <div><label>Folio registro REPSE</label><input id="cn-reg"></div>
            <div><label>Actividad registrada</label><input id="cn-act"></div>
            <div><label>Vigencia hasta</label><input id="cn-vig" type="date"></div>
            <div class="${esVip()?'':'hide'}"><label>Vinculado al SIROC de la obra</label><select id="cn-obra">${contratistaObras('')}</select></div>
          </div>
        </div>
        ${esVip()?'':`<div style="margin-top:8px"><label>Centro de trabajo</label><select id="cn-centro">${contratistaObras(OBRA?.id)}</select><div class="fhint">Tu usuario registra contratistas de los centros que tiene asignados.</div></div>`}
        <div style="margin-top:8px"><label>Notas (opcional)</label><input id="cn-notas"></div>
        <div style="margin-top:10px;text-align:right">
          <button class="btn" onclick="toggleNuevoContratista()">Cancelar</button>
          <button class="btn dark" onclick="unaVez(this,crearContratista)">💾 Guardar contratista</button>
        </div>
        <div class="fhint" style="margin-top:8px">Al guardarlo, el nombre queda disponible de inmediato en el campo "Contratista" de las altas de trabajadores${esVip()?' en cualquier obra':''}. En cuanto le captures gente, saldrá automáticamente en la proyección general y en la proyección por contratista.</div>
      </div>
      <div id="ctr-lista"></div>
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  renderContratistasLista();
}
/* Opciones de centro: quien no ve todos los centros siempre debe elegir uno de los suyos. */
function contratistaObras(id){
  return (esVip()||!id?'<option value="">— sin vincular —</option>':'')+OBRAS.map(o=>`<option value="${o.id}" ${o.id===id?'selected':''}>${esc(o.nombre)}</option>`).join('');
}
function contratistaFallo(error){
  if(error.code==='23505')return 'Ese nombre ya está registrado en otro centro. Pide al administrador que lo vincule también al tuyo.';
  return motivoNoGuardado(error,'No se guardó el contratista: ');
}
function toggleNuevoContratista(){
  const d=$('ctr-nuevo'); d.classList.toggle('hide');
  if(!d.classList.contains('hide'))$('cn-nombre').focus();
}
async function crearContratista(){
  const nombre=($('cn-nombre').value||'').trim().toUpperCase();
  if(!nombre){toast('Escribe el nombre del contratista.','err');return;}
  if(CONTRATISTAS.some(c=>c.nombre===nombre)){toast('Ese contratista ya existe en la lista.','err');return;}
  // Todo se lee antes de guardar: mientras contesta el servidor la ventana puede haberse vuelto a pintar.
  const esRepse=$('cn-tipo').value==='REPSE',campo=$('cn-nombre'),op=campo._op||(campo._op=nuevaOperacion());
  markWrite();
  const {error}=await guardarNuevo('contratistas',{
    nombre,
    rfc:($('cn-rfc').value||'').trim().toUpperCase(),
    repse_no_aplica:!esRepse,
    repse_registro:esRepse?($('cn-reg').value||'').trim().toUpperCase():'',
    repse_actividad:esRepse?($('cn-act').value||'').trim().toUpperCase():'',
    repse_vigencia:esRepse?($('cn-vig').value||null):null,
    obra_id:esVip()?(esRepse?($('cn-obra').value||null):null):($('cn-centro')?.value||OBRA?.id||null),
    notas:($('cn-notas').value||'').trim().toUpperCase(),
    creado_por:USER.email
  },op,{que:'el contratista'});
  if(error&&error.code!=='23505'){toast(contratistaFallo(error),'err');return;}
  await cargarContratistas();
  // El nombre ya existía: sólo es de otro centro si no aparece entre los que este usuario puede ver.
  if(error&&!CONTRATISTAS.some(c=>c.nombre===nombre)){toast(contratistaFallo(error),'err');return;}
  toast(error?`"${nombre}" ya estaba registrado en tu lista: no se duplicó. Revisa sus datos abajo.`:`Contratista "${nombre}" registrado${esRepse?' con REPSE':' como absorbido'} — ya puedes asignarle trabajadores en las altas.`,'ok');
  campo._op=null;
  if($('cn-nombre')!==campo)return updateAlertas(); // la ventana ya no está: no hay campos que limpiar
  ['cn-nombre','cn-rfc','cn-reg','cn-act','cn-vig','cn-notas'].forEach(id=>{if($(id))$(id).value='';});
  toggleNuevoContratista();
  renderContratistasLista();
  updateAlertas();
}
/* Lo escrito en otros renglones y todavía sin guardar se conserva al volver a pintar la lista. */
function contratistasBorradores(guardado){
  const m=new Map();
  for(const caja of document.querySelectorAll('#ctr-lista [data-ctr]')){
    if(caja.dataset.ctr===guardado)continue;
    const c=CONTRATISTAS_LISTA.get(caja.dataset.ctr);if(!c)continue;
    const campos=[...caja.querySelectorAll('[data-campo]')].map(x=>[x.dataset.campo,x.type==='checkbox'?x.checked:x.value]).filter(([k,v])=>v!==c[k]);
    if(campos.length)m.set(caja.dataset.ctr,campos);
  }
  return m;
}
let CONTRATISTAS_LISTA=new Map();
function renderContratistasLista(guardado=null){
  if(!$('ctr-lista'))return;
  if(CONTRATISTAS_ERROR){
    $('ctr-lista').innerHTML=`<div class="empty" role="alert">No se pudo leer la lista de contratistas: ${esc(CONTRATISTAS_ERROR)}. No significa que no haya registros.<br><button class="btn" style="margin-top:10px" onclick="this.disabled=true;cargarContratistas().then(()=>renderContratistasLista())">Reintentar</button></div>`;
    return;
  }
  const borradores=contratistasBorradores(guardado),editar=puedeEditarTrabajador();
  const rows=[...CONTRATISTAS].sort((a,b)=>a.nombre.localeCompare(b.nombre));
  const colEst={VIGENTE:'#1e7b34','POR VENCER':'#b36b00',VENCIDO:'#b3261e','SIN CAPTURAR':'#6b7280','NO APLICA':'#6b7280'};
  $('ctr-lista').innerHTML=rows.length?rows.map((c,i)=>{
    const est=repseEstatus(c);
    return `<div class="hist-item" data-ctr="${c.id}" data-version="${esc(c.updated_at||'')}">
      <div class="hist-top"><span class="who">${esc(c.nombre)}</span><span class="badge" style="background:${colEst[est]};color:#fff">${est==='NO APLICA'?'ABSORBIDO':est}</span></div>
      <div class="grid" style="grid-template-columns:1fr 1fr 1fr 1fr;margin-top:8px">
        <div><label>RFC</label><input id="ctr-rfc-${i}" data-campo="rfc" ${editar?'':'disabled'} value="${esc(c.rfc||'')}"></div>
        <div><label>Folio registro REPSE</label><input id="ctr-reg-${i}" data-campo="repse_registro" ${editar?'':'disabled'} value="${esc(c.repse_registro||'')}"></div>
        <div><label>Actividad registrada</label><input id="ctr-act-${i}" data-campo="repse_actividad" ${editar?'':'disabled'} value="${esc(c.repse_actividad||'')}"></div>
        <div><label>Vigencia hasta</label><input id="ctr-vig-${i}" data-campo="repse_vigencia" ${editar?'':'disabled'} type="date" value="${(c.repse_vigencia||'').slice(0,10)}"></div>
      </div>
      <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:8px">
        <div><label style="display:flex;align-items:center;gap:6px;font-size:12px;text-transform:none;margin-top:8px">
          <input type="checkbox" id="ctr-na-${i}" data-campo="repse_no_aplica" ${editar?'':'disabled'} style="width:auto" ${c.repse_no_aplica?'checked':''}> Absorbido como personal directo de Platinum (NO aplica REPSE)
        </label></div>
        <div><label>Vinculado al SIROC de la obra</label><select id="ctr-obra-${i}" data-campo="obra_id" ${editar?'':'disabled'}>${contratistaObras(c.obra_id)}</select></div>
      </div>
      <div style="margin-top:6px"><label>Notas</label><input id="ctr-not-${i}" data-campo="notas" ${editar?'':'disabled'} value="${esc(c.notas||'')}"></div>
      ${editar?`<div style="margin-top:8px;text-align:right"><button class="btn dark" style="padding:4px 12px;font-size:12px" onclick="unaVez(this,()=>guardarContratista('${c.id}',${i}))">💾 Guardar</button></div>`:''}
    </div>`;
  }).join(''):`<div class="empty">${esVip()?'Sin contratistas registrados todavía — se llenan solos según captures trabajadores.':`Tus centros no tienen contratistas registrados. ${editar?'Usa «Añadir contratista» o pide':'Pide'} al administrador que vincule los existentes.`}</div>`;
  CONTRATISTAS_LISTA=new Map(rows.map(c=>[c.id,{rfc:c.rfc||'',repse_registro:c.repse_registro||'',repse_actividad:c.repse_actividad||'',repse_vigencia:(c.repse_vigencia||'').slice(0,10),repse_no_aplica:!!c.repse_no_aplica,obra_id:c.obra_id||'',notas:c.notas||''}]));
  for(const [id,campos] of borradores)for(const [k,v] of campos)CAPTURA.restaurar(document.querySelector(`#ctr-lista [data-ctr="${id}"] [data-campo="${k}"]`),v);
}
const CONTRATISTA_CAMPOS={rfc:'RFC',repse_registro:'Folio REPSE',repse_actividad:'Actividad',repse_vigencia:'Vigencia',repse_no_aplica:'Absorbido',obra_id:'Centro',notas:'Notas'};
async function guardarContratista(id,i){
  markWrite();
  const upd={
    rfc:($('ctr-rfc-'+i).value||'').trim().toUpperCase(),
    repse_registro:($('ctr-reg-'+i).value||'').trim().toUpperCase(),
    repse_actividad:($('ctr-act-'+i).value||'').trim().toUpperCase(),
    repse_vigencia:$('ctr-vig-'+i).value||null,
    repse_no_aplica:$('ctr-na-'+i).checked,
    obra_id:$('ctr-obra-'+i).value||null,
    notas:($('ctr-not-'+i).value||'').trim().toUpperCase(),
    actualizado_por:USER.email
  };
  // Se guarda sobre la versión que se está viendo: el folio que otra persona capturó mientras tanto no regresa al anterior.
  const caja=document.querySelector(`#ctr-lista [data-ctr="${id}"]`),visto=CONTRATISTAS_LISTA.get(id)||{};
  const {error,ajeno}=await guardarCaptura('contratistas',id,upd,caja?.dataset.version||null,caja?._enviados||(caja?caja._enviados=[]:[]),{que:'el contratista'});
  if(ajeno){
    const mio=Object.keys(CONTRATISTA_CAMPOS).filter(k=>String(upd[k]??'')!==String(visto[k]??''));
    await cargarContratistas();renderContratistasLista();
    const hoy=CONTRATISTAS_LISTA.get(id),dos=hoy?mio.filter(k=>hoy[k]!==visto[k]):[];
    toast(hoy?`No se guardó: otra persona cambió este contratista mientras lo tenías abierto. Ya se ve su cambio y se conservó lo que escribiste${dos.length?`. Los dos cambiaron ${dos.map(k=>`${CONTRATISTA_CAMPOS[k]} (ahora dice «${k==='obra_id'?OBRAS.find(o=>o.id===hoy[k])?.nombre||'sin vincular':k==='repse_vigencia'?fmtD(hoy[k])||'sin fecha':typeof hoy[k]==='boolean'?(hoy[k]?'sí':'no'):hoy[k]||'vacío'}»)`).join(', ')}`:''}. Revisa y vuelve a guardar.`:'No se guardó: ese contratista ya no aparece en tu lista.','err');return;
  }
  if(error){toast(contratistaFallo(error),'err');return;}
  await cargarContratistas();
  renderContratistasLista(id);
  toast('Contratista actualizado.','ok');
  updateAlertas();
}
async function marcarAbsorbidosMasivo(){
  const candidatos=CONTRATISTAS.filter(c=>!c.repse_no_aplica&&!c.repse_registro&&!c.repse_vigencia);
  if(!candidatos.length){toast('No hay contratistas pendientes por marcar.','err');return;}
  if(!confirm(`Se van a marcar ${candidatos.length} contratista(s) como "Absorbido (no aplica REPSE)":\n\n${candidatos.map(c=>c.nombre).join(', ')}\n\nNo se tocará ningún contratista que ya tenga folio o vigencia REPSE capturados. ¿Continuar?`))return;
  markWrite();
  const {data:hechos,error}=await sb.from('contratistas').update({repse_no_aplica:true,actualizado_por:USER.email}).in('id',candidatos.map(c=>c.id)).select('id');
  if(error){toast('Error: '+error.message,'err');return;}
  const n=(hechos||[]).length;
  toast(n<candidatos.length?`Se marcaron ${n} de ${candidatos.length} contratista(s): el resto no se guardó con tu usuario.`:`${n} contratista(s) marcados como absorbidos.`,n<candidatos.length?'err':'ok');
  await cargarContratistas();
  renderContratistasLista();
  updateAlertas();
}

/* ---------- ALERTAS ---------- */
/* Semanas (las 8 más recientes hasta la actual con pagos) que tienen pago GLOBAL: son las que revisa la alerta
   «sin pago». Función pura de los pagos para poder precargar sus desgloses antes de publicar la lectura. */
function alertasSemanasPagoGlobal(pagos=PAGOS,hoyW=isoWeekDe(OBRA,new Date())){
  const lista=pagos||[],porSemana=new Map();
  for(const p of lista){const k=normSem(p.semana);let l=porSemana.get(k);if(!l)porSemana.set(k,l=[]);l.push(p);}
  // Las quincenas (2701…) y las claves NOI no se comparan con el número de la semana en curso: cuentan por su fecha del calendario.
  const eq=n=>{let p=null;try{p=window.PLATINUM_PERIODOS?.resolver?.(OBRA?.id,{semana:n});}catch(e){}return p?hoyW+Math.floor((Date.parse(p.desde)-Date.parse(today()))/604800000):n;};
  return [...porSemana.keys()].map(s=>parseInt(s)).filter(n=>n>0&&eq(n)<=hoyW).sort((a,b)=>eq(b)-eq(a)||b-a).slice(0,8).filter(n=>{
    const dela=porSemana.get(String(n))||[];
    const folios={};dela.forEach(p=>{const f=p.folio_lote||'';if(f)folios[f]=(folios[f]||0)+1;});
    return dela.some(p=>p.origen==='GLOBAL')||Object.values(folios).some(c=>c>1);
  });
}
function computeAlertas(){
  const acuses=indiceAcusesIMSS(DOCSX);
  const hoy=today();
  const en14=new Date(Date.parse(hoy+'T12:00:00Z')+14*86400000).toISOString().slice(0,10);
  const en30=new Date(Date.parse(hoy+'T12:00:00Z')+30*86400000).toISOString().slice(0,10);
  const act=WORKERS.filter(w=>w.estatus==='ACTIVO'),minimo=minimoVigente();
  // Término del contrato: el guardado o, si la ficha no lo tiene, el configurado de la empresa (el mismo que muestra la ficha).
  const porContrato=act.map(w=>{const fin=w.fecha_fin_contrato||(typeof camposContratoTrabajador==='function'?camposContratoTrabajador(w).fecha_fin_contrato:'');return {...w,fecha_fin_contrato:w.fecha_fin_contrato||fin>=(w.fecha_reingreso||w.fecha_alta||'')?fin:''};}).filter(w=>w.fecha_fin_contrato);
  // pendientes de IMPORTAR: recibos de nómina (PDF) y pago global por semana
  const recSet=recSetGlobal();
  /* Los que YA SON BAJA van en su propia línea: sus recibos históricos siguen
     haciendo falta para el expediente, pero no son trabajo de esta semana y no
     tienen por qué inflar la alerta de los activos. */
  const recFalt=[], recFaltBaja=[];
  WORKERS.forEach(w=>{const f=faltantesReciboDe(w,recSet);if(!f.length)return;
    const fila={nombre:fullName(w)+' → faltan '+f.map(n=>(typeof periodoBreve==='function'?periodoBreve(n):'S'+n)).join(', '),persona:fullName(w),trabajador_id:w.id,semanas:f};
    (w.estatus==='BAJA'?recFaltBaja:recFalt).push(fila);});
  const hoyW=isoWeekDe(OBRA,new Date());
  const pagWk=new Set((PAGOS||[]).map(p=>normSem(p.semana)));
  const actWk=new Set();
  (DOCSX||[]).filter(esRecibo).forEach(d=>actWk.add(normSem(d.semana)));
  (CHEQUES||[]).filter(c=>!c.eliminado).forEach(c=>actWk.add(normSem(c.semana)));
  // Igual que arriba: una quincena o clave NOI entra cuando su periodo ya terminó, por fecha y no por número.
  const eqFin=n=>{let p=null;try{p=window.PLATINUM_PERIODOS?.resolver?.(OBRA?.id,{semana:n});}catch(e){}return p?hoyW+Math.floor((Date.parse(p.hasta)-Date.parse(today()))/604800000):n;};
  const pagoFalt=[...actWk].map(s=>parseInt(s)).filter(n=>{const e=eqFin(n);return n>0&&e<hoyW&&e>=hoyW-8&&!pagWk.has(String(n));}).sort((a,b)=>a-b).map(n=>({nombre:(typeof periodoBreve==='function'?periodoBreve(n):'S'+n).replace(/^(?=S\d)/,'Semana ')}));
  /* v36.2 · ALERTA URGENTE: semanas que YA tienen pago global pero donde algún
     trabajador activo se quedó SIN pago y SIN cheque (o su transferencia rebotó
     y nadie la repuso). Es la que más duele: alguien no cobró. */
  const sinPagar=[],porRevisar=[],NO_COBRO=['SIN PAGO','RECHAZADO','CHEQUE PENDIENTE'];
  // solo semanas que de verdad traen un pago GLOBAL (dispersión)
  for(const n of alertasSemanasPagoGlobal(PAGOS,hoyW)){
    const S='S'+n;
    try{
      conciliaSemanaDatos(S).forEach(f=>{
        if(!['OK','CHEQUE EXPEDIDO','CHEQUE ENTREGADO'].includes(f.estado))
          (NO_COBRO.includes(f.estado)?sinPagar:porRevisar).push({nombre:`${typeof periodoBreve==='function'?periodoBreve(n):'S'+n} · ${fullName(f.w)} — ${f.motivo}`,_sem:S,trabajador_id:f.w.id,persona:fullName(f.w),detalle:f.motivo});
      });
    }catch(e){
      // Nunca debe tumbar las alertas, pero tampoco se oculta: una semana no verificada se anuncia (no es «cero»).
      sinPagar.push({nombre:`${S} · No se pudo verificar la revisión de pagos: ${typeof textoError==='function'?textoError(e):e.message}`,_sem:S});
    }
  }
  return [
    {k:'SINPAGO',icon:'🚨',txt:'Semanas con pago importado y personas sin cobrar',items:sinPagar},
    {k:'PAGOREV',icon:'🔎',txt:'Pagos registrados por revisar (importe, medio o concepto)',items:porRevisar},
    {k:'PEND',icon:'⏳',txt:'Trabajadores pendientes por activar',items:WORKERS.filter(w=>w.estatus==='PENDIENTE'&&(datosFaltantes(w).length>0||!w.fecha_alta||w.fecha_alta<=hoy))},
    {k:'PROG',icon:'📅',txt:'Altas programadas para una próxima semana (se activan solas)',items:WORKERS.filter(w=>w.estatus==='PENDIENTE'&&datosFaltantes(w).length===0&&w.fecha_alta&&w.fecha_alta>hoy)},
    {k:'REPSEF',icon:'🏗️',txt:'Contratistas sin registro REPSE capturado',items:CONTRATISTAS.filter(c=>!c.repse_no_aplica&&!c.repse_vigencia)},
    {k:'REPSEV',icon:'📆',txt:'Registros REPSE por vencer en 30 días',items:CONTRATISTAS.filter(c=>!c.repse_no_aplica&&c.repse_vigencia&&c.repse_vigencia>=hoy&&c.repse_vigencia<=en30)},
    {k:'REPSEX',icon:'🚫',txt:'Registros REPSE vencidos',items:CONTRATISTAS.filter(c=>!c.repse_no_aplica&&c.repse_vigencia&&c.repse_vigencia<hoy)},
    {k:'IMSSP',icon:'🏥',txt:'Altas y reingresos por presentar ante el IMSS',items:WORKERS.filter(w=>altaImssPendiente(w,acuses))},
    {k:'IMSSB',icon:'🏥',txt:'Bajas de los últimos 60 días sin presentar ante el IMSS',items:WORKERS.filter(w=>bajaImssPendiente(w,acuses))},
    {k:'IMSS',icon:'📎',txt:'Acuses de alta IMSS por importar (alta ya presentada)',items:WORKERS.filter(w=>acuseAltaPendiente(w,acuses))},
    {k:'IMSSC',icon:'🔎',txt:'Acuses IMSS archivados sin fecha del movimiento',items:WORKERS.filter(w=>estadoAcuseIMSS(w,'ALTA',acuses).porCotejar||(w.estatus==='BAJA'&&estadoAcuseIMSS(w,'BAJA',acuses).porCotejar))},
    {k:'RECIB',icon:'📥',txt:'Recibos de nómina por importar',items:recFalt},
    {k:'RECIBB',icon:'📁',txt:'Recibos que faltan de personas dadas de baja (expediente)',items:recFaltBaja},
    {k:'PAGOG',icon:'💸',txt:'Semanas sin pago bancario importado',items:pagoFalt},
    {k:'DOCS',icon:'📋',txt:'Activos con documentación incompleta',items:act.filter(w=>docsOk(w)<DOCS.length)},
    {k:'CREAR',icon:'🪪',txt:'Tarjetas por solicitar al banco',items:act.filter(w=>String(w.cuenta).toUpperCase()==='CREAR')},
    {k:'CAT',icon:'🧰',txt:'Puestos que no están en el catálogo',items:WORKERS.filter(w=>w.estatus!=='BAJA'&&w.puesto&&!puestoResolver(w).resuelto)},
    {k:'FINIQ',icon:'🧾',txt:'Cheques de finiquito por expedir',items:CHEQUES.filter(c=>c.estatus==='PENDIENTE'&&c.tipo_pago==='FINIQUITO')},
    {k:'REV',icon:'⚠️',txt:'Registros con marca REVISAR',items:WORKERS.filter(w=>(w.observaciones||'').includes('REVISAR'))},
    {k:'CONTR',icon:'📄',txt:'Contratos por tiempo determinado que vencen en 14 días',items:porContrato.filter(w=>w.fecha_fin_contrato>=hoy&&w.fecha_fin_contrato<=en14)},
    {k:'CONTRV',icon:'🚨',txt:'Contratos por tiempo determinado ya vencidos'+(OBRA?.empresa_codigo==='PLATINUM'?' (los renueva el administrador)':''),items:porContrato.filter(w=>w.fecha_fin_contrato<hoy)},
    {k:'SM',icon:'⚖️',txt:'Activos con salario diario por debajo del '+minimo.texto,items:act.filter(w=>(Number(w.sd)||0)>0&&(Number(w.sd)||0)<minimo.sm)},
    // Desde diciembre avisa lo que falta para el año siguiente (y la UMA, desde un mes antes de vencer).
    {k:'NOM',icon:'🧠',txt:'NOM-035: toca repetir la evaluación del centro',items:nomAlerta()},
    {k:'FISCAL',icon:'🧮',txt:'Valores fiscales por capturar (los registra el administrador)',items:valoresFiscalesFaltantes(hoy,retSumarDias(hoy,31)).map(v=>({nombre:`${v.nombre} (desde el ${fmtD(v.desde)})`}))},
    {k:'NUMDUP',icon:'🔢',txt:'Números de trabajador repetidos en este centro',items:(function(){const m={};WORKERS.forEach(w=>{if(w.no_trab!=null)(m[w.no_trab]=m[w.no_trab]||[]).push(w);});return Object.values(m).filter(g=>g.length>1).flat();})()},
    /* 2026-09-01: se quitó la alerta "cuotas INFONAVIT por recalcular". Solo
       avisaba; el recálculo lo aplica ahora el cron bimestral del Script 63.
       En su lugar queda una alerta que SÍ significa algo: que el bimestre en
       curso todavía NO se recalculó. Si el cron corrió, esto no aparece. */
    {k:'INFOAUTO',icon:'🏠',txt:'El recálculo bimestral del INFONAVIT no se ha aplicado en este bimestre',
     items:(function(){
      if(!(DESC||[]).some(d=>String(d.tipo||'').toUpperCase()==='INFONAVIT'&&d.activo&&d.recurrente))return [];
      const falta=recalcPendiente();return falta?[{nombre:falta}]:[];
    })()}
  ].filter(a=>a.items.length);
}
/* Con la lista del centro abierta pero sin pagos, recibos ni expedientes, sólo se cuentan los pendientes que se ven en la
   propia lista: el contador aparece desde que se entra, con «+» porque falta revisar lo demás (se completa al abrirlo). */
const ALERTAS_PADRON=['PEND','PROG','REPSEF','REPSEV','REPSEX','IMSSP','IMSSB','IMSS','IMSSC','CREAR','CAT','FISCAL','NUMDUP'];
function updateAlertas(){
  const pinta=(texto,titulo,campana=false)=>{for(const id of ['alert-badge','sb-alert-badge']){const b=$(id);if(!b)continue;
    b.style.display=texto||campana&&id==='alert-badge'?'':'none';const n=b.querySelector?.('[data-num]')||b;n.textContent=texto;if(titulo&&b.setAttribute){b.title=titulo;b.setAttribute('aria-label',titulo);}}};
  if(typeof OBRA_DATOS_ID!=='undefined'&&OBRA_DATOS_ID!==OBRA?.id)return pinta('');
  // Sin la carga completa y verificada no se cuentan los que dependen de ella (p. ej. recibos «faltantes» falsos).
  const completo=typeof OBRA_CARGA_COMPLETA==='undefined'||OBRA_CARGA_COMPLETA;
  // 'PROG' (altas programadas para una próxima semana) es informativo, no urgente: se ve en la lista pero no cuenta.
  const n=computeAlertas().filter(a=>a.k!=='PROG'&&(completo||ALERTAS_PADRON.includes(a.k))).reduce((s,a)=>s+a.items.length,0);
  if(completo)pinta(n?(n>99?'99+':String(n)):'',`${n} pendiente(s) del centro. Abrir la lista`);
  else pinta(n?(n>99?'99':n)+'+':'',`${n?n+' pendiente(s) a la vista en la lista de trabajadores. ':''}Falta revisar pagos, recibos y documentos: abre la lista para verlos todos`,true);
}
/* Dónde se resuelve cada pendiente. nivel: 0 urgente, 1 por atender, 2 informativo. menu: herramienta del menú (sólo si el
   usuario la tiene). seccion: parte de la ficha del trabajador donde se corrige. detalle: qué le falta a cada persona. */
const ALERTA_DEF={
  SINPAGO:{nivel:0,seccion:'nomina'},
  PAGOREV:{nivel:1,seccion:'nomina'},
  CONTRV:{nivel:0,menu:'Contratos PLATINUM',seccion:'contratacion',detalle:w=>'Venció el '+fmtD(w.fecha_fin_contrato)},
  SM:{nivel:0,menu:'Control de cambios de salario',seccion:'nomina',detalle:w=>'Salario diario $'+money(w.sd)},
  REPSEX:{nivel:0,menu:'Contratistas / REPSE',detalle:c=>'Venció el '+fmtD(c.repse_vigencia)},
  IMSSP:{nivel:0,menu:'Movimientos afiliatorios',txt:'Ver movimientos IMSS',seccion:'imss',detalle:w=>'Alta '+fmtD(w.fecha_reingreso||w.fecha_alta)},
  IMSSB:{nivel:0,menu:'Movimientos afiliatorios',txt:'Ver movimientos IMSS',seccion:'imss',detalle:w=>'Baja '+fmtD(w.fecha_baja)},
  PEND:{nivel:1,padron:'PENDIENTE',seccion:'resumen',detalle:w=>{const f=datosFaltantes(w);return f.length?'Falta: '+f.join(', ').toLowerCase():w.pendiente_manual?'En pausa'+(w.motivo_pendiente?': '+w.motivo_pendiente:''):'Expediente completo: falta activarlo';}},
  NUMDUP:{nivel:1,seccion:'identidad',detalle:w=>'Número '+w.no_trab},
  FINIQ:{nivel:1,menu:'Gestión de Cheques',seccion:'nomina',detalle:c=>c.monto!=null?'$'+money(c.monto):''},
  CONTR:{nivel:1,menu:'Contratos PLATINUM',seccion:'contratacion',detalle:w=>'Vence el '+fmtD(w.fecha_fin_contrato)},
  IMSS:{nivel:1,menu:'Importar acuses IMSS',seccion:'imss',detalle:w=>'Alta '+fmtD(w.fecha_reingreso||w.fecha_alta)},
  IMSSC:{nivel:1,menu:'Movimientos afiliatorios',seccion:'imss'},
  RECIB:{nivel:1,menu:'Faltan recibos de nómina',txt:'Ver e importar recibos',seccion:'expediente'},
  PAGOG:{nivel:1,menu:'Importar pagos bancarios'},
  CREAR:{nivel:1,menu:'Requisición de tarjetas',seccion:'nomina'},
  REPSEF:{nivel:1,menu:'Contratistas / REPSE'},
  REPSEV:{nivel:1,menu:'Contratistas / REPSE',detalle:c=>'Vence el '+fmtD(c.repse_vigencia)},
  FISCAL:{nivel:1,menu:'Valores fiscales'},
  DOCS:{nivel:1,menu:'Reporte de documentación',seccion:'expediente',detalle:w=>{const d=w.docs||{},f=DOCS.filter(k=>d[k]!=='ENTREGADO'&&d[k]!=='NO APLICA');return `${docsOk(w)} de ${DOCS.length} entregados`+(f.length&&f.length<=4?' · falta '+f.join(', ').toLowerCase():'');}},
  NOM:{nivel:1,menu:'NOM-035'},
  REV:{nivel:1,seccion:'resumen',detalle:w=>String(w.observaciones||'').slice(0,90)},
  CAT:{nivel:1,seccion:'contratacion',detalle:w=>'Puesto: '+w.puesto},
  INFOAUTO:{nivel:1,menu:'Calendario de retenciones'},
  RECIBB:{nivel:2,menu:'Faltan recibos de nómina',txt:'Ver e importar recibos',seccion:'expediente'},
  PROG:{nivel:2,seccion:'resumen',detalle:w=>'Se activa el '+fmtD(w.fecha_alta)}
};
const ALERTA_NIVELES=['Urgente','Por atender','Informativo'];
let ALERTAS_IDS={};
/* 3,4,5,8 → «S3 a S5, S8» */
function semanasTexto(lista){
  const n=[...new Set(lista.map(Number))].filter(x=>x>0).sort((a,b)=>a-b),r=[];
  for(let i=0;i<n.length;i++){const a=n[i];while(n[i+1]===n[i]+1)i++;r.push(n[i]===a?(typeof periodoBreve==='function'?periodoBreve(a):'S'+a):n[i]===a+1?`${typeof periodoBreve==='function'?periodoBreve(a):'S'+a}, ${typeof periodoBreve==='function'?periodoBreve(n[i]):'S'+(n[i])}`:`${typeof periodoBreve==='function'?periodoBreve(a):'S'+a} a ${typeof periodoBreve==='function'?periodoBreve(n[i]):'S'+(n[i])}`);}
  return r.join(', ');
}
function alertaRenglon(k,x,def){
  const id=x.trabajador_id||(x.estatus!==undefined&&x.nombres!==undefined?x.id:null),w=id&&WORKERS.find(t=>t.id===id);
  let detalle='';try{detalle=x.detalle||(x.semanas?'Falta '+semanasTexto(x.semanas):'')||def.detalle?.(x)||'';}catch(e){}
  const nombre=x.persona||x.nombre||x.trabajador_nombre||(w?fullName(w):'')||fullName(x);
  return `<li data-al="${esc(padronTextoBusqueda(nombre+' '+detalle+' '+(w?.no_trab??'')))}"><span><b>${w?.no_trab!=null?'#'+esc(w.no_trab)+' ':''}${esc(nombre)}</b>${detalle?` <small>${esc(detalle)}</small>`:''}</span>${w&&x._sem?`<button class="btn dark" type="button" onclick="closeModal(true);conciliarSemana(${argJs(x._sem)},${argJs(id)})" aria-label="Resolver el pago de ${esc(nombre)} en la semana ${esc(x._sem)}">Resolver</button>`:''}${w?`<button class="btn" type="button" onclick="alertaFicha('${k}','${id}')" aria-label="Abrir ficha de ${esc(nombre)}">Abrir ficha</button>`:''}</li>`;
}
function alertaLista(k,items,def){
  const li=items.map(x=>alertaRenglon(k,x,def)),corte=li.length>7?5:li.length;
  return `<ul class="al-lista">${li.slice(0,corte).join('')}</ul>${li.length>corte?`<details class="al-mas"><summary>Ver los otros ${li.length-corte}</summary><ul class="al-lista">${li.slice(corte).join('')}</ul></details>`:''}`;
}
function alertaTarjeta(a){
  const def=ALERTA_DEF[a.k]||{nivel:1},items=a.items;
  ALERTAS_IDS[a.k]=[...new Set(items.map(x=>x.trabajador_id||x.id).filter(id=>WORKERS.some(w=>w.id===id)))];
  let acciones='',cuerpo='';
  if(a.k==='SINPAGO'||a.k==='PAGOREV'){
    const semanas=[...new Set(items.map(x=>x._sem))];
    cuerpo=semanas.map(S=>{const g=items.filter(x=>x._sem===S);let rango='';try{rango=periodoCorto(S.slice(1));}catch(e){}
      return `<div class="al-sem"><div class="al-cab"><b>${esc((typeof periodoBreve==='function'?periodoBreve(S.slice(1)):'S'+S.slice(1)).replace(/^(?=S\d)/,'Semana '))}</b>${rango?`<small>${esc(rango)}</small>`:''}<span class="badge PENDIENTE">${g.length}</span><button class="btn dark" type="button" onclick="closeModal(true);conciliarSemana('${esc(S)}')">Revisar y resolver ${esc(typeof periodoBreve==='function'?periodoBreve(S.slice(1)):'S'+S.slice(1))}</button></div>${alertaLista(a.k,g,def)}</div>`;}).join('');
  }else{
    if(def.padron)acciones=`<button class="btn dark" type="button" onclick="alertaPadron('${def.padron}')">Verlos en el padrón</button>`;
    else if(def.menu&&navBoton(def.menu))acciones=`<button class="btn dark" type="button" onclick="navIrA('${def.menu}')">${def.txt||def.menu}</button>`;
    cuerpo=alertaLista(a.k,items,def);
  }
  return `<section class="al-item" data-alerta="${a.k}"><div class="al-cab"><span aria-hidden="true">${a.icon}</span><h3>${esc(a.txt)}</h3><span class="badge PENDIENTE">${items.length}</span>${acciones}</div>${cuerpo}</section>`;
}
function alertaFicha(k,id){openDetail(id,undefined,{seccion:ALERTA_DEF[k]?.seccion||'resumen',ids:ALERTAS_IDS[k]||[id]});}
function alertaPadron(estatus){closeModal(true);if(VIEW!=='trab')setView('trab');resetWorkerFilters();if($('f-estatus')){$('f-estatus').value=estatus;renderTable();}}
function alertaBuscar(q){
  const t=padronTextoBusqueda(q);
  for(const s of document.querySelectorAll('.al-item')){
    let n=0;for(const li of s.querySelectorAll('[data-al]')){li.hidden=!!t&&!li.dataset.al.includes(t);if(!li.hidden)n++;}
    for(const d of s.querySelectorAll('.al-mas'))d.open=!!t&&!!d.querySelector('[data-al]:not([hidden])');
    s.hidden=!n&&!padronTextoBusqueda(s.querySelector('h3')?.textContent||'').includes(t);
  }
  const nada=$('al-nada');if(nada)nada.hidden=!t||!!document.querySelector('.al-item:not([hidden])');
}
/* Desde el contador de arriba: espera la lectura completa del centro y abre la lista. */
function abrirPendientes(){const b=navBoton('Alertas');return b?sbGo(openAlertas,b):conCentroCompleto(openAlertas);}
function openAlertas(){
  ALERTAS_IDS={};
  const als=computeAlertas(),nivel=a=>ALERTA_DEF[a.k]?.nivel??1;
  const grupos=ALERTA_NIVELES.map((t,i)=>[t,als.filter(a=>nivel(a)===i)]).filter(g=>g[1].length),total=als.filter(a=>nivel(a)<2).reduce((s,a)=>s+a.items.length,0);
  modal(`
    <div class="m-head"><h2>🔔 Pendientes · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body al-cuerpo" data-sin-guardar>
      ${als.length?`<div class="al-resumen"><span>${grupos.map(([t,g],i)=>{const n=g.reduce((s,a)=>s+a.items.length,0);return `<b>${n}</b> ${t.toLowerCase()}${n===1||t==='Por atender'?'':'s'}`;}).join(' · ')}</span>${total>10?`<input type="search" id="al-q" aria-label="Buscar en los pendientes" placeholder="Buscar persona o pendiente…" oninput="alertaBuscar(this.value)">`:''}</div>
      ${grupos.map(([t,g])=>`<h3 class="sect">${t}</h3>${g.map(alertaTarjeta).join('')}`).join('')}<div id="al-nada" class="empty" hidden>Ningún pendiente coincide con la búsqueda.</div>`
      :'<div class="empty"><div class="big">✅</div>Sin pendientes en este centro. Todo en orden.</div>'}
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  const capa=$('modals').querySelector?.('.overlay');if(capa)capa._reabrir=openAlertas;
}
