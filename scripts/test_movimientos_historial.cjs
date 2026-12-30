// «Movimientos de la semana» (20-movimientos-semanales.js) con el historial laboral (2026-12-15): código real del módulo y
// de la reconstrucción del reporte IDSE (100), DOM sintético (linkedom) y datos ficticios. Sin red ni escrituras.
// Caso que lo motivó: baja → reingreso → otra baja; la segunda baja sobrescribió fecha_baja en la ficha y la primera
// desaparecía de su semana.
'use strict';
let terminado=false;process.on('exit',()=>{if(!terminado){console.error('FALLA: la prueba no terminó');process.exitCode=1;}});
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const idse=fs.readFileSync('frontend/modulos/100-reporte-idse.js','utf8');
const fuente=fs.readFileSync('frontend/modulos/20-movimientos-semanales.js','utf8');
let comprobaciones=0;const ok=(c,m)=>{assert(c,m);comprobaciones++;};const plano=x=>x===undefined?null:JSON.parse(JSON.stringify(x));const eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);comprobaciones++;};

/* ---------- Simulador: fichas con historial efectivo (forma de historial_laboral_efectivo + COLS_HIST) ---------- */
let hid=9000,reloj=Date.parse('2026-05-01T12:00:00Z');
const fila=(tid,accion,a,d,extra={})=>({id:++hid,obra_id:d.obra_id,trabajador_id:tid,accion,fecha:new Date(reloj+=60000).toISOString(),
 alta:d.fecha_alta??null,baja:d.fecha_baja??null,re:d.fecha_reingreso??null,est:d.estatus??null,obra:d.obra_id??null,
 a_alta:a?.fecha_alta??null,a_baja:a?.fecha_baja??null,a_re:a?.fecha_reingreso??null,a_est:a?.estatus??null,a_obra:a?.obra_id??null,reversion:null,...extra});
const O='OBRA-PRUEBA',OTRA='OBRA-OTRA';
class P{
 constructor(n,datos){this.w={id:'t'+n,obra_id:O,no_trab:n,nombres:'PERSONA '+n,primer_apellido:'FICTICIA',segundo_apellido:'PRUEBA',contratista:'MG',puesto:'AYUDANTE',
  estatus:'ACTIVO',fecha_alta:null,fecha_baja:null,fecha_reingreso:null,eliminado:false,monto_finiquito:0,...datos};this.hist=[fila(this.w.id,'ALTA',null,{...this.w})];}
 cambiar(c,accion){const a={...this.w};Object.assign(this.w,c);
  const acc=accion||(a.estatus!=='BAJA'&&this.w.estatus==='BAJA'?'BAJA':a.estatus==='BAJA'&&this.w.estatus!=='BAJA'?'REACTIVACION':'MODIFICACION');
  const h=fila(this.w.id,acc,a,{...this.w});this.hist.push(h);return h;}
 baja(f,finiquito=0){return this.cambiar({estatus:'BAJA',fecha_baja:f,monto_finiquito:finiquito});}
 reingreso(f){return this.cambiar({estatus:'ACTIVO',fecha_reingreso:f});}
}
// Semanas del centro (base 30/03/2026): S32 = 02–08 nov, S33 = 09–15 nov, S36 = 30 nov–06 dic.
const uno=new P(501,{fecha_alta:'2026-09-02'});uno.baja('2026-11-03');uno.reingreso('2026-11-10');uno.baja('2026-12-01',4321.5);
// Dos reingresos: el segundo sobrescribió fecha_reingreso (sigue activo).
const ana=new P(12,{fecha_alta:'2026-09-28'});ana.baja('2026-10-05');ana.reingreso('2026-10-12');ana.baja('2026-10-26');ana.reingreso('2026-11-02');
// Baja que sigue vigente (ficha íntegra): igual que antes, con finiquito.
const leo=new P(55,{fecha_alta:'2026-06-22'});leo.baja('2026-11-03',999);
// Reingreso y nueva baja en la misma semana (S27): quedó fuera, ambas cuentan.
const eva=new P(31,{fecha_alta:'2026-08-17'});eva.baja('2026-09-21');eva.reingreso('2026-09-28');eva.baja('2026-09-28');
// Baja que el reingreso de la misma semana deja atrás (S33): sólo el reingreso.
const tito=new P(40,{fecha_alta:'2026-06-01'});tito.baja('2026-11-09');tito.reingreso('2026-11-12');
// Reactivación anterior (julio): escribió el reingreso en fecha_alta y luego se restituyó la alta original.
const viejo=new P(7,{fecha_alta:'2026-05-18'});viejo.baja('2026-07-13');viejo.cambiar({estatus:'ACTIVO',fecha_alta:'2026-07-15',fecha_baja:null});viejo.cambiar({fecha_alta:'2026-05-18'});
// Corrección legítima de la fecha de un reingreso heredado (21/07 → 20/07): sí cambia el reingreso.
const corr=new P(8,{fecha_alta:'2026-05-25'});corr.baja('2026-07-13');corr.cambiar({estatus:'ACTIVO',fecha_alta:'2026-07-21',fecha_baja:null});corr.cambiar({fecha_alta:'2026-07-20'});
// Pendiente capturado en S33 y alta de otro contratista en S33.
const pen=new P(90,{fecha_alta:'2026-11-10',estatus:'PENDIENTE'});
const otro=new P(91,{fecha_alta:'2026-11-11',contratista:'LEO'});
// Baja revertida: la vista efectiva excluye la fila BAJA y conserva la reversión.
const rev=new P(60,{fecha_alta:'2026-09-01'});const hb=rev.baja('2026-11-04');
rev.hist=rev.hist.filter(h=>h!==hb);rev.cambiar({estatus:'ACTIVO',fecha_baja:null},'BAJA_REVERTIDA').reversion=String(hb.id);
// Otra obra: no aparece.
const ajeno=new P(99,{obra_id:OTRA,fecha_alta:'2026-11-09'});ajeno.baja('2026-11-10');
const personas=[uno,ana,leo,eva,tito,viejo,corr,pen,otro,rev,ajeno];
const fichas=()=>personas.map(p=>({...p.w}));
const todasFilas=()=>personas.flatMap(p=>p.hist);

