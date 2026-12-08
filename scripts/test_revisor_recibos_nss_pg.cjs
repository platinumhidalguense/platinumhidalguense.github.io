// REVISOR independiente (08/12/2026), migración privada 20261208120000_recibos_nss_documento_invalido sobre las copias de
// producción de recibo_libre_validar_legado_20261120 (PLATINUM) y recibo_libre_validar (JIRE) en PGlite, datos sintéticos.
// Idempotencia, reversión con platinum_internal.migracion_revertir (20261207110000), comportamiento tras revertir y
// reaplicar, y casos límite del NSS (ceros a la izquierda, ficha sin NSS, 12 dígitos, CURP ausente, ambigüedad JIRE).
// Uso: NODE_PATH=$PWD/scripts/node_modules node scripts/test_revisor_recibos_nss_pg.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path');
const raiz=path.resolve(__dirname,'..'),fx=path.join(raiz,'work/fixtures_privadas/recibos_nss_20261208/02_funciones_produccion.sql');
const mig=path.join(raiz,'supabase/migrations/20261208120000_recibos_nss_documento_invalido.sql');
if(!fs.existsSync(fx)||!fs.existsSync(mig)){console.log('ALCANCE PÚBLICO revisor NSS pg: faltan copias privadas o la migración 20261208120000.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
const res=[];const chk=(id,c,m,d)=>{res.push(!!c);console.log(`${c?'PASS':'FAIL'} [${id}] ${m}${!c&&d!==undefined?'\n      → obtenido: '+JSON.stringify(d).slice(0,700):''}`);};
const O='20000000-0000-4000-8000-0000000000c1',H={leg:'798be1d000e003d458a2fa8ba8e02550',jire:'b206b37567b33fab8c094c6dff866492'};
const L='platinum_internal.recibo_libre_validar_legado_20261120(uuid,jsonb,jsonb)',J='platinum_internal.recibo_libre_validar(uuid,jsonb,jsonb)',MIG='20261208120000_recibos_nss_documento_invalido';
const W=i=>'30000000-0000-4000-8000-0000000000'+String(i).padStart(2,'0');
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema platinum_internal;
  create table public.trabajadores(id uuid primary key,obra_id uuid,rfc text,curp text,nss text,no_trab int,primer_apellido text,segundo_apellido text,nombres text,eliminado boolean default false);
  create table public.config(clave text primary key,valor text);
  create table public.control_cierres_nomina(id uuid primary key default gen_random_uuid(),obra_id uuid,snapshot jsonb);
  create table public.documentos(id uuid primary key default gen_random_uuid(),obra_id uuid,trabajador_id uuid,periodo_inicio date,periodo_fin date,anulado boolean);
  create table public.historial_laboral_efectivo(trabajador_id uuid,obra_id uuid);
  create table platinum_internal.documentos_fiscales(obra_id uuid,trabajador_id uuid,periodo_inicio date,periodo_fin date,nomina_tipo text,cfdi_total numeric,cfdi_uuid text,anulado boolean);
  create function platinum_internal.recibo_ciclo_documental(t uuid,o uuid,a date,b date,c date) returns jsonb language sql stable as $$select '{"pendiente":false}'::jsonb$$;`);
 await db.exec(fs.readFileSync(fx,'utf8'));
 const ch=fs.readFileSync(path.join(raiz,'supabase/migrations/20261207110000_cheques_obligaciones_prerregistro.sql'),'utf8');
 await db.exec(`create table if not exists platinum_internal.migracion_respaldo_funciones(migracion text not null,firma text not null,md5 text not null,definicion text not null,md5_nuevo text,creado_en timestamptz not null default now(),primary key(migracion,firma));`);
 await db.exec(ch.slice(ch.indexOf('create or replace function platinum_internal.migracion_revertir'),ch.indexOf('revoke all on function platinum_internal.migracion_revertir')));
 const md5=async f=>(await db.query(`select md5(replace(pg_get_functiondef('${f}'::regprocedure),chr(13),'')) h`)).rows[0].h;
 const aplicar=async()=>{const av=[];await db.exec(fs.readFileSync(mig,'utf8'),{onNotice:x=>av.push(x.message)});return av;};
 chk('M',await md5(L)===H.leg&&await md5(J)===H.jire,'Copias locales idénticas a producción');
 await aplicar();const l1=await md5(L),j1=await md5(J);const av2=await aplicar();
 chk('M',l1!==H.leg&&j1!==H.jire&&await md5(L)===l1&&await md5(J)===j1&&av2.filter(a=>/ya aplicada/.test(a)).length===2,'Aplicada dos veces: idempotente («ya aplicada» ×2)',av2);
 if(process.env.RV_MD5_NSS)chk('M',`${l1},${j1}`===process.env.RV_MD5_NSS,'md5 tras la migración = los esperados ('+process.env.RV_MD5_NSS+')',{l1,j1});
 await db.query(`insert into public.config values('empresa_PLATINUM','{"rfc":"XEM221209AB1"}'),('empresa_JIRE','{"rfc":"XJI120502AB4"}')`);
 const alta=(i,rfc,curp,nss)=>db.query(`insert into public.trabajadores(id,obra_id,rfc,curp,nss,no_trab,primer_apellido,nombres) values($1,$2,$3,$4,$5,$6,'FICTICIO',$7)`,[W(i),O,rfc,curp,nss,i,'PERSONA '+i]);
 await alta(1,'PRUA900101A01','PRUA900101HHGXXX01','12345678001');
 await alta(2,'PRUA900101A02','PRUA900101HHGXXX02','00123456789');   // NSS con ceros a la izquierda
 await alta(3,'PRUA900101A03','PRUA900101HHGXXX03',null);            // ficha sin NSS
 await alta(4,'PRUA900101A44','PRUA900101HHGXXX44','12345678044');   // dos fichas con el mismo RFC (JIRE/ambigüedad)
 await alta(5,'PRUA900101A44','PRUA900101HHGXXX45','12345678045');
 const base={desde:'2026-11-30',hasta:'2026-12-06',neto:'2400.26',concepto:'NOMINA',formato:'PDF',uuid:'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE'};
 const val=async(f,e,j)=>{try{return (await db.query(`select ${f.split('(')[0]}($1,$2,$3) r`,[O,{empresa_codigo:e,desde:'2026-11-30',hasta:'2026-12-06'},{...base,emisor:e==='JIRE'?'XJI120502AB4':'XEM221209AB1',...j}])).rows[0].r;}catch(x){return {excepcion:x.message};}};
 for(const [f,e] of [[L,'PLATINUM'],[J,'JIRE']]){
  const k=e;
  let r=await val(f,e,{rfc:'PRUA900101A01',curp:'PRUA900101HHGXXX01',nss:'123456789'});
  chk(k,r.estado==='VALIDO'&&r.trabajador_id===W(1)&&/9 dígitos/.test(r.aviso_nss||''),'NSS de 9 dígitos con RFC y CURP correctos ⇒ VALIDO con aviso_nss',r);
  r=await val(f,e,{rfc:'PRUA900101A01',curp:'PRUA900101HHGXXX01',nss:'12345678009'});
  chk(k,/contradictorios/.test(r.excepcion||''),'NSS de 11 dígitos distinto ⇒ contradicción (sin cambio)',r);
  r=await val(f,e,{rfc:'PRUA900101A01',curp:'PRUA900101HHGXXX99',nss:'123456789'});
  chk(k,/contradictorios/.test(r.excepcion||''),'CURP distinta con NSS inválido ⇒ contradicción',r);
  r=await val(f,e,{rfc:'PRUA9001O1A01',curp:'PRUA900101HHGXXX01',nss:'123456789'});
  chk(k,/Identidad fiscal pendiente/.test(r.excepcion||''),'RFC ilegible (formato) con NSS inválido ⇒ sigue bloqueando',r);
  r=await val(f,e,{rfc:'PRUA900101A01',curp:null,nss:'123456789'});
  chk(k,r.estado==='VALIDO'&&r.trabajador_id===W(1),'CURP ausente + NSS de 9 ⇒ identidad sólo por RFC (dato)',r);
  chk(k,!/RFC y CURP/.test(r.aviso_nss||''),'Con CURP ausente, aviso_nss no afirma «identidad por RFC y CURP»',r.aviso_nss);
  r=await val(f,e,{rfc:'PRUA900101A02',curp:'PRUA900101HHGXXX02',nss:'123456789'});
  chk(k,r.estado==='VALIDO'&&!/no corresponde a la ficha/.test(r.aviso_nss||''),'NSS de 9 = ficha sin ceros a la izquierda (00123456789): el aviso no dice «no corresponde a la ficha»',r);
  r=await val(f,e,{rfc:'PRUA900101A03',curp:'PRUA900101HHGXXX03',nss:'123456789'});
  chk(k,r.estado==='VALIDO'&&/la ficha no tiene NSS/.test(r.aviso_nss||''),'Ficha sin NSS + documento con NSS de 9 ⇒ VALIDO con aviso «la ficha no tiene NSS»',r.aviso_nss);
  r=await val(f,e,{rfc:'PRUA900101A02',curp:'PRUA900101HHGXXX02',nss:'0123456789'});
  chk(k,r.estado==='VALIDO'&&!r.aviso_nss,'NSS de 10 = ficha sin el primer cero ⇒ sin aviso',r);
  r=await val(f,e,{rfc:'PRUA900101A01',curp:'PRUA900101HHGXXX01',nss:'2345678001'});
  console.log(`   (${k}) NSS de 10 dígitos de OTRA numeración (lpad ≠ ficha):`,r.excepcion||r.estado,r.aviso_nss||'');
  r=await val(f,e,{rfc:'PRUA900101A01',curp:'PRUA900101HHGXXX01',nss:'012345678001'});
  chk(k,r.estado==='VALIDO'&&/12 dígitos/.test(r.aviso_nss||''),'NSS de 12 dígitos (ficha con un cero extra) ⇒ VALIDO con aviso (no se recorta)',r.aviso_nss);
  r=await val(f,e,{rfc:'PRUA900101A03',curp:'PRUA900101HHGXXX03',nss:'12345678003'});
  console.log(`   (${k}) ficha SIN NSS + documento con NSS válido de 11:`,r.excepcion||r.estado,'· con NSS de 9:',(await val(f,e,{rfc:'PRUA900101A03',curp:'PRUA900101HHGXXX03',nss:'123456789'})).estado||'excepción');
  r=await val(f,e,{rfc:'PRUA900101A01',curp:'PRUA900101HHGXXX01',nss:'123456780019'});
  console.log(`   (${k}) NSS de 12 dígitos (11 de la ficha + 1):`,r.excepcion||r.estado,r.aviso_nss||'');
  r=await val(f,e,{rfc:'PRUA900101A44',curp:null,nss:'123456789'});
  chk(k,/más de una ficha|ambigua/.test(r.excepcion||''),'Dos fichas con el mismo RFC, sin CURP y NSS inválido ⇒ sigue ambiguo (no elige una)',r);
  r=await val(f,e,{rfc:'PRUA900101A44',curp:'PRUA900101HHGXXX45',nss:'123456789'});
  console.log(`   (${k}) mismo RFC en 2 fichas, CURP de la 5 y NSS de 9:`,r.excepcion||(r.estado+' '+(r.trabajador_id===W(5)?'→ ficha 5':r.trabajador_id)));
 }
 // Reversión y reaplicación.
 const rv=[];for(const f of [L,J])rv.push((await db.query('select platinum_internal.migracion_revertir($1,$2) r',[MIG,f])).rows[0].r);
 chk('M',rv.every(x=>x==='REVERTIDA')&&await md5(L)===H.leg&&await md5(J)===H.jire,'migracion_revertir vuelve exactamente a las definiciones de producción',{rv,l:await md5(L),j:await md5(J)});
 let r=await val(L,'PLATINUM',{rfc:'PRUA900101A01',curp:'PRUA900101HHGXXX01',nss:'123456789'});
 chk('M',/contradictorios/.test(r.excepcion||''),'Tras revertir vuelve el comportamiento de producción (NSS de 9 ⇒ contradicción)',r);
 const av3=await aplicar();
 chk('M',await md5(L)===l1&&await md5(J)===j1&&!av3.some(a=>/ya aplicada/.test(a)),'Reaplicar tras revertir deja las mismas definiciones parcheadas',av3);
 const resp=(await db.query(`select firma,md5,md5_nuevo from platinum_internal.migracion_respaldo_funciones where migracion=$1 order by firma`,[MIG])).rows;
 chk('M',resp.length===2&&resp.every(x=>[H.leg,H.jire].includes(x.md5)&&[l1,j1].includes(x.md5_nuevo)),'Respaldo: md5 de producción y md5_nuevo por validador',resp);
 let err=null;const db2=new PGlite();await db2.exec(`create schema platinum_internal;create table public.trabajadores(id uuid,obra_id uuid,rfc text,curp text,nss text,no_trab int,primer_apellido text,segundo_apellido text,nombres text);create table public.config(clave text,valor text);create table public.control_cierres_nomina(id uuid,obra_id uuid,snapshot jsonb);create table public.documentos(id uuid,obra_id uuid,trabajador_id uuid,periodo_inicio date,periodo_fin date,anulado boolean);create table public.historial_laboral_efectivo(trabajador_id uuid,obra_id uuid);create table platinum_internal.documentos_fiscales(obra_id uuid,trabajador_id uuid,periodo_inicio date,periodo_fin date,nomina_tipo text,cfdi_total numeric,cfdi_uuid text,anulado boolean);create function platinum_internal.recibo_ciclo_documental(t uuid,o uuid,a date,b date,c date) returns jsonb language sql as $$select '{}'::jsonb$$;create role anon;create role authenticated;`);
 await db2.exec(fs.readFileSync(fx,'utf8').replace("raise exception 'Neto pendiente de lectura';end if;\n if coalesce(j->>'desde'","raise exception 'Neto pendiente';end if;\n if coalesce(j->>'desde'"));
 try{await db2.exec(fs.readFileSync(mig,'utf8'));}catch(e){err=e.message;}
 chk('M',/cambió desde la revisión/.test(err||''),'Definición viva distinta ⇒ la migración aborta sin parchear',err);
 await db2.close();await db.close();
 const f=res.filter(x=>!x).length;console.log(f?`FAIL revisor NSS pg: ${f} de ${res.length}.`:`PASS revisor NSS pg: ${res.length} comprobaciones.`);process.exitCode=f?1:0;
})().catch(e=>{console.error('FAIL revisor NSS pg:',e);process.exit(1);});
