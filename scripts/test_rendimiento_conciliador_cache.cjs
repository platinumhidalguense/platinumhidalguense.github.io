// Caché por semana del conciliador (61-conciliacion-semanal.js): cuándo se reutiliza una lectura y cuándo no.
// - Un aviso o escritura (invalidarCache) durante la consulta: la respuesta no se guarda; volver a esa semana consulta.
// - La firma de las fuentes se toma al pedir: si las fuentes cambian durante la consulta, volver a la semana consulta.
// - Semana vigente (sin número): la firma sale de la instantánea tomada al pedir.
// - Vencimiento de 30 s: el expediente (originales, paso) puede cambiar en otra sesión sin aviso.
// - Sin cambios y dentro del plazo: se reutiliza sin solicitudes y entrega una copia nueva.
// Uso: node scripts/test_rendimiento_conciliador_cache.cjs   (MODULO_61=ruta para probar otra versión del módulo)
'use strict';
Object.assign(globalThis,require('./soporte_semana_operativa.cjs'));
const assert=require('node:assert/strict'),path=require('path');
const {useConciliacionSemanal}=require(process.env.MODULO_61?path.resolve(process.env.MODULO_61):path.join(__dirname,'../frontend/modulos/61-conciliacion-semanal.js'));
(async()=>{
 let reloj=1000,version=1;const llamadas=[],pendientes=[];const ctx={obra_id:'obra-1',usuario_id:'usuario-1'};
 const fuentes={10:'a',11:'a',20:'a',30:'a',40:'a'};
 const firma=s=>'f'+s+':'+fuentes[s];
 const instantanea=()=>{const copia={...fuentes};return s=>'f'+s+':'+copia[s];};
 const svc=useConciliacionSemanal({context:()=>ctx,ahora:()=>reloj,
  rpc:(n,p)=>{const sem=p.p_semana??30;llamadas.push(sem);const v=version;
   return new Promise(r=>pendientes.push(()=>r({data:{obra_id:'obra-1',semana:sem,detalle:{cierre:{id:'c'+sem}},expediente:{estado:{paso_actual:v}}},error:null})));}});
 const responder=async()=>{while(!pendientes.length)await new Promise(r=>setImmediate(r));pendientes.shift()();};
 const cargar=async(sem,opt={})=>{const p=svc.cargar(sem,null,{firma,instantanea,cache:true,...opt});const n=llamadas.length;await new Promise(r=>setImmediate(r));if(llamadas.length>n||pendientes.length)await responder();return p;};
 const consultas=async fn=>{const n=llamadas.length;const d=await fn();return {n:llamadas.length-n,d};};
 const casos=[];const caso=(nombre,f)=>casos.push([nombre,f]);

 caso('sin cambios: se reutiliza sin solicitudes y con copia nueva',async()=>{
  const a=await consultas(()=>cargar(10,{cache:false}));assert.equal(a.n,1);
  const b=await consultas(()=>cargar(10));assert.equal(b.n,0,'S10 desde caché');assert.notEqual(b.d,a.d,'copia nueva');assert.deepEqual(b.d,a.d);
 });
 caso('aviso durante la consulta de S10: volver a S10 consulta de nuevo',async()=>{
  svc.invalidarCache();
  const p=svc.cargar(10,null,{firma,instantanea,cache:false});await new Promise(r=>setImmediate(r));
  svc.invalidarCache();version++;await responder();await p;            // llega el aviso con la consulta en curso
  await cargar(11,{cache:false});                                       // recarga con otra clave
  const c=await consultas(()=>cargar(10));assert.equal(c.n,1,'S10 se vuelve a consultar');assert.equal(c.d.expediente.estado.paso_actual,version);
 });
 caso('firma tomada al pedir: fuentes que cambian durante la consulta no validan la respuesta',async()=>{
  const p=svc.cargar(20,null,{firma,instantanea,cache:false});await new Promise(r=>setImmediate(r));
  fuentes[20]='b';await responder();await p;                           // la fila local cambia sin aviso mientras se consulta
  const c=await consultas(()=>cargar(20));assert.equal(c.n,1,'S20 se vuelve a consultar');
  const d=await consultas(()=>cargar(20));assert.equal(d.n,0,'después, ya sin cambios, se reutiliza');
 });
 caso('semana vigente (sin número): firma de la instantánea tomada al pedir',async()=>{
  const p=svc.cargar(null,null,{firma,instantanea,cache:false});await new Promise(r=>setImmediate(r));
  fuentes[30]='b';await responder();await p;
  const c=await consultas(()=>cargar(30));assert.equal(c.n,1,'S30 se vuelve a consultar');
  await consultas(()=>cargar(null,{cache:false}));
  const d=await consultas(()=>cargar(30));assert.equal(d.n,0,'sin cambios, S30 desde la lectura de la semana vigente');
 });
 caso('vencimiento: después de 30 s se vuelve a consultar (expediente de otra sesión)',async()=>{
  await cargar(40,{cache:false});
  reloj+=29000;const a=await consultas(()=>cargar(40));assert.equal(a.n,0,'a los 29 s, desde caché');
  version++;reloj+=1500;const b=await consultas(()=>cargar(40));assert.equal(b.n,1,'a los 30.5 s, consulta');
  assert.equal(b.d.expediente.estado.paso_actual,version,'paso vigente del expediente');
 });
 caso('cambio de centro o sesión (invalidar): nada se reutiliza',async()=>{
  await cargar(10,{cache:false});svc.invalidar();const a=await consultas(()=>cargar(10));assert.equal(a.n,1);
 });
 let fallas=0;
 for(const [nombre,f] of casos){try{await f();console.log('  ok  ',nombre);}catch(e){fallas++;console.log('  FALLA',nombre,'—',e.message.split('\n')[0]);}}
 if(fallas){console.error(fallas+' caso(s) fallaron');process.exitCode=1;return;}
 console.log('PASS caché semanal del conciliador: '+casos.length+' casos (aviso durante la consulta, firma al pedir, semana vigente, vencimiento de 30 s, reutilización sin cambios, cambio de contexto).');
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
