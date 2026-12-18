// Dispersión de aguinaldo declarada sin comprobante bancario, en PostgreSQL local (PGlite) con las funciones de producción
// del conciliador (mismo md5 al 18/12/2026) y la migración privada nueva. Datos ficticios.
// 1) Sólo administración o contabilidad declaran; el Excel pagado se archiva con su huella y se finaliza con el conciliador.
// 2) La comparación es por número, nombre, cuenta y neto de la parte: fuera de la fotografía, duplicados, cheque vigente o
//    pago previo distinto bloquean todo; nombre, cuenta, forma o importe distintos exigen confirmar el renglón.
// 3) CONFIRMAR exige la huella revisada, la frase de declaración y el motivo; registra pagos EXITOSOS marcados como
//    declarados; repetir no duplica. La fecha se ata a la programada de su parte; un rechazo bancario se confirma.
// 4) El finiquito (prestaciones_fuentes) acredita lo declarado hasta lo devengado; la salida de pagos sin declaración no
//    cambia ni un byte. Un comprobante BBVA posterior SUSTITUYE al pago declarado (misma o distinta fecha), sin duplicar;
//    si el banco RECHAZÓ esa transferencia (en la fecha declarada o después) la declaración se retira.
// 5) Guardas: el flujo general no imita, sobrescribe ni vincula la dispersión declarada (revisión adversarial).
// 6) ANULAR devuelve el aguinaldo al finiquito; el mismo Excel u otro permiten declarar de nuevo.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const SOPORTE=require('./soporte_aguinaldo_dispersion_pg.cjs'),mig=SOPORTE.MIG,base=SOPORTE.BASE;
if(!SOPORTE.disponible()){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de la dispersión declarada requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'67000000-0000-4000-8000-'+String(i).padStart(12,'0');
const ADMIN=u(1),CONTA=u(2),ESCRIBE=u(3),CONSULTA=u(4),AJENO=u(5),OBRA=u(10),OTRA=u(11),A=u(20),B=u(21),C=u(22),D=u(23),E5=u(24),X=u(25);
const PROD={control_conciliador_aguinaldo:'8b96be67b1746676d5e48d211732616a',ag_concil_resumen:'c296a007811877a2ae1f36a19d792c4a',aguinaldo_extraordinaria_pagos:'e5548214071334feedd9ec2829008ef6',
 ag_concil_candidatos:'a5418ce7d6b6b944bb947ed94dcfe51d',ag_concil_parte_desde_pago:'201b0842f5fd82a2697c55821e0cfec7',ag_concil_monto:'c960ee338bb9a47377cc154899fee16e',prestaciones_fuentes:'8f7781726fef2c2844875d0f4a1aaa43'};
const FRASE='DECLARO QUE ESTA DISPERSIÓN SE PAGÓ',FRASE_ANULAR='ANULAR DISPERSIÓN DECLARADA';
(async()=>{
 const db=new PGlite();
 await SOPORTE.esquema(db);
 const sqlBase=fs.readFileSync(base,'utf8');await db.exec(sqlBase);
 const md5=(await db.query(`select p.proname,md5(pg_get_functiondef(p.oid)) m from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname in('public','platinum_internal') and p.proname=any($1)`,[Object.keys(PROD)])).rows;
 eq(Object.fromEntries(md5.map(r=>[r.proname,r.m])),PROD,'base local = definiciones de producción (md5)');
 // Copia de la versión vigente de pagos extraordinarios para comprobar que la salida sin declaración no cambia.
 await db.exec(sqlBase.slice(sqlBase.indexOf('CREATE OR REPLACE FUNCTION platinum_internal.aguinaldo_extraordinaria_pagos'),sqlBase.indexOf('$function$;',sqlBase.indexOf('CREATE OR REPLACE FUNCTION platinum_internal.aguinaldo_extraordinaria_pagos'))+11)
  .replace('platinum_internal.aguinaldo_extraordinaria_pagos(','platinum_internal.aguinaldo_extraordinaria_pagos_antes('));
 const sql=fs.readFileSync(path.join(dir,mig),'utf8');await db.exec(sql);await db.exec(sql);ok(true,'migración reaplicable');
 await db.query(`insert into public.usuarios_prueba values($1,'ADMIN',true,true,$6),($2,'CONTADOR',true,false,$6),($3,'OPERADOR',true,false,$6),($4,'CONSULTA',false,false,$6),($5,'CONTADOR',true,false,$7)`,[ADMIN,CONTA,ESCRIBE,CONSULTA,AJENO,[OBRA,OTRA],[OTRA]]);
 await db.query(`insert into public.obras values($1,'OBRA FICTICIA','JIRE'),($2,'OTRA OBRA','JIRE')`,[OBRA,OTRA]);
 for(const [id,o,no,nom] of [[A,OBRA,1,'PÉREZ LÓPEZ ANA'],[B,OBRA,2,'GÓMEZ RUIZ BETO'],[C,OBRA,3,'DÍAZ SOTO CARLA'],[D,OBRA,4,'NÚÑEZ PAZ DORA'],[E5,OBRA,5,'ESTRADA VEGA ELI'],[X,OTRA,6,'XIMENA OTRA']])
  await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres) values($1,$2,$3,$4)',[id,o,no,nom]);
 const como=async uid=>db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:uid,email:uid.slice(-4)+'@prueba.test'})]);
 const rpc=async(uid,acc,datos)=>{await como(uid);return (await db.query('select public.control_conciliador_aguinaldo_dispersion($1,$2::jsonb) r',[acc,JSON.stringify(datos)])).rows[0].r;};
 const main=async(uid,acc,datos)=>{await como(uid);return (await db.query('select public.control_conciliador_aguinaldo($1,$2::jsonb) r',[acc,JSON.stringify(datos)])).rows[0].r;};
 const falla=async(fn,uid,acc,datos,re,m)=>{let e=null;try{await fn(uid,acc,datos);}catch(x){e=x;}ok(e&&re.test(e.message),m+' → '+(e&&e.message));};
 const def=(await db.query("select prosecdef,proconfig from pg_proc where proname='control_conciliador_aguinaldo_dispersion'")).rows[0];eq([def.prosecdef,def.proconfig],[true,['search_path=""']],'SECURITY DEFINER y search_path vacío');
 eq((await db.query(`select has_function_privilege('anon','public.control_conciliador_aguinaldo_dispersion(text,jsonb)','execute') a,has_function_privilege('authenticated','public.control_conciliador_aguinaldo_dispersion(text,jsonb)','execute') b,
  has_function_privilege('authenticated','platinum_internal.ag_disp_comparar(public.control_aguinaldo_expedientes,public.control_aguinaldo_archivos,jsonb)','execute') c`)).rows[0],{a:false,b:true,c:false},'sólo authenticated ejecuta la RPC; el comparador interno no se expone');

 // Fotografía: pago único 11/12/2026. A, B y C por transferencia; D por cheque. E (#5) es activo fuera de la fotografía.
 const r2=v=>Math.round(v*100)/100;
 const item=(tid,no,nombre,pago,mask,partes)=>{const t=k=>r2(partes.reduce((s,p)=>s+p[k],0));return {trabajador_id:tid,numero:no,nombre,pago,cuenta_mask:mask,bruto:t('bruto'),exento:t('exento'),gravado:t('gravado'),isr:t('isr'),neto:t('neto'),dif:0,transferir:t('transferir'),partes};};
 const parte=(k,f,b,e,i)=>({parte:k,fecha:f,bruto:b,exento:e,gravado:r2(b-e),isr:i,neto:r2(b-i),dif:0,transferir:r2(b-i)});
 const iA=item(A,1,'PÉREZ LÓPEZ ANA','TRANSFERENCIA','1111',[parte(1,'2026-12-11',6000,3519.3,280.15)]);
 const iB=item(B,2,'GÓMEZ RUIZ BETO','TRANSFERENCIA','2222',[parte(1,'2026-12-11',2396.01,2396.01,0)]);
 const iC=item(C,3,'DÍAZ SOTO CARLA','TRANSFERENCIA','3333',[parte(1,'2026-12-11',4800,3519.3,139.34)]);
 const iD=item(D,4,'NÚÑEZ PAZ DORA','CHEQUE','',[parte(1,'2026-12-11',920.81,920.81,0)]);
 const snap={version:'AG_CONCILIACION_V1',ejercicio:2026,empresa_codigo:'JIRE',obra_id:OBRA,componentes:'REGISTRADO',metodo_isr:'ART174',partes:1,fechas:['2026-12-11'],items:[iA,iB,iC,iD]};
 const ex=(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'JIRE',2026,1,$2::jsonb,encode(sha256(convert_to($2::text,'UTF8')),'hex')) returning *`,[OBRA,JSON.stringify(snap)])).rows[0];
 const E=ex.id;

 // 1) Inicio del archivo: sólo administración o contabilidad, sólo Excel.
 const sha1='a'.repeat(64);
 await falla(rpc,ESCRIBE,'INICIAR',{expediente_id:E,nombre:'proy.xlsx',sha256:sha1},/administración o contabilidad/,'operador no declara');
 await falla(rpc,CONSULTA,'INICIAR',{expediente_id:E,nombre:'proy.xlsx',sha256:sha1},/Sin permiso|sólo puede consultar/,'consulta no declara');
 await falla(rpc,AJENO,'INICIAR',{expediente_id:E,nombre:'proy.xlsx',sha256:sha1},/Sin permiso/,'contabilidad sin el centro no declara');
 await falla(rpc,ADMIN,'INICIAR',{expediente_id:E,nombre:'proy.pdf',sha256:sha1},/Excel/,'sólo Excel');
 await falla(rpc,ADMIN,'INICIAR',{expediente_id:E,nombre:'proy.xlsx',sha256:'XYZ'},/Huella/,'huella válida');
 await falla(rpc,ADMIN,'NADA',{expediente_id:E},/no reconocida/,'acción desconocida');
 await falla(rpc,ADMIN,'INICIAR',{expediente_id:'no-uuid',nombre:'proy.xlsx',sha256:sha1},/inexistente/,'expediente inválido');
 let a1=await rpc(CONTA,'INICIAR',{expediente_id:E,nombre:'PAGO_AGUINALDO.xlsx',sha256:sha1,tamano:2048,mime:'application/vnd.ms-excel'});
 eq([a1.etapa,a1.estado,a1.propuesta.tipo,a1.declarada,a1.ruta.startsWith(OBRA+'/aguinaldo/'+E+'/'),a1.ruta.endsWith('.xlsx')],[2,'SUBIENDO','DISPERSION_DECLARADA',true,true,true],'archivo de etapa 2 bajo el centro y el expediente');
 eq((await rpc(ADMIN,'INICIAR',{expediente_id:E,nombre:'otro_nombre.xlsx',sha256:sha1})).id,a1.id,'mismo archivo (huella) → mismo registro');
 const filas=(o={})=>[{linea:5,numero:1,nombre:'Pérez López  Ana',cuenta_mask:'1111',banco:'BBVA',importe:'5719.85'},{linea:6,numero:'2',nombre:'GOMEZ RUIZ BETO',cuenta_mask:'2222',banco:'BBVA',importe:'2396.01'},
  {linea:7,numero:3,nombre:'DIAZ SOTO CARLA',cuenta_mask:'3333',banco:'BBVA',importe:'4660.66'}].map(f=>({...f,...(o[f.linea]||{})}));
 const datos=(o={})=>({expediente_id:E,archivo_id:a1.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-11',filas:filas(),...o});
 await falla(rpc,ADMIN,'PREVISUALIZAR',datos(),/no terminó de archivarse/,'sin original en almacenamiento no hay comparación');
 await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a1.ruta]);
 a1=await main(CONTA,'ARCHIVO_FINALIZAR',{expediente_id:E,archivo_id:a1.id});eq(a1.estado,'ARCHIVADO','el conciliador finaliza el archivo');

 // 2) Comparación.
 let v=await rpc(CONSULTA,'PREVISUALIZAR',datos());
 eq([v.ok,v.totales.registrar,v.totales.importe_registrar,v.totales.bloqueados,v.totales.por_confirmar,v.puede_confirmar,v.sin_proyeccion.length],[true,3,12776.52,0,0,false,0],'consulta revisa la comparación sin poder confirmar');
 eq(v.filas.map(f=>[f.numero,f.estado,f.esperado,f.nombre_coincide,f.cuenta_coincide]),[['1','COINCIDE',5719.85,true,true],['2','COINCIDE',2396.01,true,true],['3','COINCIDE',4660.66,true,true]],'nombre sin acentos ni espacios dobles coincide');
 ok((await rpc(ADMIN,'PREVISUALIZAR',datos())).puede_confirmar,'administración puede confirmar');
 await falla(rpc,ADMIN,'PREVISUALIZAR',datos({fecha:'2099-12-11'}),/futura/,'sin fechas futuras');
 await falla(rpc,ADMIN,'PREVISUALIZAR',datos({fecha:'2025-12-11'}),/ejercicio 2026/,'fecha del ejercicio');
 await falla(rpc,ADMIN,'PREVISUALIZAR',datos({parte:2}),/Parte de pago inválida/,'parte inexistente en la fotografía');
 await falla(rpc,ADMIN,'PREVISUALIZAR',datos({filas:filas({5:{importe:'5719.855'}})}),/Importe inválido/,'importe con más de dos decimales');
 await falla(rpc,ADMIN,'PREVISUALIZAR',datos({filas:filas({6:{linea:5}})}),/línea válido/,'línea repetida');
 await falla(rpc,ADMIN,'PREVISUALIZAR',datos({filas:filas({5:{numero:''}})}),/número de trabajador/,'número obligatorio');
 await falla(rpc,ADMIN,'PREVISUALIZAR',datos({filas:[]}),/no tiene renglones/,'sin renglones');
 v=await rpc(ADMIN,'PREVISUALIZAR',datos({filas:[...filas(),{linea:8,numero:5,nombre:'ESTRADA VEGA ELI',cuenta_mask:'5555',importe:'1000'},{linea:9,numero:2,nombre:'GOMEZ RUIZ BETO',importe:'2396.01'},{linea:10,numero:6,nombre:'X',importe:'1'}]}));
 eq([v.ok,v.totales.bloqueados,v.filas.slice(3).map(f=>[f.estado,f.bloquea,f.registrar])],[false,3,[['FUERA_FOTOGRAFIA',true,false],['DUPLICADO',true,false],['FUERA_FOTOGRAFIA',true,false]]],'fuera de la fotografía, duplicado y otro centro bloquean');
 eq([v.filas[3].ficha.trabajador_id,v.filas[3].ficha.estatus,v.filas[5].ficha],[E5,'ACTIVO',undefined],'la ficha del centro se informa; la de otro centro no');
 v=await rpc(ADMIN,'PREVISUALIZAR',datos({filas:filas({5:{nombre:'PEREZ LOPEZ ANAI',cuenta_mask:'9999'},7:{importe:'4700.00'}}).concat([{linea:8,numero:4,nombre:'NUNEZ PAZ DORA',importe:'920.81'}])}));
 eq([v.ok,v.totales.por_confirmar,v.filas.map(f=>f.estado)],[true,3,['POR_CONFIRMAR','COINCIDE','POR_CONFIRMAR','POR_CONFIRMAR']],'nombre/cuenta, importe y forma de pago distintos piden confirmación');
 ok(v.filas[0].observaciones.length===2&&/fotografía espera \$4,660\.66/.test(v.filas[2].observaciones[0])&&/CHEQUE/.test(v.filas[3].observaciones[0]),'las observaciones explican cada diferencia');
 v=await rpc(ADMIN,'PREVISUALIZAR',datos({filas:filas().slice(0,2)}));eq([v.ok,v.sin_proyeccion.map(s=>[s.numero,s.esperado])],[true,[[3,4660.66]]],'quien no viene en la proyección queda pendiente e informado');
 v=await rpc(ADMIN,'PREVISUALIZAR',datos({fecha:'2026-12-10'}));eq([v.ok,v.fecha_distinta,v.fecha_programada],[true,true,'2026-12-11'],'fecha distinta de la programada: se informa');
 eq((await rpc(ADMIN,'PREVISUALIZAR',datos())).fecha_distinta,false,'fecha programada: sin aviso');
 {// Un comprobante bancario que rechazó la transferencia de C contradice la declaración: se confirma.
  const rid=(await db.query("insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) values($1,$2,$3,1,'TRANSFERENCIA',4660.66,'RECHAZADO','2026-12-11') returning id",[E,OBRA,C])).rows[0].id;
  const vr=await rpc(ADMIN,'PREVISUALIZAR',datos());eq([vr.filas[2].estado,vr.filas[2].requiere_confirmacion],['POR_CONFIRMAR',true],'rechazo bancario pide confirmar');
  ok(/banco rechazó una transferencia del 11\/12\/2026 por \$4,660\.66/.test(vr.filas[2].observaciones[0]),'la observación dice qué rechazó el banco');
  await db.query('delete from public.control_aguinaldo_pagos where id=$1',[rid]);}

 // 3) Confirmación.
 v=await rpc(ADMIN,'PREVISUALIZAR',datos());
 const conf=(o={})=>({...datos(),huella:v.huella,declaracion:FRASE,motivo:'No se tiene el comprobante del banco; se pagó la proyección tal cual',...o});
 await falla(rpc,ESCRIBE,'CONFIRMAR',conf(),/administración o contabilidad/,'operador no confirma');
 await falla(rpc,ADMIN,'CONFIRMAR',conf({huella:'x'}),/vuelve a revisar/,'huella revisada obligatoria');
 await falla(rpc,ADMIN,'CONFIRMAR',conf({declaracion:'si'}),/DECLARO/,'frase de declaración obligatoria');
 await falla(rpc,ADMIN,'CONFIRMAR',conf({motivo:'corto'}),/motivo|comprobante bancario/,'motivo obligatorio');
 await falla(rpc,ADMIN,'CONFIRMAR',conf({filas:filas({7:{importe:'4700'}})}),/vuelve a revisar/,'otros importes cambian la huella');
 {const vf=await rpc(ADMIN,'PREVISUALIZAR',datos({fecha:'2026-12-10'}));
  await falla(rpc,ADMIN,'CONFIRMAR',conf({fecha:'2026-12-10',huella:vf.huella}),/programada el 11\/12\/2026: confirma que se pagó el 10\/12\/2026/,'fecha distinta exige confirmarla');}
 {const vv=await rpc(ADMIN,'PREVISUALIZAR',datos({filas:filas({7:{importe:'4700'}})}));
  await falla(rpc,ADMIN,'CONFIRMAR',{...conf(),filas:filas({7:{importe:'4700'}}),huella:vv.huella},/Confirma el renglón 7 \(#3\)/,'el renglón con diferencia exige confirmación explícita');}
 const r=await rpc(CONTA,'CONFIRMAR',conf());eq([r.registrados,r.importe,r.ya_registrados,r.sin_proyeccion],[3,12776.52,0,0],'contabilidad declara la dispersión');
 const pagos=(await db.query('select trabajador_id,parte,medio,importe::text,estado,fecha_pago::text,cuenta_mask,linea,declaracion from public.control_aguinaldo_pagos where archivo_id=$1 order by linea',[a1.id])).rows;
 eq(pagos.map(p=>[p.trabajador_id,p.parte,p.medio,p.importe,p.estado,p.fecha_pago,p.cuenta_mask,p.linea,p.declaracion.tipo,p.declaracion.archivo_sha256,p.declaracion.confirmado]),
  [[A,1,'TRANSFERENCIA','5719.85','EXITOSO','2026-12-11','1111',5,'DISPERSION_DECLARADA',sha1,false],[B,1,'TRANSFERENCIA','2396.01','EXITOSO','2026-12-11','2222',6,'DISPERSION_DECLARADA',sha1,false],[C,1,'TRANSFERENCIA','4660.66','EXITOSO','2026-12-11','3333',7,'DISPERSION_DECLARADA',sha1,false]],'pagos EXITOSOS marcados como declarados');
 ok(pagos.every(p=>p.declaracion.declarado_email==='0002@prueba.test'&&/comprobante/.test(p.declaracion.motivo)&&p.declaracion.intento===1&&p.declaracion.linea_excel===p.linea),'quién declara, por qué, intento y renglón del Excel');
 const arch=(await db.query('select estado,propuesta from public.control_aguinaldo_archivos where id=$1',[a1.id])).rows[0];
 eq([arch.estado,arch.propuesta.tipo,arch.propuesta.pagos.length,arch.propuesta.totales.importe_registrar],['APLICADO','DISPERSION_DECLARADA',3,12776.52],'el archivo queda aplicado con su comparación');
 eq((await db.query("select accion,detalle->>'pagos' p from public.control_bitacora where accion='DISPERSION_DECLARADA'")).rows,[{accion:'DISPERSION_DECLARADA',p:'3'}],'bitácora');
 eq(await rpc(ADMIN,'CONFIRMAR',conf()),{repetido:true,archivo_id:a1.id,registrados:3},'repetir no duplica');
 eq((await rpc(CONSULTA,'PREVISUALIZAR',datos())).aplicado,true,'aplicado se consulta, no se vuelve a comparar');
 // El conciliador lo ve pagado y no permite reutilizar el archivo como comprobante.
 const ab=await main(CONSULTA,'ABRIR',{expediente_id:E});
 eq(ab.resumen.personas.map(p=>[p.numero,p.estado_pago,p.pagado]),[[1,'PAGADO',5719.85],[2,'PAGADO',2396.01],[3,'PAGADO',4660.66],[4,'PENDIENTE',0]],'personas pagadas en el resumen');
 ok(ab.pagos.every(p=>p.declaracion?.tipo==='DISPERSION_DECLARADA'),'ABRIR devuelve la marca de declaración');
 eq(await main(ADMIN,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:a1.id,revision:0,confirmar:true}),{repetido:true,archivo_id:a1.id},'el Excel declarado no se importa como comprobante');
 eq((await main(ADMIN,'PROPUESTA',{expediente_id:E,archivo_id:a1.id,revision:0,propuesta:{records:[]}})).estado,'APLICADO','ni se vuelve a leer');
 // Un segundo archivo con los mismos pagos: «ya registrado», sin duplicar; con importe distinto, bloquea.
 {let a2=await rpc(ADMIN,'INICIAR',{expediente_id:E,nombre:'copia.xlsx',sha256:'c'.repeat(64)});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a2.ruta]);a2=await main(ADMIN,'ARCHIVO_FINALIZAR',{expediente_id:E,archivo_id:a2.id});
  let v2=await rpc(ADMIN,'PREVISUALIZAR',{...datos(),archivo_id:a2.id});eq([v2.ok,v2.totales.ya_registrados,v2.totales.registrar],[false,3,0],'todo ya registrado: nada que declarar');
  v2=await rpc(ADMIN,'PREVISUALIZAR',{...datos(),archivo_id:a2.id,filas:filas({6:{importe:'2000'}})});eq(v2.filas[1].estado,'PAGO_PREVIO_DISTINTO','pago previo distinto bloquea');
  await falla(rpc,ADMIN,'PREVISUALIZAR',{...datos(),archivo_id:a1.id.replace(/.$/,c=>c==='0'?'1':'0')},/inexistente/,'archivo de otro expediente o inexistente');
}
 // Cheque vigente de D bloquea declararle una transferencia.
 {await db.query("insert into public.control_aguinaldo_cheques(expediente_id,obra_id,trabajador_id,parte,importe) values($1,$2,$3,1,920.81)",[E,OBRA,D]);
  let a3=await rpc(ADMIN,'INICIAR',{expediente_id:E,nombre:'d.xlsx',sha256:'d'.repeat(64)});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a3.ruta]);a3=await main(ADMIN,'ARCHIVO_FINALIZAR',{expediente_id:E,archivo_id:a3.id});
  const v3=await rpc(ADMIN,'PREVISUALIZAR',{...datos(),archivo_id:a3.id,filas:[{linea:1,numero:4,nombre:'NUÑEZ PAZ DORA',importe:'920.81'}]});eq([v3.ok,v3.filas[0].estado],[false,'CHEQUE_VIGENTE'],'cheque vigente bloquea');}
 ok((await db.query("select count(*)::int c from public.control_aguinaldo_pagos where declaracion is not null")).rows[0].c===3,'no se crearon pagos de más');
 // Restricción: la marca sólo en transferencias con archivo.
 {let e=null;try{await db.query("insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago,declaracion) values($1,$2,$3,1,'TRANSFERENCIA',1,'EXITOSO','2026-12-11','{}')",[E,OBRA,D]);}catch(x){e=x;}
  ok(e&&/declaracion_check/.test(e.message),'declaración sin archivo rechazada por la tabla');}

 // 4) Finiquito: lo declarado se acredita hasta lo devengado a la baja; la salida sin declaración no cambia.
 const ext=async(t,corte='2026-12-20')=>(await db.query('select platinum_internal.aguinaldo_extraordinaria_pagos($1,2026,$2) a,platinum_internal.aguinaldo_extraordinaria_pagos_antes($1,2026,$2) b',[t,corte])).rows[0];
 {const x=await ext(A);eq([x.a.bruto,x.a.exento,x.a.neto,x.a.pagos.length,x.a.pagos[0].evidencia],[6000,3519.3,5719.85,1,'DISPERSION_DECLARADA'],'pago declarado: bruto y exento desde la fotografía, con evidencia');
  const sin={...x.a,pagos:x.a.pagos.map(({evidencia,...p})=>p)};eq(sin,x.b,'sin la marca, idéntico al cálculo vigente');}
 {// Pago con comprobante (sin declaración): salida byte a byte igual a la versión vigente.
  const ex2=(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'JIRE',2026,1,$2,'f') returning id`,[OTRA,JSON.stringify({...snap,obra_id:OTRA,items:[{...iA,trabajador_id:X,numero:6}]})])).rows[0].id;
  await db.query("insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago) values($1,$2,$3,1,'TRANSFERENCIA',5719.85,'EXITOSO','2026-12-11')",[ex2,OTRA,X]);
  const y=(await db.query('select platinum_internal.aguinaldo_extraordinaria_pagos($1,2026,$2)::text a,platinum_internal.aguinaldo_extraordinaria_pagos_antes($1,2026,$2)::text b',[X,'2026-12-20'])).rows[0];
  eq(y.a,y.b,'pagos con comprobante: misma salida (misma firma de fuentes)');ok(!/evidencia/.test(y.a),'sin clave nueva');}
 const fuente=async(t,corte)=>(await db.query('select platinum_internal.prestaciones_fuentes(w,$2::date) f from public.trabajadores w where id=$1',[t,corte])).rows[0].f;
 {const f=await fuente(A,'2026-12-20'),causado=Math.round(400*15*353/365*100)/100,ref=f.referencias.find(r=>r.origen==='NOMINA_EXTRAORDINARIA');
  eq([f.aguinaldo_acreditado,f.aguinaldo_extraordinaria.pagado,f.aguinaldo_extraordinaria.excedente,ref.pagos[0].evidencia],[causado,6000,Math.round((6000-causado)*100)/100,'DISPERSION_DECLARADA'],'finiquito al 20/12: aguinaldo acreditado = devengado; excedente sin descontar');
  ok(Math.max(0,Math.round((400*15*353/365-f.aguinaldo_acreditado)*100)/100)===0,'aguinaldo del finiquito en $0');
  eq((await fuente(A,'2026-12-10')).aguinaldo_extraordinaria,undefined,'una baja anterior a la fecha de pago no lo acredita');}

 // 5) Guardas del flujo general (revisión adversarial): un operador no imita, sobrescribe ni vincula la dispersión declarada.
 const bancoNuevo=async(uid,sha)=>{let b=await main(uid,'ARCHIVO_INICIAR',{expediente_id:E,etapa:2,nombre:'bbva_'+sha[0]+'.pdf',sha256:sha});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[b.ruta]);return main(uid,'ARCHIVO_FINALIZAR',{expediente_id:E,archivo_id:b.id});};
 const pagoDe=async t=>(await db.query('select id from public.control_aguinaldo_pagos where trabajador_id=$1 and archivo_id=$2',[t,a1.id])).rows[0].id;
 {const b=await bancoNuevo(ESCRIBE,'1'.repeat(64));
  await falla(main,ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'DISPERSION_DECLARADA',validacion:{ok:true},records:[]}},/Registrar dispersión declarada/,'el flujo general no se hace pasar por declaración');
  await falla(main,ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'INDIVIDUAL',anulada:{respaldados:'<img src=x onerror=alert(1)>'},validacion:{ok:true},records:[]}},/Registrar dispersión declarada/,'ni agrega claves de la declaración (anulada)');
  await falla(main,ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[{registrado:true,pago_registrado_id:await pagoDe(B),trabajador_id:B,importe:'2396.01',estado:'EXITOSO',fecha:'2026-12-11'}]}},/la sustituye \(no se vincula\)/,'ni vincula un pago declarado');
  let a5=await rpc(ADMIN,'INICIAR',{expediente_id:E,nombre:'pendiente.xlsx',sha256:'2'.repeat(64)});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a5.ruta]);
  a5=await main(ESCRIBE,'ARCHIVO_FINALIZAR',{expediente_id:E,archivo_id:a5.id});eq([a5.estado,a5.declarada],['ARCHIVADO',true],'el flujo general sí termina de archivar el Excel declarado');
  await falla(main,ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:a5.id,revision:a5.revision,propuesta:{records:[]}},/Registrar dispersión declarada/,'un operador no sobrescribe el Excel declarado pendiente');
  await falla(main,ESCRIBE,'ERROR_ARCHIVO',{expediente_id:E,archivo_id:a5.id,error:'x'},/Registrar dispersión declarada/,'ni lo marca con error');
  eq((await db.query('select estado,propuesta from public.control_aguinaldo_archivos where id=$1',[a5.id])).rows[0],{estado:'ARCHIVADO',propuesta:{tipo:'DISPERSION_DECLARADA'}},'el Excel declarado pendiente sigue intacto');
  let e=null;try{await db.query("insert into public.control_aguinaldo_archivos(expediente_id,obra_id,etapa,nombre,sha256,ruta,declarada) values($1,$2,2,'x.xlsx',$3,'x/y.xlsx',true)",[E,OBRA,'3'.repeat(64)]);}catch(x){e=x;}
  ok(e&&/sólo se registra desde/.test(e.message),'la marca de la tabla sólo la pone su flujo');
  e=null;try{await db.query("update public.control_aguinaldo_archivos set declarada=false where id=$1",[a1.id]);}catch(x){e=x;}ok(e&&/no se cambia/.test(e.message),'ni se quita');
  eq((await db.query("select has_function_privilege('authenticated','platinum_internal.ag_disp_pago_sustituye()','execute') a,has_function_privilege('authenticated','platinum_internal.ag_disp_archivo_guarda()','execute') b")).rows[0],{a:false,b:false},'disparadores sin ejecución directa');}

 // 6) Comprobante BBVA posterior: sustituye al pago declarado, con la misma fecha (confirmando que no es duplicado) o con otra.
 {const recA={titular:'PEREZ LOPEZ ANA',mask:'1111',estado:'EXITOSO',banco:'BBVA',asociacion:{estado:'COINCIDE'},seleccionado:true,trabajador_id:A,importe:'5719.85',fecha:'2026-12-11'};
  let b=await bancoNuevo(ESCRIBE,'b'.repeat(64));
  b=await main(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[recA]}});
  await falla(main,ESCRIBE,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:b.id,revision:b.revision,confirmar:true},/Posible pago duplicado/,'misma fecha: el conciliador pide decidir');
  b=await main(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[{...recA,pago_existente_id:await pagoDe(A)}]}});
  await falla(main,ESCRIBE,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:b.id,revision:b.revision,confirmar:true},/la sustituye/,'vincular al declarado no se permite');
  b=(await db.query('select * from public.control_aguinaldo_archivos where id=$1',[b.id])).rows[0];
  b=await main(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[{...recA,confirmar_pago_distinto:true}]}});
  eq(await main(ESCRIBE,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:b.id,revision:b.revision,confirmar:true}),{archivo_id:b.id,importados:1,reutilizados:0},'el comprobante se registra');
  // C: el banco ejecutó el lote el 12/12 (otra fecha): sin aviso de duplicado, también sustituye.
  let c=await bancoNuevo(ESCRIBE,'4'.repeat(64));
  c=await main(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:c.id,revision:c.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[{...recA,titular:'DIAZ SOTO CARLA',mask:'3333',trabajador_id:C,importe:'4660.66',fecha:'2026-12-12'}]}});
  eq((await main(ESCRIBE,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:c.id,revision:c.revision,confirmar:true})).importados,1,'otra fecha: se registra');
  const ps=(await db.query("select trabajador_id t,estado,fecha_pago::text f,declaracion is not null d,declaracion->'sustituido'->>'fecha_banco' fb from public.control_aguinaldo_pagos where trabajador_id=any($1) order by trabajador_id,created_at",[[A,C]])).rows;
  eq(ps.map(p=>[p.t,p.estado,p.f,p.d,p.fb]),[[A,'RECHAZADO','2026-12-11',true,'2026-12-11'],[A,'EXITOSO','2026-12-11',false,null],[C,'RECHAZADO','2026-12-11',true,'2026-12-12'],[C,'EXITOSO','2026-12-12',false,null]],'el declarado queda sustituido por el pago bancario');
  const ab2=await main(CONSULTA,'ABRIR',{expediente_id:E});
  eq(ab2.resumen.personas.map(p=>[p.numero,p.estado_pago,p.pagado]),[[1,'PAGADO',5719.85],[2,'PAGADO',2396.01],[3,'PAGADO',4660.66],[4,'PENDIENTE',0]],'sin duplicar: nadie queda con excedente');
  const xa=await ext(A),xc=await ext(C);eq([xa.a.neto,xa.a.pagos.length,xa.a.pagos[0].evidencia,xc.a.neto,xc.a.pagos[0].fecha_pago],[5719.85,1,undefined,4660.66,'2026-12-12'],'el finiquito ve el pago bancario, sin marca de declaración');
  eq(xa.a,xa.b,'y su salida es la del cálculo vigente');
  eq((await db.query("select count(*)::int c from public.control_bitacora where accion='DISPERSION_DECLARADA_SUSTITUIDA'")).rows[0].c,2,'bitácora de cada sustitución');
 }

 // 7) Anulación: sólo administración o contabilidad, con frase y motivo; el aguinaldo vuelve al finiquito.
 const anular=(o={})=>({expediente_id:E,archivo_id:a1.id,confirmacion:FRASE_ANULAR,motivo:'Se declaró con el archivo equivocado',...o});
 await falla(rpc,ESCRIBE,'ANULAR',anular(),/administración o contabilidad/,'operador no anula');
 await falla(rpc,ADMIN,'ANULAR',anular({confirmacion:'si'}),/ANULAR DISPERSIÓN DECLARADA/,'frase de anulación');
 await falla(rpc,ADMIN,'ANULAR',anular({motivo:'x'}),/motivo/,'motivo de anulación');
 const antesB=(await fuente(B,'2026-12-20')).aguinaldo_acreditado;ok(antesB>0,'B acreditado antes de anular');
 eq(await rpc(ADMIN,'ANULAR',anular()),{anulados:1,sustituidos:2},'anula B; A y C ya los sustituyó su comprobante BBVA');
 eq((await db.query("select trabajador_id t,estado,declaracion->'anulada'->>'motivo' m from public.control_aguinaldo_pagos where archivo_id=$1 order by linea",[a1.id])).rows.map(p=>[p.t,p.estado,!!p.m]),[[A,'RECHAZADO',false],[B,'RECHAZADO',true],[C,'RECHAZADO',false]],'quedan rechazados con su motivo o su sustitución (no se borran)');
 await falla(rpc,ADMIN,'ANULAR',anular(),/ya se anuló/,'no se anula dos veces');
 eq((await rpc(ADMIN,'PREVISUALIZAR',datos())).anulada,true,'anulada se consulta');
 await falla(rpc,ADMIN,'CONFIRMAR',conf(),/se anuló: vuelve a cargar el Excel/,'confirmar una anulada pide volver a cargar el Excel');
 eq((await fuente(B,'2026-12-20')).aguinaldo_acreditado,0,'el finiquito de B vuelve a calcular el aguinaldo completo');
 ok((await fuente(A,'2026-12-20')).aguinaldo_acreditado>0,'A conserva su pago bancario');
 {// El mismo Excel vuelve a declararse (p. ej. tras corregir la fecha): nuevo intento con historial; A y C ya registrados.
  const re=await rpc(ADMIN,'INICIAR',{expediente_id:E,nombre:'PAGO_AGUINALDO.xlsx',sha256:sha1});
  eq([re.id,re.estado,re.propuesta.intentos.length,re.propuesta.intentos[0].anulada.motivo],[a1.id,'ARCHIVADO',1,'Se declaró con el archivo equivocado'],'mismo archivo, nuevo intento con el anterior en el historial');
  const vr=await rpc(ADMIN,'PREVISUALIZAR',datos());eq([vr.ok,vr.totales.registrar,vr.totales.ya_registrados],[true,1,2],'sólo B por registrar');
  eq((await rpc(ADMIN,'CONFIRMAR',{...conf(),huella:vr.huella})).registrados,1,'se vuelve a declarar');
  const nb=(await db.query("select linea,declaracion->>'intento' i,(declaracion->>'linea_excel')::int le from public.control_aguinaldo_pagos where archivo_id=$1 and estado='EXITOSO'",[a1.id])).rows;
  eq(nb,[{linea:100006,i:'2',le:6}],'el nuevo pago lleva su intento y el renglón del Excel');
  eq((await fuente(B,'2026-12-20')).aguinaldo_acreditado,antesB,'B vuelve a quedar acreditado');
  eq(await rpc(ADMIN,'ANULAR',anular()),{anulados:1,sustituidos:0},'el segundo intento se anula por separado');
  eq((await db.query("select count(*)::int c from public.control_bitacora where accion='REABRIR_DISPERSION_DECLARADA'")).rows[0].c,1,'bitácora del nuevo intento');}
 {// Declarar de nuevo con otro archivo: A y C ya registrados (no se duplican); B se registra.
  let a4=await rpc(ADMIN,'INICIAR',{expediente_id:E,nombre:'correcto.xlsx',sha256:'e'.repeat(64)});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a4.ruta]);a4=await main(ADMIN,'ARCHIVO_FINALIZAR',{expediente_id:E,archivo_id:a4.id});
  const v4=await rpc(ADMIN,'PREVISUALIZAR',{...datos(),archivo_id:a4.id});eq([v4.ok,v4.totales.registrar,v4.totales.ya_registrados],[true,1,2],'se puede declarar de nuevo');
  eq((await rpc(ADMIN,'CONFIRMAR',{...conf(),archivo_id:a4.id,huella:v4.huella})).registrados,1,'nueva declaración');
  eq((await fuente(B,'2026-12-20')).aguinaldo_acreditado,antesB,'B vuelve a quedar acreditado');}
 {// Dos partes: la fecha declarada queda del lado de su parte.
  const iX=item(X,6,'XIMENA OTRA','TRANSFERENCIA','6666',[parte(1,'2026-12-04',3000,1759.65,100),parte(2,'2026-12-11',3000,1759.65,100)]);
  const E2=(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'JIRE',2026,2,$2,'f2') returning id`,[OTRA,JSON.stringify({...snap,obra_id:OTRA,partes:2,fechas:['2026-12-04','2026-12-11'],items:[iX]})])).rows[0].id;
  let a6=await rpc(ADMIN,'INICIAR',{expediente_id:E2,nombre:'p.xlsx',sha256:'6'.repeat(64)});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a6.ruta]);a6=await main(ADMIN,'ARCHIVO_FINALIZAR',{expediente_id:E2,archivo_id:a6.id});
  const d6=o=>({expediente_id:E2,archivo_id:a6.id,hoja:'PARTE 1',parte:1,fecha:'2026-12-04',filas:[{linea:4,numero:6,nombre:'XIMENA OTRA',cuenta_mask:'6666',importe:'2900.00'}],...o});
  await falla(rpc,ADMIN,'PREVISUALIZAR',d6({fecha:'2026-12-11'}),/parte 1 no puede declararse pagada el 11\/12\/2026/,'la parte 1 no se declara en la fecha de la parte 2');
  await falla(rpc,ADMIN,'PREVISUALIZAR',d6({parte:2,fecha:'2026-12-03'}),/parte 2 no puede declararse pagada el 03\/12\/2026/,'la parte 2 no se declara antes de la parte 1');
  eq([(await rpc(ADMIN,'PREVISUALIZAR',d6({fecha:'2026-12-05'}))).fecha_distinta,(await rpc(ADMIN,'PREVISUALIZAR',d6())).fecha_distinta],[true,false],'dentro de su lado: se confirma si no es la programada');
  // Rechazo bancario de un pago declarado: retira la declaración si es de la fecha declarada o posterior.
  const v6=await rpc(ADMIN,'PREVISUALIZAR',d6());eq((await rpc(ADMIN,'CONFIRMAR',{...d6(),huella:v6.huella,declaracion:FRASE,motivo:'Parte 1 pagada sin comprobante del banco'})).registrados,1,'parte 1 de X declarada');
  const rechazo=async(sha,fecha)=>{let b=await main(ESCRIBE,'ARCHIVO_INICIAR',{expediente_id:E2,etapa:2,nombre:'r.pdf',sha256:sha});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[b.ruta]);
   b=await main(ESCRIBE,'ARCHIVO_FINALIZAR',{expediente_id:E2,archivo_id:b.id});
   b=await main(ESCRIBE,'PROPUESTA',{expediente_id:E2,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[{titular:'XIMENA OTRA',mask:'6666',estado:'RECHAZADO',banco:'BBVA',asociacion:{estado:'COINCIDE'},seleccionado:true,trabajador_id:X,importe:'2900.00',fecha,parte:1}]}});
   return main(ESCRIBE,'IMPORTAR_BANCO',{expediente_id:E2,archivo_id:b.id,revision:b.revision,confirmar:true});};
  const declX=async()=>(await db.query("select estado,declaracion ? 'rechazado_banco' rb from public.control_aguinaldo_pagos where expediente_id=$1 and declaracion is not null",[E2])).rows[0];
  eq((await rechazo('7'.repeat(64),'2026-12-03')).importados,1,'rechazo anterior registrado');eq(await declX(),{estado:'EXITOSO',rb:false},'un rechazo anterior a la fecha declarada es otro intento: la declaración sigue');
  eq((await rechazo('8'.repeat(64),'2026-12-04')).importados,1,'rechazo de la fecha declarada registrado');eq(await declX(),{estado:'RECHAZADO',rb:true},'el banco rechazó la transferencia declarada: se retira');
  const abx=await main(CONSULTA,'ABRIR',{expediente_id:E2});eq([abx.resumen.personas[0].estado_pago,abx.resumen.personas[0].pagado],['PENDIENTE',0],'el aguinaldo vuelve a quedar pendiente');
  eq((await db.query("select count(*)::int c from public.control_bitacora where accion='DISPERSION_DECLARADA_RECHAZADA_BANCO'")).rows[0].c,1,'bitácora del rechazo');
  let a7=await rpc(ADMIN,'INICIAR',{expediente_id:E2,nombre:'p2.xlsx',sha256:'5'.repeat(64)});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a7.ruta]);a7=await main(ADMIN,'ARCHIVO_FINALIZAR',{expediente_id:E2,archivo_id:a7.id});
  const v7=await rpc(ADMIN,'PREVISUALIZAR',{...d6(),archivo_id:a7.id});eq([v7.filas[0].estado,v7.filas[0].observaciones.length],['POR_CONFIRMAR',2],'declararla de nuevo exige confirmar ambos rechazos del banco');}
 // 8) Expediente cerrado o cancelado: consulta.
 await db.query("update public.control_aguinaldo_expedientes set estado='CONCILIADO' where id=$1",[E]);
 await falla(rpc,ADMIN,'INICIAR',{expediente_id:E,nombre:'z.xlsx',sha256:'f'.repeat(64)},/conciliado: es de consulta/,'conciliado no admite declaraciones');
 ok((await rpc(CONSULTA,'PREVISUALIZAR',{...datos(),archivo_id:a1.id})).aplicado,'conciliado se consulta');
 console.log(`PASS dispersión declarada de aguinaldo (PostgreSQL local): ${n} comprobaciones`);
})().catch(e=>{console.error(e);process.exit(1);});
