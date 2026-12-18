// Soporte compartido de las pruebas de la dispersión de aguinaldo declarada (PGlite): esquema mínimo, funciones de producción
// del conciliador con sus tablas (work/aguinaldo_dispersion_declarada_base.sql, privado) y la migración privada. Datos ficticios.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const MIG=fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith('_aguinaldo_dispersion_declarada.sql')).sort().pop();
const BASE=path.join(root,'work','aguinaldo_dispersion_declarada_base.sql');
const SEG=path.join(dir,'20261214140000_aguinaldo_segunda_parte.sql'),INT=path.join(dir,'20261215101000_aguinaldo_integro_segunda_parte.sql');
const disponible=()=>!!MIG&&fs.existsSync(BASE)&&fs.existsSync(SEG)&&fs.existsSync(INT);
async function esquema(db){
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;create schema platinum_internal;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
 create table storage.objects(bucket_id text,name text);
 create table public.usuarios_prueba(uid uuid primary key,rol text,escribe boolean,admin boolean,obras uuid[]);
 create function public.app_registrado() returns boolean language sql stable as $$select exists(select 1 from public.usuarios_prueba where uid=auth.uid())$$;
 create function public.app_puede_escribir() returns boolean language sql stable as $$select coalesce((select escribe from public.usuarios_prueba where uid=auth.uid()),false)$$;
 create function public.app_ve_obra(o uuid) returns boolean language sql stable as $$select coalesce((select o=any(obras) from public.usuarios_prueba where uid=auth.uid()),false)$$;
 create function public.control_es_admin_cierre() returns boolean language sql stable as $$select coalesce((select admin from public.usuarios_prueba where uid=auth.uid()),false)$$;
 create function public.app_rol() returns text language sql stable as $$select rol from public.usuarios_prueba where uid=auth.uid()$$;
 create function platinum_internal.autorizar(p_obra uuid,p_escritura boolean default false) returns void language plpgsql stable as $$begin
  if auth.uid() is null or not public.app_ve_obra(p_obra) or (p_escritura and not public.app_puede_escribir()) then raise exception 'Sin permiso para esta operación y centro de trabajo';end if;end$$;
 create table public.obras(id uuid primary key,nombre text,empresa_codigo text);
 create table public.trabajadores(id uuid primary key,obra_id uuid,no_trab integer,nombres text,curp text,rfc text,nss text,eliminado boolean default false,estatus text default 'ACTIVO',
  fecha_baja date,fecha_alta date default '2020-01-06',fecha_reingreso date,sd numeric default 400);
 create table public.cheques(id uuid primary key default gen_random_uuid(),obra_id uuid,num_cheque text,consecutivo text,eliminado boolean default false);
 create table public.control_bitacora(id uuid primary key default gen_random_uuid(),obra_id uuid,modulo text,accion text,entidad_tipo text,entidad_id uuid,detalle jsonb,actor_id uuid,actor_email text,created_at timestamptz default now());
 -- Dependencias de prestaciones_fuentes reducidas a lo que este caso ejercita (sin aplicaciones ni evidencias previas).
 create function public.control_aguinaldo(p_accion text,p_datos jsonb) returns jsonb language sql stable as $$select jsonb_build_object('personas',jsonb_build_array(jsonb_build_object('aplicaciones','[]'::jsonb,'evidencias_aguinaldo','[]'::jsonb,'historicas','[]'::jsonb)),'coberturas','[]'::jsonb)$$;
 create function platinum_internal.prestaciones_ausencias(x jsonb,ini date,f date) returns jsonb language sql immutable as $$select jsonb_build_object('dias_aguinaldo',f-ini)$$;
 create function platinum_internal.aguinaldo_huella(t uuid,ej integer) returns text language sql immutable as $$select 'h'$$;
 create function platinum_internal.huella(j jsonb) returns text language sql immutable as $$select md5(j::text)$$;
 create table public.documentos(id uuid,obra_id uuid,trabajador_id uuid,categoria text,cfdi_uuid text,anulado boolean,periodo_inicio date,periodo_fin date,semana integer,hash text);
 create table platinum_internal.lecturas_fiscales_documentos(documento_id uuid,hash text);`);
}
async function base(db){await db.exec(fs.readFileSync(BASE,'utf8'));}
// Segunda parte de producción (20261214 sin su guarda + 20261215, md5 a045cc26…): la migración la ajusta.
async function segunda(db){
  if(!(await db.query("select 1 from pg_proc where proname='ag_concil_validar'")).rows.length)
   await db.exec("create function platinum_internal.ag_concil_validar(s jsonb,o uuid,emp text,ej integer) returns void language sql as $$select null::void$$;");
  await db.exec(fs.readFileSync(SEG,'utf8').replace(/do \$guarda\$[\s\S]*?end \$guarda\$;/,''));await db.exec(fs.readFileSync(INT,'utf8'));}
async function migracion(db){
  if(!(await db.query("select 1 from pg_proc where proname='control_conciliador_aguinaldo_segunda_parte'")).rows.length)await segunda(db);
  await db.exec(fs.readFileSync(path.join(dir,MIG),'utf8'));}
module.exports={disponible,esquema,base,segunda,migracion,BASE,MIG,SEG,INT};
