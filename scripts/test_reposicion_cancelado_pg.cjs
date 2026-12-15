// Reposición de cheques ya cancelados (15/12/2026), en PostgreSQL local (PGlite) con las funciones privadas tal como
// están en producción (mismo md5) y datos ficticios:
// 1) antes del cambio un cheque CANCELADO sin reposición no podía reponerse;
// 2) ahora se repone sin volver a cancelarlo, por el neto respaldado (p. ej. el CFDI corrige un centavo), con folios
//    nuevos y expedición validada; el importe de la reposición queda fijo;
// 3) no se repone una excepción registrada, un sustituido por transferencia, un cheque con otro vigente, uno ya repuesto
//    o uno cuya obligación ya está pagada; sin respaldo fiscal se explica qué falta;
// 4) la cancelación con reposición de un cheque expedido no cambia;
// 5) «Nuevo cheque» de finiquito sin obligación indica usar Reponer en el cheque cancelado.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const ultima=suf=>fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith(suf)).sort().pop();
const mig=ultima('_cheques_reponer_cancelados.sql'),base=path.join(root,'work/cheques_reponer_cancelados_base.sql');
if(!mig||!fs.existsSync(base)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de reposición de cancelados requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
const SOPORTE=require('./soporte_cheques_operar_pg.cjs');
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'63000000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA=u(1),ACTOR=u(2),W=i=>u(100+i);
const PROD={cheque_marca:'5338ab8b45ee3473b8b75378c6c479eb',cheque_marcar:'9ab2ce02bd1731ace43d112bc4ece24b',es_reposicion_cheque:'89b3a72d97e6ef262ee81e125a41cd53',
 reposicion_contexto_igual:'f86509ee878ef9b50016f519aedfc3a5',reposicion_instrumento_permitida:'3556d81866716bac5b6ee778e61455c8',reposicion_contexto_validar:'485d6482994fc93b39c9f088c8c5d132',
 reposicion_cancelacion_permitida:'d9e315fc09281f1abbea957136b2fb01',reposicion_cancelar_guard:'d3759e5dd8e037b7ae944baf0c5e7482',cheque_permisos:'f78f973abdda34c03ed288bc692919e8',
 cancelar_reponer_cheque:'749edc4b9bce7b39490148489d948495',control_cancelar_reponer_cheque:'8521dc619f13fd2f8fbc39638d4d99da',cheque_reposicion_bloqueo:'9af9fa166c4986199c95f5fb877048ca',
 cheque_reposicion_enlazar:'e797d322b79f3d3312a5974af7186d19',validar_neto_cheque_noi:'fb51a3aed4fda7b502757f322dcf11a0',es_captura_cheque_existente:'2cd8fe098244f0e3520f1eb711bc3e6f',
 cheque_excepcion_sin_reposicion_trg:'f7c421659d25a6b78b49a9f9b1d15fb1',fn_cheque_unico_por_semana:'94c8347a03e9ac85ca4f8990838934db',control_proteger_cheque_finiquito:'f3967b10ce4cb9614bc9d308d0c65eb1',
 control_bloquear_cheque_sin_servicio:'f06921bebb8f6864e957e2620b980518',cheque_estado_fisico:'5a5d25a4d15d5e7050e5a2d249f4638a',pagos_nomina_guardar:'c3cc882d88b90bf528864de04bf7e733',
 cheque_importe_permiso:'d5fc273c55e8d0f4872e0be2ad335b64',cheque_crear_resumen:'3243feee1980be70062e064b9d29baaa'};
const sinGuardas=s=>s.replace(/do \$g\$[\s\S]*?end \$g\$;/g,'');
(async()=>{
 const db=new PGlite();
 await db.exec(SOPORTE.ESQUEMA);
 // Definiciones vigentes del servidor: se exige el mismo md5 que producción antes de probar sobre ellas.
 await db.exec(fs.readFileSync(base,'utf8'));
 const huellas=(await db.query(`select p.proname,md5(pg_get_functiondef(p.oid)) h from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname in('public','platinum_internal') and p.proname=any($1)`,[Object.keys(PROD)])).rows;
 eq(Object.fromEntries(huellas.map(r=>[r.proname,r.h])),PROD,'Las funciones de la prueba son las de producción');
 await SOPORTE.disparadores(db);
 // Datos ficticios.
 await db.query("insert into public.obras values($1,'CENTRO FICTICIO','EMP')",[OBRA]);
 for(let i=1;i<=11;i++)await db.query("insert into public.trabajadores(id,obra_id,no_trab,primer_apellido,segundo_apellido,nombres,estatus,contratista) values($1,$2,$3,'PERSONA',$4,'PRUEBA','BAJA','CONTRATISTA FICTICIO')",[W(i),OBRA,900+i,'N'+i]);
 await db.exec('alter table public.cheques disable trigger user');
 const sembrar=async(id,i,sem,tipo,estatus,importe,folio,extra={})=>{await db.query(`insert into public.cheques(id,obra_id,trabajador_id,no_trab,nombre,puesto,contratista,curp,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,observaciones,creado_por,cierre_id,obligacion_id,created_at,updated_at)
  values($1,$2,$3,$4,$5,'AYUDANTE','CONTRATISTA FICTICIO','XEXX010101HNEXXXA4',$6,'PERIODO FICTICIO',$7,$8,$9,$10,$11,$12,'captura histórica',$13,$14,now()-interval '30 days',now()-interval '20 days')`,
  [id,OBRA,W(i),900+i,'PERSONA N'+i+' PRUEBA','S'+sem,importe,tipo,folio,folio?'C-'+folio:'',estatus,extra.obs||'',extra.cierre||null,extra.obligacion||null]);};
 const A=u(201),B=u(202),C=u(203),D=u(204),D2=u(214),E=u(205),F=u(206),H=u(207),I=u(208),J=u(209),K=u(210);
 await sembrar(A,1,23,'FINIQUITO','CANCELADO',634.66,'1001');await sembrar(B,2,10,'FINIQUITO','CANCELADO',572.67,'1002');
 await sembrar(C,3,30,'FINIQUITO','CANCELADO',576.81,'1003',{obligacion:u(303)});await sembrar(D,4,22,'FINIQUITO','CANCELADO',841.34,'1004');await sembrar(D2,4,22,'FINIQUITO','PENDIENTE',737.20,'');
 await sembrar(E,5,15,'FINIQUITO','CANCELADO',30.35,'1005',{obs:'Sustituido por transferencia conciliada (ficticio)'});await sembrar(F,6,5,'FINIQUITO','EXPEDIDO',100.01,'1006');
 await sembrar(H,7,27,'FINIQUITO','CANCELADO',221.32,'1007',{cierre:u(401)});await sembrar(I,8,12,'CHEQUE','CANCELADO',1500,'1008');await sembrar(J,9,9,'FINIQUITO','CANCELADO',645.51,'1009');
 await sembrar(K,10,24,'FINIQUITO','CANCELADO',634.66,'1010');
 await db.exec('alter table public.cheques enable trigger user');
 await db.query("insert into public.control_cierres_nomina(id,obra_id,semana,estado,snapshot,archivo_noi) values($1,$2,27,'TIMBRADO','{\"hasta\":\"2026-07-05\"}','noi.xlsx')",[u(401),OBRA]);
 await db.query("insert into public.control_obligaciones_pago(id,obra_id,trabajador_id,semana,tipo,importe,cierre_id) values($1,$2,$3,30,'FINIQUITO',576.81,null),($4,$2,$5,27,'FINIQUITO',221.32,$6),($7,$2,$8,9,'FINIQUITO',645.51,null)",[u(303),OBRA,W(3),u(307),W(7),u(401),u(309),W(9)]);
 await db.query("insert into platinum_internal.cheques_excepcion_sin_reposicion(obligacion_id,obra_id,trabajador_id,semana,tipo_pago,cheque_id,motivo) values($1,$2,$3,30,'FINIQUITO',$4,'Excepción ficticia autorizada')",[u(303),OBRA,W(3),C]);
 // La obligación de J ya se pagó por banco.
 await db.query("insert into public.pagos(id,obra_id,trabajador_id,semana,estado,importe,medio,fecha_pago) values($1,$2,$3,'S9','EXITOSO',645.51,'TRANSFERENCIA','2026-03-02')",[u(501),OBRA,W(9)]);
 await db.query('insert into public.control_evidencias_pago(id,pago_id) values($1,$2)',[u(502),u(501)]);
 await db.query('insert into public.control_pago_aplicaciones(id,obligacion_id,evidencia_id,importe) values($1,$2,$3,645.51)',[u(503),u(309),u(502)]);
 const coincide=(i,s,tp,neto,origen)=>db.query("insert into platinum_internal.prueba_respaldo values($1,$2,$3,jsonb_build_object('estado','COINCIDE','neto',$4::numeric,'origen',$5::text))",[W(i),s,tp,neto,origen]);
 await coincide(1,23,'FINIQUITO',634.67,'XML timbrado S23');await coincide(6,5,'FINIQUITO',120,'XML timbrado S5');await coincide(7,27,'FINIQUITO',221.32,'NOI S27');
 await coincide(8,12,'NOMINA',1500,'Recibo PDF timbrado S12');await coincide(10,24,'FINIQUITO',634.67,'XML timbrado S24');
 await db.query("select set_config('prueba.uid',$1,false)",[ACTOR]);
 const fila=async id=>(await db.query('select *,updated_at::text version,to_jsonb(c) j from public.cheques c where id=$1',[id])).rows[0];
 const permisos=async id=>(await db.query('select platinum_internal.cheque_permisos(c) p from public.cheques c where id=$1',[id])).rows[0].p;
 const llamar=async(id,accion='PREPARAR',extra={})=>{const q=await fila(id);return(await db.query('select public.control_cancelar_reponer_cheque($1,$2::jsonb) r',[accion,JSON.stringify({cheque_id:id,version:q.version,operacion_id:extra.op||u(600+Math.floor(Math.random()*999)),motivo:'Error de cálculo en el finiquito',confirmacion:'CANCELAR Y CREAR REPOSICION',...extra})])).rows[0].r;};
 const falla=async(fn,re,m)=>{try{await fn();}catch(e){ok(re.test(e.message),m+': '+e.message);return;}assert.fail(m+': no falló');};

 // 1) Antes del cambio: el cancelado sin reposición no se repone.
 const p0=await permisos(A);eq(p0.puede.reponer,false,'Antes: reponer bloqueado');ok(/expedidos o entregados/.test(p0.motivo_bloqueo.reponer),'Antes: motivo histórico');
 await falla(()=>llamar(A),/expedido o entregado/,'Antes: PREPARAR rechazado');

 // Migración (sin la guarda de md5 de producción, ya comprobado arriba).
 await db.exec(sinGuardas(fs.readFileSync(path.join(dir,mig),'utf8')));
 ok((await db.query("select pg_get_functiondef('platinum_internal.cheque_crear_resumen(uuid,integer,uuid,text)'::regprocedure) d")).rows[0].d.includes('usa «Reponer»'),'Nuevo cheque sugiere Reponer');

 // 2) Permisos por caso.
 const pA=await permisos(A);eq(pA.puede.reponer,true,'Cancelado sin reposición: reponer disponible');eq(pA.motivo_bloqueo.cancelar,'Ya está cancelado');eq(pA.puede.capturar,false,'Un cancelado no captura folios');
 eq((await permisos(B)).puede.reponer,true,'Sin respaldo: el permiso se concede y el respaldo se explica al preparar');
 const pC=await permisos(C);eq(pC.puede.reponer,false);ok(/Excepción registrada/.test(pC.motivo_bloqueo.reponer),'Excepción registrada');
 const pD=await permisos(D);eq(pD.puede.reponer,false);ok(/otro cheque vigente/.test(pD.motivo_bloqueo.reponer)&&/pendiente/.test(pD.motivo_bloqueo.reponer),'Otro cheque vigente');
 ok(/Sustituido por transferencia/.test((await permisos(E)).motivo_bloqueo.reponer),'Sustituido por transferencia');
 ok(/pagada por banco/.test((await permisos(J)).motivo_bloqueo.reponer),'Obligación pagada por banco');
 eq((await permisos(F)).puede.reponer,true,'Expedido: reponer sigue disponible');eq((await permisos(D2)).motivo_bloqueo.reponer,'Sólo se reponen cheques expedidos, entregados o cancelados sin reposición');

 // 3) Reposición del cancelado por el neto respaldado.
 const antesA=(await fila(A)).j;
 const prep=await llamar(A);eq(prep.estado,'LISTO');eq(prep.reposicion_de_cancelado,true);eq(Number(prep.importe_reposicion),634.67);eq(Number(prep.importe_original),634.66);eq(prep.respaldo,'XML timbrado S23');
 eq((await fila(A)).j,antesA,'PREPARAR no cambia el cancelado');
 await falla(async()=>db.query('select public.control_cancelar_reponer_cheque($1,$2::jsonb)',['CONFIRMAR',JSON.stringify({cheque_id:A,version:'2020-01-01T00:00:00Z',operacion_id:u(700),motivo:'Error de cálculo',confirmacion:'CANCELAR Y CREAR REPOSICION'})]),/cambió/,'Versión obsoleta');
 await falla(()=>llamar(A,'CONFIRMAR',{op:u(701),confirmacion:'OTRA'}),/Confirma el cheque/,'Frase de confirmación');
 const r=await llamar(A,'CONFIRMAR',{op:u(702)});eq(r.estado,'COMPLETO');eq(r.reposicion_de_cancelado,true);
 const s=r.reemplazo;eq(s.estatus,'PENDIENTE');eq(Number(s.importe),634.67,'Importe del CFDI');eq(s.reemplaza_cheque_id,A);eq([s.num_cheque,s.consecutivo],['',''],'Folios por capturar');
 for(const k of ['obra_id','trabajador_id','no_trab','nombre','puesto','contratista','curp','semana','periodo','tipo_pago','cierre_id','lote_nomina_id','origen_generacion'])eq(s[k],antesA[k],'Conserva '+k);
 ok(/cancelado 1001, consecutivo C-1001\. Importe por el neto respaldado \(XML timbrado S23\): 634\.67; el cancelado era 634\.66\. Motivo: Error de cálculo/.test(s.observaciones),'Observación de la reposición: '+s.observaciones);
 eq((await fila(A)).j,antesA,'El cancelado no se vuelve a cancelar ni cambia');
 const opA=(await db.query('select * from platinum_internal.cheque_reposicion_operaciones where original_id=$1',[A])).rows[0];
 eq([opA.estado,opA.antes.estatus,opA.contexto.reposicion_de_cancelado,Number(opA.contexto.importe_reposicion)],['COMPLETO','CANCELADO',true,634.67]);
 eq((await db.query("select count(*)::int c from platinum_internal.prueba_auditoria where accion='REPONER_CHEQUE_CANCELADO' and id=$1",[A])).rows[0].c,1,'Auditoría propia');
 const otra=await llamar(A,'CONFIRMAR',{op:u(702)});eq(otra.estado,'EXISTENTE','Reintento idempotente');eq(otra.reemplazo.id,s.id);
 eq((await db.query('select count(*)::int c from public.cheques where reemplaza_cheque_id=$1',[A])).rows[0].c,1,'Una sola reposición');
 ok(/Ya tiene reposición/.test((await permisos(A)).motivo_bloqueo.reponer),'Repuesto: no se repone dos veces');
 // Folios, importe fijo y expedición contra el respaldo.
 await db.query("update public.cheques set num_cheque='2001',consecutivo='C-2001' where id=$1",[s.id]);
 await falla(()=>db.query('update public.cheques set importe=634.66 where id=$1',[s.id]),/conservar persona, centro, periodo, concepto e importe/,'El importe de la reposición queda fijo');
 await falla(()=>db.query("update public.cheques set num_cheque='1001' where id=$1",[s.id]).then(()=>db.query("update public.cheques set estatus='EXPEDIDO' where id=$1",[s.id])),/nuevo número de cheque/,'Folio nuevo obligatorio');
 await db.query("update public.cheques set num_cheque='2001' where id=$1",[s.id]);
 await db.query("update public.cheques set estatus='EXPEDIDO' where id=$1",[s.id]);eq((await fila(s.id)).estatus,'EXPEDIDO','Se expide por el neto respaldado');
 eq((await db.query("select count(*)::int c from platinum_internal.prueba_auditoria where accion='EXPEDIR_REPOSICION_CHEQUE' and id=$1",[s.id])).rows[0].c,1);
 await db.query("update public.cheques set estatus='ENTREGADO' where id=$1",[s.id]);eq((await fila(s.id)).estatus,'ENTREGADO');

 // 4) Casos que no se reponen o se explican.
 await falla(()=>llamar(B),/No hay reporte NOI ni recibo individual.*sube el recibo o el XML timbrado del finiquito/,'Sin respaldo fiscal');
 await falla(()=>llamar(C),/Excepción registrada/,'Excepción');
 await falla(()=>llamar(D),/otro cheque vigente/,'Otro vigente');
 eq((await llamar(E)).estado,'SUSTITUIDO_TRANSFERENCIA');
 const bj=await llamar(J);eq(bj.estado,'BLOQUEADO_PAGO','Obligación pagada');eq(bj.operaciones[0].medio,'TRANSFERENCIA');
 eq((await db.query('select count(*)::int c from public.cheques where reemplaza_cheque_id = any($1)',[[B,C,D,E,J]])).rows[0].c,0,'Sin reposiciones indebidas');

 // 5) Cancelado con obligación vigente: misma obligación y mismo importe; nómina también.
 const rH=await llamar(H,'CONFIRMAR',{op:u(703)});eq(rH.estado,'COMPLETO');eq(Number(rH.reemplazo.importe),221.32);eq(rH.obligacion_id,u(307),'Enlaza la obligación vigente');eq(rH.reemplazo.cierre_id,u(401));
 const rI=await llamar(I,'CONFIRMAR',{op:u(704)});eq(rI.estado,'COMPLETO');eq(rI.reemplazo.tipo_pago,'CHEQUE');eq(Number(rI.reemplazo.importe),1500);
 await db.query("update public.cheques set num_cheque='2008',consecutivo='C-2008' where id=$1",[rI.reemplazo.id]);await db.query("update public.cheques set estatus='EXPEDIDO' where id=$1",[rI.reemplazo.id]);
 eq((await fila(rI.reemplazo.id)).estatus,'EXPEDIDO','Nómina repuesta se expide');

 // 6) Expedido: la cancelación con reposición no cambia (mismo importe, sin consultar respaldo).
 const rF=await llamar(F,'CONFIRMAR',{op:u(705)});eq(rF.estado,'COMPLETO');eq(rF.original.estatus,'CANCELADO');eq(Number(rF.reemplazo.importe),100.01);eq(rF.reposicion_de_cancelado,undefined);
 ok(/^Reposición del cheque 1006/.test(rF.reemplazo.observaciones));
 const opF=(await db.query('select contexto from platinum_internal.cheque_reposicion_operaciones where original_id=$1',[F])).rows[0].contexto;eq(opF.reposicion_de_cancelado,undefined,'Contexto sin marca de cancelado');

 // 7) Sin el ajuste de reposicion_instrumento_permitida, la reposición por otro importe sería rechazada.
 const nueva=(await db.query("select pg_get_functiondef('platinum_internal.reposicion_instrumento_permitida(public.cheques)'::regprocedure) d")).rows[0].d;
 const vieja=fs.readFileSync(base,'utf8').match(/CREATE OR REPLACE FUNCTION platinum_internal\.reposicion_instrumento_permitida[\s\S]*?\$function\$\n;/)[0];
 await db.exec(vieja);await falla(()=>llamar(K,'CONFIRMAR',{op:u(706)}),/conservar persona, centro, periodo, concepto e importe/,'Mutación: importe distinto sin el ajuste');
 await db.exec(nueva+';');eq((await llamar(K,'CONFIRMAR',{op:u(707)})).estado,'COMPLETO','Con el ajuste se repone');

 // 8) «Nuevo cheque» de finiquito sin obligación.
 const resumen=async(i,s)=>(await db.query("select platinum_internal.cheque_crear_resumen($1,$2,$3,'FINIQUITO') r",[OBRA,s,W(i)])).rows[0].r;
 const mB=(await resumen(2,10)).bloqueos.find(b=>b.codigo==='SIN_OBLIGACION').mensaje;
 ok(mB.includes('No hay obligación de finiquito autorizada para esa semana. La persona tiene el cheque cancelado 1002 (consecutivo C-1002) sin reposición: ábrelo en Gestión de Cheques y usa «Reponer»'),mB);
 eq((await resumen(1,23)).bloqueos.find(b=>b.codigo==='SIN_OBLIGACION').mensaje,'No hay obligación de finiquito autorizada para esa semana','Ya repuesto: sin sugerencia');
 eq((await resumen(5,15)).bloqueos.find(b=>b.codigo==='SIN_OBLIGACION').mensaje,'No hay obligación de finiquito autorizada para esa semana','Sustituido: sin sugerencia');
 console.log(`PASS reposición de cheques cancelados (PostgreSQL): ${n} comprobaciones`);
 await db.close();
})().catch(e=>{console.error(e);process.exit(1);});
