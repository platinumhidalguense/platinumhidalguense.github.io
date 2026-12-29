/* Motor semanal independiente. La salida monetaria conserva la versión
   validada 2026-10-30.2; no contiene calendario ni cálculo quincenal.
   Una nómina semanal de otro número de días (año partido) sólo existe si el periodo del centro la tiene en
   «Parámetros de nómina»; sin parámetros, todo se calcula con siete días como siempre. */
function nominaSemanalParametros(dias,parametros){
  const d=Math.max(1,Math.round(Number(dias)||7)),esp=parametros&&Number(parametros.dias_pago)===d?parametros:null;
  if(d>7&&!(esp&&d<=13))throw Error('El periodo semanal no puede superar siete días.');
  const lab=[5,6,7].includes(Number(esp?.dias_laborables))?Number(esp.dias_laborables):6;
  return {cve:'SEMANAL',dias:d,lab,etiqueta:'semanal',fFalta:7/lab};
}
function calendarioNominaSemanal(desde,hasta,periodo){
  const a=retFecha(desde),b=retFecha(hasta),n=Math.round((b-a)/86400000)+1,x=periodo?.parametros||null;
  if(!Number.isFinite(+a)||!Number.isFinite(+b)||n<1||(x?Number(x.dias_pago)!==n||n>13:n!==7))throw Error('Calendario semanal inválido.');
  // Con parámetros manda la fecha de pago capturada: decide los valores fiscales del periodo. Sin ellos, el viernes, igual que en el servidor.
  const pago=x&&/^\d{4}-\d\d-\d\d$/.test(periodo.fecha_pago||'')?periodo.fecha_pago:retSumarDias(desde,4);
  return {motor:'SEMANAL_V1',desde,hasta,dias:n,fecha_pago:pago,...(x?{parametros:x}:{})};
}
/* Sueldo neto del periodo. La ficha guarda el neto de una semana de siete días: así se paga siempre, salvo que el periodo
   tenga parámetros propios. Entonces manda el motor con esos días (como NOI) y, si alguien capturó a mano un neto distinto
   al del motor, su diferencia se lleva en proporción a los días. El neto de la ficha pudo calcularse con los valores
   fiscales del periodo o con los de la semana anterior: si coincide con cualquiera de los dos, no hay diferencia. */
