/* Asignación común: selecciona motor, nunca comparte sus fórmulas de nómina.
   INFONAVIT/FONACOT siguen usando el servicio común de retenciones. */
function motorNominaDe(w){return periodoPago(w)==='QUINCENAL'?'QUINCENAL_V1':'SEMANAL_V1';}
function motorNominaConfiguracion(w){
  return periodoPago(w)==='QUINCENAL'?perfilNominaQuincenal(w):{codigo:'SEMANAL_V1',dias:7,factor_falta:7/6};
}
/* Periodo propio de esa persona en «Parámetros de nómina» (a unos se les parte la semana y a otros no), por sus fechas o por el número de
   la semana. Si le piden las fechas del centro, responde con las suyas: es la misma nómina. null = lleva las del centro. */
function periodoPropioDe(w,sem,periodo){
  if(!w?.id||periodoPago(w)==='QUINCENAL')return null;
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null,o=w.obra_id||(typeof OBRA!=='undefined'?OBRA?.id:null);if(!P?.propio||!o)return null;
  if(periodo?.desde&&periodo?.hasta){const q=P.propio(o,w.id,{desde:periodo.desde,hasta:periodo.hasta});if(q)return q;}
  const n=parseInt(String(sem??'').replace(/\D/g,''));
  return n>0?P.propio(o,w.id,{semana:n}):null;
}
/* Número de semana al que pertenece una fecha para esa persona: por sus días propios o por el calendario de su centro. A quien es semanal se
   le busca en el calendario semanal: un centro puede tener además quincenas en las mismas fechas. */
function semanaNominaDe(w,fecha){
  const o=(typeof OBRAS!=='undefined'?OBRAS:[]).find(x=>x.id===w?.obra_id)||OBRA,P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null;
  const q=w?.id&&o&&periodoPago(w)!=='QUINCENAL'?P?.propio?.(o.id,w.id,{fecha}):null;
  return q?q.semana:(o&&periodoPago(w)!=='QUINCENAL'&&P?.resolver?.(o.id,{fecha,periodicidad:'SEMANAL'})?.semana)||isoWeekDe(o,new Date(fecha+'T12:00:00'));
}
/* Fechas que le tocan a cada quien en la nómina del centro que va de d1 a d2: esas mismas, o las de su periodo propio. */
function rangoPropioDe(w,d1,d2){
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null,o=w?.obra_id||(typeof OBRA!=='undefined'?OBRA?.id:null);
  if(!d1||!d2||!P?.personas?.(o).length||periodoPago(w)==='QUINCENAL')return [d1,d2];
  const centro=(typeof OBRAS!=='undefined'?OBRAS:[]).find(x=>x.id===o)||(typeof OBRA!=='undefined'&&OBRA?.id===o?OBRA:null);
  const n=P.porRango(o,d1,d2,'SEMANAL')?.semana||(centro&&retSumarDias(d1,6)===d2?isoWeekDe(centro,new Date(d1+'T12:00')):0),q=n?P.propio(o,w.id,{semana:n}):null;
  return q?[q.desde,q.hasta]:[d1,d2];
}
function contextoIncidenciaNomina(w,sem,periodo){
  // Semanal: la fecha de pago del periodo decide los valores fiscales (una semana de 2026 se recalcula siempre con 2026).
  if(periodoPago(w)!=='QUINCENAL'){const suyo=periodoPropioDe(w,sem,periodo);if(suyo)periodo={desde:suyo.desde,hasta:suyo.hasta};
    let c=periodo?.desde?{desde:periodo.desde,hasta:periodo.hasta}:null;if(!c)try{c=calendarioNominaDe(w,sem);}catch(e){}
    const x=periodo?.desde?calendarioConParametros(w,sem,periodo):c?.parametros?c:null;
    if(x)return {semana:sem,dias:x.dias,motor:'SEMANAL_V1',fecha_pago:x.fecha_pago,desde:x.desde,hasta:x.hasta,parametros:x.parametros};
    contextoSemanalExacto(w,{semana:sem,desde:periodo?.desde,hasta:periodo?.hasta}); // se detiene si esas fechas no son siete días
    return {semana:sem,dias:7,motor:'SEMANAL_V1',...(fechaFiscalSemanal(c)?{fecha_pago:fechaFiscalSemanal(c)}:{}),...(c?.desde&&c?.hasta?{desde:c.desde,hasta:c.hasta}:{})};}
  const p=periodo?.desde&&periodo?.hasta?periodo:calendarioNominaDe(w,sem);
  return {...p,semana:sem,dias:Math.round((retFecha(p.hasta)-retFecha(p.desde))/86400000)+1,motor:'QUINCENAL_V1'};
}
/* Periodo semanal con «Parámetros de nómina» (días distintos de siete, otra fecha de pago…): por sus fechas exactas si se
   conocen, o por su número de semana. null = semana normal de siete días. */
