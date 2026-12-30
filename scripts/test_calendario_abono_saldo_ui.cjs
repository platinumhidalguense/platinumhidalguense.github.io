// R-7 (simulación 09/12/2026): «Revisar aplicación» de una cuota de préstamo (ABONO) mayor al saldo disponible.
// DOM/VM sintéticos, sin navegador ni red. La vista previa aplica la misma regla que GUARDAR en el servidor
// (cuota > 0 y cuota ≤ monto inicial − cuotas aplicadas = saldo − reservado de LISTAR) con el saldo vigente, antes de previsualizar.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),crypto=require('crypto'),{parseHTML}=require('linkedom'),core=require('../frontend/modulos/56-calendario-core.js');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
// Regla pura (misma que el servidor: m:=round(monto,2); m<=0 o m>total-reservado → rechazo).
const p=(saldo,reservado)=>({id:'p',saldo,reservado});
ok(core.validarAbono(p(100,0),100)===100,'igual al disponible: se acepta');
assert.throws(()=>core.validarAbono(p(100,0),130),/supera el saldo disponible, incluyendo cuotas reservadas: disponible \$100\.00 \(saldo \$100\.00 menos reservado \$0\.00\)/);n++;
assert.throws(()=>core.validarAbono(p(100,0),100.01),/supera el saldo disponible/);n++;
ok(core.validarAbono(p(100,0),100.004)===100,'redondeo a centavos como el servidor');
assert.throws(()=>core.validarAbono(p(60,10),50.01),/disponible \$50\.00/);n++;ok(core.validarAbono(p(60,10),50)===50,'saldo menos reservado');
assert.throws(()=>core.validarAbono(p(100,100),0.01),/disponible \$0\.00/);n++;
for(const m of [0,-5,NaN])assert.throws(()=>core.validarAbono(p(100,0),m),/cuota positiva/),n++;
assert.throws(()=>core.validarAbono(undefined,10),/Selecciona un préstamo/);n++;
// Interfaz real (57) con Supabase simulado.
const{window,document}=parseHTML('<html><body><section id="cal-contenido"></section><div id="m2"></div><div id="m1"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._v=v;}});
const w={id:'w7',obra_id:'o',no_trab:7,nombres:'PERSONA FICTICIA',sal_semanal:2000,sd:329,sdi:345.2247,periodo_pago:'SEMANAL'};
let prestamos=[{id:'p1',fecha:'2026-11-16',monto_inicial:100,saldo:100,reservado:0}],calls=[],writes=[];
window.PLATINUM_CALENDARIO_CORE=core;const $=s=>document.getElementById(s);
const box={window,document,crypto,USER:{id:'u'},OBRA:{id:'o'},WORKERS:[w],DESC:[],today:()=>'2026-12-02',fullName:w=>w.nombres,esc:v=>String(v??'').replaceAll('<','&lt;').replaceAll('"','&quot;'),money:x=>Number(x).toFixed(2),
 puedeEditarTrabajador:()=>true,modal2:h=>$('m2').innerHTML=h,closeModal2:()=>$('m2').innerHTML='',modal:h=>$('m1').innerHTML=h,closeModal(){},openDetail(){},openFichaIncidentes(){},toast(){},confirm:()=>true,
 FISC:()=>({sm:315.04}),retFecha:s=>new Date(s+'T12:00Z'),periodoPago:w=>w.periodo_pago||'SEMANAL',sueldoDelPeriodo:w=>Number(w.sal_semanal),proySueldoPeriodo:w=>({sueldo:Number(w.sal_semanal)}),perDe:()=>({dias:7}),descuentoFaltasNOI:()=>({monto:0}),retencionesDePeriodo:()=>({ds:[]}),retencionAplicadaPeriodo:()=>({monto:0}),retencionDiasExtra:()=>0,
 sb:{rpc:async(name,a)=>{calls.push(a.p_accion);if(a.p_accion==='LISTAR')return{data:{eventos:[],anteriores:[],certificados:[],catalogo:[],percepciones:[],prestamos:structuredClone(prestamos)}};
  if(a.p_accion==='PREVISUALIZAR')return{data:{firma:'firmada',trabajador:w,origen:{semana:36,desde:'2026-11-30',hasta:'2026-12-06'},destino:{semana:36,desde:'2026-11-30',hasta:'2026-12-06'},eventos:[],descuentos:[],retroactivo:false}};
  writes.push(a);return{data:{id:'e'}};}}};
vm.createContext(box);require('./soporte_periodo_propio.cjs')(box);box.exigeEdicion=()=>box.puedeEditarTrabajador();vm.runInContext(fs.readFileSync('frontend/modulos/121-guardado-confirmado.js','utf8')+'\n'+/async function unaVez[\s\S]*?\n}/.exec(fs.readFileSync('frontend/modulos/29-bajas-creditos-motor.js','utf8'))[0],box);// guardado con el botón ocupado
vm.runInContext(fs.readFileSync('frontend/modulos/57-calendario-trabajador.js','utf8'),box);
const tick=()=>new Promise(r=>setImmediate(r));
async function abono(monto){document.querySelector('[data-fecha="2026-12-04"]').click();await tick();$('cal-clase').value='ABONO';$('cal-clase').onchange();$('cal-prestamo').value='p1';$('cal-monto').value=String(monto);calls=[];await $('cal-revisar').onclick();}
(async()=>{
 await window.PLATINUM_CALENDARIO.montar('w7','2026-12');
 // Caso de origen: cuota 130.00 con saldo 100.00 → la revisión ya lo rechaza y no habilita «Confirmar guardado».
 await abono(130);
 ok(/El abono supera el saldo disponible, incluyendo cuotas reservadas: disponible \$100\.00/.test($('cal-error').textContent),'130 con saldo 100: la vista previa advierte: '+$('cal-error').textContent);
 ok($('cal-guardar').disabled&&!$('cal-previa').textContent&&!calls.includes('PREVISUALIZAR')&&calls[0]==='LISTAR','no hay vista previa ni guardado posible; se consultó el saldo vigente');
 await $('cal-guardar').onclick();ok(writes.length===0,'sin escritura');
 // 100.00 (igual al saldo): la revisión sigue como antes y se puede guardar.
 $('m2').innerHTML='';await abono(100);
 ok(!$('cal-error').textContent&&!$('cal-guardar').disabled&&/\$100\.00/.test($('cal-previa').textContent)&&calls.filter(x=>x==='PREVISUALIZAR').length===2,'100 con saldo 100: vista previa normal');
 if($('cal-forzar'))$('cal-forzar').checked=true; // advertencia legal 110-I existente: se confirma como antes
 await $('cal-guardar').onclick();ok(writes.length===1&&writes[0].p_accion==='GUARDAR'&&writes[0].p_datos.monto===100,'se guarda el abono válido');
 // Otra captura reservó la cuota (datos de pantalla viejos): la revisión usa el saldo vigente del servidor.
 prestamos=[{...prestamos[0],reservado:100}];$('m2').innerHTML='';await abono(0.01);
 ok(/disponible \$0\.00 \(saldo \$100\.00 menos reservado \$100\.00\)/.test($('cal-error').textContent)&&$('cal-guardar').disabled,'saldo vigente: cuota reservada por otra captura bloquea la revisión');
 // Otras clases no consultan el saldo.
 $('m2').innerHTML='';document.querySelector('[data-fecha="2026-12-04"]').click();await tick();calls=[];
 ok(!calls.includes('LISTAR'),'abrir la captura no consulta de más');
 console.log('PASS abono de préstamo: '+n+' comprobaciones; la vista previa aplica la regla del servidor (saldo − reservado vigente) y bloquea antes de guardar.');
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
