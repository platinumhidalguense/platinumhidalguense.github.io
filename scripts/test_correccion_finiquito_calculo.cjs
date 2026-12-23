// Finiquito: vacaciones y prima ya ganadas, días de la última semana, prima de antigüedad y visto bueno del ajuste al neto.
// Los importes esperados están calculados a mano (desglose en cada comprobación). Personas ficticias, sin red ni base.
const assert=require('node:assert/strict'),{montar,copia}=require('./soporte_correccion_finiquito.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(copia(a),copia(b),m);n++;};
(async()=>{
 // 1) Un año cumplido hace dos días, SD 362: 12 días ganados sin gozar además de la proporción de 3 días del segundo año.
 let h=montar('ANIVERSARIO');await h.abrir('RENUNCIA VOLUNTARIA');
 eq([h.$('f-pr-dias')?.value,h.$('pr-vac-pend')?.value,h.$('pr-prima-pend')?.value,h.$('pr-despido').value],['2','12','1086.00','NO'],'propone 2 días de la semana, 12 de vacaciones, $1,086.00 de prima y finiquito ordinario');
 await h.clic('[data-bf="revisar"]');ok(/Confirma los días trabajados sin pagar/.test(h.aviso())&&!h.$('baja-btn'),'no avanza sin confirmar los días: '+h.aviso());
 h.$('pr-dias-ok').checked=true;let a=h.audit(),r=a.resultado;
 eq(r.salarios_pendientes,724,'2 × 362');eq(r.aguinaldo,5281.23,'15 × 355/365 × 362');eq(r.vacaciones,4385.65,'12 × 362 + 14 × 3/365 × 362');eq(r.prima_vacacional,1096.41,'25 %');
 eq([r.isr,a.monto_modelo],[401.95,11085.34],'ISR sobre 6,871.59 gravados y neto');
 const papel=h.box.ppfModelo(h.box.ppfEntradas(h.box.WORKERS[0],'2026-12-22',a));eq([papel.vacaciones,papel.prima,papel.d001,papel.neto_con_credito],[r.vacaciones,r.prima_vacacional,r.isr,a.monto_modelo],'el papel da lo mismo que la baja');
 // Quitar lo propuesto exige motivo.
 h.$('pr-vac-pend').value='0';h.$('pr-prima-pend').value='0';await h.clic('[data-bf="revisar"]');ok(/Escribe el motivo del cambio en las vacaciones/.test(h.aviso()),'cambiar lo propuesto pide motivo');
 h.$('pr-vac-pend').value='12';h.$('pr-prima-pend').value='1086.00';
 // Neto cambiado a mano: 1 % de 11,085.34 = 110.85.
 h.$('bf-referencia').value='NOI semana 39';h.$('pr-noi').value='11196.20';await h.clic('[data-bf="revisar"]');ok(/requiere que el administrador/.test(h.aviso())&&!h.$('baja-btn'),'110.86 de diferencia requiere al administrador');
 h.$('pr-noi').value='11196.19';await h.clic('[data-bf="revisar"]');ok(h.$('baja-btn')&&!h.$('bf-motivo-ajuste'),'110.85 de diferencia no lo requiere: '+h.aviso());
 await h.clic('[data-bf="volver"]');h.$('pr-noi').value='';await h.clic('[data-bf="revisar"]');ok(h.$('baja-btn'),'revisión: '+h.aviso());
 ok(/12 día\(s\) ganados y no gozados/.test(h.$('bf-panel').textContent)&&/2 · \$724\.00/.test(h.$('bf-panel').textContent),'la revisión enseña los días y las vacaciones');
 await h.confirmar();const p=h.confirmados[0],e=p?.calculo.entradas;ok(p,'se envía la confirmación: '+h.aviso());
 eq([e.vacaciones_pendientes,e.prima_pendiente,e.vacaciones_anteriores,e.dias_salario_propuestos,e.dias_confirmados,p.entradas_papel.vacaciones_pendientes],[12,1086,0,2,true,'12'],'el servidor recibe lo confirmado y el papel');
 // Administrador: mismo ajuste con motivo obligatorio y guardado.
 h=montar('ANIVERSARIO',{admin:true});await h.abrir('RENUNCIA VOLUNTARIA');h.$('pr-dias-ok').checked=true;h.$('bf-referencia').value='NOI semana 39';h.$('pr-noi').value='10785.34';
 await h.clic('[data-bf="revisar"]');ok(h.$('bf-motivo-ajuste'),'pide el motivo del ajuste');h.$('bf-neto-confirmado').checked=true;await h.confirmar();ok(/motivo del ajuste/.test(h.aviso())&&!h.confirmados.length,'sin motivo no se envía');
 h.$('bf-motivo-ajuste').value='Descuento de herramienta en NOI';await h.confirmar();eq([h.confirmados[0]?.motivo_ajuste,h.confirmados[0]?.calculo.ajuste_noi],['Descuento de herramienta en NOI',-300],'el motivo viaja con el ajuste');

 // 2) 17 años y 226 días, SD 369.20: 14 días del último año (26 menos 12 gozados) y prima de antigüedad por renuncia.
 h=montar('ANTIGUO',{admin:true});await h.abrir('RENUNCIA VOLUNTARIA');
 eq([h.$('pr-despido').value,h.$('pr-vac-pend').value,h.$('pr-prima-pend').value],['RENUNCIA15','14','2399.80'],'renuncia con 15 años o más preselecciona la prima de antigüedad');
 const anteriores=h.$('pr-vac-anteriores');ok(!anteriores.hidden&&/Pendientes de años anteriores según el registro: 244 días/.test(anteriores.textContent)&&/No se suman solos/.test(anteriores.textContent),'años anteriores visibles, sin sumarse');
 h.$('pr-dias-ok').checked=true;await h.clic('[data-bf="revisar"]');ok(!h.$('baja-btn'),'no avanza sin decidir los años anteriores ni validar la prima');
 a=h.audit();ok(/Decide si se pagan/.test(a.falta_confirmar||''),'dice que falta decidir: '+a.falta_confirmar);
 h.$('pr-vac-decision').value='NO_INCLUIR';h.$('pr-pago-legal').value='2026-12-22';h.$('pr-sdi-legal').value='369.2';a=h.audit();r=a.resultado;
 eq([r.vacaciones,r.prima_vacacional],[11112.41,3885.7],'14 × 369.20 + 26 × 226/365 × 369.20; prima 25 % + 2,399.80');
 eq(r.indemnizacion.prima_antiguedad,78060.01,'12 días × 369.20 × (17 + 226/365); 369.20 no rebasa dos salarios mínimos');
 // Incluir años anteriores suma sólo lo decidido y pide motivo.
 h.$('pr-vac-decision').value='INCLUIR';h.$('pr-vac-ant').value='26';a=h.audit();ok(/motivo del cambio/.test(a.falta_confirmar||''),'incluir años anteriores pide motivo');
 h.$('pr-vac-motivo').value='Se pagan por acuerdo';a=h.audit();eq(a.resultado.vacaciones,20711.61,'suma 26 × 369.20 = 9,599.20');
 h.$('pr-vac-ant').value='245';h.box.calcPrestaciones(h.w.id);ok(h.box._PR_AUDIT?.invalido!==false&&/no pueden pasar de 244/.test(h.$('pr-out').textContent),'no admite más días que los pendientes del registro');

 // 3) Tipo de separación según motivo y antigüedad.
 for(const [caso,motivo,espera]of [['ANIVERSARIO','DEFUNCION','DEFUNCION'],['ANIVERSARIO','DESPIDO JUSTIFICADO (ART. 47 LFT)','JUSTIFICADO'],['ANTIGUO','TERMINO DE CONTRATO U OBRA','NO'],['ANTIGUO','OTRO','']]){
  h=montar(caso,{admin:true});await h.abrir(motivo);eq(h.$('pr-despido').value,espera,motivo);
 }
 h=montar('ANIVERSARIO',{admin:true});await h.abrir('DEFUNCION');h.$('pr-dias-ok').checked=true;h.$('pr-pago-legal').value='2026-12-22';h.$('pr-sdi-legal').value='362';
 eq(h.audit().resultado.indemnizacion.prima_antiguedad,4379.7,'defunción con un año y 3 días: 12 × 362 × (1 + 3/365)');
 h.$('pr-despido').value='NO';await h.clic('[data-bf="revisar"]');ok(!h.$('baja-btn')&&/prima de antigüedad/i.test(h.aviso()),'omitir la prima exige explicarlo: '+h.aviso());
 console.log('PASS finiquito · cálculo: '+n+' comprobaciones (vacaciones y prima ganadas, días de la semana, prima de antigüedad, años anteriores y ajuste al neto).');
})().catch(e=>{console.error(e);process.exit(1);});
