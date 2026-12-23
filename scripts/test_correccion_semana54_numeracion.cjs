// La numeración semanal del centro sigue corriendo después de la 53 (54, 55, …) en pantallas, incapacidades, IDSE y ejercicio;
// la semana 53 y las anteriores no cambian. Funciones reales de los módulos; datos sintéticos.
'use strict';const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{contexto,semanas}=require('./soporte_semana54.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const V={id:'V',nombre:'CENTRO V',empresa_codigo:'PLATINUM',fecha_inicio:null,semana_base:'2025-12-29'},S={id:'S',nombre:'CENTRO S',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',semana_base:null},J={id:'J',nombre:'CENTRO J',empresa_codigo:'JIRE',fecha_inicio:null,semana_base:null};
(async()=>{
 const {box,R,PER,document}=contexto({obras:[V,S,J],calendarios:{J:semanas('J','2027-07-19',52,83,2)},hoy:'2027-01-05'});
 for(const o of [V,S,J])await PER.cargar(o.id);
 // 1) Número y fechas al cruzar el año
 box.OBRA=V;eq([R('isoWeek()'),R('semRange(53)'),R('semRange(54)'),R('semRange(55)')],[54,['2026-12-28','2027-01-03'],['2027-01-04','2027-01-10'],['2027-01-11','2027-01-17']],'53, 54 y 55 del centro V');
 box.OBRA=S;eq([R('isoWeek()'),R('semRange(53)'),R('semRange(54)')],[41,['2027-03-29','2027-04-04'],['2027-04-05','2027-04-11']],'53 y 54 del centro S');
 // 2) Tope único y ejercicio por el jueves de la semana
 eq([1,53,54,106,520].map(x=>box.semanaValida(x)),[true,true,true,true,true],'semanas válidas');
 eq([0,-1,521,54.5,'','x',null,2700,2725,9999].map(x=>box.semanaValida(x)),Array(10).fill(false),'fuera de rango');
 eq([2701,2724,2801].map(x=>box.semanaValida(x)),[true,true,true],'claves quincenales');
 eq([52,53,54].map(x=>box.ejercicioSemana(V,x)),[2026,2026,2027],'V: la 53 es de 2026 y la 54 de 2027');
 eq([40,41,53,54].map(x=>box.ejercicioSemana(S,x)),[2026,2027,2027,2027],'S: el ejercicio cambia sin reiniciar el número');
 // 3) Incapacidad del 30 dic al 12 ene: ningún día se pierde
 box.OBRA=V;const caso={id:'c',certificado_desde:'2026-12-30',certificado_hasta:'2027-01-12'};
 eq(box.ctrlSemanasIMSS(caso),[53,54,55],'las tres semanas del certificado');eq(box.ctrlDiasFueraIMSS(caso),[],'sin días fuera');
 box.OBRA=J;const largo={id:'d',certificado_desde:'2027-07-28',certificado_hasta:'2027-08-06',dias_certificados:10,control_casos_imss_semanas:[]};
 eq([box.ctrlSemanasIMSS(largo),box.ctrlDiasFueraIMSS(largo)],[[53],['2027-08-02','2027-08-03','2027-08-04','2027-08-05','2027-08-06']],'calendario NOI terminado: se identifican los días sin periodo');
 box._CTRLIMSS=[largo];box.openCtrlSemanaIMSS('d');const av=document.querySelector('[data-ims-fuera]');ok(av&&/5 día\(s\)/.test(av.textContent)&&av.getAttribute('role')==='alert','el aviso se muestra en el calendario del certificado');
 // 4) Movimientos para IDSE
 const X=box.window.PLATINUM_IDSE||(()=>{require('node:vm').runInContext(fs.readFileSync(path.join(__dirname,'../frontend/modulos/100-reporte-idse.js'),'utf8'),box);return box.PLATINUM_IDSE;})();
 const w=X.semanasCentro({base:'2025-12-29',hasta:'2027-02-03'}),de=f=>{const x=w.find(s=>s.desde<=f&&f<=s.hasta);return x&&[x.clave??x.semana??x.numero,x.ejercicio??x.anio];};
 ok(w.length===58,'numera hasta la fecha pedida');eq([de('2027-01-02'),de('2027-01-05')],[[53,2026],[54,2027]],'IDSE: 53 de 2026 y 54 de 2027');
 ok(X.semanasCentro({base:'2025-12-29'}).length===53,'sin fecha límite se conservan 53 semanas');
 // 5) Ninguna pantalla vuelve a limitar la semana a 53
 const dir=path.join(__dirname,'..'),archivos=[...fs.readdirSync(dir+'/frontend/modulos').map(x=>'frontend/modulos/'+x),'platinum-pagos-sabado.js','platinum-rrhh.js','platinum-workflows.js','concentrado-contratistas.js','frontend/index.template.html'].filter(x=>/\.(js|html)$/.test(x));
 const malos=[];for(const f of archivos)fs.readFileSync(path.join(dir,f),'utf8').split('\n').forEach((l,i)=>{if(/max="53"|(sem|semana|s|n|clave)\s*(<=|>)\s*53\b/.test(l))malos.push(f+':'+(i+1));});
 eq(malos,[],'sin topes de 53');
 console.log('PASS numeración corrida después de la semana 53: '+n+' comprobaciones.');
})().catch(e=>{console.error(e);process.exitCode=1;});
