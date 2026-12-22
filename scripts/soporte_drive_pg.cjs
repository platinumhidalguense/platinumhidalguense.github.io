// Apoyo de las pruebas de Drive documental (17/12/2026): base PostgreSQL (PGlite) con datos ficticios y la migración pública.
// Esquema mínimo con los mismos nombres, TIPOS y nulabilidad que producción (verificados contra information_schema el 18/12/2026:
// pagos.semana es texto «S#», documentos.trabajador_id es obligatorio, pagos.trabajador_id no). Un tipo distinto aquí ocultaría
// errores que en producción revierten la lectura (p. ej. COALESCE entre entero y texto).
const fs=require('node:fs'),path=require('node:path');
const {PGlite,ALCANCE,como,USUARIOS}=require('./soporte_rendimiento_pg.cjs');
const raiz=path.resolve(__dirname,'..');
const MIGRACION=path.join(raiz,'supabase/migrations/20261217120000_drive_documental_solo_lectura.sql');
const MIGRACIONES_POSTERIORES=['20261218010000_drive_indice_propuestas.sql','20261222190000_drive_dos_carpetas_multiempresa.sql'].map(n=>path.join(raiz,'supabase/migrations',n));
const O={o1:'20000000-0000-4000-8000-0000000000d1',o2:'20000000-0000-4000-8000-0000000000d2',o3:'20000000-0000-4000-8000-0000000000d3'};
const W={w1:'30000000-0000-4000-8000-0000000000d1',w2:'30000000-0000-4000-8000-0000000000d2',w3:'30000000-0000-4000-8000-0000000000d3',
 w5a:'30000000-0000-4000-8000-0000000000d5',w5b:'30000000-0000-4000-8000-0000000000d6'};
