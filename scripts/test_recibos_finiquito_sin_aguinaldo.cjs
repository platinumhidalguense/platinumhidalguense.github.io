// Finiquitos de diciembre sin aguinaldo (15/12/2026). El aguinaldo ya pagado en su fecha no vuelve en el finiquito, y el
// CFDI de la baja trae sólo vacaciones y prima vacacional en nómina extraordinaria (TipoNomina E); además NOI emite junto a
// cada finiquito un XML sin timbre en cero (extraordinaria, sin percepciones). Los tres originales quedaban «Concepto
// pendiente de lectura» y la lectura visual no ayuda (el concepto no es un campo de Gemini y el XML no va a Gemini).
// Se prueba: (1) regla del lector (módulo 44), (2) datos guardados (módulo 67), (3) servicio por periodo (módulo 83):
// relectura automática una sola vez con la regla vigente, PDF que adopta el concepto de su XML, constancia en cero sólo
// con su finiquito a la vista, orden de carga indistinto, relectura manual en cualquier orden y lote.
// Datos ficticios; sin navegador ni red.
const fs=require('fs'),vm=require('vm'),crypto=require('crypto'),assert=require('assert/strict'),{DOMParser}=require('linkedom');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const clone=x=>JSON.parse(JSON.stringify(x)),sha=b=>crypto.createHash('sha256').update(Buffer.from(b)).digest('hex');

const window={},box=vm.createContext({window,Uint8Array,Date,AbortController,setTimeout,clearTimeout,TextDecoder,DOMParser,sha256Hex:async b=>sha(b)});
// Conversión de importes del lector CFDI (módulo 25), la misma que usa el módulo 67 en producción.
vm.runInContext(fs.readFileSync('frontend/modulos/25-validaciones-cfdi.js','utf8').match(/function cfdiTotalImportado\(valor\)\{[\s\S]*?\n\}/)[0],box);
for(const m of ['44-respaldo-recibos.js','67-archivo-recibos.js','83-recibos-contexto-servicio.js'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m,'utf8'),box);
const api=window.PLATINUM_RESPALDO_RECIBO,archivo=window.PLATINUM_ARCHIVO_RECIBOS;

const RFC='PRUP900101AA1',RFC2='QAZX850505BB2',U1='AAAAAAAA-1111-4111-8111-000000000001';
const xml=({tipo='E',total='0.00',per='0.00',ded='0.00',timbre=false,ps=[],rfc=RFC,folio='1',uuid=U1}={})=>`<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:nomina12="http://www.sat.gob.mx/nomina12" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" TipoDeComprobante="N" Serie="NOMINA" Folio="${folio}" Total="${total}"><cfdi:Emisor Rfc="EMP900101AA1"/><cfdi:Receptor Rfc="${rfc}"/><cfdi:Complemento><nomina12:Nomina TipoNomina="${tipo}" FechaInicialPago="2026-12-07" FechaFinalPago="2026-12-13" FechaPago="2026-12-13" TotalPercepciones="${per}" TotalDeducciones="${ded}"><nomina12:Receptor Curp="PRUP900101HHGXXX01" NumSeguridadSocial="12345678901" FechaInicioRelLaboral="2026-07-27"/><nomina12:Percepciones>${ps.map(x=>`<nomina12:Percepcion TipoPercepcion="${x[0]}" Concepto="${x[1]}" ImporteGravado="${x[2]}" ImporteExento="0"/>`).join('')}</nomina12:Percepciones></nomina12:Nomina>${timbre?`<tfd:TimbreFiscalDigital UUID="${uuid}" SelloSAT="${'AbC123+/'.repeat(10)}"/>`:''}</cfdi:Complemento></cfdi:Comprobante>`;
const VAC=['001','VACACIONES','1500.00'],PRIMA=['021','PRIMA VACACIONAL','375.00'];
// Finiquito: 1,875.00 de percepciones, 64.23 de ISR → 1,810.77 neto.
const finiquito=(o={})=>xml({timbre:true,total:'1810.77',per:'1875.00',ded:'64.23',ps:[VAC,PRIMA],folio:'927',...o});
const constancia=(o={})=>xml({folio:'926',...o});
const leerXML=(t,op={sinTimbreNetoCero:true})=>api.extraerXML(t,DOMParser,op);

