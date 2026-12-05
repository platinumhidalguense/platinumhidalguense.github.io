// Rendimiento del guardado NOI (importar_noi): items de la fotografía extraído una vez, no por renglón.
// PGlite con copia privada de producción (identidad NOI neutral) y 420 renglones sintéticos. HUELLA CANÓNICA de la respuesta
// (incluye diagnóstico) y de las filas guardadas en control_conciliacion_noi: antes, después y tras revertir.
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('crypto');
const RAIZ=path.join(__dirname,'..'),FIX=path.join(RAIZ,'work/fixtures_privadas/rendimiento_conciliador');
const MIG=path.join(RAIZ,'supabase/migrations/20261205150300_rendimiento_conciliador_importar_noi.sql');
const ARCH=['01_esquema.sql','02_funciones_prod.sql','03_funciones_semanal_prod.sql','04_datos.sql','05_banco_prod.sql','07_importar_noi_prod.sql'];
if(!fs.existsSync(MIG)||!ARCH.every(f=>fs.existsSync(path.join(FIX,f)))){console.log('ALCANCE PÚBLICO test_rendimiento_conciliador_noi_pg: faltan copias privadas de producción o la migración de rendimiento; se omite.');process.exit(0);}
const {PGlite}=require('./node_modules/@electric-sql/pglite');
const VOLATIL=new Set(['id','created_at']);
function canon(x){if(Array.isArray(x))return x.map(canon).map(v=>[JSON.stringify(v),v]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(p=>p[1]);
 if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).filter(k=>!VOLATIL.has(k)).sort().map(k=>[k,canon(x[k])]));return x;}
const huella=v=>crypto.createHash('sha256').update(JSON.stringify(canon(v))).digest('hex');
(async()=>{const db=new PGlite();try{
 for(const f of ARCH)await db.exec(fs.readFileSync(path.join(FIX,f),'utf8'));
 await db.exec("do $r$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;end $r$"); // roles de Supabase que usan los REVOKE de las migraciones
 const c=(await db.query("select id,snapshot_sha256 from public.control_cierres_nomina where semana=30")).rows[0];
 const filas=(await db.query(`select jsonb_agg(jsonb_build_object('trabajador_id',i->>'trabajador_id','trabajador_numero',(i->>'numero')::int,'trabajador_nombre',i->>'nombre','tipo_calculo',i->>'tipo',
   'monto_noi',round((i->>'monto')::numeric-case when i->>'tipo'='NOMINA' then least(coalesce((i->>'prevision_social')::numeric,0),(i->>'monto')::numeric) else 0 end,2)+case when (i->>'numero')::int%97=0 then 1 else 0 end,
   'detalle',jsonb_build_object('identidad_noi',jsonb_build_object('version',1)))) f from public.control_cierres_nomina z,jsonb_array_elements(z.snapshot->'items') i where z.id=$1`,[c.id])).rows[0].f;
 async function fase(){await db.exec('begin');try{const t=performance.now();
  const r=(await db.query('select platinum_internal.importar_noi($1,$2,$3,$4,$5) r',[c.id,JSON.stringify(filas),'NOI_S30.xlsx','a'.repeat(64),c.snapshot_sha256])).rows[0].r;const ms=performance.now()-t;
  const g=(await db.query("select jsonb_agg(to_jsonb(n)) g from public.control_conciliacion_noi n where n.cierre_id=$1",[c.id])).rows[0].g;
  return {h:{respuesta:huella(r),guardado:huella(g)},ms:Math.round(ms),filas:r.filas,pend:r.diagnostico.pendientes};}finally{await db.exec('rollback');}}
 const antes=await fase();assert.equal(antes.filas,filas.length);assert(antes.pend>0,'El caso debe incluir diferencias NOI');
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(MIG,'utf8'));
 assert((await db.query("select pg_get_functiondef('platinum_internal.importar_noi(uuid,jsonb,text,text,text)'::regprocedure) t")).rows[0].t.includes('jsonb_array_elements(v_items) i'),'Migración no aplicada');
 const despues=await fase();assert.deepEqual(despues.h,antes.h,'importar_noi cambió su resultado');
 await db.exec(fs.readFileSync(path.join(FIX,'reversion_importar_noi.sql'),'utf8'));
 const revertida=await fase();assert.deepEqual(revertida.h,antes.h,'La reversión no restauró el resultado');
 assert(!(await db.query("select pg_get_functiondef('platinum_internal.importar_noi(uuid,jsonb,text,text,text)'::regprocedure) t")).rows[0].t.includes('v_items'));
 console.log('PASS rendimiento conciliador NOI: huellas canónicas iguales (respuesta con diagnóstico y',antes.filas,'filas guardadas,',antes.pend,'diferencias) antes/después/revertida.',
  'IMPORTAR_NOI',antes.ms,'→',despues.ms,'ms; revertida',revertida.ms,'ms (PGlite, sintético; incluye el diagnóstico final).');
}finally{await db.close();}})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
