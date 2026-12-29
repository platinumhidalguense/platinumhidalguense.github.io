// Rendimiento del Conciliador en el cliente (Supabase simulado con latencia, datos sintéticos, sin navegador):
// número de solicitudes y rondas por recorrido (abrir, navegar, volver, evento en vivo, escritura, guardar NOI) con la versión
// anterior (git 27a3938, lo publicado el 28/12/2026; BASE_REF para otra) y la actual, y el mismo resultado visible/financiero en ambas.
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict'),{execFileSync}=require('child_process'),{parseHTML}=require('linkedom');
const RAIZ=path.join(__dirname,'..'),MOD=n=>'frontend/modulos/'+n+'.js';
const LAT=Number(process.env.LAT||40);
function fuente(rel,version){if(version==='actual')return fs.readFileSync(path.join(RAIZ,rel),'utf8');
 try{return execFileSync('git',['show',(process.env.BASE_REF||'27a3938')+':'+rel],{cwd:RAIZ,encoding:'utf8',stdio:['ignore','pipe','ignore']});}catch{return null;}}
const umd=src=>{const m={exports:{}};new Function('module','window',src)(m,undefined);return m.exports;};
const dormir=ms=>new Promise(r=>setTimeout(r,ms));
// ---------- Datos sintéticos (400 personas por semana) ----------
function semanal(sem,obra='o',actual=30){const hist=sem!==actual,c={id:'c'+sem,obra_id:obra,semana:sem,periodo:'SEMANAL',estado:'BORRADOR',snapshot_sha256:'s'+sem,snapshot:{desde:'2026-11-16',hasta:'2026-11-22',empresa_codigo:'SINT',items:Array.from({length:400},(_,i)=>({trabajador_id:'w'+i,numero:i+1,nombre:'PERSONA '+i,monto:1000+i,tipo:'NOMINA'}))}};
 const permisos={admin:true,escritura:!hist,aprobar_cierre:!hist,transferencia:false};
 return {obra_id:obra,semana:sem,semana_actual:actual,desde:'2026-11-16',hasta:'2026-11-22',modo:hist?'HISTORICO':'ACTUAL',solo_lectura:hist,permisos,semanas:[{semana:30},{semana:29},{semana:28}],cierres:[{...c,neto:1}],
  detalle:{cierre:c,diagnostico:{filas:c.snapshot.items.map(x=>({numero:x.numero,nombre:x.nombre,tipo:'NOMINA',motor:x.monto,noi:x.monto}))},versiones:[],pagos:[],cheques:[],flujo:{version_id:'v'}},
  expediente:{obra_id:obra,cierre_id:c.id,estado:{id:'e'+sem,paso_actual:1,revision:1},archivos:[],solo_lectura:hist,resumen:{noi:{cero:true,guardado:true,filas_guardadas:400,diferencias:0},personas:[]}},
  personas:c.snapshot.items.map(x=>({numero:x.numero,nombre:x.nombre+' S'+sem,contratista:'C',fuente:'NOI',esperado:x.monto,banco:x.monto,cheque:0,saldo:0,estado:'BANCO_REGISTRADO'})),
  transferencias:c.snapshot.items.slice(0,380).map(x=>({id:'p'+sem+x.numero,numero:x.numero,nombre:x.nombre,estado:'EXITOSO',importe:x.monto,clase:'GLOBAL',banco:'BBVA'})),cheques:[{id:'q'+sem,no_trab:1,nombre:'PERSONA 0',estatus:'PENDIENTE',importe:100,semana:'S'+sem}],
  alertas:[{numero:1,nombre:'PERSONA 0',importe:100,severidad:'AMBAR',descripcion:'Cheque pendiente S'+sem}],finiquitos:[]};}
