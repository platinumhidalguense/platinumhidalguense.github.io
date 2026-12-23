// Arnés del REVISOR independiente (08/12/2026) para el flujo de comprobantes bancarios (importación bancaria 78/79).
// Sin red ni Supabase: la aplicación real (plantilla + módulos de frontend/modulos.json, armada en memoria; RV_REF=<ref git>
// arma la de esa referencia) se sirve en 127.0.0.1 y se abre en Chromium (Playwright). supabase-js es un doble cuyas llamadas
// viajan a Node, donde responden:
//  - PGlite con las COPIAS PRIVADAS de producción del flujo bancario (work/fixtures_privadas/rendimiento_conciliador 01..06):
//    banco_previo, banco_resolver y CONFIRMAR/PREVISUALIZAR/ABRIR reales ⇒ CONFIRMAR crea pagos, evidencias y aplicaciones.
//  - DOBLES del revisor (fieles al contrato descrito en las notas y pruebas, NO son producción): INICIAR/ARCHIVADO/PROPUESTA/
//    ERROR de control_importacion_bancaria (PROPUESTA con el texto exacto del ancla que parcha la migración 20261208150000) y
//    control_importacion_contexto (CONTEXTO/PERSONAS/ARCHIVOS/ANTERIORES/FUENTES sobre banco_fuentes_filtro real).
//  - La migración privada 20261208150000 (control_importacion_pendientes y PROPUESTA sin regresar a LEIDO) con la marca local.
//  - Tablas para la ficha (pagos, control_banco_resoluciones, trabajadores, cheques) traducidas a SQL; las demás vacías.
//  - Almacenamiento 'conciliacion-nomina' en memoria (registra storage.objects) y la función gemini-extract (lector
//    complementario) por fetch a /functions/v1/ con respuesta programable.
// Datos 100 % sintéticos (centro, personas, cuentas y folios ficticios). Sin el paquete privado: ALCANCE PÚBLICO.
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),vm=require('node:vm');
const {LOCAL,sinSello,clave}=require('./soporte_librerias.cjs');
const REPO=path.resolve(__dirname,'..');
const FIX=path.join(REPO,'work/fixtures_privadas/rendimiento_conciliador');
const ARCH=['01_esquema.sql','02_funciones_prod.sql','03_funciones_semanal_prod.sql','04_datos.sql','05_banco_prod.sql','06_banco_prod_b.sql'];
const MIG=path.join(REPO,'supabase/migrations/20261208150000_banco_pendientes_y_estado.sql'),MIG2=path.join(REPO,'supabase/migrations/20261208160000_banco_pendientes_exitosas.sql'),MIG3=path.join(REPO,'supabase/migrations/20261208170000_banco_previo_calendario.sql'),MIG4=path.join(REPO,'supabase/migrations/20261208180000_banco_previo_calendario_unico.sql');
const PDFJS=process.env.RV_PDFJS_DIR||'/tmp/claude-0/-home-user-platinumhidalguense-github-io/a7700ab5-01a2-5fb0-83e4-caeccb2e6306/scratchpad/pdfjs/node_modules/pdfjs-dist';
const U='00000000-0000-0000-0000-0000000000aa',U_LECTURA='00000000-0000-0000-0000-0000000000bb';
const OB='0b000000-0000-4000-8000-000000000001',OC='0c000000-0000-4000-8000-000000000001',OJ='0d000000-0000-4000-8000-000000000001';
const EMPRESA='EMPRESA FICTICIA SA DE CV';
function disponible(){return fs.existsSync(MIG)&&ARCH.every(f=>fs.existsSync(path.join(FIX,f)));}
function cargarPlaywright(){for(const p of [path.join(REPO,'scripts'),'/opt/node-tools/node_modules',process.cwd()]){try{return require(require.resolve('playwright',{paths:[p]}));}catch{}}return null;}
const wid=k=>'0e000000-0000-4000-8000-'+String(k).padStart(12,'0');
// Personas sintéticas del centro B (k, nombres, apellidos, cuenta en ficha, obligaciones {semana:importe}).
const PERSONAS=[
 [1,'ANA','LOPEZ','PEREZ','5200000000001111',{36:2000}],
 [2,'BRUNO','DIAZ','RUIZ','5200000000002222',{36:2000}],
 [3,'CARLA','GOMEZ','SOTO','5200000000003333',{36:2500}],
 [4,'DAVID','HERNANDEZ','LUNA','5200000000004444',{36:1800}],
 [5,'ELENA','MARTINEZ','VEGA','5200000000005555',{36:1700}],
 [6,'FERNANDO','RAMIREZ','CRUZ','5200000000006666',{36:3000}],
 [7,'GABRIELA','TORRES','NAVA','5200000000007777',{36:2100}],
 [8,'GABRIEL','TORRES','NAVA','5200000000007778',{36:2100}],
 [9,'HUGO','SANCHEZ','ROJAS','5200000000009999',{35:1500}],
 [10,'IRMA','CASTILLO','FLORES','5200000000001010',{36:1900}],
 [11,'JORGE','MORALES','ORTIZ','',{36:2200}],
 [12,'KARLA','REYES','SILVA','5200000000001212',{36:2300}],
 [13,'LUIS','NAVARRO','PENA','5200000000001313',{36:1600}],
 [14,'MONICA','FLORES','DIAZ','5200000000001414',{36:1550}],
 [15,'NORMA','VARGAS','LEON','5200000000001515',{36:1450}],
 [16,'OSCAR','MENDEZ','RIOS','5200000000001616',{36:1350}],
 [17,'PAULA','IBARRA','CANO','5200000000001717',{36:1250}],
 // Nómina semanal real: obligación en cada semana (S34, S35 y S36) de la misma persona.
 [18,'RAUL','PRIETO','SOSA','5200000000001818',{34:1800,35:1800,36:1800}],
 [19,'SARA','QUIROZ','TAPIA','5200000000001919',{34:1900,35:1900,36:1900}],
 // Exploratoria (3.ª vuelta): nómina semanal con importes distintos, pago tardío, lunes siguiente y obligación única en otra semana.
 [20,'TOMAS','URIBE','VALDEZ','5200000000002020',{34:1700,35:1750,36:1800}],
 [21,'ULISES','VEGA','WONG','5200000000002121',{34:1600,35:1600,36:1600}],
 [22,'VERONICA','ZAMORA','ARIAS','5200000000002323',{34:2000,35:2000,36:2000}],
 [23,'WALTER','BRAVO','CORTES','5200000000002424',{35:1500,36:1700}],
 [24,'XIMENA','DURAN','ESPINO','5200000000002525',{34:1400,35:1400,36:1400}],
 [25,'YOLANDA','FARIAS','GIL','5200000000002626',{34:1300,35:1300}],
 [26,'ZOE','GARZA','HUERTA','5200000000002727',{35:1450}]];
