// Regresión de rendimiento y equivalencia (2026-12-05). Datos sintéticos (centro grande: 1,000 personas, 16,000
// documentos, 36 cierres con fotografía de 400 renglones), Supabase simulado en el mismo proceso y la aplicación
// SIN empaquetar (mismos módulos y orden que construir_frontend, en memoria). Nada sale de 127.0.0.1.
// Cuenta solicitudes, filas y bytes por recorrido (deterministas) y mide CPU de alertas y búsqueda con márgenes holgados.
'use strict';
const assert=require('node:assert/strict');
const S=require('./soporte_rendimiento.cjs');
let checks=0;const ok=(v,m)=>{assert(v,m);checks++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
const MB=1048576;
// Sin Playwright/Chromium (CI público) se omite sin colgar el proceso; en cualquier caso hay un tiempo límite global.
const limite=setTimeout(()=>{console.error('test_rendimiento_recorridos: tiempo límite global agotado');process.exit(1);},240000);
(async()=>{
 let chromium,browser;
 try{({chromium}=S.playwright());browser=await chromium.launch({headless:true});}
 catch(e){console.log('ALCANCE PÚBLICO test_rendimiento_recorridos: falta Playwright/Chromium ('+String(e.message).slice(0,80)+'); se omite.');clearTimeout(limite);process.exit(0);}
 const {datos,G,P}=S.crearDatos();
 // Cierres sin renglones (snapshot NULL y snapshot sin items): deben comportarse igual que con la fotografía.
 const plantilla=datos.control_cierres_nomina.find(c=>c.obra_id===G.id&&c.semana===5);
 datos.control_cierres_nomina.push({...plantilla,id:S.uuid('cierre-nulo',5),created_at:'2026-11-30T12:00:00Z',updated_at:'2026-11-30T12:00:00Z',snapshot:null},
  {...plantilla,id:S.uuid('cierre-sin-items',6),semana:6,created_at:'2026-11-30T12:00:00Z',updated_at:'2026-11-30T12:00:00Z',snapshot:{desde:plantilla.snapshot.desde,hasta:plantilla.snapshot.hasta}},
  // items: [] explícito sí es un cierre del centro (con_items=true), como en a1c6cfa.
  {...plantilla,id:S.uuid('cierre-items-vacio',7),semana:7,created_at:'2026-11-30T12:00:00Z',updated_at:'2026-11-30T12:00:00Z',snapshot:{desde:plantilla.snapshot.desde,hasta:plantilla.snapshot.hasta,items:[]}});
 let estatico=null;
 const reporte={};
 try{
  const est=await S.servidorEstatico();estatico=est.s;const base=est.base;
  const server=S.crearServidor({datos,latencia:{base:40,porCien:0}});
  // bypassCSP: esta prueba arma con new Function la versión anterior para compararla; la política real se prueba en test_correccion_servidor_librerias.
  const ctx=await browser.newContext({bypassCSP:true,viewport:{width:1366,height:768}}),page=await ctx.newPage(),errores=[];
  page.on('pageerror',e=>errores.push(e.message));page.on('dialog',d=>d.accept().catch(()=>{}));
  await S.conectarPagina(page,{base,server});
  const tramo=async(nombre,fn)=>{await S.esperarQuieto(server);const m=server.registro.length;await fn();await S.esperarQuieto(server,300);const r=server.registro.slice(m);reporte[nombre]={...S.resumenSolicitudes(r),kb:Math.round(r.reduce((a,x)=>a+x.bytes,0)/1024)};return r;};
  const esperar=(f,arg)=>page.waitForFunction(f,arg,{timeout:60000});

  // 1) Inicio de sesión: lecturas independientes en paralelo.
  let r=await tramo('sesion',async()=>{await page.goto(base+'/index.html');await esperar(()=>document.querySelector('#empresa-selector .empresa-btn')&&document.getElementById('scr-app').dataset.nav==='empresa');});
  const ini=t=>r.find(x=>x.t===t)?.inicio;
  ok(r.length<=7,'Sesión: a lo sumo 7 solicitudes ('+r.length+')');
  ok(Math.abs(ini('rpc:control_puede_eliminar_cheques')-ini('app_usuarios'))<30,'Sesión: perfil y permiso de cheques en paralelo');
  ok(['config','contratistas'].every(t=>Math.abs(ini(t)-ini('obras'))<30)&&ini('obras')>ini('app_usuarios'),'Sesión: centros, configuración y contratistas en paralelo, después de los permisos');

  // 2) Razón social → centro grande → padrón listo.
  await page.evaluate(()=>document.querySelector('#empresa-selector .empresa-btn').click());
  await esperar(()=>document.getElementById('scr-app').dataset.nav==='obra');
  r=await tramo('centro',async()=>{
   await page.evaluate(id=>[...document.querySelectorAll('.obra-tab')].find(b=>b.getAttribute('onclick')?.includes(id)).click(),G.id);
   await esperar(()=>document.querySelectorAll('#tbody tr[data-padron-trabajador]').length>0&&document.getElementById('nav-loading').classList.contains('hide'));
  });
  ok(r.length<=4,'Centro: a lo sumo 4 solicitudes ('+r.length+')');
  ok(!r.some(x=>x.t==='trabajadores'),'Padrón: sin la lectura redundante de id_cuadrilla');
  const canal=await page.evaluate(()=>{const c=window.__SIM.canales.at(-1);return c.tablas;});
  ok(canal.includes('pagos?obra_id=eq.'+G.id)&&canal.includes('documentos?categoria=eq.ACUSE_IMSS')&&canal.includes('obras'),'Realtime filtrado por centro (acuses sin filtro de centro, obras completas)');

  // 3) Ficha en padrón ligero: la segunda ficha no vuelve a leer cuadrillas.
  const abrirFicha=async i=>{const n=await page.evaluate(()=>PLATINUM_PERSONAL.metricas().filter(m=>m.ruta==='abrir-ficha').length);
   await page.evaluate(i=>document.querySelectorAll('#tbody button.btn[data-padron-id]')[i].click(),i);
   await esperar(n=>PLATINUM_PERSONAL.metricas().filter(m=>m.ruta==='abrir-ficha').length>n,n);};
  const cuadCentro=r.filter(x=>x.t==='cuadrillas').length;
  r=await tramo('ficha_1',()=>abrirFicha(1));const cuad1=r.filter(x=>x.t==='cuadrillas').length;
  await page.evaluate(()=>closeModal(true));
  r=await tramo('ficha_2',()=>abrirFicha(2));
  ok(cuadCentro+cuad1+r.filter(x=>x.t==='cuadrillas').length===1,'Catálogo de cuadrillas: una lectura para el padrón y las fichas');ok(r.length<=3,'Ficha: a lo sumo 3 solicitudes');
  r=await tramo('ficha_nomina',async()=>{const n=await page.evaluate(()=>PLATINUM_PERSONAL.metricas().filter(m=>m.ruta==='ficha-nomina').length);
   await page.evaluate(()=>document.querySelector('[data-ficha-seccion=nomina]').click());await esperar(n=>PLATINUM_PERSONAL.metricas().filter(m=>m.ruta==='ficha-nomina').length>n,n);});
  ok(!r.some(x=>x.t==='control_reversiones_baja'),'La marca de reversión no se vuelve a consultar por sección');
  await page.evaluate(()=>closeModal(true));

  // 4) Primera herramienta en frío (carga completa del centro).
  r=await tramo('primera_herramienta',async()=>{await page.evaluate(()=>navVista('vac'));await esperar(()=>VIEW==='vac'&&OBRA_CARGA_COMPLETA);});
  // Los calendarios de los demás centros (29/12/2026: deciden los días de cada nómina) se leen en segundo plano, uno por centro y una sola vez.
  const cal=r.filter(x=>x.t==='rpc:control_periodos_nomina');ok(cal.length<=datos.obras.length&&cal.reduce((a,x)=>a+x.bytes,0)<=.2*MB,'Calendarios: a lo sumo uno por centro ('+cal.length+')');
  const fr=S.resumenSolicitudes(r.filter(x=>!cal.includes(x)));
  ok(fr.solicitudes<=60,'Primera herramienta: ≤ 60 solicitudes ('+fr.solicitudes+')');
  ok(fr.bytes<=20*MB,'Primera herramienta: ≤ 20 MB ('+(fr.bytes/MB).toFixed(1)+' MB)');
  ok(!r.some(x=>x.t==='control_cierres_nomina'&&x.select==='*'),'Sin fotografías completas en la carga del centro');
  ok(r.filter(x=>x.t==='documentos'&&/categoria/.test(x.filtros)).every(x=>/or:obra_id\.is\.null,obra_id\.neq\./.test(x.filtros)),'Acuses: sólo los de otros centros o sin centro');
  const estado=await page.evaluate(()=>({cierres:CIERRES.length,conFoto:CIERRES.filter(c=>Object.hasOwn(c,'snapshot')).length,sinResumen:CIERRES.filter(c=>!c.resumen).length,
   acuses:DOCSX.filter(d=>d.categoria==='ACUSE_IMSS').map(d=>d.id).sort(),docs:DOCSX.length}));
  const idsG=new Set(datos.trabajadores.filter(w=>w.obra_id===G.id).map(w=>w.id));
  eq(estado.acuses,datos.documentos.filter(d=>d.categoria==='ACUSE_IMSS'&&!d.anulado&&idsG.has(d.trabajador_id)).map(d=>d.id).sort(),'Mismos acuses que la consulta por trabajador');
  ok(estado.cierres===39&&estado.conFoto===0&&estado.sinResumen===0,'CIERRES con resumen y sin propiedad snapshot');
  ok(errores.length===0,'Sin errores de página: '+errores.join(' | '));

  // 5) CPU: alertas y búsqueda con el centro completo (márgenes holgados para máquinas lentas).
  const cpu=await page.evaluate(async()=>{
   const med=f=>{const xs=[];for(let i=0;i<7;i++){const t=performance.now();f();xs.push(performance.now()-t);}return xs.sort((a,b)=>a-b)[3];};
   setView('trab');const q=document.getElementById('q');
   const alertas=med(()=>computeAlertas());
   q.value='persona 045';const busqueda=med(()=>renderTable());q.value='';renderTable();
   let dibujos=0;const original=window.renderTable;window.renderTable=()=>{dibujos++;return original();};
   for(const c of 'persona 0457'){q.value+=c;const t=performance.now();q.dispatchEvent(new Event('input',{bubbles:true}));window.__tecla=Math.max(window.__tecla||0,performance.now()-t);}
   const antes=dibujos;await new Promise(r=>setTimeout(r,200));const despues=dibujos;window.renderTable=original;q.value='';renderTable();
   return {alertas,busqueda,tecla:window.__tecla,antes,despues};
  });
  reporte.cpu=Object.fromEntries(Object.entries(cpu).map(([k,v])=>[k,Math.round(v*10)/10]));
  ok(cpu.alertas<=250,'Alertas: CPU ≤ 250 ms con margen (objetivo 100; medido '+cpu.alertas.toFixed(1)+')');
  ok(cpu.busqueda<=75,'Búsqueda: dibujo ≤ 75 ms con margen (objetivo 30; medido '+cpu.busqueda.toFixed(1)+')');
  ok(cpu.antes===0&&cpu.despues===1&&cpu.tecla<10,'Búsqueda con espera: ninguna tecla dibuja; un solo dibujo al terminar');

  // 6) Evento Realtime de un cierre: sólo ese cierre (resumen) y, si cambia su versión, su desglose.
  const cierre=datos.control_cierres_nomina.find(c=>c.obra_id===G.id&&c.semana===34);
  cierre.updated_at='2026-12-05T18:00:00.000123Z';cierre.estado='AUTORIZADO';
  r=await tramo('evento_cierre',async()=>{await page.evaluate(c=>PLATINUM_DATOS.aplicar({table:'control_cierres_nomina',eventType:'UPDATE',commit_timestamp:c.updated_at,new:{id:c.id,obra_id:c.obra_id,updated_at:c.updated_at}}),cierre);
   await esperar(id=>CIERRES.find(c=>c.id===id)?.estado==='AUTORIZADO',cierre.id);});
  const ev=S.resumenSolicitudes(r);
  ok(ev.solicitudes<=3&&ev.bytes<=MB,'Evento de cierre: ≤ 3 solicitudes y ≤ 1 MB ('+ev.solicitudes+', '+Math.round(ev.bytes/1024)+' KB)');
  ok(await page.evaluate(id=>!Object.hasOwn(CIERRES.find(c=>c.id===id),'snapshot'),cierre.id),'El evento no introduce la fotografía en CIERRES');

  // 7) Reconexión / ↻: sin cambios no relee las fuentes grandes; un pago cambiado relee sólo pagos.
  const relectura=async nombre=>tramo(nombre,async()=>{await page.evaluate(()=>window._PLATINUM_RT.request(true));await page.waitForTimeout(150);});
  r=await relectura('reconexion_sin_cambios');
  const rc=S.resumenSolicitudes(r),sondeables=['trabajadores','cheques','descuentos','vacaciones','actas','control_cierres_nomina'];
  ok(!r.some(x=>['trabajadores','cheques','descuentos','vacaciones','actas'].includes(x.t)&&x.select==='*'),'Reconexión sin cambios: no relee las tablas sondeadas');
  ok(['documentos','pagos'].every(t=>r.some(x=>x.t===t&&x.select==='*')),'Reconexión: pagos y documentos (sin updated_at) se releen completos');
  // Sin fotografías ni tablas sondeadas: documentos (16 000) y pagos dominan; antes, 175 solicitudes y 75 MB.
  ok(rc.solicitudes<=55&&rc.bytes<=16*MB,'Reconexión: ≤ 55 solicitudes y ≤ 16 MB ('+rc.solicitudes+', '+(rc.bytes/MB).toFixed(1)+' MB)');
  const pago=datos.pagos.find(p=>p.obra_id===G.id);pago.importe=12345.67;pago.estado='RECHAZADO';
  r=await relectura('reconexion_con_pago');
  ok(r.some(x=>x.t==='pagos'&&x.select==='*'),'Reconexión con un pago perdido: relee pagos');
  ok(await page.evaluate(id=>{const p=PAGOS.find(p=>p.id===id);return p?.importe===12345.67&&p.estado==='RECHAZADO';},pago.id),'El cambio del pago perdido (en su lugar) queda aplicado');
  const desc=datos.descuentos.find(d=>d.obra_id===G.id);desc.monto=777;desc.updated_at='2026-12-05T21:00:00.000Z';
  r=await relectura('reconexion_con_descuento');
  ok(r.some(x=>x.t==='descuentos'&&x.select==='*')&&!r.some(x=>['trabajadores','cheques'].includes(x.t)&&x.select==='*'),'Un descuento con updated_at nuevo relee sólo descuentos entre las sondeadas');
  ok(await page.evaluate(id=>DESC.find(d=>d.id===id)?.monto===777,desc.id),'El descuento perdido queda aplicado');
  // Ninguna solicitud de todo el recorrido pide u ordena por updated_at en tablas sin la columna o sin trigger que la mantenga.
  const sinFecha=['documentos','pagos','nom035','prima_pagos','control_conciliacion_noi','cuadrillas','sueldos_internos'];
  const malas=server.registro.filter(x=>sinFecha.includes(x.t)&&(/updated_at/.test(x.select)||/updated_at/.test(x.orden)||/updated_at/.test(x.filtros)));
  ok(!malas.length,'Sin updated_at en tablas no sondeables: '+malas.map(x=>x.t).join(','));
  ok(server.registro.filter(x=>/updated_at/.test(x.select)&&x.select.startsWith('updated_at')).every(x=>sondeables.includes(x.t)),'Sondas sólo en las seis tablas con trigger');

  // 8) Mismos resultados que la versión con fotografía (a1c6cfa) sobre los mismos datos sintéticos.
  const ref=S.REFERENCIA_ANTERIOR;
  const igual=await page.evaluate(async ref=>{
   const vieja=new Function(Object.values(ref).join('\n')+';return {faltantesReciboDe,ctrlCierreDeSemana,ctrlEsperadosPagoSemana,computeAlertas,concFuentesSemana};')();
   (0,eval)('window.__fijarCierres=v=>{CIERRES=v;}');
   const resumen=CIERRES,completos=(await sb.from('control_cierres_nomina').select('*').eq('obra_id',OBRA.id)).data;
   for(let n=1;n<=36;n++)await PLATINUM_CIERRES.asegurarSemana(n);
   const recSet=recSetGlobal(),fx=WORKERS.map(w=>w.id);
   const esperados=n=>ctrlEsperadosPagoSemana('S'+n).map(e=>[e.w.id,e.tipo,e.metodo,e.monto,e.cierre?.id||null]);
   const banca=n=>conciliaSemanaDatos('S'+n).map(f=>[f.w.id,f.estado,f.motivo,f.esperado]);
   // Avisos posteriores a esa versión (valores fiscales, bajas sin presentar y NOM-035): no dependen de la fotografía.
   // La versión anterior reunía en SINPAGO a quien no cobró y a los pagos por revisar; ahora van en dos avisos (PAGOREV).
   const alertas=()=>{const l=computeAlertas().filter(a=>!['FISCAL','IMSSB','NOM'].includes(a.k)).map(a=>[a.k,a.items.map(i=>i.nombre||i.id)]),rev=l.find(x=>x[0]==='PAGOREV'),sin=l.find(x=>x[0]==='SINPAGO');
    if(rev){if(sin)sin[1].push(...rev[1]);else rev[0]='SINPAGO';}if(sin)sin[1].sort();return l.filter(x=>x!==rev||!sin);};
   const control=n=>CIERRES.find(x=>Number(x.semana)===n&&x.estado!=='CANCELADO')?.id||null;
   const faltRec=async n=>{openFaltanRecibos(n);for(let i=0;i<200&&!(window._FALTRECSEM===String(n)&&window._FALTREC);i++)await new Promise(r=>setTimeout(r,25));const f=(window._FALTREC||[]).map(x=>[x.w.id,x.falt,x.xml]);closeModal(true);window._FALTREC=null;window._FALTRECSEM=null;return f;};
   const correr=async()=>({falt:fx.map(id=>faltantesReciboDe(WORKERS.find(w=>w.id===id),recSet)),esp:Array.from({length:36},(_,i)=>esperados(i+1)),
    banca:Array.from({length:36},(_,i)=>banca(i+1)),alertas:alertas(),control:Array.from({length:36},(_,i)=>control(i+1)),recibos:[await faltRec(30),await faltRec(35)]});
   window.periodoBreve=n=>'S'+n; // se comparan los resultados, no el rótulo «NOI n» que la versión anterior no tenía
   const nueva=await correr();
   const g=window,guardado={},nombres=['faltantesReciboDe','ctrlCierreDeSemana','ctrlEsperadosPagoSemana','computeAlertas','concFuentesSemana'];
   const globales={CHEQUES,PAGOS,CTRLNOI};
   for(const k of nombres){guardado[k]=g[k];g[k]=vieja[k];}
   __fijarCierres(completos);
   let anterior;try{anterior=await correr();}finally{for(const k of nombres)g[k]=guardado[k];__fijarCierres(resumen);(0,eval)('v=>{CHEQUES=v.CHEQUES;PAGOS=v.PAGOS;CTRLNOI=v.CTRLNOI;}')(globales);}
   // Desglose sin cargar: la revisión se detiene en vez de calcular con el padrón del día.
   let detiene=false;const cambiado=CIERRES.map(c=>c.semana===20?{...c,updated_at:'2026-12-05T20:00:00Z'}:c);__fijarCierres(cambiado);
   try{ctrlEsperadosPagoSemana('S20');}catch(e){detiene=/no está cargada/.test(e.message);}finally{__fijarCierres(resumen);}
   // Cierres sin renglones, cada uno como único cierre del centro: items [] cuenta (nada exigible a quien no aparece);
   // snapshot NULL y fotografía sin items no cuentan (se calcula por semanas). Igual que la versión con fotografía.
   const solo=async id=>{const nuevo=resumen.filter(c=>c.id===id),viejo=completos.filter(c=>c.id===id);
    __fijarCierres(nuevo);const n=WORKERS.map(w=>faltantesReciboDe(w,recSet));
    __fijarCierres(viejo);const v=WORKERS.map(w=>vieja.faltantesReciboDe(w,recSet));__fijarCierres(resumen);
    return {igual:JSON.stringify(n)===JSON.stringify(v),conFaltantes:n.filter(x=>x.length).length,conItems:nuevo[0]?.resumen?.con_items};};
   const sinRenglones={vacio:await solo(resumen.find(c=>c.semana===7&&c.resumen.con_items&&!c.resumen.trabajadores.length)?.id),
    nulo:await solo(completos.find(c=>c.snapshot===null)?.id),sinItems:await solo(completos.find(c=>c.snapshot&&!('items' in c.snapshot))?.id)};
   const cuenta=o=>({falt:o.falt.filter(x=>x.length).length,esp:o.esp.flat().length,banca:o.banca.flat().length,alertas:o.alertas.reduce((a,x)=>a+x[1].length,0),recibos:o.recibos.flat().length});
   return {iguales:Object.fromEntries(Object.keys(nueva).map(k=>[k,JSON.stringify(nueva[k])===JSON.stringify(anterior[k])])),cuenta:cuenta(nueva),detiene,sinRenglones};
  },ref);
  for(const [k,v] of Object.entries(igual.iguales))ok(v,'Mismo resultado que con fotografía: '+k);
  ok(igual.cuenta.falt>0&&igual.cuenta.esp>0&&igual.cuenta.banca>0&&igual.cuenta.alertas>0&&igual.cuenta.recibos>0,'La equivalencia cubre casos no vacíos: '+JSON.stringify(igual.cuenta));
  ok(igual.detiene,'Sin desglose cargado la revisión se detiene a la vista');
  const sr=igual.sinRenglones;
  ok(sr.vacio.igual&&sr.vacio.conItems===true&&sr.vacio.conFaltantes===0,'items [] explícito cuenta como cierre del centro (con_items) igual que a1c6cfa: '+JSON.stringify(sr.vacio));
  ok(sr.nulo.igual&&sr.nulo.conItems===false&&sr.nulo.conFaltantes>0,'snapshot NULL no cuenta como cierre del centro: '+JSON.stringify(sr.nulo));
  ok(sr.sinItems.igual&&sr.sinItems.conItems===false&&sr.sinItems.conFaltantes>0,'Fotografía sin items no cuenta como cierre del centro: '+JSON.stringify(sr.sinItems));
  ok(errores.length===0,'Sin errores de página: '+errores.join(' | '));
  // 9) Cambio de centro repetido (canal en vivo por centro; mismo nombre → mismo canal en el cliente simulado).
  const cambios=[];
  for(const destino of [P,G,P,G]){
   const t=Date.now();
   await page.evaluate(()=>{closeModal(true);showNavStep('obra');});
   await page.evaluate(id=>[...document.querySelectorAll('.obra-tab')].find(b=>b.getAttribute('onclick')?.includes(id)).click(),destino.id);
   await esperar(id=>OBRA?.id===id&&OBRA_DATOS_ID===id&&document.getElementById('scr-app').dataset.nav==='trabajadores'&&document.getElementById('nav-loading').classList.contains('hide'),destino.id);
   cambios.push(Date.now()-t);
  }
  const canales=await page.evaluate(()=>({activos:window.__SIM.activos.map(c=>c.nombre),creados:window.__SIM.canales.length}));
  reporte.cambio_centro_ms=cambios;
  ok(canales.activos.filter(n=>n==='platinum-rt').length===1&&canales.activos.length===2&&canales.activos.some(n=>n.startsWith('platinum-rt-datos:'+G.id+':')),'Tras cuatro cambios: presencia y un solo canal de datos del centro abierto ('+canales.activos.join(',')+')');
  ok(errores.length===0,'Cambios de centro sin errores de página: '+errores.join(' | '));
  await ctx.close();
 }finally{await browser.close().catch(()=>{});if(estatico)estatico.close();clearTimeout(limite);}
 console.log('PASS '+checks+' comprobaciones de rendimiento y equivalencia (datos sintéticos, sin red). '+JSON.stringify(reporte));
})().catch(e=>{console.error(e);process.exitCode=1;});
