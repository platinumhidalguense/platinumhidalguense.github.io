// Vacaciones y prima para NOI (110-vacaciones-noi.js): núcleo real, Excel real releído, cotejo de números con recibos y lecturas.
// Datos ficticios. Sin red, sin Supabase y sin escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),XLSX=require('xlsx-js-style');
const leer=x=>fs.readFileSync('frontend/modulos/'+x,'utf8'),fuente=leer('110-vacaciones-noi.js');
let n=0;const plano=x=>x===undefined?null:JSON.parse(JSON.stringify(x));
const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);n++;};
const c={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,RegExp};c.globalThis=c;c.window=c;vm.createContext(c);
vm.runInContext(leer('109-exportacion-faltas-noi.js'),c);vm.runInContext(fuente,c);
vm.runInContext(leer('33-finiquitos.js').match(/^function diasVacaciones.*$/m)[0],c);
const V=c.PLATINUM_VACACIONES_NOI,S={desde:'2026-12-21',hasta:'2026-12-27'},Q={desde:'2026-12-16',hasta:'2026-12-31',periodicidad:'QUINCENAL'};
const ficha=(id,no,x={})=>({id,obra_id:'P1',eliminado:false,estatus:'ACTIVO',no_trab:no,nombres:'NOMBRE '+id,primer_apellido:'PATERNO',segundo_apellido:'MATERNO',fecha_alta:'2024-02-01',fecha_baja:null,fecha_reingreso:null,periodo_pago:'SEMANAL',...x});
let k=0;const vac=(id,d,h,dias,x={})=>({id:'v'+(++k),trabajador_id:id,obra_id:'P1',tipo:'VACACIONES',fecha_inicio:d,fecha_fin:h,dias,notas:'',activo:true,created_at:'2026-12-01T12:00:00Z',...x});
const festivo=f=>f.endsWith('-12-25')||f.endsWith('-01-01');
const correr=(vacaciones,fichas=[ficha('a',10)],x={})=>V.construir({obraId:'P1',semana:S,vacaciones,fichas,festivo,...x});
const f=r=>r.filas.map(x=>[x.clave,x.antiguedad,x.desde,x.dias,x.pago,x.prima]),dd=r=>r.filas.map(x=>Number(x.desde.slice(8))),e=r=>r.excluidas.map(x=>[x.no,x.desde,x.hasta,x.motivo]);

