// REVISOR independiente (08/12/2026) · comprobantes bancarios: cada selector de contexto seguido de carga inmediata, errores
// por archivo (no PDF, vacío, > 12 MB, PDF dañado, almacenamiento caído), secciones («Reintentar», «Cargar más»), cerrar y
// volver a abrir, resultados de otro original tras confirmar, periodo incorrecto en lote y permisos (cuenta sin escritura).
// App real en Chromium + servidor bancario en PGlite (ver test_revisor_banco_soporte.cjs). Datos sintéticos.
// RV_REF=2dc8303 RV_MIG=0 ejecuta la línea base.
'use strict';
const fs=require('node:fs');
const S=require('./test_revisor_banco_soporte.cjs');
if(!S.disponible()){console.log('ALCANCE PÚBLICO test_revisor_banco_contexto: faltan copias privadas o la migración 20261208150000.');process.exit(0);}
const REF=process.env.RV_REF||'actual',MIGRAR=process.env.RV_MIG!=='0',SALIDA=process.env.RV_SALIDA||null;
const res=[];let seccionActual='';
const rev=(id,control,ok,detalle)=>{res.push({id,seccion:seccionActual,control,ok:!!ok,detalle:detalle==null?null:String(detalle).slice(0,700)});console.log((ok?'PASS ':'FAIL ')+id+' · '+control+(ok||detalle==null?'':' · '+String(detalle).slice(0,320)));};
const nota=(id,texto)=>{res.push({id,seccion:seccionActual,control:'NOTA',ok:null,detalle:String(texto).slice(0,900)});console.log('NOTA '+id+' · '+String(texto).slice(0,360));};
let antes=async()=>{};
async function seccion(nombre,fn){seccionActual=nombre;console.log('\n== '+nombre);try{await antes();await fn();}catch(e){rev(nombre,'la sección terminó sin excepción',false,e.stack?.split('\n').slice(0,3).join(' | ')||e.message);}}
(async()=>{
 const base=await S.crearBase({migracion:MIGRAR});const srv=S.crearServidor(base);const h=await S.iniciar({servidor:srv});const page=h.page,q=h.q;
 const filas=()=>page.$$eval('#modals [data-bh-lectura] tbody tr',trs=>trs.map(tr=>{const td=[...tr.querySelectorAll('td')];return {titular:td[1]?.querySelector('b')?.textContent.trim(),
  etapa:tr.querySelector('[data-bh-etapa]')?.textContent.trim()||null,resultado:td[5]?.querySelector('strong')?.textContent.trim()||null};}));
 const muestreo=()=>page.evaluate(()=>{const m=window.__rvMotivos=[];const t0=performance.now();const tick=()=>{const fi=document.querySelector('#modals [data-bh-files]'),x=document.querySelector('#modals [data-bh-files-estado]')?.textContent||'',a=document.querySelector('#modals [data-bh-archivo]');
  const k=(fi?.disabled?'archivos inhabilitado':'archivos habilitado')+(a?.disabled?' · original inhabilitado':'')+(x?' · '+x:'');if(m.at(-1)?.k!==k)m.push({k,ms:Math.round(performance.now()-t0)});if(performance.now()-t0<3000)setTimeout(tick,10);};tick();});
 const motivos=async()=>{await S.espera(3100);return page.evaluate(()=>window.__rvMotivos);};
 // Persona usuaria: clic inmediato (sin esperar) y, si no abre, reintenta como lo haría a los 0.5 s, 1 s, 2 s.
 const cargaInmediata=async(nombre,buffer)=>{const t0=Date.now();
  for(const pausa of [0,500,500,1000,1000]){await S.espera(pausa);
   const [fc]=await Promise.all([page.waitForEvent('filechooser',{timeout:400}).catch(()=>null),page.locator('#modals [data-bh-files]').click({timeout:400,force:true}).catch(()=>null)]);
   if(fc){await fc.setFiles([{name:nombre,mimeType:'application/pdf',buffer}]);await S.espera(200);await h.inactivo();return Date.now()-t0;}}
  return null;};
 const ultimo=(fn,a)=>srv.llamadas.filter(x=>x.fn===fn&&(!a||x.accion===a)).at(-1);
 antes=async()=>{for(let i=0;i<3&&await page.locator('#modals .overlay').count()>1;i++){await page.evaluate(()=>closeModal2());await S.espera(100);}
  if(seccionActual[0]!=='A'&&await page.$eval('#modals [data-bh-files]',e=>e.disabled).catch(()=>false)&&/Pulsa Cargar contexto/.test(await h.mensaje()||'')){nota('base','Se pulsa «Cargar contexto y archivos» (la versión no aplica el contexto sola)');await h.clic('[data-bh="contexto"]');}};
 const aplicarSiFalta=async()=>{if(await page.$eval('#modals [data-bh-files]',e=>e.disabled).catch(()=>false)&&/Pulsa Cargar contexto/.test(await h.mensaje()||'')){await h.clic('[data-bh="contexto"]');}};
 try{
  await h.cargar();await h.sesion();await h.abrirImportador();
  // ------------------------------------------------------------------------------------------------ A. selectores
  const casos=[
   ['Semana','[data-bh-semana]',async()=>page.selectOption('#modals [data-bh-semana]','36'),j=>j.semana===36],
   ['Concepto','[data-bh-concepto]',async()=>page.selectOption('#modals [data-bh-concepto]','NOMINA'),j=>j.concepto==='NOMINA'],
   ['Periodicidad (Quincenal)','[data-bh-per]',async()=>page.selectOption('#modals [data-bh-per]','QUINCENAL'),j=>j.periodicidad==='QUINCENAL'],
   ['Mes','[data-bh-mes]',async()=>page.selectOption('#modals [data-bh-mes]','11'),j=>j.mes===11],
   ['Quincena','[data-bh-quincena]',async()=>page.selectOption('#modals [data-bh-quincena]','2'),j=>j.quincena===2],
   ['Periodicidad (Semanal)','[data-bh-per]',async()=>page.selectOption('#modals [data-bh-per]','SEMANAL'),j=>j.periodicidad==='SEMANAL'],
   ['Año','[data-bh-anio]',async()=>{await page.locator('#modals [data-bh-anio]').fill('2025');await page.locator('#modals [data-bh-anio]').press('Tab');},j=>j.anio===2025],
   ['Año (regreso)','[data-bh-anio]',async()=>{await page.locator('#modals [data-bh-anio]').fill('2026');await page.locator('#modals [data-bh-anio]').press('Tab');},j=>j.anio===2026],
   ['Centro','[data-bh-obra]',async()=>page.selectOption('#modals [data-bh-obra]',S.OC),j=>true],
   ['Centro (regreso)','[data-bh-obra]',async()=>page.selectOption('#modals [data-bh-obra]',S.OB),j=>true],
   ['Razón social','[data-bh-empresa]',async()=>page.selectOption('#modals [data-bh-empresa]','JIRE'),j=>true],
   ['Razón social (regreso)','[data-bh-empresa]',async()=>page.selectOption('#modals [data-bh-empresa]','PLATINUM'),j=>true]];
  let n=0;
  for(const [nombre,sel,cambiar,esperado] of casos){
   await seccion('A '+nombre+' → carga inmediata',async()=>{n++;
    if(nombre.startsWith('Semana'))srv.retraso({fn:'control_importacion_contexto',accion:'CONTEXTO',ms:700,veces:1});
    const c0=srv.cuenta('control_importacion_contexto','CONTEXTO'),i0=srv.cuenta('control_importacion_bancaria','INICIAR');
    await muestreo();await cambiar();
    const inmediato=await page.evaluate(()=>({fi:document.querySelector('#modals [data-bh-files]')?.disabled,orig:document.querySelector('#modals [data-bh-archivo]')?.disabled,m:document.querySelector('#modals [data-bh-files-estado]')?.textContent||null}));
    const pdf=await S.individual({beneficiario:'PERSONA SIN PADRON '+n,cuenta:'52000000000099'+String(n).padStart(2,'0'),importe:100+n,folio:'00000090'+String(n).padStart(2,'0')});
    const ms=await cargaInmediata('CTX_'+n+'.pdf',pdf);const m=await motivos();
    const ctx=ultimo('control_importacion_contexto','CONTEXTO'),ini=ultimo('control_importacion_bancaria','INICIAR');
    const vals=await page.evaluate(()=>({empresa:document.querySelector('#modals [data-bh-empresa]').value,obra:document.querySelector('#modals [data-bh-obra]').value,anio:document.querySelector('#modals [data-bh-anio]').value,per:document.querySelector('#modals [data-bh-per]').value,sem:document.querySelector('#modals [data-bh-semana]').value,mes:document.querySelector('#modals [data-bh-mes]').value,quin:document.querySelector('#modals [data-bh-quincena]').value,con:document.querySelector('#modals [data-bh-concepto]').value}));
    rev('A'+n+'.1',nombre+': el contexto se vuelve a cargar solo',srv.cuenta('control_importacion_contexto','CONTEXTO')>c0,'CONTEXTO +'+(srv.cuenta('control_importacion_contexto','CONTEXTO')-c0)+' '+JSON.stringify(ctx?.datos));
    rev('A'+n+'.2',nombre+': la carga llega al servidor con el contexto elegido',ms!=null&&srv.cuenta('control_importacion_bancaria','INICIAR')===i0+1&&esperado(ini?.datos?.contexto||{})&&ini?.datos?.obra_id===vals.obra,
     'ms='+ms+' INICIAR obra '+(ini?.datos?.obra_id===vals.obra?'=':'≠')+' selector · contexto '+JSON.stringify(ini?.datos?.contexto)+' · selectores '+JSON.stringify(vals));
    rev('A'+n+'.3',nombre+': inhabilitado sólo con motivo visible y verdadero',(!inmediato.fi||/Actualizando/.test(inmediato.m||''))&&!m.some(x=>/sólo consulta/.test(x.k)),JSON.stringify({inmediato,secuencia:m.map(x=>x.ms+'ms '+x.k)}));
    const sub=await h.texto('[data-bh-subidos]');nota('A'+n+'.4',nombre+': '+(ms==null?'no se pudo cargar':'cargado tras '+ms+' ms')+' · '+(sub||'').replace(/\s+/g,' ').slice(0,200)+' · mensaje: '+await h.mensaje());
   });
  }
  await seccion('A «Actualizar contexto y archivos»',async()=>{const c0=srv.cuenta('control_importacion_contexto','CONTEXTO');
   await h.clic('[data-bh="contexto"]');rev('A.btn','El botón vuelve a cargar contexto y secciones',srv.cuenta('control_importacion_contexto','CONTEXTO')===c0+1&&srv.cuenta('control_importacion_contexto','ARCHIVOS')>0);});
  await seccion('A Cambio de contexto y elegir original de inmediato',async()=>{
   await page.selectOption('#modals [data-bh-semana]','36');await S.espera(600);await h.inactivo();
   const ops=await page.$$eval('#modals [data-bh-archivo] option',os=>os.filter(o=>o.value).map(o=>({v:o.value,t:o.textContent})));
   await page.selectOption('#modals [data-bh-concepto]','TODOS');
   const dis=await page.$eval('#modals [data-bh-archivo]',e=>e.disabled);
   const a0=srv.cuenta('control_importacion_bancaria','ABRIR');
   if(ops[0]){await page.locator('#modals [data-bh-archivo]').selectOption(ops[0].v,{timeout:3000}).catch(()=>{});await S.espera(200);await h.inactivo();}
   rev('A.orig','Elegir un original justo después de cambiar el contexto llega a ABRIR (sin «Cambió el centro o la sesión»)',srv.cuenta('control_importacion_bancaria','ABRIR')>a0&&!/Cambió el centro/.test(await h.mensaje()||''),'selector inhabilitado al instante: '+dis+' · ABRIR +'+(srv.cuenta('control_importacion_bancaria','ABRIR')-a0)+' · '+await h.mensaje());
  });
  // ------------------------------------------------------------------------------------------------ B. errores por archivo
  await seccion('B Errores por archivo',async()=>{
   const vacio=Buffer.alloc(0),grande=Buffer.concat([Buffer.from('%PDF-1.4\n'),Buffer.alloc(13*1048576,32)]),danado=Buffer.from('%PDF-1.4\nesto no es un PDF valido\n%%EOF');
   const ok=await h.elegirArchivos([{name:'NOTA.txt',buffer:Buffer.from('hola'),mime:'text/plain'},{name:'VACIO.pdf',buffer:vacio},{name:'ENORME.pdf',buffer:grande},{name:'DANADO.pdf',buffer:danado}]);
   const sub=await h.texto('[data-bh-subidos]');
   rev('B.1','Cada archivo rechazado muestra su motivo exacto',ok&&/no termina en \.pdf/.test(sub||'')&&/vacío/.test(sub||'')&&/13\.0 MB; el máximo es 12 MB/.test(sub||''),sub);
   rev('B.2','PDF dañado: «No se cargó» con el error del lector y el original en ERROR',/DANADO\.pdf\s+No se cargó/.test(sub||''),sub);
   nota('B.3','Mensaje: '+await h.mensaje()+' · avisos: '+JSON.stringify(await page.evaluate(()=>window.__rv.toasts.slice(-2))));
   const o=(await page.$$eval('#modals [data-bh-archivo] option',os=>os.map(x=>x.textContent))).find(t=>/DANADO/.test(t));nota('B.4','DANADO en «Continuar archivo archivado»: '+o);
   const rl=await q('[data-bh="reanudar"]').count();nota('B.5','«Reintentar lectura del original» para el PDF dañado: '+(rl?'visible':'no visible'));
   if(rl){await h.clic('[data-bh="reanudar"]');nota('B.6','Reintentar lectura del dañado: '+await h.mensaje());}
   // Almacenamiento caído en la subida: error exacto; al repetir, el mismo original se completa sin duplicar.
   srv.falla({fn:'storage',error:{message:'Storage no disponible (503)'}});
   const pdf=await S.individual({beneficiario:'PERSONA ALMACEN',cuenta:'5200000000009090',importe:909,folio:'0000009090'});
   await h.elegirArchivos([{name:'ALMACEN.pdf',buffer:pdf}]);const s1=await h.texto('[data-bh-subidos]');
   rev('B.7','Falla del almacenamiento: «No se cargó» con el motivo',/ALMACEN\.pdf\s+No se cargó/.test(s1||'')&&/Storage no disponible/.test(s1||''),s1);
   const n0=(await srv.originales()).filter(x=>x.nombre==='ALMACEN.pdf');
   await h.elegirArchivos([{name:'ALMACEN.pdf',buffer:pdf}]);const s2=await h.texto('[data-bh-subidos]');const n1=(await srv.originales()).filter(x=>x.nombre==='ALMACEN.pdf');
   rev('B.8','Reintentar la misma carga completa el original sin duplicarlo',/ALMACEN\.pdf\s+Archivado y leído/.test(s2||'')&&n1.length===1,JSON.stringify({antes:n0,despues:n1})+' '+s2);
  });
  // ------------------------------------------------------------------------------------------------ C. secciones
  await seccion('C Secciones: Reintentar y Cargar más',async()=>{
   srv.falla({fn:'control_importacion_contexto',accion:'PERSONAS',tipo:'antes',error:{code:'57014',message:'canceling statement due to statement timeout'}});
   await h.clic('[data-bh="contexto"]');
   const sec=await h.texto('[data-bh-secciones]');const b=await q('[data-bh="reintentar"][data-sec="personas"]').count();
   rev('C.1','Una sección con error muestra el motivo y «Reintentar»',b===1&&/statement timeout/.test(sec||''),sec);
   if(b){await h.clic('[data-bh="reintentar"][data-sec="personas"]');rev('C.2','«Reintentar» recupera la sección',/Personas del centro: Listo/.test(await h.texto('[data-bh-secciones]')||''),await h.texto('[data-bh-secciones]'));}
   for(let i=0;i<55;i++)await srv.sql(`insert into public.control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,estado,propuesta,revision,error,created_at)
    values(gen_random_uuid(),$1,'PLATINUM',$2,$3,md5($3)||md5($3),'r/x',10,'application/pdf','ERROR','{}',2,'Lectura fallida (sintético)',now()-($4||' minutes')::interval)`,[S.OC,{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:30,concepto:'TODOS'},'VIEJO_'+i+'.pdf',String(100+i)]);
   await page.selectOption('#modals [data-bh-obra]',S.OC);await S.espera(600);await h.inactivo();await aplicarSiFalta();
   const n0=await page.$$eval('#modals [data-bh-archivo] option',os=>os.length-1);const mas=await q('[data-bh="mas"][data-sec="archivos"]').count();
   rev('C.3','Con más de 50 originales aparece «Cargar más»',mas===1,'opciones '+n0);
   if(mas){await h.clic('[data-bh="mas"][data-sec="archivos"]');const n1=await page.$$eval('#modals [data-bh-archivo] option',os=>os.length-1);rev('C.4','«Cargar más» trae el resto',n1>n0&&n1>=55,n0+' → '+n1);}
   await page.selectOption('#modals [data-bh-obra]',S.OB);await S.espera(600);await h.inactivo();await aplicarSiFalta();
  });
  // ------------------------------------------------------------------------------------------------ D. resultado de otro original + periodo incorrecto
  await seccion('D Resultado de otro original tras confirmar (y «Confirmar todas»)',async()=>{
   await page.selectOption('#modals [data-bh-semana]','36');await S.espera(600);await h.inactivo();await aplicarSiFalta();
   const a=await S.individual({beneficiario:'ANA LOPEZ PEREZ',cuenta:'5200000000001111',importe:2000,folio:'0000000111'});
   const b=await S.individual({beneficiario:'CARLA GOMEZ SOTO',cuenta:'5200000000003333',importe:2500,folio:'0000000112'});
   await h.elegirArchivos([{name:'D_ANA.pdf',buffer:a}]);await h.clic('[data-bh="lote"]');
   await h.elegirArchivos([{name:'D_CARLA.pdf',buffer:b}]);
   const f=(await filas())[0],lote=await page.$eval('#modals [data-bh="lote"]',x=>({t:x.textContent.trim(),d:x.disabled}));
   rev('D.1','El original recién cargado (sin pagos) no muestra «Conciliado» heredado del anterior',!/Conciliado/.test(f?.resultado||''),JSON.stringify(f));
   rev('D.2','«Confirmar todas» cuenta su operación lista (1)',/\(1\)/.test(lote.t)&&!lote.d,JSON.stringify(lote));
   const pend=(await h.texto('[data-bh-subidos]'))||'';nota('D.3','Resultado de la carga dice listas: '+pend.replace(/\s+/g,' ').slice(0,160));
   // Periodo incorrecto confirmado en lote directamente.
   const hugo=await S.individual({beneficiario:'HUGO SANCHEZ ROJAS',cuenta:'5200000000009999',importe:1500,fecha:'2026-11-27',folio:'0000000113'});
   await h.elegirArchivos([{name:'D_HUGO_S35.pdf',buffer:hugo}]);
   const lt=await page.$eval('#modals [data-bh="lote"]',x=>({t:x.textContent.trim(),d:x.disabled}));
   if(!lt.d)await h.clic('[data-bh="lote"]');else await h.clic('[data-bh="confirmar"]');
   const pg=await srv.pagosDe(9);nota('D.4','Transferencia del 27/11 (S35) confirmada con contexto S36 vía '+(lt.d?'pie':'«Confirmar todas» '+lt.t)+': '+JSON.stringify(pg));
   rev('D.5','Periodo incorrecto: el pago no queda registrado en la semana equivocada sin decisión individual',!pg.some(p=>p.semana==='S36'),JSON.stringify(pg.map(p=>({semana:p.semana,res:p.resoluciones,aplicado:p.aplicado}))));
  });
  // ------------------------------------------------------------------------------------------------ H. lector anterior y semana del día
  await seccion('H Original LEIDO con lector anterior («Abrir» del panel) y carga con la semana del día',async()=>{
   const luis=S.persona(13),pdf=await S.individual({beneficiario:luis.nombre,cuenta:luis.cuenta,importe:1600,folio:'0000001300'}),sha=srv.sha(pdf),ruta='bancos-historicos/'+S.OB+'/'+sha+'.pdf';
   await srv.guardarObjeto(ruta,pdf);
   await srv.sql(`insert into public.control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,estado,propuesta,revision,created_at) values(gen_random_uuid(),$1,'PLATINUM',$2,'LUIS_LECTOR_V2.pdf',$3,$4,1000,'application/pdf','LEIDO',$5,3,now()-interval '3 days')`,
    [S.OB,{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,concepto:'TODOS'},sha,ruta,{tipo:'INDIVIDUAL',lector_version:'BANCO_ROLES_V2',records:[{titular:'NAVARRO PENA LUIS',cuenta:'',mask:'1313',importe:1600,fecha:'2026-12-04',estado:'EXITOSO',folio:'0000001300',trabajador_id:luis.id,seleccionado:true}],paginas:[]}]);
   await h.clic('[data-bh="contexto"]');
   const li=page.locator('#modals [data-bh-pendientes] li',{hasText:'LUIS_LECTOR_V2'});await page.locator('#modals [data-bh-pendientes] details summary').first().click().catch(()=>{});
   rev('H.1','El original LEIDO sembrado aparece en el panel con su avance',await li.count()===1,await h.texto('[data-bh-pendientes]'));
   if(await li.count()){await li.locator('[data-bh="abrir-original"]').click();await S.espera(200);await h.inactivo();}
   const lec=await h.texto('[data-bh-lectura]');
   rev('H.2','«Abrir» relee con el lector vigente y conserva la lectura anterior',/BANCO_ROLES_V3/.test(lec||'')&&/1 lectura\(s\) anterior/.test(lec||''),(lec||'').slice(0,240));
   const f=(await filas())[0];rev('H.3','Tras releer: «Listo para conciliar»',f?.resultado==='Listo para conciliar',JSON.stringify(f));
   await h.clic('[data-bh="pendientes-lote"]');
   rev('H.4','«Registrar lo listo» registra al trabajador del original releído',Number((await srv.aplicadoObligacion(13,36)).t)===1600,JSON.stringify(await srv.pagosDe(13)));
   nota('H.5','Detalle del recorrido: '+(await h.texto('[data-bh-pendientes-estado]'))?.replace(/\s+/g,' ').slice(0,400));
   // Premisa (2.ª vuelta, H2): abierto desde el menú queda «Varios periodos»; la semana sale de la obligación de la persona.
   await page.locator('#modals .m-head [data-bh="cerrar"]').click();await S.espera(150);await h.abrirImportador();
   const sem=await page.$eval('#modals [data-bh-semana]',e=>e.value);
   const mon=S.persona(14),pm=await S.individual({beneficiario:mon.nombre,cuenta:mon.cuenta,importe:1550,folio:'0000001400'});
   await h.elegirArchivos([{name:'MONICA_SIN_CAMBIAR_SEMANA.pdf',buffer:pm}]);
   const g=(await filas())[0],lt=await page.$eval('#modals [data-bh="lote"]',x=>({t:x.textContent.trim(),d:x.disabled}));
   nota('H.6','Comprobante del 04/12 cargado sin tocar la semana (valor «'+sem+'»): '+JSON.stringify(g)+' · '+JSON.stringify(lt));
   if(!lt.d)await h.clic('[data-bh="lote"]');
   const pg=await srv.pagosDe(14),ap=await srv.aplicadoObligacion(14,36);
   rev('H.7','Sin tocar la semana, la transferencia de una persona con una sola obligación cercana se registra en su semana (S36) y se aplica',pg.length===1&&pg[0].semana==='S36'&&Number(ap.t)===1550,JSON.stringify(pg.map(p=>({semana:p.semana,res:p.resoluciones,aplicado:p.aplicado}))));
  });
  // ------------------------------------------------------------------------------------------------ I. respuesta perdida en «Registrar lo listo»
  await seccion('I Respuesta perdida (la base confirma y la respuesta no llega) durante «Registrar lo listo»',async()=>{
   await page.selectOption('#modals [data-bh-semana]','36');await S.espera(600);await h.inactivo();await aplicarSiFalta();
   const pa=S.persona(17),pn=S.persona(15);
   const a=await S.individual({beneficiario:pa.nombre,cuenta:pa.cuenta,importe:1250,folio:'0000001700'}),b=await S.individual({beneficiario:pn.nombre,cuenta:pn.cuenta,importe:1450,folio:'0000001500'});
   await h.elegirArchivos([{name:'I_PAULA.pdf',buffer:a},{name:'I_NORMA.pdf',buffer:b}]);
   srv.falla({fn:'control_importacion_bancaria',accion:'CONFIRMAR',tipo:'despues',error:{code:null,message:'TypeError: Failed to fetch'}});
   if(await q('[data-bh="subidos-lote"]').count())await h.clic('[data-bh="subidos-lote"]');
   const p1=await srv.pagosDe(17),p2=await srv.pagosDe(15),est=(await h.texto('[data-bh-pendientes-estado]'))||'';
   rev('I.1','Respuesta perdida: se recupera lo guardado sin duplicar (un pago aplicado por persona)',p1.length===1&&Number(p1[0].aplicado)===1250&&p2.length===1&&Number(p2[0].aplicado)===1450,JSON.stringify({p1,p2}));
   rev('I.2','El resultado no cuenta como fallida la operación que sí se guardó',/fallidas 0/.test(est),est.replace(/\s+/g,' ').slice(0,300)+' · '+await h.mensaje());
  });
  // ------------------------------------------------------------------------------------------------ J. reintentos de vista previa y Resolver operación
  await seccion('J Vista previa con error, Resolver operación con error y cambio de trabajador',async()=>{
   // Premisa (2.ª vuelta, H8): las casillas ya no invalidan la vista previa. El error del diálogo se provoca con la vista previa
   // aún sin construir: dos fallas inyectadas, la de la vista previa automática y la de la fila que pide «Resolver operación».
   const os=S.persona(16),pdf=await S.individual({beneficiario:os.nombre,cuenta:os.cuenta,importe:1350,folio:'0000001600'});
   srv.falla({fn:'control_importacion_bancaria',accion:'PREVISUALIZAR',tipo:'antes',veces:2,error:{code:null,message:'Error de red simulado'}});
   await h.elegirArchivos([{name:'J_OSCAR.pdf',buffer:pdf}]);
   const al=await h.texto('[data-bh-previa-estado="ERROR"]');rev('J.1','Vista previa fallida: alerta con el motivo y «Reintentar»',/Error de red simulado/.test(al||'')&&await q('[data-bh-previa-estado="ERROR"] [data-bh="previa"]').count()===1,al);
   await q('[data-bh="resolver"]').first().click();await page.waitForSelector('#modals [data-br-estado="ERROR"],#modals [data-br-estado="LISTO"]',{timeout:20000});
   const err=await page.locator('#modals [data-br-estado="ERROR"]').count();rev('J.3','Resolver operación: error visible en el diálogo con «Reintentar»',err===1,await page.locator('#modals [data-br-estado]').innerText().catch(()=>null));
   if(err){await page.locator('#modals [data-br-reintentar]').click();await page.waitForSelector('#modals [data-br-estado="LISTO"]',{timeout:20000}).catch(()=>{});}
   rev('J.4','«Reintentar» del diálogo carga la operación',await page.locator('#modals [data-br-estado="LISTO"]').count()===1);
   await page.locator('#modals .overlay:last-child .x').click();await S.espera(150);
   const al2=await q('[data-bh-previa-estado="ERROR"] [data-bh="previa"]').count();nota('J.2a','Alerta de la vista previa tras cerrar el diálogo: '+(al2?'sigue visible':'ya no está'));
   if(al2)await h.clic('[data-bh-previa-estado="ERROR"] [data-bh="previa"]');else await page.locator('#modals .m-foot [data-bh="previa"]').click().then(()=>h.inactivo());
   let f=(await filas())[0];rev('J.2','«Reintentar» construye la vista previa completa',f?.resultado==='Listo para conciliar'&&!(await page.$eval('#modals [data-bh="confirmar"]',b=>b.disabled)),JSON.stringify(f));
   // Cambiar el trabajador a otra persona: no debe quedar lista sin cotejo.
   await q('[data-bh="resolver"]').first().click();await page.waitForSelector('#modals [data-br-estado="LISTO"]',{timeout:20000});
   const ana=S.persona(1);await page.selectOption('#modals [data-br-fuente]','');await page.selectOption('#modals [data-br-trabajador]',ana.id);await page.locator('#modals [data-br-guardar]').click();await S.espera(300);await h.inactivo();
   nota('J.4b','Mensaje tras guardar: '+(await page.locator('#modals [data-br-mensaje]').innerText().catch(()=>'(diálogo cerrado)'))+' · '+await h.mensaje());
   f=(await filas())[0];const lt=await page.$eval('#modals [data-bh="lote"]',x=>x.textContent.trim());
   rev('J.5','Elegir otro trabajador (ANA) para la transferencia de OSCAR: «Revisar identidad / cuenta» y fuera del lote',/Revisar identidad/.test(f?.resultado||'')&&/\(0\)/.test(lt),JSON.stringify(f)+' · '+lt);
   await q('[data-bh="resolver"]').first().click();await page.waitForSelector('#modals [data-br-estado="LISTO"]',{timeout:20000});
   await page.selectOption('#modals [data-br-fuente]','');await page.selectOption('#modals [data-br-trabajador]',os.id);await page.selectOption('#modals select[data-br-estado]','RECHAZADO');await page.locator('#modals [data-br-guardar]').click();await S.espera(300);await h.inactivo();
   f=(await filas())[0];rev('J.6','Cambiar «Estado bancario» a RECHAZADO en el diálogo: la operación deja de estar lista',!/Listo/.test(f?.resultado||''),JSON.stringify(f));
   const pg=await srv.pagosDe(1);rev('J.7','Ningún pago nuevo para ANA por la transferencia de OSCAR',pg.filter(p=>p.folio_lote==='0000001600').length===0,JSON.stringify(pg));
  });
  // ------------------------------------------------------------------------------------------------ E. plegables durante el repintado
  await seccion('E Plegables abiertos durante actualizaciones',async()=>{
   const det=page.locator('#modals [data-bh-pendientes] details').first();
   if(await det.count()){await det.locator('summary').click();const a=await det.evaluate(d=>d.open);await h.clic('[data-bh="contexto"]');
    const b=await page.locator('#modals [data-bh-pendientes] details').first().evaluate(d=>d.open).catch(()=>null);
    nota('E.1','«Ver originales pendientes» abierto: '+a+' → tras actualizar secciones: '+b);}
  });
  // ------------------------------------------------------------------------------------------------ F. cerrar y volver a abrir
  await seccion('F Cerrar (× y «Cerrar») y volver a abrir',async()=>{
   await page.locator('#modals .m-head [data-bh="cerrar"]').click();await S.espera(200);
   rev('F.1','«×» cierra el modal',await page.locator('#modals [data-bh-mensaje]').count()===0);
   await h.abrirImportador();rev('F.2','Al volver a abrir desde el menú, Semana = «Varios periodos» (premisa H2)',await page.$eval('#modals [data-bh-semana]',e=>e.value)==='',await page.$eval('#modals [data-bh-semana]',e=>e.value));
   const p=await h.texto('[data-bh-pendientes]');nota('F.3','Panel de pendientes al reabrir (S37): '+(p||'').replace(/\s+/g,' ').slice(0,300));
   await page.locator('#modals .m-foot [data-bh="cerrar"]').click();await S.espera(200);rev('F.4','«Cerrar» (pie) cierra el modal',await page.locator('#modals [data-bh-mensaje]').count()===0);
  });
  // ------------------------------------------------------------------------------------------------ G. permisos
  await seccion('G Cuenta sin escritura',async()=>{
   const cuenta=async()=>(await srv.sql(`select (select count(*) from public.pagos where obra_id=$1)::int p,(select count(*) from public.control_importaciones_bancarias where obra_id=$1)::int o,
    (select coalesce(sum(revision),0) from public.control_importaciones_bancarias where obra_id=$1)::int r,(select count(*) from public.control_banco_resoluciones where obra_id=$1)::int s`,[S.OB]))[0];
   const antes=await cuenta();
   await page.reload({waitUntil:'load'});await page.waitForFunction(()=>window.PLATINUM_IMPORTACION_BANCARIA&&typeof sb!=='undefined'&&sb,null,{timeout:30000});
   await h.sesion({usuario:S.U_LECTURA});await h.abrirImportador();
   await page.selectOption('#modals [data-bh-semana]','36');await S.espera(600);await h.inactivo();await aplicarSiFalta();
   const st=await page.evaluate(()=>({fi:document.querySelector('#modals [data-bh-files]')?.disabled,m:document.querySelector('#modals [data-bh-files-estado]')?.textContent,conf:document.querySelector('#modals .m-foot [data-bh="confirmar"]')?.disabled,
    pend:[...document.querySelectorAll('#modals [data-bh="pendientes-lote"],#modals [data-bh="abrir-original"]')].map(b=>b.disabled),ant:!!document.querySelector('#modals [data-bh-anterior]')}));
   rev('G.1','Sin escritura: selector de archivos inhabilitado con motivo de permisos',st.fi&&/sólo consulta/.test(st.m||''),JSON.stringify(st));
   rev('G.2','Sin escritura: «Registrar lo listo» y «Abrir» inhabilitados; sin «Recuperar originales»',st.pend.every(Boolean)&&!st.ant,JSON.stringify(st));
   const [fc]=await Promise.all([page.waitForEvent('filechooser',{timeout:800}).catch(()=>null),page.locator('#modals [data-bh-files]').click({timeout:800,force:true}).catch(()=>null)]);
   rev('G.3','Sin escritura: el diálogo de archivos no abre',!fc);
   const ops=await page.$$eval('#modals [data-bh-archivo] option',os=>os.filter(o=>o.value).map(o=>({v:o.value,t:o.textContent})));
   const g=ops.find(o=>/D_CARLA/.test(o.t))||ops[0];
   if(g){await page.selectOption('#modals [data-bh-archivo]',g.v);await S.espera(200);await h.inactivo();}
   const ctr=await h.controles();
   const visibles=ctr.filter(c=>!c.disabled&&/completar|resolver|reprocesar|lote|confirmar|reanudar|todas|sel/.test(c.data));
   nota('G.4','Controles de escritura habilitados para la cuenta sin escritura (original abierto): '+JSON.stringify(visibles));
   for(const sel of ['[data-bh="lote"]','[data-bh="confirmar"]','[data-bh="resolver"]','[data-bh-todas]','[data-bh-sel="0"]']){const l=q(sel).first();if(await l.count()&&!(await l.isDisabled()))await l.click().catch(()=>{});await S.espera(150);}
   await page.locator('#modals [data-bh-lectura] details summary',{hasText:'Lectura por página'}).click().catch(()=>{});
   const comp=q('[data-bh="completar"]').first();const hayComp=await comp.count()&&!(await comp.isDisabled());
   if(hayComp){await comp.click().catch(()=>{});await S.espera(300);await h.inactivo();}
   rev('G.5','«Completar sólo esta página» inhabilitado para la cuenta sin escritura',!hayComp,'habilitado: '+hayComp+' · mensaje: '+await h.mensaje());
   const despues=await cuenta();rev('G.6','La cuenta sin escritura no cambia nada en el servidor',JSON.stringify(antes)===JSON.stringify(despues),JSON.stringify({antes,despues})+' · rechazos 42501: '+srv.llamadas.filter(x=>x.usuario===S.U_LECTURA&&x.error?.code==='42501').map(x=>x.accion).join(','));
  });
 }finally{
  if(h.errores.length)rev('Z','Sin errores de página',false,JSON.stringify(h.errores.slice(0,8)));
  const pas=res.filter(r=>r.ok===true).length,fal=res.filter(r=>r.ok===false).length;
  console.log(`\nREVISOR banco contexto (${REF}${MIGRAR?'':' · sin migración'}): ${pas} PASS · ${fal} FAIL · ${res.filter(r=>r.ok===null).length} notas`);
  if(SALIDA)fs.writeFileSync(SALIDA,JSON.stringify({ref:REF,migracion:MIGRAR,resultados:res,dialogos:h.dialogos},null,1));
  await h.cerrar();await base.db.close();process.exitCode=fal?1:0;
 }
})().catch(e=>{console.error(e);process.exit(2);});
