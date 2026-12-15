/* Conciliador de aguinaldo: expediente propio por centro y ejercicio para la nómina extraordinaria (timbrado aparte).
   Mismo proceso que el Conciliador General, en cuatro pasos:
   1. Fotografía y NOI: la proyección de pago guardada como fotografía; el reporte NOI debe cuadrar al centavo (neto).
   2. Pagos BBVA: comprobantes individuales o globales, asociados por nombre y cuenta, asignados a la parte por fecha.
   3. Timbrados y pago: XML del CFDI (aguinaldo, SAT 002) por persona e identidad; PDF vinculado por UUID.
   4. Cheques: forma cheque o sin cuenta, por parte, con folio físico único; cierre del expediente.
   El servidor (control_conciliador_aguinaldo) repite todas las validaciones; aquí sólo se lee y se propone.
   Los pagos, timbrados y cheques de aguinaldo nunca se mezclan con los de la nómina semanal. */
(function(){
 'use strict';
 const r2=v=>redondearCentavos(Number(v)||0);
 const PASOS=[['Fotografía y NOI','Neto NOI = proyección'],['Pagos BBVA','Una o dos partes'],['Timbrados y pago','CFDI de la nómina extraordinaria'],['Cheques y cierre','Sin cuenta o forma cheque']];
 const ESTADO={COINCIDE:'Coincide',DIFERENCIA:'Diferencia',SIN_NOI:'Sin NOI',NOI_DUPLICADO:'NOI duplicado',FUERA_FOTOGRAFIA:'Fuera de la fotografía',NOI_EN_CERO:'NOI en cero',
  SIN_TIMBRAR:'Sin timbrar',PENDIENTE:'Pendiente',PARCIAL:'Parcial',PAGADO:'Pagado',EXCEDENTE:'Excedente',EN_FINIQUITO:'En finiquito (baja)'};
 const ESTADO_2A={RECALCULADO:'Recalculado',NUEVO:'Nuevo en la corrida',BAJA_FINIQUITO:'Baja: saldo en finiquito',BAJA_SIN_PAGO:'Baja sin 1ª parte',SIN_RECALCULO:'Sin recálculo (conserva total)',ERROR:'Revisar'};
 const UUID_RX=/[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}/i;
 let U=null,SEQ=0;
 const api=async(accion,datos)=>{const r=await sb.rpc('control_conciliador_aguinaldo',{p_accion:accion,p_datos:datos});if(r.error)throw Error(r.error.message);return r.data;};
 const rpc=async(fn,datos)=>{const r=await sb.rpc(fn,{p_datos:datos});if(r.error)throw Error(r.error.message);return r.data;};
 const rpcFiniquitos=async(accion,datos)=>{const r=await sb.rpc('control_finiquitos_aguinaldo_pagado',{p_accion:accion,p_datos:datos});if(r.error)throw Error(r.error.message);return r.data;};
 const $a=id=>$('cag-'+id),boton=(txt,acc,extra='',dis=false,dark=false)=>`<button type="button" class="btn${dark?' dark':''}" data-cag="${acc}" ${extra} ${dis?'disabled':''}>${txt}</button>`;
 const tabla=(h,rs,vacio='Sin registros.')=>ctrlTabla(h,rs,vacio);
 const $m=v=>v==null||v===''?'—':'$'+money(v);
 const vigente=u=>!!u&&U===u&&!!$('cag')&&OBRA?.id===u.obra;

 /* ---------- Núcleo sin estado (probado aparte) ---------- */
 // Fotografía por centro desde la proyección de pago (armarProyeccion de la corrida): mismos importes que el Excel.
 function fotografias(pr){
  if(pr?.interna||pr?.criterio==='30_UMA_COMPLETAS_INTERNO_V1'||pr?.filas?.some(x=>x.criterio_interno))throw Error('La proyección interna no sustituye la conciliación fiscal. Envía el cálculo fiscal desde la corrida.');
  if(!pr||!Array.isArray(pr.filas)||!pr.filas.length)throw Error('La proyección no tiene personas.');
  if((pr.p.componentes||'REGISTRADO')==='DIFERENCIAL')throw Error('El conciliador requiere el aguinaldo registrado (timbrado en NOI). Genera la corrida con «Aguinaldo registrado» o «Registrado y diferencial».');
  const porObra=new Map();
  for(const x of pr.filas){
   const mask=String(x.clabe||x.cuenta||'').replace(/\D/g,'').slice(-4),t=x.total;
   const item={trabajador_id:x.w.id,numero:x.w.no_trab??null,nombre:fullName(x.w),pago:x.pago,cuenta_mask:mask,
    bruto:r2(t.bruto),exento:r2(t.exento),gravado:r2(t.gravado),isr:r2(t.isr),neto:r2(t.neto),dif:r2(t.dif),transferir:r2(t.transferir),
    partes:x.partes.map((v,k)=>({parte:k+1,fecha:pr.fechas[k],bruto:r2(v.bruto),exento:r2(v.exento),gravado:r2(v.gravado),isr:r2(v.isr),neto:r2(v.neto),dif:r2(v.dif),transferir:r2(v.transferir)}))};
   if(!porObra.has(x.w.obra_id))porObra.set(x.w.obra_id,[]);porObra.get(x.w.obra_id).push(item);
  }
  return [...porObra.entries()].map(([obra_id,items])=>({obra_id,centro:OBRAS.find(o=>o.id===obra_id)?.nombre||'',ejercicio:pr.p.ejercicio,empresa_codigo:pr.empresa,
   snapshot:{version:'AG_CONCILIACION_V1',ejercicio:pr.p.ejercicio,empresa_codigo:pr.empresa,obra_id,componentes:pr.p.componentes||'REGISTRADO',metodo_isr:pr.p.metodo_isr,partes:pr.partes,fechas:pr.fechas,items}}));
 }
 // Reporte NOI de la nómina extraordinaria: mismo lector de encabezados y de identidad que el Conciliador General.
 function leerNOI(hojas,items,workers,obraId){
  const detectadas=hojas.map(h=>({h,layout:ctrlDetectarLayoutNOI(h.matriz)})).filter(x=>x.layout);
  const leidas=detectadas.flatMap(x=>ctrlExtraerFilasNOI(x.h.matriz,x.layout,x.h.nombre));
  if(!leidas.length)throw Error('No se localizaron número de trabajador y neto en el reporte NOI.');
  const cruces=ctrlCruzarIdentidadNOI(leidas,items.map(i=>({trabajador_id:i.trabajador_id,numero:i.numero,nombre:i.nombre})),workers,obraId);
  const rows=cruces.map(c=>({trabajador_id:c.w?.id||null,numero:c.n.no,nombre:c.n.nombre,neto_noi:r2(c.n.m),hoja:c.n.hoja,fila:c.n.fila}));
  const comparacion=items.map(i=>{const r=rows.filter(x=>x.trabajador_id===i.trabajador_id);
   return {numero:i.numero,nombre:i.nombre,platinum:i.neto,noi:r.length===1?r[0].neto_noi:null,diferencia:r.length===1?r2(i.neto-r[0].neto_noi):null,estado:!r.length?(i.finiquito?'EN_FINIQUITO':'SIN_NOI'):r.length>1?'NOI_DUPLICADO':r2(i.neto-r[0].neto_noi)===0?'COINCIDE':'DIFERENCIA'};})
   .concat(rows.filter(x=>!x.trabajador_id||!items.some(i=>i.trabajador_id===x.trabajador_id)).map(x=>({numero:x.numero,nombre:x.nombre,platinum:null,noi:x.neto_noi,diferencia:null,estado:x.neto_noi===0?'NOI_EN_CERO':'FUERA_FOTOGRAFIA'})));
  return {rows,comparacion,diferencias:comparacion.filter(c=>!['COINCIDE','NOI_EN_CERO','EN_FINIQUITO'].includes(c.estado)).length,hojas:detectadas.map(d=>d.h.nombre)};
 }
 // Comprobantes BBVA: lector por roles del Conciliador; asociación contra las personas de la fotografía.
 function leerBanco(texto,items,workers,fechas){
  const lectura=window.PLATINUM_CONCILIADOR_CORE.leerTradicional(texto,{});
  const ids=new Set(items.map(i=>i.trabajador_id)),personas=items.map(i=>({...(workers.find(w=>w.id===i.trabajador_id)||{}),id:i.trabajador_id,nombre:i.nombre}));
  const parteDe=f=>fechas.length<2||!f?1:Math.abs(new Date(f)-new Date(fechas[0]))<=Math.abs(new Date(f)-new Date(fechas[1]))?1:2;
  // Bajas posteriores al pago fuera de la fotografía (la corrida sólo trae activos): se proponen para agregarlas «en finiquito».
  const bajas=(workers||[]).filter(w=>String(w.estatus||'').toUpperCase()==='BAJA'&&w.fecha_baja&&!ids.has(w.id)).map(w=>({...w,nombre:fullName(w)}));
  // 14/12/2026: activos fuera de la fotografía (p. ej. altas posteriores al pago único): no se registran aquí, pero se dice quién
  // es para que el pago no quede como «sin asociar» sin explicación (entran con la segunda parte de la corrida recalculada).
  const fuera=(workers||[]).filter(w=>!ids.has(w.id)&&!w.eliminado&&String(w.estatus||'').toUpperCase()!=='BAJA').map(w=>({...w,nombre:fullName(w)}));
  const altaDe=w=>String((w.fecha_reingreso&&String(w.fecha_reingreso)>String(w.fecha_alta||'')?w.fecha_reingreso:w.fecha_alta)||'').slice(0,10)||null;
  const records=lectura.records.map(r=>{const asociacion=window.PLATINUM_CONCILIADOR_CORE.asociar(r,personas),tid=asociacion.trabajador_id&&ids.has(asociacion.trabajador_id)?asociacion.trabajador_id:null;
   let baja_fuera=null;
   if(!tid&&bajas.length&&r.estado==='EXITOSO'&&r.fecha){const a=window.PLATINUM_CONCILIADOR_CORE.asociar(r,bajas),w=a.estado==='COINCIDE'&&bajas.find(x=>x.id===a.trabajador_id);
    if(w&&String(w.fecha_baja).slice(0,10)>=String(r.fecha).slice(0,10))baja_fuera={trabajador_id:w.id,numero:w.no_trab,nombre:fullName(w),fecha_baja:w.fecha_baja,asociacion:a};}
   let fuera_fotografia=null;
   if(!tid&&!baja_fuera&&fuera.length){const a=window.PLATINUM_CONCILIADOR_CORE.asociar(r,fuera),w=a.trabajador_id&&fuera.find(x=>x.id===a.trabajador_id);
    if(w)fuera_fotografia={trabajador_id:w.id,numero:w.no_trab,nombre:fullName(w),alta:altaDe(w),estado:a.estado};}
   return {...r,asociacion,trabajador_id:tid,parte:parteDe(r.fecha),seleccionado:!!tid&&asociacion.estado==='COINCIDE'&&r.estado==='EXITOSO',...(baja_fuera?{baja_fuera}:{}),...(fuera_fotografia?{fuera_fotografia}:{})};});
  return {tipo:lectura.tipo,folio:lectura.folio||'',esperados:lectura.esperados,totalEsperado:lectura.totalEsperado,validacion:lectura.validacion,records};
 }
 // CFDI de nómina extraordinaria: lector XML del archivo de recibos + ISR retenido y tipo de nómina del propio XML.
 function leerCFDI(texto,items,workers){
  const x=window.PLATINUM_RESPALDO_RECIBO.extraerXML(texto,DOMParser);
  const ps=(x.concepto?.percepciones||[]),ag=ps.filter(p=>p.sat==='002'),otras=ps.filter(p=>p.sat!=='002'&&Number(p.gravado||0)+Number(p.exento||0)>0);
  if(!ag.length)throw Error('El CFDI no contiene aguinaldo (percepción SAT 002).');
  if(otras.length)throw Error('El CFDI incluye percepciones distintas al aguinaldo ('+otras.map(p=>p.sat).join(', ')+'): no es la nómina extraordinaria de aguinaldo.');
  const isr=(texto.match(/TotalImpuestosRetenidos\s*=\s*"([0-9]+(?:\.[0-9]{1,6})?)"/)||[])[1],tipo=(texto.match(/TipoNomina\s*=\s*"([A-Z])"/)||[])[1]||'';
  const norm=v=>String(v||'').toUpperCase().trim(),nss=v=>String(v||'').replace(/\D/g,'').padStart(11,'0');
  const candidatos=items.map(i=>workers.find(w=>w.id===i.trabajador_id)).filter(Boolean).filter(w=>(x.curp&&norm(w.curp)===norm(x.curp))||(x.rfc&&norm(w.rfc)===norm(x.rfc))||(x.nss&&String(w.nss||'').replace(/\D/g,'')&&nss(w.nss)===nss(x.nss)));
  if(candidatos.length!==1)throw Error(candidatos.length?'La identidad del CFDI coincide con varias personas: revisa las fichas.':'La CURP, RFC o NSS del CFDI no corresponde a nadie de esta fotografía.');
  const suma=k=>r2(ag.reduce((s,p)=>s+Number(p[k]||0),0));
  return {trabajador_id:candidatos[0].id,datos:{uuid:x.cfdi_uuid,curp:x.curp,rfc:x.rfc,nss:x.nss,fecha_pago:x.fecha_pago,periodo_inicio:x.periodo_inicio,periodo_fin:x.periodo_fin,tipo_nomina:tipo,
   rfc_emisor:x.rfc_emisor,percepciones:r2(x.percepciones+x.otros_pagos),deducciones:r2(x.deducciones),isr:r2(isr==null?x.deducciones:Number(isr)),neto:r2(x.neto),
   aguinaldo_gravado:suma('gravado'),aguinaldo_exento:suma('exento'),numero_empleado:x.numero_empleado_documento,folio:x.folio_interno}};
 }
 const uuidDePDF=texto=>(String(texto||'').match(UUID_RX)||[])[0]?.toUpperCase()||null;

 /* ---------- Archivo de originales (mismo bucket y permisos por centro) ---------- */
 async function subir(u,file,etapa){
  const buf=await file.arrayBuffer(),sha=await sha256Hex(buf);
  let a=await api('ARCHIVO_INICIAR',{expediente_id:u.id,etapa,nombre:file.name,sha256:sha,tamano:file.size,mime:file.type||''});
  if(['SUBIENDO','ERROR'].includes(a.estado)){
   const up=await sb.storage.from('conciliacion-nomina').upload(a.ruta,file,{upsert:false,contentType:file.type||undefined});
   if(up.error&&!/exist/i.test(up.error.message||'')){await api('ERROR_ARCHIVO',{expediente_id:u.id,archivo_id:a.id,error:up.error.message}).catch(()=>{});throw Error('No se pudo archivar '+file.name+': '+up.error.message);}
   a=await api('ARCHIVO_FINALIZAR',{expediente_id:u.id,archivo_id:a.id});
  }
  return {a,buf};
 }

 /* ---------- Pantallas ---------- */
 function encabezado(t){return `<div class="m-head"><h2>🎄 Conciliador de aguinaldo${t?' · '+esc(t):''}</h2><button class="x" onclick="closeModal()">×</button></div>`;}
 async function abrir(){
  if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}
  const seq=++SEQ,o=OBRA.id,d=await api('LISTAR',{obra_id:o});if(seq!==SEQ||o!==OBRA?.id)return;
  const ops=d.expedientes.map(x=>`<option value="${esc(x.id)}">Aguinaldo ${x.ejercicio} · folio ${x.folio} · ${esc(x.estado)} · ${x.personas} persona(s) · $${money(x.transferir)} · ${x.partes===2?'2 partes':'1 pago'}</option>`).join('');
  modal(encabezado(OBRA.nombre)+`<div class="m-body" id="cag-lista"><p>Un expediente por fotografía de pago: NOI, pagos BBVA, timbrados y cheques de la nómina extraordinaria. Sus pagos y cheques no se mezclan con la nómina semanal.</p>
   ${ops?`<label>Expediente</label><select id="cag-sel">${ops}</select><div style="display:flex;gap:8px;margin-top:12px">${boton('Continuar expediente','abrir-sel','',false,true)}</div>`:'<p class="fhint">Aún no hay expedientes de aguinaldo en este centro.</p>'}
   <p class="fhint" style="margin-top:14px">Para crear uno: Nómina → PTU / Aguinaldo → corrida → paso 4 «Proyección de pago» → «Enviar a conciliación». Si recalculas la corrida, vuelve a enviarla: una fotografía abierta sin pagos, timbrados ni cheques se reemplaza (la anterior queda cancelada, no se borra); con movimientos o ya conciliada, se continúa en su expediente.</p>
   <div style="margin-top:8px">${boton('Ir a la corrida de aguinaldo','corrida')}</div></div>`,'lg');
  $('cag-lista').addEventListener('click',e=>{const b=e.target.closest('[data-cag]');if(!b)return;
   if(b.dataset.cag==='abrir-sel')abrirExpediente($('cag-sel').value).catch(x=>toast(x.message,'err'));
   if(b.dataset.cag==='corrida'){closeModal();window.PLATINUM_AGUINALDO_UI?.abrir();}});
 }
 async function abrirExpediente(id,vista){
  const seq=++SEQ,o=OBRA?.id,d=await api('ABRIR',{expediente_id:id});if(seq!==SEQ||o!==OBRA?.id)return;
  U={id,obra:o,d,vista:vista||d.expediente.paso_actual,noi:null,banco:null,mensajes:[],candidatos:null,seleccion:new Set()};
  modal(encabezado(`${OBRA.nombre} · ${d.expediente.ejercicio} · folio ${d.expediente.folio}`)+`<div class="m-body" id="cag"><div id="cag-barra"></div><div id="cag-msg" class="fhint" role="status"></div><div id="cag-panel"></div></div>`,'lg');
  $('cag').addEventListener('click',e=>{const b=e.target.closest('[data-cag]');if(b&&!b.disabled)accion(b).catch(x=>{toast(x.message,'err');if($a('msg'))$a('msg').textContent=x.message;});});
  $('cag').addEventListener('change',e=>cambio(e).catch(x=>{toast(x.message,'err');if($a('msg'))$a('msg').textContent=x.message;}));
  pintar(U);
 }
 async function recargar(u,vista){const d=await api('ABRIR',{expediente_id:u.id});if(!vigente(u))return;u.d=d;if(vista)u.vista=vista;pintar(u);}
 function pintar(u){
  if(!vigente(u))return;
  const d=u.d,e=d.expediente,noi=d.resumen.noi,lect=d.solo_lectura;
  $a('barra').innerHTML=`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="flex:1">${esc(razonSocialEmpresa(e.empresa_codigo))} · <b>${esc(e.estado)}</b> · ${d.resumen.totales.personas} persona(s) · ${e.snapshot.partes===2?'2 partes: '+e.snapshot.fechas.map(fmtD).join(' y '):'pago '+fmtD(e.snapshot.fechas[0])} · huella ${esc(e.snapshot_sha256.slice(0,12))}</span>
   ${boton('Cambiar expediente','lista')}${!lect&&d.permisos.aprobar?boton('Cancelar expediente','cancelar-expediente'):''}</div>
   <nav class="cg-pasos" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:12px 0" aria-label="Etapas del conciliador de aguinaldo">${PASOS.map(([t,s],i)=>`<button type="button" class="cg-paso btn${i+1===u.vista?' dark':''}" data-cag="vista" data-paso="${i+1}" ${i>1&&!noi.cero?'disabled':''} aria-current="${i+1===u.vista?'step':'false'}"><b>${i+1}. ${t}</b><small style="display:block">${s}</small></button>`).join('')}</nav>`;
  $a('panel').innerHTML=[panelNOI,panelBanco,panelTimbrados,panelCheques][u.vista-1](u);
 }
 const totalesFila=t=>`<div class="stats"><div class="stat b"><div class="n">$${money(t.transferir)}</div><div class="l">A transferir</div></div><div class="stat a"><div class="n">$${money(t.isr)}</div><div class="l">ISR retenido</div></div><div class="stat g"><div class="n">$${money(t.pagado)}</div><div class="l">Pagado · ${t.pagados} de ${t.personas} completos</div></div><div class="stat"><div class="n">${t.timbrados_coinciden}</div><div class="l">CFDI que coinciden</div></div></div>`;
 function panelNOI(u){
  const d=u.d,n=d.resumen.noi,lect=d.solo_lectura,ex=d.expediente,guardada=ex.noi?.filas||[];
  const fila=c=>`<tr><td>${esc(c.numero??'')}</td><td>${esc(c.nombre||'')}</td><td>${$m(c.platinum)}</td><td>${$m(c.noi)}</td><td>${c.diferencia==null?'—':'$'+money(c.diferencia)}</td><td>${esc(ESTADO[c.estado]||c.estado)}</td></tr>`;
  return `<h3>1. Fotografía y conciliación NOI</h3>${totalesFila(d.resumen.totales)}
   <div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0"><b>${n.cero?'NOI guardado y comprobado: cero diferencias':n.guardado?'NOI guardado con '+n.diferencias+' diferencia(s): corrige NOI o la corrida y vuelve a leer':'Sin NOI guardado'}</b><br><span class="fhint">Se compara el neto de cada persona (aguinaldo − ISR) del reporte NOI de la nómina extraordinaria contra la fotografía, al centavo.</span></div>
   ${lect?'':'<label>Reporte NOI · Excel o CSV</label><input type="file" id="cag-noi" accept=".xlsx,.xls,.csv">'}
   ${u.noi?`<p><b>${esc(u.noi.nombre)}</b> · ${u.noi.lectura.comparacion.length} renglones · ${u.noi.lectura.diferencias} diferencia(s) · hojas ${esc(u.noi.lectura.hojas.join(', '))}</p>${tabla(['No.','Trabajador','Proyección (neto)','NOI','Diferencia','Estado'],u.noi.lectura.comparacion.map(fila))}<div class="cg-toolbar" style="margin-top:8px">${boton('Guardar conciliación NOI','guardar-noi','',false,true)}</div>`
    :guardada.length?`<details ${n.cero?'':'open'}><summary>Conciliación guardada</summary>${tabla(['No.','Trabajador','Proyección (neto)','NOI','Diferencia','Estado'],guardada.map(fila))}</details>`:''}
   <details><summary>Fotografía · ${ex.snapshot.items.length} persona(s)</summary>${tabla(['No.','Trabajador','Forma de pago','Aguinaldo','Exento','Gravado','ISR','Neto','Diferencial','A transferir',...ex.snapshot.fechas.map((f,k)=>'Parte '+(k+1)+' · '+fmtD(f))],
    ex.snapshot.items.map(i=>`<tr><td>${esc(i.numero??'')}</td><td>${esc(i.nombre)}</td><td>${esc(i.pago)}</td><td>${$m(i.bruto)}</td><td>${$m(i.exento)}</td><td>${$m(i.gravado)}</td><td>${$m(i.isr)}</td><td>${$m(i.neto)}</td><td>${$m(i.dif)}</td><td><b>${$m(i.transferir)}</b></td>${i.partes.map(p=>`<td>${$m(p.transferir)}</td>`).join('')}</tr>`))}</details>
   ${n.cero&&!lect?`<div class="cg-toolbar" style="margin-top:10px">${boton('Continuar a pagos BBVA →','vista','data-paso="2"',false,true)}</div>`
    :`<div class="cg-toolbar" style="margin-top:10px">${boton('Registrar pagos ya realizados (comprobantes BBVA) →','vista','data-paso="2"')}</div><p class="fhint">Los pagos que ya salieron del banco se registran aunque NOI siga pendiente; el avance del expediente, los timbrados y los cheques siguen exigiendo NOI en cero.</p>`}`;
 }
 function personaDe(u,tid){return u.d.resumen.personas.find(p=>p.trabajador_id===tid);}
 function panelBanco(u){
  const d=u.d,lect=d.solo_lectura,b=u.banco;
  const filas=b?b.lectura.records.map((r,i)=>{const p=r.trabajador_id&&personaDe(u,r.trabajador_id);return `<tr><td>${r.registrado?'✔':`<input type="checkbox" data-cag-rec="${i}" ${r.seleccionado?'checked':''} ${r.trabajador_id?'':'disabled'} style="width:auto">`}</td><td>${esc(r.titular||'')}<br><small>${esc(r.mask||r.cuenta||'')}</small></td><td>${esc(r.fecha||'')}</td><td>${esc(r.estado)}</td><td>$${money(r.importe)}</td>
   <td>${p?'#'+esc(p.numero)+' '+esc(p.nombre)+'<br><small>'+esc(r.asociacion.estado)+'</small>':r.fuera_fotografia?'<span style="color:var(--red)">Sin asociar · no está en la fotografía</span><br><small>#'+esc(r.fuera_fotografia.numero??'')+' '+esc(r.fuera_fotografia.nombre)+(r.fuera_fotografia.alta?' · alta '+fmtD(r.fuera_fotografia.alta):'')+'</small>':'<span style="color:var(--red)">Sin asociar · '+esc(r.asociacion.estado)+'</span>'}${r.trabajador_id&&r.asociacion.estado!=='COINCIDE'&&!r.registrado?`<label style="display:block;font-weight:400"><input type="checkbox" data-cag-ident="${i}" ${r.confirmar_identidad?'checked':''} style="width:auto"> Confirmo identidad y cuenta</label>`:''}</td>
   <td>${d.expediente.snapshot.partes===2?`<select data-cag-parte="${i}" ${r.registrado?'disabled':''}><option value="1" ${r.parte===1?'selected':''}>Parte 1</option><option value="2" ${r.parte===2?'selected':''}>Parte 2</option></select>`:'Pago único'}</td>
   <td>${p?$m(p.partes[(r.parte||1)-1]?.transferir):'—'}</td></tr>`;}):[];
  return `<h3>2. Pagos BBVA de la nómina extraordinaria</h3>${totalesFila(d.resumen.totales)}
   ${d.resumen.noi.cero?'':'<div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0"><b>NOI aún no está en cero.</b> Aquí sólo se registran pagos ya realizados (con fecha de hoy o anterior); el expediente no avanza hasta conciliar NOI.</div>'}
   ${u.colaBanco?.length?`<p class="fhint">${u.colaBanco.length} comprobante(s) más en espera: se leen al registrar el actual.</p>`:''}
   ${d.expediente.snapshot.partes===2?`<div class="cg-toolbar">${boton('Excel de dispersión · parte 2 ('+fmtD(d.expediente.snapshot.fechas[1])+')','excel-parte','data-parte="2"')}</div>`:''}
   <p>Se registra la evidencia de transferencias; este apartado no envía dinero al banco. Cada operación se asigna a la parte de pago más cercana a su fecha (se puede corregir). Los rechazos quedan separados.</p>
   ${lect?'':'<label>Comprobantes BBVA · PDF individual o global</label><input type="file" id="cag-banco" accept=".pdf" multiple>'}
   ${b?`<div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0"><b>${esc(b.nombre)}</b> · ${b.lectura.tipo} · ${b.lectura.records.length} operación(es)${b.lectura.validacion.ok?'':'<br><span style="color:var(--red)">'+esc(b.lectura.validacion.errores.join(' · '))+'</span>'}</div>
    ${avisoFueraFotografia(u)}
    ${(()=>{const xs=b.lectura.records.filter(r=>r.baja_fuera&&!r.trabajador_id);return xs.length?`<div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0"><b>${xs.length} pago(s) de baja(s) posteriores al pago que no están en la fotografía</b> (la corrida sólo trae activos): ${xs.map(r=>'#'+esc(r.baja_fuera.numero)+' '+esc(r.baja_fuera.nombre)+' · $'+money(r.importe)+' · baja '+fmtD(r.baja_fuera.fecha_baja)).join('; ')}.<br><span class="fhint">Se agregan «en finiquito» con lo pagado; su finiquito resta ese aguinaldo (hasta lo devengado; el excedente no se descuenta).</span>${lect?'':`<div class="cg-toolbar" style="margin-top:6px">${boton('Agregar '+xs.length+' baja(s) pagada(s) a la fotografía','agregar-bajas','',false,true)}</div>`}</div>`:'';})()}
    ${tabla(['','Titular / cuenta','Fecha','Estado','Importe','Persona','Parte','Esperado'],filas)}<div class="cg-toolbar" style="margin-top:8px">${boton('Registrar pagos seleccionados','importar-banco','',!b.lectura.validacion.ok,true)}</div>`:''}
   ${tablaPagos(u)}${panelFiniquitos(u)}`;
 }
 /* 14/12/2026: comprobantes de una fecha posterior al pago único (la segunda parte se pagó sin registrarla en la corrida) y personas
    que no están en la fotografía (altas posteriores): se explica la ruta en lugar de dejar renglones «sin asociar» sin motivo. */
 function avisoFueraFotografia(u){
  const b=u.banco,s=u.d.expediente.snapshot,rs=b.lectura.records.filter(r=>!r.registrado);
  const fuera=rs.filter(r=>r.fuera_fotografia&&!r.trabajador_id),lista=fuera.map(r=>'#'+esc(r.fuera_fotografia.numero??'')+' '+esc(r.fuera_fotografia.nombre)+(r.fuera_fotografia.alta?' (alta '+fmtD(r.fuera_fotografia.alta)+')':'')+' · $'+money(r.importe)).join('; ');
  const posteriores=s.partes!==2?[...new Set(b.lectura.records.filter(r=>r.estado==='EXITOSO'&&r.fecha&&String(r.fecha).slice(0,10)>s.fechas[0]).map(r=>String(r.fecha).slice(0,10)))].sort():[];
  const caja=h=>`<div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0">${h}</div>`;
  if(posteriores.length)return caja(`<b>Pagos del ${posteriores.map(fmtD).join(', ')}: posteriores al pago único del ${fmtD(s.fechas[0])} de esta fotografía</b> (por la fecha, es la segunda parte del aguinaldo).`
   +(fuera.length?`<br>${fuera.length} pago(s) de personas que no están en la fotografía: ${lista}.`:'')
   +`<br><span class="fhint">Registra la segunda parte: Nómina → PTU / Aguinaldo → corrida recalculada con un solo pago el ${fmtD(posteriores.at(-1))} → paso 4 → «Enviar a conciliación» → revisa y confirma la segunda parte (incluye las altas nuevas con su aguinaldo). Los pagos de esa fecha ya registrados aquí como pago único pasan solos a la parte 2. Después vuelve a cargar este comprobante para registrar los pendientes.</span>`);
  return fuera.length?caja(`<b>${fuera.length} pago(s) de personas que no están en esta fotografía</b>: ${lista}.<br><span class="fhint">Sólo se registran pagos de la fotografía. Si son altas posteriores, inclúyelas desde la corrida de aguinaldo (segunda parte o una fotografía nueva) y vuelve a cargar el comprobante.</span>`):'';
 }
 /* Bajas con aguinaldo ya pagado en esta nómina extraordinaria: el finiquito resta lo pagado (hasta lo devengado a la baja; lo
    pagado de más no se descuenta de otros conceptos). Los finiquitos registrados antes del pago se reexpiden aquí (sin pago aún). */
 const ESTADO_FIN={ACTUALIZAR:'Por actualizar',AL_CORRIENTE:'Al corriente',BLOQUEADO:'Revisar'};
 function panelFiniquitos(u){
  const f=u.finiquitos,lect=u.d.solo_lectura;
  const filas=f?f.filas.map(x=>`<tr><td>#${esc(x.numero??'')} ${esc(x.nombre||'')}</td><td>${fmtD(x.fecha_baja)}</td><td>${$m(x.pagado_extraordinaria)}</td><td>${$m(x.aguinaldo_antes)}</td><td>${$m(x.aguinaldo_despues)}</td><td>${Number(x.excedente_no_descontado)>0?$m(x.excedente_no_descontado):'—'}</td><td>${$m(x.monto_actual)}</td><td><b>${$m(x.monto_nuevo)}</b></td><td>${esc(ESTADO_FIN[x.estado]||x.estado)}${x.motivo?'<br><small>'+esc(x.motivo)+'</small>':''}</td></tr>`):[];
  return `<h4 style="margin-top:14px">Finiquitos de bajas con aguinaldo pagado</h4>
   <p class="fhint">El aguinaldo del finiquito se recalcula a la fecha de baja y se le resta lo pagado en esta nómina extraordinaria. Si lo pagado excede lo devengado, el aguinaldo del finiquito queda en $0 y el excedente no se descuenta de otros conceptos. Sólo se actualizan finiquitos sin pago (cheque pendiente o sin cheque).</p>
   <div class="cg-toolbar">${boton(f?'Volver a revisar':'Revisar finiquitos','finiquitos-revisar')}${f&&f.por_actualizar&&f.puede_confirmar&&!lect?boton(`Actualizar ${f.por_actualizar} finiquito(s)`,'finiquitos-actualizar','',false,true):''}</div>
   ${f?(f.filas.length?tabla(['No. / trabajador','Baja','Pagado aguinaldo','Aguinaldo antes','Aguinaldo finiquito','Pagado de más (no se descuenta)','Finiquito actual','Finiquito nuevo','Situación'],filas)
    +(f.por_actualizar&&!f.puede_confirmar?'<p class="fhint">Actualizar requiere administración o la contadora autorizada (corrige el importe de cheques pendientes).</p>':'')
    :'<p class="fhint">No hay bajas con aguinaldo pagado en esta nómina antes de su fecha de baja.</p>'):''}`;
 }
 function tablaPagos(u){
  const d=u.d,dos=d.expediente.snapshot.partes===2;
  return `<h4>Pagos por persona</h4>${tabla(['No. / trabajador','Forma','A transferir',...(dos?['Parte 1','Parte 2']:[]),'Pagado','Situación'],d.resumen.personas.map(p=>`<tr><td>#${esc(p.numero)} ${esc(p.nombre)}</td><td>${esc(p.pago)}</td><td>${$m(p.transferir)}</td>${dos?p.partes.map((x,k)=>`<td>${$m(p.pagado_partes[k])} de ${$m(x.transferir)}</td>`).join(''):''}<td>${$m(p.pagado)}</td><td>${esc(ESTADO[p.estado_pago])}${p.rechazados?' · '+p.rechazados+' rechazado(s)':''}</td></tr>`))}
   <details><summary>Operaciones registradas · ${d.pagos.length}</summary>${tabla(['Fecha','Persona','Parte','Medio','Estado','Importe','Folio'],d.pagos.map(p=>{const x=personaDe(u,p.trabajador_id);return `<tr><td>${fmtD(p.fecha_pago)}</td><td>${x?'#'+esc(x.numero)+' '+esc(x.nombre):''}</td><td>${p.parte}</td><td>${esc(p.medio)}</td><td>${esc(p.estado)}</td><td>$${money(p.importe)}</td><td>${esc(p.folio||'')}</td></tr>`;}))}</details>`;
 }
 function panelTimbrados(u){
  const d=u.d,lect=d.solo_lectura;
  return `<h3>3. Timbrados XML/PDF y pago</h3>${totalesFila(d.resumen.totales)}
   <p>Se compara el CFDI de la nómina extraordinaria (aguinaldo SAT 002, ISR y neto) contra la fotografía, y el pago aplicado contra lo que se debía transferir. El XML identifica a la persona por CURP, RFC o NSS; el PDF se vincula por su UUID. Al registrarse, la corrida de aguinaldo lo reconoce como pagado y como exención consumida.</p>
   ${lect?'':'<label>CFDI · XML y PDF (varios a la vez)</label><input type="file" id="cag-cfdi" accept=".xml,.pdf" multiple>'}
   ${u.mensajes.length?`<ul class="fhint">${u.mensajes.map(m=>`<li style="color:${m.ok?'var(--green)':'var(--red)'}">${esc(m.texto)}</li>`).join('')}</ul>`:''}
   ${tabla(['No. / trabajador','Aguinaldo proyección','Aguinaldo CFDI','ISR proyección','ISR CFDI','Neto proyección','Neto CFDI','PDF','CFDI','A transferir','Pagado','Pago'],d.resumen.personas.map(p=>`<tr><td>#${esc(p.numero)} ${esc(p.nombre)}</td><td>${$m(p.bruto)}</td><td>${$m(p.timbrado_bruto)}</td><td>${$m(p.isr)}</td><td>${$m(p.timbrado_isr)}</td><td>${$m(p.neto)}</td><td>${$m(p.timbrado_neto)}</td><td>${p.timbrados?(p.timbrado_pdf?'✔':'Falta'):'—'}</td><td><b>${esc(ESTADO[p.estado_timbrado])}</b>${p.cfdi.map(c=>`<br><small>${esc(c.uuid)}</small>${!lect&&d.permisos.aprobar?boton('Anular','anular-timbrado',`data-id="${esc(c.id)}"`):''}`).join('')}</td><td>${$m(p.transferir)}</td><td>${$m(p.pagado)}</td><td>${esc(ESTADO[p.estado_pago])}</td></tr>`))}
   ${!lect?`<div class="cg-toolbar" style="margin-top:10px">${boton('Continuar a cheques y cierre →','vista','data-paso="4"',false,true)}</div>`:''}`;
 }
 function panelCheques(u){
  const d=u.d,lect=d.solo_lectura,c=u.candidatos,aprobar=d.permisos.aprobar;
  const cheques=d.resumen.personas.flatMap(p=>p.cheques.map(q=>({...q,p})));
  const listos=d.resumen.personas.every(p=>p.estado_timbrado==='COINCIDE'&&p.estado_pago==='PAGADO')&&!cheques.some(q=>q.estatus==='PENDIENTE');
  return `<h3>4. Cheques y cierre</h3>${totalesFila(d.resumen.totales)}
   <p>Candidatos: personas con forma de pago cheque o sin cuenta, una por parte, con su CFDI timbrado que coincide con la fotografía y sin pago en esa parte. El folio físico no puede repetirse con cheques de nómina ni de aguinaldo del centro.</p>
   <div class="cg-toolbar">${boton('Actualizar candidatos','candidatos')}${!lect&&aprobar&&c?boton('Confirmar cheques seleccionados','confirmar-cheques','',!u.seleccion.size,true):''}</div>
   ${c?tabla(['','No. / trabajador','Parte','Fecha','Importe','Situación'],c.filas.map((f,i)=>`<tr><td>${f.elegible&&!lect&&aprobar?`<input type="checkbox" data-cag-cand="${i}" ${u.seleccion.has(i)?'checked':''} style="width:auto">`:''}</td><td>#${esc(f.numero)} ${esc(f.nombre)}</td><td>${f.parte}</td><td>${fmtD(f.fecha)}</td><td>$${money(f.importe)}</td><td>${esc(f.motivo)}</td></tr>`),'Nadie se paga con cheque en este expediente.'):'<p class="fhint">Consulta los candidatos para revisar quién requiere cheque.</p>'}
   <h4>Cheques de aguinaldo</h4>${tabla(['No. / trabajador','Parte','Importe','Estado','Número / consecutivo',''],cheques.map(q=>`<tr><td>#${esc(q.p.numero)} ${esc(q.p.nombre)}</td><td>${q.parte}</td><td>$${money(q.importe)}</td><td>${esc(q.estatus)}</td><td>${esc([q.num_cheque,q.consecutivo].filter(Boolean).join(' / ')||'—')}</td>
    <td>${lect?'':(q.estatus==='PENDIENTE'?boton('Expedir','expedir',`data-id="${esc(q.id)}"`):'')+(q.estatus==='EXPEDIDO'?boton('Entregado','entregar',`data-id="${esc(q.id)}"`):'')+((q.estatus==='PENDIENTE'||aprobar)?boton('Cancelar','cancelar-cheque',`data-id="${esc(q.id)}"`):'')}</td></tr>`),'Sin cheques de aguinaldo.')}
   <h4>Cierre del expediente</h4><p class="fhint">Se cierra cuando cada persona tiene su CFDI coincidente y su pago completo (transferencias y cheques expedidos), sin cheques pendientes.</p>
   ${!lect&&aprobar?boton('Cerrar expediente conciliado','cerrar','',!listos,true):lect?'<p><b>Expediente '+esc(d.expediente.estado.toLowerCase())+'.</b></p>':'<p class="fhint">El cierre lo realiza administración o contabilidad.</p>'}`;
 }

 /* ---------- Acciones ---------- */
 async function cambio(e){
  const u=U;if(!vigente(u))return;const t=e.target;
  if(t.id==='cag-noi'&&t.files?.[0])return cargarNOI(u,t.files[0]);
  if(t.id==='cag-banco'&&t.files?.length)return cargarBanco(u,[...t.files]);
  if(t.id==='cag-cfdi'&&t.files?.length)return cargarCFDI(u,[...t.files]);
  if(t.dataset.cagRec!=null){u.banco.lectura.records[Number(t.dataset.cagRec)].seleccionado=t.checked;return;}
  if(t.dataset.cagIdent!=null){u.banco.lectura.records[Number(t.dataset.cagIdent)].confirmar_identidad=t.checked;return;}
  if(t.dataset.cagParte!=null){u.banco.lectura.records[Number(t.dataset.cagParte)].parte=Number(t.value);pintar(u);return;}
  if(t.dataset.cagCand!=null){const i=Number(t.dataset.cagCand);if(t.checked)u.seleccion.add(i);else u.seleccion.delete(i);pintar(u);}
 }
 async function cargarNOI(u,file){
  $a('msg').textContent='Archivando y leyendo '+file.name+'…';
  const {a,buf}=await subir(u,file,1);if(!vigente(u))return;
  const wb=XLSX.read(buf,{type:'array'}),hojas=wb.SheetNames.map(nombre=>({nombre,matriz:XLSX.utils.sheet_to_json(wb.Sheets[nombre],{header:1,defval:'',raw:true,blankrows:true})}));
  const lectura=leerNOI(hojas,u.d.expediente.snapshot.items,WORKERS,u.obra);
  const g=await api('PROPUESTA',{expediente_id:u.id,archivo_id:a.id,revision:a.revision,propuesta:{tipo:'NOI',snapshot_sha256:u.d.expediente.snapshot_sha256,rows:lectura.rows,hojas:lectura.hojas}});
  if(!vigente(u))return;u.noi={archivo:g,nombre:file.name,lectura};pintar(u);
  $a('msg').textContent=`Reporte leído y comparado: ${lectura.comparacion.length} renglones, ${lectura.diferencias} diferencia(s). Pendiente de guardar.`;
 }
 async function cargarBanco(u,files){
  for(const file of files){
   $a('msg').textContent='Archivando y leyendo '+file.name+'…';
   const {a,buf}=await subir(u,file,2);if(!vigente(u))return;
   if(a.estado==='APLICADO'){toast(file.name+': ya registrado.','ok');continue;}
   const texto=await pdfBytesToText(new Uint8Array(buf)),ex=u.d.expediente.snapshot;
   const lectura=leerBanco(texto,ex.items,WORKERS,ex.fechas),previa=Array.isArray(a.propuesta?.records)?a.propuesta.records:[],ya=previa.filter(r=>r.registrado).length;
   if(ya)lectura.records=conservarRegistrados(previa,lectura.records);
   const g=await api('PROPUESTA',{expediente_id:u.id,archivo_id:a.id,revision:a.revision,propuesta:lectura});
   if(!vigente(u))return;u.banco={archivo:g,nombre:file.name,lectura};pintar(u);
   $a('msg').textContent=`${file.name}: ${lectura.records.length} operación(es)${ya?' ('+ya+' ya registradas)':''}. Revisa la selección y registra.`;
   const resto=files.slice(files.indexOf(file)+1);u.colaBanco=resto;if(resto.length){pintar(u);break;}// una lectura a la vez: se revisa y registra antes de la siguiente
  }
 }
 /* Un comprobante con parte de sus operaciones ya registradas se vuelve a leer (p. ej. después de agregar personas a la
    fotografía): las registradas se conservan intactas (el servidor lo exige) y sólo las pendientes toman la lectura nueva. */
 const claveOperacion=r=>[String(r.fecha||''),Number(r.importe||0).toFixed(2),String(r.titular||'').trim().toUpperCase(),String(r.mask||r.cuenta||'').replace(/\D/g,'').slice(-4)].join('|');
 function conservarRegistrados(previa,nuevos){
  if(previa.length!==nuevos.length||previa.some((r,i)=>r.registrado&&claveOperacion(r)!==claveOperacion(nuevos[i])))
   throw Error('Este comprobante ya tiene operaciones registradas y la nueva lectura no coincide renglón por renglón; no se vuelve a leer.');
  return nuevos.map((r,i)=>previa[i].registrado?previa[i]:r);
 }
 async function importarBanco(u){
  const b=u.banco;if(!b)return;
  const g=await api('PROPUESTA',{expediente_id:u.id,archivo_id:b.archivo.id,revision:b.archivo.revision,propuesta:b.lectura});
  const r=await api('IMPORTAR_BANCO',{expediente_id:u.id,archivo_id:g.id,revision:g.revision,confirmar:true});
  toast(r.repetido?'El comprobante ya estaba registrado.':`${r.importados} pago(s) registrados${r.reutilizados?' · '+r.reutilizados+' vinculados a existentes':''}.`,'ok');
  u.banco=null;await recargar(u,2);
  const cola=u.colaBanco||[];u.colaBanco=[];if(cola.length&&vigente(u))await cargarBanco(u,cola);
 }
 async function cargarCFDI(u,files){
  u.mensajes=[];const xml=files.filter(f=>/\.xml$/i.test(f.name)),pdf=files.filter(f=>/\.pdf$/i.test(f.name)),ex=u.d.expediente.snapshot;
  for(const file of [...xml,...pdf]){
   try{
    $a('msg').textContent='Archivando y leyendo '+file.name+'…';
    const {a,buf}=await subir(u,file,3);if(!vigente(u))return;
    if(/\.xml$/i.test(file.name)){
     const c=leerCFDI(new TextDecoder().decode(buf),ex.items,WORKERS);
     const r=await api('REGISTRAR_TIMBRADO',{expediente_id:u.id,archivo_id:a.id,trabajador_id:c.trabajador_id,datos:c.datos});
     const p=personaDe(u,c.trabajador_id);u.mensajes.push({ok:true,texto:`${file.name}: #${p?.numero} ${p?.nombre} · UUID ${c.datos.uuid} · ${r.repetido?'ya registrado':ESTADO[r.estado_timbrado]||r.estado_timbrado}`});
    }else{
     const uuid=uuidDePDF(await pdfBytesToText(new Uint8Array(buf)));if(!uuid)throw Error('El PDF no muestra un UUID (folio fiscal).');
     await api('VINCULAR_PDF',{expediente_id:u.id,archivo_id:a.id,uuid});u.mensajes.push({ok:true,texto:`${file.name}: PDF vinculado al UUID ${uuid}`});
    }
   }catch(e){u.mensajes.push({ok:false,texto:file.name+': '+e.message});}
  }
  await recargar(u,3);
 }
 async function accion(b){
  const u=U;if(!vigente(u))return;const a=b.dataset.cag;
  if(a==='lista')return abrir();
  if(a==='vista'){const paso=Number(b.dataset.paso),consulta=paso===2&&!u.d.resumen.noi.cero;if(!u.d.solo_lectura&&!consulta&&paso!==u.d.expediente.paso_actual){const r=await api('PASO',{expediente_id:u.id,paso,revision:u.d.expediente.revision});u.d.expediente.paso_actual=r.paso_actual;u.d.expediente.revision=r.revision;}
   u.vista=paso;if(paso===4&&!u.candidatos)u.candidatos=await api('CANDIDATOS',{expediente_id:u.id});return pintar(u);}
  if(a==='guardar-noi'){const n=u.noi;if(!n)return;const r=await api('GUARDAR_NOI',{expediente_id:u.id,archivo_id:n.archivo.id,revision:n.archivo.revision});
   toast(r.cero?'Conciliación NOI guardada: cero diferencias.':`NOI guardado con ${r.diferencias} diferencia(s).`,r.cero?'ok':'err');u.noi=null;return recargar(u,1);}
  if(a==='importar-banco')return importarBanco(u);
  if(a==='agregar-bajas'){const b=u.banco,xs=b?b.lectura.records.filter(r=>r.baja_fuera&&!r.trabajador_id):[];if(!xs.length)return;
   const datos={expediente_id:u.id,revision:u.d.expediente.revision,filas:xs.map(r=>({trabajador_id:r.baja_fuera.trabajador_id,importe:Number(r.importe).toFixed(2),fecha:String(r.fecha).slice(0,10)}))};
   const v=await rpcBajas('PREVISUALIZAR',datos);
   if(v.errores)throw Error('No se pueden agregar: '+v.filas.filter(f=>f.estado==='ERROR').map(f=>'#'+(f.numero??'?')+' '+f.motivo).join('; '));
   if(!v.puede_confirmar)throw Error('Agregar personas a la fotografía requiere administración o contabilidad.');
   if(!confirm(`Agregar a la fotografía ${xs.length} baja(s) que cobraron su aguinaldo (${v.filas.map(f=>'#'+f.numero+' $'+money(f.importe)).join(', ')})? Quedan «en finiquito»; si ya había NOI guardado se vuelve a cargar.`))return;
   await rpcBajas('CONFIRMAR',{...datos,huella:v.huella});
   for(const r of xs){r.trabajador_id=r.baja_fuera.trabajador_id;r.asociacion=r.baja_fuera.asociacion;r.seleccionado=true;delete r.baja_fuera;}
   toast(xs.length+' baja(s) agregadas a la fotografía. Registra ahora los pagos seleccionados.','ok');return recargar(u,2);}
  if(a==='excel-parte')return excelParte(u,Number(b.dataset.parte)-1);
  if(a==='finiquitos-revisar'){u.finiquitos=await rpcFiniquitos('PREVISUALIZAR',{obra_id:u.obra,ejercicio:u.d.expediente.ejercicio});return pintar(u);}
  if(a==='finiquitos-actualizar'){const f=u.finiquitos;if(!f)return;const xs=f.filas.filter(x=>x.estado==='ACTUALIZAR');if(!xs.length)throw Error('No hay finiquitos por actualizar.');
   const dif=xs.reduce((s,x)=>s+Number(x.monto_actual)-Number(x.monto_nuevo),0);
   if(!confirm(`Actualizar ${xs.length} finiquito(s): el aguinaldo ya pagado se resta y el total baja $${money(dif)}. Se crea una nueva revisión de cada papel (la anterior se conserva), se corrige la ficha y el cheque pendiente. ¿Continuar?`))return;
   const r=await rpcFiniquitos('CONFIRMAR',{obra_id:u.obra,ejercicio:u.d.expediente.ejercicio,huella:f.huella,trabajadores:xs.map(x=>x.trabajador_id)});
   toast(r.actualizados+' finiquito(s) actualizados con el aguinaldo ya pagado.','ok');u.finiquitos=await rpcFiniquitos('PREVISUALIZAR',{obra_id:u.obra,ejercicio:u.d.expediente.ejercicio});return pintar(u);}
  if(a==='candidatos'){u.candidatos=await api('CANDIDATOS',{expediente_id:u.id});u.seleccion=new Set();return pintar(u);}
  if(a==='confirmar-cheques'){const c=u.candidatos,sel=[...u.seleccion].map(i=>c.filas[i]).filter(f=>f?.elegible);if(!sel.length)throw Error('Selecciona candidatos.');
   if(!confirm(`Crear ${sel.length} cheque(s) de aguinaldo por $${money(sel.reduce((s,f)=>s+Number(f.importe),0))}?`))return;
   const r=await api('CONFIRMAR_CHEQUES',{expediente_id:u.id,seleccion:sel.map(f=>({trabajador_id:f.trabajador_id,parte:f.parte})),huella:c.huella,confirmacion:'CONFIRMAR CHEQUES REVISADOS'});
   toast(r.creados+' cheque(s) pendientes de expedir.','ok');u.candidatos=null;u.seleccion=new Set();await recargar(u,4);u.candidatos=await api('CANDIDATOS',{expediente_id:u.id});return pintar(u);}
  if(a==='expedir'){const num=prompt('Número de cheque:');if(num==null)return;const con=prompt('Consecutivo:');if(con==null)return;
   await api('EXPEDIR_CHEQUE',{cheque_id:b.dataset.id,num_cheque:num.trim(),consecutivo:con.trim()});toast('Cheque expedido y registrado como pago.','ok');return recargar(u,4);}
  if(a==='entregar'){await api('ENTREGAR_CHEQUE',{cheque_id:b.dataset.id});return recargar(u,4);}
  if(a==='cancelar-cheque'){const motivo=prompt('Motivo de la cancelación (queda en la bitácora):');if(motivo==null)return;await api('CANCELAR_CHEQUE',{cheque_id:b.dataset.id,motivo:motivo.trim()});toast('Cheque cancelado; su folio queda ocupado.','ok');u.candidatos=null;return recargar(u,4);}
  if(a==='anular-timbrado'){const motivo=prompt('Motivo para anular el CFDI registrado:');if(motivo==null)return;await api('ANULAR_TIMBRADO',{expediente_id:u.id,timbrado_id:b.dataset.id,motivo:motivo.trim()});return recargar(u,3);}
  if(a==='cerrar'){if(!confirm('¿Cerrar el expediente como conciliado? Quedará de consulta.'))return;await api('CERRAR',{expediente_id:u.id});toast('Expediente de aguinaldo conciliado.','ok');return recargar(u,4);}
  if(a==='cancelar-expediente'){const motivo=prompt('Motivo para cancelar el expediente (sólo sin pagos, timbrados ni cheques):');if(motivo==null)return;
   const r=await sb.rpc('control_conciliador_aguinaldo_cancelar',{p_expediente:u.id,p_motivo:motivo.trim()});if(r.error)throw Error(r.error.message);toast('Expediente cancelado.','ok');return abrir();}
 }
 /* Desde la corrida (paso 4): una fotografía por centro con los mismos importes de la proyección. Antes de crear se consulta
    si alguna persona ya está en un expediente vigente del mismo ejercicio (misma razón social):
    - fotografía anterior ABIERTA del mismo centro y sin pagos, timbrados ni cheques → se reemplaza (administración o
      contabilidad; la anterior queda CANCELADA con su motivo y sus archivos, sin borrarse);
    - con movimientos, de otro centro o ya conciliada → no se crea otra (evita pagar dos veces) y se ofrece abrirla. */
 async function enviar(pr){
  const fs=fotografias(pr);
  const accesibles=fs.filter(f=>OBRAS.some(o=>o.id===f.obra_id));
  if(accesibles.length!==fs.length)throw Error('Hay personas de centros que tu usuario no ve.');
  const c=await rpc('control_conciliador_aguinaldo_conflictos',{empresa_codigo:pr.empresa,ejercicio:pr.p.ejercicio,
   fotografias:fs.map(f=>({obra_id:f.obra_id,trabajadores:f.snapshot.items.map(i=>i.trabajador_id)}))});
  const conflictos=c?.conflictos||[],bloqueos=conflictos.filter(x=>!x.reemplazable),reemplazos=conflictos.filter(x=>x.reemplazable);
  const describe=x=>`${x.centro}: aguinaldo ${pr.p.ejercicio} folio ${x.folio} (${String(x.estado).toLowerCase()}) con ${x.en_conflicto} de estas personas`;
  const segunda=pr.partes===1?bloqueos.filter(x=>x.estado==='ABIERTO'&&x.obra_id===x.obra_pedida&&Number(x.pagos)>0&&!Number(x.timbrados)&&!Number(x.cheques)):[];
  if(segunda.length&&segunda.length===bloqueos.length&&!reemplazos.length)return enviarSegundaParte(pr,fs,segunda);
  if(bloqueos.length){
   const texto='No se crea una nueva fotografía porque estas personas ya están en un expediente vigente:\n'+bloqueos.map(x=>'• '+describe(x)+'. '+x.motivo+'.').join('\n');
   const propio=bloqueos.find(x=>x.obra_id===OBRA?.id);
   if(propio&&confirm(texto+'\n\n¿Abrir el expediente folio '+propio.folio+'?')){closeModal();await abrirExpediente(propio.id);return [];}
   throw Error(texto.replace(/\n•?\s*/g,' '));
  }
  if(reemplazos.length&&!c.puede_reemplazar)throw Error('Ya existe una fotografía abierta con estas personas ('+reemplazos.map(describe).join('; ')+'). Sólo administración o contabilidad pueden reemplazarla por la corrida recalculada; mientras tanto puedes continuar en ese expediente.');
  const aviso=reemplazos.length?'\n\nReemplaza la fotografía anterior:\n'+reemplazos.map(x=>'• '+describe(x)+(x.archivos?` · ${x.archivos} archivo(s) cargado(s)`:'')).join('\n')
   +'\nLa anterior queda CANCELADA (no se borra; su NOI cargado se conserva como consulta) y tendrás que volver a cargar el reporte NOI en el nuevo folio.':'';
  if(!confirm(`${reemplazos.length?'Volver a enviar':'Crear'} ${fs.length} expediente(s) de conciliación de aguinaldo ${pr.p.ejercicio}:\n\n${fs.map(f=>`• ${f.centro}: ${f.snapshot.items.length} persona(s), $${money(f.snapshot.items.reduce((s,i)=>s+i.transferir,0))}`).join('\n')}\n\n${pr.partes===2?'Dos partes: '+pr.fechas.map(fmtD).join(' y '):'Pago único: '+fmtD(pr.fechas[0])}.${aviso}\n\n¿Continuar?`))return [];
  let motivo='';
  if(reemplazos.length){
   motivo=prompt('Motivo del reemplazo (queda en la bitácora):','Corrida de aguinaldo recalculada');if(motivo==null)return [];
   motivo=motivo.trim();if(motivo.length<5)throw Error('Escribe el motivo del reemplazo (mínimo 5 caracteres).');
  }
  const creados=[];
  for(const f of fs){
   const datos={obra_id:f.obra_id,empresa_codigo:f.empresa_codigo,ejercicio:f.ejercicio,snapshot:f.snapshot},ids=reemplazos.filter(x=>x.obra_id===f.obra_id).map(x=>x.id);
   const r=ids.length?await rpc('control_conciliador_aguinaldo_reemplazar',{...datos,reemplazar:ids,motivo}):await api('CREAR',datos);
   creados.push({...r,obra_id:f.obra_id,centro:f.centro});
  }
  const rem=creados.flatMap(x=>(x.reemplazados||[]).map(y=>x.centro+' folio '+y.folio));
  toast(`${creados.length} expediente(s) de aguinaldo creados: ${creados.map(c=>c.centro+' folio '+c.folio).join(', ')}.`+(rem.length?` Reemplazan a ${rem.join(', ')} (cancelado${rem.length>1?'s':''}).`:''),'ok');
  const aqui=creados.find(c=>c.obra_id===OBRA?.id);if(aqui){closeModal();await abrirExpediente(aqui.id,1);}
  return creados;
 }
 /* Segunda parte: el expediente de la 1ª parte (ya pagada, con sus comprobantes) recibe el total recalculado de la corrida:
    parte 1 = lo pagado, parte 2 = recalculado − pagado; bajas sólo con lo pagado («en finiquito»). Vista previa y confirmación. */
 async function enviarSegundaParte(pr,fs,segunda){
  const fecha=pr.fechas[0],res=[];
  for(const x of segunda){
   const f=fs.find(y=>y.obra_id===x.obra_id),d=await api('ABRIR',{expediente_id:x.id}),e=d.expediente;
   if(fecha<=e.snapshot.fechas[0])throw Error(`El folio ${x.folio} de ${x.centro} ya tiene pagos del ${fmtD(e.snapshot.fechas[0])}. Para registrar la segunda parte, genera la corrida con un solo pago en una fecha posterior.`);
   const datos={expediente_id:x.id,revision:e.revision,fecha,snapshot:f.snapshot};
   const v=await rpc2('PREVISUALIZAR',datos);res.push({x,f,datos,v,f1:e.snapshot.fechas[0]});
  }
  return new Promise((ok,mal)=>{
   const tablaV=r=>tabla(['No. / trabajador','Situación','Total anterior','Pagado 1ª parte','Total recalculado','2ª parte'],r.v.filas.map(f=>`<tr><td>#${esc(f.numero??'')} ${esc(f.nombre||'')}</td><td>${esc(ESTADO_2A[f.estado]||f.estado)}${f.motivo?'<br><small>'+esc(f.motivo)+'</small>':''}</td><td>${$m(f.total_antes)}</td><td>${$m(f.pagado)}</td><td>${$m(f.total)}</td><td><b>${$m(f.parte2)}</b></td></tr>`));
   const errores=res.reduce((s,r)=>s+r.v.errores,0),puede=res.every(r=>r.v.puede_confirmar);
   modal2(`<div class="m-head"><h2>🎄 Segunda parte del aguinaldo · pago ${fmtD(fecha)}</h2><button class="x" id="cag2-x">×</button></div><div class="m-body" id="cag2">${res.map(r=>`<h3>${esc(r.x.centro)} · folio ${r.x.folio}</h3>
     <p>Primera parte del ${fmtD(r.f1)} ya pagada: se toma de los comprobantes registrados. El total de cada persona es el aguinaldo recalculado de esta corrida (faltas y bajas de la semana); NOI debe traer ese total. Las bajas reciben sólo lo pagado y su saldo se calcula en el finiquito.</p>
     <div class="stats"><div class="stat b"><div class="n">$${money(r.v.resumen.parte2)}</div><div class="l">A transferir el ${fmtD(fecha)} · ${r.v.resumen.personas} persona(s)</div></div><div class="stat g"><div class="n">$${money(r.v.resumen.pagado)}</div><div class="l">Pagado en la 1ª parte</div></div><div class="stat"><div class="n">${r.v.resumen.recalculados}</div><div class="l">Recalculados</div></div><div class="stat a"><div class="n">${r.v.resumen.bajas}</div><div class="l">Bajas al finiquito</div></div><div class="stat"><div class="n">${r.v.resumen.sin_recalculo}</div><div class="l">Sin recálculo</div></div></div>
     ${r.v.resumen.pagos_segunda_parte?`<p class="fhint"><b>${r.v.resumen.pagos_segunda_parte} pago(s) del ${fmtD(fecha)} ya registrados</b> en este expediente como pago único pasan a la 2ª parte al confirmar (no se vuelven a registrar).</p>`:''}
     ${r.v.resumen.conservados_integro?`<p class="fhint" role="status"><b>${r.v.resumen.conservados_integro} persona(s) con pagos registrados conservan su total anterior</b>: el depósito íntegro de «Registrado y diferencial» (bruto NOI elevado) aplica sólo a quien no ha cobrado y a las altas nuevas.</p>`:''}
     ${(()=>{const sp=r.v.filas.filter(f=>['RECALCULADO','SIN_RECALCULO'].includes(f.estado)&&!(Number(f.pagado)>0)&&Number(f.total_antes)>0);
      return sp.length?`<p style="color:var(--red)"><b>${sp.length} persona(s) sin pago registrado de la 1ª parte</b> (${sp.slice(0,8).map(f=>'#'+esc(f.numero??'')+' '+esc(f.nombre||'')).join(', ')}${sp.length>8?'…':''}): su 2ª parte sería el total. Si ya se les pagó el ${fmtD(r.f1)}, cancela y registra antes ese comprobante en el paso 2.</p>`:'';})()}
     ${tablaV(r)}`).join('')}
     ${errores?`<p style="color:var(--red)">${errores} persona(s) con lo pagado mayor al recalculado: revísalas en la corrida antes de registrar la segunda parte.</p>`:''}
     ${!puede&&!errores?'<p class="fhint">Registrar la segunda parte requiere administración o contabilidad.</p>':''}</div>
     <div class="m-foot"><button type="button" class="btn" id="cag2-cancelar">Cancelar</button>${puede?'<button type="button" class="btn dark" id="cag2-ok">Registrar segunda parte</button>':''}</div>`,'lg');
   const cancelar=()=>{closeModal2();ok([]);};$('cag2-cancelar').onclick=cancelar;$('cag2-x').onclick=cancelar;
   if($('cag2-ok'))$('cag2-ok').onclick=async()=>{
    try{$('cag2-ok').disabled=true;const hechos=[];
     for(const r of res){const c=await rpc2('CONFIRMAR',{...r.datos,huella:r.v.huella});hechos.push({...c,id:c.expediente_id,obra_id:r.x.obra_id,centro:r.x.centro,segunda_parte:true});}
     toast(`Segunda parte registrada: ${hechos.map(h=>h.centro+' folio '+h.folio).join(', ')}. Carga ahora el reporte NOI de la nómina extraordinaria (aguinaldo total recalculado).`,'ok');
     const aqui=hechos.find(h=>h.obra_id===OBRA?.id);closeModal2();closeModal();if(aqui)await abrirExpediente(aqui.id,1);ok(hechos);
    }catch(x){if($('cag2-ok'))$('cag2-ok').disabled=false;toast(x.message,'err');mal(x);}
   };
  });
 }
 const rpcBajas=async(accion,datos)=>{const r=await sb.rpc('control_conciliador_aguinaldo_bajas_pagadas',{p_accion:accion,p_datos:datos});if(r.error)throw Error(r.error.message);return r.data;};
 const rpc2=async(accion,datos)=>{const r=await sb.rpc('control_conciliador_aguinaldo_segunda_parte',{p_accion:accion,p_datos:datos});if(r.error)throw Error(r.error.message);return r.data;};
 /* Dispersión de una parte (Excel): cuentas de la ficha y el neto a transferir de esa parte. */
 function excelParte(u,k){
  const ex=u.d.expediente,s=ex.snapshot,fecha=s.fechas[k],rows=[[`AGUINALDO ${ex.ejercicio} · PARTE ${k+1} DE ${s.partes} · PAGO ${fmtD(fecha)} · FOLIO ${ex.folio}`],['NO.','NOMBRE','FORMA DE PAGO','CUENTA','CLABE','BANCO','AGUINALDO TOTAL','PAGADO PARTES ANTERIORES','NETO A TRANSFERIR']];
  let total=0;
  for(const i of s.items){const p=i.partes[k];if(!p||!(Number(p.transferir)>0))continue;const w=WORKERS.find(x=>x.id===i.trabajador_id)||{};
   const antes=r2(i.partes.slice(0,k).reduce((a,x)=>a+Number(x.transferir),0));total=r2(total+Number(p.transferir));
   rows.push([i.numero??'',i.nombre,i.pago,String(w.cuenta||''),String(w.clabe||''),w.banco||'',Number(i.transferir),antes,Number(p.transferir)]);}
  rows.push(['','TOTAL','','','','','','',total]);
  const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=[{wch:7},{wch:38},{wch:15},{wch:16},{wch:20},{wch:14},{wch:16},{wch:18},{wch:16}];
  XLSX.utils.book_append_sheet(wb,ws,'PARTE '+(k+1));XLSX.writeFile(wb,`AGUINALDO_${ex.ejercicio}_FOLIO_${ex.folio}_PARTE_${k+1}_${String(fecha).split('-').reverse().join('-')}.xlsx`);
 }
 window.PLATINUM_CONCILIADOR_AGUINALDO=Object.freeze({abrir:()=>abrir().catch(e=>toast(e.message,'err')),abrirExpediente,enviar,
  _pruebas:Object.freeze({fotografias,leerNOI,leerBanco,leerCFDI,uuidDePDF,excelParte,estado:()=>U})});
})();