// ---------- Montaje del conciliador (60/61/62) con una versión dada ----------
function montarConciliador(version){
 const fuentes=Object.fromEntries(['58-conciliador-core','59-conciliador-persistencia','60-conciliador-general-stepper','61-conciliacion-semanal','62-conciliador-semanal-interfaz'].map(n=>[n,fuente(MOD(n),version)]));
 if(Object.values(fuentes).some(x=>x==null))return null;
 const {window,document}=parseHTML('<html><body><main id="scr-app"><section id="conciliador-root"></section></main><div id="modal"></div></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._v=v;}});
 window.PLATINUM_CONCILIADOR_CORE=umd(fuentes['58-conciliador-core']);window.PLATINUM_CONCILIADOR_PERSISTENCIA=umd(fuentes['59-conciliador-persistencia']);window.PLATINUM_CONCILIACION_SEMANAL=umd(fuentes['61-conciliacion-semanal']);
 const sol=[],mensajes=[],$=id=>document.getElementById(id);
 const box={window,document,AbortController,setTimeout,clearTimeout,structuredClone,USER:{id:'u'},OBRA:{id:'o',nombre:'CENTRO SINTETICO'},VIEW:'conciliador',WORKERS:[],CHEQUES:[],PAGOS:[],CIERRES:[],CTRLNOI:[],DOCSX:[],
  sb:{rpc:async(name,p)=>{const t0=Date.now();await dormir(LAT);sol.push({name,accion:p.p_accion||null,semana:p.p_semana??null,t0,t1:Date.now()});
   if(name==='control_conciliacion_semanal')return {data:semanal(p.p_semana||30)};
   if(name==='control_conciliador_general'&&p.p_accion==='PASO')return {data:{id:'e30',paso_actual:Number(p.p_datos.paso),revision:2}};
   return {data:{}};},storage:{}},
  $: $,esc:v=>String(v??'').replaceAll('<','&lt;'),money:v=>Number(v||0).toFixed(2),ctrlTabla:(h,r)=>'<table>'+r.join('')+'</table>',sha256Hex:async()=>'',modal:h=>$('modal').innerHTML=h,closeModal:()=>$('modal').innerHTML='',toast:x=>mensajes.push(x),semObra:()=>30,
  razonSocialEmpresa:()=>'PLATINUM',empresaDeObra:()=>'PLATINUM',puedeEditarTrabajador:()=>true,fullName:w=>w.nombres,PLATINUM_FLOWS:{cargarContexto:()=>{},tablaSaldos:()=>'',tablaSolicitudes:()=>''},setView:v=>{box.VIEW=v;window.PLATINUM_CONCILIADOR_SEMANAL.montar();}};
 Object.assign(globalThis,require('./soporte_semana_operativa.cjs'));vm.createContext(Object.assign(box,require('./soporte_semana_operativa.cjs')));for(const n of ['60-conciliador-general-stepper','62-conciliador-semanal-interfaz'])vm.runInContext(fuentes[n],box);
 window.PLATINUM_GESTION_CHEQUES={montar:()=>{},refrescar:()=>{},salir:()=>{},ocultar:()=>{}};
 const settle=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));};
 const esperarQuieto=async()=>{await settle();let n=-1;while(n!==sol.length){n=sol.length;await dormir(LAT*2);await settle();}};
 const texto=()=>$('conciliador-root').textContent.replace(/\s+/g,' ');
 return {window,box,sol,mensajes,settle,esperarQuieto,texto,$};}
