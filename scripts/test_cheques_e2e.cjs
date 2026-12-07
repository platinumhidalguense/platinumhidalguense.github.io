// Pruebas de interfaz extremo a extremo del flujo de cheques (agente 4, 2026-12-07). Clics y teclado en la aplicación real
// (Chromium) contra la base PGlite del agente 3; verificación por SQL en esa base. Sin red y sin datos personales: todo es
// sintético (scripts/soporte_cheques_pg.cjs + semillas de este archivo). Archivo público: no contiene SQL de producción.
// Uso:
//   node scripts/test_cheques_e2e.cjs                 todas las pruebas (código de salida 1 si alguna falla)
//   node scripts/test_cheques_e2e.cjs --linea-base    igual, pero siempre sale con 0 (documenta fallas conocidas)
//   node scripts/test_cheques_e2e.cjs --solo=P08,P11  sólo esas pruebas      --existentes  incluye P14 (suites previas)
//   CHEQUES_E2E_REF=HEAD ...                          arma la página con las fuentes de HEAD (sin cambios en curso)
//   CHEQUES_E2E_MIGRACIONES=ninguna|todas|agente3,...  migraciones privadas aplicadas a cada base (por omisión: todas)
// Resultado JSON en tmp/cheques_e2e/ (ignorado por git).
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const E=require('./soporte_cheques_e2e.cjs');
const pw=E.requerir('cheques e2e');
const ARGS=process.argv.slice(2),LINEA_BASE=ARGS.includes('--linea-base'),EXISTENTES=ARGS.includes('--existentes');
const SOLO=((ARGS.find(a=>a.startsWith('--solo='))||'').slice(7)).split(',').filter(Boolean);
const LIMITE=+process.env.CHEQUES_E2E_LIMITE_MS||900000,POR_PRUEBA=+process.env.CHEQUES_E2E_PRUEBA_MS||120000;
const MIGRACIONES=E.migracionesPorOmision();
const {IDS}=E;

// ---------------------------------------------------------------- semillas sintéticas
const X={trabA5:'7a000000-0000-4000-8000-0000000000a5',trabA6:'7a000000-0000-4000-8000-0000000000a6',trabA7:'7a000000-0000-4000-8000-0000000000a7',
 trabA10:'7a000000-0000-4000-8000-0000000000aa',obligA5:'b1000000-0000-4000-8000-0000000000a5',obligA6:'b1000000-0000-4000-8000-0000000000a6',
 pagoA1:'f1000000-0000-4000-8000-000000000011',pagoA5:'f1000000-0000-4000-8000-000000000015',Q8:'ce000000-0000-4000-8000-000000000008',Q9:'ce000000-0000-4000-8000-000000000009'};
const BASE=`(select semana_base from public.obras where id='${IDS.obraA}')`;
const SEMILLA_PERSONAS=`
insert into public.trabajadores(id,obra_id,no_trab,nombres,primer_apellido,contratista,estatus,fecha_alta,fecha_baja,monto_finiquito,periodo_pago,forma_pago,cuenta)
 select x.id::uuid,'${IDS.obraA}',x.n,x.nom,'FICTICIA','CONTRATISTA FICTICIO',x.st,b-30,case when x.st='BAJA' then b+65 end,x.fin,'SEMANAL','CHEQUE',null from (select ${BASE} b) p,(values
 ('${X.trabA5}',5,'PERSONA A5','ACTIVO',null::numeric),('${X.trabA6}',6,'PERSONA A6','BAJA',3200),('${X.trabA7}',7,'PERSONA A7','BAJA',0),('${X.trabA10}',10,'PERSONA A10','ACTIVO',null)) x(id,n,nom,st,fin);
insert into public.control_obligaciones_pago(id,cierre_origen,cierre_id,version_id,obra_id,trabajador_id,semana,tipo,numero,nombre,contratista,importe,metodo) values
 ('${X.obligA5}','${IDS.cierreA}','${IDS.cierreA}','${IDS.versionA}','${IDS.obraA}','${X.trabA5}',10,'NOMINA',5,'PERSONA A5 FICTICIA','CONTRATISTA FICTICIO',1650,'CHEQUE'),
 ('${X.obligA6}','${IDS.cierreA}','${IDS.cierreA}','${IDS.versionA}','${IDS.obraA}','${X.trabA6}',10,'FINIQUITO',6,'PERSONA A6 FICTICIA','CONTRATISTA FICTICIO',3200,'CHEQUE');
insert into platinum_internal.prueba_respaldo(obra_id,trabajador_id,semana,tipo,neto) values
 ('${IDS.obraA}','${X.trabA5}',10,'NOMINA',1650),('${IDS.obraA}','${X.trabA6}',10,'FINIQUITO',3200),('${IDS.obraA}','${X.trabA7}',10,'FINIQUITO',0);`;
// Muchos cheques históricos (S1..S8) para filtros, conteos y paginación; dos contratistas de nombre parecido.
const SEMILLA_HISTORICO=`
insert into public.trabajadores(id,obra_id,no_trab,nombres,primer_apellido,contratista,estatus,fecha_alta,periodo_pago,forma_pago)
 select ('7b000000-0000-4000-8000-'||lpad(to_hex(i),12,'0'))::uuid,'${IDS.obraA}',100+i,'PERSONA H'||i,'FICTICIA',case when i%2=0 then 'CONTRATISTA UNO' else 'CONTRATISTA UNO B' end,'ACTIVO',${BASE}-90,'SEMANAL','CHEQUE' from generate_series(1,20) i;
insert into public.cheques(id,obra_id,trabajador_id,no_trab,contratista,nombre,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,observaciones,creado_por,origen_generacion)
 select ('cf000000-0000-4000-8000-'||lpad(to_hex(i*100+s),12,'0'))::uuid,'${IDS.obraA}',('7b000000-0000-4000-8000-'||lpad(to_hex(i),12,'0'))::uuid,100+i,
  case when i%2=0 then 'CONTRATISTA UNO' else 'CONTRATISTA UNO B' end,'FICTICIA PERSONA H'||i,'S'||s,'S'||s,1000+i,'CHEQUE',lpad((20000+i*100+s)::text,7,'0'),(20000+i*100+s)::text,
  case when s<8 then 'ENTREGADO' else 'EXPEDIDO' end,'HISTORICO FICTICIO','semilla@ficticio.test','MANUAL'
 from generate_series(1,20) i,generate_series(1,8) s;
insert into public.trabajadores(id,obra_id,no_trab,nombres,primer_apellido,contratista,estatus,fecha_alta,periodo_pago,forma_pago)
 select ('7c000000-0000-4000-8000-00000000000'||i)::uuid,'${IDS.obraA}',200+i,'PERSONA GEMELA','FICTICIA','CONTRATISTA FICTICIO','ACTIVO',${BASE}-90,'SEMANAL','CHEQUE' from generate_series(1,2) i;
insert into public.cheques(id,obra_id,trabajador_id,no_trab,contratista,nombre,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,observaciones,creado_por,origen_generacion)
 select ('cd000000-0000-4000-8000-00000000000'||i)::uuid,'${IDS.obraA}',('7c000000-0000-4000-8000-00000000000'||i)::uuid,200+i,'CONTRATISTA FICTICIO','FICTICIA PERSONA GEMELA','S8','S8',1200,'CHEQUE',
  '00300'||i,'300'||i,'EXPEDIDO','GEMELOS FICTICIOS','semilla@ficticio.test','MANUAL' from generate_series(1,2) i;`;
const SEMILLA_EXPEDIDO_PAGADO=`
insert into public.cheques(id,obra_id,trabajador_id,no_trab,contratista,nombre,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,observaciones,creado_por,cierre_id,origen_generacion)
 values('${X.Q9}','${IDS.obraA}','${IDS.trabA3}',3,'CONTRATISTA FICTICIO','PERSONA A3 FICTICIA','S10','S10',2000,'CHEQUE','0001009','109','EXPEDIDO','EXPEDIDO ANTES DE IMPORTAR BANCO','semilla@ficticio.test','${IDS.cierreA}','CIERRE_NOI');`;
