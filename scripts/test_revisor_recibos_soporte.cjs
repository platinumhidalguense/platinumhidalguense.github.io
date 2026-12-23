// Arnés del REVISOR independiente (08/12/2026) para el flujo de importación de recibos PDF/XML del archivo por periodo.
// Sin red ni Supabase: la aplicación real (frontend/index.template.html + frontend/modulos en el orden de modulos.json,
// armada en memoria como scripts/construir_frontend.cjs, sin escribir en el repositorio) se sirve en 127.0.0.1 y se abre
// en Chromium (Playwright). supabase-js se sustituye por un doble en la página cuyas llamadas viajan a Node:
//  - control_archivo_recibos → PGlite con la COPIA PRIVADA de platinum_internal.control_recibo_libre (md5 807c9c67…) y la
//    migración privada 20261208100000 aplicada dos veces. Las funciones auxiliares privadas (contexto, periodo por fechas,
//    validación de identidad) son DOBLES SINTÉTICOS de este arnés (no son las de producción).
//  - Almacenamiento 'expedientes' en memoria (registra storage.objects con su tamaño, como exige RECIBIDO).
//  - control_revision_recibo / lectura-documental: doble que marca el CFDI como verificado.
//  - Inyección de fallas por acción y nombre de archivo: 'antes' (57014: la sentencia se cancela y no se confirma) o
//    'despues' (la base confirma y la respuesta se pierde: 504 / red).
// Datos 100 % sintéticos (RFC/CURP/UUID ficticios). Requiere los archivos privados; si faltan, ALCANCE PÚBLICO y sale 0.
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),vm=require('node:vm');
const {LOCAL,sinSello,clave}=require('./soporte_librerias.cjs');
const REPO=path.resolve(__dirname,'..');
const MIG=path.join(REPO,'supabase/migrations/20261208100000_recibos_lectura_conservada.sql');
const LIBRE=path.join(REPO,'work/fixtures_privadas/control_recibo_libre_20261204.sql');
const IDS={U:'10000000-0000-4000-8000-0000000000a1',O:'20000000-0000-4000-8000-0000000000b1',O2:'20000000-0000-4000-8000-0000000000b2'};
const EMISOR='XEM221209AB1',OTRO_EMISOR='XOT010101AB1';
const pad=n=>String(n).padStart(2,'0');
const trabajador=i=>({id:'30000000-0000-4000-8000-0000000000'+pad(i),nombres:'PERSONA FICTICIA '+pad(i),rfc:'PRUA900101A'+pad(i),curp:'PRUA900101HHGXXX'+pad(i)});
const uuidDe=i=>'AAAAAAAA-BBBB-4CCC-8DDD-0000000000'+pad(i);

function disponible(){return fs.existsSync(MIG)&&fs.existsSync(LIBRE);}
function cargarPlaywright(){for(const p of [path.join(REPO,'scripts'),'/opt/node-tools/node_modules',process.cwd()]){try{return require(require.resolve('playwright',{paths:[p]}));}catch{}}return null;}

