// Reportes de dirección: el concentrado por contratista suma por fechas y no por número de semana; el tablero usa un solo
// cálculo al 31 de diciembre y con centros JIRE; la plantilla a una fecha sale del historial; ninguna descarga se entrega
// sin quedar anotada y el historial filtra en el servidor. Funciones reales de los módulos; datos sintéticos, sin red.
'use strict';const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),acorn=require('acorn'),{contexto,semanas}=require('./soporte_semana54.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const RAIZ=path.join(__dirname,'..'),leer=p=>fs.readFileSync(path.join(RAIZ,p),'utf8');
const V={id:'V',nombre:'CENTRO V',empresa_codigo:'PLATINUM',fecha_inicio:null,semana_base:'2025-12-29'},S={id:'S',nombre:'CENTRO S',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',semana_base:null},J={id:'J',nombre:'CENTRO J',empresa_codigo:'JIRE',fecha_inicio:null,semana_base:null};
const T=(id,obra_id,no_trab,x={})=>({id,obra_id,no_trab,primer_apellido:'PERSONA',segundo_apellido:'',nombres:id.toUpperCase(),contratista:'CONTRATISTA UNO',puesto:'AYUDANTE GENERAL',estatus:'ACTIVO',periodo_pago:'SEMANAL',sal_semanal:2000,fecha_alta:'2026-06-01',fecha_baja:null,fecha_reingreso:null,fecha_nacimiento:'1990-01-15',docs:{},eliminado:false,...x});
// Tablas en memoria con los filtros que usan las pantallas.
function tablas(db){return t=>{const f=[];let r=null;const val=(x,k)=>k.includes('->>')?x[k.split('->>')[0]]?.[k.split('->>')[1]]:x[k],q={select(){return q;},eq(k,v){f.push(x=>val(x,k)===v);return q;},neq(k,v){f.push(x=>val(x,k)!==v);return q;},in(k,v){f.push(x=>v.includes(val(x,k)));return q;},not(k){f.push(x=>val(x,k)!=null);return q;},gte(k,v){f.push(x=>val(x,k)>=v);return q;},lte(k,v){f.push(x=>val(x,k)<=v);return q;},
  gt(k,v){f.push(x=>val(x,k)>v);return q;},lt(k,v){f.push(x=>val(x,k)<v);return q;},or(){return q;},order(){return q;},limit(){return q;},range(a,b){r=[a,b];return q;},insert(){return Promise.resolve({data:null,error:null});},then(si,no){let d=(db[t]||[]).filter(x=>f.every(p=>p(x)));if(r)d=d.slice(r[0],r[1]+1);return Promise.resolve({data:JSON.parse(JSON.stringify(d)),error:null}).then(si,no);}};return q;};}
function montar({obras,hoy,db={},rpc,calendarios}){
 const c=contexto({obras,hoy,calendarios,rpc});c.box.sb.from=tablas(db);Object.assign(c.box,{ES_ADMIN:true,ES_VIP:true,PUEDE_ESCRIBIR:true,CUADS:[],CONTRATISTAS:[],_DASHCHARTS:[],CFGEMP:{}});
 // Constantes que el soporte común no carga.
 const quiero=new Set(['CC_CENT','DASH_COLUMNAS','HIST_PAGINA','HIST_DATOS','HIST_CLASES','DESCARGA_DATOS','DOCS']);
 for(const p of JSON.parse(leer('frontend/modulos.json')).modules){const s=leer(p);for(const x of acorn.parse(s,{ecmaVersion:'latest'}).body)if(x.type==='VariableDeclaration'&&x.declarations.some(d=>quiero.has(d.id.name)&&!/ArrowFunction|FunctionExpression/.test(d.init?.type)))vm.runInContext(s.slice(x.start,x.end),c.box);}
 c.box.PLATINUM_PUESTOS=require('../frontend/modulos/80-puestos-central.js');return c;
}
(async()=>{
 // 1) Concentrado: misma semana natural con número distinto en cada centro; un número igual con otras fechas no se suma.
 {
  const pago=(id,obra_id,trabajador_id,semana,importe,fecha_pago,folio_lote)=>({id,obra_id,trabajador_id,semana,importe,medio:'TRANSFERENCIA',banco:'BBVA',estado:'EXITOSO',fecha_pago,folio_lote,created_at:fecha_pago+'T18:00:00Z'});
  const db={trabajadores:[T('a','V',1),T('b','S',2,{contratista:'CONTRATISTA DOS'}),T('c','S',3)],
   pagos:[pago('p1','V','a','S51',1000,'2026-12-18','F1'),pago('p2','S','c','S38',1500,'2027-01-02','F2'),pago('p3','V','a','S38',7777,'2026-09-18','F3'),pago('p4','S','b','S38',900,'2026-12-18','F4')],
   cheques:[{id:'q1',obra_id:'S',trabajador_id:'c',no_trab:3,nombre:'PERSONA C',contratista:'CONTRATISTA UNO',semana:'S38',importe:4000,estatus:'EXPEDIDO',tipo_pago:'FINIQUITO',eliminado:false}],
   historial:[{id:1,trabajador_id:'b',fecha:'2026-12-22T18:00:00Z',antes:'CONTRATISTA UNO',despues:'CONTRATISTA DOS',datos_antes:{contratista:'CONTRATISTA UNO'},datos_despues:{contratista:'CONTRATISTA DOS'}}]};
  const {box,R,document}=montar({obras:[V,S],hoy:'2027-01-05',db});vm.runInContext(leer('concentrado-contratistas.js'),box);
  await box.openCtrlConcentradoContratistas();await new Promise(r=>setTimeout(r,20));
  document.getElementById('cc-obra').value='';await box.ccCambiarObra();document.getElementById('cc-d1').value='2026-12-14';document.getElementById('cc-d2').value='2026-12-20';await box.ccGenerar();
  const g=box._CCGRUPOS||[];eq(g.map(x=>[x.desde,x.hasta,x.contr,x.personas,x.nomina,x.finiquito].map(v=>v instanceof box.Set?v.size:v)),[['2026-12-14','2026-12-20','CONTRATISTA UNO',3,3400,4000]],'un solo renglón por fechas y contratista; el finiquito aparte y el contratista de esa fecha');
  eq(Object.fromEntries(g[0].centros),{'CENTRO V':'S51','CENTRO S':'S38'},'cada centro con su propio número');ok(!/7,777/.test(document.getElementById('cc-resultado').textContent),'la S38 de otro calendario no se suma');
  ok(R('CC_REPORTE').filas.every(x=>x.fuente===(x.concepto==='FINIQUITO'?'FINIQUITO PAGADO':'PAGO SIN NOI')&&x.isr===null),'sin NOI no se inventan impuestos');
 }
 // 2) Tablero: un solo cálculo, meses y semanas correctos al 31 de diciembre, también con un centro JIRE abierto.
 {
  const tw=[T('a','V',1,{fecha_alta:'2026-12-01'}),T('b','S',2,{fecha_alta:'2026-04-01',fecha_baja:'2026-08-31',fecha_reingreso:'2026-12-31'}),T('c','J',3,{estatus:'PENDIENTE',fecha_alta:'2026-12-15'}),T('d','J',4,{estatus:'BAJA',fecha_alta:'2026-04-01',fecha_baja:'2026-12-31'}),T('e','V',5,{periodo_pago:'QUINCENAL',sal_semanal:5000,fecha_alta:'2026-05-04'})];
  const {box}=montar({obras:[V,S,J],hoy:'2026-12-31',calendarios:{J:semanas('J','2026-11-02',18,45,9)}});box.OBRA=J;box.CONTRATISTAS=[];
  const datos={tw,ch:[{id:'q',obra_id:'V',estatus:'PENDIENTE',tipo_pago:'FINIQUITO',importe:3000},{id:'r',obra_id:'V',estatus:'EXPEDIDO',tipo_pago:'NOMINA',importe:9}],ds:[{id:'x',obra_id:'V',trabajador_id:'a',recurrente:true,activo:true},{id:'y',obra_id:'J',trabajador_id:'d',recurrente:true,activo:true}],acuses:box.indiceAcusesIMSS([]),leido:'31/12/2026 10:00'};
  const M=box.dashModelo(datos,'','2026-12-31'),v=Object.fromEntries(M.indicadores.map(i=>[i.k,i.v]));
  eq(M.meses.map(m=>m.desde),['2026-07-01','2026-08-01','2026-09-01','2026-10-01','2026-11-01','2026-12-01'],'seis meses sin repetir ni saltar');
  eq([M.semanas[11].desde,M.semanas[11].hasta,new Set(M.semanas.map(s=>s.label)).size],['2026-12-28','2027-01-03',12],'semanas de lunes a domingo que cruzan el año');
  eq([v.activos,v.pendientes,v.bajas,v.altasMes,v.reingresosMes,v.bajasMes],[3,1,1,1,1,1],'altas, reingresos y bajas del mes por separado; el pendiente no es alta');
  eq([v.nominaSemanal,v.nominaQuincenal,v.cheques,v.finiquitos,v.finiquitosMonto,v.creditos],[4000,5000,1,1,3000,1],'sueldos por periodicidad, cheques por expedir y sólo créditos de activos');
  ok(M.indicadores.every(i=>i.de&&i.de.length>15),'cada cifra dice qué cuenta y de dónde sale');const uno=box.dashModelo(datos,'V','2026-12-31');eq([uno.indicadores[0].v,uno.ambito],[2,'CENTRO V'],'el centro elegido manda');
 }
 // 3) Plantilla a una fecha: baja y reingreso posteriores no borran a quien estaba; el traslado queda en su centro de entonces.
 {
  const H=(id,x)=>({trabajador_id:id,obra_id:'S',no_trab:1,nombre:'PERSONA '+id.toUpperCase(),puesto:'AYUDANTE GENERAL',contratista:'CONTRATISTA UNO',estatus:'ACTIVO',fecha_alta:'2026-04-01',fecha_baja:null,es_reingreso:false,...x}),pedidas=[];
  const {box,document}=montar({obras:[S,V],hoy:'2026-12-31',db:{trabajadores:[T('t','V',9,{telefono:'7710000000'})]},rpc:async(f,a)=>{pedidas.push([f,a.p_fecha,a.p_obra_id]);return {data:[H('r',{}),H('t',{no_trab:9,contratista:'CONTRATISTA DOS'}),H('z',{estatus:'BAJA'})],error:null};}});
  box.WORKERS=[T('r','S',1,{fecha_alta:'2026-04-01',fecha_baja:'2026-05-15',fecha_reingreso:'2026-08-03'})];
  await box.openPlantillaFecha();await new Promise(r=>setTimeout(r,10));document.getElementById('pf-fecha').value='2026-05-10';await box.pfCalcular();
  const act=box.pfActivos('2026-05-10');eq(act.map(w=>[w.id,w.contratista]),[['r','CONTRATISTA UNO'],['t','CONTRATISTA DOS']],'activos ese día con el contratista de entonces, aunque hoy estén en otro centro');
  eq([act[1].telefono,/OTRO CENTRO|CENTRO V/.test(act[1].estatus_hoy)],['7710000000',true],'teléfono y centro de hoy');ok(pedidas.some(p=>p[0]==='fn_personal_historico'&&p[1]==='2026-05-10'&&p[2]==='S'),'reconstrucción del servidor para ese día y centro');
  const antes=pedidas.length;document.getElementById('pf-fecha').value='2027-01-20';await box.pfCalcular();ok(pedidas.length===antes&&/todavía no llega/.test(document.getElementById('pf-out').textContent),'una fecha futura no se consulta ni se inventa');
 }
 // 4) Descargas: se anotan antes de entregar; si no se puede anotar, no se entrega. Historial: filtros y páginas en la base.
 {
  let error=null;const orden=[];const {box,document,avisos}=montar({obras:[S],hoy:'2026-12-31',rpc:async(f,a)=>{orden.push([f,a.p_datos]);if(f==='registrar_descarga')return {data:error?null:'id',error};return {data:a.p_datos.solo_total?{total:120}:{filas:Array.from({length:50},(_,i)=>({id:(a.p_datos.desplazamiento||0)+i+1,accion:'MODIFICACION',fecha:'2026-12-01T18:00:00Z',usuario:'x@prueba.test',trabajador_nombre:'P',datos_antes:{},datos_despues:{}})),hay_mas:true},error:null};}});
  const XLSX=require('xlsx-js-style');box.XLSX=XLSX;box.dlPlain=(wb,f)=>orden.push(['ENTREGA',f]);
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['REPORTE'],['NO.','NOMBRE','CURP','CLABE','NETO'],[1,'A','X','1',2],[2,'B','Y','2',3]]),'H');wb.__auditObraIds=['S'];
  await box.dl(wb,'PRUEBA.xlsx');eq(orden.map(x=>x[0]),['registrar_descarga','ENTREGA'],'primero se anota y después se entrega');
  eq([orden[0][1].archivo,orden[0][1].centros,orden[0][1].renglones,[...orden[0][1].contiene].sort()],['PRUEBA.xlsx',['S'],2,['CLABE','CURP','SUELDOS']],'anota archivo, centros, renglones y tipos de dato, no los datos');
  error={message:'sin conexión'};orden.length=0;await assert.rejects(()=>box.dl(wb,'PRUEBA.xlsx'),/no se pudo dejar registro/);n++;eq(orden.map(x=>x[0]),['registrar_descarga'],'sin registro no hay entrega');ok(avisos.some(a=>/No se descargó/.test(a[1])),'y se avisa');
  orden.length=0;error=null;await box.openHistorial(null);document.getElementById('hist-desde').value='2026-11-01';document.getElementById('hist-clase').value='BAJAS';document.getElementById('hist-dato').value='BANCO';await box.histBuscar();await box.histBuscar(true);
  const h=orden.filter(x=>x[0]==='historial_consultar').map(x=>x[1]),u=h.at(-1);eq([u.desde,u.clase,u.campos.includes('clabe'),u.desplazamiento,u.obra_id],['2026-11-01','BAJAS',true,50,'S'],'filtros de fecha, tipo, dato y centro con la página siguiente');
  ok(/100 más recientes de 120/.test(document.getElementById('hist-cuenta').textContent),'dice cuántos muestra y cuántos hay: '+document.getElementById('hist-cuenta').textContent);
 }
 console.log('PASS reportes de dirección, plantilla histórica, descargas e historial: '+n+' comprobaciones.');
})().catch(e=>{console.error(e);process.exitCode=1;});
