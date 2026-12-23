// Arma un contexto con TODAS las funciones reales de los módulos, un documento simulado y los calendarios que pide la prueba.
// Datos sintéticos; sin red.
'use strict';const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const RAIZ=path.join(__dirname,'..'),leer=p=>fs.readFileSync(path.join(RAIZ,p),'utf8'),dd=x=>String(x).padStart(2,'0');
const dia=(b,k)=>{const d=new Date(b+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+k);return d.toISOString().slice(0,10);};
exports.dia=dia;
// Semanas documentadas consecutivas (JIRE): clave operativa y número NOI.
exports.semanas=(o,desde,clave,noi,n)=>Array.from({length:n},(_,i)=>{const d=dia(desde,i*7);return {periodo_id:o+'-s'+(clave+i),empresa_codigo:'JIRE',anio:Number(dia(d,3).slice(0,4)),periodicidad:'SEMANAL',numero_noi:noi+i,clase:'ORDINARIO',semana:clave+i,desde:d,hasta:dia(d,6),fecha_pago:null,claves_compatibles:[clave+i]};});
exports.quincenas=(o,anio,claveDe)=>Array.from({length:24},(_,i)=>{const q=i+1,m=Math.ceil(q/2),a=q%2?1:16,h=q%2?15:new Date(Date.UTC(anio,m,0)).getUTCDate();return {periodo_id:o+'-q'+anio+'-'+q,empresa_codigo:'PLATINUM',anio,periodicidad:'QUINCENAL',numero_noi:q,clase:'ORDINARIO',semana:claveDe(q),desde:`${anio}-${dd(m)}-${dd(a)}`,hasta:`${anio}-${dd(m)}-${dd(h)}`,fecha_pago:null,claves_compatibles:[claveDe(q)]};});
exports.contexto=({obras,calendarios={},hoy,rpc=null,html=''})=>{
 const {document,window:win}=parseHTML('<html><body>'+html+'</body></html>');
 Object.defineProperty(win.HTMLSelectElement.prototype,'value',{configurable:true,get(){const o=[...this.querySelectorAll('option')];return this.valor??o.find(x=>x.hasAttribute('selected'))?.value??o[0]?.value??'';},set(v){this.valor=v;}});
 const code=[],avisos=[],llamadas=[];
 for(const p of JSON.parse(leer('frontend/modulos.json')).modules){if(p.endsWith('98-periodos-noi.js'))continue;const s=leer(p);
  for(const x of acorn.parse(s,{ecmaVersion:'latest'}).body)if(x.type==='FunctionDeclaration'||x.type==='VariableDeclaration'&&x.declarations.every(v=>v.id.type==='Identifier'&&v.init&&(['SEMANA1','MES','MESES','EO_EFECTO'].includes(v.id.name)||['ArrowFunctionExpression','FunctionExpression'].includes(v.init.type)&&!['$','today'].includes(v.id.name))))code.push(s.slice(x.start,x.end));}
 const sb={rpc:async(fn,a)=>{llamadas.push([fn,JSON.parse(JSON.stringify(a))]);
  if(fn==='control_periodos_nomina'&&a.p_accion==='LISTAR'){const b=obras.find(x=>x.id===a.p_datos.obra_id);return {data:{obra_id:b.id,empresa_codigo:b.empresa_codigo,estricto:b.empresa_codigo==='JIRE',escritura:true,periodos:JSON.parse(JSON.stringify(calendarios[b.id]||[]))}};}
  if(rpc)return rpc(fn,a);throw Error('RPC no esperado '+fn);}};
 // Reloj fijo: new Date() es el día simulado; new Date(x) funciona normal.
 const F=class extends Date{constructor(...a){if(a.length)super(...a);else super(hoy+'T16:00:00Z');}static now(){return Date.parse(hoy+'T16:00:00Z');}};
 const box={document,console,Date:F,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,parseInt,parseFloat,isFinite,OBRA:obras[0],OBRAS:obras,USER:{id:'u'},EMPRESAS:{PLATINUM:{codigo:'PLATINUM',nombre:'PLATINUM'},JIRE:{codigo:'JIRE',nombre:'JIRE'}},EMPRESA_ACTIVA:'PLATINUM',PERFIL:{},WORKERS:[],DESC:[],CHEQUES:[],sb,setTimeout,clearTimeout,AVISOS:avisos};
 box.window=box;box.globalThis=box;vm.createContext(box);
 vm.runInContext(`const $=id=>document.getElementById(id);const today=()=>'${hoy}';`+code.join('\n')+`;toast=(m,t)=>{AVISOS.push([t,m]);};modal=h=>{document.body.insertAdjacentHTML('beforeend','<div id="modals">'+h+'</div>');};`,box);
 vm.runInContext(leer('frontend/modulos/98-periodos-noi.js'),box);
 return {box,document,avisos,llamadas,R:s=>vm.runInContext(s,box),PER:box.PLATINUM_PERIODOS};
};
