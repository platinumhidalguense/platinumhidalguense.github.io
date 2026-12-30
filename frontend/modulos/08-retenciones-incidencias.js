/* Periodicidad y servicio común de retenciones. Los motores semanal y
   quincenal poseen sus propias fórmulas fiscales y calendarios; INFONAVIT y
   FONACOT comparten vigencias, ajustes confirmados y prorrateo natural.
   Los días fiscales NOI se configuran por perfil, separados de los días
   naturales de cada periodo. No se deriva una quincena del cálculo semanal. */
const PERIODOS={
  SEMANAL  :{cve:'SEMANAL'  ,dias:7 ,lab:6 ,etiqueta:'semanal'  ,unidad:'SEMANA'  ,porAnio:52},
  QUINCENAL:{cve:'QUINCENAL',dias:15,lab:15,etiqueta:'quincenal',unidad:'QUINCENA',porAnio:24}
};
function periodoPago(w){
  return String((w&&w.periodo_pago)||'SEMANAL').toUpperCase()==='QUINCENAL'?'QUINCENAL':'SEMANAL';
}
/* El periodo de un trabajador, opcionalmente con otro número de días
   (quincena de 16, semana partida por alta a media semana, etc.). */
function perDe(w,dias){
  const p=PERIODOS[periodoPago(w)]||PERIODOS.SEMANAL;
  const parametros=periodoPago(w)==='QUINCENAL'?nominaQuincenalParametros(dias):nominaSemanalParametros(dias);
  return {...p,...parametros};
}
/* FONACOT no usa la fórmula bimestral ni el seguro de daños INFONAVIT.
   La cédula mensual manda; el prorrateo por calendario es una modalidad
   explícita, no una regla legal universal. */
function retFecha(iso){return new Date(String(iso).slice(0,10)+'T12:00:00Z');}
function retISO(fecha){return fecha.toISOString().slice(0,10);}
function retSumarDias(iso,dias){const f=retFecha(iso);f.setUTCDate(f.getUTCDate()+dias);return retISO(f);}
/* El número de semana es el del centro DEL TRABAJADOR aunque esté abierto otro («Por contratista» de toda la empresa):
   una semanal sin periodo documentado se cuenta desde el inicio de su propio centro, no desde el centro abierto. */
function rangoRetencion(w,semStr){
  const suyo=periodoPropioDe(w,semStr);if(suyo)return [suyo.desde,suyo.hasta];
  const n=parseInt(String(semStr||'').replace(/\D/g,''))||0,P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null;
  const otro=n>0&&w.obra_id&&typeof OBRA!=='undefined'&&OBRA&&OBRA.id!==w.obra_id&&periodoPago(w)==='SEMANAL'&&typeof OBRAS!=='undefined'?OBRAS.find(o=>o.id===w.obra_id):null;
  if(otro&&!P?.estricto(otro)&&!P?.resolver(otro.id,{semana:n,periodicidad:'SEMANAL'})){
    const desde=retSumarDias(semanaBaseObra(otro),(n-1)*7);
    return [desde,retSumarDias(desde,6)];
  }
  const p=calendarioNominaDe(w,semStr);
  return [p.desde,p.hasta];
}
function cuotaFonacotCalendario(mensual,desde,hasta){
  if(!(Number(mensual)>0)||!/^\d{4}-\d\d-\d\d$/.test(String(desde))||!/^\d{4}-\d\d-\d\d$/.test(String(hasta))||desde>hasta)return 0;
  let total=0,fecha=desde,tramos=0;
  while(fecha<=hasta&&tramos++<3){
    const f=retFecha(fecha),diasMes=new Date(Date.UTC(f.getUTCFullYear(),f.getUTCMonth()+1,0,12)).getUTCDate();
    const finMes=retISO(new Date(Date.UTC(f.getUTCFullYear(),f.getUTCMonth()+1,0,12)));
    const finTramo=hasta<finMes?hasta:finMes;
    const diasTramo=Math.round((retFecha(finTramo)-f)/86400000)+1;
    // Cuota mensual / días reales del mes * días del periodo, como NOI.
    // Conservar decimales internos y redondear una sola vez al terminar;
    // no trasladar residuos de otras semanas a una retención independiente.
    total+=Number(mensual)/diasMes*diasTramo;
    fecha=retSumarDias(finTramo,1);
  }
  return redondearCentavos(total);
}
/* Convierte un importe periódico capturado, salvo FONACOT calendario, que
   toma las fechas efectivas y el número real de días de cada mes. */
function montoDescuento(d,P,semStr,w){
  if(String(d?.tipo||'').toUpperCase()==='INFONAVIT'&&d.infonavit_avisos_historial?.length){
    const esp=semStr&&w&&d.recurrente!==false?calendarioConParametros(w,semStr):null;
    d=esp?infonavitAvisoDelPeriodo(d,esp):infonavitCreditoAFecha(d,semStr&&w?rangoRetencion(w,semStr)[1]:today());
  }
  if(semStr&&w&&String(d?.tipo||'').toUpperCase()==='FONACOT'&&d.fonacot_prorrateo==='DIAS_CALENDARIO'&&Number(d.cuota_mensual)>0){
    const [ini,fin]=rangoRetencion(w,semStr);
    if(!d.fonacot_prorrateo_desde||fin>=d.fonacot_prorrateo_desde)
      return cuotaFonacotCalendario(d.cuota_mensual,ini,fin);
  }
  const base=PERIODOS[String((d&&d.periodicidad)||'SEMANAL').toUpperCase()]||PERIODOS.SEMANAL;
  const m=Number(d&&d.monto)||0;
  // Periodo con parámetros propios (año partido): el crédito se lleva a sus días; un préstamo u otro descuento fijo se
  // cobra completo en cada nómina, como en NOI, salvo que los parámetros pidan repartirlo por días.
  const esp=semStr&&w&&d?.recurrente!==false?calendarioConParametros(w,semStr):null;
  if(esp){
    const tipo=String(d?.tipo||'').toUpperCase();
    if(tipo==='INFONAVIT'){const x=infonavitPeriodoParametros(d,w,esp);if(x!=null)return x;}
    const completo=!['INFONAVIT','FONACOT'].includes(tipo)&&esp.parametros.prestamos!=='PROPORCIONAL';
    P={...P,dias:completo?PERIODOS.SEMANAL.dias:esp.dias};
  }
  if(base.dias===P.dias)return Math.round(m*100)/100;
  return Math.round(m*P.dias/base.dias*100)/100;
}

/* INFONAVIT por los días exactos del periodo, entre los del bimestre de su fecha de pago (o el más cercano de sus días, si se paga antes
   o después de ellos). Así la semana completa que se paga el 30 de diciembre retiene lo mismo que cualquier otra de noviembre y
   diciembre, aunque termine en enero. Si el importe semanal guardado no es el que da el factor del aviso, se capturó a mano: no se
   sustituye y se reparte por días. */
function infonavitDiaDePago(c){const f=c.fecha_pago||c.hasta;return f<c.desde?c.desde:f>c.hasta?c.hasta:f;}
/* Rige el aviso del último día, como en una semana normal; un recálculo bimestral posterior al pago no lo cambia: sólo mueve el importe. */
function infonavitAvisoDelPeriodo(d,c){
  if(!d?.infonavit_avisos_historial?.length)return d;
  const pago=infonavitDiaDePago(c),luego=d.infonavit_avisos_historial.filter(x=>x.desde>pago&&x.desde<=c.hasta);
  return {...infonavitCreditoAFecha(d,luego.length&&luego.every(x=>x.origen==='RECALCULO_BIMESTRAL')?pago:c.hasta),infonavit_avisos_historial:null};
}
function infonavitPeriodoParametros(d,w,c){
  const v=infonavitAvisoDelPeriodo(d,c),pago=infonavitDiaDePago(c),exacto=retencionInfonavitDesdeAviso(v,w,c.dias,retFecha(pago));
  if(exacto==null)return null;
  const base=PERIODOS[String(v.periodicidad||'SEMANAL').toUpperCase()]||PERIODOS.SEMANAL,m=Number(v.monto)||0;
  const coincide=f=>Math.abs((retencionInfonavitDesdeAviso(v,w,base.dias,retFecha(f))??-9)-m)<=.02;
  // Siete días con el importe de ese bimestre: el guardado, igual que en una semana normal, también en sus centavos.
  if(c.dias===PERIODOS.SEMANAL.dias&&coincide(pago))return Math.round(m*c.dias/base.dias*100)/100;
  return [c.hasta,pago,retSumarDias(c.desde,-1),retSumarDias(c.hasta,7),today()].some(coincide)?exacto:null;
}
function montoDobleDescuento(d,w,P,semStr){
  const normal=montoDescuento(d,P,semStr,w);
  if(String(d&&d.tipo||'').toUpperCase()==='INFONAVIT'){
    const esp=semStr&&w?calendarioConParametros(w,semStr):null;
    if(esp){const x=retencionInfonavitDesdeAviso(infonavitAvisoDelPeriodo(d,esp),w,esp.dias*2,retFecha(infonavitDiaDePago(esp)));return x??redondearCentavos(normal*2);}
    // S31 de la obra no es la semana ISO 31. Usar sus fechas efectivas.
    let fecha=semStr&&w?retFecha(rangoRetencion(w,semStr)[1]):fechaFinSemanaISO(semStr);
    if(d.infonavit_avisos_historial?.length){
      const fin=rangoRetencion(w,semStr)[1];
      const cambio=d.infonavit_avisos_historial.some(x=>x.desde<=fin&&['factor','modalidad','monto','periodicidad'].some(k=>String(x.antes?.[k]??'')!==String(x.despues?.[k]??'')));
      if(cambio)fecha=new Date(fin+'T12:00');
    }
    const exacto=retencionInfonavitDesdeAviso(d,w,P.dias*2,fecha);
    if(exacto!=null)return exacto;
  }
  return redondearCentavos(normal*2);
}
function retencionDiasExtra(d,w,desde,dias){
  if(!desde||!(dias>0))return 0;
  const hasta=retSumarDias(desde,dias-1),tipo=String(d.tipo||'').toUpperCase();
  if(tipo==='FONACOT'&&Number(d.cuota_mensual)>0)return cuotaFonacotCalendario(d.cuota_mensual,desde,hasta);
  if(tipo==='INFONAVIT'&&Number(d.factor)>0){
    let suma=0,fecha=desde,restantes=dias;
    while(restantes>0){
      const f=retFecha(fecha),ultimoMes=f.getUTCMonth()-(f.getUTCMonth()%2)+2;
      const fin=retISO(new Date(Date.UTC(f.getUTCFullYear(),ultimoMes,0,12)));
      const siguiente=(d.infonavit_avisos_historial||[]).filter(x=>['factor','modalidad'].some(k=>String(x.antes?.[k]??'')!==String(x.despues?.[k]??''))).map(x=>x.desde).filter(x=>x>fecha).sort()[0];
      let tramo=0;while(tramo<restantes&&retSumarDias(fecha,tramo)<=fin&&(!siguiente||retSumarDias(fecha,tramo)<siguiente))tramo++;
      const exacto=retencionInfonavitDesdeAviso(d,w,tramo,retFecha(fecha));
      if(exacto!=null)suma+=exacto;
      else if(d.infonavit_avisos_historial?.length){const v=infonavitCreditoAFecha(d,fecha),p=PERIODOS[v.periodicidad]||PERIODOS.SEMANAL;suma+=(Number(v.monto)||0)*tramo/p.dias;}
      fecha=retSumarDias(fecha,tramo);restantes-=tramo;
    }
    return redondearCentavos(suma);
  }
  const base=PERIODOS[String(d.periodicidad||'SEMANAL').toUpperCase()]||PERIODOS.SEMANAL;
  return redondearCentavos((Number(d.monto)||0)/base.dias*dias);
}
/* Suspensión/doble y ajuste capturados para ese periodo. Los nuevos llevan las FECHAS del periodo elegido y se aplican por
   fechas aunque la misma quincena se nombre con otro número de semana; los anteriores se siguen leyendo por su número. */