const RAIZ='RAIZPRUEBA_0123456789abc';
const h=c=>c.repeat(64).slice(0,64);
const ESQUEMA=`
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth; create schema if not exists platinum_internal;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub','')::uuid $$;
grant usage on schema auth,platinum_internal,public to anon,authenticated,service_role;
create table public.obras(id uuid primary key,nombre text,empresa_codigo text,registro_patronal text,activa boolean default true,registro_siroc text,sirocs jsonb not null default '[]'::jsonb);
create table public.config(clave text primary key,valor jsonb,actualizado_por text,updated_at timestamptz default now());
create table public.app_usuarios(user_id uuid primary key,email text,nombre text,rol text,activo boolean,full_access boolean,puede_escribir boolean,puede_eliminar boolean default false,
 solo_contratos boolean default false,empresas_permitidas text[] default '{}',obras_permitidas uuid[] default '{}',areas_permitidas text[] default '{}');
create table public.trabajadores(id uuid primary key,obra_id uuid,no_trab int,primer_apellido text,segundo_apellido text,nombres text,rfc text,curp text,nss text,eliminado boolean default false);
create table public.documentos(id uuid primary key default gen_random_uuid(),trabajador_id uuid not null,obra_id uuid,categoria text,semana text,archivo text,nombre_archivo text,
 hash text,anulado boolean default false,cfdi_uuid text,periodo_inicio date,periodo_fin date,nomina_neto numeric,mime_type text,created_at timestamptz default now());
create table public.pagos(id uuid primary key default gen_random_uuid(),obra_id uuid,trabajador_id uuid,semana text,medio text not null default 'TRANSFERENCIA',importe numeric,estado text,
 fecha_pago date,hash text,origen text,created_at timestamptz default now(),folio_lote text);
create table public.archivos_conciliacion_nomina(id uuid primary key default gen_random_uuid(),obra_id uuid not null,sha256 text not null);
create table public.control_aguinaldo_archivos(id uuid primary key default gen_random_uuid(),expediente_id uuid,obra_id uuid not null,sha256 text not null);
create table public.control_obligaciones_pago(id uuid primary key default gen_random_uuid(),obra_id uuid not null,trabajador_id uuid not null,semana int not null,tipo text not null default 'NOMINA',importe numeric,
 vigente boolean default true,created_at timestamptz default now());
create table platinum_internal.cfdi_pdf_verificados(documento_id uuid primary key,obra_id uuid,trabajador_id uuid,archivo text,hash text,uuid text,neto numeric,desde date,hasta date);
create or replace function public.norm_semana(p_semana text) returns integer language sql immutable as $$ select nullif(regexp_replace(coalesce(p_semana,''), '\\D', '', 'g'), '')::int; $$;
${ALCANCE}
create or replace function public.app_puede_escribir() returns boolean language sql stable security definer set search_path='' as $$
 select case when public.app_es_vip() then true else coalesce((select u.puede_escribir and u.activo from public.app_usuarios u where u.user_id = auth.uid() limit 1), false) end $$;
grant select on public.obras,public.app_usuarios,public.trabajadores to authenticated;
`;
const DATOS=`
insert into public.config(clave,valor) values ('empresa_PLATINUM','{"rfc":"EPL010101AA1"}'),('empresa_JIRE','{"rfc":"EJI020202BB2"}'),('otra_cosa','{"rfc":"XXX010101AA1"}');
insert into public.obras values ('${O.o1}','CENTRO UNO','PLATINUM','Y1234567-10-1'),('${O.o2}','CENTRO DOS','PLATINUM','Y7654321109'),('${O.o3}','CENTRO TRES','JIRE','Z1111111111');
insert into public.trabajadores values
 ('${W.w1}','${O.o1}',1,'PRUEBA','UNO','ANA','PUAA800101AB1','PUAA800101MDFXXX01','12345678901',false),
 ('${W.w2}','${O.o1}',2,'PRUEBA','DOS','BETO',null,'PUDB810202HDFXXX02',null,false),
 ('${W.w3}','${O.o2}',3,'PRUEBA','TRES','CARLA','PUTC820303CC3','PUTC820303MDFXXX03','22222222222',false),
 ('${W.w5a}','${O.o2}',5,'PRUEBA','CINCO','DANIEL',null,'PUCD850505HDFXXX05',null,false),
 ('${W.w5b}','${O.o2}',6,'PRUEBA','CINCO','DANIEL',null,'PUCD850505HDFXXX05',null,false);
insert into public.documentos(id,trabajador_id,obra_id,categoria,semana,hash,cfdi_uuid,periodo_inicio,periodo_fin,nomina_neto,mime_type) values
 ('40000000-0000-4000-8000-0000000000d1','${W.w1}','${O.o1}','RECIBO_NOMINA','S5','${h('1')}',null,'2026-04-27','2026-05-03',1000,'application/pdf'),
 ('40000000-0000-4000-8000-0000000000d2','${W.w1}','${O.o1}','CFDI_NOMINA','S5','${h('2')}','AAAAAAAA-1111-2222-3333-444444444444','2026-04-27','2026-05-03',1000,'application/xml'),
 ('40000000-0000-4000-8000-0000000000d3','${W.w1}','${O.o1}','ACUSE_IMSS',null,'${h('3')}',null,null,null,null,'application/pdf'),
 ('40000000-0000-4000-8000-0000000000d4','${W.w2}','${O.o1}','ACUSE_IMSS',null,'${h('3')}',null,null,null,null,'application/pdf'),
 ('40000000-0000-4000-8000-0000000000d5','${W.w2}','${O.o1}','CFDI_NOMINA','S6','${h('4')}','BBBBBBBB-1111-2222-3333-444444444444','2026-05-04','2026-05-10',900,'application/xml'),
 ('40000000-0000-4000-8000-0000000000d6','${W.w2}','${O.o1}','CFDI_NOMINA','S6','${h('4')}',null,'2026-05-04','2026-05-10',900,'application/xml'),
 ('40000000-0000-4000-8000-0000000000d7','${W.w3}','${O.o2}','RECIBO_NOMINA','S5','${h('7')}',null,'2026-04-27','2026-05-03',800,'application/pdf');
insert into platinum_internal.cfdi_pdf_verificados values ('40000000-0000-4000-8000-0000000000d1','${O.o1}','${W.w1}','x','${h('1')}','AAAAAAAA-1111-2222-3333-444444444444',1000,'2026-04-27','2026-05-03');
insert into public.pagos(id,obra_id,trabajador_id,semana,importe,estado,hash,origen) values
 ('50000000-0000-4000-8000-0000000000d1','${O.o1}','${W.w1}','S5',1000,'EXITOSO','${h('ab')}','GLOBAL'),
 ('50000000-0000-4000-8000-0000000000d2','${O.o1}','${W.w2}','S5',900,'EXITOSO','${h('ab')}','GLOBAL'),
 ('50000000-0000-4000-8000-0000000000d3','${O.o1}','${W.w3}','S5',800,'EXITOSO','${h('ab')}','GLOBAL'),
 ('50000000-0000-4000-8000-0000000000d4','${O.o1}','${W.w1}','S6',1000,'EXITOSO','${h('cd')}','INDIVIDUAL');
insert into public.control_obligaciones_pago(obra_id,trabajador_id,semana,importe) values ('${O.o1}','${W.w1}',5,1000);
`;
async function crearBase({conDatos=true}={}){
 const db=new (PGlite())();
 await db.exec(ESQUEMA);
 await db.exec(fs.readFileSync(MIGRACION,'utf8'));
 for(const m of MIGRACIONES_POSTERIORES)await db.exec(fs.readFileSync(m,'utf8'));
 if(conDatos)await db.exec(DATOS);
 await db.query(`insert into public.app_usuarios(user_id,activo,rol,full_access,puede_escribir,solo_contratos,empresas_permitidas,obras_permitidas) values
  ($1,true,'ADMIN',true,true,false,'{PLATINUM,JIRE}','{}'),($2,true,'CONTADOR',false,true,false,'{PLATINUM,JIRE}','{}'),
  ($3,true,'CONSULTA',false,false,false,'{PLATINUM}',$6::uuid[]),($4,true,'CONSULTA',true,false,true,'{PLATINUM}','{}'),($5,false,'CONSULTA',false,false,false,'{PLATINUM}','{}')`,
  [USUARIOS.vip,USUARIOS.contador,USUARIOS.restringido,USUARIOS.contratos,USUARIOS.inactivo,[O.o1]]);
 const con=(await db.query(`insert into platinum_internal.drive_conexiones(nombre,carpeta_raiz,empresa_codigo,obra_id) values ('Drive de prueba',$1,'PLATINUM',$2) returning id`,[RAIZ,O.o1])).rows[0].id;
 return {db,con};
}
// Llamada de servicio como la hace la función de servidor (JWT de service_role).
async function servicio(db,accion,datos){
 await db.exec('reset role');
 await db.query(`select set_config('request.jwt.claims',$1,false)`,[JSON.stringify({role:'service_role'})]);
 await db.exec('set role service_role');
 try{return (await db.query('select public.drive_servicio($1,$2::jsonb) r',[accion,JSON.stringify(datos||{})])).rows[0].r;}
 finally{await db.exec('reset role');await db.query(`select set_config('request.jwt.claims','',false)`);}
}
module.exports={MIGRACION,O,W,RAIZ,h,crearBase,servicio,como,USUARIOS,PGlite};
