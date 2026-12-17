// Cheques de nómina de semanas anteriores al primer cierre del centro (17/12/2026), en PostgreSQL local (PGlite) con las
// funciones privadas tal como están en producción (mismo md5), sus disparadores y datos ficticios:
// 1) antes, «Nuevo cheque» de nómina en una semana sin cierre respondía «La persona no está en la nómina de esa semana»;
// 2) ahora, en una semana terminada, sin cierre y anterior al primer cierre del centro, el cheque nace PENDIENTE por el
//    neto del recibo timbrado verificado, sin lote ni obligación, y se expide al capturar número y consecutivo;
// 3) se bloquea sin recibo timbrado, con transferencia, sin servicio, con otro cheque vigente (no se duplica el pago),
//    con un cancelado reponible o sin administrador; las semanas con cierre, las posteriores al primer cierre, los centros
//    sin cierres y los finiquitos no cambian;
// 4) el disparador de nómina sólo admite esa inserción con la marca del servidor y el recibo revalidado.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const ultima=suf=>fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith(suf)).sort().pop();
const mig=ultima('_cheques_semana_sin_cierre.sql'),repo=ultima('_cheques_reponer_cancelados.sql'),fol=ultima('_cheques_folios_expiden.sql');
const bases=['cheques_reponer_cancelados_base.sql','cheques_folios_base.sql','cheques_semana_sin_cierre_base.sql'].map(n=>path.join(root,'work',n));
if(!mig||!repo||!fol||!bases.every(f=>fs.existsSync(f))){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de cheques de semanas sin cierre requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
const SOPORTE=require('./soporte_cheques_operar_pg.cjs');
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'66000000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA=u(1),SIN=u(2),ACTOR=u(3),W=i=>u(100+i);
// Producción vigente (17/12/2026) de las funciones que intervienen.
const PROD={cheque_crear_resumen:'09879014d2a38e0f4da2b288c696b6ff',control_cheque_crear:'b05377525f4a72e3972dbed8760418e9',pagos_nomina_guardar:'c3cc882d88b90bf528864de04bf7e733',
 validar_neto_cheque_noi:'fb51a3aed4fda7b502757f322dcf11a0',es_captura_cheque_existente:'2cd8fe098244f0e3520f1eb711bc3e6f',cheque_reposicion_cancelado_motivo:'4181f31a24a4d69ed6871b5360064b0e',
 cheque_capturar_folios:'c6038037fdc2ea0bc4c28e89c044e92a',cheque_expedir:'1243c494350456bdba2ed4a7653e3bb9',control_cheque_operar:'9ecda59fc5f3e2a43335fdef972ac81e',
 es_reposicion_cheque:'89b3a72d97e6ef262ee81e125a41cd53',cheque_estado_fisico:'5a5d25a4d15d5e7050e5a2d249f4638a',reposicion_contexto_validar:'485d6482994fc93b39c9f088c8c5d132',
 control_proteger_cheque_finiquito:'f3967b10ce4cb9614bc9d308d0c65eb1',cheque_excepcion_sin_reposicion_trg:'f7c421659d25a6b78b49a9f9b1d15fb1',
 control_bloquear_cheque_sin_servicio:'f06921bebb8f6864e957e2620b980518',fn_cheque_unico_por_semana:'94c8347a03e9ac85ca4f8990838934db',
 es_correccion_folios:'44374875e93ca6520e54d8109f5ae76b'};
const sinGuardas=s=>s.replace(/do \$g\$[\s\S]*?end \$g\$;/g,'');
(async()=>{
 const db=new PGlite();
 await db.exec(SOPORTE.ESQUEMA);
 await db.exec(`grant usage on schema platinum_internal to authenticated;
  alter table public.trabajadores add column puesto text default '',add column curp text default '';
  alter table public.control_lotes_cheques_nomina add column clave_idempotencia uuid,add column huella_fuentes text,add column motivo text,add column confirmado_por uuid;
  create table platinum_internal.cheque_creacion_operaciones(operacion_id uuid primary key,obra_id uuid,semana integer,trabajador_id uuid,concepto text,cheque_id uuid,obligacion_id uuid,resultado jsonb,actor_id uuid,creado_en timestamptz default now());
  create table public.control_prerregistros_cheque(id uuid primary key default gen_random_uuid(),trabajador_id uuid,concepto text,estado text,cheque_id uuid,obligacion_id uuid,cierre_id uuid,importe_confirmado numeric,fuente_confirmada jsonb,actualizado_en timestamptz);
  create table public.control_eventos_integracion(obra_id uuid,modulo text,tabla text,entidad_id text,accion text,actor_id uuid);
  create table platinum_internal.prueba_revision(obra_id uuid,semana integer,fila jsonb);
  create table platinum_internal.cheque_operaciones(id uuid primary key,accion text not null,cheque_id uuid,actor_id uuid,datos jsonb,resultado jsonb,creado_en timestamptz default now());
  create table platinum_internal.prueba_conflicto(trabajador_id uuid primary key);
  create function public.app_es_vip() returns boolean language sql stable as $$select false$$;
  create function public.app_rol() returns text language sql stable as $$select coalesce(nullif(current_setting('prueba.rol',true),''),'ADMIN')$$;
  create or replace function public.control_es_admin_cierre() returns boolean language sql stable as $$select coalesce(nullif(current_setting('prueba.admin',true),''),'true')::boolean$$;
  create or replace function platinum_internal.cheque_transferencia_conflicto(o uuid,t uuid,s integer,tp text,imp numeric) returns boolean language sql stable as $$select exists(select 1 from platinum_internal.prueba_conflicto c where c.trabajador_id=t)$$;
  create or replace function platinum_internal.periodo_fechas(o uuid,s integer) returns jsonb language sql stable as $$select jsonb_build_object('desde',(date '2026-03-30'+(s-1)*7)::text,'hasta',(date '2026-03-30'+(s-1)*7+6)::text)$$;
  create function platinum_internal.pagos_revision(o uuid,sem integer) returns jsonb language sql stable as $$select jsonb_build_object('filas',coalesce((select jsonb_agg(f.fila) from platinum_internal.prueba_revision f where f.obra_id=o and f.semana=sem),'[]'::jsonb))$$;
  create function platinum_internal.diagnostico(c uuid,t uuid) returns jsonb language sql stable as $$select '{"pendientes":0,"fuera_snapshot":0,"filas":[]}'::jsonb$$;
  create function platinum_internal.finiquito_transferencia_importada(o uuid,t uuid,s integer,imp numeric) returns boolean language sql stable as $$select false$$;
  create function platinum_internal.pago_concepto_compatible(p uuid,c jsonb,t text) returns boolean language sql stable as $$select true$$;
  create function platinum_internal.pagos_fecha_corte(o uuid,s integer) returns timestamptz language sql stable as $$select now()-interval '1 day'$$;
  create function platinum_internal.sin_servicio(p_obra uuid,p_trabajador uuid,p_semana integer) returns boolean language sql stable as
   $$select exists(select 1 from public.control_altas_bajas_cortas a where a.obra_id=p_obra and a.trabajador_id=p_trabajador and a.semana=p_semana and a.estado_servicio<>'CON_SERVICIO')$$;`);
 await db.exec(fs.readFileSync(bases[0],'utf8'));
 await db.exec(sinGuardas(fs.readFileSync(path.join(dir,repo),'utf8')));
 await db.exec(fs.readFileSync(bases[1],'utf8'));
 await db.exec(fs.readFileSync(path.join(dir,fol),'utf8'));
 await db.exec(fs.readFileSync(bases[2],'utf8'));
 const huella=async()=>Object.fromEntries((await db.query(`select p.proname,md5(pg_get_functiondef(p.oid)) h from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname in('public','platinum_internal') and p.proname=any($1)`,[Object.keys(PROD)])).rows.map(r=>[r.proname,r.h]));
 eq(await huella(),PROD,'Las funciones de la prueba son las de producción');
 await SOPORTE.disparadores(db);

 // Datos ficticios: un centro con primer cierre en S24 (y un cierre cancelado en S5) y otro centro sin cierres.
 await db.query("insert into public.obras values($1,'CENTRO FICTICIO','EMP'),($2,'CENTRO SIN CIERRES','EMP')",[OBRA,SIN]);
 for(let i=1;i<=11;i++)await db.query("insert into public.trabajadores(id,obra_id,no_trab,primer_apellido,segundo_apellido,nombres,estatus,contratista,puesto,curp) values($1,$2,$3,'PERSONA',$4,'PRUEBA','BAJA','CONTRATISTA FICTICIO','AYUDANTE','XEXX010101HNEXXXA4')",[W(i),i===11?SIN:OBRA,800+i,'S'+i]);
 await db.query(`insert into public.control_cierres_nomina(id,obra_id,semana,estado,snapshot,archivo_noi) values($1,$2,24,'PAGADO','{"desde":"2026-09-07","hasta":"2026-09-13"}','noi.xlsx'),($3,$2,5,'CANCELADO','{}','')`,[u(401),OBRA,u(402)]);
 const respaldo=(i,s,neto,cfdi=true)=>db.query("insert into platinum_internal.prueba_respaldo values($1,$2::integer,'NOMINA',jsonb_build_object('estado','COINCIDE','neto',$3::numeric,'origen','Recibo PDF timbrado S'||$2::integer,'cfdi_prioritario',$4::boolean,'documentos_fiscales',jsonb_build_array(jsonb_build_array(jsonb_build_object('uuid','AAAAAAAA-0000-4000-8000-00000000000'||$5,'neto',$3::numeric,'pdf',true)))))",[W(i),s,neto,cfdi,String(i%10)]);
 await respaldo(1,13,2466.71);await respaldo(2,17,2443.71);await respaldo(4,17,2400.26,false);await respaldo(5,17,2400.26);await respaldo(6,17,2400.26);
 await respaldo(7,30,2400.26);await respaldo(7,24,2400.26);await respaldo(8,13,2400.26);await respaldo(9,12,2400.26);await respaldo(10,5,2443.71);await respaldo(10,6,2443.71);await respaldo(11,5,2443.71);
 await db.query("insert into public.pagos(id,obra_id,trabajador_id,semana,estado,importe,medio,folio_lote,fecha_pago) values($1,$2,$3,'S17','EXITOSO',2400.26,'TRANSFERENCIA','LOTE FICTICIO','2026-07-25')",[u(501),OBRA,W(5)]);
 await db.query("insert into public.control_altas_bajas_cortas values($1,$2,17,2026,'SIN_SERVICIO')",[W(6),OBRA]);
 await db.exec('alter table public.cheques disable trigger user');
 const sembrar=(id,i,sem,estatus,importe,folio)=>db.query(`insert into public.cheques(id,obra_id,trabajador_id,no_trab,nombre,semana,importe,tipo_pago,num_cheque,consecutivo,estatus,creado_por,created_at,updated_at)
  values($1,$2,$3,$4,'PERSONA FICTICIA',$5,$6,'CHEQUE',$7,$8,$9,'captura histórica',now()-interval '200 days',now()-interval '190 days')`,[id,OBRA,W(i),800+i,'S'+sem,importe,folio,folio?'C-'+folio:'',estatus]);
 await sembrar(u(201),2,17,'ENTREGADO',2443.71,'7001');await sembrar(u(202),2,17,'CANCELADO',2443.71,'7002');await sembrar(u(203),9,12,'CANCELADO',2400.26,'7003');
 await db.exec('alter table public.cheques enable trigger user');
 await db.query("select set_config('prueba.uid',$1,false)",[ACTOR]);

 const falla=async(fn,re,m)=>{try{await fn();}catch(e){ok(re.test(e.message),m+': '+e.message);return e;}assert.fail(m+': no falló');};
 let opn=0;const nuevaOp=()=>u(900+(++opn));
 const crear=async(accion,i,s,extra={})=>(await db.query('select public.control_cheque_crear($1,$2::jsonb) r',[accion,JSON.stringify({obra_id:extra.obra||OBRA,trabajador_id:W(i),semana:s,concepto:extra.concepto||'NOMINA',...extra.datos})])).rows[0].r;
 const preparar=(i,s,extra)=>crear('PREPARAR',i,s,extra);
 const confirmar=async(i,s,extra={})=>{const p=extra.huella?null:await preparar(i,s,extra);return crear('CONFIRMAR',i,s,{...extra,datos:{huella:extra.huella||p.huella,motivo:'Cheque de nómina pendiente de una semana sin cierre (ficticio)',operacion_id:extra.op||nuevaOp(),...extra.datos}});};
 const codigos=r=>(r.bloqueos||[]).map(b=>b.codigo);
 const cheques=async(i,s)=>(await db.query("select * from public.cheques where trabajador_id=$1 and semana=$2 and not coalesce(eliminado,false) order by created_at",[W(i),'S'+s])).rows;

 // 1) Antes: una semana sin cierre no admite el cheque de nómina aunque exista recibo timbrado.
 let r=await preparar(1,13);
 eq([codigos(r),r.bloqueos[0].mensaje,r.importe,r.ruta],[['SIN_OBLIGACION'],'La persona no está en la nómina de esa semana',null,undefined],'Antes: semana sin cierre sin obligación');
 await falla(()=>confirmar(1,13),/no está en la nómina/,'Antes: no se crea');

 // Migración (con su guarda md5: las definiciones son las de producción).
 await db.exec(fs.readFileSync(path.join(dir,mig),'utf8'));
 const despues=await huella();
 ok(['cheque_crear_resumen','control_cheque_crear','pagos_nomina_guardar'].every(k=>despues[k]!==PROD[k]),'Tres funciones reemplazadas');
 eq(Object.fromEntries(Object.entries(despues).filter(([k])=>!['cheque_crear_resumen','control_cheque_crear','pagos_nomina_guardar'].includes(k))),
  Object.fromEntries(Object.entries(PROD).filter(([k])=>!['cheque_crear_resumen','control_cheque_crear','pagos_nomina_guardar'].includes(k))),'El resto sin cambios');
 await falla(()=>db.exec(fs.readFileSync(path.join(dir,mig),'utf8')),/cambió; revisa/,'La guarda impide reaplicar sobre otra definición');

 // 2) Semana anterior al primer cierre con recibo timbrado: se crea PENDIENTE por el neto del recibo.
 r=await preparar(1,13);
 eq([codigos(r),r.importe,r.ruta,r.obligacion,r.puede_confirmar,r.puede_crear],[[],2466.71,'SEMANA_SIN_CIERRE',null,true,true],'Resumen: importe del recibo, sin obligación');
 ok(/semana sin cierre/.test(r.fuente)&&r.fuente_detalle.estado_revision==='SEMANA_SIN_CIERRE'&&r.fuente_detalle.documentos.length===1,'Fuente: recibo timbrado de la semana sin cierre');
 ok(/primer cierre/.test(r.aviso),'Aviso explica la ruta');
 await falla(()=>crear('CONFIRMAR',1,13,{datos:{huella:r.huella,motivo:'Cheque de nómina pendiente (ficticio)',operacion_id:nuevaOp(),importe:9999}}),/importe no se captura/,'El importe no se captura');
 await falla(()=>crear('CONFIRMAR',1,13,{datos:{huella:'x'.repeat(64),motivo:'Cheque de nómina pendiente (ficticio)',operacion_id:nuevaOp()}}),/resumen cambió/,'Huella distinta');
 const op1=nuevaOp(),c1=await confirmar(1,13,{op:op1});
 eq([c1.estado,c1.creado,c1.obligacion_id,c1.lote_id,c1.cheque.importe,c1.cheque.estatus,c1.cheque.tipo_pago,c1.cheque.origen,c1.cheque.semana],['CREADO',true,null,null,2466.71,'PENDIENTE','CHEQUE','MANUAL','S13'],'Cheque PENDIENTE creado');
 let q=(await cheques(1,13));eq(q.length,1,'Un solo cheque');q=q[0];
 eq([q.lote_nomina_id,q.obligacion_id,q.cierre_id,q.no_trab,q.nombre,q.periodo,q.creado_por],[null,null,null,801,'PERSONA S1 PRUEBA','2026-06-22 – 2026-06-28','conta@prueba.test'],'Sin lote ni obligación; datos de la persona y periodo');
 ok(q.observaciones.startsWith('SEMANA SIN CIERRE · RECIBO TIMBRADO · '),'Observación de la ruta');
 const aud=(await db.query("select datos from platinum_internal.prueba_auditoria where id=$1 and accion='CHEQUE_CREAR_MANUAL'",[q.id])).rows;
 eq([aud.length,aud[0].datos.fuente.estado_revision,aud[0].datos.importe],[1,'SEMANA_SIN_CIERRE',2466.71],'Auditoría con la fuente');
 eq((await db.query("select count(*)::int c from public.control_eventos_integracion where entidad_id=$1 and accion='CREAR_MANUAL'",[q.id])).rows[0].c,1,'Evento de integración');
 eq((await db.query('select count(*)::int c from public.control_lotes_cheques_nomina')).rows[0].c,0,'No inventa lote');
 const rep=await confirmar(1,13,{op:op1});eq([rep.repetida,(await cheques(1,13)).length],[true,1],'Reintento con la misma operación: mismo resultado');
 r=await preparar(1,13);eq([r.cheque_activo?.id,r.puede_confirmar],[q.id,false],'Ya no se ofrece otro');
 eq((await confirmar(1,13)).estado,'CHEQUE_EXISTENTE','Otra operación no duplica');eq((await cheques(1,13)).length,1,'Sigue un cheque');

 // Captura de número y consecutivo: se expide validando el neto del recibo.
 const fila=async id=>(await db.query('select *,updated_at::text version from public.cheques where id=$1',[id])).rows[0];
 const capturar=async(id,num,con)=>{const x=await fila(id);return(await db.query('select public.control_cheque_operar($1,$2::jsonb) r',['CAPTURAR_FOLIOS',JSON.stringify({cheque_id:id,version:x.version,operacion_id:nuevaOp(),num_cheque:num,consecutivo:con})])).rows[0].r;};
 const e1=await capturar(q.id,'90000001','0000901');
 eq([e1.estado,e1.cheque.estatus,(await fila(q.id)).estatus,(await fila(q.id)).importe],['EXPEDIDO','EXPEDIDO','EXPEDIDO','2466.71'],'Folios capturados: EXPEDIDO por el neto del recibo');
 eq((await db.query('select count(*)::int c from public.control_pago_aplicaciones')).rows[0].c,0,'No inventa obligación ni aplicación');

 // Si el recibo cambia antes de capturar folios, no se expide.
 const c10=await confirmar(10,5);eq([c10.estado,c10.cheque.importe],['CREADO',2443.71],'Semana con cierre cancelado: también previa al primer cierre');
 await db.query("update platinum_internal.prueba_respaldo set respaldo=respaldo||'{\"neto\":2400.26}' where trabajador_id=$1 and semana=5",[W(10)]);
 await falla(()=>capturar(c10.cheque.id,'90000010','0000910'),/No se guardaron los folios.*(neto|recibo|NOI)/i,'Expedición exige el neto vigente del recibo');
 eq((await fila(c10.cheque.id)).estatus,'PENDIENTE','Sigue PENDIENTE');

 // 3) Bloqueos.
 r=await preparar(2,17);eq([r.cheque_activo?.estatus,r.puede_confirmar],['ENTREGADO',false],'Ya pagado con cheque entregado: no se ofrece otro');
 const dup=await confirmar(2,17);eq([dup.estado,dup.creado,(await cheques(2,17)).filter(x=>x.estatus!=='CANCELADO').length],['CHEQUE_EXISTENTE',false,1],'No se duplica el pago');
 r=await preparar(3,17);eq([codigos(r),r.importe],[['RESPALDO_NO_COINCIDE'],null],'Sin recibo: bloqueado');ok(/recibo de nómina timbrado/.test(r.bloqueos[0].mensaje),'Explica que falta el recibo timbrado');
 await falla(()=>confirmar(3,17,{huella:r.huella}),/recibo de nómina timbrado/,'Sin recibo no se crea');
 r=await preparar(4,17);eq([codigos(r),r.importe],[['RESPALDO_NO_COINCIDE'],null],'Recibo leído sin timbrado verificado: bloqueado');ok(/timbrado \(UUID\)/.test(r.bloqueos[0].mensaje),'Explica el timbrado');
 r=await preparar(5,17);eq(codigos(r),['TRANSFERENCIA_REGISTRADA'],'Con transferencia exitosa: bloqueado');
 r=await preparar(6,17);eq(codigos(r),['SIN_SERVICIO'],'Sin servicio: bloqueado');
 r=await preparar(9,12);eq(codigos(r),['CHEQUE_CANCELADO_REPONIBLE'],'Cancelado reponible: usar Reponer');ok(/7002|7003/.test(r.bloqueos[0].mensaje)&&/Reponer/.test(r.bloqueos[0].mensaje),'Indica el cheque cancelado');
 await db.query("select set_config('prueba.admin','false',false),set_config('prueba.rol','CONTADOR',false)");
 r=await preparar(8,13);eq([codigos(r),r.importe],[['HISTORICO_REQUIERE_ADMIN'],2400.26],'Contabilidad: la semana histórica requiere al administrador');
 await falla(()=>confirmar(8,13,{huella:r.huella}),/administrador/,'Sin administrador no se crea');
 await db.query("select set_config('prueba.admin','true',false),set_config('prueba.rol','ADMIN',false)");
 const p8=await preparar(8,13);eq(codigos(p8),[],'Con administrador sí');
 const marca=await db.transaction(async tx=>{const c=(await tx.query('select public.control_cheque_crear($1,$2::jsonb) r',['CONFIRMAR',JSON.stringify({obra_id:OBRA,trabajador_id:W(8),semana:13,concepto:'NOMINA',
   huella:p8.huella,motivo:'Cheque de nómina pendiente (ficticio)',operacion_id:nuevaOp()})])).rows[0].r;
  return [c.estado,(await tx.query("select current_setting('platinum.cheque_sin_cierre',true) m")).rows[0].m];});
 eq(marca,['CREADO',''],'Creado por el administrador; la marca del servidor se limpia dentro de la transacción');
 // Sin cambio: semana posterior al primer cierre, semana con cierre, centro sin cierres y finiquito.
 for(const [i,s,obra,m] of [[7,30,OBRA,'Posterior al primer cierre'],[7,24,OBRA,'Semana con cierre'],[11,5,SIN,'Centro sin cierres']]){
  r=await preparar(i,s,{obra});eq([codigos(r),r.bloqueos[0].mensaje,r.ruta,r.importe],[['SIN_OBLIGACION'],'La persona no está en la nómina de esa semana',undefined,null],m+': sin cambio');
 }
 r=await preparar(1,13,{concepto:'FINIQUITO'});eq([codigos(r),r.ruta],[['SIN_OBLIGACION'],undefined],'Finiquito sin cambio');

 // 4) El disparador sólo admite la inserción del servidor con el recibo revalidado.
 const insertar=(id,i,s,imp,marca)=>db.transaction(async tx=>{if(marca)await tx.query("select set_config('platinum.cheque_sin_cierre',$1,true)",[marca]);
  await tx.query("insert into public.cheques(id,obra_id,trabajador_id,no_trab,nombre,semana,importe,tipo_pago,estatus,origen_generacion) values($1,$2,$3,$4,'PERSONA FICTICIA',$5,$6,'CHEQUE','PENDIENTE','MANUAL')",[id,OBRA,W(i),800+i,'S'+s,imp]);});
 await falla(()=>insertar(u(301),10,6,2443.71,null),/pago pendiente|lote/,'Sin marca del servidor');
 await falla(()=>insertar(u(302),10,6,2443.71,u(999)),/pago pendiente|lote/,'Marca de otro cheque');
 await falla(()=>insertar(u(303),10,6,2443.70,u(303)),/pago pendiente|lote/,'Importe distinto del recibo');
 await falla(()=>insertar(u(304),7,30,2400.26,u(304)),/pago pendiente|lote/,'Semana posterior al primer cierre');
 await falla(()=>insertar(u(305),5,17,2400.26,u(305)),/pago pendiente|lote/,'Con transferencia');
 eq((await db.query('select count(*)::int c from public.cheques where id=any($1)',[[301,302,303,304,305].map(u)])).rows[0].c,0,'Nada insertado');
 await insertar(u(306),10,6,2443.71,u(306));eq((await fila(u(306))).estatus,'PENDIENTE','Control: con la marca y el recibo vigente sí se admite (cada caso anterior falla por su condición)');
 await db.exec('set role authenticated');
 await falla(()=>db.query('select platinum_internal.semana_previa_a_cierres($1,13)',[OBRA]),/permission denied/,'Función interna no expuesta');
 await falla(()=>db.query('select platinum_internal.cheque_semana_sin_cierre_valido(null::public.cheques)'),/permission denied/,'Validación interna no expuesta');
 await db.exec('reset role');
 console.log(`PASS ${n} controles de cheques de nómina en semanas previas al primer cierre: recibo timbrado como único respaldo, sin lote ni obligación, expedición validada, bloqueos (duplicado, transferencia, servicio, reponible, administrador) y disparador con marca del servidor.`);
 await db.close();
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
