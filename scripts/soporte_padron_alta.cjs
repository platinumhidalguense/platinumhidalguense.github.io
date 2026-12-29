// Arnés local del padrón y del alta: plantilla real, módulos reales 04/05/64/69/70/71, Supabase simulado en memoria y
// datos ficticios. Ninguna petición de red: cada lectura/escritura queda registrada en `peticiones`/`escrituras`.
const fs=require('node:fs'),vm=require('node:vm'),acorn=require('acorn');
const {parseHTML}=require('linkedom');
const {performance}=require('node:perf_hooks');
exports.crear=({trabajadores=[],obras,cfg={},hoy='2026-11-10'}={})=>{
 const dir='frontend/modulos/';
 const template=parseHTML(fs.readFileSync('frontend/index.template.html','utf8')).document;
 const {window,document}=parseHTML('<html><body>'+template.getElementById('view-trab').outerHTML+'<div id="modals"></div></body></html>');
 let foco;
 Object.defineProperty(document,'activeElement',{get:()=>foco});
 window.HTMLElement.prototype.focus=function(){foco=this;};
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._valor??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option[selected]')?.textContent??this.querySelector('option')?.getAttribute('value')??this.querySelector('option')?.textContent??'';},set(v){this._valor=v;}});
 const $=id=>document.getElementById(id),paso=()=>new Promise(r=>setImmediate(r));
 const estado={editar:true,hold:null,cero:false,error:null};
 const peticiones=[],escrituras=[],toasts=[];
 const bdd={trabajadores,documentos:[],pagos:[],cheques:[],cuadrillas:[],historial:[],descuentos:[],vacaciones:[],actas:[],nom035:[]};
 const result=(tabla,cond,ops,col,op,update,from,to)=>{
  peticiones.push({tabla,ops:[...ops],col,op});
  if(estado.error)return {error:{message:estado.error}};
  if(op){
   escrituras.push({tabla,op,update:structuredClone(update),ops:[...ops]});
   if(estado.cero)return {data:[]};
   const base=op==='insert'?{}:bdd.trabajadores.find(r=>r.id===ops.find(p=>p[0]==='id')?.[1])||{};
   return {data:[{...base,...update,id:op==='insert'?'nuevo-'+escrituras.length:ops.find(p=>p[0]==='id')[1],updated_at:'2026-11-10T15:00:00Z'}]};
  }
  return {data:(bdd[tabla]||[]).filter(r=>cond.every(f=>f(r))).slice(from,to+1)};
 };
 const sb={from(tabla){
  const cond=[],ops=[];let col='',op,update;
  const q={select(x){col=x;return q;},eq(k,v){ops.push([k,v]);cond.push(r=>r[k]===v);return q;},in(k,vs){cond.push(r=>vs.includes(r[k]));return q;},or(){return q;},order(){return q;},limit(){return q;},
   update(d){op='update';update=d;return q;},insert(d){op='insert';update=d;return q;},
   range(a,b){const pausa=estado.hold?.(tabla,ops,op);return Promise.resolve(pausa).then(()=>result(tabla,cond,ops,col,op,update,a,b));},
   maybeSingle(){return q.range(0,0).then(r=>({...r,data:r.data?.[0]||null}));},
   then(resolve,reject){return q.range(0,999).then(resolve,reject);}};
  return q;
 },rpc:async()=>({data:{encontrado:false}})};
 class FechaPrueba extends Date {
  constructor(...args){super(...(args.length?args:[2026,10,10,12]));}
  static now(){return new FechaPrueba().getTime();}
 }
 const obrasBase=obras||[{id:'A',nombre:'CENTRO A',empresa_codigo:'PLATINUM'},{id:'B',nombre:'CENTRO B',empresa_codigo:'JIRE'}];
 const bancos={'002':'BANAMEX','012':'BBVA','014':'SANTANDER','021':'HSBC','072':'BANORTE'};
 const c={window,document,$,performance,TextEncoder,Date:FechaPrueba,console,setTimeout,clearTimeout,setImmediate,sb,
  WORKERS:trabajadores.map(({docs,...w})=>({...w,docs:docs||{}})),DOCSX:[],ALTAS_CORTAS:[],CHEQUES:[],PAGOS:[],DESC:[],VAC:[],ACTAS:[],NOM:[],SUELDOSINT:[],CUADS:[],CONTRATISTAS:[{nombre:'CONTRATISTA FICTICIO'}],
  OBRA:obrasBase[0],OBRA_CARGA_COMPLETA:false,OBRA_DATOS_ID:obrasBase[0].id,OBRA_LECTURA_VERIFICADA:null,OBRAS:obrasBase,
  USER:{id:'u',email:'prueba@example.test'},EMPRESA_ACTIVA:'PLATINUM',NAV_STEP:'trabajadores',VIEW:'trab',NAV_MENU_ACCION:null,OBRA_APERTURA_HERRAMIENTAS:null,
  SORT:{k:'no_trab',asc:true},DOCS:['SOLICITUD DE EMPLEO','INE','CURP (documento)'],MOTIVOS_BAJA:['RENUNCIA VOLUNTARIA'],EMPRESAS:{PLATINUM:{corto:'PLATINUM'},JIRE:{corto:'JIRE'}},CFGEMP:{...cfg},
  esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),fmtD:v=>v||'',money:n=>Number(n||0).toFixed(2),fullName:w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' '),today:()=>hoy,
  esVip:()=>false,esAdmin:()=>false,puedeEditarTrabajador:()=>estado.editar,razonSocialEmpresa:()=> 'EMPRESA FICTICIA',logoEmpresa:()=>'',empresaDeObra:o=>o.empresa_codigo,obrasEmpresa:e=>c.OBRAS.filter(o=>o.empresa_codigo===e),
  catalogoPuestos:()=>['AYUDANTE GENERAL','OFICIAL ALBAÑIL'],cuadsDe:()=>[],cuadLider:()=>'',docsOk:()=>0,isoWeek:()=>33,weekBounds:()=>['2026-11-09','2026-11-15'],periodoPago:w=>w.periodo_pago||'SEMANAL',rpDe:()=> 'RP FICTICIO',tieneRPpropio:()=>false,
  saldoVac:()=>({saldo:0,derecho:12,anios:0}),fueraHoy:()=>null,esReciboPdf:()=>false,esCfdiXml:()=>false,normSem:s=>String(s||'').replace(/\D/g,''),
  bankFromClabe:x=>/^\d{18}$/.test(String(x||''))?(bancos[String(x).slice(0,3)]||''):'',
  // Motor simulado: el neto exacto se prueba en las pruebas de nómina; aquí sólo importa qué campo se llena o se conserva.
  redondearCentavos:v=>Math.round((Number(v)||0)*100)/100,
  sueldoNetoPeriodo:(sd,sdi,w)=>({neto:Number(sd)*6,bruto:Number(sd)*7,isr:Number(sd)/2,imss:Number(sd)/4,sub:0,periodo:(w?.periodo_pago||'SEMANAL')}),
  netoSeRecalcula:()=>false,trabajadorNominaFormulario:()=>({periodo_pago:$('f-periodo_pago')?.value||'SEMANAL'}),nominaFormularioPeriodo(){},
  toast:m=>toasts.push(m),confirm:()=>true,markWrite(){},refreshCounts(){},actualizarFiltrosPadron(){},navPuedeCambiar:()=>true,navSeguirModal(){},
  modal:(h,cl='')=>$('modals').innerHTML='<div class="overlay"><div class="modal '+cl+'">'+h+'</div></div>',
  modal2:(h,cl='')=>$('modals').insertAdjacentHTML('beforeend','<div class="overlay"><div class="modal '+cl+'">'+h+'</div></div>'),
  closeModal:()=>{const volver=window.PLATINUM_FICHA?.antesCerrar();$('modals').innerHTML='';volver?.();},closeModal2:()=>{$('modals').lastElementChild.remove();},
  loadObraData:async()=>true,formValidarSesion:async()=>true,crypto:require('node:crypto').webcrypto,textoError:e=>String(e?.message??e??'')
 };
 function cargar(nombre,seleccion){
  const js=fs.readFileSync(dir+nombre,'utf8');
  if(!seleccion){vm.runInContext(js,c);return;}
  const ast=acorn.parse(js,{ecmaVersion:'latest'}).body;
  const codigo=ast.filter(n=>n.type==='FunctionDeclaration'&&seleccion.includes(n.id.name)||n.type==='VariableDeclaration'&&n.declarations.some(d=>seleccion.includes(d.id.name))).map(n=>js.slice(n.start,n.end)).join('\n');
  vm.runInContext(codigo,c);
 }
 vm.createContext(require('./soporte_puestos_vistas.cjs').instalar(c)||c);
 cargar('00-configuracion-utilidades.js',['RX','isoADMY','dmyAiso','edad','fetchAllRows','fechaDMYinput','sirocsObra','sirocDe','sirocEtiqueta']);
 cargar('07-exportacion-corporativa.js',['_uuid']);
 cargar('121-guardado-confirmado.js');
 cargar('01-sesion-centros-sincronizacion.js',['conCentroCompleto']);
 cargar('03-navegacion-presentacion.js',['sbGo']);
 require('./soporte_contratos_campos.cjs').instalar(c);
 cargar('04-padron-expedientes.js');
 cargar('05-alta-edicion.js');
 cargar('29-bajas-creditos-motor.js',['smAssist','exigeEdicion','unaVez','motivoNoGuardado','guardarCaptura']);
 c.formValidarSesion=async()=>true;
 cargar('64-datos-centro-en-vivo.js');
 cargar('69-personal-lecturas.js');
 cargar('70-padron-movimientos.js');
 cargar('71-ficha-personal.js');
 const escribir=(id,v)=>{const el=$(id);el.value=v;el.dispatchEvent(new window.Event('input',{bubbles:true}));return el;};
 return {c,window,document,$,paso,estado,peticiones,escrituras,toasts,bdd,escribir,cargar};
};