// ------------------------------------------------------------------ CFDI sintéticos
function xmlNomina({emisor=EMISOR,rfc,curp,nss='12345678901',desde='2026-11-30',hasta='2026-12-06',pago='2026-12-05',neto='2400.26',ded='0.00',uuid=null,timbre=true,folio='1'}={}){
 const per=(Math.round(Number(neto)*100)+Math.round(Number(ded)*100))/100;
 const ps=Number(neto)===0&&!timbre?'':`<nomina12:Percepciones><nomina12:Percepcion TipoPercepcion="001" Clave="001" Concepto="SUELDO" ImporteGravado="${per.toFixed(2)}" ImporteExento="0"/></nomina12:Percepciones>`;
 return `<?xml version="1.0" encoding="UTF-8"?><cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:nomina12="http://www.sat.gob.mx/nomina12" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="4.0" Serie="NOM" Folio="${folio}" TipoDeComprobante="N" Total="${neto}">`+
  `<cfdi:Emisor Rfc="${emisor}" Nombre="EMPRESA FICTICIA"/><cfdi:Receptor Rfc="${rfc}" Nombre="PERSONA FICTICIA"/>`+
  `<cfdi:Complemento><nomina12:Nomina Version="1.2" TipoNomina="O" FechaPago="${pago}" FechaInicialPago="${desde}" FechaFinalPago="${hasta}" TotalPercepciones="${per.toFixed(2)}" TotalDeducciones="${ded}">`+
  `<nomina12:Receptor Curp="${curp}"${nss==null?'':' NumSeguridadSocial="'+nss+'"'} NumEmpleado="${folio}" FechaInicioRelLaboral="2025-01-06"/>${ps}</nomina12:Nomina>`+
  (timbre?`<tfd:TimbreFiscalDigital Version="1.1" UUID="${uuid}" SelloSAT="${'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo'.repeat(3)}"/>`:'')+`</cfdi:Complemento></cfdi:Comprobante>`;
}
// PDF sintético estilo NOI (texto plano) generado con pdf-lib, para el caso PDF+XML del mismo UUID.
async function pdfNomina({emisor=EMISOR,rfc,curp,uuid,nss='12345678901',desde='30/11/2026',hasta='06/12/2026',neto='2,400.26',extra=[],sinTexto=false}){
 const {PDFDocument,StandardFonts}=require(require.resolve('pdf-lib',{paths:[path.join(REPO,'scripts')]}));
 const doc=await PDFDocument.create(),p=doc.addPage([612,792]),f=await doc.embedFont(StandardFonts.Helvetica);let y=760;
 const l=t=>{p.drawText(t,{x:40,y,size:9,font:f});y-=16;};
 if(sinTexto){p.drawRectangle({x:40,y:400,width:300,height:200,borderWidth:2});return Buffer.from(await doc.save());}
 l('RECIBO DE NOMINA');l('RFC del emisor: '+emisor);l('RFC del trabajador: '+rfc);if(curp!=null)l('CURP: '+curp);if(nss!=null)l('NSS: '+nss);
 l('Periodo del '+desde+' al '+hasta);l('PERCEPCIONES');l('P001 SUELDO '+neto);l('DEDUCCIONES');for(const x of extra)l(x);
 l('Total de percepciones: '+neto);l('Total de deducciones: 0.00');l('Total de otros pagos: 0.00');l('Neto pagado: $'+neto);
 l('Folio fiscal: '+uuid);l('Sello digital del SAT: '+'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo'.repeat(2));l('Este documento es una representacion impresa de un CFDI');
 return Buffer.from(await doc.save());
}