/* ---------- Plantilla ---------- */
eq([V.HOJA,V.COLUMNAS.map(x=>x[1])],['Vacaciones',['Clave trabajador','Antigüedad ','Fecha de disfrute','Días de disfrute','Fecha de pago de PV','Días de Prima Vacacional']],'hoja y encabezados exactos de la plantilla, con su espacio final');
/* ---------- Renglones ---------- */
let r=correr([vac('a','2026-12-21','2026-12-24',4)]);
eq(f(r),[21,22,23,24].map(n=>[10,2,'2026-12-'+n,1,'2026-12-27',0.25]),'un renglón por día: prima de 25 %, pagada con esa nómina');
eq(dd(correr([vac('a','2026-12-24','2026-12-26',2)])),[24,26],'el descanso obligatorio no cuenta');
eq(dd(correr([vac('a','2026-12-19','2027-01-02',11)])),[21,22,23,24,26],'sólo los días de esta nómina');
r=correr([vac('a','2026-12-19','2027-01-02',11)],[ficha('a',10,{periodo_pago:'QUINCENAL'})],{semana:Q});eq([dd(r),r.filas[0].pago],[[19,21,22,23,24,26,28,29,30,31],'2026-12-31'],'quincena: el domingo tampoco cuenta y se paga al cierre');
eq(f(correr([vac('a','2026-12-21','2026-12-24',4)],[ficha('a',10,{fecha_alta:'2024-12-23'})])),[[10,1,'2026-12-21',1,'2026-12-27',0.25],[10,1,'2026-12-22',1,'2026-12-27',0.25],[10,2,'2026-12-23',1,'2026-12-27',0.25],[10,2,'2026-12-24',1,'2026-12-27',0.25]],'cumple años a media semana: cada día con su antigüedad');
eq([V.cumplidos('2024-12-23','2026-12-22'),V.cumplidos('2024-12-23','2026-12-23'),V.cumplidos('2024-02-29','2026-02-28'),V.cumplidos('','2026-01-01'),V.cumplidos('2026-12-23','2026-12-01')],[1,2,1,0,0],'años cumplidos por aniversario exacto');
eq(f(correr([vac('a','2026-12-21','2026-12-22',2)],[ficha('a',10,{fecha_alta:'2019-01-01',fecha_reingreso:'2025-06-02'})])),[[10,1,'2026-12-21',1,'2026-12-27',0.25],[10,1,'2026-12-22',1,'2026-12-27',0.25]],'la antigüedad corre desde el reingreso, como en la ficha');
eq(V.resumen(correr([vac('a','2026-12-24','2026-12-26',2),vac('b','2026-12-21','2026-12-21',1)],[ficha('a',10),ficha('b',11)]).filas),{renglones:3,personas:2,dias:3,prima:0.75},'resumen');
eq(correr([vac('a','2026-12-14','2026-12-19',6),vac('a','2026-12-27','2026-12-27',0)]),{filas:[],excluidas:[]},'de otra nómina o sin días laborables: nada');
eq(correr([vac('a','2026-12-21','2026-12-22',2,{tipo:'PERMISO CON GOCE'})]),{filas:[],excluidas:[]},'los permisos no son vacaciones');
/* ---------- Lo que se detiene ---------- */
eq(e(correr([vac('a','2026-12-21','2026-12-22',2)],[ficha('a',10,{fecha_alta:'2026-04-16'})])),[[10,'2026-12-21','2026-12-22','SIN_ANIO']],'adelantadas: NOI no las acepta');
eq(e(correr([vac('a','2026-12-21','2026-12-24',5)])),[[10,'2026-12-21','2026-12-24','DIAS']],'días registrados distintos de los laborables');
eq(e(correr([vac('a','2026-12-21','2026-12-24',4,{notas:'IMPORTADO CONTROL VACACIONES · 4 días gozados del periodo 2026'})])),[[10,'2026-12-21','2026-12-24','SIN_FECHAS']],'del control de vacaciones: sus fechas no son reales');
r=correr([vac('a','2026-10-05','2026-10-16',11),vac('a','2026-12-21','2026-12-24',4)],[ficha('a',10,{fecha_alta:'2025-10-01'})]);
eq([f(r),e(r)],[[[10,1,'2026-12-21',1,'2026-12-27',0.25]],[[10,'2026-12-22','2026-12-24','EXCEDE']]],'rebasa los 12 días de su primer año: sale hasta donde alcanza');
r=correr([vac('a','2026-02-02','2026-02-13',12,{notas:'IMPORTADO CONTROL VACACIONES · 12 días'}),vac('a','2026-12-21','2026-12-22',2)]);
eq([dd(r),e(r)],[[21,22],[]],'14 días del segundo año: 12 del control y 2 más caben justos');
eq(e(correr([vac('a','2026-02-02','2026-02-13',13,{notas:'IMPORTADO CONTROL VACACIONES · 13 días'}),vac('a','2026-12-21','2026-12-22',2)])),[[10,'2026-12-22','2026-12-22','EXCEDE']],'lo importado del control también cuenta');
eq(f(correr([vac('a','2026-01-05','2026-01-20',14),vac('a','2026-12-21','2026-12-22',2)])).length,2,'los días del año de servicio anterior no cuentan');
r=correr([vac('a','2026-12-21','2026-12-22',2),vac('a','2026-12-21','2026-12-22',2)]);
eq([f(r).length,e(r)],[2,[[10,'2026-12-21','2026-12-22','DUPLICADA']]],'dos registros iguales: sale una vez y se avisa');
r=correr([vac('a','2026-12-21','2026-12-22',2,{obra_id:'P0',created_at:'2026-11-01T00:00:00Z'}),vac('a','2026-12-21','2026-12-22',2)]);
eq([f(r).length,e(r)],[2,[[10,'2026-12-21','2026-12-22','EN_OTRO_CENTRO']]],'repetida en su centro anterior: sale la de este centro y no pide quitarla');
eq(e(correr([vac('a','2026-12-21','2026-12-22',2,{obra_id:'P0'})])),[[10,'2026-12-21','2026-12-22','DE_OTRO_CENTRO']],'registradas sólo en el centro anterior');
eq(e(correr([vac('a','2026-12-21','2026-12-24',4)],[ficha('a',10,{estatus:'BAJA',fecha_baja:'2026-12-22'})])),[[10,'2026-12-23','2026-12-24','BAJA']],'después de su baja');
eq(e(correr([vac('a','2026-12-21','2026-12-22',2)],[ficha('a',10,{fecha_alta:'2026-12-22'})]))[0],[10,'2026-12-21','2026-12-21','FUERA_DE_CONTRATO'],'antes de su ingreso');
eq([e(correr([vac('a','2026-12-27','2026-12-27',1)])),e(correr([vac('a','2026-12-25','2026-12-25',1)])),e(correr([vac('a','2026-12-20','2026-12-21',2)]))],[[[10,'2026-12-27','2026-12-27','DIAS']],[[10,'2026-12-25','2026-12-25','DIAS']],[[10,'2026-12-21','2026-12-21','DIAS']]],'registradas sólo en domingo o descanso obligatorio: también se dicen');
for(const [x,m] of [[{obra_id:'P2'},'OTRO_CENTRO'],[{eliminado:true},'SIN_FICHA'],[{no_trab:null},'SIN_NUMERO'],[{periodo_pago:'QUINCENAL'},'PERIODICIDAD']])eq([correr([vac('a','2026-12-21','2026-12-22',2)],[ficha('a',10,x)])].map(r=>[r.filas.length,r.excluidas[0].motivo]),[[0,m]],m);
eq(e(correr([vac('zz','2026-12-21','2026-12-22',2)])),[[null,'2026-12-21','2026-12-22','SIN_FICHA']],'sin ficha visible');
eq(correr([vac('a','2026-12-21','2026-12-22',2),vac('b','2026-12-21','2026-12-22',2)],[ficha('a',10),ficha('b',10)]).excluidas.map(x=>x.motivo),Array(4).fill('NUMERO_REPETIDO'),'misma clave en dos personas: ninguna sale');
const F=c.PLATINUM_FALTAS_NOI,falta=(id,d,x={})=>({id:id+d,obra_id:'P1',empleado_id:id,fecha_aplicacion:d,id_incidencia:2,clase:'AUSENCIA',estado:'APLICADO',created_at:'2026-12-22T15:00:00Z',...x});
const caso={id:'c1',obra_id:'P1',trabajador_id:'a',ramo_certificado:'ENFERMEDAD_GENERAL',tipo_certificado:'INICIAL',certificado_desde:'2026-12-24',certificado_hasta:'2026-12-24',folio_certificado:'AA000001',estado:'EN_SEGUIMIENTO'};
r=correr([vac('a','2026-12-21','2026-12-24',4)],undefined,{ocupados:F.ocupados(F.construir({obraId:'P1',semana:S,faltas:[falta('a','2026-12-22'),falta('a','2026-12-24'),falta('a','2026-12-23',{estado:'ANULADO'})],casos:[caso],fichas:[ficha('a',10)]}))});
eq([f(r).map(x=>[x[2],x[3]]),e(r).map(x=>[x[1],x[3]])],[[['2026-12-21',1],['2026-12-23',1]],[['2026-12-22','FALTA'],['2026-12-24','INCAPACIDAD']]],'un día con falta o incapacidad vigente no sale también como vacaciones');
r=correr([vac('a','2026-12-21','2026-12-22',2)],undefined,{ocupados:F.ocupados(F.construir({obraId:'P1',semana:S,faltas:[falta('a','2026-12-22',{retroactivo:true,desde_aplicacion:'2026-12-28',hasta_aplicacion:'2027-01-03'})],fichas:[ficha('a',10)]}))});
eq([dd(r),e(r)],[[21],[[10,'2026-12-22','2026-12-22','FALTA']]],'tampoco si la falta de ese día se descuenta en otra nómina');
r=correr([vac('a','2026-12-21','2026-12-24',4),vac('a','2026-12-22','2027-03-15',84,{tipo:'INCAPACIDAD'}),vac('a','2026-12-21','2026-12-22',2,{tipo:'PERMISO SIN GOCE'}),vac('a','2026-12-24','2026-12-24',1,{tipo:'INCAPACIDAD',activo:false})]);
eq([dd(r),e(r)],[[],[[10,'2026-12-21','2026-12-21','PERMISO'],[10,'2026-12-22','2026-12-24','INCAPACIDAD']]],'incapacidad o permiso sin goce registrados en la misma pantalla que las vacaciones');
eq(dd(correr([vac('a','2026-12-21','2026-12-22',2),vac('a','2026-11-02','2027-05-02',150,{tipo:'PERMISO CON GOCE'}),vac('a','2026-12-21','2026-12-22',2,{tipo:'INCAPACIDAD',activo:false})])),[21,22],'el permiso con goce (p. ej. lactancia, por horas) y lo quitado no detienen las vacaciones');
/* ---------- Reingresos ---------- */
{const w=ficha('a',10,{fecha_alta:'2018-03-01',fecha_baja:'2026-12-22',fecha_reingreso:'2026-12-24'});
 eq([dd(correr([vac('a','2026-12-21','2026-12-22',2)],[w])),e(correr([vac('a','2026-12-21','2026-12-22',2)],[w]))],[[],[[10,'2026-12-21','2026-12-22','REINGRESO']]],'del ciclo anterior: no dice que son adelantadas');
 eq(e(correr([vac('a','2026-12-21','2026-12-22',2,{activo:false})],[w])),[[10,'2026-12-21','2026-12-22','ANULADA']],'y si se quitaron, se sigue avisando');
 eq(e(correr([vac('a','2026-12-24','2026-12-24',1)],[w])),[[10,'2026-12-24','2026-12-24','SIN_ANIO']],'después del reingreso la antigüedad empieza de nuevo');}
