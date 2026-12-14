/* Leyenda de control interno en la ficha (14/12/2026). Datos ficticios. Sólo VIP, sólo en el Resumen, junto a
   «Contratista»; fuera de listas, lecturas del centro, exportaciones y respaldos. Arnés tomado de test_padron_ficha_personal. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
const {parseHTML}=require('linkedom');
const {performance}=require('node:perf_hooks');
const dir='frontend/modulos/';
const template=parseHTML(fs.readFileSync('frontend/index.template.html','utf8')).document;
const {window,document}=parseHTML('<html><body>'+template.getElementById('view-trab').outerHTML+'<div id="modals"></div></body></html>');
let focus;
Object.defineProperty(document,'activeElement',{get:()=>focus});
window.HTMLElement.prototype.focus=function(){focus=this;};
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._valor??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option[selected]')?.textContent??this.querySelector('option')?.getAttribute('value')??this.querySelector('option')?.textContent??'';},set(v){this._valor=v;}});
const $=id=>document.getElementById(id),paso=()=>new Promise(r=>setImmediate(r));
const alta={id:'a',obra_id:'A',no_trab:10,nombres:'PERSONA',primer_apellido:'FICTICIA',estatus:'ACTIVO',fecha_alta:'2026-10-01',fecha_baja:null,fecha_reingreso:null,contratista:'CONTRATISTA',puesto:'AYUDANTE',periodo_pago:'SEMANAL',semana_ingreso:'NOMINA 28',turno:'DIURNO',docs:{},updated_at:'2026-11-10T12:00:00Z',eliminado:false};
const w2={...alta,id:'b',no_trab:11,nombres:'SEGUNDA',estatus:'BAJA',fecha_baja:'2026-11-03'};
const futuro={...alta,id:'c',no_trab:12,nombres:'FUTURA',fecha_baja:'2026-11-03',fecha_reingreso:'2026-11-25'};
const traslado={...alta,id:'d',obra_id:'B',no_trab:10,nombres:'TRASLADADA'};
const bdd={trabajadores:[alta,w2,futuro,traslado],documentos:[],pagos:[],cheques:[],cuadrillas:[],historial:[],descuentos:[],vacaciones:[],actas:[],nom035:[]};
let vipActivo=false,editar=true,hold=null,errorTabla='',cero=false,activa='',guardas=0;
const peticiones=[],escrituras=[],toasts=[];
const result=(tabla,cond,ops,col,op,update,from,to)=>{
 peticiones.push({tabla,ops:[...ops],col});
 if(errorTabla===tabla)return {error:{message:'Fallo local simulado'}};
 if(op){
  escrituras.push({op,update,ops:[...ops]});
  if(cero)return {data:[]};
  return {data:[{...alta,...update,id:op==='insert'?'nuevo':ops.find(p=>p[0]==='id')[1],updated_at:'2026-11-10T15:00:00Z'}]};
 }
 return {data:(bdd[tabla]||[]).filter(r=>cond.every(f=>f(r))).slice(from,to+1)};
};
const sb={from(tabla){
 const cond=[],ops=[];let col='',op,update;
 const q={select(x){col=x;return q;},eq(k,v){ops.push([k,v]);cond.push(r=>r[k]===v);return q;},in(k,vs){cond.push(r=>vs.includes(r[k]));return q;},or(){return q;},order(){return q;},limit(){return q;},
  update(d){op='update';update=d;return q;},insert(d){op='insert';update=d;return q;},
  range(a,b){const pausa=hold?.(tabla,ops);return Promise.resolve(pausa).then(()=>result(tabla,cond,ops,col,op,update,a,b));},
  then(resolve,reject){return q.range(0,999).then(resolve,reject);}};
 return q;
},rpc:async(nombre,args)=>{
 if(nombre!=='control_expediente_documental')return {data:{encontrado:false}};
 peticiones.push({tabla:'rpc:'+nombre,ops:[],args});
 if(errorTabla==='expediente')return {error:{message:'Fallo local simulado'}};
 const d=args.p_datos;
 return {data:{obra_id:d.obra_id,trabajador_id:d.trabajador_id,documentos:[],siguiente:null,acuses:[],acuses_completos:true,conteos:{recibos_pdf:0,cfdi_xml:0,acuses:0},
  semanas_recibo:[],semanas_xml:[],cierres:[],centro_con_cierres:false,pendientes_archivo:[],revision:[],hoy:'2026-11-10'}};
}};
class FechaPrueba extends Date {
 constructor(...args){super(...(args.length?args:[2026,10,10,12]));}
 static now(){return new FechaPrueba().getTime();}
}
const c={window,document,$,performance,TextEncoder,Date:FechaPrueba,console,setTimeout,clearTimeout,sb,WORKERS:[alta,w2,futuro].map(({docs,...w})=>({...w})),DOCSX:[],ALTAS_CORTAS:[],CHEQUES:[],PAGOS:[],DESC:[],VAC:[],ACTAS:[],NOM:[],SUELDOSINT:[],CUADS:[],CONTRATISTAS:[],
 OBRA:{id:'A',nombre:'CENTRO A',empresa_codigo:'PLATINUM'},OBRA_CARGA_COMPLETA:false,OBRA_DATOS_ID:'A',OBRA_LECTURA_VERIFICADA:null,OBRAS:[{id:'A',nombre:'CENTRO A',empresa_codigo:'PLATINUM'},{id:'B',nombre:'CENTRO B',empresa_codigo:'JIRE'}],
 USER:{id:'u',email:'prueba@example.test'},EMPRESA_ACTIVA:'PLATINUM',NAV_STEP:'trabajadores',VIEW:'trab',NAV_MENU_ACCION:null,OBRA_APERTURA_HERRAMIENTAS:null,
 SORT:{k:'no_trab',asc:true},DOCS:['INE'],MOTIVOS_BAJA:['RENUNCIA'],EMPRESAS:{PLATINUM:{corto:'PLATINUM'}},
 esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),fmtD:v=>v||'',money:n=>Number(n||0).toFixed(2),fullName:w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' '),today:()=>'2026-11-10',
 esVip:()=>vipActivo,esAdmin:()=>false,puedeEditarTrabajador:()=>editar,razonSocialEmpresa:()=> 'EMPRESA FICTICIA',logoEmpresa:()=>'',empresaDeObra:o=>o.empresa_codigo,obrasEmpresa:e=>c.OBRAS.filter(o=>o.empresa_codigo===e),
 catalogoPuestos:()=>['AYUDANTE'],cuadsDe:()=>[],cuadLider:()=>'',docsOk:()=>0,isoWeek:()=>33,weekBounds:()=>['2026-11-09','2026-11-15'],periodoPago:w=>w.periodo_pago,rpDe:()=> 'RP FICTICIO',tieneRPpropio:()=>false,
 saldoVac:()=>({saldo:0,derecho:12,anios:0}),fueraHoy:()=>null,esReciboPdf:()=>false,esCfdiXml:()=>false,normSem:s=>String(s||'').replace(/\D/g,''),bankFromClabe:()=> 'BBVA',
 toast:m=>toasts.push(m),confirm:()=>true,markWrite(){},refreshCounts(){},actualizarFiltrosPadron(){},navPuedeCambiar:()=>true,navSeguirModal(){},
 modal:(h,cl='')=>$('modals').innerHTML='<div class="overlay"><div class="modal '+cl+'">'+h+'</div></div>',
 modal2:(h,cl='')=>$('modals').insertAdjacentHTML('beforeend','<div class="overlay"><div class="modal '+cl+'">'+h+'</div></div>'),
 closeModal:()=>{const volver=window.PLATINUM_FICHA?.antesCerrar();$('modals').innerHTML='';volver?.();},closeModal2:()=>{$('modals').lastElementChild.remove();},
 loadObraData:async()=>{guardas++;return true;},formValidarSesion:async()=>true
};
function cargar(nombre,seleccion){
 const js=fs.readFileSync(dir+nombre,'utf8');
 if(!seleccion){vm.runInContext(js,c);return;}
 const ast=acorn.parse(js,{ecmaVersion:'latest'}).body;
 const codigo=ast.filter(n=>n.type==='FunctionDeclaration'&&seleccion.includes(n.id.name)||n.type==='VariableDeclaration'&&n.declarations.some(d=>seleccion.includes(d.id.name))).map(n=>js.slice(n.start,n.end)).join('\n');
 vm.runInContext(codigo,c);
}
vm.createContext(require('./soporte_puestos_vistas.cjs').instalar(c)||c);
cargar('00-configuracion-utilidades.js',['RX','isoADMY','dmyAiso','edad','fetchAllRows']);
cargar('01-sesion-centros-sincronizacion.js',['conCentroCompleto']);
cargar('03-navegacion-presentacion.js',['sbGo']);
require('./soporte_contratos_campos.cjs').instalar(c);
cargar('04-padron-expedientes.js');
cargar('05-alta-edicion.js');
cargar('06-movimientos-historial.js',['doReactivar','saveReingreso','consultaHistorialTrabajador']);
c.formValidarSesion=async()=>true;
cargar('64-datos-centro-en-vivo.js');
cargar('69-personal-lecturas.js');
cargar('70-padron-movimientos.js');
cargar('71-ficha-personal.js');
cargar('104-leyenda-interna.js');
const LEY='trabajadores_leyenda_interna';
const leyendas=new Map([['a',{leyenda:'ETIQUETA FICTICIA - OBRA',actualizado_por:null,updated_at:'2026-12-14T10:00:00Z'}]]);
const lecturas=[],cambios=[];let falloLey=false,pausaLey=null;
const sbBase=sb.from;
sb.from=tabla=>{
 if(tabla!==LEY)return sbBase(tabla);
 const ops=[];let op=null,fila=null;
 const ejecutar=async()=>{
  if(op==='upsert'){cambios.push({op,fila:{...fila}});const r={leyenda:fila.leyenda.trim(),actualizado_por:'vip@example.test',updated_at:'2026-12-14T11:00:00Z'};leyendas.set(fila.trabajador_id,r);return {data:[r]};}
  if(op==='delete'){const id=ops.find(p=>p[0]==='trabajador_id')[1];cambios.push({op,id});leyendas.delete(id);return {data:null};}
  const id=ops.find(p=>p[0]==='trabajador_id')?.[1];lecturas.push(id);
  if(pausaLey)await pausaLey(id);
  if(falloLey)return {error:{message:'Fallo local simulado'}};
  return {data:leyendas.has(id)?[{...leyendas.get(id)}]:[]};
 };
 const q={select(){return q;},eq(k,v){ops.push([k,v]);return q;},limit(){return q;},
  upsert(d,o){assert.equal(o?.onConflict,'trabajador_id');op='upsert';fila=d;return q;},delete(){op='delete';return q;},
  then(res,rej){return ejecutar().then(res,rej);}};
 return q;
};
const L=()=>[...$('ficha-panel-cuerpo').querySelectorAll('[data-leyenda-interna]')];
const esperar=async(n=6)=>{for(let i=0;i<n;i++)await paso();};
const ir=clave=>$('ficha-personal').querySelector('.ficha-personal-nav').onclick({target:$('ficha-personal').querySelector('[data-ficha-seccion="'+clave+'"]')});
(async()=>{
 // 1. Quien no es VIP: ni consulta ni recuadro.
 await c.openDetail('a');await esperar();
 assert.equal($('ficha-panel-titulo').textContent,'Resumen');
 assert.equal(L().length,0,'Sin VIP no se pinta la leyenda');
 assert.equal(lecturas.length,0,'Sin VIP no se consulta la tabla de leyendas');
 c.closeModal();
 // 2. VIP: una sola leyenda, justo después de «Contratista», con el texto tal cual, aunque el Resumen se pinte 3 veces.
 vipActivo=true;
 await c.openDetail('a');await esperar();
 assert.equal(L().length,1,'Una sola leyenda pese a los repintados del Resumen');
 const el=L()[0];
 assert.equal(el.previousElementSibling.querySelector('dt').textContent,'Contratista','Va justo después de Contratista');
 assert.equal(el.closest('section.worker-block').querySelector('h3').textContent,'Relación laboral','Primer apartado del Resumen');
 assert.equal(el.querySelector('dt').textContent,'Control interno');
 assert.equal(el.querySelector('[data-li-valor]').textContent,'ETIQUETA FICTICIA - OBRA','Texto copiado tal cual');
 assert.match(el.textContent,/SOLO VIP/);
 assert.equal(new Set(lecturas).size,1,'Una consulta por trabajador');const consultas=lecturas.length;
 // 3. Otras secciones de la ficha no la muestran; al volver al Resumen reaparece sin volver a consultar.
 for(const s of ['identidad','contratacion','nomina','historial']){ir(s);await esperar();
  assert.equal(L().length,0,'No aparece en '+s);assert(!$('ficha-panel-cuerpo').textContent.includes('ETIQUETA FICTICIA'),'Texto ausente en '+s);}
 ir('resumen');await esperar();
 assert.equal(L().length,1);assert.equal(lecturas.length,consultas,'Reutiliza la consulta reciente');
 // 4. No entra en el padrón ni en el objeto del trabajador.
 c.closeModal();c.renderTable();
 assert(!$('tbody').textContent.includes('ETIQUETA FICTICIA'),'La lista del padrón no muestra la leyenda');
 assert(c.WORKERS.every(w=>!JSON.stringify(w).includes('ETIQUETA')),'La leyenda no se copia al trabajador');
 // 5. Trabajador sin leyenda: «Sin leyenda» y alta desde la ficha.
 await c.openDetail('b');await esperar();
 assert.equal(L().length,1);assert.match(L()[0].textContent,/Sin leyenda/);
 L()[0].querySelector('[data-li-editar]').onclick();
 const input=L()[0].querySelector('[data-li-texto]');assert(input,'Abre el campo de captura');assert.equal(input.getAttribute('maxlength'),'120');
 assert(!L()[0].querySelector('[data-li-quitar]'),'Sin leyenda no hay «Quitar»');
 input.value='   ';L()[0].querySelector('[data-li-guardar]').onclick();await esperar();
 assert.equal(cambios.length,0,'Vacía no se guarda');assert.match(toasts.at(-1),/Escribe la leyenda/);
 input.value='  NUEVA - FICTICIA  ';await L()[0].querySelector('[data-li-guardar]').onclick();await esperar();
 assert.deepEqual(cambios.at(-1),{op:'upsert',fila:{trabajador_id:'b',leyenda:'NUEVA - FICTICIA'}},'Guarda sólo trabajador y texto; el sello lo pone el servidor');
 assert.equal(L()[0].querySelector('[data-li-valor]').textContent,'NUEVA - FICTICIA');
 assert.match(L()[0].textContent,/Última edición: vip@example\.test/);
 // 6. Cancelar no escribe; Quitar borra.
 L()[0].querySelector('[data-li-editar]').onclick();L()[0].querySelector('[data-li-cancelar]').onclick();
 assert.equal(cambios.length,1);assert.equal(L()[0].querySelector('[data-li-valor]').textContent,'NUEVA - FICTICIA');
 L()[0].querySelector('[data-li-editar]').onclick();await L()[0].querySelector('[data-li-quitar]').onclick();await esperar();
 assert.deepEqual(cambios.at(-1),{op:'delete',id:'b'});assert.match(L()[0].textContent,/Sin leyenda/);
 c.closeModal();
 // 7. Error de lectura: se dice, no se inventa; «Reintentar» vuelve a consultar.
 window.PLATINUM_LEYENDA_INTERNA.olvidar();falloLey=true;
 await c.openDetail('a');await esperar();
 assert.match(L()[0].textContent,/No se pudo consultar la leyenda interna/);assert(!L()[0].querySelector('[data-li-valor]'));
 falloLey=false;await L()[0].querySelector('[data-li-reintentar]').onclick();await esperar();
 assert.equal(L()[0].querySelector('[data-li-valor]').textContent,'ETIQUETA FICTICIA - OBRA');
 c.closeModal();
 // 8. Respuesta tardía de otra ficha: se descarta.
 window.PLATINUM_LEYENDA_INTERNA.olvidar();let soltar;pausaLey=id=>id==='a'?new Promise(r=>soltar=r):null;
 const abre=c.openDetail('a',undefined,{ids:['a','b']});await esperar(3);
 $('ficha-siguiente').onclick();await esperar();pausaLey=null;
 assert.match($('ficha-personal-titulo').textContent,/SEGUNDA/);
 soltar();await abre;await esperar();
 assert.equal(L().length,1,'Sólo la leyenda de la ficha visible');assert.match(L()[0].textContent,/Sin leyenda/);assert(!$('ficha-panel-cuerpo').textContent.includes('ETIQUETA FICTICIA'));
 c.closeModal();
 // 9. Al perder VIP, nada se pinta aunque haya caché.
 vipActivo=false;await c.openDetail('a');await esperar();assert.equal(L().length,0);c.closeModal();
 // 10. Fuera de toda otra parte: la tabla sólo se nombra en su módulo (ni sincronización, ni respaldos, ni exportaciones).
 const mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
 assert(mods.includes('frontend/modulos/104-leyenda-interna.js'));
 const nombran=mods.filter(m=>fs.readFileSync(m,'utf8').includes(LEY));
 assert.deepEqual(nombran,['frontend/modulos/104-leyenda-interna.js'],'Sólo el módulo de la ficha usa la tabla');
 const ficha=fs.readFileSync(dir+'71-ficha-personal.js','utf8');
 assert.equal((ficha.match(/leyenda\(/g)||[]).length,3,'Se coloca tras los tres pintados del Resumen');
 console.log('PASS leyenda interna: sólo VIP, sólo Resumen junto a Contratista, una sola tras repintados, sin consultas para no VIP, fuera del padrón y de otras secciones, alta/cancelar/quitar, error y reintento, respuesta tardía descartada, tabla aislada');
})().catch(e=>{console.error(e.stack,toasts);process.exitCode=1;});