// ------------------------------------------------------------------ base local (PGlite)
const STUBS=String.raw`
create or replace function platinum_internal.recibo_contexto(o uuid,c jsonb) returns jsonb language plpgsql stable as $$
declare s int;d date;h date;
begin
 if c->>'periodicidad'='QUINCENAL' and nullif(c->>'mes','') is not null and nullif(c->>'quincena','') is not null then
  d:=make_date(coalesce((c->>'anio')::int,2026),(c->>'mes')::int,case when (c->>'quincena')::int=1 then 1 else 16 end);
  h:=case when (c->>'quincena')::int=1 then d+14 else (date_trunc('month',d)+interval '1 month - 1 day')::date end;
  return jsonb_build_object('empresa_codigo',coalesce(c->>'empresa_codigo','PLATINUM'),'anio',extract(year from d)::int,'periodicidad','QUINCENAL','mes',extract(month from d)::int,'quincena',(c->>'quincena')::int,'desde',d::text,'hasta',h::text);
 end if;
 if c is null or c->>'periodicidad' is distinct from 'SEMANAL' or nullif(c->>'semana','') is null then raise exception 'Contexto semanal requerido (doble del revisor)';end if;
 s:=(c->>'semana')::int;d:=date '2026-12-07'+(s-37)*7;
 return jsonb_build_object('empresa_codigo',coalesce(c->>'empresa_codigo','PLATINUM'),'anio',2026,'periodicidad','SEMANAL','semana',s,'desde',d::text,'hasta',(d+6)::text);
end$$;
create or replace function platinum_internal.contextos_nomina_equivalentes(a jsonb,b jsonb) returns boolean language sql immutable as $$
 select coalesce(a->>'periodicidad'=b->>'periodicidad' and a->>'desde'=b->>'desde' and a->>'hasta'=b->>'hasta',false)$$;
create or replace function platinum_internal.recibo_contexto_de_fechas(o uuid,c jsonb,d1 date,d2 date) returns jsonb language plpgsql stable as $$
declare r jsonb;
begin
 if c->>'periodicidad'='QUINCENAL' then
  r:=platinum_internal.recibo_contexto(o,jsonb_build_object('empresa_codigo',c->>'empresa_codigo','periodicidad','QUINCENAL','anio',extract(year from d1)::int,'mes',extract(month from d1)::int,'quincena',case when extract(day from d1)<16 then 1 else 2 end));
 else
  r:=platinum_internal.recibo_contexto(o,jsonb_build_object('empresa_codigo',c->>'empresa_codigo','periodicidad','SEMANAL','semana',37+floor((d1-date '2026-12-07')/7.0)::int));
 end if;
 if d1<(r->>'desde')::date or d2>(r->>'hasta')::date then return null;end if;return r;
end$$;
create or replace function platinum_internal.recibo_libre_validar(o uuid,c jsonb,d jsonb) returns jsonb language plpgsql stable as $$
declare n int;w public.trabajadores;
begin
 if nullif(d->>'error','') is not null or nullif(d->>'neto','') is null then return jsonb_build_object('estado','REVISAR','motivo','Neto pendiente de lectura');end if;
 if coalesce(d->>'emisor','')<>'${EMISOR}' then return jsonb_build_object('estado','REVISAR','motivo','El emisor del comprobante no corresponde a la empresa del centro');end if;
 if coalesce(d->>'desde','')!~'^\d{4}-\d{2}-\d{2}$' or (d->>'desde')::date<(c->>'desde')::date or (d->>'hasta')::date>(c->>'hasta')::date then
  return jsonb_build_object('estado','REVISAR','motivo','El periodo leído no corresponde al contexto elegido');end if;
 if d->>'formato'='XML' and nullif(d->>'uuid','') is null and not coalesce((d->>'sin_timbre')::boolean,false) then return jsonb_build_object('estado','REVISAR','motivo','XML sin timbre');end if;
 select count(*) into n from public.trabajadores t where t.obra_id=o and not t.eliminado and t.rfc=d->>'rfc';
 if n>1 then return jsonb_build_object('estado','REVISAR','motivo','Identidad ambigua: el RFC corresponde a varios trabajadores del centro');end if;
 if n=0 then return jsonb_build_object('estado','REVISAR','motivo','No se encontró al trabajador por RFC en el centro');end if;
 select * into w from public.trabajadores t where t.obra_id=o and not t.eliminado and t.rfc=d->>'rfc';
 if nullif(d->>'curp','') is not null and w.curp<>d->>'curp' then return jsonb_build_object('estado','REVISAR','motivo','Identidad contradictoria: el RFC y la CURP corresponden a personas distintas');end if;
 return jsonb_build_object('estado','VALIDO','trabajador_id',w.id,'trabajador',w.nombres);
end$$;
create or replace function public.control_archivo_recibos(p_accion text,p_datos jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
begin
 if p_datos->>'modo_archivo'='INDEPENDIENTE' then return platinum_internal.control_recibo_libre(p_accion,p_datos);end if;
 raise exception 'Modo de archivo no simulado por el revisor';
end$$;`;

