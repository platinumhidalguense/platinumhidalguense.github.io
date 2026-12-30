// Apoyo de las pruebas test_correccion_cheques_*: toma funciones reales de los módulos y las ejecuta con datos ficticios.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const RAIZ=path.join(__dirname,'..'),leer=r=>fs.readFileSync(path.join(RAIZ,r),'utf8'),modulo=m=>leer('frontend/modulos/'+m);
/* Declaraciones reales (funciones y constantes) de un módulo; falla si alguna no existe. */
function tomar(archivo,nombres){
 const src=modulo(archivo),r={};
 for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body){
  const id=nd.type==='FunctionDeclaration'?nd.id.name:nd.type==='VariableDeclaration'?nd.declarations[0].id.name:null;
  if(id&&nombres.includes(id))r[id]=src.slice(nd.start,nd.end).replace(/^(const|let) /,'var ');
 }
 for(const k of nombres)assert(r[k],'falta '+k+' en '+archivo);
 return nombres.map(k=>r[k]).join('\n');
}
const plano=v=>JSON.parse(JSON.stringify(v)),settle=async(n=12)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r));};
/* Tabla simulada: anota cada escritura y devuelve las filas que «respuesta» indique (la base sin permiso responde sin error y sin filas). */
function base(respuesta=()=>({data:[],error:null})){
 const reg=[],rpcs=[];
 const from=tabla=>{const st={tabla,filtros:[],op:'select'},q={};
  for(const k of ['eq','is','in','not','order','limit','gte','lte','neq'])q[k]=(...a)=>{st.filtros.push([k,...a]);return q;};
  for(const k of ['update','insert','delete','upsert'])q[k]=v=>{st.op=k;st.valor=v;return q;};
  q.select=(c,o)=>{st.columnas=c;st.opciones=o;return q;};q.single=q.maybeSingle=()=>{st.una=true;return q;};
  q.then=(a,b)=>Promise.resolve().then(()=>{reg.push(st);return respuesta(st);}).then(a,b);return q;};
 return {reg,rpcs,from,rpc:async(n,p)=>{rpcs.push([n,plano(p)]);return respuesta({op:'rpc',nombre:n,p});}};
}
function caja(extra={}){
 const {window,document}=parseHTML('<html><body><div id="modals"></div><div id="toasts"></div></body></html>'),avisos=[];
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){const o=this.querySelector('option[selected]')||this.querySelector('option');return this._v??o?.getAttribute('value')??o?.textContent??'';},set(v){this._v=v;}});
 window.HTMLElement.prototype.focus=function(){};window.HTMLElement.prototype.scrollIntoView=function(){};
 const c={window,document,Event:window.Event,console,setTimeout,clearTimeout,structuredClone,TextEncoder,URL,avisos,preguntas:[],responde:true,edita:true,crea:true,vip:true,
  USER:{id:'u',email:'prueba@ficticio.test'},OBRA:{id:'A',nombre:'CENTRO A'},OBRAS:[{id:'A',nombre:'CENTRO A'},{id:'B',nombre:'CENTRO B'}],WORKERS:[],DESC:[],CHEQUES:[],PAGOS:[],FINTRANS:[],DIFS:[],CIERRES:[],EMPRESAS:{},
  esc:s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])),fmtD:v=>String(v||'').slice(0,10).split('-').reverse().join('/'),money:v=>Number(v||0).toFixed(2),
  normSem:v=>String(v??'').replace(/\D/g,'').replace(/^0+/,''),argJs:v=>c.esc(JSON.stringify(String(v??''))),fullName:w=>w?.nombre||'',today:()=>'2026-12-22',redondearCentavos:v=>Math.round(v*100)/100,markWrite(){},refreshCounts(){},skeletonRows:()=>'',loadObraData:async()=>{},obrasEmpresa(){return c.OBRAS;},...extra};
 c.$=id=>document.getElementById(id);c.toast=(m,t)=>avisos.push([m,t]);c.confirm=m=>{c.preguntas.push(m);return c.responde;};
 c.puedeEditarTrabajador=()=>c.edita;c.exigeEdicion=()=>c.edita||(c.avisos.push(['Tu usuario sólo puede consultar.','err']),false);c.puedeCrearCheque=()=>c.edita&&c.crea;c.puedeBorrarRegistros=()=>true;c.puedeEliminarCheque=()=>true;c.esVip=()=>c.vip;c.esAdmin=()=>true;
 c.modal=h=>{c.$('modals').innerHTML=h;};c.modal2=h=>{const d=document.createElement('div');d.className='m2';d.innerHTML=h;c.$('modals').append(d);};
 c.closeModal=()=>{c.$('modals').innerHTML='';};c.closeModal2=()=>{c.$('modals').querySelector('.m2')?.remove();};
 vm.createContext(Object.assign(c,require('./soporte_semana_operativa.cjs')));require('./soporte_periodo_propio.cjs')(c);
 c.crypto??=require('node:crypto').webcrypto;c._uuid??=()=>c.crypto.randomUUID();vm.runInContext(modulo('121-guardado-confirmado.js')+'\n'+tomar('29-bajas-creditos-motor.js',['unaVez']),c);return c;
}
const correr=(c,js)=>vm.runInContext(js,c);
module.exports={tomar,caja,base,correr,modulo,leer,plano,settle,assert};
