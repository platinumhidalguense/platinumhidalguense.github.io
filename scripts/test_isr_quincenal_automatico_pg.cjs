// 28/12/2026. ISR quincenal automático en PostgreSQL local (PGlite): funciones privadas tal como están en producción, la
// migración nueva encima y datos ficticios. Compara el cálculo del servidor con el del navegador y recorre LEER → calcular →
// GUARDAR → fotografía, la opción «Ajuste anual» por trabajador, permisos, lo importado de NOI y los renglones anteriores.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations'),base=path.join(root,'work/isr_automatico_base.sql');
const mig=fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>/_isr_quincenal_automatico.*\.sql$/.test(n)).sort();
if(!mig||!mig.length||!fs.existsSync(base)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL del ISR quincenal automático requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
const sop=require('./soporte_isr_quincenal.cjs');
const O='0b000000-0000-0000-0000-000000000001',W=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const perfil={codigo:'FICTICIO',dias_fiscales:15.21,divisor_isr:30.416666666666668,factor_falta:7/6,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'};
const box=sop.crear({perfiles:{por_obra:{[O]:perfil}},hoy:'2026-12-20'});box.OBRA={id:O};box.sinRespuesta=()=>false;
const ESQUEMA=String.raw`
create role anon;create role authenticated;create role service_role;create schema auth;create schema platinum_internal;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('t.uid',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select '{"email":"prueba@ejemplo.test"}'::jsonb$$;
create function public.app_ve_obra(uuid) returns boolean language sql stable as $$select current_setting('t.ve',true) is distinct from 'no'$$;
create function public.app_puede_escribir() returns boolean language sql stable as $$select current_setting('t.escribe',true) is distinct from 'no'$$;
create function public.app_es_vip() returns boolean language sql stable as $$select current_setting('t.vip',true) is distinct from 'no'$$;
create function public.norm_semana(p text) returns int language sql immutable as $$select nullif(regexp_replace(coalesce(p,''),'\D','','g'),'')::int$$;
create function platinum_internal.huella(p jsonb) returns text language sql immutable as $$select encode(sha256(convert_to(coalesce(p,'null'::jsonb)::text,'UTF8')),'hex')$$;
create function platinum_internal.nombre_noi(v text) returns text language sql immutable as $$select string_agg(x,' ' order by x) from regexp_split_to_table(upper(coalesce(v,'')),'\s+') x where x<>''$$;
create table bitacora(obra uuid,accion text,id uuid,detalle jsonb);
create function platinum_internal.auditar(p_obra uuid,p_accion text,p_id uuid,p_detalle jsonb) returns void language sql as $$insert into public.bitacora values(p_obra,p_accion,p_id,p_detalle)$$;
create table obras(id uuid primary key,nombre text,empresa_codigo text not null);
create table trabajadores(id uuid primary key,obra_id uuid,no_trab int,nombres text,primer_apellido text,segundo_apellido text,estatus text default 'ACTIVO',periodo_pago text default 'QUINCENAL',registro_patronal text,
 sd numeric,sdi numeric,sal_semanal numeric,fecha_alta date,fecha_baja date,fecha_reingreso date,eliminado boolean default false);
create table sueldos_internos(trabajador_id uuid,obra_id uuid,sueldo_imss numeric,sueldo_real numeric);
create table diferenciales(id uuid default gen_random_uuid(),obra_id uuid,trabajador_id uuid,semana int,monto numeric,activo boolean default true);
create table descuentos(id uuid default gen_random_uuid(),obra_id uuid,trabajador_id uuid,tipo text,monto numeric,semana text,activo boolean default true,ajustes_semana jsonb default '{}',created_at timestamptz default now(),updated_at timestamptz default now(),creado_por text,actualizado_por text);
create table historial(id bigserial,trabajador_id uuid,datos_antes jsonb,datos_despues jsonb,fecha timestamptz default now());
create table nomina_ingresos_parciales(obra_id uuid,trabajador_id uuid,desde date,ingreso date,sueldo_registrado numeric,importe numeric);
create table control_jornada_eventos(trabajador_id uuid,empresa_codigo text,estado text,gravado numeric,fecha_pago date);
create table control_aguinaldo_expedientes(id uuid primary key,resumen jsonb);
create function platinum_internal.ag_concil_resumen(e public.control_aguinaldo_expedientes) returns jsonb language sql stable as $$select e.resumen$$; -- en la base real lo calcula el conciliador
create table control_aguinaldo_pagos(expediente_id uuid,obra_id uuid,trabajador_id uuid,parte int,estado text,fecha_pago date);
create table control_aguinaldo_timbrados(expediente_id uuid,trabajador_id uuid,obra_id uuid,vigente boolean,aguinaldo_gravado numeric,isr numeric,fecha_pago date);
create table control_aguinaldo_lineas(trabajador_id uuid,empresa_codigo text,estado text,gravado numeric,isr numeric,fecha_pago date);
create table control_cierres_nomina(id uuid primary key,obra_id uuid,semana int,periodo text,estado text,snapshot jsonb);
create table control_flujo_cierres(cierre_id uuid,sucio boolean default false,updated_at timestamptz);
create table control_isr_ajustes_quincenales(id uuid primary key default gen_random_uuid(),obra_id uuid not null references obras(id),trabajador_id uuid not null references trabajadores(id),desde date not null,hasta date not null,entradas jsonb not null,resultado jsonb not null,contexto jsonb not null,
 archivo_nombre text not null,archivo_sha256 text not null check(archivo_sha256 ~ '^[0-9a-f]{64}$'),revision int not null default 1,actor_id uuid,actor_email text not null,updated_at timestamptz not null default now(),unique(obra_id,trabajador_id,desde),
 constraint control_isr_ajustes_quincenales_check check(desde>='2026-10-16' and extract(day from desde)=16 and hasta=(date_trunc('month',desde::timestamptz)+interval '1 month -1 day')::date));
create table platinum_internal.valores_fiscales(id bigserial primary key,clave text not null,desde date not null,hasta date not null,valor jsonb not null,fuente text not null,fecha_publicacion date,protegido boolean not null default false,actor_id uuid,actor_email text not null,created_at timestamptz default now(),anulado_at timestamptz,anulado_por text,motivo_anulacion text,
 constraint valores_fiscales_clave_check check(clave in('SM_GENERAL','SM_FRONTERA','UMA','UMI','ISR_MENSUAL','SUBSIDIO_PCT','SUBSIDIO_TOPE','CEAV','SEGURO_DANOS','ISN')));
-- Quincena de una clave: 100 = 16–31 oct, 101/102 = nov, 103/104 = dic.
create function platinum_internal.periodo_fechas(o uuid,s int,per text) returns jsonb language sql immutable as $$select case s when 99 then '{"desde":"2026-10-01","hasta":"2026-10-15"}' when 100 then '{"desde":"2026-10-16","hasta":"2026-10-31"}' when 101 then '{"desde":"2026-11-01","hasta":"2026-11-15"}'
 when 102 then '{"desde":"2026-11-16","hasta":"2026-11-30"}' when 103 then '{"desde":"2026-12-01","hasta":"2026-12-15"}' when 104 then '{"desde":"2026-12-16","hasta":"2026-12-31"}' else '{"desde":null,"hasta":null}' end::jsonb$$;
create function platinum_internal.periodo_nomina(o uuid,t uuid,s int) returns jsonb language sql immutable as $$select platinum_internal.periodo_fechas(o,s,'QUINCENAL')$$;
`;
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;},ok=(c,m)=>{assert(c,m);checks++;},bad=async(p,rx,m)=>{await assert.rejects(p,rx,m);checks++;};
const GENTE=[[1,'ANA',321.7,337.56,'2024-05-13'],[2,'BETO',468.35,491.44,'2024-05-13'],[3,'CARLA',873.9,916.98,'2023-01-22'],[4,'DARIO',571.25,599.41,'2026-02-09'],[5,'ELSA',812.6,852.66,'2022-03-06'],[6,'FELIX',362.8,380.69,'2024-05-13']];
(async()=>{
 const db=new PGlite();await db.exec(ESQUEMA);await db.exec('set check_function_bodies=off;'+fs.readFileSync(base,'utf8'));
 await db.exec("create trigger b_isr_quincenal_snapshot before insert or update of snapshot,estado on control_cierres_nomina for each row when (new.periodo in('QUINCENAL','TODOS')) execute function platinum_internal.isr_quincenal_validar_snapshot();create trigger valores_fiscales_regla before insert or delete or update on platinum_internal.valores_fiscales for each row execute function platinum_internal.valores_fiscales_guardar_regla()");
 await db.query("select set_config('t.uid','aaaaaaaa-0000-0000-0000-000000000001',false)");
 box.FISC('2026-12-16',true); // carga los valores base de la plataforma
 for(const v of box.FISC.base){if(v.clave==='ISR_ANUAL'||v.desde<'2026-01-01')continue;const valor=v.clave==='ISR_MENSUAL'?v.valor.map((t,i,a)=>i===a.length-1?[t[0],null,t[2],t[3]]:t):v.valor;
  await db.query('insert into platinum_internal.valores_fiscales(clave,desde,hasta,valor,fuente,protegido,actor_email) values($1,$2,$3,$4,$5,true,$6)',[v.clave,v.desde,v.hasta,JSON.stringify(valor),'Fuente oficial ficticia','SISTEMA']);}
 await db.query("insert into obras values($1,'CENTRO FICTICIO','JIRE')",[O]);
 const neto=w=>box.nominaQuincenal(w,{dias:15,desde:'2026-11-01',hasta:'2026-11-15'}).neto;
 for(const [n,nom,sd,sdi,alta] of GENTE){const w={id:W(n),obra_id:O,periodo_pago:'QUINCENAL',sd,sdi};await db.query('insert into trabajadores(id,obra_id,no_trab,nombres,primer_apellido,segundo_apellido,sd,sdi,sal_semanal,fecha_alta) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[W(n),O,n,nom,'PRUEBA','FICTICIA',sd,sdi,neto(w),alta]);
  if(n!==6)await db.query('insert into sueldos_internos values($1,$2,$3,$4)',[W(n),O,neto(w),neto(w)+1500]);}
 const rpc=async(a,j)=>(await db.query('select public.control_isr_quincenal($1,$2) d',[a,JSON.stringify(j)])).rows[0].d;
 // Un ajuste guardado antes de esta versión (sin método ni origen) debe seguir igual.
 const N3=box.nominaQuincenal({id:W(3),obra_id:O,periodo_pago:'QUINCENAL',sd:873.9,sdi:916.98},{dias:15,desde:'2026-11-01',hasta:'2026-11-15'}),B3=N3.bruto,I3=N3.isr;
 const viejo={trabajador_id:W(3),no_trab:3,nombre:'CARLA PRUEBA FICTICIA',sd:873.9,desde:'2026-10-16',hasta:'2026-10-31',gravable_acumulado:B3,gravable_actual:B3,impuesto_local:0,isr_acumulado:I3,isr_ordinario:I3,dias_subsidio:30.4,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'};
 const rv=box.isrQCalcular(viejo);await rpc('GUARDAR',{obra_id:O,desde:'2026-10-16',hasta:'2026-10-31',confirmado:true,archivo_nombre:'NOI.xls',archivo_sha256:'a'.repeat(64),filas:[{...viejo,isr_noi_raw:rv.isr_quincenal_raw}]});
 const antes=(await db.query('select to_jsonb(s) j from control_isr_ajustes_quincenales s')).rows[0].j;
 for(const f of mig)await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
 await assert.rejects(db.exec(fs.readFileSync(path.join(dir,mig[0]),'utf8')),/cambió/);checks++; // la guardia impide aplicarla dos veces
 eq((await db.query('select to_jsonb(s) j from control_isr_ajustes_quincenales s')).rows[0].j,antes,'la migración no toca renglones guardados');
 // 1. Servidor y navegador calculan lo mismo con los tres métodos.
 const calcular=async j=>(await db.query('select platinum_internal.isr_quincenal_calcular($1) r',[JSON.stringify(j)])).rows[0].r;
 let semilla=7;const azar=(a,b)=>{semilla=(semilla*1103515245+12345)%2147483648;return Math.round((a+(b-a)*semilla/2147483648)*100)/100;};
 const comparar=async j=>{const a=sop.limpio(box.isrQCalcular(j)),b=await calcular(j);for(const k of Object.keys(a))if(typeof a[k]==='number')ok(Math.abs(a[k]-b[k])<1e-6,`${j.metodo} ${k}: ${a[k]} y ${b[k]} con ${JSON.stringify(j)}`);else eq(b[k],a[k],k);eq(Object.keys(b).sort(),Object.keys(a).sort(),'mismas claves '+j.metodo);};
 for(let i=0;i<120;i++){const criterio_limite_inferior=i%3?'NOI_SUPERIOR_ANTERIOR':'TARIFA_SAT',g=azar(i%7?1500:0,i%5?14000:220000),comun={impuesto_local:0,isr_ordinario:azar(0,2000),dias_subsidio:30.4,criterio_limite_inferior};
  await comparar({...comun,metodo:'MENSUAL',desde:i%2?'2026-11-01':'2026-12-16',hasta:i%2?'2026-11-15':'2026-12-31',gravable_acumulado:0,gravable_actual:g,isr_acumulado:0,dias_fiscales:i%4?15.21:15.2083,divisor_isr:i%4?30.416666666666668:30.4});
  await comparar({...comun,...(i%6?{metodo:'AJUSTADO'}:{}),desde:'2026-11-16',hasta:'2026-11-30',gravable_acumulado:azar(0,14000),gravable_actual:g,isr_acumulado:azar(0,2500),dias_subsidio:i%4?30.4:azar(1,30)});
  await comparar({...comun,metodo:'ANUAL',desde:'2026-12-16',hasta:'2026-12-31',gravable_acumulado:azar(20000,i%9?390000:5500000),gravable_actual:g,isr_acumulado:azar(0,60000),subsidio_acumulado:azar(0,6500)});}
 for(const limite of box.ISR_M.slice(1).map(t=>t[0])){const f=15.21/30.416666666666668;for(const x of [-.004,-.001,0,.002])await comparar({metodo:'MENSUAL',desde:'2026-12-01',hasta:'2026-12-15',gravable_acumulado:0,gravable_actual:Math.round((limite+x)*f*1e6)/1e6,impuesto_local:0,isr_acumulado:0,isr_ordinario:0,dias_subsidio:30.4,dias_fiscales:15.21,divisor_isr:30.416666666666668,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'});}
 const mens={metodo:'MENSUAL',desde:'2026-11-16',hasta:'2026-11-30',gravable_acumulado:0,gravable_actual:5000,impuesto_local:0,isr_acumulado:0,isr_ordinario:0,dias_subsidio:30.4,dias_fiscales:15.21,divisor_isr:30.4};
 await bad(calcular(mens),/Periodo/,'la segunda quincena sin ajuste sólo en diciembre');await bad(calcular({...mens,metodo:'ANUAL',subsidio_acumulado:0}),/Periodo/);await bad(calcular({...mens,metodo:'OTRO'}),/Método/);
 await bad(calcular({...mens,desde:'2026-11-01',hasta:'2026-11-15',dias_fiscales:0}),/Días/);await bad(calcular({...mens,desde:'2026-11-01',hasta:'2026-11-15',isr_acumulado:5}),/Días/);await bad(calcular({...mens,metodo:'ANUAL',desde:'2026-12-16',hasta:'2026-12-31'}),/incompletos/);
 // 2. Recorrido de una quincena: LEER → cálculo → GUARDAR → LEER.
 const Q=d=>box.isrQQuincena(d),leer=async(d,semana,extra)=>{const q=Q(d);return rpc('LEER',{obra_id:O,desde:q.desde,hasta:q.hasta,semana,...extra});};
 box.sb={rpc:async(n,{p_accion,p_datos})=>{try{return {data:await rpc(p_accion,p_datos)};}catch(e){return {error:e};}}};
 const calcularTodo=async(d,semana,op)=>{const q=Q(d),data=await leer(d,semana);return data.personal.map(p=>({p,...box.isrQElegir(p,p,data,q,op)}));};
 const guardar=async(d,semana,op,extra)=>{const xs=await calcularTodo(d,semana,op);const n=xs.filter(x=>x.nueva).map(x=>x.fuente);if(n.length)await box.isrQGuardarAutomatico(O,Q(d),n,extra);return n.length;};
 let q1=await calcularTodo('2026-11-01',101);eq(q1.length,6);ok(q1.every(x=>x.fuente.metodo==='MENSUAL'&&x.fuente.resultado.delta_isr===0),'en la primera quincena el sueldo ya trae el mismo ISR');
 eq(await guardar('2026-11-01',101),6);eq(await guardar('2026-11-01',101),0,'nada que volver a guardar');
 let filas=(await leer('2026-11-01',101)).filas;ok(filas.every(f=>f.vigente&&f.origen==='PLATAFORMA'&&f.revision===1&&f.archivo_nombre==='Cálculo automático PLATINUM'));
 // Falta en la segunda quincena, con el descuento del motor.
 const persona=(await leer('2026-11-16',102)).personal[1],falta=box.descuentoFaltasQuincenal(persona,1,0,15,0,{desde:'2026-11-16',hasta:'2026-11-30',dias:15});
 await db.query("insert into descuentos(obra_id,trabajador_id,tipo,monto,semana,ajustes_semana) values($1,$2,'FALTA',$3,'S102',$4)",[O,W(2),falta.monto,JSON.stringify({_calculo_incidencia:{modo:'AUTOMATICO',faltas:1,incapacidad_imss:0,premios:0}})]);
 let q2=await calcularTodo('2026-11-16',102);const beto=q2[1].fuente;eq(beto.gravable_actual,falta.conFaltas.bruto,'gravable con una falta');eq(beto.acumulado_origen,'GUARDADO');
 ok(beto.resultado.isr_quincenal<beto.isr_ordinario,'con falta se retiene menos');eq(q2[0].fuente.prevision_referencia,1500);eq(q2[5].fuente.prevision_referencia,null);
 eq(await guardar('2026-11-16',102),6);eq(await guardar('2026-11-16',102),0);
 // La incidencia cambia: el renglón deja de estar vigente y se recalcula solo mientras la quincena no termina.
 await db.query("update descuentos set activo=false");eq((await leer('2026-11-16',102)).filas[1].vigente,false);
 box.today=()=>'2026-11-28';eq(await guardar('2026-11-16',102),1);eq((await leer('2026-11-16',102)).filas[1].revision,2);
 await db.query("update descuentos set activo=true");box.today=()=>'2026-12-20';
 await bad(calcularTodo('2026-11-16',102),/ya terminó/,'una quincena terminada no se recalcula sola');eq(await guardar('2026-11-16',102,{recalcular:true},{reemplazar:true}),6);
 // 3. Lo importado de NOI manda; el automático no lo pisa salvo que se quite.
 const noi=(d,f)=>rpc('GUARDAR',{obra_id:O,desde:Q(d).desde,hasta:Q(d).hasta,confirmado:true,archivo_nombre:'NOI.xls',archivo_sha256:'b'.repeat(64),filas:f});
 const p5=(await leer('2026-12-01',103)).personal[4],a5=box.isrQAutomatico(p5,p5,{filas:[]},Q('2026-12-01')),f5={...a5,notas:undefined};
 await bad(noi('2026-12-01',[{...f5,isr_noi_raw:1}]),/no coincide/);await bad(noi('2026-12-01',[{...f5,sd:1}]),/SD/);await bad(noi('2026-12-01',[f5,f5]),/repetidos/);
 await noi('2026-12-01',[{...f5,id:'x',revision:99,vigente:false,isr_noi_raw:box.isrQCalcular(f5).isr_quincenal_raw}]);
 let d5=(await leer('2026-12-01',103)).filas[0];eq([d5.origen,d5.revision,d5.vigente,d5.no_trab],['NOI',1,true,5],'el renglón no puede fingir su revisión ni su origen');
 eq(await guardar('2026-12-01',103),5);await box.isrQGuardarAutomatico(O,Q('2026-12-01'),[{...a5,resultado:box.isrQCalcular(a5)}]);eq((await leer('2026-12-01',103)).filas.find(f=>f.no_trab===5).origen,'NOI');
 // 4. Diciembre: acumulados completos sólo si la plataforma tiene enero a noviembre.
 let dic=await calcularTodo('2026-12-16',104);eq(dic.map(x=>x.fuente.metodo),Array(6).fill('MENSUAL'));ok(dic[0].fuente.importar_anual,'faltan acumulados');ok(!dic[3].fuente.importar_anual&&/09\/02\/2026/.test(dic[3].fuente.motivo_sin_anual),'entró después del 1 de enero');
 ok(dic.every(x=>x.fuente.resultado.delta_isr===0),'sin ajuste anual: la retención normal es la que ya trae el sueldo');
 // Importar el anual de la persona 2 y luego marcarla sin ajuste anual.
 const p2=dic[1].p,g2=dic[1].fuente.gravable_actual,anual={trabajador_id:p2.id,no_trab:2,nombre:'BETO PRUEBA FICTICIA',sd:468.35,desde:'2026-12-16',hasta:'2026-12-31',metodo:'ANUAL',gravable_acumulado:150000,gravable_actual:g2,impuesto_local:0,isr_acumulado:9000,subsidio_acumulado:3000,isr_ordinario:dic[1].fuente.isr_ordinario,dias_subsidio:30.4,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'};
 await noi('2026-12-16',[{...anual,isr_noi_raw:box.isrQCalcular(anual).isr_quincenal_raw}]);
 dic=await calcularTodo('2026-12-16',104);eq([dic[1].fuente.metodo,dic[1].nueva,dic[1].fuente.origen],['ANUAL',false,'NOI']);
 const marcar=(n,aplica,extra={})=>rpc('ANUAL',{obra_id:O,desde:'2026-12-16',hasta:'2026-12-31',trabajador_id:W(n),aplica,confirmado:true,...extra});
 await bad(marcar(2,false,{desde:'2026-11-16',hasta:'2026-11-30'}),/diciembre/);await bad(marcar(2,'no'),/Indica/);await bad(marcar(99,false),/no es quincenal/);await bad(marcar(2,false,{confirmado:false}),/Confirma/);
 eq(await marcar(2,false),{aplica:false});dic=await calcularTodo('2026-12-16',104);eq([dic[1].fuente.metodo,dic[1].nueva,dic[1].fuente.motivo_sin_anual],['MENSUAL',true,'marcado sin ajuste anual']);
 eq(await guardar('2026-12-16',104),6);let fila2=(await leer('2026-12-16',104)).filas[1];eq([fila2.metodo,fila2.origen,fila2.noi_anual.isr_acumulado],['MENSUAL','PLATAFORMA',9000],'conserva los acumulados importados');
 await marcar(2,true);dic=await calcularTodo('2026-12-16',104);eq([dic[1].fuente.metodo,dic[1].fuente.acumulado_origen,dic[1].fuente.resultado.isr_quincenal],['ANUAL','NOI',box.isrQCalcular(anual).isr_quincenal],'al volver a «Sí» se usan sin importar otra vez');
 eq(await guardar('2026-12-16',104),1);eq((await db.query("select count(*)::int n from bitacora where accion='ISR_AJUSTE_ANUAL_OPCION'")).rows[0].n,2);
 // Acumulados propios: enero a noviembre guardados por la plataforma.
 await db.query('alter table control_isr_ajustes_quincenales drop constraint control_isr_ajustes_quincenales_check'); // para simular un ejercicio completo
 for(let m=1;m<=11;m++){const d=`2026-${String(m).padStart(2,'0')}-16`,q=Q(d);const e={gravable_acumulado:B3,gravable_actual:B3,impuesto_local:0,isr_acumulado:I3,isr_ordinario:I3,dias_subsidio:30.4,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR',desde:d,hasta:q.hasta};
  await db.query("insert into control_isr_ajustes_quincenales(obra_id,trabajador_id,desde,hasta,entradas,resultado,contexto,archivo_nombre,archivo_sha256,actor_email) values($1,$2,$3,$4,$5,$6,'{}','x',$7,'x') on conflict(obra_id,trabajador_id,desde) do update set entradas=excluded.entradas,resultado=excluded.resultado",[O,W(3),d,q.hasta,JSON.stringify(e),JSON.stringify(box.isrQCalcular({...e,desde:'2026-11-16',hasta:'2026-11-30'})),'c'.repeat(64)]);}
 await db.query("insert into control_aguinaldo_lineas values($1,'JIRE','APLICADO',9000,1900,'2026-12-18')",[W(3)]);
 let c3=(await calcularTodo('2026-12-16',104))[2].fuente;eq([c3.metodo,c3.acumulado_origen],['ANUAL','PLATAFORMA']);const mes=box.isrQCalcular({...viejo,desde:'2026-11-16',hasta:'2026-11-30'}).isr_mensual,q1d=(await leer('2026-12-01',103)).filas.find(f=>f.no_trab===3);
 eq(c3.gravable_acumulado,box.redondearCentavos(B3*2*11+9000+q1d.gravable_actual));eq(c3.isr_acumulado,box.redondearCentavos(mes*11+1900+q1d.resultado.isr_quincenal));
 // Aguinaldo: lo timbrado manda; si no coincide con lo aplicado, o hay un pago sin timbrar, se pide el Anual en vez de adivinar.
 const c3d=async()=>(await calcularTodo('2026-12-16',104))[2].fuente,pago=parte=>db.query("insert into control_aguinaldo_pagos values($1,$2,$3,$4,'EXITOSO','2026-12-18')",[W(700),O,W(3),parte]);
 await db.query("insert into control_aguinaldo_timbrados values($1,$2,$3,true,8000,1700,'2026-12-18')",[W(700),W(3),O]);c3=await c3d();ok(c3.importar_anual&&/aguinaldo del año no está timbrado completo/.test(c3.motivo_sin_anual),'lo timbrado y lo aplicado no coinciden');
 await db.query('delete from control_aguinaldo_lineas');eq((await c3d()).gravable_acumulado,box.redondearCentavos(B3*2*11+8000+q1d.gravable_actual),'sólo lo timbrado');
 await pago(1);await pago(2);ok((await c3d()).importar_anual,'pagado sin que el conciliador vea su timbrado completo');
 const resumen=e=>db.query("insert into control_aguinaldo_expedientes values($1,$2) on conflict(id) do update set resumen=excluded.resumen",[W(700),JSON.stringify({personas:[{trabajador_id:W(3),estado_timbrado:e}]})]);
 await resumen('DIFERENCIA');ok((await c3d()).importar_anual,'el timbrado no cubre las dos partes');await resumen('COINCIDE');eq((await c3d()).metodo,'ANUAL','un solo CFDI por el total de las dos partes');
 await db.query('delete from control_aguinaldo_pagos where parte=2');
 await db.query("insert into control_jornada_eventos values($1,'JIRE','APLICADO',500,'2026-08-15')",[W(3)]);ok(/horas extra/.test((await c3d()).motivo_sin_anual),'con horas extra gravadas pide el acumulado de NOI');await db.query('delete from control_jornada_eventos');
 // 5. Fotografía de la nómina.
 await guardar('2026-12-16',104);
 const modelo=async()=>{const data=await leer('2026-12-16',104);return {sem:104,filas:data.personal.map(p=>{return {w:p,fin:false,sueldo:Number(p.sal_semanal),prevision:0,incidencias:0,creditos:0,otras:0,neto:Number(p.sal_semanal),costo:9000,items:[]};}),items:[]};};
 box.rangoRetencion=()=>['2026-12-16','2026-12-31'];let m=await box.isrQAplicarModelo(await modelo(),{guardar:true});
 const foto=x=>({items:x.filas.map(f=>({trabajador_id:f.w.id,tipo:'NOMINA',sueldo_nomina:f.sueldo,prevision_social:f.prevision})),modelo:{filas:x.filas.map(f=>({...f,w:{id:f.w.id}}))}});
 const cierre=(id,snap,estado='BORRADOR')=>db.query("insert into control_cierres_nomina values($1,$2,104,'QUINCENAL',$3,$4)",[W(id),O,estado,JSON.stringify(snap)]);
 ok(m.filas.every(f=>f.isr_mensual?.fuente_id),'cada persona con su renglón guardado');eq(m.filas.map(f=>f.isr_mensual.metodo),['MENSUAL','ANUAL','ANUAL','MENSUAL','MENSUAL','MENSUAL']);eq(m.filas[1].neto,box.redondearCentavos(Number(m.filas[1].w.sal_semanal)+1500),'con previsión el neto no cambia');
 await cierre(901,foto(m));checks++;
 const mala=sop.limpio(foto(m));mala.modelo.filas[1].sueldo+=1;mala.items[1].sueldo_nomina+=1;await bad(cierre(902,mala),/inconsistente/);
 const oculta=sop.limpio(foto(m));Object.assign(oculta.modelo.filas[1],{prevision:0});Object.assign(oculta.modelo.filas[1].isr_mensual,{prevision_sin_ajuste:0,compensar_prevision:false});oculta.items[1].prevision_social=0;await bad(cierre(903,oculta),/no trae la previsión que #2 tiene/,'previsión oculta para quien prepara');
 // Persona 6 sin previsión: el neto refleja el ISR y la fotografía se acepta.
 const a6=(await leer('2026-12-16',104)).personal[5],an6={...anual,trabajador_id:a6.id,no_trab:6,nombre:'FELIX PRUEBA FICTICIA',sd:362.8,gravable_actual:m.filas[5].isr_mensual&&box.isrQAutomatico(a6,a6,{filas:[]},Q('2026-12-16')).gravable_actual,isr_ordinario:m.filas[5].isr_mensual.isr_ordinario,gravable_acumulado:110000,isr_acumulado:20000};
 await noi('2026-12-16',[{...an6,isr_noi_raw:box.isrQCalcular(an6).isr_quincenal_raw}]);eq((await db.query('select sucio from control_flujo_cierres')).rows.length,0);
 m=await box.isrQAplicarModelo(await modelo(),{guardar:true});const f6=m.filas[5];eq([f6.isr_mensual.isr_quincenal,f6.isr_mensual.saldo_favor>0,f6.isr_mensual.compensar_prevision],[0,true,false],'saldo a favor: retención cero');eq(f6.neto,box.redondearCentavos(Number(f6.w.sal_semanal)+f6.isr_mensual.isr_ordinario));
 await db.query('update control_cierres_nomina set snapshot=$1 where id=$2',[JSON.stringify(foto(m)),W(901)]);checks++;
 await db.query("insert into control_flujo_cierres values($1,false,now())",[W(901)]);await marcar(4,true);eq((await db.query('select sucio from control_flujo_cierres')).rows[0].sucio,true,'cambiar la opción pide preparar otra vez');
 // Persona 4 con «Sí» aunque entró en febrero: pide acumulados desde febrero.
 const c4=(await calcularTodo('2026-12-16',104))[3].fuente;eq([c4.metodo,c4.importar_anual],['MENSUAL',true]);await marcar(4,false);
 await db.query("update control_cierres_nomina set estado='AUTORIZADO' where id=$1",[W(901)]);await bad(marcar(4,true),/autorizado/i);await bad(noi('2026-12-16',[{...an6,isr_noi_raw:0}]),/autorizado/i);
 eq(await guardar('2026-12-01',103),0);const p1=(await leer('2026-12-01',103)).personal[0],a1=box.isrQAutomatico(p1,p1,{filas:[]},Q('2026-12-01'));await noi('2026-12-01',[{...a1,isr_noi_raw:box.isrQCalcular(a1).isr_quincenal_raw}]);checks++; // la primera quincena no toca el cierre
 // 6. Permisos y datos.
 await db.query("select set_config('t.vip','no',false)");let s=await leer('2026-12-16',104);ok(s.personal.every(p=>p.prevision_referencia===null)&&s.personal[0].prevision_reservada===true&&s.personal[5].prevision_reservada===false,'el importe de la previsión sólo lo ve quien tiene permiso');ok(!JSON.stringify(s).includes('sueldo_real'));
 await db.query("select set_config('t.escribe','no',false)");await bad(marcar(4,true),/permiso/);await bad(guardar('2026-12-16',104,{recalcular:true}),/permiso/);await db.query("select set_config('t.ve','no',false)");await bad(leer('2026-12-16',104),/permiso/);
 await db.query("select set_config('t.ve','si',false),set_config('t.escribe','si',false),set_config('t.vip','si',false)");
 await db.query("update sueldos_internos set sueldo_imss=sueldo_imss-50 where trabajador_id=$1",[W(1)]);eq((await leer('2026-12-16',104)).personal[0].prevision_descuadre,true);
 await db.query("insert into historial(trabajador_id,datos_antes,datos_despues,fecha) values($1,'{\"sd\":300}','{\"sd\":321.7}','2026-12-17 18:00Z'),($1,'{\"sd\":290}','{\"sd\":300}','2026-12-10 18:00Z')",[W(1)]);eq((await leer('2026-12-16',104)).personal[0].sd_cambio,{antes:300,despues:321.7,fecha:'2026-12-17'});

 // 6b. Casos encontrados en la revisión independiente.
 await bad(db.query("select public.control_isr_quincenal(null,$1)",[JSON.stringify({obra_id:O,desde:'2026-12-16',hasta:'2026-12-31'})]),/no reconocida/,'sin acción no pasa de los permisos');
 // Mitades de centavo: mismo importe en los dos lados, también con faltas y salarios variados.
 const MITAD=[[662.7,3],[671.8,1],[1191.8,5],[1918.5,1],[1958.8,1]];
 for(let i=0;i<260;i++){const m=i%2?MITAD[(i-1)/2]:null,sd=m?m[0]:azar(300,2200),w={id:W(1),obra_id:O,no_trab:1,periodo_pago:'QUINCENAL',sd,sdi:box.redondearCentavos(sd*1.0493),fecha_alta:'2024-01-02'},q=Q(i%2?'2026-11-16':'2026-11-01'),c={desde:q.desde,hasta:q.hasta,dias:15};w.sal_semanal=box.nominaQuincenal(w,c).neto;
  const p={...sop.persona(w)},d=m?m[1]:i%7;if(d){const x={...w};p.incidencias=[{id:'f',tipo:'FALTA',monto:box.descuentoFaltasQuincenal(x,d,0,15,0,c).monto,faltas:d}];}await comparar(sop.limpio(box.isrQAutomatico(p,p,{filas:[],primera:[]},q)));}
 // Cambio de centro con el mismo expediente: la primera quincena y los meses guardados en el centro anterior cuentan, una sola vez.
 const O2='0b000000-0000-0000-0000-000000000002',O3='0b000000-0000-0000-0000-000000000003';await db.query("insert into obras values($1,'CENTRO DOS','JIRE'),($2,'OTRO PATRON','OTRA')",[O2,O3]);
 const fijo=(o,d,g,isr,t)=>db.query("insert into control_isr_ajustes_quincenales(obra_id,trabajador_id,desde,hasta,entradas,resultado,contexto,archivo_nombre,archivo_sha256,actor_email,updated_at) values($1,$2,$3,$4,$5,$6,'{}','x',$7,'x',$8)",[o,W(1),d,Q(d).hasta,JSON.stringify({gravable_acumulado:0,gravable_actual:g,impuesto_local:0,origen:'PLATAFORMA'}),JSON.stringify({isr_quincenal:isr,isr_acumulado:0,impuesto_raw:isr,subsidio_mensual:0}),'e'.repeat(64),t]);
 await db.query('delete from control_isr_ajustes_quincenales where trabajador_id=$1',[W(1)]);
 await fijo(O2,'2026-11-01',3100,40,'2026-11-10');await fijo(O3,'2026-11-01',9999,999,'2026-11-12');await fijo(O2,'2026-10-16',5000,100,'2026-10-20');await fijo(O,'2026-10-16',6000,150,'2026-10-19');await fijo(O3,'2026-10-16',7777,777,'2026-10-21');
 await db.query("insert into descuentos(obra_id,trabajador_id,tipo,monto,semana,ajustes_semana) values($1,$2,'FALTA',222,'S8',$3),($1,$2,'FALTA',333,'S8',$4),($5,$2,'FALTA',444,'S8',$3)",[O2,W(1),JSON.stringify({_periodo_nomina:{desde:'2026-11-01',hasta:'2026-11-15'}}),JSON.stringify({_periodo_nomina:{desde:'2026-10-16',hasta:'2026-10-31'}}),O3]);
 {const l=await leer('2026-11-16',102),p=l.personal[0],f=l.primera.filter(x=>x.trabajador_id===W(1));eq(f.map(x=>[x.gravable_actual,x.incidencias_iguales]),[[3100,false]],'primera quincena del centro anterior del mismo patrón, con una falta que no traía');
  await db.query("update control_isr_ajustes_quincenales set contexto=jsonb_build_object('incidencias',(select jsonb_agg(to_jsonb(y)) from descuentos y where y.obra_id=$1 and y.ajustes_semana->'_periodo_nomina'->>'desde'='2026-11-01')) where obra_id=$1 and desde='2026-11-01'",[O2]);eq((await leer('2026-11-16',102)).primera.filter(x=>x.trabajador_id===W(1))[0].incidencias_iguales,true,'con sus mismas ausencias sigue valiendo');eq(p.incidencias_q1.map(x=>Number(x.monto)),[222]);eq((await leer('2026-12-16',104)).anual[W(1)].meses,[10]);eq((await leer('2026-12-16',104)).anual[W(1)].gravable,6000,'el mes repetido se toma una vez y del centro consultado');}
 await db.query("delete from descuentos where obra_id in($1,$2)",[O2,O3]);await db.query('delete from control_isr_ajustes_quincenales where trabajador_id=$1',[W(1)]);
 // Horas extra gravadas del mes.
 await db.query("insert into control_jornada_eventos values($1,'JIRE','APLICADO',500,'2026-11-10')",[W(4)]);{const l=await leer('2026-11-16',102);eq(l.personal.map(p=>p.jornada_mes),[false,false,false,true,false,false]);eq((await leer('2026-12-16',104)).personal[3].jornada_mes,false);}await db.query('delete from control_jornada_eventos');
 // La primera quincena que cambia pide preparar otra vez la segunda; si ya está autorizada, guarda y avisa.
 await db.query("insert into control_cierres_nomina values($1,$2,102,'QUINCENAL','BORRADOR','{}')",[W(920),O]);await db.query("insert into control_flujo_cierres values($1,false,now())",[W(920)]);
 const sucio=async()=>(await db.query('select sucio from control_flujo_cierres where cierre_id=$1',[W(920)])).rows[0].sucio,p4=(await leer('2026-11-01',101)).personal[3];await db.query("delete from control_isr_ajustes_quincenales where trabajador_id=$1 and desde='2026-11-01'",[W(4)]);
 const a4=box.isrQAutomatico(p4,p4,{filas:[]},Q('2026-11-01'));await box.isrQGuardarAutomatico(O,Q('2026-11-01'),[{...a4,resultado:box.isrQCalcular(a4)}]);eq(await sucio(),false,'el primer cálculo automático es el que ya usaba la segunda');
 const m4={...a4,gravable_actual:8000,origen:undefined},r4=box.isrQCalcular(m4).isr_quincenal_raw;eq(await noi('2026-11-01',[{...m4,isr_noi_raw:r4}]),{guardados:1});eq(await sucio(),true,'importar la primera marca la segunda');
 await db.query("update control_flujo_cierres set sucio=false where cierre_id=$1",[W(920)]);await db.query("alter table control_cierres_nomina disable trigger b_isr_quincenal_snapshot");await db.query("update control_cierres_nomina set estado='AUTORIZADO' where id=$1",[W(920)]);await db.query("alter table control_cierres_nomina enable trigger b_isr_quincenal_snapshot");
 eq(await noi('2026-11-01',[{...m4,isr_noi_raw:r4}]),{guardados:1,segunda_autorizada:true});eq(await sucio(),false,'una segunda autorizada no se toca');
 // Diciembre: el ajuste del mes que guardaba la versión anterior ya no se acepta, no manda y no entra a la fotografía.
 await db.query("update control_cierres_nomina set estado='CANCELADO' where id in($1,$2)",[W(901),W(920)]);
 const p4d=(await leer('2026-12-16',104)).personal[3],aj={...box.isrQAutomatico(p4d,p4d,{filas:[]},Q('2026-12-16')),metodo:undefined,origen:undefined,gravable_acumulado:8688.71,isr_acumulado:800};
 await bad(noi('2026-12-16',[{...aj,isr_noi_raw:box.isrQCalcular(aj).isr_quincenal_raw}]),/actualiza la página/);
 await db.query("update control_isr_ajustes_quincenales set entradas=entradas-'metodo'-'origen',contexto=platinum_internal.isr_quincenal_contexto(obra_id,trabajador_id,desde,hasta) where trabajador_id=$1 and desde='2026-12-16'",[W(4)]);
 {const antes=(await calcularTodo('2026-12-16',104))[3];eq([antes.nueva,antes.fuente.metodo],[true,'MENSUAL']);const l=(await leer('2026-12-16',104)).filas.find(f=>f.no_trab===4),snap={items:[{trabajador_id:W(4),tipo:'NOMINA',sueldo_nomina:1,prevision_social:0}],modelo:{filas:[{w:{id:W(4)},sueldo:1,prevision:0,isr_mensual:{fuente_id:l.id,revision:l.revision,delta_isr:l.resultado.delta_isr,sueldo_sin_ajuste:1,prevision_sin_ajuste:0}}]}};
  await bad(cierre(930,snap),/ajuste del mes y en diciembre/);await box.isrQGuardarAutomatico(O,Q('2026-12-16'),[antes.fuente]);eq((await leer('2026-12-16',104)).filas.find(f=>f.no_trab===4).metodo,'MENSUAL','el cálculo automático lo sustituye');}
 // Una página que no sabe de la opción no borra un Anual importado, y el Mensual de NOI cede sólo ante el anual.
 {const l0=(await leer('2026-12-16',104)),p6=l0.personal[5],m6={...box.isrQAutomatico(p6,p6,{filas:[]},Q('2026-12-16'))};m6.resultado=box.isrQCalcular(m6);await db.query("update control_isr_ajustes_quincenales set contexto=platinum_internal.isr_quincenal_contexto(obra_id,trabajador_id,desde,hasta) where trabajador_id=$1",[W(6)]);
  eq(l0.filas.find(f=>f.no_trab===6).metodo,'ANUAL');await box.isrQGuardarAutomatico(O,Q('2026-12-16'),[m6]);eq((await leer('2026-12-16',104)).filas.find(f=>f.no_trab===6).metodo,'ANUAL','sin «No», el Anual de NOI se queda');
  await marcar(6,false);await box.isrQGuardarAutomatico(O,Q('2026-12-16'),[m6]);eq((await leer('2026-12-16',104)).filas.find(f=>f.no_trab===6).metodo,'MENSUAL');await marcar(6,true);}
 // Sin cambio de ISR tampoco se pierde en silencio la previsión del control interno (cuenta sin permiso, o sueldo de ese control atrasado).
 {const l=await leer('2026-12-16',104),f=l.filas.find(x=>x.no_trab===4),w=l.personal[3],snap=ps=>({items:[{trabajador_id:W(4),tipo:'NOMINA',sueldo_nomina:Number(w.sal_semanal),prevision_social:ps}],modelo:{filas:[{w:{id:W(4)},sueldo:Number(w.sal_semanal),prevision:ps,isr_mensual:{fuente_id:f.id,revision:f.revision,delta_isr:f.resultado.delta_isr,sueldo_sin_ajuste:Number(w.sal_semanal),prevision_sin_ajuste:ps}}]}});
  eq(f.resultado.delta_isr,0);await bad(cierre(931,snap(0)),/no trae la previsión que #4 tiene/);await cierre(931,snap(1500));checks++;await db.query("insert into diferenciales(obra_id,trabajador_id,semana,monto) values($1,$2,104,1)",[O,W(4)]);await cierre(932,snap(0));checks++;}
 // 6c. Casos de la segunda revisión.
 // Marcar «No» después de preparar: la fotografía de una quincena terminada tampoco conserva el anual.
 {await marcar(2,true);const x=(await calcularTodo('2026-12-16',104))[1];eq(x.fuente.metodo,'ANUAL');const l=(await leer('2026-12-16',104)).filas.find(f=>f.no_trab===2),w=(await leer('2026-12-16',104)).personal[1],n=box.redondearCentavos(Number(w.sal_semanal)-l.resultado.delta_isr),
   snap={desde:'2026-12-16',hasta:'2026-12-31',items:[{trabajador_id:W(2),tipo:'NOMINA',sueldo_nomina:n,prevision_social:box.redondearCentavos(1500+l.resultado.delta_isr)}],modelo:{filas:[{w:{id:W(2)},sueldo:n,prevision:box.redondearCentavos(1500+l.resultado.delta_isr),isr_mensual:{fuente_id:l.id,revision:l.revision,metodo:'ANUAL',delta_isr:l.resultado.delta_isr,sueldo_sin_ajuste:Number(w.sal_semanal),prevision_sin_ajuste:1500}}]}};
  await cierre(940,snap);checks++;await marcar(2,false);await bad(db.query("update control_cierres_nomina set estado='AUTORIZADO' where id=$1",[W(940)]),/#2 está marcado sin ajuste anual/);await marcar(2,true);
  // Una corrección aprobada llega sin respaldo: vale si sus importes son los guardados, no si son otros.
  const sin=sop.limpio(snap);Object.assign(sin.modelo.filas[0].isr_mensual,{fuente_id:null,revision:null});await cierre(941,sin);checks++;
  const otra=sop.limpio(sin);otra.modelo.filas[0].isr_mensual.delta_isr+=1;await bad(cierre(942,otra),/ISR/);const nada=sop.limpio(sin);delete nada.modelo.filas[0].isr_mensual;await bad(cierre(943,nada),/ISR/);
  const vieja=sop.limpio(snap);vieja.modelo.filas[0].isr_mensual.revision+=1;await bad(cierre(944,vieja),/ISR/);
  await db.query('delete from control_cierres_nomina where id in($1,$2)',[W(940),W(941)]);}
 // Lo importado de NOI sigue valiendo si sólo cambia la previsión: se pone al día su respaldo sin tocar importes ni revisión.
 {const d='2026-11-16',l=await leer(d,102),p=l.personal[4],a={...box.isrQAutomatico(p,p,{filas:[],primera:l.primera},Q(d)),origen:undefined,gravable_acumulado:9100,isr_acumulado:1200};a.isr_noi_raw=box.isrQCalcular(a).isr_quincenal_raw;await noi(d,[a]);
  const fila=async()=>(await db.query('select to_jsonb(s) j from control_isr_ajustes_quincenales s where trabajador_id=$1 and desde=$2',[W(5),d])).rows[0].j,f1=await fila();let v=(await leer(d,102)).filas.find(f=>f.no_trab===5);eq([v.vigente,v.renovar],[true,false]);
  await db.query('update sueldos_internos set sueldo_real=sueldo_real+100 where trabajador_id=$1',[W(5)]);v=(await leer(d,102)).filas.find(f=>f.no_trab===5);eq([v.vigente,v.renovar],[true,true]);
  const xs=(await calcularTodo(d,102))[4];eq([xs.nueva,xs.fuente.origen,xs.fuente.gravable_acumulado],[true,'NOI',9100]);await guardar(d,102);const f2=await fila();eq([f2.entradas,f2.resultado,f2.revision],[f1.entradas,f1.resultado,f1.revision]);assert.notDeepEqual(f2.contexto,f1.contexto);checks++;
  eq((await calcularTodo(d,102))[4].nueva,false);await db.query('update trabajadores set sd=sd+1 where id=$1',[W(5)]);eq((await leer(d,102)).filas.find(f=>f.no_trab===5).vigente,false,'un cambio de salario sí la invalida');await db.query('update trabajadores set sd=sd-1 where id=$1',[W(5)]);
  // Reingreso posterior a la quincena.
  await db.query("update trabajadores set fecha_baja='2026-12-05',fecha_reingreso='2026-12-10' where id=$1",[W(5)]);v=(await leer(d,102)).filas.find(f=>f.no_trab===5);eq(v.vigente,true);const r5=(await leer(d,102)).personal[4];eq(r5.fecha_baja,'2026-12-05');const b=box.isrQAutomatico(r5,r5,{filas:[]},Q(d));ok(b.gravable_actual>0,'trabajó esa quincena antes de salir');
  await db.query('update trabajadores set fecha_baja=null,fecha_reingreso=null where id=$1',[W(5)]);}
 // 6d. Casos de la tercera revisión.
 // Ajustado importado: vale mientras no cambien las ausencias de la primera quincena, aunque la plataforma ya haya recalculado con él.
 {const hoy=box.today;box.today=()=>'2026-11-28';const d='2026-11-16',fila=async()=>(await leer(d,102)).filas.find(f=>f.no_trab===6),l=await leer(d,102),p=l.personal[5],a={...box.isrQAutomatico(p,p,{filas:[],primera:l.primera},Q(d)),origen:undefined,gravable_acumulado:7000,isr_acumulado:500};a.isr_noi_raw=box.isrQCalcular(a).isr_quincenal_raw;await noi(d,[a]);
  let v=await fila();eq([v.vigente,v.q1_iguales,/^[0-9a-f]{64}$/.test(v.q1_huella)],[true,true,true]);
  const f1=box.descuentoFaltasQuincenal(p,3,0,15,0,{desde:'2026-11-01',hasta:'2026-11-15',dias:15}),f2=box.descuentoFaltasQuincenal(p,1,0,15,0,{desde:'2026-11-16',hasta:'2026-11-30',dias:15}),falta=(m,n,desde)=>db.query("insert into descuentos(obra_id,trabajador_id,tipo,monto,semana,ajustes_semana) values($1,$2,'FALTA',$3,'102',$4)",[O,W(6),m,JSON.stringify({_periodo_nomina:{desde,hasta:Q(desde).hasta},_calculo_incidencia:{modo:'AUTOMATICO',faltas:n,incapacidad_imss:0,premios:0}})]);
  await falta(f2.monto,1,'2026-11-16');await guardar(d,102);v=await fila();eq([v.origen,v.fuente_tipo,v.gravable_acumulado,v.q1_iguales],['PLATAFORMA','NOI_AJUSTADO',7000,true],'una falta de la segunda conserva sus acumulados');
  await falta(f1.monto,3,'2026-11-01');eq((await fila()).q1_iguales,false);let x=(await calcularTodo(d,102))[5];eq([x.nueva,x.fuente.gravable_acumulado,x.fuente.fuente_tipo],[true,f1.conFaltas.bruto,'NOI_AJUSTADO_ANTERIOR']);ok(/impórtalo otra vez/.test(x.fuente.notas.join()));
  // Lo mismo si lo importado está intacto: deja de mandar y el servidor acepta el cálculo que lo sustituye.
  await db.query('delete from descuentos where trabajador_id=$1',[W(6)]);await noi(d,[a]);await falta(f1.monto,3,'2026-11-01');v=await fila();eq([v.origen,v.vigente,v.q1_iguales],['NOI',false,false]);await guardar(d,102);v=await fila();eq([v.origen,v.gravable_acumulado,'q1_huella' in v,v.vigente],['PLATAFORMA',f1.conFaltas.bruto,false,true]);x=(await calcularTodo(d,102))[5];eq(x.nueva,false);ok(/impórtalo otra vez/.test(x.fuente.notas.join()),'el aviso no se pierde al guardar');
  await db.query('delete from descuentos where trabajador_id=$1',[W(6)]);box.today=hoy;}
 // Mismo ISR calculado por la plataforma y otro dato ajeno (previsión, reingreso posterior): se pone al día sin subir la revisión; otro sueldo sí la sube.
 {const d='2026-11-16',fila=async()=>(await db.query('select to_jsonb(s) j from control_isr_ajustes_quincenales s where trabajador_id=$1 and desde=$2',[W(3),d])).rows[0].j,otra=()=>guardar(d,102,{recalcular:true});await db.query('delete from control_isr_ajustes_quincenales where trabajador_id=$1 and desde=$2',[W(3),d]);await otra();const a=await fila();eq(a.entradas.origen,'PLATAFORMA');
  await db.query('update sueldos_internos set sueldo_real=sueldo_real+50 where trabajador_id=$1',[W(3)]);await otra();let b=await fila();eq([b.revision,b.resultado],[a.revision,a.resultado]);assert.notDeepEqual(b.contexto,a.contexto);checks++;
  await db.query("update trabajadores set fecha_baja='2026-12-05',fecha_reingreso='2026-12-10' where id=$1",[W(3)]);await otra();b=await fila();eq([b.revision,b.contexto.reingreso],[a.revision,'2026-12-10']);await db.query('update trabajadores set fecha_baja=null,fecha_reingreso=null,sd=sd+20 where id=$1',[W(3)]);await otra();eq((await fila()).revision,a.revision+1);
  await db.query('update trabajadores set sd=sd-20 where id=$1',[W(3)]);await otra();}
 // Una fotografía con otra revisión no entra. Cancelar nunca depende del ISR.
 {const l=(await leer('2026-12-16',104)),x=l.filas.find(f=>f.no_trab===2),w=l.personal[1],D=x.resultado.delta_isr,n=box.redondearCentavos(Number(w.sal_semanal)-D),ps=box.redondearCentavos(1500+D),snap=(m={})=>({desde:'2026-12-16',hasta:'2026-12-31',items:[{trabajador_id:W(2),tipo:'NOMINA',sueldo_nomina:n,prevision_social:ps}],modelo:{filas:[{w:{id:W(2)},sueldo:n,prevision:ps,isr_mensual:{fuente_id:x.id,revision:x.revision,metodo:'ANUAL',isr_quincenal:x.resultado.isr_quincenal,isr_ordinario:x.resultado.isr_ordinario,delta_isr:D,sueldo_sin_ajuste:Number(w.sal_semanal),prevision_sin_ajuste:1500,...m}}]}});
  await bad(cierre(961,snap({revision:x.revision+3})),/ISR/);await bad(cierre(961,snap({fuente_id:W(5)})),/ISR/);await cierre(960,snap());checks++;
  await marcar(2,false);await bad(db.query("update control_cierres_nomina set estado='AUTORIZADO' where id=$1",[W(960)]),/marcado sin ajuste anual/);await db.query("update control_cierres_nomina set estado='CANCELADO' where id=$1",[W(960)]);checks++;await marcar(2,true);await db.query('delete from control_cierres_nomina where id=$1',[W(960)]);}
 // Cierres «TODOS»: la semana que paga la quincena sí se protege; la anterior, que sólo la comparte en el calendario, no.
 {await db.exec("create or replace function platinum_internal.periodo_fechas(o uuid,s int,per text) returns jsonb language sql immutable as $$select case when s in(39,40) then '{\"desde\":\"2026-11-16\",\"hasta\":\"2026-11-30\"}' else '{\"desde\":null,\"hasta\":null}' end::jsonb$$");
  await db.query("alter table control_cierres_nomina disable trigger b_isr_quincenal_snapshot");
  const todos=(id,sem,snap,estado)=>db.query("insert into control_cierres_nomina values($1,$2,$3,'TODOS',$4,$5)",[W(id),O,sem,estado,JSON.stringify(snap)]);
  await todos(950,39,{desde:'2026-11-18',hasta:'2026-11-24',items:[{trabajador_id:W(77),tipo:'NOMINA'}]},'AUTORIZADO');
  const l=await leer('2026-11-16',102),p=l.personal[3],a={...box.isrQAutomatico(p,p,{filas:[],primera:l.primera},Q('2026-11-16')),origen:undefined};a.isr_noi_raw=box.isrQCalcular(a).isr_quincenal_raw;eq((await noi('2026-11-16',[a])).guardados,1,'la semana anterior autorizada no estorba');
  await todos(951,40,{desde:'2026-11-25',hasta:'2026-12-01',items:[]},'AUTORIZADO');await bad(noi('2026-11-16',[a]),/autorizado/i);await db.query('delete from control_cierres_nomina where id=$1',[W(951)]);
  await db.query("update control_cierres_nomina set snapshot=$2 where id=$1",[W(950),JSON.stringify({desde:'2026-11-18',hasta:'2026-11-24',items:[{trabajador_id:W(4)}]})]);await bad(noi('2026-11-16',[a]),/autorizado/i,'si ya trae a la persona también cuenta');await db.query('delete from control_cierres_nomina where id=$1',[W(950)]);
  await db.query("alter table control_cierres_nomina enable trigger b_isr_quincenal_snapshot");}
 // 7. Tarifas.
 await bad(db.query("select platinum_internal.valor_fiscal_validar('ISR_ANUAL',public.valor_fiscal('ISR_MENSUAL','2026-05-01'))"),/tarifa mensual/);await bad(db.query("select platinum_internal.valor_fiscal_validar('ISR_MENSUAL',public.valor_fiscal('ISR_ANUAL','2026-05-01'))"),/tarifa anual/);
 await bad(db.query("select public.valor_fiscal('ISR_ANUAL','2027-12-16')"),/Tarifa anual de ISR/);
 const roles=(await db.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='platinum_internal' and p.proname like 'isr_quincenal%' and p.proname<>'isr_quincenal_contexto' and has_function_privilege('authenticated',p.oid,'execute')")).rows[0].n;eq(roles,0,'funciones internas sin acceso directo');
 eq((await db.query("select has_table_privilege('authenticated','platinum_internal.isr_anual_opciones','select') v")).rows[0].v,false);
 console.log('PASS ISR quincenal automático (PostgreSQL): '+checks+' comprobaciones; tres métodos iguales en servidor y navegador, guardado, NOI, ajuste anual por trabajador, fotografía y permisos.');
})().catch(e=>{console.error(e);process.exitCode=1;});