// 60 personas para el global largo S35 (paginación, tramos y registro en lote).
for(let i=1;i<=60;i++)PERSONAS.push([100+i,'PERSONA LOTE '+['UNO','DOS','TRES','CUATRO','CINCO','SEIS'][i%6],'APELLIDO'+String.fromCharCode(65+(i%26))+String.fromCharCode(65+((i*7)%26)),'SEGUNDO'+i,'52000000000'+String(10000+i),{35:1000+i}]);
const persona=k=>{const p=PERSONAS.find(x=>x[0]===k);return {k,id:wid(k),nombres:p[1],ap1:p[2],ap2:p[3],nombre:[p[1],p[2],p[3]].join(' '),cuenta:p[4],obligaciones:p[5]};};
const semDesde=s=>{const d=new Date(Date.UTC(2026,2,30)+(s-1)*7*864e5);return d.toISOString().slice(0,10);};
const semHasta=s=>{const d=new Date(Date.UTC(2026,2,30)+((s-1)*7+6)*864e5);return d.toISOString().slice(0,10);};

// ------------------------------------------------------------------ dobles SQL (contrato) y datos sintéticos
const DOBLE_BANCARIA=String.raw`
alter function public.control_importacion_bancaria(text,jsonb) rename to control_importacion_bancaria_copia;
alter function public.control_importacion_bancaria_copia(text,jsonb) set schema platinum_internal;
create or replace function public.control_importacion_bancaria(p_accion text,p_datos jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to '' as $function$
#variable_conflict use_column
-- DOBLE DEL REVISOR (no es producción): INICIAR/ARCHIVADO/PROPUESTA/ERROR según el contrato; lo demás, copia de producción.
declare j jsonb:=coalesce(p_datos,'{}');a public.control_importaciones_bancarias;o public.obras;datos jsonb;ctx jsonb;padre uuid;
begin
 if auth.uid() is null or not public.app_registrado() then raise exception 'Inicia sesión con acceso operativo' using errcode='42501';end if;
 if p_accion='INICIAR' then
  select * into strict o from public.obras where id=(j->>'obra_id')::uuid;
  perform platinum_internal.pagos_permiso(o.id,true);
  ctx:=j->'contexto';
  if ctx is null or coalesce(nullif(ctx->>'anio','')::int,0) not between 2020 and 2100 or coalesce(ctx->>'periodicidad','') not in('SEMANAL','QUINCENAL') then
   raise exception 'Contexto bancario incompleto: año y periodicidad' using errcode='22023';end if;
  if coalesce(j->>'sha256','')!~'^[0-9a-f]{64}$' then raise exception 'Huella del original inválida' using errcode='22023';end if;
  padre:=nullif(j->>'padre_id','')::uuid;
  if padre is not null and not exists(select 1 from public.control_importaciones_bancarias x where x.id=padre and x.obra_id=o.id) then raise exception 'Original padre de otro centro';end if;
  perform pg_advisory_xact_lock(hashtextextended('banco_original:'||o.id||':'||(j->>'sha256'),102001));
  select * into a from public.control_importaciones_bancarias x where x.obra_id=o.id and x.sha256=j->>'sha256' order by x.created_at limit 1;
  if a.id is not null then return to_jsonb(a);end if;
  insert into public.control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,padre_id,paginas,estado,propuesta,revision,creado_por)
  values(gen_random_uuid(),o.id,o.empresa_codigo,ctx,left(coalesce(j->>'nombre','original.pdf'),200),j->>'sha256','bancos-historicos/'||o.id||'/'||(j->>'sha256')||'.pdf',
   nullif(j->>'tamano','')::int,coalesce(j->>'mime','application/pdf'),padre,
   case when jsonb_typeof(j->'paginas')='array' then array(select jsonb_array_elements_text(j->'paginas')::int) end,'SUBIENDO','{}'::jsonb,1,auth.uid()) returning * into a;
  return to_jsonb(a);
 end if;
 if p_accion in('ARCHIVADO','PROPUESTA','ERROR') then
  select * into strict a from public.control_importaciones_bancarias where id=(j->>'archivo_id')::uuid;
  select * into strict o from public.obras where id=a.obra_id;
  perform platinum_internal.pagos_permiso(o.id,true);
  select * into a from public.control_importaciones_bancarias where id=a.id for update;
  if p_accion='ARCHIVADO' then
   if not exists(select 1 from storage.objects s where s.bucket_id='conciliacion-nomina' and s.name=a.ruta) then raise exception 'El original no está en el almacenamiento';end if;
   if a.estado='SUBIENDO' then update public.control_importaciones_bancarias set estado='ARCHIVADO',revision=revision+1,updated_at=now() where id=a.id returning * into a;end if;
   return to_jsonb(a);
  end if;
  if a.revision is distinct from(j->>'revision')::int then raise exception 'La lectura cambió en otra sesión; actualiza el archivo';end if;
  if p_accion='PROPUESTA' then
   datos:=j->'propuesta';
   if jsonb_typeof(datos->'records') is distinct from 'array' then raise exception 'Propuesta sin operaciones';end if;
   update public.control_importaciones_bancarias set propuesta=datos,estado='LEIDO',error=null,revision=revision+1,updated_at=now() where id=a.id returning * into a;
   return to_jsonb(a);
  end if;
  update public.control_importaciones_bancarias set estado='ERROR',error=left(j->>'error',500),revision=revision+1,updated_at=now() where id=a.id returning * into a;
  return to_jsonb(a);
 end if;
 return platinum_internal.control_importacion_bancaria_copia(p_accion,p_datos);
end$function$;
create or replace function public.control_importacion_contexto(p_accion text,p_datos jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to '' as $function$
-- DOBLE DEL REVISOR (no es producción): contrato de las secciones del contexto bancario.
declare j jsonb:=coalesce(p_datos,'{}');o public.obras;an int;per text;lim int;f jsonb;sem int[];r jsonb;
begin
 if auth.uid() is null or not public.app_registrado() then raise exception 'Inicia sesión con acceso operativo' using errcode='42501';end if;
 select * into o from public.obras where id=nullif(j->>'obra_id','')::uuid;if o.id is null then raise exception 'Centro no encontrado' using errcode='P0002';end if;
 perform platinum_internal.pagos_permiso(o.id,false);
 an:=nullif(j->>'anio','')::int;per:=j->>'periodicidad';
 if coalesce(an,0) not between 2020 and 2100 or coalesce(per,'') not in('SEMANAL','QUINCENAL') then raise exception 'Revisa año y periodicidad' using errcode='22023';end if;
 lim:=least(greatest(coalesce(nullif(j->>'limite','')::int,50),1),1000);
 if p_accion='CONTEXTO' then
  return jsonb_build_object('version','CONTEXTO_V2','obra_id',o.id,'empresa_codigo',o.empresa_codigo,'puede_importar',coalesce(public.app_puede_escribir(),false),
   'puede_conciliar',coalesce(platinum_internal.banco_puede_conciliar(o.id),false),'fecha_inicio',coalesce(o.semana_base,o.fecha_inicio),
   'totales',jsonb_build_object('personas',(select count(*) from public.trabajadores w where w.obra_id=o.id and not coalesce(w.eliminado,false))));
 end if;
 if p_accion='PERSONAS' then
  select coalesce(jsonb_agg(x order by x->>'id'),'[]') into r from(select jsonb_build_object('id',w.id,'nombre',concat_ws(' ',w.nombres,w.primer_apellido,w.segundo_apellido),
    'nombres',w.nombres,'primer_apellido',w.primer_apellido,'segundo_apellido',w.segundo_apellido,'numero',w.no_trab,'cuenta',w.cuenta,'clabe',w.clabe,'estatus',w.estatus,
    'mascaras_pago',coalesce((select jsonb_agg(distinct right(regexp_replace(coalesce(p.cuenta_mask,''),'\D','','g'),4)) from public.pagos p where p.trabajador_id=w.id and p.estado='EXITOSO'
      and length(regexp_replace(coalesce(p.cuenta_mask,''),'\D','','g'))>=4),'[]')) x
   from public.trabajadores w where w.obra_id=o.id and not coalesce(w.eliminado,false) and(nullif(j->>'despues','') is null or w.id::text>j->>'despues') order by w.id limit lim) z;
  return jsonb_build_object('filas',r,'siguiente',case when jsonb_array_length(r)=lim then r->(lim-1)->>'id' end);
 end if;
 if p_accion='ARCHIVOS' then
  select coalesce(jsonb_agg(x order by x->>'created_at' desc,x->>'id' desc),'[]') into r from(select jsonb_build_object('id',b.id,'nombre',b.nombre,'estado',b.estado,'revision',b.revision,
    'contexto',b.contexto,'created_at',b.created_at,'error',b.error,'sha256',b.sha256) x from public.control_importaciones_bancarias b
   where b.obra_id=o.id and b.padre_id is null and b.estado<>'SUBIENDO' and b.contexto->>'anio'=an::text and b.contexto->>'periodicidad'=per
    and(nullif(j->>'despues_id','') is null or (b.created_at,b.id)<((j->>'despues_fecha')::timestamptz,(j->>'despues_id')::uuid))
   order by b.created_at desc,b.id desc limit lim) z;
  return jsonb_build_object('filas',r,'siguiente',case when jsonb_array_length(r)=lim then jsonb_build_object('despues_fecha',r->(lim-1)->>'created_at','despues_id',r->(lim-1)->>'id') end);
 end if;
 if p_accion='ANTERIORES' then
  perform platinum_internal.pagos_permiso(o.id,true);
  select coalesce(jsonb_agg(x order by x->>'created_at' desc,x->>'id' desc),'[]') into r from(select jsonb_build_object('id',c.id,'nombre',c.nombre,'ruta',c.ruta,'sha256',c.sha256,'estado',c.estado,'created_at',c.created_at) x
   from public.archivos_conciliacion_nomina c where c.obra_id=o.id and c.etapa=2 and c.mime='application/pdf'
    and not exists(select 1 from public.control_importaciones_bancarias b where b.obra_id=o.id and b.sha256=c.sha256)
    and(nullif(j->>'despues_id','') is null or (c.created_at,c.id)<((j->>'despues_fecha')::timestamptz,(j->>'despues_id')::uuid))
   order by c.created_at desc,c.id desc limit lim) z;
  return jsonb_build_object('filas',r,'siguiente',case when jsonb_array_length(r)=lim then jsonb_build_object('despues_fecha',r->(lim-1)->>'created_at','despues_id',r->(lim-1)->>'id') end);
 end if;
 if p_accion='FUENTES' then
  if jsonb_array_length(coalesce(j->'semanas','[]'))>0 then sem:=array(select jsonb_array_elements_text(j->'semanas')::int);
  elsif jsonb_array_length(coalesce(j->'fechas','[]'))>0 then
   sem:=array(select distinct platinum_internal.periodo_semana_de_fecha(o.id,(x::date)-g) from jsonb_array_elements_text(j->'fechas') x cross join generate_series(0,14) g);
  end if;
  f:=platinum_internal.banco_fuentes_filtro(o.id,an,per,sem,nullif(j->>'concepto',''));
  return jsonb_build_object('fuentes',f,'semanas',to_jsonb(coalesce(sem,'{}'::int[])));
 end if;
 raise exception 'Acción de contexto no reconocida';
end$function$;
`;
function datosSinteticos(){
 const q=[],lit=s=>s==null?'null':"'"+String(s).replace(/'/g,"''")+"'";
 q.push(`insert into public.obras(id,nombre,activa,empresa_codigo,semana_base,fecha_inicio) values('${OB}','CENTRO REVISOR (SINTÉTICO)',true,'PLATINUM','2026-03-30','2026-03-30'),
  ('${OC}','SEGUNDO CENTRO (SINTÉTICO)',true,'PLATINUM','2026-03-30','2026-03-30'),('${OJ}','CENTRO JIRE (SINTÉTICO)',true,'JIRE','2026-03-30','2026-03-30')`);
 q.push(`insert into public.app_usuarios values('${U_LECTURA}',false,true)`);
 for(const p of PERSONAS.map(x=>persona(x[0])))
  q.push(`insert into public.trabajadores(id,obra_id,no_trab,primer_apellido,segundo_apellido,nombres,curp,rfc,nss,cuenta,clabe,estatus,periodo_pago,forma_pago,eliminado)
   values('${p.id}','${OB}',${p.k},${lit(p.ap1)},${lit(p.ap2)},${lit(p.nombres)},${lit('XAXX900101HHG'+String(p.k).padStart(5,'0'))},${lit('XAXX900101'+String(p.k).padStart(3,'0'))},${lit('1234567'+String(p.k).padStart(4,'0'))},${lit(p.cuenta)},'', 'ACTIVO','SEMANAL','TRANSFERENCIA',false)`);
 for(const s of [34,35,36]){
  const ps=PERSONAS.map(x=>persona(x[0])).filter(p=>p.obligaciones[s]!=null),cid=`md5('rv-cierre${s}')::uuid`,ver=`md5('rv-ver${s}')::uuid`;
  const filas=ps.map(p=>({w:{id:p.id,no_trab:p.k,nombres:p.nombres,primer_apellido:p.ap1,segundo_apellido:p.ap2,cuenta:p.cuenta,clabe:'',fecha_alta:'2026-01-05',periodo_pago:'SEMANAL'}}));
  const snap={semana:s,periodo:'SEMANAL',desde:semDesde(s),hasta:semHasta(s),empresa_codigo:'PLATINUM',modelo:{sem:'S'+s,filas}};
  q.push(`insert into public.control_cierres_nomina(id,obra_id,semana,periodo,estado,snapshot,snapshot_sha256) values(${cid},'${OB}',${s},'SEMANAL','PAGADO',${lit(JSON.stringify(snap))}::jsonb,md5('rv-snap${s}'))`);
  q.push(`insert into public.control_cierre_versiones(id,cierre_origen,obra_id,version,snapshot,snapshot_sha256,estado) values(${ver},${cid},'${OB}',1,${lit(JSON.stringify(snap))}::jsonb,md5('rv-snap${s}'),'VIGENTE')`);
  for(const p of ps)q.push(`insert into public.control_obligaciones_pago(id,cierre_origen,cierre_id,version_id,obra_id,trabajador_id,semana,tipo,numero,nombre,contratista,importe,metodo,vigente)
   values(md5('rv-ob${s}-${p.k}')::uuid,${cid},${cid},${ver},'${OB}','${p.id}',${s},'NOMINA',${p.k},${lit(p.nombre)},'CONTRATISTA',${p.obligaciones[s]},'TRANSFERENCIA',true)`);
 }
 // KARLA: pago anterior registrado por el flujo previo (sin evidencia ni aplicación) de la misma transferencia del global.
 const k=persona(12);
 q.push(`insert into public.pagos(id,obra_id,trabajador_id,semana,medio,banco,cuenta_mask,titular,importe,estado,fecha_pago,folio_lote,descripcion,origen)
  values(md5('rv-pago-karla')::uuid,'${OB}','${k.id}','S36','TRANSFERENCIA','BBVA','****1212','KARLA REYES SILVA',2300,'EXITOSO','2026-12-04','ABCDEF0123456789ABCDEF0123456789','PAGO GLOBAL','GLOBAL')`);
 return q.join(';\n')+';';
}
async function crearBase({migracion=true}={}){
 let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require(path.join(REPO,'scripts/node_modules/@electric-sql/pglite')));}
 const db=new PGlite();
 for(const f of ARCH)await db.exec(fs.readFileSync(path.join(FIX,f),'utf8'));
 await db.exec("do $r$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;end $r$");
 await db.exec(DOBLE_BANCARIA);
 await db.exec("alter function public.app_puede_escribir() set search_path=public,auth");
 await db.exec(datosSinteticos());
 const avisos=[];
 if(migracion){await db.exec("set platinum.migracion_local='si'");for(let i=0;i<2;i++)await db.exec(fs.readFileSync(MIG,'utf8'),{onNotice:x=>avisos.push(x.message)});if(fs.existsSync(MIG2)&&process.env.RV_MIG2!=='0')for(let i=0;i<2;i++)await db.exec(fs.readFileSync(MIG2,'utf8'));if(fs.existsSync(MIG3)&&process.env.RV_MIG3!=='0')for(let i=0;i<2;i++)await db.exec(fs.readFileSync(MIG3,'utf8'),{onNotice:x=>avisos.push(x.message)});if(fs.existsSync(MIG3)&&fs.existsSync(MIG4)&&process.env.RV_MIG3!=='0'&&process.env.RV_MIG4!=='0')for(let i=0;i<2;i++)await db.exec(fs.readFileSync(MIG4,'utf8'),{onNotice:x=>avisos.push(x.message)});}
 return {db,avisos,migracion};
}