// ---------- 1. Regla del lector (módulo 44) ----------
{const f=leerXML(finiquito());
 eq([f.concepto.estado,f.concepto.tipo,f.tipo_nomina,f.neto],['FINIQUITO','FINIQUITO','E',1810.77],'extraordinaria con vacaciones y prima: finiquito');
 ok(/art\. 79 LFT/.test(f.concepto.fundamento),'fundamento legal en la clasificación');eq(f.concepto.version,'CONCEPTOS_v1','misma versión de lector fiscal');
 const o=leerXML(finiquito({tipo:'O'}));
 eq([o.concepto.estado,o.concepto.tipo],['POR_CLASIFICAR',null],'en nómina ordinaria son vacaciones disfrutadas: no prueban baja');
 eq(o.concepto.detalle,'TipoNomina O · 001 VACACIONES 1500.00 · 021 PRIMA VACACIONAL 375.00','diagnóstico legible del concepto pendiente');
 eq(leerXML(xml({timbre:true,total:'1500.00',per:'1500.00',ps:[VAC]})).concepto.estado,'POR_CLASIFICAR','vacaciones sin prima: no se infiere');
 eq(leerXML(xml({timbre:true,total:'375.00',per:'375.00',ps:[PRIMA]})).concepto.estado,'POR_CLASIFICAR','prima sola: no se infiere');
 eq(leerXML(xml({timbre:true,total:'900.00',per:'900.00',ps:[['002','AGUINALDO','900.00']]})).concepto.estado,'POR_CLASIFICAR','aguinaldo anual en extraordinaria: no es finiquito');
 eq(leerXML(xml({timbre:true,total:'2175.00',per:'2175.00',ps:[['001','SUELDO','300.00'],VAC,PRIMA]})).concepto.estado,'MIXTO','sueldo con vacaciones pagadas: mixto (revisión de concepto)');
 const triple=leerXML(xml({timbre:true,tipo:'O',total:'2775.00',per:'2775.00',ps:[['002','AGUINALDO','900.00'],VAC,PRIMA]}));
 eq([triple.concepto.estado,triple.concepto.fundamento],['FINIQUITO',undefined],'regla anterior (aguinaldo, vacaciones y prima) intacta');
 const cero=leerXML(constancia());
 eq([cero.sin_timbre,cero.neto,cero.tipo_nomina,cero.concepto.estado,cero.concepto.detalle],[true,0,'E','POR_CLASIFICAR','TipoNomina E · sin percepciones con importe'],'constancia extraordinaria en cero: sola no tiene concepto');
 eq(leerXML(xml({tipo:'O'})).concepto.estado,'NOMINA','ordinaria en cero sigue como nómina (regla del 09/12)');
 eq(api.REGLA_CONCEPTO,'2026-12-15','regla de concepto vigente publicada');
 const txt=x=>api.clasificarTexto('Recibo de nómina '+x+' PERCEPCIONES VACACIONES 1,500.00 PRIMA VACACIONAL 375.00 DEDUCCIONES ISR 64.23');
 eq(txt('').estado,'POR_CLASIFICAR','PDF sin tipo de nómina: no se infiere');
 for(const x of ['Tipo de nómina: E','Tipo nómina: Extraordinaria','NÓMINA EXTRAORDINARIA'])eq(txt(x).tipo,'FINIQUITO','PDF que se declara extraordinario: '+x);
 eq(txt('Tipo de nómina: O').estado,'POR_CLASIFICAR','PDF ordinario: no se infiere');
 eq(api.clasificarTexto('PERCEPCIONES 001 SUELDO 300.00 VACACIONES PRIMA VACACIONAL Tipo de nómina: E').estado,'MIXTO','PDF extraordinario con sueldo: mixto');
}

