// Dispersión de aguinaldo declarada sin comprobante bancario, en PostgreSQL local (PGlite) con las funciones de producción
// del conciliador (mismo md5 al 18/12/2026) y la migración privada nueva. Datos ficticios.
// 1) Sólo administración o contabilidad declaran; el Excel pagado se archiva con su huella y se finaliza con el conciliador.
// 2) La comparación es por número, nombre, cuenta y neto de la parte: fuera de la fotografía, duplicados, cheque vigente o
//    pago previo distinto bloquean todo; nombre, cuenta, forma o importe distintos exigen confirmar el renglón.
// 3) CONFIRMAR exige la huella revisada, la frase de declaración y el motivo; registra pagos EXITOSOS marcados como
//    declarados; repetir no duplica. La fecha se ata a la programada de su parte; un rechazo bancario se confirma.
// 4) El finiquito (prestaciones_fuentes) acredita lo declarado hasta lo devengado; la salida de pagos sin declaración no
//    cambia ni un byte. Un comprobante BBVA posterior SUSTITUYE al pago declarado cuando su renglón lo indica (sólo
//    administración o contabilidad), sin duplicar; si el banco RECHAZÓ esa transferencia (en la fecha declarada o después)
//    y el renglón lo indica, la declaración se retira. Sin indicación, una operación EXITOSA del mismo día se detiene.
// 9) Pago único: la segunda parte pagada después (o rechazada) no borra la primera parte declarada; registrar la segunda
//    parte sigue siendo posible, y declarar la primera con la segunda ya registrada no se bloquea (se confirma).
// 5) Guardas: el flujo general no imita, sobrescribe ni vincula la dispersión declarada (revisión adversarial).
// 6) ANULAR devuelve el aguinaldo al finiquito; el mismo Excel u otro permiten declarar de nuevo.
// 7) Comprobante general BBVA (resumen del lote sin detalle por persona): debe coincidir en registros, total y fecha de
//    aplicación; queda ligado a cada pago, a la bitácora y al finiquito, y el flujo general no lo toca. Revisión 5:
//    «otra operación» sólo si la registró el disparador y frente a su parte; sustituto del lado de su fecha. Revisión 6: en un
//    pago único la declaración es ese pago (cualquier fecha) y la segunda parte se registra; ANULAR por parte con importe; el
//    comprobante general: folio único entre declaraciones vigentes, estado permitido, PDF sin renglones y fechas coherentes.
//    Revisión 7: rechazos en un pago único declarado tarde, segunda parte después de la declarada, finiquito desde la fecha
//    programada (y aviso de bajas anteriores) y folio libre al anular.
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
 // Segunda parte de producción (20261214 sin su guarda + 20261215): la migración la ajusta para el comprobante que sustituyó.
 const SEG=path.join(dir,'20261214140000_aguinaldo_segunda_parte.sql'),INT=path.join(dir,'20261215101000_aguinaldo_integro_segunda_parte.sql');
 if(!fs.existsSync(SEG)||!fs.existsSync(INT)){console.log('ALCANCE PÚBLICO: faltan las definiciones privadas de la segunda parte; no se cuenta como ejecutada.');process.exit(0);}
 if(!(await db.query("select 1 from pg_proc where proname='ag_concil_validar'")).rows.length)
  await db.exec("create function platinum_internal.ag_concil_validar(s jsonb,o uuid,emp text,ej integer) returns void language sql as $$select null::void$$;");
 await db.exec(fs.readFileSync(SEG,'utf8').replace(/do \$guarda\$[\s\S]*?end \$guarda\$;/,''));await db.exec(fs.readFileSync(INT,'utf8'));
 const md5Seg=async()=>(await db.query("select md5(pg_get_functiondef('public.control_conciliador_aguinaldo_segunda_parte'::regproc)) m")).rows[0].m;
 eq(await md5Seg(),'a045cc26edcd714416ee70ac511ba1f0','segunda parte local = producción (md5 al 18/12/2026)');
 const sql=fs.readFileSync(path.join(dir,mig),'utf8');await db.exec(sql);const md5Ajustada=await md5Seg();await db.exec(sql);ok(true,'migración reaplicable');
 eq(await md5Seg(),md5Ajustada,'reaplicar no vuelve a ajustar la segunda parte');
 // R7C-1: una segunda parte ajustada por una versión anterior de esta migración (sin la regla de la fecha de la segunda parte)
 // recibe sólo el fragmento que le falta y queda igual que la ajustada desde producción.
 {const def=async()=>(await db.query("select pg_get_functiondef('public.control_conciliador_aguinaldo_segunda_parte'::regproc) d")).rows[0].d,d0=await def();
  const sinR7=d0.replace(/\n if reubicar and exists\(select 1 from public\.control_aguinaldo_pagos where expediente_id=e\.id and estado='EXITOSO' and parte=1 and fecha_pago>=f2[\s\S]*?declaracion is not null\);end if;/,'');
  ok(sinR7!==d0&&!sinR7.includes('después de la dispersión declarada')&&sinR7.includes('ag_disp_lado(control_aguinaldo_pagos,f1)'),'simulada la segunda parte de una versión anterior');
  await db.exec(sinR7);ok(await md5Seg()!==md5Ajustada,'versión anterior instalada');
  await db.exec(sql);eq(await md5Seg(),md5Ajustada,'R7C-1: reaplicar sobre una versión anterior agrega lo que falta (igual que desde producción)');}
 ok((await db.query("select pg_get_functiondef('public.control_conciliador_aguinaldo_dispersion'::regproc) d")).rows[0].d.includes("'AGUINALDO_CG_FOLIO:'"),
  'R7C-6: confirmar con comprobante general espera a otra confirmación del mismo folio');
 ok(/ag_disp_lado\(control_aguinaldo_pagos,f1\)/.test((await db.query("select pg_get_functiondef('public.control_conciliador_aguinaldo_segunda_parte'::regproc) d")).rows[0].d),'la segunda parte usa el lado del pago declarado');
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

 // 6) Comprobante BBVA posterior: sustituye al pago declarado sólo si su renglón lo indica (administración o contabilidad).
 {const recA={titular:'PEREZ LOPEZ ANA',mask:'1111',estado:'EXITOSO',banco:'BBVA',asociacion:{estado:'COINCIDE'},seleccionado:true,trabajador_id:A,importe:'5719.85',fecha:'2026-12-11'};
  let b=await bancoNuevo(ESCRIBE,'b'.repeat(64));
  const prop=async(uid,recs)=>{b=(await db.query('select * from public.control_aguinaldo_archivos where id=$1',[b.id])).rows[0];
   b=await main(uid,'PROPUESTA',{expediente_id:E,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:recs}});};
  const imp=uid=>main(uid,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:b.id,revision:b.revision,confirmar:true});
  const importa=(uid,re,m)=>falla(x=>imp(x),uid,null,null,re,m);
  await prop(ESCRIBE,[recA]);await importa(ESCRIBE,/Posible pago duplicado/,'misma fecha: el conciliador pide decidir');
  await prop(ESCRIBE,[{...recA,pago_existente_id:await pagoDe(A)}]);await importa(ESCRIBE,/la sustituye/,'vincular al declarado no se permite');
  await prop(ESCRIBE,[{...recA,confirmar_pago_distinto:true}]);
  await importa(ADMIN,/mismo día que un pago declarado sin comprobante de esa persona por \$5,719\.85/,'«operación distinta» sin indicar la sustitución no duplica el pago');
  await prop(ESCRIBE,[{...recA,importe:'5719.80'}]);await importa(ADMIN,/mismo día que un pago declarado/,'otro importe del mismo día tampoco se suma al declarado');
  await prop(ESCRIBE,[{...recA,confirmar_pago_distinto:true,sustituye_declarado:await pagoDe(A)}]);
  await importa(ESCRIBE,/requiere administración o contabilidad/,'un operador no sustituye un pago declarado');
  await prop(ADMIN,[{...recA,confirmar_pago_distinto:true,sustituye_declarado:await pagoDe(B)}]);await importa(ADMIN,/ya no está vigente para esa persona y parte/,'la referencia es de la misma persona');
  await prop(ADMIN,[{...recA,confirmar_pago_distinto:true,sustituye_declarado:'no-uuid'}]);await importa(ADMIN,/ya no está vigente/,'referencia inválida');
  eq((await db.query('select count(*)::int c from public.control_aguinaldo_pagos where archivo_id=$1',[b.id])).rows[0].c,0,'los intentos fallidos no registran nada');
  await prop(ADMIN,[{...recA,confirmar_pago_distinto:true,sustituye_declarado:await pagoDe(A)}]);
  eq(await imp(ADMIN),{archivo_id:b.id,importados:1,reutilizados:0},'el comprobante se registra y sustituye al declarado');
  // C: el banco ejecutó el lote el 12/12 (otra fecha) y contabilidad indica que es el comprobante del pago declarado.
  let c=await bancoNuevo(ESCRIBE,'4'.repeat(64));
  c=await main(CONTA,'PROPUESTA',{expediente_id:E,archivo_id:c.id,revision:c.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[{...recA,titular:'DIAZ SOTO CARLA',mask:'3333',trabajador_id:C,importe:'4660.66',fecha:'2026-12-12',sustituye_declarado:await pagoDe(C)}]}});
  eq((await main(CONTA,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:c.id,revision:c.revision,confirmar:true})).importados,1,'otra fecha indicada por contabilidad: sustituye');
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
  const pagoX=async()=>(await db.query('select id from public.control_aguinaldo_pagos where expediente_id=$1 and declaracion is not null',[E2])).rows[0].id;
  const rechazo=async(sha,fecha,o={},uid=ESCRIBE)=>{let b=await main(ESCRIBE,'ARCHIVO_INICIAR',{expediente_id:E2,etapa:2,nombre:'r.pdf',sha256:sha});
   if(b.estado==='SUBIENDO'){await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[b.ruta]);b=await main(ESCRIBE,'ARCHIVO_FINALIZAR',{expediente_id:E2,archivo_id:b.id});}
   b=await main(uid,'PROPUESTA',{expediente_id:E2,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[{titular:'XIMENA OTRA',mask:'6666',estado:'RECHAZADO',banco:'BBVA',asociacion:{estado:'COINCIDE'},seleccionado:true,trabajador_id:X,importe:'2900.00',fecha,parte:1,...o}]}});
   return main(uid,'IMPORTAR_BANCO',{expediente_id:E2,archivo_id:b.id,revision:b.revision,confirmar:true});};
  const rechazoFalla=async(sha,fecha,o,uid,re,m)=>{let e=null;try{await rechazo(sha,fecha,o,uid);}catch(x){e=x;}ok(e&&re.test(e.message),m+' → '+(e&&e.message));};
  const declX=async()=>(await db.query("select estado,declaracion ? 'rechazado_banco' rb from public.control_aguinaldo_pagos where expediente_id=$1 and declaracion is not null",[E2])).rows[0];
  eq((await rechazo('7'.repeat(64),'2026-12-03')).importados,1,'rechazo anterior registrado');eq(await declX(),{estado:'EXITOSO',rb:false},'un rechazo anterior a la fecha declarada es otro intento: la declaración sigue');
  await rechazoFalla('c'.repeat(64),'2026-12-03',{sustituye_declarado:await pagoX(),confirmar_pago_distinto:true},ADMIN,/es anterior al pago declarado del 04\/12\/2026/,'ni aunque el renglón lo indique');
  await rechazoFalla('9'.repeat(64),'2026-12-04',{},ESCRIBE,/lo registra administración o contabilidad, que decide si retira la declaración/,'un rechazo de la fecha declarada (o posterior) no lo registra un operador');
  eq((await rechazo('9'.repeat(64),'2026-12-04',{},ADMIN)).importados,1,'rechazo sin indicación registrado por administración');eq(await declX(),{estado:'EXITOSO',rb:false},'un rechazo sin indicación no retira la declaración (puede ser otra transferencia)');
  await rechazoFalla('8'.repeat(64),'2026-12-04',{sustituye_declarado:await pagoX(),confirmar_pago_distinto:true},ESCRIBE,/requiere administración o contabilidad/,'un operador no retira la declaración');
  eq((await rechazo('8'.repeat(64),'2026-12-04',{sustituye_declarado:await pagoX(),confirmar_pago_distinto:true},ADMIN)).importados,1,'rechazo indicado por administración registrado');
  eq(await declX(),{estado:'RECHAZADO',rb:true},'el banco rechazó la transferencia declarada: se retira');
  const abx=await main(CONSULTA,'ABRIR',{expediente_id:E2});eq([abx.resumen.personas[0].estado_pago,abx.resumen.personas[0].pagado],['PENDIENTE',0],'el aguinaldo vuelve a quedar pendiente');
  eq((await db.query("select count(*)::int c from public.control_bitacora where accion='DISPERSION_DECLARADA_RECHAZADA_BANCO'")).rows[0].c,1,'bitácora del rechazo');
  let a7=await rpc(ADMIN,'INICIAR',{expediente_id:E2,nombre:'p2.xlsx',sha256:'5'.repeat(64)});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a7.ruta]);a7=await main(ADMIN,'ARCHIVO_FINALIZAR',{expediente_id:E2,archivo_id:a7.id});
  const v7=await rpc(ADMIN,'PREVISUALIZAR',{...d6(),archivo_id:a7.id});eq([v7.filas[0].estado,v7.filas[0].observaciones.length],['POR_CONFIRMAR',3],'declararla de nuevo exige confirmar cada rechazo del banco');}
 // 9) Pago único (revisión 18/12, N1): la segunda parte pagada después no sustituye ni retira la primera parte declarada.
 {const hay=true;
  const O3=u(12),O4=u(13),P=u(30),Q=u(31),R=u(32);
  await db.query('update public.usuarios_prueba set obras=obras||$1::uuid[] where uid=any($2)',[[O3,O4],[ADMIN,CONTA,ESCRIBE,CONSULTA]]);
  await db.query(`insert into public.obras values($1,'OBRA TRES','JIRE'),($2,'OBRA CUATRO','JIRE')`,[O3,O4]);
  for(const [id,o,no,nom] of [[P,O3,7,'PAZ RIOS PEDRO'],[Q,O3,8,'QUIROZ MATA QUETZAL'],[R,O4,9,'RUIZ LARA ROSA']])await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres) values($1,$2,$3,$4)',[id,o,no,nom]);
  const iP=item(P,7,'PAZ RIOS PEDRO','TRANSFERENCIA','7777',[parte(1,'2026-12-11',3000,3000,0)]),iQ=item(Q,8,'QUIROZ MATA QUETZAL','TRANSFERENCIA','8888',[parte(1,'2026-12-11',3000,3000,0)]),
   iR=item(R,9,'RUIZ LARA ROSA','TRANSFERENCIA','9999',[parte(1,'2026-12-11',3000,3000,0)]);
  const expediente=async(o,items)=>{const sn={...snap,obra_id:o,items};return (await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'JIRE',2026,3,$2::jsonb,encode(sha256(convert_to($2::text,'UTF8')),'hex')) returning id`,[o,JSON.stringify(sn)])).rows[0].id;};
  const archivo=async(Ex,sha)=>{let a=await rpc(ADMIN,'INICIAR',{expediente_id:Ex,nombre:'proy.xlsx',sha256:sha});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a.ruta]);return main(ADMIN,'ARCHIVO_FINALIZAR',{expediente_id:Ex,archivo_id:a.id});};
  const fila=(no,nom,mask,l)=>({linea:l,numero:no,nombre:nom,cuenta_mask:mask,importe:'3000.00'});
  const declara=async(Ex,a,filas)=>{const d={expediente_id:Ex,archivo_id:a.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-11',filas};const v=await rpc(ADMIN,'PREVISUALIZAR',d);
   return {v,c:v.ok?await rpc(ADMIN,'CONFIRMAR',{...d,filas:filas.map(f=>({...f,confirmar:true})),huella:v.huella,declaracion:FRASE,motivo:'Primera parte pagada sin comprobante'}):null};};
  const bancoEn=async(Ex,sha,recs,uid=ESCRIBE)=>{let b=await main(uid,'ARCHIVO_INICIAR',{expediente_id:Ex,etapa:2,nombre:'s.pdf',sha256:sha});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[b.ruta]);
   b=await main(uid,'ARCHIVO_FINALIZAR',{expediente_id:Ex,archivo_id:b.id});b=await main(uid,'PROPUESTA',{expediente_id:Ex,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:recs}});
   return main(uid,'IMPORTAR_BANCO',{expediente_id:Ex,archivo_id:b.id,revision:b.revision,confirmar:true});};
  const rb=(t,nom,mask,o)=>({titular:nom,mask,estado:'EXITOSO',banco:'BBVA',asociacion:{estado:'COINCIDE'},seleccionado:true,trabajador_id:t,importe:'3000.00',fecha:'2026-12-18',...o});
  const segunda=async(Ex,items,f2='2026-12-18')=>{const rev=(await db.query('select revision from public.control_aguinaldo_expedientes where id=$1',[Ex])).rows[0].revision;
   const sn={...snap,partes:1,fechas:[f2],items},d={expediente_id:Ex,revision:rev,fecha:f2,snapshot:sn};
   const pv=await (async()=>{await como(ADMIN);return (await db.query('select public.control_conciliador_aguinaldo_segunda_parte($1,$2::jsonb) r',['PREVISUALIZAR',JSON.stringify(d)])).rows[0].r;})();
   await como(ADMIN);return (await db.query('select public.control_conciliador_aguinaldo_segunda_parte($1,$2::jsonb) r',['CONFIRMAR',JSON.stringify({...d,huella:pv.huella})])).rows[0].r;};
  const E3=await expediente(O3,[iP,iQ]),a9=await archivo(E3,'91'.padEnd(64,'0'));
  eq((await declara(E3,a9,[fila(7,'PAZ RIOS PEDRO','7777',5),fila(8,'QUIROZ MATA QUETZAL','8888',6)])).c.registrados,2,'primera parte declarada (11/12)');
  // Comprobante del 18/12 (segunda parte) registrado antes de registrar la segunda parte: P exitoso, Q rechazado.
  eq((await bancoEn(E3,'92'.padEnd(64,'0'),[rb(P,'PAZ RIOS PEDRO','7777'),rb(Q,'QUIROZ MATA QUETZAL','8888',{estado:'RECHAZADO'})])).importados,2,'comprobante del 18/12 registrado');
  eq((await db.query("select count(*)::int c from public.control_aguinaldo_pagos where expediente_id=$1 and declaracion is not null and estado='EXITOSO' and not(declaracion ?| array['sustituido','rechazado_banco'])",[E3])).rows[0].c,2,
   'la primera parte declarada sigue vigente: el pago y el rechazo del 18/12 no la sustituyen ni la retiran');
  eq([(await ext(P)).a.neto,(await ext(Q)).a.neto],[6000,3000],'el finiquito ve lo pagado: P ambas partes, Q sólo la primera');
  if(hay){const g=await segunda(E3,[item(P,7,'PAZ RIOS PEDRO','TRANSFERENCIA','7777',[parte(1,'2026-12-18',6000,6000,0)]),item(Q,8,'QUIROZ MATA QUETZAL','TRANSFERENCIA','8888',[parte(1,'2026-12-18',6000,6000,0)])]);
   ok(g&&!g.error,'la segunda parte se registra (la primera parte declarada cuenta como pagada)');
   eq((await db.query("select trabajador_id t,parte,estado,declaracion is not null d from public.control_aguinaldo_pagos where expediente_id=$1 order by trabajador_id,fecha_pago",[E3])).rows.map(p=>[p.t,p.parte,p.estado,p.d]),
    [[P,1,'EXITOSO',true],[P,2,'EXITOSO',false],[Q,1,'EXITOSO',true],[Q,2,'RECHAZADO',false]],'cada pago queda en su parte');}
  // Orden inverso: la segunda parte ya registrada (18/12) no bloquea declarar la primera (11/12): se confirma el renglón.
  const E4=await expediente(O4,[iR]);
  eq((await bancoEn(E4,'93'.padEnd(64,'0'),[rb(R,'RUIZ LARA ROSA','9999')])).importados,1,'segunda parte de R registrada primero');
  const a10=await archivo(E4,'94'.padEnd(64,'0')),d10=await declara(E4,a10,[fila(9,'RUIZ LARA ROSA','9999',5)]);
  eq([d10.v.ok,d10.v.filas[0].estado,d10.v.filas[0].pagado_previo],[true,'POR_CONFIRMAR',0],'no queda como «ya registrado» ni bloqueado');
  ok(/registrado el 18\/12\/2026, después del pago único del 11\/12\/2026 \(puede ser la segunda parte\)/.test(d10.v.filas[0].observaciones.join(' ')),'se explica el pago posterior');
  eq(d10.c.registrados,1,'primera parte de R declarada');
  if(hay){const g=await segunda(E4,[item(R,9,'RUIZ LARA ROSA','TRANSFERENCIA','9999',[parte(1,'2026-12-18',6000,6000,0)])]);ok(g&&!g.error,'y la segunda parte se registra');}
  // Tras anular, el rechazo bancario del mismo día que el pago declarado se registra confirmando que es otra operación.
  eq((await rpc(ADMIN,'ANULAR',{expediente_id:E4,archivo_id:a10.id,confirmacion:FRASE_ANULAR,motivo:'La primera parte no salió del banco'})).anulados,1,'declaración anulada');
  eq((await bancoEn(E4,'95'.padEnd(64,'0'),[rb(R,'RUIZ LARA ROSA','9999',{estado:'RECHAZADO',fecha:'2026-12-11',parte:1,confirmar_pago_distinto:true})])).importados,1,'el rechazo del 11/12 se registra');
  // Revisión 18/12 (R1/R3): una operación EXITOSA de otra fecha, de una persona con pago declarado vigente en esa parte, no se
  // suma sin indicarlo: dos partes (cualquier fecha) o pago único del mismo lado de la fecha programada.
  const O5=u(14),O6=u(15),S5=u(33),T5=u(34),V6=u(35);
  await db.query('update public.usuarios_prueba set obras=obras||$1::uuid[] where uid=any($2)',[[O5,O6],[ADMIN,CONTA,ESCRIBE,CONSULTA]]);
  await db.query(`insert into public.obras values($1,'OBRA CINCO','JIRE'),($2,'OBRA SEIS','JIRE')`,[O5,O6]);
  for(const [id,o,no,nom] of [[S5,O5,10,'SOSA DIAZ SARA'],[T5,O5,11,'TAPIA ORO TOMAS'],[V6,O6,12,'VEGA LUNA VICTOR']])await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres) values($1,$2,$3,$4)',[id,o,no,nom]);
  const dos=(t,no,nom,m)=>item(t,no,nom,'TRANSFERENCIA',m,[parte(1,'2026-12-04',3000,3000,0),parte(2,'2026-12-11',3000,3000,0)]);
  const E5=(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'JIRE',2026,3,$2::jsonb,'f5') returning id`,
   [O5,JSON.stringify({...snap,obra_id:O5,partes:2,fechas:['2026-12-04','2026-12-11'],items:[dos(S5,10,'SOSA DIAZ SARA','1010'),dos(T5,11,'TAPIA ORO TOMAS','1111')]})])).rows[0].id;
  const a11=await archivo(E5,'96'.padEnd(64,'0'));
  {const d={expediente_id:E5,archivo_id:a11.id,hoja:'PARTE 1 04-12-2026',parte:1,fecha:'2026-12-04',filas:[{linea:4,numero:10,nombre:'SOSA DIAZ SARA',cuenta_mask:'1010',importe:'3000.00'},{linea:5,numero:11,nombre:'TAPIA ORO TOMAS',cuenta_mask:'1111',importe:'3000.00'}]};
   const v=await rpc(ADMIN,'PREVISUALIZAR',d);eq((await rpc(ADMIN,'CONFIRMAR',{...d,huella:v.huella,declaracion:FRASE,motivo:'Parte 1 pagada sin comprobante del banco'})).registrados,2,'parte 1 de S y T declarada el 04/12');}
  const r5=(t,nom,m,o)=>({titular:nom,mask:m,estado:'EXITOSO',banco:'BBVA',asociacion:{estado:'COINCIDE'},seleccionado:true,trabajador_id:t,importe:'3000.00',fecha:'2026-12-05',...o});
  const bancoFalla=async(Ex,sha,recs,uid,re,m)=>{let e=null;try{await bancoEn(Ex,sha,recs,uid);}catch(x){e=x;}ok(e&&re.test(e.message),m+' → '+(e&&e.message));};
  await bancoFalla(E5,'97'.padEnd(64,'0'),[r5(S5,'SOSA DIAZ SARA','1010')],ESCRIBE,/pago declarado sin comprobante que puede ser esta misma operación \(del 04\/12\/2026 por \$3,000\.00, parte 1\): indica si lo sustituye o si es otra operación/,'dos partes: el comprobante del 05/12 sin indicar no se suma');
  await bancoFalla(E5,'97'.padEnd(64,'0'),[r5(S5,'SOSA DIAZ SARA','1010',{otra_operacion:true})],ESCRIBE,/requiere administración o contabilidad/,'«otra operación» sólo la indica administración o contabilidad');
  eq((await bancoEn(E5,'97'.padEnd(64,'0'),[r5(S5,'SOSA DIAZ SARA','1010',{otra_operacion:true}),r5(T5,'TAPIA ORO TOMAS','1111',{sustituye_declarado:(await db.query('select id from public.control_aguinaldo_pagos where expediente_id=$1 and trabajador_id=$2',[E5,T5])).rows[0].id})],ADMIN)).importados,2,
   'administración: S es otra operación (se suma) y T sustituye a su declarado');
  eq((await db.query("select trabajador_id t,estado,declaracion is not null d from public.control_aguinaldo_pagos where expediente_id=$1 order by trabajador_id,d desc",[E5])).rows.map(p=>[p.t,p.estado,p.d]),
   [[S5,'EXITOSO',true],[S5,'EXITOSO',false],[T5,'RECHAZADO',true],[T5,'EXITOSO',false]],'cada decisión queda aplicada');
  eq((await db.query("select count(*)::int c from public.control_bitacora where accion='DISPERSION_DECLARADA_OTRA_OPERACION' and detalle->>'expediente_id'=$1",[E5])).rows[0].c,1,'bitácora de «otra operación»');
  // Pago único: del mismo lado de la fecha programada (10/12 ≤ 11/12) se detiene; del otro (12/12) puede ser la segunda parte.
  const E6=await expediente(O6,[item(V6,12,'VEGA LUNA VICTOR','TRANSFERENCIA','1212',[parte(1,'2026-12-11',3000,3000,0)])]);
  const a12=await archivo(E6,'98'.padEnd(64,'0'));eq((await declara(E6,a12,[fila(12,'VEGA LUNA VICTOR','1212',5)])).c.registrados,1,'V declarado el 11/12');
  await bancoFalla(E6,'99'.padEnd(64,'0'),[rb(V6,'VEGA LUNA VICTOR','1212',{fecha:'2026-12-10'})],ADMIN,/que puede ser esta misma operación \(del 11\/12\/2026/,'pago único: el 10/12 sin indicar no se suma');
  eq((await bancoEn(E6,'9a'.padEnd(64,'0'),[rb(V6,'VEGA LUNA VICTOR','1212',{fecha:'2026-12-12'})],ESCRIBE)).importados,1,'pago único: el 12/12 se registra aparte (puede ser la segunda parte)');
  // Ronda 4 (S-F1/CLI-1/CLI-3): dos partes. El comprobante del mismo día capturado en otra parte, o el de la ventana de la parte
  // declarada que la cercanía asigna a la otra, no se suma sin indicarlo; un rechazo así sólo lo registra administración.
  const O7=u(16),O8=u(17),O9=u(18),O10=u(19),O11=u(43),W7=u(36),Y7=u(37),Z8=u(38),A9=u(39),B9=u(40),C10=u(41),D10=u(42),Z11=u(44);
  await db.query('update public.usuarios_prueba set obras=obras||$1::uuid[] where uid=any($2)',[[O7,O8,O9,O10,O11],[ADMIN,CONTA,ESCRIBE,CONSULTA]]);
  await db.query(`insert into public.obras values($1,'OBRA SIETE','JIRE'),($2,'OBRA OCHO','JIRE'),($3,'OBRA NUEVE','JIRE'),($4,'OBRA DIEZ','JIRE'),($5,'OBRA ONCE','JIRE')`,[O7,O8,O9,O10,O11]);
  for(const [id,o,no,nom] of [[W7,O7,13,'WONG MAR WENDY'],[Y7,O7,14,'YAÑEZ SOL YOLANDA'],[Z8,O8,15,'ZAVALA REY ZOE'],[A9,O9,16,'ARIAS PINO ABEL'],[B9,O9,17,'BRAVO CRUZ BRUNO'],
   [C10,O10,18,'CANO MIRA CELIA'],[D10,O10,19,'DURAN VELA DIEGO'],[Z11,O11,20,'ZUÑIGA ALBA ZAIRA']])await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres) values($1,$2,$3,$4)',[id,o,no,nom]);
  const E7=(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'JIRE',2026,3,$2::jsonb,'f7') returning id`,
   [O7,JSON.stringify({...snap,obra_id:O7,partes:2,fechas:['2026-12-04','2026-12-11'],items:[dos(W7,13,'WONG MAR WENDY','1313'),dos(Y7,14,'YAÑEZ SOL YOLANDA','1414')]})])).rows[0].id;
  {const a13=await archivo(E7,'9b'.padEnd(64,'0')),d={expediente_id:E7,archivo_id:a13.id,hoja:'PARTE 1 04-12-2026',parte:1,fecha:'2026-12-04',filas:[{linea:4,numero:13,nombre:'WONG MAR WENDY',cuenta_mask:'1313',importe:'3000.00'}]};
   const v=await rpc(ADMIN,'PREVISUALIZAR',d);eq((await rpc(ADMIN,'CONFIRMAR',{...d,huella:v.huella,declaracion:FRASE,motivo:'Parte 1 pagada sin comprobante del banco'})).registrados,1,'parte 1 de W declarada el 04/12');}
  const w7=o=>r5(W7,'WONG MAR WENDY','1313',o);
  await bancoFalla(E7,'9c'.padEnd(64,'0'),[w7({fecha:'2026-12-04',parte:2,confirmar_pago_distinto:true})],ESCRIBE,/mismo día que un pago declarado sin comprobante de esa persona por \$3,000\.00/,'el comprobante del mismo día capturado como parte 2 no se suma');
  await bancoFalla(E7,'9d'.padEnd(64,'0'),[w7({fecha:'2026-12-08'})],ESCRIBE,/que puede ser esta misma operación \(del 04\/12\/2026 por \$3,000\.00, parte 1\)/,'el del 08/12 (parte 2 por cercanía) puede ser la parte 1 ejecutada tarde: no se suma sin indicarlo');
  await bancoFalla(E7,'9e'.padEnd(64,'0'),[w7({estado:'RECHAZADO',fecha:'2026-12-05',parte:1})],ESCRIBE,/lo registra administración o contabilidad, que decide si retira la declaración/,'un operador no registra un rechazo que puede ser el del pago declarado');
  eq((await bancoEn(E7,'9f'.padEnd(64,'0'),[w7({estado:'RECHAZADO',fecha:'2026-12-03',parte:1})])).importados,1,'el rechazo anterior al declarado es otro intento: lo registra el operador');
  eq((await bancoEn(E7,'a0'.padEnd(64,'0'),[w7({fecha:'2026-12-11'})])).importados,1,'la parte 2 del 11/12 se registra (fuera del alcance del declarado)');
  {const ab=await main(CONSULTA,'ABRIR',{expediente_id:E7});eq(ab.resumen.personas.find(p=>p.trabajador_id===W7).pagado_partes,[3000,3000],'W: una vez cada parte');}
  eq((await bancoEn(E7,'a1'.padEnd(64,'0'),[r5(Y7,'YAÑEZ SOL YOLANDA','1414',{fecha:'2026-12-08'})])).importados,1,'Y: comprobante del 08/12 (parte 2 por cercanía, sin declaración)');
  {const a14=await archivo(E7,'a2'.padEnd(64,'0')),v=await rpc(ADMIN,'PREVISUALIZAR',{expediente_id:E7,archivo_id:a14.id,hoja:'PARTE 1 04-12-2026',parte:1,fecha:'2026-12-04',filas:[{linea:4,numero:14,nombre:'YAÑEZ SOL YOLANDA',cuenta_mask:'1414',importe:'3000.00'}]});
   eq([v.ok,v.filas[0].estado],[true,'POR_CONFIRMAR'],'declarar la parte 1 de Y se confirma');
   ok(/registrado el 08\/12\/2026 en la parte 2: confirma que no es esta misma dispersión/.test(v.filas[0].observaciones.join(' ')),'se explica el pago de la otra parte que puede ser esta dispersión');}
  // Ronda 4 (CLI-4/S-F2): pago único. El comprobante BBVA que el banco ejecutó después de la fecha programada y sustituye al
  // pago declarado sigue siendo la primera parte: la segunda parte se registra y no lo reubica.
  const E8=await expediente(O8,[item(Z8,15,'ZAVALA REY ZOE','TRANSFERENCIA','1515',[parte(1,'2026-12-11',3000,3000,0)])]);
  {const a15=await archivo(E8,'a3'.padEnd(64,'0'));eq((await declara(E8,a15,[fila(15,'ZAVALA REY ZOE','1515',5)])).c.registrados,1,'Z declarado el 11/12');}
  const declDe=async(Ex,t)=>(await db.query('select id from public.control_aguinaldo_pagos where expediente_id=$1 and trabajador_id=$2 and declaracion is not null order by created_at desc limit 1',[Ex,t])).rows[0].id;
  eq((await bancoEn(E8,'a4'.padEnd(64,'0'),[rb(Z8,'ZAVALA REY ZOE','1515',{fecha:'2026-12-12',sustituye_declarado:await declDe(E8,Z8)})],ADMIN)).importados,1,'el comprobante del 12/12 sustituye al declarado');
  {const a16=await archivo(E8,'a5'.padEnd(64,'0')),v=await rpc(ADMIN,'PREVISUALIZAR',{expediente_id:E8,archivo_id:a16.id,hoja:'PAGO 18-12-2026',parte:1,fecha:'2026-12-18',filas:[fila(15,'ZAVALA REY ZOE','1515',5)]});
   // Revisión 6: en un pago único la declaración es ese pago (cualquier fecha): el comprobante que sustituyó al declarado ya lo es.
   eq([v.filas[0].estado,v.filas[0].pagado_previo,v.totales.registrar],['YA_REGISTRADO',3000,0],'declarar otra vez el pago único (18/12) no duplica: el comprobante del 12/12 ya es ese pago → '+v.filas[0].observaciones.join(' | '));}
  if(hay){const g=await segunda(E8,[item(Z8,15,'ZAVALA REY ZOE','TRANSFERENCIA','1515',[parte(1,'2026-12-18',6000,6000,0)])]);ok(g&&!g.error,'la segunda parte se registra (el comprobante del 12/12 es la primera parte)');
   eq((await db.query("select parte,estado,fecha_pago::text f,declaracion is not null d from public.control_aguinaldo_pagos where expediente_id=$1 order by created_at",[E8])).rows.map(p=>[p.parte,p.estado,p.f,p.d]),
    [[1,'RECHAZADO','2026-12-11',true],[1,'EXITOSO','2026-12-12',false]],'el comprobante sigue en la parte 1');
   const ab=await main(CONSULTA,'ABRIR',{expediente_id:E8});eq([ab.resumen.personas[0].pagado_partes,ab.resumen.personas[0].transferir],[[3000,0],6000],'debe sólo la segunda parte');
   // Segunda parte en la misma fecha del comprobante que sustituyó: tampoco se reubica.
   const E11=await expediente(O11,[item(Z11,20,'ZUÑIGA ALBA ZAIRA','TRANSFERENCIA','2020',[parte(1,'2026-12-11',3000,3000,0)])]);
   {const a19=await archivo(E11,'a9'.padEnd(64,'0'));eq((await declara(E11,a19,[fila(20,'ZUÑIGA ALBA ZAIRA','2020',5)])).c.registrados,1,'Z11 declarada el 11/12');}
   eq((await bancoEn(E11,'aa'.padEnd(64,'0'),[rb(Z11,'ZUÑIGA ALBA ZAIRA','2020',{fecha:'2026-12-12',sustituye_declarado:await declDe(E11,Z11)})],ADMIN)).importados,1,'sustituida con el comprobante del 12/12');
   const g2=await segunda(E11,[item(Z11,20,'ZUÑIGA ALBA ZAIRA','TRANSFERENCIA','2020',[parte(1,'2026-12-12',6000,6000,0)])],'2026-12-12');
   eq([!!g2&&!g2.error,g2.pagos_segunda_parte],[true,0],'segunda parte del 12/12: el comprobante que sustituyó no cuenta como segunda parte');
   eq((await db.query("select parte from public.control_aguinaldo_pagos where expediente_id=$1 and estado='EXITOSO'",[E11])).rows.map(p=>p.parte),[1],'ni se reubica');
   eq((await db.query("select r->>'parte' p from public.control_aguinaldo_archivos x,jsonb_array_elements(x.propuesta->'records') r where x.expediente_id=$1 and not x.declarada",[E11])).rows.map(r=>r.p),['1'],'su renglón conserva la parte 1');}
  // Ronda 4 (S-F3): volver a declarar el mismo Excel tras anular. El comprobante BBVA que sustituyó a un declarado con otro
  // importe lo cubre («ya registrado»); la «otra operación» no cuenta como lo pagado de la dispersión (se confirma).
  const E9=await expediente(O9,[item(A9,16,'ARIAS PINO ABEL','TRANSFERENCIA','1616',[parte(1,'2026-12-11',3000,3000,0)]),item(B9,17,'BRAVO CRUZ BRUNO','TRANSFERENCIA','1717',[parte(1,'2026-12-11',3000,3000,0)])]);
  const sha9='a6'.padEnd(64,'0'),a17=await archivo(E9,sha9),f9=[fila(16,'ARIAS PINO ABEL','1616',5),fila(17,'BRAVO CRUZ BRUNO','1717',6)];
  eq((await declara(E9,a17,f9)).c.registrados,2,'A y B declarados el 11/12');
  eq((await bancoEn(E9,'a7'.padEnd(64,'0'),[rb(A9,'ARIAS PINO ABEL','1616',{fecha:'2026-12-11',importe:'2999.50',sustituye_declarado:await declDe(E9,A9)}),
   rb(B9,'BRAVO CRUZ BRUNO','1717',{fecha:'2026-12-11',importe:'500.00',otra_operacion:true})],ADMIN)).importados,2,'A sustituido con otro importe; B con otra operación');
  eq((await rpc(ADMIN,'ANULAR',{expediente_id:E9,archivo_id:a17.id,confirmacion:FRASE_ANULAR,motivo:'Se declaró con la fecha equivocada'})).anulados,1,'declaración anulada');
  {const re9=await rpc(ADMIN,'INICIAR',{expediente_id:E9,nombre:'proy.xlsx',sha256:sha9});
   const v9=await rpc(ADMIN,'PREVISUALIZAR',{expediente_id:E9,archivo_id:re9.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-11',filas:f9});
   eq([v9.ok,v9.filas.map(f=>f.estado),v9.totales.registrar],[true,['YA_REGISTRADO','POR_CONFIRMAR'],1],'el mismo Excel vuelve a declararse: A ya cubierto, B se confirma');
   ok(/Ya lo cubre el comprobante BBVA que sustituyó a su pago declarado \(\$2,999\.50\)/.test(v9.filas[0].observaciones.join(' ')),'A: lo cubre su comprobante');
   ok(/Tiene además \$500\.00 registrado el 11\/12\/2026 como otra operación/.test(v9.filas[1].observaciones.join(' ')),'B: la otra operación se confirma');}
  // Ronda 4 (S-F4): si la segunda parte ya cerró con estos pagos el aguinaldo de una baja (va a su finiquito), no se anulan.
  if(hay){const E10=await expediente(O10,[item(C10,18,'CANO MIRA CELIA','TRANSFERENCIA','1818',[parte(1,'2026-12-11',3000,3000,0)]),item(D10,19,'DURAN VELA DIEGO','TRANSFERENCIA','1919',[parte(1,'2026-12-11',3000,3000,0)])]);
   const a18=await archivo(E10,'a8'.padEnd(64,'0'));eq((await declara(E10,a18,[fila(18,'CANO MIRA CELIA','1818',5),fila(19,'DURAN VELA DIEGO','1919',6)])).c.registrados,2,'C y D declarados');
   await db.query("update public.trabajadores set estatus='BAJA' where id=$1",[D10]);
   const g=await segunda(E10,[item(C10,18,'CANO MIRA CELIA','TRANSFERENCIA','1818',[parte(1,'2026-12-18',6000,6000,0)])]);ok(g&&!g.error,'segunda parte con D como baja');
   await falla(rpc,ADMIN,'ANULAR',{expediente_id:E10,archivo_id:a18.id,confirmacion:FRASE_ANULAR,motivo:'Prueba de anulación tras la segunda parte'},/1 persona\(s\) dada\(s\) de baja quedaron «en finiquito» en la fotografía con estos pagos declarados/,'no se anula la base de una baja ya liquidada');}
  // Ronda 4 (S-F5): un cheque cancelado no se describe como transferencia rechazada.
  {const CH=u(45);await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres) values($1,$2,21,$3)',[CH,O9,'CHAVEZ LUZ CARMEN']);
   const E12=E9;await db.query("update public.control_aguinaldo_expedientes set snapshot=jsonb_set(snapshot,'{items}',snapshot->'items'||$2::jsonb) where id=$1",[E12,JSON.stringify([item(CH,21,'CHAVEZ LUZ CARMEN','TRANSFERENCIA','2121',[parte(1,'2026-12-11',3000,3000,0)])])]);
   let falta=null;try{const q=(await db.query("insert into public.control_aguinaldo_cheques(expediente_id,obra_id,trabajador_id,parte,importe,estatus,motivo_cancelacion) values($1,$2,$3,1,900,'CANCELADO','Se pagará por transferencia') returning id",[E12,O9,CH])).rows[0].id;
    await db.query("insert into public.control_aguinaldo_pagos(expediente_id,obra_id,trabajador_id,parte,medio,importe,estado,fecha_pago,cheque_id) values($1,$2,$3,1,'CHEQUE',900,'RECHAZADO','2026-12-11',$4)",[E12,O9,CH,q]);}catch(x){falta=x.message;}
   if(!falta){const a20=await archivo(E12,'ab'.padEnd(64,'0')),v=await rpc(ADMIN,'PREVISUALIZAR',{expediente_id:E12,archivo_id:a20.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-11',filas:[fila(21,'CHAVEZ LUZ CARMEN','2121',5)]});
    const o=v.filas[0].observaciones.join(' ');ok(/Se canceló un cheque de aguinaldo del 11\/12\/2026 por \$900\.00/.test(o)&&!/rechazó una transferencia/.test(o),'cheque cancelado → '+o);}
   else throw Error('cheque de prueba: '+falta);}
  // Revisión 5: obras y personas ficticias para los casos nuevos.
  const O13=u(50),F13=u(51),O14=u(52),G14=u(53),H14=u(54),O15=u(55),K15=u(56),O16=u(57),L16=u(58),O17=u(59),M17=u(60),N17=u(61);
  await db.query('update public.usuarios_prueba set obras=obras||$1::uuid[] where uid=any($2)',[[O13,O14,O15,O16,O17],[ADMIN,CONTA,ESCRIBE,CONSULTA]]);
  await db.query(`insert into public.obras values($1,'OBRA TRECE','JIRE'),($2,'OBRA CATORCE','JIRE'),($3,'OBRA QUINCE','JIRE'),($4,'OBRA DIECISEIS','JIRE'),($5,'OBRA DIECISIETE','JIRE')`,[O13,O14,O15,O16,O17]);
  for(const [id,o,no,nom] of [[F13,O13,30,'FARIAS NAVA FELIPE'],[G14,O14,31,'GALVAN ORTA GINA'],[H14,O14,32,'HERRERA SOL HUGO'],[K15,O15,33,'KURI LEON KARLA'],[L16,O16,34,'LARA MENA LUIS'],
   [M17,O17,35,'MORA PINO MARTA'],[N17,O17,36,'NAVA CRUZ NOEL']])await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres) values($1,$2,$3,$4)',[id,o,no,nom]);
  const expFechas=async(o,fechas,items)=>(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'JIRE',2026,5,$2::jsonb,md5($2::text)) returning id`,
   [o,JSON.stringify({...snap,obra_id:o,partes:fechas.length,fechas,items})])).rows[0].id;
  eq((await db.query(`select has_table_privilege('authenticated','platinum_internal.ag_disp_otra_operacion','select') a,has_table_privilege('authenticated','platinum_internal.ag_disp_otra_operacion','insert') b,
   has_function_privilege('authenticated','platinum_internal.ag_disp_comprobante(public.control_aguinaldo_expedientes,public.control_aguinaldo_archivos,jsonb,jsonb)','execute') c`)).rows[0],{a:false,b:false,c:false},
   'la «otra operación» y la lectura del comprobante general no se exponen');
  // R5-B: una «otra operación» que el operador forja sin pago declarado a su alcance no excluye ese pago al declarar después.
  {const E13=await expFechas(O13,['2026-12-11'],[item(F13,30,'FARIAS NAVA FELIPE','TRANSFERENCIA','3030',[parte(1,'2026-12-11',3000,3000,0)])]);
   eq((await bancoEn(E13,'b1'.padEnd(64,'0'),[rb(F13,'FARIAS NAVA FELIPE','3030',{fecha:'2026-12-11',otra_operacion:true})])).importados,1,'el operador registra un comprobante con la marca forjada');
   eq((await db.query('select count(*)::int c from platinum_internal.ag_disp_otra_operacion o join public.control_aguinaldo_pagos p on p.id=o.pago_id where p.expediente_id=$1',[E13])).rows[0].c,0,'la marca forjada no se registra como otra operación');
   const a=await archivo(E13,'b2'.padEnd(64,'0')),d=await declara(E13,a,[fila(30,'FARIAS NAVA FELIPE','3030',5)]);
   eq([d.v.filas[0].estado,d.v.filas[0].pagado_previo,d.v.totales.registrar],['YA_REGISTRADO',3000,0],'declarar después: ya registrado, no se duplica');}
  // R5-B2: la «otra operación» indicada frente al declarado de la parte 1 no excluye ese pago al declarar la parte 2.
  {const E14=await expFechas(O14,['2026-12-04','2026-12-11'],[dos(G14,31,'GALVAN ORTA GINA','3131'),dos(H14,32,'HERRERA SOL HUGO','3232')]);
   const a1=await archivo(E14,'b3'.padEnd(64,'0')),f1=[{linea:4,numero:31,nombre:'GALVAN ORTA GINA',cuenta_mask:'3131',importe:'3000.00'},{linea:5,numero:32,nombre:'HERRERA SOL HUGO',cuenta_mask:'3232',importe:'3000.00'}];
   {const d={expediente_id:E14,archivo_id:a1.id,hoja:'PARTE 1 04-12-2026',parte:1,fecha:'2026-12-04',filas:f1},v=await rpc(ADMIN,'PREVISUALIZAR',d);
    eq((await rpc(ADMIN,'CONFIRMAR',{...d,huella:v.huella,declaracion:FRASE,motivo:'Parte 1 pagada sin comprobante del banco'})).registrados,2,'parte 1 declarada el 04/12');}
   await bancoFalla(E14,'b4'.padEnd(64,'0'),[r5(G14,'GALVAN ORTA GINA','3131',{fecha:'2026-12-10'})],ESCRIBE,/puede ser esta misma operación \(del 04\/12\/2026/,'la parte 2 ejecutada un día antes se detiene sin indicarlo');
   eq((await bancoEn(E14,'b4'.padEnd(64,'0'),[r5(G14,'GALVAN ORTA GINA','3131',{fecha:'2026-12-10',otra_operacion:true})],ADMIN)).importados,1,'administración: es otra operación (la parte 2)');
   eq((await db.query("select parte from public.control_aguinaldo_pagos where expediente_id=$1 and trabajador_id=$2 and declaracion is null",[E14,G14])).rows.map(r=>r.parte),[2],'el pago del 10/12 queda en la parte 2');
   const a2=await archivo(E14,'b5'.padEnd(64,'0')),f2=f1.map(f=>({...f,linea:f.linea+10}));
   const d={expediente_id:E14,archivo_id:a2.id,hoja:'PARTE 2 11-12-2026',parte:2,fecha:'2026-12-11',filas:f2},v=await rpc(ADMIN,'PREVISUALIZAR',d);
   eq([v.ok,v.filas.map(f=>f.estado),v.totales.registrar],[true,['YA_REGISTRADO','COINCIDE'],1],'parte 2: G ya registrada (su «otra operación» era frente a la parte 1); sólo H se declara');
   eq((await rpc(ADMIN,'CONFIRMAR',{...d,huella:v.huella,declaracion:FRASE,motivo:'Parte 2 pagada sin comprobante del banco'})).registrados,1,'sólo H');
   eq((await db.query("select coalesce(sum(importe),0)::numeric s from public.control_aguinaldo_pagos where expediente_id=$1 and trabajador_id=$2 and parte=2 and estado='EXITOSO'",[E14,G14])).rows[0].s,'3000.00','G no queda con la parte 2 duplicada');}
  // R5-A: pago único del 05/12 declarado el 08/12; el comprobante BBVA del 05/12 lo sustituye y queda del lado de la primera
  // parte: la segunda parte se registra.
  {const E15=await expFechas(O15,['2026-12-05'],[item(K15,33,'KURI LEON KARLA','TRANSFERENCIA','3434',[parte(1,'2026-12-05',3000,3000,0)])]);
   const a=await archivo(E15,'b6'.padEnd(64,'0')),d={expediente_id:E15,archivo_id:a.id,hoja:'PAGO 05-12-2026',parte:1,fecha:'2026-12-08',filas:[fila(33,'KURI LEON KARLA','3434',5)]};
   const v=await rpc(ADMIN,'PREVISUALIZAR',d);ok(v.ok&&v.fecha_distinta,'declarada después de la fecha programada');
   eq((await rpc(ADMIN,'CONFIRMAR',{...d,huella:v.huella,declaracion:FRASE,motivo:'Pago único sin comprobante del banco',confirmar_fecha:true})).registrados,1,'declarada el 08/12');
   const pid=(await db.query('select id from public.control_aguinaldo_pagos where expediente_id=$1',[E15])).rows[0].id;
   eq((await bancoEn(E15,'b7'.padEnd(64,'0'),[rb(K15,'KURI LEON KARLA','3434',{fecha:'2026-12-05',parte:1,sustituye_declarado:pid})],ADMIN)).importados,1,'el comprobante del 05/12 la sustituye');
   const g=await segunda(E15,[item(K15,33,'KURI LEON KARLA','TRANSFERENCIA','3434',[parte(1,'2026-12-12',6000,6000,0)])],'2026-12-12');ok(g&&!g.error,'la segunda parte se registra');
   eq((await db.query("select parte,fecha_pago::text f from public.control_aguinaldo_pagos where expediente_id=$1 and estado='EXITOSO'",[E15])).rows.map(r=>[r.parte,r.f]),[[1,'2026-12-05']],'el pago del banco sigue en la primera parte');}
  // R5-C: una baja agregada a la fotografía «en finiquito» con lo pagado tampoco permite anular esa base (mensaje exacto).
  {const E16=await expFechas(O16,['2026-12-11'],[{...item(L16,34,'LARA MENA LUIS','TRANSFERENCIA','3535',[parte(1,'2026-12-11',3000,3000,0)]),finiquito:true,agregada_por_pago:{fecha:'2026-12-11',importe:3000,fecha_baja:'2026-12-12'}}]);
   const a=await archivo(E16,'b8'.padEnd(64,'0'));eq((await declara(E16,a,[fila(34,'LARA MENA LUIS','3535',5)])).c.registrados,1,'baja agregada declarada');
   await falla(rpc,ADMIN,'ANULAR',{expediente_id:E16,archivo_id:a.id,confirmacion:FRASE_ANULAR,motivo:'Prueba de anulación de una baja agregada'},/1 persona\(s\) dada\(s\) de baja quedaron «en finiquito» en la fotografía con estos pagos declarados \(segunda parte o «Agregar bajas pagadas»\)/,'baja agregada: no se anula, con el motivo correcto');}
  // Comprobante general BBVA (resumen «Nómina dispersión · Operación autorizada», sin detalle por persona).
  {const E17=await expFechas(O17,['2026-12-11'],[item(M17,35,'MORA PINO MARTA','TRANSFERENCIA','3636',[parte(1,'2026-12-11',3000,3000,0)]),item(N17,36,'NAVA CRUZ NOEL','TRANSFERENCIA','3737',[parte(1,'2026-12-11',3000,3000,0)])]);
   const pdf=async(sha,uid=ADMIN)=>{const b=await main(uid,'ARCHIVO_INICIAR',{expediente_id:E17,etapa:2,nombre:'AGUINALDO_OBRA.pdf',sha256:sha});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[b.ruta]);return main(uid,'ARCHIVO_FINALIZAR',{expediente_id:E17,archivo_id:b.id});};
   const a=await archivo(E17,'c1'.padEnd(64,'0')),cp=await pdf('c2'.padEnd(64,'0'));
   const campos={folio:'900001',folio_unico:'IPF000PRUEBA',cifra_control:'6000.00',registros:'2',fecha_aplicacion:'2026-12-14',fecha_creacion:'2026-12-14',descripcion:'AGUINALDO OBRA',estado:'Enviado',operacion:'Operación autorizada'};
   const d={expediente_id:E17,archivo_id:a.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-14',filas:[fila(35,'MORA PINO MARTA','3636',5),fila(36,'NAVA CRUZ NOEL','3737',6)]};
   const comp=(x={})=>({archivo_id:cp.id,campos:{...campos,...x}}),motivo='Sólo hay el resumen del lote, sin detalle por persona';
   let v=await rpc(ADMIN,'PREVISUALIZAR',{...d,fecha:'2026-12-11',comprobante:comp()});
   ok(!v.ok&&/La fecha de aplicación del comprobante es el 14\/12\/2026: declara el pago con esa fecha/.test(v.comprobante.errores.join(' ')),'la fecha de pago debe ser la de aplicación');
   v=await rpc(ADMIN,'PREVISUALIZAR',{...d,comprobante:comp({registros:'3',cifra_control:'6000.01',estado:'Rechazado'})});
   const errs=v.comprobante.errores.join(' | ');
   ok(!v.ok&&v.comprobante.errores.length===3&&/ampara 3 registro\(s\) y la proyección trae 2/.test(errs)&&/cifra de control \(\$6,000\.01\) no coincide con el total de la proyección \(\$6,000\.00\)/.test(errs)&&/indica «Rechazado»/.test(errs),'registros, cifra y estado → '+errs);
   await falla(rpc,ADMIN,'CONFIRMAR',{...d,comprobante:comp({registros:'3'}),huella:(await rpc(ADMIN,'PREVISUALIZAR',{...d,comprobante:comp({registros:'3'})})).huella,declaracion:FRASE,motivo,confirmar_fecha:true},
    /El comprobante general no coincide con la proyección: El comprobante ampara 3 registro/,'CONFIRMAR exige que el comprobante coincida');
   await falla(rpc,ADMIN,'PREVISUALIZAR',{...d,comprobante:comp({folio:''})},/no trae el folio/,'sin folio no es comprobante');
   await falla(rpc,ADMIN,'PREVISUALIZAR',{...d,comprobante:comp({fecha_aplicacion:'no'})},/no trae la fecha de aplicación/,'sin fecha de aplicación');
   await falla(rpc,ADMIN,'PREVISUALIZAR',{...d,comprobante:comp({descripcion:'<b>x</b>'})},/Lectura del comprobante general inválida/,'texto inesperado');
   await falla(rpc,ADMIN,'PREVISUALIZAR',{...d,comprobante:{archivo_id:a.id,campos}},/debe ser un PDF archivado en este expediente/,'el Excel declarado no es comprobante');
   v=await rpc(ADMIN,'PREVISUALIZAR',{...d,comprobante:comp()});
   eq([v.ok,v.comprobante.ok,v.fecha_distinta,v.comprobante.folio,v.comprobante.registros],[true,true,true,'900001',2],'el comprobante coincide');
   const v2=await rpc(ADMIN,'PREVISUALIZAR',{...d,comprobante:comp({folio:'900002'})});ok(v2.huella!==v.huella,'la huella incluye el comprobante');
   const vSin=await rpc(ADMIN,'PREVISUALIZAR',d);ok(vSin.huella!==v.huella&&vSin.comprobante===undefined,'sin comprobante la huella es otra');
   await falla(rpc,ADMIN,'CONFIRMAR',{...d,comprobante:comp({folio:'900002'}),huella:v.huella,declaracion:FRASE,motivo,confirmar_fecha:true},/el comprobante general o un pago registrado/,'cambiar el comprobante exige revisar de nuevo');
   const c=await rpc(ADMIN,'CONFIRMAR',{...d,comprobante:comp(),huella:v.huella,declaracion:FRASE,motivo,confirmar_fecha:true});eq(c.registrados,2,'declarada con comprobante general');
   const pg=(await db.query("select declaracion->'comprobante_general' c from public.control_aguinaldo_pagos where expediente_id=$1",[E17])).rows;
   ok(pg.length===2&&pg.every(p=>p.c.folio==='900001'&&p.c.registros===2&&Number(p.c.cifra_control)===6000&&p.c.fecha_aplicacion==='2026-12-14'&&p.c.sha256==='c2'.padEnd(64,'0')&&p.c.archivo_id===cp.id&&!('errores' in p.c)&&!('ok' in p.c)),
    'cada pago lleva el comprobante general');
   let ca=(await db.query('select estado,revision,propuesta from public.control_aguinaldo_archivos where id=$1',[cp.id])).rows[0];
   eq([ca.estado,ca.propuesta.tipo,ca.propuesta.archivo_declarado,ca.propuesta.intento,ca.propuesta.lectura.folio],['APLICADO','COMPROBANTE_GENERAL',a.id,1,'900001'],'el PDF queda aplicado y ligado a la declaración');
   eq((await db.query("select detalle->'comprobante_general'->>'folio' f from public.control_bitacora where accion='DISPERSION_DECLARADA' and entidad_id=$1",[a.id])).rows.map(r=>r.f),['900001'],'bitácora con el folio');
   eq((await ext(M17)).a.pagos.map(p=>[p.evidencia,p.comprobante_general_folio]),[['DISPERSION_DECLARADA','900001']],'el finiquito ve el folio del comprobante general');
   await main(ESCRIBE,'PROPUESTA',{expediente_id:E17,archivo_id:cp.id,revision:ca.revision,propuesta:{tipo:'INDIVIDUAL',records:[]}});
   eq((await db.query('select estado,propuesta->>$2 t from public.control_aguinaldo_archivos where id=$1',[cp.id,'tipo'])).rows[0],{estado:'APLICADO',t:'COMPROBANTE_GENERAL'},'el flujo general no lo relee');
   await falla(async()=>db.query("update public.control_aguinaldo_archivos set propuesta=propuesta||'{\"x\":1}'::jsonb where id=$1",[cp.id]),null,null,null,/comprobante general de una dispersión declarada: no se modifica/,'ni lo modifica');
   const otro=await pdf('c3'.padEnd(64,'0'),ESCRIBE);
   await falla(main,ESCRIBE,'PROPUESTA',{expediente_id:E17,archivo_id:otro.id,revision:otro.revision,propuesta:{tipo:'COMPROBANTE_GENERAL',records:[]}},/sólo se registra desde/,'el flujo general no imita un comprobante general');
   const a2=await archivo(E17,'c4'.padEnd(64,'0'));
   await falla(rpc,ADMIN,'PREVISUALIZAR',{...d,archivo_id:a2.id,comprobante:comp()},/ya respalda otra dispersión declarada/,'un comprobante general respalda una sola declaración');
   // Anular y volver a declarar el mismo Excel con el mismo comprobante (nuevo intento).
   eq((await rpc(ADMIN,'ANULAR',{expediente_id:E17,archivo_id:a.id,confirmacion:FRASE_ANULAR,motivo:'Se vuelve a declarar con el comprobante general'})).anulados,2,'anulada');
   const a3=await archivo(E17,'c1'.padEnd(64,'0'));eq(a3.id,a.id,'mismo archivo, nuevo intento');
   v=await rpc(ADMIN,'PREVISUALIZAR',{...d,comprobante:comp()});ok(v.ok&&v.comprobante.ok,'el comprobante vuelve a respaldarla');
   eq((await rpc(ADMIN,'CONFIRMAR',{...d,comprobante:comp(),huella:v.huella,declaracion:FRASE,motivo,confirmar_fecha:true})).registrados,2,'declarada de nuevo');
   ca=(await db.query('select propuesta from public.control_aguinaldo_archivos where id=$1',[cp.id])).rows[0];eq(ca.propuesta.intento,2,'el comprobante queda con el intento vigente');}
  // Revisión 6: obras y personas ficticias.
  const O18=u(62),P18=u(63),Q18=u(64),R18=u(65),O19=u(66),S19=u(67),T19=u(68),V19=u(69),O20=u(70),X20=u(71),W20=u(72),O21=u(73),Y21=u(74),O22=u(75),Z22=u(76);
  await db.query('update public.usuarios_prueba set obras=obras||$1::uuid[] where uid=any($2)',[[O18,O19,O20,O21,O22],[ADMIN,CONTA,ESCRIBE,CONSULTA]]);
  await db.query(`insert into public.obras values($1,'OBRA DIECIOCHO','JIRE'),($2,'OBRA DIECINUEVE','JIRE'),($3,'OBRA VEINTE','JIRE'),($4,'OBRA VEINTIUNO','JIRE'),($5,'OBRA VEINTIDOS','JIRE')`,[O18,O19,O20,O21,O22]);
  for(const [id,o,no,nom] of [[P18,O18,40,'PEREZ ALBA PAULA'],[Q18,O18,41,'QUINTO RUIZ QUIQUE'],[R18,O18,42,'ROJAS DIAZ RUTH'],[S19,O19,43,'SOTO LIMA SARA'],[T19,O19,44,'TAPIA ROA TOMAS'],
   [V19,O19,45,'VEGA LUNA VERO'],[X20,O20,46,'XOLO PAZ XIMENA'],[W20,O20,47,'WALLE RIO WILMA'],[Y21,O21,48,'YEPEZ GIL YAIR'],[Z22,O22,49,'ZEA MORA ZAIRA']])
   await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres) values($1,$2,$3,$4)',[id,o,no,nom]);
  const pdfEn=async(Ex,sha,uid=ADMIN)=>{const b=await main(uid,'ARCHIVO_INICIAR',{expediente_id:Ex,etapa:2,nombre:'AGUINALDO_OBRA.pdf',sha256:sha});
   await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[b.ruta]);return main(uid,'ARCHIVO_FINALIZAR',{expediente_id:Ex,archivo_id:b.id});};
  const u3=(t,no,nom,m,f='2026-12-11',imp=3000)=>item(t,no,nom,'TRANSFERENCIA',m,[parte(1,f,imp,imp,0)]);
  const gen=(x={})=>({folio:'900010',folio_unico:'IPF000PRUEBA10',cifra_control:'9000.00',registros:'3',fecha_aplicacion:'2026-12-14',fecha_creacion:'2026-12-14',descripcion:'AGUINALDO OBRA',
   estado:'Enviado',operacion:'Operación autorizada',...x});
  const motivoG='Sólo hay el resumen del lote, sin detalle por persona';
  // R6-1: pago único del 11/12 declarado con la fecha de aplicación del comprobante general (14/12). La declaración ES el pago
  // único: el detalle BBVA de cualquier fecha la alcanza (no se duplica) y la segunda parte se registra después.
  {const E18=await expFechas(O18,['2026-12-11'],[u3(P18,40,'PEREZ ALBA PAULA','4040'),u3(Q18,41,'QUINTO RUIZ QUIQUE','4141'),u3(R18,42,'ROJAS DIAZ RUTH','4242')]);
   const a=await archivo(E18,'d1'.padEnd(64,'0')),cp=await pdfEn(E18,'d2'.padEnd(64,'0'));
   const d={expediente_id:E18,archivo_id:a.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-14',filas:[fila(40,'PEREZ ALBA PAULA','4040',5),fila(41,'QUINTO RUIZ QUIQUE','4141',6),fila(42,'ROJAS DIAZ RUTH','4242',7)],
    comprobante:{archivo_id:cp.id,campos:gen()}};
   const v=await rpc(ADMIN,'PREVISUALIZAR',d);
   eq([v.ok,v.fecha_distinta,v.totales.registrar,v.filas.map(f=>f.estado)],[true,true,3,['COINCIDE','COINCIDE','COINCIDE']],'R6-1: pago único declarado el 14/12 con el comprobante general');
   eq((await rpc(ADMIN,'CONFIRMAR',{...d,huella:v.huella,declaracion:FRASE,motivo:motivoG,confirmar_fecha:true})).registrados,3,'declarada el 14/12');
   const declP=await declDe(E18,P18),declQ=await declDe(E18,Q18);
   await bancoFalla(E18,'d3'.padEnd(64,'0'),[rb(P18,'PEREZ ALBA PAULA','4040',{fecha:'2026-12-11'})],ESCRIBE,/puede ser esta misma operación \(del 14\/12\/2026 por \$3,000\.00, parte 1\)/,
    'R6-1 (K1): el detalle BBVA del 11/12 de una persona declarada el 14/12 se detiene (no hay doble pago)');
   await bancoFalla(E18,'d4'.padEnd(64,'0'),[rb(R18,'ROJAS DIAZ RUTH','4242',{fecha:'2026-12-17'})],ESCRIBE,/puede ser esta misma operación \(del 14\/12\/2026/,'una operación posterior a la declarada también se detiene sin indicarlo');
   eq((await bancoEn(E18,'d3'.padEnd(64,'0'),[rb(P18,'PEREZ ALBA PAULA','4040',{fecha:'2026-12-11',sustituye_declarado:declP})],ADMIN)).importados,1,'el detalle del 11/12 sustituye al declarado de P');
   eq((await bancoEn(E18,'d5'.padEnd(64,'0'),[rb(Q18,'QUINTO RUIZ QUIQUE','4141',{fecha:'2026-12-14',sustituye_declarado:declQ,confirmar_pago_distinto:true})],ADMIN)).importados,1,'R6-1 (J1): el detalle del 14/12 sustituye al declarado de Q');
   const tot=(t,no,nom,m)=>u3(t,no,nom,m,'2026-12-18',6000);
   const g=await segunda(E18,[tot(P18,40,'PEREZ ALBA PAULA','4040'),tot(Q18,41,'QUINTO RUIZ QUIQUE','4141'),tot(R18,42,'ROJAS DIAZ RUTH','4242')],'2026-12-18');
   ok(g&&!g.error,'R6-1 (A1/J1): la segunda parte del 18/12 se registra: lo declarado el 14/12 y sus sustitutos son la primera parte');
   eq((await db.query("select parte,fecha_pago::text f,declaracion is not null d from public.control_aguinaldo_pagos where expediente_id=$1 and estado='EXITOSO' order by fecha_pago,declaracion is not null",[E18])).rows.map(r=>[r.parte,r.f,r.d]),
    [[1,'2026-12-11',false],[1,'2026-12-14',false],[1,'2026-12-14',true]],'los tres pagos siguen en la primera parte (ninguno se reubica en la segunda)');
   const ab=await main(CONSULTA,'ABRIR',{expediente_id:E18});
   eq([P18,Q18,R18].map(t=>ab.resumen.personas.find(p=>p.trabajador_id===t).pagado_partes),[[3000,0],[3000,0],[3000,0]],'cada persona: la primera parte pagada una vez; deben la segunda');}
  // R6-1: declarar el pago único con fecha posterior a la programada cuando ya hay comprobantes bancarios: lo del 11/12 o de la
  // misma fecha ya está registrado; lo de otra fecha posterior puede ser la segunda parte y se confirma.
  {const E19=await expFechas(O19,['2026-12-11'],[u3(S19,43,'SOTO LIMA SARA','4343'),u3(T19,44,'TAPIA ROA TOMAS','4444'),u3(V19,45,'VEGA LUNA VERO','4545')]);
   eq((await bancoEn(E19,'d6'.padEnd(64,'0'),[rb(S19,'SOTO LIMA SARA','4343',{fecha:'2026-12-11'}),rb(T19,'TAPIA ROA TOMAS','4444',{fecha:'2026-12-14'}),rb(V19,'VEGA LUNA VERO','4545',{fecha:'2026-12-13'})])).importados,3,
    'comprobantes del 11, 14 y 13/12');
   const a=await archivo(E19,'d7'.padEnd(64,'0')),v=await rpc(ADMIN,'PREVISUALIZAR',{expediente_id:E19,archivo_id:a.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-14',
    filas:[fila(43,'SOTO LIMA SARA','4343',5),fila(44,'TAPIA ROA TOMAS','4444',6),fila(45,'VEGA LUNA VERO','4545',7)]});
   eq([v.ok,v.filas.map(f=>f.estado),v.totales.registrar],[true,['YA_REGISTRADO','YA_REGISTRADO','POR_CONFIRMAR'],1],'S (11/12) y T (14/12) ya registrados; V (13/12) se confirma');
   ok(/registrado el 13\/12\/2026, después del pago único del 11\/12\/2026 \(puede ser la segunda parte\)/.test(v.filas[2].observaciones.join(' ')),'V: se explica que puede ser la segunda parte');
   ok(/si esta proyección es la segunda parte, regístrala primero desde la corrida y declárala como parte 2/.test(v.filas[0].observaciones.join(' ')),'R7 (NEW-5): «ya registrado» avisa cómo declarar una segunda parte');}
  // R6-2: la parte 2 declarada por error a una baja que la fotografía cerró «en finiquito» con $0 en esa parte sí se anula; la
  // parte 1 (la que su finiquito da por pagada) no.
  {const E20=await expFechas(O20,['2026-12-11'],[u3(X20,46,'XOLO PAZ XIMENA','4646'),u3(W20,47,'WALLE RIO WILMA','4747')]);
   const a1=await archivo(E20,'d8'.padEnd(64,'0'));eq((await declara(E20,a1,[fila(46,'XOLO PAZ XIMENA','4646',5),fila(47,'WALLE RIO WILMA','4747',6)])).c.registrados,2,'parte 1 declarada');
   await db.query("update public.trabajadores set estatus='BAJA' where id=$1",[X20]);
   const g=await segunda(E20,[u3(W20,47,'WALLE RIO WILMA','4747','2026-12-18',6000)]);ok(g&&!g.error,'segunda parte con X como baja');
   const it=(await db.query("select i from public.control_aguinaldo_expedientes x,jsonb_array_elements(x.snapshot->'items') i where x.id=$1 and i->>'trabajador_id'=$2",[E20,X20])).rows[0].i;
   eq([it.finiquito,it.partes.map(q=>Number(q.transferir))],[true,[3000,0]],'X «en finiquito»: parte 1 pagada, parte 2 en $0');
   const a2=await archivo(E20,'d9'.padEnd(64,'0')),f2=[fila(46,'XOLO PAZ XIMENA','4646',15),fila(47,'WALLE RIO WILMA','4747',16)];
   const d2={expediente_id:E20,archivo_id:a2.id,hoja:'PARTE 2 18-12-2026',parte:2,fecha:'2026-12-18',filas:f2},v2=await rpc(ADMIN,'PREVISUALIZAR',d2);
   eq((await rpc(ADMIN,'CONFIRMAR',{...d2,filas:f2.map(f=>({...f,confirmar:true})),huella:v2.huella,declaracion:FRASE,motivo:'Parte 2 declarada por error para la baja'})).registrados,2,'parte 2 declarada (X por error)');
   eq((await rpc(ADMIN,'ANULAR',{expediente_id:E20,archivo_id:a2.id,confirmacion:FRASE_ANULAR,motivo:'La baja no recibía segunda parte'})).anulados,2,'R6-2: la parte 2 declarada por error se anula');
   await falla(rpc,ADMIN,'ANULAR',{expediente_id:E20,archivo_id:a1.id,confirmacion:FRASE_ANULAR,motivo:'Prueba de anulación de la parte 1'},/1 persona\(s\) dada\(s\) de baja quedaron «en finiquito»/,'la parte 1 de la baja sigue sin anularse');}
  // R6-3, R6-4, R6-6, R6-7: el comprobante general.
  {const E21=await expFechas(O21,['2026-12-11'],[u3(Y21,48,'YEPEZ GIL YAIR','4848')]),E22=await expFechas(O22,['2026-12-11'],[u3(Z22,49,'ZEA MORA ZAIRA','4949')]);
   const uno=x=>gen({folio:'900020',folio_unico:'IPF000PRUEBA20',cifra_control:'3000.00',registros:'1',...x});
   const a21=await archivo(E21,'e1'.padEnd(64,'0')),c21=await pdfEn(E21,'e2'.padEnd(64,'0'));
   const d21={expediente_id:E21,archivo_id:a21.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-14',filas:[fila(48,'YEPEZ GIL YAIR','4848',5)],comprobante:{archivo_id:c21.id,campos:uno()}};
   const v21=await rpc(ADMIN,'PREVISUALIZAR',d21);ok(v21.ok,'E21 con el folio 900020');
   eq((await rpc(ADMIN,'CONFIRMAR',{...d21,huella:v21.huella,declaracion:FRASE,motivo:motivoG,confirmar_fecha:true})).registrados,1,'E21 declarada');
   const a22=await archivo(E22,'e3'.padEnd(64,'0')),c22=await pdfEn(E22,'e4'.padEnd(64,'0'));
   const d22=x=>({expediente_id:E22,archivo_id:a22.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-14',filas:[fila(49,'ZEA MORA ZAIRA','4949',5)],comprobante:{archivo_id:c22.id,campos:uno(x)}});
   await falla(rpc,ADMIN,'PREVISUALIZAR',d22(),/El folio 900020 del comprobante general ya respalda otra dispersión declarada vigente/,'R6-3: otra descarga (otra huella) del mismo folio no respalda otra declaración');
   await falla(rpc,ADMIN,'PREVISUALIZAR',d22({folio:'900021'}),/^El folio único IPF000PRUEBA20 del comprobante general ya respalda otra dispersión declarada vigente/,'R6-3: ni con el mismo folio único (R7C-3: el aviso lo nombra)');
   ok((await rpc(ADMIN,'PREVISUALIZAR',d22({folio:'900021',folio_unico:'IPF000PRUEBA21'}))).ok,'otro folio sí');
   // R6-4: estado de una lista permitida.
   for(const est of ['Vencida','No autorizada','En proceso','Programada','Parcialmente aplicada','Expirada','R-E-C-H-A-Z-A-D-A','Detalle de firmas','Autorizada']){
    const v=await rpc(ADMIN,'PREVISUALIZAR',d22({folio:'900021',folio_unico:'',estado:est}));
    ok(!v.ok&&v.comprobante.errores.some(e=>e==='El comprobante indica «'+est+'»: no ampara un pago enviado'),'R6-4: estado «'+est+'» no ampara el pago');}
   for(const est of ['Enviado','ENVIADA','Aplicada','Procesado','Liquidada','Pagado','Ejecutada'])ok((await rpc(ADMIN,'PREVISUALIZAR',d22({folio:'900021',folio_unico:'',estado:est}))).ok,'estado «'+est+'» ampara el pago');
   // R6-5 (servidor): el folio lleva dígitos.
   await falla(rpc,ADMIN,'PREVISUALIZAR',d22({folio:'Folio',folio_unico:''}),/no trae el folio/,'R6-5: «Folio» no es un folio');
   // R6-7: fechas ISO coherentes.
   for(const [fc,m] of [['infinity','creación infinity'],['2026-12-15','creación posterior a la aplicación'],['2026-09-01','creación 3 meses antes'],['14/12/2026','creación dd/mm/aaaa']])
    await falla(rpc,ADMIN,'PREVISUALIZAR',d22({folio:'900021',folio_unico:'',fecha_creacion:fc}),/Lectura del comprobante general inválida/,'R6-7: '+m);
   for(const fa of ['infinity','12/14/2026','2026-12-14 10:00'])await falla(rpc,ADMIN,'PREVISUALIZAR',d22({folio:'900021',folio_unico:'',fecha_aplicacion:fa}),/no trae la fecha de aplicación/,'R6-7: aplicación «'+fa+'»');
   ok((await rpc(ADMIN,'PREVISUALIZAR',d22({folio:'900021',folio_unico:'',fecha_creacion:'2026-12-10'}))).ok,'creación unos días antes: válida');
   ok((await rpc(ADMIN,'PREVISUALIZAR',d22({folio:'900021',folio_unico:'',fecha_creacion:''}))).ok,'sin fecha de creación: válida');
   // R6-6: un PDF leído con renglones (detalle por persona) no es un comprobante general; leído sin renglones, sí.
   let b=await pdfEn(E22,'e5'.padEnd(64,'0'),ESCRIBE);
   b=await main(ESCRIBE,'PROPUESTA',{expediente_id:E22,archivo_id:b.id,revision:b.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[rb(Z22,'ZEA MORA ZAIRA','4949',{fecha:'2026-12-14'})]}});
   eq(b.estado,'LEIDO','el detalle queda leído');
   await falla(rpc,ADMIN,'PREVISUALIZAR',{...d22({folio:'900021',folio_unico:''}),comprobante:{archivo_id:b.id,campos:uno({folio:'900021',folio_unico:''})}},/se leyó como comprobante con detalle por persona \(1 operación\(es\)\): no es un comprobante general/,
    'R6-6: un comprobante leído con renglones no se usa como comprobante general');
   eq((await db.query("select jsonb_array_length(propuesta->'records') n from public.control_aguinaldo_archivos where id=$1",[b.id])).rows[0].n,1,'y sus renglones quedan intactos');
   let c=await pdfEn(E22,'e6'.padEnd(64,'0'),ESCRIBE);c=await main(ESCRIBE,'PROPUESTA',{expediente_id:E22,archivo_id:c.id,revision:c.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[]}});
   ok((await rpc(ADMIN,'PREVISUALIZAR',{...d22({folio:'900021',folio_unico:''}),comprobante:{archivo_id:c.id,campos:uno({folio:'900021',folio_unico:''})}})).ok,'leído sin renglones (el resumen) sí');
   // Anulada la declaración de E21, su folio queda libre.
   eq((await rpc(ADMIN,'ANULAR',{expediente_id:E21,archivo_id:a21.id,confirmacion:FRASE_ANULAR,motivo:'Se declaró en el expediente equivocado'})).anulados,1,'E21 anulada');
   const v22=await rpc(ADMIN,'PREVISUALIZAR',d22());ok(v22.ok,'R6-3: el folio de una declaración anulada vuelve a respaldar');
   eq((await rpc(ADMIN,'CONFIRMAR',{...d22(),huella:v22.huella,declaracion:FRASE,motivo:motivoG,confirmar_fecha:true})).registrados,1,'E22 declarada con el folio 900020');}
  // Revisión 7: obras y personas ficticias.
  const O23=u(80),A23=u(81),B23=u(82),O24=u(83),C24=u(84),D24=u(85),O25=u(86),E25=u(87),F25=u(88),O26=u(89),G26=u(90);
  await db.query('update public.usuarios_prueba set obras=obras||$1::uuid[] where uid=any($2)',[[O23,O24,O25,O26],[ADMIN,CONTA,ESCRIBE,CONSULTA]]);
  await db.query(`insert into public.obras values($1,'OBRA VEINTITRES','JIRE'),($2,'OBRA VEINTICUATRO','JIRE'),($3,'OBRA VEINTICINCO','JIRE'),($4,'OBRA VEINTISEIS','JIRE')`,[O23,O24,O25,O26]);
  for(const [id,o,no,nom] of [[A23,O23,50,'ARCE LUZ ALMA'],[B23,O23,51,'BELTRAN OSO BETO'],[C24,O24,52,'CORTES RIOS CIRO'],[D24,O24,53,'DELGADO PAZ DORA'],[E25,O25,54,'ESPINO MAR ELSA'],
   [F25,O25,55,'FLORES ROA FIDEL'],[G26,O26,56,'GOMEZ LARA GALA']])await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres) values($1,$2,$3,$4)',[id,o,no,nom]);
  const declaraEn=async(Ex,sha,filas,fecha,x={})=>{const a=await archivo(Ex,sha),d={expediente_id:Ex,archivo_id:a.id,hoja:'PAGO 11-12-2026',parte:1,fecha,filas,...x},v=await rpc(ADMIN,'PREVISUALIZAR',d);
   return {a,v,c:v.ok?await rpc(ADMIN,'CONFIRMAR',{...d,filas:filas.map(f=>({...f,confirmar:true})),huella:v.huella,declaracion:FRASE,motivo:motivoG,confirmar_fecha:true}):null};};
  // NEW-1 y NEW-3: pago único del 11/12 declarado el 14/12. El finiquito acredita lo declarado desde la fecha programada; una
  // baja anterior a la dispersión se confirma al declarar; la segunda parte va después de la dispersión declarada.
  {await db.query("update public.trabajadores set estatus='BAJA',fecha_baja='2026-12-10' where id=$1",[B23]);
   const E23=await expFechas(O23,['2026-12-11'],[u3(A23,50,'ARCE LUZ ALMA','5050'),u3(B23,51,'BELTRAN OSO BETO','5151')]);
   const r=await declaraEn(E23,'f1'.padEnd(64,'0'),[fila(50,'ARCE LUZ ALMA','5050',5),fila(51,'BELTRAN OSO BETO','5151',6)],'2026-12-14');
   eq([r.v.filas.map(f=>f.estado),r.c&&r.c.registrados],[['COINCIDE','POR_CONFIRMAR'],2],'R7 (NEW-3): la baja del 10/12 se confirma al declarar');
   ok(/Baja el 10\/12\/2026, antes de la dispersión del 11\/12\/2026: su finiquito no restará este pago/.test(r.v.filas[1].observaciones.join(' ')),'se explica que su finiquito no lo resta');
   eq([(await ext(A23,'2026-12-12')).a.neto,(await ext(A23,'2026-12-11')).a.neto,(await ext(A23,'2026-12-10')).a.neto].map(Number),[3000,3000,0],
    'R7 (NEW-3): el finiquito con baja del 11 o 12/12 resta lo declarado el 14/12 (es la dispersión del 11/12); antes, no');
   eq((await ext(A23,'2026-12-12')).a.pagos.map(p=>p.fecha_pago),['2026-12-14'],'conserva la fecha declarada');
   await falla(async()=>segunda(E23,[u3(A23,50,'ARCE LUZ ALMA','5050','2026-12-14',6000)],'2026-12-14'),null,null,null,
    /La segunda parte debe pagarse después de la dispersión declarada de la primera parte \(14\/12\/2026\)/,'R7 (NEW-1): la segunda parte no puede ser del día de la dispersión declarada');
   await falla(async()=>segunda(E23,[u3(A23,50,'ARCE LUZ ALMA','5050','2026-12-13',6000)],'2026-12-13'),null,null,null,/después de la dispersión declarada/,'ni anterior');
   const g=await segunda(E23,[u3(A23,50,'ARCE LUZ ALMA','5050','2026-12-17',6000)],'2026-12-17');ok(g&&!g.error,'la segunda parte del 17/12 se registra');
   await bancoFalla(E23,'fb'.padEnd(64,'0'),[rb(A23,'ARCE LUZ ALMA','5050',{fecha:'2026-12-12',estado:'RECHAZADO',parte:1})],ESCRIBE,/lo registra administración o contabilidad/,
    'R8-1: con la segunda parte registrada, el rechazo del 12/12 aún alcanza al pago declarado el 14/12 (parte 1 del 11/12)');}
  // NEW-2: pago único del 11/12 declarado el 14/12; el rechazo del 11/12 de esa persona puede ser el de la declaración.
  {const E24=await expFechas(O24,['2026-12-11'],[u3(C24,52,'CORTES RIOS CIRO','5252'),u3(D24,53,'DELGADO PAZ DORA','5353')]);
   eq((await declaraEn(E24,'f2'.padEnd(64,'0'),[fila(52,'CORTES RIOS CIRO','5252',5),fila(53,'DELGADO PAZ DORA','5353',6)],'2026-12-14')).c.registrados,2,'declarada el 14/12');
   await bancoFalla(E24,'f3'.padEnd(64,'0'),[rb(C24,'CORTES RIOS CIRO','5252',{fecha:'2026-12-11',estado:'RECHAZADO'})],ESCRIBE,/lo registra administración o contabilidad, que decide si retira la declaración/,
    'R7 (NEW-2): un operador no registra el rechazo del 11/12 de una persona declarada el 14/12');
   eq((await bancoEn(E24,'f3'.padEnd(64,'0'),[rb(C24,'CORTES RIOS CIRO','5252',{fecha:'2026-12-11',estado:'RECHAZADO',sustituye_declarado:await declDe(E24,C24)})],ADMIN)).importados,1,
    'administración lo marca: retira la declaración');
   eq((await db.query("select estado,declaracion ? 'rechazado_banco' r from public.control_aguinaldo_pagos where expediente_id=$1 and trabajador_id=$2 and declaracion is not null",[E24,C24])).rows[0],{estado:'RECHAZADO',r:true},'la declaración de C queda retirada');
   eq((await bancoEn(E24,'f4'.padEnd(64,'0'),[rb(D24,'DELGADO PAZ DORA','5353',{fecha:'2026-12-10',estado:'RECHAZADO'})])).importados,1,'un rechazo anterior a la fecha programada es otro intento: lo registra el operador');
   await bancoFalla(E24,'f5'.padEnd(64,'0'),[rb(D24,'DELGADO PAZ DORA','5353',{fecha:'2026-12-09',estado:'RECHAZADO',sustituye_declarado:await declDe(E24,D24)})],ADMIN,/es anterior al pago declarado del 14\/12\/2026: es otro intento/,
    'y no retira la declaración aunque se marque');}
  // R8-1 (dos partes): la parte 1 del 04/12 declarada el 07/12; un rechazo desde el 04/12 puede ser el de la declaración.
  {const O27=u(91),H27=u(92),I27=u(93);
   await db.query('update public.usuarios_prueba set obras=obras||$1::uuid[] where uid=any($2)',[[O27],[ADMIN,CONTA,ESCRIBE,CONSULTA]]);
   await db.query(`insert into public.obras values($1,'OBRA VEINTISIETE','JIRE')`,[O27]);
   for(const [id,no,nom] of [[H27,57,'HERRERA SOL HUGO'],[I27,58,'IBARRA LUNA INES']])await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres) values($1,$2,$3,$4)',[id,O27,no,nom]);
   const E27=(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'JIRE',2026,7,$2::jsonb,md5($2::text)) returning id`,
    [O27,JSON.stringify({...snap,obra_id:O27,partes:2,fechas:['2026-12-04','2026-12-11'],items:[dos(H27,57,'HERRERA SOL HUGO','5757'),dos(I27,58,'IBARRA LUNA INES','5858')]})])).rows[0].id;
   const r=await declaraEn(E27,'fc'.padEnd(64,'0'),[fila(57,'HERRERA SOL HUGO','5757',5),fila(58,'IBARRA LUNA INES','5858',6)],'2026-12-07',{hoja:'PARTE 1 04-12-2026',parte:1});
   eq(r.c&&r.c.registrados,2,'parte 1 declarada el 07/12');
   await bancoFalla(E27,'fd'.padEnd(64,'0'),[rb(H27,'HERRERA SOL HUGO','5757',{fecha:'2026-12-05',estado:'RECHAZADO',parte:1})],ESCRIBE,/lo registra administración o contabilidad/,
    'R8-1: un operador no registra el rechazo del 05/12 de la parte 1 declarada el 07/12');
   eq((await bancoEn(E27,'fd'.padEnd(64,'0'),[rb(H27,'HERRERA SOL HUGO','5757',{fecha:'2026-12-05',estado:'RECHAZADO',parte:1,sustituye_declarado:await declDe(E27,H27)})],ADMIN)).importados,1,
    'administración lo marca y retira la declaración');
   eq((await db.query("select estado from public.control_aguinaldo_pagos where expediente_id=$1 and trabajador_id=$2 and declaracion is not null",[E27,H27])).rows[0].estado,'RECHAZADO','declaración de H retirada');
   eq((await bancoEn(E27,'fe'.padEnd(64,'0'),[rb(I27,'IBARRA LUNA INES','5858',{fecha:'2026-12-03',estado:'RECHAZADO',parte:1})])).importados,1,'un rechazo anterior a la fecha programada es otro intento');}
  // NEW-4: anulada la declaración (con un pago ya sustituido por su comprobante BBVA), su folio queda libre.
  {const E25x=await expFechas(O25,['2026-12-11'],[u3(E25,54,'ESPINO MAR ELSA','5454'),u3(F25,55,'FLORES ROA FIDEL','5555')]),E26=await expFechas(O26,['2026-12-11'],[u3(G26,56,'GOMEZ LARA GALA','5656')]);
   const c25=await pdfEn(E25x,'f6'.padEnd(64,'0'));
   const r=await declaraEn(E25x,'f7'.padEnd(64,'0'),[fila(54,'ESPINO MAR ELSA','5454',5),fila(55,'FLORES ROA FIDEL','5555',6)],'2026-12-14',
    {comprobante:{archivo_id:c25.id,campos:gen({folio:'900030',folio_unico:'IPF000PRUEBA30',cifra_control:'6000.00',registros:'2'})}});eq(r.c.registrados,2,'declarada con el folio 900030');
   eq((await bancoEn(E25x,'f8'.padEnd(64,'0'),[rb(E25,'ESPINO MAR ELSA','5454',{fecha:'2026-12-14',sustituye_declarado:await declDe(E25x,E25),confirmar_pago_distinto:true})],ADMIN)).importados,1,'E sustituida por su comprobante');
   const c26=await pdfEn(E26,'f9'.padEnd(64,'0')),a26=await archivo(E26,'fa'.padEnd(64,'0'));
   const d26={expediente_id:E26,archivo_id:a26.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-14',filas:[fila(56,'GOMEZ LARA GALA','5656',5)],
    comprobante:{archivo_id:c26.id,campos:gen({folio:'900030',folio_unico:'',cifra_control:'3000.00',registros:'1'})}};
   await falla(rpc,ADMIN,'PREVISUALIZAR',d26,/El folio 900030 del comprobante general ya respalda otra dispersión declarada vigente/,'vigente (con un pago sustituido): el folio no se reutiliza');
   eq((await rpc(ADMIN,'ANULAR',{expediente_id:E25x,archivo_id:r.a.id,confirmacion:FRASE_ANULAR,motivo:'El comprobante general era de otro lote'})).anulados,1,'anulada (E ya estaba sustituida)');
   ok((await rpc(ADMIN,'PREVISUALIZAR',d26)).ok,'R7 (NEW-4): anulada la declaración, su folio queda libre aunque un pago ya se hubiera sustituido');
   // R8-4: el mismo PDF (misma huella) sigue ligado a la declaración anulada; el aviso indica descargarlo de nuevo.
   const a25b=await archivo(E25x,'ff'.padEnd(64,'0'));
   await falla(rpc,ADMIN,'PREVISUALIZAR',{expediente_id:E25x,archivo_id:a25b.id,hoja:'PAGO 11-12-2026',parte:1,fecha:'2026-12-14',filas:[fila(55,'FLORES ROA FIDEL','5555',5)],
    comprobante:{archivo_id:c25.id,campos:gen({folio:'900030',folio_unico:'IPF000PRUEBA30',cifra_control:'3000.00',registros:'1'})}},/quedó ligado a una dispersión declarada anulada .*descarga de nuevo/,
    'R8-4: el PDF de una declaración anulada no respalda otra proyección y se explica cómo seguir');}
 }
 // 8) Expediente cerrado o cancelado: consulta.
 await db.query("update public.control_aguinaldo_expedientes set estado='CONCILIADO' where id=$1",[E]);
 await falla(rpc,ADMIN,'INICIAR',{expediente_id:E,nombre:'z.xlsx',sha256:'f'.repeat(64)},/conciliado: es de consulta/,'conciliado no admite declaraciones');
 ok((await rpc(CONSULTA,'PREVISUALIZAR',{...datos(),archivo_id:a1.id})).aplicado,'conciliado se consulta');
 console.log(`PASS dispersión declarada de aguinaldo (PostgreSQL local): ${n} comprobaciones`);
})().catch(e=>{console.error(e);process.exit(1);});