function retencionCapturada(d,w,semStr){
  const ex=d.excepciones||{},aj=d.ajustes_semana||{},fechas=ex._fechas||{};
  if(!Object.keys(fechas).length&&!Object.values(aj).some(a=>a?.periodo?.desde))return {claveEx:semStr,ex:ex[semStr],claveAj:semStr,aj:aj[semStr]};
  const [desde,hasta]=rangoRetencion(w,semStr),mismo=p=>p?.desde===desde&&p?.hasta===hasta;
  const claveEx=Object.keys(fechas).find(k=>ex[k]&&mismo(fechas[k]))||(fechas[semStr]?'':semStr);
  const claveAj=Object.keys(aj).find(k=>mismo(aj[k]?.periodo))||(aj[semStr]?.periodo?'':semStr);
  return {claveEx,ex:ex[claveEx],claveAj,aj:aj[claveAj]};
}
function retencionEvaluada(d,w,semStr,P){
  let base=montoDescuento(d,P,semStr,w),estado='NORMAL';
  const {ex,aj:ajuste}=retencionCapturada(d,w,semStr);
  if(ex==='SUSPENDER'){base=0;estado='PAUSADO';}
  else if(ex==='DOBLE'){base=montoDobleDescuento(d,w,P,semStr);estado='DOBLE';}
  const aj=ajuste||{};
  if(estado==='PAUSADO')return {monto:0,base:0,extra:0,estado,aj};
  if(aj.importe_base!=null&&aj.importe_base!==''){
    base=redondearCentavos(Number(aj.importe_base)||0);estado='AJUSTADO';
  }
  const extra=aj.dias_extra_desde&&Number(aj.dias_extra)>0
    ?retencionDiasExtra(d,w,aj.dias_extra_desde,Number(aj.dias_extra)):0;
  return {monto:redondearCentavos(base+extra),base,extra,estado,aj};
}
function limiteFonacotPeriodo(w,semStr){
  const [inicio,fin]=rangoRetencion(w,semStr);
  const dias=Math.round((retFecha(fin)-retFecha(inicio))/86400000)+1;
  const sd=Number(w.sd)||0;
  if(!(sd>0))return null;
  const tope=sd<=(Number(FISC(calendarioConParametros(w,semStr)?.fecha_pago||fin).sm)||0)+.005?.10:.20;
  return {monto:redondearCentavos(sd*dias*tope),porcentaje:tope*100,salario:sd*dias};
}
function otrosFonacotPeriodo(w,semStr,excluirId){
  return DESC.filter(x=>x.activo&&x.recurrente&&x.tipo==='FONACOT'&&x.trabajador_id===w.id&&x.id!==excluirId&&descuentoVigenteSemana(x,semStr,w))
    .reduce((s,x)=>s+retencionAplicadaPeriodo(x,w,semStr,perDe(w)).monto,0);
}
/* El fijo cuenta desde el periodo en que se dio de alta. Se comparan FECHAS (alta en hora de México contra el último día
   del periodo del trabajador), nunca números de periodo: una quincena, una clave de JIRE o la semana 1 del año siguiente
   llevan números menores que la semana de captura y dejaban la retención en $0. */
function descuentoVigenteSemana(d,semStr,w){
  if(!d.recurrente||!d.created_at)return true;
  const alta=new Date(d.created_at);
  if(Number.isNaN(alta.getTime()))return true;
  return fechaMexico(alta)<=rangoRetencion(w,semStr)[1];
}

/* ---------- PERIODO DE UNA RETENCIÓN, CON SUS FECHAS ----------
   Una sola forma de elegir el periodo en la ficha, «Suspender/Doble», «Días/importe» y el calendario de retenciones: los
   periodos documentados del centro y de la periodicidad de pago y, donde faltan, los números de semana del centro alrededor
   de la fecha (una misma quincena aparece una sola vez). Un centro JIRE sólo ofrece los documentados. */
function retPeriodos(o,periodicidad,fecha=today(),antes=11,despues=8,quien=null){ // quien: con sus días propios, si los tiene
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null,w=quien||{obra_id:o?.id,periodo_pago:periodicidad},out=new Map(),quincena=periodicidad==='QUINCENAL';
  const agregar=(semana,desde,hasta,noi)=>{const k=desde+'|'+hasta;
    if(!out.has(k))out.set(k,{semana:Number(semana),desde,hasta,rotulo:noi?'NOI '+noi:quincena?'Quincena':'Semana '+semana});};
  for(const p of P?P.opciones(o,{periodicidad}):[]){const q=quien?periodoPropioDe(quien,'S'+p.semana):null;agregar(p.semana,q?.desde||p.desde,q?.hasta||p.hasta,p.numero_noi);}
  if(!P?.estricto(o)){
    const n0=isoWeekDe(o,new Date(fecha+'T12:00'));
    for(let n=Math.max(1,n0-antes);n<=n0+despues;n++){const [desde,hasta]=rangoRetencion(w,'S'+n);agregar(n,desde,hasta);}
  }
  return [...out.values()].sort((a,b)=>a.desde.localeCompare(b.desde));
}
function retPeriodosDe(w,fecha){return retPeriodos((typeof OBRAS!=='undefined'?OBRAS:[]).find(o=>o.id===w.obra_id)||OBRA,periodoPago(w),fecha,undefined,undefined,w);}
/* Periodo de pago del trabajador que contiene la fecha; si no hay, el último anterior. */
function retPeriodoActual(lista,fecha=today()){
  return lista.find(p=>p.desde<=fecha&&p.hasta>=fecha)||lista.filter(p=>p.hasta<fecha).at(-1)||lista[0]||null;
}
/* Nómina ya autorizada, timbrada o pagada de ese periodo (mismo número o mismas fechas). */
function retCierreDe(w,p){
  return (typeof CIERRES!=='undefined'?CIERRES||[]:[]).find(c=>{
    if(c.obra_id!==w.obra_id||!['AUTORIZADO','TIMBRADO','PAGADO'].includes(c.estado)||![periodoPago(w),'TODOS'].includes(c.periodo))return false;
    if(periodoPago(w)!=='QUINCENAL')return Number(c.semana)===p.semana;
    try{const [d,h]=rangoRetencion(w,'S'+c.semana);return d===p.desde&&h===p.hasta;}catch(e){return Number(c.semana)===p.semana;}
  })||null;
}
function retFechas(p){return `${fmtD(p.desde)} al ${fmtD(p.hasta)}`;}
/* Selector de periodo con fechas a la vista. Propone el de hoy y, si su nómina ya está autorizada, el siguiente abierto. */
function retSelector(id,w,semN,onchange){
  const lista=retPeriodosDe(w),hoy=retPeriodoActual(lista),desde=hoy?lista.indexOf(hoy):0;
  let pedido=semN?lista.find(p=>p.semana===Number(semN)):null;
  if(semN&&!pedido){try{
    const [d,h]=rangoRetencion(w,'S'+semN);pedido=lista.find(p=>p.desde===d&&p.hasta===h);
    if(!pedido){pedido={semana:Number(semN),desde:d,hasta:h,rotulo:periodoPago(w)==='QUINCENAL'?'Quincena':'Semana '+semN};lista.unshift(pedido);}
  }catch(e){pedido=null;}}
  const sel=pedido||lista.slice(desde).find(p=>!retCierreDe(w,p))||hoy;
  window._RETPER={trabajador:w.id,lista};
  return `<select id="${id}" onchange="${onchange}">${lista.length?'':'<option value="">Sin periodos documentados</option>'}${lista.map(p=>`<option value="${p.semana}" ${p===sel?'selected':''}>${esc(p.rotulo)} · ${retFechas(p)}${p===hoy?' · periodo de hoy':''}${retCierreDe(w,p)?' · nómina autorizada':''}</option>`).join('')}</select>`;
}
function retSeleccion(id,w){
  const p=window._RETPER?.trabajador===w.id?window._RETPER.lista.find(x=>String(x.semana)===String($(id)?.value)):null;
  if(!p)throw Error('Elige el periodo de pago. Si no aparece, incorpóralo primero en el calendario NOI del centro.');
  return p;
}
/* Lo que retiene ese descuento en el periodo de hoy del trabajador, con sus fechas (línea de la ficha). */
function retTextoActual(d,w){
  const p=retPeriodoActual(retPeriodosDe(w));if(!p)return 'Sin periodo documentado para hoy';
  const sem='S'+p.semana,titulo=`${p.rotulo} (${retFechas(p)})`;
  if(!descuentoVigenteSemana(d,sem,w))return `${titulo}: $0.00, empieza en un periodo posterior`;
  const ev=retencionAplicadaPeriodo(d,w,sem,perDe(w));
  return `${titulo}: $${money(ev.monto)}${ev.estado==='NORMAL'?'':' · '+(ev.estado==='PAUSADO'?'suspendida':ev.estado==='DOBLE'?'doble':'importe ajustado')}`;
}
/* Descuentos fijos ACTIVOS de quienes van en la nómina que en ese periodo retienen $0, con el motivo (aviso de la proyección). */
function retCreditosEnCero(act,sem){
  const out=[];
  for(const w of act)for(const d of DESC){
    if(d.trabajador_id!==w.id||!d.activo||!d.recurrente)continue;
    if(!descuentoVigenteSemana(d,sem,w)){
      const alta=fechaMexico(d.created_at);
      out.push({w,d,motivo:`se dio de alta el ${fmtD(alta)}, después de este periodo (terminó el ${fmtD(rangoRetencion(w,sem)[1])})`});continue;
    }
    const ev=retencionAplicadaPeriodo(d,w,sem,perDe(w));
    if(ev.monto>0)continue;
    out.push({w,d,motivo:ev.estado==='PAUSADO'?'está suspendida en este periodo':ev.estado==='AJUSTADO'?'tiene un importe ajustado a $0 en este periodo':'no tiene importe por periodo capturado; revisa el aviso o la cédula'});
  }
  return out;
}
function retAvisoEnCero(act,sem){
  const xs=retCreditosEnCero(act,sem);if(!xs.length)return '';
  return `<div class="fhint" data-creditos-cero style="margin-top:10px;padding:9px 12px;border-left:3px solid var(--amber);background:var(--amber-bg)"><b>Créditos activos con retención en $0 (${xs.length})</b> · confirma cada motivo antes de generar:
    <ul style="margin:6px 0 0 18px">${xs.map(x=>`<li>#${esc(x.w.no_trab??'—')} ${esc(fullName(x.w))} · ${esc(x.d.tipo)}: ${esc(x.motivo)}.</li>`).join('')}</ul></div>`;
}

