// Toma declaraciones reales de los módulos y las carga en un contexto con datos ficticios.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
const DIR=path.join(__dirname,'../frontend/modulos/');
exports.tomar=(archivo,nombres)=>{
 const src=fs.readFileSync(DIR+archivo,'utf8'),r={};
 for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body){
  const id=nd.type==='FunctionDeclaration'?nd.id.name:nd.type==='VariableDeclaration'?nd.declarations[0].id.name:null;
  if(id&&nombres.includes(id))r[id]=src.slice(nd.start,nd.end).replace(/^(const|let) /,'var ');
 }
 for(const k of nombres)assert(r[k],'falta '+k+' en '+archivo);
 return nombres.map(k=>r[k]).join('\n');
};
exports.contexto=(modulos,base={})=>{
 const c=vm.createContext({console,setTimeout,setImmediate,...base});
 for(const [archivo,nombres] of modulos)vm.runInContext(exports.tomar(archivo,nombres),c,{filename:archivo});
 return c;
};
/* Base simulada: guarda cada escritura y contesta con las filas que pasan los filtros. */
exports.base=(tablas={})=>{
 const escrituras=[],rpcs=[];
 const from=t=>{
  const f=[],st={t},filas=()=>(tablas[t]||[]).filter(x=>f.every(p=>p(x)));
  const q={select(){return q;},update(v){st.v=v;st.op='update';return q;},insert(v){st.v=v;st.op='insert';return q;},upsert(v){st.v=v;st.op='upsert';return q;},delete(){st.op='delete';return q;},
   eq(k,v){f.push(x=>String(x[k]??null)===String(v));return q;},is(k,v){f.push(x=>(x[k]??null)===v);return q;},in(k,v){f.push(x=>v.includes(x[k]));return q;},gte:()=>q,order:()=>q,limit:()=>q,single(){st.una=true;return q;},
   then(ok,mal){return Promise.resolve().then(()=>{
    if(st.op){escrituras.push(st);if(st.op==='insert')return {data:st.una?{id:'nuevo'}:[].concat(st.v),error:null};if(st.op==='upsert')return {data:null,error:null};
     const w=filas();if(st.op==='update')w.forEach(x=>Object.assign(x,st.v));st.ids=w.map(x=>x.id);return {data:w.map(x=>({...x})),error:null};}
    const w=filas().map(x=>({...x}));return {data:st.una?w[0]||null:w,error:null};
   }).then(ok,mal);}};
  return q;
 };
 return {from,escrituras,rpcs,tablas,rpc:async(n,p)=>{rpcs.push([n,p]);return {data:null,error:null};}};
};
exports.fechas=[['04-padron-expedientes.js',['fechaAcuseISO','indiceAcusesIMSS','estadoAcuseIMSS']],['08-retenciones-incidencias.js',['retFecha','retISO','retSumarDias']],['35-centro-control.js',['ctrlLunes','ctrlHabiles']]];
