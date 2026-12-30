/* Calendario de la persona: si se corta la conexión al guardar, no afirma que falló ni repite el movimiento al volver a guardar;
   un préstamo igual al que ya tiene se pregunta. Código real de 29, 57, 96 y 116 con un servidor en memoria. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),{parseHTML}=require('linkedom'),core=require('../frontend/modulos/56-calendario-core.js');
const lee=f=>fs.readFileSync('frontend/modulos/'+f,'utf8');let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
async function montar(){
 const {window,document}=parseHTML('<html><body><section id="cal-contenido"></section><div id="m2"></div><div id="m1"></div></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._v=v;}});
 const w={id:'w',obra_id:'o',no_trab:1,nombres:'PERSONA FICTICIA',sal_semanal:2000,sd:329,sdi:345.2247,periodo_pago:'SEMANAL'},per={semana:32,desde:'2026-11-02',hasta:'2026-11-08'},$=s=>document.getElementById(s);
 const m={eventos:[],prestamos:[],avisos:[],preguntas:[],confirma:true,fallas:[]},ERR={message:'TypeError: Failed to fetch',code:''};
 // Servidor: la misma clave con los mismos datos no crea otro; con datos distintos se rechaza.
 const clave=(lista,j,igual,fila)=>{const ya=lista.find(x=>x.clave_idempotencia===j.clave_idempotencia);if(ya)return igual(ya)?{...ya,repetido:true}:Error('Clave de captura reutilizada con otros datos');lista.push({id:'e'+(lista.length+1),clave_idempotencia:j.clave_idempotencia,version:1,...fila});return lista.at(-1);};
 const rpc=async(name,p)=>{const j=p.p_datos,k=p.p_accion,i=m.fallas.findIndex(f=>f[0]===k&&!(f[2]>0&&f[2]-->0)),f=i<0?null:m.fallas.splice(i,1)[0];if(f?.[1]==='red')return {error:ERR};let d;
  if(name==='control_prestamo_corregir'){d={};}
  else if(k==='LISTAR')d={eventos:m.eventos,anteriores:[],certificados:[],catalogo:[{id:2,nombre:'Ausentismo',clase:'AUSENTISMO',automatismo:'FALTA'}],percepciones:[{id:'BONO',nombre:'Bono',aplica_integracion_sbc:false}],prestamos:m.prestamos};
  else if(k==='PREVISUALIZAR')d={firma:'firma',trabajador:w,origen:per,destino:per,eventos:m.eventos,descuentos:[],retroactivo:false};
  else if(k==='GUARDAR')d=clave(m.eventos,j,x=>x.monto_valor===j.monto,{fecha_aplicacion:j.fecha,clase:j.clase,monto_valor:j.monto,percepcion_id:j.percepcion_id,semana_aplicacion:32,estado:'APLICADO'});
  else if(k==='PRESTAMO')d=clave(m.prestamos,j,x=>x.monto_inicial===j.monto,{fecha:j.fecha,monto_inicial:j.monto,saldo:j.monto,reservado:0,autorizacion_referencia:j.autorizacion});
  else if(k==='ANULAR'){const e=m.eventos.find(e=>e.id===j.id);e.estado='ANULADO';d={};}
  return d instanceof Error?{error:{code:'P0001',message:d.message}}:f?.[1]==='perdida'?{error:ERR}:{data:JSON.parse(JSON.stringify(d))};};
 const box={window,document,crypto,console:{warn(){}},_uuid:()=>crypto.randomUUID(),USER:{id:'u'},OBRA:{id:'o'},WORKERS:[w],DESC:[],VAC:[],vacEsAjuste:()=>false,today:()=>'2026-11-06',fmtD:s=>String(s).slice(0,10).split('-').reverse().join('/'),fechaClara:s=>String(s).slice(0,10).split('-').reverse().join('/'),fullName:x=>x.nombres,esc:v=>String(v??''),argJs:v=>JSON.stringify(String(v)),money:x=>Number(x).toFixed(2),puedeEditarTrabajador:()=>true,exigeEdicion:()=>true,markWrite(){},
  modal2:h=>$('m2').innerHTML=h,closeModal2:()=>$('m2').innerHTML='',modal:h=>$('m1').innerHTML=h,closeModal(){},openDetail(){},toast:x=>m.avisos.push(x),confirm:t=>{m.preguntas.push(t);return m.confirma;},prompt:()=>'MOTIVO DE PRUEBA',loadObraData:async()=>{},FISC:()=>({sm:315.04}),retFecha:s=>new Date(s+'T12:00Z'),periodoPago:w=>w.periodo_pago||'SEMANAL',sueldoDelPeriodo:w=>Number(w.sal_semanal),proySueldoPeriodo:w=>({sueldo:Number(w.sal_semanal)}),perDe:()=>({dias:7}),retencionesDePeriodo:()=>({ds:[]}),retencionAplicadaPeriodo:()=>({monto:0}),textoError:e=>String(e?.message??e),sb:{rpc}};
 window.PLATINUM_CALENDARIO_CORE=core;vm.createContext(box);require('./soporte_periodo_propio.cjs')(box);vm.runInContext(lee('121-guardado-confirmado.js')+'\n'+/async function unaVez[\s\S]*?\n}/.exec(lee('29-bajas-creditos-motor.js'))[0]+'\n'+lee('57-calendario-trabajador.js'),box);
 const C=window.PLATINUM_CALENDARIO,espera=()=>new Promise(r=>setImmediate(r)),error=()=>$('cal-error').textContent,previa=()=>$('cal-previa').textContent;
 await C.montar('w','2026-11');
 return Object.assign(m,{$,box,document,error,previa,espera,vivos:()=>m.eventos.filter(e=>e.estado==='APLICADO').map(e=>e.monto_valor),
  async bono(monto){document.querySelector('[data-fecha="2026-11-06"]').click();await espera();$('cal-clase').value='PERCEPCION';$('cal-clase').onchange();$('cal-naturaleza').value='NETO_DIRECTO';$('cal-monto').value=String(monto);},
  async cambia(monto){$('cal-monto').value=String(monto);$('cal-campos').dispatchEvent(new window.Event('input'));},
  async prestamo(monto,ref='CARTA 1'){document.querySelector('[data-cal="prestamo"]').click();await espera();$('cal-prestamo-monto').value=String(monto);$('cal-autorizacion').value=ref;}});
}
(async()=>{
 // 1) Guardó, se perdió la respuesta y tampoco se pudo releer: no se sabe; al revisar otra vez se reconoce y no se repite.
 {const m=await montar();await m.bono(300);await m.$('cal-revisar').onclick();m.fallas.push(['GUARDAR','perdida'],['LISTAR','red']);await m.$('cal-guardar').onclick();ok(/no sabemos si el movimiento quedó guardado/.test(m.error()),'no afirma que falló: '+m.error());
  await m.$('cal-revisar').onclick();ok(/Ya había quedado guardado: percepción extraordinaria por \$300\.00/.test(m.avisos.at(-1)),'lo reconoce: '+m.avisos.at(-1));eq(m.vivos(),[300],'un solo movimiento');}
 // 2) Se perdió la respuesta pero sí se pudo releer: queda como guardado de una vez.
 {const m=await montar();await m.bono(300);await m.$('cal-revisar').onclick();m.fallas.push(['GUARDAR','perdida']);await m.$('cal-guardar').onclick();eq(m.vivos(),[300],'uno');eq(m.$('m2').innerHTML,'','la ventana se cierra como en un guardado normal');}
 // 3) No llegó al servidor: se dice que no se guardó y el siguiente intento entra una vez.
 {const m=await montar();await m.bono(300);await m.$('cal-revisar').onclick();m.fallas.push(['GUARDAR','red']);await m.$('cal-guardar').onclick();ok(/^No se guardó porque se cortó la conexión/.test(m.error()),m.error());await m.$('cal-revisar').onclick();await m.$('cal-guardar').onclick();eq(m.vivos(),[300],'uno');}
 // 4) Después del corte se corrige el importe: avisa que el primero sí quedó y exige confirmarlo.
 {const m=await montar();await m.bono(450);await m.$('cal-revisar').onclick();m.fallas.push(['GUARDAR','perdida'],['LISTAR','red']);await m.$('cal-guardar').onclick();await m.cambia(475);await m.$('cal-revisar').onclick();ok(/El intento anterior sí quedó guardado: .*\$450\.00/.test(m.previa()),m.previa());
  await m.$('cal-guardar').onclick();eq(m.vivos(),[450],'sin marcar la advertencia no guarda otro');}
 // 5) La misma percepción del mismo día en otra ventana.
 {const m=await montar();await m.bono(300);await m.$('cal-revisar').onclick();await m.$('cal-guardar').onclick();await m.bono(300);await m.$('cal-revisar').onclick();ok(/Ese día ya hay una captura igual/.test(m.previa()),m.previa());await m.$('cal-guardar').onclick();eq(m.vivos(),[300],'pide confirmarla');m.$('cal-forzar').checked=true;await m.$('cal-guardar').onclick();eq(m.vivos(),[300,300],'si de verdad es otra, se puede');}
 // 6) Retiro con respuesta perdida.
 {const m=await montar();await m.bono(300);await m.$('cal-revisar').onclick();await m.$('cal-guardar').onclick();for(let i=0;i<8;i++)await m.espera();m.fallas.push(['ANULAR','perdida']);const antes=m.avisos.length;m.document.querySelector('[data-cal="anular"]').click();for(let i=0;i<8;i++)await m.espera();eq(m.vivos(),[],'queda retirado');ok(!m.avisos.slice(antes).some(t=>/No se|no sabemos/.test(t)),'y no dice que falló: '+m.avisos.slice(antes));}
 // 7) Préstamo: respuesta perdida e importe corregido; no queda un segundo préstamo ni un mensaje sin salida.
 {const m=await montar();await m.prestamo(900);m.fallas.push(['PRESTAMO','perdida'],['LISTAR','red',1]);await m.$('cal-prestamo-guardar').onclick();ok(/no sabemos si el préstamo quedó guardado/.test(m.$('cal-prestamo-error').textContent),m.$('cal-prestamo-error').textContent);
  m.$('cal-prestamo-monto').value='1200';await m.$('cal-prestamo-guardar').onclick();eq(m.prestamos.map(p=>p.monto_inicial),[900],'uno');ok(/Ya quedó guardado un préstamo de \$900\.00/.test(m.$('cal-prestamo-error').textContent)&&/Corregir o cancelar/.test(m.$('cal-prestamo-error').textContent),'dice cuál quedó y cómo corregirlo');}
 // 8) Otra persona capturó el mismo préstamo con esta ventana abierta.
 {const m=await montar();await m.prestamo(500);m.prestamos.push({id:'x',clave_idempotencia:'ajena',version:1,fecha:'2026-11-06',monto_inicial:500,saldo:500,reservado:0,autorizacion_referencia:'OTRA CARTA'});m.confirma=false;await m.$('cal-prestamo-guardar').onclick();eq(m.prestamos.length,1,'se puede cancelar');ok(/Ya tiene un préstamo parecido: \$500\.00 del 06\/11\/2026/.test(m.preguntas[0]),m.preguntas[0]);
  m.confirma=true;await m.$('cal-prestamo-guardar').onclick();eq(m.prestamos.length,2,'si es otro, se registra');}
 // 8b) La misma frase sin folio no señala el mismo documento; el mismo folio sí.
 for(const [ref,veces] of [['AUTORIZADO POR ESCRITO',1],['VALE 12',2]]){const m=await montar();await m.prestamo(500,ref);m.prestamos.push({id:'x',clave_idempotencia:'ajena',version:1,fecha:'2026-10-02',monto_inicial:400,saldo:0,reservado:0,autorizacion_referencia:ref});await m.$('cal-prestamo-guardar').onclick();eq([m.preguntas.length,m.prestamos.length],[veces,2],ref+': '+m.preguntas.join(' | '));}
 // 9) Horas extra (96): el mismo cuidado al guardar y al anular.
 {const s=lee('96-jornada-extra-interfaz.js');ok(/trasCorte\(/.test(s)&&/unaVez\(/.test(s),'horas extra: relee tras un corte y ocupa el botón');}
 console.log(`PASS calendario sin movimientos repetidos: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
