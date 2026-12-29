// Conciliador: lectura NOI fallida, selección y confirmación de cheques, término de una semana pasada, frases de confirmación,
// recibos con error y bandeja de solicitudes. Ejecuta los módulos reales con servidor y pantalla simulados.
'use strict';const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{File}=require('node:buffer'),{parseHTML}=require('linkedom');
const R=path.join(__dirname,'..'),leer=f=>fs.readFileSync(path.join(R,f),'utf8'),copia=x=>JSON.parse(JSON.stringify(x)),espera=async()=>{for(let i=0;i<14;i++)await new Promise(r=>setImmediate(r));};
const esc=v=>String(v??'').replace(/[<>"&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;','&':'&amp;'})[k]),money=v=>Number(v||0).toFixed(2);
function stepper({estado='AUTORIZADO',admin=true,noiOk=true,filas=[],total,permisos={aprobar_cierre:true,escritura:true,admin:true},contexto=null,autorizado_por='otra'}={}){
 const {window,document}=parseHTML('<html><body><div id="modal"></div></body></html>'),$=id=>document.getElementById(id),avisos=[],preguntas=[],rpcs=[],flujo=[];let archivos=[],n=0,paso={paso_actual:1,revision:1};
 window.PLATINUM_CONCILIADOR_CORE=require('../frontend/modulos/58-conciliador-core.js');window.PLATINUM_CONCILIADOR_PERSISTENCIA=require('../frontend/modulos/59-conciliador-persistencia.js');
 const cierre={id:'c',obra_id:'o',semana:39,periodo:'SEMANAL',estado,autorizado_por,snapshot_sha256:'h',snapshot:{items:[]}},saldos=[{id:'s1',vigente:true,cierre_id:'c',saldo:150.5}];
 const resumen={noi:{cero:noiOk,guardado:noiOk,diferencias:0},personas:[]},resp=()=>({obra_id:'o',cierre_id:'c',estado:copia(paso),archivos:copia(archivos),resumen,solo_lectura:!!contexto});
 const sb={rpc:async(_,{p_accion:a,p_datos:j})=>{rpcs.push([a,j]);
  if(a==='ABRIR'||a==='ESTADO')return{data:resp()};if(a==='PASO'){paso={paso_actual:j.paso,revision:paso.revision+1};return{data:copia(paso)};}
  if(a==='ARCHIVO_INICIAR'){const f={id:'f'+(++n),etapa:j.etapa,nombre:j.nombre,mime:j.mime,sha256:j.sha256,ruta:'r'+n,estado:'SUBIENDO',revision:1};archivos.push(f);return{data:copia(f)};}
  if(['ARCHIVO_FINALIZAR','PROPUESTA','ERROR_ARCHIVO'].includes(a)){const f=archivos.find(x=>x.id===j.archivo_id);Object.assign(f,{estado:'LEIDO',revision:f.revision+1});return{data:copia(f)};}
  if(a==='CANDIDATOS')return{data:{filas:copia(filas.slice(j.offset,j.offset+100)),huella:'x',...(total==null?{}:{total})}};
  if(a==='CONFIRMAR_CHEQUES')return{data:{creados:j.ids.length}};return{data:{}};},storage:{from:()=>({upload:async()=>({})})}};
 const dato=()=>({cierre,diagnostico:{filas:[]},pagos:[],versiones:[],saldos,flujo:{}}),flow={tablaSaldos:()=>'',tablaSolicitudes:()=>''};for(const m of ['transicion','leerRecibos','revisarComprobantes','preparar','crearCierre'])flow[m]=async(...a)=>flujo.push([m,...a]);
 const box={window,document,File,USER:{id:'yo'},OBRA:{id:'o',nombre:'CENTRO'},WORKERS:[{estatus:'ACTIVO',periodo_pago:'QUINCENAL'},{estatus:'BAJA',periodo_pago:'SEMANAL'}],periodoPago:w=>w.periodo_pago,sb,$,esc,money,sha256Hex:async b=>crypto.createHash('sha256').update(Buffer.from(b)).digest('hex'),
  ctrlTabla:(h,r)=>'<table><tbody>'+r.join('')+'</tbody></table>',razonSocialEmpresa:()=>'E',empresaDeObra:()=>'P',puedeEditarTrabajador:()=>permisos.escritura!==false,esAdmin:()=>admin,semObra:()=>39,modal:h=>$('modal').innerHTML=h,toast:(m,t)=>avisos.push([m,t]),confirm:m=>{preguntas.push(m);return box.respuesta!==false;},closeModal(){},PLATINUM_FLOWS:flow,Date,console};
 window.PLATINUM_FLOWS=flow;vm.createContext(box);vm.runInContext(leer('frontend/modulos/116-guardado-confirmado.js'),box);vm.runInContext(leer('frontend/modulos/60-conciliador-general-stepper.js'),box);const C=window.PLATINUM_CONCILIADOR,d=dato();
 const abrir=async pasoN=>{const ctx=contexto?{...contexto,detalle:d,expediente:resp(),cierres:[cierre],semana:39}:undefined;await C.mostrarCierre(d,permisos,{contexto:ctx,expediente:ctx?.expediente,paso:pasoN});await espera();};
 return{box,C,$,d,avisos,preguntas,rpcs,flujo,abrir,click:async s=>{const b=document.querySelector(s);assert(b,'Falta '+s);b.click();await espera();},q:s=>document.querySelector(s),todos:s=>[...document.querySelectorAll(s)],texto:s=>document.querySelector(s)?.textContent.replace(/\s+/g,' ').trim()||''};
}
const fila=(i,mas={})=>({obligacion_id:'ob'+i,trabajador_id:'t'+i,numero:i,nombre:'PERSONA '+i,tipo:'NOMINA',importe:100+i/100,neto_pdf:100+i/100,elegible:true,...mas});
(async()=>{let n=0;
 {// Un archivo ilegible no deja el menú bloqueado; uno leído se puede descartar.
  const a=stepper({estado:'BORRADOR',noiOk:false});let ok=false;a.box.ctrlLeerArchivoNOI=async()=>{a.box.window._CTRLNOI=ok?{rows:[{}],hash:'h',lector:'A'}:null;if(ok)a.$('noi-preview').innerHTML='<button id="noi-save">Guardar</button>';};
  await a.abrir(1);const subir=async nombre=>{const f=new File(['x'+nombre],nombre,{type:'text/csv'}),inp=a.$('noi-file');Object.defineProperty(inp,'files',{configurable:true,value:[f]});await inp.onchange();await espera();};
  await subir('malo.csv');assert.equal(a.C.estaCapturando(),false,'La lectura fallida se suelta');assert.match(a.texto('#cg-mensaje'),/no hay una lectura por guardar/);
  ok=true;await subir('bueno.csv');assert.equal(a.C.estaCapturando(),true);await a.click('[data-cg="descartar-noi"]');assert.equal(a.C.estaCapturando(),false);assert.match(a.texto('#cg-mensaje'),/No se guardó nada/);n++;}
 {// Lo que se quita se respeta al repintar; la confirmación dice quién, cuánto y qué falta; los bloques tienen fin.
  const filas=[...Array.from({length:14},(_,i)=>fila(i+1)),fila(15,{elegible:false,motivo:'ESPERAR_CORTE_SABADO'}),...Array.from({length:95},(_,i)=>fila(i+16,{elegible:false,motivo:'CHEQUE_EXISTENTE'}))],a=stepper({filas,total:110});
  await a.abrir(4);assert.match(a.texto('#cg-bloque'),/1 a 100 de 110\. 14 seleccionada\(s\)/);assert.match(a.texto('#cg-candidatos'),/Disponible desde el sábado/);assert.equal(a.q('[data-cg="candidatos-anterior"]').disabled,true);
  const c=a.q('[data-cheque-id="ob2"]');c.checked=false;a.$('cg-candidatos').onchange({target:c});await a.abrir(4);
  assert.equal(a.q('[data-cheque-id="ob2"]').hasAttribute('checked'),false,'La persona quitada sigue quitada');assert.equal(a.q('[data-cheque-id="ob3"]').hasAttribute('checked'),true);assert.match(a.texto('#cg-bloque'),/13 seleccionada/);
  for(const x of a.todos('[data-cheque-id]'))x.checked=x.hasAttribute('checked');a.q('#cg-candidatos').querySelectorAll=s=>a.todos('[data-cheque-id]').filter(x=>!x.disabled&&(!/checked/.test(s)||x.checked));a.box.respuesta=false;await a.click('[data-cg="confirmar-cheques"]');
  const p=a.preguntas.at(-1);assert.match(p,/¿Crear 13 cheque/);assert.match(p,/#1 PERSONA 1 · \$100\.01/);assert.doesNotMatch(p,/PERSONA 2 /);assert.match(p,/… y 1 más/);assert.match(p,/Total: \$1301\.03/);assert.match(p,/Quedan 1 sin marcar/);assert.match(p,/Faltan por revisar 10 obligación/);
  assert(!a.rpcs.some(r=>r[0]==='CONFIRMAR_CHEQUES'),'Sin confirmar no se crea nada');
  await a.click('[data-cg="candidatos-siguiente"]');assert.equal(a.q('[data-cg="candidatos-siguiente"]').disabled,true,'El último bloque no avanza');const antes=a.rpcs.length;await a.click('[data-cg="candidatos-siguiente"]').catch(()=>{});assert.equal(a.rpcs.filter(r=>r[0]==='CANDIDATOS').at(-1)[1].offset,100);assert(a.rpcs.length>=antes);n++;}
 {// Semana pasada autorizada: se termina sin reabrir importes; PAGADO o sin permiso queda en consulta.
  const lect={admin:false,escritura:false,aprobar_cierre:false},ctx={modo:'HISTORICO',solo_lectura:true},seg=x=>({...ctx,seguimiento:{admin:false,escritura:true,aprobar_cierre:true,timbrar:true,pagar:false,autorizo_yo:false,...x}});
  let a=stepper({permisos:lect,contexto:seg()});await a.abrir();assert.equal(a.q('.cg-paso[aria-current]').dataset.paso,'3','Abre donde falta trabajo');assert.match(a.texto('#cg-falta'),/Falta timbrar/);await a.click('[data-cg="timbrado"]');assert.deepEqual(a.flujo.at(-1),['transicion','c','TIMBRADO']);
  assert.equal(a.q('[data-cg="reabrir"]'),null);assert.equal(a.q('[data-cg="eliminar-cierre"]'),null);await a.click('[data-paso="1"]');assert.equal(a.q('[data-cg="preparar"]'),null,'La fotografía no se vuelve a preparar');
  await a.click('[data-paso="4"]');assert.equal(a.q('[data-cg="confirmar-cheques"]'),null,'En una semana pasada no se crean cheques');
  a=stepper({estado:'TIMBRADO',permisos:lect,contexto:seg({timbrar:false,pagar:true})});await a.abrir();assert.match(a.texto('#cg-falta'),/Falta 1 pago por \$150\.50/);await a.click('[data-cg="vincular"]');await a.click('[data-cg="pagado"]');assert.deepEqual(a.flujo.map(x=>x[0]),['revisarComprobantes','transicion']);
  a=stepper({estado:'TIMBRADO',permisos:lect,contexto:seg({timbrar:false,autorizo_yo:true})});await a.abrir();assert.match(a.texto('#cg-falta'),/Tú autorizaste/);assert.equal(a.q('[data-cg="pagado"]'),null);
  a=stepper({estado:'PAGADO',permisos:lect,contexto:ctx});await a.abrir(3);assert.equal(a.q('#cg-falta'),null);assert.equal(a.q('[data-cg="verificar-recibos"]'),null);n++;}
 {// Semana que terminó con pagos aplicados y sin autorizar: se autoriza desde el paso 1 (o se rehace la fotografía); sin acceso total sólo se avisa.
  const lect={admin:false,escritura:false,aprobar_cierre:false},ctx={modo:'HISTORICO',solo_lectura:true},seg={admin:false,escritura:true,aprobar_cierre:true,timbrar:false,pagar:false,autorizo_yo:false};
  let a=stepper({estado:'BORRADOR',permisos:lect,contexto:{...ctx,seguimiento:{...seg,autorizar:true}}});await a.abrir();assert.equal(a.q('.cg-paso[aria-current]').dataset.paso,'1','Abre donde falta autorizar');
  assert.match(a.texto('#conciliador-root,#modal'),/Falta autorizarla \(paso 1\)/);await a.click('[data-cg="autorizar"]');assert.deepEqual(a.flujo.at(-1),['transicion','c','AUTORIZADO']);await a.click('[data-cg="preparar"]');assert.equal(a.flujo.at(-1)[0],'preparar');
  assert.equal(a.q('[data-cg="reabrir"]'),null);await a.click('[data-paso="3"]');assert.equal(a.q('[data-cg="vincular"]'),null,'Sin autorizar no se ofrece vincular');
  a=stepper({estado:'BORRADOR',permisos:lect,contexto:{...ctx,seguimiento:{...seg,aprobar_cierre:false,autorizar:false}}});await a.abrir(1);assert.equal(a.q('[data-cg="autorizar"]'),null);assert.equal(a.q('[data-cg="preparar"]'),null);assert.match(a.texto('#cg-quien-autoriza'),/persona con acceso total/);
  a=stepper({estado:'BORRADOR',permisos:lect,contexto:ctx});await a.abrir(1);assert.equal(a.q('[data-cg="autorizar"]'),null,'Sin conciliación completa sigue en consulta');n++;}
 {// Quien captura sabe a quién avisar; la periodicidad única del centro evita otra ventana.
  let a=stepper({estado:'BORRADOR',admin:false,permisos:{escritura:true,aprobar_cierre:false,admin:false}});await a.abrir(1);assert.match(a.texto('#cg-quien-autoriza'),/persona con acceso total/);assert.equal(a.q('[data-cg="autorizar"]'),null);
  assert.equal(a.C.periodicidadCentro(),'QUINCENAL');a.box.WORKERS.push({estatus:'ACTIVO',periodo_pago:'SEMANAL'});assert.equal(a.C.periodicidadCentro(),null,'Con dos periodicidades se pregunta');n++;}
 {// Flujo financiero: frase, recibos con error en su lugar y bandeja que no rompe el cierre abierto.
  const llamadas=[],avisos=[],vistas=[],abiertos=[];let respuesta='';const cierre={id:'c',obra_id:'o',semana:39,periodo:'SEMANAL',estado:'BORRADOR',total_neto:97972.17,total_trabajadores:42,snapshot:{items:[]}};let sinLeer=[],pagosDet=[];
  const det=()=>({cierre:copia(cierre),flujo:{version_id:'v'},diagnostico:{filas:[]},saldos:[{id:'ob',numero:7,nombre:'PERSONA SIETE',tipo:'NOMINA',saldo:10,vigente:true,cierre_id:'c'}],solicitudes:[],recibos_sin_leer:sinLeer,pagos:pagosDet,cheques:[],aplicaciones:[]});
  const preguntas=[],box={Date,Intl,semanaValida:n=>n>0,crypto:crypto.webcrypto,confirm:m=>{preguntas.push(m);return true;},prompt:m=>{preguntas.push(m);return respuesta;}};box.window=undefined;vm.createContext(box);
  box.PLATINUM_CONCILIADOR_SEMANAL={cierre:async(id,paso)=>{abiertos.push([id,paso]);box.dato=det();box.PLATINUM_FLOWS.cargarContexto(box.dato,{admin:true,escritura:true,aprobar_cierre:true});}};box.PLATINUM_CONCILIADOR={mostrarCierre(){throw Error('No debe abrir otra ventana encima');}};
  box.PLATINUM_RECIBOS_VERIFICACION={procesarCierre:async()=>({ok:1,failed:[{nombre:'#8 PERSONA OCHO',causa:'Sin sello'}]})};vm.runInContext(leer('platinum-workflows.js'),box);
  const sb={rpc:async(_,{p_accion:a,p_datos:j})=>{llamadas.push([a,j]);if(a==='PERMISOS')return{data:{admin:true,escritura:true,aprobar_cierre:true}};if(a==='DETALLE')return{data:det()};
   if(a==='BANDEJA')return{data:{centros:[],solicitudes:[{id:'r1',tipo:'REGULARIZACION',motivo:'Pago del viernes',estado:'PENDIENTE',cierre_origen:'c',obra_id:'o',propuesta:{obligacion_id:'ob',pago_id:'0f0f',importe:10,clave_idempotencia:'zz'}}]}};return{data:{ok:true,cierre_id:'c'}};}};
  const f=box.PLATINUM_FLOWS,flow=n=>llamadas.filter(x=>x[0]===n);f.configure({context:()=>({obra:{id:'o'},workers:[],sb}),$:()=>({value:'fundamento suficiente'}),esc,money,table:(h,r)=>r.join(''),modal:h=>vistas.push(h),toast:(m,t)=>avisos.push([m,t]),go:async()=>{},reload:async()=>{},capture:async(s,p)=>({snapshot:{semana:s,periodo:p}})});
  respuesta='autorizar s40';await f.transicion('c','AUTORIZADO');assert.equal(flow('TRANSICION').length,0);assert.match(avisos.at(-1)[0],/No se hizo ningún cambio: la frase no coincide/);assert.match(preguntas[0],/42 trabajador\(es\) · neto \$97972\.17/);
  respuesta='  autorizar   s39 ';await f.transicion('c','AUTORIZADO');assert.equal(flow('TRANSICION').length,1,'Minúsculas y espacios se aceptan');assert.deepEqual(abiertos.at(-1),['c',2],'Continúa en el paso 2');
  pagosDet=[{estado:'EXITOSO'}];await box.PLATINUM_CONCILIADOR_SEMANAL.cierre('c');await f.transicion('c','AUTORIZADO');assert.deepEqual(abiertos.at(-1),['c',3],'Con comprobantes ya subidos sigue el timbrado');assert.match(avisos.at(-1)[0],/Sigue el paso 3: timbrar/);pagosDet=[];llamadas.splice(llamadas.findLastIndex(x=>x[0]==='TRANSICION'),1);
  respuesta=null;const antes=avisos.length;await f.retirar('x');assert.equal(flow('RETIRAR_APLICACION').length,0);assert.equal(avisos.length,antes,'Cancelar no es un error');
  await box.PLATINUM_CONCILIADOR_SEMANAL.cierre('c');await f.leerRecibos('c');assert.deepEqual(abiertos.at(-1),['c',3]);assert.equal(box.dato._recibos_errores[0].causa,'Sin sello','Los errores se ven en el paso 3');
  sinLeer=[{}];await f.transicion('c','TIMBRADO');assert.equal(flow('TRANSICION').length,1);assert.match(avisos.at(-1)[0],/no se marcó timbrado/);sinLeer=[];
  await f.bandeja(false,true);assert.match(vistas.at(-1),/bandeja\(false,true\)">Mi centro/);f.revisarSolicitud('r1',true);assert.match(vistas.at(-1),/Aplicar \$10\.00 de una transferencia a #7 PERSONA SIETE/);assert.doesNotMatch(vistas.at(-1),/0f0f|zz/);assert.match(vistas.at(-1),/bandeja\(false,true\)/);
  f.comprobantes('ob');assert.match(vistas.at(-1),/PERSONA SIETE/,'El cierre abierto sigue sirviendo después de la bandeja');
  await f.crearCierre({semana:39,periodo:'SEMANAL'});assert.equal(flow('CREAR').at(-1)[1].snapshot.periodo,'SEMANAL');n++;}
 {// Antes de cargar NOI la lista va en orden de número: el servidor la entrega en el orden interno de las personas.
  const a=stepper({estado:'BORRADOR',noiOk:false});a.d.diagnostico.filas=[[125,'C'],[null,'Z'],[9,'A'],[102,'B']].map(([numero,nombre])=>({numero,nombre,tipo:'NOMINA',motor:10,noi:null}));
  await a.abrir(1);assert.deepEqual(a.todos('#cg-panel tr').map(x=>x.querySelectorAll('td')[1]?.textContent).filter(Boolean),['A','B','C','Z']);n++;}
 console.log(`PASS ${n} contratos del Conciliador: lectura, cheques, semana pasada, avisos y solicitudes.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