/* ---------- Contexto con globales mínimos de la aplicación ---------- */
const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div></body></html>');
const v={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt,isFinite,document};v.globalThis=v;v.window=v;
vm.createContext(Object.assign(v,require('./soporte_semana_operativa.cjs')));
vm.runInContext(`var OBRA={id:${JSON.stringify(O)},nombre:'OBRA DE PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'};var WORKERS=[],DESC=[],CFGEMP={},CUADS=[];
 function semBase(){return OBRA.fecha_inicio;}function isoWeek(){return 33;}function $(id){return document.getElementById(id);}
 function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function fmtD(d){return d?String(d).slice(8,10)+'/'+String(d).slice(5,7)+'/'+String(d).slice(0,4):'—';}
 function money(n){return Number(n||0).toFixed(2);}function fullName(w){return [w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ');}
 function puestoNombre(w){return w.puesto||'';}function cuadNombre(){return '';}function empresaDeObra(o){return o.empresa_codigo;}function razonSocialEmpresa(c){return c;}function logoEmpresa(){return '';}
 function rangoTexto(a,b){return a+' a '+b;}var ST={title:1,head:2,cell:3,cellC:4,money:5,fin:6,finMoney:7,total:8};
 var QA={rows:null,toasts:[],pdf:''};function buildSheet(rows){QA.rows=rows;return {};}var XLSX={utils:{book_new:()=>({}),book_append_sheet:()=>{}}};function dl(){}
 function toast(m,c){QA.toasts.push([m,c]);}
 function modal(h){document.getElementById('modals').innerHTML='<div class="overlay"><div class="modal">'+h+'</div></div>';}function closeModal(){document.getElementById('modals').innerHTML='';}`,v);