// ------------------------------------------------------------------ servidor doble (Node)
const COLS=/^[a-z_][a-z0-9_]*$/;
const TABLAS=new Set(['pagos','control_banco_resoluciones','trabajadores','cheques','control_importaciones_bancarias']);
function crearServidor(base){
 const {db}=base;let cola=Promise.resolve();
 const enCola=fn=>{const p=cola.then(fn,fn);cola=p.catch(()=>{});return p;};
 const s={llamadas:[],tablas:[],otras:[],reglas:[],retrasos:[],almacen:new Map(),subidas:0,descargas:0,ia:[],iaResponder:null,usuario:U};
 s.falla=regla=>{const r={veces:1,tipo:'antes',error:{code:null,message:'TypeError: Failed to fetch'},...regla,usadas:0};s.reglas.push(r);return r;};
 s.retraso=regla=>{const r={veces:1e9,ms:1500,...regla,usadas:0};s.retrasos.push(r);return r;};
 s.limpiar=()=>{s.reglas.length=0;s.retrasos.length=0;};
 s.sql=(t,p=[])=>enCola(async()=>(await db.query(t,p)).rows);
 const sesion=async()=>{await db.query('delete from auth.sesion');await db.query('insert into auth.sesion values($1)',[s.usuario]);};
 s.comoUsuario=u=>{s.usuario=u;};
 async function llamarFn(nombre,args){
  const regla=s.reglas.find(r=>r.fn===nombre&&(!r.accion||r.accion===args.accion)&&(!r.cuando||r.cuando(args.datos))&&r.usadas<r.veces);
  const ret=s.retrasos.find(r=>r.fn===nombre&&(!r.accion||r.accion===args.accion)&&r.usadas<r.veces);
  const e={n:s.llamadas.length+1,fn:nombre,accion:args.accion||null,datos:args.datos,t:Date.now(),usuario:s.usuario};s.llamadas.push(e);
  if(ret){ret.usadas++;await new Promise(r=>setTimeout(r,ret.ms));}
  if(regla){regla.usadas++;e.falla=regla.tipo+':'+regla.error.message;}
  if(regla?.tipo==='antes'){e.error=regla.error;return {data:null,error:regla.error};}
  try{
   const data=await enCola(async()=>{await sesion();
    const sql=nombre==='control_importacion_pendientes'?'select public.control_importacion_pendientes($1::jsonb) r':`select public.${nombre}($1,$2::jsonb) r`;
    return (await db.query(sql,nombre==='control_importacion_pendientes'?[JSON.stringify(args.datos||{})]:[args.accion,JSON.stringify(args.datos||{})])).rows[0].r;});
   if(regla?.tipo==='despues'){e.error=regla.error;e.confirmado=true;return {data:null,error:regla.error};}
   e.ok=true;return {data,error:null};
  }catch(err){
   if(err.code==='42883'&&new RegExp(nombre).test(err.message))e.error={code:'PGRST202',message:'Could not find the function public.'+nombre+' in the schema cache'};
   else e.error={code:err.code||null,message:err.message};
   return {data:null,error:e.error};
  }
 }
 async function tabla(c){
  s.tablas.push(c.table);let cols='*',filtros=[],orden=[],rango=null,limite=null,unico=null,params=[];
  for(const [m,a] of c.ops||[]){
   if(m==='select')cols=a[0]||'*';else if(m==='eq'||m==='neq'||m==='in'||m==='is'||m==='gte'||m==='lte')filtros.push([m,a[0],a[1]]);
   else if(m==='order')orden.push([a[0],a[1]?.ascending!==false]);else if(m==='range')rango=[a[0],a[1]];else if(m==='limit')limite=a[0];
   else if(m==='single'||m==='maybeSingle')unico=m;
  }
  if(!TABLAS.has(c.table))return {data:unico?null:[],error:null,count:0};
  const lista=String(cols).split(',').map(x=>x.trim()).filter(Boolean);
  if(lista.some(x=>x!=='*'&&!COLS.test(x)))return {data:unico?null:[],error:null,count:0};
  const w=[];
  for(const [m,col,v] of filtros){if(!COLS.test(col))continue;
   if(m==='eq'){params.push(v);w.push(`"${col}"::text=$${params.length}::text`);}
   else if(m==='neq'){params.push(v);w.push(`"${col}"::text<>$${params.length}::text`);}
   else if(m==='in'){params.push((v||[]).map(String));w.push(`"${col}"::text=any($${params.length}::text[])`);}
   else if(m==='is')w.push(`"${col}" is ${v===null?'null':v?'true':'false'}`);}
  const ord=orden.filter(([x])=>COLS.test(x)).map(([x,asc])=>`"${x}" ${asc?'asc':'desc'}`);
  let sql=`select to_jsonb(z) r from (select ${lista.includes('*')?'*':lista.map(x=>'"'+x+'"').join(',')} from public."${c.table}"${w.length?' where '+w.join(' and '):''}${ord.length?' order by '+ord.join(','):''}`;
  if(rango)sql+=` offset ${Number(rango[0])} limit ${Number(rango[1])-Number(rango[0])+1}`;else if(limite)sql+=` limit ${Number(limite)}`;
  sql+=') z';
  try{const rows=(await enCola(async()=>{await sesion();return (await db.query(sql,params)).rows;})).map(x=>x.r);
   return unico?{data:rows[0]||null,error:unico==='single'&&!rows.length?{message:'no rows'}:null}:{data:rows,error:null,count:rows.length};}
  catch(e){return {data:null,error:{code:e.code,message:e.message}};}
 }
 s.atender=async(tipo,carga)=>{
  const c=JSON.parse(carga);
  if(tipo==='tabla')return JSON.stringify(await tabla(c));
  if(tipo==='rpc'){
   const p=c.params||{};
   if(['control_importacion_bancaria','control_importacion_contexto'].includes(c.nombre))return JSON.stringify(await llamarFn(c.nombre,{accion:p.p_accion,datos:p.p_datos}));
   if(c.nombre==='control_importacion_pendientes')return JSON.stringify(await llamarFn(c.nombre,{datos:p.p_datos}));
   // Calendario NOI (sólo lectura): periodos semanales S30–S40 de 2026 con el mismo cómputo de fechas del centro.
   if(c.nombre==='control_periodos_nomina'&&p.p_accion==='LISTAR'){const o=p.p_datos?.obra_id,emp=o===OJ?'JIRE':'PLATINUM',l=[];
    for(let sem=30;sem<=40;sem++)l.push({periodo_id:'p-'+sem,obra_id:o,semana:sem,anio:2026,periodicidad:'SEMANAL',clase:'ORDINARIO',numero_noi:sem,desde:semDesde(sem),hasta:semHasta(sem),claves_compatibles:[]});
    s.otras.push('control_periodos_nomina/LISTAR');return JSON.stringify({data:{obra_id:o,empresa_codigo:emp,periodos:l,estricto:emp==='JIRE'},error:null});}
   s.otras.push(c.nombre+'/'+(p.p_accion||''));return JSON.stringify({data:null,error:{code:'PGRST202',message:'RPC no simulada: '+c.nombre}});
  }
  if(tipo==='storage'){
   const k=c.bucket+'/'+c.path;
   if(c.op==='upload'){s.subidas++;const regla=s.reglas.find(r=>r.fn==='storage'&&r.usadas<r.veces);if(regla){regla.usadas++;return JSON.stringify({data:null,error:regla.error});}
    if(s.almacen.has(k)&&!c.upsert)return JSON.stringify({data:null,error:{message:'The resource already exists',statusCode:'409'}});
    const b=Buffer.from(c.b64,'base64');s.almacen.set(k,{b,tipo:c.tipo});
    await enCola(()=>db.query(`insert into storage.objects(bucket_id,name,metadata) values($1,$2,$3)`,[c.bucket,c.path,{size:String(b.length),mimetype:c.tipo}]));
    return JSON.stringify({data:{path:c.path},error:null});}
   if(c.op==='download'){s.descargas++;const x=s.almacen.get(k);return JSON.stringify(x?{data:{b64:x.b.toString('base64'),tipo:x.tipo},error:null}:{data:null,error:{message:'Object not found'}});}
   return JSON.stringify({data:null,error:{message:'op no simulada'}});
  }
  if(tipo==='funcion'){s.otras.push('funcion/'+c.nombre);return JSON.stringify({data:null,error:{message:'Función no disponible en la prueba del revisor'}});}
  return JSON.stringify({data:null,error:{message:'tipo desconocido'}});
 };
 // Lector complementario (gemini-extract por fetch): el revisor programa la respuesta por nombre del fragmento.
 s.funcionHttp=async(nombre,cuerpo)=>{
  const fila=cuerpo?.archivo_id?(await s.sql('select nombre,paginas,padre_id from public.control_importaciones_bancarias where id::text=$1',[cuerpo.archivo_id]))[0]:null;
  s.ia.push({nombre,tipo:cuerpo?.tipo,archivo:fila?.nombre||null});
  if(!s.iaResponder)return {status:422,body:{ok:false,error:'Lectura complementaria no disponible en la prueba'}};
  return s.iaResponder(fila||{},cuerpo);
 };
 // Siembra en el almacén (y storage.objects) un original del flujo anterior o uno ya archivado.
 s.guardarObjeto=async(ruta,bytes,bucket='conciliacion-nomina')=>{s.almacen.set(bucket+'/'+ruta,{b:Buffer.from(bytes),tipo:'application/pdf'});
  await s.sql(`insert into storage.objects(bucket_id,name,metadata) values($1,$2,'{}')`,[bucket,ruta]);};
 s.sha=b=>crypto.createHash('sha256').update(Buffer.from(b)).digest('hex');
 s.pagosDe=k=>s.sql(`select p.id,p.importe::text importe,p.estado,p.semana,p.fecha_pago::text fecha,p.folio_lote,p.cuenta_mask,p.banco_operacion_clave,p.origen,
   (select count(*)::int from public.control_evidencias_pago e where e.pago_id=p.id) evidencias,
   (select coalesce(sum(x.importe),0)::text from public.control_pago_aplicaciones x join public.control_evidencias_pago e on e.id=x.evidencia_id where e.pago_id=p.id and x.retirado_en is null) aplicado,
   (select string_agg(r.estado,',' order by r.estado) from public.control_banco_resoluciones r where r.pago_id=p.id) resoluciones
  from public.pagos p where p.trabajador_id=$1 order by p.created_at,p.id`,[wid(k)]);
 s.aplicadoObligacion=(k,sem)=>s.sql(`select coalesce(sum(x.importe),0)::text t,count(*)::int n from public.control_pago_aplicaciones x where x.obligacion_id=md5('rv-ob${sem}-${k}')::uuid and x.retirado_en is null`).then(r=>r[0]);
 s.originales=()=>s.sql(`select id,nombre,estado,revision,padre_id,jsonb_array_length(coalesce(propuesta->'records','[]')) ops,propuesta->>'lector_version' lector,contexto->>'semana' semana,error
  from public.control_importaciones_bancarias where obra_id in($1,$2) order by created_at,id`,[OB,OC]);
 s.resoluciones=id=>s.sql(`select fila,estado,pago_id is not null pago,aplicacion_id is not null aplicacion from public.control_banco_resoluciones where archivo_id=$1 order by fila`,[id]);
 s.cuenta=(fn,accion)=>s.llamadas.filter(x=>x.fn===fn&&(!accion||x.accion===accion)).length;
 return s;
}

