// Reponer un cheque que ya estaba CANCELADO (15/12/2026), con DOM sintético y datos ficticios:
// sin elegir «cancelar», título y botón propios, importe del neto respaldado, diferencia contra el cancelado,
// respuesta validada contra el importe que informó el servidor, errores del servidor visibles y etiquetas «Reponer».
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const {window,document}=parseHTML('<div id="modal"></div>'),$=id=>document.getElementById(id);
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const cancelado={id:'q',obra_id:'o',trabajador_id:'w-1',no_trab:901,nombre:'PERSONA FICTICIA',contratista:'CONTRATISTA FICTICIO',puesto:'AYUDANTE',curp:'XEXX010101HNEXXXA4',semana:'S23',periodo:'PERIODO FICTICIO',
 tipo_pago:'FINIQUITO',importe:634.66,estatus:'CANCELADO',num_cheque:'1001',consecutivo:'C-1001',updated_at:'2026-11-25T19:32:14.899123Z',created_at:'2026-11-20T00:00:00Z',cierre_id:null,lote_nomina_id:null};
let requests=[],modo='OK',toasts=[],opened=[];
const reemplazo=(importe=634.67)=>({...cancelado,id:'nuevo',estatus:'PENDIENTE',num_cheque:'',consecutivo:'',importe,reemplaza_cheque_id:'q'});
const rpc=async(name,{p_accion:a,p_datos:p})=>{
 assert.equal(name,'control_cancelar_reponer_cheque');requests.push({a,p});
 if(modo==='SIN_RESPALDO')return{error:{message:'No se repone el cheque 1001: No hay reporte NOI ni recibo individual verificable de este trabajador, semana y concepto. La reposición se crea por el neto respaldado: sube el recibo o el XML timbrado del finiquito y vuelve a intentarlo.'}};
 if(a==='PREPARAR')return{data:{estado:'LISTO',original:structuredClone(cancelado),contexto:{centro:'CENTRO FICTICIO',anio:2026},aplicaciones_a_retirar:0,
  reposicion_de_cancelado:true,importe_original:634.66,importe_reposicion:634.67,respaldo:'XML timbrado S23'}};
 if(modo==='INCONSISTENTE')return{data:{estado:'COMPLETO',original:structuredClone(cancelado),reemplazo:reemplazo(634.66),reposicion_de_cancelado:true}};
 return{data:{estado:'COMPLETO',original:structuredClone(cancelado),reemplazo:reemplazo(),reposicion_de_cancelado:true,importe_reposicion:634.67}};
};
const b={window,document,$,sb:{rpc},crypto:{randomUUID:()=> 'operacion-unica'},OBRA:{id:'o',nombre:'CENTRO FICTICIO'},USER:{id:'u'},CHEQUES:[structuredClone(cancelado)],VIEW:'conciliador',
 puedeEditarTrabajador:()=>true,esc:x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),money:x=>Number(x).toFixed(2),
 modal:h=>$('modal').innerHTML=h,closeModal:()=>$('modal').innerHTML='',toast:(m,t)=>toasts.push([m,t]),markWrite:()=>{},renderChqStats:()=>{},openChequeForm:id=>opened.push(id)};
