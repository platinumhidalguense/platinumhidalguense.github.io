// Integridad y ciclo de vida del cheque (migración privada 20261207100000, AGENTE 3) sobre el entorno aislado PGlite.
// Código público; esquema, funciones de producción, migración y reversión son privados. Datos 100% sintéticos.
// Sin el paquete o sin la migración: ALCANCE PÚBLICO y exit 0. Concurrencia: work/fixtures_privadas/cheques_20261207/concurrencia (PG16).
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const E=require('./soporte_cheques_pg.cjs'),{IDS}=E;
E.requerir('cheques integridad');
if(!fs.existsSync(E.rutaMigracion('agente3'))||!fs.existsSync(E.rutaReversion('agente3'))){
 console.log('ALCANCE PÚBLICO cheques integridad: requiere la migración privada 20261207100000 y su reversión.');process.exit(0);}
let n=0;const traza=m=>{if(process.env.TRAZA)console.log('  ✓',m);};const ok=(v,m)=>{assert(v,m);n++;traza(m);},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;traza(m);};
const falla=async(p,re,m)=>{await assert.rejects(p,re,m);n++;traza(m);};
const MANIFIESTO=JSON.parse(fs.readFileSync(E.PAQUETE+'/00_manifiesto.json','utf8')).hashes;
const REEMPLAZADAS=['platinum_internal.reposicion_cancelar_guard()','control_proteger_papelera_cheques()','control_proteger_cheque_finiquito()','fn_cheque_unico_por_semana()',
 'platinum_internal.validar_neto_cheque_noi()','control_eliminar_cheque(uuid,text)','reunion_marcar_entregado(uuid,uuid)','control_cancelar_reponer_cheque(text,jsonb)'];
