// 29/12/2026. Ajuste anual de ISR semanal en PostgreSQL local (PGlite): funciones privadas tal como están en producción, la migración nueva
// encima y personas ficticias. El navegador importa y prepara la nómina; el servidor calcula lo mismo, guarda, revisa la fotografía y quita.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),S=require('./soporte_isr_anual_semanal.cjs');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations'),base=path.join(root,'work/parametros_nomina_base.sql'),isr=path.join(root,'work/isr_automatico_base.sql');
const lista=r=>fs.existsSync(dir)?fs.readdirSync(dir).filter(n=>r.test(n)&&!/_ceav_2027\.sql$/.test(n)).sort():[],par=lista(/_parametros_nomina(?!_personas).*\.sql$/),mig=lista(/_isr_anual_semanal.*\.sql$/);
if(!par.length||!mig.length||!fs.existsSync(base)||!fs.existsSync(isr)){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL del ajuste anual de ISR semanal requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
const {J,O,id:W}=S,O2='0b000000-0000-0000-0000-000000000001',B=S.crear();let n=0;
const eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;},bad=async(p,rx,m)=>{await assert.rejects(p,rx,m);n++;},c2=x=>Math.round((x+1e-9)*100)/100;
(async()=>{
 const db=new PGlite(),q=async(s,a)=>(await db.query(s,a)).rows,pick=f=>{const s=fs.readFileSync(isr,'utf8'),i=s.indexOf('CREATE OR REPLACE FUNCTION '+f+'(');return s.slice(i,s.indexOf('$function$;',i)+11);};
 await db.exec(fs.readFileSync(base,'utf8'));
 const FALTAN=/select pg_temp\.pn_parche\('(?:public\.(?:control_aguinaldo|control_jornada|control_conciliacion_semanal|control_visor_pagos|infonavit_confirmar_cambios)|platinum_internal\.(?:aguinaldo_contexto_ciclo|banco_fuentes_filtro))\([\s\S]*?\$b\$\);\n/g;
 for(const m of par)await db.exec(fs.readFileSync(path.join(dir,m),'utf8').replace(FALTAN,'').replace(/do \$vista\$[\s\S]*?end\$vista\$;/,''));
 await db.exec(pick('platinum_internal.valor_fiscal_fila')+pick('public.valor_fiscal')+String.raw`
create or replace function platinum_internal.valor_fiscal_nombre(c text) returns text language sql immutable as $$select c$$;
create table if not exists public.config(clave text primary key,valor jsonb);insert into public.config values('motores_nomina','{"SEMANAL":{"dias":7,"motor":"SEMANAL_V1"},"QUINCENAL":{"por_obra":{"x":1}}}');
create table if not exists public.bitacora_prueba(obra uuid,accion text,id uuid,detalle jsonb);
create or replace function platinum_internal.auditar(p_obra uuid,p_accion text,p_id uuid,p_detalle jsonb) returns void language sql as $$insert into public.bitacora_prueba values(p_obra,p_accion,p_id,p_detalle)$$;
create or replace function platinum_internal.nombre_noi(v text) returns text language sql immutable set search_path to '' as $$select string_agg(x,' ' order by x) from regexp_split_to_table(regexp_replace(translate(upper(coalesce(v,'')),'ÁÉÍÓÚÜÑ','AEIOUUN'),'[^A-Z0-9 ]',' ','g'),'[[:space:]]+') x where x<>''$$;
select set_config('t.uid','aaaaaaaa-0000-0000-0000-000000000001',false);`);
 for(const v of B.FISC.base.filter(v=>/^ISR_(ANUAL|MENSUAL)$/.test(v.clave)&&!(v.hasta<'2026-01-01')))await db.query('insert into platinum_internal.valores_fiscales(clave,desde,hasta,valor,fuente,actor_email) values($1,$2,$3,$4,$5,$6)',[v.clave,v.desde,v.hasta,JSON.stringify(v.valor),'DOF','SISTEMA']);
 await db.query("insert into obras(id,nombre,empresa_codigo,fecha_inicio) values($1,'OBRA BANCOMER','JIRE','2026-07-27'),($2,'OTRO CENTRO','PLATINUM','2026-03-30')",[O,O2]);
 await db.query(`insert into platinum_internal.periodos_nomina(obra_id,empresa_codigo,ejercicio,periodicidad,numero_noi,desde,hasta,clave_operativa,procedencia) select $1,'JIRE',2026,'SEMANAL',31+k,date '2026-07-27'+(k-1)*7,date '2026-07-27'+(k-1)*7+6,k,'{"tipo":"DOC"}' from generate_series(1,23) k`,[O]);
 await db.exec(S.TABLAS_AGUINALDO);for(const m of mig)await db.exec(fs.readFileSync(path.join(dir,m),'utf8'));
 const ultima=async(o,a=2026)=>(await q('select platinum_internal.nomina_semanal_ultima($1,$2) u',[o,a]))[0].u;
 eq((await q("select valor from config where clave='motores_nomina'"))[0].valor,{SEMANAL:{dias:7,motor:'SEMANAL_V1',por_obra:{[O]:{dias_mes:30.4,desde:'2026-12-28'}}},QUINCENAL:{por_obra:{x:1}}},'sólo se agrega el mes de 30.4 días de ese centro');
 // Semana completa del 28 dic al 3 ene con pago el viernes 1 de enero: la última del año es la anterior.
 eq((await ultima(O)).desde,'2026-12-21','si la semana del 31 se paga en enero, la última es la anterior');eq((await ultima(O2)).hasta,'2026-12-27');
 await db.query(`update platinum_internal.periodos_nomina set hasta='2026-12-31',fecha_pago='2026-12-30',parametros='{"dias_pago":4,"dias_laborables":6,"subsidio":"NORMAL","prestamos":"COMPLETO","parte":"1"}' where obra_id=$1 and clave_operativa=23`,[O]);
 eq(await ultima(O),S.ULTIMA,'con la nómina de 4 días pagada el 30, ésa es la última');eq(await ultima(O,2030),null,'sin calendario no se inventa');

 /* ---------- Mismo cálculo en el servidor y en el navegador ---------- */
 let semilla=11;const azar=(a,b)=>{semilla=(semilla*1103515245+12345)%2147483648;return Math.round((a+(b-a)*semilla/2147483648)*100)/100;};
 for(let i=0;i<150;i++){const e={gravable_acumulado:azar(0,i%5?160000:3000000),impuesto_local:i%9?0:azar(0,50),subsidio_acumulado:azar(0,6400),isr_acumulado:azar(0,i%5?15000:900000),criterio_limite_inferior:i%3?'NOI_SUPERIOR_ANTERIOR':'TARIFA_SAT'},g=i%7?azar(0,6000):0;
  const a=B.isrACalcular(e,g,'2026-12-30'),b=(await q('select platinum_internal.isr_anual_semanal_calcular($1,$2,$3) r',[JSON.stringify(e),g,'2026-12-30']))[0].r;for(const k of ['base_anual','limite_inferior','cuota_fija','isr_anual','isr_periodo','saldo_favor'])ok(Math.abs(a[k]-b[k])<1e-6,`${k} ${a[k]} ${b[k]} ${JSON.stringify([e,g])}`);}

 /* ---------- El navegador importa ---------- */
 const A=B.FISC('2026-12-30',true).tarifa_anual,V=S.vencida(A),gente=[S.persona(1,376),S.persona(2,352.5),S.persona(3,410.74),S.persona(4,329),S.persona(5,376)];for(const w of gente){w.sal_semanal=B.nominaSemanal(w,{fecha:'2026-12-30'}).neto;
  await db.query("insert into trabajadores(id,obra_id,no_trab,nombres,primer_apellido,segundo_apellido,estatus,periodo_pago,fecha_alta,sd,sdi,sal_semanal) values($1,$2,$3,$4,$5,$6,'ACTIVO','SEMANAL','2026-02-02',$7,$8,$9)",[w.id,O,w.no_trab,w.nombres,w.primer_apellido,w.segundo_apellido,w.sd,w.sdi,w.sal_semanal]);}
 const rpc=async(a,j)=>(await q('select public.control_isr_anual_semanal($1,$2) d',[a,JSON.stringify(j)]))[0].d;B.sb={rpc:async(f,p)=>{try{return {data:await rpc(p.p_accion,p.p_datos),error:null};}catch(e){return {data:null,error:e};}}};
 const ACUM={1:[139800.35,5867.4819,4900.12],2:[126340.2,5867.4819,3500.4],3:[152700,2100,9800.55],4:[118000.75,5867.48,3000]},datos=(w,T)=>{const [total,subsidio,retenido]=ACUM[w.no_trab];return [w.no_trab,B.fullName(w),w.sd,total,subsidio,retenido,S.noi(T,{total,subsidio,retenido})];};
 const modelo=()=>{B.WORKERS=gente;return B.proyModelo(gente,[],'S23',[]);},proponer=async T=>B.isrAProponer(B.isrALeerLibro(S.libro(gente.slice(0,4).map(w=>datos(w,T)))),await rpc('LEER',{obra_id:O,ejercicio:2026}),modelo());
 const envio=(p,x={})=>({obra_id:O,ejercicio:2026,desde:p.ultima.desde,hasta:p.ultima.hasta,archivo_nombre:'DESGLOSE.xls',archivo_sha256:'b'.repeat(64),filas:p.filas.map(f=>f.entrada),confirmado:true,...(p.tabla?{tarifa_oficial:true}:{}),...x});
 const vieja=await proponer(V),p=await proponer(A);eq([vieja.filas.length,vieja.tabla,p.filas.length,p.tabla],[4,true,4,false]);
 await bad(rpc('GUARDAR',{...envio(p),confirmado:false}),/Confirma/);await bad(rpc('GUARDAR',envio(p,{desde:'2026-12-21',hasta:'2026-12-27'})),/última nómina del año de este centro: del 28\/12\/2026 al 31\/12\/2026/);
 await bad(rpc('GUARDAR',envio(vieja,{tarifa_oficial:false})),/otra tarifa anual: confirma/);await bad(rpc('GUARDAR',envio(p,{archivo_sha256:'x'})),/incompleto/);
 const con=(k,x)=>{const y=J(envio(p));Object.assign(y.filas[k],x);return y;};
 for(const [x,rx] of [[{sd:999},/salario diario distinto/],[{no_trab:9},/distinto de la ficha/],[{nombre:'OTRA'},/distinto de la ficha/],[{trabajador_id:W(77)},/distinto de la ficha/],[{isr_noi_raw:500},/no coincide con NOI/],[{isr_acumulado:null},/incompleto/],[{gravable_acumulado:1},/no corresponde a su salario/],
  [{isr_noi_raw:500,tabla_noi:{limite:1,cuota:1,tasa:.1}},/no coincide con NOI/]])await bad(rpc('GUARDAR',con(0,x)),rx,JSON.stringify(x));
 {const y=J(envio(p));y.filas.push(y.filas[0]);await bad(rpc('GUARDAR',y),/repetidos/);}
 // La tarifa oficial no puede presentarse como «otra tarifa» para colar un importe distinto.
 {const f=p.filas[0].entrada,t=A.filter(r=>f.gravable_total>=r[0]).at(-1);await bad(rpc('GUARDAR',{...con(0,{isr_noi_raw:f.isr_noi_raw+7,isr_acumulado:f.isr_acumulado,tabla_noi:{limite:t[0]-.01,cuota:t[2],tasa:t[3]/100}}),tarifa_oficial:true}),/no coincide con NOI/);}
 eq((await q('select count(*)::int c from platinum_internal.isr_anual_semanal'))[0].c,0,'nada quedó a medias');
 // Permisos.
 await db.exec("set t.lectura='si'");await bad(rpc('GUARDAR',envio(p)),/Sin permiso/);ok((await rpc('LEER',{obra_id:O,ejercicio:2026})).ultima);await db.exec("set t.lectura=''");await db.query("select set_config('t.oculta',$1,false)",[O]);await bad(rpc('LEER',{obra_id:O,ejercicio:2026}),/Sin permiso/);await db.exec("set t.oculta=''");
 await bad(rpc('BORRAR',{obra_id:O}),/no reconocida/);
 // Primero con la tabla vencida de NOI y después con el archivo corregido: el importe es el mismo y queda la revisión.
 eq(await rpc('GUARDAR',envio(vieja)),{guardados:4});let L=await rpc('LEER',{obra_id:O,ejercicio:2026});ok(L.filas.length===4&&L.filas.every(x=>x.vigente&&x.revision===1)&&L.filas[0].entradas.tabla_noi);const m1=await B.isrAplicarAjustes(modelo());
 eq(await rpc('GUARDAR',envio(p)),{guardados:4});L=await rpc('LEER',{obra_id:O,ejercicio:2026});ok(L.filas.every(x=>x.revision===2&&!x.entradas.tabla_noi));const m2=await B.isrAplicarAjustes(modelo());eq(m1.filas.map(f=>f.neto),m2.filas.map(f=>f.neto),'la tabla de NOI no cambia lo que se paga');
 eq((await q("select count(*)::int c,count(*) filter(where detalle->'antes'<>'null')::int v from bitacora_prueba where accion='ISR_ANUAL_SEMANAL'"))[0],{c:8,v:4},'auditoría con el valor anterior');

 /* ---------- Fotografía ---------- */
 const foto=m=>({desde:'2026-12-28',hasta:'2026-12-31',...B.proyResumenFotografia(m.filas),modelo:{filas:m.filas.map(f=>({...f,w:{id:f.w.id,no_trab:f.w.no_trab}}))}});
 const cierre=async(s,k='c0000000-0000-0000-0000-000000000001')=>{await db.query("insert into control_cierres_nomina(id,obra_id,semana,periodo,estado,formula_version,snapshot,snapshot_sha256,creado_por) values($1,$2,23,'SEMANAL','BORRADOR','v',$3,'x',auth.uid())",[k,O,JSON.stringify(s)]);};
 const mal=async(f,rx,m)=>{const s=J(foto(m2));f(s);await bad(cierre(s),rx,m);};
 await mal(s=>{delete s.modelo.filas[0].isr_anual;},/Falta el ajuste anual.*#1/,'navegador sin actualizar');await mal(s=>{s.modelo.filas[0].isr_anual.revision=1;},/Falta el ajuste anual/,'revisión anterior');await mal(s=>{s.modelo.filas[0].isr_anual.isr_periodo+=1;},/no corresponde/);
 await mal(s=>{s.items[0].sueldo_nomina+=1;},/no corresponde/);await mal(s=>{s.modelo.filas[0].sueldo+=1;s.items[0].sueldo_nomina+=1;},/no corresponde/);await mal(s=>{s.modelo.filas[4].isr_anual=s.modelo.filas[0].isr_anual;},/#5 ya no está guardado/);await mal(s=>{s.modelo.filas[0].isr_anual={...s.modelo.filas[0].isr_anual,sin_pago:true};},/no corresponde/);
 await mal(s=>{s.modelo.filas=[];},/Falta el ajuste anual/,'renglones pagados sin su cálculo');await mal(s=>{delete s.modelo.filas[0].isr_anual.gravable_actual;},/Acumulados|no corresponde/);
 const s0=foto(m2);await cierre(s0);await db.query("insert into control_flujo_cierres(cierre_id,obra_id,sucio) values('c0000000-0000-0000-0000-000000000001',$1,false)",[O]);ok(true,'la fotografía correcta se guarda');
 // Otra semana y otro centro no se tocan.
 {const s=J(foto(modelo()));s.desde='2026-12-21';s.hasta='2026-12-27';await db.query("insert into control_cierres_nomina(id,obra_id,semana,periodo,estado,formula_version,snapshot,snapshot_sha256,creado_por) values('c0000000-0000-0000-0000-000000000002',$1,22,'SEMANAL','BORRADOR','v',$2,'x',auth.uid())",[O,JSON.stringify(s)]);ok(true);}
 // Cambiar el ajuste deja por preparar la fotografía abierta; autorizarla con un ajuste viejo no se puede.
 eq(await rpc('QUITAR',{obra_id:O,ejercicio:2026,trabajador_id:W(2),confirmado:true}),{quitado:true});ok((await q('select sucio from control_flujo_cierres'))[0].sucio,'por preparar otra vez');await bad(db.query("update control_cierres_nomina set estado='AUTORIZADO' where semana=23"),/#2 ya no está guardado/);
 await bad(rpc('QUITAR',{obra_id:O,ejercicio:2026,trabajador_id:W(2),confirmado:true}),/no tiene ajuste/);await bad(rpc('QUITAR',{obra_id:O,ejercicio:2026,trabajador_id:W(1)}),/Confirma/);
 const m3=await B.isrAplicarAjustes(modelo());eq(m3.filas.filter(f=>f.isr_anual).length,3);await db.query('update control_cierres_nomina set snapshot=$1 where semana=23',[JSON.stringify(foto(m3))]);await db.exec("update control_cierres_nomina set estado='AUTORIZADO' where semana=23");
 for(const a of ['GUARDAR','QUITAR'])await bad(rpc(a,{...envio(p),trabajador_id:W(1)}),/Periodo autorizado/);
 // Otra fecha de pago dentro del mismo año no invalida lo importado: la nómina y la tarifa son las mismas.
 const pago=f=>db.query('update platinum_internal.periodos_nomina set fecha_pago=$2 where obra_id=$1 and clave_operativa=23',[O,f]);await pago('2026-12-31');ok((await rpc('LEER',{obra_id:O,ejercicio:2026})).filas.every(x=>x.vigente));await pago('2026-12-30');
 // El respaldo de una nómina autorizada no se sustituye desde otro centro ni al cambiar los días; si está abierta, queda por preparar y con auditoría.
 const e3=p.filas.find(f=>f.entrada.no_trab===3).entrada,otro={...envio(p),obra_id:O2,desde:'2026-12-21',hasta:'2026-12-27',filas:[e3]};await db.query('update trabajadores set obra_id=$1 where no_trab=3',[O2]);await db.query("select set_config('t.oculta',$1,false)",[O]);
 await bad(rpc('GUARDAR',otro),/#3 ya está en una nómina autorizada \(del 28\/12\/2026 al 31\/12\/2026\)/,'otro centro');await db.exec("set t.oculta=''");eq((await q('select count(*)::int c from platinum_internal.isr_anual_semanal where obra_id=$1',[O]))[0].c,3);
 await pago('2027-01-02');await bad(rpc('QUITAR',{obra_id:O,ejercicio:2026,trabajador_id:W(1),confirmado:true}),/#1 ya está en una nómina autorizada/,'mismo centro, otros días');await pago('2026-12-30');
 await db.exec("update control_cierres_nomina set estado='BORRADOR' where semana=23;update control_flujo_cierres set sucio=false");eq(await rpc('GUARDAR',otro),{guardados:1});ok((await q('select sucio from control_flujo_cierres'))[0].sucio);
 eq((await q("select obra,accion from bitacora_prueba where id=$1 and accion='ISR_ANUAL_SEMANAL_QUITADO'",[W(3)])),[{obra:O,accion:'ISR_ANUAL_SEMANAL_QUITADO'}]);eq([(await rpc('LEER',{obra_id:O,ejercicio:2026})).filas.length,(await rpc('LEER',{obra_id:O2,ejercicio:2026})).filas.length],[2,1]);
 await db.exec("update control_cierres_nomina set estado='CANCELADO' where semana=23");ok(true,'cancelar siempre se puede');
 // Si cambian los días de la nómina, lo importado deja de estar vigente.
 await pago('2027-01-02');L=await rpc('LEER',{obra_id:O,ejercicio:2026});eq([L.ultima.desde,L.filas.every(x=>!x.vigente)],['2026-12-21',true]);eq(await rpc('QUITAR',{obra_id:O,ejercicio:2026,trabajador_id:W(1),confirmado:true}),{quitado:true});
 // Acceso directo.
 eq((await q("select has_function_privilege('anon','public.control_isr_anual_semanal(text,jsonb)','execute') a,has_function_privilege('authenticated','public.control_isr_anual_semanal(text,jsonb)','execute') b,has_table_privilege('authenticated','platinum_internal.isr_anual_semanal','select') c,has_function_privilege('authenticated','platinum_internal.isr_anual_semanal_calcular(jsonb,numeric,date)','execute') d"))[0],{a:false,b:true,c:false,d:false});
 console.log(`PASS ajuste anual de ISR semanal en PostgreSQL: ${n} comprobaciones`);
})().catch(e=>{console.error(e.message,e.where||'',e.stack?.split('\n').find(l=>/test_isr_anual/.test(l))||'');process.exit(1);});
