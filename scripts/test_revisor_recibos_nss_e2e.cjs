// REVISOR independiente (08/12/2026), caso NSS «Formato visual inválido en nss» (2026-12-08.2): recorrido por la interfaz
// REAL en Chromium contra PGlite con control_recibo_libre (copia privada) y los VALIDADORES DE PRODUCCIÓN (copias privadas
// recibo_libre_validar_legado_20261120 / recibo_libre_validar, md5 verificado), con y sin la migración privada
// 20261208120000. gemini-extract es un doble que responde como la función v10 (HTTP 422 «Formato visual inválido en X»).
// Datos 100 % sintéticos. Uso: NODE_PATH=$PWD/scripts/node_modules node scripts/test_revisor_recibos_nss_e2e.cjs [N1 …]
'use strict';
const fs=require('node:fs');
const R=require('./test_revisor_recibos_soporte.cjs');
if(!R.disponible()||!fs.existsSync(R.FX_NSS)||!fs.existsSync(R.MIG_NSS)){console.log('ALCANCE PÚBLICO revisor NSS e2e: faltan copias privadas o la migración 20261208120000.');process.exit(0);}
if(!R.cargarPlaywright()){console.log('ALCANCE PÚBLICO revisor NSS e2e: Playwright no disponible.');process.exit(0);}
const res=[];
const chk=(req,c,m,d)=>{res.push({req,ok:!!c});console.log(`${c?'PASS':'FAIL'} [${req}] ${m}${!c&&d!==undefined?'\n      → obtenido: '+(typeof d==='string'?d:JSON.stringify(d)).slice(0,900):''}`);};
const S36={desde:'2026-11-30',hasta:'2026-12-06',pago:'2026-12-05'},S36p={desde:'30/11/2026',hasta:'06/12/2026'};
const T=R.trabajador,nom=i=>'PERSONA FICTICIA '+String(i).padStart(2,'0'),fichaNss=i=>'12345678'+String(i).padStart(3,'0');
const xml=(i,nss,extra={})=>({name:`${R.EMISOR}_NOM_NOMINA75${String(i).padStart(2,'0')}_8${String(i).padStart(2,'0')}.XML`,buffer:Buffer.from(R.xmlNomina({rfc:T(i).rfc,curp:T(i).curp,nss,uuid:R.uuidDe(i),folio:String(i),...S36,...extra}))});
const pdf=async(i,o={})=>({name:`${R.EMISOR}_NOM_NOMINA75${String(i).padStart(2,'0')}_8${String(i).padStart(2,'0')}.pdf`,buffer:await R.pdfNomina({rfc:T(i).rfc,curp:T(i).curp,uuid:R.uuidDe(i),...S36p,...o})});
const formato=campo=>({__http:{status:422,body:{ok:false,error:'Formato visual inválido en '+campo}}});
const fila=(filas,i)=>filas.find(f=>f.original.includes(`_8${String(i).padStart(2,'0')}.`));
async function escenario(nombre,op,fn){
 console.log('\n=== '+nombre);const base=await R.crearBase({validadores:true,...op}),s=R.crearServidor(base),h=await R.iniciar({servidor:s});
 try{await fn({s,h,base});}catch(e){chk(nombre.split(' ')[0],false,'El escenario terminó con excepción',e.stack||e.message);}
 finally{if(h.errores.length)console.log('   errores de página:',h.errores);await h.cerrar();await base.db.close().catch(()=>{});}
}
const S36ctx={anio:2026,semana:36,periodicidad:'SEMANAL'};
const ESC={
 N0:['N0 copias de producción y migración',{migracionNss:true},async({base})=>{
  chk('N0',base.nss.leg0==='798be1d000e003d458a2fa8ba8e02550'&&base.nss.jire0==='b206b37567b33fab8c094c6dff866492','Validadores locales idénticos a producción (md5 legado 798be1d0…, JIRE b206b375…)',base.nss);
  chk('N0',base.nss.leg!==base.nss.leg0&&base.nss.jire!==base.nss.jire0&&base.avisos.filter(a=>/20261208120000.*ya aplicada/.test(a)).length===2,'Migración NSS aplicada dos veces (segunda: «ya aplicada» en ambos)',{nss:base.nss,avisos:base.avisos});
  if(process.env.RV_MD5_NSS)chk('N0',`${base.nss.leg},${base.nss.jire}`===process.env.RV_MD5_NSS,'md5 tras la migración = los esperados por el autor ('+process.env.RV_MD5_NSS+')',base.nss);
 }],
 N1:['N1 PDF con NSS de 9 dígitos y RFC/CURP correctos',{migracionNss:true},async({s,h})=>{
  await h.abrir(S36ctx);await h.subir([await pdf(1,{nss:'123456789'})]);
  const f=fila(await h.filas(),1),srv=(await s.filas())[0];
  console.log('   fila:',f&&[f.etiqueta,f.trabajador.slice(0,45),f.avisoNss,f.avisosLectura].join(' | '));
  chk('N1',f&&/listos para confirmar/.test(f.etiqueta)&&f.trabajador.includes(nom(1))&&!/Identidad por revisar/.test(f.trabajador),'Queda «Identidad y periodo listos para confirmar» con la identidad (no «Identidad por revisar»)',f);
  chk('N1',/NSS inválido \(9 dígitos\)/.test(f?.avisoNss||''),'Muestra el aviso del NSS inválido (9 dígitos)',f?.avisoNss);
  chk('N1',srv.resultado==='VALIDO'&&s.gemini.length===0,'Servidor VALIDO; sin llamar a Gemini',{srv,gemini:s.gemini});
  await h.clic('[data-rl="lote"]');const docs=await s.documentos();
  chk('N1',docs.length===1&&docs[0].trabajador_id===T(1).id,'Se registra con la identidad correcta',docs);
 }],
 N2:['N2 XML con NSS de 9 dígitos',{migracionNss:true},async({s,h})=>{
  await h.abrir(S36ctx);await h.subir([xml(2,'123456789')]);
  const f=fila(await h.filas(),2);
  chk('N2',f&&/listos para confirmar/.test(f.etiqueta)&&f.trabajador.includes(nom(2))&&/NSS inválido \(9 dígitos\)/.test(f.avisoNss||''),'XML: VALIDO con identidad y aviso_nss',f&&[f.etiqueta,f.trabajador,f.avisoNss]);
  await h.clic('[data-rl="lote"]');const docs=await s.documentos();
  chk('N2',docs.length===1&&docs[0].categoria==='CFDI_NOMINA'&&docs[0].trabajador_id===T(2).id,'Registro CFDI con la identidad correcta',docs);
 }],
 N3:['N3 NSS válido de 11 dígitos distinto (XML y PDF)',{migracionNss:true},async({s,h})=>{
  await h.abrir(S36ctx);await h.subir([xml(3,'99999999999'),await pdf(4,{nss:'99999999998'}),xml(5,'9999-999-9997')]);
  const filas=await h.filas();
  for(const i of [3,4,5]){const f=fila(filas,i);
   chk('N3',f&&f.etiqueta==='Revisión pendiente'&&/contradictorios/i.test(f.resultado)&&!f.confirmar&&!f.incluir,`Archivo ${i}: NSS de 11 dígitos distinto sigue bloqueando («Identificadores contradictorios», sin confirmar)`,f&&[f.etiqueta,f.resultado.slice(0,160)]);}
  chk('N3',(await s.filas()).every(x=>x.resultado==='REVISAR'&&!x.trabajador_id),'Servidor: REVISAR sin trabajador asignado',await s.filas());
 }],
 N4:['N4 NSS ilegible + RFC ilegible',{migracionNss:true},async({s,h})=>{
  s.geminiResponder=b=>formato(b.campos.includes('nss')?'nss':b.campos[0]);
  await h.abrir(S36ctx);await h.subir([await pdf(4,{nss:'12345678X04',rfc:'PRUA9001O1A04'})]);
  const f=fila(await h.filas(),4),srv=(await s.filas())[0];
  console.log('   fila:',f&&[f.etiqueta,f.trabajador.slice(0,40),f.resultado.slice(0,200)].join(' | '),'· gemini:',JSON.stringify(s.gemini));
  chk('N4',f&&f.etiqueta==='Revisión pendiente'&&!f.confirmar&&!f.incluir&&srv.resultado==='REVISAR'&&!srv.trabajador_id,'Sigue bloqueando: «Revisión pendiente», sin identidad ni confirmación',{f,srv});
  chk('N4',s.gemini.length<=2,'Gemini: a lo más 2 solicitudes (sin bucle)',s.gemini);
 }],
 N5:['N5 Gemini rechaza por formato con un solo campo pedido',{migracionNss:true},async({s,h})=>{
  s.geminiResponder=b=>formato(b.campos[0]);
  await h.abrir(S36ctx);await h.subir([await pdf(5,{nss:'12345678X05'})]);
  let f=fila(await h.filas(),5);const g1=s.gemini.slice();
  console.log('   fila:',f&&[f.etiqueta,f.trabajador.slice(0,40),f.avisoNss,JSON.stringify(f.avisosLectura)].join(' | '),'· gemini:',JSON.stringify(g1));
  chk('N5',g1.length===1&&JSON.stringify(g1[0])==='["nss"]','Una sola solicitud a Gemini con [nss]; sin reintento ni bucle',g1);
  chk('N5',f&&/listos para confirmar/.test(f.etiqueta)&&f.trabajador.includes(nom(5)),'NSS ilegible con RFC leído: lista con identidad',f);
  chk('N5',f&&f.avisosLectura.some(x=>/NSS ilegible/.test(x)),'El aviso de lectura «NSS ilegible…» se ve en la fila recién leída',{avisosLectura:f?.avisosLectura,guardado:(await s.sql("select datos->'avisos_lectura' a from platinum_internal.archivo_recibo_periodo"))[0].a});
  await h.clic('[data-rl="releer"]');chk('N5',s.gemini.length===2,'«Releer original» hace exactamente una solicitud más',s.gemini);
  const n=s.llamadas.length;await h.clic('[data-rl="contexto"]');const tras=s.llamadas.slice(n).map(x=>x.accion);
  chk('N5',s.gemini.length===2&&tras.every(a=>a==='CONTEXTO'),'Reabrir el periodo no vuelve a llamar a Gemini ni a releer',{gemini:s.gemini,tras});
  const f2=fila(await h.filas(),5);chk('N5',f2&&f2.avisosLectura.some(x=>/NSS ilegible/.test(x)),'Tras reabrir, el aviso de lectura se ve (viene de lo guardado)',f2?.avisosLectura);
 }],
 N6:['N6 NSS y CURP ilegibles con RFC legible',{migracionNss:true},async({s,h})=>{
  s.geminiResponder=b=>formato(b.campos.includes('nss')?'nss':b.campos[0]);
  await h.abrir(S36ctx);await h.subir([await pdf(6,{nss:'12345678X06',curp:'PRUA9001O1HHGXXX06'})]);
  const f=fila(await h.filas(),6),srv=(await s.filas())[0];
  console.log('   fila:',f&&[f.etiqueta,f.trabajador.slice(0,40),JSON.stringify(f.avisosLectura)].join(' | '),'· gemini:',JSON.stringify(s.gemini),'· servidor:',srv.resultado,srv.trabajador_id);
  chk('N6',s.gemini.length===2&&JSON.stringify(s.gemini[0])==='["curp","nss"]'&&JSON.stringify(s.gemini[1])==='["curp"]','Gemini: [curp,nss] y luego sólo [curp] (2 solicitudes, sin bucle)',s.gemini);
  const av=(await s.sql("select datos->'avisos_lectura' a,datos->>'curp' c from platinum_internal.archivo_recibo_periodo"))[0];console.log('   avisos guardados:',JSON.stringify(av));
  chk('N6',!(av.a||[]).some(x=>/RFC y CURP/.test(x))||!srv.trabajador_id,'Los avisos no afirman «identidad por RFC y CURP» cuando la CURP tampoco se leyó',{avisos:av,identidad:srv.trabajador_id,resultado:srv.resultado});
  console.log('   (dato) identidad asignada sólo por RFC con CURP y NSS ilegibles:',!!srv.trabajador_id);
 }],
 N7:['N7 PDF sin NSS impreso y deducción «SEGURIDAD SOCIAL»',{migracionNss:true},async({s,h})=>{
  await h.abrir(S36ctx);await h.subir([await pdf(7,{nss:null,extra:['D002 SEGURIDAD SOCIAL 345.67']}),await pdf(8,{nss:null,extra:['D002 Cuotas de Seguridad Social 1234.56']})]);
  const filas=await h.filas(),srv=await s.sql("select datos->>'nombre' n,datos->>'nss' nss,datos->'resultado'->>'estado' e,datos->'resultado'->>'aviso_nss' a from platinum_internal.archivo_recibo_periodo order by 1");
  console.log('   servidor:',JSON.stringify(srv));
  chk('N7',srv.every(x=>x.nss==null&&!x.a),'Un importe de la deducción «Seguridad social» no se toma como NSS ni genera «Corrige el NSS del trabajador en NOI»',srv);
  chk('N7',filas.every(f=>/listos para confirmar/.test(f.etiqueta)),'Ambos quedan listos (la identidad no depende de ese importe)',filas.map(f=>f.etiqueta));
 }],
 N7b:['N7b NSS de 11 dígitos correcto + deducción «SEGURIDAD SOCIAL»',{migracionNss:true},async({s,h})=>{
  await h.abrir(S36ctx);await h.subir([await pdf(9,{nss:fichaNss(9),extra:['D002 SEGURIDAD SOCIAL 345.67']})]);
  const f=fila(await h.filas(),9);console.log('   fila:',f&&[f.etiqueta,f.resultado.slice(0,200)].join(' | '));
  chk('N7b',f&&/listos para confirmar/.test(f.etiqueta),'Con el NSS correcto impreso, la deducción «Seguridad social» no bloquea (preexistente si falla)',f&&[f.etiqueta,f.resultado.slice(0,200)]);
 }],
 N10:['N10 RFC, CURP y NSS ilegibles; Gemini propone el RFC',{migracionNss:true},async({s,h})=>{
  // a) Gemini propone el RFC correcto; b) Gemini «alucina» el RFC de otra persona del centro (11).
  for(const [i,rfcProp,etq] of [[10,T(10).rfc,'RFC correcto'],[12,T(11).rfc,'RFC de OTRA persona']]){
   s.geminiResponder=b=>b.campos.includes('nss')?formato('nss'):{data:{ok:true,id:'rg-'+i,propuesta:{datos:{rfc:rfcProp},evidencia:[{campo:'rfc',literal:rfcProp,valor_normalizado:rfcProp,evidencia:'RFC: '+rfcProp}]}}};
   if(i===10)await h.abrir(S36ctx);
   await h.subir([await pdf(i,{rfc:'PRUA9001O1A'+i,curp:'PRUA9001O1HHGXXX'+i,nss:'12345678X'+i})]);
   const f=fila(await h.filas(),i),srv=(await s.sql(`select trabajador_id,datos->>'rfc' rfc,datos->'resultado'->>'estado' e,datos->'resultado'->>'motivo' m from platinum_internal.archivo_recibo_periodo where datos->>'nombre' like $1`,['%_8'+i+'.pdf']))[0];
   console.log(`   ${etq}: fila`,f&&[f.etiqueta,f.trabajador.slice(0,40)].join(' | '),'· servidor',JSON.stringify(srv),'· gemini',JSON.stringify(s.gemini.slice(-2)));
   chk('N10',!srv.trabajador_id||srv.trabajador_id===T(i).id,`${etq}: un RFC propuesto por Gemini (pendiente de cotejo) con CURP y NSS ilegibles no asigna el recibo a otra persona`,{srv,esperado:T(i).id,fila:f&&f.etiqueta});
   chk('N10',!(f&&/listos para confirmar/.test(f.etiqueta)&&f.incluir),`${etq}: sin CURP ni NSS legibles y con RFC sólo de la lectura visual, no queda «listo» para la confirmación global`,f&&[f.etiqueta,f.trabajador.slice(0,40),f.incluir]);
  }
  if(await h.page.locator('#modals [data-rl="lote"]:not([disabled])').count()){await h.clic('[data-rl="lote"]');}
  const docs=await s.sql(`select d.nombre_archivo,d.trabajador_id from public.documentos d`);console.log('   documentos tras «Confirmar todos»:',JSON.stringify(docs));
  chk('N10',!docs.some(d=>/_812\.pdf$/.test(d.nombre_archivo)&&d.trabajador_id===T(11).id),'«Confirmar todos» no registra el recibo de la persona 12 en el expediente de la persona 11',docs);
 }],
 N11:['N11 RFC ilegible sin CURP ni NSS impresos; Gemini propone el RFC de otra persona',{migracionNss:true},async({s,h})=>{
  s.geminiResponder=b=>({data:{ok:true,id:'rg-13',propuesta:{datos:{rfc:T(11).rfc},evidencia:[{campo:'rfc',literal:T(11).rfc,valor_normalizado:T(11).rfc,evidencia:'RFC: '+T(11).rfc}]}}});
  await h.abrir(S36ctx);await h.subir([await pdf(13,{rfc:'PRUA9001O1A13',curp:null,nss:null})]);
  const f=fila(await h.filas(),13),srv=(await s.sql(`select trabajador_id,datos->'resultado'->>'estado' e from platinum_internal.archivo_recibo_periodo`))[0];
  console.log('   fila:',f&&[f.etiqueta,f.trabajador.slice(0,40)].join(' | '),'· servidor',JSON.stringify(srv),'· gemini',JSON.stringify(s.gemini));
  chk('N11',!srv.trabajador_id||srv.trabajador_id===T(13).id,'Un RFC sólo de Gemini, sin CURP ni NSS en el original, no asigna el recibo a otra persona',{srv,fila:f&&f.etiqueta});
 }],
 N12:['N12 PDF escaneado (sin capa de texto): todo por visión, CURP legible',{migracionNss:true},async({s,h})=>{
  const i=14,prop=(conCurp)=>({rfc:T(i).rfc,rfc_emisor:R.EMISOR,...(conCurp?{curp:T(i).curp}:{}),cfdi_uuid:R.uuidDe(i),neto:'2400.26',periodo_inicio:'2026-11-30',periodo_fin:'2026-12-06'});
  for(const [conCurp,etq] of [[true,'con CURP legible'],[false,'sin CURP legible']]){
   s.geminiResponder=b=>({data:{ok:true,id:'rg-esc',propuesta:{datos:Object.fromEntries(Object.entries(prop(conCurp)).filter(([k])=>b.campos.includes(k))),texto_region:'P001 SUELDO 2,400.26 Total de percepciones 2,400.26 Total de deducciones 0.00 Neto pagado 2,400.26',evidencia:[]}}});
   if(conCurp)await h.abrir(S36ctx);
   const archivo=await pdf(i,{sinTexto:true});archivo.name=archivo.name.replace('.pdf',conCurp?'_a.pdf':'_b.pdf');
   await h.subir([archivo]);
   const f=(await h.filas()).find(x=>x.original.includes(conCurp?'_a.pdf':'_b.pdf'));
   const srv=(await s.sql(`select trabajador_id,datos->'resultado'->>'estado' e,datos->'resultado'->>'motivo' m,datos->'errores' er from platinum_internal.archivo_recibo_periodo where datos->>'nombre' like $1`,[conCurp?'%_a.pdf':'%_b.pdf']))[0];
   console.log(`   escaneado ${etq}: campos pedidos ${JSON.stringify(s.gemini.at(-1))} · fila`,f&&[f.etiqueta,f.trabajador.slice(0,40)].join(' | '),'· servidor',JSON.stringify(srv));
   if(conCurp)chk('N12',!/propuesto sólo por la lectura visual/.test(JSON.stringify(srv.er||''))&&srv.trabajador_id===T(i).id,'Escaneado con CURP legible (visión): la regla de N11 no lo bloquea y la identidad es la correcta',srv);
   else chk('N12',/propuesto sólo por la lectura visual/.test(JSON.stringify(srv.er||''))&&!srv.trabajador_id,'Escaneado sin CURP ni NSS legibles: bloqueado por la regla de N11 (RFC sólo visual)',srv);
  }
 }],
 N13:['N13 RFC sólo visual bloqueado; la persona confirma la imagen',{migracionNss:true},async({s,h})=>{
  for(const [modo,i] of [['confirmar',15],['transcribir',16]]){
   s.geminiResponder=b=>({data:{ok:true,id:'rg-'+i,propuesta:{datos:{rfc:T(i).rfc},evidencia:[{campo:'rfc',literal:T(i).rfc,valor_normalizado:T(i).rfc,evidencia:'RFC: '+T(i).rfc}]}}});
   // Forma de producción (control_region_recibo devuelve la fila: datos = {datos:{…},metodo,version}).
   s.regionResponder=(acc,j)=>({data:{id:'rg-'+i,metodo:acc==='TRANSCRIBIR'?'TRANSCRIPCION_CONFIRMADA':'VISION',datos:acc==='TRANSCRIBIR'?{datos:j.datos,metodo:'TRANSCRIPCION_CONFIRMADA',version:'HIBRIDO_1'}:{datos:{rfc:T(i).rfc},evidencia:[]},imagen_sha:'e'.repeat(64),pagina:1,region:{x:0,y:0,ancho:10,alto:10}},error:null});
   if(i===15)await h.abrir(S36ctx);
   await h.subir([await pdf(i,{rfc:'PRUA9001O1A'+i,curp:null,nss:null})]);
   const tr=()=>h.page.locator('#modals [data-rl-lista] tbody tr').filter({hasText:'_8'+i+'.pdf'});
   let f=fila(await h.filas(),i);console.log(`   ${modo}: antes`,f&&[f.etiqueta,f.trabajador.slice(0,30),(f.resultado.match(/rfc: propuesto[^.]*/)||[''])[0]].join(' | '));
   chk('N13',f&&f.etiqueta==='Revisión pendiente','Antes de confirmar: bloqueado (RFC sólo visual, sin CURP ni NSS)',f&&f.etiqueta);
   await tr().locator('details').first().evaluate(d=>{d.open=true;for(const x of d.querySelectorAll('details'))x.open=true;});
   if(modo==='confirmar'){const b=tr().locator('[data-rl="confirmar-visual"]');if(!await b.count())throw Error('Sin botón «Confirmar lectura de esta imagen»');await b.click();}
   else{const inp=tr().locator('[data-rl-visual][data-campo="rfc"]');if(!await inp.count())throw Error('Sin campo de transcripción de rfc');await inp.fill(T(i).rfc);await tr().locator('[data-rl="transcribir-visual"]').click();}
   await new Promise(r=>setTimeout(r,200));await h.inactivo();
   f=fila(await h.filas(),i);const srv=(await s.sql(`select trabajador_id,datos->'errores' er from platinum_internal.archivo_recibo_periodo where datos->>'nombre' like $1`,['%_8'+i+'.pdf']))[0];
   console.log(`   ${modo}: después`,f&&[f.etiqueta,f.trabajador.slice(0,30)].join(' | '),'· servidor',JSON.stringify(srv),'· mensaje',await h.mensaje());
   chk('N13',srv.trabajador_id===T(i).id&&f&&/listos para confirmar/.test(f.etiqueta),`Tras ${modo==='confirmar'?'«Confirmar lectura de esta imagen»':'transcribir y confirmar el RFC'}, el RFC cuenta como leído y queda listo con la identidad correcta`,{srv,fila:f&&f.etiqueta});
  }
 }],
 N8:['N8 históricos guardados con el error del NSS',{migracionNss:true},async({s,h})=>{
  const S36c={empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,desde:'2026-11-30',hasta:'2026-12-06'};
  const errorPdf=(i,errores)=>({rfc:T(i).rfc,curp:T(i).curp,nss:null,neto:null,desde:'2026-11-30',hasta:'2026-12-06',concepto:'NOMINA',emisor:R.EMISOR,errores,resultado:{estado:'REVISAR',motivo:'Neto pendiente de lectura'}});
  const lecturaXml=(i,nss)=>({rfc:T(i).rfc,curp:T(i).curp,nss,neto:'2400.26',desde:'2026-11-30',hasta:'2026-12-06',concepto:'NOMINA',emisor:R.EMISOR,uuid:R.uuidDe(i),resultado:{estado:'REVISAR',motivo:'Identificadores contradictorios; revisar el original'}});
  const p9=await pdf(9,{nss:'123456789'}),p10=await pdf(10,{nss:'12345678'}),p13=await pdf(13,{nss:'123456789'});
  const ids={};
  ids.h1=await s.sembrarArchivado({nombre:p9.name,bytes:p9.buffer,formato:'PDF',datos:errorPdf(9,['nss: Valor ilegible o fuera del formato']),contexto:S36c});
  ids.h1b=await s.sembrarArchivado({nombre:p10.name,bytes:p10.buffer,formato:'PDF',datos:errorPdf(10,['nss: Formato visual inválido en nss']),contexto:S36c});
  const x11=xml(11,'123456789'),x12=xml(12,'123456789'),x14=xml(14,'99999999999');
  ids.h2=await s.sembrarArchivado({nombre:x11.name,bytes:x11.buffer,formato:'XML',datos:lecturaXml(11,'123456789'),contexto:S36c});
  ids.h3=await s.sembrarArchivado({nombre:x12.name,bytes:x12.buffer,formato:'XML',datos:{...lecturaXml(12,'123456789'),errores:['nss: Valor ilegible o fuera del formato']},contexto:S36c});
  const doc=(await s.sql(`insert into public.documentos(trabajador_id,obra_id,categoria,semana,archivo,nombre_archivo,hash,cfdi_uuid) values($1,$2,'CFDI_NOMINA','S36','x',$3,'h-previo',$4) returning id`,[T(12).id,R.IDS.O,x12.name,R.uuidDe(12)]))[0].id;
  await s.sql(`update platinum_internal.archivo_recibo_periodo set documento_id=$1,estado='ARCHIVADO' where id=$2`,[doc,ids.h3]);
  ids.h4=await s.sembrarArchivado({nombre:x14.name,bytes:x14.buffer,formato:'XML',datos:lecturaXml(14,'99999999999'),contexto:S36c});
  ids.h5=await s.sembrarArchivado({nombre:p13.name,bytes:p13.buffer,formato:'PDF',datos:errorPdf(13,['nss: Valor ilegible o fuera del formato','rfc: Valor ilegible o fuera del formato']),contexto:S36c});
  const antes=await s.sql('select id,documento_id,datos from platinum_internal.archivo_recibo_periodo where id=any($1)',[[ids.h3,ids.h4,ids.h5]]);
  await h.abrir(S36ctx);
  const tocadas=new Set(s.llamadas.filter(x=>['ABRIR','LECTURA','REGISTRAR'].includes(x.accion)).map(x=>x.archivo_id));
  const srv=await s.sql(`select id,datos->>'nombre' n,datos->'resultado'->>'estado' e,datos->'resultado'->>'aviso_nss' a,trabajador_id,documento_id from platinum_internal.archivo_recibo_periodo`);const de=id=>srv.find(x=>x.id===id);
  const rec=await h.texto('[data-rl-recuperacion]');console.log('   recuperación:',rec);
  chk('N8',['h1','h1b','h2'].every(k=>tocadas.has(ids[k]))&&!['h3','h4','h5'].some(k=>tocadas.has(ids[k])),'Sólo se releen/revalidan los detenidos por NSS (PDF ×2 y XML de 9 dígitos); no se tocan el registrado, el NSS de 11 distinto ni el de RFC ilegible',{tocadas:[...tocadas].map(id=>Object.keys(ids).find(k=>ids[k]===id))});
  chk('N8',['h1','h1b','h2'].every(k=>de(ids[k]).e==='VALIDO'&&/NSS inválido/.test(de(ids[k]).a||'')),'Los tres quedan VALIDO con aviso_nss',['h1','h1b','h2'].map(k=>de(ids[k])));
  chk('N8',/2 originales releídos/.test(rec||'')&&/1 originales revalidados/.test(rec||''),'Panel: 2 releídos y 1 revalidado',rec);
  const despues=await s.sql('select id,documento_id,datos from platinum_internal.archivo_recibo_periodo where id=any($1)',[[ids.h3,ids.h4,ids.h5]]);
  chk('N8',JSON.stringify(despues.sort((a,b)=>a.id.localeCompare(b.id)))===JSON.stringify(antes.sort((a,b)=>a.id.localeCompare(b.id))),'Registrado, contradictorio de 11 dígitos y RFC ilegible quedan idénticos');
  const docs0=(await s.documentos()).length;await h.clic('[data-rl="lote"]');const docs=await s.documentos();
  chk('N8',docs.length===docs0+3&&docs.filter(d=>d.id===doc).length===1&&new Set(docs.map(d=>d.hash)).size===docs.length,'La confirmación global registra los 3 recuperados sin duplicar ni tocar el documento existente',{antes:docs0,despues:docs.map(d=>[d.categoria,d.nombre_archivo])});
  const n=s.llamadas.length;await h.clic('[data-rl="contexto"]');
  chk('N8',!s.llamadas.slice(n).some(x=>x.accion!=='CONTEXTO'),'Reabrir después no vuelve a releer ni revalidar',s.llamadas.slice(n).map(x=>x.accion));
 }],
 N9:['N9 sin la migración NSS (estado actual de producción) con el frontend nuevo',{migracionNss:false},async({s,h})=>{
  await h.abrir(S36ctx);await h.subir([await pdf(1,{nss:'123456789'}),xml(2,'123456789')]);
  const filas=await h.filas();console.log('   filas:',filas.map(f=>f.etiqueta+' · '+f.resultado.slice(0,120)));
  chk('N9',filas.every(f=>f.etiqueta==='Revisión pendiente'&&/contradictorios/.test(f.resultado)),'Sin la migración el frontend nuevo sigue bloqueado («Identificadores contradictorios»): la migración debe aplicarse para que el caso se resuelva',filas.map(f=>f.etiqueta));
  const n=s.llamadas.length;await h.clic('[data-rl="contexto"]');const lect=s.llamadas.slice(n).filter(x=>x.accion==='LECTURA').length;
  const n2=s.llamadas.length;await h.clic('[data-rl="contexto"]');const lect2=s.llamadas.slice(n2).filter(x=>x.accion==='LECTURA').length;
  console.log('   revalidaciones al reabrir (1.ª y 2.ª vez):',lect,lect2);
  chk('N9',lect<=2&&lect2<=2,'Sin migración, cada apertura revalida a lo más una vez por archivo (sin bucle)',{lect,lect2});
 }]
};
(async()=>{
 const pedidos=process.argv.slice(2).length?process.argv.slice(2):Object.keys(ESC);
 for(const k of pedidos){const [n,op,fn]=ESC[k];await escenario(n,op,fn);}
 const f=res.filter(x=>!x.ok).length;console.log(f?`\nFAIL revisor NSS e2e: ${f} de ${res.length}.`:`\nPASS revisor NSS e2e: ${res.length} comprobaciones.`);process.exitCode=f?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
