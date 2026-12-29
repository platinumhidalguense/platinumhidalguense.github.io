// R-11 (simulación semanal 09/12/2026): expedir el cheque existente del finiquito decía «el pago quedó registrado» aunque el
// servidor no aplicó el pago (registrar_cheque deja REVISAR_VINCULACION_CHEQUE cuando la persona tiene diferencias de respaldo,
// p. ej. su CFDI sin verificación fiscal; aplicar_pago nunca aplica con diferencias). La interfaz ahora usa aplicacion_id de
// control_cheque_operar('EXPEDIR'): aplicado, no aplicado (saldo abierto) o no informado. Servicio 89, Gestión 19 y reunión 12
// en DOM sintético (linkedom) contra un servidor doble del contrato. Datos ficticios.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),acorn=require('acorn'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
let n=0;const ok=(v,m)=>{assert.ok(v,m);n++;};
const leer=f=>fs.readFileSync('frontend/modulos/'+f,'utf8');
const funciones=(src,nombres)=>acorn.parse(src,{ecmaVersion:'latest'}).body.filter(x=>x.type==='FunctionDeclaration'&&nombres.includes(x.id.name)).map(x=>src.slice(x.start,x.end)).join('\n');
const settle=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));};
const {window,document}=parseHTML('<html><body><div id="modals"></div><div id="modal2"></div></body></html>');
const $=id=>document.getElementById(id);
// Servidor doble: control_cheque_operar con la forma de cheque_expedir (estado, cheque, aplicacion_id, operacion_id).
const S={modo:'NULO',llamadas:[],cheques:new Map()};
const nuevo=id=>{const q={id,obra_id:'o1',trabajador_id:'w8',no_trab:8,nombre:'PERSONA FICTICIA HOTEL',semana:'S36',tipo_pago:'FINIQUITO',importe:8023.19,estatus:'PENDIENTE',num_cheque:'SIM-1'+id,consecutivo:'1'+id,updated_at:'v1-'+id,eliminado:false};S.cheques.set(id,q);return q;};
const resumen=q=>({id:q.id,version:q.updated_at,estatus:q.estatus,num_cheque:q.num_cheque,consecutivo:q.consecutivo,importe:q.importe,eliminado:false});
async function rpc(fn,args){S.llamadas.push({fn,args});await new Promise(r=>setImmediate(r));
 if(fn!=='control_cheque_operar')return{error:{message:'RPC no simulada '+fn}};
 const {p_accion:a,p_datos:d}=args,q=S.cheques.get(d.cheque_id);
 if(a==='PERMISOS')return{data:{puede:{expedir:q.estatus==='PENDIENTE',capturar:true,entregar:false,cancelar:true,reponer:false,eliminar:false},version:q.updated_at,estatus:q.estatus}};
 if(a==='EXPEDIR'){if(d.version!==q.updated_at)return{error:{message:'El cheque cambió; ábrelo de nuevo'}};q.estatus='EXPEDIDO';q.updated_at='v2-'+q.id;
  const r={estado:'EXPEDIDO',cheque:resumen(q),operacion_id:d.operacion_id};
  if(S.modo==='NULO')r.aplicacion_id=null;else if(S.modo==='APLICADO')r.aplicacion_id='apl-'+q.id;
  return{data:r};}
 return{error:{message:'Acción no simulada '+a}};}
const T=[];
const b={window:null,document,console,Date,Number,String,Array,Object,Map,Set,Promise,Error,Math,JSON,setTimeout,clearTimeout,setImmediate,crypto:require('node:crypto'),
 sb:{rpc},USER:{id:'u-conta'},OBRA:{id:'o1',nombre:'CENTRO FICTICIO'},CHEQUES:[],$,esc:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money:x=>Number(x).toFixed(2),
 modal:h=>{$('modals').innerHTML=h;},modal2:h=>{$('modal2').innerHTML=h;},closeModal:()=>{$('modals').innerHTML='';},closeModal2:()=>{$('modal2').innerHTML='';},
 toast:(m,k)=>T.push([m,k]),markWrite:()=>{},puedeEditarTrabajador:()=>true,ctrlAuditar:async()=>{},openReunionEntrega:async()=>{},reActualizar:async()=>{}};
