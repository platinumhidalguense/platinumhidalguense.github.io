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
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??'');
 const r2=v=>redondearCentavos(Number(v)||0);
 const ESTILO='<style>#cag .cg-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}#cag h3,#cag h4{margin:14px 0 6px}#cag td .btn{margin:2px 6px 2px 0}#cag .cg-paso{display:block;height:auto;padding:9px 12px;text-align:left;white-space:normal;line-height:1.35}</style>';
 const PASOS=[['Fotografía y NOI','Neto NOI = proyección'],['Pagos BBVA','Una o dos partes'],['Timbrados y pago','Recibos del aguinaldo'],['Cheques y cierre','Sin cuenta o forma cheque']];
 const ESTADO={COINCIDE:'Coincide',DIFERENCIA:'Diferencia',SIN_NOI:'Sin NOI',NOI_DUPLICADO:'NOI duplicado',FUERA_FOTOGRAFIA:'Fuera de la fotografía',NOI_EN_CERO:'NOI en cero',
  SIN_TIMBRAR:'Sin timbrar',PENDIENTE:'Pendiente',PARCIAL:'Parcial',PAGADO:'Pagado',EXCEDENTE:'Excedente',EN_FINIQUITO:'En finiquito (baja)'};
 const ESTADO_2A={RECALCULADO:'Recalculado',NUEVO:'Nuevo en la corrida',BAJA_FINIQUITO:'Baja: saldo en finiquito',BAJA_SIN_PAGO:'Baja sin 1ª parte',SIN_RECALCULO:'Sin recálculo (conserva total)',ERROR:'Revisar',
  CICLO_ANTERIOR:'Reingreso: ciclo anterior cerrado (en finiquito)',CICLO_ANTERIOR_SIN_PAGO:'Reingreso sin 1ª parte (sale de la fotografía)'};
 const UUID_RX=/[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}/i;
 let U=null,SEQ=0;
 // Conserva el código del servidor: con código hubo respuesta; sin él no se sabe si alcanzó a guardar.
 const fallo=e=>Object.assign(Error(textoError(e)),{code:e?.code||''}),incierto=e=>!!globalThis.sinRespuesta?.(e);
 const api=async(accion,datos)=>{const r=await sb.rpc('control_conciliador_aguinaldo',{p_accion:accion,p_datos:datos});if(r.error)throw fallo(r.error);return r.data;};
 const rpc=async(fn,datos)=>{const r=await sb.rpc(fn,{p_datos:datos});if(r.error)throw fallo(r.error);return r.data;};
 const rpcDecl=async(accion,datos)=>{const r=await sb.rpc('control_conciliador_aguinaldo_dispersion',{p_accion:accion,p_datos:datos});if(r.error)throw fallo(r.error);return r.data;};
 const rpcFiniquitos=async(accion,datos)=>{const r=await sb.rpc('control_finiquitos_aguinaldo_pagado',{p_accion:accion,p_datos:datos});if(r.error)throw fallo(r.error);return r.data;};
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
  const porHoja=detectadas.map(x=>ctrlExtraerFilasNOI(x.h.matriz,x.layout,x.h.nombre)),leidas=porHoja.flat(),descartadas=porHoja.flatMap(f=>f.descartadas||[]);
  if(!leidas.length)throw Error('No se localizaron número de trabajador y neto en el reporte NOI.');
  const cruces=ctrlCruzarIdentidadNOI(leidas,items.map(i=>({trabajador_id:i.trabajador_id,numero:i.numero,nombre:i.nombre})),workers,obraId);
  const rows=cruces.map(c=>({trabajador_id:c.w?.id||null,numero:c.n.no,nombre:c.n.nombre,neto_noi:r2(c.n.m),hoja:c.n.hoja,fila:c.n.fila}));
  const comparacion=items.map(i=>{const r=rows.filter(x=>x.trabajador_id===i.trabajador_id);
   return {numero:i.numero,nombre:i.nombre,platinum:i.neto,noi:r.length===1?r[0].neto_noi:null,diferencia:r.length===1?r2(i.neto-r[0].neto_noi):null,estado:!r.length?(i.finiquito?'EN_FINIQUITO':'SIN_NOI'):r.length>1?'NOI_DUPLICADO':r2(i.neto-r[0].neto_noi)===0?'COINCIDE':'DIFERENCIA'};})
   .concat(rows.filter(x=>!x.trabajador_id||!items.some(i=>i.trabajador_id===x.trabajador_id)).map(x=>({numero:x.numero,nombre:x.nombre,platinum:null,noi:x.neto_noi,diferencia:null,estado:x.neto_noi===0?'NOI_EN_CERO':'FUERA_FOTOGRAFIA'})));
  return {rows,comparacion,diferencias:comparacion.filter(c=>!['COINCIDE','NOI_EN_CERO','EN_FINIQUITO'].includes(c.estado)).length,hojas:detectadas.map(d=>d.h.nombre),descartadas,previas:detectadas.flatMap(d=>d.h.matriz.slice(0,d.layout.fila))};
 }
 // Comprobantes BBVA: lector por roles del Conciliador; asociación contra las personas de la fotografía.
 // Comprobante general BBVA Net Cash «Nómina dispersión · Operación autorizada»: resumen del lote (cifra de control, número de
 // registros, fecha de aplicación y folio) sin detalle por persona. null si el texto no es ese resumen; detalle=true si trae
 // algún importe de operación, aunque no diga MXN: todo monto con dos decimales fuera de la descripción que no sea un
 // porcentaje, una fecha con puntos, una hora («10:40:23.12») ni un monto del resumen con su etiqueta (cifra de control,
 // comisión, IVA, total, saldo, poder, porcentaje); un detalle de una sola operación también cuenta.
 function leerComprobanteGeneral(texto){
  const t=String(texto||'').replace(/\s+/g,' ').trim();
  if(!/N[oó]mina\s+dispersi[oó]n/i.test(t)||!/Cifra de control/i.test(t)||!/N[uú]mero de registros/i.test(t))return null;
  const m=re=>(t.match(re)||[])[1]||'',limpio=v=>v.replace(/[^A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ .,/#()-]/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
  const fecha=v=>{const x=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);return x?`${x[3]}-${x[2].padStart(2,'0')}-${x[1].padStart(2,'0')}`:'';};
  // Cifra con dos decimales; miles con coma o espacio («123,456.78», «123 456.78»); «1,234.567» no es una cifra.
  const cifra=m(/Cifra de control\s*:?\s*\$?\s*((?:\d{1,3}(?:[, ]\d{3})+|\d+)\.\d{2})(?![\d.,])/i).replace(/[, ]/g,'');
  // Folio: sólo dígitos (no la etiqueta siguiente ni el texto pegado); folio único sin la etiqueta pegada («IPF…Estado» → «IPF…»;
  // sólo se quita la mayúscula final si con las minúsculas que siguen forma una etiqueta conocida).
  const etqSiguiente=/^(?:Detalle|Acci[oó]n|Fecha|Folio|Usuario|Contrato|BBVA|P[aá]gina|Porcentaje|Instrumento|Descripci[oó]n|Datos|CREO|FIRMO|ENVIO|AUTORIZO|Nombre|Cifra|N[uú]mero|Estado|Poder)$/i;
  const fu=/[Ff]olio\s+[uúUÚ]nico\s*:\s*([A-Z0-9-]{6,61})([a-zñáéíóú]*)/.exec(t),
   etqPegada=/^(?:Estado|Porcentaje|Fecha|Folio|Instrumento|Descripci[oó]n|Detalle|Operaci[oó]n|Usuario|Contrato|N[uú]mero|Cifra|Datos)$/,
   folioUnico=fu?(fu[2]&&etqPegada.test(fu[1].slice(-1)+fu[2])?fu[1].slice(0,-1):fu[1]):'';
  const etqResumen=a=>{const b=a.replace(/\s*:?\s*\$?\s*$/,'');return [b,b.replace(/(?:\s+[a-záéíóúñ]+){1,2}$/,'')]
    .some(c=>/\b(?:Cifra de control|Comisi[oó]n(?:es)?|IVA|Sub ?total|Total|Saldo|L[ií]mite|Poder|Porcentaje)$/i.test(c));},
   montoRe=/(^|[^\d.,])((?:\d{1,3}(?:[, ]\d{3})+|\d+)\.\d{2})(?!\d|[.,]\d|\s*%)/g,
   sinDesc=t.replace(/(Descripci[oó]n\s*:\s*).+?\s+(?=Cifra de control|Fecha de creaci[oó]n|N[uú]mero de registros|Fecha de aplicaci[oó]n)/i,'$1 ');
  let montos=0;for(let x;(x=montoRe.exec(sinDesc));){const antes=sinDesc.slice(Math.max(0,x.index-48),x.index+x[1].length);if(!etqResumen(antes)&&!/\d:$/.test(antes))montos++;}
  // Folio: una sola etiqueta «Folio:» (con valores distintos no se adivina), aunque venga pegada a un número.
  const folios=[...new Set([...t.matchAll(/(?:^|[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ])Folio\s*:\s*([0-9][0-9-]{2,39})(?![0-9-])/gi)].map(x=>x[1]))];
  const campos={folio:folios.length===1?folios[0]:'',folio_unico:folioUnico.length>=6&&folioUnico.length<=60?folioUnico:'',
   cifra_control:cifra?Number(cifra).toFixed(2):'',registros:m(/N[uú]mero de registros\s*:?\s*(\d{1,3}(?:,\d{3})+|\d{1,5})(?!\d|,\d)/i).replace(/,/g,''),
   fecha_aplicacion:fecha(m(/Fecha de aplicaci[oó]n\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i)),fecha_creacion:fecha(m(/Fecha de creaci[oó]n\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i)),
   descripcion:limpio(m(/Descripci[oó]n\s*:\s*(.+?)\s+(?:Cifra de control|Fecha de creaci[oó]n|N[uú]mero de registros|Fecha de aplicaci[oó]n)/i)),
   estado:limpio([...t.matchAll(/\b(?:Estado|ESTADO|estado)\s*:\s*([A-Za-zÁÉÍÓÚáéíóúÑñ]{3,30}(?:\s+[A-Za-zÁÉÍÓÚáéíóúÑñ]{1,20}){0,5})(?![A-Za-zÁÉÍÓÚáéíóúÑñ])/g)]
    .map(x=>{const w=x[1].split(/\s+/),i=w.findIndex(v=>etqSiguiente.test(v));return (i<0?w:w.slice(0,i)).join(' ');}).find(Boolean)||''),
   operacion:/Operaci[oó]n autorizada/i.test(t)?'Operación autorizada':''};
  const faltan=[['folio','el folio'],['cifra_control','la cifra de control'],['registros','el número de registros'],['fecha_aplicacion','la fecha de aplicación'],['estado','el estado']].filter(([k])=>!campos[k]).map(([,n])=>n);
  return {campos,faltan,texto:t,detalle:montos>0};
 }
 function leerBanco(texto,items,workers,fechas,ctx){
  const lectura=window.PLATINUM_CONCILIADOR_CORE.leerTradicional(texto,{});
  const ids=new Set(items.map(i=>i.trabajador_id)),personas=items.map(i=>({...(workers.find(w=>w.id===i.trabajador_id)||{}),id:i.trabajador_id,nombre:i.nombre}));
  const parteDe=f=>fechas.length<2||!f?1:Math.abs(new Date(f)-new Date(fechas[0]))<=Math.abs(new Date(f)-new Date(fechas[1]))?1:2;
  // Bajas posteriores al pago fuera de la fotografía (la corrida sólo trae activos): se proponen para agregarlas «en finiquito».
  const bajas=(workers||[]).filter(w=>String(w.estatus||'').toUpperCase()==='BAJA'&&w.fecha_baja&&!ids.has(w.id)).map(w=>({...w,nombre:fullName(w)}));
  // 14/12/2026: activos fuera de la fotografía (p. ej. altas posteriores al pago único): no se registran aquí, pero se dice quién
  // es para que el pago no quede como «sin asociar» sin explicación (entran con la segunda parte de la corrida recalculada).
  const fuera=(workers||[]).filter(w=>!ids.has(w.id)&&!w.eliminado&&String(w.estatus||'').toUpperCase()!=='BAJA').map(w=>({...w,nombre:fullName(w)}));
  const altaDe=w=>String((w.fecha_reingreso&&String(w.fecha_reingreso)>String(w.fecha_alta||'')?w.fecha_reingreso:w.fecha_alta)||'').slice(0,10)||null;
  // 21/12/2026: el pago es del ciclo de la persona que marca su fecha. Quien reingresó después de su pago en esta fotografía
  // está aquí por su ciclo anterior (ya acreditado en su finiquito): un pago desde su reingreso es de su ciclo nuevo y va en el
  // expediente de ese ciclo. En un expediente sólo de su ciclo vigente (todas sus fechas desde su ingreso o reingreso), un pago
  // anterior es de su ciclo anterior. Quién está sólo por su ciclo anterior lo dice el servidor (ABRIR, con la fecha real de
  // cada pago, sus pagos y cheques); sin ese dato se estima con las fechas programadas. El servidor aplica la misma regla.
  const dia=v=>String(v||'').slice(0,10);
  const ultimaFecha=f=>[...f].map(dia).filter(Boolean).sort().at(-1)||null;
  const caSrv=Array.isArray(ctx?.ciclo_anterior)?new Set(ctx.ciclo_anterior):null;
  const progDe=tid=>{const it=items.find(i=>i.trabajador_id===tid),ps=(it?.partes||[]).filter(p=>Number(p.transferir)>0||Number(p.bruto)>0).map(p=>dia(p.fecha)).filter(Boolean).sort();
   return ps.length?ps:[...(fechas||[])].map(dia).filter(Boolean).sort();};
  const ingresoDe=w=>dia(w.fecha_reingreso||w.fecha_alta)||null;
  const cicloDe=(tid,r)=>{const w=(workers||[]).find(x=>x.id===tid),f=dia(r.fecha);if(!w||!f)return {};
   const reing=dia(w.fecha_reingreso),dato=k=>({trabajador_id:w.id,numero:w.no_trab,nombre:fullName(w),fecha_ingreso:k});
   const ca=caSrv?caSrv.has(tid):!!(reing&&reing>(progDe(tid).at(-1)||''));
   if(ca)return reing&&f>=reing?{ciclo_nuevo:dato(reing)}:{};
   const ini=ingresoDe(w),prog=progDe(tid);return ini&&f<ini&&prog.length&&prog[0]>=ini?{ciclo_previo:dato(ini)}:{};};
  const ultima=ultimaFecha(fechas||[]);
  // 29/12/2026: el PDF de la nómina semanal del mismo día no se toma por aguinaldo. Si dice «semana 38» y no menciona aguinaldo,
  // sólo viene marcado lo que coincide al centavo con lo esperado (total de la parte o lo que falta de ella). Sin esa señal, un
  // importe menor puede ser una primera parte: viene marcado, con su nota y confirmación al registrar; uno mayor, no.
  // Igual si el banco lo abrevia («SEM 38», «NOMINASEM38») o si dice quincena.
  const esperado=(tid,parte,imp)=>{const v=items.find(i=>i.trabajador_id===tid)?.partes?.[parte-1]?.transferir;if(v==null)return true;
   const falta=r2(Number(v)-Number(ctx?.resumen?.personas?.find(p=>p.trabajador_id===tid)?.pagado_partes?.[parte-1]||0));
   return [r2(v),falta].includes(r2(imp))||!semanal&&!quincenal&&r2(imp)<falta;};
  const encabezado=sinAcento(texto),ordinaria=!/AGUINALD/.test(encabezado),semanal=ordinaria&&(encabezado.match(/(?:\b|NOMINA)SEM(?:ANA)?\.?\s*(?:NO\.?|NUM\.?|#)?\s*(\d{1,2})(?![\d\/])/)||[])[1]||null,
   quincenal=ordinaria&&!semanal&&/\b(?:QUINCENA|QNA)\b/.test(encabezado);
  const records=lectura.records.map(r=>{const asociacion=window.PLATINUM_CONCILIADOR_CORE.asociar(r,personas);let tid=asociacion.trabajador_id&&ids.has(asociacion.trabajador_id)?asociacion.trabajador_id:null;
   const ciclo=tid?cicloDe(tid,r):{};if(ciclo.ciclo_nuevo||ciclo.ciclo_previo)tid=null;
   let baja_fuera=null;
   // Lo pagado antes de su ingreso o reingreso es de su ciclo anterior. Quien ingresó o reingresó después de esta fotografía
   // («posterior») no se agrega ahora: entra con la segunda parte de esa fecha o, si nadie de la fotografía cobró ese día, su
   // pago es de su ciclo nuevo (otro expediente). Lo decide el aviso con todo el lote y los pagos ya registrados.
   if(!tid&&!ciclo.ciclo_nuevo&&!ciclo.ciclo_previo&&bajas.length&&r.estado==='EXITOSO'&&r.fecha){const a=window.PLATINUM_CONCILIADOR_CORE.asociar(r,bajas),w=a.estado==='COINCIDE'&&bajas.find(x=>x.id===a.trabajador_id);
    if(w&&dia(w.fecha_baja)>=dia(r.fecha)){const ini=ingresoDe(w);
     if(ini&&dia(r.fecha)<ini)ciclo.ciclo_previo={trabajador_id:w.id,numero:w.no_trab,nombre:fullName(w),fecha_ingreso:ini};
     else baja_fuera={trabajador_id:w.id,numero:w.no_trab,nombre:fullName(w),fecha_baja:w.fecha_baja,asociacion:a,...(ini&&ultima&&ini>ultima?{posterior:true,fecha_ingreso:ini}:{})};}}
   let fuera_fotografia=null;
   if(!tid&&!baja_fuera&&!ciclo.ciclo_nuevo&&!ciclo.ciclo_previo&&fuera.length){const a=window.PLATINUM_CONCILIADOR_CORE.asociar(r,fuera),w=a.trabajador_id&&fuera.find(x=>x.id===a.trabajador_id);
    if(w)fuera_fotografia={trabajador_id:w.id,numero:w.no_trab,nombre:fullName(w),alta:altaDe(w),estado:a.estado};}
   return {...r,asociacion,trabajador_id:tid,parte:parteDe(r.fecha),seleccionado:!!tid&&asociacion.estado==='COINCIDE'&&r.estado==='EXITOSO'&&esperado(tid,parteDe(r.fecha),r.importe),...(baja_fuera?{baja_fuera}:{}),...(fuera_fotografia?{fuera_fotografia}:{}),...ciclo};});
  return {...(semanal?{dice_semana:Number(semanal)}:quincenal?{dice_quincena:true}:{}),tipo:lectura.tipo,folio:lectura.folio||'',esperados:lectura.esperados,totalEsperado:lectura.totalEsperado,validacion:lectura.validacion,records};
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
 async function subir(u,file,etapa,iniciar=d=>api('ARCHIVO_INICIAR',d)){
  const buf=await file.arrayBuffer(),sha=await sha256Hex(buf);
  let a=await iniciar({expediente_id:u.id,etapa,nombre:file.name,sha256:sha,tamano:file.size,mime:file.type||''});
  if(['SUBIENDO','ERROR'].includes(a.estado)){
   const up=await sb.storage.from('conciliacion-nomina').upload(a.ruta,file,{upsert:false,contentType:file.type||undefined});
   if(up.error&&!/exist/i.test(up.error.message||'')){await api('ERROR_ARCHIVO',{expediente_id:u.id,archivo_id:a.id,error:up.error.message}).catch(()=>{});throw Error('No se pudo archivar '+file.name+': '+up.error.message);}
   a=await api('ARCHIVO_FINALIZAR',{expediente_id:u.id,archivo_id:a.id});
  }
  return {a,buf};
 }

 /* ---------- Pantallas ---------- */
 function encabezado(t){return `<div class="m-head"><h2>🎄 Conciliador de aguinaldo${t?' · '+esc(t):''}</h2><button class="x" onclick="closeModal()">×</button></div>`;}
 async function abrir({lista=false}={}){
  if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}
  const seq=++SEQ,o=OBRA.id,d=await api('LISTAR',{obra_id:o});if(seq!==SEQ||o!==OBRA?.id)return;
  // Con un solo expediente abierto se entra directo a su paso pendiente; «Cambiar expediente» muestra la lista.
  if(!lista&&d.expedientes.length===1&&d.expedientes[0].estado==='ABIERTO')return abrirExpediente(d.expedientes[0].id);
  const ops=d.expedientes.map(x=>`<option value="${esc(x.id)}">Aguinaldo ${x.ejercicio} · folio ${x.folio} · ${esc(x.estado)} · ${x.personas} persona(s) · $${money(x.transferir)} · ${x.partes===2?'2 partes':'1 pago'}</option>`).join('');
  modal(encabezado(OBRA.nombre)+`<div class="m-body" id="cag-lista"><p>Un expediente por fotografía de pago: NOI, pagos BBVA, timbrados y cheques de la nómina extraordinaria. Sus pagos y cheques no se mezclan con la nómina semanal.</p>
   ${ops?`<label>Expediente</label><select id="cag-sel">${ops}</select><div style="display:flex;gap:8px;margin-top:12px">${boton('Continuar expediente','abrir-sel','',false,true)}</div>`:'<p class="fhint">Aún no hay expedientes de aguinaldo en este centro.</p>'}
   <p class="fhint" style="margin-top:14px">Para crear uno: Nómina → PTU / Aguinaldo → corrida → paso 4 «Proyección de pago» → «Enviar a conciliación». Si recalculas la corrida, vuelve a enviarla: una fotografía abierta sin pagos, timbrados ni cheques se reemplaza (la anterior queda cancelada, no se borra); con movimientos o ya conciliada, se continúa en su expediente. Altas y reingresos posteriores a un pago ya realizado cobran su aguinaldo proporcional en un folio nuevo (corrida con la fecha de ese pago, sólo con esas personas): quien reingresó deja en el folio anterior su ciclo anterior, ya acreditado en el finiquito de su baja.</p>
   <div style="margin-top:8px">${boton('Ir a la corrida de aguinaldo','corrida')}</div></div>`,'lg');
  $('cag-lista').addEventListener('click',e=>{const b=e.target.closest('[data-cag]');if(!b)return;
   if(b.dataset.cag==='abrir-sel')abrirExpediente($('cag-sel').value).catch(x=>toast(x.message,'err'));
   if(b.dataset.cag==='corrida'){closeModal();window.PLATINUM_AGUINALDO_UI?.abrir();}});
 }
 /* Renglón de estado para PTU / Aguinaldo: en qué va el aguinaldo de este centro y qué sigue. */
 async function estadoCentro(){
  if(!OBRA)return '';
  const o=OBRA.id,d=await api('LISTAR',{obra_id:o});if(o!==OBRA?.id)return null;
  const x=d.expedientes.find(e=>e.estado==='ABIERTO')||d.expedientes[0];
  if(!x)return 'Este centro aún no tiene su corrida enviada a conciliación: empieza por el paso 1.';
  if(x.estado==='CONCILIADO')return `Aguinaldo ${x.ejercicio} · folio ${x.folio} conciliado y cerrado.`;
  const k=Number(x.paso_actual)||1;
  return `Aguinaldo ${x.ejercicio} · folio ${x.folio} abierto, ${x.personas} persona(s) por $${money(x.transferir)}. Sigue: ${String(PASOS[k-1]?.[0]||'conciliar')} (botón 2, «Conciliar y pagar»).`;
 }
 /* «3. Actualizar finiquitos» desde PTU / Aguinaldo: la misma revisión del paso 2, sin tener que abrir un expediente. */
 async function abrirFiniquitos(){
  if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}
  const seq=++SEQ,o=OBRA.id,d=await api('LISTAR',{obra_id:o});if(seq!==SEQ||o!==OBRA?.id)return;
  const anios=[...new Set([...d.expedientes.filter(x=>x.estado!=='CANCELADO').map(x=>Number(x.ejercicio)),Number(today().slice(0,4))])].sort((a,b)=>b-a),ej=Number(d.expedientes.find(x=>x.estado!=='CANCELADO')?.ejercicio)||anios[0];
  U={id:null,obra:o,soloFiniquitos:true,d:{solo_lectura:typeof puedeEditarTrabajador==='function'&&!puedeEditarTrabajador(),expediente:{ejercicio:ej}},vista:0,finiquitos:null,seleccion:new Set()};
  modal(`<div class="m-head"><h2>🎄 Finiquitos con aguinaldo pagado · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div><div class="m-body" id="cag">${ESTILO}${anios.length>1?`<label>Aguinaldo del año</label><select id="cag-fin-ej" style="max-width:160px">${anios.map(a=>`<option value="${a}" ${a===ej?'selected':''}>${a}</option>`).join('')}</select>`:''}<div id="cag-msg" class="fhint" role="status"></div><div id="cag-panel"></div></div>`,'lg');
  escuchar();pintar(U);if(typeof renderAnualView==='function')renderAnualView();
 }
 // 29/12/2026: una acción a la vez. Con el servidor lento, un segundo clic repetía el lote y daba cuentas falsas. Al guardar, el
 // botón dice «Guardando…» y la ventana no se cierra hasta tener respuesta. El aviso anterior se borra al empezar.
 const GUARDAN=new Set(['guardar-noi','importar-banco','decl-confirmar','decl-anular','decl-bajas','agregar-bajas','finiquitos-actualizar','lecturas-registrar','confirmar-cheques','cheques-expedir','expedir','entregar','cancelar-cheque','anular-timbrado','cerrar','cancelar-expediente']);
 async function deUnaEnUna(b,hacer){
  const u=U;if(!u)return;if(u.ocupado){toast('Espera a que termine lo que está en proceso.');return;}
  // Revisar finiquitos sólo lee y tarda minutos: no aparta la ventana, para poder actualizar los que ya salieron.
  const guarda=GUARDAN.has(b?.dataset.cag),lee=b?.dataset.cag==='finiquitos-revisar';if(!lee)u.ocupado=true;if($a('msg'))$a('msg').textContent='';
  try{
   if(guarda&&typeof ocupado==='function')return await ocupado(b,hacer);
   if(b)b.disabled=true;try{return await hacer();}finally{if(b)b.disabled=false;}
  }catch(x){
   let t=x.message;
   // Sin respuesta al guardar: se vuelve a leer el expediente para que la pantalla muestre lo que sí quedó.
   if(guarda&&incierto(x)&&u.id&&vigente(u)){
    try{const foto=d=>({...d,expediente:{...d.expediente,updated_at:null}}),antes=foto(u.d);await releer(u);const igual=b.dataset.cag!=='finiquitos-actualizar'&&globalThis.mismoValor?.(antes,foto(u.d));
     t=igual?'No se guardó porque se cortó la conexión. Vuelve a intentarlo.':'Se cortó la conexión. El expediente ya se volvió a leer: revisa aquí lo que quedó guardado antes de repetirlo.';}
    catch{t=globalThis.avisoDudoso?.('el cambio')||t;}}
   toast(t,'err');if($a('msg'))$a('msg').textContent=textoError(t);
  }finally{if(!lee)u.ocupado=false;}
 }
 async function releer(u){
  await recargar(u);if(!vigente(u))return;
  if(u.noi&&u.d.expediente.noi?.archivo_id===u.noi.archivo.id)u.noi=null;
  if(u.vista===4){const k=f=>f.trabajador_id+'|'+f.parte,sel=new Set([...u.seleccion].map(i=>u.candidatos?.filas[i]).filter(Boolean).map(k));
   u.candidatos=await api('CANDIDATOS',{expediente_id:u.id});u.seleccion=new Set(u.candidatos.filas.flatMap((f,i)=>f.elegible&&sel.has(k(f))?[i]:[]));}
  if(vigente(u))pintar(u);
 }
 function escuchar(){
  $('cag').addEventListener('click',e=>{const b=e.target.closest('[data-cag]');if(b&&!b.disabled)deUnaEnUna(b,()=>accion(b));});
  $('cag').addEventListener('change',e=>{const t=e.target;
   if(t.type==='file'){if(U?.ocupado){toast('Espera a que termine lo que está en proceso y vuelve a elegir el archivo.','err');t.value='';return;}
    deUnaEnUna(null,()=>cambio(e)).finally(()=>{if(t.isConnected)t.value='';});return;} // vacío para poder elegir otra vez el mismo archivo
   cambio(e).catch(x=>{toast(x.message,'err');if($a('msg'))$a('msg').textContent=textoError(x);});});
 }
 async function abrirExpediente(id,vista){
  const seq=++SEQ,o=OBRA?.id,d=await api('ABRIR',{expediente_id:id});if(seq!==SEQ||o!==OBRA?.id)return;
  U={id,obra:o,d,vista:vista||d.expediente.paso_actual,noi:null,banco:null,mensajes:[],candidatos:null,seleccion:new Set()};
  modal(encabezado(`${OBRA.nombre} · ${d.expediente.ejercicio} · folio ${d.expediente.folio}`)+`<div class="m-body" id="cag">${ESTILO}<div id="cag-barra"></div><div id="cag-msg" class="fhint" role="status"></div><div id="cag-panel"></div></div>`,'lg');
  escuchar();pintar(U);if(typeof renderAnualView==='function')renderAnualView();
 }
 async function recargar(u,vista){const d=await api('ABRIR',{expediente_id:u.id});if(!vigente(u))return;u.d=d;if(vista)u.vista=vista;pintar(u);if(typeof renderAnualView==='function')renderAnualView();}
 function pintar(u){
  if(!vigente(u))return;
  if(u.soloFiniquitos){$a('panel').innerHTML=panelFiniquitos(u);return;}
  const d=u.d,e=d.expediente,noi=d.resumen.noi,lect=d.solo_lectura;
  $a('barra').innerHTML=`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="flex:1 1 260px">${esc(razonSocialEmpresa(e.empresa_codigo))} · <b>${esc(e.estado)}</b> · ${d.resumen.totales.personas} persona(s) · ${e.snapshot.partes===2?'2 partes: '+e.snapshot.fechas.map(fmtD).join(' y '):'pago '+fmtD(e.snapshot.fechas[0])} · huella ${esc(e.snapshot_sha256.slice(0,12))}</span>
   ${boton('Cambiar expediente','lista')}${!lect&&d.permisos.aprobar?boton('Cancelar expediente','cancelar-expediente'):''}</div>
   <nav class="cg-pasos" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:7px;margin:12px 0" aria-label="Etapas del conciliador de aguinaldo">${PASOS.map(([t,s],i)=>`<button type="button" class="cg-paso btn${i+1===u.vista?' dark':''}" data-cag="vista" data-paso="${i+1}" ${i>1&&!noi.cero?'disabled':''} aria-current="${i+1===u.vista?'step':'false'}"><b>${i+1}. ${t}</b><small style="display:block">${s}</small></button>`).join('')}</nav>`;
  $a('panel').innerHTML=[panelNOI,panelBanco,panelTimbrados,panelCheques][u.vista-1](u);
  if(u.vista===4)proponerFolios(u);
 }
 const totalesFila=t=>`<div class="stats"><div class="stat b"><div class="n">$${money(t.transferir)}</div><div class="l">A transferir</div></div><div class="stat a"><div class="n">$${money(t.isr)}</div><div class="l">ISR retenido</div></div><div class="stat g"><div class="n">$${money(t.pagado)}</div><div class="l">Pagado · ${t.pagados} de ${t.personas} completos</div></div><div class="stat"><div class="n">${t.timbrados_coinciden}</div><div class="l">CFDI que coinciden</div></div></div>`;
 function panelNOI(u){
  const d=u.d,n=d.resumen.noi,lect=d.solo_lectura,ex=d.expediente,guardada=ex.noi?.filas||[];
  const fila=c=>`<tr><td>${esc(c.numero??'')}</td><td>${esc(c.nombre||'')}</td><td>${$m(c.platinum)}</td><td>${$m(c.noi)}</td><td>${c.diferencia==null?'—':'$'+money(c.diferencia)}</td><td>${esc(ESTADO[c.estado]||c.estado)}</td></tr>`;
  return `<h3>1. Fotografía y conciliación NOI</h3>${totalesFila(d.resumen.totales)}
   <div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0"><b>${n.cero?'NOI guardado y comprobado: cero diferencias':n.guardado?'NOI guardado con '+n.diferencias+' diferencia(s): corrige NOI o la corrida y vuelve a leer':'Sin NOI guardado'}</b><br><span class="fhint">Se compara el neto de cada persona (aguinaldo − ISR) del reporte NOI de la nómina extraordinaria contra la fotografía, al centavo.</span></div>
   ${lect?'':'<label>Reporte NOI · Excel o CSV</label><input type="file" id="cag-noi" accept=".xlsx,.xls,.csv">'}
   ${u.noi?`${avisosNOI(u)}<p><b>${esc(u.noi.nombre)}</b> · ${u.noi.lectura.comparacion.length} renglones · ${u.noi.lectura.diferencias} diferencia(s) · hojas ${esc(u.noi.lectura.hojas.join(', '))}</p>${tabla(['No.','Trabajador','Proyección (neto)','NOI','Diferencia','Estado'],u.noi.lectura.comparacion.map(fila))}<div class="cg-toolbar" style="margin-top:8px">${boton('Guardar conciliación NOI','guardar-noi','',false,true)}</div>`
    :guardada.length?`<details ${n.cero?'':'open'}><summary>Conciliación guardada</summary>${tabla(['No.','Trabajador','Proyección (neto)','NOI','Diferencia','Estado'],guardada.map(fila))}</details>`:''}
   <details><summary>Fotografía · ${ex.snapshot.items.length} persona(s)</summary>${tabla(['No.','Trabajador','Forma de pago','Aguinaldo','Exento','Gravado','ISR','Neto','Diferencial','A transferir',...ex.snapshot.fechas.map((f,k)=>'Parte '+(k+1)+' · '+fmtD(f))],
    ex.snapshot.items.map(i=>`<tr><td>${esc(i.numero??'')}</td><td>${esc(i.nombre)}</td><td>${esc(i.pago)}</td><td>${$m(i.bruto)}</td><td>${$m(i.exento)}</td><td>${$m(i.gravado)}</td><td>${$m(i.isr)}</td><td>${$m(i.neto)}</td><td>${$m(i.dif)}</td><td><b>${$m(i.transferir)}</b></td>${i.partes.map(p=>`<td>${$m(p.transferir)}</td>`).join('')}</tr>`))}</details>
   ${n.cero&&!lect?`<div class="cg-toolbar" style="margin-top:10px">${boton('Continuar a pagos BBVA →','vista','data-paso="2"',false,true)}</div>`
    :`<div class="cg-toolbar" style="margin-top:10px">${boton('Registrar pagos ya realizados (comprobantes BBVA) →','vista','data-paso="2"')}</div><p class="fhint">Los pagos que ya salieron del banco se registran aunque NOI siga pendiente; el avance del expediente, los timbrados y los cheques siguen exigiendo NOI en cero.</p>`}`;
 }
 // Lo que hay que revisar antes de guardar el NOI: archivo de otro año o centro, renglones que no se leyeron y, si el último
 // archivo falló, de cuál es la comparación que se ve.
 const dudasNOI=u=>{const n=u.noi,x=n?.lectura.descartadas||[];return [
   ...(u.noiFallido?[`El archivo ${u.noiFallido.nombre} no se leyó. La comparación que ves es de ${n.nombre}.`]:[]),
   ...(n?.avisos?.length?['Este reporte no parece de este expediente: '+n.avisos.join('; ')+'.']:[]),
   ...(x.length?[`${x.length===1?'1 renglón del reporte no se pudo leer y no está':x.length+' renglones del reporte no se pudieron leer y no están'} en la comparación: `+x.slice(0,8).map(d=>`${d.hoja?d.hoja+', ':''}renglón ${d.fila}: «${d.texto}»`).join(' · ')+(x.length>8?` y ${x.length-8} más`:'')+'.']:[])];};
 const avisosNOI=u=>dudasNOI(u).map(t=>`<p role="alert" data-cag-duda style="color:${/no se (pudo|pudieron) leer y/.test(t)?'var(--amber)':'var(--red)'};overflow-wrap:anywhere"><b>${esc(t)}</b></p>`).join('');
 function personaDe(u,tid){return u.d.resumen.personas.find(p=>p.trabajador_id===tid);}
 function panelBanco(u){
  const d=u.d,lect=d.solo_lectura,b=u.banco;
  const filas=b?b.lectura.records.map((r,i)=>{const p=r.trabajador_id&&personaDe(u,r.trabajador_id);return `<tr><td>${r.registrado?'✔':`<input type="checkbox" data-cag-rec="${i}" ${r.seleccionado?'checked':''} ${r.trabajador_id?'':'disabled'} style="width:auto">`}</td><td>${esc(r.titular||'')}<br><small>${esc(r.mask||r.cuenta||'')}</small></td><td>${esc(fechaClara(r.fecha||''))}</td><td>${esc(textoEstado(r.estado))}</td><td>$${money(r.importe)}</td>
   <td>${p?'#'+esc(p.numero)+' '+esc(p.nombre)+'<br><small>'+esc(textoEstado(r.asociacion.estado))+'</small>':r.ciclo_nuevo?'<span style="color:var(--red)">Ciclo nuevo · no se registra aquí</span><br><small>#'+esc(r.ciclo_nuevo.numero??'')+' '+esc(r.ciclo_nuevo.nombre)+' · reingresó '+fmtD(r.ciclo_nuevo.fecha_ingreso)+': va en el expediente de su ciclo nuevo</small>':r.ciclo_previo?'<span style="color:var(--red)">Ciclo anterior · no se registra aquí</span><br><small>#'+esc(r.ciclo_previo.numero??'')+' '+esc(r.ciclo_previo.nombre)+' · pago anterior a su ingreso o reingreso del '+fmtD(r.ciclo_previo.fecha_ingreso)+'</small>':r.fuera_fotografia?'<span style="color:var(--red)">Sin asociar · no está en la fotografía</span><br><small>#'+esc(r.fuera_fotografia.numero??'')+' '+esc(r.fuera_fotografia.nombre)+(r.fuera_fotografia.alta?' · alta '+fmtD(r.fuera_fotografia.alta):'')+'</small>':'<span style="color:var(--red)">Sin asociar · '+esc(textoEstado(r.asociacion.estado))+'</span>'}${r.trabajador_id&&r.asociacion.estado!=='COINCIDE'&&!r.registrado?`<label style="display:block;font-weight:400"><input type="checkbox" data-cag-ident="${i}" ${r.confirmar_identidad?'checked':''} style="width:auto"> Confirmo identidad y cuenta</label>`:''}</td>
   <td>${d.expediente.snapshot.partes===2?`<select data-cag-parte="${i}" ${r.registrado?'disabled':''}><option value="1" ${r.parte===1?'selected':''}>Parte 1</option><option value="2" ${r.parte===2?'selected':''}>Parte 2</option></select>`:'Pago único'}</td>
   <td>${p?$m(p.partes[(r.parte||1)-1]?.transferir):'—'}${p&&!r.registrado&&importeDistinto(u,r)?'<small style="color:var(--red);display:block;white-space:normal;min-width:150px;max-width:220px">Importe distinto al esperado: márcalo sólo si de verdad pagó aguinaldo</small>':''}${r.registrado?'':celdaDeclarado(u,r,i)}</td></tr>`;}):[];
  return `<h3>2. Pagos BBVA de la nómina extraordinaria</h3>${totalesFila(d.resumen.totales)}
   ${d.resumen.noi.cero?'':'<div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0"><b>NOI aún no está en cero.</b> Aquí sólo se registran pagos ya realizados (con fecha de hoy o anterior); el expediente no avanza hasta conciliar NOI.</div>'}
   <div class="cg-toolbar" style="display:flex;gap:8px;flex-wrap:wrap">${d.expediente.snapshot.fechas.map((f,k)=>[f,k]).reverse().map(([f,k])=>boton('⬇ Excel de dispersión'+(d.expediente.snapshot.partes===2?' · parte '+(k+1):'')+' ('+fmtD(f)+')','excel-parte',`data-parte="${k+1}" title="Cuentas de la ficha y lo que falta pagar, separado en transferencia, cheque y sin cuenta"`)).join('')}</div>
   <p>Se registra la evidencia de transferencias; este apartado no envía dinero al banco. Cada operación se asigna a la parte de pago más cercana a su fecha (se puede corregir). Los rechazos quedan separados.</p>
   ${lect?'':'<label>Comprobantes BBVA · PDF individual o global</label><input type="file" id="cag-banco" accept=".pdf" multiple>'}
   ${panelLecturas(u)}
   ${b?`<div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0"><b>${esc(b.nombre)}</b> · ${b.lectura.tipo} · ${b.lectura.records.length} operación(es)${b.lectura.validacion.ok?'':'<br><span style="color:var(--red)">'+esc(b.lectura.validacion.errores.join(' · '))+'</span>'}</div>
    ${diceNomina(b.lectura)?`<p role="alert" style="color:var(--red)"><b>Este comprobante parece de la nómina ${b.lectura.dice_semana?'semanal':'quincenal'}:</b> dice ${esc(diceNomina(b.lectura))} y no menciona aguinaldo. Regístralo aquí sólo si de verdad pagó el aguinaldo.</p>`:''}
    ${diceNomina(b.lectura)&&!b.lectura.records.some(r=>r.seleccionado)?'':avisoFueraFotografia(u)}
    ${(()=>{const fs1=(u.d.expediente.snapshot.fechas||[]).map(x=>String(x).slice(0,10)),xs=b.lectura.records.filter(r=>r.baja_fuera&&!r.baja_fuera.posterior&&!r.trabajador_id&&fs1.includes(String(r.fecha).slice(0,10)));return xs.length?`<div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0"><b>${xs.length} pago(s) de baja(s) posteriores al pago que no están en la fotografía</b> (la corrida sólo trae activos): ${xs.map(r=>'#'+esc(r.baja_fuera.numero)+' '+esc(r.baja_fuera.nombre)+' · $'+money(r.importe)+' · baja '+fmtD(r.baja_fuera.fecha_baja)).join('; ')}.<br><span class="fhint">Se agregan «en finiquito» con lo pagado; su finiquito resta ese aguinaldo (hasta lo devengado; el excedente no se descuenta).</span>${lect?'':`<div class="cg-toolbar" style="margin-top:6px">${boton('Agregar '+xs.length+' baja(s) pagada(s) a la fotografía','agregar-bajas','',false,true)}</div>`}</div>`:'';})()}
    ${tabla(['','Titular / cuenta','Fecha','Estado','Importe','Persona','Parte','Esperado'],filas)}<div class="cg-toolbar" style="margin-top:8px">${!diceNomina(b.lectura)&&marcables(b.lectura).length>1?boton('Marcar todos los identificados ('+marcables(b.lectura).length+' sin marcar)','banco-todos'):''}${boton('Registrar pagos seleccionados','importar-banco','',!b.lectura.validacion.ok,true)}</div>`:''}
   ${panelDeclarada(u)}${tablaPagos(u)}${panelFiniquitos(u)}`;
 }
 /* Varios comprobantes a la vez: todos se leen, los que coinciden completos (persona, estado e importe esperado) se registran
    juntos y sólo se revisan uno por uno los que tienen algo que decidir. El que no se pudo leer se queda en la lista. */
 function porRevisar(u,l){
  if(!l?.records?.length)return 'Sin operaciones';if(!l.validacion?.ok)return 'El total del comprobante no cuadra con sus operaciones';
  const m=diceNomina(l)?['dice '+diceNomina(l)+' y no menciona aguinaldo']:[],xs=l.records.filter(r=>!r.registrado),cuenta=(f,t)=>{const k=xs.filter(f).length;if(k)m.push(k+' '+t);},esperado=r=>{const p=r.trabajador_id&&personaDe(u,r.trabajador_id),k=(r.parte||1)-1;return p?r2(Number(p.partes?.[k]?.transferir||0)-Number(p.pagado_partes?.[k]||0)):null;};
  cuenta(r=>r.estado!=='EXITOSO','sin éxito en el banco');cuenta(r=>r.fecha&&dia(r.fecha)>today(),'con fecha futura: sólo se registran pagos ya realizados');
  cuenta(r=>!r.trabajador_id||r.asociacion?.estado!=='COINCIDE','con la persona por confirmar');cuenta(r=>r.trabajador_id&&esperado(r)!==r2(r.importe),'con importe distinto al esperado');
  cuenta(r=>conflictoDeclarado(u,r),'con un pago declarado');cuenta(r=>r.estado==='EXITOSO'&&!r.seleccionado,'sin seleccionar');
  return m.join(' · ');
 }
 // El comprobante es de la nómina ordinaria: dice su semana o quincena y no menciona aguinaldo.
 const diceNomina=l=>l.dice_semana?'semana '+l.dice_semana:l.dice_quincena?'quincena':'';
 const lecturaCompleta=(u,l)=>!porRevisar(u,l);
 const marcables=l=>l.records.filter(r=>!r.registrado&&!r.seleccionado&&r.trabajador_id&&r.estado==='EXITOSO'&&r.asociacion?.estado==='COINCIDE');
 // Ni el total de su parte ni lo que falta de ella.
 function importeDistinto(u,r){const p=r.trabajador_id&&personaDe(u,r.trabajador_id),k=(r.parte||1)-1,v=p?.partes?.[k]?.transferir;return v!=null&&![r2(v),r2(Number(v)-Number(p.pagado_partes?.[k]||0))].includes(r2(r.importe));}
 function panelLecturas(u){
  const cola=u.cola||[],mal=u.fallidos||[],todas=[...(u.banco?[u.banco]:[]),...cola];if(!cola.length&&!mal.length)return '';
  const listas=todas.filter(b=>!b.error&&lecturaCompleta(u,b.lectura)),suma=l=>r2(l.records.filter(r=>!r.registrado&&r.seleccionado).reduce((t,r)=>t+Number(r.importe),0));
  return `<div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0"><b>${todas.length} comprobante(s) leído(s)${mal.length?' · '+mal.length+' no se pudo leer':''}</b>
   ${tabla(['Comprobante','Operaciones','Importe','Situación',''],[...todas.map(b=>`<tr><td>${esc(b.nombre)}</td><td>${b.lectura.records.length}</td><td>$${money(suma(b.lectura))}</td><td>${b.error?`<span style="color:var(--red)">No se registró: ${esc(b.error)}</span>`:listas.includes(b)?'Coincide completo':'Por revisar: '+esc(porRevisar(u,b.lectura))}</td><td>${b===u.banco?'En pantalla':boton('Revisar','lectura-ver',`data-i="${cola.indexOf(b)}"`)}</td></tr>`),
    ...mal.map((x,i)=>`<tr><td>${esc(x.file.name)}</td><td>—</td><td>—</td><td><span style="color:var(--red)">No se pudo leer: ${esc(textoError(x.error))}</span></td><td>${boton('Reintentar','lectura-reintentar',`data-i="${i}"`)}</td></tr>`)])}
   <div class="cg-toolbar" style="margin-top:8px">${listas.length?boton(`Registrar juntos los ${listas.length} que coinciden`,'lecturas-registrar','',false,true):''}${mal.length>1?boton('Reintentar los '+mal.length,'lectura-reintentar','data-i="todos"'):''}</div></div>`;
 }
 /* Revisión 18/12 (N1–N5): un renglón del comprobante sustituye o retira un pago declarado sin comprobante SÓLO si se marca
    (el servidor lo exige y sólo a administración o contabilidad). Se marca solo cuando coinciden fecha e importe; con otra fecha
    (en un pago único puede ser la segunda parte) u otro importe se pregunta renglón por renglón. */
 function celdaDeclarado(u,r,i){
  const recs=u.banco?.lectura?.records||[],dz=declaradoCandidato(u,r,recs);if(!dz)return '';
  const aprobar=!!u.d.permisos?.aprobar,marcado=r.sustituye_declarado===dz.id,otra=r.otra_operacion===true,f=esc(fmtD(dia(dz.fecha_pago))),imp='$'+money(dz.importe),s=u.d.expediente.snapshot;
  const mismoDia=dia(dz.fecha_pago)===dia(r.fecha),mismoImp=cent(dz.importe)===cent(r.importe),choca=!!conflictoDeclarado(u,r);
  const otraParte=s.partes===2&&Number(dz.parte)!==Number(r.parte||1)?` · es de la parte ${esc(dz.parte)}: al marcarlo, la operación pasa a esa parte`:'';
  const posterior=s.partes!==2&&dia(r.fecha)>dia(s.fechas[0]);
  const texto=r.estado==='EXITOSO'
   ?(marcado?`Sustituye el pago declarado sin comprobante del ${f} (${imp})`
     :choca?`Sustituye el pago declarado sin comprobante del ${f} (${imp}) de esta persona${otraParte}`
     :`¿Es el comprobante del pago declarado sin comprobante del ${f} (${imp})? Márcalo para que lo sustituya`+(posterior?'; si es la segunda parte, no lo marques':'')+otraParte)
   :(marcado?`El banco rechazó el pago declarado del ${f}: al registrarlo se retira la declaración y su aguinaldo vuelve a quedar pendiente`:`¿El banco rechazó el pago declarado del ${f} (${imp})? Márcalo para retirar la declaración; sin marcar, se registra y la declaración sigue vigente`+otraParte);
  const pendiente=r.estado==='EXITOSO'&&choca&&!marcado&&!otra;
  const color=marcado?(r.estado==='EXITOSO'?'var(--amber)':'var(--red)'):pendiente?'var(--red)':'var(--muted,#666)';
  const dif=!mismoImp?`<br><small>Importe del banco $${money(r.importe)} distinto del declarado ${imp}</small>`:'';
  if(!aprobar||u.d.solo_lectura)return `<br><small style="color:${color}">Pago declarado sin comprobante del ${f} (${imp}): `+(r.estado==='EXITOSO'&&choca?'esta operación la registra administración o contabilidad (indica si lo sustituye o si es otra operación)'
   :choca?'este rechazo lo registra administración o contabilidad (decide si retira la declaración)':'lo sustituye o retira administración o contabilidad')+'</small>';
  return (pendiente?`<br><small style="color:var(--red)">Esta persona tiene un pago declarado sin comprobante ${mismoDia?'del mismo día':'que puede ser esta misma operación'}: indica si esta operación lo sustituye o si es otra (no se duplica sin indicarlo).</small>`:'')
   +`<label style="display:block;font-weight:400;color:${color}"><input type="checkbox" data-cag-sust="${i}" ${marcado?'checked':''} style="width:auto"> <small>${texto}</small></label>`
   +(r.estado==='EXITOSO'&&choca?`<label style="display:block;font-weight:400"><input type="checkbox" data-cag-otra="${i}" ${otra?'checked':''} style="width:auto"> <small>Es otra operación: se suma al pago declarado</small></label>`:'')+dif;
 }
 /* 14/12/2026: comprobantes de una fecha posterior al pago único (la segunda parte se pagó sin registrarla en la corrida) y personas
    que no están en la fotografía (altas posteriores): se explica la ruta en lugar de dejar renglones «sin asociar» sin motivo. */
 function avisoFueraFotografia(u){
  const b=u.banco,s=u.d.expediente.snapshot,rs=b.lectura.records.filter(r=>!r.registrado);
  // 21/12/2026: quien reingresó después del pago de esta fotografía cobra su ciclo nuevo en otro expediente (nunca en la
  // segunda parte de éste). Una fecha posterior al pago único es segunda parte si en ella cobró gente de la fotografía (en este
  // comprobante o ya registrada aquí, sin contar dispersiones declaradas); las altas posteriores pagadas esa fecha entran en
  // esa segunda parte. Si en esa fecha sólo cobraron personas que ingresaron o reingresaron después de la fotografía, es un
  // ciclo nuevo: otro expediente. Lo pagado antes del ingreso o reingreso de la persona es de su ciclo anterior.
  const dia=v=>String(v||'').slice(0,10),ultima=[...(s.fechas||[])].map(dia).sort().at(-1),exitoso=r=>r.estado==='EXITOSO';
  const enFechas=r=>(s.fechas||[]).map(dia).includes(dia(r.fecha));
  const previa=r=>!!(r.fuera_fotografia?.alta&&dia(r.fecha)<r.fuera_fotografia.alta);
  // Después de la última fecha de la fotografía y sin ser su segunda parte (p. ej. con dos partes ya registradas): folio nuevo.
  const nueva=r=>!!(!r.trabajador_id&&r.fuera_fotografia&&!previa(r)&&dia(r.fecha)>ultima);
  // Sólo las operaciones marcadas como comprobante de un pago declarado lo sustituyen con la fecha del banco; las demás
  // posteriores al pago único se tratan como segunda parte (no se deduce por persona e importe), salvo las que pueden ser un
  // pago declarado (p. ej. declarado con la fecha de aplicación del comprobante general): ésas se deciden en su renglón.
  const tardias=s.partes!==2?b.lectura.records.filter(r=>r.estado==='EXITOSO'&&r.fecha&&dia(r.fecha)>s.fechas[0]&&!r.ciclo_nuevo&&!r.ciclo_previo):[],decl=tardias.filter(r=>r.sustituye_declarado);
  const pagadas=new Set((u.d.pagos||[]).filter(p=>p.estado==='EXITOSO'&&!p.declaracion&&(!p.medio||p.medio==='TRANSFERENCIA')).map(p=>dia(p.fecha_pago)));
  const fechasSegunda=new Set(tardias.filter(r=>r.trabajador_id||pagadas.has(dia(r.fecha))).map(r=>dia(r.fecha))),enSegunda=r=>fechasSegunda.has(dia(r.fecha));
  const fueraTodas=rs.filter(r=>r.fuera_fotografia&&!r.trabajador_id&&exitoso(r)),fueraPrevias=fueraTodas.filter(previa),fueraNuevas=fueraTodas.filter(r=>nueva(r)&&!enSegunda(r));
  const fuera=fueraTodas.filter(r=>!previa(r)&&!fueraNuevas.includes(r));
  const nombre=r=>'#'+esc(r.fuera_fotografia.numero??'')+' '+esc(r.fuera_fotografia.nombre)+(r.fuera_fotografia.alta?' (alta '+fmtD(r.fuera_fotografia.alta)+')':'')+' · $'+money(r.importe),lista=fuera.map(nombre).join('; ');
  const nuevos=rs.filter(r=>r.ciclo_nuevo&&!r.trabajador_id&&exitoso(r)),previos=rs.filter(r=>r.ciclo_previo&&!r.trabajador_id&&exitoso(r));
  // Bajas fuera de la fotografía cuya fecha de pago no es de este expediente: no se agregan ahora (el servidor exige una fecha
  // de la fotografía): con la segunda parte de esa fecha, en el folio nuevo de esa fecha o, si nada más, se revisan.
  const bajasFuera=rs.filter(r=>r.baja_fuera&&!r.trabajador_id&&exitoso(r)&&!enFechas(r)),bajasSegunda=bajasFuera.filter(enSegunda);
  const fechasActivas=new Set([...nuevos,...fueraNuevas].map(r=>dia(r.fecha)));
  const bajasTarde=bajasFuera.filter(r=>!enSegunda(r)&&dia(r.fecha)>ultima),bajasNuevas=bajasTarde.filter(r=>fechasActivas.has(dia(r.fecha))),bajasSolas=bajasTarde.filter(r=>!fechasActivas.has(dia(r.fecha)));
  const bajasOtras=bajasFuera.filter(r=>!enSegunda(r)&&!(dia(r.fecha)>ultima));
  const listaCiclo=(xs,k,t)=>xs.map(r=>'#'+esc(r[k].numero??'')+' '+esc(r[k].nombre)+' ('+(r[k].fecha_ingreso?t+' '+fmtD(r[k].fecha_ingreso)+', ':'')+(r[k].fecha_baja?'baja '+fmtD(r[k].fecha_baja)+', ':'')+'pago '+fmtD(dia(r.fecha))+') · $'+money(r.importe)).join('; ');
  const posteriores=[...new Set(tardias.filter(r=>enSegunda(r)&&!r.sustituye_declarado&&(r.otra_operacion===true||!conflictoDeclarado(u,r))).map(r=>dia(r.fecha)))].sort();
  const caja=h=>`<div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0">${h}</div>`;
  const notaDecl=decl.length?`<p class="fhint">${decl.length} operación(es) del ${[...new Set(decl.map(r=>fmtD(String(r.fecha).slice(0,10))))].join(', ')} están marcadas como comprobante de la dispersión declarada sin comprobante: al registrarlas la sustituyen con la fecha del banco.</p>`:'';
  const ciclo=[...nuevos,...fueraNuevas,...bajasNuevas],fechasCiclo=[...new Set(ciclo.map(r=>fmtD(dia(r.fecha))))].join(', ');
  const notaCiclo=ciclo.length?caja(`<b>${ciclo.length} pago(s) para un folio nuevo</b>: cobraron después del pago del ${fmtD(ultima)} de esta fotografía y no son su segunda parte (ingresaron o reingresaron después, o ese día nadie de la fotografía cobró): ${[listaCiclo(nuevos,'ciclo_nuevo','reingresó'),fueraNuevas.map(nombre).join('; '),listaCiclo(bajasNuevas,'baja_fuera','ingresó o reingresó')].filter(Boolean).join('; ')}.`
   +`<br><span class="fhint">No se registran en este expediente ni en su segunda parte: su aguinaldo proporcional va en un expediente nuevo. Nómina → PTU / Aguinaldo → corrida con la fecha de pago ${fechasCiclo} sólo con esas personas → «⚖️ Enviar cálculo fiscal a conciliación» (crea el folio siguiente) → carga ahí este comprobante.${bajasNuevas.length?' Quien ya causó baja no sale en la corrida: al cargar el comprobante en ese expediente se agrega como baja pagada.':''}${nuevos.length?' Lo que se les pagó en esta fotografía cerró su ciclo anterior y ya cuenta en el finiquito de esa baja.':''}</span>`):'';
  const previasTodas=[...previos.map(r=>({...r,ciclo_previo:r.ciclo_previo})),...fueraPrevias.map(r=>({...r,ciclo_previo:{numero:r.fuera_fotografia.numero,nombre:r.fuera_fotografia.nombre,fecha_ingreso:r.fuera_fotografia.alta}}))];
  const notaPrevio=previasTodas.length?caja(`<b>${previasTodas.length} pago(s) anteriores al ingreso o reingreso de la persona</b>: ${listaCiclo(previasTodas,'ciclo_previo','ingreso o reingreso')}.`
   +`<br><span class="fhint">Son de su ciclo anterior (cuentan en el expediente de ese ciclo y en el finiquito de esa baja): no se registran en este expediente ni en uno nuevo.</span>`):'';
  const notaBajasSeg=(bajasSegunda.length?caja(`<b>${bajasSegunda.length} pago(s) de baja(s) que no están en la fotografía</b> y cobraron con la segunda parte: ${listaCiclo(bajasSegunda,'baja_fuera','ingresó o reingresó')}.`
   +`<br><span class="fhint">Se agregan «en finiquito» después de confirmar la segunda parte de esa fecha: vuelve a cargar este comprobante y usa «Agregar baja(s) pagada(s)».</span>`):'')
   +(bajasSolas.length?caja(`<b>${bajasSolas.length} pago(s) de baja(s) en una fecha en que sólo cobraron bajas</b>: ${listaCiclo(bajasSolas,'baja_fuera','ingresó o reingresó')}.`
   +`<br><span class="fhint" style="color:var(--red)">No hay corrida posible para esa fecha (la corrida sólo trae activos) ni se pueden agregar a este expediente: su finiquito no resta ese pago por sí solo. Revísalo con administración antes de pagar su finiquito.</span>`):'')
   +(bajasOtras.length?caja(`<b>${bajasOtras.length} pago(s) de baja(s) con una fecha que no es de este expediente</b>: ${listaCiclo(bajasOtras,'baja_fuera','ingresó o reingresó')}.`
   +`<br><span class="fhint">Sólo se agregan bajas pagadas en una fecha de la fotografía (${(s.fechas||[]).map(fmtD).join(', ')}): revisa la fecha del comprobante.</span>`):'');
  if(posteriores.length)return notaDecl+notaCiclo+notaPrevio+notaBajasSeg+caja(`<b>Pagos del ${posteriores.map(fmtD).join(', ')}: posteriores al pago único del ${fmtD(s.fechas[0])} de esta fotografía</b> (por la fecha, es la segunda parte del aguinaldo).`
   +(fuera.length?`<br>${fuera.length} pago(s) de personas que no están en la fotografía: ${lista}.`:'')
   +`<br><span class="fhint">Registra la segunda parte: Nómina → PTU / Aguinaldo → corrida recalculada con un solo pago el ${fmtD(posteriores.at(-1))} → paso 4 → «Enviar a conciliación» → revisa y confirma la segunda parte (incluye las altas nuevas con su aguinaldo). Los pagos de esa fecha ya registrados aquí como pago único pasan solos a la parte 2. Después vuelve a cargar este comprobante para registrar los pendientes.</span>`);
  return notaDecl+notaCiclo+notaPrevio+notaBajasSeg+(fuera.length?caja(`<b>${fuera.length} pago(s) de personas que no están en esta fotografía</b>: ${lista}.<br><span class="fhint">Sólo se registran pagos de la fotografía. Si debían estar en ella, inclúyelas desde la corrida de aguinaldo (segunda parte) y vuelve a cargar el comprobante; si ingresaron o reingresaron después de su pago, van en una fotografía nueva.</span>`):'');
 }
 /* Bajas con aguinaldo ya pagado en esta nómina extraordinaria: el finiquito resta lo pagado (hasta lo devengado a la baja; lo
    pagado de más no se descuenta de otros conceptos). Los finiquitos registrados antes del pago se reexpiden aquí (sin pago aún). */
 const ESTADO_FIN={ACTUALIZAR:'Por actualizar',AL_CORRIENTE:'Al corriente',BLOQUEADO:'Revisar',SIN_LEER:'No se pudo revisar'};
 /* El servidor recalcula cada finiquito con todas sus fuentes: se piden pocas personas por llamada, según lo que tarda cada
    una, para no rebasar el tiempo por petición. Si una tanda falla se repite persona por persona y sólo queda señalada la que
    no se pudo. */
 const TANDA_FIN=Object.freeze({inicial:2,max:8,objetivoMs:2500});
 async function porTandas(ids,llamar,{vivo=()=>true,progreso=()=>{}}={}){
  const hechas=[],fallas=[];let ms=null,i=0;
  while(i<ids.length){
   if(!vivo())return null;
   const n=ms?Math.max(1,Math.min(TANDA_FIN.max,Math.floor(TANDA_FIN.objetivoMs/ms))):TANDA_FIN.inicial,lote=ids.slice(i,i+n),t0=Date.now();
   try{hechas.push(await llamar(lote));const x=Math.max(1,(Date.now()-t0)/lote.length);ms=ms?(ms+x)/2:x;}
   catch(e){if(lote.length>1){ms=TANDA_FIN.objetivoMs;continue;}fallas.push({id:lote[0],motivo:e.message});}
   i+=lote.length;progreso(i,ids.length);
  }
  return {hechas,fallas};
 }
 /* Primero las bajas más recientes, que son las que se pagan ahora. Cada persona se muestra en cuanto el servidor la calcula y ya
    se puede actualizar: la revisión se detiene mientras se actualiza y después sigue con las que faltan. */
 const fichaFin=id=>(typeof WORKERS!=='undefined'?WORKERS:[]).find(w=>w.id===id)||{};
 function recientesPrimero(ids){const f=new Map(ids.map(id=>[id,dia(fichaFin(id).fecha_baja)]));return [...ids].sort((a,b)=>f.get(b).localeCompare(f.get(a)));}
 async function revisarFiniquitos(u,{seguir=false}={}){
  const base={obra_id:u.obra,ejercicio:u.d.expediente.ejercicio},msg=t=>{if(vigente(u)&&$a('msg'))$a('msg').textContent=t;};
  let f=seguir?u.finiquitos:null;
  if(!f){
   msg('Buscando bajas con aguinaldo pagado…');
   const c=await rpcFiniquitos('CANDIDATOS',base);if(!vigente(u)||base.ejercicio!==u.d.expediente.ejercicio)return;
   const ids=recientesPrimero(c.trabajadores||[]);
   f=u.finiquitos={filas:[],pendientes:ids,total:ids.length,puede_confirmar:!!c.puede_confirmar,por_actualizar:0,revision:null};
  }
  const turno=f.revision={},vivo=()=>vigente(u)&&u.finiquitos===f&&f.revision===turno;
  const anotar=(ids,filas)=>{if(!vivo())return;const s=new Set(ids);f.pendientes=f.pendientes.filter(id=>!s.has(id));f.filas=f.filas.concat(filas);f.por_actualizar=f.filas.filter(x=>x.estado==='ACTUALIZAR').length;};
  const avance=()=>{if(!vivo())return;msg(`Revisando finiquitos: ${f.total-f.pendientes.length} de ${f.total}…`);pintarFiniquitos(u);};
  avance();
  await porTandas([...f.pendientes],async ids=>{
   try{const x=await rpcFiniquitos('PREVISUALIZAR',{...base,trabajadores:ids});anotar(ids,x.filas||[]);return x;}
   catch(e){if(ids.length===1){const w=fichaFin(ids[0]);anotar(ids,[{trabajador_id:ids[0],numero:w.no_trab,nombre:w.id?fullName(w):'',fecha_baja:w.fecha_baja,monto_actual:w.monto_finiquito,estado:'SIN_LEER',motivo:e.message}]);}throw e;}
  },{vivo,progreso:avance});
  if(!vivo())return;
  f.revision=null;msg('');pintarFiniquitos(u);
 }
 async function actualizarFiniquitos(u){
  const f=u.finiquitos;if(!f)return;const xs=f.filas.filter(x=>x.estado==='ACTUALIZAR');if(!xs.length)throw Error('No hay finiquitos por actualizar.');
  const dif=xs.reduce((s,x)=>s+Number(x.monto_actual)-Number(x.monto_nuevo),0);
  if(!confirm(`Actualizar ${xs.length} finiquito(s): el aguinaldo ya pagado se resta y el total baja $${money(dif)}. Se crea una nueva revisión de cada papel (la anterior se conserva), se corrige la ficha y el cheque pendiente. ¿Continuar?`))return;
  f.revision=null;
  const base={obra_id:u.obra,ejercicio:u.d.expediente.ejercicio},de=new Map(xs.map(x=>[x.trabajador_id,x]));
  const r=await porTandas([...de.keys()],ids=>rpcFiniquitos('CONFIRMAR',{...base,trabajadores:ids,huellas:Object.fromEntries(ids.map(id=>[id,de.get(id).huella]))}),
   {vivo:()=>vigente(u),progreso:(k,n)=>{if($a('msg'))$a('msg').textContent=`Actualizando finiquitos: ${k} de ${n}…`;}});
  if(!r)return;
  const hechos=new Set(r.hechas.flatMap(x=>x.trabajadores||[])),mal=new Map(r.fallas.map(x=>[x.id,x.motivo]));
  f.filas=f.filas.map(x=>hechos.has(x.trabajador_id)?{...x,estado:'AL_CORRIENTE',monto_actual:x.monto_nuevo,motivo:'Actualizado ahora',hecho:true}:mal.has(x.trabajador_id)?{...x,estado:'SIN_LEER',motivo:'No se actualizó: '+mal.get(x.trabajador_id)}:x);
  f.por_actualizar=f.filas.filter(x=>x.estado==='ACTUALIZAR').length;
  if($a('msg'))$a('msg').textContent='';
  toast(`${hechos.size} finiquito(s) actualizados con el aguinaldo ya pagado.`+(mal.size?` ${mal.size} no se pudo actualizar: revisa el motivo en la lista.`:''),mal.size?'err':'ok');pintarFiniquitos(u);
  if(f.pendientes.length&&vigente(u)&&u.finiquitos===f)revisarFiniquitos(u,{seguir:true}).catch(x=>{f.revision=null;if(vigente(u)){toast(x.message,'err');pintarFiniquitos(u);}});
 }
 // Lo que pide una decisión va arriba; dentro de cada grupo se conserva el orden de la revisión.
 const ORDEN_FIN={ACTUALIZAR:1,SIN_LEER:2,BLOQUEADO:3},ordenFin=x=>x.hecho?0:ORDEN_FIN[x.estado]||4;
 function barraFiniquitos(u){
  const f=u.finiquitos,lect=u.d.solo_lectura;
  return (f?.revision?'':boton(f?'Volver a revisar':'Revisar finiquitos','finiquitos-revisar'))+(f&&f.por_actualizar&&f.puede_confirmar&&!lect?boton(`Actualizar ${f.por_actualizar} finiquito(s)`,'finiquitos-actualizar','',false,true):'')
   +(f?.revision?'<span class="fhint">Empieza por las bajas más recientes. Puedes actualizar las que ya aparecen sin esperar a que termine.</span>':'');
 }
 function tablaFiniquitos(u){
  const f=u.finiquitos;if(!f)return '';
  const filas=[...f.filas].sort((a,b)=>ordenFin(a)-ordenFin(b)).map(x=>`<tr><td>#${esc(x.numero??'')} ${esc(x.nombre||'')}</td><td>${fmtD(x.fecha_baja)}</td><td>${$m(x.pagado_extraordinaria)}</td><td>${$m(x.aguinaldo_antes)}</td><td>${$m(x.aguinaldo_despues)}</td><td>${Number(x.excedente_no_descontado)>0?$m(x.excedente_no_descontado):'—'}</td><td>${$m(x.monto_actual)}</td><td><b>${$m(x.monto_nuevo)}</b></td><td>${esc(ESTADO_FIN[x.estado]||x.estado)}${x.motivo?'<br><small>'+esc(x.motivo)+'</small>':''}</td></tr>`);
  if(!filas.length)return f.revision?'':'<p class="fhint">No hay bajas con aguinaldo pagado en esta nómina antes de su fecha de baja.</p>';
  return tabla(['No. / trabajador','Baja','Pagado aguinaldo','Aguinaldo antes','Aguinaldo finiquito','Pagado de más (no se descuenta)','Finiquito actual','Finiquito nuevo','Situación'],filas)
   +(f.por_actualizar&&!f.puede_confirmar?'<p class="fhint">Actualizar requiere administración o la contadora autorizada (corrige el importe de cheques pendientes).</p>':'');
 }
 // Durante la revisión sólo cambia lo que tiene algo nuevo: los botones no se reemplazan mientras se van a pulsar.
 function pintarFiniquitos(u){
  if(!vigente(u))return;
  for(const [id,html] of [['fin-barra',barraFiniquitos(u)],['fin-tabla',tablaFiniquitos(u)]]){const c=$a(id);if(c&&c._html!==html){c.innerHTML=html;c._html=html;}}
 }
 function panelFiniquitos(u){
  return `<h4 style="margin-top:14px">Finiquitos de bajas con aguinaldo pagado</h4>
   <p class="fhint">El aguinaldo del finiquito se recalcula a la fecha de baja y se le resta lo pagado en esta nómina extraordinaria. Si lo pagado excede lo devengado, el aguinaldo del finiquito queda en $0 y el excedente no se descuenta de otros conceptos. Sólo se actualizan finiquitos sin pago (cheque pendiente o sin cheque).</p>
   <div class="cg-toolbar" id="cag-fin-barra">${barraFiniquitos(u)}</div><div id="cag-fin-tabla">${tablaFiniquitos(u)}</div>`;
 }
 // Evidencia de cada pago: comprobante BBVA, cheque o dispersión declarada (sin comprobante, anulada o ya vinculada a uno).
 function evidencias(d){
  const de=p=>p.declaracion?(p.declaracion.anulada?'Declarada · anulada':p.declaracion.sustituido?'Declarada · sustituida por comprobante BBVA':p.declaracion.rechazado_banco?'Declarada · rechazada por el banco'
   :p.declaracion.comprobante_general?'Declarada · comprobante general BBVA folio '+p.declaracion.comprobante_general.folio+' (sin detalle por persona)':'Declarada sin comprobante bancario'):p.medio==='CHEQUE'?'Cheque':'Comprobante BBVA';
  const sin=new Set(d.pagos.filter(p=>p.declaracion&&p.estado==='EXITOSO').map(p=>p.trabajador_id)),gen=new Set(d.pagos.filter(p=>p.declaracion&&p.estado==='EXITOSO'&&p.declaracion.comprobante_general).map(p=>p.trabajador_id));
  const retiradas=t=>d.pagos.filter(p=>p.trabajador_id===t&&p.declaracion&&p.estado==='RECHAZADO');
  return {de,sin,gen,retiradas:t=>retiradas(t).length,anuladas:t=>retiradas(t).filter(p=>p.declaracion.anulada).length,sustituidas:t=>retiradas(t).filter(p=>!p.declaracion.anulada&&p.declaracion.sustituido).length,
   rechazadas:t=>retiradas(t).filter(p=>!p.declaracion.anulada&&p.declaracion.rechazado_banco).length};
 }
 function tablaPagos(u){
  const d=u.d,dos=d.expediente.snapshot.partes===2,ev=evidencias(d);
  const situacion=p=>{const t=p.trabajador_id,an=ev.anuladas(t),su=ev.sustituidas(t),rb=ev.rechazadas(t),rech=Math.max(0,(p.rechazados||0)-ev.retiradas(t));
   return esc(ESTADO[p.estado_pago])+(ev.sin.has(t)?(ev.gen.has(t)?' · comprobante general sin detalle por persona':' · sin comprobante bancario'):'')+(su?' · declarado sustituido por comprobante BBVA':'')+(rb?' · el banco rechazó el pago declarado':'')+(rech?' · '+rech+' rechazado(s)':'')+(an?' · '+an+' declarado(s) anulado(s)':'');};
  return `<h4>Pagos por persona</h4>${tabla(['No. / trabajador','Forma','A transferir',...(dos?['Parte 1','Parte 2']:[]),'Pagado','Situación'],d.resumen.personas.map(p=>`<tr><td>#${esc(p.numero)} ${esc(p.nombre)}</td><td>${esc(p.pago)}</td><td>${$m(p.transferir)}</td>${dos?p.partes.map((x,k)=>`<td>${$m(p.pagado_partes[k])} de ${$m(x.transferir)}</td>`).join(''):''}<td>${$m(p.pagado)}</td><td>${situacion(p)}</td></tr>`))}
   <details><summary>Operaciones registradas · ${d.pagos.length}</summary>${tabla(['Fecha','Persona','Parte','Medio','Estado','Importe','Folio','Evidencia'],d.pagos.map(p=>{const x=personaDe(u,p.trabajador_id);return `<tr><td>${fmtD(p.fecha_pago)}</td><td>${x?'#'+esc(x.numero)+' '+esc(x.nombre):''}</td><td>${p.parte}</td><td>${esc(p.medio)}</td><td>${esc(p.estado)}</td><td>$${money(p.importe)}</td><td>${esc(p.folio||'')}</td><td>${esc(ev.de(p))}</td></tr>`;}))}</details>`;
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
   <p>Candidatos: personas con forma de pago cheque o sin cuenta, una por parte, con su CFDI timbrado que coincide con la fotografía y sin pago en esa parte. El folio físico no puede repetirse con cheques de nómina ni de aguinaldo del centro.</p>${!lect&&!aprobar?'<p class="fhint">Crear los cheques le corresponde a administración o contabilidad.</p>':''}
   <div class="cg-toolbar">${boton('Actualizar candidatos','candidatos')}${!lect&&aprobar&&c?.filas.some(f=>f.elegible)?boton(u.seleccion.size===c.filas.filter(f=>f.elegible).length?'Quitar selección':'Seleccionar todos','cand-todos'):''}${!lect&&aprobar&&c?boton('Confirmar cheques seleccionados'+(u.seleccion.size?' · '+u.seleccion.size:''),'confirmar-cheques','',!u.seleccion.size,true):''}</div>
   ${c?tabla(['','No. / trabajador','Parte','Fecha','Importe','Situación'],c.filas.map((f,i)=>`<tr><td>${f.elegible&&!lect&&aprobar?`<input type="checkbox" data-cag-cand="${i}" ${u.seleccion.has(i)?'checked':''} style="width:auto">`:''}</td><td>#${esc(f.numero)} ${esc(f.nombre)}</td><td>${f.parte}</td><td>${fmtD(f.fecha)}</td><td>$${money(f.importe)}</td><td>${esc(f.motivo)}</td></tr>`),'Nadie se paga con cheque en este expediente.'):'<p class="fhint">Consulta los candidatos para revisar quién requiere cheque.</p>'}
   <h4>Cheques de aguinaldo</h4>
   ${!lect&&cheques.some(q=>q.estatus==='PENDIENTE')?`<p class="fhint" data-cag-folio role="status">${textoFolio(u)}</p>
   <div class="cg-toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end"><label style="margin:0">Fecha de expedición<input type="date" id="cag-cheque-fecha" value="${esc(u.fechaCheque||today())}" max="${esc(today())}"></label>${cheques.filter(q=>q.estatus==='PENDIENTE').length>1?boton('Numerar los siguientes','cheques-numerar'):''}${boton('Expedir los capturados','cheques-expedir','',false,true)}</div>`:''}
   ${u.mensajesCheques?.length?`<ul class="fhint">${u.mensajesCheques.map(m=>`<li style="color:${m.ok?'var(--green)':'var(--red)'}">${esc(m.texto)}</li>`).join('')}</ul>`:''}
   ${tabla(['No. / trabajador','Parte','Importe','Estado','Número / consecutivo',''],cheques.map(q=>`<tr><td>#${esc(q.p.numero)} ${esc(q.p.nombre)}</td><td>${q.parte}</td><td>$${money(q.importe)}</td><td>${esc(textoEstado(q.estatus))}</td><td>${!lect&&q.estatus==='PENDIENTE'?`<span style="display:flex;gap:6px;flex-wrap:wrap"><input data-cag-num="${esc(q.id)}" value="${esc(u.folios?.[q.id]?.num||'')}" placeholder="Número" aria-label="Número de cheque de #${esc(q.p.numero)}" style="width:110px"><input data-cag-con="${esc(q.id)}" value="${esc(u.folios?.[q.id]?.con||'')}" placeholder="Consecutivo" aria-label="Consecutivo de #${esc(q.p.numero)}" style="width:110px"></span>`:esc([q.num_cheque,q.consecutivo].filter(Boolean).join(' / ')||'—')}</td>
    <td>${lect?'':(q.estatus==='PENDIENTE'?boton('Expedir','expedir',`data-id="${esc(q.id)}"`):'')+(q.estatus==='EXPEDIDO'?boton('Entregado','entregar',`data-id="${esc(q.id)}"`):'')+((q.estatus==='PENDIENTE'||aprobar)?boton('Cancelar','cancelar-cheque',`data-id="${esc(q.id)}"`):'')}</td></tr>`),'Sin cheques de aguinaldo.')}
   <h4>Cierre del expediente</h4><p class="fhint">Se cierra cuando cada persona tiene su CFDI coincidente y su pago completo (transferencias y cheques expedidos), sin cheques pendientes.</p>
   ${!lect&&aprobar?boton('Cerrar expediente conciliado','cerrar','',!listos,true):lect?'<p><b>Expediente '+esc(d.expediente.estado.toLowerCase())+'.</b></p>':'<p class="fhint">El cierre lo realiza administración o contabilidad.</p>'}`;
 }

 /* ---------- Dispersión declarada sin comprobante bancario (18/12/2026) ----------
    Una dispersión que se pagó tal cual la proyección y de la que no se tiene el comprobante del banco: administración o
    contabilidad carga el Excel de la proyección pagada; el servidor (control_conciliador_aguinaldo_dispersion) compara cada
    renglón de transferencia contra la fotografía y registra los pagos marcados como declarados, con quien declara y su motivo. */
 const FRASE_DECL='DECLARO QUE ESTA DISPERSIÓN SE PAGÓ',FRASE_ANULAR_DECL='ANULAR DISPERSIÓN DECLARADA';
 const ESTADO_DECL={COINCIDE:'Coincide',POR_CONFIRMAR:'Confirmar diferencia',YA_REGISTRADO:'Ya registrado',FUERA_FOTOGRAFIA:'Fuera de la fotografía',DUPLICADO:'Repetido en el Excel',
  IDENTIDAD_AMBIGUA:'Número repetido en la fotografía',CHEQUE_VIGENTE:'Tiene cheque vigente',PAGO_PREVIO_DISTINTO:'Ya tiene otro pago',
  CICLO_NUEVO:'Pago de su ciclo nuevo (otro expediente)',CICLO_ANTERIOR:'Pago de su ciclo anterior'};
 const sinAcento=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ').trim();
 const COLS_NETO=[/^NETO A PAGAR$/,/^NETO A TRANSFERIR$/,/^NETO DE PROYECCION$/,/^A DISPERSAR( POR IMSS)?$/];
 // Hojas de pago de la corrida («PAGO dd-mm-aaaa», «PARTE k dd-mm-aaaa») o el Excel de dispersión por parte del conciliador.
 function leerProyeccionPagada(hojas,{obra='',ejercicio=null}={}){
  const res=[];
  for(const {nombre,matriz} of hojas||[]){
   const m=matriz||[];let h=-1;
   for(let i=0;i<Math.min(m.length,15);i++){const r=(m[i]||[]).map(sinAcento);if(r.some(c=>c==='NO.'||c==='NO')&&r.some(c=>/^NOMBRE/.test(c))){h=i;break;}}
   if(h<0)continue;
   const cab=(m[h]||[]).map(sinAcento),col=re=>cab.findIndex(c=>re.test(c));
   let ci=-1;for(const re of COLS_NETO){ci=col(re);if(ci>=0)break;}
   if(ci<0)continue;
   const c={num:cab.findIndex(x=>x==='NO.'||x==='NO'),nom:col(/^NOMBRE/),centro:col(/^CENTRO$/),cuenta:col(/^CUENTA$/),clabe:col(/^CLABE$/),banco:col(/^BANCO$/),forma:col(/^FORMA DE PAGO$/)};
   const titulo=sinAcento(m.slice(0,h).map(r=>(r||[]).find(x=>String(x??'').trim())??'').join(' · ')),hn=sinAcento(nombre);
   const fm=titulo.match(/PAGO (\d{2})\/(\d{2})\/(\d{4})/)||hn.match(/(\d{2})-(\d{2})-(\d{4})/),pm=titulo.match(/PARTE (\d) DE \d/)||hn.match(/^PARTE (\d)/),em=titulo.match(/AGUINALDO (\d{4})/);
   if(!fm||/CONCENTRADO/.test(titulo+' '+hn))continue;// el concentrado suma ambas partes: no es la hoja de un pago
   const hoja={nombre,fecha:`${fm[3]}-${fm[2]}-${fm[1]}`,parte:pm?Number(pm[1]):1,parte_titulo:!!pm,ejercicio:em?Number(em[1]):null,interna:/PROYECCION INTERNA/.test(titulo),
    filas:[],excluidos:{cheque:0,por_definir:0,otro_centro:0},subtotal:null,suma:0,errores:[]};
   let seccion='';
   for(let i=h+1;i<m.length;i++){
    const r=m[i]||[],a=sinAcento(r[0]);
    if(/^AGUINALDO POR TRANSFERENCIA/.test(a)){seccion='TRANSFERENCIA';continue;}
    if(/^AGUINALDO POR CHEQUE/.test(a)){seccion='CHEQUE';continue;}
    if(/^SIN CUENTA/.test(a)){seccion='POR DEFINIR';continue;}
    if(/^SUBTOTAL AGUINALDO POR TRANSFERENCIA/.test(a)){if(typeof r[ci]==='number'&&Number.isFinite(r[ci]))hoja.subtotal=r2(r[ci]);continue;}
    if(/^(SUB)?TOTAL/.test(a)||/^TOTAL/.test(sinAcento(r[c.nom])))continue;
    const numero=String(r[c.num]??'').trim();if(!/^\d{1,9}$/.test(numero))continue;
    const forma=c.forma>=0?sinAcento(r[c.forma]):seccion||'TRANSFERENCIA';
    if(forma!=='TRANSFERENCIA'){hoja.excluidos[forma==='CHEQUE'?'cheque':'por_definir']++;continue;}
    const v=typeof r[ci]==='number'?r[ci]:Number(String(r[ci]??'').replace(/[$,\s]/g,''));
    if(!Number.isFinite(v)||v<=0){hoja.errores.push(`Renglón ${i+1} (#${numero}): neto inválido`);continue;}
    hoja.suma=r2(hoja.suma+v);
    const centro=c.centro>=0?sinAcento(String(r[c.centro]??'').split(' · ')[0]):'';
    if(centro&&obra&&centro!==sinAcento(obra)){hoja.excluidos.otro_centro++;continue;}
    const dig=x=>String(x??'').replace(/\D/g,''),clabe=c.clabe>=0?dig(r[c.clabe]):'',cuenta=c.cuenta>=0?dig(r[c.cuenta]):'';
    hoja.filas.push({linea:i+1,numero,nombre:String(r[c.nom]??'').trim().slice(0,200),cuenta_mask:(clabe.length>=10?clabe:cuenta.length>=6?cuenta:'').slice(-4),
     banco:c.banco>=0?String(r[c.banco]??'').trim().slice(0,40):'',importe:r2(v).toFixed(2)});
   }
   if(hoja.subtotal!=null&&hoja.subtotal!==hoja.suma)hoja.errores.push(`El subtotal de transferencias del Excel ($${money(hoja.subtotal)}) no coincide con la suma de sus renglones ($${money(hoja.suma)}): el archivo pudo modificarse.`);
   if(ejercicio&&hoja.ejercicio&&hoja.ejercicio!==Number(ejercicio))hoja.errores.push(`La proyección es del aguinaldo ${hoja.ejercicio} y el expediente del ${ejercicio}.`);
   if(!hoja.filas.length&&!hoja.errores.length)hoja.errores.push('La hoja no tiene transferencias de este centro.');
   res.push(hoja);
  }
  if(!res.length)throw Error('El Excel no tiene una hoja de proyección de pago (encabezados NO., NOMBRE y NETO A PAGAR o NETO A TRANSFERIR).');
  return res;
 }
 function panelDeclarada(u){
  const d=u.d,lect=d.solo_lectura,z=u.decl,aprobar=!!d.permisos?.aprobar;
  // La marca «declarada» es una columna que sólo escribe su flujo (la propuesta del flujo general la escribe el cliente).
  const nro=v=>Number.isFinite(Number(v))?Number(v):0;
  // Cada intento: el vigente (archivo APLICADO) y los anulados que quedaron en el historial al volver a cargar el mismo Excel.
  const intentos=(d.archivos||[]).filter(a=>a.declarada===true&&a.etapa===2).flatMap(a=>[...(Array.isArray(a.propuesta?.intentos)?a.propuesta.intentos:[]).map((p,k)=>({a,p:p||{},k:k+1,historial:true})),
   ...(a.estado==='APLICADO'?[{a,p:a.propuesta||{},k:(Array.isArray(a.propuesta?.intentos)?a.propuesta.intentos.length:0)+1,historial:false}]:[])]);
  if(lect&&!intentos.length)return '';
  const hechas=intentos.filter(x=>!x.historial);
  const situacionDecl=({a,p,k,historial})=>{const an=p.anulada;if(an)return 'Anulada'+(nro(an.sustituidos)?' · '+nro(an.sustituidos)+' ya sustituido(s) por comprobante BBVA':'')+'<br><small>'+esc(an.motivo||'')+'</small>';
   const ps=(u.d.pagos||[]).filter(x=>x.archivo_id===a.id&&x.declaracion&&String(x.declaracion.intento??1)===String(k)),vig=ps.filter(x=>x.estado==='EXITOSO').length,
    su=ps.filter(x=>x.declaracion.sustituido).length,rb=ps.filter(x=>x.declaracion.rechazado_banco).length;
   const extra=(su?' · '+su+' sustituido(s) por comprobante BBVA':'')+(rb?' · '+rb+' rechazado(s) por el banco':'');
   return vig?'Vigente · '+vig+' sin comprobante bancario'+extra:rb&&!su?'Retirada: el banco rechazó '+rb+' pago(s) declarado(s)':(su||rb)?'Resuelta con comprobantes BBVA'+extra:'Vigente';};
  // Se anula mientras tenga pagos vigentes o retirados por el banco (para volver a declarar el mismo Excel); la que ya
  // resolvieron sus comprobantes BBVA no.
  const lista=intentos.length?tabla(['Pago','Parte','Pagos','Importe','Declaró','Motivo','Situación',''],intentos.map(x=>{const {a,p}=x,dc=p.declaracion||{},
   vig=(u.d.pagos||[]).some(y=>y.archivo_id===a.id&&y.declaracion&&String(y.declaracion.intento??1)===String(x.k)&&!y.declaracion.anulada&&(y.estado==='EXITOSO'||y.declaracion.rechazado_banco));
   return `<tr><td>${esc(fmtD(p.fecha))}${intentos.filter(y=>y.a.id===a.id).length>1?'<br><small>intento '+x.k+'</small>':''}</td><td>${esc(p.parte)}</td><td>${Array.isArray(p.pagos)?p.pagos.length:0}</td><td>${$m(nro(p.totales?.importe_registrar))}</td><td>${esc(dc.declarado_email||'')}<br><small>${esc(fmtD(dc.declarado_en))}</small></td><td><small>${esc(dc.motivo||'')}</small>${dc.comprobante_general?'<br><small>Comprobante general BBVA folio '+esc(dc.comprobante_general.folio)+' · '+esc(dc.comprobante_general.registros)+' registro(s) · $'+money(dc.comprobante_general.cifra_control)+'</small>':''}</td>
    <td>${situacionDecl(x)}</td><td>${!lect&&aprobar&&!x.historial&&!p.anulada&&vig?boton('Anular','decl-anular',`data-id="${esc(a.id)}"`):''}</td></tr>`;})):'';
  return `<details ${z?'open':''} style="margin:12px 0;padding:10px;border:1px dashed var(--amber);border-radius:8px"><summary><b>¿Se pagó y no tienes el comprobante del banco? Registrar dispersión declarada</b>${hechas.length?' · '+hechas.length+' registrada(s)':''}</summary>
   <p class="fhint">Para una dispersión que ya se pagó tal cual la proyección y de la que no se tiene el comprobante bancario. Carga el Excel de la proyección pagada (hoja «PAGO dd-mm-aaaa» o «PARTE k dd-mm-aaaa»): cada transferencia se compara contra esta fotografía por número, nombre, cuenta y neto. Los pagos quedan marcados «declarada sin comprobante bancario», con quien declara y su motivo, y el finiquito los resta como aguinaldo pagado. Si después llega el comprobante BBVA, cada operación de la misma persona, fecha e importe queda marcada como comprobante del pago declarado y al registrarla lo sustituye (con la fecha del banco), sin duplicarlo; con otra fecha, otro importe u otra parte se indica renglón por renglón si lo sustituye o si es otra operación (en un pago único, lo posterior puede ser la segunda parte). Un rechazo del banco retira la declaración sólo si se marca. Lo que toca un pago declarado lo registra administración o contabilidad. Si tienes el comprobante general de BBVA (resumen del lote «Nómina dispersión · Operación autorizada», sin detalle por persona), cárgalo también: debe coincidir en número de registros, total y fecha de aplicación (que es la fecha de pago), y queda archivado y ligado a cada pago.</p>
   ${lista}
   ${lect?'':aprobar?'<label>Proyección pagada · Excel</label><input type="file" id="cag-decl" accept=".xlsx,.xls">':'<p class="fhint">Declarar una dispersión sin comprobante requiere administración o contabilidad.</p>'}
   ${z?vistaDeclarada(u):''}</details>`;
 }
 function vistaDeclarada(u){
  const z=u.decl,h=z.hojas[z.k],v=z.v,caja=x=>`<div class="cg-alerta" style="padding:10px;border:1px solid var(--amber);border-radius:8px;margin:8px 0">${x}</div>`;
  const ex=h.excluidos,exc=[ex.cheque?ex.cheque+' por cheque':'',ex.por_definir?ex.por_definir+' sin cuenta':'',ex.otro_centro?ex.otro_centro+' de otro centro':''].filter(Boolean).join(', ');
  const sel=z.hojas.length>1?`<label>Hoja del Excel</label><select id="cag-decl-hoja">${z.hojas.map((x,i)=>`<option value="${i}" ${i===z.k?'selected':''}>${esc(x.nombre)} · ${x.filas.length} transferencia(s)</option>`).join('')}</select>`:'';
  const dos=u.d.expediente.snapshot.partes===2,fs=u.d.expediente.snapshot.fechas||[];
  const selParte=dos?`<label>Parte que se pagó con esta dispersión</label><select id="cag-decl-parte">${[1,2].map(k=>`<option value="${k}" ${z.parte===k?'selected':''}>Parte ${k} · programada el ${esc(fmtD(fs[k-1]))}</option>`).join('')}</select>`:'';
  const cab=caja(`<b>${esc(z.nombre)}</b> · hoja ${esc(h.nombre)} · ${h.filas.length} transferencia(s) de este centro por $${money(h.filas.reduce((s,f)=>r2(s+Number(f.importe)),0))} · ${dos?'parte '+z.parte:'pago único'}${h.interna?' · proyección interna (sus netos deben ser los de la fotografía fiscal)':''}`
   +(exc?`<br><span class="fhint">No se declaran aquí: ${exc}.</span>`:'')+(h.errores.length?`<br><span style="color:var(--red)">${h.errores.map(esc).join(' · ')}</span>`:'')+(z.error?`<br><span style="color:var(--red)">${esc(z.error)}</span>`:''));
  const fecha=`<label>Fecha en que se pagó la dispersión</label><input type="date" id="cag-decl-fecha" value="${esc(z.fecha)}" max="${esc(today())}">`;
  const cz=z.comp,cg=v?.comprobante,cc=cz?.campos;
  const comp=`<label>Comprobante general BBVA · PDF (opcional)</label>`+(cz?caja(`<b>${esc(cz.nombre)}</b> · folio ${esc(cc.folio)} · ${esc(cc.registros)} registro(s) · cifra de control $${money(cc.cifra_control)} · aplicación ${esc(fmtD(cc.fecha_aplicacion))}${cc.estado?' · '+esc(cc.estado):''} · sin detalle por persona`
    +(z.fechaHoja&&z.fechaHoja!==cc.fecha_aplicacion?`<br><span class="fhint">La fecha de pago se tomó de la fecha de aplicación del comprobante (la hoja dice ${esc(fmtD(z.fechaHoja))}).</span>`:'')
    +(cg?(cg.ok?'<br><span style="color:var(--green)">✓ Coincide con la proyección: número de registros, total y fecha de pago.</span>':`<br><span style="color:var(--red)">${cg.errores.map(esc).join(' · ')}</span>`):'')
    +`<div class="cg-toolbar" style="margin-top:6px">${boton('Quitar comprobante general','decl-comp-quitar')}</div>`)
   :`<input type="file" id="cag-decl-comp" accept=".pdf,application/pdf"><p class="fhint">El resumen de BBVA Net Cash «Nómina dispersión · Operación autorizada» (cifra de control, número de registros, fecha de aplicación y folio), sin detalle por persona. Se archiva y debe coincidir con la proyección.</p>`);
  if(!v)return sel+cab+selParte+fecha+comp;
  const t=v.totales,fuera=v.filas.filter(f=>f.estado==='FUERA_FOTOGRAFIA'),bajas=fuera.filter(f=>f.ficha?.estatus==='BAJA');
  const stats=`<div class="stats"><div class="stat g"><div class="n">$${money(t.importe_registrar)}</div><div class="l">Por registrar · ${t.registrar} pago(s)</div></div><div class="stat"><div class="n">${t.ya_registrados}</div><div class="l">Ya registrados</div></div>
   <div class="stat a"><div class="n">${t.por_confirmar}</div><div class="l">Diferencias por confirmar</div></div><div class="stat${t.bloqueados?' r':''}"><div class="n">${t.bloqueados}</div><div class="l">Bloquean el registro</div></div></div>`;
  const filas=v.filas.map(f=>`<tr><td>${f.linea}</td><td>#${esc(f.numero)} ${esc(f.nombre)}${f.nombre_fotografia&&f.nombre_coincide===false?'<br><small>Fotografía: '+esc(f.nombre_fotografia)+'</small>':''}</td><td>${f.cuenta_mask?'…'+esc(f.cuenta_mask):'—'}</td><td>$${money(f.importe)}</td><td>${$m(f.esperado)}</td>
   <td><b style="color:${f.bloquea?'var(--red)':f.requiere_confirmacion?'var(--amber)':'inherit'}">${esc(ESTADO_DECL[f.estado]||f.estado)}</b>${f.observaciones.length?'<br><small>'+f.observaciones.map(esc).join('; ')+'</small>':''}</td>
   <td>${f.registrar&&f.requiere_confirmacion?`<label style="font-weight:400"><input type="checkbox" data-cag-decl-conf="${f.linea}" ${z.confirmar.has(f.linea)?'checked':''} style="width:auto"> Confirmo que se pagó así</label>`:''}</td></tr>`);
  const sin=v.sin_proyeccion.length?`<p class="fhint"><b>${v.sin_proyeccion.length} persona(s) de la fotografía por transferencia no vienen en la proyección</b> y quedan pendientes: ${v.sin_proyeccion.map(s=>'#'+esc(s.numero??'')+' '+esc(s.nombre)+' ('+$m(s.esperado)+')').join('; ')}.</p>`:'';
  const ayuda=fuera.length?caja(`<b>${fuera.length} persona(s) de la proyección no están en la fotografía.</b> Si siguen activas, envía de nuevo la corrida a conciliación (Nómina → PTU / Aguinaldo → paso 4) y vuelve a cargar este Excel.`
   +(bajas.length&&!u.d.solo_lectura&&u.d.permisos.aprobar?`<br>${bajas.length} son bajas: se pueden agregar a la fotografía «en finiquito» con lo pagado.<div class="cg-toolbar" style="margin-top:6px">${boton('Agregar '+bajas.length+' baja(s) pagada(s) a la fotografía','decl-bajas')}</div>`:'')):'';
  const avisoFecha=v.fecha_distinta?caja(`<b>La parte ${esc(v.parte)} estaba programada el ${esc(fmtD(v.fecha_programada))} y se declara pagada el ${esc(fmtD(v.fecha))}.</b> La fecha decide qué finiquitos restan este aguinaldo.`
   +(v.ok&&v.puede_confirmar?`<label style="font-weight:400;display:block;margin-top:6px"><input type="checkbox" id="cag-decl-fecha-ok" ${z.fechaOk?'checked':''} style="width:auto"> Confirmo que se pagó el ${esc(fmtD(v.fecha))}.</label>`:'')):'';
  const pie=v.ok&&v.puede_confirmar?`<label>Motivo · por qué no hay comprobante bancario${cg?' por persona':''}</label><textarea id="cag-decl-motivo" rows="2" maxlength="500" placeholder="${cg?'Ej. Sólo se tiene el resumen del lote de BBVA Net Cash, sin el detalle por persona':'Ej. Se dispersó desde la banca en línea y no se descargó el comprobante del lote'}">${esc(z.motivo)}</textarea>
    <label style="font-weight:400;display:block;margin-top:6px"><input type="checkbox" id="cag-decl-acepto" ${z.acepto?'checked':''} style="width:auto"> Declaro que esta dispersión se pagó tal cual esta proyección el ${fmtD(v.fecha)}${cg?', como lo ampara el comprobante general BBVA folio '+esc(cg.folio)+', y que no se tiene el detalle por persona.':' y que no se tiene el comprobante bancario.'}</label>
    <div class="cg-toolbar" style="margin-top:8px">${boton(`Registrar ${t.registrar} pago(s) declarados · $${money(t.importe_registrar)}`,'decl-confirmar','',false,true)}${boton('Descartar','decl-cancelar')}</div>`
   :`<p class="fhint">${v.ok?'Registrar requiere administración o contabilidad.':cg&&!cg.ok?'El comprobante general no coincide con la proyección: corrige la fecha, carga el correcto o quítalo.':t.registrar||t.bloqueados?'Corrige los renglones que bloquean el registro.':'No hay pagos por declarar: todo está registrado.'}</p><div class="cg-toolbar">${boton('Descartar','decl-cancelar')}</div>`;
  return sel+cab+selParte+fecha+comp+avisoFecha+stats+tabla(['Renglón','No. / nombre en el Excel','Cuenta','Pagado','Fotografía','Situación',''],filas)+sin+ayuda+pie;
 }
 async function cargarDeclarada(u,file){
  $a('msg').textContent='Leyendo '+file.name+'…';
  const wb=XLSX.read(await file.arrayBuffer(),{type:'array'}),hojas=wb.SheetNames.map(nombre=>({nombre,matriz:XLSX.utils.sheet_to_json(wb.Sheets[nombre],{header:1,defval:'',raw:true,blankrows:true})}));
  const lect=leerProyeccionPagada(hojas,{obra:OBRA?.nombre||'',ejercicio:u.d.expediente.ejercicio});
  $a('msg').textContent='Archivando '+file.name+'…';
  const {a}=await subir(u,file,2,d=>rpcDecl('INICIAR',d));if(!vigente(u))return;
  if(a.estado==='APLICADO'){u.decl=null;toast('Esa proyección ya se declaró en este expediente.','ok');return recargar(u,2);}
  const k=Math.max(0,lect.findIndex(h=>h.filas.length&&!h.errores.length));
  u.decl={archivo:a,nombre:file.name,hojas:lect,k,fecha:lect[k].fecha||'',parte:parteDeHoja(u,lect[k]),v:null,error:'',confirmar:new Set(),acepto:false,motivo:''};
  return previsualizarDeclarada(u);
 }
 // Comprobante general: se lee antes de archivar (si no es el resumen BBVA no se sube); su fecha de aplicación es la de pago.
 async function cargarComprobanteGeneral(u,file){
  const z=u.decl;if(!z)return;
  if(!/[.]pdf$/i.test(file.name))throw Error('El comprobante general se carga en PDF.');
  $a('msg').textContent='Leyendo '+file.name+'…';
  const lect=leerComprobanteGeneral(await pdfBytesToText(new Uint8Array(await file.arrayBuffer())));
  if(!lect)throw Error(file.name+' no es el comprobante general de BBVA Net Cash («Nómina dispersión» con cifra de control, número de registros y fecha de aplicación).');
  if(lect.faltan.length)throw Error(file.name+': no se leyó '+lect.faltan.join(', ')+' del comprobante general.');
  {const ex=u.d.expediente.snapshot;if(lect.detalle||leerBanco(lect.texto,ex.items,WORKERS,ex.fechas,u.d).records.length)throw Error(file.name+' trae el detalle por persona: cárgalo en «Comprobantes BBVA» (cada operación sustituye a su pago declarado).');}
  $a('msg').textContent='Archivando '+file.name+'…';
  const {a}=await subir(u,file,2);if(!vigente(u)||u.decl!==z)return;
  if(a.estado==='APLICADO'&&a.propuesta?.tipo!=='COMPROBANTE_GENERAL')throw Error(file.name+' ya se registró como comprobante bancario con operaciones.');
  z.comp={archivo_id:a.id,nombre:file.name,campos:lect.campos};
  if(lect.campos.fecha_aplicacion&&z.fecha!==lect.campos.fecha_aplicacion){if(z.fechaHoja==null)z.fechaHoja=z.fecha;z.fecha=lect.campos.fecha_aplicacion;}
  return previsualizarDeclarada(u);
 }
 const compDecl=z=>z.comp?{comprobante:{archivo_id:z.comp.archivo_id,campos:z.comp.campos}}:{};
 // Dos partes: la del título («PARTE k DE 2»); si la hoja es «PAGO dd-mm-aaaa», la parte programada en esa fecha (o la más cercana).
 function parteDeHoja(u,h){
  const s=u.d.expediente.snapshot;if(s.partes!==2)return 1;if(h.parte_titulo)return h.parte;
  const fs=s.fechas||[],i=fs.indexOf(h.fecha);if(i>=0)return i+1;
  const dist=f=>Math.abs(new Date(f)-new Date(h.fecha));return h.fecha&&fs.length===2&&dist(fs[1])<dist(fs[0])?2:1;
 }
 async function previsualizarDeclarada(u){
  const z=u.decl;if(!z)return;const h=z.hojas[z.k];z.v=null;z.error='';z.confirmar=new Set();z.acepto=false;z.fechaOk=false;
  if(h.errores.length||!h.filas.length||!z.fecha){if(!z.fecha)z.error='Indica la fecha en que se pagó la dispersión.';return pintar(u);}
  try{const v=await rpcDecl('PREVISUALIZAR',{expediente_id:u.id,archivo_id:z.archivo.id,hoja:h.nombre,parte:z.parte,fecha:z.fecha,filas:h.filas,...compDecl(z)});if(!vigente(u)||u.decl!==z)return;
   // Otra sesión ya la registró o la anuló mientras se revisaba: se recarga en lugar de comparar.
   if(v?.aplicado){u.decl=null;toast(v.anulada?'Esa declaración se anuló en otra sesión: vuelve a cargar el Excel para declararla de nuevo.':'Esa proyección ya se declaró en este expediente.','ok');return recargar(u,2);}
   z.v=v;}
  catch(x){if(u.decl!==z)return;z.error=x.message;}
  pintar(u);
  if(z.v)$a('msg').textContent=`${h.nombre}: ${z.v.totales.registrar} pago(s) por registrar, ${z.v.totales.ya_registrados} ya registrados, ${z.v.totales.bloqueados} bloquean y ${z.v.totales.por_confirmar} por confirmar.`;
 }
 async function confirmarDeclarada(u){
  const z=u.decl,v=z?.v;if(!v)return;const h=z.hojas[z.k];
  if(!v.ok)throw Error('La comparación tiene renglones que bloquean el registro.');
  z.motivo=String($a('decl-motivo')?.value??z.motivo).trim();z.acepto=!!$a('decl-acepto')?.checked;
  if(z.motivo.length<15)throw Error('Escribe por qué no hay comprobante bancario (mínimo 15 caracteres).');
  if(!z.acepto)throw Error('Marca la declaración de que la dispersión se pagó tal cual la proyección.');
  if(v.fecha_distinta&&!(z.fechaOk=!!$a('decl-fecha-ok')?.checked))throw Error(`Confirma que la parte ${v.parte} se pagó el ${fmtD(v.fecha)} (estaba programada el ${fmtD(v.fecha_programada)}).`);
  const falta=v.filas.filter(f=>f.registrar&&f.requiere_confirmacion&&!z.confirmar.has(f.linea));
  if(falta.length)throw Error('Confirma los renglones con diferencias: '+falta.map(f=>'#'+f.numero).join(', ')+'.');
  if(!confirm(`Registrar ${v.totales.registrar} pago(s) por $${money(v.totales.importe_registrar)} como dispersión declarada ${v.comprobante?'con el comprobante general BBVA folio '+v.comprobante.folio+' (sin detalle por persona)':'sin comprobante bancario'} (pago del ${fmtD(v.fecha)})?\n\nQuedan a tu nombre con el motivo; el finiquito de esas personas resta este aguinaldo como pagado.`))return;
  const r=await rpcDecl('CONFIRMAR',{expediente_id:u.id,archivo_id:z.archivo.id,hoja:h.nombre,parte:z.parte,fecha:z.fecha,filas:h.filas.map(f=>({...f,confirmar:z.confirmar.has(f.linea)})),
   huella:v.huella,declaracion:FRASE_DECL,motivo:z.motivo,confirmar_fecha:!!(v.fecha_distinta&&z.fechaOk),...compDecl(z)});
  toast(r.repetido?'La dispersión ya estaba declarada.':`${r.registrados} pago(s) declarados por $${money(r.importe)}${Number(r.ya_registrados)?' · '+r.ya_registrados+' ya estaban registrados':''}.`,'ok');
  u.decl=null;return recargar(u,2);
 }
 async function anularDeclarada(u,id){
  const motivo=prompt('Motivo para anular la dispersión declarada (mínimo 15 caracteres). Sus pagos vuelven a quedar pendientes; los que ya sustituyó su comprobante BBVA siguen pagados. El mismo Excel puede declararse otra vez:');if(motivo==null)return;
  if(!confirm('¿Anular la dispersión declarada? El aguinaldo de esas personas vuelve a calcularse en sus finiquitos. Los pagos no se borran: quedan rechazados con el motivo.'))return;
  const r=await rpcDecl('ANULAR',{expediente_id:u.id,archivo_id:id,confirmacion:FRASE_ANULAR_DECL,motivo:motivo.trim()});
  toast((Number(r.anulados)?`${r.anulados} pago(s) declarados anulados`:'Declaración anulada (sus pagos ya los había rechazado el banco)')+(r.sustituidos?' · '+r.sustituidos+' ya sustituidos por su comprobante BBVA (ésos siguen pagados)':'')+'. El mismo Excel puede declararse otra vez.','ok');return recargar(u,2);
 }
 async function bajasDeclaradas(u){
  const z=u.decl,xs=(z?.v?.filas||[]).filter(f=>f.estado==='FUERA_FOTOGRAFIA'&&f.ficha?.estatus==='BAJA');if(!xs.length)return;
  const datos={expediente_id:u.id,revision:u.d.expediente.revision,filas:xs.map(f=>({trabajador_id:f.ficha.trabajador_id,importe:Number(f.importe).toFixed(2),fecha:z.fecha}))};
  const v=await rpcBajas('PREVISUALIZAR',datos);
  if(v.errores)throw Error('No se pueden agregar: '+v.filas.filter(f=>f.estado==='ERROR').map(f=>'#'+(f.numero??'?')+' '+f.motivo).join('; '));
  if(!v.puede_confirmar)throw Error('Agregar personas a la fotografía requiere administración o contabilidad.');
  if(!confirm(`Agregar a la fotografía ${xs.length} baja(s) que cobraron su aguinaldo (${v.filas.map(f=>'#'+f.numero+' $'+money(f.importe)).join(', ')})? Quedan «en finiquito»; si ya había NOI guardado se vuelve a cargar.`))return;
  await rpcBajas('CONFIRMAR',{...datos,huella:v.huella});toast(xs.length+' baja(s) agregadas a la fotografía.','ok');
  const d=await api('ABRIR',{expediente_id:u.id});if(!vigente(u))return;u.d=d;return previsualizarDeclarada(u);
 }

 /* ---------- Acciones ---------- */
 async function cambio(e){
  const u=U;if(!vigente(u))return;const t=e.target;
  if(t.id==='cag-noi'&&t.files?.[0])return cargarNOI(u,t.files[0]);
  if(t.id==='cag-banco'&&t.files?.length)return cargarBanco(u,[...t.files]);
  if(t.id==='cag-cfdi'&&t.files?.length)return cargarCFDI(u,[...t.files]);
  if(t.id==='cag-decl'&&t.files?.[0])return cargarDeclarada(u,t.files[0]);
  if(t.id==='cag-decl-comp'&&t.files?.[0]&&u.decl)return cargarComprobanteGeneral(u,t.files[0]);
  if(t.id==='cag-decl-hoja'&&u.decl){const z=u.decl;z.k=Number(t.value);const fh=z.hojas[z.k].fecha;if(z.comp){if(fh)z.fechaHoja=fh;}else z.fecha=fh||z.fecha;z.parte=parteDeHoja(u,z.hojas[z.k]);return previsualizarDeclarada(u);}
  if(t.id==='cag-decl-parte'&&u.decl){u.decl.parte=Number(t.value)===2?2:1;return previsualizarDeclarada(u);}
  if(t.id==='cag-decl-fecha'&&u.decl){u.decl.fecha=t.value;return previsualizarDeclarada(u);}
  if(t.id==='cag-decl-motivo'&&u.decl){u.decl.motivo=t.value;return;}
  if(t.id==='cag-decl-acepto'&&u.decl){u.decl.acepto=t.checked;return;}
  if(t.id==='cag-decl-fecha-ok'&&u.decl){u.decl.fechaOk=t.checked;return;}
  if(t.dataset.cagDeclConf!=null&&u.decl){const l=Number(t.dataset.cagDeclConf);if(t.checked)u.decl.confirmar.add(l);else u.decl.confirmar.delete(l);return;}
  if(t.dataset.cagRec!=null){const l=u.banco.lectura,i=t.dataset.cagRec;l.records[Number(i)].seleccionado=t.checked;if(diceNomina(l)){pintar(u);$a('panel').querySelector(`[data-cag-rec="${i}"]`)?.focus();}return;}
  if(t.dataset.cagIdent!=null){u.banco.lectura.records[Number(t.dataset.cagIdent)].confirmar_identidad=t.checked;return;}
  if(t.dataset.cagParte!=null){const r=u.banco.lectura.records[Number(t.dataset.cagParte)];r.parte=Number(t.value);
   if(r.sustituye_declarado&&!declaradosDe(u,r).some(p=>p.id===r.sustituye_declarado&&Number(p.parte)===r.parte))delete r.sustituye_declarado;pintar(u);return;}
  if(t.dataset.cagSust!=null){const recs=u.banco.lectura.records,r=recs[Number(t.dataset.cagSust)],p=declaradoCandidato(u,r,recs);
   if(t.checked&&p){for(const x of recs)if(x!==r&&!x.registrado&&x.sustituye_declarado===p.id)delete x.sustituye_declarado;// un pago declarado, un comprobante
    r.sustituye_declarado=p.id;delete r.otra_operacion;r.parte=Number(p.parte)||r.parte;r.seleccionado=true;}else delete r.sustituye_declarado;pintar(u);return;}
  if(t.dataset.cagOtra!=null){const r=u.banco.lectura.records[Number(t.dataset.cagOtra)];if(t.checked){r.otra_operacion=true;delete r.sustituye_declarado;}else delete r.otra_operacion;pintar(u);return;}
  if(t.id==='cag-fin-ej'&&u.soloFiniquitos){u.d.expediente.ejercicio=Number(t.value);u.finiquitos=null;return pintar(u);}
  if(t.id==='cag-cheque-fecha'){u.fechaCheque=t.value;return;}
  if(t.dataset.cagNum!=null||t.dataset.cagCon!=null){const id=t.dataset.cagNum??t.dataset.cagCon;u.folios=u.folios||{};u.folios[id]={...u.folios[id],[t.dataset.cagNum!=null?'num':'con']:t.value.trim(),auto:false};return;}
  if(t.dataset.cagCand!=null){const i=Number(t.dataset.cagCand);if(t.checked)u.seleccion.add(i);else u.seleccion.delete(i);pintar(u);}
 }
 async function cargarNOI(u,file){
  $a('msg').textContent='Archivando y leyendo '+file.name+'…';
  try{await leerReporteNOI(u,file);}
  catch(e){if(vigente(u)&&u.noi){u.noiFallido={nombre:file.name};pintar(u);}throw e;}
 }
 async function leerReporteNOI(u,file){
  const {a,buf}=await subir(u,file,1);if(!vigente(u))return;
  const wb=XLSX.read(buf,{type:'array'}),hojas=wb.SheetNames.map(nombre=>({nombre,matriz:XLSX.utils.sheet_to_json(wb.Sheets[nombre],{header:1,defval:'',raw:true,blankrows:true})}));
  const lectura=leerNOI(hojas,u.d.expediente.snapshot.items,WORKERS,u.obra);
  const g=await api('PROPUESTA',{expediente_id:u.id,archivo_id:a.id,revision:a.revision,propuesta:{tipo:'NOI',snapshot_sha256:u.d.expediente.snapshot_sha256,rows:lectura.rows,hojas:lectura.hojas}});
  if(!vigente(u))return;
  const ctx=globalThis.contextoArchivoNOI?.({filas:lectura.previas,nombre:file.name,obras:OBRAS}),avisos=ctx?contradiccionesNOI(ctx,{ejercicio:u.d.expediente.ejercicio,obraId:u.obra,obraNombre:OBRA.nombre}):[];
  u.noi={archivo:g,nombre:file.name,lectura,avisos};u.noiFallido=null;pintar(u);
  $a('msg').textContent=(avisos.length?'Revisa el aviso en rojo: el reporte no parece de este expediente. ':'')+`Reporte leído y comparado: ${lectura.comparacion.length} renglones, ${lectura.diferencias} diferencia(s). Pendiente de guardar.`;
 }
 async function leerComprobante(u,file){
  $a('msg').textContent='Archivando y leyendo '+file.name+'…';
  const {a,buf}=await subir(u,file,2);if(!vigente(u))return null;
  if(a.estado==='APLICADO'){toast(file.name+': ya registrado.','ok');return null;}
  const texto=await pdfBytesToText(new Uint8Array(buf)),ex=u.d.expediente.snapshot;
  const lectura=leerBanco(texto,ex.items,WORKERS,ex.fechas,u.d),previa=Array.isArray(a.propuesta?.records)?a.propuesta.records:[],ya=previa.filter(r=>r.registrado).length;
  if(!lectura.records.length&&leerComprobanteGeneral(texto)?.detalle===false)throw Error('Es el comprobante general (resumen del lote, sin detalle por persona): cárgalo en «Registrar dispersión declarada», junto con la proyección pagada.');
  marcarDeclarados(u,lectura);
  if(ya)lectura.records=conservarRegistrados(previa,lectura.records);
  const g=await api('PROPUESTA',{expediente_id:u.id,archivo_id:a.id,revision:a.revision,propuesta:lectura});
  return vigente(u)?{archivo:g,nombre:file.name,lectura,ya,file,foto:u.d.expediente.snapshot_sha256}:null;
 }
 async function cargarBanco(u,files){
  const leidas=[];u.fallidos=u.fallidos||[];
  for(const file of files){
   try{const b=await leerComprobante(u,file);if(!vigente(u))return;if(b)leidas.push(b);}
   catch(e){if(!vigente(u))return;u.fallidos=u.fallidos.filter(x=>x.file!==file&&x.file.name!==file.name).concat({file,error:textoError(e)});}
  }
  // Primero se muestra lo que hay que decidir; lo que coincide completo queda listo para registrarse junto.
  u.cola=[...(u.cola||[]),...(u.banco?[u.banco]:[]),...leidas].filter((b,i,xs)=>xs.findLastIndex(x=>x.archivo.id===b.archivo.id)===i);u.banco=null;
  const varias=u.cola.length>1,k=varias?u.cola.findIndex(b=>!lecturaCompleta(u,b.lectura)):0;if(k>=0)u.banco=u.cola.splice(k,1)[0]||null;
  pintar(u);
  $a('msg').textContent=varias?`${u.cola.length+(u.banco?1:0)} comprobantes leídos. Registra juntos los que coinciden y revisa los demás.`
   :u.banco&&leidas.length?`${u.banco.nombre}: ${u.banco.lectura.records.length} operación(es)${u.banco.ya?' ('+u.banco.ya+' ya registradas)':''}. Revisa la selección y registra.`:'';
  if(files.length===1&&!leidas.length&&u.fallidos.some(x=>x.file===files[0]))throw Error(files[0].name+': '+u.fallidos.find(x=>x.file===files[0]).error);
 }
 // La siguiente lectura en espera. Si la fotografía cambió (p. ej. se agregaron bajas pagadas), se vuelve a leer contra la vigente.
 async function siguienteLectura(u){
  while(!u.banco&&u.cola?.length){
   const k=u.cola.findIndex(b=>!lecturaCompleta(u,b.lectura)),b=u.cola.splice(k<0?0:k,1)[0];
   if(b.foto===u.d.expediente.snapshot_sha256){u.banco=b;break;}
   try{u.banco=await leerComprobante(u,b.file);if(!vigente(u))return;}catch(e){if(!vigente(u))return;u.fallidos=[...(u.fallidos||[]),{file:b.file,error:textoError(e)}];}
  }
  pintar(u);
 }
 /* Un comprobante con parte de sus operaciones ya registradas se vuelve a leer (p. ej. después de agregar personas a la
    fotografía): las registradas se conservan intactas (el servidor lo exige) y sólo las pendientes toman la lectura nueva. */
 const claveOperacion=r=>[String(r.fecha||''),Number(r.importe||0).toFixed(2),String(r.titular||'').trim().toUpperCase(),String(r.mask||r.cuenta||'').replace(/\D/g,'').slice(-4)].join('|');
 function conservarRegistrados(previa,nuevos){
  if(previa.length!==nuevos.length||previa.some((r,i)=>r.registrado&&claveOperacion(r)!==claveOperacion(nuevos[i])))
   throw Error('Este comprobante ya tiene operaciones registradas y la nueva lectura no coincide renglón por renglón; no se vuelve a leer.');
  return nuevos.map((r,i)=>previa[i].registrado?previa[i]:r);
 }
 // Pagos declarados sin comprobante vigentes de la persona del renglón (un rechazo sólo puede retirar los de su fecha o anteriores;
 // si se declaró después de la fecha programada de su parte, desde esa fecha: el banco pudo aplicarlo desde entonces).
 const dia=v=>String(v||'').slice(0,10),cent=v=>Number(v).toFixed(2);
 function declaradosDe(u,r){
  if(!r?.trabajador_id||!['EXITOSO','RECHAZADO'].includes(r.estado))return [];
  const fs=(u.d.expediente?.snapshot?.fechas||[]).map(dia),desde=p=>{const fp=fs[Number(p.parte)-1];return fp&&dia(p.fecha_pago)>fp?fp:dia(p.fecha_pago);};
  return (u.d.pagos||[]).filter(p=>p.declaracion&&p.estado==='EXITOSO'&&p.trabajador_id===r.trabajador_id&&(r.estado==='EXITOSO'||dia(r.fecha)>=desde(p)));
 }
 // ¿La operación del renglón puede ser la misma que el pago declarado? (misma regla que el servidor) Misma
 // fecha en cualquier parte; pago único: la declarada es ese pago: toda operación en o antes de la fecha programada y, si se
 // declaró después de esa fecha (el banco la aplicó tarde), cualquiera; dos partes: la misma parte, o la fecha en la ventana
 // de la parte declarada (el banco pudo ejecutarla tarde o temprano).
 function alcanceDeclarado(u,p,r){
  const fs=(u.d.expediente.snapshot.fechas||[]).map(dia),df=dia(p.fecha_pago),nf=dia(r.fecha),dp=Number(p.parte),np=Number(r.parte||1);
  if(df===nf)return true;if(fs.length===1)return nf<=fs[0]||df>fs[0];
  return dp===np||(dp===1&&!!fs[1]&&nf<fs[1])||(dp===2&&!!fs[0]&&nf>fs[0]);
 }
 // Candidato que se ofrece en el renglón: el marcado, el de misma fecha e importe, el que el servidor detendría (el mismo que
 // cita su aviso) o el de su parte; primero los que no reclama otro renglón (al marcarlo aquí, el otro renglón lo suelta).
 function declaradoCandidato(u,r,recs){
  const otros=new Set((recs||[]).filter(x=>x!==r&&!x.registrado&&x.sustituye_declarado).map(x=>x.sustituye_declarado)),todos=declaradosDe(u,r);
  const elegir=xs=>xs.find(p=>p.id===r.sustituye_declarado)||xs.find(p=>dia(p.fecha_pago)===dia(r.fecha)&&cent(p.importe)===cent(r.importe))||conflictoEn(u,r,xs)
   ||xs.find(p=>Number(p.parte)===Number(r.parte||1))||null;
  return elegir(todos.filter(p=>!otros.has(p.id)))||elegir(todos);
 }
 const conflictoEn=(u,r,xs)=>{const ys=xs.filter(p=>alcanceDeclarado(u,p,r));
  return ys.find(p=>dia(p.fecha_pago)===dia(r.fecha))||ys.find(p=>Number(p.parte)===Number(r.parte||1))||ys[0]||null;};
 // Lo que el servidor detiene sin indicación: una operación de una persona con pago declarado vigente a su alcance (un rechazo,
 // sólo de los declarados de su fecha o anteriores: lo registra administración o contabilidad, que decide si lo retira).
 function conflictoDeclarado(u,r){
  if(!['EXITOSO','RECHAZADO'].includes(r?.estado))return null;return conflictoEn(u,r,declaradosDe(u,r));
 }
 // Al leer el comprobante: la operación EXITOSA de la misma persona, fecha e importe que un pago declarado vigente es su
 // comprobante (antes que un rechazo del mismo día: el reintento que sí pasó). Administración o contabilidad la dejan marcada y
 // seleccionada (también el rechazo, si no hay operación exitosa igual); a un operador se le deseleccionan las que chocan.
 function marcarDeclarados(u,lectura){
  const aprobar=!!u.d.permisos?.aprobar,usados=new Set(),rs=lectura.records.map(r=>({...r})),clave=r=>[r.trabajador_id,dia(r.fecha),cent(r.importe)].join('|');
  const exitosas=new Set(rs.filter(r=>r.estado==='EXITOSO'&&r.trabajador_id).map(clave));
  for(const estado of ['EXITOSO','RECHAZADO'])for(const r of rs){
   if(r.registrado||r.estado!==estado||r.asociacion?.estado!=='COINCIDE')continue;
   if(estado==='RECHAZADO'&&exitosas.has(clave(r)))continue;
   const p=declaradosDe(u,r).find(x=>!usados.has(x.id)&&dia(x.fecha_pago)===dia(r.fecha)&&cent(x.importe)===cent(r.importe));
   if(!aprobar){if(p||conflictoDeclarado(u,r))r.seleccionado=false;continue;}
   if(p){usados.add(p.id);r.sustituye_declarado=p.id;r.parte=Number(p.parte)||r.parte;r.seleccionado=true;}
  }
  lectura.records=rs;return lectura;
 }
 async function importarBanco(u){
  if(!u.banco)return;
  const l=u.banco.lectura,sel=l.records.filter(r=>!r.registrado&&r.seleccionado),raros=sel.filter(r=>r.estado==='EXITOSO'&&importeDistinto(u,r));
  if(sel.length&&(diceNomina(l)||raros.length)&&!confirm((diceNomina(l)?`El comprobante dice ${diceNomina(l)} y no menciona aguinaldo.\n\n`:'')
   +(raros.length?`${raros.length} pago(s) no son por el importe esperado de aguinaldo:\n${raros.slice(0,8).map(r=>`• ${r.titular||'Sin titular'} · $${money(r.importe)} · esperado $${money(personaDe(u,r.trabajador_id).partes[(r.parte||1)-1].transferir)}`).join('\n')}${raros.length>8?`\ny ${raros.length-8} más`:''}\n\n`:'')
   +`¿Registrar ${sel.length} pago(s) por $${money(sel.reduce((t,r)=>r2(t+Number(r.importe)),0))} como AGUINALDO?`))return;
  const r=await registrarLectura(u,u.banco);
  toast(r.repetido?'El comprobante ya estaba registrado.':`${r.importados} pago(s) registrados${r.reutilizados?' · '+r.reutilizados+' vinculados a existentes':''}.`,'ok');
  u.banco=null;await recargar(u,2);if(vigente(u)&&u.cola?.length)await siguienteLectura(u);
 }
 async function registrarJuntos(u){
  const xs=[...(u.banco?[u.banco]:[]),...(u.cola||[])].filter(b=>!b.error&&lecturaCompleta(u,b.lectura));if(!xs.length)return;
  const pend=xs.flatMap(b=>b.lectura.records.filter(r=>!r.registrado&&r.seleccionado));
  if(!confirm(`Registrar ${xs.length} comprobante(s) con ${pend.length} pago(s) por $${money(pend.reduce((t,r)=>r2(t+Number(r.importe)),0))}. Todos coinciden en persona e importe con la fotografía. ¿Continuar?`))return;
  const hechos=new Set();let pagos=0;
  for(const b of xs){
   try{const r=await registrarLectura(u,b);if(!vigente(u))return;hechos.add(b);pagos+=Number(r.importados)||0;}
   catch(e){if(!vigente(u))return;b.error=e.message;}
  }
  u.cola=(u.cola||[]).filter(b=>!hechos.has(b));if(hechos.has(u.banco))u.banco=null;
  const mal=xs.length-hechos.size;
  toast(`${hechos.size} comprobante(s) registrados con ${pagos} pago(s).`+(mal?` ${mal} no se pudo registrar: revisa el motivo en la lista.`:''),mal?'err':'ok');
  await recargar(u,2);if(vigente(u)&&!u.banco&&u.cola.some(b=>!lecturaCompleta(u,b.lectura)))await siguienteLectura(u);
 }
 async function registrarLectura(u,b){
  const recs=b.lectura.records.filter(r=>!r.registrado&&r.seleccionado);
  // Una operación EXITOSA de una persona con pago declarado vigente en esa parte, sin indicar si lo sustituye o si es otra, sería
  // un doble pago (el servidor también la detiene).
  const choque=recs.find(r=>r.estado==='EXITOSO'&&!r.sustituye_declarado&&r.otra_operacion!==true&&conflictoDeclarado(u,r));
  if(choque){const p=conflictoDeclarado(u,choque);throw Error(`La operación del ${fmtD(dia(choque.fecha))} por $${money(choque.importe)} (${choque.titular||'sin titular'}) es de una persona con pago declarado sin comprobante ${dia(p.fecha_pago)===dia(choque.fecha)?'del mismo día':'del '+fmtD(dia(p.fecha_pago))}: `
   +(u.d.permisos?.aprobar?'marca si lo sustituye o si es otra operación, o quítala de la selección.':'la registra administración o contabilidad; quítala de la selección.'));}
  const rch=!u.d.permisos?.aprobar&&recs.find(r=>r.estado==='RECHAZADO'&&conflictoDeclarado(u,r));
  if(rch){const p=conflictoDeclarado(u,rch);throw Error(`El rechazo del ${fmtD(dia(rch.fecha))} por $${money(rch.importe)} (${rch.titular||'sin titular'}) es de una persona con pago declarado sin comprobante del ${fmtD(dia(p.fecha_pago))}: lo registra administración o contabilidad (decide si retira la declaración); quítalo de la selección.`);}
  const vencida=recs.find(r=>r.sustituye_declarado&&!declaradosDe(u,r).some(p=>p.id===r.sustituye_declarado));
  if(vencida)throw Error(`El pago declarado que sustituía la operación del ${fmtD(dia(vencida.fecha))} (${vencida.titular||'sin titular'}) ya no está vigente: vuelve a cargar el comprobante.`);
  // El conciliador vería como posible duplicado una operación de misma persona, importe, estado y fecha ya registrada en otro
  // archivo; si todas ésas son pagos declarados ya no vigentes (anulados, sustituidos o retirados), o el vigente es justo el que
  // este renglón sustituye (o el que indica que es otra operación), no es un duplicado. Un declarado vigente sin esa indicación
  // sí lo es (p. ej. capturado en otra parte): el conciliador lo detiene.
  b.lectura.records=b.lectura.records.map(r=>{if(r.registrado||!r.seleccionado)return r;
   const dup=(u.d.pagos||[]).filter(p=>p.trabajador_id===r.trabajador_id&&cent(p.importe)===cent(r.importe)&&p.estado===r.estado&&dia(p.fecha_pago)===dia(r.fecha)&&p.archivo_id!==b.archivo.id);
   return dup.length&&dup.every(p=>p.declaracion&&(p.estado!=='EXITOSO'||p.id===r.sustituye_declarado||r.otra_operacion===true))?{...r,confirmar_pago_distinto:true}:r;});
  const g=await api('PROPUESTA',{expediente_id:u.id,archivo_id:b.archivo.id,revision:b.archivo.revision,propuesta:b.lectura});
  b.archivo=g;
  return api('IMPORTAR_BANCO',{expediente_id:u.id,archivo_id:g.id,revision:g.revision,confirmar:true});
 }
 /* Expedición en la misma tabla: número y consecutivo por renglón, todos de una vez y con el resultado de cada uno. */
 const pendientesCheque=u=>u.d.resumen.personas.flatMap(p=>p.cheques.filter(q=>q.estatus==='PENDIENTE').map(q=>({...q,p})));
 const siguienteFolio=v=>{const m=String(v||'').match(/^(.*?)(\d+)$/);return m?m[1]+String(BigInt(m[2])+1n).padStart(m[2].length,'0'):'';};
 const textoFolio=u=>(fs=>fs.some(f=>f.auto)&&!fs.some(f=>f.num&&!f.auto))(pendientesCheque(u).map(q=>u.folios?.[q.id]||{}))?`<b>Numeración propuesta:</b> sigue a la última usada en el centro (cheques de nómina y de aguinaldo). Compárala con los cheques impresos antes de expedir. Si usas otra chequera, corrige el primer renglón y pulsa «Numerar los siguientes».`
  :'Escribe el número y el consecutivo de cada cheque impreso. «Numerar los siguientes» continúa la numeración desde el último renglón que escribiste.';
 /* Propone el folio que sigue en el centro para la primera parte pendiente. Sólo llena renglones vacíos y una sola vez: lo que la
    persona escribe o borra se respeta. Si no se pudo leer el control de folios, los campos quedan vacíos como siempre. */
 async function proponerFolios(u){
  const todos=u.d.solo_lectura||typeof cfCargar!=='function'?[]:pendientesCheque(u),parte=Math.min(...todos.map(q=>Number(q.parte))),qs=todos.filter(q=>Number(q.parte)===parte),vistos=u.foliosVistos=u.foliosVistos||new Set();
  const lleno=()=>todos.some(q=>u.folios?.[q.id]?.num||u.folios?.[q.id]?.con);if(lleno()||qs.every(q=>vistos.has(q.id)))return;
  qs.forEach(q=>vistos.add(q.id));
  try{
   const s=cfSiguiente(await cfCargar(u.obra.id)),campos=[...($a('panel')?.querySelectorAll('[data-cag-num],[data-cag-con]')||[])];
   if(!vigente(u)||u.vista!==4||!s.numero||!s.consecutivo||lleno()||campos.some(x=>x.value))return;
   let num=s.numero,con=s.consecutivo;u.folios=u.folios||{};
   for(const q of qs){const v=u.folios[q.id]={num,con,auto:true};for(const x of campos){if(x.dataset.cagNum===q.id)x.value=v.num;if(x.dataset.cagCon===q.id)x.value=v.con;}num=siguienteFolio(num);con=siguienteFolio(con);}
   const t=$a('panel').querySelector('[data-cag-folio]');if(t)t.innerHTML=textoFolio(u);
  }catch{qs.forEach(q=>vistos.delete(q.id));}
 }
 // Continúa desde el último renglón escrito a mano; los propuestos se vuelven a numerar a partir de ése.
 function numerarCheques(u){
  const qs=pendientesCheque(u),f=u.folios=u.folios||{},ok=q=>f[q.id]?.num&&f[q.id]?.con;let k=-1;qs.forEach((q,i)=>{if(ok(q)&&!f[q.id].auto)k=i;});if(k<0)k=qs.findIndex(ok);
  if(k<0)throw Error('Escribe el número y el consecutivo de un cheque para continuar la numeración desde ahí.');
  for(let i=k+1;i<qs.length;i++){const a=f[qs[i-1].id],num=siguienteFolio(a.num),con=siguienteFolio(a.con);if(!num||!con)throw Error('El número y el consecutivo deben terminar en dígitos para poder continuar la numeración.');f[qs[i].id]={num,con,auto:true};}
  pintar(u);
 }
 async function expedirCheques(u){
  const f=u.folios||{},qs=pendientesCheque(u).filter(q=>f[q.id]?.num||f[q.id]?.con);if(!qs.length)throw Error('Escribe el número y el consecutivo de los cheques que vas a expedir.');
  const falta=qs.find(q=>!f[q.id].num||!f[q.id].con);if(falta)throw Error('Falta el número o el consecutivo de #'+falta.p.numero+' '+falta.p.nombre+'.');
  for(const k of ['num','con']){const vistos=new Set();for(const q of qs){const v=f[q.id][k].toUpperCase();if(vistos.has(v))throw Error(`El ${k==='num'?'número de cheque':'consecutivo'} ${v} está repetido.`);vistos.add(v);}}
  const fecha=u.fechaCheque||today();
  if(!confirm(`Expedir ${qs.length} cheque(s) de aguinaldo por $${money(qs.reduce((t,q)=>r2(t+Number(q.importe)),0))} con fecha ${fmtD(fecha)}:\n\n${qs.map(q=>`• #${q.p.numero} ${q.p.nombre} · cheque ${f[q.id].num} / ${f[q.id].con} · $${money(q.importe)}`).join('\n')}\n\n${qs.some(q=>f[q.id].auto)?'Compara cada folio con el cheque impreso. ':''}Cada uno queda registrado como pagado. ¿Continuar?`))return;
  u.mensajesCheques=[];const total=qs.reduce((t,q)=>r2(t+Number(q.importe)),0);
  for(const [i,q] of qs.entries()){
   if($a('msg'))$a('msg').textContent=`Expidiendo ${i+1} de ${qs.length} cheque(s) por $${money(total)}… No cierres la ventana.`;
   try{await api('EXPEDIR_CHEQUE',{cheque_id:q.id,num_cheque:f[q.id].num,consecutivo:f[q.id].con,fecha});u.mensajesCheques.push({ok:true,texto:`#${q.p.numero} ${q.p.nombre}: cheque ${f[q.id].num} expedido`});delete f[q.id];}
   catch(e){u.mensajesCheques.push({ok:false,...(incierto(e)?{id:q.id,quien:`#${q.p.numero} ${q.p.nombre}`}:{}),texto:`#${q.p.numero} ${q.p.nombre}: ${incierto(e)?'se cortó la conexión y no sabemos si quedó expedido':e.message}`});}
   if(!vigente(u))return;
  }
  // Sin respuesta, lo dice el expediente recién leído: si ya no está pendiente, sí quedó expedido.
  let leido=true;try{await recargar(u,4);}catch{leido=false;}
  if(!vigente(u))return;
  if(leido)for(const m of u.mensajesCheques.filter(m=>m.id)){const q=u.d.resumen.personas.flatMap(p=>p.cheques).find(q=>q.id===m.id);
   if(q&&q.estatus!=='PENDIENTE'){m.ok=true;m.texto=`${m.quien}: cheque ${q.num_cheque||f[m.id]?.num} expedido`;delete f[m.id];}else if(q)m.texto=`${m.quien}: no se expidió porque se cortó la conexión. Vuelve a intentarlo.`;}
  if($a('msg'))$a('msg').textContent='';pintar(u);
  const mal=u.mensajesCheques.filter(m=>!m.ok).length;toast(`${qs.length-mal} cheque(s) expedidos y registrados como pago.`+(mal?` ${mal} no se pudo expedir: revisa el motivo.`:''),mal?'err':'ok');
 }
 async function cargarCFDI(u,files){
  u.mensajes=[];const xml=files.filter(f=>/\.xml$/i.test(f.name)),pdf=files.filter(f=>/\.pdf$/i.test(f.name)),ex=u.d.expediente.snapshot;
  for(const file of [...xml,...pdf]){
   try{
    $a('msg').textContent='Archivando y leyendo '+file.name+'…';
    const {a,buf}=await subir(u,file,3);if(!vigente(u))return;
    if(/\.xml$/i.test(file.name)){
     const c=leerCFDI(new TextDecoder().decode(buf),ex.items,WORKERS);
     // El recibo lo timbra la empresa del centro; uno de otra empresa no es la nómina de este expediente.
     const rfc=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9Ñ&]/g,''),empresa=rfc((typeof CFGEMP==='object'&&CFGEMP?.['empresa_'+u.d.expediente.empresa_codigo]||{}).rfc),emisor=rfc(c.datos.rfc_emisor);
     if(empresa&&emisor!==empresa)throw Error(`El emisor no corresponde a la empresa de este centro: lo timbró ${emisor||'un RFC que no se lee'} y la empresa es ${empresa}. No se registró.`);
     const r=await api('REGISTRAR_TIMBRADO',{expediente_id:u.id,archivo_id:a.id,trabajador_id:c.trabajador_id,datos:c.datos});
     const p=personaDe(u,c.trabajador_id);u.mensajes.push({ok:true,texto:`${file.name}: #${p?.numero} ${p?.nombre} · UUID ${c.datos.uuid} · ${r.repetido?'ya registrado':ESTADO[r.estado_timbrado]||r.estado_timbrado}${empresa?'':' · no se comprobó la empresa que lo timbró: falta su RFC en la configuración'}`});
    }else{
     const uuid=uuidDePDF(await pdfBytesToText(new Uint8Array(buf)));if(!uuid)throw Error('El PDF no muestra un UUID (folio fiscal).');
     await api('VINCULAR_PDF',{expediente_id:u.id,archivo_id:a.id,uuid});u.mensajes.push({ok:true,texto:`${file.name}: PDF vinculado al UUID ${uuid}`});
    }
   }catch(e){u.mensajes.push({ok:false,texto:file.name+': '+textoError(e)});}
  }
  if(vigente(u))$a('msg').textContent=files.length+' archivo(s) leído(s). El resultado de cada uno está en la lista.';
  await recargar(u,3);
 }
 async function accion(b){
  const u=U;if(!vigente(u))return;const a=b.dataset.cag;
  if(a==='lista')return abrir({lista:true});
  if(a==='vista'){const paso=Number(b.dataset.paso),consulta=paso===2&&!u.d.resumen.noi.cero;if(!u.d.solo_lectura&&!consulta&&paso!==u.d.expediente.paso_actual){const r=await api('PASO',{expediente_id:u.id,paso,revision:u.d.expediente.revision});u.d.expediente.paso_actual=r.paso_actual;u.d.expediente.revision=r.revision;}
   u.vista=paso;if(paso===4&&!u.candidatos)u.candidatos=await api('CANDIDATOS',{expediente_id:u.id});return pintar(u);}
  if(a==='guardar-noi'){const n=u.noi;if(!n)return;const dudas=dudasNOI(u);
   if(dudas.length&&!confirm('Antes de guardar, revisa:\n• '+dudas.join('\n• ')+'\n\n¿Guardar esta conciliación de todos modos?'))return;
   const r=await api('GUARDAR_NOI',{expediente_id:u.id,archivo_id:n.archivo.id,revision:n.archivo.revision});
   toast(r.cero?'Conciliación NOI guardada: cero diferencias.':`NOI guardado con ${r.diferencias} diferencia(s).`,r.cero?'ok':'err');u.noi=null;u.noiFallido=null;return recargar(u,1);}
  if(a==='importar-banco')return importarBanco(u);
  if(a==='banco-todos'){for(const r of marcables(u.banco.lectura))r.seleccionado=true;return pintar(u);}
  if(a==='decl-confirmar')return confirmarDeclarada(u);
  if(a==='decl-cancelar'){u.decl=null;return pintar(u);}
  if(a==='decl-comp-quitar'&&u.decl){const z=u.decl;z.comp=null;if(z.fechaHoja!=null){z.fecha=z.fechaHoja;z.fechaHoja=null;}return previsualizarDeclarada(u);}
  if(a==='decl-anular')return anularDeclarada(u,b.dataset.id);
  if(a==='decl-bajas')return bajasDeclaradas(u);
  if(a==='agregar-bajas'){const b=u.banco,fs1=(u.d.expediente.snapshot.fechas||[]).map(x=>String(x).slice(0,10)),xs=b?b.lectura.records.filter(r=>r.baja_fuera&&!r.baja_fuera.posterior&&!r.trabajador_id&&fs1.includes(String(r.fecha).slice(0,10))):[];if(!xs.length)return;
   const datos={expediente_id:u.id,revision:u.d.expediente.revision,filas:xs.map(r=>({trabajador_id:r.baja_fuera.trabajador_id,importe:Number(r.importe).toFixed(2),fecha:String(r.fecha).slice(0,10)}))};
   const v=await rpcBajas('PREVISUALIZAR',datos);
   if(v.errores)throw Error('No se pueden agregar: '+v.filas.filter(f=>f.estado==='ERROR').map(f=>'#'+(f.numero??'?')+' '+f.motivo).join('; '));
   if(!v.puede_confirmar)throw Error('Agregar personas a la fotografía requiere administración o contabilidad.');
   if(!confirm(`Agregar a la fotografía ${xs.length} baja(s) que cobraron su aguinaldo (${v.filas.map(f=>'#'+f.numero+' $'+money(f.importe)).join(', ')})? Quedan «en finiquito»; si ya había NOI guardado se vuelve a cargar.`))return;
   await rpcBajas('CONFIRMAR',{...datos,huella:v.huella});
   for(const r of xs){r.trabajador_id=r.baja_fuera.trabajador_id;r.asociacion=r.baja_fuera.asociacion;r.seleccionado=true;delete r.baja_fuera;}
   toast(xs.length+' baja(s) agregadas a la fotografía. Registra ahora los pagos seleccionados.','ok');return recargar(u,2);}
  if(a==='excel-parte')return excelParte(u,Number(b.dataset.parte)-1);
  if(a==='finiquitos-revisar'){b.disabled=true;try{return await revisarFiniquitos(u);}finally{if(b.isConnected)b.disabled=false;}}
  if(a==='finiquitos-actualizar'){b.disabled=true;try{return await actualizarFiniquitos(u);}finally{if(b.isConnected)b.disabled=false;}}
  if(a==='lecturas-registrar')return registrarJuntos(u);
  if(a==='lectura-ver'){const i=Number(b.dataset.i),x=u.cola?.[i];if(!x)return;u.cola.splice(i,1);if(u.banco)u.cola.push(u.banco);u.banco=null;delete x.error;
   if(x.foto===u.d.expediente.snapshot_sha256){u.banco=x;return pintar(u);}
   try{const nueva=await leerComprobante(u,x.file);if(!vigente(u))return;u.banco=nueva;$a('msg').textContent='';}catch(e){if(!vigente(u))return;u.fallidos=[...(u.fallidos||[]),{file:x.file,error:textoError(e)}];}
   return pintar(u);}
  if(a==='lectura-reintentar'){const xs=b.dataset.i==='todos'?u.fallidos:[u.fallidos[Number(b.dataset.i)]].filter(Boolean);u.fallidos=u.fallidos.filter(x=>!xs.includes(x));return cargarBanco(u,xs.map(x=>x.file));}
  if(a==='cand-todos'){const el=(u.candidatos?.filas||[]).map((f,i)=>f.elegible?i:-1).filter(i=>i>=0);u.seleccion=new Set(u.seleccion.size===el.length?[]:el);return pintar(u);}
  if(a==='cheques-numerar')return numerarCheques(u);
  if(a==='cheques-expedir')return expedirCheques(u);
  // También se vuelve a leer el expediente: los cheques creados sin que llegara la respuesta aparecen para capturar su folio.
  if(a==='candidatos'){await recargar(u,4);if(!vigente(u))return;u.candidatos=await api('CANDIDATOS',{expediente_id:u.id});u.seleccion=new Set();return pintar(u);}
  if(a==='confirmar-cheques'){const c=u.candidatos,sel=[...u.seleccion].map(i=>c.filas[i]).filter(f=>f?.elegible);if(!sel.length)throw Error('Selecciona candidatos.');
   if(!confirm(`Crear ${sel.length} cheque(s) de aguinaldo por $${money(sel.reduce((s,f)=>s+Number(f.importe),0))}?`))return;
   const r=await api('CONFIRMAR_CHEQUES',{expediente_id:u.id,seleccion:sel.map(f=>({trabajador_id:f.trabajador_id,parte:f.parte})),huella:c.huella,confirmacion:'CONFIRMAR CHEQUES REVISADOS'});
   toast(r.creados+' cheque(s) pendientes de expedir.','ok');u.candidatos=null;u.seleccion=new Set();await recargar(u,4);u.candidatos=await api('CANDIDATOS',{expediente_id:u.id});return pintar(u);}
  if(a==='expedir'){const f=u.folios?.[b.dataset.id]||{},q=pendientesCheque(u).find(x=>x.id===b.dataset.id),quien=q?`#${q.p.numero} ${q.p.nombre} · $${money(q.importe)}`:'este cheque';let num=f.num,con=f.con;
   if(!num){num=prompt(quien+'\nNúmero de cheque:');if(num==null)return;}if(!con){con=prompt(quien+'\nConsecutivo:');if(con==null)return;}
   if(!num.trim()||!con.trim())throw Error('Falta el número o el consecutivo de '+quien+'.');
   if(!confirm(`¿Expedir el cheque ${num.trim()} / ${con.trim()} de ${quien}?${f.auto?' Compara el folio con el cheque impreso.':''} Queda registrado como pagado.`))return;
   await api('EXPEDIR_CHEQUE',{cheque_id:b.dataset.id,num_cheque:num.trim(),consecutivo:con.trim(),...(u.fechaCheque?{fecha:u.fechaCheque}:{})});toast('Cheque expedido y registrado como pago.','ok');return recargar(u,4);}
  if(a==='entregar'){await api('ENTREGAR_CHEQUE',{cheque_id:b.dataset.id});return recargar(u,4);}
  if(a==='cancelar-cheque'){const motivo=prompt('Motivo de la cancelación (queda en la bitácora):');if(motivo==null)return;await api('CANCELAR_CHEQUE',{cheque_id:b.dataset.id,motivo:motivo.trim()});toast('Cheque cancelado; su folio queda ocupado.','ok');u.candidatos=null;return recargar(u,4);}
  if(a==='anular-timbrado'){const motivo=prompt('Motivo para anular el CFDI registrado:');if(motivo==null)return;await api('ANULAR_TIMBRADO',{expediente_id:u.id,timbrado_id:b.dataset.id,motivo:motivo.trim()});return recargar(u,3);}
  if(a==='cerrar'){const dc=(u.d.pagos||[]).filter(p=>p.declaracion&&p.estado==='EXITOSO');
   if(!confirm('¿Cerrar el expediente como conciliado? Quedará de consulta.'+(dc.length?`\n\n${dc.length} pago(s) por $${money(dc.reduce((s,p)=>r2(s+Number(p.importe)),0))} son dispersión declarada sin comprobante bancario: al cerrar quedan así y ya no se pueden anular ni sustituir por su comprobante.`:'')))return;await api('CERRAR',{expediente_id:u.id});toast('Expediente de aguinaldo conciliado.','ok');return recargar(u,4);}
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
  if(segunda.length&&segunda.length===bloqueos.length&&(!reemplazos.length||reemplazos.every(x=>x.estado==='ABIERTO'&&x.obra_id===x.obra_pedida)))return enviarSegundaParte(pr,fs,segunda,reemplazos);
  if(bloqueos.length){
   const texto='No se crea una nueva fotografía porque estas personas ya están en un expediente vigente:\n'+bloqueos.map(x=>'• '+describe(x)+'. '+x.motivo+'.').join('\n');
   const propio=bloqueos.find(x=>x.obra_id===OBRA?.id);
   if(propio&&confirm(texto+'\n\n¿Abrir el expediente folio '+propio.folio+'?')){closeModal();await abrirExpediente(propio.id);return [];}
   throw Error(texto.replace(/\n•?\s*/g,' '));
  }
  if(reemplazos.length&&!c.puede_reemplazar)throw Error('Ya existe una fotografía abierta con estas personas ('+reemplazos.map(describe).join('; ')+'). Sólo administración o contabilidad pueden reemplazarla por la corrida recalculada; mientras tanto puedes continuar en ese expediente.');
  // 21/12/2026: personas que están en otro folio sólo por su ciclo anterior (reingresaron después de ese pago): no bloquean.
  const cicloAnt=(c?.ciclo_anterior||[]).filter(x=>Number(x.personas)>0);
  const avisoCiclo=cicloAnt.length?'\n\nCiclo nuevo por reingreso:\n'+cicloAnt.map(x=>`• ${x.centro}: ${x.personas} persona(s) del folio ${x.folio} (${(x.numeros||[]).slice(0,10).map(k=>'#'+k).join(', ')}${(x.numeros||[]).length>10?'…':''}) reingresaron después de ese pago; aquel aguinaldo cerró su ciclo anterior y ya cuenta en el finiquito de su baja`).join('\n')
   +'\nEste expediente concilia su aguinaldo del ciclo nuevo.':'';
  const aviso=avisoCiclo+(reemplazos.length?'\n\nReemplaza la fotografía anterior:\n'+reemplazos.map(x=>'• '+describe(x)+(x.archivos?` · ${x.archivos} archivo(s) cargado(s)`:'')).join('\n')
   +'\nLa anterior queda CANCELADA (no se borra; su NOI cargado se conserva como consulta) y tendrás que volver a cargar el reporte NOI en el nuevo folio.':'');
  if(!confirm(`${reemplazos.length?'Volver a enviar':'Crear'} ${fs.length} expediente(s) de conciliación de aguinaldo ${pr.p.ejercicio}:\n\n${fs.map(f=>`• ${f.centro}: ${f.snapshot.items.length} persona(s), $${money(f.snapshot.items.reduce((s,i)=>s+i.transferir,0))}`).join('\n')}\n\n${pr.partes===2?'Dos partes: '+pr.fechas.map(fmtD).join(' y '):'Pago único: '+fmtD(pr.fechas[0])}.${aviso}\n\n¿Continuar?`))return [];
  let motivo='';
  if(reemplazos.length){
   motivo=prompt('Motivo del reemplazo (queda en la bitácora):','Corrida de aguinaldo recalculada');if(motivo==null)return [];
   motivo=motivo.trim();if(motivo.length<5)throw Error('Escribe el motivo del reemplazo (mínimo 5 caracteres).');
  }
  const creados=[],fallidos=[];
  for(const f of fs){try{
   const datos={obra_id:f.obra_id,empresa_codigo:f.empresa_codigo,ejercicio:f.ejercicio,snapshot:f.snapshot},ids=reemplazos.filter(x=>x.obra_id===f.obra_id).map(x=>x.id);
   const r=ids.length?await rpc('control_conciliador_aguinaldo_reemplazar',{...datos,reemplazar:ids,motivo}):await api('CREAR',datos);
   creados.push({...r,obra_id:f.obra_id,centro:f.centro});
  }catch(x){
   // Se perdió la respuesta: si el expediente nuevo ya está en el centro con estas personas e importe, sí se creó.
   let y=null,visto=false;if(incierto(x))try{const antes=new Set(conflictos.map(k=>k.id));y=(await api('LISTAR',{obra_id:f.obra_id})).expedientes.find(e=>e.estado==='ABIERTO'&&Number(e.ejercicio)===Number(f.ejercicio)&&!antes.has(e.id)&&Number(e.personas)===f.snapshot.items.length&&r2(e.transferir)===r2(f.snapshot.items.reduce((s,i)=>s+i.transferir,0)));visto=true;}catch{}
   if(y)creados.push({id:y.id,folio:y.folio,obra_id:f.obra_id,centro:f.centro});
   else fallidos.push({obra_id:f.obra_id,centro:f.centro,error:incierto(x)?visto?'Se cortó la conexión y no se creó. Vuelve a intentarlo.':'Se cortó la conexión y no sabemos si quedó creado. Al reintentar no se duplica.':textoError(x)});}}
  if(fallidos.length)return resultadoEnvio(pr,fs,creados,fallidos);
  const rem=creados.flatMap(x=>(x.reemplazados||[]).map(y=>x.centro+' folio '+y.folio));
  toast(`${creados.length} expediente(s) de aguinaldo creados: ${creados.map(c=>c.centro+' folio '+c.folio).join(', ')}.`+(rem.length?` Reemplazan a ${rem.join(', ')} (cancelado${rem.length>1?'s':''}).`:''),'ok');
  const aqui=creados.find(c=>c.obra_id===OBRA?.id);if(aqui){closeModal();await abrirExpediente(aqui.id,1);}
  return creados;
 }
 // La espera también termina si el diálogo se cierra con Escape o por fuera: el botón de la corrida vuelve a quedar activo.
 const alCerrar=(id,hacer)=>{const el=$(id);if(!el)return;const luego=f=>globalThis.setTimeout?.(f,400),mirar=()=>el.isConnected?luego(mirar):hacer();luego(mirar);};
 /* Si algún centro falla, se dice cuáles quedaron listos y cuáles no, y se reintentan sólo los que faltan. */
 function resultadoEnvio(pr,fs,creados,fallidos){
  if(!creados.length&&fs.length===1)throw Error(fallidos[0].error);
  return new Promise(ok=>{let reintenta=false;
   modal2(`<div class="m-head"><h2>🎄 Envío a conciliación · ${creados.length} de ${fs.length} centro(s) listos</h2><button class="x" id="cagr-x">×</button></div><div class="m-body" id="cagr">${tabla(['Centro','Resultado'],fs.map(f=>{const c=creados.find(x=>x.obra_id===f.obra_id),m=fallidos.find(x=>x.obra_id===f.obra_id);return `<tr><td>${esc(f.centro)}</td><td>${c?'Listo · folio '+esc(c.folio):`<span style="color:var(--red)">No se creó: ${esc(m?.error||'')}</span>`}</td></tr>`;}))}
    <p class="fhint">Los centros listos ya no se vuelven a enviar. Reintentar crea sólo los que faltan.</p></div><div class="m-foot" style="z-index:6"><button type="button" class="btn" id="cagr-cerrar">Cerrar</button><button type="button" class="btn dark" id="cagr-ok">Reintentar ${fallidos.length} pendiente(s)</button></div>`,'md');
   const cerrar=()=>{closeModal2();ok(creados);};$('cagr-x').onclick=cerrar;$('cagr-cerrar').onclick=cerrar;alCerrar('cagr',()=>{if(!reintenta)ok(creados);});
   $('cagr-ok').onclick=async()=>{reintenta=true;const faltan=new Set(fallidos.map(x=>x.obra_id));closeModal2();
    try{const mas=await enviar({...pr,filas:pr.filas.filter(x=>faltan.has(x.w.obra_id))});ok([...creados,...(mas||[])]);}catch(x){toast(x.message,'err');ok(creados);}};
  });
 }
 /* Segunda parte: el expediente de la 1ª parte (ya pagada, con sus comprobantes) recibe el total recalculado de la corrida:
    parte 1 = lo pagado, parte 2 = recalculado − pagado; bajas sólo con lo pagado («en finiquito»). Vista previa y confirmación. */
 async function enviarSegundaParte(pr,fs,segunda,reemplazos=[]){
  const fecha=pr.fechas[0],res=[],posteriores=[],dia=v=>String(v||'').slice(0,10);
  // 21/12/2026: un folio del mismo centro con fecha igual o posterior a la de esta corrida es el del ciclo vigente de algunas de
  // sus personas (p. ej. el folio de las altas y reingresos): no se toca; la vista previa del folio anterior las marca «Revisar».
  for(const x of [...segunda,...reemplazos]){
   const f=fs.find(y=>y.obra_id===x.obra_id),d=await api('ABRIR',{expediente_id:x.id}),e=d.expediente;
   if(fecha<=e.snapshot.fechas[0]){posteriores.push({x,e});continue;}
   if(reemplazos.includes(x))throw Error('No se crea una nueva fotografía: el folio '+x.folio+' de '+x.centro+' (sin movimientos) tiene a personas de esta corrida. Revísalo antes de registrar la segunda parte.');
   const datos={expediente_id:x.id,revision:e.revision,fecha,snapshot:f.snapshot};
   const v=await rpc2('PREVISUALIZAR',datos);res.push({x,f,d,datos,v,f1:e.snapshot.fechas[0]});
  }
  if(!res.length){const {x,e}=posteriores[0];throw Error(`El folio ${x.folio} de ${x.centro} ya tiene pagos del ${fmtD(e.snapshot.fechas[0])}. Para registrar la segunda parte, genera la corrida con un solo pago en una fecha posterior.`);}
  const notaPosteriores=posteriores.length?`<p class="fhint" role="status"><b>${posteriores.map(({x,e})=>'Folio '+x.folio+' ('+fmtD(e.snapshot.fechas[0])+')').join(', ')}: ciclo vigente de algunas personas de esta corrida</b>; no se modifica. Esas personas salen como «Revisar»: quítalas de la corrida (p. ej. con fecha de referencia en la semana del ${fmtD(fecha)}) y vuelve a enviarla.</p>`:'';
  // Altas nuevas: quedan con su aguinaldo como pagado el día de la segunda parte; se avisa a quien no aparece en lo leído de esa fecha.
  const sinPagoLeido=r=>{const recs=(r.d.archivos||[]).filter(a=>Number(a.etapa)===2&&['LEIDO','APLICADO'].includes(a.estado)).flatMap(a=>Array.isArray(a.propuesta?.records)?a.propuesta.records:[]).filter(x=>x.estado==='EXITOSO'&&dia(x.fecha)===fecha);
   const nuevos=r.v.filas.filter(f=>f.estado==='NUEVO');if(!recs.length||!nuevos.length)return null;
   // Renglones leídos antes de que el lector identificara a quien no está en la fotografía: se asocian aquí con su ficha.
   const personas=nuevos.map(f=>({...((typeof WORKERS!=='undefined'?WORKERS:[]).find(w=>w.id===f.trabajador_id)||{}),id:f.trabajador_id,nombre:f.nombre}));
   // Sólo por nombre (no basta que coincidan los 4 dígitos de la cuenta), y nunca un renglón que el lector ya identificó como de otra persona.
   const otra=x=>x.baja_fuera?.trabajador_id||x.ciclo_nuevo?.trabajador_id||x.ciclo_previo?.trabajador_id,porNombre=x=>{const a=window.PLATINUM_CONCILIADOR_CORE.asociar(x,personas);return a.metodo&&a.metodo!=='CUENTA_UNICA'?a.trabajador_id:null;};
   const ids=new Set(recs.map(x=>x.fuera_fotografia?.trabajador_id||x.trabajador_id||otra(x)||porNombre(x)).filter(Boolean));
   return nuevos.filter(f=>!ids.has(f.trabajador_id));};
  return new Promise((ok,mal)=>{
   const tablaV=r=>tabla(['No. / trabajador','Situación','Total anterior','Pagado 1ª parte','Total recalculado','2ª parte'],r.v.filas.map(f=>`<tr><td>#${esc(f.numero??'')} ${esc(f.nombre||'')}</td><td>${esc(ESTADO_2A[f.estado]||f.estado)}${f.motivo?'<br><small>'+esc(f.motivo)+'</small>':''}</td><td>${$m(f.total_antes)}</td><td>${$m(f.pagado)}</td><td>${$m(f.total)}</td><td><b>${$m(f.parte2)}</b></td></tr>`));
   const errores=res.reduce((s,r)=>s+r.v.errores,0),puede=res.every(r=>r.v.puede_confirmar);
   modal2(`<div class="m-head"><h2>🎄 Segunda parte del aguinaldo · pago ${fmtD(fecha)}</h2><button class="x" id="cag2-x">×</button></div><div class="m-body" id="cag2">${res.map(r=>`<h3>${esc(r.x.centro)} · folio ${r.x.folio}</h3>
     <p>Primera parte del ${fmtD(r.f1)} ya pagada: se toma de los comprobantes registrados. El total de cada persona es el aguinaldo recalculado de esta corrida (faltas y bajas de la semana); NOI debe traer ese total. Las bajas reciben sólo lo pagado y su saldo se calcula en el finiquito.</p>
     <div class="stats"><div class="stat b"><div class="n">$${money(r.v.resumen.parte2)}</div><div class="l">A transferir el ${fmtD(fecha)} · ${r.v.resumen.personas} persona(s)</div></div><div class="stat g"><div class="n">$${money(r.v.resumen.pagado)}</div><div class="l">Pagado en la 1ª parte</div></div><div class="stat"><div class="n">${r.v.resumen.recalculados}</div><div class="l">Recalculados</div></div><div class="stat a"><div class="n">${r.v.resumen.bajas}</div><div class="l">Bajas al finiquito</div></div><div class="stat"><div class="n">${r.v.resumen.sin_recalculo}</div><div class="l">Sin recálculo</div></div></div>
     ${r.v.resumen.pagos_segunda_parte?`<p class="fhint"><b>${r.v.resumen.pagos_segunda_parte} pago(s) del ${fmtD(fecha)} ya registrados</b> en este expediente como pago único pasan a la 2ª parte al confirmar (no se vuelven a registrar).</p>`:''}
     ${r.v.resumen.ciclo_anterior?`<p class="fhint" role="status"><b>${r.v.resumen.ciclo_anterior} persona(s) reingresaron después de lo que cobraron en este folio</b>: ese pago cerró su ciclo anterior (cuenta en el finiquito de esa baja); conservan sólo lo pagado, no reciben más aquí y su aguinaldo del ciclo nuevo va en otro expediente.</p>`:''}
     ${r.v.resumen.conservados_integro?`<p class="fhint" role="status"><b>${r.v.resumen.conservados_integro} persona(s) con pagos registrados conservan su total anterior</b>: el depósito íntegro de «Registrado y diferencial» (bruto NOI elevado) aplica sólo a quien no ha cobrado y a las altas nuevas.</p>`:''}
     ${(()=>{const sp=r.v.filas.filter(f=>['RECALCULADO','SIN_RECALCULO'].includes(f.estado)&&!(Number(f.pagado)>0)&&Number(f.total_antes)>0);
      return sp.length?`<p style="color:var(--red)"><b>${sp.length} persona(s) sin pago registrado de la 1ª parte</b> (${sp.slice(0,8).map(f=>'#'+esc(f.numero??'')+' '+esc(f.nombre||'')).join(', ')}${sp.length>8?'…':''}): su 2ª parte sería el total. Si ya se les pagó el ${fmtD(r.f1)}, cancela y registra antes ese comprobante en el paso 2.</p>`:'';})()}
     ${(()=>{const sp=sinPagoLeido(r);
      return sp&&sp.length?`<p style="color:var(--red)"><b>${sp.length} alta(s) nueva(s) sin pago leído del ${fmtD(fecha)}</b> (${sp.slice(0,8).map(f=>'#'+esc(f.numero??'')+' '+esc(f.nombre||'')).join(', ')}${sp.length>8?'…':''}): al confirmar quedan con su aguinaldo como pagado ese día. Si no cobraron el ${fmtD(fecha)}, quítalas de la corrida (cobran en un folio nuevo cuando se les pague).</p>`:'';})()}
     ${(()=>{const sp=r.v.filas.filter(f=>['BAJA_SIN_PAGO','CICLO_ANTERIOR_SIN_PAGO'].includes(f.estado)&&Number(f.total_antes)>0);
      return sp.length?`<p style="color:var(--red)"><b>${sp.length} persona(s) salen de la fotografía sin pago registrado</b> (${sp.slice(0,8).map(f=>'#'+esc(f.numero??'')+' '+esc(f.nombre||'')).join(', ')}${sp.length>8?'…':''}): bajas y reingresos sin cobro en este folio. Si ya se les pagó el ${fmtD(r.f1)}, cancela y registra antes ese comprobante en el paso 2: después de confirmar ya no se podrá registrar en este expediente.</p>`:'';})()}
     ${tablaV(r)}`).join('')}
     ${notaPosteriores}
     ${(()=>{const fs2=res.flatMap(r=>r.v.filas.filter(f=>f.estado==='ERROR')),leidos=fs2.filter(f=>/leídos en el paso 2 sin registrar/.test(f.motivo||'')),tarde=fs2.filter(f=>/posterior a su baja/.test(f.motivo||'')),otros=fs2.length-leidos.length-tarde.length;
      return (leidos.length?`<p style="color:var(--red)">${leidos.length} persona(s) con pagos leídos en el paso 2 sin registrar: cancela, regístralos en el paso 2 de este expediente (o vuelve a cargar ese comprobante) y repite el envío.</p>`:'')
       +(tarde.length?`<p style="color:var(--red)">${tarde.length} baja(s) con un pago del ${fmtD(fecha)} posterior a su baja: su finiquito no lo acredita; revisa ese pago antes de registrar la segunda parte.</p>`:'')
       +(otros>0?`<p style="color:var(--red)">${otros} persona(s) con lo pagado mayor al recalculado, ya en otro expediente de su ciclo o con ingreso posterior a esta fecha (situación «Revisar»): revísalas en la corrida antes de registrar la segunda parte.</p>`:'');})()}
     ${!puede&&!errores?'<p class="fhint">Registrar la segunda parte requiere administración o contabilidad.</p>':''}</div>
     <div class="m-foot" style="z-index:6"><button type="button" class="btn" id="cag2-cancelar">Cancelar</button>${puede?'<button type="button" class="btn dark" id="cag2-ok">Registrar segunda parte y descargar su archivo</button>':''}</div>`,'lg');
   const cancelar=()=>{closeModal2();ok(res.map(r=>r.hecho).filter(Boolean));};$('cag2-cancelar').onclick=cancelar;$('cag2-x').onclick=cancelar;alCerrar('cag2',()=>ok(res.map(r=>r.hecho).filter(Boolean)));
   if($('cag2-ok'))$('cag2-ok').onclick=()=>(typeof ocupado==='function'?ocupado:(b,f)=>f())($('cag2-ok'),async()=>{
    try{const mal=[],sinSaber=[];
     // Sin respuesta, o si el expediente ya cambió, se vuelve a leer: con esta segunda parte ya puesta (misma fecha e importe) quedó registrada.
     const comprobar=async(r,x)=>{const s=(await api('ABRIR',{expediente_id:r.x.id})).expediente.snapshot;
      if(s.partes===2&&dia(s.fechas[1])===dia(fecha)&&r2(s.items.reduce((t,i)=>t+Number(i.partes?.[1]?.transferir||0),0))===r2(r.v.resumen.parte2)){r.hecho={id:r.x.id,folio:r.x.folio,obra_id:r.x.obra_id,centro:r.x.centro,segunda_parte:true};return true;}
      return false;};
     // Un centro ya confirmado no se vuelve a enviar: al reintentar sólo van los que faltan.
     for(const r of res){if(r.hecho)continue;try{const c=await rpc2('CONFIRMAR',{...r.datos,huella:r.v.huella});r.hecho={...c,id:c.expediente_id,obra_id:r.x.obra_id,centro:r.x.centro,segunda_parte:true};}
      catch(x){let ya=false,leido=true;if(incierto(x)||/vuelve a abrirlo|actualizó el expediente/i.test(x.message))try{ya=await comprobar(r,x);}catch{leido=false;}
       if(!ya)(incierto(x)&&!leido?sinSaber:mal).push(r.x.centro+' folio '+r.x.folio+(incierto(x)?leido?': se cortó la conexión':'':': '+x.message));}}
     const hechos=res.map(r=>r.hecho).filter(Boolean);
     if(sinSaber.length)throw Error('Se cortó la conexión y no sabemos si la segunda parte quedó registrada en '+sinSaber.join('; ')+'. Vuelve a oprimir el botón: si ya quedó, se reconoce y no se duplica.'+(mal.length?' No se registró: '+mal.join('; ')+'.':''));
     if(mal.length)throw Error((hechos.length?'Listos: '+hechos.map(h=>h.centro+' folio '+h.folio).join(', ')+'. ':'')+'No se registró: '+mal.join('; ')+(res.length>1?'. Vuelve a oprimir el botón para reintentar sólo lo que falta.':''));
     toast(`Segunda parte registrada: ${hechos.map(h=>h.centro+' folio '+h.folio).join(', ')}. Carga ahora el reporte NOI de la nómina extraordinaria (aguinaldo total recalculado).`,'ok');
     const aqui=hechos.find(h=>h.obra_id===OBRA?.id);closeModal2();closeModal();if(aqui){await abrirExpediente(aqui.id,1);if(U?.id===aqui.id&&U.d.expediente.snapshot.partes===2)try{await excelParte(U,1);}catch(x){if($a('msg'))$a('msg').textContent=x.message;}}
     const otros=hechos.filter(h=>h!==aqui);if(otros.length&&aqui&&$a('msg'))$a('msg').textContent='Para el archivo de pago de '+otros.map(h=>h.centro).join(', ')+', cambia a ese centro y abre su folio en el paso 2.';
     ok(hechos);
    }catch(x){if($('cag2-ok'))toast(x.message,'err');else mal(x);}
   });
  });
 }
 const rpcBajas=async(accion,datos)=>{const r=await sb.rpc('control_conciliador_aguinaldo_bajas_pagadas',{p_accion:accion,p_datos:datos});if(r.error)throw fallo(r.error);return r.data;};
 const rpc2=async(accion,datos)=>{const r=await sb.rpc('control_conciliador_aguinaldo_segunda_parte',{p_accion:accion,p_datos:datos});if(r.error)throw fallo(r.error);return r.data;};
 /* Dispersión de una parte (Excel): cuentas de la ficha y lo que falta pagar de esa parte según los pagos registrados. Tres
    secciones con su subtotal, como el archivo de pago de la corrida: a quien cobra con cheque o no tiene cuenta no se le transfiere. */
 const SECCIONES_DISP=[['AGUINALDO POR TRANSFERENCIA','TRANSFERENCIA','D8E4BC'],['AGUINALDO POR CHEQUE','CHEQUE','FFF3D6'],['SIN CUENTA · POR DEFINIR','POR DEFINIR','CCC0DA']];
 function excelParte(u,k){
  const ex=u.d.expediente,s=ex.snapshot,fecha=s.fechas[k],dos=s.partes===2,resumen=new Map((u.d.resumen?.personas||[]).map(p=>[p.trabajador_id,p])),dig=v=>String(v||'').replace(/\D/g,'');
  const xs=[];let cubiertos=0;
  for(const i of s.items){
   const p=i.partes[k];if(!p||!(Number(p.transferir)>0)||i.finiquito)continue;
   const w=WORKERS.find(x=>x.id===i.trabajador_id)||{},enParte=Number(resumen.get(i.trabajador_id)?.pagado_partes?.[k]||0),debe=r2(Number(p.transferir)-enParte);
   if(!(debe>0)){cubiertos++;continue;}
   // Completar la CLABE de la misma cuenta no es cambiarla: la CLABE lleva dentro su número de cuenta (no el de la tarjeta, de 16 dígitos).
   const cuenta=dig(w.clabe)||dig(w.cuenta),mask=String(i.cuenta_mask||''),misma=dig(w.cuenta).endsWith(mask)&&(dig(w.clabe).length<10||dig(w.cuenta).length===16||dig(w.clabe).slice(0,17).endsWith(dig(w.cuenta).slice(-10))),sinCuenta=i.pago==='TRANSFERENCIA'&&!cuenta;
   xs.push({i,w,debe,antes:r2(i.partes.slice(0,k).reduce((a,x)=>a+Number(x.transferir),0)),pago:sinCuenta?'POR DEFINIR':i.pago,
    aviso:(enParte>0?'Ya cobró $'+money(enParte)+' de esta parte. ':'')+(sinCuenta?'La ficha ya no tiene cuenta':i.pago==='TRANSFERENCIA'&&mask&&!cuenta.endsWith(mask)&&!misma?'La cuenta cambió después de la fotografía (terminaba en '+mask+')':'')});
  }
  if(!xs.length)throw Error('No hay importes pendientes de pagar'+(dos?' en la parte '+(k+1):'')+'.');
  const cab=['NO.','NOMBRE','FORMA DE PAGO','CUENTA','CLABE','BANCO','AGUINALDO TOTAL','PARTES ANTERIORES','NETO A TRANSFERIR','AVISO'],fin=cab.length-1;
  const rows=[[`AGUINALDO ${ex.ejercicio}${dos?` · PARTE ${k+1} DE ${s.partes}`:''} · PAGO ${fmtD(fecha)} · FOLIO ${ex.folio}`],cab],conEstilo=typeof buildSheet==='function'&&typeof ST==='object',T=conEstilo?ST:{},styles=[T.title,T.head],merges=[{s:{r:0,c:0},e:{r:0,c:fin}}],suma=ys=>r2(ys.reduce((t,x)=>t+x.debe,0));
  for(const [nombre,clave,color] of SECCIONES_DISP){
   const ys=xs.filter(x=>x.pago===clave);if(!ys.length)continue;
   merges.push({s:{r:rows.length,c:0},e:{r:rows.length,c:fin}});rows.push([`${nombre} · ${ys.length} persona(s)`]);styles.push({...T.sect,fill:{patternType:'solid',fgColor:{rgb:color}}});
   for(const x of ys){rows.push([x.i.numero??'',x.i.nombre,clave,String(x.w.cuenta||''),String(x.w.clabe||''),x.w.banco||'',Number(x.i.transferir),x.antes,x.debe,x.aviso]);styles.push(cab.map((_,c)=>c>=6&&c<=8?T.money:c===0?T.cellC:T.cell));}
   rows.push(['SUBTOTAL '+nombre,'','','','','','','',suma(ys),'']);styles.push(cab.map((_,c)=>c===8?T.totalMoney:T.total));merges.push({s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:7}});
  }
  rows.push(['TOTAL POR PAGAR'+(cubiertos?` · ${cubiertos} persona(s) ya cobraron y no se incluyen`:''),'','','','','','','',suma(xs),'']);styles.push(cab.map((_,c)=>c===8?T.totalMoney:T.total));merges.push({s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:7}});
  const anchos=[8,38,15,16,22,14,16,16,18,44],wb=XLSX.utils.book_new(),ws=conEstilo?buildSheet(rows,styles,anchos,merges,[{hpt:30},{hpt:30}]):XLSX.utils.aoa_to_sheet(rows);
  if(!conEstilo)ws['!cols']=anchos.map(wch=>({wch}));
  rows.forEach((f,n)=>{if(f.length===cab.length&&n>1)for(const c of ['D','E'])if(ws[c+(n+1)]){ws[c+(n+1)].t='s';ws[c+(n+1)].v=String(ws[c+(n+1)].v??'');ws[c+(n+1)].z='@';}});
  const hoja=dos?'PARTE '+(k+1):'PAGO';XLSX.utils.book_append_sheet(wb,ws,hoja);wb.__empresaPorHoja={[hoja]:ex.empresa_codigo};
  const archivo=`AGUINALDO_${ex.ejercicio}_FOLIO_${ex.folio}_${dos?'PARTE_'+(k+1):'PAGO'}_${String(fecha).split('-').reverse().join('-')}.xlsx`,bajar=()=>XLSX.writeFile(wb,archivo);
  return typeof registrarExportacion==='function'?registrarExportacion(wb,archivo,{centros:[...new Set(xs.map(x=>x.i.obra_id||x.w.obra_id).filter(Boolean))]}).then(bajar):bajar();
 }
 window.PLATINUM_CONCILIADOR_AGUINALDO=Object.freeze({abrir:()=>abrir().catch(e=>toast(e.message,'err')),abrirExpediente,estadoCentro,abrirFiniquitos:()=>abrirFiniquitos().catch(e=>toast(e.message,'err')),enviar,
  _pruebas:Object.freeze({fotografias,leerNOI,leerBanco,leerComprobanteGeneral,alcance:(p,r)=>U&&alcanceDeclarado(U,p,r),leerCFDI,uuidDePDF,excelParte,porTandas,siguienteFolio,lecturaCompleta:l=>U&&lecturaCompleta(U,l),leerProyeccionPagada,estado:()=>U,pintar:()=>U&&pintar(U),marcarDeclarados:l=>U&&marcarDeclarados(U,l),conflicto:r=>U&&conflictoDeclarado(U,r),candidato:(r,recs)=>U&&declaradoCandidato(U,r,recs)})});
})();
