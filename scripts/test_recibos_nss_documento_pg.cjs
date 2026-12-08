// Flujo documental 08/12/2026 (servidor): un NSS del documento que no tiene 11 dígitos (CFDI timbrado con NSS incompleto)
// no identifica ni contradice; la identidad se resuelve por RFC y CURP con aviso_nss. Un NSS válido distinto sigue siendo
// contradicción. PostgreSQL WASM local con copias de producción (md5 verificado) y datos ficticios. Sin el paquete
// privado: ALCANCE PÚBLICO y sale con 0.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),fx=path.join(raiz,'work/fixtures_privadas/recibos_nss_20261208/02_funciones_produccion.sql');
const mig=path.join(raiz,'supabase/migrations/20261208120000_recibos_nss_documento_invalido.sql');
if(!fs.existsSync(fx)||!fs.existsSync(mig)){console.log('ALCANCE PÚBLICO NSS del documento: requiere las copias privadas de los validadores y la migración 20261208120000.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const O='20000000-0000-4000-8000-000000000001',W='30000000-0000-4000-8000-000000000001';
const H={leg:'798be1d000e003d458a2fa8ba8e02550',jire:'b206b37567b33fab8c094c6dff866492',cero:'0574acc67cedfd319f5348f48f76a51a'};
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
 const md5=async f=>(await db.query(`select md5(replace(pg_get_functiondef('${f}'::regprocedure),chr(13),'')) h`)).rows[0].h;
 const L='platinum_internal.recibo_libre_validar_legado_20261120(uuid,jsonb,jsonb)',J='platinum_internal.recibo_libre_validar(uuid,jsonb,jsonb)';
 ok(await md5(L)===H.leg&&await md5(J)===H.jire&&await md5('platinum_internal.recibo_xml_sin_timbre_cero(jsonb)')===H.cero,'Las copias locales son idénticas a producción (md5)');
 await db.exec(fs.readFileSync(mig,'utf8'));const l1=await md5(L),j1=await md5(J);
 const avisos=[];await db.exec(fs.readFileSync(mig,'utf8'),{onNotice:x=>avisos.push(x.message)});
 ok(l1!==H.leg&&j1!==H.jire&&await md5(L)===l1&&await md5(J)===j1&&avisos.filter(a=>/ya aplicada/.test(a)).length===2,'Migración aplicada en ambos validadores e idempotente');
 const resp=(await db.query("select firma,md5,md5_nuevo from platinum_internal.migracion_respaldo_funciones order by firma")).rows;
 ok(resp.length===2&&resp.every(x=>x.md5_nuevo&&x.md5!==x.md5_nuevo),'Respaldo con md5 antes y después de cada validador');
 await db.query(`insert into public.config values('empresa_PLATINUM','{"rfc":"XEM221209AB1"}'),('empresa_JIRE','{"rfc":"XJI120502AB4"}')`);
 await db.query(`insert into public.trabajadores(id,obra_id,rfc,curp,nss,no_trab,primer_apellido,nombres) values($1,$2,'XAXX800101AB1','XAXX800101HHGXXX01','01234567891',876,'FICTICIO','PERSONA')`,[W,O]);
 const base={desde:'2026-11-30',hasta:'2026-12-06',neto:'2400.26',concepto:'NOMINA',formato:'PDF',uuid:'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE',rfc:'XAXX800101AB1',curp:'XAXX800101HHGXXX01'};
 const ctx=e=>({empresa_codigo:e,desde:'2026-11-30',hasta:'2026-12-06'});
 const val=async(f,e,j)=>{try{return (await db.query(`select ${f.split('(')[0]}($1,$2,$3) r`,[O,ctx(e),{...base,emisor:e==='JIRE'?'XJI120502AB4':'XEM221209AB1',...j}])).rows[0].r;}catch(e){return{excepcion:e.message};}};
 for(const [f,e,etq] of [[L,'PLATINUM','PLATINUM (legado)'],[J,'JIRE','JIRE']]){
  let r=await val(f,e,{nss:'123456789'});
  ok(r.estado==='VALIDO'&&r.trabajador_id===W&&/NSS inválido \(9 dígitos\)/.test(r.aviso_nss||''),etq+': NSS de 9 dígitos ⇒ VALIDO por RFC y CURP con aviso_nss');
  r=await val(f,e,{nss:'1234-5678'});ok(r.estado==='VALIDO'&&/\(8 dígitos\)/.test(r.aviso_nss||''),etq+': NSS de 8 dígitos con guion ⇒ VALIDO con aviso');
  r=await val(f,e,{nss:'01234567891'});ok(r.estado==='VALIDO'&&!r.aviso_nss,etq+': NSS igual a la ficha ⇒ VALIDO sin aviso');
  r=await val(f,e,{nss:'0123-456-7891'});ok(r.estado==='VALIDO'&&!r.aviso_nss,etq+': NSS igual con guiones ⇒ VALIDO sin aviso');
  r=await val(f,e,{nss:'99999999999'});ok(/contradictorios/.test(r.excepcion||''),etq+': NSS válido distinto ⇒ sigue siendo contradicción');
  r=await val(f,e,{nss:'123456789',curp:'XAXX800101MHGXXX09'});ok(/contradictorios/.test(r.excepcion||''),etq+': CURP distinta ⇒ contradicción aunque el NSS sea inválido');
  r=await val(f,e,{nss:null});ok(r.estado==='VALIDO'&&!r.aviso_nss,etq+': sin NSS ⇒ VALIDO sin aviso (comportamiento previo)');
  r=await val(f,e,{nss:'123456789',rfc:'XAXX800101AB9'});ok(/No hay trabajador inequívoco/.test(r.excepcion||''),etq+': RFC sin ficha ⇒ no se asigna por NSS ni por nombre');
  // Revisión independiente (A3): texto exacto del aviso.
  r=await val(f,e,{nss:'123456789',curp:null});ok(r.estado==='VALIDO'&&/identidad por RFC\)/.test(r.aviso_nss||''),etq+': sin CURP ⇒ el aviso dice «identidad por RFC»');
  r=await val(f,e,{nss:'1234567891'});ok(r.estado==='VALIDO'&&!r.aviso_nss,etq+': el NSS de la ficha sin el cero inicial es el mismo número ⇒ sin aviso');
  r=await val(f,e,{nss:'012345678912'});ok(r.estado==='VALIDO'&&/\(12 dígitos\)/.test(r.aviso_nss||''),etq+': 12 dígitos no se recorta para empatar con la ficha ⇒ aviso');
  await db.query(`update public.trabajadores set nss=null where id=$1`,[W]);
  r=await val(f,e,{nss:'123456789'});ok(r.estado==='VALIDO'&&/la ficha no tiene NSS/.test(r.aviso_nss||''),etq+': ficha sin NSS ⇒ el aviso lo dice');
  await db.query(`update public.trabajadores set nss='01234567891' where id=$1`,[W]);
 }
 console.log(`PASS NSS del documento: ${n} comprobaciones (copias de producción, idempotente, PLATINUM y JIRE, contradicción real conservada).`);
})().catch(e=>{console.error('FAIL NSS del documento:',e.message);process.exit(1);});
