// Pruebas de interfaz extremo a extremo del flujo de cheques (agente 4, 2026-12-07). Clics y teclado en la aplicación real
// (Chromium) contra la base PGlite local (soporte de los agentes 3 y 1 con las migraciones privadas); verificación por SQL
// en esa base. P13 añade concurrencia real en un clúster PostgreSQL 16 propio (puerto 55433). Sin red y sin datos
// personales: todo es sintético. Archivo público: no contiene SQL de producción.
// Uso:
//   node scripts/test_cheques_e2e.cjs                 P00–P13 (código de salida 1 si alguna falla)
//   node scripts/test_cheques_e2e.cjs --existentes    además P14 (suites existentes, al final y sin navegador abierto)
//   node scripts/test_cheques_e2e.cjs --linea-base    siempre sale con 0 (documenta fallas conocidas)
//   node scripts/test_cheques_e2e.cjs --solo=P08,P11  sólo esas pruebas
//   CHEQUES_E2E_REF=<commit>                          arma la página con las fuentes de ese commit
//   CHEQUES_E2E_MIGRACIONES=todas|ninguna|agente3      base local (por omisión: todas, con el soporte del agente 1)
//   CHEQUES_E2E_PG16=0                                 omite la parte PostgreSQL 16 de P13
// La línea base de la fase A (interfaz anterior, commit 1cd553e) quedó en tmp/cheques_e2e/linea_base_1cd553e.json.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn,execFileSync}=require('node:child_process');
const E=require('./soporte_cheques_e2e.cjs');
const pw=E.requerir('cheques e2e');
const ARGS=process.argv.slice(2),LINEA_BASE=ARGS.includes('--linea-base'),EXISTENTES=ARGS.includes('--existentes');
const SOLO=((ARGS.find(a=>a.startsWith('--solo='))||'').slice(7)).split(',').filter(Boolean);
const LIMITE=+process.env.CHEQUES_E2E_LIMITE_MS||1500000,POR_PRUEBA=+process.env.CHEQUES_E2E_PRUEBA_MS||180000;
const MIGRACIONES=E.migracionesPorOmision();
const {IDS}=E;
const TRAZA=!!process.env.CHEQUES_E2E_TRAZA;
let T0=Date.now();const traza=m=>{if(TRAZA)console.log(`     ~ +${Date.now()-T0} ms ${m}`);};

// ---------------------------------------------------------------- semillas sintéticas
const X={trabA5:'7a000000-0000-4000-8000-0000000000a5',trabA6:'7a000000-0000-4000-8000-0000000000a6',trabA7:'7a000000-0000-4000-8000-0000000000a7',
 trabA10:'7a000000-0000-4000-8000-0000000000aa',obligA5:'b1000000-0000-4000-8000-0000000000a5',obligA6:'b1000000-0000-4000-8000-0000000000a6',
 pagoA1:'f1000000-0000-4000-8000-000000000011',pagoA5:'f1000000-0000-4000-8000-000000000015',
 Q8:'ce000000-0000-4000-8000-000000000008',Q9:'ce000000-0000-4000-8000-000000000009',QB:'ce000000-0000-4000-8000-00000000000b'};
const BASE=`(select semana_base from public.obras where id='${IDS.obraA}')`;
// Integrantes de la nómina S10 del centro A (fotografía del cierre autorizado), como en las pruebas del agente 1.
const ITEM=(t,n,nom,tipo,monto)=>({trabajador_id:t,numero:n,nombre:nom,tipo,monto});
const ITEMS_BASE=[ITEM(IDS.trabA1,1,'PERSONA A1','NOMINA',1500),ITEM(IDS.trabA2,2,'PERSONA A2','NOMINA',1800),ITEM(IDS.trabA3,3,'PERSONA A3','NOMINA',2000),ITEM(IDS.trabA4,4,'PERSONA A4','FINIQUITO',5000)];
const SEMILLA_ITEMS=lista=>`update public.control_cierres_nomina set snapshot=snapshot||jsonb_build_object('items','${JSON.stringify(lista)}'::jsonb) where id='${IDS.cierreA}';`;
// A5 nómina sin cuenta (obligación CHEQUE) · A6 baja con finiquito · A7 baja sin servicio con finiquito 0 · A10 nombre parecido a A1.
const SEMILLA_PERSONAS=`
insert into public.trabajadores(id,obra_id,no_trab,nombres,primer_apellido,contratista,estatus,fecha_alta,fecha_baja,monto_finiquito,periodo_pago,forma_pago,cuenta)
 select x.id::uuid,'${IDS.obraA}',x.n,x.nom,'FICTICIA','CONTRATISTA FICTICIO',x.st,b-30,case when x.st='BAJA' then b+65 end,x.fin,'SEMANAL','CHEQUE',null from (select ${BASE} b) p,(values
 ('${X.trabA5}',5,'PERSONA A5','ACTIVO',null::numeric),('${X.trabA6}',6,'PERSONA A6','BAJA',3200),('${X.trabA7}',7,'PERSONA A7','BAJA',0),('${X.trabA10}',10,'PERSONA A10','ACTIVO',null)) x(id,n,nom,st,fin);
insert into public.control_obligaciones_pago(id,cierre_origen,cierre_id,version_id,obra_id,trabajador_id,semana,tipo,numero,nombre,contratista,importe,metodo) values
 ('${X.obligA5}','${IDS.cierreA}','${IDS.cierreA}','${IDS.versionA}','${IDS.obraA}','${X.trabA5}',10,'NOMINA',5,'PERSONA A5 FICTICIA','CONTRATISTA FICTICIO',1650,'CHEQUE'),
 ('${X.obligA6}','${IDS.cierreA}','${IDS.cierreA}','${IDS.versionA}','${IDS.obraA}','${X.trabA6}',10,'FINIQUITO',6,'PERSONA A6 FICTICIA','CONTRATISTA FICTICIO',3200,'CHEQUE');
insert into platinum_internal.prueba_respaldo(obra_id,trabajador_id,semana,tipo,neto) values
 ('${IDS.obraA}','${X.trabA5}',10,'NOMINA',1650),('${IDS.obraA}','${X.trabA6}',10,'FINIQUITO',3200),('${IDS.obraA}','${X.trabA7}',10,'FINIQUITO',0);
insert into public.control_altas_bajas_cortas(obra_id,trabajador_id,anio,semana,estado_servicio) values('${IDS.obraA}','${X.trabA7}',extract(year from ${BASE}+63)::int,10,'SIN_SERVICIO_CONFIRMADO');
${SEMILLA_ITEMS([...ITEMS_BASE,ITEM(X.trabA5,5,'PERSONA A5','NOMINA',1650),ITEM(X.trabA6,6,'PERSONA A6','FINIQUITO',3200),ITEM(X.trabA7,7,'PERSONA A7','FINIQUITO',0)])}`;
// Muchos cheques históricos (S1..S8), contratistas de nombre parecido, dos personas homónimas y un nombre con acento.
const SEMILLA_HISTORICO=`
insert into public.trabajadores(id,obra_id,no_trab,nombres,primer_apellido,contratista,estatus,fecha_alta,periodo_pago,forma_pago)
 select ('7b000000-0000-4000-8000-'||lpad(to_hex(i),12,'0'))::uuid,'${IDS.obraA}',100+i,case when i=21 then 'PERSONA JOSÉ' else 'PERSONA H'||i end,'FICTICIA',case when i%2=0 then 'CONTRATISTA UNO' else 'CONTRATISTA UNO B' end,'ACTIVO',${BASE}-90,'SEMANAL','CHEQUE' from generate_series(1,21) i;
insert into public.cheques(id,obra_id,trabajador_id,no_trab,contratista,nombre,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,observaciones,creado_por,origen_generacion)
 select ('cf000000-0000-4000-8000-'||lpad(to_hex(i*100+s),12,'0'))::uuid,'${IDS.obraA}',('7b000000-0000-4000-8000-'||lpad(to_hex(i),12,'0'))::uuid,100+i,
  case when i%2=0 then 'CONTRATISTA UNO' else 'CONTRATISTA UNO B' end,case when i=21 then 'FICTICIA PERSONA JOSÉ' else 'FICTICIA PERSONA H'||i end,'S'||s,'S'||s,1000+i,'CHEQUE',lpad((20000+i*100+s)::text,7,'0'),(20000+i*100+s)::text,
  case when s<8 then 'ENTREGADO' else 'EXPEDIDO' end,'HISTORICO FICTICIO','semilla@ficticio.test','MANUAL'
 from generate_series(1,21) i,generate_series(1,8) s where i<=20 or s=8;
insert into public.trabajadores(id,obra_id,no_trab,nombres,primer_apellido,contratista,estatus,fecha_alta,periodo_pago,forma_pago)
 select ('7c000000-0000-4000-8000-00000000000'||i)::uuid,'${IDS.obraA}',200+i,'PERSONA GEMELA','FICTICIA','CONTRATISTA FICTICIO','ACTIVO',${BASE}-90,'SEMANAL','CHEQUE' from generate_series(1,2) i;
insert into public.cheques(id,obra_id,trabajador_id,no_trab,contratista,nombre,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,observaciones,creado_por,origen_generacion)
 select ('cd000000-0000-4000-8000-00000000000'||i)::uuid,'${IDS.obraA}',('7c000000-0000-4000-8000-00000000000'||i)::uuid,200+i,'CONTRATISTA FICTICIO','FICTICIA PERSONA GEMELA','S8','S8',1200,'CHEQUE',
  '00300'||i,'300'||i,'EXPEDIDO','GEMELOS FICTICIOS','semilla@ficticio.test','MANUAL' from generate_series(1,2) i;`;
// Q9: cheque expedido antes de importar el banco, cuya obligación (A3) ya está pagada por transferencia (estado histórico).
const SEMILLA_EXPEDIDO_PAGADO=`
insert into public.cheques(id,obra_id,trabajador_id,no_trab,contratista,nombre,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,observaciones,creado_por,cierre_id,origen_generacion)
 values('${X.Q9}','${IDS.obraA}','${IDS.trabA3}',3,'CONTRATISTA FICTICIO','PERSONA A3 FICTICIA','S10','S10',2000,'CHEQUE','0001009','109','EXPEDIDO','EXPEDIDO ANTES DE IMPORTAR BANCO','semilla@ficticio.test','${IDS.cierreA}','CIERRE_NOI');`;
// Q8 y QB: expedidos históricos (S5 y S6) sin obligación vigente.
const SEMILLA_HISTORICO_EXPEDIDO=`
insert into public.cheques(id,obra_id,trabajador_id,no_trab,contratista,nombre,semana,periodo,importe,tipo_pago,num_cheque,consecutivo,estatus,observaciones,creado_por,origen_generacion) values
 ('${X.Q8}','${IDS.obraA}','${IDS.trabA1}',1,'CONTRATISTA FICTICIO','PERSONA A1 FICTICIA','S5','S5',1500,'CHEQUE','0000505','55','EXPEDIDO','HISTORICO FICTICIO','semilla@ficticio.test','MANUAL'),
 ('${X.QB}','${IDS.obraA}','${IDS.trabA1}',1,'CONTRATISTA FICTICIO','PERSONA A1 FICTICIA','S6','S6',1500,'CHEQUE','0000606','66','EXPEDIDO','HISTORICO FICTICIO','semilla@ficticio.test','MANUAL');`;
const PAGO=(id,trab,imp,folio)=>`insert into public.pagos(id,obra_id,trabajador_id,semana,medio,banco,importe,estado,fecha_pago,folio_lote,origen,creado_por) select '${id}','${IDS.obraA}','${trab}','S10','TRANSFERENCIA','BANCO FICTICIO',${imp},'EXITOSO',${BASE}+68,'${folio}','INDIVIDUAL','semilla@ficticio.test';`;

