// Cliente de aguinaldo (74/75) con Supabase simulado: un solo pedido a la vez, lote adaptativo (objetivo ≤ 2.5 s por
// llamada), ante 57014 un único reintento con la mitad y después error claro; nunca lecturas parciales como completas.
// El reloj es simulado: el servidor ficticio «tarda» ms_por_persona × lote y responde 57014 si supera 8 s.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(a,b,m);n++;};
let reloj=0;const FakeDate=class extends Date{static now(){return reloj;}};
const box={console,AbortController,Date:FakeDate,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setTimeout,clearTimeout,document:{getElementById:()=>null,addEventListener(){}},sb:null};
box.window=box;box.globalThis=box;vm.createContext(box);
for(const m of ['74-aguinaldo-corrida','75-faltas-historicas'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
const P=box.PLATINUM_AGUINALDO_UI._pruebas,F=box.PLATINUM_FALTAS_HIST._pruebas;
// Servidor simulado: cuenta pedidos y concurrencia; tarda msPersona×lote (+fijo) y agota a los 8 s.
function servidor({msPersona,fijo=150,falla=()=>null}){
 const s={pedidos:[],enCurso:0,maxEnCurso:0};
 s.sb={rpc(fn,a){
  const lote=a.p_datos.trabajadores,inicio=reloj;s.pedidos.push({accion:a.p_accion,n:lote.length});s.enCurso++;s.maxEnCurso=Math.max(s.maxEnCurso,s.enCurso);
  const p=new Promise(res=>setImmediate(()=>{
   const ms=fijo+msPersona(lote.length,s.pedidos.length)*lote.length;s.enCurso--;
   const err=falla(lote,s.pedidos.length);if(err){reloj=inicio+Math.min(ms,8000);return res({data:null,error:err});}
   if(ms>8000){reloj=inicio+8000;return res({data:null,error:{code:'57014',message:'canceling statement due to statement timeout'}});}
   reloj=inicio+ms;res({data:{contrato_version:'AG_CICLO_V1',salud:true,coberturas:[{obra_id:'O'}],personas:lote.map(id=>({trabajador_id:id,contrato_version:'AG_CICLO_V1'}))},error:null});
  }));
  p.abortSignal=()=>p;return p;}};
 return s;
}
const ids=k=>Array.from({length:k},(_,i)=>'w'+i);
const leer=async(s,lista,ritmo={msPorPersona:null},p={corte:'2026-12-05',fecha_destino:'2026-12-18',componentes:'REGISTRADO'})=>{box.sb=s.sb;return P.leerCicloPorLotes(lista,P.llamarCiclo(2026,p,null),{ritmo,ahora:()=>reloj});};
(async()=>{
 // 1) Servidor rápido (30 ms/persona): arranca en 12 y sube hasta 48; nunca dos pedidos a la vez.
 let s=servidor({msPersona:()=>30}),r=await leer(s,ids(275));
 eq(s.pedidos[0].n,P.LOTE_CICLO.inicial,'primer lote = 12');ok(s.pedidos.slice(1).every(p=>p.n<=48)&&s.pedidos.some(p=>p.n===48),'se adapta hasta 48');
 eq(s.maxEnCurso,1,'un solo pedido a la vez');eq([r.personas.size,r.pendientes.length,r.agotado],[275,0,false],'lectura completa');
 ok(r.metricas.every(m=>m.ms<=2500+150||m.trabajadores===12),'cada llamada adaptada ≤ 2.5 s');console.log(`  rápido: ${s.pedidos.length} pedidos (${s.pedidos.map(p=>p.n).join(',')})`);
 // 2) Servidor lento (150 ms/persona, como el 04/12 saturado): lote ≈ 16, ninguna llamada pasa de 2.5 s tras la primera.
 s=servidor({msPersona:()=>150});r=await leer(s,ids(100));
 ok(r.pendientes.length===0&&s.pedidos.slice(1).every(p=>p.n*150+150<=2500+150*2),'lento: lotes ≈ 2.5 s');eq(s.maxEnCurso,1,'lento: sin concurrencia');
 console.log(`  lento: ${s.pedidos.length} pedidos (${s.pedidos.map(p=>p.n).join(',')})`);
 // 3) Un lote agota el tiempo (saturación puntual ×10 en el 2º pedido): un único reintento con la mitad y sigue.
 s=servidor({msPersona:(k,i)=>i===2?1000:40});r=await leer(s,ids(200));
 const k=s.pedidos.findIndex((p,i)=>i===1);eq(s.pedidos[k+1].n,Math.ceil(s.pedidos[k].n/2),'reintento con la mitad del lote');
 ok(r.pendientes.length===0&&r.personas.size===200,'tras el reintento la lectura termina completa');
 ok(s.pedidos.filter(p=>p.n<Math.ceil(s.pedidos[k].n/2)).length<=2,'sin bisección recursiva');console.log(`  timeout puntual: ${s.pedidos.map(p=>p.n).join(',')}`);
 // 4) Dos tiempos agotados seguidos: exactamente 2 pedidos, se detiene, todo pendiente con «Reintentar», nada completo.
 s=servidor({msPersona:()=>2000});r=await leer(s,ids(60),{msPorPersona:null});
 eq(s.pedidos.map(p=>p.n),[12,6],'dos pedidos: lote y mitad');eq([r.agotado,r.personas.size,r.pendientes.length],[true,0,60],'se detiene sin resultados parciales');
 ok(r.pendientes.every(x=>/Reintentar/.test(x.motivo)),'motivo con «Reintentar»');
 // 5) Error que no es de tiempo: ese lote queda pendiente con su motivo y los demás se leen.
 s=servidor({msPersona:()=>30,falla:(l,i)=>i===2?{code:'P0001',message:'Fuera de alcance'}:null});r=await leer(s,ids(80));
 ok(r.pendientes.length>0&&r.pendientes.every(x=>x.motivo==='Fuera de alcance')&&r.personas.size+r.pendientes.length===80&&!r.agotado,'error no temporal: pendiente con su motivo');
 // 6) Diferenciales (VIP): mismo lote, mismo turno; el tiempo cuenta ambos pedidos.
 s=servidor({msPersona:()=>30});box.sb=s.sb;r=await leer(s,ids(30),{msPorPersona:null},{corte:'2026-12-05',fecha_destino:'2026-12-18',componentes:'AMBOS'});
 ok(s.pedidos.filter(p=>p.accion==='DIFERENCIALES').length===s.pedidos.filter(p=>p.accion==='CONTEXTO').length&&s.maxEnCurso===1,'diferenciales en serie con su lote');
 // 7) Ficha (75): un reintento ante 57014 y luego error reintentable; éxito al segundo intento.
 let llamadas=0;box.sb={rpc:async()=>(++llamadas,{data:null,error:{code:'57014',message:'canceling statement due to statement timeout'}})};
 await assert.rejects(F.contextoPersona({ejercicio:2026,trabajadores:['w1']}),e=>e.reintentable&&/Reintentar/.test(e.message));eq(llamadas,2,'ficha: dos intentos y se detiene');
 llamadas=0;box.sb={rpc:async()=>++llamadas===1?{error:{code:'57014',message:'timeout'}}:{data:{personas:[]},error:null}};
 eq((await F.contextoPersona({ejercicio:2026,trabajadores:['w1']})).data,{personas:[]},'ficha: éxito al reintento');eq(llamadas,2,'ficha: un solo reintento');
 llamadas=0;box.sb={rpc:async()=>(++llamadas,{data:null,error:{code:'42501',message:'Fuera de alcance'}})};
 eq((await F.contextoPersona({ejercicio:2026,trabajadores:['w1']})).error.code,'42501','ficha: otros errores sin reintento');eq(llamadas,1,'ficha: sin reintento');
 console.log(`PASS ${n} comprobaciones: un pedido a la vez, lote adaptativo ≤2.5 s, un único reintento con la mitad, error claro con «Reintentar», sin lecturas parciales como completas.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
