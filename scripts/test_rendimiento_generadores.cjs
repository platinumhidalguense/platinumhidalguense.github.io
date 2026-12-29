// Rendimiento de generadores (07 dl, 09 reporte de documentación, 10 proyección, 11 expedientes, 34 tablero, 100 IDSE)
// en Chromium con datos sintéticos del centro G y Supabase simulado (scripts/soporte_rendimiento.cjs). Compara la versión
// anterior de ESTOS módulos (git 27a3938, lo publicado el 28/12/2026, o BASE_REF; el resto, igual) con la actual: mismo archivo generado (todas las entradas del XLSX:
// hojas, celdas, estilos resueltos por celda, filas y combinaciones; salvo la fecha de creación de docProps y la hora impresa)
// y mismo tablero, y mide tareas largas. En la versión actual, además, el tablero ante la falla de cada fuente.
// Uso: node scripts/test_rendimiento_generadores.cjs   (REPS=n para más repeticiones; BASE_MS=latencia por solicitud)
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),http=require('http'),{execFileSync}=require('child_process');
const RAIZ=path.join(__dirname,'..');
let sim,chromium,JSZip;
try{sim=require('./soporte_rendimiento.cjs');({chromium}=sim.playwright());JSZip=require('./node_modules/jszip');}
catch(e){console.log('ALCANCE PÚBLICO test_rendimiento_generadores: falta Playwright/Chromium o el soporte de rendimiento ('+String(e.message).slice(0,80)+'); se omite.');process.exit(0);}
const MIOS=['07-exportacion-corporativa','09-documentacion-reportes','10-proyeccion-nomina','11-expedientes-excel','34-dashboard-respaldos','100-reporte-idse'].map(n=>'frontend/modulos/'+n+'.js');
const REPS=Number(process.env.REPS||1),BASE_MS=Number(process.env.BASE_MS||80);
// Referencia «antes»: lo publicado el 28/12/2026 (BASE_REF para otra). Sin esa versión, se omite.
const BASE=process.env.BASE_REF||'27a3938';
try{execFileSync('git',['cat-file','-e',BASE+':frontend/modulos/11-expedientes-excel.js'],{cwd:RAIZ,stdio:'ignore'});}catch{console.log('ALCANCE PÚBLICO test_rendimiento_generadores: no está la versión de referencia '+BASE+'; se omite.');process.exit(0);}
function app(version){
 const manifest=JSON.parse(fs.readFileSync(path.join(RAIZ,'frontend/modulos.json'),'utf8'));
 const src=manifest.modules.map(p=>{if(version==='antes'&&MIOS.includes(p))return execFileSync('git',['show',BASE+':'+p],{cwd:RAIZ,encoding:'utf8',maxBuffer:64<<20});return fs.readFileSync(path.join(RAIZ,p),'utf8');}).join('');
 const plantilla=fs.readFileSync(path.join(RAIZ,'frontend/index.template.html'),'utf8');
 return {html:require('./soporte_librerias.cjs').sinSello(plantilla.replace('<!-- PLATINUM_APP -->','<script src="__app.js"></script>')),app:src};
}
function servidor(pagina){return new Promise(res=>{const s=http.createServer((q,r)=>{const u=decodeURIComponent(new URL(q.url,'http://l').pathname);
 if(u==='/'||u==='/index.html'){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});r.end(pagina.html);return;}
 if(u==='/__app.js'){r.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});r.end(pagina.app);return;}
 const f=path.join(RAIZ,path.normalize(u));if(!f.startsWith(RAIZ+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}
 r.writeHead(200,{'access-control-allow-origin':'*'});fs.createReadStream(f).pipe(r);});s.listen(0,'127.0.0.1',()=>res({s,base:'http://127.0.0.1:'+s.address().port}));});}
const INIT=String.raw`(()=>{window.__LT=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__LT.push({s:e.startTime,d:e.duration});}).observe({type:'longtask',buffered:true});}catch(e){}
 window.__BLOBS=[];const co=URL.createObjectURL;URL.createObjectURL=function(b){try{if(b&&b.size&&!/javascript/i.test(b.type||''))window.__BLOBS.push({t:performance.now(),b});}catch(e){}return co.apply(this,arguments);};
 window.__b64=async i=>{const u=new Uint8Array(await window.__BLOBS[i].b.arrayBuffer());let s='';for(let k=0;k<u.length;k+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(k,k+0x8000));return btoa(s);};})();`;
