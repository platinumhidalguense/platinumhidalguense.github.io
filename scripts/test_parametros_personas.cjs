// Parámetros de nómina por persona (30/12/2026): en la misma nómina unos llevan la semana partida (4 y 10 días) y otros completa (7 y 7).
// Servicio de periodos, motor, candidatos de la proyección, archivos para NOI y lectura de dos reportes. Personas ficticias; sin red.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style');
let n=0;const J=x=>x===undefined?null:JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;},falla=(f,r,m)=>{assert.throws(f,r,m);n++;};
const code=[];for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json')).modules){const s=fs.readFileSync(p,'utf8');for(const k of acorn.parse(s,{ecmaVersion:'latest'}).body)if(k.type==='FunctionDeclaration'||k.type==='VariableDeclaration'&&k.declarations.some(d=>['PERIODOS','ISR_M','ISR_A','F_SEM','SEMANA1','normSem','_MABREV'].includes(d.id.name)))code.push(s.slice(k.start,k.end));}
const O='centro',box={CFGEMP:{},DESC:[],WORKERS:[],DIFS:[],FINTRANS:[],USER:{id:'u'},OBRA:{id:O,nombre:'CENTRO FICTICIO',fecha_inicio:'2026-03-30',empresa_codigo:'PLATINUM'},console,XLSX,File,document:{getElementById:()=>null,addEventListener(){},querySelector:()=>null},Date,setTimeout,clearTimeout};
box.OBRAS=[box.OBRA,{id:'normal',nombre:'OTRO CENTRO',fecha_inicio:'2026-03-30',empresa_codigo:'PLATINUM'}];box.window=box;vm.createContext(box);vm.runInContext(code.join('\n'),box);
box.today=()=>'2026-12-29';box.fechaMexico=f=>String(f instanceof Date?f.toISOString():f).slice(0,10);
Object.assign(box,{fmtD:f=>f?String(f).slice(0,10).split('-').reverse().join('/'):'',money:v=>Number(v).toFixed(2),esc:x=>String(x??''),fullName:w=>[w.primer_apellido,w.nombres].join(' ')});