const FX_NSS=path.join(REPO,'work/fixtures_privadas/recibos_nss_20261208/02_funciones_produccion.sql'),MIG_NSS=path.join(REPO,'supabase/migrations/20261208120000_recibos_nss_documento_invalido.sql');
async function crearBase({migracion=true,validadores=false,migracionNss=false}={}){
 const SP=require('./soporte_expediente_pg.cjs');const {db}=await SP.crearBase();
 const md5=async()=>(await db.query("select md5(replace(pg_get_functiondef('platinum_internal.control_recibo_libre(text,jsonb)'::regprocedure),chr(13),'')) h")).rows[0].h;
 const md5Inicial=await md5();const avisos=[];
 if(migracion){for(let i=0;i<2;i++)await db.exec(fs.readFileSync(MIG,'utf8'),{onNotice:x=>avisos.push(x.message)});}
 await db.exec(STUBS);
 const nss={};
 if(validadores){
  // Validadores de producción (copias privadas, md5 verificado) en lugar del doble sintético del revisor.
  await db.exec(`drop function platinum_internal.recibo_libre_validar(uuid,jsonb,jsonb);
   alter table public.trabajadores add column if not exists nss text,add column if not exists primer_apellido text,add column if not exists segundo_apellido text;
   create table if not exists public.config(clave text primary key,valor text);
   create table if not exists public.historial_laboral_efectivo(trabajador_id uuid,obra_id uuid);
   create or replace function platinum_internal.recibo_ciclo_documental(t uuid,o uuid,a date,b date,c date) returns jsonb language sql stable as $$select '{"pendiente":false}'::jsonb$$;`);
  await db.exec(fs.readFileSync(FX_NSS,'utf8'));
  const h=async f=>(await db.query(`select md5(replace(pg_get_functiondef('${f}'::regprocedure),chr(13),'')) h`)).rows[0].h;
  nss.leg0=await h('platinum_internal.recibo_libre_validar_legado_20261120(uuid,jsonb,jsonb)');nss.jire0=await h('platinum_internal.recibo_libre_validar(uuid,jsonb,jsonb)');
  if(migracionNss){for(let i=0;i<2;i++)await db.exec(fs.readFileSync(MIG_NSS,'utf8'),{onNotice:x=>avisos.push(x.message)});}
  nss.leg=await h('platinum_internal.recibo_libre_validar_legado_20261120(uuid,jsonb,jsonb)');nss.jire=await h('platinum_internal.recibo_libre_validar(uuid,jsonb,jsonb)');
  await db.query(`insert into public.config values('empresa_PLATINUM',$1),('empresa_JIRE','{"rfc":"XJI120502AB4"}')`,[JSON.stringify({rfc:EMISOR})]);
 }
 await db.query(`insert into public.obras values($1,'INFONAVIT (SINTÉTICO)','PLATINUM'),($2,'OTRO CENTRO (SINTÉTICO)','PLATINUM')`,[IDS.O,IDS.O2]);
 await db.query(`insert into public.app_usuarios(user_id,activo,full_access,puede_escribir,empresas_permitidas,obras_permitidas) values($1,true,true,true,'{PLATINUM}','{}')`,[IDS.U]);
 for(let i=1;i<=16;i++){const t=trabajador(i);await db.query('insert into public.trabajadores(id,obra_id,nombres,rfc,curp,no_trab) values($1,$2,$3,$4,$5,$6)',[t.id,IDS.O,t.nombres,t.rfc,t.curp,i]);}
 // Identidad ambigua: dos trabajadores sintéticos con el mismo RFC (91 y 92).
 for(const i of [91,92])await db.query('insert into public.trabajadores(id,obra_id,nombres,rfc,curp,no_trab) values($1,$2,$3,$4,$5,$6)',['30000000-0000-4000-8000-0000000000'+i,IDS.O,'PERSONA AMBIGUA '+i,'PRUA900101Z99','PRUA900101HHGZZZ'+String(i).slice(-2),i]);
 if(validadores)await db.query(`update public.trabajadores set nss='12345678'||lpad(no_trab::text,3,'0'),primer_apellido='FICTICIO'`);
 return {db,md5Inicial,md5Final:await md5(),avisos,nss};
}