function calendarioConParametros(w,sem,periodo){
  if(periodoPago(w)==='QUINCENAL')return null;
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null,o=w.obra_id||(typeof OBRA!=='undefined'?OBRA?.id:null);
  if(!P||!o)return null;
  const suyo=periodoPropioDe(w,sem,periodo);if(suyo)return suyo.parametros?calendarioNominaSemanal(suyo.desde,suyo.hasta,suyo):null;
  let p=null;
  if(periodo?.desde&&periodo?.hasta)p=P.porRango?.(o,periodo.desde,periodo.hasta,'SEMANAL');
  else if(sem!=null)p=P.resolver?.(o,{semana:parseInt(String(sem).replace(/\D/g,'')),periodicidad:'SEMANAL'});
  return p?.parametros?calendarioNominaSemanal(p.desde,p.hasta,p):null;
}
/* Días y reglas del periodo que corresponde a un número de semana; sin parámetros es la semana o quincena de siempre. */
function perDePeriodo(w,sem){
  const c=calendarioConParametros(w,sem);
  return c?{...PERIODOS.SEMANAL,...nominaSemanalParametros(c.dias,c.parametros),calendario:c,parametros:c.parametros}:perDe(w);
}
/* Calendario semanal por sus fechas: con parámetros si el centro los tiene para esos días; si no, siete días exactos. */
function calendarioSemanalFechas(obraId,desde,hasta){
  return calendarioConParametros({obra_id:obraId,periodo_pago:'SEMANAL'},null,{desde,hasta})||calendarioNominaSemanal(desde,hasta);
}
/* Sueldo que corresponde al periodo: el neto de la ficha (al día con los valores de su fecha de pago, si lo calculó la plataforma), o el
   de sus días si el periodo tiene parámetros. */
function sueldoDelPeriodo(w,sem){
  if(periodoPago(w)==='QUINCENAL')return redondearCentavos(Number(w.sal_semanal)||0);
  return sueldoPeriodoSemanal(w,calendarioConParametros(w,sem)||(sem==null?null:{fecha_pago:calendarioNominaDe(w,sem).fecha_pago}));
}
/* Contexto de una incidencia capturada por fechas. Nunca calcula siete días para un periodo que tiene otros. */
function contextoSemanalExacto(w,contexto){
  if(!contexto||contexto.parametros||!contexto.desde||!contexto.hasta)return contexto;
  const suyo=periodoPropioDe(w,contexto.semana,contexto);if(suyo)contexto={...contexto,desde:suyo.desde,hasta:suyo.hasta};
  const c=calendarioConParametros(w,contexto.semana,contexto);if(c)return {...contexto,dias:c.dias,fecha_pago:c.fecha_pago,parametros:c.parametros};
  const n=Math.round((retFecha(contexto.hasta)-retFecha(contexto.desde))/86400000)+1;
  if(n!==7)throw Error(`La nómina del ${contexto.desde.split('-').reverse().join('/')} al ${contexto.hasta.split('-').reverse().join('/')} es de ${n} días y sus parámetros no están cargados. Recarga la plataforma y vuelve a intentar.`);
  return contexto;
}
/* Quien entró o reingresó a medio periodo: la proyección ya le paga sólo desde su ingreso (proySueldoPeriodo). Sus faltas se valúan sobre
   ese sueldo, no sobre la semana completa; así, si falta todos sus días, su nómina queda en cero. El motor semanal no cambia. */
