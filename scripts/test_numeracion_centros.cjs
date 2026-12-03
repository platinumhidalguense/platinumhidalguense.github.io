// Numeración de semanas / nóminas por centro (03/12/2026). Código real de 00 (semanaBaseObra, semBase, isoWeek), 20 (semRange,
// semSincroniza, periodoSincroniza), 29 (isoWeekDe), 13 (pcSemanaTrabajador) y 98 completo, con calendarios de la forma real
// de control_periodos_nomina LISTAR. Centros ficticios con la configuración vigente:
//   VILLAS: semana_base 29/12/2025 → 30 nov–6 dic 2026 = semana 49 (fecha_inicio nula).
//   PLATA:  semana_base 03/08/2026 (fecha_inicio 31/08 se conserva como inicio de captura) → semana 18.
//   ADMQ:   PLATINUM con nóminas quincenales documentadas (23 = 1–15 dic) y semanales por fecha_inicio 30/03 (semana 36).
//   INF:    sin cambios (30/03 → semana 36).   ADJ: JIRE estricto, NOI 23 (clave 34) y NOI 24 (clave 24).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const {document,window:win}=parseHTML('<html><body><div id="f"></div></body></html>');
Object.defineProperty(win.HTMLSelectElement.prototype,'value',{configurable:true,
 get(){const o=[...this.querySelectorAll('option')];return this.valor??o.find(x=>x.hasAttribute('selected'))?.value??o[0]?.value??'';},set(v){this.valor=v;}});
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),m);n++;};
const VIL='c0000000-0000-4000-8000-000000000001',PLA='c0000000-0000-4000-8000-000000000002',ADMQ='c0000000-0000-4000-8000-000000000003',
 INF='c0000000-0000-4000-8000-000000000004',ADJ='c0000000-0000-4000-8000-000000000005';
const obras=[{id:VIL,nombre:'VILLAS',empresa_codigo:'PLATINUM',fecha_inicio:null,semana_base:'2025-12-29'},
 {id:PLA,nombre:'PLATA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-08-31',semana_base:'2026-08-03'},
 {id:ADMQ,nombre:'ADMON QUINCENAL',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',semana_base:null},
 {id:INF,nombre:'INFONAVIT',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'},
 {id:ADJ,nombre:'ADMINISTRATIVOS JIRE',empresa_codigo:'JIRE',fecha_inicio:null}];
const ult=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate(),dd=x=>String(x).padStart(2,'0');
// q = quincena del ejercicio (1 = 1–15 ene); noi = número visible (PLATINUM: igual; JIRE: quincena + 1).
const Q=(emp,id,q,clave,noi=q)=>{const m=Math.ceil(q/2),d=q%2?1:16,h=q%2?15:ult(2026,m);
 return {periodo_id:id,empresa_codigo:emp,anio:2026,periodicidad:'QUINCENAL',numero_noi:noi,clase:'ORDINARIO',semana:clave,mes:m,quincena:q%2?1:2,
  desde:`2026-${dd(m)}-${dd(d)}`,hasta:`2026-${dd(m)}-${dd(h)}`,fecha_pago:null,claves_compatibles:[clave]};};
const calendarios={[VIL]:[],[PLA]:[],[INF]:[],[ADMQ]:Array.from({length:24},(_,i)=>Q('PLATINUM','q'+(i+1),i+1,i+1)),[ADJ]:[Q('JIRE','j23',22,34,23),Q('JIRE','j24',23,24,24)]};
const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules,completos=['frontend/modulos/98-periodos-noi.js'];
const constantes=['SEMANA1','MES','MESES'];
for(const p of mods){if(completos.includes(p))continue;const s=fs.readFileSync(p,'utf8');
 for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.id.type==='Identifier'&&x.init&&
  (constantes.includes(x.id.name)||['ArrowFunctionExpression','FunctionExpression'].includes(x.init.type)&&!['$','today'].includes(x.id.name))))code.push(s.slice(node.start,node.end));}
const sb={rpc:async(fn,a)=>{
 if(fn==='control_periodos_nomina'&&a.p_accion==='LISTAR'){const o=a.p_datos.obra_id,b=obras.find(x=>x.id===o);
  return {data:{obra_id:o,empresa_codigo:b.empresa_codigo,estricto:b.empresa_codigo==='JIRE',periodos:JSON.parse(JSON.stringify(calendarios[o]))}};}
 throw Error('RPC no esperado '+fn);}};
