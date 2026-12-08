// REVISOR independiente (08/12/2026, 3.ª vuelta) · pasada exploratoria del flujo de comprobantes bancarios:
//  X1 «Varios periodos» con un global real de varias personas con nómina semanal (importes por semana, pago dentro de S35,
//     pago tardío dentro de S36, lunes siguiente sin obligación, obligaciones sólo en semanas anteriores y obligación única
//     de otra semana).
//  X2 Re-marcar casillas y confirmar por el pie (más de 8 filas: vista previa completa; pocas: una por una) y por el lote.
//  X3 Cambio de sesión a mitad del lote: «Cerrar» disponible, repintado con «Lote detenido» al volver y reanudación sin duplicar.
//  X4 «Registrar lo listo» con recarga de la página a mitad (dos veces, en momentos distintos) y repetición.
//  X5 Ficha de las personas registradas.
// App real en Chromium + servidor bancario en PGlite (ver test_revisor_banco_soporte.cjs). Datos sintéticos.
'use strict';
const fs=require('node:fs');
const S=require('./test_revisor_banco_soporte.cjs');
if(!S.disponible()){console.log('ALCANCE PÚBLICO test_revisor_banco_exploratoria: faltan copias privadas o la migración 20261208150000.');process.exit(0);}
const REF=process.env.RV_REF||'actual',SALIDA=process.env.RV_SALIDA||null;
const res=[];let seccionActual='';
const rev=(id,control,ok,detalle)=>{res.push({id,seccion:seccionActual,control,ok:!!ok,detalle:detalle==null?null:String(detalle).slice(0,900)});console.log((ok?'PASS ':'FAIL ')+id+' · '+control+(ok||detalle==null?'':' · '+String(detalle).slice(0,420)));};
const nota=(id,texto)=>{res.push({id,seccion:seccionActual,control:'NOTA',ok:null,detalle:String(texto).slice(0,1200)});console.log('NOTA '+id+' · '+String(texto).slice(0,420));};
async function seccion(nombre,fn){seccionActual=nombre;console.log('\n== '+nombre);try{await fn();}catch(e){rev(nombre,'la sección terminó sin excepción',false,e.stack?.split('\n').slice(0,3).join(' | ')||e.message);}}
const P=S.persona;
(async()=>{
 const base=await S.crearBase({migracion:true});const srv=S.crearServidor(base);const h=await S.iniciar({servidor:srv});const page=h.page,q=h.q;
 const filas=()=>page.$$eval('#modals [data-bh-lectura] tbody tr',trs=>trs.map(tr=>{const td=[...tr.querySelectorAll('td')];return {titular:td[1]?.querySelector('b')?.textContent.trim(),
  resultado:td[5]?.querySelector('strong')?.textContent.trim()||null,obligacion:(td[4]?.innerText||'').replace(/\s+/g,' ').trim().slice(0,70)};}));
 const opciones=()=>page.$$eval('#modals [data-bh-archivo] option',os=>os.map(o=>({v:o.value,t:o.textContent.trim()})));
 const elegir=async rx=>{const o=(await opciones()).find(x=>rx.test(x.t));if(!o)throw Error('No aparece: '+rx);await page.selectOption('#modals [data-bh-archivo]',o.v);await S.espera(150);await h.inactivo();};
 const lote=()=>page.$eval('#modals [data-bh="lote"]',b=>({t:b.textContent.trim(),d:b.disabled})).catch(()=>null);
 const reabrir=async()=>{await page.reload({waitUntil:'load'});await page.waitForFunction(()=>window.PLATINUM_IMPORTACION_BANCARIA&&typeof sb!=='undefined'&&sb,null,{timeout:30000});await h.sesion();await h.abrirImportador();};
 const ap=async(k,s)=>Number((await srv.aplicadoObligacion(k,s)).t);
 const pagosRango=(a,b)=>srv.sql(`select count(*)::int n,count(distinct p.trabajador_id)::int t from public.pagos p join public.trabajadores w on w.id=p.trabajador_id where w.obra_id=$1 and w.no_trab between $2 and $3`,[S.OB,a,b]).then(r=>r[0]);
 const R=(k,imp,fecha='2026-12-04',estado='EXITOSA')=>({nombre:P(k).nombre,mask:P(k).cuenta.slice(-4),importe:imp,estado,fecha});
 try{
  await h.cargar();await h.sesion();await h.abrirImportador();
  // ------------------------------------------------------------------------------------------------ X1
  await seccion('X1 «Varios periodos» con global de nómina semanal',async()=>{
   const sem=await page.$eval('#modals [data-bh-semana]',e=>e.value);rev('X1.0','Apertura desde el menú en «Varios periodos»',sem==='',sem);
   const g=await S.global({folio:'6666666666666666FFFFFFFFFFFFFFFF',paginas:[[R(20,1800),R(21,1600),R(22,2000,'2026-11-27'),R(23,1500)],[R(24,1400,'2026-12-07'),R(25,1300),R(26,1450),R(18,1800)]]});
   await h.elegirArchivos([{name:'GLOBAL_SEMANAL_VARIOS.pdf',buffer:g}]);
   const f=await filas(),por=Object.fromEntries(f.map(x=>[x.titular.split(' ')[0],x.resultado+' · '+x.obligacion]));
   nota('X1.1','Resultado por persona: '+JSON.stringify(por));
   const cat=await page.$$eval('#modals [data-bh-cat] li',l=>l.map(x=>x.textContent.trim()));nota('X1.2','Excluidas: '+JSON.stringify(cat)+' · '+JSON.stringify(await lote()));
   rev('X1.3','Nómina semanal: TOMAS y ULISES (04/12) listos en S36; VERONICA (27/11) lista en S35; RAUL (04/12) en S36',/^Listo.*S36/.test(por.TOMAS)&&/^Listo.*S36/.test(por.ULISES)&&/^Listo.*S35/.test(por.VERONICA)&&/^Listo.*S36/.test(por.RAUL),JSON.stringify(por));
   rev('X1.4','Lunes siguiente sin obligación (XIMENA 07/12) y sólo obligaciones anteriores (YOLANDA): no listos',!/^Listo/.test(por.XIMENA)&&!/^Listo/.test(por.YOLANDA),JSON.stringify({x:por.XIMENA,y:por.YOLANDA}));
   rev('X1.5','Pago tardío de S35 (WALTER 1,500 el 04/12; S36 = 1,700): no se aplica solo a S36',!/^Listo/.test(por.WALTER),por.WALTER);
   rev('X1.6','Obligación única de otra semana (ZOE: sólo S35; transferencia del 04/12, S36): no se vincula sola a S35',!/^Listo/.test(por.ZOE),por.ZOE);
   if(!(await lote()).d)await h.clic('[data-bh="lote"]');
   const r={tomas:await ap(20,36),ulises:await ap(21,36),veronica:await ap(22,35),raul:await ap(18,36),walter35:await ap(23,35),walter36:await ap(23,36),ximena:(await srv.pagosDe(24)).length,yolanda:(await srv.pagosDe(25)).length,zoe35:await ap(26,35)};
   rev('X1.7','«Confirmar todas» aplica a la semana correcta y nada más',r.tomas===1800&&r.ulises===1600&&r.veronica===2000&&r.raul===1800&&r.walter36===0&&r.ximena===0&&r.yolanda===0,JSON.stringify(r));
   nota('X1.8','ZOE tras el lote: '+JSON.stringify(await srv.pagosDe(26)));
   // Pie con lo que queda marcado: misma regla (nada fuera de periodo se registra sin «Resolver»).
   const d0=h.dialogos.length;await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(150);await h.inactivo();await h.clic('[data-bh="confirmar"]');
   const r2={walter:await srv.pagosDe(23),ximena:await srv.pagosDe(24),yolanda:await srv.pagosDe(25)};
   nota('X1.9','Pie tras el lote: '+(h.dialogos.slice(d0).at(-1)?.texto||await h.mensaje()||'').replace(/\n/g,' / ').slice(0,500));
   rev('X1.10','El pie no registra a XIMENA ni a YOLANDA; WALTER, si se registra, no se aplica a S36 sin decisión',r2.ximena.length===0&&r2.yolanda.length===0&&await ap(23,36)===0,JSON.stringify({walter:r2.walter.map(p=>({s:p.semana,a:p.aplicado,r:p.resoluciones})),ximena:r2.ximena.length,yolanda:r2.yolanda.length}));
  });
  // ------------------------------------------------------------------------------------------------ X2
  await seccion('X2 Re-marcar casillas y confirmar por el pie',async()=>{
   const g10=await S.global({folio:'7777777777777777AAAAAAAAAAAAAAAA',paginas:[Array.from({length:10},(_,i)=>R(101+i,1001+i,'2026-11-27'))]});
   await h.elegirArchivos([{name:'X2_DIEZ.pdf',buffer:g10}]);
   await q('[data-bh-todas]').click();await S.espera(150);await h.inactivo();
   await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(150);await h.inactivo();
   const p0=srv.cuenta('control_importacion_bancaria','PREVISUALIZAR');
   await q('[data-bh-todas]').click();await S.espera(150);await h.inactivo();
   nota('X2.0','Marcar 10 tras revisar: PREVISUALIZAR +'+(srv.cuenta('control_importacion_bancaria','PREVISUALIZAR')-p0)+' · '+JSON.stringify(await lote()));
   await h.clic('[data-bh="confirmar"]');
   rev('X2.1','Pie tras re-marcar 10 (vista previa completa): las 10 registradas',(await pagosRango(101,110)).n===10,JSON.stringify(await pagosRango(101,110))+' · '+await h.mensaje());
   const g3=await S.global({folio:'8888888888888888BBBBBBBBBBBBBBBB',paginas:[[R(111,1011,'2026-11-27'),R(112,1012,'2026-11-27'),R(113,1013,'2026-11-27')]]});
   await h.elegirArchivos([{name:'X2_TRES.pdf',buffer:g3}]);
   await h.clic('[data-bh-sel="1"]');await h.clic('[data-bh-sel="2"]');
   await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(150);await h.inactivo();
   await h.clic('[data-bh-sel="1"]');await h.clic('[data-bh-sel="2"]');
   await h.clic('[data-bh="confirmar"]');
   rev('X2.2','Pie tras re-marcar 2 filas una por una: las 3 registradas y aplicadas',(await pagosRango(111,113)).n===3&&await ap(111,35)===1011&&await ap(112,35)===1012&&await ap(113,35)===1013,JSON.stringify(await pagosRango(111,113))+' · '+await h.mensaje());
   const g4=await S.global({folio:'9999999999999999CCCCCCCCCCCCCCCC',paginas:[[R(114,1014,'2026-11-27'),R(115,1015,'2026-11-27')]]});
   await h.elegirArchivos([{name:'X2_LOTE.pdf',buffer:g4}]);
   await h.clic('[data-bh-sel="1"]');await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(150);await h.inactivo();await h.clic('[data-bh-sel="1"]');
   await h.clic('[data-bh="lote"]');
   rev('X2.3','«Confirmar todas» tras re-marcar: las 2 registradas sin fallidas',(await pagosRango(114,115)).n===2&&/fallidas 0/.test(await h.texto('[data-bh-lote-estado]')||''),await h.texto('[data-bh-lote-estado]'));
   // Desmarcar una fila ya lista y confirmar por el pie: no se registra la desmarcada.
   const g5=await S.global({folio:'AAAAAAAAAAAAAAAA1111111111111111',paginas:[[R(116,1016,'2026-11-27'),R(117,1017,'2026-11-27')]]});
   await h.elegirArchivos([{name:'X2_DESMARCADA.pdf',buffer:g5}]);await h.clic('[data-bh-sel="1"]');await h.clic('[data-bh="confirmar"]');
   rev('X2.4','Pie con una fila desmarcada: sólo se registra la marcada',(await srv.pagosDe(116)).length===1&&(await srv.pagosDe(117)).length===0,JSON.stringify({a:(await srv.pagosDe(116)).length,b:(await srv.pagosDe(117)).length}));
  });
  // ------------------------------------------------------------------------------------------------ X3
  await seccion('X3 Cambio de sesión a mitad del lote',async()=>{
   const g=await S.global({folio:'BBBBBBBBBBBBBBBB2222222222222222',paginas:[Array.from({length:15},(_,i)=>R(121+i,1021+i,'2026-11-27')),Array.from({length:15},(_,i)=>R(136+i,1036+i,'2026-11-27'))]});
   await h.elegirArchivos([{name:'X3_SESION.pdf',buffer:g}]);
   srv.retraso({fn:'control_importacion_bancaria',accion:'CONFIRMAR',ms:900,veces:3});const c0=srv.cuenta('control_importacion_bancaria','CONFIRMAR');
   await q('[data-bh="lote"]').click();
   for(let i=0;i<300&&srv.cuenta('control_importacion_bancaria','CONFIRMAR')<=c0;i++)await S.espera(20);
   await page.evaluate(()=>{window.__rvUsuario=USER;USER={id:'00000000-0000-0000-0000-0000000000cc',email:'otra@example.test'};});
   await S.espera(2500);
   const cerrar=await page.$$eval('#modals [data-bh="cerrar"]',bs=>bs.map(b=>b.disabled));const tr=srv.cuenta('control_importacion_bancaria','CONFIRMAR')-c0;
   rev('X3.1','Con otra sesión: no se envían más tramos y «Cerrar» queda disponible al terminar',tr===1&&cerrar.some(x=>!x),JSON.stringify({tramos:tr,cerrar_inhabilitado:cerrar}));
   await page.evaluate(()=>{USER=window.__rvUsuario;});await S.espera(800);
   const est=(await h.texto('[data-bh-lote-estado]'))||'',msg=await h.mensaje();
   rev('X3.2','Al volver la sesión original: repintado con «Lote detenido» y botones utilizables',/detenido/i.test(est+' '+msg)&&!(await lote())?.d,'estado: '+est.replace(/\s+/g,' ').slice(0,200)+' · mensaje: '+msg+' · lote '+JSON.stringify(await lote()));
   srv.limpiar();if(!(await lote())?.d)await h.clic('[data-bh="lote"]');
   const pr=await pagosRango(121,150);rev('X3.3','Reanudar en el mismo modal completa las 30 sin duplicar',pr.n===30&&pr.t===30,JSON.stringify(pr)+' · '+(await h.texto('[data-bh-lote-estado]'))?.replace(/\s+/g,' ').slice(0,200));
  });
  // ------------------------------------------------------------------------------------------------ X4
  await seccion('X4 «Registrar lo listo» con recarga a mitad (dos veces)',async()=>{
   const g=await S.global({folio:'CCCCCCCCCCCCCCCC3333333333333333',paginas:[Array.from({length:10},(_,i)=>R(151+i,1051+i,'2026-11-27'))]});
   const i1=await S.individual({beneficiario:P(19).nombre,cuenta:P(19).cuenta,importe:1900,fecha:'2026-12-04',folio:'0000019002'});
   const i2=await S.individual({beneficiario:P(17).nombre,cuenta:P(17).cuenta,importe:1250,fecha:'2026-12-04',folio:'0000017002'});
   const g2=await S.global({folio:'DDDDDDDDDDDDDDDD4444444444444444',paginas:[Array.from({length:25},(_,i)=>{const p=P(1+(i%17));return {nombre:p.nombre+' X'+i,mask:'99'+String(i).padStart(2,'0'),importe:100+i,estado:'EXITOSA',fecha:'2026-12-04'};})]});
   await h.elegirArchivos([{name:'X4_GLOBAL10.pdf',buffer:g},{name:'X4_SARA.pdf',buffer:i1},{name:'X4_PAULA.pdf',buffer:i2},{name:'X4_DESCONOCIDOS.pdf',buffer:g2}]);
   const base0={g:await pagosRango(151,160),sara:(await srv.pagosDe(19)).length,paula:(await srv.pagosDe(17)).length};
   for(const [vez,espera] of [[1,1],[2,3]]){
    await reabrir();
    srv.retraso({fn:'control_importacion_bancaria',accion:'CONFIRMAR',ms:700,veces:2});
    const c0=srv.cuenta('control_importacion_bancaria','CONFIRMAR');
    if(!await q('[data-bh="pendientes-lote"]').count()){nota('X4.'+vez,'Sin botón de pendientes');continue;}
    await q('[data-bh="pendientes-lote"]').click();
    for(let i=0;i<400&&srv.cuenta('control_importacion_bancaria','CONFIRMAR')<c0+espera;i++)await S.espera(20);
    nota('X4.'+vez,'Recarga a mitad tras '+(srv.cuenta('control_importacion_bancaria','CONFIRMAR')-c0)+' CONFIRMAR · pagos lote '+JSON.stringify(await pagosRango(151,160)));
    srv.limpiar();
   }
   await reabrir();
   const panel=(await h.texto('[data-bh-pendientes]'))||'';nota('X4.3','Panel antes del recorrido final: '+panel.replace(/\s+/g,' ').slice(0,300));
   if(await q('[data-bh="pendientes-lote"]').count())await h.clic('[data-bh="pendientes-lote"]');
   const det=await page.$$eval('#modals [data-bh-pendiente-resultado]',l=>l.map(x=>x.textContent.replace(/\s+/g,' ').trim()));nota('X4.4','Detalle por original: '+JSON.stringify(det));
   const fin={g:await pagosRango(151,160),sara:await srv.pagosDe(19),paula:await srv.pagosDe(17)};
   rev('X4.5','Tras dos recargas a mitad y el recorrido final: las 10 del global, SARA y PAULA registradas una sola vez',fin.g.n===10&&fin.g.t===10&&fin.sara.length===1&&fin.paula.length===1&&await ap(19,36)===1900&&await ap(17,36)===1250,JSON.stringify({antes:base0,g:fin.g,sara:fin.sara.length,paula:fin.paula.length}));
   rev('X4.6','Ningún original queda «Sin vista previa» en el recorrido final',!det.some(x=>/Sin vista previa/.test(x)),JSON.stringify(det));
   const huer=await srv.sql(`select count(*)::int n from public.pagos where obra_id=$1 and trabajador_id is null`,[S.OB]);rev('X4.7','Las 25 operaciones sin persona identificada no generan pagos huérfanos',huer[0].n===0,JSON.stringify(huer[0]));
   const p1=await srv.sql(`select count(*)::int n from public.pagos where obra_id=$1`,[S.OB]);if(await q('[data-bh="pendientes-lote"]').count())await h.clic('[data-bh="pendientes-lote"]');
   const p2=await srv.sql(`select count(*)::int n from public.pagos where obra_id=$1`,[S.OB]);rev('X4.8','Repetir el recorrido no crea pagos',p1[0].n===p2[0].n,JSON.stringify({p1:p1[0],p2:p2[0]}));
   nota('X4.9','Panel final: '+((await h.texto('[data-bh-pendientes]'))||'').replace(/\s+/g,' ').slice(0,300));
  });
  // ------------------------------------------------------------------------------------------------ X5
  await seccion('X5 Ficha de las personas registradas',async()=>{
   await page.locator('#modals .m-head [data-bh="cerrar"]').click();await S.espera(150);
   const ficha=async k=>{await page.evaluate(id=>PLATINUM_FICHA.abrir(id),S.wid(k));await page.waitForSelector('#ficha-personal',{timeout:10000});
    await page.locator('#ficha-personal [data-ficha-seccion="nomina"]').click();await page.waitForSelector('#fd-pagos',{timeout:15000});await S.espera(300);
    const r=await page.$$eval('#fd-pagos [data-ficha-pago]',ds=>ds.map(d=>d.innerText.replace(/\s+/g,' ').trim()));
    await page.locator('#ficha-personal button',{hasText:'Volver'}).first().click();await S.espera(150);return r;};
   for(const [k,rx] of [[20,/S36 .*\$1,800\.00.*Conciliado/],[22,/S35 .*\$2,000\.00.*Conciliado/],[19,/S36 .*\$1,900\.00.*Conciliado/],[151,/S35 .*Conciliado/],[121,/S35 .*Conciliado/]]){
    const r=await ficha(k);rev('X5.'+k,'Ficha de '+P(k).nombre+': un pago aplicado en su semana',r.length===1&&rx.test(r[0]),JSON.stringify(r));}
   await page.reload({waitUntil:'load'});await page.waitForFunction(()=>window.PLATINUM_FICHA&&typeof sb!=='undefined'&&sb,null,{timeout:30000});await h.sesion();
   const r=await ficha(20);rev('X5.rl','Tras recargar, la ficha conserva el pago',r.length===1&&/Conciliado/.test(r[0]),JSON.stringify(r));
  });
 }finally{
  if(h.errores.length)rev('Z','Sin errores de página',false,JSON.stringify(h.errores.slice(0,8)));
  const pas=res.filter(r=>r.ok===true).length,fal=res.filter(r=>r.ok===false).length;
  console.log(`\nREVISOR banco exploratoria (${REF}): ${pas} PASS · ${fal} FAIL · ${res.filter(r=>r.ok===null).length} notas`);
  if(SALIDA)fs.writeFileSync(SALIDA,JSON.stringify({ref:REF,resultados:res,dialogos:h.dialogos},null,1));
  await h.cerrar();await base.db.close();process.exitCode=fal?1:0;
 }
})().catch(e=>{console.error(e);process.exit(2);});
