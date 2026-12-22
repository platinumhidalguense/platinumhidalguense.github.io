// Drive documental de sólo lectura (17/12/2026): esquema, cola, emparejamiento, permisos, RLS y auditoría en PostgreSQL (PGlite).
// Datos ficticios. La base no contiene archivos: sólo referencias, extracciones y vínculos.
const assert=require('node:assert/strict');
const {O,W,RAIZ,h,crearBase,servicio,como,USUARIOS}=require('./soporte_drive_pg.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const el=(id,padre,ruta,prof,tipo='ARCHIVO',x={})=>({file_id:id,padre_arbol:padre,ruta,profundidad:prof,nombre:ruta.split('/').pop(),tipo,
 mime:tipo==='CARPETA'?'application/vnd.google-apps.folder':'application/pdf',extension:tipo==='CARPETA'?null:'pdf',tamano:tipo==='CARPETA'?null:1000,version:1,padres:[padre],...x});
const U='AAAAAAAA-1111-2222-3333-444444444444';
const campo=(c,v,x={})=>({campo:c,valor:v,metodo:'XML_CFDI',lector:'prueba',confianza:1,validacion:'VALIDADO',pagina:1,seccion:'s',fragmento:'f',...x});
(async()=>{const {db,con}=await crearBase();try{
 const q=async(s,p=[])=>(await db.query(s,p)).rows;
 const uno=async(s,p=[])=>(await q(s,p))[0];
 const rpc=async(uid,fn,args)=>{await como(db,uid);try{return (await db.query(`select public.${fn}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args)).rows[0].r;}finally{await como(db,undefined);}};
 const rechaza=async(p,re)=>{await assert.rejects(p,re);n++;};

 // ── Privilegios: nada directo para anon/authenticated; el servicio sólo para service_role.
 await como(db,USUARIOS.vip);
 await rechaza(db.query('select * from platinum_internal.drive_elementos'),/permission denied/);
 await rechaza(db.query(`select public.drive_servicio('CONEXIONES','{}')`),/permission denied/);
 await como(db,undefined);
 await db.exec('set role anon');await rechaza(db.query('select public.drive_panel(null)'),/permission denied/);await db.exec('reset role');
 await db.query(`select set_config('request.jwt.claims',$1,false)`,[JSON.stringify({role:'authenticated',sub:USUARIOS.vip})]);
 await rechaza(db.query(`select public.drive_servicio('CONEXIONES','{}')`),/Sólo el servicio/);
 await db.query(`select set_config('request.jwt.claims','',false)`);

 // ── Firma programada y canal de avisos.
 const sec=(await uno('select tick_secreto s from platinum_internal.drive_conexiones'));
 const ts=String(Math.floor(Date.now()/1000)),crypto=require('node:crypto');
 const firma=crypto.createHash('sha256').update(sec.s+':'+ts).digest('hex');
 ok((await servicio(db,'TICK_VALIDO',{conexion:con,ts,firma})).ok===true,'firma vigente');
 ok((await servicio(db,'TICK_VALIDO',{conexion:con,ts:String(+ts-600),firma})).ok===false,'firma vencida');
 ok((await servicio(db,'TICK_VALIDO',{conexion:con,ts,firma:'0'.repeat(64)})).ok===false,'firma falsa');
 await servicio(db,'CANAL',{conexion:con,canal:{id:'canal-1',recurso:'r1',expira:'2026-12-24T00:00:00Z',token:'tok-secreto'}});
 ok((await servicio(db,'CANAL_VALIDO',{canal:'canal-1',token:'tok-secreto'})).conexion===con,'canal válido');
 ok((await servicio(db,'CANAL_VALIDO',{canal:'canal-1',token:'otro'})).conexion===null,'canal con token falso');
 ok(!JSON.stringify(await servicio(db,'CONEXIONES',{})).includes('token_hash'),'el hash del canal no sale del servidor');

 // ── Bloqueo exclusivo.
 const b1=await servicio(db,'BLOQUEAR',{conexion:con,segundos:60});ok(b1.ok,'bloqueo');
 ok((await servicio(db,'BLOQUEAR',{conexion:con})).ocupado,'segunda corrida espera');
 await servicio(db,'LIBERAR',{conexion:con,bloqueo:b1.bloqueo});ok((await servicio(db,'BLOQUEAR',{conexion:con})).ok,'liberado');

 // ── Inventario con paginación y punto de control.
 await servicio(db,'VERIFICADA',{conexion:con,identidad:'lector@proyecto.iam.gserviceaccount.com',unidad_tipo:'MI_UNIDAD'});
 const i0=await servicio(db,'INVENTARIO_INICIO',{conexion:con,corrida:'r1',cursor:'cur-1'});ok(i0.ok&&!i0.reanudado,'inicio');
 ok((await uno('select estado,cursor_cambios from platinum_internal.drive_conexiones')).cursor_cambios==='cur-1','cursor antes del inventario');
 const F1='CARPETAUNO_0123456789',A='ARCHIVOA_0123456789x',B='ARCHIVOB_0123456789x',C='ARCHIVOC_0123456789x';
 let r=await servicio(db,'INVENTARIO_PAGINA',{conexion:con,carpeta:RAIZ,token:null,siguiente:'p2',elementos:[el(F1,RAIZ,'Nomina',1,'CARPETA'),el(A,RAIZ,'a.xml',1,'ARCHIVO',{mime:'application/xml',extension:'xml'})]});
 ok(r.ok&&r.guardados===2&&r.pendientes===2,'página 1');
 ok(!(await servicio(db,'INVENTARIO_PAGINA',{conexion:con,carpeta:RAIZ,token:null,elementos:[]})).ok,'punto de control distinto');
 ok((await servicio(db,'INVENTARIO_INICIO',{conexion:con,corrida:'r2'})).reanudado,'reanuda el inventario interrumpido');
 r=await servicio(db,'INVENTARIO_PAGINA',{conexion:con,carpeta:RAIZ,token:'p2',siguiente:null,elementos:[el(B,RAIZ,'b.pdf',1)]});ok(r.pendientes===1,'página 2');
 r=await servicio(db,'INVENTARIO_PAGINA',{conexion:con,carpeta:F1,token:null,elementos:[el(C,F1,'Nomina/c.pdf',2),el('AJENO_0123456789abcd','OTRACARPETA_01234567','x',2)]});
 ok(r.guardados===1&&r.rechazados===1,'lista permitida: padre fuera del árbol se rechaza');
 ok(!(await uno(`select 1 x from platinum_internal.drive_elementos where file_id='AJENO_0123456789abcd'`)),'nada fuera del árbol se guarda');
 ok((await servicio(db,'INVENTARIO_FIN',{conexion:con})).ok,'fin');
 ok((await uno('select estado from platinum_internal.drive_conexiones')).estado==='SINCRONIZADA','sincronizada');
 ok((await uno(`select count(*)::int n from platinum_internal.drive_cola where estado='PENDIENTE'`)).n===3,'tres lecturas en cola');
 // Reenviar la misma página (reintento de red) no duplica.
 await servicio(db,'INVENTARIO_INICIO',{conexion:con,corrida:'r3',cursor:'otro'});
 await servicio(db,'INVENTARIO_PAGINA',{conexion:con,carpeta:RAIZ,token:null,elementos:[el(F1,RAIZ,'Nomina',1,'CARPETA'),el(A,RAIZ,'a.xml',1,'ARCHIVO',{mime:'application/xml',extension:'xml'}),el(B,RAIZ,'b.pdf',1)]});
 await servicio(db,'INVENTARIO_PAGINA',{conexion:con,carpeta:F1,token:null,elementos:[el(C,F1,'Nomina/c.pdf',2)]});
 await servicio(db,'INVENTARIO_FIN',{conexion:con});
 ok((await uno(`select count(*)::int n from platinum_internal.drive_cola`)).n===3,'idempotente');
 ok((await uno('select cursor_cambios from platinum_internal.drive_conexiones')).cursor_cambios==='cur-1','la reconciliación conserva el cursor');

 // ── Tipos especiales: vacío, Workspace sin exportación, acceso directo fuera del árbol.
 const V='VACIO_0123456789abcd',G='FORMULARIO_0123456789',S='ACCESO_0123456789abcd',DOC='DOCGOOGLE_0123456789';
 await servicio(db,'CAMBIOS',{conexion:con,cursor:'cur-2',cambios:[
  {file_id:V,tipo:'EN_ARBOL',elemento:el(V,RAIZ,'vacio.pdf',1,'ARCHIVO',{tamano:0})},
  {file_id:G,tipo:'EN_ARBOL',elemento:el(G,RAIZ,'form',1,'WORKSPACE',{mime:'application/vnd.google-apps.form',exportar_como:null})},
  {file_id:DOC,tipo:'EN_ARBOL',elemento:el(DOC,RAIZ,'nota',1,'WORKSPACE',{mime:'application/vnd.google-apps.document',exportar_como:'text/plain'})},
  {file_id:S,tipo:'EN_ARBOL',elemento:el(S,RAIZ,'atajo',1,'ACCESO_DIRECTO',{acceso_directo_destino:'EXTERNO_0123456789ab',acceso_directo_en_arbol:false})},
  {file_id:'DESCONOCIDO_012345678',tipo:'FUERA_DE_ARBOL'}]});
 const lect=Object.fromEntries((await q('select file_id,lectura from platinum_internal.drive_elementos')).map(x=>[x.file_id,x.lectura]));
 ok(lect[V]==='NO_LEIBLE'&&lect[G]==='FUERA_DE_ALCANCE'&&lect[S]==='FUERA_DE_ALCANCE'&&lect[DOC]==='EN_COLA','vacío, sin exportación, atajo externo, Workspace exportable');
 ok(!(await uno(`select 1 x from platinum_internal.drive_elementos where file_id='DESCONOCIDO_012345678'`)),'cambio ajeno no se guarda');
 ok((await uno('select cursor_cambios from platinum_internal.drive_conexiones')).cursor_cambios==='cur-2','cursor avanza');

 // ── Toma de la cola con plazo, de uno en uno (aunque se pidan más): un archivo que tumba la lectura no arrastra a otros.
 const tomar=async(n=25)=>{const filas=[];for(let i=0;i<n;i++){const t=await servicio(db,'TOMAR',{conexion:con,n:25});
  if(t.pausada)return {pausada:true,filas};if(!t.filas.length)break;if(t.filas.length!==1)throw new Error('TOMAR entregó '+t.filas.length+' archivos');filas.push(...t.filas.map(f=>({...f,lote:t.lote})));}
  return {filas};};
 const t1=await tomar(2);ok(t1.filas.length===2&&t1.filas[0].lote!==t1.filas[1].lote,'toma 2 en lotes separados');
 const t2=await tomar(10);ok(t2.filas.every(f=>!t1.filas.some(g=>g.file_id===f.file_id)),'no repite lo tomado');
 await q(`update platinum_internal.drive_cola set tomado_hasta=now()-interval '1 minute' where lote=any($1::uuid[])`,[t1.filas.map(f=>f.lote)]);
 const t3=await tomar(10);ok(t3.filas.length===2,'plazo vencido se vuelve a tomar');
 const lote=f=>[...t2.filas,...t3.filas].find(x=>x.file_id===f).lote;

 // ── Resultado: mismo CFDI (UUID) con otros bytes, sin duplicar; discrepancia de neto como propuesta.
 r=await servicio(db,'RESULTADO',{conexion:con,lote:lote(A),file_id:A,version:1,sha256:h('a'),categoria:'CFDI_NOMINA_XML',clasificacion:{confianza:1},
  campos:[campo('cfdi_uuid',U.toLowerCase()),campo('rfc','PUAA800101AB1'),campo('neto',999.5),campo('periodo_inicio','2026-04-27'),campo('periodo_fin','2026-05-03')]});
 ok(r.emparejamiento.resultado==='MISMO_CFDI','mismo CFDI');
 let a=await q(`select * from platinum_internal.drive_asociaciones where file_id=$1 and estado='VIGENTE'`,[A]);
 ok(a.some(x=>x.relacion==='MISMO_CFDI'&&x.trabajador_id===W.w1),'vinculado a la ficha por UUID');
 ok(a.some(x=>x.nivel==='OBLIGACION'),'obligación de la semana (contexto)');
 ok((await uno(`select count(*)::int n from public.documentos`)).n===7,'no se crean documentos nuevos');
 let e=await uno(`select * from platinum_internal.drive_elementos where file_id=$1`,[A]);
 ok(e.cfdi_validado_en&&e.vinculado_ficha_en&&e.identidad_validada_en&&e.periodo_validado_en&&e.vinculado_obligacion_en,'estados separados');
 ok((await uno(`select * from platinum_internal.drive_propuestas where file_id=$1 and destino='documentos.nomina_neto'`,[A])).tipo==='DISCREPANCIA','neto distinto: propuesta');
 ok((await uno(`select nomina_neto from public.documentos where id='40000000-0000-4000-8000-0000000000d2'`)).nomina_neto==1000,'el neto de PLATINUM no cambia');
 ok((await uno(`select count(*)::int n from platinum_internal.drive_reparaciones where file_id=$1`,[A])).n>=2,'reparaciones registradas');
 // Reproceso idempotente.
 await q(`update platinum_internal.drive_cola set estado='TOMADO',lote=$2 where file_id=$1`,[A,lote(A)]);
 await servicio(db,'RESULTADO',{conexion:con,lote:lote(A),file_id:A,version:1,sha256:h('a'),categoria:'CFDI_NOMINA_XML',campos:[campo('cfdi_uuid',U),campo('rfc','PUAA800101AB1'),campo('neto',999.5),campo('periodo_inicio','2026-04-27'),campo('periodo_fin','2026-05-03')]});
 ok((await uno(`select count(*)::int n from platinum_internal.drive_asociaciones where file_id=$1 and estado='VIGENTE'`,[A])).n===a.length,'sin vínculos duplicados');
 ok((await uno(`select count(*)::int n from platinum_internal.drive_propuestas where file_id=$1`,[A])).n===1,'sin propuestas duplicadas');

 // ── Mismo archivo (SHA-256 de Drive = documentos.hash).
 r=await servicio(db,'RESULTADO',{conexion:con,lote:lote(B),file_id:B,version:1,sha256:h('1'),categoria:'RECIBO_NOMINA_PDF',campos:[]});
 ok(r.emparejamiento.resultado==='MISMO_ARCHIVO','mismo archivo');
 ok((await uno(`select documento_id from platinum_internal.drive_asociaciones where file_id=$1 and relacion='MISMO_ARCHIVO'`,[B])).documento_id==='40000000-0000-4000-8000-0000000000d1','documento exacto');
 // Huella informada por Drive distinta a la leída: no se acepta.
 await q(`update platinum_internal.drive_elementos set sha256=$2 where file_id=$1`,[C,h('c')]);
 await rechaza(servicio(db,'RESULTADO',{conexion:con,lote:lote(C),file_id:C,version:1,sha256:h('d'),campos:[]}),/no coincide/);

 // ── Comprobante global e individual; original de varias personas; repetido en PLATINUM.
 const mk=async(id,sha,cat,campos=[])=>{
  await servicio(db,'CAMBIOS',{conexion:con,cambios:[{file_id:id,tipo:'EN_ARBOL',elemento:el(id,RAIZ,id.toLowerCase()+'.pdf',1,'ARCHIVO',{sha256:sha})}]});
  const t=await tomar(25);const f=t.filas.find(x=>x.file_id===id);
  return servicio(db,'RESULTADO',{conexion:con,lote:f.lote,file_id:id,version:f.version,sha256:sha,categoria:cat,campos});
 };
 r=await mk('GLOBAL_0123456789abcd',h('ab'),'COMPROBANTE_BANCARIO_GLOBAL');ok(r.emparejamiento.resultado==='COMPROBANTE_GLOBAL','global');
 a=await uno(`select * from platinum_internal.drive_asociaciones where file_id='GLOBAL_0123456789abcd'`);
 ok(a.nivel==='CENTRO'&&a.pago_ids.length===3&&!a.trabajador_id,'global: centro, 3 pagos, sin persona');
 ok((await uno(`select pago_aplicado_en from platinum_internal.drive_elementos where file_id='GLOBAL_0123456789abcd'`)).pago_aplicado_en,'pago aplicado (lectura)');
 r=await mk('INDIVID_0123456789abcd',h('cd'),'COMPROBANTE_BANCARIO_INDIVIDUAL');ok(r.emparejamiento.resultado==='COMPROBANTE_INDIVIDUAL','individual');
 r=await mk('ACUSELOTE_0123456789a',h('3'),'ACUSE_IDSE');ok(r.emparejamiento.resultado==='MISMO_ARCHIVO_CENTRO','acuse por lote (documento patronal: al centro)');
 ok(!(await uno(`select 1 x from platinum_internal.drive_asociaciones where file_id='ACUSELOTE_0123456789a' and nivel='TRABAJADOR'`)),'acuse por lote no se asigna a una persona');
 r=await mk('REPETIDO_0123456789ab',h('4'),'CFDI_NOMINA_XML');
 a=await uno(`select * from platinum_internal.drive_asociaciones where file_id='REPETIDO_0123456789ab' and relacion='MISMO_ARCHIVO'`);
 ok(a.trabajador_id===W.w2&&!a.documento_id&&a.candidatos.length===2,'repetido en PLATINUM: único a nivel ficha');

 // ── Identidad: documento nuevo para la persona → vínculo + propuesta de alta + dato faltante.
 r=await mk('IDENT_0123456789abcde',h('5'),'CONTRATO_LABORAL',[campo('curp','PUDB810202HDFXXX02',{metodo:'PDF_TEXTO'}),campo('nss','98765432109',{metodo:'PDF_TEXTO'})]);
 ok(r.emparejamiento.resultado==='IDENTIDAD','identidad');
 const prop=await q(`select tipo,destino from platinum_internal.drive_propuestas where file_id='IDENT_0123456789abcde' order by tipo`);
 ok(prop.some(p=>p.tipo==='ALTA_DOCUMENTO')&&prop.some(p=>p.tipo==='DATO_FALTANTE'&&p.destino==='trabajadores.nss'),'alta propuesta y NSS faltante');
 ok((await uno(`select nss from public.trabajadores where id=$1`,[W.w2])).nss===null,'la ficha no cambia');
 // Identificadores contradictorios: sin vínculo, discrepancia.
 r=await mk('CONTRA_0123456789abcd',h('6'),'CONTRATO_LABORAL',[campo('curp','PUAA800101MDFXXX01',{metodo:'PDF_TEXTO'}),campo('nss','11111111111',{metodo:'PDF_TEXTO'})]);
 ok(!(await uno(`select 1 x from platinum_internal.drive_asociaciones where file_id='CONTRA_0123456789abcd' and estado='VIGENTE'`)),'contradicción: sin vínculo');
 ok((await uno(`select tipo from platinum_internal.drive_propuestas where file_id='CONTRA_0123456789abcd'`)).tipo==='DISCREPANCIA','contradicción: propuesta');
 // Ambiguo: dos fichas con la misma CURP fuera del centro de la conexión.
 r=await mk('AMBIG_0123456789abcde',h('7a'.repeat(32)),'CONTRATO_LABORAL',[campo('curp','PUCD850505HDFXXX05',{metodo:'PDF_TEXTO'})]);
 const amb=await uno(`select * from platinum_internal.drive_asociaciones where file_id='AMBIG_0123456789abcde'`);
 ok(amb.estado==='PROPUESTA'&&amb.candidatos.length===2,'ambiguo: propuesta con candidatos');
 // Documento patronal: registro patronal, nunca persona aunque traiga RFC.
 r=await mk('SUA_0123456789abcdefg',h('8'),'SUA_ARCHIVO',[campo('registro_patronal','Y1234567101',{metodo:'PDF_TEXTO'}),campo('rfc','PUAA800101AB1',{metodo:'PDF_TEXTO'}),
  campo('periodo_inicio','2026-04-01',{metodo:'PDF_TEXTO'}),campo('periodo_fin','2026-04-30',{metodo:'PDF_TEXTO'})]);
 a=await q(`select nivel,registro_patronal from platinum_internal.drive_asociaciones where file_id='SUA_0123456789abcdefg'`);
 ok(a.length===1&&a[0].nivel==='REGISTRO_PATRONAL'&&a[0].registro_patronal==='Y1234567101','SUA al registro patronal');
 e=await uno(`select ctx_obra,ctx_empresa from platinum_internal.drive_elementos where file_id='SUA_0123456789abcdefg'`);
 ok(!e.ctx_obra&&e.ctx_empresa==='PLATINUM','contexto patronal');
 r=await mk('SUAOTRO_0123456789abc',h('9'),'SUA_ARCHIVO',[campo('registro_patronal','Z1111111111',{metodo:'PDF_TEXTO'})]);
 ok((await uno(`select destino from platinum_internal.drive_propuestas where file_id='SUAOTRO_0123456789abc'`)).destino==='drive_conexiones.empresas'&&(await uno(`select empresa_documento x from platinum_internal.drive_elementos where file_id='SUAOTRO_0123456789abc'`)).x==='JIRE','RP de otra razón social propia: el documento es de ella y no se vincula');
 r=await mk('RARO_0123456789abcdef',h('b'),'PENDIENTE_CLASIFICACION');
 ok((await uno(`select tipo from platinum_internal.drive_propuestas where file_id='RARO_0123456789abcdef'`)).tipo==='REVISION_CLASIFICACION','pendiente de clasificación');

 // ── Permisos por rol y centro en las consultas.
 const ids=async uid=>(await rpc(uid,'drive_elementos_listar',[con,'{}',200,null])).filas.map(f=>f.file_id);
 const vip=await ids(USUARIOS.vip),res=await ids(USUARIOS.restringido),cont=await ids(USUARIOS.contador);
 ok(vip.includes('SUA_0123456789abcdefg')&&cont.includes('SUA_0123456789abcdefg'),'patronal: VIP y razón social completa');
 ok(!res.includes('SUA_0123456789abcdefg')&&res.includes(A),'patronal oculto al usuario de un centro');
 ok(res.includes('ACUSELOTE_0123456789a'),'original de varias personas del centro visible al centro');
 await rechaza(rpc(USUARIOS.contratos,'drive_panel',[null]),/Sin permiso/);
 await rechaza(rpc(USUARIOS.inactivo,'drive_panel',[null]),/Sin permiso/);
 await rechaza(rpc(USUARIOS.restringido,'drive_elemento_detalle',[con,'SUA_0123456789abcdefg']),/Sin permiso/);
 const pan=await rpc(USUARIOS.vip,'drive_panel',[null]);const p0=pan.conexiones[0];
 ok(p0.cobertura.vacios===1&&p0.cobertura.requieren_exportacion===2&&p0.cobertura.accesos_directos===1,'cobertura: vacíos, exportación, atajos');
 ok(p0.estados.leido>=1&&p0.estados.cfdi_validado===1&&p0.carpeta_raiz===RAIZ,'estados y raíz para el administrador');
 const panR=await rpc(USUARIOS.restringido,'drive_panel',[null]);
 ok(panR.conexiones[0].carpeta_raiz===null&&panR.conexiones[0].identidad===null&&panR.conexiones[0].cobertura.total<p0.cobertura.total,'panel restringido');
 ok(panR.puede_administrar===false&&pan.puede_administrar===true,'banderas de interfaz');
 const det=await rpc(USUARIOS.vip,'drive_elemento_detalle',[con,A]);
 ok(det.extracciones.length===5&&det.extracciones.every(x=>x.metodo&&x.lector&&x.sha256&&x.version===1),'procedencia completa');
 ok(det.asociaciones.some(x=>x.trabajador==='PRUEBA UNO ANA'),'detalle con la ficha');
 ok((await uno(`select count(*)::int n from platinum_internal.drive_auditoria where accion in ('CONSULTA_PANEL','CONSULTA_ELEMENTO')`)).n>=3,'consultas auditadas');
 // Paginación por cursor.
 const p1=await rpc(USUARIOS.vip,'drive_elementos_listar',[con,'{}',3,null]),p2=await rpc(USUARIOS.vip,'drive_elementos_listar',[con,'{}',3,p1.siguiente]);
 ok(p1.filas.length===3&&p2.filas.length===3&&!p2.filas.some(f=>p1.filas.some(g=>g.file_id===f.file_id)),'páginas sin traslape');
 ok((await rpc(USUARIOS.vip,'drive_elementos_listar',[con,JSON.stringify({area:'OBLIGACIONES_PATRONALES'}),50,null])).filas.length===2,'filtro por área');
 ok((await rpc(USUARIOS.vip,'drive_elementos_listar',[con,JSON.stringify({texto:'vacio'}),50,null])).filas.length===1,'búsqueda');

 // ── RLS (defensa en profundidad si alguna vez se concede lectura directa).
 await db.exec('grant select on platinum_internal.drive_elementos,platinum_internal.drive_conexiones,platinum_internal.drive_asociaciones to authenticated');
 await como(db,USUARIOS.restringido);
 const vis=(await db.query('select file_id from platinum_internal.drive_elementos')).rows.map(x=>x.file_id);
 const vasoc=(await db.query('select count(*)::int n from platinum_internal.drive_asociaciones where nivel=$1',['REGISTRO_PATRONAL'])).rows[0].n;
 await como(db,USUARIOS.contratos);const vc=(await db.query('select count(*)::int n from platinum_internal.drive_elementos')).rows[0].n;
 await como(db,undefined);
 await db.exec('revoke select on platinum_internal.drive_elementos,platinum_internal.drive_conexiones,platinum_internal.drive_asociaciones from authenticated');
 ok(vis.includes(A)&&!vis.includes('SUA_0123456789abcdefg')&&vasoc===0&&vc===0,'RLS por centro, razón social y rol');

 // ── Operaciones de la interfaz.
 await rechaza(rpc(USUARIOS.restringido,'drive_operar',[con,'REINTENTAR',JSON.stringify({file_id:A})]),/escritura/);
 await rechaza(rpc(USUARIOS.contador,'drive_operar',[con,'PAUSAR','{}']),/administrador/);
 const fc=(await rpc(USUARIOS.contador,'drive_elemento_detalle',[con,amb.file_id])).asociaciones.find(x=>x.id===amb.id).fichas_candidatas;
 ok(fc.length===2&&fc.every(x=>x.nombre&&x.no_trab)&&fc.some(x=>x.id===W.w5b),'detalle muestra las fichas candidatas visibles');
 ok((await rpc(USUARIOS.contador,'drive_operar',[con,'ELEGIR_CANDIDATO',JSON.stringify({asociacion:amb.id,trabajador_id:W.w5b,nota:'Ficha vigente'})])).ok,'elige candidato');
 ok((await uno(`select criterio,estado from platinum_internal.drive_asociaciones where file_id='AMBIG_0123456789abcde' and estado='VIGENTE'`)).criterio==='MANUAL','vínculo manual');
 ok((await uno(`select fuente from platinum_internal.drive_reparaciones where file_id='AMBIG_0123456789abcde' order by id desc limit 1`)).fuente==='USUARIO','reparación del usuario');
 await rechaza(rpc(USUARIOS.contador,'drive_operar',[con,'ELEGIR_CANDIDATO',JSON.stringify({asociacion:amb.id,trabajador_id:W.w1})]),/inexistente/);
 const pid=(await uno(`select id from platinum_internal.drive_propuestas where file_id=$1`,[A])).id;
 ok((await rpc(USUARIOS.contador,'drive_operar',[con,'REVISAR_PROPUESTA',JSON.stringify({id:pid,nota:'Se revisará en NOI'})])).ok,'propuesta revisada');
 ok((await rpc(USUARIOS.vip,'drive_operar',[con,'PAUSAR','{}'])).ok&&(await servicio(db,'TOMAR',{conexion:con})).pausada,'pausa detiene la cola');
 await rpc(USUARIOS.vip,'drive_operar',[con,'REANUDAR','{}']);

 // ── Errores con reintentos y límite.
 await q(`update platinum_internal.drive_cola set tomado_hasta=now()-interval '1 minute' where estado='TOMADO'`);
 const t4=await tomar(25);const fe=t4.filas.find(f=>f.file_id===C)||t4.filas[0];
 r=await servicio(db,'ERROR',{conexion:con,lote:fe.lote,file_id:fe.file_id,version:fe.version,error:'Tiempo de espera'});ok(r.estado==='PENDIENTE','reintento programado');
 const pr=await uno(`select proximo_intento>now() f,intentos from platinum_internal.drive_cola where file_id=$1`,[fe.file_id]);ok(pr.f&&pr.intentos===2,'espera exponencial (el plazo vencido ya contó un intento)');
 for(let i=0;i<3;i++){await q(`update platinum_internal.drive_cola set estado='TOMADO',lote=$2 where file_id=$1`,[fe.file_id,fe.lote]);
  r=await servicio(db,'ERROR',{conexion:con,lote:fe.lote,file_id:fe.file_id,version:fe.version,error:'Tiempo de espera'});}
 ok(r.estado==='ERROR'&&(await uno(`select lectura from platinum_internal.drive_elementos where file_id=$1`,[fe.file_id])).lectura==='ERROR','error definitivo tras 5 intentos');
 ok((await rpc(USUARIOS.contador,'drive_operar',[con,'REINTENTAR',JSON.stringify({file_id:fe.file_id})])).ok,'reintento manual');
 ok((await uno(`select estado from platinum_internal.drive_cola where file_id=$1`,[fe.file_id])).estado==='PENDIENTE','vuelve a la cola');
 // Lectura que tumba el servidor (sin informar error): cada plazo vencido cuenta; al quinto queda en ERROR, sin ciclo infinito.
 for(let i=0;i<5;i++){const t=await tomar(25);if(!t.filas.some(f=>f.file_id===fe.file_id))break;
  await q(`update platinum_internal.drive_cola set tomado_hasta=now()-interval '1 minute' where file_id=$1 and estado='TOMADO'`,[fe.file_id]);
  await q(`update platinum_internal.drive_cola set tomado_hasta=now()+interval '5 minutes' where file_id<>$1 and estado='TOMADO'`,[fe.file_id]);}
 await servicio(db,'CONCILIAR',{conexion:con});
 const pz=await uno(`select q.estado,q.intentos,k.lectura from platinum_internal.drive_cola q join platinum_internal.drive_elementos k using(conexion_id,file_id) where q.file_id=$1`,[fe.file_id]);
 ok(pz.estado==='ERROR'&&pz.intentos===5&&pz.lectura==='ERROR','lectura interrumpida 5 veces queda en ERROR');
 await q(`update platinum_internal.drive_cola set estado='PENDIENTE',lote=null,tomado_hasta=null where estado='TOMADO'`);
 ok((await rpc(USUARIOS.contador,'drive_operar',[con,'REINTENTAR',JSON.stringify({file_id:fe.file_id})])).ok,'reintento manual tras interrupciones');

 // ── Nueva versión con otro contenido: cierra vínculos, conserva historia.
 const antes=(await uno(`select count(*)::int n from platinum_internal.drive_extracciones where file_id=$1`,[A])).n;
 await servicio(db,'CAMBIOS',{conexion:con,cambios:[{file_id:A,tipo:'EN_ARBOL',elemento:el(A,RAIZ,'a.xml',1,'ARCHIVO',{version:2,mime:'application/xml',extension:'xml'})}]});
 let t5=await tomar(25);let fa=t5.filas.find(f=>f.file_id===A);ok(fa&&fa.version==2,'nueva versión en cola');
 await servicio(db,'RESULTADO',{conexion:con,lote:fa.lote,file_id:A,version:2,sha256:h('e'),categoria:'CFDI_NOMINA_XML',campos:[campo('cfdi_uuid','CCCCCCCC-1111-2222-3333-444444444444')]});
 ok((await uno(`select count(*)::int n from platinum_internal.drive_asociaciones where file_id=$1 and estado='REEMPLAZADA'`,[A])).n>=2,'vínculos anteriores reemplazados');
 ok((await uno(`select count(*)::int n from platinum_internal.drive_reparaciones where file_id=$1 and fuente='DRIVE'`,[A])).n>=2,'cierre registrado');
 ok((await uno(`select count(*)::int n from platinum_internal.drive_extracciones where file_id=$1`,[A])).n===antes+1&&
  (await uno(`select count(*)::int n from platinum_internal.drive_extracciones where file_id=$1 and vigente`,[A])).n===1,'historia de extracciones');
 ok((await uno(`select estado from platinum_internal.drive_propuestas where file_id=$1`,[A])).estado==='REVISADA','propuesta revisada se conserva');
 // Cambio sólo de metadatos (misma huella): no se vuelve a descargar.
 await servicio(db,'CAMBIOS',{conexion:con,cambios:[{file_id:'GLOBAL_0123456789abcd',tipo:'EN_ARBOL',elemento:el('GLOBAL_0123456789abcd',RAIZ,'renombrado.pdf',1,'ARCHIVO',{version:2,sha256:h('ab')})}]});
 ok(!(await uno(`select 1 x from platinum_internal.drive_cola where file_id='GLOBAL_0123456789abcd' and version=2`)),'renombrar no relee');
 ok((await uno(`select lectura,version_leida from platinum_internal.drive_elementos where file_id='GLOBAL_0123456789abcd'`)).version_leida==2,'versión leída al día');
 // Versión vieja llega tarde: se descarta.
 await servicio(db,'CAMBIOS',{conexion:con,cambios:[{file_id:B,tipo:'EN_ARBOL',elemento:el(B,RAIZ,'b.pdf',1,'ARCHIVO',{version:3})}]});
 t5=await tomar(25);
 await servicio(db,'CAMBIOS',{conexion:con,cambios:[{file_id:B,tipo:'EN_ARBOL',elemento:el(B,RAIZ,'b.pdf',1,'ARCHIVO',{version:4})}]});
 ok((await servicio(db,'RESULTADO',{conexion:con,lote:t5.filas.find(f=>f.file_id===B).lote,file_id:B,version:3,sha256:h('f'),campos:[]})).descartado,'resultado de versión vieja se descarta');

 // ── Revocado, papelera, fuera del árbol (carpeta con descendientes); la evidencia se conserva.
 const ev0=(await uno(`select count(*)::int n from platinum_internal.drive_extracciones`)).n,as0=(await uno(`select count(*)::int n from platinum_internal.drive_asociaciones`)).n;
 await servicio(db,'CAMBIOS',{conexion:con,cambios:[{file_id:'INDIVID_0123456789abcd',tipo:'SIN_ACCESO'},{file_id:'IDENT_0123456789abcde',tipo:'EN_PAPELERA'},{file_id:F1,tipo:'FUERA_DE_ARBOL'}]});
 const sit=Object.fromEntries((await q('select file_id,situacion from platinum_internal.drive_elementos')).map(x=>[x.file_id,x.situacion]));
 ok(sit['INDIVID_0123456789abcd']==='SIN_ACCESO'&&sit['IDENT_0123456789abcde']==='EN_PAPELERA'&&sit[F1]==='FUERA_DE_ARBOL'&&sit[C]==='FUERA_DE_ARBOL','situaciones y descendientes');
 ok(!(await uno(`select 1 x from platinum_internal.drive_cola where file_id=$1 and estado in ('PENDIENTE','TOMADO')`,[C])),'cola descartada fuera del árbol');
 ok((await uno(`select count(*)::int n from platinum_internal.drive_extracciones`)).n===ev0&&(await uno(`select count(*)::int n from platinum_internal.drive_asociaciones`)).n===as0,'evidencia conservada');
 r=await servicio(db,'CAMBIOS',{conexion:con,cambios:[{file_id:F1,tipo:'EN_ARBOL',elemento:el(F1,RAIZ,'Nomina',1,'CARPETA')}]});
 ok(r.pendientes===1&&(await uno(`select situacion from platinum_internal.drive_elementos where file_id=$1`,[F1])).situacion==='VIGENTE','carpeta regresa: subárbol por enumerar');
 // Renombrar carpeta actualiza rutas de descendientes.
 await servicio(db,'INVENTARIO_PAGINA',{conexion:con,carpeta:F1,token:null,elementos:[el(C,F1,'Nomina/c.pdf',2)]});
 await servicio(db,'INVENTARIO_FIN',{conexion:con});
 await servicio(db,'CAMBIOS',{conexion:con,cambios:[{file_id:F1,tipo:'EN_ARBOL',elemento:el(F1,RAIZ,'Nominas 2026',1,'CARPETA',{version:2})}]});
 ok((await uno(`select ruta from platinum_internal.drive_elementos where file_id=$1`,[C])).ruta==='Nominas 2026/c.pdf','ruta lógica al renombrar');

 // ── Conciliación de eventos perdidos y cola acotada.
 await q(`delete from platinum_internal.drive_cola where file_id=$1`,[DOC]);
 await q(`update platinum_internal.drive_elementos set lectura='PENDIENTE' where file_id=$1`,[DOC]);
 ok((await servicio(db,'CONCILIAR',{conexion:con})).encolados>=1,'evento perdido recuperado');
 await q(`insert into platinum_internal.drive_elementos(conexion_id,file_id,padre_arbol,ruta,profundidad,nombre,mime,tipo,version)
  select $1,'LLENO'||lpad(g::text,15,'0'),$2,'lleno/'||g,1,'x','application/pdf','ARCHIVO',1 from generate_series(1,2100) g`,[con,RAIZ]);
 await q(`insert into platinum_internal.drive_cola(conexion_id,file_id,version,motivo) select $1,'LLENO'||lpad(g::text,15,'0'),1,'INVENTARIO' from generate_series(1,2000) g`,[con]);
 ok((await uno(`select platinum_internal.drive_encolar($1,'LLENO000000000002050',1,'CAMBIO') r`,[con])).r===false,'cola acotada');

 // ── Auditoría inmutable y llamadas sólo de lectura.
 await rechaza(db.query(`update platinum_internal.drive_auditoria set accion='X'`),/sólo admite/);
 await rechaza(db.query(`delete from platinum_internal.drive_reparaciones`),/sólo admite/);
 // La bitácora mide de verdad: lecturas, intentos bloqueados antes de la red y (si algo así llegara a Drive) escrituras.
 await servicio(db,'LLAMADAS',{conexion:con,corrida:'r1',llamadas:[{operacion:'files.list',metodo:'GET',estado:200,ms:10},
  {operacion:'no_permitida',metodo:'OTRO',estado:0,ms:0,bloqueada:true,motivo:'OPERACION_NO_PERMITIDA'},{operacion:'x<script>',metodo:'zzz',estado:'?',ms:'?'}]});
 let pn=(await rpc(USUARIOS.vip,'drive_panel',[con])).conexiones[0];
 ok(pn.escrituras_24h===1&&pn.bloqueadas_24h===1,'bitácora: el intento bloqueado no es escritura; una entrada malformada no tira el lote y cuenta como anómala');
 ok((await uno(`select count(*)::int n from platinum_internal.drive_llamadas where operacion='no_permitida' and metodo='OTRO' and not bloqueada`)).n===1,'entrada malformada normalizada');
 await q(`delete from platinum_internal.drive_llamadas where not bloqueada and operacion='no_permitida'`);
 await q(`insert into platinum_internal.drive_llamadas(conexion_id,operacion,metodo,estado_http) values ($1,'files.update','PATCH',200)`,[con]);
 ok((await rpc(USUARIOS.vip,'drive_panel',[con])).conexiones[0].escrituras_24h===1,'una escritura que llegara a Drive se contaría');
 await q(`delete from platinum_internal.drive_llamadas where metodo='PATCH'`);
 ok((await rpc(USUARIOS.vip,'drive_panel',[con])).conexiones[0].escrituras_24h===0,'sin escrituras registradas');
 ok((await uno(`select count(*)::int n from pg_policies where schemaname='platinum_internal' and tablename like 'drive_%'`)).n>=8,'políticas RLS');
 ok((await uno(`select bool_and(relrowsecurity) b from pg_class where relnamespace='platinum_internal'::regnamespace and relname like 'drive_%' and relkind='r'`)).b,'RLS activa en todas');
 console.log(`PASS Drive documental PostgreSQL: ${n} controles (lista permitida por árbol, inventario paginado y reanudable, cambios, cola acotada con reintentos, emparejamiento por huella/UUID/identidad, global e individual, nivel patronal, propuestas sin cambios en PLATINUM, permisos, RLS y auditoría).`);
 }finally{await db.close();}})().catch(e=>{console.error('FAIL',e.message,e.where||'',e.detail||'');process.exitCode=1;});