/* ---------- DESCUENTOS ---------- */
function descuentoCorrespondePeriodo(d,w,semStr){
  const p=d.ajustes_semana?._periodo_nomina;
  if(!p)return d.recurrente||d.semana===semStr;
  if(!/^\d{4}-\d\d-\d\d$/.test(p.desde||'')||!/^\d{4}-\d\d-\d\d$/.test(p.hasta||'')||p.hasta<p.desde)throw Error('Retención con fechas de periodo inválidas.');
  const rango=rangoRetencion(w,semStr);
  return p.desde===rango[0]&&p.hasta===rango[1];
}
/* Adaptación de entradas: nunca cambia DESC, las fichas o las fórmulas
   protegidas. La sustitución de DESC es síncrona y se restaura con finally. */
function adaptarRetencionPeriodo(d,w,semStr){
  const p=d.ajustes_semana?._periodo_nomina;
  if(p)return {...d,activo:d.activo&&descuentoCorrespondePeriodo(d,w,semStr),semana:semStr};
  const periodos=d.ajustes_semana?._periodos;
  if(!Array.isArray(periodos)||!periodos.length)return d;
  const [desde,hasta]=rangoRetencion(w,semStr),aj=periodos.filter(x=>x.desde===desde&&x.hasta===hasta);
  if(aj.length>1)throw Error('Hay ajustes duplicados para el mismo periodo.');
  if(!aj.length)return d;
  const importe=Number(aj[0].importe_base);
  if(!Number.isFinite(importe)||importe<0)throw Error('Importe NOI por periodo inválido.');
  const prev=d.ajustes_semana[semStr]||{};
  return {...d,ajustes_semana:{...d.ajustes_semana,[semStr]:{importe_base:importe,...prev}}};
}
function retencionAplicadaPeriodo(d,w,semStr,P){
  return retencionEvaluada(adaptarRetencionPeriodo(d,w,semStr),w,semStr,P);
}
function retencionesDePeriodo(w,semStr,opts){
  const original=DESC;
  retencionesFueraDeCalendario(w,semStr);
  try{DESC=original.map(d=>d.trabajador_id===w.id?adaptarRetencionPeriodo(d,w,semStr):d);
    if(typeof incAuditarCalculoGuardado==='function')for(const d of DESC){
      if(d.trabajador_id!==w.id||!d.activo||d.recurrente||d.semana!==semStr)continue;
      const a=incAuditarCalculoGuardado(d,w,opts?.dias);
      if(a?.desactualizado)throw Error(`#${w.no_trab} · ${semStr}: incidencia automática guardada $${money(d.monto)}; cálculo vigente $${money(a.monto)}. Revisa y vuelve a capturar la incidencia. No se exportará el importe antiguo ni se alterará una fotografía autorizada.`);
    }
    return descuentosDe(w,semStr,opts);}
  finally{DESC=original;}
}
/* Una falta capturada con las fechas de siete días no puede desaparecer porque el periodo cambió de días, ni una incapacidad
   conservar el importe calculado con otros días: la nómina se detiene hasta volver a aplicarla. Al partir (o volver a unir)
   la semana, el servidor marca las incapacidades movidas (_periodo_movido) y quita la marca cuando se aplican de nuevo. */