const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,OBRA:obras[0],OBRAS:obras,USER:{id:'u'},sb,setTimeout,clearTimeout};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);const today=()=>'2026-12-03';`+code.join('\n'),box);
vm.runInContext(fs.readFileSync('frontend/modulos/98-periodos-noi.js','utf8'),box);
const R=s=>vm.runInContext(s,box),dia=f=>new Date(f+'T12:00:00');
(async()=>{
 const PER=box.window.PLATINUM_PERIODOS;
 for(const o of obras)await PER.cargar(o.id);
 // 1) Base de numeración: semana_base prevalece; fecha_inicio queda para la captura.
 eq(obras.map(o=>box.semanaBaseObra(o)),['2025-12-29','2026-08-03','2026-03-30','2026-03-30','2026-03-30'],'base por centro');
 // 2) Semanales corregidos y los demás intactos.
 const sem=(o,f)=>{box.OBRA=obras.find(x=>x.id===o);return box.isoWeekDe(box.OBRA,dia(f));};
 eq([sem(VIL,'2026-12-03'),sem(PLA,'2026-12-03'),sem(INF,'2026-12-03'),sem(ADMQ,'2026-12-03')],[49,18,36,36],'semana vigente: VILLAS 49, PLATA 18, INFONAVIT 36, ADMON semanales 36');
 box.OBRA=obras[0];eq([R('semRange(49)'),R('semRange(1)'),R('isoWeek(new Date("2026-12-03T12:00:00"))')],[['2026-11-30','2026-12-06'],['2025-12-29','2026-01-04'],49],'VILLAS: 49 = 30 nov–6 dic, semana 1 = 29 dic 2025');
 box.OBRA=obras[1];eq([R('semRange(18)'),R('semRange(6)')],[['2026-11-30','2026-12-06'],['2026-09-07','2026-09-13']],'PLATA: 18 = 30 nov–6 dic; 6 = 7–13 sep (cheque renumerado)');
 box.OBRA=obras[3];eq(R('semRange(36)'),['2026-11-30','2026-12-06'],'INFONAVIT sin cambio');
 // 3) ADMON QUINCENAL: quincenales por nómina documentada; semanales por su numeración, sin mezclarse.
 box.OBRA=obras[2];
 eq([R('semRange(23,"QUINCENAL")'),R('semRange(22,"QUINCENAL")'),R('semRange(21,"QUINCENAL")')],[['2026-12-01','2026-12-15'],['2026-11-16','2026-11-30'],['2026-11-01','2026-11-15']],'quincenal 23/22/21');
 eq([R('semRange(23)'),R('semRange(36)')],[['2026-08-31','2026-09-06'],['2026-11-30','2026-12-06']],'semanales de ADMON QUINCENAL siguen su calendario semanal');
 eq([PER.resolver(ADMQ,{fecha:'2026-12-03'}),PER.resolver(ADMQ,{fecha:'2026-12-03',periodicidad:'QUINCENAL'})?.numero_noi,PER.resolver(ADMQ,{semana:23})],[null,23,null],'sin periodicidad no se toma la quincena');
 eq(PER.resolver(ADMQ,{semana:23,periodicidad:'TODOS'})?.numero_noi,23,'TODOS sí incluye la quincena documentada');
 // 4) JIRE estricto: NOI 24 = 1–15 dic sin periodicidad explícita (regla no aplica a centros estrictos).
 eq([PER.de(obras[4],{fecha:'2026-12-03'}).numero_noi,PER.de(obras[4],{fecha:'2026-12-03'}).semana,PER.de(obras[4],{numero_noi:23}).semana],[24,24,34],'JIRE NOI 24 (clave 24) y NOI 23 (clave 34)');
 // 5) Formulario: cambiar «Periodo» propone la nómina vigente de esa periodicidad y sus fechas.
 box.OBRA=obras[2];
 document.getElementById('f').innerHTML='<input id="x-sem" type="number" value="36"><input id="x-d1" type="date"><input id="x-d2" type="date"><select id="x-periodo"><option value="SEMANAL">S</option><option value="QUINCENAL">Q</option><option value="TODOS">T</option></select>';
 const $=id=>document.getElementById(id);let llamadas=0;box.__cb=()=>llamadas++;
 $('x-periodo').value='QUINCENAL';R('periodoSincroniza("x",__cb)');
 eq([$('x-sem').value,$('x-d1').value,$('x-d2').value,llamadas],['23','2026-12-01','2026-12-15',1],'QUINCENAL → nómina 23, 1–15 dic');
 $('x-sem').value='22';R('semSincroniza("x-sem","x-d1","x-d2")');
 eq([$('x-d1').value,$('x-d2').value],['2026-11-16','2026-11-30'],'teclear 22 con periodo quincenal → 16–30 nov');
 $('x-periodo').value='SEMANAL';R('periodoSincroniza("x")');
 const s=R('semObra()');eq([$('x-sem').value,[$('x-d1').value,$('x-d2').value]],[String(s),R(`semRange(${s})`)],'SEMANAL → semana del centro');
 // En VILLAS (sin quincenas documentadas) «QUINCENAL» conserva el número y el rango semanal anterior.
 box.OBRA=obras[0];$('x-sem').value='49';$('x-periodo').value='QUINCENAL';R('periodoSincroniza("x")');
 eq([$('x-sem').value,$('x-d1').value],['49','2026-11-30'],'centro sin quincenas documentadas: sin cambios');
 // JIRE (selector documentado: campo oculto) no se toca.
 box.OBRA=obras[4];document.getElementById('f').innerHTML='<input id="y-sem" type="hidden" value="34"><select id="y-periodo"><option value="QUINCENAL" selected>Q</option></select>';
 R('periodoSincroniza("y")');eq($('y-sem').value,'34','JIRE conserva la clave del selector documentado');
 // 6) Por contratista: cada trabajador con el número de SU centro para las fechas elegidas.
 const W=(o,per)=>({id:'w',obra_id:o,periodo_pago:per});
 eq([box.pcSemanaTrabajador(W(VIL,'SEMANAL'),'S36','2026-11-30'),box.pcSemanaTrabajador(W(PLA,'SEMANAL'),'S36','2026-11-30'),box.pcSemanaTrabajador(W(INF,'SEMANAL'),'S36','2026-11-30'),
  box.pcSemanaTrabajador(W(ADMQ,'QUINCENAL'),'S36','2026-12-01'),box.pcSemanaTrabajador(W(ADMQ,'SEMANAL'),'S36','2026-11-30'),box.pcSemanaTrabajador(W(INF,'QUINCENAL'),'S36','2026-12-01')],
  ['S49','S18','S36','S23','S36','S36'],'por contratista: VILLAS 49, PLATA 18, INFONAVIT 36, quincenal ADMON 23');
 console.log('Numeración por centro: '+n+' comprobaciones correctas');
})().catch(e=>{console.error(e);process.exit(1);});
