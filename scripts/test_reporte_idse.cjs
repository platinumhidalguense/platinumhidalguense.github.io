// Movimientos para IDSE (100-reporte-idse.js): qué altas, reingresos, bajas y cambios de SDI hubo y en qué semana, con el código
// real del módulo y datos ficticios. La pantalla y el TXT: test_dispmag_idse.cjs. Sin red, sin Supabase y sin escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const fuente=fs.readFileSync('frontend/modulos/100-reporte-idse.js','utf8');
const util=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8');
const fn=(src,name)=>{const m=src.match(new RegExp('(?:async )?function '+name+'\\([^\\n]*\\)[^{]*\\{[\\s\\S]*?\\n\\}'));assert(m,'función '+name);return m[0];};
let comprobaciones=0;const ok=(c,m)=>{assert(c,m);comprobaciones++;};const plano=x=>x===undefined?null:JSON.parse(JSON.stringify(x));const eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);comprobaciones++;};

/* ---------- Simulador de fichas con historial efectivo (misma forma que historial_laboral_efectivo + COLS_HIST) ---------- */
let hid=1000;
const fila=(tid,accion,antes,despues,ts)=>({id:++hid,obra_id:despues.obra_id,trabajador_id:tid,accion,fecha:ts,
 alta:despues.fecha_alta??null,baja:despues.fecha_baja??null,re:despues.fecha_reingreso??null,est:despues.estatus??null,obra:despues.obra_id??null,
 a_alta:antes?.fecha_alta??null,a_baja:antes?.fecha_baja??null,a_re:antes?.fecha_reingreso??null,a_est:antes?.estatus??null,a_obra:antes?.obra_id??null,
 reversion:despues.reversion_historial_id??null,sdi:despues.sdi==null?null:String(despues.sdi),a_sdi:antes?.sdi==null?null:String(antes.sdi)});
