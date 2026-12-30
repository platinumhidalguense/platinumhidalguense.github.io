// Seguimiento de incidentes sin pérdidas y certificado de varias semanas en un solo paso: código real de 36 con datos ficticios.
const assert=require('node:assert/strict'),{contexto,base}=require('./soporte_documentos.cjs'),{parseHTML}=require('linkedom');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const db=base({control_incidentes:[{id:'i1',obra_id:'o',seguimiento:'NOTA VIEJA',calificacion:'SI_TRABAJO'}]}),avisos=[],preguntas=[];let responde=true;
const {document}=parseHTML('<body><textarea id="cis-seg"></textarea><input id="cis-est"><input id="cis-cal"><button id="cis-guardar"></button><button id="ict-aplicar"></button><input id="st7-inc"><input id="st7-caso"><input id="st7-folio"><input id="st7-acc"></body>');
const semana=f=>Math.floor((Date.parse(f.toISOString().slice(0,10)+'T12:00:00Z')-Date.parse('2026-03-30T12:00:00Z'))/6048e5)+1;
const c=contexto([['121-guardado-confirmado.js',['sinRespuesta','avisoDudoso']],['36-imss-sin-servicio-st7.js',['ctrlVentana','ctrlTrasGuardar','ctrlNoGuardado','ctrlNotaGuardada','ctrlIncidenteCambiado','CTRL_CALIFICACION','ctrlFechasIMSS','ctrlRangoIMSS','ctrlSemanaDeIMSS','ctrlTrabajadorIMSS','ctrlRepartoIMSS','ctrlSemanaGuardadaIMSS','ctrlSinAplicarIMSS','ctrlElegidasIMSS','ctrlSumaPeriodosIMSS','ctrlQuedoIMSS','ctrlAplicarRevisadaIMSS','ctrlAplicarTodasIMSS','ctrlGuardarSeguimiento','ctrlActualizarIncidente','ctrlST7Precargar','st7AInput']]],{
 document,window:{},WORKERS:[],$:i=>document.getElementById(i),OBRA:{id:'o'},CTRL_TABLAS:{inc:'control_incidentes'},toast:(m,t)=>avisos.push([m,t]),markWrite(){},ctrlFaltaScript:e=>e.message,ctrlAuditar:async()=>{},openCtrlIncidentes(){},openCtrlCasosIMSS:async()=>{},openCtrlTodasSemanasIMSS:async()=>{},DESC:[],loadObraData:async()=>{c.DESC=db.rpcs.filter(x=>!perdida.has(x[1].p_semana_id)).map(x=>({trabajador_id:'w',activo:true,recurrente:false,tipo:'INCIDENCIA',monto:x[1].p_monto,ajustes_semana:{_imss_certificados:[1],_periodo_nomina:{desde:x[1].p_semana_id,hasta:'b'}}}));},
 confirm:m=>{preguntas.push(m);return responde;},isoWeekDe:(o,f)=>semana(f),semanaValida:s=>Number.isInteger(s)&&s>0,semRange:()=>['2026-12-07','2026-12-13'],fullName:w=>w.nombres,fmtD:v=>v,money:v=>Number(v).toFixed(2),sb:db});