/* ---------- Quitadas ---------- */
r=correr([vac('a','2026-12-21','2026-12-24',4,{activo:false}),vac('a','2026-12-23','2026-12-24',2)]);
eq([dd(r),e(r)],[[23,24],[[10,'2026-12-21','2026-12-22','ANULADA']]],'quitada y vuelta a capturar: sólo se borran en NOI los días que ya no van');
eq(correr([vac('a','2026-12-21','2026-12-22',2,{activo:false})],[ficha('a',10,{fecha_alta:'2026-04-16'})]).excluidas,[],'quitada que NOI nunca aceptó: sin aviso');
eq(e(correr([vac('a','2026-12-21','2026-12-22',2,{activo:false}),vac('a','2026-12-21','2026-12-22',3)])),[[10,'2026-12-21','2026-12-22','DIAS']],'quitada con otro registro vigente ese día: no se pide borrarla');
/* Importar dos veces: NOI actualiza por trabajador y fecha de disfrute, y quien captura borra lo que la pantalla pide. Debe quedar igual que la plataforma. */
{const q=x=>({...x,activo:false}),A=vac('a','2026-12-22','2026-12-24',3),B=vac('a','2026-12-21','2026-12-24',4),C=vac('a','2026-12-21','2026-12-22',2),D=vac('a','2026-12-23','2026-12-24',2),oc=(...ds)=>new Map(ds.map(d=>['a|2026-12-'+d,'FALTA']));
 const casos=[['se agrega un día al inicio',[[A]],[[q(A),B]]],['se quita un día del inicio',[[B]],[[q(B),A]]],['se recorta el final',[[B]],[[q(B),C]]],['dos registros se vuelven uno',[[C,D]],[[q(C),q(D),B]]],['uno se vuelve dos',[[B]],[[q(B),C,D]]],
  ['se quita la duplicada',[[B,{...B,id:'x'}]],[[q(B),{...B,id:'x'}]]],['se anula una falta de en medio',[[B],oc(22)],[[B]]],['se anula la falta del primer día',[[B],oc(21)],[[B]]],['se captura una falta después',[[B]],[[B],oc(21)]],['se quita todo',[[B]],[[q(B)]]],['se captura su baja',[[B]],[[B],null,{estatus:'BAJA',fecha_baja:'2026-12-22'}]],['baja y se vuelve a capturar',[[B]],[[q(B),C],null,{estatus:'BAJA',fecha_baja:'2026-12-22'}]],
  ['se quita y tiene baja y reingreso',[[B]],[[q(B)],null,{fecha_baja:'2026-12-20',fecha_reingreso:'2026-12-22'}]],
  ['se quita y queda la del control',[[B,vac('a','2026-12-21','2027-01-01',12,{notas:'IMPORTADO CONTROL VACACIONES · 12 días'})]],[[q(B),vac('a','2026-12-21','2027-01-01',12,{notas:'IMPORTADO CONTROL VACACIONES · 12 días'})]]],['se quita y queda la del centro anterior',[[B,{...B,id:'y',obra_id:'P0'}]],[[q(B),{...B,id:'y',obra_id:'P0'}]]]];
 for(const [m,[antes],[luego]] of casos.map(([m,a,b])=>[m,[a],[b]])){
  const noi=new Map(),importar=([v,o,w])=>{const r=correr(v,[ficha('a',10,{fecha_alta:'2020-02-01',...w})],{ocupados:o||new Map()});for(const x of r.filas)noi.set(x.desde,x.prima);for(const x of r.excluidas)if(['ANULADA','BAJA','FALTA','INCAPACIDAD','PERMISO'].includes(x.motivo))for(const f of [...noi.keys()])if(f>=x.desde&&f<=x.hasta)noi.delete(f);return r;};
  importar(antes);const r=importar(luego);eq([...noi].sort(),r.filas.map(x=>[x.desde,x.prima]),'segunda importación: '+m);
 }}
