// Entorno aislado PostgreSQL (PGlite) del flujo de cheques: tablas, triggers, RLS, GRANT y RPC copiados del catálogo de
// producción (paquete privado work/fixtures_privadas/cheques_20261207, ignorado por git) + datos 100% sintéticos.
// Este archivo es público: no contiene SQL de producción ni datos reales. Sin el paquete imprime ALCANCE PÚBLICO y sale con 0.
// Uso:
//   const E=require('./soporte_cheques_pg.cjs'); const env=await E.crear();
//   await env.rpc('control_pagos_sabado',{p_accion:'PERMISOS',p_datos:{obra_id:E.IDS.obraA}},'operadorA');
//   await env.sql('select count(*) from public.cheques',[],'operadorC');  // como usuario (RLS activa)
//   await env.sql('select ...');                                        // como propietario (sin RLS)
//   await env.huella();  await env.cerrar();
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const raiz=path.resolve(__dirname,'..');
const PAQUETE=path.join(raiz,'work/fixtures_privadas/cheques_20261207');
const ORDEN=['01_esquema.sql','03_stubs.sql','02_funciones_*.sql','04_triggers_rls_grants.sql','05_datos_sinteticos.sql'];
// Migraciones privadas de la fase 2 (supabase/migrations, ignoradas por git), en el orden en que las aplica el coordinador.
const MIGRACIONES={agente3:'20261207100000_cheques_integridad.sql',agente1:'20261207110000_cheques_obligaciones_prerregistro.sql'};
const REVERSIONES={agente3:'reversiones/20261207100000_cheques_integridad_reversion.sql'};
const rutaMigracion=k=>path.join(raiz,'supabase/migrations',MIGRACIONES[k]);
const rutaReversion=k=>path.join(PAQUETE,REVERSIONES[k]);

function disponible(){return fs.existsSync(path.join(PAQUETE,'00_manifiesto.json'))&&fs.existsSync(path.join(PAQUETE,'01_esquema.sql'));}
function requerir(tema='cheques'){
 if(!disponible()){console.log(`ALCANCE PÚBLICO ${tema}: el entorno PostgreSQL de cheques requiere el paquete privado work/fixtures_privadas/cheques_20261207 (no se publica).`);process.exit(0);}
}
function PGlite(){
 try{return require('@electric-sql/pglite').PGlite;}catch{return require(path.join(__dirname,'node_modules/@electric-sql/pglite')).PGlite;}
}
// Identificadores sintéticos (coinciden con 05_datos_sinteticos.sql).
const IDS={obraA:'0b000000-0000-4000-8000-00000000000a',obraB:'0b000000-0000-4000-8000-00000000000b',obraC:'0b000000-0000-4000-8000-00000000000c',
 trabA1:'7a000000-0000-4000-8000-0000000000a1',trabA2:'7a000000-0000-4000-8000-0000000000a2',trabA3:'7a000000-0000-4000-8000-0000000000a3',trabA4:'7a000000-0000-4000-8000-0000000000a4',
 trabB1:'7a000000-0000-4000-8000-0000000000b1',trabC1:'7a000000-0000-4000-8000-0000000000c1',
 cierreA:'c1000000-0000-4000-8000-00000000000a',cierreC:'c1000000-0000-4000-8000-00000000000c',versionA:'e1000000-0000-4000-8000-00000000000a',
 loteA:'d1000000-0000-4000-8000-000000000001',reunion:'a1000000-0000-4000-8000-0000000000e1',pagoA3:'f1000000-0000-4000-8000-000000000001',
 obligA1:'b1000000-0000-4000-8000-0000000000a1',obligA2:'b1000000-0000-4000-8000-0000000000a2',obligA3:'b1000000-0000-4000-8000-0000000000a3',obligA4:'b1000000-0000-4000-8000-0000000000a4',obligC1:'b1000000-0000-4000-8000-0000000000c1',
 // Q1 pendiente de lote · Q2 expedido y aplicado · Q3 finiquito pendiente · Q4 expedido centro C · Q5 expedido centro B (mismo folio que Q2)
 // Q6 cancelado físico S9 · Q7 pendiente automático S9 sin lote (retirable)
 Q1:'ce000000-0000-4000-8000-000000000001',Q2:'ce000000-0000-4000-8000-000000000002',Q3:'ce000000-0000-4000-8000-000000000003',Q4:'ce000000-0000-4000-8000-000000000004',
 Q5:'ce000000-0000-4000-8000-000000000005',Q6:'ce000000-0000-4000-8000-000000000006',Q7:'ce000000-0000-4000-8000-000000000007'};
