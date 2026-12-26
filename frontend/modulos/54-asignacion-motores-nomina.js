/* Asignación común: selecciona motor, nunca comparte sus fórmulas de nómina.
   INFONAVIT/FONACOT siguen usando el servicio común de retenciones. */
function motorNominaDe(w){return periodoPago(w)==='QUINCENAL'?'QUINCENAL_V1':'SEMANAL_V1';}
function motorNominaConfiguracion(w){
  return periodoPago(w)==='QUINCENAL'?perfilNominaQuincenal(w):{codigo:'SEMANAL_V1',dias:7,factor_falta:7/6};
}
function contextoIncidenciaNomina(w,sem,periodo){
  // Semanal: la fecha de pago del periodo decide los valores fiscales (una semana de 2026 se recalcula siempre con 2026).
  if(periodoPago(w)!=='QUINCENAL'){let c=periodo?.desde?{desde:periodo.desde}:null;if(!c)try{c=calendarioNominaDe(w,sem);}catch(e){}
    return {semana:sem,dias:7,motor:'SEMANAL_V1',...(fechaFiscalSemanal(c)?{fecha_pago:fechaFiscalSemanal(c)}:{})};}
  const p=periodo?.desde&&periodo?.hasta?periodo:calendarioNominaDe(w,sem);
  return {...p,semana:sem,dias:Math.round((retFecha(p.hasta)-retFecha(p.desde))/86400000)+1,motor:'QUINCENAL_V1'};
}
function calendarioNominaDe(w,sem){
  const o=(typeof OBRAS!=='undefined'?OBRAS:[]).find(o=>o.id===w.obra_id)||(typeof OBRA!=='undefined'?OBRA:null);
  const central=typeof window!=='undefined'&&window.PLATINUM_PERIODOS?.de(o,{semana:parseInt(String(sem||'').replace(/\D/g,'')),periodicidad:periodoPago(w)});if(central){const p=central;return periodoPago(w)==='QUINCENAL'?calendarioNominaQuincenal(p.desde,p.hasta):calendarioNominaSemanal(p.desde,p.hasta);}
  const n=parseInt(String(sem||'').replace(/\D/g,''))||isoWeek();
  // Trabajador semanal de otro centro: su número de semana se cuenta desde el inicio de SU centro, no del que está abierto.
  const ajeno=o&&typeof OBRA!=='undefined'&&OBRA&&OBRA.id!==o.id&&periodoPago(w)!=='QUINCENAL'&&!(typeof window!=='undefined'&&window.PLATINUM_PERIODOS?.estricto(o));
  const inicio=ajeno?retSumarDias(semanaBaseObra(o),(n-1)*7):'',rango=ajeno?[inicio,retSumarDias(inicio,6)]:semRange(n);
  return periodoPago(w)==='QUINCENAL'?calendarioNominaQuincenal(...rango):calendarioNominaSemanal(...rango);
}
function sueldoNetoPeriodo(sd,sdi,trabajador){
  const w={...trabajador,sd:Number(sd)||0,sdi:Number(sdi)||Number(sdiInicialSugerido(sd))};
  const n=nominaPeriodo(w,{faltas:0});
  return {neto:n.neto,isr:n.isr,imss:n.imssObr,sub:n.subsidio,bruto:n.bruto,periodo:n.periodo,motor:motorNominaDe(w)};
}
function trabajadorNominaFormulario(){
  const id=$('worker-form-body')?.dataset?.workerId,anterior=(typeof WORKERS!=='undefined'?WORKERS:[]).find(w=>w.id===id)||{};
  return {...anterior,obra_id:anterior.obra_id||(typeof OBRA!=='undefined'?OBRA?.id:null),periodo_pago:$('f-periodo_pago')?.value||anterior.periodo_pago||'SEMANAL'};
}
function nominaFormularioPeriodo(){
  const w=trabajadorNominaFormulario(),out=$('h-puesto');
  if(out)out.textContent=`Motor ${periodoPago(w).toLowerCase()} seleccionado. El salario capturado conserva su importe; revisa que corresponda al periodo elegido.`;
}
