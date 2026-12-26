// Revisión de importes: lo que pagó el finiquito de una ficha anterior no se vuelve a ofrecer y la prima pagada no reaparece
// por un aumento. Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
const code=[];for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json')).modules){const s=fs.readFileSync(p,'utf8');for(const n of acorn.parse(s,{ecmaVersion:'latest'}).body)if(n.type==='FunctionDeclaration'||n.type==='VariableDeclaration'&&n.declarations.some(d=>['PERIODOS','ISR_M','F_SEM','SEMANA1','normSem','esc','money','fmtD','today','iniAntig'].includes(d.id.name)))code.push(s.slice(n.start,n.end));}
(async()=>{
class Hoy extends Date{constructor(...a){super(...(a.length?a:['2026-12-22T19:30:00Z']));}}
const box={CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81},motores_nomina:{}},window:{},DESC:[],DIFS:[],VAC:[],PRIMAS:[],CHEQUES:[],console,Intl,Date:Hoy};vm.createContext(box);vm.runInContext(code.join('\n'),box);
box.today=()=>'2026-12-22';box.fullName=w=>w.nombres;
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;},si=(t,re,m)=>{assert.match(t,re,m);n++;},no=(t,re,m)=>{assert.doesNotMatch(t,re,m);n++;};
const w={id:'nueva',obra_id:'B',no_trab:192,nombres:'PERSONA FICTICIA',estatus:'ACTIVO',periodo_pago:'SEMANAL',sd:362,sdi:380.35,fecha_alta:'2025-12-20',fecha_reingreso:null};
const fin={trabajador_id:'anterior',numero:139,centro:'CENTRO <A>',fecha_baja:'2026-12-22',importe:11085.34,desglosado:true,dias_ganados:12,dias_anteriores:0,dias_proporcional:0.115068,prima_ganada:12,prima_proporcional:0.115068,vacaciones:4385.65,prima:1096.41,aguinaldo:5281.23,separacion:0};
const servidor=(finiquitos=[],sueldos=[])=>{box.sb={rpc:async()=>({data:{obra_id:'B',vacaciones:[],actas:[],nom035:[],prima_pagos:[],finiquitos,sueldos_prima:sueldos}})};return box.leerPrestacionesTraslado('B');};

