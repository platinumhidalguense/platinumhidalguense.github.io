// Regresiones de la revisión adversarial de Documentos de Drive (sólo lectura). Cada bloque reproduce un ataque confirmado por el
// revisor independiente y exige que ya NO ocurra. Datos ficticios; Drive simulado; PGlite con la migración real.
const path=require('node:path'),crypto=require('node:crypto');
const XLSX=require('xlsx-js-style'),JSZip=require('jszip'),{DOMParser}=require('linkedom');
const {O,W,RAIZ,h,crearBase,servicio,como,USUARIOS}=require('./soporte_drive_pg.cjs');
const {crearDriveSimulado,CARPETA,ATAJO}=require('./soporte_drive_simulado.cjs');
const F=path.join(__dirname,'..','supabase','functions','drive-lectura')+path.sep;
let n=0;const ok=(c,m)=>{if(!c)throw new Error('FALLA: '+m);n++;};
const el=(id,padre,ruta,prof,tipo='ARCHIVO',x={})=>({file_id:id,padre_arbol:padre,ruta,profundidad:prof,nombre:ruta.split('/').pop(),tipo,
 mime:tipo==='CARPETA'?CARPETA:'application/pdf',extension:tipo==='CARPETA'?null:'pdf',tamano:tipo==='CARPETA'?null:1000,version:1,padres:[padre],...x});
const campo=(c,v,x={})=>({campo:c,valor:v,metodo:'PDF_TEXTO',lector:'prueba',confianza:1,validacion:'VALIDADO',pagina:1,seccion:'s',fragmento:'f',...x});
const pdf=(...p)=>'%PDF-SIMULADO\n'+JSON.stringify(p.map(l=>l.map((t,i)=>[60,780-i*15,t])));
const getDocumentProxy=async b=>{const pg=JSON.parse(Buffer.from(b).toString('utf8').slice(14));
 return {numPages:pg.length,destroy:async()=>{},getPage:async i=>({getTextContent:async()=>({items:pg[i-1].map(([x,y,t])=>({str:t,transform:[1,0,0,10,x,y],width:t.length*5}))})})};};
const id=s=>(s+'_0123456789abcdefghij').slice(0,24);