/* xlsx-js-style numera fuentes/rellenos/bordes según los libros escritos antes en el mismo hilo: la comparación resuelve cada
   índice de estilo (s="N") a su definición completa (fuente, relleno, borde, formato numérico, alineación) y compara eso. */
function resolverEstilos(entradas){
 const st=entradas['xl/styles.xml'];if(st==null)return entradas;
 const bloque=(tag,item)=>{const m=st.match(new RegExp('<'+tag+'[^>]*>([\\s\\S]*?)</'+tag+'>'));if(!m)return [];return m[1].match(new RegExp('<'+item+'\\b[^>]*?(?:/>|>[\\s\\S]*?</'+item+'>)','g'))||[];};
 const fonts=bloque('fonts','font'),fills=bloque('fills','fill'),borders=bloque('borders','border'),xfs=bloque('cellXfs','xf'),fmts={};
 for(const m of st.matchAll(/<numFmt numFmtId="(\d+)" formatCode="([^"]*)"/g))fmts[m[1]]=m[2];
 const res=xfs.map(x=>x.replace(/fontId="(\d+)"/,(_,i)=>'font='+fonts[+i]).replace(/fillId="(\d+)"/,(_,i)=>'fill='+fills[+i]).replace(/borderId="(\d+)"/,(_,i)=>'border='+borders[+i]).replace(/numFmtId="(\d+)"/,(_,i)=>'fmt='+(fmts[i]??i)));
 const out={};for(const [n,v] of Object.entries(entradas)){if(n==='xl/styles.xml'){out[n]='(resuelto por celda)';continue;}
  out[n]=/^xl\/worksheets\/sheet\d+\.xml$/.test(n)?v.replace(/<(c|row)\b([^>]*?)\ss="(\d+)"/g,(_,t,pre,i)=>'<'+t+pre+' s=«'+res[+i]+'»'):v;}
 return out;}
