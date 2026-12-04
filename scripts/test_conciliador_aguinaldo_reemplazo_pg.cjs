// Conciliador de aguinaldo: volver a enviar la fotografía (conflictos y reemplazo) en PostgreSQL local (PGlite) con las
// migraciones privadas reales y datos ficticios.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const mig=fs.existsSync(dir)&&fs.readdirSync(dir).find(n=>n.endsWith('_conciliador_aguinaldo.sql'));
const mig2=fs.existsSync(dir)&&fs.readdirSync(dir).find(n=>n.endsWith('_conciliador_aguinaldo_reemplazo.sql'));
if(!mig||!mig2){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL del conciliador de aguinaldo requiere la migración privada; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'60000000-0000-4000-8000-'+String(i).padStart(12,'0');
const ADMIN=u(1),ESCRIBE=u(2),CONSULTA=u(3),CONTA=u(4),OBRA=u(10),OTRA=u(11),A=u(20),B=u(21),C=u(22),X=u(23);
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;create schema platinum_internal;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
 create table storage.objects(bucket_id text,name text);
 create table public.usuarios_prueba(uid uuid primary key,rol text,escribe boolean,admin boolean,obras uuid[]);
 create function public.app_registrado() returns boolean language sql stable as $$select exists(select 1 from public.usuarios_prueba where uid=auth.uid())$$;
 create function public.app_puede_escribir() returns boolean language sql stable as $$select coalesce((select escribe from public.usuarios_prueba where uid=auth.uid()),false)$$;
 create function public.app_ve_obra(o uuid) returns boolean language sql stable as $$select coalesce((select o=any(obras) from public.usuarios_prueba where uid=auth.uid()),false)$$;
 create function public.control_es_admin_cierre() returns boolean language sql stable as $$select coalesce((select admin from public.usuarios_prueba where uid=auth.uid()),false)$$;
 create function public.app_rol() returns text language sql stable as $$select rol from public.usuarios_prueba where uid=auth.uid()$$;
 create function platinum_internal.autorizar(p_obra uuid,p_escritura boolean default false) returns void language plpgsql stable as $$begin
  if auth.uid() is null or not public.app_ve_obra(p_obra) or (p_escritura and not public.app_puede_escribir()) then raise exception 'Sin permiso para esta operación y centro de trabajo';end if;end$$;
 create function platinum_internal.folio_canonico(t text) returns text language sql immutable as $$select nullif(ltrim(regexp_replace(upper(coalesce(t,'')),'[^A-Z0-9]','','g'),'0'),'')$$;
 create table public.obras(id uuid primary key,nombre text,empresa_codigo text);
 create table public.trabajadores(id uuid primary key,obra_id uuid,no_trab integer,nombres text,curp text,rfc text,nss text,eliminado boolean default false);
 create table public.cheques(id uuid primary key default gen_random_uuid(),obra_id uuid,num_cheque text,consecutivo text,eliminado boolean default false);
 create table public.control_bitacora(id uuid primary key default gen_random_uuid(),obra_id uuid,modulo text,accion text,entidad_tipo text,entidad_id uuid,detalle jsonb,actor_id uuid,actor_email text,created_at timestamptz default now());
 create function public.control_inmutable() returns trigger language plpgsql as $$begin raise exception 'La bitácora de control es inmutable';end$$;
 create trigger bitacora_inmutable before update or delete on public.control_bitacora for each row execute function public.control_inmutable();`);
 await db.query(`insert into public.usuarios_prueba values($1,'ADMIN',true,true,$4),($2,'OPERADOR',true,false,$4),($3,'CONSULTA',false,false,$4),($5,'CONTADOR',true,false,$4)`,[ADMIN,ESCRIBE,CONSULTA,[OBRA,OTRA],CONTA]);
 await db.query(`insert into public.obras values($1,'CENTRO FICTICIO','PLATINUM'),($2,'OTRO CENTRO','PLATINUM')`,[OBRA,OTRA]);
 for(const [id,o,no,curp] of [[A,OBRA,1,'AAAA800101HDFXXX01'],[B,OBRA,2,'BBBB800101HDFXXX02'],[C,OBRA,3,'CCCC800101HDFXXX03'],[X,OTRA,4,'XXXX800101HDFXXX04']])
  await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres,curp,rfc,nss) values($1,$2,$3,$4,$5,$6,$7)',[id,o,no,'PERSONA '+no,curp,'RFC'+no,'1111000111'+no]);
 await db.query("insert into public.cheques(obra_id,num_cheque,consecutivo) values($1,'0001234','C-77')",[OBRA]);
 const sql=fs.readFileSync(path.join(dir,mig),'utf8');await db.exec(sql);await db.exec(sql);ok(true,'migración reaplicable');
 const como=async uid=>db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:uid,email:uid.slice(-4)+'@prueba.test'})]);
 const rpc=async(uid,acc,datos)=>{await como(uid);return (await db.query('select public.control_conciliador_aguinaldo($1,$2::jsonb) r',[acc,JSON.stringify(datos)])).rows[0].r;};
 const falla=async(uid,acc,datos,re,m)=>{let e=null;try{await rpc(uid,acc,datos);}catch(x){e=x;}ok(e&&re.test(e.message),m+' → '+(e&&e.message));};
 const def=(await db.query("select prosecdef,proconfig from pg_proc where proname='control_conciliador_aguinaldo'")).rows[0];eq([def.prosecdef,def.proconfig],[true,['search_path=""']],'SECURITY DEFINER y search_path vacío');

 const sql2=fs.readFileSync(path.join(dir,mig2),'utf8');await db.exec(sql2);await db.exec(sql2);ok(true,'migración de reemplazo reaplicable');
 const fn=async(uid,f,datos)=>{await como(uid);return (await db.query(`select public.${f}($1::jsonb) r`,[JSON.stringify(datos)])).rows[0].r;};
 const fallaFn=async(uid,f,datos,re,m)=>{let e=null;try{await fn(uid,f,datos);}catch(x){e=x;}ok(e&&re.test(e.message),m+' → '+(e&&e.message));};
 const parte=(k,f,b,e,g,i)=>({parte:k,fecha:f,bruto:b,exento:e,gravado:g,isr:i,neto:Math.round((b-i)*100)/100,dif:0,transferir:Math.round((b-i)*100)/100});
 const item=(tid,no,pago,ps)=>{const t=k=>Math.round(ps.reduce((s,p)=>s+p[k],0)*100)/100;return {trabajador_id:tid,numero:no,nombre:'PERSONA '+no,pago,cuenta_mask:'4321',bruto:t('bruto'),exento:t('exento'),gravado:t('gravado'),isr:t('isr'),neto:t('neto'),dif:0,transferir:t('transferir'),partes:ps};};
 const fechas=['2026-12-04'];
 const snap=(items,o={})=>({version:'AG_CONCILIACION_V1',ejercicio:2026,empresa_codigo:'PLATINUM',obra_id:OBRA,componentes:'REGISTRADO',metodo_isr:'ART174',partes:1,fechas,items,...o});
 const iA=item(A,1,'TRANSFERENCIA',[parte(1,fechas[0],4356.16,3519.3,836.86,80.21)]),iB=item(B,2,'CHEQUE',[parte(1,fechas[0],3000.01,3000.01,0,0)]),iC=item(C,3,'TRANSFERENCIA',[parte(1,fechas[0],1200,1200,0,0)]);
 const iA2=item(A,1,'TRANSFERENCIA',[parte(1,fechas[0],4100.5,3519.3,581.2,55.7)]);  // corrida recalculada: importe distinto
 const iX=item(X,4,'TRANSFERENCIA',[parte(1,fechas[0],900,900,0,0)]);
 const crear=(s,uid=ESCRIBE,o=OBRA)=>rpc(uid,'CREAR',{obra_id:o,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:s});
 const conflictos=(uid,fs)=>fn(uid,'control_conciliador_aguinaldo_conflictos',{empresa_codigo:'PLATINUM',ejercicio:2026,fotografias:fs});
 const reemplazar=(uid,s,ids,motivo='Corrida de aguinaldo recalculada',o=OBRA)=>fn(uid,'control_conciliador_aguinaldo_reemplazar',{obra_id:o,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:s,reemplazar:ids,motivo});
 const estado=async id=>(await db.query('select estado,motivo_cancelacion from public.control_aguinaldo_expedientes where id=$1',[id])).rows[0];

 // 1) Fotografía inicial (folio 1) y reenvío: el mensaje dice qué expediente, su estado, centro y cuántas personas.
 const e1=await crear(snap([iA,iB]));eq(e1.folio,1,'folio 1');
 await falla(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA2,iB,iC])},/Ya existe el expediente de aguinaldo 2026 folio 1 \(abierto\) de CENTRO FICTICIO con 2 persona\(s\) de esta fotografía\. Si es una fotografía anterior sin pagos/,'CREAR explica el expediente y cómo reemplazarlo');
 // 2) Conflictos: sólo lectura, reemplazable (abierto, mismo centro, sin movimientos); el operador no puede reemplazar.
 let c=await conflictos(ESCRIBE,[{obra_id:OBRA,trabajadores:[A,B,C]}]);
 eq([c.puede_reemplazar,c.conflictos.map(x=>[x.folio,x.estado,x.en_conflicto,x.personas,x.reemplazable,x.pagos,x.timbrados,x.cheques])],[false,[[1,'ABIERTO',2,2,true,0,0,0]]],'conflicto reemplazable; operador sin permiso de reemplazo');
 eq((await conflictos(CONTA,[{obra_id:OBRA,trabajadores:[C]}])).conflictos,[],'persona nueva: sin conflicto');
 ok((await conflictos(CONTA,[{obra_id:OBRA,trabajadores:[A]}])).puede_reemplazar,'contabilidad puede reemplazar');
 await fallaFn(CONSULTA,'control_conciliador_aguinaldo_reemplazar',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA2]),reemplazar:[e1.id],motivo:'Corrida recalculada'},/Sin permiso/,'consulta no reemplaza');
 await fallaFn(ESCRIBE,'control_conciliador_aguinaldo_reemplazar',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA2]),reemplazar:[e1.id],motivo:'Corrida recalculada'},/Sólo administración o contabilidad/,'operador no reemplaza');
 await fallaFn(CONTA,'control_conciliador_aguinaldo_reemplazar',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA2]),reemplazar:[e1.id],motivo:'x'},/motivo/,'motivo obligatorio');
 await fallaFn(CONTA,'control_conciliador_aguinaldo_reemplazar',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([{...iA2,bruto:iA2.bruto+1}]),reemplazar:[e1.id],motivo:'Corrida recalculada'},/no cuadran/,'la nueva fotografía se valida antes de cancelar nada');
 eq((await estado(e1.id)).estado,'ABIERTO','una validación fallida no cancela el anterior');
 // Un NOI cargado (sin guardar) no impide el reemplazo y se conserva en el anterior.
 {const a=await rpc(ESCRIBE,'ARCHIVO_INICIAR',{expediente_id:e1.id,etapa:1,nombre:'AGUINALDO.xlsx',sha256:'1'.repeat(64)});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a.ruta]);await rpc(ESCRIBE,'ARCHIVO_FINALIZAR',{expediente_id:e1.id,archivo_id:a.id});}
 // 3) Reemplazo: el anterior queda CANCELADO con motivo (sin borrarse), el nuevo es folio 2 con la corrida recalculada.
 const r=await reemplazar(CONTA,snap([iA2,iB,iC]),[e1.id]);
 eq([r.folio,r.reemplazados.map(x=>x.folio)],[2,[1]],'folio 2 reemplaza al folio 1');
 const s1=await estado(e1.id);eq([s1.estado,s1.motivo_cancelacion],['CANCELADO','Reemplazado por una nueva fotografía: Corrida de aguinaldo recalculada'],'anterior cancelado con su motivo');
 eq((await db.query('select count(*)::int n from public.control_aguinaldo_archivos where expediente_id=$1',[e1.id])).rows[0].n,1,'el NOI del anterior se conserva');
 const bit=(await db.query("select detalle from public.control_bitacora where accion='REEMPLAZAR_FOTOGRAFIA' and entidad_id=$1",[e1.id])).rows;
 eq([bit.length,bit[0].detalle.folio,bit[0].detalle.folio_nuevo,bit[0].detalle.reemplazado_por],[1,1,2,r.id],'bitácora del reemplazo enlazada al nuevo folio');
 let ab=await rpc(ESCRIBE,'ABRIR',{expediente_id:r.id});
 eq([ab.expediente.folio,ab.expediente.estado,ab.resumen.personas.length,ab.resumen.personas.find(p=>p.trabajador_id===A).esperado?.neto??ab.resumen.personas.find(p=>p.trabajador_id===A).neto],[2,'ABIERTO',3,iA2.neto],'el nuevo expediente abre con la fotografía recalculada');
 eq((await rpc(ESCRIBE,'LISTAR',{obra_id:OBRA})).expedientes.map(x=>[x.folio,x.estado]),[[2,'ABIERTO']],'el listado sólo muestra el vigente');
 await fallaFn(CONTA,'control_conciliador_aguinaldo_reemplazar',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA2]),reemplazar:[e1.id],motivo:'Corrida recalculada'},/folio 1 está cancelado/,'un expediente cancelado no se vuelve a reemplazar');
 // 4) Con movimientos ya no se reemplaza: pago exitoso, CFDI vigente o cheque vigente.
 await db.query(`insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) values($1,$2,$3,1,'TRANSFERENCIA',100,'EXITOSO','2026-12-04')`,[r.id,OBRA,A]);
 c=await conflictos(CONTA,[{obra_id:OBRA,trabajadores:[A]}]);
 eq(c.conflictos.map(x=>[x.folio,x.reemplazable,x.pagos]),[[2,false,1]],'con pago: no reemplazable');ok(/continúa la conciliación/.test(c.conflictos[0].motivo),'motivo claro');
 await fallaFn(CONTA,'control_conciliador_aguinaldo_reemplazar',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA2]),reemplazar:[r.id],motivo:'Corrida recalculada'},/ya tiene pagos, timbrados o cheques/,'con pago: el servidor rechaza el reemplazo');
 eq((await estado(r.id)).estado,'ABIERTO','el expediente con pagos sigue vigente');
 await db.query('delete from public.control_aguinaldo_pagos where expediente_id=$1',[r.id]);
 await db.query(`insert into public.control_aguinaldo_cheques(expediente_id,obra_id,trabajador_id,parte,importe) values($1,$2,$3,1,3000.01)`,[r.id,OBRA,B]);
 eq((await conflictos(CONTA,[{obra_id:OBRA,trabajadores:[B]}])).conflictos.map(x=>[x.reemplazable,x.cheques]),[[false,1]],'con cheque vigente: no reemplazable');
 await db.query(`update public.control_aguinaldo_cheques set estatus='CANCELADO' where expediente_id=$1`,[r.id]);
 eq((await conflictos(CONTA,[{obra_id:OBRA,trabajadores:[B]}])).conflictos.map(x=>[x.reemplazable,x.cheques]),[[true,0]],'cheque cancelado: vuelve a ser reemplazable');
 // 5) Otro centro: su expediente no se reemplaza desde este centro.
 const eX=await crear(snap([iX],{obra_id:OTRA}),ESCRIBE,OTRA);
 c=await conflictos(CONTA,[{obra_id:OBRA,trabajadores:[X]}]);
 eq(c.conflictos.map(x=>[x.folio,x.centro,x.reemplazable]),[[1,'OTRO CENTRO',false]],'persona en un expediente de otro centro: no reemplazable desde aquí');ok(/otro centro/.test(c.conflictos[0].motivo),'motivo: otro centro');
 await fallaFn(CONTA,'control_conciliador_aguinaldo_reemplazar',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA2]),reemplazar:[eX.id],motivo:'Corrida recalculada'},/no es del mismo centro/,'no cancela expedientes de otro centro');
 // Varias fotografías en una consulta (una por centro).
 c=await conflictos(CONTA,[{obra_id:OBRA,trabajadores:[A,B,C]},{obra_id:OTRA,trabajadores:[X]}]);
 eq(c.conflictos.map(x=>[x.centro,x.folio,x.en_conflicto,x.reemplazable]),[['CENTRO FICTICIO',2,3,true],['OTRO CENTRO',1,1,true]],'consulta de varios centros');
 // 6) Reemplazo que no comparte personas o con otro expediente vigente de por medio.
 await fallaFn(CONTA,'control_conciliador_aguinaldo_reemplazar',{obra_id:OTRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([],{obra_id:OTRA}),reemplazar:[eX.id],motivo:'Corrida recalculada'},/no tiene personas/,'fotografía vacía');
 // Atomicidad: si la nueva fotografía choca con OTRO expediente vigente (persona transferida), no se cancela el anterior.
 await db.query('update public.trabajadores set obra_id=$1 where id=$2',[OBRA,X]);
 await fallaFn(CONTA,'control_conciliador_aguinaldo_reemplazar',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA2,iB,iC,iX]),reemplazar:[r.id],motivo:'Corrida recalculada'},/Ya existe el expediente de aguinaldo 2026 folio 1 \(abierto\) de OTRO CENTRO con 1 persona/,'conflicto con otro centro: se informa');
 eq((await estado(r.id)).estado,'ABIERTO','reemplazo atómico: el anterior sigue abierto si la creación falla');
 eq((await db.query("select count(*)::int n from public.control_bitacora where accion='REEMPLAZAR_FOTOGRAFIA' and entidad_id=$1",[r.id])).rows[0].n,0,'sin bitácora de un reemplazo revertido');
 await db.query('update public.trabajadores set obra_id=$1 where id=$2',[OTRA,X]);
 // 7) Conciliado y cerrado: no se reemplaza ni se crea otro con esas personas (evita pagar dos veces).
 await db.query("update public.control_aguinaldo_expedientes set estado='CONCILIADO' where id=$1",[r.id]);
 await falla(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA2])},/folio 2 \(conciliado\).*Está conciliado y cerrado/,'conciliado: mensaje claro y sin nuevo expediente');
 c=await conflictos(CONTA,[{obra_id:OBRA,trabajadores:[A]}]);eq(c.conflictos.map(x=>[x.estado,x.reemplazable]),[['CONCILIADO',false]],'conciliado no reemplazable');ok(/conciliado y cerrado/.test(c.conflictos[0].motivo),'motivo: conciliado');
 await fallaFn(CONTA,'control_conciliador_aguinaldo_reemplazar',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA2]),reemplazar:[r.id],motivo:'Corrida recalculada'},/está conciliado/,'el servidor no reemplaza un conciliado');
 // 8) Seguridad: definer, search_path vacío, sin acceso anónimo; JIRE y PLATINUM no se mezclan.
 for(const f of ['control_conciliador_aguinaldo_conflictos','control_conciliador_aguinaldo_reemplazar']){
  const d=(await db.query('select prosecdef,proconfig from pg_proc where proname=$1',[f])).rows[0];eq([d.prosecdef,d.proconfig],[true,['search_path=""']],f+': SECURITY DEFINER y search_path vacío');
  ok(!(await db.query("select has_function_privilege('anon',$1,'execute') p",['public.'+f+'(jsonb)'])).rows[0].p,f+': sin acceso anónimo');}
 await fallaFn(CONTA,'control_conciliador_aguinaldo_conflictos',{empresa_codigo:'JIRE',ejercicio:2026,fotografias:[{obra_id:OBRA,trabajadores:[A]}]},/razón social/,'JIRE no consulta expedientes de PLATINUM');
 ok((await db.query("select position('Concílialo o cancélalo' in prosrc)=0 and position('Ya existe el expediente de aguinaldo' in prosrc)>0 p from pg_proc where proname='control_conciliador_aguinaldo'")).rows[0].p,'CREAR sin el mensaje anterior');
 console.log(`PASS reemplazo de fotografía de aguinaldo (PostgreSQL): ${n} comprobaciones; conflicto explicado, reemplazo atómico por contabilidad, anterior cancelado sin borrar, bloqueos con pagos/CFDI/cheques, otro centro o conciliado.`);
})().catch(e=>{console.error(e);process.exit(1);});
