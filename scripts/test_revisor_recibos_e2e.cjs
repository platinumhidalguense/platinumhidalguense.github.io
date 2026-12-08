// REVISOR independiente (08/12/2026): recorrido por la interfaz REAL del archivo de recibos PDF/XML por periodo en Chromium,
// contra PGlite con la copia privada de control_recibo_libre + migración 20261208100000 (ver test_revisor_recibos_soporte.cjs).
// Datos sintéticos; sin red. Cada escenario usa una base y un navegador nuevos. No se detiene en el primer fallo: imprime
// PASS/FAIL por comprobación y un resumen por requisito (R1–R7, R9). Uso:
//   NODE_PATH=$PWD/scripts/node_modules node scripts/test_revisor_recibos_e2e.cjs [S1 S2 …]
'use strict';
const R=require('./test_revisor_recibos_soporte.cjs');
if(!R.disponible()){console.log('ALCANCE PÚBLICO revisor recibos e2e: faltan la migración privada 20261208100000 o la copia privada de control_recibo_libre.');process.exit(0);}
if(!R.cargarPlaywright()){console.log('ALCANCE PÚBLICO revisor recibos e2e: Playwright no disponible.');process.exit(0);}
const resultados=[];
const chk=(req,cond,msg,detalle)=>{resultados.push({req,ok:!!cond,msg});console.log(`${cond?'PASS':'FAIL'} [${req}] ${msg}${!cond&&detalle!==undefined?'\n      → obtenido: '+(typeof detalle==='string'?detalle:JSON.stringify(detalle)).slice(0,900):''}`);};
const S36={desde:'2026-11-30',hasta:'2026-12-06',pago:'2026-12-05'};
const archivoXML=(i,extra={})=>{const t=R.trabajador(i);return {name:`${R.EMISOR}_NOM_NOMINA7158_${String(i).padStart(2,'0')}.XML`,buffer:R.xmlNomina({rfc:t.rfc,curp:t.curp,uuid:R.uuidDe(i),folio:String(i),...S36,...extra})};};
const lote12=()=>Array.from({length:12},(_,k)=>archivoXML(k+1));
const num=(t,rx)=>{const m=String(t||'').match(rx);return m?Number(m[1]):null;};
function estadoActual(t){return t&&{listos:num(t,/(\d+) listos/),registrados:num(t,/(\d+) registrados/),lectura:num(t,/(\d+) pendientes de lectura/),discrepancias:num(t,/(\d+) con discrepancias/),error:num(t,/(\d+) con error/),duplicados:num(t,/(\d+) duplicados/)};}
function porFilas(filas){const c={listos:0,registrados:0,lectura:0,discrepancias:0,error:0,otros:0};
 for(const f of filas){const e=f.etiqueta||'';if(/^Registrado|^Timbrado verificado|^Vínculo/.test(e))c.registrados++;else if(/listos para confirmar/.test(e)&&f.incluir)c.listos++;else if(/^Lectura pendiente|^Lectura o vínculo pendiente|^Recibiendo/.test(e))c.lectura++;else if(/^Revisión pendiente/.test(e))c.discrepancias++;else if(/^No se completó/.test(e))c.error++;else c.otros++;}return c;}
async function escenario(nombre,fn){
 console.log('\n=== '+nombre);const base=await R.crearBase(),s=R.crearServidor(base),h=await R.iniciar({servidor:s});
 try{await fn({s,h,base});}catch(e){chk(nombre.split(' ')[0],false,'El escenario terminó con excepción',e.stack||e.message);}
 finally{if(h.errores.length)console.log('   errores de página:',h.errores);await h.cerrar();await base.db.close().catch(()=>{});}
}
const categorias=h=>h.page.evaluate(()=>Object.fromEntries(['LECTURA','DISCREPANCIA','ERROR','DUPLICADO'].map(k=>[k,document.querySelector(`#modals [data-rl-cat="${k}"]`)?.textContent.replace(/\s+/g,' ').trim()||null]).concat([['estado',document.querySelector('#modals [data-rl-estado-actual]')?.textContent.trim()||null]])));
const lecturasConError=s=>s.llamadas.filter(x=>x.accion==='LECTURA'&&x.lectura_error);