function retencionesFueraDeCalendario(w,semStr){
  const especial=calendarioConParametros(w,semStr)||(periodoPropioDe(w,semStr)?calendarioNominaDe(w,semStr):null);
  for(const d of DESC){
    if(especial&&d.trabajador_id===w.id&&d.activo&&d.recurrente){
      // Una suspensión, doble o ajuste con los días anteriores tampoco se pasa por alto: se cobraría lo normal sin aviso.
      const r=retencionCapturada(d,w,semStr),vieja=(clave,p)=>clave===''&&p?.desde<=especial.hasta&&p?.hasta>=especial.desde?p:null;
      const p=d.excepciones?.[semStr]&&vieja(r.claveEx,d.excepciones._fechas?.[semStr])||vieja(r.claveAj,d.ajustes_semana?.[semStr]?.periodo);
      if(p)throw Error(`#${w.no_trab} · ${semStr} (${fmtD(especial.desde)} al ${fmtD(especial.hasta)}): el crédito ${d.tipo} tiene una suspensión, retención doble o ajuste capturado con las fechas ${fmtD(p.desde)} al ${fmtD(p.hasta)}. El periodo cambió de días en Parámetros de nómina: abre su ficha y vuelve a capturarlo.`);
    }
    if(d.trabajador_id!==w.id||!d.activo||d.recurrente||d.semana!==semStr||d.obra_id&&w.obra_id&&d.obra_id!==w.obra_id)continue; // cada centro numera sus semanas
    const p=d.ajustes_semana?._periodo_nomina,movido=!!d.ajustes_semana?._periodo_movido;if(!especial&&!movido)continue;
    const c=especial||calendarioNominaDe(w,semStr),quien=`#${w.no_trab} · ${semStr} (${fmtD(c.desde)} al ${fmtD(c.hasta)})`;
    // El mismo número con otras fechas es otra nómina, ya cobrada: sólo detiene la que se cruza con ésta.
    if(p&&(p.desde!==c.desde||p.hasta!==c.hasta)){if(p.desde>c.hasta||p.hasta<c.desde||d.periodicidad==='QUINCENAL'||d.ajustes_semana._calculo_incidencia?.motor_nomina==='QUINCENAL_V1')continue;throw Error(`${quien}: hay una captura de $${money(d.monto)} hecha con las fechas ${fmtD(p.desde)} al ${fmtD(p.hasta)}. El periodo cambió de días en Parámetros de nómina: vuelve a aplicarla antes de calcular.`);}
    const imss=d.ajustes_semana?._imss_certificados;if(!Array.isArray(imss)||!movido&&!(especial?.fecha_pago>=today()))continue;
    const dias=new Set(imss.flatMap(x=>x.dias||[]).filter(x=>['IMSS','SIN_PAGO'].includes(x.pagador)&&x.fecha>=c.desde&&x.fecha<=c.hasta).map(x=>x.fecha)).size;
    // Sin mover días también cambia: tarifa o subsidio capturados después, otro salario. Se revisa hasta el día del pago.
    if(!movido&&Math.abs((dias?descuentoFaltasNOI(w,0,0,undefined,dias,contextoIncidenciaNomina(w,semStr,{desde:c.desde,hasta:c.hasta})).monto:0)-Number(d.monto))<0.015)continue;
    if(dias||Number(d.monto))throw Error(`${quien}: la incapacidad IMSS está guardada por $${money(d.monto)}, calculada con los parámetros anteriores del periodo, o con otro salario o fecha de ingreso. Abre Casos IMSS, revisa su calendario y vuelve a guardarlo para recalcularla.${DESC.some(x=>x!==d&&x.trabajador_id===w.id&&x.activo&&!x.recurrente&&x.semana===semStr&&x.obra_id===d.obra_id&&['FALTA','INCIDENCIA'].includes(x.tipo)&&!x.ajustes_semana?._imss_certificados)?' En esta nómina también hay una falta: retírala antes en su calendario, con importe validado, y regístrala de nuevo al terminar.':''}`);
  }
}
// No infiere días de notas libres ni recalcula importes manuales. Reutiliza el motor.
function incAuditarCalculoGuardado(d,w,dias){
  if(d.recurrente||!['FALTA','INCIDENCIA'].includes(d.tipo))return null;
  const meta=d.ajustes_semana?._calculo_incidencia;
  if(meta&&!['AUTOMATICO','INCREMENTAL_IMSS'].includes(meta.modo))return null;
  const contexto=contextoIncidenciaNomina(w,d.semana,d.ajustes_semana?._periodo_nomina);
  if(periodoPago(w)==='QUINCENAL'||contexto.parametros)dias=contexto.dias;
  let faltas,incap,premios;
  if(meta?.modo==='INCREMENTAL_IMSS'){
    const base=DESC.find(x=>x.id===meta.descuento_base_id&&x.activo&&!x.recurrente&&x.tipo==='INCIDENCIA'
      &&x.trabajador_id===d.trabajador_id&&x.obra_id===d.obra_id&&x.semana===d.semana);
    const f=meta.faltas,i=meta.incapacidad_imss,p=meta.premios;
    if(!Number.isInteger(f)||f<=0||!Number.isInteger(i)||i<=0||f+i>(contexto.parametros?dias:perDe(w,dias).dias)||!Number.isFinite(p)||p<0)
      throw Error('La incidencia combinada con IMSS tiene días inválidos; revisa su desglose.');
    const imss=descuentoFaltasNOI(w,0,p,dias,i,contexto),completo=descuentoFaltasNOI(w,f,p,dias,i,contexto);
    const monto=redondearCentavos(completo.monto-imss.monto);
    return {monto,desactualizado:!base||Math.round(Number(base.monto)*100)!==Math.round(imss.monto*100)
      ||Math.round(Number(d.monto)*100)!==Math.round(monto*100),resultado:completo,base_imss:imss};
  }
  if(meta){
    if(meta.modo!=='AUTOMATICO')return null;
    ({faltas,incapacidad_imss:incap,premios}=meta);
  }else{
    // Compatibilidad únicamente con la firma exacta del generador antiguo.
    const m=String(d.motivo||'').match(/^(\d+) FALTAS? · NETO NOI [−-]\$\d+\.\d{2} \(BRUTO [−-]\d+\.\d{2}, ISR [−+-]\d+\.\d{2}, IMSS [−-]\d+\.\d{2}\)$/);
    if(d.recalculo_auto!==true||!m||d.tipo!=='FALTA')return null;
    faltas=Number(m[1]);incap=0;premios=0;
  }
  if(!Number.isInteger(faltas)||!Number.isInteger(incap)||faltas<0||incap<0||faltas+incap>(contexto.parametros?dias:perDe(w,dias).dias)||!Number.isFinite(premios)||premios<0)return null;
  const r=descuentoFaltasNOI(w,faltas,premios,dias,incap,contexto);
  return {monto:r.monto,desactualizado:Math.round(Number(d.monto)*100)!==Math.round(r.monto*100),resultado:r};
}
function descuentosDe(w,semStr,opts){
  const P=(opts||{}).dias?perDe(w,opts.dias):perDePeriodo(w,semStr);
  const ds=DESC.filter(d=>d.trabajador_id===w.id&&d.activo&&(d.recurrente||d.semana===semStr)&&descuentoVigenteSemana(d,semStr,w));
  let total=0; const parts=[];
  ds.forEach(d=>{
    // Solo el descuento FIJO se lleva al periodo: es una cuota por tiempo.
    // La incidencia ya se capturó como un monto de ESA semana/quincena, con
    // el motor del periodo correcto — volver a prorratearla la duplicaría.
    let m=d.recurrente?montoDescuento(d,P,semStr,w):(Number(d.monto)||0), tag='';
    if(d.recurrente){
      const ev=retencionEvaluada(d,w,semStr,P);m=ev.monto;
      if(ev.estado!=='NORMAL'||ev.extra)tag=` (${ev.estado} ${semStr}${ev.extra?`, ${ev.aj.dias_extra} día(s) adicionales $${money(ev.extra)}`:''})`;
    }
    total+=m;
    parts.push(d.tipo+(d.motivo&&d.motivo!==d.tipo?': '+d.motivo:'')+tag);
  });
  return {total:Math.round(total*100)/100,motivo:parts.join(' | '),ds,periodo:P.cve,dias:P.dias};
}
function openDescuento(trabId,id){
  const w=WORKERS.find(x=>x.id===trabId); if(!w)return;
  const anterior=id?DESC.find(x=>x.id===id&&x.trabajador_id===trabId&&x.obra_id===w.obra_id&&x.recurrente):null;
  if(id&&!anterior){toast('No se encontró esa retención.','err');return;}
  window._DSEDITID=anterior?.id||null;window._DSEDITVER=anterior?.updated_at||null;
  // El id de la retención nueva nace con la ventana: repetir el guardado tras un corte no crea otra.
  window._DSOP=anterior?null:nuevaOperacion();
  const P=perDe(w); window._DSPER=P; window._DSW=w;
  modal(`
    <div class="m-head"><h2>${anterior?'✏️ Editar':'＋ Nueva'} retención · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:14px">Se descuenta <b>en cada nómina</b> hasta que lo desactives (créditos Infonavit, Fonacot, préstamos). Con el botón <b>⏸/×2 Periodo</b> de la ficha puedes suspender la retención en un periodo de pago o retener doble para compensar. Las faltas se capturan en «Asistencia» → «Capturar incidencia».</p>
      <div class="fhint" style="margin-bottom:10px">Este trabajador cobra <b>${P.etiqueta}</b> (${P.dias} días), así que el monto se captura <b>por ${P.unidad.toLowerCase()}</b>. Si más adelante cambia de periodo, la retención se ajusta sola.</div>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div><label>Tipo</label><select id="ds-tipo" onchange="dsModalidad()" ${anterior?'disabled':''}><option>INFONAVIT</option><option>FONACOT</option><option>PRESTAMO</option><option>OTRO</option></select></div>
        <div id="ds-mod-wrap"><label>Modalidad del aviso</label>
          <select id="ds-mod" onchange="dsModalidad()">
            <option value="CUOTA_FIJA">CUOTA FIJA (pesos al mes)</option>
            <option value="VSM_UMI">VECES UMA / VSM</option>
            <option value="PORCENTAJE">PORCENTAJE del salario</option>
          </select></div>
      </div>
      <div id="ds-fonacot-wrap" style="margin-top:10px;display:none"><label>Cómo distribuir la cuota FONACOT</label><select id="ds-fonacot-metodo" onchange="dsCalc()"><option value="DIAS_CALENDARIO">Días calendario reales de cada mes (30/31/28/29)</option></select><div class="fhint">FONACOT siempre se prorratea por días calendario: cuota mensual de la cédula ÷ días reales del mes × días del periodo.</div><label style="margin-top:8px">Vigente desde (no recalcula periodos anteriores)</label><input id="ds-fonacot-desde" type="date" value="${today()}"></div>
      <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:10px">
        <div><label id="ds-lbl-factor">Cuota MENSUAL del aviso ($)</label><input id="ds-mensual" type="number" step="0.0001" min="0" oninput="dsCalc()"></div>
        <div><label>Monto por ${P.unidad} ($) *</label><input id="ds-monto" type="number" step="0.01" min="0"></div>
      </div>
      <div class="fhint" id="ds-hint" style="margin-top:6px">La cuota se calcula de acuerdo con el tipo de crédito y el periodo.</div>
      <div class="fhint" id="ds-inf-hint" style="margin-top:6px;color:var(--navy)">🏠 <b>Modalidad y factor INFONAVIT:</b> cópialos del aviso para permitir el recálculo bimestral.</div>
      <div id="ds-credito-wrap" style="margin-top:12px"><label>No. de crédito INFONAVIT (10 dígitos) *</label><input id="ds-credito" inputmode="numeric" maxlength="10" placeholder="Según aviso de retención"></div>
      <div id="ds-prestamo-hint" class="fhint" style="margin-top:10px;display:none;padding:10px;background:var(--amber-bg);border-radius:8px"><b>Este descuento fijo no lleva saldo:</b> se cobra en cada nómina hasta que alguien lo desactive. Para un préstamo con saldo que se detiene al terminar de pagarse, usa «Nuevo préstamo» en el calendario de la ficha. <button class="btn" type="button" style="padding:2px 10px;font-size:11.5px" onclick="closeModal();openDetail('${trabId}','${today().slice(0,7)}')">Abrir calendario</button></div>
      <div style="margin-top:10px"><label>Nota del aviso / observaciones</label><input id="ds-motivo" placeholder="Referencia del aviso o comentarios"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark" onclick="unaVez(this,()=>saveDescuento('${trabId}'))">💾 ${anterior?'Actualizar':'Guardar'} retención</button>
    </div>`,'md');
  if(anterior){
    $('ds-tipo').value=anterior.tipo;
    $('ds-mod').value=anterior.modalidad||'CUOTA_FIJA';
    $('ds-mensual').value=anterior.factor??anterior.cuota_mensual??'';
    $('ds-fonacot-metodo').value='DIAS_CALENDARIO';
    $('ds-fonacot-desde').value=anterior.fonacot_prorrateo_desde||today();
    $('ds-credito').value=anterior.numero_credito||'';
    $('ds-motivo').value=anterior.motivo||'';
  }
  dsModalidad();
  if(anterior)$('ds-monto').value=anterior.monto;
}
async function saveDescuento(trabId){
  const w=WORKERS.find(x=>x.id===trabId);
  const monto=redondearCentavos(parseFloat($('ds-monto').value)); // a centavos: 0.001 no es un descuento
  const factor=parseFloat($('ds-mensual').value);
  const tipo=$('ds-tipo').value;
  const editarId=window._DSEDITID,op=editarId?null:window._DSOP=window._DSOP||nuevaOperacion(),propio=editarId||op.id;
  const mod=tipo==='INFONAVIT'?(($('ds-mod')||{}).value||'CUOTA_FIJA'):'CUOTA_FIJA';
  const numeroCredito=tipo==='INFONAVIT'?$('ds-credito').value.trim():'';
  if(tipo==='INFONAVIT'&&!/^\d{10}$/.test(numeroCredito)){
    toast('Captura los 10 dígitos del crédito tal como aparecen en el aviso INFONAVIT.','err');return;
  }
  const mensual=factor>0?dsMensualEquivalente(mod,factor,w):0;
  if(mensual>0){const o=$('ds-motivo');if(!/MENSUAL/.test(o.value.toUpperCase()))o.value=(o.value?o.value+' | ':'')+'CUOTA MENSUAL $'+mensual.toFixed(2);}
  if(!monto||monto<=0){toast('Indica el monto del descuento.','err');return;}
  // La lista en memoria puede no traer lo que otra persona acaba de guardar: se compara con lo que hay ahora en la base.
  const hay=await sb.from('descuentos').select('*').eq('trabajador_id',trabId).eq('activo',true).eq('recurrente',true);
  if(hay.error||!Array.isArray(hay.data)){toast('No se guardó: no se pudo revisar qué retenciones tiene ya esta persona. Intenta de nuevo.','err');return;}
  const otras=hay.data.filter(d=>d.id!==propio),mismoCredito=numeroCredito&&otras.find(d=>d.tipo==='INFONAVIT'&&String(d.numero_credito||'').trim()===numeroCredito);
  if(mismoCredito){
    toast(`No se guardó: el crédito INFONAVIT ${numeroCredito} de ${fullName(w)} ya está registrado y activo ($${money(mismoCredito.monto)}). Si cambió la cuota, cierra esta ventana y usa «Editar» en esa retención.`,'err');
    if(!DESC.some(d=>d.id===mismoCredito.id&&d.activo))await loadObraData(OBRA.id,{trasGuardar:['descuentos']});return;
  }
  const igual=!editarId&&otras.find(d=>d.tipo===tipo&&(tipo==='INFONAVIT'||Math.abs(Number(d.monto)-monto)<.005));
  if(igual&&!confirm(tipo==='INFONAVIT'
    ?`${fullName(w)} ya tiene activo otro crédito INFONAVIT (${igual.numero_credito||'sin número'}) de $${money(igual.monto)}. Si es el mismo crédito, cancela y edita ese registro: con dos se le descontará dos veces.\n\n¿Registrar otro de todos modos?`
    :`${fullName(w)} ya tiene activa una retención igual: ${tipo} de $${money(igual.monto)}. Si guardas otra, se le descontará dos veces.\n\n¿Registrar otra de todos modos?`))return;
  const sueldo=Number(w.sal_semanal)||0,antes=editarId?Number((DESC.find(d=>d.id===editarId)||{}).monto):NaN;
  if(sueldo>0&&monto>sueldo+.005&&monto!==antes&&!confirm(`La retención de $${money(monto)} es mayor que el sueldo de ${fullName(w)} en su periodo ($${money(sueldo)}). Revisa que no sobren dígitos.\n\n¿Guardarla así?`))return;
  markWrite();
  /* Se guarda:
     · la PERIODICIDAD con la que se capturó el monto (Script 60): sin ese
       dato no se sabe si $346.63 son de una semana o de una quincena.
     · la MODALIDAD y el FACTOR (Script 63): son lo que le permite al cron
       bimestral recalcular esta retención sola. Sin ellos, el crédito se
       queda congelado en la cifra del bimestre en que se capturó. */
   const fila={trabajador_id:trabId,obra_id:w.obra_id,tipo,numero_credito:numeroCredito||null,
     motivo:$('ds-motivo').value.trim().toUpperCase(),monto,recurrente:true,actualizado_por:USER.email,
    periodicidad:periodoPago(w),cuota_mensual:(mensual>0?Math.round(mensual*100)/100:null),
    modalidad:mod,factor:(factor>0?factor:null),
     recalculo_auto:(tipo==='INFONAVIT'&&factor>0),
     // FONACOT: siempre días calendario (02/12/2026). Los registros antiguos con importe fijo se convirtieron.
     fonacot_prorrateo:tipo==='FONACOT' ? 'DIAS_CALENDARIO' : 'IMPORTE_CAPTURADO',
     fonacot_prorrateo_desde:tipo==='FONACOT' ? $('ds-fonacot-desde').value : null};
  if(tipo==='FONACOT'&&fila.fonacot_prorrateo==='DIAS_CALENDARIO'&&!(mensual>0)){
    toast('Para prorratear FONACOT captura la cuota mensual de la cédula.','err');return;
  }
  if(tipo==='FONACOT'&&fila.fonacot_prorrateo==='DIAS_CALENDARIO'&&!/^\d{4}-\d\d-\d\d$/.test(fila.fonacot_prorrateo_desde||'')){
    toast('Indica la fecha de inicio del prorrateo FONACOT.','err');return;
  }
  if(tipo==='FONACOT'){
    const actual=retPeriodoActual(retPeriodosDe(w)),sem='S'+(actual?actual.semana:isoWeek()),tope=limiteFonacotPeriodo(w,sem);
    const previsto=montoDescuento(fila,perDe(w),sem,w);
    if(tope&&previsto+otrosFonacotPeriodo(w,sem,propio)>tope.monto+.005){
      toast(`FONACOT excedería el límite conjunto del ${tope.porcentaje}% del salario de este periodo ($${money(tope.monto)}). Revisa cédula/NOI.`, 'err');return;
    }
  }
  if(tipo==='PRESTAMO'&&!editarId){
    const prev=await sb.from('prestamos_empleados').select('*').eq('empleado_id',trabId).order('fecha',{ascending:false}).limit(20);
    if(prev.error){toast('No se pudo revisar si ya tiene un préstamo con saldo. Intenta de nuevo.','err');return;}
    const vivo=(prev.data||[]).find(p=>!p.cancelado_en);
    if(vivo&&!confirm(`Este trabajador ya tiene un préstamo registrado en su calendario ($${money(vivo.monto_inicial)} del ${fmtD(vivo.fecha)}). Si es el mismo, cancela y captura ahí sus cuotas: con este descuento fijo se cobraría dos veces. ¿Registrar de todos modos?`))return;
  }
  if(!editarId)fila.creado_por=USER.email;
  const r=editarId
    ?await guardarCambio('descuentos',editarId,fila,window._DSEDITVER,{que:'el cambio de la retención',filtro:q=>q.eq('trabajador_id',trabId).eq('obra_id',w.obra_id)})
    :await guardarNuevo('descuentos',fila,op,{que:'la retención'});
  let error=r.error;
  if(error&&/modalidad|factor|recalculo_auto/i.test(error.message||'')&&/column|does not exist|schema cache|could not find/i.test(error.message||'')){
    // sin el Script 63 se guarda igual, pero este crédito no se recalculará solo
    const f2={...fila}; delete f2.modalidad; delete f2.factor; delete f2.recalculo_auto;
    if(!editarId)({error}=await guardarNuevo('descuentos',f2,op,{que:'la retención'}));
    if(!error)toast('Guardado, pero SIN recálculo automático: falta correr el Script 63 en Supabase.','err');
  }
  if(editarId&&r.ajeno){
    toast('Otra persona cambió esta retención mientras la editabas. Ya se actualizó: vuelve a abrirla y captura de nuevo tu cambio.','err');
    await loadObraData(OBRA.id,{trasGuardar:['descuentos']});return;
  }
  if(error){toast(textoRetencionNoGuardada(error),'err');return;}
  closeModal();toast(editarId?'Retención actualizada y auditada.':'Retención registrada: se aplicará en cada proyección.','ok');
  await loadObraData(OBRA.id,{trasGuardar:['descuentos']});
}
/* El servidor no admite activo dos veces el mismo crédito INFONAVIT de una persona. */
function textoRetencionNoGuardada(e,prefijo='No se guardó: '){
  if(e?.code==='23505')return prefijo+'ese crédito INFONAVIT ya está registrado y activo para esta persona. Actualiza y edita ese registro.';
  return e?.code?textoNoGuardado(e,prefijo):String(e?.message||e);
}
function openCreditoNumero(id){
  const d=DESC.find(x=>x.id===id&&x.obra_id===OBRA.id&&String(x.tipo).toUpperCase()==='INFONAVIT');
  if(!d){toast('No se encontró el crédito INFONAVIT de este centro.','err');return;}
  const w=WORKERS.find(x=>x.id===d.trabajador_id);
  modal(`<div class="m-head"><h2>🏠 Cotejar número de crédito</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body"><p><b>${esc(w?fullName(w):'Trabajador')}</b> · descuento ${esc(typeof textoEstado==='function'?textoEstado(d.modalidad||'CUOTA_FIJA'):d.modalidad||'CUOTA_FIJA')} · $${money(d.monto)} por ${esc(d.periodicidad||'periodo')}.</p>
    <p class="fhint" style="margin:8px 0">Consulta el <b>Aviso de Retención de Descuentos</b> vigente y captura sus 10 dígitos. Cambiar este dato no modifica el factor ni el importe de la retención.</p>
    <label>No. de crédito INFONAVIT</label><input id="cn-numero" inputmode="numeric" maxlength="10" value="${esc(numeroCreditoInfonavit(d))}" placeholder="10 dígitos del aviso"></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cancelar</button><button class="btn dark" onclick="unaVez(this,()=>guardarCreditoNumero('${id}','${d.updated_at||''}'))">Guardar número</button></div>`,'md');
}
async function guardarCreditoNumero(id,version){
  const numero=$('cn-numero').value.trim();
  if(!/^\d{10}$/.test(numero)){toast('El número de crédito INFONAVIT debe tener exactamente 10 dígitos.','err');return;}
  markWrite();
  const r=await guardarCambio('descuentos',id,{numero_credito:numero,actualizado_por:USER.email},version,{que:'el número de crédito',filtro:q=>q.eq('obra_id',OBRA.id).eq('tipo','INFONAVIT')});
  if(r.error){toast(textoRetencionNoGuardada(r.error,'Número de crédito: '),'err');return;}
  await loadObraData(OBRA.id,{trasGuardar:['descuentos']});
  const d=DESC.find(x=>x.id===id);if(d)openDetail(d.trabajador_id);
  toast('Número de crédito guardado; coteja el factor y monto con el aviso.','ok');
}
/* Los botones están en la ficha: el que se pulsó queda ocupado hasta que el servidor responde (se lee antes de preguntar). */
async function toggleDescuento(id,estado,boton=typeof event==='object'?event?.currentTarget:null){
  if(!confirm(estado?'¿Reactivar este descuento?':'¿Desactivar este descuento? Dejará de aplicarse en las proyecciones (queda en el historial).'))return;
  const cambiar=async()=>{
    markWrite();
    const r=await guardarCambio('descuentos',id,{activo:estado},DESC.find(x=>x.id===id)?.updated_at);
    if(r.ajeno){toast('Otra persona cambió este descuento. Ya se actualizó: revísalo antes de continuar.','err');await loadObraData(OBRA.id,{trasGuardar:['descuentos']});return;}
    if(r.error){toast(textoRetencionNoGuardada(r.error,estado?'No se reactivó: ':'No se desactivó: '),'err');return;}
    closeModal();toast(estado?'Descuento reactivado.':'Descuento desactivado.','ok');
    await loadObraData(OBRA.id,{trasGuardar:['descuentos']});
  };
  return boton?.tagName==='BUTTON'?unaVez(boton,cambiar):cambiar();
}

