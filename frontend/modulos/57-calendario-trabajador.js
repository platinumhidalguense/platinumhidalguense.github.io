/* Ficha/calendario → RPC transaccional → contratos de descuentos existentes. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??'');
 let estado=null,secuencia=0,guardando=false;const core=window.PLATINUM_CALENDARIO_CORE;
 const el=id=>document.getElementById('cal-'+id),rpc=async(a,j)=>{const r=await sb.rpc('control_calendario_trabajador',{p_accion:a,p_datos:j});if(r.error)throw Error(textoError(r.error));return r.data;};
 const contexto=()=>estado&&OBRA?.id===estado.obra&&!!document.getElementById('cal-contenido')&&USER?.id===estado.usuario;
 /* Faltas agrupadas (2026-11-19): el descuento de la semana es uno solo (neto sin faltas menos neto con
    faltas; el ISR se calcula una vez). Se muestra por partes iguales por día; el registro por orden de
    captura se conserva como auditoría en el título. */
 const montoEvento=e=>{const d=e.clase==='AUSENCIA'&&e.descuento_id&&!e.retroactivo?(typeof DESC!=='undefined'&&Array.isArray(DESC)?DESC:[]).find(x=>x.id===e.descuento_id&&x.activo):null,m=d?.ajustes_semana?._calculo_incidencia,n=m&&m.modo==='AUTOMATICO'?Number(m.faltas):0;
  if(!(n>1)||!Number.isInteger(n))return `$${money(e.monto_valor)}`;const total=Math.round(Number(d.monto)*100),dia=Math.floor(total/n),resto=total-dia*n;
  return `<span title="Registro por orden de captura: $${money(e.monto_valor)}">$${money(dia/100)} por día${resto?' (+$'+money(resto/100)+' de redondeo en el total)':''} · total semanal $${money(total/100)} por ${n} faltas</span>`;};
 async function montar(id,mes){const w=WORKERS.find(w=>w.id===id),host=document.getElementById('cal-contenido');if(!w||!host)return;const seq=++secuencia;estado={id,obra:OBRA.id,usuario:USER.id,mes:mes||today().slice(0,7),w,pendientes:new Map(),cambios:[]};host.textContent='Consultando calendario…';try{const r=core.celdasMes(estado.mes),d=await rpc('LISTAR',{trabajador_id:id,desde:r.desde,hasta:r.hasta});if(seq!==secuencia||!contexto())return;estado.datos=d;if(window.PLATINUM_JORNADA_UI){await window.PLATINUM_JORNADA_UI.cargar(estado,r);if(seq!==secuencia||!contexto())return;}for(const p of estado.cambios)aplicarEvento(estado,p);estado.cambios=[];dibujar();}catch(e){if(seq===secuencia&&contexto())host.textContent='No se cargó el calendario: '+e.message;}}
 // Vacaciones, permisos e incapacidades ya registrados: se ven aquí para no capturarlos como falta.
 const ausenciasDe=(id,f)=>(typeof VAC!=='undefined'&&Array.isArray(VAC)?VAC:[]).filter(v=>v.trabajador_id===id&&v.activo&&!vacEsAjuste(v)&&String(v.fecha_inicio).slice(0,10)<=f&&String(v.fecha_fin).slice(0,10)>=f);
 function dibujar(){if(!contexto())return;const s=estado,r=core.celdasMes(s.mes),eventos=s.datos.eventos.filter(e=>e.estado==='APLICADO').concat([...s.pendientes.values()]);el('contenido').innerHTML=`<style>.cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.cal-dia{min-height:65px;border:1px solid var(--border);background:var(--card);color:var(--txt);border-radius:7px;padding:7px;text-align:left;cursor:pointer}.cal-dia small{display:block;font-size:10px;color:var(--mut)}.cal-dia:focus{outline:2px solid var(--blue)}.cal-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0}.cal-aviso{padding:10px;background:var(--amber-bg);border:1px solid var(--amber);border-radius:7px;margin:8px 0}.cal-rojo{background:var(--red-bg);border-color:var(--red)}.cal-scroll{max-height:230px;overflow:auto}</style><div class="cal-toolbar"><b style="flex:1">Calendario de nómina</b><button class="btn" data-cal="anterior" aria-label="Mes anterior">‹</button><input type="month" id="cal-mes" aria-label="Mes del calendario" value="${esc(s.mes)}"><button class="btn" data-cal="siguiente" aria-label="Mes siguiente">›</button>${puedeEditarTrabajador()?'<button class="btn" data-cal="prestamo">Nuevo préstamo</button>':''}</div><div class="cal-grid" role="group" aria-label="Calendario mensual">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(x=>`<b>${x}</b>`).join('')}${r.celdas.map(f=>{const es=eventos.filter(e=>e.fecha_aplicacion===f),cert=(s.datos.certificados||[]).filter(c=>c.desde<=f&&c.hasta>=f);return f?`<button class="cal-dia" data-cal="dia" data-fecha="${f}" aria-label="${f}: ${es.length} movimientos"><b>${Number(f.slice(-2))}</b>${es.slice(0,2).map(e=>`<small>${esc(textoEstado(e.clase))} ${e._pendiente_visual?'· Guardando…':e.retroactivo?'↪ ajuste':''}</small>`).join('')}${cert.length?'<small>Certificado IMSS</small>':''}${f?ausenciasDe(s.id,f).map(v=>`<small>${esc(textoEstado(v.tipo))}</small>`).join(''):''}${window.PLATINUM_JORNADA_UI?window.PLATINUM_JORNADA_UI.celda(s,f):''}${es.length>2?`<small>+${es.length-2}</small>`:''}</button>`:'<span></span>';}).join('')}</div><p class="fhint">Fecha del hecho y periodo de aplicación se conservan separados. Los certificados IMSS mantienen su expediente y pagadores; <button class="btn" data-cal="imss">Ver certificados y ST7</button></p>${window.PLATINUM_JORNADA_UI?window.PLATINUM_JORNADA_UI.lista(s):''}<div class="cal-scroll">${eventos.map(e=>`<div class="kv"><b>${esc(fechaClara(e.fecha_aplicacion))} · ${esc(textoEstado(e.clase))}</b><span>${montoEvento(e)} · aplicada en ${esc(rotulo(e.semana_aplicacion))}${e._pendiente_visual?' · Guardando…':e.retroactivo?' · ajuste anterior':''}${puedeEditarTrabajador()&&!e._pendiente_visual?` <button class="btn" data-cal="anular" data-id="${e.id}">Retirar captura</button>`:''}${e.clase==='AUSENCIA'&&puedeEditarTrabajador()&&!e._pendiente_visual&&window.PLATINUM_FORMATOS_RH?` <button class="btn" data-cal="acta" data-fecha="${e.fecha_aplicacion}">Levantar acta</button>`:''}</span></div>`).join('')||'<p class="fhint">Sin movimientos nuevos de calendario en este mes.</p>'}</div><details><summary>Incidencias anteriores del periodo · fuente conservada</summary>${(s.datos.anteriores||[]).map(d=>`<p>${esc(d.semana)} · ${esc(d.tipo)} · $${money(d.monto)} · ${esc(d.motivo)} ${d.imss?'(Calendario IMSS)':puedeEditarTrabajador()?`<button class="btn" data-cal="anterior-retirar" data-id="${d.id}">Retirar del periodo abierto</button>`:''}</p>`).join('')||'<p>Sin incidencias anteriores activas.</p>'}</details><details><summary>Préstamos · saldo y cuotas reservadas</summary>${(s.datos.prestamos||[]).map(p=>`<p>Alta ${esc(fechaClara(p.fecha))} · inicial $${money(p.monto_inicial)} · saldo $${money(p.saldo)} · reservado $${money(p.reservado)} · sin intereses</p>`).join('')||'<p>Sin préstamos capturados aquí.</p>'}</details>`;
 el('mes').onchange=()=>montar(s.id,el('mes').value);el('contenido').onclick=async e=>{const b=e.target.closest('[data-cal]');if(!b)return;try{const a=b.dataset.cal;if(a==='dia')await capturar(b.dataset.fecha);else if(a==='imss')openFichaIncidentes(s.id);else if(a==='prestamo')nuevoPrestamo();else if(a.startsWith('jornada-'))await window.PLATINUM_JORNADA_UI?.accion(s,a,b.dataset.id,()=>releerMovimiento(s));else if(a==='anular')await anular(b.dataset.id);else if(a==='acta')await window.PLATINUM_FORMATOS_RH.abrir(s.id,'RH-RES-02',{falta:b.dataset.fecha});else if(a==='anterior-retirar')await retirarAnterior(b.dataset.id);else{const d=new Date(s.mes+'-01T12:00Z');d.setUTCMonth(d.getUTCMonth()+(a==='anterior'?-1:1));await montar(s.id,d.toISOString().slice(0,7));}}catch(err){toast(err.message,'err');}};
 }
 /* Advertencias del movimiento contra el neto disponible del periodo: las mismas en la captura individual y en «Faltas de la semana». */
 function alertasDe(w,j,q,percepciones=[]){
  const anterior=DESC;let ds;try{DESC=q.descuentos;ds=retencionesDePeriodo(w,'S'+q.destino.semana);}finally{DESC=anterior;}
  const suma=t=>ds.ds.filter(d=>t.includes(d.tipo)).reduce((a,d)=>a+Number(d.recurrente?retencionAplicadaPeriodo(d,w,'S'+q.destino.semana,perDe(w)).monto:d.monto),0),extra=t=>j.clase==='RETENCION_EXTRA'&&q.descuentos.find(d=>d.id===j.credito_id)?.tipo===t?j.monto:0;
  const dias=Math.round((retFecha(q.destino.hasta)-retFecha(q.destino.desde))/86400000)+1;
  return core.alertasLegales({sd:Number(w.sd),sm:Number(FISC(q.destino.hasta).sm),dias,salarioDisponible:(periodoPago(w)==='QUINCENAL'?Number(w.sal_semanal):sueldoDelPeriodo(w,'S'+q.destino.semana))-suma(['FALTA','INCIDENCIA','OTRO'])-(j.clase==='AUSENCIA'?j.monto:0)+(j.clase==='PERCEPCION'?j.monto:0),infonavit:suma(['INFONAVIT'])+extra('INFONAVIT'),fonacot:suma(['FONACOT'])+extra('FONACOT'),prestamos:suma(['PRESTAMO'])+(j.clase==='ABONO'?j.monto:0),ausencia:j.clase==='AUSENCIA',sbc:j.clase==='PERCEPCION'&&percepciones.find(p=>p.id===j.percepcion_id).aplica_integracion_sbc,extra:0});
 }
 const avisoComplemento=x=>x>1?`<div class="cal-aviso">En un periodo con falta se paga el neto que resulta en NOI. Esta persona tiene $${money(x)} de complemento sobre ese neto y este periodo no lo recibe: ya está incluido en el importe.</div>`:'';
 async function capturar(fecha){if(!puedeEditarTrabajador()){toast('Tu usuario sólo puede consultar.','err');return;}const s=estado;modal2(`<div class="m-head"><h2>${esc(fullName(s.w))} · ${esc(fecha)}</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body"><label>Movimiento</label><select id="cal-clase"><option value="AUSENCIA">Falta o incapacidad</option><option value="RETENCION_EXTRA">Días de retención extra</option><option value="PERCEPCION">Percepción extraordinaria</option><option value="ABONO">Cuota de préstamo</option>${window.PLATINUM_JORNADA_UI?'<optgroup label="Percepciones con cálculo legal"><option value="JORNADA_HORAS_EXTRA">Horas extra</option><option value="JORNADA_DESCANSO_SEMANAL">Descanso semanal laborado</option><option value="JORNADA_DESCANSO_OBLIGATORIO">Descanso obligatorio laborado</option></optgroup>':''}</select><div id="cal-campos"></div><div id="cal-error" role="alert"></div><div id="cal-previa"></div></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cerrar</button><button class="btn dark" id="cal-revisar">Revisar aplicación</button><button class="btn dark" id="cal-guardar" disabled>Guardar</button></div>`,'lg');let propuesta=null,revision=0;const token=crypto.randomUUID();el('clase').dataset.turno=token;const vigente=()=>contexto()&&estado===s&&el('clase')?.dataset.turno===token;
  function campos(){revision++;propuesta=null;el('guardar').disabled=true;el('guardar').textContent='Guardar';el('previa').textContent='';const a=el('clase').value;if(a.startsWith('JORNADA_')&&window.PLATINUM_JORNADA_UI){closeModal2();window.PLATINUM_JORNADA_UI.abrir({w:s.w,fecha,tipo:a.slice(8),alGuardar:()=>releerMovimiento(s)});return;}el('campos').innerHTML=a==='AUSENCIA'?`<label>Tipo NOI (selecciona la clave configurada en su nómina)</label><select id="cal-tipo">${s.datos.catalogo.map(c=>`<option value="${c.id}" ${c.id===2?'selected':''}>${c.id} · ${esc(c.nombre)} · ${c.clase}</option>`).join('')}</select><div class="fhint">Las 19 claves son combinaciones de afectación NOI, no diagnósticos. Las incapacidades se editan desde su certificado y pagadores.</div><button class="btn" id="cal-certificado">Gestionar incapacidad en expediente IMSS</button><details><summary>Combinación NOI con importe validado externamente</summary><label><input id="cal-manual" type="checkbox" style="width:auto"> Importe validado: total de ausencias del periodo abierto, o sólo el ajuste neto si es histórico</label><input id="cal-manual-monto" type="number" min="0" step="0.01" placeholder="Total neto de ausencias del periodo"></details>`:a==='PERCEPCION'?`<label>Concepto</label><select id="cal-percepcion">${s.datos.percepciones.map(p=>`<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select><label>Importe</label><select id="cal-naturaleza"><option value="NETO_DIRECTO">Neto Autorizado · fiscal calculado externamente</option><option value="BRUTO_GRAVABLE">Bruto · antes de impuestos</option></select><label>Monto</label><input type="number" step="0.01" min="0" id="cal-monto"><p class="fhint">Neto no equivale a exento. Revisión de integración SBC según concepto.</p>`:a==='ABONO'?`<label>Préstamo</label><select id="cal-prestamo">${s.datos.prestamos.map(p=>`<option value="${p.id}">${esc(fechaClara(p.fecha))} · saldo $${money(p.saldo)} · reservado $${money(p.reservado)}</option>`).join('')}</select><label>Cuota autorizada</label><input id="cal-monto" type="number" min="0" step="0.01"><p class="fhint">Se reserva; no acredita cobro hasta el pago de nómina aplicado.</p>`:`<label>Crédito activo</label><select id="cal-credito">${(s.datos.creditos||DESC.filter(d=>d.trabajador_id===s.id&&d.activo&&d.recurrente&&['INFONAVIT','FONACOT'].includes(d.tipo))).map(d=>`<option value="${d.id}">${esc(d.tipo)} · ${esc(d.numero_credito||'número pendiente')}</option>`).join('')}</select><label>Días adicionales desde ${esc(fecha)}</label><input id="cal-dias" type="number" min="1" max="31" value="1"><p class="fhint">También se pueden sumar días desde la ficha, en «Días/importe» de la retención. Usa sólo uno de los dos: los mismos días no se aceptan dos veces.</p>`;if(el('certificado'))el('certificado').onclick=()=>{closeModal2();openFichaIncidentes(s.id);};}
  el('clase').onchange=campos;campos();el('campos').addEventListener('input',()=>{revision++;propuesta=null;el('guardar').disabled=true;el('previa').textContent='';});
  el('revisar').onclick=async()=>{const rev=++revision;try{if(!vigente())throw Error('Cambió la ficha; vuelve a abrir la captura');const j={trabajador_id:s.id,fecha,clase:el('clase').value,clave_idempotencia:crypto.randomUUID()};if(j.clase==='AUSENCIA'){j.id_incidencia=Number(el('tipo').value);if(el('manual').checked){j.manual_validado=true;j.monto_manual=Number(el('manual-monto').value);}}if(j.clase==='PERCEPCION'){j.percepcion_id=el('percepcion').value;j.naturaleza_importe=el('naturaleza').value;j.monto=Number(el('monto').value);core.useInyectorPercepciones(j);}if(j.clase==='ABONO'){j.prestamo_id=el('prestamo').value;j.monto=Number(el('monto').value);/* R-7: saldo vigente del servidor y su misma regla, antes de la vista previa. */const r=core.celdasMes(s.mes),vivo=await rpc('LISTAR',{trabajador_id:s.id,desde:r.desde,hasta:r.hasta});if(!vigente()||rev!==revision)return;core.validarAbono((vivo.prestamos||[]).find(p=>p.id===j.prestamo_id),j.monto);}if(j.clase==='RETENCION_EXTRA'){j.credito_id=el('credito').value;j.dias_extra=Number(el('dias').value);const credito=DESC.find(d=>d.id===j.credito_id)||(s.datos.creditos||[]).find(d=>d.id===j.credito_id),cruce=j.dias_extra>0&&retDiasEncimados([...retDiasAjustes(credito),...await retDiasCalendario(j.credito_id)],fecha,j.dias_extra);if(!vigente()||rev!==revision)return;if(cruce)throw Error(cruce);}const q=await rpc('PREVISUALIZAR',j);if(!vigente()||rev!==revision)return;const w={...s.w,...q.trabajador};if(j.clase==='AUSENCIA')Object.assign(j,core.useIncidencias(w,j,q,s.datos.catalogo,descuentoFaltasNOI));if(j.clase==='RETENCION_EXTRA')j.monto=core.useCalculoRetencion(w,j,q.descuentos,retencionDiasExtra);j.concepto=j.clase==='PERCEPCION'?s.datos.percepciones.find(p=>p.id===j.percepcion_id).nombre:j.clase;j.alertas=alertasDe(w,j,q,s.datos.percepciones);
   // La firma final también vincula importe, contrato de motor y advertencias.
   const final=await rpc('PREVISUALIZAR',j);if(!vigente()||rev!==revision)return;propuesta={j,q:final};el('error').textContent='';el('previa').innerHTML=`<p><b>$${money(j.monto)}</b> · de la ${esc(rotulo(final.origen.semana))} → se aplica en <b>${esc(rotulo(final.destino.semana))}</b></p>${final.retroactivo?'<div class="cal-aviso">La nómina de esta fecha ya está cerrada. ¿Desea aplicar este descuento/percepción como un Ajuste por periodos anteriores en la nómina actual abierta?</div>':''}${avisoComplemento(j.complemento)}${j.alertas.map(a=>`<div class="cal-aviso ${a.nivel==='rojo'?'cal-rojo':''}">${esc(a.texto)}</div>`).join('')}${j.alertas.length?'<label><input type="checkbox" id="cal-forzar" style="width:auto"> Revisé las advertencias y confirmo guardar bajo mi responsabilidad.</label>':''}`;el('guardar').textContent=`Guardar $${money(j.monto)} en ${rotulo(final.destino.semana)}`;el('guardar').disabled=false;
  }catch(e){if(!vigente()||rev!==revision)return;propuesta=null;el('guardar').disabled=true;el('error').textContent=e.message;}};
  el('guardar').onclick=async()=>{if(guardando||!propuesta)return;guardando=true;el('guardar').disabled=true;try{if(!contexto()||estado!==s)throw Error('Cambió la ficha');const{j,q}=propuesta;if(j.alertas.length&&!el('forzar').checked)throw Error('Confirma las advertencias');if(q.retroactivo&&!confirm(`¿Aplicar $${money(j.monto)} en ${rotulo(q.destino.semana)} como ajuste anterior, conservando la nómina histórica?`))return;s.pendientes.set(j.clave_idempotencia,{id:j.clave_idempotencia,fecha_aplicacion:j.fecha,clase:j.clase,monto_valor:j.monto,semana_aplicacion:q.destino.semana,retroactivo:q.retroactivo,_pendiente_visual:true});dibujar();try{const r=await rpc('GUARDAR',{...j,firma:q.firma,confirmar_importe:true,confirmar_retroactivo:q.retroactivo,forzar:!!j.alertas.length});if(!r?.id)throw Error('La base no confirmó la incidencia');if(!vigente())return;closeModal2();toast('Movimiento registrado y conectado con prenómina.','ok');await releerMovimiento(s);}finally{s.pendientes.delete(j.clave_idempotencia);if(estado===s&&contexto())dibujar();}}catch(e){if(vigente()&&el('error'))el('error').textContent=e.message;else toast(e.message,'err');}finally{guardando=false;if(vigente()&&el('guardar'))el('guardar').disabled=!propuesta;}};
 }
 // Un préstamo capturado como descuento fijo no lleva saldo: se avisa para no cobrar el mismo préstamo dos veces.
 function prestamoFijo(id){const d=DESC.filter(d=>d.trabajador_id===id&&d.activo&&d.recurrente&&d.tipo==='PRESTAMO');return d.length?`<div class="cal-aviso" data-prestamo-fijo><b>Ya tiene un préstamo como descuento fijo</b> de $${d.map(x=>money(x.monto)).join(' y $')} por ${esc(String(d[0].periodicidad||'periodo').toLowerCase()==='quincenal'?'quincena':'semana')}, sin saldo. Si es el mismo préstamo, desactiva ese descuento fijo en la ficha antes de capturar aquí la primera cuota.</div>`:'';}
 function nuevoPrestamo(){const s=estado,clave=crypto.randomUUID();modal2(`<div class="m-head"><h2>Préstamo sin intereses</h2></div><div class="m-body"><label>Fecha</label><input type="date" id="cal-prestamo-fecha" value="${today()}"><label>Saldo inicial</label><input id="cal-prestamo-monto" type="number" min="0" step="0.01"><label>Referencia de autorización del trabajador</label><input id="cal-autorizacion" maxlength="300"><p class="fhint">No se cobra ni modifica el salario al crear el préstamo. Cada cuota se captura aquí mismo, en el día que corresponda, y el saldo se detiene en cero.</p>${prestamoFijo(s.id)}${prestamosActuales(s)}<div id="cal-prestamo-error" role="alert"></div></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="cal-prestamo-guardar">Confirmar préstamo</button></div>`);el('prestamo-guardar').dataset.turno=clave;const vigente=()=>contexto()&&estado===s&&el('prestamo-guardar')?.dataset.turno===clave;el('prestamo-guardar').onclick=async()=>{if(guardando)return;guardando=true;try{if(!contexto()||estado!==s)throw Error('Cambió la ficha');if(Number(el('prestamo-monto').value)>Number(s.w.sd)*30&&!confirm('El préstamo supera un mes de salario. Revise la deuda y el límite del artículo 110-I LFT. ¿Confirma que cuenta con respaldo válido para registrarlo?'))return;if(!confirm('¿Crear el préstamo con la autorización del trabajador indicada?'))return;await rpc('PRESTAMO',{trabajador_id:s.id,clave_idempotencia:clave,fecha:el('prestamo-fecha').value,monto:Number(el('prestamo-monto').value),autorizacion:el('autorizacion').value,confirmar:true});if(!vigente())return;closeModal2();await montar(s.id,s.mes);}catch(e){if(vigente())el('prestamo-error').textContent=e.message;else toast(e.message,'err');}finally{guardando=false;}};}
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
    const r=await sb.rpc('control_prestamo_corregir',{p_accion:accion,p_datos:{id,version:p.version,motivo,fecha:el('pc-fecha').value,monto:Number(el('pc-monto').value),autorizacion:el('pc-autorizacion').value}});if(r.error)throw Error(r.error.message);
    closeModal2();toast(accion==='CANCELAR'?'Préstamo cancelado.':'Préstamo corregido.','ok');if(contexto()&&estado===s)await montar(s.id,s.mes);
   }catch(e){error(e.message);}finally{guardando=false;}
  };
  el('pc-motivo').oninput=()=>error('');el('pc-guardar').onclick=()=>enviar('CORREGIR');if(el('pc-cancelar'))el('pc-cancelar').onclick=()=>enviar('CANCELAR');
 }
 window.PLATINUM_PRESTAMOS=Object.freeze({corregir:corregirPrestamo});
 async function retirarAnterior(id){const s=estado,d=s?.datos?.anteriores?.find(d=>d.id===id);if(!d||!contexto()||!puedeEditarTrabajador())return;if(!confirm(`¿Retirar la incidencia anterior de ${d.semana} por $${money(d.monto)}? Se conserva su historial; después captura las fechas correctas en el calendario.`))return;await rpc('LEGADO_RETIRAR',{trabajador_id:s.id,id,firma:d.firma,confirmar_importe:true});if(!contexto()||estado!==s)return;await releerMovimiento(s);}
 async function anular(id){
  const s=estado,e=s.datos.eventos.find(e=>e.id===id);if(!e||!puedeEditarTrabajador())return;
  if(e.clase!=='AUSENCIA'||e.retroactivo){if(!confirm('¿Retirar esta captura del periodo abierto conservando su auditoría?'))return;await rpc('ANULAR',{trabajador_id:s.id,id,version:e.version});if(!contexto()||estado!==s)return;await releerMovimiento(s);return;}
  const token=crypto.randomUUID(),j={trabajador_id:s.id,id,retirar_id:id,fecha:e.fecha_aplicacion,clase:'AUSENCIA',id_incidencia:e.id_incidencia,version:e.version};
  modal2(`<div class="m-head"><h2>Retirar ausencia · ${esc(fechaClara(e.fecha_aplicacion))}</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body"><p>Se recalculan los días restantes. La captura retirada permanece en auditoría.</p><label><input type="checkbox" id="cal-retiro-manual" style="width:auto"> Usar total restante validado por nóminas</label><input id="cal-retiro-monto" type="number" min="0" step="0.01" placeholder="Sólo para combinación manual NOI"><div id="cal-retiro-error" role="alert"></div><div id="cal-retiro-previa"></div></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cerrar</button><button class="btn" id="cal-retiro-revisar">Recalcular</button><button class="btn dark" id="cal-retiro-guardar" disabled>Confirmar retiro</button></div>`);
  el('retiro-guardar').dataset.turno=token;const vigente=()=>contexto()&&estado===s&&el('retiro-guardar')?.dataset.turno===token;let propuesta=null,revision=0;
  const invalidar=()=>{revision++;propuesta=null;el('retiro-guardar').disabled=true;};el('retiro-manual').onchange=invalidar;el('retiro-monto').oninput=invalidar;
  el('retiro-revisar').onclick=async()=>{const rev=++revision;try{const datos={...j};if(el('retiro-manual').checked){datos.manual_validado=true;datos.monto_manual=Number(el('retiro-monto').value);}const q=await rpc('PREVISUALIZAR',datos);if(!vigente()||rev!==revision)return;Object.assign(datos,core.useIncidencias({...s.w,...q.trabajador},datos,q,s.datos.catalogo,descuentoFaltasNOI));delete datos.resultado;const final=await rpc('PREVISUALIZAR',datos);if(!vigente()||rev!==revision)return;propuesta={...datos,firma:final.firma,confirmar_importe:true};el('retiro-error').textContent='';el('retiro-previa').textContent='Nuevo total de ausencias: $'+money(datos.monto_grupo);el('retiro-guardar').disabled=false;}catch(err){if(vigente()&&rev===revision){invalidar();el('retiro-error').textContent=err.message;}}};
  el('retiro-guardar').onclick=async()=>{if(guardando||!propuesta||!vigente())return;guardando=true;try{if(!confirm('¿Confirmar el retiro y nuevo total de ausencias?'))return;await rpc('ANULAR',propuesta);if(!vigente())return;closeModal2();await releerMovimiento(s);}catch(err){if(vigente())el('retiro-error').textContent=err.message;}finally{guardando=false;}};
 }
 const rotulo=n=>typeof rotuloPeriodo==='function'?rotuloPeriodo(n,estado?.w):'S'+n;
 function elegir(){
  if(!OBRA)return;
  modal(`<div class="m-head"><h2>Incidencias de la semana</h2><button class="x" onclick="closeModal()">×</button></div><div class="m-body"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 12px;margin-bottom:14px;border:1px solid var(--border);border-radius:8px;background:var(--head-bg)"><span style="flex:1;min-width:220px"><b>¿Son varias personas?</b><br><span class="fhint">Marca las faltas de toda la semana por cuadrilla y guárdalas juntas.</span></span><button class="btn dark" id="cal-varias">Faltas de la semana</button></div><label for="cal-buscar-persona">Una persona: buscar nombre o número</label><input id="cal-buscar-persona"><label style="display:flex;gap:7px;align-items:center;margin:8px 0;text-transform:none;letter-spacing:0"><input type="checkbox" id="cal-bajas" style="width:auto"> Incluir bajas</label><div id="cal-personas" style="max-height:52vh;overflow:auto"></div><p class="fhint">Abre el calendario de la ficha: ausencias, créditos extra, percepciones y préstamos. Lo ya registrado esta semana está en <button type="button" class="btn" onclick="openMovimientos()">Movimientos de la semana</button></p></div>`,'lg');
  const pintar=()=>{const llano=v=>typeof padronTextoBusqueda==='function'?padronTextoBusqueda(v):String(v).toUpperCase(),q=llano(el('buscar-persona').value),bajas=el('bajas').checked;el('personas').innerHTML=WORKERS.filter(w=>(bajas||w.estatus!=='BAJA')&&llano(fullName(w)+' '+w.no_trab).includes(q)).sort((a,b)=>Number(a.no_trab)-Number(b.no_trab)).map(w=>`<button class="btn" style="display:block;width:100%;text-align:left;margin:4px 0" data-id="${w.id}">#${w.no_trab} · ${esc(fullName(w))}${w.estatus==='BAJA'?' · <b style="color:var(--red)">BAJA</b>':''}</button>`).join('')||'<p class="fhint">No hay nadie con ese nombre o número.</p>';};
  el('buscar-persona').oninput=pintar;el('bajas').onchange=pintar;el('varias').onclick=()=>faltasSemana();
  el('personas').onclick=e=>{const id=e.target.closest('[data-id]')?.dataset.id;if(id)openDetail(id,undefined,{seccion:'incidencias'});};pintar();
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
 async function abrirLote(op){
  // La semana de calendario, o los días exactos de la nómina si el centro la partió en Parámetros de nómina.
  const pedido=op.desde||weekBounds()[0],esp=window.PLATINUM_PERIODOS?.resolver?.(OBRA.id,{fecha:pedido,periodicidad:'SEMANAL'}),partida=!!esp?.parametros;
  const desde=partida?esp.desde:op.lunes?sumarDias(pedido,-((diaDe(pedido)+6)%7)):pedido,hasta=partida?esp.hasta:sumarDias(desde,6),clave=OBRA.id+'|'+desde+'|'+hasta,previo=LOTES.get(clave);
  // Las marcas sin guardar se conservan mientras no se cierre la sesión: cerrar la ventana por error no obliga a repetirlas.
  const l=lote={clave,obra:OBRA.id,usuario:USER.id,desde,hasta,dias:Array.from({length:Math.round((Date.parse(hasta)-Date.parse(desde))/86400000)+1},(_,i)=>sumarDias(desde,i)),marcas:previo?.usuario===USER.id?previo.marcas:new Map(),quitadas:previo?.usuario===USER.id?previo.quitadas:new Set(),dudas:new Map(),fijos:new Map(),propuestas:op.propuestas||[],origen:{},q:'',solo:false,clave_noi:previo?.clave_noi||'',catalogo:[]};
  LOTES.set(clave,l);for(const x of op.dudas||[])l.dudas.set(x.trabajador_id+'|'+x.fecha,x.texto||'Falta una firma');
  modal(`<style>.flt-t{border-collapse:separate;border-spacing:0;min-width:0;width:100%}.flt-t th,.flt-t td{padding:4px 5px;text-align:center;border-bottom:1px solid var(--line);white-space:nowrap}.flt-t th:first-child,.flt-t td:first-child{text-align:left;position:sticky;left:0;background:var(--card);z-index:1;white-space:normal;min-width:150px}.flt-t thead th{position:sticky;top:0;background:var(--head-bg);z-index:2}.flt-t thead th:first-child{background:var(--head-bg);z-index:3}.flt-t tr.flt-g td{background:var(--head-bg);font-weight:700;font-size:12px}.flt-c{width:36px;height:34px;border:1px solid var(--border);border-radius:7px;background:var(--card);color:var(--txt);font-weight:700;cursor:pointer;padding:0}.flt-c.F{background:var(--red);color:#fff;border-color:var(--red)}.flt-c.S{background:var(--amber);color:#fff;border-color:var(--amber)}.flt-c.duda{border:2px dashed var(--amber)}.flt-c:disabled{cursor:default;opacity:1;background:var(--head-bg);color:var(--mut);border-style:dotted}.flt-ley{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:12px;color:var(--mut);margin:8px 0}.flt-ley b{color:var(--txt)}.flt-caja{isolation:isolate;max-height:54vh;overflow:auto;border:1px solid var(--border);border-radius:8px}.flt-av{padding:9px 11px;background:var(--amber-bg);border:1px solid var(--amber);border-radius:7px;margin:8px 0;font-size:12.5px}.flt-av.rojo{background:var(--red-bg);border-color:var(--red)}.flt-p{border-bottom:1px solid var(--line);padding:10px 12px;display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:4px 10px;align-items:start}.flt-p>*{min-width:0}.flt-p .flt-m{font-weight:700;text-align:right;white-space:nowrap}.flt-p .flt-d{grid-column:2/4;font-size:12.5px;color:var(--mut)}</style><div class="m-head"><h2>Faltas de la semana · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div><div class="m-body" id="flt-cuerpo"><p class="fhint">Consultando faltas, permisos y vacaciones de la semana…</p></div><div class="m-foot" id="flt-pie"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  await leerLote(l);
 }
 async function leerLote(l){
  try{
   const [cat,ev,im]=await Promise.all([sb.from('catalogo_incidencias').select('id,nombre,clase,automatismo').order('id'),
    fetchAllRows(()=>sb.from('incidencias_empleados').select('id,empleado_id,fecha_aplicacion,id_incidencia').eq('obra_id',l.obra).eq('clase','AUSENCIA').eq('estado','APLICADO').gte('fecha_aplicacion',l.desde).lte('fecha_aplicacion',l.hasta)),
    fetchAllRows(()=>sb.from('control_casos_imss').select('id,trabajador_id,certificado_desde,certificado_hasta').eq('obra_id',l.obra).is('eliminado_en',null).lte('certificado_desde',l.hasta).gte('certificado_hasta',l.desde))]);
   if(!loteVivo(l))return;
   const fallo=[cat,ev,im].find(r=>r.error||!Array.isArray(r.data));if(fallo)throw Error(textoError(fallo.error)||'La respuesta llegó incompleta');
   l.catalogo=cat.data;l.gente=asActivosSemana(l.desde,l.hasta);l.grupos=asGruposCuadrilla(l.gente);
   prepararLote(l,ev.data,im.data);pintarRejilla(l);
  }catch(e){if(loteVivo(l))gl('cuerpo').innerHTML=`<div class="flt-av rojo">No se pudo consultar la semana: ${esc(e.message)}. No se marcó ni descontó nada.</div>`;}
 }
 /* Qué hay ya en cada día. Lo registrado no se puede marcar otra vez; lo propuesto llega marcado y se puede quitar. */
 function prepararLote(l,eventos,certificados){
  const fijo=(id,f,letra,texto)=>{const k=id+'|'+f;if(!l.fijos.has(k))l.fijos.set(k,{letra,texto});};
  const excluidos=new Set(asExcluidosEn(l.desde,l.hasta,13)),enL=new Map(l.gente.map(w=>[w.id,w]));l.fijos.clear();l.permisos=new Map();l.origen={firmas:0,permisos:0,omitidas:[]};
  for(const e of eventos)fijo(e.empleado_id,e.fecha_aplicacion,e.id_incidencia===2?'F':'A',e.id_incidencia===2?'Falta ya registrada':'Ausencia ya registrada');
  for(const c of certificados)for(const f of l.dias)if(c.certificado_desde<=f&&c.certificado_hasta>=f)fijo(c.trabajador_id,f,'I','Incapacidad con certificado IMSS');
  const VER={'VACACIONES':['V','Vacaciones'],'PERMISO CON GOCE':['P','Permiso con goce'],'INCAPACIDAD':['I','Incapacidad registrada']};
  for(const w of l.gente)for(const f of l.dias){
   if(!asVigenteSemana(w,f,f)){fijo(w.id,f,'·','No estaba dado de alta ese día');continue;}
   for(const v of ausenciasDe(w.id,f)){if(VER[v.tipo])fijo(w.id,f,...VER[v.tipo]);else if(detalleDiasVac(f,f).dias&&!excluidos.has(f))l.permisos.set(w.id+'|'+f,v);}
   if(excluidos.has(f))fijo(w.id,f,'·','Día sin labores en este centro');
  }
  for(const k of [...l.marcas.keys()])if(l.fijos.has(k)||!enL.has(k.split('|')[0]))l.marcas.delete(k);
  for(const [k] of l.permisos)if(!l.fijos.has(k)&&!l.quitadas.has(k)){if(!l.marcas.has(k))l.marcas.set(k,'S');l.origen.permisos++;}
  for(const x of l.propuestas){
   const k=x.trabajador_id+'|'+x.fecha,w=enL.get(x.trabajador_id),n=l.fijos.get(k);
   if(!w||!l.dias.includes(x.fecha))continue;
   if(n){if(n.letra!=='F'&&n.letra!=='·')l.origen.omitidas.push(`${fullName(w)}, ${DIA[diaDe(x.fecha)].toLowerCase()} ${Number(x.fecha.slice(-2))}: ${n.texto.toLowerCase()}`);continue;}
   if(!l.marcas.has(k))l.marcas.set(k,'F');l.origen.firmas++;
  }
  l.propuestas=[];if(l.origen.firmas||l.origen.permisos)l.solo=!!l.origen.firmas;
 }
 const celda=(l,w,f,edita)=>{
  const k=w.id+'|'+f,fijo=l.fijos.get(k),m=l.marcas.get(k)||'',duda=l.dudas.get(k),permiso=l.permisos.has(k);
  const texto=fijo?fijo.texto:m==='F'?'Falta por guardar':m==='S'?'Permiso sin goce por guardar':permiso?'Permiso sin goce registrado, no se va a descontar':duda||'Sin falta';
  return `<td><button type="button" class="flt-c ${fijo?'':m} ${duda&&!m&&!fijo?'duda':''}" data-k="${esc(k)}" ${fijo||!edita?'disabled':''} title="${esc(texto)}" aria-label="${esc(`${fullName(w)}, ${DIA[diaDe(f)]} ${Number(f.slice(-2))}: ${texto}`)}">${esc(fijo?fijo.letra:m||(duda?'½':''))}</button></td>`;
 };
 function pintarRejilla(l){
  const llano=v=>typeof padronTextoBusqueda==='function'?padronTextoBusqueda(v):String(v).toUpperCase().trim(),edita=puedeEditarTrabajador(),q=llano(l.q),con=new Set([...l.marcas.keys(),...l.dudas.keys()].map(k=>k.split('|')[0]));
  const filas=l.grupos.map(g=>{const gente=g.gente.filter(w=>(!q||llano(fullName(w)+' '+w.no_trab).includes(q))&&(!l.solo||con.has(w.id)));
   return gente.length?`<tr class="flt-g"><td colspan="${l.dias.length+1}">${esc(g.contratista)}${g.cuadrilla?' · '+esc(g.cuadrilla):''} · ${gente.length}</td></tr>`+gente.map(w=>`<tr><td><b>${esc(fullName(w))}</b> <span class="fhint">#${esc(w.no_trab??'—')}</span></td>${l.dias.map(f=>celda(l,w,f,edita)).join('')}</tr>`).join(''):'';}).join('');
  const n=isoWeekDe(OBRA,new Date(l.desde+'T12:00')),o=l.origen;
  gl('cuerpo').innerHTML=`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn" data-flt="antes" aria-label="Semana anterior">‹</button><b>Semana ${esc(n)} · ${esc(fmtD(l.desde))} al ${esc(fmtD(l.hasta))}</b><button class="btn" data-flt="despues" aria-label="Semana siguiente">›</button><input id="flt-q" placeholder="Buscar nombre o número" aria-label="Buscar nombre o número" value="${esc(l.q)}" style="flex:1;min-width:170px;width:auto"><label style="display:flex;gap:6px;align-items:center;margin:0;text-transform:none;letter-spacing:0"><input type="checkbox" id="flt-solo" style="width:auto" ${l.solo?'checked':''}> Sólo con marcas</label></div>
   ${o.firmas?`<div class="flt-av"><b>${o.firmas} día(s) sin firma</b> llegaron marcados como falta desde la foto. Compáralos con la hoja física y quita los que no correspondan.${l.dudas.size?` Los que dicen «½» sólo tienen una de las dos firmas: decide tú.`:''}</div>`:''}
   ${o.permisos?`<div class="flt-av"><b>${o.permisos} día(s) de permiso sin goce</b> ya registrados en Vacaciones y permisos llegaron marcados con «S»: el permiso por sí solo no descuenta.</div>`:''}
   ${o.omitidas.length?`<div class="flt-av">No se marcaron, aunque no hay firma: ${o.omitidas.map(esc).join(' · ')}.</div>`:''}
   <div class="flt-ley"><span><b>F</b> falta</span><span><b>S</b> permiso sin goce</span><span><b>V</b> vacaciones</span><span><b>P</b> permiso con goce</span><span><b>I</b> incapacidad</span><span><b>A</b> otra ausencia registrada</span><span>En gris: ya está registrado o no se puede marcar</span></div>
   <div class="flt-caja" id="flt-caja"><table class="flt-t"><thead><tr><th>Trabajador</th>${l.dias.map(f=>`<th>${DIA[diaDe(f)]}<br>${Number(f.slice(-2))}</th>`).join('')}</tr></thead><tbody>${filas||`<tr><td colspan="${l.dias.length+1}"><div class="empty">${l.solo?'No hay marcas en esta semana. Quita «Sólo con marcas» para ver a todos.':'No hay trabajadores con ese nombre o número.'}</div></td></tr>`}</tbody></table></div>
   ${edita?'<p class="fhint">Toca el día para marcar o quitar la falta. Todavía no se descuenta nada: primero verás el importe de cada persona.</p>':'<p class="fhint">Tu usuario sólo puede consultar.</p>'}`;
  pieRejilla(l,edita);
  gl('q').oninput=()=>{l.q=gl('q').value;clearTimeout(l.espera);l.espera=setTimeout(()=>{if(!loteVivo(l)||!gl('q'))return;const p=gl('q').selectionStart;pintarRejilla(l);gl('q').focus();gl('q').setSelectionRange(p,p);},250);};
  gl('solo').onchange=()=>{l.solo=gl('solo').checked;pintarRejilla(l);};
  gl('cuerpo').onclick=e=>{
   const nav=e.target.closest('[data-flt]')?.dataset.flt;if(nav)return void abrirLote({desde:sumarDias(...(nav==='antes'?[l.desde,-1]:[l.hasta,1])),lunes:true});
   const b=e.target.closest('.flt-c');if(!b||b.disabled||!edita)return;
   const k=b.dataset.k,[id,f]=k.split('|'),m=l.marcas.get(k)||'',permiso=l.permisos.has(k);
   // En un día con permiso sin goce se alterna permiso → falta → nada; en los demás, falta → nada.
   const sigue=permiso?({'':'S',S:'F',F:''})[m]:m?'':'F';
   if(sigue==='F'&&f>today()){if(!permiso)return void toast('Ese día todavía no llega: no se puede registrar como falta.','err');l.marcas.delete(k);l.quitadas.add(k);}
   else if(sigue){l.marcas.set(k,sigue);l.quitadas.delete(k);}else{l.marcas.delete(k);l.quitadas.add(k);}
   const w=l.gente.find(x=>x.id===id);b.closest('td').outerHTML=celda(l,w,f,edita);pieRejilla(l,edita);gl('cuerpo').querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus();
  };
 }
 function pieRejilla(l,edita){
  const n=l.marcas.size,p=new Set([...l.marcas.keys()].map(k=>k.split('|')[0])).size;
  gl('pie').innerHTML=`<button class="btn" onclick="closeModal()">Cerrar</button>${edita&&n?`<button class="btn" id="flt-limpiar">Quitar marcas</button>`:''}${edita?`<button class="btn dark" id="flt-revisar" ${n?'':'disabled'}>${n?`Ver importes: ${n} día(s) de ${p} persona(s)`:'Marca al menos un día'}</button>`:''}`;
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
  if(!manual){const r=comoFaltas(),nuevoMonto=cent(r.monto_grupo-anterior);return {q,dias,manual,anterior,total:cent(r.monto_grupo),monto:nuevoMonto,complemento:r.complemento||0,alertas:alertasDe(ficha,{clase:'AUSENCIA',monto:nuevoMonto},q)};}
  let referencia=null;try{referencia=cent(comoFaltas().monto_grupo);}catch(e){}
  return {q,dias,manual,anterior,total:null,monto:null,referencia,previos:previos.length,alertas:[]};
 }
 async function porTandas(lista,n,fn){let i=0;await Promise.all(Array.from({length:Math.min(n,lista.length)},async()=>{while(i<lista.length)await fn(lista[i++]);}));}
 const diasTexto=ds=>ds.map(d=>`${DIA[diaDe(d.fecha)].toLowerCase()} ${Number(d.fecha.slice(-2))}${d.tipo==='S'?' (permiso)':''}`).join(', ');
 async function revisarLote(l){
  const por=new Map();for(const [k,tipo] of l.marcas){const [id,fecha]=k.split('|');if(!por.has(id))por.set(id,[]);por.get(id).push({fecha,tipo});}
  const personas=l.gente.filter(w=>por.has(w.id)).map(w=>({w,dias:por.get(w.id).sort((a,b)=>a.fecha.localeCompare(b.fecha)),partes:[],error:'',incluir:true}));let listas=0;
  gl('pie').innerHTML='<button class="btn" onclick="closeModal()">Cerrar</button>';gl('cuerpo').onclick=null;
  const avance=()=>{if(loteVivo(l))gl('cuerpo').innerHTML=`<p role="status">Calculando importes: ${listas} de ${personas.length} persona(s)…</p>`;};avance();
  await porTandas(personas,4,async p=>{
   try{
    // Una quincena puede terminar a media semana: cada periodo de nómina se calcula aparte.
    let faltan=p.dias;
    while(faltan.length){
     const q=await rpc('PREVISUALIZAR',{trabajador_id:p.w.id,fecha:faltan[0].fecha,clase:'AUSENCIA',id_incidencia:2}),{desde,hasta}=q.origen,suyos=faltan.filter(d=>d.fecha>=desde&&d.fecha<=hasta);
     if(!suyos.length)throw Error('No se pudo ubicar el periodo de nómina de ese día');
     p.partes.push(calcularParte(l,p.w,suyos,q));faltan=faltan.filter(d=>!suyos.includes(d));
    }
   }catch(e){p.error=e.message;}
   p.incluir=!p.error&&!p.partes.some(x=>x.alertas.length);listas++;avance();
  });
  if(!loteVivo(l))return;l.personas=personas;pintarRevision(l);
 }
 const lista=p=>!p.error&&p.partes.every(x=>x.monto!==null),montoDe=p=>cent(p.partes.reduce((s,x)=>s+(x.monto||0),0));
 function pintarRevision(l){
  const P=l.personas,permisos=P.some(p=>p.partes.some(x=>x.dias.some(d=>d.tipo==='S'))),claves=l.catalogo.filter(c=>c.clase==='AUSENTISMO');
  gl('cuerpo').innerHTML=`<p style="margin-top:0">Esto es lo que se va a descontar en la semana del <b>${esc(fmtD(l.desde))}</b> al <b>${esc(fmtD(l.hasta))}</b>. Quita la palomita a quien no deba guardarse.</p>
   ${permisos?`<div class="flt-av"><b>Permiso sin goce.</b> El sistema sólo calcula la falta injustificada. Para un permiso escribe el importe neto que validó nóminas y elige con qué clave se captura en NOI.<label for="flt-clave" style="margin-top:8px">Clave de NOI para el permiso sin goce</label><select id="flt-clave"><option value="">Elige la clave…</option>${claves.map(c=>`<option value="${c.id}" ${String(l.clave_noi)===String(c.id)?'selected':''}>${c.id} · ${esc(c.nombre)}</option>`).join('')}</select></div>`:''}
   <div class="flt-caja">${P.map((p,i)=>`<div class="flt-p" data-i="${i}"><input type="checkbox" style="width:auto;margin-top:3px" data-flt="incluir" aria-label="Incluir a ${esc(fullName(p.w))}" ${p.incluir?'checked':''} ${p.error?'disabled':''}><span><b>${esc(fullName(p.w))}</b> <span class="fhint">#${esc(p.w.no_trab??'—')}</span><br><span class="fhint">${esc(diasTexto(p.dias))}</span></span><span class="flt-m" id="flt-m-${i}"></span>
    ${p.error?`<div class="flt-d"><div class="flt-av rojo" style="margin:4px 0">${esc(p.error)} <button class="btn" data-flt="ficha">Abrir ficha</button></div></div>`:p.partes.map((x,j)=>`<div class="flt-d">${p.partes.length>1||p.w.periodo_pago==='QUINCENAL'?`${esc(diasTexto(x.dias))} · nómina del ${esc(fmtD(x.q.destino.desde))} al ${esc(fmtD(x.q.destino.hasta))}. `:''}${x.anterior?`Ya tenía $${money(x.anterior)} de ausencias en el periodo. `:''}${x.manual?`<label for="flt-i-${i}-${j}" style="margin-top:4px">Importe neto validado, total de sus ausencias del periodo${x.referencia!==null?` (si fueran faltas: $${money(x.referencia)})`:''}</label><input type="number" min="0" step="0.01" id="flt-i-${i}-${j}" data-flt="monto" data-j="${j}" value="${x.total??''}" style="max-width:190px">`:''}${x.complemento>1?`Con la falta no recibe $${money(x.complemento)} de complemento; ya está incluido. `:''}<span data-alertas="${j}">${alertasTexto(x)}</span></div>`).join('')}</div>`).join('')}</div>`;
  if(gl('clave'))gl('clave').onchange=()=>{l.clave_noi=gl('clave').value;pieRevision(l);};
  gl('cuerpo').onchange=e=>{const c=e.target.closest('[data-flt="incluir"]');if(c){P[Number(c.closest('.flt-p').dataset.i)].incluir=c.checked;pieRevision(l);}};
  gl('cuerpo').oninput=e=>{
   const c=e.target.closest('[data-flt="monto"]');if(!c)return;const p=P[Number(c.closest('.flt-p').dataset.i)],x=p.partes[Number(c.dataset.j)],v=c.value===''?NaN:cent(c.value);
   if(!Number.isFinite(v)||v<x.anterior){x.total=x.monto=null;x.alertas=[];}else{x.total=v;x.monto=cent(v-x.anterior);x.alertas=alertasDe({...p.w,...x.q.trabajador},{clase:'AUSENCIA',monto:x.monto},x.q);}
   c.closest('.flt-d').querySelector('[data-alertas]').innerHTML=alertasTexto(x)+(Number.isFinite(v)&&v<x.anterior?`<div class="flt-av rojo" style="margin:4px 0">No puede ser menor que lo ya registrado ($${money(x.anterior)}).</div>`:'');pieRevision(l);
  };
  gl('cuerpo').onclick=e=>{if(e.target.closest('[data-flt="ficha"]'))openDetail(P[Number(e.target.closest('.flt-p').dataset.i)].w.id,undefined,{seccion:'incidencias'});};
  pieRevision(l);
 }
 const alertasTexto=x=>x.alertas.length?x.alertas.map(a=>`<div class="flt-av ${a.nivel==='rojo'?'rojo':''}" style="margin:4px 0">${esc(a.texto)}</div>`).join('')+'<b>Si marcas la palomita, confirmas que ya revisaste esta advertencia.</b>':'';
 function pieRevision(l){
  const P=l.personas,van=P.filter(p=>p.incluir&&!p.error),faltan=van.filter(p=>!lista(p)),dias=van.reduce((s,p)=>s+p.dias.length,0),total=cent(van.reduce((s,p)=>s+montoDe(p),0)),clave=van.some(p=>p.dias.some(d=>d.tipo==='S'))&&!l.clave_noi;
  P.forEach((p,i)=>{if(gl('m-'+i))gl('m-'+i).textContent=p.error?'No se guarda':lista(p)?'$'+money(montoDe(p)):'Falta el importe';});
  gl('pie').innerHTML=`<button class="btn" id="flt-volver">← Volver a la rejilla</button><button class="btn dark" id="flt-guardar" ${van.length&&!faltan.length&&!clave?'':'disabled'}>${!van.length?'Nadie seleccionado':faltan.length?`Falta el importe de ${faltan.length} persona(s)`:clave?'Elige la clave de NOI del permiso':`Guardar ${dias} día(s) de ${van.length} persona(s) · $${money(total)}`}</button>`;
  gl('volver').onclick=()=>{gl('cuerpo').onchange=gl('cuerpo').oninput=null;pintarRejilla(l);};
  gl('guardar').onclick=()=>unaVez(gl('guardar'),()=>guardarLote(l,van));
 }
 async function guardarPersona(l,p){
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
    const final=await rpc('PREVISUALIZAR',j),r=await rpc('GUARDAR',{...j,firma:final.firma,confirmar_importe:true,confirmar_retroactivo:false,forzar:!!j.alertas.length});
    if(!r?.id)throw Error('La base no confirmó la falta');
    p.guardados++;l.marcas.delete(w.id+'|'+fecha);
   }
   p.importe=cent(p.importe+x.monto);
  }
 }
 async function guardarLote(l,van){
  if(guardando)return;guardando=true;let hechas=0;for(const p of van){p.guardados=0;p.importe=0;p.fallo='';}
  gl('pie').innerHTML='';gl('cuerpo').onclick=gl('cuerpo').onchange=gl('cuerpo').oninput=null;
  const avance=()=>{if(loteVivo(l))gl('cuerpo').innerHTML=`<p role="status">Guardando: ${hechas} de ${van.length} persona(s)… No cierres la página.</p>`;};avance();markWrite();
  try{await porTandas(van,3,async p=>{try{await guardarPersona(l,p);}catch(e){p.fallo=e.message;}hechas++;avance();});}finally{guardando=false;}
  const mal=van.filter(p=>p.fallo),dias=van.reduce((s,p)=>s+p.guardados,0),total=cent(van.reduce((s,p)=>s+p.importe,0));
  toast(`${dias} día(s) registrados en la nómina${mal.length?` · ${mal.length} persona(s) con pendientes`:''}.`,mal.length?'err':'ok');
  if(OBRA?.id===l.obra)await loadObraData(l.obra);
  if(!loteVivo(l))return;
  gl('cuerpo').innerHTML=`<div class="flt-av" style="background:var(--green-bg);border-color:var(--green)"><b>Se guardaron ${dias} día(s) de ${van.filter(p=>p.guardados).length} persona(s).</b>${mal.length?'':` Descuento total: $${money(total)}. Ya aparecen en la proyección de nómina.`}</div>${mal.length?`<div class="flt-av rojo"><b>Con pendientes:</b>${mal.map(p=>`<div style="margin-top:6px"><b>${esc(fullName(p.w))}</b> · se guardaron ${p.guardados} de ${p.dias.length} día(s): ${esc(p.fallo)}</div>`).join('')}</div>`:''}
   <div class="flt-caja"><table class="flt-t"><thead><tr><th>Trabajador</th><th>Días guardados</th><th>Importe</th></tr></thead><tbody>${van.map(p=>`<tr><td>${esc(fullName(p.w))}</td><td>${p.guardados} de ${p.dias.length}</td><td>${p.fallo?'Revisar en su ficha':'$'+money(p.importe)}</td></tr>`).join('')}</tbody></table></div>`;
  gl('pie').innerHTML='<button class="btn" id="flt-otra">← Volver a la rejilla</button><button class="btn dark" onclick="closeModal()">Listo</button>';gl('otra').onclick=()=>{l.solo=false;abrirLote({desde:l.desde});};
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
