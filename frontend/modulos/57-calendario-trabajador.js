/* Ficha/calendario → RPC transaccional → contratos de descuentos existentes. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  CLASES={AUSENCIA:'Ausencia',ABONO:'Cuota de préstamo',RETENCION_EXTRA:'Días de retención extra',PERCEPCION:'Percepción extraordinaria'},
  textoEstado=v=>CLASES[v]||(globalThis.textoEstado?.(v)??String(v??''));
 let estado=null,secuencia=0,guardando=false;const core=window.PLATINUM_CALENDARIO_CORE;
 const el=id=>document.getElementById('cal-'+id),rpc=async(a,j)=>{const r=await sb.rpc('control_calendario_trabajador',{p_accion:a,p_datos:j});if(r.error)throw Object.assign(Error(textoError(r.error)),{corte:!!globalThis.sinRespuesta?.(r.error)});return r.data;};
 /* Sin respuesta no se sabe si el servidor guardó: se vuelve a leer y `busca` dice cómo quedó. Todo lo que pasa por aquí lleva clave o versión, así que repetirlo no crea otro. */
 async function trasCorte(s,e,fecha,busca,que='el movimiento'){
  if(!e.corte)throw e;let d;
  try{d=await rpc('LISTAR',{trabajador_id:s.id,desde:fecha,hasta:fecha});}catch(x){throw Error(`Se cortó la conexión y no sabemos si ${que} quedó guardado. Cuando regrese, vuelve a intentarlo: no se va a repetir.`);}
  const ya=busca(d);if(!ya)throw Error('No se guardó porque se cortó la conexión. Vuelve a intentarlo: no se va a repetir.');return ya;
 }
 // El botón queda ocupado hasta que hay respuesta y su ventana no se puede cerrar mientras tanto.
 const conBoton=(b,hacer)=>b?unaVez(b,hacer):hacer();
 const contexto=()=>estado&&OBRA?.id===estado.obra&&!!document.getElementById('cal-contenido')&&USER?.id===estado.usuario;
 /* Faltas agrupadas (2026-11-19): el descuento de la semana es uno solo (neto sin faltas menos neto con
    faltas; el ISR se calcula una vez). Se muestra por partes iguales por día; el registro por orden de
    captura se conserva como auditoría en el título. */
 const montoEvento=e=>{const d=e.clase==='AUSENCIA'&&e.descuento_id&&!e.retroactivo?(typeof DESC!=='undefined'&&Array.isArray(DESC)?DESC:[]).find(x=>x.id===e.descuento_id&&x.activo):null,m=d?.ajustes_semana?._calculo_incidencia,n=m&&m.modo==='AUTOMATICO'?Number(m.faltas):0;
  // Con una sola falta vale el descuento vigente: se vuelve a calcular al cambiar los días de la nómina y la captura conserva el anterior.
  if(!(n>1)||!Number.isInteger(n))return `$${money(n===1?d.monto:e.monto_valor)}`;const total=Math.round(Number(d.monto)*100),dia=Math.floor(total/n),resto=total-dia*n;
  return `<span title="Registro por orden de captura: $${money(e.monto_valor)}">$${money(dia/100)} por día${resto?' (+$'+money(resto/100)+' de redondeo en el total)':''} · total semanal $${money(total/100)} por ${n} faltas</span>`;};
 async function montar(id,mes){const w=WORKERS.find(w=>w.id===id),host=document.getElementById('cal-contenido');if(!w||!host)return;const seq=++secuencia;estado={id,obra:OBRA.id,usuario:USER.id,mes:mes||today().slice(0,7),w,pendientes:new Map(),cambios:[]};host.textContent='Consultando calendario…';try{const r=core.celdasMes(estado.mes),d=await rpc('LISTAR',{trabajador_id:id,desde:r.desde,hasta:r.hasta});if(seq!==secuencia||!contexto())return;estado.datos=d;if(window.PLATINUM_JORNADA_UI){await window.PLATINUM_JORNADA_UI.cargar(estado,r);if(seq!==secuencia||!contexto())return;}for(const p of estado.cambios)aplicarEvento(estado,p);estado.cambios=[];dibujar();}catch(e){if(seq===secuencia&&contexto())host.textContent='No se cargó el calendario: '+e.message;}}
 // Vacaciones, permisos e incapacidades ya registrados: se ven aquí para no capturarlos como falta.
 const ausenciasDe=(id,f)=>(typeof VAC!=='undefined'&&Array.isArray(VAC)?VAC:[]).filter(v=>v.trabajador_id===id&&v.activo&&!vacEsAjuste(v)&&String(v.fecha_inicio).slice(0,10)<=f&&String(v.fecha_fin).slice(0,10)>=f);
 function dibujar(){if(!contexto())return;const s=estado,r=core.celdasMes(s.mes),eventos=s.datos.eventos.filter(e=>e.estado==='APLICADO').concat([...s.pendientes.values()]);el('contenido').innerHTML=`<style>.cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.cal-dia{min-height:65px;border:1px solid var(--border);background:var(--card);color:var(--txt);border-radius:7px;padding:7px;text-align:left;cursor:pointer}.cal-dia small{display:block;font-size:10px;color:var(--mut)}.cal-dia:focus{outline:2px solid var(--blue)}.cal-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0}.cal-aviso{padding:10px;background:var(--amber-bg);border:1px solid var(--amber);border-radius:7px;margin:8px 0}.cal-rojo{background:var(--red-bg);border-color:var(--red)}.cal-scroll{max-height:230px;overflow:auto}</style><div class="cal-toolbar"><b style="flex:1">Calendario de nómina</b><button class="btn" data-cal="anterior" aria-label="Mes anterior">‹</button><input type="month" id="cal-mes" aria-label="Mes del calendario" value="${esc(s.mes)}"><button class="btn" data-cal="siguiente" aria-label="Mes siguiente">›</button>${puedeEditarTrabajador()?'<button class="btn" data-cal="prestamo">Nuevo préstamo</button>':''}</div><div class="cal-grid" role="group" aria-label="Calendario mensual">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(x=>`<b>${x}</b>`).join('')}${r.celdas.map(f=>{const es=eventos.filter(e=>e.fecha_aplicacion===f),cert=(s.datos.certificados||[]).filter(c=>c.desde<=f&&c.hasta>=f);return f?`<button class="cal-dia" data-cal="dia" data-fecha="${f}" aria-label="${f}: ${es.length} movimientos"><b>${Number(f.slice(-2))}</b>${es.slice(0,2).map(e=>`<small>${esc(textoEstado(e.clase))} ${e._pendiente_visual?'· Guardando…':e.retroactivo?'↪ ajuste':''}</small>`).join('')}${cert.length?'<small>Certificado IMSS</small>':''}${f?ausenciasDe(s.id,f).map(v=>`<small>${esc(textoEstado(v.tipo))}</small>`).join(''):''}${window.PLATINUM_JORNADA_UI?window.PLATINUM_JORNADA_UI.celda(s,f):''}${es.length>2?`<small>+${es.length-2}</small>`:''}</button>`:'<span></span>';}).join('')}</div><p class="fhint">Fecha del hecho y periodo de aplicación se conservan separados. Los certificados IMSS mantienen su expediente y pagadores; <button class="btn" data-cal="imss">Ver certificados y ST7</button></p>${window.PLATINUM_JORNADA_UI?window.PLATINUM_JORNADA_UI.lista(s):''}<div class="cal-scroll">${eventos.map(e=>`<div class="kv"><b>${esc(fechaClara(e.fecha_aplicacion))} · ${esc(textoEstado(e.clase))}</b><span>${montoEvento(e)} · aplicada en ${esc(rotulo(e.semana_aplicacion))}${e._pendiente_visual?' · Guardando…':e.retroactivo?' · ajuste anterior':''}${puedeEditarTrabajador()&&!e._pendiente_visual?` <button class="btn" data-cal="anular" data-id="${e.id}">Retirar captura</button>`:''}${e.clase==='AUSENCIA'&&puedeEditarTrabajador()&&!e._pendiente_visual&&window.PLATINUM_FORMATOS_RH?` <button class="btn" data-cal="acta" data-fecha="${e.fecha_aplicacion}">Levantar acta</button>`:''}</span></div>`).join('')||'<p class="fhint">Sin movimientos nuevos de calendario en este mes.</p>'}</div><details><summary>Incidencias anteriores del periodo · fuente conservada</summary>${(s.datos.anteriores||[]).map(d=>`<p>${esc(d.semana)} · ${esc(d.tipo)} · $${money(d.monto)} · ${esc(d.motivo)} ${d.imss?'(Calendario IMSS)':puedeEditarTrabajador()?`<button class="btn" data-cal="anterior-retirar" data-id="${d.id}">Retirar del periodo abierto</button>`:''}</p>`).join('')||'<p>Sin incidencias anteriores activas.</p>'}</details><details><summary>Préstamos · saldo y cuotas reservadas</summary>${(s.datos.prestamos||[]).map(p=>`<p>Alta ${esc(fechaClara(p.fecha))} · inicial $${money(p.monto_inicial)} · saldo $${money(p.saldo)} · reservado $${money(p.reservado)} · sin intereses</p>`).join('')||'<p>Sin préstamos capturados aquí.</p>'}</details>`;
 el('mes').onchange=()=>montar(s.id,el('mes').value);el('contenido').onclick=async e=>{const b=e.target.closest('[data-cal]');if(!b)return;try{const a=b.dataset.cal;if(a==='dia')await capturar(b.dataset.fecha);else if(a==='imss')openFichaIncidentes(s.id);else if(a==='prestamo')nuevoPrestamo();else if(a.startsWith('jornada-'))await window.PLATINUM_JORNADA_UI?.accion(s,a,b.dataset.id,()=>releerMovimiento(s),b);else if(a==='anular')await anular(b.dataset.id,b);else if(a==='acta')await window.PLATINUM_FORMATOS_RH.abrir(s.id,'RH-RES-02',{falta:b.dataset.fecha});else if(a==='anterior-retirar')await retirarAnterior(b.dataset.id,b);else{const d=new Date(s.mes+'-01T12:00Z');d.setUTCMonth(d.getUTCMonth()+(a==='anterior'?-1:1));await montar(s.id,d.toISOString().slice(0,7));}}catch(err){toast(err.message,'err');}};
 }
 /* Advertencias del movimiento contra el neto disponible del periodo: las mismas en la captura individual y en «Faltas de la semana». */
 function alertasDe(w,j,q,percepciones=[]){
  const anterior=DESC;let ds;try{DESC=q.descuentos;ds=retencionesDePeriodo(w,'S'+q.destino.semana);}finally{DESC=anterior;}
  const suma=t=>ds.ds.filter(d=>t.includes(d.tipo)).reduce((a,d)=>a+Number(d.recurrente?retencionAplicadaPeriodo(d,w,'S'+q.destino.semana,perDe(w)).monto:d.monto),0),extra=t=>j.clase==='RETENCION_EXTRA'&&q.descuentos.find(d=>d.id===j.credito_id)?.tipo===t?j.monto:0;
  const dias=Math.round((retFecha(q.destino.hasta)-retFecha(q.destino.desde))/86400000)+1;
  return core.alertasLegales({sd:Number(w.sd),sm:Number(FISC(calendarioConParametros(w,'S'+q.destino.semana)?.fecha_pago||q.destino.hasta).sm),dias,salarioDisponible:(periodoPago(w)==='QUINCENAL'?Number(w.sal_semanal):proySueldoPeriodo(w,'S'+q.destino.semana).sueldo)-suma(['FALTA','INCIDENCIA','OTRO'])-(j.clase==='AUSENCIA'?j.monto:0)+(j.clase==='PERCEPCION'?j.monto:0),infonavit:suma(['INFONAVIT'])+extra('INFONAVIT'),fonacot:suma(['FONACOT'])+extra('FONACOT'),prestamos:suma(['PRESTAMO'])+(j.clase==='ABONO'?j.monto:0),ausencia:j.clase==='AUSENCIA',sbc:j.clase==='PERCEPCION'&&percepciones.find(p=>p.id===j.percepcion_id).aplica_integracion_sbc,extra:0});
 }
 const avisoComplemento=x=>x>1?`<div class="cal-aviso">En un periodo con falta se paga el neto que resulta en NOI. Esta persona tiene $${money(x)} de complemento sobre ese neto y este periodo no lo recibe: ya está incluido en el importe.</div>`:'';
 async function capturar(fecha){if(!puedeEditarTrabajador()){toast('Tu usuario sólo puede consultar.','err');return;}const s=estado;modal2(`<div class="m-head"><h2>${esc(fullName(s.w))} · ${esc(fechaClara(fecha))}</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body"><label>Movimiento</label><select id="cal-clase"><option value="AUSENCIA">Falta o incapacidad</option><option value="RETENCION_EXTRA">Días de retención extra</option><option value="PERCEPCION">Percepción extraordinaria</option><option value="ABONO">Cuota de préstamo</option>${window.PLATINUM_JORNADA_UI?'<optgroup label="Percepciones con cálculo legal"><option value="JORNADA_HORAS_EXTRA">Horas extra</option><option value="JORNADA_DESCANSO_SEMANAL">Descanso semanal laborado</option><option value="JORNADA_DESCANSO_OBLIGATORIO">Descanso obligatorio laborado</option></optgroup>':''}</select><div id="cal-campos"></div><div id="cal-error" role="alert"></div><div id="cal-previa"></div></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cerrar</button><button class="btn dark" id="cal-revisar">Revisar aplicación</button><button class="btn dark" id="cal-guardar" disabled>Guardar</button></div>`,'lg');let propuesta=null,revision=0,captura={huella:'',clave:''};const enviadas=new Map(),token=crypto.randomUUID();el('clase').dataset.turno=token;const vigente=()=>contexto()&&estado===s&&el('clase')?.dataset.turno===token;
  function campos(){revision++;propuesta=null;el('guardar').disabled=true;el('guardar').textContent='Guardar';el('previa').textContent='';const a=el('clase').value;if(a.startsWith('JORNADA_')&&window.PLATINUM_JORNADA_UI){closeModal2();window.PLATINUM_JORNADA_UI.abrir({w:s.w,fecha,tipo:a.slice(8),alGuardar:()=>releerMovimiento(s)});return;}el('campos').innerHTML=a==='AUSENCIA'?`<label>Tipo NOI (selecciona la clave configurada en su nómina)</label><select id="cal-tipo">${s.datos.catalogo.map(c=>`<option value="${c.id}" ${c.id===2?'selected':''}>${c.id} · ${esc(c.nombre)} · ${c.clase}</option>`).join('')}</select><div id="cal-varios"><label for="cal-cuantos">¿Cuántos días faltó?</label><select id="cal-cuantos">${opcionesDias(fecha,s.w)}</select></div><div class="fhint">Las 19 claves son combinaciones de afectación NOI, no diagnósticos. Las incapacidades se editan desde su certificado y pagadores.</div><button class="btn" id="cal-certificado">Gestionar incapacidad en expediente IMSS</button><details><summary>Combinación NOI con importe validado externamente</summary><label><input id="cal-manual" type="checkbox" style="width:auto"> Importe validado: total de ausencias del periodo abierto, o sólo el ajuste neto si es histórico</label><input id="cal-manual-monto" type="number" min="0" step="0.01" placeholder="Total neto de ausencias del periodo"></details>`:a==='PERCEPCION'?`<label>Concepto</label><select id="cal-percepcion">${s.datos.percepciones.map(p=>`<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select><label>Importe</label><select id="cal-naturaleza"><option value="NETO_DIRECTO">Neto Autorizado · fiscal calculado externamente</option><option value="BRUTO_GRAVABLE">Bruto · antes de impuestos</option></select><label>Monto</label><input type="number" step="0.01" min="0" id="cal-monto"><p class="fhint">Neto no equivale a exento. Revisión de integración SBC según concepto.</p>`:a==='ABONO'?`<label>Préstamo</label><select id="cal-prestamo">${s.datos.prestamos.map(p=>`<option value="${p.id}">${esc(fechaClara(p.fecha))} · saldo $${money(p.saldo)} · reservado $${money(p.reservado)}</option>`).join('')}</select><label>Cuota autorizada</label><input id="cal-monto" type="number" min="0" step="0.01"><p class="fhint">Se reserva; no acredita cobro hasta el pago de nómina aplicado.</p>`:`<label>Crédito activo</label><select id="cal-credito">${(s.datos.creditos||DESC.filter(d=>d.trabajador_id===s.id&&d.activo&&d.recurrente&&['INFONAVIT','FONACOT'].includes(d.tipo))).map(d=>`<option value="${d.id}">${esc(d.tipo)} · ${esc(d.numero_credito||'número pendiente')}</option>`).join('')}</select><label>Días adicionales desde el ${esc(fechaClara(fecha))}</label><input id="cal-dias" type="number" min="1" max="31" value="1"><p class="fhint">También se pueden sumar días desde la ficha, en «Días/importe» de la retención. Usa sólo uno de los dos: los mismos días no se aceptan dos veces.</p>`;if(el('tipo'))el('tipo').onchange=()=>{el('varios').hidden=el('tipo').value!=='2';};if(el('certificado'))el('certificado').onclick=()=>{closeModal2();openFichaIncidentes(s.id);};}
  el('clase').onchange=campos;campos();el('campos').addEventListener('input',()=>{revision++;propuesta=null;el('guardar').disabled=true;el('previa').textContent='';});
  const listo=async texto=>{closeModal2();toast(texto,'ok');await releerMovimiento(s);},importe=e=>`${textoEstado(e.clase).toLowerCase()} por $${money(e.monto_valor)}`;
  el('revisar').onclick=async()=>{const rev=++revision;try{if(!vigente())throw Error('Cambió la ficha; vuelve a abrir la captura');
   // Varios días de una vez: los mismos importes y la misma confirmación de «Faltas de la semana», sólo con esta persona.
   const cuantos=el('clase').value==='AUSENCIA'&&el('tipo')?.value==='2'?el('cuantos')?.value:'';
   if(cuantos&&cuantos!=='1'&&el('manual')?.checked)throw Error('El importe validado se captura un día a la vez. Elige «Sólo este día», o quita la casilla para que se calculen juntos los días elegidos.');
   if(cuantos&&cuantos!=='1'){const [desde,hasta]=rangoLote({desde:fecha,lunes:true,persona:s.id});closeModal2();await faltasSemana({desde,ids:[s.id],revisar:true,...(cuantos==='TODAS'?{cuentas:new Map([[s.id,Infinity]])}:{marcas:diasDe(fecha,rangoPropioDe(s.w,desde,hasta)[1]).slice(0,Number(cuantos)).map(f=>[s.id,f])})});return;}
   const j={trabajador_id:s.id,fecha,clase:el('clase').value};if(j.clase==='AUSENCIA'){j.id_incidencia=Number(el('tipo').value);if(el('manual').checked){j.manual_validado=true;j.monto_manual=Number(el('manual-monto').value);}}if(j.clase==='PERCEPCION'){j.percepcion_id=el('percepcion').value;j.naturaleza_importe=el('naturaleza').value;j.monto=Number(el('monto').value);core.useInyectorPercepciones(j);}if(j.clase==='ABONO'){j.prestamo_id=el('prestamo').value;j.monto=Number(el('monto').value);}if(j.clase==='RETENCION_EXTRA'){j.credito_id=el('credito').value;j.dias_extra=Number(el('dias').value);}
   // La clave es de la captura, no del clic: mientras no cambien los datos, revisar y guardar otra vez nunca crea un segundo movimiento.
   const huella=JSON.stringify(j);if(huella!==captura.huella)captura={huella,clave:crypto.randomUUID()};j.clave_idempotencia=captura.clave;
   const r=core.celdasMes(s.mes),vivo=await rpc('LISTAR',{trabajador_id:s.id,desde:r.desde,hasta:r.hasta});if(!vigente()||rev!==revision)return;
   const aplicados=(vivo.eventos||[]).filter(e=>e.estado==='APLICADO'),propio=aplicados.find(e=>e.clave_idempotencia===j.clave_idempotencia),previo=aplicados.find(e=>enviadas.has(e.clave_idempotencia));
   if(propio){await listo(`Ya había quedado guardado: ${importe(propio)}. No se capturó otra vez.`);return;}
   if(j.clase==='ABONO')/* R-7: saldo vigente del servidor y su misma regla, antes de la vista previa. */core.validarAbono((vivo.prestamos||[]).find(p=>p.id===j.prestamo_id),j.monto);
   if(j.clase==='RETENCION_EXTRA'){const credito=DESC.find(d=>d.id===j.credito_id)||(s.datos.creditos||[]).find(d=>d.id===j.credito_id),cruce=j.dias_extra>0&&retDiasEncimados([...retDiasAjustes(credito),...await retDiasCalendario(j.credito_id)],fecha,j.dias_extra);if(!vigente()||rev!==revision)return;if(cruce)throw Error(cruce);}const q=await rpc('PREVISUALIZAR',j);if(!vigente()||rev!==revision)return;const w={...s.w,...q.trabajador};if(j.clase==='AUSENCIA')Object.assign(j,core.useIncidencias(w,j,q,s.datos.catalogo,descuentoFaltasNOI));if(j.clase==='RETENCION_EXTRA')j.monto=core.useCalculoRetencion(w,j,q.descuentos,retencionDiasExtra);j.concepto=j.clase==='PERCEPCION'?s.datos.percepciones.find(p=>p.id===j.percepcion_id).nombre:j.clase;j.alertas=alertasDe(w,j,q,s.datos.percepciones);
   const igual=j.clase!=='AUSENCIA'&&aplicados.find(e=>e!==previo&&e.fecha_aplicacion===fecha&&e.clase===j.clase&&Number(e.monto_valor)===Number(j.monto)&&['percepcion_id','prestamo_id','credito_id'].every(k=>(e[k]||'')===(j[k]||'')));
   if(previo)j.alertas=[...j.alertas,{nivel:'rojo',codigo:'INTENTO_ANTERIOR',texto:`El intento anterior sí quedó guardado: ${importe(previo)}. Si esto lo corrige, cierra y retira primero el anterior en el calendario; si guardas aquí, quedan los dos.`}];
   if(igual)j.alertas=[...j.alertas,{nivel:'rojo',codigo:'REPETIDA',texto:`Ese día ya hay una captura igual: ${importe(igual)}. Si es la misma, no la guardes otra vez.`}];
   // La firma final también vincula importe, contrato de motor y advertencias.
   const final=await rpc('PREVISUALIZAR',j);if(!vigente()||rev!==revision)return;propuesta={j,q:final};el('error').textContent='';el('previa').innerHTML=`<p><b>$${money(j.monto)}</b> · de la ${esc(rotulo(final.origen.semana))} → se aplica en <b>${esc(rotulo(final.destino.semana))}</b></p>${final.retroactivo?'<div class="cal-aviso">La nómina de esta fecha ya está cerrada. ¿Desea aplicar este descuento/percepción como un Ajuste por periodos anteriores en la nómina actual abierta?</div>':''}${avisoComplemento(j.complemento)}${j.alertas.map(a=>`<div class="cal-aviso ${a.nivel==='rojo'?'cal-rojo':''}">${esc(a.texto)}</div>`).join('')}${j.alertas.length?'<label><input type="checkbox" id="cal-forzar" style="width:auto"> Revisé las advertencias y confirmo guardar bajo mi responsabilidad.</label>':''}`;el('guardar').textContent=`Guardar $${money(j.monto)} en ${rotulo(final.destino.semana)}`;el('guardar').disabled=false;
  }catch(e){if(!vigente()||rev!==revision)return;propuesta=null;el('guardar').disabled=true;el('error').textContent=e.message;}};
  el('guardar').onclick=async()=>{await unaVez(el('guardar'),guardar);if(vigente()&&el('guardar'))el('guardar').disabled=!propuesta;};
  const guardar=async()=>{if(guardando||!propuesta)return;guardando=true;try{if(!contexto()||estado!==s)throw Error('Cambió la ficha');const{j,q}=propuesta;if(j.alertas.length&&!el('forzar').checked)throw Error('Confirma las advertencias');if(q.retroactivo&&!confirm(`¿Aplicar $${money(j.monto)} en ${rotulo(q.destino.semana)} como ajuste anterior, conservando la nómina histórica?`))return;s.pendientes.set(j.clave_idempotencia,{id:j.clave_idempotencia,fecha_aplicacion:j.fecha,clase:j.clase,monto_valor:j.monto,semana_aplicacion:q.destino.semana,retroactivo:q.retroactivo,_pendiente_visual:true});dibujar();try{enviadas.set(j.clave_idempotencia,true);const r=await rpc('GUARDAR',{...j,firma:q.firma,confirmar_importe:true,confirmar_retroactivo:q.retroactivo,forzar:!!j.alertas.length}).catch(e=>{if(!e.corte)enviadas.delete(j.clave_idempotencia);return trasCorte(s,e,j.fecha,d=>(d.eventos||[]).find(x=>x.clave_idempotencia===j.clave_idempotencia&&x.estado==='APLICADO'));});if(!r?.id)throw Error('La base no confirmó la incidencia');if(!vigente())return;await listo('Movimiento registrado y conectado con prenómina.');}finally{s.pendientes.delete(j.clave_idempotencia);if(estado===s&&contexto())dibujar();}}catch(e){const m=/reutilizada con otros datos/.test(e.message)?'Este movimiento ya había quedado guardado. Pulsa «Revisar aplicación» para comprobarlo.':e.message;if(vigente()&&el('error'))el('error').textContent=m;else toast(m,'err');}finally{guardando=false;}};
 }
 // Un préstamo capturado como descuento fijo no lleva saldo: se avisa para no cobrar el mismo préstamo dos veces.
 function prestamoFijo(id){const d=DESC.filter(d=>d.trabajador_id===id&&d.activo&&d.recurrente&&d.tipo==='PRESTAMO');return d.length?`<div class="cal-aviso" data-prestamo-fijo><b>Ya tiene un préstamo como descuento fijo</b> de $${d.map(x=>money(x.monto)).join(' y $')} por ${esc(String(d[0].periodicidad||'periodo').toLowerCase()==='quincenal'?'quincena':'semana')}, sin saldo. Si es el mismo préstamo, desactiva ese descuento fijo en la ficha antes de capturar aquí la primera cuota.</div>`:'';}
 function nuevoPrestamo(){const s=estado,clave=crypto.randomUUID();modal2(`<div class="m-head"><h2>Préstamo sin intereses</h2></div><div class="m-body"><label>Fecha</label><input type="date" id="cal-prestamo-fecha" value="${today()}"><label>Saldo inicial</label><input id="cal-prestamo-monto" type="number" min="0" step="0.01"><label>Referencia de autorización del trabajador</label><input id="cal-autorizacion" maxlength="300"><p class="fhint">No se cobra ni modifica el salario al crear el préstamo. Cada cuota se captura aquí mismo, en el día que corresponda, y el saldo se detiene en cero.</p>${prestamoFijo(s.id)}${prestamosActuales(s)}<div id="cal-prestamo-error" role="alert"></div></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="cal-prestamo-guardar">Confirmar préstamo</button></div>`);el('prestamo-guardar').dataset.turno=clave;const vigente=()=>contexto()&&estado===s&&el('prestamo-guardar')?.dataset.turno===clave;
  const mes=core.celdasMes(s.mes),leer=async()=>s.datos.prestamos=(await rpc('LISTAR',{trabajador_id:s.id,desde:mes.desde,hasta:mes.hasta})).prestamos||[],mio=ps=>ps.find(p=>p.clave_idempotencia===clave),cual=p=>`$${money(p.monto_inicial)} del ${fmtD(p.fecha)}`;
  const yaQuedo=p=>{el('prestamo-error').innerHTML=`Ya quedó guardado un préstamo de ${esc(cual(p))}. No se guardó otro. Si el importe o la fecha no son correctos, ábrelo para corregirlo: <button type="button" class="btn" onclick="PLATINUM_PRESTAMOS.corregir(${argJs(p.id)})">Corregir o cancelar</button>`;};
  const guardar=async()=>{if(guardando)return;guardando=true;try{if(!contexto()||estado!==s)throw Error('Cambió la ficha');el('prestamo-error').textContent='';
   const datos={fecha:el('prestamo-fecha').value,monto:Number(el('prestamo-monto').value),autorizacion:el('autorizacion').value},ref=v=>String(v||'').trim().toUpperCase().replace(/\s+/g,' '),mismo=p=>p.fecha===datos.fecha&&Number(p.monto_inicial)===datos.monto;
   // Sus préstamos se leen otra vez justo antes de guardar: el intento anterior pudo quedar, u otra persona pudo capturar el mismo.
   let ps;try{ps=await leer();}catch(e){throw Error('No se guardó: no se pudieron consultar los préstamos que ya tiene. Intenta de nuevo.');}
   if(!vigente())return;const previo=mio(ps);
   if(previo&&!(mismo(previo)&&ref(previo.autorizacion_referencia)===ref(datos.autorizacion))){yaQuedo(previo);return;}
   // Una frase sin folio («AUTORIZADO POR ESCRITO») se usa en muchos préstamos: sólo la que trae número señala el mismo documento.
   const parecido=previo?null:ps.find(mismo)||ps.find(p=>/\d/.test(datos.autorizacion)&&ref(p.autorizacion_referencia)===ref(datos.autorizacion));
   if(parecido&&!confirm(`Ya tiene un préstamo parecido: ${cual(parecido)}, saldo $${money(parecido.saldo)}, autorización «${parecido.autorizacion_referencia||'sin referencia'}».\n\nSi es el mismo, cancela: no hace falta capturarlo otra vez. ¿Es otro préstamo distinto?`))return;
   if(Number(el('prestamo-monto').value)>Number(s.w.sd)*30&&!confirm('El préstamo supera un mes de salario. Revise la deuda y el límite del artículo 110-I LFT. ¿Confirma que cuenta con respaldo válido para registrarlo?'))return;if(!confirm('¿Crear el préstamo con la autorización del trabajador indicada?'))return;if(!previo)await rpc('PRESTAMO',{trabajador_id:s.id,clave_idempotencia:clave,...datos,confirmar:true,confirmar_repetido:!!parecido}).catch(e=>trasCorte(s,e,datos.fecha||mes.desde,d=>mio(d.prestamos||[]),'el préstamo'));
   if(!vigente())return;closeModal2();toast(`Préstamo registrado: $${money(datos.monto)}.`,'ok');await montar(s.id,s.mes);}
   catch(e){if(!vigente()){toast(e.message,'err');return;}const p=/reutilizada con otros datos/.test(e.message)?mio(await leer().catch(()=>[])):null;if(p)yaQuedo(p);else el('prestamo-error').textContent=e.message;}finally{guardando=false;}};
  el('prestamo-guardar').onclick=()=>unaVez(el('prestamo-guardar'),guardar);}
 // Un préstamo mal capturado se corrige o se cancela aquí mismo; el servidor guarda el valor anterior, el motivo y quién lo cambió.
 function prestamosActuales(s){const ps=s.datos?.prestamos||[];return ps.length?`<div style="margin-top:14px" data-prestamos-actuales><b>Préstamos que ya tiene</b>${ps.map(p=>`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px"><span style="flex:1;min-width:180px">${esc(fmtD(p.fecha))} · $${money(p.monto_inicial)} · saldo $${money(p.saldo)}</span><button type="button" class="btn" onclick="PLATINUM_PRESTAMOS.corregir('${p.id}')">Corregir o cancelar</button></div>`).join('')}</div>`:'';}
 function corregirPrestamo(id){
  const s=estado,p=s?.datos?.prestamos?.find(p=>p.id===id);if(!p||!contexto()||!puedeEditarTrabajador())return;closeModal2();
  const usado=Math.round((Number(p.monto_inicial)-Number(p.saldo)+Number(p.reservado))*100)/100;
  modal2(`<div class="m-head"><h2>Corregir préstamo · ${esc(fullName(s.w))}</h2><button class="x" onclick="closeModal2()" aria-label="Cerrar">×</button></div><div class="m-body"><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><label>Fecha<input type="date" id="cal-pc-fecha" style="margin-top:7px" value="${esc(p.fecha)}"></label><label>Importe del préstamo<input id="cal-pc-monto" style="margin-top:7px" type="number" min="0" step="0.01" value="${esc(p.monto_inicial)}"></label></div>
   <label style="display:block;margin-top:10px">Referencia de autorización del trabajador<input id="cal-pc-autorizacion" style="margin-top:7px" maxlength="300" value="${esc(p.autorizacion_referencia||'')}"></label><label style="display:block;margin-top:10px">Motivo de la corrección o cancelación<input id="cal-pc-motivo" style="margin-top:7px" maxlength="300" placeholder="Ej. Se tecleó mal el importe"></label>
   <p class="fhint">${usado>0?`Ya tiene cuotas por $${money(usado)}: el importe no puede quedar por debajo y no se puede cancelar.`:'Todavía no tiene cuotas. Al cancelarlo deja de aparecer; se conserva quién lo canceló y por qué.'}</p><div id="cal-pc-error" role="alert" style="color:var(--red)"></div></div>
   <div class="m-foot">${usado>0?'':'<button class="btn danger" id="cal-pc-cancelar" style="margin-right:auto">Cancelar el préstamo</button>'}<button class="btn" onclick="closeModal2()">Cerrar</button><button class="btn dark" id="cal-pc-guardar">Guardar corrección</button></div>`);
  const error=t=>{const n=el('pc-error');if(n)n.textContent=t;else toast(t,'err');};
  const enviar=async accion=>{
   if(guardando)return;const motivo=el('pc-motivo').value.trim();if(motivo.length<5){error('Escribe el motivo.');el('pc-motivo').focus();return;}
   if(accion==='CANCELAR'&&!confirm('¿Cancelar el préstamo de $'+money(p.monto_inicial)+' del '+fmtD(p.fecha)+'?'))return;
   guardando=true;
   try{
    if(!contexto()||estado!==s)throw Error('Cambió la ficha; vuelve a abrir el préstamo.');markWrite();
    const r=await sb.rpc('control_prestamo_corregir',{p_accion:accion,p_datos:{id,version:p.version,motivo,fecha:el('pc-fecha').value,monto:Number(el('pc-monto').value),autorizacion:el('pc-autorizacion').value}});if(r.error)await trasCorte(s,Object.assign(Error(r.error.message),{corte:!!globalThis.sinRespuesta?.(r.error)}),el('pc-fecha').value||p.fecha,d=>{const x=(d.prestamos||[]).find(x=>x.id===id);return accion==='CANCELAR'?!x:x&&Number(x.version)>Number(p.version)&&x.fecha===el('pc-fecha').value&&Number(x.monto_inicial)===Number(el('pc-monto').value);},'el cambio');
    closeModal2();toast(accion==='CANCELAR'?'Préstamo cancelado.':'Préstamo corregido.','ok');if(contexto()&&estado===s)await montar(s.id,s.mes);
   }catch(e){error(e.message);}finally{guardando=false;}
  };
  el('pc-motivo').oninput=()=>error('');el('pc-guardar').onclick=()=>unaVez(el('pc-guardar'),()=>enviar('CORREGIR'));if(el('pc-cancelar'))el('pc-cancelar').onclick=()=>unaVez(el('pc-cancelar'),()=>enviar('CANCELAR'));
 }
 window.PLATINUM_PRESTAMOS=Object.freeze({corregir:corregirPrestamo});
 async function retirarAnterior(id,boton){const s=estado,d=s?.datos?.anteriores?.find(d=>d.id===id);if(!d||!contexto()||!puedeEditarTrabajador())return;if(!confirm(`¿Retirar la incidencia anterior de ${d.semana} por $${money(d.monto)}? Se conserva su historial; después captura las fechas correctas en el calendario.`))return;
  await conBoton(boton,async()=>{const r=core.celdasMes(s.mes);try{await rpc('LEGADO_RETIRAR',{trabajador_id:s.id,id,firma:d.firma,confirmar_importe:true});}catch(e){if(!e.corte)throw e;const vivo=await rpc('LISTAR',{trabajador_id:s.id,desde:r.desde,hasta:r.hasta});if((vivo.anteriores||[]).some(x=>x.id===id))throw Error('No se retiró porque se cortó la conexión. Vuelve a intentarlo.');}if(!contexto()||estado!==s)return;await releerMovimiento(s);});}
 async function anular(id,boton){
  const s=estado,e=s.datos.eventos.find(e=>e.id===id);if(!e||!puedeEditarTrabajador())return;const retirado=d=>(d.eventos||[]).find(x=>x.id===id&&x.estado==='ANULADO');
  if(e.clase!=='AUSENCIA'||e.retroactivo){if(!confirm('¿Retirar esta captura del periodo abierto conservando su auditoría?'))return;await conBoton(boton,async()=>{await rpc('ANULAR',{trabajador_id:s.id,id,version:e.version}).catch(x=>trasCorte(s,x,e.fecha_aplicacion,retirado,'el retiro'));if(!contexto()||estado!==s)return;await releerMovimiento(s);});return;}
  const token=crypto.randomUUID(),j={trabajador_id:s.id,id,retirar_id:id,fecha:e.fecha_aplicacion,clase:'AUSENCIA',id_incidencia:e.id_incidencia,version:e.version};
  modal2(`<div class="m-head"><h2>Retirar ausencia · ${esc(fechaClara(e.fecha_aplicacion))}</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body"><p>Se recalculan los días restantes. La captura retirada permanece en auditoría.</p><label><input type="checkbox" id="cal-retiro-manual" style="width:auto"> Usar total restante validado por nóminas</label><input id="cal-retiro-monto" type="number" min="0" step="0.01" placeholder="Sólo para combinación manual NOI"><div id="cal-retiro-error" role="alert"></div><div id="cal-retiro-previa"></div></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cerrar</button><button class="btn" id="cal-retiro-revisar">Recalcular</button><button class="btn dark" id="cal-retiro-guardar" disabled>Confirmar retiro</button></div>`);
  el('retiro-guardar').dataset.turno=token;const vigente=()=>contexto()&&estado===s&&el('retiro-guardar')?.dataset.turno===token;let propuesta=null,revision=0;
  const invalidar=()=>{revision++;propuesta=null;el('retiro-guardar').disabled=true;};el('retiro-manual').onchange=invalidar;el('retiro-monto').oninput=invalidar;
  el('retiro-revisar').onclick=async()=>{const rev=++revision;try{const datos={...j};if(el('retiro-manual').checked){datos.manual_validado=true;datos.monto_manual=Number(el('retiro-monto').value);}const q=await rpc('PREVISUALIZAR',datos);if(!vigente()||rev!==revision)return;Object.assign(datos,core.useIncidencias({...s.w,...q.trabajador},datos,q,s.datos.catalogo,descuentoFaltasNOI));delete datos.resultado;const final=await rpc('PREVISUALIZAR',datos);if(!vigente()||rev!==revision)return;propuesta={...datos,firma:final.firma,confirmar_importe:true};el('retiro-error').textContent='';el('retiro-previa').textContent='Nuevo total de ausencias: $'+money(datos.monto_grupo);el('retiro-guardar').disabled=false;}catch(err){if(vigente()&&rev===revision){invalidar();el('retiro-error').textContent=err.message;}}};
  el('retiro-guardar').onclick=async()=>{await unaVez(el('retiro-guardar'),guardar);if(vigente())el('retiro-guardar').disabled=!propuesta;};
  const guardar=async()=>{if(guardando||!propuesta||!vigente())return;guardando=true;try{if(!confirm('¿Confirmar el retiro y nuevo total de ausencias?'))return;await rpc('ANULAR',propuesta).catch(x=>trasCorte(s,x,e.fecha_aplicacion,retirado,'el retiro'));if(!vigente())return;closeModal2();await releerMovimiento(s);}catch(err){if(vigente())el('retiro-error').textContent=err.message;}finally{guardando=false;}};
 }
 const rotulo=n=>typeof rotuloPeriodo==='function'?rotuloPeriodo(n,estado?.w):'S'+n;
 /* Lo elegido en la lista y todavía no enviado a los importes: se conserva como las marcas de la rejilla, por centro, usuario y nómina. */
 const ELEGIDAS=new Map(),claveElegidas=(desde,hasta)=>[OBRA.id,USER.id,desde,hasta].join('|');
 function elegir(){
  if(!OBRA)return;
  const edita=puedeEditarTrabajador(),[desde,hasta]=rangoLote({}),claveE=claveElegidas(desde,hasta),cuentas=ELEGIDAS.get(claveE)||new Map(),enLista=nominasDe(asActivosSemana(desde,hasta,rangoPropioDe),desde,hasta),dias=id=>diasDe(...enLista.get(id)).length,nuevas=()=>[...cuentas].reduce((t,[id,n])=>t+n-ya(id),0);
  // Las faltas ya aplicadas en esta nómina se leen de su descuento: el campo parte de ahí y no permite bajarlas.
  const registradas=new Map();for(const d of DESC||[]){const a=d.ajustes_semana||{},r=enLista.get(d.trabajador_id);if(r&&d.activo&&!d.recurrente&&a._grupo_calendario&&mismoPeriodo(a._periodo_nomina||{},{desde:r[0],hasta:r[1]}))registradas.set(d.trabajador_id,Math.min(dias(d.trabajador_id),Number(a._calculo_incidencia?.faltas)||0));}
  const ya=id=>registradas.get(id)||0;ELEGIDAS.set(claveE,cuentas);for(const [id,n] of [...cuentas])if(!edita||!enLista.has(id)||n<=ya(id)||n>dias(id))cuentas.delete(id);
  modal(`<div class="m-head"><h2>Incidencias de la semana</h2><button class="x" onclick="closeModal()">×</button></div><div class="m-body"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 12px;margin-bottom:14px;border:1px solid var(--border);border-radius:8px;background:var(--head-bg)"><span style="flex:1;min-width:220px"><b>¿Son varias personas?</b><br><span class="fhint">Marca las faltas, o escribe las horas extra, de toda la semana por cuadrilla y guárdalas juntas.</span></span><button class="btn dark" id="cal-varias">Faltas de la semana</button>${hayHoras()?'<button class="btn" id="cal-horas">Horas extra de la semana</button>':''}</div><label for="cal-buscar-persona">Por persona: buscar nombre o número</label><input id="cal-buscar-persona"><label style="display:flex;gap:7px;align-items:center;margin:8px 0;text-transform:none;letter-spacing:0"><input type="checkbox" id="cal-bajas" style="width:auto"> Incluir bajas</label><style>.cal-pers{display:flex;gap:8px;align-items:center;margin:4px 0}.cal-pers .btn{flex:1;min-width:0;text-align:left;white-space:normal}.cal-pers select{width:auto;min-width:96px;font-weight:700}</style>${edita?`<p class="fhint" style="display:flex;justify-content:space-between;gap:8px;margin:6px 0"><span>El nombre abre su calendario</span><b>Faltas del ${esc(fmtD(desde))} al ${esc(fmtD(hasta))}</b></p>`:''}<div id="cal-personas" data-sin-guardar style="max-height:48vh;overflow:auto"></div><p class="fhint">En el calendario de la ficha: ausencias por día, créditos extra, percepciones y préstamos. Lo ya registrado esta semana está en <button type="button" class="btn" onclick="openMovimientos()">Movimientos de la semana</button></p></div>${edita?'<div class="m-foot"><button class="btn dark" id="cal-aplicar" disabled>Elige las faltas de al menos una persona</button></div>':''}`,'lg');
  const pintar=()=>{const llano=v=>typeof padronTextoBusqueda==='function'?padronTextoBusqueda(v):String(v).toUpperCase(),q=llano(el('buscar-persona').value),bajas=el('bajas').checked;el('personas').innerHTML=WORKERS.filter(w=>(bajas||w.estatus!=='BAJA')&&llano(fullName(w)+' '+w.no_trab).includes(q)).sort((a,b)=>Number(a.no_trab)-Number(b.no_trab)).map(w=>`<div class="cal-pers"><button class="btn" data-id="${w.id}"><span>#${w.no_trab} · ${esc(fullName(w))}${w.estatus==='BAJA'?' · <b style="color:var(--red)">BAJA</b>':''}${edita?bajoNombre(enLista.get(w.id),desde,hasta):''}</span></button>${edita&&enLista.has(w.id)?`<select data-faltas="${w.id}" aria-label="Faltas de ${esc(fullName(w))}">${Array.from({length:dias(w.id)+1-ya(w.id)},(_,i)=>i+ya(w.id)).map(n=>`<option value="${n}" ${(cuentas.get(w.id)??ya(w.id))===n?'selected':''}>${n&&n===ya(w.id)?`${n} · ya registrada${n>1?'s':''}`:n?n===dias(w.id)?`${n} · todas`:n:'—'}</option>`).join('')}</select>`:''}</div>`).join('')||'<p class="fhint">No hay nadie con ese nombre o número.</p>';};
  el('buscar-persona').oninput=pintar;el('bajas').onchange=pintar;const enviar=()=>({desde,cuentas:new Map([...cuentas].map(([id,n])=>[id,n===dias(id)?Infinity:n])),ids:[...cuentas.keys()]});el('varias').onclick=()=>faltasSemana(cuentas.size?enviar():{});if(el('horas'))el('horas').onclick=()=>faltasSemana({modo:'HORAS'});
  el('personas').onclick=e=>{const id=e.target.closest('[data-id]')?.dataset.id;if(id)openDetail(id,undefined,{seccion:'incidencias'});};pintar();
  if(!edita)return;
  // El campo sólo reúne lo elegido: los días, los importes y la confirmación son los de «Faltas de la semana».
  const pie=()=>{const t=nuevas();el('aplicar').disabled=!t;el('aplicar').textContent=t?`Ver importes: ${t} falta(s) de ${cuentas.size} persona(s)`:'Elige las faltas de al menos una persona';};pie();
  el('personas').onchange=e=>{const c=e.target.closest('[data-faltas]');if(!c)return;const n=Number(c.value);if(n>ya(c.dataset.faltas))cuentas.set(c.dataset.faltas,n);else cuentas.delete(c.dataset.faltas);pie();};
  el('aplicar').onclick=()=>faltasSemana({...enviar(),revisar:true});
 }
 /* ---------- Faltas de la semana (2026-12-23) ----------
    Una rejilla por cuadrilla con las faltas de todo el centro. Llega marcada con lo que salió de «Revisar firmas» y con los
    permisos sin goce ya registrados; nada se descuenta hasta revisar el importe de cada persona y confirmar una sola vez.
    Cada día se guarda por la misma función del calendario (vista previa, firma y validaciones por movimiento).
    Sólo la falta injustificada se calcula sola; un permiso sin goce exige el importe neto validado por nóminas. */
 const LOTES=new Map();let lote=null;
 const DIA=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'],gl=id=>document.getElementById('flt-'+id),cent=x=>Math.round((Number(x)||0)*100)/100;
 const sumarDias=(f,n)=>{const d=new Date(f+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);},diaDe=f=>new Date(f+'T12:00:00Z').getUTCDay();
 const loteVivo=l=>lote===l&&OBRA?.id===l.obra&&USER?.id===l.usuario&&!!gl('cuerpo');
 function faltasSemana(op={}){if(!OBRA)return;return conCentroCompleto(()=>abrirLote(op));}
 /* La semana de calendario, o los días exactos de la nómina si el centro la partió en Parámetros de nómina. Con `persona`, la nómina en que
    cae esa fecha para ella: con la semana partida, el 2 de enero es de una nómina para el centro y de la anterior para quien la lleva completa. */
 function rangoLote(op){
  const pedido=op.desde||weekBounds()[0],w=op.persona&&(WORKERS||[]).find(x=>x.id===op.persona),n=w&&periodoPago(w)!=='QUINCENAL'&&semanaNominaDe(w,pedido);if(n&&periodoPropioDe(w,'S'+n))return semRange(n);
  const esp=window.PLATINUM_PERIODOS?.resolver?.(OBRA.id,{fecha:pedido,periodicidad:'SEMANAL'}),partida=!!esp?.parametros;
  const desde=partida?esp.desde:op.lunes?sumarDias(pedido,-((diaDe(pedido)+6)%7)):pedido;return [desde,partida?esp.hasta:sumarDias(desde,6)];
 }
 const diasDe=(desde,hasta)=>Array.from({length:Math.max(0,Math.round((Date.parse(hasta)-Date.parse(desde))/86400000)+1)},(_,i)=>sumarDias(desde,i));
 /* Días propios (2026-12-30): en la misma nómina unos pueden llevar la semana partida y otros completa. La ventana se abre por la nómina del
    centro, pero a cada quien se le ofrecen, cuentan y revisan sólo los días de la suya. */
 const nominasDe=(gente,desde,hasta)=>new Map(gente.map(w=>[w.id,rangoPropioDe(w,desde,hasta)]));
 const suNomina=(r,desde,hasta)=>r&&(r[0]!==desde||r[1]!==hasta)?`<span class="fhint" title="Esta persona lleva otros días en Parámetros de nómina">Su nómina: ${esc(fmtD(r[0]).slice(0,5))} al ${esc(fmtD(r[1]).slice(0,5))}</span>`:'';
 const bajoNombre=(...x)=>{const t=suNomina(...x);return t&&'<br>'+t;};
 // Los días que se confirman: los de todos si coinciden; si no, los del centro y se dice que cada renglón lleva los suyos.
 const semanaTexto=(l,P)=>{const rs=[...new Set(P.map(p=>l.suyo.get(p.w.id).join('|')))],[de,al]=rs.length===1?rs[0].split('|'):[l.desde,l.hasta];return `semana del <b>${esc(fmtD(de))}</b> al <b>${esc(fmtD(al))}</b>${rs.length>1?' (quien lleva otros días los tiene en su renglón)':''}`;};
 const ajeno=(l,id,f)=>{const r=l.suyo.get(id);return !!r&&(f<r[0]||f>r[1]);};
 function verGente(l){
  l.gente=asActivosSemana(l.desde,l.hasta,rangoPropioDe);l.grupos=asGruposCuadrilla(l.gente);l.suyo=nominasDe(l.gente,l.desde,l.hasta);
  // La rejilla lleva todos los días que alguien tiene en esta nómina.
  const rs=[...l.suyo.values()];l.dias=diasDe([l.desde,...rs.map(r=>r[0])].sort()[0],[l.hasta,...rs.map(r=>r[1])].sort().pop());return [l.dias[0],l.dias[l.dias.length-1]];
 }
 // Desde el día que se tocó hasta el final de la semana, o la semana completa.
 function opcionesDias(fecha,w){
  const [desde,hasta]=rangoPropioDe(w,...rangoLote({desde:fecha,lunes:true,persona:w.id})),quedan=diasDe(fecha,hasta),todos=diasDe(desde,hasta).length,d=f=>`${DIA[diaDe(f)].toLowerCase()} ${Number(f.slice(-2))}`;
  return `<option value="1">Sólo este día</option>${quedan.slice(1).map((f,i)=>i+2<todos?`<option value="${i+2}">${i+2} días: del ${d(fecha)} al ${d(f)}</option>`:'').join('')}${todos>1?`<option value="TODAS">Toda la semana: ${todos} días, del ${d(desde)} al ${d(hasta)}</option>`:''}`;
 }
 async function abrirLote(op){
  const [desde,hasta]=rangoLote(op),clave=OBRA.id+'|'+desde+'|'+hasta,previo=LOTES.get(clave),modo=op.modo==='HORAS'&&hayHoras()?'HORAS':'FALTAS';
  // Las marcas sin guardar se conservan mientras no se cierre la sesión: cerrar la ventana por error no obliga a repetirlas.
  const l=lote={clave,obra:OBRA.id,usuario:USER.id,desde,hasta,dias:[],gente:[],suyo:new Map(),entrada:op.cuentas||op.marcas?op:null,adelanto:false,marcas:previo?.usuario===USER.id?previo.marcas:new Map(),quitadas:previo?.usuario===USER.id?previo.quitadas:new Set(),dudas:new Map(),fijos:new Map(),propuestas:op.propuestas||[],origen:{},q:op.q||'',solo:false,clave_noi:previo?.clave_noi||'',catalogo:[],modo,horas:previo?.usuario===USER.id?previo.horas:new Map(),claves:previo?.usuario===USER.id?previo.claves:new Map(),extras:new Map()};
  LOTES.set(clave,l);for(const x of op.dudas||[])l.dudas.set(x.trabajador_id+'|'+x.fecha,x.texto||'Falta una firma');
  modal(`<style>.flt-t{border-collapse:separate;border-spacing:0;min-width:0;width:100%}.flt-t th,.flt-t td{padding:4px 5px;text-align:center;border-bottom:1px solid var(--line);white-space:nowrap}.flt-t th:first-child,.flt-t td:first-child{text-align:left;position:sticky;left:0;background:var(--card);z-index:1;white-space:normal;min-width:150px}.flt-t thead th{position:sticky;top:0;background:var(--head-bg);z-index:2}.flt-t thead th:first-child{background:var(--head-bg);z-index:3}.flt-t tr.flt-g td{background:var(--head-bg);font-weight:700;font-size:12px}.flt-c{width:36px;height:34px;border:1px solid var(--border);border-radius:7px;background:var(--card);color:var(--txt);font-weight:700;cursor:pointer;padding:0}.flt-c.F{background:var(--red);color:#fff;border-color:var(--red)}.flt-c.S{background:var(--amber);color:#fff;border-color:var(--amber)}.flt-c.duda{border:2px dashed var(--amber)}.flt-c.fut{border:2px dashed var(--card);outline:1px solid var(--red)}.flt-c.pend{border:2px dashed var(--amber)!important;color:var(--txt)!important}.flt-n{width:auto;min-width:92px;height:34px;padding:0 6px;font-weight:700}.flt-i{padding:4px 8px;font-size:12px}.flt-c:disabled{cursor:default;opacity:1;background:var(--head-bg);color:var(--mut);border-style:dotted}.flt-ley{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:12px;color:var(--mut);margin:8px 0}.flt-ley b{color:var(--txt)}.flt-caja{isolation:isolate;max-height:54vh;overflow:auto;border:1px solid var(--border);border-radius:8px}.flt-av{padding:9px 11px;background:var(--amber-bg);border:1px solid var(--amber);border-radius:7px;margin:8px 0;font-size:12.5px}.flt-av.rojo{background:var(--red-bg);border-color:var(--red)}.flt-h{width:46px;height:34px;padding:0 3px;text-align:center;border-radius:7px}.flt-h.mal{border:2px solid var(--red);background:var(--red-bg)}.flt-modo{display:flex;border:1px solid var(--border);border-radius:8px;overflow:hidden}.flt-modo button{border:0;background:var(--card);color:var(--txt);padding:8px 12px;font-weight:600;cursor:pointer}.flt-modo button[aria-pressed=true]{background:var(--blue);color:#fff}.flt-modo button:focus-visible{outline:2px solid var(--amber);outline-offset:-3px}.flt-p{border-bottom:1px solid var(--line);padding:10px 12px;display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:4px 10px;align-items:start}.flt-p>*{min-width:0}.flt-p .flt-m{font-weight:700;text-align:right;white-space:nowrap}.flt-p .flt-d{grid-column:2/4;font-size:12.5px;color:var(--mut)}</style><div class="m-head"><h2>${modo==='HORAS'?'Horas extra':'Faltas'} de la semana · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div><div class="m-body" id="flt-cuerpo"><p class="fhint">Consultando ${modo==='HORAS'?'horas extra, faltas':'faltas'}, permisos y vacaciones de la semana…</p></div><div class="m-foot" id="flt-pie"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  await leerLote(l);
 }
 async function leerLote(l){
  try{
   const [de,a]=verGente(l),[cat,ev,im,ex,salud]=await Promise.all([sb.from('catalogo_incidencias').select('id,nombre,clase,automatismo').order('id'),
    fetchAllRows(()=>sb.from('incidencias_empleados').select('id,empleado_id,fecha_aplicacion,id_incidencia').eq('obra_id',l.obra).eq('clase','AUSENCIA').eq('estado','APLICADO').gte('fecha_aplicacion',de).lte('fecha_aplicacion',a)),
    fetchAllRows(()=>sb.from('control_casos_imss').select('id,obra_id,trabajador_id,estado,folio_certificado,ramo_certificado,certificado_desde,certificado_hasta,control_casos_imss_semanas(*)').eq('obra_id',l.obra).is('eliminado_en',null).lte('certificado_desde',sumarDias(a,16)).gte('certificado_hasta',sumarDias(de,-16))),
    hayHoras()?fetchAllRows(()=>sb.from('control_jornada_eventos').select('id,trabajador_id,tipo,fecha_trabajada,bruto,calculo,clave_idempotencia').eq('obra_id',l.obra).eq('estado','APLICADO').gte('fecha_trabajada',de).lte('fecha_trabajada',a)):{data:[]},puedeEditarTrabajador()&&typeof ctrlPermisoSalud==='function'?ctrlPermisoSalud():{salud:true}]);
   if(!loteVivo(l))return;l.sinSalud=salud.salud===false&&!im.data?.length&&salud;
   const fallo=[cat,ev,im,ex].find(r=>r.error||!Array.isArray(r.data));if(fallo)throw Error(textoError(fallo.error)||'La respuesta llegó incompleta');
   l.catalogo=cat.data;verGente(l);
   prepararLote(l,ev.data,im.data,ex.data);if(l.modo==='HORAS')prepararHoras(l,ex.data);
   const op=l.entrada;l.entrada=null;if(op){recibirMarcas(l,op);for(const id of op.cuentas?.keys()||[])ELEGIDAS.get(claveElegidas(l.desde,l.hasta))?.delete(id);}pintarRejilla(l);
   if(op?.revisar&&!l.avisos.length&&op.ids.some(id=>[...l.marcas.keys()].some(k=>k.startsWith(id+'|'))))await revisarLote(l,new Set(op.ids));
  }catch(e){if(loteVivo(l))gl('cuerpo').innerHTML=`<div class="flt-av rojo">No se pudo consultar la semana: ${esc(e.message)}. No se ${l.modo==='HORAS'?'guardó':'marcó ni descontó'} nada.</div>`;}
 }
 /* Qué hay ya en cada día. Lo registrado no se puede marcar otra vez; lo propuesto llega marcado y se puede quitar. */
 function prepararLote(l,eventos,certificados,jornadas=[]){
  l.trabajados=new Map();for(const e of jornadas)l.trabajados.set(e.trabajador_id+'|'+e.fecha_trabajada,e.tipo==='HORAS_EXTRA'?'horas extra registradas':'descanso laborado registrado');
  const fijo=(id,f,letra,texto,pend)=>{const k=id+'|'+f;if(!l.fijos.has(k))l.fijos.set(k,{letra,texto,pend:!!pend});};
  const excluidos=new Set(asExcluidosEn(l.dias[0],l.dias[l.dias.length-1],13)),enL=new Map(l.gente.map(w=>[w.id,w]));l.fijos.clear();l.permisos=new Map();l.origen={firmas:0,permisos:0,omitidas:[]};
  // Primero los días que no son de la nómina de cada quien: lo que tengan registrado cuenta en la otra.
  for(const [id,r] of l.suyo)for(const f of l.dias)if(ajeno(l,id,f))fijo(id,f,'·',`Va en otra nómina; la de esta semana es del ${fmtD(r[0])} al ${fmtD(r[1])}`);
  for(const k of [...l.dudas.keys()])if(ajeno(l,...k.split('|')))l.dudas.delete(k);
  for(const e of eventos)fijo(e.empleado_id,e.fecha_aplicacion,e.id_incidencia===2?'F':'A',e.id_incidencia===2?'Falta ya registrada':'Ausencia ya registrada');
  l.incap=incapacidadesDe(l,certificados);l.avisos=[];
  for(const c of certificados)for(const f of l.dias)if(c.certificado_desde<=f&&c.certificado_hasta>=f){const falta=(l.incap.get(c.trabajador_id)||[]).some(x=>x.c===c&&!x.aplicada&&x.desde<=f&&x.hasta>=f);fijo(c.trabajador_id,f,'I',falta?'Incapacidad con certificado IMSS, sin aplicar en la nómina':'Incapacidad con certificado IMSS',falta);}
  const VER={'VACACIONES':['V','Vacaciones'],'PERMISO CON GOCE':['P','Permiso con goce'],'INCAPACIDAD':['I','Incapacidad registrada']};
  for(const w of l.gente)for(const f of l.dias){
   if(ajeno(l,w.id,f))continue;
   // El día de la baja todavía cuenta, igual que en NOI, en su ficha y en el finiquito.
   if(!asVigenteSemana(w,f,f)&&w.fecha_baja!==f){fijo(w.id,f,'·','No estaba dado de alta ese día');continue;}
   for(const v of ausenciasDe(w.id,f)){if(VER[v.tipo])fijo(w.id,f,...VER[v.tipo]);else if(detalleDiasVac(f,f).dias&&!excluidos.has(f))l.permisos.set(w.id+'|'+f,v);}
   if(excluidos.has(f))fijo(w.id,f,'·','Día sin labores en este centro');
  }
  for(const k of [...l.marcas.keys()])if(l.fijos.has(k)||!enL.has(k.split('|')[0]))l.marcas.delete(k);
  for(const [k] of l.permisos)if(!l.fijos.has(k)&&!l.quitadas.has(k)){if(!l.marcas.has(k))l.marcas.set(k,'S');l.origen.permisos++;}
  for(const x of l.propuestas){
   const k=x.trabajador_id+'|'+x.fecha,w=enL.get(x.trabajador_id),n=l.fijos.get(k);
   if(!w||!l.dias.includes(x.fecha))continue;
   if(n){if(n.letra!=='F'&&n.letra!=='·')l.origen.omitidas.push(`${fullName(w)}, ${DIA[diaDe(x.fecha)].toLowerCase()} ${Number(x.fecha.slice(-2))}: ${n.texto.toLowerCase()}`);continue;}
   if(l.trabajados.has(k)&&!l.marcas.has(k)){l.origen.omitidas.push(`${fullName(w)}, ${DIA[diaDe(x.fecha)].toLowerCase()} ${Number(x.fecha.slice(-2))}: ya tiene ${l.trabajados.get(k)}`);continue;}
   if(!l.marcas.has(k))l.marcas.set(k,'F');l.origen.firmas++;
  }
  l.propuestas=[];if(l.origen.firmas||l.origen.permisos)l.solo=!!l.origen.firmas;
 }
 const celda=(l,w,f,edita)=>{
  const k=w.id+'|'+f,fijo=l.fijos.get(k),m=l.marcas.get(k)||'',duda=l.dudas.get(k),permiso=l.permisos.has(k),extra=l.trabajados?.get(k);
  const fut=m&&f>today();
  const texto=fijo?fijo.texto:m==='F'?`Falta por guardar${fut?', el día todavía no llega':''}${extra?', pero ese día ya tiene '+extra:''}`:m==='S'?'Permiso sin goce por guardar':permiso?'Permiso sin goce registrado, no se va a descontar':duda||(extra?`Ya tiene ${extra} ese día`:'Sin falta');
  return `<td><button type="button" class="flt-c ${fijo?fijo.pend?'pend':'':m} ${duda&&!m&&!fijo?'duda':''} ${fut&&!fijo?'fut':''}" data-k="${esc(k)}" ${fijo||!edita?'disabled':''} title="${esc(texto)}" aria-label="${esc(`${fullName(w)}, ${DIA[diaDe(f)]} ${Number(f.slice(-2))}: ${texto}`)}">${esc(fijo?fijo.letra:m||(duda?'½':extra?'H':''))}</button></td>`;
 };
 /* ---------- Número de faltas por persona (2026-12-30) ----------
    El campo y el calendario son la misma captura: elegir un número marca esos días y tocar un día cambia el número.
    Lo ya registrado cuenta y no se puede bajar desde aquí; vacaciones, permisos, incapacidades y días con horas extra no se pisan. */
 function faltasDe(l,id){
  const ya=[],libres=[],puestas=[];
  for(const f of l.dias){const k=id+'|'+f,fijo=l.fijos.get(k),m=l.marcas.get(k);if(fijo){if(fijo.letra==='F')ya.push(f);}else if(m==='F'){libres.push(f);puestas.push(f);}else if(m!=='S'&&!l.permisos.has(k)&&!l.trabajados?.has(k))libres.push(f);}
  return {ya,libres,puestas};
 }
 function ponerFaltas(l,id,n){
  const {ya,libres,puestas}=faltasDe(l,id),van=Math.min(Math.max(0,n-ya.length),libres.length);let horas=0;
  // Al subir se agregan los primeros días libres de la semana; al bajar se quitan los últimos. Las marcas hechas a mano se respetan.
  const poner=libres.filter(f=>!puestas.includes(f)).slice(0,Math.max(0,van-puestas.length)),quitar=puestas.slice(van);
  for(const f of poner){const k=id+'|'+f;l.marcas.set(k,'F');l.quitadas.delete(k);if(l.horas.delete(k))horas++;}
  for(const f of quitar){const k=id+'|'+f;l.marcas.delete(k);l.quitadas.add(k);}
  if(horas)toast('Se quitaron las horas extra que habías escrito esos días.');
  return ya.length+van;
 }
 // Lo elegido en la ventana de incidencias o en la ficha entra a la rejilla; lo que no cupo se dice y no pasa directo a los importes.
 function recibirMarcas(l,op){
  const quien=id=>{const w=l.gente.find(x=>x.id===id)||(WORKERS||[]).find(x=>x.id===id);return w?fullName(w):'Esa persona';},ids=new Set(l.gente.map(w=>w.id)),dia=f=>`${DIA[diaDe(f)].toLowerCase()} ${Number(f.slice(-2))}`;
  for(const id of op.ids||[])if(!ids.has(id))l.avisos.push(`${quien(id)} no aparece en esta semana: no estaba de alta o está sin servicio.`);
  for(const [id,n] of op.cuentas||[]){if(!ids.has(id))continue;const {ya,libres}=faltasDe(l,id),tope=ya.length+libres.length,q=ponerFaltas(l,id,n);
   if(!libres.length)l.avisos.push(`${quien(id)}: no hay días libres en esta semana; ya tiene ${ya.length} falta(s) registrada(s).`);
   else if(Number.isFinite(n)&&n<=ya.length)l.avisos.push(`${quien(id)}: ya tiene ${ya.length} falta(s) registrada(s) en esta semana; no se agregó ninguna.`);
   else if(ya.length||n>tope&&(Number.isFinite(n)||tope<l.dias.filter(f=>!ajeno(l,id,f)).length))l.avisos.push(`${quien(id)}: quedan ${q} falta(s) en total${ya.length?`, ${ya.length} ya registrada(s)`:''}. No se marcan los días en gris ni los que ya tienen horas extra.`);}
  for(const id of new Set((op.marcas||[]).map(x=>x[0]))){const otras=ids.has(id)?faltasDe(l,id).puestas.filter(f=>!op.marcas.some(x=>x[0]===id&&x[1]===f)):[];if(otras.length)l.avisos.push(`${quien(id)}: también estaba marcado, sin guardar, ${otras.map(dia).join(', ')}. Quítalo si no faltó ese día.`);}
  for(const [id,f] of op.marcas||[]){const k=id+'|'+f;if(!ids.has(id)||!l.dias.includes(f))continue;const fijo=l.fijos.get(k);if(fijo||l.trabajados.has(k)){l.avisos.push(`${quien(id)}, ${dia(f)}: ${fijo?fijo.texto.toLowerCase():'ya tiene '+l.trabajados.get(k)}.`);continue;}l.marcas.set(k,'F');l.quitadas.delete(k);l.horas.delete(k);}
  if(op.ids?.length===1&&l.avisos.length)l.q=String(l.gente.find(w=>w.id===op.ids[0])?.no_trab??'');
 }
 function campoFaltas(l,w,edita){
  const {ya,libres,puestas}=faltasDe(l,w.id),tope=ya.length+libres.length,van=ya.length+puestas.length;
  if(!edita||!libres.length)return `<b title="${ya.length?'Faltas ya registradas':'Sin días para marcar'}">${van||'—'}</b>`;
  return `<select class="flt-n" data-n="${esc(w.id)}" aria-label="Faltas de ${esc(fullName(w))} en la semana" title="${ya.length?`${ya.length} ya registrada(s); se retiran en su ficha`:'Elige cuántas faltas; los días se ven en el calendario'}">${Array.from({length:libres.length+1},(_,i)=>ya.length+i).map(n=>`<option value="${n}" ${n===van?'selected':''}>${n?n===tope&&n>1?`${n} · todas`:n:'—'}</option>`).join('')}</select>`;
 }
 /* Incapacidades con certificado que caen en la semana. Cada una se aplica por su semana de nómina, con el calendario de pagadores del
    expediente IMSS; aquí se ven, se revisa su importe y se confirman junto con las faltas. */
 function incapacidadesDe(l,certificados){
  const m=new Map();l.cerca=[];if(typeof ctrlSemanasIMSS!=='function')return m;
  for(const c of certificados){
   if(['CERRADO','DESCARTADO'].includes(c.estado)&&!(c.control_casos_imss_semanas||[]).length)continue;
   const w=l.gente.find(x=>x.id===c.trabajador_id);if(!w)continue;
   for(const sem of ctrlSemanasIMSS(c)){const [desde,hasta]=ctrlRangoIMSS(w,sem),s=ctrlSemanaGuardadaIMSS(c,sem);
    // Fuera de su nómina de la semana sólo importa si cae en la misma nómina (una quincena): entonces también debe aplicarse antes que las faltas.
    if(desde>l.suyo.get(w.id)[1]||hasta<l.suyo.get(w.id)[0]){if(s?.estado!=='APLICADO')l.cerca.push({id:w.id,desde,hasta});continue;}
    if(!m.has(w.id))m.set(w.id,[]);m.get(w.id).push({c,s,sem,desde,hasta,aplicada:s?.estado==='APLICADO'});}
  }
  return m;
 }
 const porAplicar=(l,id)=>(l.incap?.get(id)||[]).filter(x=>!x.aplicada);
 function campoIncapacidad(l,w,edita){
  const xs=l.incap?.get(w.id)||[],falta=xs.find(x=>!x.aplicada);
  if(falta&&edita)return `<button type="button" class="btn flt-i" data-incap="${esc(w.id)}" title="${falta.s?'Los días ya están clasificados; su importe sale en «Ver importes»':'Falta indicar quién paga cada día'}">${falta.s?'Por aplicar':'Clasificar'}</button>`;
  if(falta)return `<b title="Incapacidad con certificado, sin aplicar en la nómina">${falta.s?'Por aplicar':'Sin clasificar'}</b>`;
  if(xs.length)return `<b title="Incapacidad ya aplicada en la nómina">Aplicada</b>`;
  if(edita&&l.sinSalud)return `<span class="fhint" title="${l.sinSalud.error?'No se pudo comprobar tu permiso de salud':'Tu usuario no puede ver incapacidades'}">No visible</span>`;
  return edita?`<button type="button" class="btn flt-i" data-incap="${esc(w.id)}" aria-label="Registrar incapacidad de ${esc(fullName(w))}">＋</button>`:'';
 }
 // Abre el expediente IMSS de la persona: su certificado pendiente, o uno nuevo con las fechas marcadas en la rejilla.
 async function abrirIncapacidad(l,id){
  const falta=porAplicar(l,id)[0],ds=faltasDe(l,id).puestas;window._CTRLSALUD_DE=id;
  if(!falta)return openCtrlNuevoCasoIMSS('',{trabajador_id:id,desde:ds[0]||'',hasta:ds[ds.length-1]||''});
  if(await openCtrlIncidentes(id)===false)return;
  if((window._CTRLIMSS||[]).some(c=>c.id===falta.c.id))openCtrlSemanaIMSS(falta.c.id,falta.sem);
 }
 const filaFaltas=(l,w,edita)=>`<tr data-w="${esc(w.id)}"><td><b>${esc(fullName(w))}</b> <span class="fhint">#${esc(w.no_trab??'—')}</span>${bajoNombre(l.suyo.get(w.id),l.desde,l.hasta)}</td><td>${campoFaltas(l,w,edita)}</td>${l.dias.map(f=>celda(l,w,f,edita)).join('')}<td>${campoIncapacidad(l,w,edita)}</td></tr>`;
 function pintarRejilla(l){
  const llano=v=>typeof padronTextoBusqueda==='function'?padronTextoBusqueda(v):String(v).toUpperCase().trim(),edita=puedeEditarTrabajador(),q=llano(l.q),H=l.modo==='HORAS',con=new Set([...(H?[...l.horas.keys(),...l.extras.keys()]:[...l.marcas.keys(),...l.dudas.keys(),...[...(l.incap||[])].filter(([id])=>porAplicar(l,id).length).map(([id])=>id)])].map(k=>k.split('|')[0])),cols=l.dias.length+(H?2:3);
  const filas=l.grupos.map(g=>{const gente=g.gente.filter(w=>(!q||llano(fullName(w)+' '+w.no_trab).includes(q))&&(!l.solo||con.has(w.id)));
   return gente.length?`<tr class="flt-g"><td colspan="${cols}">${esc(g.contratista)}${g.cuadrilla?' · '+esc(g.cuadrilla):''} · ${gente.length}</td></tr>`+gente.map(w=>H?`<tr><td><b>${esc(fullName(w))}</b> <span class="fhint">#${esc(w.no_trab??'—')}</span>${bajoNombre(l.suyo.get(w.id),l.desde,l.hasta)}</td>${l.dias.map(f=>celdaHoras(l,w,f,edita)).join('')}<td data-total="${esc(w.id)}">${totalHoras(l,w.id)}</td></tr>`:filaFaltas(l,w,edita)).join(''):'';}).join('');
  const n=isoWeekDe(OBRA,new Date(l.desde+'T12:00')),o=l.origen;
  gl('cuerpo').innerHTML=`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${hayHoras()?`<div class="flt-modo" role="group" aria-label="Qué se captura"><button type="button" data-modo="FALTAS" aria-pressed="${!H}">Faltas</button><button type="button" data-modo="HORAS" aria-pressed="${H}">Horas extra</button></div>`:''}<button class="btn" data-flt="antes" aria-label="Semana anterior">‹</button><b>Semana ${esc(n)} · ${esc(fmtD(l.desde))} al ${esc(fmtD(l.hasta))}</b><button class="btn" data-flt="despues" aria-label="Semana siguiente">›</button><input id="flt-q" placeholder="Buscar nombre o número" aria-label="Buscar nombre o número" value="${esc(l.q)}" style="flex:1;min-width:170px;width:auto"><label style="display:flex;gap:6px;align-items:center;margin:0;text-transform:none;letter-spacing:0"><input type="checkbox" id="flt-solo" style="width:auto" ${l.solo?'checked':''}> ${H?'Sólo con horas':'Sólo con marcas'}</label></div>
   ${H?`${o.quitadas?.length?`<div class="flt-av">Se quitaron horas que habías escrito porque ese día ya tiene otro registro: ${o.quitadas.map(esc).join(' · ')}.</div>`:''}<div class="flt-ley"><span>Escribe las horas de cada día: <b>2</b>, <b>1.5</b> o <b>1:30</b></span><span>En gris, lo ya registrado: horas, <b>F</b> falta, <b>V</b> vacaciones, <b>S</b> o <b>P</b> permiso, <b>I</b> incapacidad, <b>D</b> descanso laborado</span></div>`:`${o.firmas?`<div class="flt-av"><b>${o.firmas} día(s) sin firma</b> llegaron marcados como falta desde la foto. Compáralos con la hoja física y quita los que no correspondan.${l.dudas.size?` Los que dicen «½» sólo tienen una de las dos firmas: decide tú.`:''}</div>`:''}
   ${o.permisos?`<div class="flt-av"><b>${o.permisos} día(s) de permiso sin goce</b> ya registrados en Vacaciones y permisos llegaron marcados con «S»: el permiso por sí solo no descuenta.</div>`:''}
   ${l.avisos?.length?`<div class="flt-av" role="status">${l.avisos.map(esc).join('<br>')}</div>`:''}
   ${o.omitidas.length?`<div class="flt-av">No se marcaron, aunque no hay firma: ${o.omitidas.map(esc).join(' · ')}.</div>`:''}
   <div class="flt-ley"><span><b>F</b> falta</span><span><b>S</b> permiso sin goce</span><span><b>V</b> vacaciones</span><span><b>P</b> permiso con goce</span><span><b>I</b> incapacidad</span><span><b>A</b> otra ausencia registrada</span>${l.trabajados?.size?'<span><b>H</b> ya tiene horas extra o descanso laborado ese día</span>':''}<span>En gris: ya está registrado o no se puede marcar</span>${[...l.suyo.values()].some(r=>r[0]!==l.desde||r[1]!==l.hasta)?'<span>«Su nómina»: lleva otros días que el centro; sólo se marcan los suyos</span>':''}</div>`}
   <div class="flt-caja" id="flt-caja"><table class="flt-t" data-sin-guardar><thead><tr><th>Trabajador</th>${H?'':'<th>Faltas</th>'}${l.dias.map(f=>`<th>${DIA[diaDe(f)]}<br>${Number(f.slice(-2))}</th>`).join('')}<th>${H?'Total':'Incapa-<br>cidad'}</th></tr></thead><tbody>${filas||`<tr><td colspan="${cols}"><div class="empty">${l.solo?(H?'No hay horas en esta semana. Quita «Sólo con horas» para ver a todos.':'No hay marcas en esta semana. Quita «Sólo con marcas» para ver a todos.'):'No hay trabajadores con ese nombre o número.'}</div></td></tr>`}</tbody></table></div>
   ${edita&&H?'<p class="fhint">Enter o la flecha hacia abajo pasa a la siguiente persona. Todavía no se paga nada: primero verás el importe de cada persona. Descansos laborados y horarios con entrada y salida se capturan en su ficha.</p>':edita?'<p class="fhint">Elige cuántas faltas en el campo de cada persona, o toca los días en el calendario; son la misma captura. Si son menos que la semana, se marcan desde el primer día libre: ajusta en el calendario los que correspondan. Todavía no se descuenta nada: primero verás el importe de cada persona.</p><div id="flt-nota" role="status"></div>':'<p class="fhint">Tu usuario sólo puede consultar.</p>'}`;
  pieRejilla(l,edita);
  gl('q').oninput=()=>{l.q=gl('q').value;clearTimeout(l.espera);l.espera=setTimeout(()=>{if(!loteVivo(l)||!gl('q'))return;const p=gl('q').selectionStart;pintarRejilla(l);gl('q').focus();gl('q').setSelectionRange(p,p);},250);};
  gl('solo').onchange=()=>{l.solo=gl('solo').checked;pintarRejilla(l);};
  gl('cuerpo').oninput=H&&edita?e=>{const c=e.target.closest('.flt-h');if(c)anotarHoras(l,c);}:null;gl('cuerpo').onkeydown=H&&edita?moverHoras:null;
  const repintar=(id,foco)=>{const w=l.gente.find(x=>x.id===id),tr=[...gl('cuerpo').querySelectorAll('tr[data-w]')].find(x=>x.getAttribute('data-w')===id);if(tr)tr.outerHTML=filaFaltas(l,w,edita);pieRejilla(l,edita);gl('cuerpo').querySelector(foco)?.focus();};
  gl('cuerpo').onchange=!H&&edita?e=>{const c=e.target.closest('.flt-n');if(!c)return;const id=c.dataset.n;ponerFaltas(l,id,Number(c.value));repintar(id,`[data-n="${CSS.escape(id)}"]`);}:null;
  gl('cuerpo').onclick=e=>{
   const nav=e.target.closest('[data-flt]')?.dataset.flt;if(nav)return void abrirLote({desde:sumarDias(...(nav==='antes'?[l.desde,-1]:[l.hasta,1])),lunes:true,modo:l.modo});
   const modo=e.target.closest('[data-modo]')?.dataset.modo;if(modo){if(modo!==l.modo)abrirLote({desde:l.desde,modo,q:l.q}).then(()=>gl('cuerpo')?.querySelector(`[data-modo="${modo}"]`)?.focus());return;}
   const inc=e.target.closest('[data-incap]')?.dataset.incap;if(inc){if(edita)abrirIncapacidad(l,inc).catch(x=>toast(x.message,'err'));return;}
   const b=e.target.closest('.flt-c');if(!b||b.disabled||!edita)return;
   const k=b.dataset.k,[id,f]=k.split('|'),m=l.marcas.get(k)||'',permiso=l.permisos.has(k);
   // En un día con permiso sin goce se alterna permiso → falta → nada; en los demás, falta → nada.
   const sigue=permiso?({'':'S',S:'F',F:''})[m]:m?'':'F';
   if(sigue==='F'&&l.trabajados.has(k)&&!confirm(`Ese día ya tiene ${l.trabajados.get(k)}. ¿Marcarlo como falta?\n\nSi de verdad faltó, retira también ese registro en su ficha: si no, lo seguiría cobrando.`))return;
   // Un día que no ha llegado se puede descontar por adelantado, pero nunca por un toque accidental: se pregunta una vez por ventana.
   if(sigue==='F'&&f>today()&&!l.adelanto&&!(l.adelanto=confirm('Ese día todavía no llega. ¿Registrar la falta por adelantado?\n\nSi la persona se presenta a trabajar, tendrás que retirarla en su ficha.'))){if(!permiso)return;l.marcas.delete(k);l.quitadas.add(k);}
   else if(sigue){l.marcas.set(k,sigue);l.quitadas.delete(k);if(l.horas.delete(k))toast('Se quitaron las horas extra que habías escrito ese día.');}else{l.marcas.delete(k);l.quitadas.add(k);}
   repintar(id,`[data-k="${CSS.escape(k)}"]`);
  };
 }
 function pieRejilla(l,edita){
  if(l.modo==='HORAS')return pieHoras(l,edita);
  const n=l.marcas.size,p=new Set([...l.marcas.keys()].map(k=>k.split('|')[0])).size,inc=[...(l.incap?.keys()||[])].filter(id=>porAplicar(l,id).length).length,fut=[...l.marcas.keys()].map(k=>k.split('|')).filter(([,f])=>f>today());
  if(gl('nota'))gl('nota').innerHTML=(fut.length?`<div class="flt-av"><b>${fut.length} día(s) marcados todavía no llegan</b>, de ${new Set(fut.map(x=>x[0])).size} persona(s). Se descuentan por adelantado; si alguien se presenta a trabajar, retira ese día en su ficha.</div>`:'')+(inc?`<div class="flt-av"><b>${inc} persona(s) con incapacidad de esta semana sin aplicar en la nómina.</b> Su importe sale en «Ver importes» para que lo confirmes.</div>`:'');
  gl('pie').innerHTML=`<button class="btn" onclick="closeModal()">Cerrar</button>${edita&&n?`<button class="btn" id="flt-limpiar">Quitar marcas</button>`:''}${edita?`<button class="btn dark" id="flt-revisar" ${n||inc?'':'disabled'}>${n?`Ver importes: ${n} día(s) de ${p} persona(s)${inc?` y ${inc} incapacidad(es)`:''}`:inc?`Ver importes: ${inc} incapacidad(es)`:'Marca al menos un día'}</button>`:''}`;
  if(gl('limpiar'))gl('limpiar').onclick=()=>{if(!confirm(`¿Quitar las ${n} marca(s) que no se han guardado?`))return;for(const k of l.marcas.keys())l.quitadas.add(k);l.marcas.clear();pintarRejilla(l);};
  if(gl('revisar'))gl('revisar').onclick=()=>revisarLote(l).catch(e=>toast(e.message,'err'));
 }
 /* Importe de una parte (los días de una persona que caen en el mismo periodo de nómina), con los datos que acaba de dar el servidor. */
 function calcularParte(l,w,dias,q){
  if(q.retroactivo)throw Error('La nómina de ese periodo ya está cerrada. Captura el ajuste desde su ficha.');
  const numero=s=>Number(String(s||'').replace(/\D/g,''));
  if((q.descuentos||[]).some(d=>d.activo&&!d.recurrente&&['FALTA','INCIDENCIA'].includes(d.tipo)&&!d.calendario_evento_id&&!d.ajustes_semana?._imss_certificados&&numero(d.semana)===Number(q.destino.semana)))throw Error('Ya tiene una incidencia anterior en ese periodo. Revísala en su ficha para no descontar dos veces.');
  const ficha={...w,...q.trabajador},previos=(q.eventos||[]).filter(e=>e.clase==='AUSENCIA'&&!e.retroactivo&&e.estado==='APLICADO');
  const repetido=dias.find(d=>previos.some(e=>e.fecha_aplicacion===d.fecha));if(repetido)throw Error(`El ${fmtD(repetido.fecha)} ya tiene una ausencia registrada. Actualiza la rejilla.`);
  const manual=dias.some(d=>d.tipo==='S')||previos.some(e=>e.id_incidencia!==2),ultimo=dias[dias.length-1];
  const nuevo=d=>({id:'nuevo-'+d.fecha,clase:'AUSENCIA',estado:'APLICADO',retroactivo:false,fecha_aplicacion:d.fecha,id_incidencia:2});
  // El descuento del periodo es uno solo: se calcula con todos los días juntos, igual que al capturarlos uno por uno.
  const comoFaltas=()=>core.useIncidencias(ficha,{fecha:ultimo.fecha,id_incidencia:2},{...q,eventos:[...previos.map(e=>({...e,id_incidencia:2})),...dias.slice(0,-1).map(nuevo)]},l.catalogo,descuentoFaltasNOI);
  const d0=(q.descuentos||[]).filter(d=>d.activo&&d.calendario_evento_id&&d.ajustes_semana?._grupo_calendario&&numero(d.semana)===Number(q.destino.semana)),anterior=cent(d0.reduce((s,d)=>s+Number(d.monto),0));
  if(!manual){
   // Se guarda un día a la vez: cada paso debe poder calcularse, no sólo el total.
   for(let i=1;i<dias.length;i++)core.useIncidencias(ficha,{fecha:dias[i-1].fecha,id_incidencia:2},{...q,eventos:[...previos,...dias.slice(0,i-1).map(nuevo)]},l.catalogo,descuentoFaltasNOI);
   const r=comoFaltas(),nuevoMonto=cent(r.monto_grupo-anterior);return {q,dias,manual,anterior,total:cent(r.monto_grupo),monto:nuevoMonto,neto:r.resultado?.conFaltas?.neto,complemento:r.complemento||0,alertas:alertasDe(ficha,{clase:'AUSENCIA',monto:nuevoMonto},q)};}
  let referencia=null;try{referencia=cent(comoFaltas().monto_grupo);}catch(e){}
  return {q,dias,manual,anterior,total:null,monto:null,referencia,previos:previos.length,alertas:[]};
 }
 async function porTandas(lista,n,fn){let i=0;await Promise.all(Array.from({length:Math.min(n,lista.length)},async()=>{while(i<lista.length)await fn(lista[i++]);}));}
 // «lun 28, mar 29»; de tres días seguidos en adelante, «lun 28 al dom 3», y con varios tramos, cuántos días son.
 const diasTexto=ds=>{
  const uno=d=>`${DIA[diaDe(d.fecha)].toLowerCase()} ${Number(d.fecha.slice(-2))}`,tramos=[];
  for(const d of ds){const t=tramos[tramos.length-1],u=t?.[t.length-1];if(u&&u.tipo===d.tipo&&sumarDias(u.fecha,1)===d.fecha)t.push(d);else tramos.push([d]);}
  return tramos.flatMap(t=>{const p=t[0].tipo==='S'?' (permiso)':'';return t.length>2?[`${uno(t[0])} al ${uno(t[t.length-1])}${p}${tramos.length>1?` (${t.length} días)`:''}`]:t.map(d=>uno(d)+p);}).join(', ');
 };
 /* Importe de cada incapacidad por aplicar, o por qué todavía no se puede. Es la misma vista previa del expediente IMSS. */
 async function revisarIncapacidades(l,p){
  const vistos=new Set();
  for(const x of porAplicar(l,p.w.id)){
   if(!x.s){p.imss.push({...x,motivo:'Falta indicar quién paga cada día de la incapacidad.'});continue;}
   const r=await ctrlPreviaSemanaIMSS(x.c,x.s);if(r.cambio)throw Error('Cambió el centro o la sesión');
   if(r.motivo){p.imss.push({...x,motivo:r.motivo});continue;}
   // Dos certificados de la misma semana comparten un solo descuento: se aplica una vez y consolida ambos.
   const per=r.previa.desde+'|'+r.previa.hasta;if(vistos.has(per)&&!r.previa.quincenal)continue;
   const antes=cent((DESC||[]).filter(d=>d.trabajador_id===p.w.id&&d.activo&&!d.recurrente&&d.ajustes_semana?._imss_certificados&&mismoPeriodo(d.ajustes_semana._periodo_nomina||{},r.previa)).reduce((s,d)=>s+Number(d.monto),0));
   p.imss.push({...x,previa:r.previa,monto:cent(r.monto),antes,repetida:vistos.has(per)});vistos.add(per);
  }
 }
 const mismoPeriodo=(a,b)=>a.desde===b.desde&&a.hasta===b.hasta;
 // El servidor calcula la falta sobre la incapacidad ya aplicada: aquí se cuenta con la que se va a aplicar en este mismo guardado.
 function conIncapacidad(p,q){
  const x=p.imss.find(x=>x.previa&&!x.repetida&&x.monto>0&&mismoPeriodo(x.previa,q.destino)),ds=q.descuentos||[];
  if(!x)return q;const otros=ds.filter(d=>!d.ajustes_semana?._imss_certificados||!mismoPeriodo(d.ajustes_semana._periodo_nomina||{},q.destino));
  return {...q,descuentos:[...otros,{id:'incapacidad-por-aplicar',activo:true,recurrente:false,tipo:'INCIDENCIA',monto:x.monto,semana:'S'+q.destino.semana,ajustes_semana:{_periodo_nomina:{desde:q.destino.desde,hasta:q.destino.hasta},_imss_certificados:x.previa.certificados}}]};
 }
 async function revisarLote(l,ids=null){
  const por=new Map();for(const [k,tipo] of l.marcas){const [id,fecha]=k.split('|');if(!por.has(id))por.set(id,[]);por.get(id).push({fecha,tipo});}
  const personas=l.gente.filter(w=>(por.has(w.id)||porAplicar(l,w.id).length)&&(!ids||ids.has(w.id))).map(w=>({w,dias:(por.get(w.id)||[]).sort((a,b)=>a.fecha.localeCompare(b.fecha)),partes:[],imss:[],error:'',incluir:true}));let listas=0;
  gl('pie').innerHTML='<button class="btn" onclick="closeModal()">Cerrar</button>';gl('cuerpo').onclick=gl('cuerpo').onchange=null;
  const avance=()=>{if(loteVivo(l))gl('cuerpo').innerHTML=`<p role="status">Calculando importes: ${listas} de ${personas.length} persona(s)…</p>`;};avance();
  await porTandas(personas,4,async p=>{
   try{
    await revisarIncapacidades(l,p);
    // Una quincena puede terminar a media semana: cada periodo de nómina se calcula aparte.
    let faltan=p.dias;
    while(faltan.length){
     const q=await rpc('PREVISUALIZAR',{trabajador_id:p.w.id,fecha:faltan[0].fecha,clase:'AUSENCIA',id_incidencia:2}),{desde,hasta}=q.origen,suyos=faltan.filter(d=>d.fecha>=desde&&d.fecha<=hasta);
     if(!suyos.length)throw Error('No se pudo ubicar el periodo de nómina de ese día');
     const parte=calcularParte(l,p.w,suyos,conIncapacidad(p,q));p.partes.push(parte);
     const trabajo=suyos.filter(d=>l.trabajados.has(p.w.id+'|'+d.fecha));if(trabajo.length)parte.alertas.push({nivel:'rojo',codigo:'DIA_TRABAJADO',texto:`Ya tiene horas extra o descanso laborado el ${diasTexto(trabajo)}: con la falta los seguiría cobrando. Revisa cuál de los dos registros es el correcto.`});
     // Con faltas en el periodo el servidor ya no deja aplicar la incapacidad: guardarlas antes obligaría a retirarlas después.
     if([...p.imss.filter(x=>x.motivo),...l.cerca.filter(x=>x.id===p.w.id)].some(x=>x.desde<=q.destino.hasta&&x.hasta>=q.destino.desde))parte.alertas.push({nivel:'rojo',codigo:'INCAPACIDAD_PRIMERO',texto:'Tiene una incapacidad sin aplicar en esta misma nómina. Aplícala primero: con las faltas ya guardadas no se podrá aplicar sin retirarlas.'});faltan=faltan.filter(d=>!suyos.includes(d));
    }
   }catch(e){p.error=e.message;}
   if(!p.dias.length&&!p.error&&!p.imss.some(x=>x.previa))p.error=p.imss[0]?.motivo||'No hay nada por aplicar.';
   // Quien sólo trae una incapacidad pendiente no se marca solo: puede haberse dejado sin aplicar a propósito.
   p.incluir=!p.error&&!!p.dias.length&&!p.partes.some(x=>x.alertas.length);listas++;avance();
  });
  if(!loteVivo(l))return;l.personas=personas;pintarRevision(l);
 }
 const lista=p=>!p.error&&p.partes.every(x=>x.monto!==null),listasImss=p=>p.imss.filter(x=>x.previa),montoImss=p=>cent(listasImss(p).reduce((s,x)=>s+(x.repetida?0:x.monto-x.antes),0)),montoDe=p=>cent(p.partes.reduce((s,x)=>s+(x.monto||0),0)+montoImss(p));
 const previsionDe=(w,x)=>typeof difDe==='function'?Number(difDe(w.id,'S'+x.q.destino.semana))||0:0;
 const adelantados=p=>p.dias.filter(d=>d.fecha>today());
 const imssTexto=p=>p.imss.map(x=>`<div class="flt-d">${x.previa?`<b>Incapacidad IMSS:</b> ${x.previa.sin_salario} día(s) sin salario en la nómina del ${esc(fmtD(x.previa.desde))} al ${esc(fmtD(x.previa.hasta))} · $${money(x.monto)}${x.repetida?' (el mismo descuento de la quincena)':x.antes?`. Ya tenía $${money(x.antes)} de incapacidad en esa nómina; ahora se agregan $${money(x.monto-x.antes)}`:''}. `:p.error?'':`<div class="flt-av" style="margin:4px 0"><b>Incapacidad IMSS sin aplicar:</b> ${esc(x.motivo)} <button class="btn" data-flt="imss">Abrir expediente IMSS</button></div>`}</div>`).join('');
 function pintarRevision(l){
  const P=l.personas,permisos=P.some(p=>p.partes.some(x=>x.dias.some(d=>d.tipo==='S'))),claves=l.catalogo.filter(c=>c.clase==='AUSENTISMO');
  gl('cuerpo').innerHTML=`<p style="margin:0 0 14px"><b>Confirma antes de aplicar.</b> Esto es lo que se va a descontar en la ${semanaTexto(l,P)}. Sólo se guarda a quien tenga palomita.</p>${l.sinSalud?'<div class="flt-av"><b>No se pudieron revisar las incapacidades</b> con tu usuario. Antes de confirmar, pregunta a administración o contabilidad si alguien tiene un certificado del IMSS en estas fechas: se aplica antes que las faltas.</div>':''}
   ${permisos?`<div class="flt-av"><b>Permiso sin goce.</b> El sistema sólo calcula la falta injustificada. Para un permiso escribe el importe neto que validó nóminas y elige con qué clave se captura en NOI.<label for="flt-clave" style="margin-top:8px">Clave de NOI para el permiso sin goce</label><select id="flt-clave"><option value="">Elige la clave…</option>${claves.map(c=>`<option value="${c.id}" ${String(l.clave_noi)===String(c.id)?'selected':''}>${c.id} · ${esc(c.nombre)}</option>`).join('')}</select></div>`:''}
   <div class="flt-caja">${P.map((p,i)=>`<div class="flt-p" data-i="${i}"><input type="checkbox" style="width:auto;margin-top:3px" data-flt="incluir" aria-label="Incluir a ${esc(fullName(p.w))}" ${p.incluir?'checked':''} ${p.error?'disabled':''}><span><b>${esc(fullName(p.w))}</b> <span class="fhint">#${esc(p.w.no_trab??'—')}</span><br><span class="fhint">${p.dias.length?esc(`${p.dias.length===1?'1 día':p.dias.length+' días'}: ${diasTexto(p.dias)}`):'Incapacidad por aplicar'}</span></span><span class="flt-m" id="flt-m-${i}"></span>
    ${imssTexto(p)}
    ${p.error?`<div class="flt-d"><div class="flt-av rojo" style="margin:4px 0">${esc(p.error)} <button class="btn" data-flt="${p.dias.length?'ficha':'imss'}">${p.dias.length?'Abrir ficha':'Abrir expediente IMSS'}</button></div></div>`:p.partes.map((x,j)=>`<div class="flt-d">${p.partes.length>1||p.w.periodo_pago==='QUINCENAL'||typeof periodoPropioDe==='function'&&periodoPropioDe(p.w,'S'+x.q.destino.semana)?`${esc(diasTexto(x.dias))} · nómina del ${esc(fmtD(x.q.destino.desde))} al ${esc(fmtD(x.q.destino.hasta))}. `:''}${x.anterior?`Ya tenía $${money(x.anterior)} de ausencias en el periodo${x.monto<0?`; con estos días el descuento baja a $${money(x.total)}`:''}. `:''}${x.manual?`<label for="flt-i-${i}-${j}" style="margin-top:4px">Importe neto validado, total de sus ausencias del periodo${x.referencia!==null?` (si fueran faltas: $${money(x.referencia)})`:''}</label><input type="number" min="0" step="0.01" id="flt-i-${i}-${j}" data-flt="monto" data-j="${j}" value="${x.total??''}" style="max-width:190px">`:''}${x.complemento>1?`Con la falta no recibe $${money(x.complemento)} de complemento; ya está incluido. `:''}${x.neto!==undefined?`Su sueldo neto de esa nómina queda en $${money(x.neto)}. `:''}${x.neto===0&&previsionDe(p.w,x)>0?`Las faltas no bajan su previsión social de $${money(previsionDe(p.w,x))}; si tiene INFONAVIT, FONACOT o préstamos, se descuentan de ella. `:''}<span data-alertas="${j}">${alertasTexto(x)}</span></div>`).join('')}${!p.error&&adelantados(p).length?`<div class="flt-d"><div class="flt-av" style="margin:4px 0">Incluye ${adelantados(p).length} día(s) que todavía no llegan: ${esc(diasTexto(adelantados(p)))}.</div></div>`:''}</div>`).join('')}</div>`;
  if(gl('clave'))gl('clave').onchange=()=>{l.clave_noi=gl('clave').value;pieRevision(l);};
  gl('cuerpo').onchange=e=>{const c=e.target.closest('[data-flt="incluir"]');if(c){P[Number(c.closest('.flt-p').dataset.i)].incluir=c.checked;pieRevision(l);}};
  gl('cuerpo').oninput=e=>{
   const c=e.target.closest('[data-flt="monto"]');if(!c)return;const p=P[Number(c.closest('.flt-p').dataset.i)],x=p.partes[Number(c.dataset.j)],v=c.value===''?NaN:cent(c.value);
   if(!Number.isFinite(v)||v<x.anterior){x.total=x.monto=null;x.alertas=[];}else{x.total=v;x.monto=cent(v-x.anterior);x.alertas=alertasDe({...p.w,...x.q.trabajador},{clase:'AUSENCIA',monto:x.monto},x.q);}
   c.closest('.flt-d').querySelector('[data-alertas]').innerHTML=alertasTexto(x)+(Number.isFinite(v)&&v<x.anterior?`<div class="flt-av rojo" style="margin:4px 0">No puede ser menor que lo ya registrado ($${money(x.anterior)}).</div>`:'');pieRevision(l);
  };
  gl('cuerpo').onclick=e=>{const a=e.target.closest('[data-flt="ficha"],[data-flt="imss"]');if(!a)return;const id=P[Number(a.closest('.flt-p').dataset.i)].w.id;if(a.dataset.flt==='imss')abrirIncapacidad(l,id).catch(x=>toast(x.message,'err'));else openDetail(id,undefined,{seccion:'incidencias'});};
  pieRevision(l);
 }
 const alertasTexto=x=>x.alertas.length?x.alertas.map(a=>`<div class="flt-av ${a.nivel==='rojo'?'rojo':''}" style="margin:4px 0">${esc(a.texto)}</div>`).join('')+'<b>Si marcas la palomita, confirmas que ya revisaste esta advertencia.</b>':'';
 function pieRevision(l){
  const P=l.personas,van=P.filter(p=>p.incluir&&!p.error),faltan=van.filter(p=>!lista(p)),dias=van.reduce((s,p)=>s+p.dias.length,0),total=cent(van.reduce((s,p)=>s+montoDe(p),0)),clave=van.some(p=>p.dias.some(d=>d.tipo==='S'))&&!l.clave_noi,conDias=van.filter(p=>p.dias.length).length,inc=van.reduce((s,p)=>s+listasImss(p).length,0);
  P.forEach((p,i)=>{if(gl('m-'+i))gl('m-'+i).textContent=p.error?'No se guarda':lista(p)?'$'+money(montoDe(p)):'Falta el importe';});
  gl('pie').innerHTML=`<button class="btn" id="flt-volver">← Volver a la rejilla</button><button class="btn dark" id="flt-guardar" ${van.length&&!faltan.length&&!clave?'':'disabled'}>${!van.length?'Nadie seleccionado':faltan.length?`Falta el importe de ${faltan.length} persona(s)`:clave?'Elige la clave de NOI del permiso':`Confirmar ${[dias?`${dias} día(s) de ${conDias} persona(s)`:'',inc?`${inc} incapacidad(es)`:''].filter(Boolean).join(' y ')} · $${money(total)}`}</button>`;
  gl('volver').onclick=()=>{gl('cuerpo').onchange=gl('cuerpo').oninput=null;pintarRejilla(l);};
  gl('guardar').onclick=()=>unaVez(gl('guardar'),()=>guardarLote(l,van));
 }
 async function guardarPersona(l,p){
  for(const x of listasImss(p)){
   if(OBRA?.id!==l.obra||USER?.id!==l.usuario)throw Error('Cambió el centro o la sesión');
   const r=await ctrlAplicarRevisadaIMSS(x.c,x.s,x.monto,l.obra);if(r.cambio)throw Error('Cambió el centro o la sesión');if(r.motivo)throw Error('Incapacidad IMSS: '+r.motivo);
   p.aplicadas++;if(!x.repetida)p.importe=cent(p.importe+x.monto-x.antes);
  }
  for(const x of p.partes){
   const w=p.w,n=x.dias.length;
   for(let i=0;i<n;i++){
    if(OBRA?.id!==l.obra||USER?.id!==l.usuario)throw Error('Cambió el centro o la sesión');
    const {fecha,tipo}=x.dias[i],j={trabajador_id:w.id,fecha,clase:'AUSENCIA',clave_idempotencia:crypto.randomUUID(),id_incidencia:tipo==='S'?Number(l.clave_noi):2,concepto:'AUSENCIA'},q=await rpc('PREVISUALIZAR',j);
    // Antes del primer día se vuelve a calcular con los datos de este momento: si alguien cambió algo, no se guarda a ciegas.
    if(!i){const hoy=calcularParte(l,w,x.dias,q);if(hoy.anterior!==x.anterior||!x.manual&&hoy.total!==x.total)throw Error('Cambió la información de esta persona después de calcular el importe. Vuelve a revisarla.');}
    if(x.manual){j.manual_validado=true;j.monto_manual=i===n-1?x.total:cent(x.anterior+(x.total-x.anterior)*(i+1)/n);}
    const ficha={...w,...q.trabajador};Object.assign(j,core.useIncidencias(ficha,j,q,l.catalogo,descuentoFaltasNOI));delete j.resultado;
    if(i===n-1&&cent(j.monto_grupo)!==cent(x.total))throw Error('El importe ya no coincide con el que se revisó. Abre su ficha.');
    j.alertas=alertasDe(ficha,j,q);if(j.alertas.length&&!x.alertas.length)throw Error('Apareció una advertencia que no se había mostrado. Vuelve a revisarla.');
    const final=await rpc('PREVISUALIZAR',j),r=await rpc('GUARDAR',{...j,firma:final.firma,confirmar_importe:true,confirmar_retroactivo:false,forzar:!!j.alertas.length}).catch(e=>trasCorte(w,e,fecha,d=>(d.eventos||[]).find(x=>x.clave_idempotencia===j.clave_idempotencia&&x.estado==='APLICADO'),'el día'));
    if(!r?.id)throw Error('La base no confirmó la falta');
    p.guardados++;l.marcas.delete(w.id+'|'+fecha);
   }
   p.importe=cent(p.importe+x.monto);
  }
 }
 // Quien llega con advertencia no trae palomita: al terminar se nombra a los que no se guardaron, para que no se queden sin capturar.
 const sinPalomita=(l,van,que)=>{const f=(l.personas||[]).filter(p=>!van.includes(p)&&p.dias.length);return f.length?`<div class="flt-av"><b>No se guard${f.length===1?'ó':'aron'}:</b> ${f.map(p=>esc(`${fullName(p.w)} #${p.w.no_trab??'—'} (${p.dias.length} día${p.dias.length===1?'':'s'}, ${p.error?'no se pudo calcular':'sin palomita'})`)).join(', ')}. ${que} en la rejilla.</div>`:'';};
 async function guardarLote(l,van){
  if(guardando)return;guardando=true;let hechas=0;for(const p of van){p.guardados=0;p.aplicadas=0;p.importe=0;p.fallo='';}
  gl('pie').innerHTML='';gl('cuerpo').onclick=gl('cuerpo').onchange=gl('cuerpo').oninput=null;
  const avance=()=>{if(loteVivo(l))gl('cuerpo').innerHTML=`<p role="status">Guardando: ${hechas} de ${van.length} persona(s)… No cierres la página.</p>`;};avance();markWrite();
  try{await porTandas(van,3,async p=>{try{await guardarPersona(l,p);}catch(e){p.fallo=e.message;}hechas++;avance();});}finally{guardando=false;}
  const mal=van.filter(p=>p.fallo),dias=van.reduce((s,p)=>s+p.guardados,0),inc=van.reduce((s,p)=>s+p.aplicadas,0),total=cent(van.reduce((s,p)=>s+p.importe,0));
  toast(`${[dias||!inc?`${dias} día(s)`:'',inc?`${inc} incapacidad(es)`:''].filter(Boolean).join(' y ')} registrados en la nómina${mal.length?` · ${mal.length} persona(s) con pendientes`:''}.`,mal.length?'err':'ok');
  // Si la relectura falla (o la anula otra), se intenta una vez más; sin ella no se comparan importes contra una lista vieja.
  let leida=true;if(OBRA?.id===l.obra){leida=await loadObraData(l.obra);if(leida===false&&OBRA?.id===l.obra)leida=await loadObraData(l.obra);}
  const visto=leida===false?new Map():await comprobarLote(l,van);if(!loteVivo(l))return;
  const hechasBien=van.filter(p=>p.guardados||p.aplicadas),duda=hechasBien.filter(p=>!p.fallo&&visto.get(p)!==true);
  gl('cuerpo').innerHTML=`<div class="flt-av" ${hechasBien.length?'style="background:var(--green-bg);border-color:var(--green)"':''}><b>Se guardaron ${[dias||!inc?`${dias} día(s) de ${van.filter(p=>p.guardados).length} persona(s)`:'',inc?`${inc} incapacidad(es)`:''].filter(Boolean).join(' y ')}.</b>${mal.length?'':` Descuento total: $${money(total)}.`}${hechasBien.length&&!duda.length&&!mal.length?' Se volvió a leer la nómina y coincide con lo que confirmaste.':''}</div>${duda.length?`<div class="flt-av"><b>Falta comprobar en la nómina:</b> ${duda.map(p=>esc(`${fullName(p.w)}: ${visto.get(p)||'no se pudo volver a leer'}`)).join(' · ')}. Vuelve a la rejilla para ver cómo quedó.</div>`:''}${mal.length?`<div class="flt-av rojo"><b>Con pendientes:</b>${mal.map(p=>`<div style="margin-top:6px"><b>${esc(fullName(p.w))}</b> · se guardaron ${p.guardados} de ${p.dias.length} día(s): ${esc(p.fallo)}</div>`).join('')}</div>`:''}${sinPalomita(l,van,'Sus días siguen marcados')}
   <div class="flt-caja"><table class="flt-t"><thead><tr><th>Trabajador</th><th>Aplicado</th><th>Importe</th><th>En la nómina</th></tr></thead><tbody>${van.map(p=>`<tr><td>${esc(fullName(p.w))}</td><td style="white-space:normal">${[p.dias.length?`${p.guardados} de ${p.dias.length} día(s)`:'',listasImss(p).length?`${p.aplicadas} de ${listasImss(p).length} incapacidad(es)`:''].filter(Boolean).join('<br>')}</td><td>${p.fallo?'Revisar en su ficha':'$'+money(p.importe)}</td><td>${p.fallo?'Con pendientes':visto.get(p)===true?'✓ Comprobado':'Por comprobar'}</td></tr>`).join('')}</tbody></table></div>`;
  const periodo=van.find(p=>p.guardados)?.partes[0]?.q?.destino||van.filter(p=>p.aplicadas).map(p=>listasImss(p)[0].previa)[0],excel=(dias||inc)&&periodo&&typeof navBoton==='function'&&navBoton(EXCEL_NOI);
  gl('pie').innerHTML=`<button class="btn" id="flt-otra">← Volver a la rejilla</button>${excel?'<button class="btn" id="flt-excel">Excel de faltas para NOI</button>':''}<button class="btn dark" onclick="closeModal()">Listo</button>`;gl('otra').onclick=()=>{l.solo=false;abrirLote({desde:l.desde});};
  if(excel)gl('excel').onclick=()=>excelFaltas(l.obra,periodo);
 }
 /* Lo aplicado se vuelve a leer: los días en el calendario y el descuento que usa la proyección, con el importe confirmado. */
 async function comprobarLote(l,van){
  const r=new Map(),hechas=van.filter(p=>!p.fallo);if(!hechas.length||OBRA?.id!==l.obra)return r;
  let ev=null;try{ev=await fetchAllRows(()=>sb.from('incidencias_empleados').select('id,empleado_id,fecha_aplicacion').eq('obra_id',l.obra).eq('clase','AUSENCIA').eq('estado','APLICADO').gte('fecha_aplicacion',l.dias[0]).lte('fecha_aplicacion',l.dias[l.dias.length-1]));}catch(e){}
  if(!ev||ev.error||!Array.isArray(ev.data))return r;
  const dias=new Set(ev.data.map(e=>e.empleado_id+'|'+e.fecha_aplicacion)),de=(p,per,cual)=>cent(DESC.filter(d=>d.trabajador_id===p.w.id&&d.activo&&!d.recurrente&&cual(d.ajustes_semana||{})&&mismoPeriodo(d.ajustes_semana._periodo_nomina||{},per)).reduce((s,d)=>s+Number(d.monto),0));
  for(const p of hechas){
   const faltan=p.dias.filter(d=>!dias.has(p.w.id+'|'+d.fecha)),mal=[...p.partes.map(x=>[x.q.destino,x.total,a=>a._grupo_calendario]),...listasImss(p).map(x=>[x.previa,x.monto,a=>a._imss_certificados])].find(([per,monto,cual])=>de(p,per,cual)!==cent(monto));
   r.set(p,faltan.length?`no aparece ${diasTexto(faltan)}`:mal?`el descuento es de $${money(de(p,mal[0],mal[2]))} y confirmaste $${money(mal[1])}`:true);
  }
  return r;
 }
 const EXCEL_NOI='Faltas y vacaciones para NOI';
 /* Abre el Excel de faltas en la misma nómina en que se acaban de guardar; esa ventana abre por sí sola en la de hoy. */
 async function excelFaltas(obra,periodo){
  await navIrA(EXCEL_NOI);
  for(let i=0;i<150;i++){
   const s=document.getElementById('fnoi-semana'),st=window.PLATINUM_FALTAS_NOI?._estado?.();if(!s||st?.obra?.id!==obra)return;
   if(!s.disabled&&st.semanas?.length){const n=st.semanas.find(x=>x.desde===periodo.desde&&x.hasta===periodo.hasta)||st.semanas.find(x=>x.periodicidad!=='QUINCENAL'&&Number(x.clave)===Number(periodo.semana));if(n&&n.id!==st.semana?.id){s.value=n.id;s.dispatchEvent(new Event('change',{bubbles:true}));}return;}
   await new Promise(r=>setTimeout(r,100));
  }
 }
 /* ---------- Horas extra de la semana (2026-12-29) ----------
    La misma rejilla, con horas en vez de marcas. El servidor reparte dobles y triples con todo lo que la persona lleva en la
    semana: los días de una misma persona se calculan juntos y se guardan uno tras otro en orden de fecha, cada uno con la vista
    previa, la firma y las validaciones de la captura individual (96). */
 const jornada=()=>window.PLATINUM_JORNADA,hayHoras=()=>!!(jornada()&&window.PLATINUM_JORNADA_UI);
 const rpcHoras=async(a,j)=>{const r=await sb.rpc('control_jornada',{p_accion:a,p_datos:j});if(r.error)throw Object.assign(Error(textoError(r.error)),{corte:!!globalThis.sinRespuesta?.(r.error)});return r.data;};
 // «2», «1.5», «1,5» o «1:30» → minutos. Vacío o cero: null. Lo que no se entiende o no da minutos exactos: NaN.
 const minutosDe=v=>{const t=String(v??'').trim().replace(',','.');if(!t||/^0*[.:]?0*$/.test(t)&&t!=='.'&&t!==':')return null;const h=/^(\d{1,2}):([0-5]\d)$/.exec(t),m=h?Number(h[1])*60+Number(h[2]):/^(\d{1,2}(\.\d{0,2})?|\.\d{1,2})$/.test(t)?Math.round(Number(t)*6000)/100:NaN;return Number.isInteger(m)&&m<=1440?m:NaN;};
 const horasDe=m=>m%60?`${Math.floor(m/60)}:${String(m%60).padStart(2,'0')}`:String(m/60),sinClave=t=>String(t).replace(/ \((?:LFT_[A-Z0-9_]+)\)/g,'');
 const totalHoras=(l,id)=>{const m=l.dias.reduce((s,f)=>s+(l.extras.get(id+'|'+f)?.minutos||0)+(minutosDe(l.horas.get(id+'|'+f))||0),0);return m?`<b>${horasDe(m)}</b>`:'';};
 // Por qué un día no admite horas aquí; null si se puede escribir.
 function impideHoras(l,k,f){
  const ya=l.extras.get(k),fijo=l.fijos.get(k),marca=l.marcas.get(k);
  if(ya)return {letra:ya.descanso?'D':horasDe(ya.minutos),texto:ya.descanso?'Descanso laborado ya registrado. Para agregar horas, abre su ficha':`Ya registradas: ${horasDe(ya.minutos)} h extra, $${money(ya.bruto)}. Se corrigen en su ficha`};
  if(fijo)return fijo.texto==='Día sin labores en este centro'?{...fijo,texto:'Día sin labores en este centro. Si lo trabajó, captúralo en su ficha como descanso laborado'}:fijo;
  if(marca)return {letra:marca,texto:marca==='F'?'Tiene una falta marcada sin guardar':'Tiene un permiso sin goce por guardar'};
  if(l.permisos.has(k))return {letra:'S',texto:'Permiso sin goce registrado'};
  return f>today()?{letra:'',texto:'Ese día todavía no llega'}:null;
 }
 function prepararHoras(l,eventos){
  l.extras.clear();for(const e of eventos){if(ajeno(l,e.trabajador_id,e.fecha_trabajada))continue;const k=e.trabajador_id+'|'+e.fecha_trabajada,x=l.extras.get(k)||{minutos:0,bruto:0,descanso:false,claves:[]};x.claves.push(e.clave_idempotencia);if(e.tipo==='HORAS_EXTRA')x.minutos+=Number(e.calculo?.minutos)||0;else x.descanso=true;x.bruto=cent(x.bruto+Number(e.bruto));l.extras.set(k,x);}
  const enL=new Map(l.gente.map(w=>[w.id,w]));l.origen.quitadas=[];
  for(const k of [...l.horas.keys()]){const [id,f]=k.split('|'),w=enL.get(id);if(w&&!impideHoras(l,k,f))continue;// Lo propio que sí quedó tras un corte ya se ve en gris; lo de otra persona se dice.
   if(w&&!l.extras.get(k)?.claves.includes(l.claves.get(k)?.clave))l.origen.quitadas.push(`${fullName(w)}, ${DIA[diaDe(f)].toLowerCase()} ${Number(f.slice(-2))}`);l.horas.delete(k);l.claves.delete(k);}
 }
 const celdaHoras=(l,w,f,edita)=>{
  const k=w.id+'|'+f,no=impideHoras(l,k,f),t=l.horas.get(k)||'',mal=Number.isNaN(minutosDe(t)),quien=`${fullName(w)}, ${DIA[diaDe(f)]} ${Number(f.slice(-2))}`;
  return no?`<td><button type="button" class="flt-c" disabled title="${esc(no.texto)}" aria-label="${esc(quien+': '+no.texto)}">${esc(no.letra)}</button></td>`
   :`<td><input class="flt-h ${mal?'mal':''}" data-k="${esc(k)}" value="${esc(t)}" inputmode="decimal" autocomplete="off" maxlength="5" ${edita?'':'disabled'} aria-invalid="${mal}" aria-label="${esc(quien+': horas extra')}"></td>`;
 };
 function anotarHoras(l,c){
  const k=c.dataset.k,t=c.value.trim(),mal=Number.isNaN(minutosDe(t));if(t)l.horas.set(k,t);else l.horas.delete(k);
  c.classList.toggle('mal',mal);c.setAttribute('aria-invalid',String(mal));const id=k.split('|')[0],n=[...gl('cuerpo').querySelectorAll('[data-total]')].find(x=>x.dataset.total===id);if(n)n.innerHTML=totalHoras(l,id);pieHoras(l,true);
 }
 // Enter y las flechas recorren la rejilla como una hoja de cálculo.
 function moverHoras(e){
  const c=e.target.closest?.('.flt-h');if(!c||e.ctrlKey||e.metaKey||e.altKey)return;const todas=[...gl('cuerpo').querySelectorAll('.flt-h:not([disabled])')],[,f]=c.dataset.k.split('|'),largo=c.value.length;let n=null;
  if(e.key==='Enter'||e.key==='ArrowDown'||e.key==='ArrowUp'){const col=todas.filter(x=>x.dataset.k.endsWith('|'+f));n=col[col.indexOf(c)+(e.key==='ArrowUp'||e.key==='Enter'&&e.shiftKey?-1:1)];}
  else if(e.key==='ArrowRight'&&c.selectionEnd===largo||e.key==='ArrowLeft'&&c.selectionStart===0){const v=todas[todas.indexOf(c)+(e.key==='ArrowRight'?1:-1)];if(v?.closest('tr')===c.closest('tr'))n=v;}
  else return;
  e.preventDefault();if(n){n.focus();n.select?.();n.scrollIntoView?.({block:'nearest',inline:'nearest'});}
 }
 function pieHoras(l,edita){
  const bien=[...l.horas].filter(([,t])=>minutosDe(t)>0),mal=[...l.horas.values()].filter(t=>Number.isNaN(minutosDe(t))).length,p=new Set(bien.map(([k])=>k.split('|')[0])).size;
  gl('pie').innerHTML=`<button class="btn" onclick="closeModal()">Cerrar</button>${edita&&l.horas.size?'<button class="btn" id="flt-limpiar">Quitar horas</button>':''}${edita?`<button class="btn dark" id="flt-revisar" ${bien.length&&!mal?'':'disabled'}>${mal?`Corrige ${mal===1?'la casilla':'las '+mal+' casillas'} en rojo`:bien.length?`Ver importes: ${bien.length} día(s) de ${p} persona(s)`:'Escribe las horas de al menos un día'}</button>`:''}`;
  if(gl('limpiar'))gl('limpiar').onclick=()=>{if(!confirm(`¿Quitar las horas de ${l.horas.size} día(s) que no se han guardado?`))return;l.horas.clear();l.claves.clear();pintarRejilla(l);};
  if(gl('revisar'))gl('revisar').onclick=()=>revisarHoras(l).catch(e=>toast(e.message,'err'));
 }
 const dejarRejilla=()=>{gl('pie').innerHTML='<button class="btn" onclick="closeModal()">Cerrar</button>';gl('cuerpo').onclick=gl('cuerpo').oninput=gl('cuerpo').onchange=gl('cuerpo').onkeydown=null;};
 const diaCorto=f=>`${DIA[diaDe(f)].toLowerCase()} ${Number(f.slice(-2))}`;
 async function revisarHoras(l){
  const por=new Map();for(const [k,t] of l.horas){const m=minutosDe(t);if(!(m>0))continue;const [id,fecha]=k.split('|');if(!por.has(id))por.set(id,[]);
   // La clave es del día y sus horas: repetir el guardado tras un corte no crea otra captura.
   const c=l.claves.get(k);if(c?.minutos!==m)l.claves.set(k,{minutos:m,clave:crypto.randomUUID()});por.get(id).push({k,fecha,minutos:m,clave:l.claves.get(k).clave,estado:'',nota:''});}
  const personas=l.gente.filter(w=>por.has(w.id)).map(w=>({w,dias:por.get(w.id).sort((a,b)=>a.fecha.localeCompare(b.fecha)),error:'',avisos:[],recalcula:[],bruto:0,incluir:true}));let listas=0;l.general=new Set();l.generalOk=false;
  dejarRejilla();const avance=()=>{if(loteVivo(l))gl('cuerpo').innerHTML=`<p role="status">Calculando importes: ${listas} de ${personas.length} persona(s)…</p>`;};avance();
  // Los valores fiscales se leen al entrar: si se capturaron o corrigieron después, aquí faltaría el salario mínimo que el servidor ya tiene.
  if(typeof cargarValoresFiscales==='function')await cargarValoresFiscales();
  await porTandas(personas,4,async p=>{try{await calcularHoras(l,p);}catch(e){p.error=e.message;}p.incluir=!p.error&&!p.avisos.length;listas++;avance();});
  if(!loteVivo(l))return;l.personas=personas;pintarHoras(l);
 }
 const datosHoras=(p,d)=>({trabajador_id:p.w.id,fecha:d.fecha,tipo:'HORAS_EXTRA',captura:{minutos:d.minutos},clave_idempotencia:d.clave});
 async function calcularHoras(l,p){
  const lunesDe=f=>sumarDias(f,-((diaDe(f)+6)%7)),desde=lunesDe(p.dias[0].fecha),hasta=sumarDias(lunesDe(p.dias[p.dias.length-1].fecha),6),C=jornada();
  const vivas=((await rpcHoras('LISTAR',{trabajador_id:p.w.id,desde,hasta})).eventos||[]).filter(e=>e.estado==='APLICADO');
  for(const d of p.dias){
   if(vivas.some(e=>e.fecha_trabajada===d.fecha))throw Error(`El ${diaCorto(d.fecha)} ya tiene horas extra o descanso laborado registrado. Revísalo en su ficha.`);
   const q=d.q=await rpcHoras('PREVIA',datosHoras(p,d));
   if(q.retroactivo)throw Error(`La nómina del ${diaCorto(d.fecha)} ya está cerrada. Captura el ajuste desde su ficha.`);
   if(q.conflictos.length)throw Error(`${diaCorto(d.fecha)}: ${q.conflictos.map(c=>c.texto).join(' ')} Resuélvelo en su ficha.`);
  }
  const previas=vivas.map(e=>({id:e.id,tipo:e.tipo,fecha:e.fecha_trabajada,fecha_pago:e.fecha_pago,orden:e.created_at,captura:e.captura,congelado:e.protegido?e.calculo:null}));
  const nueva=d=>({id:d.clave,tipo:'HORAS_EXTRA',fecha:d.fecha,fecha_pago:d.q.fecha_pago,orden:'9999-12-31',captura:d.q.captura,congelado:null}),dela=lun=>x=>lunesDe(x.fecha)===lun;
  for(const lun of new Set(p.dias.map(d=>lunesDe(d.fecha)))){
   const antes=previas.filter(dela(lun)),suyos=p.dias.filter(dela(lun));
   // Un día solo tiene que dar lo mismo aquí que en el servidor; si no, hay algo de su semana que desde aquí no se ve.
   for(const d of suyos)if(cent(C.calcularSemana([...antes,nueva(d)]).totales.bruto)!==cent(d.q.totales.bruto))throw Error('No se pudo comprobar lo que ya lleva en la semana. Captura sus horas desde su ficha.');
   const juntos=new Map(C.calcularSemana([...antes,...suyos.map(nueva)]).eventos.map(e=>[e.id,e]));
   for(const d of suyos)d.previsto=juntos.get(d.clave);
   for(const e of vivas.filter(e=>!e.protegido&&lunesDe(e.fecha_trabajada)===lun)){const h=juntos.get(e.id);if(h&&cent(h.bruto)!==cent(e.bruto))p.recalcula.push(`${diaCorto(e.fecha_trabajada)} $${money(e.bruto)} → $${money(h.bruto)}`);}
  }
  p.bruto=cent(p.dias.reduce((s,d)=>s+Number(d.previsto.bruto),0));
  for(const d of p.dias){
   for(const a of d.previsto.avisos){if(a.codigo==='JORNADA_SEMANAL')l.general.add(sinClave(a.texto));else p.avisos.push(`${diaCorto(d.fecha)}: ${sinClave(a.texto)}`);}
   for(const m of C.motivosDescanso(d.fecha))p.avisos.push(m.tipo==='DESCANSO_OBLIGATORIO'?`${diaCorto(d.fecha)}: es descanso obligatorio (${m.motivo}). Si trabajó ese día, se paga desde su ficha como «Descanso obligatorio laborado»; aquí sólo se pagan horas extra.`:`${diaCorto(d.fecha)}: el domingo suele ser su descanso. Si trabajó su día de descanso, se paga desde su ficha como «Descanso semanal laborado»; aquí sólo se pagan horas extra.`);
  }
 }
 function pintarHoras(l){
  const P=l.personas,suma=(p,k)=>p.dias.reduce((s,d)=>s+(Number(d.previsto?.[k])||0),0),per=p=>[...new Set(p.dias.map(d=>`${fmtD(d.q.destino.desde)} al ${fmtD(d.q.destino.hasta)}`))];
  gl('cuerpo').innerHTML=`<p style="margin:0 0 10px">Horas extra de la ${semanaTexto(l,P)}, en importe bruto; el ISR se calcula en la prenómina. Quita la palomita a quien no deba guardarse.</p>
   ${l.general.size?`<div class="flt-av"><b>Para todos:</b> ${[...l.general].map(esc).join('<br>')}<label style="display:flex;gap:7px;align-items:center;margin:8px 0 0;text-transform:none;letter-spacing:0"><input type="checkbox" id="flt-general" style="width:auto" ${l.generalOk?'checked':''}> Ya lo revisé y confirmo para todas las personas marcadas</label></div>`:''}
   <div class="flt-caja">${P.map((p,i)=>`<div class="flt-p" data-i="${i}"><input type="checkbox" style="width:auto;margin-top:3px" data-flt="incluir" aria-label="Incluir a ${esc(fullName(p.w))}" ${p.incluir?'checked':''} ${p.error?'disabled':''}><span><b>${esc(fullName(p.w))}</b> <span class="fhint">#${esc(p.w.no_trab??'—')}</span><br><span class="fhint">${p.dias.map(d=>esc(`${diaCorto(d.fecha)}: ${horasDe(d.minutos)} h${d.previsto&&p.dias.length>1?' $'+money(d.previsto.bruto):''}`)).join(' · ')}</span></span><span class="flt-m">${p.error?'No se guarda':'$'+money(p.bruto)}</span>
    <div class="flt-d">${p.error?`<div class="flt-av rojo" style="margin:4px 0">${esc(p.error)} <button class="btn" data-flt="ficha">Abrir ficha</button></div>`:`${horasDe(suma(p,'minutos_dobles'))} h dobles${suma(p,'minutos_triples')?` y ${horasDe(suma(p,'minutos_triples'))} h triples`:''} · exento $${money(suma(p,'exento'))} · gravado $${money(suma(p,'gravado'))} · jornada ${esc(String(p.dias[0].previsto.jornada).toLowerCase())} de ${esc(p.dias[0].previsto.horas_jornada)} h${p.w.periodo_pago==='QUINCENAL'||per(p).length>1||suNomina(l.suyo.get(p.w.id),l.desde,l.hasta)?` · nómina del ${esc(per(p).join(' y del '))}`:''}${p.recalcula.length?`<div class="flt-av" style="margin:4px 0">Con estas horas cambia lo que ya tenía registrado: ${p.recalcula.map(esc).join(' · ')}.</div>`:''}${p.avisos.length?p.avisos.map(t=>`<div class="flt-av" style="margin:4px 0">${esc(t)}</div>`).join('')+'<b>Si marcas la palomita, confirmas que ya revisaste esta advertencia.</b> <button class="btn" data-flt="ficha">Abrir ficha</button>':''}`}</div></div>`).join('')}</div>`;
  gl('cuerpo').onchange=e=>{if(e.target.id==='flt-general')l.generalOk=e.target.checked;const c=e.target.closest('[data-flt="incluir"]');if(c)P[Number(c.closest('.flt-p').dataset.i)].incluir=c.checked;pieRevisionHoras(l);};
  gl('cuerpo').onclick=e=>{if(e.target.closest('[data-flt="ficha"]'))openDetail(P[Number(e.target.closest('.flt-p').dataset.i)].w.id,undefined,{seccion:'incidencias'});};
  pieRevisionHoras(l);
 }
 function pieRevisionHoras(l){
  const van=l.personas.filter(p=>p.incluir&&!p.error),dias=van.reduce((s,p)=>s+p.dias.length,0),falta=l.general.size&&!l.generalOk;
  gl('pie').innerHTML=`<button class="btn" id="flt-volver">← Volver a la rejilla</button><button class="btn dark" id="flt-guardar" ${van.length&&!falta?'':'disabled'}>${!van.length?'Nadie seleccionado':falta?'Confirma la advertencia de arriba':`Guardar ${dias} día(s) de ${van.length} persona(s) · $${money(van.reduce((s,p)=>s+p.bruto,0))} brutos`}</button>`;
  gl('volver').onclick=()=>{gl('cuerpo').onchange=null;pintarRejilla(l);};
  gl('guardar').onclick=()=>unaVez(gl('guardar'),()=>guardarHoras(l,van));
 }
 async function guardarHorasDe(l,p){
  for(const d of p.dias){
   try{
    if(OBRA?.id!==l.obra||USER?.id!==l.usuario)throw Error('Cambió el centro o la sesión');
    const j=datosHoras(p,d),q=await rpcHoras('PREVIA',j),e=q.evento;
    if(q.retroactivo||q.conflictos.length||cent(e.bruto)!==cent(d.previsto.bruto)||cent(e.exento)!==cent(d.previsto.exento)||e.avisos.some(a=>!d.previsto.avisos.some(b=>b.codigo===a.codigo)))throw Error('Cambió la información de esta persona después de calcular el importe. Vuelve a revisarla.');
    await confirmarHoras(p,d,{...j,firma:q.firma,confirmar_avisos:!!e.avisos.length,confirmar_retroactivo:false});
    d.estado='ok';l.horas.delete(d.k);l.claves.delete(d.k);
   }catch(e){
    d.estado=e.duda?'duda':'mal';d.nota=e.message;
    // Lo que sigue se calculó contando con este día: no se guarda hasta volver a revisarlo.
    for(const x of p.dias)if(!x.estado){x.estado='mal';x.nota='No se guardó: primero hay que resolver el día anterior.';}
    return;
   }
  }
 }
 async function confirmarHoras(p,d,datos){
  for(let vez=1;;vez++){
   try{return await rpcHoras('CONFIRMAR',datos);}catch(e){
    if(!e.corte)throw e;let v;
    try{v=await rpcHoras('LISTAR',{trabajador_id:p.w.id,desde:d.fecha,hasta:d.fecha});}catch(x){throw Object.assign(Error('Se cortó la conexión y no sabemos si quedó guardado. Cuando regrese, vuelve a la rejilla: ahí se ve lo que sí quedó.'),{duda:true});}
    const ya=(v.eventos||[]).find(x=>x.clave_idempotencia===d.clave&&x.estado==='APLICADO');if(ya)return ya;
    if(vez>1)throw Error('No se guardó porque se cortó la conexión. Sus horas siguen en la rejilla.');
   }
  }
 }
 async function guardarHoras(l,van){
  if(guardando)return;guardando=true;let hechas=0;for(const p of van)for(const d of p.dias){d.estado='';d.nota='';}
  dejarRejilla();gl('pie').innerHTML='';const avance=()=>{if(loteVivo(l))gl('cuerpo').innerHTML=`<p role="status">Guardando: ${hechas} de ${van.length} persona(s)… No cierres la página.</p>`;};avance();markWrite();
  try{await porTandas(van,3,async p=>{await guardarHorasDe(l,p);hechas++;avance();});}finally{guardando=false;}
  const todos=van.flatMap(p=>p.dias.map(d=>({p,d}))),bien=todos.filter(x=>x.d.estado==='ok'),mal=todos.filter(x=>x.d.estado==='mal').length,duda=todos.length-bien.length-mal,total=cent(bien.reduce((s,x)=>s+Number(x.d.previsto.bruto),0));
  toast(`${bien.length} día(s) de horas extra registrados${mal?` · ${mal} sin guardar`:''}${duda?` · ${duda} por comprobar`:''}.`,mal||duda?'err':'ok');if(!loteVivo(l))return;
  gl('cuerpo').innerHTML=`<div class="flt-av ${bien.length?'':'rojo'}" ${bien.length?'style="background:var(--green-bg);border-color:var(--green)"':''}><b>${bien.length?`Se guardaron ${bien.length} día(s) de ${new Set(bien.map(x=>x.p)).size} persona(s): $${money(total)} brutos.`:duda?'':'No se guardó ningún día.'}</b>${bien.length?' Ya aparecen en la proyección de nómina.':''}${mal&&(bien.length||duda)?` <b>${mal} día(s) no se guardaron</b>; el motivo está en su renglón.`:''}${duda?` <b>${duda} día(s) por comprobar:</b> se cortó la conexión antes de saber si quedaron guardados.`:''}</div>${sinPalomita(l,van,'Sus horas siguen')}
   <div class="flt-caja"><table class="flt-t"><thead><tr><th>Trabajador</th><th>Día</th><th style="text-align:left">Resultado</th></tr></thead><tbody>${todos.map(({p,d})=>`<tr><td>${esc(fullName(p.w))} <span class="fhint">#${esc(p.w.no_trab??'—')}</span></td><td>${esc(diaCorto(d.fecha))}<br>${horasDe(d.minutos)} h</td><td style="white-space:normal;text-align:left">${d.estado==='ok'?`Guardado · $${money(d.previsto.bruto)}`:`<b style="color:var(--red)">${esc(d.nota)}</b>`}</td></tr>`).join('')}</tbody></table></div>`;
  gl('pie').innerHTML='<button class="btn" id="flt-otra">← Volver a la rejilla</button><button class="btn dark" onclick="closeModal()">Listo</button>';gl('otra').onclick=()=>abrirLote({desde:l.desde,modo:'HORAS'});
 }
 async function releerMovimiento(s){
  await Promise.allSettled([window.PLATINUM_DATOS?.revalidarDescuentos(s.id),contexto()&&estado===s?montar(s.id,s.mes):null]);
 }
 function aplicarEvento(s,p){
  const q=p.new?.id?p.new:null,id=q?.id||p.old?.id;
  if(!id)return;
  const i=s.datos.eventos.findIndex(e=>e.id===id),prev=s.datos.eventos[i];
  if(q&&(q.empleado_id!==s.id||q.obra_id!==s.obra))return;
  if(q&&prev&&Number(prev.version)>Number(q.version))return;
  const rango=core.celdasMes(s.mes),visible=q&&q.fecha_aplicacion>=rango.desde&&q.fecha_aplicacion<=rango.hasta;
  if(i>=0)s.datos.eventos=s.datos.eventos.filter(e=>e.id!==id);
  if(visible&&p.eventType!=='DELETE')s.datos.eventos.push({...prev,...q});
  if(q?.clave_idempotencia)s.pendientes.delete(q.clave_idempotencia);
 }
 function eventoEnVivo(p){if(!contexto())return;const s=estado;if(p.new?.empleado_id&&p.new.empleado_id!==s.id)return;
  if(!s.datos){s.cambios.push(p);return;}aplicarEvento(s,p);dibujar();
 }
 window.PLATINUM_CALENDARIO=Object.freeze({montar,elegir,faltasSemana,retirarAnterior,eventoEnVivo});
})();