// Perfiles: admin (VIP y admin de papelera) · contadora (empresa ALFA, permiso de eliminar y conciliar transferencia)
// operadorA (escribe sólo en centro A) · consultaA (centro A sin escritura) · operadorC (otro centro/empresa)
// sinPerfil (sesión sin registro en app_usuarios) · anon (sin sesión).
const USUARIOS={admin:{id:'a0000000-0000-4000-8000-000000000001',email:'admin@ficticio.test'},contadora:{id:'a0000000-0000-4000-8000-000000000002',email:'contadora@ficticio.test'},
 operadorA:{id:'a0000000-0000-4000-8000-000000000003',email:'operador.a@ficticio.test'},consultaA:{id:'a0000000-0000-4000-8000-000000000004',email:'consulta.a@ficticio.test'},
 operadorC:{id:'a0000000-0000-4000-8000-000000000005',email:'operador.c@ficticio.test'},sinPerfil:{id:'a0000000-0000-4000-8000-000000000006',email:'sin.perfil@ficticio.test'},anon:null};

function archivos(){
 const todos=fs.readdirSync(PAQUETE);
 return ORDEN.flatMap(p=>p.includes('*')?todos.filter(n=>new RegExp('^'+p.replace('*','.*')+'$').test(n)).sort():[p]).map(n=>path.join(PAQUETE,n));
}
// Verifica que cada función copiada coincide byte a byte (salvo CR) con el md5 de producción del manifiesto.
function verificarManifiesto(){
 const man=JSON.parse(fs.readFileSync(path.join(PAQUETE,'00_manifiesto.json'),'utf8')).hashes,vistos=new Set(),malas=[];
 for(const f of archivos().filter(f=>/02_funciones_/.test(f))){
  const partes=fs.readFileSync(f,'utf8').split(/^-- @fn (.+)$/m);
  for(let i=1;i<partes.length;i+=2){const sig=partes[i].trim(),def=partes[i+1].replace(/^\n/,'').replace(/\n;\s*$/,'');
   vistos.add(sig);if(crypto.createHash('md5').update(def).digest('hex')!==man[sig])malas.push(sig);}
 }
 const faltan=Object.keys(man).filter(k=>!vistos.has(k));
 if(malas.length||faltan.length)throw Error('Paquete de cheques alterado: '+[...malas.map(s=>'distinta '+s),...faltan.map(s=>'falta '+s)].join('; '));
 return vistos.size;
}