/* ---------- Excel ---------- */
{const filas=correr([vac('a','2026-12-24','2026-12-26',2)]).filas,ws=XLSX.read(XLSX.write(V.libro(XLSX,filas),{type:'buffer',bookType:'xlsx'}),{cellNF:true}).Sheets.Vacaciones;
 eq(XLSX.utils.sheet_to_json(ws,{header:1,raw:false}),[V.COLUMNAS.map(x=>x[1]),['10','2','24/12/2026','1','27/12/2026','0.25'],['10','2','26/12/2026','1','27/12/2026','0.25']],'Excel releído con sus formatos');
 eq([ws.C2.t,ws.F2.v,ws['!ref']],['n',0.25,'A1:F3'],'fechas y días como números');}
/* ---------- Números y fechas de alta según los recibos ---------- */
const recibo=(id,numero,hasta,x={},d={})=>({formato:'XML',documento_id:'d',trabajador_id:id,datos:{numero_empleado_documento:String(numero),hasta,ciclo_inicio_documento:'2024-02-01',resultado:{numero:String(numero)},...d},...x});
{const fichas=[ficha('a',53),ficha('b',54),ficha('d',55,{fecha_alta:'2026-12-21'})],filas=['a','b','d'].map((id,i)=>({trabajador_id:id,clave:53+i,nombre:id,desde:'2026-12-21',antiguedad:2}));
 let ev=V.evidencia([recibo('a',49,'2026-12-13',{},{resultado:{numero:'53'}}),recibo('b',54,'2026-12-13'),recibo('a',53,'2026-12-06')],fichas),q=V.cotejar({filas,excluidas:[]},ev);
 eq([q.filas.map(x=>x.clave),q.excluidas.map(x=>[x.clave,x.motivo,x.numeroNoi]),q.sinRecibo.map(x=>x.clave),ev.desfase],[[54,55],[[53,'NUMERO_NOI',49]],[55],true],'manda el recibo más reciente; quien no tiene recibo se señala');
 q=V.cotejar({filas,excluidas:[]},V.evidencia([recibo('otra',55,'2026-12-13'),recibo('a',53,'2026-12-13'),recibo('b',54,'2026-12-13')],fichas));
 eq(q.excluidas.map(x=>[x.clave,x.motivo]),[[55,'NUMERO_AJENO']],'sin recibo y con un número que NOI usa para otra persona');
 ev=V.evidencia([recibo('d',12,'2026-10-04')],fichas);eq([ev.de.has('d'),V.cotejar({filas:[filas[2]],excluidas:[]},ev).filas.length],[false,1],'el número de antes de su reingreso no se usa');
 ev=V.evidencia([recibo('x',49,'2026-12-13'),recibo('x',55,'2026-11-29')],fichas);eq(V.cotejar({filas:[filas[2]],excluidas:[]},ev).filas.length,1,'un número que NOI ya le cambió a otra persona queda libre');
 ev=V.evidencia([recibo('b',53,'2026-12-13'),recibo('a',53,'2026-12-06')],fichas);eq(V.cotejar({filas:[filas[0]],excluidas:[]},ev).excluidas.map(x=>x.motivo),['NUMERO_AJENO'],'tiene recibo con su número, pero uno más nuevo se lo da a otra persona');
 {const w=[ficha('a',90,{fecha_reingreso:'2026-12-14'})],fin=recibo('a',10,'2026-12-20',{},{concepto:'FINIQUITO'}),nom=recibo('a',90,'2026-12-20',{},{concepto:'NOMINA',ciclo_inicio_documento:'2026-12-14'});
  for(const xs of [[fin,nom],[nom,fin]])eq(V.evidencia(xs,w).de.get('a').numero,90,'el finiquito del ciclo anterior no dice su número actual, en cualquier orden');
  eq(V.evidencia([fin],w).de.size,0,'ni cuando es el único recibo');
  const futuro=[ficha('a',90,{fecha_reingreso:'2026-12-28'})];eq([V.evidencia([recibo('a',49,'2026-12-20')],futuro,'2026-12-27').de.get('a')?.numero,V.evidencia([recibo('a',49,'2026-12-20')],futuro,'2027-01-03').de.size],[49,0],'un reingreso posterior a la nómina elegida aún no cuenta en ella');}
 ev=V.evidencia([recibo('a',49,'2026-12-13',{documento_id:null}),recibo('a',49,'2026-12-13',{formato:'PDF'}),recibo('a','',''),recibo(null,7,'2026-12-13')],fichas);eq([ev.de.size,ev.dueno.size],[0,0],'sólo recibos XML registrados y con persona');
 ev=V.evidencia([recibo('a',53,'2026-12-13',{},{ciclo_inicio_documento:'2026-11-30'}),recibo('b',54,'2026-12-13',{},{ciclo_inicio_documento:'2024-02-05'})],fichas);
 eq(V.altasDistintas(filas,fichas,ev).map(x=>[x.clave,x.noi,x.ficha]),[[53,'2026-11-30','2024-02-01']],'avisa sólo si la fecha de NOI cambia los años cumplidos');}
