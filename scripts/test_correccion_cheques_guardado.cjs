// «Listo» sólo si la base confirmó el renglón: con cero filas afectadas ninguna pantalla anuncia éxito ni cambia lo que muestra. Código real de 14, 15, 17, 21, 30, 31 y 36.
const {tomar,caja,base,correr,modulo,plano,settle,assert}=require('./soporte_correccion_cheques.cjs');
const guarda=tomar('00-configuracion-utilidades.js',['ERRORES_CLAROS','textoError'])+modulo('116-guardado-confirmado.js')+tomar('29-bajas-creditos-motor.js',['guardadoSinConfirmar','unaVez','motivoNoGuardado','guardarCaptura']),IDS={PAPEL:'p',CUAD:'q'};
function campos(c,o){for(const [k,v] of Object.entries(o)){const i=c.document.createElement(typeof v==='boolean'?'input':'textarea');i.id=k;if(typeof v==='boolean')i.checked=v;else i.value=v;c.document.body.append(i);}}
function preparar(){
 const c=caja({CTRL_TABLAS:{altasCortas:'altas',inc:'inc',st7:'st7',casosIMSS:'casos'},ctrlFaltaScript:e=>e.message,textoError:e=>e.message||String(e),ctrlAuditar:async(...a)=>{c.auditado.push(a[1]);},auditado:[],PAPELES:[{id:'p',nombre_completo:'PERSONA'}],cpCargar:async()=>{},
  CONTRATISTAS:[{id:'c1',nombre:'UNO'},{id:'c2',nombre:'DOS'}],cargarContratistas:async()=>{},renderContratistasLista(){},updateAlertas(){},loadObraData:async()=>{},CUADS:[{id:'q',contratista:'C',nombre:'Q'}],openCuadrillas(){},fetchAllRows:async f=>f(),
  ctrlDatosCasoNOI:()=>({neto:null,dias:null}),openCtrlAltasCortas(){},openCtrlIncidentes(){},openCtrlCasosIMSS(){},openCtrlST7(){},st7ISO:id=>c.$(id).value});
 correr(c,guarda+tomar('15-banca-conciliacion.js',['eliminarPagoLote'])+tomar('17-recepcion-papeles.js',['cpBoton','cpQuitar'])+tomar('21-cuadrillas.js',['guardarEditCuadrilla','borrarCuadrilla'])+tomar('30-contratistas-alertas.js',['CONTRATISTAS_LISTA','CONTRATISTA_CAMPOS','contratistaFallo','guardarContratista','marcarAbsorbidosMasivo'])+tomar('36-imss-sin-servicio-st7.js',['ctrlDiasNomina','ctrlActualizarAltaCorta','ctrlGuardarSeguimiento','ctrlActualizarIncidente','ctrlGuardarEntregaST7','ctrlGuardarAvisosST7','ctrlSubirArchivoIMSS','ctrlVentana','ctrlTrasGuardar','ctrlNoGuardado','ctrlCambioConVersion','ctrlRutaArchivo','ctrlArchivarEn','ctrlNotaGuardada','ctrlIncidenteCambiado','CTRL_CALIFICACION']));
 campos(c,{'ctr-rfc-0':'','ctr-reg-0':'','ctr-act-0':'','ctr-vig-0':'','ctr-na-0':false,'ctr-obra-0':'','ctr-not-0':'','ec-nom':'NUEVA','ec-lider':'','ec-orden':'','ec-activa':'1','abe-est':'EN_REVISION','abe-ai':'','abe-bi':'','abe-net':'','abe-dias':'','abe-nota':'n','cis-seg':'Llamada','cis-est':'ABIERTO','cis-cal':'','st7-dev':'2026-12-20T10:00:00Z','st7-dest':'A','st7-entrega':'B'});
 c.window._CTRLALT=[{id:'a1',estado_servicio:'EN_REVISION'}];c.window._CTRLINC=[{id:'s1',estado:'EN_SEGUIMIENTO'}];c.window._CTRLST7=[{id:'s1',recibido_en:'2026-12-01T10:00:00Z'}];c.PAGOS=[{id:'1',folio_lote:'L',importe:10,semana:'S38'},{id:'2',folio_lote:'L',importe:20,semana:'S38'}];
 c.WORKERS=[{id:'w1',nombre:'PERSONA',id_cuadrilla:'q'}];return c;
}
const PASOS={lote:"eliminarPagoLote('L',document.createElement('button'))",papel:"cpQuitar('p')",cuadrilla:"guardarEditCuadrilla('q')",borrarCuadrilla:"borrarCuadrilla('q')",contratista:"guardarContratista('c1',0)",absorbidos:'marcarAbsorbidosMasivo()',altaCorta:"ctrlActualizarAltaCorta('a1')",seguimiento:"ctrlGuardarSeguimiento('s1')",devolucion:"ctrlGuardarEntregaST7('s1')"};
(async()=>{
 for(const [n,js] of Object.entries(PASOS)){
  // La base sin permiso responde sin error y sin filas.
  const c=preparar();c.sb=base(st=>({data:st.una?null:[],error:null}));await correr(c,js);await settle(2);
  assert(c.sb.reg.some(x=>['update','delete'].includes(x.op)),n+': intentó guardar');assert(c.avisos.length&&c.avisos.every(a=>a[1]==='err'),n+' anunció éxito sin guardar: '+JSON.stringify(c.avisos));assert.equal(c.auditado.length,0,n+' no se audita lo que no ocurrió');
  if(n==='borrarCuadrilla'){assert.equal(c.CUADS.length,1);assert.equal(c.WORKERS[0].id_cuadrilla,'q');}
  // Con las filas confirmadas sí se anuncia.
  const b=preparar();b.sb=base(st=>({data:n==='lote'?[{id:'1'},{id:'2'}]:n==='absorbidos'?[{id:'c1'},{id:'c2'}]:[{id:'x'}],error:null}));await correr(b,js);await settle(2);assert.equal(b.avisos.at(-1)?.[1],'ok',n+' confirmado: '+JSON.stringify(b.avisos));
 }
 // Guardado a medias: se dice cuántos quedaron.
 {const c=preparar();c.sb=base(()=>({data:[{id:'1'}],error:null}));await correr(c,PASOS.lote);assert(/1 de 2 pagos/.test(c.avisos.at(-1)[0])&&c.avisos.at(-1)[1]==='err');
  const d=preparar();d.sb=base(()=>({data:[{id:'c1'}],error:null}));await correr(d,PASOS.absorbidos);assert(/1 de 2/.test(d.avisos.at(-1)[0])&&d.avisos.at(-1)[1]==='err');}
 // Cuadrillas desde un PDF: sólo cambian en pantalla las personas que la base confirmó.
 {const c=preparar();const src=modulo('21-cuadrillas.js'),i=src.indexOf('const pedidos=filas.map'),j=src.indexOf('asignados+=ids.length;',i);assert(i>0&&j>i,'la asignación comprueba filas');
  c.WORKERS=[{id:'w1'},{id:'w2'}];c.sb=base(()=>({data:[{id:'w1'}],error:null}));c.errores=[];const n=await correr(c,`(async()=>{let asignados=0;const g={cuadrilla:'Q'},cu={id:'q9'},filas=WORKERS.map(w=>({w}));${src.slice(i,j)}asignados+=ids.length;return asignados;})()`);
  assert.equal(n,1);assert.deepEqual(plano(c.WORKERS.map(w=>w.id_cuadrilla||null)),['q9',null]);assert(/Q: 1 sin guardar/.test(c.errores[0]));}
 // Acuse IMSS importado y contrato generado: el aviso distingue lo que sí quedó de lo que no llegó a la ficha.
 for(const [m,ini,fin,previo,re] of [['14-importacion-documental.js','const {error:eMov}=await guardarCambio',"+textoError(eMov));","const w=WORKERS[0],cambio={movimiento_imss:'ALTA'},avisos={push:t=>toast(t,'err')};",/Acuse archivado\. Falta revisar el movimiento IMSS de/],
  ['31-documentos-laborales.js','let fallo=\'no se confirmó el guardado.\';',"+fallo,'err');return;}","const tipoFicha='X',fin='2026-12-31',id='w1',win={close(){}};document.body.insertAdjacentHTML('beforeend','<button id=ct-generar></button>');",/No se generó el contrato porque la ficha/]]){
  const src=modulo(m),i=src.indexOf(ini);assert(i>0,m+' comprueba el guardado de la ficha');const c=preparar();c.sb=base(()=>({data:[],error:null}));await correr(c,`(async()=>{${previo}${src.slice(i,src.indexOf(fin,i)+fin.length)}})()`);assert(re.test(c.avisos[0][0])&&c.avisos[0][1]==='err',m);assert.equal(c.WORKERS[0].movimiento_imss,undefined);}
 // Certificado IMSS: si no quedó vinculado, se dice.
 {const c=preparar();c.archivo={name:'a.pdf',type:'application/pdf',size:10};c.sb={...base(()=>({data:[],error:null})),storage:{from:()=>({upload:async()=>({error:null})})}};c.crypto=require('node:crypto').webcrypto;c.Blob=Blob;
  await assert.rejects(()=>correr(c,"ctrlSubirArchivoIMSS('k','w1',archivo)"),/archivo ya se subió, pero falta ligarlo/);assert.equal(c.auditado.length,0);}
 console.log('OK sin confirmación de la base no se anuncia «listo» ('+Object.keys(PASOS).length+' pantallas)');
})().catch(e=>{console.error(e);process.exit(1);});
