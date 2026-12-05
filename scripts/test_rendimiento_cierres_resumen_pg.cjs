// M6 · public.control_cierres_resumen (PGlite local, datos ficticios): mismas filas que el select directo para 6 alcances,
// columnas = control_cierres_nomina sin snapshot, resumen alineado por renglón, filtro por cierre y medición contra
// select=* y contra una versión que lee la fotografía varias veces. 36 cierres de ~1.6 MB en un centro.
const fs=require('node:fs'),assert=require('node:assert/strict');
const S=require('./soporte_rendimiento_pg.cjs');
const mig=S.migracion('cierres_resumen');
S.requerir('cierres resumen',[mig]);
const O1='20000000-0000-4000-8000-000000000001',O2='20000000-0000-4000-8000-000000000002';
const CIERRES=Number(process.env.CIERRES||36),ITEMS=Number(process.env.ITEMS||3600);
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
(async()=>{
 const db=new (S.PGlite())();
 try{
  await db.exec(`create role anon;create role authenticated;create schema auth;
   create function auth.uid() returns uuid language sql stable as $$select nullif(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub','')::uuid$$;
   create table public.app_usuarios(user_id uuid primary key,activo boolean,rol text,full_access boolean,puede_escribir boolean,solo_contratos boolean default false,empresas_permitidas text[],obras_permitidas uuid[] default '{}');
   create table public.obras(id uuid primary key,nombre text,empresa_codigo text);
   grant usage on schema auth to authenticated;grant select on public.obras,public.app_usuarios to authenticated;`);
  await db.exec(S.ALCANCE);
  await db.exec(`alter table public.obras enable row level security;create policy p_obras_sel on public.obras for select to authenticated using(app_ve_obra(id));
   create table public.control_cierres_nomina(id uuid primary key, obra_id uuid, semana integer, periodo text, estado text, total_nomina numeric(14,2), total_prevision numeric(14,2), total_retenciones numeric(14,2), total_finiquitos numeric(14,2), total_neto numeric(14,2), total_trabajadores integer, formula_version text, snapshot jsonb, snapshot_sha256 text, archivo_noi text, archivo_noi_sha256 text, observaciones text, creado_por uuid, creado_por_email text, revisado_por uuid, revisado_por_email text, revisado_en timestamp with time zone, autorizado_por uuid, autorizado_por_email text, autorizado_en timestamp with time zone, timbrado_por uuid, timbrado_por_email text, timbrado_en timestamp with time zone, pagado_por uuid, pagado_por_email text, pagado_en timestamp with time zone, bloqueado_en timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone);
   create index control_cierres_obra_estado_idx on public.control_cierres_nomina(obra_id,estado,semana desc);
   alter table public.control_cierres_nomina enable row level security;grant select on public.control_cierres_nomina to authenticated;
   create policy control_cierres_nomina_select on public.control_cierres_nomina for select to authenticated using((obra_id = ANY (ARRAY( SELECT o.id FROM obras o WHERE app_ve_obra(o.id)))));
   create function public.uu(t text) returns uuid language sql immutable as $$select md5(t)::uuid$$;`);
  await db.query(`insert into public.obras values($1,'CENTRO 1','PLATINUM'),($2,'CENTRO 2','PLATINUM')`,[O1,O2]);
  await S.usuarios(db,O2);
  await db.query(`insert into public.control_cierres_nomina(id,obra_id,semana,periodo,estado,total_nomina,total_neto,total_trabajadores,formula_version,snapshot,snapshot_sha256,creado_por_email,revisado_en,created_at,updated_at)
   select uu('c'||s||o),o,s,'SEMANAL',case when s%3=0 then 'PAGADO' else 'AUTORIZADO' end,123456.78,120000.5,$3,'v3',
    jsonb_build_object('desde',(date '2026-03-30'+(s-1)*7)::text,'hasta',(date '2026-03-30'+(s-1)*7+6)::text,'semana',s,'periodo','SEMANAL','obra','CENTRO','obra_id',o,'empresa_codigo','PLATINUM',
     'total_nomina',123456.78,'formula_version','v3','trazabilidad',jsonb_build_object('fuente',md5(s::text)),'contexto_historico',jsonb_build_object('nota',repeat(md5(s::text),4)),
     'items',(select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('trabajador_id',uu('t'||g),'numero',case when g%97=0 then null else g end,'nombre','PERSONA '||md5(g||'-'||s),'tipo','NOMINA','monto',1500+g%900,
       'sueldo_nomina',1800+g%700,'retenciones',g%150,'prevision_social',g%300,'metodo_pago',case when g%2=0 then 'TRANSFERENCIA' else 'CHEQUE' end,
       'jornada_bruto',g%50,'jornada_exento',0,'jornada_gravado',g%50,'jornada_isr',0,'jornada_neto',g%50,'jornada_eventos',jsonb_build_array(md5(g||'a'||s),md5(g||'b'||s)))) order by g) from generate_series(1,$4) g)),
    md5(s::text),'admin@x',now(),now(),now()
   from generate_series(1,$1) s, unnest($2::uuid[]) o where o=$5 or s<=3`,[CIERRES,[O1,O2],ITEMS,ITEMS,O1]);
  await db.exec('analyze');
  const tam=(await db.query(`select round(avg(octet_length(snapshot::text))/1048576.0,2)::text mb,round(avg(pg_column_size(snapshot))/1024.0)::text kb_disco,count(*)::int n from public.control_cierres_nomina where obra_id=$1`,[O1])).rows[0];
  console.log(`  ${tam.n} cierres en el centro, fotografía ${tam.mb} MB JSON (${tam.kb_disco} KB comprimida)`);
  await db.exec(fs.readFileSync(mig,'utf8'));await db.exec(fs.readFileSync(mig,'utf8'));n++;
  // Versión ingenua (referencia): lee la fotografía en cada expresión.
  await db.exec(`create function public.resumen_ingenuo(p_obra uuid) returns setof jsonb language sql stable set search_path='' as $$
   select (to_jsonb(c)-'snapshot')||jsonb_build_object('resumen',jsonb_build_object('desde',c.snapshot->'desde','hasta',c.snapshot->'hasta','semana',c.snapshot->'semana','periodo',c.snapshot->'periodo',
    'trabajadores',(select jsonb_agg(i->'trabajador_id' order by o) from jsonb_array_elements(c.snapshot->'items') with ordinality e(i,o)),
    'numeros',(select jsonb_agg(i->'numero' order by o) from jsonb_array_elements(c.snapshot->'items') with ordinality e(i,o))))
   from public.control_cierres_nomina c where c.obra_id=p_obra order by c.id $$;grant execute on function public.resumen_ingenuo(uuid) to authenticated;`);
  const def=(await db.query(`select p.prosecdef,p.provolatile,p.proconfig::text cfg,has_function_privilege('authenticated',p.oid,'EXECUTE') auth,has_function_privilege('anon',p.oid,'EXECUTE') anon from pg_proc p where proname='control_cierres_resumen'`)).rows[0];
  ok(!def.prosecdef&&def.provolatile==='s'&&/search_path=\\"\\"/.test(def.cfg)&&def.auth&&!def.anon,'INVOKER, STABLE, search_path vacío, EXECUTE sólo authenticated');
  // Mismas filas y columnas que el select directo, para los 6 alcances y ambos centros.
  for(const [k,u] of Object.entries(S.USUARIOS)){await S.como(db,u===null?'':u);
   for(const o of [O1,O2]){
    const rpc=(await db.query(`select x from public.control_cierres_resumen($1) x`,[o])).rows.map(r=>r.x);
    const dir=(await db.query(`select to_jsonb(c)-'snapshot' j,c.snapshot->'items' it,c.snapshot s from public.control_cierres_nomina c where obra_id=$1 order by id`,[o])).rows;
    ok(rpc.length===dir.length,`${k}: mismas filas en ${o===O1?'centro 1':'centro 2'} (${dir.length})`);
    for(let i=0;i<dir.length;i++){const {resumen,...resto}=rpc[i];
     assert.deepEqual(resto,dir[i].j,'columnas sin snapshot');
     assert.deepEqual(resumen,{desde:dir[i].s.desde,hasta:dir[i].s.hasta,semana:dir[i].s.semana,periodo:dir[i].s.periodo,trabajadores:dir[i].it.map(x=>x.trabajador_id),numeros:dir[i].it.map(x=>x.numero??null)},'resumen alineado');}
    if(dir.length)n++;
   }}
  await S.como(db,S.USUARIOS.contador);
  const uno=(await db.query(`select x from public.control_cierres_resumen($1,$2) x`,[O1,'00000000-0000-0000-0000-000000000000'])).rows.length;
  const id1=(await db.query(`select id from public.control_cierres_nomina where obra_id=$1 order by id limit 1`,[O1])).rows[0].id;
  ok(uno===0&&(await db.query(`select x from public.control_cierres_resumen($1,$2) x`,[O1,id1])).rows.length===1&&(await db.query(`select x from public.control_cierres_resumen($1,$2) x`,[O2,id1])).rows.length===0,'Filtro por cierre dentro del centro');
  const medir=async sql=>{const v=[];let b=0;for(let r=0;r<3;r++){const a=performance.now();const t=(await db.query(sql,[O1])).rows[0].t;v.push(performance.now()-a);b=t.length;}v.sort((x,y)=>x-y);return {ms:Math.round(v[1]),mb:(b/1048576).toFixed(2)};};
  const todo=await medir(`select coalesce(json_agg(c order by c.id),'[]')::text t from public.control_cierres_nomina c where c.obra_id=$1`);
  const res=await medir(`select coalesce(jsonb_agg(x),'[]')::text t from public.control_cierres_resumen($1) x`);
  const ing=await medir(`select coalesce(jsonb_agg(x),'[]')::text t from public.resumen_ingenuo($1) x`);
  await db.exec('reset role');
  console.log(`  select=* (como hoy): ${todo.ms} ms, ${todo.mb} MB · resumen ingenuo (fotografía leída 6 veces): ${ing.ms} ms, ${ing.mb} MB · control_cierres_resumen: ${res.ms} ms, ${res.mb} MB`);
  ok(Number(res.mb)<Number(todo.mb)/5,'Al menos 5× menos bytes que select=*');
  ok(res.ms<ing.ms,'Más rápido que leer la fotografía varias veces');
  console.log(`PASS ${n} comprobaciones: mismas filas y columnas que el select directo en 6 alcances, resumen alineado por renglón, filtro por cierre, permisos, idempotente.`);
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