// ------------------------------------------------------------------ servidor doble (Node)
function crearServidor(base){
 const {db}=base;let cola=Promise.resolve();
 const enCola=fn=>{const p=cola.then(fn,fn);cola=p.catch(()=>{});return p;};
 const s={llamadas:[],tablas:[],otras:[],reglas:[],almacen:new Map(),subidas:0,descargas:0,funciones:[],revision:[],gemini:[],geminiResponder:null,regiones:[],regionResponder:null};
 const sesion=()=>db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:IDS.U,role:'authenticated',email:'revisor@example.test'})]);
 const nombreDe=async j=>{if(j.archivo?.nombre)return j.archivo.nombre;if(!j.archivo_id)return null;
  const r=await db.query('select datos->>$2 n from platinum_internal.archivo_recibo_periodo where id::text=$1',[j.archivo_id,'nombre']);return r.rows[0]?.n||null;};
 s.falla=(regla)=>{const r={veces:1,tipo:'antes',error:{code:'57014',message:'canceling statement due to statement timeout'},...regla,usadas:0};s.reglas.push(r);return r;};
 s.limpiarFallas=()=>{s.reglas.length=0;};
 async function archivo(accion,j){
  const nombre=await enCola(()=>nombreDe(j));
  const e={n:s.llamadas.length+1,accion,archivo_id:j.archivo_id||null,nombre,semana:j.contexto?.semana??null,lectura_error:j.lectura?.error??null,t:Date.now()};s.llamadas.push(e);
  const regla=s.reglas.find(r=>r.accion===accion&&(!r.nombre||r.nombre.test(nombre||''))&&r.usadas<r.veces);
  if(regla){regla.usadas++;e.falla=regla.tipo+':'+regla.error.message;}
  if(regla?.tipo==='antes'){e.error=regla.error;return {data:null,error:regla.error};}
  try{
   const data=await enCola(async()=>{await sesion();return (await db.query('select public.control_archivo_recibos($1,$2) r',[accion,j])).rows[0].r;});
   if(regla?.tipo==='despues'){e.error=regla.error;e.confirmado=true;return {data:null,error:regla.error};}
   e.estado=data?.estado;return {data,error:null};
  }catch(err){e.error={code:err.code||null,message:err.message};return {data:null,error:e.error};}
 }
 async function revision(accion,j){
  s.revision.push({accion,documento_id:j.documento_id});
  if(accion==='PREPARAR'){const d=(await enCola(()=>db.query('select cfdi_uuid from public.documentos where id=$1',[j.documento_id]))).rows[0];
   return {data:d?.cfdi_uuid?{estado:'LISTO',lote_id:'L-'+j.documento_id,token:'t'}:{estado:'SIN_TIMBRE',motivo:'Sin UUID que verificar'},error:null};}
  if(accion==='ESTADO'){await enCola(()=>db.query(`update public.documentos d set nomina_tipo=a.datos->>'concepto',cfdi_total=(a.datos->>'neto')::numeric from platinum_internal.archivo_recibo_periodo a where a.documento_id=d.id and a.formato='XML' and d.id=$1`,[j.documento_id]));
   return {data:{estado:'VERIFICADO'},error:null};}
  return {data:null,error:{message:'Acción de revisión no simulada'}};
 }
 function periodos(j){
  const lista=[];for(let sem=30;sem<=40;sem++){const d=new Date(Date.UTC(2026,11,7+(sem-37)*7)),h=new Date(d.getTime()+6*864e5);
   lista.push({periodo_id:'p-'+sem,obra_id:j.obra_id,semana:sem,anio:2026,periodicidad:'SEMANAL',clase:'ORDINARIO',numero_noi:sem,desde:d.toISOString().slice(0,10),hasta:h.toISOString().slice(0,10),claves_compatibles:[]});}
  return {data:{obra_id:j.obra_id,periodos:lista,estricto:false},error:null};
 }
 s.atender=async(tipo,carga)=>{
  const c=JSON.parse(carga);
  if(tipo==='tabla'){s.tablas.push(c.table);const unico=(c.ops||[]).some(([m])=>m==='single'||m==='maybeSingle');return JSON.stringify({data:unico?null:[],error:null,count:0});}
  if(tipo==='rpc'){
   const j=c.params?.p_datos||{};
   if(c.nombre==='control_archivo_recibos')return JSON.stringify(await archivo(c.params.p_accion,j));
   if(c.nombre==='control_revision_recibo')return JSON.stringify(await revision(c.params.p_accion,j));
   if(c.nombre==='control_periodos_nomina'&&c.params.p_accion==='LISTAR')return JSON.stringify(periodos(j));
   if(c.nombre==='control_region_recibo'){s.regiones.push({accion:c.params.p_accion,datos:j.datos||null});
    return JSON.stringify(s.regionResponder?s.regionResponder(c.params.p_accion,j):{data:null,error:{message:'Región no simulada'}});}
   s.otras.push(c.nombre+'/'+(c.params?.p_accion||''));return JSON.stringify({data:null,error:{code:'PGRST202',message:'RPC no simulada: '+c.nombre}});
  }
  if(tipo==='storage'){
   if(c.op==='upload'){s.subidas++;if(s.almacen.has(c.path)&&!c.upsert)return JSON.stringify({data:null,error:{message:'The resource already exists',statusCode:'409'}});
    const b=Buffer.from(c.b64,'base64');s.almacen.set(c.path,{b,tipo:c.tipo});
    await enCola(()=>db.query(`insert into storage.objects values('expedientes',$1,$2)`,[c.path,{size:String(b.length),mimetype:c.tipo}]));
    return JSON.stringify({data:{path:c.path},error:null});}
   if(c.op==='download'){s.descargas++;const x=s.almacen.get(c.path);return JSON.stringify(x?{data:{b64:x.b.toString('base64'),tipo:x.tipo},error:null}:{data:null,error:{message:'Object not found'}});}
   return JSON.stringify({data:null,error:{message:'op no simulada'}});
  }
  if(tipo==='funcion'&&c.nombre==='gemini-extract'){s.funciones.push(c.nombre);s.gemini.push(c.body?.campos||null);
   return JSON.stringify(s.geminiResponder?s.geminiResponder(c.body||{}):{__http:{status:422,body:{ok:false,error:'Lectura visual no disponible en la prueba'}}});}
  if(tipo==='funcion'){s.funciones.push(c.nombre);return JSON.stringify(c.nombre==='lectura-documental'?{data:{ok:true},error:null}:{data:null,error:{message:'Función no disponible en la prueba del revisor'}});}
  return JSON.stringify({data:null,error:{message:'tipo desconocido'}});
 };
 s.sql=(t,p=[])=>enCola(async()=>(await db.query(t,p)).rows);
 // Siembra un original ya archivado (bytes en el almacén + fila) como lo dejó producción.
 s.sembrarArchivado=async({nombre,bytes,formato='XML',datos,contexto,estado='CONFLICTO'})=>{
  const huella=crypto.createHash('sha256').update(bytes).digest('hex'),ruta='recibos-periodo/libre/'+IDS.O+'/'+huella+'.'+formato.toLowerCase();
  s.almacen.set(ruta,{b:Buffer.from(bytes),tipo:formato==='XML'?'application/xml':'application/pdf'});
  return enCola(async()=>{await db.query(`insert into storage.objects values('expedientes',$1,$2)`,[ruta,{size:String(bytes.length)}]);
   return (await db.query(`insert into platinum_internal.archivo_recibo_periodo(obra_id,actor_id,ruta,huella,formato,datos,contexto,estado,solo_revision,finalizado_en)
    values($1,$2,$3,$4,$5,$6,$7,$8,true,now()) returning id`,[IDS.O,IDS.U,ruta,huella,formato,{nombre,tamano:bytes.length,huella,formato,...datos},contexto,estado])).rows[0].id;});
 };
 s.filas=()=>s.sql(`select id,datos->>'nombre' nombre,contexto->>'semana' semana,estado,trabajador_id,documento_id,datos->>'error' error,datos->'resultado'->>'estado' resultado,datos->'resultado'->>'motivo' motivo,
  datos->>'desde' desde,(select jsonb_agg(x->>'accion') from jsonb_array_elements(revisiones) x) acciones from platinum_internal.archivo_recibo_periodo order by datos->>'nombre'`);
 s.documentos=()=>s.sql('select id,trabajador_id,categoria,subtipo,semana,cfdi_uuid,hash,nombre_archivo from public.documentos order by nombre_archivo');
 return s;
}

