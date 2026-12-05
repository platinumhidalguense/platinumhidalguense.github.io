// M2 · RLS de lectura evaluada una vez (PGlite local, datos ficticios): mismas filas visibles (conteo y md5 de ids) para
// VIP, contador, restringido a un centro, solo contratos, inactivo y sin sesión, en 6 tablas (incluye obra_id NULL y
// centros inexistentes), políticas de escritura intactas, plan con InitPlan y medición de la lectura del respaldo.
const fs=require('node:fs'),assert=require('node:assert/strict');
const S=require('./soporte_rendimiento_pg.cjs');
const mig=S.migracion('rls_lectura'),rev=S.privado('reversiones/20261205140100_rendimiento_rls_lectura_reversion.sql');
S.requerir('rls lectura',[mig,rev]);
const OB=i=>'20000000-0000-4000-8000-0000000000'+String(10+i);
const TABLAS={historial:['p_historial_sel','(app_es_vip() OR (app_registrado() AND app_ve_obra(obra_id)))',50000,'id bigserial primary key,trabajador_id uuid,obra_id uuid,accion text,datos_antes jsonb,datos_despues jsonb'],
 auditoria_calculos_nomina:['p_audnom_sel','app_ve_obra(obra_id)',33700,'id uuid primary key default gen_random_uuid(),obra_id uuid,trabajador_id uuid,monto_modelo numeric,entradas jsonb'],
 control_bitacora:['control_bitacora_select','(select app_ve_obra(control_bitacora.obra_id))',14600,'id uuid primary key default gen_random_uuid(),obra_id uuid,accion text,detalle jsonb'],
 control_obligaciones_pago:['control_obligaciones_pago_scope','(select app_ve_obra(control_obligaciones_pago.obra_id))',2800,'id uuid primary key default gen_random_uuid(),obra_id uuid,tipo text,monto numeric'],
 control_pago_aplicaciones:['control_pago_aplicaciones_scope','(select app_ve_obra(control_pago_aplicaciones.obra_id))',2200,'id uuid primary key default gen_random_uuid(),obra_id uuid,obligacion_id uuid,monto numeric'],
 control_evidencias_pago:['control_evidencias_pago_scope','(select app_ve_obra(control_evidencias_pago.obra_id))',2200,'id uuid primary key default gen_random_uuid(),obra_id uuid,pago_id uuid,detalle jsonb']};
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
(async()=>{
 const db=new (S.PGlite())();
 try{
  await db.exec(`create role anon;create role authenticated;create schema auth;
   create function auth.uid() returns uuid language sql stable as $$select nullif(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub','')::uuid$$;
   create table public.app_usuarios(user_id uuid primary key,activo boolean,rol text,full_access boolean,puede_escribir boolean,solo_contratos boolean default false,empresas_permitidas text[],obras_permitidas uuid[] default '{}');
   create table public.obras(id uuid primary key,nombre text,empresa_codigo text,fecha_inicio date,activa boolean,orden int);
   grant usage on schema auth to authenticated;grant select on public.obras,public.app_usuarios to authenticated;
   alter table public.obras enable row level security;`);
  await db.exec(S.ALCANCE);
  await db.exec(`create policy p_obras_sel on public.obras for select to authenticated using(app_ve_obra(id));`);
  for(let i=0;i<8;i++)await db.query(`insert into public.obras(id,nombre,empresa_codigo) values($1,$2,$3)`,[OB(i),'C'+i,i>=6?'JIRE':'PLATINUM']);
  await S.usuarios(db,OB(1));
  for(const [t,[pol,expr,filas,cols]] of Object.entries(TABLAS)){
   await db.exec(`create table public.${t}(${cols});alter table public.${t} enable row level security;grant select,insert on public.${t} to authenticated;
    create policy ${pol} on public.${t} for select to authenticated using(${expr});
    create policy ${t}_ins on public.${t} for insert to authenticated with check(app_ve_obra(obra_id));
    create index ${t}_obra on public.${t}(obra_id);`);
   // 70% centro grande, resto repartido, 0.2% sin centro y 0.1% con un centro inexistente.
   await db.query(`insert into public.${t}(obra_id) select case when g%500=0 then null when g%1000=1 then '20000000-0000-4000-8000-000000000099'::uuid
    else ('20000000-0000-4000-8000-0000000000'||(10+case when g%10<7 then 0 else g%8 end))::uuid end from generate_series(1,$1) g`,[filas]);
  }
  await db.exec('analyze');
  const visibles=async()=>{const r={};for(const [k,u] of Object.entries(S.USUARIOS)){await S.como(db,u===null?'':u);r[k]={};
   for(const t of Object.keys(TABLAS))r[k][t]=(await db.query(`select count(*)::int n,md5(coalesce(string_agg(id::text,',' order by id),'')) h from public.${t}`)).rows[0];}
   await db.exec('reset role');return r;};
  const escrituras=async()=>JSON.stringify((await db.query(`select tablename,policyname,cmd,qual,with_check from pg_policies where schemaname='public' and cmd<>'SELECT' order by 1,2`)).rows);
  const obras=[0,1,2,3,4,5].map(OB);
  const respaldo=async(t,paginas=20)=>{await S.como(db,S.USUARIOS.contador);await db.exec('set plan_cache_mode=force_generic_plan');let total=0;
   for(let p=0;p<paginas;p++){const a=performance.now();await db.query(`select coalesce(json_agg(x),'[]') from (select * from public.${t} where obra_id=any($1) order by id limit 250 offset $2) x`,[obras,p*250]);total+=performance.now()-a;}
   await db.exec('reset plan_cache_mode');await db.exec('reset role');return Math.round(total);};
  const antes=await visibles(),escAntes=await escrituras(),tAntes={};for(const t of Object.keys(TABLAS))tAntes[t]=await respaldo(t,t==='historial'||t==='auditoria_calculos_nomina'||t==='control_bitacora'?20:8);
  console.log('  visibles antes:',JSON.stringify(Object.fromEntries(Object.entries(antes).map(([k,v])=>[k,Object.values(v).map(x=>x.n).join('/')]))));
  ok(antes.vip.historial.n===50000&&antes.contador.auditoria_calculos_nomina.n<33700&&antes.restringido.control_bitacora.n>0&&antes.contratos.auditoria_calculos_nomina.n===0&&antes.sin_sesion.historial.n===0,'Escenario con alcances distintos');
  await db.exec(fs.readFileSync(mig,'utf8'));await db.exec(fs.readFileSync(mig,'utf8'));n++;
  const despues=await visibles();
  for(const k of Object.keys(antes))for(const t of Object.keys(TABLAS))ok(JSON.stringify(despues[k][t])===JSON.stringify(antes[k][t]),`Mismas filas visibles: ${k} / ${t}`);
  ok(await escrituras()===escAntes,'Políticas de escritura intactas');
  const tDesp={};for(const t of Object.keys(TABLAS))tDesp[t]=await respaldo(t,t==='historial'||t==='auditoria_calculos_nomina'||t==='control_bitacora'?20:8);
  await S.como(db,S.USUARIOS.contador);
  const plan=(await db.exec(`explain (generic_plan) select * from public.auditoria_calculos_nomina where obra_id=any($1) order by id limit $2 offset $3`)).at(-1).rows.map(r=>r['QUERY PLAN']).join('\n');
  ok(/InitPlan/.test(plan)&&!/Filter:.*app_ve_obra\(obra_id\)/.test(plan),'Plan genérico con InitPlan, sin app_ve_obra por fila');
  await db.exec('reset role');
  for(const t of Object.keys(TABLAS))console.log(`  ${t}: respaldo ${tAntes[t]} ms -> ${tDesp[t]} ms`);
  await db.exec(fs.readFileSync(rev,'utf8'));
  ok(JSON.stringify(await visibles())===JSON.stringify(antes),'Reversión: mismas filas');
  ok(!(await db.query(`select count(*)::int n from pg_policies where schemaname='public' and qual like '%ARRAY%' and tablename<>'obras'`)).rows[0].n,'Reversión restaura las políticas');
  console.log(`PASS ${n} comprobaciones: mismas filas (conteo y md5) para 6 alcances en 6 tablas, escrituras intactas, InitPlan, idempotente y reversible.`);
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