const SEMILLA_HISTORICO_EXPEDIDO=`
insert into public.cheques(id,obra_id,trabajador_id,no_trab,contratista,nombre,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,observaciones,creado_por,origen_generacion)
 values('${X.Q8}','${IDS.obraA}','${IDS.trabA1}',1,'CONTRATISTA FICTICIO','PERSONA A1 FICTICIA','S5','S5',1500,'CHEQUE','0000505','55','EXPEDIDO','HISTORICO FICTICIO','semilla@ficticio.test','MANUAL');`;

// ---------------------------------------------------------------- utilidades de verificación e interfaz
const esperar=ms=>new Promise(r=>setTimeout(r,ms));
// Texto de un elemento sin esperar a que exista ('' si no está).
const txt=async(h,sel)=>{const e=await h.page.$(sel);return e?((await e.textContent())||'').trim():'';};
async function hasta(fn,ms=15000,cada=100){const lim=Date.now()+ms;let ult;while(Date.now()<lim){try{ult=await fn();if(ult)return ult;}catch(e){ult=null;}await esperar(cada);}return ult;}
const TRAZA=!!process.env.CHEQUES_E2E_TRAZA;
function verificador(id){
 const checks=[],t0=Date.now();
 const reg=c=>{c.ms=Date.now()-t0;checks.push(c);if(TRAZA)console.log(`   · ${id} +${c.ms} ms ${c.ok?'ok':'✗'} ${c.paso}`);};
 return {checks,
  ok(cond,{paso,esperado,obtenido,evidencia}){reg({ok:!!cond,paso,esperado,obtenido:cond?undefined:obtenido,evidencia:cond?undefined:evidencia});return !!cond;},
  falla(paso,esperado,obtenido,evidencia){reg({ok:false,paso,esperado,obtenido,evidencia});}};
}
const activos=(h,where,params=[])=>h.sql(`select id,estatus,importe::text,num_cheque,consecutivo,eliminado,tipo_pago,semana,reemplaza_cheque_id from public.cheques where not eliminado and estatus<>'CANCELADO' and ${where} order by id`,params).then(r=>r.rows);
const cheque=(h,id)=>h.sql('select * from public.cheques where id=$1',[id]).then(r=>r.rows[0]);
const tieneObligacionId=async h=>(await h.contrato()).cheques.has('obligacion_id');
async function toastsDesde(h,n){return (await h.toasts()).slice(n);}
async function nToasts(h){return (await h.toasts()).length;}
async function evidencia(h,extra=''){const t=(await h.toasts()).slice(-2).map(x=>x.texto.slice(0,140));return [extra,...h.ultimas(3),...t.map(x=>'toast: '+x),...h.errores.slice(-2).map(e=>'pageerror: '+e)].filter(Boolean).join(' | ');}
// Gestión de cheques
const filaSel=id=>`#gq-tbody tr[data-cheque="${id}"]`;
async function menuFila(h,id,opcion){
 await h.page.click(`${filaSel(id)} [data-gq="fila-menu"]`);
 const item=h.page.locator('#gq-menu [role="menuitem"]',{hasText:opcion});
 if(!await item.count()){const hay=await h.page.$$eval('#gq-menu [role="menuitem"]',b=>b.map(x=>x.textContent.trim()+(x.disabled?' (deshabilitado)':'')));await h.page.keyboard.press('Escape');return {ok:false,opciones:hay};}
 if(await item.first().isDisabled()){await h.page.keyboard.press('Escape');return {ok:false,opciones:['deshabilitado: '+opcion]};}
 await item.first().click();return {ok:true};
}
async function corregirFolios(h,id,numero,consecutivo,{doble=false}={}){
 const m=await menuFila(h,id,'Corregir folios');if(!m.ok)return {abierto:false,opciones:m.opciones};
 await h.page.waitForSelector('#gf-numero');
 await h.page.fill('#gf-numero',numero);await h.page.press('#gf-numero','Tab');
 await h.page.fill('#gf-consecutivo',consecutivo);
 const n0=await nToasts(h);
 if(doble)await h.page.dblclick('#gf-guardar');else await h.page.click('#gf-guardar');
 await hasta(async()=>!(await h.page.$('#gf-guardar'))||(await txt(h,'#gf-error'))||(await nToasts(h))>n0,10000);
 await esperar(300);
 const error=await txt(h,'#gf-error');
 return {abierto:true,cerrado:!(await h.page.$('#gf-guardar')),error,toasts:await toastsDesde(h,n0)};
}
async function cerrarModales(h){await h.page.evaluate(()=>{try{closeModal(true);}catch(e){}});}
async function nuevoCheque(h,{nombre,tipo='CHEQUE'}){
 const n0=await nToasts(h);
 await h.page.click('[data-gq="nuevo"]');
 await h.page.waitForSelector('#c-nombre',{timeout:30000});
 await h.page.fill('#c-nombre',nombre);await h.page.press('#c-nombre','Tab');
 if(tipo!=='CHEQUE')await h.page.selectOption('#c-tipo',tipo);
 await hasta(async()=>(await h.page.inputValue('#f-c-importe').catch(()=>''))||(await toastsDesde(h,n0)).some(t=>/err/.test(t.clase)),8000);
 const n1=await nToasts(h);
 await h.page.click('#c-save');
 await hasta(async()=>!(await h.page.$('#c-save'))||(await nToasts(h))>n1,15000);
 await esperar(300);
 const abierto=!!(await h.page.$('#c-save'));if(abierto)await cerrarModales(h);
 return {guardado:!abierto,toasts:await toastsDesde(h,n0)};
}
async function abrirCaptura(h,id){await h.page.click(`${filaSel(id)} [data-gq="captura"]`);await h.page.waitForSelector('#c-save',{timeout:30000});}
// Invariantes globales (se revisan al final de cada prueba): ≤1 cheque activo por obligación y nunca cheque activo +
// transferencia exitosa aplicada a la misma obligación.
async function invariantes(h,v,{ignorarCheques=[]}={}){
 const porObligacion=(await tieneObligacionId(h))?
  `select obligacion_id::text k,count(*)::int n from public.cheques where obligacion_id is not null and not eliminado and estatus<>'CANCELADO' group by 1 having count(*)>1`:
  `select o.id::text k,count(*)::int n from public.control_obligaciones_pago o join public.cheques q on q.obra_id=o.obra_id and q.trabajador_id=o.trabajador_id and public.norm_semana(q.semana)=o.semana
    and q.tipo_pago=case when o.tipo='FINIQUITO' then 'FINIQUITO' else 'CHEQUE' end and not q.eliminado and q.estatus<>'CANCELADO' where o.vigente group by 1 having count(*)>1`;
 const dup=(await h.sql(porObligacion)).rows;
 v.ok(!dup.length,{paso:'invariante',esperado:'≤1 cheque activo por obligación',obtenido:JSON.stringify(dup)});
 const doble=(await h.sql(`select o.id::text obligacion,q.id::text cheque from public.control_obligaciones_pago o
  join public.control_pago_aplicaciones a on a.obligacion_id=o.id and a.retirado_en is null join public.control_evidencias_pago e on e.id=a.evidencia_id and e.pago_id is not null
  join public.cheques q on q.obra_id=o.obra_id and q.trabajador_id=o.trabajador_id and public.norm_semana(q.semana)=o.semana and q.tipo_pago=case when o.tipo='FINIQUITO' then 'FINIQUITO' else 'CHEQUE' end
   and not q.eliminado and q.estatus<>'CANCELADO'`)).rows.filter(r=>!ignorarCheques.includes(r.cheque));
 v.ok(!doble.length,{paso:'invariante',esperado:'ninguna obligación con cheque activo y transferencia exitosa aplicada',obtenido:JSON.stringify(doble)});
 v.ok(!h.errores.length,{paso:'invariante',esperado:'sin errores de JavaScript en la página',obtenido:h.errores.slice(0,3).join(' | ')});
}
// Contrato: función pública presente.
async function exigeFuncion(h,v,nombre,paso){const c=await h.contrato();return v.ok(c.funciones.has(nombre),{paso,esperado:`RPC public.${nombre} disponible`,obtenido:'no existe en la base local'});}

