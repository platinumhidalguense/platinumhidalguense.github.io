// Entorno común de test_correccion_finiquito_*: código real de los módulos sobre un DOM sintético, con el contexto que
// entrega el servidor para dos personas ficticias (ANIVERSARIO: un año recién cumplido; ANTIGUO: 17 años). Sin red ni base.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const raiz=path.resolve(__dirname,'..'),leer=p=>fs.readFileSync(path.join(raiz,p),'utf8'),copia=x=>JSON.parse(JSON.stringify(x));
exports.leer=leer;exports.copia=copia;
exports.datos=()=>JSON.parse(leer('scripts/fixtures/correccion-finiquito.json'));
exports.montar=(caso,{admin=false,rpc={}}={})=>{
 const fx=exports.datos(),ctx=fx[caso],w=copia(ctx.trabajador),obra=fx.obra,confirmados=[],llamadas=[],escrituras=[],avisos=[],documentos=[];
 const {document,window:win}=parseHTML('<html><body><div id="modals"></div><div id="modals2"></div></body></html>');
 Object.defineProperty(win.HTMLSelectElement.prototype,'value',{configurable:true,
  get(){return this.valor??this.querySelector('option[selected]')?.value??this.querySelector('option')?.value??'';},set(v){this.valor=v;}});
 const $=id=>document.getElementById(id);let registrada=null;
 const sb={rpc:async(fn,a)=>{
   llamadas.push([fn,a]);
   if(rpc[fn])return rpc[fn](a);
   if(fn==='control_baja_finiquito'){
    if(a.p_accion==='CONTEXTO')return {data:copia(ctx)};
    if(a.p_accion==='ESTADO')return {data:registrada||{estado:'NO_REGISTRADA'}};
    if(a.p_accion==='CONFIRMAR'){confirmados.push(copia(a.p));registrada={estado:'REGISTRADA',operacion_id:a.p.operacion_id,fecha:a.p.fecha,neto:a.p.calculo.monto_aplicado,destino:a.p.destino,
      trabajador:{...w,estatus:'BAJA',fecha_baja:a.p.fecha,motivo_baja:a.p.motivo,monto_finiquito:a.p.calculo.monto_aplicado}};return {data:copia(registrada)};}
   }
   if(fn==='prestaciones_fuentes')return {data:copia(ctx.prestaciones_fuente)};
   throw Error('RPC no esperado '+fn+' '+(a.p_accion||''));
  },from:tabla=>({update:v=>{escrituras.push([tabla,v]);const q={eq:()=>q,select:()=>q,then:r=>r({data:[],error:null})};return q;},
   insert:v=>{escrituras.push([tabla,v]);return Promise.resolve({error:null});},select:()=>{const q={eq:()=>q,in:()=>q,order:()=>q,limit:()=>q,then:r=>r({data:[],error:null})};return q;}}),
  functions:{invoke:async()=>({data:{}})},storage:{from:()=>({download:async()=>({error:Error('sin archivo')}),createSignedUrl:async()=>({error:Error('sin archivo')})})}};
 const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,URL:{createObjectURL:b=>{documentos.push(b.partes.join(''));return 'blob:x';}},Blob:class{constructor(p){this.partes=p;}},
  CustomEvent:win.CustomEvent,Event:win.Event,HTMLElement:win.HTMLElement,OBRA:obra,OBRAS:[obra],WORKERS:[w],CHEQUES:[],CUADS:[],CONTRATISTAS:[],DESC:[],DOCSX:[],ST:{},SOLO_CONTRATOS:false,PUEDE_ELIMINAR_CHEQUES:false,USER:{id:'u',email:'persona@example.test'},
  EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM',corto:'PLATINUM'},JIRE:{nombre:'JIRE',corto:'JIRE'}},
  CFGEMP:{empresa_PLATINUM:{razon:'EMPRESA DE PRUEBA SA DE CV',rfc:'EDP010101AA1',domicilio:'CALLE DE PRUEBA 1',representante:'REPRESENTANTE DE PRUEBA',repCargo:'REPRESENTANTE LEGAL'},fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81,subsidio_pct:15.02,subsidio_tope_mensual:11492.66,subsidio_semanal_metodo:'cuota_diaria_truncada'},motores_nomina:{}},
  sb,structuredClone,setTimeout:(f)=>{f();return 0;},clearTimeout,queueMicrotask,alert:m=>avisos.push(m),confirm:()=>true,prompt:()=>'' };
 box.window=box;box.globalThis=box;box.scrollTo=()=>{};box.open=()=>({document:{write:h=>documentos.push(h),close(){}}});vm.createContext(box);
 const completos=['frontend/modulos/81-prestaciones-fuentes.js','frontend/modulos/76-baja-finiquito.js'],code=[],
  constantes=['ERRORES_CLAROS','ESTADOS_CLAROS','ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1','MOTIVOS_BAJA','PPF_TARIFA_2026','DOC_BORRADOR','RENUNCIA_CSS','MES','PATRON_DATOS','CONTRATO_PATRON','RAZON_CON_TIPO'];
 for(const p of JSON.parse(leer('frontend/modulos.json')).modules){if(completos.includes(p))continue;const s=leer(p);
  for(const nodo of acorn.parse(s,{ecmaVersion:'latest'}).body)if(nodo.type==='FunctionDeclaration'||nodo.type==='VariableDeclaration'&&nodo.declarations.every(x=>x.id.type==='Identifier'&&x.init&&
   (constantes.includes(x.id.name)||x.init.type==='TemplateLiteral'||['ArrowFunctionExpression','FunctionExpression'].includes(x.init.type)&&!['$','today'].includes(x.id.name))))code.push(s.slice(nodo.start,nodo.end));}
 vm.runInContext(`const $=id=>document.getElementById(id);const today=()=>'2026-12-22';`+code.join('\n')+`
  function toast(m){__avisos.push(String(m));} function puedeEditarTrabajador(){return true;} function esAdmin(){return __admin;} function markWrite(){}
  function _uuid(){return 'c0ffee00-0000-4000-8000-000000000130';}`,Object.assign(box,{__avisos:avisos,__admin:admin}));
 require('./soporte_puestos_vistas.cjs').instalar(box);
 for(const p of completos)vm.runInContext(leer(p),box);
 const tick=async(k=40)=>{for(let i=0;i<k;i++)await new Promise(r=>setImmediate(r));};
 const clic=async sel=>{const b=document.querySelector(sel);assert(b,'botón inexistente: '+sel);b.dispatchEvent(new win.Event('click',{bubbles:true}));await tick();};
 return {box,document,$,w,ctx,obra,sb,llamadas,escrituras,avisos,documentos,confirmados,tick,clic,
  aviso:()=>$('bf-aviso')?.textContent||'',admin:v=>{box.__admin=v;},
  audit:()=>{box.calcPrestaciones(w.id);return copia(box._PR_AUDIT||null);},
  abrir:async(motivo,detalle='Detalle de prueba')=>{await box.PLATINUM_BAJA.abrir(w.id);$('bf-fecha').value='2026-12-22';$('bf-causal').value=motivo;$('bf-detalle').value=detalle;await clic('[data-bf="calcular"]');assert($('pr-out'),'cálculo visible: '+($('bf-aviso')?.textContent||''));},
  confirmar:async()=>{const d=$('bf-destino');if(d&&!d.value)d.value=d.querySelector('option').value;await box.PLATINUM_BAJA.confirmar(w.id);await tick();}};
};
