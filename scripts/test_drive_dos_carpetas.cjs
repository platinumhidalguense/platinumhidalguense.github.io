// Drive documental con dos carpetas y varias razones sociales (22/12/2026). Todo ficticio: PGlite con la migración real, lectores
// reales y Drive simulado. Cubre: formatos conocidos, paquetes ZIP, PDF largo, razón social por contenido, contratistas, folio del
// banco, SIROC, relación de CFDI del SAT, copias en dos carpetas, permisos por razón social, presupuesto de procesador y vínculos al día.
const path=require('node:path');
const XLSX=require('xlsx-js-style'),JSZip=require('jszip'),{DOMParser}=require('linkedom');
const {O,W,RAIZ,h,crearBase,servicio,como,USUARIOS}=require('./soporte_drive_pg.cjs');
const F=path.join(__dirname,'..','supabase','functions','drive-lectura')+path.sep;
let n=0;const ok=(c,m)=>{if(!c)throw new Error('FALLA: '+m);n++;};
const pdf=(...p)=>Buffer.from('%PDF-SIMULADO\n'+JSON.stringify(p.map(l=>l.map((t,i)=>[60,780-i*15,t]))));
const getDocumentProxy=async b=>{const pg=JSON.parse(Buffer.from(b).toString('utf8').slice(14));
 return {numPages:pg.length,destroy:async()=>{},getPage:async i=>({getTextContent:async()=>({items:pg[i-1].map(([x,y,t])=>({str:t,transform:[1,0,0,10,x,y],width:t.length*5}))})})};};
const XL='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const libro=(hojas)=>{const wb=XLSX.utils.book_new();for(const [k,f] of Object.entries(hojas))XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(f),k);return XLSX.write(wb,{type:'buffer',bookType:'xlsx'});};
const uu=i=>`${String(i).padStart(8,'0')}-AAAA-4BBB-8CCC-DDDDDDDDDDDD`;
const LOTE='A1B2C3D4E5F60718293A4B5C6D7E8F90',LOTE2='0F1E2D3C4B5A69788796A5B4C3D2E1F0';

