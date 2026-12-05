// Rendimiento de la importación bancaria del Conciliador: records extraído una vez (PREVISUALIZAR, CONFIRMAR, banco_previo)
// e índice pagos(obra_id,importe) para «pagos similares».
// PGlite con copias privadas de producción y un global sintético de 400 operaciones. HUELLA CANÓNICA (claves y arreglos
// ordenados + sha256; sin ids/fechas generados al insertar) de la vista previa completa, de la confirmación de un tramo y del
// estado financiero resultante (pagos, evidencias, aplicaciones, resoluciones, obligaciones y cheques): antes, después y revertida.
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('crypto');
const RAIZ=path.join(__dirname,'..'),FIX=path.join(RAIZ,'work/fixtures_privadas/rendimiento_conciliador');
const MIG=path.join(RAIZ,'supabase/migrations/20261205150200_rendimiento_conciliador_banco.sql'),MIG_IDX=path.join(RAIZ,'supabase/migrations/20261205150210_rendimiento_conciliador_banco_indices.sql');
const ARCH=['01_esquema.sql','02_funciones_prod.sql','03_funciones_semanal_prod.sql','04_datos.sql','05_banco_prod.sql','06_banco_prod_b.sql'];
if(!fs.existsSync(MIG)||!fs.existsSync(MIG_IDX)||!ARCH.every(f=>fs.existsSync(path.join(FIX,f)))){console.log('ALCANCE PÚBLICO test_rendimiento_conciliador_banco_pg: faltan copias privadas de producción o la migración de rendimiento; se omite.');process.exit(0);}
const {PGlite}=require('./node_modules/@electric-sql/pglite');
const VOLATIL=new Set(['id','created_at','updated_at','resolucion_id','aplicacion_id','aplicacion_prevision_id','evidencia_id','retirado_en','registrado_en','actualizado_en','operacion_id_bitacora']);
function canon(x){if(Array.isArray(x))return x.map(canon).map(v=>[JSON.stringify(v),v]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(p=>p[1]);
 if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).filter(k=>!VOLATIL.has(k)).sort().map(k=>[k,canon(x[k])]));return x;}
const huella=v=>crypto.createHash('sha256').update(JSON.stringify(canon(v))).digest('hex');
const N_PREVIA=Number(process.env.N_PREVIA||400),N_CONF=Number(process.env.N_CONF||60);
(async()=>{const db=new PGlite();try{
 for(const f of ARCH)await db.exec(fs.readFileSync(path.join(FIX,f),'utf8'));
 await db.exec("do $r$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;end $r$"); // roles de Supabase que usan los REVOKE de las migraciones
 const ar=(await db.query("select md5('imp29')::uuid id")).rows[0].id;
 const call=async(a,j)=>(await db.query('select public.control_importacion_bancaria($1,$2) r',[a,JSON.stringify(j)])).rows[0].r;
 const estado=async()=>(await db.query(`select jsonb_build_object(
   'pagos',(select jsonb_agg(to_jsonb(p)) from public.pagos p where p.banco_operacion_clave like $1||':%' or p.semana='S29'),
   'resoluciones',(select jsonb_agg(to_jsonb(r)-'propuesta'||jsonb_build_object('huella_propuesta',r.propuesta->>'huella')) from public.control_banco_resoluciones r where r.archivo_id=$1::uuid),
   'evidencias',(select jsonb_agg(to_jsonb(e)) from public.control_evidencias_pago e where e.semana=29),
   'aplicaciones',(select jsonb_agg(to_jsonb(x)) from public.control_pago_aplicaciones x join public.control_obligaciones_pago o on o.id=x.obligacion_id where o.semana=29),
   'obligaciones',(select jsonb_agg(jsonb_build_object('id_ob',o.id,'metodo',o.metodo,'importe',o.importe)) from public.control_obligaciones_pago o where o.semana=29),
   'cheques',(select jsonb_agg(jsonb_build_object('id_chq',q.id,'estatus',q.estatus,'observaciones',q.observaciones)) from public.cheques q where q.semana='S29'),
   'archivo',(select jsonb_build_object('estado',estado,'revision',revision) from public.control_importaciones_bancarias where id=$1::uuid)) r`,[ar])).rows[0].r;
 async function fase(){
  let t=performance.now();const previa=await call('PREVISUALIZAR',{archivo_id:ar,revision:1,desde:1,hasta:N_PREVIA});const tPrevia=performance.now()-t;
  const conf=previa.filas.filter(f=>['LISTO','PAGO_PARCIAL','EXCEDENTE','CONFIRMACION_PENDIENTE'].includes(f.estado)).slice(0,N_CONF).map(f=>({fila:f.fila,huella:f.huella}));
  await db.exec('begin');let tConf,r,s;try{t=performance.now();r=await call('CONFIRMAR',{archivo_id:ar,revision:1,confirmado:true,confirmaciones:conf});tConf=performance.now()-t;s=await estado();}finally{await db.exec('rollback');}
  const est={};for(const x of r.resultados)est[x.estado]=(est[x.estado]||0)+1;
  return {h:{previa:huella(previa),confirmar:huella(r),estado:huella(s)},tPrevia:Math.round(tPrevia),tConf:Math.round(tConf),n:conf.length,est,filas:previa.filas.length};}
 const antes=await fase();
 assert.equal(antes.filas,Math.min(400,N_PREVIA));assert(antes.n>=Math.min(20,N_CONF),'Se necesitan operaciones confirmables');assert(Object.keys(antes.est).length>=2,'La confirmación debe cubrir varios resultados');
 for(let i=0;i<2;i++){await db.exec(fs.readFileSync(MIG,'utf8'));await db.exec(fs.readFileSync(MIG_IDX,'utf8'));}await db.exec('analyze public.pagos');
 const defs=(await db.query("select pg_get_functiondef('public.control_importacion_bancaria(text,jsonb)'::regprocedure)||pg_get_functiondef('platinum_internal.banco_previo(uuid,integer,jsonb)'::regprocedure) t")).rows[0].t;
 assert(defs.includes('to_jsonb(lista)')&&!/a\.propuesta->'records'->\(idx-1\)/.test(defs)&&!defs.includes("jsonb_array_elements(a.propuesta->'records') with ordinality"),'Migración bancaria no aplicada');
 const despues=await fase();
 assert.deepEqual(despues.h,antes.h,'La importación bancaria cambió su resultado');
 await db.exec(fs.readFileSync(path.join(FIX,'reversion_banco_indices.sql'),'utf8'));await db.exec(fs.readFileSync(path.join(FIX,'reversion_banco.sql'),'utf8'));
 const revertida=await fase();assert.deepEqual(revertida.h,antes.h,'La reversión no restauró el resultado');
 assert((await db.query("select pg_get_functiondef('platinum_internal.banco_previo(uuid,integer,jsonb)'::regprocedure) t")).rows[0].t.includes("jsonb_array_elements(a.propuesta->'records') with ordinality"));
 assert.equal((await db.query("select count(*)::int n from pg_indexes where indexname='rendimiento_pagos_obra_importe'")).rows[0].n,0,'La reversión retira el índice');
 console.log('PASS rendimiento conciliador banco: huellas canónicas iguales (vista previa',antes.filas,'filas, confirmación',antes.n,'filas',JSON.stringify(antes.est)+', estado financiero) antes/después/revertida.',
  'PREVISUALIZAR',antes.tPrevia,'→',despues.tPrevia,'ms; CONFIRMAR',antes.tConf,'→',despues.tConf,'ms; revertida',revertida.tPrevia,'/',revertida.tConf,'ms (PGlite, sintético).');
}finally{await db.close();}})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
