// Expediente documental en la ficha (04/12/2026): recibos PDF, CFDI XML y acuses IMSS desde la fuente canónica.
// Módulos reales 04/16/17/32/64/69/70/71 sobre la plantilla real, datos ficticios y sin red. El servidor es la función
// SQL real en PostgreSQL local (PGlite) cuando existe la migración privada; si no, un servidor en memoria que sigue el
// mismo contrato (repositorio público). Cubre: visibilidad y faltantes, apertura tras confirmar y tras recargar,
// reintentos sin duplicados, reparación idempotente, otra ficha/centro, PDF+XML del mismo UUID, varias páginas,
// permisos y cambio de trabajador/sesión sin pintado obsoleto, y errores que nunca se presentan como «faltan».
const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {crear}=require('./soporte_padron_alta.cjs');
const soporte=require('./soporte_expediente_pg.cjs');
const U={admin:'10000000-0000-4000-8000-0000000000a1',limitado:'10000000-0000-4000-8000-0000000000a2',ajeno:'10000000-0000-4000-8000-0000000000a3'};
const A='20000000-0000-4000-8000-0000000000a1',B='20000000-0000-4000-8000-0000000000b1',J='20000000-0000-4000-8000-0000000000c1';
const W1='30000000-0000-4000-8000-0000000000a1',W2='30000000-0000-4000-8000-0000000000a2',WB='30000000-0000-4000-8000-0000000000b1';
const OBRAS=[{id:A,nombre:'CENTRO A',empresa_codigo:'PLATINUM'},{id:B,nombre:'CENTRO B',empresa_codigo:'PLATINUM'},{id:J,nombre:'CENTRO J',empresa_codigo:'JIRE'}];
const USUARIOS={[U.admin]:{vip:true,empresas:['PLATINUM','JIRE'],obras:[]},[U.limitado]:{vip:false,empresas:['PLATINUM'],obras:[A]},[U.ajeno]:{vip:false,empresas:['JIRE'],obras:[]}};
const base={estatus:'ACTIVO',periodo_pago:'SEMANAL',turno:'DIURNO',fecha_alta:'2025-01-06',eliminado:false,updated_at:'2026-11-10T12:00:00Z',contratista:'CONTRATISTA',puesto:'AYUDANTE GENERAL'};
const PERSONAS=[{...base,id:W1,obra_id:A,no_trab:1,primer_apellido:'UNO',nombres:'PERSONA'},{...base,id:W2,obra_id:A,no_trab:2,primer_apellido:'DOS',nombres:'PERSONA'},{...base,id:WB,obra_id:B,no_trab:1,primer_apellido:'OTRA',nombres:'PERSONA'}];
const dia=(hoy,n)=>{const d=new Date(hoy+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const err=(m,code)=>Object.assign(Error(m),{code});

/* Servidor en memoria con el contrato de public.control_expediente_documental (la definición SQL real se prueba en
   test_expediente_documental_pg y, cuando existe, este mismo recorrido corre contra ella). */
function servidorMemoria(){
 const T={documentos:[],archivo:[],cierres:[]};let sec=0;
 const id=()=>'f0000000-0000-4000-8000-'+String(++sec).padStart(12,'0');
 const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
 const ve=(u,o)=>{const x=USUARIOS[u],ob=OBRAS.find(z=>z.id===o);return !!x&&!!ob&&(x.vip||x.empresas.includes(ob.empresa_codigo)&&(!x.obras.length||x.obras.includes(o)));};
 const sem=s=>{const v=String(s||'').replace(/\D/g,'');return v?Number(v):null;};
 return {nombre:'memoria',hoy,
  async doc(x){const d={id:id(),anulado:false,created_at:new Date().toISOString(),subtipo:x.categoria==='CFDI_NOMINA'?'CFDI TIMBRADO':x.categoria==='ACUSE_IMSS'?'ALTA':'RECIBO',fecha_doc:null,periodo_inicio:null,periodo_fin:null,cfdi_uuid:null,hash:null,mime_type:'application/pdf',...x};T.documentos.push(d);return d.id;},
  async archivo(x){const a={id:id(),documento_id:null,estado:'CONFLICTO',datos:{},contexto:{},creado_en:new Date().toISOString(),...x};T.archivo.push(a);return a.id;},
  async cierre(x){T.cierres.push({id:id(),...x});},
  async ligar(archivo,documento){Object.assign(T.archivo.find(a=>a.id===archivo),{documento_id:documento,estado:'ARCHIVADO'});},
  async conteo(){return {documentos:T.documentos.length,archivo:T.archivo.length};},
  async conciliar(){let reparados=0;for(const a of T.archivo.filter(a=>!a.documento_id)){
    const c=T.documentos.filter(d=>d.obra_id===a.obra_id&&d.hash===a.huella&&d.archivo===a.ruta&&!d.anulado&&d.trabajador_id&&(!a.trabajador_id||a.trabajador_id===d.trabajador_id)&&(a.formato==='XML'?['CFDI_NOMINA','RECIBO_NOMINA'].includes(d.categoria):d.categoria==='RECIBO_NOMINA'));
    if(c.length===1){Object.assign(a,{documento_id:c[0].id,trabajador_id:c[0].trabajador_id,estado:'ARCHIVADO'});reparados++;}}
   return {reparados};},
  async rpc(d,u){
   if(!USUARIOS[u])throw err('Se requiere cuenta operativa','42501');
   const o=d.obra_id,t=d.trabajador_id,lim=d.limite??100;
   if(!o||!t||!(lim>=1&&lim<=200)||!!d.cursor&&(!d.cursor.f||!d.cursor.id))throw err('Consulta de expediente inválida','22023');
   if(!ve(u,o))throw err('Sin permiso para esta operación y centro de trabajo','42501');
   if(!PERSONAS.some(w=>w.id===t&&w.obra_id===o&&!w.eliminado))throw err('El trabajador no pertenece a este centro','42501');
   const vis=OBRAS.filter(x=>ve(u,x.id)).map(x=>x.id);
   const ajena=x=>T.archivo.some(a=>a.documento_id===x.id&&a.trabajador_id&&a.trabajador_id!==t);
   const suyos=T.documentos.filter(x=>x.trabajador_id===t&&!x.anulado&&vis.includes(x.obra_id));
   const comp=suyos.filter(x=>['RECIBO_NOMINA','CFDI_NOMINA'].includes(x.categoria)&&!ajena(x));
   const orden=x=>x.periodo_inicio||x.fecha_doc||x.created_at.slice(0,10);
   const meta=x=>({id:x.id,obra_id:x.obra_id,trabajador_id:x.trabajador_id,categoria:x.categoria,subtipo:x.subtipo,semana:x.semana,semana_num:sem(x.semana),fecha_doc:x.fecha_doc,nombre_archivo:x.nombre_archivo,archivo:x.archivo,mime_type:x.mime_type,cfdi_uuid:x.cfdi_uuid,periodo_inicio:x.periodo_inicio,periodo_fin:x.periodo_fin,created_at:x.created_at,subido_por:null,orden:orden(x)});
   let lista=comp.map(meta).sort((a,b)=>b.orden.localeCompare(a.orden)||b.id.localeCompare(a.id));
   if(d.cursor)lista=lista.filter(x=>x.orden<d.cursor.f||x.orden===d.cursor.f&&x.id<d.cursor.id);
   const pagina=lista.slice(0,lim),ult=pagina.at(-1);
   const acuses=suyos.filter(x=>x.categoria==='ACUSE_IMSS');
   const enCentro=comp.filter(x=>x.obra_id===o);
   const cierres=T.cierres.filter(c=>c.obra_id===o&&c.estado!=='CANCELADO'&&c.items.includes(t)).sort((a,b)=>a.semana-b.semana)
    .map(c=>({semana:c.semana,estado:c.estado,periodo:'SEMANAL',desde:c.desde,hasta:c.hasta,concluido:c.hasta<hoy,
     con_recibo:enCentro.some(x=>x.categoria==='RECIBO_NOMINA'&&(x.periodo_inicio?x.periodo_inicio<=c.hasta&&(x.periodo_fin||x.periodo_inicio)>=c.desde:sem(x.semana)===c.semana))}));
   const pend=T.archivo.filter(a=>a.trabajador_id===t&&!a.documento_id&&vis.includes(a.obra_id)).map(a=>({id:a.id,obra_id:a.obra_id,formato:a.formato,estado:a.estado,resultado:a.datos?.resultado?.estado,
    motivo:a.datos?.resultado?.motivo||(a.datos?.resultado?.estado==='VALIDO'?'Lectura válida; falta confirmar su registro en el archivo por periodo':'Pendiente de revisión'),semana:a.contexto?.semana,desde:a.contexto?.desde,hasta:a.contexto?.hasta,
    anio:a.contexto?.anio,periodicidad:a.contexto?.periodicidad,mes:a.contexto?.mes,quincena:a.contexto?.quincena,nombre:a.datos?.nombre,creado_en:a.creado_en}));
   const revision=T.documentos.filter(x=>x.trabajador_id===t&&!x.anulado&&vis.includes(x.obra_id)&&ajena(x)).map(x=>({documento_id:x.id,causa:'ORIGINAL_LIGADO_A_OTRA_FICHA'}));
   return {obra_id:o,trabajador_id:t,documentos:pagina,siguiente:lista.length>lim?{f:ult.orden,id:ult.id}:null,acuses:acuses.map(x=>({...meta(x),anulado:false})),acuses_completos:true,
    conteos:{recibos_pdf:comp.filter(x=>x.categoria==='RECIBO_NOMINA').length,cfdi_xml:comp.filter(x=>x.categoria==='CFDI_NOMINA').length,acuses:acuses.length},
    semanas_recibo:[...new Set(enCentro.filter(x=>x.categoria==='RECIBO_NOMINA').map(x=>sem(x.semana)).filter(Boolean))],
    semanas_xml:[...new Set(enCentro.filter(x=>x.categoria==='CFDI_NOMINA').map(x=>sem(x.semana)).filter(Boolean))],
    cierres,centro_con_cierres:T.cierres.some(c=>c.obra_id===o&&c.estado!=='CANCELADO'),pendientes_archivo:pend,revision,hoy};
  }};
}

/* La función SQL real en PostgreSQL local, con usuarios, centros y personas ficticios. Las llamadas se serializan:
   cada una fija su sesión antes de ejecutar. */
async function servidorPostgres(){
 const b=await soporte.crearBase();if(!b)return null;
 const {db,como}=b;let cola=Promise.resolve();
 const serie=fn=>{const p=cola.then(fn);cola=p.catch(()=>{});return p;};
 const su=async q=>{await db.exec('reset role');return q();};
 await su(async()=>{
  for(const o of OBRAS)await db.query('insert into public.obras values($1,$2,$3)',[o.id,o.nombre,o.empresa_codigo]);
  for(const [u,x] of Object.entries(USUARIOS))await db.query('insert into public.app_usuarios(user_id,activo,full_access,puede_escribir,empresas_permitidas,obras_permitidas) values($1,true,$2,true,$3,$4)',[u,x.vip,x.empresas,x.obras]);
  for(const w of PERSONAS)await db.query('insert into public.trabajadores(id,obra_id,nombres,no_trab) values($1,$2,$3,$4)',[w.id,w.obra_id,w.nombres,w.no_trab]);
 });
 const hoy=(await db.query("select ((now() at time zone 'America/Mexico_City')::date)::text d")).rows[0].d;
 const cols=['trabajador_id','obra_id','categoria','subtipo','semana','fecha_doc','archivo','nombre_archivo','hash','cfdi_uuid','periodo_inicio','periodo_fin','mime_type'];
 return {nombre:'postgres',hoy,
  doc:x=>serie(()=>su(async()=>{const v={subtipo:x.categoria==='CFDI_NOMINA'?'CFDI TIMBRADO':x.categoria==='ACUSE_IMSS'?'ALTA':'RECIBO',mime_type:'application/pdf',...x};
   return (await db.query(`insert into public.documentos(${cols}) values(${cols.map((_,i)=>'$'+(i+1))}) returning id`,cols.map(k=>v[k]??null))).rows[0].id;})),
  archivo:x=>serie(()=>su(async()=>(await db.query(`insert into platinum_internal.archivo_recibo_periodo(obra_id,trabajador_id,ruta,huella,formato,uuid_fiscal,datos,contexto,documento_id,estado) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
   [x.obra_id,x.trabajador_id,x.ruta,x.huella,x.formato,x.uuid_fiscal||null,JSON.stringify(x.datos||{}),JSON.stringify(x.contexto||{}),x.documento_id||null,x.estado||'CONFLICTO'])).rows[0].id)),
  cierre:x=>serie(()=>su(()=>db.query(`insert into public.control_cierres_nomina(obra_id,semana,periodo,estado,snapshot) values($1,$2,'SEMANAL',$3,$4)`,
   [x.obra_id,x.semana,x.estado,JSON.stringify({desde:x.desde,hasta:x.hasta,items:x.items.map(t=>({trabajador_id:t}))})]))),
  ligar:(a,d)=>serie(()=>su(()=>db.query(`update platinum_internal.archivo_recibo_periodo set documento_id=$2,estado='ARCHIVADO' where id=$1`,[a,d]))),
  conteo:()=>serie(()=>su(async()=>({documentos:(await db.query('select count(*)::int n from public.documentos')).rows[0].n,archivo:(await db.query('select count(*)::int n from platinum_internal.archivo_recibo_periodo')).rows[0].n}))),
  conciliar:()=>serie(()=>su(async()=>(await db.query('select platinum_internal.expediente_documental_conciliar(true) r')).rows[0].r)),
  rpc:(d,u)=>serie(async()=>{await como(USUARIOS[u]?u:null);try{return (await db.query('select public.control_expediente_documental($1::jsonb) r',[JSON.stringify(d)])).rows[0].r;}finally{await db.exec('reset role');}})
 };
}

async function escenario(srv){
 const hoy=srv.hoy,m=srv.nombre;
 const ids={};
 // Cierres del centro A: S29 cancelado, S30 y S31 concluidos, S36 en curso.
 await srv.cierre({obra_id:A,semana:29,estado:'CANCELADO',desde:dia(hoy,-33),hasta:dia(hoy,-27),items:[W1]});
 await srv.cierre({obra_id:A,semana:30,estado:'AUTORIZADO',desde:dia(hoy,-26),hasta:dia(hoy,-20),items:[W1,W2]});
 await srv.cierre({obra_id:A,semana:31,estado:'AUTORIZADO',desde:dia(hoy,-19),hasta:dia(hoy,-13),items:[W1]});
 await srv.cierre({obra_id:A,semana:36,estado:'BORRADOR',desde:dia(hoy,-2),hasta:dia(hoy,4),items:[W1,W2]});
 // W1: S30 PDF y XML del mismo UUID (cada uno su categoría), un acuse, un XML de S31 leído pero sin registrar,
 // un documento cuyo original quedó ligado a W2 (revisión), uno en el centro B y uno de otra persona en B.
 const U30='a0000000-0000-4000-8000-000000000030';
 ids.pdf30=await srv.doc({trabajador_id:W1,obra_id:A,categoria:'RECIBO_NOMINA',semana:'S30',archivo:'w1/s30.pdf',nombre_archivo:'S30.pdf',hash:'h30p',periodo_inicio:dia(hoy,-26),periodo_fin:dia(hoy,-20)});
 ids.xml30=await srv.doc({trabajador_id:W1,obra_id:A,categoria:'CFDI_NOMINA',semana:'S30',archivo:'w1/s30.xml',nombre_archivo:'S30.xml',hash:'h30x',cfdi_uuid:U30,periodo_inicio:dia(hoy,-26),periodo_fin:dia(hoy,-20),mime_type:'application/xml'});
 await srv.archivo({obra_id:A,trabajador_id:W1,ruta:'w1/s30.pdf',huella:'h30p',formato:'PDF',uuid_fiscal:U30,documento_id:ids.pdf30,estado:'ARCHIVADO',contexto:{semana:'30'}});
 await srv.archivo({obra_id:A,trabajador_id:W1,ruta:'w1/s30.xml',huella:'h30x',formato:'XML',uuid_fiscal:U30,documento_id:ids.xml30,estado:'ARCHIVADO',contexto:{semana:'30'}});
 ids.acuse=await srv.doc({trabajador_id:W1,obra_id:A,categoria:'ACUSE_IMSS',subtipo:'ALTA',fecha_doc:'2025-01-06',archivo:'w1/alta.pdf',nombre_archivo:'ALTA.pdf',hash:'hac'});
 ids.pend31=await srv.archivo({obra_id:A,trabajador_id:W1,ruta:'w1/s31.xml',huella:'h31x',formato:'XML',datos:{nombre:'S31.xml',resultado:{estado:'VALIDO'}},contexto:{semana:'31',desde:dia(hoy,-19),hasta:dia(hoy,-13),anio:2026,periodicidad:'SEMANAL'}});
 ids.ajeno=await srv.doc({trabajador_id:W1,obra_id:A,categoria:'RECIBO_NOMINA',semana:'S99',archivo:'w1/s99.pdf',nombre_archivo:'S99.pdf',hash:'h99',periodo_inicio:dia(hoy,-5)});
 await srv.archivo({obra_id:A,trabajador_id:W2,ruta:'w1/s99.pdf',huella:'h99',formato:'PDF',documento_id:ids.ajeno,estado:'ARCHIVADO'});
 ids.enB=await srv.doc({trabajador_id:W1,obra_id:B,categoria:'RECIBO_NOMINA',semana:'S28',archivo:'w1/b28.pdf',nombre_archivo:'B28.pdf',hash:'hb28',periodo_inicio:dia(hoy,-40)});
 ids.deWB=await srv.doc({trabajador_id:WB,obra_id:B,categoria:'RECIBO_NOMINA',semana:'S30',archivo:'wb/s30.pdf',nombre_archivo:'WB30.pdf',hash:'hwb'});
 // W2: 115 semanas con PDF y XML = 230 documentos (más de dos páginas de 100).
 for(let s=1;s<=115;s++){const d=s===30?dia(hoy,-26):dia('2024-01-01',7*s);
  await srv.doc({trabajador_id:W2,obra_id:A,categoria:'RECIBO_NOMINA',semana:'S'+s,archivo:'w2/'+s+'.pdf',nombre_archivo:'R'+s+'.pdf',hash:'w2p'+s,periodo_inicio:d});
  await srv.doc({trabajador_id:W2,obra_id:A,categoria:'CFDI_NOMINA',semana:'S'+s,archivo:'w2/'+s+'.xml',nombre_archivo:'R'+s+'.xml',hash:'w2x'+s,periodo_inicio:d,cfdi_uuid:'b0000000-0000-4000-8000-'+String(s).padStart(12,'0'),mime_type:'application/xml'});}

 // Cliente: padrón ligero del centro A, sesión con acceso completo.
 let h=crear({trabajadores:PERSONAS.filter(w=>w.obra_id===A),obras:OBRAS,hoy});
 const montar=h=>{
  const {c}=h,st={hold:null,error:null,malformado:false,llamadas:[]};
  c.USER={id:U.admin,email:'qa@example.test'};
  c.cargar=h.cargar;h.cargar('32-legajos.js',['faltantesReciboDe','lunesDe','cierresSinRecibo','recibosPeriodoIndice']);
  h.cargar('16-control-pagos-folios.js',['verDoc']);
  c.sb.rpc=async(nombre,args)=>{
   if(nombre!=='control_expediente_documental')return {data:{encontrado:false}};
   const usuario=c.USER.id;st.llamadas.push({...args.p_datos,usuario});
   await st.hold?.(args.p_datos);
   if(st.error)return {error:{message:st.error}};
   try{const r=await srv.rpc(args.p_datos,usuario);return {data:st.malformado?{...r,cierres:null}:r};}
   catch(e){return {error:{message:e.message,code:e.code}};}
  };
  c.sb.storage={from:b=>({createSignedUrl:async(ruta,s)=>{st.firmado={b,ruta,s};return {data:{signedUrl:'https://ejemplo.invalid/'+ruta}};}})};
  c.window.open=()=>({});c.open=c.window.open;
  return st;
 };
 let st=montar(h);
 const {$,paso}=h;
 const espera=ms=>new Promise(r=>setTimeout(r,ms));
 const panel=()=>$('ficha-panel-cuerpo')?.textContent||'';
 const ir=clave=>$('ficha-personal').querySelector('.ficha-personal-nav').onclick({target:$('ficha-personal').querySelector('[data-ficha-seccion="'+clave+'"]')});
 const asentar=async()=>{for(let i=0;i<30;i++)await paso();};
 const expediente=async(id,hh=h)=>{await hh.c.openDetail(id,undefined,{seccion:'expediente'});await asentar();};
 const docsEnPanel=()=>[...($('fd-docs')?.querySelectorAll('[data-ficha-documento]')||[])].map(x=>x.dataset.fichaDocumento);
 const faltantes=()=>$('fd-docs')?.querySelector('[data-exp-faltantes]')?.dataset.expFaltantes;

 // 1) PDF, XML y acuse visibles; faltantes = periodos concluidos sin PDF (S31), no la semana en curso ni la cancelada.
 await expediente(W1);
 let txt=panel();
 ok(docsEnPanel().includes(ids.pdf30)&&docsEnPanel().includes(ids.xml30)&&docsEnPanel().includes(ids.acuse),m+': PDF, XML y acuse visibles en la ficha');
 ok(/Acuses IMSS \(1\)/.test(txt)&&/Recibos de nómina PDF \(2\)/.test(txt)&&/CFDI de nómina XML \(1\)/.test(txt),m+': conteos completos (PDF del centro B visible para quien lo ve): '+txt.match(/Recibos[^)]*\)/));
 ok(faltantes()==='1'&&/S31/.test($('fd-docs').querySelector('[data-exp-faltantes]').textContent)&&!/S36|S29/.test($('fd-docs').querySelector('[data-exp-faltantes]').textContent),m+': faltan sólo los periodos concluidos (S31)');
 ok($('fd-docs').querySelector(`[data-exp-pendiente="${ids.pend31}"]`)&&/no hace falta volver a subirlos/.test(txt),m+': original recibido sin registrar visible aparte, sin contar como recibo');
 // Botones al archivo por periodo: abren el centro, la fecha, el año y la periodicidad del original o del faltante.
 const abiertos=[];h.c.openCfdiImport=o=>abiertos.push(o);
 $('fd-docs').querySelector(`[data-exp-pendiente="${ids.pend31}"] [data-exp-abrir]`).onclick();
 $('fd-docs').querySelector('[data-exp-faltantes] [data-exp-abrir]').onclick();
 ok(abiertos.length===2&&abiertos[0].obra_id===A&&abiertos[0].fecha===dia(hoy,-19)&&abiertos[0].semana===31&&abiertos[0].anio===2026&&abiertos[0].periodicidad==='SEMANAL'&&abiertos[0].volver==='ficha'&&abiertos[0].trabajador_id===W1,m+': «Abrir periodo» lleva centro, fecha, año y periodicidad del original: '+JSON.stringify(abiertos[0]));
 ok(abiertos[1].obra_id===A&&abiertos[1].semana===31&&abiertos[1].fecha===dia(hoy,-19)&&abiertos[1].periodicidad==='SEMANAL'&&abiertos[1].volver==='ficha',m+': «Importar recibos» abre el primer periodo faltante');
 ok(![...$('fd-docs').querySelectorAll('[onclick]')].some(b=>/openCfdiImport/.test(b.getAttribute('onclick'))),m+': sin código con datos del servidor en atributos onclick');
 // 5) Otra ficha u otro centro: no se muestra y queda para revisión.
 ok(!docsEnPanel().includes(ids.ajeno)&&$('fd-docs').querySelector('[data-exp-revision="1"]'),m+': documento con original ligado a otra ficha oculto y en revisión');
 ok(!docsEnPanel().includes(ids.deWB),m+': documento de otra persona/centro ausente');
 // 6) PDF y XML del mismo UUID: uno por categoría, la semana cuenta una vez.
 ok(docsEnPanel().filter(x=>x===ids.pdf30||x===ids.xml30).length===2&&h.c.DOCSX.filter(d=>d.id===ids.pdf30).length===1,m+': PDF y XML del mismo UUID sin doble conteo');

 // 1/2) Confirmación: llega el PDF de S31 (evento en vivo) y la ficha abierta se actualiza sola; faltantes en cero.
 const antes=st.llamadas.length;
 ids.pdf31=await srv.doc({trabajador_id:W1,obra_id:A,categoria:'RECIBO_NOMINA',semana:'S31',archivo:'w1/s31.pdf',nombre_archivo:'S31.pdf',hash:'h31p',periodo_inicio:dia(hoy,-19),periodo_fin:dia(hoy,-13)});
 h.window.PLATINUM_DATOS.aplicar({table:'documentos',eventType:'INSERT',new:{id:ids.pdf31,trabajador_id:W1,obra_id:A,categoria:'RECIBO_NOMINA',semana:'S31',anulado:false},commit_timestamp:new Date().toISOString()});
 await espera(320);await asentar();
 ok(st.llamadas.length===antes+1&&docsEnPanel().includes(ids.pdf31)&&faltantes()==='0'&&/Completos/.test(panel()),m+': tras confirmar, la ficha abierta muestra el recibo y ya no marca faltantes');
 ok(/Recibos de nómina PDF \(3\)/.test(panel()),m+': conteo actualizado');
 // Registro del XML pendiente (archivo por periodo): sin nueva subida, la ficha recién abierta lo muestra y ya no está pendiente.
 h.c.closeModal();
 ids.xml31=await srv.doc({trabajador_id:W1,obra_id:A,categoria:'CFDI_NOMINA',semana:'S31',archivo:'w1/s31.xml',nombre_archivo:'S31.xml',hash:'h31x',cfdi_uuid:'a0000000-0000-4000-8000-000000000031',periodo_inicio:dia(hoy,-19),periodo_fin:dia(hoy,-13),mime_type:'application/xml'});
 await srv.ligar(ids.pend31,ids.xml31);
 h.window.PLATINUM_FICHA.documentosCambiaron([W1]);
 await expediente(W1);
 ok(docsEnPanel().includes(ids.xml31)&&!$('fd-docs').querySelector('[data-exp-pendiente]')&&/CFDI de nómina XML \(2\)/.test(panel()),m+': ficha abierta inmediatamente después de confirmar: XML visible y sin pendiente');
 // 2) Tras recargar (cliente nuevo, sin caché documental ni consultas en curso): lo mismo desde la fuente canónica.
 // (linkedom comparte `window` entre arneses: la recarga se emula con caché vacía y un cliente Supabase nuevo.)
 h.c.closeModal();h.c.DOCSX=[];h.c.sb={...h.c.sb};const antesRecarga=st.llamadas.length;
 await expediente(W1);
 ok(st.llamadas.length===antesRecarga+1&&[ids.pdf30,ids.xml30,ids.pdf31,ids.xml31,ids.acuse].every(x=>docsEnPanel().includes(x))&&faltantes()==='0',m+': tras recargar se ve lo mismo sin depender de la caché');
 ok(h.c.DOCSX.filter(d=>d.trabajador_id===W1).length===5&&!h.c.DOCSX.some(d=>d.id===ids.enB)&&docsEnPanel().includes(ids.enB),m+': la caché del centro sólo recibe lo confirmado de este centro (5); lo del centro B queda en la ficha');
 h.c.closeModal();

 // 3) Reintentos: varias consultas y avisos no duplican filas en la caché ni crean documentos u originales.
 const totalAntes=await srv.conteo();
 await expediente(W1);h.window.PLATINUM_FICHA.documentosCambiaron([W1]);h.window.PLATINUM_FICHA.documentosCambiaron([W1]);await espera(320);await asentar();
 await expediente(W1);
 const vistos=h.c.DOCSX.filter(d=>d.trabajador_id===W1).map(d=>d.id);
 ok(vistos.length===new Set(vistos).size&&docsEnPanel().length===new Set(docsEnPanel()).size,m+': sin duplicados en la caché ni en la lista tras reintentos');
 ok(JSON.stringify(await srv.conteo())===JSON.stringify(totalAntes),m+': consultar y reintentar no crea filas ni originales');

 // 4) Original sin vínculo con su documento canónico: pendiente → reparación → visible; segunda corrida sin cambios.
 ids.pdf32=await srv.doc({trabajador_id:W1,obra_id:A,categoria:'RECIBO_NOMINA',semana:'S32',archivo:'w1/s32.pdf',nombre_archivo:'S32.pdf',hash:'h32p',periodo_inicio:dia(hoy,-12)});
 ids.arch32=await srv.archivo({obra_id:A,trabajador_id:W1,ruta:'w1/s32.pdf',huella:'h32p',formato:'PDF',datos:{resultado:{estado:'VALIDO'}},contexto:{semana:'32'}});
 h.window.PLATINUM_FICHA.documentosCambiaron([W1]);await espera(320);await asentar();
 ok($('fd-docs').querySelector(`[data-exp-pendiente="${ids.arch32}"]`)&&docsEnPanel().filter(x=>x===ids.pdf32).length===1,m+': antes de reparar: documento visible una vez y su original como pendiente');
 const r1=await srv.conciliar(),r2=await srv.conciliar();
 ok(r1.reparados===1&&r2.reparados===0,m+': reparación idempotente ('+r1.reparados+' y luego '+r2.reparados+')');
 h.window.PLATINUM_FICHA.documentosCambiaron([W1]);await espera(320);await asentar();
 ok(docsEnPanel().filter(x=>x===ids.pdf32).length===1&&!$('fd-docs').querySelector('[data-exp-pendiente]'),m+': documento reparado visible una vez y sin pendiente');

 // 7) Más de una página: historial completo, conteos y tiempos.
 h.c.closeModal();
 const t0=performance.now();await expediente(W2);const primera=performance.now()-t0;
 ok(docsEnPanel().length===100&&/Recibos de nómina PDF \(115 · \d+ cargados\)/.test(panel())&&$('fd-docs').querySelector('[data-exp-mas]'),m+': primera página de 100 con conteo total');
 const t1=performance.now();
 for(let i=0;i<4&&$('fd-docs').querySelector('[data-exp-mas]');i++){$('fd-docs').querySelector('[data-exp-mas]').onclick();await asentar();}
 const resto=performance.now()-t1;
 const todos=docsEnPanel();
 ok(todos.length===230&&new Set(todos).size===230&&!$('fd-docs').querySelector('[data-exp-mas]'),m+': historial completo sin duplicados ('+todos.length+')');
 ok(/Recibos de nómina PDF \(115\)/.test(panel())&&/CFDI de nómina XML \(115\)/.test(panel()),m+': conteos completos al terminar');
 ok(faltantes()==='0',m+': W2 sin faltantes (S30 con recibo; S36 en curso)');
 ok(st.llamadas.filter(x=>x.trabajador_id===W2).every(x=>x.limite<=200),m+': cada consulta acotada');
 // Fallo al cargar la siguiente página: la lista se conserva y se ofrece reintentar.
 h.c.closeModal();await expediente(W2);st.error='Fallo de red simulado';$('fd-docs').querySelector('[data-exp-mas]').onclick();await asentar();
 ok(docsEnPanel().length===100&&/No se cargó la siguiente página/.test(panel())&&$('fd-docs').querySelector('[data-exp-mas]').textContent==='Reintentar',m+': fallo de página conserva la lista y ofrece reintentar');
 st.error=null;$('fd-docs').querySelector('[data-exp-mas]').onclick();await asentar();
 ok(docsEnPanel().length===200,m+': reintento de página recupera');

 // 8) Cambio de trabajador con respuesta tardía: no se pinta la ficha anterior.
 h.c.closeModal();
 let soltar;st.hold=d=>d.trabajador_id===W1?new Promise(r=>soltar=r):null;
 const abre=h.c.openDetail(W1,undefined,{seccion:'expediente',ids:[W1,W2]});await asentar();
 ok(/Consultando/.test(panel()),m+': mientras carga sólo «Consultando», nunca faltantes');
 st.hold=null;$('ficha-siguiente').onclick();await asentar();
 soltar();await abre;await asentar();
 ok(/DOS/.test($('ficha-personal-titulo').textContent)&&!docsEnPanel().includes(ids.pdf30)&&!/Recibos de nómina/.test(panel()),m+': la respuesta tardía de otra ficha se descarta (W2 queda en su resumen)');
 ir('expediente');await asentar();
 ok(docsEnPanel().length===100&&!docsEnPanel().includes(ids.pdf30),m+': el expediente mostrado es el de la ficha vigente');
 // Cambio de sesión/permisos con consulta en curso: se descarta; con permisos limitados no aparece el centro B.
 h.c.closeModal();
 st.hold=d=>d.trabajador_id===W1?new Promise(r=>soltar=r):null;
 const abre2=h.c.openDetail(W1,undefined,{seccion:'expediente'});await asentar();
 h.c.USER={id:U.limitado,email:'limitado@example.test'};st.hold=null;soltar();await abre2;await asentar();
 ok(!$('fd-docs'),m+': respuesta de la sesión anterior descartada al cambiar permisos');
 h.c.closeModal();await expediente(W1);
 ok(docsEnPanel().includes(ids.pdf30)&&!docsEnPanel().includes(ids.enB)&&/Recibos de nómina PDF \(3\)/.test(panel()),m+': con permisos limitados no aparece lo del centro B');
 h.c.closeModal();h.c.USER={id:U.ajeno,email:'ajeno@example.test'};await expediente(W1);
 ok(/Sin permiso/.test(panel())&&!/Faltan|Completos/.test(panel())&&$('ficha-panel-cuerpo').querySelector('button')?.textContent==='Reintentar',m+': sin permiso = error con reintento, nunca «faltan»');
 h.c.closeModal();h.c.USER={id:U.admin,email:'qa@example.test'};
 const extraño=await srv.rpc({obra_id:A,trabajador_id:WB},U.admin).then(()=>null,e=>e);
 ok(extraño&&/no pertenece/.test(extraño.message),m+': el servidor rechaza una persona de otro centro');

 // 9) Errores y recuperación.
 st.error='Servicio no disponible';await expediente(W1);
 ok(/Servicio no disponible/.test(panel())&&!/Faltan|Completos/.test(panel())&&!$('fd-docs'),m+': error de carga sin faltantes');
 st.error=null;$('ficha-panel-cuerpo').querySelector('button').onclick();await asentar();
 ok(faltantes()==='0'&&docsEnPanel().includes(ids.pdf31),m+': reintento recupera');
 st.malformado=true;h.c.closeModal();await expediente(W1);
 ok(/Respuesta incompleta/.test(panel())&&!$('fd-docs'),m+': respuesta incompleta = error, no faltantes');
 st.malformado=false;h.c.closeModal();await expediente(W1);
 st.error='Conexión interrumpida';h.window.PLATINUM_FICHA.documentosCambiaron([W1]);await espera(320);await asentar();
 ok(/Sin verificar/.test(panel())&&!faltantes()&&docsEnPanel().includes(ids.pdf30)&&$('fd-docs').querySelector('[data-exp-reintentar]'),m+': fallo al actualizar = «Sin verificar», conserva la lista y no calcula faltantes');
 st.error=null;$('fd-docs').querySelector('[data-exp-reintentar]').onclick();await asentar();
 ok(faltantes()==='0'&&!/Sin verificar/.test(panel()),m+': reintento de actualización recupera');

 // Actualización en curso: la lista sigue visible, sin faltantes ni «Cargar más»; al terminar conserva lo ya cargado.
 h.c.closeModal();await expediente(W2);
 for(let i=0;i<4&&$('fd-docs').querySelector('[data-exp-mas]');i++){$('fd-docs').querySelector('[data-exp-mas]').onclick();await asentar();}
 ok(docsEnPanel().length===230,m+': historial completo antes de actualizar');
 st.hold=d=>d.trabajador_id===W2?new Promise(r=>soltar=r):null;
 h.window.PLATINUM_FICHA.documentosCambiaron([W2]);await espera(320);await asentar();
 ok($('fd-docs').querySelector('[data-exp-actualizando]')&&!faltantes()&&docsEnPanel().length===230,m+': mientras se actualiza: «Actualizando…», sin faltantes y con la lista anterior');
 st.hold=null;soltar();await asentar();await asentar();
 ok(docsEnPanel().length===230&&new Set(docsEnPanel()).size===230&&faltantes()==='0'&&!$('fd-docs').querySelector('[data-exp-mas]'),m+': la actualización vuelve a traer todas las páginas ya cargadas');
 st.hold=null;
 // Con una página pendiente, «Cargar más» queda deshabilitado durante la actualización.
 h.c.closeModal();await expediente(W2);
 st.hold=d=>d.trabajador_id===W2?new Promise(r=>soltar=r):null;
 h.window.PLATINUM_FICHA.documentosCambiaron([W2]);await espera(320);await asentar();
 const masBoton=$('fd-docs').querySelector('[data-exp-mas]');
 ok(masBoton?.hasAttribute('disabled'),m+': «Cargar más» deshabilitado mientras se actualiza');
 st.hold=null;soltar();await asentar();await asentar();
 ok(docsEnPanel().length===200&&$('fd-docs').querySelector('[data-exp-mas]')&&!$('fd-docs').querySelector('[data-exp-mas]').hasAttribute('disabled'),m+': tras actualizar, «Cargar más» disponible otra vez');
 // Cambio de centro con consulta en curso: la respuesta se descarta.
 h.c.closeModal();
 st.hold=d=>d.trabajador_id===W1?new Promise(r=>soltar=r):null;
 const abre3=h.c.openDetail(W1,undefined,{seccion:'expediente'});await asentar();
 const obraA=h.c.OBRA;h.c.OBRA=OBRAS[1];st.hold=null;soltar();await abre3;await asentar();
 ok(!$('fd-docs')||!docsEnPanel().length,m+': cambio de centro con consulta en curso: no se pinta el expediente anterior');
 h.c.OBRA=obraA;h.c.closeModal();
 // Sólo lectura: al actualizar no reaparecen renombrar ni anular.
 h.estado.editar=false;await expediente(W1);
 h.window.PLATINUM_FICHA.documentosCambiaron([W1]);await espera(320);await asentar();
 ok(docsEnPanel().length>0&&!$('fd-docs').querySelector('[onclick^="anularDoc"],[onclick^="openRenombrarDoc"]')&&$('fd-docs').querySelector('[onclick^="verDoc"]'),m+': sólo lectura: «Ver» sí; renombrar y anular no, tampoco tras actualizar');
 h.estado.editar=true;h.c.closeModal();
 // Carga completa del centro: abrir la ficha no retira de la caché global filas que la consulta excluye.
 h.c.OBRA_CARGA_COMPLETA=true;h.c.DOCSX=h.c.DOCSX.filter(d=>d.id!==ids.ajeno).concat({id:ids.ajeno,trabajador_id:W1,obra_id:A,categoria:'RECIBO_NOMINA',semana:'S99',anulado:false});
 await expediente(W1);
 ok(h.c.DOCSX.some(d=>d.id===ids.ajeno)&&!docsEnPanel().includes(ids.ajeno),m+': con carga completa la ficha no altera lo que ven alertas y legajos');
 ok(!h.c.DOCSX.some(d=>'orden' in d||'semana_num' in d),m+': la caché global no recibe columnas propias de la consulta');
 h.c.OBRA_CARGA_COMPLETA=false;h.c.closeModal();await expediente(W1);
 // Un acuse recortado por la réplica del padrón ligero se sigue abriendo con su ruta completa.
 h.window.PLATINUM_DATOS.aplicar({table:'documentos',eventType:'UPDATE',new:{id:ids.acuse,trabajador_id:W1,obra_id:A,categoria:'ACUSE_IMSS',subtipo:'ALTA',fecha_doc:'2025-01-06',anulado:false},commit_timestamp:new Date().toISOString()});
 ok(!h.c.DOCSX.find(d=>d.id===ids.acuse)?.archivo,m+': (la réplica recorta el acuse en la caché global)');
 st.firmado=null;await h.c.verDoc(ids.acuse);
 ok(st.firmado?.ruta==='w1/alta.pdf',m+': «Ver» abre el acuse con la ruta de los metadatos completos');
 if(m==='memoria'){
  const base={obra_id:A,trabajador_id:W1,documentos:[],acuses:[],conteos:{recibos_pdf:0,cfdi_xml:0,acuses:0},semanas_recibo:[10],semanas_xml:[],pendientes_archivo:[],revision:[],centro_con_cierres:true};
  const C=(semana,desde,hasta,con_recibo,periodo='SEMANAL')=>({semana,desde,hasta,periodo,estado:'AUTORIZADO',concluido:true,con_recibo});
  const html=x=>{const d=h.document.createElement('div');d.innerHTML=h.c.fichaDocsHTML(PERSONAS[0],{...base,...x});return d;};
  let d=html({cierres:[C(10,'2025-03-03','2025-03-09',false),C(10,'2026-03-02','2026-03-08',true),C(10,'2027-03-01','2027-03-07',false)]});
  let b=d.querySelector('[data-exp-faltantes] [data-exp-abrir]');
  ok(d.querySelector('[data-exp-faltantes]').dataset.expFaltantes==='2'&&/S10 · 2025-03-03/.test(d.textContent)&&/S10 · 2027-03-01/.test(d.textContent),m+': faltantes por periodo: misma semana en dos años = dos faltantes con su fecha');
  ok(b.dataset.fecha==='2025-03-03'&&b.dataset.anio==='2025'&&b.dataset.semana==='10',m+': «Importar recibos» abre el primer periodo SIN recibo (no el de 2026 que sí tiene)');
  d=html({cierres:[C(12,'2026-12-16','2026-12-31',false,'QUINCENAL')]});b=d.querySelector('[data-exp-faltantes] [data-exp-abrir]');
  ok(b.dataset.periodicidad==='QUINCENAL'&&b.dataset.mes==='12'&&b.dataset.quincena==='2'&&b.dataset.anio==='2026',m+': quincenal: año, mes y quincena del periodo');
  d=html({cierres:[C(1,'2026-12-28','2027-01-03',false)]});b=d.querySelector('[data-exp-faltantes] [data-exp-abrir]');
  ok(b.dataset.anio==='2026'&&b.dataset.fecha==='2026-12-28',m+': semana que cruza de año: misma convención que abrir desde el cierre (año de «desde»)');
 }
 // Abrir un documento aunque la réplica en vivo del padrón ligero lo haya retirado de la caché global.
 h.window.PLATINUM_DATOS.aplicar({table:'documentos',eventType:'UPDATE',new:{id:ids.pdf30,trabajador_id:W1,obra_id:A,categoria:'RECIBO_NOMINA',anulado:false,nombre_archivo:'S30 RENOMBRADO.pdf'},commit_timestamp:new Date().toISOString()});
 ok(!h.c.DOCSX.some(d=>d.id===ids.pdf30),m+': (el padrón ligero retira de la caché global los comprobantes al recibir eventos)');
 await h.c.verDoc(ids.pdf30);
 ok(st.firmado?.b==='expedientes'&&st.firmado.ruta==='w1/s30.pdf',m+': «Ver» abre el original desde Storage con los metadatos de la ficha');
 h.c.closeModal();
 return {primera,resto};
}

/* Guardas globales: faltantes del centro sólo de periodos concluidos; el contador no afirma recibos faltantes sin la carga completa, ni el asistente. */
async function guardas(){
 const fs=require('node:fs'),vm=require('node:vm'),acorn=require('acorn');
 const tomar=(archivo,nombres)=>{const js=fs.readFileSync('frontend/modulos/'+archivo,'utf8');return acorn.parse(js,{ecmaVersion:'latest'}).body
  .filter(x=>x.type==='FunctionDeclaration'&&nombres.includes(x.id.name)||x.type==='VariableDeclaration'&&x.declarations.some(d=>nombres.includes(d.id.name))).map(x=>js.slice(x.start,x.end)).join('\n');};
 const badge={style:{display:'block'},textContent:'7'},llamadas=[];
 const g={console,today:()=>'2026-12-04',OBRA:{id:'A'},OBRA_DATOS_ID:'A',OBRA_CARGA_COMPLETA:false,WORKERS:[{id:'w',no_trab:1,fecha_alta:'2026-01-05',periodo_pago:'SEMANAL'}],
  // CIERRES con el resumen de control_cierres_resumen (sin fotografía) desde 2026-12-05.
  CIERRES:[{semana:35,estado:'AUTORIZADO',resumen:{hasta:'2026-11-29',trabajadores:['w'],numeros:[]}},{semana:36,estado:'BORRADOR',resumen:{hasta:'2026-12-06',trabajadores:['w'],numeros:[]}},
   {semana:34,estado:'CANCELADO',resumen:{hasta:'2026-11-22',trabajadores:['w'],numeros:[]}},{semana:33,estado:'AUTORIZADO',resumen:{hasta:'2026-11-15',trabajadores:['w'],numeros:[]}}],
  $:id=>id==='alert-badge'||id==='sb-alert-badge'?badge:null,computeAlertas:()=>{llamadas.push('alertas');return [{k:'RECIB',items:[1,2]},{k:'NUMDUP',items:[1]}];},fullName:w=>w.id,recSetGlobal:()=>new Set(['w|33']),
  conCentroCompleto:async accion=>{llamadas.push('centro');return g.cargaOk?accion():undefined;},cargaOk:false};
 vm.createContext(g);require('./soporte_periodo_propio.cjs')(g);
 vm.runInContext(tomar('32-legajos.js',['faltantesReciboDe','lunesDe','cierresSinRecibo','recibosPeriodoIndice'])+'\n'+tomar('30-contratistas-alertas.js',['updateAlertas','ALERTAS_PADRON'])+'\n'+tomar('02-asistente-extractores.js',['iaConCentroCompleto'])+
  '\nvar IA=(function(){'+tomar('02-asistente-extractores.js',['IA_CALCULOS'])+';return IA_CALCULOS;})();',g);
 const f=g.faltantesReciboDe(g.WORKERS[0],new Set(['w|33']));
 ok(JSON.stringify(f)==='[35]','Faltantes del centro: S35 concluida; ni la semana en curso (S36) ni la cancelada (S34): '+JSON.stringify(f));
 ok(JSON.stringify(g.faltantesReciboDe(g.WORKERS[0],new Set(),[{semana:40,estado:'AUTORIZADO',concluido:true},{semana:41,estado:'BORRADOR',concluido:false}]))==='[40]','Cierres de la consulta canónica: sólo concluidos');
 g.esReciboPdf=d=>d&&!d.anulado&&d.categoria==='RECIBO_NOMINA';g.normSem=x=>String(x||'').replace(/\D/g,'');
 g.CIERRES[0].resumen.desde='2026-11-23';
 g.DOCSX=[{trabajador_id:'w',categoria:'RECIBO_NOMINA',semana:'S99',periodo_inicio:'2026-11-23',periodo_fin:'2026-11-29'}];
 ok(JSON.stringify(g.faltantesReciboDe(g.WORKERS[0],new Set(['w|33'])))==='[33]','Alertas: el recibo con fechas del periodo S35 lo cubre aunque su etiqueta diga otra semana (misma regla que la ficha)');
 g.DOCSX=[{trabajador_id:'w',categoria:'RECIBO_NOMINA',semana:'S35',periodo_inicio:'2025-11-24',periodo_fin:'2025-11-30'}];
 ok(JSON.stringify(g.faltantesReciboDe(g.WORKERS[0],new Set(['w|33','w|35'])))==='[33,35]','Alertas: un recibo «S35» de otro año no cubre el periodo');
 delete g.DOCSX;delete g.CIERRES[0].resumen.desde;
 const nueva={id:'n',no_trab:9,fecha_alta:'2026-11-20',periodo_pago:'SEMANAL'};
 ok(JSON.stringify(g.faltantesReciboDe(nueva,new Set()))==='[]','Centro con cierres y persona en ninguno: nada exigible (misma regla que la ficha)');
 ok(JSON.stringify(g.faltantesReciboDe({...g.WORKERS[0],fecha_alta:null},new Set(['w|33'])))==='[35]','Sin fecha de alta pero en cierres: los faltantes no se ocultan');
 g.hoyMexico=()=>'2026-11-29';ok(JSON.stringify(g.faltantesReciboDe(g.WORKERS[0],new Set(['w|33'])))==='[]','Con fecha del centro 29/11 la S35 (hasta 29/11) aún no concluye');
 g.hoyMexico=()=>'2026-11-30';ok(JSON.stringify(g.faltantesReciboDe(g.WORKERS[0],new Set(['w|33'])))==='[35]','Con fecha del centro 30/11 la S35 ya concluyó');
 delete g.hoyMexico;delete g.today;
 // Con las funciones reales: hoyMexico() es la misma fecha única del módulo 00.
 vm.runInContext(tomar('00-configuracion-utilidades.js',['fechaMexico','today'])+'\n'+tomar('32-legajos.js',['hoyMexico']),g);
 ok(/^\d{4}-\d{2}-\d{2}$/.test(g.hoyMexico())&&g.hoyMexico()===new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'}),'Fecha del centro en horario de la Ciudad de México');
 g.hoyMexico=()=>'2026-12-04';
 g.updateAlertas();
 ok(badge.textContent==='1+'&&badge.style.display==='','Sin carga completa sólo cuenta lo que se ve en la lista (nunca recibos faltantes) y lo marca con «+»: '+badge.textContent);
 g.OBRA_CARGA_COMPLETA=true;g.updateAlertas();ok(llamadas.includes('alertas')&&badge.textContent==='3','Con carga completa cuenta todo');
 g.OBRA_CARGA_COMPLETA=false;llamadas.length=0;
 const r=await g.IA.recibos_faltantes.fn();
 ok(llamadas.includes('centro')&&r.error&&!r.detalle,'Asistente: sin fuentes completas pide la carga del centro y no inventa faltantes');
 g.cargaOk=true;g.OBRA_CARGA_COMPLETA=false;const r2=await g.IA.recibos_faltantes.fn();
 ok(r2.cuantos_con_faltantes===1&&r2.detalle[0].faltan_semanas.join()==='S35','Asistente: con la carga verificada calcula sobre periodos concluidos');
 const r3=await g.IA.pendientes_del_sistema.fn();ok(Array.isArray(r3),'Asistente: pendientes del sistema tras verificar el centro');
}

(async()=>{
 const t={};
 await guardas();
 t.memoria=await escenario(servidorMemoria());
 const pg=await servidorPostgres();
 if(pg)t.postgres=await escenario(pg);
 const ms=x=>x?`primera página ${x.primera.toFixed(0)} ms, 130 restantes ${x.resto.toFixed(0)} ms`:'';
 console.log(`PASS expediente en la ficha (E2E, datos ficticios): ${n} comprobaciones · servidor en memoria (${ms(t.memoria)})${pg?` · función SQL real en PostgreSQL local (${ms(t.postgres)})`:' · PostgreSQL local omitido (requiere la migración privada)'} · guardas de alertas/asistente, visibilidad y faltantes, confirmación y recarga, reintentos sin duplicados, reparación idempotente, otra ficha/centro, mismo UUID, 230 documentos en 3 páginas, permisos y respuestas tardías, errores sin «faltan».`);
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
