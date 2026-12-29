// Comprobantes bancarios 08/12/2026 (cliente): «Importar no carga» y «LEÍDO sin pago en la ficha».
// - Cambiar Semana/Concepto aplica el contexto solo; el selector de archivos no queda deshabilitado sin aviso.
// - El selector de archivos y el de originales son estables (no se reescriben al cargar secciones).
// - Resultado por archivo con el error exacto (no PDF, vacío, > 12 MB) y las operaciones leídas, con trabajador y listas.
// - «Continuar archivo archivado» muestra el avance real (registradas de N) y el panel de pendientes registra lo listo en
//   varios originales con la misma CONFIRMAR (idempotente); sin la función de avance, conserva la etiqueta del estado.
// Interfaz 79 + servicio 78 + núcleo 58 en DOM sintético (linkedom) con un servidor doble. Datos ficticios.
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto'),{parseHTML}=require('linkedom');
const core=require('../frontend/modulos/58-conciliador-core.js'),api=require('../frontend/modulos/78-banco-historico-servicio.js');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const tick=async(k=40)=>{for(let i=0;i<k;i++)await new Promise(r=>setImmediate(r));};
const espera=ms=>new Promise(r=>setTimeout(r,ms));
function entorno({resumen=true}={}){
 const {window,document}=parseHTML('<html><body><div id="modals"></div><div id="modal2"></div><div id="toasts"></div></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._valor??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._valor=String(v);}});
 const t={llamadas:[],toasts:[],preguntas:[],archivos:new Map(),res:new Map()};
 const rec=(k,o={})=>({titular:'PERSONA FICTICIA '+k,cuenta:'12345678'+String(k).padStart(2,'0'),mask:String(k).padStart(4,'0'),fecha:'2026-12-04',importe:1000+k,estado:'EXITOSO',folio:'REF'+k,trabajador_id:'W'+k,seleccionado:true,...o});
 const ctx={empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,concepto:'TODOS'};
 // Dos originales leídos sin registrar (uno global de 3 operaciones, uno individual) y uno ya registrado.
 t.archivos.set('A1',{id:'A1',obra_id:'O',nombre:'GLOBAL_S36.pdf',estado:'LEIDO',revision:4,contexto:ctx,sha256:'a'.repeat(64),ruta:'r/A1',created_at:'2026-12-04T18:34:41Z',propuesta:{tipo:'GLOBAL',lector_version:core.LECTOR_VERSION,records:[rec(1),rec(2),rec(3,{trabajador_id:null,seleccionado:false})],paginas:[]}});
 t.archivos.set('A2',{id:'A2',obra_id:'O',nombre:'INDIVIDUAL_7.pdf',estado:'LEIDO',revision:3,contexto:ctx,sha256:'b'.repeat(64),ruta:'r/A2',created_at:'2026-12-04T18:34:30Z',propuesta:{tipo:'INDIVIDUAL',lector_version:core.LECTOR_VERSION,records:[rec(7)],paginas:[]}});
 t.archivos.set('A3',{id:'A3',obra_id:'O',nombre:'INDIVIDUAL_9.pdf',estado:'APLICADO',revision:6,contexto:ctx,sha256:'c'.repeat(64),ruta:'r/A3',created_at:'2026-12-03T18:00:00Z',propuesta:{tipo:'INDIVIDUAL',lector_version:core.LECTOR_VERSION,records:[rec(9)],paginas:[]}});
 t.res.set('A3:1',{archivo_id:'A3',fila:1,estado:'CONCILIADO',pago_id:'P9',resultado:{fila:1,estado:'CONCILIADO'}});
 // Registrado + una rechazada por el banco: el servidor (20261208160000) lo marca pendiente=false; no debe listarse para siempre.
 t.archivos.set('A4',{id:'A4',obra_id:'O',nombre:'INDIVIDUAL_10.pdf',estado:'PARCIAL',revision:5,contexto:ctx,sha256:'d'.repeat(64),ruta:'r/A4',created_at:'2026-12-02T18:00:00Z',propuesta:{tipo:'INDIVIDUAL',lector_version:core.LECTOR_VERSION,records:[rec(10),rec(11,{estado:'RECHAZADO'})],paginas:[]}});
 t.res.set('A4:1',{archivo_id:'A4',fila:1,estado:'CONCILIADO',pago_id:'P10',resultado:{fila:1,estado:'CONCILIADO'}});
 const resoluciones=id=>[...t.res.values()].filter(r=>r.archivo_id===id);
 const fila=(a,i)=>{const r=a.propuesta.records[i-1],hecha=t.res.get(a.id+':'+i);return{fila:i,huella:'H'+a.id+i,trabajador_id:r.trabajador_id,estado:hecha?'YA_CONCILIADO':r.trabajador_id&&r.estado==='EXITOSO'?'LISTO':'IDENTIDAD_POR_REVISAR',
  fuente:r.trabajador_id?{clave:'OB'+i,nombre:r.titular,semana:36,concepto:'NOMINA',desde:'2026-11-30',hasta:'2026-12-06',periodicidad:'SEMANAL'}:null,opciones:[],cheques:[],pagos_similares:[],saldo_antes:r.importe,accion_cheque:'NINGUNA'};};
 const resumenFilas=()=>[...t.archivos.values()].filter(a=>!a.padre_id).map(a=>{const rs=resoluciones(a.id);return{id:a.id,nombre:a.nombre,estado:a.estado,created_at:a.created_at,tipo:a.propuesta?.tipo,
  operaciones:(a.propuesta?.records||[]).length,asociadas:(a.propuesta?.records||[]).filter(r=>r.trabajador_id).length,registradas:rs.filter(r=>r.pago_id).length,finales:rs.length,exitosas:(a.propuesta?.records||[]).filter(r=>r.estado==='EXITOSO').length,
  exitosas_sin_registrar:(a.propuesta?.records||[]).filter((r,i)=>r.estado==='EXITOSO'&&!rs.some(z=>z.fila===i+1&&z.pago_id)).length};}).map(x=>({...x,pendiente:x.estado!=='ERROR'&&x.exitosas_sin_registrar>0}));
 const rpc=async(fn,{p_accion:a,p_datos:j}={})=>{t.llamadas.push({fn,a,j});await new Promise(r=>setImmediate(r));
  if(fn==='control_importacion_pendientes'){if(!resumen)return{error:{code:'PGRST202',message:'Could not find the function'}};const f=resumenFilas();
   return{data:{filas:f,totales:{archivos:f.length,pendientes:f.filter(x=>x.pendiente).length}}};}
  if(fn==='control_importacion_contexto'){
   if(a==='CONTEXTO')return{data:{empresa_codigo:'PLATINUM',puede_importar:true,puede_conciliar:true,totales:{personas:3}}};
   if(a==='PERSONAS')return{data:{filas:[{id:'W1',nombre:'PERSONA FICTICIA 1'},{id:'W2',nombre:'PERSONA FICTICIA 2'},{id:'W7',nombre:'PERSONA FICTICIA 7'}],siguiente:null}};
   if(a==='ARCHIVOS')return{data:{filas:[...t.archivos.values()].filter(x=>!x.padre_id).map(x=>({id:x.id,nombre:x.nombre,estado:x.estado,revision:x.revision,contexto:x.contexto,created_at:x.created_at})),siguiente:null}};
   if(a==='ANTERIORES')return{data:{filas:[],siguiente:null}};if(a==='FUENTES')return{data:{fuentes:[],semanas:[36]}};}
  if(fn==='control_importacion_bancaria'){
   if(a==='INICIAR'){const ex=[...t.archivos.values()].find(x=>x.sha256===j.sha256);if(ex)return{data:structuredClone(ex)};
    const x={id:'N'+t.archivos.size,obra_id:j.obra_id,nombre:j.nombre,sha256:j.sha256,ruta:'r/N',estado:'SUBIENDO',revision:1,contexto:j.contexto,created_at:'2026-12-08T19:00:00Z',propuesta:{}};t.archivos.set(x.id,x);return{data:structuredClone(x)};}
   const x=t.archivos.get(j.archivo_id);
   if(a==='ARCHIVADO'){x.estado='ARCHIVADO';x.revision++;return{data:structuredClone(x)};}
   if(a==='PROPUESTA'){x.propuesta=structuredClone(j.propuesta);x.estado='LEIDO';x.revision++;return{data:structuredClone(x)};}
   if(a==='ERROR'){x.estado='ERROR';x.error=j.error;x.revision++;return{data:structuredClone(x)};}
   if(a==='ABRIR')return{data:{...structuredClone(x),resoluciones:structuredClone(resoluciones(x.id))}};
   if(a==='PREVISUALIZAR'&&t.fallaPrevia===x.id){t.fallaPrevia=null;x.revision++;return{error:{message:'La lectura cambió en otra sesión; actualiza el archivo'}};}
   if(a==='PREVISUALIZAR'){const tot=x.propuesta.records.length,d=Math.max(1,j.desde||1),h=Math.min(tot,j.hasta||tot);const filas=[];for(let i=d;i<=h;i++)filas.push(fila(x,i));return{data:{archivo_id:x.id,revision:x.revision,filas,total:tot,desde:d,hasta:h}};}
   if(a==='CONFIRMAR'){let rep=true;const out=j.confirmaciones.map(c=>{const k=x.id+':'+c.fila;if(t.res.has(k))return{...t.res.get(k).resultado};rep=false;
     const rr={fila:c.fila,estado:'CONCILIADO',pago_id:'P'+x.id+c.fila,conciliado:true};t.res.set(k,{archivo_id:x.id,fila:c.fila,estado:'CONCILIADO',pago_id:rr.pago_id,resultado:rr});return rr;});
    const todas=x.propuesta.records.every((_,i)=>t.res.has(x.id+':'+(i+1)));x.estado=todas?'APLICADO':'PARCIAL';x.revision++;return{data:{archivo_id:x.id,revision:x.revision,estado:x.estado,resultados:out,repetido:rep,errores:0}};}
  }
  if(fn==='control_periodos_nomina')return{data:{periodos:[],estricto:false}};
  return{error:{code:'PGRST202',message:'RPC no simulada '+fn}};};
 const pdfTexto=k=>`Cuenta de retiro: 0000000001 Cuenta de depósito: 12345678${String(k).padStart(2,'0')} Titular de la cuenta: EMPRESA FICTICIA SA DE CV Titular de la cuenta: PERSONA FICTICIA ${k} Importe de la operación: 1,0${String(k).padStart(2,'0')}.00 MXP Fecha de aplicación: 04/12/2026 Estado: Operado Folio: REF00${k}0000 Clave de rastreo: 0026000000000000${k}`;
 const box={window:null,document,console,Date,Number,String,Array,Object,Map,Set,Promise,Error,Math,JSON,Uint8Array,setTimeout,clearTimeout,setImmediate,
  File:class{constructor(p,name,o){this.name=name;this.type=o?.type;this._b=Buffer.from(p.map(x=>typeof x==='string'?x:Buffer.from(x)).reduce((a,b)=>Buffer.concat([Buffer.from(a),Buffer.from(b)]),Buffer.alloc(0)));this.size=this._b.length;}async arrayBuffer(){return this._b.buffer.slice(this._b.byteOffset,this._b.byteOffset+this._b.length);}},
  USER:{id:'U'},OBRA:{id:'O',empresa_codigo:'PLATINUM'},OBRAS:[{id:'O',nombre:'CENTRO SINTÉTICO',empresa_codigo:'PLATINUM'}],EMPRESAS:{PLATINUM:{corto:'PLATINUM'}},
  empresaDeObra:o=>o.empresa_codigo,semObra:()=>37,today:()=>'2026-12-08',$:id=>document.getElementById(id),esc:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money:x=>Number(x).toFixed(2),
  modal:html=>{document.getElementById('modals').innerHTML=html;},modal2:html=>{document.getElementById('modal2').innerHTML=html;},closeModal:()=>{document.getElementById('modals').innerHTML='';},closeModal2:()=>{document.getElementById('modal2').innerHTML='';},
  ctrlTabla:(heads,rows,vacio)=>'<table><tbody>'+(rows.length?rows.join(''):'<tr><td>'+vacio+'</td></tr>')+'</tbody></table>',toast:(m,k)=>t.toasts.push([m,k]),markWrite:()=>{},confirm:x=>{t.preguntas.push(x);return true;},
  PLATINUM_CONCILIADOR_CORE:core,PLATINUM_BANCO_HISTORICO:api,parsePagoGlobal:()=>[],parsePagoIndividual:()=>[],IA_FN:{extract:'IA'},iaLlamar:async()=>({ok:false,error:'Sin lector complementario en la prueba'}),
  sha256Hex:async b=>crypto.createHash('sha256').update(Buffer.from(b)).digest('hex'),
  sb:{rpc,storage:{from:()=>({upload:async()=>({}),download:async()=>({error:{message:'no'}})})}},
  pdfjsLib:{getDocument:({data})=>({promise:Promise.resolve({numPages:1,getPage:async()=>({getTextContent:async()=>({items:[{str:pdfTexto(Number(Buffer.from(data).toString().match(/K(\d+)/)?.[1]||5))}]})}),destroy:async()=>{}})})}};
 box.window=box;vm.createContext(Object.assign(box,require('./soporte_semana_operativa.cjs')));vm.runInContext(fs.readFileSync(__dirname+'/../frontend/modulos/79-importacion-bancaria-interfaz.js','utf8'),box);
 const q=s=>document.querySelector('#modals '+s);
 return{t,box,document,window,q};
}
(async()=>{
 // ---- 1) Contexto que se aplica solo, selector estable, avance real y pendientes.
 let e=entorno();const {t,box,q,window}=e;
 await box.PLATINUM_IMPORTACION_BANCARIA.abrir({obra_id:'O',semana:36,anio:2026});await tick();await espera(30);await tick();
 const input=q('[data-bh-files]');ok(input&&!input.disabled,'Selector de archivos visible y habilitado');
 const opciones=[...q('[data-bh-archivo]').querySelectorAll('option')].map(o=>o.textContent);
 ok(opciones.some(x=>/GLOBAL_S36\.pdf · Leído · 0 de 3 registradas/.test(x))&&opciones.some(x=>/INDIVIDUAL_9\.pdf · Registrado · 1 de 1/.test(x)),'«Continuar archivo archivado» muestra el avance real (0 de 3 registradas / Registrado)');
 ok(/Originales con transferencias exitosas sin registrar: 2 · 4 operación/.test(q('[data-bh-pendientes]').textContent),'Panel de pendientes: 2 originales, 4 operaciones sin registrar');
 ok(!q('[data-bh-pendiente="A4"]')&&opciones.some(x=>/INDIVIDUAL_10\.pdf · Registrado · 1 de 2.*1 rechazada/.test(x)),'Registrada + rechazada por el banco: no queda pendiente y la rechazada se explica aparte');
 // Cambiar la semana: el selector se deshabilita con motivo visible y el contexto se aplica solo.
 const ctxAntes=t.llamadas.filter(x=>x.a==='CONTEXTO').length;
 q('[data-bh-semana]').value='35';q('[data-bh-semana]').dispatchEvent(new window.Event('change',{bubbles:true}));await tick();
 ok(q('[data-bh-files]').disabled&&/Actualizando el contexto/.test(q('[data-bh-files-estado]').textContent),'Mientras se actualiza el contexto el motivo es visible');
 await espera(420);await tick();await espera(20);await tick();
 eq(t.llamadas.filter(x=>x.a==='CONTEXTO').length,ctxAntes+1,'El contexto se volvió a cargar solo (sin pulsar «Cargar contexto y archivos»)');
 eq(t.llamadas.filter(x=>x.a==='CONTEXTO').at(-1).j.anio,2026,'Con el mismo año');ok(!q('[data-bh-files]').disabled,'El selector de archivos vuelve a estar habilitado');
 ok(q('[data-bh-files]')===e.document.querySelector('#modals [data-bh-files]'),'Selector presente');
 const estable=q('[data-bh-files]');await box.PLATINUM_IMPORTACION_BANCARIA;e.document.querySelector('#modals [data-bh="contexto"]').click();await tick();await espera(20);await tick();
 ok(q('[data-bh-files]')===estable,'El mismo elemento <input type=file> se conserva tras recargar secciones (un diálogo abierto no queda huérfano)');
 // Elegir un original tras cambiar el contexto ya no falla en el navegador.
 q('[data-bh-archivo]').value='A2';q('[data-bh-archivo]').dispatchEvent(new window.Event('change',{bubbles:true}));await tick(80);
 ok(t.llamadas.some(x=>x.a==='ABRIR'&&x.j.archivo_id==='A2'),'Elegir un original llega al servidor (ABRIR)');
 ok(/INDIVIDUAL_7\.pdf/.test(q('[data-bh-lectura]').textContent),'El original abierto muestra su lectura');
 ok(/Trabajador identificado · sin registrar/.test(q('[data-bh-etapa="0"]').textContent),'Etapa separada: trabajador identificado, aún sin registrar');
 // Registrar lo listo en los originales pendientes (recuperación de LEÍDOS).
 const confirmarAntes=t.llamadas.filter(x=>x.a==='CONFIRMAR').length;
 // Una confirmación en vuelo de otra pestaña cambia la revisión de A1 mientras el recorrido arma su vista previa.
 t.fallaPrevia='A1';
 e.document.querySelector('#modals [data-bh="pendientes-lote"]').click();await tick(400);await espera(30);await tick(200);
 ok(t.preguntas.some(x=>/Se abrirán 2 original/.test(x)&&/No se envía dinero al banco/.test(x)),'Confirmación explícita antes de registrar en lote');
 const conf=t.llamadas.filter(x=>x.a==='CONFIRMAR').slice(confirmarAntes);
 ok(t.fallaPrevia===null&&t.llamadas.map(x=>x.a+':'+(x.j?.archivo_id||'')).join(',').includes('ABRIR:A1,PREVISUALIZAR:A1,ABRIR:A1,PREVISUALIZAR:A1,CONFIRMAR:A1'),'Vista previa fallida por cambio de revisión: el recorrido reabre el original una vez, rehace la vista previa y registra');
 eq(conf.map(x=>[x.j.archivo_id,x.j.confirmaciones.map(c=>c.fila)]).sort(),[['A1',[1,2]],['A2',[1]]],'Sólo las operaciones listas: A1 filas 1 y 2 (la 3 sin trabajador queda fuera) y A2 fila 1');
 const panel=q('[data-bh-pendientes]').textContent;
 ok(/2 de 2 original/.test(panel)&&/registradas 3/.test(panel),'Avance del recorrido: 2 de 2 originales, 3 registradas');
 ok(/Por revisar \(identidad, ciclo o vínculo\): 1/.test(panel),'La operación sin trabajador queda por revisar con su causa');
 ok(/Originales con transferencias exitosas sin registrar: 1 · 1 operación/.test(panel),'Tras registrar, sólo queda pendiente la operación sin trabajador');
 ok([...q('[data-bh-archivo]').querySelectorAll('option')].some(o=>/INDIVIDUAL_7\.pdf · Registrado · 1 de 1/.test(o.textContent)),'La etiqueta del original pasa a Registrado');
 ok(t.toasts.some(([m])=>/aparecen en la ficha/.test(m)),'Aviso: los pagos ya aparecen en la ficha');
 // Repetir no duplica: CONFIRMAR responde repetido y no hay nuevas resoluciones.
 const resAntes=t.res.size;await box.PLATINUM_IMPORTACION_BANCARIA;e.document.querySelector('#modals [data-bh="pendientes-lote"]').click();await tick(400);await espera(30);await tick(200);
 eq(t.res.size,resAntes,'Repetir el recorrido no crea resoluciones ni pagos nuevos');
 // ---- 2) Carga con errores por archivo (en la semana de esos pagos: S36, 30/11 al 06/12/2026).
 q('[data-bh-semana]').value='36';q('[data-bh-semana]').dispatchEvent(new window.Event('change',{bubbles:true}));await espera(420);await tick();await espera(20);await tick();
 const fake=(name,size,txt)=>({name,size,type:'application/pdf',arrayBuffer:async()=>new Uint8Array(Buffer.from(txt||'%PDF K5')).buffer});
 const fi=q('[data-bh-files]');Object.defineProperty(fi,'files',{configurable:true,value:[fake('NOTA.txt',10),fake('VACIO.pdf',0),fake('ENORME.pdf',13*1048576),fake('NUEVO_5.pdf',20,'%PDF K5')]});
 fi.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(300);await espera(30);await tick(200);
 const sub=q('[data-bh-subidos]').textContent;
 ok(/Sólo se admiten PDF/.test(sub)&&/El archivo está vacío/.test(sub)&&/pesa 13\.0 MB; el máximo es 12 MB/.test(sub),'Cada archivo rechazado muestra su motivo exacto');
 ok(/NUEVO_5\.pdf/.test(sub)&&/Archivado y leído/.test(sub),'El PDF válido queda archivado y leído en el resultado');
 ok(/3 no se cargaron/.test(q('[data-bh-mensaje]').textContent)&&t.toasts.some(([m,k])=>k==='err'&&/3 archivo/.test(m)),'Mensaje y aviso con el número de archivos no cargados');
 ok(t.llamadas.filter(x=>x.a==='INICIAR').length===1,'Sólo el PDF válido llega a INICIAR');
 // Volver a elegir el mismo original lo reconoce como ya archivado (sin duplicarlo).
 Object.defineProperty(fi,'files',{configurable:true,value:[fake('NUEVO_5.pdf',20,'%PDF K5')]});fi.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(300);await espera(30);await tick(200);
 ok(/Ya estaba archivado/.test(q('[data-bh-subidos]').textContent)&&[...t.archivos.values()].filter(x=>x.nombre==='NUEVO_5.pdf').length===1,'El mismo original no se duplica: se reutiliza su lectura');
 // ---- 3) Servidor sin la función de avance: etiquetas por estado y pendientes por LEIDO.
 e=entorno({resumen:false});await e.box.PLATINUM_IMPORTACION_BANCARIA.abrir({obra_id:'O',semana:36,anio:2026});await tick();await espera(30);await tick();
 const op2=[...e.q('[data-bh-archivo]').querySelectorAll('option')].map(o=>o.textContent);
 ok(op2.some(x=>/GLOBAL_S36\.pdf · LEIDO/.test(x)),'Sin resumen del servidor, se conserva la etiqueta del estado');
 ok(/Originales con transferencias exitosas sin registrar: 2/.test(e.q('[data-bh-pendientes]').textContent),'Sin resumen, los LEIDO cuentan como pendientes');
 console.log(`PASS carga y pendientes bancarios (cliente): ${n} comprobaciones (contexto automático, selector estable, errores por archivo, avance real, registro en lote idempotente, compatibilidad).`);
})().catch(e=>{console.error('FAIL carga y pendientes bancarios:',e.message);process.exit(1);});