async function contenidoXlsx(b64){const zip=await JSZip.loadAsync(Buffer.from(b64,'base64'));const out={};for(const n of Object.keys(zip.files).sort()){if(zip.files[n].dir||n==='docProps/core.xml')continue;out[n]=(await zip.files[n].async('string')).replace(/\d{1,2}\/\d{1,2}\/\d{4},? \d{1,2}:\d{2}(:\d{2})?\s?[ap]\.\s?m\./g,'FECHA_HORA_EXPORTACION').replace(/\d{1,2}\/\d{1,2}\/\d{4} \d{2}:\d{2} \(hora de México\)/g,'FECHA_HORA_EXPORTACION');}return resolverEstilos(out);}
async function correr(version,{datos,G}){
 const {s,base}=await servidor(app(version));const browser=await chromium.launch({headless:true});const res=[];
 try{for(let rep=0;rep<REPS;rep++){
  const server=sim.crearServidor({datos,latencia:{base:BASE_MS,porCien:2}});
  const ctx=await browser.newContext({bypassCSP:true,viewport:{width:1366,height:768},acceptDownloads:true});const page=await ctx.newPage();const errores=[];
  page.on('pageerror',e=>errores.push(e.message.slice(0,160)));page.on('dialog',d=>d.accept().catch(()=>{}));
  await page.addInitScript(INIT);await sim.conectarPagina(page,{base,server});
  const hasta=async(cond,max=120000)=>{await page.waitForFunction(cond,null,{timeout:max,polling:50});};
  await page.goto(base+'/index.html',{waitUntil:'domcontentloaded'});await hasta(()=>document.querySelector('#empresa-selector .empresa-btn')&&document.getElementById('scr-app')?.dataset.nav==='empresa');
  await page.evaluate(()=>document.querySelector('#empresa-selector .empresa-btn').click());await hasta(()=>document.getElementById('scr-app').dataset.nav==='obra'&&document.querySelectorAll('.obra-tab').length>0);
  await page.evaluate(id=>[...document.querySelectorAll('.obra-tab')].find(b=>b.getAttribute('onclick')?.includes(id)).click(),G.id);
  await hasta(()=>document.getElementById('scr-app').dataset.nav==='trabajadores'&&document.querySelectorAll('#tbody tr[data-padron-trabajador]').length>0);
  await page.evaluate(()=>navVista('vac'));await hasta(()=>typeof OBRA_CARGA_COMPLETA!=='undefined'&&OBRA_CARGA_COMPLETA,120000);await page.evaluate(()=>setView('trab'));
  const boton=l=>`(()=>{const b=[...document.querySelectorAll('[data-nav-label]')].find(b=>b.dataset.navLabel===${JSON.stringify(l)});const code=b.getAttribute('onclick');return (new Function('return ('+code.replace(/;?\s*$/,'')+')')).call(b);})()`;
  const fila={};
  async function paso(nombre,accion,listo,archivo){
   await page.evaluate(()=>new Promise(r=>setTimeout(r,300)));
   const [nLT,nB]=await page.evaluate(()=>[__LT.length,__BLOBS.length]);
   const r=await page.evaluate(async([acc,lis,nb])=>{const t0=performance.now();let err=null;try{await (new Function('return (async()=>{'+acc+'})()'))();}catch(e){err=e.message;}
     const lim=t0+120000;while(performance.now()<lim){await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));let ok=false;try{ok=(new Function('nb','return ('+lis+')'))(nb);}catch(e){}if(ok)break;}
     return {t0,listo:performance.now()-t0,err};},[accion,listo,nB]);
   await page.evaluate(()=>new Promise(r=>setTimeout(r,400)));
   const lts=await page.evaluate(([i,t0,f])=>__LT.slice(i).filter(x=>x.s>=t0-5&&x.s<=t0+f+5).map(x=>x.d),[nLT,r.t0,r.listo]);
   const m={listo:Math.round(r.listo),lt_max:Math.round(Math.max(0,...lts)),lt_suma:Math.round(lts.reduce((a,b)=>a+b,0)),err:r.err};
   if(archivo){const n=await page.evaluate(()=>__BLOBS.length);if(n>nB)m.archivo=await contenidoXlsx(await page.evaluate(i=>__b64(i),n-1));}
   if(nombre==='tablero_34')m.tablero=await page.evaluate(()=>document.getElementById('dash-body')?.textContent.replace(/\s+/g,' '));
   fila[nombre]=m;
  }
  await paso('reporte_docs_09_abrir',boton('Reporte de documentación'),`!!document.getElementById('rd-obra')`);
  await paso('reporte_docs_09',`$('rd-obra').value=OBRA.id;rdObraCambia();await exportReporteDocs();`,`__BLOBS.length>nb`,true);
  await page.evaluate(()=>closeModal(true));
  await paso('tablero_34',boton('Dashboard ejecutivo'),`!!document.getElementById('dash-body')&&document.getElementById('dash-body').innerHTML.length>0`);
  await paso('reporte_ejecutivo_34',`await exportReporteEjecutivo();`,`__BLOBS.length>nb`,true);
  await page.evaluate(()=>closeModal(true));
  await paso('proyeccion_10_abrir',boton('Proyección de nómina'),`!!document.getElementById('py-btn')&&!document.getElementById('py-btn').disabled`);
  await paso('proyeccion_10',`await exportProyeccion();`,`__BLOBS.length>nb`,true);
  await page.evaluate(()=>closeModal(true));
  await paso('idse_100_abrir',`await PLATINUM_DISPMAG.abrir();`,`!!document.getElementById('idse-semana')&&!document.getElementById('idse-semana').disabled`);
  await page.evaluate(()=>closeModal(true));
  await paso('expedientes_11',boton('Exportar expedientes (filtro actual)'),`__BLOBS.length>nb`,true);
  /* Tablero con una fuente que falla (sólo versión actual, primera repetición): aviso con la causa y «Reintentar», sin
     indicadores ni ceros; al reintentar con la fuente ya disponible, el mismo tablero que sin error. */
  if(version==='despues'&&rep===0){
   const manejar=server.manejar;let falla=null;
   server.manejar=async spec=>spec.table&&spec.table===falla?JSON.stringify({data:null,error:{message:'fallo simulado de '+falla},count:null}):manejar(spec);
   fila.tablero_errores={};
   for(const tabla of ['trabajadores','cheques','descuentos','documentos']){
    await page.evaluate(()=>closeModal(true));falla=tabla;
    await page.evaluate(boton('Dashboard ejecutivo'));await hasta(()=>!!document.getElementById('dash-reintentar'),30000);
    const vista=await page.evaluate(()=>({dash:window._DASH,cuerpo:!!document.getElementById('dash-body'),graficas:document.querySelectorAll('#modal canvas,.modal canvas').length,
     alerta:document.querySelector('#modals .modal [role="alert"]')?.textContent.replace(/\s+/g,' ').trim()||''}));
    falla=null;await page.evaluate(()=>document.getElementById('dash-reintentar').click());
    await hasta(()=>!!document.getElementById('dash-body')&&document.getElementById('dash-body').innerHTML.length>0,60000);
    await page.evaluate(()=>new Promise(r=>setTimeout(r,300)));
    vista.reintento=await page.evaluate(()=>document.getElementById('dash-body')?.textContent.replace(/\s+/g,' '));
    fila.tablero_errores[tabla]=vista;
   }
   server.manejar=manejar;await page.evaluate(()=>closeModal(true));
   /* Expedientes de toda la obra con cambios durante las pausas entre bloques de hojas:
      (a) mismo centro, fuentes recargadas o vaciadas (OBRA con otros campos, CUADS, DOCSX, VAC): el libro sale idéntico,
          armado con la copia tomada al inicio; (b) clic en otro centro (selectObra): se cancela y no se descarga nada. */
   const exp={};let nb=await page.evaluate(()=>__BLOBS.length);
   exp.copia_pausa=await page.evaluate(async()=>{const o=OBRA,c=CUADS,d=DOCSX,v=VAC;let pausa=false;
    const p=exportExpedientesGlobal();pausa=true;
    OBRA={...o,nombre:'CENTRO CAMBIADO DURANTE LA EXPORTACION',tipo:'OFICINA',empresa_codigo:'OTRA'};CUADS=[];DOCSX=[];VAC=[];
    try{await p;}finally{OBRA=o;CUADS=c;DOCSX=d;VAC=v;}return pausa;});
   await hasta(`__BLOBS.length>${nb}`,120000);
   exp.copia=await contenidoXlsx(await page.evaluate(i=>__b64(i),nb));
   await page.evaluate(()=>new Promise(r=>setTimeout(r,500)));nb=await page.evaluate(()=>__BLOBS.length);
   exp.otro=await page.evaluate(async()=>{const antes=OBRA.id,otra=OBRAS.find(o=>o.id!==antes&&o.activa!==false);
    const p=exportExpedientesGlobal();selectObra(otra.id);const cambio=OBRA.id!==antes;await p;
    const aviso=[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/Se canceló la exportación de expedientes/.test(e.textContent||''));
    return {cambio,aviso};});
   await page.evaluate(()=>new Promise(r=>setTimeout(r,2500)));
   exp.otro.descargas=await page.evaluate(n=>__BLOBS.length-n,nb);
   fila.expedientes_cambios=exp;
  }
  fila.segundo_plano=await page.evaluate(()=>typeof XLSX_SEGUNDO_PLANO==='undefined'?null:{usos:XLSX_SEGUNDO_PLANO.usos,respaldos:XLSX_SEGUNDO_PLANO.respaldos});
  fila.errores=errores;res.push(fila);await ctx.close();
 }}finally{await browser.close();s.close();}
 return res;
}
// Cambio previsto del reporte de documentación (23/12/2026): la columna se llama CUMPLIDOS y cada semana dice cuántos expedientes están completos.
const previsto=(k,x)=>k!=='reporte_docs_09'?x:x.replace('<v>ENTREGADOS</v>','<v>CUMPLIDOS</v>').replace(/(SEMANA \d+  —  \d+ trabajador\(es\))  —  \d+ con expediente completo/g,'$1');
const pct=(xs,p)=>{const a=xs.filter(x=>x!=null).sort((x,y)=>x-y);return a.length?a[Math.min(a.length-1,Math.ceil(p/100*a.length)-1)]:null;};
(async()=>{
 const d=sim.crearDatos();
 // Una baja de la semana con INFONAVIT o FONACOT exige su desglose y detiene la proyección: aquí esos créditos son préstamos.
 {const bajas=new Set(d.datos.trabajadores.filter(w=>w.fecha_baja).map(w=>w.id));for(const x of d.datos.descuentos)if(['INFONAVIT','FONACOT'].includes(x.tipo)&&bajas.has(x.trabajador_id))x.tipo='PRESTAMO';}
 const antes=await correr('antes',d),despues=await correr('despues',d);
 for(const [n,v] of [['antes',antes],['después',despues]])assert.deepEqual(v.flatMap(x=>x.errores),[],'Errores de página ('+n+')');
 const pasos=Object.keys(despues[0]).filter(k=>!['errores','segundo_plano','tablero_errores','expedientes_cambios'].includes(k));const lineas=[];
 {const x=despues[0].expedientes_cambios;assert(x,'faltan los casos de expedientes con cambios durante la exportación');
  assert.equal(x.copia_pausa,true,'la exportación hizo pausa con el libro a medias');
  assert.deepEqual(Object.keys(x.copia),Object.keys(despues[0].expedientes_11.archivo),'expedientes con fuentes recargadas: mismas entradas');
  for(const n of Object.keys(x.copia))assert.equal(x.copia[n],despues[0].expedientes_11.archivo[n],'expedientes con fuentes recargadas a la mitad: mismo contenido en '+n);
  assert.equal(x.otro.cambio,true,'selectObra cambió de centro durante la exportación');assert.equal(x.otro.aviso,true,'aviso de exportación cancelada');
  assert.equal(x.otro.descargas,0,'sin descarga cuando cambia el centro durante la exportación');}
 const fuentes={trabajadores:'Trabajadores',cheques:'Cheques',descuentos:'Créditos activos',documentos:'Acuses IMSS'};
 for(const [tabla,v] of Object.entries(despues[0].tablero_errores||{})){
  assert.equal(v.dash,null,tabla+': sin datos del tablero tras el error');assert.equal(v.cuerpo,false,tabla+': sin indicadores tras el error');assert.equal(v.graficas,0,tabla+': sin gráficas tras el error');
  assert(v.alerta.includes(fuentes[tabla])&&v.alerta.includes('fallo simulado de '+tabla),tabla+': el aviso nombra la fuente y la causa ('+v.alerta+')');
  assert.equal(v.reintento,despues[0].tablero_34.tablero,tabla+': «Reintentar» muestra el mismo tablero');
 }
 assert.equal(Object.keys(despues[0].tablero_errores||{}).length,4,'se probaron los errores de las 4 fuentes del tablero');
 for(const k of pasos){
  const a=antes[0][k],b=despues[0][k];assert(!b.err,k+': '+b.err);
  if(a.archivo||b.archivo){assert(a.archivo&&b.archivo,k+': falta el archivo generado');assert.deepEqual(Object.keys(b.archivo),Object.keys(a.archivo),k+': mismas entradas del XLSX');
   for(const n of Object.keys(a.archivo)){a.archivo[n]=previsto(k,a.archivo[n]);b.archivo[n]=previsto(k,b.archivo[n]);if(b.archivo[n]!==a.archivo[n]){const x=a.archivo[n],y=b.archivo[n];let i=0;while(i<x.length&&x[i]===y[i])i++;console.error(k,n,'difiere en',i,'\nANTES  ',x.slice(Math.max(0,i-300),i+200),'\nDESPUÉS',y.slice(Math.max(0,i-300),i+200));}assert.equal(b.archivo[n],a.archivo[n],k+': mismo contenido en '+n);}}
  if(a.tablero!=null)assert.equal(b.tablero,a.tablero,k+': mismo tablero');
  const s=(v,c)=>`P50 ${pct(v.map(x=>x[k][c]),50)} / P95 ${pct(v.map(x=>x[k][c]),95)}`;
  lineas.push(`  ${k}: listo ${s(antes,'listo')} → ${s(despues,'listo')} ms · tarea larga máx ${s(antes,'lt_max')} → ${s(despues,'lt_max')} ms${b.archivo?' · '+Object.keys(b.archivo).length+' entradas XLSX idénticas':''}`);
 }
 console.log('Excel en segundo plano (versión actual):',JSON.stringify(despues.map(x=>x.segundo_plano)));
 console.log(`Generadores en Chromium (centro G sintético, ${REPS} rep., latencia ${BASE_MS} ms):\n`+lineas.join('\n'));
 console.log('Expedientes de toda la obra: con fuentes recargadas a la mitad, mismo libro (copia al inicio); con clic en otro centro, cancelada sin descarga.');
 console.log('Tablero con fuente caída (trabajadores, cheques, créditos, acuses): aviso con causa y «Reintentar», sin indicadores; al reintentar, mismo tablero.');
 console.log('PASS rendimiento generadores: mismos archivos (todas las entradas XLSX salvo fecha de creación) y mismo tablero antes/después.');
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
