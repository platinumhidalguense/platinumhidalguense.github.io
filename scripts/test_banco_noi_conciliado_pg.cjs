// 23/12/2026. Comprobantes bancarios con la conciliación NOI guardada, antes de autorizar el cierre y de timbrar, en
// PostgreSQL local (PGlite) con las funciones privadas tal como están en producción y datos ficticios: 330 personas, global de
// 278 depósitos, parcial, excedente de un centavo, aguinaldo, finiquito con cheque, timbrado y autorización posteriores,
// NOI que cambia, cierre eliminado y vuelto a crear, claves que evolucionan, permisos, quincenal, pagos ya registrados,
// finiquito pagado y cierre autorizado después con las guardas reales, previsión social, pago atrasado y aguinaldo ya conciliado.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations'),base=path.join(root,'work/banco_noi_conciliado_base.sql');
const mig=fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>/_banco_noi_conciliado.*\.sql$/.test(n)).sort();
if(!mig||!mig.length||!fs.existsSync(base)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de comprobantes con conciliación NOI requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
const DATOS=String.raw`-- Datos ficticios. Semana 39: 2026-12-21 a 27 (hoy 2026-12-23 en el servidor de pruebas).
select set_config('t.uid','aaaaaaaa-0000-0000-0000-000000000001',false);
insert into obras(id,nombre,empresa_codigo) values('0b000000-0000-0000-0000-000000000001','CENTRO FICTICIO','PLATINUM');
insert into app_usuarios(user_id,email,rol,full_access,activo,puede_escribir,puede_eliminar,solo_contratos) values('aaaaaaaa-0000-0000-0000-000000000001','prueba@ejemplo.test','ADMIN',true,true,true,true,false);
insert into config(clave,valor) values('admin_papelera','{"email":"prueba@ejemplo.test"}');
create function idw(n int) returns uuid language sql immutable as $$select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function nom(n int) returns text language sql immutable as $$select 'APELLIDO'||translate(n::text,'0123456789','ABCDEFGHIJ')||' SEGUNDO NOMBRE'||translate(n::text,'0123456789','KLMNOPQRST')$$;
do $$declare n int;cols text;begin
 for n in 1..330 loop
  insert into trabajadores(id,obra_id,no_trab,primer_apellido,segundo_apellido,nombres,estatus,periodo_pago,cuenta,clabe,fecha_alta,eliminado)
  values(idw(n),'0b000000-0000-0000-0000-000000000001',n,split_part(nom(n),' ',1),split_part(nom(n),' ',2),split_part(nom(n),' ',3),'ACTIVO','SEMANAL','15000'||lpad(n::text,5,'0'),null,'2026-04-01',false);
 end loop;end$$;
-- n: monto=1000+n, previsión 100 en los múltiplos de 50; 301..324 además finiquito 500+n
create function monto(n int) returns numeric language sql immutable as $$select (1000+n)::numeric+0.37$$;
create function prev(n int) returns numeric language sql immutable as $$select case when n%50=0 then 100.00 else 0 end$$;
create function foto(sem int,d date) returns jsonb language sql stable as $$
 select jsonb_build_object('obra_id','0b000000-0000-0000-0000-000000000001','semana',sem,'periodo','SEMANAL','desde',d,'hasta',d+6,
  'items',(select jsonb_agg(x) from(select jsonb_build_object('trabajador_id',idw(n),'numero',n,'nombre',nom(n),'tipo','NOMINA','monto',monto(n),'prevision_social',prev(n),'metodo_pago','TRANSFERENCIA') x from generate_series(1,330)n
   union all select jsonb_build_object('trabajador_id',idw(n),'numero',n,'nombre',nom(n),'tipo','FINIQUITO','monto',500+n,'prevision_social',0,'metodo_pago','CHEQUE') from generate_series(301,324)n)z),
  'modelo',jsonb_build_object('filas',(select jsonb_agg(x) from(select jsonb_build_object('fin',false,'neto',monto(n),'relleno',repeat('z',2500),'w',jsonb_build_object('id',idw(n),'cuenta','15000'||lpad(n::text,5,'0'),'fecha_alta','2026-04-01')) x from generate_series(1,330)n
   union all select jsonb_build_object('fin',true,'neto',500+n,'w',jsonb_build_object('id',idw(n),'cuenta','15000'||lpad(n::text,5,'0'),'fecha_alta','2026-04-01','fecha_baja',d+2)) from generate_series(301,324)n)z)))$$;
create function cierre(cid uuid,sem int,d date,con_noi boolean default true) returns void language plpgsql as $$declare s jsonb:=foto(sem,d);begin
 insert into control_cierres_nomina(id,obra_id,semana,periodo,estado,formula_version,snapshot,snapshot_sha256,creado_por,archivo_noi_sha256,total_neto)
  values(cid,'0b000000-0000-0000-0000-000000000001',sem,'SEMANAL','BORRADOR','v',s,platinum_internal.huella(s),auth.uid(),case when con_noi then repeat('c',64) end,1);
 insert into control_flujo_cierres(cierre_id,obra_id,sucio) values(cid,'0b000000-0000-0000-0000-000000000001',true);
 if con_noi then insert into control_conciliacion_noi(cierre_id,obra_id,trabajador_id,trabajador_numero,trabajador_nombre,tipo_calculo,monto_platinum,monto_noi,importado_por,metodo_pago)
  select cid,'0b000000-0000-0000-0000-000000000001',(i->>'trabajador_id')::uuid,(i->>'numero')::int,i->>'nombre',i->>'tipo',v,v,auth.uid(),i->>'metodo_pago'
  from jsonb_array_elements(s->'items')i cross join lateral(select round((i->>'monto')::numeric-case when i->>'tipo'='NOMINA' then least((i->>'prevision_social')::numeric,(i->>'monto')::numeric) else 0 end,2) v)z;end if;end$$;
create function op(n int,imp numeric,f text default '2026-12-23',extra jsonb default '{}') returns jsonb language sql stable as $$
 select jsonb_build_object('trabajador_id',idw(n),'titular',nom(n),'mask',right('15000'||lpad(n::text,5,'0'),4),'cuenta','15000'||lpad(n::text,5,'0'),'importe',imp,'fecha',f,'estado','EXITOSO','folio','F'||n||'-'||f||'-'||imp,'seleccionado',true,'concepto','TODOS','asociacion',jsonb_build_object('estado','COINCIDE'))||extra$$;
create function original(aid uuid,recs jsonb,sem int default 39,con text default 'TODOS',per text default 'SEMANAL',mas jsonb default '{}') returns void language sql as $$
 insert into control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,estado,propuesta,revision,creado_por)
 values(aid,'0b000000-0000-0000-0000-000000000001','PLATINUM',jsonb_build_object('empresa_codigo','PLATINUM','anio',2026,'semana',sem,'periodicidad',per,'concepto',con)||mas,'x.pdf',encode(sha256(aid::text::bytea),'hex'),'r/'||aid,100,'application/pdf','LEIDO',jsonb_build_object('tipo','GLOBAL','records',recs),1,auth.uid())$$;
create function previa(aid uuid) returns jsonb language sql as $$select control_importacion_bancaria('PREVISUALIZAR',jsonb_build_object('archivo_id',aid,'revision',(select revision from control_importaciones_bancarias where id=aid)))->'filas'$$;
create function confirma(aid uuid,estados text[] default array['LISTO']) returns jsonb language sql as $$
 select control_importacion_bancaria('CONFIRMAR',jsonb_build_object('archivo_id',aid,'revision',(select revision from control_importaciones_bancarias where id=aid),'confirmado',true,
  'confirmaciones',(select jsonb_agg(jsonb_build_object('fila',x->'fila','huella',x->'huella')) from jsonb_array_elements(previa(aid))x where x->>'estado'=any(estados))))$$;
create table resultados(n serial,ok boolean,m text);
create function ok(c boolean,m text) returns void language sql as $$insert into resultados(ok,m) values(coalesce(c,false),m)$$;
update trabajadores set estatus='BAJA',fecha_baja='2026-12-23' where no_trab between 301 and 324;
`;
const ESCENARIOS=String.raw`set t.uid='aaaaaaaa-0000-0000-0000-000000000001';
select cierre('c0000000-0000-0000-0000-000000000039',39,'2026-12-21');
-- E1. Global S39 (concepto TODOS), sin cierre autorizado ni recibos: 278 + parcial, excedente, aguinaldo, etc.
insert into control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,estado,paso_actual,revision,snapshot,snapshot_sha256)
 values('0b000000-0000-0000-0000-000000000001','PLATINUM',2026,2,'ABIERTO',1,0,jsonb_build_object('items',jsonb_build_array(jsonb_build_object('trabajador_id',idw(290),'neto',267.78,'transferir',267.78,'partes',jsonb_build_array(jsonb_build_object('transferir',267.78))))),'x'),
 ('0b000000-0000-0000-0000-000000000001','PLATINUM',2026,3,'CANCELADO',1,0,jsonb_build_object('items',jsonb_build_array(jsonb_build_object('trabajador_id',idw(291),'neto',300,'transferir',300))),'x');
select original('a0000000-0000-0000-0000-000000000001',(select jsonb_agg(r order by k) from(
  select n k,op(n,monto(n)-prev(n)) r from generate_series(1,278)n
  union all select 279,op(279,monto(279)+0.01) union all select 280,op(280,200)
  union all select 281,op(290,267.78) union all select 282,op(291,300)
  union all select 283,op(301,monto(301)) union all select 284,op(302,802)
  union all select 285,op(303,monto(303),'2026-12-23','{"trabajador_id":null,"titular":"NADIE CONOCIDO X","cuenta":"9999999999","mask":"9999"}'))z));
create temp table p1 as select x,(x->>'fila')::int f,x->>'estado' e from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000001'))x;
select ok((select count(*) from p1 where f<=278 and e='LISTO')=278,'E1 278 operaciones LISTO con NOI guardada, sin cierre autorizado ni recibos');
select ok((select bool_and(x#>>'{fuente,fuente,clase}'='NOI_CONCILIADO' and x#>>'{fuente,obligacion_id}' is null) from p1 where f<=278),'E1 la fuente es NOI_CONCILIADO y aún no hay obligación');
select ok((select e from p1 where f=279)='EXCEDENTE','E1 un centavo de más queda EXCEDENTE (sin tolerancia)');
select ok((select e from p1 where f=280)='PAGO_PARCIAL','E1 importe menor queda PAGO_PARCIAL');
select ok((select e||(x#>>'{aguinaldo,folio}') from p1 where f=281)='AGUINALDO_POR_CONCILIAR2','E1 el depósito de aguinaldo no se aplica como parcial de nómina');
select ok((select e from p1 where f=282)='PAGO_PARCIAL','E1 expediente de aguinaldo CANCELADO no cuenta');
select ok((select e||(x->>'concepto') from p1 where f=283)='LISTONOMINA','E1 persona con nómina y finiquito: elige la nómina por importe exacto');
select ok((select e||(x->>'concepto') from p1 where f=284)='LISTOFINIQUITO','E1 finiquito exacto: '||(select x::text from p1 where f=284));
select ok((select e from p1 where f=285)='VINCULACION_PENDIENTE','E1 sin persona asociada sigue pendiente');
select ok((select x#>>'{fuente,importe}' from p1 where f=50)='950.37' or (select (x#>>'{fuente,importe}')::numeric from p1 where f=50)=monto(50)-100,'E1 la obligación es el neto fiscal, sin previsión');
-- Confirmar por tramos de 20
do $$declare i int;r jsonb;t timestamptz;mx interval:='0';a uuid:='a0000000-0000-0000-0000-000000000001';begin
 for i in 0..13 loop t:=clock_timestamp();
  r:=control_importacion_bancaria('CONFIRMAR',jsonb_build_object('archivo_id',a,'revision',(select revision from control_importaciones_bancarias where id=a),'confirmado',true,
   'confirmaciones',(select jsonb_agg(jsonb_build_object('fila',f,'huella',x->'huella')) from p1 where f between i*20+1 and least(i*20+20,278))));
  mx:=greatest(mx,clock_timestamp()-t);
  if (r->>'errores')::int<>0 then raise warning 'errores %',r;end if;
 end loop;raise notice 'tramo más lento %',mx;perform ok(mx<interval '4 s','E1 cada tramo de 20 en menos de 4 s: '||mx);end$$;
select ok((select count(*) from control_obligaciones_pago where fuente_documentada->>'clase'='NOI_CONCILIADO' and vigente and cierre_id is null and version_id is null)=278,'E1 278 obligaciones NOI_CONCILIADO');
select ok((select count(*) from control_saldos_pago where saldo=0 and estado_pago='PAGO_REGISTRADO')=278,'E1 saldo cero en las 278');
select ok((select count(*) from control_banco_resoluciones where estado='CONCILIADO')=278 and (select count(*) from pagos)=278,'E1 278 pagos conciliados');
select ok((select bool_and(public.norm_semana(semana)=39) from pagos),'E1 pagos en S39');
-- Aguinaldo: confirmar se rechaza y no deja pago
select ok((confirma('a0000000-0000-0000-0000-000000000001',array['AGUINALDO_POR_CONCILIAR'])#>>'{resultados,0,explicacion}') like 'Este depósito es el aguinaldo%','E1 confirmar el aguinaldo en nómina se rechaza con la ruta correcta');
select ok(not exists(select 1 from pagos where trabajador_id=idw(290)) and not exists(select 1 from control_banco_resoluciones where fila=281),'E1 el aguinaldo no dejó pago ni resolución');
-- Con fuente elegida a mano sí se permite como parcial
select ok((platinum_internal.banco_aguinaldo_de('0b000000-0000-0000-0000-000000000001',idw(290),2026,267.78,'2026-12-23')->>'folio')='2','E1 detección directa');
-- Repetir confirmación: idempotente
select ok((select count(*) from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000001'))x where x->>'estado'='YA_CONCILIADO')=278,'E1 al releer, 278 YA_CONCILIADO');
-- E2. Finiquito pagado por transferencia con cheque pendiente sin folio
insert into cheques(id,obra_id,trabajador_id,no_trab,nombre,semana,importe,tipo_pago,estatus,contratista,puesto,curp,periodo,creado_por) values(gen_random_uuid(),'0b000000-0000-0000-0000-000000000001',idw(302),302,nom(302),'S39',802,'FINIQUITO','PENDIENTE','','','','SEMANAL','x');
select ok((select x->>'accion_cheque' from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000001'))x where x->>'fila'='284')='CANCELAR_AUTOMATICO','E2 el cheque sin folio del finiquito se sustituye');
create temp table r2 as select confirma('a0000000-0000-0000-0000-000000000001') r;
select ok((select count(*) from r2,jsonb_array_elements(r->'resultados')x where x->>'estado' in('CONCILIADO','CHEQUE_CANCELADO'))=2,'E2 nómina y finiquito confirmados: '||(select r::text from r2));
select ok((select count(*) from control_finiquitos_transferencia where trabajador_id=idw(302))=1,'E2 finiquito por transferencia registrado');
-- E3. Llega el CFDI después (timbrado posterior): no duplica
insert into documentos(id,trabajador_id,obra_id,categoria,semana,archivo,hash,anulado) select ('d0000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,idw(n),'0b000000-0000-0000-0000-000000000001','RECIBO_NOMINA','S39','f/'||n,'h'||n,false from generate_series(1,300)n;
insert into platinum_internal.recibos_fiscales_verificados(documento_id,obra_id,trabajador_id,archivo,hash,uuid,neto,desde,hasta,evidencia) select ('d0000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'0b000000-0000-0000-0000-000000000001',idw(n),'f/'||n,'h'||n,'U'||n,monto(n)-prev(n),'2026-12-21','2026-12-27','{"concepto":{"tipo":"NOMINA"}}' from generate_series(1,300)n;
create temp table f3 as select x from jsonb_array_elements(platinum_internal.banco_fuentes_filtro('0b000000-0000-0000-0000-000000000001',2026,'SEMANAL',array[39]))x;
select ok((select max(n) from(select count(*) n from f3 group by x->>'trabajador_id',x->>'concepto')z)=1,'E3 una sola fuente por persona y concepto tras timbrar');
select ok((select count(*) from f3 where x#>>'{fuente,clase}'='CFDI_VERIFICADO')=22 and (select count(*) from f3 where x#>>'{fuente,clase}'='CFDI_VERIFICADO' and (x->>'trabajador_id')::uuid<=idw(278))=0,'E3 el CFDI sólo es fuente de quienes aún no tienen obligación');
select ok((select count(*) from control_obligaciones_pago)=280,'E3 sin obligaciones nuevas');
-- E4. Autorización posterior: misma fila, conserva aplicaciones
create temp table antes as select id,trabajador_id,tipo,importe from control_obligaciones_pago;
create temp table ap as select id,obligacion_id,importe,version_id from control_pago_aplicaciones;
select platinum_internal.sellar('c0000000-0000-0000-0000-000000000039');
update control_cierres_nomina set estado='AUTORIZADO' where id='c0000000-0000-0000-0000-000000000039';
select ok((select count(*) from antes a join control_obligaciones_pago o using(id) where o.cierre_id='c0000000-0000-0000-0000-000000000039' and o.version_id is not null and o.importe=a.importe and o.vigente)=280,'E4 autorizar adopta las mismas 280 obligaciones');
select ok((select count(*) from control_obligaciones_pago)=330+24+6,'E4 total = nómina 330 + finiquitos 24 + previsión 6');
select ok((select count(*) from ap join control_pago_aplicaciones x using(id) where x.retirado_en is null and x.importe=ap.importe)=280,'E4 conserva las 280 aplicaciones');
select ok((select count(*) from control_saldos_pago where saldo=0 and importe>0)=280 and not exists(select 1 from control_saldos_pago where saldo<0),'E4 saldos correctos tras autorizar');
-- E5. Con NOMINA y PREVISION_SOCIAL autorizadas y contexto TODOS: ya no queda ambigua
insert into control_obligaciones_pago(cierre_origen,cierre_id,version_id,obra_id,trabajador_id,semana,tipo,numero,nombre,contratista,importe,metodo) select o.cierre_origen,o.cierre_id,o.version_id,o.obra_id,o.trabajador_id,39,'PREVISION_SOCIAL',o.numero,o.nombre,'',80,'TRANSFERENCIA' from control_obligaciones_pago o where o.trabajador_id in(idw(310),idw(311),idw(312)) and o.tipo='NOMINA';
select original('a0000000-0000-0000-0000-000000000005',jsonb_build_array(op(310,monto(310)),op(311,monto(311)+80),op(312,80),op(280,200,'2026-12-23','{"titular":"OTRO NOMBRE"}')),null);
create temp table p5 as select x,(x->>'fila')::int f from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000005'))x;
select ok((select (x->>'estado')||(x->>'concepto') from p5 where f=1)='LISTONOMINA','E5 importe exacto de nómina entre nómina, previsión y finiquito');
select ok((select (x->>'estado')||(x->>'concepto') from p5 where f=3)='LISTOPREVISION_SOCIAL','E5 importe exacto de previsión');
select ok((select (x->>'estado')||(x->>'concepto')||coalesce(x#>>'{complemento_prevision,importe}','') from p5 where f=2) like 'VINCULACION_PENDIENTE%','E5 con finiquito además y sin exacto sigue ambigua (se decide a mano)');
-- E6. NOI cambia después del pago: vigencia
select cierre('c0000000-0000-0000-0000-000000000038',38,'2026-12-14');
select original('a0000000-0000-0000-0000-000000000006',jsonb_build_array(op(1,500,'2026-12-18'),op(2,monto(2),'2026-12-18'),op(3,monto(3),'2026-12-18')),38);
select confirma('a0000000-0000-0000-0000-000000000006',array['LISTO','PAGO_PARCIAL']);
select ok((select estado from control_banco_resoluciones where archivo_id='a0000000-0000-0000-0000-000000000006' and fila=1)='PAGO_PARCIAL','E6 parcial aplicado con NOI');
select original('a0000000-0000-0000-0000-000000000007',jsonb_build_array(op(1,monto(1)-500,'2026-12-19')),38);
select ok((select x->>'estado' from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000007'))x)='LISTO','E6 el resto completa la misma obligación');
update control_conciliacion_noi set monto_noi=1 where cierre_id='c0000000-0000-0000-0000-000000000038' and trabajador_id=idw(1);
select ok((select x->>'estado' from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000007'))x)='FUENTE_DOCUMENTAL_CAMBIADA','E6 si el NOI deja de coincidir, no se aplica más sin revisar');
update control_conciliacion_noi set monto_noi=monto(1) where cierre_id='c0000000-0000-0000-0000-000000000038' and trabajador_id=idw(1);
-- persona 4: renglón con diferencia -> sin fuente
update control_conciliacion_noi set monto_noi=5 where cierre_id='c0000000-0000-0000-0000-000000000038' and trabajador_id=idw(4);
select ok(not exists(select 1 from jsonb_array_elements(platinum_internal.banco_fuentes_filtro('0b000000-0000-0000-0000-000000000001',2026,'SEMANAL',array[38]))x where x->>'trabajador_id'=idw(4)::text),'E6 un renglón con diferencia no es fuente');
-- E7. Eliminar el cierre borrador después de pagar y volver a crearlo
delete from control_conciliacion_noi where cierre_id='c0000000-0000-0000-0000-000000000038';delete from control_flujo_cierres where cierre_id='c0000000-0000-0000-0000-000000000038';delete from control_cierres_nomina where id='c0000000-0000-0000-0000-000000000038';
select ok((select count(*) from control_obligaciones_pago where semana=38 and vigente)=3,'E7 la obligación pagada sobrevive al borrado del borrador');
select ok((select x->>'estado' from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000007'))x)='FUENTE_DOCUMENTAL_CAMBIADA','E7 sin NOI no se aplica más');
select cierre('c0000000-0000-0000-0000-00000000003a',38,'2026-12-14');
select ok((select x->>'estado' from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000007'))x)='LISTO','E7 con el NOI vuelto a guardar continúa');
select platinum_internal.sellar('c0000000-0000-0000-0000-00000000003a');
select ok((select count(*) from control_obligaciones_pago where semana=38 and tipo='NOMINA')=330 and (select pago_registrado from control_saldos_pago where semana=38 and trabajador_id=idw(2) and tipo='NOMINA')=monto(2),'E7 autorizar el nuevo cierre adopta lo pagado');
-- E8. Clave guardada en «Resolver operación»
select cierre('c0000000-0000-0000-0000-000000000037',37,'2026-12-07');
select original('a0000000-0000-0000-0000-000000000008',jsonb_build_array(op(10,monto(10),'2026-12-14',jsonb_build_object('fuente_clave','NOI:2026:37:'||idw(10)||':NOMINA')),op(11,100,'2026-12-11',jsonb_build_object('fuente_clave','NOI:2026:37:'||idw(11)||':NOMINA')),op(12,monto(12)-0.5,'2026-12-11')),37);
select ok((select string_agg(x->>'estado',',' order by x->>'fila') from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000008'))x)='LISTO,PAGO_PARCIAL,PAGO_PARCIAL','E8 clave NOI elegida a mano'||': '||(select string_agg((x->>'estado')||' '||coalesce(x#>>'{fuente,clave}','-'),',' order by x->>'fila') from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000008'))x));
select confirma('a0000000-0000-0000-0000-000000000008',array['PAGO_PARCIAL']);
select ok((select string_agg(x->>'estado',',' order by x->>'fila') from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000008'))x) like 'LISTO,%' and (select x#>>'{fuente,clave}' from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000008'))x where x->>'fila'='2') like 'OBLIGACION:%','E8 la clave NOI encuentra la obligación ya creada');
insert into documentos(id,trabajador_id,obra_id,categoria,semana,archivo,hash,anulado) values('d1000000-0000-0000-0000-000000000010',idw(10),'0b000000-0000-0000-0000-000000000001','RECIBO_NOMINA','S37','g/10','g10',false);
insert into platinum_internal.recibos_fiscales_verificados(documento_id,obra_id,trabajador_id,archivo,hash,uuid,neto,desde,hasta,evidencia) values('d1000000-0000-0000-0000-000000000010','0b000000-0000-0000-0000-000000000001',idw(10),'g/10','g10','UU',monto(10),'2026-12-07','2026-12-13','{"concepto":{"tipo":"NOMINA"}}');
select ok((select (x->>'estado')||(x#>>'{fuente,clave}') from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000008'))x where x->>'fila'='1')='LISTOCFDI:d1000000-0000-0000-0000-000000000010','E8 la clave NOI encuentra el CFDI que llegó después');
-- E9. Obligación archivada (cierre autorizado eliminado) se reactiva
insert into control_obligaciones_pago(cierre_origen,cierre_id,version_id,obra_id,trabajador_id,semana,tipo,numero,nombre,contratista,importe,metodo,vigente) values(gen_random_uuid(),null,(select version_id from control_obligaciones_pago where version_id is not null limit 1),'0b000000-0000-0000-0000-000000000001',idw(20),37,'NOMINA',20,nom(20),'',77,'TRANSFERENCIA',false);
select original('a0000000-0000-0000-0000-000000000009',jsonb_build_array(op(20,monto(20),'2026-12-11')),37);
select confirma('a0000000-0000-0000-0000-000000000009');
select ok((select vigente and importe=monto(20) and version_id is null and fuente_documentada->>'clase'='NOI_CONCILIADO' from control_obligaciones_pago where trabajador_id=idw(20) and semana=37),'E9 la obligación archivada se reactiva con la fuente revalidada');
-- E10. Conciliador general, paso 3: el pago previo a autorizar cuenta
select ok((select count(*) from jsonb_array_elements(platinum_internal.conciliador_resumen(c)->'personas')x where (x->>'pagado')::numeric>0)=3,'E10 el paso 3 ve los pagos aplicados antes de autorizar') from control_cierres_nomina c where id='c0000000-0000-0000-0000-000000000037';
-- E11. Aplicación directa sin resolución: sigue prohibida
do $$begin
 begin insert into control_pago_aplicaciones(obra_id,obligacion_id,evidencia_id,version_id,importe,actor_id,clave_idempotencia,motivo) select obra_id,obligacion_id,evidencia_id,null,1,auth.uid(),gen_random_uuid(),'x x x x x x' from control_pago_aplicaciones where version_id is null limit 1;perform ok(false,'E11 aplicación directa debe rechazarse');
 exception when others then perform ok(sqlerrm like '%documental%','E11 aplicación directa rechazada: '||sqlerrm);end;end$$;
-- E12. Semana sin NOI guardada: sigue sin fuente
select cierre('c0000000-0000-0000-0000-000000000036',36,'2026-11-30',false);
select ok(platinum_internal.banco_fuentes_filtro('0b000000-0000-0000-0000-000000000001',2026,'SEMANAL',array[36])='[]','E12 sin conciliación NOI guardada no hay fuente');
-- E13. Sin permiso de centro
set t.uid='bbbbbbbb-0000-0000-0000-000000000001';
do $$begin begin perform platinum_internal.banco_fuentes_filtro('0b000000-0000-0000-0000-000000000001',2026,'SEMANAL',array[39]);perform ok(false,'E13');exception when insufficient_privilege then perform ok(true,'E13 sin permiso: rechazado');end;end$$;
set t.uid='aaaaaaaa-0000-0000-0000-000000000001';
-- E14. Persona con el nombre escrito distinto por el banco: se elige la obligación y se coteja en «Resolver operación»
select original('a0000000-0000-0000-0000-000000000014',jsonb_build_array(op(300,monto(300)-100,'2026-12-18','{"titular":"OTRAPALABRA SEGUNDO DISTINTO"}'),op(298,monto(298),'2026-12-18','{"titular":"OTRAPALABRA SEGUNDO DISTINTO"}'),
 op(299,monto(299),'2026-12-18',jsonb_build_object('titular','OTRAPALABRA SEGUNDO DISTINTO','cuenta','0299','fuente_clave','NOI:2026:38:'||idw(299)||':NOMINA','confirmar_identidad',true,'referencia_identidad','cotejado con original'))),38);
create temp table p14 as select x from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000014'))x;
select ok((select x->>'estado' from p14 where x->>'fila'='1')<>'LISTO' and (select x->>'estado' from p14 where x->>'fila'='2')<>'LISTO','E14 nombre distinto sin cotejo no queda listo: '||(select string_agg(x->>'estado',',') from p14));
select ok((select bool_or(o->>'trabajador_id'=idw(298)::text and (o->>'semana')='38') from p14,jsonb_array_elements(x->'opciones')o where x->>'fila'='2'),'E14 con la persona elegida se ofrece su obligación de S38');
select ok((select x->>'estado' from p14 where x->>'fila'='3')='LISTO','E14 con obligación elegida y cotejo queda LISTO: '||(select x->>'estado' from p14 where x->>'fila'='3'));
-- E15. Pagos ya registrados sin vínculo (se importaron antes de guardar el NOI) y se retoman después
insert into control_cierres_nomina(id,obra_id,semana,periodo,estado,formula_version,snapshot,snapshot_sha256,creado_por,total_neto) select 'c0000000-0000-0000-0000-000000000035','0b000000-0000-0000-0000-000000000001',35,'SEMANAL','BORRADOR','v',foto(35,'2026-11-23'),'h',auth.uid(),1;
insert into control_flujo_cierres(cierre_id,obra_id,sucio) values('c0000000-0000-0000-0000-000000000035','0b000000-0000-0000-0000-000000000001',true);
select original('a0000000-0000-0000-0000-000000000015',jsonb_build_array(op(30,monto(30),'2026-11-27'),op(31,monto(31),'2026-11-27'),op(32,monto(32)+0.01,'2026-11-27')),35);
select ok((select bool_and(x->>'estado'='VINCULACION_PENDIENTE') from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000015'))x),'E15 sin NOI: vinculación pendiente');
create temp table r15 as select confirma('a0000000-0000-0000-0000-000000000015',array['VINCULACION_PENDIENTE']) r;
select ok((select x->>'explicacion' from r15,jsonb_array_elements(r->'resultados')x limit 1) like '%conciliación NOI guardada%','E15 la explicación nombra la conciliación NOI');
create temp table pg15 as select id from pagos where public.norm_semana(semana)=35;
select ok((select count(*) from pg15)=3,'E15 los pagos quedaron registrados sin vínculo');
insert into control_conciliacion_noi(cierre_id,obra_id,trabajador_id,trabajador_numero,trabajador_nombre,tipo_calculo,monto_platinum,monto_noi,importado_por,metodo_pago)
 select 'c0000000-0000-0000-0000-000000000035',obra_id,trabajador_id,trabajador_numero,trabajador_nombre,tipo_calculo,monto_platinum,monto_noi,auth.uid(),metodo_pago from control_conciliacion_noi where cierre_id='c0000000-0000-0000-0000-000000000039';
select ok((select string_agg(x->>'estado',',' order by x->>'fila') from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000015'))x)='LISTO,LISTO,EXCEDENTE','E15 guardado el NOI: listas para conciliar, el centavo de más por revisar');
create temp table r15b as select confirma('a0000000-0000-0000-0000-000000000015') r;
select ok((select count(*) from r15b,jsonb_array_elements(r->'resultados')x where x->>'estado' in('CONCILIADO','CONCILIADO_REUTILIZADO') and (x->>'pago_id')::uuid in(select id from pg15))=2 and (select count(*) from pagos where public.norm_semana(semana)=35)=3,'E15 se concilian con el mismo pago, sin duplicarlo: '||(select r::text from r15b));
-- E16. Excedente de un centavo confirmado a mano: conserva el pago sin aplicarlo
select confirma('a0000000-0000-0000-0000-000000000015',array['EXCEDENTE']);
select ok(not exists(select 1 from control_pago_aplicaciones a join control_obligaciones_pago o on o.id=a.obligacion_id where o.trabajador_id=idw(32) and o.semana=35),'E16 el centavo de más nunca se aplica solo');
-- E17. Pago en efectivo no es fuente de transferencia
update control_conciliacion_noi set metodo_pago='EFECTIVO',detalle='{"excepcion_noi":{}}' where cierre_id='c0000000-0000-0000-0000-000000000035' and trabajador_id=idw(40);
select ok(not exists(select 1 from jsonb_array_elements(platinum_internal.banco_fuentes_filtro('0b000000-0000-0000-0000-000000000001',2026,'SEMANAL',array[35]))x where x->>'trabajador_id'=idw(40)::text),'E17 efectivo no es fuente');
-- E18. Quien registra pero no concilia
insert into app_usuarios(user_id,email,rol,full_access,activo,puede_escribir,puede_eliminar,solo_contratos,empresas_permitidas,obras_permitidas) values('aaaaaaaa-0000-0000-0000-000000000002','otra@ejemplo.test','CONTADOR',false,true,true,false,false,array['PLATINUM'],array[]::uuid[]);
select original('a0000000-0000-0000-0000-000000000018',jsonb_build_array(op(50,monto(50)-100,'2026-11-27')),35);
set t.uid='aaaaaaaa-0000-0000-0000-000000000002';
create temp table r18 as select confirma('a0000000-0000-0000-0000-000000000018') r;
select ok((select x->>'estado' from r18,jsonb_array_elements(r->'resultados')x)='AUTORIZACION_PENDIENTE','E18 sin permiso de conciliar queda por autorizar: '||(select r::text from r18));
set t.uid='aaaaaaaa-0000-0000-0000-000000000001';
select confirma('a0000000-0000-0000-0000-000000000018');
select ok((select estado from control_banco_resoluciones where archivo_id='a0000000-0000-0000-0000-000000000018') in('CONCILIADO','CONCILIADO_REUTILIZADO') and (select count(*) from pagos where trabajador_id=idw(50) and public.norm_semana(semana)=35)=1,'E18 quien concilia lo retoma sin duplicar');
-- E19. Quincenal
insert into obras(id,nombre,empresa_codigo) values('0b000000-0000-0000-0000-000000000002','CENTRO QUINCENAL FICTICIO','PLATINUM');
insert into trabajadores(id,obra_id,no_trab,primer_apellido,segundo_apellido,nombres,estatus,periodo_pago,cuenta,fecha_alta,eliminado) values(idw(900),'0b000000-0000-0000-0000-000000000002',900,'QUINCENA','PRUEBA','PERSONA','ACTIVO','QUINCENAL','1500000900','2026-04-01',false);
insert into control_cierres_nomina(id,obra_id,semana,periodo,estado,formula_version,snapshot,snapshot_sha256,creado_por,archivo_noi_sha256,total_neto) values('c0000000-0000-0000-0000-0000000000a1','0b000000-0000-0000-0000-000000000002',38,'QUINCENAL','REVISADO','v',
 jsonb_build_object('obra_id','0b000000-0000-0000-0000-000000000002','semana',38,'periodo','QUINCENAL','desde','2026-12-16','hasta','2026-12-31','items',jsonb_build_array(jsonb_build_object('trabajador_id',idw(900),'numero',900,'nombre','QUINCENA PRUEBA PERSONA','monto',5000,'prevision_social',0,'metodo_pago','TRANSFERENCIA')),
 'modelo',jsonb_build_object('filas',jsonb_build_array(jsonb_build_object('fin',false,'neto',5000,'w',jsonb_build_object('id',idw(900),'cuenta','1500000900','fecha_alta','2026-04-01'))))),'q',auth.uid(),repeat('d',64),5000);
insert into control_conciliacion_noi(cierre_id,obra_id,trabajador_id,trabajador_numero,trabajador_nombre,tipo_calculo,monto_platinum,monto_noi,importado_por,metodo_pago) values('c0000000-0000-0000-0000-0000000000a1','0b000000-0000-0000-0000-000000000002',idw(900),900,'QUINCENA PRUEBA PERSONA','NOMINA',5000,5000,auth.uid(),'TRANSFERENCIA');
insert into control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,estado,propuesta,revision,creado_por) values('a0000000-0000-0000-0000-000000000019','0b000000-0000-0000-0000-000000000002','PLATINUM','{"empresa_codigo":"PLATINUM","anio":2026,"semana":null,"periodicidad":"QUINCENAL","mes":12,"quincena":2,"concepto":"TODOS"}','q.pdf',repeat('9',64),'q',1,'application/pdf','LEIDO',jsonb_build_object('tipo','GLOBAL','records',jsonb_build_array(op(900,5000,'2026-12-22','{"titular":"QUINCENA PRUEBA PERSONA","cuenta":"1500000900","mask":"0900"}'))),1,auth.uid());
select ok((select x->>'estado' from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000019'))x)='LISTO','E19 quincenal con NOI guardada: '||(select x::text from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000019'))x));
select confirma('a0000000-0000-0000-0000-000000000019');
select ok((select estado_pago from control_saldos_pago where trabajador_id=idw(900))='PAGO_REGISTRADO','E19 quincenal conciliado');
-- E20. Finiquito pagado por transferencia antes de autorizar: la fotografía sigue vigente y el cierre se autoriza (guardas reales)
create or replace function platinum_internal.diagnostico(p_cierre uuid,p_trabajador uuid default null) returns jsonb language sql as $$select '{"filas":[{"x":1}],"pendientes":0,"fuera_snapshot":0}'::jsonb$$;
create trigger a_control_flujo_guard before update on control_cierres_nomina for each row execute function platinum_internal.validar_cierre();
create trigger b_control_transicion before update on control_cierres_nomina for each row execute function control_transicion_cierre();
create trigger z_control_sellar after update on control_cierres_nomina for each row execute function platinum_internal.sellar_cierre_trigger();
create function alista(cid uuid) returns void language sql as $$update control_flujo_cierres f set sucio=false,preparado_sha256=platinum_internal.huella(c.snapshot),preparado_por=auth.uid(),fuente_sha256=platinum_internal.fuente(c.obra_id,c.semana) from control_cierres_nomina c where c.id=cid and f.cierre_id=cid$$;
create function autoriza(cid uuid) returns text language plpgsql as $$begin update control_cierres_nomina set estado='AUTORIZADO' where id=cid;return 'AUTORIZADO';exception when others then return sqlerrm;end$$;
create function ex(j jsonb) returns text language sql as $$select string_agg(coalesce(x->>'estado','?'),',' order by (x->>'fila')::int) from jsonb_array_elements(j)x$$;
select cierre('c0000000-0000-0000-0000-000000000034',34,'2026-11-16');
select alista('c0000000-0000-0000-0000-000000000034');
select original('a0000000-0000-0000-0000-000000000020',jsonb_build_array(op(302,802,'2026-11-20'),op(60,monto(60),'2026-11-20')),34);
create temp table h20 as select fuente_sha256 h from control_flujo_cierres where cierre_id='c0000000-0000-0000-0000-000000000034';
create temp table r20 as select confirma('a0000000-0000-0000-0000-000000000020') r;
select ok((select ex(r->'resultados') from r20)='CONCILIADO,CONCILIADO','E20 finiquito y nómina conciliados antes de autorizar: '||(select ex(r->'resultados') from r20));
select ok((select fuente_sha256 from control_flujo_cierres where cierre_id='c0000000-0000-0000-0000-000000000034') is distinct from (select h from h20)
 and (select fuente_sha256 from control_flujo_cierres where cierre_id='c0000000-0000-0000-0000-000000000034')=platinum_internal.fuente('0b000000-0000-0000-0000-000000000001',34),'E20 la huella avanza con el finiquito pagado');
create temp table z20 as select autoriza('c0000000-0000-0000-0000-000000000034') r;
select ok((select r from z20)='AUTORIZADO','E20 el cierre se autoriza después de pagar el finiquito: '||(select r from z20));
select ok((select metodo||saldo from control_saldos_pago where semana=34 and trabajador_id=idw(302) and tipo='FINIQUITO')='TRANSFERENCIA0.00','E20 el finiquito conserva método y saldo cero al autorizar: '||(select metodo||saldo from control_saldos_pago where semana=34 and trabajador_id=idw(302) and tipo='FINIQUITO'));
-- fotografía ya vencida por otra causa: pagar el finiquito no la rejuvenece
select cierre('c0000000-0000-0000-0000-000000000033',33,'2026-11-09');
select alista('c0000000-0000-0000-0000-000000000033');
update trabajadores set banco='OTRO' where id=idw(70);
select original('a0000000-0000-0000-0000-00000000020b',jsonb_build_array(op(303,803,'2026-11-13')),33);
select confirma('a0000000-0000-0000-0000-00000000020b');
create temp table z20b as select autoriza('c0000000-0000-0000-0000-000000000033') r;
select ok((select r from z20b) like 'La nómina cambió%','E20 un cambio real de la ficha sigue bloqueando: '||(select r from z20b));
-- E21. Desempate por saldo: el resto de la nómina no se lleva al finiquito
select cierre('c0000000-0000-0000-0000-000000000032',32,'2026-11-02');
select original('a0000000-0000-0000-0000-000000000021',jsonb_build_array(op(304,monto(304)-804,'2026-11-06','{"concepto":"NOMINA"}'),op(304,804,'2026-11-07')),32);
insert into cheques(id,obra_id,trabajador_id,no_trab,nombre,semana,importe,tipo_pago,estatus,contratista,puesto,curp,periodo,creado_por) values(gen_random_uuid(),'0b000000-0000-0000-0000-000000000001',idw(304),304,nom(304),'S32',804,'FINIQUITO','PENDIENTE','','','','SEMANAL','x');
select confirma('a0000000-0000-0000-0000-000000000021',array['PAGO_PARCIAL']);
select ok((select x->>'estado' from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000021'))x where x->>'fila'='2')='VINCULACION_PENDIENTE','E21 saldo de nómina igual al finiquito: se decide a mano, no cancela el cheque: '||ex(previa('a0000000-0000-0000-0000-000000000021')));
-- E22. Previsión social de la fotografía
select original('a0000000-0000-0000-0000-000000000022',jsonb_build_array(op(100,monto(100),'2026-11-06'),op(150,100,'2026-11-06'),op(150,monto(150)-100,'2026-11-06'),op(200,monto(200)-100,'2026-11-06'),op(250,monto(250)+0.01,'2026-11-06')),32);
select ok(ex(previa('a0000000-0000-0000-0000-000000000022'))='PREVISION_POR_AUTORIZAR,PREVISION_POR_AUTORIZAR,LISTO,LISTO,EXCEDENTE','E22 depósito con previsión: '||ex(previa('a0000000-0000-0000-0000-000000000022')));
create temp table r22 as select confirma('a0000000-0000-0000-0000-000000000022',array['PREVISION_POR_AUTORIZAR','LISTO']) r;
select ok((select ex(r->'resultados') from r22)='PREVISION_POR_AUTORIZAR,PREVISION_POR_AUTORIZAR,CONCILIADO,CONCILIADO' and (select count(*) from pagos where public.norm_semana(semana)=32 and trabajador_id in(idw(100),idw(150)))=3
 and not exists(select 1 from control_obligaciones_pago where semana=32 and trabajador_id=idw(100)),'E22 los pagos con previsión quedan registrados sin aplicarse: '||(select ex(r->'resultados') from r22));
select ok((select x->>'explicacion' from r22,jsonb_array_elements(r->'resultados')x where x->>'fila'='1') like '%previsión social%','E22 la explicación nombra la previsión');
create temp table v22 as select x from platinum_internal.visor_personas('0b000000-0000-0000-0000-000000000001',32)x where (x->>'trabajador_id')::uuid in(idw(200),idw(201));
select ok((select (x->>'esperado')||'|'||(x->>'saldo')||'|'||(x->>'estado') from v22 where (x->>'trabajador_id')::uuid=idw(200))='1200.37|100.00|PAGO_PARCIAL','E22 la conciliación semanal sigue mostrando la previsión pendiente: '||(select x::text from v22 where (x->>'trabajador_id')::uuid=idw(200)));
create function pend(s int) returns text language sql as $$select string_agg(right(f->>'id',3)||':'||(f->>'pendiente')||':'||(f->>'vinculables')||':'||(f->>'exitosas_sin_registrar'),',' order by f->>'id') from jsonb_array_elements(control_importacion_pendientes('{"obra_id":"0b000000-0000-0000-0000-000000000001","anio":2026,"periodicidad":"SEMANAL"}')->'filas')f where (f->>'semana')::int=s$$;
select ok(pend(32) like '%022:true:0:1%','E22 antes de autorizar no hay nada que retomar de la previsión: '||pend(32));
select confirma('a0000000-0000-0000-0000-000000000022',array['EXCEDENTE']);
select alista('c0000000-0000-0000-0000-000000000032');
create temp table z22 as select autoriza('c0000000-0000-0000-0000-000000000032') r;
select ok((select r from z22)='AUTORIZADO' and ex(previa('a0000000-0000-0000-0000-000000000022')) like 'LISTO,LISTO,YA_CONCILIADO,YA_CONCILIADO,%','E22 al autorizar quedan listas: '||(select r from z22)||' '||ex(previa('a0000000-0000-0000-0000-000000000022')));
select ok(pend(32) like '%022:true:2:0%','E22 «Registrar lo listo» las retoma: '||pend(32));
select confirma('a0000000-0000-0000-0000-000000000022');
select ok((select sum(saldo) from control_saldos_pago where semana=32 and trabajador_id in(idw(100),idw(150)))=0 and (select count(*) from pagos where public.norm_semana(semana)=32 and trabajador_id in(idw(100),idw(150)))=3 and pend(32) like '%022:false:0:0%','E22 se aplican nómina y previsión con el mismo pago, sin pendientes: '||pend(32));
-- E23. Aguinaldo: elección expresa y aguinaldo ya conciliado en su folio
select cierre('c0000000-0000-0000-0000-000000000031',31,'2026-10-26');
select original('a0000000-0000-0000-0000-000000000023',jsonb_build_array(op(290,267.78,'2026-10-30'),op(290,267.78,'2026-10-31',jsonb_build_object('fuente_clave','NOI:2026:31:'||idw(290)||':NOMINA'))),31);
create temp table p23 as select x from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000023'))x;
select ok((select string_agg((x->>'estado')||':'||coalesce(x#>>'{aguinaldo,folio}','-')||':'||coalesce(x#>>'{aguinaldo,pagado}','-'),',' order by x->>'fila') from p23)='AGUINALDO_POR_CONCILIAR:2:false,PAGO_PARCIAL:2:false','E23 el aguinaldo se informa siempre y sólo la elección expresa lo libera: '||(select string_agg((x->>'estado')||':'||coalesce(x#>>'{aguinaldo,folio}','-'),',') from p23));
select ok(pend(31) like '%023:true:0:2%','E23 mientras no se concilie en su folio sigue pendiente: '||pend(31));
insert into control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) select id,obra_id,idw(290),1,'TRANSFERENCIA',267.78,'EXITOSO',d from control_aguinaldo_expedientes,(values(date '2026-10-30'),(date '2026-10-31'))v(d) where folio=2 and ejercicio=2026;
select ok((select x#>>'{aguinaldo,pagado}' from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000023'))x where x->>'fila'='1')='true' and pend(31) like '%023:false:0:0%','E23 conciliado en su folio deja de pedirse: '||pend(31));
-- E24. Obligación archivada que conserva aplicaciones (cierre autorizado eliminado y vuelto a crear)
select original('a0000000-0000-0000-0000-000000000024',jsonb_build_array(op(80,600,'2026-10-30'),op(81,monto(81),'2026-10-30')),31);
select confirma('a0000000-0000-0000-0000-000000000024',array['LISTO','PAGO_PARCIAL']);
update control_obligaciones_pago set vigente=false where semana=31 and trabajador_id in(idw(80),idw(81));
select original('a0000000-0000-0000-0000-00000000024b',jsonb_build_array(op(80,monto(80)-600,'2026-10-31'),op(81,monto(81),'2026-10-31')),31);
select ok(ex(previa('a0000000-0000-0000-0000-00000000024b'))='LISTO,EXCEDENTE' ,'E24 el saldo cuenta lo ya aplicado: '||ex(previa('a0000000-0000-0000-0000-00000000024b')));
create temp table r24 as select confirma('a0000000-0000-0000-0000-00000000024b',array['LISTO','EXCEDENTE']) r;
select ok((select ex(r->'resultados') from r24)='CONCILIADO,EXCEDENTE' and (select vigente and saldo=0 from control_saldos_pago where semana=31 and trabajador_id=idw(80)),'E24 se reactiva con sus aplicaciones, sin pago doble: '||(select r::text from r24));
-- E25. «Varios periodos»: transferencia atrasada con la semana anterior sin pagar por el mismo importe
select cierre('c0000000-0000-0000-0000-000000000030',30,'2026-10-19');
select original('a0000000-0000-0000-0000-000000000025',jsonb_build_array(op(90,monto(90),'2026-10-27'),op(81,monto(81),'2026-10-27')),null);
select ok((select x->>'estado' from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000025'))x where x->>'fila'='1')='VINCULACION_PENDIENTE','E25 la semana anterior debe el mismo importe: no se elige sola: '||ex(previa('a0000000-0000-0000-0000-000000000025')));
select original('a0000000-0000-0000-0000-00000000025b',jsonb_build_array(op(90,monto(90),'2026-10-24')),30);select confirma('a0000000-0000-0000-0000-00000000025b');
select ok((select (x->>'estado')||(x#>>'{fuente,semana}') from jsonb_array_elements(previa('a0000000-0000-0000-0000-000000000025'))x where x->>'fila'='1')='LISTO31','E25 pagada la semana anterior, se elige la semana de la fecha: '||ex(previa('a0000000-0000-0000-0000-000000000025')));
-- E26. Quincenal con fecha imposible: no tumba la vista previa
update control_importaciones_bancarias set propuesta=jsonb_set(propuesta,'{records}',(propuesta->'records')||jsonb_build_array(op(900,77,'2026-02-30',jsonb_build_object('titular','QUINCENA PRUEBA PERSONA','cuenta','1500000900','mask','0900')))) where id='a0000000-0000-0000-0000-000000000019';
select ok(jsonb_array_length(previa('a0000000-0000-0000-0000-000000000019'))=2,'E26 fecha imposible en quincenal: se conserva la vista previa');
-- E27. Pagos registrados antes del NOI: el panel los retoma sin abrir cada original
select original('a0000000-0000-0000-0000-000000000027',jsonb_build_array(op(33,monto(33),'2026-12-04'),op(34,monto(34),'2026-12-04')),36);
select confirma('a0000000-0000-0000-0000-000000000027',array['VINCULACION_PENDIENTE']);
select ok(pend(36) like '%027:false:0:0%','E27 sin NOI no hay nada que retomar: '||pend(36));
insert into control_conciliacion_noi(cierre_id,obra_id,trabajador_id,trabajador_numero,trabajador_nombre,tipo_calculo,monto_platinum,monto_noi,importado_por,metodo_pago)
 select 'c0000000-0000-0000-0000-000000000036',obra_id,trabajador_id,trabajador_numero,trabajador_nombre,tipo_calculo,monto_platinum,monto_noi,auth.uid(),metodo_pago from control_conciliacion_noi where cierre_id='c0000000-0000-0000-0000-000000000039';
update control_conciliacion_noi set monto_noi=1 where cierre_id='c0000000-0000-0000-0000-000000000036' and trabajador_id=idw(34);
select ok(pend(36) like '%027:true:1:0%','E27 guardada la NOI, el original vuelve a la lista por la que coincide: '||pend(36));
select ok(ex(previa('a0000000-0000-0000-0000-000000000027'))='LISTO,VINCULACION_PENDIENTE','E27 la persona con diferencia en NOI sigue pendiente');
create temp table r27 as select confirma('a0000000-0000-0000-0000-000000000027',array['LISTO','VINCULACION_PENDIENTE']) r;
select ok((select x->>'explicacion' from r27,jsonb_array_elements(r->'resultados')x where x->>'fila'='2') like '%sin diferencia%' and pend(36) like '%027:false:0:0%','E27 la explicación habla de su renglón y ya no queda nada por retomar: '||pend(36));
-- Ayudas para los casos de la segunda revisión
create function cid(n int) returns uuid language sql immutable as $$select ('c0000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function aid(n int) returns uuid language sql immutable as $$select ('a0000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function sal(n int,s int) returns text language sql as $$select string_agg(tipo||' '||importe||' '||saldo,';' order by tipo) from control_saldos_pago where trabajador_id=idw(n) and semana=s and vigente$$;
create function pana(a int,anio int default 2026,per text default 'SEMANAL',o uuid default '0b000000-0000-0000-0000-000000000001') returns text language sql as $$select string_agg((f->>'pendiente')||':'||(f->>'vinculables'),',') from jsonb_array_elements(control_importacion_pendientes(jsonb_build_object('obra_id',o,'anio',anio,'periodicidad',per))->'filas')f where (f->>'id')::uuid=aid(a)$$;
create function ex2(a int) returns text language sql as $$select string_agg((x->>'estado')||coalesce('/'||(x#>>'{fuente,concepto}')||(x#>>'{fuente,semana}'),''),',' order by (x->>'fila')::int) from jsonb_array_elements(previa(aid(a)))x$$;
create function cambia(c uuid,n int,tp text,m numeric) returns void language plpgsql as $$begin
 set local session_replication_role=replica;
 update control_cierres_nomina z set snapshot=jsonb_set(snapshot,'{items}',(select jsonb_agg(case when coalesce(i->>'tipo','NOMINA')=tp and i->>'trabajador_id'=idw(n)::text then i||jsonb_build_object('monto',m) else i end) from jsonb_array_elements(snapshot->'items')i)) where id=c;
 update control_cierres_nomina set snapshot_sha256=platinum_internal.huella(snapshot) where id=c;
 update control_conciliacion_noi set monto_noi=m,monto_platinum=m where cierre_id=c and trabajador_id=idw(n) and tipo_calculo=tp;
 set local session_replication_role=origin;end$$;
-- E28. «Varios periodos»: depósito atrasado con previsión social; la semana anterior, autorizada, sigue sin pagar
select cierre(cid(21),21,'2026-08-17');select alista(cid(21));select autoriza(cid(21));
select cierre(cid(22),22,'2026-08-24');
select original(aid(2801),jsonb_build_array(op(50,monto(50),'2026-08-25'),op(51,monto(51),'2026-08-25'),op(100,100,'2026-08-25')),null);
select ok(ex2(2801)='VINCULACION_PENDIENTE,VINCULACION_PENDIENTE,VINCULACION_PENDIENTE','E28 no se asigna sola a la semana de la fecha: '||ex2(2801));
select original(aid(2802),jsonb_build_array(op(50,monto(50),'2026-08-22'),op(100,100,'2026-08-22')),21);select confirma(aid(2802),array['LISTO']);
select ok(sal(50,21)='NOMINA 950.37 0.00;PREVISION_SOCIAL 100.00 0.00' and ex2(2801) like 'PREVISION_POR_AUTORIZAR/NOMINA22,VINC%,PREVISION_POR_AUTORIZAR/NOMINA22','E28 pagada la anterior, ya se elige la de la fecha: '||ex2(2801)||' '||sal(50,21));
-- E29. Nómina con diferencia en NOI y finiquito sin diferencia (y al revés): el depósito no se aplica al otro concepto ni toca su cheque
select cierre(cid(23),23,'2026-08-31');
update control_conciliacion_noi set monto_noi=monto_noi-1 where cierre_id=cid(23) and(trabajador_id=idw(305) and tipo_calculo='NOMINA' or trabajador_id=idw(306) and tipo_calculo='FINIQUITO');
insert into cheques(id,obra_id,trabajador_id,no_trab,nombre,semana,importe,tipo_pago,estatus,contratista,puesto,curp,periodo,creado_por) values(gen_random_uuid(),'0b000000-0000-0000-0000-000000000001',idw(305),305,nom(305),'S23',805,'FINIQUITO','PENDIENTE','','','','SEMANAL','x');
select original(aid(2901),jsonb_build_array(op(305,monto(305),'2026-09-04'),op(306,806,'2026-09-04'),op(305,805,'2026-09-05')),23);
select ok(ex2(2901) ~ '^VINCULACION_PENDIENTE,VINCULACION_PENDIENTE,LISTO/FINIQUITO23$','E29 no es parcial ni excedente del otro concepto: '||ex2(2901));
select confirma(aid(2901),array['VINCULACION_PENDIENTE']);
select ok((select count(*) from cheques where trabajador_id=idw(305) and public.norm_semana(semana)=23 and not eliminado and estatus='PENDIENTE')=1 and not exists(select 1 from control_obligaciones_pago where semana=23 and trabajador_id in(idw(305),idw(306))),'E29 el cheque del finiquito se conserva');
update control_conciliacion_noi set monto_noi=monto_platinum where cierre_id=cid(23);
select ok(pana(2901)='true:2' and ex2(2901)='LISTO/NOMINA23,LISTO/FINIQUITO23,LISTO/FINIQUITO23','E29 corregida la NOI, el panel las retoma: '||pana(2901)||' '||ex2(2901));
-- E30. Dos depósitos iguales con previsión: el segundo es posible doble pago desde el principio
select cierre(cid(24),24,'2026-09-07');
select original(aid(3001),jsonb_build_array(op(100,monto(100),'2026-09-11')),24);select original(aid(3002),jsonb_build_array(op(100,monto(100),'2026-09-12')),24);
select confirma(aid(3001),array['PREVISION_POR_AUTORIZAR']);
select ok(ex2(3001)='PREVISION_POR_AUTORIZAR/NOMINA24' and ex2(3002)='EXCEDENTE/NOMINA24','E30 el repetido queda por revisar: '||ex2(3001)||' '||ex2(3002));
-- E31. Previsión con la obligación elegida a mano, y previsión aparte en un original de «Nómina»
select original(aid(3101),jsonb_build_array(op(150,monto(150),'2026-09-11',jsonb_build_object('fuente_clave','NOI:2026:24:'||idw(150)||':NOMINA')),op(200,200,'2026-09-11',jsonb_build_object('fuente_clave','NOI:2026:24:'||idw(200)||':NOMINA'))),24);
select original(aid(3102),jsonb_build_array(op(250,monto(250)-100,'2026-09-11'),op(250,100,'2026-09-11')),24,'NOMINA');
select ok(ex2(3101)='PREVISION_POR_AUTORIZAR/NOMINA24,PAGO_PARCIAL/NOMINA24','E31 elegir la nómina no la vuelve excedente: '||ex2(3101));
select confirma(aid(3101),array['PREVISION_POR_AUTORIZAR']);select confirma(aid(3102),array['LISTO','PREVISION_POR_AUTORIZAR']);
select alista(cid(24));select autoriza(cid(24));
select ok(pana(3101)='true:1' and ex2(3102)='YA_CONCILIADO/NOMINA24,LISTO/PREVISION_SOCIAL24','E31 al autorizar quedan listas: '||pana(3101)||' '||ex2(3101)||' '||ex2(3102));
select confirma(aid(3101),array['LISTO']);select confirma(aid(3102),array['LISTO']);
select ok(sal(150,24)='NOMINA 1050.37 0.00;PREVISION_SOCIAL 100.00 0.00' and sal(250,24)='NOMINA 1150.37 0.00;PREVISION_SOCIAL 100.00 0.00' and pana(3102)='false:0','E31 nómina y previsión en cero, nada por retomar: '||sal(150,24)||' '||sal(250,24)||' '||pana(3102));
-- E32. Obligación archivada recreada con otro importe: el complemento se aplica y la que bajó no recibe de más
select cierre(cid(25),25,'2026-09-14');
select original(aid(3201),jsonb_build_array(op(81,monto(81),'2026-09-18'),op(82,monto(82),'2026-09-18')),25);select confirma(aid(3201));
update control_obligaciones_pago set vigente=false where semana=25;
select cambia(cid(25),81,'NOMINA',monto(81)+50);select cambia(cid(25),82,'NOMINA',monto(82)-50);
select original(aid(3202),jsonb_build_array(op(81,50,'2026-09-19'),op(82,60,'2026-09-19')),25);
select ok(ex2(3202)='LISTO/NOMINA25,EXCEDENTE/NOMINA25','E32 el saldo es la diferencia: '||ex2(3202));
create temp table r32 as select confirma(aid(3202)) r;
select ok((select ex(r->'resultados') from r32)='CONCILIADO' and sal(81,25)='NOMINA 1131.37 0.00','E32 el complemento se registra y aplica: '||(select r::text from r32));
-- E33. El panel retoma pagos registrados sin semana («Varios periodos», quincenal) y los que esperan un recibo
select original(aid(3301),jsonb_build_array(op(22,monto(22),'2026-08-12'),op(23,monto(23),'2026-08-13')),null);select confirma(aid(3301),array['VINCULACION_PENDIENTE']);
select original(aid(3302),jsonb_build_array(op(21,monto(21),'2026-09-25')),26);select confirma(aid(3302),array['VINCULACION_PENDIENTE']);
select ok(pana(3301)='false:0' and pana(3302)='false:0','E33 sin fuente no hay nada por retomar');
select cierre(cid(20),20,'2026-08-10');select cierre(cid(27),27,'2026-09-28');
insert into documentos(id,trabajador_id,obra_id,categoria,semana,archivo,hash,anulado) values('d2000000-0000-0000-0000-000000000021',idw(21),'0b000000-0000-0000-0000-000000000001','RECIBO_NOMINA','S26','h/21','h21',false);
insert into platinum_internal.recibos_fiscales_verificados(documento_id,obra_id,trabajador_id,archivo,hash,uuid,neto,desde,hasta,evidencia) values('d2000000-0000-0000-0000-000000000021','0b000000-0000-0000-0000-000000000001',idw(21),'h/21','h21','UU21',monto(21),'2026-09-21','2026-09-27','{"concepto":{"tipo":"NOMINA"}}');
select ok(pana(3301)='true:2' and pana(3302)='true:1' and ex2(3301)='LISTO/NOMINA20,LISTO/NOMINA20' and ex2(3302)='LISTO/NOMINA26','E33 vuelven a la lista: '||pana(3301)||' '||pana(3302));
select confirma(aid(3301));select confirma(aid(3302));
select ok(pana(3301)='false:0' and pana(3302)='false:0' and (select count(*) from pagos where trabajador_id in(idw(21),idw(22),idw(23)) and fecha_pago between '2026-08-12' and '2026-09-25')=3,'E33 se concilian con el mismo pago');
-- E34. Semana que cruza de año: sirve el año en que inicia o en que termina
select cierre(cid(40),40,'2026-12-28');
select original(aid(3401),jsonb_build_array(op(295,monto(295),'2026-12-23'),op(296,monto(296),'2026-12-23')),40,'TODOS','SEMANAL','{"anio":2027}');
select original(aid(3402),jsonb_build_array(op(297,monto(297),'2026-12-23')),39,'TODOS','SEMANAL','{"anio":2027}');
select ok(ex2(3401)='LISTO/NOMINA40,LISTO/NOMINA40' and ex2(3402)='LISTO/NOMINA39','E34 S40 y S39 con 2027 quedan listas: '||ex2(3401)||' '||ex2(3402));
-- E35. NOI corregida después de dispersar y antes de autorizar: la conciliación semanal muestra la diferencia
select original(aid(3501),jsonb_build_array(op(10,monto(10),'2026-10-02'),op(11,monto(11),'2026-10-02')),27);select confirma(aid(3501));
update control_conciliacion_noi set monto_platinum=monto_platinum+case trabajador_numero when 10 then 150 else -150 end,monto_noi=monto_noi+case trabajador_numero when 10 then 150 else -150 end where cierre_id=cid(27) and trabajador_numero in(10,11);
create temp table v35 as select string_agg((x->>'esperado')||'|'||(x->>'saldo')||'|'||(x->>'estado'),' ; ' order by x->>'numero') t from platinum_internal.visor_personas('0b000000-0000-0000-0000-000000000001',27)x where (x->>'trabajador_id')::uuid in(idw(10),idw(11));
select ok((select t from v35) like '1160.37|150.00|PAGO_PARCIAL ; 861.37|%DIFERENCIA_REGISTRADA','E35 no hay saldo cero en falso: '||(select t from v35));
-- E36. Aguinaldo en dos partes iguales: pagar la primera no da por conciliada la segunda
insert into control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,estado,paso_actual,revision,snapshot,snapshot_sha256)
 values('0b000000-0000-0000-0000-000000000001','PLATINUM',2026,7,'ABIERTO',1,0,jsonb_build_object('items',jsonb_build_array(jsonb_build_object('trabajador_id',idw(292),'neto',900,'transferir',900,'partes',jsonb_build_array(jsonb_build_object('transferir',450),jsonb_build_object('transferir',450))))),'x');
insert into control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) select id,obra_id,idw(292),1,'TRANSFERENCIA',450,'EXITOSO','2026-10-01' from control_aguinaldo_expedientes where folio=7;
select original(aid(3601),jsonb_build_array(op(292,450,'2026-10-01'),op(292,450,'2026-10-02')),27);
select ok((select string_agg((x->>'estado')||(x#>>'{aguinaldo,pagado}'),',' order by x->>'fila') from jsonb_array_elements(previa(aid(3601)))x)='AGUINALDO_POR_CONCILIARtrue,AGUINALDO_POR_CONCILIARfalse','E36 sólo la parte pagada en su fecha se da por conciliada: '||(select string_agg((x->>'estado')||(x#>>'{aguinaldo,pagado}'),',' order by x->>'fila') from jsonb_array_elements(previa(aid(3601)))x));
-- E37. Una transferencia parcial conserva el cheque; al completar la obligación se sustituye. El entregado sigue bloqueando el doble pago
insert into cheques(id,obra_id,trabajador_id,no_trab,nombre,semana,importe,tipo_pago,estatus,contratista,puesto,curp,periodo,creado_por) values(gen_random_uuid(),'0b000000-0000-0000-0000-000000000001',idw(12),12,nom(12),'S27',monto(12),'CHEQUE','PENDIENTE','','','','SEMANAL','x');
select original(aid(3701),jsonb_build_array(op(12,300,'2026-10-02')),27);select confirma(aid(3701),array['PAGO_PARCIAL']);
select ok((select count(*) from cheques where trabajador_id=idw(12) and public.norm_semana(semana)=27 and not eliminado and estatus='PENDIENTE')=1 and sal(12,27)='NOMINA 1012.37 712.37','E37 el parcial conserva el cheque: '||sal(12,27));
select original(aid(3702),jsonb_build_array(op(12,712.37,'2026-10-03')),27);select confirma(aid(3702));
select ok((select count(*) from cheques where trabajador_id=idw(12) and public.norm_semana(semana)=27 and not eliminado and estatus<>'CANCELADO')=0 and sal(12,27)='NOMINA 1012.37 0.00','E37 al completar se sustituye: '||sal(12,27)||' '||ex2(3702));
-- E38. «Varios periodos» registrado antes de la NOI, con la semana anterior debiendo lo mismo: no se anuncia hasta pagarla
select original(aid(3801),jsonb_build_array(op(24,monto(24),'2026-08-26')),null);
select ok(ex2(3801)='VINCULACION_PENDIENTE' and pana(3801)='true:0','E38 dos semanas deben lo mismo');
select confirma(aid(3801),array['VINCULACION_PENDIENTE']);
select ok(pana(3801)='false:0','E38 registrado, no se anuncia sin fin: '||pana(3801));
select original(aid(3802),jsonb_build_array(op(24,monto(24),'2026-08-21')),21);select confirma(aid(3802));select original(aid(3803),jsonb_build_array(op(24,monto(24),'2026-08-14')),20);select confirma(aid(3803));
select ok(pana(3801)='true:1' and ex2(3801)='LISTO/NOMINA22','E38 pagada la anterior, vuelve a la lista: '||pana(3801)||' '||ex2(3801));
`;
// 29/12/2026: en enero el importador abre con el año nuevo y la nómina de fin de diciembre debe seguir apareciendo.
const ENERO=String.raw`
select original(aid(3901),jsonb_build_array(op(60,monto(60),'2026-12-23')),39,'TODOS','SEMANAL','{"anio":2027}');
select ok(ex2(3901) in('LISTO/NOMINA39','YA_REGISTRADA/NOMINA39','DUPLICADO/NOMINA39') or ex2(3901) like '%NOMINA39%','E39 una semana que terminó el 27 de diciembre se encuentra con el año 2027: '||ex2(3901));
select original(aid(3902),jsonb_build_array(op(61,monto(61),'2026-12-10')),37,'TODOS','SEMANAL','{"anio":2027}');
select ok(ex2(3902) not like '%NOMINA37%','E39 una que terminó el 13 de diciembre, no: '||ex2(3902));
`;
// Sentencias de primer nivel: respeta cuerpos $función$…$función$, $$…$$ y textos entre comillas.
function bloques(t){const out=[];let a='',q=null,d=null;for(let i=0;i<t.length;i++){const c=t[i];if(d){if(t.startsWith(d,i)){a+=d;i+=d.length-1;d=null;}else a+=c;continue;}
  if(!q&&c==='-'&&t[i+1]==='-'){while(i<t.length&&t[i]!=='\n')i++;a+='\n';continue;}if(!q&&c==='$'){const m=/^\$[a-z_]*\$/i.exec(t.slice(i,i+30));if(m){d=m[0];a+=d;i+=d.length-1;continue;}}
  if(c==="'")q=q?null:"'";if(c===';'&&!q){if(a.trim())out.push(a.trim());a='';continue;}a+=c;}if(a.trim())out.push(a.trim());return out;}
(async()=>{
 const db=new PGlite();
 for(const s of ['anon','authenticated','service_role'])await db.exec(`do $$begin create role ${s};exception when duplicate_object then null;end$$;`);
 for(const s of bloques(fs.readFileSync(base,'utf8')))try{await db.exec(s);}catch(e){if(process.env.VER_BASE)console.log(e.message,'·',s.slice(0,90));}
 await db.exec(DATOS);
 for(const m of mig)await db.exec('begin;'+fs.readFileSync(path.join(dir,m),'utf8')+';commit;');
 // Ajuste posterior del año (29/12/2026).
 const pn=fs.readdirSync(dir).filter(n=>/_parametros_nomina\.sql$/.test(n)).map(n=>fs.readFileSync(path.join(dir,n),'utf8'))[0],trozo=pn&&[/create or replace function pg_temp\.pn_parche[\s\S]*?end\$f\$;/,/select pg_temp\.pn_parche\('platinum_internal\.banco_fuentes_filtro[\s\S]*?\$b\$\);/].map(r=>r.exec(pn)?.[0]);
 if(trozo){assert(trozo.every(Boolean));// La base local sólo difiere de producción en el límite de semanas (1 a 53 en lugar de semana_valida).
  trozo[1]=trozo[1].replace('f57897008415da8c2876a0b180520791','46257d548d937390f7050a5b0eb4761c');for(const s of trozo)await db.exec(s);}
 for(const s of bloques(ESCENARIOS+(trozo?ENERO:'')))try{await db.exec(s);}catch(e){await db.query('insert into resultados(ok,m) values(false,$1)',['error: '+e.message+' · '+s.slice(0,120)]);}
 const r=(await db.query('select ok,m from resultados order by n')).rows,mal=r.filter(x=>!x.ok);
 for(const x of mal)console.error('FALLA '+x.m.slice(0,400));
 assert.equal(mal.length,0,mal.length+' escenarios fallan');assert.ok(r.length>=110,'escenarios ejecutados: '+r.length);
 console.log('PASS PostgreSQL comprobantes con conciliación NOI guardada: '+r.length+' comprobaciones.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
