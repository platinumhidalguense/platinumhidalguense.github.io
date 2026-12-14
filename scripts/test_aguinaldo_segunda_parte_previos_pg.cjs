// Segunda parte del aguinaldo cuando sus comprobantes ya se registraron como «pago único» (14/12/2026), en PostgreSQL local
// (PGlite) con la migración privada real de la función y tablas mínimas con datos ficticios. Los pagos con la fecha exacta
// de la segunda parte ya no bloquean: lo pagado de la 1ª parte sólo cuenta hasta su fecha, las altas posteriores entran
// como NUEVO y al confirmar esos pagos y sus renglones leídos pasan a la parte 2. Otras fechas, timbrados y cheques bloquean.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const mig=fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith('_aguinaldo_segunda_parte.sql')).sort().pop();
const sqlMig=mig&&fs.readFileSync(path.join(dir,mig),'utf8');
if(!sqlMig||!/pagos_segunda_parte/.test(sqlMig)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de la segunda parte con pagos previos requiere la migración privada 20261214140000; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'70000000-0000-4000-8000-'+String(i).padStart(12,'0');
const ADMIN=u(1),ESCRIBE=u(2),OBRA=u(10),A=u(20),B=u(21),C=u(22),N=u(23),E1=u(30),E2=u(31),E3=u(32),AR=u(40),AR2=u(41);
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema platinum_internal;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
 create table public.usuarios_prueba(uid uuid primary key,rol text,admin boolean);
 create function public.app_registrado() returns boolean language sql stable as $$select exists(select 1 from public.usuarios_prueba where uid=auth.uid())$$;
 create function public.control_es_admin_cierre() returns boolean language sql stable as $$select coalesce((select admin from public.usuarios_prueba where uid=auth.uid()),false)$$;
 create function public.app_rol() returns text language sql stable as $$select rol from public.usuarios_prueba where uid=auth.uid()$$;
 create function platinum_internal.autorizar(p_obra uuid,p_escritura boolean default false) returns void language plpgsql stable as $$begin
  if auth.uid() is null then raise exception 'Sin permiso';end if;end$$;
 create function platinum_internal.ag_concil_validar(s jsonb,o uuid,emp text,ej integer) returns void language plpgsql immutable as $$begin
  if jsonb_typeof(s->'items')<>'array' or jsonb_typeof(s->'fechas')<>'array' then raise exception 'Fotografía inválida';end if;end$$;
 create function platinum_internal.ag_concil_parte_desde_pago(ref jsonb, pagado numeric) returns jsonb language plpgsql immutable set search_path to '' as $f$
 declare r numeric;isr numeric;dif numeric;neto numeric;bruto numeric;ex numeric;
 begin
  if coalesce(pagado,0)<=0 then return jsonb_build_object('bruto',0,'exento',0,'gravado',0,'isr',0,'neto',0,'dif',0,'transferir',0);end if;
  if ref is null or coalesce((ref->>'transferir')::numeric,0)<=0 then raise exception 'La parte pagada no tiene referencia en la fotografía';end if;
  r:=pagado/(ref->>'transferir')::numeric;
  isr:=round(coalesce((ref->>'isr')::numeric,0)*r,2);dif:=round(coalesce((ref->>'dif')::numeric,0)*r,2);
  neto:=pagado-dif;bruto:=neto+isr;ex:=least(bruto,round(coalesce((ref->>'exento')::numeric,0)*r,2));
  return jsonb_build_object('bruto',bruto,'exento',ex,'gravado',bruto-ex,'isr',isr,'neto',neto,'dif',dif,'transferir',pagado);
 end$f$;
 create table public.trabajadores(id uuid primary key,estatus text);
 create table public.control_aguinaldo_expedientes(id uuid primary key,obra_id uuid,empresa_codigo text,ejercicio integer,folio integer,estado text default 'ABIERTO',paso_actual integer default 2,
  revision integer default 1,snapshot jsonb,snapshot_sha256 text,noi jsonb,actualizado_por uuid,updated_at timestamptz);
 create table public.control_aguinaldo_pagos(id uuid primary key default gen_random_uuid(),expediente_id uuid,trabajador_id uuid,parte integer check(parte in(1,2)),importe numeric,estado text,fecha_pago date);
 create table public.control_aguinaldo_timbrados(expediente_id uuid,vigente boolean);
 create table public.control_aguinaldo_cheques(expediente_id uuid,estatus text);
 create table public.control_aguinaldo_archivos(id uuid primary key,expediente_id uuid,etapa integer,propuesta jsonb,revision integer default 1,updated_at timestamptz);
 create table public.control_bitacora(id uuid primary key default gen_random_uuid(),obra_id uuid,modulo text,accion text,entidad_tipo text,entidad_id uuid,detalle jsonb,actor_id uuid,actor_email text);`);
 await db.query(`insert into public.usuarios_prueba values($1,'ADMIN',true),($2,'OPERADOR',false)`,[ADMIN,ESCRIBE]);
 await db.query(`insert into public.trabajadores values($1,'ACTIVO'),($2,'ACTIVO'),($3,'BAJA'),($4,'ACTIVO')`,[A,B,C,N]);
 // Sólo la función de la migración (la guarda md5 es de producción).
 const fn=sqlMig.slice(sqlMig.indexOf('CREATE OR REPLACE FUNCTION'));ok(fn.length>1000&&/\$guarda\$/.test(sqlMig),'migración con guarda de huella');
 await db.exec(fn);await db.exec(fn);ok(true,'función reaplicable');
 const def=(await db.query("select prosecdef,proconfig from pg_proc where proname='control_conciliador_aguinaldo_segunda_parte'")).rows[0];eq([def.prosecdef,def.proconfig],[true,['search_path=""']],'SECURITY DEFINER y search_path vacío');

 const F1='2026-12-04',F2='2026-12-11';
 const total=(no,t)=>({numero:no,nombre:'PERSONA '+no,pago:'TRANSFERENCIA',cuenta_mask:'0000',bruto:t,exento:t,gravado:0,isr:0,neto:t,dif:0,transferir:t});
 const it=(tid,no,t)=>({trabajador_id:tid,...total(no,t),partes:[{parte:1,fecha:F1,...total(no,t)}]});
 const snap=(items,fecha=F1)=>({version:'AG_CONCILIACION_V1',ejercicio:2026,empresa_codigo:'PLATINUM',obra_id:OBRA,componentes:'REGISTRADO',metodo_isr:'ART174',partes:1,fechas:[fecha],items});
 const expediente=async(id,items,pagos)=>{await db.query(`insert into public.control_aguinaldo_expedientes(id,obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,$2,'PLATINUM',2026,1,$3,'huella-anterior')`,[id,OBRA,JSON.stringify(snap(items))]);
  for(const [t,f,m,est='EXITOSO'] of pagos)await db.query('insert into public.control_aguinaldo_pagos(expediente_id,trabajador_id,parte,importe,estado,fecha_pago) values($1,$2,1,$3,$4,$5)',[id,t,m,est,f]);};
 const como=uid=>db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:uid,email:uid.slice(-4)+'@prueba.test'})]);
 const rpc=async(uid,acc,datos)=>{await como(uid);return (await db.query('select public.control_conciliador_aguinaldo_segunda_parte($1,$2::jsonb) r',[acc,JSON.stringify(datos)])).rows[0].r;};
 const falla=async(uid,acc,datos,re,m)=>{let e=null;try{await rpc(uid,acc,datos);}catch(x){e=x;}ok(e&&re.test(e.message),m+' → '+(e&&e.message));};
 const rev=async id=>(await db.query('select revision from public.control_aguinaldo_expedientes where id=$1',[id])).rows[0].revision;

 /* ---------- Caso real (ficticio): 1ª parte el 04/12, comprobantes del 11/12 ya registrados como pago único ---------- */
 await expediente(E1,[it(A,1,1000),it(B,2,800),it(C,3,600)],[[A,F1,500],[B,F1,400],[C,F1,300],[A,F2,450],[B,F2,400],[A,'2026-12-09',100,'RECHAZADO']]);
 await db.query(`insert into public.control_aguinaldo_archivos(id,expediente_id,etapa,propuesta) values($1,$2,2,$3),($4,$2,1,$5)`,[AR,E1,JSON.stringify({records:[
  {fecha:F2,titular:'PERSONA 1',registrado:true,parte:1,trabajador_id:A},{fecha:F2,titular:'ALTA POSTERIOR',parte:1,trabajador_id:null},{fecha:F1,titular:'PERSONA 2',registrado:true,parte:1,trabajador_id:B}]}),
  AR2,JSON.stringify({filas:[]})]);
 const corrida=snap([it(A,1,950),it(B,2,800),it(N,9,338.01)],F2);
 const base={expediente_id:E1,revision:1,fecha:F2,snapshot:corrida};
 const v=await rpc(ADMIN,'PREVISUALIZAR',base);
 const fila=t=>v.filas.find(x=>x.trabajador_id===t);
 eq([v.errores,v.puede_confirmar,v.resumen.pagos_segunda_parte,v.resumen.personas],[0,true,2,4],'ya no se bloquea: 2 pagos del 11/12 registrados se tomarán como 2ª parte');
 eq([fila(A).estado,Number(fila(A).pagado),Number(fila(A).total),Number(fila(A).parte2)],['RECALCULADO',500,950,450],'lo pagado de la 1ª parte sólo cuenta hasta el 04/12');
 eq([fila(B).estado,Number(fila(B).pagado),Number(fila(B).parte2)],['RECALCULADO',400,400],'recalculado sin cambio de total');
 eq([fila(C).estado,Number(fila(C).total),Number(fila(C).parte2)],['BAJA_FINIQUITO',300,0],'baja: sólo lo pagado');
 eq([fila(N).estado,Number(fila(N).pagado),Number(fila(N).parte2)],['NUEVO',0,338.01],'alta posterior a la fotografía entra como NUEVO');
 eq(Number(v.resumen.pagado),1200,'pagado de la 1ª parte sin los pagos del 11/12');
 const v2=await rpc(ESCRIBE,'PREVISUALIZAR',base);eq(v2.puede_confirmar,false,'sólo administración o contabilidad confirman');
 await falla(ESCRIBE,'CONFIRMAR',{...base,huella:v.huella},/Sólo administración o contabilidad/,'operador no confirma');
 await falla(ADMIN,'CONFIRMAR',{...base,fecha:'2026-12-12',snapshot:snap(corrida.items,'2026-12-12'),huella:v.huella},/Hay pagos registrados del 11\/12\/2026 \(después de la primera parte del 04\/12\/2026\)/,'otra fecha de segunda parte con pagos del 11/12: se explica');
 await falla(ADMIN,'CONFIRMAR',{...base,huella:'x'},/cambiaron/,'huella obligatoria');
 const c=await rpc(ADMIN,'CONFIRMAR',{...base,huella:v.huella});
 eq([c.personas,c.pagos_segunda_parte,c.revision],[4,2,2],'segunda parte registrada');
 const ex=(await db.query('select snapshot,noi,paso_actual from public.control_aguinaldo_expedientes where id=$1',[E1])).rows[0];
 eq([ex.snapshot.partes,ex.snapshot.fechas,ex.snapshot.items.length,ex.paso_actual],[2,[F1,F2],4,1],'fotografía de dos partes con la alta incluida; NOI se vuelve a cargar');
 const iN=ex.snapshot.items.find(i=>i.trabajador_id===N);eq([Number(iN.partes[0].transferir),Number(iN.partes[1].transferir)],[0,338.01],'la alta sólo tiene 2ª parte');
 const pg=(await db.query(`select to_char(fecha_pago,'YYYY-MM-DD') f,estado,parte,count(*)::int n from public.control_aguinaldo_pagos where expediente_id=$1 group by 1,2,3 order by 1,2,3`,[E1])).rows;
 eq(pg,[{f:F1,estado:'EXITOSO',parte:1,n:3},{f:'2026-12-09',estado:'RECHAZADO',parte:1,n:1},{f:F2,estado:'EXITOSO',parte:2,n:2}],'los pagos del 11/12 pasan a la parte 2; los demás quedan igual');
 const ar=(await db.query('select propuesta,revision from public.control_aguinaldo_archivos where id=$1',[AR])).rows[0];
 eq([ar.propuesta.records.map(r=>r.parte),ar.revision],[[2,2,1],2],'renglones del 11/12 (registrados o no) pasan a la parte 2 en el comprobante leído');
 eq((await db.query('select propuesta,revision from public.control_aguinaldo_archivos where id=$1',[AR2])).rows[0].revision,1,'otros archivos sin cambios');
 const bit=(await db.query("select detalle from public.control_bitacora where accion='SEGUNDA_PARTE' and entidad_id=$1",[E1])).rows;
 eq([bit.length,bit[0].detalle.pagos_segunda_parte,bit[0].detalle.fecha],[1,2,F2],'bitácora con los pagos reasignados');
 await falla(ADMIN,'PREVISUALIZAR',{...base,revision:2},/ya tiene pagos, timbrados o cheques/,'con la segunda parte ya registrada y pagada no se vuelve a recalcular');

 /* ---------- Sólo pagos del 11/12 (sin 1ª parte registrada) ---------- */
 await expediente(E2,[it(A,1,1000)],[[A,F2,500]]);
 await falla(ADMIN,'PREVISUALIZAR',{expediente_id:E2,revision:1,fecha:F2,snapshot:snap([it(A,1,1000)],F2)},/Registra primero los comprobantes BBVA de la primera parte \(04\/12\/2026\)/,'sin 1ª parte registrada se pide primero');

 /* ---------- Timbrados o cheques siguen bloqueando ---------- */
 await expediente(E3,[it(A,1,1000)],[[A,F1,500]]);
 await db.query('insert into public.control_aguinaldo_timbrados values($1,true)',[E3]);
 await falla(ADMIN,'PREVISUALIZAR',{expediente_id:E3,revision:1,fecha:F2,snapshot:snap([it(A,1,1000)],F2)},/ya tiene pagos, timbrados o cheques/,'con CFDI vigentes no se recalcula');
 await db.query('update public.control_aguinaldo_timbrados set vigente=false where expediente_id=$1',[E3]);
 await db.query("insert into public.control_aguinaldo_cheques values($1,'EXPEDIDO')",[E3]);
 await falla(ADMIN,'PREVISUALIZAR',{expediente_id:E3,revision:1,fecha:F2,snapshot:snap([it(A,1,1000)],F2)},/ya tiene pagos, timbrados o cheques/,'con cheques vigentes no se recalcula');
 await db.query("update public.control_aguinaldo_cheques set estatus='CANCELADO' where expediente_id=$1",[E3]);
 const v3=await rpc(ADMIN,'PREVISUALIZAR',{expediente_id:E3,revision:1,fecha:F2,snapshot:snap([it(A,1,400)],F2)});
 eq([v3.errores,v3.filas[0].estado,v3.resumen.pagos_segunda_parte],[1,'ERROR',0],'lo pagado mayor al recalculado sigue marcándose');
 ok(await rev(E3)===1,'la vista previa no escribe');

 console.log(`PASS segunda parte con pagos previos (PostgreSQL): ${n} comprobaciones (pagos del día de la 2ª parte reubicados, altas nuevas, otras fechas, timbrados, cheques y permisos).`);
})().catch(e=>{console.error(e);process.exit(1);});
