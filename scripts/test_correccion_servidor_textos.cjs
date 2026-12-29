// Textos con comillas, apóstrofos o signos en los botones, y mensajes técnicos en corto.
'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom'),{modulo,modulos,leer,extraer}=require('./soporte_correccion_servidor.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;},si=(v,m)=>{assert(v,m);n++;};
(async()=>{
 const c=vm.createContext({});vm.runInContext(extraer(modulo('00-configuracion-utilidades'),['esc','argJs']),c);
 for(const texto of ["LOTE O'BRIEN","a');otra('","\"doble\"","<b>&amp;","línea\nnueva","\\barra",'',null]){
  c.t=texto;const {document}=parseHTML('<button onclick="abrir('+vm.runInContext('argJs(t)',c)+')">x</button>'),recibido=[];
  vm.runInNewContext(document.querySelector('button').getAttribute('onclick'),{abrir:x=>recibido.push(x),otra:()=>recibido.push('OTRA')});
  eq(recibido,[String(texto??'')],'el botón recibe el texto tal cual: '+JSON.stringify(texto));
 }
 // Folios y semanas de la vista de pagos usan el ayudante.
 const banca=modulo('15-banca-conciliacion');si(!/(?:openPagoLote|eliminarPagoLote|conciliarSemana|auHacerCheque)\('\$\{esc\(/.test(banca),'pagos usa argJs');

 // Eliminar un lote se limita al centro abierto aunque otro centro repita el folio.
 const filtros=[],el={};const q={delete:()=>q,select:()=>q,eq:(k,v)=>{filtros.push([k,v]);return q;},then:(r,x)=>Promise.resolve({data:[{id:1}],error:null}).then(r,x)};
 const e=vm.createContext({OBRA:{id:'o1',nombre:'C'},USER:{email:'a@ejemplo.test'},PAGOS:[{folio_lote:'F1',obra_id:'o1',monto:1}],WORKERS:[],esAdmin:()=>true,confirm:()=>true,prompt:()=>'ELIMINAR',toast(){},markWrite(){},closeModal(){},loadPagos:async()=>{},renderPagosView(){},reloadPagos:async()=>{},loadAll:async()=>{},render(){},money:String,$:id=>el[id]??={innerHTML:'',value:'clave',disabled:false},sb:{from:()=>q,auth:{signInWithPassword:async()=>({error:null})}},esc:String,fmtD:String,setTimeout});
 Object.assign(e,{unaVez:(b,guardar)=>guardar(),sinRespuesta:()=>false});vm.runInContext(extraer(banca,['eliminarPagoLote']),e);await vm.runInContext("eliminarPagoLote('F1',{})",e).catch(()=>{});
 si(filtros.some(f=>f[0]==='folio_lote'&&f[1]==='F1')&&filtros.some(f=>f[0]==='obra_id'&&f[1]==='o1'),'borra por folio y centro');

 // Motivo técnico del asistente: la causa, sin direcciones ni identificadores largos.
 const ia=vm.createContext({});vm.runInContext(extraer(modulo('02-asistente-extractores'),['iaDetalleCorto']),ia);ia.largo='x1-_'.repeat(9);
 const limpio=vm.runInContext("iaDetalleCorto('TypeError: error al pedir https://servicio.test/v1/modelo?id='+largo+' (sin red) y suelto id='+largo+' '+largo)",ia);
 si(!limpio.includes(ia.largo)&&!/servicio\.test/.test(limpio)&&/TypeError/.test(limpio)&&/sin red/.test(limpio),'conserva la causa en corto: '+limpio);

 // Verificación oficial: una sola consulta y el motivo real, no el texto genérico de la librería.
 const pedidos=[];let resp;const k=vm.createContext({Error,String,sb:{functions:{invoke:async(f,o)=>{pedidos.push([f,o.body]);return resp;}}}});vm.runInContext(extraer(modulo('25-validaciones-cfdi'),['ckInvoke']),k);
 resp={data:null,error:{message:'Edge Function returned a non-2xx status code',context:{clone(){return this;},json:async()=>({error:'Se agotaron las consultas del día.'})}}};
 const r=await vm.runInContext("ckInvoke({tipo:'rfc',valor:'X'})",k);eq([pedidos.length,pedidos[0][0],r.error.message],[1,'check-id','Se agotaron las consultas del día.'],'motivo real');
 resp={data:{exitoso:true},error:null};eq((await vm.runInContext("ckInvoke({tipo:'rfc',valor:'X'})",k)).data,{exitoso:true},'respuesta correcta sin cambios');

 // Acceso de respaldo: un solo botón; el alcance (fichas o completo) se elige en su ventana y los permisos los aplica el servidor.
 const {document:d}=parseHTML(leer('frontend/index.template.html')),b=[...d.querySelectorAll('[data-nav-section="Mantenimiento y respaldos"] button')];
 eq(b.map(x=>x.dataset.navLabel),['Respaldo en Excel','Papelera'],'nombres');eq(new Set(b.map(x=>x.getAttribute('onclick'))).size,2,'cada botón abre algo distinto');
 si(!b[0].classList.contains('hide')&&!/btn-respaldo-integral/.test(leer('frontend/index.template.html')+extraer(modulo('01-sesion-centros-sincronizacion'),['enterApp'])),'un solo acceso, sin botones ocultos de respaldo');
 const v34=modulo('34-dashboard-respaldos'),v93=modulo('93-respaldo-integral');si(!/mailto:|por correo electr/i.test(v34+v93)&&/no se envía por correo/.test(v34),'ninguna ventana de respaldo promete un correo');
 const correo=[...d.querySelectorAll('button')].filter(x=>/por correo/i.test(x.textContent)&&/exportRespaldo/.test(x.getAttribute('onclick')||''));eq(correo.length,0,'ningún botón de respaldo promete un correo');
 si(modulos().length>100,'módulos leídos');
 console.log('PASS textos y accesos: '+n+' comprobaciones.');
})().catch(e=>{console.error(e);process.exitCode=1;});