require('./soporte_periodo_propio.cjs')(v);vm.runInContext(idse,v);vm.runInContext(fuente,v);
ok(!/\.(insert|update|upsert|delete)\(|\.rpc\(/.test(fuente),'movimientos no escribe ni invoca RPC');
v.WORKERS=fichas().filter(w=>!w.eliminado);
const X=v.PLATINUM_IDSE;
ok(typeof X.leerHistorial==='function'&&typeof X.eventosPersonas==='function','el reporte IDSE expone la lectura de historial y los eventos por persona');

/* ---------- Reconstrucción: restitución de la alta original tras una reactivación anterior ---------- */
const eventos=X.eventosPersonas(todasFilas(),v.WORKERS);
const resumen=id=>(eventos.get(id)||[]).map(e=>e.subtipo+' '+e.fecha);
eq(resumen('t501'),['ALTA 2026-09-02','BAJA 2026-11-03','REINGRESO 2026-11-10','BAJA 2026-12-01'],'cada ciclo conserva su fecha');
eq(resumen('t7'),['ALTA 2026-05-18','BAJA 2026-07-13','REINGRESO 2026-07-15'],'restituir la alta original no mueve el reingreso a mayo');
eq(resumen('t8'),['ALTA 2026-05-25','BAJA 2026-07-13','REINGRESO 2026-07-20'],'corregir la fecha del reingreso heredado sí lo cambia');
eq(resumen('t60'),['ALTA 2026-09-01'],'la baja revertida no es un evento');

/* ---------- Semana por semana: con historial vs. sólo ficha ---------- */
const nums=xs=>xs.map(w=>w.no_trab);
const S=(n,c='')=>v.movimientosSemana(n,c,eventos),F=(n,c='')=>v.movimientosSemana(n,c,null);
eq(nums(F(32).bajas),[55],'antes (sólo ficha): S32 sin la baja del 03/11 del caso 501');
const s32=S(32);
eq(nums(s32.bajas),[55,501],'S32 con historial: el caso 501 y la baja vigente');
const bj=s32.bajas.find(w=>w.no_trab===501);
eq([bj.fecha_baja,bj.mov_ciclo_anterior,bj.mov_reingreso_posterior,bj.monto_finiquito],['2026-11-03',true,'2026-11-10',null],'baja del ciclo anterior: su fecha, reingreso posterior y sin el finiquito de la baja vigente');
eq(s32.bajas.find(w=>w.no_trab===55).monto_finiquito,999,'la baja vigente conserva su finiquito');
eq(nums(s32.reingresos),[12],'S32: segundo reingreso de Ana');
eq(s32.fuente,'HISTORIAL','fuente: historial');
const s33=S(33);
eq(nums(s33.reingresos),[40,501],'S33: reingresos de Tito y del caso 501');
const rj=s33.reingresos.find(w=>w.no_trab===501);
eq([rj.fecha_reingreso,rj.fecha_baja,rj.fecha_alta],['2026-11-10','2026-11-03','2026-09-02'],'reingreso con su baja previa real (no la del 01/12) y la alta original');
eq(nums(s33.bajas),[],'S33: la baja que el reingreso de la misma semana deja atrás no cuenta');
eq(nums(s33.altas),[91],'S33: alta nueva');eq(nums(s33.pend),[90],'S33: pendiente aparte');
eq(nums(S(33,'MG').altas),[],'filtro por contratista');eq(nums(S(33,'LEO').altas),[91],'filtro por contratista (LEO)');
eq(nums(F(36).bajas),[501],'S36 igual que antes con la ficha');
const s36=S(36);eq([nums(s36.bajas),s36.bajas[0].monto_finiquito,s36.bajas[0].mov_ciclo_anterior],[[501],4321.5,false],'S36: baja vigente con finiquito');
eq(nums(F(29).reingresos),[],'antes: el primer reingreso de Ana (12/10) se perdía');
eq(nums(S(29).reingresos),[12],'S29: primer reingreso de Ana');
eq(nums(S(28).bajas),[12],'S28: primera baja de Ana');eq(nums(S(31).bajas),[12],'S31: segunda baja de Ana');
const s27=S(27);
eq([nums(s27.reingresos),nums(s27.bajas)],[[31],[31]],'S27: reingreso y nueva baja posterior de la misma semana cuentan ambas');
eq(nums(F(27).bajas),[],'antes: esa baja quedaba oculta por el reingreso');
eq([nums(S(8).altas),nums(S(8).reingresos)],[[7],[]],'S8: alta original restituida (no reingreso)');
eq([nums(S(16).reingresos),nums(S(16).bajas)],[[7],[8]],'S16: reingreso de julio (su baja de la misma semana no cuenta) y baja sin reingreso esa semana');
eq(S(16).reingresos.map(w=>[w.fecha_reingreso,w.fecha_alta,w.fecha_baja]),[['2026-07-15','2026-05-18','2026-07-13']],'reingreso restituido con su fecha, alta original y baja previa');
eq(S(17).reingresos.map(w=>[w.no_trab,w.fecha_reingreso,w.fecha_alta]),[[8,'2026-07-20','2026-05-25']],'S17: reingreso corregido al 20/07 con la alta original (la ficha guarda 20/07)');
eq(nums(S(32).bajas).includes(60),false,'baja revertida no aparece');
eq(nums(S(33).altas).includes(99),false,'otra obra no aparece');
ok(S(33).altas.every(w=>w.mov_baja_misma_semana===false),'alta sin baja en la semana');
const alba=new P(93,{fecha_alta:'2026-11-09'});alba.baja('2026-11-10');const beto=new P(94,{fecha_alta:'2026-11-11'});beto.baja('2026-11-24');personas.push(alba,beto);
v.WORKERS=fichas();const ev2=X.eventosPersonas(todasFilas(),v.WORKERS);
eq(v.movimientosSemana(33,'',ev2).altas.filter(w=>w.mov_baja_misma_semana).map(w=>w.no_trab),[93],'alta y baja en la misma semana marcada');
eq(F(33).altas.filter(w=>w.mov_baja_misma_semana).map(w=>w.no_trab),[93],'también sin historial');
eq(v.movimientosSemana(32,'',null).fuente,'FICHA','fuente: ficha sin historial');

/* ---------- Vista: carga, reutilización al navegar, aviso de lectura fallida, exportaciones ---------- */
(async()=>{
 const consulta=filas=>{let xs=filas.slice();const q={select:()=>q,eq:(c,x)=>{xs=xs.filter(r=>r[c]===x);return q;},in:(c,l)=>{xs=xs.filter(r=>l.includes(r[c]));return q;},get filas(){return xs;}};return q;};
 let actual={o:1},falla=null;const pend=[],leidas=[];
 v.PLATINUM_PERSONAL={contexto:()=>actual,vigente:c=>c===actual,leer:(t,k,f)=>new Promise((res,rej)=>{leidas.push(t);
  pend.push({res:()=>falla?rej(Error(falla)):res({filas:f(consulta(t==='historial_laboral_efectivo'?todasFilas():[])).filas})});})};
 const drenar=async()=>{for(let i=0;i<20;i++){const xs=pend.splice(0);for(const x of xs)x.res();await new Promise(r=>setImmediate(r));}};
 const $=id=>document.getElementById(id),txt=()=>$('modals').textContent.replace(/\s+/g,' ');
 const p=v.openMovimientos(32);
 ok($('mov-estado')&&txt().includes('Consultando historial laboral'),'estado de carga mientras lee el historial');
 await drenar();await p;
 ok(leidas.length>0&&leidas.every(t=>t==='historial_laboral_efectivo'),'sólo lee historial_laboral_efectivo');
 ok(txt().includes('SEMANA 32')&&txt().includes('baja 03/11/2026')&&txt().includes('reingresó 10/11/2026'),'S32 muestra la baja del caso 501 con su reingreso posterior');
 ok(!$('mov-aviso'),'sin aviso cuando el historial se leyó');
 eq(v._MOVHIST.eventos.get('t501').map(e=>e.fecha),['2026-09-02','2026-11-03','2026-11-10','2026-12-01'],'eventos del caso 501 desde la lectura');
 const lh=X.leerHistorial(v.WORKERS.map(w=>w.id),'prueba');await drenar();
 eq((await lh).length,todasFilas().filter(h=>v.WORKERS.some(w=>w.id===h.trabajador_id)).length,'lee todo el historial de las fichas del centro');
 const n0=leidas.length;
 const pr=v.openMovimientos(33,'',true);
 eq(leidas.length,n0,'◀ ▶ reutiliza el historial (sin otra lectura)');await drenar();await pr;
 ok(txt().includes('SEMANA 33')&&txt().includes('reingresó 10/11/2026 · alta original 02/09/2026 · baja previa 03/11/2026'),'S33: reingreso del caso 501 con la baja previa correcta');
 ok(/onclick="openMovimientos\(32,window\._MOVCONTR,true\)"/.test($('modals').innerHTML),'navegación con reutilización');
 v.openMovimientos(32,'',true);v.exportMovimientos();
 const bajasExcel=v.QA.rows.filter(r=>r[0]==='BAJA').map(r=>[r[1],r[5],r[7]]);
 eq(bajasExcel,[[55,'03/11/2026',999],[501,'03/11/2026','']],'Excel S32: la baja del caso 501 con su fecha y sin el finiquito de otro ciclo');
 v.window.open=()=>({document:{write:h=>v.QA.pdf=h,close:()=>{}}});v.exportMovimientosPDF();
 ok(v.QA.pdf.includes('03/11/2026')&&v.QA.pdf.includes('FICTICIA PRUEBA PERSONA 501'),'PDF S32 con la baja del caso 501');
 // Días propios: la ventana, el Excel y el PDF dicen qué fechas lleva quien aparece fuera de las del centro.
 ok(!/su nómina del/.test(txt()+v.QA.pdf+v.QA.rows[0][0]),'sin días propios no se agrega nada');v.window.PLATINUM_PERIODOS={resolver:()=>null,estricto:()=>false,propio:(o,t,{semana})=>t==='t55'&&semana===32?{desde:'2026-11-02',hasta:'2026-11-10'}:null};
 v.openMovimientos(32,'',true);ok(/1 persona lleva su nómina del 02\/11\/2026 al 10\/11\/2026/.test(txt()),txt().slice(0,300));v.exportMovimientos();v.exportMovimientosPDF();ok(/1 PERSONA LLEVA SU NÓMINA DEL 02\/11\/2026 AL 10\/11\/2026/.test(v.QA.rows[0][0])&&/1 persona lleva su nómina del 02\/11\/2026 al 10\/11\/2026/.test(v.QA.pdf),v.QA.rows[0][0]);
 vm.runInContext("DESC=[{id:'d1',trabajador_id:'t55',obra_id:OBRA.id,tipo:'FALTA',activo:true,recurrente:false,semana:'S32',monto:100,ajustes_semana:{}}]",v);v.exportMovimientos();ok(/^INCIDENCIAS APLICADAS.*1 PERSONA LLEVA SU NÓMINA DEL 02\/11\/2026 AL 10\/11\/2026/.test(v.QA.rows[0][0]),v.QA.rows[0][0]);vm.runInContext('DESC=[]',v);v.window.PLATINUM_PERIODOS=undefined;
 // Respuesta tardía: cerrar la ventana antes de que llegue el historial no la vuelve a abrir.
 const p2=v.openMovimientos(32);v.closeModal();await drenar();await p2;
 eq($('modals').innerHTML,'','respuesta tardía descartada al cerrar');
 // Cambio de centro con la lectura pendiente: se descarta.
 const p3=v.openMovimientos(32);vm.runInContext("OBRA={id:'OBRA-OTRA',nombre:'OTRA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'}",v);await drenar();await p3;
 ok($('mov-estado'),'la respuesta del centro anterior no pinta la otra obra');
 vm.runInContext(`OBRA={id:${JSON.stringify(O)},nombre:'OBRA DE PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'}`,v);
 // Contexto distinto (otro usuario o empresa): no reutiliza.
 actual={o:2};const n1=leidas.length;const p4=v.openMovimientos(33,'',true);await drenar();await p4;
 ok(leidas.length>n1,'con otro contexto vuelve a leer');
 // Lectura fallida: ficha vigente con aviso visible y Reintentar; Excel sin historial.
 falla='permiso denegado';const p5=v.openMovimientos(32);await drenar();await p5;
 ok($('mov-aviso')&&txt().includes('No se pudo consultar el historial laboral: permiso denegado')&&/openMovimientos\(32,window\._MOVCONTR\)"/.test($('mov-aviso').innerHTML),'aviso con el motivo y Reintentar');
 ok(!txt().includes('reingresó 10/11/2026'),'sin historial sólo muestra la ficha vigente');
 v.exportMovimientos();eq(v.QA.rows.filter(r=>r[0]==='BAJA').map(r=>r[1]),[55],'Excel sin historial: sólo ficha');
 falla=null;const p6=v.openMovimientos(32);await drenar();await p6;
 ok(!$('mov-aviso')&&txt().includes('reingresó 10/11/2026'),'Reintentar con éxito recupera los ciclos anteriores');
 // Sin el módulo de historial: aviso, no excepción.
 const guardado=v.PLATINUM_PERSONAL;v.PLATINUM_PERSONAL=undefined;await v.openMovimientos(32);
 ok($('mov-aviso')&&txt().includes('No cargó el módulo de historial laboral'),'sin módulo de lectura: aviso');v.PLATINUM_PERSONAL=guardado;
 terminado=true;console.log('PASS movimientos con historial: '+comprobaciones+' comprobaciones · baja → reingreso → baja (S32/S33), dos reingresos, misma semana, alta restituida, revertidas, contratista, pendientes, reutilización, respuestas tardías, aviso y Excel/PDF. Sin red ni escrituras.');
})().catch(e=>{console.error(e);process.exit(1);});
