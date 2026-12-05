// M4 · Índice (obra_id, anulado, id) para la lectura del centro (PGlite local, datos ficticios con la distribución real:
// 16,869 documentos, un centro con 15,699 vigentes, ~417 bytes por fila, RLS de producción). Mide páginas de 250 y 1000
// con plan genérico (como PostgREST) por OFFSET y por llave (id > último), antes y después del índice.
const fs=require('node:fs'),assert=require('node:assert/strict');
const S=require('./soporte_rendimiento_pg.cjs');
const mig=S.migracion('documentos_indice');
S.requerir('documentos indice',[mig]);
const OB=i=>'20000000-0000-4000-8000-0000000000'+String(10+i);
// Calibración prod/local: media en producción de la página de 250 (pg_stat_statements, 146 ms) / media local (~6 ms).
const FACTOR_PROD=Number(process.env.FACTOR_PROD||25),SATURACION=3;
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
   create table public.documentos(id uuid primary key default gen_random_uuid(),trabajador_id uuid,obra_id uuid,categoria text,semana text,archivo text,nombre_archivo text,hash text,anulado boolean default false,notas text,cfdi_uuid text,created_at timestamptz default now());
   create index idx_doc_trab on public.documentos(trabajador_id);create index idx_doc_cat on public.documentos(categoria);
   create index idx_documentos_obra_id_vigentes on public.documentos(obra_id,id) where anulado=false;
   alter table public.documentos enable row level security;grant select on public.documentos to authenticated;
   create policy p_documentos_sel on public.documentos for select to authenticated using(( SELECT app_es_vip()) OR (( SELECT app_registrado()) AND (obra_id = ANY (ARRAY( SELECT o.id FROM obras o WHERE app_ve_obra(o.id))))));`);
  const dist=[15699,500,300,150,80,60,40,40];
  for(let i=0;i<8;i++){await db.query(`insert into public.obras values($1,$2,'PLATINUM')`,[OB(i),'C'+i]);
   await db.query(`insert into public.documentos(trabajador_id,obra_id,categoria,semana,archivo,nombre_archivo,hash,anulado,notas)
    select ('00000000-0000-4000-9000-'||lpad((g%400)::text,12,'0'))::uuid,$1,(array['RECIBO_NOMINA','CFDI_NOMINA','ACUSE_IMSS','OTRO'])[1+g%4],(1+g%52)::text,'ruta/'||md5(g::text||$2::int)||'.pdf','archivo_'||g||'.pdf',md5((g+$2::int)::text),$3::boolean and g%130=0,repeat('x',220)
    from generate_series(1,$4::int) g`,[OB(i),i*100000,i===0,dist[i]+(i===0?130:0)]);}
  await S.usuarios(db,OB(1));await db.exec('analyze');
  const qOff='select coalesce(json_agg(t),\'[]\') j from (select d.* from public.documentos d where d.obra_id=$1 and d.anulado=$2 order by d.id limit $3 offset $4) t';
  const qKey='select coalesce(json_agg(t),\'[]\') j from (select d.* from public.documentos d where d.obra_id=$1 and d.anulado=$2 and d.id>$3 order by d.id limit $4) t';
  const centro=async(obra,modo,pagina)=>{const v=[];for(let r=0;r<3;r++){await S.como(db,S.USUARIOS.contador);await db.exec('set plan_cache_mode=force_generic_plan');
    let total=0,peor=0,filas=0,bytes=0,last='00000000-0000-0000-0000-000000000000';
    for(;;){const a=performance.now();const j=(await db.query(modo==='offset'?qOff:qKey,modo==='offset'?[obra,false,pagina,filas]:[obra,false,last,pagina])).rows[0].j;const ms=performance.now()-a;
     total+=ms;peor=Math.max(peor,ms);filas+=j.length;bytes+=JSON.stringify(j).length;if(j.length)last=j.at(-1).id;if(j.length<pagina)break;}
    await db.exec('reset plan_cache_mode');await db.exec('reset role');v.push({total:Math.round(total),peor:Math.round(peor),filas,mb:(bytes/1048576).toFixed(1)});}
   v.sort((a,b)=>a.total-b.total);return v[1];};
  const res={};
  for(const [c,o] of [['15.7k',OB(0)],['300',OB(2)]])for(const p of [250,1000])res[`${c} OFFSET ${p} antes`]=await centro(o,'offset',p);
  await S.como(db,S.USUARIOS.contador);
  const g1=(await db.exec('explain (generic_plan) select d.* from public.documentos d where d.obra_id=$1 and d.anulado=$2 order by d.id limit $3 offset $4')).at(-1).rows.map(r=>r['QUERY PLAN']).join('\n');
  await db.exec('reset role');
  ok(/documentos_pkey/.test(g1)&&!/idx_documentos_obra_id_vigentes/.test(g1),'Antes: el plan genérico recorre la llave primaria (no usa el parcial)');
  await db.exec(fs.readFileSync(mig,'utf8'));await db.exec(fs.readFileSync(mig,'utf8'));await db.exec('analyze public.documentos');n++;
  await S.como(db,S.USUARIOS.contador);
  const g2=(await db.exec('explain (generic_plan) select d.* from public.documentos d where d.obra_id=$1 and d.anulado=$2 order by d.id limit $3 offset $4')).at(-1).rows.map(r=>r['QUERY PLAN']).join('\n');
  const g3=(await db.exec('explain (generic_plan) select d.* from public.documentos d where d.obra_id=$1 and d.anulado=$2 and d.id>$3 order by d.id limit $4')).at(-1).rows.map(r=>r['QUERY PLAN']).join('\n');
  await db.exec('reset role');
  ok(/documentos_obra_anulado_id/.test(g2)&&!/Sort/.test(g2),'Después: plan genérico con el índice nuevo y sin Sort (OFFSET)');
  ok(/documentos_obra_anulado_id/.test(g3)&&/id > \$3/.test(g3),'Después: paginación por llave usa el índice');
  for(const [c,o] of [['15.7k',OB(0)],['300',OB(2)]])for(const p of [250,1000]){res[`${c} OFFSET ${p} después`]=await centro(o,'offset',p);res[`${c} llave ${p} después`]=await centro(o,'llave',p);}
  for(const [k,v] of Object.entries(res))console.log(`  ${k}: ${v.total} ms total, peor página ${v.peor} ms, ${v.filas} filas, ${v.mb} MB JSON`);
  const peor1000=Math.max(res['15.7k OFFSET 1000 después'].peor,res['15.7k llave 1000 después'].peor);
  const estimado=peor1000*FACTOR_PROD*SATURACION;
  console.log(`  Estimación producción página de 1000 (peor) ×${FACTOR_PROD} calibración ×${SATURACION} saturación: ${(estimado/1000).toFixed(1)} s (límite 8 s)`);
  ok(res['15.7k OFFSET 1000 después'].filas===res['15.7k llave 1000 después'].filas&&res['15.7k llave 1000 después'].filas===res['15.7k OFFSET 250 antes'].filas&&res['300 llave 1000 después'].filas===300,'Mismas filas por ambos métodos');
  ok(estimado<8000,'Página de 1000 lejos de 8 s incluso con saturación ×3');
  console.log(`PASS ${n} comprobaciones: índice usado por el plan genérico (OFFSET y llave), páginas de 1000 bajo el límite, idempotente.`);
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
