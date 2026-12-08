// REVISOR independiente (08/12/2026) · comprobantes bancarios: recorrido de persona usuaria en la app real (Chromium) con
// el servidor bancario en PGlite (copias privadas de producción + dobles del revisor, ver test_revisor_banco_soporte.cjs).
// Cubre: apertura por la barra lateral, cambio de semana + carga inmediata (diálogo de archivos real), individual, global de
// varias páginas con página pendiente («Completar sólo esta página»), marcar/desmarcar, «Confirmar todas», «Reintentar solo
// fallidas», confirmación individual con doble clic, duplicados (mismo PDF; global + individual), pagos parciales, rechazadas y
// pendientes, nombres parecidos, empresa como beneficiario, periodo incorrecto, «Resolver operación», «Reprocesar lectura»,
// «Reintentar lectura», «Continuar archivo archivado», «Recuperar originales del flujo anterior», «Registrar lo listo» (cargados y
// pendientes, con recarga de página a mitad), paginación y la ficha del trabajador (pago, evidencia y aplicación; reabrir).
// No aborta en el primer fallo: registra PASS/FAIL por comprobación y escribe el detalle en RV_SALIDA (JSON).
// RV_REF=2dc8303 RV_MIG=0 ejecuta la línea base (app de esa referencia, servidor sin la migración 20261208150000).
'use strict';
const fs=require('node:fs');
const S=require('./test_revisor_banco_soporte.cjs');
if(!S.disponible()){console.log('ALCANCE PÚBLICO test_revisor_banco_e2e: faltan copias privadas o la migración 20261208150000.');process.exit(0);}
const REF=process.env.RV_REF||'actual',MIGRAR=process.env.RV_MIG!=='0';
const SALIDA=process.env.RV_SALIDA||null;
const res=[];let seccionActual='';
const rev=(id,control,ok,detalle)=>{res.push({id,seccion:seccionActual,control,ok:!!ok,detalle:detalle==null?null:String(detalle).slice(0,700)});console.log((ok?'PASS ':'FAIL ')+id+' · '+control+(ok||detalle==null?'':' · '+String(detalle).slice(0,300)));};
const nota=(id,texto)=>{res.push({id,seccion:seccionActual,control:'NOTA',ok:null,detalle:String(texto).slice(0,900)});console.log('NOTA '+id+' · '+String(texto).slice(0,300));};
let antesDeSeccion=async()=>{};
async function seccion(nombre,fn){seccionActual=nombre;console.log('\n== '+nombre);try{await antesDeSeccion();await fn();}catch(e){rev(nombre,'la sección terminó sin excepción',false,e.stack?.split('\n').slice(0,3).join(' | ')||e.message);}}
const P=S.persona;
(async()=>{
 const base=await S.crearBase({migracion:MIGRAR});const srv=S.crearServidor(base);const h=await S.iniciar({servidor:srv});
 const page=h.page,q=h.q;
 const opciones=()=>page.$$eval('#modals [data-bh-archivo] option',os=>os.map(o=>({v:o.value,t:o.textContent.trim()})));
 const filas=()=>page.$$eval('#modals [data-bh-lectura] tbody tr',trs=>trs.map(tr=>{const td=[...tr.querySelectorAll('td')];return {titular:td[1]?.querySelector('b')?.textContent.trim(),
  etapa:tr.querySelector('[data-bh-etapa]')?.textContent.trim()||null,resultado:td[5]?.querySelector('strong')?.textContent.trim()||null,lote:tr.querySelector('[data-bh-lote-fila]')?.textContent.trim()||null,
  sel:!!td[0]?.querySelector('input')?.checked,obligacion:(td[4]?.innerText||'').replace(/\s+/g,' ').trim()};}));
 const elegirOriginal=async rx=>{const o=(await opciones()).find(x=>rx.test(x.t));if(!o)throw Error('No aparece en «Continuar archivo archivado»: '+rx);
  await page.selectOption('#modals [data-bh-archivo]',o.v);await S.espera(150);await h.inactivo();return o;};
 const ultimoDialogo=()=>h.dialogos.at(-1)?.texto||'';
 const ias=new Map();srv.iaResponder=(fila)=>{for(const [rx,cola] of ias)if(rx.test(fila.nombre||''))return cola.length>1?cola.shift():cola[0];return {status:422,body:{ok:false,error:'Sin respuesta programada'}};};
 const pdfs={};
 const D='#modals .overlay:last-child';
 // Línea base: tras cambiar el contexto la persona sigue el mensaje «Pulsa Cargar contexto y archivos».
 const aplicarSiFalta=async()=>{if(await page.$eval('#modals [data-bh-files]',e=>e.disabled).catch(()=>false)&&/Pulsa Cargar contexto/.test(await h.mensaje()||'')){nota('base','Se pulsa «Cargar contexto y archivos» (la versión no aplica el contexto sola)');await h.clic('[data-bh="contexto"]');}};
 antesDeSeccion=async()=>{for(let i=0;i<3&&await page.locator('#modals .overlay').count()>1;i++){await page.evaluate(()=>closeModal2());await S.espera(100);}};
 try{
  await h.cargar();await h.sesion();
  // ------------------------------------------------------------------------------------------------ 0. apertura
  await seccion('0 Apertura y controles',async()=>{
   const via=await h.abrirImportador();rev('0.1','Abrir «Importar pagos bancarios» desde la barra lateral',/barra lateral/.test(via),via);
   // Premisa (2.ª vuelta, H2): abierto desde el menú, el contexto queda en «Varios periodos · resolver por operación».
   const sem0=await page.$eval('#modals [data-bh-semana]',e=>({v:e.value,t:e.selectedOptions[0]?.textContent}));
   rev('0.2','Abierto desde el menú: Semana = «Varios periodos · resolver por operación»',sem0.v===''&&/Varios periodos/.test(sem0.t||''),JSON.stringify(sem0));
   const fi=await page.$eval('#modals [data-bh-files]',e=>({d:e.disabled,t:e.title})).catch(()=>null);
   rev('0.3','Selector de archivos habilitado al abrir',fi&&!fi.d,JSON.stringify(fi));
   nota('0.c','Controles visibles al abrir: '+JSON.stringify(await h.controles()));
  });
  // ------------------------------------------------------------------------------------------------ 1. contexto + individual
  await seccion('1 Cambio de semana y carga inmediata (individual)',async()=>{
   pdfs.ana=await S.individual({beneficiario:'ANA LOPEZ PEREZ',cuenta:'5200000000001111',importe:2000,folio:'0000000101'});
   const ctx0=srv.cuenta('control_importacion_contexto','CONTEXTO');
   const antes=await page.$('#modals [data-bh-files]');
   srv.retraso({fn:'control_importacion_contexto',accion:'CONTEXTO',ms:900,veces:1});
   await page.evaluate(()=>{const m=window.__rvMotivos=[];const t0=performance.now();const tick=()=>{const fi=document.querySelector('#modals [data-bh-files]'),x=document.querySelector('#modals [data-bh-files-estado]')?.textContent||'';
     const k=(fi?.disabled?'inhabilitado':'habilitado')+' · '+x;if(m.at(-1)?.k!==k)m.push({k,ms:Math.round(performance.now()-t0)});if(performance.now()-t0<2500)setTimeout(tick,15);};tick();});
   await page.selectOption('#modals [data-bh-semana]','36');
   const inmediato=await page.$eval('#modals [data-bh-files]',e=>({disabled:e.disabled,motivo:document.querySelector('#modals [data-bh-files-estado]')?.textContent||''}));
   const [fc]=await Promise.all([page.waitForEvent('filechooser',{timeout:700}).catch(()=>null),page.locator('#modals [data-bh-files]').click({timeout:700,force:true}).catch(()=>null)]);
   rev('1.1','Tras cambiar Semana, el selector de archivos inhabilitado muestra su motivo',!inmediato.disabled||/Actualizando/.test(inmediato.motivo),JSON.stringify(inmediato));
   nota('1.1b','Clic inmediato (forzado, <350 ms) en el selector tras cambiar la semana: '+(fc?'se abrió el diálogo':'no se abrió el diálogo (selector inhabilitado durante la actualización)'));
   if(fc)await fc.setFiles([]);
   await S.espera(2600);const motivos=await page.evaluate(()=>window.__rvMotivos);
   nota('1.1c','Secuencia del selector de archivos tras cambiar la semana (CONTEXTO con 900 ms): '+JSON.stringify(motivos));
   rev('1.1d','Mientras se actualiza el contexto nunca se muestra un motivo de permisos falso',!motivos.some(m=>/sólo consulta/.test(m.k)),JSON.stringify(motivos.map(m=>m.k)));
   const t0=Date.now();await page.waitForFunction(()=>!document.querySelector('#modals [data-bh-files]').disabled,null,{timeout:8000}).catch(()=>null);await h.inactivo();
   await aplicarSiFalta();
   rev('1.2','El contexto se aplica solo (CONTEXTO S36 sin pulsar «Actualizar contexto»)',srv.cuenta('control_importacion_contexto','CONTEXTO')===ctx0+1&&srv.llamadas.filter(x=>x.accion==='CONTEXTO').at(-1)?.datos?.anio===2026,'CONTEXTO '+(srv.cuenta('control_importacion_contexto','CONTEXTO')-ctx0)+' · habilitado en '+(Date.now()-t0)+' ms');
   const ok=await h.elegirArchivos([{name:'ANA_04DIC.pdf',buffer:pdfs.ana}]);
   rev('1.3','Diálogo de archivos real abre y carga el individual',ok&&srv.cuenta('control_importacion_bancaria','INICIAR')===1,'INICIAR '+srv.cuenta('control_importacion_bancaria','INICIAR'));
   rev('1.4','El <input type=file> es el mismo elemento tras la carga (no se reescribe)',await antes.evaluate(e=>e.isConnected));
   const sub=await h.texto('[data-bh-subidos]');rev('1.5','Resultado por archivo: archivado y leído, 1 operación, con trabajador, lista',/ANA_04DIC\.pdf\s+Archivado y leído · individual\s+1\s+1\s+1/.test(sub||''),sub);
   const f=await filas();rev('1.6','Etapa separada: «Trabajador identificado · sin registrar» y «Listo para conciliar»',f[0]?.etapa==='Trabajador identificado · sin registrar'&&f[0]?.resultado==='Listo para conciliar',JSON.stringify(f[0]));
   const o=(await opciones()).find(x=>/ANA_04DIC/.test(x.t));rev('1.7','«Continuar archivo archivado» muestra «Leído · 0 de 1 registradas»',/Leído · 0 de 1 registradas/.test(o?.t||''),o?.t);
   const pend=await h.texto('[data-bh-pendientes]');rev('1.8','Panel de pendientes incluye el original leído sin registrar',/sin registrar: 1 · 1 operación/.test(pend||''),pend);
   rev('1.9','Mensaje tras la carga',/1 original\(es\) archivado\(s\) y leído\(s\)/.test(await h.mensaje()||''),await h.mensaje());
  });
  // ------------------------------------------------------------------------------------------------ 2. confirmar individual (doble clic)
  await seccion('2 Confirmar importación y conciliación (doble clic)',async()=>{
   const c0=srv.cuenta('control_importacion_bancaria','CONFIRMAR');
   await page.locator('#modals [data-bh="confirmar"]').dblclick();await S.espera(300);await h.inactivo();
   const pg=await srv.pagosDe(1);
   rev('2.1','Un solo pago con evidencia y aplicación por $2,000 (doble clic sin duplicar)',pg.length===1&&pg[0].evidencias===1&&Number(pg[0].aplicado)===2000&&pg[0].resoluciones==='CONCILIADO',JSON.stringify(pg)+' · CONFIRMAR '+(srv.cuenta('control_importacion_bancaria','CONFIRMAR')-c0));
   const f=await filas();rev('2.2','Etapa «Pago aplicado» y resultado «Conciliado»',f[0]?.etapa==='Pago aplicado'&&/Conciliado/.test(f[0]?.resultado||''),JSON.stringify(f[0]));
   const o=(await opciones()).find(x=>/ANA_04DIC/.test(x.t));rev('2.3','Etiqueta «Registrado · 1 de 1»',/Registrado · 1 de 1/.test(o?.t||''),o?.t);
   rev('2.4','Diálogo de confirmación explícito antes de registrar',/Confirmas incorporar 1 operación/.test(h.dialogos.map(d=>d.texto).join('|')),ultimoDialogo());
   const pend=await h.texto('[data-bh-pendientes]');rev('2.5','El panel de pendientes ya no lo cuenta',!/sin registrar: [1-9]/.test(pend||''),pend);
  });
  // ------------------------------------------------------------------------------------------------ 3. mismo PDF dos veces
  await seccion('3 Mismo PDF dos veces',async()=>{
   const n0=(await srv.originales()).length;
   await h.elegirArchivos([{name:'ANA_04DIC (copia).pdf',buffer:pdfs.ana}]);
   const sub=await h.texto('[data-bh-subidos]');
   rev('3.1','Se reconoce el original ya archivado (sin duplicarlo)',(await srv.originales()).length===n0&&/Ya estaba archivado/.test(sub||''),sub);
   rev('3.2','No se crea otro pago',(await srv.pagosDe(1)).length===1);
  });
  // ------------------------------------------------------------------------------------------------ 4. global de varias páginas
  await seccion('4 Global de varias páginas con página pendiente',async()=>{
   const R=(nombre,mask,importe,estado='EXITOSA',extra={})=>({nombre,mask,importe,estado,...extra});
   pdfs.g36=await S.global({paginas:[[R('BRUNO DIAZ RUIZ','2222',2000),R('CARLA GOMEZ SOTO','3333',2500),R('DAVID HERNANDEZ LUNA','4444',1800,'RECHAZADA')],
    [R('ELENA MARTINEZ VEGA','5555',1700,'PENDIENTE'),R('GABRIEL TORRES NAVA','7778',2100),R('JORGE MORALES ORTIZ','3131',2200),R('PERSONA DESCONOCIDA FICTICIA','0000',999),R('KARLA REYES SILVA','1212',2300)],
    [R('IRMA CASTILLO FLORES','1010',1900,'EXITOSA',{roto:true})]]});
   ias.set(/FRAGMENTO_3_GLOBAL_S36/,[{status:503,body:{ok:false,error:'Servicio de lectura saturado (503)'}},
    {status:200,body:{ok:true,tipo_documento:'GLOBAL',registros:[{titular:'IRMA CASTILLO FLORES',cuenta:'******1010',importe:1900,estado:'EXITOSA',fecha:'2026-12-04',evidencia_importe:'1,900.00'}]}}]);
   await h.elegirArchivos([{name:'GLOBAL_S36.pdf',buffer:pdfs.g36}]);
   const sub=await h.texto('[data-bh-subidos]');
   rev('4.1','Resultado por archivo del global: 8 leídas, 1 página pendiente con su motivo',/GLOBAL_S36\.pdf\s+Archivado y leído · global\s+8/.test(sub||'')&&/1 página\(s\) pendientes/.test(sub||''),sub);
   const lec=await h.texto('[data-bh-lectura]');
   rev('4.2','Aviso de fragmentos pendientes y validación del encabezado visibles',/fragmentos pendientes/.test(lec||'')&&/no coincide con el encabezado/.test(lec||''),(lec||'').slice(0,400));
   let f=await filas();
   const et=Object.fromEntries(f.map(x=>[x.titular,x.etapa]));
   rev('4.3','Etapas: desconocida «Leído · sin trabajador», identificada «Trabajador identificado · sin registrar»',et['PERSONA DESCONOCIDA FICTICIA']==='Leído · sin trabajador'&&et['BRUNO DIAZ RUIZ']==='Trabajador identificado · sin registrar',JSON.stringify(et));
   // «Completar sólo esta página» (página 3): abrir el plegable y pulsar.
   await page.locator('#modals [data-bh-lectura] details summary',{hasText:'Lectura por página'}).click();
   const abierto=await page.$eval('#modals [data-bh-lectura] details',d=>d.open).catch(()=>false);
   await page.locator('#modals [data-bh="completar"][data-pagina="3"]').click();await S.espera(200);await h.inactivo();
   f=await filas();
   rev('4.4','«Completar sólo esta página» incorpora la operación de la página 3 (IRMA) y la asocia',f.length===9&&f.some(x=>x.titular==='IRMA CASTILLO FLORES'&&/Trabajador identificado/.test(x.etapa||'')),JSON.stringify(f.map(x=>x.titular)));
   rev('4.5','Tras completar, sin aviso de página pendiente ni descuadre del encabezado',!/no coincide con el encabezado|fragmentos pendientes/.test(await h.texto('[data-bh-lectura]')||''));
   nota('4.5b','Plegable «Lectura por página y recuperación» abierto antes de completar: '+abierto+'; tras completar queda '+(await page.$eval('#modals [data-bh-lectura] details',d=>d.open).catch(()=>null)?'abierto':'cerrado (se repinta con innerHTML)'));
   const ia=srv.ia.filter(x=>/GLOBAL_S36/.test(x.archivo||''));rev('4.6','Lector complementario sólo para la página pendiente (1 intento automático + 1 manual)',ia.length===2,JSON.stringify(ia));
   const fr=(await srv.originales()).filter(x=>x.padre_id);rev('4.7','Los fragmentos quedan como hijos (no aparecen como originales)',!(await opciones()).some(o=>/FRAGMENTO/.test(o.t)),JSON.stringify(fr.map(x=>x.nombre)));
  });
  // ------------------------------------------------------------------------------------------------ 5. marcar/desmarcar
  await seccion('5 Marcar o desmarcar todas',async()=>{
   const g0=await h.texto('[data-bh-global]'),ind0=await page.$eval('#modals [data-bh-todas]',e=>({c:e.checked,i:e.indeterminate}));
   rev('5.0','Estado inicial: 8 de 9 marcadas (la persona sin trabajador no se marca) y casilla general indeterminada',/\(8 de 9\)/i.test(g0||'')&&ind0.i,g0?.slice(0,80)+' '+JSON.stringify(ind0));
   await q('[data-bh-todas]').click();await S.espera(150);await h.inactivo();
   let g=await h.texto('[data-bh-global]');rev('5.1','Clic en la casilla general (indeterminada): marca todas, 9 de 9',/\(9 de 9\)/i.test(g||''),g?.slice(0,120));
   await q('[data-bh-todas]').click();await S.espera(150);await h.inactivo();
   g=await h.texto('[data-bh-global]');rev('5.2','Desmarcar todas: 0 de 9',/\(0 de 9\)/i.test(g||''),g?.slice(0,120));
   const loteDes=await page.$eval('#modals [data-bh="lote"]',b=>({d:b.disabled,t:b.textContent}));
   nota('5.2b','Botón «Confirmar todas» con todo desmarcado: '+JSON.stringify(loteDes)+' · confirmar (pie) '+await page.$eval('#modals [data-bh="confirmar"]',b=>b.disabled?'inhabilitado':'habilitado'));
   await q('[data-bh-todas]').click();await S.espera(150);await h.inactivo();
   g=await h.texto('[data-bh-global]');rev('5.3','Marcar todas: 9 de 9',/\(9 de 9\)/i.test(g||''),g?.slice(0,120));
   await q('[data-bh-sel="6"]').click();await S.espera(150);await h.inactivo();
   const ind=await page.$eval('#modals [data-bh-todas]',e=>e.indeterminate);g=await h.texto('[data-bh-global]');
   rev('5.4','Desmarcar una fila (la persona desconocida): 8 de 9 y casilla general indeterminada',/\(8 de 9\)/i.test(g||'')&&ind,g?.slice(0,120));
   const lt5=await page.$eval('#modals [data-bh="lote"]',b=>({t:b.textContent.trim(),d:b.disabled})),pie5=await page.$eval('#modals [data-bh="confirmar"]',b=>b.disabled);
   rev('5.5','Cambiar casillas conserva la vista previa: conteo inmediato en «Confirmar todas» y pie habilitado (premisa H8)',/\(\d+\)/.test(lt5.t)&&!pie5,JSON.stringify(lt5)+' pie '+(pie5?'inhabilitado':'habilitado'));
   const tras=await filas();nota('5.4b','Tras cambiar una casilla, resultado de las filas: '+[...new Set(tras.map(x=>x.resultado))].join(' | ')+' · pie confirmar '+await page.$eval('#modals [data-bh="confirmar"]',b=>b.disabled?'inhabilitado':'habilitado'));
  });
  // ------------------------------------------------------------------------------------------------ 6. Confirmar todas + reintentar fallidas
  await seccion('6 Confirmar todas las operaciones listas y Reintentar solo fallidas',async()=>{
   await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(150);await h.inactivo();
   const btn=await page.$eval('#modals [data-bh="lote"]',b=>b.textContent.trim());
   const fb=(await filas())[0];rev('6.0a','Fila 1 del global recién cargado (BRUNO) no aparece «Conciliado» antes de registrarla',!/Conciliado/.test(fb?.resultado||''),JSON.stringify(fb));
   const cat=await page.$$eval('#modals [data-bh-cat] summary',s=>s.map(x=>x.textContent.trim()));
   rev('6.0b','Rechazada y pendiente del banco excluidas en su propia categoría',cat.some(c=>/Rechazadas o pendientes en el banco.*: 2$/.test(c)),JSON.stringify(cat));
   const catJ=await page.$$eval('#modals [data-bh-cat] li',l=>l.map(x=>x.textContent.trim())).then(l=>l.find(x=>/JORGE/.test(x)));
   rev('6.0c','JORGE (cuenta no documentada, obligación en la MISMA semana S36) excluido con causa de identidad, no de «otro periodo»',!!catJ&&!/otro periodo/.test(catJ),catJ);
   nota('6.0','Antes de confirmar: '+btn+' · excluidas: '+JSON.stringify(cat)+' · filas: '+JSON.stringify((await filas()).map(x=>x.titular+'='+x.resultado)));
   srv.falla({fn:'control_importacion_bancaria',accion:'CONFIRMAR',tipo:'antes',error:{code:null,message:'TypeError: Failed to fetch'}});
   await q('[data-bh="lote"]').click();await S.espera(200);await h.inactivo();
   const d=ultimoDialogo();rev('6.1','Resumen único antes del lote (vinculación pendiente y excluidas explicadas)',/Se confirmarán \d+ operación/.test(d)&&/No se incluyen/.test(d),d);
   const est=await h.texto('[data-bh-lote-estado]');rev('6.2','Fallo de red: operaciones «Fallida» con botón «Reintentar solo fallidas»',/fallidas [1-9]/.test(est||'')&&await q('[data-bh="reintentar-fallidas"]').count()===1,est);
   await q('[data-bh="reintentar-fallidas"]').click();await S.espera(200);await h.inactivo();
   const est2=await h.texto('[data-bh-lote-estado]');rev('6.3','«Reintentar solo fallidas» confirma las fallidas',/fallidas 0/.test(est2||''),est2);
   const pb=await srv.pagosDe(2),pc=await srv.pagosDe(3),pg8=await srv.pagosDe(8),pg7=await srv.pagosDe(7),pk=await srv.pagosDe(12),pi=await srv.pagosDe(10),pj=await srv.pagosDe(11),pd=await srv.pagosDe(4),pe=await srv.pagosDe(5);
   rev('6.4','CARLA: pago + evidencia + aplicación por su importe',pc.length===1&&Number(pc[0].aplicado)===2500,JSON.stringify(pc));
   rev('6.4b','BRUNO (fila 1): registrado por «Confirmar todas»',pb.length===1&&Number(pb[0].aplicado)===2000,JSON.stringify(pb));
   rev('6.5','Nombres parecidos: el pago de GABRIEL (…7778) no va a GABRIELA',pg8.length===1&&pg7.length===0,JSON.stringify({gabriel:pg8,gabriela:pg7}));
   rev('6.6','KARLA: reutiliza el pago anterior (sin duplicar) y lo aplica',pk.length===1&&Number(pk[0].aplicado)===2300,JSON.stringify(pk));
   rev('6.7','IRMA (página completada): pago aplicado',pi.length===1&&Number(pi[0].aplicado)===1900,JSON.stringify(pi));
   rev('6.8','RECHAZADA y PENDIENTE del global no se registran en el lote',pd.length===0&&pe.length===0,JSON.stringify({david:pd,elena:pe}));
   rev('6.9b','JORGE (sólo nombre) no se registra en el lote',pj.length===0,JSON.stringify(pj));
   nota('6.9','JORGE (cuenta …3131 no documentada en la ficha; nombre único): '+JSON.stringify(pj)+' · fila: '+JSON.stringify((await filas()).find(x=>/JORGE/.test(x.titular))));
   const o=(await opciones()).find(x=>/GLOBAL_S36/.test(x.t));nota('6.10','Etiqueta del global tras el lote: '+o?.t);
   const arch=(await srv.originales()).find(x=>x.nombre==='GLOBAL_S36.pdf');nota('6.11','Estado guardado del global: '+arch?.estado);
  });
  // ------------------------------------------------------------------------------------------------ 7. pie: rechazada/pendiente
  await seccion('7 Confirmación individual del resto (rechazada y pendiente)',async()=>{
   await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(150);await h.inactivo();
   await q('[data-bh="confirmar"]').click();await S.espera(200);await h.inactivo();
   const pd=await srv.pagosDe(4),pe=await srv.pagosDe(5),d7=h.dialogos.at(-1)?.texto||'';
   rev('7.0','El pie retiene a JORGE (sólo nombre) y lo explica en la confirmación',/Quedan sin registrar/.test(d7)&&/JORGE/.test(d7)&&(await srv.pagosDe(11)).length===0,d7.replace(/\n/g,' / ').slice(0,400));
   rev('7.1','RECHAZADA: queda «Rechazo archivado» sin aplicación',pd.length===1&&pd[0].estado==='RECHAZADO'&&Number(pd[0].aplicado)===0&&pd[0].resoluciones==='RECHAZADO_REGISTRADO',JSON.stringify(pd));
   rev('7.2','PENDIENTE: queda «Estado bancario pendiente» sin aplicación',pe.length===1&&pe[0].estado==='PENDIENTE'&&Number(pe[0].aplicado)===0,JSON.stringify(pe));
   rev('7.3','Las ya conciliadas no se duplican al reenviarlas; BRUNO queda con un pago aplicado',(await srv.pagosDe(2)).length===1&&(await srv.pagosDe(3)).length===1&&Number((await srv.aplicadoObligacion(2,36)).t)===2000,JSON.stringify(await srv.pagosDe(2)));
   const f=await filas();const d=f.find(x=>/DAVID/.test(x.titular)),e=f.find(x=>/ELENA/.test(x.titular));
   nota('7.4','Etapa mostrada para la rechazada: «'+d?.etapa+'» / '+d?.resultado+' · pendiente: «'+e?.etapa+'» / '+e?.resultado);
   const o=(await opciones()).find(x=>/GLOBAL_S36/.test(x.t));nota('7.5','Etiqueta del global: '+o?.t+' · estado guardado '+(await srv.originales()).find(x=>x.nombre==='GLOBAL_S36.pdf')?.estado);
  });
  // ------------------------------------------------------------------------------------------------ 8. misma transferencia en global e individual
  await seccion('8 Misma transferencia en global e individual',async()=>{
   pdfs.bruno=await S.individual({beneficiario:'BRUNO DIAZ RUIZ',cuenta:'5200000000002222',importe:2000,folio:'0000000202'});
   await h.elegirArchivos([{name:'BRUNO_04DIC.pdf',buffer:pdfs.bruno}]);
   let f=await filas();nota('8.0','Individual de BRUNO (ya en el global): '+JSON.stringify(f[0])+' · '+await page.$eval('#modals [data-bh="lote"]',b=>b.textContent.trim()+(b.disabled?' (inhabilitado)':'')));
   const lote=async()=>{if(await page.$eval('#modals [data-bh="lote"]',b=>b.disabled)){nota('lote','«Confirmar todas» inhabilitado; se usa «Confirmar importación y conciliación»');await q('[data-bh="confirmar"]').click();}else await q('[data-bh="lote"]').click();await S.espera(200);await h.inactivo();};
   await lote();
   const pb=await srv.pagosDe(2);
   rev('8.1','Global → individual: no duplica pago ni aplicación',pb.length===1&&Number((await srv.aplicadoObligacion(2,36)).t)===2000,JSON.stringify(pb)+' aplicado ob '+JSON.stringify(await srv.aplicadoObligacion(2,36)));
   // Al revés: individual primero (LUIS), luego global con LUIS y MONICA.
   pdfs.luis=await S.individual({beneficiario:'LUIS NAVARRO PENA',cuenta:'5200000000001313',importe:1600,folio:'0000000303'});
   await h.elegirArchivos([{name:'LUIS_04DIC.pdf',buffer:pdfs.luis}]);await lote();
   pdfs.g36b=await S.global({paginas:[[{nombre:'LUIS NAVARRO PENA',mask:'1313',importe:1600,estado:'EXITOSA'},{nombre:'MONICA FLORES DIAZ',mask:'1414',importe:1550,estado:'EXITOSA'}]],folio:'0123456789ABCDEF0123456789ABCDEF'});
   await h.elegirArchivos([{name:'GLOBAL_S36_B.pdf',buffer:pdfs.g36b}]);
   f=await filas();nota('8.2','Global con LUIS ya registrado por individual: '+JSON.stringify(f.map(x=>x.titular+'='+x.resultado)));
   await lote();
   const pl=await srv.pagosDe(13),pm=await srv.pagosDe(14);
   rev('8.3','Individual → global: LUIS sin pago ni aplicación duplicados; MONICA registrada',pl.length===1&&Number((await srv.aplicadoObligacion(13,36)).t)===1600&&pm.length===1&&Number(pm[0].aplicado)===1550,JSON.stringify({pl,pm}));
  });
  // ------------------------------------------------------------------------------------------------ 9. pagos parciales
  await seccion('9 Pagos parciales y varias transferencias para una obligación',async()=>{
   pdfs.f1=await S.individual({beneficiario:'FERNANDO RAMIREZ CRUZ',cuenta:'5200000000006666',importe:1200,fecha:'2026-12-03',folio:'0000000401'});
   await h.elegirArchivos([{name:'FERNANDO_1.pdf',buffer:pdfs.f1}]);
   let f=await filas();rev('9.1','Primera transferencia: «Pago parcial»',f[0]?.resultado==='Pago parcial',JSON.stringify(f[0]));
   const cat=await page.$$eval('#modals [data-bh-cat] summary',s=>s.map(x=>x.textContent.trim()));
   rev('9.2','«Confirmar todas» la excluye por importe (parcial)',cat.some(c=>/Importe por revisar.*1/.test(c)),JSON.stringify(cat));
   await q('[data-bh="confirmar"]').click();await S.espera(200);await h.inactivo();
   let ap=await srv.aplicadoObligacion(6,36);rev('9.3','Confirmación individual aplica 1,200 y deja saldo',Number(ap.t)===1200,JSON.stringify(ap));
   pdfs.f2=await S.individual({beneficiario:'FERNANDO RAMIREZ CRUZ',cuenta:'5200000000006666',importe:1800,fecha:'2026-12-04',folio:'0000000402'});
   await h.elegirArchivos([{name:'FERNANDO_2.pdf',buffer:pdfs.f2}]);
   f=await filas();rev('9.4','Segunda transferencia por el saldo: «Listo para conciliar»',f[0]?.resultado==='Listo para conciliar',JSON.stringify(f[0]));
   if(await page.$eval('#modals [data-bh="lote"]',b=>b.disabled)){nota('9.4b','«Confirmar todas» inhabilitado: '+await page.$eval('#modals [data-bh="lote"]',b=>b.textContent.trim()));await q('[data-bh="confirmar"]').click();}else await q('[data-bh="lote"]').click();await S.espera(200);await h.inactivo();
   ap=await srv.aplicadoObligacion(6,36);const pf=await srv.pagosDe(6);
   rev('9.5','Obligación cubierta con dos pagos (1,200 + 1,800) sin exceder',Number(ap.t)===3000&&pf.length===2,JSON.stringify({ap,pf}));
   const o=(await opciones()).find(x=>/FERNANDO_1/.test(x.t));nota('9.6','Etiqueta del original con pago parcial: '+o?.t);
  });
  // ------------------------------------------------------------------------------------------------ 10. rechazada / pendiente individual
  await seccion('10 Individuales rechazada y pendiente',async()=>{
   pdfs.norma=await S.individual({beneficiario:'NORMA VARGAS LEON',cuenta:'5200000000001515',importe:1450,estado:'Rechazada por el banco',folio:'0000000501'});
   pdfs.oscar=await S.individual({beneficiario:'OSCAR MENDEZ RIOS',cuenta:'5200000000001616',importe:1350,estado:'Por autorizar',folio:'0000000502'});
   await h.elegirArchivos([{name:'NORMA_RECHAZADA.pdf',buffer:pdfs.norma},{name:'OSCAR_PENDIENTE.pdf',buffer:pdfs.oscar}]);
   const sub=await h.texto('[data-bh-subidos]');nota('10.0','Resultado de la carga de dos archivos: '+sub);
   const btn=await q('[data-bh="subidos-lote"]').count();rev('10.1','Carga de varios: resultado por archivo y botón «Registrar lo listo en N original(es) cargado(s)»',/NORMA_RECHAZADA/.test(sub||'')&&/OSCAR_PENDIENTE/.test(sub||''),sub);
   nota('10.1b','Botón «Registrar lo listo» de los cargados presente: '+btn+' · texto '+(btn?await q('[data-bh="subidos-lote"]').innerText():''));
   if(btn){await q('[data-bh="subidos-lote"]').click();await S.espera(200);await h.inactivo();}
   const pn=await srv.pagosDe(15),po=await srv.pagosDe(16);
   rev('10.2','«Registrar lo listo» no registra ni aplica rechazadas/pendientes',pn.length===0&&po.length===0,JSON.stringify({pn,po}));
   const pend10=(await page.$$eval('#modals [data-bh-pendientes] li[data-bh-pendiente]',l=>l.map(x=>x.textContent)).catch(()=>[])).join(' | ');
   rev('10.3b','Rechazada y pendiente en el banco no dejan el original como pendiente',!/NORMA_RECHAZADA|OSCAR_PENDIENTE/.test(pend10),pend10.slice(0,300));
   nota('10.3','Mensaje: '+await h.mensaje()+' · panel pendientes: '+(await h.texto('[data-bh-pendientes]'))?.slice(0,400));
   await elegirOriginal(/NORMA_RECHAZADA/);await q('[data-bh="confirmar"]').click();await S.espera(200);await h.inactivo();
   const pn2=await srv.pagosDe(15);rev('10.4','Confirmación individual de la rechazada: pago RECHAZADO, nunca aplicado',pn2.length===1&&pn2[0].estado==='RECHAZADO'&&Number(pn2[0].aplicado)===0,JSON.stringify(pn2));
   const f=await filas();nota('10.5','Fila rechazada tras confirmar: '+JSON.stringify(f[0]));
  });
  // ------------------------------------------------------------------------------------------------ 11. nombres parecidos / identidad contradictoria / empresa
  await seccion('11 Nombres parecidos, identidad contradictoria y empresa como beneficiario',async()=>{
   pdfs.gaba=await S.individual({beneficiario:'GABRIELA TORRES NAVA',cuenta:'5200000000007777',importe:2100,folio:'0000000601'});
   pdfs.gabx=await S.individual({beneficiario:'GABRIELA TORRES NAVA',cuenta:'5200000000007778',importe:2100,fecha:'2026-12-02',folio:'0000000602'});
   pdfs.emp=await S.individual({beneficiario:S.EMPRESA,cuenta:'5200000000008888',importe:3000,folio:'0000000603'});
   ias.set(/FRAGMENTO_1_EMPRESA_BENEF/,[{status:200,body:{ok:true,tipo_documento:'INDIVIDUAL',registros:[{titular:S.EMPRESA,cuenta:'5200000000008888',importe:3000,estado:'EXITOSA',fecha:'2026-12-04',evidencia_importe:'3,000.00'}]}}]);
   await h.elegirArchivos([{name:'GABRIELA_OK.pdf',buffer:pdfs.gaba},{name:'GABRIELA_CUENTA_DE_GABRIEL.pdf',buffer:pdfs.gabx},{name:'EMPRESA_BENEF.pdf',buffer:pdfs.emp}]);
   const sub=await h.texto('[data-bh-subidos]');nota('11.0','Resultado: '+sub);
   await elegirOriginal(/GABRIELA_OK/);let f=await filas();
   rev('11.1','GABRIELA con su cuenta se asocia a GABRIELA',/Trabajador identificado/.test(f[0]?.etapa||'')&&f[0]?.resultado==='Listo para conciliar',JSON.stringify(f[0]));
   await elegirOriginal(/GABRIELA_CUENTA_DE_GABRIEL/);f=await filas();
   rev('11.2','Nombre de GABRIELA con la cuenta de GABRIEL: sin trabajador (identidad contradictoria)',f[0]?.etapa==='Leído · sin trabajador',JSON.stringify(f[0]));
   await elegirOriginal(/EMPRESA_BENEF/);f=await filas();
   rev('11.3','La empresa ordenante nunca queda como beneficiaria: «Lectura incompleta»',f[0]?.etapa==='Lectura incompleta'&&!/EMPRESA/.test(f[0]?.titular||''),JSON.stringify(f[0]));
   if(await q('[data-bh="subidos-lote"]').count()){await q('[data-bh="subidos-lote"]').click();await S.espera(200);await h.inactivo();}
   const pa=await srv.pagosDe(7),pg=await srv.pagosDe(8);
   rev('11.4','«Registrar lo listo» de los 3: sólo GABRIELA (su cuenta); GABRIEL conserva su único pago',pa.length===1&&Number(pa[0].aplicado)===2100&&pg.length===1,JSON.stringify({pa,pg}));
   const emp=await srv.sql(`select count(*)::int n from public.pagos where obra_id=$1 and titular ilike '%EMPRESA%'`,[S.OB]);rev('11.5','Ningún pago a la empresa',emp[0].n===0,JSON.stringify(emp));
  });
  // ------------------------------------------------------------------------------------------------ 12. periodo incorrecto + Resolver operación
  await seccion('12 Periodo incorrecto y Resolver operación',async()=>{
   pdfs.hugo=await S.individual({beneficiario:'HUGO SANCHEZ ROJAS',cuenta:'5200000000009999',importe:1500,fecha:'2026-11-27',folio:'0000000701'});
   await h.elegirArchivos([{name:'HUGO_S35_EN_S36.pdf',buffer:pdfs.hugo}]);
   let f=await filas();nota('12.0','Transferencia de S35 cargada con contexto S36: '+JSON.stringify(f[0])+' · botón lote: '+await page.$eval('#modals [data-bh="lote"]',b=>b.textContent.trim()));
   rev('12.1','Periodo incorrecto no se presenta como «Listo para conciliar»',f[0]?.resultado!=='Listo para conciliar',f[0]?.resultado);
   const cat12=await page.$$eval('#modals [data-bh-cat] summary',s=>s.map(x=>x.textContent.trim()));
   rev('12.1b','Excluida en «Periodo por resolver» (no se registra en S36 por el lote)',cat12.some(c=>/Periodo por resolver.*1/.test(c))&&/\(0\)/.test(await page.$eval('#modals [data-bh="lote"]',b=>b.textContent)),JSON.stringify(cat12));
   // Resolver operación: diálogo, Cancelar, ×, y guardar eligiendo la obligación S35.
   await q('[data-bh="resolver"]').first().click();await page.waitForSelector('#modals [data-br-estado="LISTO"],#modals [data-br-estado="ERROR"]',{timeout:20000});
   nota('12.c','Controles del diálogo «Resolver operación»: '+JSON.stringify(await h.controles(D)));
   await page.locator(D+' .m-foot button',{hasText:'Cancelar'}).click();await S.espera(150);
   rev('12.2','«Cancelar» cierra el diálogo sin guardar',await page.locator('#modals [data-br-trabajador]').count()===0);
   await q('[data-bh="resolver"]').first().click();await page.waitForSelector('#modals [data-br-estado="LISTO"]',{timeout:20000});
   await page.locator(D+' .x').click();await S.espera(150);rev('12.3','«×» cierra el diálogo',await page.locator('#modals [data-br-trabajador]').count()===0);
   await q('[data-bh="resolver"]').first().click();await page.waitForSelector('#modals [data-br-estado="LISTO"]',{timeout:20000});
   const ops=await page.$$eval('#modals [data-br-fuente] option',os=>os.map(o=>({v:o.value,t:o.textContent.trim()})));
   const s35=ops.find(o=>/S35/.test(o.t));rev('12.4','«Obligación histórica» ofrece la obligación S35 de la persona',!!s35,JSON.stringify(ops));
   if(s35){await page.selectOption('#modals [data-br-fuente]',s35.v);
    const p0=srv.cuenta('control_importacion_bancaria','PROPUESTA');await page.locator('#modals [data-br-guardar]').click();await S.espera(300);await h.inactivo();
    rev('12.5','«Guardar y revisar» guarda la corrección y cierra el diálogo',srv.cuenta('control_importacion_bancaria','PROPUESTA')===p0+1&&await page.locator('#modals [data-br-guardar]').count()===0,await h.mensaje());
    f=await filas();rev('12.6','Tras elegir S35: «Listo para conciliar» con S35',f[0]?.resultado==='Listo para conciliar'&&/S35/.test(f[0]?.obligacion||''),JSON.stringify(f[0]));
    if(await page.$eval('#modals [data-bh="lote"]',b=>b.disabled)){nota('12.6b','«Confirmar todas» inhabilitado: '+await page.$eval('#modals [data-bh="lote"]',b=>b.textContent.trim()));await q('[data-bh="confirmar"]').click();}else await q('[data-bh="lote"]').click();await S.espera(200);await h.inactivo();
    const ap=await srv.aplicadoObligacion(9,35);rev('12.7','Pago aplicado a la obligación S35',Number(ap.t)===1500,JSON.stringify(ap));}
  });
  // ------------------------------------------------------------------------------------------------ 13. Resolver JORGE (cuenta no documentada) en un global con pagos
  await seccion('13 Resolver operación en un original con pagos (PROPUESTA no regresa a LEIDO)',async()=>{
   await elegirOriginal(/GLOBAL_S36\.pdf/);
   const f=await filas(),i=f.findIndex(x=>/JORGE/.test(x.titular));
   await q(`[data-bh="resolver"][data-i="${i}"]`).click();await page.waitForSelector('#modals [data-br-estado="LISTO"],#modals [data-br-estado="ERROR"]',{timeout:20000});
   const ctrls=await h.controles(D);nota('13.c','Controles del diálogo con pago compatible: '+JSON.stringify(ctrls.map(c=>c.texto||c.data)));
   const ops=await page.$$eval('#modals [data-br-fuente] option',os=>os.map(o=>({v:o.value,t:o.textContent.trim()})));const s36=ops.find(o=>/S36/.test(o.t));
   if(s36)await page.selectOption('#modals [data-br-fuente]',s36.v);
   await page.locator('#modals [data-br-identidad]').check();await page.locator('#modals [data-br-ref]').fill('EXP-RH-2026-001');
   await page.locator('#modals [data-br-guardar]').click();await S.espera(300);await h.inactivo();
   const est=(await srv.originales()).find(x=>x.nombre==='GLOBAL_S36.pdf')?.estado;
   rev('13.1','Guardar una revisión en un original con pagos no lo regresa a LEIDO',est!=='LEIDO',est);
   const g=(await filas())[i];nota('13.2','JORGE tras Resolver: '+JSON.stringify(g));
   await q('[data-bh="lote"]').click();await S.espera(200);await h.inactivo();
   const pj=await srv.pagosDe(11),ap=await srv.aplicadoObligacion(11,36);
   rev('13.3','JORGE: un solo pago, aplicado a su obligación tras cotejar identidad',pj.length===1&&Number(ap.t)===2200,JSON.stringify({pj,ap}));
  });
  // ------------------------------------------------------------------------------------------------ 14. Reprocesar / Revisar obligación
  await seccion('14 Reprocesar lectura y Revisar obligación y cheque',async()=>{
   await elegirOriginal(/GABRIELA_CUENTA_DE_GABRIEL/);
   await q('[data-bh="reprocesar"]').click();await S.espera(200);await h.inactivo();
   const lec=await h.texto('[data-bh-lectura]');rev('14.1','«Reprocesar lectura» conserva la lectura anterior con su revisión',/1 lectura\(s\) anterior\(es\) conservada/.test(lec||''),(lec||'').slice(0,200));
   await elegirOriginal(/ANA_04DIC/);
   await q('[data-bh="reprocesar"]').click();await S.espera(200);await h.inactivo();
   rev('14.2','«Reprocesar» en un original registrado se rechaza con motivo',/ya tiene operaciones registradas/.test(await h.mensaje()||''),await h.mensaje());
   const p0=srv.cuenta('control_importacion_bancaria','PREVISUALIZAR');await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(150);await h.inactivo();
   rev('14.3','«Revisar obligación y cheque» vuelve a calcular la vista previa',srv.cuenta('control_importacion_bancaria','PREVISUALIZAR')>p0);
  });
  // ------------------------------------------------------------------------------------------------ 15. anteriores / archivado sin lectura
  await seccion('15 Recuperar originales del flujo anterior y archivo sin lectura',async()=>{
   pdfs.paula=await S.individual({beneficiario:'PAULA IBARRA CANO',cuenta:'5200000000001717',importe:1250,folio:'0000000801'});
   const ruta='conciliador/'+S.OB+'/anterior_paula.pdf';await srv.guardarObjeto(ruta,pdfs.paula);
   await srv.sql(`insert into public.archivos_conciliacion_nomina(id,obra_id,etapa,nombre,sha256,ruta,tamano,mime,estado,revision,created_at) values(gen_random_uuid(),$1,2,'PAULA_FLUJO_ANTERIOR.pdf',$2,$3,1000,'application/pdf','LEIDO',1,now())`,[S.OB,srv.sha(pdfs.paula),ruta]);
   // Archivo archivado cuya lectura se interrumpió (ARCHIVADO, sin propuesta).
   pdfs.osc2=await S.individual({beneficiario:'OSCAR MENDEZ RIOS',cuenta:'5200000000001616',importe:1350,folio:'0000000802'});
   const sha=srv.sha(pdfs.osc2),r2='bancos-historicos/'+S.OB+'/'+sha+'.pdf';await srv.guardarObjeto(r2,pdfs.osc2);
   await srv.sql(`insert into public.control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,estado,propuesta,revision,created_at) values(gen_random_uuid(),$1,'PLATINUM',$2,'OSCAR_INTERRUMPIDO.pdf',$3,$4,1000,'application/pdf','ARCHIVADO','{}',2,now()-interval '1 hour')`,
    [S.OB,{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,concepto:'TODOS'},sha,r2]);
   await q('[data-bh="contexto"]').click();await S.espera(150);await h.inactivo();
   const ant=await page.$$eval('#modals [data-bh-anterior] option',os=>os.map(o=>o.textContent.trim())).catch(()=>[]);
   rev('15.1','«Recuperar originales del flujo anterior» lista el original',ant.some(x=>/PAULA_FLUJO_ANTERIOR/.test(x)),JSON.stringify(ant));
   const v=await page.$$eval('#modals [data-bh-anterior] option',os=>os.find(o=>/PAULA/.test(o.textContent))?.value).catch(()=>null);
   if(v){await page.selectOption('#modals [data-bh-anterior]',v);await S.espera(150);await h.inactivo();}
   let f=await filas();rev('15.2','Recuperado: archivado, leído y con vista previa',f[0]?.titular==='PAULA IBARRA CANO'&&f[0]?.resultado==='Listo para conciliar',JSON.stringify(f[0]));
   if(await page.$eval('#modals [data-bh="lote"]',b=>b.disabled)){nota('15.2b','«Confirmar todas» inhabilitado: '+await page.$eval('#modals [data-bh="lote"]',b=>b.textContent.trim()));await q('[data-bh="confirmar"]').click();}else await q('[data-bh="lote"]').click();await S.espera(200);await h.inactivo();
   rev('15.3','Recuperado y registrado: pago aplicado',Number((await srv.aplicadoObligacion(17,36)).t)===1250);
   const opcs=await opciones(),oi=opcs.find(o=>/OSCAR_INTERRUMPIDO/.test(o.t));
   nota('15.4','Original ARCHIVADO sin lectura en «Continuar archivo archivado»: '+oi?.t+' · ¿en el panel de pendientes?: '+/OSCAR_INTERRUMPIDO/.test(await page.$eval('#modals [data-bh-pendientes]',e=>e.innerHTML).catch(()=>''))+'');
   await elegirOriginal(/OSCAR_INTERRUMPIDO/);
   // Premisa (2.ª vuelta, H6): elegir un original ARCHIVADO/ERROR sin lectura lo lee solo.
   f=await filas();rev('15.5','Elegir un original sin lectura lo lee automáticamente (sin pulsar «Reintentar lectura»)',f[0]?.titular==='OSCAR MENDEZ RIOS'&&await q('[data-bh="reanudar"]').count()===0,JSON.stringify(f[0]));
   rev('15.6','Tras la lectura automática hay vista previa (pie habilitado)',!!f[0]?.resultado&&!/PENDIENTE DE VISTA PREVIA/.test(f[0].resultado)&&!(await page.$eval('#modals [data-bh="confirmar"]',b=>b.disabled)),JSON.stringify(f[0]));
   // Lectura automática que falla (PDF archivado dañado): error visible con reintento, sin dejar la interfaz bloqueada.
   const malo=Buffer.from('%PDF-1.4\nno es un pdf\n%%EOF'),shaM=srv.sha(malo),rM='bancos-historicos/'+S.OB+'/'+shaM+'.pdf';await srv.guardarObjeto(rM,malo);
   await srv.sql(`insert into public.control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,estado,propuesta,revision,created_at) values(gen_random_uuid(),$1,'PLATINUM',$2,'ARCHIVADO_DANADO.pdf',$3,$4,40,'application/pdf','ARCHIVADO','{}',2,now()-interval '2 hours')`,
    [S.OB,{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,concepto:'TODOS'},shaM,rM]);
   await q('[data-bh="contexto"]').click();await S.espera(150);await h.inactivo();
   await elegirOriginal(/ARCHIVADO_DANADO/);const lecM=await h.texto('[data-bh-lectura]');const reM=await q('[data-bh="reanudar"]').count();
   rev('15.7','Lectura automática fallida: el error queda visible y se ofrece «Reintentar lectura del original»',/No se pudo leer el original/.test(lecM||'')&&reM===1,(lecM||'').slice(0,300));
   if(reM){await q('[data-bh="reanudar"]').click();await S.espera(200);await h.inactivo();}
   nota('15.8','Tras «Reintentar lectura» del dañado: '+await h.mensaje()+' · ocupado: '+await page.evaluate(()=>PLATINUM_IMPORTACION_BANCARIA.estaCapturando()));
  });
  // ------------------------------------------------------------------------------------------------ 16. pendientes con recarga a mitad
  await seccion('16 Registrar lo listo en originales pendientes (global largo, recarga)',async()=>{
   const largos=Array.from({length:60},(_,i)=>{const p=P(101+i);return {nombre:p.nombre,mask:p.cuenta.slice(-4),importe:1001+i,estado:'EXITOSA',fecha:'2026-11-27'};});
   pdfs.g35=await S.global({paginas:[largos.slice(0,15),largos.slice(15,30),largos.slice(30,45),largos.slice(45)],folio:'FEDCBA9876543210FEDCBA9876543210'});
   pdfs.ind35=await S.individual({beneficiario:P(160).nombre,cuenta:P(160).cuenta,importe:1060,fecha:'2026-11-27',folio:'0000000901'});
   await page.selectOption('#modals [data-bh-semana]','35');await S.espera(500);await h.inactivo();await aplicarSiFalta();
   const t0=Date.now();await h.elegirArchivos([{name:'GLOBAL_S35_LARGO.pdf',buffer:pdfs.g35},{name:'IND_S35_LOTE60.pdf',buffer:pdfs.ind35}]);
   nota('16.0','Carga de global de 60 + individual: '+(Date.now()-t0)+' ms · '+(await h.texto('[data-bh-subidos]')));
   const tr=srv.llamadas.filter(x=>x.accion==='PREVISUALIZAR'&&x.datos?.desde).map(x=>x.datos.hasta-x.datos.desde+1);nota('16.1','Tramos de vista previa: '+JSON.stringify(tr.slice(-8)));
   // Paginación del global (60 > 50)
   await elegirOriginal(/GLOBAL_S35_LARGO/);
   const pag=await page.locator('#modals [data-bh="pagina"]').count();rev('16.2','Paginación «Anterior/Siguiente» con más de 50 operaciones',pag===2);
   if(pag){await page.locator('#modals [data-bh="pagina"]',{hasText:'Siguiente'}).click();await S.espera(100);const f2=await filas();
    rev('16.3','«Siguiente» muestra las operaciones 51–60',f2.length===10,f2.length);await page.locator('#modals [data-bh="pagina"]',{hasText:'Anterior'}).click();await S.espera(100);rev('16.4','«Anterior» regresa a 1–50',(await filas()).length===50);}
   // Recarga de la página: la persona vuelve a abrir el modal y registra lo pendiente.
   await page.reload({waitUntil:'load'});await page.waitForFunction(()=>window.PLATINUM_IMPORTACION_BANCARIA&&typeof sb!=='undefined'&&sb,null,{timeout:30000});await h.sesion();await h.abrirImportador();
   const pend=await h.texto('[data-bh-pendientes]');nota('16.5','Panel de pendientes tras recargar: '+pend?.slice(0,600));
   rev('16.6','Los originales leídos aparecen con su avance real (0 de 60)',/GLOBAL_S35_LARGO\.pdf · Leído · 0 de 60 registradas/.test(await page.$eval('#modals [data-bh-pendientes]',e=>e.textContent).catch(()=>'')),pend?.slice(0,300));
   // Doble clic en «Registrar lo listo» y recarga a mitad del recorrido.
   srv.retraso({fn:'control_importacion_bancaria',accion:'CONFIRMAR',ms:700,veces:3});
   const c0=srv.cuenta('control_importacion_bancaria','CONFIRMAR'),d0=h.dialogos.length;
   await page.locator('#modals [data-bh="pendientes-lote"]').dblclick();
   await page.waitForFunction(c=>true,null).catch(()=>{});
   for(let i=0;i<100&&srv.cuenta('control_importacion_bancaria','CONFIRMAR')<c0+2;i++)await S.espera(100);
   const dlg=h.dialogos.slice(d0).filter(d=>/Se abrirán/.test(d.texto));nota('16.7','Diálogos de confirmación del recorrido tras doble clic: '+dlg.length+' · '+dlg.at(-1)?.texto.slice(0,300));
   await page.reload({waitUntil:'load'});srv.limpiar();
   await page.waitForFunction(()=>window.PLATINUM_IMPORTACION_BANCARIA&&typeof sb!=='undefined'&&sb,null,{timeout:30000});await h.sesion();await h.abrirImportador();
   const mitad=await srv.sql(`select count(*)::int n from public.pagos p join public.trabajadores w on w.id=p.trabajador_id where w.obra_id=$1 and w.no_trab between 101 and 160`,[S.OB]);
   nota('16.8','Pagos del lote de 60 registrados antes de la recarga: '+mitad[0].n);
   await page.locator('#modals [data-bh="pendientes-lote"]').click();await S.espera(300);await h.inactivo(400000);
   const fin=await srv.sql(`select count(*)::int n,count(distinct p.trabajador_id)::int t,(select count(*)::int from public.control_pago_aplicaciones x join public.control_obligaciones_pago o on o.id=x.obligacion_id where o.semana=35 and o.obra_id=$1 and x.retirado_en is null) ap
    from public.pagos p join public.trabajadores w on w.id=p.trabajador_id where w.obra_id=$1 and w.no_trab between 101 and 160`,[S.OB]);
   rev('16.9','Tras recargar y repetir: 60 personas con un solo pago (la individual de la persona 160 reutiliza el del global) y 60 aplicaciones (+HUGO)',fin[0].t===60&&fin[0].n===60&&fin[0].ap===61,JSON.stringify(fin[0]));
   nota('16.10b','Detalle del recorrido: '+await page.$eval('#modals [data-bh-pendientes-estado]',e=>e.textContent.replace(/\s+/g,' ')).catch(()=>'(sin estado)'));
   nota('16.10','Mensaje: '+await h.mensaje()+' · estado: '+(await h.texto('[data-bh-pendientes-estado]'))?.slice(0,300));
   const c1=srv.cuenta('control_importacion_bancaria','CONFIRMAR');const hay=await page.locator('#modals [data-bh="pendientes-lote"]').count();
   if(hay){await page.locator('#modals [data-bh="pendientes-lote"]').click();await S.espera(300);await h.inactivo(400000);}
   const otra=await srv.sql(`select count(*)::int n from public.pagos p join public.trabajadores w on w.id=p.trabajador_id where w.obra_id=$1 and w.no_trab between 101 and 160`,[S.OB]);
   rev('16.11','Repetir «Registrar lo listo» no duplica',otra[0].n===60,'botón presente '+hay+' · CONFIRMAR nuevas '+(srv.cuenta('control_importacion_bancaria','CONFIRMAR')-c1));
   const o=(await opciones()).filter(x=>/S35|LOTE60/.test(x.t)).map(x=>x.t);nota('16.12','Etiquetas finales: '+JSON.stringify(o));
  });
  // ------------------------------------------------------------------------------------------------ 17. ficha
  await seccion('17 Ficha del trabajador (pago, evidencia, aplicación; reabrir)',async()=>{
   await page.locator('#modals [data-bh="cerrar"]').first().click();await S.espera(200);
   const ficha=async k=>{await page.evaluate(id=>PLATINUM_FICHA.abrir(id),S.wid(k));await page.waitForSelector('#ficha-personal',{timeout:10000});
    await page.locator('#ficha-personal [data-ficha-seccion="nomina"]').click();await page.waitForSelector('#fd-pagos',{timeout:15000});await S.espera(300);
    const r=await page.$$eval('#fd-pagos [data-ficha-pago]',ds=>ds.map(d=>d.innerText.replace(/\s+/g,' ').trim()));
    await page.locator('#ficha-personal button',{hasText:'Volver'}).first().click();await S.espera(150);return r;};
   const casos=[[1,1,/\$2,000\.00.*Conciliado · aplicado/],[2,1,/\$2,000\.00.*Conciliado/],[6,2,/Conciliado|Aplicación parcial/],[4,1,/RECHAZADO.*Rechazo registrado/],[12,1,/\$2,300\.00.*Conciliado/],[11,1,/Conciliado/],[7,1,/\$2,100\.00/],[160,1,/Conciliado/]];
   for(const [k,n,rx] of casos){const r=await ficha(k);rev('17.'+k,'Ficha de '+P(k).nombre+': '+n+' pago(s) con aplicación visible',r.length===n&&r.every(x=>rx.test(x)||/Conciliado|Rechazo|Aplicación parcial|vinculación/.test(x))&&rx.test(r.join(' ')),JSON.stringify(r));}
   const r2=await ficha(1);rev('17.re','Cerrar y volver a abrir la ficha conserva el pago',r2.length===1&&/Conciliado/.test(r2[0]),JSON.stringify(r2));
   await page.reload({waitUntil:'load'});await page.waitForFunction(()=>window.PLATINUM_FICHA&&typeof sb!=='undefined'&&sb,null,{timeout:30000});await h.sesion();
   const r3=await ficha(2);rev('17.rl','Tras recargar la página, la ficha sigue mostrando el pago aplicado',r3.length===1&&/Conciliado/.test(r3[0]),JSON.stringify(r3));
  });
 }finally{
  const errores=h.errores.slice(0,10);if(errores.length)rev('Z','Sin errores de página',false,JSON.stringify(errores));
  const pas=res.filter(r=>r.ok===true).length,fal=res.filter(r=>r.ok===false).length;
  console.log(`\nREVISOR banco e2e (${REF}${MIGRAR?'':' · sin migración'}): ${pas} PASS · ${fal} FAIL · ${res.filter(r=>r.ok===null).length} notas · RPC no simuladas: ${JSON.stringify([...new Set(srv.otras)])}`);
  if(SALIDA)fs.writeFileSync(SALIDA,JSON.stringify({ref:REF,migracion:MIGRAR,resultados:res,dialogos:h.dialogos,llamadas:srv.llamadas.map(x=>({fn:x.fn,a:x.accion,e:x.error?.message||null,f:x.falla||null}))},null,1));
  await h.cerrar();await base.db.close();
  process.exitCode=fal?1:0;
 }
})().catch(e=>{console.error(e);process.exit(2);});
