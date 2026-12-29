// Soporte de las pruebas test_correccion_retenciones_*: monta las funciones reales de los módulos (soporte_correccion_creditos)
// sobre una base en memoria con id único, versión (updated_at) y fallas de conexión: «red» no llega; «perdida» guarda y se pierde la respuesta.
const S=require('./soporte_correccion_creditos.cjs');
const CORTE={message:'TypeError: Failed to fetch',code:''},copia=x=>JSON.parse(JSON.stringify(x));
exports.crear=async({tablas={},...op}={})=>{
 const h=await S.crear({hoy:'2026-12-29',...op}),filas={descuentos:copia(op.desc||[]),...copia(tablas)},registro=[];let fallas=[],reloj=0,antes=null;
 const from=t=>{const q={op:'select',filtros:[]};filas[t]=filas[t]||[];
  Object.assign(q,{select:()=>q,order:()=>q,limit:()=>q,range:()=>q,maybeSingle(){q.uno=true;return q;},single(){q.uno=true;return q;},
   insert(d){q.op='insert';q.datos=copia(d);return q;},update(d){q.op='update';q.datos=copia(d);return q;},delete(){q.op='delete';return q;},
   eq(k,v){q.filtros.push(r=>String(r[k]??'')===String(v??''));return q;},in(k,v){q.filtros.push(r=>v.includes(r[k]));return q;},gte(k,v){q.filtros.push(r=>r[k]>=v);return q;},lte(k,v){q.filtros.push(r=>r[k]<=v);return q;},
   then(si,no){return Promise.resolve().then(()=>{
    registro.push(q.op+':'+t);if(antes){const f=antes;antes=null;f(q,t);}
    const i=fallas.findIndex(f=>f.cual===q.op+':'+t&&!(f.saltar&&f.saltar-->0)),f=i<0?null:fallas.splice(i,1)[0];if(f?.modo==='red')return {data:null,error:CORTE};
    const van=()=>filas[t].filter(r=>q.filtros.every(x=>x(r)));let data;
    if(q.op==='insert'){const nuevas=[].concat(q.datos);if(f?.codigo||nuevas.some(n=>filas[t].some(r=>r.id===n.id)))return {data:null,error:{code:f?.codigo||'23505',message:'duplicate key value violates unique constraint'}};
     data=nuevas.map(n=>({activo:true,...n,updated_at:n.updated_at||'v'+(++reloj)}));filas[t].push(...data);}
    else if(q.op==='update'){data=van();for(const r of data)Object.assign(r,q.datos,{updated_at:q.datos.updated_at||'v'+(++reloj)});}
    else if(q.op==='delete'){data=van();filas[t]=filas[t].filter(r=>!data.includes(r));}
    else data=van();
    return f?.modo==='perdida'?{data:null,error:CORTE}:{data:q.uno?copia(data[0]||null):copia(data),error:null};
   }).then(si,no);}});return q;};
 h.box.sb.from=from;h.box.__filas=filas;h.box._uuid=(()=>{let n=0;return ()=>'nuevo-'+(++n);})();
 return {...h,filas,registro,fallar:(cual,modo='red',x={})=>fallas.push({cual,modo,...x}),sanar:()=>{fallas=[];},antesDeLaSiguiente:f=>{antes=f;},
  ultimo:()=>h.toasts.filter(t=>t[1]!=='confirm').at(-1)?.[0]||'',preguntas:()=>h.toasts.filter(t=>t[1]==='confirm').map(t=>t[0]),responder:v=>{h.box.window.__confirma=v;}};
};
Object.assign(exports,{persona:S.persona,credito:S.credito,obras:S.obras,periodos:S.periodos,NORTE:S.NORTE,SUR:S.SUR,QUIN:S.QUIN});