// ------------------------------------------------------------------ aplicación servida
// RV_REF=<ref git>: arma la página con las fuentes de esa referencia (línea base para comparar regresiones).
function leerFuente(rel){const ref=process.env.RV_REF;return ref?require('node:child_process').execFileSync('git',['show',ref+':'+rel],{cwd:REPO,maxBuffer:256*1024*1024}).toString('utf8'):fs.readFileSync(path.join(REPO,rel),'utf8');}
function paginaFuentes(){
 const manifest=JSON.parse(leerFuente('frontend/modulos.json'));
 const source=manifest.modules.map(p=>leerFuente(p)).join('');new vm.Script(source);
 const versions=[...source.matchAll(/const APP_VERSION='([^']+)';/g)];
 if(versions.length!==1||versions[0][1]!==manifest.version)throw Error('APP_VERSION debe coincidir con frontend/modulos.json');
 const sha=crypto.createHash('sha256').update(source).digest('hex'),sri=crypto.createHash('sha384').update(source).digest('base64');
 const entry='assets/platinum-app.'+sha.slice(0,16)+'.js',template=leerFuente('frontend/index.template.html');
 return {html:sinSello(template.replace('<!-- PLATINUM_APP -->',`<script src="${entry}" integrity="sha384-${sri}" crossorigin="anonymous"></script>`)),entry:'/'+entry,source,version:manifest.version};
}
const DOBLE=String.raw`(function(){
 'use strict';
 const rv=window.__rv={enVuelo:0,esperas:[],toasts:[]};
 const llamar=async(tipo,carga)=>{rv.enVuelo++;try{return JSON.parse(await window.__rvServidor(tipo,JSON.stringify(carga)));}finally{rv.enVuelo--;}};
 function consulta(base){const ops=[];let p=null;const ej=()=>p||(p=llamar(base.rpc?'rpc':'tabla',{...base,ops}));
  const prox=new Proxy({},{get(_,k){if(typeof k==='symbol')return undefined;if(k==='then')return(a,b)=>ej().then(a,b);if(k==='catch')return f=>ej().catch(f);if(k==='finally')return f=>ej().finally(f);
   return(...args)=>{ops.push([k,args.length]);return prox;};}});return prox;}
 const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s);};
 const de64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
 const cliente={from:t=>consulta({table:t}),rpc:(n,params)=>consulta({rpc:true,nombre:n,params:params||{}}),
  storage:{from:bucket=>({
   upload:async(p,file,o)=>llamar('storage',{op:'upload',bucket,path:p,b64:b64(new Uint8Array(await file.arrayBuffer())),upsert:!!o?.upsert,tipo:o?.contentType||file.type||''}),
   download:async p=>{const r=await llamar('storage',{op:'download',bucket,path:p});return r.error?{data:null,error:r.error}:{data:new Blob([de64(r.data.b64)],{type:r.data.tipo||''}),error:null};},
   createSignedUrl:async()=>({data:{signedUrl:'about:blank'},error:null}),list:async()=>({data:[],error:null}),remove:async()=>({data:[],error:null})})},
  functions:{invoke:async(n,o)=>{const r=await llamar('funcion',{nombre:n,body:o&&o.body&&!(o.body instanceof Blob)?o.body:null});
   if(r&&r.__http){const b=r.__http.body;return {data:null,error:{name:'FunctionsHttpError',message:'Edge Function returned a non-2xx status code',context:{status:r.__http.status,json:async()=>b,clone(){return this;}}}};}return r;}},
  auth:{getSession:async()=>({data:{session:null},error:null}),getUser:async()=>({data:{user:null},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
   signOut:async()=>({error:null}),signInWithPassword:async()=>({data:{user:null,session:null},error:{message:'sin sesión en la prueba'}}),refreshSession:async()=>({data:{session:null},error:null})},
  channel:()=>{const c={on:()=>c,subscribe:()=>c,unsubscribe:async()=>'ok',send:async()=>'ok'};return c;},removeChannel:async()=>'ok',removeAllChannels:async()=>[],getChannels:()=>[]};
 window.supabase={createClient:()=>cliente};
})();`;
const INIT=String.raw`(()=>{try{localStorage.setItem('platinum_cfg',JSON.stringify({url:'https://revisor-local.supabase.co',key:'revisor-'.repeat(8)}));}catch(e){}
 document.addEventListener('DOMContentLoaded',()=>{const t=document.getElementById('toasts');if(t)new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1)(window.__rv||{toasts:[]}).toasts.push((n.textContent||'').trim());}).observe(t,{childList:true});});})();`;