class Persona{
 constructor(id,obra,datos,ts){this.w={id,obra_id:obra,estatus:'ACTIVO',fecha_alta:null,fecha_baja:null,fecha_reingreso:null,eliminado:false,observaciones:'',
  nss:'0'+String(id).replace(/\D/g,'').padStart(10,'1').slice(-10),curp:'GOMA800101HHGRRN0'+String(id).slice(-1).replace(/\D/,'1'),nombres:'NOMBRE '+id,primer_apellido:'PATERNO',segundo_apellido:'MATERNO',sdi:379.8521,...datos};
  this.hist=[];this.hist.push(fila(id,'ALTA',null,{...this.w},ts));}
 cambiar(c,ts,forzada){const a={...this.w};Object.assign(this.w,c);
  const acc=forzada||(a.estatus!=='BAJA'&&this.w.estatus==='BAJA'?'BAJA':a.estatus==='BAJA'&&this.w.estatus!=='BAJA'?'REACTIVACION':'MODIFICACION');
  const h=fila(this.w.id,acc,a,{...this.w},ts);this.hist.push(h);return h;}
 baja(fecha,ts){return this.cambiar({estatus:'BAJA',fecha_baja:fecha},ts);}
 reingreso(fecha,ts){return this.cambiar({estatus:'ACTIVO',fecha_reingreso:fecha},ts);}
 /* Reversión formal: la vista excluye la fila BAJA revertida y conserva BAJA_REVERTIDA con el estado restaurado. */
 revertir(h,ts){const i=this.hist.indexOf(h);const restaurado={...this.hist[i-1]?this.w:this.w,estatus:'ACTIVO',fecha_baja:h.a_baja};
  const a={...this.w};this.w={...this.w,estatus:'ACTIVO',fecha_baja:h.a_baja};this.hist.splice(i,1);
  const r=fila(this.w.id,'BAJA_REVERTIDA',a,{...this.w,reversion_historial_id:h.id},ts);this.hist.push(r);return restaurado;}
}
const OBRAS=[
 {id:'P1',nombre:'INFONAVIT PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',semana_base:null,registro_patronal:'B6918617105'},
 {id:'P2',nombre:'VILLAS PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:null,semana_base:'2025-12-29',registro_patronal:'B6918617999'},
 {id:'P3',nombre:'JARDINES PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-06-15',semana_base:null,registro_patronal:'B6918617105'},
 {id:'J1',nombre:'BANCOMER PRUEBA',empresa_codigo:'JIRE',fecha_inicio:'2026-07-27',semana_base:null,registro_patronal:'Y5555555555'},
 {id:'J2',nombre:'ADMINISTRATIVOS PRUEBA',empresa_codigo:'JIRE',fecha_inicio:null,semana_base:null,registro_patronal:'Y5555555555'}
];
const PERIODOS={
 P1:[],P3:[],P2:[],
 J1:[{periodo_id:'j48',anio:2026,numero_noi:48,semana:17,desde:'2026-11-16',hasta:'2026-11-22',periodicidad:'SEMANAL',clase:'ORDINARIO'},
  {periodo_id:'j49',anio:2026,numero_noi:49,semana:18,desde:'2026-11-23',hasta:'2026-11-29',periodicidad:'SEMANAL',clase:'ORDINARIO'},
  {periodo_id:'j50',anio:2026,numero_noi:50,semana:19,desde:'2026-11-30',hasta:'2026-12-06',periodicidad:'SEMANAL',clase:'ORDINARIO'},
  {periodo_id:'j2701',anio:2027,numero_noi:1,semana:24,desde:'2027-01-04',hasta:'2027-01-10',periodicidad:'SEMANAL',clase:'ORDINARIO'}],
 J2:[{periodo_id:'q23',anio:2026,numero_noi:23,semana:34,desde:'2026-11-16',hasta:'2026-11-30',periodicidad:'QUINCENAL',clase:'ORDINARIO'},
  {periodo_id:'q24',anio:2026,numero_noi:24,semana:24,desde:'2026-12-01',hasta:'2026-12-15',periodicidad:'QUINCENAL',clase:'ORDINARIO'}]
};

const ctx={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt,isFinite};ctx.globalThis=ctx;ctx.window=ctx;
vm.createContext(ctx);vm.runInContext(fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8').match(/^const fechaMexico=.*$/m)[0],ctx);vm.runInContext(fuente,ctx);
const I=ctx.PLATINUM_IDSE;ok(I&&typeof I.construir==='function','módulo cargado');
const base=o=>o.semana_base||o.fecha_inicio||'2026-03-30';
const semanas=o=>I.semanasCentro({periodos:PERIODOS[o.id],estricto:o.empresa_codigo==='JIRE',base:o.empresa_codigo==='JIRE'?null:base(o)});
const SEM={P1:semanas(OBRAS[0]),P2:semanas(OBRAS[1]),P3:semanas(OBRAS[2]),J1:semanas(OBRAS[3]),J2:semanas(OBRAS[4])};
const sid=(o,n)=>{const s=SEM[o].find(x=>x.numero===n&&(o!=='J1'||x.ejercicio===2026));assert(s,o+' semana '+n);return s.id;};

/* ---------- Calendario por centro ---------- */
eq([SEM.P1.length,SEM.P2.length,SEM.P3.length,SEM.J1.length,SEM.J2.length],[53,53,53,4,2],'53 semanas en PLATINUM; JIRE sólo documentados');
const s36=SEM.P1.find(s=>s.numero===36),s37=SEM.P1.find(s=>s.numero===37);
eq([s36.desde,s36.hasta,s37.desde,s37.hasta,s36.ejercicio],['2026-11-30','2026-12-06','2026-12-07','2026-12-13',2026],'P1 semana 36/37 por su base');
eq(I.etiquetaSemana(s36),'Semana 36 · 30 nov – 6 dic 2026 · Ejercicio 2026','etiqueta con número, rango y ejercicio');
const v49=SEM.P2.find(s=>s.numero===49),v53=SEM.P2.find(s=>s.numero===53);
eq([v49.desde,v49.hasta,v53.desde,v53.hasta,v53.ejercicio],['2026-11-30','2026-12-06','2026-12-28','2027-01-03',2026],'P2 (semana_base 29/12/2025): 49 = 30 nov–6 dic; 53 cruza el año en ejercicio 2026');
eq(I.etiquetaSemana(v53),'Semana 53 · 28 dic 2026 – 3 ene 2027 · Ejercicio 2026','rango entre años visible');
eq(I.etiquetaSemana(SEM.J1.find(s=>s.id==='p:j2701')),'NOI 1 · 4–10 ene 2027 · Semanal · Ejercicio 2027','JIRE: NOI, ejercicio nuevo');
eq(I.etiquetaSemana(SEM.J2[1]),'NOI 24 · 1–15 dic 2026 · Quincenal · Ejercicio 2026','JIRE quincenal');
eq([I.semanaDe(SEM.P1,'2026-12-06').semana.numero,I.semanaDe(SEM.P1,'2026-12-07').semana.numero],[36,37],'límite domingo/lunes');
eq([I.semanaDe(SEM.P1,'2026-03-29').motivo,I.semanaDe(SEM.P2,'2027-01-04').motivo,I.semanaDe(SEM.J1,'2026-12-20').motivo,I.semanaDe(SEM.P1,'2026-02-30').motivo],
 ['ANTES_CALENDARIO','DESPUES_CALENDARIO','SIN_PERIODO','FECHA_INVALIDA'],'antes de la semana 1, después de la 53, JIRE sin periodo, fecha inválida');
eq([I.semanaDe(SEM.J1,'2026-11-01').motivo,I.semanaDe(SEM.J1,'2027-02-01').motivo],['ANTES_CALENDARIO','DESPUES_CALENDARIO'],'JIRE antes y después de sus periodos documentados');
{const doc=[{periodo_id:'d36',anio:2026,numero_noi:null,semana:36,desde:'2026-11-30',hasta:'2026-12-06',periodicidad:'SEMANAL',clase:'ORDINARIO'},
  {periodo_id:'dq',anio:2026,numero_noi:23,semana:23,desde:'2026-12-01',hasta:'2026-12-15',periodicidad:'QUINCENAL',clase:'ORDINARIO'}];
 const s=I.semanasCentro({periodos:doc,estricto:false,base:'2026-03-30'});
 eq([s.length,s.filter(x=>x.numero===36).map(x=>x.id),s.some(x=>x.periodicidad==='QUINCENAL')],[53,['p:d36'],false],'PLATINUM: el periodo semanal documentado reemplaza su semana; los quincenales no son semanas');
 const amb=I.semanasCentro({periodos:[...PERIODOS.J1,{periodo_id:'dup',anio:2026,numero_noi:77,semana:40,desde:'2026-12-01',hasta:'2026-12-07',periodicidad:'SEMANAL',clase:'ORDINARIO'}],estricto:true});
 eq(I.semanaDe(amb,'2026-12-02').motivo,'AMBIGUA','dos periodos documentados: no se elige uno');}
eq(I.semanaInicial(SEM.P1,'2026-12-04').numero,36,'semana vigente por la fecha local del centro');

/* ---------- Escenarios ---------- */
const personas=[];
const nueva=(id,obra,datos,ts)=>{const p=new Persona(id,obra,datos,ts);personas.push(p);return p;};
// 1. Alta capturada el viernes 04/12 con fecha efectiva lunes 07/12 → semana 37, no 36.
const viernes=nueva('t-viernes','P1',{fecha_alta:'2026-12-07',nombres:'MARIA DE LOS ANGELES',primer_apellido:'DE LA CRUZ',segundo_apellido:'DEL VALLE'},'2026-12-04T17:30:00+00:00');
// 2. Reingreso: alta 06/04, baja 05/10, reingreso 01/12 → Altas S36 sólo con el reingreso.
const rein=nueva('t-rein','P1',{fecha_alta:'2026-04-06'},'2026-04-06T15:00:00+00:00');rein.baja('2026-10-05','2026-10-06T15:00:00+00:00');rein.reingreso('2026-12-01','2026-11-28T15:00:00+00:00');
// 3. Baja futura (captura 02/12, efectiva 10/12) y baja histórica (captura 03/12, efectiva 14/09).
const futura=nueva('t-futura','P1',{fecha_alta:'2026-05-04'},'2026-05-04T15:00:00+00:00');futura.baja('2026-12-10','2026-12-02T15:00:00+00:00');
const historica=nueva('t-historica','P1',{fecha_alta:'2026-05-04'},'2026-05-04T15:00:00+00:00');historica.baja('2026-09-14','2026-12-03T15:00:00+00:00');
// 4. Corrección de fecha de alta (08/12 → 01/12) y de baja (BAJA→BAJA 02/12 → 03/12).
const corrige=nueva('t-corrige','P1',{fecha_alta:'2026-12-08'},'2026-12-01T15:00:00+00:00');corrige.cambiar({fecha_alta:'2026-12-01'},'2026-12-01T15:05:00+00:00');
const corrBaja=nueva('t-corrbaja','P1',{fecha_alta:'2026-04-13'},'2026-04-13T15:00:00+00:00');corrBaja.baja('2026-12-02','2026-12-02T15:00:00+00:00');corrBaja.cambiar({fecha_baja:'2026-12-03'},'2026-12-02T15:10:00+00:00');
// 5. Corrección del reingreso (re-corr) y reversión formal de baja.
const corrRe=nueva('t-corrre','P1',{fecha_alta:'2026-04-20'},'2026-04-20T15:00:00+00:00');corrRe.baja('2026-08-03','2026-08-03T15:00:00+00:00');corrRe.reingreso('2026-12-09','2026-12-01T15:00:00+00:00');corrRe.cambiar({fecha_reingreso:'2026-12-02'},'2026-12-01T15:30:00+00:00');
const revertida=nueva('t-revertida','P1',{fecha_alta:'2026-04-27'},'2026-04-27T15:00:00+00:00');const hb=revertida.baja('2026-12-02','2026-12-02T15:00:00+00:00');
revertida.cambiar({fecha_baja:'2026-12-03'},'2026-12-02T16:00:00+00:00');revertida.revertir(hb,'2026-12-02T17:00:00+00:00');
// La vista restaura las modificaciones intermedias de una baja revertida.
for(const h of revertida.hist)if(h.accion==='MODIFICACION'&&h.fecha>'2026-12-02T15:00'&&h.fecha<='2026-12-02T17:00:00+00:00'){h.est='ACTIVO';h.baja=null;h.a_est='ACTIVO';h.a_baja=null;}
// 6. Más de un ciclo y eventos distintos de la misma persona en la misma semana.
const ciclos=nueva('t-ciclos','P1',{fecha_alta:'2026-04-06'},'2026-04-06T15:00:00+00:00');
ciclos.baja('2026-06-01','2026-06-01T15:00:00+00:00');ciclos.reingreso('2026-07-06','2026-07-06T15:00:00+00:00');ciclos.baja('2026-09-07','2026-09-07T15:00:00+00:00');
ciclos.reingreso('2026-11-30','2026-11-30T15:00:00+00:00');ciclos.baja('2026-12-01','2026-12-01T15:00:00+00:00');ciclos.reingreso('2026-12-03','2026-12-02T15:00:00+00:00');ciclos.baja('2026-12-05','2026-12-04T15:00:00+00:00');
// 7. Reactivación heredada (la fecha de alta pasa a ser el reingreso y se borra la baja).
const heredada=nueva('t-heredada','P1',{fecha_alta:'2026-04-06'},'2026-04-06T15:00:00+00:00');heredada.baja('2026-07-13','2026-07-13T15:00:00+00:00');
heredada.cambiar({estatus:'ACTIVO',fecha_alta:'2026-12-02',fecha_baja:null},'2026-12-01T15:00:00+00:00');
// 8. Reactivación sin fecha → excepción; luego CORRECCION_REINGRESO la resuelve.
const sinFecha=nueva('t-sinfecha','P1',{fecha_alta:'2026-04-06'},'2026-04-06T15:00:00+00:00');sinFecha.baja('2026-08-10','2026-08-10T15:00:00+00:00');
sinFecha.cambiar({estatus:'ACTIVO',fecha_baja:null},'2026-08-20T15:00:00+00:00');
const pendiente=nueva('t-pendiente','P1',{fecha_alta:'2026-04-06'},'2026-04-06T15:00:00+00:00');pendiente.baja('2026-08-10','2026-08-10T15:00:00+00:00');
pendiente.cambiar({estatus:'ACTIVO'},'2026-08-20T15:00:00+00:00');
{const a={...pendiente.w};pendiente.w.fecha_reingreso='2026-12-04';const h=fila(pendiente.w.id,'CORRECCION_REINGRESO',{},{fecha_reingreso:'2026-12-04'},'2026-12-04T18:00:00+00:00');h.obra_id='P1';pendiente.hist.push(h);}
// 9. Baja que anula un reingreso (regresa a la baja anterior y borra fecha_reingreso).
const anula=nueva('t-anula','P1',{fecha_alta:'2026-04-06'},'2026-04-06T15:00:00+00:00');anula.baja('2026-11-02','2026-11-02T15:00:00+00:00');
anula.reingreso('2026-12-02','2026-12-01T15:00:00+00:00');anula.cambiar({estatus:'BAJA',fecha_reingreso:null},'2026-12-01T16:00:00+00:00');
// 10. Fecha inválida y CURP faltante.
const invalida=nueva('t-invalida','P1',{fecha_alta:'2026-02-30'},'2026-12-01T15:00:00+00:00');
const sinCurp=nueva('t-sincurp','P1',{fecha_alta:'2026-12-02',curp:'',nss:'01234567890'},'2026-12-01T15:00:00+00:00');
// 11. Cambio directo de centro con RP distinto (P1→P2) y con el mismo RP (P1→P3).
const transferida=nueva('t-transfer','P1',{fecha_alta:'2026-04-06'},'2026-04-06T15:00:00+00:00');
transferida.cambiar({obra_id:'P2',observaciones:'TRANSFERIDO DE INFONAVIT PRUEBA EL 2026-12-02 — REQUIERE ALTA IMSS EN EL NUEVO REG. PATRONAL'},'2026-12-02T15:00:00+00:00');
const mismoRP=nueva('t-mismorp','P1',{fecha_alta:'2026-04-06'},'2026-04-06T15:00:00+00:00');
mismoRP.cambiar({obra_id:'P3',observaciones:'TRANSFERIDO DE INFONAVIT PRUEBA EL 2026-12-02'},'2026-12-02T15:00:00+00:00');
// 12. Otros centros y razón social distinta con las mismas fechas.
const villas=nueva('t-villas','P2',{fecha_alta:'2026-12-01'},'2026-12-01T15:00:00+00:00');
const villasAnio=nueva('t-villas2','P2',{fecha_alta:'2027-01-02'},'2026-12-20T15:00:00+00:00');
const villasFuera=nueva('t-villas3','P2',{fecha_alta:'2027-01-04'},'2026-12-20T15:00:00+00:00');
const jire=nueva('t-jire','J1',{fecha_alta:'2026-12-01'},'2026-12-01T15:00:00+00:00');
const jireAnio=nueva('t-jire2','J1',{fecha_alta:'2027-01-05'},'2026-12-20T15:00:00+00:00');
const jireSinPeriodo=nueva('t-jire3','J1',{fecha_alta:'2026-12-20'},'2026-12-20T15:00:00+00:00');
const quincenal=nueva('t-quin','J2',{fecha_alta:'2026-12-10',periodo_pago:'QUINCENAL'},'2026-12-01T15:00:00+00:00');
// 13. Persona anterior al historial (sin fila ALTA): su estado previo es el punto de partida.
const legado=new Persona('t-legado','P1',{fecha_alta:'2026-11-30'},'x');legado.hist=[];legado.cambiar({estatus:'BAJA',fecha_baja:'2026-12-04'},'2026-12-04T15:00:00+00:00');personas.push(legado);
// 14. Ficha sin historial alguno y expediente en papelera.
const soloFicha={id:'t-soloficha',obra_id:'P1',estatus:'ACTIVO',fecha_alta:'2026-12-03',fecha_baja:null,fecha_reingreso:null,eliminado:false,nss:'98765432101',curp:'',nombres:'SOLO',primer_apellido:'FICHA',segundo_apellido:''};
const papelera=nueva('t-papelera','P1',{fecha_alta:'2026-12-02'},'2026-12-02T15:00:00+00:00');papelera.w.eliminado=true;

const fichas=()=>[...personas.map(p=>({...p.w})),soloFicha];
const filasDe=o=>personas.flatMap(p=>p.hist).filter(Boolean);
const obs=new Map([[String(transferida.hist[1].id),{despues:transferida.w.observaciones,antes:''}]]);
const R={};for(const o of OBRAS)R[o.id]=I.construir({obraId:o.id,filas:filasDe(),fichas:fichas(),obras:OBRAS,semanas:SEM[o.id],observaciones:obs});
const nombres=xs=>xs.map(x=>x.trabajador_id+'@'+x.fecha);
const sel=(o,n,t)=>nombres(I.seleccion(R[o],sid(o,n),t));

eq(sel('P1',37,'ALTAS'),['t-viernes@2026-12-07'],'1. alta del viernes con fecha efectiva lunes: semana 37');
ok(!sel('P1',36,'ALTAS').includes('t-viernes@2026-12-07'),'1. y no en la semana 36');
const altas36=sel('P1',36,'ALTAS');
ok(altas36.includes('t-rein@2026-12-01')&&!R.P1.movimientos.some(m=>m.trabajador_id==='t-rein'&&m.fecha==='2026-12-01'&&m.subtipo==='ALTA'),'2. reingreso como alta con su fecha efectiva');
eq(sel('P1',2,'ALTAS').filter(x=>x.startsWith('t-rein')),['t-rein@2026-04-06'],'2. el alta original sólo en su semana (2), sin repetirse en la 36');
eq(sel('P1',37,'BAJAS'),['t-futura@2026-12-10'],'3. baja futura en su semana efectiva (37), no en la de captura');
ok(sel('P1',25,'BAJAS').includes('t-historica@2026-09-14')&&!sel('P1',36,'BAJAS').includes('t-historica@2026-09-14'),'3. baja histórica capturada el 03/12 en la semana 25');
ok(altas36.includes('t-corrige@2026-12-01')&&!sel('P1',37,'ALTAS').some(x=>x.startsWith('t-corrige')),'4. corrección de fecha de alta: sólo la fecha corregida');
ok(sel('P1',36,'BAJAS').includes('t-corrbaja@2026-12-03')&&!sel('P1',36,'BAJAS').includes('t-corrbaja@2026-12-02'),'4. corrección de fecha de baja');
ok(altas36.includes('t-corrre@2026-12-02')&&!sel('P1',37,'ALTAS').some(x=>x.startsWith('t-corrre')),'5. corrección del reingreso');
ok(!R.P1.movimientos.some(m=>m.trabajador_id==='t-revertida'&&m.tipo==='BAJA'),'5. baja revertida no reaparece (ni su corrección intermedia)');
{const b36=sel('P1',36,'BAJAS').filter(x=>x.startsWith('t-ciclos')),a36=altas36.filter(x=>x.startsWith('t-ciclos'));
 eq([b36,a36],[['t-ciclos@2026-12-01','t-ciclos@2026-12-05'],['t-ciclos@2026-11-30','t-ciclos@2026-12-03']],'6. ciclos: dos bajas y dos reingresos distintos en la misma semana');
 eq(R.P1.movimientos.filter(m=>m.trabajador_id==='t-ciclos').map(m=>m.subtipo+':'+m.fecha),
  ['ALTA:2026-04-06','BAJA:2026-06-01','REINGRESO:2026-07-06','BAJA:2026-09-07','REINGRESO:2026-11-30','BAJA:2026-12-01','REINGRESO:2026-12-03','BAJA:2026-12-05'],'6. cada evento laboral válido conserva su fila');}
ok(altas36.includes('t-heredada@2026-12-02')&&sel('P1',2,'ALTAS').includes('t-heredada@2026-04-06')&&sel('P1',16,'BAJAS').includes('t-heredada@2026-07-13'),'7. reactivación heredada: reingreso = nueva fecha de alta; alta y baja originales intactas');
{const x=R.P1.excepciones.find(e=>e.trabajador_id==='t-sinfecha');
 ok(x&&x.motivo==='REACTIVACION_SIN_FECHA'&&x.tipo==='ALTA'&&x.baja_relacionada==='2026-08-10','8. reactivación sin fecha: excepción con la baja relacionada, sin semana inventada');
 ok(!R.P1.movimientos.some(m=>m.trabajador_id==='t-sinfecha'&&m.subtipo==='REINGRESO'),'8. no se asigna a ninguna semana');
 ok(altas36.includes('t-pendiente@2026-12-04')&&!R.P1.excepciones.some(e=>e.trabajador_id==='t-pendiente'),'8. CORRECCION_REINGRESO resuelve la fecha pendiente');}
ok(!R.P1.movimientos.some(m=>m.trabajador_id==='t-anula'&&m.fecha==='2026-12-02')&&R.P1.movimientos.filter(m=>m.trabajador_id==='t-anula'&&m.tipo==='BAJA').length===1,'9. reingreso anulado y sin baja duplicada');
ok(R.P1.excepciones.some(e=>e.trabajador_id==='t-invalida'&&e.motivo==='FECHA_INVALIDA'&&e.fecha==='2026-02-30'),'10. fecha inválida: excepción con la fecha registrada');
{const tr=R.P1.excepciones.filter(e=>e.trabajador_id==='t-transfer'),en=R.P2.excepciones.filter(e=>e.trabajador_id==='t-transfer');
 eq([tr.map(e=>e.motivo+':'+e.tipo),en.map(e=>e.motivo+':'+e.tipo),tr[0].fecha_indicada,en[0].centro_relacionado],
  [['CAMBIO_CENTRO_SALIDA:BAJA'],['CAMBIO_CENTRO_ENTRADA:ALTA'],'2026-12-02','INFONAVIT PRUEBA'],'11. cambio directo con RP distinto: excepción en origen y destino');
 ok(sel('P1',2,'ALTAS').includes('t-transfer@2026-04-06')&&!R.P2.movimientos.some(m=>m.trabajador_id==='t-transfer'),'11. el alta original queda en su centro; no se copia al destino');
 ok(!R.P1.excepciones.some(e=>e.trabajador_id==='t-mismorp')&&!R.P3.excepciones.some(e=>e.trabajador_id==='t-mismorp'),'11. mismo registro patronal: sin movimiento IMSS');}
eq([sel('P2',49,'ALTAS'),sel('P2',53,'ALTAS')],[['t-villas@2026-12-01'],['t-villas2@2027-01-02']],'12. VILLAS: misma fecha en su semana 49; 02/01/2027 en la 53 (ejercicio 2026)');
ok(R.P2.excepciones.some(e=>e.trabajador_id==='t-villas3'&&e.motivo==='DESPUES_CALENDARIO'),'12. después de la semana 53 sin periodo documentado: excepción');
eq([nombres(I.seleccion(R.J1,'p:j50','ALTAS')),nombres(I.seleccion(R.J1,'p:j2701','ALTAS')),nombres(I.seleccion(R.J2,'p:q24','ALTAS'))],[['t-jire@2026-12-01'],['t-jire2@2027-01-05'],['t-quin@2026-12-10']],'12. JIRE: NOI documentado, cambio de ejercicio y quincena');
ok(R.J1.excepciones.some(e=>e.trabajador_id==='t-jire3'&&e.motivo==='SIN_PERIODO'),'12. JIRE sin periodo documentado: excepción, nunca aritmética');
for(const o of OBRAS)ok(R[o.id].movimientos.every(m=>{const p=personas.find(x=>x.w.id===m.trabajador_id);return !p||p.hist.some(h=>h.obra_id===o.id)||p.w.obra_id===o.id;}),'12. aislamiento de centro '+o.id);
ok(!altas36.some(x=>/t-villas|t-jire|t-quin/.test(x)),'12. otros centros y razón social distinta fuera de P1');
ok(R.P1.movimientos.some(m=>m.trabajador_id==='t-legado'&&m.subtipo==='ALTA'&&m.fecha==='2026-11-30')&&sel('P1',36,'BAJAS').includes('t-legado@2026-12-04'),'13. persona anterior al historial');
ok(altas36.includes('t-soloficha@2026-12-03'),'14. ficha sin historial');
ok(!R.P1.movimientos.some(m=>m.trabajador_id==='t-papelera')&&R.P1.papelera===1,'14. papelera omitida y contada');
// Duplicados idénticos: la misma fila de historial dos veces y la ficha repitiendo la baja → una sola fila.
{const dup=I.construir({obraId:'P1',filas:[...futura.hist,...futura.hist.map(h=>({...h}))],fichas:[{...futura.w}],obras:OBRAS,semanas:SEM.P1});
 eq(nombres(I.seleccion(dup,sid('P1',37),'BAJAS')),['t-futura@2026-12-10'],'duplicados idénticos: una fila');}
// Reversión leída sin la vista (fila BAJA presente): se anula por su identidad persistente.
{const p=new Persona('t-cruda','P1',{fecha_alta:'2026-04-06'},'2026-04-06T15:00:00+00:00');const b=p.baja('2026-12-02','2026-12-02T15:00:00+00:00');
 const a={...p.w};p.w={...p.w,estatus:'ACTIVO',fecha_baja:null};p.hist.push(fila(p.w.id,'BAJA_REVERTIDA',a,{...p.w,reversion_historial_id:b.id},'2026-12-02T16:00:00+00:00'));
 const r=I.construir({obraId:'P1',filas:p.hist,fichas:[{...p.w}],obras:OBRAS,semanas:SEM.P1});
 ok(!r.movimientos.some(m=>m.tipo==='BAJA'),'reversión por historial_id aun con la fila original presente');}
// Datos faltantes: se reportan, no se inventan ni se suprime el movimiento.
{const x=I.seleccion(R.P1,sid('P1',36),'ALTAS').find(m=>m.trabajador_id==='t-sincurp');eq([x.curp,x.nss],['','01234567890'],'CURP vacío y NSS con cero inicial intacto');
 const v=I.seleccion(R.P1,sid('P1',37),'ALTAS')[0];eq([v.nombres,v.primer_apellido,v.segundo_apellido],['MARIA DE LOS ANGELES','DE LA CRUZ','DEL VALLE'],'apellidos compuestos sin dividir el nombre');}
/* ---------- Sueldo base de cotización (SDI) de cada alta y reingreso (después de la CURP) ---------- */
{const sdP=[],np=(id,datos,ts)=>{const p=new Persona(id,'P1',datos,ts);sdP.push(p);return p;};
 np('t-sdi-normal',{fecha_alta:'2026-12-01',sdi:394.5425},'2026-12-01T15:00:00+00:00');
 // Capturada sin SDI y corregida a los 2 días; el aumento del 12/01 (cambio de puesto) no es parte del alta.
 const corr=np('t-sdi-corr',{fecha_alta:'2026-12-01',sdi:null},'2026-12-01T15:00:00+00:00');corr.cambiar({sdi:379.8521},'2026-12-03T15:00:00+00:00');corr.cambiar({sdi:394.5425},'2027-01-12T15:00:00+00:00');
 // Corrección del mismo día y cambio al octavo día (ya no es parte del alta).
 const mismo=np('t-sdi-mismo',{fecha_alta:'2026-12-02',sdi:345.1},'2026-12-02T15:00:00+00:00');mismo.cambiar({sdi:379.8521},'2026-12-02T15:20:00+00:00');
 const tarde=np('t-sdi-tarde',{fecha_alta:'2026-12-02',sdi:345.1},'2026-12-02T15:00:00+00:00');tarde.cambiar({sdi:379.8521},'2026-12-10T15:01:00+00:00');
 // Reingreso con SDI distinto: el alta conserva el suyo y el reingreso trae el nuevo; un cambio después de la baja no toca el alta.
 const rsd=np('t-sdi-rein',{fecha_alta:'2026-11-30',sdi:345.1},'2026-11-30T15:00:00+00:00');rsd.baja('2026-12-02','2026-12-02T15:00:00+00:00');
 rsd.cambiar({sdi:350},'2026-12-02T16:00:00+00:00');rsd.cambiar({estatus:'ACTIVO',fecha_reingreso:'2026-12-04',sdi:430.989482},'2026-12-04T15:00:00+00:00');
 // Alta sin SDI en el historial y completado a los 10 días: es su ingreso vigente → SDI de la ficha.
 const vacio=np('t-sdi-vacio',{fecha_alta:'2026-12-01',sdi:null},'2026-12-01T15:00:00+00:00');vacio.cambiar({sdi:379.8521},'2026-12-11T15:00:00+00:00');
 // Ciclo anterior sin SDI: no toma el de la ficha (que es del reingreso).
 const previo=np('t-sdi-previo',{fecha_alta:'2026-11-30',sdi:null},'2026-11-30T15:00:00+00:00');previo.baja('2026-12-01','2026-12-01T15:00:00+00:00');
 previo.cambiar({estatus:'ACTIVO',fecha_reingreso:'2026-12-03',sdi:394.5425},'2026-12-03T15:00:00+00:00');
 // Persona anterior al historial: el SDI que tenía antes de su primer cambio registrado.
 const leg=new Persona('t-sdi-legado','P1',{fecha_alta:'2026-12-01',sdi:367.2},'x');leg.hist=[];leg.cambiar({sdi:380},'2026-12-20T15:00:00+00:00');sdP.push(leg);
 // Ficha sin historial: SDI de la ficha (es su ingreso vigente); sin SDI queda vacío y se reporta.
 const fichaSdi={id:'t-sdi-ficha',obra_id:'P1',estatus:'ACTIVO',fecha_alta:'2026-12-03',fecha_baja:null,fecha_reingreso:null,eliminado:false,nss:'11111111111',curp:'GOMA800101HHGRRN01',nombres:'F',primer_apellido:'P',segundo_apellido:'M',sdi:389.5};
 const fichaSin={...fichaSdi,id:'t-sdi-fichasin',sdi:null};
 const r=I.construir({obraId:'P1',filas:sdP.flatMap(p=>p.hist),fichas:[...sdP.map(p=>({...p.w})),fichaSdi,fichaSin],obras:OBRAS,semanas:SEM.P1});
 const sdi=id=>r.movimientos.filter(m=>m.trabajador_id===id&&m.tipo==='ALTA').map(m=>m.subtipo+':'+m.sdi);
 eq(sdi('t-sdi-normal'),['ALTA:394.54'],'SDI registrado con el alta, a 2 decimales como el TXT SUA (394.5425 → 394.54)');
 eq(sdi('t-sdi-corr'),['ALTA:379.85'],'sin SDI al capturar y corregido a los 2 días; el aumento posterior no cambia el alta');
 eq([sdi('t-sdi-mismo'),sdi('t-sdi-tarde')],[['ALTA:379.85'],['ALTA:345.1']],'corrección del mismo día sí; cambio a los 8 días no');
 eq(sdi('t-sdi-rein'),['ALTA:345.1','REINGRESO:430.99'],'reingreso con su propio SDI (430.989482 → 430.99); el cambio después de la baja no toca el alta');
 eq(sdi('t-sdi-legado'),['ALTA:367.2'],'persona anterior al historial: SDI previo a su primer cambio');
 eq([sdi('t-sdi-vacio'),sdi('t-sdi-previo')],[['ALTA:379.85'],['ALTA:null','REINGRESO:394.54']],'historial sin SDI: la ficha sólo completa el ingreso vigente');
 eq([sdi('t-sdi-ficha'),sdi('t-sdi-fichasin')],[['ALTA:389.5'],['ALTA:null']],'ficha sin historial: SDI de la ficha; sin SDI queda vacío');
 ok(r.movimientos.filter(m=>m.tipo==='BAJA').every(m=>!('sdi' in m)),'las bajas no llevan SDI');
}
/* ---------- Modificaciones de salario (cambios de SDI) y datos patronales de cada movimiento ---------- */
{const ps=[],np=(id,datos,ts)=>{const p=new Persona(id,'P1',datos,ts);ps.push(p);return p;};
 const viejo={fecha_alta:'2026-05-04',sdi:379.8521},t0='2026-05-04T15:00:00+00:00';
 const sube=np('m-sube',{...viejo,no_trab:812,registro_patronal:' x1234567890 '},t0);sube.cambiar({sdi:420.5},'2026-12-02T15:00:00+00:00');
 // Dos cambios en la misma semana: uno solo, del primero al último. Ida y vuelta: ninguno.
 const dos=np('m-dos',viejo,t0);dos.cambiar({sdi:400},'2026-12-01T15:00:00+00:00');dos.cambiar({sdi:410},'2026-12-03T15:00:00+00:00');
 const vuelta=np('m-vuelta',viejo,t0);vuelta.cambiar({sdi:400},'2026-12-01T15:00:00+00:00');vuelta.cambiar({sdi:379.8521},'2026-12-02T15:00:00+00:00');
 // Misma cifra a 2 decimales, primera captura y cambio de otro dato: no son modificación.
 np('m-precision',{...viejo,sdi:605.45},t0).cambiar({sdi:605.4548},'2026-12-02T15:00:00+00:00');
 np('m-primera',{...viejo,sdi:null},t0).cambiar({sdi:379.8521},'2026-12-02T15:00:00+00:00');
 np('m-otro',viejo,t0).cambiar({observaciones:'x'},'2026-12-02T15:00:00+00:00');
 // El día es el de México: 03:00 UTC del lunes 7 sigue siendo domingo 6 (semana 36).
 np('m-noche',viejo,t0).cambiar({sdi:400},'2026-12-07T03:00:00+00:00');
 // Corrección de un alta reciente: aparte y señalada. Después de los 7 días ya es modificación.
 const nuevo=np('m-alta',{fecha_alta:'2026-11-30',sdi:345.1},'2026-11-30T15:00:00+00:00');nuevo.cambiar({sdi:379.8521},'2026-12-01T15:00:00+00:00');nuevo.cambiar({sdi:400},'2026-12-10T15:00:00+00:00');
 // Dada de baja y reingreso con otro SDI: van en la baja y en el reingreso, no como modificación.
 const bj=np('m-baja',viejo,t0);bj.baja('2026-12-01','2026-12-01T15:00:00+00:00');bj.cambiar({sdi:400},'2026-12-02T15:00:00+00:00');bj.cambiar({estatus:'ACTIVO',fecha_reingreso:'2026-12-04',sdi:430},'2026-12-04T15:00:00+00:00');
 // Fuera del calendario del centro: excepción con sus datos. En otro centro: no es de éste.
 np('m-fuera',viejo,t0).cambiar({sdi:400},'2027-06-02T15:00:00+00:00');
 const otro=np('m-otrocentro',viejo,t0);otro.cambiar({obra_id:'P3'},'2026-12-01T15:00:00+00:00');otro.cambiar({sdi:400},'2026-12-02T15:00:00+00:00');
 const motivos=np('m-motivo',{...viejo,motivo_baja:null},t0);motivos.baja('2026-12-02','2026-12-02T15:00:00+00:00');motivos.w.motivo_baja='RENUNCIA VOLUNTARIA';
 const rec=np('m-reciclo',viejo,t0);rec.baja('2026-12-01','2026-12-01T15:00:00+00:00');rec.reingreso('2026-12-02','2026-12-02T15:00:00+00:00');rec.baja('2026-12-04','2026-12-04T15:00:00+00:00');rec.w.motivo_baja='OTRO';

 // Ya en otro centro, con registro y número de allá: el movimiento de P1 lleva el registro de P1 y ningún número.
 otro.w.registro_patronal='Z9999999999';otro.w.no_trab=900;
 // Alta programada (capturada semanas antes de su fecha) y corregida antes de ingresar: va en el alta. A los 7 días y medio del ingreso ya es modificación.
 const prog=np('m-prog',{fecha_alta:'2026-12-28',sdi:350},'2026-12-10T15:00:00+00:00');prog.cambiar({sdi:420},'2026-12-21T15:00:00+00:00');
 const medio=np('m-medio',{fecha_alta:'2026-11-30',sdi:350},'2026-11-30T15:00:00+00:00');medio.cambiar({sdi:420},'2026-12-08T03:00:00+00:00');
 // Reingreso corregido al día siguiente, y reingreso y SDI guardados juntos desde la ficha: van en el reingreso.
 const rc=np('m-re',viejo,t0);rc.baja('2026-10-01','2026-10-01T15:00:00+00:00');rc.reingreso('2026-12-21','2026-12-21T15:00:00+00:00');rc.cambiar({sdi:400},'2026-12-22T15:00:00+00:00');
 const junto=np('m-junto',viejo,t0);junto.cambiar({fecha_baja:'2026-10-02',fecha_reingreso:'2026-12-21',sdi:420},'2026-12-22T15:00:00+00:00');
 // Personal que ya trabajaba, cargado hace poco: su aumento sí es modificación.
 np('m-carga',{fecha_alta:'2023-03-01',sdi:350},'2026-12-16T15:00:00+00:00').cambiar({sdi:420},'2026-12-21T15:00:00+00:00');
 np('m-previo',{fecha_alta:'2026-12-01',sdi:350},'2026-12-01T15:00:00+00:00').cambiar({sdi:420},'2026-12-21T15:00:00+00:00');ps.at(-1).hist.shift(); // sin su alta en el historial
 // SDI borrado y vuelto a capturar: se compara con el que tenía; en un reingreso sin SDI, no con el del ciclo anterior.
 const borra=np('m-borra',viejo,t0);borra.cambiar({sdi:null},'2026-12-21T15:00:00+00:00');borra.cambiar({sdi:420},'2026-12-22T15:00:00+00:00');
 const ciclo=np('m-ciclo',viejo,t0);ciclo.baja('2026-10-01','2026-10-01T15:00:00+00:00');ciclo.cambiar({estatus:'ACTIVO',fecha_reingreso:'2026-12-01',sdi:null},'2026-12-01T15:00:00+00:00');ciclo.cambiar({sdi:420},'2026-12-22T15:00:00+00:00');
 const filas=ps.flatMap(p=>p.hist),r=I.construir({obraId:'P1',filas:[...filas,...sube.hist.map(h=>({...h}))],fichas:ps.map(p=>({...p.w})),obras:OBRAS,semanas:SEM.P1});
 const mods=n=>I.seleccion(r,sid('P1',n),'MODIFICACIONES').map(m=>[m.trabajador_id,m.fecha,m.sdi_previo,m.sdi,m.en_ingreso]);
 eq(mods(36),[['m-alta','2026-12-01',345.1,379.85,true],['m-sube','2026-12-02',379.85,420.5,false],['m-dos','2026-12-03',379.85,410,false],['m-noche','2026-12-06',379.85,400,false]],'modificaciones de la semana 36');
 eq(mods(39).sort(),[['m-borra','2026-12-22',379.85,420,false],['m-carga','2026-12-21',350,420,false],['m-junto','2026-12-22',379.85,420,true],['m-previo','2026-12-21',350,420,false],['m-prog','2026-12-21',350,420,true],['m-re','2026-12-22',379.85,400,true]],'semana 39: correcciones de ingresos señaladas, carga de personal y SDI recapturado');
 eq(mods(37),[['m-medio','2026-12-07',350,420,false],['m-alta','2026-12-10',379.85,400,false]],'cambio después de los 7 días del alta: modificación');
 eq(r.excepciones.filter(e=>e.tipo==='MODIFICACION').map(e=>[e.trabajador_id,e.motivo,e.fecha,e.sdi]),[['m-fuera','DESPUES_CALENDARIO','2027-06-02',400]],'modificación fuera del calendario: excepción');
 const mov=(id,t)=>r.movimientos.filter(m=>m.trabajador_id===id&&m.tipo===t);
 eq([mov('m-sube','MODIFICACION')[0].registro,mov('m-sube','MODIFICACION')[0].numero,mov('m-dos','MODIFICACION')[0].registro],['X1234567890',812,OBRAS[0].registro_patronal],'registro patronal de la ficha o del centro, y número de trabajador');
 eq([mov('m-prog','ALTA')[0].sdi,mov('m-re','ALTA').map(m=>[m.fecha,m.sdi]),r.episodios.get('m-re')],[420,[['2026-05-04',379.85],['2026-12-21',400]],[{tipo:'ALTA',fecha:'2026-05-04'},{tipo:'BAJA',fecha:'2026-10-01'},{tipo:'ALTA',fecha:'2026-12-21'}]],'el alta programada y el reingreso llevan el SDI corregido; episodios por fecha');
 const alta=mov('m-otrocentro','ALTA')[0];eq([alta.registro,alta.numero],[OBRAS[0].registro_patronal,null],'quien ya está en otro centro: registro del centro del movimiento y sin número ajeno');
 eq([mov('m-motivo','BAJA')[0].motivo_baja,mov('m-reciclo','BAJA').map(m=>[m.fecha,m.motivo_baja])],['RENUNCIA VOLUNTARIA',[['2026-12-01',null],['2026-12-04','OTRO']]],'motivo de baja sólo en la baja que describe la ficha');}
ok(I.fechaTransferencia('A | TRANSFERIDO DE X EL 2026-08-03 | TRANSFERIDO DE Y EL 2026-09-07','A | TRANSFERIDO DE X EL 2026-08-03')==='2026-09-07','fecha informativa del cambio: sólo el tramo agregado');

/* ---------- Volumen: 1, 137 y 0 movimientos; paginación real de lecturas sin pérdidas ni duplicados ---------- */
const masivo=[];for(let i=0;i<137;i++){const p=new Persona('t-m'+String(i).padStart(3,'0'),'P3',{fecha_alta:'2026-11-'+String(16+(i%7)).padStart(2,'0'),nss:String(i).padStart(11,'0')},'2026-11-10T15:00:00+00:00');
 for(let k=0;k<20;k++)p.cambiar({observaciones:'nota '+k},'2026-11-1'+(k%9)+'T16:00:00+00:00');masivo.push(p);}
const unico=new Persona('t-unico','P3',{fecha_alta:'2026-12-08'},'2026-12-01T15:00:00+00:00');
/* Lector paginado real: fetchAllRows de 00 sobre un cliente ficticio que respeta range/order/in/eq/neq y rechaza escrituras. */
const lecturas=[];
function cliente(tablas){
 return {from(t){const st={t,f:[],orden:null,rango:null};lecturas.push(st);const q={
  select(c){st.cols=c;return q;},eq(k,v){st.f.push(r=>r[k]===v);return q;},neq(k,v){st.f.push(r=>r[k]!==v);return q;},
  in(k,vs){st.f.push(r=>vs.includes(r[k]));return q;},order(k,o){st.orden=[k,o?.ascending!==false];return q;},range(a,b){st.rango=[a,b];return q;},
  then(res,rej){try{let xs=(tablas[t]||[]).filter(r=>st.f.every(f=>f(r)));if(st.orden){const[k,asc]=st.orden;xs=xs.slice().sort((a,b)=>(a[k]>b[k]?1:a[k]<b[k]?-1:0)*(asc?1:-1));}
   if(st.rango)xs=xs.slice(st.rango[0],st.rango[1]+1);st.paginas=(st.paginas||0)+1;res({data:xs.map(r=>({...r})),error:null});}catch(e){rej(e);}},
  insert(){throw Error('escritura prohibida');},update(){throw Error('escritura prohibida');},delete(){throw Error('escritura prohibida');},upsert(){throw Error('escritura prohibida');}};return q;}};
}
const lc={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,performance:{now:()=>0}};vm.createContext(lc);
vm.runInContext(fn(util,'fetchAllRows'),lc);
async function leerCentroCon(obra,poblacion){
 const filasTodas=poblacion.flatMap(p=>p.hist),fichasTodas=poblacion.map(p=>({...p.w}));
 const tablas={trabajadores:fichasTodas,historial:filasTodas.map(h=>({id:h.id,trabajador_id:h.trabajador_id,obra_id:h.obra_id,accion:h.accion})),historial_laboral_efectivo:filasTodas};
 const sb=cliente(tablas),rpc=[];
 ctx.PLATINUM_PERSONAL={leer:(t,k,construir)=>lc.fetchAllRows(()=>construir(sb.from(t))).then(r=>{if(r.error)throw Error(r.error.message);return {filas:r.data};})};
 ctx.PLATINUM_PERIODOS={cargar:async o=>{rpc.push(o);return {obra_id:o,periodos:PERIODOS[o]||[]};}};
 const d=await I.leerCentro(obra,{},1);return {d,rpc};
}
(async()=>{
 const pob=[...masivo,unico];
 const {d,rpc}=await leerCentroCon(OBRAS[2],pob);
 const filasEsperadas=pob.flatMap(p=>p.hist).length;
 eq([d.filas.length,new Set(d.filas.map(h=>h.id)).size,d.fichas.length],[filasEsperadas,filasEsperadas,138],'lecturas paginadas completas: '+filasEsperadas+' filas sin pérdidas ni duplicados');
 ok(lecturas.some(l=>l.t==='historial_laboral_efectivo'&&l.rango&&l.rango[0]>=1000),'al menos un lote de historial requirió más de una página (range desde 1000)');
 ok(lecturas.every(l=>['trabajadores','historial','historial_laboral_efectivo'].includes(l.t)),'sólo tablas de personal e historial (sin cierres ni fotografías)');
 eq(rpc,['P3'],'calendario del centro (LISTAR) una vez');
 const r=I.construir({obraId:'P3',filas:d.filas,fichas:d.fichas,obras:OBRAS,semanas:SEM.P3,observaciones:d.observaciones});
 const sem23=SEM.P3.find(s=>s.desde<='2026-11-16'&&s.hasta>='2026-11-16');
 const muchas=I.seleccion(r,sem23.id,'ALTAS'),una=I.seleccion(r,I.semanaDe(SEM.P3,'2026-12-08').semana.id,'ALTAS'),cero=I.seleccion(r,I.semanaDe(SEM.P3,'2026-12-01').semana.id,'BAJAS');
 eq([muchas.length,una.length,cero.length],[137,1,0],'137, 1 y 0 movimientos');
 eq(muchas.map(m=>m.fecha),muchas.map(m=>m.fecha).slice().sort(),'orden por fecha efectiva');

 eq(I.nombreArchivo('ALTAS',OBRAS[0],s36),'IDSE_ALTAS_PLATINUM_INFONAVIT_PRUEBA_2026_S36.xlsx','nombre con tipo, empresa, centro, ejercicio y semana');
 eq(I.nombreArchivo('BAJAS',{empresa_codigo:'JIRE',nombre:'OBRA BANCOMER / 2ª ETAPA'},SEM.J1.find(s=>s.id==='p:j2701')),'IDSE_BAJAS_JIRE_OBRA_BANCOMER_2A_ETAPA_2027_NOI1.xlsx','nombre sanitizado');
 ok(!/\.(insert|update|upsert|delete)\(|\.rpc\(/.test(fuente),'el módulo no escribe ni invoca RPC directamente');

 // Acuses: sólo vigentes de IMSS, de las personas pedidas y en lotes.
 {const docs=[...Array(170)].map((_,i)=>({id:'d'+i,trabajador_id:'p'+i,subtipo:'ALTA',fecha_doc:'2026-12-01',categoria:i===3?'OTRO':'ACUSE_IMSS',anulado:i===4}));const sb=cliente({documentos:docs});lecturas.length=0;
  ctx.PLATINUM_PERSONAL={leer:(t,k,f)=>lc.fetchAllRows(()=>f(sb.from(t))).then(x=>({filas:x.data}))};
  const a=await I.leerAcuses([...docs.map(d=>d.trabajador_id),'p1',null,'nadie'],'x');
  eq([a.length,a.some(x=>x.id==='d3'||x.id==='d4'),new Set(a.map(x=>x.id)).size,lecturas.length],[168,false,168,3],'acuses en 3 lotes, sin anulados ni otros documentos');}
 console.log('PASS reporte IDSE: '+comprobaciones+' comprobaciones · '+R.P1.movimientos.length+' movimientos de prueba en P1, '+(137+1)+' en P3 · semana por fecha efectiva y calendario del centro, correcciones, reversiones, ciclos, aislamiento, modificaciones de SDI y paginación. Sin red ni escrituras.');
})().catch(e=>{console.error(e);process.exit(1);});
