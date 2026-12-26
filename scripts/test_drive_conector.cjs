// Conector de Drive de SÓLO LECTURA (17/12/2026): cliente con lista cerrada, sincronizador, clasificador y lectores reales de
// PLATINUM (módulos 44 y 68) contra un Drive simulado y PostgreSQL (PGlite). Datos ficticios; nunca toca una carpeta real.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path');
const XLSX=require('xlsx-js-style'),JSZip=require('jszip'),{DOMParser}=require('linkedom');
const {O,W,RAIZ,crearBase,servicio,como,USUARIOS}=require('./soporte_drive_pg.cjs');
const {crearDriveSimulado,CARPETA,ATAJO,ALCANCE}=require('./soporte_drive_simulado.cjs');
const {generar,destino}=require('./construir_drive_lectura.cjs');
const F=path.join(__dirname,'../supabase/functions/drive-lectura/');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

// ── Fixtures ficticias.
const id=s=>(s+'_0123456789abcdefghij').slice(0,24).replace(/[^A-Za-z0-9_-]/g,'_');
const UA='AAAAAAAA-1111-2222-3333-444444444444',UB='BBBBBBBB-1111-2222-3333-444444444444';
const SELLO='QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5eg==';
const xmlNomina=(uuid,total,rfc,curp,nss)=>`<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:nomina12="http://www.sat.gob.mx/nomina12" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="4.0" TipoDeComprobante="N" Total="${total}" Fecha="2026-05-04T10:00:00">
 <cfdi:Emisor Rfc="EMP010101AB1" Nombre="EMPRESA FICTICIA"/>
 <cfdi:Receptor Rfc="${rfc}" Nombre="PERSONA FICTICIA"/>
 <cfdi:Complemento>
  <nomina12:Nomina Version="1.2" TipoNomina="O" FechaPago="2026-05-04" FechaInicialPago="2026-04-27" FechaFinalPago="2026-05-03" TotalPercepciones="${(Number(total)+200).toFixed(2)}" TotalDeducciones="200.00">
   <nomina12:Emisor RegistroPatronal="Y1234567101"/>
   <nomina12:Receptor Curp="${curp}" NumSeguridadSocial="${nss}" NumEmpleado="1"/>
   <nomina12:Percepciones><nomina12:Percepcion TipoPercepcion="001" Clave="001" Concepto="SUELDO" ImporteGravado="${(Number(total)+200).toFixed(2)}" ImporteExento="0.00"/></nomina12:Percepciones>
  </nomina12:Nomina>
  <tfd:TimbreFiscalDigital UUID="${uuid}" SelloSAT="${SELLO}"/>
 </cfdi:Complemento>
</cfdi:Comprobante>`;
// PDF simulado: el getDocumentProxy de prueba entrega las líneas con coordenadas como lo haría pdf.js.
const pdf=(...paginas)=>'%PDF-SIMULADO\n'+JSON.stringify(paginas.map(p=>p.map((t,i)=>Array.isArray(t)?t:[60,780-i*15,t])));
const getDocumentProxy=async b=>{
 const s=Buffer.from(b).toString('utf8');if(!s.startsWith('%PDF-SIMULADO\n'))throw new Error('PDF dañado');
 const paginas=JSON.parse(s.slice(14));
 return {numPages:paginas.length,destroy:async()=>{},getPage:async i=>({getTextContent:async()=>({items:paginas[i-1].map(([x,y,t])=>({str:t,transform:[1,0,0,10,x,y],width:t.length*5}))})})};
};
const reciboB=(neto)=>pdf(['RECIBO DE NOMINA','EMPRESA FICTICIA SA DE CV','RFC del emisor: EMP010101AB1','Registro patronal: Y12-34567-10-1','DATOS DEL TRABAJADOR',
 'Nombre: BETO PRUEBA DOS','CURP: PUDB810202HDFXXX02','Del 04/05/2026 al 10/05/2026',`Total percepciones: ${(neto+100).toFixed(2)}`,'Total deducciones: 100.00',
 `Neto pagado: ${neto.toFixed(2)}`,'Folio fiscal: '+UB.toLowerCase(),'Sello digital del SAT: '+SELLO,'Cadena Original del complemento']);
const libroNomina=()=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['REPORTE DE NOMINA S5 (FICTICIO)'],[],
 ['NO','NOMBRE','PERCEPCIONES','DEDUCCIONES','NETO'],[1,'ANA',1200,200,1000],[2,'BETO',1000,100,900]]),'S5');return XLSX.write(wb,{type:'buffer',bookType:'xlsx'});};
const docx=async texto=>{const z=new JSZip();z.file('[Content_Types].xml','<Types/>');
 z.file('word/document.xml','<w:document xmlns:w="w"><w:body>'+texto.map(t=>`<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`).join('')+'</w:body></w:document>');
 return z.generateAsync({type:'nodebuffer'});};