/* ---------- Calendario que entrega el servidor ---------- */
const par=(dias,parte)=>({dias_pago:dias,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO',parte});
const semana=(s,desde,hasta,x={})=>({periodo_id:'p'+s,semana:s,anio:Number(hasta.slice(0,4)),periodicidad:'SEMANAL',clase:'ORDINARIO',numero_noi:null,desde,hasta,...x});
const periodos=[semana(39,'2026-12-21','2026-12-27'),semana(40,'2026-12-28','2026-12-31',{fecha_pago:'2026-12-30',parametros:par(4,'1')}),semana(41,'2027-01-01','2027-01-10',{fecha_pago:'2027-01-08',parametros:par(10,'2')}),semana(42,'2027-01-11','2027-01-17')];
const completas=t=>[{trabajador_id:t,semana:40,desde:'2026-12-28',hasta:'2027-01-03',fecha_pago:'2026-12-30',parametros:par(7,'1')},{trabajador_id:t,semana:41,desde:'2027-01-04',hasta:'2027-01-10',fecha_pago:'2027-01-08',parametros:null}];
const partidas=t=>[{trabajador_id:t,semana:40,desde:'2026-12-28',hasta:'2026-12-31',fecha_pago:'2026-12-30',parametros:par(4,'1')},{trabajador_id:t,semana:41,desde:'2027-01-01',hasta:'2027-01-10',fecha_pago:'2027-01-08',parametros:par(10,'2')}];
let listas={[O]:{estricto:false,periodos,personas:completas('a1').concat(completas('a2'))},normal:{estricto:false,periodos:[],personas:partidas('n1')}};
box.sb={rpc:async(f,p)=>{assert.equal(f,'control_periodos_nomina');return {data:{obra_id:p.p_datos.obra_id,...J(listas[p.p_datos.obra_id])},error:null};}};
vm.runInContext(fs.readFileSync('frontend/modulos/98-periodos-noi.js','utf8'),box);
for(const m of ['109-exportacion-faltas-noi','110-vacaciones-noi'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
box.FISC();const v=(clave,desde,hasta,valor)=>({clave,desde,hasta,valor,fuente:'DOF'});
box.FISC.valores=[...box.FISC.base,v('SUBSIDIO_PCT','2027-01-01','2027-01-31',17.82),v('SUBSIDIO_TOPE','2027-01-01','2027-12-31',12699.39),v('SM_GENERAL','2027-01-01','2027-12-31',348.12)];

const persona=(id,no,x={})=>{const w={id,obra_id:O,no_trab:no,nombres:'PERSONA '+no,primer_apellido:'FICTICIA',segundo_apellido:'PRUEBA',estatus:'ACTIVO',periodo_pago:'SEMANAL',fecha_alta:'2026-05-04',sd:362,sdi:379.8521,contratista:'UNO',...x};w.sal_semanal=x.sal_semanal??box.nominaSemanal(w,{fecha:'2026-12-30'}).neto;return w;};
const a1=persona('a1',1),a2=persona('a2',2,{sal_semanal:3000}),b1=persona('b1',3,{contratista:'DOS'}),q1=persona('a1',9,{periodo_pago:'QUINCENAL',sal_semanal:4800}),n1=persona('n1',4,{obra_id:'normal'}),n2=persona('n2',5,{obra_id:'normal'});
const cent=x=>Math.round((x+1e-9)*100)/100,rango=c=>[c.desde,c.hasta,c.fecha_pago,c.dias];

(async()=>{
 eq([box.periodoPropioDe(a1,'S40'),box.rangoPropioDe(a1,'2026-12-28','2026-12-31')],[null,['2026-12-28','2026-12-31']],'sin calendario cargado no se inventa nada');
 await box.PLATINUM_PERIODOS.cargar(O);await box.PLATINUM_PERIODOS.cargar('normal');

 /* ---------- Fechas de cada quien ---------- */
 eq(['S40','S41','S42'].map(s=>rango(box.calendarioNominaDe(a1,s))),[['2026-12-28','2027-01-03','2026-12-30',7],['2027-01-04','2027-01-10','2027-01-08',7],['2027-01-11','2027-01-17','2027-01-15',7]],'semana completa, con los pagos del centro');
 eq(['S40','S41'].map(s=>rango(box.calendarioNominaDe(b1,s))),[['2026-12-28','2026-12-31','2026-12-30',4],['2027-01-01','2027-01-10','2027-01-08',10]],'el resto sigue al centro');
 eq(['S40','S41'].map(s=>rango(box.calendarioNominaDe(n1,s))),[['2026-12-28','2026-12-31','2026-12-30',4],['2027-01-01','2027-01-10','2027-01-08',10]],'y al revés: unos partidos en un centro normal');
 eq(rango(box.calendarioNominaDe(n2,'S40')),['2026-12-28','2027-01-03','2027-01-01',7]);
 eq([a1,b1].map(w=>box.rangoPropioDe(w,'2026-12-28','2026-12-31')),[['2026-12-28','2027-01-03'],['2026-12-28','2026-12-31']]);
 eq([a1,b1].map(w=>box.rangoPropioDe(w,'2027-01-01','2027-01-10')),[['2027-01-04','2027-01-10'],['2027-01-01','2027-01-10']]);
 eq([n1,n2].map(w=>box.rangoPropioDe(w,'2027-01-04','2027-01-10')),[['2027-01-01','2027-01-10'],['2027-01-04','2027-01-10']],'centro sin parámetros: se reconoce por su semana');
 eq(box.rangoPropioDe(q1,'2026-12-16','2026-12-31'),['2026-12-16','2026-12-31'],'las quincenas no cambian');eq(box.periodoPropioDe(q1,'S40'),null);
 eq(['2026-12-31','2027-01-02','2027-01-04'].map(f=>[a1,b1].map(w=>box.semanaNominaDe(w,f))),[[40,40],[40,41],[41,41]],'el 2 de enero es S40 para unos y S41 para otros');
 eq(box.contextoIncidenciaNomina(a1,'S40',{desde:'2026-12-28',hasta:'2026-12-31'}).dias,7,'con las fechas del centro responde las suyas');

 /* ---------- Sueldos ---------- */
 eq(box.sueldoDelPeriodo(a1,'S40'),a1.sal_semanal,'siete días pagados con valores de 2026: el neto de la ficha');eq(box.sueldoDelPeriodo(a2,'S40'),3000,'también el capturado a mano');
 eq(box.sueldoDelPeriodo(b1,'S40'),box.nominaSemanal(b1,{dias:4,parametros:par(4,'1'),fecha:'2026-12-30'}).neto);
 eq(box.sueldoDelPeriodo(a1,'S41'),box.nominaSemanal(a1,{fecha:'2027-01-08'}).neto,'siete días de enero con valores de 2027');
 eq(box.sueldoDelPeriodo(b1,'S41'),box.nominaSemanal(b1,{dias:10,parametros:par(10,'2'),fecha:'2027-01-08'}).neto);
 const f=(w,s)=>box.descuentoFaltasNOI(w,1,0,undefined,0,{semana:s,...(([desde,hasta])=>({desde,hasta}))(box.rangoRetencion(w,'S'+s))});
 eq([f(a1,40).dias,f(b1,40).dias,f(a1,41).dias,f(b1,41).dias],[7,4,7,10]);eq(f(a1,40).monto,cent(a1.sal_semanal-box.nominaSemanal(a1,{faltas:1,fecha:'2026-12-30'}).neto),'una falta en la semana completa');
 // Crédito por día: siete días es el importe semanal de siempre.
 {const cred=(w)=>({id:'c'+w.id,trabajador_id:w.id,obra_id:O,tipo:'INFONAVIT',modalidad:'CUOTA_FIJA',factor:1250,periodicidad:'SEMANAL',activo:true,recurrente:true,monto:300,excepciones:{},ajustes_semana:{}}),m=w=>box.montoDescuento(cred(w),box.perDePeriodo(w,'S40'),'S40',w);
  eq(m(a1),300);ok(m(b1)!==300||box.retencionInfonavitDesdeAviso(cred(b1),b1,4,box.retFecha('2026-12-31'))===300,'los de cuatro días, por días');
  // Entre los días del bimestre de su fecha de pago (30/12: noviembre y diciembre, 61), aunque la semana termine en enero: lo de siempre.
  const con=(w,x={},sem='S40')=>box.montoDescuento({...cred(w),monto:288.61,...x},box.perDePeriodo(w,sem),sem,w),aviso=(w,dias,f)=>box.retencionInfonavitDesdeAviso(cred(w),w,dias,box.retFecha(f));
  eq([aviso(a1,7,'2026-12-30'),aviso(a1,7,'2027-01-03')],[288.61,298.39]);
  eq([con(a1,{},'S39'),con(a1),con(a1,{},'S41'),con(b1),con(b1,{},'S41')],[288.61,288.61,288.61,aviso(b1,4,'2026-12-31'),aviso(b1,10,'2027-01-08')],'la semana completa retiene lo mismo que la anterior; los partidos, por sus días');
  eq(box.montoDobleDescuento({...cred(a1),monto:288.61},a1,box.perDePeriodo(a1,'S40'),'S40'),aviso(a1,14,'2026-12-30'),'la retención doble usa el mismo bimestre');
  // El recálculo de enero rige desde el día 1: la semana pagada el 30/12 se vuelve a consultar y conserva su importe.
  const base={factor:1250,modalidad:'CUOTA_FIJA',periodicidad:'SEMANAL'},enero={monto:298.39,infonavit_avisos_historial:[{desde:'2027-01-01',origen:'RECALCULO_BIMESTRAL',antes:{...base,monto:288.61},despues:{...base,monto:298.39}}]};
  eq([con(a1,enero),con(a1,enero,'S41'),con(b1,enero)],[288.61,298.39,aviso(b1,4,'2026-12-31')],'después del recálculo bimestral');
  // Un aviso nuevo con otra cuota desde el 1 de enero sí entra en la semana que termina el 3, como en cualquier semana normal.
  const otro={factor:1500,monto:0,infonavit_avisos_historial:[{desde:'2027-01-01',antes:{...base,monto:288.61},despues:{...base,factor:1500}}]};otro.monto=box.retencionInfonavitDesdeAviso({...base,factor:1500},a1,7,box.retFecha('2027-01-03'));
  eq(con(a1,otro),box.retencionInfonavitDesdeAviso({...base,factor:1500},a1,7,box.retFecha('2026-12-30')),'cuota del aviso vigente al último día, bimestre del pago');
  eq([con(a1,{monto:310}),con(b1,{monto:310})],[310,cent(310*4/7)],'un importe capturado a mano no se sustituye');
  // Lo mismo que se retuvo el 30/12 aunque el recálculo de enero haya cambiado un importe a mano, los centavos de NOI o el SDI.
  const tras=(antes,despues,x={})=>({...x,monto:despues,infonavit_avisos_historial:[{desde:'2027-01-01',origen:'RECALCULO_BIMESTRAL',antes:{...base,...x,monto:antes},despues:{...base,...x,monto:despues}}]});
  eq([con(a1,tras(310,298.39)),con(b1,tras(310,298.39)),con(a1,tras(310,298.39),'S41')],[310,cent(310*4/7),298.39],'importe a mano, después del recálculo');
  eq([con(a1,{monto:288.62}),con(a1,tras(288.62,298.39)),con(a1,{monto:288.60},'S39')],[288.62,288.62,288.60],'siete días: el guardado, con sus centavos');
  {const p={modalidad:'PORCENTAJE',factor:20},viejo=aviso(a1,7,'2026-12-30')&&box.retencionInfonavitDesdeAviso({...cred(a1),...p},{...a1,sdi:400},7,box.retFecha('2026-12-30')),w={...a1,sdi:440},nuevo=box.retencionInfonavitDesdeAviso({...cred(a1),...p},w,7,box.retFecha('2027-01-03'));
   ok(nuevo>viejo);eq(con(w,tras(viejo,nuevo,p)),viejo,'porcentaje: el salario nuevo no cambia lo ya retenido');}
  eq(box.montoDobleDescuento({...cred(a1),...tras(288.61,298.39)},a1,box.perDePeriodo(a1,'S40'),'S40'),aviso(a1,14,'2026-12-30'));
  // Pago fuera de sus días: el bimestre es el de sus días, no el del pago.
  const c=(desde,hasta,dias,fecha_pago)=>({desde,hasta,dias,fecha_pago}),per=(m,x)=>box.infonavitPeriodoParametros({...cred(a1),monto:m},a1,x);
  eq([per(288.61,c('2026-12-28','2026-12-31',4,'2027-01-04')),per(298.39,c('2027-02-22','2027-02-28',7,'2027-03-01')),per(288.61,c('2027-03-01','2027-03-07',7,'2027-02-26'))],[aviso(a1,4,'2026-12-31'),298.39,aviso(a1,7,'2027-03-01')],'pago después o antes de sus días');}

 /* ---------- Diferenciales guardados con otros días ---------- */
 {box.ES_VIP=true;box.SUELDOSINT=[{trabajador_id:'a1',sueldo_imss:a1.sal_semanal,sueldo_real:3200},{trabajador_id:'b1',sueldo_imss:b1.sal_semanal,sueldo_real:3200},{trabajador_id:'a2',sueldo_imss:3000,sueldo_real:3600}];
  const siete=cent(3200-a1.sal_semanal),cuatro=box.difSugerido(b1,'40'),pone=(...xs)=>box.DIFS=xs.map(([t,s,m])=>({trabajador_id:t,semana:s,monto:m,activo:true}));
  ok(cuatro>0&&cuatro<siete,'por cuatro días');eq([box.difSugerido(a1,'39'),box.difSugerido(a1,'40')],[siete,siete],'semana completa: el de siempre');
  pone(['a1',40,cuatro]);eq(box.difDesfasado(a1,'S40'),siete,'se guardó cuando llevaba los cuatro días de su centro');
  pone(['a1',40,siete]);eq(box.difDesfasado(a1,'S40'),null,'el correcto no se toca');
  pone(['b1',40,siete]);eq(box.difDesfasado(b1,'S40'),cuatro,'al revés: se guardó con la semana normal y hoy lleva cuatro días');
  pone(['a1',40,500],['b1',40,150]);eq([box.difDesfasado(a1,'S40'),box.difDesfasado(b1,'S40')],[null,null],'una cantidad puesta a mano no se confunde');
  // Con otro corte de esas dos semanas, aunque el centro ya no lo tenga: se reconoce por cualquiera de los días posibles.
  {const con=(s,desde,hasta,dias,pago)=>box.difDelControl(a1,box.sueldoInternoDe('a1'),box.calendarioNominaSemanal(desde,hasta,{fecha_pago:pago,parametros:{dias_pago:dias,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO'}}));
   for(const [s,...x] of [[40,'2026-12-28','2027-01-01',5,'2026-12-30'],[41,'2027-01-02','2027-01-10',9,'2027-01-08'],[41,'2027-01-01','2027-01-10',10,'2027-01-08'],[39,'2026-12-21','2026-12-23',3,'2026-12-23']]){const m=con(s,...x);ok(m>0&&m!==siete);pone(['a1',s,m]);eq(box.difDesfasado(a1,'S'+s),box.difSugerido(a1,s),'S'+s+' con '+x[2]+' días');}}
  // Aviso antes de un archivo o fotografía que no pasa por la vista.
  {pone(['a1',40,cuatro],['b1',40,cuatro]);const dichos=[];box.confirm=m=>{dichos.push(m);return false;};const xs=[{w:a1,sem:'S40'},{w:b1,sem:'S40'}];
   eq([box.difConfirmaDias(xs.slice(1),'Generar'),dichos.length],[true,0],'sin desfasados no pregunta');eq(box.difConfirmaDias(xs,'Generar los archivos'),false);ok(/^1 diferencial se guardó con otros días de pago: #1\./.test(dichos[0])&&dichos[0].includes('$'+cuatro.toFixed(2))&&dichos[0].includes('$'+siete.toFixed(2))&&/¿Generar los archivos así\?/.test(dichos[0]),dichos[0]);delete box.confirm;}
  pone();eq(box.difDesfasado(a1,'S40'),null,'sin guardar no hay nada que corregir');
  pone(['a1',40,cuatro]);box.ES_VIP=false;box.esAdmin=()=>false;eq([box.difDesfasado(a1,'S40'),box.proyVistaDiferenciales([a1],'S40')],[null,''],'quien no ve el control interno no recibe el aviso');box.ES_VIP=true;
  const h=box.proyVistaDiferenciales([a1],'S40');ok(h.includes('data-py-diferenciales-dias')&&h.includes('$'+cuatro.toFixed(2))&&h.includes('$'+siete.toFixed(2))&&/#1/.test(h)&&!/sin guardar/.test(h),h);
  box.DIFS=[];box.SUELDOSINT=[];}

 /* ---------- Quién entra en cada nómina ---------- */
 const alta=persona('a1',1,{fecha_alta:'2027-01-02'}),altaB=persona('b1',3,{fecha_alta:'2027-01-02'}),baja=persona('a2',2,{estatus:'BAJA',fecha_baja:'2027-01-02',monto_finiquito:900}),bajaB=persona('b1',3,{estatus:'BAJA',fecha_baja:'2027-01-02',monto_finiquito:900});
 const quien=(ws,a,b)=>{box.WORKERS=ws;box.asSinServicioSemana=()=>new Set();const r=box.pyCandidatos(a,b,'SEMANAL');return [r.act.map(w=>w.no_trab),r.fins.map(w=>(w.w||w).no_trab)];};
 eq([quien([alta,altaB],'2026-12-28','2026-12-31'),quien([alta,altaB],'2027-01-01','2027-01-10')],[[[1],[]],[[1,3],[]]],'alta del 2 de enero: S40 sólo si su semana llega al 3');
 eq([quien([baja,bajaB],'2026-12-28','2026-12-31'),quien([baja,bajaB],'2027-01-01','2027-01-10')],[[[3],[2]],[[],[3]]],'baja del 2 de enero: finiquito en la nómina de cada quien');
 // «Movimientos de la semana» ubica a cada quien en la misma nómina que la proyección, con la ficha y con el historial.
 {const suya='1 persona lleva su nómina del 28/12/2026 al 03/01/2027',mov=(ws,s,h=null)=>{box.WORKERS=ws;const r=box.movimientosSemana(s,'',h);return [...['altas','reingresos','bajas'].map(k=>r[k].map(w=>w.no_trab)),r.propios];};
  const re=[alta,altaB].map(w=>({...w,fecha_alta:'2026-05-04',fecha_reingreso:'2027-01-02'})),mapa=vm.runInContext('xs=>new Map(xs)',box),hist=(ws,subtipo)=>mapa(ws.map(w=>[w.id,[{subtipo,fecha:'2027-01-02'}]]));
  for(const [ws,k,tipo] of [[[alta,altaB],0,'ALTA'],[re,1,'REINGRESO'],[[baja,bajaB],2,'BAJA']]){const en=n=>[0,1,2].map(i=>i===k?[n]:[]),suyo=ws[0].no_trab;
   for(const h of [null,hist(ws,tipo)])eq([mov(ws,40,h),mov(ws,41,h)],[[...en(suyo),suya],[...en(3),'']],tipo+(h?' con historial':' con la ficha'));}
  eq(mov([persona('a1',9,{periodo_pago:'QUINCENAL',sal_semanal:4800,fecha_alta:'2027-01-02'})],40),[[],[],[],''],'quien cobra por quincena sigue al centro');
  // Al revés: centro normal con una persona partida, su 2 de enero es de la semana 41. Y la nota cuenta también a quien sólo tiene incidencias.
  box.OBRA=box.OBRAS[1];const partida='1 persona lleva su nómina del 01/01/2027 al 10/01/2027',m1=persona('n1',4,{obra_id:'normal'}),m2=persona('n2',5,{obra_id:'normal'});
  for(const [x,k,tipo] of [[{fecha_alta:'2027-01-02'},0,'ALTA'],[{fecha_reingreso:'2027-01-02'},1,'REINGRESO'],[{estatus:'BAJA',fecha_baja:'2027-01-02'},2,'BAJA']]){const ws=[m1,m2].map(w=>({...w,...x})),en=n=>[0,1,2].map(i=>i===k?[n]:[]);
   for(const h of [null,hist(ws,tipo)])eq([mov(ws,40,h),mov(ws,41,h)],[[...en(5),''],[...en(4),partida]],tipo+' en centro normal'+(h?' con historial':''));}
  const ab=[m1,m2].map(w=>({...w,fecha_alta:'2026-12-29',fecha_baja:'2027-01-02',estatus:'BAJA'})),marca=(ws,h=null)=>{box.WORKERS=ws;return box.movimientosSemana(40,'',h).altas.map(w=>[w.no_trab,!!w.mov_baja_misma_semana]);},dos=mapa(ab.map(w=>[w.id,[{subtipo:'ALTA',fecha:'2026-12-29'},{subtipo:'BAJA',fecha:'2027-01-02'}]]));
  eq([marca(ab),marca(ab,dos)],[[[4,false],[5,true]],[[4,false],[5,true]]],'«baja en la misma semana» es la semana de cada quien');
  const pe=[m1,m2].map(w=>({...w,estatus:'PENDIENTE',fecha_alta:'2027-01-02'}));box.WORKERS=pe;eq([40,41].map(s=>box.movimientosSemana(s).pend.map(w=>w.no_trab)),[[5],[4]],'y los pendientes');
  box.OBRA=box.OBRAS[0];const falta=w=>({id:'f'+w.id,trabajador_id:w.id,obra_id:O,tipo:'FALTA',activo:true,recurrente:false,semana:'S40',monto:1,ajustes_semana:{}});box.DESC=[falta(a1),falta(b1)];
  eq(mov([a1,b1],40),[[],[],[],suya],'sólo faltas');eq(mov([{...a2,estatus:'BAJA',fecha_baja:'2027-01-02'},a1,b1],40)[3],'2 personas llevan su nómina del 28/12/2026 al 03/01/2027','una baja y una falta');box.DESC=[];}

 /* ---------- Modelo de la proyección ---------- */
 box.WORKERS=[a1,a2,b1];box.motorNominaConfiguracion=()=>null;
 const m=box.proyModelo([a1,a2,b1],[],'S40',[]);
 eq(m.filas.map(x=>[x.w.no_trab,x.sueldo,x.periodo_propio||null]),[[1,a1.sal_semanal,{desde:'2026-12-28',hasta:'2027-01-03',dias:7,fecha_pago:'2026-12-30'}],[2,3000,{desde:'2026-12-28',hasta:'2027-01-03',dias:7,fecha_pago:'2026-12-30'}],[3,box.sueldoDelPeriodo(b1,'S40'),null]],'cada renglón con sus días');
 eq(box.proyFechasPropias(m.filas,'2026-12-28','2026-12-31'),{rango:['2026-12-28','2026-12-31'],nota:' · 2 personas con 7 días, del 28/12/2026 al 03/01/2027'},'el título dice los del centro y anota los demás');
 eq(box.proyFechasPropias(m.filas.slice(0,2),'2026-12-28','2026-12-31'),{rango:['2026-12-28','2027-01-03'],nota:''},'si todos llevan los mismos, el título es el suyo');
 eq(box.proyFechasPropias(m.filas.slice(2),'2026-12-28','2026-12-31'),{rango:['2026-12-28','2026-12-31'],nota:''});
 {const h=box.proyVistaPropios('S40',[a1,a2,b1]);ok(/2 personas llevan 7 días propios<\/b> \(28\/12\/2026 al 03\/01\/2027\), se paga el 30\/12\/2026: UNO \(2\)\./.test(h),h);eq(box.proyVistaPropios('S42',[a1,b1]),'');}

 /* ---------- Un libro por contratista ---------- */
 box.pcExigirMismasFechas([a1,b1],'2026-12-28','2026-12-31');n++;
 box.pcExigirMismasFechas([a1,a2],'2026-12-28','2027-01-03');n++;
 falla(()=>box.pcExigirMismasFechas([a1,b1],'2026-12-28','2027-01-03'),/28\/12\/2026 al 31\/12\/2026/,'con alguien del centro no se titula con siete días');
 for(const [ws,a,b] of [[[a1,b1],'2027-01-01','2027-01-10'],[[a1,a2],'2027-01-04','2027-01-10'],[[n1],'2027-01-01','2027-01-10'],[[n1,n2],'2027-01-04','2027-01-10']]){box.pcExigirMismasFechas(ws,a,b);n++;}
 falla(()=>box.pcExigirMismasFechas([a1],'2027-01-01','2027-01-07'),/04\/01\/2027 al 10\/01\/2027/);
 eq([[a1,'2027-01-01'],[a1,'2027-01-04'],[n1,'2027-01-01'],[n1,'2027-01-04'],[n1,'2026-12-28'],[b1,'2027-01-01']].map(([w,d])=>box.pcSemanaTrabajador(w,null,d)),['S41','S41','S41','S41','S40','S41'],'la semana de cada quien, por sus fechas o por las del centro');
 box.pcExigirMismasFechas([a1,n2],'2026-12-28','2027-01-03');n++; // semana completa en los dos centros

 /* ---------- Faltas y vacaciones para NOI ---------- */
 const F=box.PLATINUM_FALTAS_NOI,falta=(id,d)=>({id:id+d,obra_id:O,retroactivo:false,desde_aplicacion:null,hasta_aplicacion:null,empleado_id:id,fecha_aplicacion:d,id_incidencia:2,clase:'AUSENCIA',estado:'APLICADO',created_at:'2026-12-29T15:00:00Z'});
 const s40={clave:40,desde:'2026-12-28',hasta:'2026-12-31'},s41={clave:41,desde:'2027-01-01',hasta:'2027-01-10'};
 eq([F.abarca(O,s40),F.abarca(O,s41),F.abarca('normal',{clave:42,desde:'2027-01-11',hasta:'2027-01-17'})],[{desde:'2026-12-28',hasta:'2027-01-03'},{desde:'2027-01-01',hasta:'2027-01-10'},{desde:'2027-01-11',hasta:'2027-01-17'}],'qué días hay que leer');
 {const faltas=[falta('a1','2026-12-31'),falta('a1','2027-01-02'),falta('b1','2026-12-31'),falta('b1','2027-01-02')],de=s=>F.construir({obraId:O,semana:s,faltas,fichas:[a1,b1]}).filas.map(x=>[x.clave,x.desde]);
  eq([de(s40),de(s41)],[[[1,'2026-12-31'],[1,'2027-01-02'],[3,'2026-12-31']],[[3,'2027-01-02']]],'la falta del 2 de enero va en la nómina de cada quien, una sola vez');}
 {const V=box.PLATINUM_VACACIONES_NOI,vac=id=>({id:'v'+id,trabajador_id:id,obra_id:O,tipo:'VACACIONES',fecha_inicio:'2026-12-30',fecha_fin:'2027-01-02',dias:3,notas:'',activo:true,created_at:'2026-12-01T12:00:00Z'}),viejo=w=>({...w,fecha_alta:'2024-02-01'});
  const de=s=>V.construir({obraId:O,semana:s,vacaciones:[vac('a1'),vac('b1')],fichas:[viejo(a1),viejo(b1)],festivo:f=>f==='2027-01-01'}).filas.map(x=>[x.clave,x.desde,x.pago]);
  eq([de(s40),de(s41)],[[[1,'2026-12-30','2027-01-03'],[1,'2026-12-31','2027-01-03'],[1,'2027-01-02','2027-01-03'],[3,'2026-12-30','2026-12-31'],[3,'2026-12-31','2026-12-31']],[[3,'2027-01-02','2027-01-10']]],'vacaciones: días y pago de cada quien');}

 {// La falta del 2 de enero no cuenta como vacación para la prima, aunque «esta nómina» sea más larga para otros.
  const V=box.PLATINUM_VACACIONES_NOI,viejo=w=>({...w,fecha_alta:'2025-02-01'}),datos={vacaciones:[{id:'v1',trabajador_id:'a1',obra_id:O,tipo:'VACACIONES',fecha_inicio:'2027-01-04',fecha_fin:'2027-01-05',dias:2,activo:true,created_at:'2026-12-01T12:00:00Z'}],incidencias_empleados:[{id:'f1',empleado_id:'a1',fecha_aplicacion:'2027-01-02'},{id:'f2',empleado_id:'b1',fecha_aplicacion:'2027-01-02'}],trabajadores:[viejo(a1),viejo(b1)]};
  const consulta=async tabla=>J(datos[tabla]||[]),previo=box.leerPrestacionesTraslado;box.leerPrestacionesTraslado=async()=>null;{const r=await V.leer(consulta,{id:O},{...s41,clave:41});eq([...r.ausentes.keys()],['a1|2027-01-02'],'es de otra nómina para quien lleva la semana completa');}box.leerPrestacionesTraslado=previo;}

 /* ---------- Otros lugares que ubican una fecha en su nómina ---------- */
 {// Un centro con calendario semanal y quincenal: la fecha de una persona semanal se busca en el semanal.
  const q=(s,desde,hasta)=>({...semana(s,desde,hasta),periodo_id:'q'+s,periodicidad:'QUINCENAL'});listas.jire={estricto:true,periodos:[semana(50,'2026-12-07','2026-12-13'),semana(51,'2026-12-14','2026-12-20'),q(23,'2026-12-01','2026-12-15'),q(24,'2026-12-16','2026-12-31')],personas:[]};
  const obra={id:'jire',nombre:'CENTRO DOBLE',empresa_codigo:'JIRE'};box.OBRAS.push(obra);await box.PLATINUM_PERIODOS.cargar('jire');const w={...persona('j1',8),obra_id:'jire'};
  eq([box.semanaNominaDe(w,'2026-12-14'),box.diasInfonavitBaja(w,'2026-12-14'),box.diasInfonavitBaja(w,'2026-12-15')],[51,1,0],'no se detiene por la quincena de las mismas fechas');}
 {// Recibo de una persona partida en un centro normal, y al revés.
  const de=(a,b)=>`Periodo ${a} al ${b}`,antes=box.OBRA;box.OBRA=box.OBRAS[1];eq([box.detectaSemanaRecibo(de('01/Ene/2027','10/Ene/2027'),n1),box.detectaSemanaRecibo(de('01/Ene/2027','10/Ene/2027')),box.detectaSemanaRecibo(de('28/Dic/2026','03/Ene/2027'),n2)],['S41','S40','S40']);box.OBRA=antes;
  eq(box.detectaSemanaRecibo('Número de Nómina: 40 '+de('01/Ene/2027','10/Ene/2027'),b1),'S40','si el recibo dice su número, manda');}
 {// Tarjetas: quien entró el 2 de enero sale en la nómina de sus días.
  const alta=(w,x)=>({...w,fecha_alta:'2027-01-02',cuenta:'1234567890',...x});box.WORKERS=[alta(n1),alta(n2)];box.asSinServicioSemana=()=>new Set();const v=(a,b,s)=>box.reqCandidatos(a,b,s,false).verificar.map(w=>w.no_trab);
  eq([v('2026-12-28','2027-01-03',40),v('2027-01-04','2027-01-10',41)],[[5],[4]]);box.WORKERS=[alta(a1),alta(b1)];eq([v('2026-12-28','2026-12-31',40),v('2027-01-01','2027-01-10',41)],[[1],[3]]);}
 {// Libro por contratista del grupo con sus fechas en un centro normal: el cierre es el de su S41, no el de la S40 del centro.
  let pedidas=[];box.PLATINUM_FLOWS={obtenerVersiones:async(o,s)=>{pedidas.push(s);return {cierres:[]};}};await box.pcVersiones(['normal'],'S41','2027-01-01','2027-01-10','SEMANAL',[n1]);await box.pcVersiones(['normal'],'S41','2027-01-04','2027-01-10','SEMANAL',[n2]);await box.pcVersiones(['normal'],'S40','2026-12-28','2027-01-03','SEMANAL');eq(pedidas,['S41','S41','S40']);delete box.PLATINUM_FLOWS;
  const ev=(t,desde,hasta)=>({id:'e'+t,trabajador_id:t,obra_id:'normal',periodicidad:'SEMANAL',estado:'APLICADO',desde_aplicacion:desde,hasta_aplicacion:hasta}),m={filas:[],sem:'S41',semDe:w=>box.pcSemanaTrabajador(w,'S41','2027-01-01')};
  eq([box.jornadaSinFila(m,[ev('n1','2026-12-28','2026-12-31')]).length,box.jornadaSinFila(m,[ev('n1','2027-01-01','2027-01-10')]).length],[0,1],'la hora extra de su S40 no detiene el libro de su S41');}
 {// Papeles de prestaciones: la baja del 2 de enero en la nómina de cada quien, y se vuelve a ver aunque su año sea otro.
  const nodos={},nodo=i=>nodos[i]||(nodos[i]={value:'',textContent:'',disabled:false,insertAdjacentHTML(){}}),pide=[],antes={$:box.$,semRange:box.semRange,confirm:box.confirm};let avisos=[],propuestos='';
  const baja=w=>({...w,estatus:'BAJA',fecha_baja:'2027-01-02'});Object.assign(box,{$:nodo,WORKERS:[baja(a1),baja(b1)],PPF:{obra:O,semana:40,ejercicio:2026,filas:[],token:0},puedeEditarTrabajador:()=>true,pyDatosFrescos:async()=>true,toast:m=>avisos.push(m),confirm:m=>(propuestos=m,false),semRange:n=>n===40?['2026-12-28','2026-12-31']:['2027-01-01','2027-01-10'],ppfPintar:()=>{}});
  nodo('ppf-lista');const prep=async n=>{propuestos='';box.PPF.semana=n;nodo('ppf-sem').value=String(n);await box.ppfPrepararSemana();return propuestos.match(/Preparar (\d+)/)?.[1]||'0';};eq([await prep(40),await prep(41)],['1','1'],JSON.stringify(avisos));
  const filas=[{trabajador_id:'a1',ejercicio:2027,fecha_baja:'2027-01-02'},{trabajador_id:'x',ejercicio:2027,fecha_baja:'2027-10-05'}];box.sb={...box.sb,from:()=>{const q={select:()=>q,eq:()=>q,in:(c,v)=>(pide.push([c,v]),q),maybeSingle:async()=>({data:null,error:null})};return q;}};box.fetchAllRows=async f=>{f();return {data:J(filas),error:null};};nodo('ppf-sem').value='40';await box.ppfCargarSemana();
  eq([pide,box.PPF.filas.map(r=>r.trabajador_id)],[[['ejercicio',[2026,2027]]],['a1']]);Object.assign(box,antes);}
 {// «Faltan recibos»: no se le pide el de la S40 hasta que terminan sus días.
  const c={id:'k',obra_id:O,semana:40,periodo:'SEMANAL',estado:'AUTORIZADO',resumen:{desde:'2026-12-28',hasta:'2026-12-31'},con_recibo:false},pide=(w,hoy)=>{box.hoyMexico=()=>hoy;return box.faltantesReciboDe(w,null,[c]);};
  eq([pide(a1,'2027-01-02'),pide(a1,'2027-01-04'),pide(b1,'2027-01-02')],[[],[40],[40]]);}

 /* ---------- Dos reportes de NOI de la misma nómina ---------- */
 const libro=(nombre,hojas)=>{const wb=XLSX.utils.book_new();for(const [h,xs] of hojas)XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(xs),h);return new File([XLSX.write(wb,{bookType:'xlsx',type:'array'})],nombre);};
 const cab=(a,b)=>[['CENTRO FICTICIO'],[`Periodo del ${a} al ${b}`],['Clave','Nombre del trabajador','Neto pagado']];
 const uno=libro('NOMINA 40.xlsx',[['Hoja1',[...cab('28/Dic/2026','31/Dic/2026'),[3,'PERSONA 3 FICTICIA',1371.58],[1,'PERSONA 1 FICTICIA',0]]]]),dos=libro('NOMINA 40 COMPLETA.xlsx',[['Hoja1',[...cab('28/Dic/2026','03/Ene/2027'),[1,'PERSONA 1 FICTICIA',2400.26],[2,'PERSONA 2 FICTICIA',3000]]]]);
 const junto=await box.ctrlUnirArchivosNOI([uno,dos]);eq(junto.name,'NOMINA 40 + NOMINA 40 COMPLETA.xlsx');
 {const wb=XLSX.read(await junto.arrayBuffer(),{type:'array'});eq(wb.SheetNames,['NOMINA 40','NOMINA 40 COMPLETA']);eq(wb.SheetNames.map(h=>XLSX.utils.sheet_to_json(wb.Sheets[h],{header:1}).length),[5,5],'no se pierde ningún renglón');
  const rep=await box.ctrlUnirArchivosNOI([uno,libro('NOMINA 40.xls',[['A',[['x']]],['B',[['y']]]])]);eq(XLSX.read(await rep.arrayBuffer(),{type:'array'}).SheetNames.length,3,'mismo nombre: hojas distintas');}
 {const ver={'noi-preview':{innerHTML:''}},cierre={id:'c',obra_id:O,semana:40,periodo:'SEMANAL',estado:'BORRADOR',snapshot:{desde:'2026-12-28',hasta:'2026-12-31',items:[a1,a2,b1].map(w=>({trabajador_id:w.id,numero:w.no_trab,nombre:[w.primer_apellido,w.segundo_apellido,w.nombres].join(' '),tipo:'NOMINA',monto:box.sueldoDelPeriodo(w,'S40')}))}};
  Object.assign(box,{$:id=>ver[id]||null,_CTRL_CIERRE:cierre,WORKERS:[a1,a2,b1],ctrlSha:async()=>'a'.repeat(64),toast(){},ctrlEstado:String,ctrlTabla:(h,r)=>r.join(''),sb:{rpc:async()=>({data:[],error:null})},USER:{id:'u',email:'ficticio@test.invalid'},ctrlRespaldosCeroNOI:async()=>({sinServicio:new Map(),finiquitos:new Set()})});
  const nom=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].join(' '),fila=(w,m)=>[w.no_trab,nom(w),m],de=w=>box.sueldoDelPeriodo(w,'S40');
  const g4=libro('NOI 4.xlsx',[['Hoja1',[...cab('28/Dic/2026','31/Dic/2026'),fila(b1,de(b1)),fila(a1,0)]]]),g7=libro('NOI 7.xlsx',[['Hoja1',[...cab('28/Dic/2026','03/Ene/2027'),fila(a1,de(a1)),fila(a2,3000)]]]);
  const leer=async fs=>{box._CTRLNOI=null;ver['noi-preview'].innerHTML='';await box.ctrlLeerArchivoNOI({files:[fs.length>1?await box.ctrlUnirArchivosNOI(fs):fs[0]]});return box._CTRLNOI;};
  for(const orden of [[g4,g7],[g7,g4]]){const r=await leer(orden);ok(r,ver['noi-preview'].innerHTML);eq([r.rows.map(x=>[x.trabajador_numero,x.monto_platinum,x.monto_noi]).sort(),r.porRevisar,r.contradicciones],[[a1,a2,b1].map(w=>[w.no_trab,de(w),de(w)]),0,[]],'los dos reportes juntos, en cualquier orden: sin diferencias ni avisos');}
  {const r=await leer([g4]);eq([r.porRevisar,r.contradicciones],[2,[]],'uno solo deja sin NOI al otro grupo');}
  {const otra=libro('NOI S39.xlsx',[['Hoja1',[...cab('21/Dic/2026','27/Dic/2026'),fila(b1,de(b1))]]]),r=await leer([otra]);eq(r.contradicciones.length,1);ok(/21\/12\/2026 al 27\/12\/2026/.test(r.contradicciones[0]),r.contradicciones[0]);}
  // El de siete días de la S40 cargado en la S41 se superpone tres días: también se avisa.
  box._CTRL_CIERRE={...cierre,semana:41,snapshot:{...cierre.snapshot,desde:'2027-01-01',hasta:'2027-01-10'}};{const r=await leer([g7]);eq(r.contradicciones.length,1,'nómina equivocada');}
  // Con importe en los dos reportes no se elige ninguno.
  box._CTRL_CIERRE=cierre;{const malo=libro('NOI MAL.xlsx',[['Hoja1',[...cab('28/Dic/2026','31/Dic/2026'),fila(b1,de(b1)),fila(a1,1000)]]]);eq(await leer([malo,g7]),null);ok(/Trae neto en los dos reportes: \$1,?000(\.00)? en «NOI MAL\.xlsx» y /.test(ver['noi-preview'].innerHTML),ver['noi-preview'].innerHTML);
   // Aunque sea el mismo importe: se pagaría dos veces.
   const igual=libro('NOI IGUAL.xlsx',[['Hoja1',[...cab('28/Dic/2026','31/Dic/2026'),fila(b1,de(b1)),fila(a1,de(a1))]]]);eq(await leer([igual,g7]),null);ok(/Déjalo sólo en el de sus días/.test(ver['noi-preview'].innerHTML));
   // El mismo archivo elegido dos veces es uno solo.
   eq((await box.ctrlUnirArchivosNOI([g7,g7])).name,'NOI 7.xlsx');}
  // El renglón en cero que no cuenta se dice en pantalla.
  await leer([g4,g7]);ok(/1 renglón en \$0\.00 no cuenta porque su neto viene en el otro reporte: #1 /.test(ver['noi-preview'].innerHTML),ver['noi-preview'].innerHTML);
  // De qué semana es cada archivo lo dice su nombre completo, no el de la hoja recortado.
  {const sin=(n,...xs)=>libro(n,[['Hoja1',[['CENTRO FICTICIO'],['Clave','Nombre del trabajador','Neto pagado'],...xs]]]),r=await leer([sin('NOMINA SEMANAL OBRA FICTICIA SEMANA 40.xlsx',fila(b1,de(b1))),sin('NOMINAS SEMANA 40.xlsx',fila(a1,de(a1)),fila(a2,3000))]);eq(r.contradicciones,[],'son de la semana 40');
   const m=await leer([sin('NOMINA SEMANAL OBRA FICTICIA SEMANA 39.xlsx',fila(b1,de(b1))),g7]);eq(m.contradicciones.length,1);ok(/semana 39/.test(m.contradicciones[0]));}
  // Un archivo sin encabezados reconocibles se lee con ayuda, también junto a otro; si no se puede, se dice cuál es.
  {const raro=libro('RARO.xlsx',[['Hoja1',[['Cve.','Persona','A depositar'],[3,nom(b1),de(b1)]]]]);let pedidas=0,avisos=[];box.toast=m=>avisos.push(m);box.IA_FN={};box.IA_BANNER='';box.iaLlamar=async()=>(pedidas++,{ok:true,hoja:'RARO',fila_encabezado:1,columna_clave:1,columna_nombre:2,columna_neto:3});
   const r=await leer([raro,g7]);eq([pedidas,r?.porRevisar],[1,0],JSON.stringify(avisos));
   box.iaLlamar=async()=>({ok:false,error:'no se reconoce'});eq(await leer([raro,g7]),null);ok(/«RARO\.xlsx»: no se reconoce/.test(avisos.at(-1)),avisos.at(-1));
   await assert.rejects(box.ctrlUnirArchivosNOI([new File([],'VACIO.xlsx'),g7]),/«VACIO\.xlsx» está vacío/);n++;box.toast=()=>{};}
  // Sin días propios, un solo libro con dos hojas se compara como siempre: juntas para saber de qué periodo es y sin quitar ceros.
  {const P=box.PLATINUM_PERIODOS;box.PLATINUM_PERIODOS={...P,personas:()=>[],propio:()=>null};
   const dos=libro('NOMINA SEMANA 51.xlsx',[['Hoja1',[...cab('28/Dic/2026','31/Dic/2026'),fila(b1,1000)]],['Hoja2',[['Clave','Nombre del trabajador','Neto pagado'],fila(a2,1000)]]]);eq((await leer([dos])).contradicciones,[],'mandan las fechas del archivo');
   const cero=libro('NOI.xlsx',[['Hoja1',[...cab('28/Dic/2026','31/Dic/2026'),fila(b1,1000)]],['Hoja2',[['Clave','Nombre del trabajador','Neto pagado'],fila(b1,0)]]]);eq(await leer([cero]),null,'el cero no se descarta en silencio');box.PLATINUM_PERIODOS=P;}}

 /* ---------- Faltas ya capturadas al cambiar los días ---------- */
 {for(const m of ['56-calendario-core','114-parametros-nomina'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
  const core=box.PLATINUM_CALENDARIO_CORE,P=box.PLATINUM_PARAMETROS,cat=[{id:2,clase:'AUSENTISMO',automatismo:'FALTA'}],seis=['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-02','2027-01-03'];
  // Lo mismo que daría capturarlas de nuevo, una por una, con los días ya guardados.
  const captura=(w,destino,fechas)=>core.useIncidencias(w,{fecha:fechas.at(-1),id_incidencia:2},{destino,eventos:fechas.slice(0,-1).map((f,i)=>({id:'e'+i,clase:'AUSENCIA',estado:'APLICADO',retroactivo:false,id_incidencia:2,fecha_aplicacion:f})),descuentos:[]},cat,box.descuentoFaltasNOI);
  const plan=(personas,primera,segunda,faltas)=>({primera:{semana:40,...primera},segunda:{semana:41,...segunda},faltas:personas.map(w=>({trabajador_id:w.id,numero:w.no_trab,antes:[{semana:40,monto:1},{semana:41,monto:1}],primera:faltas.filter(f=>f<=primera.hasta),segunda:faltas.filter(f=>f>primera.hasta)}))});
  const C=completas('x').map(({trabajador_id,semana,...x})=>x),D=partidas('x').map(({trabajador_id,semana,...x})=>x),fichas=ws=>new Map(ws.map(w=>[w.id,w]));
  for(const w of [a1,a2]){const r=P.recalcularFaltas(plan([w],...C,seis),fichas([w]))[0],q=captura(w,{semana:40,desde:C[0].desde,hasta:C[0].hasta},seis);
   eq([r.primera,r.segunda],[q.monto_grupo,null],'las seis faltas en la semana completa');eq([r.primera,q.contrato._calculo_incidencia.dias],[w.sal_semanal,7],'quien no trabajó ningún día no cobra');}
  for(const w of [b1]){const r=P.recalcularFaltas(plan([w],...D,seis),fichas([w]))[0];eq([r.primera,r.segunda],[captura(w,{semana:40,desde:D[0].desde,hasta:D[0].hasta},seis.slice(0,4)).monto_grupo,captura(w,{semana:41,desde:D[1].desde,hasta:D[1].hasta},seis.slice(4)).monto_grupo],'de regreso al centro: 4 y 10 días');}
  // La siguiente nómina es una semana normal con el neto de la ficha.
  {const r=P.recalcularFaltas(plan([a1],...C,['2026-12-29','2027-01-05','2027-01-06']),fichas([a1]))[0];eq([r.primera,r.segunda],[captura(a1,{semana:40,desde:C[0].desde,hasta:C[0].hasta},['2026-12-29']).monto_grupo,captura(a1,{semana:41,desde:C[1].desde,hasta:C[1].hasta},['2027-01-05','2027-01-06']).monto_grupo],'cada nómina con lo suyo');ok(r.primera>0&&r.segunda>r.primera);}
  // El importe nuevo es el que la proyección espera: no lo marca como desactualizado.
  {const r=P.recalcularFaltas(plan([a1],...C,seis.slice(0,2)),fichas([a1]))[0],d={id:'d',trabajador_id:'a1',obra_id:O,activo:true,recurrente:false,tipo:'FALTA',semana:'S40',monto:r.primera,ajustes_semana:{_grupo_calendario:true,_periodo_nomina:{desde:C[0].desde,hasta:C[0].hasta},_calculo_incidencia:{version:1,motor_nomina:'SEMANAL_V1',modo:'AUTOMATICO',faltas:2,incapacidad_imss:0,premios:0,sd:a1.sd,sdi:a1.sdi,sueldo_registrado:a1.sal_semanal,dias:7}}};
   box.DESC.push(d);eq(box.incAuditarCalculoGuardado(d,a1).desactualizado,false);box.retencionesFueraDeCalendario(a1,'S40');n++;box.DESC.pop();}
  falla(()=>P.recalcularFaltas(plan([a1],...C,seis),new Map()),/No se pudo leer la ficha de #1/);
  falla(()=>P.recalcularFaltas(plan([a1],...C,seis.slice(0,1)),fichas([{...a1,sal_semanal:500}])),/sueldo registrado de #1 es menor/);eq(P.recalcularFaltas({},new Map()),[]);
  // Manda el salario que revisó el servidor, aunque la ficha se haya leído un instante antes o después.
  {const q=plan([a1],...C,seis);Object.assign(q.faltas[0],{sd:a1.sd,sdi:a1.sdi,sal_semanal:a1.sal_semanal});eq(P.recalcularFaltas(q,fichas([{...a1,sd:500,sdi:525,sal_semanal:3300}]))[0].primera,a1.sal_semanal);
   q.faltas[0].sal_semanal=0;falla(()=>P.recalcularFaltas(q,fichas([a1])),/#1 tiene faltas capturadas y su ficha no tiene sueldo semanal/);}}
 console.log('PASS parámetros por persona: '+n+' comprobaciones');
})().catch(e=>{console.error(e);process.exit(1);});
