/* Un activo sin sueldo registrado: se nombra en la proyección, se pregunta antes de fotografiar y en las revisiones queda por
   revisar sin detener a los demás ni darse por pagado. Código real de 10, 15, 16 y 38. */
'use strict';
const assert=require('node:assert/strict'),{modulo,partes,pagina}=require('./soporte_interfaz.cjs');
const persona=(n,sal)=>({id:'w'+n,obra_id:'o',no_trab:n,nombre:'PERSONA '+n,estatus:'ACTIVO',fecha_alta:'2026-04-01',periodo_pago:'SEMANAL',sal_semanal:sal,contratista:'C'});
const pago=(n,importe,q={})=>({id:'p'+n,trabajador_id:'w'+n,semana:'S39',importe,medio:'TRANSFERENCIA',estado:'EXITOSO',...q});
function caja(extra={}){
 const c=pagina('',{OBRA:{id:'o',nombre:'CENTRO FICTICIO'},WORKERS:[],CHEQUES:[],PAGOS:[],CIERRES:[],CTRLNOI:[],FINTRANS:[],DESC:[],DIFS:[],avisos:[],esc:x=>String(x??''),money:x=>Number(x).toFixed(2),fullName:w=>w.nombre,
  redondearCentavos:x=>Math.round(Number(x)*100)/100,normSem:s=>String(s??'').replace(/\D/g,''),textoError:e=>e.message,today:()=>'2026-12-28',semRange:()=>['2026-12-21','2026-12-27'],semanaValida:n=>n>0,
  metodoPagoPredeterminado:()=>'TRANSFERENCIA',asSinServicioSemana:()=>new Set(),asVigenteSemana:()=>true,difDe:()=>0,perDe:()=>({cve:'SEMANAL',dias:7}),periodoPago:()=>'SEMANAL',sueldoDelPeriodo:w=>Number(w.sal_semanal)||0,proySueldoPeriodo:w=>({sueldo:Number(w.sal_semanal)||0}),retencionesFueraDeCalendario:()=>[],incAuditarCalculoGuardado:()=>null,retencionesDePeriodo:()=>({total:0}),descuentosDe:()=>[],
  esVip:()=>false,puedeEditarTrabajador:()=>true,centroSoloQuincenal:()=>false,...extra});
 c.$=id=>c.document.getElementById(id);c.toast=(m,t)=>c.avisos.push([m,t]);c.modal=h=>{c.$('modals').innerHTML=h;};c.closeModal=()=>{};
 return c;
}
const BANCA=['_semRango','ctrlSincronizarChequesCierre','finTransDe','ctrlCierreDeSemana','ctrlEsperadosPagoSemana','conciliaSemanaDatos','nominaEsperada','conciliarSemana','concFila'];
(async()=>{
 // 1. Proyección: dice quién no tiene sueldo; con todos completos no dice nada.
 {const c=caja();c.usar(partes('10',['proySinSueldo','proyNombresSinSueldo','proyVistaSinSueldo','proyConfirmaSinSueldo']));
  const v=c.proyVistaSinSueldo([persona(1,1000),persona(2,null),persona(3,0)]);assert.match(v,/role="alert"/);assert.match(v,/Sin sueldo registrado: #2 PERSONA 2, #3 PERSONA 3/);assert(!v.includes('#1 '));assert.equal(c.proyVistaSinSueldo([persona(1,1000)]),'');
  assert(/innerHTML=sinSueldo\+/.test(partes('10',['pyPreview'])),'el aviso encabeza la vista previa');
  // 2. Fotografía: decir que no la detiene sin guardar; decir que sí continúa; sin faltantes no pregunta.
  for(const [act,respuesta,guardar,espera,preguntas] of [[[persona(2,null)],false,true,/No se tomó la fotografía/,1],[[persona(2,null)],true,true,/SIGUE/,1],[[persona(1,1000)],false,true,/SIGUE/,0],[[persona(2,null)],false,false,/SIGUE/,0]]){
   Object.assign(c,{respuesta,preguntas:[],pyDatosFrescos:async()=>true,today:()=>'2026-12-22',pyCandidatos:()=>({act,fins:[]}),proyLeerFiniquitos:async()=>{throw Error('SIGUE');},PLATINUM_FLOWS:{call:async()=>({})}});c.confirm=t=>{c.preguntas.push(t);return c.respuesta;};
   c.usar(partes('13',['difConfirmaDias'])+partes('38',['proySnapshotIntegrado']));c.difDesfasado=()=>null;await assert.rejects(c.proySnapshotIntegrado(39,'SEMANAL',{guardar}),espera);assert.equal(c.preguntas.length,preguntas);if(preguntas)assert.match(c.preguntas[0],/#2 PERSONA 2[\s\S]*\$0\.00/);}
  // Un diferencial guardado con otros días también se pregunta antes de fotografiar; al consultar o comparar, no.
  c.difDesfasado=(w,sem)=>w.id==='w1'&&sem==='S39'?525:null;c.difDe=()=>300;c.pyCandidatos=()=>({act:[persona(1,1000),persona(2,900)],fins:[]});
  for(const [respuesta,op,espera,preguntas] of [[false,{guardar:true},/No se tomó la fotografía\. Corrige los diferenciales/,1],[true,{guardar:true},/SIGUE/,1],[false,{},/SIGUE/,0],[false,{guardar:true,solo:['w1']},/SIGUE/,0]]){
   Object.assign(c,{respuesta,preguntas:[]});await assert.rejects(c.proySnapshotIntegrado(39,'SEMANAL',op),espera);assert.equal(c.preguntas.length,preguntas);if(preguntas)assert.match(c.preguntas[0],/1 diferencial se guardó con otros días de pago: #1\.[\s\S]*\$300\.00[\s\S]*\$525\.00/);}}
 // 3. Revisión de la semana: los demás se siguen viendo y quien no tiene sueldo nunca queda cubierto, aunque ya haya cobrado.
 {const c=caja();c.usar(partes('15',[...BANCA,'nominaEsperadaPersona']));c.WORKERS=[persona(1,1000),persona(2,null),persona(3,1500),persona(4,0)];
  c.PAGOS=[pago(1,1000),pago(2,900)];await c.conciliarSemana('S39');const de=n=>c._CONC.filas.find(f=>f.w.id==='w'+n);
  assert.deepEqual([1,2,3,4].map(n=>de(n).estado),['OK','DATOS POR REVISAR','SIN PAGO','SIN PAGO']);assert.match(de(4).motivo,/No tiene sueldo/);assert.equal(de(2).esperado,null);assert.match(de(2).motivo,/No tiene sueldo registrado en su ficha.*transferencia registrada/);
  assert(c._CONC.acciones.includes(de(2)));assert.match(c.$('modals').innerHTML,/DATOS POR REVISAR/);assert.match(c.$('modals').innerHTML,/Abrir su ficha/);assert.equal(c.avisos.length,0);
  c.PAGOS=[pago(1,1000)];assert.match(c.conciliaSemanaDatos('S39').find(f=>f.w.id==='w2').motivo,/No tiene sueldo registrado[\s\S]*no aparece/);
  // Fotografiado en $0.00 por falta de sueldo: tampoco es «no hay pago por hacer».
  const items=[{trabajador_id:'w1',tipo:'NOMINA',monto:0},{trabajador_id:'w2',tipo:'NOMINA',monto:0}];c.CIERRES=[{id:'c',semana:39,estado:'AUTORIZADO',resumen:{trabajadores:['w1','w2'],numeros:[]}}];c.PLATINUM_CIERRES={itemsDe:()=>({items}),asegurarSemana:async()=>true};c.PAGOS=[];
  assert.deepEqual([...c.conciliaSemanaDatos('S39').map(f=>f.estado)],['OK','DATOS POR REVISAR']);
  // Una semana sin personas no se anuncia como «todos cubiertos».
  c.WORKERS=[];c.CIERRES=[];await c.conciliarSemana('S39');assert.match(c.$('modals').innerHTML,/No hay personas por revisar/);assert(!/Todos cubiertos/i.test(c.$('modals').innerHTML));}
 // 4. Control de pagos: sin sueldo no puede salir «CUADRADO».
 assert(/flags=o\.revisar\?\['DATOS POR REVISAR'\]/.test(modulo('16')));
 console.log('OK activos sin sueldo: proyección, fotografía y revisiones');
})().catch(e=>{console.error(e);process.exit(1);});