// ------------------------------------------------------------------ PDF sintéticos (pdf-lib, texto extraíble por pdf.js)
async function pdfPaginas(paginas){
 const {PDFDocument,StandardFonts}=require(require.resolve('pdf-lib',{paths:[path.join(REPO,'scripts')]}));
 const doc=await PDFDocument.create(),f=await doc.embedFont(StandardFonts.Helvetica);
 doc.setCreationDate(new Date('2026-12-04T12:00:00Z'));doc.setModificationDate(new Date('2026-12-04T12:00:00Z'));
 for(const lineas of paginas){const p=doc.addPage([612,792]);let y=760;for(const t of lineas){p.drawText(t,{x:30,y,size:8,font:f});y-=13;}}
 return Buffer.from(await doc.save());
}
const fmt=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const ddmmyyyy=iso=>iso.split('-').reverse().join('/');
// Comprobante individual BBVA Net Cash de dos columnas (retiro/depósito; ordenante/beneficiario).
function lineasIndividual({beneficiario,cuenta,importe,fecha='2026-12-04',estado='Operado',folio='0000000101',ordenante=EMPRESA}){
 return ['Fecha y hora de consulta 05/12/2026 1:00:09 PM Contrato 00000001','Nombre del Cliente '+EMPRESA,'BBVA Net Cash - Pagos Interbancarios','Operación autorizada',
  'Transferencia en proceso de validación y aplicación.','Datos del firmante Usuario: USUARIO1 Poder: 100%','Datos de la operación','Tipo de operación: Pago Interbancario','Descripción: NOMINA',
  'Importe de la operación: '+fmt(importe)+' MXP','Cuenta de retiro: 0000000001 Cuenta de depósito: '+cuenta,'Divisa de la cuenta: MXP Divisa de la cuenta: MXP',
  'Titular de la cuenta: '+ordenante+' Titular de la cuenta: '+beneficiario,'Nombre banco destino: BANCO PRUEBA','Fecha de creación: '+ddmmyyyy(fecha)+' Fecha de aplicación: '+ddmmyyyy(fecha),
  'Concepto de pago: NOMINA Referencia numérica:','Datos de confirmación de la transferencia','Folio interbancario: '+folio+' Clave de rastreo: 0026000000000000'+folio,
  'Estado operación Porcentaje Firmado: 100% Estado: '+estado];
}
const individual=o=>pdfPaginas([lineasIndividual(o)]);
// Global: renglones [{fecha,mask,nombre,estado:'EXITOSA'|'RECHAZADA'|'PENDIENTE',importe,roto?}] repartidos en páginas.
function global({paginas,folio='ABCDEF0123456789ABCDEF0123456789'}){
 const todos=paginas.flat(),total=todos.reduce((a,r)=>a+r.importe,0),ok=todos.filter(r=>r.estado==='EXITOSA').length;
 const renglon=r=>r.roto?`${ddmmyyyy(r.fecha||'2026-12-04')} ******${r.mask} ${r.nombre} ${r.estado} ${fmt(r.importe)} pesos`:`${ddmmyyyy(r.fecha||'2026-12-04')} ******${r.mask} ${r.nombre} ${r.estado} $${fmt(r.importe)} MXN`;
 return pdfPaginas(paginas.map((rs,i)=>[...(i===0?['Resumen general de grupo de Pago de nómina','Importe total '+fmt(total)+' MXN','Número de registros '+todos.length,'Exitosas '+ok,'Folio de confirmación '+folio]:['Detalle de operaciones · página '+(i+1)]),...rs.map(renglon)]));
}

