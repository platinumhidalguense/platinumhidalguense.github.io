// Obligaciones, prerregistro desde el jueves y creación controlada de cheques (agente 1, 2026-12-07).
// PostgreSQL aislado (PGlite) con datos 100% sintéticos; sin red ni credenciales. Cada caso corre en una sonda revertida.
// Sin el paquete privado imprime ALCANCE PÚBLICO y sale con 0.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const S=require('./soporte_cheques_obligaciones_pg.cjs'),{IDS}=S;
S.requerir('cheques obligaciones');
let n=0;const ok=(v,m)=>{assert(v,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const falla=async(p,re,m)=>{try{await p;}catch(e){if(!re.test(e.message))throw Error(m+' → error distinto: '+e.message);n++;return;}throw Error(m+' → no falló');};
// Identificadores sintéticos adicionales (centro B y personas ficticias nuevas).
const BAJA='platinum_internal.baja_finiquito_base(text,jsonb)',BAJA_MD5='08629a9c55d0f956d46c5d5a984c4e0b';
const T={A12:'7a000000-0000-4000-8000-000000000a12',A13:'7a000000-0000-4000-8000-000000000a13',A14:'7a000000-0000-4000-8000-000000000a14',B2:'7a000000-0000-4000-8000-0000000000b2',B3:'7a000000-0000-4000-8000-0000000000b3',B4:'7a000000-0000-4000-8000-0000000000b4',
 A5:'7a000000-0000-4000-8000-0000000000a5',A6:'7a000000-0000-4000-8000-0000000000a6',A7:'7a000000-0000-4000-8000-0000000000a7',A8:'7a000000-0000-4000-8000-0000000000a8',
 A9:'7a000000-0000-4000-8000-0000000000a9',A10:'7a000000-0000-4000-8000-000000000a10',A11:'7a000000-0000-4000-8000-000000000a11'};
const cierreB='c1000000-0000-4000-8000-00000000000b',versionB='e1000000-0000-4000-8000-00000000000b';
const K=i=>`0f000000-0000-4000-8000-${String(i).padStart(12,'0')}`;

(async()=>{const env=await S.crear();const {sql,rpc,sonda}=env;const q=async(t,p=[],u)=>(await sql(t,p,u)).rows;
 const base=(await q('select semana_base::text b from public.obras where id=$1',[IDS.obraA]))[0].b;
 const reloj=async(dia,hora)=>sql(`update platinum_internal.prueba_reloj set ahora=(($1::date+$2::int)+$3::time) at time zone 'America/Mexico_City'`,[base,dia,hora]);
 const pagos=(a,d,u='contadora')=>rpc('control_pagos_sabado',{p_accion:a,p_datos:d},u);
 const crear=(a,d,u='contadora')=>rpc('control_cheque_crear',{p_accion:a,p_datos:d},u);
 const flujo=(a,d,u='contadora')=>rpc('control_flujo_operar',{p_accion:a,p_datos:d},u);
 const persona=async(id,obra,no,{estatus='ACTIVO',baja=null,finiquito=null,cuenta=null}={})=>sql(`insert into public.trabajadores(id,obra_id,no_trab,nombres,primer_apellido,contratista,estatus,fecha_alta,fecha_baja,monto_finiquito,periodo_pago,cuenta)
  values($1,$2,$3::int,'PERSONA FICTICIA '||$3::text,'PRUEBA','CONTRATISTA FICTICIO',$4,$5::date-60,$6::date,$7::numeric,'SEMANAL',$8)`,[id,obra,no,estatus,base,baja,finiquito,cuenta]);
 const respaldo=(obra,t,s,tipo,neto,estado='COINCIDE')=>sql(`insert into platinum_internal.prueba_respaldo(obra_id,trabajador_id,semana,tipo,neto,estado) values($1,$2,$3,$4,$5,$6)
  on conflict(obra_id,trabajador_id,semana,tipo) do update set neto=excluded.neto,estado=excluded.estado`,[obra,t,s,tipo,neto,estado]);
 const obligacion=(id,cierre,version,obra,t,s,tipo,imp)=>sql(`insert into public.control_obligaciones_pago(id,cierre_origen,cierre_id,version_id,obra_id,trabajador_id,semana,tipo,numero,nombre,contratista,importe,metodo)
  values($1,$2,$2,$3,$4,$5,$6,$7,1,'PERSONA FICTICIA','CONTRATISTA FICTICIO',$8,'TRANSFERENCIA')`,[id,cierre,version,obra,t,s,tipo,imp]);
 const pago=async(obra,t,s,imp,folio,concepto=null)=>(await sql(`insert into public.pagos(obra_id,trabajador_id,semana,medio,banco,importe,estado,fecha_pago,folio_lote,origen,banco_contexto)
  values($1,$2,'S'||$3::text,'TRANSFERENCIA','BANCO FICTICIO',$4::numeric,'EXITOSO',$5::date+63,$6,'INDIVIDUAL',case when $7::text is null then null else jsonb_build_object('concepto',$7::text) end) returning id`,[obra,t,s,imp,base,folio,concepto])).rows;
 const items=(cierre,lista)=>sql(`update public.control_cierres_nomina set snapshot=snapshot||jsonb_build_object('items',$2::jsonb) where id=$1`,[cierre,JSON.stringify(lista)]);
 const cuenta=async(t,cond='')=>Number((await q(`select count(*) n from public.cheques where trabajador_id=$1 and not coalesce(eliminado,false) and estatus<>'CANCELADO' ${cond}`,[t]))[0].n);
 try{
 // 0. Migración: parches aplicados sobre copias exactas de producción y verificación de privilegios.
 const parches=await q('select firma from platinum_internal.migracion_respaldo_funciones where migracion=$1 and md5_nuevo is not null order by 1',['20261207110000_cheques_obligaciones_prerregistro']);
 eq(parches.map(r=>r.firma),[BAJA,'platinum_internal.pagos_confirmar(text,jsonb)','platinum_internal.pagos_nomina_guardar()','platinum_internal.pagos_revision(uuid,integer)',
  'platinum_internal.pagos_rpc(text,jsonb)','platinum_internal.transferir_finiquito(jsonb)','public.control_preparar_medio_pago()'],'siete funciones parchadas sobre su md5 de producción (incluida la baja)');
 // Baja y finiquito: la copia viva compila con el parche y cambia sólo lo de sus anclas.
 {const orig=(await q('select definicion,md5 from platinum_internal.migracion_respaldo_funciones where firma=$1',[BAJA]))[0];
  const act=(await q("select replace(pg_get_functiondef($1::regprocedure),chr(13),'') d",[BAJA]))[0].d;
  eq(orig.md5,BAJA_MD5,'la baja parchada partió de la definición viva de producción');
  const bloque=fs.readFileSync(S.M1,'utf8').split("'"+BAJA+"'")[1].split(']]);')[0]+']';
  const anclas=[...bloque.matchAll(/\[\$a\$([\s\S]*?)\$a\$,\s*\$a\$([\s\S]*?)\$a\$\]/g)].map(m=>[m[1],m[2]]);
  eq(anclas.length,4,'cuatro anclas en la baja');
  ok(anclas.every(([,nuevo])=>act.split(nuevo).length===2),'cada cambio aparece una vez en la definición resultante');
  let vuelta=act;for(const [viejo,nuevo] of anclas)vuelta=vuelta.replace(nuevo,viejo);
  eq(vuelta,orig.definicion,'deshacer las anclas devuelve exactamente la definición viva: no hay otros cambios');
  const lineas=t=>t.split('\n'),quitadas=lineas(orig.definicion).filter(l=>!lineas(act).includes(l)),agregadas=lineas(act).filter(l=>!lineas(orig.definicion).includes(l));
  ok(quitadas.length===3&&agregadas.length===4&&agregadas.every(l=>/transferencias_finiquito|baja_cheque_validar|origen_generacion,obligacion_id|BAJA_FINIQUITO/.test(l)),'diff de líneas: 3 cambiadas y 1 nueva, todas de las anclas');}
 ok(!(await q("select has_table_privilege('authenticated','public.control_prerregistros_cheque','INSERT') i"))[0].i,'el prerregistro no se escribe directo');
 ok(!(await q("select has_function_privilege('authenticated','platinum_internal.cheque_crear_resumen(uuid,integer,uuid,text)','EXECUTE') e"))[0].e,'resumen interno sin EXECUTE para clientes');
 const perm=await pagos('PERMISOS',{obra_id:IDS.obraA});eq([perm.prerregistrar,perm.crear_manual],[true,true],'contadora puede prerregistrar y crear');
 eq((await pagos('PERMISOS',{obra_id:IDS.obraA},'operadorA')).prerregistrar,false,'capturista no prerregistra');
 // Sembrado común: fotografía del cierre A (S10) para la revisión real.
 await items(IDS.cierreA,[{trabajador_id:IDS.trabA1,numero:1,nombre:'PERSONA A1',tipo:'NOMINA',monto:1500},{trabajador_id:IDS.trabA2,numero:2,nombre:'PERSONA A2',tipo:'NOMINA',monto:1800},
  {trabajador_id:IDS.trabA3,numero:3,nombre:'PERSONA A3',tipo:'NOMINA',monto:2000},{trabajador_id:IDS.trabA4,numero:4,nombre:'PERSONA A4',tipo:'FINIQUITO',monto:5000}]);
 const h0=(await env.huella()).hash;

 // 1/3/4/5/7. Centro B, semana 11: varias personas con banco y dos sin banco; prerregistro desde el jueves, repetido,
 // transferencia importada después del prerregistro y lote del sábado idempotente.
 await sonda(async()=>{
  for(const [id,no,c] of [[T.B2,2,'012345678901234567'],[T.B3,3,null],[T.B4,4,null]])await persona(id,IDS.obraB,no,{cuenta:c});
  await sql(`insert into public.control_cierres_nomina(id,obra_id,semana,estado,formula_version,snapshot,snapshot_sha256,creado_por) values($1,$2,11,'BORRADOR','PRUEBA_SINTETICA','{}','sintetico-b',$3)`,[cierreB,IDS.obraB,S.USUARIOS.admin.id]);
  await items(cierreB,[{trabajador_id:IDS.trabB1,numero:1,nombre:'PERSONA B1',tipo:'NOMINA',monto:1600},{trabajador_id:T.B2,numero:2,nombre:'PERSONA B2',tipo:'NOMINA',monto:1700},
   {trabajador_id:T.B3,numero:3,nombre:'PERSONA B3',tipo:'NOMINA',monto:1250,prevision_social:50},{trabajador_id:T.B4,numero:4,nombre:'PERSONA B4',tipo:'NOMINA',monto:1300}]);
  for(const [t,v] of [[IDS.trabB1,1600],[T.B2,1700],[T.B3,1200],[T.B4,1300]])await respaldo(IDS.obraB,t,11,'NOMINA',v);
  const chq0=Number((await q('select count(*) n from public.cheques'))[0].n);
  // Miércoles: aún no abre.
  await reloj(72,'23:00');
  let p=await pagos('PENDIENTES',{obra_id:IDS.obraB,semana:11});
  eq([p.total,p.prerregistro_abierto,p.filas[0].motivo_prerregistro],[4,false,'ANTES_DEL_JUEVES'],'miércoles: 4 sin pago, prerregistro cerrado');
  eq([p.prerregistro.habilitado,p.filas[0].prerregistrable,typeof p.filas[0].motivo,p.filas[0].pago_bancario,p.filas[0].concepto],[false,false,'string','SIN_PAGO','NOMINA'],'alias de interfaz (módulo 89)');
  eq((await pagos('AVISO',{obra_id:IDS.obraB})).prerregistro_abierto,false,'el aviso informa la ventana del jueves');
  await falla(pagos('PRERREGISTRAR',{obra_id:IDS.obraB,semana:11,ids:[T.B3],motivo:'PERSONA SIN CUENTA BANCARIA',clave_idempotencia:K(1)}),/jueves a las 00:00/,'antes del jueves se rechaza en el servidor');
  // Jueves 00:30.
  await reloj(73,'00:30');
  await falla(pagos('PRERREGISTRAR',{obra_id:IDS.obraB,semana:11,ids:[T.B3],motivo:'PERSONA SIN CUENTA BANCARIA',clave_idempotencia:K(1)},'operadorA'),/Sin permiso|42501|contabilidad/,'otro centro o perfil no prerregistra');
  const r1=await pagos('PRERREGISTRAR',{obra_id:IDS.obraB,semana:11,ids:[T.B3,T.B4],motivo:'PERSONAS SIN CUENTA BANCARIA',clave_idempotencia:K(1)});
  eq([r1.creados.length,r1.existentes.length,r1.rechazados.length,r1.cheques_creados,r1.prerregistrados],[2,0,0,0,2],'jueves: dos prerregistros, ningún cheque');
  eq(r1.creados.find(c=>c.trabajador_id===T.B3).importe_provisional,1200,'importe provisional de la fotografía (monto menos previsión)');
  eq(r1.creados[0].fuente,'FOTOGRAFIA_CIERRE','fuente provisional: fotografía del cierre en borrador');
  eq(Number((await q('select count(*) n from public.cheques'))[0].n),chq0,'el prerregistro nunca inserta cheques');
  const r1b=await pagos('PRERREGISTRAR',{obra_id:IDS.obraB,semana:11,ids:[T.B4,T.B3],motivo:'PERSONAS SIN CUENTA BANCARIA',clave_idempotencia:K(1)});
  eq([r1b.repetida,r1b.creados.length],[true,2],'reintento con la misma clave devuelve la misma operación');
  const r2=await pagos('PRERREGISTRAR',{obra_id:IDS.obraB,semana:11,trabajador_id:T.B3,motivo:'SEGUNDO INTENTO DEL MISMO DIA',operacion_id:K(2)});
  eq([r2.creados.length,r2.existentes.length],[0,1],'otra clave para la misma persona no duplica');
  await falla(pagos('PRERREGISTRAR',{obra_id:IDS.obraA,semana:10,ids:[T.B3],motivo:'CLAVE REUTILIZADA EN OTRO CENTRO',clave_idempotencia:K(2)}),/otra operación/,'clave reutilizada con otros datos');
  eq(Number((await q("select count(*) n from public.control_prerregistros_cheque where trabajador_id=$1 and estado in('PENDIENTE','CHEQUE_CREADO')",[T.B3]))[0].n),1,'un solo prerregistro activo');
  eq(Number((await q('select count(*) n from public.control_prerregistros_cheque',[],'operadorC'))[0].n),0,'RLS: otro centro no ve prerregistros');
  await falla(q("insert into public.control_prerregistros_cheque(obra_id,semana,trabajador_id,importe_provisional,fuente_provisional,operacion_id,motivo) values($1,11,$2,1,'{}',gen_random_uuid(),'INTENTO DIRECTO')",[IDS.obraB,T.B3],'contadora'),/permission denied/,'sin INSERT directo');
  // Banco: B1 y B2 cobraron por transferencia; B3 y B4 no.
  await pago(IDS.obraB,IDS.trabB1,11,1600,'FOLIO-B1');await pago(IDS.obraB,T.B2,11,1700,'FOLIO-B2');
  p=await pagos('PENDIENTES',{obra_id:IDS.obraB,semana:11});
  eq(p.filas.map(f=>f.trabajador_id).sort(),[T.B3,T.B4].sort(),'sólo quienes no tienen pago bancario, aunque los demás sí');
  eq([p.conteos.nomina,p.conteos.sin_pago_bancario,p.conteos.prerregistrados],[4,2,2],'conteos de la semana');
  eq((await pagos('PENDIENTES',{obra_id:IDS.obraB,semana:11,trabajador_id:T.B3})).filas.map(f=>[f.prerregistro.estado,f.importe_provisional,f.importe_confirmado]),[['PENDIENTE',1200,1200]],'por trabajador: provisional y confirmado distinguidos');
  eq((await pagos('PENDIENTES',{obra_id:IDS.obraB,semana:11,solo_sin_pago:false})).total,4,'todas las personas a petición');
  // Autorización del cierre B (equivalente sintético a sellar: obligaciones de la versión).
  await sql(`insert into public.control_cierre_versiones(id,cierre_origen,obra_id,version,estado_origen,snapshot) values($1,$2,$3,1,'AUTORIZADO','{}')`,[versionB,cierreB,IDS.obraB]);
  await sql(`update public.control_cierres_nomina set estado='AUTORIZADO',autorizado_en=now() where id=$1`,[cierreB]);
  await sql(`insert into public.control_flujo_cierres(cierre_id,obra_id,sucio,version_id) values($1,$2,false,$3)`,[cierreB,IDS.obraB,versionB]);
  const ob={};for(const [t,v,i] of [[IDS.trabB1,1600,1],[T.B2,1700,2],[T.B3,1200,3],[T.B4,1300,4]]){ob[t]=`b2000000-0000-4000-8000-00000000000${i}`;await obligacion(ob[t],cierreB,versionB,IDS.obraB,t,11,'NOMINA',v);}
  p=await pagos('PENDIENTES',{obra_id:IDS.obraB,semana:11,trabajador_id:T.B3});
  eq([p.filas[0].obligacion_id,p.filas[0].fuente_provisional],[ob[T.B3],'OBLIGACION_AUTORIZADA'],'tras autorizar se liga a la obligación');
  // 5. Transferencia de B4 importada y aplicada DESPUÉS del prerregistro: queda cubierto, sin cheque.
  const pb4=(await pago(IDS.obraB,T.B4,11,1300,'FOLIO-B4'))[0].id;
  await flujo('APLICAR_PAGO',{obligacion_id:ob[T.B4],pago_id:pb4,importe:1300,clave_idempotencia:K(40),motivo:'TRANSFERENCIA FICTICIA POSTERIOR'});
  eq((await q('select estado,pago_id from public.control_prerregistros_cheque where trabajador_id=$1',[T.B4]))[0],{estado:'CUBIERTO_TRANSFERENCIA',pago_id:pb4},'prerregistro cubierto por la transferencia');
  eq(await S.crear&&(await q("select platinum_internal.prerregistro_cubrir($1) r",[ob[T.B4]]))[0].r.cubiertos,0,'prerregistro_cubrir es idempotente');
  // Sábado 13:00: lote del sábado.
  await reloj(75,'13:00');
  const prop=await pagos('PROPUESTA',{obra_id:IDS.obraB,semana:11,estado:''});
  const est=Object.fromEntries(prop.filas.map(f=>[f.trabajador_id,f.estado]));
  eq([est[IDS.trabB1],est[T.B2],est[T.B3],est[T.B4]],['TRANSFERENCIA_REGISTRADA','TRANSFERENCIA_REGISTRADA','ELEGIBLE_CONFIRMACION','TRANSFERENCIA_REGISTRADA'],'con banco o cubierto no es elegible; sin banco sí');
  await falla(pagos('CREAR',{obra_id:IDS.obraB,semana:11,ids:[T.B4],huella:prop.huella,clave_idempotencia:K(50),motivo:'LOTE FICTICIO DEL SABADO',confirmacion:'CREAR CHEQUES CONFIRMADOS'}),/no es elegible/,'B4 ya pagado por transferencia: sin cheque');
  const lote={obra_id:IDS.obraB,semana:11,ids:[T.B3],huella:prop.huella,clave_idempotencia:K(51),motivo:'LOTE FICTICIO DEL SABADO',confirmacion:'CREAR CHEQUES CONFIRMADOS'};
  eq((await pagos('CREAR',lote)).creados,1,'lote crea el cheque de B3');
  eq((await pagos('CREAR',lote)).repetida,true,'doble confirmación con la misma clave no duplica');
  const c3=(await q("select id,obligacion_id,lote_nomina_id is not null lote,origen_generacion,importe::numeric imp from public.cheques where trabajador_id=$1 and not eliminado",[T.B3]));
  eq([c3.length,c3[0].obligacion_id,c3[0].lote,c3[0].origen_generacion,Number(c3[0].imp)],[1,ob[T.B3],true,'CIERRE_NOI',1200],'un cheque ligado a la obligación');
  eq((await q('select estado,cheque_id,importe_confirmado::numeric c from public.control_prerregistros_cheque where trabajador_id=$1',[T.B3])).map(r=>[r.estado,r.cheque_id,Number(r.c)]),[['CHEQUE_CREADO',c3[0].id,1200]],'prerregistro enlazado al cheque con importe confirmado');
  eq([await cuenta(T.B4,"and semana='S11'"),await cuenta(IDS.trabB1,"and semana='S11'"),await cuenta(T.B2,"and semana='S11'")],[0,0,0],'nadie con transferencia recibe cheque');
  // Cancelar prerregistro: sólo PENDIENTE; idempotente.
  await sql("insert into public.control_prerregistros_cheque(id,obra_id,semana,trabajador_id,cierre_id,importe_provisional,fuente_provisional,operacion_id,motivo,creado_por,estado,cheque_id) values($1,$2,11,$3,$4,1,'{}',$5,'CASO FICTICIO PARA CANCELAR','"+S.USUARIOS.contadora.id+"','CANCELADO',null)".replace("'CANCELADO',null)","'PENDIENTE',null)"),[K(60),IDS.obraB,IDS.trabB1,cierreB,K(61)]);
  const can={obra_id:IDS.obraB,semana:11,ids:[K(60),(await q('select id from public.control_prerregistros_cheque where trabajador_id=$1',[T.B3]))[0].id],motivo:'YA NO COBRA POR CHEQUE',clave_idempotencia:K(62)};
  const rc=await pagos('CANCELAR_PRERREGISTRO',can);
  eq([rc.cancelados.length,rc.rechazados.map(x=>x.motivo)],[1,['CHEQUE_CREADO']],'cancela el pendiente; no el que ya tiene cheque');
  eq((await pagos('CANCELAR_PRERREGISTRO',can)).repetida,true,'cancelación idempotente');
 });
 eq((await env.huella()).hash,h0,'sonda revertida');

 // B4: una transferencia de FINIQUITO no cubre la nómina; una de concepto desconocido sí (cautela).
 await sonda(async()=>{
  await persona(T.A6,IDS.obraA,6);await respaldo(IDS.obraA,T.A6,10,'NOMINA',900);await obligacion(K(70),IDS.cierreA,IDS.versionA,IDS.obraA,T.A6,10,'NOMINA',900);
  await items(IDS.cierreA,[{trabajador_id:T.A6,numero:6,nombre:'PERSONA A6',tipo:'NOMINA',monto:900}]);
  await pago(IDS.obraA,T.A6,10,4100,'FOLIO-FIN-A6','FINIQUITO');
  let prop=await pagos('PROPUESTA',{obra_id:IDS.obraA,semana:10,estado:''});
  eq(prop.filas.find(f=>f.trabajador_id===T.A6).estado,'ELEGIBLE_CONFIRMACION','transferencia de finiquito no marca la nómina como pagada');
  eq((await pagos('CREAR',{obra_id:IDS.obraA,semana:10,ids:[T.A6],huella:prop.huella,clave_idempotencia:K(71),motivo:'LOTE FICTICIO CONCEPTO',confirmacion:'CREAR CHEQUES CONFIRMADOS'})).creados,1,'pagos_nomina_guardar distingue el concepto');
  eq((await q('select obligacion_id from public.cheques where trabajador_id=$1',[T.A6]))[0].obligacion_id,K(70),'lote liga obligacion_id');
 });
 await sonda(async()=>{
  await persona(T.A6,IDS.obraA,6);await respaldo(IDS.obraA,T.A6,10,'NOMINA',900);await obligacion(K(70),IDS.cierreA,IDS.versionA,IDS.obraA,T.A6,10,'NOMINA',900);
  await items(IDS.cierreA,[{trabajador_id:T.A6,numero:6,nombre:'PERSONA A6',tipo:'NOMINA',monto:900}]);
  await pago(IDS.obraA,T.A6,10,900,'FOLIO-NOM-A6',null);
  eq((await pagos('PROPUESTA',{obra_id:IDS.obraA,semana:10,estado:''})).filas.find(f=>f.trabajador_id===T.A6).estado,'TRANSFERENCIA_REGISTRADA','concepto desconocido cuenta como posible pago');
 });

 // 6/7. Creación manual controlada: contexto e importe inválidos, idempotencia, nómina sólo después del corte.
 await sonda(async()=>{
  await persona(T.A5,IDS.obraA,5,{estatus:'BAJA',baja:null,finiquito:4200});
  await obligacion(K(80),IDS.cierreA,IDS.versionA,IDS.obraA,T.A5,10,'FINIQUITO',4200);await respaldo(IDS.obraA,T.A5,10,'FINIQUITO',4200);
  const ctx={obra_id:IDS.obraA,semana:10,trabajador_id:T.A5,concepto:'FINIQUITO'};
  await falla(crear('PREPARAR',{...ctx,obra_id:IDS.obraC}),/Sin permiso/,'centro fuera de alcance');
  await falla(crear('PREPARAR',{...ctx,concepto:'OTRO'}),/Concepto inválido/,'concepto inválido');
  await falla(crear('PREPARAR',{...ctx,semana:60}),/Semana inválida/,'semana inválida');
  await falla(crear('PREPARAR',{...ctx,trabajador_id:K(99)}),/Trabajador inexistente/,'trabajador inexistente');
  await falla(crear('PREPARAR',{...ctx,trabajador_id:IDS.trabC1}),/no tiene obligación en este centro/,'persona de otro centro');
  await falla(crear('PREPARAR',{...ctx,importe:9999}),/no se captura/,'no se acepta importe tecleado');
  let r=await crear('PREPARAR',ctx);
  eq([r.puede_confirmar,r.importe,r.obligacion.id,r.bloqueos.length,r.puede_crear],[true,4200,K(80),0,true],'resumen autoritativo');
  ok(r.trabajador.id===T.A5&&r.periodo&&typeof r.fuente==='string'&&r.fuente_detalle&&r.huella&&Array.isArray(r.evidencia)&&r.ejercicio,'resumen con trabajador, periodo, fuente, evidencia y huella');
  eq([r.obligacion.tipo,r.obligacion.estado],['FINIQUITO','SIN_APLICAR'],'obligación con concepto y estado de pago');
  eq((await crear('PREPARAR',ctx,'consultaA')).puede_crear,false,'consulta prepara pero no crea');
  await falla(crear('CONFIRMAR',{...ctx,huella:r.huella,motivo:'CHEQUE FICTICIO MANUAL',operacion_id:K(81)},'consultaA'),/Sin permiso/,'consulta no confirma');
  await falla(crear('CONFIRMAR',{...ctx,huella:r.huella,motivo:'CHEQUE FICTICIO MANUAL',operacion_id:K(81)},'operadorA'),/administración o contabilidad/,'capturista no crea');
  await falla(crear('CONFIRMAR',{...ctx,huella:r.huella,motivo:'CHEQUE FICTICIO MANUAL'}),/identidad de operación/,'operacion_id obligatorio');
  await falla(crear('CONFIRMAR',{...ctx,huella:'otra',motivo:'CHEQUE FICTICIO MANUAL',operacion_id:K(81)}),/resumen cambió/,'huella distinta');
  await falla(crear('CONFIRMAR',{...ctx,huella:r.huella,motivo:'corto',operacion_id:K(81)}),/motivo/,'motivo obligatorio');
  const c1=await crear('CONFIRMAR',{...ctx,huella:r.huella,motivo:'CHEQUE FICTICIO MANUAL',operacion_id:K(81)});
  eq([c1.estado,c1.creado,c1.cheque.importe,c1.cheque.origen,c1.obligacion_id],['CREADO',true,4200,'OBLIGACION',K(80)],'cheque PENDIENTE ligado a su obligación');
  eq((await crear('CONFIRMAR',{...ctx,huella:r.huella,motivo:'CHEQUE FICTICIO MANUAL',operacion_id:K(81)})).repetida,true,'reintento idempotente');
  const c2=await crear('CONFIRMAR',{...ctx,huella:r.huella,motivo:'CHEQUE FICTICIO MANUAL',operacion_id:K(82)});
  eq([c2.estado,c2.creado,c2.cheque.id],['CHEQUE_EXISTENTE',false,c1.cheque.id],'otra operación devuelve el cheque activo');
  eq(await cuenta(T.A5),1,'un solo cheque activo');
  eq((await q('select obligacion_id from public.cheques where id=$1',[c1.cheque.id]))[0].obligacion_id,K(80),'obligacion_id guardado');
 });
 await sonda(async()=>{
  await persona(T.A5,IDS.obraA,5,{estatus:'BAJA',finiquito:4200});await obligacion(K(80),IDS.cierreA,IDS.versionA,IDS.obraA,T.A5,10,'FINIQUITO',4200);
  const ctx={obra_id:IDS.obraA,semana:10,trabajador_id:T.A5,concepto:'FINIQUITO'};
  const cod=async()=>(await crear('PREPARAR',ctx)).bloqueos.map(b=>b.codigo);
  await respaldo(IDS.obraA,T.A5,10,'FINIQUITO',4200,'DIFERENCIA');ok((await cod()).includes('RESPALDO_NO_COINCIDE'),'respaldo sin conciliar bloquea');
  ok((await crear('PREPARAR',ctx)).bloqueos.every(b=>b.motivo&&b.codigo),'cada bloqueo trae código y motivo legible');
  await falla(crear('CONFIRMAR',{...ctx,huella:'x',motivo:'CHEQUE FICTICIO MANUAL',operacion_id:K(83)}),/NOI o recibo individual/,'confirmar con bloqueo se rechaza');
  await respaldo(IDS.obraA,T.A5,10,'FINIQUITO',4300);ok((await cod()).includes('IMPORTE_DISTINTO_OBLIGACION'),'importe distinto de la obligación');
  await respaldo(IDS.obraA,T.A5,10,'FINIQUITO',4200);await sql('update public.control_obligaciones_pago set importe=0 where id=$1',[K(80)]);
  ok((await cod()).includes('IMPORTE_CERO'),'obligación cero no paga');
  await sql('update public.control_obligaciones_pago set importe=4200 where id=$1',[K(80)]);await pago(IDS.obraA,T.A5,10,4200,'FOLIO-FIN-A5','FINIQUITO');
  ok((await cod()).includes('TRANSFERENCIA_REGISTRADA'),'transferencia existente bloquea');
  eq(await cuenta(T.A5),0,'ningún cheque creado con bloqueos');
 });
 await sonda(async()=>{
  await persona(T.A6,IDS.obraA,6);await respaldo(IDS.obraA,T.A6,10,'NOMINA',900);await obligacion(K(70),IDS.cierreA,IDS.versionA,IDS.obraA,T.A6,10,'NOMINA',900);
  await items(IDS.cierreA,[{trabajador_id:T.A6,numero:6,nombre:'PERSONA A6',tipo:'NOMINA',monto:900}]);
  const ctx={obra_id:IDS.obraA,semana:10,trabajador_id:T.A6,concepto:'NOMINA'};
  await reloj(67,'18:00');
  ok((await crear('PREPARAR',ctx)).bloqueos.some(b=>b.codigo==='ANTES_DEL_CORTE'),'nómina manual: no antes del sábado 12:00');
  await reloj(68,'13:00');
  const r=await crear('PREPARAR',ctx);eq([r.puede_confirmar,r.importe],[true,900],'después del corte se puede crear');
  const c=await crear('CONFIRMAR',{...ctx,huella:r.huella,motivo:'PERSONA SIN CUENTA, CREACION MANUAL',operacion_id:K(84)});
  const fila=(await q('select obligacion_id,lote_nomina_id,origen_generacion,tipo_pago from public.cheques where id=$1',[c.cheque.id]))[0];
  eq([fila.obligacion_id,!!fila.lote_nomina_id,fila.origen_generacion,fila.tipo_pago],[K(70),true,'OBLIGACION','CHEQUE'],'nómina manual: lote de una persona validado por el trigger');
  eq((await crear('CONFIRMAR',{...ctx,huella:r.huella,motivo:'PERSONA SIN CUENTA, CREACION MANUAL',operacion_id:K(84)})).repetida,true,'reintento idempotente');
  eq(await cuenta(T.A6),1,'un solo cheque');
 });

 // 2. Baja sin servicio con importe cero: sin obligación positiva ni cheque; B8 en transferencias.
 await sonda(async()=>{
  const anio=Number((await q("select extract(year from $1::date+63)::int a",[base]))[0].a);
  await persona(T.A7,IDS.obraA,7,{estatus:'BAJA',finiquito:0});await persona(T.A8,IDS.obraA,8,{estatus:'BAJA',finiquito:3000});
  await sql(`update public.trabajadores set fecha_baja=$2::date+65 where id=any($1)`,[[T.A7,T.A8],base]);
  for(const t of [T.A7,T.A8])await sql(`insert into public.control_altas_bajas_cortas(obra_id,trabajador_id,anio,semana,estado_servicio,fecha_alta_base,fecha_baja_base,fuente) values($1,$2,$3,10,'SIN_SERVICIO_CONFIRMADO',$4::date+63,$4::date+65,'PRUEBA')`,[IDS.obraA,t,anio,base]);
  await items(IDS.cierreA,[{trabajador_id:T.A7,numero:7,nombre:'PERSONA A7',tipo:'NOMINA',monto:0}]);
  await obligacion(K(90),IDS.cierreA,IDS.versionA,IDS.obraA,T.A7,10,'NOMINA',0);await respaldo(IDS.obraA,T.A7,10,'NOMINA',0);
  const p=await pagos('PENDIENTES',{obra_id:IDS.obraA,semana:10,trabajador_id:T.A7,solo_sin_pago:false});
  eq([p.filas[0].estado,p.filas[0].puede_prerregistrar,p.filas[0].motivo_prerregistro],['SIN_SERVICIO_O_EN_REVISION',false,'SIN_SERVICIO'],'sin servicio no se prerregistra');
  eq((await pagos('PRERREGISTRAR',{obra_id:IDS.obraA,semana:10,ids:[T.A7],motivo:'INTENTO SIN SERVICIO',clave_idempotencia:K(91)})).rechazados.map(x=>x.motivo),['SIN_SERVICIO'],'PRERREGISTRAR lo rechaza');
  const r=await crear('PREPARAR',{obra_id:IDS.obraA,semana:10,trabajador_id:T.A7,concepto:'NOMINA'});
  ok(r.bloqueos.some(b=>b.codigo==='SIN_SERVICIO')&&!r.puede_confirmar,'creación manual bloqueada');
  await falla(crear('CONFIRMAR',{obra_id:IDS.obraA,semana:10,trabajador_id:T.A7,concepto:'NOMINA',huella:r.huella,motivo:'INTENTO SIN SERVICIO',operacion_id:K(92)}),/sin servicio/i,'confirmar rechazado');
  eq((await crear('PREPARAR',{obra_id:IDS.obraA,semana:10,trabajador_id:T.A7,concepto:'FINIQUITO'})).bloqueos.map(b=>b.codigo),['SIN_OBLIGACION'],'sin obligación de finiquito');
  await falla(q('select platinum_internal.baja_cheque_validar($1,$2,10,0)',[IDS.obraA,T.A7]),/sin servicio/i,'la baja no crea cheque sin servicio');
  // A8: finiquito positivo heredado y reclasificado sin servicio: ni transferencia ni cheque.
  await obligacion(K(93),IDS.cierreA,IDS.versionA,IDS.obraA,T.A8,10,'FINIQUITO',3000);await respaldo(IDS.obraA,T.A8,10,'FINIQUITO',3000);
  const p8=(await pago(IDS.obraA,T.A8,10,3000,'FOLIO-A8','FINIQUITO'))[0].id;
  // Nómina positiva sellada antes de clasificar el servicio: el comprobante bancario no se aplica.
  await obligacion(K(95),IDS.cierreA,IDS.versionA,IDS.obraA,T.A8,10,'NOMINA',800);await respaldo(IDS.obraA,T.A8,10,'NOMINA',800);
  const p8n=(await pago(IDS.obraA,T.A8,10,800,'FOLIO-A8N','NOMINA'))[0].id;
  await falla(flujo('APLICAR_PAGO',{obligacion_id:K(95),pago_id:p8n,importe:800,clave_idempotencia:K(94),motivo:'TRANSFERENCIA SIN SERVICIO'},'admin'),/sin servicio/i,'B8: aplicación bancaria rechazada');
  await falla(flujo('TRANSFERIR_FINIQUITO',{trabajador_id:T.A8,semana:10,pago_id:p8,motivo:'TRANSFERENCIA SIN SERVICIO',confirmacion:'CONFIRMAR TRANSFERENCIA'}),/sin servicio/i,'B8: excepción de transferencia rechazada');
  eq([await cuenta(T.A7),await cuenta(T.A8)],[0,0],'ningún cheque para la baja sin servicio');
 });

 // B9: transferir_finiquito idempotente ante reintento.
 await sonda(async()=>{
  const pa4=(await pago(IDS.obraA,IDS.trabA4,10,5000,'FOLIO-FIN-A4','FINIQUITO'))[0].id;
  const d={trabajador_id:IDS.trabA4,semana:10,pago_id:pa4,motivo:'FINIQUITO PAGADO POR TRANSFERENCIA',confirmacion:'CONFIRMAR TRANSFERENCIA'};
  const t1=await flujo('TRANSFERIR_FINIQUITO',d);eq([t1.estado,t1.cheque_anulado_id],['CONCILIADO_BANCO',IDS.Q3],'excepción conciliada y cheque pendiente retirado');
  const t2=await flujo('TRANSFERIR_FINIQUITO',d);eq([t2.repetida,t2.registro_id],[true,t1.registro_id],'reintento devuelve el mismo registro');
  eq(Number((await q('select count(*) n from public.control_pago_aplicaciones where obligacion_id=$1 and retirado_en is null',[IDS.obligA4]))[0].n),1,'una sola aplicación');
 });

 // B5: NOI de finiquito no sobrescribe una corrección manual ni crea cheque si ya hay transferencia.
 await sonda(async()=>{
  for(const [t,no] of [[T.A9,9],[T.A10,10],[T.A11,11]]){await persona(t,IDS.obraA,no,{estatus:'BAJA',finiquito:2500});}
  const noi=async(t,m)=>(await sql(`insert into public.control_conciliacion_noi(cierre_id,obra_id,trabajador_id,tipo_calculo,monto_noi,trabajador_numero,trabajador_nombre) values($1,$2,$3,'FINIQUITO',$4,9,'PERSONA FICTICIA') returning id,cheque_id`,[IDS.cierreA,IDS.obraA,t,m])).rows;
  await obligacion(K(100),IDS.cierreA,IDS.versionA,IDS.obraA,T.A9,10,'FINIQUITO',2500);
  const n9=(await noi(T.A9,2500))[0];
  const ch9=(await q('select id,obligacion_id,importe::numeric i,updated_at from public.cheques where id=$1',[n9.cheque_id]))[0];
  eq([ch9.obligacion_id,Number(ch9.i)],[K(100),2500],'el NOI crea el cheque de finiquito ligado a la obligación');
  await rpc('control_corregir_importe_cheque',{p_id:ch9.id,p_anterior:2500,p_nuevo:2450,p_version:ch9.updated_at,p_motivo:'CORRECCION MANUAL FICTICIA',p_confirmado:true},'contadora');
  await sql('update public.control_conciliacion_noi set monto_noi=2600 where id=$1',[n9.id]);
  eq(Number((await q('select importe from public.cheques where id=$1',[ch9.id]))[0].importe),2450,'la corrección manual se conserva');
  const n10=(await noi(T.A10,2500))[0];await sql('update public.control_conciliacion_noi set monto_noi=2550 where id=$1',[n10.id]);
  eq(Number((await q('select importe from public.cheques where id=$1',[n10.cheque_id]))[0].importe),2550,'sin corrección manual el NOI actualiza el pendiente');
  await pago(IDS.obraA,T.A11,10,2500,'FOLIO-FIN-A11','FINIQUITO');
  const n11=(await noi(T.A11,2500))[0];eq([n11.cheque_id,await cuenta(T.A11)],[null,0],'con transferencia del finiquito importada no se crea cheque');
  eq((await q('select platinum_internal.finiquito_transferencias($1,$2,10) t',[IDS.obraA,T.A11]))[0].t.length,1,'la baja ve la transferencia importada');
  await falla(q('select platinum_internal.baja_cheque_validar($1,$2,10,2500)',[IDS.obraA,T.A11]),/transferencia de finiquito importada/,'la baja no crea cheque duplicado');
 });

 // Baja y finiquito ejecutando la copia viva parchada (stubs de igual firma sólo para calendario y prestaciones).
 {const f=(await q('select ($1::date+65)::text f',[base]))[0].f,iniLarga=(await q('select ($1::date-60)::text i',[base]))[0].i,iniCorta=(await q('select ($1::date+63)::text i',[base]))[0].i;
  const anio=Number((await q("select extract(year from $1::date+63)::int a",[base]))[0].a);
  const alta=(id,no,ini)=>sql(`insert into public.trabajadores(id,obra_id,no_trab,nombres,primer_apellido,contratista,estatus,fecha_alta,periodo_pago,sd) values($1,$2,$3::int,'PERSONA FICTICIA '||$3::text,'PRUEBA','CONTRATISTA FICTICIO','ACTIVO',$4::date,'SEMANAL',300)`,[id,IDS.obraA,no,ini]);
  const paso=async(t,ini,neto,destino,op,{manual=null,dias=10}={})=>{const ctx=await rpc('prueba_baja_finiquito',{p_accion:'CONTEXTO',p:{obra_id:IDS.obraA,trabajador_id:t,fecha:f,operacion_id:op}},'contadora');
   const datos={obra_id:IDS.obraA,trabajador_id:t,fecha:f,operacion_id:op,motivo:'RENUNCIA VOLUNTARIA',detalle:'',referencia:manual!=null?'REF-FICTICIA':'',destino,firma:ctx.firma,
    confirmar_neto:manual!=null,calculo:{monto_aplicado:neto,monto_modelo:neto,trabajador_id:t,obra_id:IDS.obraA,periodo:f,
     entradas:{fecha_calculo:f,fecha_antiguedad:ini,sd:300,faltas_aguinaldo:0,dias_aguinaldo:dias,dias_anio:4,dias_salario_pendiente:3,fuente_prestaciones:{firma:'pf-sintetica'},...(manual!=null?{noi_manual:manual}:{})},
     resultado:{isr:0,aguinaldo:0,vacaciones:0,prima_vacacional:0,salarios_pendientes:0,infonavit:0,fonacot:0}},
    entradas_papel:{fecha_baja:f,fecha_alta:ini,sd:300,credito:0,dias_aguinaldo:dias,dias_vacaciones:4,dias_pendientes:3,fuente_prestaciones:{firma:'pf-sintetica'},aguinaldo_acreditado:0,exento_ag_usado:0,
     prueba_esperado:{d001:0,neto_con_credito:neto,aguinaldo:0,vacaciones:0,prima:0,salarios:0}}};
   return {ctx,datos,confirmar:()=>rpc('prueba_baja_finiquito',{p_accion:'CONFIRMAR',p:datos},'contadora')};};
  // Destino CHEQUE: un solo cheque FINIQUITO, ligado a su obligación y con origen BAJA_FINIQUITO; el reintento lo recupera.
  await sonda(async()=>{
   await alta(T.A12,12,iniLarga);await obligacion(K(110),IDS.cierreA,IDS.versionA,IDS.obraA,T.A12,10,'FINIQUITO',2000);
   const b=await paso(T.A12,iniLarga,2000,'CHEQUE',K(111));
   eq(b.ctx.transferencias_finiquito.length,0,'contexto de la baja sin transferencias importadas');
   const r=await b.confirmar();ok(r.estado==='REGISTRADA'&&r.cheque_id,'baja registrada con cheque pendiente');
   const ch=await q("select tipo_pago,origen_generacion,obligacion_id,estatus,importe::numeric i,semana from public.cheques where trabajador_id=$1 and not eliminado and estatus<>'CANCELADO'",[T.A12]);
   eq(ch.map(c=>[c.tipo_pago,c.origen_generacion,c.obligacion_id,c.estatus,Number(c.i),c.semana]),[['FINIQUITO','BAJA_FINIQUITO',K(110),'PENDIENTE',2000,'S10']],'un solo cheque FINIQUITO, ligado y con origen BAJA_FINIQUITO');
   eq((await b.confirmar()).recuperada,true,'el reintento de la misma operación no crea otro cheque');
   eq(await cuenta(T.A12),1,'sigue un solo cheque');
  });
  // Transferencia de finiquito ya importada: no se crea cheque; gestión posterior sí registra la baja.
  await sonda(async()=>{
   await alta(T.A13,13,iniLarga);await pago(IDS.obraA,T.A13,10,2000,'FOLIO-FIN-A13','FINIQUITO');
   const b=await paso(T.A13,iniLarga,2000,'CHEQUE',K(112));
   eq(b.ctx.transferencias_finiquito.map(x=>[Number(x.importe),x.concepto]),[[2000,'FINIQUITO']],'el contexto de la baja muestra la transferencia importada');
   await falla(b.confirmar(),/transferencia de finiquito importada/,'con transferencia importada la baja no crea cheque');
   const g=await paso(T.A13,iniLarga,2000,'GESTION_POSTERIOR',K(113));const r=await g.confirmar();
   ok(r.estado==='REGISTRADA'&&!r.cheque_id,'gestión posterior registra la baja sin cheque');eq(await cuenta(T.A13),0,'ningún cheque');
  });
  // Baja sin servicio con cálculo cero: sin cheque ni obligación de pago.
  await sonda(async()=>{
   await alta(T.A14,14,iniCorta);
   await sql(`insert into public.control_altas_bajas_cortas(obra_id,trabajador_id,anio,semana,estado_servicio,fecha_alta_base,fecha_baja_base,fuente) values($1,$2,$3,10,'SIN_SERVICIO_CONFIRMADO',$4::date,$5::date,'PRUEBA')`,[IDS.obraA,T.A14,anio,iniCorta,f]);
   const dias=2;
   await falla((await paso(T.A14,iniCorta,900,'CHEQUE',K(114),{manual:900,dias})).confirmar(),/neto cero|sin servicio/i,'sin servicio con importe positivo se rechaza');
   const r=await (await paso(T.A14,iniCorta,0,'SIN_PAGO',K(115),{manual:0,dias})).confirmar();
   eq([r.estado,r.destino,r.cheque_id??null,r.servicio],['REGISTRADA','SIN_PAGO',null,'SIN_SERVICIO_CONFIRMADO'],'baja sin servicio en cero registrada sin pago');
   eq([await cuenta(T.A14),Number((await q('select count(*) n from public.control_obligaciones_pago where trabajador_id=$1 and importe>0',[T.A14]))[0].n)],[0,0],'sin cheque ni obligación de pago');
   eq(Number((await q("select monto_finiquito from public.trabajadores where id=$1",[T.A14]))[0].monto_finiquito),0,'finiquito en cero en la ficha');
  });
 }
 // Migración idempotente y reversión exacta.
 const antes=await env.md5('platinum_internal.pagos_rpc(text,jsonb)');
 await env.db.exec(fs.readFileSync(S.M1,'utf8'));
 eq(await env.md5('platinum_internal.pagos_rpc(text,jsonb)'),antes,'reaplicar la migración no cambia nada');
 eq(await env.md5(BAJA),(await q('select md5_nuevo from platinum_internal.migracion_respaldo_funciones where firma=$1',[BAJA]))[0].md5_nuevo,'segunda aplicación: la baja queda igual (YA_APLICADA)');
 await env.db.exec(fs.readFileSync(require('node:path').join(require('./soporte_cheques_pg.cjs').PAQUETE,'reversiones/20261207110000_cheques_obligaciones_prerregistro_reversion.sql'),'utf8'));
 eq([await env.md5('platinum_internal.pagos_rpc(text,jsonb)'),await env.md5('platinum_internal.pagos_revision(uuid,integer)'),await env.md5('public.control_preparar_medio_pago()')],
  ['240d455125bfbf91fc4dca8f02e2dd84','a98f24da298113f6292a2722c6afe993','2b93f47261987fb6d3ffd2fde109a038'],'la reversión restaura el md5 de producción');
 eq(await env.md5(BAJA),BAJA_MD5,'la reversión devuelve el md5 vivo de la baja');
 eq((await q("select count(*)::int n from pg_trigger where tgname in('zz_prerregistro_cubrir','a0_sin_servicio_banco')"))[0].n,0,'triggers retirados');
 await env.db.exec(fs.readFileSync(S.M1,'utf8'));
 eq(await env.md5('platinum_internal.pagos_rpc(text,jsonb)'),antes,'se puede volver a aplicar tras revertir');
 console.log(`PASS obligaciones y prerregistro de cheques: ${n} comprobaciones (agente 3 ${env.agente3?'aplicado':'simulado'}; datos sintéticos).`);
 }finally{await env.cerrar();}
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
