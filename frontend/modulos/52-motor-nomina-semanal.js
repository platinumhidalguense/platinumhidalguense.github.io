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
  const x=c?.parametros,completo=sueldoSemanaCompleta(w,fechaFiscalSemanal(c));
  if(!x||!(completo>0))return completo;
  if(c.dias===7&&x.subsidio!=='NO'&&![5,7].includes(Number(x.dias_laborables)))return completo;
  return redondearCentavos(Math.max(0,nominaSemanal(w,{faltas:0,dias:c.dias,parametros:x,fecha:c.fecha_pago}).neto+sueldoPeriodoDiferencia(w,c)));
}
/* Parte capturada a mano del sueldo de la ficha, en proporción a los días del periodo (0 = la ficha es el neto del motor). */
function sueldoPeriodoDiferencia(w,c){
  const completo=redondearCentavos(Number(w.sal_semanal)||0);if(!(completo>0)||netoSeRecalcula(w,c.fecha_pago))return 0;
  const difs=[c.fecha_pago,retSumarDias(c.desde,-3),retSumarDias(c.hasta,5)].map(fecha=>redondearCentavos(completo-nominaSemanal(w,{faltas:0,fecha}).neto));
  return difs.some(d=>Math.abs(d)<1)?0:redondearCentavos(difs[0]*c.dias/7);
}
/* Neto de una semana completa que se paga en esa fecha. Desde los pagos de 2027, si el neto de la ficha lo calculó la plataforma con el
   salario diario y el SDI que hoy tiene, se vuelve a calcular con los valores de la fecha de pago: al cambiar el subsidio, la tarifa o la
   UMA no hay que tocar las fichas. Un neto que no sale de esa cuenta (pactado o capturado a mano) se paga tal cual, y la ficha no cambia. */
function sueldoSemanaCompleta(w,fecha){
  return netoSeRecalcula(w,fecha)?nominaSemanal(w,{faltas:0,fecha}).neto:redondearCentavos(Number(w.sal_semanal)||0);
}
function netoSeRecalcula(w,fecha){
  const neto=redondearCentavos(Number(w?.sal_semanal)||0);
  if(!(neto>0)||!(Number(w.sd)>0)||String(fecha||'')<'2027-01-01'||periodoPago(w)!=='SEMANAL')return false;
  const igual=f=>Math.abs(nominaSemanal(w,{faltas:0,fecha:f}).neto-neto)<1;
  // El neto pudo guardarse con los valores de esa fecha, los de hoy (una nómina anterior aún abierta) o cualquiera ya vencido; también
  // cuando ya regía un valor que se capturó después (la tarifa de enero suele publicarse al cierre del año).
  const hoy=FISC().fecha,dias=[...new Set([fecha,hoy,...vigenciasVencidasNeto(fecha>hoy?fecha:hoy)])];
  return dias.some(igual)||dias.some(f=>clavesDelNeto().some(k=>sinValorFiscal(k,f,()=>igual(f))));
}
/* Día que fija los valores fiscales del periodo: su fecha de pago. Sin periodo conocido se usa el día de hoy. */
function fechaFiscalSemanal(c){return c?.fecha_pago||c?.fecha||(c?.desde?retSumarDias(c.desde,4):undefined);}
/* Reglas propias de un centro en NOI, guardadas con los motores de nómina. dias_mes: días con que NOI lleva el ingreso semanal al mes
   para la tarifa. Sin dato (casi todos los centros) son 365 ÷ 12; donde NOI está configurado con 30.4 el ISR cambia unos centavos.
   Rige para los pagos desde la fecha «desde»: las nóminas anteriores, ya pagadas, conservan su cálculo. */