function librerias(){
 const nm=path.join(REPO,'scripts/node_modules'),leer=f=>{try{return fs.readFileSync(f,'utf8');}catch{return null;}};
 const pdfjs=process.env.RV_PDFJS_DIR||'/tmp/claude-0/-home-user-platinumhidalguense-github-io/a7700ab5-01a2-5fb0-83e4-caeccb2e6306/scratchpad/pdfjs/node_modules/pdfjs-dist';
 return [['supabase-js',DOBLE],['xlsx-js-style',leer(path.join(nm,'xlsx-js-style/dist/xlsx.bundle.js'))||'/* xlsx no disponible */'],['jszip',leer(path.join(nm,'jszip/dist/jszip.min.js'))||'/* jszip */'],
  ['pdf-lib',leer(path.join(nm,'pdf-lib/dist/pdf-lib.min.js'))||'/* pdf-lib */'],['pdf.worker.min.js',leer(path.join(pdfjs,'build/pdf.worker.min.js'))||'/* sin worker */'],['pdf.min.js',leer(path.join(pdfjs,'build/pdf.min.js'))||'/* pdf.js no disponible */']];
}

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
 const errores=[],dialogos=[],bloqueadas=[];
 await ctx.exposeFunction('__rvServidor',(t,c)=>servidor.atender(t,c));
 await ctx.route('**/*',route=>{const u=route.request().url();if(u.startsWith(base+'/')&&!LOCAL.test(u))return route.continue();
  const lib=LIB.find(([k])=>clave(u).includes(k));if(lib&&(LOCAL.test(u)||/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/.test(u)))return route.fulfill({status:200,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:lib[1]});
  bloqueadas.push(u.slice(0,120));return route.abort('blockedbyclient');});
 await ctx.addInitScript(INIT);
 const page=await ctx.newPage();
 page.on('pageerror',e=>errores.push(String(e.message).slice(0,300)));
 page.on('dialog',async d=>{dialogos.push(d.message().slice(0,300));try{await d.accept();}catch{}});
 await page.goto(base+'/index.html',{waitUntil:'load'});
 await page.waitForFunction(()=>window.PLATINUM_ARCHIVO_LIBRE&&typeof sb!=='undefined'&&sb&&!document.getElementById('scr-login')?.classList.contains('hide'),null,{timeout:30000});
 const h={page,ctx,navegador,errores,dialogos,bloqueadas,base,
  // Sesión sintética y apertura del archivo por periodo (misma entrada que usa la app: PLATINUM_ARCHIVO_LIBRE.abrir).
  async abrir(op={anio:2026,semana:37,periodicidad:'SEMANAL'}){
   await page.evaluate(([ids,op])=>{document.getElementById('scr-login').classList.add('hide');document.getElementById('scr-app')?.classList.remove('hide');
    USER={id:ids.U,email:'revisor@example.test'};OBRAS=[{id:ids.O,nombre:'INFONAVIT (SINTÉTICO)',empresa_codigo:'PLATINUM'},{id:ids.O2,nombre:'OTRO CENTRO (SINTÉTICO)',empresa_codigo:'PLATINUM'}];OBRA=OBRAS[0];
    window.PLATINUM_ESPERA_REINTENTO=i=>{window.__rv.esperas.push(i);return window.__rvPuerta?window.__rvPuerta(i):new Promise(r=>setTimeout(r,40));};
    window.PLATINUM_ARCHIVO_LIBRE.abrir(op);},[IDS,op]);
   await page.waitForSelector('[data-rl-files]',{timeout:20000});await h.inactivo();
  },
  q:s=>page.locator('#modals '+s),
  async inactivo(ms=60000){
   const fin=Date.now()+ms;let estable=0;
   while(Date.now()<fin){
    const libre=await page.evaluate(()=>{const b=document.querySelector('#modals [data-rl="contexto"]');return window.__rv.enVuelo===0&&(!b||!b.disabled);}).catch(()=>false);
    estable=libre?estable+1:0;if(estable>=4)return;await new Promise(r=>setTimeout(r,60));
   }
   throw Error('La interfaz no quedó inactiva');
  },
  async subir(archivos){await page.setInputFiles('#modals [data-rl-files]',archivos.map(a=>({name:a.name,mimeType:/\.xml$/i.test(a.name)?'application/xml':/\.pdf$/i.test(a.name)?'application/pdf':'text/plain',buffer:Buffer.from(a.buffer)})));await new Promise(r=>setTimeout(r,150));await h.inactivo(180000);},
  async clic(sel){await page.locator('#modals '+sel).first().click();await new Promise(r=>setTimeout(r,120));await h.inactivo(180000);},
  filas:()=>page.$$eval('#modals [data-rl-lista] tbody tr',trs=>trs.map(tr=>{const td=[...tr.querySelectorAll('td')].map(t=>t.innerText.replace(/\s+/g,' ').trim());
   return {original:td[0],trabajador:td[1],neto:td[2],resultado:td[3],etiqueta:tr.querySelector('td:nth-child(4) > b')?.textContent.trim()||null,lote:tr.querySelector('[data-rl-resultado]')?.textContent.trim()||null,ubicado:tr.querySelector('[data-rl-ubicado]')?.textContent.trim()||null,avisoNss:tr.querySelector('[data-rl-aviso-nss]')?.textContent.trim()||null,avisosLectura:[...tr.querySelectorAll('[data-rl-aviso-lectura]')].map(x=>x.textContent.trim()),
    mover:!!tr.querySelector('[data-rl="reubicar"]'),confirmar:!!tr.querySelector('[data-rl="confirmar"]'),verificar:!!tr.querySelector('[data-rl="verificar"]'),incluir:!!tr.querySelector('[data-rl-incluir]'),sinTimbre:!!tr.querySelector('[data-rl-sin-timbre]')};})),
  texto:sel=>page.locator('#modals '+sel).first().innerText().catch(()=>null),
  mensaje:()=>page.locator('#modals [data-rl-mensaje]').innerText().catch(()=>null),
  async cerrar(){try{await ctx.close();}catch{}try{await navegador.close();}catch{}await new Promise(r=>web.close(()=>r()));}
 };
 return h;
}
module.exports={FX_NSS,MIG_NSS,STUBS,MIG,IDS,EMISOR,OTRO_EMISOR,trabajador,uuidDe,xmlNomina,pdfNomina,disponible,cargarPlaywright,crearBase,crearServidor,iniciar,REPO};