const perdida=new Set(),pon=(i,v)=>{document.getElementById(i).value=v;};
(async()=>{
 // 1. Se manda sólo la nota nueva: el servidor la agrega y nunca borra las anteriores
 c.window._CTRLINC=[{id:'i1',seguimiento:'NOTA VIEJA',calificacion:'SI_TRABAJO'}];pon('cis-seg','NOTA NUEVA');pon('cis-est','EN_SEGUIMIENTO');pon('cis-cal','SI_TRABAJO');
 await c.ctrlGuardarSeguimiento('i1');eq(db.escrituras.length,1);eq(db.escrituras[0].v.seguimiento,'NOTA NUEVA');eq(Object.keys(db.escrituras[0].v),['seguimiento'],'una nota no toca el estado ni la calificación');eq(db.tablas.control_incidentes[0].calificacion,'SI_TRABAJO','la calificación oficial no se regresa a pendiente');
 // 2. Cambiar una calificación oficial se pregunta
 pon('cis-cal','PENDIENTE_AUTORIDAD');responde=false;await c.ctrlGuardarSeguimiento('i1');eq([db.escrituras.length,preguntas.length],[1,1]);responde=true;
 // 3. Un certificado de 17 días se reparte en orden entre sus semanas
 const caso={id:'k',certificado_desde:'2026-12-07',certificado_hasta:'2026-12-23',control_casos_imss_semanas:[]};
 const r=[...c.ctrlRepartoIMSS(caso,3,10)].map(([s,d])=>[s,...['EMPRESA','IMSS','SIN_PAGO'].map(p=>d.filter(x=>x.pagador===p).length)]);
 eq(r.map(x=>x.slice(1)),[[3,4,0],[0,6,1],[0,0,3]]);eq(r.length,3);
 assert.throws(()=>c.ctrlRepartoIMSS(caso,10,10),/sumar como máximo 17/);n++;
 // 4. Se aplican todas en un paso y con los importes que se revisaron
 const fila=(sem,monto)=>({sem,w:{id:'w',nombres:'PERSONA DE PRUEBA'},s:{id:'s'+sem},monto,previa:{desde:'s'+sem,hasta:'b',sin_salario:4,firma:'f'+sem}});
 const filas=[fila(37,100),fila(38,200),fila(39,50)];c.window._CTRLIMSS=[caso];c.ctrlElegidasIMSS=()=>filas;c.ctrlSumaPeriodosIMSS=a=>a.reduce((t,x)=>t+x.monto,0);
 c.ctrlPreviaSemanaIMSS=async(x,s)=>{const f=filas.find(y=>y.s.id===s.id);return {monto:f.monto,previa:f.previa};};
 preguntas.length=0;await c.ctrlAplicarTodasIMSS('k');
 eq(preguntas.length,1,'una sola confirmación');ok(/S37/.test(preguntas[0])&&/S39/.test(preguntas[0])&&/350\.00/.test(preguntas[0]),'enumera semanas y total');
 eq(db.rpcs.map(x=>[x[0],x[1].p_semana_id,x[1].p_monto]),[['control_aplicar_incapacidad_periodo_confirmado','s37',100],['control_aplicar_incapacidad_periodo_confirmado','s38',200],['control_aplicar_incapacidad_periodo_confirmado','s39',50]]);
 ok(/Aplicadas: S37, S38, S39\. Comprobadas en la nómina/.test(avisos.at(-1)[0])&&avisos.at(-1)[1]==='ok','vuelve a leer la nómina y lo dice');
 perdida.add('s38');db.rpcs.length=0;await c.ctrlAplicarTodasIMSS('k');ok(/Falta comprobar en la nómina: S38/.test(avisos.at(-1)[0])&&avisos.at(-1)[1]==='err','lo que no aparece en la nómina se dice, no se da por hecho');perdida.clear();
 // 5. Si un importe cambió desde la vista previa, se detiene ahí y lo dice
 document.getElementById('ict-aplicar').disabled=false;db.rpcs.length=0;const previa=c.ctrlPreviaSemanaIMSS;c.ctrlPreviaSemanaIMSS=async(x,s)=>s.id==='s38'?{...(await previa(x,s)),monto:999}:previa(x,s);
 await c.ctrlAplicarTodasIMSS('k');eq(db.rpcs.length,1);ok(/Aplicadas: S37\. Comprobadas en la nómina\. Se detuvo en S38: el importe cambió/.test(avisos.at(-1)[0]));
 // 6. La recepción del ST-7 trae folio y fecha del incidente; lo escrito a mano se respeta
 c.window._ST7VINCULOS={inc:[{id:'i1',folio_st7:'FOLIO-1',fecha_hora:'2026-12-10T15:30:00Z'}],casos:[]};pon('st7-inc','i1');pon('st7-caso','');pon('st7-folio','');pon('st7-acc','');c.ctrlST7Precargar();
 eq(document.getElementById('st7-folio').value,'FOLIO-1');ok(document.getElementById('st7-acc').value.startsWith('2026-12-10T'));
 pon('st7-folio','A MANO');c.ctrlST7Precargar();eq(document.getElementById('st7-folio').value,'A MANO');
 // 7. Las listas del certificado se leen sin claves internas y guardan el mismo valor de siempre
 {let html='';const caso={id:'k7',trabajador_id:'w1',tipo_caso:'INCAPACIDAD',ramo_certificado:'RIESGO_TRABAJO',tipo_certificado:'SIN_CERTIFICADO'};
  const m=contexto([['36-imss-sin-servicio-st7.js',['openCtrlNuevoCasoIMSS','openCtrlEditarCasoIMSS']]],{window:{_CTRLIMSS:[caso]},WORKERS:[{id:'w1',no_trab:1}],OBRA:{id:'o'},USER:{id:'u'},$:()=>null,esc:x=>String(x??''),fullName:()=>'PERSONA DE PRUEBA',
   ctrlPermisoSalud:async()=>({salud:true}),nuevaOperacion:()=>({}),ctrlNav:()=>'',ctrlOpcionesTrabajador:()=>'',fechaMexico:()=>'',modal:x=>{html=x;}});
  const lista=id=>[...parseHTML('<body>'+html+'</body>').document.querySelectorAll('#'+id+' option')].map(o=>[o.getAttribute('value')??o.textContent,o.textContent,o.hasAttribute('selected')]);
  const ramos=['ENFERMEDAD_GENERAL','RIESGO_TRABAJO','MATERNIDAD','SIN_CERTIFICADO'],tipos=['INICIAL','SUBSECUENTE','ENLACE','RECAIDA','SIN_CERTIFICADO'];
  await m.openCtrlNuevoCasoIMSS();for(const [id,xs] of [['im-r',ramos],['im-tc',tipos]]){eq(lista(id).map(x=>x[0]),xs,'valores de '+id);ok(lista(id).every(x=>!x[1].includes('_')),'sin guion bajo en '+id);}
  m.openCtrlEditarCasoIMSS('k7');for(const [id,xs,v] of [['ime-r',ramos,'RIESGO_TRABAJO'],['ime-tc',tipos,'SIN_CERTIFICADO']]){eq(lista(id).map(x=>x[0]),xs,'valores de '+id);ok(lista(id).every(x=>!x[1].includes('_')),'sin guion bajo en '+id);eq(lista(id).filter(x=>x[2]).map(x=>x[0]),[v],'conserva lo guardado en '+id);}}
 console.log(`PASS documentos · incapacidades: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
