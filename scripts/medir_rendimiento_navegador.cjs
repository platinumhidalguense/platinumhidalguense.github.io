// Medición manual P50/P95 en navegador (fuera de la suite de integración). Datos sintéticos, Supabase simulado con
// latencia inyectada y la aplicación servida en 127.0.0.1: por omisión los módulos SIN empaquetar (fuentes actuales);
// con --empaquetado, el index.html publicado con su paquete (integrity + crossorigin). Nada sale de 127.0.0.1.
// Uso: node scripts/medir_rendimiento_navegador.cjs [reps=10] [centro=G|P] [base_ms=80] [ms_por_100=2] [--empaquetado]
// Variables: SOLO_FRIO=1 (sólo hasta la primera herramienta). Resultados en tmp/rendimiento_navegador/ (ignorado por git).
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const sim=require('./soporte_rendimiento.cjs');
const REPO=sim.REPO,{chromium}=sim.playwright();
const args=process.argv.slice(2).filter(a=>!a.startsWith('--')),EMPAQUETADO=process.argv.includes('--empaquetado');
const REPS=+args[0]||10,CENTRO=args[1]||'G',BASE_MS=+(args[2]??80),POR100=+(args[3]??2);
const SALIDA=path.join(REPO,'tmp','rendimiento_navegador');const SOLO_FRIO=!!process.env.SOLO_FRIO;const SUF=(EMPAQUETADO?'_empaquetado':'_fuentes')+(SOLO_FRIO?'_frio':'');fs.mkdirSync(SALIDA,{recursive:true});

// Código que corre en la página antes del paquete: tareas largas, descargas, espera por condición.
const INIT=String.raw`(()=>{
 try{localStorage.setItem('platinum_cfg',JSON.stringify({url:'https://mock.supabase.co',key:'k'.repeat(64)}));localStorage.setItem('platinum_empresa_activa','PLATINUM');}catch(e){}
 window.__LT=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__LT.push({s:e.startTime,d:e.duration});}).observe({type:'longtask',buffered:true});}catch(e){}
 window.__TOASTS=[];document.addEventListener('DOMContentLoaded',()=>{const t=document.getElementById('toasts');if(t)new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1)window.__TOASTS.push({t:performance.now(),c:n.className,m:(n.textContent||'').slice(0,140)});}).observe(t,{childList:true});});
 window.__BLOBS=[];const co=URL.createObjectURL;URL.createObjectURL=function(b){try{window.__BLOBS.push({t:performance.now(),size:b&&b.size||0,type:b&&b.type||''});}catch(e){}return co.apply(this,arguments);};
 window.__firma=()=>{const m=document.getElementById('modals'),rt=document.getElementById('rt-status'),nl=document.getElementById('nav-loading'),ts=document.getElementById('toasts');
  return [m?m.innerHTML.length:0,typeof VIEW!=='undefined'?VIEW:'',rt?rt.textContent:'',nl?nl.classList.contains('hide'):'',document.getElementById('scr-app')?.dataset.nav||'',ts?ts.childElementCount:0].join('|');};
 // Ejecuta accion() y mide: primer cambio visible (frame), resolución de la acción y condición "utilizable".
 window.__medir=async(accion,listo,timeout=60000)=>{
  const f0=__firma(),t0=performance.now();let tVis=null;let vivo=true;
  (function vig(){if(!vivo)return;if(tVis===null&&__firma()!==f0)tVis=performance.now();requestAnimationFrame(vig);})();
  let err=null;try{await accion();}catch(e){err=e.message;}
  const tAccion=performance.now();
  let tListo=null;const lim=t0+timeout;
  while(performance.now()<lim){await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));let ok=false;try{ok=listo();}catch(e){}if(ok){tListo=performance.now();break;}}
  vivo=false;if(tVis===null&&__firma()!==f0)tVis=performance.now();
  return {t0,vis:tVis===null?null:tVis-t0,accion:tAccion-t0,listo:tListo===null?null:tListo-t0,err};
 };
 window.__sinCarga=()=>{const m=document.getElementById('modals');const txt=(m?m.innerText:'')+' '+(document.querySelector('main:not(.hide) .view:not(.hide)')?.innerText||'').slice(0,4000);return !/Cargando|Consultando|Actualizando|Leyendo|Calculando|Preparando|Verificando/.test(txt);};
})();`;

