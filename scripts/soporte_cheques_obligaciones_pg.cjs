// Entorno aislado (PGlite) para obligaciones, prerregistro y creación de cheques (agente 1, 2026-12-07).
// Envuelve soporte_cheques_pg.crear() y, en este orden, carga del paquete privado (ignorado por git):
//   agente1/prod_definiciones.sql  copias exactas de producción que el paquete común sustituye por stubs (md5 verificado)
//   agente1/prod_baja_finiquito_base.sql  copia exacta de producción de la baja (md5 verificado)
//   agente1/stubs_prueba.sql, agente1/stubs_baja.sql  columnas/tablas de producción ausentes y stubs de igual firma
//   supabase/migrations/20261207100000_cheques_integridad.sql  (agente 3) si existe; si no, agente1/shim_agente3.sql
//   supabase/migrations/20261207110000_cheques_obligaciones_prerregistro.sql
// Este archivo es público: no contiene SQL de producción ni datos reales. Sin el paquete imprime ALCANCE PÚBLICO.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const E=require('./soporte_cheques_pg.cjs');
const raiz=path.resolve(__dirname,'..');
const A1=path.join(E.PAQUETE,'agente1');
const MIG=path.join(raiz,'supabase/migrations');
const M3=path.join(MIG,'20261207100000_cheques_integridad.sql'),M1=path.join(MIG,'20261207110000_cheques_obligaciones_prerregistro.sql');
function disponible(){return E.disponible()&&fs.existsSync(path.join(A1,'manifiesto.json'))&&fs.existsSync(M1);}
function requerir(tema='cheques obligaciones'){
 if(!disponible()){console.log(`ALCANCE PÚBLICO ${tema}: requiere el paquete privado de cheques (agente1) y la migración privada 110000 (no se publican).`);process.exit(0);}
}
function verificar(){
 const man=JSON.parse(fs.readFileSync(path.join(A1,'manifiesto.json'),'utf8')).hashes,vistos=new Set(),malas=[];
 for(const archivo of ['prod_definiciones.sql','prod_baja_finiquito_base.sql']){const partes=fs.readFileSync(path.join(A1,archivo),'utf8').split(/^-- @fn (.+)$/m);
 for(let i=1;i<partes.length;i+=2){const sig=partes[i].trim(),def=partes[i+1].replace(/^\n/,'').replace(/\n;\s*$/,'');
  vistos.add(sig);if(crypto.createHash('md5').update(def).digest('hex')!==man[sig])malas.push(sig);}}
 const faltan=Object.keys(man).filter(k=>!vistos.has(k));
 if(malas.length||faltan.length)throw Error('Copias del agente 1 alteradas: '+[...malas,...faltan].join('; '));
 return vistos.size;
}
async function crear({migracion=true}={}){
 requerir();const copias=verificar();
 const agente3=fs.existsSync(M3);
 // El cargador común aplica 100000 (agente 3) sobre los datos sembrados; 110000 va después de las copias de producción.
 const env=await E.crear({migraciones:agente3?['agente3']:'ninguna'});const {db}=env;
 const cargar=async(f,etq)=>{try{await db.exec(fs.readFileSync(f,'utf8'));}catch(e){e.message=(etq||path.basename(f))+': '+e.message;await db.close();throw e;}};
 await db.exec('reset role');
 // El stub común de pagos_revision usa otros nombres de parámetros: se quita antes de cargar la copia de producción.
 await db.exec('drop function if exists platinum_internal.pagos_revision(uuid,integer)');
 await cargar(path.join(A1,'prod_definiciones.sql'));
 await cargar(path.join(A1,'stubs_prueba.sql'));
 await cargar(path.join(A1,'stubs_baja.sql'));
 await cargar(path.join(A1,'prod_baja_finiquito_base.sql'));
 await db.exec('revoke all on function platinum_internal.baja_finiquito_base(text,jsonb) from public,anon,authenticated');
 if(!agente3)await cargar(path.join(A1,'shim_agente3.sql'));
 const avisos=[];
 if(migracion){try{await db.exec(fs.readFileSync(M1,'utf8'),{onNotice:n=>avisos.push(n.message)});}catch(e){e.message=path.basename(M1)+': '+e.message;await db.close();throw e;}}
 return {...env,copias,agente3,avisos,
  md5:async firma=>(await env.sql("select md5(replace(pg_get_functiondef($1::regprocedure),chr(13),'')) m",[firma])).rows[0].m};
}
module.exports={crear,requerir,disponible,IDS:E.IDS,USUARIOS:E.USUARIOS,M1,M3};
if(require.main===module)crear().then(async env=>{console.log(`PASS entorno de obligaciones: ${env.copias} copias de producción verificadas; agente 3 ${env.agente3?'aplicado':'simulado (shim)'}.`);await env.cerrar();}).catch(e=>{console.error(e.message);process.exitCode=1;});
