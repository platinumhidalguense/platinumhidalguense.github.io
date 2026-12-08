// REVISOR independiente (08/12/2026) · comprobantes bancarios: casos puntuales con base y navegador propios.
//  K1 Razón social JIRE → PLATINUM: el selector Semana conserva el calendario NOI del centro JIRE.
//  K2 Calendario NOI caído al elegir la razón social JIRE: el contexto nunca se aplica y el selector de archivos queda
//     «Actualizando el contexto elegido…» sin fin.
//  K3 Lector complementario que devuelve a la empresa ordenante como beneficiaria: la propuesta la acepta y, si la persona
//     marca la fila y usa «Confirmar importación y conciliación», se registra un pago EXITOSO a nombre de la empresa.
// App real en Chromium + servidor bancario en PGlite (ver test_revisor_banco_soporte.cjs). Datos sintéticos.
'use strict';
const S=require('./test_revisor_banco_soporte.cjs');
if(!S.disponible()){console.log('ALCANCE PÚBLICO test_revisor_banco_casos: faltan copias privadas o la migración 20261208150000.');process.exit(0);}
const REF=process.env.RV_REF||'actual',MIGRAR=process.env.RV_MIG!=='0';let pas=0,fal=0;
const rev=(id,control,ok,detalle)=>{ok?pas++:fal++;console.log((ok?'PASS ':'FAIL ')+id+' · '+control+(ok||detalle==null?'':' · '+String(detalle).slice(0,400)));};
async function sesion(fn){const base=await S.crearBase({migracion:MIGRAR});const srv=S.crearServidor(base);const h=await S.iniciar({servidor:srv});
 try{await h.cargar();await h.sesion();await h.abrirImportador();await fn(h,srv,h.page);}finally{await h.cerrar();await base.db.close();}}
const estado=page=>page.evaluate(()=>({archivos:document.querySelector('#modals [data-bh-files]')?.disabled?'inhabilitado':'habilitado',motivo:document.querySelector('#modals [data-bh-files-estado]')?.textContent??null,mensaje:document.querySelector('#modals [data-bh-mensaje]')?.textContent}));
(async()=>{
 await sesion(async(h,srv,page)=>{
  const sem=()=>page.$$eval('#modals [data-bh-semana] option',os=>({n:os.length,ejemplo:os[1]?.textContent.trim().slice(0,70)}));
  const antes=await sem();
  await page.selectOption('#modals [data-bh-empresa]','JIRE');await S.espera(800);await h.inactivo();
  await page.selectOption('#modals [data-bh-empresa]','PLATINUM');await S.espera(800);await h.inactivo();
  const despues=await sem();
  rev('K1','Al regresar de JIRE a PLATINUM el selector Semana vuelve a S1–S53',despues.n===antes.n&&/^S\d+$/.test(despues.ejemplo||''),JSON.stringify({antes,despues}));
 });
 await sesion(async(h,srv,page)=>{
  const orig=srv.atender;srv.atender=async(t,c)=>{const j=JSON.parse(c);if(t==='rpc'&&j.nombre==='control_periodos_nomina')return JSON.stringify({data:null,error:{code:'57014',message:'canceling statement due to statement timeout'}});return orig(t,c);};
  const c0=srv.cuenta('control_importacion_contexto','CONTEXTO');
  await page.selectOption('#modals [data-bh-empresa]','JIRE');await S.espera(5000);
  const st=await estado(page),c1=srv.cuenta('control_importacion_contexto','CONTEXTO')-c0;
  rev('K2','Si el calendario NOI no responde, el contexto se aplica igualmente o el motivo lo dice (no «Actualizando…» sin fin)',c1>0||!/Actualizando/.test(st.motivo||''),JSON.stringify({...st,contexto_nuevas:c1,tras_ms:5000}));
 });
 await sesion(async(h,srv,page)=>{
  srv.iaResponder=()=>({status:200,body:{ok:true,tipo_documento:'INDIVIDUAL',registros:[{titular:S.EMPRESA,cuenta:'5200000000008888',importe:3000,estado:'EXITOSA',fecha:'2026-12-04',evidencia_importe:'3,000.00'}]}});
  await page.selectOption('#modals [data-bh-semana]','36');await S.espera(600);await h.inactivo();
  if(await page.$eval('#modals [data-bh-files]',e=>e.disabled))await h.clic('[data-bh="contexto"]');
  await h.elegirArchivos([{name:'EMPRESA_BENEF.pdf',buffer:await S.individual({beneficiario:S.EMPRESA,cuenta:'5200000000008888',importe:3000,folio:'0000000603'})}]);
  const prop=await srv.sql(`select propuesta->'records'->0->>'titular' t,propuesta->'paginas'->0->>'pendiente' p from public.control_importaciones_bancarias where nombre='EMPRESA_BENEF.pdf'`);
  rev('K3a','La lectura complementaria no puede dejar a la empresa ordenante como beneficiaria',!/EMPRESA/.test(prop[0]?.t||''),JSON.stringify(prop));
  await h.clic('[data-bh-sel="0"]');await page.locator('#modals .m-foot [data-bh="previa"]').click();await S.espera(200);await h.inactivo();await h.clic('[data-bh="confirmar"]');
  const pg=await srv.sql(`select titular,trabajador_id,importe::text,estado,(select string_agg(estado,',') from public.control_banco_resoluciones r where r.pago_id=p.id) res from public.pagos p where obra_id=$1 and titular ilike '%EMPRESA%'`,[S.OB]);
  rev('K3b','Marcar la fila y confirmar no registra un pago a nombre de la empresa',pg.length===0,JSON.stringify(pg));
 });
 console.log(`\nREVISOR banco casos (${REF}${MIGRAR?'':' · sin migración'}): ${pas} PASS · ${fal} FAIL`);process.exitCode=fal?1:0;
})().catch(e=>{console.error(e);process.exit(2);});
