// «Personal por semana» (101-personal-semana.js): código real del módulo (con el reporte IDSE, 100, del que reutiliza la
// reconstrucción del historial), Excel real (xlsx-js-style), DOM sintético (linkedom) y datos ficticios. Sin red ni escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
const idse=fs.readFileSync('frontend/modulos/100-reporte-idse.js','utf8');
const fuente=fs.readFileSync('frontend/modulos/101-personal-semana.js','utf8');
let comprobaciones=0;const ok=(c,m)=>{assert(c,m);comprobaciones++;};const plano=x=>x===undefined?null:JSON.parse(JSON.stringify(x));const eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);comprobaciones++;};

/* ---------- Simulador: fichas con historial efectivo (forma de historial_laboral_efectivo + COLS_HIST del módulo) ---------- */
let hid=5000,reloj=Date.parse('2026-07-08T12:00:00Z');
const ts=dia=>dia?new Date(Date.parse(dia+'T18:00:00Z')+(hid%50)*1000).toISOString():new Date(reloj+=60000).toISOString();
const fila=(tid,accion,a,d,cuando)=>({id:++hid,obra_id:d.obra_id,trabajador_id:tid,accion,fecha:ts(cuando),
 alta:d.fecha_alta??null,baja:d.fecha_baja??null,re:d.fecha_reingreso??null,est:d.estatus??null,obra:d.obra_id??null,
 a_alta:a?.fecha_alta??null,a_baja:a?.fecha_baja??null,a_re:a?.fecha_reingreso??null,a_est:a?.estatus??null,a_obra:a?.obra_id??null,
 reversion:null,c:d.contratista??null,a_c:a?a.contratista??null:null,
 despues:d.observaciones??'',antes:a?.observaciones??''});
class P{
 constructor(id,obra,datos,cuando){this.w={id,obra_id:obra,no_trab:Number(String(id).replace(/\D/g,''))||0,estatus:'ACTIVO',fecha_alta:null,fecha_baja:null,fecha_reingreso:null,
  eliminado:false,observaciones:'',contratista:'MG',...datos};this.hist=[fila(id,'ALTA',null,{...this.w},cuando)];}
 cambiar(c,cuando,accion){const a={...this.w};Object.assign(this.w,c);
  const acc=accion||(a.estatus!=='BAJA'&&this.w.estatus==='BAJA'?'BAJA':a.estatus==='BAJA'&&this.w.estatus!=='BAJA'?'REACTIVACION':'MODIFICACION');
  const h=fila(this.w.id,acc,a,{...this.w},cuando);this.hist.push(h);return h;}
 baja(f,cuando){return this.cambiar({estatus:'BAJA',fecha_baja:f},cuando||f);}
}
const O='OBRA-INF',J='OBRA-JAR',OF='OBRA-OFI';
const OBRAS=[{id:O,nombre:'INFONAVIT PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',semana_base:null},
 {id:J,nombre:'JARDINES PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-06-15',semana_base:null}];

