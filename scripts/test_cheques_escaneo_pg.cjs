// Cheques escaneados (21/12/2026), en PostgreSQL local (PGlite) con control_cheques_listar tal como está en producción
// (mismo md5 tras la migración del orden) y datos ficticios:
// 1) sin los filtros nuevos la lista es la misma de antes, más `escaneo` por fila y `escaneo_conteos`;
// 2) control_cheque_escaneo marca y quita marcas: idempotente, con bitácora, sólo cheques con folio fuera de la papelera,
//    sólo centros visibles y sólo cuentas con escritura; valida identificadores, límite de 500, bandera y nota;
// 3) si cambian los folios de un cheque marcado queda «REVISAR» (por escanear) hasta volver a marcarlo; al marcar se
//    envían los folios que vio el usuario y, si ya no son los vigentes, el cheque se rechaza (FOLIO_CAMBIADO) sin escribir;
// 4) filtros Escaneado SI/NO y rango de consecutivo; conteos de escaneo sin la papelera;
// 5) orden por consecutivo (igual al anterior «Estado físico»), por estado (estatus y consecutivo) y por escaneo, estables al paginar.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const ultima=suf=>fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith(suf)).sort().pop();
const migOrden=ultima('_cheques_listar_orden.sql'),mig=ultima('_cheques_escaneo.sql'),base=path.join(root,'work/cheques_listar_base.sql');
if(!mig||!migOrden||!fs.existsSync(base)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de cheques escaneados requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'64000000-0000-4000-8000-'+String(i).padStart(12,'0');
const O1=u(1),O2=u(2),O3=u(3),W=i=>u(100+i),Q=i=>u(1000+i),YO=u(9);
const PROD_TRAS_ORDEN='bd5972c59d3d70406bc127b559991f13';
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema platinum_internal;create schema auth;
 create table public.t_ctx(uid uuid,escribe boolean default true,email text default 'capturista@ejemplo.test',vis uuid[]);
 insert into public.t_ctx(uid,vis) values('${YO}','{${O1},${O2}}');
 create function auth.uid() returns uuid language sql stable as $$select uid from public.t_ctx$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',email) from public.t_ctx$$;
 create function public.norm_semana(p_semana text) returns integer language sql immutable as $f$select nullif(regexp_replace(coalesce(p_semana,''), '\\D', '', 'g'), '')::int$f$;
 create function public.app_registrado() returns boolean language sql stable as $$select true$$;
 create function public.app_es_vip() returns boolean language sql stable as $$select false$$;
 create function public.app_puede_escribir() returns boolean language sql stable as $$select escribe from public.t_ctx$$;
 create function public.app_ve_obra(o uuid) returns boolean language sql stable as $$select o=any(vis) from public.t_ctx$$;
 create function public.control_es_admin_cierre() returns boolean language sql stable as $$select true$$;
 create table public.obras(id uuid primary key,nombre text,semana_base date,fecha_inicio date);
 create table public.cheques(id uuid primary key,obra_id uuid,trabajador_id uuid,no_trab integer,contratista text default '',nombre text,semana text default '',importe numeric,
  tipo_pago text default 'CHEQUE',num_cheque text default '',consecutivo text default '',estatus text default 'PENDIENTE',created_at timestamptz default now(),updated_at timestamptz default '2026-12-01',
  eliminado boolean default false,cierre_id uuid,origen_generacion text default 'MANUAL',reemplaza_cheque_id uuid,obligacion_id uuid);
 create table public.control_cierres_nomina(id uuid primary key,snapshot jsonb default '{}');
 create table public.control_obligaciones_pago(id uuid primary key,obra_id uuid,trabajador_id uuid,semana integer,tipo text,importe numeric,vigente boolean default true);
 create table public.control_pago_aplicaciones(id serial primary key,obligacion_id uuid,importe numeric,retirado_en timestamptz);
 create table public.pagos(id serial primary key,obra_id uuid,trabajador_id uuid,semana text,estado text,importe numeric);
 create table public.control_bitacora(id uuid primary key default gen_random_uuid(),obra_id uuid not null references public.obras(id),modulo text not null,accion text not null,entidad_tipo text,
  entidad_id uuid,detalle jsonb not null default '{}',actor_id uuid not null default auth.uid(),actor_email text,created_at timestamptz not null default now());
 create function platinum_internal.cheque_periodo(o uuid,s integer) returns jsonb language sql stable as $$select jsonb_build_object('desde','2026-06-01','hasta','2026-06-07')$$;
 create function platinum_internal.cheque_permisos(q public.cheques) returns jsonb language sql stable as $$select jsonb_build_object('puede','{}'::jsonb)$$;`);
 await db.exec(fs.readFileSync(base,'utf8'));
 await db.exec(fs.readFileSync(path.join(dir,migOrden),'utf8'));
 const md5=async()=>(await db.query("select md5(pg_get_functiondef('public.control_cheques_listar(jsonb)'::regprocedure)) h")).rows[0].h;
 eq(await md5(),PROD_TRAS_ORDEN,'definición previa = producción (tras el orden por columna)');
 await db.query(`insert into public.obras values($1,'CENTRO NORTE FICTICIO','2026-03-30',null),($2,'CENTRO ALTO FICTICIO','2025-03-31',null),($3,'CENTRO OCULTO FICTICIO','2026-03-30',null)`,[O1,O2,O3]);
 const C=[ // i, obra, trab, no, contratista, nombre, semana, importe, tipo, num, consec, estatus, origen, eliminado
  [1,O1,1,7,'CONTRATISTA BETA','ZAPATA RUIZ MARIO','S10',1500.5,'CHEQUE','10000120','0000120','EXPEDIDO','LOTE_SABADO',false],
  [2,O1,2,3,'CONTRATISTA ALFA','ÁLVAREZ SOTO ANA','S10',8000,'FINIQUITO','10000099','0000099','ENTREGADO','BAJA_FINIQUITO',false],
  [3,O1,3,12,'','MÉNDEZ LUNA EVA','S12',700,'CHEQUE','','','PENDIENTE','MANUAL',false],
  [4,O1,4,1,'CONTRATISTA ALFA','BRAVO PAZ LUIS','S9',1500.5,'CHEQUE','10000100','0000100','EXPEDIDO','OBLIGACION',false],
  [5,O1,1,7,'CONTRATISTA BETA','ZAPATA RUIZ MARIO','S11',2400,'CHEQUE','99','0000099','CANCELADO','CIERRE_NOI',false],
  [6,O2,5,40,'CONTRATISTA GAMA','NUÑEZ ORTA JUAN','S48',950,'FINIQUITO','10000005','0000005','ENTREGADO','NOI_FINIQUITO',false],
  [7,O2,6,41,'CONTRATISTA GAMA','CRUZ DÍAZ ROSA','S2',300,'CHEQUE','','','PENDIENTE','SIN_CUENTA',false],
  [8,O1,7,20,'CONTRATISTA ALFA','ORTIZ VEGA PEDRO','S10',1500.5,'FINIQUITO','10000101','0000101','EXPEDIDO',null,false],
  [9,O1,8,21,'CONTRATISTA BETA','ÁNGELES MORA IRMA','S13',12000,'CHEQUE','10000002','0000002','PENDIENTE','CREAR_MANUAL',false],
  [10,O2,9,42,'CONTRATISTA GAMA','LARA PONCE TOMÁS','S50',50,'CHEQUE','10000777','0000777','EXPEDIDO','FINIQUITO',false],
  [11,O1,10,22,'CONTRATISTA ALFA','DÍAZ RÍOS JOSÉ','',100,'CHEQUE','','0000500','PENDIENTE','MANUAL',false],
  [12,O1,11,23,'CONTRATISTA BETA','ESPINO LARA NOÉ','S10',640,'CHEQUE','10000050','0000050','EXPEDIDO','LOTE_SABADO',false],
  [13,O1,12,24,'CONTRATISTA ALFA','PAPELERA SOLÍS ELSA','S10',410,'CHEQUE','10000060','0000060','EXPEDIDO','MANUAL',true],
  [14,O3,13,25,'CONTRATISTA OCULTA','OCULTO PRADO RAÚL','S10',320,'CHEQUE','10000070','0000070','EXPEDIDO','MANUAL',false],
  [15,O1,14,26,'CONTRATISTA BETA','CANCELADO SIN FOLIO','S11',220,'CHEQUE','','','CANCELADO','MANUAL',false]];
 for(const [i,o,t,no,ct,nom,s,imp,tp,num,con,est,org,el] of C)
  await db.query(`insert into public.cheques(id,obra_id,trabajador_id,no_trab,contratista,nombre,semana,importe,tipo_pago,num_cheque,consecutivo,estatus,origen_generacion,eliminado)
   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,[Q(i),o,W(t),no,ct,nom,s,imp,tp,num,con,est,org,el]);
 const L=async d=>(await db.query('select public.control_cheques_listar($1::jsonb) r',[JSON.stringify(d)])).rows[0].r;
 const R=async(d,accion='MARCAR')=>(await db.query('select public.control_cheque_escaneo($1,$2::jsonb) r',[accion,JSON.stringify(d)])).rows[0].r;
 // Como el cliente: al marcar envía los folios vigentes que ve de cada cheque (`esperados`), salvo que la prueba los fije.
 const vistos=async xs=>{const uu=xs.map(String).filter(x=>/^[0-9a-f-]{36}$/i.test(x));
  const rs=uu.length?(await db.query('select id,num_cheque,consecutivo from public.cheques where id=any($1::uuid[])',[uu])).rows:[];
  return Object.fromEntries(xs.map(x=>{const q=rs.find(r=>r.id===String(x).toLowerCase());return [String(x),{num_cheque:q?.num_cheque||'',consecutivo:q?.consecutivo||''}];}));};
 const M=async(d,accion='MARCAR')=>R(d.escaneado===true&&Array.isArray(d.cheque_ids)&&d.esperados===undefined?{...d,esperados:await vistos(d.cheque_ids)}:d,accion);
 const ids=r=>r.filas.map(f=>C.find(c=>Q(c[0])===f.id)[0]);
 const bit=async()=>(await db.query(`select accion,entidad_id,detalle,actor_email,obra_id from public.control_bitacora order by created_at,id`)).rows;
 // --- Antes: respuestas de referencia con la definición vigente (sin orden, con orden por columna y con papelera).
 const PEDIDOS=[{},{por_pagina:200},{por_pagina:5,pagina:1},{concepto:'FINIQUITO'},{obra_ids:[O1],estatus:['EXPEDIDO']},{q:'alvarez'},{sin_folio:true},{respaldo:'CON_PAGO'},
  {semana:10,por_pagina:2,pagina:1},{por_pagina:200,incluir_papelera:true},
  ...['trabajador','contratista','centro','semana','concepto','importe','origen','respaldo'].flatMap(c=>[{por_pagina:200,orden:{columna:c}},{por_pagina:4,pagina:1,orden:{columna:c,direccion:'desc'}}])];
 const antes=[];for(const d of PEDIDOS)antes.push(await L(d));
 const antesEstado={asc:await L({por_pagina:200,incluir_papelera:true,orden:{columna:'estado'}}),desc:await L({por_pagina:200,incluir_papelera:true,orden:{columna:'estado',direccion:'desc'}})};
 // --- Migración (con su guarda md5).
 await db.exec(fs.readFileSync(path.join(dir,mig),'utf8'));
 ok(await md5()!==PROD_TRAS_ORDEN,'listar reemplazada');
 await assert.rejects(db.exec(fs.readFileSync(path.join(dir,mig),'utf8')),/cambió; revisa/,'la guarda impide reaplicar sobre otra definición');n++;
 // Tabla privada sin acceso directo; la función sólo para cuentas autenticadas.
 const t=(await db.query(`select relrowsecurity rls,(select count(*) from pg_policy where polrelid=c.oid)::int pol from pg_class c where oid='platinum_internal.cheque_escaneos'::regclass`)).rows[0];
 eq(t,{rls:true,pol:0},'RLS activa y sin políticas');
 for(const r of ['anon','authenticated'])for(const p of ['select','insert','update','delete'])
  ok(!(await db.query(`select has_table_privilege('${r}','platinum_internal.cheque_escaneos','${p}') x`)).rows[0].x,`${r} sin ${p} directo en la tabla`);
 ok(!(await db.query(`select has_function_privilege('anon','public.control_cheque_escaneo(text,jsonb)','execute') x`)).rows[0].x,'anon no ejecuta la marca');
 ok((await db.query(`select has_function_privilege('authenticated','public.control_cheque_escaneo(text,jsonb)','execute') x`)).rows[0].x,'authenticated ejecuta la marca');
 const sinEsc=r=>{const {escaneo_conteos,...resto}=r;return {...resto,filas:resto.filas.map(({escaneo,...f})=>f)};};
 // 1) Sin filtros nuevos: misma respuesta que antes (sin `escaneo` ni `escaneo_conteos`).
 for(let i=0;i<PEDIDOS.length;i++){const r=await L(PEDIDOS[i]);eq(sinEsc(r),antes[i],'misma respuesta que antes '+JSON.stringify(PEDIDOS[i]));ok(r.filas.every(f=>f.escaneo&&typeof f.escaneo==='object'),'cada fila trae escaneo');}
 // Estados iniciales: con folio = por escanear; sin folio o papelera = no aplica.
 const todo=await L({por_pagina:200,incluir_papelera:true}),est0=Object.fromEntries(todo.filas.map(f=>[C.find(c=>Q(c[0])===f.id)[0],f.escaneo.estado]));
 eq(est0,{1:'POR_ESCANEAR',2:'POR_ESCANEAR',3:'NO_APLICA',4:'POR_ESCANEAR',5:'POR_ESCANEAR',6:'POR_ESCANEAR',7:'NO_APLICA',8:'POR_ESCANEAR',9:'POR_ESCANEAR',10:'POR_ESCANEAR',11:'POR_ESCANEAR',12:'POR_ESCANEAR',13:'NO_APLICA',15:'NO_APLICA'},'estados iniciales (el centro oculto no aparece)');
 ok(todo.filas.every(f=>f.escaneo.puede_marcar===(f.escaneo.estado==='POR_ESCANEAR')&&f.escaneo.puede_quitar===false),'puede marcar sólo lo que tiene folio; nada que quitar');
 eq(todo.escaneo_conteos,{escaneados:0,por_escanear:10,revisar:0,sin_folios:3},'conteos iniciales sin la papelera');
 // 2) Marcar: idempotente, con bitácora y fotografía de folios.
 const r1=await M({cheque_ids:[Q(1),Q(2),Q(1),Q(3),Q(13),Q(14),u(999)],escaneado:true,nota:'  Lote escáner 1 '});
 const res=x=>Object.fromEntries(x.resultados.map(y=>[y.id,y.resultado]));
 eq(res(r1),{[Q(1)]:'MARCADO',[Q(2)]:'MARCADO',[Q(3)]:'SIN_FOLIOS',[Q(13)]:'EN_PAPELERA',[Q(14)]:'NO_ENCONTRADO',[u(999)]:'NO_ENCONTRADO'},'resultados por cheque (repetidos una vez)');
 eq([r1.marcados,r1.quitados,r1.sin_cambio,r1.rechazados,r1.escaneado],[2,0,0,4,true],'resumen de la marca');
 const e1=r1.resultados.find(x=>x.id===Q(1)).escaneo;
 eq([e1.estado,e1.num_cheque,e1.consecutivo,e1.nota,e1.por],['ESCANEADO','10000120','0000120','Lote escáner 1','capturista@ejemplo.test'],'la respuesta trae la marca');
 ok(r1.resultados.find(x=>x.id===Q(3)).escaneo===null,'rechazado sin marca');
 let b=await bit();eq(b.map(x=>[x.accion,x.entidad_id]).sort((x,y)=>x[1]<y[1]?-1:1),[['ESCANEO_MARCAR',Q(1)],['ESCANEO_MARCAR',Q(2)]],'un renglón de bitácora por cheque marcado');
 {const b1=b.find(x=>x.entidad_id===Q(1));eq([b1.detalle.consecutivo,b1.detalle.estatus,b1.detalle.nota,b1.actor_email,b1.obra_id],['0000120','EXPEDIDO','Lote escáner 1','capturista@ejemplo.test',O1],'bitácora con folios, estatus, nota, correo y centro');}
 const r2=await M({cheque_ids:[Q(1),Q(2)],escaneado:true});
 eq([res(r2)[Q(1)],res(r2)[Q(2)],r2.marcados,r2.sin_cambio],['YA_ESCANEADO','YA_ESCANEADO',0,2],'volver a marcar no cambia nada');
 eq((await bit()).length,2,'sin bitácora en la repetición');
 eq(r2.resultados.find(x=>x.id===Q(1)).escaneo.nota,'Lote escáner 1','la repetición devuelve la marca vigente');
 const L1=await L({por_pagina:200}),f1=L1.filas.find(f=>f.id===Q(1)).escaneo;
 eq([f1.estado,f1.consecutivo,f1.num_cheque,f1.nota,f1.por,f1.puede_marcar,f1.puede_quitar],['ESCANEADO','0000120','10000120','Lote escáner 1','capturista@ejemplo.test',false,true],'la lista muestra la marca');
 ok(!Number.isNaN(Date.parse(f1.en)),'fecha de escaneo');
 eq(L1.escaneo_conteos,{escaneados:2,por_escanear:8,revisar:0,sin_folios:3},'conteos tras marcar');
 // 3) Folio cambiado tras escanear: REVISAR (cuenta por escanear) y se vuelve a marcar con la fotografía nueva.
 await db.query(`update public.cheques set num_cheque='10000121',consecutivo='0000121' where id=$1`,[Q(1)]);
 let f=(await L({por_pagina:200})).filas.find(x=>x.id===Q(1)).escaneo;
 eq([f.estado,f.consecutivo,f.puede_marcar,f.puede_quitar],['REVISAR','0000120',true,true],'folio cambiado: revisar con la fotografía anterior');
 ok(ids(await L({escaneado:'NO',por_pagina:200})).includes(1)&&!ids(await L({escaneado:'SI',por_pagina:200})).includes(1),'revisar cuenta como por escanear');
 const r3=await M({cheque_ids:[Q(1)],escaneado:true});eq([res(r3)[Q(1)],r3.resultados[0].escaneo.consecutivo,r3.resultados[0].escaneo.nota],['MARCADO','0000121','Lote escáner 1'],'remarcar actualiza folios y conserva la nota');
 eq((await bit()).length,3,'bitácora del remarcado');
 // Nota nueva sobre una marca vigente: se actualiza.
 const r4=await M({cheque_ids:[Q(2)],escaneado:true,nota:'Copia en carpeta'});eq([res(r4)[Q(2)],r4.resultados[0].escaneo.nota],['MARCADO','Copia en carpeta'],'nota nueva');
 // Quitar marca.
 const r5=await M({cheque_ids:[Q(2),Q(4)],escaneado:false});
 eq([res(r5)[Q(2)],res(r5)[Q(4)],r5.quitados,r5.sin_cambio,r5.escaneado],['QUITADO','SIN_MARCA',1,1,false],'quitar la marca');
 b=await bit();eq(b.at(-1).accion,'ESCANEO_QUITAR','bitácora al quitar');eq([b.at(-1).detalle.consecutivo,b.at(-1).detalle.nota,b.at(-1).detalle.escaneado_por],['0000099','Copia en carpeta','capturista@ejemplo.test'],'la bitácora conserva lo que se quitó');
 eq((await L({por_pagina:200})).filas.find(x=>x.id===Q(2)).escaneo.estado,'POR_ESCANEAR','sin marca vuelve a por escanear');
 // Una marca en un cheque que luego va a la papelera se conserva y se puede quitar; no se puede volver a marcar.
 await M({cheque_ids:[Q(12)],escaneado:true});await db.query('update public.cheques set eliminado=true where id=$1',[Q(12)]);
 const pap=(await L({por_pagina:200,incluir_papelera:true})).filas.find(x=>x.id===Q(12)).escaneo;
 eq([pap.estado,pap.puede_marcar,pap.puede_quitar],['ESCANEADO',false,true],'papelera conserva la marca');
 eq((await L({por_pagina:200,incluir_papelera:true})).escaneo_conteos.escaneados,1,'conteos sin la papelera');
 await db.query(`update public.cheques set consecutivo='0000051' where id=$1`,[Q(12)]);
 eq(res(await M({cheque_ids:[Q(12)],escaneado:true}))[Q(12)],'EN_PAPELERA','no se marca en la papelera');
 eq(res(await M({cheque_ids:[Q(12)],escaneado:false}))[Q(12)],'QUITADO','sí se quita en la papelera');
 await db.query(`update public.cheques set eliminado=false,consecutivo='0000050' where id=$1`,[Q(12)]);
 // Validaciones.
 const rechaza=async(d,re,m,accion)=>{await assert.rejects(M(d,accion),re,m);n++;};
 await rechaza({cheque_ids:[Q(1)],escaneado:true},/Acción de escaneo no reconocida/,'acción desconocida','BORRAR');
 await rechaza({cheque_ids:Q(1),escaneado:true},/Indica los cheques/,'ids no es arreglo');
 await rechaza({cheque_ids:[],escaneado:true},/al menos un cheque/,'arreglo vacío');
 await rechaza({cheque_ids:['no-es-uuid'],escaneado:true},/no válido/,'uuid inválido');
 await rechaza({cheque_ids:[7],escaneado:true},/no válido/,'id numérico');
 await rechaza({cheque_ids:[Q(1)],escaneado:'si'},/marca o se quita/,'bandera no booleana');
 await rechaza({cheque_ids:[Q(1)]},/marca o se quita/,'sin bandera');
 await rechaza({cheque_ids:[Q(1)],escaneado:true,nota:'x'.repeat(201)},/200 caracteres/,'nota larga');
 await rechaza({cheque_ids:Array.from({length:501},(_,i)=>u(20000+i)),escaneado:true},/Máximo 500/,'más de 500');
 const r500=await M({cheque_ids:Array.from({length:500},(_,i)=>u(20000+i)),escaneado:true});eq([r500.rechazados,r500.resultados.length],[500,500],'500 se aceptan (inexistentes: rechazados)');
 // Folios que vio el usuario: obligatorios al marcar; si cambiaron, el cheque se rechaza sin escribir nada.
 const antesF=(await bit()).length;
 await rechaza({cheque_ids:[Q(4)],escaneado:true,esperados:null},/folios que viste de cada cheque/,'marcar sin esperados');
 await rechaza({cheque_ids:[Q(4)],escaneado:true,esperados:[]},/folios que viste de cada cheque/,'esperados no es objeto');
 await rechaza({cheque_ids:[Q(4),Q(8)],escaneado:true,esperados:{[Q(4)]:{num_cheque:'10000100',consecutivo:'0000100'}}},/Faltan los folios/,'falta un cheque en esperados');
 await rechaza({cheque_ids:[Q(4)],escaneado:true,esperados:{[Q(4)]:{num_cheque:10000100,consecutivo:'0000100'}}},/Faltan los folios/,'folio no textual');
 await rechaza({cheque_ids:[Q(4)],escaneado:true,esperados:{[Q(4)]:{consecutivo:'0000100'}}},/Faltan los folios/,'sin número esperado');
 const rf=await M({cheque_ids:[Q(4),Q(8)],escaneado:true,esperados:{[Q(4)]:{num_cheque:'10000100',consecutivo:'0000099'},[Q(8)]:{num_cheque:'10000101',consecutivo:'0000100'}}});
 eq([res(rf)[Q(4)],res(rf)[Q(8)],rf.marcados,rf.rechazados,rf.sin_cambio],['FOLIO_CAMBIADO','FOLIO_CAMBIADO',0,2,0],'folios distintos a los vistos: rechazados');
 ok(rf.resultados.every(x=>x.escaneo===null),'el rechazo no devuelve marca');
 eq((await L({por_pagina:200})).filas.filter(x=>[Q(4),Q(8)].includes(x.id)).map(x=>x.escaneo.estado),['POR_ESCANEAR','POR_ESCANEAR'],'FOLIO_CAMBIADO no marca');
 eq((await bit()).length,antesF,'FOLIO_CAMBIADO no escribe bitácora');
 // Llaves en mayúsculas y espacios alrededor de los folios se aceptan; quitar la marca no requiere esperados.
 const rk=await M({cheque_ids:[Q(4)],escaneado:true,esperados:{[Q(4).toUpperCase()]:{num_cheque:' 10000100 ',consecutivo:'0000100 '}}});
 eq([res(rk)[Q(4)],rk.marcados],['MARCADO',1],'esperados con llave en mayúsculas y espacios');
 {const X='abcdef00-0000-4000-8000-00000000abcd';const rx=await M({cheque_ids:[X.toUpperCase()],escaneado:true,esperados:{[X.toUpperCase()]:{num_cheque:'',consecutivo:''}}});
  eq([rx.resultados[0].id,rx.resultados[0].resultado],[X,'NO_ENCONTRADO'],'id y llave con letras en mayúsculas se normalizan');}
 eq(res(await R({cheque_ids:[Q(4)],escaneado:false}))[Q(4)],'QUITADO','quitar sin esperados');
 // Un cheque sin consecutivo (sólo número) o sin número (sólo consecutivo) compara la parte vacía como texto vacío.
 eq(res(await M({cheque_ids:[Q(11)],escaneado:true,esperados:{[Q(11)]:{num_cheque:'',consecutivo:'0000500'}}}))[Q(11)],'MARCADO','sólo consecutivo');
 eq(res(await R({cheque_ids:[Q(11)],escaneado:false}))[Q(11)],'QUITADO','limpieza');
 // Folio con tabulador o espacio duro al final (dato anterior): con los folios tal como se listan, se marca y queda escaneado.
 await db.query(`update public.cheques set num_cheque='10000101'||chr(9),consecutivo='0000101'||chr(160) where id=$1`,[Q(8)]);
 {const f8=(await L({por_pagina:200})).filas.find(x=>x.id===Q(8));eq(f8.escaneo.estado,'POR_ESCANEAR','con tabulador: por escanear');
  eq(res(await R({cheque_ids:[Q(8)],escaneado:true,esperados:{[Q(8)]:{num_cheque:f8.num_cheque,consecutivo:f8.consecutivo}}}))[Q(8)],'MARCADO','con tabulador: se marca con los folios listados');
  eq((await L({por_pagina:200})).filas.find(x=>x.id===Q(8)).escaneo.estado,'ESCANEADO','con tabulador: queda escaneado');
  eq(res(await R({cheque_ids:[Q(8)],escaneado:false}))[Q(8)],'QUITADO','limpieza');}
 await db.query(`update public.cheques set num_cheque='10000101',consecutivo='0000101' where id=$1`,[Q(8)]);
 // El cheque se bloquea en exclusiva (dos marcas simultáneas no se duplican); el orden de ids evita interbloqueos.
 const def=(await db.query(`select pg_get_functiondef('public.control_cheque_escaneo(text,jsonb)'::regprocedure) d`)).rows[0].d;
 ok(/from public\.cheques c where c\.id=i for no key update;/.test(def)&&!/for share/.test(def),'bloqueo FOR NO KEY UPDATE del cheque');
 ok(/array_agg\(distinct x::uuid order by x::uuid\)/.test(def),'ids en orden');
 const antesB=(await bit()).length;
 await db.query('update public.t_ctx set escribe=false');
 await rechaza({cheque_ids:[Q(4)],escaneado:true},/cuenta es de consulta/,'cuenta de consulta');
 const lec=await L({por_pagina:200});ok(lec.filas.every(x=>x.escaneo.puede_marcar===false&&x.escaneo.puede_quitar===false),'consulta: sin marcar ni quitar');
 eq(lec.filas.find(x=>x.id===Q(1)).escaneo.estado,'ESCANEADO','consulta ve la marca');
 await db.query('update public.t_ctx set escribe=true,uid=null');
 await rechaza({cheque_ids:[Q(4)],escaneado:true},/sesión operativa/,'sin sesión');
 await db.query(`update public.t_ctx set uid='${YO}',vis='{${O2}}'`);
 eq(res(await M({cheque_ids:[Q(4)],escaneado:true}))[Q(4)],'NO_ENCONTRADO','centro no visible');
 await db.query(`update public.t_ctx set vis='{${O1},${O2}}'`);
 eq((await bit()).length,antesB,'los rechazos no escriben bitácora');
 // 4) Filtros: escaneado y rango de consecutivo (numérico, inclusivo), combinados con otros.
 await M({cheque_ids:[Q(6),Q(10),Q(9)],escaneado:true});
 eq(ids(await L({escaneado:'SI',por_pagina:200,orden:{columna:'consecutivo'}})),[9,6,1,10],'escaneados por consecutivo');
 eq(ids(await L({escaneado:'si',por_pagina:200,orden:{columna:'consecutivo'}})),[9,6,1,10],'minúsculas aceptadas');
 eq(ids(await L({escaneado:'NO',por_pagina:200,orden:{columna:'consecutivo'}})),[12,5,2,4,8,11],'por escanear por consecutivo (sin folios fuera)');
 eq(ids(await L({escaneado:'TAL VEZ',por_pagina:200})),ids(await L({por_pagina:200})),'valor desconocido no filtra');
 eq(ids(await L({consecutivo_desde:'99',consecutivo_hasta:'0000120',por_pagina:200,orden:{columna:'consecutivo'}})),[5,2,4,8],'rango 99 a 120 (ceros a la izquierda)');
 eq(ids(await L({consecutivo_desde:121,por_pagina:200,orden:{columna:'consecutivo'}})),[1,11,10],'desde 121 (número JSON)');
 eq(ids(await L({consecutivo_hasta:' 5 ',por_pagina:200,orden:{columna:'consecutivo'}})),[9,6],'hasta 5');
 eq(ids(await L({consecutivo_desde:'100',consecutivo_hasta:'500',escaneado:'NO',obra_ids:[O1],por_pagina:200,orden:{columna:'consecutivo',direccion:'desc'}})),[11,8,4],'rango + por escanear + centro, descendente');
 eq((await L({consecutivo_desde:'500',consecutivo_hasta:'100',por_pagina:200})).total,0,'rango invertido: vacío');
 for(const [k,v] of [['consecutivo_desde','12a'],['consecutivo_hasta','-5'],['consecutivo_desde','1.5'],['consecutivo_hasta','1'.repeat(19)]]){
  await assert.rejects(L({[k]:v}),/consecutivo (inicial|final) debe ser un número/,'rango no numérico '+k+'='+v);n++;}
 eq((await L({consecutivo_desde:'',consecutivo_hasta:null,por_pagina:200})).total,(await L({por_pagina:200})).total,'rango vacío no filtra');
 const cf=await L({escaneado:'NO',por_pagina:200});eq(cf.escaneo_conteos,{escaneados:0,por_escanear:6,revisar:0,sin_folios:0},'conteos con filtro');
 const call=await L({por_pagina:200});eq(call.escaneo_conteos,{escaneados:4,por_escanear:6,revisar:0,sin_folios:3},'conteos completos');
 eq(call.total,13,'total visible sin papelera');
 // 5) Orden.
 const OBRA={[O1]:'CENTRO NORTE FICTICIO',[O2]:'CENTRO ALTO FICTICIO'};
 const sem=s=>{const x=String(s).replace(/\D/g,'');return x?Number(x):null;};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const num=v=>/^[0-9]+$/.test(String(v).trim())?Number(String(v).trim()):null;
 const actual=async()=>Object.fromEntries((await db.query('select id,num_cheque,consecutivo,estatus,eliminado from public.cheques')).rows.map(r=>[r.id,r]));
 const escEstado=Object.fromEntries((await L({por_pagina:200,incluir_papelera:true})).filas.map(f=>[f.id,f.escaneo.estado]));
 const RANGO={PENDIENTE:1,EXPEDIDO:2,ENTREGADO:3,CANCELADO:4},RESC={REVISAR:0,POR_ESCANEAR:1,ESCANEADO:2,NO_APLICA:3};
 const A=await actual();
 const LLAVES={consecutivo:c=>{const q=A[Q(c[0])];return [num(q.consecutivo),q.consecutivo||null,num(q.num_cheque),q.num_cheque||null];},
  estado:c=>{const q=A[Q(c[0])];return [RANGO[q.estatus],num(q.consecutivo),q.consecutivo||null];},
  escaneo:c=>{const q=A[Q(c[0])];return [RESC[escEstado[Q(c[0])]],num(q.consecutivo),q.consecutivo||null];}};
 const visibles=C.filter(c=>c[1]!==O3);
 const esperado=(col,dir)=>[...visibles].sort((x,y)=>{
  const kx=LLAVES[col](x),ky=LLAVES[col](y);
  for(let i=0;i<kx.length;i++){const a=kx[i],b=ky[i];if(a==null&&b==null)continue;if(a==null)return 1;if(b==null)return -1;const r=cmp(a,b);if(r)return dir==='desc'?-r:r;}
  return cmp(OBRA[x[1]],OBRA[y[1]])||cmp(x[1],y[1])||(sem(x[6])??1e9)-(sem(y[6])??1e9)||x[3]-y[3]||cmp(W(x[2]),W(y[2]))||cmp(Q(x[0]),Q(y[0]));}).map(c=>c[0]);
 for(const col of Object.keys(LLAVES))for(const dir of ['asc','desc']){
  const r=await L({por_pagina:200,incluir_papelera:true,orden:{columna:col,direccion:dir}});
  eq(r.orden,{columna:col,direccion:dir},'eco del orden '+col+' '+dir);
  eq(ids(r),esperado(col,dir),'orden '+col+' '+dir);
  const pags=[];for(let p=0;p<4;p++)pags.push(...ids(await L({por_pagina:4,pagina:p,incluir_papelera:true,orden:{columna:col,direccion:dir}})));
  eq(pags,ids(r),'páginas estables '+col+' '+dir);
 }
 // Consecutivo = el orden anterior de «Estado físico» (folios restaurados como estaban).
 await db.query(`update public.cheques set num_cheque='10000120',consecutivo='0000120' where id=$1`,[Q(1)]);
 for(const dir of ['asc','desc'])eq(ids(await L({por_pagina:200,incluir_papelera:true,orden:{columna:'consecutivo',direccion:dir}})),ids(antesEstado[dir]),'consecutivo = orden anterior de estado '+dir);
 const est=await L({por_pagina:200,orden:{columna:'estado'}});
 eq(est.filas.map(x=>x.estatus),['PENDIENTE','PENDIENTE','PENDIENTE','PENDIENTE','EXPEDIDO','EXPEDIDO','EXPEDIDO','EXPEDIDO','EXPEDIDO','ENTREGADO','ENTREGADO','CANCELADO','CANCELADO'],'estado agrupa por estatus');
 eq(est.filas.slice(0,4).map(x=>x.consecutivo),['0000002','0000500','',''],'dentro del estatus, por consecutivo y sin folio al final');
 const escO=await L({por_pagina:200,orden:{columna:'escaneo'}});
 eq(escO.filas.map(x=>x.escaneo.estado),['REVISAR',...Array(6).fill('POR_ESCANEAR'),...Array(3).fill('ESCANEADO'),...Array(3).fill('NO_APLICA')],'escaneo: folio cambiado, por escanear, escaneados, sin folios');
 eq(escO.filas[0].id,Q(1),'el cheque con folio distinto al escaneado va primero');
 eq(escO.filas.slice(1,7).map(x=>x.consecutivo),['0000050','0000099','0000099','0000100','0000101','0000500'],'por escanear de menor a mayor consecutivo');
 eq(escO.orden,{columna:'escaneo',direccion:'asc'},'eco escaneo');
 // Columnas no válidas siguen sin fallar.
 eq((await L({por_pagina:200,orden:{columna:'recibo'}})).orden,null,'recibo no se ordena en el servidor');
 eq((await db.query('select count(*)::int n from public.cheques')).rows[0].n,C.length,'listar no modifica datos');
 const marcas=(await db.query('select count(*)::int n from platinum_internal.cheque_escaneos')).rows[0].n;
 await L({por_pagina:200,escaneado:'SI'});eq((await db.query('select count(*)::int n from platinum_internal.cheque_escaneos')).rows[0].n,marcas,'listar no escribe marcas');
 console.log(`PASS ${n} comprobaciones: marca de cheques escaneados (permisos, bitácora, idempotencia, folio cambiado), filtros y orden por consecutivo.`);
})().catch(e=>{console.error('FAIL',e);process.exit(1);});
