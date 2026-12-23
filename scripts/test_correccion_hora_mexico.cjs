// Fecha de la Ciudad de México: «hoy», la semana en curso y las capturas nocturnas no se adelantan al día siguiente.
// Ejecuta el código real de los módulos con el reloj simulado, en un equipo con hora de México y en otros con hora distinta.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{spawnSync}=require('node:child_process');
const raiz=path.resolve(__dirname,'..'),leer=f=>fs.readFileSync(path.join(raiz,f),'utf8'),modulo=f=>leer('frontend/modulos/'+f);
if(!process.env.PRUEBA_ZONA){
 for(const zona of ['America/Mexico_City','UTC','Asia/Tokyo']){
  const r=spawnSync(process.execPath,[__filename],{env:{...process.env,TZ:zona,PRUEBA_ZONA:zona},encoding:'utf8'});
  process.stdout.write(r.stdout);if(r.status){process.stderr.write(r.stderr);process.exit(1);}
 }
 return;
}
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m+' ['+process.env.TZ+']');n++;};
// Declaraciones de primer nivel por nombre (las que no existan se omiten: la prueba falla por el resultado, no por el texto).
const tomar=(archivo,nombres)=>{const s=modulo(archivo);return acorn.parse(s,{ecmaVersion:'latest'}).body
 .filter(x=>x.type==='FunctionDeclaration'&&nombres.includes(x.id.name)||x.type==='VariableDeclaration'&&x.declarations.some(d=>nombres.includes(d.id.name))).map(x=>s.slice(x.start,x.end)).join('\n');};