// ---------------------------------------------------------------- pruebas
const PRUEBAS=[
 {id:'P00',nombre:'Arnés: sesión, centro y gestión de cheques con RLS por perfil',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});
  await h.entrar();await h.abrirGestionCheques();
  const ids=(await h.filasGestion()).map(f=>f.id).sort();
  const esperados=[IDS.Q1,IDS.Q2,IDS.Q3,IDS.Q6,IDS.Q7].sort();
  v.ok(JSON.stringify(ids)===JSON.stringify(esperados),{paso:'operadorA abre centro A → gestión',esperado:'Q1,Q2,Q3,Q6,Q7',obtenido:ids.join(',')});
  v.ok(h.bloqueadas.every(u=>/fonts\.googleapis|fonts\.gstatic/.test(u)),{paso:'sin red',esperado:'sólo se bloquean fuentes tipográficas',obtenido:h.bloqueadas.join(' ')});
  const c=await s.sesion({perfil:'operadorC',env:h.env});
  await c.entrar({obra:IDS.obraC});await c.abrirGestionCheques();
  const idsC=(await c.filasGestion()).map(f=>f.id);
  v.ok(idsC.length===1&&idsC[0]===IDS.Q4,{paso:'operadorC abre centro C → gestión',esperado:'sólo Q4',obtenido:idsC.join(',')});
  v.ok(!(await c.page.$(`.obra-tab[onclick*="${IDS.obraA}"]`)),{paso:'operadorC barra de centros',esperado:'no ve el centro A',obtenido:'centro A visible'});
  await invariantes(h,v);
 }},
 {id:'P01',nombre:'Cheque por nómina sin cuenta y por finiquito (creación pendiente ligada a obligación)',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});await h.sembrar(SEMILLA_PERSONAS);
  await h.entrar();await h.abrirGestionCheques();
  await exigeFuncion(h,v,'control_cheque_crear','contrato PREPARAR/CONFIRMAR');
  const r=await nuevoCheque(h,{nombre:'FICTICIA PERSONA A5'});
  const a5=await activos(h,'trabajador_id=$1',[X.trabA5]);
  v.ok(a5.length===1&&a5[0].estatus==='PENDIENTE'&&Number(a5[0].importe)===1650&&!a5[0].num_cheque,{paso:'Nuevo cheque nómina sin cuenta (A5, S10)',esperado:'1 cheque PENDIENTE $1,650 sin folios',obtenido:JSON.stringify(a5),evidencia:await evidencia(h,JSON.stringify(r))});
  if(await tieneObligacionId(h)&&a5[0])v.ok((await cheque(h,a5[0].id)).obligacion_id===X.obligA5,{paso:'liga autoritativa',esperado:'cheques.obligacion_id = obligación A5',obtenido:String((await cheque(h,a5[0].id)).obligacion_id)});
  else v.falla('liga autoritativa','cheques.obligacion_id = obligación A5','columna cheques.obligacion_id ausente');
  const r2=await nuevoCheque(h,{nombre:'FICTICIA PERSONA A5'});
  const a5b=await activos(h,'trabajador_id=$1',[X.trabA5]);
  v.ok(a5b.length===1,{paso:'Guardar otra vez el mismo cheque (A5, S10)',esperado:'sigue habiendo 1 cheque activo',obtenido:a5b.length+' activos',evidencia:await evidencia(h,JSON.stringify(r2.toasts.map(t=>t.texto.slice(0,100))))});
  const r3=await nuevoCheque(h,{nombre:'FICTICIA PERSONA A6',tipo:'FINIQUITO'});
  const a6=await activos(h,'trabajador_id=$1',[X.trabA6]);
  v.ok(a6.length===1&&a6[0].tipo_pago==='FINIQUITO'&&Number(a6[0].importe)===3200&&a6[0].estatus==='PENDIENTE',{paso:'Nuevo cheque de finiquito (A6, S10)',esperado:'1 FINIQUITO PENDIENTE $3,200',obtenido:JSON.stringify(a6),evidencia:await evidencia(h,JSON.stringify(r3.toasts.map(t=>t.texto.slice(0,100))))});
  await invariantes(h,v);
 }},
 {id:'P02',nombre:'Baja sin servicio con importe cero: sin cheque ni obligación de pago',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});await h.sembrar(SEMILLA_PERSONAS);
  await h.entrar();await h.abrirGestionCheques();
  const r=await nuevoCheque(h,{nombre:'FICTICIA PERSONA A7',tipo:'FINIQUITO'});
  const a7=await activos(h,'trabajador_id=$1',[X.trabA7]);
  v.ok(!a7.length,{paso:'Nuevo cheque de finiquito con importe 0 (A7)',esperado:'no se crea cheque',obtenido:JSON.stringify(a7)});
  v.ok(r.toasts.some(t=>/err/.test(t.clase)),{paso:'Nuevo cheque de finiquito con importe 0 (A7)',esperado:'mensaje de rechazo visible',obtenido:JSON.stringify(r.toasts.map(t=>t.texto.slice(0,100)))});
  if(await exigeFuncion(h,v,'control_cheque_crear','PREPARAR rechaza importe cero / sin servicio')){
   const p=await h.rpcPagina('control_cheque_crear',{p_accion:'PREPARAR',p_datos:{obra_id:IDS.obraA,semana:10,trabajador_id:X.trabA7,concepto:'FINIQUITO'}});
   v.ok(p.error||(p.data?.bloqueos||[]).length,{paso:'PREPARAR A7 FINIQUITO',esperado:'bloqueo por importe cero',obtenido:JSON.stringify(p).slice(0,200)});
  }
  const ob=(await h.sql('select count(*)::int n from public.control_obligaciones_pago where trabajador_id=$1',[X.trabA7])).rows[0].n;
  v.ok(ob===0,{paso:'obligaciones de A7',esperado:'0 obligaciones de pago',obtenido:String(ob)});
  await invariantes(h,v);
 }},
 {id:'P03',nombre:'Prerregistro y guardado repetido: una obligación y un cheque pendiente',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});await h.sembrar(SEMILLA_PERSONAS);
  await h.entrar();
  const pre=[];for(let i=0;i<2;i++)pre.push(await h.rpcPagina('control_pagos_sabado',{p_accion:'PRERREGISTRAR',p_datos:{obra_id:IDS.obraA,semana:10,trabajador_id:X.trabA5,concepto:'NOMINA',motivo:'PRERREGISTRO SINTETICO DE PRUEBA',operacion_id:'0e000000-0000-4000-8000-000000000003'}}));
  v.ok(!pre[0].error&&!pre[1].error,{paso:'PRERREGISTRAR dos veces (A5, S10)',esperado:'ambas respuestas sin error (idempotente)',obtenido:JSON.stringify(pre.map(p=>p.error?.message||'ok'))});
  const ob=(await h.sql(`select count(*)::int n from public.control_obligaciones_pago where trabajador_id=$1 and semana=10 and vigente`,[X.trabA5])).rows[0].n;
  v.ok(ob===1,{paso:'obligaciones vigentes A5 S10',esperado:'1',obtenido:String(ob)});
  const q=await activos(h,'trabajador_id=$1',[X.trabA5]);
  v.ok(q.length===0,{paso:'prerregistro no inserta cheques',esperado:'0 cheques',obtenido:String(q.length)});
  await invariantes(h,v);
 }},
 {id:'P04',nombre:'Lote del sábado: varias personas con banco y una sin pago → cheque sólo para esa persona',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});
  await h.sembrar(`${SEMILLA_PERSONAS}
   delete from public.cheques where id='${IDS.Q1}';delete from public.control_lotes_cheques_nomina where id='${IDS.loteA}';
   update public.control_obligaciones_pago set metodo='TRANSFERENCIA' where id='${X.obligA5}';
   insert into public.pagos(id,obra_id,trabajador_id,semana,medio,banco,importe,estado,fecha_pago,folio_lote,origen,creado_por) select '${X.pagoA5}','${IDS.obraA}','${X.trabA5}','S10','TRANSFERENCIA','BANCO FICTICIO',1650,'EXITOSO',${BASE}+68,'FOLIO-FICTICIO-5','INDIVIDUAL','semilla@ficticio.test';`);
  await h.entrar();
  const p=await h.rpcPagina('control_pagos_sabado',{p_accion:'PROPUESTA',p_datos:{obra_id:IDS.obraA,semana:10}});
  const filas=p.data?.filas||[];const eleg=filas.filter(f=>f.estado==='ELEGIBLE_CONFIRMACION').map(f=>f.trabajador_id);
  v.ok(!p.error&&eleg.length===1&&eleg[0]===IDS.trabA1,{paso:'PROPUESTA S10',esperado:'sólo A1 elegible (A3 y A5 con banco, A2 expedido)',obtenido:JSON.stringify(p.error||filas.map(f=>[f.numero,f.estado]))});
  const datos={obra_id:IDS.obraA,semana:10,ids:eleg,huella:p.data?.huella,motivo:'LOTE SINTETICO DE PRUEBA E2E',clave_idempotencia:'0e000000-0000-4000-8000-000000000004',confirmacion:'CREAR CHEQUES CONFIRMADOS'};
  const c1=await h.rpcPagina('control_pagos_sabado',{p_accion:'CREAR',p_datos:datos});
  const c2=await h.rpcPagina('control_pagos_sabado',{p_accion:'CREAR',p_datos:datos});
  v.ok(!c1.error&&!c2.error&&c2.data?.repetida===true,{paso:'CREAR dos veces con la misma clave',esperado:'segunda respuesta repetida sin error',obtenido:JSON.stringify([c1.error?.message||c1.data,c2.error?.message||c2.data]).slice(0,240)});
  const s10=await activos(h,`obra_id=$1 and public.norm_semana(semana)=10 and tipo_pago='CHEQUE'`,[IDS.obraA]);
  const nuevos=s10.filter(q=>q.estatus==='PENDIENTE');
  v.ok(nuevos.length===1&&(await cheque(h,nuevos[0].id)).trabajador_id===IDS.trabA1,{paso:'cheques pendientes S10 tras el lote',esperado:'1 cheque PENDIENTE sólo para A1',obtenido:JSON.stringify(nuevos)});
  if(nuevos[0]&&await tieneObligacionId(h))v.ok((await cheque(h,nuevos[0].id)).obligacion_id===IDS.obligA1,{paso:'liga autoritativa del lote',esperado:'obligacion_id = obligación A1',obtenido:String((await cheque(h,nuevos[0].id)).obligacion_id)});
  else if(nuevos[0])v.falla('liga autoritativa del lote','cheques.obligacion_id = obligación A1','columna cheques.obligacion_id ausente');
  await invariantes(h,v);
 }},
 {id:'P05',nombre:'Transferencia importada después del cheque/prerregistro: sin doble pago',async correr(s,v){
  const h=await s.sesion({perfil:'admin'});
  await h.sembrar(`insert into public.pagos(id,obra_id,trabajador_id,semana,medio,banco,importe,estado,fecha_pago,folio_lote,origen,creado_por) select '${X.pagoA1}','${IDS.obraA}','${IDS.trabA1}','S10','TRANSFERENCIA','BANCO FICTICIO',1500,'EXITOSO',${BASE}+68,'FOLIO-FICTICIO-11','INDIVIDUAL','semilla@ficticio.test';`);
  await h.entrar();
  const r=await h.rpcPagina('control_flujo_operar',{p_accion:'APLICAR_PAGO',p_datos:{obligacion_id:IDS.obligA1,pago_id:X.pagoA1,importe:1500,motivo:'TRANSFERENCIA SINTETICA IMPORTADA',clave_idempotencia:'0e000000-0000-4000-8000-000000000005'}});
  const q1=await cheque(h,IDS.Q1);
  const aplicada=(await h.sql(`select count(*)::int n from public.control_pago_aplicaciones a join public.control_evidencias_pago e on e.id=a.evidencia_id where a.obligacion_id=$1 and a.retirado_en is null and e.pago_id is not null`,[IDS.obligA1])).rows[0].n;
  v.ok(!r.error&&aplicada===1,{paso:'aplicar transferencia A1 S10 con cheque PENDIENTE Q1',esperado:'transferencia aplicada',obtenido:JSON.stringify(r.error||r.data).slice(0,200)});
  v.ok(q1.eliminado||q1.estatus==='CANCELADO',{paso:'cheque Q1 tras aplicar transferencia',esperado:'Q1 sustituido (retirado) en la misma transacción',obtenido:`estatus ${q1.estatus}, eliminado ${q1.eliminado}`});
  await invariantes(h,v);
 }},
 {id:'P06',nombre:'Creación manual ligada a obligación y rechazo de importes o contextos inválidos',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});await h.sembrar(SEMILLA_PERSONAS);
  await h.entrar();await h.abrirGestionCheques();
  // Semana sin respaldo ni obligación (A5 en S11): no debe crearse.
  await h.page.click('[data-gq="nuevo"]');await h.page.waitForSelector('#c-nombre');
  await h.page.fill('#f-c-semana','S11');await h.page.press('#f-c-semana','Tab');
  await h.page.fill('#c-nombre','FICTICIA PERSONA A5');await h.page.press('#c-nombre','Tab');
  const ro=await h.page.getAttribute('#f-c-importe','readonly');
  v.ok(ro!==null,{paso:'formulario nuevo cheque',esperado:'importe de sólo lectura (autoritativo)',obtenido:'importe editable'});
  await esperar(800);await h.page.click('#c-save');await esperar(1200);await cerrarModales(h);
  const s11=await activos(h,`trabajador_id=$1 and public.norm_semana(semana)=11`,[X.trabA5]);
  v.ok(!s11.length,{paso:'Nuevo cheque A5 en S11 (sin obligación)',esperado:'rechazado, sin cheque',obtenido:JSON.stringify(s11),evidencia:await evidencia(h)});
  if(await exigeFuncion(h,v,'control_cheque_crear','CONFIRMAR valida importe y contexto')){
   const p=await h.rpcPagina('control_cheque_crear',{p_accion:'PREPARAR',p_datos:{obra_id:IDS.obraA,semana:10,trabajador_id:X.trabA5,concepto:'NOMINA'}});
   v.ok(!p.error&&p.data?.obligacion?.id===X.obligA5&&Number(p.data?.importe)===1650,{paso:'PREPARAR A5 S10',esperado:'obligación A5 e importe autoritativo 1650',obtenido:JSON.stringify(p).slice(0,240)});
   const malo=await h.rpcPagina('control_cheque_crear',{p_accion:'CONFIRMAR',p_datos:{obra_id:IDS.obraA,semana:10,trabajador_id:X.trabA5,concepto:'NOMINA',importe:9999,huella:'alterada',motivo:'PRUEBA DE IMPORTE ALTERADO',operacion_id:'0e000000-0000-4000-8000-000000000061'}});
   v.ok(!!malo.error,{paso:'CONFIRMAR con huella/importe alterados',esperado:'rechazado',obtenido:JSON.stringify(malo).slice(0,200)});
   const otro=await h.rpcPagina('control_cheque_crear',{p_accion:'PREPARAR',p_datos:{obra_id:IDS.obraC,semana:10,trabajador_id:IDS.trabC1,concepto:'NOMINA'}});
   v.ok(!!otro.error,{paso:'PREPARAR en centro C desde operadorA',esperado:'rechazado por permisos',obtenido:JSON.stringify(otro).slice(0,200)});
  }
  await invariantes(h,v);
 }},
 {id:'P07',nombre:'Filtros semana/año/contratista, paginación, conteos y nombres similares',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});await h.sembrar(SEMILLA_PERSONAS+SEMILLA_HISTORICO);
  await h.entrar();await h.abrirGestionCheques();
  const total=(await h.sql(`select count(*)::int n from public.cheques where obra_id=$1 and not eliminado`,[IDS.obraA])).rows[0].n;
  const resultados=async()=>Number(((await txt(h,'#gq-resultados'))||'').replace(/\D/g,''));
  v.ok(await resultados()===total,{paso:'conteo sin filtros',esperado:String(total),obtenido:String(await resultados())});
  // Paginación: recorrer todas las páginas sin repetir ni perder filas.
  const vistos=new Set();let paginas=0;
  for(;;){paginas++;for(const f of await h.filasGestion())vistos.add(f.id);
   const sig=h.page.locator('#gq-pagina button',{hasText:/Siguiente|›|»/});if(!await sig.count()||await sig.first().isDisabled())break;await sig.first().click();await esperar(150);if(paginas>20)break;}
  v.ok(vistos.size===total&&paginas>1,{paso:'recorrer páginas',esperado:`${total} filas distintas en varias páginas`,obtenido:`${vistos.size} filas en ${paginas} páginas`});
  await h.page.selectOption('#gq-semana','5');await esperar(200);
  const s5=(await h.sql(`select count(*)::int n from public.cheques where obra_id=$1 and not eliminado and public.norm_semana(semana)=5`,[IDS.obraA])).rows[0].n;
  v.ok(await resultados()===s5,{paso:'filtro semana S5',esperado:String(s5),obtenido:String(await resultados())});
  await h.page.selectOption('#gq-semana','');
  await h.page.selectOption('#gq-contratista','CONTRATISTA UNO');await esperar(200);
  const uno=(await h.sql(`select count(*)::int n from public.cheques where obra_id=$1 and not eliminado and contratista='CONTRATISTA UNO'`,[IDS.obraA])).rows[0].n;
  v.ok(await resultados()===uno,{paso:'filtro contratista "CONTRATISTA UNO" (existe "CONTRATISTA UNO B")',esperado:String(uno),obtenido:String(await resultados())});
  await h.page.selectOption('#gq-contratista','');
  await h.page.fill('#gq-q','PERSONA H1');await esperar(250);
  const h1=(await h.sql(`select count(*)::int n from public.cheques where obra_id=$1 and not eliminado and nombre ilike '%PERSONA H1%'`,[IDS.obraA])).rows[0].n;
  v.ok(await resultados()===h1,{paso:'buscar "PERSONA H1" (existen H10..H19)',esperado:`${h1} resultados (mismo conteo que la base)`,obtenido:String(await resultados())});
  await h.page.fill('#gq-q','GEMELA');await esperar(250);
  const gem=await h.filasGestion();
  v.ok(gem.length===2&&new Set(gem.map(f=>f.id)).size===2,{paso:'dos personas distintas con el mismo nombre',esperado:'2 cheques distintos (identidad por trabajador)',obtenido:gem.length+' filas'});
  await h.page.fill('#gq-q','');
  v.ok(!!(await h.page.$('#gq-ejercicio, #gq-anio, select[aria-label*="Año" i], label:has-text("Año") select')),{paso:'filtro por año/ejercicio',esperado:'control de año en la gestión',obtenido:'no existe'});
  await exigeFuncion(h,v,'control_cheques_listar','listado paginado en servidor con conteos');
  await invariantes(h,v);
 }},
 {id:'P08',nombre:'Captura de número y consecutivo: duplicado, doble clic, error a mitad, cambio concurrente',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});
  await h.entrar();await h.abrirGestionCheques();
  const d=await corregirFolios(h,IDS.Q1,'0001002','102');
  const q1=await cheque(h,IDS.Q1);
  v.ok(!q1.num_cheque&&(d.error||d.toasts.some(t=>/err/.test(t.clase))),{paso:'capturar en Q1 el folio de Q2 (mismo centro)',esperado:'rechazo con mensaje y Q1 sin folios',obtenido:`num_cheque='${q1.num_cheque}' error='${d.error}'`});
  await cerrarModales(h);
  const ok=await corregirFolios(h,IDS.Q1,'0001003','103',{doble:true});
  const q1b=await cheque(h,IDS.Q1);
  v.ok(q1b.num_cheque==='0001003'&&q1b.consecutivo==='103',{paso:'capturar folio válido en Q1 (doble clic)',esperado:'folios guardados',obtenido:JSON.stringify({num:q1b.num_cheque,con:q1b.consecutivo,error:ok.error})});
  v.ok(q1b.estatus==='PENDIENTE',{paso:'capturar folio no cambia estatus',esperado:'Q1 sigue PENDIENTE',obtenido:q1b.estatus});
  const llamadas=h.registro.filter(r=>r.nombre==='control_corregir_folios_cheque'||r.nombre==='control_cheque_operar');
  v.ok(!ok.error&&!ok.toasts.some(t=>/err/.test(t.clase)),{paso:'doble clic en Guardar folios',esperado:'sin error visible (una operación o idempotente)',obtenido:`${llamadas.length} llamadas; error='${ok.error}' ${JSON.stringify(ok.toasts.map(t=>t.texto.slice(0,80)))}`});
  await cerrarModales(h);
  // Error a mitad: la base confirma pero la respuesta se pierde; el usuario reintenta con el mismo formulario.
  const quitar=h.alInvocar(e=>['control_corregir_folios_cheque','control_cheque_operar'].includes(e.nombre),{errorDespues:{message:'Failed to fetch (falla inyectada después de confirmar)'},unaVez:true});
  await menuFila(h,IDS.Q7,'Corregir folios');await h.page.waitForSelector('#gf-numero');
  await h.page.fill('#gf-numero','0001007');await h.page.fill('#gf-consecutivo','107');
  await h.page.click('#gf-guardar');await hasta(async()=>(await txt(h,'#gf-error')),8000);
  const err1=(await txt(h,'#gf-error'));
  await h.page.click('#gf-guardar');await esperar(800);
  const err2=await txt(h,'#gf-error');
  const q7=await cheque(h,IDS.Q7);quitar();
  v.ok(q7.num_cheque==='0001007'&&!err2,{paso:'error a mitad y reintento (Q7)',esperado:'reintento idempotente: folios guardados y sin error final',obtenido:`primer error='${err1}' · reintento='${err2}' · num='${q7.num_cheque}'`});
  await cerrarModales(h);
  // Cambio concurrente: otra sesión corrige Q2 mientras esta tiene su versión anterior.
  const admin=(await h.rpc('control_corregir_folios_cheque',{p_cheque:IDS.Q2,p_numero:'0001020',p_consecutivo:'120',p_version:(await cheque(h,IDS.Q2)).updated_at},'admin').catch(e=>({error:e.message})));
  const c=await corregirFolios(h,IDS.Q2,'0001021','121');
  const q2=await cheque(h,IDS.Q2);
  v.ok(q2.num_cheque==='0001020'&&(c.error||c.toasts.some(t=>/err/.test(t.clase))),{paso:'guardar folios de Q2 con versión vieja',esperado:'rechazo claro; se conserva el cambio de la otra sesión',obtenido:`num='${q2.num_cheque}' error='${c.error}' admin=${JSON.stringify(admin).slice(0,80)}`});
  await cerrarModales(h);
  await exigeFuncion(h,v,'control_cheque_operar','CAPTURAR_FOLIOS/EXPEDIR/ELIMINAR con operacion_id');
  await invariantes(h,v);
 }},
 {id:'P09',nombre:'Cancelar pendiente, expedido e histórico, con y sin reposición; reposición única',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});await h.sembrar(SEMILLA_HISTORICO_EXPEDIDO);
  await h.entrar();await h.abrirGestionCheques();
  const cancelarReponer=async id=>{
   const m=await menuFila(h,id,'Cancelar');if(!m.ok)return {abierto:false,opciones:m.opciones};
   await hasta(async()=>!(await h.page.isDisabled('#cr-confirmar').catch(()=>true))||(await h.page.isHidden('#cr-confirmar').catch(()=>false)),10000);
   if(!await h.page.$('#cr-motivo'))return {abierto:true,texto:(await txt(h,'#cr-detalle'))};
   await h.page.fill('#cr-motivo','CHEQUE DEVUELTO SIN COBRO (PRUEBA)');
   await h.page.dblclick('#cr-confirmar');
   await hasta(async()=>/creada|reposición activa|sustituido/i.test(await txt(h,'#cr-detalle'))||(await txt(h,'#cr-error')).length>0&&!/Cancelando/.test(await txt(h,'#cr-error')),10000);
   return {abierto:true,texto:(await txt(h,'#cr-detalle')),error:(await txt(h,'#cr-error'))};
  };
  const r=await cancelarReponer(IDS.Q2);await cerrarModales(h);
  const q2=await cheque(h,IDS.Q2),rep=(await h.sql('select * from public.cheques where reemplaza_cheque_id=$1',[IDS.Q2])).rows;
  v.ok(q2.estatus==='CANCELADO'&&rep.length===1&&rep[0].estatus==='PENDIENTE'&&Number(rep[0].importe)===1800&&rep[0].semana==='S10'&&rep[0].trabajador_id===IDS.trabA2,{paso:'cancelar y reponer Q2 expedido (doble clic)',esperado:'Q2 CANCELADO y 1 reposición PENDIENTE $1,800 S10 A2',obtenido:JSON.stringify({q2:q2.estatus,rep:rep.map(x=>[x.estatus,x.importe,x.semana])}),evidencia:JSON.stringify(r).slice(0,200)});
  if(rep[0]&&await tieneObligacionId(h))v.ok(rep[0].obligacion_id&&rep[0].obligacion_id===q2.obligacion_id,{paso:'reposición con la misma obligación',esperado:'obligacion_id igual al original',obtenido:`${rep[0].obligacion_id} vs ${q2.obligacion_id}`});
  else v.falla('reposición con la misma obligación','obligacion_id igual al original','columna cheques.obligacion_id ausente');
  // Reintento de la misma confirmación (otra pestaña / respuesta perdida): debe devolver la reposición existente.
  const re=await h.rpcPagina('control_cancelar_reponer_cheque',{p_accion:'PREPARAR',p_datos:{cheque_id:IDS.Q2,version:q2.updated_at}});
  const rep2=(await h.sql('select count(*)::int n from public.cheques where reemplaza_cheque_id=$1',[IDS.Q2])).rows[0].n;
  v.ok(rep2===1&&(re.error||['EXISTENTE','COMPLETO'].includes(re.data?.estado)),{paso:'repetir cancelación de Q2',esperado:'reposición única (EXISTENTE)',obtenido:JSON.stringify(re).slice(0,160)});
  // Histórico S5.
  await h.page.evaluate(()=>window.PLATINUM_GESTION_CHEQUES?.refrescar?.());
  const rh=await cancelarReponer(X.Q8);await cerrarModales(h);
  const rq8=(await h.sql('select * from public.cheques where reemplaza_cheque_id=$1',[X.Q8])).rows;
  v.ok(rq8.length===1&&rq8[0].semana==='S5'&&Number(rq8[0].importe)===1500,{paso:'cancelar y reponer cheque histórico S5',esperado:'1 reposición S5 $1,500',obtenido:JSON.stringify(rq8.map(x=>[x.semana,x.importe]))+' '+JSON.stringify(rh).slice(0,160)});
  // Sin reposición.
  const sr=await menuFila(h,IDS.Q3,'Cancelar sin reposición');
  v.ok(sr.ok,{paso:'menú de un cheque: Cancelar sin reposición',esperado:'acción CANCELAR_SIN_REPOSICION disponible',obtenido:'opciones: '+(sr.opciones||[]).join(', ')});
  // Pendiente con folios capturados (sigue PENDIENTE): debe poder cancelarse (con folios ⇒ cancelar).
  await h.rpc('control_corregir_folios_cheque',{p_cheque:IDS.Q1,p_numero:'0001003',p_consecutivo:'103',p_version:(await cheque(h,IDS.Q1)).updated_at},'operadorA').catch(()=>{});
  await h.page.reload();await h.entrar();await h.abrirGestionCheques();
  const pc=await menuFila(h,IDS.Q1,'Cancelar');
  v.ok(pc.ok,{paso:'cancelar pendiente con folios (Q1)',esperado:'opción de cancelar disponible',obtenido:'opciones: '+(pc.opciones||[]).join(', ')});
  await cerrarModales(h);
  await invariantes(h,v);
 }},
 {id:'P10',nombre:'Reposición con obligación ya pagada: bloqueo y mensaje claro',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});await h.sembrar(SEMILLA_EXPEDIDO_PAGADO);
  await h.entrar();await h.abrirGestionCheques();
  const m=await menuFila(h,X.Q9,'Cancelar');
  let texto='';if(m.ok){await hasta(async()=>!/Comprobando/.test(await txt(h,'#cr-detalle')),10000);texto=(await txt(h,'#cr-detalle'));}
  const confirmable=m.ok&&await h.page.$('#cr-confirmar')&&await h.page.isVisible('#cr-confirmar')&&!(await h.page.isDisabled('#cr-confirmar'));
  await cerrarModales(h);
  const rep=(await h.sql('select count(*)::int n from public.cheques where reemplaza_cheque_id=$1',[X.Q9])).rows[0].n;
  v.ok(m.ok&&!confirmable&&/pag|transfer/i.test(texto)&&rep===0,{paso:'cancelar y reponer Q9 (obligación A3 pagada por banco)',esperado:'bloqueo con mensaje que menciona el pago; sin reposición',obtenido:`menú=${m.ok} confirmable=${confirmable} reposiciones=${rep} texto='${texto.slice(0,160)}'`});
  // Q9 (expedido antes de importar el banco) es el estado histórico sembrado a propósito.
  await invariantes(h,v,{ignorarCheques:[X.Q9]});
 }},
 {id:'P11',nombre:'Eliminar pendiente sin folios (obligación sigue disponible) y bloqueo de uno capturado',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});
  await h.entrar();await h.abrirGestionCheques();
  await abrirCaptura(h,IDS.Q1);
  const btn=h.page.locator('button',{hasText:'Eliminar'});
  v.ok(await btn.count()>0,{paso:'captura de Q1 (contadora con permiso)',esperado:'botón Eliminar',obtenido:'sin botón'});
  if(await btn.count()){await btn.first().click();await h.page.waitForSelector('#del-motivo');await h.page.fill('#del-motivo','CAPTURA DUPLICADA DE PRUEBA');await h.page.click('#del-chq-btn');await hasta(async()=>!(await h.page.$('#del-chq-btn')),10000);}
  await cerrarModales(h);
  const q1=await cheque(h,IDS.Q1);
  const ob=(await h.sql(`select o.vigente,(select count(*) from public.control_pago_aplicaciones a where a.obligacion_id=o.id and a.retirado_en is null)::int apl from public.control_obligaciones_pago o where o.id=$1`,[IDS.obligA1])).rows[0];
  v.ok(q1.eliminado===true&&q1.motivo_eliminado,{paso:'eliminar Q1 pendiente sin folios',esperado:'retiro lógico con motivo',obtenido:`eliminado=${q1.eliminado} motivo='${q1.motivo_eliminado}'`,evidencia:await evidencia(h)});
  v.ok(ob.vigente&&ob.apl===0,{paso:'obligación A1 tras eliminar Q1',esperado:'vigente y sin aplicación (pendiente)',obtenido:JSON.stringify(ob)});
  const p=await h.rpcPagina('control_pagos_sabado',{p_accion:'PROPUESTA',p_datos:{obra_id:IDS.obraA,semana:10}});
  const a1=(p.data?.filas||[]).find(f=>f.trabajador_id===IDS.trabA1);
  v.ok(a1?.estado==='ELEGIBLE_CONFIRMACION',{paso:'propuesta S10 tras eliminar Q1',esperado:'A1 vuelve a estar disponible (ELEGIBLE_CONFIRMACION)',obtenido:JSON.stringify(a1?.estado||p.error)});
  // Capturado (folios) y aún PENDIENTE: eliminar debe estar bloqueado (con folios ⇒ cancelar).
  await h.rpc('control_corregir_folios_cheque',{p_cheque:IDS.Q7,p_numero:'0001007',p_consecutivo:'107',p_version:(await cheque(h,IDS.Q7)).updated_at},'operadorA').catch(()=>{});
  await h.page.reload();await h.entrar();await h.abrirGestionCheques();
  await abrirCaptura(h,IDS.Q7);
  const btn7=h.page.locator('button',{hasText:'Eliminar'});
  if(await btn7.count()){await btn7.first().click();await h.page.waitForSelector('#del-motivo');await h.page.fill('#del-motivo','FOLIO CAPTURADO POR ERROR EN PRUEBA');
   if(await h.page.$('#del-fisico-confirm'))await h.page.check('#del-fisico-confirm');await h.page.click('#del-chq-btn');await esperar(1200);}
  await cerrarModales(h);
  const q7=await cheque(h,IDS.Q7);
  v.ok(!q7.eliminado,{paso:'eliminar Q7 con folios capturados',esperado:'bloqueado (debe cancelarse, no eliminarse)',obtenido:`eliminado=${q7.eliminado} estatus=${q7.estatus}`});
  await invariantes(h,v);
 }},
 {id:'P12',nombre:'Permisos por rol y centro; acceso cruzado',async correr(s,v){
  const h=await s.sesion({perfil:'consultaA'});
  await h.entrar();await h.abrirGestionCheques();
  v.ok(!(await h.page.$('#gq-tbody [data-gq="captura"]')),{paso:'consultaA en gestión',esperado:'sin botones de captura',obtenido:'hay botones de captura'});
  v.ok(await h.page.isHidden('[data-gq="nuevo"]'),{paso:'consultaA en gestión',esperado:'sin "Nuevo cheque"',obtenido:'visible'});
  const f=await h.rpcPagina('control_corregir_folios_cheque',{p_cheque:IDS.Q1,p_numero:'0009999',p_consecutivo:'999',p_version:(await cheque(h,IDS.Q1)).updated_at});
  const u=await h.page.evaluate(id=>sb.from('cheques').update({num_cheque:'0009998'}).eq('id',id).select('id').then(r=>({n:(r.data||[]).length,e:r.error?.message})),IDS.Q1);
  const q1=await cheque(h,IDS.Q1);
  v.ok(!!f.error&&!q1.num_cheque&&u.n===0,{paso:'consultaA intenta escribir folios de Q1 (RPC y tabla)',esperado:'rechazado; Q1 intacto',obtenido:JSON.stringify({rpc:f.error?.message||'sin error',tabla:u,num:q1.num_cheque})});
  const c=await s.sesion({perfil:'operadorC',env:h.env});await c.entrar({obra:IDS.obraC});
  const leer=await c.page.evaluate(o=>sb.from('cheques').select('id').eq('obra_id',o).then(r=>(r.data||[]).length),IDS.obraA);
  const fc=await c.rpcPagina('control_corregir_folios_cheque',{p_cheque:IDS.Q1,p_numero:'0009997',p_consecutivo:'997',p_version:(await cheque(h,IDS.Q1)).updated_at});
  const cr=await c.rpcPagina('control_cancelar_reponer_cheque',{p_accion:'PREPARAR',p_datos:{cheque_id:IDS.Q2,version:(await cheque(h,IDS.Q2)).updated_at}});
  v.ok(leer===0&&!!fc.error&&!!cr.error,{paso:'operadorC sobre cheques del centro A',esperado:'0 filas visibles y escrituras rechazadas',obtenido:JSON.stringify({leer,folios:fc.error?.message||'sin error',reponer:cr.error?.message||cr.data?.estado})});
  const a=await s.sesion({perfil:'operadorA',env:h.env});await a.entrar();await a.abrirGestionCheques();
  await abrirCaptura(a,IDS.Q7);
  v.ok(!(await a.page.locator('button',{hasText:'Eliminar'}).count()),{paso:'operadorA abre captura de Q7',esperado:'sin botón Eliminar (sin permiso)',obtenido:'botón visible'});
  await cerrarModales(a);
  const el=await a.rpcPagina('control_eliminar_cheque',{p_cheque_id:IDS.Q7,p_motivo:'INTENTO SIN PERMISO'});
  v.ok(!!el.error&&!(await cheque(h,IDS.Q7)).eliminado,{paso:'operadorA llama eliminar Q7',esperado:'rechazado',obtenido:JSON.stringify(el).slice(0,160)});
  const sp=await s.sesion({perfil:'sinPerfil',env:h.env});
  await sp.page.goto(sp.base+'/index.html');await esperar(2500);
  const n=await sp.page.evaluate(()=>typeof sb!=='undefined'&&sb?sb.from('cheques').select('id').then(r=>(r.data||[]).length):-1);
  v.ok(n===0,{paso:'sesión sin perfil',esperado:'0 cheques visibles',obtenido:String(n)});
  const cruzados=[[c,'control_cheques_listar',{p_datos:{obra_ids:[IDS.obraA]}},r=>!!r.error||!(r.data?.filas||[]).length,'operadorC lista centro A'],
   [h,'control_cheque_operar',{p_accion:'CAPTURAR_FOLIOS',p_datos:{cheque_id:IDS.Q1,version:1,num_cheque:'0009996',consecutivo:'996',operacion_id:'0e000000-0000-4000-8000-000000000121'}},r=>!!r.error,'consultaA captura folios de Q1'],
   [c,'control_cheque_operar',{p_accion:'ELIMINAR',p_datos:{cheque_id:IDS.Q7,version:1,motivo:'ACCESO CRUZADO DE PRUEBA',operacion_id:'0e000000-0000-4000-8000-000000000122'}},r=>!!r.error,'operadorC elimina Q7 del centro A'],
   [c,'control_cheque_crear',{p_accion:'PREPARAR',p_datos:{obra_id:IDS.obraA,semana:10,trabajador_id:IDS.trabA1,concepto:'NOMINA'}},r=>!!r.error,'operadorC prepara cheque en centro A']];
  for(const [ses,fn,args,rechazado,paso] of cruzados){
   if(!(await h.contrato()).funciones.has(fn)){v.falla(`acceso cruzado: ${paso}`,`RPC ${fn} disponible y con permisos por centro`,'no existe en la base local');continue;}
   const r=await ses.rpcPagina(fn,args);v.ok(rechazado(r),{paso:`acceso cruzado: ${paso}`,esperado:'rechazado / sin filas',obtenido:JSON.stringify(r).slice(0,200)});
  }
  v.ok(!(await cheque(h,IDS.Q1)).num_cheque&&!(await cheque(h,IDS.Q7)).eliminado,{paso:'estado tras accesos cruzados',esperado:'Q1 sin folios y Q7 activo',obtenido:'cambiaron'});
  await invariantes(h,v);
 }},
 {id:'P13',nombre:'Confirmaciones concurrentes y reintentos (dos sesiones en la misma base)',async correr(s,v){
  const a=await s.sesion({perfil:'operadorA'});const b=await s.sesion({perfil:'operadorA',env:a.env});
  for(const h of [a,b]){await h.entrar();await h.abrirGestionCheques();}
  // Ambas abren Corregir folios de Q1 y guardan a la vez folios distintos.
  for(const [h,n] of [[a,'0001031'],[b,'0001032']]){await menuFila(h,IDS.Q1,'Corregir folios');await h.page.waitForSelector('#gf-numero');await h.page.fill('#gf-numero',n);await h.page.fill('#gf-consecutivo',n.slice(-3));}
  await Promise.all([a.page.click('#gf-guardar'),b.page.click('#gf-guardar')]);await esperar(1500);
  const errores=[];for(const h of [a,b])errores.push(await txt(h,'#gf-error'));
  const q1=await cheque(a,IDS.Q1);
  v.ok(['0001031','0001032'].includes(q1.num_cheque)&&errores.filter(Boolean).length===1,{paso:'dos sesiones guardan folios de Q1 a la vez',esperado:'una gana, la otra recibe rechazo por versión',obtenido:JSON.stringify({num:q1.num_cheque,errores})});
  for(const h of [a,b])await cerrarModales(h);
  // Ambas confirman cancelar y reponer Q2 a la vez.
  for(const h of [a,b]){await menuFila(h,IDS.Q2,'Cancelar');await hasta(async()=>!(await h.page.isDisabled('#cr-confirmar')),10000);await h.page.fill('#cr-motivo','DEVUELTO SIN COBRO CONCURRENTE');}
  await Promise.all([a.page.click('#cr-confirmar'),b.page.click('#cr-confirmar')]);await esperar(2000);
  const rep=(await a.sql('select count(*)::int n from public.cheques where reemplaza_cheque_id=$1',[IDS.Q2])).rows[0].n;
  v.ok(rep===1&&(await cheque(a,IDS.Q2)).estatus==='CANCELADO',{paso:'dos sesiones cancelan y reponen Q2 a la vez',esperado:'1 sola reposición',obtenido:`${rep} reposiciones`});
  for(const h of [a,b])await cerrarModales(h);
  await invariantes(a,v);
 }}
];
// P14: suites existentes de conciliación bancaria, nómina, finiquitos y cheques (procesos hijos con tiempo límite).
const EXISTENTES_RE=/^test_(banco|conciliador_(semanal|general)|pagos_sabado|baja_finiquito|finiquito|cheques?_|cancelacion_reposicion|reposicion_cheque|revision_pagos|transferencia|chequeras|gestion_cheques|visor_pagos)/;
async function suitesExistentes(v){
 const lista=fs.readdirSync(__dirname).filter(n=>EXISTENTES_RE.test(n)&&n.endsWith('.cjs')&&!/e2e/.test(n)).sort();
 const correr=n=>new Promise(res=>{const t0=Date.now();const p=spawn(process.execPath,[path.join(__dirname,n)],{cwd:E.REPO,stdio:['ignore','pipe','pipe']});let out='';
  p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);const k=setTimeout(()=>{p.kill('SIGKILL');out+='\n[tiempo límite 180 s]';},180000);
  p.on('close',c=>{clearTimeout(k);res({n,c,ms:Date.now()-t0,out});});});
 const res=[];let i=0;await Promise.all(Array.from({length:4},async()=>{while(i<lista.length){const n=lista[i++];res.push(await correr(n));}}));
 for(const r of res.sort((a,b)=>a.n.localeCompare(b.n))){
  const omitida=/ALCANCE PÚBLICO/.test(r.out)&&r.c===0;
  // Material privado ausente en esta copia (propuestas o migraciones antiguas): no es una falla del flujo.
  const sinMaterial=r.c!==0&&/ENOENT: no such file or directory, open '(work\/|supabase\/migrations\/undefined)|Falta migración privada|assert\(migration\)/.test(r.out);
  if(sinMaterial){v.omitidas=(v.omitidas||[]).concat(r.n+': falta material privado');continue;}
  v.ok(r.c===0,{paso:'suite '+r.n+(omitida?' (omitida: alcance público)':''),esperado:'código 0',obtenido:'código '+r.c,evidencia:r.out.trim().split('\n').filter(l=>/FAIL|Error|✗|assert/i.test(l)).slice(0,3).join(' | ').slice(0,300)||r.out.trim().split('\n').slice(-2).join(' | ').slice(0,300)});
 }
 return res.length;
}

