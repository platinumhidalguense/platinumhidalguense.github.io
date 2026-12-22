// Aguinaldo de ciclo nuevo (reingresos y altas posteriores a un pago), en PostgreSQL local (PGlite) con las funciones de
// producción del conciliador y del finiquito (md5 del cuerpo al 21/12/2026) y la migración privada. Datos ficticios.
// 1) ag_concil_ciclo_anterior: quien reingresó después de su última fecha con importe en un expediente (la del pago real de
//    cada parte pagada, o la programada), sin pagos en él desde el reingreso ni cheques pendientes o expedidos desde entonces,
//    está ahí sólo por su ciclo anterior. ABRIR lo informa al cliente.
// 2) Conflictos y CREAR: ese ciclo anterior no bloquea el folio del ciclo nuevo (se informa); nadie entra a una fotografía
//    con fecha de pago anterior a su ingreso o reingreso; quien sigue en su ciclo vigente sigue bloqueando.
// 3) IMPORTAR_BANCO, dispersión declarada y CFDI: un pago desde el reingreso no va al expediente del ciclo anterior; uno
//    anterior al ingreso o reingreso no va al del ciclo nuevo.
// 4) Bajas pagadas: el ciclo anterior en otro expediente no impide agregar; el pago debe ser del ciclo vigente.
// 5) Segunda parte del expediente anterior: el reingresado y la baja conservan todo lo pagado (también el día de la segunda
//    parte, sin excedentes); sin pago salen, salvo con un pago leído sin registrar (error); un NUEVO que ya está en el folio de
//    su ciclo, o que ingresó después, es error.
// 6) Candidatos a cheque: el ciclo anterior no es elegible.
// 7) Finiquito: el aguinaldo de nómina extraordinaria se acredita sólo desde el inicio del ciclo (día siguiente a la baja
//    anterior con finiquito, o ingreso o reingreso); los demás, sin cambio.
// 8) Pago real antes de la fecha programada (baja y reingreso entre ambas) y expediente de dos partes que cruza el reingreso.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const SOPORTE=require('./soporte_aguinaldo_dispersion_pg.cjs');
const MIG=fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith('_aguinaldo_ciclo_nuevo_expediente.sql')).sort().pop();
const BASE2=path.join(root,'work','aguinaldo_ciclo_nuevo_base.sql'),BAJAS=path.join(dir,'20261210180000_aguinaldo_bajas_pagadas_fotografia.sql');
if(!SOPORTE.disponible()||!MIG||!fs.existsSync(BASE2)||!fs.existsSync(BAJAS)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL del aguinaldo de ciclo nuevo requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'68000000-0000-4000-8000-'+String(i).padStart(12,'0');
const ADMIN=u(1),ESCRIBE=u(3),OBRA=u(10);
const R1=u(20),A1=u(21),N1=u(22),L1=u(23),R3=u(24),R4=u(25),N2=u(26),N3=u(27),A2=u(28),R6=u(29),R5=u(30),B2=u(31),C2=u(32),D2=u(33),Y1=u(34),Z1=u(35),X1=u(36),OBRA2=u(11);
const PROD={control_conciliador_aguinaldo:'0b92eb223a319165b1f44c305edcb196',control_conciliador_aguinaldo_conflictos:'ea70f087a10c2817c35dc1351d84daf1',
 control_conciliador_aguinaldo_bajas_pagadas:'475d4a4d0402e47f05ca8611e7036c26',control_conciliador_aguinaldo_segunda_parte:'616c494c7e754eb5ffb186619def6339',
 ag_disp_comparar:'d7124c089f086224b0a3d940ab22d2c4',ag_concil_candidatos:'acdf94f50db5bf8c213ab168b408b806',aguinaldo_extraordinaria_pagos:'1f6877f11ce7de9ab90bad5732e55749',
 control_finiquitos_aguinaldo_pagado:'5770e8cf4d02f1dff9bcf0fa2c55b9a5'};
(async()=>{
 const db=new PGlite();
 await SOPORTE.esquema(db);
 await db.exec(`alter table public.trabajadores add column primer_apellido text,add column segundo_apellido text,add column clabe text,add column cuenta text,add column monto_finiquito numeric,add column updated_at timestamptz default now();
  create table public.prestaciones_papeles(id uuid primary key default gen_random_uuid(),operacion_id uuid,obra_id uuid,empresa_codigo text,trabajador_id uuid,numero integer,nombre text,semana integer,ejercicio integer,
   fecha_baja date,origen text,revision integer,anterior_id uuid,entradas jsonb,resultado jsonb,fuente jsonb,actor_id uuid,actor_email text,huella text,created_at timestamptz default now());
  create view public.prestaciones_papeles_vigentes as select * from public.prestaciones_papeles where huella is distinct from 'REVERTIDA';
  create table public.auditoria_calculos_nomina(id uuid primary key default gen_random_uuid());
  create function public.control_puede_eliminar_cheques() returns boolean language sql stable as $$select false$$;`);
 await SOPORTE.base(db);await SOPORTE.migracion(db);
 if(!(await db.query("select 1 from pg_proc where proname='aguinaldo_uma'")).rows.length)
  await db.exec("create function platinum_internal.aguinaldo_uma(f date) returns numeric language sql immutable as $$select 113.14::numeric$$;");
 await db.exec(fs.readFileSync(BAJAS,'utf8'));await db.exec(fs.readFileSync(BASE2,'utf8'));
 const huellas=async()=>Object.fromEntries((await db.query(`select p.proname,md5(p.prosrc) m from pg_proc p join pg_namespace s on s.oid=p.pronamespace
  where s.nspname in('public','platinum_internal') and p.proname=any($1)`,[Object.keys(PROD)])).rows.map(r=>[r.proname,r.m]));
 eq(await huellas(),PROD,'definiciones locales = producción (md5 del cuerpo)');
 // Copias de la versión vigente para comparar antes/después.
 for(const [f,nuevo] of [['platinum_internal.aguinaldo_extraordinaria_pagos(uuid,integer,date)','aguinaldo_extraordinaria_pagos_antes'],['public.control_finiquitos_aguinaldo_pagado(text,jsonb)','control_finiquitos_aguinaldo_pagado_antes']]){
  const d=(await db.query('select pg_get_functiondef($1::regprocedure) d',[f])).rows[0].d;
  await db.exec(d.replace(/(FUNCTION \S+?\.)[a-z_]+\(/,'$1'+nuevo+'('));
 }
 const sql=fs.readFileSync(path.join(dir,MIG),'utf8');
 await db.exec(sql);const h1=await huellas();
 ok(Object.keys(PROD).every(k=>h1[k]!==PROD[k]),'la migración ajusta las 8 funciones');
 await db.exec(sql);eq(await huellas(),h1,'reaplicar la migración no cambia nada');
 for(const f of ['ag_concil_ciclo_anterior(public.control_aguinaldo_expedientes,uuid)','ag_concil_fechas_persona(public.control_aguinaldo_expedientes,uuid)','ag_concil_desde_ingreso(public.control_aguinaldo_expedientes,uuid)',
  'ag_concil_sumar(jsonb,jsonb)','ag_concil_leido_sin_registrar(uuid,uuid,date,date,date,date)','aguinaldo_inicio_ciclo(uuid,integer)'])
  eq((await db.query(`select has_function_privilege('authenticated',$1,'execute') a,has_function_privilege('anon',$1,'execute') b,has_function_privilege('public',$1,'execute') c`,['platinum_internal.'+f])).rows[0],{a:false,b:false,c:false},'la función interna no se expone: '+f);
 ok(!(await db.query("select 1 from pg_proc p join pg_namespace s on s.oid=p.pronamespace where p.proname='ag_cn_parche'")).rows.length,'sin funciones temporales residuales');

 await db.query(`insert into public.usuarios_prueba values($1,'ADMIN',true,true,$3),($2,'OPERADOR',true,false,$3)`,[ADMIN,ESCRIBE,[OBRA]]);
 await db.query(`insert into public.obras values($1,'OBRA FICTICIA','EMPX')`,[OBRA]);
 // R* reingresaron el 15/06 tras su baja del 10/06 (pago de aguinaldo del 05/06); N* son altas; A* nunca salieron.
 const T=[[R1,1,'UNO REINGRESO','ACTIVO',null,'2026-06-15'],[A1,2,'DOS ACTIVO','ACTIVO',null,null],[N1,3,'TRES NUEVO','ACTIVO',null,null,'2026-06-15'],[L1,4,'CUATRO TARDE','ACTIVO',null,null,'2026-06-22'],
  [R3,5,'CINCO REBAJA','BAJA','2026-06-25','2026-06-15'],[R4,6,'SEIS SINPAGO','ACTIVO',null,'2026-06-15'],[N2,7,'SIETE ALTA','BAJA','2026-06-25',null,'2026-06-20'],[N3,8,'OCHO TARDIO','ACTIVO',null,null,'2026-06-29'],
  [A2,9,'NUEVE BAJA','BAJA','2026-06-20',null],[R6,10,'DIEZ CHEQUE','ACTIVO',null,'2026-06-15'],[R5,11,'ONCE REBAJA','BAJA','2026-06-28','2026-06-15'],
  // B2: baja que cobró la 1ª parte y también el día de la segunda; C2: igual pero reingresó después de ese día; D2: baja con un pago leído sin registrar.
  [B2,12,'DOCE BAJAF2','BAJA','2026-06-28',null],[C2,13,'TRECE REINGF2','ACTIVO','2026-06-26','2026-06-27'],[D2,14,'CATORCE LEIDO','BAJA','2026-06-20',null]];
 for(const [id,no,nom,est,baja,reing,alta] of T)await db.query(`insert into public.trabajadores(id,obra_id,no_trab,nombres,estatus,fecha_baja,fecha_reingreso,fecha_alta,monto_finiquito,clabe)
  values($1,$2,$3,$4,$5,$6,$7,coalesce($8::date,'2020-01-06'),1000,'012180000000000'||lpad($3::integer::text,3,'0'))`,[id,OBRA,no,nom,est,baja,reing,alta||null]);
 const como=async uid=>db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:uid,email:uid.slice(-4)+'@prueba.test'})]);
 const llamar=async(fn,uid,acc,datos)=>{await como(uid);return (await db.query(`select public.${fn}($1,$2::jsonb) r`,[acc,JSON.stringify(datos)])).rows[0].r;};
 const main=(uid,acc,datos)=>llamar('control_conciliador_aguinaldo',uid,acc,datos);
 const falla=async(p,re,m)=>{let e=null;try{await p();}catch(x){e=x;}ok(e&&re.test(e.message),m+' → '+(e&&e.message));};
 const parte=(k,f,v)=>({parte:k,fecha:f,bruto:v,exento:v,gravado:0,isr:0,neto:v,dif:0,transferir:v});
 const item=(tid,no,nombre,pago,v,f)=>({trabajador_id:tid,numero:no,nombre,pago,cuenta_mask:String(no).padStart(4,'0'),bruto:v,exento:v,gravado:0,isr:0,neto:v,dif:0,transferir:v,partes:[parte(1,f,v)]});
 const snap=(f,items)=>({version:'AG_CONCILIACION_V1',ejercicio:2026,empresa_codigo:'EMPX',obra_id:OBRA,componentes:'REGISTRADO',metodo_isr:'ART174',partes:1,fechas:[f],items});
 const F1='2026-06-05',s1=snap(F1,[item(R1,1,'UNO REINGRESO','TRANSFERENCIA',500,F1),item(A1,2,'DOS ACTIVO','TRANSFERENCIA',600,F1),item(R3,5,'CINCO REBAJA','TRANSFERENCIA',400,F1),
  item(R4,6,'SEIS SINPAGO','TRANSFERENCIA',300,F1),item(A2,9,'NUEVE BAJA','TRANSFERENCIA',450,F1),item(R6,10,'DIEZ CHEQUE','CHEQUE',350,F1),item(R5,11,'ONCE REBAJA','TRANSFERENCIA',300,F1),
  item(B2,12,'DOCE BAJAF2','TRANSFERENCIA',200,F1),item(C2,13,'TRECE REINGF2','TRANSFERENCIA',300,F1),item(D2,14,'CATORCE LEIDO','TRANSFERENCIA',150,F1)]);
 const E1=(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'EMPX',2026,1,$2::jsonb,encode(sha256(convert_to($2::text,'UTF8')),'hex')) returning id`,[OBRA,JSON.stringify(s1)])).rows[0].id;
 for(const [t,m] of [[R1,500],[A1,600],[R3,400],[A2,450],[R5,300],[B2,200],[C2,300]])
  await db.query(`insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) values($1,$2,$3,1,'TRANSFERENCIA',$4,'EXITOSO',$5)`,[E1,OBRA,t,m,F1]);
 const ca=async(e,t)=>(await db.query('select platinum_internal.ag_concil_ciclo_anterior(x,$2) r from public.control_aguinaldo_expedientes x where x.id=$1',[e,t])).rows[0].r;

 // 1) Función del ciclo anterior.
 eq([await ca(E1,R1),await ca(E1,A1),await ca(E1,R4),await ca(E1,R6),await ca(E1,N1)],[true,false,true,true,false],'reingresados después del pago: ciclo anterior; activos y ajenos: no');
 {const p=(await db.query(`insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) values($1,$2,$3,1,'TRANSFERENCIA',10,'RECHAZADO','2026-06-16') returning id`,[E1,OBRA,R1])).rows[0].id;
  eq(await ca(E1,R1),true,'un pago rechazado desde el reingreso (p. ej. el de un cheque cancelado) no cuenta');
  await db.query(`update public.control_aguinaldo_pagos set estado='PENDIENTE' where id=$1`,[p]);eq(await ca(E1,R1),false,'uno pendiente desde el reingreso lo mantiene en ese expediente');
  await db.query('delete from public.control_aguinaldo_pagos where id=$1',[p]);eq(await ca(E1,R1),true,'sin ese pago vuelve a ser ciclo anterior');}
 {const q=(await db.query(`insert into public.control_aguinaldo_cheques(expediente_id,obra_id,trabajador_id,parte,importe) values($1,$2,$3,1,350) returning id`,[E1,OBRA,R6])).rows[0].id;
  eq(await ca(E1,R6),false,'cheque pendiente: no es ciclo anterior');
  await db.query(`update public.control_aguinaldo_cheques set estatus='EXPEDIDO',num_cheque='1',consecutivo='1',fecha_expedicion='2026-06-08' where id=$1`,[q]);eq(await ca(E1,R6),true,'cheque expedido antes del reingreso: ciclo anterior');
  await db.query(`update public.control_aguinaldo_cheques set fecha_expedicion='2026-06-16' where id=$1`,[q]);eq(await ca(E1,R6),false,'cheque expedido desde el reingreso: no');
  await db.query(`update public.control_aguinaldo_cheques set estatus='CANCELADO' where id=$1`,[q]);eq(await ca(E1,R6),true,'cheque cancelado no cuenta');}
 // ABRIR informa quién está sólo por su ciclo anterior (el cliente decide con la misma regla que el servidor).
 eq((await main(ESCRIBE,'ABRIR',{expediente_id:E1})).ciclo_anterior,[R1,R3,R4,R6,R5,C2],'ABRIR: lista del ciclo anterior (por número)');

 // 2) Conflictos y CREAR del folio del ciclo nuevo.
 const conflictos=async ts=>{await como(ESCRIBE);return (await db.query('select public.control_conciliador_aguinaldo_conflictos($1::jsonb) r',[JSON.stringify({empresa_codigo:'EMPX',ejercicio:2026,fotografias:[{obra_id:OBRA,trabajadores:ts}]})])).rows[0].r;};
 {const c=await conflictos([R1,N1]);eq(c.conflictos,[],'el reingresado no choca con el folio de su ciclo anterior');
  eq(c.ciclo_anterior.map(x=>[x.folio,x.personas,x.numeros]),[[1,1,[1]]],'se informa el folio de su ciclo anterior');
  const c2=await conflictos([A1,R1]);eq(c2.conflictos.map(x=>[x.folio,x.en_conflicto]),[[1,1]],'quien sigue en su ciclo vigente sí choca (sólo él)');}
 const F2='2026-06-19',s2=snap(F2,[item(R1,1,'UNO REINGRESO','TRANSFERENCIA',250,F2),item(N1,3,'TRES NUEVO','TRANSFERENCIA',200,F2)]);
 await falla(()=>main(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'EMPX',ejercicio:2026,snapshot:snap(F2,[item(A1,2,'DOS ACTIVO','TRANSFERENCIA',100,F2)])}),/Ya existe el expediente de aguinaldo 2026 folio 1/,'el activo de su ciclo vigente sigue bloqueando');
 await falla(()=>main(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'EMPX',ejercicio:2026,snapshot:snap(F2,[item(N1,3,'TRES NUEVO','TRANSFERENCIA',200,F2),item(L1,4,'CUATRO TARDE','TRANSFERENCIA',50,F2)])}),
  /#4 ingresó o reingresó el 22\/06\/2026, después de la fecha de pago de esta fotografía \(19\/06\/2026\)/,'nadie con ingreso posterior a la fecha de pago');
 const c2=await main(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'EMPX',ejercicio:2026,snapshot:s2});eq(c2.folio,2,'folio 2 del ciclo nuevo con el reingresado y el alta');const E2=c2.id;
 eq([await ca(E1,R1),await ca(E2,R1)],[true,false],'el reingresado: ciclo anterior en folio 1, vigente en folio 2');

 // 3) Comprobante bancario: cada pago a su ciclo.
 let sh=0;const archivo=async(e,recs)=>{sh++;return (await db.query(`insert into public.control_aguinaldo_archivos(expediente_id,obra_id,etapa,nombre,sha256,ruta,estado,propuesta)
  values($1,$2,2,'banco.pdf',$3,$4,'LEIDO',$5::jsonb) returning id`,[e,OBRA,String(sh).padStart(64,'0'),'r/'+sh,JSON.stringify({validacion:{ok:true},records:recs})])).rows[0].id;};
 const rec=(t,m,f)=>({trabajador_id:t,estado:'EXITOSO',importe:m,fecha:f,seleccionado:true,asociacion:{estado:'COINCIDE'}});
 const importar=async(e,recs)=>main(ESCRIBE,'IMPORTAR_BANCO',{expediente_id:e,archivo_id:await archivo(e,recs),revision:0,confirmar:true});
 await falla(()=>importar(E1,[rec(R1,'250.00',F2)]),/El pago del 19\/06\/2026 de #1 es de su ciclo nuevo \(reingresó el 15\/06\/2026\)/,'el pago del ciclo nuevo no va al folio del ciclo anterior');
 await falla(()=>importar(E2,[rec(R1,'500.00',F1)]),/El pago del 05\/06\/2026 de #1 es anterior a su ingreso o reingreso \(15\/06\/2026\)/,'el pago del ciclo anterior no va al folio del ciclo nuevo');
 await falla(()=>importar(E2,[rec(N1,'200.00','2026-06-12')]),/anterior a su ingreso o reingreso \(15\/06\/2026\)/,'ni uno anterior al alta');
 eq((await importar(E2,[rec(R1,'250.00',F2),rec(N1,'200.00',F2)])).importados,2,'el comprobante del ciclo nuevo se registra en su folio');
 eq([await ca(E1,R1),await ca(E2,R1)],[true,false],'registrar en folio 2 no cambia el ciclo anterior en folio 1');
 {const pa=(await db.query("select id from public.control_aguinaldo_pagos where expediente_id=$1 and trabajador_id=$2",[E1,A1])).rows[0].id;
  eq((await importar(E1,[{...rec(A1,'600.00',F1),pago_existente_id:pa}])).reutilizados,1,'el flujo normal no cambia (activo, fecha de su ciclo)');}

 // CFDI: mismo criterio que el comprobante bancario (NOI conciliado para poder registrar timbrados).
 {await db.query(`update public.control_aguinaldo_expedientes set noi=jsonb_build_object('cero',true,'snapshot_sha256',snapshot_sha256,'diferencias',0) where id=any($1)`,[[E1,E2]]);
  await db.query(`update public.trabajadores set curp='CURPFICTICIA00001' where id=$1`,[R1]);
  let k=0;const timbrar=async(e,f)=>{k++;const a=(await db.query(`insert into public.control_aguinaldo_archivos(expediente_id,obra_id,etapa,nombre,sha256,ruta,estado) values($1,$2,3,'cfdi.xml',$3,$4,'ARCHIVADO') returning id`,
    [e,OBRA,'c'+String(k).padStart(63,'0'),'x/'+k])).rows[0].id;
   return main(ESCRIBE,'REGISTRAR_TIMBRADO',{expediente_id:e,archivo_id:a,trabajador_id:R1,datos:{curp:'CURPFICTICIA00001',uuid:`AAAAAAAA-0000-4000-8000-${String(k).padStart(12,'0')}`,fecha_pago:f,
    tipo_nomina:'E',rfc_emisor:'XAXX010101000',percepciones:250,deducciones:0,isr:0,neto:250,aguinaldo_gravado:0,aguinaldo_exento:250}});};
  await falla(()=>timbrar(E1,F2),/El CFDI del 19\/06\/2026 de #1 es de su ciclo nuevo \(reingresó el 15\/06\/2026\)/,'el CFDI del ciclo nuevo no va al folio del ciclo anterior');
  await falla(()=>timbrar(E2,F1),/El CFDI del 05\/06\/2026 de #1 es anterior a su ingreso o reingreso \(15\/06\/2026\)/,'el CFDI del ciclo anterior no va al folio del ciclo nuevo');
  const t1=await timbrar(E1,F1),t2=await timbrar(E2,F2);ok(t1.timbrado_id&&t2.timbrado_id,'cada CFDI se registra en el folio de su ciclo');
  await db.query('delete from public.control_aguinaldo_timbrados where id=any($1)',[[t1.timbrado_id,t2.timbrado_id]]);}

 // Dispersión declarada: mismo criterio por renglón.
 {const cmp=async(e,f,filas)=>(await db.query(`select platinum_internal.ag_disp_comparar(x,a,$2::jsonb) r from public.control_aguinaldo_expedientes x,public.control_aguinaldo_archivos a where x.id=$1 and a.expediente_id=x.id limit 1`,
   [e,JSON.stringify({parte:1,fecha:f,filas})])).rows[0].r;
  const r1=await cmp(E1,F2,[{linea:1,numero:'1',nombre:'UNO REINGRESO',importe:'250'}]);
  eq([r1.filas[0].estado,r1.filas[0].bloquea,r1.ok],['CICLO_NUEVO',true,false],'declarar en folio 1 un pago del ciclo nuevo bloquea');
  const r2=await cmp(E2,'2026-06-12',[{linea:1,numero:'1',nombre:'UNO REINGRESO',importe:'250'},{linea:2,numero:'3',nombre:'TRES NUEVO',importe:'200'}]);
  eq(r2.filas.map(f=>f.estado),['CICLO_ANTERIOR','CICLO_ANTERIOR'],'declarar en folio 2 con fecha anterior al ingreso o reingreso bloquea');
  const r3=await cmp(E2,F2,[{linea:1,numero:'3',nombre:'TRES NUEVO',importe:'200'}]);ok(!/^CICLO_/.test(r3.filas[0].estado),'en su ciclo no se bloquea por ciclo ('+r3.filas[0].estado+')');}

 // 4) Bajas pagadas: R3 cobró el 19/06 en el lote del ciclo nuevo y causó baja; N2 ingresó el 20/06.
 {const e2=(await db.query('select revision from public.control_aguinaldo_expedientes where id=$1',[E2])).rows[0];
  const pv=await llamar('control_conciliador_aguinaldo_bajas_pagadas',ADMIN,'PREVISUALIZAR',{expediente_id:E2,revision:e2.revision,filas:[{trabajador_id:R3,fecha:F2,importe:'250'},{trabajador_id:N2,fecha:F2,importe:'100'}]});
  eq(pv.filas.map(f=>f.estado),['AGREGAR','ERROR'],'el reingresado se agrega aunque esté en el folio de su ciclo anterior');
  ok(/El pago del 19\/06\/2026 es anterior a su ingreso o reingreso \(20\/06\/2026\)/.test(pv.filas[1].motivo),'el pago anterior al alta no se agrega');
  const pv2=await llamar('control_conciliador_aguinaldo_bajas_pagadas',ADMIN,'PREVISUALIZAR',{expediente_id:E2,revision:e2.revision,filas:[{trabajador_id:R3,fecha:F2,importe:'250'}]});
  eq((await llamar('control_conciliador_aguinaldo_bajas_pagadas',ADMIN,'CONFIRMAR',{expediente_id:E2,revision:e2.revision,filas:[{trabajador_id:R3,fecha:F2,importe:'250'}],huella:pv2.huella})).agregadas,1,'agregado al folio 2');
  eq((await importar(E2,[rec(R3,'250.00',F2)])).importados,1,'y su pago del ciclo nuevo se registra');
  const pv3=await llamar('control_conciliador_aguinaldo_bajas_pagadas',ADMIN,'PREVISUALIZAR',{expediente_id:E1,revision:0,filas:[{trabajador_id:N2,fecha:F1,importe:'100'}]}).catch(e=>({error:e.message}));
  ok(pv3.error?/revisión|actualizó/.test(pv3.error):/anterior a su ingreso/.test(pv3.filas[0].motivo),'folio 1: el alta del 20/06 no se agrega con el pago del 05/06');}

 // 6) Candidatos a cheque del folio 1: el reingresado por cheque no es elegible.
 {// Con su CFDI timbrado que coincide (sin él tampoco sería elegible): el ciclo anterior sigue sin cheque.
  const tb=(await db.query(`insert into public.control_aguinaldo_timbrados(expediente_id,obra_id,trabajador_id,uuid,xml_archivo_id,fecha_pago,percepciones,deducciones,isr,neto,aguinaldo_gravado,aguinaldo_exento)
   values($1,$2,$3,'UUID-FICTICIO',gen_random_uuid(),$4,350,0,0,350,0,350) returning id`,[E1,OBRA,R6,F1])).rows[0].id;
  const c=await main(ESCRIBE,'CANDIDATOS',{expediente_id:E1}),f=c.filas.find(x=>x.trabajador_id===R6);
  eq([f.elegible,f.motivo],[false,'Reingresó después de este expediente: su ciclo anterior se liquidó en su finiquito'],'candidato a cheque: ciclo anterior (aun con CFDI que coincide)');
  await db.query(`update public.trabajadores set fecha_reingreso=null where id=$1`,[R6]);
  const c2=await main(ESCRIBE,'CANDIDATOS',{expediente_id:E1}),f2=c2.filas.find(x=>x.trabajador_id===R6);
  eq([f2.elegible,f2.motivo],[true,'Listo para cheque'],'sin reingreso, el mismo caso sí es elegible');
  await db.query(`update public.trabajadores set fecha_reingreso='2026-06-15' where id=$1`,[R6]);
  await db.query('delete from public.control_aguinaldo_timbrados where id=$1',[tb]);}

 // 5) Segunda parte del folio 1 (26/06): el reingresado conserva lo pagado; N1 ya está en folio 2; N3 ingresó después.
 const F3='2026-06-26';
 {const rev=(await db.query('select revision from public.control_aguinaldo_expedientes where id=$1',[E1])).rows[0].revision;
  // B2 y C2 también cobraron el día de la segunda parte (registrado aquí como pago único); D2 tiene un pago leído sin registrar.
  for(const [t,m] of [[B2,50],[C2,40]])
   await db.query(`insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) values($1,$2,$3,1,'TRANSFERENCIA',$4,'EXITOSO',$5)`,[E1,OBRA,t,m,F3]);
  // Sólo cuenta lo registrable aquí: no un pago de D2 de otra fecha, ni uno de R4 desde su reingreso, ni un archivo sin leer.
  const leido=await archivo(E1,[{...rec(D2,'150.00',F1),seleccionado:false},rec(D2,'20.00','2026-06-20'),rec(R4,'90.00',F2)]);
  {const a=await archivo(E1,[rec(R6,'80.00',F1)]);await db.query(`update public.control_aguinaldo_archivos set estado='ARCHIVADO' where id=$1`,[a]);}
  // A2 causó baja el 20/06 y tiene un pago del 26/06 (posterior a su baja): su finiquito no lo acreditaría.
  const pA2=(await db.query(`insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) values($1,$2,$3,1,'TRANSFERENCIA',30,'EXITOSO',$4) returning id`,[E1,OBRA,A2,F3])).rows[0].id;
  const sg=snap(F3,[item(R1,1,'UNO REINGRESO','TRANSFERENCIA',260,F3),item(A1,2,'DOS ACTIVO','TRANSFERENCIA',650,F3),item(N1,3,'TRES NUEVO','TRANSFERENCIA',220,F3),item(N3,8,'OCHO TARDIO','TRANSFERENCIA',100,F3),
   item(C2,13,'TRECE REINGF2','TRANSFERENCIA',340,F3)]);
  const pv=await llamar('control_conciliador_aguinaldo_segunda_parte',ADMIN,'PREVISUALIZAR',{expediente_id:E1,revision:rev,fecha:F3,snapshot:sg});
  const est=Object.fromEntries(pv.filas.map(f=>[f.numero,[f.estado,Number(f.pagado),Number(f.parte2)]]));
  eq(est,{1:['CICLO_ANTERIOR',500,0],2:['RECALCULADO',600,50],3:['ERROR',0,220],5:['CICLO_ANTERIOR',400,0],6:['CICLO_ANTERIOR_SIN_PAGO',0,0],8:['ERROR',0,100],9:['BAJA_FINIQUITO',450,0],10:['CICLO_ANTERIOR_SIN_PAGO',0,0],11:['CICLO_ANTERIOR',300,0],
   12:['BAJA_FINIQUITO',200,50],13:['CICLO_ANTERIOR',300,40],14:['ERROR',0,0]},'clasificación de la segunda parte (lo del día de la segunda parte cuenta en la parte 2 de la baja y del ciclo anterior)');
  const m=k=>pv.filas.find(f=>f.numero===k).motivo;
  ok(/folio 2 de su ciclo vigente/.test(m(3))&&/29\/06\/2026, después de la fecha de la segunda parte/.test(m(8))&&/Reingresó el 15\/06\/2026: lo pagado el 05\/06\/2026 cerró su ciclo anterior/.test(m(1)),'motivos claros');
  ok(/lo pagado el 05\/06\/2026 y el 26\/06\/2026 se resta en su finiquito/.test(m(12))&&/Reingresó el 27\/06\/2026: lo pagado el 05\/06\/2026 y el 26\/06\/2026 cerró su ciclo anterior/.test(m(13))
   &&/con pago\(s\) del 05\/06\/2026 leídos en el paso 2 sin registrar/.test(m(14))&&/se acreditó en su finiquito/.test(m(13)),'motivos de baja, ciclo anterior y pago leído sin registrar (sólo lo registrable aquí)');
  ok(/^Baja el 20\/06\/2026: lo pagado el 05\/06\/2026 se resta en su finiquito; el pago del 26\/06\/2026 es posterior a su baja: su finiquito no lo acredita y queda como excedente/.test(m(9)),
   'pago posterior a la baja: queda como excedente visible (no se suma como pagado de su aguinaldo)');
  eq([pv.errores,pv.puede_confirmar,pv.resumen.ciclo_anterior],[3,false,6],'errores bloquean la confirmación; resumen del ciclo anterior');
  {// Si ése es su único pago aquí, se revisa; y un activo sin pago registrado de la 1ª parte pero con uno leído, también.
   // La baja y el reingresado que cobraron el día de la segunda parte, sin su 1ª parte registrada y con ella leída, también.
   await db.query(`update public.control_aguinaldo_pagos set estado='RECHAZADO' where trabajador_id=any($1) and fecha_pago=$2`,[[A2,A1,B2,C2],F1]);
   const lA1=await archivo(E1,[rec(A1,'600.00',F1),rec(B2,'200.00',F1),rec(C2,'300.00',F1)]);
   const pz=await llamar('control_conciliador_aguinaldo_segunda_parte',ADMIN,'PREVISUALIZAR',{expediente_id:E1,revision:rev,fecha:F3,snapshot:sg}),mz=k=>pz.filas.find(f=>f.numero===k);
   ok(mz(9).estado==='ERROR'&&/^Baja el 20\/06\/2026 y su único pago registrado aquí, del 26\/06\/2026, es posterior a su baja: su finiquito no lo acredita/.test(mz(9).motivo),'baja cuyo único pago es posterior a su baja: se revisa');
   ok(mz(2).estado==='ERROR'&&/^Tiene pago\(s\) del 05\/06\/2026 leídos en el paso 2 sin registrar y ningún pago registrado de la primera parte/.test(mz(2).motivo),'activo con pago leído sin registrar y sin pago registrado: se revisa');
   ok(mz(12).estado==='ERROR'&&/^Baja con pago\(s\) del 05\/06\/2026 leídos en el paso 2 sin registrar: regístralos antes \(si no, su finiquito no los acreditaría\)/.test(mz(12).motivo),'baja con pago del día de la segunda parte y su 1ª parte sólo leída: se revisa');
   ok(mz(13).estado==='ERROR'&&/^Reingresó el 27\/06\/2026 y tiene pago\(s\) del 05\/06\/2026 leídos en el paso 2 sin registrar: regístralos antes \(si no, su primera parte quedaría en cero\)/.test(mz(13).motivo),'ciclo anterior con pago del día de la segunda parte y su 1ª parte sólo leída: se revisa');
   await db.query(`update public.control_aguinaldo_pagos set estado='EXITOSO' where trabajador_id=any($1) and fecha_pago=$2`,[[A2,A1,B2,C2],F1]);
   await db.query(`update public.control_aguinaldo_archivos set estado='ARCHIVADO' where id=$1`,[lA1]);
   // Baja anterior a la fecha de la primera parte: ninguno de sus pagos de aquí lo acredita su finiquito.
   await db.query(`update public.trabajadores set fecha_baja='2026-06-01' where id=$1`,[A2]);
   const py=await llamar('control_conciliador_aguinaldo_segunda_parte',ADMIN,'PREVISUALIZAR',{expediente_id:E1,revision:rev,fecha:F3,snapshot:sg}),my=py.filas.find(f=>f.numero===9);
   ok(my.estado==='ERROR'&&/^Baja el 01\/06\/2026 y sus pagos registrados aquí, del 05\/06\/2026 y del 26\/06\/2026, son de fecha posterior a su baja/.test(my.motivo),'baja anterior a ambos pagos: se revisa');
   await db.query(`update public.trabajadores set fecha_baja='2026-06-20' where id=$1`,[A2]);
   // En el expediente de su ciclo vigente, lo leído antes de su reingreso no se puede registrar: no bloquea; lo posterior, sí.
   const pR1=(await db.query(`update public.control_aguinaldo_pagos set estado='RECHAZADO' where expediente_id=$1 and trabajador_id=$2 and estado='EXITOSO' returning id`,[E2,R1])).rows.map(r=>r.id);
   const rev2=(await db.query('select revision from public.control_aguinaldo_expedientes where id=$1',[E2])).rows[0].revision;
   const sE2=snap(F3,[item(R1,1,'UNO REINGRESO','TRANSFERENCIA',250,F3),item(N1,3,'TRES NUEVO','TRANSFERENCIA',200,F3)]);
   const lR=await archivo(E2,[rec(R1,'250.00','2026-06-05')]);
   const px=await llamar('control_conciliador_aguinaldo_segunda_parte',ADMIN,'PREVISUALIZAR',{expediente_id:E2,revision:rev2,fecha:F3,snapshot:sE2});
   ok(px.filas.find(f=>f.numero===1).estado!=='ERROR','folio del ciclo vigente: un pago leído de su ciclo anterior no bloquea');
   await db.query(`update public.control_aguinaldo_archivos set estado='ARCHIVADO' where id=$1`,[lR]);
   const lR2=await archivo(E2,[rec(R1,'250.00','2026-06-17')]);
   const px2=await llamar('control_conciliador_aguinaldo_segunda_parte',ADMIN,'PREVISUALIZAR',{expediente_id:E2,revision:rev2,fecha:F3,snapshot:sE2});
   ok(px2.filas.find(f=>f.numero===1).estado==='ERROR','y uno leído desde su reingreso sí');
   await db.query(`update public.control_aguinaldo_archivos set estado='ARCHIVADO' where id=$1`,[lR2]);
   await db.query(`update public.control_aguinaldo_pagos set estado='EXITOSO' where id=any($1)`,[pR1]);}
  await db.query(`update public.control_aguinaldo_pagos set estado='RECHAZADO' where id=$1`,[pA2]);
  // El pago leído se registra (D2 sigue en la fotografía como baja con lo pagado) o se descarta del comprobante; aquí se descarta.
  await db.query(`update public.control_aguinaldo_archivos set propuesta=jsonb_set(propuesta,'{records,0,estado}','"RECHAZADO"') where id=$1`,[leido]);
  const sg2={...sg,items:sg.items.filter(i=>i.numero<3||i.numero===13)};
  const pv2=await llamar('control_conciliador_aguinaldo_segunda_parte',ADMIN,'PREVISUALIZAR',{expediente_id:E1,revision:rev,fecha:F3,snapshot:sg2});
  eq([pv2.errores,pv2.puede_confirmar,pv2.filas.find(f=>f.numero===14).estado,pv2.resumen.pagos_segunda_parte],[0,true,'BAJA_SIN_PAGO',2],'sin ellos se puede confirmar');
  await llamar('control_conciliador_aguinaldo_segunda_parte',ADMIN,'CONFIRMAR',{expediente_id:E1,revision:rev,fecha:F3,snapshot:sg2,huella:pv2.huella});
  const s=(await db.query('select snapshot s from public.control_aguinaldo_expedientes where id=$1',[E1])).rows[0].s,it=t=>s.items.find(i=>i.trabajador_id===t);
  eq([it(R1).finiquito,it(R1).ciclo_anterior,it(R1).transferir,it(R1).partes[1].transferir,!!it(R4),!!it(R6),!!it(D2)],[true,{fecha_reingreso:'2026-06-15'},500,0,false,false,false],'el reingresado queda «en finiquito» con lo pagado; sin pago sale');
  eq([it(B2).finiquito,it(B2).transferir,it(B2).partes[1].transferir,it(C2).finiquito,it(C2).transferir,it(C2).partes[1].transferir,it(C2).ciclo_anterior],
   [true,250,50,true,340,40,{fecha_reingreso:'2026-06-27'}],'baja y ciclo anterior conservan lo pagado en ambas fechas');
  {await db.query(`update public.control_aguinaldo_expedientes set noi=jsonb_build_object('cero',true,'snapshot_sha256',snapshot_sha256,'diferencias',0) where id=$1`,[E1]);
   const per=(await main(ESCRIBE,'ABRIR',{expediente_id:E1})).resumen.personas,pp=t=>per.find(p=>p.trabajador_id===t);
   eq([pp(B2).estado_pago,pp(B2).pagado_partes.map(Number),pp(C2).estado_pago,pp(C2).pagado_partes.map(Number),pp(R1).estado_pago],
    ['PAGADO',[200,50],'PAGADO',[300,40],'PAGADO'],'sin excedentes: lo pagado el día de la segunda parte coincide con su parte 2');
   const x=(await db.query(`select platinum_internal.aguinaldo_extraordinaria_pagos($1,2026,'2026-12-31') r`,[B2])).rows[0].r;
   eq([x.pagos.map(p=>[p.fecha_pago,p.parte,Number(p.exento)]),Number(x.exento)],[[[F1,1,200],[F3,2,50]],250],'el finiquito de la baja tiene la parte exenta de ambos pagos');}
  eq([await ca(E1,R1),await ca(E1,R5),await ca(E1,C2)],[true,true,true],'con dos partes sigue siendo ciclo anterior');
  const c=await conflictos([R1,N1,R3]);eq([c.conflictos.map(x=>[x.folio,x.en_conflicto]),c.ciclo_anterior.map(x=>[x.folio,x.personas])],[[[2,3]],[[1,2]]],'folio 1 no bloquea (sólo su folio vigente 2)');}

 // 7) Finiquito: sólo el aguinaldo del ciclo vigente.
 {const ext=async(fn,t)=>(await db.query(`select platinum_internal.${fn}($1,2026,'2026-12-31') r`,[t])).rows[0].r;
  const a=await ext('aguinaldo_extraordinaria_pagos_antes',R1),d=await ext('aguinaldo_extraordinaria_pagos',R1);
  eq([a.pagos.length,Number(a.neto)],[2,750],'antes: acreditaba también el pago del ciclo anterior');
  eq([d.pagos.map(p=>p.fecha_pago),Number(d.neto)],[[F2],250],'ahora: sólo el del ciclo nuevo');
  for(const t of [A1,A2,N1,B2])eq(await ext('aguinaldo_extraordinaria_pagos',t),await ext('aguinaldo_extraordinaria_pagos_antes',t),'sin reingreso: salida idéntica');
  // Lo pagado entre la baja anterior (con finiquito) y el reingreso no se acreditó en aquel finiquito: cuenta en el ciclo nuevo.
  const pg=(await db.query(`insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) values($1,$2,$3,1,'TRANSFERENCIA',30,'EXITOSO','2026-06-12') returning id`,[E1,OBRA,R1])).rows[0].id;
  eq((await ext('aguinaldo_extraordinaria_pagos',R1)).pagos.map(p=>p.fecha_pago),[F2],'sin finiquito anterior registrado: desde el reingreso');
  const pps=(await db.query(`insert into public.prestaciones_papeles(trabajador_id,ejercicio,fecha_baja,origen) values($1,2026,'2026-03-01','HISTORICO'),($1,2026,'2026-06-10','FICHA'),($2,2026,'2026-06-25','FICHA') returning id`,[R1,R3])).rows.map(r=>r.id);
  eq((await db.query(`select platinum_internal.aguinaldo_inicio_ciclo($1,2026)::text a,platinum_internal.aguinaldo_inicio_ciclo($2,2026)::text b,platinum_internal.aguinaldo_inicio_ciclo($3,2026)::text c,platinum_internal.aguinaldo_inicio_ciclo($4,2026)::text d`,[R1,R3,N1,A1])).rows[0],
   {a:'2026-06-11',b:'2026-06-15',c:'2026-06-15',d:'2026-01-01'},'inicio del ciclo: día siguiente a la baja anterior con finiquito; si no, ingreso o reingreso; nunca antes del 1 de enero');
  {const ini=async t=>(await db.query('select platinum_internal.aguinaldo_inicio_ciclo($1,2026)::text a',[t])).rows[0].a;
   const extra=(await db.query(`insert into public.prestaciones_papeles(trabajador_id,ejercicio,fecha_baja,origen,huella) values($1,2026,'2026-06-12','HISTORICO',null),($1,2026,'2026-06-13','FICHA','REVERTIDA') returning id`,[N1])).rows.map(r=>r.id);
   eq(await ini(N1),'2026-06-15','papeles históricos o de bajas revertidas no mueven el inicio');
   extra.push((await db.query(`insert into public.prestaciones_papeles(trabajador_id,ejercicio,fecha_baja,origen) values($1,2026,'2026-06-15','FICHA') returning id`,[N1])).rows[0].id);
   eq(await ini(N1),'2026-06-16','baja y reingreso el mismo día: lo pagado ese día quedó en el finiquito de la baja');
   await db.query(`update public.trabajadores set estatus='BAJA',fecha_baja='2026-06-15' where id=$1`,[N1]);
   eq(await ini(N1),'2026-06-15','en baja el mismo día de su ingreso: el papel de su baja actual no abre otro ciclo');
   await db.query(`update public.trabajadores set estatus='ACTIVO',fecha_baja=null where id=$1`,[N1]);
   pps.push(...extra);}
  eq((await ext('aguinaldo_extraordinaria_pagos',R1)).pagos.map(p=>p.fecha_pago),['2026-06-12',F2],'con su finiquito del 10/06: lo pagado el 12/06 (no acreditado entonces) cuenta; lo del 05/06 no');
  await db.query('delete from public.prestaciones_papeles where id=any($1)',[pps]);await db.query('delete from public.control_aguinaldo_pagos where id=$1',[pg]);
  const lista=async fn=>{await como(ADMIN);return (await db.query(`select public.${fn}('PREVISUALIZAR',$1::jsonb) r`,[JSON.stringify({obra_id:OBRA,ejercicio:2026})])).rows[0].r.filas.map(f=>f.numero).sort((x,y)=>x-y);};
  eq(await lista('control_finiquitos_aguinaldo_pagado_antes'),[5,9,11,12],'antes: el reingresado con sólo el pago anterior aparecía (#11)');
  eq(await lista('control_finiquitos_aguinaldo_pagado'),[5,9,12],'ahora: sólo bajas con aguinaldo del ciclo vigente');}

 // 8) Fecha real del pago (otra razón social): pagado antes de la fecha programada, con baja y reingreso entre ambas; y un
 //    expediente de dos partes que cruza el reingreso conserva el pago de su primera parte.
 {await db.query(`insert into public.obras values($1,'OBRA FICTICIA DOS','EMPY')`,[OBRA2]);
  await db.query(`update public.usuarios_prueba set obras=$1`,[[OBRA,OBRA2]]);
  for(const [id,no,nom,baja,reing] of [[Y1,21,'VEINTIUNO ADELANTO','2026-07-12','2026-07-15'],[Z1,22,'VEINTIDOS CRUCE','2026-08-07','2026-08-14']])
   await db.query(`insert into public.trabajadores(id,obra_id,no_trab,nombres,estatus,fecha_baja,fecha_reingreso,monto_finiquito) values($1,$2,$3,$4,'ACTIVO',$5,$6,1000)`,[id,OBRA2,no,nom,baja,reing]);
  const snapY=(fechas,items)=>({version:'AG_CONCILIACION_V1',ejercicio:2026,empresa_codigo:'EMPY',obra_id:OBRA2,componentes:'REGISTRADO',metodo_isr:'ART174',partes:fechas.length,fechas,items});
  const exp=async(folio,s)=>(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'EMPY',2026,$2,$3::jsonb,encode(sha256(convert_to($3::text,'UTF8')),'hex')) returning id`,
   [OBRA2,folio,JSON.stringify(s)])).rows[0].id;
  const EY=await exp(1,snapY(['2026-07-20'],[item(Y1,21,'VEINTIUNO ADELANTO','TRANSFERENCIA',500,'2026-07-20')]));
  eq(await ca(EY,Y1),false,'programado el 20/07 y sin pago: su reingreso del 15/07 no cierra ese ciclo');
  await db.query(`insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) values($1,$2,$3,1,'TRANSFERENCIA',500,'EXITOSO','2026-07-10')`,[EY,OBRA2,Y1]);
  eq(await ca(EY,Y1),true,'pagado el 10/07 (antes de su baja del 12/07): ese expediente es de su ciclo anterior');
  const cy=await main(ESCRIBE,'CREAR',{obra_id:OBRA2,empresa_codigo:'EMPY',ejercicio:2026,snapshot:snapY(['2026-07-24'],[item(Y1,21,'VEINTIUNO ADELANTO','TRANSFERENCIA',120,'2026-07-24')])});
  eq(cy.folio,2,'el folio de su ciclo nuevo se crea (coincide con su finiquito, que ya no acredita el pago del 10/07)');
  eq((await db.query(`select platinum_internal.aguinaldo_extraordinaria_pagos($1,2026,'2026-12-31') r`,[Y1])).rows[0].r.pagos.length,0,'el finiquito del ciclo nuevo no cuenta el pago del 10/07');
  const v=n=>({...parte(n,n===1?'2026-08-04':'2026-08-18',300)});
  const EZ=await exp(3,snapY(['2026-08-04','2026-08-18'],[{...item(Z1,22,'VEINTIDOS CRUCE','TRANSFERENCIA',600,'2026-08-04'),partes:[v(1),v(2)]}]));
  eq([await ca(EZ,Z1),(await db.query('select platinum_internal.ag_concil_desde_ingreso(x,$2) r from public.control_aguinaldo_expedientes x where x.id=$1',[EZ,Z1])).rows[0].r],[false,false],
   'dos partes que cruzan el reingreso: no es sólo ciclo anterior ni sólo ciclo vigente');
  await archivo(EZ,[]);
  const cz=(await db.query(`select platinum_internal.ag_disp_comparar(x,a,$2::jsonb) r from public.control_aguinaldo_expedientes x,public.control_aguinaldo_archivos a where x.id=$1 and a.expediente_id=x.id limit 1`,
   [EZ,JSON.stringify({parte:1,fecha:'2026-08-04',filas:[{linea:1,numero:'22',nombre:'VEINTIDOS CRUCE',importe:'300'}]})])).rows[0].r;
  ok(!/^CICLO_/.test(cz.filas[0].estado),'declarar su primera parte no se bloquea por ciclo ('+cz.filas[0].estado+')');
  eq((await importar(EZ,[rec(Z1,'300.00','2026-08-04')])).importados,1,'el pago de su primera parte (antes del reingreso) se registra en su expediente');
  eq((await importar(EZ,[rec(Z1,'300.00','2026-08-18')])).importados,1,'y el de la segunda parte (programada después del reingreso), también');
  // Fotografía retroactiva (pago anterior a una baja y un reingreso ya capturados): no se crea, para no abrir un segundo
  // expediente de su ciclo anterior sin cruce de duplicados; ese pago se acredita desde su finiquito.
  await db.query(`insert into public.trabajadores(id,obra_id,no_trab,nombres,estatus,fecha_alta,fecha_baja,fecha_reingreso,monto_finiquito) values($1,$2,23,'VEINTITRES RETRO','ACTIVO','2020-01-06','2026-09-04','2026-09-10',1000)`,[X1,OBRA2]);
  await assert.rejects(main(ESCRIBE,'CREAR',{obra_id:OBRA2,empresa_codigo:'EMPY',ejercicio:2026,snapshot:snapY(['2026-09-01'],[item(X1,23,'VEINTITRES RETRO','TRANSFERENCIA',200,'2026-09-01')])}),
   /#23 ingresó o reingresó el 10\/09\/2026, después de la fecha de pago/,'fotografía retroactiva tras su reingreso: no se crea');n++;}

 console.log(`OK test_aguinaldo_ciclo_nuevo_pg (${n} comprobaciones)`);
})().catch(e=>{console.error(e);process.exit(1);});