async function formatos(){
 const {crearClasificador}=await import(F+'clasificador.js'),{crearLectoresContenido}=await import(F+'lectores-contenido.js'),{lector,contexto}=await import(F+'lectores.generado.js');
 const lectores=crearLectoresContenido({getDocumentProxy,XLSX,JSZip,contexto}),cl=crearClasificador({lector,contexto,DOMParser,...lectores});
 const leer=async(nombre,bytes,mime='application/pdf')=>{const r=await cl.clasificar({meta:{nombre,ruta:'X/'+nombre,extension:nombre.split('.').pop(),mime},bytes,mime});
  r.v=Object.fromEntries(r.campos.map(c=>[c.campo,c.valor]));return r;};
 const es=(r,cat,campos,m)=>{ok(r.categoria===cat,m+': '+r.categoria);for(const [k,v] of Object.entries(campos))ok(JSON.stringify(r.v[k])===JSON.stringify(v),`${m} · ${k}: ${JSON.stringify(r.v[k])}`);};

 es(await leer('a.pdf',pdf(['EMPRESA FICTICIA SA DE CV','R e p o r t e  d e  l a  N ó m i n a','R.F.C.: EPL-010101-AA1 Registro Patronal: Y12-34567-10-1','Periodicidad: Semanal Núm ero de nóm ina: 7',
  'Del 09/Feb/26 al 15/Feb/26','12345678901 PRUEBA UNO ANA','Total de Percepciones 2,500.00','Total de Deducciones 500.00','Neto Pagado 2,000.00','Total de registros impresos: 2'])),
  'NOMINA_REPORTE',{registro_patronal:'Y1234567101',rfc_emisor:'EPL010101AA1',periodo_inicio:'2026-02-09',periodo_fin:'2026-02-15',numero_nomina:7,personas:2,total_neto:2000},'reporte NOI');
 es(await leer('b.pdf',pdf(['EMPRESA FICTICIA SA DE CV','P ó l i z a','PAGO NOMINA SEM 7 EG 12','Fecha: 20/02/2026','Cuenta Nombre Debe Haber','102-01 BANCO FICTICIO 0.00 1,000.00','Sumas iguales 1,000.00 1,000.00'])),
  'POLIZA_CONTABLE',{fecha:'2026-02-20',folio:'EG 12',importe_total:1000},'póliza contable');
 es(await leer('c.pdf',pdf(['EMPRESA FICTICIA SA DE CV','RFC: EPL010101AA1','Balanza de comprobación al 31/Ene/2026','Cuenta Nombre Saldo inicial Debe Haber Saldo final'])),
  'BALANZA_COMPROBACION',{rfc_emisor:'EPL010101AA1',periodo_inicio:'2026-01-01',periodo_fin:'2026-01-31'},'balanza');
 es(await leer('d.pdf',pdf(['Resumen general de grupo de Pago de nómina','Datos de la operación','Importe total 1,900.00 MXN','Número de registros 3','Exitosas 2','Rechazadas 1','Nombre del grupo de pago NOMINA PRUEBA',
  'Fecha y hora 6 de marzo de 2026 12:00:00 h','Folio de confirmación '+LOTE])),'COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:LOTE,operaciones:3,exitosas:2,rechazadas:1,importe_total:1900,fecha_operacion:'2026-03-06'},'global BBVA');
 es(await leer('e.pdf',pdf(['BBVA Net Cash - Pagos Interbancarios','Datos de la operación','Cuenta de depósito: *1234','Descripción: NOMINA SEM 9','Importe de la operación: 1,000.00','Fecha de aplicación: 06/03/2026',
  'Folio Interbancario: 0000123456','Folio de firma: 0000999999','Clave de rastreo: BNET01002603060000123456'])),'COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_banco:'0000123456',importe:1000,cuenta_ult4:'1234',fecha_operacion:'2026-03-06'},'pago interbancario');
 let r=await leer('f.pdf',pdf(['Reporte de la operación','Dispersión de nómina','06 de marzo de 2026','Total de pagos','1','Importe 750.00 MXN',LOTE]));
 es(r,'COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_lote:LOTE,importe:750},'dispersión de un solo pago: individual');
 r=await leer('g.pdf',pdf(['Reporte de la operación','Dispersión de nómina','06 de marzo de 2026','Total de pagos','5','Importe 7,500.00 MXN',LOTE]));
 es(r,'COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:LOTE,operaciones:5},'dispersión de varios pagos: global');
 es(await leer('h.pdf',pdf(['Sistema Único de Autodeterminación','Resumen de liquidación','Registro Patronal: Y12-34567-10-1 RFC: EPL-010101-AA1','Bimestre de Proceso: Junio-2026','Folio SUA: 123456','Total a pagar: $ 9,876.54'])),
  'SUA_ARCHIVO',{registro_patronal:'Y1234567101',periodo_inicio:'2026-05-01',periodo_fin:'2026-06-30',folio_sua:'123456',importe_total:9876.54},'SUA bimestral por nombre de mes');
 es(await leer('i.pdf',pdf(['PROPUESTA DE CEDULA DE DETERMINACION DE CUOTAS','Registro Patronal: Y12-34567-10-1','01 - 2026 IMSS','Importe total: 5,000.00'])),
  'CEDULA_CUOTAS_IMSS',{emision:'EMA',periodo_inicio:'2026-01-01',periodo_fin:'2026-01-31'},'propuesta EMA: mes del renglón «NN - AAAA IMSS»');
 es(await leer('j.pdf',pdf(['PROPUESTA DE CEDULA DE DETERMINACION APORTACIONES Y AMORTIZACIONES','Registro Patronal: Y12-34567-10-1','01 - 2026 IMSS INFONAVIT','Importe total: 5,000.00'])),
  'CEDULA_CUOTAS_IMSS',{emision:'EBA',periodo_inicio:'2026-01-01',periodo_fin:'2026-02-28'},'propuesta EBA: bimestre');
 es(await leer('k.pdf',pdf(['ACUSE DE RECIBO','REGISTRO DE OBRA DE CONSTRUCCION','123456789012345678 C7654321 05/01/2026','Registro Patronal: Y12-34567-10-1 RFC: EPL010101AA1','Fecha de inicio: 01/01/2026 Fecha de término: 31/12/2026'])),
  'SIROC_OBRA',{registro_obra:'C7654321',rfc_emisor:'EPL010101AA1',obra_inicio:'2026-01-01',obra_termino:'2026-12-31'},'registro de obra SIROC');
 es(await leer('l.pdf',pdf(['OPINION DEL CUMPLIMIENTO DE OBLIGACIONES FISCALES','RFC: TER030303CC3','Folio: 26AB1234567','Sentido: POSITIVA'])),'CUMPLIMIENTO_FISCAL',{rfc_emisor:'TER030303CC3'},'opinión del cumplimiento');
 // Relación del SAT: los cancelados no cuentan como vigentes.
 r=await leer('m.xlsx',libro({Hoja:[['UUID','RFC Emisor','RFC Receptor','Registro Patronal','Fecha Inicial Pago','Fecha Final Pago','Total','Estado'],
  [uu(1),'EPL010101AA1','PUAA800101AB1','Y1234567101','2026-02-09','2026-02-15',1000,'Vigente'],[uu(2),'EPL010101AA1','PUDB810202AB1','Y1234567101','2026-02-09','2026-02-15',900,'Vigente'],
  [uu(3),'EPL010101AA1','PUDB810202AB1','Y1234567101','2026-02-09','2026-02-15',900,'Cancelado']]}),XL);
 es(r,'CFDI_RELACION',{uuids:[uu(1),uu(2)],uuids_cancelados:[uu(3)],operaciones:2,total_neto:1900,rfc_emisor:'EPL010101AA1',periodo_inicio:'2026-02-09',periodo_fin:'2026-02-15'},'relación de CFDI');
 // Un ZIP se lee por dentro: la razón social y el periodo salen de su contenido.
 const z=new JSZip();z.file('mov.txt','');z.file('disco.sua','02Y1234567101 EPL010101AA1202602123456EMPRESA FICTICIA\n03Y1234567101 12345678901\n');
 r=await leer('n.zip',await z.generateAsync({type:'nodebuffer',compression:'DEFLATE'}),'application/zip');
 es(r,'SUA_ARCHIVO',{registro_patronal:'Y1234567101',rfc_emisor:'EPL010101AA1',periodo_inicio:'2026-02-01',periodo_fin:'2026-02-28'},'paquete ZIP del SUA');
 const mal=new JSZip();mal.file('grande.txt',' '.repeat(60_000_000));
 r=await leer('o.zip',await mal.generateAsync({type:'nodebuffer',compression:'DEFLATE'}),'application/zip');
 ok(r.lectura==='NO_LEIBLE','ZIP que se infla más allá del límite: no se descomprime');
 // PDF largo: se leen las primeras y las últimas páginas; el total impreso al final sí representa al documento completo.
 const larga=Array.from({length:90},(_,i)=>i===0?['EMPRESA FICTICIA SA DE CV','Reporte de la Nómina','Registro Patronal: Y12-34567-10-1','Periodicidad: Semanal','Del 09/Feb/26 al 15/Feb/26']:i===89?['Neto Pagado 77,000.00','Total de registros impresos: 180']:[`renglón ${i}`]);
 r=await leer('p.pdf',pdf(...larga));
 es(r,'NOMINA_REPORTE',{personas:180,total_neto:77000},'PDF de 90 páginas: totales impresos al final');
 ok(/Lectura parcial: 40 de 90/.test(r.motivo||'')&&r.campos.find(c=>c.campo==='total_neto').validacion!=='DISCREPANCIA'&&r.campos.find(c=>c.campo==='total_neto').pagina===90,'lectura parcial declarada y con la página real');
 // ── Revisión adversarial del lector.
 const interb=(...x)=>pdf(['BBVA Net Cash - Pagos Interbancarios','Datos de la operación','Cuenta de depósito: *1234','Descripción: NOMINA SEM 9','Importe de la operación: 1,000.00','Fecha de aplicación: 06/03/2026','Folio Interbancario: 0000123456',...x]);
 r=await leer('q1.pdf',interb('Porcentaje firmado: 100% Estado: Rechazada'));
 ok(r.v.estado_operacion==='RECHAZADA'&&r.clasificacion.senales.some(x=>/no aparece concluida: RECHAZADA/.test(x))&&!r.clasificacion.senales.some(x=>/autorizada/i.test(x)),'pago rechazado: se dice, no se da por autorizado');
 r=await leer('q2.pdf',interb('Porcentaje firmado: 50% Estado: Operada'));ok(r.clasificacion.senales.some(x=>/firmada al 50%/.test(x)),'pago firmado a medias');
 r=await leer('q3.pdf',interb('Porcentaje firmado: 100% Estado: Operada'));ok(r.v.estado_operacion==='OPERADA'&&r.clasificacion.senales.some(x=>/Operación operada/.test(x)),'pago operado');
 r=await leer('r.pdf',pdf(['Resumen general de grupo de Pago de nómina','Datos de la operación','Importe total 1,900.00 MXN','Número de registros 1','Nombre del grupo de pago FINIQUITO PRUEBA','Fecha y hora 6 de marzo de 2026 12:00:00 h','Folio de confirmación '+LOTE]));
 es(r,'COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_lote:LOTE,importe:1900,fecha_operacion:'2026-03-06'},'grupo de pago con un registro: individual');ok(r.v.operaciones===undefined&&r.v.importe_total===undefined,'sin campos de lote');
 r=await leer('s.pdf',pdf(['Reporte de la operación','Dispersión de nómina','06 de marzo de 2026 NominaSem18 2,400.26 MXN','Total de pagos','1',LOTE]));
 es(r,'COMPROBANTE_BANCARIO_INDIVIDUAL',{importe:2400.26},'el número final de la descripción no se pega al importe');
 es(await leer('t.pdf',pdf(['Sistema Único de Autodeterminación','Resumen de liquidación','Registro Patronal: Y12-34567-10-1 RFC: PEPJ-800101-AB1','Mes de Proceso: Febrero-2026','Total a pagar: 9,876.54 278.80 01/02/2026'])),
  'SUA_ARCHIVO',{importe_total:9876.54,rfc_emisor:'PEPJ800101AB1'},'SUA de un patrón persona física; el salario mínimo a la derecha no es el total');
 const enc=['UUID','RFC Emisor','RFC Receptor','Tipo Nomina','Total'],fila=(i,...x)=>[uu(i),'EPL010101AA1','PUAA800101AB1','O',100,...x];
 es(await leer('u1.xlsx',libro({H:[[...enc,'Estado SAT'],fila(1,'Vigente'),fila(2,'Cancelado')]}),XL),'CFDI_RELACION',{uuids:[uu(1)],uuids_cancelados:[uu(2)],total_neto:100},'columna «Estado SAT»');
 es(await leer('u2.xlsx',libro({H:[[...enc,'Fecha Cancelación'],fila(1,''),fila(2,'2026-03-01')]}),XL),'CFDI_RELACION',{uuids:[uu(1)],uuids_cancelados:[uu(2)]},'cancelado por su fecha de cancelación');
 r=await leer('u3.xlsx',libro({H:[[...enc,'Estatus'],fila(1,''),fila(2,'')]}),XL);
 ok(r.categoria==='CFDI_RELACION'&&r.clasificacion.senales.some(x=>/estado viene vacía/.test(x))&&r.campos.find(c=>c.campo==='total_neto').confianza<=0.5,'estado vacío: se advierte y baja la confianza');
 r=await leer('u4.xlsx',libro({H:[['UUID','RFC Emisor','RFC Receptor','Efecto Comprobante','Total'],[uu(1),'EPL010101AA1','PUAA800101AB1','Nómina',100],[uu(2),'EPL010101AA1','CLI010101AA1','Ingreso',999]]}),XL);
 es(r,'CFDI_RELACION',{uuids:[uu(1)],total_neto:100},'mezcla de comprobantes: sólo los de nómina');
 r=await leer('u5.xlsx',libro({H:[['UUID','RFC Emisor','RFC Receptor','Total'],[uu(1),'EPL010101AA1','CLI010101AA1',100]]}),XL);ok(r.categoria!=='CFDI_RELACION','lista de facturas sin columna de nómina: no es relación de nómina');
 // Paquetes: el periodo, la emisión y las personas sólo valen si son del paquete completo; el límite es por archivo de Drive.
 const zip=async o=>{const y=new JSZip();for(const [k,v] of Object.entries(o))y.file(k,v);return y.generateAsync({type:'nodebuffer',compression:'DEFLATE'});};
 const patron=(mm,a='P')=>'Y1234567'+'101234'+'ABCDEFGH'+a+'Y1234567101'+'0'+'EMPRESA FICTICIA SA'.padEnd(50)+'C123456789'+mm+'2026'+'12.34567 EPL010101AA1 ';
 r=await leer('v1.zip',await zip({'CDEMPA01.txt':patron('01'),'CDEBPA02.txt':patron('02')}),'application/zip');
 es(r,'CEDULA_CUOTAS_IMSS',{registro_patronal:'Y1234567101',periodo_inicio:'2026-01-01',periodo_fin:'2026-02-28'},'emisión mensual y bimestral juntas: el periodo que abarca ambas');
 ok(r.v.emision===undefined&&r.clasificacion.senales.includes('El paquete trae varios periodos'),'dos emisiones: no se afirma una');
 r=await leer('v2.zip',await zip({'CDEMPA01.txt':patron('01'),'CDEMPA03.txt':patron('03')}),'application/zip');
 ok(r.categoria==='CEDULA_CUOTAS_IMSS'&&r.v.periodo_inicio===undefined&&r.v.emision==='EMA','meses sueltos: sin periodo único');
 const sua=i=>pdf(...Array.from({length:30},(_,k)=>k?['renglón '+k]:['Sistema Único de Autodeterminación','Resumen de liquidación','Registro Patronal: Y12-34567-10-1','Mes de Proceso: Febrero-2026','Total a pagar: '+i+'00.00']));
 r=await leer('v3.zip',await zip({'a.pdf':sua(1),'b.pdf':sua(2),'c.pdf':sua(3)}),'application/zip');
 ok(r.categoria==='SUA_ARCHIVO'&&/1 archivo\(s\) del paquete no se leyeron/.test(r.motivo||'')&&/Lectura parcial/.test(r.motivo)&&r.v.importe_total===undefined&&r.v.periodo_inicio==='2026-02-01','tope de 40 páginas por paquete, declarado; importes distintos no se eligen');
 // Tamaño declarado falso: se corta al descomprimir.
 const falso=Buffer.from(await zip({'a.txt':'02Y1234567101 EPL010101AA1202602123456EMPRESA'.repeat(4000)}));let c0=falso.lastIndexOf(Buffer.from([0x50,0x4b,1,2]));falso.writeUInt32LE(50,c0+24);
 r=await leer('v4.zip',falso,'application/zip');ok(r.lectura==='NO_LEIBLE'&&/no coincide|dañado/.test(r.motivo),'ZIP que declara menos de lo que trae: no legible '+r.motivo);
 // Contenido dañado: definitivo, sin gastar reintentos. Una falla pasajera del lector sí se reintenta.
 const roto=m=>crearClasificador({lector,contexto,DOMParser,...crearLectoresContenido({getDocumentProxy:async()=>{throw new Error(m);},XLSX,JSZip,contexto})}).clasificar({meta:{nombre:'x.pdf',ruta:'x',extension:'pdf',mime:'application/pdf'},bytes:Buffer.from('%PDF'),mime:'application/pdf'});
 ok((await roto('Invalid PDF structure.')).lectura==='NO_LEIBLE'&&(await roto('No password given')).lectura==='NO_LEIBLE','PDF dañado o con contraseña: no legible');
 let pasajera=null;try{await roto('fetch failed');}catch(e){pasajera=e;}ok(pasajera&&!pasajera.definitivo,'falla pasajera: se reintenta');
 r=await leer('w.docx',Buffer.concat([Buffer.from([0x50,0x4b,3,4]),Buffer.alloc(200)]),'application/vnd.openxmlformats-officedocument.wordprocessingml.document');ok(r.lectura==='NO_LEIBLE','Word dañado: no legible');
 r=await leer('x.xls',Buffer.concat([Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]),Buffer.alloc(6_100_000)]),'application/vnd.ms-excel');ok(r.lectura==='NO_LEIBLE'&&/97-2003/.test(r.motivo),'Excel 97-2003 enorme: no se recorre');
 // El nombre nunca clasifica solo.
 ok((await leer('SUA FEBRERO IMSS.pdf',pdf(['hoja sin datos']))).categoria==='PENDIENTE_CLASIFICACION','el nombre solo no clasifica');
}

async function preparar(){
 const {db,con}=await crearBase(),R2='RAIZDOS_0123456789abcdef';
 const q=async(s,p=[])=>(await db.query(s,p)).rows,uno=async(s,p=[])=>(await q(s,p))[0],srv=(a,d)=>servicio(db,a,d);
 const rpc=async(uid,fn,args)=>{await como(db,uid);try{return (await db.query(`select public.${fn}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args)).rows[0].r;}finally{await como(db,undefined);}};
 const con2=(await uno(`insert into platinum_internal.drive_conexiones(nombre,carpeta_raiz,empresa_codigo,empresas_adicionales) values ('Segunda carpeta',$1,'PLATINUM','{JIRE}') returning id`,[R2])).id;
 let e=null;try{await q(`update platinum_internal.drive_conexiones set empresas_adicionales='{PLATINUM}' where id=$1`,[con2]);}catch(x){e=x;}
 ok(e,'la razón social principal no se repite como adicional');
 const SOLO='10000000-0000-4000-8000-0000000000f9';
 await q(`insert into public.app_usuarios(user_id,activo,rol,full_access,puede_escribir,solo_contratos,empresas_permitidas,obras_permitidas) values ($1,true,'CONTADOR',false,true,false,'{PLATINUM}','{}')`,[SOLO]);
 await q(`update public.obras set registro_siroc='C7654321' where id=$1`,[O.o1]);
 await q(`update public.obras set sirocs='[{"clave":"A","registro":"C1111111"},{"clave":"B","registro":"C2222222"}]' where id=$1`,[O.o2]);
 for(const [c,r] of [[con,RAIZ],[con2,R2]]){await srv('VERIFICADA',{conexion:c,identidad:'lector@prueba-ficticia.iam.gserviceaccount.com',unidad_tipo:'MI_UNIDAD'});
  await srv('INVENTARIO_INICIO',{conexion:c,corrida:'r',cursor:'c1'});await srv('INVENTARIO_PAGINA',{conexion:c,carpeta:r,token:null,elementos:[]});await srv('INVENTARIO_FIN',{conexion:c});}
 const campo=(c,v,x={})=>({campo:c,valor:v,metodo:'PDF_TEXTO',lector:'prueba',confianza:0.95,validacion:'VALIDADO',pagina:1,seccion:'s',fragmento:'f',...x});
 const campos=o=>Object.entries(o).map(([k,v])=>campo(k,v));
 let serie=0;
 const poner=async(c,fid,sha,version=1)=>srv('CAMBIOS',{conexion:c,cambios:[{file_id:fid,tipo:'EN_ARBOL',elemento:{file_id:fid,padre_arbol:c===con?RAIZ:R2,ruta:fid,profundidad:1,nombre:fid,tipo:'ARCHIVO',mime:'application/pdf',extension:'pdf',tamano:1000,version,padres:[RAIZ],sha256:sha}}]});
 const mk=async(c,nombre,cat,o={},sha=null)=>{const fid=(nombre+'_0123456789abcdefghij').slice(0,24);sha=sha||String(++serie).padStart(64,'0').replace(/0/g,'e');sha=(serie.toString(16)+'f').padStart(64,'c');if(o.__sha){sha=o.__sha;o={...o};delete o.__sha;}
  await poner(c,fid,sha);const t=await srv('TOMAR',{conexion:c});const f=t.filas[0];if(!f||f.file_id!==fid)throw new Error('cola inesperada '+fid);
  const r=await srv('RESULTADO',{conexion:c,lote:t.lote,file_id:fid,version:f.version,sha256:sha,categoria:cat,campos:campos(o)});
  const el=await uno(`select * from platinum_internal.drive_elementos where conexion_id=$1 and file_id=$2`,[c,fid]);
  return {fid,h:r.emparejamiento.resultado,el,a:await q(`select * from platinum_internal.drive_asociaciones where conexion_id=$1 and file_id=$2 and estado in ('VIGENTE','PROPUESTA')`,[c,fid]),
   p:await q(`select * from platinum_internal.drive_propuestas where conexion_id=$1 and file_id=$2 and estado='PENDIENTE'`,[c,fid])};};
 const emp=async(c,f)=>(await uno('select platinum_internal.drive_emparejar($1,$2) r',[c,f])).r,pend=async c=>q(`select * from platinum_internal.drive_propuestas where conexion_id=$1 and estado='PENDIENTE'`,[c]);
 const vig=async(c,f)=>q(`select * from platinum_internal.drive_asociaciones where conexion_id=$1 and file_id=$2 and estado in ('VIGENTE','PROPUESTA') order by criterio,nota`,[c,f]);
 return {db,con,con2,R2,SOLO,q,uno,rpc,srv,poner,mk,emp,pend,vig,campos};
}
async function base(){
 const {db,con,con2,SOLO,q,uno,rpc,srv,poner,mk,emp,pend}=await preparar();
 const antes=JSON.stringify([await q('select * from public.trabajadores order by id'),await q('select * from public.pagos order by id'),await q('select * from public.documentos order by id'),await q('select * from public.obras order by id'),await q('select * from public.control_obligaciones_pago order by id')]);

 // ── Razón social por contenido.
 let x=await mk(con2,'SUA_JIRE','SUA_ARCHIVO',{rfc_emisor:'EJI020202BB2',registro_patronal:'Z1111111111',periodo_inicio:'2026-01-01',periodo_fin:'2026-01-31'});
 ok(x.h==='REGISTRO_PATRONAL'&&x.el.empresa_documento==='JIRE'&&x.el.ctx_empresa==='JIRE'&&x.a[0].empresa_codigo==='JIRE','RFC de la otra razón social: contexto JIRE');
 x=await mk(con2,'SUA_RP','SUA_ARCHIVO',{registro_patronal:'Z1111111111'});
 ok(x.el.empresa_documento==='JIRE'&&x.a[0].empresa_codigo==='JIRE','sin RFC decide el registro patronal');
 x=await mk(con2,'SUA_PLA','SUA_ARCHIVO',{registro_patronal:'Y1234567101'});
 ok(x.el.empresa_documento==='PLATINUM'&&x.el.ctx_empresa==='PLATINUM','registro patronal de PLATINUM');
 x=await mk(con2,'POLIZA','POLIZA_CONTABLE',{fecha:'2026-01-05',importe_total:10});
 ok(!x.a.length&&x.el.empresa_documento===null,'sin dato de razón social en carpeta de varias: sin atribuir (no se inventa)');
 x=await mk(con,'POLIZA1','POLIZA_CONTABLE',{fecha:'2026-01-05'});
 ok(x.el.empresa_documento==='PLATINUM','en carpeta de una sola razón social queda en ella');
 x=await mk(con,'AJENO','SUA_ARCHIVO',{rfc_emisor:'EJI020202BB2',registro_patronal:'Z1111111111'});
 ok(!x.a.length&&x.el.empresa_documento==='JIRE'&&x.p.length===1&&x.p[0].destino==='drive_conexiones.empresas','razón social propia no dada de alta en la carpeta: sin vínculo y una propuesta');
 x=await mk(con2,'BALANZA','BALANZA_COMPROBACION',{rfc_emisor:'EPL010101AA1',periodo_inicio:'2026-01-01',periodo_fin:'2026-01-31'});
 ok(x.h==='RAZON_SOCIAL'&&x.a[0].nivel==='RAZON_SOCIAL'&&x.a[0].criterio==='RFC_EMPRESA'&&x.el.ctx_empresa==='PLATINUM','balanza: a la razón social por RFC');
 // ── Contratista: ni personas, ni registro patronal, ni cumplimiento propio.
 x=await mk(con2,'TERCERO_SUA','SUA_ARCHIVO',{rfc_emisor:'TER030303CC3',registro_patronal:'T9999999999'});
 ok(x.h==='TERCERO'&&!x.a.length&&!x.p.length&&x.el.emisor_tercero==='TER030303CC3'&&x.el.empresa_documento===null,'SUA de un contratista: identificado, sin vínculo ni propuesta');
 x=await mk(con2,'TERCERO_CFDI','CFDI_NOMINA_XML',{rfc_emisor:'TER030303CC3',rfc:'PUAA800101AB1',curp:'PUAA800101MDFXXX01',cfdi_uuid:uu(90)});
 ok(!x.a.length&&!x.p.length,'recibo de nómina de un contratista: no se vincula a la ficha aunque la persona exista');
 x=await mk(con2,'FACTURA','FACTURA_CFDI',{rfc_emisor:'TER030303CC3',rfc_receptor:'EJI020202BB2',cfdi_uuid:uu(91)});
 ok(x.el.empresa_documento==='JIRE'&&x.el.emisor_tercero===null&&x.a[0].nivel==='RAZON_SOCIAL','factura recibida: es de quien la recibe');
 x=await mk(con2,'FACTURA2','FACTURA_CFDI',{rfc_emisor:'TER030303CC3',cfdi_uuid:uu(92)});
 ok(x.el.emisor_tercero===null&&x.el.empresa_documento===null,'factura sin receptor legible: no se afirma que sea de un tercero');
 // ── Registro patronal desconocido: una sola propuesta aunque lo repitan muchos archivos y carpetas.
 x=await mk(con2,'RPX1','SUA_ARCHIVO',{registro_patronal:'K9999999999'});const y=await mk(con2,'RPX2','SUA_ARCHIVO',{registro_patronal:'K9999999999'}),w3=await mk(con,'RPX3','SUA_ARCHIVO',{registro_patronal:'K9999999999'}),w4=await mk(con2,'RPX4','SUA_ARCHIVO',{registro_patronal:'K9999999999'});
 ok(x.p.length===1&&x.p[0].destino==='obras.registro_patronal'&&!y.p.length&&!w4.p.length,'registro patronal sin centro: una propuesta por carpeta');
 ok(w3.p.length===1,'quien sólo ve la otra carpeta también la recibe');
 await emp(con2,x.fid);ok(!(await pend(con2)).some(z=>z.destino==='obras.registro_patronal'),'y al emparejar otra vez queda sólo la que todos pueden ver');

 // ── Persona en la razón social del documento.
 x=await mk(con2,'RECIBO_P','CFDI_NOMINA_XML',{rfc_emisor:'EPL010101AA1',rfc:'PUAA800101AB1',curp:'PUAA800101MDFXXX01',nss:'12345678901',cfdi_uuid:uu(10)});
 ok(x.h==='IDENTIDAD'&&x.a[0].trabajador_id===W.w1&&x.a[0].empresa_codigo==='PLATINUM'&&x.el.ctx_obra===O.o1&&x.p.length===1&&x.p[0].tipo==='ALTA_DOCUMENTO','recibo que falta en PLATINUM: ficha por identidad y propuesta de alta');
 const copia=await mk(con2,'RECIBO_COPIA','RECIBO_NOMINA_PDF',{rfc_emisor:'EPL010101AA1',rfc:'PUAA800101AB1',cfdi_uuid:uu(10)});
 ok(copia.a[0].trabajador_id===W.w1&&!copia.p.some(z=>z.tipo==='ALTA_DOCUMENTO'),'la copia en la misma carpeta no propone el alta otra vez');
 x=await mk(con2,'RECIBO_J','CFDI_NOMINA_XML',{rfc_emisor:'EJI020202BB2',rfc:'PUAA800101AB1',cfdi_uuid:uu(11)});
 ok(!x.a.length,'recibo emitido por JIRE: no se vincula a una ficha de PLATINUM con el mismo RFC');
 // Mismo dato faltante en varios documentos de la persona: una propuesta; la discrepancia no valida identidad.
 const n1=await mk(con2,'NSS1','CONTRATO_LABORAL',{curp:'PUDB810202HDFXXX02',nss:'33333333333'}),n2=await mk(con2,'NSS2','CONTRATO_LABORAL',{curp:'PUDB810202HDFXXX02',nss:'33333333333'});
 ok(n1.p.filter(z=>z.destino==='trabajadores.nss').length===1&&!n2.p.some(z=>z.destino==='trabajadores.nss')&&n2.a[0].trabajador_id===W.w2,'NSS faltante: una propuesta por persona y dato');

 // ── Folio del banco.
 await q(`insert into public.pagos(id,obra_id,trabajador_id,semana,importe,estado,fecha_pago,hash,origen,folio_lote) values
  ('50000000-0000-4000-8000-0000000000f1',$1,$2,'S9',1000,'EXITOSO','2026-03-06',$5,'GLOBAL',$4),('50000000-0000-4000-8000-0000000000f2',$1,$3,'S9',900,'EXITOSO','2026-03-06',$5,'GLOBAL',$4)`,[O.o1,W.w1,W.w2,LOTE,h('0a')]);
 await q(`insert into public.pagos(id,obra_id,trabajador_id,semana,importe,estado,fecha_pago,hash,origen,folio_lote) values ('50000000-0000-4000-8000-0000000000f3',$1,$2,'S9',1000,'EXITOSO','2026-03-06',$3,'INDIVIDUAL','0000123456')`,[O.o1,W.w1,h('0b')]);
 x=await mk(con2,'GLOBAL','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:LOTE,operaciones:2,exitosas:2,rechazadas:0,importe_total:1900,fecha_operacion:'2026-03-06'});
 ok(x.h==='COMPROBANTE_GLOBAL'&&x.a[0].criterio==='FOLIO_BANCO'&&x.a[0].pago_ids.length===2&&x.a[0].nivel==='CENTRO'&&!x.p.length&&x.el.pago_aplicado_en,'global por folio de lote: dos pagos, sin diferencias');
 x=await mk(con2,'GLOBAL3','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:LOTE,operaciones:4,exitosas:3,rechazadas:1,importe_total:2900});
 ok(x.p.length===1&&x.p[0].tipo==='DISCREPANCIA'&&x.p[0].valor_drive.operaciones===3&&x.p[0].valor_drive.importe===undefined&&x.p[0].valor_platinum.pagos===2,'3 operaciones exitosas contra 2 pagos: diferencia; con rechazos no se compara el importe');
 const g3=await mk(con2,'GLOBAL3C','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:LOTE,operaciones:4,exitosas:3,rechazadas:1,importe_total:2900});
 ok(g3.a.length===1&&!g3.p.length,'la copia del comprobante se vincula y no repite la diferencia');
 x=await mk(con2,'GLOBALN','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:LOTE2,operaciones:2,exitosas:2,rechazadas:0,importe_total:1900});
 ok(!x.a.length&&x.p.length===1&&x.p[0].tipo==='ALTA_DOCUMENTO'&&x.p[0].destino==='pagos.folio_lote','folio que PLATINUM no tiene: propuesta de importar');
 x=await mk(con2,'GLOBALR','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:'F'.repeat(32),operaciones:2,exitosas:0,rechazadas:2,importe_total:1900});
 ok(!x.p.length,'lote con todas las operaciones rechazadas: no se propone importar');
 x=await mk(con2,'INDIV','COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_banco:'0000123456',importe:1000,fecha_operacion:'2026-03-06',descripcion:'NOMINA SEM 9'});
 ok(x.h==='COMPROBANTE_INDIVIDUAL'&&x.a[0].criterio==='FOLIO_BANCO'&&x.a[0].trabajador_id===W.w1&&x.el.pago_aplicado_en,'individual por folio interbancario, importe y fecha');
 x=await mk(con2,'INDIVF','COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_banco:'0000123456',importe:1000,fecha_operacion:'2026-04-06',descripcion:'NOMINA SEM 13'});
 ok(!x.a.length&&!x.p.length,'mismo folio con otra fecha: no se vincula ni se afirma que falta');
 x=await mk(con2,'INDIVI','COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_banco:'0000123456',importe:999,fecha_operacion:'2026-03-06',descripcion:'NOMINA'});
 ok(!x.a.length,'mismo folio con otro importe: no se vincula');
 x=await mk(con2,'INDIVN','COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_banco:'0000777777',importe:500,fecha_operacion:'2026-03-06',descripcion:'NOMINA SEM 9'});
 ok(x.p.length===1&&x.p[0].destino==='pagos.folio_lote'&&!x.a.length,'pago individual de nómina sin registrar: propuesta');
 x=await mk(con2,'INDIVP','COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_banco:'0000777778',importe:500,fecha_operacion:'2026-03-06',descripcion:'MATERIAL ELECTRICO'});
 ok(!x.p.length,'pago que no es de nómina: no se propone importarlo');

 // ── SIROC.
 x=await mk(con2,'SIROC1','SIROC_OBRA',{rfc_emisor:'EPL010101AA1',registro_obra:'C7654321',registro_patronal:'Y1234567101'});
 ok(x.h==='SIROC'&&x.a.some(z=>z.nivel==='OBRA'&&z.obra_id===O.o1&&z.criterio==='SIROC'),'registro de obra: al centro que lo tiene');
 x=await mk(con2,'SIROC2','SIROC_OBRA',{registros_obra:['C1111111','C7654321','C9999999']});
 ok(x.a.filter(z=>z.nivel==='OBRA').map(z=>z.obra_id).sort().join()===[O.o1,O.o2].sort().join()&&x.p.length===1&&x.p[0].destino==='obras.registro_siroc'&&x.p[0].valor_drive==='C9999999'&&x.el.ctx_empresa==='PLATINUM'&&!x.el.ctx_obra,'varios registros: cada centro y propuesta por el que falta');
 await q(`update public.obras set registro_siroc='C7654321' where id=$1`,[O.o2]);
 x=await mk(con2,'SIROC3','SIROC_OBRA',{registro_obra:'C7654321'});
 ok(x.a.length===1&&x.a[0].nivel==='RAZON_SOCIAL'&&x.a[0].candidatos.length===2,'registro compartido por dos centros: razón social con la lista (no se elige uno)');
 await q(`update public.obras set registro_siroc=null where id=$1`,[O.o2]);
 x=await mk(con2,'SIROCT','SIROC_OBRA',{rfc_emisor:'TER030303CC3',registro_obra:'C5555555'});
 ok(!x.a.length&&!x.p.length,'SIROC de un contratista: no se mezcla con los propios');

 // ── Relación de CFDI del SAT.
 const rel={rfc_emisor:'EPL010101AA1',uuids:['AAAAAAAA-1111-2222-3333-444444444444',uu(20),uu(21),'no-es-uuid'],uuids_cancelados:['BBBBBBBB-1111-2222-3333-444444444444',uu(22)],periodo_inicio:'2026-04-27',periodo_fin:'2026-05-03'};
 x=await mk(con2,'RELACION','CFDI_RELACION',rel);
 const falta=x.p.find(z=>z.destino==='documentos.cfdi_uuid'),canc=x.p.find(z=>z.destino==='documentos.anulado');
 ok(falta&&falta.valor_drive.faltan===2&&falta.valor_drive.uuids.join()===[uu(20),uu(21)].join()&&falta.valor_platinum.registrados===1&&falta.valor_platinum.de===3,'relación: dos CFDI que PLATINUM no tiene');
 ok(canc&&canc.valor_drive.uuids.join()==='BBBBBBBB-1111-2222-3333-444444444444','relación: cancelado ante el SAT que sigue activo');
 ok(x.a[0].nivel==='RAZON_SOCIAL','relación: a la razón social');
 x=await mk(con2,'RELACIONC','CFDI_RELACION',rel);ok(!x.p.length,'la copia de la relación no repite propuestas');

 // ── Huella compartida entre razones sociales y contexto mixto.
 await q(`insert into public.trabajadores values ('30000000-0000-4000-8000-0000000000e9',$1,9,'PRUEBA','NUEVE','EVA','PUNE900909EE9','PUNE900909MDFXXX09','44444444444',false)`,[O.o3]);
 await q(`insert into public.documentos(id,trabajador_id,obra_id,categoria,hash) values ('40000000-0000-4000-8000-0000000000e8',$1,$2,'OTRO',$5),('40000000-0000-4000-8000-0000000000e9',$3,$4,'OTRO',$5)`,[W.w1,O.o1,'30000000-0000-4000-8000-0000000000e9',O.o3,h('5')]);
 x=await mk(con2,'MIXTO','ADMIN_OBRA_OTRO',{__sha:h('5')});
 ok(x.a[0].nivel==='RAZON_SOCIAL'&&x.a[0].empresa_codigo==='JIRE+PLATINUM'&&x.el.ctx_empresa==='JIRE+PLATINUM'&&x.el.empresa_documento===null&&x.el.ctx_obra===null,'original de dos razones sociales: contexto de ambas');
 const recJ=await mk(con2,'RECIBO_JIRE','CFDI_NOMINA_XML',{rfc_emisor:'EJI020202BB2',rfc:'PUNE900909EE9',cfdi_uuid:uu(12)});
 ok(recJ.a[0].trabajador_id==='30000000-0000-4000-8000-0000000000e9'&&recJ.a[0].empresa_codigo==='JIRE'&&recJ.el.ctx_obra===O.o3,'recibo de JIRE: ficha y centro de JIRE');

 // ── Permisos por razón social.
 const verA=async(uid,c)=>{try{return (await rpc(uid,'drive_elementos_listar',[c,{},200,null])).filas.map(z=>z.file_id);}catch(z){return z.code||'error';}};
 const total=(await uno('select count(*)::int n from platinum_internal.drive_elementos where conexion_id=$1',[con2])).n;
 ok((await verA(USUARIOS.vip,con2)).length===total&&(await verA(USUARIOS.contador,con2)).length===total,'quien tiene ambas razones sociales ve todo');
 ok(await verA(SOLO,con2)==='42501'&&await verA(USUARIOS.restringido,con2)==='42501'&&await verA(USUARIOS.contratos,con2)==='42501','quien tiene sólo una razón social, un centro o sólo contratos no abre la carpeta mixta');
 const deSolo=await verA(SOLO,con);
 ok(deSolo.some(z=>z.startsWith('POLIZA1'))&&!deSolo.some(z=>z.startsWith('AJENO')),'en la carpeta de PLATINUM no ve el documento de JIRE');
 // Lectura directa sólo para la prueba: en el servidor el rol ni siquiera tiene permiso de tabla.
 await q('grant usage on schema platinum_internal to authenticated');await q('grant select on platinum_internal.drive_elementos,platinum_internal.drive_conexiones to authenticated');
 await como(db,SOLO);const rls=(await db.query(`select (select count(*) from platinum_internal.drive_elementos where conexion_id=$1)::int e,(select count(*) from platinum_internal.drive_conexiones)::int c,(select count(*) from platinum_internal.drive_elementos where file_id like 'AJENO%')::int a`,[con2])).rows[0];await como(db,undefined);
 ok(rls.c===1&&rls.a===0,'RLS: sólo su conexión y sin documentos de la otra razón social');
 await q('revoke select on platinum_internal.drive_elementos,platinum_internal.drive_conexiones from authenticated');
 // El panel cuenta lo mismo que la lista y agrupa las propuestas.
 const panel=async uid=>(await rpc(uid,'drive_panel',[null])).conexiones;
 let p=await panel(USUARIOS.contador),c2=p.find(z=>z.id===con2),c1=p.find(z=>z.id===con);
 ok(c2.cobertura.total===total&&JSON.stringify(c2.empresas)==='["PLATINUM","JIRE"]'&&JSON.stringify(c1.empresas)==='["PLATINUM"]','panel: total y razones sociales');
 const g=c2.propuestas_por_grupo;ok(g.PAGO_SIN_REGISTRAR===2&&g.PAGO_DISTINTO===1&&g.CFDI_FALTANTES===1&&g.CFDI_CANCELADO===1&&g.REGISTRO_SIN_CENTRO===1&&Object.values(g).reduce((a,b)=>a+b,0)===c2.propuestas,'panel: propuestas por grupo '+JSON.stringify(g));
 const fil=await rpc(USUARIOS.contador,'drive_elementos_listar',[con2,{propuesta:'PAGO_SIN_REGISTRAR'},50,null]);ok(fil.filas.length===2,'lista filtrada por grupo de propuesta');
 p=await panel(SOLO);ok(p.length===1&&p[0].id===con&&p[0].cobertura.total===deSolo.length,'panel de quien tiene una razón social: mismo total que su lista');

 // ── DEVOLVER: vuelve a la cola sin contar intento y es lo primero de la siguiente pasada.
 await poner(con2,'COLA_A_0123456789abcdef',h('6'));await poner(con2,'COLA_B_0123456789abcdef',h('7'));
 let t=await srv('TOMAR',{conexion:con2});const f1=t.filas[0];
 ok((await srv('DEVOLVER',{conexion:con2,lote:t.lote,file_id:f1.file_id,version:f1.version})).ok===true,'devuelto');
 ok((await srv('DEVOLVER',{conexion:con2,lote:t.lote,file_id:f1.file_id,version:f1.version})).ok===false,'un lote ya devuelto no se devuelve otra vez');
 const cq=await uno(`select estado,intentos,lote from platinum_internal.drive_cola where conexion_id=$1 and file_id=$2`,[con2,f1.file_id]);
 ok(cq.estado==='PENDIENTE'&&cq.intentos===0&&cq.lote===null,'sin intento');
 t=await srv('TOMAR',{conexion:con2});ok(t.filas[0].file_id===f1.file_id,'es lo primero de la siguiente pasada');
 await srv('DEVOLVER',{conexion:con2,lote:t.lote,file_id:f1.file_id,version:f1.version});

 // ── Vínculos al día: PLATINUM importó el recibo y el pago después de la lectura.
 await q(`insert into public.documentos(id,trabajador_id,obra_id,categoria,semana,hash,cfdi_uuid) values ('40000000-0000-4000-8000-0000000000fa',$1,$2,'CFDI_NOMINA','S9',$3,$4)`,[W.w1,O.o1,h('0c'),uu(10)]);
 await q(`insert into public.pagos(obra_id,trabajador_id,semana,importe,estado,fecha_pago,origen,folio_lote) values ($1,$2,'S9',500,'EXITOSO','2026-03-06','INDIVIDUAL','0000777777')`,[O.o1,W.w2]);
 const alDia=async c=>{const z=await srv('REEMPAREJAR',{conexion:c});return z.archivos.length?(await srv('REEMPAREJAR',{conexion:c,archivos:z.archivos})).emparejados:0;};
 while(await alDia(con2));let k=await alDia(con2);ok(k===0,'recién emparejado: no se repite antes de 12 horas');
 const plazo=await uno(`select count(*) filter (where reemparejar_en<now()+interval '13 hours')::int pronto,count(*) filter (where reemparejar_en>now()+interval '6 days')::int semana,count(*) filter (where categoria='BALANZA_COMPROBACION' and reemparejar_en>now()+interval '6 days')::int bal from platinum_internal.drive_elementos where conexion_id=$1 and categoria is not null`,[con2]);
 ok(plazo.pronto>5&&plazo.semana>3&&plazo.bal>=1,'sin resolver: cada 12 horas; resuelto: cada 7 días');
 await q(`update platinum_internal.drive_elementos set reemparejar_en=now()-interval '1 minute' where conexion_id=$1`,[con2]);
 // Si la segunda llamada no llega a terminar (tiempo agotado), lo apartado se reintenta en 12 horas y no estorba a los demás.
 const ap=await srv('REEMPAREJAR',{conexion:con2});ok(ap.archivos.length>20&&ap.archivos.length<=40&&!(await srv('REEMPAREJAR',{conexion:con2})).archivos.some(z=>ap.archivos.includes(z)),'lo apartado no se vuelve a apartar');
 await q(`update platinum_internal.drive_elementos set reemparejar_en=now()-interval '1 minute' where conexion_id=$1`,[con2]);
 for(let i=0;i<8&&(k=await alDia(con2));i++);
 const des=await q(`select file_id,estado,destino from platinum_internal.drive_propuestas where conexion_id=$1 and (file_id like 'RECIBO_P%' or file_id like 'INDIVN%') `,[con2]);
 ok(des.length>=2&&des.every(z=>z.estado==='OBSOLETA'),'las propuestas ya resueltas dejan de estar pendientes');
 ok((await q(`select 1 from platinum_internal.drive_asociaciones where conexion_id=$1 and file_id like 'RECIBO_P%' and relacion='MISMO_CFDI' and estado='VIGENTE'`,[con2])).length===1
  &&(await q(`select 1 from platinum_internal.drive_asociaciones where conexion_id=$1 and file_id like 'INDIVN%' and criterio='FOLIO_BANCO' and trabajador_id=$2 and estado='VIGENTE'`,[con2,W.w2])).length===1,'y quedan vinculados al CFDI y al pago');
 ok(k===0,'acotado: al terminar no vuelve a empezar');

 // ── Nada de lo anterior cambió PLATINUM (fuera de lo que la propia prueba insertó).
 const b2=[await q('select * from public.trabajadores order by id'),await q('select * from public.pagos order by id'),await q('select * from public.documentos order by id'),await q('select * from public.obras order by id'),await q('select * from public.control_obligaciones_pago order by id')],b1=JSON.parse(antes);
 ok(b1.every((filas,i)=>filas.every(f=>JSON.stringify(f)===JSON.stringify(JSON.parse(JSON.stringify(b2[i].find(z=>z.id===f.id)))))),'fichas, pagos, documentos, centros y obligaciones intactos');
 // La migración puede volver a aplicarse.
 await db.exec(require('node:fs').readFileSync(path.join(__dirname,'..','supabase/migrations/20261222190000_drive_dos_carpetas_multiempresa.sql'),'utf8'));ok(true,'migración idempotente');
 return db;
}

// Hallazgos de la revisión adversarial sobre permisos, copias y banca.
async function revision(){
 const {con,con2,R2,SOLO,q,uno,rpc,srv,poner,mk,emp,vig,campos}=await preparar();let x,y;
 const J='30000000-0000-4000-8000-0000000000e9',lote='B'.repeat(32),FECHA='2026-03-06';
 await q(`insert into public.trabajadores values ($2,$1,9,'PRUEBA','NUEVE','EVA','PUNE900909EE9','PUNE900909MDFXXX09','44444444444',false)`,[O.o3,J]);
 const pago=(obra,t,imp,o={})=>uno(`insert into public.pagos(obra_id,trabajador_id,semana,importe,estado,fecha_pago,hash,origen,folio_lote) values ($1,$2,'S9',$3,$4,$5,$6,$7,$8) returning id`,[obra,t,imp,o.estado||'EXITOSO',FECHA,o.hash||null,o.origen||'GLOBAL',o.folio||lote]);
 // Documento cuyo registro patronal, original o lote sólo existe en otra razón social propia: no se vincula ni se muestra a quien tiene la de la carpeta.
 x=await mk(con,'RPJ','SUA_ARCHIVO',{registro_patronal:'Z1111111111'});
 ok(x.el.empresa_documento==='JIRE'&&!x.a.length&&x.p.length===1&&x.p[0].destino==='drive_conexiones.empresas'&&x.p[0].evidencia.length===1,'registro patronal de otra razón social propia: ajeno, con su evidencia');
 await q(`insert into public.documentos(trabajador_id,obra_id,categoria,hash) values ($1,$2,'OTRO',$3)`,[J,O.o3,h('8')]);
 x=await mk(con,'HASHJ','ADMIN_OBRA_OTRO',{__sha:h('8')});ok(x.el.empresa_documento==='JIRE'&&!x.a.length,'original guardado sólo en otra razón social: ajeno');
 await pago(O.o3,J,700,{folio:'C'.repeat(32)});
 x=await mk(con,'LOTEJ','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:'C'.repeat(32),operaciones:1,exitosas:1,importe_total:700});
 ok(x.el.empresa_documento==='JIRE'&&!x.a.length&&!x.p.some(z=>z.destino==='pagos.folio_lote'),'lote pagado en otra razón social: ajeno y no se propone importarlo');
 const lista=async(u,c)=>(await rpc(u,'drive_elementos_listar',[c,{},200,null])).filas.map(z=>z.file_id);
 ok(!(await lista(SOLO,con)).some(z=>/^(RPJ|HASHJ|LOTEJ)/.test(z)),'quien sólo tiene la razón social de la carpeta no los ve');
 // Lote con pagos de las dos razones sociales.
 await pago(O.o1,W.w1,1000);await pago(O.o3,J,500);
 x=await mk(con,'MIXTOL','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:lote,operaciones:2,exitosas:2,rechazadas:0,importe_total:1500});
 ok(x.a.length===1&&x.a[0].pago_ids.length===2&&x.el.ctx_empresa==='JIRE+PLATINUM'&&!x.p.length&&!(await lista(SOLO,con)).includes(x.fid)&&(await lista(USUARIOS.vip,con)).includes(x.fid),'lote de dos razones sociales: vinculado completo y sólo visible con ambas');
 // Faltan pagos del lote: no se afirma el centro.
 await pago(O.o1,W.w1,10,{folio:'D'.repeat(32)});
 x=await mk(con2,'PARCIAL','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:'D'.repeat(32),operaciones:3,exitosas:3,importe_total:30});
 ok(x.a[0].nivel==='RAZON_SOCIAL'&&/1 pago\(s\) registrados de 3 operaciones/.test(x.a[0].nota)&&!x.el.pago_aplicado_en&&x.p[0].tipo==='DISCREPANCIA','lote incompleto: razón social, no centro');
 // El mismo pago registrado dos veces no es una diferencia.
 for(let i=0;i<2;i++)await pago(O.o1,W.w1,250,{folio:'E'.repeat(32)});
 x=await mk(con2,'DOBLE','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:'E'.repeat(32),operaciones:1,exitosas:1,importe_total:250});ok(!x.p.length,'pago repetido en PLATINUM: no se reporta como diferencia del banco');
 // Operaciones que el banco no concluyó.
 for(const [i,edo] of ['RECHAZADA','ENPROCESO','POR AUTORIZAR','CANCELADA','FALLIDA','NOAPLICADA','ESTADONUEVO'].entries()){
  x=await mk(con2,'NOHECHA'+i,'COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_banco:'000088800'+i,importe:500,fecha_operacion:FECHA,descripcion:'NOMINA SEM 9',estado_operacion:edo});ok(!x.p.length,'operación '+edo+': no se propone importarla');}
 x=await mk(con2,'AMEDIAS','COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_banco:'0000888010',importe:500,fecha_operacion:FECHA,descripcion:'NOMINA SEM 9',porcentaje_firmado:50});ok(!x.p.length,'operación firmada a medias: tampoco');
 x=await mk(con2,'HECHA','COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_banco:'0000888011',importe:500,fecha_operacion:FECHA,descripcion:'NOMINA SEM 9',estado_operacion:'OPERADA',porcentaje_firmado:100});ok(x.p.length===1,'operación hecha y sin registrar: sí se propone');
 await pago(O.o1,W.w1,600,{folio:'0000999001',origen:'INDIVIDUAL'});
 x=await mk(con2,'RECHREG','COMPROBANTE_BANCARIO_INDIVIDUAL',{folio_banco:'0000999001',importe:600,fecha_operacion:FECHA,descripcion:'NOMINA',estado_operacion:'RECHAZADA'});
 ok(x.a.length===1&&/no muestra la operación como concluida \(rechazada\)/.test(x.a[0].nota)&&!x.el.pago_aplicado_en,'comprobante rechazado: no confirma el pago');
 // Dos registros SIROC del mismo centro: dos vínculos.
 x=await mk(con2,'SIROCD','SIROC_OBRA',{registros_obra:['C1111111','C2222222']});ok(x.a.filter(z=>z.criterio==='SIROC'&&z.obra_id===O.o2).length===2,'dos registros de obra de un centro: ambos vínculos');
 // Papelera: la propuesta deja de estar pendiente y la copia que sigue en Drive la toma; al volver, no se repite.
 const nomina={rfc_emisor:'EPL010101AA1',rfc:'PUTC820303CC3',curp:'PUTC820303MDFXXX03',cfdi_uuid:uu(40)};
 x=await mk(con2,'ORIG','CFDI_NOMINA_XML',nomina);y=await mk(con2,'COPIA','RECIBO_NOMINA_PDF',nomina);ok(x.p.length===1&&!y.p.length,'una propuesta por comprobante');
 await srv('CAMBIOS',{conexion:con2,cambios:[{file_id:x.fid,tipo:'EN_PAPELERA'}]});
 const est=async f=>(await q(`select estado from platinum_internal.drive_propuestas where conexion_id=$1 and file_id=$2 order by creada_en`.replace('creada_en','id'),[con2,f])).map(z=>z.estado).join();
 ok(await est(x.fid)==='OBSOLETA','archivo en la papelera: su propuesta ya no está pendiente');
 await emp(con2,y.fid);ok(await est(y.fid)==='PENDIENTE','la copia que sigue en Drive toma la propuesta');
 await poner(con2,x.fid,x.el.sha256,2);ok((await uno(`select reemparejar_en from platinum_internal.drive_elementos where conexion_id=$1 and file_id=$2`,[con2,x.fid])).reemparejar_en===null,'al volver a Drive toca emparejarlo otra vez');
 await srv('TOMAR',{conexion:con2}).then(async t=>{for(const f of t.filas)await srv('RESULTADO',{conexion:con2,lote:t.lote,file_id:f.file_id,version:f.version,sha256:x.el.sha256,categoria:'CFDI_NOMINA_XML',campos:campos(nomina)});});
 ok(await est(x.fid)==='OBSOLETA'&&await est(y.fid)==='PENDIENTE','y no se propone dos veces');
 // Renombrar no revive lo descartado (misma huella, otra versión).
 x=await mk(con2,'RENOM','SUA_ARCHIVO',{registro_patronal:'K8888888888'});ok(x.p.length===1,'registro sin centro: propuesta');
 await q(`update platinum_internal.drive_propuestas set estado='DESCARTADA' where id=$1`,[x.p[0].id]);
 await poner(con2,x.fid,x.el.sha256,2);const t2=await srv('TOMAR',{conexion:con2});
 if(t2.filas.length)await srv('RESULTADO',{conexion:con2,lote:t2.lote,file_id:x.fid,version:2,sha256:x.el.sha256,categoria:'SUA_ARCHIVO',campos:campos({registro_patronal:'K8888888888'})});else await emp(con2,x.fid);
 ok(await est(x.fid)==='DESCARTADA','renombrado: lo descartado sigue descartado');
 // Relación del SAT que se acorta: lo ya revisado no se vuelve a preguntar.
 x=await mk(con2,'RELA','CFDI_RELACION',{rfc_emisor:'EPL010101AA1',uuids:[uu(50),uu(51),uu(52)]});await q(`update platinum_internal.drive_propuestas set estado='REVISADA' where id=$1`,[x.p[0].id]);
 y=await mk(con2,'RELB','CFDI_RELACION',{rfc_emisor:'EPL010101AA1',uuids:[uu(50),uu(51)]});ok(!y.p.length,'folios ya revisados: no se repiten');
 y=await mk(con2,'RELC','CFDI_RELACION',{rfc_emisor:'EPL010101AA1',uuids:[uu(50),uu(53)]});ok(y.p.length===1,'un folio nuevo sí');
 // Se da de alta el registro patronal después de leer: se vinculan TODOS los archivos que lo traen, también los que no tienen propuesta propia y
 // los que ya estaban en la razón social por su RFC.
 const varios=[];for(let i=0;i<5;i++)varios.push(await mk(con2,'ALTARP'+i,'CEDULA_CUOTAS_IMSS',{registro_patronal:'K7777777777',periodo_inicio:`2026-0${i+1}-01`,periodo_fin:`2026-0${i+1}-28`,...(i>2?{rfc_emisor:'EPL010101AA1'}:{})}));
 ok(varios.filter(z=>z.p.length).length===1&&varios.every(z=>new Date(z.el.reemparejar_en)-Date.now()<13*3600e3),'cinco archivos, una propuesta; todos se vuelven a emparejar en 12 horas');
 await q(`update public.obras set registro_patronal='K7777777777' where id=$1`,[O.o2]);await q(`update platinum_internal.drive_elementos set reemparejar_en=now()-interval '1 minute' where conexion_id=$1`,[con2]);
 for(let i=0;i<4;i++){const z=await srv('REEMPAREJAR',{conexion:con2});if(!z.archivos.length)break;await srv('REEMPAREJAR',{conexion:con2,archivos:z.archivos});}
 for(const z of varios)ok((await vig(con2,z.fid)).some(w=>w.criterio==='REGISTRO_PATRONAL'),'vinculado al registro recién dado de alta: '+z.fid);
 await q(`update public.obras set registro_patronal='Y7654321109' where id=$1`,[O.o2]);
 // Ficha candidata eliminada: no se ofrece ni se acepta.
 x=await mk(con2,'AMBIG','CONTRATO_LABORAL',{curp:'PUCD850505HDFXXX05'});const amb=x.a.find(z=>z.estado==='PROPUESTA');ok(amb.candidatos.length===2,'dos fichas candidatas');
 await q(`update public.trabajadores set eliminado=true where id=$1`,[W.w5b]);
 const det=async()=>(await rpc(USUARIOS.vip,'drive_elemento_detalle',[con2,x.fid]));
 ok((await det()).asociaciones.find(z=>z.id===amb.id).fichas_candidatas.length===1,'la eliminada ya no se ofrece');
 let e=null;try{await rpc(USUARIOS.vip,'drive_operar',[con2,'ELEGIR_CANDIDATO',JSON.stringify({asociacion:amb.id,trabajador_id:W.w5b})]);}catch(z){e=z;}ok(/ya no existe/.test(e?.message||''),'ni se acepta');
 await emp(con2,x.fid);ok((await vig(con2,x.fid)).every(z=>z.estado==='VIGENTE'&&z.trabajador_id===W.w5a),'al recalcular queda la única ficha');
 await q(`update public.trabajadores set eliminado=false where id=$1`,[W.w5b]);
 // Asunto de cada propuesta en el detalle.
 x=await mk(con2,'ASUNTO','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:'9'.repeat(32),operaciones:2,exitosas:2,importe_total:5});ok((await det()).propuestas.every(z=>z.grupo==='PAGO_SIN_REGISTRAR'),'el detalle dice el asunto de la propuesta');
 // Quien sólo tiene un centro no ve lo que es de toda la razón social ni cuenta la cola que no puede ver.
 const con3=(await uno(`insert into platinum_internal.drive_conexiones(nombre,carpeta_raiz,empresa_codigo,obra_id) values ('Carpeta del centro','RAIZTRES_0123456789abcdef','PLATINUM',$1) returning id`,[O.o1])).id;
 const CEN='10000000-0000-4000-8000-0000000000fa';await q(`insert into public.app_usuarios(user_id,activo,rol,full_access,puede_escribir,solo_contratos,empresas_permitidas,obras_permitidas) values ($1,true,'RESIDENTE',false,true,false,'{PLATINUM}',$2)`,[CEN,[O.o1]]);
 await srv('VERIFICADA',{conexion:con3,identidad:'lector@prueba-ficticia.iam.gserviceaccount.com',unidad_tipo:'MI_UNIDAD'});await srv('INVENTARIO_INICIO',{conexion:con3,corrida:'r',cursor:'c1'});
 const R3='RAIZTRES_0123456789abcdef',pag=[['CARPETA_01234567890abc','CARPETA'],['BALANZA3_01234567890ab','ARCHIVO'],['REPORTE3_01234567890ab','ARCHIVO'],['SINLEER3_01234567890ab','ARCHIVO']].map(([f,t])=>({file_id:f,padre_arbol:R3,ruta:f,profundidad:1,nombre:f,tipo:t,mime:'application/pdf',extension:'pdf',tamano:10,version:1,padres:[R3],sha256:h('9')}));
 await srv('INVENTARIO_PAGINA',{conexion:con3,carpeta:R3,token:null,elementos:pag});
 await q(`update platinum_internal.drive_elementos set categoria='BALANZA_COMPROBACION',lectura='LEIDO',version_leida=1 where conexion_id=$1 and file_id like 'BALANZA3%'`,[con3]);
 await q(`update platinum_internal.drive_elementos set categoria='NOMINA_REPORTE',lectura='LEIDO',version_leida=1 where conexion_id=$1 and file_id like 'REPORTE3%'`,[con3]);
 const ve=(await lista(CEN,con3)).map(z=>z.split('_')[0]).sort().join();ok(ve==='CARPETA,REPORTE3','con acceso a un centro: ve el reporte del centro, no la balanza ni lo que no se ha leído ('+ve+')');
 const pc=(await rpc(CEN,'drive_panel',[null])).conexiones.find(z=>z.id===con3),pv=(await rpc(USUARIOS.vip,'drive_panel',[null])).conexiones.find(z=>z.id===con3),suma=z=>Object.values(z.cola||{}).reduce((a,b)=>a+(+b||0),0);
 ok(suma(pv)>suma(pc),'la cola que cuenta el panel es la de los archivos que puede ver ('+JSON.stringify(pc.cola)+' / '+JSON.stringify(pv.cola)+')');
 // Lectura cortada por el servidor: se marca aparte de los demás reintentos.
 await poner(con2,'CORTADA_0123456789abcde',h('0d'));let t=await srv('TOMAR',{conexion:con2});ok(t.filas[0].interrumpido===false,'primera vez');
 await q(`update platinum_internal.drive_cola set tomado_hasta=now()-interval '1 minute' where conexion_id=$1 and estado='TOMADO'`,[con2]);
 t=await srv('TOMAR',{conexion:con2});ok(t.filas[0].file_id==='CORTADA_0123456789abcde'&&t.filas[0].interrumpido===true,'tras la interrupción: se lee sola');
}

// Presupuesto de procesador: cada pasada se detiene antes del límite del servidor y ningún archivo se queda sin turno.
async function presupuesto(){
 const {crearSincronizador,costoEstimado}=await import(F+'sincronizador.js');
 ok(costoEstimado({extension:'pdf',tamano:5e6})>costoEstimado({extension:'pdf',tamano:1e4})&&costoEstimado({extension:'xml',tamano:9e3})<10,'costo por tipo y tamaño');
 const mundo=(archivos,gasto)=>{
  const cola=archivos.map((a,i)=>({file_id:'ARCHIVO'+String(i).padStart(4,'0')+'_abcdef',version:1,tipo:'ARCHIVO',extension:'pdf',mime:'application/pdf',nombre:'a',ruta:'a',intentos:0,tamano:1000,...a}));
  let reloj=0,cpu=0;const hechos=[],log=[];
  const servicio=async(a,d)=>{log.push(a);
   if(a==='BLOQUEAR')return {ok:true,bloqueo:'b'};
   if(a==='CONEXIONES')return [{id:'c',carpeta_raiz:'RAIZ_0123456789',estado:'LISTA',cursor:'x',ultimo_inventario:new Date(0).toISOString(),inventario:{pendientes:[]}}];
   if(a==='TOMAR')return cola.length?{lote:'l',filas:[cola.shift()]}:{lote:'l',filas:[]};
   if(a==='DEVOLVER'){cola.unshift(archivos.dados.get(d.file_id));return {ok:true};}
   if(a==='RESULTADO'){hechos.push(d.file_id);return {ok:true};}
   if(a==='COLA')return {pendientes:cola.length,inventario:0};
   return {ok:true,aplicados:0,rechazados:0,guardados:0};};
  archivos.dados=new Map(cola.map(z=>[z.file_id,z]));
  const drive={metadatos:async id=>({id,version:1,parents:['RAIZ_0123456789'],mimeType:'application/pdf',name:'a'}),descargar:async()=>{reloj+=200;return new Uint8Array([1]);},cambios:async()=>({changes:[],newStartPageToken:'x'})};
  const clasificador={clasificar:async()=>{const g=gasto(hechos.length);cpu+=g;reloj+=g;return {lectura:'LEIDO',categoria:'PENDIENTE_CLASIFICACION',clasificacion:{},campos:[]};}};
  return {cola,hechos,log,pasada:async(o={})=>{cpu=0;const antes=hechos.length;const s=crearSincronizador({drive,servicio,clasificador,reloj:()=>reloj,medir:()=>reloj,presupuestoMs:50000,...o});const r=await s.correr('c');return {r,cpu,n:hechos.length-antes};}};
 };
 let m=mundo(Array.from({length:60},()=>({tamano:20000})),()=>100),p=await m.pasada();
 ok(p.cpu<=1000&&p.n>=5&&p.n<60&&p.r.pendiente===true,`se detiene por procesador medido (${p.n} archivos, ${p.cpu} ms)`);
 let vueltas=1;while(m.cola.length&&vueltas<40){await m.pasada();vueltas++;}
 ok(m.hechos.length===60&&new Set(m.hechos).size===60,'todas las lecturas terminan, sin repetir');
 m=mundo(Array.from({length:40},()=>({tamano:500,extension:'xml'})),()=>1);p=await m.pasada();ok(p.n===25,'tope de archivos por pasada: '+p.n);
 // Un archivo pesado en medio se devuelve sin leerse y abre la siguiente pasada.
 m=mundo([...Array.from({length:12},()=>({tamano:50000})),{tamano:5e6}],()=>40);p=await m.pasada();
 ok(p.r.devueltos===1&&m.log.includes('DEVOLVER')&&!m.hechos.includes('ARCHIVO0012_abcdef'),'el pesado se devuelve');
 p=await m.pasada();ok(m.hechos.at(-1)==='ARCHIVO0012_abcdef'&&p.n===1,'y se lee al inicio de la siguiente');
 // Lo que ya se interrumpió antes se lee solo.
 m=mundo([{},{intentos:2},{}],()=>5);p=await m.pasada();ok(p.n===3,'un reintento por otra causa no corta la pasada');
 m=mundo([{},{intentos:2,interrumpido:true},{}],()=>5);p=await m.pasada();ok(p.n===1&&p.r.devueltos===1,'interrumpido antes: no comparte pasada');
 p=await m.pasada();ok(m.hechos[1]==='ARCHIVO0001_abcdef','se lee primero en la siguiente');
}

(async()=>{const db=await Promise.all([formatos(),base(),revision(),presupuesto()]);void db;
 console.log(`PASS Drive, dos carpetas y varias razones sociales: ${n} controles (formatos reales con datos ficticios, ZIP, PDF largo, razón social por contenido, contratistas, folio del banco, SIROC, relación del SAT, copias sin repetir, permisos, panel por grupo, presupuesto de procesador y vínculos al día).`);
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
