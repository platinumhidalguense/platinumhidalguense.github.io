// REVISOR independiente (08/12/2026), servidor: migración privada 20261208100000_recibos_lectura_conservada sobre la copia
// privada de platinum_internal.control_recibo_libre (md5 807c9c67…) en PGlite, con datos sintéticos y el flujo completo
// INICIAR → RECIBIDO → LECTURA del RPC (envoltorio y auxiliares: dobles del revisor, ver test_revisor_recibos_soporte.cjs).
// Comprueba: aplicación doble (idempotente), respaldo, conservación de la lectura válida con auditoría LECTURA_FALLIDA,
// registro del error sin lectura previa, casos límite y reversión con platinum_internal.migracion_revertir (20261207110000).
// Uso: NODE_PATH=$PWD/scripts/node_modules node scripts/test_revisor_recibos_pg.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const R=require('./test_revisor_recibos_soporte.cjs');
if(!R.disponible()){console.log('ALCANCE PÚBLICO revisor recibos pg: faltan la migración privada o la copia privada de control_recibo_libre.');process.exit(0);}
const res=[];const chk=(c,m,d)=>{res.push(!!c);console.log(`${c?'PASS':'FAIL'} [R8] ${m}${!c&&d!==undefined?'\n      → obtenido: '+JSON.stringify(d).slice(0,700):''}`);};
const ORIG='807c9c674f43c756d7f38d0ff520fe11';
const S36={empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36},S37={...S36,semana:37};
(async()=>{
 const {db}=await R.crearBase({migracion:false});
 const md5=async()=>(await db.query("select md5(replace(pg_get_functiondef('platinum_internal.control_recibo_libre(text,jsonb)'::regprocedure),chr(13),'')) h")).rows[0].h;
 const aplicar=async()=>{const av=[];await db.exec(fs.readFileSync(R.MIG,'utf8'),{onNotice:x=>av.push(x.message)});return av;};
 chk(await md5()===ORIG,'La copia local coincide con la definición revisada (807c9c67…)');
 await aplicar();const h1=await md5();const av2=await aplicar();const h2=await md5();
 chk(h1!==ORIG&&h2===h1&&av2.some(a=>/ya aplicada/.test(a)),'Aplicada dos veces: la segunda no cambia nada (idempotente)',{h1,h2,av2});
 const resp=(await db.query("select md5,md5_nuevo from platinum_internal.migracion_respaldo_funciones where migracion='20261208100000_recibos_lectura_conservada'")).rows;
 chk(resp.length===1&&resp[0].md5===ORIG&&resp[0].md5_nuevo===h1,'Respaldo de la definición previa con md5 antes/después',resp);
 // RPC como el usuario sintético (como en producción, a través del envoltorio).
 const rpc=async(accion,j)=>{await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:R.IDS.U,role:'authenticated',email:'revisor@example.test'})]);
  try{return (await db.query('select public.control_archivo_recibos($1,$2) r',[accion,{modo_archivo:'INDEPENDIENTE',obra_id:R.IDS.O,...j}])).rows[0].r;}catch(e){return {__error:e.message,code:e.code};}};
 const fila=async id=>(await db.query('select datos,trabajador_id,uuid_fiscal,contexto,estado,documento_id,revisiones from platinum_internal.archivo_recibo_periodo where id=$1',[id])).rows[0];
 // Original archivado (bytes sintéticos) hasta RECIBIDO.
 async function original(n,contexto=S37){const t=R.trabajador(n),xml=Buffer.from(R.xmlNomina({rfc:t.rfc,curp:t.curp,uuid:R.uuidDe(n)}));const huella=crypto.createHash('sha256').update(xml).digest('hex');
  const a=await rpc('INICIAR',{contexto,archivo:{nombre:'n'+n+'.xml',tamano:xml.length,formato:'XML',huella}});
  await db.query(`insert into storage.objects values('expedientes',$1,$2)`,[a.ruta,{size:String(xml.length)}]);await rpc('RECIBIDO',{contexto,archivo_id:a.id});return {id:a.id,t};}
 const lectura=t=>({nombre:'x',formato:'XML',emisor:R.EMISOR,rfc:t.rfc,curp:t.curp,desde:'2026-11-30',hasta:'2026-12-06',neto:'2400.26',uuid:R.uuidDe(Number(t.rfc.slice(-2))),concepto:'NOMINA'});
 const ERR='canceling statement due to statement timeout';
 // A) Lectura válida (cargada con S37 → el servidor la ubica en S36) y después un LECTURA {error}.
 const A=await original(1);let x=await rpc('LECTURA',{contexto:S37,archivo_id:A.id,lectura:lectura(A.t)});
 chk(x.estado==='VALIDO'&&x.contexto.semana===36,'Lectura válida desde S37: identidad y periodo detectado S36',x);
 const antes=await fila(A.id);
 x=await rpc('LECTURA',{contexto:S36,archivo_id:A.id,lectura:{error:ERR}});const desp=await fila(A.id);
 chk(x.lectura_conservada===true&&x.estado==='VALIDO'&&/se conserva la lectura guardada/.test(x.aviso||''),'LECTURA {error} sobre lectura válida: responde lectura_conservada y conserva el estado VALIDO',x);
 chk(JSON.stringify(desp.datos)===JSON.stringify(antes.datos)&&desp.trabajador_id===antes.trabajador_id&&desp.uuid_fiscal===antes.uuid_fiscal&&JSON.stringify(desp.contexto)===JSON.stringify(antes.contexto)&&desp.estado===antes.estado,
  'RFC, fechas, neto, UUID, resultado, identidad, contexto y estado quedan idénticos',{antes:antes.datos,desp:desp.datos});
 const ult=desp.revisiones.at(-1);
 chk(desp.revisiones.length===antes.revisiones.length+1&&ult.accion==='LECTURA_FALLIDA'&&ult.error===ERR&&ult.lectura_conservada===true&&ult.actor===R.IDS.U,'Auditoría: un evento LECTURA_FALLIDA con error, actor y lectura_conservada',ult);
 // A2) Con el contexto anterior (S37) — p. ej. cliente con contexto desactualizado — el servidor rechaza sin tocar nada.
 x=await rpc('LECTURA',{contexto:S37,archivo_id:A.id,lectura:{error:ERR}});
 chk(/otro contexto/.test(x.__error||'')&&JSON.stringify((await fila(A.id)).datos)===JSON.stringify(antes.datos),'LECTURA {error} con contexto anterior: rechazo «pertenece a otro contexto» y lectura intacta',x);
 // B) Sin lectura previa: el error se registra como antes.
 const B=await original(2);x=await rpc('LECTURA',{contexto:S37,archivo_id:B.id,lectura:{error:'XML ilegible'}});let fb=await fila(B.id);
 chk(x.lectura_conservada!==true&&fb.datos.error==='XML ilegible'&&fb.datos.resultado?.estado==='REVISAR'&&fb.revisiones.at(-1).accion==='LECTURA','Sin lectura previa: guarda el error (comportamiento anterior) y audita LECTURA',{x,datos:fb.datos});
 // C) Histórico de producción (sólo el error transitorio guardado): un nuevo {error} no se «conserva» (no hay fechas) y una lectura válida lo reemplaza.
 x=await rpc('LECTURA',{contexto:S37,archivo_id:B.id,lectura:{error:ERR}});fb=await fila(B.id);
 chk(x.lectura_conservada!==true&&fb.datos.error===ERR,'Histórico sin fechas: el error transitorio se registra (no hay lectura que conservar)',fb.datos);
 x=await rpc('LECTURA',{contexto:S37,archivo_id:B.id,lectura:lectura(B.t)});fb=await fila(B.id);
 chk(x.estado==='VALIDO'&&!fb.datos.error&&fb.contexto.semana===36&&fb.trabajador_id===B.t.id,'Relectura válida del histórico: reemplaza el error, identidad y periodo S36',{x,datos:fb.datos});
 // D) Ya registrado: LECTURA {error} no cambia nada (devuelve ARCHIVADO).
 const reg=await rpc('REGISTRAR',{contexto:S36,archivo_id:A.id,confirmado:true});
 x=await rpc('LECTURA',{contexto:S36,archivo_id:A.id,lectura:{error:ERR}});
 chk(reg.documento_id&&x.estado==='ARCHIVADO'&&x.documento_id===reg.documento_id&&(await fila(A.id)).revisiones.at(-1).accion==='REGISTRAR','Registrado: LECTURA {error} responde ARCHIVADO sin auditar ni tocar la lectura',x);
 // E) Lectura previa con fechas pero en revisión (discrepancia): también se conserva.
 const E=await original(3);await rpc('LECTURA',{contexto:S37,archivo_id:E.id,lectura:{...lectura(E.t),emisor:R.OTRO_EMISOR}});const fe0=await fila(E.id);
 x=await rpc('LECTURA',{contexto:fe0.contexto,archivo_id:E.id,lectura:{error:ERR}});const fe=await fila(E.id);
 chk(x.lectura_conservada===true&&x.estado==='REVISAR'&&fe.datos.emisor===R.OTRO_EMISOR&&/emisor/.test(fe.datos.resultado.motivo),'Lectura previa en revisión: se conserva con su motivo (no se reemplaza por el error)',{x,res:fe.datos.resultado});
 // F) Reversión documentada con migracion_revertir (definida en 20261207110000) y reaplicación.
 const ch=fs.readFileSync(path.join(R.REPO,'supabase/migrations/20261207110000_cheques_obligaciones_prerregistro.sql'),'utf8');
 const ini=ch.indexOf('create or replace function platinum_internal.migracion_revertir'),fin=ch.indexOf('revoke all on function platinum_internal.migracion_revertir');
 await db.exec(ch.slice(ini,fin));
 let rv=(await db.query("select platinum_internal.migracion_revertir('20261208100000_recibos_lectura_conservada','platinum_internal.control_recibo_libre(text,jsonb)') r")).rows[0].r;
 chk(rv==='REVERTIDA'&&await md5()===ORIG,'Reversión con migracion_revertir: vuelve exactamente a 807c9c67…',{rv,md5:await md5()});
 const F=await original(4);await rpc('LECTURA',{contexto:S37,archivo_id:F.id,lectura:lectura(F.t)});const ff=await fila(F.id);
 await rpc('LECTURA',{contexto:ff.contexto,archivo_id:F.id,lectura:{error:ERR}});
 chk((await fila(F.id)).datos.error===ERR,'Sin la migración (revertida), un {error} sí reemplaza la lectura (confirma que la guarda es la causa)');
 const av3=await aplicar();
 chk(await md5()===h1&&!av3.some(a=>/ya aplicada/.test(a)),'Reaplicación tras revertir: vuelve a la misma definición parcheada',{md5:await md5(),av3});
 // G) Definición viva distinta: la migración se niega (no parchea a ciegas).
 await db.exec("select 1");const r2=await R.crearBase({migracion:false});
 const d=(await r2.db.query("select pg_get_functiondef('platinum_internal.control_recibo_libre(text,jsonb)'::regprocedure) d")).rows[0].d;
 await r2.db.exec(d.replace("raise exception 'Acción de archivo inválida'","raise exception 'Acción de archivo no válida'"));
 let err=null;try{await r2.db.exec(fs.readFileSync(R.MIG,'utf8'));}catch(e){err=e.message;}
 chk(/cambió desde la revisión/.test(err||''),'Definición viva distinta: la migración aborta con «cambió desde la revisión»',err);
 await r2.db.close();await db.close();
 const f=res.filter(x=>!x).length;console.log(f?`FAIL revisor recibos pg: ${f} de ${res.length}.`:`PASS revisor recibos pg: ${res.length} comprobaciones.`);process.exitCode=f?1:0;
})().catch(e=>{console.error('FAIL revisor recibos pg:',e);process.exit(1);});
