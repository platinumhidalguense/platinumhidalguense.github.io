// Apoyo de las pruebas PostgreSQL locales (PGlite) de las migraciones privadas *_rendimiento_* (05/12/2026).
// Las migraciones y las copias de producción viven en archivos privados; sin ellos las pruebas se omiten con exit 0.
// No contiene datos de producción: sólo esquema mínimo y funciones de alcance con el mismo texto que producción.
const fs=require('node:fs'),path=require('node:path');
const raiz=path.resolve(__dirname,'..');
const privado=rel=>path.join(raiz,'work/fixtures_privadas',rel);
function migracion(tema){
 const dir=path.join(raiz,'supabase/migrations');
 const n=fs.existsSync(dir)&&fs.readdirSync(dir).find(x=>x.endsWith('_rendimiento_'+tema+'.sql'));
 return n?path.join(dir,n):null;
}
function requerir(tema,archivos){
 const faltan=archivos.filter(a=>!a||!fs.existsSync(a));
 if(faltan.length){console.log(`ALCANCE PÚBLICO rendimiento ${tema}: la prueba PostgreSQL requiere la migración privada y sus copias de producción.`);process.exit(0);}
}
function PGlite(){
 try{return require('@electric-sql/pglite').PGlite;}catch{return require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite').PGlite;}
}
// Funciones de alcance con la misma lógica que producción (pg_proc, 05/12/2026).
const ALCANCE=`
create or replace function public.app_solo_contratos() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select activo and solo_contratos from public.app_usuarios where user_id=(select auth.uid())),false)
$$;
create or replace function public.app_es_vip() returns boolean language sql stable security definer set search_path='' as $$
  select coalesce((select u.full_access and u.activo from public.app_usuarios u where u.user_id = auth.uid() limit 1), false);
$$;
create or replace function public.app_registrado() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.app_usuarios u where u.user_id=(select auth.uid()) and u.activo and not u.solo_contratos)
$$;
create or replace function public.app_ve_obra(p_obra uuid) returns boolean language sql stable security definer set search_path='' as $$
 select case when (select auth.uid()) is null or public.app_solo_contratos() then false when public.app_es_vip() then true else exists(
  select 1 from public.app_usuarios u join public.obras o on o.id=p_obra where u.user_id=(select auth.uid()) and u.activo
   and cardinality(u.empresas_permitidas)>0 and o.empresa_codigo=any(u.empresas_permitidas)
   and(cardinality(u.obras_permitidas)=0 or p_obra=any(u.obras_permitidas))) end
$$;
create or replace function public.app_ve_empresa(p_empresa text) returns boolean language sql stable security definer set search_path='' as $$
  select case when (select auth.uid()) is null then false when public.app_es_vip() then true else exists (
      select 1 from public.app_usuarios u where u.user_id = (select auth.uid()) and u.activo
         and cardinality(u.empresas_permitidas) > 0 and upper(coalesce(p_empresa,'')) = any(u.empresas_permitidas)) end;
$$;`;
// Base con el esquema/dependencias de aguinaldo (copia privada) + funciones de alcance.
async function crearBase(){
 const db=new (PGlite())();
 await db.exec(fs.readFileSync(privado('aguinaldo_contexto_20261205/esquema_y_dependencias.sql'),'utf8'));
 await db.exec(ALCANCE);
 await db.exec('grant usage on schema auth,platinum_internal to authenticated;grant select on public.obras,public.app_usuarios to authenticated;');
 return db;
}
async function como(db,uid){
 await db.exec('reset role');
 await db.query(`select set_config('request.jwt.claims',$1,false)`,[uid?JSON.stringify({sub:uid,role:'authenticated'}):'']);
 if(uid!==undefined)await db.exec('set role authenticated');
}
// Usuarios de alcance: VIP, contador (todas las empresas), restringido a un centro, solo contratos, inactivo, sin sesión.
const USUARIOS={vip:'10000000-0000-4000-8000-0000000000a1',contador:'10000000-0000-4000-8000-0000000000a2',restringido:'10000000-0000-4000-8000-0000000000a3',
 contratos:'10000000-0000-4000-8000-0000000000a4',inactivo:'10000000-0000-4000-8000-0000000000a5',sin_sesion:null};
async function usuarios(db,centroRestringido){
 await db.query(`insert into public.app_usuarios(user_id,activo,rol,full_access,puede_escribir,solo_contratos,empresas_permitidas,obras_permitidas) values
  ($1,true,'ADMIN',true,true,false,'{PLATINUM,JIRE}','{}'),($2,true,'CONTADOR',false,true,false,'{PLATINUM,JIRE}','{}'),
  ($3,true,'CONSULTA',false,false,false,'{PLATINUM}',$6::uuid[]),($4,true,'CONSULTA',true,false,true,'{PLATINUM}','{}'),($5,false,'CONSULTA',false,false,false,'{PLATINUM}','{}')
  on conflict(user_id) do nothing`,[USUARIOS.vip,USUARIOS.contador,USUARIOS.restringido,USUARIOS.contratos,USUARIOS.inactivo,[centroRestringido]]);
}
module.exports={raiz,privado,migracion,requerir,PGlite,crearBase,como,ALCANCE,USUARIOS,usuarios};
