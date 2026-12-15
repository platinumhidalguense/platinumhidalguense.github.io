// Gestión de Cheques ordenada por columna (15/12/2026), en PostgreSQL local (PGlite) con control_cheques_listar tal
// como está en producción (mismo md5) y datos ficticios:
// 1) sin `orden` la respuesta es idéntica a la anterior (salvo la llave `orden` en null);
// 2) cada columna ordena ascendente y descendente en el servidor, con vacíos al final y desempate estable;
// 3) Estado físico ordena por consecutivo numérico (0000099 < 0000100) y luego por número de cheque;
// 4) la paginación con orden no repite ni salta cheques, y los filtros se combinan con el orden;
// 5) columnas o direcciones no válidas no fallan: conservan el orden predeterminado.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const ultima=suf=>fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith(suf)).sort().pop();
const mig=ultima('_cheques_listar_orden.sql'),base=path.join(root,'work/cheques_listar_base.sql');
if(!mig||!fs.existsSync(base)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL del orden de Gestión de Cheques requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'64000000-0000-4000-8000-'+String(i).padStart(12,'0');
const O1=u(1),O2=u(2),W=i=>u(100+i),Q=i=>u(1000+i),OB=i=>u(5000+i);
const PROD='7d166082e6423301eb7b55fae6e77f06';
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema platinum_internal;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select '${u(9)}'::uuid$$;
 create function public.norm_semana(p_semana text) returns integer language sql immutable as $f$select nullif(regexp_replace(coalesce(p_semana,''), '\\D', '', 'g'), '')::int$f$;
 create function public.app_registrado() returns boolean language sql stable as $$select true$$;
 create function public.app_es_vip() returns boolean language sql stable as $$select false$$;
 create function public.app_ve_obra(o uuid) returns boolean language sql stable as $$select true$$;
 create function public.control_es_admin_cierre() returns boolean language sql stable as $$select true$$;
 create table public.obras(id uuid primary key,nombre text,semana_base date,fecha_inicio date);
 create table public.cheques(id uuid primary key,obra_id uuid,trabajador_id uuid,no_trab integer,contratista text default '',nombre text,semana text default '',importe numeric,
  tipo_pago text default 'CHEQUE',num_cheque text default '',consecutivo text default '',estatus text default 'PENDIENTE',created_at timestamptz default now(),updated_at timestamptz default '2026-12-01',
  eliminado boolean default false,cierre_id uuid,origen_generacion text default 'MANUAL',reemplaza_cheque_id uuid,obligacion_id uuid);
 create table public.control_cierres_nomina(id uuid primary key,snapshot jsonb default '{}');
 create table public.control_obligaciones_pago(id uuid primary key,obra_id uuid,trabajador_id uuid,semana integer,tipo text,importe numeric,vigente boolean default true);
 create table public.control_pago_aplicaciones(id serial primary key,obligacion_id uuid,importe numeric,retirado_en timestamptz);
 create table public.pagos(id serial primary key,obra_id uuid,trabajador_id uuid,semana text,estado text,importe numeric);
 create function platinum_internal.cheque_periodo(o uuid,s integer) returns jsonb language sql stable as $$select jsonb_build_object('desde','2026-06-01','hasta','2026-06-07')$$;
 create function platinum_internal.cheque_permisos(q public.cheques) returns jsonb language sql stable as $$select jsonb_build_object('puede','{}'::jsonb)$$;`);
 await db.exec(fs.readFileSync(base,'utf8'));
 const md5=async()=>(await db.query("select md5(pg_get_functiondef('public.control_cheques_listar(jsonb)'::regprocedure)) h")).rows[0].h;
 eq(await md5(),PROD,'definición previa = producción');
 // Datos ficticios: dos centros, contratistas, semanas de dos ejercicios, consecutivos con ceros y sin folio.
 await db.query(`insert into public.obras values($1,'CENTRO NORTE FICTICIO','2026-03-30',null),($2,'CENTRO ALTO FICTICIO','2025-03-31',null)`,[O1,O2]);
 const C=[ // i, obra, trab, no, contratista, nombre, semana, importe, tipo, num, consec, estatus, origen
  [1,O1,1,7,'CONTRATISTA BETA','ZAPATA RUIZ MARIO','S10',1500.5,'CHEQUE','10000120','0000120','EXPEDIDO','LOTE_SABADO'],
  [2,O1,2,3,'CONTRATISTA ALFA','ÁLVAREZ SOTO ANA','S10',8000,'FINIQUITO','10000099','0000099','ENTREGADO','BAJA_FINIQUITO'],
  [3,O1,3,12,'','MÉNDEZ LUNA EVA','S12',700,'CHEQUE','','','PENDIENTE','MANUAL'],
  [4,O1,4,1,'CONTRATISTA ALFA','BRAVO PAZ LUIS','S9',1500.5,'CHEQUE','10000100','0000100','EXPEDIDO','OBLIGACION'],
  [5,O1,1,7,'CONTRATISTA BETA','ZAPATA RUIZ MARIO','S11',2400,'CHEQUE','99','0000099','CANCELADO','CIERRE_NOI'],
  [6,O2,5,40,'CONTRATISTA GAMA','NUÑEZ ORTA JUAN','S48',950,'FINIQUITO','10000005','0000005','ENTREGADO','NOI_FINIQUITO'],
  [7,O2,6,41,'CONTRATISTA GAMA','CRUZ DÍAZ ROSA','S2',300,'CHEQUE','','','PENDIENTE','SIN_CUENTA'],
  [8,O1,7,20,'CONTRATISTA ALFA','ORTIZ VEGA PEDRO','S10',1500.5,'FINIQUITO','10000101','0000101','EXPEDIDO',null],
  [9,O1,8,21,'CONTRATISTA BETA','ÁNGELES MORA IRMA','S13',12000,'CHEQUE','10000002','0000002','PENDIENTE','CREAR_MANUAL'],
  [10,O2,9,42,'CONTRATISTA GAMA','LARA PONCE TOMÁS','S50',50,'CHEQUE','10000777','0000777','EXPEDIDO','FINIQUITO'],
  [11,O1,10,22,'CONTRATISTA ALFA','DÍAZ RÍOS JOSÉ','',100,'CHEQUE','','0000500','PENDIENTE','MANUAL'],
  [12,O1,11,23,'CONTRATISTA BETA','ESPINO LARA NOÉ','S10',640,'CHEQUE','10000050','0000050','EXPEDIDO','LOTE_SABADO']];
 for(const [i,o,t,no,ct,nom,s,imp,tp,num,con,est,org] of C)
  await db.query(`insert into public.cheques(id,obra_id,trabajador_id,no_trab,contratista,nombre,semana,importe,tipo_pago,num_cheque,consecutivo,estatus,origen_generacion)
   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,[Q(i),o,W(t),no,ct,nom,s,imp,tp,num,con,est,org]);
 // Respaldo: obligaciones con aplicaciones y pagos exitosos para ordenar «Respaldo bancario».
 await db.query(`insert into public.control_obligaciones_pago(id,obra_id,trabajador_id,semana,tipo,importe) values($1,$2,$3,10,'NOMINA',1500.5),($4,$2,$5,10,'FINIQUITO',8000),($6,$2,$7,12,'NOMINA',700)`,[OB(1),O1,W(1),OB(2),W(2),OB(3),W(3)]);
 await db.query(`insert into public.control_pago_aplicaciones(obligacion_id,importe,retirado_en) values($1,1500.5,null),($2,3000,null),($2,500,now())`,[OB(1),OB(2)]);
 await db.query(`insert into public.pagos(obra_id,trabajador_id,semana,estado,importe) values($1,$2,'S10','EXITOSO',1500.5),($1,$3,'S10','EXITOSO',4000),($1,$3,'S10','exitoso',4000),($1,$4,'S12','RECHAZADO',700)`,[O1,W(1),W(2),W(3)]);
 const L=async d=>(await db.query('select public.control_cheques_listar($1::jsonb) r',[JSON.stringify(d)])).rows[0].r;
 const ids=r=>r.filas.map(f=>C.find(c=>Q(c[0])===f.id)[0]);
 // --- Antes: respuestas de referencia sin orden.
 const PEDIDOS=[{},{por_pagina:200},{por_pagina:5,pagina:1},{concepto:'FINIQUITO'},{obra_ids:[O1],estatus:['EXPEDIDO']},{q:'alvarez'},{sin_folio:true},{respaldo:'CON_PAGO'},{semana:10,por_pagina:2,pagina:1}];
 const antes=[];for(const d of PEDIDOS)antes.push(await L(d));
 const pre=await L({por_pagina:200});eq(pre.total,12,'12 cheques ficticios');
 // --- Migración (con su guarda md5, que coincide).
 await db.exec(fs.readFileSync(path.join(dir,mig),'utf8'));
 ok(await md5()!==PROD,'función reemplazada');
 await assert.rejects(db.exec(fs.readFileSync(path.join(dir,mig),'utf8')),/cambió; revisa/,'la guarda impide reaplicar sobre otra definición');n++;
 // 1) Sin orden: idéntica a la anterior.
 for(let i=0;i<PEDIDOS.length;i++){const r=await L(PEDIDOS[i]);eq(r.orden,null,'sin orden: orden null '+i);const {orden,...resto}=r;eq(resto,antes[i],'sin orden: misma respuesta que antes '+JSON.stringify(PEDIDOS[i]));}
 // 2) Cada columna en ambos sentidos contra el orden esperado (vacíos al final; desempate: centro, semana, número, id).
 const OBRA={[O1]:'CENTRO NORTE FICTICIO',[O2]:'CENTRO ALTO FICTICIO'};
 // Inicio del periodo como lo calcula el servidor (base del centro + semanas), sin cierre en estos datos.
 const BASE={[O1]:'2026-03-30',[O2]:'2025-03-31'};
 const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().trim()||null;
 const sem=s=>{const x=String(s).replace(/\D/g,'');return x?Number(x):null;};
 const ETQ={MANUAL:'CAPTURA MANUAL',OBLIGACION:'OBLIGACION DE PAGO',CREAR_MANUAL:'ALTA CONTROLADA',LOTE_SABADO:'LOTE DEL SABADO',BAJA_FINIQUITO:'BAJA CON FINIQUITO',NOI_FINIQUITO:'FINIQUITO NOI',CIERRE_NOI:'CIERRE NOI',SIN_CUENTA:'SIN CUENTA BANCARIA',FINIQUITO:'FINIQUITO'};
 const porFila=Object.fromEntries(pre.filas.map(f=>[f.id,f]));
 for(const c of C)porFila[Q(c[0])].periodo_desde=new Date(Date.parse(BASE[c[1]])+((sem(c[6])??1)-1)*7*864e5).toISOString().slice(0,10);
 const num=v=>/^[0-9]+$/.test(String(v).trim())?Number(String(v).trim()):null;
 const LLAVES={
  trabajador:c=>[norm(c[5]),c[3]],contratista:c=>[norm(c[4])],centro:c=>[norm(OBRA[c[1]])],
  semana:c=>[sem(c[6])==null?null:Date.parse(porFila[Q(c[0])].periodo_desde)],concepto:c=>[c[8]==='FINIQUITO'?'FINIQUITO':'NOMINA'],importe:c=>[c[7]],
  origen:c=>[ETQ[c[12]]||(c[12]?c[12]:'SIN ORIGEN')],
  respaldo:c=>{const f=porFila[Q(c[0])];return [f.respaldo.pagos_exitosos,Number(f.respaldo.aplicado)];},
  estado:c=>[num(c[10]),c[10]||null,num(c[9]),c[9]||null]};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const esperado=(col,dir)=>[...C].sort((x,y)=>{
  const kx=LLAVES[col](x),ky=LLAVES[col](y);
  for(let i=0;i<kx.length;i++){const a=kx[i],b=ky[i];if(a==null&&b==null)continue;if(a==null)return 1;if(b==null)return -1;const r=cmp(a,b);if(r)return dir==='desc'?-r:r;}
  return cmp(OBRA[x[1]],OBRA[y[1]])||cmp(x[1],y[1])||(sem(x[6])??1e9)-(sem(y[6])??1e9)||x[3]-y[3]||cmp(W(x[2]),W(y[2]))||cmp(Q(x[0]),Q(y[0]));}).map(c=>c[0]);
 for(const col of Object.keys(LLAVES))for(const dir of ['asc','desc']){
  const r=await L({por_pagina:200,orden:{columna:col,direccion:dir}});
  eq(r.orden,{columna:col,direccion:dir},'eco del orden '+col+' '+dir);
  eq(ids(r),esperado(col,dir),'orden '+col+' '+dir);
  // 4) Paginación de 5 en 5: las páginas juntas son la lista completa, sin repetidos.
  const pags=[];for(let p=0;p<3;p++)pags.push(...ids(await L({por_pagina:5,pagina:p,orden:{columna:col,direccion:dir}})));
  eq(pags,ids(r),'páginas estables '+col+' '+dir);eq(r.total,12,'el total no cambia '+col);eq(r.conteos,pre.conteos,'los conteos no cambian '+col);
 }
 // 3) Estado físico: consecutivo numérico y vacíos al final en ambos sentidos.
 const est=await L({por_pagina:200,orden:{columna:'estado',direccion:'asc'}}),cons=est.filas.map(f=>f.consecutivo);
 eq(cons,['0000002','0000005','0000050','0000099','0000099','0000100','0000101','0000120','0000500','0000777','',''],'consecutivo de menor a mayor, sin folio al final');
 eq(est.filas.slice(3,5).map(f=>f.num_cheque),['99','10000099'],'mismo consecutivo: número de cheque de menor a mayor');
 const estD=await L({por_pagina:200,orden:{columna:'estado',direccion:'desc'}});
 eq(estD.filas.map(f=>f.consecutivo),['0000777','0000500','0000120','0000101','0000100','0000099','0000099','0000050','0000005','0000002','',''],'descendente con sin folio al final');
 ok(ids(await L({por_pagina:200,orden:{columna:'trabajador'}}))[0]===2&&ids(await L({por_pagina:200,orden:{columna:'trabajador'}}))[1]===9,'acentos: ÁLVAREZ y ÁNGELES ordenan como A');
 eq(ids(await L({por_pagina:200,orden:{columna:'importe',direccion:'desc'}})).slice(0,2),[9,2],'importe mayor primero');
 eq((await L({por_pagina:200,orden:{columna:'importe'}})).filas.map(f=>Number(f.importe)).slice(0,3),[50,100,300],'importe menor primero');
 // Filtros + orden.
 const fin=await L({concepto:'FINIQUITO',orden:{columna:'importe',direccion:'desc'}});eq(fin.filas.map(f=>Number(f.importe)),[8000,1500.5,950],'filtro de concepto con orden por importe');
 const s10=await L({semana:10,obra_ids:[O1],orden:{columna:'estado'}});eq(s10.filas.map(f=>f.consecutivo),['0000050','0000099','0000101','0000120'],'semana 10 por consecutivo');
 // 5) Entradas no válidas: orden predeterminado, sin error.
 const def=ids(await L({por_pagina:200}));
 for(const o of [{columna:'nombre; drop table x'},{columna:''},{columna:null},'importe',[1,2],{direccion:'desc'},{columna:'RECIBO'}])
  {const r=await L({por_pagina:200,orden:o});eq(ids(r),def,'orden no válido conserva el predeterminado: '+JSON.stringify(o));eq(r.orden,null,'sin eco para orden no válido');}
 eq(ids(await L({por_pagina:200,orden:{columna:'IMPORTE',direccion:'DESC'}})),esperado('importe','desc'),'mayúsculas aceptadas');
 eq((await L({por_pagina:200,orden:{columna:'importe',direccion:'abajo'}})).orden,{columna:'importe',direccion:'asc'},'dirección desconocida = ascendente');
 eq((await db.query('select count(*)::int n from public.cheques')).rows[0].n,12,'listar no modifica datos');
 console.log(`PASS ${n} comprobaciones: orden por columna en el servidor, estable al paginar y sin cambios sin orden.`);
})().catch(e=>{console.error('FAIL',e);process.exit(1);});
