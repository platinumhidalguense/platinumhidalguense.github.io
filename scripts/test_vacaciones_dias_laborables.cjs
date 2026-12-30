// Vacaciones y permisos en días laborables (art. 76 LFT): no cuentan el descanso semanal ni los descansos obligatorios
// del art. 74. Código real de 23 (conteo, formulario y registro) con el calendario legal real de 94.
// Caso de origen (datos ficticios): vacaciones del 31/12/2026 al 04/01/2027 contaban 4 días; son 3 (el 1/1 no cuenta).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(a,b,m);n++;};
const src=fs.readFileSync('frontend/modulos/23-vacaciones.js','utf8'),fns={};
for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body)if(nd.type==='FunctionDeclaration')fns[nd.id.name]=src.slice(nd.start,nd.end);
for(const k of ['detalleDiasVac','diasHabilesVac','vcDias','saveVac','vacDiasConFalta','vacEsAjuste'])ok(fns[k],'función '+k+' presente en 23');
const J=require('../frontend/modulos/94-jornada-extra-core.js');
function caja(conCalendario){
 const {document}=parseHTML(`<html><body><input id="vc-tipo" value="VACACIONES">
  <input id="vc-d1"><input id="vc-d2"><input id="vc-dias"><input id="vc-notas" value=""><p id="vc-detalle"></p></body></html>`);
 const inserciones=[],confirmaciones=[];
 const box={document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Intl,inserciones,confirmaciones,
  WORKERS:[{id:'w1',obra_id:'o1',fecha_alta:'2020-01-15'}],VAC:[],OBRA:{id:'o1'},USER:{email:'prueba@e2e.invalid'},
  sb:{from:()=>{const q={select:()=>q,eq:()=>q,gte:()=>q,lte:()=>q,insert:r=>{inserciones.push(r);return q;},then:(a,b)=>Promise.resolve({data:[],error:null}).then(a,b)};return q;}}};
 box.window=box;if(conCalendario)box.PLATINUM_JORNADA=J;vm.createContext(box);
 vm.runInContext(`const $=id=>document.getElementById(id);const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmtD=s=>s?String(s).slice(8,10)+'/'+String(s).slice(5,7)+'/'+String(s).slice(0,4):'';
  const iniAntig=w=>w.fecha_reingreso||w.fecha_alta,today=()=>'2026-12-23';${fs.readFileSync('frontend/modulos/121-guardado-confirmado.js','utf8')}
  function toast(){} function markWrite(){} function closeModal(){} async function loadObraData(){} function confirm(m){confirmaciones.push(m);return false;}
  function saldoVac(){return {saldo:20};} function _uuid(){return 'op-'+(++uuids);} let uuids=0;function openVacForm(){}
  ${fns.detalleDiasVac}\n${fns.diasHabilesVac}\n${fns.vcDias}\n${fns.vacEsAjuste}\n${fns.vacDiasConFalta}\n${fns.saveVac}`,box);
 return box;
}
const b=caja(true),det=(a,z,o)=>JSON.parse(vm.runInContext(`JSON.stringify(detalleDiasVac(${JSON.stringify(a)},${JSON.stringify(z)},${JSON.stringify(o||{})}))`,b));
// Caso de origen: jue 31/12/2026, vie 1/1/2027 (art. 74-I), sáb 2/1, dom 3/1, lun 4/1 → 3 días.
const r=det('2026-12-31','2027-01-04');
eq(r.dias,3,'31/12/2026–04/01/2027: 3 días laborables (no 4)');
eq(r.excluidos.map(x=>[x.fecha,x.fundamento]),[['2027-01-01','Art. 74-I LFT'],['2027-01-03','Arts. 69 y 73 LFT']],'excluye 1 de enero (art. 74-I) y el domingo');
eq(det('2026-12-23','2026-12-26').dias,3,'23–26/12/2026: el 25 de diciembre (art. 74-VIII) no cuenta');
eq(det('2026-10-31','2026-11-18').dias,15,'31/10–18/11/2026: tercer lunes de noviembre (16/11) no cuenta');
eq(det('2027-01-25','2027-02-06').excluidos.filter(x=>x.motivo.startsWith('Descanso obligatorio')).map(x=>x.fecha),['2027-02-01'],'primer lunes de febrero 2027 (01/02)');
eq(det('2027-03-08','2027-03-20').excluidos.filter(x=>x.motivo.startsWith('Descanso obligatorio')).map(x=>x.fecha),['2027-03-15'],'tercer lunes de marzo 2027 (15/03)');
eq(det('2030-09-30','2030-10-05').dias,5,'1 de octubre de 2030 (transmisión del Ejecutivo, art. 74-VII) no cuenta');
eq(det('2027-06-01','2027-06-12').dias,11,'junio 2027 sin elección federal: 12 días menos un domingo = 11');eq(det('2027-06-01','2027-06-12').excluidos.length,1,'sólo el domingo 06/06/2027 se excluye');
// Festivo en domingo: se excluye una sola vez.
const dom=det('2022-12-26','2023-01-02');eq([dom.dias,dom.excluidos.length],[7,1],'1/1/2023 en domingo: una sola exclusión');
eq(det('2026-12-07','2026-12-12').dias,6,'semana normal: lunes a sábado = 6');
eq(det('2026-12-05','2026-12-01').dias,0,'rango invertido = 0');eq(det('2026-13-01','2026-12-31').dias,0,'fecha inválida = 0');
eq(vm.runInContext("diasHabilesVac('2026-12-31','2027-01-04')",b),3,'diasHabilesVac usa la misma regla');
eq(det('2026-12-31','2027-01-04',{descanso_semanal:6}).dias,3,'descanso semanal en sábado: 31/12, 3/1 y 4/1');
// Formulario: propone 3 y explica qué días no cuentan.
const d=b.document,v=(id,x)=>{d.getElementById(id).value=x;};
v('vc-tipo','VACACIONES');v('vc-d1','2026-12-31');v('vc-d2','2027-01-04');vm.runInContext('vcDias()',b);
eq(String(d.getElementById('vc-dias').value),'3','formulario propone 3 días');
const txt=d.getElementById('vc-detalle').textContent;
ok(/3 día\(s\) laborable\(s\)/.test(txt)&&/01\/01\/2027 — Descanso obligatorio: 1 de enero \(Art\. 74-I LFT\)/.test(txt)&&/03\/01\/2027 — Descanso semanal \(domingo\)/.test(txt),'detalle visible con fundamento: '+txt);
v('vc-tipo','PERMISO CON GOCE');vm.runInContext('vcDias()',b);eq(String(d.getElementById('vc-dias').value),'3','permiso con goce: misma regla');
v('vc-tipo','INCAPACIDAD');vm.runInContext('vcDias()',b);eq(String(d.getElementById('vc-dias').value),'5','incapacidad: días naturales (IMSS)');
eq(d.getElementById('vc-detalle').textContent,'','incapacidad sin detalle de días laborables');
// Registro: capturar más días que los laborables exige confirmación; si se cancela no se guarda.
// Pago de prima vacacional: se guarda en el año de servicio que se paga, con lo que se ve en pantalla y contando los pagos de
// todos sus centros. Usa las ventanas apiladas reales de 00.
async function primas(){
 const {document}=parseHTML('<html><body><div id="modals"></div></body></html>'),altas=[],avisos=[],lecturas=[],HOY='2026-12-28',base=[],preguntas=[];let falla=false,soltar=null,folio=0;
 class Fecha extends Date{constructor(...a){a.length?super(...a):super(HOY+'T12:00');}}
 const box={document,console,Date:Fecha,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,parseFloat,parseInt,avisos,WORKERS:[{id:'w1',obra_id:'o1',fecha_alta:'2024-12-23',sd:400,estatus:'ACTIVO'},{id:'w2',obra_id:'o1',fecha_alta:'2020-06-01',sd:400},{id:'w3',obra_id:'o1',fecha_alta:'2025-12-20',sd:400}],VAC:[],PRIMAS:[],OBRA:{id:'o1'},USER:{email:'prueba@e2e.invalid'},
  sb:{from:t=>({insert:r=>{altas.push([t,r]);base.push({activo:true,...r});const p=Promise.resolve({data:[r],error:null});p.select=()=>p;return p;},update:c=>{const f=[],q={eq:(k,x)=>{f.push([k,x]);return q;},select:async()=>{const van=base.filter(x=>f.every(([k,y])=>(k==='activo'?x.activo!==false:x[k])===y));van.forEach(x=>Object.assign(x,c));return {data:van,error:null};}};return q;}})},confirm:m=>{preguntas.push(m);return true;},prompt:()=>'capturado por error',preguntas:[],
  puedeEditarTrabajador:()=>true,setTimeout:()=>0,_uuid:()=>'op-'+(++folio),guardadoSinConfirmar:async q=>{const r=await q.select('id');return r.data.length?'':'no se guardó';},
  PLATINUM_PERSONAL:{leer:async(t,k,f)=>{const q=[],p=new Proxy({},{get:(_,m)=>(...a)=>{q.push([m,...a]);return p;}});f(p);lecturas.push([t,q]);if(soltar)await soltar;if(typeof falla==='number'?falla--<=0:falla)throw Error('sin conexión');return {filas:base.filter(x=>x.trabajador_id===q[1][2])};}}};
 box.window=box;vm.createContext(box);
 const dv=fs.readFileSync('frontend/modulos/33-finiquitos.js','utf8').match(/^function diasVacaciones.*$/m)[0],src0=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8'),deCero=k=>{const x=acorn.parse(src0,{ecmaVersion:'latest'}).body.find(y=>y.type==='FunctionDeclaration'&&y.id.name===k);return src0.slice(x.start,x.end);};
 vm.runInContext(fs.readFileSync('frontend/modulos/121-guardado-confirmado.js','utf8')+"\nfunction textoError(e){return String(e?.message??e??'');}function redondearCentavos(x){return Math.round((Number(x)||0)*100)/100;}function fechaClara(v){return fmtD(v);}",box);
 vm.runInContext(`const $=id=>document.getElementById(id);const esc=s=>String(s??'');const money=x=>Number(x).toFixed(2);const fullName=()=>'PERSONA FICTICIA';const today=()=>'${HOY}';
  const fmtD=s=>s?String(s).slice(8,10)+'/'+String(s).slice(5,7)+'/'+String(s).slice(0,4):'';const iniAntig=w=>w.fecha_reingreso||w.fecha_alta;
  function toast(m){avisos.push(m);} function markWrite(){} async function loadObraData(){} function prepararVentana(){} function modal(h){$('modals').innerHTML='<div class="overlay"><div class="modal">'+h+'</div></div>';}
  ${deCero('modal2')}\n${deCero('closeModal2')}\nlet PRIMAS_PERSONA=null,PRIMAS_LECTURA=0;
  ${dv}\n${['finiquitoPrevio','avisosFiniquitoPrevio','vacEsAjuste','vacRepetidos','vacFallo','vacPorAnio','vacPrimaRenglon','vacMotivo','saldoVac','primaVac','leerPrimasPersona','pagosPersona','pintarPrimaVac','openVacForm','bloquePrimaVac','primaAnteriorPendiente','detallePrimaPago','openPrimaPago','cambiarAnioPrima','savePrimaPago','quitarPrimaPago'].map(k=>fns[k]).join('\n')}`,box);
 const el=id=>document.getElementById(id),correr=x=>vm.runInContext(x,box),texto=()=>el('vc-prima').textContent.replace(/\s+/g,' '),capas=()=>el('modals').querySelectorAll('.overlay').length;
 const opciones=()=>[...el('pp-anio').querySelectorAll('option')].map(o=>[o.textContent,o.hasAttribute('selected')]),monto=()=>el('pp-monto').value;
 // El navegador real cambia el valor del selector; aquí se fija antes de avisar, como hace el evento.
 const elegir=(id,anio)=>{Object.defineProperty(el('pp-anio'),'value',{value:anio,configurable:true});correr(`cambiarAnioPrima('${id}')`);};
 const abrir=async id=>{await correr(`openVacForm('${id}')`);await correr(`openPrimaPago('${id}')`);if(el('pp-anio'))Object.defineProperty(el('pp-anio'),'value',{value:[...el('pp-anio').querySelectorAll('option')].find(o=>o.hasAttribute('selected')).getAttribute('value'),configurable:true});};
 const guardar=async id=>{await correr(`savePrimaPago('${id}')`);await new Promise(r=>setTimeout(r,2));};
 // Mientras consulta no dice cuánto falta: el padrón ligero todavía no trae los pagos.
 {let suelta;soltar=new Promise(r=>suelta=r);const p=correr("openVacForm('w1')");ok(/Consultando sus pagos/.test(texto())&&!/Falta:|no está registrada/.test(texto()),'mientras consulta no afirma que falte nada');suelta();soltar=null;await p;}
 ok(/Pagado: \$0\.00 · Falta: \$1400\.00/.test(texto())&&/año que venció el 23\/12\/2026 no está registrada como pagada \(\$1200\.00\)/.test(texto()),'cumplió otro año hace 5 días sin prima registrada: se dice');
 eq([lecturas[0][0],lecturas[0][1][1]],['prima_pagos',['eq','trabajador_id','w1']],'lee sus pagos de todos los centros');
 await abrir('w1');eq([opciones(),monto(),capas()],[[['Vence el 23/12/2027 · 14 días de vacaciones',false],['Venció el 23/12/2026 · 12 días de vacaciones',true]],'1200.00',2],'propone la del año que venció');
 await correr("openPrimaPago('w1')");eq(capas(),2,'dos clics no abren dos ventanas');
 elegir('w1','0');eq([monto(),capas(),/falta \$1400\.00.*periodo 2027/.test(el('pp-detalle').textContent)],['1400.00',2,true],'cambiar de año corrige el monto en la misma ventana');
 elegir('w1','1');el('pp-notas').value='nota';el('pp-fecha').value='2026-12-27';eq([monto(),/periodo 2026/.test(el('pp-detalle').textContent)],['1200.00',true],'y al regresar también');
 await guardar('w1');eq([altas[0][0],altas[0][1].periodo,altas[0][1].monto,altas[0][1].fecha_pago,altas[0][1].notas,capas()],['prima_pagos',2026,1200,'2026-12-27','NOTA',1],'se guarda lo que se ve y en ese año');
 ok(/27\/12\/2026 · año que venció el 23\/12\/2026 · NOTA/.test(texto())&&/Pagado: \$0\.00/.test(texto())&&!/no está registrada/.test(texto()),'el pago del año anterior se ve en la ficha y no se cuenta en el vigente');
 await abrir('w1');eq([opciones()[0][1],monto()],[true,'1400.00'],'ya registrada: propone el año vigente');
 el('pp-monto').value='700';elegir('w1','1');elegir('w1','0');eq(monto(),'700','no borra el monto que se corrigió a mano');
 el('pp-fecha').value='2026-12-20';await guardar('w1');ok(altas.length===1&&/anterior al inicio de ese año de servicio \(23\/12\/2026\)/.test(avisos.at(-1)),'un pago de antes de que empezara el año no se guarda en él');
 el('pp-fecha').value='2026-12-28';await guardar('w1');eq([altas[1][1].periodo,altas[1][1].monto],[2027,700],'el parcial queda en el suyo');
 // Pago hecho antes del aniversario y registrado después con el año siguiente, y en otro centro.
 base.splice(0,9,{id:'x',trabajador_id:'w1',obra_id:'o9',periodo:2027,monto:1200,fecha_pago:'2026-12-20',activo:true});
 await abrir('w1');ok(/Pagado: \$0\.00 · Falta: \$1400\.00/.test(texto())&&/20\/12\/2026 · año que venció/.test(texto())&&!/no está registrada/.test(texto())&&opciones()[0][1],'cuenta para el año que venció, igual que en el archivo para NOI');correr('closeModal2()');
 base.length=0;await abrir('w2');eq([opciones().map(x=>x[1]),correr("primaVac(WORKERS[1]).periodo"),/no está registrada/.test(texto())],[[true,false],2027,false],'cumplió años hace meses: propone el vigente');correr('closeModal2()');
 base.push({id:'y',trabajador_id:'w3',periodo:2027,monto:300,fecha_pago:'2026-12-10',activo:true},{id:'z',trabajador_id:'w3',periodo:2026,monto:100,fecha_pago:'2026-12-05',activo:true});await abrir('w3');eq([opciones().length,/Pagado: \$400\.00/.test(texto())],[1,true],'en su primer año cumplido no hay uno anterior: el pago de antes cuenta en él');correr('closeModal2()');
 falla=true;await correr("openVacForm('w1')");ok(/No se pudieron leer sus pagos \(sin conexión\)/.test(texto())&&!/Falta:|no está registrada/.test(texto()),'si no se pueden leer lo dice y no afirma nada');
 await correr("openPrimaPago('w1')");ok(!el('pp-monto')&&/No se pudieron leer sus pagos de prima: sin conexión/.test(avisos.at(-1)),'ni deja registrar a ciegas');falla=false;
 // Si después de guardar no se puede releer, no se queda con lo de antes ni propone pagarla otra vez.
 {base.length=0;await abrir('w1');const antes=altas.length;falla=true;await guardar('w1');eq([altas.length,/No se guardó: no se pudieron comprobar sus pagos/.test(avisos.at(-1))],[antes,true],'sin poder leer sus pagos no registra otro: alguien más pudo pagarlo');
  falla=1;await guardar('w1');eq([altas.length,/Falta:|no está registrada/.test(texto()),/No se pudieron leer sus pagos/.test(texto())],[antes+1,false,true],'pago guardado sin poder releer: lo dice');
  await correr("openPrimaPago('w1')");eq([!!el('pp-monto'),altas.length],[false,antes+1],'y no abre otro pago');falla=false;await correr("openPrimaPago('w1')");eq([/Pagado: \$0\.00/.test(texto()),opciones()[0][1]],[true,true],'al recuperar la conexión ya lo cuenta');correr('closeModal2()');
  const id=base[0].id;falla=true;await correr(`quitarPrimaPago('${id}','w1')`);await new Promise(r=>setTimeout(r,2));eq([base[0].activo,/Falta:/.test(texto()),/No se pudieron leer sus pagos/.test(texto())],[false,false,true],'al quitarlo sin poder releer tampoco se queda con lo de antes');falla=false;}
 // La respuesta tardía de otra persona no toca la que está en pantalla.
 {let suelta;soltar=new Promise(r=>suelta=r);const p=correr("openVacForm('w2')");soltar=null;await abrir('w1');const t=[monto(),texto()];suelta();await p;elegir('w1','0');eq(monto(),'1400.00','sigue leyendo sus propios pagos');elegir('w1','1');eq([monto(),texto()],t,'lectura tardía de otra persona: el pago en pantalla no cambia');correr('closeModal2()');}
 {let suelta;soltar=new Promise(r=>suelta=r);const p=correr("openPrimaPago('w1')");el('modals').innerHTML='';suelta();soltar=null;await p;eq(capas(),0,'si cerró la ventana mientras leía, no se abre otra');}
}
(async()=>{
 v('vc-tipo','VACACIONES');v('vc-dias','4');await vm.runInContext("saveVac('w1')",b);
 ok(b.confirmaciones.length===1&&/tiene 3 día\(s\) laborable\(s\).*registrar 4/.test(b.confirmaciones[0])&&b.inserciones.length===0,'4 días en un periodo de 3: pide confirmación y no guarda al cancelar');
 v('vc-dias','3');await vm.runInContext("saveVac('w1')",b);
 eq([b.confirmaciones.length,b.inserciones.length,b.inserciones[0]?.dias,b.inserciones[0]?.fecha_inicio,b.inserciones[0]?.fecha_fin],[1,1,3,'2026-12-31','2027-01-04'],'3 días: se registra sin confirmación extra');
 // Sin calendario legal cargado: avisa en lugar de callar.
 const c=caja(false),dc=c.document;dc.getElementById('vc-tipo').value='VACACIONES';dc.getElementById('vc-d1').value='2026-12-31';dc.getElementById('vc-d2').value='2027-01-04';
 vm.runInContext('vcDias()',c);ok(/Sin calendario de descansos obligatorios/.test(dc.getElementById('vc-detalle').textContent),'sin calendario: aviso visible');
 await primas();
 console.log('PASS vacaciones en días laborables: '+n+' comprobaciones; descanso semanal y art. 74 LFT excluidos (31/12/2026–04/01/2027 = 3 días); el pago de prima queda en su año de servicio.');
})().catch(e=>{console.error(e);process.exit(1);});
