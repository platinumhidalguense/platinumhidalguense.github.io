// Prueba humo del entorno aislado de cheques (PGlite, datos sintéticos). Sin red ni credenciales.
// Sin el paquete privado imprime ALCANCE PÚBLICO y sale con 0. Con --hallazgos reproduce, sin persistir, los defectos
// detectados en la auditoría de 2026-12-07 e imprime el comportamiento observado (no falla por ellos).
const assert=require('node:assert/strict');
const E=require('./soporte_cheques_pg.cjs'),{IDS}=E;
E.requerir('cheques entorno');
let n=0;const ok=(v,m)=>{assert(v,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const falla=async(p,re,m)=>{await assert.rejects(p,re,m);n++;};
(async()=>{const env=await E.crear();const {sql,rpc,sonda}=env;const q=async(t,p=[],u)=>(await sql(t,p,u)).rows;try{
 const h0=(await env.huella()).hash;
 // RLS de lectura por perfil y centro.
 const vistos=async u=>(await q('select count(*)::int n,coalesce(string_agg(distinct right(obra_id::text,1),\'\' order by right(obra_id::text,1)),\'\') o from public.cheques',[],u))[0];
 eq(await vistos('admin'),{n:7,o:'abc'},'VIP ve todos los centros');
 eq(await vistos('contadora'),{n:6,o:'ab'},'contadora ve su empresa (A y B)');
 eq(await vistos('operadorA'),{n:5,o:'a'},'operador A sólo ve el centro A');
 eq(await vistos('consultaA'),{n:5,o:'a'},'consulta A sólo ve el centro A');
 eq(await vistos('operadorC'),{n:1,o:'c'},'otro centro sólo ve el suyo');
 eq((await vistos('sinPerfil')).n,0,'sesión sin perfil no ve cheques');
 eq(await vistos('anon').then(r=>r.n,e=>/permission denied/.test(e.message)?0:Promise.reject(e)),0,'anon no ve cheques (sin GRANT tras la migración de integridad)');
 eq((await q('select count(*)::int n from public.control_obligaciones_pago',[],'operadorC'))[0].n,1,'obligaciones acotadas al centro');
 eq((await q('select count(*)::int n from public.control_pago_aplicaciones',[],'operadorA'))[0].n,2,'aplicaciones acotadas al centro');
 // RLS de escritura: sin permiso o fuera de alcance no actualiza filas.
 eq((await q("update public.cheques set observaciones='x' where id=$1 returning id",[IDS.Q1],'consultaA')).length,0,'consulta no escribe');
 eq((await q("update public.cheques set observaciones='x' where id=$1 returning id",[IDS.Q5],'operadorA')).length,0,'operador A no escribe en B');
 eq((await q("update public.cheques set observaciones='x' where id=$1 returning id",[IDS.Q1],'operadorC')).length,0,'operador C no escribe en A');
 await falla(q('select * from public.control_obligaciones_pago limit 1',[],'anon'),/permission denied/,'anon sin GRANT en obligaciones');
 await falla(q("insert into public.control_pago_aplicaciones(obra_id,obligacion_id,evidencia_id,importe,actor_id,clave_idempotencia,motivo) values($1,$2,$3,1,$4,gen_random_uuid(),'INTENTO DIRECTO')",[IDS.obraA,IDS.obligA1,'e2000000-0000-4000-8000-000000000001',E.USUARIOS.operadorA.id],'operadorA'),/permission denied/,'aplicaciones sólo por RPC');
 // RPC de lectura.
 const perm=await rpc('control_pagos_sabado',{p_accion:'PERMISOS',p_datos:{obra_id:IDS.obraA}},'operadorA');
 eq([perm.admin,perm.retirar],[false,false],'permisos del operador A');
 eq((await rpc('control_pagos_sabado',{p_accion:'PERMISOS',p_datos:{obra_id:IDS.obraA}},'contadora')).retirar,true,'contadora puede retirar');
 await falla(rpc('control_pagos_sabado',{p_accion:'PERMISOS',p_datos:{obra_id:IDS.obraA}},'operadorC'),/Sin permiso/,'otro centro rechazado');
 const ver=(await q('select updated_at from public.cheques where id=$1',[IDS.Q2]))[0].updated_at;
 eq((await rpc('control_cancelar_reponer_cheque',{p_accion:'PREPARAR',p_datos:{cheque_id:IDS.Q2,version:ver}},'contadora')).estado,'LISTO','preparar reposición es lectura');
 await falla(rpc('control_cancelar_reponer_cheque',{p_accion:'PREPARAR',p_datos:{cheque_id:IDS.Q2,version:ver}},'operadorC'),/Sin permiso/,'reposición fuera de alcance');
 eq((await env.huella()).hash,h0,'las lecturas no cambian el estado');
 // Escritura atómica e idempotente dentro de una sonda revertida.
 await sonda(async()=>{const d={cheque_id:IDS.Q2,operacion_id:'0e000000-0000-4000-8000-000000000001',version:ver,confirmacion:'CANCELAR Y CREAR REPOSICION',motivo:'PRUEBA FICTICIA'};
  eq((await rpc('control_cancelar_reponer_cheque',{p_accion:'CONFIRMAR',p_datos:d},'contadora')).estado,'COMPLETO','reposición completa');
  ok(['COMPLETO','EXISTENTE'].includes((await rpc('control_cancelar_reponer_cheque',{p_accion:'CONFIRMAR',p_datos:d},'contadora')).estado),'repetición sin efectos');
  eq((await q("select count(*)::int n from public.cheques where reemplaza_cheque_id=$1 and not eliminado and estatus<>'CANCELADO'",[IDS.Q2]))[0].n,1,'una sola reposición activa');});
 eq((await env.huella()).hash,h0,'la sonda se revierte');
 console.log(`PASS entorno de cheques: ${n} comprobaciones (${env.funciones} funciones verificadas contra producción).`);
 if(process.argv.includes('--hallazgos'))await hallazgos(env,q);
}finally{await env.cerrar();}})().catch(e=>{console.error(e.message);process.exitCode=1;});

async function hallazgos(env,q){
 const {rpc,sonda}=env,conRpc=env.migraciones.includes('agente3');
 const ver0=async id=>(await q('select to_jsonb(updated_at) v from public.cheques where id=$1',[id]))[0].v;
 // Con la migración de integridad la captura y la expedición sólo existen como RPC.
 const capturar=async(id,num,con,u,expedir)=>{
  if(!conRpc)return q(`update public.cheques set num_cheque=$2,consecutivo=$3${expedir?",estatus='EXPEDIDO'":''} where id=$1`,[id,num,con],u);
  await rpc('control_cheque_operar',{p_accion:'CAPTURAR_FOLIOS',p_datos:{cheque_id:id,version:await ver0(id),num_cheque:num,consecutivo:con,operacion_id:require('node:crypto').randomUUID()}},u);
  if(expedir)await rpc('control_cheque_operar',{p_accion:'EXPEDIR',p_datos:{cheque_id:id,version:await ver0(id),operacion_id:require('node:crypto').randomUUID()}},u);};const ver=async(m,f)=>{try{const r=await f();console.log('  OBSERVADO permitido · '+m+' → '+JSON.stringify(r).slice(0,120));}catch(e){console.log('  OBSERVADO bloqueado · '+m+' → '+e.message.slice(0,120));}};
 console.log('HALLAZGOS (sondas revertidas):');
 await sonda(()=>ver('D1 UPDATE directo sobrescribe folios de un cheque EXPEDIDO y aplicado, sin versión ni bitácora',()=>q("update public.cheques set num_cheque='0007777',consecutivo='777' where id=$1 returning num_cheque",[IDS.Q2],'operadorA')));
 await sonda(async()=>{await rpc('control_eliminar_cheque',{p_cheque_id:IDS.Q3,p_motivo:'PRUEBA FICTICIA'},'contadora');
  await ver('D2 editar en papelera (folio duplicado + EXPEDIDO)',()=>q("update public.cheques set num_cheque='0001002',consecutivo='102',estatus='EXPEDIDO' where id=$1 returning estatus",[IDS.Q3],'operadorA'));
  await ver('D2 restaurar sin revalidar folio/neto',()=>q("update public.cheques set eliminado=false,eliminado_por=null,eliminado_en=null,motivo_eliminado=null where id=$1 returning estatus",[IDS.Q3],'admin'));
  console.log('     folios 0001002 activos en el centro A:',(await q("select count(*)::int n from public.cheques where obra_id=$1 and num_cheque='0001002' and not eliminado",[IDS.obraA]))[0].n);});
 await sonda(()=>ver('D3 error físico de un cheque EXPEDIDO (control_eliminar_cheque_fisico)',()=>rpc('control_eliminar_cheque_fisico',{p_cheque_id:IDS.Q2,p_motivo:'PRUEBA ERROR FISICO',p_numero_esperado:'0001002',p_consecutivo_esperado:'102',p_confirmado:true},'admin')));
 await sonda(async()=>{await capturar(IDS.Q1,'0001001','101','operadorA');
  await rpc('control_eliminar_cheque_fisico',{p_cheque_id:IDS.Q1,p_motivo:'PRUEBA ERROR FISICO',p_numero_esperado:'0001001',p_consecutivo_esperado:'101',p_confirmado:true},'contadora');
  await ver('D4 reutilizar el folio de un cheque físico anulado',()=>q("insert into public.cheques(obra_id,trabajador_id,nombre,semana,importe,tipo_pago,num_cheque,consecutivo) values($1,$2,'X','S11',1,'FINIQUITO','0001001','101') returning id",[IDS.obraA,IDS.trabA3],'admin'));});
 await sonda(async()=>{const p=(await q("insert into public.pagos(obra_id,trabajador_id,semana,medio,importe,estado,fecha_pago,folio_lote) values($1,$2,'S10','TRANSFERENCIA',1500,'EXITOSO',current_date,'FOLIO-FICTICIO-X') returning id",[IDS.obraA,IDS.trabA1],'operadorA'))[0];
  await ver('D5 pago bancario capturado a mano y aplicado a la obligación por un operador',()=>rpc('control_flujo_operar',{p_accion:'APLICAR_PAGO',p_datos:{obligacion_id:IDS.obligA1,pago_id:p.id,importe:1500,clave_idempotencia:'99999999-0000-4000-8000-000000000001',motivo:'PRUEBA PAGO FICTICIO'}},'operadorA'));});
 await sonda(async()=>{await capturar(IDS.Q1,'0001001','101','operadorA',true);
  await ver('D6 transferencia EXITOSA registrada después de expedir (coexistencia cheque activo + pago)',()=>q("insert into public.pagos(obra_id,trabajador_id,semana,medio,importe,estado,fecha_pago,folio_lote) values($1,$2,'S10','TRANSFERENCIA',1500,'EXITOSO',current_date,'FOLIO-FICTICIO-Y') returning estado",[IDS.obraA,IDS.trabA1],'operadorA'));});
 await sonda(()=>ver('D7 importe de finiquito PENDIENTE cambiado por UPDATE directo (sin motivo ni versión)',()=>q("update public.cheques set importe=4999 where id=$1 returning importe",[IDS.Q3],'contadora')));
}
