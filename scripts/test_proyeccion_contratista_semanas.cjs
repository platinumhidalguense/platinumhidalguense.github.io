// «Por contratista» abarca varios centros y cada uno numera sus semanas desde su inicio. Caso de origen: el diferencial
// (previsión) no aparecía al generar desde JARDINES (semana 25) para trabajadores de INFONAVIT (semana 36 del mismo
// periodo). Código real de 00 (difDe, SEMANA1), 29 (isoWeekDe), 13 (pcSemanaTrabajador) y 10 (proyModelo); datos ficticios.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),acorn=require('acorn');
let n=0;const J=v=>v===undefined?v:JSON.parse(JSON.stringify(v)),ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;};
const pick=(p,names)=>{const s=fs.readFileSync(p,'utf8');let out='';for(const nd of acorn.parse(s,{ecmaVersion:'latest'}).body){
 const k=nd.type==='FunctionDeclaration'?nd.id.name:nd.type==='VariableDeclaration'?nd.declarations[0].id.name:null;if(names.includes(k))out+=s.slice(nd.start,nd.end).replace(/^const /,'var ')+'\n';}return out;};
const box={Date,Math,Number,String,Object,Array,JSON,console,window:{},consultas:[],
 OBRAS:[{id:'adm',nombre:'ADMINISTRACION FICTICIA',fecha_inicio:null},{id:'inf',nombre:'OBRA A FICTICIA',fecha_inicio:'2026-03-30'},{id:'jar',nombre:'OBRA B FICTICIA',fecha_inicio:'2026-06-15'}],
 DIFS:[{trabajador_id:'w1',semana:'S36',monto:500,activo:true},{trabajador_id:'w2',semana:'S25',monto:785.28,activo:true},{trabajador_id:'w3',semana:'S36',monto:300,activo:true},{trabajador_id:'w1',semana:'S25',monto:9999,activo:true}],
 redondearCentavos:x=>Math.round((x+Number.EPSILON)*100)/100,normSem:s=>String(s||'').replace(/\D/g,''),motorNominaDe:()=>'SEMANAL_V1',motorNominaConfiguracion:()=>null,
 proyRetenciones:(w,sem)=>{box.consultas.push([w.id,sem]);return [];},proyFiniquito:w=>({w,fin:true,costo:0,neto:0,items:[]}),finTransDe:()=>false};
box.window=box;box.calendarioConParametros=()=>null;box.sueldoDelPeriodo=w=>w.sal_semanal;vm.createContext(box);require('./soporte_periodo_propio.cjs')(box);
vm.runInContext(pick('frontend/modulos/00-configuracion-utilidades.js',['SEMANA1'])+pick('frontend/modulos/29-bajas-creditos-motor.js',['isoWeekDe'])
 +pick('frontend/modulos/13-control-salarial-diferenciales.js',['pcSemanaTrabajador'])+pick('frontend/modulos/10-proyeccion-nomina.js',['proyModelo','proySueldoPeriodo','proyInicioVigencia','proyOrdenRetencion','proyRepartirRetenciones','proySumarRetenciones']),box);
vm.runInContext("function difDe(tid,sem){const ns=normSem(sem);const d=(DIFS||[]).find(x=>x.activo!==false&&x.trabajador_id===tid&&String(x.semana).replace(/\\D/g,'')===ns);return d?Number(d.monto):0;}",box);
const w=(id,obra,periodo='SEMANAL')=>({id,obra_id:obra,no_trab:1,sal_semanal:2534,periodo_pago:periodo,cuenta:'1234567890',forma_pago:'TRANSFERENCIA'});
// Traducción de semana: mismo periodo (30/11–06/12/2026), número de cada centro.
eq(['adm','inf','jar'].map(o=>box.pcSemanaTrabajador(w('x',o),'S25','2026-11-30')),['S36','S36','S25'],'semana propia de cada centro');
eq(box.pcSemanaTrabajador(w('x','inf','QUINCENAL'),'S25','2026-11-30'),'S25','quincenales conservan la clave elegida');
eq(box.pcSemanaTrabajador(w('x','desconocido'),'S25','2026-11-30'),'S25','centro desconocido conserva la clave');
eq(box.pcSemanaTrabajador(w('x','inf'),'S25',''),'S25','sin fecha conserva la clave');
// Caso de origen: generado desde la obra B (S25) para personal de la obra A y de la administración.
const act=[w('w1','inf'),w('w2','jar'),w('w3','adm')];
const sinTraduccion=box.proyModelo(act,[],'S25',[]);
eq(sinTraduccion.filas.map(x=>x.prevision),[9999,785.28,0],'antes: toma la semana 25 para todos (diferenciales equivocados o ausentes)');
box.consultas.length=0;
const con=box.proyModelo(act,[],'S25',[],x=>box.pcSemanaTrabajador(x,'S25','2026-11-30'));
eq(con.filas.map(x=>x.prevision),[500,785.28,300],'con la semana de cada centro: cada diferencial correcto');
eq(box.consultas,[['w1','S36'],['w2','S25'],['w3','S36']],'incidencias y créditos con la semana de su centro');
eq(con.neto,box.redondearCentavos(3*2534+500+785.28+300),'neto incluye todas las previsiones');
// Un solo centro (proyección normal): sin traducción, mismo resultado que antes.
eq(box.proyModelo([w('w2','jar')],[],'S25',[]).filas[0].prevision,785.28,'proyección de un centro: sin cambios');
console.log('PASS proyección por contratista: '+n+' comprobaciones; semana propia de cada centro para diferenciales, incidencias y créditos.');