async function sql(){
 const {db,con}=await crearBase();
 const q=async(s,p=[])=>(await db.query(s,p)).rows,uno=async(s,p=[])=>(await q(s,p))[0];
 const srv=(a,d)=>servicio(db,a,d);
 const rpc=async(uid,fn,args)=>{await como(db,uid);try{return (await db.query(`select public.${fn}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args)).rows[0].r;}finally{await como(db,undefined);}};
 await srv('VERIFICADA',{conexion:con,identidad:'lector@prueba-ficticia.iam.gserviceaccount.com',unidad_tipo:'MI_UNIDAD'});
 await srv('INVENTARIO_INICIO',{conexion:con,corrida:'r1',cursor:'c1'});
 await srv('INVENTARIO_PAGINA',{conexion:con,carpeta:RAIZ,token:null,elementos:[]});
 await srv('INVENTARIO_FIN',{conexion:con});
 // La cola entrega de uno en uno: toma hasta encontrar el archivo pedido.
 const tomarHasta=async fid=>{for(let i=0;i<60;i++){const t=await srv('TOMAR',{conexion:con,n:25});if(!t.filas.length)break;
  const f=t.filas.find(z=>z.file_id===fid);if(f)return {...f,lote:t.lote};}throw new Error('no tomado '+fid);};
 const mk=async(fid,sha,cat,campos=[],x={})=>{
  await srv('CAMBIOS',{conexion:con,cambios:[{file_id:fid,tipo:'EN_ARBOL',elemento:el(fid,RAIZ,x.ruta||fid.toLowerCase()+'.pdf',1,'ARCHIVO',{sha256:sha,version:x.version||1})}]});
  const f=await tomarHasta(fid);
  return srv('RESULTADO',{conexion:con,lote:f.lote,file_id:fid,version:f.version,sha256:sha,categoria:cat,campos});
 };
 const asoc=fid=>q(`select nivel,relacion,criterio,estado,trabajador_id from platinum_internal.drive_asociaciones where file_id=$1 order by created_at`,[fid]);
 const vig=async fid=>(await asoc(fid)).filter(x=>x.estado==='VIGENTE');

 // H1: pagos.semana es texto ('S5') en producción; el comprobante individual se empareja sin error.
 let r=await mk('INDIVIDUAL_0123456789ab',h('cd'),'COMPROBANTE_BANCARIO_INDIVIDUAL');
 ok(r.emparejamiento.resultado==='COMPROBANTE_INDIVIDUAL','H1 comprobante individual con semana de texto');
 r=await mk('GLOBALX_0123456789abcd',h('ab'),'COMPROBANTE_BANCARIO_GLOBAL');
 ok(r.emparejamiento.resultado==='COMPROBANTE_GLOBAL','H1 comprobante global con semana de texto');

 // M1: la huella apunta a una persona y el UUID a otra: ninguna queda VIGENTE; vínculo ambiguo como propuesta.
 const UX='CCCCCCCC-1111-2222-3333-444444444444';
 await q(`insert into public.documentos(id,trabajador_id,obra_id,categoria,hash) values ('40000000-0000-4000-8000-00000000e001',$1,$2,'RECIBO_NOMINA',$3)`,[W.w1,O.o1,h('e')]);
 await q(`insert into public.documentos(id,trabajador_id,obra_id,categoria,cfdi_uuid) values ('40000000-0000-4000-8000-00000000e002',$1,$2,'CFDI_NOMINA',$3)`,[W.w3,O.o2,UX]);
 await mk('CONFLICTO_0123456789ab',h('e'),'RECIBO_NOMINA_PDF',[campo('cfdi_uuid',UX)]);
 ok(!(await vig('CONFLICTO_0123456789ab')).some(x=>x.nivel==='TRABAJADOR'),'M1 sin vínculo VIGENTE a dos personas');
 ok((await q(`select 1 from platinum_internal.drive_propuestas where file_id='CONFLICTO_0123456789ab' and tipo='VINCULO_AMBIGUO'`)).length===1,'M1 propuesta de vínculo ambiguo');

 // M3: un SUA cuya huella coincide con un documento de una persona se vincula al centro, nunca a la persona.
 await q(`insert into public.documentos(id,trabajador_id,obra_id,categoria,hash) values ('40000000-0000-4000-8000-00000000e004',$1,$2,'OTRO',$3)`,[W.w2,O.o1,h('9')]);
 await mk('SUAPERSONA_0123456789',h('9'),'SUA_ARCHIVO',[campo('registro_patronal','Y1234567101')]);
 let a=await vig('SUAPERSONA_0123456789');
 ok(!a.some(x=>x.nivel==='TRABAJADOR')&&a.some(x=>x.nivel==='CENTRO'),'M3 documento patronal a nivel centro');

 // M4: un solo pago con origen GLOBAL sigue siendo comprobante global.
 await q(`insert into public.pagos(id,obra_id,trabajador_id,semana,importe,estado,hash,origen) values ('50000000-0000-4000-8000-0000000000e1',$1,$2,'S7',500,'EXITOSO',$3,'GLOBAL')`,[O.o1,W.w2,h('8')]);
 await mk('DISPERSION1_012345678',h('8'),'COMPROBANTE_BANCARIO_GLOBAL');
 a=await vig('DISPERSION1_012345678');
 ok(!a.some(x=>x.relacion==='COMPROBANTE_INDIVIDUAL')&&a.some(x=>x.relacion==='COMPROBANTE_GLOBAL'&&x.nivel==='CENTRO'),'M4 origen GLOBAL con un pago');

 // M5: el mismo UUID nuevo en XML, PDF y copia: una sola propuesta de alta.
 const UN='DDDDDDDD-1111-2222-3333-444444444444',ids=[campo('cfdi_uuid',UN),campo('curp','PUAA800101MDFXXX01')];
 await mk('XMLNUEVO_0123456789ab',h('0a'),'CFDI_NOMINA_XML',ids);
 await mk('PDFNUEVO_0123456789ab',h('0b'),'RECIBO_NOMINA_PDF',ids);
 await mk('PDFCOPIA_0123456789ab',h('0b'),'RECIBO_NOMINA_PDF',ids);
 ok((await q(`select 1 from platinum_internal.drive_propuestas where tipo='ALTA_DOCUMENTO' and valor_drive->>'cfdi_uuid'=$1`,[UN])).length===1,'M5 una propuesta de alta por UUID');

 // A7 (SQL): un documento que menciona dos personas no se vincula VIGENTE a ninguna.
 await mk('DOSCURP_0123456789abc',h('0c'),'CONTRATO_LABORAL',[campo('curp[1]','PUAA800101MDFXXX01'),campo('curp[2]','PUDB810202HDFXXX02')]);
 a=await asoc('DOSCURP_0123456789abc');
 ok(!a.some(x=>x.estado==='VIGENTE'&&x.nivel==='TRABAJADOR')&&a.some(x=>x.estado==='PROPUESTA'),'A7 varias personas: propuesta, no vínculo');

 // M6: el vínculo MANUAL se cierra cuando el contenido del archivo cambia.
 const AMB='AMBIGUO_0123456789abc';
 await mk(AMB,h('a1'),'CONTRATO_LABORAL',[campo('curp','PUCD850505HDFXXX05')]);
 const p=await uno(`select id from platinum_internal.drive_asociaciones where file_id=$1 and estado='PROPUESTA'`,[AMB]);
 ok((await rpc(USUARIOS.contador,'drive_operar',[con,'ELEGIR_CANDIDATO',JSON.stringify({asociacion:p.id,trabajador_id:W.w5b})])).ok,'M6 elección manual');
 await srv('CAMBIOS',{conexion:con,cambios:[{file_id:AMB,tipo:'EN_ARBOL',elemento:el(AMB,RAIZ,'ambiguo.pdf',1,'ARCHIVO',{sha256:h('a2'),version:5})}]});
 const fa=await tomarHasta(AMB);
 await srv('RESULTADO',{conexion:con,lote:fa.lote,file_id:AMB,version:5,sha256:h('a2'),categoria:'CONTRATO_LABORAL',campos:[campo('curp','PUAA800101MDFXXX01')]});
 a=await vig(AMB);
 ok(!a.some(x=>x.criterio==='MANUAL')&&a.some(x=>x.trabajador_id===W.w1),'M6 manual cerrado con el contenido nuevo');

 // S1: un intento no permitido queda en la bitácora (no se descarta el lote) y se cuenta como anomalía.
 await srv('LLAMADAS',{conexion:con,corrida:'x',llamadas:[{operacion:'files.list',metodo:'GET',estado:200,ms:1},{operacion:'files.update',metodo:'PATCH',estado:200,ms:1}]});
 ok((await uno(`select count(*)::int n from platinum_internal.drive_llamadas`)).n===2,'S1 bitácora completa');
 ok((await rpc(USUARIOS.vip,'drive_panel',[con])).conexiones[0].escrituras_24h===1,'S1 escritura visible en el panel');

 // R1: la cola entrega un archivo por toma; uno que tumba la lectura no arrastra a otros.
 await q(`update platinum_internal.drive_cola set estado='HECHO' where estado in ('PENDIENTE','TOMADO')`);
 for(const k of ['1','2','3'])await srv('CAMBIOS',{conexion:con,cambios:[{file_id:'VENENO'+k+'_0123456789ab',tipo:'EN_ARBOL',elemento:el('VENENO'+k+'_0123456789ab',RAIZ,'veneno'+k+'.pdf',1,'ARCHIVO',{sha256:h('b'+k)})}]});
 for(let i=0;i<5;i++){
  const t=await srv('TOMAR',{conexion:con,n:3});ok(t.filas.length===1&&t.filas[0].file_id.startsWith('VENENO1'),'R1 una fila por toma');
  // La lectura «muere» sin informar: vence el plazo, cuenta un intento y el mismo archivo vuelve primero.
  await q(`update platinum_internal.drive_cola set tomado_hasta=now()-interval '1 second' where lote=$1`,[t.lote]);
  await srv('CONCILIAR',{conexion:con});
  await q(`update platinum_internal.drive_cola set proximo_intento=now()-interval '1 hour' where file_id like 'VENENO1%' and estado='PENDIENTE'`);
 }
 await srv('CONCILIAR',{conexion:con});
 const v=await q(`select file_id,estado from platinum_internal.drive_cola where file_id like 'VENENO%' order by file_id`);
 ok(v.filter(x=>x.estado==='ERROR').length===1&&v[0].estado==='ERROR','R1 sólo el archivo problemático queda en ERROR');

 // R2: revocado y vuelto a ver con la misma versión ya leída: conserva la lectura, sin «en cola» huérfano.
 const RV='REVOCADO_0123456789ab';
 await mk(RV,h('c1'),'CONTRATO_LABORAL',[]);
 await srv('CAMBIOS',{conexion:con,cambios:[{file_id:RV,tipo:'SIN_ACCESO'}]});
 await srv('CAMBIOS',{conexion:con,cambios:[{file_id:RV,tipo:'EN_ARBOL',elemento:el(RV,RAIZ,'revocado.pdf',1,'ARCHIVO',{sha256:h('c1'),version:1})}]});
 await srv('CONCILIAR',{conexion:con});
 const ev=await uno(`select lectura,situacion from platinum_internal.drive_elementos where file_id=$1`,[RV]);
 ok(ev.situacion==='VIGENTE'&&ev.lectura==='LEIDO','R2 restaurado conserva la lectura');

 // A5 (SQL): el alcance de un acceso directo se decide con el inventario; cambia cuando el destino entra o sale.
 const DEST='DESTINOTARDE_0123456789';
 await srv('CAMBIOS',{conexion:con,cambios:[{file_id:'ATAJOTARDE_0123456789a',tipo:'EN_ARBOL',elemento:el('ATAJOTARDE_0123456789a',RAIZ,'atajo tarde',1,'ACCESO_DIRECTO',{mime:ATAJO,acceso_directo_destino:DEST,acceso_directo_en_arbol:true})}]});
 const lec=async()=>(await uno(`select lectura,acceso_directo_en_arbol en from platinum_internal.drive_elementos where file_id='ATAJOTARDE_0123456789a'`));
 ok((await lec()).lectura==='FUERA_DE_ALCANCE'&&(await lec()).en===false,'A5 destino aún no inventariado: fuera de alcance (no se confía en el conector)');
 await srv('CAMBIOS',{conexion:con,cambios:[{file_id:DEST,tipo:'EN_ARBOL',elemento:el(DEST,RAIZ,'destino.pdf',1,'ARCHIVO',{sha256:h('c5')})}]});
 ok((await lec()).lectura==='NO_REQUIERE'&&(await lec()).en===true,'A5 destino inventariado después: el atajo pasa a referencia interna');
 await srv('CAMBIOS',{conexion:con,cambios:[{file_id:DEST,tipo:'FUERA_DE_ARBOL'}]});
 await srv('CONCILIAR',{conexion:con});
 ok((await lec()).lectura==='FUERA_DE_ALCANCE','A5 destino fuera del árbol: el atajo vuelve a quedar fuera de alcance');

 // P1/P2/P3: usuario restringido al centro UNO.
 await srv('CAMBIOS',{conexion:con,cambios:[{file_id:'ATAJOEXT_0123456789ab',tipo:'EN_ARBOL',elemento:el('ATAJOEXT_0123456789ab',RAIZ,'atajo',1,'ACCESO_DIRECTO',{mime:ATAJO,acceso_directo_destino:'EXTERNOSECRETO_01234567'})}]});
 const det=await rpc(USUARIOS.restringido,'drive_elemento_detalle',[con,'ATAJOEXT_0123456789ab']);
 ok(det.elemento.padre_arbol===undefined&&det.elemento.padres===undefined&&det.elemento.acceso_directo_destino===undefined&&det.elemento.unidad_id===undefined,'P1 detalle sin identificadores de Drive');
 const a0=(await uno(`select count(*)::int n from platinum_internal.drive_auditoria where accion='CONSULTA_LISTA'`)).n;
 const lst=await rpc(USUARIOS.restringido,'drive_elementos_listar',[con,JSON.stringify({texto:'atajo'}),50,null]);
 const au=await q(`select detalle from platinum_internal.drive_auditoria where accion='CONSULTA_LISTA' order by id desc limit 1`);
 ok(lst.filas.length>0&&au.length&&(await uno(`select count(*)::int n from platinum_internal.drive_auditoria where accion='CONSULTA_LISTA'`)).n===a0+1,'P2 consulta de lista auditada');
 await mk('INEDECARLA_0123456789',h('d1'),'IDENTIFICACION_PERSONAL',[campo('curp','PUTC820303MDFXXX03',{validacion:'DISCREPANCIA'})],{ruta:'CENTRO DOS/INE CARLA.pdf'});
 let visto=true;try{await rpc(USUARIOS.restringido,'drive_elemento_detalle',[con,'INEDECARLA_0123456789']);}catch{visto=false;}
 ok(!visto,'P3 documento personal sin vincular no visible para un centro');
 ok(visto===false&&(await rpc(USUARIOS.vip,'drive_elemento_detalle',[con,'INEDECARLA_0123456789'])).elemento,'P3 VIP sí lo ve');

 // Revisión por dimensiones (sql-permisos-02/03): elegir la ficha no rompe el contexto de razón social ni admite una segunda persona.
 const UE='EEEEEEEE-1111-2222-3333-444444444444',CTX='CTXRAZON_0123456789ab';
 await q(`insert into public.documentos(trabajador_id,obra_id,categoria,hash,cfdi_uuid) values ($1,$2,'CFDI_NOMINA',$4,$5),($3,$6,'CFDI_NOMINA',$4,$5)`,[W.w1,O.o1,W.w3,h('9a'),UE,O.o2]);
 await mk(CTX,h('9a'),'CFDI_NOMINA_XML',[campo('cfdi_uuid',UE)]);
 const ctx=async()=>uno(`select ctx_obra,ctx_empresa from platinum_internal.drive_elementos where file_id=$1`,[CTX]);
 ok((await ctx()).ctx_obra===null&&(await ctx()).ctx_empresa==='PLATINUM','02 mismo archivo en dos centros: contexto de razón social');
 const pr=await uno(`select id from platinum_internal.drive_asociaciones where file_id=$1 and estado='PROPUESTA' and nivel='TRABAJADOR' limit 1`,[CTX]);
 ok((await rpc(USUARIOS.contador,'drive_operar',[con,'ELEGIR_CANDIDATO',JSON.stringify({asociacion:pr.id,trabajador_id:W.w1})])).ok,'02 elección de ficha');
 ok((await ctx()).ctx_obra===null&&(await ctx()).ctx_empresa==='PLATINUM','02 tras elegir, el contexto sigue la regla de los vínculos vigentes');
 let negado=false;try{await rpc(USUARIOS.restringido,'drive_elemento_detalle',[con,CTX]);}catch{negado=true;}
 ok(negado,'02 un usuario de un centro sigue sin ver un archivo de razón social');
 ok((await q(`select 1 from platinum_internal.drive_asociaciones where file_id=$1 and estado='PROPUESTA' and nivel='TRABAJADOR'`,[CTX])).length===0,'03 las demás propuestas de persona quedan resueltas');
 const otra=(await uno(`select platinum_internal.drive_asociar($1,$2,$3,'TRABAJADOR','MISMO_CFDI','UUID',0.5,'PROPUESTA',null,null,'PLATINUM',null,null,null,null,null,null,$4::jsonb,null) id`,
  [con,CTX,h('9a'),JSON.stringify([W.w1,W.w3])])).id;
 let msg=null;try{await rpc(USUARIOS.contador,'drive_operar',[con,'ELEGIR_CANDIDATO',JSON.stringify({asociacion:otra,trabajador_id:W.w3})]);}catch(e){msg=e.message;}
 ok(/Ya se eligió otra ficha/.test(msg||''),'03 no se elige una segunda persona para el mismo contenido');
 ok((await q(`select 1 from platinum_internal.drive_asociaciones where file_id=$1 and estado='VIGENTE' and criterio='MANUAL'`,[CTX])).length===1,'03 una sola ficha elegida');

 // sql-permisos-05: el detalle exige poder ver la conexión, como la lista y el panel.
 const U2='10000000-0000-4000-8000-0000000000f2';
 await q(`insert into public.app_usuarios(user_id,activo,rol,full_access,puede_escribir,solo_contratos,empresas_permitidas,obras_permitidas) values ($1,true,'CONSULTA',false,false,false,'{PLATINUM}',$2::uuid[])`,[U2,[O.o2]]);
 await q(`insert into public.documentos(trabajador_id,obra_id,categoria,hash) values ($1,$2,'CONTRATO',$3)`,[W.w3,O.o2,h('9c')]);
 await mk('DECARLA_0123456789abc',h('9c'),'CONTRATO_LABORAL');
 ok((await uno(`select ctx_obra from platinum_internal.drive_elementos where file_id='DECARLA_0123456789abc'`)).ctx_obra===O.o2,'05 archivo ligado a una ficha de otro centro');
 negado=false;try{await rpc(U2,'drive_elemento_detalle',[con,'DECARLA_0123456789abc']);}catch{negado=true;}
 let lista=null;try{lista=await rpc(U2,'drive_elementos_listar',[con,'{}',50,null]);}catch{lista='negada';}
 ok(negado&&lista==='negada','05 sin acceso a la conexión: ni detalle ni lista');

 // sql-permisos-06: en un vínculo ambiguo, un usuario de un centro no recibe fichas ni huellas de otros centros.
 const UF='FFFFFFFF-1111-2222-3333-444444444444',AO='AMBO1_0123456789abcde';
 await q(`insert into public.documentos(trabajador_id,obra_id,categoria,hash) values ($1,$3,'RECIBO_NOMINA',$4),($2,$3,'RECIBO_NOMINA',$4)`,[W.w1,W.w2,O.o1,h('9d')]);
 await q(`insert into public.documentos(trabajador_id,obra_id,categoria,cfdi_uuid) values ($1,$2,'CFDI_NOMINA',$5),($3,$4,'CFDI_NOMINA',$5)`,[W.w1,O.o1,W.w3,O.o2,UF]);
 await mk(AO,h('9d'),'RECIBO_NOMINA_PDF',[campo('cfdi_uuid',UF)]);
 const dv=await rpc(USUARIOS.vip,'drive_elemento_detalle',[con,AO]);
 const dr=await rpc(USUARIOS.restringido,'drive_elemento_detalle',[con,AO]);
 const ambV=(dv.propuestas||[]).filter(x=>x.tipo==='VINCULO_AMBIGUO'),ambR=(dr.propuestas||[]).filter(x=>x.tipo==='VINCULO_AMBIGUO');
 ok(ambV.length>0&&JSON.stringify(ambV).includes(W.w3),'06 el administrador ve todas las fichas candidatas');
 ok(ambR.length===ambV.length&&!JSON.stringify(ambR).includes(W.w3)&&!ambR.some(x=>x.valor_drive&&typeof x.valor_drive==='object'&&('huella_documento' in x.valor_drive||'huella_pago' in x.valor_drive)),'06 el usuario de un centro no ve fichas ni huellas ajenas');

 // Releer la misma versión: lo extraído antes deja de estar vigente y las propuestas que ya no se sostienen quedan obsoletas.
 {
  const RL='RELEIDO_0123456789abc',SR=h('d7');
  await mk(RL,SR,'CONTRATO_LABORAL',[campo('curp','PUCD850505HDFXXX05')]);
  const pr0=await q(`select tipo,estado from platinum_internal.drive_propuestas where file_id=$1 and estado='PENDIENTE'`,[RL]);
  ok(pr0.length>0,'relectura: la primera lectura deja una propuesta');
  await rpc(USUARIOS.vip,'drive_operar',[con,'REINTENTAR',JSON.stringify({file_id:RL})]);
  const f=await tomarHasta(RL);
  await srv('RESULTADO',{conexion:con,lote:f.lote,file_id:RL,version:f.version,sha256:SR,categoria:'CONTRATO_LABORAL',campos:[campo('rfc','PUCD850505AB1')]});
  const ex=await q(`select campo,vigente from platinum_internal.drive_extracciones where file_id=$1`,[RL]);
  ok(ex.some(x=>x.campo==='curp'&&!x.vigente)&&ex.some(x=>x.campo==='rfc'&&x.vigente),'relectura: la CURP anterior ya no está vigente; el dato nuevo sí');
  ok((await q(`select 1 from platinum_internal.drive_propuestas where file_id=$1 and estado='PENDIENTE' and tipo=any($2)`,[RL,pr0.map(x=>x.tipo)])).length===0
   &&(await q(`select 1 from platinum_internal.drive_propuestas where file_id=$1 and estado='OBSOLETA'`,[RL])).length>0,'relectura: la propuesta que ya no se sostiene queda obsoleta');
 }
 // Un ERROR tardío del mismo lote no reabre una lectura ya confirmada.
 {
  const TD='TARDIO_0123456789abcd';
  await srv('CAMBIOS',{conexion:con,cambios:[{file_id:TD,tipo:'EN_ARBOL',elemento:el(TD,RAIZ,'tardio.pdf',1,'ARCHIVO',{sha256:h('e1')})}]});
  const f=await tomarHasta(TD);
  await srv('RESULTADO',{conexion:con,lote:f.lote,file_id:TD,version:f.version,sha256:h('e1'),categoria:'ADMIN_OBRA_OTRO',campos:[]});
  const r=await srv('ERROR',{conexion:con,lote:f.lote,file_id:TD,version:f.version,error:'Respuesta perdida',definitivo:false});
  const c=await uno(`select q.estado,q.intentos,k.lectura from platinum_internal.drive_cola q join platinum_internal.drive_elementos k using(conexion_id,file_id) where q.file_id=$1`,[TD]);
  ok(r.ok===false&&c.estado==='HECHO'&&c.intentos===0&&c.lectura==='LEIDO','ERROR tardío ignorado: la lectura confirmada sigue hecha');
 }
 // Cerrar el inventario es idempotente: sin bitácora repetida ni resumen anidado en cada pasada.
 {
  const a0=(await uno(`select count(*)::int n from platinum_internal.drive_auditoria where accion='INVENTARIO_FIN'`)).n;
  for(let i=0;i<5;i++)await srv('INVENTARIO_FIN',{conexion:con});
  const inv=(await uno('select inventario from platinum_internal.drive_conexiones')).inventario;
  ok((await uno(`select count(*)::int n from platinum_internal.drive_auditoria where accion='INVENTARIO_FIN'`)).n===a0,'INVENTARIO_FIN repetido sin bitácora nueva');
  ok(inv.ultima&&!('ultima' in inv.ultima),'INVENTARIO_FIN sin anidar el resumen anterior');
 }

 // Pausa: no se autoriza una sincronización mientras la conexión está en pausa (código 55000).
 await rpc(USUARIOS.vip,'drive_operar',[con,'PAUSAR','{}']);
 let cod=null;try{await rpc(USUARIOS.vip,'drive_operar',[con,'AUTORIZAR_SINCRONIZACION','{}']);}catch(e){cod=e.code;}
 ok(cod==='55000','pausa: sincronizar rechazado con 55000');
 await rpc(USUARIOS.vip,'drive_operar',[con,'REANUDAR','{}']);
 await db.close();
}

async function conector(){
 const {crearClienteDrive}=await import(F+'drive-api.js'),{crearSincronizador}=await import(F+'sincronizador.js');
 const {crearClasificador}=await import(F+'clasificador.js'),{crearLectoresContenido}=await import(F+'lectores-contenido.js'),{lector,contexto}=await import(F+'lectores.generado.js');
 const lectores=crearLectoresContenido({getDocumentProxy,XLSX,JSZip,contexto});
 const clasificador=crearClasificador({lector,contexto,DOMParser,...lectores});
 const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const cred={client_email:'lector@prueba-ficticia.iam.gserviceaccount.com',private_key:privateKey};
 async function escenario(fn){
  const {db,con}=await crearBase();
  const d=crearDriveSimulado({llavePublica:publicKey});
  const q=async(s,p=[])=>(await db.query(s,p)).rows,uno=async(s,p=[])=>(await q(s,p))[0];
  const srv=(a,x)=>servicio(db,a,x);
  const correr=async(o={})=>{const s=crearSincronizador({drive:crearClienteDrive({fetch:d.fetch,credenciales:cred,esperar:async()=>{}}),servicio:o.servicio||srv,clasificador,
   presupuestoMs:o.presupuesto??600000,tamPagina:o.pagina??50,tamCambios:50,lote:1,reloj:o.reloj,direccionAvisos:o.avisos||null,nuevoId:()=>crypto.randomUUID()});
   try{return await s.correr(con,o);}catch(e){return {error:e};}};
  d.agregar({id:RAIZ,name:'RAIZ',parents:['MIUNIDAD_0123456789abcde'],mimeType:CARPETA});d.compartir(RAIZ);
  try{const antes=d.violaciones.length;await fn({db,con,d,q,uno,srv,correr});ok(d.violaciones.length===antes,'ninguna operación de escritura en Drive');}finally{await db.close();}
 }

 // A1: una carpeta sale del árbol con el aviso perdido: lo nuevo dentro no se lee.
 await escenario(async({d,correr,uno})=>{
  const SUB=d.agregar({id:id('SUBCARPETA'),name:'SUB',parents:[RAIZ],mimeType:CARPETA}).id;
  d.agregar({id:id('ARCH1'),name:'a.pdf',parents:[SUB],mimeType:'application/pdf',contenido:pdf(['Documento ficticio con texto suficiente para la capa de texto 1'])});
  const OTRA=d.agregar({id:id('OTRACARPETA'),name:'Ajena',parents:['MIUNIDAD_0123456789abcde'],mimeType:CARPETA}).id;d.compartir(OTRA);
  await correr({verificarSiempre:true});await correr();
  d.mover(SUB,OTRA,{silencioso:true});
  const NUEVO=d.agregar({id:id('NUEVOFUERA'),name:'ajeno.pdf',parents:[SUB],mimeType:'application/pdf',contenido:pdf(['CONTENIDO AJENO QUE NO DEBE LEERSE'])}).id;
  await correr();
  ok(d.llamadas('files.get.media',NUEVO).length===0&&!(await uno(`select 1 x from platinum_internal.drive_elementos where file_id=$1`,[NUEVO])),'A1 carpeta movida fuera: no se lee ni se guarda');
  ok(d.llamadas('files.get',OTRA).length===0,'A1 la carpeta ajena nunca se consulta');
 });

 // A2: una subcarpeta revocada a mitad del inventario no detiene la conexión.
 await escenario(async({d,correr,uno,srv})=>{
  const B=d.agregar({id:id('CARPETAB'),name:'B',parents:[RAIZ],mimeType:CARPETA}).id;
  for(let i=0;i<30;i++)d.agregar({id:id('BB'+i),name:'b'+i+'.pdf',parents:[B],mimeType:'application/pdf',contenido:pdf(['Documento ficticio de la carpeta B con texto suficiente '+i])});
  d.agregar({id:id('RAIZA'),name:'r.pdf',parents:[RAIZ],mimeType:'application/pdf',contenido:pdf(['Documento ficticio de la raiz con texto suficiente'])});
  // La primera pasada se queda sin tiempo con B a medio enumerar (pendiente en la frontera).
  let t=0,pags=0;const reloj=()=>t;
  await correr({verificarSiempre:true,pagina:5,presupuesto:60000,reloj,servicio:async(a,x)=>{const r=await srv(a,x);if(a==='INVENTARIO_PAGINA'&&++pags===2)t=55000;return r;}});
  ok((await uno('select inventario from platinum_internal.drive_conexiones')).inventario?.pendientes?.some(p=>p.carpeta===B),'A2 subcarpeta pendiente en la frontera');
  d.revocar(B);
  for(let i=0;i<3;i++)await correr({pagina:5});
  const c=await uno('select estado from platinum_internal.drive_conexiones');
  ok(c.estado==='SINCRONIZADA','A2 subcarpeta revocada: la conexión sigue sincronizada');
  ok((await uno(`select lectura from platinum_internal.drive_elementos where file_id=$1`,[id('RAIZA')])).lectura==='LEIDO','A2 la raíz se sigue leyendo');
 });

 // A3: changes.list rechaza el cursor: se reinicia el cursor y la cola se sigue leyendo.
 await escenario(async({d,correr,uno,q})=>{
  await correr({verificarSiempre:true});
  const E=d.agregar({id:id('ENCOLADO'),name:'e.pdf',parents:[RAIZ],mimeType:'application/pdf',contenido:pdf(['Documento ficticio encolado con texto suficiente para la capa'])}).id;
  d.fallar({operacion:'files.get.media',id:E,estado:503,veces:5});
  await correr();
  d.fallar({operacion:'changes.list',estado:400,razon:'invalid',veces:1});
  await q(`update platinum_internal.drive_cola set proximo_intento=now() where file_id=$1`,[E]);
  await correr();
  ok((await uno(`select estado from platinum_internal.drive_cola where file_id=$1`,[E])).estado==='HECHO','A3 la cola avanza pese al error de cambios');
  ok((await q(`select 1 from platinum_internal.drive_auditoria where accion='CURSOR_REINICIADO'`)).length===1,'A3 cursor reiniciado y auditado');
  d.fallar({operacion:'changes.list',estado:500,veces:99});
  const N=d.agregar({id:id('NUEVOTRAS'),name:'n.pdf',parents:[RAIZ],mimeType:'application/pdf',contenido:pdf(['Documento ficticio nuevo con texto suficiente'])}).id;
  await correr();
  ok((await q(`select 1 from platinum_internal.drive_auditoria where accion='CAMBIOS_NO_DISPONIBLES'`)).length>=1,'A3 cambios no disponibles auditados sin detener la pasada');
  ok(!!N,'A3 escenario completo');
 });

 // A4: carpeta a la papelera y restaurada: sus archivos ya leídos no quedan «en cola».
 await escenario(async({d,correr,q})=>{
  const C=d.agregar({id:id('CARPETAC'),name:'C',parents:[RAIZ],mimeType:CARPETA}).id;
  const X=d.agregar({id:id('ARCHX'),name:'x.pdf',parents:[C],mimeType:'application/pdf',contenido:pdf(['Documento ficticio con texto suficiente para la capa de texto'])}).id;
  await correr({verificarSiempre:true});await correr();
  d.papelera(C);await correr();
  d.modificar(C,{trashed:false},{mismoContenido:true});
  for(let i=0;i<3;i++)await correr();
  const e=(await q(`select situacion,lectura from platinum_internal.drive_elementos where file_id=$1`,[X]))[0];
  ok(e.situacion==='VIGENTE'&&e.lectura==='LEIDO','A4 restaurada conserva lecturas');
 });

 // A5: accesos directos: el destino nunca se consulta en Drive; dentro del árbol queda como referencia interna.
 await escenario(async({d,correr,uno})=>{
  const EXT=d.agregar({id:id('EXTERNA'),name:'Externa',parents:['MIUNIDAD_0123456789abcde'],mimeType:CARPETA}).id;
  const SEC=d.agregar({id:id('SECRETO'),name:'secreto.pdf',parents:[EXT],mimeType:'application/pdf',contenido:pdf(['x'])}).id;d.compartir(EXT);
  const INT=d.agregar({id:id('INTERNO'),name:'interno.pdf',parents:[RAIZ],mimeType:'application/pdf',contenido:pdf(['Documento ficticio interno con texto suficiente'])}).id;
  d.agregar({id:id('ATAJOEXT'),name:'atajo externo',parents:[RAIZ],mimeType:ATAJO,destino:SEC});
  d.agregar({id:id('ATAJOINT'),name:'atajo interno',parents:[RAIZ],mimeType:ATAJO,destino:INT});
  d.agregar({id:id('ATAJOCAR'),name:'atajo a carpeta externa',parents:[RAIZ],mimeType:ATAJO,destino:EXT});
  await correr({verificarSiempre:true});await correr();
  ok(d.llamadas('files.get',SEC).length===0&&d.llamadas('files.get',EXT).length===0&&d.llamadas('files.get.media',SEC).length===0,'A5 destino externo sin consultas');
  ok((await uno(`select lectura from platinum_internal.drive_elementos where file_id=$1`,[id('ATAJOEXT')])).lectura==='FUERA_DE_ALCANCE','A5 atajo externo fuera de alcance');
  ok((await uno(`select lectura from platinum_internal.drive_elementos where file_id=$1`,[id('ATAJOINT')])).lectura==='NO_REQUIERE','A5 atajo interno como referencia');
 });

 // solo-lectura-01: una carpeta superior sale del árbol durante la pasada: lo que queda dentro ya no se descarga.
 await escenario(async({d,correr,srv,q})=>{
  const SUP=d.agregar({id:id('SUPERIOR'),name:'Superior',parents:[RAIZ],mimeType:CARPETA}).id;
  const SUB=d.agregar({id:id('INFERIOR'),name:'Inferior',parents:[SUP],mimeType:CARPETA}).id;
  const OTRA=d.agregar({id:id('AJENACARR'),name:'Ajena',parents:['MIUNIDAD_0123456789abcde'],mimeType:CARPETA}).id;d.compartir(OTRA);
  const H=[];for(let i=0;i<5;i++)H.push(d.agregar({id:id('CARRERA'+i),name:'c'+i+'.pdf',parents:[SUB],mimeType:'application/pdf',contenido:pdf(['Documento ficticio de carrera con texto suficiente '+i])}).id);
  let movida=false;
  await correr({verificarSiempre:true,servicio:async(a,x)=>{const r=await srv(a,x);if(a==='RESULTADO'&&!movida){movida=true;d.mover(SUP,OTRA,{silencioso:true});}return r;}});
  const bajadas=H.reduce((t,f)=>t+d.llamadas('files.get.media',f).length,0);
  ok(movida&&bajadas===1,'solo-lectura-01 carpeta superior movida a mitad de la pasada: sólo se leyó el archivo anterior al movimiento');
  ok((await q(`select count(*)::int n from platinum_internal.drive_elementos where file_id=any($1) and lectura='LEIDO'`,[H]))[0].n===1,'solo-lectura-01 el resto no queda leído');
 });

 // Carpetas nuevas anidadas cuyos avisos llegan después que el de su archivo: se resuelven en la misma página.
 await escenario(async({d,correr,uno})=>{
  await correr({verificarSiempre:true});
  const A=d.agregar({id:id('NUEVAA'),name:'Nueva A',parents:[RAIZ],mimeType:CARPETA},{silencioso:true}).id;
  const B=d.agregar({id:id('NUEVAB'),name:'Nueva B',parents:[A],mimeType:CARPETA},{silencioso:true}).id;
  const f=d.agregar({id:id('HIJOB'),name:'hijo.pdf',parents:[B],mimeType:'application/pdf',contenido:pdf(['Documento ficticio anidado con texto suficiente'])}).id;
  d.modificar(B,{name:'Nueva B'},{mismoContenido:true});d.modificar(A,{name:'Nueva A'},{mismoContenido:true});
  await correr();
  const e=await uno(`select situacion,ruta from platinum_internal.drive_elementos where file_id=$1`,[f]);
  ok(e?.situacion==='VIGENTE'&&e.ruta==='Nueva A/Nueva B/hijo.pdf','carpetas anidadas fuera de orden: archivo dentro del árbol');
 });

 // Descarga restringida por el propietario: definitivo, «no legible», sin reintentos.
 await escenario(async({d,correr,uno})=>{
  const X=d.agregar({id:id('RESTRINGIDO'),name:'r.pdf',parents:[RAIZ],mimeType:'application/pdf',contenido:pdf(['Documento ficticio restringido con texto suficiente'])}).id;
  d.fallar({operacion:'files.get.media',id:X,estado:403,razon:'cannotDownloadFile',veces:99});
  await correr({verificarSiempre:true});
  const e=await uno(`select k.lectura,k.situacion,q.estado from platinum_internal.drive_elementos k join platinum_internal.drive_cola q using(conexion_id,file_id) where k.file_id=$1`,[X]);
  ok(e.lectura==='NO_LEIBLE'&&e.situacion==='VIGENTE'&&e.estado==='ERROR'&&d.llamadas('files.get.media',X).length===1,'descarga restringida: no legible, vigente y sin reintentos');
 });

 // Enlace que no es de Drive/Docs (Apps Script): se guarda sin enlace y no detiene el inventario ni el feed de cambios.
 await escenario(async({d,correr,uno})=>{
  const N=d.agregar({id:id('NOMINAS'),name:'NOMINAS',parents:[RAIZ],mimeType:CARPETA}).id;
  d.agregar({id:id('RECIBO0'),name:'recibo0.pdf',parents:[N],mimeType:'application/pdf',contenido:pdf(['Documento ficticio con texto suficiente 0'])});
  const M=d.agregar({id:id('MACRO'),name:'Macro',parents:[RAIZ],mimeType:'application/vnd.google-apps.script',enlace:`https://script.google.com/d/${id('MACRO')}/edit`}).id;
  await correr({verificarSiempre:true});await correr();
  const c=await uno('select estado,ultimo_error from platinum_internal.drive_conexiones');
  ok(c.estado==='SINCRONIZADA'&&!c.ultimo_error,'enlace ajeno: el inventario termina');
  ok((await uno(`select enlace from platinum_internal.drive_elementos where file_id=$1`,[M])).enlace===null,'enlace ajeno: se guarda sin enlace');
  d.agregar({id:id('MACRO2'),name:'Macro 2',parents:[N],mimeType:'application/vnd.google-apps.script',enlace:`https://script.google.com/d/${id('MACRO2')}/edit`});
  const X=d.agregar({id:id('NUEVOPDF'),name:'nuevo.pdf',parents:[N],mimeType:'application/pdf',contenido:pdf(['Documento ficticio nuevo con texto suficiente'])}).id;
  await correr();
  ok((await uno(`select lectura from platinum_internal.drive_elementos where file_id=$1`,[X]))?.lectura==='LEIDO','enlace ajeno: el feed de cambios sigue y lee lo nuevo');
 });
 // Archivo que dio 404 al leerse (su carpeta perdió el acceso) y vuelve con la misma versión: se lee una vez.
 await escenario(async({d,correr,uno,q})=>{
  const FC=d.agregar({id:id('CARPETAF'),name:'F',parents:[RAIZ],mimeType:CARPETA}).id;
  const K=d.agregar({id:id('ARCHIVOK'),name:'k.pdf',parents:[FC],mimeType:'application/pdf',contenido:pdf(['Documento ficticio K con texto suficiente'])}).id;
  d.fallar({operacion:'files.get.media',id:K,estado:503,veces:5});
  await correr({verificarSiempre:true});await correr();
  d.items.get(FC).revocado=true;
  await q(`update platinum_internal.drive_cola set proximo_intento=now() where file_id=$1`,[K]);
  await correr();
  const e2=await uno(`select situacion,lectura from platinum_internal.drive_elementos where file_id=$1`,[K]);
  ok(e2.situacion==='SIN_ACCESO'&&e2.lectura==='PENDIENTE','404 al leer: sin acceso y sin «en cola» huérfano');
  d.cambios.push({fileId:FC,time:new Date().toISOString()});await correr();
  d.items.get(FC).revocado=false;d.cambios.push({fileId:FC,time:new Date().toISOString()});
  const m0=d.llamadas('files.get.media',K).length;
  for(let i=0;i<3;i++)await correr();
  const e4=await uno(`select situacion,lectura,version_leida from platinum_internal.drive_elementos where file_id=$1`,[K]);
  ok(e4.situacion==='VIGENTE'&&['LEIDO','REQUIERE_VLM'].includes(e4.lectura)&&Number(e4.version_leida)===1&&d.llamadas('files.get.media',K).length-m0===1,'acceso devuelto: se lee una sola vez');
 });
 // Canal de avisos rechazado por Google: no se reintenta ni se audita en cada pasada.
 await escenario(async({d,correr,uno})=>{
  d.fallar({operacion:'changes.watch',estado:400,razon:'push.webhookUrlUnauthorized',veces:1000});
  for(let i=0;i<5;i++)await correr({avisos:'https://proyecto-ficticio.supabase.co/functions/v1/drive-lectura'});
  const a=(await uno(`select count(*)::int n from platinum_internal.drive_auditoria where accion='AVISOS_NO_DISPONIBLES'`)).n;
  ok(d.llamadas('changes.watch').length===1&&a===1,'avisos rechazados: un intento y una bitácora en 5 pasadas');
  ok(!!(await uno('select canal from platinum_internal.drive_conexiones')).canal?.fallo_en,'avisos rechazados: hora del rechazo guardada');
 });

 // Clasificación por contenido: título, operación bancaria global/individual, factura y lectura parcial.
 {
  const cl=async(nombre,lineas)=>clasificador.clasificar({meta:{nombre,ruta:nombre,extension:'pdf',mime:'application/pdf'},mime:'application/pdf',bytes:Buffer.from(pdf(...(Array.isArray(lineas[0])?lineas:[lineas])))});
  const cat=async(nombre,lineas)=>(await cl(nombre,lineas)).categoria;
  ok(await cat('d.pdf',['DISPERSION DE NOMINA SPEI SEMANA 5','ANA PRUEBA UNO PUAA800101AB1 CUENTA 012345678901234567 1,000.00','CARLA PRUEBA TRES PUTC820303CC3 CUENTA 012345678901234568 800.00'])==='COMPROBANTE_BANCARIO_GLOBAL','dispersión: global');
  ok(await cat('t.pdf',['REPORTE DE OPERACIONES','CLAVE DE RASTREO BENEFICIARIO IMPORTE','ABC123456789 ANA 1,000.00','ABC123456790 CARLA 800.00'])==='COMPROBANTE_BANCARIO_GLOBAL','tabla de operaciones: global');
  ok(await cat('s.pdf',['COMPROBANTE DE TRANSFERENCIA SPEI','CLAVE DE RASTREO: XYZ987654321','NOMBRE DEL BENEFICIARIO: BETO PRUEBA DOS','CUENTA BENEFICIARIO: ****1234','BANCO BENEFICIARIO: BANCO FICTICIO','IMPORTE: 900.00'])==='COMPROBANTE_BANCARIO_INDIVIDUAL','SPEI con etiquetas de beneficiario: individual');
  ok(await cat('f.pdf',['CONVENIO DE TERMINACION DE LA RELACION LABORAL Y FINIQUITO','Las partes dan por terminado el CONTRATO INDIVIDUAL DE TRABAJO celebrado','CURP PUTC820303MDFXXX03'])==='FINIQUITO_DOCUMENTO','finiquito que cita el contrato: finiquito');
  ok(await cat('a.pdf',['ACTA ADMINISTRATIVA','en términos del contrato individual de trabajo','CURP PUTC820303MDFXXX03'])==='ACTA_ADMINISTRATIVA','acta que cita el contrato: acta');
  ok(await cat('sf.pdf',['COMPROBANTE DE TRANSFERENCIA','CLAVE DE RASTREO: FIN123456789','CONCEPTO: PAGO DE FINIQUITO','IMPORTE: 5,000.00','RFC BENEFICIARIO PUTC820303CC3'])==='COMPROBANTE_BANCARIO_INDIVIDUAL','transferencia con concepto de finiquito: comprobante');
  const fa=await cl('fa.pdf',['FACTURA','RFC EMISOR: PUTC820303CC3','RFC RECEPTOR: EMP010101AB1','USO CFDI: G03','FORMA DE PAGO: 03 - TRANSFERENCIA ELECTRONICA DE FONDOS','FOLIO FISCAL: 11111111-2222-3333-4444-555555555555','TOTAL: 11,600.00','SELLO DIGITAL DEL SAT: abc']);
  ok(fa.categoria==='FACTURA_CFDI'&&fa.campos.some(x=>x.campo==='cfdi_uuid'),'factura impresa: CFDI de factura con folio fiscal');
  ok(await cat('h.pdf',['RECIBO DE HONORARIOS','RFC EMISOR: PUTC820303CC3','FOLIO FISCAL: 11111111-2222-3333-4444-555555555556','METODO DE PAGO: PUE','TOTAL: 5,000.00','SELLO DIGITAL DEL SAT: abc'])==='FACTURA_CFDI','honorarios: no es recibo de nómina');
  ok(await cat('m.pdf',['DOCUMENTO','se adjunta contrato individual de trabajo y finiquito','CURP PUTC820303MDFXXX03'])==='PENDIENTE_CLASIFICACION','cuerpo con varias categorías: pendiente');
  const sua=await cl('sua.pdf',Array.from({length:120},(_,i)=>['SISTEMA UNICO DE AUTODETERMINACION','REGISTRO PATRONAL: Y12-34567-10-1','NSS 1234567890'+i%10]));
  ok(/Lectura parcial: 40 de 120 páginas/.test(sua.motivo||''),'PDF largo: lectura parcial señalada');
  const ws=XLSX.utils.aoa_to_sheet([['NOMBRE','PERCEPCIONES','DEDUCCIONES','NETO'],...Array.from({length:2500},(_,i)=>['P'+i,'120','20','100'])]);
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Nomina');
  const MX='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const hj=await clasificador.clasificar({meta:{nombre:'n.xlsx',ruta:'n.xlsx',extension:'xlsx',mime:MX},mime:MX,bytes:XLSX.write(wb,{type:'buffer',bookType:'xlsx'})});
  ok(/Lectura parcial/.test(hj.motivo||'')&&hj.campos.filter(x=>['personas','total_neto','operaciones'].includes(x.campo)).every(x=>x.validacion==='SIN_VALIDAR'),'hoja truncada: totales sin validar');
 }

 // A6: un DOCX «bomba» se rechaza por el directorio del ZIP, sin descomprimirlo.
 {
  const z=new JSZip();z.file('[Content_Types].xml','<Types/>');z.file('word/document.xml','<w:document>'+' '.repeat(60_000_000)+'</w:document>');
  const b=await z.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
  let err=null;try{await lectores.leerDocx(b);}catch(e){err=e;}
  ok(err&&err.definitivo&&/límite de lectura/.test(err.message),'A6 docx bomba rechazado');
  const k=await clasificador.clasificar({meta:{nombre:'bomba.docx',ruta:'bomba.docx',extension:'docx',mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'},mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',bytes:b});
  ok(k.lectura==='NO_LEIBLE'||k.estado==='NO_LEIBLE'||k.categoria==='PENDIENTE_CLASIFICACION','A6 clasificador lo marca no legible');
 }
 // A7: contrato con dos CURP: no se elige «la primera»; se conservan ambas y se señala.
 {
  const r=await clasificador.clasificar({meta:{nombre:'contrato.pdf',ruta:'contrato.pdf',extension:'pdf',mime:'application/pdf'},mime:'application/pdf',
   bytes:Buffer.from(pdf(['CONTRATO INDIVIDUAL DE TRABAJO','EL PATRON, REPRESENTADO POR ANA PRUEBA UNO, CURP PUAA800101MDFXXX01','Y EL TRABAJADOR BETO PRUEBA DOS, CURP PUDB810202HDFXXX02']))});
  ok(!r.campos.some(x=>x.campo==='curp')&&r.campos.filter(x=>/^curp\[\d+\]$/.test(x.campo)).length===2,'A7 dos CURP conservadas como varias personas');
 }
}

(async()=>{
 await sql();
 await conector();
 console.log(`PASS Drive (regresiones de la revisión adversarial): ${n} controles (semana en texto, conflictos de persona, nivel patronal, global por origen, altas sin duplicar, varias personas, manual tras reemplazo, bitácora de intentos, lectura de uno en uno, restauración, accesos directos sin consultar el destino, permisos y auditoría, relectura, error tardío, cierre idempotente, pausa, árbol en vivo, subcarpeta revocada, cursor reiniciado, papelera restaurada, carpetas fuera de orden, descarga restringida, enlace ajeno, 404 y acceso devuelto, avisos rechazados, clasificación por contenido, lectura parcial, ZIP bomba).`);
})().catch(e=>{console.error(e);process.exit(1);});
