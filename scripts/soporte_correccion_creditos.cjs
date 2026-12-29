// Soporte de las pruebas test_correccion_creditos_*: ejecuta las funciones reales de los módulos con personas, centros y
// calendarios ficticios. Sin red ni base de datos: «sb» guarda en memoria y respeta la condición de versión (updated_at).
const fs=require('node:fs'),vm=require('node:vm'),acorn=require('acorn'),{parseHTML}=require('linkedom');
exports.crear=async({hoy='2026-12-22',obras,periodos={},workers,desc=[],cierres=[],tablas={},rpc={},usuario='captura@prueba.local',admin=false})=>{
 const {document,window:win}=parseHTML('<html><body><div id="modals"></div></body></html>');
 Object.defineProperty(win.HTMLSelectElement.prototype,'value',{configurable:true,
  get(){const o=[...this.querySelectorAll('option')];return this.valor??(o.find(x=>x.hasAttribute('selected'))||o[0])?.getAttribute('value')??'';},set(v){this.valor=String(v);}});
 Object.defineProperty(win.HTMLSelectElement.prototype,'selectedOptions',{configurable:true,get(){return [...this.querySelectorAll('option')].filter(o=>o.getAttribute('value')===this.value);}});
 const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules,M98='frontend/modulos/98-periodos-noi.js';
 const constantes=['ERRORES_CLAROS','ESTADOS_CLAROS','ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1','MES','MESES','MESES_BIM','INF_AVISO_ACCION','esRecibo'];
 for(const p of mods){if(p===M98)continue;const s=fs.readFileSync(p,'utf8');
  for(const n of acorn.parse(s,{ecmaVersion:'latest'}).body)if(n.type==='FunctionDeclaration'||n.type==='VariableDeclaration'&&n.declarations.every(x=>x.id.type==='Identifier'&&x.init&&
   (constantes.includes(x.id.name)||['ArrowFunctionExpression','FunctionExpression'].includes(x.init.type)&&!['$','today'].includes(x.id.name))))code.push(s.slice(n.start,n.end));}
 const base={descuentos:desc,...tablas},toasts=[],escrituras=[],copia=x=>JSON.parse(JSON.stringify(x));let reloj=0;
 const consulta=t=>{const filtros=[];let cambio=null,uno=false;const q={select(){return q;},order(){return q;},limit(){return q;},maybeSingle(){uno=true;return q;},
  eq(k,v){filtros.push(r=>r[k]===v);return q;},in(k,v){filtros.push(r=>v.includes(r[k]));return q;},
  update(x){cambio=x;return q;},insert(x){const fila={id:'n'+(++reloj),updated_at:'v'+reloj,...copia(x)};base[t].push(fila);escrituras.push([t,'insert',fila]);const r=Promise.resolve({data:[copia(fila)],error:null});r.select=()=>r;return r;},
  then(ok,mal){const filas=(base[t]||[]).filter(r=>filtros.every(f=>f(r)));if(cambio)for(const r of filas){Object.assign(r,copia(cambio),{updated_at:'v'+(++reloj)});escrituras.push([t,'update',copia(cambio)]);}
   return Promise.resolve({data:uno?copia(filas)[0]||null:copia(filas),error:null}).then(ok,mal);}};return q;};
 const sb={from:consulta,rpc:async(fn,a)=>{
  if(fn==='control_periodos_nomina'){const o=obras.find(x=>x.id===a.p_datos.obra_id);return {data:{obra_id:o.id,empresa_codigo:o.empresa_codigo,estricto:!!o.estricto,periodos:copia(periodos[o.id]||[])}};}
  if(rpc[fn])return rpc[fn](a);throw Error('RPC no esperado '+fn);}};
 const RealDate=Date;class Fecha extends RealDate{constructor(...a){a.length?super(...a):super(hoy+'T16:00:00Z');}static now(){return new RealDate(hoy+'T16:00:00Z').getTime();}}
 const box={window:null,document,console,Date:Fecha,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,CustomEvent:win.CustomEvent,Event:win.Event,
  OBRA:obras[0],OBRAS:obras,NOM:[],WORKERS:workers.filter(w=>w.obra_id===obras[0].id),USER:{id:'u',email:usuario},EMPRESA_ACTIVA:obras[0].empresa_codigo,NAV_STEP:'trabajadores',VIEW:'table',
  EMPRESAS:{PLATINUM:{nombre:'PLATINUM',corto:'PLATINUM'},JIRE:{nombre:'JIRE',corto:'JIRE'}},
  CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81,subsidio_pct:15.02,subsidio_tope_mensual:11492.66},motores_nomina:{QUINCENAL:{por_obra:Object.fromEntries(obras.map(o=>[o.id,{codigo:'FICTICIO',dias_fiscales:15.21,divisor_isr:365/12,factor_falta:7/6,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'}]))}}},
  DESC:copia(desc),CIERRES:cierres,DIFS:[],FINTRANS:[],ALTAS_CORTAS:[],RECALCINF:null,CUADS:[],CONTRATISTAS:[],PAGOS:[],CHEQUES:[],DOCSX:[],DOCS:[],ST:{},OBRA_CARGA_COMPLETA:true,OBRA_DATOS_ID:obras[0].id,
  sb,structuredClone,setTimeout,clearTimeout,queueMicrotask,__toasts:toasts,__carga:()=>copia(base.descuentos)};
 box.window=box;box.globalThis=box;box.HTMLElement=win.HTMLElement;vm.createContext(box);
 vm.runInContext(`const $=id=>document.getElementById(id);const today=()=>'${hoy}';`+code.join('\n'),box);
 vm.runInContext(fs.readFileSync(M98,'utf8'),box);
 // Fronteras de pantalla y de carga; todo lo demás es el código real.
 vm.runInContext(`
  function toast(m,t){__toasts.push([String(m),t]);}
  function markWrite(){}
  function esAdmin(){return ${!!admin};}
  function puedeEditarTrabajador(){return true;}
  function confirm(m){__toasts.push([String(m),'confirm']);return window.__confirma!==false;}
  function closeModal(){document.getElementById('modals').innerHTML='';}
  function closeModal2(){const o=document.querySelectorAll('.overlay');o[o.length-1]?.remove();}
  function modal(h){document.getElementById('modals').innerHTML='<div class="overlay"><div class="modal">'+h+'</div></div>';}
  function modal2(h){const d=document.createElement('div');d.className='overlay';d.innerHTML='<div class="modal">'+h+'</div>';document.getElementById('modals').appendChild(d);}
  async function loadObraData(){DESC=__carga();return true;}
 `,box);
 for(const o of obras)await box.window.PLATINUM_PERIODOS.cargar(o.id);
 return {box,document,toasts,escrituras,base,$:id=>document.getElementById(id),W:n=>workers.find(w=>w.no_trab===n),
  abrirCentro(id){box.OBRA=obras.find(o=>o.id===id);box.OBRA_DATOS_ID=id;box.EMPRESA_ACTIVA=box.OBRA.empresa_codigo;box.WORKERS=workers.filter(w=>w.obra_id===id);}};
};
// Centros ficticios con la forma real de cada numeración.
exports.QUIN='b0000000-0000-4000-8000-0000000000a1';exports.JIRE='b0000000-0000-4000-8000-0000000000a2';exports.NORTE='b0000000-0000-4000-8000-0000000000a3';exports.SUR='b0000000-0000-4000-8000-0000000000a4';
exports.obras=()=>[{id:exports.QUIN,nombre:'QUINCENAL FICTICIO',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'},{id:exports.JIRE,nombre:'JIRE FICTICIO',empresa_codigo:'JIRE',fecha_inicio:null,estricto:true},
 {id:exports.NORTE,nombre:'NORTE FICTICIO',empresa_codigo:'PLATINUM',fecha_inicio:'2025-12-29'},{id:exports.SUR,nombre:'SUR FICTICIO',empresa_codigo:'PLATINUM',fecha_inicio:'2026-10-05'}];
const ult=(a,m)=>new Date(Date.UTC(a,m,0)).getUTCDate(),dd=n=>String(n).padStart(2,'0');
const per=(id,emp,clave,desde,hasta)=>({periodo_id:id,empresa_codigo:emp,anio:Number(desde.slice(0,4)),periodicidad:'QUINCENAL',numero_noi:clave,clase:'ORDINARIO',semana:clave,mes:Number(desde.slice(5,7)),quincena:Number(desde.slice(8))<=15?1:2,desde,hasta,fecha_pago:null,claves_compatibles:[clave]});
exports.periodos=()=>{
 const q=[],j=[];
 for(let n=13;n<=24;n++){const m=Math.ceil(n/2),p=n%2;q.push(per('q'+n,'PLATINUM',n,`2026-${dd(m)}-${p?'01':'16'}`,`2026-${dd(m)}-${p?'15':ult(2026,m)}`));}
 // JIRE: las claves no siguen el orden de las fechas (34 y 35 son de noviembre y diciembre; 25, de diciembre; 1, de enero).
 for(const [c,a,b] of [[33,'2026-11-01','2026-11-15'],[34,'2026-11-16','2026-11-30'],[35,'2026-12-01','2026-12-15'],[25,'2026-12-16','2026-12-31'],[1,'2027-01-01','2027-01-15']])j.push(per('j'+c,'JIRE',c,a,b));
 return {[exports.QUIN]:q,[exports.JIRE]:j};
};
exports.persona=(n,obra,periodo='SEMANAL',extra={})=>({id:'w'+n,obra_id:obra,no_trab:n,nombres:'PERSONA',primer_apellido:'FICTICIA',segundo_apellido:String(n),contratista:'UNO',estatus:'ACTIVO',sd:500,sdi:525,sal_semanal:periodo==='QUINCENAL'?7000:3000,periodo_pago:periodo,fecha_alta:'2026-01-05',...extra});
exports.credito=(id,w,monto,alta,extra={})=>({id,trabajador_id:w.id,obra_id:w.obra_id,tipo:'INFONAVIT',monto,recurrente:true,activo:true,semana:'',motivo:'',periodicidad:w.periodo_pago,modalidad:'CUOTA_FIJA',factor:null,cuota_mensual:null,numero_credito:'1326000001',excepciones:{},ajustes_semana:{},infonavit_avisos_historial:[],created_at:alta,updated_at:'v0',...extra});