// ------------------------------------------------------------------ aplicación servida
function leerFuente(rel){const ref=process.env.RV_REF;return ref?require('node:child_process').execFileSync('git',['show',ref+':'+rel],{cwd:REPO,maxBuffer:256*1024*1024}).toString('utf8'):fs.readFileSync(path.join(REPO,rel),'utf8');}
function paginaFuentes(){
 const manifest=JSON.parse(leerFuente('frontend/modulos.json'));
 const source=manifest.modules.map(p=>leerFuente(p)).join('');new vm.Script(source);
 const sha=crypto.createHash('sha256').update(source).digest('hex'),sri=crypto.createHash('sha384').update(source).digest('base64');
 const entry='assets/platinum-app.'+sha.slice(0,16)+'.js',template=leerFuente('frontend/index.template.html');
 return {html:sinSello(template.replace('<!-- PLATINUM_APP -->',`<script src="${entry}" integrity="sha384-${sri}" crossorigin="anonymous"></script>`)),entry:'/'+entry,source,version:manifest.version};
}
const DOBLE=String.raw`(function(){
 'use strict';
 const rv=window.__rv={enVuelo:0,toasts:[],sesion:false,confirmaciones:[]};
 const llamar=async(tipo,carga)=>{rv.enVuelo++;try{return JSON.parse(await window.__rvServidor(tipo,JSON.stringify(carga)));}finally{rv.enVuelo--;}};
 function consulta(base){const ops=[];let p=null;const ej=()=>p||(p=llamar(base.rpc?'rpc':'tabla',{...base,ops}));
  const prox=new Proxy({},{get(_,k){if(typeof k==='symbol')return undefined;if(k==='then')return(a,b)=>ej().then(a,b);if(k==='catch')return f=>ej().catch(f);if(k==='finally')return f=>ej().finally(f);
   return(...args)=>{ops.push([k,args.map(x=>typeof x==='function'?null:x===undefined?null:x)]);return prox;};}});return prox;}
 const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s);};
 const de64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
 const ses=()=>rv.sesion?{access_token:'revisor-token',user:{id:rv.sesion}}:null;
 const cliente={from:t=>consulta({table:t}),rpc:(n,params)=>consulta({rpc:true,nombre:n,params:params||{}}),
  storage:{from:bucket=>({
   upload:async(p,file,o)=>llamar('storage',{op:'upload',bucket,path:p,b64:b64(new Uint8Array(await file.arrayBuffer())),upsert:!!o?.upsert,tipo:o?.contentType||file.type||''}),
   download:async p=>{const r=await llamar('storage',{op:'download',bucket,path:p});return r.error?{data:null,error:r.error}:{data:new Blob([de64(r.data.b64)],{type:r.data.tipo||''}),error:null};},
   createSignedUrl:async()=>({data:{signedUrl:'about:blank'},error:null}),list:async()=>({data:[],error:null}),remove:async()=>({data:[],error:null})})},
  functions:{invoke:async(n,o)=>llamar('funcion',{nombre:n,body:o&&o.body&&!(o.body instanceof Blob)?o.body:null})},
  auth:{getSession:async()=>({data:{session:ses()},error:null}),getUser:async()=>({data:{user:ses()?.user||null},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
   signOut:async()=>({error:null}),signInWithPassword:async()=>({data:{user:null,session:null},error:{message:'sin sesión en la prueba'}}),refreshSession:async()=>({data:{session:ses()},error:null})},
  channel:()=>{const c={on:()=>c,subscribe:()=>c,unsubscribe:async()=>'ok',send:async()=>'ok'};return c;},removeChannel:async()=>'ok',removeAllChannels:async()=>[],getChannels:()=>[]};
 window.supabase={createClient:()=>cliente};
})();`;
const INIT=String.raw`(()=>{try{localStorage.setItem('platinum_cfg',JSON.stringify({url:'https://revisor-local.supabase.co',key:'revisor-'.repeat(8)}));}catch(e){}
 document.addEventListener('DOMContentLoaded',()=>{const t=document.getElementById('toasts');if(t)new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1)(window.__rv||{toasts:[]}).toasts.push((n.textContent||'').trim());}).observe(t,{childList:true});});})();`;
