// Concepto de un recibo por el pago de su semana (22/12/2026, interfaz). NOI timbra algunos finiquitos como nómina
// ordinaria (TipoNomina O) con sólo vacaciones y prima vacacional: el original no declara su concepto y el servidor lo
// resuelve el XML por el pago de la misma persona, centro y semana con el neto exacto; el PDF toma el concepto de su XML.
// Se prueba el servicio por periodo (módulo 83): revalidación sin descarga de lo que el servidor marca, PDF respaldado en la
// misma recuperación (punto fijo), relectura de lo leído con una regla anterior, carga nueva, lectura local igual a la
// guardada (el lote no la detiene por «La lectura cambió»), concepto del pago retirado y servidor sin la marca.
// Datos ficticios; sin navegador ni red.
const fs=require('fs'),vm=require('vm'),crypto=require('crypto'),assert=require('assert/strict'),{DOMParser}=require('linkedom');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const clone=x=>JSON.parse(JSON.stringify(x)),sha=b=>crypto.createHash('sha256').update(Buffer.from(b)).digest('hex');
const window={},box=vm.createContext({window,Uint8Array,Date,AbortController,setTimeout,clearTimeout,TextDecoder,DOMParser,sha256Hex:async b=>sha(b)});
vm.runInContext(fs.readFileSync('frontend/modulos/25-validaciones-cfdi.js','utf8').match(/function cfdiTotalImportado\(valor\)\{[\s\S]*?\n\}/)[0],box);
for(const m of ['44-respaldo-recibos.js','67-archivo-recibos.js','83-recibos-contexto-servicio.js'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m,'utf8'),box);
const api=window.PLATINUM_RESPALDO_RECIBO,archivo=window.PLATINUM_ARCHIVO_RECIBOS;

const RFC=i=>'PRUE9001'+String(i).padStart(2,'0')+'AB1',UU=i=>'AAAAAAAA-1111-4111-8111-0000000000'+String(i).padStart(2,'0');
const xml=({total,per,ded,ps,rfc,uuid,folio})=>`<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:nomina12="http://www.sat.gob.mx/nomina12" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" TipoDeComprobante="N" Serie="NOMINA" Folio="${folio}" Total="${total}"><cfdi:Emisor Rfc="EMP900101AA1"/><cfdi:Receptor Rfc="${rfc}"/><cfdi:Complemento><nomina12:Nomina TipoNomina="O" FechaInicialPago="2026-12-14" FechaFinalPago="2026-12-20" FechaPago="2026-12-20" TotalPercepciones="${per}" TotalDeducciones="${ded}"><nomina12:Receptor Curp="PRUP900101HHGXXX01" NumSeguridadSocial="12345678901" FechaInicioRelLaboral="2026-07-27"/><nomina12:Percepciones>${ps.map(x=>`<nomina12:Percepcion TipoPercepcion="${x[0]}" Concepto="${x[1]}" ImporteGravado="${x[2]}" ImporteExento="0"/>`).join('')}</nomina12:Percepciones></nomina12:Nomina><tfd:TimbreFiscalDigital UUID="${uuid}" SelloSAT="${'AbC123+/'.repeat(10)}"/></cfdi:Complemento></cfdi:Comprobante>`;
// Finiquito timbrado como nómina ordinaria: 1,256.14 de vacaciones y prima, 21.58 de ISR → 1,234.56 neto.
const ordinario=i=>xml({total:'1234.56',per:'1256.14',ded:'21.58',ps:[['001','VACACIONES','1004.91'],['021','PRIMA VACACIONAL','251.23']],rfc:RFC(i),uuid:UU(i),folio:String(900+i)});
const archivoDe=(nombre,texto)=>({name:nombre,size:Buffer.byteLength(texto),arrayBuffer:async()=>new Uint8Array(Buffer.from(texto)).buffer});
const CONCEPTOS=['NOMINA','FINIQUITO','MIXTO'];

