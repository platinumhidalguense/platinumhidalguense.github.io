const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=require('./fuente_frontend.cjs').html();
for(const s of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g))if(!/src=|application\/json/.test(s[1]))new vm.Script(s[2]);
function fn(name){const i=html.indexOf(name);assert(i>=0,name);const re=/\n(?:async )?function |\n\/\* /g;re.lastIndex=i+name.length;const end=re.exec(html);assert(end);return html.slice(i,end.index);}
const cheq={created_at:'2026-01-01',id:'cheque',obra_id:'obra',semana:'S26',tipo_pago:'FINIQUITO',nombre:'PRUEBA',importe:100,estatus:'PENDIENTE',num_cheque:'',consecutivo:'',updated_at:'v1'};
let falla=null;const servicio={permisos:async id=>{ctx.calls.push({name:'PERMISOS',args:{cheque_id:id}});return {puede:{eliminar:true,cancelar:false,reponer:false,capturar:true,expedir:false},motivo:{}};},
 eliminar:async(q,motivo)=>{ctx.calls.push({name:'ELIMINAR',args:{cheque_id:q.id,version:q.version,motivo}});if(falla)throw Error(falla);return {cheque:{id:q.id,eliminado:true},obligacion:{estado:'PENDIENTE'}};}};
const el={'del-motivo':{value:'Pago por transferencia, cheque nunca expedido'},'del-chq-btn':{disabled:false,innerHTML:''}};
const ctx={window:{PLATINUM_IMPORTACION_BANCARIA:{abrir:()=>ctx.flowOpened++},PLATINUM_CHEQUES_PRERREGISTRO:{servicio:()=>servicio}},flowOpened:0,console,Date,USER:{id:'contabilidad',email:'conta@prueba.test'},PUEDE_ELIMINAR_CHEQUES:false,PUEDE_EDITAR_TRABAJADORES:false,ES_VIP:false,CHEQUES:[cheq],OBRA:{id:'obra'},PAGOIMP:null,
 esAdmin:()=>false,normSem:x=>String(x||'').replace(/\D/g,''),esc:x=>String(x||''),money:x=>x,modal:s=>ctx.modalHTML=s,toast:s=>ctx.messages.push(s),messages:[],closeModal:()=>ctx.closed++,closed:0,
 $:id=>el[id],markWrite:()=>ctx.writes++,writes:0,loadObraData:async()=>ctx.loaded++,loaded:0,pgRender:()=>{},cpBuild:()=>{},
 openFiniquitoTransferenciaAdmin:()=>ctx.adminOpened++,adminOpened:0,
 sb:{from:()=>({select(){return this},eq(){return this},limit:async()=>({data:[{full_access:true,activo:true,puede_escribir:true}]})}),
 rpc:async(name,args)=>{ctx.calls.push({name,args});return name==='control_puede_eliminar_cheques'?{data:true,error:null}:{data:{id:args.p_cheque_id,eliminado:true},error:null}}},calls:[]};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8').match(/^const fechaMexico=.*$/m)[0]+'\n'+fs.readFileSync('frontend/modulos/116-guardado-confirmado.js','utf8')+'\n'+['async function cargaPermisos(','function puedeEliminarCheque(','function chqServicio(','async function chqTrasError(','async function pagoCancelarCheque(','async function eliminarChequeErroneo(','async function doEliminarCheque('].map(fn).join('\n'),ctx);
(async()=>{
 assert.equal(ctx.puedeEliminarCheque(),false);
 await ctx.cargaPermisos();assert.equal(ctx.puedeEliminarCheque(),true);assert.equal(ctx.esAdmin(),false);assert.equal(ctx.PUEDE_EDITAR_TRABAJADORES,true);
 await ctx.eliminarChequeErroneo('cheque');assert(ctx.modalHTML.includes('Motivo obligatorio'));assert(ctx.modalHTML.includes('papelera'));
 await ctx.pagoCancelarCheque('cheque');assert.equal(ctx.adminOpened,0);assert(ctx.modalHTML.includes("doEliminarCheque('cheque')"));
 const calls=ctx.calls.length;el['del-motivo'].value='';await ctx.doEliminarCheque('cheque');assert.equal(ctx.calls.length,calls);assert.equal(ctx.writes,0);el['del-motivo'].value='corto';await ctx.doEliminarCheque('cheque');assert.equal(ctx.calls.length,calls,'Motivo de 10 caracteres');
 el['del-motivo'].value='No expedido: finiquito pagado por transferencia';await ctx.doEliminarCheque('cheque');assert.equal(ctx.closed,1);assert.equal(ctx.loaded,1);
 assert.deepEqual(JSON.parse(JSON.stringify(ctx.calls.at(-1))),{name:'ELIMINAR',args:{cheque_id:'cheque',version:'v1',motivo:el['del-motivo'].value}});assert(ctx.messages.at(-1).includes('queda pendiente'));
 await ctx.doEliminarCheque('cheque');assert.equal(ctx.closed,1,'Evitar doble envío');
 await ctx.eliminarChequeErroneo('cheque');el['del-chq-btn'].disabled=false;falla='Permiso revocado';await ctx.doEliminarCheque('cheque');assert.equal(ctx.closed,1);assert.equal(el['del-chq-btn'].disabled,false);
 falla='No se confirmó el retiro de la captura.';await ctx.doEliminarCheque('cheque');assert.equal(ctx.closed,1,'Respuesta sin confirmación no simula éxito');falla=null;
 ctx.sb.rpc=async()=>({data:null,error:{message:'Permiso revocado'}});await ctx.cargaPermisos();assert.equal(ctx.PUEDE_ELIMINAR_CHEQUES,false);assert.equal(ctx.PUEDE_EDITAR_TRABAJADORES,true,'Permiso de cheques no altera escritura');
 const before=ctx.calls.length;await ctx.doEliminarCheque('cheque');assert.equal(ctx.calls.length,before);
 await ctx.pagoCancelarCheque('cheque');assert.equal(ctx.adminOpened,0);
 ctx.esAdmin=()=>true;assert.equal(ctx.puedeEliminarCheque(),true);const opened=ctx.flowOpened;await ctx.pagoCancelarCheque('cheque');assert.equal(ctx.flowOpened,opened+1,'Admin conserva el flujo conciliado de transferencia');assert.equal(ctx.adminOpened,0,'No restaura el formulario anterior sin vínculo');
 ctx.USER=null;assert.equal(ctx.puedeEliminarCheque(),false);
 assert(html.includes("mostrar('c-eliminar','eliminar',puedeEliminarCheque())"),'Ficha: eliminar sólo con permiso puntual y autorización del servidor');
 console.log('OK permiso puntual, UI/modal/importación de pagos, motivo obligatorio, RPC confirmado, error/revocación, doble envío, sin dar rol administrador');
})().catch(e=>{console.error(e);process.exitCode=1});
