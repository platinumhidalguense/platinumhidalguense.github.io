// M3 · Pulso de actividad con ALTA/REINGRESO del padrón (PGlite local). control_actividad con la lógica de producción.
const fs=require('node:fs'),assert=require('node:assert/strict');
const S=require('./soporte_rendimiento_pg.cjs');
const mig=S.migracion('actividad_campos'),rev=S.privado('reversiones/20261205140200_rendimiento_actividad_campos_reversion.sql');
S.requerir('actividad campos',[mig,rev]);
const O='20000000-0000-4000-8000-000000000001',W='30000000-0000-4000-8000-000000000001',SID='40000000-0000-4000-8000-000000000001';
const LISTA="'NINGUNO','NOMBRE','ESTATUS','CONTRATISTA','INGRESO','BAJA','ACUSES','PUESTO','CUADRILLA','NUMERO','PERIODO','SD','SDI','SUELDO','CURP','RFC','NSS','TELEFONO','CORREO','DOMICILIO','BENEFICIARIO','DOCUMENTOS','CUENTA','BANCO','BUSQUEDA','SEMANA','FILTRO','IMPORTE','CREDITO','FECHA','TIPO','ISR'";
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
(async()=>{
 const db=new (S.PGlite())();
 try{
  await db.exec(`create role anon;create role authenticated;create schema auth;
   create function auth.uid() returns uuid language sql stable as $$select nullif(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub','')::uuid$$;
   create table public.app_usuarios(user_id uuid primary key,activo boolean,rol text,full_access boolean,puede_escribir boolean,solo_contratos boolean default false,empresas_permitidas text[],obras_permitidas uuid[] default '{}');
   create table public.obras(id uuid primary key,nombre text,empresa_codigo text);
   create table public.trabajadores(id uuid primary key,obra_id uuid,eliminado boolean default false);
   create table public.control_actividad_actual(sesion_id uuid primary key,user_id uuid,empresa text,obra_id uuid,trabajador_id uuid,modulo text,seccion text,campo text,paso smallint,estado text,actualizado_en timestamptz default clock_timestamp(),
    constraint control_actividad_actual_campo_check check (campo = any (array[${LISTA}])));`);
  await db.exec(S.ALCANCE);
  await db.exec(`create function public.control_actividad(p_accion text,p_datos jsonb default '{}') returns jsonb language plpgsql set search_path='' as $f$
declare sid uuid:=(p_datos->>'sesion_id')::uuid;o uuid:=(p_datos->>'obra_id')::uuid;w uuid:=(p_datos->>'trabajador_id')::uuid;emp text:=nullif(p_datos->>'empresa','');
begin
 if not public.app_registrado() then raise exception using errcode='42501',message='Sesión no autorizada';end if;
 if p_accion='PULSO' then
  if o is not null then if not public.app_ve_obra(o) then raise exception using errcode='42501',message='Centro no autorizado';end if;select empresa_codigo into emp from public.obras where id=o;end if;
  if w is not null and not exists(select 1 from public.trabajadores t where t.id=w and t.obra_id=o and not coalesce(t.eliminado,false)) then raise exception 'Trabajador no corresponde a este centro';end if;
  insert into public.control_actividad_actual(sesion_id,user_id,empresa,obra_id,trabajador_id,modulo,seccion,campo,paso,estado)
   values(sid,auth.uid(),emp,o,w,p_datos->>'modulo',p_datos->>'seccion',p_datos->>'campo',(p_datos->>'paso')::smallint,p_datos->>'estado')
   on conflict(sesion_id) do update set campo=excluded.campo,actualizado_en=clock_timestamp();
  return jsonb_build_object('ok',true);
 end if;
 raise exception 'Acción de actividad no reconocida';
end $f$;
   grant usage on schema auth to authenticated;grant select on public.obras,public.app_usuarios,public.trabajadores to authenticated;grant select,insert,update on public.control_actividad_actual to authenticated;`);
  await db.query(`insert into public.obras values($1,'C','PLATINUM')`,[O]);await db.query(`insert into public.trabajadores values($1,$2,false)`,[W,O]);
  await S.usuarios(db,O);
  const pulso=async campo=>{await S.como(db,S.USUARIOS.contador);try{await db.query(`select public.control_actividad('PULSO',$1::jsonb)`,[JSON.stringify({sesion_id:SID,obra_id:O,trabajador_id:W,modulo:'TRABAJADORES',seccion:'LISTA',campo,estado:'ACTIVO'})]);return 'ok';}catch(e){return e.code;}finally{await db.exec('reset role');}};
  ok(await pulso('ALTA')==='23514','ALTA rechazado antes (23514)');ok(await pulso('REINGRESO')==='23514','REINGRESO rechazado antes');ok(await pulso('NOMBRE')==='ok','Campo existente aceptado');
  await db.exec(fs.readFileSync(mig,'utf8'));await db.exec(fs.readFileSync(mig,'utf8'));n++;
  for(const c of ['ALTA','REINGRESO','INGRESO','NINGUNO'])ok(await pulso(c)==='ok','Aceptado después: '+c);
  ok(await pulso('LO QUE ESCRIBIO')==='23514','Texto libre sigue rechazado');
  await db.exec(fs.readFileSync(rev,'utf8'));
  ok((await db.query(`select campo from public.control_actividad_actual`)).rows[0].campo==='NINGUNO'&&await pulso('ALTA')==='23514','Reversión restaura la lista');
  console.log(`PASS ${n} comprobaciones: pulso con ALTA/REINGRESO aceptado, lista cerrada intacta para texto libre, idempotente y reversible.`);
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