// migraciones: por omisión la del agente 3 si existe; 'todas' (las presentes, en orden), 'ninguna' o una lista ['agente3',...].
// Se aplican sobre los datos sembrados, como en producción. La del agente 1 necesita sus copias y stubs: usar
// scripts/soporte_cheques_obligaciones_pg.cjs. Una migración listada explícitamente y ausente es error.
async function crear({semilla=true,migraciones=fs.existsSync(rutaMigracion('agente3'))?['agente3']:'ninguna'}={}){
 requerir();
 const funciones=verificarManifiesto();
 const db=new (PGlite())();
 await db.exec('set check_function_bodies=off');
 for(const f of archivos()){
  if(!semilla&&/05_datos/.test(f))continue;
  try{await db.exec(fs.readFileSync(f,'utf8'));}catch(e){e.message=path.basename(f)+': '+e.message;await db.close();throw e;}
 }
 await db.exec('set check_function_bodies=on');
 const lista=migraciones==='todas'?Object.keys(MIGRACIONES).filter(k=>fs.existsSync(rutaMigracion(k))):migraciones==='ninguna'?[]:migraciones;
 const aplicadas=[];
 for(const k of lista){if(!fs.existsSync(rutaMigracion(k))){await db.close();throw Error('Falta la migración privada '+MIGRACIONES[k]);}
  try{await db.exec(fs.readFileSync(rutaMigracion(k),'utf8'));aplicadas.push(k);}catch(e){e.message=MIGRACIONES[k]+': '+e.message;await db.close();throw e;}}
 const usuario=u=>{if(u===undefined||u===null||u==='postgres')return null;if(typeof u==='string'){if(!(u in USUARIOS))throw Error('Perfil desconocido: '+u);return u==='anon'?'anon':USUARIOS[u];}return u;};
 async function como(u){
  const p=usuario(u);await db.exec('reset role');
  if(p===null){await db.query("select set_config('request.jwt.claims','',false)");return;}
  if(p==='anon'){await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'anon'})]);await db.exec('set role anon');return;}
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:p.id,email:p.email,role:'authenticated'})]);await db.exec('set role authenticated');
 }
 // SQL como usuario (RLS/GRANT activos) o como propietario si no se indica usuario.
 // Dentro de sonda() cada llamada usa un savepoint: un error no aborta las siguientes sentencias de la sonda.
 let enSonda=false;
 async function sql(texto,params=[],u){
  if(enSonda)await db.exec('savepoint env_paso');
  try{await como(u);const r=await db.query(texto,params);await db.exec('reset role');if(enSonda)await db.exec('release savepoint env_paso');return r;}
  catch(e){if(enSonda)await db.exec('rollback to savepoint env_paso');else await db.exec('reset role').catch(()=>{});throw e;}
 }
 // RPC con argumentos con nombre, como supabase-js: rpc('f',{p_x:1},'operadorA'). Lanza el error de PostgreSQL tal cual.
 const firmas=new Map();
 async function rpc(nombre,args={},u){
  if(!/^[a-z_][a-z0-9_]*$/.test(nombre))throw Error('Nombre de RPC inválido');
  if(!firmas.has(nombre)){
   const r=await db.query(`select p.proargnames n,(select array_agg(format_type(t,null) order by o) from unnest(p.proargtypes::oid[]) with ordinality x(t,o)) t
    from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname=$1`,[nombre]);
   if(r.rows.length!==1)throw Error(`RPC public.${nombre} no existe o está sobrecargada en el entorno`);
   firmas.set(nombre,r.rows[0]);
  }
  const f=firmas.get(nombre),claves=Object.keys(args),vals=[];
  const lista=claves.map((k,i)=>{const pos=(f.n||[]).indexOf(k);if(pos<0)throw Error(`Argumento ${k} no existe en ${nombre}`);const tipo=f.t[pos];const v=args[k];
   vals.push(v!==null&&typeof v==='object'?JSON.stringify(v):v);return `${k}=>$${i+1}::${tipo}`;});
  const r=await sql(`select public.${nombre}(${lista.join(',')}) as r`,vals,u);return r.rows[0].r;
 }
 // Huella canónica del estado (cheques, obligaciones, aplicaciones, evidencias, operaciones de reposición, retiros).
 // sinObligacion: excluye cheques.obligacion_id (para comparar antes/después del relleno de la migración de integridad).
 async function huella({sinObligacion=false}={}){
  const q=async t=>(await sql(t)).rows;
  const estado={
   cheques:await q(`select id,obra_id,trabajador_id,semana,tipo_pago,importe::text,estatus,num_cheque,consecutivo,eliminado,reemplaza_cheque_id,lote_nomina_id,cierre_id,${sinObligacion?'null':"to_jsonb(c)->>'obligacion_id'"} obligacion_id from public.cheques c order by id`),
   obligaciones:await q(`select id,obra_id,trabajador_id,semana,tipo,importe::text,metodo,vigente from public.control_obligaciones_pago order by id`),
   aplicaciones:await q(`select id,obligacion_id,evidencia_id,importe::text,retirado_en is not null retirada from public.control_pago_aplicaciones order by id`),
   evidencias:await q(`select id,clave,importe::text,pago_id,cheque_id from public.control_evidencias_pago order by id`),
   reposiciones:await q(`select id,original_id,reemplazo_id,estado from platinum_internal.cheque_reposicion_operaciones order by id`),
   retiros:await q(`select cheque_id from public.control_retiros_cheques_auto order by cheque_id`),
   finiquitos_transferencia:await q(`select trabajador_id,anio,semana,estado,pago_id,cheque_id from public.control_finiquitos_transferencia order by trabajador_id,anio,semana`)};
  return {hash:crypto.createHash('sha256').update(JSON.stringify(estado)).digest('hex'),estado};
 }
 // Ejecuta fn dentro de una transacción que siempre se revierte (sonda sin efectos).
 async function sonda(fn){await db.exec('reset role');await db.exec('begin');enSonda=true;try{return await fn();}finally{enSonda=false;await db.exec('rollback');await db.exec('reset role');}}
 async function reloj(iso){await sql('update platinum_internal.prueba_reloj set ahora=$1::timestamptz',[iso]);}
 async function migrar(k){await db.exec('reset role');await db.exec(fs.readFileSync(rutaMigracion(k),'utf8'));}
 async function revertir(k){await db.exec('reset role');await db.exec(fs.readFileSync(rutaReversion(k),'utf8'));}
 return {db,sql,rpc,como,huella,sonda,reloj,migrar,revertir,funciones,migraciones:aplicadas,cerrar:()=>db.close()};
}
module.exports={crear,requerir,disponible,IDS,USUARIOS,PAQUETE,MIGRACIONES,rutaMigracion,rutaReversion};
if(require.main===module)crear().then(async env=>{const h=await env.huella();console.log(`PASS entorno de cheques cargado: ${env.funciones} funciones verificadas contra producción; migraciones [${env.migraciones.join(', ')||'ninguna'}]; huella ${h.hash.slice(0,12)}.`);await env.cerrar();}).catch(e=>{console.error(e.message);process.exitCode=1;});