function librerias(){
 const nm=path.join(REPO,'scripts/node_modules'),leer=f=>{try{return fs.readFileSync(f,'utf8');}catch{return null;}};
 return [['supabase-js',DOBLE],['xlsx-js-style',leer(path.join(nm,'xlsx-js-style/dist/xlsx.bundle.js'))||'/* xlsx */'],['jszip',leer(path.join(nm,'jszip/dist/jszip.min.js'))||'/* jszip */'],
  ['pdf-lib',leer(path.join(nm,'pdf-lib/dist/pdf-lib.min.js'))||'/* pdf-lib */'],['pdf.worker.min.js',leer(path.join(PDFJS,'build/pdf.worker.min.js'))||'/* sin worker */'],['pdf.min.js',leer(path.join(PDFJS,'build/pdf.min.js'))||'/* pdf.js */']];
}
const espera=ms=>new Promise(r=>setTimeout(r,ms));
async function iniciar({servidor}){
 const pw=cargarPlaywright();if(!pw)throw Error('Playwright no disponible');
 const app=paginaFuentes(),LIB=librerias();
 const web=await new Promise((res,rej)=>{const h=http.createServer((q,r)=>{const u=decodeURIComponent(new URL(q.url,'http://l').pathname);
   if(u==='/'||u==='/index.html'){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});return r.end(app.html);}
   if(u===app.entry){r.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});return r.end(app.source);}
   const rel=path.normalize(u.replace(/^\/+/,''));const f=path.join(REPO,rel);
   if(/^(assets|img|icons|frontend\/estilos)/.test(rel)&&!rel.startsWith('..')&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200);return r.end(fs.readFileSync(f));}
   r.writeHead(404);r.end();});h.on('error',rej);h.listen(0,'127.0.0.1',()=>res(h));});
 const base='http://127.0.0.1:'+web.address().port;
 const navegador=await pw.chromium.launch({args:['--no-proxy-server']});
 const ctx=await navegador.newContext({viewport:{width:1366,height:900}});
 const errores=[],dialogos=[],bloqueadas=[];let respuestaDialogo=true;
 await ctx.exposeFunction('__rvServidor',(t,c)=>servidor.atender(t,c));
 await ctx.route('**/*',async route=>{const req=route.request(),u=req.url();if(u.startsWith(base+'/')&&!LOCAL.test(u))return route.continue();
  if(u.startsWith('https://revisor-local.supabase.co/functions/v1/')){const nombre=u.split('/functions/v1/')[1].split('?')[0];let cuerpo=null;try{cuerpo=JSON.parse(req.postData()||'null');}catch{}
   const r=await servidor.funcionHttp(nombre,cuerpo);return route.fulfill({status:r.status||200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(r.body)});}
  const lib=LIB.find(([k])=>clave(u).includes(k));if(lib&&(LOCAL.test(u)||/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com/.test(u)))return route.fulfill({status:200,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:lib[1]});
  bloqueadas.push(u.slice(0,120));return route.abort('blockedbyclient');});
 await ctx.addInitScript(INIT);
 const page=await ctx.newPage();
 page.on('pageerror',e=>errores.push(String(e.message).slice(0,300)));
 page.on('dialog',async d=>{dialogos.push({tipo:d.type(),texto:d.message().slice(0,600)});try{if(respuestaDialogo)await d.accept();else await d.dismiss();}catch{}});
 const h={page,ctx,navegador,errores,dialogos,bloqueadas,base,version:app.version,
  responderDialogos(v){respuestaDialogo=v;},
  async cargar(){await page.goto(base+'/index.html',{waitUntil:'load'});
   await page.waitForFunction(()=>window.PLATINUM_IMPORTACION_BANCARIA&&typeof sb!=='undefined'&&sb,null,{timeout:30000});},
  // Sesión sintética con el centro cargado (como tras elegir empresa y centro): USER, OBRAS, OBRA, NAV_STEP y el padrón ligero.
  async sesion({usuario=U,obra=OB}={}){
   const ws=(await servidor.sql(`select to_jsonb(w) r from public.trabajadores w where obra_id=$1`,[obra])).map(x=>x.r);
   await page.evaluate(([u,obra,ws,OB,OC,OJ])=>{document.getElementById('scr-login')?.classList.add('hide');document.getElementById('scr-app')?.classList.remove('hide');
    USER={id:u,email:'revisor@example.test'};window.__rv.sesion=u;
    OBRAS=[{id:OB,nombre:'CENTRO REVISOR (SINTÉTICO)',empresa_codigo:'PLATINUM',semana_base:'2026-03-30',fecha_inicio:'2026-03-30'},{id:OC,nombre:'SEGUNDO CENTRO (SINTÉTICO)',empresa_codigo:'PLATINUM',semana_base:'2026-03-30',fecha_inicio:'2026-03-30'},
     {id:OJ,nombre:'CENTRO JIRE (SINTÉTICO)',empresa_codigo:'JIRE',semana_base:'2026-03-30',fecha_inicio:'2026-03-30'}];
    OBRA=OBRAS.find(o=>o.id===obra);try{EMPRESA_ACTIVA='PLATINUM';}catch(e){}
    NAV_STEP='trabajadores';OBRA_DATOS_ID=OBRA.id;OBRA_CARGA_COMPLETA=true;WORKERS=ws;PAGOS=[];
    const shell=document.querySelector('.app-shell');if(shell)shell.dataset.nav='trabajadores';},[usuario,obra,ws,OB,OC,OJ]);
   servidor.comoUsuario(usuario);
  },
  q:s=>page.locator('#modals '+s),
  // Entrada de la persona: barra lateral «Importar pagos bancarios» (sbGo → openImportPago).
  async abrirImportador(){
   const b=page.locator('.sb-item[data-nav-label="Importar pagos bancarios"]').first();let via='barra lateral · Pagos y conciliación → Importar pagos bancarios';
   try{await page.locator('[data-nav-tab="pagos"]').first().click({timeout:4000});await b.click({timeout:4000});await page.waitForSelector('#modals [data-bh-mensaje]',{timeout:8000});}
   catch{via='openImportPago() (la barra lateral no respondió)';await page.evaluate(()=>openImportPago());await page.waitForSelector('#modals [data-bh-mensaje]',{timeout:8000});}
   await h.inactivo();return via;
  },
  async inactivo(ms=90000){
   const fin=Date.now()+ms;let estable=0;
   while(Date.now()<fin){
    const libre=await page.evaluate(()=>window.__rv.enVuelo===0&&!window.PLATINUM_IMPORTACION_BANCARIA.estaCapturando()&&!document.querySelector('#modals [data-bh-previa-estado="CARGANDO"]')
     &&!/Cargando…/.test(document.querySelector('#modals [data-bh-secciones]')?.textContent||'')).catch(()=>true);
    estable=libre?estable+1:0;if(estable>=5)return;await espera(60);
   }
   throw Error('La interfaz no quedó inactiva');
  },
  // Diálogo de archivos real: clic en el selector y elección de archivos (filechooser).
  async elegirArchivos(archivos,{clic=true}={}){
   const sel='#modals [data-bh-files]';
   const [fc]=await Promise.all([page.waitForEvent('filechooser',{timeout:4000}).catch(()=>null),page.locator(sel).click({timeout:4000}).catch(()=>null)]);
   if(!fc)return false;
   await fc.setFiles(archivos.map(a=>({name:a.name,mimeType:a.mime||(/\.pdf$/i.test(a.name)?'application/pdf':'text/plain'),buffer:Buffer.from(a.buffer)})));
   await espera(200);await h.inactivo(240000);return true;
  },
  async clic(sel,{esperar=true}={}){await page.locator('#modals '+sel).first().click();await espera(150);if(esperar)await h.inactivo(240000);},
  texto:sel=>page.locator('#modals '+sel).first().innerText({timeout:3000}).catch(()=>null),
  mensaje:()=>page.locator('#modals [data-bh-mensaje]').innerText({timeout:3000}).catch(()=>null),
  // Controles visibles del modal y del diálogo (botones, selectores, casillas, enlaces, resúmenes plegables).
  controles:(raiz='#modals')=>page.evaluate(raiz=>[...document.querySelectorAll(raiz+' button,'+raiz+' select,'+raiz+' input,'+raiz+' a,'+raiz+' summary')].filter(e=>{const r=e.getBoundingClientRect(),cs=getComputedStyle(e);
   return (r.width>0&&r.height>0||e.closest('details:not([open])'))&&cs.visibility!=='hidden'&&!e.closest('[hidden]');}).map(e=>{
   const lab=e.closest('label')?.childNodes?.[0]?.textContent?.trim()||e.getAttribute('aria-label')||'';const d=Object.keys(e.dataset).map(k=>k+(e.dataset[k]?'='+e.dataset[k]:'')).join(' ');
   return {tag:e.tagName.toLowerCase()+(e.type&&e.tagName!=='BUTTON'?'['+e.type+']':''),texto:(e.tagName==='SELECT'?lab:(e.innerText||e.value||lab||'')).replace(/\s+/g,' ').trim().slice(0,90),data:d,disabled:!!e.disabled};}),raiz),
  async cerrar(){try{await ctx.close();}catch{}try{await navegador.close();}catch{}await new Promise(r=>web.close(()=>r()));}
 };
 return h;
}
module.exports={REPO,FIX,MIG,U,U_LECTURA,OB,OC,OJ,EMPRESA,PERSONAS,persona,wid,disponible,crearBase,crearServidor,iniciar,individual,global,pdfPaginas,lineasIndividual,fmt,espera,semDesde,semHasta};