/* ---------- INCIDENCIAS DE LA SEMANA ---------- */
function openIncidencias(){
  if(!window.PLATINUM_CALENDARIO){toast("Actualiza la plataforma para abrir el calendario unificado.","err");return;}
  return window.PLATINUM_CALENDARIO.elegir();
}
function incMostrar(tab){
  tab=tab==='captura'?'captura':'aplicadas';window._INCTAB=tab;
  ['aplicadas','captura'].forEach(t=>{$('inc-panel-'+t).hidden=t!==tab;$('inc-tab-'+t).setAttribute('aria-selected',String(t===tab));});
  $('inc-save').style.display=tab==='captura'?'':'none';
}
function incCambioSemana(){
  const n=Number($('inc-sem').value);
  if(!Number.isInteger(n)||n<1){$('inc-sem').value=window._INCSEM;toast('Indica una semana entera mayor que cero.','err');return;}
  if(n===window._INCSEM)return;
  const capturado=[...$('inc-rows').querySelectorAll('input')].some(el=>el.value.trim()!=='');
  if(capturado&&!confirm('Hay incidencias capturadas sin guardar. ¿Descartarlas y cambiar de semana?')){$('inc-sem').value=window._INCSEM;return;}
  window._INCSEM=n;incExistentes();incRenderRows();
}
function incRenderRows(){
  const n=Number($('inc-sem')?.value)||semObra(),[d1,d2]=semRange(n);
  const act=asActivosSemana(d1,d2,rangoPropioDe).slice().sort(compararNumeroTrabajador);
  window._INC=act;
  $('inc-rows').innerHTML=act.map((w,i)=>`<div class="imp-row inc-row" data-buscar="${esc((fullName(w)+' '+(w.contratista||'')+' '+(w.no_trab||'')).toUpperCase())}" style="grid-template-columns:2fr .5fr .55fr .65fr .6fr .8fr 1.5fr">
        <span><b>#${esc(w.no_trab??'—')} · ${esc(fullName(w))}</b><br><span style="color:var(--mut);font-size:11px">${esc(w.contratista)}</span></span>
        <span>$${money(w.sd)}</span>
        <input id="inc-f-${i}" type="number" min="0" step="1" placeholder="0" oninput="incCalc(${i})">
        <input id="inc-i-${i}" type="number" min="0" step="1" placeholder="0" title="Días del periodo cubiertos por incapacidad IMSS que NO paga la empresa; no son necesariamente todos los días del certificado" oninput="incCalc(${i})">
        <input id="inc-p-${i}" type="number" min="0" step="0.01" placeholder="0.00" title="Premio de puntualidad/asistencia de la semana (se ANULA si hay faltas)" oninput="incCalc(${i})">
        <input id="inc-m-${i}" type="number" min="0" step="0.01" placeholder="0.00">
        <input id="inc-x-${i}" placeholder="FALTA, RETARDO, DAÑO...">
      </div>`).join('');
  if($('inc-nores'))$('inc-nores').style.display=act.length?'none':'block';
  incFiltra();
  if(!puedeEditarTrabajador())$('inc-rows').querySelectorAll('input').forEach(el=>el.disabled=true);
}
function incFiltra(){
  const q=incTextoBusqueda($('inc-q').value);
  let visibles=0;
  $('inc-rows').querySelectorAll('.inc-row').forEach(r=>{
    const ok=!q||incTextoBusqueda(r.getAttribute('data-buscar')).includes(q);
    r.style.display=ok?'':'none'; if(ok)visibles++;
  });
  if($('inc-nores'))$('inc-nores').style.display=visibles?'none':'block';
}
function incCalc(i){
  const w=window._INC[i];
  const f=Number($('inc-f-'+i).value)||0;
  const incap=Number($('inc-i-'+i).value)||0;
  const premio=parseFloat(($('inc-p-'+i)||{}).value)||0;
  const contexto=contextoIncidenciaNomina(w,'S'+($('inc-sem')?.value||window._INCSEM||isoWeek()));
  const P=contexto.parametros?perDePeriodo(w,contexto.semana):perDe(w,contexto.dias);
  if(!Number.isInteger(f)||!Number.isInteger(incap)||f<0||incap<0||f+incap>P.dias){
    $('inc-m-'+i).value='';$('inc-x-'+i).value='';
    toast(`Las ausencias de ${fullName(w)} deben sumar entre 0 y ${P.dias} días.`,'err');return;
  }
  if(f>0||incap>0){
    let r;try{r=descuentoFaltasNOI(w,f,premio,undefined,incap,contexto);}catch(e){$('inc-m-'+i).value='';$('inc-x-'+i).value='';toast(e.message,'err');return;}
    $('inc-m-'+i).value=r.monto.toFixed(2);
    $('inc-x-'+i).value=[f?(f===1?'1 FALTA':f+' FALTAS'):'',incap?`${incap} DÍA(S) SIN SALARIO PATRONAL POR INCAPACIDAD IMSS`:'' ].filter(Boolean).join(' + ')
      +` · NETO NOI −$${r.monto.toFixed(2)} (BRUTO −${r.dBruto.toFixed(2)}, ISR ${r.dIsr>=0?'−':'+'}${Math.abs(r.dIsr).toFixed(2)}, IMSS −${r.dImss.toFixed(2)}${r.conFaltas.premioAnulado?`, PREMIO ANULADO −${premio.toFixed(2)}`:''})${r.isr_mensual_separado?' · ISR mensual separado':''}`;
  }else if(premio>0){
    $('inc-m-'+i).value='';$('inc-x-'+i).value='';
  }else{
    // Al retirar una ausencia, no conservar un descuento calculado antes.
    $('inc-m-'+i).value='';$('inc-x-'+i).value='';
  }
}
function incTextoBusqueda(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();}
function incExistentes(){
  const sem='S'+(Number($('inc-sem').value)||window._INCSEM),q=incTextoBusqueda($('inc-ya-q')?.value);
  const mapa=new Map(WORKERS.filter(w=>w.obra_id===OBRA.id).map(w=>[w.id,w]));
  const ya=DESC.filter(d=>!d.recurrente&&d.activo&&(d.semana===sem||(d.ajustes_semana?._periodo_nomina&&mapa.get(d.trabajador_id)?.periodo_pago==='QUINCENAL'&&descuentoCorrespondePeriodo(d,mapa.get(d.trabajador_id),sem)))&&(d.obra_id===OBRA.id||(!d.obra_id&&mapa.has(d.trabajador_id))))
    .map(d=>({d,w:mapa.get(d.trabajador_id)})).sort((a,b)=>compararNumeroTrabajador(a.w||{},b.w||{})||String(a.d.created_at||'').localeCompare(String(b.d.created_at||''))||String(a.d.id).localeCompare(String(b.d.id)));
  $('inc-total').textContent=`(${ya.length})`;
  const visibles=ya.filter(({d,w})=>!q||incTextoBusqueda(`${w?.no_trab??''} ${w?fullName(w):d.trabajador_id} ${w?.contratista||''} ${d.motivo||''} ${d.tipo||''}`).includes(q));
  $('inc-exist').innerHTML=visibles.map(({d,w})=>`<article class="inc-aplicada" data-inc-id="${esc(d.id)}">
    <b>#${esc(w?.no_trab??'—')}</b><div><b>${w?esc(fullName(w)):'Trabajador no disponible en la lista'}</b><div class="fhint">${esc(w?.contratista||'Sin contratista disponible')} · ${esc(d.tipo)} · ${d.ajustes_semana?._periodo_nomina?esc(fmtD(d.ajustes_semana._periodo_nomina.desde)+' a '+fmtD(d.ajustes_semana._periodo_nomina.hasta)):esc(typeof periodoBreve==='function'?periodoBreve(sem.slice(1)):'S'+sem.slice(1))}</div></div>
    <div class="inc-importe"><b>$${money(d.monto)}</b> ${puedeEditarTrabajador()?`<button class="btn danger" onclick="incQuitar('${esc(d.id)}')">Quitar</button>`:''}</div>
    <div class="inc-detalle">${esc(movMotivo(d)||d.tipo)}${!w?` · ID: ${esc(d.trabajador_id)}`:''}</div></article>`).join('')||`<div class="empty">${ya.length?'Ninguna incidencia aplicada coincide con la búsqueda.':'No hay faltas ni incidencias activas aplicadas en '+esc(sem)+'.'}</div>`;
}
async function incQuitar(id){
  if(!puedeEditarTrabajador()){toast('Tu usuario sólo puede consultar.','err');return;}
  const sem='S'+(Number($('inc-sem')?.value)||window._INCSEM),obraId=OBRA.id;
  const d=DESC.find(x=>x.id===id&&x.activo&&!x.recurrente&&x.obra_id===obraId&&(x.semana===sem||(x.ajustes_semana?._periodo_nomina&&WORKERS.find(w=>w.id===x.trabajador_id)?.periodo_pago==='QUINCENAL'&&descuentoCorrespondePeriodo(x,WORKERS.find(w=>w.id===x.trabajador_id),sem))));if(!d)return;
  if(window._INCQUITANDO)return;
  if(!confirm('¿Desactivar esta incidencia de '+sem+'? Dejará de aplicarse; se conserva en el historial.'))return;
  window._INCQUITANDO=true;markWrite();
  try{
    const {data,error}=await sb.from('descuentos').update({activo:false}).eq('id',id).eq('obra_id',obraId).eq('semana',d.semana).eq('recurrente',false).eq('activo',true).select('id');
    if(error)throw error;if(data?.length!==1)throw new Error('No se confirmó la desactivación. Actualiza y verifica tus permisos.');
    d.activo=false;
    if(OBRA?.id===obraId){renderTable();if($('inc-exist'))incExistentes();}
    toast('Incidencia desactivada; se conserva en el historial.','ok');
  }catch(e){toast(textoNoGuardado(e,'No se quitó: ','la incidencia'),'err');}finally{window._INCQUITANDO=false;}
}
async function saveIncidencias(){
  if(!window.PLATINUM_CALENDARIO){toast("Actualiza la plataforma para abrir el calendario unificado.","err");return;}
  return window.PLATINUM_CALENDARIO.elegir();
}

