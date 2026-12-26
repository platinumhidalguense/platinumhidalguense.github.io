/* PLATINUM · coordinación financiera y pendientes. No implementa fórmulas de nómina.
   Calcula el motor existente; este módulo versiona, concilia y vincula evidencia. */
(function(root){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??''),
  periodoBreve=(n,o)=>globalThis.periodoBreve?.(n,o)??'S'+n;
 let cfg=null,state=null,lista=null,busy=false,permissions={admin:false,escritura:false,transferencia:false};
 const context=()=>{if(!cfg)throw Error('El flujo integrado no terminó de cargar. Recarga la plataforma.');return cfg.context();};
 const el=id=>cfg.$(id),esc=x=>cfg.esc(x),money=x=>cfg.money(x),round=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
 const canon=x=>x&&typeof x==='object'?Array.isArray(x)?x.map(canon):Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
 const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
 function pagosUnicos(rows){
  const seen=new Set();return rows.filter(p=>{
   const folio=String(p.folio_lote||'').replace(/\s/g,'').toUpperCase(),fecha=String(p.fecha_pago||'').slice(0,10);
   // Sin folio/fecha no se supone que dos comprobantes sean la misma operación.
   const key=folio&&fecha?[p.obra_id,p.trabajador_id,String(p.semana).replace(/\D/g,''),String(p.banco||'').trim().toUpperCase(),folio,fecha,round(p.importe)].join('|'):'ID:'+p.id;
   if(seen.has(key))return false;seen.add(key);return true;
  });
 }
 async function call(action,data={}){
  const {sb}=context();const r=await sb.rpc('control_flujo_operar',{p_accion:action,p_datos:data});
  if(r.error)throw Error(textoError(r.error)||'No se pudo completar la operación');
  if(!r.data||typeof r.data!=='object')throw Error('La base no confirmó una respuesta completa');return r.data;
 }
 async function operation(fn,op={}){
  if(busy){if(op.propagar)throw Error('Hay otra operación financiera en curso. Espera y reintenta.');return;}busy=true;
  try{return await fn();}catch(e){if(op.propagar)throw e;cfg.toast(e.message||String(e),'err');}
  finally{busy=false;}
 }
 function head(title,back='openControlEmpresarial()'){
  return `<div class="m-head"><h2>${esc(title)}</h2><button class="btn" style="margin-left:auto" onclick="${back}">← Volver</button><button class="btn" style="padding:4px 8px" onclick="PLATINUM_FLOWS.manual()" aria-label="Guía del flujo integrado">?</button><button class="x" onclick="closeModal()">×</button></div>`;
 }
 const table=(headers,rows)=>cfg.table(headers,rows,'Sin registros para este alcance.');
 function ensureState(id){if(!state||state.id!==id||context().obra?.id!==state.obraId)throw Error('Cambió el contexto. Abre nuevamente el cierre.');return state;}
 async function loadPermissions(){permissions=await call('PERMISOS');return permissions;}
 /* La frase se acepta con minúsculas, acentos o espacios de más; si no coincide se avisa y no se hace nada. */
 const plano=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase();
 async function frase(texto,antes=''){
  const r=root.prompt(antes+'Escribe '+texto);if(r===null)return false;
  if(plano(r)===texto)return true;
  cfg.toast('No se hizo ningún cambio: la frase no coincide. Vuelve a intentarlo y escribe '+texto+'.','err');return false;
 }
 // Recibos que no se pudieron verificar, por cierre: se muestran en el paso 3 al volver a pintarlo.
 const recibosConError=new Map();
 function configure(options){cfg=options;}
 async function crearCierre(directo=null){return operation(async()=>{
  await loadPermissions();if(!permissions.escritura)throw Error('Tu cuenta es de consulta.');
  const sem=Number(directo?.semana??el('cc-sem')?.value),periodo=directo?.periodo||el('cc-per')?.value,obs=directo?'':el('cc-obs')?.value||'';
  if(!semanaValida(sem))throw Error('Semana inválida.');
  const data=await cfg.capture(sem,periodo);const r=await call('CREAR',{...data,observaciones:obs});
  cfg.toast('Borrador preparado: '+periodoBreve(sem)+' · '+periodo+'. Concilia NOI o recibos y autoriza con acceso VIP. Otra persona deberá marcar pagado.','ok');if(!root.PLATINUM_CONCILIADOR_SEMANAL)await cfg.reload();await abrirCierre(r.cierre_id);
 });}
 async function abrirCierre(id,paso){
  if(root.PLATINUM_CONCILIADOR_SEMANAL)return root.PLATINUM_CONCILIADOR_SEMANAL.cierre(id,paso);
  try{
   const initial=context().obra?.id;const p=await call('PERMISOS');
   if(p.aprobar_cierre){const ajuste=await call('APLICAR_CENTAVOS_APROBADOS',{cierre_id:id});if(ajuste.aplicado)cfg.toast(`Corrección histórica autorizada aplicada: ${ajuste.casos} incidencia(s). Salarios y pagos preservados.`,'ok');}
   const d=await call('DETALLE',{cierre_id:id});
   if(context().obra?.id!==initial||d.cierre.obra_id!==initial)throw Error('El centro cambió durante la carga. Abre nuevamente el cierre.');
   permissions=p;state={id,obraId:initial,data:d,dirty:false};await renderCierre();
  }catch(e){cfg.toast(e.message,'err');}
 }
 function saldosVigentes(d){return(d.saldos||[]).filter(x=>x.vigente&&x.cierre_id===d.cierre.id&&(!d.flujo?.version_id||x.version_id===d.flujo.version_id));}
 function renderCierre(){if(!root.PLATINUM_CONCILIADOR)throw Error('No cargó el Conciliador General; actualiza la plataforma.');return root.PLATINUM_CONCILIADOR.mostrarCierre({...state.data,_recibos_errores:recibosConError.get(state.id)||[]},permissions);}
 function renderSaldos(rows){return table(['No. / trabajador','Concepto / método','Autorizado','Registrado','Saldo','Entrega','Acciones'],rows.map(o=>`<tr><td><b>#${esc(o.numero)} ${esc(o.nombre)}</b><br><small>${esc(o.contratista)}</small></td><td>${esc(textoEstado(o.tipo))}<br><small>${esc(textoEstado(o.metodo))}${o.vigente?'':' · versión archivada'}</small></td><td>$${money(o.importe)}</td><td>$${money(o.pago_registrado)}</td><td>$${money(o.saldo)}<br><small>${esc(textoEstado(o.estado_pago))}</small></td><td>${Number(o.entrega_pendiente)>0?'Pendiente $'+money(o.entrega_pendiente):'—'}</td><td>${permissions.escritura&&o.vigente&&o.cierre_id===state.id&&Number(o.saldo)>0?`<button class="btn" onclick="PLATINUM_FLOWS.comprobantes('${o.id}')">Vincular comprobante</button>`:''}${o.tipo==='FINIQUITO'&&permissions.transferencia?` <button class="btn" onclick="PLATINUM_FLOWS.transferencia('${o.trabajador_id}',${o.semana})">Transferencia autorizada</button>`:''}${permissions.admin?` <button class="btn" onclick="PLATINUM_FLOWS.aplicaciones('${o.id}')">Aplicaciones</button>`:''}</td></tr>`));}
 function filtrar(q){if(!state)return;const n=String(q||'').toLocaleUpperCase('es-MX');el('flow-saldos').innerHTML=renderSaldos(state.data.saldos.filter(o=>`${o.numero} ${o.nombre} ${o.contratista}`.toLocaleUpperCase('es-MX').includes(n)));}
 function avisarCambio(){if(state&&el('flow-change')){state.dirty=true;el('flow-change').textContent='Hay cambios compartidos. Actualiza esta vista antes de aprobar; tu captura no se ha borrado.';}}
 async function preparar(id){return operation(async()=>{
  ensureState(id);if(!permissions.escritura)throw Error('Acceso de consulta.');
  const d=await call('DETALLE',{cierre_id:id});
  if(esLegadoSinPreparar(d)){
   if(await prepararLegado(d)){cfg.toast('Fotografía histórica conciliada preparada; importes preservados.','ok');if(!root.PLATINUM_CONCILIADOR_SEMANAL)await cfg.reload();await abrirCierre(id);}return;
  }
  const captured=await cfg.capture(d.cierre.semana,d.cierre.periodo);
  const historical=captured.snapshot.hasta<today();
  const reg=(d.solicitudes||[]).find(r=>r.tipo==='REGULARIZACION'&&r.estado==='APROBADO'&&!r.aplicado_en&&same(r.propuesta?.snapshot,captured.snapshot));
  if(historical&&!same(captured.snapshot,d.cierre.snapshot)&&!d.flujo?.reapertura_id&&!reg){
   state.proposal=captured;mostrarComparacion(d.cierre.snapshot,captured.snapshot,id);return;
  }
  await call('PREPARAR',{cierre_id:id,...captured,solicitud_id:reg?.id||null});cfg.toast('Fotografía actualizada. Revisa otra vez las diferencias NOI.','ok');if(!root.PLATINUM_CONCILIADOR_SEMANAL)await cfg.reload();await abrirCierre(id);
 });}
 function esLegadoSinPreparar(d){return !d.flujo&&!d.cierre.snapshot?.modelo&&['BORRADOR','REVISADO'].includes(d.cierre.estado);}
 async function prepararLegado(d){
  await loadPermissions();if(!permissions.aprobar_cierre)throw Error('La preparación histórica requiere acceso VIP.');
  if(!root.confirm(`${periodoBreve(d.cierre.semana)}: ¿preparar esta fotografía histórica conservando sus importes?\n\nLa base comprobará que todo coincide con NOI y los comprobantes. No se recalculará con los trabajadores actuales ni se registrarán pagos.`))return false;
  await call('PREPARAR_LEGADO',{cierre_id:d.cierre.id,revision:d.cierre.snapshot_sha256,snapshot:d.cierre.snapshot,confirmacion:'PRESERVAR S'+d.cierre.semana});return true;
 }
 function mostrarComparacion(old,next,id){
  const prev=new Map((old.items||[]).map(x=>[x.trabajador_id+'|'+x.tipo,x]));
  const rows=(next.items||[]).map(x=>{const a=prev.get(x.trabajador_id+'|'+textoEstado(x.tipo));return `<tr><td>${esc(x.numero)}</td><td>${esc(x.nombre)}</td><td>${esc(textoEstado(x.tipo))}</td><td>${a?'$'+money(a.monto):'No figuraba'}</td><td>$${money(x.monto)}</td></tr>`;});
  cfg.modal(head('Vista previa · regularización histórica',`PLATINUM_FLOWS.abrirCierre('${id}')`)+`<div class="m-body"><p>No se ha cambiado el cierre. El administrador debe aprobar esta propuesta antes de aplicarla.</p>${table(['No.','Trabajador','Concepto','Anterior','Propuesto'],rows)}<label>Motivo de la regularización</label><textarea id="flow-reason" rows="3"></textarea></div><div class="m-foot"><button class="btn dark" onclick="PLATINUM_FLOWS.enviarPropuesta('${id}')">Solicitar aprobación de esta fotografía</button></div>`,'lg');
 }
 async function enviarPropuesta(id){return operation(async()=>{ensureState(id);if(!state.proposal)throw Error('Genera una vista previa nueva.');await call('SOLICITAR',{cierre_id:id,tipo:'REGULARIZACION',motivo:el('flow-reason').value,propuesta:state.proposal});cfg.toast('Propuesta enviada al administrador. No se aplicó ningún importe.','ok');await abrirCierre(id);});}
 async function importarNOI(st,c,op={}){return operation(async()=>{
  if(!st?.rows||!c?.id)throw Error('Vuelve a leer el archivo NOI.');
  const r=await call('IMPORTAR_NOI',{cierre_id:c.id,filas:st.rows,archivo:st.file.name,sha256:st.hash,revision:c.snapshot_sha256});
  if(!op.silencioso)cfg.toast(r.sin_cambios?`NOI verificado: ${r.filas} filas idénticas a la versión autorizada. No se modificó el cierre.`:`NOI guardado completo: ${r.filas} filas. Revisa la conciliación antes de autorizar.`,'ok');if(!op.silencioso&&!root.PLATINUM_CONCILIADOR_SEMANAL)await cfg.reload();if(!root.PLATINUM_CONCILIADOR)await cfg.openNoi(c.id);return r;
 },op);}
 async function transicion(id,estado){return operation(async()=>{
  await loadPermissions();if(!permissions.escritura)throw Error('Tu cuenta es de consulta.');
  if(['AUTORIZADO','PAGADO'].includes(estado)&&!permissions.aprobar_cierre)throw Error('Se requiere acceso VIP para autorizar o marcar pagado.');
  if(estado==='CANCELADO'&&!permissions.admin)throw Error('Sólo el administrador puede cancelar cierres.');
  let current=await call('DETALLE',{cierre_id:id});
  if(estado==='PAGADO'&&(current.saldos||[]).some(s=>s.vigente&&s.cierre_id===id&&Number(s.saldo)!==0)){
   await mostrarRevisionComprobantes(id);return;
  }
  if(estado==='REVISADO')throw Error('La etapa de revisión fue retirada. Autoriza directamente con acceso VIP.');
  if(estado==='AUTORIZADO'&&esLegadoSinPreparar(current)&&!await prepararLegado(current))return;
  if(estado==='TIMBRADO'&&(current.recibos_sin_leer||[]).length){
   if(!root.confirm(`Se verificarán ${current.recibos_sin_leer.length} PDF archivados de ${periodoBreve(current.cierre.semana)}, con el lector tradicional.\n\nSe guardará su evidencia de identidad, fechas, neto y timbrado; no se modifican salarios, pagos ni la fotografía. ¿Continuar?`))return;
   const result=await procesarRecibos(current,true);current=await call('DETALLE',{cierre_id:id});
   recibosConError.set(id,result.failed);
   if(result.failed.length){await abrirCierre(id,3);throw Error(`${result.ok} PDF verificados; ${result.failed.length} requieren revisión. Se muestran los trabajadores y la causa; no se marcó timbrado.`);}
  }
  const registros=current.cierre.total_trabajadores??(current.cierre.snapshot?.items||[]).length;
  if(!root.confirm(`¿Cambiar ${periodoBreve(current.cierre.semana)} a ${estado}?\n\n${current.cierre.periodo||''} · ${registros} trabajador(es) · neto $${money(current.cierre.total_neto)}\n\n${estado==='AUTORIZADO'?'Se fijará esta fotografía y sus obligaciones. Las diferencias bloquean la autorización.':'La base verificará los requisitos de esta etapa.'}`))return;
  if(estado==='AUTORIZADO'&&!await frase('AUTORIZAR S'+current.cierre.semana))return;
  await call('TRANSICION',{cierre_id:id,estado});
  const yaPago=(current.pagos||[]).some(p=>p.estado==='EXITOSO');
  const sigue={AUTORIZADO:yaPago?'Sigue el paso 3: timbrar. Si falta algún comprobante, súbelo en el paso 2.':'Sigue el paso 2: pagos del banco.',TIMBRADO:'Vincula los pagos; después otra persona con acceso total marca pagado.',PAGADO:'El cierre quedó terminado.'}[estado]||'';
  cfg.toast('Etapa confirmada: '+estado+(sigue?'. '+sigue:''),'ok');if(!root.PLATINUM_CONCILIADOR_SEMANAL)await cfg.reload();await abrirCierre(id,{AUTORIZADO:yaPago?3:2,TIMBRADO:3,PAGADO:3}[estado]);
 });}
 async function procesarRecibos(d,fiscal=false){
  if(root.PLATINUM_RECIBOS_VERIFICACION)return root.PLATINUM_RECIBOS_VERIFICACION.procesarCierre(d,fiscal);
  const docs=d.recibos_sin_leer||[],failed=[],cache=new Map();let next=0,ok=0,done=0;
  const check=()=>{if(context().obra?.id!==d.cierre.obra_id)throw Error('Cambió el centro; abre otra vez el cierre.');};
  const progress=()=>{if(el('flow-progress'))el('flow-progress').textContent=`Verificando PDF ${done}/${docs.length} · ${ok} correctos · ${failed.length} por revisar…`;};
  progress();
  await Promise.all(Array.from({length:Math.min(3,docs.length)},async()=>{
   while(next<docs.length){const doc=docs[next++],items=(d.cierre.snapshot.items||[]).filter(x=>x.trabajador_id===doc.trabajador_id);
    const nombre=items[0]?`#${items[0].numero} ${items[0].nombre}`:doc.trabajador_id;
    try{
     check();const key=doc.hash||doc.archivo;if(!cache.has(key))cache.set(key,Promise.resolve().then(()=>cfg.readReceipt(doc)));
     const info=await cache.get(key);check();
     if(!Number.isFinite(info.neto)||info.errores?.length)throw Error(info.errores?.join('; ')||'No se pudo extraer el neto.');
     const tipos=[...new Set(items.map(x=>x.tipo||'NOMINA'))],tipo=info.tipo||(tipos.length===1?tipos[0]:null);
     if(!tipo||!tipos.includes(tipo))throw Error('El concepto del PDF es ambiguo o no corresponde a la fotografía; revisa nómina/finiquito.');
     if(fiscal&&(!info.datos.cfdi_uuid||!info.datos.evidencia_timbrado))throw Error('No se pudo verificar el folio fiscal y el sello SAT en el PDF; revisar el archivo o su XML.');
     const trabajador=context().workers?.find(w=>w.id===doc.trabajador_id);
     if(fiscal&&trabajador?.rfc){
      const rfc=String(trabajador.rfc).trim().toUpperCase(),ids=info.datos.identificadores||[];
      if(String(info.datos.rfc||'').toUpperCase()!==rfc&&!ids.some(i=>String(i).toUpperCase()===rfc))
       throw Error('El PDF sí se leyó, pero el RFC del receptor no coincide con la ficha. Coteja su constancia y el CFDI; Gemini no corrige una identidad distinta.');
     }
     await call('RECIBO',{cierre_id:d.cierre.id,documento_id:doc.id,hash:doc.hash,neto:info.neto,tipo,datos:info.datos});ok++;
    }catch(e){failed.push({documento_id:doc.id,nombre,causa:typeof textoError==='function'?textoError(e):e.message});}
    finally{done++;progress();}
   }
  }));
  return {ok,failed};
 }
 async function leerRecibos(id){return operation(async()=>{
  ensureState(id);if(!permissions.escritura)throw Error('Acceso de consulta.');
  const d=await call('DETALLE',{cierre_id:id}),result=await procesarRecibos(d);
  cfg.toast(`${result.ok} recibo(s) verificados${result.failed.length?`; ${result.failed.length} requieren revisión`:''}.`,result.failed.length?'err':'ok');
  recibosConError.set(id,result.failed);await abrirCierre(id,3);
 });}
 function solicitar(id,tipo){
  if(!permissions.escritura){cfg.toast('Acceso de consulta.','err');return;}
  cfg.modal(head(tipo==='REAPERTURA'?'Solicitar reapertura':'Solicitar regularización',`PLATINUM_FLOWS.abrirCierre('${id}')`)+`<div class="m-body"><p>El cierre, sus versiones y comprobantes se conservan. La solicitud no cambia importes ni abre una semana por sí sola.</p><label>Motivo y cambios que se deben revisar</label><textarea id="flow-reason" rows="4"></textarea></div><div class="m-foot"><button class="btn dark" onclick="PLATINUM_FLOWS.enviarSolicitud('${id}','${tipo}')">Enviar solicitud</button></div>`,'md');
 }
 async function enviarSolicitud(id,tipo){return operation(async()=>{await call('SOLICITAR',{cierre_id:id,tipo,motivo:el('flow-reason').value});cfg.toast('Solicitud registrada. Espera la aprobación administrativa.','ok');await abrirCierre(id);});}
 function renderSolicitudes(rs,deLista=false){return table(['Tipo','Motivo','Estado','Decisión','Acción'],rs.map(r=>`<tr><td>${esc(textoEstado(r.tipo))}</td><td>${esc(r.motivo)}</td><td>${esc(textoEstado(r.estado))}</td><td>${esc(r.nota_decision||'—')}</td><td>${permissions.admin&&r.estado==='PENDIENTE'?`<button class="btn" onclick="PLATINUM_FLOWS.revisarSolicitud('${r.id}'${deLista?',true':''})">Revisar propuesta</button>`:''}${permissions.escritura&&r.estado==='APROBADO'&&!r.aplicado_en&&r.tipo!=='REAPERTURA'?`<button class="btn" onclick="PLATINUM_FLOWS.aplicarSolicitud('${r.id}')">Aplicar propuesta aprobada</button>`:''}</td></tr>`));}
 function solicitudPorId(id){const r=lista?.solicitudes?.find(x=>x.id===id)||state?.data?.solicitudes?.find(x=>x.id===id);if(!r)throw Error('Actualiza las solicitudes.');return r;}
 // La propuesta se lee con persona, concepto e importe; los identificadores internos no se muestran.
 function textoPropuesta(r){
  const p=r.propuesta||{},saldos=state?.id===r.cierre_origen?state.data?.saldos||[]:[],o=saldos.find(x=>x.id===p.obligacion_id);
  if(p.obligacion_id)return`Aplicar $${money(p.importe)} de ${p.cheque_id?'un cheque':'una transferencia'} a ${o?`#${o.numero} ${o.nombre} · ${o.tipo}`:'una obligación del cierre'}. No cambia sueldos ni el importe autorizado.${o?'':' Abre el cierre para ver a la persona antes de decidir.'}`;
  const datos=Object.entries(p).filter(([k,v])=>v!=null&&typeof v!=='object'&&!/(^|_)id$|sha|clave|huella/.test(k)).map(([k,v])=>k.replace(/_/g,' ')+': '+v);
  return datos.join(' · ')||'La solicitud no trae un cambio de importes; decide con el motivo escrito arriba.';
 }
 function revisarSolicitud(id,deLista=false){try{
  const r=solicitudPorId(id);if(!permissions.admin)throw Error('Sólo el administrador revisa esta decisión.');
  const propuesta=r.propuesta?.snapshot;
  const detail=propuesta?table(['No.','Nombre','Concepto','Neto propuesto'],(propuesta.items||[]).map(x=>`<tr><td>${esc(x.numero)}</td><td>${esc(x.nombre)}</td><td>${esc(textoEstado(x.tipo))}</td><td>$${money(x.monto)}</td></tr>`)):`<p class="fhint">${esc(r.tipo==='REAPERTURA'?'Se conserva la versión anterior; la nueva tendrá que prepararse y autorizarse.':textoPropuesta(r))}</p>`;
  cfg.modal(head('Decisión administrativa',deLista&&lista?`PLATINUM_FLOWS.bandeja(${lista.consolidado},true)`:`PLATINUM_FLOWS.abrirCierre('${r.cierre_origen}')`)+`<div class="m-body"><b>${esc(textoEstado(r.tipo))}</b><p>${esc(r.motivo)}</p>${detail}<label>Fundamento de la decisión</label><textarea id="flow-decision" rows="3"></textarea></div><div class="m-foot"><button class="btn danger" onclick="PLATINUM_FLOWS.decidir('${id}',false)">Rechazar</button><button class="btn dark" onclick="PLATINUM_FLOWS.decidir('${id}',true)">Aprobar propuesta</button></div>`,'lg');
 }catch(e){cfg.toast(e.message,'err');}}
 async function decidir(id,aprobar){return operation(async()=>{
  const r=solicitudPorId(id);if(!root.confirm(aprobar?'¿Aprobar esta propuesta concreta?':'¿Rechazar esta solicitud?'))return;
  if(!await frase('CONFIRMAR DECISION','Segunda confirmación. '))return;
  await call('DECIDIR',{solicitud_id:id,aprobar,nota:el('flow-decision').value,confirmacion:'CONFIRMAR DECISION'});cfg.toast(aprobar?'Solicitud aprobada.':'Solicitud rechazada.','ok');
  await cfg.go(r.obra_id);await abrirCierre(r.cierre_origen);
 });}
 async function aplicarSolicitud(id){return operation(async()=>{
  const r=solicitudPorId(id),p=r.propuesta||{};
  if(!root.confirm('¿Aplicar exactamente la propuesta aprobada?'))return;
  if(p.snapshot)await call('PREPARAR',{cierre_id:r.cierre_origen,...p,solicitud_id:id});
  else if(p.obligacion_id)await call('APLICAR_PAGO',{...p,solicitud_id:id,clave_idempotencia:id,motivo:r.motivo});
  else throw Error('La propuesta no contiene un cambio aplicable.');
  await abrirCierre(r.cierre_origen);
 });}
 async function adoptar(id){return operation(async()=>{
  const d=await call('DETALLE',{cierre_id:id});if(!permissions.admin)throw Error('Sólo el administrador puede adoptar el legado.');
  if(!root.confirm('Se conservará la fotografía histórica sin recalcularla. Se crearán obligaciones para vincular sus comprobantes, sin declararlos pagados automáticamente. ¿Continuar?'))return;
  const phrase='ADOPTAR S'+d.cierre.semana;if(!await frase(phrase))return;
  const motivo=root.prompt('Motivo de la revisión histórica (mínimo 10 caracteres):');if(motivo===null)return;
  await call('ADOPTAR_LEGADO',{cierre_id:id,confirmacion:phrase,motivo});await abrirCierre(id);
 });}
 async function mostrarRevisionComprobantes(id){
  if(!state||state.id!==id||context().obra?.id!==state.obraId)await abrirCierre(id);
  const st=ensureState(id),r=await call('PLAN_COMPROBANTES',{cierre_id:id});ensureState(id);
  if(r.cierre_id!==id)throw Error('La revisión pertenece a otro cierre.');
  st.paymentReview=r;
  const labels={EXACTO_POR_VINCULAR:'Comprobante exacto importado · falta vincular',SIN_COMPROBANTE_EXACTO:'Falta comprobante exacto o autorización del finiquito',REVISAR_EXCEDENTE:'Excedente por revisar',PARCIAL_POR_REVISAR:'Pago parcial · revisar reparto',COMPROBANTES_AMBIGUOS:'Más de un comprobante posible',COMPROBANTE_YA_APLICADO:'El comprobante ya se aplicó',REPARTO_AMBIGUO_DEL_COMPROBANTE:'El importe no alcanza para todos los conceptos'};
  cfg.modal(head(`Comprobantes importados · ${periodoBreve(r.semana)}`,`PLATINUM_FLOWS.abrirCierre('${id}')`)+`<div class="m-body">
   <p>Esta revisión sólo vincula comprobantes existentes. No transfiere dinero, no crea cheques y no marca la semana como pagada.</p>
   <p><b>${r.vinculables} obligación(es) con comprobante exacto por vincular · ${r.pendientes} saldo(s) por resolver.</b></p>
   <p class="fhint">El botón vincula todos los coincidentes en lotes automáticos de hasta 20 para evitar tiempos de espera. No necesitas seleccionar ni confirmar trabajador por trabajador.</p>
   ${r.historico?'<p class="fhint">Por tratarse de un histórico, el administrador debe confirmar los vínculos mostrados.</p>':''}
   <p class="fhint">Los cheques pendientes sin llenar no acreditan pago. Los comprobantes ambiguos, parciales y los finiquitos por transferencia sin autorización se revisan individualmente.</p>
   <div id="flow-link-progress" role="status"></div>
   ${table(['No.','Trabajador','Concepto','Importe','Saldo','Comprobante','Estado / acción'],r.filas.filter(x=>Number(x.saldo)!==0).map(x=>`<tr><td>${esc(x.numero)}</td><td>${esc(x.nombre)}</td><td>${esc(textoEstado(x.tipo))}</td><td>$${money(x.importe)}</td><td>$${money(x.saldo)}</td><td>${x.comprobante?esc(x.comprobante.pago_id?'Transferencia · '+x.comprobante.fuente.folio:'Cheque · '+x.comprobante.fuente.numero):'—'}</td><td>${esc(labels[x.estado]||x.estado)}${Number(x.saldo)>0?` <button class="btn" onclick="PLATINUM_FLOWS.comprobantes('${x.obligacion_id}')">Revisar individual</button>`:''}</td></tr>`))}
   </div><div class="m-foot">${r.puede_confirmar&&Number(r.vinculables)>0?`<button class="btn dark" id="flow-link-confirm" onclick="PLATINUM_FLOWS.confirmarVinculos('${id}')">Vincular todos los coincidentes (${Number(r.vinculables)})</button>`:''}<button class="btn" onclick="PLATINUM_FLOWS.abrirCierre('${id}')">Volver al cierre</button></div>`,'lg');
 }
 async function revisarComprobantes(id){return operation(async()=>{await mostrarRevisionComprobantes(id);});}
 async function confirmarVinculos(id){return operation(async()=>{
  const st=ensureState(id),r=st.paymentReview;
  if(!r||!r.puede_confirmar||!Number(r.vinculables))throw Error('Genera una revisión nueva de los comprobantes.');
  if(!root.confirm(`¿Vincular ${r.vinculables} obligación(es) de ${periodoBreve(r.semana)} con los comprobantes exactos mostrados?\n\nSe conservarán comprobantes, importes y auditoría. No se marcará pagado.`))return;
  if(r.historico&&!root.confirm('Confirmación del administrador: apruebo estos vínculos históricos específicos de la vista previa.'))return;
  if(el('flow-link-confirm'))el('flow-link-confirm').disabled=true;
  let total=0,restantes=Number(r.vinculables);
  try{while(restantes>0){ensureState(id);
   const batch=await call('VINCULAR_COMPROBANTES_LOTE',{cierre_id:id,plan_sha256:r.plan_sha256,confirmacion:'VINCULAR S'+r.semana});ensureState(id);
   if(batch.plan_sha256!==r.plan_sha256)throw Error('Cambió la evidencia. Revisa nuevamente los vínculos restantes.');
   if(batch.vinculados==null||batch.restantes==null||!Number.isInteger(Number(batch.vinculados))||Number(batch.vinculados)<0||Number(batch.vinculados)>Math.min(20,restantes)
     ||!Number.isInteger(Number(batch.restantes))||Number(batch.restantes)<0||Number(batch.restantes)>restantes-Number(batch.vinculados))
    throw Error('La base devolvió un resultado de lote incompleto. Actualiza la revisión antes de continuar.');
   total+=Number(batch.vinculados);restantes=Number(batch.restantes);
   if(el('flow-link-progress'))el('flow-link-progress').textContent=`${total} vínculo(s) confirmado(s) · ${restantes} por procesar`;
   if(restantes>0&&!(Number(batch.vinculados)>0))throw Error('El lote no avanzó. Revisa los comprobantes pendientes.');
  }
  cfg.toast(`${total} vínculo(s) confirmado(s). Revisa los saldos; marcar pagado sigue siendo una acción separada de otra persona VIP.`,'ok');
  await abrirCierre(id);
  }finally{if(el('flow-link-confirm'))el('flow-link-confirm').disabled=false;}
 });}
 function comprobantes(oid){try{
  const o=state?.data.saldos.find(x=>x.id===oid);if(!o)throw Error('Actualiza el cierre.');
  const pagos=state.data.pagos.filter(x=>x.trabajador_id===o.trabajador_id&&x.estado==='EXITOSO');
  const cheques=state.data.cheques.filter(x=>x.trabajador_id===o.trabajador_id&&['EXPEDIDO','ENTREGADO'].includes(x.estatus));
  cfg.modal(head(`Comprobantes · #${o.numero} ${o.nombre}`,`PLATINUM_FLOWS.abrirCierre('${state.id}')`)+`<div class="m-body"><b>${esc(textoEstado(o.tipo))} · saldo $${money(o.saldo)}</b><p class="fhint">Los comprobantes se conservan; aquí sólo vinculas su importe al saldo autorizado.</p>
   <label>Semana de origen del comprobante (si fue capturado en otra semana)</label><div style="display:flex;gap:8px"><input id="flow-proof-week" type="number" min="1" value="${o.semana}"><button class="btn" onclick="PLATINUM_FLOWS.buscarComprobantes('${oid}')">Buscar</button></div><p class="fhint">Cruzar semanas requiere propuesta y aprobación expresa, sin cambiar la fecha ni semana del comprobante.</p>
   <label>Comprobante</label><select id="flow-proof"><option value="">Selecciona</option>${pagos.map(x=>`<option value="P:${x.id}">Transferencia $${money(x.importe)} · ${esc(fechaClara(x.fecha))} · ${esc(x.folio)}</option>`).join('')}${cheques.map(x=>`<option value="C:${x.id}">Cheque ${esc(x.numero)} · $${money(x.importe)} · ${esc(x.estatus)}</option>`).join('')}</select>
   <label>Importe que se aplica a esta obligación</label><input id="flow-amount" type="number" min="0.01" step="0.01" value="${Number(o.saldo).toFixed(2)}"><label>Motivo / referencia de conciliación</label><textarea id="flow-reason" rows="2"></textarea></div>
   <div class="m-foot"><button class="btn dark" onclick="PLATINUM_FLOWS.aplicarComprobante('${oid}')">Confirmar aplicación</button></div>`,'md');
 }catch(e){cfg.toast(e.message,'err');}}
 async function buscarComprobantes(oid){return operation(async()=>{
  const id=state?.id,semana=Number(el('flow-proof-week')?.value),r=await call('COMPROBANTES',{obligacion_id:oid,semana});
  ensureState(id);if(!el('flow-proof'))throw Error('La captura cambió. Abre nuevamente los comprobantes.');
  el('flow-proof').innerHTML='<option value="">Selecciona</option>'+r.pagos.map(x=>`<option value="P:${x.id}">${periodoBreve(semana)} · Transferencia $${money(x.importe)} · ${esc(fechaClara(x.fecha))} · ${esc(x.folio)}</option>`).join('')+r.cheques.map(x=>`<option value="C:${x.id}">${periodoBreve(semana)} · Cheque ${esc(x.numero)} · $${money(x.importe)}</option>`).join('');
  cfg.toast(`${r.pagos.length+r.cheques.length} comprobante(s) del trabajador en ${periodoBreve(semana)}.`,'ok');
 });}
 async function aplicarComprobante(oid){return operation(async()=>{
  const o=state?.data.saldos.find(x=>x.id===oid);if(!o)throw Error('Actualiza el cierre.');
  const [kind,id]=String(el('flow-proof').value).split(':');if(!id)throw Error('Selecciona un comprobante.');
  const p={obligacion_id:oid,importe:Number(el('flow-amount').value),motivo:el('flow-reason').value,[kind==='P'?'pago_id':'cheque_id']:id};
  if(!same(state.paymentDraft?.payload,p))state.paymentDraft={payload:{...p},key:root.crypto.randomUUID()};
  p.clave_idempotencia=state.paymentDraft.key;
  if(!root.confirm(`¿Aplicar $${money(p.importe)} a ${o.nombre}, ${o.tipo}?`))return;
  try{await call('APLICAR_PAGO',p);}catch(e){
   if(/histórica|histórico|Posible comprobante duplicado|semana del comprobante difiere/i.test(e.message)
     &&root.confirm(e.message+'\n\n¿Enviar esta aplicación concreta a aprobación del administrador?')){
    await call('SOLICITAR',{cierre_id:state.id,tipo:/duplicado/i.test(e.message)?'EVIDENCIA_DISTINTA':'REGULARIZACION',motivo:p.motivo,propuesta:p});
    cfg.toast('Aplicación propuesta al administrador. No se sumó ningún pago.','ok');await abrirCierre(state.id);return;
   }throw e;
  }
  cfg.toast('Comprobante vinculado; saldo confirmado por la base.','ok');await abrirCierre(state.id);
 });}
 function aplicaciones(oid){try{
  const rows=state.data.aplicaciones.filter(x=>x.obligacion_id===oid);
  cfg.modal(head('Aplicaciones e historial',`PLATINUM_FLOWS.abrirCierre('${state.id}')`)+`<div class="m-body">${table(['Fecha','Importe','Fuente','Estado','Acción'],rows.map(a=>`<tr><td>${esc(new Date(a.created_at).toLocaleString('es-MX'))}</td><td>$${money(a.importe)}</td><td>${a.cheque_id?'Cheque':'Banco'}</td><td>${a.retirado_en?'Retirada · '+esc(a.motivo_retiro):'Vigente'}</td><td>${permissions.admin&&!a.retirado_en?`<button class="btn danger" onclick="PLATINUM_FLOWS.retirar('${a.id}')">Retirar aplicación</button>`:''}${permissions.admin&&!a.retirado_en&&a.pago_id&&root.PLATINUM_PAGO_CORREGIR?`<button class="btn" onclick="PLATINUM_PAGO_CORREGIR.abrir('${a.pago_id}',()=>PLATINUM_FLOWS.abrirCierre('${state.id}'))">Era de otra persona…</button>`:''}</td></tr>`))}</div>`,'lg');
 }catch(e){cfg.toast(e.message,'err');}}
 async function retirar(id){return operation(async()=>{if(!root.confirm('¿Retirar sólo la aplicación? El comprobante y la bitácora se conservan.'))return;if(!await frase('RETIRAR APLICACION'))return;const motivo=root.prompt('Motivo (mínimo 10 caracteres):');if(motivo===null)return;await call('RETIRAR_APLICACION',{aplicacion_id:id,motivo,confirmacion:'RETIRAR APLICACION'});await abrirCierre(state.id);});}
 async function transferencia(wid,sem){
  if(root.PLATINUM_IMPORTACION_BANCARIA)return root.PLATINUM_IMPORTACION_BANCARIA.abrir({obra_id:context().obra?.id,semana:sem,concepto:'FINIQUITO',trabajador_id:wid});
  try{
   await loadPermissions();if(!permissions.transferencia)throw Error('Sin permiso para esta excepción.');
   const {workers}=context(),w=workers.find(x=>x.id===wid);if(!w)throw Error('Abre la obra correspondiente al trabajador.');
   const result=await context().sb.from('pagos').select('id,trabajador_id,importe,estado,fecha_pago,folio_lote').eq('obra_id',w.obra_id).eq('trabajador_id',wid).eq('semana','S'+sem).eq('estado','EXITOSO').eq('medio','TRANSFERENCIA').eq('importe',Number(w.monto_finiquito)).limit(50);
   if(result.error)throw Error('No se pudieron consultar los comprobantes: '+result.error.message);
   const pagos=(result.data||[]).map(p=>({...p,fecha:p.fecha_pago,folio:p.folio_lote}));
   cfg.modal(head('Finiquito por transferencia autorizada',state?.id?`PLATINUM_FLOWS.abrirCierre('${state.id}')`:'openControlPagos()')+`<div class="m-body"><b>#${esc(w.no_trab)} ${esc(cfg.fullName(w))} · ${periodoBreve(sem)} · $${money(w.monto_finiquito)}</b><p class="fhint">Contabilidad sólo puede sustituir un cheque pendiente sin número ni consecutivo por una transferencia exitosa exactamente conciliada. No cambia el sueldo ni el método ordinario de la ficha.</p>
    <label>Transferencia importada</label><select id="flow-ft-pago">${permissions.admin?'<option value="">Sin comprobante · sólo declarado, NO pagado</option>':'<option value="">Selecciona la transferencia exacta</option>'}${pagos.map(p=>`<option value="${p.id}">$${money(p.importe)} · ${esc(fechaClara(p.fecha))} · ${esc(p.folio)}</option>`).join('')}</select><label>Motivo de la excepción</label><textarea id="flow-reason" rows="3"></textarea></div>
    <div class="m-foot"><button class="btn dark" onclick="PLATINUM_FLOWS.confirmarTransferencia('${wid}',${Number(sem)})">Confirmar excepción</button></div>`,'md');
  }catch(e){cfg.toast(e.message,'err');}
 }
 async function confirmarTransferencia(wid,sem){return operation(async()=>{
  const pago=el('flow-ft-pago').value||null;if(!permissions.admin&&!pago)throw Error('Selecciona el comprobante bancario importado.');
  if(!root.confirm('¿Sustituir únicamente el cheque pendiente sin numeración? Los expedidos no se cancelan por esta vía.'))return;
  if(!await frase('CONFIRMAR TRANSFERENCIA'))return;
  await call('TRANSFERIR_FINIQUITO',{trabajador_id:wid,semana:sem,pago_id:pago,motivo:el('flow-reason').value,confirmacion:'CONFIRMAR TRANSFERENCIA'});
  cfg.toast(pago?'Transferencia conciliada y cheque pendiente retirado.':'Excepción declarada; comprobante bancario pendiente.','ok');await cfg.reload();if(state?.id)await abrirCierre(state.id);else cfg.openPayments();
 });}
 async function bandeja(consolidado=false,resumen=false){try{
  if(!consolidado&&!resumen&&root.PLATINUM_RECORRIDO)return root.PLATINUM_RECORRIDO.abrir();
  await loadPermissions();const ctx=context();if(consolidado&&!permissions.admin)throw Error('El consolidado es exclusivo del administrador.');
  if(!consolidado&&!ctx.obra)throw Error('Selecciona un centro de trabajo.');
  const d=await call('BANDEJA',{obra_id:consolidado?null:ctx.obra.id});lista={solicitudes:d.solicitudes||[],consolidado:consolidado===true};// el cierre abierto detrás se conserva
  cfg.modal(head(consolidado?'Pendientes · consolidado del administrador':'Pendientes de mi centro')+`<div class="m-body"><p class="fhint">Cada razón social conserva su alcance. Pago registrado y entrega de cheques son controles distintos.</p><div style="display:flex;gap:8px">${ctx.obra?'<button class="btn" onclick="PLATINUM_FLOWS.bandeja(false,true)">Mi centro</button>':''}${permissions.admin?'<button class="btn" onclick="PLATINUM_FLOWS.bandeja(true)">Consolidado</button>':''}<button class="btn" onclick="PLATINUM_FLOWS.historicos(${consolidado===true})">Revisión de cierres</button></div>
   ${table(['Empresa / centro','Nómina / NOI','Cheques','Saldo por aplicar','Personal / seguridad social','Acción'],d.centros.map(o=>`<tr><td><small>${esc(o.empresa)}</small><br><b>${esc(o.nombre)}</b></td><td>${o.cierres_pendientes} cierre(s)<br>${o.diferencias_noi} diferencia(s)</td><td>${o.cheques_pendientes} sin expedir<br>${o.entregas_pendientes} expedido(s) por entregar</td><td>$${money(o.saldos)}</td><td>${o.movimientos_ss} trámite(s)<br>${o.expedientes_pendientes} expediente(s)<br>${o.documentos_vencidos} vigencia(s) vencida(s)${o.casos_imss==null?'':'<br>'+o.casos_imss+' caso(s) IMSS'}</td><td><button class="btn" onclick="PLATINUM_FLOWS.abrirCentro('${o.id}')">Abrir centro</button></td></tr>`))}
   <div class="sect">Solicitudes y aprobaciones</div>${renderSolicitudes(d.solicitudes||[],true)}</div>`,'lg');
  }catch(e){cfg.toast(e.message,'err');}}
 async function abrirCentro(id){try{await cfg.go(id);cfg.openControl();}catch(e){cfg.toast(e.message,'err');}}
 async function historicos(consolidado=false){return operation(async()=>{
  await loadPermissions();const ctx=context(),obraId=ctx.obra?.id;
  if(consolidado&&!permissions.admin)throw Error('El consolidado es exclusivo del administrador.');
  if(!consolidado&&!obraId)throw Error('Selecciona un centro de trabajo.');
  const {data,error}=await ctx.sb.rpc('control_revision_historica',{p_obra:consolidado?null:obraId});
  if(error)throw Error(error.message);if(context().obra?.id!==obraId)throw Error('Cambió el centro durante la revisión. Vuelve a abrirla.');
  if(!data?.solo_lectura||!Array.isArray(data.cierres))throw Error('La revisión no devolvió una respuesta completa.');
  cfg.modal(head('Revisión de cierres · '+(consolidado?'consolidado':'mi centro'))+`<div class="m-body"><p>Esta consulta no modifica importes, personal ni comprobantes. Un PDF sólo respalda timbrado después de verificar folio fiscal, sello, identidad, fechas e importes. Los conteos pueden incluir nómina y finiquito del mismo trabajador.</p>
   ${table(['Empresa / centro','Semana / estado','Total guardado','NOI / PDF / XML','Conciliación','Acción'],data.cierres.map(c=>`<tr><td><small>${esc(c.empresa)}</small><br>${esc(c.centro)}</td><td>S${esc(c.semana)} · ${esc(c.periodo)}<br>${esc(textoEstado(c.estado))}<br><small>${c.integrado?'Versión integrada':'Legado sin adoptar'}${c.sucio?' · fuentes modificadas':''}</small></td><td>$${money(c.total)}<br><small>${esc(c.trabajadores)} trabajador(es)</small></td><td>${c.noi} / ${c.pdf} / ${c.xml}<br><small>${c.pdf_sin_leer} PDF por leer</small></td><td>${c.pendientes} pendiente(s)<br>${c.fuera_snapshot} NOI fuera de fotografía</td><td><button class="btn" onclick="PLATINUM_FLOWS.abrirHistorico('${c.obra_id}','${c.id}')">Revisar sin cambiar</button></td></tr>`))}
   <p class="fhint">Para cargar recibos usa Pagos y conciliación → Recibos de nómina → Importar recibos PDF y XML. Abre el cierre para verificar los archivos y comparar. Adoptar, regularizar o reabrir exige la aprobación correspondiente.</p></div>`,'lg');
 });}
 async function abrirHistorico(obraId,cierreId){return operation(async()=>{await cfg.go(obraId);if(context().obra?.id!==obraId)throw Error('No se pudo seleccionar el centro.');await abrirCierre(cierreId);});}
 async function exportar(id){return operation(async()=>{const d=await call('DETALLE',{cierre_id:id});await cfg.exportRows('SALDOS Y COMPROBANTES · S'+d.cierre.semana,
  ['NO.','TRABAJADOR','CONTRATISTA','CONCEPTO','MÉTODO','AUTORIZADO','PAGO REGISTRADO','SALDO','ENTREGA PENDIENTE','ESTADO'],d.saldos.map(x=>[x.numero,x.nombre,x.contratista,x.tipo,x.metodo,x.importe,x.pago_registrado,x.saldo,x.entrega_pendiente,x.estado_pago]),'SALDOS_S'+d.cierre.semana);});}
 const netosEnCurso=new Map();
 async function resolverNeto(c,{diagnostico:incluirDiagnostico=true}={}){
  const key=JSON.stringify([c.id||null,c.obra_id,c.trabajador_id,c.semana,c.tipo_pago,c.cierre_id||null,incluirDiagnostico]);
  if(netosEnCurso.has(key))return netosEnCurso.get(key);
  const task=(async()=>{try{
   const initial=context().obra?.id;if(initial!==c.obra_id)throw Error('Abre el cheque en su centro de trabajo.');
   let r=await call('NETO_CHEQUE',c);
   if(c.id&&root.PLATINUM_ARCHIVO_RECIBOS?.cotejar){
    let diagnostico;
    try{if(incluirDiagnostico)diagnostico=await root.PLATINUM_ARCHIVO_RECIBOS.cotejar(c);}
    catch(e){r={...r,advertencias:[...(r.advertencias||[]),'No se pudo abrir el detalle documental: '+e.message]};}
    if(context().obra?.id!==initial)throw Error('Cambió el centro durante la verificación.');
    const neto=r.neto==null?null:Number(r.neto);
    if(r.error)return {...r,diagnostico};
    if(!Number.isFinite(neto)||neto<=0)return {...r,diagnostico,error:'El respaldo de este concepto indica $0 o un neto no positivo; no corresponde expedir cheque.'};
    return {...r,neto,diagnostico};
   }
   const notes=[],tp=c.tipo_pago==='FINIQUITO'?'FINIQUITO':'NOMINA';
   if(!r.error||['SIN_RESPALDO','DIFERENCIA_FUENTES'].includes(r.estado))for(const doc of [...new Map((r.recibos_sin_leer||[]).map(d=>[d.id,d])).values()].slice(0,20)){
    if(context().obra?.id!==initial)throw Error('Cambió el centro durante la verificación.');
    try{
     const info=doc.datos_confirmados?{neto:Number(doc.datos_confirmados.neto),tipo:doc.nomina_tipo||null,datos:doc.datos_confirmados}:await cfg.readReceipt(doc);
     if(!Number.isFinite(info.neto)||!info.datos)throw Error('El PDF necesita lectura asistida con Gemini.');
     if(info.tipo&&info.tipo!==tp)throw Error('El tipo de recibo no corresponde al cheque.');
     if(!info.tipo&&!root.confirm('El PDF no distingue expresamente nómina de finiquito. Revisa el recibo de '+fechaClara(info.datos.periodo_inicio)+' al '+fechaClara(info.datos.periodo_fin)+' por $'+money(info.neto)+'. ¿Confirmas que corresponde a '+tp+' de este trabajador?'))throw Error('Recibo pendiente de clasificar; no se usó su importe.');
     if(context().obra?.id!==initial)throw Error('Cambió el centro durante la lectura.');
     await call('RECIBO',{documento_id:doc.id,hash:doc.hash,neto:info.neto,tipo:info.tipo||tp,datos:info.datos});
    }catch(e){notes.push(textoError(e));}
   }
   if(context().obra?.id!==initial)throw Error('Cambió el centro durante la verificación.');
   r=await call('NETO_CHEQUE',c);
   if(r.error)return {...r,error:r.error+(notes.length?' '+[...new Set(notes)].join(' '):''),puede_leer_pdf:!!r.recibos_sin_leer?.length};
   if(!Number.isFinite(Number(r.neto))||Number(r.neto)<=0)return {error:'El respaldo de este concepto indica $0 o un neto no positivo; no corresponde expedir cheque.'};
   return {...r,neto:Number(r.neto),advertencias:[...new Set([...(r.advertencias||[]),...notes])]};
  }catch(e){return {error:e.message};}})();
  netosEnCurso.set(key,task);try{return await task;}finally{netosEnCurso.delete(key);}
 }
 async function obtenerVersiones(obras,sem){return call('VERSIONES_EXPORTACION',{obras,semana:Number(String(sem).replace(/\D/g,''))});}
 function filtrarAbiertos(act,fins,versions){
  const locked=(versions?.cierres||[]).filter(c=>['AUTORIZADO','TIMBRADO','PAGADO'].includes(c.estado));
  const covered=(w,fin)=>locked.some(c=>c.obra_id===w.obra_id&&(c.periodo==='TODOS'||fin||(w.periodo_pago||'SEMANAL')===c.periodo));
  return {act:act.filter(w=>!covered(w,false)),fins:fins.filter(w=>!covered(w,true))};
 }
 async function versionarModelo(live,opt){
  const r=opt.versiones||await obtenerVersiones(opt.obras,opt.sem);
  let filas=live.filas.slice();const notas=[];
  for(const c of r.cierres||[]){
   if(!['AUTORIZADO','TIMBRADO','PAGADO'].includes(c.estado))continue;
   if(c.sucio)throw Error('La versión aprobada requiere revisión de sus fuentes. Solicita reapertura antes de exportar otra cifra.');
   if(!c.version_id||!c.snapshot?.modelo?.filas)throw Error(`S${opt.sem}, centro autorizado sin desglose sellado. Revisa el legado o solicita regularización; no se recalculará una semana aprobada.`);
   if(opt.desde&&c.snapshot.desde&&opt.desde!==c.snapshot.desde||opt.hasta&&c.snapshot.hasta&&opt.hasta!==c.snapshot.hasta)throw Error('Las fechas seleccionadas no corresponden al cierre autorizado.');
   const applies=f=>f.w.obra_id===c.obra_id&&(c.periodo==='TODOS'||f.fin||(f.w.periodo_pago||'SEMANAL')===c.periodo);
   filas=filas.filter(f=>!applies(f));
   const frozen=c.snapshot.modelo.filas.filter(f=>(!opt.contratista||f.w.contratista===opt.contratista)&&(opt.periodo==='TODOS'||f.fin||(f.w.periodo_pago||'SEMANAL')===opt.periodo));
   filas.push(...frozen.map(f=>({...f,pago:f.fin&&(c.transferencias||[]).includes(f.w.id)?'TRANSFERENCIA':f.pago,w:{...f.w},items:(f.items||[]).map(i=>({...i,w:{...f.w}}))})));notas.push(c.version_id);
  }
  return {...live,filas,items:filas.flatMap(x=>x.items||[]),act:filas.filter(x=>!x.fin).map(x=>x.w),fins:filas.filter(x=>x.fin).map(x=>x.w),
   neto:round(filas.reduce((n,x)=>n+Number(x.neto),0)),costo:round(filas.reduce((n,x)=>n+Number(x.costo),0)),versiones:notas};
 }
 function manual(){cfg.modal(head('Guía breve · flujo integrado')+`<div class="m-body" style="line-height:1.65"><p><b>1. Preparar.</b> Registra movimientos, incidencias, créditos e incapacidades. El motor existente genera la fotografía del borrador. Una incidencia automática desactualizada debe revisarse antes de exportar.</p><p><b>2. Conciliar.</b> Usa NOI o el recibo individual verificable; si existen ambos deben coincidir. Las diferencias bloquean autorización y expedición.</p><p><b>3. Dispersar y subir comprobantes.</b> Con la conciliación NOI guardada ya puedes subir los comprobantes del banco: se aplican sin esperar la autorización ni el timbrado. Si el depósito incluye previsión social, se aplica completo al autorizar.</p><p><b>4. Autorizar.</b> Cualquier VIP con edición autoriza directamente, con confirmación. No hay etapa de revisión. Queda una versión fija; un cambio posterior exige reapertura.</p><p><b>5. Timbrado.</b> XML o PDF fiscal verificado de cada persona. Se validan folio, identidad, empresa, periodo e importe. Ambas representaciones del mismo folio no duplican el total. No se simula consulta de vigencia ante SAT.</p><p><b>6. Marcar pagado.</b> Otra persona VIP distinta de quien autorizó marca pagado, sólo al resolver los saldos. Los históricos requieren revisión administrativa. Una aplicación no dispersa dinero en el banco. Los cheques expedidos cuentan como pago registrado y su entrega se controla aparte.</p><p><b>7. Historia y excepciones.</b> Reabrir conserva versiones y comprobantes. Las regularizaciones se aprueban expresamente. Una excepción individual de efectivo no autoriza otras ni crea una transferencia ficticia.</p><p class="fhint">Todo se limita a tus empresas, centros y permisos. No se envían correos ni se realizan trámites ante autoridades desde este módulo.</p></div>`,'lg');}
 root.PLATINUM_FLOWS=Object.freeze({cargarContexto:(d,p)=>{if(d.cierre.obra_id!==context().obra?.id)throw Error('Cambió el centro');permissions=p;lista=null;d._recibos_errores=recibosConError.get(d.cierre.id)||[];state={id:d.cierre.id,obraId:d.cierre.obra_id,data:d,dirty:false};},tablaSolicitudes:()=>renderSolicitudes(state?.data?.solicitudes||[]),tablaSaldos:()=>renderSaldos(state?.data?.saldos||[]),configure,crearCierre,abrirCierre,filtrar,preparar,enviarPropuesta,importarNOI,transicion,leerRecibos,solicitar,enviarSolicitud,revisarSolicitud,decidir,aplicarSolicitud,adoptar,comprobantes,buscarComprobantes,aplicarComprobante,aplicaciones,retirar,transferencia,confirmarTransferencia,bandeja,abrirCentro,historicos,abrirHistorico,exportar,resolverNeto,obtenerVersiones,filtrarAbiertos,versionarModelo,pagosUnicos,avisarCambio,manual,call,revisarComprobantes,confirmarVinculos,
  _test:Object.freeze({canon,same,round})});
})(typeof window==='undefined'?globalThis:window);
