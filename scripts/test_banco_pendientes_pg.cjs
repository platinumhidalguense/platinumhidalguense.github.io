// Comprobantes bancarios 08/12/2026 (servidor): «LEÍDO» no es «registrado». Migración privada 20261208150000:
// control_importacion_pendientes (avance real por original, estados separados), PROPUESTA ya no regresa a LEIDO un
// original con pagos registrados y corrección idempotente del estado guardado. PGlite con las copias privadas del flujo
// bancario y datos sintéticos. Sin el paquete privado: ALCANCE PÚBLICO y sale con 0.
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const RAIZ=path.join(__dirname,'..'),FIX=path.join(RAIZ,'work/fixtures_privadas/rendimiento_conciliador');
const MIG=path.join(RAIZ,'supabase/migrations/20261208150000_banco_pendientes_y_estado.sql'),MIG2=path.join(RAIZ,'supabase/migrations/20261208160000_banco_pendientes_exitosas.sql');
const ARCH=['01_esquema.sql','02_funciones_prod.sql','03_funciones_semanal_prod.sql','04_datos.sql','05_banco_prod.sql','06_banco_prod_b.sql'];
if(!fs.existsSync(MIG)||!fs.existsSync(MIG2)||!ARCH.every(f=>fs.existsSync(path.join(FIX,f)))){console.log('ALCANCE PÚBLICO test_banco_pendientes_pg: faltan copias privadas o la migración 20261208150000.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('./node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const O='7a000000-0000-4000-8000-000000000001',OTRA='7a000000-0000-4000-8000-000000000002';
const id=k=>'7b000000-0000-4000-8000-'+String(k).padStart(12,'0');
const W=k=>'7c000000-0000-4000-8000-'+String(k).padStart(12,'0');
const rec=(k,{tw=W(k),estado='EXITOSO',sel=true}={})=>({titular:'PERSONA FICTICIA '+k,importe:1000+k,fecha:'2026-12-04',estado,folio:'F'+k,trabajador_id:tw,seleccionado:sel});
// Función local con el texto exacto del ancla de producción (la copia privada de rendimiento no incluye PROPUESTA).
const LOCAL=String.raw`create or replace function public.control_importacion_bancaria(p_accion text,p_datos jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to '' as $function$
#variable_conflict use_column
declare j jsonb:=coalesce(p_datos,'{}');a public.control_importaciones_bancarias;datos jsonb;
begin
 select * into strict a from public.control_importaciones_bancarias where id=(j->>'archivo_id')::uuid;
 if p_accion='PROPUESTA' then
  datos:=j->'propuesta';
  update public.control_importaciones_bancarias set propuesta=datos,estado='LEIDO',error=null,revision=revision+1,updated_at=now() where id=a.id returning * into a;
  return to_jsonb(a);
 end if;
 raise exception 'Acción no simulada';
end$function$;`;
(async()=>{const db=new PGlite();try{
 for(const f of ARCH)await db.exec(fs.readFileSync(path.join(FIX,f),'utf8'));
 await db.exec("do $r$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;end $r$");
 await db.exec(LOCAL);await db.exec("alter function public.app_puede_escribir() set search_path=public,auth"); // como en producción
 await db.query(`insert into public.obras(id,nombre,empresa_codigo) values($1,'CENTRO SINTÉTICO','PLATINUM'),($2,'OTRO CENTRO','PLATINUM')`,[O,OTRA]);
 const ctx={empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,concepto:'TODOS'};
 const archivo=async(k,{estado='LEIDO',recs=[],padre=null,obra=O,c=ctx,tipo='INDIVIDUAL',creado='2026-12-04T18:00:00Z'}={})=>{
  await db.query(`insert into public.control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,padre_id,estado,propuesta,revision,created_at)
   values($1::uuid,$2,'PLATINUM',$3,$4::text,md5($4::text)||md5($4::text),'r/'||$1::text,1000,'application/pdf',$5,$6,$7,3,$8)`,[id(k),obra,c,'ORIGINAL_'+k+'.pdf',padre,estado,{tipo,lector_version:'BANCO_ROLES_V3',records:recs},creado]);return id(k);};
 const resol=async(ar,fila,estado,{pago=true,ob=false,ap=false}={})=>db.query(`insert into public.control_banco_resoluciones(id,archivo_id,fila,obra_id,trabajador_id,pago_id,obligacion_id,aplicacion_id,estado,revision)
   values(gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7,$8,1)`,[ar,fila,O,W(fila),pago?'7d000000-0000-4000-8000-'+String(fila).padStart(12,'0'):null,ob?'7e000000-0000-4000-8000-000000000001':null,ap?'7f000000-0000-4000-8000-'+String(fila).padStart(12,'0'):null,estado]);
 // A: global LEIDO sin registrar (3 operaciones, una sin trabajador y desmarcada). B: LEIDO con sus 2 registradas (debió ser APLICADO).
 // C: LEIDO con 1 de 3 registrada (vinculación pendiente). D: ERROR. E: fragmento de A. F: otro año. G: otro centro.
 const A=await archivo(1,{tipo:'GLOBAL',recs:[rec(1),rec(2),rec(3,{tw:null,sel:false})]});
 const B=await archivo(2,{recs:[rec(4),rec(5)],creado:'2026-12-03T18:00:00Z'});await resol(B,1,'CONCILIADO',{ob:true,ap:true});await resol(B,2,'CONCILIADO_REUTILIZADO');
 const C=await archivo(3,{recs:[rec(6),rec(7),rec(8,{estado:'PENDIENTE'})],creado:'2026-12-02T18:00:00Z'});await resol(C,1,'VINCULACION_PENDIENTE');
 const D=await archivo(4,{estado:'ERROR',recs:[]});
 await archivo(5,{padre:A,recs:[rec(9)]});
 await archivo(6,{c:{...ctx,anio:2025},recs:[rec(10)]});
 await archivo(7,{obra:OTRA,recs:[rec(11)]});
 // Guarda de producción: sin la marca local, una definición distinta de la revisada detiene la migración.
 await assert.rejects(db.exec(fs.readFileSync(MIG,'utf8')),/cambió desde la revisión/);n++;
 ok((await db.query(`select count(*)::int c from public.control_importaciones_bancarias where estado='LEIDO' and id=any($1)`,[[B,C]])).rows[0].c===2,'La migración detenida no cambia estados');
 await db.exec("set platinum.migracion_local='si'");
 const avisos=[];await db.exec(fs.readFileSync(MIG,'utf8'),{onNotice:x=>avisos.push(x.message)});
 ok(avisos.some(a=>/2 original\(es\) LEIDO con pagos registrados corregidos/.test(a)),'Corrige los 2 originales LEIDO con pagos registrados');
 const est=async k=>(await db.query('select estado from public.control_importaciones_bancarias where id=$1',[k])).rows[0].estado;
 eq([await est(A),await est(B),await est(C),await est(D)],['LEIDO','APLICADO','PARCIAL','ERROR'],'Estado guardado: A leído, B aplicado, C parcial, D error');
 const P=async j=>(await db.query('select public.control_importacion_pendientes($1) r',[j])).rows[0].r;
 let r=await P({obra_id:O,anio:2026,periodicidad:'SEMANAL'});
 ok(r.filas.length===4&&!r.filas.some(x=>/ORIGINAL_(5|6|7)/.test(x.nombre)),'Excluye fragmento, otro año y otro centro');
 const f=k=>r.filas.find(x=>x.id===k);
 eq([f(A).operaciones,f(A).asociadas,f(A).exitosas,f(A).seleccionadas,f(A).registradas],[3,2,3,2,0],'A: 3 leídas, 2 con trabajador, 3 exitosas, 2 marcadas, 0 registradas');
 eq([f(B).operaciones,f(B).registradas,f(B).con_obligacion,f(B).aplicadas,f(B).finales],[2,2,1,1,2],'B: 2 registradas, 1 con obligación y aplicación, 2 finales');
 eq([f(C).operaciones,f(C).registradas,f(C).vinculo_pendiente,f(C).exitosas],[3,1,1,2],'C: 1 de 3 registrada con vinculación pendiente; 2 exitosas');
 eq(f(A).tipo,'GLOBAL','Tipo del original');eq(f(A).semana,36,'Semana del contexto');
 eq(r.totales,{archivos:4,pendientes:2,operaciones_sin_registrar:5},'Totales: 2 originales pendientes (A y C) con 5 operaciones sin registrar; el ERROR no cuenta');
 r=await P({obra_id:O,anio:2026,periodicidad:'SEMANAL',solo_pendientes:true});
 eq(r.filas.map(x=>x.id).sort(),[A,C].sort(),'solo_pendientes: A y C');
 r=await P({obra_id:O,anio:2026,periodicidad:'QUINCENAL'});eq(r.filas.length,0,'Otra periodicidad: sin filas');
 await assert.rejects(P({obra_id:O,anio:1999,periodicidad:'SEMANAL'}),/Revisa año y periodicidad/);n++;
 // PROPUESTA (parche): un original con pagos registrados ya no vuelve a LEIDO; uno sin pagos sí queda LEIDO.
 const prop=async(k,recs)=>(await db.query(`select public.control_importacion_bancaria('PROPUESTA',$1) r`,[{archivo_id:k,propuesta:{tipo:'INDIVIDUAL',records:recs}}])).rows[0].r.estado;
 eq(await prop(C,[rec(6),rec(7),rec(8,{estado:'PENDIENTE'})]),'PARCIAL','PROPUESTA sobre C (1 registrada): PARCIAL, no LEIDO');
 eq(await prop(B,[rec(4),rec(5)]),'APLICADO','PROPUESTA sobre B (todas finales): APLICADO');
 eq(await prop(A,[rec(1),rec(2),rec(3,{tw:null,sel:false})]),'LEIDO','PROPUESTA sobre A (sin pagos): LEIDO');
 // Idempotencia y respaldo.
 const avisos2=[];await db.exec(fs.readFileSync(MIG,'utf8'),{onNotice:x=>avisos2.push(x.message)});
 ok(avisos2.some(a=>/ya aplicada/.test(a))&&avisos2.some(a=>/0 original\(es\) LEIDO/.test(a)),'Segunda aplicación: ya aplicada y sin cambios');
 const resp=(await db.query(`select md5,md5_nuevo,definicion from platinum_internal.migracion_respaldo_funciones where migracion='20261208150000_banco_pendientes_y_estado'`)).rows;
 ok(resp.length===1&&resp[0].md5_nuevo&&resp[0].md5!==resp[0].md5_nuevo&&/estado='LEIDO',error=null/.test(resp[0].definicion),'Respaldo de la definición anterior con md5 antes y después');
 // 20261208160000: «pendiente» por transferencia exitosa sin pago; rechazadas y originales sin lectura aparte.
 const H=await archivo(8,{estado:'ARCHIVADO',recs:[],creado:'2026-12-01T18:00:00Z'});
 const I=await archivo(9,{recs:[rec(12),rec(13,{estado:'RECHAZADO'})],creado:'2026-11-30T18:00:00Z'});await resol(I,1,'CONCILIADO',{ob:true,ap:true});
 await db.exec(fs.readFileSync(MIG2,'utf8'));await db.exec(fs.readFileSync(MIG2,'utf8'));n++; // idempotente
 r=await P({obra_id:O,anio:2026,periodicidad:'SEMANAL'});
 eq([f(A).exitosas_sin_registrar,f(A).rechazadas,f(A).pendiente],[3,0,true],'A: 3 exitosas sin registrar → pendiente');
 eq([f(C).exitosas_sin_registrar,f(C).rechazadas,f(C).pendiente],[1,1,true],'C: 1 exitosa sin registrar y 1 pendiente en el banco (no es pago)');
 eq([f(B).exitosas_sin_registrar,f(B).pendiente],[0,false],'B: todo registrado → no pendiente');
 eq([f(I).operaciones,f(I).registradas,f(I).rechazadas,f(I).exitosas_sin_registrar,f(I).pendiente],[2,1,1,0,false],'I: registrada + rechazada por el banco → ya no queda pendiente para siempre');
 eq([f(H).sin_lectura,f(H).pendiente],[true,true],'H: original guardado sin leer → pendiente de lectura');
 eq([f(D).pendiente],[false],'D: ERROR no se cuenta como pendiente');
 eq(r.totales,{archivos:6,pendientes:3,operaciones_sin_registrar:4,rechazadas:2,sin_lectura:1},'Totales por transferencia exitosa: A, C y H pendientes; 4 sin registrar; 2 rechazadas; 1 sin lectura');
 r=await P({obra_id:O,anio:2026,periodicidad:'SEMANAL',solo_pendientes:true});
 eq(r.filas.map(x=>x.id).sort(),[A,C,H].sort(),'solo_pendientes usa la nueva marca: A, C y H (I queda fuera)');
 const anon2=(await db.query(`select has_function_privilege('anon','public.control_importacion_pendientes(jsonb)','execute') a`)).rows[0].a;ok(anon2===false,'anon sigue sin EXECUTE tras reemplazar');
 // Permisos: sin sesión no se consulta; anon no puede ejecutar.
 await db.exec('delete from auth.sesion');await assert.rejects(P({obra_id:O,anio:2026,periodicidad:'SEMANAL'}),/Inicia sesión/);n++;
 const anon=(await db.query(`select has_function_privilege('anon','public.control_importacion_pendientes(jsonb)','execute') a`)).rows[0].a;ok(anon===false,'anon sin EXECUTE');
 console.log(`PASS banco pendientes (servidor): ${n} comprobaciones (avance por original con estados separados, pendiente por transferencia exitosa, guarda de producción, PROPUESTA sin regresar a LEIDO, corrección idempotente, permisos).`);
}finally{await db.close();}})().catch(e=>{console.error('FAIL banco pendientes:',e.message);process.exit(1);});
