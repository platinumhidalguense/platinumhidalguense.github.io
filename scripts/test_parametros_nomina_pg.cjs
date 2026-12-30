// 29/12/2026. Parámetros de nómina en PostgreSQL local (PGlite) con las funciones privadas tal como están en producción y
// datos ficticios: la semana del cambio de año se parte en 4 y 10 días, sin huecos ni traslapes, en centros con numeración
// corrida y en centros con calendario documentado; pago, corte, aviso y prerregistro; incapacidad que cruza el corte;
// capturas y cierres que lo impiden; restablecer deja todo igual que antes; permisos y firma.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations'),base=path.join(root,'work/parametros_nomina_base.sql');
const mig=fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>/_parametros_nomina.*\.sql$/.test(n)&&!/_(?:ceav_2027|personas.*)\.sql$/.test(n)).sort();
if(!mig||!mig.length||!fs.existsSync(base)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de parámetros de nómina requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
const DATOS=String.raw`
select set_config('t.uid','aaaaaaaa-0000-0000-0000-000000000001',false);
insert into obras(id,nombre,empresa_codigo,fecha_inicio,semana_base) values
 ('0b000000-0000-0000-0000-000000000001','CENTRO UNO','PLATINUM','2026-03-30',null),
 ('0b000000-0000-0000-0000-000000000002','CENTRO DOS','PLATINUM','2026-01-10','2025-12-29'),
 ('0b000000-0000-0000-0000-000000000003','CENTRO JIRE','JIRE','2026-07-27',null),
 ('0b000000-0000-0000-0000-000000000004','CENTRO QUINCENAL','PLATINUM',null,null);
create function idw(n int) returns uuid language sql immutable as $$select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function ob(n int) returns uuid language sql immutable as $$select ('0b000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
insert into trabajadores(id,obra_id,no_trab,nombres,estatus,periodo_pago,fecha_alta,sd,sdi,sal_semanal)
 select idw(n),ob(case when n<=20 then 1 when n<=30 then 2 when n<=40 then 3 else 4 end),n,'PERSONA '||n,'ACTIVO',case when n>40 then 'QUINCENAL' else 'SEMANAL' end,'2026-04-01',362,380,2400.26 from generate_series(1,45) n;
insert into platinum_internal.periodos_nomina(obra_id,empresa_codigo,ejercicio,periodicidad,numero_noi,desde,hasta,clave_operativa,procedencia)
 select ob(3),'JIRE',case when k<=22 then 2026 else 2027 end,'SEMANAL',31+k,date '2026-07-27'+(k-1)*7,date '2026-07-27'+(k-1)*7+6,k,'{"tipo":"DOC"}' from generate_series(1,30) k;
create table resultados(n serial,ok boolean,m text);
create function ok(c boolean,m text) returns void language sql as $$insert into resultados(ok,m) values(coalesce(c,false),m)$$;
create function falla(q text,patron text,m text) returns void language plpgsql as $$begin execute q;perform ok(false,m||' (no falló)');exception when others then perform ok(sqlerrm ~ patron,m||case when sqlerrm ~ patron then '' else ' → '||sqlerrm end);end$$;
create function foto() returns jsonb language sql stable as $$ -- calendario completo de cada centro
 select jsonb_object_agg(o.id,(select jsonb_agg(jsonb_build_array(g::date,platinum_internal.periodo_semana_de_fecha(o.id,g::date,'SEMANAL')) order by g) from generate_series(timestamp '2026-12-01','2027-02-10','1 day') g)
  ||(select jsonb_agg(platinum_internal.periodo_fechas(o.id,s,'SEMANAL')-array['periodo_id'] order by s) from generate_series(case when o.empresa_codigo='JIRE' then 20 else 1 end,case when o.empresa_codigo='JIRE' then 30 else 60 end) s)
  ||(select jsonb_agg(platinum_internal.pagos_fecha_corte(o.id,s) order by s) from generate_series(20,30) s)
  ||(select jsonb_agg(x) from platinum_internal.semanas_de_rango(o.id,'2026-12-20','2027-01-20') x)) from obras o where o.id<>ob(4)$$;
create table antes as select foto() f;
-- Incapacidad del 12/12 al 08/01 aplicada con los días anteriores: S40 siete días y S41 cinco.
insert into control_casos_imss(id,obra_id,trabajador_id,tipo_caso,certificado_desde,certificado_hasta,dias_certificados,folio_certificado) values('ca000000-0000-0000-0000-000000000001',ob(1),idw(1),'INCAPACIDAD','2026-12-12','2027-01-08',28,'X1');
create function dias(a date,b date,p text default 'IMSS') returns jsonb language sql immutable as $$select jsonb_agg(jsonb_build_object('fecha',g::date,'pagador',p) order by g) from generate_series(a::timestamp,b::timestamp,'1 day') g$$;
insert into control_casos_imss_semanas(caso_id,anio,semana,detalle_dias,dias_imss_estimados,dias_sin_salario_patronal) values
 ('ca000000-0000-0000-0000-000000000001',2026,38,dias('2026-12-14','2026-12-20'),7,7),('ca000000-0000-0000-0000-000000000001',2026,39,dias('2026-12-21','2026-12-27'),7,7),
 ('ca000000-0000-0000-0000-000000000001',2026,40,dias('2026-12-28','2027-01-03'),7,7),('ca000000-0000-0000-0000-000000000001',2027,41,dias('2027-01-04','2027-01-08'),5,5);
select platinum_internal.imss_guardar_importe_periodo('ca000000-0000-0000-0000-000000000001',40,2400.26);
select platinum_internal.imss_guardar_importe_periodo('ca000000-0000-0000-0000-000000000001',41,1694.53);
create table imss_antes as select semana,anio,detalle_dias,dias_imss_estimados,dias_sin_salario_patronal,estado,descuento_id from control_casos_imss_semanas;
create table desc_antes as select id,semana,monto,ajustes_semana->'_periodo_nomina' p from descuentos;
-- Créditos fijos con capturas hechas con las semanas de siete días.
insert into descuentos(id,trabajador_id,obra_id,tipo,monto,recurrente,excepciones,ajustes_semana) values
 ('dc000000-0000-0000-0000-000000000001',idw(10),ob(1),'PRESTAMO',500,true,'{"S40":"SUSPENDER","_fechas":{"S40":{"desde":"2026-12-28","hasta":"2027-01-03"}}}','{}'),
 ('dc000000-0000-0000-0000-000000000002',idw(11),ob(1),'INFONAVIT',200,true,'{"S41":"DOBLE","_fechas":{"S41":{"desde":"2027-01-04","hasta":"2027-01-10"}}}','{"S39":{"importe_base":5,"periodo":{"desde":"2026-12-21","hasta":"2026-12-27"}}}'),
 ('dc000000-0000-0000-0000-000000000003',idw(12),ob(1),'FONACOT',160,true,'{}','{"S40":{"importe_base":100,"extra":3,"periodo":{"desde":"2026-12-28","hasta":"2027-01-03"}},"_periodos":[{"desde":"2027-01-04","hasta":"2027-01-10","importe_base":70},{"desde":"2026-12-14","hasta":"2026-12-20","importe_base":60}]}'),
 ('dc000000-0000-0000-0000-000000000004',idw(13),ob(1),'PRESTAMO',90,true,'{"S30":"SUSPENDER"}','{}'),
 ('dc000000-0000-0000-0000-000000000005',idw(42),ob(4),'PRESTAMO',90,true,'{"S40":"SUSPENDER","_fechas":{"S40":{"desde":"2026-12-28","hasta":"2027-01-03"}}}','{}');
create table cred_antes as select id,excepciones,ajustes_semana from descuentos where recurrente;
create table par as select '{"fecha":"2026-12-28","corte":"2026-12-31","primera":{"fecha_pago":"2026-12-30"},"segunda":{"fecha_pago":"2027-01-08"}}'::jsonb p;
create function prever(q jsonb) returns jsonb language sql as $$select control_parametros_nomina('PREVER',q)$$;
create function guardar(q jsonb) returns jsonb language sql as $$select control_parametros_nomina('GUARDAR',q||jsonb_build_object('firma',prever(q)->>'firma','confirmado',true,'referencia','Cambio de año'))$$;
create function bloqueo(q jsonb,i int default 0) returns text language sql as $$select coalesce((select string_agg(b->>'texto',' | ') from jsonb_array_elements(prever(q)->'centros'->i->'bloqueos') b),'')$$;
`;
const ESCENARIOS=String.raw`
select ok((select foto()=f from antes),'La migración sola no cambia ninguna semana, corte ni clave');
select ok((select count(*)=2 and bool_and(estado='APLICADO') from control_casos_imss_semanas where semana in(40,41)),'Incapacidad de prueba aplicada en S40 y S41');
-- Lectura
select ok((select jsonb_array_length(control_parametros_nomina('LEER','{}')->'centros')=3),'LEER lista sólo centros con nómina semanal');
select ok((select (control_parametros_nomina('LEER','{}')->'centros'->0->>'activos')::int>0),'LEER trae activos');
-- Previa de los tres centros
create table previa as select prever((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1),ob(2),ob(3)))) r;
select ok((select jsonb_array_length(r->'centros')=3 from previa),'La previa trae los tres centros');
select ok((select bool_and((c->'primera'->>'dias')::int=4 and (c->'segunda'->>'dias')::int=10 and c->'primera'->>'desde'='2026-12-28' and c->'primera'->>'hasta'='2026-12-31' and c->'segunda'->>'desde'='2027-01-01' and c->'segunda'->>'hasta'='2027-01-10' and jsonb_array_length(c->'bloqueos')=0 and (c->>'cambia')::boolean) from previa,jsonb_array_elements(r->'centros') c),'4 días (28–31 dic) y 10 días (1–10 ene) sin bloqueos en los tres');
select ok((select array_agg((c->'primera'->>'semana')::int order by c->>'nombre')=array[23,53,40] or array_agg((c->'primera'->>'semana')::int order by c->>'nombre')=array[53,23,40] from previa,jsonb_array_elements(r->'centros') c),'Cada centro conserva su número de semana (40, 53 y 23)');
select ok((select c->'imss'->0->>'dias_primera'='4' and c->'imss'->0->>'dias_segunda'='8' from previa,jsonb_array_elements(r->'centros') c where c->>'obra_id'=ob(1)::text),'La incapacidad queda en 4 y 8 días');
select ok((select count(*)=30 from platinum_internal.periodos_nomina),'La previa no guarda nada');
select ok((select v->>'cantidad'='4' and v->>'texto' ~ '#10 PRESTAMO \(S40\)' and v->>'texto' ~ '#11 INFONAVIT \(S41\)' and v->>'texto' ~ '#12 FONACOT \(S40\)' and v->>'texto' !~ '#13' from previa,jsonb_array_elements(r->'centros') c,jsonb_array_elements(c->'avisos') v where c->>'obra_id'=ob(1)::text and v->>'tipo'='CREDITOS'),'La previa dice qué créditos suspendidos, dobles o ajustados hay que revisar');
-- Permiso de salud
set t.salud='no';
create table previa2 as select prever((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)))) r;
select ok((select jsonb_array_length(r->'centros'->0->'imss')=0 and r::text !~ 'ca000000' and r->'centros'->0->'bloqueos'->0->>'texto' ~ 'administración o contabilidad' and not exists(select 1 from jsonb_array_elements(r->'centros'->0->'avisos') v where v->>'tipo'='IMSS') from previa2),'Sin permiso de salud no se dice de quién es la incapacidad');
select falla($$select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1))))$$,'administración o contabilidad','Y con incapacidades no guarda');
select ok((select jsonb_array_length(prever((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(2))))->'centros'->0->'bloqueos')=0),'Sin incapacidades, una cuenta de escritura sí puede');
set t.salud='si';
select ok((select r2->>'firma'=(select r->>'firma' from previa2) from (select prever((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)))) r2) z),'La firma es la misma para todas las cuentas');
-- Firma, confirmación y permisos
select falla($$select control_parametros_nomina('GUARDAR',(select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)),'firma','x','confirmado',true,'referencia','Cambio de año'))$$,'cambió desde la vista previa','Sin la firma de la previa no guarda');
select falla($$select control_parametros_nomina('GUARDAR',q||jsonb_build_object('firma',prever(q)->>'firma','referencia','Cambio de año')) from (select (select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1))) q) z$$,'Confirma','Sin confirmar no guarda');
select falla($$select control_parametros_nomina('GUARDAR',q||jsonb_build_object('firma',prever(q)->>'firma','confirmado',true,'referencia','x')) from (select (select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1))) q) z$$,'motivo','Sin motivo no guarda');
set t.lectura='si';select falla($$select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1))))$$,'Sin permiso','Cuenta de lectura: no guarda');
select ok((select not (control_parametros_nomina('LEER','{}')->>'escritura')::boolean),'Cuenta de lectura: sí consulta');set t.lectura='';
set t.registrado='no';select falla($$select control_parametros_nomina('LEER','{}')$$,'cuenta operativa','Cuenta sin registro (contratos): ni lee');set t.registrado='si';
select set_config('t.oculta',ob(2)::text,false);select falla($$select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1),ob(2))))$$,'Sin permiso','Centro ajeno: rechaza todo el lote');
select ok((select jsonb_array_length(control_parametros_nomina('LEER','{}')->'centros')=2),'LEER oculta el centro ajeno');set t.oculta='';
set t.empresas='PLATINUM';select falla($$select prever((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(3))))$$,'fuera de alcance','Empresa ajena rechazada');set t.empresas='PLATINUM,JIRE';
-- Entradas fuera de rango
select ok((select bloqueo((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)),'corte','2027-01-10')) ~ 'de 1 a 13 días'),'La segunda no puede quedar vacía');
select ok((select bloqueo((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)),'corte','2026-12-27')) ~ 'de 1 a 13 días'),'La primera no puede quedar vacía');
select ok((select bloqueo((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)),'primera','{"fecha_pago":"2027-03-01"}'::jsonb)) ~ 'Revisa la fecha de pago'),'Fecha de pago fuera de lugar');
select ok((select bloqueo((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)),'primera','{"subsidio":"OTRO"}'::jsonb)) ~ 'no válido'),'Parámetro desconocido');
-- Capturas y cierres que lo impiden
insert into descuentos(id,trabajador_id,obra_id,tipo,motivo,monto,semana) values('de000000-0000-0000-0000-000000000001',idw(5),ob(1),'FALTA','1 FALTA',400,'S40');
select ok((select bloqueo((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)))) ~ '1 persona.*#5 \(S40\)'),'Una falta capturada impide partir y dice de quién es');
select falla($$select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1),ob(2))))$$,'CENTRO UNO: Hay 1 persona','Con falta capturada no guarda ningún centro');
update descuentos set activo=false where id='de000000-0000-0000-0000-000000000001';
insert into control_cierres_nomina(id,obra_id,semana,periodo,estado,formula_version,snapshot,snapshot_sha256,creado_por) values('c0000000-0000-0000-0000-000000000040',ob(2),53,'SEMANAL','AUTORIZADO','v','{"desde":"2026-12-28","hasta":"2027-01-03"}','x',auth.uid());
select ok((select bloqueo((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(2)))) ~ 'semana 53 ya está en autorizado'),'Cierre autorizado lo impide');
update control_cierres_nomina set estado='BORRADOR';insert into control_flujo_cierres(cierre_id,obra_id,sucio) values('c0000000-0000-0000-0000-000000000040',ob(2),false);
insert into control_jornada_eventos(id,obra_id,empresa_codigo,trabajador_id,identidad,tipo,fecha_trabajada,semana_servicio,captura,calculo,bruto,exento,gravado,periodicidad,desde_origen,hasta_origen,semana_aplicacion,desde_aplicacion,hasta_aplicacion,fecha_pago,periodo_aplicacion,clave_idempotencia,firma_solicitud,creado_por)
 values(gen_random_uuid(),ob(1),'PLATINUM',idw(6),'x','EXTRA','2026-12-28','2026-12-28','{}','{}',1,0,1,'SEMANAL','2026-12-28','2027-01-03',40,'2026-12-28','2027-01-03','2027-01-01','{}',gen_random_uuid(),'x',auth.uid());
select ok((select bloqueo((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)))) ~ 'horas extra'),'Horas extra capturadas lo impiden');
update control_jornada_eventos set estado='ANULADO';
-- Guardar los tres centros
create table g1 as select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1),ob(2),ob(3)))) r;
select ok((select r->>'guardados'='3' from g1),'Guarda los tres centros de una vez');
select ok((select bool_and((select count(distinct k)=14/7 and count(*)=14 from(select platinum_internal.periodo_semana_de_fecha(o.id,g::date,'SEMANAL') k from generate_series(timestamp '2026-12-28','2027-01-10','1 day') g) z)) from obras o where o.id<>ob(4)),'Catorce días seguidos, dos nóminas, sin huecos');
select ok((select bool_and((platinum_internal.periodo_fechas(o.id,k,'SEMANAL')->>'hasta')::date-(platinum_internal.periodo_fechas(o.id,k,'SEMANAL')->>'desde')::date+1=4 and (platinum_internal.periodo_fechas(o.id,k+1,'SEMANAL')->>'hasta')::date-(platinum_internal.periodo_fechas(o.id,k+1,'SEMANAL')->>'desde')::date+1=10 and platinum_internal.periodo_fechas(o.id,k+2,'SEMANAL')->>'desde'='2027-01-11' and platinum_internal.periodo_fechas(o.id,k-1,'SEMANAL')->>'hasta'='2026-12-27')
  from (values(ob(1),40),(ob(2),53),(ob(3),23)) o(id,k)),'S(n)=4 días, S(n+1)=10 días; la anterior y la siguiente intactas');
select ok((select platinum_internal.periodo_fechas(ob(1),40,'SEMANAL')->'parametros'->>'dias_pago'='4' and platinum_internal.periodo_fechas(ob(1),40)->>'fecha_pago'='2026-12-30' and not platinum_internal.periodo_fechas(ob(1),42) ? 'parametros'),'El contexto trae días y fecha de pago');
select ok((select platinum_internal.periodo_fecha_pago(ob(1),'2026-12-28')='2026-12-30' and platinum_internal.periodo_fecha_pago(ob(1),'2027-01-01')='2027-01-08' and platinum_internal.periodo_fecha_pago(ob(1),'2027-01-11')='2027-01-15' and platinum_internal.periodo_fecha_pago(ob(4),'2027-01-01')='2027-01-05'),'Fecha de pago por periodo');
select ok((select ejercicio=2026 and numero_noi=54 from platinum_internal.periodos_nomina where obra_id=ob(3) and clave_operativa=23) and (select ejercicio=2027 and numero_noi=55 from platinum_internal.periodos_nomina where obra_id=ob(3) and clave_operativa=24),'JIRE: NOI 54 queda en 2026 y 55 en 2027');
select ok((select ejercicio=2026 from platinum_internal.periodos_nomina where obra_id=ob(1) and clave_operativa=40) and (select ejercicio=2027 from platinum_internal.periodos_nomina where obra_id=ob(1) and clave_operativa=41),'Ejercicio 2026 y 2027 en el centro corrido');
select ok((select array_agg(x order by x)=array[39,40,41,42,43] from platinum_internal.semanas_de_rango(ob(1),'2026-12-21','2027-01-19') x),'Semanas de un rango');
select ok((select array_agg(x order by x)=array[41] from platinum_internal.semanas_de_rango(ob(1),'2027-01-01','2027-01-03') x),'1–3 de enero sólo toca la segunda');
select ok((select array_agg(x order by x)=array[40] from platinum_internal.semanas_de_rango(ob(1),'2026-12-29','2026-12-31') x),'29–31 de diciembre sólo toca la primera');
select ok(platinum_internal.pagos_fecha_corte(ob(1),40) at time zone 'America/Mexico_City'='2026-12-31 12:00' and platinum_internal.pagos_fecha_corte(ob(1),41) at time zone 'America/Mexico_City'='2027-01-09 12:00' and platinum_internal.pagos_fecha_corte(ob(1),42) at time zone 'America/Mexico_City'='2027-01-16 12:00' and platinum_internal.pagos_fecha_corte(ob(3),23) at time zone 'America/Mexico_City'='2026-12-31 12:00','Corte de pagos: día siguiente al pago, mediodía');
select ok(platinum_internal.prerregistro_inicio(ob(1),40)::date<='2026-12-29','El prerregistro abre antes del pago del 30');
select ok((select sucio from control_flujo_cierres where cierre_id='c0000000-0000-0000-0000-000000000040'),'El borrador existente queda por preparar de nuevo');
select ok((select excepciones='{"S40":"SUSPENDER","_fechas":{"S40":{"desde":"2026-12-28","hasta":"2026-12-31"}}}' and monto=500 from descuentos where id='dc000000-0000-0000-0000-000000000001'),'Préstamo suspendido en S40: sigue suspendido en la nómina de 4 días');
select ok((select excepciones='{"S41":"DOBLE","_fechas":{"S41":{"desde":"2027-01-01","hasta":"2027-01-10"}}}' and ajustes_semana='{"S39":{"importe_base":5,"periodo":{"desde":"2026-12-21","hasta":"2026-12-27"}}}' from descuentos where id='dc000000-0000-0000-0000-000000000002'),'INFONAVIT doble en S41: sigue doble en la de 10 días; el ajuste de S39 intacto');
select ok((select ajustes_semana='{"S40":{"importe_base":100,"extra":3,"periodo":{"desde":"2026-12-28","hasta":"2026-12-31"}},"_periodos":[{"desde":"2027-01-01","hasta":"2027-01-10","importe_base":70},{"desde":"2026-12-14","hasta":"2026-12-20","importe_base":60}]}' from descuentos where id='dc000000-0000-0000-0000-000000000003'),'FONACOT ajustado: sus fechas siguen a la nómina, su importe no cambia');
select ok((select bool_and(d.excepciones=a.excepciones and d.ajustes_semana=a.ajustes_semana) from cred_antes a join descuentos d using(id) where id::text ~ '[45]$'),'Capturas de otras semanas y del personal quincenal intactas');
select ok((select count(*)=3 from platinum_internal.parametros_nomina_auditoria) and (select count(*)=3 from control_bitacora where modulo='PARAMETROS_NOMINA'),'Auditoría y bitácora por centro');
-- Incapacidad repartida
select ok((select detalle_dias=dias('2026-12-28','2026-12-31') and dias_imss_estimados=4 and dias_sin_salario_patronal=4 and estado='APLICADO' from control_casos_imss_semanas where semana=40),'IMSS S40: 4 días');
select ok((select detalle_dias=dias('2027-01-01','2027-01-08') and dias_imss_estimados=8 and dias_sin_salario_patronal=8 and estado='APLICADO' and anio=2027 from control_casos_imss_semanas where semana=41),'IMSS S41: 8 días');
select ok((select detalle_dias=dias('2026-12-21','2026-12-27') from control_casos_imss_semanas where semana=39),'IMSS S39 intacta');
select ok((select d.monto=2400.26 and d.ajustes_semana->'_periodo_nomina'='{"desde":"2026-12-28","hasta":"2026-12-31"}' from descuentos d join control_casos_imss_semanas s on s.descuento_id=d.id where s.semana=40),'El importe aplicado se conserva hasta recalcularlo; sus fechas se actualizan');
select ok((select count(*) from descuentos d where d.activo and d.ajustes_semana ? '_periodo_movido')=2,'Las dos incapacidades quedan marcadas hasta volver a aplicarlas');
select falla($$select control_guardar_semana_imss_detalle('ca000000-0000-0000-0000-000000000001',40,dias('2026-12-28','2027-01-03'),'x',1371.58)$$,'exactamente cada fecha','El calendario IMSS exige los 4 días');
select ok((select jsonb_agg(p->'semana')='[40, 41]' and bool_and(p->>'numero'='1') and jsonb_agg(p->'dias')='[4, 8]' from jsonb_array_elements(control_parametros_nomina('LEER','{}')->'centros') c,jsonb_array_elements(c->'imss_pendientes') p),'LEER dice qué incapacidades faltan de aplicar');
set t.salud='no';select ok((select bool_and(c->'imss_pendientes'='[]') from jsonb_array_elements(control_parametros_nomina('LEER','{}')->'centros') c),'Sin permiso de salud, LEER no las menciona');set t.salud='si';
select control_guardar_semana_imss_detalle('ca000000-0000-0000-0000-000000000001',40,dias('2026-12-28','2026-12-31'),'Parámetros de nómina',1371.58);
select ok((select d.monto=1371.58 and d.activo and d.motivo like '4 DÍA%' from descuentos d join control_casos_imss_semanas s on s.descuento_id=d.id where s.semana=40),'IMSS S40 recalculada a 4 días');
select falla($$select control_guardar_semana_imss_detalle('ca000000-0000-0000-0000-000000000001',40,dias('2026-12-28','2026-12-31'),'x',2400.26)$$,'Importe incompatible','No acepta el sueldo de siete días en un periodo de cuatro');
select ok((select count(*) from descuentos d where d.activo and d.ajustes_semana ? '_periodo_movido')=1,'Al aplicar una, sólo queda pendiente la otra');
select control_guardar_semana_imss_detalle('ca000000-0000-0000-0000-000000000001',41,dias('2027-01-01','2027-01-08'),'Parámetros de nómina',2742.00);
select ok((select count(*) from descuentos d where d.activo and d.ajustes_semana ? '_periodo_movido')=0,'Aplicadas las dos, nada pendiente');
select ok((select d.monto=2742.00 and d.activo and d.motivo like '8 DÍA%' from descuentos d join control_casos_imss_semanas s on s.descuento_id=d.id where s.semana=41),'IMSS S41 recalculada a 8 días');
-- Finiquito de quien se va el lunes 4 de enero o el miércoles 30
select ok((select (platinum_internal.finiquito_dias_semana(w,'2027-01-04',platinum_internal.calendario_periodo(w.id,'2027-01-04'),'{}')->>'propuestos')::int=3 from trabajadores w where id=idw(7)),'Baja el lunes 4 de enero: 3 días (1 a 3)');
select ok((select (platinum_internal.finiquito_dias_semana(w,'2026-12-30',platinum_internal.calendario_periodo(w.id,'2026-12-30'),'{}')->>'propuestos')::int=3 from trabajadores w where id=idw(7)),'Baja el 30 de diciembre: 3 días');
select ok((select (platinum_internal.finiquito_dias_semana(w,'2026-12-28',platinum_internal.calendario_periodo(w.id,'2026-12-28'),'{}')->>'propuestos')::int=0 from trabajadores w where id=idw(7)),'Baja el primer día: 0');
select ok((select (platinum_internal.finiquito_dias_semana(w,'2027-01-13',platinum_internal.calendario_periodo(w.id,'2027-01-13'),'{}')->>'propuestos')::int=3 from trabajadores w where id=idw(7)),'Semana normal: sin cambio');
-- Faltas nuevas: se guardan en su nómina
select ok(platinum_internal.calendario_periodo(idw(7),'2027-01-02')='{"desde":"2027-01-01","hasta":"2027-01-10","semana":41}','Una falta del 2 de enero va a la S41');
-- Volver a guardar lo mismo, sólo cambiar parámetros, y restablecer
select falla($$select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1))))$$,'No hay nada que cambiar','Guardar lo mismo no hace nada');
select ok((select bloqueo('{"fecha":"2027-01-04","corte":"2027-01-08"}'::jsonb||jsonb_build_object('obras',jsonb_build_array(ob(1)))) ~ 'pertenecen a la nómina que empieza el 28/12/2026'),'Con la semana ya partida, el lunes 4 de enero no se confunde con otra nómina');
select guardar('{"fecha":"2026-12-28","segunda":{"fecha_pago":"2027-01-08","prestamos":"PROPORCIONAL"},"primera":{"fecha_pago":"2026-12-30"}}'::jsonb||jsonb_build_object('obras',jsonb_build_array(ob(1))));
select ok((select parametros->>'prestamos'='PROPORCIONAL' and hasta-desde+1=10 from platinum_internal.periodos_nomina where obra_id=ob(1) and clave_operativa=41) and (select hasta='2026-12-31' from platinum_internal.periodos_nomina where obra_id=ob(1) and clave_operativa=40),'Cambiar sólo un parámetro respeta los días ya partidos');
select ok((select array_agg(public.norm_semana(d.semana))=array[41] from descuentos d where d.activo and d.ajustes_semana ? '_periodo_movido'),'Cambiar la regla de la segunda nómina obliga a recalcular sólo su incapacidad');
select ok((select detalle_dias=dias('2027-01-01','2027-01-08') from control_casos_imss_semanas where semana=41),'Sin mover sus días');
-- Un borrador preparado con las semanas partidas no impide volver a unirlas; tampoco uno de semanal y quincenal juntos.
insert into control_cierres_nomina(id,obra_id,semana,periodo,estado,formula_version,snapshot,snapshot_sha256,creado_por) values('c0000000-0000-0000-0000-000000000041',ob(1),40,'SEMANAL','BORRADOR','v','{"desde":"2026-12-28","hasta":"2026-12-31"}','x',auth.uid()),
 ('c0000000-0000-0000-0000-000000000042',ob(1),41,'TODOS','REVISADO','v','{"desde":"2027-01-01","hasta":"2027-01-10"}','x',auth.uid());
insert into control_flujo_cierres(cierre_id,obra_id,sucio) select id,obra_id,false from control_cierres_nomina where id in('c0000000-0000-0000-0000-000000000041','c0000000-0000-0000-0000-000000000042');
select ok(platinum_internal.periodo_fechas(ob(1),41,'TODOS')->>'hasta'='2027-01-10' and platinum_internal.periodo_fechas(ob(1),41,'TODOS')->'parametros'->>'dias_pago'='10','La fotografía de semanal y quincenal usa las fechas de la nómina partida');
select ok((select bloqueo('{"fecha":"2027-01-11","corte":"2027-01-15"}'::jsonb||jsonb_build_object('obras',jsonb_build_array(ob(1))))=''),'La semana siguiente se puede configurar por separado');
select ok((select bloqueo('{"fecha":"2026-12-21","corte":"2026-12-25"}'::jsonb||jsonb_build_object('obras',jsonb_build_array(ob(1)))) ~ 'ya tiene otros días'),'La anterior no se puede mezclar con una ya partida');
create table g2 as select guardar(jsonb_build_object('fecha','2026-12-28','restablecer',true,'obras',jsonb_build_array(ob(1),ob(2),ob(3)))) r;
select ok((select r->>'guardados'='3' from g2),'Restablece los tres');
select ok((select foto()=f from antes),'Restablecer deja calendario, cortes y claves exactamente como antes');
select ok((select bool_and(sucio) from control_flujo_cierres where obra_id=ob(1)) and platinum_internal.periodo_fechas(ob(1),41,'TODOS')='{"desde":"2027-01-04","hasta":"2027-01-10"}','Con borradores de las semanas partidas: vuelven a sus días y quedan por preparar');
select ok((select bool_and(d.excepciones=a.excepciones and d.ajustes_semana=a.ajustes_semana) from cred_antes a join descuentos d using(id)),'Y los créditos suspendidos, dobles y ajustados quedan como estaban');
update control_cierres_nomina set estado='CANCELADO' where id in('c0000000-0000-0000-0000-000000000041','c0000000-0000-0000-0000-000000000042');
select ok((select count(*)=30 and count(*) filter(where parametros is not null)=0 and count(*) filter(where fecha_pago is not null)=0 and count(*) filter(where ejercicio=2027)=8 from platinum_internal.periodos_nomina),'No quedan renglones ni parámetros');
select ok((select bool_and(a.detalle_dias=s.detalle_dias and a.dias_imss_estimados=s.dias_imss_estimados and a.dias_sin_salario_patronal=s.dias_sin_salario_patronal and a.estado=s.estado and a.anio=s.anio) from imss_antes a join control_casos_imss_semanas s using(semana)),'Restablecer devuelve los días de la incapacidad');
select ok((select bool_and(d.ajustes_semana->'_periodo_nomina'=a.p) from desc_antes a join descuentos d using(id)),'Y las fechas de sus retenciones');
select ok((select count(*) from descuentos d where d.activo and d.ajustes_semana ? '_periodo_movido')=2,'Al volver a semanas normales también hay que aplicarlas otra vez');
-- Una nómina corta de otra época y siete días con otro día de pago
select guardar('{"fecha":"2027-01-11","primera":{"fecha_pago":"2027-01-14"}}'::jsonb||jsonb_build_object('obras',jsonb_build_array(ob(1),ob(3))));
select ok((select fecha_pago='2027-01-14' and hasta-desde=6 and parametros->>'dias_pago'='7' from platinum_internal.periodos_nomina where obra_id=ob(1) and clave_operativa=42) and not exists(select 1 from platinum_internal.periodos_nomina where obra_id=ob(1) and clave_operativa=43),'Siete días con otra fecha de pago: sólo esa semana');
select guardar(jsonb_build_object('fecha','2027-01-11','restablecer',true,'obras',jsonb_build_array(ob(1),ob(3))));
select ok((select foto()=f from antes),'Y se restablece igual');
select guardar('{"fecha":"2026-12-28","corte":"2027-01-06"}'::jsonb||jsonb_build_object('obras',jsonb_build_array(ob(2),ob(3))));
select ok((select platinum_internal.periodo_fechas(ob(2),53)->>'hasta'='2027-01-06' and platinum_internal.periodo_fechas(ob(2),54)->>'desde'='2027-01-07'),'También al revés: 10 y 4 días');
select ok((select bool_and(ejercicio=2027) from platinum_internal.periodos_nomina where obra_id=ob(3) and clave_operativa in(23,24)),'JIRE al revés conserva 2027');
select guardar(jsonb_build_object('fecha','2027-01-08','restablecer',true,'obras',jsonb_build_array(ob(2),ob(3))));
select ok((select foto()=f from antes),'Restablecer desde la segunda nómina también funciona');
-- Un centro con esas mismas semanas ya documentadas en Calendario NOI también se parte, y al volver conserva su calendario.
insert into platinum_internal.periodos_nomina(obra_id,empresa_codigo,ejercicio,periodicidad,numero_noi,desde,hasta,clave_operativa,procedencia) values(ob(2),'PLATINUM',2026,'SEMANAL',53,'2026-12-28','2027-01-03',53,'{"tipo":"DOC"}');
select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(2))));
select ok((select hasta='2026-12-31' and numero_noi=53 from platinum_internal.periodos_nomina where obra_id=ob(2) and clave_operativa=53) and platinum_internal.periodo_fechas(ob(2),54)->>'desde'='2027-01-01','Semana ya documentada: se parte igual y conserva su número NOI');
select guardar(jsonb_build_object('fecha','2026-12-28','restablecer',true,'obras',jsonb_build_array(ob(2))));
select ok((select hasta='2027-01-03' and parametros is null and procedencia='{"tipo":"DOC"}' and fecha_pago is null and ejercicio=2026 from platinum_internal.periodos_nomina where obra_id=ob(2) and clave_operativa=53) and not exists(select 1 from platinum_internal.periodos_nomina where obra_id=ob(2) and clave_operativa=54),'Y al restablecer queda como estaba documentada');
delete from platinum_internal.periodos_nomina where obra_id=ob(2);
insert into platinum_internal.periodos_nomina(obra_id,empresa_codigo,ejercicio,periodicidad,numero_noi,desde,hasta,clave_operativa,procedencia) values(ob(2),'PLATINUM',2026,'QUINCENAL',24,'2026-12-16','2026-12-31',54,'{"tipo":"DOC"}');
select ok((select bloqueo((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(2)))) ~ 'pertenece a otro periodo'),'El número de semana ocupado por una quincena sí lo impide');
delete from platinum_internal.periodos_nomina where obra_id=ob(2);
-- Sólo otra fecha de pago, sin mover días
update descuentos set ajustes_semana=ajustes_semana-'_periodo_movido' where ajustes_semana ? '_periodo_movido';
select guardar('{"fecha":"2026-12-28","primera":{"fecha_pago":"2026-12-31"}}'::jsonb||jsonb_build_object('obras',jsonb_build_array(ob(1))));
select ok((select array_agg(public.norm_semana(d.semana))=array[40] from descuentos d where d.activo and d.ajustes_semana ? '_periodo_movido') and (select excepciones->'_fechas'->'S40'->>'hasta'='2027-01-03' from descuentos where id='dc000000-0000-0000-0000-000000000001'),'Otra fecha de pago: se recalcula esa incapacidad y no se mueve nada más');
select guardar(jsonb_build_object('fecha','2026-12-28','restablecer',true,'obras',jsonb_build_array(ob(1))));
select ok((select foto()=f from antes),'Sin rastro al terminar');
-- Una semana entera guardada como segunda de otra se puede partir después con la que le sigue.
select guardar('{"fecha":"2026-12-21","segunda":{"fecha_pago":"2026-12-31"}}'::jsonb||jsonb_build_object('obras',jsonb_build_array(ob(2))));
select ok((select fecha_pago='2026-12-31' and hasta-desde=6 and parametros->>'parte'='2' from platinum_internal.periodos_nomina where obra_id=ob(2) and clave_operativa=53),'Sólo otra fecha de pago en la segunda');
select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(2))));
select ok((select hasta='2026-12-31' and fecha_pago='2026-12-30' and parametros->>'parte'='1' from platinum_internal.periodos_nomina where obra_id=ob(2) and clave_operativa=53) and platinum_internal.periodo_fechas(ob(2),54)->>'desde'='2027-01-01','Y luego se parte con la siguiente');
select guardar(jsonb_build_object('fecha','2026-12-28','restablecer',true,'obras',jsonb_build_array(ob(2))));
select ok((select foto()=f from antes),'Se restablece sin rastro');
-- Incapacidades que cambian de nómina: ningún día se pierde, y al volver todo queda como estaba.
create function cert(n int,w int,a date,b date) returns uuid language sql as $$insert into control_casos_imss(id,obra_id,trabajador_id,tipo_caso,certificado_desde,certificado_hasta,dias_certificados,folio_certificado) values(('cb000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,ob(1),idw(w),'INCAPACIDAD',a,b,b-a+1,'Y'||n) returning id$$;
create function semana_de(n int) returns table(semana int,estado text,lista jsonb,sin int,monto numeric,movida boolean) language sql as $$select s.semana,s.estado,s.detalle_dias,s.dias_sin_salario_patronal,d.monto,d.ajustes_semana ? '_periodo_movido' from control_casos_imss_semanas s left join descuentos d on d.id=s.descuento_id and d.activo where s.caso_id=('cb000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function pendientes() returns jsonb language sql as $$select coalesce(jsonb_agg(jsonb_build_array(p->'numero',p->'semana',p->'dias',p->'movida') order by p->>'numero',p->>'semana'),'[]') from jsonb_array_elements(control_parametros_nomina('LEER','{}')->'centros') c,jsonb_array_elements(c->'imss_pendientes') p$$;
update control_casos_imss set eliminado_en=now() where id::text like 'ca%';update descuentos set activo=false where obra_id=ob(1) and not recurrente;
select cert(1,5,'2026-12-28','2027-01-03'),cert(2,6,'2027-01-01','2027-01-03'),cert(3,1,'2026-12-30','2027-01-02');
select control_guardar_semana_imss_detalle(cb.id,40,dias(cb.certificado_desde,cb.certificado_hasta),'x',null) from control_casos_imss cb where id::text like 'cb%';
select platinum_internal.imss_guardar_importe_periodo('cb000000-0000-0000-0000-000000000001',40,(select sal_semanal from trabajadores where id=idw(5)));
select platinum_internal.imss_guardar_importe_periodo('cb000000-0000-0000-0000-000000000002',40,900);
create table cb_antes as select n,semana,estado,lista,sin from generate_series(1,3) n,semana_de(n);
select ok((select jsonb_agg(jsonb_build_array(n,semana,estado) order by n)='[[1,40,"APLICADO"],[2,40,"APLICADO"],[3,40,"PENDIENTE"]]' from cb_antes) and pendientes()='[]','Tres certificados que terminan el 2 y el 3 de enero, dos ya aplicados');
create table g3 as select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)))) r;
select ok((select jsonb_agg(jsonb_build_array(semana,estado,sin,movida) order by semana)='[[40,"APLICADO",4,true],[41,"APLICADO",3,true]]' and bool_or(semana=41 and monto=0 and lista=dias('2027-01-01','2027-01-03')) from semana_de(1)),'Del 28 al 3: cuatro días en una nómina y tres en la otra, las dos detenidas hasta recalcular');
select ok((select jsonb_agg(jsonb_build_array(semana,estado,sin,movida))='[[41,"APLICADO",3,true]]' from semana_de(2)) and (select count(*)=0 from descuentos where trabajador_id=idw(6) and activo and semana='S40' and not recurrente),'Del 1 al 3 de enero: pasa completa a la segunda nómina y no queda nada en la primera');
select ok((select jsonb_agg(jsonb_build_array(semana,estado,sin,monto) order by semana)='[[40,"PENDIENTE",2,null],[41,"PENDIENTE",2,null]]' from semana_de(3)),'Sin aplicar: se reparte y sigue sin aplicarse');
select ok(pendientes()='[[1,40,2,false],[1,41,2,false],[5,40,4,true],[5,41,3,true],[6,41,3,true]]','LEER las sigue mostrando todas, con las que detienen la nómina: '||pendientes()::text);
select control_guardar_semana_imss_detalle('cb000000-0000-0000-0000-000000000001',40,dias('2026-12-28','2026-12-31'),'x',(select platinum_internal.imss_contexto_aplicacion('cb000000-0000-0000-0000-000000000001',40)->>'sueldo')::numeric);
select ok(pendientes()='[[1,40,2,false],[1,41,2,false],[5,41,3,true],[6,41,3,true]]','Aplicar la primera no borra el pendiente de la segunda');
select guardar(jsonb_build_object('fecha','2026-12-28','restablecer',true,'obras',jsonb_build_array(ob(1))));
select ok((select jsonb_agg(jsonb_build_array(n,semana,estado,lista,sin) order by n)=(select jsonb_agg(jsonb_build_array(n,semana,estado,lista,sin) order by n) from cb_antes) from generate_series(1,3) n,semana_de(n)),'Al volver a semanas normales cada certificado recupera sus días en una sola semana');
select ok((select count(*)=2 and bool_and(semana='S40' and ajustes_semana ? '_periodo_movido' and ajustes_semana->'_periodo_nomina'='{"desde":"2026-12-28","hasta":"2027-01-03"}') from descuentos where obra_id=ob(1) and activo and not recurrente),'Un solo descuento por persona, pendiente de recalcular; el de la otra nómina se retira');
-- Con el corte en diciembre la segunda nómina empieza en 2026: su año la sigue y siempre se puede cambiar o deshacer.
update control_casos_imss set eliminado_en=now() where id::text like 'cb%';update descuentos set activo=false where obra_id=ob(1) and not recurrente;
create function anios(n int) returns jsonb language sql as $$select jsonb_agg(jsonb_build_array(semana,anio,estado,dias_sin_salario_patronal,descuento_id is not null) order by semana) from control_casos_imss_semanas where caso_id=('cb000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function aplicar(n int,s int) returns void language plpgsql as $$declare c uuid:=('cb000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid;x control_casos_imss;p jsonb:=platinum_internal.periodo_fechas(ob(1),s,'SEMANAL');begin select * into x from control_casos_imss where id=c;
 perform control_guardar_semana_imss_detalle(c,s,dias(greatest(x.certificado_desde,(p->>'desde')::date),least(x.certificado_hasta,(p->>'hasta')::date)),'NOTA '||s,null);perform platinum_internal.imss_guardar_importe_periodo(c,s,case when x.certificado_desde<=(p->>'desde')::date and x.certificado_hasta>=(p->>'hasta')::date then(platinum_internal.imss_contexto_aplicacion(c,s)->>'sueldo')::numeric else 900 end);end$$;
select cert(5,5,'2026-12-28','2027-01-10');select aplicar(5,40);select aplicar(5,41);
create table cb5 as select anios(5) a;
select guardar('{"fecha":"2026-12-28","corte":"2026-12-30","primera":{"fecha_pago":"2026-12-30"},"segunda":{"fecha_pago":"2027-01-08"}}'::jsonb||jsonb_build_object('obras',jsonb_build_array(ob(1))));
select ok(anios(5)='[[40,2026,"APLICADO",3,true],[41,2026,"APLICADO",11,true]]','Corte 30/12: la segunda queda en 2026 con su descuento '||anios(5)::text);
select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1))));
select ok(anios(5)='[[40,2026,"APLICADO",4,true],[41,2027,"APLICADO",10,true]]','De 30/12 a 31/12: la segunda pasa a 2027');
select guardar(jsonb_build_object('fecha','2026-12-28','restablecer',true,'obras',jsonb_build_array(ob(1))));
select ok(anios(5)=(select a from cb5) and (select array_agg(nota order by semana)=array['NOTA 40','NOTA 41'] from control_casos_imss_semanas where caso_id='cb000000-0000-0000-0000-000000000005'),'Y se vuelve a semanas normales con sus notas');
-- Lo ya descontado no queda sin descontar al ir y volver, aunque la otra semana sólo estuviera clasificada.
update control_casos_imss set eliminado_en=now() where id::text like 'cb%';update descuentos set activo=false where obra_id=ob(1) and not recurrente;
select cert(6,6,'2027-01-01','2027-01-08'),cert(7,1,'2027-01-01','2027-01-08');
select aplicar(6,40);select control_guardar_semana_imss_detalle('cb000000-0000-0000-0000-000000000006',41,dias('2027-01-04','2027-01-08'),'x',null);
select control_guardar_semana_imss_detalle('cb000000-0000-0000-0000-000000000007',40,dias('2027-01-01','2027-01-03'),'x',null);select aplicar(7,41);
select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1))));
select ok(anios(6)='[[41,2027,"APLICADO",8,true]]' and anios(7)='[[41,2027,"APLICADO",8,true]]' and pendientes()='[[1,41,8,true],[6,41,8,true]]','La nómina que recibe días ya descontados se detiene hasta recalcular '||pendientes()::text);
select ok((select nota from control_casos_imss_semanas where caso_id='cb000000-0000-0000-0000-000000000006') like '%NOTA 40%' and exists(select 1 from platinum_internal.parametros_nomina_auditoria where obra_id=ob(1) and jsonb_array_length(antes->'imss')=4 and antes->'imss'->0 ? 'detalle_dias'),'La nota sigue a sus días y la auditoría guarda los renglones anteriores');
select guardar(jsonb_build_object('fecha','2026-12-28','restablecer',true,'obras',jsonb_build_array(ob(1))));
select ok(anios(6)='[[40,2026,"APLICADO",3,true],[41,2027,"APLICADO",5,true]]' and anios(7)='[[40,2026,"APLICADO",3,true],[41,2027,"APLICADO",5,true]]' and (select jsonb_agg(p->'numero')='[1, 6, 1, 6]' and bool_and((p->>'movida')::boolean) from jsonb_array_elements(control_parametros_nomina('LEER','{}')->'centros') c,jsonb_array_elements(c->'imss_pendientes') p),'Al volver, las dos semanas siguen aplicadas y pendientes de recalcular');
-- Días sin clasificar en cualquiera de las dos semanas: primero se clasifican.
select cert(8,7,'2026-12-28','2027-01-08');insert into control_casos_imss_semanas(caso_id,anio,semana,dias_sin_salario_patronal,dias_imss_estimados) values('cb000000-0000-0000-0000-000000000008',2026,40,7,7);
select ok((select bloqueo((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1)))) ~ 'días sin clasificar'),'Con días sin clasificar no se parte');
-- Días a cargo de la empresa en la primera (sin descuento) e IMSS en la segunda: también se puede volver a semanas normales.
update control_casos_imss set eliminado_en=now() where id::text like 'cb%';update descuentos set activo=false where obra_id=ob(1) and not recurrente;
select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1))));
select cert(4,5,'2026-12-29','2027-01-11');
select ok(pendientes()='[[5,40,3,false],[5,41,10,false]]','Un certificado nuevo en las nóminas partidas aparece como pendiente');
select control_guardar_semana_imss_detalle('cb000000-0000-0000-0000-000000000004',40,dias('2026-12-29','2026-12-31','EMPRESA'),'x',null);
select platinum_internal.imss_guardar_importe_periodo('cb000000-0000-0000-0000-000000000004',40,0);
select control_guardar_semana_imss_detalle('cb000000-0000-0000-0000-000000000004',41,dias('2027-01-01','2027-01-10'),'x',null);
select platinum_internal.imss_guardar_importe_periodo('cb000000-0000-0000-0000-000000000004',41,(platinum_internal.imss_contexto_aplicacion('cb000000-0000-0000-0000-000000000004',41)->>'sueldo')::numeric);
select ok((select jsonb_agg(jsonb_build_array(semana,estado,sin,monto is null) order by semana)='[[40,"APLICADO",0,true],[41,"APLICADO",10,false]]' from semana_de(4)) and pendientes()='[]','Tres días de la empresa sin descuento y diez del IMSS');
select guardar(jsonb_build_object('fecha','2026-12-28','restablecer',true,'obras',jsonb_build_array(ob(1))));
select ok((select jsonb_agg(jsonb_build_array(semana,estado,sin,movida) order by semana)='[[40,"APLICADO",3,true],[41,"APLICADO",7,true]]' and bool_or(semana=40 and monto=0) from semana_de(4)),'Los días 1 a 3 pasan a la primera, que queda detenida hasta aplicarla');
select ok((select foto()=f from antes),'Y el calendario queda como al principio');
update control_casos_imss set eliminado_en=now() where id::text like 'cb%';update descuentos set activo=false where obra_id=ob(1) and not recurrente;
-- Aviso del corte
create or replace function platinum_internal.pagos_ahora() returns timestamptz language sql stable as $$select timestamptz '2027-01-02 12:05-06'$$;
select guardar((select p from par)||jsonb_build_object('obras',jsonb_build_array(ob(1),ob(2),ob(3))));
insert into control_cierres_nomina(obra_id,semana,periodo,estado,formula_version,snapshot,snapshot_sha256,creado_por) values(ob(1),40,'SEMANAL','BORRADOR','v','{}','x',auth.uid()),(ob(1),41,'SEMANAL','BORRADOR','v','{}','x',auth.uid());
create table av1 as select platinum_internal.pagos_avisar_sabado() n;
select ok((select n=2 from av1) and (select array_agg(semana order by semana)=array[40,53] from control_revision_pagos),'Sábado 2 de enero: avisa de la nómina de 4 días y no de la de 10, que aún no se paga');
create or replace function platinum_internal.pagos_ahora() returns timestamptz language sql stable as $$select timestamptz '2027-01-09 12:05-06'$$;
create table av2 as select platinum_internal.pagos_avisar_sabado() n;
select ok((select n=1 from av2) and exists(select 1 from control_revision_pagos where semana=41),'Sábado 9 de enero: avisa de la nómina de 10 días, una sola vez');
select ok(platinum_internal.pagos_avisar_sabado()=0,'No repite avisos');
-- Valores 2027 y accesos
select ok((select count(*)=5 from platinum_internal.valores_fiscales where desde>='2027-01-01') and (select valor::text='17.82' from platinum_internal.valores_fiscales where clave='SUBSIDIO_PCT' and date '2027-01-08' between desde and hasta) and (select valor::text='17.13' from platinum_internal.valores_fiscales where clave='SUBSIDIO_PCT' and date '2027-02-05' between desde and hasta),'Valores oficiales 2027 con su vigencia');
select ok(not has_function_privilege('anon','public.control_parametros_nomina(text,jsonb)','execute') and has_function_privilege('authenticated','public.control_parametros_nomina(text,jsonb)','execute') and not has_function_privilege('authenticated','platinum_internal.parametros_nomina_plan(uuid,jsonb)','execute') and not has_table_privilege('authenticated','platinum_internal.parametros_nomina_auditoria','select') and not has_table_privilege('authenticated','platinum_internal.periodos_nomina','select'),'Accesos: sólo la función pública, sólo cuentas');
select falla($$insert into platinum_internal.periodos_nomina(obra_id,empresa_codigo,ejercicio,periodicidad,desde,hasta,clave_operativa,procedencia) values(ob(1),'PLATINUM',2027,'SEMANAL','2027-02-01','2027-02-07',45,'{}')$$,'periodos_nomina_numero_noi_presente','Un periodo sin NOI necesita parámetros');
select falla($$insert into platinum_internal.periodos_nomina(obra_id,empresa_codigo,ejercicio,periodicidad,desde,hasta,fecha_pago,clave_operativa,procedencia,parametros) values(ob(1),'PLATINUM',2027,'SEMANAL','2027-02-01','2027-02-07','2027-02-05',45,'{}','{"dias_pago":4,"dias_laborables":6,"subsidio":"NORMAL","prestamos":"COMPLETO"}')$$,'periodos_nomina_parametros_check','Los días deben coincidir con las fechas');
`;
(async()=>{
 const db=new PGlite();
 await db.exec(fs.readFileSync(base,'utf8'));
 // «Hoy» fijo: la prueba no depende del día en que se ejecuta.
 await db.exec("create or replace function platinum_internal.conciliacion_hoy() returns date language sql stable as $$select date '2026-12-29'$$;");
 await db.exec(DATOS);
 const FALTAN=/select pg_temp\.pn_parche\('(?:public\.(?:control_aguinaldo|control_jornada|control_conciliacion_semanal|control_visor_pagos|infonavit_confirmar_cambios)|platinum_internal\.(?:aguinaldo_contexto_ciclo|banco_fuentes_filtro))\([\s\S]*?\$b\$\);\n/g;
 for(const m of mig){let s=fs.readFileSync(path.join(dir,m),'utf8');const n=(s.match(FALTAN)||[]).length;assert.equal(n,7,'fragmentos que se comprueban en producción');await db.exec(s.replace(FALTAN,'').replace(/do \$vista\$[\s\S]*?end\$vista\$;/,''));}
 await db.exec(ESCENARIOS);
 const r=(await db.query('select n,ok,m from resultados order by n')).rows;
 for(const x of r)if(!x.ok)console.log('FALLA',x.n,x.m);
 assert(r.every(x=>x.ok),'hay escenarios fallidos');
 console.log(`PASS parámetros de nómina en PostgreSQL: ${r.length} comprobaciones`);
})().catch(e=>{console.error(e.message,e.position||'',e.where||'',e.detail||'');process.exit(1);});
