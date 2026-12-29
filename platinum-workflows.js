/* PLATINUM · coordinación financiera y pendientes. No implementa fórmulas de nómina.
   Calcula el motor existente; este módulo versiona, concilia y vincula evidencia. */
(function(root){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??''),
  periodoBreve=(n,o)=>globalThis.periodoBreve?.(n,o)??'S'+n;
 let cfg=null,state=null,lista=null,busy=false,permissions={admin:false,escritura:false,transferencia:false},permisosSol=null;
 // Solicitudes de una semana terminada: el resto de la pantalla puede seguir en consulta.
 const puedeSol=()=>permisosSol||permissions;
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
 async function loadPermissions(){permissions=await call('PERMISOS');permisosSol=null;return permissions;}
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
  const data=await cfg.capture(sem,periodo,{guardar:true});const r=await call('CREAR',{...data,observaciones:obs});
  cfg.toast('Borrador preparado: '+periodoBreve(sem)+' · '+periodo+'. Concilia NOI o recibos y autoriza con acceso VIP. Otra persona deberá marcar pagado.','ok');if(!root.PLATINUM_CONCILIADOR_SEMANAL)await cfg.reload();await abrirCierre(r.cierre_id);
 });}
 async function abrirCierre(id,paso){
  if(root.PLATINUM_CONCILIADOR_SEMANAL)return root.PLATINUM_CONCILIADOR_SEMANAL.cierre(id,paso);
  try{
   const initial=context().obra?.id;const p=await call('PERMISOS');
   if(p.aprobar_cierre){const ajuste=await call('APLICAR_CENTAVOS_APROBADOS',{cierre_id:id});if(ajuste.aplicado)cfg.toast(`Corrección histórica autorizada aplicada: ${ajuste.casos} incidencia(s). Salarios y pagos preservados.`,'ok');}
   const d=await call('DETALLE',{cierre_id:id});
   if(context().obra?.id!==initial||d.cierre.obra_id!==initial)throw Error('El centro cambió durante la carga. Abre nuevamente el cierre.');
   permissions=p;permisosSol=null;state={id,obraId:initial,data:d,dirty:false};await renderCierre();
  }catch(e){cfg.toast(e.message,'err');}
 }
 function saldosVigentes(d){return(d.saldos||[]).filter(x=>x.vigente&&x.cierre_id===d.cierre.id&&(!d.flujo?.version_id||x.version_id===d.flujo.version_id));}
 function renderCierre(){if(!root.PLATINUM_CONCILIADOR)throw Error('No cargó el Conciliador General; actualiza la plataforma.');return root.PLATINUM_CONCILIADOR.mostrarCierre({...state.data,_recibos_errores:recibosConError.get(state.id)||[]},permissions);}
 function renderSaldos(rows){return table(['No. / trabajador','Concepto / método','Autorizado','Registrado','Saldo','Entrega','Acciones'],rows.map(o=>`<tr><td><b>#${esc(o.numero)} ${esc(o.nombre)}</b><br><small>${esc(o.contratista)}</small></td><td>${esc(textoEstado(o.tipo))}<br><small>${esc(textoEstado(o.metodo))}${o.vigente?'':' · versión archivada'}</small></td><td>$${money(o.importe)}</td><td>$${money(o.pago_registrado)}</td><td>$${money(o.saldo)}<br><small>${esc(textoEstado(o.estado_pago))}</small></td><td>${Number(o.entrega_pendiente)>0?'Pendiente $'+money(o.entrega_pendiente):'—'}</td><td>${permissions.escritura&&o.vigente&&o.cierre_id===state.id&&Number(o.saldo)>0?`<button class="btn" onclick="PLATINUM_FLOWS.comprobantes('${o.id}')">Vincular comprobante</button>`:''}${o.tipo==='FINIQUITO'&&permissions.transferencia?` <button class="btn" onclick="PLATINUM_FLOWS.transferencia('${o.trabajador_id}',${o.semana})">Transferencia autorizada</button>`:''}${permissions.admin?` <button class="btn" onclick="PLATINUM_FLOWS.aplicaciones('${o.id}')">Aplicaciones</button>`:''}</td></tr>`));}
 function filtrar(q){if(!state)return;const n=String(q||'').toLocaleUpperCase('es-MX');el('flow-saldos').innerHTML=renderSaldos(state.data.saldos.filter(o=>`${o.numero} ${o.nombre} ${o.contratista}`.toLocaleUpperCase('es-MX').includes(n)));}
 function avisarCambio(){if(state&&el('flow-change')){state.dirty=true;el('flow-change').textContent='Hay cambios compartidos. Actualiza esta vista antes de aprobar; tu captura no se ha borrado.';}}
 async function preparar(id){return operation(async()=>{
  ensureState(id);if(!puedeSol().escritura)throw Error('Acceso de consulta.');
  const d=await call('DETALLE',{cierre_id:id}),pasada=String(d.cierre.snapshot?.hasta||'9999')<today();
  // Una fotografía antigua sin desglose se conserva tal cual si ya cuadra con NOI; con diferencias se corrige como las demás.
  if(esLegadoSinPreparar(d)&&(!pasada||puedeSol().aprobar_cierre&&d.cierre.archivo_noi_sha256&&Number(d.diagnostico?.pendientes||0)===0&&Number(d.diagnostico?.fuera_snapshot||0)===0)){
   if(await prepararLegado(d)){cfg.toast('Fotografía histórica conciliada preparada; importes preservados.','ok');if(!root.PLATINUM_CONCILIADOR_SEMANAL)await cfg.reload();await abrirCierre(id);}return;
  }
  // Una semana terminada primero se compara: su ISR calculado se guarda al aplicar la corrección, no al consultarla.
  const captured=await cfg.capture(d.cierre.semana,d.cierre.periodo,{revisar:pasada,guardar:!pasada});
  let cuerpo=captured;
  if(captured.snapshot.hasta<today()){
   const {cambios,iguales,respaldar}=compararFotografias(d,captured.snapshot,captured.pendientes);
   if(cambios.length){state.proposal={captura:captured,datos:d,cambios,iguales,respaldar};mostrarComparacion(id);return;}
   cuerpo=cfg.mezclar(await conISRGuardado(d,captured,iguales,respaldar),d.cierre.snapshot,[],iguales);
  }
  await call('PREPARAR',{cierre_id:id,...envio(cuerpo),revision:d.cierre.snapshot_sha256,solicitud_id:null});cfg.toast('Fotografía actualizada. Revisa otra vez las diferencias NOI.','ok');if(!root.PLATINUM_CONCILIADOR_SEMANAL)await cfg.reload();await abrirCierre(id);
 });}
 const envio=({pendientes,...c})=>c;
 const deltaISR=f=>f?.isr_mensual?round(f.isr_mensual.delta_isr):null;
 // La fotografía le hace el ajuste anual y después se marcó «No»: ese importe ya no se puede autorizar, aunque salga igual.
 const yaSinAnual=(a,b)=>a?.isr_mensual?.metodo==='ANUAL'&&b?.isr_mensual?.motivo_sin_anual==='marcado sin ajuste anual';
 // Calculado hoy y sin guardar, o importado de NOI con su respaldo por poner al día.
 const isrSinRespaldo=f=>!!f?.isr_mensual&&(f.isr_mensual.fuente_id==null||f.isr_mensual.renovar===true);
 // El que está guardado en la base: si el de hoy es un cálculo sin guardar, el anterior todavía se puede autorizar.
 const isrGuardado=f=>f?.isr_mensual&&f.isr_mensual.fuente_id==null?(f.isr_mensual.delta_guardado==null?null:round(f.isr_mensual.delta_guardado)):deltaISR(f);
 /* ISR quincenal calculado hoy y todavía sin guardar de los renglones que sí se van a usar (los que se conservan no lo ocupan,
    salvo «respaldar»: el mismo importe de la fotografía cuando en la base quedó guardado otro).
    Se guarda y se vuelve a tomar la fotografía, para que cada renglón lleve su respaldo; si algo cambió entretanto, no sigue. */
 async function conISRGuardado(d,captura,conservados,respaldar=[]){
  const quedan=new Set((conservados||[]).filter(k=>!respaldar.includes(k))),filas=captura.snapshot?.modelo?.filas||[],faltan=filas.filter(f=>!f.fin&&isrSinRespaldo(f)&&!quedan.has(f.w.id+'|NOMINA')).map(f=>f.w.id);
  if(!faltan.length)return captura;
  const nueva=await cfg.capture(d.cierre.semana,d.cierre.periodo,{revisar:true,guardar:true,solo:faltan}),antes=renglonesFotografia(captura.snapshot),hoy=renglonesFotografia(nueva.snapshot);
  if(faltan.some(id=>{const f=hoy.get(id+'|NOMINA')?.fila;return !f?.isr_mensual||isrSinRespaldo(f);})||antes.size!==hoy.size||[...antes].some(([k,x])=>!mismoRenglon(x,hoy.get(k))))throw Error('Los datos cambiaron mientras se comparaba. Compara otra vez.');
  return nueva;
 }
 /* Una propuesta aprobada lleva el ISR calculado al enviarla, que no se guardó hasta esta decisión. Se comprueba que hoy salga
    el mismo y, con guardar, se conserva; si ya es otro, no se aplica y hay que comparar de nuevo. */
 async function respaldarISR(s,guardar,cierre){
  const nominas=(s?.modelo?.filas||[]).filter(f=>!f.fin),filas=nominas.filter(f=>f.isr_mensual),compensan=nominas.filter(f=>f.isr_compensacion?.importe>0);if(!filas.length&&!compensan.length)return;
  if(context().obra?.id!==s.obra_id)await cfg.go(s.obra_id);
  const captura=await cfg.capture(s.semana,s.periodo,{revisar:true,guardar:false}),hoy=renglonesFotografia(captura.snapshot),faltan=[];
  // Pendiente: hoy ya no sale su ISR y la base sólo acepta su renglón si es el mismo de la fotografía vigente. Si sólo es que esta cuenta no ve su previsión, basta el ISR guardado.
  const pendientes=new Map((captura.pendientes||[]).map(p=>[p.id,p])),vigente=[...pendientes.values()].some(p=>!p.reservada)?renglonesFotografia((await call('DETALLE',{cierre_id:cierre})).cierre.snapshot):new Map(),limpia=({w,items,sinCuenta,...r})=>r,igualVigente=(k,f)=>!!vigente.get(k)?.fila&&same(limpia(vigente.get(k).fila),limpia(f));
  for(const f of filas){
   const k=f.w.id+'|NOMINA',h=hoy.get(k)?.fila,p=pendientes.get(f.w.id);
   if(p?p.delta!=null&&round(p.delta)!==deltaISR(f)||!p.reservada&&!igualVigente(k,f)
    :h?.isr_mensual&&(yaSinAnual(f,h)||!(isrSinRespaldo(h)&&deltaISR(h)===deltaISR(f))&&isrGuardado(h)!==deltaISR(f)))throw Error(`Esta propuesta ya no se puede aplicar: el ISR de #${f.w.no_trab} cambió después de enviarla. Compara otra vez la semana y envía una nueva.`);
   if(!p&&isrSinRespaldo(h)&&deltaISR(h)===deltaISR(f))faltan.push(f.w.id); // quien ya no está en el centro lo comprueba la base
  }
  for(const f of compensan)if(!root.isrSPropuestaCabe(f,hoy.get(f.w.id+'|NOMINA')?.fila))throw Error(`Esta propuesta ya no se puede aplicar: el saldo a favor de ISR de #${f.w.no_trab} se compensó en otras nóminas después de enviarla. Compara otra vez la semana y envía una nueva.`);
  if(guardar&&faltan.length)await cfg.capture(s.semana,s.periodo,{revisar:true,guardar:true,solo:faltan});
 }
 function esLegadoSinPreparar(d){return !d.flujo&&!d.cierre.snapshot?.modelo&&['BORRADOR','REVISADO'].includes(d.cierre.estado);}
 async function prepararLegado(d){
  await loadPermissions();if(!permissions.aprobar_cierre)throw Error('La preparación histórica requiere acceso VIP.');
  if(!root.confirm(`${periodoBreve(d.cierre.semana)}: ¿preparar esta fotografía histórica conservando sus importes?\n\nLa base comprobará que todo coincide con NOI y los comprobantes. No se recalculará con los trabajadores actuales ni se registrarán pagos.`))return false;
  await call('PREPARAR_LEGADO',{cierre_id:d.cierre.id,revision:d.cierre.snapshot_sha256,snapshot:d.cierre.snapshot,confirmacion:'PRESERVAR S'+d.cierre.semana});return true;
 }
 /* Semana terminada: sólo los renglones que cambian entre dos fotografías, con lo que pagó NOI.
    Viene elegido el importe más cercano a NOI; así un aumento posterior no altera la semana vieja. */
 const claveRenglon=x=>x.trabajador_id+'|'+(x.tipo||'NOMINA');
 const fiscalRenglon=x=>x?round(Number(x.monto)-previsionRenglon(x)):null;
 const previsionRenglon=x=>(x?.tipo||'NOMINA')==='NOMINA'?Math.min(Number(x?.prevision_social)||0,Number(x?.monto)||0):0;
 const metodoRenglon=x=>x.metodo_pago||(x.tipo==='FINIQUITO'?'CHEQUE':'TRANSFERENCIA');
 const iguales=(a,b,ks)=>ks.every(k=>round(Number(a?.[k])||0)===round(Number(b?.[k])||0));
 // Lo aplicado se compara por captura, no por neto: un aumento posterior mueve centavos del ISR de las mismas horas extra.
 const eventosFila=x=>[...(x?.fila?.jornada?.eventos||[]),...(x?.fila?.aguinaldo?.lineas||[])];
 const mismasCapturas=(a,b)=>{const p=eventosFila(a),q=eventosFila(b);return p.length===q.length&&p.every(e=>q.includes(e));};
 const mismosImportes=(a,b)=>iguales(a,b,['monto','prevision_social','retenciones'])&&metodoRenglon(a)===metodoRenglon(b);
 const otroContratista=x=>!!x.antes?.fila&&!!x.ahora?.fila&&String(x.antes.fila.w?.contratista||'')!==String(x.ahora.fila.w?.contratista||'');
 // Sin importes distintos también cuenta cambiar de contratista o de tipo de descuento: mueve costo de un lado a otro.
 const mismoRenglon=(a,b)=>!!a&&!!b&&mismosImportes(a,b)&&(!b.fila||!!a.fila&&!otroContratista({antes:a,ahora:b})&&iguales(a.fila,b.fila,['sueldo','incidencias','creditos','otras']));
 function renglonesFotografia(s){
  const filas=new Map((s?.modelo?.filas||[]).map(f=>[f.w?.id+'|'+(f.fin?'FINIQUITO':'NOMINA'),f]));
  return new Map((s?.items||[]).map(x=>[claveRenglon(x),{...x,fila:filas.get(claveRenglon(x))||null}]));
 }
 function sugerirAnterior(x){
  if(!x.antes||x.obligado)return x.obligado==='antes';
  const a=fiscalRenglon(x.antes),b=fiscalRenglon(x.ahora);
  if(x.noi!=null){const da=round(Math.abs(a-x.noi)),db=x.ahora?round(Math.abs(b-x.noi)):Infinity;if(da!==db)return da<db;}
  // NOI no distingue entre los dos: sólo se conserva el anterior si el pago fiscal no cambió y hoy no trae más previsión.
  return !!x.ahora&&a===b&&metodoRenglon(x.antes)===metodoRenglon(x.ahora)&&previsionRenglon(x.ahora)<=previsionRenglon(x.antes);
 }
 // La nómina que se conserva y el finiquito nuevo de la misma persona van juntos: no se suman los dos sin que alguien lo decida.
 function sugerir(cambios){
  for(const x of cambios)x.conservar=sugerirAnterior(x);
  for(const x of cambios)if(!x.antes&&x.noi==null&&cambios.some(y=>y!==x&&y.antes&&!y.ahora&&y.conservar&&y.antes.trabajador_id===x.ahora.trabajador_id))x.conservar=true;
  return cambios;
 }
 const anualGuardado=f=>f?.isr_anual?.fuente_id?f.isr_anual.fuente_id+'|'+f.isr_anual.revision:'';
 function compararFotografias(d,next,pendientes=[]){
  const antes=renglonesFotografia(d.cierre.snapshot),ahora=renglonesFotografia(next),falta=new Map((pendientes||[]).map(x=>[x.id+'|NOMINA',x])),respaldar=[];
  const noi=new Map((d.diagnostico?.filas||[]).filter(f=>f.noi!=null).map(f=>[f.trabajador_id+'|'+f.tipo,round(f.noi)])),igual=[],cambios=[];
  // Quien está en el reporte y todavía no en la fotografía: NOI lo guardó sólo con su número.
  const soloNOI=new Map((permisosSol?.solo_noi||[]).map(f=>[f.numero+'|'+f.tipo,round(f.noi)]));
  for(const k of new Set([...antes.keys(),...ahora.keys()])){
   const a=antes.get(k)||null,b=ahora.get(k)||null;
   if(!falta.has(k)&&mismoRenglon(a,b)&&mismasCapturas(a,b)&&deltaISR(a.fila)===deltaISR(b.fila)&&!yaSinAnual(a.fila,b.fila)){
    // El importe es el mismo, pero en la base quedó otro ISR (por ejemplo, se importó el Anual y luego se marcó «No»): se vuelve a guardar el de la fotografía.
    if(a.fila){igual.push(k);if(a.fila.isr_mensual&&isrGuardado(b.fila)!==deltaISR(a.fila))respaldar.push(k);}
    continue;
   }
   const n=noi.has(k)?noi.get(k):soloNOI.get((b||a).numero+'|'+(b||a).tipo)??null,x={clave:k,antes:a,ahora:b,noi:n,obligado:null,nota:''};
   if(b&&falta.has(k)){
    const p=falta.get(k);x.obligado='antes';x.nota=p.motivo.replace(/^./,c=>c.toUpperCase())+'.';
    if(a?.fila&&p.delta!=null&&deltaISR(a.fila)!==round(p.delta))x.nota+=p.reservada?' Su ISR mensual se volvió a guardar: pide a administración que prepare esta corrección.':' Su ISR mensual ya se guardó con otro importe: corrígelo en «ISR mensual quincenal» antes de seguir.';
   }
   else if(a&&!a.fila&&next?.modelo){x.obligado='nuevo';x.nota='La fotografía anterior no guardó su desglose.';}
   else if(yaSinAnual(a?.fila,b?.fila)){x.obligado='nuevo';x.nota='Quedó marcado sin ajuste anual: el importe anterior ya no se puede autorizar.';}
   else if(a?.fila&&b?.fila&&isrGuardado(b.fila)!==deltaISR(a.fila)){x.obligado='nuevo';x.nota='Su ISR mensual se volvió a guardar con otro importe; el anterior ya no se puede autorizar.';}
   else if(a?.fila&&b?.fila&&anualGuardado(a.fila)!==anualGuardado(b.fila)&&root.isrAConservable?.(a.fila,b.fila)&&mismasCapturas(a,b))x.nota='Su ajuste anual de ISR se importó otra vez y no cambia el ISR de esta nómina. Si su salario subió después, elige «El anterior».';
   else if(a?.fila&&b?.fila&&anualGuardado(a.fila)!==anualGuardado(b.fila)&&!root.isrAConservable?.(a.fila,b.fila)){x.obligado='nuevo';x.nota='Su ajuste anual de ISR se importó, se cambió o se quitó después de la fotografía anterior; ese importe ya no se puede autorizar.';}
   else if(a?.fila&&b?.fila&&deltaISR(a.fila)!==deltaISR(b.fila))x.nota='Con los datos de hoy cambia su ISR de la quincena; sólo se guarda si eliges «El de hoy».';
   else if(eventosFila(b).some(e=>!eventosFila(a).includes(e))){x.obligado='nuevo';x.nota='Tiene horas extra, descansos o aguinaldo capturados o editados después de la fotografía anterior. Si no se pagaron, anúlalos en su ficha y vuelve a preparar.';}
   else if(eventosFila(a).some(e=>!eventosFila(b).includes(e)))x.nota='El importe anterior incluye horas extra, descansos o aguinaldo que el de hoy no trae.';
   cambios.push(x);
  }
  sugerir(cambios).sort((x,y)=>Number((x.ahora||x.antes).numero||0)-Number((y.ahora||y.antes).numero||0));
  return{cambios,iguales:igual,respaldar};
 }
 const cambiosFotografia=(d,next)=>compararFotografias(d,next).cambios;
 // La previsión se muestra aparte: NOI sólo trae la parte fiscal.
 const importeRenglon=x=>!x?'No figura':'$'+money(fiscalRenglon(x))+(round(Number(x.monto)-fiscalRenglon(x))>0?'<br><small>+ $'+money(Number(x.monto)-fiscalRenglon(x))+' previsión</small>':'');
 // Lo que cambia además del importe, en la columna de hoy.
 function detalleCambio(x){
  const r=[];if(x.antes&&x.ahora){
   if(metodoRenglon(x.ahora)!==metodoRenglon(x.antes))r.push('Pasa a '+textoEstado(metodoRenglon(x.ahora)));
   if(otroContratista(x))r.push('Contratista: '+(x.antes.fila.w.contratista||'sin asignar')+' → '+(x.ahora.fila.w.contratista||'sin asignar'));
   else if(mismosImportes(x.antes,x.ahora)&&x.antes.fila&&x.ahora.fila&&!iguales(x.antes.fila,x.ahora.fila,['sueldo','incidencias','creditos','otras']))r.push('Cambia el tipo de descuento; costo $'+money(x.antes.fila.costo)+' → $'+money(x.ahora.fila.costo));
  }
  return r.map(t=>'<br><small>'+esc(t)+'</small>').join('');
 }
 const noiRenglon=x=>x.noi==null?'—':'$'+money(x.noi)+(fiscalRenglon(x.antes)!==x.noi&&fiscalRenglon(x.ahora)!==x.noi?'<br><small>Ninguno coincide</small>':'');
 function mostrarComparacion(id){
  const p=state.proposal,sinNOI=p.cambios.every(x=>x.noi==null),guardado=!!p.datos.cierre.archivo_noi_sha256;
  const rows=p.cambios.map((x,i)=>{const r=x.ahora||x.antes,quien=esc(r.nombre);return `<tr><td data-t="No.">${esc(r.numero)}</td><td>${quien}<br><small>${esc(textoEstado(r.tipo||'NOMINA'))}</small>${x.nota?'<br><small style="color:var(--red)">'+esc(x.nota)+'</small>':''}</td><td data-t="Antes">${importeRenglon(x.antes)}</td><td data-t="Con datos de hoy">${importeRenglon(x.ahora)}${detalleCambio(x)}</td><td data-t="NOI">${noiRenglon(x)}</td><td data-t="Se guarda"><select aria-label="Importe que se guarda de ${quien}" data-renglon="${i}" onchange="PLATINUM_FLOWS.elegirRenglon(${i},this.value)"><option value="nuevo" ${x.conservar?'':'selected'} ${x.obligado==='antes'?'disabled':''}>${x.ahora?'El de hoy':'Quitar'}</option><option value="antes" ${x.conservar?'selected':''} ${x.obligado==='nuevo'?'disabled':''}>${x.antes?'El anterior':'No agregar'}</option></select></td></tr>`;});
  const guia=!sinNOI?'Viene elegido el importe más cercano a NOI.':guardado?'El reporte NOI guardado no trae importe para estos renglones.':'Aún no hay NOI con qué comparar estos renglones. Si primero guardas el reporte NOI, aquí verás qué importe coincide.';
  const todos=rows.length>3?`<div class="cg-toolbar" role="group" aria-label="Elegir en todos los renglones"><span class="fhint">En todos:</span>${sinNOI?'':'<button type="button" class="btn" onclick="PLATINUM_FLOWS.elegirTodos(\'noi\')">El más cercano a NOI</button>'}<button type="button" class="btn" onclick="PLATINUM_FLOWS.elegirTodos('antes')">El anterior</button><button type="button" class="btn" onclick="PLATINUM_FLOWS.elegirTodos('nuevo')">El de hoy</button></div>`:'';
  cfg.modal(head(periodoBreve(p.datos.cierre.semana)+' ya terminó · qué cambia',`PLATINUM_FLOWS.abrirCierre('${id}')`)+`<div class="m-body"><p><b>Todavía no se guarda nada.</b> Se comparó la fotografía anterior con las fichas e incidencias de hoy. ${rows.length} renglón(es) cambian; los demás quedan igual.</p><p class="fhint">${guia}${guardado&&p.cambios.some(x=>!x.antes)?' Como alguien entra a la fotografía, al terminar pulsa «Volver a comparar el reporte guardado».':''} Si a alguien le cambió el sueldo o el contratista después de esa semana, elige «El anterior».</p>${todos}${cfg.table(['No.','Trabajador','Antes','Con datos de hoy','NOI','Se guarda'],rows,'','tabla-cambios')}<p id="flow-total" role="status" style="margin:12px 0"></p>${p.datos.flujo?.reapertura_id?'':'<div id="flow-motivo"><label for="flow-reason">Motivo de la corrección</label><textarea id="flow-reason" rows="2" placeholder="Ejemplo: se registró tarde una falta de esa semana"></textarea></div>'}</div><div class="m-foot"><button class="btn dark" id="flow-enviar" onclick="PLATINUM_FLOWS.enviarPropuesta('${id}')"></button></div>`,'lg');
  totalPropuesta();
 }
 function elegirRenglon(i,valor){const x=state?.proposal?.cambios?.[i];if(!x)return;x.conservar=x.obligado?x.obligado==='antes':valor==='antes';totalPropuesta();}
 function elegirTodos(modo){
  const cs=state?.proposal?.cambios;if(!cs)return;
  if(modo==='noi')sugerir(cs);else for(const x of cs)x.conservar=x.obligado?x.obligado==='antes':modo==='antes';
  cs.forEach((x,i)=>{const s=root.document?.querySelector('[data-renglon="'+i+'"]');if(s)s.value=x.conservar?'antes':'nuevo';});totalPropuesta();
 }
 function totalPropuesta(){
  const p=state?.proposal,e=el('flow-total');if(!p||!e)return;const total=xs=>round(xs.reduce((n,x)=>n+Number(x?.monto||0),0)),viejo=total(p.datos.cierre.snapshot.items||[]);
  const cambian=p.cambios.filter(x=>!x.conservar),n=cambian.length,nuevo=round(viejo+cambian.reduce((n,x)=>n+Number(x.ahora?.monto||0)-Number(x.antes?.monto||0),0));
  const lejos=p.cambios.filter(x=>x.noi!=null&&(fiscalRenglon(x.conservar?x.antes:x.ahora)??0)!==x.noi).length;
  e.innerHTML=(n?`<b>Total de la semana:</b> $${money(viejo)} → <b>$${money(nuevo)}</b> · ${n} renglón(es) con cambio.`:'<b>Ningún importe cambia:</b> sólo se actualiza la fotografía.')+(lejos?` <span style="color:var(--red)">${lejos} de estos renglones no coincide(n) con NOI.</span>`:'');
  if(el('flow-enviar'))el('flow-enviar').textContent=!n?'Actualizar fotografía':puedeSol().admin||p.datos.flujo?.reapertura_id?'Aplicar corrección':'Enviar al administrador para que la apruebe';if(el('flow-motivo'))el('flow-motivo').hidden=!n;
 }
 async function enviarPropuesta(id){return operation(async()=>{try{await guardarPropuesta(id);}catch(e){
  // Otra persona guardó mientras se comparaba: la ventana ya no sirve; se avisa y se regresa al panel vigente.
  if(!/Otra persona cambió la fotografía|fuentes cambiaron|Compara otra vez/i.test(e.message))throw e;
  cfg.toast(e.message,'err');if(!root.PLATINUM_CONCILIADOR_SEMANAL)await cfg.reload();await abrirCierre(id);
 }});}
 async function guardarPropuesta(id){
  ensureState(id);const p=state.proposal;if(!p?.captura)throw Error('Otra persona cambió la fotografía mientras la comparabas. No se guardó nada: vuelve a pulsar «Preparar fotografía actual».');
  const cambian=p.cambios.filter(x=>!x.conservar),motivo=String(el('flow-reason')?.value||'').trim(),revision=p.datos.cierre.snapshot_sha256;
  const elegidos=p.cambios.filter(x=>x.conservar).map(x=>x.clave),unir=c=>envio(cfg.mezclar(c,p.datos.cierre.snapshot,elegidos,p.iguales));
  unir(p.captura); // si la combinación no se puede, lo dice antes de preguntar y sin guardar nada
  const cuerpo=async()=>unir(await conISRGuardado(p.datos,p.captura,[...elegidos,...p.iguales],p.respaldar));
  if(!cambian.length){await call('PREPARAR',{cierre_id:id,...await cuerpo(),revision,solicitud_id:null});cfg.toast('Fotografía actualizada; ningún importe cambió.','ok');}
  else{
   if(!p.datos.flujo?.reapertura_id&&motivo.length<10)throw Error('Escribe el motivo de la corrección (al menos 10 letras).');
   const reabierta=!!p.datos.flujo?.reapertura_id;// la reapertura ya trae motivo y aprobación
   if(reabierta||puedeSol().admin){
    if(!root.confirm(`¿Aplicar la corrección de ${periodoBreve(p.datos.cierre.semana)}?\n\n${cambian.slice(0,10).map(x=>{const r=x.ahora||x.antes;return '#'+r.numero+' '+r.nombre+': '+(x.antes?'$'+money(x.antes.monto):'no figuraba')+' → '+(x.ahora?'$'+money(x.ahora.monto):'se quita');}).join('\n')}${cambian.length>10?'\n… y '+(cambian.length-10)+' más':''}\n\nLos pagos y cheques registrados no cambian. Después se concilia y se autoriza.`))return;
    const listo=await cuerpo();await(reabierta?call('PREPARAR',{cierre_id:id,...listo,revision,solicitud_id:null}):call('REGULARIZAR',{cierre_id:id,...listo,revision,motivo}));cfg.toast('Corrección aplicada. Revisa las diferencias con NOI y autoriza la semana.','ok');
   // Enviar no guarda el ISR calculado: lo hace la aprobación. Si se rechaza, la fotografía vigente sigue valiendo.
   }else{await call('SOLICITAR',{cierre_id:id,tipo:'REGULARIZACION',motivo,revision,propuesta:unir(p.captura)});cfg.toast('Corrección enviada al administrador. Todavía no cambia ningún importe.','ok');}
  }
  if(!root.PLATINUM_CONCILIADOR_SEMANAL)await cfg.reload();await abrirCierre(id);
 }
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
  if(!puedeSol().escritura){cfg.toast('Acceso de consulta.','err');return;}
  cfg.modal(head(tipo==='REAPERTURA'?'Solicitar reapertura':'Solicitar regularización',`PLATINUM_FLOWS.abrirCierre('${id}')`)+`<div class="m-body"><p>El cierre, sus versiones y comprobantes se conservan. La solicitud no cambia importes ni abre una semana por sí sola.</p><label>Motivo y cambios que se deben revisar</label><textarea id="flow-reason" rows="4"></textarea></div><div class="m-foot"><button class="btn dark" onclick="PLATINUM_FLOWS.enviarSolicitud('${id}','${tipo}')">Enviar solicitud</button></div>`,'md');
 }
 async function enviarSolicitud(id,tipo){return operation(async()=>{await call('SOLICITAR',{cierre_id:id,tipo,motivo:el('flow-reason').value});cfg.toast('Solicitud registrada. Espera la aprobación administrativa.','ok');await abrirCierre(id);});}
 function renderSolicitudes(rs,deLista=false){return table(['Tipo','Motivo','Estado','Decisión','Acción'],rs.map(r=>`<tr><td>${esc(textoEstado(r.tipo))}</td><td>${esc(r.motivo)}</td><td>${esc(textoEstado(r.estado))}</td><td>${esc(r.nota_decision||'—')}</td><td>${puedeSol().admin&&r.estado==='PENDIENTE'?`<button class="btn" onclick="PLATINUM_FLOWS.revisarSolicitud('${r.id}'${deLista?',true':''})">Revisar propuesta</button>`:''}${puedeSol().escritura&&r.estado==='APROBADO'&&!r.aplicado_en&&r.tipo!=='REAPERTURA'&&!(r.propuesta?.snapshot&&(!r.propuesta.base||r.vigente===false))?`<button class="btn" onclick="PLATINUM_FLOWS.aplicarSolicitud('${r.id}')">Aplicar propuesta aprobada</button>`:''}</td></tr>`));}
 function solicitudPorId(id){const r=lista?.solicitudes?.find(x=>x.id===id)||state?.data?.solicitudes?.find(x=>x.id===id);if(!r)throw Error('Actualiza las solicitudes.');return r;}
 // La propuesta se lee con persona, concepto e importe; los identificadores internos no se muestran.
 function textoPropuesta(r){
  const p=r.propuesta||{},saldos=state?.id===r.cierre_origen?state.data?.saldos||[]:[],o=saldos.find(x=>x.id===p.obligacion_id);
  if(p.obligacion_id)return`Aplicar $${money(p.importe)} de ${p.cheque_id?'un cheque':'una transferencia'} a ${o?`#${o.numero} ${o.nombre} · ${o.tipo}`:'una obligación del cierre'}. No cambia sueldos ni el importe autorizado.${o?'':' Abre el cierre para ver a la persona antes de decidir.'}`;
  const datos=Object.entries(p).filter(([k,v])=>v!=null&&typeof v!=='object'&&!/(^|_)id$|sha|clave|huella/.test(k)).map(([k,v])=>k.replace(/_/g,' ')+': '+v);
  return datos.join(' · ')||'La solicitud no trae un cambio de importes; decide con el motivo escrito arriba.';
 }
 async function revisarSolicitud(id,deLista=false){try{
  const r=solicitudPorId(id);if(!puedeSol().admin)throw Error('Sólo el administrador revisa esta decisión.');
  const propuesta=r.propuesta?.snapshot;
  // Sólo los renglones que cambian y lo que pagó NOI, contra la fotografía completa y vigente (la del panel llega sin desglose).
  const d=propuesta?await call('DETALLE',{cierre_id:r.cierre_origen}):null,cambios=propuesta?cambiosFotografia(d,propuesta):null;
  // Si la semana ya cambió, compararla mostraría deshacer lo que otra persona aprobó: sólo queda rechazarla.
  const vencida=!!propuesta&&(d.solicitudes||[]).find(x=>x.id===id)?.vigente===false;
  const detail=vencida?'<p class="fhint"><b>La semana cambió después de esta propuesta, así que ya no se puede aprobar.</b> Recházala; si la corrección todavía hace falta, se prepara otra vez con los importes vigentes.</p>':cambios?(cambios.length?cfg.table(['No.','Trabajador','Antes','Propuesto','NOI'],cambios.map(x=>{const y=x.ahora||x.antes;return `<tr><td data-t="No.">${esc(y.numero)}</td><td>${esc(y.nombre)}<br><small>${esc(textoEstado(y.tipo||'NOMINA'))}</small></td><td data-t="Antes">${importeRenglon(x.antes)}</td><td data-t="Propuesto">${importeRenglon(x.ahora)}${detalleCambio(x)}</td><td data-t="NOI">${noiRenglon(x)}</td></tr>`;}),'','tabla-cambios'):'<p class="fhint">Ningún importe cambia respecto de la fotografía actual.</p>'):`<p class="fhint">${esc(r.tipo==='REAPERTURA'?'Se conserva la versión anterior; la nueva tendrá que prepararse y autorizarse.':textoPropuesta(r))}</p>`;
  cfg.modal(head('Decisión administrativa',deLista&&lista?`PLATINUM_FLOWS.bandeja(${lista.consolidado},true)`:`PLATINUM_FLOWS.abrirCierre('${r.cierre_origen}')`)+`<div class="m-body"><b>${esc(textoEstado(r.tipo))}</b><p>${esc(r.motivo)}</p>${detail}<label>Fundamento de la decisión</label><textarea id="flow-decision" rows="3"></textarea></div><div class="m-foot"><button class="btn danger" onclick="PLATINUM_FLOWS.decidir('${id}',false)">Rechazar</button>${vencida?'':`<button class="btn dark" onclick="PLATINUM_FLOWS.decidir('${id}',true)">${propuesta?'Aprobar y aplicar':'Aprobar propuesta'}</button>`}</div>`,'lg');
 }catch(e){cfg.toast(e.message,'err');}}
 async function decidir(id,aprobar){return operation(async()=>{
  const r=solicitudPorId(id),corrige=aprobar&&!!r.propuesta?.snapshot;if(!root.confirm(corrige?'¿Aprobar y aplicar esta corrección?':aprobar?'¿Aprobar esta propuesta concreta?':'¿Rechazar esta solicitud?'))return;
  if(!await frase('CONFIRMAR DECISION','Segunda confirmación. '))return;
  const nota=el('flow-decision').value;if(corrige)await respaldarISR(r.propuesta.snapshot,false,r.cierre_origen); // si ya no se podría aplicar, lo dice antes de aprobar
  await call('DECIDIR',{solicitud_id:id,aprobar,nota,confirmacion:'CONFIRMAR DECISION'});
  let aviso=aprobar?'Solicitud aprobada.':'Solicitud rechazada.',tono='ok';
  if(corrige)try{await aplicarFotografia(r);aviso='Corrección aprobada y aplicada. Revisa las diferencias con NOI y autoriza la semana.';}
  catch(e){aviso='La corrección quedó aprobada, pero todavía no se aplica: '+e.message+' Pulsa «Aplicar propuesta aprobada».';tono='err';}
  cfg.toast(aviso,tono);
  await cfg.go(r.obra_id);await abrirCierre(r.cierre_origen);
 });}
 // La fotografía aprobada es fija: se aplica con la marca vigente de las fuentes, aunque otra ficha del centro haya cambiado.
 async function aplicarFotografia(r){const s=r.propuesta.snapshot;await respaldarISR(s,true,r.cierre_origen);const {fuente}=await call('FUENTE',{obra_id:s.obra_id,semana:s.semana});return call('PREPARAR',{cierre_id:r.cierre_origen,obra_id:s.obra_id,semana:s.semana,periodo:s.periodo,snapshot:s,fuente,solicitud_id:r.id});}
 async function aplicarSolicitud(id){return operation(async()=>{
  const r=solicitudPorId(id),p=r.propuesta||{};
  if(!root.confirm('¿Aplicar exactamente la propuesta aprobada?'))return;
  if(p.snapshot)await aplicarFotografia(r);
  else if(p.obligacion_id)await call('APLICAR_PAGO',{...p,solicitud_id:id,clave_idempotencia:id,motivo:r.motivo});
  else throw Error('La propuesta no contiene un cambio aplicable.');
  cfg.toast(p.snapshot?'Corrección aplicada. Revisa las diferencias con NOI y autoriza la semana.':'Pago aplicado a la obligación.','ok');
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
 root.PLATINUM_FLOWS=Object.freeze({cargarContexto:(d,p,sol=null)=>{if(d.cierre.obra_id!==context().obra?.id)throw Error('Cambió el centro');permissions=p;permisosSol=sol;lista=null;d._recibos_errores=recibosConError.get(d.cierre.id)||[];const abierta=state?.id===d.cierre.id&&state.proposal?.datos?.cierre?.snapshot_sha256===d.cierre.snapshot_sha256&&el('flow-total')?state.proposal:undefined;state={id:d.cierre.id,obraId:d.cierre.obra_id,data:d,dirty:false,...(abierta?{proposal:abierta}:{})};},tablaSolicitudes:()=>renderSolicitudes(state?.data?.solicitudes||[]),tablaSaldos:()=>renderSaldos(state?.data?.saldos||[]),configure,crearCierre,abrirCierre,filtrar,preparar,elegirRenglon,elegirTodos,enviarPropuesta,importarNOI,transicion,leerRecibos,solicitar,enviarSolicitud,revisarSolicitud,decidir,aplicarSolicitud,adoptar,comprobantes,buscarComprobantes,aplicarComprobante,aplicaciones,retirar,transferencia,confirmarTransferencia,bandeja,abrirCentro,historicos,abrirHistorico,exportar,resolverNeto,obtenerVersiones,filtrarAbiertos,versionarModelo,pagosUnicos,avisarCambio,manual,call,revisarComprobantes,confirmarVinculos,
  _test:Object.freeze({canon,same,round})});
})(typeof window==='undefined'?globalThis:window);
