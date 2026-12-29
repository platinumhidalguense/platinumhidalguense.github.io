// Apoyo de test_correccion_interfaz_*: página mínima (linkedom) con el código real de los módulos.
'use strict';
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{parseHTML}=require('linkedom'),acorn=require('acorn');
const raiz=path.resolve(__dirname,'..'),leer=p=>fs.readFileSync(path.join(raiz,p),'utf8');
const nombre=n=>fs.readdirSync(path.join(raiz,'frontend/modulos')).find(f=>f.startsWith(n+'-'));
const modulo=n=>leer('frontend/modulos/'+nombre(n));
/* Sólo las funciones y constantes pedidas de un módulo, tal como están escritas. */
function partes(n,nombres){
 const f=modulo(n),m=new Map();
 for(const x of acorn.parse(f,{ecmaVersion:'latest'}).body){
  if(x.type==='FunctionDeclaration')m.set(x.id.name,f.slice(x.start,x.end));
  if(x.type==='VariableDeclaration')for(const d of x.declarations)if(d.id.name)m.set(d.id.name,'var '+f.slice(d.start,d.end)+';');
 }
 return nombres.map(k=>{if(!m.has(k))throw Error('No existe en el módulo '+n+': '+k);return m.get(k);}).join('\n');
}
function pagina(html='',extra={}){
 const {document,window,Event}=parseHTML('<!doctype html><html><body><div id="modals"></div><div id="toasts"></div>'+html+'</body></html>');
 // linkedom no refleja la marca de casillas y opciones.
 const casilla=Object.getPrototypeOf(document.createElement('input'));
 if(!('checked' in casilla))Object.defineProperty(casilla,'checked',{configurable:true,get(){return this.hasAttribute('checked');},set(v){this.toggleAttribute('checked',!!v);}});
 const preguntas=[],almacen=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
 const oyentes={},box={document,console:{...console,warn(){}},Event,setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},preguntas,respuesta:true,localStorage:almacen(),sessionStorage:almacen(),navigator:{onLine:true},
  location:{reload(){}},addEventListener:(t,f)=>(oyentes[t]??=[]).push(f),oyentes,scrollTo(){},matchMedia:()=>({matches:false,addEventListener(){}}),confirm:t=>{preguntas.push(t);return box.respuesta;},...extra};
 box.window=box;box.globalThis=box;vm.createContext(box);
 vm.runInContext(modulo('121'),box);// guardado confirmado y ventana ocupada: los usan casi todas las pantallas
 box.correr=c=>vm.runInContext(c,box);
 /* Da valor a las variables globales de los módulos (también a las declaradas con let). */
 box.fijar=o=>{for(const [k,v] of Object.entries(o)){box.__v=v;vm.runInContext(k+'=__v',box);}};
 box.usar=(...x)=>x.forEach(c=>vm.runInContext(c,box));
 box.escribir=(id,v,tipo='input')=>{const c=typeof id==='string'?document.getElementById(id):id;c.dispatchEvent(new Event('focusin',{bubbles:true}));if(c.tagName==='SELECT')for(const o of c.querySelectorAll('option'))o.toggleAttribute('selected',o.value===v);else if(c.type==='checkbox')c.checked=v;else c.value=v;c.dispatchEvent(new Event(tipo,{bubbles:true}));};
 box.clic=n=>{n.dispatchEvent(new Event('pointerdown',{bubbles:true}));const e=new Event('click',{bubbles:true,cancelable:true});return n.dispatchEvent(e);};
 return box;
}
const espera=(ms=0)=>new Promise(r=>setTimeout(r,ms));
module.exports={raiz,leer,modulo,partes,pagina,espera};