// ---------------------------------------------------------------- utilidades de verificación e interfaz
const esperar=ms=>new Promise(r=>setTimeout(r,ms));
const txt=async(h,sel)=>{const e=await h.page.$(sel);return e?((await e.textContent())||'').replace(/\s+/g,' ').trim():'';};
const visible=async(h,sel)=>{const e=await h.page.$(sel);return !!e&&await e.isVisible();};
async function hasta(fn,ms=15000,cada=100){const lim=Date.now()+ms;let ult;while(Date.now()<lim){try{ult=await fn();if(ult)return ult;}catch(e){ult=null;}await esperar(cada);}return ult;}
function verificador(id){
 const checks=[],t0=Date.now();
 const reg=c=>{c.ms=Date.now()-t0;checks.push(c);if(TRAZA)console.log(`   · ${id} +${c.ms} ms ${c.ok?'ok':'✗'} ${c.paso}`);};
 return {checks,
  ok(cond,{paso,esperado,obtenido,evidencia,tipo}){reg({ok:!!cond,paso,esperado,obtenido:cond?undefined:obtenido,evidencia:cond?undefined:evidencia,tipo:cond?undefined:tipo});return !!cond;},
  falla(paso,esperado,obtenido,evidencia,tipo){reg({ok:false,paso,esperado,obtenido,evidencia,tipo});}};
}
const activos=(h,where,params=[])=>h.sql(`select id,estatus,importe::text,num_cheque,consecutivo,eliminado,tipo_pago,semana,reemplaza_cheque_id,obligacion_id from public.cheques where not eliminado and estatus<>'CANCELADO' and ${where} order by id`,params).then(r=>r.rows);
const cheque=(h,id)=>h.sql('select * from public.cheques where id=$1',[id]).then(r=>r.rows[0]);
const version=async(h,id,perfil='admin')=>(await h.rpc('control_cheque_operar',{p_accion:'PERMISOS',p_datos:{cheque_id:id}},perfil)).version;
async function nToasts(h){return (await h.toasts()).length;}
async function toastsDesde(h,n){return (await h.toasts()).slice(n).map(t=>(/err/.test(t.clase)?'ERR ':'')+t.texto.slice(0,140));}
async function evidencia(h,extra=''){const t=(await h.toasts()).slice(-2).map(x=>x.texto.slice(0,120));return [extra,...h.ultimas(3),...t.map(x=>'toast: '+x),...h.errores.slice(-2).map(e=>'pageerror: '+e)].filter(Boolean).join(' | ').slice(0,400);}
async function cerrarModales(h){await h.page.keyboard.press('Escape').catch(()=>{});await h.page.evaluate(()=>{try{closeModal(true);}catch(e){}});await esperar(100);}
async function refrescarLista(h){await h.page.evaluate(()=>window.PLATINUM_GESTION_CHEQUES?.refrescar?.());await esperar(150);await h.esperarLista();}
// Gestión de cheques: menú de una fila; las opciones bloqueadas por el servidor vienen deshabilitadas con su motivo.
const filaSel=id=>`#gq-tbody tr[data-cheque="${id}"]`;
async function opcionesFila(h,id){
 await h.page.click(`${filaSel(id)} [data-gq="fila-menu"]`);await h.page.waitForSelector('#gq-menu');
 const ops=await h.page.$$eval('#gq-menu [role="menuitem"]',b=>b.map(x=>({texto:(x.childNodes[0]?.textContent||x.textContent).trim(),motivo:x.querySelector('small')?.textContent.trim()||'',habilitada:!x.disabled})));
 return ops;
}
async function menuFila(h,id,opcion){
 await refrescarLista(h);
 if(!await h.page.$(filaSel(id)))return {ok:false,motivo:'fila no visible en la lista'};
 const ops=await opcionesFila(h,id);const op=ops.find(o=>o.texto===opcion);
 if(!op||!op.habilitada){await h.page.keyboard.press('Escape');return {ok:false,motivo:op?op.motivo||'deshabilitada':'no existe la opción',opciones:ops.map(o=>o.texto+(o.habilitada?'':' ✗'))};}
 await h.page.locator('#gq-menu [role="menuitem"]').filter({hasText:opcion}).first().click();return {ok:true};
}
async function capturarFolios(h,id,numero,consecutivo,{doble=false}={}){
 const m=await menuFila(h,id,'Capturar folios');if(!m.ok)return {abierto:false,motivo:m.motivo};
 await h.page.waitForSelector('#gf-numero');
 await h.page.fill('#gf-numero',numero);await h.page.press('#gf-numero','Tab');await h.page.fill('#gf-consecutivo',consecutivo);
 const n0=await nToasts(h);
 if(doble)await h.page.dblclick('#gf-guardar');else await h.page.click('#gf-guardar');
 await hasta(async()=>!(await h.page.$('#gf-guardar'))||(await txt(h,'#gf-error')),10000);await esperar(300);
 const error=await txt(h,'#gf-error'),cerrado=!(await h.page.$('#gf-guardar'));if(!cerrado)await cerrarModales(h);
 return {abierto:true,cerrado,error,toasts:await toastsDesde(h,n0)};
}
async function expedir(h,id,{doble=false}={}){
 const m=await menuFila(h,id,'Expedir');if(!m.ok)return {abierto:false,motivo:m.motivo};
 await h.page.waitForSelector('#chx-confirmar',{timeout:10000});
 if(doble)await h.page.dblclick('#chx-confirmar');else await h.page.click('#chx-confirmar');
 await hasta(async()=>!(await h.page.$('#chx-confirmar'))||(await txt(h,'#chx-error')),10000);await esperar(300);
 const error=await txt(h,'#chx-error'),cerrado=!(await h.page.$('#chx-confirmar'));if(!cerrado)await cerrarModales(h);return {abierto:true,cerrado,error};
}
async function cancelarCheque(h,id,modo,{motivo='CHEQUE DEVUELTO SIN COBRO (PRUEBA)',doble=false,reclic=false}={}){
 traza('cancelar '+id.slice(-2)+' '+modo);
 const m=await menuFila(h,id,modo==='REPOSICION'?'Cancelar y reponer':'Cancelar sin reponer');if(!m.ok)return {abierto:false,motivo:m.motivo};
 traza('menú elegido');await h.page.waitForSelector('#cr-detalle');
 await hasta(async()=>!/Comprobando/.test(await txt(h,'#cr-detalle')),10000);traza('preparado');
 if(!await h.page.$('#cr-motivo')||!await visible(h,'#cr-confirmar')){const texto=await txt(h,'#cr-detalle');await cerrarModales(h);return {abierto:true,confirmable:false,texto};}
 await h.page.fill('#cr-motivo',motivo);
 if(doble)await h.page.dblclick('#cr-confirmar');else await h.page.click('#cr-confirmar');
 traza('confirmado');
 await hasta(async()=>/Cheque cancelado|ya estaba cancelado|ya tiene reposición|ya fue sustituido|operación de pago|ya está pagada|servidor respondió/i.test(await txt(h,'#cr-detalle'))||((await txt(h,'#cr-error'))&&!/Cancelando/.test(await txt(h,'#cr-error'))),12000);await esperar(200);traza('resultado');
 // Tras el resultado, el botón de confirmar debe desaparecer (hidden); se mide como lo ve la persona (estilo calculado).
 const boton=await h.page.$eval('#cr-confirmar',b=>({visible:getComputedStyle(b).display!=='none'&&b.offsetParent!==null,habilitado:!b.disabled,texto:b.textContent.trim()})).catch(()=>null);
 const r={abierto:true,confirmable:true,texto:await txt(h,'#cr-detalle'),error:await txt(h,'#cr-error'),boton};
 if(reclic&&boton?.visible&&boton.habilitado){await h.page.click('#cr-confirmar');await esperar(1200);r.reclic=await txt(h,'#cr-detalle');}
 await cerrarModales(h);return r;
}
// Alta controlada (control_cheque_crear desde «＋ Nuevo cheque»).
async function nuevoCheque(h,{trabajador,semana=10,concepto='NOMINA',motivo='CHEQUE SINTETICO DE PRUEBA E2E',doble=false,confirmar=true}){
 await h.page.click('[data-gq="nuevo"]');await h.page.waitForSelector('#cpr-trabajador',{timeout:15000});
 await h.page.fill('#cpr-semana',String(semana));await h.page.press('#cpr-semana','Tab');
 await h.page.selectOption('#cpr-concepto',concepto);
 await h.page.selectOption('#cpr-trabajador',trabajador);
 return prepararYConfirmar(h,{motivo,doble,confirmar});
}
async function prepararYConfirmar(h,{motivo,doble,confirmar}){
 await h.page.click('#cpr-preparar');
 await hasta(async()=>/Resumen para confirmar/.test(await txt(h,'#cpr-resumen'))||(await txt(h,'#cpr-error')),15000);
 const resumen=await txt(h,'#cpr-resumen'),errorPrep=await txt(h,'#cpr-error'),confirmable=await visible(h,'#cpr-confirmar')&&!(await h.page.isDisabled('#cpr-confirmar'));
 let resultado=null;
 if(confirmable&&confirmar){
  await h.page.fill('#cpr-motivo',motivo);await h.page.check('#cpr-revisado');const n0=await nToasts(h);
  if(doble)await h.page.dblclick('#cpr-confirmar');else await h.page.click('#cpr-confirmar');
  await hasta(async()=>!(await h.page.$('#cpr-crear'))||((await txt(h,'#cpr-error'))&&!/Creando/.test(await txt(h,'#cpr-error'))),15000);await esperar(400);
  resultado={cerrado:!(await h.page.$('#cpr-crear')),error:await txt(h,'#cpr-error'),toasts:await toastsDesde(h,n0)};
 }
 if(await h.page.$('#cpr-crear'))await cerrarModales(h);
 return {resumen,errorPrep,confirmable,resultado};
}
async function abrirPendientes(h,semana=10){
 await h.page.click('[data-gq="pendientes"]');await h.page.waitForSelector('#cpp-semana',{timeout:15000});
 await h.page.fill('#cpp-semana',String(semana));await h.page.click('#cpp-consultar');
 await hasta(async()=>/trabajador\(es\)|Nadie/.test(await txt(h,'#cpp-aviso')+await txt(h,'#cpp-lista')),15000);
}
// Invariantes globales al final de cada prueba (sobre lo que la prueba produjo; las semillas históricas se pueden excluir).
async function invariantes(h,v,{ignorarCheques=[]}={}){
 const dupId=(await h.sql(`select obligacion_id::text k,count(*)::int n from public.cheques where obligacion_id is not null and not eliminado and estatus<>'CANCELADO' group by 1 having count(*)>1`)).rows;
 const dupCtx=(await h.sql(`select o.id::text k,count(*)::int n from public.control_obligaciones_pago o join public.cheques q on q.obra_id=o.obra_id and q.trabajador_id=o.trabajador_id and public.norm_semana(q.semana)=o.semana
    and q.tipo_pago=case when o.tipo='FINIQUITO' then 'FINIQUITO' else 'CHEQUE' end and not q.eliminado and q.estatus<>'CANCELADO' where o.vigente group by 1 having count(*)>1`)).rows;
 v.ok(!dupId.length&&!dupCtx.length,{paso:'invariante',esperado:'≤1 cheque activo por obligación',obtenido:JSON.stringify({por_id:dupId,por_contexto:dupCtx}),tipo:'servidor'});
 const doble=(await h.sql(`select o.id::text obligacion,q.id::text cheque from public.control_obligaciones_pago o
  join public.control_pago_aplicaciones a on a.obligacion_id=o.id and a.retirado_en is null join public.control_evidencias_pago e on e.id=a.evidencia_id and e.pago_id is not null
  join public.cheques q on (q.obligacion_id=o.id or (q.obra_id=o.obra_id and q.trabajador_id=o.trabajador_id and public.norm_semana(q.semana)=o.semana and q.tipo_pago=case when o.tipo='FINIQUITO' then 'FINIQUITO' else 'CHEQUE' end))
   and not q.eliminado and q.estatus<>'CANCELADO'`)).rows.filter(r=>!ignorarCheques.includes(r.cheque));
 v.ok(!doble.length,{paso:'invariante',esperado:'ninguna obligación con cheque activo y transferencia exitosa aplicada',obtenido:JSON.stringify(doble),tipo:'servidor'});
 v.ok(!h.errores.length,{paso:'invariante',esperado:'sin errores de JavaScript en la página',obtenido:h.errores.slice(0,3).join(' | '),tipo:'interfaz'});
}

