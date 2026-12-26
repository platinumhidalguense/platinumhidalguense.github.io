// Documentos de separación y corrección del importe: la renuncia sólo sale con un cheque de finiquito cuya baja fue
// renuncia, imprimir no cambia el importe oficial, y el importe registrado se corrige con motivo por la vía controlada.
const assert=require('node:assert/strict'),{montar,copia}=require('./soporte_correccion_finiquito.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(copia(a),copia(b),m);n++;};
(async()=>{
 // 1) Legajos: dos cheques de la misma persona y semana (finiquito y nómina) y tres bajas con otro motivo.
 const motivos={f1:'RENUNCIA VOLUNTARIA',f2:'TERMINO DE CONTRATO U OBRA',f3:'DEFUNCION',f4:null};let consultas=0;
 let h=montar('ANIVERSARIO',{rpc:{control_finiquito_motivos:a=>{consultas++;return {data:a.p_cheques.map(id=>({cheque_id:id,motivo:motivos[id]??null,fecha_baja:'2026-12-18',indemnizacion:false}))};}}});
 const base={...h.w,estatus:'BAJA',fecha_baja:'2026-12-18',monto_finiquito:9999},cheque=(id,t,tipo,importe)=>({id,obra_id:h.obra.id,trabajador_id:t,semana:'S38',tipo_pago:tipo,importe,estatus:'EXPEDIDO',consecutivo:'00'+id.slice(1),num_cheque:''});
 h.box.WORKERS=[{...base,id:'w1',motivo_baja:'RENUNCIA VOLUNTARIA',nombres:'UNO'},{...base,id:'w2',motivo_baja:'TERMINO DE CONTRATO U OBRA',nombres:'DOS'},{...base,id:'w3',motivo_baja:'DEFUNCION',nombres:'TRES'},{...base,id:'w4',motivo_baja:'',nombres:'CUATRO'}];
 h.box.CHEQUES=[cheque('n1','w1','CHEQUE',1500),cheque('f1','w1','FINIQUITO',4210.5),cheque('f2','w2','FINIQUITO',5120.75),cheque('f3','w3','FINIQUITO',3000),cheque('f4','w4','FINIQUITO',2000)];
 h.box.window._RECS_CACHE={};h.box.openLegajos();h.$('lg-sem').value='38';h.box.lgAgregarSemana();await h.tick();
 const fila=h.box.lgFila();eq(fila.length,5,'un renglón por cheque, también con dos en la misma semana');
 h.$('lg-modo').value='renuncia';h.box.lgPinta();await h.tick();const lista=h.$('lg-out').textContent.replace(/\s+/g,' ');
 ok(/carta de renuncia \+ recibo de finiquito/.test(lista)&&/convenio de terminación/.test(lista)&&/sin documento: DEFUNCION/.test(lista)&&/no hay un motivo de baja ligado/.test(lista)&&/no es cheque de finiquito/.test(lista),'la lista dice qué se imprime por cheque');
 await h.box.generarLegajos();const doc=h.documentos.at(-1)||'';
 eq([(doc.match(/CARTA DE RENUNCIA/g)||[]).length,(doc.match(/CONVENIO DE TERMINACI/g)||[]).length],[1,1],'una renuncia y un convenio; nada para nómina, defunción ni baja sin motivo');
 ok(doc.includes('4,210.50')&&doc.includes('5,120.75')&&!doc.includes('9,999.00')&&!doc.includes('1,500.00'),'cada documento lleva el importe de su cheque de finiquito');
 ok(h.avisos.some(a=>/TRES.*DEFUNCION/s.test(a)&&/CUATRO/.test(a)),'los pendientes se avisan por nombre');ok(consultas>0,'el motivo sale de la baja ligada al cheque');
 // Si el servidor no responde, se avisa y no se imprime.
 h.sb.rpc=async()=>({error:{message:'Servicio no disponible'}});const antes=h.documentos.length;await h.box.generarLegajos();ok(h.documentos.length===antes&&h.avisos.some(a=>/No se pudo comprobar el motivo/.test(a)),'sin motivo comprobado no se imprime y se avisa');

 // 2) Renuncia de una baja registrada: importe de sólo lectura y ninguna escritura al imprimir.
 h=montar('ANIVERSARIO');Object.assign(h.w,{estatus:'BAJA',fecha_baja:'2026-12-22',motivo_baja:'RENUNCIA VOLUNTARIA',monto_finiquito:11085.34});
 h.box.openRenuncia(h.w.id);ok(h.$('rn-monto').hasAttribute('readonly'),'el importe registrado no se edita desde la carta');
 await h.box.generarRenunciaDoc(h.w.id);eq(h.escrituras,[],'imprimir no guarda nada');ok(h.documentos.at(-1).includes('11,085.34')&&!/BORRADOR/.test(h.documentos.at(-1)),'carta con el importe oficial');
 h.box.openRenuncia(h.w.id);h.$('rn-monto').value='1';const previos=h.documentos.length;await h.box.generarRenunciaDoc(h.w.id);ok(h.documentos.length===previos&&h.w.monto_finiquito===11085.34,'otro importe no se imprime ni se guarda');
 // Otra causa: no abre carta de renuncia.
 h.w.motivo_baja='TERMINO DE CONTRATO U OBRA';h.document.querySelectorAll('.overlay').forEach(x=>x.remove());h.box.openRenuncia(h.w.id);ok(!h.$('rn-monto')&&/CONVENIO DE TERMINACI/.test(h.documentos.at(-1)),'término de obra abre su convenio');
 ok(/11,085\.34/.test(h.documentos.at(-1)),'el convenio lleva el importe registrado');
 h.w.monto_finiquito=0;h.box.openConvenio(h.w.id);ok(/recibe en este acto la cantidad de <b>\$0\.00/.test(h.documentos.at(-1)),'un finiquito de cero capturado se imprime como cero');
 h.w.monto_finiquito=null;h.box.openConvenio(h.w.id);ok(/recibe en este acto la cantidad de <b>\$_{6,} \(_{6,}\)<\/b>/.test(h.documentos.at(-1)),'sin importe queda el espacio: no afirma un pago de $0.00');
 h.w.monto_finiquito=11085.34;
 // Persona activa: sólo borrador y sin tocar la ficha.
 h=montar('ANIVERSARIO');h.box.openRenuncia(h.w.id);h.$('rn-monto').value='4321';await h.box.generarRenunciaDoc(h.w.id);
 eq([h.escrituras,h.w.monto_finiquito??null],[[],null],'con la persona activa tampoco se guarda el importe');ok(/BORRADOR/.test(h.documentos.at(-1)),'el documento dice que la baja no está registrada');

 // 3) Corrección controlada: motivo obligatorio, versión vigente y aviso si el servidor rechaza.
 let consulta={importe_actual:11085.34,importe_calculado:11085.34,importe_fijo:null,bloqueo:null,puede_corregir:true,fecha_baja:'2026-12-22',firma:'v1',cheque:{id:'c',semana:'S39',estatus:'PENDIENTE',importe:11085.34}},rechazo=null;const enviados=[];
 h=montar('ANIVERSARIO',{rpc:{control_finiquito_correccion:a=>{if(a.p_accion==='CONSULTAR')return {data:copia(consulta)};enviados.push(copia(a.p));if(rechazo)return {error:{message:rechazo}};return {data:{trabajador:{...h.w,monto_finiquito:Number(a.p.importe)},cheque:null}};}}});
 Object.assign(h.w,{estatus:'BAJA',fecha_baja:'2026-12-22',motivo_baja:'RENUNCIA VOLUNTARIA',monto_finiquito:11085.34});let listo=0;
 await h.box.openCorregirFiniquito(h.w.id,()=>listo++);h.$('cf-importe').value='11200.50';await h.$('cf-guardar').onclick();ok(/motivo/.test(h.$('cf-aviso').textContent)&&!enviados.length,'sin motivo no se envía');
 h.$('cf-motivo').value='NOI incluyó un festivo';rechazo='El finiquito o su cheque cambiaron';await h.$('cf-guardar').onclick();ok(/No se guardó la corrección: El finiquito o su cheque cambiaron/.test(h.$('cf-aviso').textContent)&&!listo,'el rechazo del servidor se muestra');
 rechazo=null;await h.$('cf-guardar').onclick();eq(enviados.at(-1),{obra_id:h.obra.id,trabajador_id:h.w.id,importe:'11200.50',motivo:'NOI incluyó un festivo',firma:'v1',confirmado:true},'envía importe, motivo y versión');eq(listo,1,'actualiza la pantalla');
 consulta={...consulta,importe_fijo:11300,respaldo:'el cheque expedido',cheque:{...consulta.cheque,estatus:'EXPEDIDO',importe:11300}};await h.box.openCorregirFiniquito(h.w.id);
 ok(h.$('cf-importe').value==='11300'&&h.$('cf-importe').hasAttribute('readonly'),'con cheque expedido sólo se iguala la ficha');h.document.querySelectorAll('.overlay').forEach(x=>x.remove());
 consulta={...consulta,puede_corregir:false};await h.box.openCorregirFiniquito(h.w.id);ok(h.$('cf-guardar').disabled&&/Sólo administración/.test(h.$('cf-aviso').textContent),'quien no está autorizado sólo consulta');
 console.log('PASS finiquito · documentos e importe: '+n+' comprobaciones (legajos por motivo, renuncia sin escritura, borrador, corrección con motivo).');
})().catch(e=>{console.error(e);process.exit(1);});
