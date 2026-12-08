// REVISOR independiente (08/12/2026, 2.ª vuelta) · comprobantes bancarios: regresión del lote y del registro en varios originales.
//  L1 «Varios periodos» (apertura desde el menú) con nómina semanal real: obligación de la persona en S34, S35 y S36.
//  L2 Casillas que conservan la vista previa (H8): desmarcar → «Revisar obligación y cheque» → volver a marcar → confirmar
//     con el pie y con «Confirmar todas».
//  L3 Lote global: tramos de 20, doble clic, tiempo agotado que divide el tramo, cambio de sesión a mitad y reanudación.
//  L4 «Registrar lo listo en N originales» con originales mixtos (listos, rechazada, pendiente en el banco, periodo distinto,
//     sólo nombre, global mixto con persona desconocida y uno archivado sin lectura), recarga y repetición.
//  L5 Ficha del trabajador tras registrar (abrir, cerrar, reabrir y recargar).
//  L6 Cuenta sin escritura: elegir un original sin lectura no lee ni escribe; registrar inhabilitado.
// App real en Chromium + servidor bancario en PGlite (ver test_revisor_banco_soporte.cjs). Datos sintéticos.
'use strict';
const fs=require('node:fs');
const S=require('./test_revisor_banco_soporte.cjs');
if(!S.disponible()){console.log('ALCANCE PÚBLICO test_revisor_banco_lote: faltan copias privadas o la migración 20261208150000.');process.exit(0);}
const REF=process.env.RV_REF||'actual',MIGRAR=process.env.RV_MIG!=='0',SALIDA=process.env.RV_SALIDA||null;
const res=[];let seccionActual='';
const rev=(id,control,ok,detalle)=>{res.push({id,seccion:seccionActual,control,ok:!!ok,detalle:detalle==null?null:String(detalle).slice(0,800)});console.log((ok?'PASS ':'FAIL ')+id+' · '+control+(ok||detalle==null?'':' · '+String(detalle).slice(0,360)));};
const nota=(id,texto)=>{res.push({id,seccion:seccionActual,control:'NOTA',ok:null,detalle:String(texto).slice(0,900)});console.log('NOTA '+id+' · '+String(texto).slice(0,380));};
let antes=async()=>{};
async function seccion(nombre,fn){seccionActual=nombre;console.log('\n== '+nombre);try{await antes();await fn();}catch(e){rev(nombre,'la sección terminó sin excepción',false,e.stack?.split('\n').slice(0,3).join(' | ')||e.message);}}
const P=S.persona;
(async()=>{
 const base=await S.crearBase({migracion:MIGRAR});const srv=S.crearServidor(base);const h=await S.iniciar({servidor:srv});const page=h.page,q=h.q;
 const filas=()=>page.$$eval('#modals [data-bh-lectura] tbody tr',trs=>trs.map(tr=>{const td=[...tr.querySelectorAll('td')];return {titular:td[1]?.querySelector('b')?.textContent.trim(),
  etapa:tr.querySelector('[data-bh-etapa]')?.textContent.trim()||null,resultado:td[5]?.querySelector('strong')?.textContent.trim()||null,obligacion:(td[4]?.innerText||'').replace(/\s+/g,' ').trim()};}));
 const opciones=()=>page.$$eval('#modals [data-bh-archivo] option',os=>os.map(o=>({v:o.value,t:o.textContent.trim()})));
 const elegir=async rx=>{const o=(await opciones()).find(x=>rx.test(x.t));if(!o)throw Error('No aparece en «Continuar archivo archivado»: '+rx);await page.selectOption('#modals [data-bh-archivo]',o.v);await S.espera(150);await h.inactivo();};
 const lote=()=>page.$eval('#modals [data-bh="lote"]',b=>({t:b.textContent.trim(),d:b.disabled})).catch(()=>null);
 const categorias=()=>page.$$eval('#modals [data-bh-cat] li',l=>l.map(x=>x.textContent.trim()));
 const semana=async v=>{await page.selectOption('#modals [data-bh-semana]',v);await S.espera(500);await h.inactivo();
  if(await page.$eval('#modals [data-bh-files]',e=>e.disabled)&&/Pulsa Cargar contexto/.test(await h.mensaje()||''))await h.clic('[data-bh="contexto"]');};
 const reabrir=async(usuario=S.U)=>{await page.reload({waitUntil:'load'});await page.waitForFunction(()=>window.PLATINUM_IMPORTACION_BANCARIA&&typeof sb!=='undefined'&&sb,null,{timeout:30000});await h.sesion({usuario});await h.abrirImportador();};
 const pagosTodos=()=>srv.sql(`select count(*)::int n from public.pagos where obra_id=$1`,[S.OB]).then(r=>r[0].n);
 antes=async()=>{for(let i=0;i<3&&await page.locator('#modals .overlay').count()>1;i++){await page.evaluate(()=>closeModal2());await S.espera(100);}};
 try{
  await h.cargar();await h.sesion();await h.abrirImportador();
  // ------------------------------------------------------------------------------------------------ L1
  await seccion('L1 «Varios periodos» con nómina semanal real (obligaciones S34, S35 y S36)',async()=>{
   const sem=await page.$eval('#modals [data-bh-semana]',e=>({v:e.value,t:e.selectedOptions[0]?.textContent}));nota('L1.0','Semana al abrir desde el menú: '+JSON.stringify(sem));
   const raul=P(18),pdf=await S.individual({beneficiario:raul.nombre,cuenta:raul.cuenta,importe:1800,fecha:'2026-12-04',folio:'0000001801'});
   await h.elegirArchivos([{name:'RAUL_04DIC_VARIOS.pdf',buffer:pdf}]);
   let f=(await filas())[0],lt=await lote(),cat=await categorias();
   rev('L1.1','Transferencia del 04/12 de una persona con nómina cada semana, cargada con «Varios periodos»: «Listo para conciliar» con S36',f?.resultado==='Listo para conciliar'&&/S36/.test(f?.obligacion||''),JSON.stringify(f)+' · lote '+JSON.stringify(lt)+' · excluidas '+JSON.stringify(cat));
   if(lt&&!lt.d)await h.clic('[data-bh="lote"]');
   let pg=await srv.pagosDe(18);rev('L1.2','Ningún pago registrado en una semana distinta de S36',!pg.some(p=>p.semana!=='S36'),JSON.stringify(pg));
   // La persona usuaria elige S36 y vuelve a cargar el mismo PDF.
   await semana('36');await h.elegirArchivos([{name:'RAUL_04DIC_VARIOS.pdf',buffer:pdf}]);
   f=(await filas())[0];const ctx=(await srv.originales()).find(x=>x.nombre==='RAUL_04DIC_VARIOS.pdf');
   // Ronda 3: con la regla de calendario (20261208170000), L1.1 ya lo registró en S36; volver a cargarlo debe reconocerlo
   // como conciliado (sin «Resolver operación» ni un segundo pago). Si L1.1 no lo registró, debe quedar listo.
   rev('L1.3','Volver a cargar el mismo PDF: ya conciliado (o listo) sin «Resolver operación»',/^(Conciliado|Listo para conciliar)$/.test(f?.resultado||''),JSON.stringify(f)+' · semana guardada del original: '+ctx?.semana+' · '+await h.texto('[data-bh-subidos]'));
   if(!/^(Conciliado|Listo para conciliar)$/.test(f?.resultado||'')){
    await q('[data-bh="resolver"]').first().click();await page.waitForSelector('#modals [data-br-estado="LISTO"]',{timeout:20000});
    const ops=await page.$$eval('#modals [data-br-fuente] option',os=>os.map(o=>({v:o.value,t:o.textContent.trim()})));const s36=ops.find(o=>/S36/.test(o.t));
    nota('L1.3b','Obligaciones ofrecidas en «Resolver operación»: '+JSON.stringify(ops.map(o=>o.t)));
    if(s36){await page.selectOption('#modals [data-br-fuente]',s36.v);await page.locator('#modals [data-br-guardar]').click();await S.espera(300);await h.inactivo();}
    if(!(await lote())?.d)await h.clic('[data-bh="lote"]');}
   pg=await srv.pagosDe(18);const ap=await srv.aplicadoObligacion(18,36);
   rev('L1.4','RAUL termina con un pago aplicado a S36 (sin duplicados)',pg.length===1&&Number(ap.t)===1800,JSON.stringify({pg,ap}));
   // Control: la misma situación con la semana elegida desde el inicio.
   const sara=P(19),pdf2=await S.individual({beneficiario:sara.nombre,cuenta:sara.cuenta,importe:1900,fecha:'2026-12-04',folio:'0000001901'});
   await h.elegirArchivos([{name:'SARA_04DIC_S36.pdf',buffer:pdf2}]);f=(await filas())[0];
   rev('L1.5','Con Semana S36 elegida antes de cargar: «Listo para conciliar» S36',f?.resultado==='Listo para conciliar'&&/S36/.test(f?.obligacion||''),JSON.stringify(f));
   if(!(await lote())?.d)await h.clic('[data-bh="lote"]');
   rev('L1.6','SARA registrada y aplicada en S36',Number((await srv.aplicadoObligacion(19,36)).t)===1900,JSON.stringify(await srv.pagosDe(19)));
  });
  // ------------------------------------------------------------------------------------------------ L2
  await seccion('L2 Casillas con la vista previa conservada (H8): desmarcar, revisar, volver a marcar y confirmar',async()=>{
   const R=(k,imp)=>({nombre:P(k).nombre,mask:P(k).cuenta.slice(-4),importe:imp,estado:'EXITOSA'});
   const g2=await S.global({paginas:[[R(1,2000),R(3,2500)]],folio:'1111111111111111AAAAAAAAAAAAAAAA'});
   await h.elegirArchivos([{name:'L2_PIE.pdf',buffer:g2}]);
   await h.clic('[data-bh-sel="1"]');await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(150);await h.inactivo();await h.clic('[data-bh-sel="1"]');
   const lt=await lote();nota('L2.0','Tras desmarcar, revisar y volver a marcar: '+JSON.stringify(lt)+' · pie '+(await page.$eval('#modals [data-bh="confirmar"]',b=>b.disabled)?'inhabilitado':'habilitado'));
   const c0=srv.cuenta('control_importacion_bancaria','CONFIRMAR');
   await h.clic('[data-bh="confirmar"]');
   const pa=await srv.pagosDe(1),pc=await srv.pagosDe(3),msg=await h.mensaje();
   rev('L2.1','Pie «Confirmar importación y conciliación»: registra las dos operaciones marcadas',pa.length===1&&pc.length===1,'mensaje: '+msg+' · CONFIRMAR '+(srv.cuenta('control_importacion_bancaria','CONFIRMAR')-c0)+' · '+JSON.stringify(srv.llamadas.filter(x=>x.accion==='CONFIRMAR').slice(-2).map(x=>x.error?.message||'ok')));
   if(pa.length===0||pc.length===0){await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(150);await h.inactivo();await h.clic('[data-bh="confirmar"]');
    nota('L2.1b','Tras «Revisar obligación y cheque» y volver a confirmar: ANA '+(await srv.pagosDe(1)).length+' · CARLA '+(await srv.pagosDe(3)).length);}
   const g3=await S.global({paginas:[[R(2,2000),R(10,1900)]],folio:'2222222222222222BBBBBBBBBBBBBBBB'});
   await h.elegirArchivos([{name:'L2_LOTE.pdf',buffer:g3}]);
   await h.clic('[data-bh-sel="1"]');await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(150);await h.inactivo();await h.clic('[data-bh-sel="1"]');
   await h.clic('[data-bh="lote"]');
   const pb=await srv.pagosDe(2),pi=await srv.pagosDe(10),est=await h.texto('[data-bh-lote-estado]');
   rev('L2.2','«Confirmar todas» en la misma situación registra las dos sin fallidas',pb.length===1&&pi.length===1&&/fallidas 0/.test(est||''),(est||'')+' · '+await h.mensaje());
  });
  // ------------------------------------------------------------------------------------------------ L3
  await seccion('L3 Lote global: tramos, doble clic, tiempo agotado y cambio de sesión',async()=>{
   await semana('35');
   const fila=i=>{const p=P(101+i);return {nombre:p.nombre,mask:p.cuenta.slice(-4),importe:1001+i,estado:'EXITOSA',fecha:'2026-11-27'};};
   const ga=await S.global({paginas:[Array.from({length:15},(_,i)=>fila(i)),Array.from({length:15},(_,i)=>fila(15+i))],folio:'3333333333333333CCCCCCCCCCCCCCCC'});
   const gb=await S.global({paginas:[Array.from({length:15},(_,i)=>fila(30+i)),Array.from({length:15},(_,i)=>fila(45+i))],folio:'4444444444444444DDDDDDDDDDDDDDDD'});
   await h.elegirArchivos([{name:'LOTE_A.pdf',buffer:ga}]);
   nota('L3.0','Lote A: '+JSON.stringify(await lote()));
   srv.falla({fn:'control_importacion_bancaria',accion:'CONFIRMAR',tipo:'antes',error:{code:'57014',message:'canceling statement due to statement timeout'}});
   const n0=srv.llamadas.length,d0=h.dialogos.length;
   await page.locator('#modals [data-bh="lote"]').dblclick();await S.espera(300);await h.inactivo(300000);
   const tramos=srv.llamadas.slice(n0).filter(x=>x.accion==='CONFIRMAR').map(x=>(x.datos?.confirmaciones||[]).length+(x.error?'!':''));
   const pagA=await srv.sql(`select count(*)::int n,count(distinct p.trabajador_id)::int t from public.pagos p join public.trabajadores w on w.id=p.trabajador_id where w.obra_id=$1 and w.no_trab between 101 and 130`,[S.OB]);
   rev('L3.1','Doble clic: un solo resumen y un solo lote',h.dialogos.slice(d0).filter(d=>/Se confirmarán/.test(d.texto)).length===1,h.dialogos.slice(d0).map(d=>d.texto.slice(0,60)).join(' | '));
   rev('L3.2','Tiempo agotado en un tramo de 20: se divide (10 + 10) y se reintenta',tramos[0]==='20!'&&tramos.includes('10'),JSON.stringify(tramos));
   rev('L3.3','Lote A: 30 personas con un pago cada una y 0 fallidas',pagA[0].n===30&&pagA[0].t===30&&/fallidas 0/.test(await h.texto('[data-bh-lote-estado]')||''),JSON.stringify(pagA[0])+' · '+await h.texto('[data-bh-lote-estado]'));
   await h.elegirArchivos([{name:'LOTE_B.pdf',buffer:gb}]);
   srv.retraso({fn:'control_importacion_bancaria',accion:'CONFIRMAR',ms:900,veces:5});
   const c0=srv.cuenta('control_importacion_bancaria','CONFIRMAR');
   await q('[data-bh="lote"]').click();
   for(let i=0;i<300&&srv.cuenta('control_importacion_bancaria','CONFIRMAR')<=c0;i++)await S.espera(20);
   // Cambio de sesión con el primer tramo en vuelo (otra cuenta entra en la misma pestaña).
   await page.evaluate(()=>{window.__rvUsuario=USER;USER={id:'00000000-0000-0000-0000-0000000000cc',email:'otra@example.test'};});
   await S.espera(3500);
   const pagB=await srv.sql(`select count(*)::int n from public.pagos p join public.trabajadores w on w.id=p.trabajador_id where w.obra_id=$1 and w.no_trab between 131 and 160`,[S.OB]);
   const llamadasB=srv.llamadas.filter(x=>x.accion==='CONFIRMAR').slice(c0).map(x=>(x.datos?.confirmaciones||[]).length);
   rev('L3.4','Cambio de sesión con un tramo en vuelo: no se envía ningún tramo más',llamadasB.length===1,JSON.stringify({pagB:pagB[0],tramos_enviados:llamadasB}));
   await page.evaluate(()=>{USER=window.__rvUsuario;});await S.espera(300);
   const det=await h.texto('[data-bh-lote-estado]'),bot=await page.$$eval('#modals button',bs=>({total:bs.length,inhabilitados:bs.filter(b=>b.disabled).length,cerrar:bs.filter(b=>b.dataset.bh==='cerrar').map(b=>b.disabled)}));
   rev('L3.5','Al volver la sesión, el modal muestra el lote detenido y queda utilizable (no congelado)',/detenido/i.test(det||'')&&!bot.cerrar.some(Boolean),'estado: '+(det||'').replace(/\s+/g,' ').slice(0,200)+' · botones '+JSON.stringify(bot)+' · mensaje: '+await h.mensaje());
   srv.limpiar();
   // Reanudación como lo haría la persona: recargar, abrir el original y «Confirmar todas».
   await reabrir();await semana('35');await elegir(/LOTE_B/);
   nota('L3.6a','Lote B al reabrir: '+JSON.stringify(await lote())+' · etiqueta '+((await opciones()).find(o=>/LOTE_B/.test(o.t))?.t));
   if(!(await lote()).d)await h.clic('[data-bh="lote"]');
   const pagB2=await srv.sql(`select count(*)::int n,count(distinct p.trabajador_id)::int t from public.pagos p join public.trabajadores w on w.id=p.trabajador_id where w.obra_id=$1 and w.no_trab between 131 and 160`,[S.OB]);
   rev('L3.6','Al reanudar se completan las 30 del lote B sin duplicar',pagB2[0].n===30&&pagB2[0].t===30,JSON.stringify(pagB2[0])+' · '+await h.texto('[data-bh-lote-estado]'));
   const ap=await srv.sql(`select count(*)::int n from public.control_pago_aplicaciones x join public.control_obligaciones_pago o on o.id=x.obligacion_id where o.obra_id=$1 and o.semana=35 and x.retirado_en is null`,[S.OB]);
   rev('L3.7','60 aplicaciones en S35 (una por persona)',ap[0].n===60,JSON.stringify(ap[0]));
  });
  // ------------------------------------------------------------------------------------------------ L4
  await seccion('L4 «Registrar lo listo en N originales» con originales mixtos',async()=>{
   await semana('36');
   const ind=(k,o={})=>S.individual({beneficiario:P(k).nombre,cuenta:P(k).cuenta,importe:P(k).obligaciones[36]||P(k).obligaciones[35],...o});
   const files=[
    {name:'M_LUIS_LISTO.pdf',buffer:await ind(13,{folio:'0000013001'})},
    {name:'M_NORMA_RECHAZADA.pdf',buffer:await ind(15,{estado:'Rechazada por el banco',folio:'0000015001'})},
    {name:'M_OSCAR_PEND_BANCO.pdf',buffer:await ind(16,{estado:'Por autorizar',folio:'0000016001'})},
    {name:'M_HUGO_S35.pdf',buffer:await ind(9,{fecha:'2026-11-27',folio:'0000009001'})},
    {name:'M_JORGE_SOLO_NOMBRE.pdf',buffer:await S.individual({beneficiario:P(11).nombre,cuenta:'5200000000003131',importe:2200,folio:'0000011001'})},
    {name:'M_GLOBAL_MIXTO.pdf',buffer:await S.global({folio:'5555555555555555EEEEEEEEEEEEEEEE',paginas:[[{nombre:P(14).nombre,mask:'1414',importe:1550,estado:'EXITOSA'},{nombre:P(8).nombre,mask:'7778',importe:2100,estado:'EXITOSA'},
     {nombre:'PERSONA DESCONOCIDA FICTICIA',mask:'0000',importe:999,estado:'EXITOSA'},{nombre:P(4).nombre,mask:'4444',importe:1800,estado:'RECHAZADA'}]]})}];
   await h.elegirArchivos(files);
   const paula=await ind(17,{folio:'0000017001'}),sha=srv.sha(paula),ruta='bancos-historicos/'+S.OB+'/'+sha+'.pdf';await srv.guardarObjeto(ruta,paula);
   await srv.sql(`insert into public.control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,estado,propuesta,revision,created_at) values(gen_random_uuid(),$1,'PLATINUM',$2,'M_PAULA_SIN_LECTURA.pdf',$3,$4,1000,'application/pdf','ARCHIVADO','{}',2,now()-interval '1 hour')`,
    [S.OB,{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,concepto:'TODOS'},sha,ruta]);
   const p0=await pagosTodos();
   await reabrir();
   const panel=(await h.texto('[data-bh-pendientes]'))||'';nota('L4.0','Panel al reabrir: '+panel.replace(/\s+/g,' ').slice(0,500));
   await page.locator('#modals [data-bh-pendientes] details summary').first().click().catch(()=>{});
   const lista=await page.$$eval('#modals [data-bh-pendientes] li[data-bh-pendiente]',l=>l.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
   const nombres=lista.map(x=>x.split(' · ')[0]);
   rev('L4.1','Pendientes: listos, periodo distinto, sólo nombre, global con exitosas y el sin lectura; no la rechazada ni la pendiente en el banco',
    ['M_LUIS_LISTO.pdf','M_HUGO_S35.pdf','M_JORGE_SOLO_NOMBRE.pdf','M_GLOBAL_MIXTO.pdf','M_PAULA_SIN_LECTURA.pdf'].every(n=>nombres.includes(n))&&!nombres.some(n=>/NORMA|OSCAR/.test(n))&&/sin lectura/.test(panel),JSON.stringify(lista));
   const d0=h.dialogos.length;await h.clic('[data-bh="pendientes-lote"]');
   nota('L4.2','Confirmación del recorrido: '+(h.dialogos.slice(d0).at(-1)?.texto||'').replace(/\n/g,' / ').slice(0,300));
   const det=await page.$$eval('#modals [data-bh-pendiente-resultado]',l=>l.map(x=>x.textContent.replace(/\s+/g,' ').trim()));nota('L4.3','Detalle por original: '+JSON.stringify(det));
   const ap=async(k,s)=>Number((await srv.aplicadoObligacion(k,s)).t);
   rev('L4.4','Se registran y aplican sólo las listas: LUIS, MONICA, GABRIEL y PAULA (leída en el recorrido)',await ap(13,36)===1600&&await ap(14,36)===1550&&await ap(8,36)===2100&&await ap(17,36)===1250,JSON.stringify({luis:await ap(13,36),monica:await ap(14,36),gabriel:await ap(8,36),paula:await ap(17,36)}));
   const otros={hugo:await srv.pagosDe(9),jorge:await srv.pagosDe(11),norma:await srv.pagosDe(15),oscar:await srv.pagosDe(16),david:await srv.pagosDe(4)};
   rev('L4.5','Sin pago para periodo distinto (HUGO), sólo nombre (JORGE), rechazada (NORMA), pendiente en el banco (OSCAR) ni rechazada del global (DAVID)',Object.values(otros).every(x=>x.length===0),JSON.stringify(otros));
   const desc=await srv.sql(`select count(*)::int n from public.pagos where obra_id=$1 and trabajador_id is null and titular ilike '%DESCONOCIDA%'`,[S.OB]);rev('L4.6','Sin pago huérfano para la persona desconocida',desc[0].n===0,JSON.stringify(desc));
   const panel2=(await h.texto('[data-bh-pendientes]'))||'';nota('L4.7','Panel tras el recorrido: '+panel2.replace(/\s+/g,' ').slice(0,500)+' · mensaje: '+await h.mensaje());
   const p1=await pagosTodos();const hay=await q('[data-bh="pendientes-lote"]').count();if(hay)await h.clic('[data-bh="pendientes-lote"]');
   rev('L4.8','Repetir «Registrar lo listo» no crea pagos',await pagosTodos()===p1,'pagos antes de cargar '+p0+' · tras 1.ª '+p1+' · tras 2.ª '+await pagosTodos());
   await reabrir();
   const o=await opciones();nota('L4.9','Etiquetas tras recargar: '+JSON.stringify(o.filter(x=>/^M_/.test(x.t)).map(x=>x.t)));
  });
  // ------------------------------------------------------------------------------------------------ L5
  await seccion('L5 Ficha del trabajador tras registrar (abrir, cerrar, reabrir y recargar)',async()=>{
   await page.locator('#modals .m-head [data-bh="cerrar"]').click();await S.espera(150);
   const ficha=async k=>{await page.evaluate(id=>PLATINUM_FICHA.abrir(id),S.wid(k));await page.waitForSelector('#ficha-personal',{timeout:10000});
    await page.locator('#ficha-personal [data-ficha-seccion="nomina"]').click();await page.waitForSelector('#fd-pagos',{timeout:15000});await S.espera(300);
    const r=await page.$$eval('#fd-pagos [data-ficha-pago]',ds=>ds.map(d=>d.innerText.replace(/\s+/g,' ').trim()));
    await page.locator('#ficha-personal button',{hasText:'Volver'}).first().click();await S.espera(150);return r;};
   for(const [k,n,rx] of [[18,1,/S36 .*\$1,800\.00.*Conciliado/],[13,1,/\$1,600\.00.*Conciliado/],[17,1,/\$1,250\.00.*Conciliado/],[8,1,/\$2,100\.00.*Conciliado/],[9,0,null],[11,0,null],[101,1,/S35 .*Conciliado/]]){
    const r=await ficha(k);rev('L5.'+k,'Ficha de '+P(k).nombre+': '+n+' pago(s)'+(rx?' aplicado':''),r.length===n&&(!rx||rx.test(r.join(' '))),JSON.stringify(r));}
   const again=await ficha(13);rev('L5.re','Reabrir la ficha conserva el pago',again.length===1&&/Conciliado/.test(again[0]),JSON.stringify(again));
   await page.reload({waitUntil:'load'});await page.waitForFunction(()=>window.PLATINUM_FICHA&&typeof sb!=='undefined'&&sb,null,{timeout:30000});await h.sesion();
   const rl=await ficha(17);rev('L5.rl','Tras recargar la página, la ficha sigue mostrando el pago aplicado',rl.length===1&&/Conciliado/.test(rl[0]),JSON.stringify(rl));
  });
  // ------------------------------------------------------------------------------------------------ L6
  await seccion('L6 Cuenta sin escritura',async()=>{
   const malo=await S.individual({beneficiario:P(5).nombre,cuenta:P(5).cuenta,importe:1700,folio:'0000005001'}),sha=srv.sha(malo),ruta='bancos-historicos/'+S.OB+'/'+sha+'.pdf';await srv.guardarObjeto(ruta,malo);
   await srv.sql(`insert into public.control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,estado,propuesta,revision,created_at) values(gen_random_uuid(),$1,'PLATINUM',$2,'L6_ELENA_SIN_LECTURA.pdf',$3,$4,1000,'application/pdf','ARCHIVADO','{}',2,now())`,
    [S.OB,{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,concepto:'TODOS'},sha,ruta]);
   const cuenta=async()=>(await srv.sql(`select (select count(*) from public.pagos where obra_id=$1)::int p,(select coalesce(sum(revision),0) from public.control_importaciones_bancarias where obra_id=$1)::int r,(select count(*) from public.control_banco_resoluciones where obra_id=$1)::int s`,[S.OB]))[0];
   const a0=await cuenta();await reabrir(S.U_LECTURA);
   const st=await page.evaluate(()=>({fi:document.querySelector('#modals [data-bh-files]')?.disabled,m:document.querySelector('#modals [data-bh-files-estado]')?.textContent,pend:[...document.querySelectorAll('#modals [data-bh="pendientes-lote"],#modals [data-bh="abrir-original"]')].map(b=>b.disabled)}));
   rev('L6.1','Sin escritura: carga y «Registrar lo listo»/«Abrir» inhabilitados con motivo',st.fi&&/sólo consulta/.test(st.m||'')&&st.pend.length>0&&st.pend.every(Boolean),JSON.stringify(st));
   await elegir(/L6_ELENA_SIN_LECTURA/);const lec=await h.texto('[data-bh-lectura]');
   rev('L6.2','Sin escritura: abrir un original sin lectura no lo lee ni escribe',JSON.stringify(await cuenta())===JSON.stringify(a0),JSON.stringify({antes:a0,despues:await cuenta()})+' · '+(lec||'').slice(0,160));
   const hab=(await h.controles()).filter(c=>!c.disabled&&/bh=(completar|lote|confirmar|resolver|reprocesar|reanudar|pendientes-lote|subidos-lote)|bhTodas|bhSel/.test(c.data));
   rev('L6.3','Sin escritura: ningún control de escritura habilitado',hab.length===0,JSON.stringify(hab));
  });
 }finally{
  if(h.errores.length)rev('Z','Sin errores de página',false,JSON.stringify(h.errores.slice(0,8)));
  const pas=res.filter(r=>r.ok===true).length,fal=res.filter(r=>r.ok===false).length;
  console.log(`\nREVISOR banco lote (${REF}${MIGRAR?'':' · sin migración'}): ${pas} PASS · ${fal} FAIL · ${res.filter(r=>r.ok===null).length} notas`);
  if(SALIDA)fs.writeFileSync(SALIDA,JSON.stringify({ref:REF,migracion:MIGRAR,resultados:res,dialogos:h.dialogos,llamadas:srv.llamadas.map(x=>({fn:x.fn,a:x.accion,e:x.error?.message||null,u:x.usuario}))},null,1));
  await h.cerrar();await base.db.close();process.exitCode=fal?1:0;
 }
})().catch(e=>{console.error(e);process.exit(2);});
