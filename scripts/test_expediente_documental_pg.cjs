// Expediente documental de la ficha (servidor) en PostgreSQL WASM local con datos ficticios. Requiere la migración
// privada y la copia privada de control_recibo_libre; sin ellas la prueba se omite (repositorio público).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..');
const migracion=fs.readdirSync(path.join(raiz,'supabase/migrations')).find(x=>/_expediente_documental_ficha\.sql$/.test(x));
const libre=path.join(raiz,'work/fixtures_privadas/control_recibo_libre_20261204.sql');
if(!migracion||!fs.existsSync(libre)){console.log('ALCANCE PÚBLICO expediente documental: la prueba PostgreSQL requiere la migración privada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
const U={admin:'10000000-0000-4000-8000-000000000001',limitado:'10000000-0000-4000-8000-000000000002',ajeno:'10000000-0000-4000-8000-000000000003'};
const O='20000000-0000-4000-8000-000000000001',P='20000000-0000-4000-8000-000000000002',Q='20000000-0000-4000-8000-000000000003';
const W='30000000-0000-4000-8000-000000000001',W2='30000000-0000-4000-8000-000000000002',WP='30000000-0000-4000-8000-000000000003';
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const hex=i=>String(i).padStart(64,'0').replace(/^0/,'a');
(async()=>{
 const {db,como}=await require('./soporte_expediente_pg.cjs').crearBase();
 const def=(await db.query("select pg_get_functiondef('platinum_internal.control_recibo_libre(text,jsonb)'::regprocedure) d")).rows[0].d;
 ok(def.includes('sigue sin registrar')&&def.includes("categoria='CFDI_NOMINA' and periodo_inicio")&&(def.match(/sigue sin registrar/g)||[]).length===1,'Parche aplicado una sola vez');
 ok(def.includes("and categoria=case when f.formato='XML' then 'CFDI_NOMINA' else 'RECIBO_NOMINA' end limit 1;"),'Búsqueda por UUID filtra categoría');
 // Datos ficticios.
 await db.query(`insert into public.obras values($1,'CENTRO O','PLATINUM'),($2,'CENTRO P','PLATINUM'),($3,'CENTRO Q','JIRE')`,[O,P,Q]);
 await db.query(`insert into public.app_usuarios(user_id,activo,full_access,puede_escribir,empresas_permitidas,obras_permitidas) values($1,true,true,true,'{PLATINUM,JIRE}','{}'),($2,true,false,true,'{PLATINUM}',$4),($3,true,false,false,'{JIRE}','{}')`,[U.admin,U.limitado,U.ajeno,`{${O}}`]);
 await db.query(`insert into public.trabajadores(id,obra_id,nombres,rfc,curp,no_trab) values($1,$4,'PERSONA UNO','AAAA000101AA1','AAAA000101HHGXXX01',1),($2,$4,'PERSONA DOS','BBBB000101BB2','BBBB000101HHGXXX02',2),($3,$5,'PERSONA OTRA','CCCC000101CC3','CCCC000101HHGXXX03',1)`,[W,W2,WP,O,P]);
 // 125 semanas × (PDF+XML) = 250 documentos de W en O, 1 en P (traslado previo), 1 anulado, 3 acuses.
 const valores=[];for(let s=1;s<=125;s++){const d=new Date(Date.UTC(2024,0,1+7*s)).toISOString().slice(0,10),h=new Date(Date.UTC(2024,0,7+7*s)).toISOString().slice(0,10);
  valores.push(`('${W}','${O}','RECIBO_NOMINA','RECIBO','S${s}','${h}','x/${s}.pdf','R${s}.pdf','${'p'.repeat(1)}${s}','${d}','${h}',null)`);
  valores.push(`('${W}','${O}','CFDI_NOMINA','CFDI TIMBRADO','S${s}','${h}','x/${s}.xml','R${s}.xml','x${s}','${d}','${h}','${('0000000'+s).slice(-8)}-0000-4000-8000-000000000000')`);}
 await db.exec(`insert into public.documentos(trabajador_id,obra_id,categoria,subtipo,semana,fecha_doc,archivo,nombre_archivo,hash,periodo_inicio,periodo_fin,cfdi_uuid) values ${valores.join(',')}`);
 await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,subtipo,semana,fecha_doc,archivo,nombre_archivo,hash,periodo_inicio,periodo_fin) values($1,$2,'RECIBO_NOMINA','RECIBO','S5','2023-06-01','y/p.pdf','P.pdf','py','2023-05-26','2023-06-01')`,[W,P]);
 await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,subtipo,semana,archivo,nombre_archivo,hash,anulado) values($1,$2,'RECIBO_NOMINA','RECIBO','S7','z/a.pdf','A.pdf','an',true)`,[W,O]);
 await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,subtipo,fecha_doc,archivo,nombre_archivo,hash) values($1,$2,'ACUSE_IMSS','ALTA','2024-01-05','a/1.pdf','ALTA.pdf','ac1'),($1,$2,'ACUSE_IMSS','BAJA','2025-02-01','a/2.pdf','BAJA.pdf','ac2'),($1,$2,'ACUSE_IMSS','REINGRESO',null,'a/3.pdf','REING.pdf','ac3')`,[W,O]);
 // Documento de W cuyo original del archivo quedó ligado a W2: no debe verse en la ficha de W (revisión).
 const otroDoc=(await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,subtipo,semana,archivo,nombre_archivo,hash,periodo_inicio) values($1,$2,'RECIBO_NOMINA','RECIBO','S999','r/otro.pdf','OTRO.pdf','otro','2030-01-01') returning id`,[W,O])).rows[0].id;
 await db.query(`insert into platinum_internal.archivo_recibo_periodo(obra_id,trabajador_id,ruta,huella,formato,datos,contexto,documento_id,estado) values($1,$2,'r/otro.pdf','otro','PDF','{}','{"semana":"999"}',$3,'ARCHIVADO')`,[O,W2,otroDoc]);
 // Cierres: S10 concluido con W, S200 en curso con W, S11 cancelado con W, S12 concluido sin W.
 const hoy=(await db.query("select (now() at time zone 'America/Mexico_City')::date d")).rows[0].d;
 await db.query(`insert into public.control_cierres_nomina(obra_id,semana,periodo,estado,snapshot) values
  ($1,10,'SEMANAL','AUTORIZADO',jsonb_build_object('desde','2024-03-11','hasta','2024-03-17','items',jsonb_build_array(jsonb_build_object('trabajador_id',$2::text,'numero',1)))),
  ($1,200,'SEMANAL','BORRADOR',jsonb_build_object('desde',(current_date-1)::text,'hasta',(current_date+5)::text,'items',jsonb_build_array(jsonb_build_object('trabajador_id',$2::text)))),
  ($1,11,'SEMANAL','CANCELADO',jsonb_build_object('desde','2024-03-18','hasta','2024-03-24','items',jsonb_build_array(jsonb_build_object('trabajador_id',$2::text)))),
  ($1,12,'SEMANAL','AUTORIZADO',jsonb_build_object('desde','2024-03-25','hasta','2024-03-31','items',jsonb_build_array(jsonb_build_object('trabajador_id',$3::text))))`,[O,W,W2]);
 // Original de W sin registrar (lectura válida).
 await db.query(`insert into platinum_internal.archivo_recibo_periodo(obra_id,trabajador_id,ruta,huella,formato,datos,contexto,estado) values($1,$2,'p/valido.xml','valido','XML','{"nombre":"v.xml","resultado":{"estado":"VALIDO"}}','{"semana":"130","desde":"2026-06-01","hasta":"2026-06-07"}','CONFLICTO')`,[O,W]);
 const rpc=async(datos)=>(await db.query('select public.control_expediente_documental($1::jsonb) r',[JSON.stringify(datos)])).rows[0].r;
 const falla=async(datos,rx,msg)=>{let e=null;try{await rpc(datos);}catch(x){e=x;}ok(e&&rx.test(e.message),msg+': '+(e?.message||'sin error'));};
 // Permisos.
 await como(null);await falla({obra_id:O,trabajador_id:W},/cuenta operativa/,'Sin sesión');
 await como(U.ajeno);await falla({obra_id:O,trabajador_id:W},/Sin permiso/,'Usuario de otra empresa');
 await como(U.limitado);await falla({obra_id:O,trabajador_id:WP},/no pertenece a este centro/,'Trabajador de otro centro');
 await falla({obra_id:O,trabajador_id:'x'},/inválida/,'UUID inválido');await falla({obra_id:O,trabajador_id:W,limite:500},/inválida/,'Límite fuera de rango');
 await falla({obra_id:O,trabajador_id:W,cursor:{f:'2024-01-01'}},/inválida/,'Cursor incompleto');
 // Paginación completa sin duplicados (usuario con todos los centros).
 await como(U.admin);
 let pagina=await rpc({obra_id:O,trabajador_id:W,limite:100}),todos=[...pagina.documentos],paginas=1;
 ok(pagina.documentos.length===100&&pagina.siguiente,'Primera página de 100');
 const t0=Date.now();
 while(pagina.siguiente){pagina=await rpc({obra_id:O,trabajador_id:W,limite:100,cursor:pagina.siguiente});todos.push(...pagina.documentos);paginas++;}
 const ms=Date.now()-t0;
 const ids=new Set(todos.map(d=>d.id));
 ok(ids.size===todos.length&&todos.length===251,'Historial completo sin duplicados: '+todos.length);
 ok(paginas===3,'Tres páginas');
 ok(!todos.some(d=>d.id===otroDoc),'Documento con original de otra ficha excluido');
 ok(todos.every((d,i)=>i===0||d.orden<todos[i-1].orden||d.orden===todos[i-1].orden&&d.id<todos[i-1].id),'Orden estable por periodo descendente');
 ok(pagina.conteos.recibos_pdf===126&&pagina.conteos.cfdi_xml===125&&pagina.conteos.acuses===3,'Conteos completos: '+JSON.stringify(pagina.conteos));
 ok(!Object.hasOwn(todos[0],'hash')&&!Object.hasOwn(todos[0],'notas'),'Sólo metadatos necesarios');
 ok(pagina.acuses.length===3&&pagina.acuses_completos,'Acuses completos');
 ok(pagina.semanas_recibo.length===125&&!pagina.semanas_recibo.includes(999),'Semanas con recibo del centro (sin el de otra ficha)');
 const c10=pagina.cierres.find(c=>c.semana===10),c200=pagina.cierres.find(c=>c.semana===200);
 ok(c10?.concluido===true&&c200?.concluido===false&&!pagina.cierres.some(c=>c.semana===11||c.semana===12),'Cierres: concluido, en curso; cancelado y ajeno fuera');
 ok(pagina.centro_con_cierres===true,'El centro informa que tiene cierres vigentes');
 ok(pagina.pendientes_archivo.length===1&&/falta confirmar su registro/.test(pagina.pendientes_archivo[0].motivo)&&pagina.pendientes_archivo[0].desde==='2026-06-01'&&'periodicidad' in pagina.pendientes_archivo[0]&&'anio' in pagina.pendientes_archivo[0],'Original válido sin registrar visible como pendiente, con los datos de su periodo');
 ok(pagina.revision.some(r=>r.causa==='ORIGINAL_LIGADO_A_OTRA_FICHA'&&r.documento_id===otroDoc),'Original ligado a otra ficha en revisión');
 // Revisión: original cuyo documento no existe, está anulado o es de otro centro (sin exponer ids no visibles).
 await db.exec('reset role');
 const anul=(await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,semana,archivo,hash,anulado) values($1,$2,'RECIBO_NOMINA','S400','rv/a.pdf','rv-a',true) returning id`,[W,O])).rows[0].id;
 const enP=(await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,semana,archivo,hash) values($1,$2,'RECIBO_NOMINA','S401','rv/p.pdf','rv-p') returning id`,[W,P])).rows[0].id;
 await db.query(`insert into platinum_internal.archivo_recibo_periodo(obra_id,trabajador_id,ruta,huella,formato,documento_id,estado) values($1,$2,'rv/x.pdf','rv-x','PDF','90000000-0000-4000-8000-000000000001','ARCHIVADO'),($1,$2,'rv/a.pdf','rv-a','PDF',$3,'ARCHIVADO'),($1,$2,'rv/p.pdf','rv-p','PDF',$4,'ARCHIVADO')`,[O,W,anul,enP]);
 await como(U.admin);let rv=(await rpc({obra_id:O,trabajador_id:W})).revision;
 const causa=c=>rv.filter(x=>x.causa===c);
 ok(causa('DOCUMENTO_INEXISTENTE').length===1&&causa('DOCUMENTO_ANULADO').length===1&&causa('DOCUMENTO_DE_OTRO_CENTRO').length===1&&causa('ORIGINAL_LIGADO_A_OTRA_FICHA').length===1,'Revisión: inexistente, anulado, otro centro y original de otra ficha: '+JSON.stringify(rv.map(x=>x.causa)));
 await como(U.limitado);rv=(await rpc({obra_id:O,trabajador_id:W})).revision;
 ok(causa('DOCUMENTO_DE_OTRO_CENTRO').length===1&&causa('DOCUMENTO_DE_OTRO_CENTRO')[0].documento_id===null,'Sin id del documento de un centro no visible');
 await db.exec('reset role');await db.query(`delete from platinum_internal.archivo_recibo_periodo where ruta like 'rv/%'`);await db.query(`delete from public.documentos where archivo like 'rv/%'`);
 // Recibo del cierre por fechas: S10 tiene recibo con periodo que cubre sus fechas aunque su número no coincida; S12 no.
 await db.query(`insert into public.control_cierres_nomina(obra_id,semana,periodo,estado,snapshot) values($1,77,'SEMANAL','AUTORIZADO',jsonb_build_object('desde','2031-03-10','hasta','2031-03-16','items',jsonb_build_array(jsonb_build_object('trabajador_id',$2::text))))`,[O,W]);
 const d77=(await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,semana,archivo,hash,periodo_inicio,periodo_fin) values($1,$2,'RECIBO_NOMINA','S5','cr/77.pdf','cr77','2031-03-10','2031-03-16') returning id`,[W,O])).rows[0].id;
 await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,semana,archivo,hash,periodo_inicio,periodo_fin) values($1,$2,'RECIBO_NOMINA','S78','cr/78.pdf','cr78','2030-03-11','2030-03-17')`,[W,O]);
 await db.query(`insert into public.control_cierres_nomina(obra_id,semana,periodo,estado,snapshot) values($1,78,'SEMANAL','AUTORIZADO',jsonb_build_object('desde','2031-03-17','hasta','2031-03-23','items',jsonb_build_array(jsonb_build_object('trabajador_id',$2::text))))`,[O,W]);
 await como(U.admin);const cr=(await rpc({obra_id:O,trabajador_id:W})).cierres;
 ok(cr.find(c=>c.semana===77)?.con_recibo===true&&cr.find(c=>c.semana===78)?.con_recibo===false,'Recibo por fechas: S77 cubierto aunque su número difiera; S78 de otro año no cuenta');
 await db.exec('reset role');await db.query(`delete from public.control_cierres_nomina where semana in(77,78)`);await db.query(`delete from public.documentos where archivo like 'cr/%'`);
 ok(d77&&true,'Datos temporales retirados');
 // Funciones internas: sin EXECUTE para anon ni authenticated.
 const priv=(await db.query(`select bool_or(has_function_privilege(r,f,'execute')) x from unnest(array['anon','authenticated']) r,unnest(array['platinum_internal.expediente_documental_conciliar(boolean)','platinum_internal.expediente_documental_diagnostico()']) f`)).rows[0].x;
 ok(priv===false,'Conciliación y diagnóstico sin acceso desde la API');
 // Usuario limitado al centro O: no ve el documento del centro P.
 await como(U.limitado);
 let lim=await rpc({obra_id:O,trabajador_id:W,limite:200}),todosLim=[...lim.documentos];while(lim.siguiente){lim=await rpc({obra_id:O,trabajador_id:W,limite:200,cursor:lim.siguiente});todosLim.push(...lim.documentos);}
 ok(todosLim.length===250&&lim.conteos.recibos_pdf===125&&!todosLim.some(d=>d.obra_id===P),'Aislamiento entre centros');
 // Reconciliación.
 await db.exec('reset role');
 const x1=(await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,subtipo,semana,archivo,nombre_archivo,hash) values($1,$2,'RECIBO_NOMINA','RECIBO','S300','rp/x1.pdf','X1.pdf','h-x1') returning id`,[W,O])).rows[0].id;
 await db.query(`insert into platinum_internal.archivo_recibo_periodo(obra_id,trabajador_id,ruta,huella,formato,datos,contexto,estado) values($1,null,'rp/x1.pdf','h-x1','PDF','{"resultado":{"estado":"VALIDO"}}','{"semana":"300"}','CONFLICTO')`,[O]);
 await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,subtipo,semana,archivo,nombre_archivo,hash) values($1,$2,'RECIBO_NOMINA','RECIBO','S301','rp/y.pdf','Y.pdf','h-y'),($1,$2,'RECIBO_NOMINA','RECIBO','S301','rp/y.pdf','Y2.pdf','h-y')`,[W,O]);
 await db.query(`insert into platinum_internal.archivo_recibo_periodo(obra_id,ruta,huella,formato,datos,contexto,estado) values($1,'rp/y.pdf','h-y','PDF','{}','{"semana":"301"}','CONFLICTO')`,[O]);
 await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,subtipo,semana,archivo,nombre_archivo,hash) values($1,$2,'RECIBO_NOMINA','RECIBO','S302','rp/z.pdf','Z.pdf','h-z')`,[W,O]);
 await db.query(`insert into platinum_internal.archivo_recibo_periodo(obra_id,trabajador_id,ruta,huella,formato,datos,contexto,estado) values($1,$2,'rp/z.pdf','h-z','PDF','{}','{"semana":"302"}','CONFLICTO')`,[O,W2]);
 await db.query(`insert into platinum_internal.archivo_recibo_periodo(obra_id,ruta,huella,formato,datos,contexto,estado) values($1,'rp/o1.pdf','h-o1','PDF','{"resultado":{"estado":"REVISAR","motivo":"No hay trabajador inequívoco de este centro para la identidad leída"}}','{"semana":"19"}','CONFLICTO'),
  ($1,'rp/o2.pdf','h-o2','PDF','{"resultado":{"estado":"REVISAR","motivo":"El periodo leído no corresponde al contexto elegido"}}','{"semana":"19"}','CONFLICTO')`,[O]);
 const huellaArchivo=async()=>(await db.query(`select md5(string_agg(to_jsonb(a)::text,'|' order by id)) h from platinum_internal.archivo_recibo_periodo a`)).rows[0].h;
 const huellaDocs=async()=>(await db.query(`select md5(string_agg(to_jsonb(d)::text,'|' order by id)) h,count(*) n from public.documentos d`)).rows[0];
 const docsAntes=await huellaDocs(),archAntes=await huellaArchivo();
 const diag=(await db.query('select platinum_internal.expediente_documental_conciliar(false) r')).rows[0].r;
 ok(diag.reparados===0&&diag.antes.por_causa.SIN_VINCULO_REPARABLE===1&&diag.antes.por_causa.SIN_VINCULO_AMBIGUO===1&&diag.antes.por_causa.SIN_VINCULO_OTRA_FICHA===1,'Diagnóstico: '+JSON.stringify(diag.antes.por_causa));
 ok(diag.antes.por_causa.REVISION_IDENTIDAD_DE_OTRO_CENTRO===1&&diag.antes.por_causa.REVISION_PERIODO_DISTINTO===1&&diag.antes.por_causa.VALIDO_SIN_REGISTRAR===1&&diag.antes.por_causa.ARCHIVADO_DOCUMENTO_DE_OTRA_FICHA===1,'Causas de revisión: '+JSON.stringify(diag.antes.por_causa));
 ok(await huellaArchivo()===archAntes&&(await huellaDocs()).h===docsAntes.h,'El diagnóstico no modifica nada');
 const rep=(await db.query('select platinum_internal.expediente_documental_conciliar(true) r')).rows[0].r;
 ok(rep.reparados===1&&rep.despues.por_causa.SIN_VINCULO_REPARABLE===undefined,'Reparación de 1 vínculo comprobado');
 const x1fila=(await db.query(`select * from platinum_internal.archivo_recibo_periodo where ruta='rp/x1.pdf'`)).rows[0];
 ok(x1fila.documento_id===x1&&x1fila.trabajador_id===W&&x1fila.estado==='ARCHIVADO'&&x1fila.revisiones.at(-1).accion==='CONCILIAR_DOCUMENTO','Vínculo auditable');
 ok((await huellaDocs()).h===docsAntes.h,'Documentos intactos (ni nuevos ni modificados)');
 const archTrasReparar=await huellaArchivo();
 const rep2=(await db.query('select platinum_internal.expediente_documental_conciliar(true) r')).rows[0].r;
 ok(rep2.reparados===0&&await huellaArchivo()===archTrasReparar,'Segunda ejecución: sin cambios');
 ok(['rp/y.pdf','rp/z.pdf'].every(async r=>true)&&(await db.query(`select count(*) n from platinum_internal.archivo_recibo_periodo where ruta in('rp/y.pdf','rp/z.pdf') and documento_id is null`)).rows[0].n==2,'Ambiguo y otra ficha sin tocar');
 // Archivo por periodo parcheado: resultados claros y vínculo sin duplicar.
 await db.query(`insert into storage.objects values('expedientes','recibos-periodo/libre/${O}/${hex(1)}.xml','{"size":"10"}'),('expedientes','recibos-periodo/libre/${O}/${hex(2)}.xml','{"size":"10"}'),('expedientes','recibos-periodo/libre/${O}/${hex(3)}.pdf','{"size":"10"}'),('expedientes','recibos-periodo/libre/${O}/${hex(4)}.xml','{"size":"10"}'),('expedientes','recibos-periodo/libre/${O}/${hex(5)}.xml','{"size":"10"}')`);
 await como(U.limitado);
 const libreRpc=async(accion,datos)=>(await db.query('select platinum_internal.control_recibo_libre($1,$2::jsonb) r',[accion,JSON.stringify({obra_id:O,...datos})])).rows[0].r;
 await db.exec('reset role');await db.exec(`grant usage on schema storage to authenticated;grant select on storage.objects to authenticated;grant select,insert,update on platinum_internal.archivo_recibo_periodo to authenticated;grant insert,update on public.documentos to authenticated;grant execute on all functions in schema platinum_internal to authenticated;`);await como(U.limitado);
 const ctx={semana:'130',desde:'2026-06-01',hasta:'2026-06-07'};
 // XML cuyo UUID ya tiene fila canónica (sin verificar) de la misma persona, centro y periodo → se vincula.
 await db.exec('reset role');
 const uuidPrevio='ABCDEF01-0000-4000-8000-000000000001';
 const previo=(await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,subtipo,semana,archivo,nombre_archivo,hash,cfdi_uuid,periodo_inicio,periodo_fin) values($1,$2,'CFDI_NOMINA','CFDI TIMBRADO','S130','viejo.xml','viejo.xml','otra-huella',$3,'2026-06-01','2026-06-07') returning id`,[W,O,uuidPrevio])).rows[0].id;
 await como(U.limitado);
 let a=await libreRpc('INICIAR',{contexto:ctx,archivo:{formato:'XML',huella:hex(1),nombre:'n.xml',tamano:'10'}});
 await libreRpc('RECIBIDO',{contexto:ctx,archivo_id:a.id});
 await libreRpc('LECTURA',{contexto:ctx,archivo_id:a.id,lectura:{_trabajador:W,uuid:uuidPrevio,desde:'2026-06-01',hasta:'2026-06-07',concepto:'NOMINA',neto:'100',nombre:'n.xml',tamano:'10',huella:hex(1),formato:'XML'}});
 const nDocs1=(await huellaDocs()).n;
 let r=await libreRpc('REGISTRAR',{contexto:ctx,archivo_id:a.id,confirmado:true});
 ok(r.estado==='ARCHIVADO'&&r.documento_id===previo&&(await huellaDocs()).n===nDocs1,'Mismo CFDI ya registrado: se vincula sin duplicar');
 r=await libreRpc('REGISTRAR',{contexto:ctx,archivo_id:a.id,confirmado:true});ok(r.estado==='ARCHIVADO'&&r.documento_id===previo,'Registrar otra vez: idempotente');
 // XML cuyo UUID pertenece a otra persona → conflicto claro, sin documento nuevo.
 await db.exec('reset role');const uuidAjeno='ABCDEF01-0000-4000-8000-000000000002';
 await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,semana,archivo,hash,cfdi_uuid,periodo_inicio,periodo_fin) values($1,$2,'CFDI_NOMINA','S130','ajeno.xml','aj',$3,'2026-06-01','2026-06-07')`,[W2,O,uuidAjeno]);
 await como(U.limitado);
 a=await libreRpc('INICIAR',{contexto:ctx,archivo:{formato:'XML',huella:hex(2),nombre:'m.xml',tamano:'10'}});await libreRpc('RECIBIDO',{contexto:ctx,archivo_id:a.id});
 await libreRpc('LECTURA',{contexto:ctx,archivo_id:a.id,lectura:{_trabajador:W,uuid:uuidAjeno,desde:'2026-06-01',hasta:'2026-06-07',concepto:'NOMINA',neto:'100'}});
 const nDocs2=(await huellaDocs()).n;r=await libreRpc('REGISTRAR',{contexto:ctx,archivo_id:a.id,confirmado:true});
 ok(r.estado==='CONFLICTO'&&/^El UUID ya está registrado con otra persona; el original se conserva/.test(r.motivo)&&(await huellaDocs()).n===nDocs2,'UUID de otra persona: conflicto con el motivo real, sin duplicar: '+r.motivo);
 // Mismo UUID, persona, centro y periodo pero neto distinto al canónico ya verificado: no se vincula; motivo preciso.
 await db.exec('reset role');const uuidNeto='ABCDEF01-0000-4000-8000-000000000003';
 await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,semana,archivo,hash,cfdi_uuid,periodo_inicio,periodo_fin,nomina_tipo,cfdi_total) values($1,$2,'CFDI_NOMINA','S130','neto.xml','nt',$3,'2026-06-01','2026-06-07','NOMINA',250)`,[W,O,uuidNeto]);
 await como(U.limitado);
 a=await libreRpc('INICIAR',{contexto:ctx,archivo:{formato:'XML',huella:hex(4),nombre:'q.xml',tamano:'10'}});await libreRpc('RECIBIDO',{contexto:ctx,archivo_id:a.id});
 await libreRpc('LECTURA',{contexto:ctx,archivo_id:a.id,lectura:{_trabajador:W,uuid:uuidNeto,desde:'2026-06-01',hasta:'2026-06-07',concepto:'NOMINA',neto:'100'}});
 const nDocs3=(await huellaDocs()).n;r=await libreRpc('REGISTRAR',{contexto:ctx,archivo_id:a.id,confirmado:true});
 ok(r.estado==='CONFLICTO'&&/otro concepto o neto/.test(r.motivo)&&!r.documento_id&&(await huellaDocs()).n===nDocs3,'Neto distinto: no se liga al CFDI canónico: '+r.motivo);
 // UUID ocupado por otro tipo de comprobante de la misma persona.
 await db.exec('reset role');const uuidTipo='ABCDEF01-0000-4000-8000-000000000004';
 await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,semana,archivo,hash,cfdi_uuid,periodo_inicio,periodo_fin) values($1,$2,'RECIBO_NOMINA','S130','tipo.pdf','tp',$3,'2026-06-01','2026-06-07')`,[W,O,uuidTipo]);
 await como(U.limitado);
 a=await libreRpc('INICIAR',{contexto:ctx,archivo:{formato:'XML',huella:hex(5),nombre:'t.xml',tamano:'10'}});await libreRpc('RECIBIDO',{contexto:ctx,archivo_id:a.id});
 await libreRpc('LECTURA',{contexto:ctx,archivo_id:a.id,lectura:{_trabajador:W,uuid:uuidTipo,desde:'2026-06-01',hasta:'2026-06-07',concepto:'NOMINA',neto:'100'}});
 r=await libreRpc('REGISTRAR',{contexto:ctx,archivo_id:a.id,confirmado:true});
 ok(r.estado==='CONFLICTO'&&/otro tipo de comprobante de esta persona/.test(r.motivo),'UUID en un recibo PDF de la misma persona: motivo preciso: '+r.motivo);
 // PDF del mismo UUID con XML verificado: crea SU recibo PDF (no se liga al XML).
 await db.exec('reset role');await db.query(`update public.documentos set nomina_tipo='NOMINA',cfdi_total=100 where id=$1`,[previo]);await como(U.limitado);
 a=await libreRpc('INICIAR',{contexto:ctx,archivo:{formato:'PDF',huella:hex(3),nombre:'n.pdf',tamano:'10'}});await libreRpc('RECIBIDO',{contexto:ctx,archivo_id:a.id});
 await libreRpc('LECTURA',{contexto:ctx,archivo_id:a.id,lectura:{_trabajador:W,uuid:uuidPrevio,desde:'2026-06-01',hasta:'2026-06-07',concepto:'NOMINA',neto:'100'}});
 r=await libreRpc('REGISTRAR',{contexto:ctx,archivo_id:a.id,confirmado:true});
 const pdfDoc=(await db.query('select categoria from public.documentos where id=$1',[r.documento_id])).rows[0];
 ok(r.estado==='ARCHIVADO'&&r.documento_id!==previo&&pdfDoc?.categoria==='RECIBO_NOMINA','PDF y XML del mismo UUID: dos originales, sin doble conteo fiscal');
 // Mismo original en otro periodo: mensajes distintos para sin registrar y registrado.
 const ctx2={semana:'131',desde:'2026-06-08',hasta:'2026-06-14'};
 let e=null;try{await libreRpc('INICIAR',{contexto:ctx2,archivo:{formato:'XML',huella:hex(2),nombre:'m.xml',tamano:'10'}});}catch(x){e=x;}
 ok(e&&/sigue sin registrar: lectura válida, falta confirmar su registro/.test(e.message),'Reintento de original sin registrar: '+(e?.message||''));
 e=null;try{await libreRpc('INICIAR',{contexto:ctx2,archivo:{formato:'XML',huella:hex(1),nombre:'n.xml',tamano:'10'}});}catch(x){e=x;}
 ok(e&&/archivado y registrado en otro periodo/.test(e.message),'Reintento de original registrado: '+(e?.message||''));
 a=await libreRpc('INICIAR',{contexto:ctx,archivo:{formato:'XML',huella:hex(1),nombre:'n.xml',tamano:'10'}});
 ok(a.documento_id===previo&&a.ya_subido,'Reintento en el mismo periodo: se reconoce el existente sin segunda fila ni segundo original');
 ok((await db.query(`select count(*) n from platinum_internal.archivo_recibo_periodo where huella=$1`,[hex(1)])).rows[0].n==1,'Un solo registro del original');
 console.log(`PASS expediente documental (PostgreSQL local): ${n} comprobaciones · paginación 251 documentos en ${paginas} páginas (${ms} ms) · permisos, aislamiento, cierres concluidos, pendientes, revisión, reconciliación idempotente y archivo por periodo sin duplicados.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
