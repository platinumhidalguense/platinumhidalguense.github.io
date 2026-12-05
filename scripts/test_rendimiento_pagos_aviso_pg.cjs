// M1 · Revisión de pagos del sábado: AVISO/PROPUESTA/FINIQUITOS sin 42501, mismo alcance, cron igual (PGlite local).
// pagos_rpc, pagos_fecha_corte y pagos_finiquitos son copias exactas de producción (md5 de prosrc); pagos_revision,
// pagos_permiso y pagos_confirmar son dobles mínimos con la MISMA cadena de llamadas y privilegios.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const S=require('./soporte_rendimiento_pg.cjs');
const mig=S.migracion('pagos_aviso'),fix=S.privado('pagos_sabado_20261205.json'),rev=S.privado('reversiones/20261205140000_rendimiento_pagos_aviso_reversion.sql');
S.requerir('pagos aviso',[mig,fix,rev,S.privado('aguinaldo_contexto_20261205/esquema_y_dependencias.sql')]);
const P=JSON.parse(fs.readFileSync(fix,'utf8'));
const MD5={pagos_rpc:'04abcbe557dbc8a7abd0945e3bb75d87',pagos_fecha_corte:'e323639dd442ee3e5df48766e850d0fe',pagos_finiquitos:'4bde305f1ffdd1200f1f2d0a83a755a0'};
const O1='20000000-0000-4000-8000-000000000001',O2='20000000-0000-4000-8000-000000000002',W='30000000-0000-4000-8000-000000000001';
const {USUARIOS:U}=S;let n=0;const ok=(c,m)=>{assert(c,m);n++;};
(async()=>{
 for(const [k,v] of Object.entries(MD5))ok(crypto.createHash('md5').update(P[k]).digest('hex')===v,'Copia exacta de producción: '+k);
 const db=await S.crearBase();
 try{
  await db.exec(`create table public.control_revision_pagos(obra_id uuid,semana int,revisado_en timestamptz);
   create table public.cheques(id uuid primary key,obra_id uuid,trabajador_id uuid,no_trab int,nombre text,contratista text,importe numeric,estatus text,num_cheque text,consecutivo text,semana text,tipo_pago text,eliminado boolean);
   create table public.pagos(id uuid primary key default gen_random_uuid(),obra_id uuid,trabajador_id uuid,semana text);
   create table public.control_banco_resoluciones(id uuid primary key default gen_random_uuid(),archivo_id uuid,cheque_id uuid,updated_at timestamptz);
   create table public.control_finiquitos_transferencia(id uuid primary key default gen_random_uuid(),obra_id uuid,trabajador_id uuid,semana int,estado text,pago_id uuid,actualizado_en timestamptz);
   create function platinum_internal.pagos_ahora() returns timestamptz language sql stable set search_path='' as $$select '2026-12-05T13:00:00-06:00'::timestamptz$$;
   create function platinum_internal.pagos_permiso(o uuid,escritura boolean default false) returns void language plpgsql stable set search_path='' as $$begin if not coalesce(public.app_ve_obra(o),false) then raise exception 'Sin acceso al centro' using errcode='42501';end if;end$$;
   create function platinum_internal.pagos_es_pendiente(estado text) returns boolean language sql immutable set search_path='' as $$select estado not in('PAGO_CHEQUE_REGISTRADO','TRANSFERENCIA_REGISTRADA')$$;
   create function platinum_internal.pagos_revision(o uuid,sem integer) returns jsonb language plpgsql stable set search_path='' as $$begin perform platinum_internal.pagos_permiso(o);
    return jsonb_build_object('semana',sem,'fecha_revision',platinum_internal.pagos_fecha_corte(o,sem),'habilitado',platinum_internal.pagos_ahora()>=platinum_internal.pagos_fecha_corte(o,sem),'filas','[{"numero":1,"estado":"ELEGIBLE_CONFIRMACION"}]'::jsonb,'retiros','[]'::jsonb);end$$;
   create function platinum_internal.pagos_confirmar(a text,j jsonb) returns jsonb language sql security definer set search_path='' as $$select '{}'::jsonb$$;
   create function public.control_es_admin_cierre() returns boolean language sql stable security definer set search_path='' as $$select false$$;
   create function public.app_puede_escribir() returns boolean language sql stable security definer set search_path='' as $$select true$$;
   create function public.app_rol() returns text language sql stable security definer set search_path='' as $$select 'CONTADOR'::text$$;
   create function public.control_puede_eliminar_cheques() returns boolean language sql stable security definer set search_path='' as $$select false$$;
   create table public.control_permisos_cheques(user_id uuid,puede_conciliar_transferencia boolean);`);
  for(const [k,firma] of [['pagos_fecha_corte','(o uuid, sem integer) returns timestamptz language sql stable'],['pagos_finiquitos','(o uuid, sem integer) returns jsonb language plpgsql stable'],['pagos_rpc','(a text, j jsonb) returns jsonb language plpgsql']])
   await db.exec(`create function platinum_internal.${k}${firma} set search_path to '' as $f$${P[k]}$f$`);
  await db.exec(`create function public.control_pagos_sabado(p_accion text,p_datos jsonb) returns jsonb language sql set search_path='' as $$select platinum_internal.pagos_rpc(p_accion,p_datos)$$;
   revoke all on all functions in schema platinum_internal from public,anon,authenticated;
   grant execute on function platinum_internal.pagos_rpc(text,jsonb),platinum_internal.pagos_ahora(),platinum_internal.pagos_permiso(uuid,boolean),platinum_internal.pagos_fecha_corte(uuid,integer),
    platinum_internal.pagos_revision(uuid,integer),platinum_internal.pagos_finiquitos(uuid,integer),platinum_internal.pagos_es_pendiente(text),platinum_internal.pagos_confirmar(text,jsonb) to authenticated;
   grant select on public.control_revision_pagos,public.cheques,public.pagos,public.control_banco_resoluciones,public.control_finiquitos_transferencia,public.control_permisos_cheques to authenticated;`);
  await db.query(`insert into public.obras(id,nombre,activa,orden,fecha_inicio,empresa_codigo) values($1,'CENTRO 1',true,1,'2026-03-30','PLATINUM'),($2,'CENTRO 2',true,2,'2026-03-30','PLATINUM')`,[O1,O2]);
  await db.query(`insert into public.trabajadores(id,obra_id,no_trab,estatus,periodo_pago) values($1,$2,1,'BAJA','SEMANAL')`,[W,O1]);
  await db.query(`insert into public.cheques values(gen_random_uuid(),$1,$2,1,'PERSONA','C1',1500,'PENDIENTE',null,null,'36','FINIQUITO',false)`,[O1,W]);
  await S.usuarios(db,O2);
  for(const md5 of Object.entries(MD5))ok((await db.query(`select md5(prosrc) m from pg_proc where proname=$1`,[md5[0]])).rows[0].m===md5[1],'Texto local = producción: '+md5[0]);
  const llamar=async(u,a,j)=>{await S.como(db,u);try{return {ok:(await db.query(`select public.control_pagos_sabado($1,$2::jsonb) r`,[a,JSON.stringify(j)])).rows[0].r};}catch(e){return {err:e.code+' '+e.message};}finally{await db.exec('reset role');}};
  const corteCron=async()=>{await S.como(db,'');await db.exec('reset role');return (await db.query(`select platinum_internal.pagos_fecha_corte($1,36)::text c`,[O1])).rows[0].c;};
  const huellaFiniquitos=async filas=>(await db.query(`select platinum_internal.huella($1::jsonb) h`,[JSON.stringify(filas)])).rows[0].h;
  // ANTES: las tres consultas de lectura fallan por privilegios.
  ok(/^42501 .*periodo_semana_de_fecha/.test((await llamar(U.contador,'AVISO',{obra_id:O1})).err),'AVISO falla antes (periodo_semana_de_fecha)');
  ok(/^42501 .*periodo_fechas/.test((await llamar(U.contador,'PROPUESTA',{obra_id:O1,semana:36})).err),'PROPUESTA falla antes (periodo_fechas)');
  ok(/^42501 .*huella/.test((await llamar(U.contador,'FINIQUITOS',{obra_id:O1,semana:36})).err),'FINIQUITOS falla antes (huella)');
  const fueraAntes=(await llamar(U.restringido,'AVISO',{obra_id:O1})).err;ok(/^42501 Sin acceso/.test(fueraAntes),'Fuera de alcance: rechazo de permiso');
  const c0=await corteCron();
  // Migración dos veces (idempotente).
  await db.exec('reset role');await db.exec(fs.readFileSync(mig,'utf8'));await db.exec(fs.readFileSync(mig,'utf8'));n++;
  const a=(await llamar(U.contador,'AVISO',{obra_id:O1})).ok;ok(a&&a.semana===36&&a.fecha_revision==='2026-12-05T18:00:00+00:00'&&a.habilitado===true,'AVISO responde semana 36 y corte del sábado 12:00 CDMX');
  const p=(await llamar(U.contador,'PROPUESTA',{obra_id:O1,semana:36})).ok;ok(p&&p.total===1&&p.fecha_revision,'PROPUESTA responde');
  const f=(await llamar(U.contador,'FINIQUITOS',{obra_id:O1,semana:36})).ok;ok(f&&f.total===1,'FINIQUITOS responde');
  await db.exec('reset role');ok(f.huella===await huellaFiniquitos(f.filas),'Huella de finiquitos idéntica a platinum_internal.huella');
  ok((await llamar(U.restringido,'AVISO',{obra_id:O1})).err===fueraAntes,'Mismo rechazo fuera de alcance');
  ok((await llamar(U.restringido,'AVISO',{obra_id:O2})).ok?.semana===36,'Centro permitido del usuario restringido');
  ok(await corteCron()===c0,'Cron sin sesión: misma fecha de corte');
  await S.como(db,U.restringido);
  await assert.rejects(db.query(`select platinum_internal.periodo_semana_de_fecha($1,'2026-12-05')`,[O1]),/permission denied/);n++;
  await assert.rejects(db.query(`select platinum_internal.huella('{}')`),/permission denied/);n++;
  ok((await db.query(`select platinum_internal.pagos_semana_de_fecha($1,'2026-12-05') s,platinum_internal.pagos_periodo_desde($1,36) d`,[O1])).rows[0].s===null,'Ayudantes no revelan centros ajenos');
  await db.exec('reset role');
  // Reversión.
  await db.exec(fs.readFileSync(rev,'utf8'));
  for(const md5 of Object.entries(MD5))ok((await db.query(`select md5(prosrc) m from pg_proc where proname=$1`,[md5[0]])).rows[0].m===md5[1],'Reversión restaura '+md5[0]);
  ok(/periodo_semana_de_fecha/.test((await llamar(U.contador,'AVISO',{obra_id:O1})).err),'Tras revertir vuelve el fallo original');
  console.log(`PASS ${n} comprobaciones: AVISO/PROPUESTA/FINIQUITOS 42501 antes y OK después, mismo alcance, cron igual, sin EXECUTE sobre calendario/huella, idempotente y reversible.`);
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