(async()=>{
 {const r=api.extraerXML(ordinario(1),DOMParser,{sinTimbreNetoCero:true});
  eq([r.tipo_nomina,r.concepto.estado,r.neto],['O','POR_CLASIFICAR',1234.56],'el original sólo dice vacaciones y prima en nómina ordinaria: concepto pendiente');}

 // Servidor simulado: concepto obligatorio y, si el original no lo declara, el del pago de su semana (persona y neto exacto).
 function servidor({marca=true}={}){
  const s={filas:new Map(),contenido:new Map(),docs:[],llamadas:[],descargas:[],pagos:new Map()};
  const base=d=>{
   if(d.neto==null)return{estado:'REVISAR',motivo:'Neto pendiente de lectura'};
   if(!CONCEPTOS.includes(d.concepto))return{estado:'REVISAR',motivo:'Concepto pendiente de lectura'};
   return{estado:'VALIDO',trabajador_id:'W-'+d.rfc};
  };
  const pago=d=>marca&&d.formato==='XML'&&Number(d.neto)>0?s.pagos.get(d.rfc+'|'+Number(d.neto).toFixed(2)):null;
  // Un concepto tomado del pago se vuelve a resolver siempre (como recibo_concepto_sin_pago en el servidor).
  const sinPago=d=>{if(d.concepto_fuente?.metodo!=='PAGO_DE_LA_SEMANA')return d;const {concepto_fuente,concepto_fundamento,...x}=d;return {...x,concepto:'POR_CLASIFICAR'};};
  s.validar=d0=>{
   const d=sinPago(d0),r=base(d);if(r.motivo!=='Concepto pendiente de lectura'||!pago(d))return r;
   const tipo=pago(d);
   return{...base({...d,concepto:tipo}),concepto_resuelto:{concepto:tipo,concepto_fundamento:'Concepto '+tipo+' por el pago de la misma persona, centro y semana con el neto exacto (conciliación NOI); el original no lo declara',
    concepto_fuente:{metodo:'PAGO_DE_LA_SEMANA',criterio:'MISMA_PERSONA_CENTRO_SEMANA_NETO_EXACTO',referencias:[{fuente:'NOI'}],concepto_leido:d.concepto}}};
  };
  s.agregar=(id,nombre,texto,datos)=>{const formato=nombre.split('.').pop().toUpperCase();s.contenido.set(id,texto);
   s.filas.set(id,{id,documento_id:null,huella:sha(texto),ruta:'privado/'+id,formato,estado:'CONFLICTO',trabajador_id:null,datos:{nombre,formato,...datos}});};
  s.rpc=async(name,{p_accion:a,p_datos:j})=>{
   s.llamadas.push(a+(j.archivo_id?':'+j.archivo_id:''));
   if(name==='control_revision_recibo')return{data:a==='PREPARAR'?{estado:'LISTO',lote_id:'L-'+j.documento_id,token:'t'}:{estado:'VERIFICADO'}};
   if(a==='CONTEXTO')return{data:{contexto:{...j.contexto,desde:'2026-12-14',hasta:'2026-12-20'},escritura:true,cierres:[],
    archivos:[...s.filas.values()].map(f=>({...clone(f),...(marca?{concepto_por_pago:!f.documento_id&&f.formato==='XML'&&(f.datos?.concepto_fuente?.metodo==='PAGO_DE_LA_SEMANA'
     ?(pago(f.datos)||null)!==f.datos.concepto:f.datos?.resultado?.motivo==='Concepto pendiente de lectura'&&!!pago(f.datos))}:{})}))}};
   if(a==='QUITAR_PAGO'){s.pagos.clear();return{data:{}};}
   if(a==='CAMBIAR_PAGO'){for(const k of s.pagos.keys())s.pagos.set(k,j.tipo);return{data:{}};}
   if(a==='INICIAR'){const id='N'+(s.filas.size+1),{nombre,formato,huella}=j.archivo;s.filas.set(id,{id,documento_id:null,huella,ruta:'privado/'+id,formato,estado:'RECIBIENDO',datos:{nombre,formato}});return{data:{...clone(s.filas.get(id))}};}
   if(a==='RECIBIDO')return{data:{}};
   const f=s.filas.get(j.archivo_id);
   if(a==='ABRIR')return{data:{...clone(f),ya_subido:true}};
   if(a==='LECTURA'){
    if(f.documento_id)return{data:{estado:'ARCHIVADO',documento_id:f.documento_id}};
    const d={...j.lectura,nombre:f.datos.nombre,formato:f.formato},r=s.validar(d);
    f.datos={...(r.concepto_resuelto?d:sinPago(d)),...(r.concepto_resuelto||{}),resultado:r};f.trabajador_id=r.trabajador_id||null;f.estado='CONFLICTO';return{data:{...r,contexto:j.contexto}};
   }
   if(a==='REGISTRAR'){
    if(f.documento_id)return{data:{estado:'ARCHIVADO',documento_id:f.documento_id}};
    const r=s.validar(f.datos);if(r.estado!=='VALIDO')return{data:r};
    if(r.concepto_resuelto){const antes=f.datos.concepto;f.datos={...sinPago(f.datos),...r.concepto_resuelto,resultado:r};
     if(CONCEPTOS.includes(antes)&&antes!==r.concepto_resuelto.concepto)return{data:{estado:'REVISAR',motivo:'El pago de la semana cambió el concepto a '+r.concepto_resuelto.concepto+'; revísalo y vuelve a confirmar',concepto_resuelto:r.concepto_resuelto}};}
    const doc={id:'D'+(s.docs.length+1),archivo:f.id,nomina_tipo:f.formato==='XML'?f.datos.concepto:null};
    s.docs.push(doc);f.documento_id=doc.id;f.estado='ARCHIVADO';return{data:{...r,estado:'ARCHIVADO',documento_id:doc.id,vinculacion:'PENDIENTE'}};
   }
   throw Error('acción '+a);
  };
  return s;
 }
 const PDF=i=>'Recibo de nómina PERCEPCIONES VACACIONES 1004.91 PRIMA VACACIONAL 251.23 DEDUCCIONES ISR 21.58 Neto pagado: $1,234.56 '+i;
 async function abrir(s){
  let estado;const lecturas=[];
  const dep={vigente:()=>true,cambio:e=>{estado=e;},usuario:()=>'U',rpc:(...a)=>s.rpc(...a),espera:async()=>{},
   hash:async b=>sha(b),archivo:(texto,nombre)=>archivoDe(nombre,texto),
   storage:{from:()=>({download:async ruta=>{const id=ruta.replace('privado/','');s.descargas.push(id);return{data:s.contenido.get(id)};},upload:async(ruta,file)=>{s.contenido.set(ruta.replace('privado/',''),Buffer.from(await file.arrayBuffer()).toString());return{};}})},
   leer:async f=>{const nombre=f.file.name;lecturas.push(f.id||nombre);
    if(/\.xml$/i.test(nombre))return archivo.leerArchivo(f,{sinTimbreNetoCero:true});
    const texto=Buffer.from(await f.file.arrayBuffer()).toString(),i=Number(texto.split(' ').pop());f.huella=sha(texto);
    f.lectura={datos:{recibos:1,rfc:RFC(i),curp:'PRUP900101HHGXXX01',nss:'12345678901',rfc_emisor:'EMP900101AA1',cfdi_uuid:UU(i),periodo_inicio:'2026-12-14',periodo_fin:'2026-12-20',
     neto:1234.56,percepciones:1256.14,deducciones:21.58,otros_pagos:0,concepto:api.clasificarTexto(texto)},errores:[],pendientes:[]};
    archivo.actualizarDatos(f);},
   actualizar:f=>archivo.actualizarDatos(f),incorporar:()=>{},verificar:async()=>({})};
  const svc=window.PLATINUM_RECIBOS_CONTEXTO.crear(dep);
  await svc.abrir('o',{empresa_codigo:'EMP',anio:2026,periodicidad:'SEMANAL',semana:38});
  return{svc,lecturas,get estado(){return estado;}};
 }
 const pendiente=(i,extra={})=>({desde:'2026-12-14',hasta:'2026-12-20',pago:'2026-12-20',rfc:RFC(i),emisor:'EMP900101AA1',uuid:UU(i),neto:'1234.56',concepto:'POR_CLASIFICAR',
  concepto_regla:api.REGLA_CONCEPTO,resultado:{estado:'REVISAR',motivo:'Concepto pendiente de lectura'},...extra});
 function s38(o){
  const s=servidor(o);
  s.agregar('X1','NOMINA_901.xml',ordinario(1),pendiente(1,{tipo_nomina:'O',concepto_detalle:'TipoNomina O · 001 VACACIONES 1004.91 · 021 PRIMA VACACIONAL 251.23'}));
  s.agregar('P1','NOMINA_901.pdf',PDF(1),pendiente(1));
  s.agregar('X2','NOMINA_902.xml',ordinario(2),pendiente(2,{tipo_nomina:'O'}));                    // sin pago que lo respalde
  s.agregar('X3','NOMINA_903.xml',ordinario(3),pendiente(3,{concepto_regla:undefined}));            // leído con una regla anterior
  s.pagos.set(RFC(1)+'|1234.56','FINIQUITO');s.pagos.set(RFC(3)+'|1234.56','FINIQUITO');
  return s;
 }

 // 1. Al abrir el periodo: lo que el servidor marca se revalida sin descargar; lo leído con otra regla se relee.
 {const s=s38(),t=await abrir(s);
  eq(t.estado.archivos.map(f=>[f.id,f.concepto_por_pago]),[['X1',true],['P1',false],['X2',false],['X3',true]],'marca del servidor: sólo XML con pago de su semana');
  eq(t.svc.pendientesRecuperacion(),2,'el XML respaldado por su pago y el original de la regla anterior');
  const rec=await t.svc.recuperar();
  eq([rec.total,rec.releidos,rec.revalidados,rec.pendientes],[3,1,2,[]],'tres resueltos en la misma recuperación: uno releído, el XML por su pago y su PDF por el XML');
  eq(s.descargas,['X3'],'sólo se descargó el original leído con una regla anterior');
  ok(!s.llamadas.includes('LECTURA:X2'),'sin pago que lo respalde no se vuelve a enviar');
  for(const id of ['X1','P1','X3']){
   const f=t.estado.archivos.find(x=>x.id===id),d=s.filas.get(id).datos,l=f.datos;
   // Revalidado: el resultado queda en la lectura; releído: en el estado del original (como cualquier lectura nueva).
   eq([d.concepto,d.resultado.estado,l.concepto,l.resultado?.estado||f.estado],['FINIQUITO','VALIDO','FINIQUITO','VALIDO'],id+': FINIQUITO en el servidor y en la lectura local');
   eq(l.concepto_fuente?.metodo,id==='P1'?'XML_RESPALDO':'PAGO_DE_LA_SEMANA',id+': fuente del concepto guardada');
  }
  eq(t.estado.archivos.find(f=>f.id==='X1').datos.concepto_fuente.metodo,'PAGO_DE_LA_SEMANA','el XML se resolvió por el pago de su semana');
  ok(/VACACIONES/.test(s.filas.get('X1').datos.concepto_detalle),'el diagnóstico del original se conserva');
  eq([s.filas.get('X2').datos.concepto,s.filas.get('X2').datos.resultado.motivo],['POR_CLASIFICAR','Concepto pendiente de lectura'],'sin pago: sigue pendiente');
  const llamadas=s.llamadas.length;await t.svc.recuperar();eq(s.llamadas.length,llamadas,'una sola recuperación por sesión');
  const t2=await abrir(s);eq(t2.svc.pendientesRecuperacion(),0,'otra sesión no vuelve a revalidar lo resuelto');
  const r=t.svc.resumen();
  eq([r.listos.sort(),r.grupos.length,r.excluidos.DISCREPANCIA.map(x=>[x.id,x.motivo])],[['P1','X1','X3'],2,[['X2','Concepto pendiente de lectura']]],'listos para la confirmación global; el pendiente queda fuera con su motivo');
  const l=await t.svc.confirmarLote();
  eq([l.totales.CONFIRMADO,l.totales.PENDIENTE,l.totales.FALLIDO],[3,0,0],'lote: sin «La lectura cambió» (lectura local igual a la guardada)');
  eq(s.docs.map(x=>[x.archivo,x.nomina_tipo]).sort(),[['P1',null],['X1','FINIQUITO'],['X3','FINIQUITO']],'los CFDI quedan como FINIQUITO');
 }
 // 2. Carga nueva: la lectura guardada trae el concepto del pago y la local queda igual.
 // El PDF se lee antes que su XML: queda pendiente y se resuelve con el XML al terminar la carga. Un PDF sin XML no se resuelve.
 {const s=servidor();s.pagos.set(RFC(4)+'|1234.56','FINIQUITO');s.pagos.set(RFC(5)+'|1234.56','FINIQUITO');const t=await abrir(s);
  await t.svc.subir([archivoDe('NOMINA_904.pdf',PDF(4)),archivoDe('NOMINA_904.xml',ordinario(4)),archivoDe('NOMINA_905.pdf',PDF(5))]);
  const por=n=>t.estado.archivos.find(f=>f.datos?.nombre===n);
  for(const [n,fuente] of [['NOMINA_904.xml','PAGO_DE_LA_SEMANA'],['NOMINA_904.pdf','XML_RESPALDO']]){const f=por(n),srv=s.filas.get(f.id).datos;
   eq([f.datos.concepto,f.datos.concepto_fuente?.metodo,srv.concepto,srv.resultado.estado],['FINIQUITO',fuente,'FINIQUITO','VALIDO'],n+': concepto igual en ambas lecturas ('+fuente+')');}
  ok(/conciliación NOI/.test(por('NOMINA_904.xml').datos.concepto_fundamento),'fundamento visible en el XML');
  eq([por('NOMINA_905.pdf').datos.concepto,s.filas.get(por('NOMINA_905.pdf').id).datos.resultado.motivo],['POR_CLASIFICAR','Concepto pendiente de lectura'],'PDF sin su XML: sigue pendiente');
  eq(t.svc.pendientesRecuperacion(),0,'nada que recuperar tras la carga');
  const l=await t.svc.confirmarLote();eq([l.totales.CONFIRMADO,l.totales.PENDIENTE],[2,0],'carga nueva registrada en el lote (sin «La lectura cambió»)');
 }
 // Pago retirado antes de registrar: el servidor ya no resuelve y la lectura local vuelve a quedar sin concepto (igual que la guardada).
 {const s=s38();const t=await abrir(s);await t.svc.recuperar();
  await s.rpc('x',{p_accion:'QUITAR_PAGO',p_datos:{}});
  // El servidor marca los XML cuyo concepto del pago ya no da el pago vigente: se revalidan una vez y quedan al día.
  const t2=await abrir(s),x1=()=>t2.estado.archivos.find(f=>f.id==='X1');
  eq([x1().datos.concepto,x1().datos.concepto_fuente.metodo,x1().concepto_por_pago],['FINIQUITO','PAGO_DE_LA_SEMANA',true],'lectura guardada con el concepto del pago, marcada por el servidor');
  eq(t2.svc.resumen().listos.includes('P1'),false,'su PDF no se respalda con un XML marcado sin revalidar');
  eq(t2.svc.pendientesRecuperacion(),3,'los XML con concepto del pago y el PDF respaldado por uno de ellos entran a revalidarse');
  await t2.svc.recuperar();
  const l=x1().datos,g=s.filas.get('X1').datos;
  eq([l.concepto,'concepto_fuente' in l,'concepto_fundamento' in l,l.resultado.motivo,g.concepto],['POR_CLASIFICAR',false,false,'Concepto pendiente de lectura','POR_CLASIFICAR'],'pago retirado: la lectura local vuelve a quedar sin concepto, igual que la guardada');
  ok(!t2.svc.resumen().listos.includes('X1'),'y no entra al lote');
  const p1=t2.estado.archivos.find(f=>f.id==='P1');
  eq([p1.datos.concepto,p1.datos.concepto_fuente?.metodo??null,s.filas.get('P1').datos.concepto,t2.svc.resumen().listos.includes('P1')],['POR_CLASIFICAR',null,'POR_CLASIFICAR',false],'su PDF pierde el concepto que venía de ese XML');
  const t3=await abrir(s);eq([t3.estado.archivos.filter(f=>f.concepto_por_pago).length,t3.svc.pendientesRecuperacion()],[0,0],'deja de marcarse (sin revalidaciones repetidas)');
 }
 // Pago corregido a otro tipo antes de confirmar: la recuperación lo pone al día; si cambia entre la vista y la confirmación,
 // REGISTRAR no registra otro concepto: guarda el nuevo y pide confirmar otra vez.
 {const s=s38();const t=await abrir(s);await t.svc.recuperar();
  await s.rpc('x',{p_accion:'CAMBIAR_PAGO',p_datos:{tipo:'NOMINA'}});
  const l=await t.svc.confirmarLote();
  const fx=t.estado.archivos.find(f=>f.id==='X3');
  eq([l.filas.X3.estado,/cambió el concepto a NOMINA/.test(l.filas.X3.motivo),fx.datos.concepto,s.filas.get('X3').documento_id],['PENDIENTE',true,'NOMINA',null],'concepto cambiado al registrar: no se registra; lectura local al día');
  eq([l.filas.X1.estado,l.filas.P1.estado,/no está registrado o cambió de concepto/.test(l.filas.P1.motivo),s.filas.get('P1').documento_id],['PENDIENTE','PENDIENTE',true,null],'su PDF no se registra con el concepto anterior');
  const t2=await abrir(s);
  eq([t2.estado.archivos.filter(f=>f.concepto_por_pago).length,t2.svc.pendientesRecuperacion()],[0,1],'los XML ya guardados al día; falta revalidar el PDF respaldado');
  await t2.svc.recuperar();
  eq([t2.estado.archivos.find(f=>f.id==='P1').datos.concepto,s.filas.get('P1').datos.concepto],['NOMINA','NOMINA'],'el PDF toma el concepto vigente de su XML');
  const l2=await t2.svc.confirmarLote();eq([l2.filas.X1.estado,l2.filas.P1.estado,s.filas.get('X1').datos.concepto],['CONFIRMADO','CONFIRMADO','NOMINA'],'al confirmar de nuevo se registran juntos');
 }
 // Un PDF releído (regla anterior) antes de que su XML se resolviera por el pago se revalida en la misma recuperación.
 {const s=s38();s.filas.get('P1').datos.concepto_regla=undefined;const t=await abrir(s);
  eq(t.svc.pendientesRecuperacion(),3,'XML marcado, PDF y XML de regla anterior');
  const rec=await t.svc.recuperar();
  eq([rec.pendientes.map(x=>x.id),t.estado.archivos.find(f=>f.id==='P1').datos.concepto,s.filas.get('P1').datos.concepto_fuente?.metodo],[[],'FINIQUITO','XML_RESPALDO'],'PDF releído y después respaldado por su XML');
 }
 // 3. Servidor sin la marca (versión anterior): el cliente no cambia su comportamiento.
 {const s=s38({marca:false}),t=await abrir(s);
  eq(t.estado.archivos.map(f=>f.concepto_por_pago),[undefined,undefined,undefined,undefined],'sin marca del servidor');
  eq(t.svc.pendientesRecuperacion(),1,'sólo el original leído con una regla anterior');
 }
 // 4. Interfaz: aviso de cómo se resuelve un concepto que el original no declara.
 {const ui=fs.readFileSync('frontend/modulos/84-recibos-contexto-interfaz.js','utf8');
  ok(/data-rl-concepto-pago/.test(ui)&&/con un solo tipo: conciliación NOI con su archivo o cheque físico no cancelado/.test(ui),'la interfaz explica la resolución por el pago de la semana');
  ok(/\(d\.formato\|\|f\.formato\)==='XML'&&!d\.sin_timbre&&Number\(d\.neto\)>0&&cf\?\.periodicidad==='SEMANAL'&&f\.concepto_por_pago===false/.test(ui),'el aviso sólo aparece donde aplica (XML semanal con neto, servidor con la regla y sin pago)');}
 console.log('PASS concepto por pago de la semana (interfaz): '+n+' comprobaciones (revalidación sin descarga, relectura, carga nueva, lote sin «La lectura cambió» y servidor anterior).');
})().catch(e=>{console.error(e);process.exit(1);});
