// Montaje común de las pruebas PostgreSQL de parámetros por persona (PGlite): datos ficticios, archivos privados y reloj fijo.
'use strict';
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations'),base=path.join(root,'work/parametros_personas_procesos_base.sql');
const nuevas=(fs.existsSync(dir)?fs.readdirSync(dir):[]).filter(n=>/_parametros_nomina_personas.*\.sql$/.test(n)).sort();
const privados=()=>nuevas.length>0&&fs.existsSync(base);
const motor=()=>{try{return require('@electric-sql/pglite').PGlite;}catch{return require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite').PGlite;}};
const SEMILLA=String.raw`
select set_config('t.uid','aaaaaaaa-0000-0000-0000-000000000001',false);
create function public.idw(n int) returns uuid language sql immutable as $$select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function public.ob(n int) returns uuid language sql immutable as $$select ('0b000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function public.rfcn(n int) returns text language sql immutable as $$select 'PRUE9001'||lpad(n::text,2,'0')||'AB1'$$;
create function public.uid(n int) returns text language sql immutable as $$select 'AAAAAAAA-BBBB-4CCC-8DDD-'||lpad(n::text,12,'0')$$;
insert into auth.users values('aaaaaaaa-0000-0000-0000-000000000001','prueba@ejemplo.test');
insert into app_usuarios(user_id,email,rol,full_access,puede_escribir,puede_eliminar,activo,empresas_permitidas) values('aaaaaaaa-0000-0000-0000-000000000001','prueba@ejemplo.test','ADMIN',true,true,true,true,'{PLATINUM,JIRE}');
insert into config(clave,valor) values('empresa_PLATINUM','{"rfc":"EMP900101AA1"}'),('empresa_JIRE','{"rfc":"JIR900101BB2"}'),('contrato_empresa_PLATINUM','{"tipo_contrato":"TIEMPO DETERMINADO","fecha_fin_contrato":"2027-12-31"}');
insert into obras(id,nombre,empresa_codigo,fecha_inicio,semana_base) values(ob(1),'CENTRO UNO','PLATINUM','2026-03-30','2026-03-30'),(ob(2),'CENTRO DOS','PLATINUM','2026-03-30','2026-03-30'),(ob(3),'CENTRO TRES','PLATINUM','2026-05-04','2026-05-04');
set session_replication_role=replica;
insert into trabajadores(id,obra_id,no_trab,nombres,primer_apellido,contratista,estatus,periodo_pago,fecha_alta,sd,sdi,sal_semanal,rfc,puesto,cuenta,forma_pago)
 select idw(n),ob(case when n<=20 then 1 when n<=40 then 2 else 3 end),n,'PERSONA '||n,'APELLIDO','CASA','ACTIVO','SEMANAL','2026-05-04',362,380,2400.26,rfcn(n),'PEON',lpad(n::text,10,'0'),'TRANSFERENCIA' from generate_series(1,43) n where n<=6 or n between 21 and 26 or n>40;
insert into rrhh_plantillas(tipo,version,nombre,pasos) select t,1,t,'[{"codigo":"A","titulo":"Revisar expediente","check":"MANUAL","rol":"CAPTURA","dia":0,"deps":[]}]' from unnest(array['CORTE','ALTA','BAJA','REINGRESO','INCAPACIDAD','CAMBIO_CENTRO']) t;
insert into control_puestos_catalogo(clave,descripcion,referencia) values(1,'PEON','Prueba');insert into control_puestos_equivalencias(variante,clave,referencia) values('PEON',1,'Prueba');
insert into platinum_internal.valores_fiscales(clave,desde,hasta,valor,fuente,actor_email) values('UMA','2026-01-01','2027-12-31','100','Valor de prueba','x'),('UMI','2026-01-01','2027-12-31','100','Valor de prueba','x'),('SEGURO_DANOS','2026-01-01','2027-12-31','15','Valor de prueba','x'),('ISR_MENSUAL','2026-01-01','2027-12-31','[[0.01,999999,0,2]]','Valor de prueba','x');
set session_replication_role=default;
`;
// La fecha del día queda fija para que la prueba dé lo mismo cualquier día («t.ahora» la cambia dentro de una transacción).
const RELOJ=String.raw`create or replace function platinum_internal.ahora_prueba() returns timestamptz language sql stable set search_path to '' as $$select coalesce(nullif(current_setting('t.ahora',true),''),'2026-12-30 12:00-06')::timestamptz$$;
  do $do$declare r record;begin for r in select p.oid,pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','platinum_internal') and p.prokind='f' and p.prosrc ~ 'now\(\) at time zone ''America/Mexico_City''|current_date' loop
   execute replace(replace(r.d,'now() at time zone ''America/Mexico_City''','platinum_internal.ahora_prueba() at time zone ''America/Mexico_City'''),'current_date','(platinum_internal.ahora_prueba() at time zone ''America/Mexico_City'')::date');end loop;end$do$;`;
const leer=f=>fs.readFileSync(f,'utf8');
module.exports={privados,motor,SEMILLA,RELOJ,base:()=>leer(base),migraciones:()=>nuevas.map(n=>leer(path.join(dir,n)))};
