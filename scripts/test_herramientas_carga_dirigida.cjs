const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const src=n=>fs.readFileSync('frontend/modulos/'+n+'.js','utf8');
const a=src('01-sesion-centros-sincronizacion'),subset=a.slice(a.indexOf('let OBRA_CARGA_SECUENCIA='),a.indexOf('let CFGEMP={}'));
const utility=src('00-configuracion-utilidades');const fetchCode=utility.slice(utility.indexOf('async function fetchAllRows('),utility.indexOf('let CONTRATISTAS='));
let checks=0;function eq(a,b,m){assert.deepEqual(a,b,m);checks++;}function ok(v,m){assert(v,m);checks++;}
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
function fixture(){
 const events=[],tables=[],ctx={console,performance,OBRA:{id:'a'},USER:{id:'u'},OBRA_CARGA_COMPLETA:false,VIEW:'conciliador',NAV_STEP:'trabajadores',toast:x=>events.push(x),window:{},document:{querySelector:()=>null},$:()=>null};
 for(const n of ['WORKERS','CHEQUES','DESC','DOCSX','VAC','ACTAS','NOM','PAGOS','PRIMAS','CUADS','DIFS','BLOQUES','SUELDOSINT','CIERRES','CTRLNOI','ALTAS_CORTAS','FINTRANS'])ctx[n]=[];
 ctx.sb={from:table=>({table,select(){return this;},eq(){return this;},order(){return this;},async range(from,to){tables.push({table,from,to});return{data:(table==='cheques'?Array.from({length:1001},(_,i)=>({id:'q'+String(i).padStart(4,'0'),obra_id:'a',importe:1,estatus:'PENDIENTE'})):[{id:'w',obra_id:'a'}]).slice(from,to+1)};}})};
 vm.createContext(ctx);vm.runInContext(fetchCode+String.fromCharCode(10)+subset,ctx);vm.runInContext("OBRA_DATOS_ID='a'",ctx);return{ctx,events,tables};
}
(async()=>{
 // Todas las filas tras reducir una página fallida, sin omisiones ni repetirla como éxito.
 const c={console,performance};vm.createContext(c);vm.runInContext(fetchCode,c);let calls=[],rows=Array.from({length:1047},(_,i)=>({id:i}));
 const q=()=>({order(){return this;},async range(f,t){calls.push([f,t]);return t-f+1>80?{data:null,error:{code:'57014',message:'canceling statement due to statement timeout'}}:{data:rows.slice(f,t+1)};}});
 let r=await c.fetchAllRows(q);eq(r.data.map(x=>x.id).join(','),rows.map(x=>x.id).join(','),'Toda la página original tras timeout');eq(r.error,null);eq(calls.slice(0,5).map(x=>x[0]),[0,0,0,0,0]);ok(calls.slice(5).every((x,i,arr)=>!i||x[0]>=arr[i-1][0]));
 let n=0;r=await c.fetchAllRows(()=>({order(){return this;},range:async()=>{n++;return{data:null,error:{code:'57014',message:'timeout'}};}}));eq(n,10,'Reducción finita hasta una fila');eq(r.error.code,'57014');eq(r.data.length,0);
 n=0;r=await c.fetchAllRows(()=>({order(){return this;},range:async()=>{n++;return{data:null,error:{code:'42501',message:'denied'}};}}));eq(n,1,'No reintentar permisos');eq(r.error.code,'42501');
 {
  const {ctx}=fixture();let active=0,max=0;
  const out=await ctx.cargarFuentesObra(Array.from({length:17},(_,i)=>async()=>{max=Math.max(max,++active);await new Promise(r=>setImmediate(r));active--;return i;}));
  eq(Array.from(out),Array.from({length:17},(_,i)=>i));eq(max,4,'Máximo cuatro fuentes simultáneas');
 }
 {
  const {ctx,tables}=fixture();const promise=ctx.loadChequesRapido('a');eq(ctx.loadChequesRapido('a'),promise,'Doble clic comparte lectura');ok(await promise);eq(ctx.CHEQUES.length,1001);eq([...new Set(tables.map(x=>x.table))].sort(),['cheques','trabajadores']);eq(vm.runInContext('OBRA_CARGA_COMPLETA',ctx),false,'No acreditar fuentes fiscales vacías');ok(ctx.chequesCentroVerificados());
  ctx.USER={id:'otra'};eq(ctx.chequesCentroVerificados(),false,'No compartir caché entre usuarios');
 }
 {
  const {ctx}=fixture(),original=ctx.CHEQUES;ctx.fetchAllRows=async()=>({data:[],error:{message:'sin red'}});eq(await ctx.loadChequesRapido('a'),false);eq(ctx.CHEQUES,original);eq(ctx.chequesCentroVerificados(),false);
 }
 {
  const {ctx}=fixture();let release;const gate=new Promise(r=>release=r);ctx.fetchAllRows=async()=>{await gate;return{data:[{id:'vieja'}]};};const pending=ctx.loadChequesRapido('a');ctx.OBRA={id:'b'};release();eq(await pending,false);eq(ctx.CHEQUES.length,0,'No mezclar centro de respuesta tardía');
 }
 {
  const {ctx}=fixture();let release;const gate=new Promise(r=>release=r);ctx.fetchAllRows=async()=>{await gate;return{data:[{id:'vieja'}]};};const pending=ctx.loadChequesRapido('a');vm.runInContext('OBRA_CARGA_COMPLETA=true',ctx);ctx.CHEQUES=[{id:'completa'}];release();ok(await pending);eq(ctx.CHEQUES[0].id,'completa','La carga dirigida no rebaja la completa');
 }
 {
  const {ctx}=fixture();ctx.WORKERS=[{id:'w',obra_id:'a'}];ctx.CHEQUES=[{id:'q',obra_id:'a',estatus:'PENDIENTE'}];vm.runInContext("OBRA_CHEQUES_VERIFICADOS={obra:'a',usuario:'u'}",ctx);ctx.window.requestAnimationFrame=()=>{};vm.runInContext(src('64-datos-centro-en-vivo'),ctx);
  ctx.window.PLATINUM_DATOS.aplicar({table:'cheques',eventType:'UPDATE',new:{id:'q',obra_id:'a',estatus:'EXPEDIDO',updated_at:'2026-12-03T12:00:00Z'}});eq(ctx.CHEQUES[0].estatus,'EXPEDIDO','Realtime también en la lista dirigida');
  ctx.window.PLATINUM_DATOS.aplicar({table:'cheques',eventType:'UPDATE',new:{id:'otro',obra_id:'b',estatus:'ENTREGADO'}});eq(ctx.CHEQUES.length,1);
 }
 {
  const source=src('63-gestion-cheques'),calls=[];const ctx={obra:'a',user:'u'};
  const b={ctx,OBRA_CARGA_COMPLETA:false,vigente:c=>c===ctx,permiso:()=>true,buscar:id=>({id}),openChequeForm:id=>calls.push('captura:'+id),verificar:qs=>calls.push('verificar:'+qs[0].id),conCentroCompleto:async f=>{calls.push('fuentes-completas');b.OBRA_CARGA_COMPLETA=true;return f();}};
  vm.createContext(b);vm.runInContext(source.slice(source.indexOf(' async function accion(b'),source.indexOf(' function refrescar()')),b);
  await b.accion({dataset:{gq:'captura',id:'q'}});eq(calls,['captura:q'],'Abrir captura existente no depende de otras fuentes');
  await b.accion({dataset:{gq:'uno',id:'q'}});eq(calls,['captura:q','fuentes-completas','verificar:q'],'Lector mantiene hidratación verificada');
 }
 // UI dirigida: cero RPC semanal y lista utilizable mientras el flujo tarda.
 const {window,document}=parseHTML('<html><body><main id="scr-app"><div id="conciliador-root"></div></main></body></html>');
 let heavy=0,quick=0,mounted=0,ready=false,released;let gate=null;const messages=[];
 const state={data:null,loading:false};const b={window,document,VIEW:'trab',OBRA:{id:'a',nombre:'CENTRO A'},USER:{id:'u'},OBRA_CARGA_COMPLETA:false,CHEQUES:[],WORKERS:[],sb:{rpc(){heavy++;throw Error('No debe cargar diagnóstico para ver cheques');}},$:id=>document.getElementById(id),esc:v=>String(v??''),toast:m=>messages.push(m),chequesCentroVerificados:()=>ready,loadChequesRapido:async()=>{quick++;if(gate)await gate;ready=true;return true;},setView(v){b.VIEW=v;return window.PLATINUM_CONCILIADOR_SEMANAL.montar();},conCentroCompleto:async fn=>{heavy++;b.OBRA_CARGA_COMPLETA=true;return fn();},closeModal(){}};
 window.PLATINUM_CONCILIACION_SEMANAL={useConciliacionSemanal:()=>({estado:()=>state,invalidar(){state.data=null;},cargar:async()=>{heavy++;return null;}})};window.PLATINUM_CONCILIADOR={desmontar(){}};window.PLATINUM_GESTION_CHEQUES={montar(){mounted++;},refrescar(){mounted++;},salir(){},ocultar(){}};
 vm.createContext(b);vm.runInContext(src('62-conciliador-semanal-interfaz'),b);
 await window.PLATINUM_CONCILIADOR_SEMANAL.cheques();await settle();eq(quick,1);eq(heavy,0);ok(mounted>0);ok(!document.getElementById('cs-gestion').hidden);ok(document.getElementById('cs-cheques'));
 await window.PLATINUM_CONCILIADOR_SEMANAL.montar();eq(quick,1,'Sin recargar al repintar');eq(heavy,0);
 window.PLATINUM_CONCILIADOR_SEMANAL.salir();b.VIEW='trab';b.OBRA={id:'b',nombre:'CENTRO B'};ready=false;gate=new Promise(r=>released=r);const late=window.PLATINUM_CONCILIADOR_SEMANAL.cheques();await settle();b.OBRA={id:'c',nombre:'CENTRO C'};window.PLATINUM_CONCILIADOR_SEMANAL.salir();b.VIEW='trab';released();await late;await settle();eq(messages.length,0,messages.join(','));ok(!document.getElementById('conciliador-root').textContent.includes('CENTRO B'),'Respuesta tardía no monta centro anterior');
 console.log('PASS '+checks+' comprobaciones: carga dirigida sin diagnóstico, 1001 cheques completos, timeout adaptativo, fallos sin vaciar datos, cuatro fuentes simultáneas, doble clic, sesión/centro, precedencia de carga completa y Realtime. Sin navegador ni escrituras reales.');
})().catch(e=>{console.error(e);process.exitCode=1;});