const q=(a,p)=>{if(!a.length)return null;const s=a.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.ceil(p/100*s.length)-1)];};
const r1=x=>x==null?null:Math.round(x);
function union(iv){const s=iv.slice().sort((a,b)=>a[0]-b[0]);let tot=0,cur=null;for(const [a,b] of s){if(!cur||a>cur[1]){if(cur)tot+=cur[1]-cur[0];cur=[a,b];}else cur[1]=Math.max(cur[1],b);}if(cur)tot+=cur[1]-cur[0];return tot;}

async function correr(){
 const {s:estatico,base:BASE}=await sim.servidorEstatico({empaquetado:EMPAQUETADO});
 const {datos,G,P}=sim.crearDatos();
 const OBJ=CENTRO==='P'?P:G;
 const browser=await chromium.launch({headless:true});
 const muestras=[];const solicitudesPorPaso={};const avisosSim=new Set();
 for(let rep=0;rep<REPS;rep++){
  const server=sim.crearServidor({datos,latencia:{base:BASE_MS,porCien:POR100}});
  const ctx=await browser.newContext({bypassCSP:true,viewport:{width:1366,height:768},acceptDownloads:true});
  const page=await ctx.newPage();const errores=[];page.on('pageerror',e=>errores.push(e.message.slice(0,160)));page.on('dialog',d=>d.accept().catch(()=>{}));
  let descargas=[];page.on('download',d=>descargas.push({t:Date.now(),n:d.suggestedFilename()}));
  await page.addInitScript(INIT);
  await sim.conectarPagina(page,{base:BASE,server});
  const idle=async(quieto=350,max=120000)=>{const lim=Date.now()+max;let desde=Date.now();while(Date.now()<lim){if(server.enVuelo()>0)desde=Date.now();else if(Date.now()-desde>=quieto)return;await new Promise(r=>setTimeout(r,25));}};
  const pasos={};
  async function paso(nombre,accion,listo='true',opciones={}){
   const marca=server.reloj(),nLT=await page.evaluate(()=>__LT.length),nB=await page.evaluate(()=>__BLOBS.length),nT=await page.evaluate(()=>__TOASTS.length);descargas=[];
   listo=listo.replaceAll('__NT__',String(nT)).replaceAll('__NB__',String(nB));
   const tNode=Date.now();
   const r=await page.evaluate(`__medir(async()=>{${accion}},()=>(${listo}),${opciones.timeout||90000})`);
   await idle(opciones.quieto||350);
   const reqs=server.registro.filter(x=>x.inicio>=marca);
   const fin=r.listo??r.accion;
   const lts=await page.evaluate(([i,t0])=>__LT.slice(i).filter(x=>x.s>=t0-5).map(x=>({s:x.s-t0,d:x.d})),[nLT,r.t0]);
   const blobs=await page.evaluate(([i,t0])=>__BLOBS.slice(i).map(b=>({t:b.t-t0,size:b.size})),[nB,r.t0]);
   const enVentana=lts.filter(x=>x.s<=fin+5);
   const m={vis:r1(r.vis),accion:r1(r.accion),listo:r1(r.listo),err:r.err,
    sol:reqs.length,paginas:reqs.filter(x=>x.rango).length,filas:reqs.reduce((a,x)=>a+x.filas,0),kb:Math.round(reqs.reduce((a,x)=>a+x.bytes,0)/1024),
    red_suma:reqs.reduce((a,x)=>a+x.espera,0),red_union:Math.round(union(reqs.filter(x=>x.inicio-marca<=fin+50).map(x=>[x.inicio,x.fin]))),
    lt_n:enVentana.length,lt_ms:r1(enVentana.reduce((a,x)=>a+x.d,0)),lt_max:r1(Math.max(0,...enVentana.map(x=>x.d))),lt_post:r1(lts.filter(x=>x.s>fin+5).reduce((a,x)=>a+x.d,0)),
    blob_kb:blobs.length?Math.round(blobs.reduce((a,b)=>a+b.size,0)/1024):0,descargas:descargas.length,wall:Date.now()-tNode};
   const toasts=await page.evaluate(i=>__TOASTS.slice(i).map(x=>x.c.replace('toast','').trim()+':'+x.m),nT);if(toasts.length)m.toasts=toasts.slice(0,3).join(' || ');
   pasos[nombre]=m;
   if(rep===0)solicitudesPorPaso[nombre]=reqs.map(x=>({t:x.t,select:x.select,filtros:x.filtros,orden:x.orden,rango:x.rango,filas:x.filas,kb:Math.round(x.bytes/1024),err:x.err,avisos:x.avisos,params:x.params,ini:x.inicio-marca}));
   reqs.forEach(x=>{if(x.avisos)avisosSim.add(x.t+':'+x.avisos);if(x.err)avisosSim.add(x.t+':'+x.err.slice(0,60));});
   return m;
  }
  // 1) Inicio de sesión → selector de razón social
  const marca0=server.reloj();
  await page.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});
  const sesion=await page.evaluate(()=>new Promise(res=>{const f=()=>{const ok=document.querySelector('#empresa-selector .empresa-btn')&&document.getElementById('scr-app')?.dataset.nav==='empresa';if(ok)res(performance.now());else requestAnimationFrame(f);};f();}));
  await idle();
  const nav=await page.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];const r=performance.getEntriesByType('resource').find(x=>/platinum-app\.|__app\.js/.test(x.name));return {dcl:n.domContentLoadedEventEnd,load:n.loadEventEnd,bundle_kb:r?Math.round((r.decodedBodySize||0)/1024):null};});
  const lt0=await page.evaluate(t=>__LT.filter(x=>x.s<=t).map(x=>x.d),sesion);
  const reqS=server.registro.filter(x=>x.inicio>=marca0);
  pasos.sesion={listo:r1(sesion),dcl:r1(nav.dcl),load:r1(nav.load),sol:reqS.length,kb:Math.round(reqS.reduce((a,x)=>a+x.bytes,0)/1024),lt_n:lt0.length,lt_ms:r1(lt0.reduce((a,b)=>a+b,0)),lt_max:r1(Math.max(0,...lt0)),
   canales:await page.evaluate(()=>window.__SIM.canales.map(c=>c.tablas.length).join(',')),tablas_rt:await page.evaluate(()=>window.__SIM.canales.flatMap(c=>c.tablas).length)};
  if(rep===0)solicitudesPorPaso.sesion=reqS.map(x=>({t:x.t,select:x.select,filtros:x.filtros,orden:x.orden,filas:x.filas,kb:Math.round(x.bytes/1024),ini:x.inicio-marca0,err:x.err}));
  // 2) Razón social → centros
  await paso('empresa',`document.querySelector('#empresa-selector .empresa-btn').click()`,`document.getElementById('scr-app').dataset.nav==='obra'&&[...document.querySelectorAll('[id^=cnt-]')].some(e=>e.textContent!=='')`);
  // 3) Centro → padrón listo
  await paso('centro',`[...document.querySelectorAll('.obra-tab')].find(b=>b.getAttribute('onclick')?.includes('${OBJ.id}')).click()`,`document.getElementById('scr-app').dataset.nav==='trabajadores'&&document.querySelectorAll('#tbody tr[data-padron-trabajador]').length>0&&document.getElementById('nav-loading').classList.contains('hide')`);
  // 4) Búsqueda en padrón ligero (por tecla: manejador síncrono y hasta el siguiente frame)
  const busq=async etiqueta=>{const r=await page.evaluate(async()=>{const q=document.getElementById('q'),out=[];const texto='persona 0'+String(400+Math.floor(Math.random()*90)).padStart(3,'0');
    q.value='';for(const c of texto){q.value+=c;const t=performance.now();q.dispatchEvent(new Event('input',{bubbles:true}));const s=performance.now()-t;await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));out.push([s,performance.now()-t]);}
    q.value='';const t=performance.now();q.dispatchEvent(new Event('input',{bubbles:true}));out.push([performance.now()-t,performance.now()-t]);return out;});
   pasos[etiqueta]={sinc_p50:q(r.map(x=>x[0]),50),sinc_max:Math.max(...r.map(x=>x[0])),frame_p50:q(r.map(x=>x[1]),50),frame_max:Math.max(...r.map(x=>x[1])),teclas:r.length};};
  await busq('busqueda_ligero');
  // 5) Ficha en padrón ligero: resumen + nómina + expediente
  const ficha=async etiqueta=>{
   const idx=3+rep;
   await paso(etiqueta+'_abrir',`document.querySelectorAll('#tbody button.btn[data-padron-id]')[${idx}].click()`,`!!document.getElementById('ficha-personal')&&window.PLATINUM_PERSONAL.metricas().filter(m=>m.ruta==='abrir-ficha').length>__nAbrir`.replace('__nAbrir',await page.evaluate(()=>PLATINUM_PERSONAL.metricas().filter(m=>m.ruta==='abrir-ficha').length)));
   for(const sec of ['nomina','incidencias','expediente','historial']){
    const n=await page.evaluate(s=>PLATINUM_PERSONAL.metricas().filter(m=>m.ruta==='ficha-'+s).length,sec);
    await paso(etiqueta+'_'+sec,`document.querySelector('[data-ficha-seccion=${sec}]').click()`,`PLATINUM_PERSONAL.metricas().filter(m=>m.ruta==='ficha-${sec}').length>${n}`);
   }
   await page.evaluate(()=>closeModal(true));
  };
  await ficha('ficha_ligero');
  // 6) Gestión de cheques antes de la carga completa (lectura dirigida)
  await paso('cheques_dirigido',`await navGestionCheques()`,`chequesCentroVerificados()&&!!document.getElementById('cs-gestion')&&!document.getElementById('cs-gestion').hidden&&__sinCarga()`);
  await page.evaluate(()=>{closeModal(true);window.PLATINUM_CONCILIADOR_SEMANAL?.salir?.();});
  await page.evaluate(()=>{if(VIEW!=='trab')setView('trab');});
  // 7) Primera herramienta que exige el centro completo (frío): Vacaciones
  if(rep%2===0){await paso('frio_vacaciones',`await navVista('vac')`,`VIEW==='vac'&&OBRA_CARGA_COMPLETA&&__sinCarga()`);await page.evaluate(()=>setView('trab'));}
  else{await paso('frio_asistencia_con_medicion',`{const b=[...document.querySelectorAll('[data-nav-label]')].find(b=>b.dataset.navLabel==='Listas de asistencia + directorio');await sbGo(openAsistencia,b);}`,`OBRA_CARGA_COMPLETA&&!!document.querySelector('#modals .overlay')&&__sinCarga()`);await page.evaluate(()=>closeModal(true));}
  if(SOLO_FRIO){pasos.errores=errores.length;muestras.push(pasos);process.stderr.write('rep '+(rep+1)+'/'+REPS+' (sólo hasta la primera herramienta)\n');await ctx.close();continue;}
  await busq('busqueda_completo');
  await ficha('ficha_completo');
  // 8) Herramientas en caliente (centro completo ya leído)
  const btn=l=>`[...document.querySelectorAll('[data-nav-label]')].find(b=>b.dataset.navLabel===${JSON.stringify(l)})`;
  const viaBoton=l=>`{const b=${btn(l)};const code=b.getAttribute('onclick');await (new Function('return ('+code.replace(/;?\\s*$/,'')+')')).call(b);}`;
  const H=[
   ['vacaciones',`await navVista('vac')`,`VIEW==='vac'&&__sinCarga()`],
   ['actas',`await navVista('actas')`,`VIEW==='actas'`],
   ['nom035',`await navVista('nom')`,`VIEW==='nom'`],
   ['ptu_aguinaldo',`await navVista('anual')`,`VIEW==='anual'`],
   ['proyeccion_10',viaBoton('Proyección de nómina'),`!!document.getElementById('py-prev')&&__sinCarga()`],
   ['asistencia_22',viaBoton('Listas de asistencia + directorio'),`!!document.querySelector('#modals .overlay')&&__sinCarga()`],
   ['contratistas_30',viaBoton('Contratistas / REPSE'),`!!document.querySelector('#modals .overlay')&&__sinCarga()`],
   ['alertas_30',viaBoton('Alertas'),`!!document.querySelector('#modals .overlay')&&__sinCarga()`],
   ['papeles_46',viaBoton('Papeles de prestaciones y finiquitos'),`!!document.querySelector('#modals .overlay')&&__sinCarga()`],
   ['faltan_recibos_32',viaBoton('Faltan recibos de nómina'),`!!document.querySelector('#modals .overlay')&&__sinCarga()`],
   ['reporte_docs_09',viaBoton('Reporte de documentación'),`!!document.querySelector('#modals .overlay')&&__sinCarga()`],
   ['requisicion_07',viaBoton('Requisición de tarjetas'),`!!document.querySelector('#modals .overlay')&&__sinCarga()`],
   ['archivos_117',viaBoton('Archivos para NOI, IDSE y SUA'),`!!document.querySelector('#modals .overlay')&&__sinCarga()`],
   ['idse_111',`await PLATINUM_ARCHIVOS.ir('IDSE')`,`!!document.getElementById('idse-semana')&&__sinCarga()`],
   ['ajuste_116',viaBoton('Ajuste de salarios'),`!!document.querySelector('[data-aj-id]')&&__sinCarga()`],
   ['dashboard_34',viaBoton('Dashboard ejecutivo'),`!!document.getElementById('dash-body')&&document.getElementById('dash-body').innerHTML.length>0`],
   ['respaldo_34_modal',viaBoton('Respaldo en Excel'),`!!document.getElementById('rf-generar')`],
   ['cheques_63',`await navGestionCheques()`,`chequesCentroVerificados()&&!!document.getElementById('cs-gestion')&&!document.getElementById('cs-gestion').hidden&&__sinCarga()`],
  ];
  for(const [n,acc,listo] of H){
   await page.evaluate(()=>{closeModal(true);window.PLATINUM_CONCILIADOR_SEMANAL?.salir?.();if(VIEW!=='trab')setView('trab');});
   await paso('caliente_'+n,acc,listo);
   // Generadores dentro de la herramienta abierta
   const G2={
    vacaciones:['gen_vacaciones_23',`exportVacAnio()`],nom035:['gen_nom035_24',`exportNom()`],
    asistencia_22:['gen_asistencia_22',`await exportAsistencia()`],
    respaldo_34_modal:['gen_respaldo_fichas_34',`await generarRespaldoFichas()`],
    requisicion_07:['gen_requisicion_07',`await exportRequisicion()`],
    reporte_docs_09:['gen_reporte_docs_09',`$('rd-obra').value=OBRA.id;rdObraCambia();await exportReporteDocs()`],
    faltan_recibos_32:['gen_faltan_recibos_32',`await exportFaltanRecibos()`],
    proyeccion_10:['gen_proyeccion_10',`await exportProyeccion()`],
   }[n];
   if(G2){const nb=await page.evaluate(()=>__BLOBS.length);await paso(G2[0],G2[1],`__BLOBS.length>${nb}||__TOASTS.slice(__NT__).some(x=>/err/.test(x.c))`,{timeout:60000});}
  }
  await page.evaluate(()=>{closeModal(true);if(VIEW!=='trab')setView('trab');});
  await paso('gen_expedientes_11',viaBoton('Exportar expedientes (filtro actual)'),`__BLOBS.length>__NB__||__TOASTS.slice(__NT__).some(x=>/err|ok/.test(x.c))`,{timeout:60000});
  pasos.errores=errores.length;pasos.maxConcurrentes=server.stats().maxActivos;
  if(rep===0){fs.writeFileSync(path.join(SALIDA,'errores_'+CENTRO+'.txt'),errores.join('\n'));fs.writeFileSync(path.join(SALIDA,'toasts_'+CENTRO+'.txt'),'');}
  muestras.push(pasos);
  process.stderr.write('rep '+(rep+1)+'/'+REPS+' centro='+(pasos.centro?.listo)+' frio='+(pasos.frio_vacaciones?.listo)+'\n');
  await ctx.close();
 }
 await browser.close();estatico.close();
 // Resumen P50/P95
 const claves=[...new Set(muestras.flatMap(m=>Object.keys(m)))];const resumen={};
 for(const k of claves){const vals=muestras.map(m=>m[k]).filter(v=>v&&typeof v==='object');if(!vals.length)continue;const campos=[...new Set(vals.flatMap(v=>Object.keys(v)))];resumen[k]={};
  for(const c of campos){const xs=vals.map(v=>v[c]).filter(x=>typeof x==='number');if(xs.length)resumen[k][c]={p50:r1(q(xs,50)),p95:r1(q(xs,95))};else{const t=vals.map(v=>v[c]).filter(x=>x!=null&&x!=='');if(t.length)resumen[k][c]=t[0];}}}
 const meta={fecha:new Date().toISOString(),centro:CENTRO,reps:REPS,latencia:{base_ms:BASE_MS,ms_por_100_filas:POR100},nproc:os.cpus().length,cpu:os.cpus()[0].model,mem_gb:Math.round(os.totalmem()/1e9),node:process.version,chromium:'playwright',
  datos:{trabajadores_centro:datos.trabajadores.filter(w=>w.obra_id===OBJ.id).length,documentos_centro:datos.documentos.filter(d=>d.obra_id===OBJ.id).length,pagos:datos.pagos.filter(d=>d.obra_id===OBJ.id).length,cheques:datos.cheques.filter(d=>d.obra_id===OBJ.id).length,cierres:datos.control_cierres_nomina.filter(d=>d.obra_id===OBJ.id).length}};
 fs.writeFileSync(path.join(SALIDA,'resumen_'+CENTRO+SUF+'.json'),JSON.stringify({meta,resumen,avisosSim:[...avisosSim],errores_por_rep:muestras.map(m=>m.errores)},null,1));
 fs.writeFileSync(path.join(SALIDA,'solicitudes_'+CENTRO+SUF+'.json'),JSON.stringify(solicitudesPorPaso,null,1));
 fs.writeFileSync(path.join(SALIDA,'muestras_'+CENTRO+SUF+'.json'),JSON.stringify(muestras));
 console.log(JSON.stringify(meta));
 for(const [k,v] of Object.entries(resumen)){const f=c=>v[c]?(typeof v[c]==='object'?v[c].p50+'/'+v[c].p95:v[c]):'-';
  console.log(k.padEnd(28),'vis',f('vis'),'listo',f('listo'),'acc',f('accion'),'sol',f('sol'),'pag',f('paginas'),'filas',f('filas'),'kB',f('kb'),'red∪',f('red_union'),'LT',f('lt_n'),f('lt_ms'),'max',f('lt_max'),'blobKB',f('blob_kb'),v.sinc_p50?('sinc '+f('sinc_p50')+' max '+f('sinc_max')+' frame '+f('frame_p50')+' fmax '+f('frame_max')):'',f('err')!=='-'?'ERR '+f('err'):'',v.toasts?'T: '+v.toasts.slice(0,160):'');}
}
correr().catch(e=>{console.error(e);process.exitCode=1;});
