// Copia local, datos ficticios y Supabase simulado. Ninguna petición de red permitida.
const chromium=require('./soporte_librerias.cjs').chromiumOmitible('test_formulario_trabajador');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const http=require('node:http');
const dir=path.resolve('tmp/qa_formulario_20261007');fs.mkdirSync(dir,{recursive:true});
// Servidor estático local (127.0.0.1): el paquete lleva integrity+crossorigin y no carga desde file://. Todo lo externo se aborta.
let BASE='';
function servidor(){return new Promise(res=>{const raiz=path.resolve('.'),tipos={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.webp':'image/webp','.ico':'image/x-icon'};
  const s=http.createServer((q,r)=>{const u=decodeURIComponent(new URL(q.url,'http://local').pathname),f=path.join(raiz,path.normalize(u==='/'?'/index.html':u));
    if(!f.startsWith(raiz+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}
    r.writeHead(200,{'content-type':tipos[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
  s.listen(0,'127.0.0.1',()=>{BASE='http://127.0.0.1:'+s.address().port;res(s);});});}
async function preparar(page){
  await page.route(u=>!String(u).startsWith(BASE+'/'),r=>r.abort());
  await page.goto(BASE+'/index.html',{waitUntil:'load'});
  await page.evaluate(()=>{
    document.querySelectorAll('.gate').forEach(e=>e.classList.add('hide'));$('scr-app').classList.remove('hide');
    USER={id:'qa-admin',email:'admin@example.test'};PUEDE_EDITAR_TRABAJADORES=true;
    OBRAS=[{id:'obra',nombre:'INFONAVIT SAN CRISTOBAL',empresa_codigo:'PLATINUM',tipo:'OBRA',registro_patronal:'B6918617105',prima_rt:7.5,fecha_inicio:'2026-03-30'},{id:'jire',nombre:'OBRA BANCOMER',empresa_codigo:'JIRE',tipo:'OBRA'}];OBRA=OBRAS[0];EMPRESA_ACTIVA='PLATINUM';CFGEMP={tabulador:{'AYUDANTE GENERAL':362},contrato_empresa_PLATINUM:{tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:'2026-12-31'}};ES_ADMIN=true;
    CONTRATISTAS=[{nombre:'MG'},{nombre:'ARACELI'}];CUADS=[{id:'cuad',obra_id:'obra',contratista:'MG',nombre:'MG GENERAL',activa:true}];
    WORKERS=[{id:'worker',obra_id:'obra',no_trab:12,primer_apellido:'VAZQUEZ',segundo_apellido:'RODRIGUEZ',nombres:'EMILIO',estatus:'ACTIVO',contratista:'MG',id_cuadrilla:'cuad',puesto:'AYUDANTE GENERAL',turno:'DIURNO',funciones:'APOYO',fecha_alta:'2026-09-01',fecha_reingreso:null,fecha_baja:null,semana_ingreso:'NOMINA 23',periodo_pago:'SEMANAL',tipo_contrato:'OBRA DETERMINADA',fecha_fin_contrato:null,sd:362,sdi:380,sal_semanal:2400,curp:'VAZR900101HHGZDX09',rfc:'VAZR900101AB1',nss:'11909012343',fecha_nacimiento:'1990-01-01',genero:'MASCULINO',estado_civil:'SOLTERO',escolaridad:'PREPA',nacionalidad:'MEXICANA',edo_nacimiento:'HIDALGO',direccion:'DOMICILIO DE PRUEBA',cp:'42086',telefono:'5555555555',correo:'qa@example.test',beneficiario:'PERSONA DE PRUEBA',benef_parentesco:'MADRE',benef_telefono:'5555555555',benef_porcentaje:100,cuenta:'1234567890',clabe:'',banco:'BBVA',forma_pago:'TRANSFERENCIA',observaciones:'OBSERVACION DE PRUEBA',movimiento_imss:'ALTA CON ACUSE',fecha_mov_imss:'2026-09-01',registro_patronal:'B6918617105',prima_rt:4.12345,updated_at:'2026-10-07T00:00:00Z',docs:{'INE':'ENTREGADO','SOLICITUD DE EMPLEO':'NO APLICA','DATO_LEGADO':'CONSERVAR'},drive_link:'https://drive.google.com/qa'}];
    CHEQUES=[];DESC=[];VAC=[];ACTAS=[];NOM=[];PAGOS=[];ALTAS_CORTAS=[];
    DOCSX=[{id:'acuse',trabajador_id:'worker',categoria:'ACUSE_IMSS',subtipo:'ALTA',fecha_doc:'2026-09-01',nombre_archivo:'acuse-prueba.pdf'}];
    window.qaWrites=[];window.qaToasts=[];window.qaError=null;window.qaZero=false;
    toast=(m,t)=>window.qaToasts.push({m,t});loadObraData=async()=>true;refreshCounts=async()=>{};cpAvisaAlta=async()=>{};refrescaDocsDe=async()=>0;refrescaPagosDe=async()=>0;
    cargaPermisos=async()=>{};
    // Cliente simulado: lecturas acotadas desde WORKERS en memoria; escrituras registradas en qaWrites. Sin red.
    sb={auth:{getSession:async()=>({data:{session:{user:USER}},error:null}),getUser:async()=>({data:{user:USER},error:null})},rpc:async()=>({data:null,error:null}),storage:{from:()=>({})},channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){},
      from:table=>{let payload,op,filters={};const q={update:v=>{payload=v;op='update';return q;},insert:v=>{payload=v;op='insert';return q;},eq:(k,v)=>{filters[k]=v;return q;},
        in:()=>q,or:()=>q,is:()=>q,neq:()=>q,gte:()=>q,lte:()=>q,gt:()=>q,lt:()=>q,not:()=>q,ilike:()=>q,order:()=>q,limit:()=>q,select:()=>q,maybeSingle:()=>q._run().then(r=>({...r,data:r.data?.[0]||null})),single:()=>q,
        range:()=>q._run(),then:(res,rej)=>q._run().then(res,rej),
        _run:async()=>{
          if(!op){const filas=table==='cuadrillas'?CUADS.filter(x=>Object.entries(filters).every(([k,v])=>x[k]===v||k==='obra_id')):table==='trabajadores'?WORKERS.filter(w=>Object.entries(filters).every(([k,v])=>(k==='eliminado'?!!w[k]:w[k])===v)):[];return {data:structuredClone(filas),error:null};}
          window.qaWrites.push({table,payload:structuredClone(payload),op,filters});
          if(window.qaGate)await new Promise(r=>window.qaRelease=r);
          return {data:window.qaZero?[]:[{...(op==='insert'?{}:WORKERS.find(w=>w.id===filters.id)),...payload,id:op==='insert'?'created':filters.id,updated_at:'2026-10-07T01:00:00Z'}],error:window.qaError};
        }};return q;}};
    initSidebar();NAV_STEP='trabajadores';$('scr-app').setAttribute('data-nav','trabajadores');renderTable();
  });
}
// Atajo como lo usaría una persona: guía lateral en escritorio, selector «Ir a» en celular. Nunca es obligatorio.
async function irA(page,bloque){
  if(await page.locator('#wf-ir-'+bloque).isVisible())await page.locator('#wf-ir-'+bloque).click();
  else await page.locator('#wf-seccion-select').selectOption(bloque);
  await page.locator('#wf-b-'+bloque).waitFor({state:'visible'});
}
async function dimensiones(page){return page.evaluate(()=>{
  const modal=document.querySelector('.worker-form'),body=$('worker-form-body'),r=modal.getBoundingClientRect();
  const footer=modal.querySelector('.m-foot').getBoundingClientRect();
  return {x:r.x,right:r.right,bottom:r.bottom,width:r.width,viewport:innerWidth,height:innerHeight,footer:footer.bottom,bodyScroll:body.scrollWidth,bodyClient:body.clientWidth};
});}
async function run(){
  const windows='C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({...(fs.existsSync(windows)?{executablePath:windows}:{}),headless:true}),local=await servidor();
  let runs=0;
  try{
    for(const [width,height] of [[1366,768],[1920,1080],[3840,2160],[768,1024],[390,844]])for(const theme of ['dark','light']){
      const page=await browser.newPage({viewport:{width,height}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
      await preparar(page);await page.evaluate(t=>{document.documentElement.setAttribute('data-theme',t);openForm('worker');},theme);
      await page.waitForFunction(()=>['.overlay','.worker-form'].every(s=>Number(getComputedStyle(document.querySelector(s)).opacity)>=.999));
      assert.equal(await page.locator('.wf-bloque').count(),9);assert.equal(await page.locator('.wf-bloque:visible').count(),9,'Captura continua: todos los bloques visibles');
      assert(await page.locator('#save-btn').isVisible(),'Guardar visible desde el inicio');assert.equal(await page.locator('#wf-next,#wf-back,.wf-panel').count(),0,'Sin pasos');
      const ids=await page.locator('.worker-form [id]').evaluateAll(es=>es.map(e=>e.id));assert.equal(new Set(ids).size,ids.length,'IDs duplicados');
      assert.equal(await page.locator('#f-movimiento_imss,#f-fecha_mov_imss,#f-rp_trab,#f-prima_trab').count(),0,'IMSS no se amontona en el registro');
      assert.equal(await page.locator('#f-obra_id option[value="jire"]').count(),0,'La selección conserva separación de razón social');
      assert.equal(await page.locator('#f-id_cuadrilla').inputValue(),'cuad');
      const payload=await page.evaluate(()=>collectForm());
      assert.equal(payload.docs.INE,'ENTREGADO');assert.equal(payload.docs['SOLICITUD DE EMPLEO'],'NO APLICA');assert.equal(payload.docs.DATO_LEGADO,'CONSERVAR');
      for(const k of ['movimiento_imss','fecha_mov_imss','registro_patronal','prima_rt'])assert(!Object.hasOwn(payload,k),'Edición general debe omitir '+k);
      for(const k of ['contratista','id_cuadrilla','puesto','funciones','turno','fecha_alta','semana_ingreso','periodo_pago','sd','sdi','sal_semanal','curp','rfc','nss','direccion','cp','telefono','correo','beneficiario','benef_parentesco','benef_telefono','benef_porcentaje','cuenta','clabe','banco','forma_pago','observaciones','drive_link']){
        const original=await page.evaluate(k=>WORKERS[0][k],k);assert.equal(payload[k],original,`Dato alterado al reorganizar: ${k}`);
      }
      const m=await dimensiones(page);assert(m.x>=-1&&m.right<=width+1&&m.bottom<=height+1&&m.footer<=height+1&&m.bodyScroll<=m.bodyClient+1,JSON.stringify(m));
      await page.screenshot({path:path.join(dir,`${width}_${theme}_asignacion.png`)});
      await irA(page,'identidad');await page.locator('#f-nombres').fill('EMILIO EDITADO');await irA(page,'documentos');await irA(page,'personales');assert.equal(await page.locator('#f-nombres').inputValue(),'EMILIO EDITADO','Los atajos no pierden datos');
      await page.screenshot({path:path.join(dir,`${width}_${theme}_datos.png`)});
      await irA(page,'documentos');assert.equal(await page.locator('#wf-documentos select').count(),0);assert.equal(await page.locator('#wf-documentos input[type="checkbox"]').count(),14);
      assert(await page.locator('#save-btn').isVisible());
      await page.locator('#doc-ent-SOLICITUDDEEMPLEO').check();assert.equal(await page.locator('#doc-na-SOLICITUDDEEMPLEO').isChecked(),false);assert.equal(await page.locator('#doc-SOLICITUDDEEMPLEO').inputValue(),'ENTREGADO');
      await page.locator('#doc-ent-SOLICITUDDEEMPLEO').uncheck();assert.equal(await page.locator('#doc-SOLICITUDDEEMPLEO').inputValue(),'PENDIENTE');
      await page.locator('#doc-na-SOLICITUDDEEMPLEO').check();assert.equal(await page.locator('#doc-SOLICITUDDEEMPLEO').inputValue(),'NO APLICA');
      assert((await page.locator('#wf-review').innerText()).includes('EMILIO EDITADO'));
      await page.screenshot({path:path.join(dir,`${width}_${theme}_documentos.png`)});
      await page.locator('#save-btn').click();await page.waitForFunction(()=>!document.querySelector('.worker-form'),null,{timeout:5000}).catch(async()=>{throw new Error('No cerró tras guardar: '+JSON.stringify(await page.evaluate(()=>qaToasts)));});
      const writes=await page.evaluate(()=>qaWrites);assert.equal(writes.length,1);assert.equal(writes[0].op,'update');assert.equal(writes[0].filters.id,'worker');assert.equal(writes[0].payload.nombres,'EMILIO EDITADO');
      assert(!Object.hasOwn(writes[0].payload,'movimiento_imss'));assert(!Object.hasOwn(writes[0].payload,'registro_patronal'));
      assert.deepEqual(errors,[]);runs++;await page.close();
    }
    // Validación oculta, error de guardado, doble clic, alta incompleta y rol consulta.
    const page=await browser.newPage({viewport:{width:1366,height:768}});await preparar(page);await page.evaluate(()=>openForm('worker'));
    await page.locator('#f-nombres').fill('');await irA(page,'documentos');await page.locator('#save-btn').click();assert(await page.locator('#wf-error-msg').isVisible());assert(await page.locator('#f-nombres').isVisible());assert.equal(await page.evaluate(()=>document.activeElement.id),'f-nombres');assert.equal(await page.evaluate(()=>qaWrites.length),0);
    await page.locator('#f-nombres').fill('EMILIO');await irA(page,'documentos');await page.evaluate(()=>qaError={message:'error simulado'});await page.locator('#save-btn').click();assert(await page.locator('.worker-form').isVisible());assert.equal(await page.locator('#save-btn').isEnabled(),true);assert.equal(await page.locator('#f-nombres').inputValue(),'EMILIO');
    await page.evaluate(()=>{qaError=null;qaGate=true;qaWrites=[];saveWorker('worker');});await page.waitForFunction(()=>typeof qaRelease==='function');await page.evaluate(()=>saveWorker('worker'));assert.equal(await page.evaluate(()=>qaWrites.length),1);await page.evaluate(()=>{qaGate=false;qaRelease();});await page.waitForFunction(()=>!$('worker-form-body'));
    await page.evaluate(()=>{qaWrites=[];openForm(null);});await page.locator('#f-nombres').fill('ALTA PENDIENTE');await page.locator('#save-btn').click();const newWrite=await page.evaluate(()=>qaWrites[0]);assert.equal(newWrite.op,'insert');assert.equal(newWrite.payload.estatus,'PENDIENTE');assert.equal(newWrite.payload.movimiento_imss,'SIN MOVIMIENTO');assert.equal(newWrite.payload.cuenta,'CREAR');
    await page.evaluate(()=>{qaWrites=[];openDetail('worker');openIMSSWorker('worker');});assert.equal(await page.locator('#imss-rp').inputValue(),'B6918617105');await page.waitForFunction(()=>[...document.querySelectorAll('.overlay,.modal')].every(e=>Number(getComputedStyle(e).opacity)>=.999));await page.screenshot({path:path.join(dir,'control_imss.png')});
    await page.locator('#imss-mov').selectOption('ALTA PRESENTADA');await page.locator('#imss-save').click();const imss=await page.evaluate(()=>qaWrites[0]);assert.equal(imss.filters.id,'worker');assert.equal(imss.filters.obra_id,'obra');assert.equal(imss.filters.updated_at,'2026-10-07T00:00:00Z');assert.equal(imss.payload.movimiento_imss,'ALTA PRESENTADA');assert(!Object.hasOwn(imss.payload,'nombres'));
    await page.evaluate(()=>{qaWrites=[];openIMSSWorker('worker');qaZero=true;});await page.locator('#imss-mov').selectOption('ALTA CON ACUSE');await page.locator('#imss-save').click();await page.waitForFunction(()=>!$('imss-save').disabled&&/No se guardó/.test(qaToasts.at(-1).m));assert((await page.evaluate(()=>qaToasts.at(-1).m)).includes('tu usuario no puede modificarlo'));await page.evaluate(()=>{closeModal2();closeModal();USER.email='consulta@example.test';ES_ADMIN=false;PUEDE_EDITAR_TRABAJADORES=false;qaWrites=[];openForm(null);});assert.equal(await page.locator('.worker-form').count(),0);await page.evaluate(()=>saveWorker(null));assert.equal(await page.evaluate(()=>qaWrites.length),0);
    await page.close();
    // Baja/reingreso y cancelación: no se pierde información ni se confirma una escritura vacía.
    const extra=await browser.newPage({viewport:{width:390,height:844}});await preparar(extra);
    await extra.evaluate(()=>{Object.assign(WORKERS[0],{estatus:'BAJA',fecha_baja:'2026-09-28',monto_finiquito:1234.56,motivo_baja:MOTIVOS_BAJA[0]});openForm('worker');});
    let p=await extra.evaluate(()=>collectForm());assert.equal(p.fecha_baja,'2026-09-28');assert.equal(p.monto_finiquito,1234.56);
    assert(await extra.locator('#f-fecha_baja').isVisible());assert(await extra.locator('#f-monto_finiquito').isVisible());
    let m=await dimensiones(extra);assert(m.bodyScroll<=m.bodyClient+1,JSON.stringify(m));
    await extra.evaluate(()=>{closeModal(true);Object.assign(WORKERS[0],{estatus:'ACTIVO',fecha_reingreso:'2026-10-05'});openForm('worker');});
    p=await extra.evaluate(()=>collectForm());assert.equal(p.fecha_reingreso,'2026-10-05');assert.equal(p.fecha_baja,'2026-09-28');assert(!Object.hasOwn(p,'monto_finiquito'));
    await extra.locator('#f-contratista').fill('MG EDITADO');extra.once('dialog',d=>d.dismiss());await extra.locator('.worker-form .x').click();assert(await extra.locator('.worker-form').isVisible());assert.equal(await extra.locator('#f-contratista').inputValue(),'MG EDITADO');
    extra.once('dialog',d=>d.accept());await extra.locator('.worker-form .x').click();assert.equal(await extra.locator('.worker-form').count(),0);assert.equal(await extra.evaluate(()=>qaWrites.length),0);
    await extra.evaluate(()=>{openForm('worker');qaZero=true;});await extra.locator('#f-funciones').fill('FUNCIONES EDITADAS');await extra.locator('#save-btn').click();await extra.waitForFunction(()=>qaToasts.length&&!$('save-btn').disabled);assert(await extra.locator('.worker-form').isVisible());assert.equal(await extra.locator('#f-funciones').inputValue(),'FUNCIONES EDITADAS');assert(/No se guardó: el registro cambió, se movió de centro o tu usuario no puede modificarlo/.test(await extra.evaluate(()=>qaToasts.at(-1).m)),'Edición sin fila confirmada: no sobrescribe');
    await extra.close();console.log(JSON.stringify({visual:runs,phases:3,preserved:'datos, documentos, IMSS y registro patronal',flow:'alta/edición/baja/reingreso/cancelación/validación/error/doble clic/consulta/control IMSS',screenshots:dir}));
  }finally{await browser.close();local.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