(async()=>{const env=await E.crear({migraciones:'ninguna'});const {sql,rpc,sonda}=env;const q=async(t,p=[],u)=>(await sql(t,p,u)).rows;try{
 const md5=async f=>(await q("select md5(replace(pg_get_functiondef(to_regprocedure($1)),chr(13),'')) h",[f.includes('.')?f:'public.'+f]))[0].h;
 // --- Antes / migración / idempotencia
 for(const f of REEMPLAZADAS)eq(await md5(f),MANIFIESTO[f],'definición previa = producción: '+f);
 const h0=(await env.huella()).hash,h0s=(await env.huella({sinObligacion:true})).hash;
 const foto=async()=>(await q("select count(*)::int a,(select count(*)::int from public.historial) h,(select count(*)::int from public.control_eventos_integracion) e,(select count(*)::int from public.control_pago_aplicaciones) ap,string_agg(id::text||updated_at::text,',' order by id) u from public.cheques"))[0];
 const f0=await foto();
 await env.migrar('agente3');
 eq((await env.huella({sinObligacion:true})).hash,h0s,'la migración sólo rellena obligacion_id');
 const rell=async()=>(await q("select count(*)::int n,count(*) filter(where activo)::int act,count(*) filter(where revertido_en is null)::int vig from platinum_internal.cheques_relleno_obligacion"))[0];
 eq(await rell(),{n:4,act:4,vig:4},'relleno 1:1: los 4 cheques sintéticos enlazables');
 eq((await q("select id,obligacion_id from public.cheques where obligacion_id is not null order by id")).map(r=>[r.id,r.obligacion_id]),
  [[IDS.Q1,IDS.obligA1],[IDS.Q2,IDS.obligA2],[IDS.Q3,IDS.obligA4],[IDS.Q4,IDS.obligC1]],'relleno determinista');
 eq(await foto(),f0,'el relleno no dispara triggers (sin updated_at, historial, eventos ni aplicaciones nuevas)');
 const h1=(await env.huella()).hash;ok(h1!==h0,'huella con obligacion_id cambia sólo por el relleno');
 for(const f of REEMPLAZADAS)ok(await md5(f)!==MANIFIESTO[f],'reemplazada: '+f);
 eq((await q('select count(*)::int n from platinum_internal.cheques_respaldo_definiciones'))[0].n,8,'respaldo de 8 definiciones');
 await env.migrar('agente3');eq((await env.huella()).hash,h1,'re-aplicar es idempotente');eq(await rell(),{n:4,act:4,vig:4},'relleno idempotente');eq(await foto(),f0,'re-aplicar sin efectos');
 const op=()=>crypto.randomUUID();
 const v=async id=>(await q('select to_jsonb(updated_at) v from public.cheques where id=$1',[id]))[0].v;
 const operar=(a,d,u)=>rpc('control_cheque_operar',{p_accion:a,p_datos:d},u);
 const cancelar=(a,d,u)=>rpc('control_cancelar_reponer_cheque',{p_accion:a,p_datos:d},u);
 const capturar=async(id,num,con,u='operadorA',o=op())=>operar('CAPTURAR_FOLIOS',{cheque_id:id,version:await v(id),num_cheque:num,consecutivo:con,operacion_id:o},u);
 const expedir=async(id,u='operadorA',o=op())=>operar('EXPEDIR',{cheque_id:id,version:await v(id),operacion_id:o},u);
 const pago=async(obra,trab,imp,extra={})=>(await q(`insert into public.pagos(obra_id,trabajador_id,semana,medio,importe,estado,fecha_pago,folio_lote,banco_contexto,banco_operacion_clave)
  values($1,$2,$4,'TRANSFERENCIA',$3,'EXITOSO',current_date,'FOLIO-FICTICIO-'||left(md5(random()::text),8),$5::jsonb,$6) returning id`,
  [obra,trab,imp,extra.semana||'S10',JSON.stringify(extra.contexto||{}),extra.importado?'OP-FICTICIA-'+crypto.randomUUID():null]))[0].id;
 const aplicar=(oblig,pagoId,imp,u)=>rpc('control_flujo_operar',{p_accion:'APLICAR_PAGO',p_datos:{obligacion_id:oblig,pago_id:pagoId,importe:imp,clave_idempotencia:op(),motivo:'PRUEBA APLICACION FICTICIA'}},u);
 const inmediato=u=>sql('set constraints all immediate',[],u);
 const ch=async id=>(await q('select * from public.cheques where id=$1',[id]))[0];

 // --- I8 / D1 / D2 / D7: escrituras directas de cliente
 await sonda(async()=>{
  await falla(q("insert into public.cheques(obra_id,trabajador_id,nombre,semana,importe,tipo_pago) values($1,$2,'X','S12',1,'FINIQUITO')",[IDS.obraA,IDS.trabA3],'operadorA'),/acciones autorizadas/,'I8 insert directo');
  await falla(q("update public.cheques set num_cheque='0007777',consecutivo='777' where id=$1",[IDS.Q2],'operadorA'),/Cambio protegido/,'D1 folios por UPDATE');
  await falla(q("update public.cheques set importe=4999 where id=$1",[IDS.Q3],'contadora'),/Cambio protegido/,'D7 importe por UPDATE');
  await falla(q("update public.cheques set estatus='ENTREGADO' where id=$1",[IDS.Q2],'admin'),/Cambio protegido/,'ENTREGADO directo');
  eq((await q("update public.cheques set observaciones='nota ficticia' where id=$1 returning id",[IDS.Q2],'operadorA')).length,1,'columnas no sensibles siguen editables');
  // Código del servidor INVOKER con la marca platinum.cheque_rpc (helper del agente 1) sí escribe.
  await q("create function public.prueba_crear_marcado(o uuid,t uuid) returns uuid language plpgsql set search_path to '' as $f$declare i uuid;begin perform set_config('platinum.cheque_rpc','CREAR_MANUAL',true);insert into public.cheques(obra_id,trabajador_id,nombre,semana,importe,tipo_pago) values(o,t,'X','S12',1,'FINIQUITO') returning id into i;return i;end$f$");
  ok((await q('select public.prueba_crear_marcado($1,$2) id',[IDS.obraA,IDS.trabA3],'operadorA'))[0].id,'marca de RPC del servidor autoriza (agente 1)');
  await falla(q('truncate public.folios_cheque',[],'operadorA'),/permission denied/,'M7 sin TRUNCATE');
  await falla(q('select 1 from public.cheques',[],'anon'),/permission denied/,'M7 anon sin privilegios');});
 await sonda(async()=>{await rpc('control_eliminar_cheque',{p_cheque_id:IDS.Q3,p_motivo:'PRUEBA FICTICIA'},'contadora');
  await falla(q("update public.cheques set num_cheque='0001002',consecutivo='102' where id=$1",[IDS.Q3],'operadorA'),/Cambio protegido/,'D2 edición en papelera (cliente)');
  await falla(q("update public.cheques set eliminado=false where id=$1",[IDS.Q3],'admin'),/Cambio protegido/,'D2 restauración por cliente');
  // Código de servidor (SECURITY DEFINER) con sesión: tampoco edita la papelera.
  await q("create function public.prueba_editar_papelera(p uuid) returns void language sql security definer set search_path to '' as $f$update public.cheques set num_cheque='0001002',consecutivo='102',estatus='EXPEDIDO' where id=p$f$");
  await falla(q('select public.prueba_editar_papelera($1)',[IDS.Q3],'admin'),/papelera/,'D2 papelera inmutable también en servidor');});

 // --- I4: captura con versión, sin cambio de estatus, idempotente
 await sonda(async()=>{const o1=op();const r=await capturar(IDS.Q1,'0001001','101','operadorA',o1);
  eq([r.estado,r.cheque.estatus],['CAPTURADO','PENDIENTE'],'capturar no cambia estatus');
  ok((await capturar(IDS.Q1,'0001001','101','operadorA',o1)).repetida,'misma operación = repetida');
  await falla(operar('CAPTURAR_FOLIOS',{cheque_id:IDS.Q1,version:'2000-01-01T00:00:00+00:00',num_cheque:'0001003',consecutivo:'103',operacion_id:op()},'operadorA'),/cambió/,'versión vieja');
  await falla(operar('CAPTURAR_FOLIOS',{cheque_id:IDS.Q7,version:await v(IDS.Q7),num_cheque:'9',consecutivo:'9',operacion_id:o1},'operadorA'),/otra acción o cheque/,'operación reutilizada en otro cheque');
  await falla(capturar(IDS.Q6,'0000998','98'),/cancelado/,'no captura en CANCELADO');
  await falla(capturar(IDS.Q1,'0001101','111','operadorC'),/Sin permiso/,'otro centro no captura');
  await falla(capturar(IDS.Q1,'0001102','112','consultaA'),/Sin permiso/,'sin escritura no captura');});
 // --- I3: folio único por centro, incluidos papelera, anulados y sustituidos
 await sonda(async()=>{
  await falla(capturar(IDS.Q1,'1002','9102'),/Folio ocupado/,'folio de otro cheque activo');
  await falla(capturar(IDS.Q1,'999','9099'),/Folio ocupado/,'folio de cancelado físico');
  await capturar(IDS.Q1,'0001001','101');
  await rpc('control_eliminar_cheque_fisico',{p_cheque_id:IDS.Q1,p_motivo:'PRUEBA ERROR FISICO',p_numero_esperado:'0001001',p_consecutivo_esperado:'101',p_confirmado:true},'contadora');
  await falla(capturar(IDS.Q7,'0001001','7001'),/anulado o en papelera/,'D4 folio de cheque anulado reservado');
  await falla(sql("insert into public.cheques(obra_id,trabajador_id,nombre,semana,importe,tipo_pago,num_cheque,consecutivo) values($1,$2,'X','S12',1,'FINIQUITO','1001','7002')",[IDS.obraA,IDS.trabA3]),/anulado o en papelera|ux_cheques_num/,'D4 también en mantenimiento');
  await rpc('control_corregir_folios_cheque',{p_cheque:IDS.Q2,p_numero:'0001020',p_consecutivo:'120',p_version:(await ch(IDS.Q2)).updated_at},'operadorA');
  eq((await q("select count(*)::int n from platinum_internal.cheque_folios_sustituidos where cheque_id=$1",[IDS.Q2]))[0].n,2,'folios sustituidos registrados');
  await falla(capturar(IDS.Q7,'0001002','7003'),/ya lo usó/,'folio sustituido reservado');});

 // --- Expedir, I2 y B4
 await sonda(async()=>{await capturar(IDS.Q1,'0001001','101');const r=await expedir(IDS.Q1);
  eq([r.estado,r.cheque.estatus,r.cheque.obligacion_id],['EXPEDIDO','EXPEDIDO',IDS.obligA1],'expedir enlaza la obligación');ok(r.aplicacion_id,'expedir registra la aplicación');
  await falla(expedir(IDS.Q1),/PENDIENTES/,'doble expedición');
  const p=await pago(IDS.obraA,IDS.trabA1,1500);
  ok((await q("select count(*)::int n from public.control_eventos_integracion where accion='ALERTA_CHEQUE_Y_TRANSFERENCIA' and entidad_id=$1",[p]))[0].n===1,'D6 alerta al registrar transferencia tras expedir');
  await falla(aplicar(IDS.obligA1,p,1500,'contadora'),/saldo|aplicado/,'I2 no se aplica la transferencia sobre cheque aplicado');});
 await sonda(async()=>{await pago(IDS.obraA,IDS.trabA1,1500);await capturar(IDS.Q1,'0001001','101');
  await falla(expedir(IDS.Q1),/transferencia/,'I2 no expide con transferencia exitosa');});
 await sonda(async()=>{await sql('update public.control_obligaciones_pago set importe=1500.37 where id=$1',[IDS.obligA1]);await capturar(IDS.Q1,'0001001','101');
  const r=await expedir(IDS.Q1);eq([r.estado,r.cheque.obligacion_id,r.aplicacion_id],['EXPEDIDO',IDS.obligA1,null],'histórico con neto NOI ≠ obligación: se expide como hoy (sin aplicación automática)');
  eq((await operar('PERMISOS',{cheque_id:IDS.Q7},'operadorA')).motivo_bloqueo.expedir,'Captura número y consecutivo antes de expedir','permiso de expedir no compara contra la obligación');});
 await sonda(async()=>{await sql("update platinum_internal.prueba_respaldo set neto=1499 where trabajador_id=$1 and semana=10",[IDS.trabA1]);await capturar(IDS.Q1,'0001001','101');
  await falla(expedir(IDS.Q1),/coincidir/,'el importe se valida contra el respaldo NOI/recibo');});
 await sonda(async()=>{await pago(IDS.obraA,IDS.trabA4,4000,{contexto:{concepto:'FINIQUITO'}});await capturar(IDS.Q3,'0001004','104');
  await falla(expedir(IDS.Q3),/transferencia/,'B4 finiquito con transferencia del concepto aunque el importe difiera');});
 await sonda(async()=>{await pago(IDS.obraA,IDS.trabA4,4000);await capturar(IDS.Q3,'0001004','104');
  eq((await expedir(IDS.Q3)).estado,'EXPEDIDO','finiquito con transferencia de nómina (sin concepto, otro importe) sí se expide');});

 // --- Sustitución por transferencia (ruta única, diferida)
 await sonda(async()=>{await q("create table platinum_internal.prueba_cubrir(obligacion uuid)");
  await q("create function platinum_internal.prerregistro_cubrir(p uuid) returns jsonb language sql as $$insert into platinum_internal.prueba_cubrir values(p);select jsonb_build_object('cubierto',p)$$");
  const p=await pago(IDS.obraA,IDS.trabA1,1500);await aplicar(IDS.obligA1,p,1500,'contadora');
  ok(!(await ch(IDS.Q1)).eliminado,'diferida: aún no sustituye');await inmediato('contadora');
  const c=await ch(IDS.Q1);eq([c.eliminado,c.motivo_eliminado],[true,'SUSTITUIDO POR TRANSFERENCIA CONCILIADA'],'PENDIENTE sin folios se retira');
  eq((await q('select count(*)::int n from platinum_internal.prueba_cubrir where obligacion=$1',[IDS.obligA1]))[0].n,1,'llama prerregistro_cubrir');
  ok((await q("select count(*)::int n from public.control_bitacora where accion='SUSTITUIR_CHEQUE_POR_TRANSFERENCIA'"))[0].n>=1,'evidencia de la sustitución');});
 await sonda(async()=>{const p=await pago(IDS.obraC,IDS.trabC1,1700);await aplicar(IDS.obligC1,p,1700,'admin');await inmediato('admin');
  const c=await ch(IDS.Q4);eq([c.estatus,/Sustituido por transferencia conciliada/.test(c.observaciones)],['CANCELADO',true],'EXPEDIDO se cancela');
  eq((await cancelar('PREPARAR',{cheque_id:IDS.Q4},'admin')).estado,'SUSTITUIDO_TRANSFERENCIA','sin reposición tras sustitución');});
 await sonda(async()=>{const r=(await q("insert into public.reuniones_entrega_cheques(empresa_codigo,fecha_hora,estado,creada_por) values('BETA',now(),'PROGRAMADA',$1) returning id",[E.USUARIOS.admin.id]))[0].id;
  await q("insert into public.reunion_cheques_entrega(reunion_id,cheque_id,origen) values($1,$2,'MANUAL')",[r,IDS.Q4]);
  await falla(rpc('reunion_marcar_entregado',{p_reunion:r,p_cheque:IDS.Q4},'operadorA'),/Sin permiso/,'entrega fuera de alcance');
  await rpc('reunion_marcar_entregado',{p_reunion:r,p_cheque:IDS.Q4},'operadorC');eq((await ch(IDS.Q4)).estatus,'ENTREGADO','entrega en reunión');
  const p=await pago(IDS.obraC,IDS.trabC1,1700);
  await falla(aplicar(IDS.obligC1,p,1700,'admin'),/saldo/,'I2 cheque entregado y aplicado: la transferencia no se aplica');
  // Histórico: entregado sin aplicación vigente (retirada) y transferencia aplicada ⇒ la sustitución aborta (doble pago).
  await sql("update public.control_pago_aplicaciones set retirado_en=now(),retirado_por=$1,motivo_retiro='RETIRO DE PRUEBA FICTICIO' where obligacion_id=$2 and retirado_en is null",[E.USUARIOS.admin.id,IDS.obligC1]);
  await aplicar(IDS.obligC1,p,1700,'admin');
  await falla(inmediato('admin'),/Doble pago/,'ENTREGADO + transferencia aplicada aborta');});
 await sonda(async()=>{const p=await pago(IDS.obraA,IDS.trabA1,1500);
  await falla(aplicar(IDS.obligA1,p,1500,'operadorA'),/sin archivo bancario/,'D5 operador no aplica pago manual');
  const pi=await pago(IDS.obraA,IDS.trabA1,1500,{importado:true});await aplicar(IDS.obligA1,pi,1500,'operadorA');ok(true,'pago importado sí');});

 // --- ENTREGAR (decisión del coordinador): sólo EXPEDIDO, versión, alcance, idempotente, sin doble pago
 const entregar=async(id,u='operadorA',o=op(),extra={})=>operar('ENTREGAR',{cheque_id:id,version:await v(id),operacion_id:o,...extra},u);
 await sonda(async()=>{
  await falla(entregar(IDS.Q1),/EXPEDIDOS/,'ENTREGAR desde PENDIENTE rechazado');
  await falla(operar('ENTREGAR',{cheque_id:IDS.Q2,version:'2000-01-01T00:00:00+00:00',operacion_id:op()},'operadorA'),/cambió/,'ENTREGAR con versión vieja');
  await falla(entregar(IDS.Q2,'operadorC'),/Sin permiso/,'ENTREGAR de otro centro');
  await falla(entregar(IDS.Q2,'consultaA'),/Sin permiso/,'ENTREGAR sin escritura');
  const o1=op(),r=await entregar(IDS.Q2,'operadorA',o1,{nota:'ENTREGA FICTICIA',fecha_entrega:new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City'}).format(new Date())});
  eq([r.estado,r.cheque.estatus],['ENTREGADO','ENTREGADO'],'ENTREGAR desde EXPEDIDO');
  ok((await entregar(IDS.Q2,'operadorA',o1)).repetida,'ENTREGAR doble con la misma operación es idempotente');
  await falla(entregar(IDS.Q2,'operadorA'),/EXPEDIDOS/,'ENTREGAR de nuevo con otra operación no repite efectos');
  ok((await q("select count(*)::int n from public.control_bitacora where accion='ENTREGAR_CHEQUE' and entidad_id=$1",[IDS.Q2]))[0].n===1,'ENTREGAR auditado');
  eq((await q('select count(*)::int n from public.control_pago_aplicaciones where obligacion_id=$1 and retirado_en is null',[IDS.obligA2]))[0].n,1,'ENTREGAR no duplica la aplicación');});
 await sonda(async()=>{const p=await pago(IDS.obraC,IDS.trabC1,1700);await aplicar(IDS.obligC1,p,1700,'admin');
  await falla(entregar(IDS.Q4,'operadorC'),/transferencia u otro pago/,'ENTREGAR con transferencia aplicada rechazado');});
 await sonda(async()=>{await pago(IDS.obraC,IDS.trabC1,1700);
  await falla(entregar(IDS.Q4,'operadorC'),/transferencia u otro pago/,'ENTREGAR con transferencia exitosa registrada rechazado');});
 await sonda(async()=>{await falla(entregar(IDS.Q4,'operadorC',op(),{fecha_entrega:'2999-01-01'}),/futura/,'fecha de entrega futura');});
 { const pa=await operar('PERMISOS',{cheque_id:IDS.Q2},'operadorA'),pp=await operar('PERMISOS',{cheque_id:IDS.Q1},'operadorA');
  eq([pa.puede.entregar,pp.puede.entregar,pp.motivo_bloqueo.entregar],[true,false,'Sólo se entregan cheques EXPEDIDOS'],'PERMISOS.entregar');
  const fl=(await rpc('control_cheques_listar',{p_datos:{}},'operadorA')).filas.find(f=>f.id===IDS.Q2);eq(fl.puede.entregar,true,'listar incluye puede.entregar'); }

 // --- I5: reposición y cancelación sin reposición
 await sonda(async()=>{const d={cheque_id:IDS.Q2,operacion_id:op(),version:await v(IDS.Q2),confirmacion:'CANCELAR Y CREAR REPOSICION',motivo:'PRUEBA FICTICIA'};
  eq((await cancelar('CONFIRMAR',d,'contadora')).estado,'COMPLETO','reposición');ok(['COMPLETO','EXISTENTE'].includes((await cancelar('CONFIRMAR',d,'contadora')).estado),'reposición idempotente');
  const nuevo=(await q("select obligacion_id from public.cheques where reemplaza_cheque_id=$1",[IDS.Q2]))[0];eq(nuevo.obligacion_id,IDS.obligA2,'el reemplazo conserva obligacion_id del original');});
 // P09: original histórico con obligacion_id nulo — enlazable 1:1 y ambiguo.
 const sinObligacion=async id=>{await env.db.exec('alter table public.cheques disable trigger user');await sql('update public.cheques set obligacion_id=null where id=$1',[id]);await env.db.exec('alter table public.cheques enable trigger user');};
 await sonda(async()=>{await sinObligacion(IDS.Q2);
  const r=await cancelar('CONFIRMAR',{cheque_id:IDS.Q2,operacion_id:op(),version:await v(IDS.Q2),confirmacion:'CANCELAR Y CREAR REPOSICION',motivo:'PRUEBA FICTICIA'},'contadora');
  eq([r.estado,r.obligacion_id,r.reemplazo.obligacion_id],['COMPLETO',IDS.obligA2,IDS.obligA2],'P09 reposición de original sin obligación: se resuelve 1:1');
  ok((await q("select count(*)::int n from public.control_bitacora where accion='ENLAZAR_REPOSICION_OBLIGACION'"))[0].n===1,'enlace registrado');});
 await sonda(async()=>{await sinObligacion(IDS.Q2);
  await q('alter table public.control_obligaciones_pago drop constraint control_obligaciones_pago_obra_id_semana_trabajador_id_tipo_key');
  await q("insert into public.control_obligaciones_pago(cierre_origen,cierre_id,version_id,obra_id,trabajador_id,semana,tipo,nombre,importe,metodo) values(gen_random_uuid(),$1,$2,$3,$4,10,'NOMINA','DUPLICADA FICTICIA',1800,'CHEQUE')",[IDS.cierreA,IDS.versionA,IDS.obraA,IDS.trabA2]);
  const r=await cancelar('CONFIRMAR',{cheque_id:IDS.Q2,operacion_id:op(),version:await v(IDS.Q2),confirmacion:'CANCELAR Y CREAR REPOSICION',motivo:'PRUEBA FICTICIA'},'contadora');
  eq([r.estado,r.obligacion_id,r.reemplazo.obligacion_id,r.candidatos],['COMPLETO',null,null,2],'P09 ambiguo: no adivina');
  ok((await q("select count(*)::int n from public.control_bitacora where accion='REPOSICION_SIN_OBLIGACION'"))[0].n===1,'ambigüedad registrada en bitácora');});
 await sonda(async()=>{const p=await pago(IDS.obraA,IDS.trabA2,1800,{importado:true});
  const ev=(await q("insert into public.control_evidencias_pago(obra_id,trabajador_id,semana,clave,importe,pago_id) values($1,$2,10,'BANCO:prueba',1800,$3) returning id",[IDS.obraA,IDS.trabA2,p]))[0].id;
  await q("insert into public.control_pago_aplicaciones(obra_id,obligacion_id,evidencia_id,version_id,importe,actor_id,clave_idempotencia,motivo) values($1,$2,$3,$4,1800,$5,gen_random_uuid(),'APLICACION HISTORICA FICTICIA')",[IDS.obraA,IDS.obligA2,ev,IDS.versionA,E.USUARIOS.admin.id]);
  eq((await cancelar('PREPARAR',{cheque_id:IDS.Q2,version:await v(IDS.Q2)},'contadora')).estado,'BLOQUEADO_PAGO','reposición bloqueada si la obligación ya está pagada por banco');});
 await sonda(async()=>{const o1=op(),d={cheque_id:IDS.Q2,version:await v(IDS.Q2),operacion_id:o1,motivo:'PRUEBA CANCELACION FICTICIA'};
  await falla(cancelar('CANCELAR_SIN_REPOSICION',{...d,paso:'PREPARAR'},'operadorA'),/permiso/,'operador sin permiso de cancelar');
  const pr=await cancelar('CANCELAR_SIN_REPOSICION',{...d,paso:'PREPARAR'},'contadora');eq([pr.estado,pr.aplicaciones_a_retirar],['LISTO',1],'preparar');
  await falla(cancelar('CONFIRMAR_SIN_REPOSICION',{...d,motivo:'corto'},'contadora'),/motivo/,'motivo ≥ 10');
  const r=await cancelar('CONFIRMAR_SIN_REPOSICION',d,'contadora');eq([r.estado,r.aplicaciones_retiradas,r.obligacion.estado],['CANCELADO',1,'PENDIENTE'],'cancelar sin reposición reabre la obligación');
  ok((await cancelar('CONFIRMAR_SIN_REPOSICION',d,'contadora')).repetida,'misma operación = repetida');
  eq((await cancelar('CONFIRMAR_SIN_REPOSICION',{...d,operacion_id:op()},'contadora')).estado,'YA_CANCELADO','otra operación no repite efectos');
  await falla(cancelar('CANCELAR_SIN_REPOSICION',{cheque_id:IDS.Q1,version:await v(IDS.Q1),paso:'PREPARAR'},'contadora'),/usa Eliminar/,'sin folios se elimina, no se cancela');});

 // --- I6: eliminar (retiro lógico)
 await sonda(async()=>{const o1=op();const r=await operar('ELIMINAR',{cheque_id:IDS.Q7,version:await v(IDS.Q7),motivo:'PRUEBA RETIRO FICTICIO',operacion_id:o1},'contadora');
  eq([r.estado,r.eliminado],['ELIMINADO',true],'eliminar pendiente sin folios');
  ok((await operar('ELIMINAR',{cheque_id:IDS.Q7,version:'x',motivo:'PRUEBA RETIRO FICTICIO',operacion_id:o1},'contadora')).repetida,'eliminar idempotente');
  await falla(operar('ELIMINAR',{cheque_id:IDS.Q1,version:await v(IDS.Q1),motivo:'PRUEBA RETIRO FICTICIO',operacion_id:op()},'operadorA'),/permiso/,'sin permiso');
  await falla(operar('ELIMINAR',{cheque_id:IDS.Q2,version:await v(IDS.Q2),motivo:'PRUEBA RETIRO FICTICIO',operacion_id:op()},'contadora'),/PENDIENTES/,'expedido no se elimina');
  const l=await rpc('control_eliminar_cheque',{p_cheque_id:IDS.Q3,p_motivo:'X'},'contadora');eq([l.id,l.eliminado],[IDS.Q3,true],'firma heredada conserva respuesta');
  eq(l.obligacion.id,IDS.obligA4,'devuelve la obligación pendiente');});
 await sonda(async()=>{await pago(IDS.obraA,IDS.trabA1,1500);
  await falla(operar('ELIMINAR',{cheque_id:IDS.Q1,version:await v(IDS.Q1),motivo:'PRUEBA RETIRO FICTICIO',operacion_id:op()},'contadora'),/transferencia/,'con pago exitoso no se elimina');});
 await sonda(async()=>{await capturar(IDS.Q1,'0001001','101');
  await falla(operar('ELIMINAR',{cheque_id:IDS.Q1,version:await v(IDS.Q1),motivo:'PRUEBA RETIRO FICTICIO',operacion_id:op()},'contadora'),/Cancelar/,'con folios se cancela');});
 // --- D3: error físico de un EXPEDIDO
 await sonda(async()=>{const r=await rpc('control_eliminar_cheque_fisico',{p_cheque_id:IDS.Q2,p_motivo:'PRUEBA ERROR FISICO',p_numero_esperado:'0001002',p_consecutivo_esperado:'102',p_confirmado:true},'admin');
  eq([r.estatus_archivo,r.aplicaciones_retiradas],['CANCELADO',1],'D3 ruta de error físico restaurada');});
 // --- I1: un cheque activo por obligación; regla semanal acotada al centro
 await sonda(async()=>{await sql('update public.cheques set obligacion_id=$1 where id=$2',[IDS.obligA4,IDS.Q3]);
  await falla(sql("insert into public.cheques(obra_id,trabajador_id,nombre,semana,importe,tipo_pago,obligacion_id) values($1,$2,'X','S12',5000,'FINIQUITO',$3)",[IDS.obraA,IDS.trabA4,IDS.obligA4]),/ux_cheque_obligacion_activa/,'I1 por obligación');
  await falla(sql("insert into public.cheques(obra_id,trabajador_id,nombre,semana,importe,tipo_pago) values($1,$2,'X','S10',5000,'FINIQUITO')",[IDS.obraA,IDS.trabA4]),/CHEQUE DUPLICADO/,'I1 por centro y semana');
  ok((await sql("insert into public.cheques(obra_id,trabajador_id,nombre,semana,importe,tipo_pago) values($1,$2,'X','S10',5000,'FINIQUITO') returning id",[IDS.obraB,IDS.trabA4])).rows.length===1,'otro centro no choca');});
 // --- I7: listar y permisos
 const L=(d,u)=>rpc('control_cheques_listar',{p_datos:d},u);
 const la=await L({},'operadorA');eq([la.total,new Set(la.filas.map(f=>f.obra_id)).size],[5,1],'operador A: sólo su centro');
 const f2=la.filas.find(f=>f.id===IDS.Q2);eq([f2.obligacion.estado,f2.puede.expedir,f2.puede.capturar,f2.respaldo.aplicado],['PAGADA',false,true,1800],'fila con obligación y permisos');
 ok(f2.periodo&&f2.periodo.desde,'periodo');
 eq((await L({obra_ids:[IDS.obraA]},'operadorC')).total,0,'otro centro no lista A');
 eq((await L({estatus:['EXPEDIDO']},'admin')).total,3,'filtro estatus');
 eq((await L({por_pagina:2,pagina:1},'admin')).filas.length,2,'paginación');
 eq((await L({q:'persona a1'},'admin')).total,2,'búsqueda sin acentos/mayúsculas');
 eq((await L({concepto:'FINIQUITO'},'admin')).total,1,'filtro concepto');
 eq((await L({respaldo:'CON_PAGO'},'admin')).total,0,'filtro respaldo');
 ok((await L({},'contadora')).conteos.PENDIENTE===3,'conteos');
 await falla(operar('PERMISOS',{cheque_id:IDS.Q1},'operadorC'),/Sin permiso/,'PERMISOS fuera de alcance');
 const pm=await operar('PERMISOS',{cheque_id:IDS.Q1},'contadora');eq([pm.puede.eliminar,pm.puede.expedir,pm.puede.cancelar],[true,false,false],'PERMISOS');
 eq((await env.huella()).hash,h1,'huella intacta tras todas las sondas');

 // --- Reversión y re-aplicación
 await env.revertir('agente3');
 for(const f of REEMPLAZADAS)eq(await md5(f),MANIFIESTO[f],'revertida: '+f);
 eq((await env.huella()).hash,h0,'reversión: obligacion_id rellenado vuelve a nulo y nada más cambia');
 eq(await rell(),{n:4,act:4,vig:0},'reversión marca el relleno como revertido');eq(await foto(),f0,'reversión sin disparar triggers');
 ok((await q("select count(*)::int n from pg_indexes where indexname='ux_cheque_sueldo_finiquito_semana'"))[0].n===1,'índice previo restaurado');
 await env.migrar('agente3');ok(await md5('control_eliminar_cheque(uuid,text)')!==MANIFIESTO['control_eliminar_cheque(uuid,text)'],'se puede volver a aplicar');
 eq([(await env.huella()).hash,await rell()],[h1,{n:4,act:4,vig:4}],'re-aplicar tras revertir vuelve a rellenar igual');
 console.log(`PASS integridad de cheques: ${n} comprobaciones (I1–I8, D1–D7, idempotencia, huella y reversión).`);
}finally{await env.cerrar();}})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