// ---------------------------------------------------------------- pruebas
const PRUEBAS=[
 {id:'P00',nombre:'Arnés: sesión, centro y gestión de cheques con RLS por perfil',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});
  await h.entrar();await h.abrirGestionCheques();
  const ids=(await h.filasGestion()).map(f=>f.id).sort(),esperados=[IDS.Q1,IDS.Q2,IDS.Q3,IDS.Q6,IDS.Q7].sort();
  v.ok(JSON.stringify(ids)===JSON.stringify(esperados),{paso:'operadorA abre centro A → gestión',esperado:'Q1,Q2,Q3,Q6,Q7',obtenido:ids.map(i=>i.slice(-2)).join(','),tipo:'interfaz'});
  v.ok(h.bloqueadas.every(u=>/fonts\.googleapis|fonts\.gstatic/.test(u)),{paso:'sin red',esperado:'sólo se bloquean fuentes tipográficas',obtenido:h.bloqueadas.join(' '),tipo:'arnés'});
  const c=await s.sesion({perfil:'operadorC',env:h.env});
  await c.entrar({obra:IDS.obraC});await c.abrirGestionCheques();
  const idsC=(await c.filasGestion()).map(f=>f.id);
  v.ok(idsC.length===1&&idsC[0]===IDS.Q4,{paso:'operadorC abre centro C → gestión',esperado:'sólo Q4',obtenido:idsC.join(','),tipo:'servidor'});
  v.ok(!(await c.page.$(`.obra-tab[onclick*="${IDS.obraA}"]`)),{paso:'operadorC barra de centros',esperado:'no ve el centro A',obtenido:'centro A visible',tipo:'interfaz'});
  await invariantes(h,v);
 }},
 {id:'P01',nombre:'Cheque por nómina sin cuenta y por finiquito (creación pendiente ligada a obligación)',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});await h.sembrar(SEMILLA_PERSONAS);
  await h.entrar();await h.abrirGestionCheques();
  const r=await nuevoCheque(h,{trabajador:X.trabA5,concepto:'NOMINA',doble:true});
  const a5=await activos(h,'trabajador_id=$1',[X.trabA5]);
  v.ok(a5.length===1&&a5[0].estatus==='PENDIENTE'&&Number(a5[0].importe)===1650&&!a5[0].num_cheque&&a5[0].obligacion_id===X.obligA5,{paso:'Nuevo cheque nómina sin cuenta (A5, S10), doble clic en Crear',esperado:'1 cheque PENDIENTE $1,650 sin folios, obligacion_id = obligación A5',obtenido:JSON.stringify(a5),evidencia:await evidencia(h,JSON.stringify(r).slice(0,220)),tipo:'servidor'});
  const r2=await nuevoCheque(h,{trabajador:X.trabA5,concepto:'NOMINA'});
  const a5b=await activos(h,'trabajador_id=$1',[X.trabA5]);
  v.ok(a5b.length===1&&!r2.confirmable&&/Ya existe un cheque activo/i.test(r2.resumen),{paso:'Repetir el alta de A5 S10',esperado:'resumen «Ya existe un cheque activo», sin botón Crear; sigue 1 cheque',obtenido:`${a5b.length} activos · confirmable=${r2.confirmable} · ${r2.resumen.slice(0,160)}`,tipo:'interfaz'});
  const r3=await nuevoCheque(h,{trabajador:X.trabA6,concepto:'FINIQUITO'});
  const a6=await activos(h,'trabajador_id=$1',[X.trabA6]);
  v.ok(a6.length===1&&a6[0].tipo_pago==='FINIQUITO'&&Number(a6[0].importe)===3200&&a6[0].estatus==='PENDIENTE'&&a6[0].obligacion_id===X.obligA6,{paso:'Nuevo cheque de finiquito (A6, S10)',esperado:'1 FINIQUITO PENDIENTE $3,200 ligado a la obligación A6',obtenido:JSON.stringify(a6),evidencia:await evidencia(h,JSON.stringify(r3).slice(0,220)),tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P02',nombre:'Baja sin servicio con importe cero: sin cheque ni obligación de pago',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});await h.sembrar(SEMILLA_PERSONAS);
  await h.entrar();await h.abrirGestionCheques();
  const ob0=(await h.sql('select count(*)::int n from public.control_obligaciones_pago where trabajador_id=$1',[X.trabA7])).rows[0].n;
  const r=await nuevoCheque(h,{trabajador:X.trabA7,concepto:'FINIQUITO'});
  const a7=await activos(h,'trabajador_id=$1',[X.trabA7]);
  v.ok(!a7.length&&!r.confirmable&&/No se puede crear|Sin importe|sin servicio|importe/i.test(r.resumen+' '+r.errorPrep),{paso:'Nuevo cheque de finiquito con importe 0 y sin servicio (A7)',esperado:'bloqueo visible, sin botón Crear, sin cheque',obtenido:`${a7.length} cheques · confirmable=${r.confirmable} · ${(r.resumen||r.errorPrep).slice(0,200)}`,tipo:'servidor'});
  const r2=await nuevoCheque(h,{trabajador:X.trabA7,concepto:'NOMINA'});
  v.ok(!r2.confirmable&&!(await activos(h,'trabajador_id=$1',[X.trabA7])).length,{paso:'Nuevo cheque de nómina para A7 (sin servicio)',esperado:'bloqueado, sin cheque',obtenido:`confirmable=${r2.confirmable} · ${(r2.resumen||r2.errorPrep).slice(0,160)}`,tipo:'servidor'});
  const ob=(await h.sql('select count(*)::int n,count(*) filter(where vigente and importe>0)::int pos from public.control_obligaciones_pago where trabajador_id=$1',[X.trabA7])).rows[0];
  v.ok(ob.n===ob0&&ob.pos===0,{paso:'obligaciones de A7 tras revisar',esperado:'no se crea ninguna obligación de pago',obtenido:JSON.stringify(ob),tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P03',nombre:'Prerregistro y guardado repetido: una obligación y un cheque pendiente',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});await h.sembrar(SEMILLA_PERSONAS);
  await h.entrar();await h.abrirGestionCheques();
  await abrirPendientes(h,10);
  const sel=`[data-cpp-sel="${X.trabA5}"]`;
  const hay=await h.page.$(sel),habil=hay&&!(await h.page.isDisabled(sel));
  v.ok(habil,{paso:'Pendientes y prerregistro S10',esperado:'A5 listado y seleccionable',obtenido:hay?'casilla deshabilitada: '+(await h.page.getAttribute(sel,'title')):'A5 no aparece · '+(await txt(h,'#cpp-aviso')).slice(0,160),tipo:'servidor'});
  if(habil){
   await h.page.check(sel);await h.page.fill('#cpp-motivo','SIN CUENTA BANCARIA (PRUEBA E2E)');
   await h.page.dblclick('#cpp-prerregistrar');await hasta(async()=>!(await h.page.isDisabled(sel).catch(()=>true))===false,8000);await esperar(800);
  }
  const pr=(await h.sql(`select id,estado,cheque_id,obligacion_id from public.control_prerregistros_cheque where trabajador_id=$1 and semana=10`,[X.trabA5])).rows;
  v.ok(pr.length===1&&pr[0].estado==='PENDIENTE',{paso:'Prerregistrar A5 con doble clic',esperado:'1 prerregistro PENDIENTE',obtenido:JSON.stringify(pr),evidencia:await evidencia(h,await txt(h,'#cpp-error')),tipo:'servidor'});
  v.ok(!(await activos(h,'trabajador_id=$1',[X.trabA5])).length,{paso:'prerregistro no inserta cheques',esperado:'0 cheques de A5',obtenido:'hay cheque',tipo:'servidor'});
  // Guardado: «Crear cheque…» desde la fila; luego se intenta de nuevo.
  const crearBtn=`[data-cpp-crear="${X.trabA5}"]`;
  if(await h.page.$(crearBtn)){await h.page.click(crearBtn);await h.page.waitForSelector('#cpr-trabajador');await prepararYConfirmar(h,{motivo:'COBRA POR CHEQUE SEGUN PRERREGISTRO',doble:true,confirmar:true});}
  else v.falla('fila A5 en pendientes','botón «Crear cheque…»','no está',await txt(h,'#cpp-lista'),'interfaz');
  await cerrarModales(h);await refrescarLista(h);
  const r2=await nuevoCheque(h,{trabajador:X.trabA5,concepto:'NOMINA'});
  const ob=(await h.sql(`select count(*)::int n from public.control_obligaciones_pago where trabajador_id=$1 and semana=10 and vigente`,[X.trabA5])).rows[0].n;
  const q=await activos(h,'trabajador_id=$1',[X.trabA5]);
  const pr2=(await h.sql(`select estado,cheque_id from public.control_prerregistros_cheque where trabajador_id=$1 and semana=10 and estado<>'CANCELADO'`,[X.trabA5])).rows;
  v.ok(ob===1&&q.length===1&&q[0].estatus==='PENDIENTE'&&q[0].obligacion_id===X.obligA5&&!r2.confirmable,{paso:'crear tras prerregistro y repetir',esperado:'1 obligación vigente y 1 cheque PENDIENTE ligado; la repetición no ofrece crear',obtenido:JSON.stringify({obligaciones:ob,cheques:q.map(x=>[x.estatus,x.obligacion_id&&x.obligacion_id.slice(-2)]),repeticion:r2.confirmable}),tipo:'servidor'});
  v.ok(pr2.length===1&&pr2[0].estado==='CHEQUE_CREADO'&&q[0]&&pr2[0].cheque_id===q[0].id,{paso:'prerregistro tras crear el cheque',esperado:'CHEQUE_CREADO con el cheque creado',obtenido:JSON.stringify(pr2),tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P04',nombre:'Lote del sábado: varias personas con banco y una sin pago → cheque sólo para esa persona',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});
  await h.sembrar(`${SEMILLA_PERSONAS}
   delete from public.cheques where id='${IDS.Q1}';delete from public.control_lotes_cheques_nomina where id='${IDS.loteA}';
   update public.control_obligaciones_pago set metodo='TRANSFERENCIA' where id='${X.obligA5}';${PAGO(X.pagoA5,X.trabA5,1650,'FOLIO-FICTICIO-5')}`);
  await h.entrar();await h.abrirGestionCheques();
  await h.page.evaluate(()=>window.PLATINUM_PAGOS_SABADO.abrir(10));
  await h.page.waitForSelector('#pago-sabado-body table',{timeout:20000});
  await h.page.click('#pago-sabado-body button:has-text("Seleccionar sólo listos")');await esperar(300);
  const marcadas=await h.page.$$eval('#pago-sabado-body input[type=checkbox]:checked',xs=>xs.map(x=>x.getAttribute('aria-label')));
  v.ok(marcadas.length===1&&/ 1$/.test(marcadas[0]),{paso:'Seleccionar sólo listos (S10)',esperado:'sólo #1 (A1 sin pago; A3 y A5 con banco, A2 expedido)',obtenido:JSON.stringify(marcadas),evidencia:(await txt(h,'#pago-sabado-body')).slice(0,240),tipo:'servidor'});
  await h.page.fill('#pago-sabado-reason','LOTE SINTETICO DE PRUEBA E2E');
  const boton=h.page.locator('#pago-sabado-body button',{hasText:'Revisar y confirmar cheques'});
  if(await boton.count()&&!(await boton.isDisabled())){await boton.dblclick();await esperar(1500);if(await boton.count()&&!(await boton.isDisabled().catch(()=>true))){await boton.click().catch(()=>{});await esperar(1200);}}
  else v.falla('confirmar lote','botón «Revisar y confirmar cheques» habilitado','deshabilitado',(await txt(h,'#pago-sabado-body')).slice(0,200),'servidor');
  await cerrarModales(h);
  const nuevos=(await activos(h,`obra_id=$1 and public.norm_semana(semana)=10 and tipo_pago='CHEQUE' and estatus='PENDIENTE'`,[IDS.obraA]));
  v.ok(nuevos.length===1&&(await cheque(h,nuevos[0].id)).trabajador_id===IDS.trabA1&&nuevos[0].obligacion_id===IDS.obligA1,{paso:'confirmar el lote (doble clic y reintento)',esperado:'1 cheque PENDIENTE sólo para A1, ligado a su obligación',obtenido:JSON.stringify(nuevos),evidencia:await evidencia(h),tipo:'servidor'});
  const banco=await activos(h,`trabajador_id = any($1::uuid[]) and public.norm_semana(semana)=10`,[[IDS.trabA3,X.trabA5]]);
  v.ok(!banco.length,{paso:'personas con banco',esperado:'A3 y A5 sin cheque',obtenido:JSON.stringify(banco),tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P05',nombre:'Transferencia importada después del prerregistro o del cheque: sin doble pago',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});await h.sembrar(SEMILLA_PERSONAS+PAGO(X.pagoA1,IDS.trabA1,1500,'FOLIO-FICTICIO-11'));
  await h.entrar();await h.abrirGestionCheques();
  // Prerregistro de A5 por la interfaz.
  await abrirPendientes(h,10);const sel=`[data-cpp-sel="${X.trabA5}"]`;
  if(await h.page.$(sel)&&!(await h.page.isDisabled(sel))){await h.page.check(sel);await h.page.fill('#cpp-motivo','SIN CUENTA BANCARIA (PRUEBA E2E)');await h.page.click('#cpp-prerregistrar');await esperar(1200);}
  await cerrarModales(h);
  const pr0=(await h.sql(`select id from public.control_prerregistros_cheque where trabajador_id=$1 and estado='PENDIENTE'`,[X.trabA5])).rows.length;
  v.ok(pr0===1,{paso:'prerregistrar A5',esperado:'1 prerregistro PENDIENTE',obtenido:String(pr0),tipo:'servidor'});
  // Después del prerregistro llega el comprobante bancario de A5 (importación) y se aplica con el mismo RPC que la
  // conciliación; la carga del archivo bancario no se automatiza aquí.
  await h.sembrar(PAGO(X.pagoA5,X.trabA5,1650,'FOLIO-FICTICIO-5'));
  for(const [ob,pago,imp,k] of [[X.obligA5,X.pagoA5,1650,'51'],[IDS.obligA1,X.pagoA1,1500,'52']]){
   const r=await h.rpcPagina('control_flujo_operar',{p_accion:'APLICAR_PAGO',p_datos:{obligacion_id:ob,pago_id:pago,importe:imp,motivo:'TRANSFERENCIA SINTETICA IMPORTADA',clave_idempotencia:'0e000000-0000-4000-8000-0000000000'+k}});
   v.ok(!r.error,{paso:'aplicar transferencia '+(ob===X.obligA5?'A5 (prerregistrado)':'A1 (cheque Q1 pendiente)'),esperado:'aplicada',obtenido:JSON.stringify(r.error||r.data).slice(0,200),tipo:'servidor'});
  }
  const pr=(await h.sql(`select estado,pago_id from public.control_prerregistros_cheque where trabajador_id=$1`,[X.trabA5])).rows;
  v.ok(pr.length===1&&pr[0].estado==='CUBIERTO_TRANSFERENCIA',{paso:'prerregistro A5 tras la transferencia',esperado:'CUBIERTO_TRANSFERENCIA',obtenido:JSON.stringify(pr),tipo:'servidor'});
  const q1=await cheque(h,IDS.Q1);
  v.ok(q1.eliminado||q1.estatus==='CANCELADO',{paso:'cheque Q1 tras aplicar la transferencia de A1',esperado:'Q1 sustituido (retirado)',obtenido:`estatus ${q1.estatus}, eliminado ${q1.eliminado}`,tipo:'servidor'});
  await refrescarLista(h);
  const r=await nuevoCheque(h,{trabajador:X.trabA5,concepto:'NOMINA'});
  v.ok(!r.confirmable&&!(await activos(h,'trabajador_id=$1',[X.trabA5])).length,{paso:'Nuevo cheque para A5 ya pagada por banco',esperado:'bloqueado con mensaje, sin cheque',obtenido:`confirmable=${r.confirmable} · ${(r.resumen||r.errorPrep).slice(0,160)}`,tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P06',nombre:'Creación manual ligada a obligación y rechazo de importes o contextos inválidos',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});await h.sembrar(SEMILLA_PERSONAS);
  await h.entrar();await h.abrirGestionCheques();
  const r1=await nuevoCheque(h,{trabajador:X.trabA5,semana:11,concepto:'NOMINA'});
  v.ok(!r1.confirmable&&!(await activos(h,`trabajador_id=$1 and public.norm_semana(semana)=11`,[X.trabA5])).length,{paso:'Nuevo cheque A5 en S11 (sin obligación)',esperado:'bloqueado, sin cheque',obtenido:`confirmable=${r1.confirmable} · ${(r1.resumen||r1.errorPrep).slice(0,160)}`,tipo:'servidor'});
  const r2=await nuevoCheque(h,{trabajador:IDS.trabA1,semana:10,concepto:'NOMINA'});
  v.ok(!r2.confirmable&&/Ya existe un cheque activo/i.test(r2.resumen)&&(await activos(h,`trabajador_id=$1 and public.norm_semana(semana)=10`,[IDS.trabA1])).length===1,{paso:'Nuevo cheque A1 S10 con Q1 activo (cheque previo sin obligacion_id)',esperado:'muestra el cheque existente; no crea otro',obtenido:`confirmable=${r2.confirmable} · ${r2.resumen.slice(0,160)}`,tipo:'servidor'});
  const p=await h.rpcPagina('control_cheque_crear',{p_accion:'PREPARAR',p_datos:{obra_id:IDS.obraA,semana:10,trabajador_id:X.trabA5,concepto:'NOMINA'}});
  v.ok(!p.error&&p.data?.obligacion?.id===X.obligA5&&Number(p.data?.importe)===1650,{paso:'PREPARAR A5 S10',esperado:'obligación A5 e importe autoritativo 1650',obtenido:JSON.stringify(p).slice(0,200),tipo:'servidor'});
  const base={obra_id:IDS.obraA,semana:10,trabajador_id:X.trabA5,concepto:'NOMINA',motivo:'PRUEBA DE CONTEXTO ALTERADO'};
  const m1=await h.rpcPagina('control_cheque_crear',{p_accion:'CONFIRMAR',p_datos:{...base,huella:p.data?.huella,importe:9999,operacion_id:'0e000000-0000-4000-8000-000000000061'}});
  const m2=await h.rpcPagina('control_cheque_crear',{p_accion:'CONFIRMAR',p_datos:{...base,huella:'alterada',operacion_id:'0e000000-0000-4000-8000-000000000062'}});
  const m3=await h.rpcPagina('control_cheque_crear',{p_accion:'CONFIRMAR',p_datos:{...base,trabajador_id:X.trabA6,concepto:'FINIQUITO',huella:p.data?.huella,operacion_id:'0e000000-0000-4000-8000-000000000063'}});
  v.ok(!!m1.error&&!!m2.error&&!!m3.error&&!(await activos(h,'trabajador_id = any($1::uuid[])',[[X.trabA5,X.trabA6]])).length,{paso:'CONFIRMAR con importe enviado, huella alterada o contexto cambiado',esperado:'los tres rechazados y sin cheques',obtenido:JSON.stringify([m1,m2,m3].map(x=>x.error?.message||x.data?.estado)).slice(0,240),tipo:'servidor'});
  const otro=await h.rpcPagina('control_cheque_crear',{p_accion:'PREPARAR',p_datos:{obra_id:IDS.obraA,semana:10,trabajador_id:IDS.trabC1,concepto:'NOMINA'}});
  v.ok(!!otro.error||(otro.data?.bloqueos||[]).length>0,{paso:'PREPARAR en centro A con trabajador del centro C',esperado:'rechazo o bloqueo',obtenido:JSON.stringify(otro).slice(0,200),tipo:'servidor'});
  const a=await s.sesion({perfil:'operadorA',env:h.env});await a.entrar();await a.abrirGestionCheques();
  const r3=await nuevoCheque(a,{trabajador:X.trabA5,concepto:'NOMINA'});
  v.ok(!r3.confirmable&&!(await activos(h,'trabajador_id=$1',[X.trabA5])).length,{paso:'operadorA (capturista) intenta crear',esperado:'sin botón Crear: sólo administración o contabilidad',obtenido:`confirmable=${r3.confirmable} · ${(r3.errorPrep||r3.resumen).slice(0,140)}`,tipo:'interfaz'});
  const c=await s.sesion({perfil:'operadorC',env:h.env});await c.entrar({obra:IDS.obraC});
  const pc=await c.rpcPagina('control_cheque_crear',{p_accion:'PREPARAR',p_datos:{obra_id:IDS.obraA,semana:10,trabajador_id:X.trabA5,concepto:'NOMINA'}});
  v.ok(!!pc.error,{paso:'operadorC prepara un cheque del centro A',esperado:'rechazado por permisos',obtenido:JSON.stringify(pc).slice(0,160),tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P07',nombre:'Filtros semana/año/contratista/trabajador, paginación, conteos y nombres similares',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});await h.sembrar(SEMILLA_PERSONAS+SEMILLA_HISTORICO);
  await h.entrar();await h.abrirGestionCheques();
  const cuenta=async(where,params=[])=>(await h.sql(`select count(*)::int n from public.cheques where obra_id='${IDS.obraA}' and not eliminado ${where}`,params)).rows[0].n;
  const resultados=async()=>Number(((await txt(h,'#gq-resultados')).match(/^(\d+)/)||[])[1]);
  const total=await cuenta('');
  v.ok(await resultados()===total,{paso:'conteo sin filtros',esperado:String(total),obtenido:await txt(h,'#gq-resultados'),tipo:'servidor'});
  const conteos=await h.page.$$eval('#gq-stats [data-conteo]',xs=>Object.fromEntries(xs.map(x=>[x.dataset.conteo,Number(x.querySelector('.n').textContent)])));
  const porEstatus=Object.fromEntries((await h.sql(`select estatus,count(*)::int n from public.cheques where obra_id=$1 and not eliminado group by 1`,[IDS.obraA])).rows.map(r=>[r.estatus,r.n]));
  v.ok(['PENDIENTE','EXPEDIDO','ENTREGADO','CANCELADO'].every(k=>(conteos[k]||0)===(porEstatus[k]||0)),{paso:'conteos por estatus',esperado:JSON.stringify(porEstatus),obtenido:JSON.stringify(conteos),tipo:'servidor'});
  const vistos=new Set();let paginas=0;
  for(;;){paginas++;for(const f of await h.filasGestion())vistos.add(f.id);
   const sig=h.page.locator('#gq-pagina [data-gq="pagina"][data-paso="1"]');if(!await sig.count()||await sig.isDisabled())break;await sig.click();await esperar(200);await h.esperarLista();if(paginas>20)break;}
  v.ok(vistos.size===total&&paginas>1,{paso:'recorrer páginas con «Siguiente»',esperado:`${total} filas distintas en varias páginas`,obtenido:`${vistos.size} filas en ${paginas} páginas`,tipo:'interfaz'});
  const filtro=async(sel,valor,esperado,paso)=>{
   if(sel==='#gq-semana'){await h.page.fill(sel,String(valor));await h.page.press(sel,'Tab');}else if(sel==='#gq-q'){await h.page.fill(sel,valor);await h.page.press(sel,'Enter');}else await h.page.selectOption(sel,String(valor));
   await esperar(250);await h.esperarLista();const n=await resultados();v.ok(n===esperado,{paso,esperado:String(esperado),obtenido:String(n),tipo:'servidor'});
   await h.page.click('[data-gq="limpiar"]');await esperar(200);await h.esperarLista();};
  await filtro('#gq-semana',5,await cuenta(`and public.norm_semana(semana)=5`),'filtro semana 5');
  const anio=new Date().getFullYear();
  await filtro('#gq-ejercicio',anio,total,`filtro ejercicio ${anio}`);
  await filtro('#gq-ejercicio',anio-1,0,`filtro ejercicio ${anio-1} (sin cheques de ese año)`);
  await filtro('#gq-contratista','CONTRATISTA UNO',await cuenta(`and contratista='CONTRATISTA UNO'`),'filtro contratista «CONTRATISTA UNO» (existe «CONTRATISTA UNO B»)');
  await filtro('#gq-trabajador','7b000000-0000-4000-8000-000000000001',8,'filtro trabajador H1 (existen H10..H19)');
  await filtro('#gq-q','PERSONA H1',await cuenta(`and nombre ilike '%PERSONA H1%'`),'buscar «PERSONA H1»');
  await filtro('#gq-q','jose',1,'buscar «jose» sin acento (JOSÉ)');
  await h.page.fill('#gq-q','GEMELA');await h.page.press('#gq-q','Enter');await esperar(250);await h.esperarLista();
  const gem=await h.filasGestion();
  v.ok(gem.length===2&&new Set(gem.map(f=>f.id)).size===2,{paso:'dos personas homónimas',esperado:'2 cheques distintos',obtenido:gem.length+' filas',tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P08',nombre:'Captura de número y consecutivo: duplicado, doble clic, error a mitad, cambio concurrente; expedición',async correr(s,v){
  const h=await s.sesion({perfil:'operadorA'});
  await h.entrar();await h.abrirGestionCheques();
  const ex0=await expedir(h,IDS.Q7);
  v.ok(!ex0.abierto&&/consecutivo/i.test(ex0.motivo||''),{paso:'Expedir Q7 sin folios',esperado:'opción deshabilitada con motivo',obtenido:JSON.stringify(ex0),tipo:'interfaz'});
  const d=await capturarFolios(h,IDS.Q1,'0001002','102');
  v.ok(!(await cheque(h,IDS.Q1)).num_cheque&&!!d.error,{paso:'capturar en Q1 el folio de Q2 (mismo centro)',esperado:'rechazo con mensaje y Q1 sin folios',obtenido:JSON.stringify(d),tipo:'servidor'});
  const d6=await capturarFolios(h,IDS.Q1,'0000999','99');
  v.ok(!(await cheque(h,IDS.Q1)).num_cheque&&!!d6.error,{paso:'capturar en Q1 el folio del cancelado Q6',esperado:'rechazo (folio ocupado/anulado)',obtenido:JSON.stringify(d6),tipo:'servidor'});
  const ok=await capturarFolios(h,IDS.Q1,'0001003','103',{doble:true});
  const q1=await cheque(h,IDS.Q1);
  v.ok(q1.num_cheque==='0001003'&&q1.consecutivo==='103'&&!ok.error,{paso:'capturar folio válido en Q1 (doble clic)',esperado:'folios guardados sin error',obtenido:JSON.stringify({num:q1.num_cheque,con:q1.consecutivo,ok}),tipo:'servidor'});
  v.ok(q1.estatus==='PENDIENTE',{paso:'capturar folio no cambia estatus',esperado:'Q1 sigue PENDIENTE',obtenido:q1.estatus,tipo:'servidor'});
  const otro=await capturarFolios(h,IDS.Q7,'0005001','501');
  v.ok((await cheque(h,IDS.Q7)).num_cheque==='0005001'&&!otro.error,{paso:'capturar en Q7 el folio de un cheque del centro C',esperado:'permitido (unicidad por centro)',obtenido:JSON.stringify(otro),tipo:'servidor'});
  // Error a mitad: la base confirma pero la respuesta se pierde; el usuario vuelve a pulsar Guardar.
  const quitar=h.alInvocar(e=>e.nombre==='control_cheque_operar'&&e.accion==='CAPTURAR_FOLIOS',{errorDespues:{message:'Failed to fetch (falla inyectada después de confirmar)'},unaVez:true});
  await menuFila(h,IDS.Q7,'Capturar folios');await h.page.waitForSelector('#gf-numero');
  await h.page.fill('#gf-numero','0001007');await h.page.fill('#gf-consecutivo','107');
  await h.page.click('#gf-guardar');await hasta(async()=>(await txt(h,'#gf-error')),8000);
  const err1=await txt(h,'#gf-error');
  await h.page.click('#gf-guardar').catch(()=>{});await hasta(async()=>!(await h.page.$('#gf-guardar'))||(await txt(h,'#gf-error'))!==err1,8000);await esperar(300);
  const err2=await txt(h,'#gf-error');const q7=await cheque(h,IDS.Q7);quitar();await cerrarModales(h);
  v.ok(q7.num_cheque==='0001007'&&!err2,{paso:'error a mitad y reintento con el mismo formulario (Q7)',esperado:'reintento idempotente: folios guardados y sin error final',obtenido:`primer error='${err1}' · reintento='${err2}' · num='${q7.num_cheque}'`,tipo:'interfaz'});
  // Cambio concurrente: otra sesión captura folios en Q2 mientras esta conserva la versión anterior.
  await refrescarLista(h);await menuFila(h,IDS.Q2,'Capturar folios');await h.page.waitForSelector('#gf-numero');
  const adm=await h.rpc('control_cheque_operar',{p_accion:'CAPTURAR_FOLIOS',p_datos:{cheque_id:IDS.Q2,version:await version(h,IDS.Q2),num_cheque:'0001020',consecutivo:'120',operacion_id:'0e000000-0000-4000-8000-000000000081'}},'admin').catch(e=>({error:e.message}));
  await h.page.fill('#gf-numero','0001021');await h.page.fill('#gf-consecutivo','121');await h.page.click('#gf-guardar');
  await hasta(async()=>!(await h.page.$('#gf-guardar'))||(await txt(h,'#gf-error')),8000);const ec=await txt(h,'#gf-error');await cerrarModales(h);
  const q2=await cheque(h,IDS.Q2);
  v.ok(q2.num_cheque==='0001020'&&!!ec,{paso:'guardar folios de Q2 con versión vieja',esperado:'rechazo claro; se conserva el cambio de la otra sesión',obtenido:`num='${q2.num_cheque}' error='${ec}' admin=${JSON.stringify(adm).slice(0,80)}`,tipo:'servidor'});
  // Expedir Q1 (con folios) con doble clic: una sola aplicación.
  const ex=await expedir(h,IDS.Q1,{doble:true});
  const apl=(await h.sql(`select count(*)::int n from public.control_pago_aplicaciones where obligacion_id=$1 and retirado_en is null`,[IDS.obligA1])).rows[0].n;
  v.ok((await cheque(h,IDS.Q1)).estatus==='EXPEDIDO'&&apl===1&&!ex.error,{paso:'Expedir Q1 (doble clic)',esperado:'EXPEDIDO y 1 aplicación a la obligación A1',obtenido:JSON.stringify({ex,apl,estatus:(await cheque(h,IDS.Q1)).estatus}),tipo:'servidor'});
  // Entrega explícita (ENTREGAR) desde el menú, con doble clic; después ya no se capturan folios.
  const me=await menuFila(h,IDS.Q1,'Marcar entregado');
  if(me.ok){await h.page.waitForSelector('#che-confirmar');await h.page.dblclick('#che-confirmar');await hasta(async()=>!(await h.page.$('#che-confirmar'))||(await txt(h,'#che-error')),10000);await esperar(300);}
  const ent=await txt(h,'#che-error');await cerrarModales(h);
  const ops=await (async()=>{await refrescarLista(h);const o=await opcionesFila(h,IDS.Q1);await h.page.keyboard.press('Escape');return o;})();
  const cap=ops.find(o=>o.texto==='Capturar folios');
  v.ok(me.ok&&(await cheque(h,IDS.Q1)).estatus==='ENTREGADO'&&!ent&&cap&&!cap.habilitada,{paso:'Marcar entregado Q1 (doble clic)',esperado:'ENTREGADO; «Capturar folios» deshabilitado después',obtenido:JSON.stringify({menu:me,estatus:(await cheque(h,IDS.Q1)).estatus,error:ent,capturar:cap}).slice(0,240),tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P09',nombre:'Cancelar pendiente, expedido e histórico, con y sin reposición; reposición única',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});await h.sembrar(SEMILLA_HISTORICO_EXPEDIDO);
  await h.entrar();await h.abrirGestionCheques();
  const r=await cancelarCheque(h,IDS.Q2,'REPOSICION',{doble:true,reclic:true});
  const q2=await cheque(h,IDS.Q2),rep=(await h.sql('select * from public.cheques where reemplaza_cheque_id=$1',[IDS.Q2])).rows;
  v.ok(!(r.boton?.visible&&r.boton?.habilitado),{paso:'tras «Cancelar y reponer» Q2, botón de confirmar',esperado:'oculto (la operación terminó)',obtenido:`«${r.boton?.texto}» sigue visible y habilitado (hidden sin efecto: .btn{display:inline-flex}); al pulsarlo otra vez: ${String(r.reclic||'').slice(0,90)}`,tipo:'interfaz'});
  v.ok(q2.estatus==='CANCELADO'&&rep.length===1&&rep[0].estatus==='PENDIENTE'&&Number(rep[0].importe)===1800&&rep[0].semana==='S10'&&rep[0].trabajador_id===IDS.trabA2&&rep[0].obligacion_id===IDS.obligA2,{paso:'Cancelar y reponer Q2 expedido (doble clic)',esperado:'Q2 CANCELADO y 1 reposición PENDIENTE $1,800 S10 A2 con la obligación A2',obtenido:JSON.stringify({q2:q2.estatus,rep:rep.map(x=>[x.estatus,x.importe,x.semana,x.obligacion_id])}),evidencia:JSON.stringify(r).slice(0,200),tipo:'servidor'});
  const re=await h.rpcPagina('control_cancelar_reponer_cheque',{p_accion:'PREPARAR',p_datos:{cheque_id:IDS.Q2,version:await version(h,IDS.Q2)}});
  const rep2=(await h.sql('select count(*)::int n from public.cheques where reemplaza_cheque_id=$1',[IDS.Q2])).rows[0].n;
  v.ok(rep2===1&&(re.error||['EXISTENTE','COMPLETO'].includes(re.data?.estado)),{paso:'repetir la cancelación de Q2',esperado:'reposición única (EXISTENTE)',obtenido:JSON.stringify(re).slice(0,160),tipo:'servidor'});
  const rh=await cancelarCheque(h,X.Q8,'REPOSICION');
  const rq8=(await h.sql('select * from public.cheques where reemplaza_cheque_id=$1',[X.Q8])).rows;
  v.ok(rq8.length===1&&rq8[0].semana==='S5'&&Number(rq8[0].importe)===1500&&(await cheque(h,X.Q8)).estatus==='CANCELADO',{paso:'Cancelar y reponer el histórico Q8 (S5)',esperado:'1 reposición S5 $1,500',obtenido:JSON.stringify(rq8.map(x=>[x.semana,x.importe]))+' '+JSON.stringify(rh).slice(0,160),tipo:'servidor'});
  const sr=await cancelarCheque(h,X.QB,'SIN_REPOSICION');
  const qb=await cheque(h,X.QB),rqb=(await h.sql('select count(*)::int n from public.cheques where reemplaza_cheque_id=$1',[X.QB])).rows[0].n;
  v.ok(qb.estatus==='CANCELADO'&&rqb===0&&qb.num_cheque==='0000606',{paso:'Cancelar sin reponer el histórico QB (S6)',esperado:'CANCELADO, folios conservados, sin reposición',obtenido:JSON.stringify({estatus:qb.estatus,num:qb.num_cheque,rep:rqb,sr}).slice(0,200),tipo:'servidor'});
  const p7=await menuFila(h,IDS.Q7,'Cancelar sin reponer');if(p7.ok)await cerrarModales(h);
  v.ok(!p7.ok&&/Eliminar/i.test(p7.motivo||''),{paso:'Cancelar sin reponer Q7 (pendiente sin folios)',esperado:'deshabilitado: usar Eliminar',obtenido:JSON.stringify(p7),tipo:'interfaz'});
  await capturarFolios(h,IDS.Q1,'0001003','103');
  const pc=await cancelarCheque(h,IDS.Q1,'SIN_REPOSICION');
  const q1=await cheque(h,IDS.Q1);
  const ob1=(await h.sql(`select vigente,(select count(*) from public.control_pago_aplicaciones a where a.obligacion_id=o.id and a.retirado_en is null)::int apl from public.control_obligaciones_pago o where id=$1`,[IDS.obligA1])).rows[0];
  v.ok(q1.estatus==='CANCELADO'&&q1.num_cheque==='0001003'&&ob1.vigente&&ob1.apl===0,{paso:'Cancelar sin reponer Q1 (pendiente con folios)',esperado:'CANCELADO con folios; obligación A1 vigente y pendiente',obtenido:JSON.stringify({estatus:q1.estatus,num:q1.num_cheque,ob1,pc}).slice(0,220),tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P09B',nombre:'Histórico sin obligación ligado 1:1 por el relleno: expedir y reponer conservando la obligación',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});
  // Q1, Q2 y Q3 existían antes de la migración sin obligacion_id; Q7 (S9) no tiene obligación vigente.
  const ligas=Object.fromEntries((await h.sql(`select id::text,obligacion_id::text from public.cheques where id = any($1::uuid[])`,[[IDS.Q1,IDS.Q2,IDS.Q3,IDS.Q7]])).rows.map(r=>[r.id,r.obligacion_id]));
  const reg=(await h.sql(`select cheque_id::text,obligacion_id::text from platinum_internal.cheques_relleno_obligacion where revertido_en is null`).catch(()=>({rows:[]}))).rows;
  v.ok(ligas[IDS.Q1]===IDS.obligA1&&ligas[IDS.Q2]===IDS.obligA2&&ligas[IDS.Q3]===IDS.obligA4&&ligas[IDS.Q7]===null,{paso:'relleno de la migración sobre cheques previos',esperado:'Q1→A1, Q2→A2, Q3→A4 (1:1); Q7 sin obligación queda nulo',obtenido:JSON.stringify(Object.fromEntries(Object.entries(ligas).map(([k,x])=>[k.slice(-2),x&&x.slice(-2)]))),tipo:'servidor'});
  v.ok(reg.some(r=>r.cheque_id===IDS.Q1&&r.obligacion_id===IDS.obligA1),{paso:'registro del relleno (respaldo para revertir)',esperado:'Q1→A1 registrado',obtenido:JSON.stringify(reg.map(r=>[r.cheque_id.slice(-2),r.obligacion_id.slice(-2)])),tipo:'servidor'});
  await h.entrar();await h.abrirGestionCheques();
  const f=await capturarFolios(h,IDS.Q1,'0001003','103');
  const ex=await expedir(h,IDS.Q1);
  const q1=await cheque(h,IDS.Q1),apl=(await h.sql(`select count(*)::int n from public.control_pago_aplicaciones where obligacion_id=$1 and retirado_en is null`,[IDS.obligA1])).rows[0].n;
  v.ok(q1.estatus==='EXPEDIDO'&&q1.obligacion_id===IDS.obligA1&&apl===1,{paso:'capturar folios y Expedir Q1',esperado:'EXPEDIDO, sigue ligado a A1 y 1 aplicación',obtenido:JSON.stringify({folios:f.error||'ok',ex,estatus:q1.estatus,ob:q1.obligacion_id&&q1.obligacion_id.slice(-2),apl}).slice(0,240),tipo:'servidor'});
  const r=await cancelarCheque(h,IDS.Q1,'REPOSICION',{reclic:true});
  const q1b=await cheque(h,IDS.Q1),rep=(await h.sql('select * from public.cheques where reemplaza_cheque_id=$1',[IDS.Q1])).rows;
  v.ok(q1b.estatus==='CANCELADO'&&q1b.obligacion_id===IDS.obligA1&&rep.length===1&&rep[0].estatus==='PENDIENTE'&&Number(rep[0].importe)===1500&&rep[0].semana==='S10'&&rep[0].obligacion_id===IDS.obligA1,{paso:'Cancelar y reponer Q1',esperado:'Q1 CANCELADO y 1 reposición PENDIENTE $1,500 S10 con la obligación A1',obtenido:JSON.stringify({q1:[q1b.estatus,q1b.obligacion_id&&q1b.obligacion_id.slice(-2)],rep:rep.map(x=>[x.estatus,x.importe,x.semana,x.obligacion_id&&x.obligacion_id.slice(-2)])}),evidencia:JSON.stringify(r).slice(0,200),tipo:'servidor'});
  v.ok(!(r.boton?.visible&&r.boton?.habilitado),{paso:'estado final del modal de reposición',esperado:'sólo «Cerrar»',obtenido:JSON.stringify(r.boton),tipo:'interfaz'});
  await invariantes(h,v);
 }},
 {id:'P10',nombre:'Reposición con obligación ya pagada: bloqueo y mensaje claro',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});await h.sembrar(SEMILLA_EXPEDIDO_PAGADO);
  await h.entrar();await h.abrirGestionCheques();
  const r=await cancelarCheque(h,X.Q9,'REPOSICION');
  const rep=(await h.sql('select count(*)::int n from public.cheques where reemplaza_cheque_id=$1',[X.Q9])).rows[0].n;
  // El bloqueo puede mostrarse en el menú (opción deshabilitada con su motivo) o en la confirmación.
  const mensaje=r.abierto?r.texto:r.motivo;
  v.ok(!r.confirmable&&/pagad|pago|transfer|liquid/i.test(mensaje||'')&&rep===0,{paso:'Cancelar y reponer Q9 (obligación A3 pagada por banco)',esperado:'bloqueo con mensaje del pago; sin reposición',obtenido:JSON.stringify({...r,rep}).slice(0,240),tipo:'servidor'});
  if(!r.abierto){const det=await h.rpcPagina('control_cancelar_reponer_cheque',{p_accion:'PREPARAR',p_datos:{cheque_id:X.Q9,version:await version(h,X.Q9)}});
   v.ok(!!det.error||/BLOQUEADO|PAGAD/.test(det.data?.estado||''),{paso:'PREPARAR de reposición de Q9 (servidor)',esperado:'BLOQUEADO_PAGO o rechazo',obtenido:JSON.stringify(det).slice(0,200),tipo:'servidor'});}
  await invariantes(h,v,{ignorarCheques:[X.Q9]});
 }},
 {id:'P11',nombre:'Eliminar pendiente sin folios (obligación sigue disponible) y bloqueo de uno capturado',async correr(s,v){
  const h=await s.sesion({perfil:'contadora'});
  await h.entrar();await h.abrirGestionCheques();
  const m=await menuFila(h,IDS.Q1,'Eliminar captura');
  if(m.ok){await h.page.waitForSelector('#del-motivo',{timeout:10000});await h.page.fill('#del-motivo','CAPTURA DUPLICADA DE PRUEBA');await h.page.dblclick('#del-chq-btn');await hasta(async()=>!(await h.page.$('#del-chq-btn')),10000);await cerrarModales(h);}
  const q1=await cheque(h,IDS.Q1);
  const ob=(await h.sql(`select o.vigente,(select count(*) from public.control_pago_aplicaciones a where a.obligacion_id=o.id and a.retirado_en is null)::int apl from public.control_obligaciones_pago o where o.id=$1`,[IDS.obligA1])).rows[0];
  v.ok(m.ok&&q1.eliminado===true&&!!q1.motivo_eliminado,{paso:'Eliminar captura Q1 (pendiente sin folios, doble clic)',esperado:'retiro lógico con motivo',obtenido:`menú=${JSON.stringify(m)} eliminado=${q1.eliminado}`,evidencia:await evidencia(h),tipo:'servidor'});
  v.ok(ob.vigente&&ob.apl===0,{paso:'obligación A1 tras eliminar Q1',esperado:'vigente y sin aplicación',obtenido:JSON.stringify(ob),tipo:'servidor'});
  await abrirPendientes(h,10);
  const fila=await txt(h,`#cpp-lista tr[data-trabajador="${IDS.trabA1}"]`);await cerrarModales(h);
  v.ok(!!fila&&!/Cheque (PENDIENTE|EXPEDIDO)/.test(fila),{paso:'Pendientes S10 tras eliminar Q1',esperado:'A1 vuelve a aparecer pendiente, sin cheque',obtenido:fila.slice(0,200)||'A1 no aparece',tipo:'servidor'});
  await capturarFolios(h,IDS.Q7,'0001007','107');
  const m7=await menuFila(h,IDS.Q7,'Eliminar captura');if(m7.ok)await cerrarModales(h);
  const el=await h.rpcPagina('control_eliminar_cheque',{p_cheque_id:IDS.Q7,p_motivo:'FOLIO CAPTURADO POR ERROR EN PRUEBA'});
  const q7=await cheque(h,IDS.Q7);
  v.ok(!m7.ok&&!!el.error&&!q7.eliminado,{paso:'Eliminar Q7 con folios capturados (menú y RPC)',esperado:'bloqueado: debe cancelarse, no eliminarse',obtenido:JSON.stringify({menu:m7,rpc:el.error?.message||'sin error',eliminado:q7.eliminado}).slice(0,240),tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P12',nombre:'Permisos por rol y centro; acceso cruzado',async correr(s,v){
  const h=await s.sesion({perfil:'consultaA'});
  await h.entrar();await h.abrirGestionCheques();
  v.ok(!(await h.page.$('#gq-tbody [data-gq="captura"]'))&&!(await h.page.$('#gq-tbody [data-gq="fila-menu"]')),{paso:'consultaA en gestión',esperado:'sin captura ni menú de acciones',obtenido:'hay controles de escritura',tipo:'interfaz'});
  v.ok(await h.page.isHidden('[data-gq="nuevo"]')&&await h.page.isHidden('[data-gq="pendientes"]'),{paso:'consultaA en gestión',esperado:'sin «Nuevo cheque» ni «Pendientes y prerregistro»',obtenido:'visibles',tipo:'interfaz'});
  const f=await h.rpcPagina('control_cheque_operar',{p_accion:'CAPTURAR_FOLIOS',p_datos:{cheque_id:IDS.Q1,version:await version(h,IDS.Q1),num_cheque:'0009999',consecutivo:'999',operacion_id:'0e000000-0000-4000-8000-000000000121'}});
  const u=await h.page.evaluate(id=>sb.from('cheques').update({num_cheque:'0009998'}).eq('id',id).select('id').then(r=>({n:(r.data||[]).length,e:r.error?.message})),IDS.Q1);
  v.ok(!!f.error&&!(await cheque(h,IDS.Q1)).num_cheque&&u.n===0,{paso:'consultaA escribe folios de Q1 (RPC y tabla)',esperado:'rechazado; Q1 intacto',obtenido:JSON.stringify({rpc:f.error?.message||'sin error',tabla:u}),tipo:'servidor'});
  const c=await s.sesion({perfil:'operadorC',env:h.env});await c.entrar({obra:IDS.obraC});
  const leer=await c.page.evaluate(o=>sb.from('cheques').select('id').eq('obra_id',o).then(r=>(r.data||[]).length),IDS.obraA);
  const ls=await c.rpcPagina('control_cheques_listar',{p_datos:{obra_ids:[IDS.obraA]}});
  const el=await c.rpcPagina('control_cheque_operar',{p_accion:'ELIMINAR',p_datos:{cheque_id:IDS.Q7,version:await version(h,IDS.Q7),motivo:'ACCESO CRUZADO DE PRUEBA',operacion_id:'0e000000-0000-4000-8000-000000000122'}});
  const cr=await c.rpcPagina('control_cancelar_reponer_cheque',{p_accion:'PREPARAR',p_datos:{cheque_id:IDS.Q2,version:await version(h,IDS.Q2)}});
  v.ok(leer===0&&(!!ls.error||!(ls.data?.filas||[]).length)&&!!el.error&&!!cr.error,{paso:'operadorC sobre el centro A (tabla, listar, eliminar, reponer)',esperado:'0 filas y operaciones rechazadas',obtenido:JSON.stringify({leer,listar:ls.error?.message||(ls.data?.filas||[]).length,eliminar:el.error?.message||'sin error',reponer:cr.error?.message||cr.data?.estado}).slice(0,240),tipo:'servidor'});
  const a=await s.sesion({perfil:'operadorA',env:h.env});await a.entrar();await a.abrirGestionCheques();
  const m=await menuFila(a,IDS.Q7,'Eliminar captura');if(m.ok)await cerrarModales(a);
  const ea=await a.rpcPagina('control_eliminar_cheque',{p_cheque_id:IDS.Q7,p_motivo:'INTENTO SIN PERMISO'});
  const sa=await a.rpcPagina('control_cancelar_reponer_cheque',{p_accion:'CANCELAR_SIN_REPOSICION',p_datos:{paso:'PREPARAR',cheque_id:IDS.Q2,version:await version(h,IDS.Q2),operacion_id:'0e000000-0000-4000-8000-000000000123'}});
  const ins=await a.page.evaluate(o=>sb.from('cheques').insert({obra_id:o,nombre:'DIRECTO',semana:'S10',importe:1,tipo_pago:'CHEQUE',estatus:'PENDIENTE'}).then(r=>r.error?.message||'insertado'),IDS.obraA);
  v.ok(!m.ok&&!!ea.error&&!!sa.error&&ins!=='insertado'&&!(await cheque(h,IDS.Q7)).eliminado,{paso:'operadorA sin permiso de eliminar (menú, RPC, cancelar sin reponer, inserción directa)',esperado:'todo rechazado',obtenido:JSON.stringify({menu:m.ok,eliminar:ea.error?.message||'sin error',sin_reponer:sa.error?.message||sa.data?.estado,insercion:ins}).slice(0,260),tipo:'servidor'});
  const sp=await s.sesion({perfil:'sinPerfil',env:h.env});
  await sp.page.goto(sp.base+'/index.html');await esperar(2500);
  const n=await sp.page.evaluate(()=>typeof sb!=='undefined'&&sb?sb.from('cheques').select('id').then(r=>(r.data||[]).length):-1);
  const ln=await sp.rpcPagina('control_cheques_listar',{p_datos:{obra_ids:[IDS.obraA]}}).catch(e=>({error:{message:e.message}}));
  v.ok(n===0&&(!!ln.error||!(ln.data?.filas||[]).length),{paso:'sesión sin perfil',esperado:'0 cheques visibles por tabla y por listar',obtenido:JSON.stringify({tabla:n,listar:ln.error?.message||(ln.data?.filas||[]).length}),tipo:'servidor'});
  await invariantes(h,v);
 }},
 {id:'P13',nombre:'Confirmaciones concurrentes y reintentos (dos sesiones de interfaz + PostgreSQL 16 real)',async correr(s,v){
  const a=await s.sesion({perfil:'contadora'});const b=await s.sesion({perfil:'contadora',env:a.env});
  for(const h of [a,b]){await h.entrar();await h.abrirGestionCheques();}
  for(const [h,n] of [[a,'0001031'],[b,'0001032']]){await menuFila(h,IDS.Q1,'Capturar folios');await h.page.waitForSelector('#gf-numero');await h.page.fill('#gf-numero',n);await h.page.fill('#gf-consecutivo',n.slice(-3));}
  await Promise.all([a.page.click('#gf-guardar'),b.page.click('#gf-guardar')]);await esperar(1500);
  const errores=[];for(const h of [a,b]){errores.push(await txt(h,'#gf-error'));await cerrarModales(h);}
  const q1=await cheque(a,IDS.Q1);
  v.ok(['0001031','0001032'].includes(q1.num_cheque)&&errores.filter(Boolean).length===1,{paso:'interfaz: dos sesiones guardan folios de Q1 a la vez',esperado:'una gana, la otra recibe rechazo por versión',obtenido:JSON.stringify({num:q1.num_cheque,errores}),tipo:'servidor'});
  for(const h of [a,b]){await menuFila(h,IDS.Q2,'Cancelar y reponer');await h.page.waitForSelector('#cr-detalle');await hasta(async()=>!(await h.page.isDisabled('#cr-confirmar')),10000);await h.page.fill('#cr-motivo','DEVUELTO SIN COBRO CONCURRENTE');}
  await Promise.all([a.page.click('#cr-confirmar'),b.page.click('#cr-confirmar')]);await esperar(2000);
  const rep=(await a.sql('select count(*)::int n from public.cheques where reemplaza_cheque_id=$1',[IDS.Q2])).rows[0].n;
  v.ok(rep===1&&(await cheque(a,IDS.Q2)).estatus==='CANCELADO',{paso:'interfaz: dos sesiones cancelan y reponen Q2 a la vez',esperado:'1 sola reposición',obtenido:`${rep} reposiciones`,tipo:'servidor'});
  for(const h of [a,b])await cerrarModales(h);
  await invariantes(a,v);
  // La parte PostgreSQL 16 corre después, con el navegador ya cerrado (no se cargan ambos a la vez).
 }}
];

// ---------------------------------------------------------------- P13: concurrencia real en PostgreSQL 16 (clúster propio)
const PG16={bin:'/usr/lib/postgresql/16/bin',dir:'/var/lib/postgresql/agente4_e2e',puerto:55433};
const PAQ=path.join(E.REPO,'work/fixtures_privadas/cheques_20261207');
const conexion=bd=>`host=${PG16.dir} port=${PG16.puerto} user=postgres dbname=${bd}`;
function psql(bd,sql,{archivo=null,tolerante=false}={}){
 const args=[conexion(bd),'-X','-q','-At','-v','ON_ERROR_STOP='+(tolerante?0:1)];if(archivo)args.push('-f',archivo);
 return execFileSync('psql',args,{encoding:'utf8',input:archivo?'':sql,env:{...process.env,PGOPTIONS:'-c check_function_bodies=off'},stdio:['pipe','pipe',tolerante?'pipe':'pipe'],maxBuffer:64*1024*1024});
}
function psqlAsync(bd,sql){return new Promise(res=>{const p=spawn('psql',[conexion(bd),'-X','-q','-At','-v','ON_ERROR_STOP=0'],{stdio:['pipe','pipe','pipe']});let out='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);p.on('close',()=>res(out.trim()));p.stdin.end(sql);});}
const PERFIL_SQL=p=>`set role authenticated;select set_config('request.jwt.claims','${JSON.stringify({sub:E.USUARIOS[p].id,email:E.USUARIOS[p].email,role:'authenticated'})}',false) \\g /dev/null\n`;
async function plantillaPg16(){
 if(!fs.existsSync(PG16.bin+'/initdb'))return 'sin binarios de PostgreSQL 16';
 try{execFileSync('psql',['--version'],{stdio:'ignore'});execFileSync('id',['postgres'],{stdio:'ignore'});}catch{return 'sin psql o sin usuario postgres';}
 const su=c=>execFileSync('su',['postgres','-s','/bin/sh','-c',c],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
 su(`mkdir -p ${PG16.dir} && { test -d ${PG16.dir}/data || ${PG16.bin}/initdb -D ${PG16.dir}/data -A trust -U postgres >/dev/null; } && { ${PG16.bin}/pg_ctl -D ${PG16.dir}/data status >/dev/null || ${PG16.bin}/pg_ctl -D ${PG16.dir}/data -l ${PG16.dir}/log -o "-k ${PG16.dir} -p ${PG16.puerto} -c listen_addresses='' -c shared_buffers=32MB -c max_connections=20" -w start >/dev/null; }`);
 const plantilla='e2e_base_'+Date.now().toString(36);
 psql('postgres',`create database ${plantilla}`);
 psql('postgres',"do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;end if;end$$");
 const tmp=path.join(os.tmpdir(),'e2e_esquema_'+process.pid+'.sql');fs.writeFileSync(tmp,fs.readFileSync(path.join(PAQ,'01_esquema.sql'),'utf8').split('\n').filter(l=>!/^create role anon/.test(l)).join('\n'));
 const orden=[tmp,path.join(PAQ,'03_stubs.sql'),...fs.readdirSync(PAQ).filter(n=>/^02_funciones_.*\.sql$/.test(n)).sort().map(n=>path.join(PAQ,n)),path.join(PAQ,'04_triggers_rls_grants.sql'),path.join(PAQ,'05_datos_sinteticos.sql'),
  path.join(E.REPO,'supabase/migrations/20261207100000_cheques_integridad.sql')];
 try{for(const f of orden)psql(plantilla,null,{archivo:f});}finally{fs.unlinkSync(tmp);}
 psql(plantilla,'drop function if exists platinum_internal.pagos_revision(uuid,integer)');
 for(const f of ['agente1/prod_definiciones.sql','agente1/stubs_prueba.sql'])psql(plantilla,null,{archivo:path.join(PAQ,f)});
 psql(plantilla,null,{archivo:path.join(E.REPO,'supabase/migrations/20261207110000_cheques_obligaciones_prerregistro.sql')});
 return {plantilla};
}
async function concurrenciaPg16(v){
 let base;try{base=await plantillaPg16();}catch(e){v.falla('PostgreSQL 16','plantilla con paquete + 100000 + copias del agente 1 + 110000',String(e.stderr||e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0,240),null,'arnés');return;}
 if(typeof base==='string'){v.omitidas=['PostgreSQL 16: '+base];return;}
 psql(base.plantilla,SEMILLA_PERSONAS.replace(/^/,'set session_replication_role=replica;')+';set session_replication_role=origin;');
 const bdDe=k=>{const n=base.plantilla+'_'+k;psql('postgres',`create database ${n} template ${base.plantilla}`);return n;};
 const ver=(bd,id)=>psql(bd,PERFIL_SQL('admin')+`select (public.control_cheque_operar('PERMISOS',jsonb_build_object('cheque_id','${id}'))->>'version');`).trim().split('\n').pop();
 const dos=async(bd,s1,s2,retraso=150)=>{const p1=psqlAsync(bd,s1);await esperar(retraso);const p2=psqlAsync(bd,s2);return Promise.all([p1,p2]);};
 const res=x=>{const l=x.split('\n').filter(Boolean);return (l.find(y=>/ERROR/.test(y))||l[0]||'').replace(/^.*ERROR:\s*/,'ERROR ').slice(0,90);};
 const tx=(perfil,cuerpo,pausa=1.5)=>`${PERFIL_SQL(perfil)}begin;\n${cuerpo};\nselect pg_sleep(${pausa});\ncommit;\n`;
 const cas=[];
 try{
  // K1: mismo folio en dos cheques del centro a la vez.
  {const bd=bdDe('k1');const v1=ver(bd,IDS.Q1),v7=ver(bd,IDS.Q7);
   const r=await dos(bd,tx('contadora',`select public.control_cheque_operar('CAPTURAR_FOLIOS','{"cheque_id":"${IDS.Q1}","version":"${v1}","num_cheque":"0003001","consecutivo":"301","operacion_id":"0e000000-0000-4000-8000-0000000001a1"}')->>'num_cheque'`),
    tx('contadora',`select public.control_cheque_operar('CAPTURAR_FOLIOS','{"cheque_id":"${IDS.Q7}","version":"${v7}","num_cheque":"0003001","consecutivo":"301","operacion_id":"0e000000-0000-4000-8000-0000000001a2"}')->>'num_cheque'`,0));
   const n=Number(psql(bd,`select count(*) from cheques where platinum_internal.folio_canonico(num_cheque)=platinum_internal.folio_canonico('0003001') and not eliminado`).trim());
   cas.push(['K1 mismo folio en Q1 y Q7 a la vez','1 cheque con el folio, el otro rechazado',n===1,`${n} cheques · ${r.map(res).join(' ‖ ')}`]);}
  // K2: doble EXPEDIR del mismo cheque con operaciones distintas.
  {const bd=bdDe('k2');psql(bd,PERFIL_SQL('contadora')+`select public.control_cheque_operar('CAPTURAR_FOLIOS','{"cheque_id":"${IDS.Q1}","version":"${ver(bd,IDS.Q1)}","num_cheque":"0003002","consecutivo":"302","operacion_id":"0e000000-0000-4000-8000-0000000001b0"}')`);
   const v1=ver(bd,IDS.Q1);
   const r=await dos(bd,tx('contadora',`select public.control_cheque_operar('EXPEDIR','{"cheque_id":"${IDS.Q1}","version":"${v1}","operacion_id":"0e000000-0000-4000-8000-0000000001b1"}')->>'estatus'`),
    tx('contadora',`select public.control_cheque_operar('EXPEDIR','{"cheque_id":"${IDS.Q1}","version":"${v1}","operacion_id":"0e000000-0000-4000-8000-0000000001b2"}')->>'estatus'`,0));
   const apl=Number(psql(bd,`select count(*) from control_pago_aplicaciones where obligacion_id='${IDS.obligA1}' and retirado_en is null`).trim()),est=psql(bd,`select estatus from cheques where id='${IDS.Q1}'`).trim();
   cas.push(['K2 doble EXPEDIR de Q1','EXPEDIDO, 1 aplicación, la otra rechazada por versión',est==='EXPEDIDO'&&apl===1&&r.some(x=>/40001|cambi|versi/i.test(x)),`${est} · aplicaciones=${apl} · ${r.map(res).join(' ‖ ')}`]);
   // K3: reintento con la misma operacion_id tras confirmar.
   const rr=psql(bd,PERFIL_SQL('contadora')+`select public.control_cheque_operar('EXPEDIR','{"cheque_id":"${IDS.Q1}","version":"${v1}","operacion_id":"0e000000-0000-4000-8000-0000000001b1"}')->>'repetida'`,{tolerante:true}).trim();
   const apl2=Number(psql(bd,`select count(*) from control_pago_aplicaciones where obligacion_id='${IDS.obligA1}' and retirado_en is null`).trim());
   cas.push(['K3 reintento de EXPEDIR con la misma operacion_id','repetida=true, sin nueva aplicación',/true/.test(rr)&&apl2===1,`repetida=${rr.slice(-60)} · aplicaciones=${apl2}`]);}
  // K4: dos reposiciones concurrentes de Q2 con operaciones distintas.
  {const bd=bdDe('k4');const v2=ver(bd,IDS.Q2);
   const conf=k=>`select public.control_cancelar_reponer_cheque('CONFIRMAR',jsonb_build_object('cheque_id','${IDS.Q2}','operacion_id','0e000000-0000-4000-8000-0000000001c${k}','version','${v2}','confirmacion','CANCELAR Y CREAR REPOSICION','motivo','DEVUELTO SIN COBRO K4'))->>'estado'`;
   const r=await dos(bd,tx('contadora',conf(1)),tx('contadora',conf(2),0));
   const n=Number(psql(bd,`select count(*) from cheques where reemplaza_cheque_id='${IDS.Q2}' and not eliminado and estatus<>'CANCELADO'`).trim());
   cas.push(['K4 dos «Cancelar y reponer» de Q2 a la vez','1 reposición',n===1,`${n} reposiciones · ${r.map(res).join(' ‖ ')}`]);}
  // K5: dos altas controladas concurrentes del mismo finiquito (A6) con operaciones distintas.
  {const bd=bdDe('k5');const prep=JSON.parse(psql(bd,PERFIL_SQL('contadora')+`select public.control_cheque_crear('PREPARAR','{"obra_id":"${IDS.obraA}","semana":10,"trabajador_id":"${X.trabA6}","concepto":"FINIQUITO"}')`).trim().split('\n').pop()||'{}');
   const conf=k=>`select public.control_cheque_crear('CONFIRMAR',jsonb_build_object('obra_id','${IDS.obraA}','semana',10,'trabajador_id','${X.trabA6}','concepto','FINIQUITO','huella','${prep.huella||''}','motivo','FINIQUITO SIN TRANSFERENCIA K5','operacion_id','0e000000-0000-4000-8000-0000000001d${k}'))->>'estado'`;
   const r=await dos(bd,tx('contadora',conf(1)),tx('contadora',conf(2),0));
   const n=Number(psql(bd,`select count(*) from cheques where trabajador_id='${X.trabA6}' and not eliminado and estatus<>'CANCELADO'`).trim());
   cas.push(['K5 dos CONFIRMAR de alta para A6 a la vez','1 cheque; la otra CHEQUE_EXISTENTE o rechazo',n===1&&!!prep.huella,`${n} cheques · huella=${!!prep.huella} · ${r.map(res).join(' ‖ ')}`]);}
  // K6: dos PRERREGISTRAR concurrentes de A5 con claves distintas.
  {const bd=bdDe('k6');const pre=k=>`select public.control_pagos_sabado('PRERREGISTRAR',jsonb_build_object('obra_id','${IDS.obraA}','semana',10,'ids',jsonb_build_array('${X.trabA5}'),'motivo','SIN CUENTA BANCARIA K6','clave_idempotencia','0e000000-0000-4000-8000-0000000001e${k}'))::text`;
   const r=await dos(bd,tx('contadora',pre(1)),tx('contadora',pre(2),0));
   const n=Number(psql(bd,`select count(*) from control_prerregistros_cheque where trabajador_id='${X.trabA5}' and estado<>'CANCELADO'`).trim());
   cas.push(['K6 dos PRERREGISTRAR de A5 a la vez','1 prerregistro vigente',n===1,`${n} prerregistros · ${r.map(res).join(' ‖ ')}`]);}
  // K7: transferencia aplicada mientras se da de alta un cheque para la misma obligación (A5).
  {const bd=bdDe('k7');psql(bd,`set session_replication_role=replica;${PAGO(X.pagoA5,X.trabA5,1650,'FOLIO-K7')}set session_replication_role=origin;`);
   const prep=JSON.parse(psql(bd,PERFIL_SQL('contadora')+`select public.control_cheque_crear('PREPARAR','{"obra_id":"${IDS.obraA}","semana":10,"trabajador_id":"${X.trabA5}","concepto":"NOMINA"}')`).trim().split('\n').pop()||'{}');
   const r=await dos(bd,tx('admin',`select public.control_flujo_operar('APLICAR_PAGO','{"obligacion_id":"${X.obligA5}","pago_id":"${X.pagoA5}","importe":1650,"motivo":"TRANSFERENCIA K7 CONCURRENTE","clave_idempotencia":"0e000000-0000-4000-8000-0000000001f1"}')::text`),
    tx('contadora',`select public.control_cheque_crear('CONFIRMAR',jsonb_build_object('obra_id','${IDS.obraA}','semana',10,'trabajador_id','${X.trabA5}','concepto','NOMINA','huella','${prep.huella||''}','motivo','ALTA CONCURRENTE K7','operacion_id','0e000000-0000-4000-8000-0000000001f2'))->>'estado'`,0));
   const act=Number(psql(bd,`select count(*) from cheques where trabajador_id='${X.trabA5}' and not eliminado and estatus<>'CANCELADO'`).trim()),apl=Number(psql(bd,`select count(*) from control_pago_aplicaciones where obligacion_id='${X.obligA5}' and retirado_en is null`).trim());
   cas.push(['K7 transferencia aplicada y alta de cheque de A5 a la vez','nunca cheque activo + transferencia aplicada',!(act>0&&apl>0),`cheques activos=${act} · aplicaciones=${apl} · ${r.map(res).join(' ‖ ')}`]);}
 }catch(e){v.falla('PostgreSQL 16','casos ejecutados',String(e.stderr||e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0,240),null,'arnés');}
 finally{
  try{const bds=psql('postgres',`select datname from pg_database where datname like '${base.plantilla}%'`).split('\n').filter(Boolean);for(const b of bds.sort().reverse())psql('postgres',`drop database if exists ${b}`,{tolerante:true});}catch{}
  // El clúster es propio de esta prueba (puerto 55433): se detiene para no dejar procesos ni memoria ocupada.
  try{execFileSync('su',['postgres','-s','/bin/sh','-c',`${PG16.bin}/pg_ctl -D ${PG16.dir}/data stop -m fast >/dev/null`],{stdio:'ignore'});}catch{}
 }
 for(const [paso,esperado,ok,obtenido] of cas){traza(paso+' → '+obtenido);v.ok(ok,{paso:'PG16 '+paso,esperado,obtenido,tipo:'servidor'});}
}

// P14: suites existentes de conciliación bancaria, nómina, finiquitos, pagos del sábado, revisión de pagos, importación
// bancaria y cheques (procesos hijos, de dos en dos, con tiempo límite y sin navegador del e2e abierto).
const EXISTENTES_RE=/^test_(banco|conciliador_(semanal|general|banco|cheques|core|persistencia|compatibilidad|noi)|conciliacion_semanal|pagos_(sabado|ruta|xml)|baja_finiquito|finiquito|cheques?_|chequeras|cancelacion_reposicion|reposicion_cheque|revision_pagos|transferencia|visor_pagos|gestion_cheques|permiso_eliminar_cheques|entrega_cheque|motores_nomina|cierres_identidad|recibos_importacion|importacion)/;
// Fallas verificadas también en el commit previo al trabajo de cheques (1cd553e): no son regresiones.
const PREEXISTENTES=new Set(['test_pagos_sabado_pg.cjs','test_pagos_sabado_retiros_pg.cjs']);
async function suitesExistentes(v){
 const lista=fs.readdirSync(__dirname).filter(n=>EXISTENTES_RE.test(n)&&n.endsWith('.cjs')&&!/e2e/.test(n)).sort();
 const correr=n=>new Promise(res=>{const t0=Date.now();const p=spawn(process.execPath,[path.join(__dirname,n)],{cwd:E.REPO,stdio:['ignore','pipe','pipe']});let out='';
  p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);const k=setTimeout(()=>{p.kill('SIGKILL');out+='\n[tiempo límite 240 s]';},240000);
  p.on('close',c=>{clearTimeout(k);res({n,c,ms:Date.now()-t0,out});});});
 const res=[];let i=0;await Promise.all(Array.from({length:2},async()=>{while(i<lista.length){const n=lista[i++];res.push(await correr(n));}}));
 for(const r of res.sort((a,b)=>a.n.localeCompare(b.n))){
  const sinMaterial=r.c!==0&&/ENOENT: no such file or directory, open '(work\/|supabase\/migrations\/undefined)|Falta migración privada|assert\(migration\)|The "path" argument must be of type string[^\n]*Received undefined/.test(r.out);
  if(sinMaterial){v.omitidas=(v.omitidas||[]).concat(r.n);continue;}
  v.ok(r.c===0,{paso:'suite '+r.n+(PREEXISTENTES.has(r.n)?' (falla también en 1cd553e)':''),tipo:PREEXISTENTES.has(r.n)?'preexistente':'—',esperado:'código 0',obtenido:'código '+r.c,evidencia:r.out.trim().split('\n').filter(l=>/FAIL|Error|✗|assert/i.test(l)).slice(0,2).join(' | ').slice(0,260)||r.out.trim().split('\n').slice(-2).join(' | ').slice(0,260)});
 }
 return res.length;
}

// ---------------------------------------------------------------- ejecución
(async()=>{
 const t0=Date.now();let s=null;
 const parar=E.vigilante(LIMITE,async()=>{if(s)await s.cerrar();});
 const resultados=[];
 const imprimir=(r,extra='')=>{const fallas=r.checks.filter(c=>!c.ok);
  console.log(`${fallas.length?'FAIL':'PASS'} ${r.id} ${r.nombre} (${r.checks.length-fallas.length}/${r.checks.length} verificaciones${extra}, ${(r.ms/1000).toFixed(1)} s)`);
  for(const f of fallas)console.log(`   ✗ [${f.tipo||'—'}] paso: ${f.paso}\n     esperado: ${f.esperado}\n     obtenido: ${String(f.obtenido).slice(0,320)}${f.evidencia?`\n     evidencia: ${String(f.evidencia).slice(0,300)}`:''}`);};
 try{
  const lista=PRUEBAS.filter(p=>!SOLO.length||SOLO.includes(p.id));
  if(lista.length){
   s=await E.iniciar(pw);
   const app=s.servidor.app;
   console.log(`cheques e2e · página ${app?(app.ref?'ref '+app.ref:'árbol de trabajo')+' v'+app.version+' sha '+app.sha.slice(0,12):'empaquetada (index.html)'} · base: ${Array.isArray(MIGRACIONES)?MIGRACIONES.join(','):MIGRACIONES}`);
   for(const p of lista){
    const v=verificador(p.id),tp=Date.now();
    const sub={...s,sesiones:[],sesion:async o=>{const h=await s.sesion(o);sub.sesiones.push(h);if(!o?.env)await h.sembrar(SEMILLA_ITEMS(ITEMS_BASE));return h;}};
    try{await Promise.race([p.correr(sub,v),new Promise((_,rej)=>setTimeout(()=>rej(Error(`tiempo límite de la prueba (${POR_PRUEBA} ms)`)),POR_PRUEBA))]);}
    catch(e){const h=sub.sesiones[0];v.falla('ejecución','la prueba termina sin excepción',e.message.split('\n')[0].slice(0,300),h?await evidencia(h).catch(()=>''):'','arnés');}
    finally{for(const h of sub.sesiones)await h.cerrar().catch(()=>{});}
    const r={id:p.id,nombre:p.nombre,ok:!v.checks.some(c=>!c.ok),checks:v.checks,ms:Date.now()-tp,base:sub.sesiones[0]?.env?.origenE2E,ajustes:sub.sesiones[0]?.env?.ajustesE2E,avisos:[...new Set(sub.sesiones.flatMap(h=>[...h.avisos.keys()]))]};
    resultados.push(r);if(p.id==='P13')r.v=v;else imprimir(r,v.omitidas?.length?'; omitido: '+v.omitidas.join(', '):'');
   }
   await s.cerrar();s=null;
   const r13=resultados.find(r=>r.id==='P13');
   if(r13){const v=r13.v,tp=Date.now();delete r13.v;
    if(process.env.CHEQUES_E2E_PG16==='0')v.omitidas=['PostgreSQL 16 (CHEQUES_E2E_PG16=0)'];else await concurrenciaPg16(v);
    r13.ok=!v.checks.some(c=>!c.ok);r13.ms+=Date.now()-tp;imprimir(r13,v.omitidas?.length?'; omitido: '+v.omitidas.join(', '):'');}
   const aj=[...new Set(resultados.flatMap(r=>r.ajustes||[]))];if(aj.length)console.log('   ajustes de stubs aplicados por el arnés: '+aj.join('; '));
  }
  if(EXISTENTES&&(!SOLO.length||SOLO.includes('P14'))){
   const v=verificador('P14'),tp=Date.now();const n=await suitesExistentes(v);const om=v.omitidas||[];
   const r={id:'P14',nombre:'Suites existentes (banco, nómina, finiquitos, sábado, revisión, importación, cheques)',ok:!v.checks.some(c=>!c.ok),checks:v.checks,ms:Date.now()-tp,omitidas:om};
   resultados.push(r);imprimir(r,`; ${n} suites, ${om.length} omitidas por falta de material privado`);if(om.length)console.log('   – omitidas: '+om.join(', '));
  }
 }finally{parar();if(s)await s.cerrar();}
 const fallidas=resultados.filter(r=>!r.ok);
 try{const dir=path.join(E.REPO,'tmp','cheques_e2e');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'resultado.json'),JSON.stringify({fecha:new Date().toISOString(),ref:process.env.CHEQUES_E2E_REF||null,migraciones:MIGRACIONES,resultados},null,1));}catch{}
 console.log(`${fallidas.length?'FAIL':'PASS'} cheques e2e: ${resultados.length-fallidas.length}/${resultados.length} pruebas en ${((Date.now()-t0)/1000).toFixed(1)} s${fallidas.length?' · fallan '+fallidas.map(r=>r.id).join(', '):''}${LINEA_BASE?' (línea base: salida 0)':''}`);
 process.exitCode=fallidas.length&&!LINEA_BASE?1:0;
})().catch(e=>{console.error('FAIL cheques e2e:',e.stack||e.message);process.exitCode=1;});