// 1. Sin ficha anterior: el saldo y la prima de siempre.
await servidor();let s=box.saldoVac(w),p=box.primaVac(w);
eq([s.anios,s.derecho,s.gozados,s.saldo],[1,12,0,12],'primer aniversario sin finiquito anterior');eq([p.total,p.pagado,p.falta],[1086,0,1086],'prima completa pendiente');
// 2. Con el finiquito de la ficha anterior: ya cobró los 12 días y la prima.
await servidor([{trabajador_id:'nueva',finiquitos:[fin]}]);s=box.saldoVac(w);p=box.primaVac(w);
eq([s.derecho,s.gozados,s.pagados,s.saldo],[12,0,12,0],'los días pagados en el finiquito no vuelven al saldo');eq([p.total,p.pagado,p.finiquito,p.falta],[1086,0,1086,0],'la prima pagada en el finiquito no vuelve a faltar');
// 3. Un finiquito sin desglose no se descuenta solo: se avisa.
await servidor([{trabajador_id:'nueva',finiquitos:[{...fin,desglosado:false}]}]);eq(box.saldoVac(w).saldo,12,'sin desglose no se inventa el descuento');
// 4. Baja anterior al aniversario: sólo cuenta la parte proporcional que pagó del año que terminó.
await servidor([{trabajador_id:'nueva',finiquitos:[{...fin,fecha_baja:'2026-06-20',dias_ganados:0,dias_proporcional:6,prima_ganada:0,prima_proporcional:6}]}]);
eq([box.saldoVac(w).saldo,box.primaVac(w).falta],[6,543],'medio año pagado en la ficha anterior');
// 5. Prima pagada con el sueldo de ese día: un aumento posterior no la deja incompleta; un pago parcial sí conserva lo que falta.
await servidor([],[{id:'p1',sd:362}]);box.PRIMAS=[{id:'p1',trabajador_id:'nueva',activo:true,periodo:2027,monto:1086}];
eq(box.primaVac({...w,sd:400}).falta,0,'prima completa pagada antes del aumento');
box.PRIMAS=[{id:'p1',trabajador_id:'nueva',activo:true,periodo:2027,monto:543}];eq(box.primaVac({...w,sd:400}).falta,600,'media prima pagada: falta la mitad al sueldo de hoy');box.PRIMAS=[];
// 6. Avisos: qué pagó, sin desglose, sin finiquito, con prima de antigüedad y persona que siguió en otra ficha.
const aviso=v=>box.avisosFiniquitoPrevio(v);
si(aviso({finiquitos_previos:[fin]}),/12\.12 día\(s\) de vacaciones, \$1,096\.41 de prima y \$5,281\.23 de aguinaldo: ya están descontados/,'dice qué se descontó');
si(aviso({finiquitos_previos:[fin]}),/CENTRO &lt;A&gt;/,'el nombre del centro va protegido');no(aviso({finiquitos_previos:[fin]}),/antigüedad o indemnización/,'sin prima de antigüedad no se menciona');
si(aviso({finiquitos_previos:[{...fin,separacion:78060.01}]}),/\$78,060\.01 de prima de antigüedad o indemnización, que aquí NO se descuenta/,'la prima de antigüedad ya pagada se avisa');
si(aviso({finiquitos_previos:[{...fin,desglosado:false}]}),/sin desglose en el sistema.*puede repetirse/,'importe escrito a mano');si(aviso({finiquitos_previos:[{...fin,desglosado:false,importe:0}]}),/no tiene finiquito registrado/,'baja sin finiquito');
si(aviso({ficha_posterior:{...fin,importe:100}}),/siguió en CENTRO/,'la ficha vieja avisa que la persona siguió');eq(aviso({}),'','sin fichas relacionadas no hay aviso');
// 7. Finiquito: la prima de años anteriores que se muestra es la que se pagará; la de días ya gozados se informa aparte.
const dom={};box.$=id=>dom[id]||(dom[id]={dataset:{},value:'',innerHTML:'',hidden:false});box.prFechaCorta=x=>x;
const vac={anios:3,derecho:16,aniversario:'2026-12-20',pendientes:16,prima_total:1448,prima_pendiente:1448,anticipadas:0,prima_anticipada:0,registros:1,anteriores_dias:4,anteriores_prima:2534,anteriores:[]};
box.prPrepararVacaciones(w,{vacaciones:vac});
si(dom['pr-vac-ant-info'].innerHTML,/\$1,448\.00 de vacaciones y \$362\.00 de prima/,'4 días × 362 × 25 %');si(dom['pr-vac-info'].innerHTML,/\$2,172\.00 de prima sin pago registrado por días que ya gozó: no se suman/,'el resto se informa aparte');
box.prPrepararVacaciones(w,{vacaciones:{...vac,anteriores_dias:0,anteriores_prima:1086}});eq(dom['pr-vac-anteriores'].hidden,true,'sin días no hay pregunta');si(dom['pr-vac-info'].innerHTML,/\$1,086\.00 de prima sin pago registrado/,'aunque no queden días, la prima se informa');
box.prPrepararVacaciones(w,{vacaciones:{...vac,anteriores_prima:362}});no(dom['pr-vac-info'].innerHTML,/sin pago registrado por días que ya gozó/,'si coincide no se agrega nada');
// 8. Lo pendiente antes de eliminar a alguien muestra el importe del cheque.
box.CHEQUES=[{trabajador_id:'nueva',eliminado:false,estatus:'PENDIENTE',num_cheque:'510',importe:1234.5}];eq(box.pendientesDeTrabajador(w),['Cheque 510 de $1,234.50 · pendiente'],'importe del cheque');
console.log(`PASS revisión de importes: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