/* ---------- v29: CALENDARIO DE RETENCIONES (petición de contabilidad) ----------
   Registro semanal de TODO lo que se le retiene a cada trabajador y por qué:
   descuentos fijos (Infonavit/Fonacot/préstamos) con su estado de esa semana
   (NORMAL / ⏸ PAUSADO / ×2 DOBLE, que salen de las excepciones semanales ya
   existentes) + incidencias de la semana (faltas, daños, etc.). Se alimenta de
   las MISMAS tablas que usa la proyección — no hay doble captura ni datos
   duplicados: lo que ves aquí es exactamente lo que va a descontar la
   proyección de ese periodo. Semanales y quincenales se ven por separado (una
   quincena no se repite en dos semanas) y una nómina ya autorizada se muestra
   con su fotografía, no con los créditos ni el estatus de hoy. */
function retFilasDe(semStr,periodicidad){
  const filas=[],sinServicio=new Map();
  DESC.filter(d=>d.activo).forEach(d=>{
    const w=WORKERS.find(x=>x.id===d.trabajador_id);
    if(!w||periodicidad&&periodoPago(w)!==periodicidad)return;
    // Alta, baja y reingreso se comparan con las fechas del periodo de pago del trabajador, no con la semana del mismo número.
    const [d1,d2]=rangoRetencion(w,semStr);
    const dc=periodoPropioDe(w,semStr)?rangoRetencion({...w,id:null},semStr)[0]:d1; // «sin servicio» se guarda con la semana del centro
    if(!sinServicio.has(dc))sinServicio.set(dc,asSinServicioSemana(dc));
    if(!asVigenteSemana(w,d1,d2)||sinServicio.get(dc).has(w.id))return;
    // Misma regla que la proyección: una baja posterior al periodo sí entra; la del periodo va a finiquito.
    const enNomina=w.estatus==='ACTIVO'||w.estatus==='BAJA'&&w.fecha_baja>d2;
    // el monto se lleva al periodo del trabajador: el mismo crédito retiene
    // el doble en una quincena de oficina que en una semana de obra.
    const P=perDe(w);
    if(d.recurrente){
      // el fijo cuenta desde la semana en que se capturó (si el registro trae fecha)
      if(!descuentoVigenteSemana(d,semStr,w))return;
      const ev=retencionAplicadaPeriodo(d,w,semStr,P);
      filas.push({w,d,origen:'FIJO',estado:ev.estado,monto:ev.monto,extra:ev.extra,periodo:P.cve,enNomina});
    }else if(descuentoCorrespondePeriodo(d,w,semStr)){
      // una incidencia (faltas de ESA semana/quincena) ya viene calculada
      // con el motor del periodo correcto: no se vuelve a prorratear.
      filas.push({w,d,origen:'INCIDENCIA',estado:'—',monto:Number(d.monto)||0,periodo:P.cve,enNomina});
    }
  });
  filas.sort((a,b)=>((a.w.no_trab||9e9)-(b.w.no_trab||9e9))||(a.origen>b.origen?1:-1));
  return filas;
}
/* Periodos del calendario de retenciones, del más antiguo al más reciente. */
function crLista(){
  const P=window.PLATINUM_PERIODOS;
  if(P?.estricto(OBRA))return P.opciones(OBRA).slice().reverse().map(p=>({semana:Number(p.semana),desde:p.desde,hasta:p.hasta,rotulo:P.rotulo(p),periodicidad:p.periodicidad,periodo_id:p.periodo_id}));
  const periodicidad=$('cr-periodo')?.value==='QUINCENAL'?'QUINCENAL':'SEMANAL';
  return retPeriodos(OBRA,periodicidad,today(),60,8).map(p=>({...p,periodicidad}));
}
function crOpciones(){
  const lista=crLista(),actual=retPeriodoActual(lista);
  return lista.slice().reverse().map(p=>`<option value="${p.semana}" ${p===actual?'selected':''}>${esc(p.rotulo)} · ${retFechas(p)}${p===actual?' · periodo de hoy':''}</option>`).join('');
}
function crPeriodicidad(){$('cr-sem').innerHTML=crOpciones();renderCalRet();}
function openCalendarioRet(){
  const doc=!!window.PLATINUM_PERIODOS?.estricto(OBRA),activos=WORKERS.filter(w=>w.estatus==='ACTIVO'),quincenales=WORKERS.some(w=>periodoPago(w)==='QUINCENAL');
  modal(`
    <div class="m-head"><h2>📅 Calendario de retenciones · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px">Registro por periodo de pago de <b>cuánto se le retiene a cada trabajador y por qué</b>. Sale de los mismos descuentos fijos e incidencias que usa la proyección; si la nómina ya está autorizada, se muestra lo que quedó en ella. Los fijos muestran su estado del periodo: <b>NORMAL</b>, <b>⏸ PAUSADO</b> (no se retiene) o <b>×2 DOBLE</b> (se compensa un periodo pausado).</p>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));align-items:end;gap:10px">
        ${doc?window.PLATINUM_PERIODOS.campo('cr',{obra:OBRA,cb:'renderCalRet'}):`${quincenales?`<div><label for="cr-periodo">Nómina</label><select id="cr-periodo" onchange="crPeriodicidad()"><option value="SEMANAL">Semanales</option><option value="QUINCENAL" ${activos.every(w=>periodoPago(w)==='QUINCENAL')?'selected':''}>Quincenales</option></select></div>`:''}<div style="grid-column:span 2"><label for="cr-sem">Periodo de pago</label><select id="cr-sem" onchange="renderCalRet()"></select></div>`}
        <div><label>Del día</label><input id="cr-d1" type="date" disabled></div>
        <div><label>Al día</label><input id="cr-d2" type="date" disabled></div>
        <div style="display:flex;gap:8px"><button class="btn" onclick="crNav(-1)" title="Periodo anterior" aria-label="Periodo anterior">‹</button>
        <button class="btn" onclick="crNav(1)" title="Periodo siguiente" aria-label="Periodo siguiente">›</button></div>
      </div>
      <div id="cr-recalc" style="margin-top:2px;margin-bottom:10px">${recalcBadge()}</div>
      <div id="cr-strip" style="margin-top:12px"></div>
      <div id="cr-body" style="margin-top:12px"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn dark" onclick="exportCalendarioRet()">⬇ Exportar registro del periodo (Excel)</button>
    </div>`,'lg');
  if(doc)window.PLATINUM_PERIODOS.montar('cr',{obra:OBRA,cb:'renderCalRet'}).catch(e=>{if($('cr-body'))$('cr-body').textContent=e.message;});
  else $('cr-sem').innerHTML=crOpciones();
  renderCalRet();
  // si todavía no se había consultado, se pinta cuando llegue
  if(RECALCINF===undefined)cargarRecalcInfonavit().then(()=>{const e=$('cr-recalc');if(e)e.innerHTML=recalcBadge();});
}
function crNav(delta){
  // Periodo anterior o siguiente de la misma lista (no aritmética de claves).
  const lst=crLista(),p=lst[lst.findIndex(p=>String(p.semana)===String($('cr-sem').value))+delta];
  if(p)crIr(p.periodo_id||p.semana);
}
/* Ir a un periodo de la tira: por su identificador en calendarios documentales, por su número en los demás. */
function crIr(ref){
  const P=window.PLATINUM_PERIODOS;
  if(P?.estricto(OBRA)){const p=P.resolver(OBRA.id,{periodo_id:ref});if(!p)return;P.aplicar('cr',p);}
  else $('cr-sem').value=String(ref);
  renderCalRet();
}
/* Nómina ya autorizada: el desglose que quedó en su fotografía. Las retenciones de hoy no la cambian. */
/* Con muchas faltas el sueldo no alcanza para todos los descuentos: se muestra lo que la proyección sí va a retener, con su mismo reparto.
   Si el sueldo de alguien no se puede calcular, sus renglones se quedan como están. */
