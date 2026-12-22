// Concepto de un recibo por el pago de su semana (22/12/2026, servidor). NOI timbra algunos finiquitos como nómina ordinaria
// con sólo vacaciones y prima vacacional: el original no declara su concepto. Se toma del pago de la misma persona, centro y
// semana por el neto exacto (conciliación NOI con archivo o cheque físico no cancelado), el criterio de concepto_fiscal_contexto.
// Sólo el XML timbrado se resuelve por el pago (el PDF toma el de su XML en el cliente); con pago para el RFC, un error de
// identidad, UUID o emisor sale con su motivo real, y la marca de CONTEXTO coincide con el resolvedor (nunca se repite).
// La lista del periodo (CONTEXTO) calcula marcas y evidencia fiscal en conjunto (20261222150000): mismo resultado por original.
// PostgreSQL WASM local con datos ficticios; requiere las migraciones privadas 20261222120000/150000 y las copias privadas de las
// funciones de producción (si faltan: ALCANCE PÚBLICO y sale con 0).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..');
const mig=path.join(raiz,'supabase/migrations/20261222120000_recibos_concepto_pago_semana.sql');
const mig2=path.join(raiz,'supabase/migrations/20261222150000_recibos_contexto_conjunto.sql');
const fx=path.join(raiz,'work/fixtures_privadas/concepto_pago');
const FIX=['cfc','sintimbre','percontexto','legado','validar','validar_cierre','rectificar','libre'];
if(!fs.existsSync(mig)||!fs.existsSync(mig2)||FIX.some(x=>!fs.existsSync(path.join(fx,x+'.sql')))){
 console.log('ALCANCE PÚBLICO concepto por pago de la semana: requiere las migraciones privadas 20261222120000/150000 y las copias privadas de las funciones.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require(path.join(raiz,'scripts/node_modules/@electric-sql/pglite')));}
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const U='10000000-0000-4000-8000-000000000001',O1='20000000-0000-4000-8000-000000000001',O2='20000000-0000-4000-8000-000000000002';
const W=i=>'30000000-0000-4000-8000-0000000000'+String(i).padStart(2,'0');
const UU=i=>'AAAAAAAA-BBBB-4CCC-8DDD-0000000000'+String(i).padStart(2,'0');
const EMP='EMP900101AA1',EMPJ='JIR900101BB2';
const RFC=i=>'PRUE9001'+String(i).padStart(2,'0')+'AB1';
const S38={semana:'38',desde:'2026-12-14',hasta:'2026-12-20',periodicidad:'SEMANAL',empresa_codigo:'PLATINUM'};
const PROD={libre:'2cc7bc8af01351360ac41e601c455aca',rect:'c7ba6050de6ec2d3bb9d81e29f06d9a0',validar:'077b06082c12ba94f996f5e426559bd9'};
const NUEVAS=['platinum_internal.recibo_libre_validar_concepto(uuid,jsonb,jsonb)','platinum_internal.recibo_conceptos_por_pago(uuid,jsonb,jsonb)','platinum_internal.recibo_concepto_vigente(uuid,jsonb)',
 'platinum_internal.recibo_concepto_sin_pago(jsonb)','platinum_internal.recibo_concepto_pago(uuid,uuid,integer,numeric)','platinum_internal.recibo_concepto_pago_rfc(uuid,text,integer,numeric)'];
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema platinum_internal;create schema storage;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
 create table public.app_usuarios(user_id uuid,activo boolean,puede_escribir boolean);
 create function public.app_registrado() returns boolean language sql stable security definer set search_path to '' as $$select exists(select 1 from public.app_usuarios u where u.user_id=(select auth.uid()) and u.activo)$$;
 create function public.app_puede_escribir() returns boolean language sql stable security definer set search_path to '' as $$select exists(select 1 from public.app_usuarios u where u.user_id=(select auth.uid()) and u.activo and u.puede_escribir)$$;
 create function platinum_internal.autorizar(p_obra uuid,p_escritura boolean default false) returns void language plpgsql stable set search_path to '' as $$
  begin if (select auth.uid()) is null or (p_escritura and not public.app_puede_escribir()) then raise exception 'Sin permiso' using errcode='42501';end if;end$$;
 create table public.config(clave text primary key,valor jsonb);
 create table public.obras(id uuid primary key,nombre text,empresa_codigo text);
 create table public.trabajadores(id uuid primary key,obra_id uuid,nombres text,primer_apellido text,segundo_apellido text,rfc text,curp text,nss text,no_trab int,estatus text);
 create table public.documentos(id uuid primary key default gen_random_uuid(),trabajador_id uuid,obra_id uuid,categoria text,subtipo text,semana text,fecha_doc date,archivo text,
  nombre_archivo text,anulado boolean default false,subido_por text,hash text,cfdi_uuid text,cfdi_total numeric,nomina_tipo text,cfdi_fecha_pago date,periodo_inicio date,periodo_fin date,mime_type text);
 create unique index ux_doc_uuid on public.documentos(upper(cfdi_uuid)) where cfdi_uuid is not null and not coalesce(anulado,false);
 create view platinum_internal.documentos_fiscales as select * from public.documentos;
 create table public.control_cierres_nomina(id uuid primary key default gen_random_uuid(),obra_id uuid,semana int,periodo text,estado text,snapshot jsonb,archivo_noi text,created_at timestamptz default now());
 create table public.control_conciliacion_noi(id uuid primary key default gen_random_uuid(),cierre_id uuid,obra_id uuid,trabajador_id uuid,tipo_calculo text,monto_noi numeric);
 create table public.cheques(id uuid primary key default gen_random_uuid(),obra_id uuid,trabajador_id uuid,semana text,importe numeric,eliminado boolean default false,tipo_pago text,estatus text,num_cheque text,consecutivo text);
 create table public.historial_laboral_efectivo(trabajador_id uuid,obra_id uuid);
 create table platinum_internal.archivo_recibo_periodo(id uuid primary key default gen_random_uuid(),cierre_id uuid,obra_id uuid,trabajador_id uuid,actor_id uuid,ruta text unique,huella text,
  formato text,uuid_fiscal text,datos jsonb,solo_revision boolean default false,documento_id uuid,estado text not null default 'RECIBIENDO',creado_en timestamptz default now(),finalizado_en timestamptz,
  contexto jsonb,revisiones jsonb not null default '[]');
 create unique index archivo_recibo_libre_huella on platinum_internal.archivo_recibo_periodo(obra_id,huella) where cierre_id is null;
 create table platinum_internal.archivo_recibo_vinculos(archivo_id uuid,cierre_id uuid,actor_id uuid,creado_en timestamptz,primary key(archivo_id,cierre_id));
 create table platinum_internal.periodos_nomina(id uuid primary key default gen_random_uuid(),obra_id uuid,empresa_codigo text,ejercicio int,periodicidad text,numero_noi int,clase text,desde date,hasta date,fecha_pago date,clave_operativa int,procedencia jsonb);
 create table storage.objects(bucket_id text,name text,metadata jsonb);
 create function public.norm_semana(p_semana text) returns integer language sql immutable as $$select nullif(regexp_replace(coalesce(p_semana,''),'\\D','','g'),'')::int$$;
 create function platinum_internal.recibo_contexto(o uuid,c jsonb) returns jsonb language sql as $$select c$$;
 create function platinum_internal.contextos_nomina_equivalentes(a jsonb,b jsonb) returns boolean language sql as $$select a->>'semana' is not distinct from b->>'semana' and a->>'periodicidad' is not distinct from b->>'periodicidad'$$;
 create function platinum_internal.recibo_contexto_de_fechas(o uuid,c jsonb,d1 date,d2 date) returns jsonb language sql as $$select null::jsonb$$;
 create function platinum_internal.recibo_ciclo_documental(t uuid,o uuid,a date,b date,i date) returns jsonb language sql stable as $$select '{"pendiente":false}'::jsonb$$;
 grant usage on schema public,auth,platinum_internal to authenticated,anon;`);
 for(const x of FIX)await db.exec(fs.readFileSync(path.join(fx,x+'.sql'),'utf8'));
 const md5=async f=>(await db.query(`select md5(prosrc) h from pg_proc where oid=$1::regprocedure`,[f])).rows[0]?.h;
 ok(await md5('platinum_internal.control_recibo_libre(text,jsonb)')===PROD.libre,'copia local de control_recibo_libre idéntica a producción');
 ok(await md5('platinum_internal.periodos_rectificar_archivos(uuid,jsonb)')===PROD.rect,'copia local de periodos_rectificar_archivos idéntica a producción');
 ok(await md5('platinum_internal.recibo_libre_validar(uuid,jsonb,jsonb)')===PROD.validar,'copia local del validador idéntica a producción');
 // Original de la lectura sin el ajuste: para comparar resultados (mismo motivo en lo que no se resuelve).
 await db.exec(`create schema base;`+fs.readFileSync(path.join(fx,'libre.sql'),'utf8').replace('platinum_internal.control_recibo_libre(','base.control_recibo_libre('));
 await db.exec(fs.readFileSync(mig,'utf8'));
 const h1={libre:await md5('platinum_internal.control_recibo_libre(text,jsonb)'),rect:await md5('platinum_internal.periodos_rectificar_archivos(uuid,jsonb)')};
 await db.exec(fs.readFileSync(mig,'utf8'));
 ok(h1.libre!==PROD.libre&&h1.rect!==PROD.rect,'migración aplicada a ambas funciones');
 eq({libre:await md5('platinum_internal.control_recibo_libre(text,jsonb)'),rect:await md5('platinum_internal.periodos_rectificar_archivos(uuid,jsonb)')},h1,'reaplicar no cambia nada');
 // Comprobación por original (primera versión): se conserva fuera de producción para comparar la lista en conjunto fila por fila.
 const UNO='recibo_concepto_por_pago(uuid,uuid,jsonb,jsonb)';
 await db.exec((await db.query(`select pg_get_functiondef('platinum_internal.${UNO}'::regprocedure) d`)).rows[0].d.replace('platinum_internal.recibo_concepto_por_pago(','base.recibo_concepto_por_pago('));
 await db.exec(fs.readFileSync(mig2,'utf8'));
 const h2={libre:await md5('platinum_internal.control_recibo_libre(text,jsonb)'),concepto:await md5('platinum_internal.recibo_libre_validar_concepto(uuid,jsonb,jsonb)')};
 await db.exec(fs.readFileSync(mig2,'utf8'));
 eq({libre:await md5('platinum_internal.control_recibo_libre(text,jsonb)'),concepto:await md5('platinum_internal.recibo_libre_validar_concepto(uuid,jsonb,jsonb)')},h2,'reaplicar la lista en conjunto no cambia nada');
 ok(h2.libre!==h1.libre,'CONTEXTO ajustado');Object.assign(h1,{libre:h2.libre});
 eq((await db.query(`select to_regprocedure('platinum_internal.${UNO}') f`)).rows[0].f,null,'la comprobación por original ya no existe en el servidor');
 ok(await md5('platinum_internal.recibo_libre_validar(uuid,jsonb,jsonb)')===PROD.validar,'el validador vigente no se modifica');
 const defLibre=(await db.query(`select pg_get_functiondef('platinum_internal.control_recibo_libre(text,jsonb)'::regprocedure) d`)).rows[0].d;
 eq((defLibre.match(/recibo_libre_validar_concepto\(/g)||[]).length,2,'LECTURA y REGISTRAR usan el validador con concepto por pago');
 ok((defLibre.match(/recibo_conceptos_por_pago\(/g)||[]).length===1&&!/revisiones/.test(defLibre.slice(defLibre.indexOf('with base as'),defLibre.indexOf("return jsonb_build_object('contexto',ctx"))),'CONTEXTO calcula las marcas una vez y no lee el historial de cada original');
 ok(!/recibo_libre_validar\(o,ctx,d\)/.test(defLibre),'ninguna llamada directa al validador anterior en control_recibo_libre');
 for(const f of NUEVAS)
  for(const rol of ['authenticated','anon'])ok(!(await db.query(`select has_function_privilege($1,$2,'execute') p`,[rol,f])).rows[0].p,'sin ejecución directa para '+rol+': '+f);
 // Imprime md5 esperados para cotejar producción tras aplicar.
 const esperados={...h1};for(const f of NUEVAS)esperados[f.split('.')[1].split('(')[0]]=await md5(f);console.log('md5 esperados',JSON.stringify(esperados));

 // ---------- Datos ficticios ----------
 await db.query(`insert into public.config values('empresa_PLATINUM',$1),('empresa_JIRE',$2)`,[JSON.stringify({rfc:EMP}),JSON.stringify({rfc:EMPJ})]);
 await db.query(`insert into public.obras values($1,'CENTRO UNO','PLATINUM'),($2,'CENTRO DOS','JIRE')`,[O1,O2]);
 await db.query(`insert into public.app_usuarios values($1,true,true)`,[U]);
 for(let i=1;i<=12;i++)await db.query(`insert into public.trabajadores values($1,$2,'PERSONA','FICTICIA',$3,$4,null,null,$5,'BAJA')`,[W(i),i===11?O2:O1,'N'+i,RFC(i),100+i]);
 // 13/14: misma persona fiscal en dos fichas (14 en otro centro, sin relación con éste); 17/18: dos fichas del centro con el mismo RFC.
 for(const [i,o,rfc,curp] of [[13,O1,RFC(13)],[14,O2,RFC(13)],[15,O1,RFC(15)],[16,O1,RFC(16)],[17,O1,RFC(17)],[18,O1,RFC(17)],[19,O1,RFC(19),'PRUC900101HHGXXX09']])
  await db.query(`insert into public.trabajadores values($1,$2,'PERSONA','FICTICIA',$3,$4,$5,null,$6,'BAJA')`,[W(i),o,'N'+i,rfc,curp||null,100+i]);
 const C38=(await db.query(`insert into public.control_cierres_nomina(obra_id,semana,periodo,estado,snapshot,archivo_noi) values($1,38,'SEMANAL','ABIERTO',$2,'noi.xlsx') returning id`,
  [O1,JSON.stringify({desde:'2026-12-14',hasta:'2026-12-20',items:[1,2,3,4,5,6,7,8,9,10,12].map(i=>({trabajador_id:W(i),tipo:i===2?'NOMINA':'FINIQUITO'}))})])).rows[0].id;
 const CJ=(await db.query(`insert into public.control_cierres_nomina(obra_id,semana,periodo,estado,snapshot,archivo_noi) values($1,38,'SEMANAL','ABIERTO',$2,'noi.xlsx') returning id`,
  [O2,JSON.stringify({desde:'2026-12-14',hasta:'2026-12-20',items:[{trabajador_id:W(11),tipo:'FINIQUITO'}]})])).rows[0].id;
 const noi=(o,c,i,t,m)=>db.query(`insert into public.control_conciliacion_noi(cierre_id,obra_id,trabajador_id,tipo_calculo,monto_noi) values($1,$2,$3,$4,$5)`,[c,o,W(i),t,m]);
 const cheque=(i,t,e,m,num)=>db.query(`insert into public.cheques(obra_id,trabajador_id,semana,importe,tipo_pago,estatus,num_cheque,consecutivo) values($1,$2,'S38',$3,$4,$5,$6,$6)`,[O1,W(i),m,t,e,num]);
 await noi(O1,C38,1,'FINIQUITO',1234.56);           // 1: finiquito por NOI
 await noi(O1,C38,2,'NOMINA',600);                  // 2: NOI de otro importe
 await noi(O1,C38,3,'FINIQUITO',700);await cheque(3,'CHEQUE','EXPEDIDO',700,'501');   // 3: fuentes contradictorias
 await cheque(4,'FINIQUITO','EXPEDIDO',800,'502');  // 4: sólo cheque físico expedido
 await cheque(5,'FINIQUITO','PENDIENTE',900,null);  // 5: cheque sin expedir (no cuenta)
 await noi(O1,C38,6,'NOMINA',0);                    // 6: neto 0
 await noi(O1,C38,7,'FINIQUITO',450.5);             // 7: registro directo de una lectura anterior
 await noi(O1,C38,9,'FINIQUITO',333.33);            // 9: UUID ya registrado como NOMINA
 await noi(O2,CJ,11,'FINIQUITO',1200);              // 11: centro JIRE
 await noi(O1,C38,12,'FINIQUITO',515.15);           // 12: rectificación de periodo
 await cheque(14,'FINIQUITO','EXPEDIDO',650,'503'); // 14: pago de otra ficha con el mismo RFC que 13
 await cheque(15,'FINIQUITO','CANCELADO',640,'504');// 15: sólo un cheque cancelado
 await noi(O1,C38,16,'FINIQUITO',610);              // 16: el pago cambia después de resolver
 await noi(O1,C38,17,'FINIQUITO',620);              // 17/18: dos fichas con el RFC
 await noi(O1,C38,19,'FINIQUITO',630);              // 19: CURP del original distinta a la ficha

 const como=async u=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(u?{sub:u,role:'authenticated',email:'qa@example.test'}:{})]);};
 await como(U);
 let hseq=0;const huella=()=>(++hseq).toString(16).padStart(64,'a');
 const rpc=async(accion,datos,o=O1,fn='platinum_internal.control_recibo_libre')=>(await db.query(`select ${fn}($1,$2) r`,[accion,JSON.stringify({obra_id:o,contexto:S38,...datos})])).rows[0].r;
 const fila=async id=>(await db.query(`select * from platinum_internal.archivo_recibo_periodo where id=$1`,[id])).rows[0];
 const subir=async(formato,o=O1,ctx=S38)=>{const h=huella();
  const a=await rpc('INICIAR',{contexto:ctx,archivo:{nombre:'r'+hseq+'.'+formato.toLowerCase(),tamano:'10',formato,huella:h}},o);
  await db.query(`insert into storage.objects values('expedientes',$1,'{"size":"10"}')`,[a.ruta]);
  await rpc('RECIBIDO',{contexto:ctx,archivo_id:a.id},o);return a.id;};
 const lect=(i,neto,extra={})=>({desde:'2026-12-14',hasta:'2026-12-20',pago:'2026-12-20',rfc:RFC(i),emisor:EMP,neto,concepto:'POR_CLASIFICAR',tipo_nomina:'O',
  concepto_regla:'2026-12-15',concepto_detalle:'TipoNomina O · 001 VACACIONES 1004.91 · 021 PRIMA VACACIONAL 251.23',...extra});
 const leer=async(id,l,o=O1,ctx=S38)=>rpc('LECTURA',{contexto:ctx,archivo_id:id,lectura:l},o);
 const base=async(id,l,o=O1,legible)=>{await db.exec('begin');try{return await rpc('LECTURA',{archivo_id:id,lectura:legible?{...l,concepto:'NOMINA'}:l},o,'base.control_recibo_libre');}finally{await db.exec('rollback');}};
 // La lista en conjunto da, original por original, lo mismo que la comprobación individual y la evidencia fiscal de cada documento.
 const mismas=async(ctx,donde)=>{const uno=(await db.query(`select a.id,case when a.formato='XML' and a.documento_id is null then base.recibo_concepto_por_pago(a.obra_id,a.trabajador_id,a.contexto,a.datos) else false end marca,
   (a.formato='XML' and a.documento_id is not null and a.uuid_fiscal is not null and exists(select 1 from platinum_internal.documentos_fiscales x where x.id=a.documento_id and x.categoria='CFDI_NOMINA' and not coalesce(x.anulado,false)
    and (x.nomina_tipo is null or x.cfdi_total is null))) fiscal from platinum_internal.archivo_recibo_periodo a where a.id=any($1::uuid[])`,[ctx.archivos.map(a=>a.id)])).rows;
  eq(ctx.archivos.map(a=>[a.id,a.concepto_por_pago,a.fiscal_pendiente]).sort(),uno.map(u=>[u.id,u.marca,u.fiscal]).sort(),'lista en conjunto = comprobación individual: '+donde);
  return uno;};
 const leerError=async(id,l)=>{const r=await leer(id,l);return r.motivo;};

 // 1. Finiquito timbrado como nómina ordinaria: XML y PDF del mismo UUID se resuelven por la conciliación NOI.
 const x1=await subir('XML'),p1=await subir('PDF');
 const l1=lect(1,'1234.56',{uuid:UU(1)});
 const b1=await base(x1,{...l1,formato:'XML'});eq([b1.estado,b1.motivo],['REVISAR','Concepto pendiente de lectura'],'sin el ajuste: concepto pendiente');
 const r1=await leer(x1,{...l1,formato:'XML'});
 eq([r1.estado,r1.trabajador_id,r1.concepto_resuelto?.concepto],['VALIDO',W(1),'FINIQUITO'],'XML: válido con concepto FINIQUITO por el pago de la semana');
 ok(/conciliación NOI/.test(r1.concepto_resuelto.concepto_fundamento)&&/no lo declara/.test(r1.concepto_resuelto.concepto_fundamento),'fundamento: fuente y original sin concepto');
 let f1=await fila(x1);
 eq([f1.datos.concepto,f1.datos.concepto_fuente.metodo,f1.datos.concepto_fuente.concepto_leido,f1.datos.resultado.estado,f1.trabajador_id,f1.estado],
  ['FINIQUITO','PAGO_DE_LA_SEMANA','POR_CLASIFICAR','VALIDO',W(1),'CONFLICTO'],'la lectura guardada conserva el concepto resuelto y su fuente');
 ok(/VACACIONES/.test(f1.datos.concepto_detalle)&&f1.datos.concepto_fuente.referencias[0].fuente==='NOI','diagnóstico del original y referencia NOI conservados');
 const lp={...l1,formato:'PDF',tipo_nomina:undefined,concepto_detalle:undefined};
 const b1p=await base(p1,lp),r0p=await leer(p1,lp);
 eq([r0p.estado,r0p.motivo,r0p.concepto_resuelto],[b1p.estado,b1p.motivo,undefined],'PDF solo: no se resuelve por el pago (toma el concepto de su XML)');
 const r1p=await leer(p1,{...lp,concepto:'FINIQUITO',concepto_fundamento:'Concepto del XML timbrado con el mismo UUID',concepto_fuente:{metodo:'XML_RESPALDO',archivo_id:x1,uuid:UU(1)}});
 eq([r1p.estado,r1p.concepto_resuelto],['VALIDO',undefined],'PDF con el concepto de su XML (respaldo del cliente): válido como hasta hoy');
 // Registro y vínculo con el cierre: el concepto guardado coincide con la obligación de la fotografía.
 const g1=await rpc('REGISTRAR',{archivo_id:x1,confirmado:true});eq(g1.estado,'ARCHIVADO','XML registrado');
 ok((await mismas(await rpc('CONTEXTO',{}),'XML registrado sin verificar')).some(u=>u.fiscal),'el XML registrado sin evidencia fiscal se marca para verificar');
 // Como hoy: el PDF espera la verificación fiscal de su XML (que también resuelve el concepto por contexto).
 const g0p=await rpc('REGISTRAR',{archivo_id:p1,confirmado:true});eq([g0p.estado,g0p.fiscal_pendiente],['CONFLICTO',true],'PDF antes de verificar su XML: espera la evidencia fiscal');
 await db.query(`update public.documentos set nomina_tipo='FINIQUITO',cfdi_total=1234.56 where upper(cfdi_uuid)=$1`,[UU(1)]);
 const g1p=await rpc('REGISTRAR',{archivo_id:p1,confirmado:true});eq(g1p.estado,'ARCHIVADO','PDF registrado tras verificar su XML');
 const d1=(await db.query(`select categoria,cfdi_uuid,semana,periodo_inicio::text pi from public.documentos where trabajador_id=$1 order by categoria`,[W(1)])).rows;
 eq(d1.map(x=>[x.categoria,x.cfdi_uuid,x.semana,x.pi]),[['CFDI_NOMINA',UU(1),'S38','2026-12-14'],['RECIBO_NOMINA',null,'S38','2026-12-14']],'dos originales en el expediente');
 const v1=await rpc('PROPONER_VINCULOS',{archivo_id:x1,cierre_id:C38});eq(v1.estado,'VINCULO_PROPUESTO','el vínculo con el cierre acepta el concepto resuelto (FINIQUITO en la fotografía)');
 const v1p=await rpc('VINCULAR',{archivo_id:p1,cierre_id:C38,confirmado:true});eq(v1p.estado,'VINCULADO','PDF vinculado al cierre');

 // 2. Sin pago que lo respalde, con fuentes contradictorias, cheque sin expedir o neto 0: sigue pendiente (mismo motivo).
 for(const [i,neto,m] of [[2,'500.00','NOI de otro importe'],[3,'700.00','NOI de finiquito y cheque de nómina'],[5,'900.00','cheque sin expedir'],[6,'0.00','neto 0']]){
  const id=await subir('XML');const l={...lect(i,neto,{uuid:UU(i)}),formato:'XML'};
  const b=await base(id,l),r=await leer(id,l);
  eq([r.estado,r.motivo,r.concepto_resuelto],[b.estado,b.motivo,undefined],'sin resolver ('+m+'): mismo resultado que antes');
  eq((await fila(id)).datos.concepto,'POR_CLASIFICAR','sin resolver ('+m+'): el concepto sigue pendiente');
 }
 // 3. Sólo cheque físico expedido por el neto exacto: resuelve.
 {const id=await subir('XML');const r=await leer(id,{...lect(4,'800.00',{uuid:UU(4)}),formato:'XML'});
  eq([r.estado,r.concepto_resuelto?.concepto],['VALIDO','FINIQUITO'],'cheque físico expedido de finiquito: resuelve');ok(/cheque físico/.test(r.concepto_resuelto.concepto_fundamento),'fundamento con cheque físico');}
 // 4. Un centavo de diferencia no resuelve.
 {const id=await subir('XML');const r=await leer(id,{...lect(1,'1234.55',{uuid:UU(21)}),formato:'XML'});eq(r.motivo,'Concepto pendiente de lectura','neto distinto por un centavo: pendiente');}
 // 5. Motivos anteriores al concepto se conservan tal cual; sin pago para el RFC, también los posteriores.
 for(const [l,m] of [[{...lect(1,'1234.56',{uuid:UU(22)}),desde:'2026-12-07',hasta:'2026-12-13'},'periodo fuera del contexto'],[{...lect(1,null,{uuid:UU(23)})},'neto ilegible'],
   [{...lect(1,'1234.56',{uuid:UU(25)}),rfc:'ZZZZ990101ZZ9'},'identidad sin ficha ni pago'],[{...lect(2,'500.00',{uuid:UU(29)}),emisor:'OTR900101AA1'},'emisor distinto sin pago']]){
  const id=await subir('XML');const b=await base(id,{...l,formato:'XML'}),r=await leer(id,{...l,formato:'XML'});
  eq([r.estado,r.motivo,'contexto_sugerido' in r],[b.estado,b.motivo,'contexto_sugerido' in b],'sin cambio de motivo: '+m);
 }
 // 5b. Con pago de la semana para el RFC, el concepto ya no detiene: sale el motivo real (el mismo que con un concepto legible).
 for(const [l,m] of [[{...lect(1,'1234.56',{uuid:UU(24)}),emisor:'OTR900101AA1'},'emisor distinto'],[lect(19,'630.00',{uuid:UU(19),curp:'PRUZ900101HHGXXX01'}),'CURP contradictoria'],
   [lect(17,'620.00',{uuid:UU(17)}),'dos fichas con el RFC'],[lect(1,'1234.56',{uuid:'NO-ES-UUID'}),'UUID inválido']]){
  const id=await subir('XML');const b=await base(id,{...l,formato:'XML'},O1,true),r=await leer(id,{...l,formato:'XML'});
  ok(b.motivo&&b.motivo!=='Concepto pendiente de lectura','motivo real con concepto legible ('+m+'): '+b.motivo);
  eq([r.estado,r.motivo,r.concepto_resuelto],[b.estado,b.motivo,undefined],'con pago: motivo real ('+m+')');
 }
 // 5c. El pago es de otra ficha con el mismo RFC (de otro centro): se dice así.
 {const id=await subir('XML');const r=await leer(id,{...lect(13,'650.00',{uuid:UU(13)}),formato:'XML'});
  eq([r.estado,r.motivo],['REVISAR','El pago de la semana con este neto es de otra ficha con el mismo RFC; revisa la identidad del original'],'pago de otra ficha: motivo explícito');}
 // 5d. Sólo un cheque cancelado: no resuelve.
 {const id=await subir('XML');const l={...lect(15,'640.00',{uuid:UU(15)}),formato:'XML'};const b=await base(id,l),r=await leer(id,l);
  eq([r.motivo,r.concepto_resuelto],[b.motivo,undefined],'cheque cancelado sin otra fuente: pendiente');}
 // 5e. El concepto tomado del pago se vuelve a comprobar (pago corregido o retirado; también si lo envía el cliente).
 {const id=await subir('XML'),l={...lect(16,'610.00',{uuid:UU(16)}),formato:'XML'};
  eq((await leer(id,l)).concepto_resuelto?.concepto,'FINIQUITO','resuelto por la conciliación');
  const guardada=()=>fila(id).then(f=>{const {resultado,...x}=f.datos;return x;});
  // Su PDF toma el concepto del XML; el servidor sólo lo acepta mientras un XML del mismo UUID lo sostenga.
  const pdf=await subir('PDF'),lpdf=c=>({...l,formato:'PDF',concepto:c,concepto_fundamento:'Concepto del XML timbrado con el mismo UUID',concepto_fuente:{metodo:'XML_RESPALDO',archivo_id:id,uuid:UU(16)}});
  eq([(await leer(pdf,lpdf('FINIQUITO'))).estado,(await leer(pdf,lpdf('NOMINA'))).motivo],['VALIDO','Concepto pendiente de lectura'],'PDF: vale el concepto que su XML tiene, no otro');
  eq((await leer(pdf,lpdf('FINIQUITO'))).estado,'VALIDO','PDF respaldado por su XML');
  const registrarPdf=async()=>{try{return (await rpc('REGISTRAR',{archivo_id:pdf,confirmado:true})).estado;}catch(x){return x.message;}};
  const marca=async()=>(await rpc('CONTEXTO',{})).archivos.find(a=>a.id===id).concepto_por_pago;
  eq(await marca(),false,'concepto del pago vigente: sin marca');
  await db.query(`update public.control_conciliacion_noi set tipo_calculo='NOMINA' where trabajador_id=$1`,[W(16)]);
  eq(await marca(),true,'el pago cambió de tipo: CONTEXTO marca el XML para revalidarlo');
  eq([await registrarPdf(),(await fila(pdf)).documento_id],['Concepto pendiente de lectura',null],'el PDF no se registra con un concepto que el pago ya no sostiene');
  const gc=await rpc('REGISTRAR',{archivo_id:id,confirmado:true}),fc=await fila(id);
  eq([gc.estado,/cambió el concepto a NOMINA/.test(gc.motivo),gc.concepto_resuelto.concepto,fc.documento_id,fc.datos.concepto,fc.datos.resultado.estado,fc.revisiones.at(-1).accion],
   ['REVISAR',true,'NOMINA',null,'NOMINA','VALIDO','CONCEPTO_POR_PAGO'],'registrar con el pago cambiado: guarda el concepto vigente, no registra y lo dice');
  eq((await db.query(`select count(*)::int n from public.documentos where upper(cfdi_uuid)=$1`,[UU(16)])).rows[0].n,0,'sin documento con el concepto cambiado');
  eq(await marca(),false,'y deja de marcarse');
  const gr=await rpc('REGISTRAR',{archivo_id:id,confirmado:true,concepto:'FINIQUITO'}),fr=await fila(id);
  eq([gr.estado,fr.documento_id,fr.revisiones.length],['REVISAR',null,fc.revisiones.length],'la misma confirmación repetida (respuesta perdida) tampoco registra ni agrega revisiones');
  eq([await registrarPdf(),(await leer(pdf,lpdf('NOMINA'))).estado],['Concepto pendiente de lectura','VALIDO'],'el PDF sigue al concepto vigente de su XML');
  const r2=await leer(id,await guardada());eq([r2.estado,r2.concepto_resuelto?.concepto,(await fila(id)).datos.concepto],['VALIDO','NOMINA','NOMINA'],'conciliación corregida: el concepto sigue al pago');
  await db.query(`update public.control_conciliacion_noi set monto_noi=0.01 where trabajador_id=$1`,[W(16)]);
  eq(await marca(),true,'el pago se retiró: CONTEXTO marca el XML');
  const datosPrevios=await guardada();
  let e3=null;try{await rpc('REGISTRAR',{archivo_id:id,confirmado:true});}catch(x){e3=x.message;}eq(e3,'Concepto pendiente de lectura','registrar con el pago retirado: no usa el concepto anterior');
  const r3=await leer(id,datosPrevios);const f3=await fila(id);
  eq([r3.motivo,f3.datos.concepto,'concepto_fuente' in f3.datos,'concepto_fundamento' in f3.datos],['Concepto pendiente de lectura','POR_CLASIFICAR',false,false],'pago retirado: vuelve a pendiente sin concepto ni fuente del pago');
  eq(await marca(),false,'tras revalidarlo deja de marcarse');
  const rp=await leer(pdf,lpdf('NOMINA')),fp=await fila(pdf);
  eq([rp.motivo,fp.datos.concepto,'concepto_fuente' in fp.datos],['Concepto pendiente de lectura','POR_CLASIFICAR',false],'sin el pago, el PDF queda pendiente y sin el concepto de su XML');
  const forjado=await leer(id,{...datosPrevios,concepto:'FINIQUITO',concepto_fuente:{metodo:'PAGO_DE_LA_SEMANA',referencias:[{fuente:'NOI'}]}});
  eq([forjado.motivo,(await fila(id)).datos.concepto],['Concepto pendiente de lectura','POR_CLASIFICAR'],'un concepto «del pago» enviado por el cliente no se acepta sin pago');
 }
 // 6. Concepto legible: el resultado es exactamente el de antes.
 {const id=await subir('XML');const l={...lect(2,'600.00',{uuid:UU(26)}),concepto:'NOMINA',formato:'XML'};const b=await base(id,l),r=await leer(id,l);
  eq(r,{...b},'concepto legible: idéntico al validador anterior');}
 // 7. Quincena: no se resuelve por pago semanal.
 {const Q={...S38,semana:null,periodicidad:'QUINCENAL',quincena:2,mes:12};const id=await subir('XML',O1,Q);
  const r=await leer(id,{...lect(1,'1234.56',{uuid:UU(27)}),formato:'XML'},O1,Q);eq(r.motivo,'Concepto pendiente de lectura','quincena: sigue pendiente');}
 // 8. Lectura anterior a la regla (hecha con la función de producción): CONTEXTO la marca, y REGISTRAR la resuelve y guarda
 // concepto, persona y revisión antes de registrar.
 {const id=await subir('XML'),l={...lect(7,'450.50',{uuid:UU(7)}),formato:'XML'};
  await rpc('LECTURA',{archivo_id:id,lectura:l},O1,'base.control_recibo_libre');
  const f0=await fila(id);eq([f0.trabajador_id,f0.uuid_fiscal,f0.datos.resultado.motivo],[null,UU(7),'Concepto pendiente de lectura'],'lectura anterior: sin persona y con UUID');
  const pdf=await subir('PDF');await leer(pdf,{...l,formato:'PDF'});
  const otro=await subir('XML'),l2={...lect(2,'500.00',{uuid:UU(28)}),formato:'XML'};await leer(otro,l2);
  const ctx=await rpc('CONTEXTO',{});const por=k=>ctx.archivos.find(a=>a.id===k);
  eq([por(id).concepto_por_pago,por(otro).concepto_por_pago,por(x1).concepto_por_pago,por(pdf).concepto_por_pago],[true,false,false,false],'CONTEXTO marca sólo el XML que un pago de su semana ya resuelve');
  const g=await rpc('REGISTRAR',{archivo_id:id,confirmado:true});eq(g.estado,'ARCHIVADO','registro directo de una lectura anterior');
  const f=await fila(id);eq([f.datos.concepto,f.datos.resultado.estado,f.datos.concepto_fuente.metodo,f.trabajador_id],['FINIQUITO','VALIDO','PAGO_DE_LA_SEMANA',W(7)],'su lectura guarda el concepto resuelto y la persona');
  eq(f.revisiones.map(x=>x.accion),['LECTURA','CONCEPTO_POR_PAGO','REGISTRAR'],'revisión del concepto antes del registro');
  eq((await db.query(`select trabajador_id from public.documentos where id=$1`,[f.documento_id])).rows[0].trabajador_id,W(7),'el documento queda con la persona validada');
  eq((await rpc('PROPONER_VINCULOS',{archivo_id:id,cierre_id:C38})).estado,'VINCULO_PROPUESTO','y se puede vincular al cierre');
  // REGISTRAR sin pago sigue rechazando con el mismo motivo.
  let e=null;try{await rpc('REGISTRAR',{archivo_id:otro,confirmado:true});}catch(x){e=x.message;}eq(e,'Concepto pendiente de lectura','registrar sin pago: mismo rechazo');
 }
 // 9. UUID ya registrado con otro concepto: el conflicto se informa con el concepto resuelto.
 {await db.query(`insert into public.documentos(obra_id,trabajador_id,categoria,cfdi_uuid,cfdi_total,nomina_tipo,periodo_inicio,periodo_fin,semana) values($1,$2,'CFDI_NOMINA',$3,333.33,'NOMINA','2026-12-14','2026-12-20','S38')`,[O1,W(9),UU(9)]);
  const id=await subir('XML');const r=await leer(id,{...lect(9,'333.33',{uuid:UU(9)}),formato:'XML'});
  eq([r.estado,r.motivo,r.concepto_resuelto?.concepto],['CONFLICTO','UUID con datos distintos al CFDI ya registrado; original conservado.','FINIQUITO'],'conflicto de UUID visible');
  const n0=(await fila(id)).revisiones.length;for(let k=0;k<3;k++)eq((await rpc('REGISTRAR',{archivo_id:id,confirmado:true,concepto:'FINIQUITO'})).estado,'CONFLICTO','registrar con conflicto no registra');
  eq((await fila(id)).revisiones.length,n0,'registrar sin cambios no agrega revisiones');}
 ok((await mismas(await rpc('CONTEXTO',{}),'pago que cambió, fuentes contradictorias y cheques')).length>10,'lista completa comparada');
 // 10. Centro JIRE (validador vigente con ciclo documental).
 {const J={...S38,empresa_codigo:'JIRE'};const id=await subir('XML',O2,J);
  const r=await leer(id,{...lect(11,'1200.00',{uuid:UU(11),emisor:EMPJ}),formato:'XML'},O2,J);
  eq([r.estado,r.trabajador_id,r.concepto_resuelto?.concepto,!!r.ciclo],['VALIDO',W(11),'FINIQUITO',true],'JIRE: resuelto con su ciclo documental');}
 // 11. Rectificación de periodo (calendario NOI): guarda el concepto resuelto.
 {const P=(await db.query(`insert into platinum_internal.periodos_nomina(obra_id,empresa_codigo,ejercicio,periodicidad,numero_noi,clase,desde,hasta,fecha_pago,clave_operativa,procedencia)
   values($1,'PLATINUM',2026,'SEMANAL',50,'ORDINARIA','2026-12-14','2026-12-20','2026-12-20',38,'{"fuente":"QA"}') returning *`,[O1])).rows[0];
  const ant={semana:'37',desde:'2026-12-07',hasta:'2026-12-13',periodicidad:'SEMANAL',empresa_codigo:'PLATINUM'};
  const id=await subir('XML',O1,ant);
  await db.query(`update platinum_internal.archivo_recibo_periodo set datos=datos||$2::jsonb||'{"resultado":{"estado":"REVISAR","motivo":"El periodo leído no corresponde al contexto elegido"}}' where id=$1`,[id,JSON.stringify({...lect(12,'515.15',{uuid:UU(12)}),formato:'XML'})]);
  const f0=await fila(id);
  const r=(await db.query(`select platinum_internal.periodos_rectificar_archivos($1,$2) r`,[O1,JSON.stringify({confirmado:true,periodo_id:P.id,archivos:[{id,huella:f0.huella,contexto_anterior:ant}]})])).rows[0].r;
  const f=await fila(id);
  eq([r.archivos[0].resultado.estado,f.datos.concepto,f.datos.resultado.concepto_resuelto.concepto,f.contexto.semana],['VALIDO','FINIQUITO','FINIQUITO',38],'rectificación: válido y concepto guardado');}
 // 12. Marca y resolvedor coinciden: toda fila marcada queda resuelta o con otro motivo tras una revalidación.
 {// Lecturas anteriores a la regla (función de producción) de casos resolubles y no resolubles por su pago.
  const casos=[[lect(19,'630.00',{uuid:UU(39),curp:'PRUZ900101HHGXXX01'}),false],[lect(17,'620.00',{uuid:UU(37)}),false],[lect(13,'650.00',{uuid:UU(33)}),false],
   [{...lect(1,'1234.56',{uuid:UU(34)}),emisor:'OTR900101AA1'},false],[lect(12,'515.15',{uuid:UU(32)}),true],[lect(2,'500.00',{uuid:UU(35)}),null],[lect(15,'640.00',{uuid:UU(36)}),null]];
  const ids=[];for(const [l] of casos){const id=await subir('XML');await rpc('LECTURA',{archivo_id:id,lectura:{...l,formato:'XML'}},O1,'base.control_recibo_libre');ids.push(id);}
  const ctx=await rpc('CONTEXTO',{}),marca=id=>ctx.archivos.find(a=>a.id===id).concepto_por_pago;
  await mismas(ctx,'casos de la marca');
  eq(ids.map(marca),casos.map(([,x])=>x!==null),'marca: con pago para el RFC (resoluble o con otro motivo); sin pago o sólo cheque cancelado, no');
  const marcadas=ctx.archivos.filter(a=>a.concepto_por_pago);
  ok(marcadas.length>=5,'hay filas marcadas para revalidar ('+marcadas.length+')');
  for(const a of marcadas){const {resultado,...l}=a.datos;const r=await leer(a.id,l);
   ok(r.concepto_resuelto||r.motivo!=='Concepto pendiente de lectura','marcada '+a.id+': resuelta o con su motivo real');
   const c=casos[ids.indexOf(a.id)];if(c)eq(!!r.concepto_resuelto&&r.estado==='VALIDO',c[1],'marcada '+a.id+': '+(r.concepto_resuelto?'resuelta':r.motivo));}
  eq((await rpc('CONTEXTO',{})).archivos.filter(a=>a.concepto_por_pago).length,0,'ninguna fila vuelve a marcarse');}
 console.log('PASS concepto por pago de la semana: '+n+' comprobaciones (copias idénticas a producción, idempotencia, permisos, NOI y cheque físico, sin cambios de motivo, registro, vínculo con el cierre, JIRE y rectificación).');
})().catch(e=>{console.error(e);process.exit(1);});
