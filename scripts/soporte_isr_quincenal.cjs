// Entorno de prueba del ISR quincenal: código real de los módulos 08, 10, 27, 48 y 53 sin navegador ni red.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),acorn=require('acorn'),XLSX=require('xlsx-js-style');
const raiz=path.resolve(__dirname,'..');
const pick=(p,names)=>{const s=fs.readFileSync(path.join(raiz,p),'utf8');let out='';for(const nd of acorn.parse(s,{ecmaVersion:'latest'}).body){
 const k=nd.type==='FunctionDeclaration'?nd.id.name:nd.type==='VariableDeclaration'?nd.declarations[0].id.name:null;if(names.includes(k))out+=s.slice(nd.start,nd.end).replace(/^const /,'var ')+'\n';}return out;};
exports.pick=pick;
/* perfiles: {por_obra:{…},por_registro:{…}}; hoy: fecha de la prueba. */
exports.crear=({perfiles,hoy='2026-12-20',extra={}})=>{
 const box={console,Math,Number,String,Object,Array,Error,JSON,Date,RegExp,Set,Map,Promise,Uint8Array,XLSX,window:{},CFGEMP:{fiscal:{},motores_nomina:{QUINCENAL:perfiles}},today:()=>hoy,
  fullName:w=>[w.nombres,w.primer_apellido,w.segundo_apellido].filter(Boolean).join(' '),esc:s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),money:v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2}),
  puedeEditarTrabajador:()=>true,exigeEdicion:()=>true,argJs:v=>JSON.stringify(v).replace(/"/g,'&quot;'),toast:()=>{},textoError:e=>e.message,OBRA:{id:'O'},ctrlNav:t=>'<h2>'+t+'</h2>',
  ctrlTabla:(h,f,v)=>f.length?`<table><thead>${h.map(x=>'<th>'+x+'</th>').join('')}</thead><tbody>${f.join('')}</tbody></table>`:'<div>'+v+'</div>',unaVez:async(b,f)=>f(),...extra};
 vm.createContext(box);
 vm.runInContext('function periodoPago(w){return w.periodo_pago||"SEMANAL";}\n'+pick('frontend/modulos/27-fiscal-costos.js',['FISC','redondearCentavos','ISR_M','ISR_A'])
  +pick('frontend/modulos/08-retenciones-incidencias.js',['retFecha','retISO','retSumarDias'])
  +fs.readFileSync(path.join(raiz,'frontend/modulos/53-motor-nomina-quincenal.js'),'utf8')+'\n'
  +pick('frontend/modulos/10-proyeccion-nomina.js',['proyOrdenRetencion','proyRepartirRetenciones','proySumarRetenciones'])
  +fs.readFileSync(path.join(raiz,'frontend/modulos/48-isr-mensual-quincenal.js'),'utf8').replace(/^const /gm,'var '),box);
 return box;
};
/* Respuesta de LEER con la misma forma que el servidor. */
exports.persona=(w,extra={})=>({estatus:'ACTIVO',periodo_pago:'QUINCENAL',segundo_apellido:'',incidencias:[],incidencias_q1:[],ingresos:[],sd_cambio:null,anual_aplica:null,prevision_referencia:null,prevision_reservada:false,prevision_descuadre:false,...w,...extra});
exports.limpio=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
