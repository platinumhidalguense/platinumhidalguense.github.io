// VM/DOM sintético: no navegador, red, usuarios ni expedientes reales.
const fs=require('fs'),vm=require('vm'),acorn=require('acorn'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const texto=fs.readFileSync('frontend/modulos/31-documentos-laborales.js','utf8');
const nombres=['PATRON_DATOS','CONTRATO_PATRON','avisoPatronModal','datosPatron','avisoPatron','avisoPatronHTML','patronContrato','datosEmpresaContrato','condicionesContrato','openContrato','generarContrato'];
const funciones=acorn.parse(texto,{ecmaVersion:'latest'}).body.filter(n=>nombres.includes(n.type==='FunctionDeclaration'?n.id.name:n.declarations?.[0].id.name)).map(n=>texto.slice(n.start,n.end)).join('\n');
let escrituras=0,impresiones=[],descargas=[],llamadas=[];
const {document,window}=parseHTML('<html><body><div id="scr-app"></div><div id="scr-login"></div></body></html>');
// linkedom no implementa la selección de formularios del navegador.
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._value||this.querySelector('option')?.getAttribute('value')||'';},set(v){this._value=v;}});
const w={id:'persona-ficticia',no_trab:1,empresa_codigo:'PLATINUM',obra_id:'obra-ficticia',obra_nombre:'OBRA FICTICIA',nombres:'PERSONA <script>alert(1)</script>',primer_apellido:'PRUEBA',fecha_alta:'2026-01-01',sd:300,periodo_pago:'SEMANAL',estatus:'ACTIVO',tipo_contrato:'OBRA DETERMINADA',fecha_fin_contrato:'2026-12-31'},e={razon:'EMPRESA FICTICIA',rfc:'FIC010101AAA',representante:'REPRESENTANTE',domicilio:'DOMICILIO FICTICIO'};
const firma={razon:'EMPRESA FICTICIA, S.A. DE C.V.',representante:'APODERADO DE PRUEBA',repCargo:'APODERADO LEGAL',instrumento:'111',volumen:'222',escritura_fecha:'01/02/2020',notario:'NOTARIO DE PRUEBA',notaria_num:'1',notaria_ciudad:'CIUDAD A',rppc:'CIUDAD B',folio_mercantil:'FOLIO DE PRUEBA',inscripcion_fecha:'05/02/2020',poder_en_constitutiva:true};
const box={window,document,SOLO_CONTRATOS:true,USER:{id:'legal-ficticio',email:'legal@prueba.test'},WORKERS:[w],OBRA:{nombre:w.obra_nombre},CFGEMP:{empresa_PLATINUM:e},MES:['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'],today:()=> '2026-01-01',fullName:x=>x.primer_apellido+' '+x.nombres,esc:s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),puedeEditarTrabajador:()=>true,numLetras:()=> 'TRESCIENTOS',toast(){},markWrite(){escrituras++;},closeModal(){},loadObraData(){escrituras++;},doLogout(){},$:id=>document.getElementById(id),setTimeout(){},Blob,URL:{createObjectURL(){descargas.push(1);return 'blob:ficticio';},revokeObjectURL(){}},XLSX:require('xlsx-js-style'),JSZip:require('jszip'),sb:{from(){escrituras++;throw Error('No debe escribir');},rpc:async(name,p)=>{llamadas.push([name,p]);const a=p.p_accion;return{data:a==='INICIO'?{obras:[{id:w.obra_id,nombre:w.obra_nombre,empresa_codigo:w.empresa_codigo}],empresas:{PLATINUM:e}}:a==='LISTAR'?{filas:[w],total:1,hay_mas:false}:{filas:[]}};}}};
box.money=x=>'$'+Number(x).toFixed(2);
window.open=()=>{const v={document:{open(){},write(h){impresiones.push(h);},close(){}},close(){}};return v;};
box.LOGO_JIRE='data:image/png;base64,';
box.CFGEMP.contrato_empresa_PLATINUM=firma;
vm.createContext(require('./soporte_puestos_vistas.cjs').instalar(box)||box);vm.runInContext(funciones,box);vm.runInContext(fs.readFileSync('frontend/modulos/55-contratos-consulta.js','utf8'),box);
const settle=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const h=await box.generarContrato(w.id,{soloLectura:true,devolverHTML:true,trabajador:w,obra:box.OBRA,empresa:e,datos:{emp:'PLATINUM',tipo:w.tipo_contrato,fecha:w.fecha_alta,razon:e.razon,rfc:e.rfc,rep:e.representante,dom:e.domicilio}});assert(h.includes('PRIMERA'));assert(h.includes('&lt;script&gt;'));assert.equal(escrituras,0);
 assert.equal(h.split(firma.representante).length-1,2,'Firmante en comparecencia y firma');
 for(const valor of Object.values(firma).filter(x=>typeof x==='string'))assert(h.includes(valor),valor);
 assert(h.includes('personalidad que acredita en t&eacute;rminos del Instrumento'));
 const jire={...e,instrumento:'333',representante:'FIRMANTE ORIGINAL DE JIRE',repCargo:'ADMINISTRADORA DE PRUEBA',contrato:{}};
 const hj=await box.generarContrato(w.id,{soloLectura:true,devolverHTML:true,trabajador:w,obra:box.OBRA,empresa:jire,datos:{emp:'JIRE',tipo:w.tipo_contrato,fecha:w.fecha_alta,razon:e.razon,rfc:e.rfc,rep:jire.representante,dom:e.domicilio}});
 assert(hj.includes('333'));assert(hj.includes(jire.representante));assert(hj.includes(jire.repCargo));assert(hj.includes('personalidad que acredita en t&eacute;rminos del Instrumento'));assert(!hj.includes(firma.representante));assert(!hj.includes(firma.folio_mercantil));
 for(const contrato of [h,hj])assert(!contrato.includes('Machote JIRE_DA_RH-08'));
 // El portal recibe los datos dentro de la respuesta de INICIO, sin la configuración general.
 const rpc=box.sb.rpc;
 box.sb.rpc=async(...args)=>{const r=await rpc(...args);if(args[1].p_accion==='INICIO')r.data.empresas.PLATINUM={...e,contrato:firma};return r;};
 delete box.CFGEMP.contrato_empresa_PLATINUM;
 await window.PLATINUM_CONTRATOS_CONSULTA.abrir();assert(document.getElementById('scr-app').classList.contains('hide'));assert(document.getElementById('legal-tabla').textContent.includes('PERSONA'));assert(!document.getElementById('legal-portal').textContent.includes('Sueldos'));
 document.querySelector('[data-accion="imprimir"]').click();await settle();assert(impresiones.some(h=>h.includes('PRIMERA')&&h.includes(firma.representante)));assert.equal(escrituras,0);
 document.querySelector('[data-export="lote-imprimir"]').click();await settle();await settle();assert(impresiones.some(h=>h.includes('contrato-lote')&&h.includes(firma.folio_mercantil)));
 assert(impresiones.every(h=>!h.includes('Machote JIRE_DA_RH-08')));
 document.querySelector('[data-accion="formato"]').click();await settle();assert.equal(descargas.length,1);
 const sesion=fs.readFileSync('frontend/modulos/01-sesion-centros-sincronizacion.js','utf8'),entrada=acorn.parse(sesion,{ecmaVersion:'latest'}).body.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='enterApp');
 const chip=document.createElement('div');chip.id='user-chip';document.body.appendChild(chip);vm.runInContext(sesion.slice(entrada.start,entrada.end),box);
 // 28/12/2026: la entrada real, con el servidor como contesta a esta cuenta: sólo puede leer estas columnas de su ficha y
 // una de más rechaza toda la consulta (permission denied). Antes se simulaba la lectura de permisos y no se vio el fallo.
 const PERMITIDAS=['user_id','rol','activo','full_access','puede_escribir','solo_contratos'],util=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8'),pedidas=[],rechazo=[],otras=[];
 vm.runInContext(acorn.parse(util,{ecmaVersion:'latest'}).body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name==='cargaPermisos').map(n=>util.slice(n.start,n.end)).join('\n'),box);
 const perfilServidor=columnas=>({from:tabla=>({select(c){pedidas.push([tabla,c]);return this;},eq(c){pedidas.push([tabla,c]);return this;},limit:async()=>{const pide=pedidas.filter(x=>x[0]===tabla).flatMap(x=>x[1].split(','));
  return tabla==='app_usuarios'&&pide.every(c=>columnas.includes(c))?{data:[{full_access:false,activo:true,rol:'CONSULTA',puede_escribir:false,solo_contratos:true}],error:null}:{data:null,error:{code:'42501',message:'permission denied for table app_usuarios'}};}}),rpc:async(n,p)=>{otras.push(n);return n==='control_consulta_contratos'?box.rpcPortal(n,p):{data:false,error:null};}});
 const sbPortal=box.sb;box.rpcPortal=(...a)=>sbPortal.rpc(...a);box.console={warn:m=>rechazo.push(m)};box.entradaFallo=m=>rechazo.push(m);box.PERMISOS_RECHAZADOS=false;box.setTimeout=f=>f();box.USER={...box.USER,role:'contratos_lectura'};
 const entrar=async columnas=>{pedidas.length=rechazo.length=otras.length=0;document.getElementById('legal-portal')?.remove();box.sb=perfilServidor(columnas);await box.enterApp();};
 await entrar(PERMITIDAS);assert.deepEqual(rechazo,[],'la cuenta de sólo contratos entra');assert(document.getElementById('legal-tabla').textContent.includes('PERSONA'));
 assert(otras.every(n=>n==='control_consulta_contratos'),'no consulta permisos de cheques ni otra información');assert(box.SOLO_CONTRATOS===true&&!box.ES_VIP&&!box.ES_ADMIN&&!box.PUEDE_EDITAR_TRABAJADORES&&!box.PUEDE_BORRAR);
 assert(document.getElementById('scr-app').classList.contains('hide'),'El perfil legal no inicializa el resto de la aplicación');
 await entrar(['user_id']);assert(!document.getElementById('legal-portal'),'sin permisos leídos no se abre');assert.match(rechazo.at(-1),/Tu conexión está bien/,'un rechazo del servidor no se atribuye a la conexión');
 pedidas.length=0;box.USER={...box.USER,role:'authenticated'};box.sb=perfilServidor([]);await box.cargaPermisos();assert(pedidas[0][1].split(',').includes('puede_eliminar'),'los demás usuarios conservan «Eliminar registros»');
 box.USER={...box.USER,role:'contratos_lectura'};await entrar(PERMITIDAS);box.sb=sbPortal;box.setTimeout=()=>{};
 // Una búsqueda que falla no deja a la vista ni para exportar la lista anterior.
 const antes=box.sb.rpc;box.sb.rpc=async()=>({data:null,error:{message:'sin respuesta'}});document.getElementById('legal-buscar').value='OTRA PERSONA';document.getElementById('legal-consultar').click();await settle();await settle();
 assert(!document.getElementById('legal-tabla').textContent.includes('PERSONA')&&!document.querySelector('#legal-tabla [data-accion]'),'la lista anterior se retira');assert.match(document.getElementById('legal-mensaje').textContent,/sin respuesta/);
 box.sb.rpc=antes;document.getElementById('legal-buscar').value='';
 document.getElementById('legal-archivados').click();await settle();await settle();assert.match(document.getElementById('legal-tabla').textContent,/Todavía no hay contratos firmados guardados/);
 // 28/12/2026: los contratos firmados se ven, se abren y se descargan; nada se escribe.
 {
  const firmados=[{id:'d1',trabajador_id:w.id,obra_id:w.obra_id,archivo:'persona-ficticia/CONTRATO_FIRMADO/1.pdf',nombre_archivo:'CONTRATO_FIRMADO_1.pdf',fecha:'2026-01-02',nombre:'PRUEBA PERSONA',no_trab:1,obra_nombre:w.obra_nombre,empresa_codigo:'PLATINUM'},{id:'d2',trabajador_id:'otra-persona',obra_id:w.obra_id,archivo:'otra-persona/CONTRATO_FIRMADO/2.pdf',nombre_archivo:'RARO.html',fecha:'2026-01-03',nombre:'OTRA <b>PERSONA</b>',no_trab:2,obra_nombre:w.obra_nombre,empresa_codigo:'PLATINUM'}];
  const rpcAntes=box.sb.rpc,pedidos=[],bajados=[],hojas=[];let blobs=[];
  box.sb.rpc=async(n,p)=>p.p_accion==='ARCHIVOS'?(pedidos.push(p.p_datos),{data:{filas:firmados}}):rpcAntes(n,p);
  box.sb.storage={from:c=>{assert.equal(c,'expedientes');return {download:async r=>{bajados.push(r);return{data:Object.assign(Uint8Array.from(Buffer.from('contenido')),{size:9,type:/2\.pdf$/.test(r)?'text/html':'application/pdf'}),error:null};}};}};
  const urlAntes=box.URL;box.URL={createObjectURL(b){blobs.push(b.type);return 'blob:firmado';},revokeObjectURL(){}};const abrirAntes=window.open;window.open=()=>{const v={document:{write(){}},location:{href:''},cerrada:false,close(){this.cerrada=true;}};hojas.push(v);return v;};
  document.getElementById('legal-actuales').click();await settle();await settle();
  assert(pedidos.every(d=>Object.keys(d||{}).length===0),'la marca toma los firmados de todos los centros autorizados');assert.equal(document.getElementById('legal-archivados').textContent,'Contratos firmados (2)');
  assert.match(document.getElementById('legal-tabla').textContent,/Contrato firmado · 02\/01\/2026|Contrato firmado · 2026-01-02/);
  document.querySelector('[data-accion="firmado-ver"]').click();await settle();await settle();assert.equal(hojas[0].location.href,'blob:firmado');assert.deepEqual(bajados,['persona-ficticia/CONTRATO_FIRMADO/1.pdf']);assert.equal(blobs[0],'application/pdf');
  const libros=[];box.XLSX={...require('xlsx-js-style'),writeFile:wb=>libros.push(wb)};document.querySelector('[data-export="excel"]').click();for(let i=0;i<4;i++)await settle();
  const filasExcel=require('xlsx-js-style').utils.sheet_to_json(libros[0].Sheets.CONTRATOS);assert.equal(filasExcel[0]['Contrato firmado'],'Sí');assert.equal(filasExcel[0]['Fecha del firmado'],'2026-01-02');
  document.getElementById('legal-archivados').click();await settle();await settle();const tabla=document.getElementById('legal-tabla');assert.equal(tabla.querySelectorAll('[data-accion="archivo"]').length,2);assert(tabla.innerHTML.includes('OTRA &lt;b&gt;PERSONA'),'el nombre se escapa');
  document.querySelector('[data-accion="archivo-ver"][data-fila="1"]').click();await settle();await settle();assert(hojas.at(-1).cerrada&&!hojas.at(-1).location.href,'un archivo que no es PDF ni imagen no se abre en la plataforma');assert.match(document.getElementById('legal-mensaje').textContent,/Usa «Descargar»/);
  window.JSZip=require('jszip');const antesZip=blobs.length;document.querySelector('[data-export="archivos-zip"]').click();for(let i=0;i<40&&!/descargados/.test(document.getElementById('legal-mensaje').textContent);i++)await new Promise(r=>setTimeout(r,20));
  assert.match(document.getElementById('legal-mensaje').textContent,/2 contratos firmados descargados/);assert.equal(blobs.length,antesZip+1);assert.equal(escrituras,0,'ver y descargar firmados no escribe');
  // Revisión del 28/12/2026. El servidor los manda por fecha de subida: se abre el de fecha más reciente.
  const ESPERA=async(f,q)=>{for(let i=0;i<200;i++){if(f())return;await new Promise(r=>setTimeout(r,5));}assert.fail(q);},msj=()=>document.getElementById('legal-mensaje').textContent,viejo={...firmados[0],id:'d0',archivo:'persona-ficticia/CONTRATO_FIRMADO/0.pdf',fecha:'2025-01-02'};
  let lista=[viejo,firmados[0]],caida=false;box.sb.rpc=async(n,p)=>p.p_accion==='ARCHIVOS'?(caida?{data:null,error:{message:'tardó demasiado'}}:{data:{filas:lista}}):rpcAntes(n,p);
  document.getElementById('legal-actuales').click();await ESPERA(()=>/trabajadores ·/.test(msj()),'lista');document.querySelector('[data-accion="firmado-ver"]').click();await ESPERA(()=>/firmado listo/.test(msj()),'ver');assert.equal(bajados.at(-1),'persona-ficticia/CONTRATO_FIRMADO/1.pdf');
  // Si no se puede consultar quién tiene firmado, los formatos siguen y el Excel no afirma «No».
  caida=true;document.getElementById('legal-consultar').click();await ESPERA(()=>/No se pudo consultar quién/.test(msj()),'aviso');assert(document.querySelector('[data-accion="imprimir"]'),'los formatos siguen disponibles');const nExcel=libros.length;document.querySelector('[data-export="excel"]').click();await ESPERA(()=>/tardó demasiado/.test(msj()),'excel');assert.equal(libros.length,nExcel);
  document.getElementById('legal-archivados').click();await ESPERA(()=>/tardó demasiado/.test(msj()),'firmados');assert(!/Todavía no hay/.test(document.getElementById('legal-tabla').textContent),'una falla no se presenta como que no hay');caida=false;
  // Escribir en el buscador durante la consulta no deja la pantalla a medias con lo anterior.
  document.getElementById('legal-actuales').click();document.getElementById('legal-buscar').value='A';await ESPERA(()=>/trabajadores ·/.test(msj()),'termina');assert(document.querySelector('[data-accion="firmado-ver"]'));document.getElementById('legal-buscar').value='';
  // ZIP en partes: si no se registra una, se detiene sin culpar a un contrato ni seguir bajando.
  lista=Array.from({length:6},(_,i)=>({...firmados[0],id:'z'+i,no_trab:i+1,archivo:`p/CONTRATO_FIRMADO/${i}0.pdf`}));box.sb.storage={from:()=>({download:async r=>{bajados.push(r);return{data:Object.assign(Uint8Array.from([1]),{size:80*1024*1024,type:'application/pdf'}),error:null};}})};const entregados=[],crear=document.createElement.bind(document);document.createElement=t=>{const e=crear(t);if(t==='a')e.click=()=>entregados.push(e.download);return e;};
  document.getElementById('legal-archivados').click();await ESPERA(()=>/6 contratos firmados/.test(msj()),'seis');document.querySelector('[data-export="archivos-zip"]').click();await ESPERA(()=>/6 contratos firmados descargados/.test(msj()),'partes');assert.deepEqual(entregados,[1,2,3,4,5,6].map(i=>`CONTRATOS_FIRMADOS_parte_${i}.zip`));
  let registros=0;box.registrarDescarga=async()=>{if(++registros>1)throw Error('sin registro');};entregados.length=0;const b0=bajados.length;document.querySelector('[data-export="archivos-zip"]').click();await ESPERA(()=>/sin registro/.test(msj()),'detenido');assert.deepEqual(entregados,['CONTRATOS_FIRMADOS_parte_1.zip']);assert.match(msj(),/Ya se descargaron 1 de 6/);assert.equal(bajados.length-b0,3);delete box.registrarDescarga;document.createElement=crear;
  box.sb.rpc=rpcAntes;box.URL=urlAntes;window.open=abrirAntes;delete box.sb.storage;
 }
 assert(llamadas.every(([name])=>name==='control_consulta_contratos'));assert.equal(escrituras,0);
 let guardado;
 box.CFGEMP.contrato_empresa_PLATINUM=firma;
 box.SOLO_CONTRATOS=false;box.sb.from=()=>({upsert:async x=>{guardado=x;escrituras++;},update:()=>({eq:async()=>{escrituras++;}})});
 await box.generarContrato(w.id,{devolverHTML:true,trabajador:w,obra:box.OBRA,empresa:e,datos:{emp:'PLATINUM',tipo:w.tipo_contrato,fecha:w.fecha_alta}});assert.equal(escrituras,0,'Generar documentos PLATINUM no modifica las fichas ni la configuración general');
 assert.equal(guardado,undefined);

 // Poder separado, plazo común y reingreso; identidad/documentos ajenos sin escrituras.
 const poder={...firma,poder_en_constitutiva:false,poder_instrumento:'27,149',poder_volumen:'433',poder_fecha:'3 de julio de 2026',poder_notario:'NOTARIO PODER FICTICIO',poder_notaria_num:'8',poder_notaria_ciudad:'CIUDAD PODER FICTICIA',poder_rppc:'REGISTRO PODER FICTICIO',poder_folio_mercantil:'FOLIO PODER FICTICIO',domicilio:'DOMICILIO EMPRESA CONTRACTUAL FICTICIO',tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:'2026-12-31'};
 box.CFGEMP.contrato_empresa_PLATINUM=poder;
 for(const caso of [w,{...w,id:'alta-nueva',fecha_alta:'2026-11-13'},{...w,id:'reingreso',fecha_reingreso:'2026-10-12'}]){
  const doc=await box.generarContrato(caso.id,{devolverHTML:true,trabajador:{...caso,direccion:'DOMICILIO PROPIO TRABAJADOR'},obra:box.OBRA,empresa:e,datos:{emp:'PLATINUM',tipo:'OBRA DETERMINADA'}});
  for(const valor of ['27,149','433','3 de julio de 2026',poder.poder_notario,poder.domicilio,'DOMICILIO PROPIO TRABAJADOR','31 de diciembre de 2026','TIEMPO DETERMINADO'])assert(doc.includes(valor),valor);
  assert(doc.includes('instrumento 27,149 descrito en el inciso a)'));
  assert(doc.includes(firma.instrumento)&&doc.includes(firma.notario),'Constitutiva conservada');
  assert(!doc.includes('extingui&eacute;ndose la relaci&oacute;n de trabajo al concluir la obra'));
  const tercera=doc.match(/<p><b>TERCERA\. -<\/b> ([\s\S]*?)<\/p>/)[1];assert(tercera.endsWith('extingui&eacute;ndose la relaci&oacute;n de trabajo al concluir la fecha del contrato firmado por "EL TRABAJADOR"'));assert(!tercera.includes('art&iacute;culo 39')&&!tercera.includes('supuestos aplicables'));
  if(caso.fecha_reingreso)assert(doc.includes('12 de octubre de 2026'));
 }
 await assert.rejects(box.generarContrato(w.id,{devolverHTML:true,trabajador:{...w,fecha_alta:'2027-01-01'},empresa:e,obra:box.OBRA,datos:{emp:'PLATINUM'}}),/posterior al t/);
 assert.equal(escrituras,0,'Ni documentos ni error de fecha modifican fichas');
 const errores=[];box.toast=m=>errores.push(m);box.empresaDeTrabajador=()=> 'PLATINUM';box.WORKERS.push({...w,id:'futuro-incompatible',fecha_alta:'2027-01-01'});box.openContrato('futuro-incompatible');assert(errores.at(-1).includes('posterior al término'),'Aviso visible desde ficha antes de abrir impresión');
 // Comparación exacta del documento JIRE con la plantilla previa.
 const cp=require('node:child_process'),previo=cp.execFileSync('git',['show','HEAD:frontend/modulos/31-documentos-laborales.js'],{encoding:'utf8'});
 const original=box.generarContrato;vm.runInContext(acorn.parse(previo,{ecmaVersion:'latest'}).body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name==='generarContrato').map(n=>previo.slice(n.start,n.end)).join('\n'),box);
 box.SOLO_CONTRATOS=true;const args={soloLectura:true,devolverHTML:true,trabajador:w,obra:box.OBRA,empresa:jire,datos:{emp:'JIRE',tipo:w.tipo_contrato,fecha:w.fecha_alta,razon:e.razon,rfc:e.rfc,rep:jire.representante,dom:e.domicilio}};
 const anterior=await box.generarContrato(w.id,args);box.generarContrato=original;const sinAviso=h=>h.replace(/<div class="falta-patron"[\s\S]*?<\/div>/,''),actual=await box.generarContrato(w.id,args);
 assert.match(actual,/DOCUMENTO INCOMPLETO · Falta capturar de JIRE: volumen de la escritura,/);assert.equal(sinAviso(actual),sinAviso(anterior).replace(' 00/100 M.N.)',')'),'JIRE idéntico salvo los centavos que se repetían en el importe con letra');
 console.log('PASS contratos UI: portal exclusivo, escape HTML, contrato oficial individual/lote, archivos vacíos, sólo RPC acotada y cero escrituras.');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
