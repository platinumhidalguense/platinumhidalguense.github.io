// Capturar número y consecutivo expide el cheque (15/12/2026), en PostgreSQL local (PGlite) con las funciones privadas
// tal como están en producción (mismo md5), sus disparadores y datos ficticios:
// 1) antes del cambio, CAPTURAR_FOLIOS dejaba el cheque PENDIENTE;
// 2) ahora un PENDIENTE con número y consecutivo queda EXPEDIDO en la misma operación, con su auditoría y obligación;
// 3) si la expedición no procede (importe sin respaldo, obligación pagada, transferencia, versión vieja) no se guarda nada;
// 4) corregir folios de un EXPEDIDO no cambia su estatus; los reintentos son idempotentes;
// 5) la reposición de un cancelado se expide al capturar sus folios nuevos.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const SOPORTE=require('./soporte_cheques_operar_pg.cjs');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const ultima=suf=>fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith(suf)).sort().pop();
const mig=ultima('_cheques_folios_expiden.sql'),repo=ultima('_cheques_reponer_cancelados.sql');
const base=path.join(root,'work/cheques_reponer_cancelados_base.sql'),folios=path.join(root,'work/cheques_folios_base.sql');
if(!mig||!repo||!fs.existsSync(base)||!fs.existsSync(folios)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de folios que expiden requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'65000000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA=u(1),ACTOR=u(2),W=i=>u(100+i);
// Producción tras la reposición de cancelados (15/12/2026) y funciones de captura y expedición vigentes.
const PROD={cheque_permisos:'b2061f0553376ae3132a599ee473793e',reposicion_instrumento_permitida:'66a36688b00119561f6394a9654b1e9a',validar_neto_cheque_noi:'fb51a3aed4fda7b502757f322dcf11a0',
 cheque_estado_fisico:'5a5d25a4d15d5e7050e5a2d249f4638a',control_cheque_operar:'9ecda59fc5f3e2a43335fdef972ac81e',cheque_capturar_folios:'a9afcd8675ed5954d736162fe7deef4c',
 cheque_expedir:'1243c494350456bdba2ed4a7653e3bb9',cheque_resumen:'9a37603627ff1a66f0b0065ca82c11fd',cheque_tomar:'a4921eae148da86ef96050f2447a391f',
 cheque_op_previa:'ec8371f8f6eb0bd64416c048668d07a8',cheque_op_registrar:'cd96fa1253179f7b87d5b76e38d09e6e',cheque_marcar:'9ab2ce02bd1731ace43d112bc4ece24b',
 cancelar_reponer_cheque:'a25b990f7b3b00790afdbcf9e1c691ce',control_cancelar_reponer_cheque:'23546611470e942b550ddf2d3e306b61',reposicion_contexto_validar:'485d6482994fc93b39c9f088c8c5d132',
 pagos_nomina_guardar:'c3cc882d88b90bf528864de04bf7e733'};
const sinGuardas=s=>s.replace(/do \$g\$[\s\S]*?end \$g\$;/g,'');
(async()=>{
 const db=new PGlite();
 await db.exec(SOPORTE.ESQUEMA);
 await db.exec(`create function public.app_es_vip() returns boolean language sql stable as $$select false$$;
  create table platinum_internal.cheque_operaciones(id uuid primary key,accion text not null,cheque_id uuid,actor_id uuid,datos jsonb,resultado jsonb,creado_en timestamptz default now());
  create table platinum_internal.prueba_conflicto(trabajador_id uuid primary key);
  create or replace function platinum_internal.cheque_transferencia_conflicto(o uuid,t uuid,s integer,tp text,imp numeric) returns boolean language sql stable as $$select exists(select 1 from platinum_internal.prueba_conflicto c where c.trabajador_id=t)$$;`);
 await db.exec(fs.readFileSync(base,'utf8'));
 await db.exec(sinGuardas(fs.readFileSync(path.join(dir,repo),'utf8')));
 await db.exec(fs.readFileSync(folios,'utf8'));
 const huella=async()=>Object.fromEntries((await db.query(`select p.proname,md5(pg_get_functiondef(p.oid)) h from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname in('public','platinum_internal') and p.proname=any($1)`,[Object.keys(PROD)])).rows.map(r=>[r.proname,r.h]));
 eq(await huella(),PROD,'Las funciones de la prueba son las de producción');
 await SOPORTE.disparadores(db);
 // Datos ficticios: finiquitos PENDIENTES de personas ficticias con y sin respaldo.
 await db.query("insert into public.obras values($1,'CENTRO FICTICIO','EMP')",[OBRA]);
 for(let i=1;i<=9;i++)await db.query("insert into public.trabajadores(id,obra_id,no_trab,primer_apellido,segundo_apellido,nombres,estatus,contratista) values($1,$2,$3,'PERSONA',$4,'PRUEBA','BAJA','CONTRATISTA FICTICIO')",[W(i),OBRA,700+i,'F'+i]);
 await db.exec('alter table public.cheques disable trigger user');
 const sembrar=async(i,sem,estatus,importe,folio='',extra={})=>{const id=u(200+i);await db.query(`insert into public.cheques(id,obra_id,trabajador_id,no_trab,nombre,puesto,contratista,curp,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,creado_por,created_at,updated_at)
  values($1,$2,$3,$4,$5,'AYUDANTE','CONTRATISTA FICTICIO','XEXX010101HNEXXXA4',$6,'PERIODO FICTICIO',$7,$8,$9,$10,$11,'captura de prueba',now()-interval '3 days',now()-interval '2 days')`,
  [id,OBRA,W(i),700+i,'PERSONA F'+i+' PRUEBA','S'+sem,importe,extra.tipo||'FINIQUITO',folio,folio?'000'+folio:'',estatus]);return id;};
 const A=await sembrar(1,40,'PENDIENTE',1000),B=await sembrar(2,40,'PENDIENTE',500),C=await sembrar(3,40,'PENDIENTE',800),D=await sembrar(4,40,'PENDIENTE',900);
 const E=await sembrar(5,41,'EXPEDIDO',700,'5005'),G=await sembrar(6,42,'PENDIENTE',650),R=await sembrar(7,43,'CANCELADO',634.66,'7007');
 await db.exec('alter table public.cheques enable trigger user');
 const coincide=(i,s,tp,neto)=>db.query("insert into platinum_internal.prueba_respaldo values($1,$2,$3,jsonb_build_object('estado','COINCIDE','neto',$4::numeric,'origen','XML timbrado ficticio'))",[W(i),s,tp,neto]);
 await coincide(1,40,'FINIQUITO',1000);await coincide(3,40,'FINIQUITO',800);await coincide(4,40,'FINIQUITO',900);await coincide(5,41,'FINIQUITO',700);await coincide(6,42,'FINIQUITO',650);
 await coincide(7,43,'FINIQUITO',634.67);
 // B: el respaldo no coincide con el importe. C: su obligación ya se pagó por banco. D: transferencia exitosa.
 await db.query("insert into platinum_internal.prueba_respaldo values($1,40,'FINIQUITO',jsonb_build_object('estado','COINCIDE','neto',512.40,'origen','XML timbrado ficticio'))",[W(2)]);
 await db.query("insert into public.control_obligaciones_pago(id,obra_id,trabajador_id,semana,tipo,importe) values($1,$2,$3,40,'FINIQUITO',1000),($4,$2,$5,40,'FINIQUITO',800)",[u(301),OBRA,W(1),u(303),W(3)]);
 await db.query("insert into public.pagos(id,obra_id,trabajador_id,semana,estado,importe,medio,fecha_pago) values($1,$2,$3,'S40','EXITOSO',800,'TRANSFERENCIA','2026-12-01')",[u(401),OBRA,W(3)]);
 await db.query('insert into public.control_evidencias_pago(id,pago_id) values($1,$2)',[u(402),u(401)]);
 await db.query('insert into public.control_pago_aplicaciones(id,obligacion_id,evidencia_id,importe) values($1,$2,$3,800)',[u(403),u(303),u(402)]);
 await db.query('insert into platinum_internal.prueba_conflicto values($1)',[W(4)]);
 await db.query("select set_config('prueba.uid',$1,false)",[ACTOR]);
 const fila=async id=>(await db.query('select *,updated_at::text version from public.cheques c where id=$1',[id])).rows[0];
 let opn=0;const nuevaOp=()=>u(900+(++opn));
 const operar=async(accion,id,extra={})=>{const q=await fila(id);return (await db.query('select public.control_cheque_operar($1,$2::jsonb) r',[accion,JSON.stringify({cheque_id:id,version:extra.version??q.version,operacion_id:extra.op||nuevaOp(),...extra.datos})])).rows[0].r;};
 const capturar=(id,num,con,extra={})=>operar('CAPTURAR_FOLIOS',id,{...extra,datos:{num_cheque:num,consecutivo:con}});
 const falla=async(fn,re,m)=>{try{await fn();}catch(e){ok(re.test(e.message),m+': '+e.message);return e;}assert.fail(m+': no falló');};
 const auditoria=async(id,accion)=>(await db.query('select count(*)::int c from platinum_internal.prueba_auditoria where id=$1 and accion=$2',[id,accion])).rows[0].c;
 const ops=async()=>(await db.query('select count(*)::int c from platinum_internal.cheque_operaciones')).rows[0].c;

 // 1) Antes: capturar folios dejaba el cheque PENDIENTE y la expedición era aparte.
 const r0=await capturar(G,'6006','0006006');eq([r0.estado,r0.cheque.estatus,(await fila(G)).estatus],['CAPTURADO','PENDIENTE','PENDIENTE'],'Antes: folios sin expedir');
 eq((await operar('EXPEDIR',G)).estado,'EXPEDIDO','Antes: Expedir era una acción aparte');

 // Migración (con su guarda md5: las definiciones son las de producción).
 await db.exec(fs.readFileSync(path.join(dir,mig),'utf8'));
 ok((await huella()).cheque_capturar_folios!==PROD.cheque_capturar_folios,'cheque_capturar_folios reemplazada');
 eq((await huella()).cheque_expedir,PROD.cheque_expedir,'cheque_expedir sin cambios');
 await falla(()=>db.exec(fs.readFileSync(path.join(dir,mig),'utf8')),/cambió; revisa/,'La guarda impide reaplicar sobre otra definición');

 // 2) Captura que expide.
 const op=nuevaOp(),r1=await capturar(A,'1001','0001001',{op});
 eq([r1.estado,r1.expedido,r1.cheque.estatus,r1.cheque.num_cheque,r1.cheque.consecutivo],['EXPEDIDO',true,'EXPEDIDO','1001','0001001'],'Número y consecutivo: EXPEDIDO en la misma operación');
 ok(Object.prototype.hasOwnProperty.call(r1,'aplicacion_id'),'Informa la aplicación del pago como Expedir');
 const a1=await fila(A);eq([a1.estatus,a1.num_cheque,a1.consecutivo,a1.obligacion_id],['EXPEDIDO','1001','0001001',u(301)],'Guardado y ligado a su obligación');
 eq([await auditoria(A,'CAPTURAR_FOLIOS_CHEQUE'),await auditoria(A,'EXPEDIR_CHEQUE')],[1,1],'Auditoría de captura y de expedición');
 const rep=await capturar(A,'1001','0001001',{op,version:r1.cheque.version});eq([rep.estado,rep.repetida,rep.cheque.estatus],['EXPEDIDO',true,'EXPEDIDO'],'Reintento con la misma operación: mismo resultado');
 eq([await auditoria(A,'CAPTURAR_FOLIOS_CHEQUE'),await auditoria(A,'EXPEDIR_CHEQUE')],[1,1],'El reintento no duplica');

 // 3) Si no puede expedirse no se guarda nada y se explica.
 const sinCambio=async(id,m)=>{const q=await fila(id);eq([q.estatus,q.num_cheque,q.consecutivo],['PENDIENTE','',''],m+': sigue PENDIENTE y sin folios');};
 let o0=await ops();
 await falla(()=>capturar(B,'2002','0002002'),/No se guardaron los folios: con número y consecutivo el cheque se expide y la expedición no procede\..*(neto|importe|respaldo|NOI|recibo)/i,'Importe distinto del respaldo');
 await sinCambio(B,'Importe distinto');eq(await auditoria(B,'CAPTURAR_FOLIOS_CHEQUE'),0,'Sin auditoría de una captura rechazada');eq(await ops(),o0,'Sin operación registrada');
 await falla(()=>capturar(C,'3003','0003003'),/No se guardaron los folios.*ya tiene un pago aplicado/,'Obligación pagada por banco');await sinCambio(C,'Obligación pagada');
 await falla(()=>capturar(D,'4004','0004004'),/No se guardaron los folios.*transferencia exitosa/,'Transferencia exitosa');await sinCambio(D,'Transferencia');
 const vieja=(await fila(D)).version;await db.query("delete from platinum_internal.prueba_conflicto");
 await db.query("select pg_sleep(0.01)");await db.query("update public.cheques set observaciones='nota ficticia' where id=$1",[D]);
 await falla(()=>capturar(D,'4004','0004004',{version:vieja}),/El cheque cambió/,'Versión vieja');await sinCambio(D,'Versión vieja');
 eq((await capturar(D,'4004','0004004')).estado,'EXPEDIDO','Resuelto el bloqueo, la captura expide');
 // Después de corregir el importe con su respaldo, B se captura y expide.
 await db.query("update platinum_internal.prueba_respaldo set respaldo=jsonb_set(respaldo,'{neto}','500'::jsonb) where trabajador_id=$1",[W(2)]);
 eq((await capturar(B,'2002','0002002')).cheque.estatus,'EXPEDIDO','Con respaldo que coincide se expide');

 // 4) Corrección de folios de un cheque EXPEDIDO: conserva el estatus.
 const r4=await capturar(E,'5055','0005055');eq([r4.estado,r4.expedido,r4.cheque.estatus],['CAPTURADO',false,'EXPEDIDO'],'Corregir folios de un EXPEDIDO no lo vuelve a expedir');
 eq(await auditoria(E,'EXPEDIR_CHEQUE'),0,'Sin expedición repetida');
 await falla(()=>capturar(A,'1009','0001009').then(()=>operar('EXPEDIR',A)),/Sólo se expiden cheques PENDIENTES/,'Expedir aparte ya no aplica a un expedido');
 await falla(()=>capturar(R,'7777','0007777'),/No se capturan folios en un cheque cancelado/,'Un cancelado no se captura');

 // 5) Reposición de un cancelado: la reposición PENDIENTE se expide al capturar sus folios nuevos (neto respaldado).
 const rp=await (async()=>{const q=await fila(R);const d={cheque_id:R,version:q.version,operacion_id:u(950),motivo:'Error de cálculo ficticio',confirmacion:'CANCELAR Y CREAR REPOSICION'};
  return (await db.query("select public.control_cancelar_reponer_cheque('CONFIRMAR',$1::jsonb) r",[JSON.stringify(d)])).rows[0].r;})();
 eq([rp.estado,rp.reemplazo.estatus,Number(rp.reemplazo.importe)],['COMPLETO','PENDIENTE',634.67],'Reposición PENDIENTE por el neto respaldado');
 await falla(()=>capturar(rp.reemplazo.id,'7007','0007007'),/No se guardaron los folios.*nuevo número de cheque/,'La reposición exige folio nuevo');
 const rr=await capturar(rp.reemplazo.id,'7070','0007070');eq([rr.estado,rr.cheque.estatus,Number(rr.cheque.importe)],['EXPEDIDO','EXPEDIDO',634.67],'Folios nuevos: la reposición queda EXPEDIDA');
 eq((await fila(R)).estatus,'CANCELADO','El original sigue cancelado');

 // Ningún cheque PENDIENTE queda con número y consecutivo.
 eq((await db.query("select count(*)::int c from public.cheques where estatus='PENDIENTE' and nullif(btrim(num_cheque),'') is not null and nullif(btrim(consecutivo),'') is not null")).rows[0].c,0,'Sin PENDIENTES con folios');
 console.log(`PASS folios que expiden (PostgreSQL): ${n} comprobaciones`);
})().catch(e=>{console.error('FAIL',e);process.exit(1);});
