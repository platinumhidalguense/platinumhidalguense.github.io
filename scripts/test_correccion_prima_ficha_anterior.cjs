// Prima vacacional para NOI de quien conserva su antigüedad en un registro nuevo: cuentan los días y pagos de su registro anterior,
// y lo que ya pagó ese finiquito no vuelve a salir en el archivo. Código real de 109 y 110, datos ficticios, sin red.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const leer=x=>fs.readFileSync(require('node:path').join(__dirname,'../frontend/modulos',x),'utf8');
let n=0;const plano=x=>x===undefined?null:JSON.parse(JSON.stringify(x));
const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);n++;};
const c={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,RegExp};c.globalThis=c;c.window=c;vm.createContext(c);
for(const x of ['109-exportacion-faltas-noi.js','110-vacaciones-noi.js'])vm.runInContext(leer(x),c);
vm.runInContext(leer('33-finiquitos.js').match(/^function diasVacaciones.*$/m)[0],c);
const V=c.PLATINUM_VACACIONES_NOI,S={desde:'2026-12-21',hasta:'2026-12-27'},obra={id:'P1'};
const ficha=(id,no,x={})=>({id,obra_id:'P1',eliminado:false,estatus:'ACTIVO',no_trab:no,nombres:'NOMBRE '+id,primer_apellido:'PATERNO',segundo_apellido:'MATERNO',fecha_alta:'2024-02-01',fecha_baja:null,fecha_reingreso:null,periodo_pago:'SEMANAL',...x});
let k=0;const vac=(id,d,h,dias,x={})=>({id:'v'+(++k),trabajador_id:id,obra_id:'P1',tipo:'VACACIONES',fecha_inicio:d,fecha_fin:h,dias,notas:'',activo:true,created_at:'2026-12-01T12:00:00Z',...x});
(async()=>{
 const propia=vac('a','2026-12-21','2026-12-22',2),antes=vac('a','2026-03-02','2026-03-12',10,{obra_id:'P2',ficha_origen:'z'});
 const pago={id:'p1',trabajador_id:'a',periodo:2027,fecha_pago:'2026-03-15',activo:true,ficha_origen:'z'};
 const tablas={trabajadores:[ficha('a',10)],vacaciones:[propia],prima_pagos:[],incidencias_empleados:[],control_casos_imss:[]};
 const consulta=async(t,clave)=>clave==='vacacionesprevias'?[]:tablas[t];
 const archivo=async()=>{const l=await V.leer(consulta,obra,S),x={obraId:'P1',semana:S,vacaciones:l.vacaciones,fichas:tablas.trabajadores,pagos:l.pagos,finiquitos:l.finiquitos};return {l,r:V.construir(x),p:V.primas(x)};};
 const renglones=r=>r.filas.map(x=>[x.desde.slice(8),x.lleva+' de '+x.derecho,x.prima]);
 // Sin el registro anterior a la vista: 2 de 14.
 let a=await archivo();eq([renglones(a.r),a.l.finiquitos],[[['21','1 de 14',0],['22','2 de 14',0]],null],'sólo lo de esta ficha');
 // Con sus 10 días anteriores llega a 12 de 14 el 22: ese día lleva la prima completa.
 let traslado={vacaciones:[antes],prima_pagos:[]};c.leerPrestacionesTraslado=async o=>{eq(o,'P1','se consulta el centro del archivo');return traslado;};
 a=await archivo();eq([renglones(a.r),a.p.map(x=>x.estado),a.r.excluidas],[[['21','11 de 14',0],['22','12 de 14',3.5]],['TOCA'],[]],'los días del registro anterior acercan al 80 %');
 // Ya se la pagaron en su registro anterior.
 traslado.prima_pagos=[pago,{...pago,id:'p2',trabajador_id:'otro'}];a=await archivo();eq([renglones(a.r).at(-1),a.p.map(x=>x.estado),a.l.pagos.map(x=>x.id)],[['22','12 de 14',0],['PAGADA'],['p1']],'un pago registrado allá cuenta aquí');
 traslado.prima_pagos=[];
 // O la pagó su finiquito, completa o proporcional: el archivo no la lleva y se pide revisar.
 const con=(...filas)=>{c.leerPrestacionesTraslado.previo={finiquitos:new Map([['a',{obra:'P1',filas}]])};};
 con({fecha_baja:'2026-04-30',importe:5000,desglosado:true,prima_ganada:14});a=await archivo();eq([renglones(a.r).at(-1),a.p.map(x=>[x.estado,x.prima])],[['22','12 de 14',0],[['FINIQUITO',3.5]]],'el finiquito de este año ya la pagó');
 con({fecha_baja:'2025-11-30',importe:5000,desglosado:false});a=await archivo();eq(a.p.map(x=>x.estado),['FINIQUITO'],'la proporcional pagada en el año anterior también, aunque no tenga desglose');
 con({fecha_baja:'2026-04-30',importe:0,desglosado:false});a=await archivo();eq([renglones(a.r).at(-1)[2],a.p.map(x=>x.estado)],[3.5,['TOCA']],'baja sin finiquito pagado: su prima sigue pendiente');
 con({fecha_baja:'2024-12-15',importe:900,desglosado:true});a=await archivo();eq(a.p.map(x=>x.estado),['TOCA'],'un finiquito de años anteriores no la quita');
 delete c.leerPrestacionesTraslado.previo;
 // Mismo centro y misma nómina: su registro anterior va con su propio número y no se repite como pendiente en el nuevo.
 const z=ficha('z',9,{estatus:'BAJA',fecha_baja:'2026-12-21'}),dia=vac('z','2026-12-21','2026-12-21',1);tablas.vacaciones=[dia,vac('a','2026-12-22','2026-12-23',2)];tablas.trabajadores=[ficha('a',10),z];
 traslado={vacaciones:[antes,{...dia,trabajador_id:'a',ficha_origen:'z'}],prima_pagos:[]};a=await archivo();
 eq([a.r.filas.map(x=>[x.clave,x.desde.slice(8),x.lleva]),a.r.excluidas],[[[9,'21',1],[10,'22',12],[10,'23',13]],[]],'el día del registro anterior cuenta una vez y sale sólo con aquel número');
 // «Primas por resolver»: sólo lo que falta y en el centro que le toca.
 const avisos=(w,desde,hasta,x={})=>V.primas({obraId:'P1',semana:{desde,hasta},...x,fichas:[w]}).map(q=>[q.estado,+q.prima.toFixed(2)]);
 const h=(alta,x={})=>ficha('h',20,{fecha_alta:alta,...x}),pago1=x=>({finiquitos:new Map([['h',[{importe:5000,desglosado:true,fecha_baja:'2026-12-22',...x}]]])});
 eq(avisos(h('2025-12-20'),'2028-11-20','2028-11-26'),[['VENCE',3.5]],'sin finiquito previo se avisa la del año completo');
 eq(avisos(h('2025-12-20'),'2028-11-20','2028-11-26',pago1({prima_proporcional:0.12})),[['VENCE',3.47]],'un finiquito que pagó dos días no calla el resto');
 eq(avisos(h('2025-12-20'),'2029-01-08','2029-01-14',pago1({prima_proporcional:0.12})),[['VENCIO',3.47]],'tampoco cuando ese año ya venció');
 eq(avisos(h('2025-06-20'),'2028-05-15','2028-05-21',pago1({prima_proporcional:7.12})),[['VENCE',1.72]],'si pagó medio año, se avisa la otra mitad y no el doble');
 eq([avisos(h('2025-06-20'),'2027-05-17','2027-05-23',pago1({prima_ganada:12})),avisos(h('2025-06-20'),'2027-05-17','2027-05-23',pago1({desglosado:false}))],[[],[]],'si pagó el año completo, o no tiene desglose, no se pide');
 // Bajas: la que ya va en su finiquito no se pide aparte, la del año que venció se separa y quien siguió en otro centro no se nombra.
 const b=x=>h('2024-02-01',{estatus:'BAJA',fecha_baja:'2026-12-22',...x}),fq=x=>({propios:[{trabajador_id:'h',periodo:'2026-12-22',created_at:'2026-12-22T18:00:00Z',...x}]});
 eq([avisos(b(),S.desde,S.hasta),avisos(b(),S.desde,S.hasta,fq({prima:1086})),avisos(b(),S.desde,S.hasta,fq({prima:0})),avisos(b(),S.desde,S.hasta,{siguen:new Set(['h'])})],[[['BAJA',3.5]],[['INCLUIDA',3.5]],[['BAJA',3.5]],[]],'baja: pendiente, incluida en su finiquito, o sigue en otro centro');
 eq(avisos(b(),'2026-12-28','2027-01-03',{propios:[...fq({prima:1086}).propios,{...fq({prima:0}).propios[0],created_at:'2026-12-23T18:00:00Z'}]}),[['SE_FUE',3.5]],'con el finiquito corregido vale el último');
 const dos=V.primas({obraId:'P1',semana:S,fichas:[b({fecha_alta:'2024-11-15'})]});eq(dos.map(q=>[q.estado,q.prima,q.vigente]),[['BAJA',3,false],['BAJA',3.5,true]],'la del año que venció va aparte: el finiquito no la suma sola');
 // Días movidos antes de que empezara su nómina: nunca llegaron a NOI, así que no hay nada que borrar ni dudar.
 const movida=u=>[vac('h','2026-12-28','2027-01-08',10,{activo:false,updated_at:u}),vac('h','2027-01-11','2027-01-21',10,{updated_at:u})],w=h('2025-12-20'),borrar=(u,desde,hasta)=>{const x={obraId:'P1',semana:{desde,hasta,periodicidad:'SEMANAL'},vacaciones:movida(u),fichas:[w],pagos:[]};return [V.construir(x).excluidas.filter(q=>q.motivo==='ANULADA').length>0,V.primas(x).some(q=>q.quitada)];};
 eq([borrar('2026-12-23T01:30:00Z','2026-12-28','2027-01-03')[0],borrar('2026-12-23T01:30:00Z','2027-01-18','2027-01-24')[1]],[false,false],'movidas antes de la nómina: sin avisos');
 eq([borrar('2026-12-29T15:00:00Z','2026-12-28','2027-01-03')[0],borrar('2027-01-09T15:00:00Z','2027-01-18','2027-01-24')[1]],[true,true],'movidas ya empezada: se conservan los avisos');
 // Si la consulta falla no se arma un archivo que pueda pagar dos veces.
 c.leerPrestacionesTraslado=async()=>{throw Error('sin conexión');};await assert.rejects(V.leer(consulta,obra,S),/sin conexión/);n++;
 ok(/finiquito de su registro anterior ya pagó prima de ese año y el archivo no la lleva/.test(leer('109-exportacion-faltas-noi.js')),'la ventana lo dice');
 // Pantalla de Vacaciones: los días de años anteriores que incluyó el finiquito cubren la prima del último que venció.
 {const m=leer('23-vacaciones.js'),d=m.indexOf('function finiquitoPrevio('),f=vm.runInContext('('+m.slice(d,m.indexOf('\n}',d)+2)+')',c),con=x=>{c.leerPrestacionesTraslado.previo={finiquitos:new Map([['h',{filas:[{desglosado:true,fecha_baja:'2026-12-22',prima_ganada:14,...x}]}]])};return [f({id:'h'},'2026-11-15').prima,f({id:'h'},'2025-11-15').prima];};
  eq([con({dias_anteriores:12}),con({dias_anteriores:0})],[[14,12],[14,0]],'Vacaciones no pide otra vez lo que pagó como años anteriores; si no los incluyó, sí');}
 console.log('PASS prima con registro anterior: '+n+' comprobaciones; días, pagos y finiquito previos sin pagar dos veces.');
})().catch(e=>{console.error(e);process.exitCode=1;});