b.window=b;vm.createContext(b);
for(const f of ['114-guardado-confirmado.js','89-cheques-preregistro.js','19-cheques.js'])vm.runInContext(leer(f),b,{filename:f});
vm.runInContext(funciones(leer('12-bloques-entregas.js'),['expedirChequeReunion']),b);
async function expedirGestion(id){
 b.CHEQUES.push({...S.cheques.get(id)});await b.chqExpedir(id);await settle();
 const texto=$('modals').textContent;await $('chx-confirmar').onclick();await settle();return texto;}
(async()=>{
 // 1) Servicio: la aplicación viaja aparte de la fila (no enumerable): la fila del listado no se contamina.
 nuevo('a');S.modo='NULO';
 const out=await b.PLATINUM_CHEQUES_PRERREGISTRO.servicio().expedir({id:'a',version:'v1-a'});
 ok(out.estatus==='EXPEDIDO'&&out.aplicacion&&out.aplicacion.informada===true&&out.aplicacion.id===null,'servicio: informa que el servidor no aplicó el pago');
 ok(!Object.keys(out).includes('aplicacion')&&!JSON.stringify(out).includes('aplicacion'),'servicio: la aplicación no se mezcla con la fila del cheque');
 // 2) Gestión de cheques · cheque existente sin aplicación (caso #8 de S36): no afirma un pago.
 nuevo('b');S.modo='NULO';T.length=0;
 const modalTexto=await expedirGestion('b');
 ok(/registra la aplicación del pago/.test(modalTexto)&&/vinculación pendiente/.test(modalTexto)&&/reunión de entrega/.test(modalTexto),'el diálogo explica cuándo se aplica el pago y que puede quedar pendiente');
 const [m1,k1]=T.at(-1)||[];
 ok(/pago NO se aplicó a su obligación/.test(m1)&&/saldo sigue abierto/.test(m1)&&/CFDI sin verificación fiscal/.test(m1)&&/Vincular comprobantes · vista previa/.test(m1)&&k1==='err','sin aplicación: aviso explícito con causa y ruta: '+m1);
 ok(!T.some(([m])=>/el pago quedó registrado/.test(m)),'ya no se afirma «el pago quedó registrado»');
 ok(b.CHEQUES.find(c=>c.id==='b').estatus==='EXPEDIDO'&&!('aplicacion' in b.CHEQUES.find(c=>c.id==='b')),'la fila local queda EXPEDIDA sin campos ajenos');
 // 3) Con aplicación devuelta por el servidor: confirma el pago aplicado.
 nuevo('c');S.modo='APLICADO';T.length=0;await expedirGestion('c');
 ok(/Cheque expedido; el pago quedó aplicado a su obligación\. Marca la entrega por separado/.test(T.at(-1)[0])&&T.at(-1)[1]==='ok','con aplicacion_id: «el pago quedó aplicado»');
 // 4) Servidor anterior sin aplicacion_id en la respuesta: aviso neutro (no afirma ni niega).
 nuevo('d');S.modo='SIN_CAMPO';T.length=0;await expedirGestion('d');
 ok(/Revisa en los saldos del cierre si el pago quedó aplicado/.test(T.at(-1)[0])&&!/quedó aplicado a su obligación|NO se aplicó/.test(T.at(-1)[0]),'sin el campo: aviso neutro');
 // 5) Reunión de entrega: mismo criterio.
 const q=nuevo('e');S.modo='NULO';T.length=0;
 b.window._REUNION_ENTREGA={cheques:[{...q}]};
 $('modal2').innerHTML='<button id="re-exp-btn"></button><input id="re-num" value="SIM-1e"><input id="re-con" value="1e">';
 await b.expedirChequeReunion('reunion-1','e');await settle();
 ok(/pago NO se aplicó a su obligación/.test(T.at(-1)[0])&&/Confirma la entrega en la reunión/.test(T.at(-1)[0])&&T.at(-1)[1]==='err','reunión: sin aplicación lo dice y pide confirmar la entrega: '+T.at(-1)[0]);
 ok(S.llamadas.filter(x=>x.args.p_accion==='EXPEDIR').length===5,'una sola expedición por cheque');
 console.log(`PASS test_cheque_expedido_sin_aplicacion_ui: ${n} comprobaciones (el aviso sigue a aplicacion_id del servidor; sin aplicación no se afirma un pago).`);
})().catch(e=>{console.error('FAIL test_cheque_expedido_sin_aplicacion_ui:',e.stack||e.message);process.exit(1);});