vm.createContext(b);vm.runInContext(fs.readFileSync('frontend/modulos/121-guardado-confirmado.js','utf8'),b);vm.runInContext(fs.readFileSync('frontend/modulos/86-cancelacion-reposicion-cheques.js','utf8'),b);
(async()=>{
 const api=window.PLATINUM_CHEQUES_REPOSICION;
 // «Cancelar sin reponer» no aplica a un cheque cancelado.
 await api.cancelar('q',{modo:'SIN_REPOSICION'});eq(requests.length,0,'Sin llamada al servidor');eq(toasts.at(-1),['El cheque ya está cancelado.','err']);
 // Sin modo no se ofrece elegir cancelar: va directo a reponer.
 await api.cancelar('q');ok(!$('cr-elegir')&&!$('cr-sin-reponer'),'Sin selector de cancelación');
 eq($('cr-cheque').querySelector('h2').textContent,'Reponer cheque cancelado');eq($('cr-cheque').dataset.cancelado,'1');eq($('cr-confirmar').textContent,'Crear reposición');
 eq(requests[0].a,'PREPARAR');eq(requests[0].p.version,cancelado.updated_at,'Versión del servidor');
 const t=$('cr-detalle').textContent;
 for(const x of ['1001','C-1001','PERSONA FICTICIA','CENTRO FICTICIO, 2026, S23 y FINIQUITO','ya está CANCELADO','$634.67','XML timbrado S23','era por $634.66','$0.01 de diferencia','conserva sus folios'])ok(t.includes(x),'Texto: '+x);
 ok(!/Se cancelará/.test(t),'No anuncia otra cancelación');
 $('cr-motivo').value='Corto';await $('cr-confirmar').onclick();ok($('cr-error').textContent.includes('motivo de la reposición'),'Motivo mínimo');eq(requests.length,1);
 // Respuesta con el importe del cancelado: se rechaza (el servidor informó el neto respaldado).
 modo='INCONSISTENTE';$('cr-motivo').value='Reposición por error de cálculo';await $('cr-confirmar').onclick();ok($('cr-error').textContent.includes('inconsistente'),'Importe validado');
 eq(b.CHEQUES.length,1,'No incorpora una respuesta inconsistente');
 modo='OK';await $('cr-confirmar').onclick();
 const c=requests.filter(r=>r.a==='CONFIRMAR');eq(c.length,2);eq(c[0].p.operacion_id,c[1].p.operacion_id,'Reintento con la misma operación');eq(c[1].p.confirmacion,'CANCELAR Y CREAR REPOSICION');
 ok($('cr-detalle').textContent.includes('Reposición pendiente creada.')&&!$('cr-detalle').textContent.includes('Cheque cancelado.'),'Resultado propio');
 ok($('cr-detalle').textContent.includes('$634.67'));eq(b.CHEQUES.find(x=>x.id==='nuevo').importe,634.67,'Incorpora la reposición');
 [...$('cr-detalle').querySelectorAll('button')].find(x=>x.textContent==='Capturar nuevo cheque').onclick();eq(opened,['nuevo']);
 // Error del servidor (sin respaldo): se muestra tal cual y no queda confirmación.
 b.CHEQUES=[structuredClone(cancelado)];modo='SIN_RESPALDO';await api.cancelar('q');
 ok($('cr-detalle').textContent.includes('sube el recibo o el XML timbrado'),'Explica qué falta');ok(!$('cr-confirmar'),'Sin confirmar');eq($('cr-volver').textContent,'Cerrar');
 // Etiquetas «Reponer» en la ficha y en Gestión de Cheques.
 const m19=fs.readFileSync('frontend/modulos/19-cheques.js','utf8'),m63=fs.readFileSync('frontend/modulos/63-gestion-cheques.js','utf8');
 eq((m19.match(/\$\{c\.estatus==='CANCELADO'\?'Reponer':'Cancelar y reponer'\}<\/button>/g)||[]).length,2,'Ficha y aviso de eliminar');
 ok(/reponer:cancelado\?'Reponer':'Cancelar y reponer'/.test(m19)&&m19.includes('Cheque cancelado sin reposición: <b>Reponer</b>'),'Motivos de la ficha');
 ok(m63.includes("flag==='reponer'&&q.estatus==='CANCELADO'?'Reponer':ACCIONES[flag]")&&m63.includes("k==='reponer'&&q.estatus==='CANCELADO'?'Reponer':n"),'Menú y detalle de Gestión de Cheques');
 console.log(`PASS reposición de cheque cancelado UI: ${n} comprobaciones. DOM sintético, sin navegador.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
