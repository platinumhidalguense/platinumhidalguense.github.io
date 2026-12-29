/* Asignación común: selecciona motor, nunca comparte sus fórmulas de nómina.
   INFONAVIT/FONACOT siguen usando el servicio común de retenciones. */
function motorNominaDe(w){return periodoPago(w)==='QUINCENAL'?'QUINCENAL_V1':'SEMANAL_V1';}
function motorNominaConfiguracion(w){
  return periodoPago(w)==='QUINCENAL'?perfilNominaQuincenal(w):{codigo:'SEMANAL_V1',dias:7,factor_falta:7/6};
}
function contextoIncidenciaNomina(w,sem,periodo){
  // Semanal: la fecha de pago del periodo decide los valores fiscales (una semana de 2026 se recalcula siempre con 2026).
  if(periodoPago(w)!=='QUINCENAL'){let c=periodo?.desde?{desde:periodo.desde}:null;if(!c)try{c=calendarioNominaDe(w,sem);}catch(e){}
    const x=periodo?.desde?calendarioConParametros(w,sem,periodo):c?.parametros?c:null;
    if(x)return {semana:sem,dias:x.dias,motor:'SEMANAL_V1',fecha_pago:x.fecha_pago,desde:x.desde,hasta:x.hasta,parametros:x.parametros};
    contextoSemanalExacto(w,{semana:sem,desde:periodo?.desde,hasta:periodo?.hasta}); // se detiene si esas fechas no son siete días
    return {semana:sem,dias:7,motor:'SEMANAL_V1',...(fechaFiscalSemanal(c)?{fecha_pago:fechaFiscalSemanal(c)}:{})};}
  const p=periodo?.desde&&periodo?.hasta?periodo:calendarioNominaDe(w,sem);
  return {...p,semana:sem,dias:Math.round((retFecha(p.hasta)-retFecha(p.desde))/86400000)+1,motor:'QUINCENAL_V1'};
}
/* Periodo semanal con «Parámetros de nómina» (días distintos de siete, otra fecha de pago…): por sus fechas exactas si se
   conocen, o por su número de semana. null = semana normal de siete días. */
function calendarioConParametros(w,sem,periodo){
  if(periodoPago(w)==='QUINCENAL')return null;
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null,o=w.obra_id||(typeof OBRA!=='undefined'?OBRA?.id:null);
  if(!P||!o)return null;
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
  const c=calendarioConParametros(w,contexto.semana,contexto);if(c)return {...contexto,dias:c.dias,fecha_pago:c.fecha_pago,parametros:c.parametros};
  const n=Math.round((retFecha(contexto.hasta)-retFecha(contexto.desde))/86400000)+1;
  if(n!==7)throw Error(`La nómina del ${contexto.desde.split('-').reverse().join('/')} al ${contexto.hasta.split('-').reverse().join('/')} es de ${n} días y sus parámetros no están cargados. Recarga la plataforma y vuelve a intentar.`);
  return contexto;
}
function calendarioNominaDe(w,sem){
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