// ---------------------------------------------------------------- ejecución
(async()=>{
 const t0=Date.now();let s=null;
 const parar=E.vigilante(LIMITE,async()=>{if(s)await s.cerrar();});
 const resultados=[];
 try{
  s=await E.iniciar(pw);
  const app=s.servidor.app;
  console.log(`cheques e2e · página ${app?(app.ref?'ref '+app.ref:'árbol de trabajo')+' v'+app.version+' sha '+app.sha.slice(0,12):'empaquetada (index.html)'} · migraciones: ${Array.isArray(MIGRACIONES)?MIGRACIONES.join(','):MIGRACIONES}`);
  const sesionOrig=s.sesion;s.sesion=o=>sesionOrig({migraciones:MIGRACIONES,...o});
  for(const p of PRUEBAS.filter(p=>!SOLO.length||SOLO.includes(p.id))){
   const v=verificador(p.id),tp=Date.now();let excepcion=null;
   const sub={...s,sesiones:[],sesion:async o=>{const h=await s.sesion(o);sub.sesiones.push(h);return h;}};
   try{await Promise.race([p.correr(sub,v),new Promise((_,rej)=>setTimeout(()=>rej(Error(`tiempo límite de la prueba (${POR_PRUEBA} ms)`)),POR_PRUEBA))]);}
   catch(e){excepcion=e.message.split('\n')[0].slice(0,300);const h=sub.sesiones[0];v.falla('ejecución','la prueba termina sin excepción',excepcion,h?await evidencia(h).catch(()=>''):'');}
   finally{for(const h of sub.sesiones)await h.cerrar().catch(()=>{});}
   const fallas=v.checks.filter(c=>!c.ok);
   resultados.push({id:p.id,nombre:p.nombre,ok:!fallas.length,checks:v.checks,ms:Date.now()-tp,avisos:[...new Set(sub.sesiones.flatMap(h=>[...h.avisos.keys()]))]});
   console.log(`${fallas.length?'FAIL':'PASS'} ${p.id} ${p.nombre} (${v.checks.length-fallas.length}/${v.checks.length} verificaciones, ${((Date.now()-tp)/1000).toFixed(1)} s)`);
   for(const f of fallas)console.log(`   ✗ paso: ${f.paso}\n     esperado: ${f.esperado}\n     obtenido: ${String(f.obtenido).slice(0,300)}${f.evidencia?`\n     evidencia: ${String(f.evidencia).slice(0,300)}`:''}`);
  }
  if(EXISTENTES&&(!SOLO.length||SOLO.includes('P14'))){
   const v=verificador('P14'),tp=Date.now();const n=await suitesExistentes(v);const fallas=v.checks.filter(c=>!c.ok);
   resultados.push({id:'P14',nombre:'Suites existentes',ok:!fallas.length,checks:v.checks,ms:Date.now()-tp});
   console.log(`${fallas.length?'FAIL':'PASS'} P14 Suites existentes de banco, nómina, finiquitos y cheques (${n-fallas.length-(v.omitidas||[]).length}/${n-(v.omitidas||[]).length} suites ejecutables, ${(v.omitidas||[]).length} omitidas, ${((Date.now()-tp)/1000).toFixed(1)} s)`);
   for(const f of fallas)console.log(`   ✗ ${f.paso}: ${f.obtenido}${f.evidencia?' · '+f.evidencia:''}`);
   for(const o of v.omitidas||[])console.log(`   – omitida ${o}`);
  }
 }finally{parar();if(s)await s.cerrar();}
 const fallidas=resultados.filter(r=>!r.ok);
 try{const dir=path.join(E.REPO,'tmp','cheques_e2e');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'resultado.json'),JSON.stringify({fecha:new Date().toISOString(),ref:process.env.CHEQUES_E2E_REF||null,migraciones:MIGRACIONES,resultados},null,1));}catch{}
 console.log(`${fallidas.length?'FAIL':'PASS'} cheques e2e: ${resultados.length-fallidas.length}/${resultados.length} pruebas en ${((Date.now()-t0)/1000).toFixed(1)} s${fallidas.length?' · fallan '+fallidas.map(r=>r.id).join(', '):''}${LINEA_BASE?' (línea base: salida 0)':''}`);
 process.exitCode=fallidas.length&&!LINEA_BASE?1:0;
})().catch(e=>{console.error('FAIL cheques e2e:',e.stack||e.message);process.exitCode=1;});