eq(V.primasPagadas([{trabajador_id:'a',clave:10,nombre:'A',antiguedad:2}],[ficha('a',10)],[{trabajador_id:'a',periodo:2027,fecha_pago:'2026-02-06',activo:true},{trabajador_id:'a',periodo:2026,fecha_pago:'2025-02-06'},{trabajador_id:'a',periodo:2027,fecha_pago:'2026-03-06',activo:false}]).map(x=>[x.clave,x.fechas]),[[10,['2026-02-06']]],'prima ya registrada como pagada del mismo año de servicio');
/* ---------- Lecturas ---------- */
(async()=>{
 const pedidos=[],datos={};c.sb={rpc:async(nombre,p)=>{pedidos.push([nombre,p.p_accion,p.p_datos]);const x=p.p_datos.contexto,k=x.periodo_id||x.semana;return datos[k]==='falla'?{error:{message:'sin conexión'}}:{data:{archivos:datos[k]||[]}};}};
 const sem=(clave,desde,hasta,x={})=>({id:'n:'+clave,clave,ejercicio:2026,periodicidad:'SEMANAL',desde,hasta,...x}),semanas=[sem(36,'2026-11-30','2026-12-06'),sem(37,'2026-12-07','2026-12-13'),sem(38,'2026-12-14','2026-12-20'),sem(39,'2026-12-21','2026-12-27'),sem(40,'2026-12-28','2027-01-03'),{id:'p:uuid-q24',documentado:true,clave:24,ejercicio:2026,periodicidad:'QUINCENAL',desde:'2026-12-16',hasta:'2026-12-31'}],obra={id:'P1',empresa_codigo:'PLATINUM'};
 datos[38]=[recibo('a',10,'2026-12-20')];datos[37]=[recibo('b',11,'2026-12-13')];
 let ev=await V.leerRecibos(obra,semanas,semanas[3],[ficha('a',10)]);
 eq([pedidos.map(x=>x[2].contexto.semana),ev.de.get('a').numero,pedidos[0]],[[39,38],10,['control_archivo_recibos','CONTEXTO',{modo_archivo:'INDEPENDIENTE',obra_id:'P1',contexto:{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:39,mes:null,quincena:null}}]],'de la nómina elegida hacia atrás y se detiene al ubicarlos');
 pedidos.length=0;ev=await V.leerRecibos(obra,semanas,semanas[3],[ficha('a',10),ficha('b',11),ficha('n',99,{fecha_alta:'2026-12-21'})]);
 eq([pedidos.map(x=>x[2].contexto.semana),ev.de.size,ev.error],[[39,38,37,36],2,null],'sigue mientras alguien no tenga recibo');
 pedidos.length=0;datos[36]=[recibo('x',99,'2026-12-06')];ev=await V.leerRecibos(obra,semanas,semanas[3],[ficha('n',99,{fecha_alta:'2026-12-21'})]);eq([pedidos.length,ev.dueno.get(99)?.id],[4,'x'],'número de un nuevo ingreso que es de quien no cobró las últimas nóminas');
 datos[38]=[recibo('a',10,'2026-12-20',{documento_id:null})];pedidos.length=0;ev=await V.leerRecibos(obra,semanas,semanas[3],[ficha('b',11)]);eq([ev.periodos,ev.de.size],[1,1],'los XML sin confirmar no cuentan como nómina con recibos');datos[38]=[recibo('a',10,'2026-12-20')];
 {const viejo=recibo('a',53,'2026-12-20',{},{concepto:'NOMINA',ciclo_inicio_documento:'2024-02-01'}),fin=recibo('a',53,'2026-12-20',{},{concepto:'FINIQUITO',ciclo_inicio_documento:'2024-02-01'}),nuevo=recibo('a',90,'2026-12-20',{},{concepto:'NOMINA',ciclo_inicio_documento:'2026-12-17'}),antes=datos[38];
  for(const xs of [[viejo,fin,nuevo],[nuevo,viejo,fin],[fin,nuevo,viejo]]){datos[38]=xs;ev=await V.leerRecibos(obra,semanas,semanas[3],[ficha('a',90,{fecha_reingreso:'2026-12-17'})]);eq([ev.de.get('a').numero,ev.dueno.get(90)?.id],[90,'a'],'baja y reingreso en la misma nómina: cuenta el número nuevo, sin importar el orden en que se subieron');}
  datos[38]=antes;}
 pedidos.length=0;await V.leerRecibos(obra,semanas,semanas[5],[ficha('a',10)]);eq(pedidos.map(x=>x[2].contexto.periodo_id),['uuid-q24'],'periodo documentado: por su identificador y sin mezclar semanas');
 datos[37]='falla';ev=await V.leerRecibos(obra,semanas,semanas[3],[ficha('b',11)]);eq([ev.error,ev.dueno.size],['sin conexión',1],'una falla se reporta y conserva lo leído');
 eq(await V.leerRecibos(obra,semanas,semanas[3],[ficha('a',10)],()=>false),null,'otra selección: se descarta');
 const tablas={vacaciones:[vac('a','2026-12-21','2026-12-22',2),vac('b','2026-03-02','2026-03-03',2),vac('c','2026-12-01','2027-02-01',60,{tipo:'INCAPACIDAD'})],prima_pagos:[{trabajador_id:'a',periodo:2027}]},filtros={},consulta=async(t,clave,q)=>{const x=[];const p=new Proxy({},{get:(_,m)=>(...a)=>{x.push([m,...a]);return p;}});q(p);filtros[clave]=x;if(tablas[t]==='falla')throw Error('x');return clave==='vacacionesprevias'?[]:tablas[t];};
 let l=await V.leer(consulta,obra,S);
 eq([l.vacaciones.map(v=>v.trabajador_id),l.ids,l.pagos.length],[['a'],['a'],1],'conserva el año de quien tiene días en la nómina');
 eq(filtros.vacaciones.slice(1),[['in','tipo',['VACACIONES','INCAPACIDAD','PERMISO SIN GOCE']],['lte','fecha_inicio','2026-12-27'],['gte','fecha_fin','2025-12-20'],['eq','obra_id','P1']],'filtros de las propias');
 eq(filtros.vacacionesprevias.slice(-2),[['eq','trabajadores.obra_id','P1'],['neq','obra_id','P1']],'y de quien llegó de otro centro');
 ok(!/sal|sd|monto/.test([...filtros.vacaciones,...filtros.primas].filter(x=>x[0]==='select').join()),'no se consultan sueldos ni montos');
 tablas.prima_pagos='falla';eq((await V.leer(consulta,obra,S)).pagos,null,'sin primas registradas a la vista: se sigue y se dice');
 ok(!/\.(insert|update|upsert|delete)\(/.test(fuente)&&(fuente.match(/\.rpc\(/g)||[]).length===1&&fuente.includes("p_accion:'CONTEXTO'"),'el módulo no escribe: su única función remota es de consulta');
 ok(!/sal_semanal|\bsdi?\b|sueldo_/i.test(fuente.replace(/\/\*[\s\S]*?\*\//g,'')),'no lee ni usa sueldos');
 eq(Object.values(V.MOTIVOS).filter(x=>!x||x.length>110),[],'motivos con texto breve');
 for(const m of ['NUMERO_NOI','NUMERO_AJENO'])ok(F.MOTIVOS[m]&&V.MOTIVOS[m],m+' tiene texto en las dos listas');
 console.log('PASS vacaciones para NOI: '+n+' comprobaciones · plantilla oficial, un renglón por día laborable, segunda importación sin duplicar, prima al 25 %, antigüedad, límites, duplicadas, quitadas y números cotejados con recibos. Sin importación real en NOI.');
})().catch(x=>{console.error(x);process.exit(1);});
