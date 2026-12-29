// Apoyo de test_correccion_documentos_*: base simulada que sí guarda y puede perder la respuesta, igual que un corte de internet.
'use strict';
const CORTE={data:null,error:{message:'TypeError: Failed to fetch',code:''}},copia=v=>v===undefined?null:JSON.parse(JSON.stringify(v));
/* reglas: {cual:/insert:documentos/,modo:'perdida'|'red'|'lento',veces} · perdida = el servidor guardó, pero no llegó la respuesta. */
exports.red=({tablas={},rpc={},alInsertar={}}={})=>{
 const s={tablas,reglas:[],hechas:[],subidos:new Map()},pendientes=[];
 const pasar=async(nombre,hacer)=>{
  s.hechas.push(nombre);const r=s.reglas.find(x=>x.veces>0&&x.cual.test(nombre));if(r)r.veces--;
  if(r?.modo==='red')return copia(CORTE);
  if(r?.modo==='lento')await new Promise(ok=>pendientes.push(ok));
  const v=await hacer();return r?.modo==='perdida'?copia(CORTE):v;
 };
 s.fallar=(cual,modo,veces=1)=>s.reglas.push({cual,modo,veces});s.sanar=()=>{s.reglas.length=0;};s.soltar=()=>{pendientes.splice(0).forEach(f=>f());};
 s.cuantas=re=>s.hechas.filter(x=>re.test(x)).length;
 s.sb={
  from(t){const filas=s.tablas[t]??=[],f=[],st={op:'select'},q={};
   Object.assign(q,{select:()=>q,insert:v=>{st.op='insert';st.v=v;return q;},update:v=>{st.op='update';st.v=v;return q;},eq:(k,v)=>{f.push(x=>x[k]===v);return q;},in:(k,v)=>{f.push(x=>v.includes(x[k]));return q;},
    not:(k,_o,v)=>{f.push(x=>x[k]!==v);return q;},order:()=>q,limit:()=>q,single:()=>{st.una=true;return q;},maybeSingle:()=>{st.una=true;return q;},
    then:(ok,mal)=>pasar(st.op+':'+t,()=>{
     let r;
     if(st.op==='insert'){const v={...st.v};if(v.id&&filas.some(x=>x.id===v.id))return {data:null,error:{code:'23505',message:'duplicate key value'}};v.id??='auto-'+(filas.length+1);filas.push({...v,...alInsertar[t]?.(v,filas.length)});r=[filas.at(-1)];}
     else{r=filas.filter(x=>f.every(g=>g(x)));if(st.op==='update')r.forEach(x=>Object.assign(x,st.v));}
     r=copia(r);return {data:st.una?r[0]||null:r,error:null};}).then(ok,mal)});return q;},
  rpc:(n,p)=>pasar('rpc:'+n+(p?.p_accion?':'+p.p_accion:''),async()=>{try{return {data:copia(await rpc[n](p)),error:null};}catch(e){return {data:null,error:{code:e.code||'P0001',message:e.message}};}}),
  storage:{from:()=>({upload:async(ruta,b)=>pasar('subir',()=>{if(s.subidos.has(ruta))return {data:null,error:{message:'The resource already exists'}};s.subidos.set(ruta,b);return {data:{path:ruta},error:null};}),createSignedUrl:async()=>({data:{signedUrl:'https://ficticio.test/'},error:null})})}
 };
 return s;
};