function descuentoFaltasDesdeIngreso(w,faltas,premios,dias,incapacidadIMSS,c){
  const r=descuentoFaltasSemanal(w,faltas,premios,dias,incapacidadIMSS,c),ini=c?.desde&&c?.hasta?proyInicioVigencia(w,c.desde,c.hasta):'';
  if(!ini)return r;
  const previos=Math.round((retFecha(ini)-retFecha(c.desde))/86400000),V=descuentoFaltasSemanal(w,0,premios,dias,previos,c);
  const F=descuentoFaltasSemanal(w,faltas,premios,dias,(Number(incapacidadIMSS)||0)+previos,c),completo=V.sueldo??(Number(w.sal_semanal)||V.normal.neto);
  const sueldo=redondearCentavos(Math.max(0,completo-(V.normal.neto-V.conFaltas.neto))),menos=k=>redondearCentavos(F[k]-V[k]);
  return {...F,monto:redondearCentavos(sueldo-F.conFaltas.neto),sueldo,normal:V.conFaltas,dBruto:menos('dBruto'),dIsr:menos('dIsr'),dImss:menos('dImss')};
}
function calendarioNominaDe(w,sem){
  const suyo=periodoPropioDe(w,sem);if(suyo)return calendarioNominaSemanal(suyo.desde,suyo.hasta,suyo);
  const o=(typeof OBRAS!=='undefined'?OBRAS:[]).find(o=>o.id===w.obra_id)||(typeof OBRA!=='undefined'?OBRA:null);
  const central=typeof window!=='undefined'&&window.PLATINUM_PERIODOS?.de(o,{semana:parseInt(String(sem||'').replace(/\D/g,'')),periodicidad:periodoPago(w)});if(central){const p=central;return periodoPago(w)==='QUINCENAL'?calendarioNominaQuincenal(p.desde,p.hasta):calendarioNominaSemanal(p.desde,p.hasta,p);}
  const n=parseInt(String(sem||'').replace(/\D/g,''))||isoWeek();
  // Trabajador semanal de otro centro: su número de semana se cuenta desde el inicio de SU centro, no del que está abierto.
  const ajeno=o&&typeof OBRA!=='undefined'&&OBRA&&OBRA.id!==o.id&&periodoPago(w)!=='QUINCENAL'&&!(typeof window!=='undefined'&&window.PLATINUM_PERIODOS?.estricto(o));
  const inicio=ajeno?retSumarDias(semanaBaseObra(o),(n-1)*7):'',rango=ajeno?[inicio,retSumarDias(inicio,6)]:semRange(n);
  return periodoPago(w)==='QUINCENAL'?calendarioNominaQuincenal(...rango):calendarioNominaSemanal(...rango);
}
function sueldoNetoPeriodo(sd,sdi,trabajador,fecha){ // fecha: con los valores fiscales de ese día; sin ella, los de hoy
  const w={...trabajador,sd:Number(sd)||0,sdi:Number(sdi)||Number(sdiInicialSugerido(sd))};
  const n=nominaPeriodo(w,{faltas:0,...(fecha?{fecha,hasta:fecha}:{})});
  return {neto:n.neto,isr:n.isr,imss:n.imssObr,sub:n.subsidio,bruto:n.bruto,periodo:n.periodo,motor:motorNominaDe(w)};
}
/* ¿El neto registrado es el que daba el motor, con el SD y el SDI de la ficha, antes del último cambio de valores fiscales? */
function netoDeValoresAnteriores(w){
  const neto=Number(w?.sal_semanal)||0;
  return neto>0&&vigenciasAnterioresNeto(today()).some(f=>Math.abs(sueldoNetoPeriodo(w.sd,w.sdi,w,f).neto-neto)<1);
}
function trabajadorNominaFormulario(){
  const id=$('worker-form-body')?.dataset?.workerId,anterior=(typeof WORKERS!=='undefined'?WORKERS:[]).find(w=>w.id===id)||{};
  return {...anterior,obra_id:anterior.obra_id||$('f-obra_id')?.value||(typeof OBRA!=='undefined'?OBRA?.id:null),periodo_pago:$('f-periodo_pago')?.value||anterior.periodo_pago||'SEMANAL'};
}
function nominaFormularioPeriodo(){
  const w=trabajadorNominaFormulario(),out=$('h-puesto');
  if(out)out.textContent=`Motor ${periodoPago(w).toLowerCase()} seleccionado. El salario capturado conserva su importe; revisa que corresponda al periodo elegido.`;
}
