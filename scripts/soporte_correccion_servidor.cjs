// Apoyo de las pruebas test_correccion_servidor_*: lee el código real de los módulos y extrae funciones sin copiarlas.
'use strict';
const fs=require('node:fs'),path=require('node:path'),acorn=require('acorn');
const raiz=path.resolve(__dirname,'..');
const leer=p=>fs.readFileSync(path.join(raiz,p),'utf8');
const modulo=n=>leer('frontend/modulos/'+n+'.js');
// Declaraciones de nivel superior por nombre (function, const, let), en el orden pedido.
function extraer(fuente,nombres){
 const m=new Map();
 for(const n of acorn.parse(fuente,{ecmaVersion:'latest'}).body){
  if(n.type==='FunctionDeclaration')m.set(n.id.name,fuente.slice(n.start,n.end));
  if(n.type==='VariableDeclaration')for(const d of n.declarations)if(d.id.name)m.set(d.id.name,n.kind+' '+fuente.slice(d.start,d.end)+';');
 }
 return nombres.map(n=>{if(!m.has(n))throw Error('No existe en el módulo: '+n);return m.get(n);}).join('\n');
}
const modulos=()=>fs.readdirSync(path.join(raiz,'frontend/modulos')).filter(f=>f.endsWith('.js'));
module.exports={raiz,leer,modulo,modulos,extraer};
