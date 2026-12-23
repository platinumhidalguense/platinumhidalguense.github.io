// Después de guardar un dato se relee sólo lo que cambió; si aún no hay una lectura completa, todo. La ubicación compartida
// con el administrador no manda un registro por cada renglón sobre el que pasa el ratón.
'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict'),{modulo}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
(async()=>{
 const f=modulo('01'),codigo=f.slice(f.indexOf('let OBRA_CARGA_SECUENCIA='),f.indexOf('let CFGEMP={}'));
 const nodos=new Map(),nodo=id=>{if(!nodos.has(id))nodos.set(id,{value:'',innerHTML:'',hidden:false,classList:{add(){},remove(){},toggle(){}}});return nodos.get(id);};
 const base={trabajadores:[{id:'w',no_trab:1,nombres:'PERSONA',estatus:'ACTIVO'}],descuentos:[{id:'d1',trabajador_id:'w'}],vacaciones:[]};let leidas=[],falla=null;
 const c={OBRA:{id:'a'},USER:{id:'u'},VIEW:'trab',window:{},document:{querySelector:()=>({scrollTop:0,scrollLeft:0})},console,Array,Set,Map,String,Number,Date,JSON,parseInt,setTimeout,clearTimeout,$:nodo,esc:String,toast(){},skeletonTabla(){},renderTable(){},renderStats(){},updateAlertas(){},activarProgramados:async()=>{},sincronizarContratistas:async()=>{},cargarRecalcInfonavit:async()=>{leidas.push('recálculo');},cargarAcusesTrabajadores:async()=>{leidas.push('acuses');return{data:[]};}};
 for(const x of ['WORKERS','CHEQUES','DESC','DOCSX','VAC','ACTAS','NOM','PAGOS','PRIMAS','CUADS','DIFS','BLOQUES','SUELDOSINT','CIERRES','CTRLNOI','ALTAS_CORTAS','FINTRANS'])c[x]=[];
 c.sb={from:t=>({t,select(){return this;},eq(){return this;}}),rpc:async()=>({data:[],error:null})};
 c.fetchAllRows=async q=>{const t=q().t;leidas.push(t);return t===falla?{data:null,error:{message:'sin respuesta'}}:{data:structuredClone(base[t]||[])};};
 vm.createContext(c);vm.runInContext(codigo+';globalThis.completa=()=>OBRA_CARGA_COMPLETA;',c);
 const guardar=async tablas=>{leidas=[];const r=await c.loadObraData('a',{trasGuardar:tablas});return r;};
 await guardar(['descuentos']);ok(leidas.includes('trabajadores')&&leidas.includes('pagos')&&leidas.includes('documentos'),'sin lectura completa previa se lee todo el centro');
 const todas=leidas.length;vm.runInContext('OBRA_CARGA_COMPLETA=true',c);
 base.descuentos.push({id:'d2',trabajador_id:'w'});await guardar(['descuentos']);
 eq(leidas.filter(t=>t!=='recálculo'),['descuentos'],'al guardar una retención sólo se relee esa tabla');ok(leidas.length<todas/4,'muchas menos consultas');eq(c.DESC.map(x=>x.id),['d1','d2'],'y lo nuevo ya se ve');eq(c.WORKERS.length,1,'lo demás se conserva');
 base.vacaciones=[{id:'v1',trabajador_id:'w'}];await guardar(['vacaciones']);eq(c.VAC.map(x=>x.id),['v1']);
 base.trabajadores.push({id:'w2',no_trab:2,nombres:'OTRA',estatus:'ACTIVO'});await c.loadObraData('a');eq(c.WORKERS.length,2,'una lectura normal sigue siendo completa');
 vm.runInContext('OBRA_CARGA_COMPLETA=true',c);falla='descuentos';await guardar(['descuentos']);eq(c.DESC.map(x=>x.id),['d1','d2'],'si la relectura falla no se vacía la lista');
 falla=null;await guardar(['descuentos']);ok(leidas.includes('trabajadores'),'y la siguiente vuelve a leer todo');
 // Un clic en una herramienta justo cuando empieza la relectura en vivo: la relectura espera y no anula la del clic.
 const sf=f.slice(f.indexOf('async function softRefresh('),f.indexOf('function actualizarDatosCompartidos('));let soltar,padron=0;
 const s={OBRA:{id:'a'},OBRAS:[],NAV_STEP:'trabajadores',NAV_BUSY:false,EMPRESA_ACTIVA:'E',VIEW:'trab',OBRA_CARGA_COMPLETA:false,OBRA_APERTURA_HERRAMIENTAS:null,window:{},Array,Error,toast(){},renderObraBar(){},empresaDeObra:()=>'E',loadObraData:async()=>true,loadPadronRapido:async()=>{padron++;return true;},
  sb:{from:()=>({select(){return this;},order:()=>new Promise(r=>soltar=()=>r({data:[{id:'a'}],error:null}))})}};
 vm.createContext(s);vm.runInContext(sf,s);
 let r=s.softRefresh(false);s.OBRA_APERTURA_HERRAMIENTAS={id:'a'};soltar();eq(await r,'pending','queda pendiente para cuando termine la herramienta');eq(padron,0,'sin anular la lectura en curso');
 s.OBRA_APERTURA_HERRAMIENTAS=null;r=s.softRefresh(false);soltar();eq(await r,true);eq(padron,1,'sin herramienta abriéndose, relee como siempre');
 // Actividad: pasar el ratón espera; un clic adelanta el envío.
 const w={};vm.runInNewContext(modulo('43').split('window.PLATINUM_ACTIVIDAD.configure(')[0],{window:w,setTimeout,clearTimeout});
 let t=0,cola=[],enviados=[],v=0;const R=w.PLATINUM_ACTIVIDAD.createReporter({now:()=>t,setTimer:(g,ms)=>{const x={g,en:t+ms};cola.push(x);return x;},clearTimer:x=>{cola=cola.filter(y=>y!==x);},sample:()=>({v}),send:async d=>{enviados.push([t,d.v]);}});
 const avanza=async a=>{while(t<a){t+=100;for(const x of cola.filter(x=>x.en<=t)){cola=cola.filter(y=>y!==x);x.g();}await null;await null;await null;}};
 R.request();await avanza(100);eq(enviados.length,1);
 for(let i=0;i<40;i++){v++;R.request(5000);await avanza(t+100);}eq(enviados.length,1,'cuatro segundos de ratón sobre la lista no mandan nada');
 v=99;R.request();await avanza(t+200);eq(enviados.at(-1)[1],99,'el clic se manda enseguida');
 console.log('PASS lecturas: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
