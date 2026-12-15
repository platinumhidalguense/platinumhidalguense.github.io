// Entorno PostgreSQL local (PGlite) para operar cheques con las definiciones privadas de producción: esquema mínimo,
// sustitutos de autorización, respaldo y auditoría, y los disparadores de public.cheques en su orden. Sólo datos ficticios.
// Lo usan test_reposicion_cancelado_pg y test_cheques_folios_expiden_pg.
const ESQUEMA=`create role anon;create role authenticated;create schema platinum_internal;create schema auth;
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
 create function public.fn_touch_updated_at() returns trigger language plpgsql as $$begin new.updated_at:=now();new.actualizado_por:=coalesce(auth.email(),new.actualizado_por,'');return new;end$$;`;
const DISPARADORES=[['a000_cheque_excepcion_sin_reposicion','before insert','platinum_internal.cheque_excepcion_sin_reposicion_trg'],['a0_reposicion_cancelar_guard','before update','platinum_internal.reposicion_cancelar_guard'],
  ['a_cheque_importe_permiso','before update','platinum_internal.cheque_importe_permiso'],['aa_control_estado_fisico','before insert or update','platinum_internal.cheque_estado_fisico'],
  ['ab_reposicion_contexto','before insert or update','platinum_internal.reposicion_contexto_validar'],['b_control_nomina_confirmada','before insert or update','platinum_internal.pagos_nomina_guardar'],
  ['trg_cheque_unico','before insert or update of trabajador_id, semana, tipo_pago, estatus, eliminado','public.fn_cheque_unico_por_semana'],['trg_chq_touch','before update','public.fn_touch_updated_at'],
  ['trg_control_bloquear_cheque_sin_servicio','before insert or update of importe, estatus, trabajador_id, semana, obra_id','public.control_bloquear_cheque_sin_servicio'],
  ['trg_control_validar_neto_cheque_noi','before insert or update','platinum_internal.validar_neto_cheque_noi'],['trg_proteger_cheque_finiquito','before insert or update','public.control_proteger_cheque_finiquito']];
async function disparadores(db,lista=DISPARADORES){for(const [t,cuando,fn] of lista)await db.exec(`create trigger ${t} ${cuando} on public.cheques for each row execute function ${fn}()`);}
module.exports={ESQUEMA,DISPARADORES,disparadores};
