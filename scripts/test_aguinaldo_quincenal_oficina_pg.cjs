// Aguinaldo de quincenales y administrativos (15/12/2026), en PostgreSQL local (PGlite) con las funciones privadas tal
// como están en producción (mismo md5) y datos ficticios:
// 1) la fuente SUELDO_INTERNO de un quincenal divide la quincena entre 15; la semanal sigue entre 7; una fuente confirmada
//    a mano conserva su divisor;
// 2) sueldo real menor que el neto IMSS: fuente determinada con diferencial 0 (el íntegro usa el SD IMSS), no bloqueada;
// 3) centro administrativo (tipo OFICINA): el derecho del servidor no cuenta faltas ni ausencias; en una obra sí.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const ultima=suf=>fs.existsSync(dir)&&fs.readdirSync(dir).filter(n=>n.endsWith(suf)).sort().pop();
const fBase=ultima('_aguinaldo_integro_sueldo_real.sql'),dBase=ultima('_aguinaldo_integro_derecho_vigente.sql'),mig=ultima('_aguinaldo_integro_quincenal_oficina.sql'),mig2=ultima('_aguinaldo_integro_oficina_dias_completos.sql');
if(!fBase||!dBase||!mig||!mig2){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de quincenales y administrativos requiere las migraciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
const A=require('../frontend/modulos/72-aguinaldo-nucleo.js'),r=A.util.r2;
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'72000000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA=u(1),OFI=u(2),Q=u(10),S=u(11),B=u(12),SIN=u(13),TARDE=u(14),CONF=u(15),WO=u(20),WF=u(21);
const PROD_DERECHO='edb8ddd0442cb7f43d70a228cd0fbe02';
const ISR_M=[[0.01,844.59,0,1.92],[844.60,7168.51,16.22,6.40],[7168.52,12598.02,420.95,10.88],[12598.03,14644.64,1011.68,16.00],[14644.65,17533.64,1339.14,17.92],[17533.65,35362.83,1856.84,21.36],[35362.84,55736.68,5665.16,23.52],[55736.69,106410.50,10457.09,30.00],[106410.51,141880.66,25659.23,32.00],[141880.67,425641.99,37009.69,34.00],[425642.00,1e12,133488.54,35.00]];
const sinGuardas=s=>s.replace(/do \$g\$[\s\S]*?end \$g\$;/g,'');
const crlf=s=>s.replace(/AS \$function\$\n([\s\S]*?)\nend\$function\$/,(m,b)=>'AS $function$\r\n'+b.split('\n').join('\r\n')+'\r\nend$function$');
(async()=>{
 const db=new PGlite();
 await db.exec(`create schema platinum_internal;
 create function public.app_es_vip() returns boolean language sql stable as $$select true$$;
 create function public.app_ve_obra(o uuid) returns boolean language sql stable as $$select true$$;
 create function platinum_internal.huella(j jsonb) returns text language sql immutable as $$select md5(j::text)$$;
 create function platinum_internal.aguinaldo_eventos(t uuid) returns jsonb language sql stable as $$select '{"avisos":[],"tramos":[]}'::jsonb$$;
 create function platinum_internal.aguinaldo_naturaleza(n text,p jsonb) returns boolean language sql immutable as $$
  select case n when 'FALTA_INJUSTIFICADA' then false when 'MATERNIDAD' then true when 'RIESGO_TRABAJO' then true
   when 'ENFERMEDAD_GENERAL' then coalesce((p->>'ENFERMEDAD_GENERAL')::boolean,false) else null end$$;
 create table public.obras(id uuid primary key,tipo text);
 create table public.trabajadores(id uuid primary key,obra_id uuid,periodo_pago text,registro_patronal text,estatus text default 'ACTIVO');
 create table public.sueldos_internos(trabajador_id uuid primary key,sueldo_real numeric,sueldo_imss numeric,updated_at timestamptz);
 create table public.control_aguinaldo_fuentes_diferencial(id uuid primary key,trabajador_id uuid,ejercicio integer,revision integer,fuente text,fuente_id uuid,fuente_huella text,
  monto numeric,divisor numeric,periodicidad text,vigente_desde date,vigente_hasta date,criterio text,actor_id uuid,operacion_id uuid);
 create table public.diferenciales(id uuid primary key,trabajador_id uuid,monto numeric,activo boolean);
 create table public.config(clave text primary key,valor jsonb);`);
 // Funciones base idénticas a producción (los candados md5 de la migración lo exigen).
 await db.exec(sinGuardas(fs.readFileSync(path.join(dir,fBase),'utf8')));
 await db.exec(crlf(fs.readFileSync(path.join(dir,dBase),'utf8')));
 const md5=async f=>(await db.query(`select md5(pg_get_functiondef('${f}'::regproc)) h`)).rows[0].h;
 eq([await md5('platinum_internal.aguinaldo_fuente_diferencial'),await md5('platinum_internal.aguinaldo_derecho')],['1fa9f91bccac81ddaf9f6c1e2bcf29a8','6fa17381db787433fd05941c89988ad3'],'las funciones base son las de producción');
 await db.exec(`insert into public.obras values('${OBRA}','OBRA'),('${OFI}','OFICINA');
 insert into public.trabajadores(id,obra_id,periodo_pago,registro_patronal) values('${Q}','${OFI}','QUINCENAL','R1'),('${S}','${OBRA}','SEMANAL',null),('${B}','${OFI}','QUINCENAL','R2'),
  ('${SIN}','${OFI}','QUINCENAL',null),('${TARDE}','${OFI}','QUINCENAL',null),('${CONF}','${OFI}','QUINCENAL',null),('${WO}','${OBRA}','SEMANAL',null),('${WF}','${OFI}','QUINCENAL',null);
 insert into public.sueldos_internos values('${Q}',9000,7000,'2026-10-22 12:00-06'),('${S}',4000,3500,'2026-10-22 12:00-06'),('${B}',6000,6100,'2026-10-22 12:00-06'),
  ('${TARDE}',9000,7000,'2026-12-20 12:00-06'),('${CONF}',9000,7000,'2026-10-22 12:00-06');`);
 // Antes de la migración: quincenal sin unidad configurada y real < neto IMSS quedan no determinados.
 const fuente=async(t,corte='2026-12-31')=>(await db.query('select platinum_internal.aguinaldo_fuente_diferencial($1,2026,$2) r',[t,corte])).rows[0].r;
 eq([(await fuente(Q)).estado,(await fuente(B)).estado],['NO_DETERMINADO','NO_DETERMINADO'],'antes: sin divisor quincenal configurado y real < IMSS no se determinaban');
 await db.exec("insert into public.config values('motores_nomina','{\"QUINCENAL\":{\"por_registro\":{\"R1\":{\"dias_fiscales\":15.21}}}}')");
 eq((await fuente(Q)).divisor,15.21,'antes: divisor de días fiscales de NOI');

 const sql=fs.readFileSync(path.join(dir,mig),'utf8'),sql2=fs.readFileSync(path.join(dir,mig2),'utf8');
 await db.exec(sql);await db.exec(sql2);
 eq([await md5('platinum_internal.aguinaldo_fuente_diferencial'),await md5('platinum_internal.aguinaldo_derecho')],['3fc06ec14d7205335f7babf0b734ab48',PROD_DERECHO],'mismas funciones que producción después de las migraciones');
 // Idempotencia protegida: otra aplicación falla por los candados (las funciones ya cambiaron).
 await assert.rejects(db.exec(sql),/cambió; revisa antes de reemplazar/);await assert.rejects(db.exec(sql2),/cambió; revisa antes de reemplazar/);n++;

 /* 1. Divisor: quincena ÷ 15, semana ÷ 7; no depende de la configuración del motor. */
 let x=await fuente(Q);
 eq([x.estado,Number(x.divisor),Number(x.monto),Number(x.sueldo_real),x.real_menor_imss,x.periodicidad],['DETERMINADO',15,2000,9000,false,'QUINCENAL'],'quincenal: sueldo de la quincena ÷ 15');
 x=await fuente(S);eq([x.estado,Number(x.divisor),Number(x.monto)],['DETERMINADO',7,500],'semanal: ÷ 7 sin cambio');
 await db.exec("delete from public.config");
 eq(Number((await fuente(Q)).divisor),15,'sin perfil quincenal configurado ya no queda no determinado');
 /* 2. Sueldo real menor que el neto IMSS: determinado, diferencial 0, conserva el sueldo real. */
 x=await fuente(B);
 eq([x.estado,Number(x.monto),Number(x.sueldo_real),Number(x.sueldo_imss),x.real_menor_imss,Number(x.divisor)],['DETERMINADO',0,6000,6100,true,15],'real < neto IMSS: determinado con diferencial 0');
 /* 3. Lo demás sigue igual: sin control interno, control posterior al corte, fuente confirmada a mano. */
 eq([(await fuente(SIN)).estado,(await fuente(SIN)).motivo],['NO_DETERMINADO','Diferencial no determinado: falta control salarial interno completo'],'sin control interno: no determinado');
 eq((await fuente(TARDE,'2026-12-15')).motivo,'El control interno es posterior al corte; confirma una fuente histórica','control posterior al corte: no determinado');
 const hu=(await db.query(`select platinum_internal.huella(to_jsonb(s)) h from public.sueldos_internos s where trabajador_id='${CONF}'`)).rows[0].h;
 await db.exec(`insert into public.control_aguinaldo_fuentes_diferencial values('${u(90)}','${CONF}',2026,1,'SUELDO_INTERNO','${CONF}','${hu}',2000,15.2083,'QUINCENAL','2026-01-01','2026-12-31','CONFIRMADO',null,null)`);
 x=await fuente(CONF);eq([x.estado,Number(x.divisor),Number(x.sueldo_real)],['DETERMINADO',15.2083,9000],'una fuente confirmada a mano conserva su divisor');

 /* 4. El núcleo del cliente con la fuente del servidor: base = máx(SD, quincena ÷ 15); SD mayor → aguinaldo IMSS íntegro. */
 const e=(sd,o={})=>({ejercicio:2026,salario_base:sd,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-15',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},
  fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-15',metodo_isr:'ART174',ingreso_mensual_ordinario:r(sd*30.4),tarifa_mensual:ISR_M,...o});
 let f=A.calcularComponentes(e(500),await fuente(Q),'AMBOS',[]);
 eq([f.estado,f.integro.origen,f.integro.real_diario,f.integro.causado,f.integro.causado_imss,f.integro.diferencial],['LISTA','SUELDO_REAL',600,9000,7500,1500],'año completo: el aguinaldo real es exactamente una quincena');
 eq(r(f.bruto_a_pagar-f.fiscal.isr),9000,'bruto NOI − ISR = quincena completa');
 f=A.calcularComponentes(e(420),await fuente(B),'AMBOS',[]);
 eq([f.estado,f.integro.origen,f.integro.base,f.integro.real_diario,f.integro.causado,f.integro.diferencial],['LISTA','REGISTRADO',420,400,6300,0],'real < IMSS: base SD, aguinaldo IMSS íntegro, sin bloqueo');
 ok(!f.observaciones.some(o=>o.bloquea)&&r(f.bruto_a_pagar-f.fiscal.isr)===6300,'se deposita el aguinaldo IMSS completo con bruto elevado');
 f=A.calcularComponentes(e(420),await fuente(B),'DIFERENCIAL',[]);
 eq(f.componentes.DIFERENCIAL.estado,'SIN_SALDO','«sólo diferencial» con real < IMSS: nada que pagar (no bloquea)');

 /* 5. Derecho del servidor: misma entrada con 5 faltas en total al corte y una falta sin desglose. */
 const ctx={contrato_version:'AG_CICLO_V1',ciclo:{inicio:'2026-01-01'},calendario:[{fecha:'2026-03-03',id_incidencia:2}],
  faltas_semana:[{tipo:'FALTA',motivo:'NOTA SIN CANTIDAD',periodo:{desde:'2026-11-16',hasta:'2026-11-30'}}],
  historicas:[{id:'h1',modo:'TOTAL_AL_CORTE',estado:'VIGENTE',naturaleza:'FALTA_INJUSTIFICADA',rango_desde:'2026-01-01',fecha_corte:'2026-10-31',total_acreditado:5}]};
 const der=async(t,c)=>(await db.query(`select platinum_internal.aguinaldo_derecho($1,$2,'{"corte":"2026-12-31"}',2026) r`,[t,JSON.stringify(c)])).rows[0].r;
 let d=await der(WO,ctx);
 eq([d.dias_vinculo,d.faltas_afectan,d.dias_computables,d.pendientes],[365,5,360,1],'obra: cuenta las faltas y la falta sin desglose queda pendiente');
 d=await der(WF,ctx);
 eq([d.dias_vinculo,d.faltas_afectan,d.dias_computables,d.pendientes,d.discrepancias,d.faltas_digitales,d.faltas_historicas],[365,0,365,0,0,0,0],'administrativo: 0 faltas, días completos, nada pendiente');
 // Total histórico con decimales («5.00», como lo guarda la tabla): en un administrativo no se lee y no detiene el cálculo.
 d=await der(WF,{...ctx,historicas:[{...ctx.historicas[0],total_acreditado:'5.00'}]});
 eq([d.faltas_afectan,d.dias_computables],[0,365],'administrativo: un total histórico con decimales no detiene el cálculo');
 d=await der(WF,{contrato_version:'AG_CICLO_V1',ciclo:{inicio:'2026-06-16'}});
 eq([d.dias_vinculo,d.dias_computables],[199,199],'administrativo con alta en el año: proporcional a sus días, sin faltas');
 d=await der(WO,{contrato_version:'AG_CICLO_V1',ciclo:{inicio:'2026-01-01'},historicas:[{id:'h2',modo:'TOTAL_AL_CORTE',estado:'VIGENTE',naturaleza:'FALTA_INJUSTIFICADA',rango_desde:'2026-01-01',fecha_corte:'2026-10-31',total_acreditado:2}],
  calendario:[{fecha:'2026-03-03',id_incidencia:2},{fecha:'2026-03-04',id_incidencia:2},{fecha:'2026-03-05',id_incidencia:2}]});
 eq([d.faltas_afectan,d.discrepancias],[3,1],'obra: las discrepancias siguen detectándose');
 const def=(await db.query("select pg_get_functiondef('platinum_internal.aguinaldo_derecho'::regproc) d")).rows[0].d;
 ok(def.includes("o.tipo='OFICINA'")&&def.includes("'dias_computables',vinculo,'pendientes',0")&&!def.includes('faltas:=0;digitales:=0')&&def.includes(' computables:=greatest(0,vinculo-faltas);')&&def.includes('#variable_conflict use_column'),'el derecho conserva su cuerpo y agrega sólo el retorno de oficina');
 ok(def.indexOf("o.tipo='OFICINA'")<def.indexOf("jsonb_array_elements(coalesce(x->'calendario'"),'la regla de oficina va antes de leer cualquier ausencia');
 console.log(`PASS aguinaldo quincenal ÷15 y administrativos sin faltas (PGlite): ${n} comprobaciones`);
})().catch(e=>{console.error(e);process.exit(1);});
