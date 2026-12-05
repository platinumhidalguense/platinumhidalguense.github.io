// Rendimiento del Conciliador (lectura): respaldo_timbrado y respuesta semanal sin snapshot.modelo.
// PostgreSQL aislado (PGlite) con copias privadas de producción y datos 100 % sintéticos de un centro grande.
// Compara HUELLA CANÓNICA (claves y arreglos ordenados + sha256) antes, después y tras revertir.
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('crypto');
const RAIZ=path.join(__dirname,'..'),FIX=path.join(RAIZ,'work/fixtures_privadas/rendimiento_conciliador');
const MIG=n=>path.join(RAIZ,'supabase/migrations',n);
const TIMBRADO='20261205150000_rendimiento_conciliador_timbrado.sql',SEMANAL='20261205150100_rendimiento_conciliador_semanal_sin_modelo.sql';
if(!fs.existsSync(FIX)||![TIMBRADO,SEMANAL].every(n=>fs.existsSync(MIG(n)))){console.log('ALCANCE PÚBLICO test_rendimiento_conciliador_lectura_pg: faltan copias privadas de producción o migraciones de rendimiento; se omite.');process.exit(0);}
const {PGlite}=require('./node_modules/@electric-sql/pglite');
function canon(x){if(Array.isArray(x))return x.map(canon).map(v=>[JSON.stringify(v),v]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(p=>p[1]);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])]));return x;}
const huella=v=>crypto.createHash('sha256').update(JSON.stringify(canon(typeof v==='string'?JSON.parse(v):v))).digest('hex');
const O='11111111-1111-1111-1111-111111111111';
(async()=>{const db=new PGlite();try{
 for(const f of ['01_esquema.sql','02_funciones_prod.sql','03_funciones_semanal_prod.sql','04_datos.sql'])await db.exec(fs.readFileSync(path.join(FIX,f),'utf8'));
 await db.exec("do $r$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;end $r$"); // roles de Supabase que usan los REVOKE de las migraciones
 await db.exec("set bench.hoy='2026-11-25'");
 const cierres=(await db.query('select id,semana from public.control_cierres_nomina order by semana')).rows,c30=cierres.at(-1).id;
 const texto=async(sql,p)=>(await db.query(sql,p)).rows[0].t;
 const semanal=s=>texto('select public.control_conciliacion_semanal($1,$2,null)::text t',[O,s]);
 const sinModelo=t=>{const d=JSON.parse(t);if(d.detalle?.cierre?.snapshot)delete d.detalle.cierre.snapshot.modelo;return d;};
 async function foto(){const h={};
  for(const c of cierres)h['timbrado S'+c.semana]=huella(await texto('select platinum_internal.respaldo_timbrado($1)::text t',[c.id]));
  h['DETALLE S30']=huella(await texto('select platinum_internal.detalle($1)::text t',[c30]));
  h['ESTADO S30']=huella(await texto('select public.control_conciliador_general($1,$2)::text t',['ESTADO',JSON.stringify({cierre_id:c30})]));
  const bytes={};for(const s of [30,29,11]){const t=await semanal(s);bytes[s]=Buffer.byteLength(t);h['semanal S'+s+' sin modelo']=huella(sinModelo(t));h['semanal S'+s+' completo']=huella(t);}
  return {h,bytes};}
 const reloj=async fn=>{const t=performance.now();await fn();return Math.round(performance.now()-t);};
 const antes=await foto();const tAntes={semanal:await reloj(()=>semanal(30)),timbrado:await reloj(()=>texto('select platinum_internal.respaldo_timbrado($1)::text t',[c30])),estado:await reloj(()=>texto('select public.control_conciliador_general($1,$2)::text t',['ESTADO',JSON.stringify({cierre_id:c30})]))};
 // 1) respaldo_timbrado: mismo resultado en todo (incluida la respuesta semanal completa).
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(MIG(TIMBRADO),'utf8'));
 const def=await texto("select pg_get_functiondef('platinum_internal.respaldo_timbrado(uuid)'::regprocedure) t");
 assert(def.includes('with c as materialized')&&def.includes('offset 0) v on true')&&!def.includes("(c.snapshot->>'desde')"),'Migración de respaldo_timbrado no aplicada');
 const t1=await foto();assert.deepEqual(t1.h,antes.h,'respaldo_timbrado cambió algún resultado');
 // 2) Semanal sin snapshot.modelo: todo igual salvo esa llave; DETALLE conserva el modelo.
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(MIG(SEMANAL),'utf8'));
 const t2=await foto();
 for(const k of Object.keys(antes.h)){if(/completo$/.test(k))continue;assert.equal(t2.h[k],antes.h[k],'Cambió '+k);}
 const d30=JSON.parse(await semanal(30));assert.equal(d30.detalle.cierre.snapshot.modelo,undefined,'El semanal aún envía el modelo');assert(Array.isArray(d30.detalle.cierre.snapshot.items)&&d30.detalle.cierre.snapshot.desde,'El semanal debe conservar items y periodo');
 assert(JSON.parse(await texto('select platinum_internal.detalle($1)::text t',[c30])).cierre.snapshot.modelo,'DETALLE debe conservar el modelo');
 const tDespues={semanal:await reloj(()=>semanal(30)),timbrado:await reloj(()=>texto('select platinum_internal.respaldo_timbrado($1)::text t',[c30])),estado:await reloj(()=>texto('select public.control_conciliador_general($1,$2)::text t',['ESTADO',JSON.stringify({cierre_id:c30})]))};
 // 3) Reversión: definiciones y resultados originales.
 await db.exec(fs.readFileSync(path.join(FIX,'reversion_semanal.sql'),'utf8'));await db.exec(fs.readFileSync(path.join(FIX,'reversion_timbrado.sql'),'utf8'));
 const t3=await foto();assert.deepEqual(t3.h,antes.h,'La reversión no restauró los resultados');
 assert(!(await texto("select pg_get_functiondef('platinum_internal.respaldo_timbrado(uuid)'::regprocedure) t")).includes('snap_desde'));
 assert(!(await texto("select pg_get_functiondef('public.control_conciliacion_semanal(uuid,integer,uuid)'::regprocedure) t")).includes('modelo omitido'));
 console.log('PASS rendimiento conciliador lectura:',Object.keys(antes.h).length,'huellas canónicas iguales antes/después/revertida.',
  'Semanal S30',tAntes.semanal,'→',tDespues.semanal,'ms; respaldo_timbrado',tAntes.timbrado,'→',tDespues.timbrado,'ms; ESTADO',tAntes.estado,'→',tDespues.estado,'ms;',
  'bytes S30',antes.bytes[30],'→',t2.bytes[30],'S29',antes.bytes[29],'→',t2.bytes[29],'(sintético, PGlite).');
}finally{await db.close();}})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
