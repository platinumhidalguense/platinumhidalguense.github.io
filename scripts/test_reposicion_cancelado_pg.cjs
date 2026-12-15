// Reposición de cheques ya cancelados (15/12/2026), en PostgreSQL local (PGlite) con las funciones privadas tal como
// están en producción (mismo md5) y datos ficticios:
// 1) antes del cambio un cheque CANCELADO sin reposición no podía reponerse;
// 2) ahora se repone sin volver a cancelarlo, por el neto respaldado (p. ej. el CFDI corrige un centavo), con folios
//    nuevos y expedición validada; el importe de la reposición queda fijo;
// 3) no se repone una excepción registrada, un sustituido por transferencia, un cheque con otro vigente, uno ya repuesto
//    o uno cuya obligación ya está pagada; sin respaldo fiscal se explica qué falta;
// 4) la cancelación con reposición de un cheque expedido no cambia;
// 5) «Nuevo cheque» de finiquito sin obligación indica usar Reponer en el cheque cancelado.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const ultima=suf=>fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith(suf)).sort().pop();
const mig=ultima('_cheques_reponer_cancelados.sql'),base=path.join(root,'work/cheques_reponer_cancelados_base.sql');
if(!mig||!fs.existsSync(base)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de reposición de cancelados requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'63000000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA=u(1),ACTOR=u(2),W=i=>u(100+i);
const PROD={cheque_marca:'5338ab8b45ee3473b8b75378c6c479eb',cheque_marcar:'9ab2ce02bd1731ace43d112bc4ece24b',es_reposicion_cheque:'89b3a72d97e6ef262ee81e125a41cd53',
 reposicion_contexto_igual:'f86509ee878ef9b50016f519aedfc3a5',reposicion_instrumento_permitida:'3556d81866716bac5b6ee778e61455c8',reposicion_contexto_validar:'485d6482994fc93b39c9f088c8c5d132',
 reposicion_cancelacion_permitida:'d9e315fc09281f1abbea957136b2fb01',reposicion_cancelar_guard:'d3759e5dd8e037b7ae944baf0c5e7482',cheque_permisos:'f78f973abdda34c03ed288bc692919e8',
 cancelar_reponer_cheque:'749edc4b9bce7b39490148489d948495',control_cancelar_reponer_cheque:'8521dc619f13fd2f8fbc39638d4d99da',cheque_reposicion_bloqueo:'9af9fa166c4986199c95f5fb877048ca',
 cheque_reposicion_enlazar:'e797d322b79f3d3312a5974af7186d19',validar_neto_cheque_noi:'fb51a3aed4fda7b502757f322dcf11a0',es_captura_cheque_existente:'2cd8fe098244f0e3520f1eb711bc3e6f',
 cheque_excepcion_sin_reposicion_trg:'f7c421659d25a6b78b49a9f9b1d15fb1',fn_cheque_unico_por_semana:'94c8347a03e9ac85ca4f8990838934db',control_proteger_cheque_finiquito:'f3967b10ce4cb9614bc9d308d0c65eb1',
 control_bloquear_cheque_sin_servicio:'f06921bebb8f6864e957e2620b980518',cheque_estado_fisico:'5a5d25a4d15d5e7050e5a2d249f4638a',pagos_nomina_guardar:'c3cc882d88b90bf528864de04bf7e733',
 cheque_importe_permiso:'d5fc273c55e8d0f4872e0be2ad335b64',cheque_crear_resumen:'3243feee1980be70062e064b9d29baaa'};
const sinGuardas=s=>s.replace(/do \$g\$[\s\S]*?end \$g\$;/g,'');
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema platinum_internal;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('prueba.uid',true),'')::uuid$$;
 create function auth.email() returns text language sql stable as $$select 'conta@prueba.test'$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email','conta@prueba.test')$$;
 create function public.norm_semana(p_semana text) returns integer language sql immutable as $f$select nullif(regexp_replace(coalesce(p_semana,''), '\\D', '', 'g'), '')::int$f$;
 create function public.app_registrado() returns boolean language sql stable as $$select auth.uid() is not null$$;
 create function public.app_puede_escribir() returns boolean language sql stable as $$select auth.uid() is not null$$;
 create function public.app_ve_obra(o uuid) returns boolean language sql stable as $$select true$$;
 create function public.control_puede_eliminar_cheques() returns boolean language sql stable as $$select true$$;
 create function public.control_es_admin_cierre() returns boolean language sql stable as $$select true$$;
 create table public.obras(id uuid primary key,nombre text,empresa_codigo text);
 create table public.trabajadores(id uuid primary key,obra_id uuid,no_trab integer,primer_apellido text,segundo_apellido text,nombres text,estatus text,contratista text,eliminado boolean default false,fecha_baja date);
 create table public.cheques(id uuid primary key default gen_random_uuid(),obra_id uuid,trabajador_id uuid,no_trab integer,contratista text default '',nombre text,puesto text default '',curp text default '',
  semana text default '',periodo text default '',importe numeric,tipo_pago text default 'CHEQUE',num_cheque text default '',consecutivo text default '',estatus text default 'PENDIENTE',observaciones text default '',
  creado_por text default '',actualizado_por text default '',created_at timestamptz default now(),updated_at timestamptz default now(),eliminado boolean default false,eliminado_por text,eliminado_en timestamptz,
  motivo_eliminado text,cierre_id uuid,origen_generacion text default 'MANUAL',lote_nomina_id uuid,reemplaza_cheque_id uuid,obligacion_id uuid);
 create unique index cheques_reposicion_activa_unica on public.cheques(reemplaza_cheque_id) where reemplaza_cheque_id is not null and not coalesce(eliminado,false) and estatus<>'CANCELADO';
 create table public.control_cierres_nomina(id uuid primary key,obra_id uuid,semana integer,estado text,snapshot jsonb default '{}',archivo_noi text);
 create table public.control_flujo_cierres(cierre_id uuid primary key,obra_id uuid,sucio boolean default false,version_id uuid);
 create table public.control_obligaciones_pago(id uuid primary key,obra_id uuid,trabajador_id uuid,semana integer,tipo text,importe numeric,vigente boolean default true,cierre_id uuid,version_id uuid,metodo text default 'CHEQUE');
 create table public.control_evidencias_pago(id uuid primary key,cheque_id uuid,pago_id uuid);
 create table public.control_pago_aplicaciones(id uuid primary key,obligacion_id uuid,evidencia_id uuid,importe numeric,retirado_en timestamptz,retirado_por uuid,motivo_retiro text,created_at timestamptz default now());
 create table public.pagos(id uuid primary key,obra_id uuid,trabajador_id uuid,semana text,estado text,importe numeric,medio text,folio_lote text,fecha_pago date,banco_contexto jsonb);
 create table public.control_finiquitos_transferencia(id uuid primary key default gen_random_uuid(),obra_id uuid,trabajador_id uuid,semana integer,anio integer,estado text,importe numeric,pago_id uuid,cheque_id uuid);
 create table public.reunion_cheques_entrega(cheque_id uuid,entregado boolean);
 create table public.control_altas_bajas_cortas(trabajador_id uuid,obra_id uuid,semana integer,anio integer,estado_servicio text);
 create table public.control_lotes_cheques_nomina(id uuid primary key,obra_id uuid,semana integer,detalle jsonb);
 create table platinum_internal.cheque_reposicion_operaciones(id uuid primary key,original_id uuid not null unique,reemplazo_id uuid not null unique,obra_id uuid not null,actor_id uuid not null,
  creado_en timestamptz not null default now(),completado_en timestamptz,motivo text not null,antes jsonb not null,contexto jsonb not null,estado text not null);
 create table platinum_internal.cheques_excepcion_sin_reposicion(obligacion_id uuid primary key,obra_id uuid not null,trabajador_id uuid not null,semana integer not null,tipo_pago text not null,cierre_id uuid,cheque_id uuid,motivo text not null,creado_en timestamptz not null default now());
 create table platinum_internal.prueba_auditoria(n serial,accion text,id uuid,datos jsonb);
 create table platinum_internal.prueba_respaldo(trabajador_id uuid,semana integer,tipo text,respaldo jsonb);
 create function platinum_internal.autorizar(o uuid,escribir boolean) returns void language sql as $$select null::void$$;
 create function platinum_internal.bloquear(o uuid,s integer) returns void language sql as $$select null::void$$;
 create function platinum_internal.auditar(o uuid,accion text,id uuid,datos jsonb) returns void language sql as $$insert into platinum_internal.prueba_auditoria(accion,id,datos) values(accion,id,datos)$$;
 create function platinum_internal.neto_respaldo(o uuid,t uuid,s integer,tp text,cid uuid default null) returns jsonb language sql stable as $$
  select coalesce((select r.respaldo from platinum_internal.prueba_respaldo r where r.trabajador_id=t and r.semana=s and r.tipo=tp),
   jsonb_build_object('estado','SIN_RESPALDO','error','No hay reporte NOI ni recibo individual verificable de este trabajador, semana y concepto. Importa cualquiera de los dos o completa la lectura del PDF archivado.'))$$;
 create function platinum_internal.cheque_obligacion(q public.cheques) returns public.control_obligaciones_pago language sql stable as $$
  select o.* from public.control_obligaciones_pago o where o.id=q.obligacion_id or(o.vigente and o.obra_id=q.obra_id and o.trabajador_id=q.trabajador_id
   and o.semana=public.norm_semana(q.semana) and o.tipo=case when q.tipo_pago='FINIQUITO' then 'FINIQUITO' else 'NOMINA' end) order by o.id=q.obligacion_id desc limit 1$$;
 create function platinum_internal.cheque_obligacion_candidatos(q public.cheques) returns integer language sql stable as $$
  select count(*)::integer from public.control_obligaciones_pago o where o.vigente and o.obra_id=q.obra_id and o.trabajador_id=q.trabajador_id
   and o.semana=public.norm_semana(q.semana) and o.tipo=case when q.tipo_pago='FINIQUITO' then 'FINIQUITO' else 'NOMINA' end$$;
 create function platinum_internal.obligacion_de(o uuid,s integer,t uuid,c text) returns public.control_obligaciones_pago language sql stable as $$
  select x.* from public.control_obligaciones_pago x where x.vigente and x.obra_id=o and x.semana=s and x.trabajador_id=t and x.tipo=c limit 1$$;
 create function platinum_internal.cheque_transferencia_conflicto(o uuid,t uuid,s integer,tp text,imp numeric) returns boolean language sql stable as $$select false$$;
 create function platinum_internal.banco_cancelacion_permitida(a public.cheques,b public.cheques) returns boolean language sql stable as $$select false$$;
 create function platinum_internal.es_correccion_folios(a public.cheques,b public.cheques) returns boolean language sql stable as $$select false$$;
 create function platinum_internal.cheque_eliminacion_fisica_permitida(a public.cheques,b public.cheques) returns boolean language sql stable as $$select false$$;
 create function platinum_internal.periodo_fechas(o uuid,s integer) returns jsonb language sql stable as $$select jsonb_build_object('desde','2026-06-01','hasta','2026-06-07')$$;
 create function platinum_internal.pagos_ahora() returns timestamptz language sql stable as $$select now()$$;
 create function platinum_internal.pago_concepto(p uuid,c jsonb) returns text language sql stable as $$select 'FINIQUITO'$$;
 create function platinum_internal.prerregistro_resumen(c uuid,t uuid,tp text) returns jsonb language sql stable as $$select null::jsonb$$;
 create function public.fn_touch_updated_at() returns trigger language plpgsql as $$begin new.updated_at:=now();new.actualizado_por:=coalesce(auth.email(),new.actualizado_por,'');return new;end$$;`);
 // Definiciones vigentes del servidor: se exige el mismo md5 que producción antes de probar sobre ellas.
 await db.exec(fs.readFileSync(base,'utf8'));
 const huellas=(await db.query(`select p.proname,md5(pg_get_functiondef(p.oid)) h from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname in('public','platinum_internal') and p.proname=any($1)`,[Object.keys(PROD)])).rows;
 eq(Object.fromEntries(huellas.map(r=>[r.proname,r.h])),PROD,'Las funciones de la prueba son las de producción');
 for(const [t,cuando,fn] of [['a000_cheque_excepcion_sin_reposicion','before insert','platinum_internal.cheque_excepcion_sin_reposicion_trg'],['a0_reposicion_cancelar_guard','before update','platinum_internal.reposicion_cancelar_guard'],
  ['a_cheque_importe_permiso','before update','platinum_internal.cheque_importe_permiso'],['aa_control_estado_fisico','before insert or update','platinum_internal.cheque_estado_fisico'],
  ['ab_reposicion_contexto','before insert or update','platinum_internal.reposicion_contexto_validar'],['b_control_nomina_confirmada','before insert or update','platinum_internal.pagos_nomina_guardar'],
  ['trg_cheque_unico','before insert or update of trabajador_id, semana, tipo_pago, estatus, eliminado','public.fn_cheque_unico_por_semana'],['trg_chq_touch','before update','public.fn_touch_updated_at'],
  ['trg_control_bloquear_cheque_sin_servicio','before insert or update of importe, estatus, trabajador_id, semana, obra_id','public.control_bloquear_cheque_sin_servicio'],
  ['trg_control_validar_neto_cheque_noi','before insert or update','platinum_internal.validar_neto_cheque_noi'],['trg_proteger_cheque_finiquito','before insert or update','public.control_proteger_cheque_finiquito']])
  await db.exec(`create trigger ${t} ${cuando} on public.cheques for each row execute function ${fn}()`);
 // Datos ficticios.
 await db.query("insert into public.obras values($1,'CENTRO FICTICIO','EMP')",[OBRA]);
 for(let i=1;i<=11;i++)await db.query("insert into public.trabajadores(id,obra_id,no_trab,primer_apellido,segundo_apellido,nombres,estatus,contratista) values($1,$2,$3,'PERSONA',$4,'PRUEBA','BAJA','CONTRATISTA FICTICIO')",[W(i),OBRA,900+i,'N'+i]);
 await db.exec('alter table public.cheques disable trigger user');
 const sembrar=async(id,i,sem,tipo,estatus,importe,folio,extra={})=>{await db.query(`insert into public.cheques(id,obra_id,trabajador_id,no_trab,nombre,puesto,contratista,curp,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,observaciones,creado_por,cierre_id,obligacion_id,created_at,updated_at)
  values($1,$2,$3,$4,$5,'AYUDANTE','CONTRATISTA FICTICIO','XEXX010101HNEXXXA4',$6,'PERIODO FICTICIO',$7,$8,$9,$10,$11,$12,'captura histórica',$13,$14,now()-interval '30 days',now()-interval '20 days')`,
  [id,OBRA,W(i),900+i,'PERSONA N'+i+' PRUEBA','S'+sem,importe,tipo,folio,folio?'C-'+folio:'',estatus,extra.obs||'',extra.cierre||null,extra.obligacion||null]);};
 const A=u(201),B=u(202),C=u(203),D=u(204),D2=u(214),E=u(205),F=u(206),H=u(207),I=u(208),J=u(209),K=u(210);
 await sembrar(A,1,23,'FINIQUITO','CANCELADO',634.66,'1001');await sembrar(B,2,10,'FINIQUITO','CANCELADO',572.67,'1002');
 await sembrar(C,3,30,'FINIQUITO','CANCELADO',576.81,'1003',{obligacion:u(303)});await sembrar(D,4,22,'FINIQUITO','CANCELADO',841.34,'1004');await sembrar(D2,4,22,'FINIQUITO','PENDIENTE',737.20,'');
 await sembrar(E,5,15,'FINIQUITO','CANCELADO',30.35,'1005',{obs:'Sustituido por transferencia conciliada (ficticio)'});await sembrar(F,6,5,'FINIQUITO','EXPEDIDO',100.01,'1006');
 await sembrar(H,7,27,'FINIQUITO','CANCELADO',221.32,'1007',{cierre:u(401)});await sembrar(I,8,12,'CHEQUE','CANCELADO',1500,'1008');await sembrar(J,9,9,'FINIQUITO','CANCELADO',645.51,'1009');
 await sembrar(K,10,24,'FINIQUITO','CANCELADO',634.66,'1010');
 await db.exec('alter table public.cheques enable trigger user');
 await db.query("insert into public.control_cierres_nomina(id,obra_id,semana,estado,snapshot,archivo_noi) values($1,$2,27,'TIMBRADO','{\"hasta\":\"2026-07-05\"}','noi.xlsx')",[u(401),OBRA]);
 await db.query("insert into public.control_obligaciones_pago(id,obra_id,trabajador_id,semana,tipo,importe,cierre_id) values($1,$2,$3,30,'FINIQUITO',576.81,null),($4,$2,$5,27,'FINIQUITO',221.32,$6),($7,$2,$8,9,'FINIQUITO',645.51,null)",[u(303),OBRA,W(3),u(307),W(7),u(401),u(309),W(9)]);
 await db.query("insert into platinum_internal.cheques_excepcion_sin_reposicion(obligacion_id,obra_id,trabajador_id,semana,tipo_pago,cheque_id,motivo) values($1,$2,$3,30,'FINIQUITO',$4,'Excepción ficticia autorizada')",[u(303),OBRA,W(3),C]);
 // La obligación de J ya se pagó por banco.
 await db.query("insert into public.pagos(id,obra_id,trabajador_id,semana,estado,importe,medio,fecha_pago) values($1,$2,$3,'S9','EXITOSO',645.51,'TRANSFERENCIA','2026-03-02')",[u(501),OBRA,W(9)]);
 await db.query('insert into public.control_evidencias_pago(id,pago_id) values($1,$2)',[u(502),u(501)]);
 await db.query('insert into public.control_pago_aplicaciones(id,obligacion_id,evidencia_id,importe) values($1,$2,$3,645.51)',[u(503),u(309),u(502)]);
 const coincide=(i,s,tp,neto,origen)=>db.query("insert into platinum_internal.prueba_respaldo values($1,$2,$3,jsonb_build_object('estado','COINCIDE','neto',$4::numeric,'origen',$5::text))",[W(i),s,tp,neto,origen]);
 await coincide(1,23,'FINIQUITO',634.67,'XML timbrado S23');await coincide(6,5,'FINIQUITO',120,'XML timbrado S5');await coincide(7,27,'FINIQUITO',221.32,'NOI S27');
 await coincide(8,12,'NOMINA',1500,'Recibo PDF timbrado S12');await coincide(10,24,'FINIQUITO',634.67,'XML timbrado S24');
 await db.query("select set_config('prueba.uid',$1,false)",[ACTOR]);
 const fila=async id=>(await db.query('select *,updated_at::text version,to_jsonb(c) j from public.cheques c where id=$1',[id])).rows[0];
 const permisos=async id=>(await db.query('select platinum_internal.cheque_permisos(c) p from public.cheques c where id=$1',[id])).rows[0].p;
 const llamar=async(id,accion='PREPARAR',extra={})=>{const q=await fila(id);return(await db.query('select public.control_cancelar_reponer_cheque($1,$2::jsonb) r',[accion,JSON.stringify({cheque_id:id,version:q.version,operacion_id:extra.op||u(600+Math.floor(Math.random()*999)),motivo:'Error de cálculo en el finiquito',confirmacion:'CANCELAR Y CREAR REPOSICION',...extra})])).rows[0].r;};
 const falla=async(fn,re,m)=>{try{await fn();}catch(e){ok(re.test(e.message),m+': '+e.message);return;}assert.fail(m+': no falló');};

 // 1) Antes del cambio: el cancelado sin reposición no se repone.
 const p0=await permisos(A);eq(p0.puede.reponer,false,'Antes: reponer bloqueado');ok(/expedidos o entregados/.test(p0.motivo_bloqueo.reponer),'Antes: motivo histórico');
 await falla(()=>llamar(A),/expedido o entregado/,'Antes: PREPARAR rechazado');

 // Migración (sin la guarda de md5 de producción, ya comprobado arriba).
 await db.exec(sinGuardas(fs.readFileSync(path.join(dir,mig),'utf8')));
 ok((await db.query("select pg_get_functiondef('platinum_internal.cheque_crear_resumen(uuid,integer,uuid,text)'::regprocedure) d")).rows[0].d.includes('usa «Reponer»'),'Nuevo cheque sugiere Reponer');

 // 2) Permisos por caso.
 const pA=await permisos(A);eq(pA.puede.reponer,true,'Cancelado sin reposición: reponer disponible');eq(pA.motivo_bloqueo.cancelar,'Ya está cancelado');eq(pA.puede.capturar,false,'Un cancelado no captura folios');
 eq((await permisos(B)).puede.reponer,true,'Sin respaldo: el permiso se concede y el respaldo se explica al preparar');
 const pC=await permisos(C);eq(pC.puede.reponer,false);ok(/Excepción registrada/.test(pC.motivo_bloqueo.reponer),'Excepción registrada');
 const pD=await permisos(D);eq(pD.puede.reponer,false);ok(/otro cheque vigente/.test(pD.motivo_bloqueo.reponer)&&/pendiente/.test(pD.motivo_bloqueo.reponer),'Otro cheque vigente');
 ok(/Sustituido por transferencia/.test((await permisos(E)).motivo_bloqueo.reponer),'Sustituido por transferencia');
 ok(/pagada por banco/.test((await permisos(J)).motivo_bloqueo.reponer),'Obligación pagada por banco');
 eq((await permisos(F)).puede.reponer,true,'Expedido: reponer sigue disponible');eq((await permisos(D2)).motivo_bloqueo.reponer,'Sólo se reponen cheques expedidos, entregados o cancelados sin reposición');

 // 3) Reposición del cancelado por el neto respaldado.
 const antesA=(await fila(A)).j;
 const prep=await llamar(A);eq(prep.estado,'LISTO');eq(prep.reposicion_de_cancelado,true);eq(Number(prep.importe_reposicion),634.67);eq(Number(prep.importe_original),634.66);eq(prep.respaldo,'XML timbrado S23');
 eq((await fila(A)).j,antesA,'PREPARAR no cambia el cancelado');
 await falla(async()=>db.query('select public.control_cancelar_reponer_cheque($1,$2::jsonb)',['CONFIRMAR',JSON.stringify({cheque_id:A,version:'2020-01-01T00:00:00Z',operacion_id:u(700),motivo:'Error de cálculo',confirmacion:'CANCELAR Y CREAR REPOSICION'})]),/cambió/,'Versión obsoleta');
 await falla(()=>llamar(A,'CONFIRMAR',{op:u(701),confirmacion:'OTRA'}),/Confirma el cheque/,'Frase de confirmación');
 const r=await llamar(A,'CONFIRMAR',{op:u(702)});eq(r.estado,'COMPLETO');eq(r.reposicion_de_cancelado,true);
 const s=r.reemplazo;eq(s.estatus,'PENDIENTE');eq(Number(s.importe),634.67,'Importe del CFDI');eq(s.reemplaza_cheque_id,A);eq([s.num_cheque,s.consecutivo],['',''],'Folios por capturar');
 for(const k of ['obra_id','trabajador_id','no_trab','nombre','puesto','contratista','curp','semana','periodo','tipo_pago','cierre_id','lote_nomina_id','origen_generacion'])eq(s[k],antesA[k],'Conserva '+k);
 ok(/cancelado 1001, consecutivo C-1001\. Importe por el neto respaldado \(XML timbrado S23\): 634\.67; el cancelado era 634\.66\. Motivo: Error de cálculo/.test(s.observaciones),'Observación de la reposición: '+s.observaciones);
 eq((await fila(A)).j,antesA,'El cancelado no se vuelve a cancelar ni cambia');
 const opA=(await db.query('select * from platinum_internal.cheque_reposicion_operaciones where original_id=$1',[A])).rows[0];
 eq([opA.estado,opA.antes.estatus,opA.contexto.reposicion_de_cancelado,Number(opA.contexto.importe_reposicion)],['COMPLETO','CANCELADO',true,634.67]);
 eq((await db.query("select count(*)::int c from platinum_internal.prueba_auditoria where accion='REPONER_CHEQUE_CANCELADO' and id=$1",[A])).rows[0].c,1,'Auditoría propia');
 const otra=await llamar(A,'CONFIRMAR',{op:u(702)});eq(otra.estado,'EXISTENTE','Reintento idempotente');eq(otra.reemplazo.id,s.id);
 eq((await db.query('select count(*)::int c from public.cheques where reemplaza_cheque_id=$1',[A])).rows[0].c,1,'Una sola reposición');
 ok(/Ya tiene reposición/.test((await permisos(A)).motivo_bloqueo.reponer),'Repuesto: no se repone dos veces');
 // Folios, importe fijo y expedición contra el respaldo.
 await db.query("update public.cheques set num_cheque='2001',consecutivo='C-2001' where id=$1",[s.id]);
 await falla(()=>db.query('update public.cheques set importe=634.66 where id=$1',[s.id]),/conservar persona, centro, periodo, concepto e importe/,'El importe de la reposición queda fijo');
 await falla(()=>db.query("update public.cheques set num_cheque='1001' where id=$1",[s.id]).then(()=>db.query("update public.cheques set estatus='EXPEDIDO' where id=$1",[s.id])),/nuevo número de cheque/,'Folio nuevo obligatorio');
 await db.query("update public.cheques set num_cheque='2001' where id=$1",[s.id]);
 await db.query("update public.cheques set estatus='EXPEDIDO' where id=$1",[s.id]);eq((await fila(s.id)).estatus,'EXPEDIDO','Se expide por el neto respaldado');
 eq((await db.query("select count(*)::int c from platinum_internal.prueba_auditoria where accion='EXPEDIR_REPOSICION_CHEQUE' and id=$1",[s.id])).rows[0].c,1);
 await db.query("update public.cheques set estatus='ENTREGADO' where id=$1",[s.id]);eq((await fila(s.id)).estatus,'ENTREGADO');

 // 4) Casos que no se reponen o se explican.
 await falla(()=>llamar(B),/No hay reporte NOI ni recibo individual.*sube el recibo o el XML timbrado del finiquito/,'Sin respaldo fiscal');
 await falla(()=>llamar(C),/Excepción registrada/,'Excepción');
 await falla(()=>llamar(D),/otro cheque vigente/,'Otro vigente');
 eq((await llamar(E)).estado,'SUSTITUIDO_TRANSFERENCIA');
 const bj=await llamar(J);eq(bj.estado,'BLOQUEADO_PAGO','Obligación pagada');eq(bj.operaciones[0].medio,'TRANSFERENCIA');
 eq((await db.query('select count(*)::int c from public.cheques where reemplaza_cheque_id = any($1)',[[B,C,D,E,J]])).rows[0].c,0,'Sin reposiciones indebidas');

 // 5) Cancelado con obligación vigente: misma obligación y mismo importe; nómina también.
 const rH=await llamar(H,'CONFIRMAR',{op:u(703)});eq(rH.estado,'COMPLETO');eq(Number(rH.reemplazo.importe),221.32);eq(rH.obligacion_id,u(307),'Enlaza la obligación vigente');eq(rH.reemplazo.cierre_id,u(401));
 const rI=await llamar(I,'CONFIRMAR',{op:u(704)});eq(rI.estado,'COMPLETO');eq(rI.reemplazo.tipo_pago,'CHEQUE');eq(Number(rI.reemplazo.importe),1500);
 await db.query("update public.cheques set num_cheque='2008',consecutivo='C-2008' where id=$1",[rI.reemplazo.id]);await db.query("update public.cheques set estatus='EXPEDIDO' where id=$1",[rI.reemplazo.id]);
 eq((await fila(rI.reemplazo.id)).estatus,'EXPEDIDO','Nómina repuesta se expide');

 // 6) Expedido: la cancelación con reposición no cambia (mismo importe, sin consultar respaldo).
 const rF=await llamar(F,'CONFIRMAR',{op:u(705)});eq(rF.estado,'COMPLETO');eq(rF.original.estatus,'CANCELADO');eq(Number(rF.reemplazo.importe),100.01);eq(rF.reposicion_de_cancelado,undefined);
 ok(/^Reposición del cheque 1006/.test(rF.reemplazo.observaciones));
 const opF=(await db.query('select contexto from platinum_internal.cheque_reposicion_operaciones where original_id=$1',[F])).rows[0].contexto;eq(opF.reposicion_de_cancelado,undefined,'Contexto sin marca de cancelado');

 // 7) Sin el ajuste de reposicion_instrumento_permitida, la reposición por otro importe sería rechazada.
 const nueva=(await db.query("select pg_get_functiondef('platinum_internal.reposicion_instrumento_permitida(public.cheques)'::regprocedure) d")).rows[0].d;
 const vieja=fs.readFileSync(base,'utf8').match(/CREATE OR REPLACE FUNCTION platinum_internal\.reposicion_instrumento_permitida[\s\S]*?\$function\$\n;/)[0];
 await db.exec(vieja);await falla(()=>llamar(K,'CONFIRMAR',{op:u(706)}),/conservar persona, centro, periodo, concepto e importe/,'Mutación: importe distinto sin el ajuste');
 await db.exec(nueva+';');eq((await llamar(K,'CONFIRMAR',{op:u(707)})).estado,'COMPLETO','Con el ajuste se repone');

 // 8) «Nuevo cheque» de finiquito sin obligación.
 const resumen=async(i,s)=>(await db.query("select platinum_internal.cheque_crear_resumen($1,$2,$3,'FINIQUITO') r",[OBRA,s,W(i)])).rows[0].r;
 const mB=(await resumen(2,10)).bloqueos.find(b=>b.codigo==='SIN_OBLIGACION').mensaje;
 ok(mB.includes('No hay obligación de finiquito autorizada para esa semana. La persona tiene el cheque cancelado 1002 (consecutivo C-1002) sin reposición: ábrelo en Gestión de Cheques y usa «Reponer»'),mB);
 eq((await resumen(1,23)).bloqueos.find(b=>b.codigo==='SIN_OBLIGACION').mensaje,'No hay obligación de finiquito autorizada para esa semana','Ya repuesto: sin sugerencia');
 eq((await resumen(5,15)).bloqueos.find(b=>b.codigo==='SIN_OBLIGACION').mensaje,'No hay obligación de finiquito autorizada para esa semana','Sustituido: sin sugerencia');
 console.log(`PASS reposición de cheques cancelados (PostgreSQL): ${n} comprobaciones`);
 await db.close();
})().catch(e=>{console.error(e);process.exit(1);});
