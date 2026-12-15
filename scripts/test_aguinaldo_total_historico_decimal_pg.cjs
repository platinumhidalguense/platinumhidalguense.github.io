// Aguinaldo: total histórico «TOTAL_AL_CORTE» con decimales (15/12/2026), en PostgreSQL local (PGlite) con la función
// privada del derecho tal como está en producción (mismo md5) y datos ficticios.
// control_faltas_historicas.total_acreditado es numeric(6,2): el contexto lo entrega como 5.00 y el ::int del derecho
// fallaba al validar el lote o la revisión de un trabajador de obra. Ahora se lee como numeric y el resultado
// (faltas_afectan, dias_computables) coincide con el núcleo del cliente (Number(h.total_acreditado)), que admite fracciones.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const ultima=suf=>fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith(suf)).sort().pop();
const dBase=ultima('_aguinaldo_integro_derecho_vigente.sql'),oficina=ultima('_aguinaldo_integro_oficina_dias_completos.sql'),mig=ultima('_aguinaldo_integro_total_historico_decimal.sql');
if(!dBase||!mig){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL del total histórico con decimales requiere las migraciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
const A=require('../frontend/modulos/72-aguinaldo-nucleo.js');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'72100000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA=u(1),OFI=u(2),W5=u(10),W25=u(11),WINT=u(12),WDIS=u(13),WF=u(20);
const BASE_PREVIA='6fa17381db787433fd05941c89988ad3',PROD='edb8ddd0442cb7f43d70a228cd0fbe02',NUEVO='4be71973d27069d6205559824e3a3215';
const crlf=s=>s.replace(/AS \$function\$\n([\s\S]*?)\nend\$function\$/,(m,b)=>'AS $function$\r\n'+b.split('\n').join('\r\n')+'\r\nend$function$');
(async()=>{
 const db=new PGlite();
 await db.exec(`create schema platinum_internal;
 create function platinum_internal.aguinaldo_eventos(t uuid) returns jsonb language sql stable as $$select '{"avisos":[],"tramos":[]}'::jsonb$$;
 create function platinum_internal.aguinaldo_naturaleza(n text,p jsonb) returns boolean language sql immutable as $$
  select case n when 'FALTA_INJUSTIFICADA' then false when 'MATERNIDAD' then true when 'RIESGO_TRABAJO' then true
   when 'ENFERMEDAD_GENERAL' then coalesce((p->>'ENFERMEDAD_GENERAL')::boolean,false) else null end$$;
 create table public.obras(id uuid primary key,tipo text);
 create table public.trabajadores(id uuid primary key,obra_id uuid);
 create table public.control_faltas_historicas(id text primary key,trabajador_id uuid,modo text,estado text,naturaleza text,rango_desde date,fecha_corte date,
  fechas date[] default '{}',total_acreditado numeric(6,2));
 insert into public.obras values('${OBRA}','OBRA'),('${OFI}','OFICINA');
 insert into public.trabajadores values('${W5}','${OBRA}'),('${W25}','${OBRA}'),('${WINT}','${OBRA}'),('${WDIS}','${OBRA}'),('${WF}','${OFI}');
 insert into public.control_faltas_historicas values('h5','${W5}','TOTAL_AL_CORTE','VIGENTE','FALTA_INJUSTIFICADA','2026-01-01','2026-10-31','{}',5);`);
 const md5=async()=>(await db.query("select md5(pg_get_functiondef('platinum_internal.aguinaldo_derecho'::regproc)) h")).rows[0].h;
 // Función base: la copia de referencia; si es la anterior a la regla de oficina, se le aplica esa migración.
 await db.exec(crlf(fs.readFileSync(path.join(dir,dBase),'utf8')));
 if(await md5()===BASE_PREVIA){
  if(!oficina){console.log('ALCANCE PÚBLICO: falta la migración privada de administrativos para reproducir el derecho de producción; no se cuenta como ejecutada.');process.exit(0);}
  await db.exec(fs.readFileSync(path.join(dir,oficina),'utf8'));
 }
 eq(await md5(),PROD,'el derecho base es el de producción (md5 del 15/12/2026)');

 const der=async(t,c)=>(await db.query(`select platinum_internal.aguinaldo_derecho($1,$2,'{"corte":"2026-12-31"}',2026) r`,[t,JSON.stringify(c)])).rows[0].r;
 // Contexto como lo arma el servidor (sin pasar por JS): to_jsonb(h.*) de la fila numeric(6,2), total_acreditado = 5.00.
 const SQL_HIST=`(select coalesce(jsonb_agg(to_jsonb(h.*)),'[]') from public.control_faltas_historicas h where h.trabajador_id=$1)`;
 const derTabla=async(t,c)=>(await db.query(`select platinum_internal.aguinaldo_derecho($1,$2::jsonb||jsonb_build_object('historicas',${SQL_HIST}),'{"corte":"2026-12-31"}',2026) r`,[t,JSON.stringify(c)])).rows[0].r;
 eq((await db.query(`select ${SQL_HIST}->0->>'total_acreditado' v`,[W5])).rows[0].v,'5.00','el servidor ve el total como 5.00');
 // El cliente recibe el mismo contexto por la API (JSON → número).
 const ctxTabla=async(t,c={})=>({contrato_version:'AG_CICLO_V1',ciclo:{inicio:'2026-01-01'},...c,
  historicas:(await db.query(`select ${SQL_HIST} j`,[t])).rows[0].j});
 const hist=(id,total,o={})=>({id,modo:'TOTAL_AL_CORTE',estado:'VIGENTE',naturaleza:'FALTA_INJUSTIFICADA',rango_desde:'2026-01-01',fecha_corte:'2026-10-31',total_acreditado:total,...o});
 const cal5={calendario:[{fecha:'2026-11-10',id_incidencia:2}]},c5=await ctxTabla(W5,cal5),x5={contrato_version:'AG_CICLO_V1',ciclo:{inicio:'2026-01-01'},...cal5};
 eq(c5.historicas[0].total_acreditado,5,'el contexto trae el total de la tabla numeric(6,2)');
 const c25={contrato_version:'AG_CICLO_V1',ciclo:{inicio:'2026-01-01'},calendario:[{fecha:'2026-03-03',id_incidencia:2}],historicas:[hist('h25','2.50')]};

 /* 1. Antes: el ::int rechaza «5.00» y «2.50» en un trabajador de obra. */
 await assert.rejects(derTabla(W5,x5),/invalid input syntax for type integer: "5.00"/);n++;
 await assert.rejects(der(W5,{...c5,historicas:[hist('h5','5.00')]}),/invalid input syntax for type integer: "5.00"/);n++;
 await assert.rejects(der(W25,c25),/invalid input syntax for type integer: "2.50"/);n++;

 /* 2. Migración: candado md5, fragmentos exactos y md5 resultante verificado. */
 const sql=fs.readFileSync(path.join(dir,mig),'utf8');
 await db.exec(sql);
 eq(await md5(),NUEVO,'el derecho queda con el md5 esperado');
 await assert.rejects(db.exec(sql),/cambió; revisa antes de reemplazar/);n++;
 const def=(await db.query("select pg_get_functiondef('platinum_internal.aguinaldo_derecho'::regproc) d")).rows[0].d;
 ok(def.includes('total numeric;dig numeric;computables numeric;')&&def.includes('faltas numeric:=0;digitales int:=0;hist numeric:=0;')&&
  def.includes("total:=(h->>'total_acreditado')::numeric;")&&!def.includes("'total_acreditado')::int")&&def.includes("o.tipo='OFICINA'")&&
  def.includes('#variable_conflict use_column')&&def.includes('\r\n computables:=greatest(0,vinculo-faltas);\r\n'),'sólo cambian los tipos y la lectura del total; el cuerpo CRLF se conserva');

 /* 3. Paridad con el núcleo del cliente y con la comparación exacta de los validadores. */
 const cliente=(c,tramos=[{desde:'2026-01-01',hasta:null}])=>A.calcularDerecho({ejercicio:2026,salario_base:500,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-15',tramos,
  ausencias:{digitales:(c.calendario||[]).map((a,i)=>({id:'cal'+i,fecha:a.fecha,naturaleza:'FALTA_INJUSTIFICADA'})),rangos:[],historicas:c.historicas}});
 // Misma expresión que aguinaldo_validar_ciclo / aguinaldo_validar_revision contra la línea del lote (fila.derecho del cliente).
 const difiere=async(d,js)=>(await db.query(`select (d->>'dias_computables')::numeric is distinct from(l->>'dias_computables')::numeric
  or(d->>'dias_vinculo')::numeric is distinct from(l#>>'{desglose,derecho,dias_vinculo}')::numeric
  or(d->>'faltas_afectan')::numeric is distinct from(l#>>'{desglose,derecho,faltas_afectan}')::numeric r from (select $1::jsonb d,$2::jsonb l) s`,
  [JSON.stringify(d),JSON.stringify({dias_computables:js.dias_computables,desglose:{derecho:js}})])).rows[0].r;
 const resumen=d=>[d.dias_vinculo,Number(d.faltas_afectan),Number(d.dias_computables),Number(d.faltas_historicas),d.faltas_digitales,d.pendientes,d.discrepancias];

 // 5.00 desde la tabla + una falta del calendario fuera del alcance del total.
 let d=await derTabla(W5,x5),js=cliente(c5);
 eq(resumen(d),[365,6,359,5,1,0,0],'obra con total 5.00 de la tabla: 5 históricas + 1 digital = 6 faltas, 359 computables');
 eq([js.faltas_afectan,js.dias_computables],[6,359],'el cliente calcula lo mismo');
 eq(await difiere(d,js),false,'el validador acepta la línea del cliente (total 5.00)');
 d=await der(W5,{...c5,historicas:[hist('h5','5.00')]});
 eq(resumen(d),[365,6,359,5,1,0,0],'«5.00» como texto da el mismo resultado');

 // 2.50 con una falta del calendario dentro de su alcance (consumida por el total).
 d=await der(W25,c25);js=cliente(c25);
 eq(resumen(d),[365,2.5,362.5,1.5,1,0,0],'obra con total 2.50: 2.5 faltas (1 digital + 1.5 de complemento), 362.5 computables');
 eq([js.faltas_afectan,js.dias_computables,js.faltas_historicas,js.faltas_digitales],[2.5,362.5,1.5,1],'el cliente admite la fracción igual');
 eq(await difiere(d,js),false,'el validador acepta la línea del cliente (total 2.50)');
 eq(await difiere(d,{...js,dias_computables:363,faltas_afectan:2}),true,'una línea redondeada a enteros sí se rechaza');
 const tramo=[{desde:'2026-06-16',hasta:null}],cAlta={...c25,ciclo:{inicio:'2026-06-16'},calendario:[],historicas:[hist('h25','2.50',{rango_desde:'2026-06-16'})]};
 d=await der(W25,cAlta);js=cliente(cAlta,tramo);
 eq([d.dias_vinculo,Number(d.faltas_afectan),Number(d.dias_computables)],[199,2.5,196.5],'alta en el año con total 2.50: proporcional');
 eq(await difiere(d,js),false,'el validador acepta la línea del cliente (alta en el año)');

 /* 4. Lo demás no cambia: total entero, discrepancias, pendientes, FECHAS y administrativos. */
 d=await der(WINT,{contrato_version:'AG_CICLO_V1',ciclo:{inicio:'2026-01-01'},historicas:[hist('hi',5)]});
 eq(resumen(d),[365,5,360,5,0,0,0],'total entero como número: igual que antes');
 const cDis={contrato_version:'AG_CICLO_V1',ciclo:{inicio:'2026-01-01'},historicas:[hist('hd','2.00')],
  calendario:[{fecha:'2026-03-03',id_incidencia:2},{fecha:'2026-03-04',id_incidencia:2},{fecha:'2026-03-05',id_incidencia:2}]};
 d=await der(WDIS,cDis);js=cliente(cDis);
 eq([Number(d.faltas_afectan),d.discrepancias,js.faltas_afectan,js.ausencias.discrepancias.length],[3,1,3,1],'más digitales que el total: discrepancia en ambos lados');
 d=await der(WDIS,{contrato_version:'AG_CICLO_V1',ciclo:{inicio:'2026-03-01'},historicas:[hist('hp','1.50')]});
 eq([d.pendientes,Number(d.faltas_afectan)],[1,0],'un total que no cubre el vínculo queda pendiente (sin desglose)');
 d=await der(WDIS,{contrato_version:'AG_CICLO_V1',ciclo:{inicio:'2026-01-01'},historicas:[{id:'hf',modo:'FECHAS',estado:'VIGENTE',naturaleza:'FALTA_INJUSTIFICADA',fechas:['2026-02-02','2026-02-03'],total_acreditado:null}]});
 eq([Number(d.faltas_afectan),Number(d.dias_computables)],[2,363],'modo FECHAS sin cambio');
 d=await der(WF,c25);
 eq(resumen(d),[365,0,365,0,0,0,0],'administrativo: días completos aunque el total tenga decimales');
 console.log(`PASS aguinaldo total histórico con decimales (PGlite): ${n} comprobaciones`);
})().catch(e=>{console.error(e);process.exit(1);});
