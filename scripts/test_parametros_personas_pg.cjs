// 30/12/2026. Parámetros de nómina para unas personas sí y otras no, en PostgreSQL local (PGlite) con las funciones privadas vigentes y
// datos ficticios: en un centro que parte la semana del cambio de año, unas personas conservan la semana completa (y al revés); cada
// quien queda con catorce días seguidos, sin días dos veces; faltas, incapacidades, créditos y cierres se revisan sólo de los elegidos.
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations'),base=path.join(root,'work/parametros_nomina_base.sql'),vigentes=path.join(root,'work/parametros_nomina_personas_base.sql');
const lista=fs.existsSync(dir)?fs.readdirSync(dir):[],previa=lista.find(n=>/_parametros_nomina\.sql$/.test(n)),nueva=lista.filter(n=>/_parametros_nomina_personas.*\.sql$/.test(n)).sort();
if(!previa||!nueva.length||!fs.existsSync(base)||!fs.existsSync(vigentes)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de parámetros por persona requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
const DATOS=String.raw`
select set_config('t.uid','aaaaaaaa-0000-0000-0000-000000000001',false);
insert into obras(id,nombre,empresa_codigo,fecha_inicio,semana_base) values
 ('0b000000-0000-0000-0000-000000000001','CENTRO UNO','PLATINUM','2026-03-30',null),
 ('0b000000-0000-0000-0000-000000000002','CENTRO DOS','PLATINUM','2026-01-10','2025-12-29'),
 ('0b000000-0000-0000-0000-000000000003','CENTRO JIRE','JIRE','2026-07-27',null);
create function idw(n int) returns uuid language sql immutable as $$select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function ob(n int) returns uuid language sql immutable as $$select ('0b000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
insert into trabajadores(id,obra_id,no_trab,nombres,contratista,estatus,periodo_pago,fecha_alta,sd,sdi,sal_semanal)
 select idw(n),ob(case when n<=20 then 1 when n<=30 then 2 when n<=40 then 3 else 1 end),n,'PERSONA '||n,case when n<=5 then 'CASA' when n<=20 then 'OTRO' else 'MIXTO' end,case when n=20 then 'BAJA' else 'ACTIVO' end,case when n>40 then 'QUINCENAL' else 'SEMANAL' end,'2026-04-01',362,380,2400.26 from generate_series(1,42) n;
insert into platinum_internal.periodos_nomina(obra_id,empresa_codigo,ejercicio,periodicidad,numero_noi,desde,hasta,clave_operativa,procedencia)
 select ob(3),'JIRE',case when k<=22 then 2026 else 2027 end,'SEMANAL',31+k,date '2026-07-27'+(k-1)*7,date '2026-07-27'+(k-1)*7+6,k,'{"tipo":"DOC"}' from generate_series(1,30) k;
create table resultados(n serial,ok boolean,m text);
create function ok(c boolean,m text) returns void language sql as $$insert into resultados(ok,m) values(coalesce(c,false),m)$$;
create function falla(q text,patron text,m text) returns void language plpgsql as $$begin execute q;perform ok(false,m||' (no falló)');exception when others then perform ok(sqlerrm ~ patron,m||case when sqlerrm ~ patron then '' else ' → '||sqlerrm end);end$$;
-- Lo que lleva cada persona, día por día y nómina por nómina.
create function foto(p_centro uuid default null) returns jsonb language sql stable as $$
 select jsonb_object_agg(w.no_trab,(select jsonb_agg(platinum_internal.calendario_periodo(w.id,g::date) order by g) from generate_series(timestamp '2026-12-21','2027-01-17','1 day') g)) from trabajadores w where w.periodo_pago='SEMANAL' and(p_centro is null or w.obra_id=p_centro)$$;
create function rango(n int,s int) returns text language sql stable as $$select (q->>'desde')||'/'||(q->>'hasta') from(select platinum_internal.periodo_nomina(w.obra_id,w.id,s) q from trabajadores w where w.id=idw(n)) z$$;
create function semana(n int,d date) returns int language sql stable as $$select (platinum_internal.calendario_periodo(idw(n),d)->>'semana')::int$$;
create function ids(variadic n int[]) returns jsonb language sql immutable as $$select jsonb_agg(idw(x)) from unnest(n) x$$;
create function centros(variadic n int[]) returns jsonb language sql immutable as $$select jsonb_build_object('obras',jsonb_agg(ob(x))) from unnest(n) x$$;
create table par as select '{"fecha":"2026-12-28","corte":"2026-12-31","primera":{"fecha_pago":"2026-12-30"},"segunda":{"fecha_pago":"2027-01-08"}}'::jsonb partida,
 '{"fecha":"2026-12-28","corte":"2027-01-03","primera":{"fecha_pago":"2026-12-30"},"segunda":{"fecha_pago":"2027-01-08"}}'::jsonb completa;
create function partida() returns jsonb language sql stable as $$select partida from par$$;
create function completa(variadic n int[]) returns jsonb language sql stable as $$select completa||jsonb_build_object('personas',ids(variadic n)) from par$$;
create function prever(q jsonb) returns jsonb language sql as $$select control_parametros_nomina('PREVER',q)$$;
create function guardar(q jsonb) returns jsonb language sql as $$select control_parametros_nomina('GUARDAR',q||jsonb_build_object('firma',prever(q)->>'firma','confirmado',true,'referencia','Semana completa'))$$;
create function bloqueo(q jsonb,i int default 0) returns text language sql as $$select coalesce((select string_agg(b->>'texto',' | ') from jsonb_array_elements(prever(q)->'centros'->i->'bloqueos') b),'')$$;
create function dias(a date,b date,p text default 'IMSS') returns jsonb language sql immutable as $$select jsonb_agg(jsonb_build_object('fecha',g::date,'pagador',p) order by g) from generate_series(a::timestamp,b::timestamp,'1 day') g$$;
-- Incapacidad del 12/12 al 08/01 de la persona 1, aplicada con semanas de siete días; créditos con capturas de esas semanas.
insert into control_casos_imss(id,obra_id,trabajador_id,tipo_caso,certificado_desde,certificado_hasta,dias_certificados,folio_certificado) values('ca000000-0000-0000-0000-000000000001',ob(1),idw(1),'INCAPACIDAD','2026-12-12','2027-01-08',28,'X1');
insert into control_casos_imss_semanas(caso_id,anio,semana,detalle_dias,dias_imss_estimados,dias_sin_salario_patronal) values
 ('ca000000-0000-0000-0000-000000000001',2026,38,dias('2026-12-14','2026-12-20'),7,7),('ca000000-0000-0000-0000-000000000001',2026,39,dias('2026-12-21','2026-12-27'),7,7),
 ('ca000000-0000-0000-0000-000000000001',2026,40,dias('2026-12-28','2027-01-03'),7,7),('ca000000-0000-0000-0000-000000000001',2027,41,dias('2027-01-04','2027-01-08'),5,5);
select platinum_internal.imss_guardar_importe_periodo('ca000000-0000-0000-0000-000000000001',40,2400.26);
select platinum_internal.imss_guardar_importe_periodo('ca000000-0000-0000-0000-000000000001',41,1694.53);
create function imss() returns text language sql stable as $$select string_agg(semana||':'||jsonb_array_length(detalle_dias)||':'||estado,' ' order by semana) from control_casos_imss_semanas where semana in(40,41)$$;
insert into descuentos(id,trabajador_id,obra_id,tipo,monto,recurrente,excepciones,ajustes_semana) values
 ('dc000000-0000-0000-0000-000000000001',idw(3),ob(1),'PRESTAMO',500,true,'{"S40":"SUSPENDER","_fechas":{"S40":{"desde":"2026-12-28","hasta":"2027-01-03"}}}','{}'),
 ('dc000000-0000-0000-0000-000000000002',idw(10),ob(1),'PRESTAMO',500,true,'{"S40":"SUSPENDER","_fechas":{"S40":{"desde":"2026-12-28","hasta":"2027-01-03"}}}','{}');
create function hastas() returns text language sql stable as $$select string_agg(excepciones->'_fechas'->'S40'->>'hasta',' ' order by id) from descuentos where recurrente$$;
create table antes as select foto() f,imss() i,hastas() h;
`;
const ESCENARIOS=String.raw`
select ok((select foto()=f from antes),'La migración sola no cambia los días de nadie');
-- Entradas
select falla($$select prever(partida()||centros(1)||'{"personas":[]}')$$,'Elige al menos a una persona','Sin personas no hay grupo');
select falla($$select prever(partida()||centros(1)||'{"quitar":true}')$$,'Elige al menos a una persona','Quitar exige decir a quién');
select falla($$select prever(completa(2,41)||centros(1))$$,'no es de nómina semanal','Una persona de quincena no entra');
select falla($$select prever(completa(2,20)||centros(1))$$,'ya no está activa','Una baja no entra');
select falla($$select prever(completa(2,25)||centros(1))$$,'Vuelve a elegirlas','Ni alguien de un centro no elegido');
-- «ids» no se acepta desde fuera: sin «personas» es un cambio de todo el centro
select ok((select jsonb_array_length(r->'centros')=1 and not r->'centros'->0 ? 'ids' and (r->'centros'->0->>'activos')::int=19 from(select prever(partida()||centros(1)||jsonb_build_object('ids',ids(2),'quitar',false)) r) z),'La lista interna no se puede mandar desde la pantalla');
-- 1. El centro parte la semana y después se elige a quién se le paga completa
create table g1 as select guardar(partida()||centros(1)) r;
select ok((select rango(2,40)='2026-12-28/2026-12-31' and rango(2,41)='2027-01-01/2027-01-10' and imss()='40:4:APLICADO 41:8:APLICADO'),'El centro entero en 4 y 10 días');
create table p1 as select prever(completa(1,2,3)||centros(1)) r;
select ok((select jsonb_array_length(r->'centros')=1 and jsonb_array_length(r->'centros'->0->'personas')=3 and (r->'centros'->0->>'activos')::int=3 and not (r->'centros'->0->>'propios')::boolean and r->'centros'->0->'primera'->>'hasta'='2027-01-03' and (r->'centros'->0->'primera'->>'dias')::int=7 and r->'centros'->0->'primera'->'antes'->>'hasta'='2026-12-31' and r->'centros'->0->'segunda'->>'desde'='2027-01-04' and jsonb_array_length(r->'centros'->0->'bloqueos')=0 and (r->'centros'->0->>'cambia')::boolean from p1),'La previa del grupo: de 4 a 7 días, y la siguiente del 4 al 10');
select ok((select r->'centros'->0->'imss'->0->>'dias_primera'='7' and r->'centros'->0->'imss'->0->>'dias_segunda'='5' from p1),'La incapacidad de la persona 1 vuelve a 7 y 5 días');
select ok((select r->'centros'->0->'avisos'->0->>'texto' ~ '#3 PRESTAMO \(S40\)' and r->'centros'->0->'avisos'->0->>'texto' !~ '#10' from p1),'Avisa sólo del crédito de los elegidos');
create table g2 as select guardar(completa(1,2,3)||centros(1)||'{"filtro":"CASA (3 de 5)"}') r;
select ok((select r->>'guardados'='1' and r->'centros'->0->>'personas'='3' from g2),'Guarda al grupo');
select ok((select bool_and(rango(n,40)='2026-12-28/2027-01-03' and rango(n,41)='2027-01-04/2027-01-10') from unnest(array[1,2,3]) n),'Los elegidos llevan la semana completa y la siguiente también');
select ok((select bool_and(rango(n,40)='2026-12-28/2026-12-31' and rango(n,41)='2027-01-01/2027-01-10') from generate_series(4,19) n),'El resto del centro sigue en 4 y 10 días');
select ok((select bool_and((select count(*)=14 and count(distinct k)=2 and min(k)=40 and max(k)=41 from(select semana(n,g::date) k from generate_series(timestamp '2026-12-28','2027-01-10','1 day') g) z)) from generate_series(1,19) n),'Cada persona tiene catorce días en dos nóminas: ninguno sin nómina ni en dos');
select ok(semana(2,'2027-01-02')=40 and semana(4,'2027-01-02')=41 and semana(2,'2026-12-27')=39 and semana(2,'2027-01-11')=42,'El 2 de enero es de la 40 para unos y de la 41 para otros');
select ok((platinum_internal.periodo_fechas(ob(1),40,'SEMANAL')->>'hasta')='2026-12-31' and platinum_internal.periodo_semana_de_fecha(ob(1),'2027-01-02','SEMANAL')=41,'El calendario del centro no cambió');
select ok(imss()='40:7:APLICADO 41:5:APLICADO' and (select count(*)=2 from descuentos where trabajador_id=idw(1) and activo and ajustes_semana ? '_periodo_movido'),'Los días de la incapacidad siguieron a la persona y quedan por recalcular');
select ok(hastas()='2027-01-03 2026-12-31','La suspensión del crédito sigue a la nómina de cada quien');
select ok((select (q).parametros->>'dias_pago'='7' and (q).fecha_pago='2026-12-30' and (q).desde='2026-12-28' from(select platinum_internal.periodo_parametros_de(ob(1),idw(2),'2027-01-02') q) z) and (select (q).hasta='2027-01-10' and (q).parametros->>'dias_pago'='10' from(select platinum_internal.periodo_parametros_de(ob(1),idw(4),'2027-01-02') q) z),'Los parámetros de cada quien, por fecha');
select ok((platinum_internal.periodo_parametros_de(ob(1),idw(2),null,41)).id is null and platinum_internal.periodo_fecha_pago_de(ob(1),idw(2),'2027-01-04')='2027-01-08' and platinum_internal.periodo_fecha_pago_de(ob(1),idw(2),'2026-12-28')='2026-12-30' and platinum_internal.periodo_fecha_pago_de(ob(1),idw(4),'2027-01-01')='2027-01-08','La siguiente es una semana normal con pago en viernes');
-- Lectura
select ok((select jsonb_array_length(l->'personas')=6 and l->'personas'->0 ? 'parametros' and l->'periodos'->0->>'hasta' is not null from(select control_periodos_nomina('LISTAR',jsonb_build_object('obra_id',ob(1))) l) z),'El calendario que lee la pantalla trae los periodos propios');
create table l1 as select c from jsonb_array_elements(control_parametros_nomina('LEER','{}')->'centros') c where c->>'obra_id'=ob(1)::text;
select ok((select jsonb_array_length(c->'personas')=3 and c->'personas'->0->'primera'->>'hasta'='2027-01-03' and c->'personas'->0->'segunda'->>'desde'='2027-01-04' and c->'personas'->0->>'contratista'='CASA' and (select x->>'activos'='5' from jsonb_array_elements(c->'contratistas') x where x->>'nombre'='CASA') and c->'historial' @> '[{"accion":"GUARDAR_PERSONAS","despues":{"filtro":"CASA (3 de 5)"}}]' and not jsonb_path_exists(c->'historial','$[*] ? (@.accion=="GUARDAR_PERSONAS").despues.primera') from l1),'LEER dice quiénes son, de qué contratista y cuántos tiene');
select ok((select bool_and(p->>'numero'='1') and count(*)=2 from l1,jsonb_array_elements(c->'imss_pendientes') p) and (select (p->>'dias')::int=7 from l1,jsonb_array_elements(c->'imss_pendientes') p where p->>'semana'='40'),'La incapacidad por recalcular sale con los días de la persona');
select ok((select count(*)=2 from control_bitacora where modulo='PARAMETROS_NOMINA' and obra_id=ob(1)) and (select count(*)=1 from control_bitacora where accion='GUARDAR_PERSONAS' and jsonb_array_length(detalle->'personas')=3),'Queda en la bitácora con las personas');
-- 2. Cambiar algo del centro no toca a quienes tienen lo suyo
select ok((select prever(partida()||centros(1)||'{"primera":{"fecha_pago":"2026-12-31"}}')->'centros'->0->'avisos' @> '[{"tipo":"PERSONAS","cantidad":3}]'),'El cambio del centro avisa que hay personas con lo suyo');
insert into descuentos(id,trabajador_id,obra_id,tipo,motivo,monto,semana) values('de000000-0000-0000-0000-000000000001',idw(2),ob(1),'FALTA','1 FALTA',400,'S40');
select ok((select bloqueo(partida()||centros(1)||'{"primera":{"fecha_pago":"2026-12-31"}}')=''),'La falta de alguien con lo suyo no detiene el cambio del centro');
create table g3 as select guardar(partida()||centros(1)||'{"primera":{"fecha_pago":"2026-12-31"}}') r;
select ok(rango(2,40)='2026-12-28/2027-01-03' and platinum_internal.periodo_fecha_pago_de(ob(1),idw(2),'2026-12-28')='2026-12-30' and platinum_internal.periodo_fecha_pago_de(ob(1),idw(5),'2026-12-28')='2026-12-31' and imss()='40:7:APLICADO 41:5:APLICADO','El centro cambió su pago; los elegidos conservan días y pago');
-- 3. Capturas: sólo detienen las de los elegidos
select ok((select bloqueo(completa(4,5)||centros(1))=''),'La falta de otra persona no detiene al grupo');
select ok((select bloqueo(completa(1,2,3)||centros(1)||'{"corte":"2026-12-31"}') ~ '1 persona.*#2 \(S40\)'),'La de una persona elegida sí, y dice de quién es');
select falla($$select guardar(completa(2)||centros(1)||'{"corte":"2026-12-31"}')$$,'CENTRO UNO: Hay 1 persona','Y no guarda');
update descuentos set activo=false where id='de000000-0000-0000-0000-000000000001';
-- 4. Grupos distintos en la misma nómina y mezcla de quien ya tenía algo propio
create table g4 as select guardar(partida()||centros(1)||jsonb_build_object('personas',ids(2,4),'corte','2027-01-01','primera','{"fecha_pago":"2026-12-30","subsidio":"NO"}'::jsonb)) r;
select ok((select r->>'guardados'='2' and jsonb_array_length(r->'centros')=2 from g4) and rango(2,40)='2026-12-28/2027-01-01' and rango(4,41)='2027-01-02/2027-01-10' and rango(3,40)='2026-12-28/2027-01-03' and rango(5,40)='2026-12-28/2026-12-31','Tres reglas distintas en la misma nómina');
select ok((platinum_internal.periodo_parametros_de(ob(1),idw(4),null,40)).parametros->>'subsidio'='NO' and (platinum_internal.periodo_parametros_de(ob(1),idw(5),null,40)).parametros->>'subsidio'='NORMAL','Y también otra regla de subsidio');
-- 5. Volver al centro
select ok((select (c->>'cambia')::boolean and c->'primera'->>'hasta'='2026-12-31' and c->'primera'->>'fecha_pago'='2026-12-31' and (c->>'quitar')::boolean from jsonb_array_elements(prever('{"fecha":"2026-12-28","quitar":true}'::jsonb||jsonb_build_object('personas',ids(2,4))||centros(1))->'centros') c),'Quitar enseña lo que tiene el centro');
create table g5 as select guardar('{"fecha":"2026-12-28","quitar":true}'::jsonb||jsonb_build_object('personas',ids(1,2,3,4))||centros(1)) r;
select ok((select count(*)=0 from platinum_internal.parametros_nomina_personas) and rango(2,40)='2026-12-28/2026-12-31' and platinum_internal.periodo_fecha_pago_de(ob(1),idw(2),'2026-12-28')='2026-12-31' and imss()='40:4:APLICADO 41:8:APLICADO' and hastas()='2026-12-31 2026-12-31','Vuelven a lo del centro, con su incapacidad y su crédito');
select falla($$select guardar('{"fecha":"2026-12-28","quitar":true}'::jsonb||jsonb_build_object('personas',ids(2))||centros(1))$$,'esas personas ya están así','Quitar dos veces no hace nada');
-- 6. Al revés: primero las personas, luego el centro; y el centro vuelve a semanas normales
create table g6 as select guardar('{"fecha":"2026-12-28","restablecer":true}'::jsonb||centros(1)) r;
select ok((select foto()=f and imss()=i and hastas()=h from antes),'Todo vuelve a como estaba al principio');
create table g7 as select guardar('{"fecha":"2026-12-28","corte":"2027-01-03"}'::jsonb||jsonb_build_object('personas',ids(1,2,3))||centros(1)) r;
select ok((select count(*)=6 and bool_and(parametros is null) from platinum_internal.parametros_nomina_personas) and (select foto()=f from antes),'Fijar la semana normal antes de partir el centro: nada cambia todavía');
create table g8 as select guardar(partida()||centros(1)) r;
select ok(rango(2,40)='2026-12-28/2027-01-03' and platinum_internal.periodo_fecha_pago_de(ob(1),idw(2),'2026-12-28')='2027-01-01' and rango(4,40)='2026-12-28/2026-12-31' and imss()='40:7:APLICADO 41:5:APLICADO' and hastas()='2027-01-03 2026-12-31' and (platinum_internal.periodo_parametros_de(ob(1),idw(2),'2026-12-29')).id is null,'Al partir el centro, los fijados siguen con su semana normal');
-- 7. Al centro normal, a unos sí se les parte
create table g9 as select guardar(partida()||centros(2)||jsonb_build_object('personas',ids(21,22))) r;
select ok(rango(21,53)='2026-12-28/2026-12-31' and rango(21,54)='2027-01-01/2027-01-10' and rango(23,53)='2026-12-28/2027-01-03' and semana(21,'2027-01-02')=54 and semana(23,'2027-01-02')=53 and (select count(*)=0 from platinum_internal.periodos_nomina where obra_id=ob(2)),'En un centro normal, sólo a dos personas se les parte');
select ok((platinum_internal.periodo_parametros_de(ob(2),idw(21),'2027-01-02')).id is not null and (platinum_internal.periodo_parametros_de(ob(2),idw(23),'2027-01-02')).id is null,'Y sólo ellas tienen parámetros');
-- 8. Centro con calendario documentado y dos centros de una vez
create table g10 as select guardar(partida()||centros(2,3)||jsonb_build_object('personas',ids(24,31,32))) r;
select ok((select r->>'guardados'='2' from g10) and rango(31,23)='2026-12-28/2026-12-31' and rango(33,23)='2026-12-28/2027-01-03' and semana(31,'2027-01-05')=24 and (platinum_internal.periodo_fechas_de(ob(3),idw(31),23,'SEMANAL')->>'numero_noi')='54','Centro documentado: conserva su número NOI');
-- 9. Otras dos nóminas que se cruzan
select ok((select bloqueo('{"fecha":"2027-01-04","corte":"2027-01-08"}'::jsonb||jsonb_build_object('personas',ids(21))||centros(2)) ~ 'se cruzan con éstas'),'No deja traslapar dos parejas de nóminas de una persona');
select ok((select bloqueo('{"fecha":"2027-01-04","corte":"2027-01-08"}'::jsonb||centros(2)) ~ 'se cruzan con éstas') and (select bloqueo('{"fecha":"2027-01-04","corte":"2027-01-08"}'::jsonb||jsonb_build_object('personas',ids(25))||centros(2))=''),'Ni al centro; quien no tiene nada propio sí puede');
-- 10. Cierre autorizado, permisos y firma
insert into control_cierres_nomina(id,obra_id,semana,periodo,estado,formula_version,snapshot,snapshot_sha256,creado_por) values('c0000000-0000-0000-0000-000000000040',ob(1),40,'SEMANAL','BORRADOR','v','{"desde":"2026-12-28","hasta":"2026-12-31"}','x',auth.uid());
insert into control_flujo_cierres(cierre_id,obra_id,sucio) values('c0000000-0000-0000-0000-000000000040',ob(1),false);
create table g11 as select guardar(completa(6)||centros(1)) r;
select ok((select sucio from control_flujo_cierres) and (select count(*)=1 from jsonb_array_elements(prever(completa(7)||centros(1))->'centros'->0->'avisos') a where a->>'tipo'='CIERRE'),'La fotografía en borrador queda por volver a preparar');
update control_cierres_nomina set estado='AUTORIZADO';
select ok((select bloqueo(completa(7)||centros(1)) ~ 'semana 40 ya está en autorizado'),'Con la semana autorizada no se cambia a nadie');
update control_cierres_nomina set estado='CANCELADO';
set t.lectura='si';select falla($$select guardar(completa(7)||centros(1))$$,'Sin permiso','Cuenta de lectura: no guarda');set t.lectura='';
select set_config('t.oculta',ob(1)::text,false);select falla($$select prever(completa(7)||centros(1))$$,'Sin permiso|fuera','Centro ajeno: ni lo ve');
select ok((platinum_internal.periodo_propio(ob(1),idw(2),40)).trabajador_id is null,'Ni sus periodos propios');set t.oculta='';
select falla($$select control_parametros_nomina('GUARDAR',completa(7)||centros(1)||'{"firma":"x","confirmado":true,"referencia":"Semana completa"}')$$,'cambió desde la vista previa','Sin la firma de la previa no guarda');
select ok(not has_table_privilege('authenticated','platinum_internal.parametros_nomina_personas','select') and not has_table_privilege('anon','platinum_internal.parametros_nomina_personas','select') and (select relrowsecurity from pg_class where oid='platinum_internal.parametros_nomina_personas'::regclass) and not has_function_privilege('anon','platinum_internal.periodo_propio(uuid,uuid,integer,date)','execute') and not has_function_privilege('authenticated','platinum_internal.parametros_nomina_toca(uuid,uuid,uuid[],integer,integer)','execute'),'La tabla y sus funciones no quedan abiertas');
-- 11. Al pasar a quincena, lo propio deja de contar
update trabajadores set periodo_pago='QUINCENAL' where id=idw(6);
select ok((platinum_internal.periodo_propio(ob(1),idw(6),40)).trabajador_id is null,'Quien pasa a quincena ya no lleva días semanales propios');
-- 12. La tabla no admite incoherencias
select falla($$insert into platinum_internal.parametros_nomina_personas(obra_id,trabajador_id,clave_operativa,parte,lunes,desde,hasta,fecha_pago,referencia) values(ob(1),idw(8),40,1,'2026-12-28','2026-12-28','2026-12-31','2026-12-30','x')$$,'parametros_nomina_personas_normal','Sin parámetros sólo cabe una semana normal');
select falla($$insert into platinum_internal.parametros_nomina_personas(obra_id,trabajador_id,clave_operativa,parte,lunes,desde,hasta,fecha_pago,parametros,referencia) values(ob(1),idw(8),40,1,'2026-12-28','2026-12-28','2026-12-31','2026-12-30','{"dias_pago":7,"dias_laborables":6,"subsidio":"NORMAL","prestamos":"COMPLETO"}','x')$$,'parametros_nomina_personas_reglas','Los días deben coincidir con las fechas');
`;
(async()=>{
 const db=new PGlite();
 await db.exec(fs.readFileSync(base,'utf8'));
 const FALTAN=/select pg_temp\.pn_parche\('(?:public\.(?:control_aguinaldo|control_jornada|control_conciliacion_semanal|control_visor_pagos|infonavit_confirmar_cambios)|platinum_internal\.(?:aguinaldo_contexto_ciclo|banco_fuentes_filtro))\([\s\S]*?\$b\$\);\n/g;
 await db.exec(fs.readFileSync(path.join(dir,previa),'utf8').replace(FALTAN,'').replace(/do \$vista\$[\s\S]*?end\$vista\$;/,''));
 await db.exec(fs.readFileSync(vigentes,'utf8'));
 for(const m of nueva)await db.exec(fs.readFileSync(path.join(dir,m),'utf8'));
 // «Hoy» fijo: la prueba no depende del día en que se ejecuta.
 await db.exec("create or replace function platinum_internal.conciliacion_hoy() returns date language sql stable as $$select date '2026-12-29'$$;");
 await db.exec(DATOS);await db.exec(ESCENARIOS);
 const r=(await db.query('select n,ok,m from resultados order by n')).rows;
 for(const x of r)if(!x.ok)console.log('FALLA',x.n,x.m);
 assert(r.every(x=>x.ok),'hay escenarios fallidos');
 console.log(`PASS parámetros por persona en PostgreSQL: ${r.length} comprobaciones`);
})().catch(e=>{console.error(e.message,e.position||'',e.where||'',e.detail||'');process.exit(1);});