function sueldoPeriodoSemanal(w,c){
  const completo=redondearCentavos(Number(w.sal_semanal)||0),x=c?.parametros;
  if(!x||!(completo>0))return completo;
  if(c.dias===7&&x.subsidio!=='NO'&&![5,7].includes(Number(x.dias_laborables)))return completo;
  return redondearCentavos(Math.max(0,nominaSemanal(w,{faltas:0,dias:c.dias,parametros:x,fecha:c.fecha_pago}).neto+sueldoPeriodoDiferencia(w,c)));
}
/* Parte capturada a mano del sueldo de la ficha, en proporción a los días del periodo (0 = la ficha es el neto del motor). */
function sueldoPeriodoDiferencia(w,c){
  const completo=redondearCentavos(Number(w.sal_semanal)||0);if(!(completo>0))return 0;
  const difs=[c.fecha_pago,retSumarDias(c.desde,-3),retSumarDias(c.hasta,5)].map(fecha=>redondearCentavos(completo-nominaSemanal(w,{faltas:0,fecha}).neto));
  return difs.some(d=>Math.abs(d)<1)?0:redondearCentavos(difs[0]*c.dias/7);
}
/* Día que fija los valores fiscales del periodo: su fecha de pago. Sin periodo conocido se usa el día de hoy. */
function fechaFiscalSemanal(c){return c?.fecha_pago||c?.fecha||(c?.desde?retSumarDias(c.desde,4):undefined);}
function nominaSemanal(w,opts){
  if(periodoPago(w)!=='SEMANAL')throw Error('El motor semanal sólo admite periodicidad SEMANAL.');
  const o=opts||{}; const f=FISC(fechaFiscalSemanal(o)); const P=nominaSemanalParametros(o.dias,o.parametros);
  const faltas=Math.max(0,Math.min(P.dias,Math.round(Number(o.faltas)||0)));
  const incapacidadIMSS=Math.max(0,Math.min(P.dias-faltas,Math.round(Number(o.incapacidadIMSS)||0)));
  const sd=Number(w.sd)||0;
  const sbc=Math.min(Number(w.sdi)||sd*1.0493, 25*f.uma);
  
  const premioCapturado=Number(o.premios)||0;
  const premiosPag=faltas>0?0:premioCapturado;
  
  
  
  
  
  const diasPag=Math.max(0,P.dias-faltas*P.fFalta-incapacidadIMSS);
  const bruto=Math.round((sd*diasPag+premiosPag)*100)/100;
  
  
  
  
  const diasCot=P.dias-faltas-incapacidadIMSS;
  const obrDia=Math.max(0,sbc-3*f.uma)*0.0040+sbc*(0.0025+0.00375+0.00625+0.01125);
  const imssObr=Math.round(obrDia*diasPag*100)/100;
  
  const isrBrutoRaw=isrPeriodo(bruto,P.dias,true,f.fecha);
  const isrBruto=redondearCentavos(isrBrutoRaw);
  const subPct=Number(f.subsidio_pct), subTopeM=Number(f.subsidio_tope_mensual);
  const topeSem=Math.round(subTopeM/30.4*P.dias*100)/100;
  
  
  
  
  
  const subDia=Math.floor(subPct/100*f.uma*100)/100;
  const subSem=Math.round(subDia*P.dias*100)/100; 
  const subsidio=o.parametros?.subsidio!=='NO'&&bruto<=topeSem?Math.min(subSem,isrBruto):0;
  
  
  
  
  
  const isrNetoRaw=isrBrutoRaw-subsidio;
  const isr=subsidio>0&&isrBrutoRaw>subsidio
    ?(isrNetoRaw<20?redondearCentavos(isrNetoRaw):Math.floor(isrNetoRaw*100+1e-9)/100)
    :redondearCentavos(isrBruto-subsidio);
  const neto=redondearCentavos(bruto-isr-imssObr);
  return {periodo:P.cve,dias:P.dias,etiqueta:P.etiqueta,
          faltas,incapacidadIMSS,diasPag:Math.round(diasPag*10000)/10000,diasCot,sd,sbc,bruto,
          premioCapturado,premiosPag,premioAnulado:faltas>0&&premioCapturado>0,
          obrDia:Math.round(obrDia*10000)/10000,imssObr,isrBruto,subsidio,isr,neto};
}

/* Incidencias semanales: contrato financiero conservado. */
function descuentoFaltasSemanal(w,faltas,premios,dias,incapacidadIMSS,contexto){
  const fecha=fechaFiscalSemanal(contexto),parametros=contexto?.parametros;
  if(parametros)dias=contexto.dias;
  const N=nominaSemanal(w,{faltas:0,premios:premios,dias,fecha,...(parametros?{parametros}:{})});
  const F=nominaSemanal(w,{faltas:faltas,incapacidadIMSS,premios:premios,dias,fecha,...(parametros?{parametros}:{})});
  
  
  
  
  
  
  
  const salReal=(parametros?sueldoPeriodoSemanal(w,contexto):Number(w.sal_semanal))||N.neto;
  return {monto:Math.round((salReal-F.neto)*100)/100,normal:N,conFaltas:F,periodo:N.periodo,dias:N.dias,...(parametros?{sueldo:salReal}:{}),
    dBruto:Math.round((N.bruto-F.bruto)*100)/100,
    dIsr:Math.round((N.isr-F.isr)*100)/100,
    dImss:Math.round((N.imssObr-F.imssObr)*100)/100};
}