async function recorrido(version){
 const x=montarConciliador(version);if(!x)return null;const {window,box,sol,esperarQuieto,texto,$}=x,S=window.PLATINUM_CONCILIADOR_SEMANAL,pasos=[];
 const paso=async(nombre,fn,espera=0)=>{const n0=sol.length,t0=Date.now();await fn();if(espera)await dormir(espera);await esperarQuieto();pasos.push({nombre,solicitudes:sol.length-n0,ms:Date.now()-t0,texto:texto()});};
 await paso('abrir flujo S30',()=>S.montar());
 await paso('navegar a S29',()=>$('cs-semana').onchange({target:{value:'29'}}));
 await paso('volver a S30',()=>$('cs-semana').onchange({target:{value:'30'}}));
 await paso('5 avisos en vivo (pagos/obligaciones)',async()=>{for(let i=0;i<5;i++){S.invalidarDerivados();await dormir(8);}},1500);
 await paso('escritura (cambiar paso)',async()=>{box.document.querySelector('[data-paso="2"]').click();});
 await paso('navegar a S29 tras escribir',()=>$('cs-semana').onchange({target:{value:'29'}}));
 box.CHEQUES.push({id:'nuevo',semana:'S30',estatus:'EXPEDIDO',importe:1,updated_at:'x'});
 await paso('volver a S30 con fuentes cambiadas',()=>$('cs-semana').onchange({target:{value:'30'}}));
 return {pasos,mensajes:x.mensajes};}
// ---------- Guardado NOI (97 + adaptadores de 60) ----------
async function guardadoNOI(version){
 const src=fuente(MOD('97-conciliador-noi-guardado'),version);if(!src)return null;const NOI=umd(src);
 const H='h'.repeat(64),rows=Array.from({length:400},(_,i)=>({trabajador_numero:i+1,monto_noi:1000+i,monto_platinum:1000+i}));
 const srv={cierre:{id:'c30',obra_id:'o',semana:30,periodo:'SEMANAL',estado:'BORRADOR',snapshot:{empresa_codigo:'SINT'},snapshot_sha256:'s30',archivo_noi_sha256:null},noi:{guardado:false,filas_guardadas:0,fotografia_sha256:'s30',reporte_sha256:null},
  archivo:{id:'a1',etapa:1,sha256:H,revision:1,propuesta:{hash:H,snapshot_sha256:'s30',rows}}};
 const sol=[],copia=v=>JSON.parse(JSON.stringify(v));
 const rpc=async(accion,fn)=>{const t0=Date.now();await dormir(accion==='DETALLE'?LAT*3:LAT);sol.push({accion,t0,t1:Date.now()});return fn();};
 const DETALLE=()=>rpc('DETALLE',()=>({cierre:copia(srv.cierre),diagnostico:{filas:rows.map(r=>({numero:r.trabajador_numero,noi:r.monto_noi}))}}));
 const ESTADO=()=>rpc('ESTADO',()=>({obra_id:'o',cierre_id:'c30',resumen:{noi:copia(srv.noi)},archivos:[copia(srv.archivo)]}));
 const vigente=()=>true;
 const cfgBase={vigente,hash:async()=>H,estado:()=>{},importar:()=>rpc('IMPORTAR_NOI',()=>{srv.cierre.archivo_noi_sha256=H;Object.assign(srv.noi,{guardado:true,filas_guardadas:rows.length,reporte_sha256:H});return {filas:rows.length,diagnostico:{filas:[]}};}),
  vincular:(a,p)=>rpc('PROPUESTA',()=>{srv.archivo={...srv.archivo,propuesta:copia(p),revision:srv.archivo.revision+1};return copia(srv.archivo);})};
 // Adaptadores tal como los construye 60 en cada versión.
 const cfg=version==='actual'
  ?{...cfgBase,leer:async()=>{const [d,e]=await Promise.all([DETALLE(),ESTADO()]);return {...d,resumen:e.resumen,archivos:e.archivos};},leerEstado:async()=>{const e=await ESTADO();return {obra_id:e.obra_id,cierre_id:e.cierre_id,resumen:e.resumen,archivos:e.archivos};}}
  :{...cfgBase,leer:async()=>{const d=await DETALLE();const e=await ESTADO();return {...d,resumen:e.resumen,archivos:e.archivos};}};
 const t0=Date.now();const r=await NOI.useGuardadoNOI(cfg).guardar({cierre:srv.cierre&&{...copia(srv.cierre)},archivo:copia(srv.archivo),lectura:{rows,file:{arrayBuffer:async()=>new ArrayBuffer(1)},hash:H},escritura:true});
 const ms=Date.now()-t0;let rondas=0,fin=-1;for(const s of [...sol].sort((a,b)=>a.t0-b.t0)){if(s.t0>=fin)rondas++;fin=Math.max(fin,s.t1);}
 return {r,ms,solicitudes:sol.length,rondas,detalle:sol.filter(s=>s.accion==='DETALLE').length,acciones:sol.map(s=>s.accion).join(',')};}
