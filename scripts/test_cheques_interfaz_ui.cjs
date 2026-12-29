// Interfaz de cheques contra dobles con la forma exacta de los contratos (07/12/2026): control_cheques_listar,
// control_cheque_operar, control_cancelar_reponer_cheque (CANCELAR_SIN_REPOSICION), control_cheque_crear y
// control_pagos_sabado (PENDIENTES/PRERREGISTRAR/CANCELAR_PRERREGISTRO). DOM sintético (linkedom), datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),acorn=require('acorn'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
let n=0;const ok=(v,m)=>{assert.ok(v,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const leer=f=>fs.readFileSync('frontend/modulos/'+f,'utf8');
const funciones=(src,nombres)=>acorn.parse(src,{ecmaVersion:'latest'}).body.filter(x=>x.type==='FunctionDeclaration'&&nombres.includes(x.id.name)).map(x=>src.slice(x.start,x.end)).join('\n');
const {window,document}=parseHTML('<html><body><div id="gestion"></div><div id="modals"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._v=String(v);}});
window.HTMLElement.prototype.focus=function(){};window.HTMLElement.prototype.getBoundingClientRect=()=>({left:0,top:0,right:100,bottom:100,width:100,height:20});
const $=id=>document.getElementById(id),settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
const sinAcentos=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase();
// ---------- Servidor doble ----------
const O1={id:'o1',nombre:'CENTRO NORTE FICTICIO',empresa_codigo:'PLATINUM'},O2={id:'o2',nombre:'CENTRO SUR FICTICIO',empresa_codigo:'PLATINUM'};
const WORKERS=[{id:'w1',obra_id:'o1',no_trab:1,nombres:'ANA',primer_apellido:'PÉREZ',segundo_apellido:'GÓMEZ',contratista:'CONTRATISTA UNO',curp:'XEXX010101MHGRRR01',puesto:'AYUDANTE'},
 {id:'w2',obra_id:'o1',no_trab:2,nombres:'ANA',primer_apellido:'PÉREZ',segundo_apellido:'GÓMEZ',contratista:'CONTRATISTA DOS',curp:'XEXX020202MHGRRR02',puesto:'AYUDANTE'},
 {id:'w3',obra_id:'o1',no_trab:3,nombres:'LUIS',primer_apellido:'RAMÍREZ',segundo_apellido:'SOTO',contratista:'CONTRATISTA UNO',curp:'XEXX030303HHGRRR03',puesto:'OFICIAL'}];
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ');
let reloj=0;const ts=()=>new Date(Date.UTC(2026,11,7,12,0,reloj++)).toISOString();
const S={cheques:new Map(),ops:new Map(),calls:[],perder:null,retener:null,prerregistros:new Map(),habil:false,crearBloqueo:null,crearExistente:null,entregas:[]};
function alta(x){const w=WORKERS.find(w=>w.id===x.trabajador_id)||{};const q={puesto:w.puesto||'',curp:w.curp||'',no_trab:w.no_trab??x.no_trab,nombre:w.id?fullName(w):x.nombre,contratista:w.contratista||x.contratista,
 num_cheque:'',consecutivo:'',eliminado:false,observaciones:'',created_at:'2026-03-02T10:00:00Z',creado_por:'conta@prueba.invalid',actualizado_por:'',origen:'LOTE_SABADO',respaldo:{pagos_exitosos:0,aplicado:false},reposicion:{},...x};
 q.updated_at=q.updated_at||ts();q.obligacion=q.obligacion||{id:'ob-'+q.id,tipo:q.tipo_pago==='FINIQUITO'?'FINIQUITO':'NOMINA',importe:q.importe,saldo:q.estatus==='PENDIENTE'?q.importe:0,estado:q.estatus==='PENDIENTE'?'PENDIENTE':'PAGADA'};
 q.periodo_obj=q.periodo_obj||{desde:`${q.ejercicio}-03-02`,hasta:`${q.ejercicio}-03-08`};q.periodo=q.periodo||'02 – 08 MAR';S.cheques.set(q.id,q);return q;}
alta({id:'q1',obra_id:'o1',trabajador_id:'w1',semana:'S10',ejercicio:2026,tipo_pago:'CHEQUE',importe:1500.5,estatus:'PENDIENTE'});
alta({id:'q2',obra_id:'o1',trabajador_id:'w2',semana:'S10',ejercicio:2026,tipo_pago:'FINIQUITO',importe:8000,estatus:'PENDIENTE',num_cheque:'100',consecutivo:'0100',origen:'BAJA_FINIQUITO'});
alta({id:'q3',obra_id:'o1',trabajador_id:'w1',semana:'S12',ejercicio:2026,tipo_pago:'CHEQUE',importe:1600,estatus:'EXPEDIDO',num_cheque:'101',consecutivo:'0101',respaldo:{pagos_exitosos:0,aplicado:true}});
alta({id:'q4',obra_id:'o1',trabajador_id:'w3',semana:'S12',ejercicio:2025,tipo_pago:'FINIQUITO',importe:9000,estatus:'ENTREGADO',num_cheque:'90',consecutivo:'0090',respaldo:{pagos_exitosos:1,aplicado:true},periodo_obj:{desde:'2025-03-17',hasta:'2025-03-23'}});
alta({id:'q5',obra_id:'o1',trabajador_id:'w3',semana:'S11',ejercicio:2026,tipo_pago:'CHEQUE',importe:700,estatus:'PENDIENTE',eliminado:true,motivo_eliminado:'CAPTURA DUPLICADA DE PRUEBA',eliminado_por:'conta@prueba.invalid',eliminado_en:'2026-03-20T00:00:00Z'});
alta({id:'q6',obra_id:'o2',trabajador_id:null,no_trab:40,nombre:'PERSONA OTRO CENTRO',contratista:'CONTRATISTA SUR',semana:'S10',ejercicio:2026,tipo_pago:'CHEQUE',importe:1200,estatus:'EXPEDIDO',num_cheque:'5',consecutivo:'0005'});
alta({id:'q7',obra_id:'o1',trabajador_id:'w3',semana:'S13',ejercicio:2026,tipo_pago:'CHEQUE',importe:1600,estatus:'PENDIENTE',reposicion:{original_id:'q8'},observaciones:'Reposición del cheque 77, consecutivo 0077. Motivo: devolución ficticia'});
alta({id:'q8',obra_id:'o1',trabajador_id:'w3',semana:'S13',ejercicio:2026,tipo_pago:'CHEQUE',importe:1600,estatus:'CANCELADO',num_cheque:'77',consecutivo:'0077',reposicion:{reemplazo_id:'q7'}});
for(let i=0;i<240;i++)alta({id:'m'+String(i).padStart(3,'0'),obra_id:'o1',trabajador_id:WORKERS[i%3].id,semana:'S'+(1+i%30),ejercicio:i%5?2026:2025,tipo_pago:i%4?'CHEQUE':'FINIQUITO',importe:1000+i,estatus:i%7?'ENTREGADO':'EXPEDIDO',num_cheque:String(1000+i),consecutivo:String(2000+i),respaldo:{pagos_exitosos:i%9?0:1,aplicado:true}});
const folios=q=>!!(q.num_cheque&&q.consecutivo);
function permisos(q){
 const m={capturar:null,expedir:null,eliminar:null,cancelar:null,reponer:null,entregar:null},p={entregar:!q.eliminado&&q.estatus==='EXPEDIDO'&&!q.respaldo.pagos_exitosos,capturar:!q.eliminado&&['PENDIENTE','EXPEDIDO'].includes(q.estatus),expedir:!q.eliminado&&q.estatus==='PENDIENTE'&&folios(q)&&!q.respaldo.pagos_exitosos,
  eliminar:!q.eliminado&&q.estatus==='PENDIENTE'&&!q.num_cheque&&!q.consecutivo&&!q.respaldo.aplicado&&!q.respaldo.pagos_exitosos,
  cancelar:!q.eliminado&&['PENDIENTE','EXPEDIDO','ENTREGADO'].includes(q.estatus)&&folios(q),reponer:!q.eliminado&&['EXPEDIDO','ENTREGADO'].includes(q.estatus)&&folios(q)&&!q.respaldo.pagos_exitosos};
 if(!p.capturar)m.capturar='Cheque '+q.estatus+': sus folios no se modifican.';if(!p.expedir)m.expedir=q.estatus!=='PENDIENTE'?'Sólo se expide un cheque PENDIENTE.':'Faltan número y consecutivo.';
 if(!p.eliminar)m.eliminar=folios(q)||q.num_cheque||q.consecutivo?'Tiene número o consecutivo: cancélalo.':'Sólo se retira una captura PENDIENTE sin aplicación ni pago.';
 if(!p.entregar)m.entregar='Sólo se entregan cheques EXPEDIDOS.';if(!p.cancelar)m.cancelar='Sólo se cancela un cheque físico con ambos folios.';if(!p.reponer)m.reponer=q.respaldo.pagos_exitosos?'La obligación ya está pagada por banco.':'Sólo se repone un cheque expedido o entregado.';
 return {puede:p,motivo_bloqueo:m};
}
const fila=q=>({id:q.id,version:q.updated_at,obra_id:q.obra_id,obra:q.obra_id==='o1'?O1.nombre:O2.nombre,contratista:q.contratista,trabajador_id:q.trabajador_id,no_trab:q.no_trab,nombre:q.nombre,semana:q.semana,
 periodo:q.periodo_obj,ejercicio:q.ejercicio,concepto:q.tipo_pago==='FINIQUITO'?'FINIQUITO':'NOMINA',importe:q.importe,estatus:q.estatus,num_cheque:q.num_cheque,consecutivo:q.consecutivo,eliminado:q.eliminado,
 obligacion:q.obligacion,origen:q.origen,respaldo:{pagos_exitosos:q.respaldo.pagos_exitosos,aplicado:q.respaldo.aplicado?q.importe:0},reposicion:{original_id:q.reposicion.original_id??null,reemplazo_id:q.reposicion.reemplazo_id??null},...permisos(q)});
// Resumen que devuelven las RPC del agente 3 (cheque_resumen).
const resumen=q=>({id:q.id,version:q.updated_at,estatus:q.estatus,num_cheque:q.num_cheque,consecutivo:q.consecutivo,importe:q.importe,obligacion_id:q.obligacion.id,eliminado:q.eliminado,obra_id:q.obra_id,trabajador_id:q.trabajador_id,semana:q.semana,tipo_pago:q.tipo_pago});
const tabla=q=>{const {periodo_obj,ejercicio,obligacion,origen,respaldo,reposicion,...r}=q;return structuredClone(r);};
function listar(d){
 const q=d.q?sinAcentos(d.q):'';
 let rs=[...S.cheques.values()].filter(c=>d.obra_ids.includes(c.obra_id)&&(d.incluir_papelera||!c.eliminado)&&(!d.ejercicio||c.ejercicio===d.ejercicio)&&(!d.semana||Number(c.semana.replace(/\D/g,''))===d.semana)
  &&(!d.contratista||c.contratista===d.contratista)&&(!d.estatus||d.estatus.includes(c.estatus))&&(!d.trabajador_id||c.trabajador_id===d.trabajador_id)&&(!d.concepto||(c.tipo_pago==='FINIQUITO'?'FINIQUITO':'NOMINA')===d.concepto)
  &&(!d.origen||c.origen===d.origen)&&(!d.respaldo||(d.respaldo==='CON_PAGO')===(c.respaldo.pagos_exitosos>0))&&(!d.sin_folio||!c.num_cheque&&!c.consecutivo)
  &&(!q||sinAcentos([c.no_trab,c.nombre,c.curp,c.num_cheque,c.consecutivo,c.contratista].join(' ')).includes(q)));
 rs.sort((a,b)=>a.obra_id.localeCompare(b.obra_id)||Number(a.semana.replace(/\D/g,''))-Number(b.semana.replace(/\D/g,''))||String(a.trabajador_id).localeCompare(String(b.trabajador_id))||a.id.localeCompare(b.id));
 // Orden del contrato (15/12/2026): {columna,direccion}; vacíos al final y desempate por el orden predeterminado.
 const llave={importe:c=>c.importe,consecutivo:c=>c.consecutivo?Number(c.consecutivo):null,trabajador:c=>sinAcentos(c.nombre)}[d.orden?.columna];
 if(llave){const s=d.orden.direccion==='desc'?-1:1;rs=rs.map((c,i)=>[c,llave(c),i]).sort((x,y)=>x[1]==null?(y[1]==null?x[2]-y[2]:1):y[1]==null?-1:s*(x[1]<y[1]?-1:x[1]>y[1]?1:0)||x[2]-y[2]).map(x=>x[0]);}
 const por=Math.min(200,d.por_pagina||100),conteos={};for(const c of rs){const k=c.eliminado?'PAPELERA':c.estatus;conteos[k]=(conteos[k]||0)+1;}
 // Contrato vigente del servidor (con la marca de escaneo, 21/12/2026): sin `escaneo_conteos` el cliente no ofrece ordenar por consecutivo.
 return {filas:rs.slice(d.pagina*por,(d.pagina+1)*por).map(fila),total:rs.length,conteos,escaneo_conteos:{escaneados:0,por_escanear:0,revisar:0,sin_folios:0},pagina:d.pagina,por_pagina:por};
}
function operar(a,d){
 if(a==='PERMISOS'){const q=S.cheques.get(d.cheque_id);return {cheque_id:q.id,version:q.updated_at,estatus:q.estatus,eliminado:q.eliminado,...permisos(q)};}
 const previo=S.ops.get(d.operacion_id);if(previo)return {...previo,repetida:true};
 const q=S.cheques.get(d.cheque_id);if(!q)throw Error('Cheque no encontrado');if(q.updated_at!==d.version)throw Error('El cheque cambió; actualiza antes de continuar');
 const p=permisos(q).puede;let r;
 if(a==='CAPTURAR_FOLIOS'){if(!p.capturar)throw Error('Folios no modificables');
  const choque=[...S.cheques.values()].find(c=>c.id!==q.id&&c.obra_id===q.obra_id&&(d.num_cheque&&c.num_cheque===d.num_cheque||d.consecutivo&&c.consecutivo===d.consecutivo));if(choque)throw Error('Folio ocupado: captura un folio libre.');
  if(!d.num_cheque||!d.consecutivo)throw Error('Captura número de cheque y consecutivo');
  // 15/12/2026: con número y consecutivo un PENDIENTE queda EXPEDIDO en la misma operación; si no procede, nada se guarda.
  const antes={num_cheque:q.num_cheque,consecutivo:q.consecutivo,updated_at:q.updated_at};Object.assign(q,{num_cheque:d.num_cheque,consecutivo:d.consecutivo,updated_at:ts()});
  if(q.estatus==='PENDIENTE'){if(q.no_expide){Object.assign(q,antes);throw Error('No se guardaron los folios: con número y consecutivo el cheque se expide y la expedición no procede. '+q.no_expide);}
   Object.assign(q,{estatus:'EXPEDIDO',respaldo:{...q.respaldo,aplicado:true}});r={estado:'EXPEDIDO',expedido:true,cheque:resumen(q),aplicacion_id:'apl-'+q.id,operacion_id:d.operacion_id};}
  else r={estado:'CAPTURADO',expedido:false,cheque:resumen(q),operacion_id:d.operacion_id};}
 else if(a==='EXPEDIR'){if(!p.expedir)throw Error('No se puede expedir');Object.assign(q,{estatus:'EXPEDIDO',updated_at:ts(),respaldo:{...q.respaldo,aplicado:true}});r={estado:'EXPEDIDO',cheque:resumen(q),operacion_id:d.operacion_id};}
 else if(a==='ENTREGAR'){if(!p.entregar)throw Error('Sólo se entregan cheques EXPEDIDOS');if(d.fecha_entrega&&d.fecha_entrega>'2026-12-07')throw Error('La fecha de entrega no puede ser futura');Object.assign(q,{estatus:'ENTREGADO',updated_at:ts()});S.entregas.push(d);r={estado:'ENTREGADO',cheque:resumen(q),fecha_entrega:d.fecha_entrega||'2026-12-07',operacion_id:d.operacion_id};}
 else if(a==='ELIMINAR'){if(!p.eliminar)throw Error('No se puede retirar');if(String(d.motivo||'').trim().length<10)throw Error('Motivo corto');Object.assign(q,{eliminado:true,motivo_eliminado:d.motivo,updated_at:ts()});r={estado:'ELIMINADO',id:q.id,eliminado:true,cheque:resumen(q),obligacion:{id:q.obligacion.id,tipo:q.obligacion.tipo,importe:q.importe,saldo:q.importe,estado:'PENDIENTE'},operacion_id:d.operacion_id};}
 else throw Error('Acción no válida');
 S.ops.set(d.operacion_id,r);return r;
}
function cancelar(a,d){
 const sin=a==='CANCELAR_SIN_REPOSICION',paso=sin?d.paso:a,q=S.cheques.get(d.cheque_id);
 if(sin&&!['PREPARAR','CONFIRMAR'].includes(paso))throw Error('Paso no válido');
 if(q.respaldo.pagos_exitosos)return {estado:'BLOQUEADO_PAGO',original:tabla(q),operaciones:[{pago_id:'pago-ficticio',folio:'BBVA-FICTICIO',fecha:'2025-03-24',importe:q.importe,estado:'EXITOSO',resolucion:'Conciliar la transferencia; no corresponde reposición.'}]};
 if(paso==='PREPARAR')return sin?{estado:'LISTO',original:resumen(q),obligacion_id:q.obligacion.id,aplicaciones_a_retirar:q.respaldo.aplicado?1:0}:{estado:'LISTO',original:tabla(q),contexto:{centro:O1.nombre,anio:q.ejercicio}};
 const previo=S.ops.get(d.operacion_id);if(previo)return {...previo,repetida:true};
 if(d.version!==q.updated_at)throw Error('El cheque cambió; actualiza y revisa la confirmación');
 if(d.confirmacion!==(sin?'CANCELAR SIN REPOSICION':'CANCELAR Y CREAR REPOSICION')||String(d.motivo).length<10)throw Error('Confirma y escribe el motivo');
 Object.assign(q,{estatus:'CANCELADO',updated_at:ts()});
 const r=sin?{estado:'CANCELADO',original:resumen(q),aplicaciones_retiradas:1,obligacion:{id:q.obligacion.id,tipo:q.obligacion.tipo,importe:q.importe,saldo:q.importe,estado:'PENDIENTE'}}:{estado:'COMPLETO',original:tabla(q),reemplazo:{...tabla(q),id:'r-'+q.id,estatus:'PENDIENTE',num_cheque:'',consecutivo:'',reemplaza_cheque_id:q.id}};
 S.ops.set(d.operacion_id,r);return r;
}
function crear(a,d){
 if('importe' in d)throw Error('El importe no se captura');
 if(a==='PREPARAR'){const w=WORKERS.find(x=>x.id===d.trabajador_id),activo=S.crearExistente?S.cheques.get(S.crearExistente):null;
  const bl=S.crearBloqueo?[{codigo:'TRANSFERENCIA_REGISTRADA',mensaje:S.crearBloqueo}]:[];
  return {obra_id:d.obra_id,centro:O1.nombre,empresa:'PLATINUM',semana:d.semana,periodo:{desde:'2026-11-30',hasta:'2026-12-06'},concepto:d.concepto,
   trabajador:{id:w.id,numero:w.no_trab,nombre:fullName(w),estatus:'ACTIVO'},contratista:w.contratista,importe:2345.67,fuente:{origen:'NOI autorizado',documentos:[]},
   obligacion:{id:'ob-nueva',importe:2345.67,saldo:2345.67,aplicado:0,metodo:'CHEQUE',estado_cierre:'AUTORIZADO'},evidencia:{pagos_exitosos:[{id:'p-ficticio',importe:10,fecha:'2026-12-05',folio:'FOLIO-FICTICIO'}],aplicado:0},
   cheque_activo:activo?{id:activo.id,importe:activo.importe,estatus:activo.estatus,numero:activo.num_cheque,consecutivo:activo.consecutivo,origen:activo.origen}:null,
   prerregistro:null,bloqueos:bl,puede_confirmar:!bl.length&&!activo,huella:'h-'+d.trabajador_id+'-'+d.semana,puede_crear:true,
   ...(S.crearSinCierre?{fuente:'Recibo PDF timbrado S13 · semana sin cierre',obligacion:null,ruta:'SEMANA_SIN_CIERRE',aviso:'Semana anterior al primer cierre del centro: no hay cierre ni obligación; el importe es el neto del recibo timbrado verificado'}:{})};}
 const previo=S.ops.get(d.operacion_id);if(previo)return {...previo,repetida:true};
 if(!d.huella||String(d.motivo).length<10)throw Error('Falta huella o motivo');
 const q=alta({id:'nuevo-'+d.trabajador_id,obra_id:d.obra_id,trabajador_id:d.trabajador_id,semana:'S'+d.semana,ejercicio:2026,tipo_pago:d.concepto==='FINIQUITO'?'FINIQUITO':'CHEQUE',importe:2345.67,estatus:'PENDIENTE',origen:'OBLIGACION'});
 const r={estado:'CREADO',creado:true,obligacion_id:'ob-nueva',cheque:{id:q.id,importe:q.importe,estatus:q.estatus,semana:q.semana,periodo:q.periodo,tipo_pago:q.tipo_pago,origen:'OBLIGACION'}};S.ops.set(d.operacion_id,r);return r;
}
function sabado(a,d){
 if(a==='PENDIENTES'){const filas=WORKERS.filter(w=>!d.trabajador_id||w.id===d.trabajador_id).map((w,i)=>{const pr=S.prerregistros.get(w.id)||null,chq=i===2;
   return {trabajador_id:w.id,numero:w.no_trab,nombre:fullName(w),contratista:w.contratista,cierre_id:'z1',estado_cierre:'AUTORIZADO',obligacion_id:'obs-'+w.id,
    importe_provisional:i===0?1111.11:i===1?2000:null,fuente_provisional:'OBLIGACION_AUTORIZADA',importe_confirmado:i===1?2222.22:null,pagos_registrados:0,total_bancario:0,cheques:chq?[{id:'q7',estatus:'PENDIENTE'}]:[],
    prerregistro:pr,estado:chq?'CHEQUE_PENDIENTE_EXISTENTE':'ELEGIBLE_CONFIRMACION',sin_pago_bancario:true,
    puede_prerregistrar:S.habil&&!chq&&!pr,motivo_prerregistro:chq?'CHEQUE_ACTIVO':pr?'YA_PRERREGISTRADO':S.habil?null:'ANTES_DEL_JUEVES'};}).filter(r=>!d.q||sinAcentos(r.nombre).includes(sinAcentos(d.q)));
  return {obra_id:d.obra_id,semana:d.semana,filas,total:filas.length,pagina:d.pagina,por_pagina:50,huella:'hs-'+d.semana,prerregistro_desde:'2026-12-10T06:00:00Z',prerregistro_abierto:S.habil,habilitado:false,conteos:{nomina:3}};}
 const previo=S.ops.get(d.clave_idempotencia);if(previo)return {...previo,repetida:true};let r;
 if(!d.clave_idempotencia)throw Error('Falta clave de operación');if(String(d.motivo||'').trim().length<10)throw Error('Escribe un motivo de al menos 10 caracteres');
 if(a==='PRERREGISTRAR'){if(!S.habil)throw Error('El prerregistro abre el jueves a las 00:00 de Ciudad de México');const creados=[];for(const id of d.ids){const pr={id:'pr-'+id,estado:'PENDIENTE',importe_provisional:1111.11,importe_confirmado:null};S.prerregistros.set(id,pr);creados.push({trabajador_id:id,prerregistro_id:pr.id,importe_provisional:pr.importe_provisional});}r={creados,existentes:[],rechazados:[],cheques_creados:0};}
 else if(a==='CANCELAR_PRERREGISTRO'){const cancelados=[];for(const [k,v] of S.prerregistros)if(d.ids.includes(v.id)){S.prerregistros.delete(k);cancelados.push({prerregistro_id:v.id,trabajador_id:k});}r={cancelados,ya_cancelados:[],rechazados:[],cheques_creados:0};}
 S.ops.set(d.clave_idempotencia,r);return r;
}
async function rpc(nombre,args){
 S.calls.push({nombre,args:JSON.parse(JSON.stringify(args))});
 if(S.retener)await S.retener;
 try{
  let data;
  if(nombre==='control_cheques_listar')data=listar(args.p_datos);
  else if(nombre==='control_cheque_operar')data=operar(args.p_accion,args.p_datos);
  else if(nombre==='control_cancelar_reponer_cheque')data=cancelar(args.p_accion,args.p_datos);
  else if(nombre==='control_cheque_crear')data=crear(args.p_accion,args.p_datos);
  else if(nombre==='control_pagos_sabado')data=sabado(args.p_accion,args.p_datos);
  else throw Error('RPC no prevista: '+nombre);
  if(S.perder&&S.perder===(args.p_accion||nombre)){S.perder=null;return {error:{message:'Se perdió la respuesta; reintenta'}};}
  return {data:JSON.parse(JSON.stringify(data))};
 }catch(e){return {error:{message:e.message}};}
}
const llamadas=(nombre,accion)=>S.calls.filter(c=>c.nombre===nombre&&(!accion||c.args.p_accion===accion));
// ---------- Contexto del navegador ----------
const mensajes=[],local=()=>[...S.cheques.values()].filter(q=>q.obra_id==='o1').map(tabla);
let uuid=0,admin=true,escribe=true;
const b={window,document,$,console,setTimeout,clearTimeout,setImmediate,OBRA:O1,OBRAS:[O1,O2],USER:{id:'u1',email:'conta@prueba.invalid'},VIEW:'conciliador',CHEQUES:local(),WORKERS:structuredClone(WORKERS),DOCSX:[],CTRLNOI:[],CIERRES:[],
 crypto:{randomUUID:()=>'op-'+(++uuid)},sb:{rpc,from:t=>{throw Error('Escritura o lectura directa no permitida en la prueba: '+t);}},
 esc:x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money:v=>v==null||v===''?'':Number(v).toFixed(2),fullName,normSem:v=>String(v??'').replace(/\D/g,''),
 fmtD:v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'',isoWeek:()=>49,semObra:()=>49,periodoCorto:()=>'PERIODO',obrasEmpresa:()=>[O1,O2],esAdmin:()=>admin,
 puedeEditarTrabajador:()=>escribe,puedeEliminarCheque:()=>admin,toast:(m,t)=>mensajes.push({m,t}),markWrite(){},confirm:()=>true,
 modal:h=>{$('modals').innerHTML='<div class="overlay"><div class="modal">'+h+'</div></div>';},closeModal:()=>{$('modals').innerHTML='';},
 modal2:h=>{const d=document.createElement('div');d.className='overlay';d.innerHTML='<div class="modal">'+h+'</div>';$('modals').appendChild(d);},closeModal2:()=>{const o=$('modals').querySelectorAll('.overlay');o[o.length-1]?.remove();},
 fld:(id,label,val='',opts={})=>`<div class="${opts.cls||''}"><label>${label}</label><input id="f-${id}" type="${opts.type||'text'}" value="${String(val??'').replace(/"/g,'&quot;')}" ${opts.extra||''}><div class="fhint" id="h-${id}">${opts.hint||''}</div></div>`,
 chqResolverNeto:async()=>({neto:0,error:'Sin respaldo en la prueba'}),loadObraData:async()=>{b.CHEQUES=local();},openCorregirImporteCheque(){},ctrlAuditar:async()=>{},openReunionEntrega:async()=>{},reActualizar:async()=>{},openChequerasFisicas(){},openControlFolios(){},openReunionesEntrega(){},
 exportados:null};
vm.createContext(Object.assign(b,require('./soporte_semana_operativa.cjs')));
vm.runInContext([/^const fechaMexico=.*$/m,/^const today=.*$/m].map(re=>leer('00-configuracion-utilidades.js').match(re)[0]).join('\n'),b);
for(const f of ['116-guardado-confirmado.js','89-cheques-preregistro.js','63-gestion-cheques.js','86-cancelacion-reposicion-cheques.js','19-cheques.js'])vm.runInContext(leer(f),b,{filename:f});
vm.runInContext(funciones(leer('12-bloques-entregas.js'),['expedirChequeReunion']),b);
b.exportCheques=rs=>{b.exportados=rs;};
const ultimo=(nombre,accion)=>llamadas(nombre,accion).at(-1)?.args;
const filtro=(k,v)=>{const e=$('gq-'+k);if(e.type==='checkbox')e.checked=v;else e.value=v;(e.onchange||e.oninput)();};
const clic=async sel=>{const e=typeof sel==='string'?document.querySelector(sel):sel;assert(e,'No existe '+sel);e.click();await settle();};
const filasVisibles=()=>[...document.querySelectorAll('#gq-tbody [data-cheque]')].map(x=>x.dataset.cheque);
const api=window.PLATINUM_GESTION_CHEQUES;
(async()=>{
 // 1. Listado servidor: alcance, página, conteos y columnas.
 await api.montar('gestion');await settle();
 let p=ultimo('control_cheques_listar').p_datos;eq(p.obra_ids,['o1'],'Alcance del centro actual');eq([p.pagina,p.por_pagina],[0,100],'Primera página de 100');
 eq(filasVisibles().length,100,'Pinta sólo la página del servidor');const base=listar({obra_ids:['o1'],pagina:0,por_pagina:100});ok($('gq-resultados').textContent.includes(base.total+' resultados')&&$('gq-resultados').textContent.includes('página 1 de 3'),'Total del servidor, sin tope de 1000 local');
 ok(document.querySelector('[data-conteo="PENDIENTE"] .n').textContent===String(base.conteos.PENDIENTE)&&document.querySelector('[data-conteo="EXPEDIDO"] .n').textContent===String(base.conteos.EXPEDIDO)&&document.querySelector('[data-conteo="TOTAL"] .n').textContent===String(base.total),'Conteos del servidor con los mismos filtros');
 const cab=[...document.querySelectorAll('.gq-tabla th')].map(x=>x.textContent);
 for(const c of ['Trabajador','Contratista','Centro','Semana','Concepto','Importe','Origen','Respaldo','Estado físico'])ok(cab.includes(c),'Columna '+c);
 const f1=document.querySelector('[data-cheque="q1"]');ok(f1.textContent.includes('#1')&&f1.textContent.includes('CENTRO NORTE')&&f1.textContent.includes('Nómina')&&f1.textContent.includes('Lote del sábado')&&f1.textContent.includes('Sin pago bancario')&&f1.textContent.includes('Sin folios')&&f1.textContent.includes('02/03/2026 al 08/03/2026'),'Fila con identificador, centro, concepto, origen, respaldo, periodo y estado físico');
 ok(!document.querySelector('#gq-tbody [data-cheque="q5"]')&&!document.querySelector('#gq-tbody [data-cheque="q6"]'),'Sin papelera ni otros centros por defecto');
 // 2. Paginación en el servidor.
 await clic('[data-gq="pagina"][data-paso="1"]');eq(ultimo('control_cheques_listar').p_datos.pagina,1,'Siguiente página al servidor');ok($('gq-resultados').textContent.includes('página 2 de 3'));
 await clic('[data-gq="pagina"][data-paso="-1"]');eq(ultimo('control_cheques_listar').p_datos.pagina,0);
 // 3. Filtros combinables y búsqueda sin acentos.
 filtro('ejercicio','2025');filtro('concepto','FINIQUITO');filtro('estatus','ENTREGADO');await settle();
 p=ultimo('control_cheques_listar').p_datos;eq([p.ejercicio,p.concepto,p.estatus,p.pagina],[2025,'FINIQUITO',['ENTREGADO'],0],'Filtros combinados');ok(filasVisibles().includes('q4')&&filasVisibles().every(id=>S.cheques.get(id).ejercicio===2025),'Ejercicio y concepto aplicados');
 filtro('semana','12');filtro('contratista','CONTRATISTA UNO');filtro('trabajador','w3');filtro('respaldo','CON_PAGO');filtro('origen','LOTE_SABADO');await settle();
 p=ultimo('control_cheques_listar').p_datos;eq([p.semana,p.contratista,p.trabajador_id,p.respaldo,p.origen],[12,'CONTRATISTA UNO','w3','CON_PAGO','LOTE_SABADO'],'Semana, contratista, trabajador, respaldo y origen');eq(filasVisibles(),['q4']);
 await clic('[data-gq="limpiar"]');p=ultimo('control_cheques_listar').p_datos;ok(!p.ejercicio&&!p.semana&&!p.trabajador_id&&!p.estatus,'Limpiar filtros');
 filtro('q','pérez gómez');await settle();eq(ultimo('control_cheques_listar').p_datos.q,'perez gomez','Búsqueda enviada sin acentos');ok(filasVisibles().includes('q1')&&filasVisibles().includes('q2'),'Encuentra nombres acentuados');
 filtro('q','');filtro('sin_folio',true);await settle();ok(ultimo('control_cheques_listar').p_datos.sin_folio===true&&filasVisibles().every(id=>!S.cheques.get(id).num_cheque),'Sin folio');filtro('sin_folio',false);
 filtro('papelera',true);filtro('semana','11');await settle();ok(ultimo('control_cheques_listar').p_datos.incluir_papelera===true&&filasVisibles().includes('q5')&&document.querySelector('[data-cheque="q5"]').textContent.includes('En papelera')&&document.querySelector('[data-conteo="PAPELERA"]'),'Papelera sólo para administración, con su conteo');
 filtro('papelera',false);filtro('semana','');filtro('centro','TODOS');filtro('semana','10');await settle();eq(ultimo('control_cheques_listar').p_datos.obra_ids,['o1','o2'],'Centros visibles');
 ok(document.querySelector('[data-cheque="q6"]').textContent.includes('CENTRO SUR')&&document.querySelector('[data-cheque="q6"] [data-gq="captura"]').disabled,'Otro centro visible pero no operable');
 await clic('[data-gq="fila-menu"][data-id="q6"]');ok([...document.querySelectorAll('#gq-menu [data-gq="cancelar"]')][0].disabled&&$('gq-menu').textContent.includes('Abre el centro'),'Motivo por centro distinto');document.body.click();api.ocultar();
 filtro('centro','');await settle();
 // 3b. Orden por columna: el servidor ordena todas las páginas; cada clic asc → desc → predeterminado; Recibo ordena la página.
 filtro('semana','');await settle();
 const th=k=>document.querySelector(`.gq-tabla th[data-orden="${k}"]`),orden=()=>ultimo('control_cheques_listar').p_datos.orden;
 const consec=()=>filasVisibles().map(id=>S.cheques.get(id).consecutivo);
 eq([...document.querySelectorAll('.gq-tabla th[data-orden]')].map(x=>x.dataset.orden),['consecutivo','trabajador','contratista','centro','semana','concepto','importe','origen','respaldo','estado','escaneo','recibo'],'Todas las columnas de datos ordenan');
 ok(!document.querySelector('.gq-tabla th.gq-accion-fija [data-gq="ordenar"]')&&[...document.querySelectorAll('.gq-tabla th')].map(x=>x.textContent).includes('Estado físico'),'Acciones sin orden; el texto del encabezado no cambia');
 ok([...document.querySelectorAll('.gq-tabla th[data-orden]')].every(x=>x.getAttribute('aria-sort')==='none'),'Sin orden elegido: aria-sort none');eq(orden(),undefined,'Sin orden no se envía');
 await clic('[data-gq="pagina"][data-paso="1"]');eq(ultimo('control_cheques_listar').p_datos.pagina,1);
 await clic('[data-gq="ordenar"][data-col="consecutivo"]');p=ultimo('control_cheques_listar').p_datos;eq([p.orden,p.pagina],[{columna:'consecutivo',direccion:'asc'},0],'Consecutivo: ascendente y vuelve a la página 1');
 eq([th('consecutivo').getAttribute('aria-sort'),th('importe').getAttribute('aria-sort')],['ascending','none'],'aria-sort de la columna elegida');
 const oc1=consec().filter(Boolean).map(Number);ok(oc1.length>50&&oc1.every((v,i)=>!i||oc1[i-1]<=v),'Consecutivos de menor a mayor en la página');
 await clic('[data-gq="pagina"][data-paso="1"]');p=ultimo('control_cheques_listar').p_datos;eq([p.orden,p.pagina],[{columna:'consecutivo',direccion:'asc'},1],'La página siguiente conserva el orden');
 const oc2=consec().filter(Boolean).map(Number);ok(oc2[0]>=oc1.at(-1),'La página 2 sigue donde terminó la 1');
 await clic('[data-gq="ordenar"][data-col="consecutivo"]');eq([orden(),ultimo('control_cheques_listar').p_datos.pagina,th('consecutivo').getAttribute('aria-sort')],[{columna:'consecutivo',direccion:'desc'},0,'descending'],'Segundo clic: descendente');
 const oc3=consec().filter(Boolean).map(Number);ok(oc3.every((v,i)=>!i||oc3[i-1]>=v)&&oc3[0]===Math.max(...[...S.cheques.values()].filter(q=>q.obra_id==='o1'&&!q.eliminado&&q.consecutivo).map(q=>Number(q.consecutivo))),'Mayor consecutivo de todas las páginas primero');
 await clic('[data-gq="ordenar"][data-col="consecutivo"]');eq([orden(),th('consecutivo').getAttribute('aria-sort')],[undefined,'none'],'Tercer clic: orden predeterminado');
 await clic('[data-gq="ordenar"][data-col="estado"]');eq(orden(),{columna:'estado',direccion:'asc'},'Estado físico también ordena en el servidor (estatus y consecutivo)');await clic('[data-gq="ordenar"][data-col="estado"]');await clic('[data-gq="ordenar"][data-col="estado"]');eq(orden(),undefined);
 await clic('[data-gq="ordenar"][data-col="importe"]');await clic('[data-gq="ordenar"][data-col="importe"]');eq(orden(),{columna:'importe',direccion:'desc'},'Importe descendente');
 const imp=filasVisibles().map(id=>S.cheques.get(id).importe);ok(imp.every((v,i)=>!i||imp[i-1]>=v),'Importes de mayor a menor');
 filtro('concepto','FINIQUITO');await settle();p=ultimo('control_cheques_listar').p_datos;eq([p.concepto,p.orden],['FINIQUITO',{columna:'importe',direccion:'desc'}],'Filtro y orden juntos');
 eq(JSON.parse(JSON.stringify(api.parametros().orden)),{columna:'importe',direccion:'desc'},'Exportación y revisión usan el mismo orden');
 await clic('[data-gq="ordenar"][data-col="trabajador"]');eq([orden(),th('trabajador').getAttribute('aria-sort'),th('importe').getAttribute('aria-sort')],[{columna:'trabajador',direccion:'asc'},'ascending','none'],'Otra columna empieza ascendente');
 filtro('concepto','');await settle();await clic('[data-gq="ordenar"][data-col="trabajador"]');await clic('[data-gq="ordenar"][data-col="trabajador"]');
 eq(orden(),undefined,'Tercer clic en Trabajador: predeterminado');const antesRecibo=filasVisibles();
 await clic('[data-gq="ordenar"][data-col="recibo"]');eq([orden(),th('recibo').getAttribute('aria-sort')],[undefined,'ascending'],'Recibo: no se pide al servidor (se verifica en esta consulta)');
 eq(filasVisibles(),antesRecibo,'Recibo sin verificar: misma página y mismo orden');
 const vid=antesRecibo[50];await api.verificar(api.filas().filter(q=>q.id===vid));await settle();
 const est=document.querySelector(`[data-cheque="${vid}"] [data-recibo] [data-fiscal]`).dataset.fiscal;ok(est!=='SIN_VERIFICAR','Cheque verificado en la prueba: '+est);
 eq(filasVisibles()[0],vid,'Recibo ascendente: lo que requiere revisión arriba, en la página visible');eq(filasVisibles().length,100);
 await clic('[data-gq="ordenar"][data-col="recibo"]');ok(filasVisibles().at(-1)===vid&&th('recibo').getAttribute('aria-sort')==='descending','Recibo descendente: al final');
 await clic('[data-gq="ordenar"][data-col="recibo"]');eq([th('recibo').getAttribute('aria-sort'),filasVisibles()],['none',antesRecibo],'Recibo vuelve al predeterminado');
 await clic('[data-gq="ordenar"][data-col="semana"]');eq(orden(),{columna:'semana',direccion:'asc'});
 await clic('[data-gq="limpiar"]');ok(orden()===undefined&&[...document.querySelectorAll('.gq-tabla th[data-orden]')].every(x=>x.getAttribute('aria-sort')==='none'),'Limpiar filtros también vuelve al orden predeterminado');
 // 4. Menú según banderas `puede` con su motivo.
 await clic('[data-gq="fila-menu"][data-id="q1"]');let menu=$('gq-menu');
 const estado=a=>{const x=menu.querySelector(`[data-gq="${a}"]`);return x&&(x.disabled?'NO:'+x.querySelector('.gq-motivo')?.textContent:'SI');};
 eq([estado('editar'),estado('eliminar')],['SI','SI'],'Pendiente sin folios: capturar y eliminar');ok(estado('expedir').includes('Faltan número')&&estado('cancelar').includes('ambos folios')&&estado('cancelar-reponer').startsWith('NO:'),'Bloqueos con motivo del servidor');api.ocultar();
 filtro('semana','12');await settle();await clic('[data-gq="fila-menu"][data-id="q3"]');menu=$('gq-menu');
 ok(estado('cancelar')==='SI'&&estado('cancelar-reponer')==='SI'&&estado('eliminar').includes('cancélalo')&&estado('expedir').startsWith('NO:'),'Expedido: cancelar sin reponer o reponer; no eliminar');api.ocultar();
 filtro('ejercicio','2025');await settle();await clic('[data-gq="fila-menu"][data-id="q4"]');menu=$('gq-menu');ok(estado('editar').includes('no se modifican')&&estado('cancelar-reponer').includes('pagada por banco'),'Entregado: folios bloqueados; reposición bloqueada si ya hay pago');api.ocultar();
 // 5. Detalle con historial, reposición y motivo.
 filtro('ejercicio','');filtro('semana','13');await settle();await clic('[data-gq="detalle"][data-id="q7"]');const det=$('modals').textContent;
 ok(det.includes('Reposición del cheque')&&det.includes('77')&&det.includes('S13')&&det.includes('Historial')&&det.includes('devolución ficticia')&&det.includes('Acciones no disponibles'),'Detalle con reposición, historial y motivos');b.closeModal();
 // 6. Capturar folios: CAPTURAR_FOLIOS con versión; con número y consecutivo el PENDIENTE queda EXPEDIDO en la misma operación
 // (si la expedición no procede no se guarda nada); doble clic y reintento con la misma operación.
 filtro('semana','10');await settle();await clic('[data-gq="fila-menu"][data-id="q1"]');await clic('#gq-menu [data-gq="editar"]');
 ok($('modals').textContent.includes('pasa a EXPEDIDO automáticamente')&&$('gf-guardar').textContent==='Guardar y expedir','Aviso: capturar expide');$('gf-numero').value='555';$('gf-consecutivo').value='';await $('gf-guardar').onclick();ok($('gf-error').textContent.includes('juntos'),'Número y consecutivo juntos');
 $('gf-consecutivo').value='0555';S.cheques.get('q1').no_expide='El cheque debe coincidir exactamente con el neto positivo respaldado por NOI o recibo individual';await $('gf-guardar').onclick();await settle();
 ok($('gf-error').textContent.includes('No se guardaron los folios')&&$('gf-error').textContent.includes('neto positivo'),'Si no puede expedirse, se explica');
 eq([S.cheques.get('q1').num_cheque,S.cheques.get('q1').estatus],['','PENDIENTE'],'Sin expedición no se guardan folios');delete S.cheques.get('q1').no_expide;
 S.perder='CAPTURAR_FOLIOS';await $('gf-guardar').onclick();await settle();ok($('gf-error').textContent.includes('Se perdió'),'Respuesta perdida se informa');
 let gate;S.retener=new Promise(r=>gate=r);const c1=$('gf-guardar').onclick(),c2=$('gf-guardar').onclick();gate();S.retener=null;await c1;await c2;await settle();
 const caps=llamadas('control_cheque_operar','CAPTURAR_FOLIOS');eq(caps.length,3,'Doble clic no duplica la llamada');ok(caps.every(c=>c.args.p_datos.operacion_id===caps[0].args.p_datos.operacion_id),'Reintento con la misma operacion_id');
 eq(Object.keys(caps[2].args.p_datos).sort(),['cheque_id','consecutivo','num_cheque','operacion_id','version'],'Forma del contrato');eq(S.cheques.get('q1').estatus,'EXPEDIDO','Capturar número y consecutivo expide');
 eq(llamadas('control_cheque_operar','EXPEDIR').length,0,'Sin «Expedir» aparte');ok(mensajes.at(-1).m.includes('Cheque expedido'),'Aviso de expedición');
 ok(b.CHEQUES.find(x=>x.id==='q1').num_cheque==='555'&&b.CHEQUES.find(x=>x.id==='q1').estatus==='EXPEDIDO','Cache local actualizada como expedido');
 // 7. Ficha del cheque (19): sin selector de estatus, trabajador de sólo lectura, permisos; guardar folios expide; «Expedir» sólo para
 // cheques PENDIENTES con folios capturados antes del 15/12/2026.
 b.CHEQUES=local();await b.openChequeForm('q2');await settle();
 ok(!$('c-estatus'),'Sin selector de estatus');ok($('c-nombre').readOnly&&$('f-c-curp').readOnly&&$('c-tipo').disabled,'Trabajador y concepto de sólo lectura');ok($('f-c-curp').value==='XEXX••••••02','CURP enmascarada');
 ok(!$('c-expedir').hidden&&!$('c-expedir').disabled&&!$('c-eliminar'),'Expedir disponible; eliminar retirado con folios');ok($('c-save').textContent.includes('Guardar y expedir')&&$('modals').textContent.includes('pasa a EXPEDIDO automáticamente'),'La ficha avisa que guardar expide');ok($('c-permisos').textContent.includes('Eliminar captura')&&$('c-permisos').textContent.includes('cancélalo'),'Motivo del bloqueo visible');
 $('f-c-num').value='101';$('f-c-consec').value='0110';await b.saveCheque('q2');ok(mensajes.at(-1).m.includes('Folio ocupado'),'Unicidad del servidor');
 $('f-c-num').value='110';S.retener=new Promise(r=>gate=r);const s1=b.saveCheque('q2'),s2=b.saveCheque('q2');ok($('c-save').disabled,'Guardar deshabilitado durante la operación');gate();S.retener=null;await s1;await s2;await settle();
 ok(S.cheques.get('q2').num_cheque==='110'&&S.cheques.get('q2').estatus==='EXPEDIDO','Folios guardados y expedido');ok(llamadas('control_cheque_operar','CAPTURAR_FOLIOS').filter(c=>c.args.p_datos.num_cheque==='110').length===1,'Una sola captura');
 eq(llamadas('control_cheque_operar','EXPEDIR').length,0,'Sin «Expedir» aparte');ok(mensajes.at(-1).m.includes('Cheque expedido')&&mensajes.at(-1).m.includes('Marca la entrega'),'Aviso de expedición en la ficha');
 // Cheque PENDIENTE con folios capturados antes del cambio: «Expedir» explícito.
 alta({id:'q9',obra_id:'o1',trabajador_id:'w2',semana:'S11',ejercicio:2026,tipo_pago:'CHEQUE',importe:900,estatus:'PENDIENTE',num_cheque:'120',consecutivo:'0120'});
 b.CHEQUES=local();await b.chqExpedir('q9');await settle();ok($('modals').textContent.includes('registra la aplicación del pago')&&$('modals').textContent.includes('reunión de entrega'),'Expedir explícito con resumen');
 const e1=$('chx-confirmar').onclick(),e2=$('chx-confirmar').onclick();await e1;await e2;await settle();eq(llamadas('control_cheque_operar','EXPEDIR').length,1,'Expedir una sola vez');
 eq(S.cheques.get('q9').estatus,'EXPEDIDO');ok(b.CHEQUES.find(x=>x.id==='q9').estatus==='EXPEDIDO','Cheque expedido incorporado');
 // 7b. «Marcar entregado» explícito y separado: fecha no futura, nota y doble clic seguro.
 b.CHEQUES=local();await b.openChequeForm('q2');await settle();ok(!$('c-entregar').hidden&&!$('c-entregar').disabled&&!$('c-expedir'),'Expedido: marcar entregado disponible, expedir retirado');b.closeModal();
 await b.chqEntregar('q2');await settle();ok($('modals').textContent.includes('Marcar cheque entregado')&&$('che-fecha').getAttribute('max')&&!$('c-estatus'),'Entrega explícita sin selector de estatus');
 $('che-fecha').value='2999-01-01';await $('che-confirmar').onclick();ok($('che-error').textContent.includes('futura'),'Fecha futura rechazada');
 $('che-fecha').value='2026-12-01';$('che-nota').value='Entregado en obra (ficticio)';const n1=$('che-confirmar').onclick(),n2=$('che-confirmar').onclick();await n1;await n2;await settle();
 eq(llamadas('control_cheque_operar','ENTREGAR').length,1,'Entregar una sola vez');eq(Object.keys(ultimo('control_cheque_operar','ENTREGAR').p_datos).sort(),['cheque_id','fecha_entrega','nota','operacion_id','version'],'Forma ENTREGAR');
 ok(S.cheques.get('q2').estatus==='ENTREGADO'&&b.CHEQUES.find(x=>x.id==='q2').estatus==='ENTREGADO'&&b.CHEQUES.find(x=>x.id==='q2').nombre,'Entrega incorporada combinando el resumen con la fila');
 await b.chqEntregar('q7');ok(mensajes.at(-1).m.includes('Sólo se entregan cheques EXPEDIDOS'),'Pendiente: motivo del servidor');
 // 8. Eliminar: sólo con permiso del servidor; con folios ofrece cancelar.
 b.CHEQUES=local();await b.eliminarChequeErroneo('q3');await settle();ok($('modals').textContent.includes('Tiene número o consecutivo')&&$('del-cancelar')&&$('del-reponer')&&!$('del-chq-btn'),'Con folios: motivo y opciones de cancelar');
 const antes=llamadas('control_cheque_operar','ELIMINAR').length;
 // Escenario: captura PENDIENTE sin folios (q1 quedó expedida en la sección 6).
 Object.assign(S.cheques.get('q1'),{num_cheque:'',consecutivo:'',estatus:'PENDIENTE',respaldo:{pagos_exitosos:0,aplicado:false},updated_at:ts()});b.CHEQUES=local();
 await b.eliminarChequeErroneo('q1');await settle();ok($('del-chq-btn')&&$('modals').textContent.includes('La obligación de pago queda pendiente'),'Retiro permitido explica efecto');
 $('del-motivo').value='corto';await b.doEliminarCheque('q1');eq(llamadas('control_cheque_operar','ELIMINAR').length,antes,'Motivo de 10 caracteres');
 $('del-motivo').value='Captura duplicada de prueba';await b.doEliminarCheque('q1');await b.doEliminarCheque('q1');await settle();
 eq(llamadas('control_cheque_operar','ELIMINAR').length,antes+1,'Un solo retiro');ok(S.cheques.get('q1').eliminado&&mensajes.some(x=>/la obligación queda pendiente/i.test(x.m)),'Obligación pendiente informada');
 // 9. Cancelación: dos acciones separadas, cheque concreto, motivo ≥ 10 y bloqueo por pago.
 b.CHEQUES=local();await window.PLATINUM_CHEQUES_REPOSICION.cancelar('q3',{ejercicio:2026});ok($('cr-sin-reponer')&&$('cr-reponer'),'Elegir entre cancelar sin reponer o reponer');
 await clic('#cr-sin-reponer');let prep=ultimo('control_cancelar_reponer_cheque');eq([prep.p_accion,prep.p_datos.paso],['CANCELAR_SIN_REPOSICION','PREPARAR']);
 const txt=$('cr-detalle').textContent;ok(txt.includes('101')&&txt.includes('0101')&&txt.includes('CENTRO NORTE FICTICIO, 2026, S12 y CHEQUE')&&txt.includes('$1600.00')&&txt.includes('No se creará otro cheque'),'Cheque concreto antes de confirmar');
 $('cr-motivo').value='rechazado';await $('cr-confirmar').onclick();ok($('cr-error').textContent.includes('10 caracteres'),'Motivo mínimo');
 $('cr-motivo').value='Cheque rechazado por el banco (ficticio)';const k1=$('cr-confirmar').onclick(),k2=$('cr-confirmar').onclick();await k1;await k2;await settle();
 const conf=llamadas('control_cancelar_reponer_cheque','CANCELAR_SIN_REPOSICION').filter(c=>c.args.p_datos.paso==='CONFIRMAR');eq(conf.length,1,'Doble clic seguro');eq(conf[0].args.p_datos.confirmacion,'CANCELAR SIN REPOSICION');
 ok($('cr-detalle').textContent.includes('Cheque cancelado sin reposición')&&/queda pendiente/i.test($('cr-detalle').textContent),'Resultado y obligación');ok(b.CHEQUES.find(x=>x.id==='q3').estatus==='CANCELADO'&&!b.CHEQUES.some(x=>x.reemplaza_cheque_id==='q3'),'Sin reposición');
 ok(!$('cr-confirmar')&&$('cr-volver').textContent==='Cerrar'&&!$('cr-volver').disabled,'Sin reponer: el pie final sólo ofrece Cerrar');
 // P09: al completar «Cancelar y crear reposición» no queda confirmación; un clic extra no falla ni reenvía.
 b.CHEQUES=local();await window.PLATINUM_CHEQUES_REPOSICION.cancelar('m007',{modo:'REPOSICION',ejercicio:2026});const boton=$('cr-confirmar');$('cr-motivo').value='Cheque devuelto por error físico (ficticio)';await boton.onclick();await settle();
 const envios=llamadas('control_cancelar_reponer_cheque','CONFIRMAR').length;
 ok(envios===1&&$('cr-detalle').textContent.includes('Reposición pendiente creada')&&!$('cr-confirmar')&&![...document.querySelectorAll('#cr-cheque .m-foot button')].some(x=>x!==$('cr-volver')&&!x.disabled)&&$('cr-volver').textContent==='Cerrar','P09: ningún botón de confirmar visible o habilitado');
 let fallo=null;try{boton.click();await boton.onclick?.();await settle();}catch(e){fallo=e;}ok(!fallo&&llamadas('control_cancelar_reponer_cheque','CONFIRMAR').length===envios,'P09: clic extra sin error ni nuevo envío');
 await window.PLATINUM_CHEQUES_REPOSICION.cancelar('q4',{modo:'REPOSICION'});ok($('cr-detalle').textContent.includes('pago-ficticio')&&$('cr-detalle').textContent.includes('no corresponde reposición')&&!$('cr-confirmar')&&$('cr-volver').textContent==='Cerrar','Obligación pagada: bloqueo explicado, sin confirmar');
 // 10. Asistente de creación controlada: resumen, confirmación, doble clic, reintento y existente.
 b.openChequeForm(null);ok($('cpr-crear'),'Nuevo cheque abre el asistente');const opciones=[...$('cpr-trabajador').querySelectorAll('option')].map(o=>o.textContent);
 ok(opciones.some(t=>t.includes('#1')&&t.includes('XEXX••••••01'))&&opciones.some(t=>t.includes('#2')&&t.includes('XEXX••••••02'))&&!opciones.some(t=>t.includes('XEXX010101')),'Homónimos distinguibles por número y CURP enmascarada');
 $('cpr-trabajador').value='w2';$('cpr-semana').value='49';$('cpr-concepto').value='NOMINA';await $('cpr-preparar').onclick();
 const res=$('cpr-resumen').textContent;for(const t of ['#2','CENTRO NORTE FICTICIO','CONTRATISTA DOS','S49','30/11/2026 al 06/12/2026','Nómina','$2345.67','NOI autorizado','cierre autorizado','saldo $2345.67','FOLIO-FICTICIO','XEXX••••••02'])ok(res.includes(t),'Resumen incluye '+t);
 ok(!$('cpr-confirmar').hidden,'Confirmación disponible');await $('cpr-confirmar').onclick();ok($('cpr-error').textContent.includes('10 caracteres'),'Motivo requerido');
 $('cpr-motivo').value='Trabajador sin cuenta bancaria registrada';await $('cpr-confirmar').onclick();ok($('cpr-error').textContent.includes('revisaste'),'Revisión explícita');
 ok(res.includes('FOLIO-FICTICIO'),'Evidencia bancaria en el resumen');$('cpr-revisado').checked=true;S.perder='CONFIRMAR';await $('cpr-confirmar').onclick();await settle();ok($('cpr-error').textContent.includes('Se perdió'),'Respuesta perdida');
 const a1=$('cpr-confirmar').onclick(),a2=$('cpr-confirmar').onclick();await a1;await a2;await settle();
 const confs=llamadas('control_cheque_crear','CONFIRMAR');eq(confs.length,2,'Doble clic no duplica');eq(confs[0].args.p_datos.operacion_id,confs[1].args.p_datos.operacion_id,'Reintento idempotente');
 eq(Object.keys(confs[1].args.p_datos).sort(),['concepto','huella','motivo','obra_id','operacion_id','semana','trabajador_id'],'Forma CONFIRMAR');ok(b.CHEQUES.some(x=>x.id==='nuevo-w2'&&x.estatus==='PENDIENTE')&&!$('cpr-crear'),'Cheque PENDIENTE incorporado');
 S.crearBloqueo='Ya existe transferencia exitosa aplicada';b.openChequeForm(null);$('cpr-trabajador').value='w3';await $('cpr-preparar').onclick();ok($('cpr-resumen').textContent.includes('No se puede crear')&&$('cpr-confirmar').hidden&&$('cpr-confirmar').disabled,'Bloqueos impiden confirmar');S.crearBloqueo=null;
 // Semana anterior al primer cierre del centro: sin obligación, respaldo del recibo timbrado y aviso explícito.
 S.crearSinCierre=true;$('cpr-semana').value='13';await $('cpr-preparar').onclick();const sc=$('cpr-resumen').textContent;
 for(const t of ['Recibo PDF timbrado S13 · semana sin cierre','Semana anterior al primer cierre del centro: sin cierre ni obligación','el importe es el neto del recibo timbrado verificado','Revisa que el cheque físico no se haya emitido antes'])ok(sc.includes(t),'Semana sin cierre: '+t);
 ok(!sc.includes('Sin obligación')&&!$('cpr-confirmar').hidden&&$('cpr-motivo'),'Semana sin cierre: se puede confirmar con motivo');S.crearSinCierre=false;
 S.crearExistente='q7';await $('cpr-preparar').onclick();ok($('cpr-abrir')&&$('cpr-confirmar').hidden&&$('cpr-confirmar').disabled&&$('cpr-resumen').textContent.includes('Ya existe un cheque activo'),'Existente: abrir, no duplicar');await $('cpr-abrir').onclick();ok($('c-save')&&$('c-save').dataset.chequeId==='q7','Abre la ficha del cheque existente');S.crearExistente=null;b.closeModal();
 // 11. Finiquitos faltantes desde recibos: cola en el asistente, sin inserts.
 b.window._CR={ns:'12',sem:'S12',rows:[{estado:'FALTA',tp:'FINIQUITO',w:b.WORKERS[0],info:{neto:10}},{estado:'FALTA',tp:'FINIQUITO',w:b.WORKERS[2],info:{neto:20}},{estado:'OK',tp:'FINIQUITO',w:b.WORKERS[1],info:{neto:30}}]};b.finTransDe=()=>false;
 await b.crCrearFaltantes();ok($('cpr-cola').textContent.includes('Candidato 1 de 2')&&$('cpr-trabajador').value==='w1'&&$('cpr-concepto').value==='FINIQUITO'&&$('cpr-semana').value==='12','Cola de candidatos');
 await clic('#cpr-omitir');ok($('cpr-cola').textContent.includes('Candidato 2 de 2')&&$('cpr-trabajador').value==='w3','Omitir pasa al siguiente');b.closeModal();
 // 12. Pendientes y prerregistro: importe provisional/confirmado distinguidos, jueves, selección y cancelación.
 window.PLATINUM_CHEQUES_PRERREGISTRO.pendientes({semana:49});await settle();let pend=ultimo('control_pagos_sabado','PENDIENTES').p_datos;eq([pend.obra_id,pend.semana,pend.pagina],['o1',49,0]);
 ok(document.querySelector('[data-trabajador="w1"] [data-importe="provisional"]').textContent.includes('1111.11')&&document.querySelector('[data-trabajador="w1"] [data-importe="confirmado"]').textContent.includes('—')&&document.querySelector('[data-trabajador="w2"] [data-importe="confirmado"]').textContent.includes('2222.22'),'Provisional y confirmado separados');
 ok(document.querySelector('[data-cpp-sel="w1"]').disabled&&$('cpp-aviso').textContent.includes('desde')&&document.querySelector('[data-cpp-sel="w1"]').title.includes('jueves'),'Prerregistro cerrado antes del jueves, con motivo');
 $('cpp-trabajador').value='w2';await clic('#cpp-consultar');eq(ultimo('control_pagos_sabado','PENDIENTES').p_datos.trabajador_id,'w2','Consulta por trabajador');
 S.habil=true;$('cpp-trabajador').value='';await clic('#cpp-consultar');const sel=document.querySelector('[data-cpp-sel="w1"]');ok(!sel.disabled&&document.querySelector('[data-cpp-sel="w3"]').disabled,'Con cheque no se prerregistra');
 sel.checked=true;sel.dispatchEvent(new window.Event('change',{bubbles:true}));$('cpp-motivo').value='Sin cuenta bancaria ficticia';
 S.retener=new Promise(r=>gate=r);$('cpp-prerregistrar').click();$('cpp-prerregistrar').click();gate();S.retener=null;await settle();
 const pre=llamadas('control_pagos_sabado','PRERREGISTRAR');eq(pre.length,1,'Prerregistro una sola vez');eq(pre[0].args.p_datos.ids,['w1']);ok(pre[0].args.p_datos.clave_idempotencia&&pre[0].args.p_datos.concepto==='NOMINA','Clave de idempotencia y concepto');
 ok(document.querySelector('[data-trabajador="w1"]').textContent.includes('provisional'),'Prerregistro provisional visible');await clic('[data-cpp-cancelar="pr-w1"]');ok(!$('cpp-cancela').hidden&&!llamadas('control_pagos_sabado','CANCELAR_PRERREGISTRO').length,'Cancelar pide su propia confirmación');
 await clic('[data-cpp-cancelar-si="pr-w1"]');ok($('cpp-error').textContent.includes('10 caracteres')&&!llamadas('control_pagos_sabado','CANCELAR_PRERREGISTRO').length,'Cancelar pide su propio motivo');
 $('cpp-cancela-motivo').value='Ya registró su cuenta ficticia';await clic('[data-cpp-cancelar-si="pr-w1"]');eq(ultimo('control_pagos_sabado','CANCELAR_PRERREGISTRO').p_datos.ids,['pr-w1'],'Cancelar prerregistro');
 ok(llamadas('control_cheque_crear').length===confs.length+4&&!S.calls.some(c=>c.nombre==='control_pagos_sabado'&&c.args.p_accion==='CREAR'),'Prerregistrar no crea cheques');b.closeModal();
 // 13. Reunión de entrega: folios y expedición por RPC, sin update directo.
 S.cheques.get('q7').updated_at=ts();const rq=tabla(S.cheques.get('q7'));b.window._REUNION_ENTREGA={reunion:{id:'r1'},cheques:[rq]};
 b.modal2('<input id="re-num" value="700"><input id="re-con" value="0700"><button id="re-exp-btn"></button>');await b.expedirChequeReunion('r1','q7');
 ok(S.cheques.get('q7').estatus==='EXPEDIDO'&&S.cheques.get('q7').num_cheque==='700'&&llamadas('control_cheque_operar','CAPTURAR_FOLIOS').filter(c=>c.args.p_datos.cheque_id==='q7').length===1
  &&!llamadas('control_cheque_operar','EXPEDIR').some(c=>c.args.p_datos.cheque_id==='q7'),'Reunión: capturar folios expide por RPC, sin «Expedir» aparte');
 // 13b. Historial (06): un cheque no se restaura por actualización directa; un trabajador sí, sólo en lo que cambió y con confirmación.
 {const src=leer('06-movimientos-historial.js'),h={window:{_HIST:[{id:1,accion:'CHEQUE_MODIFICADO',datos_antes:{id:'q1'},trabajador_nombre:'X',fecha:'2026-12-01'},{id:2,accion:'MODIFICACION',datos_antes:{id:'w1',telefono:'1',estatus:'PENDIENTE'},datos_despues:{id:'w1',telefono:'2',estatus:'ACTIVO'},trabajador_id:'w1',trabajador_nombre:'Y',fecha:'2026-12-01'}]},IGNORE_H:[],escritas:[],msgs:[],
  toast:m=>h.msgs.push(m),confirm:()=>true,markWrite(){},closeModal(){},loadObraData:async()=>{},refreshCounts(){},OBRA:{id:'o1'},OBRAS:[],USER:{email:'prueba@e2e.invalid'},CAMPOS_BANCO:['cuenta'],esc:String,fmtD:String,fullName:()=>'Y',puedeEditarTrabajador:()=>true,modal2:x=>{h.revision=x;},closeModal2(){},$:id=>id==='hist-restaurar'?h.boton:null,boton:{disabled:false},
  sb:{from:t=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{id:'w1',telefono:'2',estatus:'ACTIVO',cuenta:'99',updated_at:'v1'}})})}),update:d=>{const f=[],q={eq:(k,v)=>{f.push([k,v]);return q;},select:async()=>{h.escritas.push([t,d,f]);return{data:[{id:'w1'}]};}};return q;}})}};
  vm.createContext(h);vm.runInContext(src.slice(src.indexOf("const CHEQUE_SIN_RESTAURAR"),src.indexOf('/* ---------- CONTROL DE CAMBIOS DE SALARIO'))+leer('116-guardado-confirmado.js')+
   leer('29-bajas-creditos-motor.js').match(/function exigeEdicion[\s\S]*?\n}\n|function motivoNoGuardado[^\n]*\n|async function guardarCaptura[\s\S]*?\n}\n|async function unaVez[\s\S]*?\n}\n/g).join(''),h);
  await h.restoreVersion(1,true);ok(!h.escritas.length&&h.msgs.at(-1).includes('folios, importe, cancelar o reponer'),'Cheque: sin restauración directa, con explicación');
  await h.restoreVersion(2,false);ok(!h.escritas.length&&h.revision.includes('Quedará')&&h.revision.includes('Teléfono'),'Trabajador: primero muestra lo que va a cambiar');
  await h.confirmarRestauracion();eq(JSON.parse(JSON.stringify(h.escritas)),[['trabajadores',{telefono:'1',actualizado_por:'prueba@e2e.invalid'},[['id','w1'],['updated_at','v1']]]],'Trabajador conserva su restauración: sólo el dato del movimiento, nunca el estatus');
  ok(/canRestore&&esCheque\?`<button[^`]*disabled/.test(src),'Botón Restaurar inhabilitado en cheques');}
 // 14. Sin escrituras directas a cheques y sin año inventado en chequeras.
 for(const f of ['19-cheques.js','63-gestion-cheques.js','86-cancelacion-reposicion-cheques.js','89-cheques-preregistro.js','12-bloques-entregas.js','06-movimientos-historial.js'])ok(!/from\('cheques'\)\.(insert|update|delete|upsert)|from\(tabla\)\.update/.test(leer(f).replace(/\s+/g,'')),'Sin escrituras directas a cheques en '+f);
 ok(!leer('19-cheques.js').includes('control_eliminar_cheque_fisico')&&!leer('19-cheques.js').includes("id=\"c-estatus\""),'Sin eliminación de físicos ni selector de estatus');
 const cq=leer('49-chequeras-fisicas.js'),z={CIERRES:[{id:'z',resumen:{hasta:'2025-12-28'}}]};vm.createContext(z);vm.runInContext(funciones(cq,['cqEjercicio']),z);
 ok(!cq.includes('c.anio')&&z.cqEjercicio({})===undefined&&z.cqEjercicio({created_at:'2027-01-03'})===undefined&&z.cqEjercicio({cierre_id:'z'})===2025&&z.cqEjercicio({periodo:{hasta:'2026-01-04'}})===2026&&z.cqEjercicio({ejercicio:2024})===2024,'Ejercicio sólo de fuentes autoritativas');
 // 15. Exportación de todas las páginas filtradas y consulta.
 filtro('semana','');filtro('estatus','ENTREGADO');await settle();await clic('[data-gq="herramientas"]');await clic('#gq-menu [data-gq="exportar"]');await settle();
 ok(b.exportados.length===listar({...api.parametros(),pagina:0,por_pagina:200}).total&&b.exportados.length>200,'Exporta todas las páginas del servidor');
 escribe=false;await api.montar('gestion');await settle();ok(!document.querySelector('[data-gq="captura"]')&&document.querySelector('[data-gq="nuevo"]').hidden,'Consulta sin acciones');
 eq(mensajes.filter(x=>x.t==='err'&&!/Folio ocupado|Se perdió|juntos|Describe el motivo|Sólo se entregan/.test(x.m)).map(x=>x.m),[],'Sin errores inesperados');
 console.log(`PASS interfaz de cheques: ${n} comprobaciones con dobles de contrato (listar/operar/cancelar/crear/pendientes), filtros, paginación, permisos con motivo, doble clic, reintentos y reunión; sin navegador ni escrituras directas.`);
})().catch(e=>{console.error(e.stack||e,mensajes.slice(-5));process.exitCode=1;});
