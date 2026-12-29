// Interacciones del diálogo en VM; no utiliza navegador ni datos reales.
// Contrato 07/12/2026: un cheque con folios no se elimina; se ofrece cancelar (sin reponer o con reposición).
const fs=require('fs'),vm=require('vm'),acorn=require('acorn'),assert=require('node:assert/strict');
const s=fs.readFileSync('frontend/modulos/19-cheques.js','utf8'),a=acorn.parse(s,{ecmaVersion:'latest'});
const functions=a.body.filter(n=>n.type==='FunctionDeclaration'&&['chqServicio','chqTrasError','eliminarChequeErroneo','doEliminarCheque'].includes(n.id.name)).map(n=>s.slice(n.start,n.end)).join('\n');
let permiso=true,shown='',calls=[],messages=[],closed=0,reload=0,fail=false;const els=new Map();
const el=id=>els.get(id)||null;
const q={id:'Q',obra_id:'O',nombre:'PERSONA FICTICIA',num_cheque:'FISICO-1',consecutivo:'001',importe:100,estatus:'EXPEDIDO',updated_at:'v1'};
const permisos=()=>{const f=!!(q.num_cheque||q.consecutivo);return {puede:{eliminar:!f&&q.estatus==='PENDIENTE',cancelar:f,reponer:f&&q.estatus!=='PENDIENTE',capturar:true,expedir:false},motivo:{eliminar:f?'Tiene número o consecutivo: cancélalo.':q.estatus==='ENTREGADO'?'Figura entregado.':'',cancelar:f?'':'Sin folios.',reponer:'',expedir:'No aplica'}};};
const servicio={permisos:async id=>{calls.push({name:'PERMISOS',id});return permisos();},eliminar:async(x,motivo)=>{calls.push({name:'ELIMINAR',id:x.id,version:x.version,motivo});if(fail)throw Error('Fallo simulado');return {cheque:{id:x.id,eliminado:true},obligacion:{estado:'PENDIENTE',saldo:100}};}};
const b={window:{PLATINUM_CHEQUES_PRERREGISTRO:{servicio:()=>servicio}},CHEQUES:[q],OBRA:{id:'O'},PAGOIMP:null,$:el,puedeEliminarCheque:()=>permiso,puedeEditarTrabajador:()=>true,toast:m=>messages.push(m),modal:m=>shown=m,esc:String,money:String,markWrite(){},closeModal:()=>closed++,loadObraData:async()=>reload++};vm.createContext(b);vm.runInContext(fs.readFileSync('frontend/modulos/116-guardado-confirmado.js','utf8'),b);vm.runInContext(functions,b);let n=0;const ok=(v,m)=>{assert(v,m);n++;};
const inputs=(motivo='Error de captura en la semana')=>{els.set('del-motivo',{value:motivo});els.set('del-chq-btn',{disabled:false,innerHTML:''});};
const escrituras=()=>calls.filter(c=>c.name==='ELIMINAR').length;
(async()=>{
 await b.eliminarChequeErroneo('Q');ok(calls.at(-1).name==='PERMISOS','Consulta permisos del servidor antes de abrir');ok(shown.includes('Eliminar captura no disponible')&&shown.includes('cancélalo'),'Numerado: motivo del bloqueo');
 ok(shown.includes("{modo:'SIN_REPOSICION'}")&&shown.includes("{modo:'REPOSICION'}")&&!shown.includes('del-chq-btn'),'Ofrece cancelar sin reponer o reponer; no hay botón de retiro');
 inputs();await b.doEliminarCheque('Q');ok(!escrituras(),'Sin confirmación abierta no retira');ok(!s.includes('control_eliminar_cheque_fisico'),'Sin ruta de eliminación de físicos');
 q.estatus='PENDIENTE';await b.eliminarChequeErroneo('Q');ok(shown.includes("{modo:'SIN_REPOSICION'}")&&!shown.includes("{modo:'REPOSICION'}"),'Pendiente con folios: sólo las acciones que autoriza el servidor');
 q.num_cheque='';q.consecutivo='';await b.eliminarChequeErroneo('Q');ok(shown.includes('no se marca CANCELADO')&&shown.includes('del-chq-btn'),'Pendiente sin folios conserva semántica de retiro');
 inputs('error');await b.doEliminarCheque('Q');ok(!escrituras(),'Motivo suficientemente detallado');
 inputs();fail=true;await b.doEliminarCheque('Q');ok(escrituras()===1&&!el('del-chq-btn').disabled&&closed===0,'Fallo conserva formulario');fail=false;
 b.OBRA={id:'OTRA'};await b.doEliminarCheque('Q');ok(escrituras()===1,'Cambio de centro no escribe');b.OBRA={id:'O'};
 await b.doEliminarCheque('Q');const ult=calls.at(-1);ok(ult.name==='ELIMINAR'&&ult.version==='v1'&&ult.motivo==='Error de captura en la semana','Retiro con versión y motivo');ok(closed===1&&reload===1&&/queda pendiente/i.test(messages.at(-1)),'Éxito confirmado recarga y explica la obligación');
 permiso=false;shown='';await b.eliminarChequeErroneo('Q');ok(!shown,'Consulta no abre eliminación');permiso=true;
 q.estatus='ENTREGADO';q.num_cheque='X';q.consecutivo='9';await b.eliminarChequeErroneo('Q');ok(shown.includes('Figura entregado')||shown.includes('cancélalo'),'Entregado no se elimina');
 console.log('PASS cheques con error físico: '+n+' interacciones VM de permisos del servidor, folios ⇒ cancelar, motivo, errores y cambio de centro.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