const reloj={t:0};class Fecha extends Date{constructor(...a){if(a.length)super(...a);else super(reloj.t);}static now(){return reloj.t;}}
const poner=t=>{reloj.t=Date.parse(t+':00-06:00');};
const c={console,Date:Fecha,Intl,Math,Number,String,Object,Map,Set,window:{},OBRA:{id:'o',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'},OBRAS:[],F_SEM:'2026-03-30',DOCSX:[]};c.globalThis=c;
vm.createContext(c);
vm.runInContext([
 tomar('00-configuracion-utilidades.js',['fechaMexico','today','fmtD','semBase','semanaBaseObra','isoWeek','weekBounds']),
 tomar('28-personal-historico-plantilla.js',['phHoy']),tomar('29-bajas-creditos-motor.js',['isoWeekDe','semanaBaseObra']),
 tomar('30-contratistas-alertas.js',['repseEstatus']),tomar('32-legajos.js',['hoyMexico'])].join('\n'),c);
const correr=codigo=>vm.runInContext(codigo,c);

const CASOS=[ // hora de México, hoy, lunes, domingo, semana del centro que inició el 30/03/2026
 ['2026-12-23T17:59','2026-12-23','2026-12-21','2026-12-27',39],
 ['2026-12-23T18:30','2026-12-23','2026-12-21','2026-12-27',39],
 ['2026-12-23T23:30','2026-12-23','2026-12-21','2026-12-27',39],
 ['2026-12-27T18:30','2026-12-27','2026-12-21','2026-12-27',39], // domingo por la noche: la semana no ha terminado
 ['2026-12-27T23:59','2026-12-27','2026-12-21','2026-12-27',39],
 ['2026-12-28T00:01','2026-12-28','2026-12-28','2027-01-03',40],
 ['2026-12-31T19:30','2026-12-31','2026-12-28','2027-01-03',40], // fin de año por la noche: sigue siendo 2026
 ['2027-01-01T00:01','2027-01-01','2026-12-28','2027-01-03',40]];
for(const[t,hoy,lunes,domingo,semana]of CASOS){
 poner(t);
 eq(correr('today()'),hoy,t+': hoy');eq(correr('hoyMexico()'),hoy,t+': fecha del centro');eq(correr('phHoy()'),hoy,t+': personal a una fecha');
 eq(correr('weekBounds()'),[lunes,domingo],t+': lunes y domingo de la semana en curso');
 eq(correr('isoWeek()'),semana,t+': semana del centro');eq(correr('isoWeekDe(OBRA,new Date())'),semana,t+': semana de cualquier centro');
}
// Marcas de tiempo del servidor: se muestran con el día de México; las fechas escritas no se mueven.
eq(correr("[fmtD('2027-01-01T01:30:00+00:00'),fmtD('2027-01-01T01:30:00.123456+00:00'),fmtD('2027-01-01T05:59:59Z'),fmtD('2027-01-01T06:00:00Z')]"),['31/12/2026','31/12/2026','31/12/2026','01/01/2027'],'captura nocturna');
eq(correr("[fmtD('2026-12-31'),fmtD('2027-01-01'),fmtD(''),fmtD(null),fmtD('2026-12-31T23:00:00')]"),['31/12/2026','01/01/2027','','','31/12/2026'],'fechas escritas');
eq(correr("[fechaMexico('2026-12-31'),fechaMexico('2027-01-01T01:30:00+00:00'),fechaMexico(new Date('2027-01-01T01:30:00Z'))]"),['2026-12-31','2026-12-31','2026-12-31'],'fecha única');
// Vigencia REPSE a 30 días: mismo resultado de día y de noche.
for(const t of ['2026-12-23T12:00','2026-12-23T21:00']){poner(t);
 eq(['2026-12-22','2026-12-23','2027-01-22','2027-01-23'].map(v=>{c.V=v;return correr('repseEstatus({repse_vigencia:V})');}),['VENCIDO','POR VENCER','POR VENCER','VIGENTE'],t+': vigencia REPSE');}

// Calendario NOI y tablero: usan (o igualan) la misma regla.
const p={console,Date:Fecha,Intl,Math,Number,String,Object,Map,Set,JSON,Promise,Error,window:{},OBRAS:[],OBRA:null};p.globalThis=p;vm.createContext(p);
vm.runInContext(tomar('00-configuracion-utilidades.js',['fechaMexico','today']),p);vm.runInContext(modulo('98-periodos-noi.js'),p);
const tablero=require(path.join(raiz,'frontend/modulos/90-tablero-modelo.js')),delTablero=tablero.calendario?.fechaLocal;assert(delTablero,'calendario del tablero');
for(const x of ['2026-12-23T23:59:00Z','2026-12-24T00:30:00Z','2026-12-28T05:30:00Z','2027-01-01T01:30:00+00:00','2027-01-01T06:00:00Z']){
 c.X=x;p.X=x;const base=correr('fechaMexico(X)');eq(vm.runInContext('window.PLATINUM_PERIODOS.fechaLocal(X)',p),base,'calendario NOI '+x);eq(vm.runInContext('window.PLATINUM_PERIODOS.fechaLocal(new Date(X))',p),base,'calendario NOI (reloj) '+x);eq(delTablero(x),base,'tablero '+x);
}
// Cambio de contratista capturado de noche: cuenta el día de México (antes caía en la semana siguiente si era domingo).
{const s=modulo('101-personal-semana.js').match(/^ const fecha10=.*$/m);assert(s,'fecha10');
 eq(vm.runInContext('(()=>{'+s[0]+';return [fecha10("2026-12-28T02:00:00+00:00"),fecha10("2026-12-27"),fecha10(null)];})()',c),['2026-12-27','2026-12-27',null],'historial por semana');}

// Ningún archivo vuelve a obtener «hoy» (o hoy ± días) con la fecha de Greenwich, ni corta una captura a su día de Greenwich.
if(process.env.TZ==='UTC'){
 const archivos=[...JSON.parse(leer('frontend/modulos.json')).modules,...fs.readdirSync(raiz).filter(f=>/^(platinum-.*|concentrado-contratistas)\.js$/.test(f))];
 const prohibido=[/new Date\(\)\.toISOString\(\)\.(slice|substring|substr)\(0, ?(4|7|10)\)/,/new Date\(Date\.now\(\)[^)]*\)\.toISOString\(\)\.(slice|substring|substr)\(0, ?(4|7|10)\)/,/new Date\(\)\.toISOString\(\)\.split\(/,
  /String\([\w.]*(created_at|updated_at|fecha_hora|declarado_en|capturado)[^)]*\)\.slice\(0, ?(4|10)\)/];
 const faltas=[];for(const f of archivos)leer(f).split('\n').forEach((l,i)=>{if(prohibido.some(re=>re.test(l)))faltas.push(f+':'+(i+1));});
 eq(faltas,[],'usa today() o fechaMexico() del módulo 00');
 const formatos=archivos.filter(f=>/(en-CA|sv-SE)/.test(leer(f))).map(f=>path.basename(f)).sort();
 eq(formatos,['00-configuracion-utilidades.js','108-formatos-rh-captura.js','90-tablero-modelo.js'],'una sola conversión a fecha de México (el tablero conserva la suya porque también se prueba sin la aplicación, y los formatos de Recursos Humanos piden además la hora)');
}
console.log('PASS fecha de la Ciudad de México en equipo con zona '+process.env.TZ+' ('+n+' comprobaciones)');
