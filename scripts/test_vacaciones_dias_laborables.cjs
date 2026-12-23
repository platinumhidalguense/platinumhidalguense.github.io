// Vacaciones y permisos en días laborables (art. 76 LFT): no cuentan el descanso semanal ni los descansos obligatorios
// del art. 74. Código real de 23 (conteo, formulario y registro) con el calendario legal real de 94.
// Caso de origen (datos ficticios): vacaciones del 31/12/2026 al 04/01/2027 contaban 4 días; son 3 (el 1/1 no cuenta).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(a,b,m);n++;};
const src=fs.readFileSync('frontend/modulos/23-vacaciones.js','utf8'),fns={};
for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body)if(nd.type==='FunctionDeclaration')fns[nd.id.name]=src.slice(nd.start,nd.end);
for(const k of ['detalleDiasVac','diasHabilesVac','vcDias','saveVac','vacEsAjuste'])ok(fns[k],'función '+k+' presente en 23');
const J=require('../frontend/modulos/94-jornada-extra-core.js');
function caja(conCalendario){
 const {document}=parseHTML(`<html><body><input id="vc-tipo" value="VACACIONES">
  <input id="vc-d1"><input id="vc-d2"><input id="vc-dias"><input id="vc-notas" value=""><p id="vc-detalle"></p></body></html>`);
 const inserciones=[],confirmaciones=[];
 const box={document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Intl,inserciones,confirmaciones,
  WORKERS:[{id:'w1',obra_id:'o1',fecha_alta:'2020-01-15'}],VAC:[],OBRA:{id:'o1'},USER:{email:'prueba@e2e.invalid'},
  sb:{from:()=>({insert:r=>{inserciones.push(r);return Promise.resolve({error:null});}})}};
 box.window=box;if(conCalendario)box.PLATINUM_JORNADA=J;vm.createContext(box);
 vm.runInContext(`const $=id=>document.getElementById(id);const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmtD=s=>s?String(s).slice(8,10)+'/'+String(s).slice(5,7)+'/'+String(s).slice(0,4):'';
  function toast(){} function markWrite(){} function closeModal(){} async function loadObraData(){} function confirm(m){confirmaciones.push(m);return false;}
  function saldoVac(){return {saldo:20};} function _uuid(){return 'op-'+(++uuids);} let uuids=0;function openVacForm(){}
  ${fns.detalleDiasVac}\n${fns.diasHabilesVac}\n${fns.vcDias}\n${fns.vacEsAjuste}\n${fns.saveVac}`,box);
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
(async()=>{
 v('vc-tipo','VACACIONES');v('vc-dias','4');await vm.runInContext("saveVac('w1')",b);
 ok(b.confirmaciones.length===1&&/tiene 3 día\(s\) laborable\(s\).*registrar 4/.test(b.confirmaciones[0])&&b.inserciones.length===0,'4 días en un periodo de 3: pide confirmación y no guarda al cancelar');
 v('vc-dias','3');await vm.runInContext("saveVac('w1')",b);
 eq([b.confirmaciones.length,b.inserciones.length,b.inserciones[0]?.dias,b.inserciones[0]?.fecha_inicio,b.inserciones[0]?.fecha_fin],[1,1,3,'2026-12-31','2027-01-04'],'3 días: se registra sin confirmación extra');
 // Sin calendario legal cargado: avisa en lugar de callar.
 const c=caja(false),dc=c.document;dc.getElementById('vc-tipo').value='VACACIONES';dc.getElementById('vc-d1').value='2026-12-31';dc.getElementById('vc-d2').value='2027-01-04';
 vm.runInContext('vcDias()',c);ok(/Sin calendario de descansos obligatorios/.test(dc.getElementById('vc-detalle').textContent),'sin calendario: aviso visible');
 console.log('PASS vacaciones en días laborables: '+n+' comprobaciones; descanso semanal y art. 74 LFT excluidos (31/12/2026–04/01/2027 = 3 días).');
})().catch(e=>{console.error(e);process.exit(1);});