function retLoQueAlcanza(filas,sem){
  const por=new Map(),sal=filas.slice();filas.forEach((f,n)=>{if(f.enNomina)por.set(f.w.id,[...(por.get(f.w.id)||[]),n]);});
  for(const ns of por.values()){
    ns.sort((a,b)=>DESC.indexOf(filas[a].d)-DESC.indexOf(filas[b].d)); // el orden de la proyección: decide cuál se cobra primero entre dos del mismo tipo
    const w=filas[ns[0]].w;let sueldo=0;try{sueldo=proySueldoPeriodo(w,sem).sueldo;}catch(e){}
    if(!(sueldo>0))continue;
    const items=ns.map(n=>{const {d,monto}=filas[n],tipo=String(d.tipo||'').toUpperCase();return {n,tipo,motivo:d.motivo,monto:redondearCentavos(monto),clase:['INFONAVIT','FONACOT'].includes(tipo)?'CREDITO':['FALTA','INCIDENCIA'].includes(tipo)?'INCIDENCIA':'OTRA'};});
    for(const i of proyRepartirRetenciones(proySumarRetenciones({w,sueldo,prevision:redondearCentavos(difDe(w.id,sem)),items})).items)
      if(i.no_alcanzo)sal[i.n]={...filas[i.n],monto:i.monto,solicitado:i.solicitado,no_alcanzo:i.no_alcanzo};
  }
  return sal;
}
async function crFilasAutorizadas(c,p){
  const s=(await window.PLATINUM_CIERRES.completo(c.id)).snapshot||{};
  if(!Array.isArray(s.modelo?.filas))throw Error(`La fotografía de esa nómina no trae el desglose por persona. Total retenido registrado: $${money(c.total_retenciones)}.`);
  return s.modelo.filas.filter(f=>!f.fin&&periodoPago(f.w)===p.periodicidad).flatMap(f=>(f.items||[]).map(i=>{const incidencia=i.origen==='INCIDENCIA GUARDADA';
    return {w:f.w,d:{tipo:i.tipo,motivo:i.motivo},origen:incidencia?'INCIDENCIA':'FIJO',estado:incidencia?'—':i.estado||'NORMAL',monto:Number(i.monto)||0,...(i.no_alcanzo?{solicitado:i.solicitado,no_alcanzo:i.no_alcanzo}:{}),enNomina:true};}));
}
function renderCalRet(){
  const turno=window._CRTURNO=(window._CRTURNO||0)+1;window._CRVISTA=null;
  const lista=crLista(),i=lista.findIndex(p=>String(p.semana)===String($('cr-sem').value)),p=lista[i];
  if(!p){$('cr-strip').innerHTML='';$('cr-body').innerHTML=`<div style="color:var(--mut);padding:30px;text-align:center">${esc($('cr-per-estado')?.textContent||'Selecciona un periodo de pago.')}</div>`;return;}
  $('cr-d1').value=p.desde;$('cr-d2').value=p.hasta;
  const cierre=q=>retCierreDe({obra_id:OBRA.id,periodo_pago:q.periodicidad},q);
  // tira de los últimos 12 periodos: total retenido, clic para saltar. Los autorizados usan el total de su fotografía.
  const tramo=lista.slice(Math.max(0,i-11),i+1);
  const tot=tramo.map(q=>{const c=cierre(q);return c?Number(c.total_retenciones)||0:retLoQueAlcanza(retFilasDe('S'+q.semana,q.periodicidad),'S'+q.semana).filter(f=>f.enNomina).reduce((s,f)=>s+f.monto,0);}),maxT=Math.max(...tot,1);
  $('cr-strip').innerHTML=`<div style="display:flex;gap:4px;align-items:flex-end;height:64px">${tramo.map((q,k)=>{const cur=q===p,corto=q.rotulo==='Quincena'?q.desde.slice(8)+'/'+q.desde.slice(5,7):q.rotulo.replace(/^Semana /,'S');
    return `<div onclick="crIr('${esc(q.periodo_id||q.semana)}')" title="${esc(q.rotulo)} · ${retFechas(q)}: $${money(tot[k])}" style="flex:1;cursor:pointer;text-align:center">
      <div style="background:${cur?'var(--gold)':'var(--navy)'};opacity:${cur?1:.55};border-radius:4px 4px 0 0;height:${Math.max(4,Math.round(tot[k]/maxT*44))}px"></div>
      <div style="font-size:10px;color:${cur?'var(--navy)':'var(--mut)'};font-weight:${cur?800:400}">${esc(corto)}</div></div>`;}).join('')}</div>`;
  const c=cierre(p);
  if(!c)return renderCalRetCuerpo(p,retLoQueAlcanza(retFilasDe('S'+p.semana,p.periodicidad),'S'+p.semana),null);
  $('cr-body').innerHTML='<div style="color:var(--mut);padding:30px;text-align:center">Consultando la nómina autorizada…</div>';
  return crFilasAutorizadas(c,p).then(filas=>{if(turno===window._CRTURNO&&$('cr-body'))renderCalRetCuerpo(p,filas,c);})
    .catch(e=>{if(turno===window._CRTURNO&&$('cr-body'))$('cr-body').innerHTML=`<div class="fhint" style="padding:20px;color:var(--red)">${esc(textoError(e))}</div>`;});
}
function renderCalRetCuerpo(p,filas,cierre){
  window._CRVISTA={p,filas,cierre};
  const semN=p.semana,nombre=`${p.rotulo} · ${retFechas(p)}`;
  const fuente=cierre?`<div class="fhint" style="margin-bottom:10px;padding:8px 12px;border-left:3px solid var(--green)"><b>Según la nómina ya autorizada</b>${cierre.autorizado_en?' el '+fmtD(fechaMexico(cierre.autorizado_en)):''}. Los cambios posteriores en créditos o personal no la modifican.</div>`
    :`<div class="fhint" style="margin-bottom:10px"><b>Estimado con los datos de hoy</b>: la nómina de este periodo todavía no está autorizada en el sistema.</div>`;
  if(!filas.length){$('cr-body').innerHTML=fuente+`<div style="color:var(--mut);padding:30px;text-align:center">Sin retenciones en ${esc(nombre)}.</div>`;return;}
  const act=filas.filter(f=>f.enNomina);
  const tTot=act.reduce((s,f)=>s+f.monto,0);
  const nFij=act.filter(f=>f.origen==='FIJO').length, nPau=act.filter(f=>f.estado==='PAUSADO').length,
        nDob=act.filter(f=>f.estado==='DOBLE').length, nInc=act.filter(f=>f.origen==='INCIDENCIA').length;
  const tag=e=>e==='AJUSTADO'?'<span style="background:var(--amber-bg);color:var(--amber);border-radius:10px;padding:1px 8px;font-size:10.5px;font-weight:700">✏️ AJUSTADO</span>'
            :e==='PAUSADO'?'<span style="background:var(--amber-bg);color:var(--amber);border-radius:10px;padding:1px 8px;font-size:10.5px;font-weight:700">⏸ PAUSADO</span>'
           :e==='DOBLE'?'<span style="background:var(--red-bg);color:var(--red);border-radius:10px;padding:1px 8px;font-size:10.5px;font-weight:700">×2 DOBLE</span>'
           :e==='NORMAL'?'<span style="background:var(--green-bg);color:var(--green);border-radius:10px;padding:1px 8px;font-size:10.5px;font-weight:700">NORMAL</span>':'—';
  $('cr-body').innerHTML=fuente+`
    <div class="stats" style="margin-bottom:10px">
      <div class="stat b"><div class="n">$${money(tTot)}</div><div class="l">${cierre?'Total retenido':'Total a retener'} · ${esc(nombre)}</div></div>
      <div class="stat"><div class="n">${[...new Set(act.map(f=>f.w.id))].length}</div><div class="l">Trabajadores con retención</div></div>
      <div class="stat g"><div class="n">${nFij-nPau-nDob}</div><div class="l">Fijos normales</div></div>
      <div class="stat a"><div class="n">${nPau}</div><div class="l">Fijos pausados ⏸</div></div>
      <div class="stat r"><div class="n">${nDob}</div><div class="l">Fijos dobles ×2</div></div>
      <div class="stat"><div class="n">${nInc}</div><div class="l">Incidencias</div></div>
    </div>
    <div class="imp-row head" style="grid-template-columns:.5fr 2fr .9fr .8fr .8fr .7fr 2fr .6fr"><span>No.</span><span>Trabajador</span><span>Tipo</span><span>Origen</span><span>Estado</span><span>Monto</span><span>Motivo</span><span></span></div>
    <div style="max-height:330px;overflow:auto">
    ${filas.map(f=>`<div class="imp-row" style="grid-template-columns:.5fr 2fr .9fr .8fr .8fr .7fr 2fr .6fr;${f.enNomina?'':'opacity:.55'}">
      <span>${f.w.no_trab??''}</span>
      <span><b>${esc(fullName(f.w))}</b>${f.enNomina?'':` <span style="color:var(--red);font-size:10.5px">(${f.w.estatus==='BAJA'?'baja del '+fmtD(f.w.fecha_baja)+' — va en su finiquito':esc(f.w.estatus)+' — no entra en esta nómina'})</span>`}<br><span style="color:var(--mut);font-size:11px">${esc(f.w.contratista||'')}</span></span>
      <span>${esc(f.d.tipo)}</span>
      <span>${f.origen==='FIJO'?'🔁 Fijo':'📉 Incidencia'}</span>
      <span>${tag(f.estado)}</span>
      <span style="font-weight:700;${f.monto===0?'color:var(--mut)':''}">$${money(f.monto)}</span>
      <span style="font-size:11.5px">${esc(movMotivo(f.d)||f.d.tipo)}${f.extra?` · <b>+${money(f.extra)} por días previos</b>`:''}${f.no_alcanzo?` · <b style="color:var(--red)">no alcanza el sueldo: faltan $${money(f.no_alcanzo)} de $${money(f.solicitado)}</b>`:''}</span>
      <span>${f.origen==='FIJO'&&!cierre&&puedeEditarTrabajador()?`<button class="btn" style="padding:2px 8px;font-size:10.5px" onclick="openAjusteRetencion('${f.d.id}',${semN})">✏️ Ajustar</button>`:''}</span>
    </div>`).join('')}
    </div>`;
}
function exportCalendarioRet(){
  if(!window._CRVISTA){toast('Espera a que termine de cargar el periodo.','err');return;}
  const {p,filas,cierre}=window._CRVISTA,titulo=`${p.rotulo.toUpperCase()} (${fmtD(p.desde)} – ${fmtD(p.hasta)})`;
  if(!filas.length){toast('No hay retenciones en ese periodo.','err');return;}
  const rows=[],styles=[];
  rows.push([`REGISTRO DE RETENCIONES — ${titulo} — ${OBRA.nombre} — ${cierre?'SEGÚN NÓMINA AUTORIZADA':'ESTIMADO'}`]); styles.push(ST.title);
  rows.push(['NO.','TRABAJADOR','CONTRATISTA','ESTATUS','TIPO','ORIGEN','ESTADO DEL PERIODO','MONTO RETENIDO','MOTIVO / NO. DE CRÉDITO']); styles.push(ST.head);
  let t=0;
  filas.forEach(f=>{
    if(f.enNomina)t+=f.monto;
    rows.push([f.w.no_trab??'',fullName(f.w),f.w.contratista||'',f.enNomina?'EN NÓMINA':f.w.estatus,f.d.tipo,f.origen,
       f.estado==='PAUSADO'?'PAUSADO (no se retiene)':f.estado==='DOBLE'?'DOBLE (compensación)':f.estado==='AJUSTADO'?'AJUSTADO':f.estado==='NORMAL'?'NORMAL':'—',
       f.monto,(movMotivo(f.d)||f.d.tipo)+(f.extra?` · DÍAS ADICIONALES $${money(f.extra)}`:'')+(f.no_alcanzo?` · NO ALCANZA EL SUELDO: FALTAN $${money(f.no_alcanzo)} DE $${money(f.solicitado)}`:'')]);
    styles.push([ST.cellC,ST.cell,ST.cell,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.money,ST.cell]);
  });
  rows.push(['TOTAL A RETENER (SÓLO EN NÓMINA)','','','','','','',t,'']);
  styles.push([ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.totalMoney,ST.total]);
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,buildSheet(rows,styles,[7,34,16,11,12,12,20,14,42],[{s:{r:0,c:0},e:{r:0,c:8}}],[{hpt:26},{hpt:24}]),`RETENCIONES ${p.desde}`);
  dl(wb,`REGISTRO_RETENCIONES_${p.periodicidad==='QUINCENAL'?'QUINCENA':'SEMANA'}_${p.desde}_${p.hasta}.xlsx`);
  toast(`Registro de retenciones ${retFechas(p)} exportado.`,'ok');
}
/* hoja de desglose de retenciones para anexar a las proyecciones */
function buildRetDetalleWS(act,sem,colB){
  const ids=new Set(act.map(w=>w.id));
  const filas=retFilasDe(sem).filter(f=>ids.has(f.w.id));
  if(!filas.length)return null;
  const bVal=w=>{if(colB!=='OBRA')return w.contratista||'';const o=OBRAS.find(x=>x.id===w.obra_id);return o?o.nombre.replace(/^OBRA /,''):'';};
  const rows=[],styles=[];
  rows.push([`DESGLOSE DE RETENCIONES — SEMANA ${String(sem).replace('S','')} — A QUIÉN Y POR QUÉ`]); styles.push(ST.title);
  rows.push(['NO.','TRABAJADOR',colB==='OBRA'?'OBRA':'CONTRATISTA','TIPO','ORIGEN','ESTADO DE LA SEMANA','MONTO RETENIDO','MOTIVO / NO. DE CRÉDITO']); styles.push(ST.head);
  let t=0;
  filas.forEach(f=>{t+=f.monto;
    rows.push([f.w.no_trab??'',fullName(f.w),bVal(f.w),f.d.tipo,f.origen,
       f.estado==='PAUSADO'?'PAUSADO (no se retiene)':f.estado==='DOBLE'?'DOBLE (compensación)':f.estado==='AJUSTADO'?'AJUSTADO':f.estado==='NORMAL'?'NORMAL':'—',
       f.monto,(movMotivo(f.d)||f.d.tipo)+(f.extra?` · DÍAS ADICIONALES $${money(f.extra)}`:'')]);
    styles.push([ST.cellC,ST.cell,ST.cell,ST.cellC,ST.cellC,ST.cellC,ST.money,ST.cell]);
  });
  rows.push(['TOTAL RETENCIONES','','','','','',t,'']);
  styles.push([ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.totalMoney,ST.total]);
  return buildSheet(rows,styles,[7,34,16,12,12,20,14,42],[{s:{r:0,c:0},e:{r:0,c:7}}],[{hpt:26},{hpt:24}]);
}