// Después de la versión de referencia, sin pagos ni originales el paso 3 lo dice en un renglón; el resto del texto debe ser idéntico.
const sinConsejo=t=>t.replace(/Si NOI trae números o sueldos distintos.*?preparar la fotografía dos veces\./g,'');
const rotulos=t=>t.replaceAll('Bloques por semana','Cheques por semana').replaceAll('Finiquito por transferencia autorizada','Importar comprobante de finiquito')
 .replaceAll('Originales y lecturas guardadas · 0Pagos ya registrados del periodo','Todavía no hay pagos registrados de este periodo.');
(async()=>{
 const antes=await recorrido('base'),despues=await recorrido('actual');
 assert(despues,'No se pudo montar la versión actual');assert.equal(despues.mensajes.length,0,despues.mensajes.join('\n'));
 const n=k=>despues.pasos.find(p=>p.nombre===k).solicitudes;
 assert.equal(n('abrir flujo S30'),1);assert.equal(n('navegar a S29'),1);
 assert.equal(n('volver a S30'),0,'Volver a una semana sin cambios usa la copia local');
 assert.equal(n('5 avisos en vivo (pagos/obligaciones)'),1,'Una ráfaga de avisos produce una sola recarga');
 assert.equal(n('navegar a S29 tras escribir'),1,'Una escritura invalida la copia local');
 assert.equal(n('volver a S30 con fuentes cambiadas'),1,'Una firma distinta obliga a consultar');
 if(antes){for(const p of despues.pasos){const q=antes.pasos.find(x=>x.nombre===p.nombre);assert.equal(sinConsejo(p.texto),rotulos(q.texto),'Mismo contenido visible: '+p.nombre);}}
 const nA=await guardadoNOI('base'),nD=await guardadoNOI('actual');
 assert(nD.r.guardado&&!nD.r.vinculo_pendiente,'El guardado NOI debe completarse');
 assert(nD.rondas<(nA?nA.rondas:99)&&nD.detalle<(nA?nA.detalle:99),'Menos rondas y lecturas DETALLE');
 if(nA){const sinDatos=x=>({...x,datos:undefined});assert.deepEqual(sinDatos(nD.r),sinDatos(nA.r));assert.deepEqual(nD.r.datos,nA.r.datos,'Mismos datos finales del guardado NOI');}
 const tabla=(a,d)=>d.pasos.map(p=>{const q=a?.pasos.find(x=>x.nombre===p.nombre);return `  ${p.nombre}: ${q?q.solicitudes+' sol/'+q.ms+' ms → ':''}${p.solicitudes} sol/${p.ms} ms`;}).join('\n');
 console.log('Recorrido (latencia simulada '+LAT+' ms por solicitud):\n'+tabla(antes,despues));
 console.log(`  guardar NOI: ${nA?nA.solicitudes+' sol, '+nA.rondas+' rondas, '+nA.detalle+' DETALLE, '+nA.ms+' ms ['+nA.acciones+'] → ':''}${nD.solicitudes} sol, ${nD.rondas} rondas, ${nD.detalle} DETALLE, ${nD.ms} ms [${nD.acciones}]`);
 console.log('PASS rendimiento conciliador cliente: solicitudes por recorrido, caché por semana con invalidación, avisos agrupados y guardado NOI con mismo resultado'+(antes?' que la versión anterior.':' (sin git: sólo versión actual).'));
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
