// Segunda parte desde una corrida «Registrado y diferencial» (íntegro, 15/12/2026) sobre una fotografía REGISTRADO, en
// PostgreSQL local (PGlite) con las migraciones privadas reales y datos ficticios: quien ya tiene pagos registrados en el
// expediente (de cualquier fecha) conserva su total anterior; el íntegro sólo entra para quien no ha cobrado y para altas nuevas.
// Con una corrida REGISTRADO nada cambia respecto a la regla anterior.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const ultima=suf=>fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith(suf)).sort().pop();
const base=ultima('_aguinaldo_segunda_parte.sql'),integro=ultima('_aguinaldo_integro_segunda_parte.sql');
if(!base||!integro){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL del íntegro en la segunda parte requiere las migraciones privadas; no se cuenta como ejecutada.');process.exit(0);}
const sqlBase=fs.readFileSync(path.join(dir,base),'utf8'),sqlIntegro=fs.readFileSync(path.join(dir,integro),'utf8');
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'71000000-0000-4000-8000-'+String(i).padStart(12,'0');
const ADMIN=u(1),OBRA=u(10),A=u(20),B=u(21),P=u(22),N=u(23),E1=u(30),E2=u(31);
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
  if jsonb_typeof(s->'items')<>'array' or jsonb_typeof(s->'fechas')<>'array' or s->>'componentes' not in('REGISTRADO','AMBOS') then raise exception 'Fotografía inválida';end if;end$$;
 create function platinum_internal.ag_concil_parte_desde_pago(ref jsonb, pagado numeric) returns jsonb language plpgsql immutable set search_path to '' as $f$
 declare r numeric;isr numeric;dif numeric;neto numeric;bruto numeric;ex numeric;
 begin
  if coalesce(pagado,0)<=0 then return jsonb_build_object('bruto',0,'exento',0,'gravado',0,'isr',0,'neto',0,'dif',0,'transferir',0);end if;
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
 await db.query(`insert into public.usuarios_prueba values($1,'ADMIN',true)`,[ADMIN]);
 await db.query(`insert into public.trabajadores values($1,'ACTIVO'),($2,'ACTIVO'),($3,'ACTIVO'),($4,'ACTIVO')`,[A,B,P,N]);
 await db.exec(sqlBase.slice(sqlBase.indexOf('CREATE OR REPLACE FUNCTION')));
 // La guarda md5 es la huella de producción; PostgreSQL local normaliza la definición igual (misma fuente).
 const huella=(await db.query("select md5(pg_get_functiondef('public.control_conciliador_aguinaldo_segunda_parte'::regproc)) h")).rows[0].h;
 const m=sqlIntegro.match(/md5\(d\)<>'([0-9a-f]{32})'/);ok(m,'migración íntegra con guarda de huella');
 let guarda=null;try{await db.exec(sqlIntegro.replace(m[1],'0'.repeat(32)));}catch(e){guarda=e.message;}
 ok(/cambió; revisa antes de reemplazar/.test(guarda||''),'la guarda rechaza otra definición → '+guarda);
 await db.exec(huella===m[1]?sqlIntegro:sqlIntegro.replace(m[1],huella));
 let otra=null;try{await db.exec(sqlIntegro.replace(m[1],(await db.query("select md5(pg_get_functiondef('public.control_conciliador_aguinaldo_segunda_parte'::regproc)) h")).rows[0].h));}catch(e){otra=e.message;}
 ok(/Fragmento \d aparece 0 veces/.test(otra||''),'no se aplica dos veces (fragmentos ya reemplazados) → '+otra);
 console.log('huella local '+(huella===m[1]?'igual a':'distinta de')+' la de producción');
 const def=(await db.query("select prosecdef,proconfig from pg_proc where proname='control_conciliador_aguinaldo_segunda_parte'")).rows[0];eq([def.prosecdef,def.proconfig],[true,['search_path=""']],'SECURITY DEFINER y search_path vacío');

 const F1='2026-12-04',F2='2026-12-11';
 const total=(no,t,isr=0)=>({numero:no,nombre:'PERSONA '+no,pago:'TRANSFERENCIA',cuenta_mask:'0000',bruto:t+isr,exento:t+isr,gravado:0,isr,neto:t,dif:0,transferir:t});
 const it=(tid,no,t,isr=0,fecha=F1)=>({trabajador_id:tid,...total(no,t,isr),partes:[{parte:1,fecha,...total(no,t,isr)}]});
 const snap=(items,fecha=F1,componentes='REGISTRADO')=>({version:'AG_CONCILIACION_V1',ejercicio:2026,empresa_codigo:'PLATINUM',obra_id:OBRA,componentes,metodo_isr:'ART96',partes:1,fechas:[fecha],items});
 const expediente=async(id,items,pagos)=>{await db.query(`insert into public.control_aguinaldo_expedientes(id,obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,$2,'PLATINUM',2026,1,$3,'huella-anterior')`,[id,OBRA,JSON.stringify(snap(items))]);
  for(const [t,f,mto,est='EXITOSO'] of pagos)await db.query('insert into public.control_aguinaldo_pagos(expediente_id,trabajador_id,parte,importe,estado,fecha_pago) values($1,$2,1,$3,$4,$5)',[id,t,mto,est,f]);};
 const rpc=async(acc,datos)=>{await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:ADMIN,email:'admin@prueba.test'})]);return (await db.query('select public.control_conciliador_aguinaldo_segunda_parte($1,$2::jsonb) r',[acc,JSON.stringify(datos)])).rows[0].r;};

 /* Fotografía REGISTRADO de pago único: A pagó mitad el 04/12 y mitad el 11/12, B sólo el 11/12, P no ha cobrado
    (P tenía ISR retenido: 900 neto). La corrida íntegra eleva el bruto y deposita el causado completo. */
 const viejo=[it(A,1,1000),it(B,2,800),it(P,3,900,100)];
 await expediente(E1,viejo,[[A,F1,500],[A,F2,500],[B,F2,800],[P,'2026-12-09',900,'RECHAZADO']]);
 const corridaIntegro=snap([it(A,1,1000,150,F2),it(B,2,800,90,F2),it(P,3,1000,140,F2),it(N,9,120,0,F2)],F2,'AMBOS');
 const v=await rpc('PREVISUALIZAR',{expediente_id:E1,revision:1,fecha:F2,snapshot:corridaIntegro});
 const fila=t=>v.filas.find(x=>x.trabajador_id===t);
 eq([v.errores,v.resumen.conservados_integro,v.resumen.pagos_segunda_parte,v.resumen.personas],[0,2,2,4],'íntegro: 2 personas con pagos conservan su total; 2 pagos del 11/12 pasan a la 2ª parte');
 eq([fila(A).estado,Number(fila(A).total),Number(fila(A).pagado),Number(fila(A).parte2)],['SIN_RECALCULO',1000,500,500],'A (pagó el 04/12 y el 11/12) conserva su total registrado');
 ok(/Ya tiene pagos registrados: conserva su total anterior/.test(fila(A).motivo),'motivo explícito para quien ya cobró');
 eq([fila(B).estado,Number(fila(B).total),Number(fila(B).pagado),Number(fila(B).parte2)],['SIN_RECALCULO',800,0,800],'B (sólo pagó el 11/12) también conserva su total: el pago del 11/12 cuenta');
 eq([fila(P).estado,Number(fila(P).total_antes),Number(fila(P).total),Number(fila(P).parte2)],['RECALCULADO',900,1000,1000],'P (sin cobrar; un pago RECHAZADO no cuenta) recibe el íntegro completo en la 2ª parte');
 eq([fila(N).estado,Number(fila(N).parte2)],['NUEVO',120],'alta nueva entra con su importe de la corrida');
 const c=await rpc('CONFIRMAR',{expediente_id:E1,revision:1,fecha:F2,snapshot:corridaIntegro,huella:v.huella});
 eq([c.personas,c.pagos_segunda_parte],[4,2],'segunda parte íntegra registrada');
 const ex=(await db.query('select snapshot from public.control_aguinaldo_expedientes where id=$1',[E1])).rows[0].snapshot;
 const item=t=>ex.items.find(i=>i.trabajador_id===t);
 eq([ex.componentes,ex.partes,ex.fechas],['AMBOS',2,[F1,F2]],'la fotografía queda como «Registrado y diferencial» en dos partes');
 eq([Number(item(A).bruto),Number(item(A).isr),Number(item(A).transferir),item(A).sin_recalculo],[1000,0,1000,true],'A: importes registrados intactos (sin bruto elevado)');
 eq([Number(item(P).bruto),Number(item(P).isr),Number(item(P).neto),Number(item(P).transferir),Number(item(P).partes[0].transferir),Number(item(P).partes[1].transferir)],[1140,140,1000,1000,0,1000],'P: bruto elevado, ISR a cargo de la empresa y neto = causado íntegro, todo en la 2ª parte');

 /* Con una corrida REGISTRADO la regla anterior no cambia: quien cobró se recalcula. */
 await expediente(E2,[it(A,1,1000)],[[A,F1,500]]);
 const v2=await rpc('PREVISUALIZAR',{expediente_id:E2,revision:1,fecha:F2,snapshot:snap([it(A,1,1000,0,F2)],F2)});
 eq([v2.filas[0].estado,v2.resumen.conservados_integro],['RECALCULADO',0],'corrida REGISTRADO: recalcula como antes');

 console.log(`PASS íntegro en la segunda parte (PostgreSQL): ${n} comprobaciones (guarda de huella, quien cobró conserva su total, pendientes y altas con íntegro, corrida registrada sin cambio).`);
})().catch(e=>{console.error(e);process.exit(1);});