function perfilNominaSemanal(w,fecha){
  const o=w?.obra_id||(typeof OBRA!=='undefined'?OBRA?.id:null),x=typeof CFGEMP==='object'?CFGEMP?.motores_nomina?.SEMANAL?.por_obra?.[o]:null,d=Number(x?.dias_mes);
  return {dias_mes:d>=30&&d<=31&&!(x.desde&&fecha&&fecha<x.desde)?d:null};
}
/* Primer pago con la cuenta exacta de NOI. Los anteriores ya se pagaron y conservan el redondeo con el que se hicieron. */
function isrSemanalExacto(fecha){return String(fecha||'')>='2026-12-28';}
/* ISR y subsidio ordinarios de un ingreso de esos días. NOI lleva el ingreso al mes, aplica la tarifa y el subsidio mensual en la misma
   proporción y redondea una sola vez, al final. Antes se redondeaban por separado el subsidio de cada día y el impuesto: en siete días de
   2026 casi siempre daba lo mismo, pero en una nómina de cuatro o diez días, o con el subsidio de 2027, salían centavos de diferencia.
   op.diasMes: centro cuyo NOI usa otro mes. op.exacta: la cuenta de NOI también en un pago anterior (lo que NOI de verdad retuvo). */
function isrOrdinarioSemanal(bruto,dias,f,op={}){
  if(op.diasMes){
    const factor=dias/op.diasMes,raw=isrTarifa(bruto,factor,true,f.fecha),sub=!op.sinSubsidio&&bruto/factor<=Number(f.subsidio_tope_mensual)?Math.min(raw,f.subsidio_mensual*factor):0;
    const isrBruto=redondearCentavos(raw),isr=redondearCentavos(raw-sub);
    return {isrBruto,subsidio:redondearCentavos(isrBruto-isr),isr};
  }
  if(op.exacta||isrSemanalExacto(f.fecha)){
    const factor=factorISR(dias),base=bruto/factor,t=f.tarifa.filter(x=>base>=x[0]).at(-1);
    // El excedente se mide desde el límite superior del renglón anterior: un centavo menos que el límite inferior.
    const raw=t?(t[2]+(base-(t[0]>.01?redondearCentavos(t[0]-.01):t[0]))*t[3]/100)*factor:0;
    const sub=!op.sinSubsidio&&base<=Number(f.subsidio_tope_mensual)?Math.min(raw,f.subsidio_mensual*factor):0;
    const subsidio=redondearCentavos(sub),isr=redondearCentavos(raw-sub);
    return {isrBruto:redondearCentavos(isr+subsidio),subsidio,isr};
  }
  const isrBrutoRaw=isrPeriodo(bruto,dias,true,f.fecha);
  const isrBruto=redondearCentavos(isrBrutoRaw);
  const subPct=Number(f.subsidio_pct), subTopeM=Number(f.subsidio_tope_mensual);
  const topeSem=Math.round(subTopeM/30.4*dias*100)/100;
  const subDia=Math.floor(subPct/100*f.uma*100)/100;
  const subSem=Math.round(subDia*dias*100)/100;
  const subsidio=!op.sinSubsidio&&bruto<=topeSem?Math.min(subSem,isrBruto):0;
  const isrNetoRaw=isrBrutoRaw-subsidio;
  const isr=subsidio>0&&isrBrutoRaw>subsidio
    ?(isrNetoRaw<20?redondearCentavos(isrNetoRaw):Math.floor(isrNetoRaw*100+1e-9)/100)
    :redondearCentavos(isrBruto-subsidio);
  return {isrBruto,subsidio,isr};
}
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
  
  const {isrBruto,subsidio,isr}=isrOrdinarioSemanal(bruto,P.dias,f,{sinSubsidio:o.parametros?.subsidio==='NO',diasMes:perfilNominaSemanal(w,f.fecha).dias_mes});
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
  
  
  
  
  
  
  
  const ficha=Number(w.sal_semanal)||0,base=parametros?sueldoPeriodoSemanal(w,contexto):netoSeRecalcula(w,FISC(fecha).fecha)?N.neto:ficha,salReal=base||N.neto;
  return {monto:Math.round((salReal-F.neto)*100)/100,normal:N,conFaltas:F,periodo:N.periodo,dias:N.dias,...(parametros||base!==ficha?{sueldo:salReal}:{}),
    dBruto:Math.round((N.bruto-F.bruto)*100)/100,
    dIsr:Math.round((N.isr-F.isr)*100)/100,
    dImss:Math.round((N.imssObr-F.imssObr)*100)/100};
}
