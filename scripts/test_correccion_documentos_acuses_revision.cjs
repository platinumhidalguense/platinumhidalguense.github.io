// Acuses del IMSS: uno de otra empresa, de otra persona o con una fecha que no puede ser llega sin marcar y con el motivo; si el acuse dice
// más movimientos de los que se leyeron, se avisa; y un corte de internet no deja el mismo acuse dos veces. Código real de 04, 14, 21, 29 y
// 116. Texto, nombres, NSS y registros patronales ficticios, sin red.
'use strict';
const assert=require('node:assert/strict'),{webcrypto}=require('node:crypto'),{pagina,partes,modulo}=require('./soporte_interfaz.cjs'),{red}=require('./soporte_documentos_red.cjs');
let n=0;const J=v=>v===undefined?null:JSON.parse(JSON.stringify(v)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const PROPIO='B1234567890',AJENO='Y9999999999',nss=i=>'9900000000'+i,persona=(i,nombre)=>({id:'w'+i,obra_id:'o',nombres:nombre,primer_apellido:'FICTICIA',segundo_apellido:'PRUEBA',nss:nss(i),curp:'',estatus:'ACTIVO',fecha_alta:'2026-06-01',registro_patronal:''});
const renglon=(tipo,i,nombre,fecha)=>`$ ${tipo} ${nombre} 100.00 0 001 0 ${fecha} ${nss(i)} 1 0`;
const constancia=(rp,dice,...r)=>`Constancia de presentación de movimientos afiliatorios Información General EMPRESA FICTICIA En términos de ley ${rp} 2026-06-05 10:00 lote 000001 Relación de movimientos operados ${r.join(' ')} ${dice?`Total de movimientos: ${dice} `:''}Para efectos de lo anterior se expide la presente`;
function mundo(rpCentro=PROPIO){
 const s=red({tablas:{trabajadores:[1,2,3,4].map(i=>persona(i,['UNO','DOS','TRES','CUATRO'][i-1]))},rpc:{control_buscar_persona:()=>({fichas:[],otros:0})}}),avisos=[];let k=0;
 const O={id:'o',nombre:'CENTRO FICTICIO',empresa_codigo:'PLATINUM',registro_patronal:rpCentro};
 const b=pagina('<select id="pdf-cat"></select><input id="pdf-sub"><input id="pdf-sem"><input id="pdf-fecha"><div id="pdf-prev"></div><button id="pdf-btn" class="hide">Archivar</button>',{sb:s.sb,avisos,crypto:webcrypto,Blob,Uint8Array,_uuid:()=>'op-'+(++k),USER:{id:'u',email:'prueba@ficticio.test'},OBRA:O,OBRAS:[O],WORKERS:s.tablas.trabajadores.map(x=>({...x})),DOCSX:[],IA_BANNER:'',EMPRESAS:{PLATINUM:{corto:'PLATINUM'}},
  empresaDeObra:o=>o.empresa_codigo,empresaDeTrabajador:()=>'PLATINUM',esc:v=>String(v??''),money:v=>Number(v).toFixed(2),fmtD:v=>String(v||'').split('-').reverse().join('/'),today:()=>'2026-06-10',skeletonRows:()=>'',fullName:w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' '),isoADMY:v=>v.split('-').reverse().join('/'),isoWeekDe:()=>0,
  textoError:e=>String(e?.message??e),markWrite(){},exigeEdicion:()=>true,loadObraData:async()=>{},closeModal(){b.cerrada=true;},extraerConIA:async()=>null,
  pdfjsLib:{getDocument:({data})=>{const t=Buffer.from(data).toString();return {promise:Promise.resolve({numPages:1,getPage:async()=>({getTextContent:async()=>({items:t.split(' ').map(str=>({str}))})})})};}},
  PDFLib:{PDFDocument:{load:async x=>Buffer.from(x).toString(),create:async()=>{let t='';return {copyPages:async src=>[src],addPage:p=>{t=p;},save:async()=>new Uint8Array(Buffer.from(t))};}}}});
 b.$=i=>b.document.getElementById(i);Object.defineProperty(b.$('pdf-cat'),'value',{value:'ACUSE_IMSS'});b.toast=(m,t)=>avisos.push([t||'',m]);
 b.usar(partes('04',['fechaAcuseISO','indiceAcusesIMSS','estadoAcuseIMSS']),partes('21',['_sinAc','_RUIDO','_tokens','_lev','_simPal','simNombre']),partes('29',['unaVez','guardadoSinConfirmar']),modulo('14'));
 b.leer=async(...ts)=>{await b.parsePdfs({files:ts.map((t,i)=>({name:'acuse'+(i+1)+'.pdf',arrayBuffer:async()=>{const x=Buffer.from(t);return x.buffer.slice(x.byteOffset,x.byteOffset+x.length);}}))});return b.correr('PDFIMP');};
 b.html=()=>b.$('pdf-prev').innerHTML;return {b,s,docs:()=>s.tablas.documentos||[]};
}
const FICHA='FICTICIA PRUEBA UNO';
(async()=>{
 {const {b}=mundo(),x=await b.leer(constancia(PROPIO,1,renglon('1',1,FICHA,'03/06/2026')));eq([x[0].ownerId,x[0].sel],['w1',true],'el acuse correcto llega marcado, como siempre');ok(!/Revisa:|El acuse dice|Compara el número/.test(b.html()),'y sin avisos');}
 for(const [t,re,m] of [[constancia(AJENO,1,renglon('1',1,FICHA,'03/06/2026')),/registro patronal Y9999999999 no es de los capturados para PLATINUM/,'de otra empresa'],
  [constancia(PROPIO,1,renglon('1',1,'MENGANA LOPEZ JOSEFINA','03/06/2026')),/el acuse dice MENGANA LOPEZ JOSEFINA y la ficha es de FICTICIA PRUEBA UNO/,'mismo NSS y otro nombre'],
  [constancia(PROPIO,1,renglon('1',1,FICHA,'03/06/2062')),/la fecha 03\/06\/2062 todavía no llega/,'fecha futura'],[constancia(PROPIO,1,renglon('1',1,FICHA,'31/02/2026')),/la fecha 31\/02\/2026 del acuse no existe/,'fecha imposible']]){
  const {b,docs}=mundo(),x=await b.leer(t);eq(x[0].sel,false,m+': llega sin marcar');ok(re.test(b.html()),m+': dice el motivo');await b.applyPdfImport();eq(docs().length,0,m+': no se archiva solo');
  x[0].sel=true;b.respuesta=false;await b.applyPdfImport();ok(/REVISA: 1/.test(b.preguntas.at(-1))&&docs().length===0,m+': si se marca, se pregunta con el motivo');b.respuesta=true;await b.applyPdfImport();eq(docs().length,1,m+': puede ser legítimo y no se impide');
 }
 {const {b}=mundo(''),x=await b.leer(constancia(AJENO,1,renglon('1',1,FICHA,'03/06/2026')));eq(x[0].sel,true,'sin ningún registro patronal capturado no se afirma nada');}
 {const {b}=mundo();await b.leer(constancia(PROPIO,1,renglon('1',1,FICHA,'13/06/2026')));ok(!/todavía no llega/.test(b.html()),'un movimiento presentado con unos días de anticipación es normal');}
 {const {b}=mundo();await b.leer(constancia(PROPIO,2,renglon('1',1,FICHA,'03/06/2026')));ok(/El acuse dice 2 movimiento\(s\) y se leyó 1/.test(b.html()),'un renglón que no se pudo leer no pasa en silencio');await b.leer(constancia(PROPIO,0,renglon('1',1,FICHA,'03/06/2026')));ok(/Compara el número/.test(b.html()),'si el acuse no trae el total, se pide comparar');}
 // Elegir a otra persona en la lista vuelve a revisar ese renglón.
 {const {b}=mundo(),x=await b.leer(constancia(PROPIO,1,renglon('1',1,FICHA,'03/06/2026')));b.pdfCorregir(0,'ownerId','w2');eq(x[0].sel,true);b.WORKERS[2].nombres='JOSEFINA';b.WORKERS[2].primer_apellido='MENGANA';b.WORKERS[2].segundo_apellido='LOPEZ';b.pdfCorregir(0,'ownerId','w3');ok(x[0].sel===false&&/ficha es de MENGANA/.test(b.$('pdf-duda-0').textContent)&&b.$('pdf-estado-0').textContent==='REVISA','con su aviso');}
 // Cuatro acuses y se pierde la respuesta del primero: cuatro documentos, no cinco.
 {const {b,s,docs}=mundo(),lote=()=>b.leer(...[1,2,3,4].map(i=>constancia(PROPIO,1,renglon('1',i,'FICTICIA PRUEBA '+['UNO','DOS','TRES','CUATRO'][i-1],'03/06/2026'))));
  await lote();s.fallar(/insert:documentos/,'perdida');s.fallar(/select:documentos/,'red');await b.applyPdfImport();ok(/no sabemos si/.test(b.correr('PDFIMP.find(x=>x.fallo).fallo'))&&/Reintentar los 1/.test(b.$('pdf-btn').textContent),'no afirma que no se archivó');
  await b.applyPdfImport();eq([docs().length,new Set(docs().map(d=>d.trabajador_id)).size,s.subidos.size],[4,4,4],'al reintentar no se repite ni el archivo ni el registro');}
 {const {b,s,docs}=mundo();await b.leer(constancia(PROPIO,1,renglon('1',1,FICHA,'03/06/2026')));s.fallar(/^subir/,'perdida');await b.applyPdfImport();await b.applyPdfImport();eq([docs().length,s.subidos.size],[1,1],'el archivo que ya había subido se usa');}
 // Un centro sin registro patronal capturado no tiene con qué comparar: los acuses llegan marcados y se avisa una sola vez.
 {const {b}=mundo('');b.OBRAS.push({id:'o2',empresa_codigo:'PLATINUM',registro_patronal:PROPIO},{id:'o3',empresa_codigo:'JIRE',registro_patronal:'J1111111111'});
  const x=await b.leer(constancia(AJENO,2,renglon('1',1,FICHA,'03/06/2026'),renglon('1',2,'FICTICIA PRUEBA DOS','03/06/2026')));eq(x.map(z=>z.sel),[true,true],'centro nuevo: no se desmarca a nadie');eq((b.html().match(/no tiene capturado el suyo/g)||[]).length,1,'con un solo aviso');
  const y=await b.leer(constancia('J1111111111',1,renglon('1',1,FICHA,'03/06/2026')));ok(y[0].sel===false&&/registro patronal J1111111111 es de JIRE, no de PLATINUM/.test(b.html()),'el de la otra empresa sí se detiene');}
 // En el conciliador (paso 3) el botón ya viene ocupado por la guarda de esa pantalla: se archiva. En la ventana de acuses, ocupado es doble clic.
 {const {b,docs}=mundo();await b.leer(constancia(PROPIO,1,renglon('1',1,FICHA,'03/06/2026')));const boton=b.$('pdf-btn');boton.disabled=true;await b.applyPdfImport();eq(docs().length,0,'doble clic: no repite');boton.dataset.cg='guardar-pdf';await b.applyPdfImport();eq(docs().length,1,'desde el conciliador sí se archiva');}
 // Se pierde la respuesta al anotar el movimiento en la ficha: quedó, y no se dice que no.
 {const {b,s,docs}=mundo();await b.leer(constancia(PROPIO,1,renglon('1',1,FICHA,'03/06/2026')));s.fallar(/update:trabajadores/,'perdida');await b.applyPdfImport();eq([docs().length,s.tablas.trabajadores[0].movimiento_imss,b.WORKERS[0].movimiento_imss,b.avisos.filter(x=>x[0]==='err').length],[1,'ALTA CON ACUSE','ALTA CON ACUSE',0],'sin aviso falso');}
 // Recibos: si uno no se archivó, se dice cuál y por qué (su ventana no se queda abierta con la causa).
 {const {b,s,docs}=mundo();await b.leer(constancia(PROPIO,1,renglon('1',1,FICHA,'03/06/2026')));const caja=b.$;b.$=i=>i==='pdf-cat'?{value:'RECIBO_NOMINA'}:caja(i);b.correr("PDFIMP=[{name:'recibo 7.pdf',sel:true,ownerId:'w1',sem:'S23',bytes:new Uint8Array(4)}]");s.fallar(/insert:documentos/,'red');await b.applyPdfImport();ok(docs().length===0&&b.avisos.some(x=>x[0]==='err'&&/^recibo 7\.pdf: el archivo subió, pero no quedó en el expediente: ./.test(x[1])),JSON.stringify(b.avisos.slice(-2)));}
 console.log(`PASS documentos · revisión de acuses: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
