// M5 · Contexto de aguinaldo: misma salida (md5 por lote y por persona) y medición antes/después (PGlite local).
// aguinaldo_contexto_ciclo = copia EXACTA de producción (md5 de prosrc); dependencias copiadas de producción (privadas).
// Datos ficticios con los conteos de producción del 05/12/2026: razón social de 1,005 fichas; centro grande de 884 fichas
// (369 activas, 72 reingresos), 15.1k lecturas fiscales (50% con percepciones, 3.5% SAT 002), 50k historial, 262 faltas,
// 170 incidencias, casos IMSS, faltas históricas y 13 cierres con fotografía de ~93 KB.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const S=require('./soporte_rendimiento_pg.cjs');
const mig=S.migracion('aguinaldo_contexto'),rev=S.privado('reversiones/20261205140400_rendimiento_aguinaldo_contexto_reversion.sql');
S.requerir('aguinaldo contexto',[mig,rev,S.privado('aguinaldo_contexto_20261205/aguinaldo_contexto_ciclo.prosrc'),S.privado('aguinaldo_contexto_20261205/esquema_y_dependencias.sql')]);
const OB=['00000000-0000-4000-a000-000000000001','00000000-0000-4000-a000-000000000002','00000000-0000-4000-a000-000000000003','00000000-0000-4000-a000-000000000004','00000000-0000-4000-a000-000000000005','00000000-0000-4000-a000-000000000006','00000000-0000-4000-a000-000000000007','00000000-0000-4000-a000-000000000008'];
const ADMIN='00000000-0000-4000-b000-000000000001';
const PROD=fs.readFileSync(S.privado('aguinaldo_contexto_20261205/aguinaldo_contexto_ciclo.prosrc'),'utf8')+' ';
async function crear(){
 const db=new (S.PGlite())();
 await db.exec(fs.readFileSync(S.privado('aguinaldo_contexto_20261205/esquema_y_dependencias.sql'),'utf8'));
 await db.exec(`create function platinum_internal.aguinaldo_contexto_ciclo(ids uuid[],ej integer,corte date,pago date,hoy date) returns jsonb language plpgsql stable set search_path to '' as $fprod$${PROD}$fprod$`);
 const md5=(await db.query(`select md5(prosrc) m,length(prosrc) n from pg_proc where proname='aguinaldo_contexto_ciclo'`)).rows[0];
 if(md5.m!=='eb8f74f39eabe7b4ed32445b40eb586b'||md5.n!==19518)throw Error('La copia local no coincide con producción');
 await db.exec(`create function public.hh(t text) returns int language sql immutable as $$select ('x'||substr(md5(t),1,7))::bit(28)::int$$;
 create function public.uu(t text) returns uuid language sql immutable as $$select md5(t)::uuid$$;`);
 const obras=[[0,'G','PLATINUM','2026-03-30',884,369,'SEMANAL'],[1,'P2','PLATINUM','2026-03-30',52,22,'SEMANAL'],[2,'P3','PLATINUM','2026-01-01',48,6,'MIX'],[3,'P4','PLATINUM','2026-03-30',19,18,'SEMANAL'],
  [4,'P5','PLATINUM','2026-03-30',1,0,'SEMANAL'],[5,'P6','PLATINUM','2026-03-30',1,1,'SEMANAL'],[6,'J1','JIRE','2026-03-30',27,24,'SEMANAL'],[7,'J2','JIRE','2026-01-01',15,15,'QUINCENAL']];
 for(const [i,n,e,f] of obras)await db.query(`insert into public.obras(id,nombre,activa,orden,fecha_inicio,empresa_codigo) values($1,$2,true,$3,$4,$5)`,[OB[i],n,i,f,e]);
 for(const [i,,,,nf,na,per] of obras){
  await db.query(`insert into public.trabajadores(id,obra_id,no_trab,estatus,fecha_alta,fecha_baja,fecha_reingreso,curp,periodo_pago,sd,sdi,sal_semanal,eliminado,nombres,primer_apellido,segundo_apellido,direccion,observaciones,docs,contratista,puesto,rfc,nss,created_at)
   select uu('t'||$1::int||'-'||n),$2::uuid,n,case when n<=$4::int then 'ACTIVO' else 'BAJA' end,
    fa,case when n>$4::int then fa+30+hh('b'||n||$1::int)%200 when n%5=0 and $1::int=0 then fa+100 end,
    case when n<=$4::int and n%5=0 and $1::int=0 then fa+200 end,
    case when $1::int=2 then 'CURP2'||lpad((n%13)::text,13,'0') when $1::int=1 and n<=20 then 'CURP0'||lpad((360+n)::text,13,'0') else 'CURP'||$1::int||lpad(n::text,13,'0') end,
    case when $5::text='MIX' then (case when n%2=0 then 'QUINCENAL' else 'SEMANAL' end) else $5::text end,
    300+hh('sd'||n)%500,320+hh('sd'||n)%500,2100,(n>$4::int and n%50=0),repeat('N',18),repeat('A',12),repeat('B',12),repeat('D',120),repeat('O',300),jsonb_build_object('acta',true,'ine',true,'curp',true,'nota',repeat('x',120)),'CONTRATISTA '||(n%7),'PEON','RFC'||n,'NSS'||n,now()
   from generate_series(1,$3::int) n, lateral (select date '2025-01-06'+hh('a'||$1::int||'-'||n)%(case when n<=$4::int then 500 else 600 end) fa) z`,[i,OB[i],nf,na,per]);
 }
 // fichas activas con reingreso: fecha de reingreso no futura
 await db.exec(`update public.trabajadores set fecha_reingreso=null where fecha_reingreso>date '2026-11-30';`);
 // historial: ~53 por ficha en el centro grande, 20 en el resto
 await db.exec(`insert into public.historial(trabajador_id,trabajador_nombre,obra_id,usuario,accion,datos_antes,datos_despues,fecha)
  select t.id,'NOMBRE',t.obra_id,'usuario@x',case when k=1 then 'ALTA' when k=2 and t.estatus='BAJA' then 'BAJA' when k=3 and t.fecha_reingreso is not null then 'BAJA' else 'MODIFICACION' end,
   jsonb_build_object('pad',repeat(md5(t.id::text||k),10)),
   jsonb_build_object('fecha_baja',case when k=2 and t.estatus='BAJA' then t.fecha_baja when k=3 and t.fecha_reingreso is not null then t.fecha_reingreso-30 end,'pad',repeat(md5(k||t.id::text),10)),
   now()-make_interval(days=>k)
  from public.trabajadores t cross join lateral generate_series(1,case when t.obra_id='${OB[0]}'::uuid then 53 else 20 end) k;`);
 // lecturas fiscales + documentos: 36 semanales por persona activa del centro grande, 2 por baja; 5 por persona en otros centros
 await db.exec(`create temp table docsrc as
  select uu('d'||t.id||k) id,t.id trabajador_id,t.obra_id,date '2026-03-30'+(k-1)*7 desde,k,hh('p'||t.id||k) r
  from public.trabajadores t cross join lateral generate_series(1,case when t.obra_id='${OB[0]}'::uuid then (case when t.estatus='ACTIVO' then 36 else 2 end) else 5 end) k;
 insert into platinum_internal.lecturas_fiscales_documentos(documento_id,obra_id,trabajador_id,archivo,hash,uuid,neto,desde,hasta,tipo,concepto_estado,datos,verificado_en)
  select id,obra_id,trabajador_id,'recibos/'||id||'.pdf',md5('h'||id),upper(uu('u'||id)::text),1800+r%900,desde,desde+6,'ORDINARIA','SIMPLE',
   jsonb_strip_nulls(jsonb_build_object('fecha_pago',case when r%2=0 then (desde+11)::text end,'concepto',jsonb_build_object('percepciones',
    case when r%100<50 then null when r%100<54 then jsonb_build_array(jsonb_build_object('sat','001','gravado','2000.00','exento','0.00'),jsonb_build_object('sat','002','gravado',(r%3000)::text,'exento',case when r%7=0 then null else '1500.00' end))
    else jsonb_build_array(jsonb_build_object('sat','001','gravado','2000.00','exento','0.00')) end),'pad',repeat(md5(id::text),15))),
   now()-make_interval(days=>k)
  from docsrc;
 insert into public.documentos(id,trabajador_id,obra_id,categoria,semana,archivo,nombre_archivo,notas,anulado,created_at,hash,cfdi_uuid,cfdi_total,cfdi_fecha_pago,periodo_inicio,periodo_fin,nomina_neto)
  select id,trabajador_id,obra_id,'RECIBO_NOMINA',k::text,'recibos/'||id||'.pdf','recibo_'||k||'.pdf',repeat('n',80),r%200=0,now(),md5('h'||id),uu('u'||id)::text,1800,case when r%5<>0 then desde+11 end,desde,desde+6,1800
  from docsrc;
 insert into public.documentos(id,trabajador_id,obra_id,categoria,semana,archivo,hash,anulado,created_at)
  select uu('o'||t.id||k),t.id,t.obra_id,'ACUSE_IMSS','1','acuses/'||k,md5('ho'||t.id||k),false,now() from public.trabajadores t cross join generate_series(1,2) k where t.obra_id='${OB[0]}'::uuid;`);
 // descuentos: 262 faltas en el centro grande (+ créditos recurrentes)
 await db.exec(`insert into public.descuentos(id,trabajador_id,obra_id,tipo,motivo,monto,recurrente,semana,activo,ajustes_semana,recalculo_auto,created_at)
  select uu('f'||i),t.id,t.obra_id,case when i%5=0 then 'INCIDENCIA' else 'FALTA' end,case when i%3=0 then '1 FALTA · NETO NOI 1234.00' else 'falta' end,350,false,(1+hh('s'||i)%36)::text,true,
   case when i%10<3 then jsonb_build_object('_periodo_nomina',jsonb_build_object('desde',date '2026-03-30'+(hh('s'||i)%36)*7,'hasta',date '2026-03-30'+(hh('s'||i)%36)*7+6),'_calculo_incidencia',jsonb_build_object('faltas',1))
        when i%10<6 then jsonb_build_object('_calculo_incidencia',jsonb_build_object('faltas',1)) end,false,now()
  from generate_series(1,262) i join lateral (select id,obra_id from public.trabajadores where obra_id='${OB[0]}'::uuid and no_trab=1+hh('w'||i)%400) t on true;
 insert into public.descuentos(id,trabajador_id,obra_id,tipo,motivo,monto,recurrente,semana,activo,created_at)
  select uu('c'||i),t.id,t.obra_id,'INFONAVIT','credito',200,true,'1',true,now() from generate_series(1,190) i join lateral (select id,obra_id from public.trabajadores where no_trab=1+hh('c'||i)%300 order by id limit 1) t on true;
 insert into public.catalogo_incidencias values(1,'FALTA','AUSENTISMO',true,true,true,null,null),(2,'PERMISO','AUSENTISMO',false,false,false,null,null),(3,'INCAPACIDAD','INCAPACIDAD',false,false,false,null,null);
 insert into public.incidencias_empleados(id,obra_id,empleado_id,fecha_aplicacion,id_incidencia,clase,estado,version,desde_origen,hasta_origen)
  select distinct on(t.id,f) uu('i'||i),t.obra_id,t.id,f,1+i%3,'AUSENCIA','APLICADO',1,case when i%2=0 then f end,case when i%2=0 then f+6 end
  from generate_series(1,170) i join lateral (select id,obra_id from public.trabajadores where obra_id='${OB[0]}'::uuid and no_trab=1+hh('e'||i)%369) t on true,
   lateral (select date '2026-04-01'+hh('ef'||i)%240 f) z;
 insert into public.control_casos_imss(id,obra_id,trabajador_id,tipo_caso,ramo_certificado,calificacion_rt,estado,created_at)
  select uu('ci'||n),'${OB[0]}'::uuid,(select id from public.trabajadores where obra_id='${OB[0]}'::uuid and no_trab=n*5),'ENFERMEDAD','EG',null,'ABIERTO',now() from generate_series(1,4) n;
 insert into public.control_casos_imss_semanas(id,caso_id,anio,semana,dias_pagados_empresa,dias_sin_salario_patronal,estado,detalle_dias)
  select uu('cs'||n||s),uu('ci'||n),2026,10+s,0,case when s%3=0 then 2 else 0 end,'APLICADA',
   case when s%3=0 then '[]'::jsonb else (select jsonb_agg(jsonb_build_object('fecha',date '2026-03-30'+(9+s)*7+d,'pagador',case when d<3 then 'IMSS' else 'EMPRESA' end)) from generate_series(0,6) d) end
  from generate_series(1,4) n cross join generate_series(1,10) s where n*10+s<=48;
 insert into public.control_faltas_historicas(id,cadena_id,version,estado,empresa_codigo,obra_id,trabajador_id,ejercicio,rango_desde,fecha_corte,fechas,total_acreditado,naturaleza,created_at)
  select uu('fh'||n),uu('fc'||n),1,'VIGENTE','PLATINUM','${OB[0]}'::uuid,(select id from public.trabajadores where obra_id='${OB[0]}'::uuid and no_trab=6+n),2026,'2026-01-01','2026-06-30',array[date '2026-02-02'],1,'FALTA',now() from generate_series(1,3) n;
 insert into public.control_cierres_nomina(id,obra_id,semana,periodo,estado,snapshot)
  select uu('cc'||s),'${OB[0]}'::uuid,s,'SEMANAL','PAGADO',jsonb_build_object('desde',date '2026-03-30'+(s-1)*7,'hasta',date '2026-03-30'+(s-1)*7+6,
   'items',(select jsonb_agg(jsonb_build_object('t',g,'x',md5(s||'-'||g)||md5(g||'-'||s))) from generate_series(1,1300) g)) from generate_series(20,32) s;
 insert into public.control_cierres_nomina(id,obra_id,semana,periodo,estado,snapshot) select uu('cc2'||s),'${OB[1]}'::uuid,s,'SEMANAL','PAGADO',jsonb_build_object('desde',date '2026-03-30'+(s-1)*7,'hasta',date '2026-03-30'+(s-1)*7+6) from generate_series(20,23) s;
 insert into public.control_reversiones_baja(id,historial_id,obra_id,trabajador_id,estado,created_at,restaurar)
  select uu('rv'||h.id),h.id,h.obra_id,h.trabajador_id,'APLICADA',now(),'{"estatus":"ACTIVO"}' from public.historial h where h.accion='BAJA' order by h.id limit 4;
 insert into public.config values('fiscal','{"uma":113.14}',null,now()),('motores_nomina','{"semanal":{"factor_falta":1.1667}}',null,now()),('otro','{}',null,now());
 insert into platinum_internal.periodos_nomina(id,obra_id,empresa_codigo,ejercicio,periodicidad,numero_noi,clase,desde,hasta,fecha_pago,clave_operativa)
  select uu('pn'||q),'${OB[2]}'::uuid,'PLATINUM',2026,'QUINCENAL',12+q,'ORDINARIO',date '2026-07-01'+(q-1)*15,date '2026-07-01'+(q-1)*15+14,date '2026-07-01'+(q-1)*15+14,12+q from generate_series(1,12) q;
 insert into platinum_internal.periodos_compat_grupos(id,obra_id,empresa_codigo,ejercicio,periodicidad,desde,hasta,clave_principal)
  select uu('pg'||q),'${OB[2]}'::uuid,'PLATINUM',2026,'SEMANAL',date '2026-01-05'+(q-1)*7,date '2026-01-05'+(q-1)*7+6,q from generate_series(1,12) q
  union all select uu('pj'||q),'${OB[6]}'::uuid,'JIRE',2026,'SEMANAL',date '2026-03-30'+(q-1)*7,date '2026-03-30'+(q-1)*7+6,q from generate_series(1,11) q
  union all select uu('pk'||q),'${OB[7]}'::uuid,'JIRE',2026,'QUINCENAL',date '2026-01-01'+(q-1)*15,date '2026-01-01'+(q-1)*15+14,q from generate_series(1,7) q;
 insert into public.app_usuarios values('${ADMIN}'::uuid,true,'ADMIN',true,true,false,'{PLATINUM,JIRE}','{}');
 analyze;`);
 await db.query(`select set_config('request.jwt.claims',$1,false)`,[JSON.stringify({sub:ADMIN,role:'authenticated'})]);
 return db;
}
async function personas(db,n){return (await db.query(`select array_agg(id order by id) a from (select id from public.trabajadores where obra_id=$1 and estatus='ACTIVO' order by id limit $2) z`,[OB[0],n])).rows[0].a;}
const ARGS=['2026','2026-12-05','2026-12-18','2026-12-05'];
async function correr(db,ids){const a=performance.now();const r=(await db.query(`select platinum_internal.aguinaldo_contexto_ciclo($1::uuid[],$2::int,$3::date,$4::date,$5::date)::text j`,[ids,...ARGS])).rows[0].j;return {ms:performance.now()-a,j:r};}
function huellas(j){const o=JSON.parse(j);return {total:crypto.createHash('md5').update(j).digest('hex'),personas:o.personas.map(p=>p.trabajador_id+':'+crypto.createHash('md5').update(JSON.stringify(p)).digest('hex'))};}
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
(async()=>{
 const db=await crear();
 try{
  const todos=(await db.query(`select array_agg(id order by id) a from public.trabajadores where estatus='ACTIVO' and obra_id<>all($1::uuid[])`,[[OB[6],OB[7]]])).rows[0].a;
  const grandes=await personas(db,369);
  const lotes=[];for(let i=0;i<todos.length;i+=100)lotes.push(todos.slice(i,i+100));
  const mediana=async ids=>{const v=[];let j;for(let i=0;i<3;i++){const r=await correr(db,ids);v.push(r.ms);j=r.j;}v.sort((a,b)=>a-b);return {ms:Math.round(v[1]),j};};
  await correr(db,grandes.slice(0,4));
  const antes={},salAntes=[];for(const k of [1,12,48,100])antes[k]=await mediana(grandes.slice(0,k));
  for(const l of lotes)salAntes.push((await correr(db,l)).j);
  await db.exec(fs.readFileSync(mig,'utf8'));await db.exec(fs.readFileSync(mig,'utf8'));n++;
  ok((await db.query(`select position('fichas_emp' in prosrc)>0 a from pg_proc where proname='aguinaldo_contexto_ciclo'`)).rows[0].a,'Migración aplicada una vez');
  await correr(db,grandes.slice(0,4));
  const despues={};for(const k of [1,12,48,100])despues[k]=await mediana(grandes.slice(0,k));
  let personasIg=0,c={dup:0,pend:0,fuentes:0,exento:0,faltas:0,inc:0,hist:0,cal:0,bajas:0};
  for(let i=0;i<lotes.length;i++){const j=(await correr(db,lotes[i])).j,a=huellas(salAntes[i]),b=huellas(j);
   ok(a.total===b.total,`Lote ${i+1}: JSON idéntico (md5)`);personasIg+=b.personas.filter((x,k)=>x===a.personas[k]).length;
   for(const p of JSON.parse(j).personas){const f=p.fiscal_anual;if(p.identidad_duplicada)c.dup++;if(f.pendientes.length)c.pend++;if(f.pendientes.some(x=>x.fecha_baja))c.bajas++;
    if(f.fuentes.length)c.fuentes++;if(Number(f.exento_usado)>0)c.exento++;if(p.faltas_semana.length)c.faltas++;if(p.incapacidades.length)c.inc++;if(p.historicas.length)c.hist++;if(p.calendario.length)c.cal++;}}
  ok(personasIg===todos.length,`${personasIg}/${todos.length} personas con md5 idéntico`);
  ok(Object.values(c).every(v=>v>0),'La cobertura incluye todos los casos: '+JSON.stringify(c));
  for(const k of [1,12,48,100]){ok(huellas(antes[k].j).total===huellas(despues[k].j).total,`Lote de ${k}: idéntico`);console.log(`  lote ${k}: ${antes[k].ms} ms -> ${despues[k].ms} ms`);}
  ok(despues[100].ms<antes[100].ms*0.6,'Lote de 100 al menos 40% más rápido');
  await db.exec(fs.readFileSync(rev,'utf8'));
  ok((await db.query(`select md5(prosrc) m from pg_proc where proname='aguinaldo_contexto_ciclo'`)).rows[0].m==='eb8f74f39eabe7b4ed32445b40eb586b','Reversión restaura el texto de producción');
  console.log(`PASS ${n} comprobaciones: ${todos.length} personas en ${lotes.length} lotes con salida idéntica, cobertura ${JSON.stringify(c)}, idempotente y reversible.`);
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
