// Sondeo del aviso de pagos del sábado (platinum-pagos-sabado.js) con reloj, temporizadores y documento simulados:
// un solo intervalo y un pedido en curso por pestaña, pausa con la pestaña oculta, espera creciente tras error
// (2, 4, 8, 10 min máx.), reinicio al cambiar de centro o al recuperar. Sin red.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(a,b,m);n++;};
let reloj=Date.parse('2026-12-05T18:00:00Z');const FakeDate=class extends Date{static now(){return reloj;}};
const intervalos=new Map();let idT=0;
const doc={visibilityState:'visible',oyentes:{},addEventListener(t,f){(this.oyentes[t]||=[]).push(f);},emitir(t){for(const f of this.oyentes[t]||[])f();}};
const box={console,Date:FakeDate,Intl,Map,Set,Math,Promise,Error,JSON,Object,Array,String,Number,crypto:{randomUUID:()=>'k'},document:doc,
 setInterval:(f,ms)=>{const id=++idT;intervalos.set(id,{f,ms});return id;},clearInterval:id=>intervalos.delete(id)};
vm.createContext(box);vm.runInContext(fs.readFileSync('platinum-pagos-sabado.js','utf8'),box);
const api=box.PLATINUM_PAGOS_SABADO;
let falla=false,pendiente=null;const pedidos=[],banners=[];
const ctx={obra:{id:'o1'},sb:{rpc:(fn,a)=>{pedidos.push({fn,a:a.p_accion,obra:a.p_datos.obra_id});
 if(pendiente)return new Promise(r=>pendiente.push(()=>r({data:{semana:36,habilitado:true}})));
 return Promise.resolve(falla?{error:{code:'42501',message:'permission denied'}}:{data:{semana:36,habilitado:true}});}}};
const cfg={context:()=>ctx,$:()=>null,esc:x=>x,money:x=>x,table:()=>'',modal(){},close(){},toast(){},week:()=>36,reload:async()=>{},onChange(){},banner:d=>banners.push(d)};
const espera=()=>new Promise(r=>setImmediate(r));
const tick=async(min=1)=>{for(let i=0;i<min;i++){reloj+=60000;for(const {f} of [...intervalos.values()])f();await espera();await espera();}};
(async()=>{
 api.configure(cfg);api.configure(cfg);api.configure(cfg);
 eq(intervalos.size,1,'configurar varias veces deja un solo intervalo');eq((doc.oyentes.visibilitychange||[]).length,1,'un solo oyente de visibilidad');
 eq([...intervalos.values()][0].ms,60000,'sondeo cada 60 s');
 await tick(3);eq(pedidos.length,3,'visible y sin errores: un AVISO por minuto');ok(banners.at(-1)?.semana===36,'banner con el aviso');
 // Pestaña oculta: no consulta; al volver, consulta una vez de inmediato.
 doc.visibilityState='hidden';const p0=pedidos.length;await tick(5);eq(pedidos.length,p0,'oculta: sin consultas');
 doc.visibilityState='visible';doc.emitir('visibilitychange');await espera();eq(pedidos.length,p0+1,'al volver: una consulta inmediata');
 // Errores: espera creciente 2, 4, 8, 10, 10 min.
 falla=true;const inicio=pedidos.length;await tick(1);eq(pedidos.length,inicio+1,'primer error');ok(banners.at(-1)?.error,'banner de error');
 const marcas=[];let ultimo=pedidos.length;for(let m=1;m<=40;m++){await tick(1);if(pedidos.length>ultimo){marcas.push(m);ultimo=pedidos.length;}}
 const difs=marcas.map((m,i)=>m-(i?marcas[i-1]:0));
 eq(difs.slice(0,5),[2,4,8,10,10],'espera creciente 2→4→8→10→10 min');
 eq(api._sondeo.estado().errores>=5&&api._sondeo.SONDEO_MAX_MS,600000,'tope de 10 min');
 // Llamadas explícitas durante la espera (recarga del centro) tampoco consultan; un cambio de centro reinicia.
 const pe=pedidos.length;await api.avisarDesdeContexto();await api.avisarDesdeContexto();eq(pedidos.length,pe,'recargas del mismo centro respetan la espera');
 falla=false;ctx.obra={id:'o2'};await api.avisarDesdeContexto();eq(pedidos.length,pe+1,'otro centro: consulta de inmediato');eq(api._sondeo.estado().errores,0,'éxito limpia la espera');
 await tick(1);eq(pedidos.length,pe+2,'vuelve a 1 por minuto');
 // Un pedido en curso: llamadas simultáneas no duplican.
 pendiente=[];const a=api.avisarDesdeContexto(),b=api.avisarDesdeContexto();await tick(1);eq(pedidos.length,pe+3,'pedido en curso: no se duplica');
 for(const r of pendiente)r();pendiente=null;await a;await b;await espera();
 ctx.obra=null;await api.avisarDesdeContexto();eq(banners.at(-1),null,'sin centro oculta el aviso');
 console.log(`PASS ${n} comprobaciones: un intervalo y un pedido por pestaña, pausa oculta, espera creciente hasta 10 min, reinicio por centro/éxito.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
