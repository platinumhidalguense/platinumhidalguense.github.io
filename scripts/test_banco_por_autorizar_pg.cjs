// R-9 (simulación semanal 09/12/2026): pagos bancarios registrados por quien no concilia quedan AUTORIZACION_PENDIENTE.
// Regla vigente (sin cambios): registrar exige pagos_permiso; conciliar exige banco_puede_conciliar (administrador de cierre
// o control_permisos_cheques.puede_conciliar_transferencia). La migración privada 20261209150000 hace que
// control_importacion_pendientes informe `por_autorizar` y marque esos originales como pendientes SÓLO para quien puede
// conciliar, para que el VIP los retome con «Registrar lo listo en N original(es) pendiente(s)».
// PostgreSQL LOCAL del sandbox (nunca producción): base SANDBOX_DB (por omisión sim_corrector2; créala con
// work/sandbox_runtime/reiniciar_sandbox.sh sim_corrector2). Todo ocurre en una transacción con datos ficticios y se revierte.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let Client;try{({Client}=require('pg'));}catch{({Client}=require('../work/sandbox_runtime/node_modules/pg'));}
const CONN={host:'127.0.0.1',port:54322,user:'postgres',password:'sandbox-local',database:process.env.SANDBOX_DB||'sim_corrector2'};
if(!/^(127\.0\.0\.1|localhost)$/.test(CONN.host)||CONN.port!==54322)throw Error('Sólo el Postgres local del sandbox');
const RUTA=path.join(__dirname,'../supabase/migrations/20261209150000_banco_pendientes_por_autorizar.sql');
if(!fs.existsSync(RUTA)){console.log('ALCANCE PÚBLICO test_banco_por_autorizar_pg: falta la migración privada 20261209150000.');process.exit(0);}
const MIG=fs.readFileSync(RUTA,'utf8'),FN='public.control_importacion_pendientes(jsonb)';
const id=n=>'5ad00000-0000-4000-8000-'+String(n).padStart(12,'0');
// Usuarios sembrados del sandbox: vip.autoriza (ADMIN de cierre), contador (CONTADOR, sin permiso de conciliar), consulta.
const U={vip:'5ae00000-0000-4000-8000-000000000001',conta:'5ae00000-0000-4000-8000-000000000003',consulta:'5ae00000-0000-4000-8000-000000000005'};
const O=id(1),W=[id(11),id(12),id(13)],A={porAut:id(21),final:id(22),sinReg:id(23),mixto:id(24)};
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
(async()=>{
 const c=new Client(CONN),avisos=[];
 try{await c.connect();}catch(e){throw Error(`Sin conexión al sandbox (${CONN.database}): ${e.message}. Crea la base con work/sandbox_runtime/reiniciar_sandbox.sh ${CONN.database}`);}
 c.on('notice',m=>avisos.push(m.message));
 const claims=u=>JSON.stringify({sub:u,role:'authenticated',email:'prueba@ficticio.test'});
 try{
  await c.query('begin');
  // Si la base ya tiene la migración, se restaura (dentro de la transacción) la definición de producción respaldada para
  // probar también la aplicación desde cero.
  const resp=(await c.query(`select definicion from platinum_internal.migracion_respaldo_funciones where migracion='20261209150000_banco_pendientes_por_autorizar' and firma=$1`,[FN])).rows[0];
  if(resp)await c.query(resp.definicion);
  const antes=(await c.query(`select md5(replace(pg_get_functiondef($1::regprocedure),chr(13),'')) h`,[FN])).rows[0].h;
  await c.query(MIG);await c.query(MIG);
  ok(avisos.some(a=>/control_importacion_pendientes\(jsonb\) parchada/.test(a))&&avisos.some(a=>/control_importacion_pendientes\(jsonb\) ya aplicada/.test(a)),'migración aplicada y luego idempotente con guarda: '+avisos.join(' | '));
  ok(antes==='f5d6719683c134e340779bd4d6b5316d','se parte de la definición de producción (md5 '+antes+')');
  const despues=(await c.query(`select md5(replace(pg_get_functiondef($1::regprocedure),chr(13),'')) h,pg_get_functiondef($1::regprocedure) d`,[FN])).rows[0];
  ok(antes!==despues.h,'la definición cambió');
  ok(/v_conc and c\.por_autorizar>0/.test(despues.d)&&/'por_autorizar',coalesce\(sum\(d\.por_autorizar\),0\)/.test(despues.d),'la definición vigente informa por_autorizar y lo cuenta como pendiente para quien concilia');
  const f=(await c.query(`select prosecdef,proconfig,provolatile,has_function_privilege('anon',$1,'execute') anon,has_function_privilege('authenticated',$1,'execute') aut,
   exists(select 1 from aclexplode(proacl) a where a.grantee=0) publico from pg_proc where oid=$1::regprocedure`,[FN])).rows[0];
  ok(f.prosecdef&&f.proconfig.join()==='search_path=""'&&f.provolatile==='s','sigue SECURITY DEFINER, STABLE y con search_path vacío');
  ok(!f.anon&&!f.publico&&f.aut,'permisos de ejecución sin cambios: authenticated sí; anon y PUBLIC no');
  // Datos ficticios: un centro PLATINUM, tres personas y cuatro originales del año 2026 semanal.
  await c.query(`insert into public.obras(id,nombre,empresa_codigo,fecha_inicio) values($1,'CENTRO PRUEBA R9','PLATINUM','2026-01-05')`,[O]);
  for(let i=0;i<3;i++)await c.query(`insert into public.trabajadores(id,obra_id,no_trab,nombres,primer_apellido,estatus,fecha_alta,curp,cuenta,forma_pago,sal_semanal,sd,sdi)
   values($1,$2,$3,'PERSONA','FICTICIA R9','ACTIVO','2026-01-05',$4,$5,'TRANSFERENCIA',2000,285.71,300)`,[W[i],O,901+i,'XAXX0101010HHGRR0'+i,'99990000'+i]);
  const ctx={empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,concepto:'TODOS'};
  const rec=k=>({titular:'PERSONA FICTICIA R9 '+k,importe:1000+k,fecha:'2026-12-04',estado:'EXITOSO',folio:'REFR9'+k,trabajador_id:W[k%3],seleccionado:true});
  const original=(a,nombre,recs,estado)=>c.query(`insert into public.control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,estado,propuesta,creado_por)
   values($1,$2,'PLATINUM',$3,$4,$5,$6,100,$7,$8,$9)`,[a,O,ctx,nombre,a.replace(/-/g,'').padEnd(64,'0').slice(0,64),'prueba-r9/'+a+'.pdf',estado,{tipo:'INDIVIDUAL',records:recs},U.conta]);
  await original(A.porAut,'R9_POR_AUTORIZAR.pdf',[rec(0)],'PARCIAL');
  await original(A.final,'R9_CONCILIADO.pdf',[rec(1)],'APLICADO');
  await original(A.sinReg,'R9_SIN_REGISTRAR.pdf',[rec(2)],'LEIDO');
  await original(A.mixto,'R9_MIXTO.pdf',[rec(3),rec(4)],'PARCIAL');
  // Pagos y resoluciones como los deja banco_resolver (sin disparadores de vinculación: sólo interesa el avance por original).
  await c.query('set local session_replication_role=replica');
  const pago=(k,a,fila)=>c.query(`insert into public.pagos(id,obra_id,trabajador_id,semana,medio,banco,importe,estado,fecha_pago,folio_lote,titular,origen,banco_operacion_clave)
   values($1,$2,$3,'S36','TRANSFERENCIA','BANCO PRUEBA',$4,'EXITOSO','2026-12-04',$5,$6,'INDIVIDUAL',$7)`,[id(40+k),O,W[k%3],1000+k,'REFR9'+k,'PERSONA FICTICIA R9 '+k,a+':'+fila]);
  const resol=(k,a,fila,estado,conPago=true)=>c.query(`insert into public.control_banco_resoluciones(archivo_id,fila,operacion_id,obra_id,trabajador_id,pago_id,estado,propuesta,actor_id)
   values($1,$2,$3,$4,$5,$6,$7,'{}',$8)`,[a,fila,id(60+k),O,W[k%3],conPago?id(40+k):null,estado,U.conta]);
  await pago(0,A.porAut,1);await resol(0,A.porAut,1,'AUTORIZACION_PENDIENTE');
  await pago(1,A.final,1);await resol(1,A.final,1,'CONCILIADO');
  await pago(3,A.mixto,1);await resol(3,A.mixto,1,'AUTORIZACION_PENDIENTE');await pago(4,A.mixto,2);await resol(4,A.mixto,2,'CONCILIADO_REUTILIZADO');
  await c.query('set local session_replication_role=origin');
  const consultar=async u=>{
   await c.query('savepoint q');
   try{await c.query(`select set_config('request.jwt.claims',$1,true)`,[claims(u)]);await c.query('set local role authenticated');
    const r=(await c.query(`select public.control_importacion_pendientes($1::jsonb) r`,[{obra_id:O,anio:2026,periodicidad:'SEMANAL'}])).rows[0].r;
    await c.query('reset role');await c.query('release savepoint q');return{...r,por:Object.fromEntries(r.filas.map(x=>[x.id,x]))};
   }catch(e){await c.query('rollback to savepoint q');throw e;}
  };
  // contador@: registra pero no concilia. Sus originales por autorizar NO son pendientes para él (no repite un recorrido inútil).
  let r=await consultar(U.conta);
  ok(r.totales.puede_conciliar===false&&r.totales.por_autorizar===2,'contador: sin permiso de conciliar; 2 pagos por autorizar informados: '+JSON.stringify(r.totales));
  ok(r.por[A.porAut].por_autorizar===1&&r.por[A.porAut].pendiente===false&&r.por[A.porAut].registradas===1,'contador: el original por autorizar cuenta 1 registrada y no se le lista como pendiente');
  ok(r.por[A.sinReg].pendiente===true&&r.por[A.sinReg].exitosas_sin_registrar===1&&r.por[A.sinReg].por_autorizar===0,'contador: el original sin registrar sigue pendiente (regla anterior intacta)');
  ok(r.por[A.final].pendiente===false&&r.por[A.mixto].pendiente===false&&r.totales.pendientes===1,'contador: conciliados y mixto (1 por autorizar + 1 reutilizado) no pendientes; total 1');
  // vip.autoriza@ (administrador de cierre): los mismos originales por autorizar sí son pendientes, también el mixto.
  r=await consultar(U.vip);
  ok(r.totales.puede_conciliar===true&&r.totales.por_autorizar===2,'VIP: puede conciliar; 2 por autorizar');
  ok(r.por[A.porAut].pendiente===true&&r.por[A.mixto].pendiente===true&&r.por[A.mixto].por_autorizar===1,'VIP: el individual y el mixto por autorizar aparecen como pendientes (ruta «Registrar lo listo»)');
  ok(r.por[A.final].pendiente===false&&r.por[A.final].por_autorizar===0&&r.totales.pendientes===3,'VIP: el conciliado no se lista; total 3 pendientes');
  ok(r.por[A.porAut].exitosas_sin_registrar===0&&r.totales.operaciones_sin_registrar===1,'VIP: por autorizar no se cuenta como «sin registrar» (el pago existe)');
  // Un contador CON el permiso específico (control_permisos_cheques.puede_conciliar_transferencia) también lo ve pendiente.
  await c.query('savepoint perm');
  await c.query(`insert into public.control_permisos_cheques(user_id,puede_conciliar_transferencia,otorgado_por) values($1,true,'PRUEBA FICTICIA R9')
   on conflict(user_id) do update set puede_conciliar_transferencia=true`,[U.conta]);
  r=await consultar(U.conta);
  ok(r.totales.puede_conciliar===true&&r.por[A.porAut].pendiente===true,'contador con permiso de conciliar transferencias: pendiente');
  await c.query('rollback to savepoint perm');
  // consulta@ (sin escritura): nunca puede conciliar.
  r=await consultar(U.consulta);
  ok(r.totales.puede_conciliar===false&&r.por[A.porAut].pendiente===false,'consulta: sin escritura no concilia; no pendiente');
  // Al conciliar (estado final), deja de ser pendiente para el VIP.
  await c.query(`update public.control_banco_resoluciones set estado='CONCILIADO_REUTILIZADO' where archivo_id in($1,$2) and estado='AUTORIZACION_PENDIENTE'`,[A.porAut,A.mixto]);
  r=await consultar(U.vip);
  ok(r.por[A.porAut].pendiente===false&&r.por[A.mixto].pendiente===false&&r.totales.por_autorizar===0&&r.totales.pendientes===1,'VIP: conciliados ya no son pendientes ni por autorizar');
  // solo_pendientes filtra con la misma regla.
  await c.query('savepoint sp');await c.query(`select set_config('request.jwt.claims',$1,true)`,[claims(U.vip)]);await c.query('set local role authenticated');
  const s=(await c.query(`select public.control_importacion_pendientes($1::jsonb) r`,[{obra_id:O,anio:2026,periodicidad:'SEMANAL',solo_pendientes:true}])).rows[0].r;
  await c.query('rollback to savepoint sp');
  ok(s.filas.length===1&&s.filas[0].id===A.sinReg,'solo_pendientes devuelve sólo lo pendiente');
  console.log(`PASS test_banco_por_autorizar_pg (${CONN.database}): ${n} comprobaciones · regla registrar/conciliar intacta; por autorizar visibles para quien concilia.`);
 }finally{try{await c.query('rollback');}catch{}await c.end();}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