// ---------- 2. Datos guardados del original (módulo 67) ----------
const archivoDe=(nombre,texto)=>({name:nombre,size:Buffer.byteLength(texto),arrayBuffer:async()=>new Uint8Array(Buffer.from(texto)).buffer});
(async()=>{
 {const f={file:archivoDe('f.xml',finiquito())};await archivo.leerArchivo(f,{sinTimbreNetoCero:true});
  eq([f.datos.concepto,f.datos.concepto_regla,f.datos.tipo_nomina],['FINIQUITO',undefined,undefined],'concepto resuelto: sin marcas de pendiente');
  ok(/art\. 79/.test(f.datos.concepto_fundamento),'fundamento guardado con la lectura');
  const z={file:archivoDe('z.xml',constancia())};await archivo.leerArchivo(z,{sinTimbreNetoCero:true});
  eq([z.datos.concepto,z.datos.concepto_regla,z.datos.tipo_nomina,z.datos.sin_percepciones,z.datos.concepto_detalle,z.datos.sin_timbre],
   ['POR_CLASIFICAR','2026-12-15','E',true,'TipoNomina E · sin percepciones con importe',true],'pendiente: regla, tipo de nómina, sin percepciones y diagnóstico');
 }

 // ---------- 3. Servicio de archivo por periodo (módulo 83) ----------
 const CONCEPTOS=['NOMINA','FINIQUITO','MIXTO'];
 function servidor(){
  const s={filas:new Map(),contenido:new Map(),docs:[],llamadas:[],descargas:[]};
  // Semántica de recibo_libre_validar relevante: concepto obligatorio; XML sin UUID sólo sin timbre en cero; UUID ya
  // registrado con otro concepto es conflicto.
  s.validar=d=>{
   if(d.error)return{estado:'REVISAR',motivo:d.error};
   if(d.neto==null)return{estado:'REVISAR',motivo:'Neto pendiente de lectura'};
   if(d.formato==='XML'&&!d.uuid&&!(d.sin_timbre&&Number(d.neto)===0))return{estado:'REVISAR',motivo:'UUID pendiente o inválido'};
   if(!CONCEPTOS.includes(d.concepto))return{estado:'REVISAR',motivo:'Concepto pendiente de lectura'};
   const r={estado:'VALIDO',trabajador_id:'W-'+d.rfc};
   const doc=d.uuid&&s.docs.find(x=>x.cfdi_uuid===d.uuid);
   if(doc&&doc.nomina_tipo!==d.concepto)return{...r,estado:'CONFLICTO',motivo:'UUID con datos distintos al CFDI ya registrado; original conservado.'};
   return d.sin_timbre?{...r,sin_timbre:true,efecto_fiscal:'NINGUNO'}:r;
  };
  s.agregar=(id,nombre,texto,datos)=>{const formato=nombre.split('.').pop().toUpperCase();s.contenido.set(id,texto);
   s.filas.set(id,{id,documento_id:null,huella:sha(texto),ruta:'privado/'+id,formato,estado:'CONFLICTO',trabajador_id:null,datos:{nombre,formato,...datos}});};
  s.rpc=async(name,{p_accion:a,p_datos:j})=>{
   s.llamadas.push(a+(j.archivo_id?':'+j.archivo_id:''));
   if(name==='control_revision_recibo')return{data:a==='PREPARAR'?{estado:'LISTO',lote_id:'L-'+j.documento_id,token:'t'}:{estado:'VERIFICADO'}};
   if(a==='CONTEXTO')return{data:{contexto:{...j.contexto,desde:'2026-12-07',hasta:'2026-12-13'},archivos:[...s.filas.values()].map(clone),cierres:[],escritura:true}};
   if(a==='INICIAR'){const id='N'+(s.filas.size+1),{nombre,formato,huella}=j.archivo;s.filas.set(id,{id,documento_id:null,huella,ruta:'privado/'+id,formato,estado:'RECIBIENDO',datos:{nombre,formato}});return{data:{...clone(s.filas.get(id))}};}
   if(a==='RECIBIDO')return{data:{}};
   const f=s.filas.get(j.archivo_id);
   if(a==='ABRIR')return{data:{...clone(f),ya_subido:true}};
   if(a==='LECTURA'){
    if(f.documento_id)return{data:{estado:'ARCHIVADO',documento_id:f.documento_id}};
    const d={...j.lectura,nombre:f.datos.nombre,formato:f.formato},r=s.validar(d);
    f.datos={...d,resultado:r};f.trabajador_id=r.trabajador_id||null;f.estado='CONFLICTO';return{data:{...r,contexto:j.contexto}};
   }
   if(a==='REGISTRAR'){
    if(f.documento_id)return{data:{estado:'ARCHIVADO',documento_id:f.documento_id}};
    const r=s.validar(f.datos);if(r.estado!=='VALIDO')return{data:r};
    const doc={id:'D'+(s.docs.length+1),archivo:f.id,cfdi_uuid:f.formato==='XML'?f.datos.uuid||null:null,nomina_tipo:f.formato==='XML'&&f.datos.uuid?f.datos.concepto:null};
    s.docs.push(doc);f.documento_id=doc.id;f.estado='ARCHIVADO';return{data:{...r,estado:'ARCHIVADO',documento_id:doc.id,vinculacion:'PENDIENTE'}};
   }
   throw Error('acción '+a);
  };
  return s;
 }
 // PDF de NOI: identidad, periodo, UUID y neto legibles; el concepto lo decide el texto (sin «extraordinaria» queda pendiente).
 const PDF_TEXTO='Recibo de nómina PERCEPCIONES VACACIONES 1,500.00 PRIMA VACACIONAL 375.00 DEDUCCIONES ISR 64.23 Neto pagado: $1,810.77';
 function lecturaPDF(f,texto){
  const huella=sha(texto);f.huella=huella;
  f.lectura={datos:{recibos:1,rfc:RFC,curp:'PRUP900101HHGXXX01',nss:'12345678901',rfc_emisor:'EMP900101AA1',cfdi_uuid:U1,periodo_inicio:'2026-12-07',periodo_fin:'2026-12-13',
   neto:1810.77,percepciones:1875,deducciones:64.23,otros_pagos:0,concepto:api.clasificarTexto(texto)},errores:[],pendientes:[]};
  archivo.actualizarDatos(f);
 }
 async function abrir(s){
  let estado,busy;const lecturas=[];let enLectura=null;
  const dep={vigente:()=>true,cambio:(e,o)=>{estado=e;busy=o;},usuario:()=>'U',rpc:(...a)=>s.rpc(...a),espera:async()=>{},
   hash:async b=>sha(b),archivo:(texto,nombre)=>archivoDe(nombre,texto),
   storage:{from:()=>({download:async ruta=>{enLectura=ruta.replace('privado/','');s.descargas.push(enLectura);return{data:s.contenido.get(enLectura)};},upload:async(ruta,file)=>{s.contenido.set(ruta.replace('privado/',''),Buffer.from(await file.arrayBuffer()).toString());return{};}})},
   // Módulo 67 real para XML; PDF con la lectura de texto ya resuelta (la capa PDF.js no se prueba aquí).
   leer:async f=>{const nombre=f.file.name;lecturas.push(f.id||nombre);
    if(/\.xml$/i.test(nombre))return archivo.leerArchivo(f,{sinTimbreNetoCero:true});
    lecturaPDF(f,Buffer.from(await f.file.arrayBuffer()).toString());},
   actualizar:f=>archivo.actualizarDatos(f),incorporar:()=>{},verificar:async()=>({})};
  const svc=window.PLATINUM_RECIBOS_CONTEXTO.crear(dep);
  await svc.abrir('o',{empresa_codigo:'EMP',anio:2026,periodicidad:'SEMANAL',semana:26});
  return{svc,get estado(){return estado;},get busy(){return busy;},lecturas,archivo:id=>estado.archivos.find(f=>f.id===id)};
 }
 // Estado guardado por el lector anterior: los tres originales del finiquito y una constancia en cero de otra persona sin
 // finiquito, todos «Concepto pendiente de lectura» y sin regla de concepto.
 const viejo=(formato,extra={})=>({desde:'2026-12-07',hasta:'2026-12-13',rfc:RFC,emisor:'EMP900101AA1',concepto:'POR_CLASIFICAR',resultado:{estado:'REVISAR',motivo:'Concepto pendiente de lectura'},...extra});
 function s26(){
  const s=servidor();
  s.agregar('X1','NOMINA_927.xml',finiquito(),viejo('XML',{uuid:U1,neto:'1810.77'}));
  s.agregar('P1','NOMINA_927.pdf',PDF_TEXTO,viejo('PDF',{uuid:U1,neto:'1810.77'}));
  s.agregar('Z1','NOMINA_926.xml',constancia(),viejo('XML',{uuid:null,neto:'0.00',sin_timbre:true}));
  s.agregar('Z9','NOMINA_950.xml',constancia({rfc:RFC2,folio:'950'}),viejo('XML',{rfc:RFC2,uuid:null,neto:'0.00',sin_timbre:true}));
  return s;
 }

 // 3a. Al abrir el periodo se releen una vez con la regla vigente: XML timbrado, constancias y al final el PDF.
 {const s=s26(),t=await abrir(s);
  eq(t.svc.pendientesRecuperacion(),4,'cuatro originales detenidos por concepto con la regla anterior');
  const rec=await t.svc.recuperar();
  eq(t.lecturas,['X1','Z1','Z9','P1'],'orden: XML timbrado, constancias sin timbre, PDF');
  eq([rec.total,rec.releidos,rec.revalidados,rec.pendientes.map(x=>x.id)],[4,3,0,['Z9']],'tres resueltos; la constancia sin finiquito sigue pendiente');
  const d=id=>s.filas.get(id).datos;
  eq([d('X1').concepto,d('X1').resultado.estado],['FINIQUITO','VALIDO'],'XML del finiquito: concepto por vacaciones y prima en extraordinaria');
  eq([d('P1').concepto,d('P1').resultado.estado,d('P1').concepto_fuente.metodo,d('P1').concepto_fuente.archivo_id],['FINIQUITO','VALIDO','XML_RESPALDO','X1'],'PDF: concepto del XML del mismo UUID');
  eq([d('Z1').concepto,d('Z1').resultado.estado,d('Z1').resultado.efecto_fiscal,d('Z1').concepto_fuente.metodo,d('Z1').concepto_fuente.archivo_id],['NOMINA','VALIDO','NINGUNO','ACOMPANA_FINIQUITO','X1'],'constancia en cero: periodo sin pago junto a su finiquito');
  ok(/constancia de periodo sin pago, sin efecto fiscal/.test(d('Z1').concepto_fundamento),'fundamento de la constancia');
  eq([d('Z9').concepto,d('Z9').resultado.motivo,d('Z9').concepto_regla,d('Z9').concepto_detalle],['POR_CLASIFICAR','Concepto pendiente de lectura','2026-12-15','TipoNomina E · sin percepciones con importe'],'constancia aislada: no se inventa el concepto; queda su diagnóstico');
  const llamadas=s.llamadas.length;await t.svc.recuperar();eq(s.llamadas.length,llamadas,'una sola recuperación por sesión');
  const t2=await abrir(s);eq(t2.svc.pendientesRecuperacion(),0,'otra sesión no vuelve a releer lo leído con la regla vigente');
  const r=t2.svc.resumen();eq(r.listos.sort(),['P1','X1','Z1'],'listos para la confirmación global');eq(r.grupos.length,2,'XML y PDF del mismo UUID en un grupo');
  const l=await t2.svc.confirmarLote();
  eq([l.totales.CONFIRMADO,l.totales.FALLIDO],[3,0],'lote: finiquito, su PDF y la constancia registrados');
  eq(s.docs.map(x=>[x.archivo,x.nomina_tipo]).sort(),[['P1',null],['X1','FINIQUITO'],['Z1',null]],'el CFDI queda como FINIQUITO; el PDF lo representa y la constancia no tiene tipo fiscal');
  eq(s.descargas.filter(x=>x==='Z9').length,1,'la constancia aislada se descargó una sola vez');
 }
 // 3b. Al subir los originales, la constancia puede leerse antes que su finiquito: se resuelve al terminar la carga.
 {const s=servidor(),t=await abrir(s);
  // Se cargan tres a la vez: el finiquito llega con demora para que la constancia se lea antes que él.
  const lento=archivoDe('NOMINA_927.xml',finiquito()),abrirLento=lento.arrayBuffer;lento.arrayBuffer=async()=>{await new Promise(r=>setTimeout(r,60));return abrirLento();};
  await t.svc.subir([archivoDe('NOMINA_926.xml',constancia()),archivoDe('NOMINA_927.pdf',PDF_TEXTO),lento]);
  const por=nombre=>t.estado.archivos.find(f=>f.datos?.nombre===nombre);
  eq(['NOMINA_926.xml','NOMINA_927.xml','NOMINA_927.pdf'].map(x=>[por(x).datos.concepto,por(x).estado]),[['NOMINA','VALIDO'],['FINIQUITO','VALIDO'],['FINIQUITO','VALIDO']],'los tres listos sin importar el orden de lectura');
  eq(t.lecturas.length,3,'cada original se leyó una vez (la constancia se revalidó sin descargar)');
  eq(s.llamadas.filter(x=>x==='LECTURA:'+por('NOMINA_926.xml').id).length,2,'constancia: lectura y revalidación con su finiquito');
  eq(t.svc.pendientesRecuperacion(),0,'nada pendiente tras la carga');eq(t.busy,false,'operación liberada');
 }
 // 3c. «Releer original» en cualquier orden: el PDF primero queda pendiente y se resuelve al releer su XML.
 {const s=s26(),t=await abrir(s);
  await t.svc.reanudar('P1');eq(s.filas.get('P1').datos.resultado.motivo,'Concepto pendiente de lectura','PDF antes que su XML: sin respaldo todavía');
  await t.svc.reanudar('X1');
  eq(['X1','P1'].map(id=>s.filas.get(id).datos.concepto),['FINIQUITO','FINIQUITO'],'al releer el XML se resuelve su PDF');
  eq(s.descargas.filter(x=>x==='P1'),['P1'],'el PDF se revalida con su lectura guardada, sin volver a descargarlo');
  // La constancia leída con la regla anterior no guardó su tipo de nómina: necesita su propia relectura (la del periodo).
  eq([s.filas.get('Z1').datos.concepto,t.svc.pendientesRecuperacion()],['POR_CLASIFICAR',2],'constancia y la otra persona pendientes de relectura');
  await t.svc.recuperar();
  eq(s.filas.get('Z1').datos.concepto,'NOMINA','la recuperación del periodo la resuelve con su finiquito ya leído');
 }
 // 3d. Guardas del respaldo: neto distinto, XML no válido y nómina ordinaria.
 {const s=servidor();
  s.agregar('X1','a.xml',finiquito(),{desde:'2026-12-07',hasta:'2026-12-13',rfc:RFC,emisor:'EMP900101AA1',uuid:U1,neto:'1810.77',concepto:'FINIQUITO',resultado:{estado:'VALIDO'}});
  s.agregar('P1','a.pdf',PDF_TEXTO,{desde:'2026-12-07',hasta:'2026-12-13',rfc:RFC,emisor:'EMP900101AA1',uuid:U1,neto:'1810.00',concepto:'POR_CLASIFICAR',concepto_regla:'2026-12-15',resultado:{estado:'REVISAR',motivo:'Concepto pendiente de lectura'}});
  s.agregar('X2','b.xml',finiquito({rfc:RFC2}),{desde:'2026-12-07',hasta:'2026-12-13',rfc:RFC2,emisor:'EMP900101AA1',uuid:U1.replace('0001','0002'),neto:'1810.77',concepto:'FINIQUITO',resultado:{estado:'REVISAR',motivo:'No hay trabajador inequívoco'}});
  const pend={desde:'2026-12-07',hasta:'2026-12-13',rfc:RFC2,emisor:'EMP900101AA1',uuid:null,neto:'0.00',sin_timbre:true,sin_percepciones:true,concepto:'POR_CLASIFICAR',concepto_regla:'2026-12-15',resultado:{estado:'REVISAR',motivo:'Concepto pendiente de lectura'}};
  s.agregar('Z2','c.xml',constancia({rfc:RFC2,tipo:'O'}),{...pend,tipo_nomina:'O'});
  s.agregar('Z3','d.xml',constancia({rfc:RFC2,folio:'960'}),{...pend,tipo_nomina:'E'});
  s.agregar('Z4','e.xml',constancia({rfc:RFC2,folio:'961'}),{...pend,tipo_nomina:'E',desde:'2026-11-30',hasta:'2026-12-06'});
  const U5=U1.replace('0001','0005');
  s.agregar('X5','f.xml',finiquito({uuid:U5}),{desde:'2026-12-07',hasta:'2026-12-13',rfc:RFC,emisor:'EMP900101AA1',uuid:U5,neto:'1810.77',concepto:'FINIQUITO',resultado:{estado:'REVISAR',motivo:'Identificadores contradictorios'}});
  s.agregar('P5','f.pdf',PDF_TEXTO,{desde:'2026-12-07',hasta:'2026-12-13',rfc:RFC,emisor:'EMP900101AA1',uuid:U5,neto:'1810.77',concepto:'POR_CLASIFICAR',concepto_regla:'2026-12-15',resultado:{estado:'REVISAR',motivo:'Concepto pendiente de lectura'}});
  const t=await abrir(s);
  eq(t.svc.pendientesRecuperacion(),1,'sólo la constancia extraordinaria con finiquito de la misma persona y periodo entra a revalidarse');
  await t.svc.recuperar();
  eq(s.filas.get('P1').datos.concepto,'POR_CLASIFICAR','PDF con neto distinto al XML: no adopta su concepto');
  eq(s.filas.get('Z2').datos.concepto,'POR_CLASIFICAR','constancia que no declara nómina extraordinaria: no se resuelve por su finiquito');
  eq([s.filas.get('Z3').datos.concepto,s.filas.get('Z3').datos.resultado.estado],['NOMINA','VALIDO'],'constancia con finiquito de su periodo (aunque éste espere identidad): resuelta; el servidor valida su propia identidad');
  eq(s.filas.get('Z4').datos.concepto,'POR_CLASIFICAR','constancia de otro periodo: no usa el finiquito de esta semana');
  eq(s.filas.get('P5').datos.concepto,'POR_CLASIFICAR','PDF cuyo XML no está validado: no adopta su concepto');
 }
 // 3e. PDF ya leído con la regla vigente (pendiente) y su XML con la anterior: tras releer el XML, la misma recuperación
 // revalida el PDF sin descargarlo.
 {const s=s26();const p=s.filas.get('P1');p.datos.concepto_regla='2026-12-15';s.filas.delete('Z1');s.filas.delete('Z9');
  const t=await abrir(s);eq(t.svc.pendientesRecuperacion(),1,'sólo el XML con regla anterior');
  const rec=await t.svc.recuperar();
  eq([rec.total,rec.releidos,rec.revalidados,s.filas.get('P1').datos.concepto],[2,1,1,'FINIQUITO'],'XML releído y PDF revalidado en la misma recuperación');
  eq(s.descargas,['X1'],'sólo se descargó el XML');
 }
 const ui=fs.readFileSync('frontend/modulos/84-recibos-contexto-interfaz.js','utf8');
 ok(/data-rl-concepto-detalle/.test(ui)&&/data-rl-concepto-fundamento/.test(ui),'la interfaz muestra el fundamento y el diagnóstico del concepto');
 console.log('PASS recibos finiquito sin aguinaldo: '+n+' comprobaciones (regla del lector, datos guardados, relectura única, PDF por su XML, constancia con su finiquito, orden de carga y relectura manual).');
})().catch(e=>{console.error(e);process.exit(1);});
