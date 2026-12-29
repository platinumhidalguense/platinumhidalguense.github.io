/* Anulación del instrumento físico por RPC atómica, misma obligación e historia. Dos acciones separadas:
   «Cancelar sin reponer» (CANCELAR_SIN_REPOSICION) y «Cancelar y reponer» (PREPARAR/CONFIRMAR).
   Un cheque que ya estaba CANCELADO sin reposición sólo admite «Reponer»: no se vuelve a cancelar y la reposición
   se crea por el neto respaldado que informa el servidor (importe_reposicion). */
(function(root){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??'');
 const FRASE={REPOSICION:'CANCELAR Y CREAR REPOSICION',SIN_REPOSICION:'CANCELAR SIN REPOSICION'},MOTIVO_MINIMO=10;
 const TITULO={REPOSICION:'Cancelar cheque y crear reposición',SIN_REPOSICION:'Cancelar cheque sin reposición',CANCELADO:'Reponer cheque cancelado'};
 function crear(dep){
  const claves=new Map(),enCurso=new Map();
  async function llamar(a,p){const r=await dep.rpc('control_cancelar_reponer_cheque',{p_accion:a,p_datos:p});if(r.error)throw Object.assign(Error(textoError(r.error)),{sinRespuesta:!!globalThis.sinRespuesta?.(r.error)});if(!r.data?.estado)throw Error('La operación no devolvió confirmación. Reintenta el mismo cheque.');return r.data;}
  const ruta=(modo,paso)=>modo==='SIN_REPOSICION'?['CANCELAR_SIN_REPOSICION',{paso}]:[paso,{}];
  // La versión es la del servidor: el resumen trae `version`; la fila completa, updated_at.
  const version=q=>q.version??q.updated_at;
  function preparar(q,modo='REPOSICION'){const [a,extra]=ruta(modo,'PREPARAR');return llamar(a,{...extra,cheque_id:q.id,version:version(q)});}
  function confirmar(preparado,motivo,modo='REPOSICION'){
   const q=preparado.original,k=modo+'|'+q.id;if(enCurso.has(k))return enCurso.get(k);
   if(!claves.has(k))claves.set(k,dep.uuid());
   const [a,extra]=ruta(modo,'CONFIRMAR');
   const promesa=llamar(a,{...extra,cheque_id:q.id,version:version(q),operacion_id:claves.get(k),motivo,confirmacion:FRASE[modo]}).then(r=>{
    if(modo==='REPOSICION'&&['COMPLETO','EXISTENTE'].includes(r.estado)){
     // De un cancelado, la reposición lleva el neto respaldado que el servidor informó al preparar.
     const importe=preparado.reposicion_de_cancelado?Number(preparado.importe_reposicion):Number(q.importe);
     const s=r.reemplazo;if(r.original?.id!==q.id||r.original.estatus!=='CANCELADO'||!s?.id||s.reemplaza_cheque_id!==q.id||['obra_id','trabajador_id','nombre','no_trab','puesto','contratista','curp','semana','periodo','tipo_pago','cierre_id','lote_nomina_id'].some(k=>(s[k]??null)!==(q[k]??null))||!(importe>0)||Number(s.importe)!==importe)throw Error('Respuesta de reposición inconsistente. Actualiza sin repetir otra captura.');
    }
    if(modo==='SIN_REPOSICION'&&['CANCELADO','YA_CANCELADO','COMPLETO'].includes(r.estado)&&(r.original?.id!==q.id||r.original.estatus!=='CANCELADO'||r.reemplazo))throw Error('Respuesta de cancelación inconsistente. Actualiza antes de reintentar.');
    return r;
   }).finally(()=>enCurso.delete(k));enCurso.set(k,promesa);return promesa;
  }
  return Object.freeze({preparar,confirmar});
 }
 let servicio=null,vista=null;
 const puede=()=>typeof puedeEditarTrabajador==='function'&&puedeEditarTrabajador();
 const obtener=()=>servicio||(servicio=crear({rpc:(...a)=>sb.rpc(...a),uuid:()=>crypto.randomUUID()}));
 // La cancelación sin reposición devuelve un resumen del original: se combina con la fila local completa.
 function incorporar(r){
  for(const [tabla,x]of [['UPDATE',r.original],['INSERT',r.reemplazo]])if(x){
   const i=CHEQUES.findIndex(c=>c.id===x.id),{version,...resto}=x,fila=i>=0?{...CHEQUES[i],...resto,updated_at:version??x.updated_at??CHEQUES[i].updated_at}:x;
   root.PLATINUM_DATOS?.aplicar({table:'cheques',eventType:i>=0?'UPDATE':tabla,new:fila});
   const j=CHEQUES.findIndex(c=>c.id===x.id);if(j>=0)CHEQUES[j]=fila;else CHEQUES.push(fila);
  }
  if(typeof renderChqStats==='function')renderChqStats();root.PLATINUM_GESTION_CHEQUES?.refrescar();
 }
 const obligacionTexto=(o,verbo='queda')=>o?.id||o?.estado?`La obligación ${verbo} ${esc(textoEstado(o.estado||'pendiente').toLowerCase())}${o.saldo!=null?' con saldo $'+money(o.saldo):''}.`:'';
 // Sin modo, primero se elige entre las dos acciones; cada una tiene su propia confirmación concreta.
 function elegir(id,opciones={}){
  modal(`<section id="cr-elegir"><div class="m-head"><h2>Cancelar cheque</h2><button class="x" type="button" id="cr-elegir-cerrar" aria-label="Cerrar">×</button></div><div class="m-body">
   <p>Elige la acción. En ambos casos el cheque original conserva sus folios e historial y queda CANCELADO.</p>
   <div style="display:grid;gap:10px"><button type="button" class="btn" id="cr-sin-reponer"><b>Cancelar sin reponer</b><small style="display:block">No se crea otro cheque. La obligación vuelve a quedar pendiente para pagarse por otro medio.</small></button>
   <button type="button" class="btn" id="cr-reponer"><b>Cancelar y reponer</b><small style="display:block">Se crea una reposición PENDIENTE de la misma obligación, persona, centro, semana, concepto e importe.</small></button></div></div>
   <div class="m-foot"><button class="btn" type="button" id="cr-elegir-volver">Volver</button></div></section>`,'md');
  $('cr-elegir-cerrar').onclick=$('cr-elegir-volver').onclick=()=>closeModal();
  $('cr-sin-reponer').onclick=()=>cancelar(id,{...opciones,modo:'SIN_REPOSICION'});$('cr-reponer').onclick=()=>cancelar(id,{...opciones,modo:'REPOSICION'});
 }
 async function cancelar(id,opciones={}){
  if(!puede()){toast('No tienes permiso para operar cheques.','err');return;}
  if(vista?.ocupado){toast('La cancelación está en curso.','err');return;}
  const q=CHEQUES.find(c=>c.id===id&&c.obra_id===OBRA?.id&&!c.eliminado);if(!q){toast('Actualiza el listado del centro.','err');return;}
  // Un cheque ya cancelado no se cancela otra vez: sólo se repone.
  const yaCancelado=q.estatus==='CANCELADO';
  if(yaCancelado&&opciones.modo==='SIN_REPOSICION'){toast('El cheque ya está cancelado.','err');return;}
  const modo=yaCancelado?'REPOSICION':opciones.modo;if(!['REPOSICION','SIN_REPOSICION'].includes(modo))return elegir(id,opciones);
  const reponer=modo==='REPOSICION',v={obra:OBRA.id,usuario:USER.id,ocupado:false,modo};vista=v;
  modal(`<section id="cr-cheque" data-modo="${modo}"${yaCancelado?' data-cancelado="1"':''} style="display:flex;flex:1;flex-direction:column;min-height:0;overflow:hidden"><div class="m-head"><h2>${TITULO[yaCancelado?'CANCELADO':modo]}</h2></div><div class="m-body" style="overflow:auto"><div id="cr-detalle" role="status" aria-live="polite">Comprobando el instrumento, su respaldo y sus pagos…</div></div><div class="m-foot"><button class="btn" id="cr-volver">Volver</button><button class="btn danger" id="cr-confirmar" disabled>${yaCancelado?'Crear reposición':reponer?'Cancelar y crear reposición':'Cancelar sin reponer'}</button></div></section>`,'md');
  const host=$('cr-cheque'),valido=()=>vista===v&&host.isConnected&&OBRA?.id===v.obra&&USER?.id===v.usuario;
  const texto=$('cr-detalle'),confirmar=$('cr-confirmar'),volver=$('cr-volver');
  volver.onclick=()=>{if(!v.ocupado){vista=null;closeModal();}};
  // Estado final: se retira el botón de confirmar del DOM (no basta `hidden`, que el CSS de .btn puede anular) y el pie queda en «Cerrar».
  function finalizar(){v.terminado=true;confirmar.onclick=null;confirmar.disabled=true;confirmar.remove();volver.disabled=false;volver.textContent='Cerrar';}
  function resultado(r){
   if(!valido())return;
   if(r.estado==='BLOQUEADO_PAGO'||/^BLOQUEADO|PAGAD/.test(r.estado||'')){
    const ops=Array.isArray(r.operaciones)?r.operaciones:[];
    texto.innerHTML=`<p><b>${r.estado==='BLOQUEADO_PAGO'?'Existe una operación de pago que debe resolverse antes de crear otro cheque.':'La obligación ya está pagada o el cheque ya fue liquidado.'}</b></p><p>${esc(r.motivo||'Una obligación pagada por banco o con un cheque liquidado no admite otro instrumento: concilia o revisa el pago existente.')}</p>`+ops.map(p=>`<p>Operación ${esc(p.pago_id||p.evidencia_id||'')} · folio ${esc(p.folio||'sin folio')} · ${esc(fechaClara(p.fecha||'sin fecha'))} · $${money(p.importe)} · ${esc(p.estado||'aplicada')}<br>${esc(p.resolucion)}</p>`).join('');finalizar();return;
   }
   if(r.estado==='SUSTITUIDO_TRANSFERENCIA'){texto.textContent=r.motivo;finalizar();return;}
   if(!reponer&&['CANCELADO','YA_CANCELADO','COMPLETO'].includes(r.estado)){incorporar({original:r.original});texto.innerHTML=`<p><b>${r.estado==='YA_CANCELADO'||r.ya_aplicado||r.repetida?'Este cheque ya estaba cancelado.':'Cheque cancelado sin reposición.'}</b></p><p>Se conservaron sus folios e historial. ${obligacionTexto(r.obligacion)}</p>`;finalizar();return;}
   if(['COMPLETO','EXISTENTE'].includes(r.estado)){
    incorporar(r);texto.innerHTML=`<p><b>${r.estado==='EXISTENTE'?'Este cheque ya tiene reposición activa.':r.ya_aplicado?'Este cheque ya fue sustituido. Consulta su reposición.':r.reposicion_de_cancelado?'Reposición pendiente creada.':'Cheque cancelado. Reposición pendiente creada.'}</b></p><p>Se conservó el original y su historial. Reposición: ${esc(r.reemplazo.nombre)} · ${esc(r.reemplazo.semana)} · $${money(r.reemplazo.importe)} · ${esc(r.reemplazo.estatus)}.</p>`;
    finalizar();if(r.reemplazo.eliminado){texto.appendChild(document.createTextNode('La captura sucesora está retirada. Revisa su historial; este reintento conserva la operación original.'));return;}
    const abrir=document.createElement('button');abrir.className='btn dark';abrir.textContent=r.reemplazo.estatus==='PENDIENTE'?'Capturar nuevo cheque':'Abrir cheque de reposición';
    abrir.onclick=()=>{if(!valido())return;vista=null;openChequeForm(r.reemplazo.id);};texto.appendChild(abrir);return;
   }
   texto.textContent='El servidor respondió '+(r.estado||'sin estado')+'. Actualiza el listado antes de reintentar.';finalizar();
  }
  try{
   const preparado=await obtener().preparar(q,modo);if(!valido())return;
   if(preparado.estado==='EXISTENTE'&&reponer){incorporar(preparado);vista=null;openChequeForm(preparado.reemplazo.id);return;}
   if(preparado.estado!=='LISTO'){resultado(preparado);return;}
   const c={...q,...preparado.original},x=preparado.contexto||{},lugar=[x.centro||OBRA?.nombre,x.anio||opciones.ejercicio,c.semana,c.tipo_pago].filter(Boolean);
   if(preparado.reposicion_de_cancelado){
    const nuevo=Number(preparado.importe_reposicion),antes=Number(preparado.importe_original??c.importe);
    texto.innerHTML=`<p>El cheque <b>${esc(c.num_cheque)}</b>, consecutivo <b>${esc(c.consecutivo)}</b>, de <b>${esc(c.nombre)}</b>, correspondiente a <b>${esc(lugar.slice(0,-1).join(', '))} y ${esc(lugar.at(-1))}</b>, ya está <b>CANCELADO</b> y no tiene reposición. Se creará su reposición en estado <b>PENDIENTE</b> por <b>$${money(nuevo)}</b>, neto respaldado (${esc(preparado.respaldo||'respaldo fiscal')}), para capturar el nuevo número y consecutivo.</p>${nuevo!==antes?`<p>El cheque cancelado era por $${money(antes)}; la reposición usa el neto respaldado ($${money(nuevo-antes)} de diferencia).</p>`:''}${preparado.obligacion?`<p>${obligacionTexto(preparado.obligacion,'está')}</p>`:''}${Number(preparado.aplicaciones_a_retirar)>0?`<p>Se retirará${preparado.aplicaciones_a_retirar>1?'n':''} ${esc(preparado.aplicaciones_a_retirar)} aplicación(es) de pago del cheque cancelado.</p>`:''}<p>El cheque cancelado conserva sus folios e historial.</p><label>Motivo (${MOTIVO_MINIMO} caracteres o más)<input id="cr-motivo" maxlength="600" placeholder="Ej. reposición por error de cálculo"></label><p id="cr-error" role="alert"></p>`;
   }else texto.innerHTML=`<p>Se cancelará el cheque <b>${esc(c.num_cheque)}</b>, consecutivo <b>${esc(c.consecutivo)}</b>, de <b>${esc(c.nombre)}</b>, correspondiente a <b>${esc(lugar.slice(0,-1).join(', '))} y ${esc(lugar.at(-1))}</b>, por <b>$${money(c.importe)}</b>. ${reponer?'Se creará su reposición en estado <b>PENDIENTE</b> para capturar un nuevo número y consecutivo.':'<b>No se creará otro cheque</b>: la obligación vuelve a quedar pendiente para pagarse por otro medio.'}</p>${preparado.obligacion?`<p>${obligacionTexto(preparado.obligacion,'está')}</p>`:''}${Number(preparado.aplicaciones_a_retirar)>0?`<p>Se retirará${preparado.aplicaciones_a_retirar>1?'n':''} ${esc(preparado.aplicaciones_a_retirar)} aplicación(es) de pago de este cheque; la obligación vuelve a tener saldo.</p>`:''}<p>El original conservará sus folios e historial, incluida su entrega. Esta confirmación corresponde a un instrumento devuelto, rechazado o anulado, sin cobro efectivo.</p><label>Motivo (${MOTIVO_MINIMO} caracteres o más)<input id="cr-motivo" maxlength="600" placeholder="Ej. devolución por error físico"></label><p id="cr-error" role="alert"></p>`;
   confirmar.disabled=false;confirmar.onclick=async()=>{
    const campo=$('cr-motivo');if(v.ocupado||v.terminado||!campo||!confirmar.isConnected||!valido()||!puede())return;const motivo=campo.value.trim();if(motivo.length<MOTIVO_MINIMO){$('cr-error').textContent=`Describe el motivo de la ${preparado.reposicion_de_cancelado?'reposición':'cancelación'} (${MOTIVO_MINIMO} caracteres o más).`;return;}
    v.ocupado=true;volver.disabled=true;$('cr-error').textContent=preparado.reposicion_de_cancelado?'Creando la reposición…':reponer?'Cancelando el instrumento y preparando su reposición…':'Cancelando el instrumento…';
    // La ventana queda ocupada: Escape o el fondo no la cierran mientras el servidor responde.
    try{markWrite();await ocupado(confirmar,async()=>{const r=await obtener().confirmar(preparado,motivo,modo);if(valido())resultado(r);});}
    catch(e){if(valido())$('cr-error').textContent=e.sinRespuesta?`Se cortó la conexión y no sabemos si quedó guardado. Vuelve a presionar «${confirmar.textContent}»: no se va a repetir.`:e.message;}
    finally{v.ocupado=false;if(v.terminado)confirmar.disabled=true;if(valido())volver.disabled=false;}
   };
  }catch(e){if(valido()){texto.textContent=e.message;finalizar();}}
 }
 root.PLATINUM_CHEQUES_REPOSICION=Object.freeze({crear,cancelar});
})(window);
