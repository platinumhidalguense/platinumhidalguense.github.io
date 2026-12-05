// Esquema mínimo de PostgreSQL local (PGlite) para el expediente documental: tablas y funciones de apoyo ficticias, la copia
// privada de control_recibo_libre y la migración privada (aplicada dos veces: idempotente). Sin los archivos privados
// devuelve null (repositorio público). No contiene datos de producción.
const fs=require('node:fs'),path=require('node:path');
const raiz=path.resolve(__dirname,'..');
exports.archivos=()=>{
 const migracion=fs.readdirSync(path.join(raiz,'supabase/migrations')).find(x=>/_expediente_documental_ficha\.sql$/.test(x));
 const libre=path.join(raiz,'work/fixtures_privadas/control_recibo_libre_20261204.sql');
 // Migraciones del expediente en orden (la base y sus ajustes posteriores).
 const todas=fs.readdirSync(path.join(raiz,'supabase/migrations')).filter(x=>/_expediente_documental_ficha.*\.sql$/.test(x)).sort().map(x=>path.join(raiz,'supabase/migrations',x));
 return migracion&&fs.existsSync(libre)?{migracion:path.join(raiz,'supabase/migrations',migracion),migraciones:todas,libre}:null;
};
exports.crearBase=async()=>{
 const privados=exports.archivos();if(!privados)return null;
 let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
 const {libre}=privados;
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema platinum_internal;create schema storage;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
 create table public.app_usuarios(user_id uuid,activo boolean,full_access boolean,puede_escribir boolean,solo_contratos boolean default false,empresas_permitidas text[],obras_permitidas uuid[] default '{}');
 create table public.obras(id uuid primary key,nombre text,empresa_codigo text);
 create table public.trabajadores(id uuid primary key,obra_id uuid,eliminado boolean default false,nombres text,rfc text,curp text,no_trab int);
 create table public.documentos(id uuid primary key default gen_random_uuid(),trabajador_id uuid,obra_id uuid,categoria text,subtipo text,semana text,fecha_doc date,archivo text,nombre_archivo text,notas text,anulado boolean default false,subido_por text,created_at timestamptz default now(),hash text,cfdi_uuid text,cfdi_total numeric,cfdi_fecha_pago date,periodo_inicio date,periodo_fin date,mime_type text,nomina_neto numeric,nomina_tipo text,nomina_lector text,conciliacion_archivo_id uuid,anulado_por text,anulado_en timestamptz,motivo_anulacion text);
 create unique index ux_documentos_cfdi_uuid_activo on public.documentos(upper(cfdi_uuid)) where cfdi_uuid is not null and not coalesce(anulado,false);
 create table public.control_cierres_nomina(id uuid primary key default gen_random_uuid(),obra_id uuid,semana int,periodo text,estado text,snapshot jsonb);
 create table platinum_internal.archivo_recibo_periodo(id uuid primary key default gen_random_uuid(),cierre_id uuid,obra_id uuid,trabajador_id uuid,actor_id uuid,ruta text unique,huella text,formato text,uuid_fiscal text,datos jsonb,solo_revision boolean default false,documento_id uuid,estado text not null default 'RECIBIENDO',creado_en timestamptz default now(),finalizado_en timestamptz,contexto jsonb,revisiones jsonb not null default '[]');
 create unique index archivo_recibo_libre_huella on platinum_internal.archivo_recibo_periodo(obra_id,huella) where cierre_id is null;
 create table storage.objects(bucket_id text,name text,metadata jsonb);
 create view platinum_internal.documentos_fiscales as select * from public.documentos;
 create function public.norm_semana(p text) returns integer language sql immutable as $$select nullif(regexp_replace(coalesce(p,''),'\\D','','g'),'')::int$$;
 create function public.app_solo_contratos() returns boolean language sql stable as $$select false$$;
 create function public.app_es_vip() returns boolean language sql stable security definer set search_path to 'public','auth' as $$select coalesce((select u.full_access and u.activo from app_usuarios u where u.user_id=auth.uid() limit 1),false)$$;
 create function public.app_registrado() returns boolean language sql stable security definer set search_path to '' as $$select exists(select 1 from public.app_usuarios u where u.user_id=(select auth.uid()) and u.activo and not u.solo_contratos)$$;
 create function public.app_puede_escribir() returns boolean language sql stable security definer set search_path to '' as $$select exists(select 1 from public.app_usuarios u where u.user_id=(select auth.uid()) and u.activo and u.puede_escribir)$$;
 create function public.app_ve_obra(p_obra uuid) returns boolean language sql stable security definer set search_path to '' as $$
  select case when (select auth.uid()) is null or public.app_solo_contratos() then false when public.app_es_vip() then true else exists(
   select 1 from public.app_usuarios u join public.obras o on o.id=p_obra where u.user_id=(select auth.uid()) and u.activo
    and cardinality(u.empresas_permitidas)>0 and o.empresa_codigo=any(u.empresas_permitidas) and(cardinality(u.obras_permitidas)=0 or p_obra=any(u.obras_permitidas))) end$$;
 create function platinum_internal.autorizar(p_obra uuid,p_escritura boolean default false) returns void language plpgsql stable set search_path to '' as $$
 begin if(select auth.uid()) is null or not coalesce(public.app_ve_obra(p_obra),false) or(p_escritura and not coalesce(public.app_puede_escribir(),false)) then
  raise exception 'Sin permiso para esta operación y centro de trabajo' using errcode='42501'; end if; end;$$;
 create function platinum_internal.recibo_contexto(o uuid,c jsonb) returns jsonb language sql as $$select c$$;
 create function platinum_internal.contextos_nomina_equivalentes(a jsonb,b jsonb) returns boolean language sql as $$select a->>'semana'=b->>'semana'$$;
 create function platinum_internal.recibo_contexto_de_fechas(o uuid,c jsonb,d1 date,d2 date) returns jsonb language sql as $$select null::jsonb$$;
 create function platinum_internal.recibo_libre_validar(o uuid,c jsonb,d jsonb) returns jsonb language sql as $$select jsonb_build_object('estado',coalesce(d->>'_estado','VALIDO'),'trabajador_id',d->>'_trabajador')$$;
 grant usage on schema public,auth,platinum_internal to authenticated,anon;`);
 await db.exec(fs.readFileSync(libre,'utf8'));
 for(const m of privados.migraciones){await db.exec(fs.readFileSync(m,'utf8'));await db.exec(fs.readFileSync(m,'utf8'));}
 // Segunda aplicación: idempotente (el parche detecta que ya está aplicado; CREATE OR REPLACE e índice IF NOT EXISTS).
 await db.exec(`grant execute on function public.control_expediente_documental(jsonb) to authenticated;
  grant select on all tables in schema public to authenticated;`);
 const como=async u=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(u?{sub:u,role:'authenticated',email:'qa@example.test'}:{})]);await db.exec('set role authenticated');};
 return {db,como};
};