const ctx={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt,isFinite};ctx.globalThis=ctx;ctx.window=ctx;
vm.createContext(ctx);vm.runInContext(fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8').match(/^const fechaMexico=.*$/m)[0],ctx);vm.runInContext(idse,ctx);vm.runInContext(fuente,ctx);
const I=ctx.PLATINUM_IDSE,S=ctx.PLATINUM_PERSONAL_SEMANA;
ok(S&&typeof S.plantilla==='function'&&typeof S.abrir==='function','módulo cargado');
const SEM=I.semanasCentro({periodos:[],estricto:false,base:'2026-03-30'});
const semana=n=>SEM.find(s=>s.numero===n);

/* ---------- Población ficticia del centro ---------- */
const gente=[];const nueva=(...a)=>{const p=new P(...a);gente.push(p);return p;};
// Semanas 1–3: sólo 2 personas (LEO). Altas reales del 30/03, capturadas en la carga inicial del 08/07.
nueva('t1',O,{fecha_alta:'2026-03-30',contratista:'LEO'});nueva('t2',O,{fecha_alta:'2026-03-30',contratista:'LEO'});
// Semana 4: llegan 5 de MG y 3 de ARACELI.
for(let i=0;i<5;i++)nueva('m'+i,O,{fecha_alta:'2026-04-20',contratista:'MG'});
for(let i=0;i<3;i++)nueva('a'+i,O,{fecha_alta:'2026-04-22',contratista:'ARACELI'});
// Baja en semana 6 (miércoles): cuenta en la semana 6 y ya no en la 7.
gente.find(p=>p.w.id==='m0').baja('2026-05-06');
// Alta y baja el mismo día (lunes de la semana 8): no llegó a trabajar.
nueva('x1',O,{fecha_alta:'2026-05-18',contratista:'MG'}).baja('2026-05-18');
// Cambio de contratista a mitad: ARACELI → MG capturado el 2026-05-13 (semana 7).
gente.find(p=>p.w.id==='a0').cambiar({contratista:'MG'},'2026-05-13');
// Transferencia con antigüedad: alta de 2019, llega el 2026-05-27 (semana 9) según observaciones.
const tr=nueva('t9',OF,{fecha_alta:'2019-02-01',contratista:'PLATINUM'},'2026-05-20');
tr.cambiar({obra_id:O,observaciones:'TRANSFERIDO DE OFICINA EL 2026-05-27'},'2026-05-29');
// Ida y vuelta el mismo día (ida a INFONAVIT y salida a Jardines minutos después): nunca estuvo en INFONAVIT.
const ida=nueva('t10',OF,{fecha_alta:'2025-09-01',contratista:'CATALINO'},'2026-07-08');
ida.cambiar({obra_id:O},'2026-07-30');ida.cambiar({obra_id:J},'2026-07-30');
// Baja deshecha: baja del 2026-06-08 y reactivación sin fecha de reingreso; la ficha sigue ACTIVA desde su alta.
const desh=nueva('t11',O,{fecha_alta:'2026-05-04',contratista:'MG'});desh.baja('2026-06-08','2026-06-09');desh.cambiar({estatus:'ACTIVO',fecha_baja:null},'2026-06-10');
// Regreso de Jardines con la baja original recapturada (fecha anterior a la llegada): no vuelve a contar.
const reg=nueva('t12',O,{fecha_alta:'2026-04-20',contratista:'MG'});reg.baja('2026-05-04','2026-05-05');
reg.cambiar({estatus:'ACTIVO',fecha_reingreso:'2026-06-15'},'2026-06-15');reg.cambiar({obra_id:J},'2026-06-15');
reg.cambiar({obra_id:O},'2026-06-24');reg.cambiar({estatus:'BAJA',fecha_baja:'2026-05-04',fecha_reingreso:null},'2026-06-24','BAJA');
// Ficha eliminada (último movimiento ELIMINACION): no cuenta.
const elim=nueva('t13',O,{fecha_alta:'2026-04-20',contratista:'MG'});elim.hist.push({...fila('t13','ELIMINACION',{...elim.w},{...elim.w})});
// Salida a otro centro: la persona deja INFONAVIT el día anterior al cambio (2026-06-01 → último día 2026-05-31).
const sale=nueva('t14',O,{fecha_alta:'2026-04-27',contratista:'LEO'});sale.cambiar({obra_id:J},'2026-06-01');

const todasFilas=()=>gente.flatMap(p=>p.hist);
const fichas=()=>gente.filter(p=>p.w.id!=='t13').map(p=>({...p.w}));
const observaciones=new Map(todasFilas().filter(h=>h.a_obra&&h.obra&&h.a_obra!==h.obra).map(h=>[String(h.id),{despues:h.despues,antes:h.antes}]));
const calc=hasta=>S.plantilla({obraId:O,filas:todasFilas(),fichas:fichas(),observaciones,semanas:SEM,hasta});
const r=calc('2026-07-31');
const fila_=n=>r.semanas.find(x=>x.semana.numero===n);
const tot=n=>fila_(n).total,porC=n=>Object.fromEntries(fila_(n).contratistas.map(c=>[c.nombre,c.total]));

/* ---------- Totales semana a semana ---------- */
eq([tot(1),tot(2),tot(3)],[2,2,2],'semanas 1–3: sólo las 2 personas registradas');
eq(porC(1),{LEO:2},'semana 1: desglose por contratista');
// Semana 4: 2 LEO + 5 MG + 3 ARACELI + t12 (MG, alta 20/04) = 11; t13 eliminada no cuenta.
eq([tot(4),porC(4)],[11,{MG:6,ARACELI:3,LEO:2}],'semana 4: llegan MG y ARACELI; la ficha eliminada no cuenta');
eq([fila_(4).altas,fila_(4).bajas],[9,0],'semana 4: 9 altas');
// Semana 5: + t14 (LEO, 27/04) = 12.
eq([tot(5),porC(5).LEO],[12,3],'semana 5: llega t14 (LEO)');
// Semana 6: + t11 (04/05); bajas m0 (06/05) y t12 (04/05) cuentan aún en la semana 6.
eq([tot(6),fila_(6).altas,fila_(6).bajas],[13,1,2],'semana 6: las bajas cuentan en su semana');
eq(tot(7),11,'semana 7: ya sin las 2 bajas');
eq(porC(7),{MG:6,LEO:3,ARACELI:2},'semana 7: a0 pasó de ARACELI a MG (cambio capturado en la semana)');
eq(porC(6).ARACELI,3,'semana 6: a0 aún era de ARACELI');
eq([tot(8),fila_(8).mismo_dia],[11,1],'semana 8: alta y baja el mismo día no cuenta (se informa aparte)');
eq([tot(9),porC(9).PLATINUM,fila_(9).altas],[12,1,1],'semana 9: la transferencia llega por la fecha de observaciones, no por su alta de 2019');
eq([porC(9).LEO,tot(10),porC(10).LEO],[3,11,2],'semana 10: t14 salió a otro centro el 31/05 (día anterior al cambio)');
eq(tot(11),11,'semana 11: t11 sigue contando (su baja del 08/06 se deshizo; la ficha manda)');
eq(tot(13),11,'semana 13: t12 regresó de Jardines con su baja original recapturada: no vuelve a contar');
eq(tot(18),11,'semana 18: la ida y vuelta del mismo día (t10) no cuenta');
ok(!r.contratistas.includes('CATALINO'),'CATALINO no aparece en el centro');
eq([r.personas,r.mismo_dia,r.papelera,r.omitidas],[14,1,1,0],'personas distintas, sólo-mismo-día, eliminadas y semanas omitidas');
ok(r.semanas.every(x=>x.contratistas.reduce((a,c)=>a+c.total,0)===x.total),'el desglose por contratista siempre suma el total');
eq([r.semanas.length,r.semanas.at(-1).semana.numero,r.semanas.at(-1).en_curso],[18,18,true],'desde la semana 1 hasta la semana en curso');
eq(calc('2026-12-10').semanas.length,37,'se actualiza con las semanas posteriores');

/* ---------- Núcleo: casos puntuales ---------- */
eq(S.tramosPersona({obraId:O,eventos:[{tipo:'ALTA',subtipo:'ALTA',fecha:'2026-05-04',obra_id:O,id:'h1:alta',historial_id:1},{tipo:'BAJA',subtipo:'BAJA',fecha:'2026-05-04',obra_id:O,id:'h2',historial_id:2}]}).tramos,
 [['2026-05-04','2026-05-04']],'alta y baja el mismo día: tramo de un día');
eq(S.tramosPersona({obraId:O,cambios:[{historial_id:10,de:'X',a:O,capturado:'2026-07-30T10:00:00Z'},{historial_id:11,de:O,a:'Y',capturado:'2026-07-30T10:05:00Z'}]}).tramos,
 [],'llegó y salió el mismo día por cambio de centro: sin tramo');
eq(S.tramosPersona({obraId:O,eventos:[{tipo:'ALTA',subtipo:'ALTA',fecha:'2026-05-04',obra_id:O,id:'h1:alta',historial_id:1},{tipo:'BAJA',subtipo:'BAJA',fecha:'2026-06-01',obra_id:O,id:'h2',historial_id:2}],
 ficha:{obra_id:O,estatus:'ACTIVO',fecha_alta:'2026-05-04'}}).tramos,[['2026-05-04',null]],'ficha ACTIVA con la última baja vigente: la baja se deshizo');
eq(S.tramosPersona({obraId:O,eventos:[{tipo:'ALTA',subtipo:'ALTA',fecha:'2026-05-04',obra_id:O,id:'h1:alta',historial_id:1},{tipo:'BAJA',subtipo:'BAJA',fecha:'2026-06-01',obra_id:O,id:'h2',historial_id:2}],
 ficha:{obra_id:O,estatus:'ACTIVO',fecha_alta:'2026-05-04',fecha_reingreso:'2026-07-06'}}).tramos,[['2026-05-04','2026-06-01'],['2026-07-06',null]],'ficha ACTIVA con reingreso posterior: nuevo tramo');
eq(S.tramosPersona({obraId:O,eventos:[{tipo:'ALTA',subtipo:'ALTA',fecha:'2026-05-04',obra_id:O,id:'h1:alta',historial_id:1}],
 ficha:{obra_id:O,estatus:'BAJA',fecha_alta:'2026-05-04',fecha_baja:'2026-06-03'}}).tramos,[['2026-05-04','2026-06-03']],'ficha en BAJA con tramo abierto: se cierra en su fecha de baja');
eq(S.tramosPersona({obraId:O,eventos:[{tipo:'ALTA',subtipo:'ALTA',fecha:'2026-05-04',obra_id:O,id:'h1:alta',historial_id:1},{tipo:'REINGRESO',subtipo:'REINGRESO',fecha:'2026-05-04',obra_id:O,id:'h3',historial_id:3},{tipo:'BAJA',subtipo:'BAJA',fecha:'2026-06-01',obra_id:O,id:'h2',historial_id:2}],
 ficha:{obra_id:'OTRA',estatus:'ACTIVO'}}).tramos,[['2026-05-04','2026-06-01']],'reingreso encimado se funde; ficha en otro centro no reabre');
{const ev=(t,sub,f,h,extra={})=>({tipo:t,subtipo:sub,fecha:f,obra_id:O,id:'h'+h,historial_id:h,capturado:'2026-10-2'+(h%10)+'T12:00:00Z',...extra});
 eq(S.tramosPersona({obraId:O,eventos:[ev('ALTA','ALTA','2026-08-03',1),ev('BAJA','BAJA','2026-10-12',2),ev('ALTA','REINGRESO',null,3,{motivo:'REACTIVACION_SIN_FECHA'}),ev('BAJA','BAJA','2026-10-19',4)],
  ficha:{obra_id:O,estatus:'BAJA',fecha_alta:'2026-08-03',fecha_baja:'2026-10-19'}}).tramos,[['2026-08-03','2026-10-19']],'reactivación sin fecha deshace la baja anterior; vale la baja posterior');
 eq(S.tramosPersona({obraId:O,eventos:[ev('ALTA','ALTA','2026-10-19',11),ev('BAJA','BAJA','2026-10-19',12),ev('ALTA','REINGRESO',null,13,{motivo:'REACTIVACION_SIN_FECHA'}),ev('BAJA','BAJA','2026-10-19',14),ev('ALTA','REINGRESO','2026-11-09',15),ev('BAJA','BAJA','2026-11-23',16)],
  ficha:{obra_id:O,estatus:'BAJA',fecha_alta:'2026-10-19',fecha_baja:'2026-11-23',fecha_reingreso:'2026-11-09'}}).tramos,[['2026-10-19','2026-10-19'],['2026-11-09','2026-11-23']],'baja recapturada después de la reactivación vuelve a cerrar el mismo día');
 eq(S.tramosPersona({obraId:O,eventos:[ev('ALTA','ALTA','2026-08-03',21),ev('ALTA','REINGRESO',null,22,{motivo:'REACTIVACION_SIN_FECHA'})]}).excepciones,[],'reactivación sin fecha resuelta: no es excepción');}
{const SEM2=I.semanasCentro({periodos:[],estricto:false,base:'2026-03-02'});
 const r2=S.plantilla({obraId:O,filas:todasFilas(),fichas:fichas(),observaciones,semanas:SEM2,hasta:'2026-07-31'});
 eq([r2.omitidas,r2.semanas[0].semana.numero,r2.semanas[0].total],[4,5,2],'semanas iniciales sin personal omitidas; la numeración del centro se conserva');
 eq(S.plantilla({obraId:'VACIO',filas:[],fichas:[],semanas:SEM,hasta:'2026-07-31'}).semanas,[],'centro sin personal: sin semanas');}
eq(S.tramosPersona({obraId:O,eventos:[{tipo:'ALTA',subtipo:'ALTA',fecha:'fecha mala',obra_id:O,id:'h1:alta',historial_id:1}]}).excepciones.length,1,'fecha inválida: excepción');
{const linea=S.lineaContratista([{accion:'ALTA',fecha:'2026-04-01T00:00:00Z',c:'LEO'},{accion:'MODIFICACION',fecha:'2026-06-10T00:00:00Z',c:'MG',a_c:'LEO'},{accion:'MODIFICACION',fecha:'2026-07-01T00:00:00Z',c:null,a_c:null}],{contratista:'MG'});
 eq([linea('2026-05-01'),linea('2026-06-10'),linea('2026-08-01')],['LEO','MG','MG'],'contratista vigente por fecha; fila sin dato no lo cambia');
 eq(S.lineaContratista([],{contratista:''})('2026-05-01'),'SIN CONTRATISTA','sin historial ni contratista');}
assert.throws(()=>S.plantilla({obraId:O,semanas:SEM,hasta:'2026-02-30'}),/inválida/);comprobaciones++;

/* ---------- Excel ---------- */
const leerLibro=wb=>XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}));
const wb=leerLibro(S.libro(XLSX,OBRAS[0],r)),ws=wb.Sheets['Personal por semana'];
eq(wb.SheetNames,['Personal por semana'],'Excel de una hoja');
const enc=XLSX.utils.sheet_to_json(ws,{header:1})[1];
eq(enc,['SEMANA','DESDE','HASTA','TOTAL','ALTAS','BAJAS','ARACELI','LEO','MG','PLATINUM','ALTA Y BAJA EL MISMO DÍA (NO CUENTAN)'],'columnas: totales, un contratista por columna y las del mismo día');
const rows=XLSX.utils.sheet_to_json(ws,{header:1}).slice(2);
eq(rows.length,18,'una fila por semana');
eq(rows[0].slice(0,4),['Semana 1','2026-03-30','2026-04-05',2],'semana 1 en el Excel');
eq(rows[7][3]+'/'+rows[7][10],'11/1','semana 8: total y alta-baja del mismo día');
ok(rows.every((x,i)=>x[3]===r.semanas[i].total&&x.slice(6,10).reduce((a,b)=>a+b,0)===x[3]),'el Excel coincide con la vista y los contratistas suman el total');
ok(rows.at(-1)[0].endsWith('(en curso)'),'semana en curso marcada');
ok(!/\.(insert|update|upsert|delete)\(|\.rpc\(/.test(fuente),'el módulo no escribe ni invoca RPC');

/* ---------- Vista: lectura paginada simulada, semanas desplegables, orden, Excel y respuesta tardía ---------- */
(async()=>{
 const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div></body></html>');
 const v={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt,isFinite,document,XLSX};v.globalThis=v;v.window=v;
 vm.createContext(v);
 vm.runInContext('var OBRA=null;function modal(h,w){document.getElementById("modals").innerHTML=\'<div class="overlay"><div class="modal \'+w+\'">\'+h+\'</div></div>\';}function closeModal(){document.getElementById("modals").innerHTML="";}function toast(m,c){(globalThis.TOASTS=globalThis.TOASTS||[]).push([m,c]);}function semanaBaseObra(o){return o.semana_base||o.fecha_inicio||"2026-03-30";}',v);
 vm.runInContext(fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8').match(/^const fechaMexico=.*$/m)[0],v);vm.runInContext(idse,v);vm.runInContext(fuente,v);
 // Consulta simulada: select/eq/in sobre tablas en memoria; cada lectura queda pendiente hasta drenar.
 const consulta=filas=>{let xs=filas.slice();const q={select:()=>q,eq:(c,x)=>{xs=xs.filter(r=>r[c]===x);return q;},in:(c,l)=>{xs=xs.filter(r=>l.includes(r[c]));return q;},get filas(){return xs;}};return q;};
 const tablas=()=>({trabajadores:fichas(),historial:todasFilas().map(h=>({id:h.id,trabajador_id:h.trabajador_id,obra_id:h.obra_id,accion:h.accion,despues:h.despues,antes:h.antes})),historial_laboral_efectivo:todasFilas()});
 let actual={};const pend=[],leidas=[];
 v.PLATINUM_PERSONAL={contexto:()=>actual,vigente:c=>c===actual,leer:(t,k,f)=>new Promise(res=>{leidas.push(t);pend.push({k,res:()=>res({filas:f(consulta(tablas()[t]||[])).filas})});})};
 v.PLATINUM_PERIODOS={estricto:()=>false,fechaLocal:()=>'2026-07-31',cargar:async()=>({periodos:[]})};
 const drenar=async()=>{for(let i=0;i<40;i++){const xs=pend.splice(0);for(const x of xs)x.res();await new Promise(r=>setImmediate(r));if(!pend.length&&i>3)break;}};
 const $=id=>document.getElementById(id);
 vm.runInContext('OBRA=globalThis.OBRA_P',Object.assign(v,{OBRA_P:OBRAS[0]}));actual={o:1};
 v.PLATINUM_PERSONAL_SEMANA.abrir();
 ok($('ps-estado').textContent.includes('Consultando')&&$('ps-excel').disabled,'estado de carga y Excel deshabilitado');
 // Cambio de centro con la lectura pendiente: la respuesta tardía se descarta.
 vm.runInContext('OBRA=globalThis.OBRA_P',Object.assign(v,{OBRA_P:OBRAS[1]}));actual={o:2};
 v.PLATINUM_PERSONAL_SEMANA.abrir();await drenar();
 eq(v.PLATINUM_PERSONAL_SEMANA._estado().obra.id,J,'respuesta tardía del centro anterior descartada');
 vm.runInContext('OBRA=globalThis.OBRA_P',Object.assign(v,{OBRA_P:OBRAS[0]}));actual={o:3};
 v.PLATINUM_PERSONAL_SEMANA.abrir();await drenar();
 ok(leidas.includes('historial_laboral_efectivo')&&leidas.every(t=>['trabajadores','historial','historial_laboral_efectivo'].includes(t)),'sólo lecturas del padrón y su historial');
 const semanasVista=[...document.querySelectorAll('#ps-lista details.ps-semana')];
 eq(semanasVista.length,18,'una sección desplegable por semana');
 ok(semanasVista.every(d=>!d.open),'las semanas inician contraídas');
 ok(semanasVista.every(d=>d.querySelector('summary .ps-chev')),'indicador de sección desplegable');
 const resumen=d=>d.querySelector('summary').innerHTML.replace(/<[^>]+>/g,' ').replace('▸','').replace(/\s+/g,' ').trim();
 ok(!resumen(semanasVista[0]).includes('trabajadores ·'),'semana 1 sin separador suelto');
 ok(resumen(semanasVista[0]).startsWith('Semana 1 30 mar – 5 abr 2026 2 trabajadores'),'semana 1: 2 trabajadores');
 ok(resumen(semanasVista[3]).includes('11 trabajadores')&&resumen(semanasVista[3]).includes('+9 vs anterior'),'semana 4 con la variación');
 const desglose=d=>[...d.querySelectorAll('tbody tr')].map(tr=>[tr.children[0].textContent,tr.children[1].textContent]);
 eq(desglose(semanasVista[3]),[['MG','6'],['ARACELI','3'],['LEO','2']],'desglose por contratista dentro de la semana');
 ok(semanasVista[7].textContent.includes('1 alta dada de baja el mismo día'),'semana 8: aviso del alta y baja del mismo día');
 ok(semanasVista.at(-1).textContent.includes('En curso'),'semana en curso señalada');
 ok($('ps-estado').textContent.startsWith('18 semana(s) del centro · 14 persona(s)'),'estado con semanas y personas');
 ok($('ps-resumen').textContent.includes('11')&&$('ps-resumen').textContent.includes('Máximo'),'resumen: semana actual y máximo');
 ok(!$('ps-notas').hidden&&$('ps-notas').textContent.includes('eliminados'),'notas del cálculo visibles');
 $('ps-abrir').onclick();ok([...document.querySelectorAll('#ps-lista details')].every(d=>d.open),'desplegar todas');
 $('ps-cerrar').onclick();ok([...document.querySelectorAll('#ps-lista details')].every(d=>!d.open),'contraer todas');
 $('ps-orden').onclick();
 ok(resumen(document.querySelector('#ps-lista details')).startsWith('Semana 18'),'más recientes primero');
 $('ps-orden').onclick();ok(resumen(document.querySelector('#ps-lista details')).startsWith('Semana 1 '),'semana 1 primero');
 const escritos=[];v.XLSX={...XLSX,writeFile:(w,n)=>escritos.push({w,n})};
 $('ps-excel').onclick();
 eq(escritos.map(x=>x.n),['PERSONAL_POR_SEMANA_INFONAVIT_PRUEBA.xlsx'],'descarga del Excel con el nombre del centro');
 eq(XLSX.utils.sheet_to_json(leerLibro(escritos[0].w).Sheets['Personal por semana'],{header:1}).length,20,'Excel: título, encabezado y 18 semanas');
 ok(!pend.length,'sin lecturas pendientes');
 console.log('PASS personal por semana: '+comprobaciones+' comprobaciones · semanas 1–3 con 2 personas, crecimiento y desglose por contratista, transferencias por fecha de llegada, idas y vueltas del mismo día, bajas deshechas, altas del mismo día, fichas eliminadas, Excel y vista desplegable. Sin red ni escrituras.');
})().catch(e=>{console.error(e);process.exit(1);});