(async()=>{
 const {crearClienteDrive,ErrorDrive,EXPORTAR}=await import(F+'drive-api.js');
 const {crearSincronizador}=await import(F+'sincronizador.js');
 const {crearClasificador,CATEGORIAS,nssValido}=await import(F+'clasificador.js');
 const {crearLectoresContenido}=await import(F+'lectores-contenido.js');
 const {lector,contexto}=await import(F+'lectores.generado.js');

 // ── Lectores compartidos al día con el navegador (sin copia desfasada).
 ok(require('node:fs').readFileSync(destino,'utf8')===generar(),'lectores.generado.js coincide con los módulos 44 y 68');

 const {db,con}=await crearBase();try{
 const q=async(s,p=[])=>(await db.query(s,p)).rows,uno=async(s,p=[])=>(await q(s,p))[0];
 const rpc=async(uid,fn,args)=>{await como(db,uid);try{return (await db.query(`select public.${fn}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args)).rows[0].r;}finally{await como(db,undefined);}};
 const srv=(a,d)=>servicio(db,a,d);
 const ALIAS=new Map();const el=async nombre=>uno(`select * from platinum_internal.drive_elementos where file_id=$1`,[ALIAS.get(nombre)]);

 // ── Taxonomía: el clasificador y la base hablan de las mismas categorías.
 const tax=(await q('select categoria from platinum_internal.drive_taxonomia order by categoria')).map(r=>r.categoria);
 ok(JSON.stringify(tax)===JSON.stringify([...CATEGORIAS].sort()),'categorías del clasificador = taxonomía de la base');
 ok(nssValido('12345678903')&&!nssValido('12345678901'),'dígito verificador del NSS');

 // ── Cuenta de servicio ficticia: par de llaves local, nunca una credencial real.
 const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const cred={client_email:'lector@prueba-ficticia.iam.gserviceaccount.com',private_key:privateKey};
 const d=crearDriveSimulado({llavePublica:publicKey});
 const lectores=crearLectoresContenido({getDocumentProxy,XLSX,JSZip,contexto});
 const clasificador=crearClasificador({lector,contexto,DOMParser,...lectores});
 let registros=[];
 const cliente=(extra={})=>crearClienteDrive({fetch:d.fetch,credenciales:cred,registrar:l=>registros.push(l),esperar:async()=>{},...extra});
 const correr=async(o={})=>{const s=crearSincronizador({drive:o.drive||cliente(),servicio:srv,clasificador,presupuestoMs:o.presupuesto??600000,tamPagina:o.pagina??2,tamCambios:3,lote:4,
   direccionAvisos:o.avisos??null,reloj:o.reloj,nuevoId:()=>crypto.randomUUID()});
  try{return await s.correr(con,o);}catch(e){return {error:e};}};

 // ── Sin credenciales: no hay cliente; la conexión queda «sin autorización».
 assert.throws(()=>crearClienteDrive({fetch:d.fetch,credenciales:null}),/SIN_CREDENCIALES/);n++;
 await srv('SIN_ACCESO',{conexion:con,motivo:'SIN_CREDENCIALES',detalle:'Falta la cuenta de servicio'});
 ok((await uno('select estado from platinum_internal.drive_conexiones')).estado==='SIN_AUTORIZACION','sin credenciales: SIN_AUTORIZACION');

 // ── Árbol ficticio. La raíz todavía NO está compartida con la cuenta de servicio.
 const A=(nombre,padre,x={})=>{const i=id(x.id||nombre.replace(/[^A-Za-z0-9]/g,'').toUpperCase());ALIAS.set(nombre,i);return d.agregar({id:i,name:nombre,parents:[padre],mimeType:'application/pdf',...x});};
 d.agregar({id:RAIZ,name:'INFONAVIT PRUEBA',parents:['MIUNIDAD_0123456789abcde'],mimeType:CARPETA});
 const NOM=A('NOMINAS',RAIZ,{mimeType:CARPETA}).id,S05=A('S05',NOM,{mimeType:CARPETA}).id,IMSS=A('IMSS',RAIZ,{mimeType:CARPETA}).id;
 const BAN=A('BANCOS',RAIZ,{mimeType:CARPETA}).id,CON=A('CONTRATOS',RAIZ,{mimeType:CARPETA}).id;
 A('cfdi_w1_s5.xml',S05,{mimeType:'text/xml',contenido:xmlNomina(UA,'1000.00','PUAA800101AB1','PUAA800101MDFXXX01','12345678903')});
 A('recibo_w2_s6.pdf',S05,{contenido:reciboB(900)});
 A('reporte_nomina_s5.xlsx',S05,{mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',contenido:libroNomina()});
 A('vacio.pdf',NOM,{contenido:''});
 A('SUA mayo.pdf',IMSS,{contenido:pdf(['SISTEMA UNICO DE AUTODETERMINACION','RESUMEN DE LIQUIDACION','REGISTRO PATRONAL: Y12-34567-10-1','PERIODO DE PAGO: 05/2026','TOTAL A PAGAR: $12,345.67'])});
 A('foto_identificacion.jpg',IMSS,{mimeType:'image/jpeg',contenido:'JPEG-FICTICIO'});
 A('dispersion s5.pdf',BAN,{contenido:pdf(['COMPROBANTE DE OPERACION SPEI','BENEFICIARIO: ANA','CLAVE DE RASTREO: ABC123456789','BENEFICIARIO: BETO','CLAVE DE RASTREO: ABC123456790','BENEFICIARIO: CARLA','CLAVE DE RASTREO: ABC123456791'])});
 A('spei_w1.pdf',BAN,{contenido:pdf(['COMPROBANTE DE TRANSFERENCIA','CLAVE DE RASTREO: XYZ987654321','IMPORTE: 1,000.00','FECHA DE OPERACION: 09/05/2026','CUENTA DESTINO: ****1234'])});
 A('contrato_w3.docx',CON,{mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',contenido:await docx(['CONTRATO INDIVIDUAL DE TRABAJO POR TIEMPO DETERMINADO','CURP: PUTC820303MDFXXX03'])});
 A('Minuta de obra',CON,{mimeType:'application/vnd.google-apps.document',exportaciones:{'text/plain':'BITACORA DE OBRA ficticia: avance semanal'}});
 A('Encuesta',RAIZ,{mimeType:'application/vnd.google-apps.form'});
 A('Atajo a NOMINAS',RAIZ,{mimeType:ATAJO,destino:NOM});
 const EXT=d.agregar({id:id('EXTERNO'),name:'EXTERNO',parents:['MIUNIDAD_0123456789abcde'],mimeType:CARPETA}).id;
 const SECRETO=d.agregar({id:id('SECRETO'),name:'secreto.pdf',parents:[EXT],mimeType:'application/pdf',contenido:pdf(['NO DEBE LEERSE'])}).id;
 A('Atajo externo',RAIZ,{mimeType:ATAJO,destino:SECRETO});
 A('escaneo.pdf',RAIZ,{contenido:pdf([])});
 A('grande.zip',RAIZ,{mimeType:'application/zip',contenido:'ZIP',tamano:30_000_000});
 const SUELTO=d.agregar({id:id('SUELTO'),name:'compartido_suelto.pdf',parents:[EXT],mimeType:'application/pdf',contenido:pdf(['OTRO'])}).id;
 d.compartir(SUELTO); // compartido directamente con la cuenta, pero fuera del árbol autorizado

 // ── Sin acceso a la raíz: la verificación falla sin enumerar nada.
 let r=await correr({verificarSiempre:true});
 ok(r.error instanceof ErrorDrive&&(await uno('select estado from platinum_internal.drive_conexiones')).estado==='SIN_ACCESO','raíz no compartida: SIN_ACCESO');
 ok(!d.llamadas('files.list').length&&!d.llamadas('files.get.media').length,'sin acceso no enumera ni descarga');

 // ── Se comparte la raíz como Lector: verificación, unidad y acceso efectivo.
 d.compartir(RAIZ);
 const antes=d.instantanea();
 r=await correr({verificarSiempre:true,presupuesto:20000,reloj:(()=>{let t=0;return ()=>(t+=1500);})()});
 let c=await uno('select * from platinum_internal.drive_conexiones');
 ok(c.identidad===cred.client_email&&c.unidad_tipo==='MI_UNIDAD','identidad y unidad detectadas');
 ok(c.cursor_cambios==='0'||Number(c.cursor_cambios)>=0,'cursor de cambios tomado antes del inventario');
 ok(d.ultimaAsercion.scope===ALCANCE&&ALCANCE.endsWith('/drive.readonly'),'el token se pide sólo con drive.readonly');
 ok(jsonb(c.inventario).pendientes?.length>0,'presupuesto agotado: el inventario queda a medias con punto de control');
 const parcial=(await uno('select count(*)::int n from platinum_internal.drive_elementos')).n;

 // ── Reanudación hasta terminar (paginación de 2 en 2, carpetas anidadas, atajos, Workspace).
 for(let i=0;i<6&&jsonb((await uno('select inventario from platinum_internal.drive_conexiones')).inventario).pendientes?.length;i++)r=await correr();
 c=await uno('select * from platinum_internal.drive_conexiones');
 ok(c.estado==='SINCRONIZADA'&&!jsonb(c.inventario).pendientes?.length,'inventario completo');
 const total=(await uno('select count(*)::int n from platinum_internal.drive_elementos')).n;
 ok(total===20&&total>parcial,'20 elementos del árbol, reanudados sin duplicar ('+total+')');
 ok(d.llamadas('files.list').some(l=>l.q.pageToken),'paginación con nextPageToken');
 ok(!(await uno(`select 1 x from platinum_internal.drive_elementos where file_id in ($1,$2,$3)`,[EXT,SECRETO,SUELTO])),'nada fuera del árbol se guarda');
 const rutaS05=(await el('recibo_w2_s6.pdf')).ruta;ok(rutaS05==='NOMINAS/S05/recibo_w2_s6.pdf','ruta lógica anidada');
 ok((await el('Atajo a NOMINAS')).lectura==='NO_REQUIERE'&&(await el('Atajo externo')).lectura==='FUERA_DE_ALCANCE','atajos: destino dentro / fuera del árbol');
 ok((await el('Encuesta')).lectura==='FUERA_DE_ALCANCE'&&(await el('Minuta de obra')).exportar_como==='text/plain','Workspace: formulario sin exportación; documento exportable');
 ok((await el('vacio.pdf')).lectura==='NO_LEIBLE'&&(await el('grande.zip')).lectura==='NO_LEIBLE','vacíos y mayores de 25 MB no se leen');

 // ── Lectura de la cola (varias corridas acotadas).
 for(let i=0;i<6;i++){const k=(await srv('COLA',{conexion:con})).pendientes;if(!k)break;await correr();}
 const cat=async x=>(await el(x)).categoria,lec=async x=>(await el(x)).lectura;
 ok(await cat('cfdi_w1_s5.xml')==='CFDI_NOMINA_XML','XML de nómina');
 ok(await cat('recibo_w2_s6.pdf')==='RECIBO_NOMINA_PDF','recibo PDF timbrado');
 ok(await cat('reporte_nomina_s5.xlsx')==='NOMINA_REPORTE','reporte de nómina en hoja');
 ok(await cat('SUA mayo.pdf')==='SUA_ARCHIVO','SUA');
 ok(await cat('dispersion s5.pdf')==='COMPROBANTE_BANCARIO_GLOBAL'&&await cat('spei_w1.pdf')==='COMPROBANTE_BANCARIO_INDIVIDUAL','comprobante global e individual');
 ok(await cat('contrato_w3.docx')==='CONTRATO_LABORAL','contrato en Word');
 ok(await cat('Minuta de obra')==='ADMIN_OBRA_OTRO','Google Docs exportado a texto');
 ok(await lec('foto_identificacion.jpg')==='REQUIERE_VLM'&&await lec('escaneo.pdf')==='REQUIERE_VLM','imagen y escaneo: lectura visual autorizada aparte');
 ok(!d.llamadas('files.get.media').some(l=>[ALIAS.get('grande.zip'),ALIAS.get('vacio.pdf'),ALIAS.get('Encuesta'),SECRETO,SUELTO].includes(l.id)),'nunca descarga lo no legible ni lo externo');
 ok(!d.llamadas('files.export').some(l=>l.id===ALIAS.get('Encuesta'))&&d.llamadas('files.export').every(l=>Object.values(EXPORTAR).includes(l.q.mimeType)),'exportación sólo en formatos de lectura');

 // ── Procedencia por campo y vínculos.
 const ext=async(x,campo)=>uno(`select * from platinum_internal.drive_extracciones where file_id=$1 and campo=$2 and vigente`,[ALIAS.get(x),campo]);
 let e=await ext('recibo_w2_s6.pdf','cfdi_uuid');
 ok(e.pagina===1&&e.coordenadas?.y===780-11*15&&e.metodo==='PDF_TEXTO'&&e.lector==='PLATINUM_CAMPOS_RECIBO.leer'&&e.version>0&&/Folio fiscal/i.test(e.fragmento),'procedencia: página, coordenadas, fragmento, método, lector y versión');
 e=await ext('cfdi_w1_s5.xml','cfdi_uuid');ok(e.seccion==='tfd:TimbreFiscalDigital/@UUID'&&e.validacion==='VALIDADO','procedencia XML por sección');
 const asoc=async x=>q(`select * from platinum_internal.drive_asociaciones where file_id=$1 and estado='VIGENTE'`,[ALIAS.get(x)]);
 ok((await asoc('cfdi_w1_s5.xml')).some(a=>a.relacion==='MISMO_CFDI'&&a.trabajador_id===W.w1),'XML vinculado a la ficha por UUID (sin duplicar el CFDI)');
 ok((await asoc('recibo_w2_s6.pdf')).some(a=>a.relacion==='MISMO_CFDI'&&a.trabajador_id===W.w2),'PDF vinculado por UUID al CFDI existente');
 ok((await asoc('SUA mayo.pdf')).some(a=>a.nivel==='REGISTRO_PATRONAL'&&a.registro_patronal==='Y1234567101'&&!a.trabajador_id),'SUA a nivel de registro patronal, no a una persona');
 ok((await asoc('contrato_w3.docx')).some(a=>a.relacion==='IDENTIDAD'&&a.trabajador_id===W.w3),'contrato vinculado por identidad única');
 ok((await q(`select * from platinum_internal.drive_propuestas where file_id=$1 and tipo='ALTA_DOCUMENTO'`,[ALIAS.get('contrato_w3.docx')])).length===1,'alta al expediente sólo como propuesta');
 ok((await uno(`select count(*)::int n from public.documentos`)).n===7,'PLATINUM no crea documentos ni copias por la lectura de Drive');
 const d1=await el('cfdi_w1_s5.xml');ok(d1.vinculado_ficha_en&&d1.cfdi_validado_en&&d1.leido_en&&d1.clasificado_en,'estados separados: leído, clasificado, ficha, CFDI');

 // ── Ficha tras recargar y permisos por rol/centro.
 const det=await rpc(USUARIOS.contador,'drive_elemento_detalle',[con,ALIAS.get('recibo_w2_s6.pdf')]);
 ok(det.extracciones.some(x=>x.campo==='cfdi_uuid')&&det.asociaciones.some(a=>a.trabajador_id===W.w2),'detalle con procedencia y ficha tras recarga');
 const lista=async uid=>(await rpc(uid,'drive_elementos_listar',[con,'{}',200,null])).filas.map(f=>f.file_id);
 ok(!(await lista(USUARIOS.restringido)).includes(ALIAS.get('contrato_w3.docx'))&&(await lista(USUARIOS.contador)).includes(ALIAS.get('contrato_w3.docx')),'centro restringido no ve el contrato de otro centro');
 await rechazaRpc(rpc(USUARIOS.contratos,'drive_panel',[con]));

 // ── Avisos de cambios (changes.watch) y su validación.
 r=await correr({avisos:'https://proyecto-ficticio.supabase.co/functions/v1/drive-lectura'});
 const canal=[...d.canales.values()].at(-1);
 ok(canal&&canal.type==='web_hook'&&canal.address.startsWith('https://'),'canal de avisos registrado (sólo HTTPS)');
 ok((await srv('CANAL_VALIDO',{canal:canal.id,token:canal.token})).conexion===con&&!(await srv('CANAL_VALIDO',{canal:canal.id,token:'x'})).conexion,'aviso válido sólo con su token');
 await q(`update platinum_internal.drive_conexiones set canal=jsonb_set(canal,'{expira}',to_jsonb((now()+interval '1 hour')::text))`);
 await correr({avisos:'https://proyecto-ficticio.supabase.co/functions/v1/drive-lectura'});
 ok(d.canales.get(canal.id).activo===false&&[...d.canales.values()].filter(x=>x.activo).length===1,'renovación detiene el canal anterior');

 // ── Instantánea: varias corridas sin cambios del usuario no alteran el Drive.
 await correr();await correr();
 ok(d.instantanea()===antes,'el Drive simulado queda idéntico tras inventario, lectura y avisos');

 // ── Cambios incrementales del usuario de Drive.
 const media=()=>d.llamadas('files.get.media').length;
 A('nuevo_spei.pdf',BAN,{contenido:pdf(['COMPROBANTE DE TRANSFERENCIA','CLAVE DE RASTREO: NEW123456789','IMPORTE: 900.00'])});
 d.fallar({operacion:'files.get.media',id:ALIAS.get('nuevo_spei.pdf'),estado:503,veces:2});
 const shaAnt=(await el('recibo_w2_s6.pdf')).sha256;
 d.modificar(ALIAS.get('recibo_w2_s6.pdf'),{contenido:reciboB(950)});
 const mSua=media();d.modificar(ALIAS.get('SUA mayo.pdf'),{name:'SUA mayo 2026.pdf'},{mismoContenido:true});
 // Otra carpeta compartida con la cuenta, ajena al árbol: el archivo sigue visible pero ya no pertenece a la raíz autorizada.
 const OTRA=d.agregar({id:id('OTRACOMPARTIDA'),name:'Otra compartida',parents:['MIUNIDAD_0123456789abcde'],mimeType:CARPETA}).id;d.compartir(OTRA);
 d.mover(ALIAS.get('spei_w1.pdf'),OTRA);
 d.papelera(ALIAS.get('foto_identificacion.jpg'));
 d.revocar(ALIAS.get('contrato_w3.docx'));
 const EXT2=d.agregar({id:id('EXT2'),name:'Cedulas',parents:[EXT],mimeType:CARPETA}).id;
 d.agregar({id:id('CEDULA1'),name:'cedula mayo.pdf',parents:[EXT2],mimeType:'application/pdf',contenido:pdf(['CEDULA DE DETERMINACION DE CUOTAS','REGISTRO PATRONAL: Y76-54321-10-9','PERIODO DE PAGO: 05/2026'])});
 d.mover(EXT2,IMSS);
 d.modificar(BAN,{name:'BANCOS 2026'},{mismoContenido:true});
 for(let i=0;i<5;i++){await correr();if(!(await srv('COLA',{conexion:con})).pendientes)break;}
 ok((await el('nuevo_spei.pdf'))?.categoria==='COMPROBANTE_BANCARIO_INDIVIDUAL','archivo nuevo leído (con reintentos ante 503)');
 const rb=await el('recibo_w2_s6.pdf');
 ok(rb.sha256!==shaAnt&&rb.version_leida===rb.version&&Number((await ext('recibo_w2_s6.pdf','neto')).valor)===950,'versión nueva releída');
 ok((await q(`select * from platinum_internal.drive_asociaciones where file_id=$1 and estado='REEMPLAZADA'`,[ALIAS.get('recibo_w2_s6.pdf')])).length>=1
  &&(await q(`select * from platinum_internal.drive_reparaciones where file_id=$1 and fuente='DRIVE'`,[ALIAS.get('recibo_w2_s6.pdf')])).length>=1,'vínculo anterior reemplazado con bitácora de reparación');
 ok((await q(`select * from platinum_internal.drive_propuestas where file_id=$1 and tipo='DISCREPANCIA' and estado='PENDIENTE'`,[ALIAS.get('recibo_w2_s6.pdf')])).length>=1
  &&Number((await uno(`select nomina_neto from public.documentos where id='40000000-0000-4000-8000-0000000000d5'`)).nomina_neto)===900,'neto distinto: propuesta, PLATINUM sin cambios');
 ok(d.llamadas('files.get.media',ALIAS.get('SUA mayo.pdf')).length===1&&(await el('SUA mayo.pdf')).nombre==='SUA mayo 2026.pdf'&&media()>=mSua,'renombrar no vuelve a descargar');
 ok((await el('spei_w1.pdf')).situacion==='FUERA_DE_ARBOL'&&(await el('foto_identificacion.jpg')).situacion==='EN_PAPELERA'&&(await el('contrato_w3.docx')).situacion==='SIN_ACCESO','movido, papelera y revocado');
 ok((await q(`select * from platinum_internal.drive_extracciones where file_id=$1`,[ALIAS.get('contrato_w3.docx')])).length>0&&(await asoc('contrato_w3.docx')).length>0,'la evidencia de PLATINUM se conserva');
 ok((await uno(`select ruta from platinum_internal.drive_elementos where file_id=$1`,[id('CEDULA1')]))?.ruta==='IMSS/Cedulas/cedula mayo.pdf','carpeta que entra al árbol: su subárbol se inventaría');
 ok((await uno(`select categoria from platinum_internal.drive_elementos where file_id=$1`,[id('CEDULA1')])).categoria==='CEDULA_CUOTAS_IMSS','cédula leída a nivel patronal');
 ok((await el('dispersion s5.pdf')).ruta==='BANCOS 2026/dispersion s5.pdf','carpeta renombrada: rutas de los descendientes');
 ok(!(await uno(`select 1 x from platinum_internal.drive_elementos where file_id=$1`,[SUELTO])),'cambio de un archivo compartido fuera del árbol: ignorado');

 // ── Evento perdido: cambio silencioso; lo recupera el inventario completo periódico.
 d.modificar(ALIAS.get('reporte_nomina_s5.xlsx'),{contenido:libroNomina().reverse()},{silencioso:true});
 d.mover(ALIAS.get('escaneo.pdf'),EXT,{silencioso:true});
 await correr();ok((await el('reporte_nomina_s5.xlsx')).version_leida===1,'sin aviso no se detecta de inmediato');
 await q(`update platinum_internal.drive_conexiones set ultimo_inventario=now()-interval '8 days'`);
 for(let i=0;i<6;i++){await correr();const cc=await uno('select inventario from platinum_internal.drive_conexiones');if(!jsonb(cc.inventario).pendientes?.length&&!(await srv('COLA',{conexion:con})).pendientes)break;}
 const rx=await el('reporte_nomina_s5.xlsx');
 ok(rx.version>1&&rx.version_leida===rx.version,'inventario periódico recupera el cambio perdido');
 ok((await el('escaneo.pdf')).situacion==='SIN_ACCESO','lo que ya no aparece en el árbol queda «sin acceso», sin borrar evidencia');

 // ── Error persistente por archivo y reanudación; pausa.
 A('falla.pdf',RAIZ,{contenido:pdf(['COMPROBANTE DE TRANSFERENCIA','CLAVE DE RASTREO: ERR123456789'])});
 d.fallar({operacion:'files.get.media',id:ALIAS.get('falla.pdf'),estado:500,veces:5});
 await correr();
 let cola=await uno(`select * from platinum_internal.drive_cola where file_id=$1`,[ALIAS.get('falla.pdf')]);
 ok(cola.estado==='PENDIENTE'&&cola.intentos===1&&/500/.test(cola.error),'error por archivo con reintento programado (los demás siguen)');
 await rpc(USUARIOS.vip,'drive_operar',[con,'PAUSAR','{}']);
 await q(`update platinum_internal.drive_cola set proximo_intento=now() where file_id=$1`,[ALIAS.get('falla.pdf')]);
 const mp=media();r=await correr();ok(r.pausada&&media()===mp,'en pausa no lee');
 await rpc(USUARIOS.vip,'drive_operar',[con,'REANUDAR','{}']);
 await correr();cola=await uno(`select * from platinum_internal.drive_cola where file_id=$1`,[ALIAS.get('falla.pdf')]);
 ok(cola.estado==='HECHO','reanudado: el archivo se lee al reintentar');

 // ── Lista cerrada del cliente: nada sale a la red fuera de las operaciones de lectura.
 const dr=cliente(),nLog=d.log.length;
 const rechazo=async(p,re,m)=>{await assert.rejects(p,re,m);n++;};
 await rechazo(dr._pedir('files.update','/files/'+RAIZ,{}),/OPERACION_NO_PERMITIDA/);
 await rechazo(dr._pedir('files.delete','/files/'+RAIZ,{}),/OPERACION_NO_PERMITIDA/);
 await rechazo(dr._pedir('permissions.create','/files/'+RAIZ+'/permissions',{}),/OPERACION_NO_PERMITIDA/);
 await rechazo(dr._pedir('files.get','/files/'+RAIZ,{addParents:'x'}),/PARAMETRO_NO_PERMITIDO/);
 await rechazo(dr._pedir('files.get','/files/'+RAIZ+'/copy',{}),/RUTA_NO_PERMITIDA/);
 await rechazo(dr._pedir('files.list','/files',{q:"name contains 'NOMINA'"}),/CONSULTA_NO_PERMITIDA/);
 await rechazo(dr._pedir('files.list','/files',{q:`'${RAIZ}' in parents or trashed = true`}),/CONSULTA_NO_PERMITIDA/);
 await rechazo(dr._pedir('files.export','/files/'+RAIZ+'/export',{mimeType:'application/pdf'}),/EXPORTACION_NO_PERMITIDA/);
 await rechazo(dr._pedir('files.get.media','/files/'+RAIZ,{alt:'json'}),/PARAMETRO_NO_PERMITIDO/);
 await rechazo(dr._pedir('changes.watch','/changes/watch',{pageToken:'1'},{cuerpo:{id:'x',type:'web_hook',address:'http://inseguro'}}),/CANAL_NO_PERMITIDO/);
 await rechazo(dr._pedir('files.get','/files/'+RAIZ,{fields:'id'},{cuerpo:{name:'x'}}),/CUERPO_NO_PERMITIDO/);
 assert.throws(()=>dr.metadatos('../../etc'),/ID_NO_VALIDO/);n++;
 ok(d.log.length===nLog,'los rechazos no llegan a la red');
 ok(JSON.stringify(dr.operaciones.sort())===JSON.stringify(['about.get','changes.getStartPageToken','changes.list','changes.watch','channels.stop','drives.get','files.export','files.get','files.get.media','files.list']),'catálogo de operaciones cerrado (sólo lectura)');
 // Alcance devuelto distinto: se rechaza el token.
 const d2=crearDriveSimulado({llavePublica:publicKey,alcanceDevuelto:'https://www.googleapis.com/auth/drive'});
 await rechazo(crearClienteDrive({fetch:d2.fetch,credenciales:cred,esperar:async()=>{}}).about(),/ALCANCE_NO_PERMITIDO/);

 // ── Bitácora de llamadas: sólo lectura, sin identificadores ni tokens.
 ok(!d.violaciones.length,'cero rutas o métodos de escritura contra Drive');
 ok(d.log.every(l=>l.metodo==='GET'||['oauth.token','changes.watch','channels.stop'].includes(l.operacion)),'todo es GET salvo token y canal de avisos');
 const txt=JSON.stringify(registros);
 ok(registros.length>20&&!txt.includes(RAIZ)&&!txt.includes('tok-simulado')&&!/drive\/v3|https?:/.test(txt)&&registros.every(l=>Object.keys(l).sort().join()==='estado,metodo,ms,operacion'||(Object.keys(l).sort().join()==='bloqueada,estado,metodo,motivo,ms,operacion'&&l.bloqueada===true&&/^[A-Z_]{3,40}$/.test(l.motivo))),'registro sin URL, IDs ni tokens (los intentos bloqueados sólo con su motivo)');
 await srv('LLAMADAS',{conexion:con,corrida:'prueba',llamadas:registros});
 const panel=(await rpc(USUARIOS.vip,'drive_panel',[con])).conexiones.find(x=>x.id===con);
 ok(panel.escrituras_24h===0&&panel.llamadas_24h['files.list']>0&&panel.llamadas_24h['changes.watch']>0,'panel: llamadas registradas y cero escrituras');
 ok(panel.cobertura.total>=20&&panel.cobertura.requieren_exportacion>=1&&panel.cobertura.vacios>=1,'cobertura: totales, exportables y vacíos');

 // ── Unidad compartida: corpora=drive con su ID.
 const d3=crearDriveSimulado({llavePublica:publicKey});
 const R2='UNIDADRAIZ_0123456789xyz';
 d3.agregar({id:R2,name:'Raiz unidad',parents:['UNIDAD0001'],mimeType:CARPETA,driveId:'UNIDAD0001'});
 d3.agregar({id:id('U1'),name:'a.pdf',parents:[R2],mimeType:'application/pdf',driveId:'UNIDAD0001',contenido:pdf(['OTRO'])});
 d3.compartir(R2);
 const con2=(await uno(`insert into platinum_internal.drive_conexiones(nombre,carpeta_raiz,empresa_codigo,obra_id) values ('Unidad compartida de prueba',$1,'PLATINUM',$2) returning id`,[R2,O.o1])).id;
 const s3=crearSincronizador({drive:crearClienteDrive({fetch:d3.fetch,credenciales:cred,esperar:async()=>{}}),servicio:srv,clasificador,tamPagina:5});
 await s3.correr(con2,{verificarSiempre:true});
 const c2=await uno('select * from platinum_internal.drive_conexiones where id=$1',[con2]);
 ok(c2.unidad_tipo==='UNIDAD_COMPARTIDA'&&c2.unidad_id==='UNIDAD0001'&&d3.llamadas('files.list').every(l=>l.q.corpora==='drive'&&l.q.driveId==='UNIDAD0001'),'unidad compartida detectada y consultada por su ID');
 ok(d3.llamadas('changes.getStartPageToken').every(l=>l.q.driveId==='UNIDAD0001'),'cursor por unidad');

 // ── Clasificador: casos de contenido (el nombre nunca basta).
 const cl=(nombre,contenido,mime='application/pdf')=>clasificador.clasificar({meta:{nombre,ruta:nombre,extension:nombre.split('.').pop(),mime},bytes:Buffer.from(contenido),mime});
 let k=await cl('RECIBO NOMINA S5.pdf',pdf(['Documento sin relación con nómina','solo texto suficiente para tener capa de texto en la página']));
 ok(k.categoria==='PENDIENTE_CLASIFICACION'&&k.clasificacion.sugerencia==='RECIBO_NOMINA_PDF','el nombre sólo sugiere');
 {const s=async n=>(await cl(n,pdf(['Documento sin relación','solo texto suficiente para tener capa de texto en la página']))).clasificacion.sugerencia||null;
  ok(await s('SEMANA 30 IMG_001.pdf')===null&&await s('SISTEMAS foto.pdf')===null&&await s('EMA_2026.pdf')==='CEDULA_CUOTAS_IMSS'&&await s('EBA 03 2026.pdf')==='CEDULA_CUOTAS_IMSS'&&await s('CEDULAS.pdf')==='CEDULA_CUOTAS_IMSS','«SEMANA» no se confunde con la cédula EMA');}
 k=await cl('x.xml','<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><x/>','text/xml');ok(k.lectura==='NO_LEIBLE','XML con entidades rechazado');
 k=await cl('f.xml',xmlNomina(UA,'1000.00','PUAA800101AB1','PUAA800101MDFXXX01','12345678903').replace('Total="1000.00"','Total="1500.00"'),'text/xml');
 ok(k.lectura==='NO_LEIBLE'&&/no cuadra/.test(k.motivo),'XML que no cuadra: no se lee como válido (lector de PLATINUM)');
 k=await cl('r.pdf',reciboB(900).replace('Neto pagado: 900.00','Neto pagado: 901.00'));
 ok(k.lectura==='REQUIERE_VLM'&&k.campos.every(x=>x.validacion==='DISCREPANCIA'),'recibo contradictorio: nada se usa para vincular');
 k=await cl('acuse.pdf',pdf(['ACUSE DE MOVIMIENTOS AFILIATORIOS IDSE','LOTE: 123456789','REGISTRO PATRONAL: Y12-34567-10-1','NSS 12345678903','NSS 12345678901']));
 ok(k.categoria==='ACUSE_IDSE'&&k.campos.filter(x=>/^nss\[/.test(x.campo)).length===1,'acuse IDSE: sólo NSS con dígito verificador válido');
 }finally{await db.close();}
 console.log(`PASS Conector Drive de sólo lectura: ${n} controles (lista cerrada, token drive.readonly, inventario paginado y reanudable, atajos y Workspace, cambios, avisos, evento perdido, reintentos, pausa, lectores de PLATINUM con procedencia, vínculos sin duplicar, permisos y Drive sin cambios).`);
})().catch(e=>{console.error('FAIL',e.message,e.where||'',e.detail||'');process.exit(1);});
function jsonb(x){return typeof x==='string'?JSON.parse(x):x||{};}
async function rechazaRpc(p){try{await p;}catch(e){if(/permiso|permission|Sin permiso/i.test(e.message)){n++;return;}throw e;}const v=await p;assert(!v||v.conexiones?.length===0||v.error,'contratos no ve el panel');n++;}