const ESCENARIOS={
 // R1 + R2: el lote de la captura (S37 elegido, 12 XML de S36), 57014 en LECTURA para dos archivos (una y dos veces).
 S1:['R1/R2 lote de la captura con 57014 transitorio',async({s,h})=>{
  s.falla({accion:'LECTURA',nombre:/_03\.XML$/,veces:1});s.falla({accion:'LECTURA',nombre:/_07\.XML$/,veces:2});
  await h.abrir({anio:2026,semana:37,periodicidad:'SEMANAL'});await h.subir(lote12());
  const filas=await h.filas(),srv=await s.filas(),esperas=await h.page.evaluate(()=>window.__rv.esperas.length);
  chk('R1',srv.length===12&&srv.every(f=>f.semana==='36'&&f.trabajador_id&&f.resultado==='VALIDO'),'Los 12 originales quedan en S36 con identidad (servidor)',srv.map(f=>[f.nombre,f.semana,f.resultado,f.motivo]));
  chk('R1',lecturasConError(s).length===0,'Ningún LECTURA con {error} enviado',lecturasConError(s));
  chk('R1',esperas===3&&s.llamadas.filter(x=>x.accion==='LECTURA').length===15,'3 reintentos con espera (1 + 2) y 15 LECTURA en total',{esperas,lecturas:s.llamadas.filter(x=>x.accion==='LECTURA').length});
  chk('R1',filas.length===12&&filas.every(f=>!/Identidad por revisar/.test(f.trabajador)),'Ninguna fila dice «Identidad por revisar»',filas.map(f=>f.trabajador));
  chk('R1',filas.every(f=>/listos para confirmar/.test(f.etiqueta)),'Las 12 filas: «Identidad y periodo listos para confirmar»',filas.map(f=>f.etiqueta));
  chk('F3',filas.every(f=>/Ubicado automáticamente por sus fechas en S36 \(2026-11-30 al 2026-12-06\)/.test(f.ubicado||'')),'F3: cada fila indica «Ubicado automáticamente por sus fechas en S36 (2026-11-30 al 2026-12-06)»',filas.map(f=>f.ubicado));
  chk('R1',filas.every(f=>!f.mover),'Sin botón «Mover al periodo de sus fechas» para originales que el servidor ya ubicó en S36',filas.filter(f=>f.mover).length+' de 12 filas muestran «Mover al periodo de sus fechas» y el aviso «no están en este periodo»; ejemplo: '+filas[0].resultado);
  const ea0=estadoActual(await h.texto('[data-rl-estado-actual]'));
  chk('R2',ea0&&ea0.listos===12&&ea0.registrados===0&&ea0.lectura===0&&ea0.discrepancias===0,'«Estado actual del periodo» antes del lote: 12 listos',await h.texto('[data-rl-estado-actual]'));
  await h.clic('[data-rl="lote"]');
  const lote=await h.texto('[data-rl-lote-estado]'),eaT=await h.texto('[data-rl-estado-actual]'),ea=estadoActual(eaT),f2=await h.filas(),c=porFilas(f2);
  chk('R2',/Último lote de confirmación:\s*12 de 12 incluidos · Confirmados 12 · ya existentes 0 · fallidos 0 · pendientes 0/.test(lote||''),'«Último lote de confirmación: 12 de 12 · Confirmados 12 · fallidos 0 · pendientes 0»',lote);
  chk('R2',ea&&ea.listos===0&&ea.registrados===12&&ea.lectura===0&&ea.discrepancias===0&&ea.error===0&&ea.duplicados===0,'«Estado actual del periodo»: 0 listos · 12 registrados · 0 en las demás',eaT);
  chk('R2',ea&&c.registrados===ea.registrados&&c.listos===ea.listos&&c.lectura===ea.lectura&&c.discrepancias===ea.discrepancias&&c.error===ea.error,'Las filas en pantalla coinciden con «Estado actual del periodo»',{filas:c,estado:ea});
  const docs=await s.documentos();
  chk('R1',docs.length===12&&docs.every(d=>d.semana==='S36'),'12 registros documentales en S36',docs.map(d=>d.semana));
  chk('R2',!/Identidad por revisar/.test(f2.map(f=>f.trabajador).join('|')),'Tras el lote ninguna fila dice «Identidad por revisar»',f2.map(f=>f.trabajador));
  // La persona recarga S37 y después abre S36 (donde el servidor dejó los 12).
  await h.clic('[data-rl="contexto"]');const r37=await h.filas();
  await h.page.fill('#modals [data-rl-semana]','36');await h.page.dispatchEvent('#modals [data-rl-semana]','change');await h.clic('[data-rl="contexto"]');const r36=await h.filas();
  console.log('   tras el lote: S37 recargado →',r37.length===1&&/No hay originales/.test(r37[0].original)?'sin originales':r37.length+' filas','· S36 →',r36.length,'filas,',porFilas(r36).registrados,'registradas');
  chk('R2',porFilas(r36).registrados===12,'En S36 aparecen los 12 registrados que reportó el lote',{s37:r37.length,s36:porFilas(r36)});
 }],
 // Extra R1: botón «Mover al periodo» sobre un original que el servidor ya reubicó.
 S1b:['R1 «Mover al periodo» tras la detección automática',async({s,h})=>{
  await h.abrir();await h.subir([archivoXML(1)]);
  const f=(await h.filas())[0];
  if(f.mover){await h.clic('[data-rl="reubicar"]');const m=await h.mensaje(),srv=await s.filas();
   chk('R1',!/ya está en el periodo|pertenece a otro contexto/i.test(m),'Pulsar «Mover al periodo de sus fechas» (visible) no termina en error',m+' · servidor: '+srv.map(x=>x.semana+'/'+x.resultado).join(','));}
  else chk('R1',true,'Sin botón «Mover» para el original ya ubicado');
 }],
 // Extra R1: respuesta de LECTURA perdida DESPUÉS de confirmar (504/red): el servidor ya movió el original a S36.
 S1c:['R1 respuesta de LECTURA perdida tras confirmar (504)',async({s,h})=>{
  s.falla({accion:'LECTURA',nombre:/_04\.XML$/,veces:1,tipo:'despues',error:{code:'',message:'Gateway Timeout'}});
  s.falla({accion:'LECTURA',nombre:/_05\.XML$/,veces:1,tipo:'despues',error:{code:'',message:'TypeError: Failed to fetch'}});
  await h.abrir();await h.subir([archivoXML(4),archivoXML(5),archivoXML(6)]);
  const filas=await h.filas(),srv=await s.filas();
  const l4=s.llamadas.filter(x=>/_04/.test(x.nombre||'')&&x.accion==='LECTURA').map(x=>(x.falla||'')+' '+(x.error?.message||x.estado)+' sem='+x.semana);
  chk('R1',filas.every(f=>/listos para confirmar/.test(f.etiqueta)),'Tras una respuesta perdida (504 / red) el reintento deja el original listo con identidad',filas.map(f=>f.original.split(' ')[0]+' → '+f.etiqueta+' · '+f.resultado.slice(0,160)).join(' | ')+' · LECTURA _04: '+l4.join(' ; '));
  chk('R1',lecturasConError(s).length===0,'Sin LECTURA {error} tras la respuesta perdida',lecturasConError(s).map(x=>x.nombre+': '+x.lectura_error+' → '+(x.error?.message||x.estado)));
  chk('R1',srv.every(f=>f.semana==='36'&&f.resultado==='VALIDO'),'Servidor: los tres en S36 y válidos',srv.map(f=>[f.nombre,f.semana,f.resultado]));
  await h.clic('[data-rl="lote"]');const docs=await s.documentos();
  chk('R1',docs.length===3&&docs.every(d=>d.semana==='S36'),'F2: la confirmación global posterior registra los 3 en S36',{docs:docs.map(d=>d.semana),lote:await h.texto('[data-rl-lote-estado]')});
 }],
 // R1 persistente + reapertura del periodo.
 S2:['R1/R2 57014 persistente y reapertura del periodo',async({s,h})=>{
  s.falla({accion:'LECTURA',nombre:/_(03|07)\.XML$/,veces:99});
  await h.abrir();await h.subir(lote12());
  let filas=await h.filas();const pend=filas.filter(f=>/_(03|07)\.XML/.test(f.original));
  chk('R1',pend.length===2&&pend.every(f=>f.etiqueta==='Lectura pendiente'&&/Lectura interrumpida por el servidor/.test(f.resultado)),'Falla persistente: las 2 filas quedan «Lectura pendiente» con motivo claro',pend.map(f=>f.etiqueta+' · '+f.resultado));
  chk('F4',pend.every(f=>!/Identidad por revisar/.test(f.trabajador)&&/^Lectura pendiente/.test(f.trabajador)),'F4: las filas con lectura interrumpida dicen «Lectura pendiente» (no «Identidad por revisar»)',pend.map(f=>f.trabajador));
  chk('R1',pend.every(f=>!f.mover),'Sin «Mover al periodo» en las interrumpidas',pend.map(f=>f.mover));
  chk('F3',pend.every(f=>!f.mover&&!f.ubicado&&!/no están en este periodo/.test(f.resultado)),'F3 residual: las filas interrumpidas no ofrecen «Mover» ni muestran «Ubicado…»/«no están en este periodo»',pend.map(f=>[f.mover,f.ubicado,f.resultado.slice(0,160)]));
  if(pend[0]?.mover){const i=filas.indexOf(pend[0]);await h.page.locator('#modals [data-rl-lista] tbody tr').nth(i).locator('[data-rl="reubicar"]').click();await new Promise(r=>setTimeout(r,150));await h.inactivo();
   const m=await h.mensaje();chk('R1',!/Primero lee las fechas/i.test(m),'Pulsar «Mover al periodo» en una fila interrumpida no termina en error',m);}
  chk('R1',lecturasConError(s).length===0,'Ningún LECTURA {error} con la falla persistente',lecturasConError(s).length);
  const cat=await h.texto('[data-rl-cat="LECTURA"]'),eaT=await h.texto('[data-rl-estado-actual]'),ea=estadoActual(eaT),c=porFilas(filas);
  chk('R2',/Pendientes de lectura: 2/.test(cat||'')&&ea?.lectura===2&&ea?.listos===10,'«Estado actual»: 10 listos · 2 pendientes de lectura',eaT+' · '+cat);
  chk('R2',ea&&c.listos===ea.listos&&c.lectura===ea.lectura,'Filas en pantalla = «Estado actual del periodo»',{filas:c,estado:ea});
  const boton=await h.texto('[data-rl="recuperar"]');
  chk('R1',/\(2\)/.test(boton||''),'Botón de recuperación con las 2 interrumpidas en la misma sesión',boton);
  // El servidor se recupera; la persona vuelve a cargar el periodo (o regresa otro día).
  s.limpiarFallas();const antes=s.llamadas.length;
  await h.clic('[data-rl="contexto"]');
  const nuevas=s.llamadas.slice(antes),lect=nuevas.filter(x=>x.accion==='LECTURA');filas=await h.filas();const srv=await s.filas();
  chk('F1',lect.length===2&&srv.every(f=>f.semana==='36'&&f.resultado==='VALIDO')&&nuevas.filter(x=>x.accion==='ABRIR').length===2&&!nuevas.some(x=>x.accion==='INICIAR'),'F1: al reabrir el periodo, la recuperación automática relee las 2 interrumpidas (ABRIR + LECTURA, sin INICIAR) y quedan en S36 con identidad',
   {llamadas_tras_reabrir:nuevas.map(x=>x.accion+':'+(x.nombre||'')),filas:filas.map(f=>f.original.split(' ')[0]+' → '+f.etiqueta+' · '+f.trabajador+' · '+f.resultado.slice(0,120)),servidor:srv.filter(f=>f.semana!=='36').map(f=>[f.nombre,f.semana,f.estado,f.resultado,f.motivo,f.acciones])});
  const eaR=await h.texto('[data-rl-estado-actual]');
  const eaRr=estadoActual(eaR),cR=porFilas(filas);
  chk('R2',eaRr&&eaRr.listos===cR.listos&&eaRr.lectura===cR.lectura&&eaRr.listos+eaRr.lectura+eaRr.discrepancias+eaRr.error===filas.length,'Tras reabrir, «Estado actual del periodo» visible y coherente con las filas',{eaR,cR,filas:filas.map(f=>f.etiqueta+' · '+f.trabajador)});
  chk('F3',filas.length===2&&filas.every(f=>!f.mover&&/Ubicado automáticamente por sus fechas en S36/.test(f.ubicado||'')),'F3: tras la recuperación las 2 filas muestran «Ubicado automáticamente… S36» y no «Mover»',filas.map(f=>[f.mover,f.ubicado]));
  const rec2=await h.texto('[data-rl-recuperacion]');chk('F1',/2 originales releídos/.test(rec2||''),'F1: el panel informa «2 originales releídos»',rec2);
  // Recorrido manual de salida: «Releer original».
  if(filas.length&&lect.length===0){await h.clic('[data-rl="releer"]');const f3=await h.filas();console.log('   (manual) tras «Releer original» en la primera:',f3.map(f=>f.etiqueta).join(' | '));}
 }],
 // R1 persistente; el servidor se recupera y la persona pulsa «Confirmar todos» en la misma sesión.
 S2b:['R1/R2 falla persistente y confirmación global en la misma sesión',async({s,h})=>{
  s.falla({accion:'LECTURA',nombre:/_(03|07)\.XML$/,veces:99});
  await h.abrir();await h.subir(lote12());s.limpiarFallas();
  await h.clic('[data-rl="lote"]');
  const lote=await h.texto('[data-rl-lote-estado]'),eaT=await h.texto('[data-rl-estado-actual]'),ea=estadoActual(eaT),docs=await s.documentos(),c=porFilas(await h.filas());
  chk('R1',docs.length===12&&docs.every(d=>d.semana==='S36'),'La confirmación global recupera primero las 2 interrumpidas y registra las 12 en S36',{docs:docs.length,lote});
  chk('R2',/12 de 12 incluidos · Confirmados 12 · ya existentes 0 · fallidos 0 · pendientes 0/.test(lote||'')&&ea?.registrados===12&&ea?.listos===0,'Contadores del lote y del estado actual coherentes (12/12)',lote+' || '+eaT);
  chk('R2',ea&&c.registrados===ea.registrados&&c.lectura===ea.lectura,'Filas en pantalla = «Estado actual»',{filas:c,estado:ea});
  const rec=await h.texto('[data-rl-recuperacion]');
  chk('R2',!rec||/2 originales releídos/.test(rec),'El panel de recuperación informa 2 releídos',rec);
 }],
 // R3: «Reintentar solo fallidos».
 S3:['R3 reintentar solo fallidos',async({s,h})=>{
  await h.abrir();await h.subir(lote12());
  s.falla({accion:'REGISTRAR',nombre:/_02\.XML$/,veces:3,error:{code:'',message:'TypeError: Failed to fetch'}});
  s.falla({accion:'REGISTRAR',nombre:/_05\.XML$/,veces:3,error:{code:'',message:'Service Unavailable'}});
  s.falla({accion:'REGISTRAR',nombre:/_09\.XML$/,veces:1,tipo:'despues',error:{code:'',message:'Gateway Timeout'}});
  await h.clic('[data-rl="lote"]');
  let lote=await h.texto('[data-rl-lote-estado]');const filas=await h.filas(),f9=filas.find(f=>/_09/.test(f.original));
  chk('R3',/Confirmados 10 · ya existentes 0 · fallidos 2 · pendientes 0/.test(lote||''),'Primer lote: 10 confirmados (incluida la respuesta recuperada) y 2 fallidos',lote);
  chk('R3',/Respuesta recuperada del servidor/.test(f9?.lote||''),'La respuesta perdida tras confirmar se informa como «Respuesta recuperada del servidor»',f9?.lote);
  const ea1T=await h.texto('[data-rl-estado-actual]'),ea1=estadoActual(ea1T),c1=porFilas(await h.filas());
  chk('R2',ea1?.registrados===10&&ea1?.listos===2&&c1.registrados===10&&c1.listos===2,'Tras el lote con 2 fallidos: «Estado actual» 10 registrados · 2 listos, igual que las filas',{ea1T,c1});
  const regAntes=s.llamadas.filter(x=>x.accion==='REGISTRAR').length;
  await h.clic('[data-rl="reintentar-fallidos"]');
  const nuevos=s.llamadas.filter(x=>x.accion==='REGISTRAR').slice(regAntes).map(x=>x.nombre.slice(-7));lote=await h.texto('[data-rl-lote-estado]');
  chk('R3',nuevos.length===2&&nuevos.every(n=>/_(02|05)\.XML/.test(n)),'El reintento sólo envía REGISTRAR de las 2 fallidas',nuevos);
  chk('R3',/Confirmados 12 · ya existentes 0 · fallidos 0 · pendientes 0/.test(lote||''),'Tras el reintento: Confirmados 12, fallidos 0',lote);
  const docs=await s.documentos(),srv=await s.filas();
  chk('R3',docs.length===12&&new Set(docs.map(d=>d.hash)).size===12&&new Set(srv.map(f=>f.documento_id)).size===12,'12 documentos, uno por original, sin duplicados',{docs:docs.length});
  const eaT=await h.texto('[data-rl-estado-actual]'),ea=estadoActual(eaT),c=porFilas(await h.filas());
  chk('R2',ea?.registrados===12&&c.registrados===12,'Estado actual tras el reintento: 12 registrados',eaT);
 }],
 // R4: histórico de producción (datos sólo con el error transitorio) al abrir el periodo.
 S4:['R4 históricos con error transitorio guardado',async({s,h})=>{
  const ids=[];
  for(const i of [11,12]){const a=archivoXML(i);ids.push(await s.sembrarArchivado({nombre:a.name,bytes:a.buffer,datos:{error:'canceling statement due to statement timeout',resultado:{estado:'REVISAR',motivo:'Neto pendiente de lectura'}},contexto:{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:37,desde:'2026-12-07',hasta:'2026-12-13'}}));}
  const subidasAntes=s.subidas;
  await h.abrir();
  const acc=s.llamadas.map(x=>x.accion),srv=await s.filas(),filas=await h.filas(),rec=await h.texto('[data-rl-recuperacion]');
  chk('R4',!acc.includes('INICIAR')&&s.subidas===subidasAntes&&acc.filter(a=>a==='ABRIR').length===2&&s.descargas===2,'Relee desde el original archivado: ABRIR + descarga, sin INICIAR ni nueva subida',{acc,subidas:s.subidas-subidasAntes,descargas:s.descargas});
  chk('R4',srv.every(f=>f.semana==='36'&&f.trabajador_id&&f.resultado==='VALIDO'&&!f.error),'Ambos quedan en S36 con identidad y sin el error guardado',srv.map(f=>[f.nombre,f.semana,f.resultado,f.error]));
  chk('R4',filas.length===2&&filas.every(f=>/PERSONA FICTICIA/.test(f.trabajador)&&/listos para confirmar/.test(f.etiqueta)),'En pantalla: identidad y «listos para confirmar»',filas.map(f=>f.trabajador+' · '+f.etiqueta));
  chk('R4',/2 originales releídos/.test(rec||''),'El panel informa «2 originales releídos»',rec);
  chk('R4',lecturasConError(s).length===0,'Sin LECTURA {error}',lecturasConError(s).length);
  chk('F3',filas.every(f=>!f.mover&&/Ubicado automáticamente por sus fechas en S36/.test(f.ubicado||'')),'F3: sin «Mover» y con «Ubicado automáticamente… S36» tras la relectura automática',filas.map(f=>[f.mover,f.ubicado]));
 }],
 // R5: errores no transitorios no se reintentan; el resto continúa.
 S5:['R5 errores no transitorios',async({s,h})=>{
  const t4=R.trabajador(4),t5=R.trabajador(5);
  const malos=[{name:'ilegible.xml',buffer:Buffer.from('<?xml version="1.0"?><nota>sin nómina</nota>')},
   {name:'otro_emisor.xml',buffer:R.xmlNomina({emisor:R.OTRO_EMISOR,rfc:R.trabajador(3).rfc,curp:R.trabajador(3).curp,uuid:R.uuidDe(33),...S36})},
   {name:'ambiguo.xml',buffer:R.xmlNomina({rfc:'PRUA900101Z99',curp:'PRUA900101HHGZZZ91',uuid:R.uuidDe(34),...S36})},
   {name:'contradictorio.xml',buffer:R.xmlNomina({rfc:t4.rfc,curp:t5.curp,uuid:R.uuidDe(35),...S36})},
   {name:'nota.txt',buffer:Buffer.from('texto')}];
  s.falla({accion:'LECTURA',nombre:/_08\.XML$/,veces:1});s.falla({accion:'INICIAR',nombre:/_09\.XML$/,veces:99});
  await h.abrir({anio:2026,semana:36,periodicidad:'SEMANAL'});await h.subir([...malos,archivoXML(6),archivoXML(8),archivoXML(9)]);
  const filas=await h.filas(),fila=n=>filas.find(f=>f.original.startsWith(n)),esperas=await h.page.evaluate(()=>window.__rv.esperas.length);
  chk('R5',esperas===3,'Sólo las fallas transitorias (57014) se reintentan: 1 espera en LECTURA _08 + 2 en INICIAR _09',esperas);
  const f9=fila(R.EMISOR+'_NOM_NOMINA7158_09');console.log('   INICIAR persistente (_09):',f9&&f9.etiqueta+' · '+f9.resultado.slice(0,200));
  chk('R5',/listos para confirmar/.test(fila(R.EMISOR+'_NOM_NOMINA7158_06').etiqueta)&&/listos para confirmar/.test(fila(R.EMISOR+'_NOM_NOMINA7158_08').etiqueta),'El resto del lote continúa y queda listo');
  for(const [n,rx] of [['ilegible.xml',/no válido/i],['otro_emisor.xml',/emisor/i],['ambiguo.xml',/ambigua/i],['contradictorio.xml',/contradictoria/i]])
   chk('R5',fila(n)&&fila(n).etiqueta==='Revisión pendiente'&&rx.test(fila(n).resultado),`${n}: «Revisión pendiente» con su motivo`,fila(n)&&fila(n).etiqueta+' · '+fila(n).resultado);
  chk('R5',/No se completó/.test(fila('nota.txt')?.etiqueta||'')&&/PDF\/XML/.test(fila('nota.txt')?.resultado||''),'nota.txt: «No se completó» con su motivo',fila('nota.txt'));
  const cats=await categorias(h);
  chk('F5',/Con error: 2/.test(cats.ERROR||'')&&/nota\.txt/.test(cats.ERROR||'')&&/NOMINA7158_09\.XML · El servidor no respondió al iniciar .*Vuelve a seleccionar este archivo/.test(cats.ERROR||''),'F5: nota.txt y el XML con INICIAR sin respuesta cuentan en «Con error»; el motivo pide volver a seleccionarlo',cats);
  chk('F5',!cats.LECTURA,'F5: no quedan en «Pendientes de lectura»',cats.LECTURA);
  const eaS=estadoActual(cats.estado),cS=porFilas(filas);
  chk('R2',eaS&&eaS.error===2&&cS.error===2&&eaS.discrepancias===cS.discrepancias&&eaS.listos===cS.listos,'«Estado actual» coincide con las filas (2 con error)',{estado:cats.estado,filas:cS});
  const le=lecturasConError(s).map(x=>x.nombre);
  chk('R5',le.length===1&&le[0]==='ilegible.xml','Sólo el XML ilegible (error real del lector) guarda LECTURA {error}',le);
  await h.clic('[data-rl="lote"]');const lote=await h.texto('[data-rl-lote-estado]');
  chk('R5',/2 de 2 incluidos · Confirmados 2/.test(lote||''),'La confirmación global registra los 2 válidos y omite los demás',lote);
 }],
 // R6: duplicados.
 S6:['R6 duplicados (misma huella; PDF+XML del mismo UUID)',async({s,h})=>{
  await h.abrir({anio:2026,semana:36,periodicidad:'SEMANAL'});
  const a=archivoXML(1);await h.subir([a]);await h.subir([{name:'copia_de_'+a.name,buffer:a.buffer}]);
  let srv=await s.filas(),filas=await h.filas();
  chk('R6',srv.length===1,'Volver a cargar el mismo original (misma huella) no crea otra fila en el servidor',srv.length);
  console.log('   tras re-cargar el mismo original:',JSON.stringify(await categorias(h)));
  chk('F7',filas.length===1,'F7: en pantalla el mismo original aparece una sola vez',filas.map(f=>f.original.split(' ')[0]+' · '+f.etiqueta+' · '+f.resultado.slice(0,80)));
  const t2=R.trabajador(2),pdf=await R.pdfNomina({rfc:t2.rfc,curp:t2.curp,uuid:R.uuidDe(2)});
  await h.subir([archivoXML(2),{name:R.EMISOR+'_NOM_NOMINA7158_02.pdf',buffer:pdf}]);
  filas=await h.filas();const fpdf=filas.find(f=>/\.pdf/.test(f.original));
  console.log('   PDF leído:',fpdf&&fpdf.etiqueta+' · '+fpdf.trabajador+' · '+fpdf.neto+' · '+fpdf.resultado.slice(0,200));
  const resumen=await h.page.evaluate(()=>document.querySelector('#modals [data-rl-lote] .fhint')?.textContent);
  await h.clic('[data-rl="lote"]');
  const dlg=h.dialogos.at(-1)||'',docs=await s.documentos();srv=await s.filas();
  console.log('   orden lote:',s.llamadas.filter(x=>['REGISTRAR','ABRIR'].includes(x.accion)).map(x=>x.accion+':'+x.nombre.slice(-7)+':'+(x.estado||x.error?.message)).join(' '),'· revisión:',JSON.stringify(s.revision));
  console.log('   documentos:',JSON.stringify(await s.sql('select categoria,nombre_archivo,cfdi_uuid,nomina_tipo,cfdi_total,periodo_inicio,periodo_fin from public.documentos order by nombre_archivo')));
  console.log('   archivos _02:',JSON.stringify(await s.sql("select formato,uuid_fiscal,datos->>'concepto' c,datos->>'neto' n,datos->>'desde' d,trabajador_id from platinum_internal.archivo_recibo_periodo where datos->>'nombre' like '%_02.%'")));
  const cfdi=docs.filter(d=>d.cfdi_uuid===R.uuidDe(2));
  chk('R6',/\(\d+ CFDI/.test(dlg)&&(!/\.pdf/.test(fpdf?.original||'')||!/listos/.test(fpdf?.etiqueta||'')||/original\(es\) listos \(2 CFDI/.test(dlg)),'Resumen: PDF y XML del mismo UUID cuentan un solo CFDI',dlg.split('\n')[0]+' · '+resumen);
  chk('R6',cfdi.length<=1,'Un solo CFDI_NOMINA por UUID',docs.map(d=>[d.categoria,d.cfdi_uuid,d.nombre_archivo]));
  const x2=srv.find(f=>/_02\.XML$/.test(f.nombre)),p2=srv.find(f=>/_02\.pdf$/.test(f.nombre));
  const de2=docs.filter(d=>/_02\./.test(d.nombre_archivo));
  chk('R6',p2?.documento_id&&x2?.documento_id&&de2.length===2&&de2.filter(d=>d.categoria==='CFDI_NOMINA'&&d.cfdi_uuid===R.uuidDe(2)).length===1&&de2.filter(d=>d.categoria==='RECIBO_NOMINA'&&!d.cfdi_uuid).length===1,
   'PDF y XML del mismo UUID: un CFDI_NOMINA (XML) y el PDF en su apartado RECIBO_NOMINA sin UUID (un solo importe fiscal)',de2.map(d=>[d.categoria,d.cfdi_uuid,d.nombre_archivo]));
  // Re-cargar en S36 el original ya registrado: una sola fila, registrada.
  const regAntes=porFilas(await h.filas()).registrados;await h.subir([a]);const fr=await h.filas();
  chk('F7',fr.filter(f=>/NOMINA7158_01/.test(f.original)).length===1&&porFilas(fr).registrados===regAntes,'F7: re-cargar el original ya registrado no agrega fila ni cambia los registrados',fr.map(f=>f.original.split(' ')[0]+' · '+f.etiqueta));
  // El mismo original cargado después en otro periodo (S37) cuando ya vive en S36.
  await h.page.fill('#modals [data-rl-semana]','37');await h.page.dispatchEvent('#modals [data-rl-semana]','change');await h.clic('[data-rl="contexto"]');
  await h.subir([a]);filas=await h.filas();const otra=await s.filas();
  const cats=await categorias(h);
  console.log('   re-carga en S37:',filas.map(f=>f.etiqueta+' · '+f.resultado.slice(0,160)),cats);
  chk('R6',otra.length===srv.length,'Re-cargar en S37 el original ya archivado en S36 no lo duplica',otra.length);
  chk('R6',!/copia|NOMINA7158_01/.test(cats.LECTURA||''),'Ese rechazo («ya está archivado en otro periodo») no se clasifica como «Pendientes de lectura»',cats);
 }],
 // R7: XML sin timbre con neto 0 (incapacidad).
 S7:['R7 XML sin timbre neto 0',async({s,h})=>{
  const t=R.trabajador(10);
  await h.abrir({anio:2026,semana:36,periodicidad:'SEMANAL'});
  await h.subir([{name:'incapacidad_10.xml',buffer:R.xmlNomina({rfc:t.rfc,curp:t.curp,neto:'0.00',timbre:false,...S36})}]);
  let f=(await h.filas())[0];
  chk('R7',f&&f.sinTimbre&&/listos para confirmar/.test(f.etiqueta),'Se acepta como constancia sin efecto fiscal (neto 0, sin timbre) y queda lista',f);
  const rev=s.revision.length;await h.clic('[data-rl="confirmar"]');
  f=(await h.filas())[0];const docs=await s.documentos();
  chk('R7',docs.length===1&&docs[0].subtipo==='XML SIN TIMBRE · NETO 0'&&!docs[0].cfdi_uuid,'Registro documental «XML SIN TIMBRE · NETO 0» sin UUID',docs);
  chk('R7',s.revision.length===rev&&!f.verificar,'No se intenta verificar timbrado ni se ofrece «Verificar timbrado»',{revision:s.revision.slice(rev),f});
  await h.clic('[data-rl="contexto"]');
  chk('R7',(await h.page.evaluate(()=>document.querySelector('#modals [data-rl-recuperacion]')?.textContent||''))==='', 'Al reabrir, la constancia no entra en recuperación');
 }],
 // R9: cierre de sesión / cambio de periodo durante un reintento.
 S9:['R9 sesión y periodo cambian durante un reintento',async({s,h})=>{
  // a) Cambio de sesión durante la espera de un reintento de LECTURA.
  s.falla({accion:'LECTURA',nombre:/_01\.XML$/,veces:1});
  await h.abrir();
  await h.page.evaluate(()=>{window.__rvPuerta=()=>new Promise(r=>{window.__rvSoltar=r;});});
  await h.page.setInputFiles('#modals [data-rl-files]',[1,2,3].map(i=>{const a=archivoXML(i);return {name:a.name,mimeType:'application/xml',buffer:Buffer.from(a.buffer)};}));
  await h.page.waitForFunction(()=>window.__rv.esperas.length===1&&window.__rvSoltar,null,{timeout:20000});
  const deshab=await h.page.evaluate(()=>[...document.querySelectorAll('#modals [data-rl-contexto] select,#modals [data-rl-contexto] input,#modals [data-rl="cerrar"],#modals [data-rl="contexto"]')].every(x=>x.disabled));
  chk('R9',deshab,'Durante el reintento el selector de empresa/centro/periodo y «Cerrar» están deshabilitados');
  const n0=s.llamadas.length;
  await h.page.evaluate(()=>{USER={id:'99999999-0000-4000-8000-000000000999',email:'otra@example.test'};window.__rvSoltar();});
  await new Promise(r=>setTimeout(r,1500));
  const tras=s.llamadas.slice(n0).map(x=>x.accion+':'+(x.nombre||''));
  chk('R9',tras.length===0,'Con otra sesión no se envía ninguna llamada más (ni LECTURA del reintento ni los archivos restantes)',tras);
  const srv=await s.filas();
  chk('R9',srv.length===1&&!srv[0].trabajador_id,'Servidor: sólo el original ya iniciado, sin lectura de la sesión anterior; los restantes no se escribieron',srv.map(f=>[f.nombre,f.semana,f.resultado]));
 }],
 S9b:['R9 cerrar el modal y abrir otro periodo durante un reintento',async({s,h})=>{
  s.falla({accion:'LECTURA',nombre:/_01\.XML$/,veces:1});
  await h.abrir();
  await h.page.evaluate(()=>{window.__rvPuerta=()=>new Promise(r=>{window.__rvSoltar=r;});});
  await h.page.setInputFiles('#modals [data-rl-files]',[1,2,3].map(i=>{const a=archivoXML(i);return {name:a.name,mimeType:'application/xml',buffer:Buffer.from(a.buffer)};}));
  await h.page.waitForFunction(()=>window.__rv.esperas.length===1&&window.__rvSoltar,null,{timeout:20000});
  // La persona hace clic fuera del modal (overlay) y abre el archivo de S35.
  await h.page.mouse.click(5,5);await new Promise(r=>setTimeout(r,200));
  const cerrado=await h.page.evaluate(()=>!document.querySelector('#modals [data-rl-files]'));
  await h.page.evaluate(()=>window.PLATINUM_ARCHIVO_LIBRE.abrir({anio:2026,semana:35,periodicidad:'SEMANAL'}));
  const toasts=await h.page.evaluate(()=>window.__rv.toasts.slice());
  const n0=s.llamadas.length;await h.page.evaluate(()=>{window.__rvPuerta=null;window.__rvSoltar();});await new Promise(r=>setTimeout(r,1500));
  const tras=s.llamadas.slice(n0).map(x=>x.accion+':'+(x.nombre||'')+':S'+x.semana);
  console.log('   modal cerrado con clic fuera:',cerrado,'· avisos:',toasts,'· llamadas tras soltar:',tras);
  chk('R9',tras.every(t=>!/LECTURA|INICIAR|RECIBIDO/.test(t)),'Tras cerrar el modal, el reintento no escribe ni continúa con los archivos restantes',tras);
  await h.page.evaluate(()=>window.PLATINUM_ARCHIVO_LIBRE.abrir({anio:2026,semana:35,periodicidad:'SEMANAL'}));await h.page.waitForSelector('[data-rl-files]');await h.inactivo();
  const filas=await h.filas(),srv=await s.filas();
  chk('R9',filas.length===1&&/No hay originales/.test(filas[0].original),'El periodo S35 abre vacío (sin mezclar originales de S37/S36)',filas.map(f=>f.original));
  chk('R9',!s.llamadas.some(x=>x.accion!=='CONTEXTO'&&String(x.semana)==='35')&&srv.every(f=>f.semana!=='35'),'Nada se escribió en S35',srv.map(f=>[f.nombre,f.semana]));
 }],
 S9c:['R9 sesión cambia durante el reintento de REGISTRAR en el lote',async({s,h})=>{
  await h.abrir();await h.subir([1,2,3,4,5,6].map(i=>archivoXML(i)));
  s.falla({accion:'REGISTRAR',nombre:/_01\.XML$/,veces:1,error:{code:'57014',message:'canceling statement due to statement timeout'}});
  await h.page.evaluate(()=>{window.__rvPuerta=()=>new Promise(r=>{window.__rvSoltar=r;});});
  await h.page.locator('#modals [data-rl="lote"]').click();
  await h.page.waitForFunction(()=>window.__rv.esperas.length>=1&&window.__rvSoltar,null,{timeout:20000});
  await new Promise(r=>setTimeout(r,300));
  const t0=s.llamadas.length;
  await h.page.evaluate(()=>{USER={id:'99999999-0000-4000-8000-000000000999',email:'otra@example.test'};window.__rvPuerta=null;window.__rvSoltar();});
  await new Promise(r=>setTimeout(r,1500));
  const tras=s.llamadas.slice(t0).map(x=>x.accion+':'+(x.nombre||'').slice(-7));
  console.log('   llamadas tras cambiar la sesión:',tras);
  chk('F8',!tras.some(t=>/^REGISTRAR/.test(t)),'F8: tras cambiar la sesión durante la espera, el lote no reenvía REGISTRAR',tras);
  chk('F8',tras.length===0,'F8: tras cambiar la sesión no sale ninguna otra llamada (p. ej. ABRIR de comprobación)',tras);
 }],
 S9e:['R9/F8 cerrar el modal durante el reintento de la recuperación automática',async({s,h})=>{
  for(const i of [11,12]){const a=archivoXML(i);await s.sembrarArchivado({nombre:a.name,bytes:a.buffer,datos:{error:'canceling statement due to statement timeout',resultado:{estado:'REVISAR',motivo:'Neto pendiente de lectura'}},contexto:{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:37,desde:'2026-12-07',hasta:'2026-12-13'}});}
  s.falla({accion:'ABRIR',nombre:/_11\.XML$/,veces:1});
  await h.page.evaluate(()=>{window.__rvPuerta=()=>new Promise(r=>{window.__rvSoltar=r;});});
  await h.page.evaluate(([ids])=>{document.getElementById('scr-login').classList.add('hide');USER={id:ids.U,email:'revisor@example.test'};OBRAS=[{id:ids.O,nombre:'INFONAVIT (SINTÉTICO)',empresa_codigo:'PLATINUM'}];OBRA=OBRAS[0];
   window.PLATINUM_ESPERA_REINTENTO=i=>{window.__rv.esperas.push(i);return window.__rvPuerta?window.__rvPuerta(i):new Promise(r=>setTimeout(r,40));};
   window.PLATINUM_ARCHIVO_LIBRE.abrir({anio:2026,semana:37,periodicidad:'SEMANAL'});},[R.IDS]);
  await h.page.waitForFunction(()=>window.__rv.esperas.length===1&&window.__rvSoltar,null,{timeout:20000});
  await h.page.mouse.click(5,5);await new Promise(r=>setTimeout(r,200));
  const t0=s.llamadas.length;await h.page.evaluate(()=>{window.__rvPuerta=null;window.__rvSoltar();});await new Promise(r=>setTimeout(r,1500));
  const tras=s.llamadas.slice(t0).map(x=>x.accion+':'+(x.nombre||'').slice(-7));
  chk('F8',tras.length===0,'F8: cerrar el modal durante la espera de la recuperación detiene el reintento y los archivos siguientes',tras);
 }],
 S4b:['F1 regresión: originales nunca leídos, fila huérfana y original faltante',async({s,h})=>{
  const S37c={empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:37,desde:'2026-12-07',hasta:'2026-12-13'};
  const a=archivoXML(13),b=archivoXML(14);
  await s.sembrarArchivado({nombre:a.name,bytes:a.buffer,datos:{motivo:'Original archivado; lectura pendiente'},contexto:S37c});
  await s.sembrarArchivado({nombre:b.name,bytes:b.buffer,datos:{motivo:'Original archivado; lectura pendiente'},contexto:S37c});
  for(const [k,v] of s.almacen)if(k.includes(require('crypto').createHash('sha256').update(b.buffer).digest('hex')))s.almacen.delete(k);
  await s.sql(`insert into platinum_internal.archivo_recibo_periodo(obra_id,actor_id,ruta,huella,formato,datos,contexto,estado) values($1,$2,'recibos-periodo/libre/x/huerfano.xml',$3,'XML',$4,$5,'RECIBIENDO')`,[R.IDS.O,R.IDS.U,'f'.repeat(64),{nombre:'huerfano.xml',tamano:10,formato:'XML'},S37c]);
  await h.abrir();
  const srv=await s.filas(),filas=await h.filas(),rec=await h.texto('[data-rl-recuperacion]');
  console.log('   filas:',filas.map(f=>f.original.split(' ')[0]+' → '+f.etiqueta+' · '+f.trabajador.slice(0,40)+' · '+f.resultado.slice(0,90)),'\n   recuperación:',rec);
  chk('F1',srv.find(f=>/_13\.XML$/.test(f.nombre))?.semana==='36'&&srv.find(f=>/_13\.XML$/.test(f.nombre))?.resultado==='VALIDO','F1: el original nunca leído se relee automáticamente y queda en S36',srv.map(f=>[f.nombre,f.semana,f.estado,f.resultado]));
  chk('F1',/Sin resolver: 1/.test(rec||'')||/1 sin resolver/.test(rec||''),'F1: el original faltante en el almacenamiento queda «sin resolver» con su motivo, sin detener a los demás',rec);
  const n=s.llamadas.length;await h.clic('[data-rl="contexto"]');const otra=s.llamadas.slice(n).map(x=>x.accion+':'+(x.nombre||'').slice(-7));
  console.log('   segunda apertura:',otra);
  chk('F1',!otra.some(x=>/huerfano/.test(x)),'La fila huérfana (RECIBIENDO sin original) no entra a la relectura',otra);
 }],
 S5b:['F6 periodo sólo con discrepancias',async({s,h})=>{
  await h.abrir({anio:2026,semana:36,periodicidad:'SEMANAL'});
  await h.subir([{name:'ilegible.xml',buffer:Buffer.from('<?xml version="1.0"?><nota/>')},{name:'otro_emisor.xml',buffer:R.xmlNomina({emisor:R.OTRO_EMISOR,rfc:R.trabajador(3).rfc,curp:R.trabajador(3).curp,uuid:R.uuidDe(33),...S36})}]);
  const cats=await categorias(h);
  chk('F6',/0 listos · 0 registrados · 0 pendientes de lectura · 2 con discrepancias · 0 con error · 0 duplicados/.test(cats.estado||'')&&/Con discrepancias: 2/.test(cats.DISCREPANCIA||''),'F6: sin elegibles ni lote se muestran «Estado actual del periodo» y las categorías',cats);
  await h.clic('[data-rl="contexto"]');const c2=await categorias(h);
  chk('F6',/2 con discrepancias/.test(c2.estado||''),'F6: también al reabrir el periodo',c2.estado);
 }],
 S8r:['R8/F2 cliente: error no transitorio sobre una lectura conservada',async({s,h})=>{
  await h.abrir();await h.subir([archivoXML(1)]);
  const antes=(await s.filas())[0];
  await h.page.evaluate(()=>{window.__DP=window.DOMParser;window.DOMParser=class{parseFromString(){throw Error('Lector XML no disponible (simulado)');}};});
  await h.clic('[data-rl="releer"]');
  await h.page.evaluate(()=>{window.DOMParser=window.__DP;});
  const f=(await h.filas())[0],desp=(await s.filas())[0],le=lecturasConError(s);
  console.log('   fila tras la relectura fallida:',f.etiqueta,'·',f.trabajador.slice(0,40),'·',f.resultado.slice(0,200));
  chk('R8',le.length===1&&desp.resultado==='VALIDO'&&desp.semana==='36'&&desp.acciones.at(-1)==='LECTURA_FALLIDA'&&desp.trabajador_id===antes.trabajador_id,'Servidor: LECTURA {error} real conserva la lectura y audita LECTURA_FALLIDA',{le:le.map(x=>x.lectura_error),desp});
  chk('R8',/listos para confirmar/.test(f.etiqueta)&&/PERSONA FICTICIA 01/.test(f.trabajador)&&/se conserva la lectura guardada/.test(f.resultado),'Cliente: aplica lectura_conservada (sigue lista, con identidad) y muestra el aviso',f);
  chk('F3',!f.mover,'Sin «Mover» tras la relectura fallida',f);
 }],
 S9d:['R9 cerrar el modal durante el reintento de INICIAR',async({s,h})=>{
  s.falla({accion:'INICIAR',nombre:/_01\.XML$/,veces:1});
  await h.abrir();
  await h.page.evaluate(()=>{window.__rvPuerta=()=>new Promise(r=>{window.__rvSoltar=r;});});
  await h.page.setInputFiles('#modals [data-rl-files]',[1,2].map(i=>{const a=archivoXML(i);return {name:a.name,mimeType:'application/xml',buffer:Buffer.from(a.buffer)};}));
  await h.page.waitForFunction(()=>window.__rv.esperas.length===1&&window.__rvSoltar,null,{timeout:20000});
  await h.page.mouse.click(5,5);await new Promise(r=>setTimeout(r,200));
  const n0=s.llamadas.length;await h.page.evaluate(()=>{window.__rvPuerta=null;window.__rvSoltar();});await new Promise(r=>setTimeout(r,1500));
  const tras=s.llamadas.slice(n0).map(x=>x.accion+':'+(x.nombre||'').slice(-7));const srv=await s.filas();
  chk('F8',tras.length===0,'F8: tras cerrar el modal durante la espera, el reintento de INICIAR no se envía',{tras,servidor:srv.map(f=>[f.nombre,f.semana,f.estado])});
 }]
};
(async()=>{
 const pedidos=process.argv.slice(2).length?process.argv.slice(2):Object.keys(ESCENARIOS);
 for(const k of pedidos){const [n,fn]=ESCENARIOS[k];await escenario(k+' '+n,fn);}
 const por={};for(const r of resultados){(por[r.req]??={ok:0,fail:0});por[r.req][r.ok?'ok':'fail']++;}
 console.log('\nResumen por requisito:',JSON.stringify(por));
 const fallos=resultados.filter(r=>!r.ok);console.log(fallos.length?`FAIL revisor recibos e2e: ${fallos.length} de ${resultados.length} comprobaciones fallaron.`:`PASS revisor recibos e2e: ${resultados.length} comprobaciones.`);
 process.exitCode=fallos.length?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
