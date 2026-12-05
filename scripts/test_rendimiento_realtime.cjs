// Realtime por centro (2026-12-05) con el RealtimeClient REAL de @supabase/realtime-js, sin red (socket a un puerto
// cerrado de 127.0.0.1): cambiar de centro varias veces nunca lanza ni impide abrir el centro, cada centro tiene su
// canal de datos con nombre único y filtros propios, la presencia queda en un solo canal compartido y los canales
// anteriores se retiran. Además, con un cliente simulado: un SUBSCRIBED que llega después de agotar la espera de
// enfocar() relee como una reconexión, y uno a tiempo no relee.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..');
let RealtimeClient;
try{({RealtimeClient}=require(require.resolve('@supabase/realtime-js',{paths:[__dirname]})));}
catch(e){console.log('ALCANCE PÚBLICO test_rendimiento_realtime: falta @supabase/realtime-js en scripts/node_modules (npm ci en scripts); se omite.');process.exit(0);}
if(typeof WebSocket!=='function'){console.log('ALCANCE PÚBLICO test_rendimiento_realtime: este Node no tiene WebSocket global; se omite.');process.exit(0);}
const limite=setTimeout(()=>{console.error('test_rendimiento_realtime: tiempo límite agotado');process.exit(1);},60000);
const caja={setTimeout,clearTimeout,console};vm.createContext(caja);vm.runInContext(fs.readFileSync(path.join(raiz,'platinum-sync.js'),'utf8'),caja);
const core=caja.PLATINUM_SYNC;let checks=0;const ok=(v,m)=>{assert(v,m);checks++;};
const filtros=(t,o)=>t==='obras'?null:t==='documentos'?['obra_id=eq.'+o,'categoria=eq.ACUSE_IMSS']:['obra_id=eq.'+o];
const esperar=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 // 1) Cliente real, sin conexión: varios cambios de centro.
 const client=new RealtimeClient('ws://127.0.0.1:9/realtime/v1',{params:{apikey:'clave-ficticia'},logger:()=>{},timeout:300,reconnectAfterMs:()=>60000});
 let obra=null;const estados=[];let relecturas=0;
 const rt=core.connect({client,userId:'sesion-ficticia',getObraId:()=>obra,filtros,onStatus:s=>estados.push(s),canRefresh:()=>true,refresh:async()=>{relecturas++;return true;},apply:()=>true,setTimer:setTimeout,clearTimer:clearTimeout});
 const datos=()=>client.getChannels().filter(c=>c.topic.startsWith('realtime:platinum-rt-datos:'));
 for(const id of ['A','B','A','C','B','A','A']){
  obra=id;let r,error=null;
  try{r=await rt.enfocar();}catch(e){error=e;}
  ok(!error,'enfocar('+id+') no lanza: '+(error&&error.message));ok(r===true||r===false,'enfocar('+id+') resuelve');
  await esperar(20);
  const activos=datos();
  ok(activos.length===1&&activos[0].topic.startsWith('realtime:platinum-rt-datos:'+id+':'),'Un solo canal de datos y es del centro '+id+': '+activos.map(c=>c.topic).join(','));
  const filtrosCanal=(activos[0].bindings.postgres_changes||[]).map(b=>b.filter.filter).filter(Boolean);
  ok(filtrosCanal.includes('obra_id=eq.'+id)&&filtrosCanal.includes('categoria=eq.ACUSE_IMSS')&&!filtrosCanal.some(f=>f.includes('obra_id=eq.')&&f!=='obra_id=eq.'+id),'Filtros del centro '+id);
  ok(client.getChannels().filter(c=>c.topic==='realtime:platinum-rt').length===1,'Presencia en un solo canal compartido');
 }
 const nombres=new Set();for(const id of ['B','C']){obra=id;await rt.enfocar();nombres.add(datos()[0].topic);}
 ok(nombres.size===2,'Cada enfoque usa un nombre de canal nuevo (realtime-js devuelve el canal existente si se repite)');
 ok(!estados.some(s=>s.transport==='connected'),'Sin red no se anuncia conexión');
 rt.stop();await esperar(20);ok(client.getChannels().length===0,'stop() retira datos y presencia');client.disconnect();

 // 2) Cliente simulado conectado: SUBSCRIBED tardío (espera agotada) relee; a tiempo no relee.
 const canales=[];let demora=10,secuencia=null;
 const falso={channel:(nombre)=>{const c={nombre,on(){return c;},subscribe(cb){const s=secuencia||[[demora,'SUBSCRIBED']];for(const [d,st] of s)setTimeout(()=>cb(st),d);return c;},presenceState:()=>({}),track:async()=>'ok'};canales.push(c);return c;},removeChannel:async()=>'ok'};
 let obra2=null,relee=0;
 const rt2=core.connect({client:falso,userId:'u',getObraId:()=>obra2,filtros,onStatus(){},canRefresh:()=>true,refresh:async()=>{relee++;return true;},apply:()=>true,setTimer:setTimeout,clearTimer:clearTimeout,delay:5});
 await esperar(50);
 obra2='A';demora=10;let r2=await rt2.enfocar(200);await esperar(80);
 ok(r2===true&&relee===0,'SUBSCRIBED a tiempo: no relee (la lectura del centro es posterior)');
 obra2='B';demora=300;r2=await rt2.enfocar(100);ok(r2===false,'Espera agotada: enfocar resuelve sin suscripción');
 await esperar(400);ok(relee===1,'SUBSCRIBED tardío tras espera agotada: relee como reconexión ('+relee+')');
 // Volver a elegir el mismo centro mientras su canal aún se une: espera acotada y relectura al llegar SUBSCRIBED.
 obra2='C';demora=400;const previa=relee;r2=await rt2.enfocar(100);ok(r2===false,'Centro C: espera agotada');
 let t0=Date.now();r2=await rt2.enfocar(100);const tardo=Date.now()-t0;
 ok(r2===false&&tardo<250,'Mismo centro aún uniéndose: espera acotada ('+tardo+' ms), no indefinida');
 await esperar(450);ok(relee===previa+1,'El SUBSCRIBED tardío del mismo centro relee una vez ('+(relee-previa)+')');
 t0=Date.now();r2=await rt2.enfocar(100);ok(r2===true&&Date.now()-t0<50,'Mismo centro ya unido: resuelve de inmediato');
 // Error del canal antes de la primera unión y nueva unión dentro de la espera: el hueco entre ambos debe releerse.
 obra2='D';secuencia=[[10,'CHANNEL_ERROR'],[100,'SUBSCRIBED']];const previaD=relee;r2=await rt2.enfocar(300);
 await esperar(450);secuencia=null;ok(relee===previaD+1,'CHANNEL_ERROR antes del primer SUBSCRIBED: la unión posterior relee una vez ('+(relee-previaD)+')');
 rt2.stop();
 clearTimeout(limite);
 console.log('PASS '+checks+' comprobaciones de Realtime por centro con @supabase/realtime-js real (sin red) y relectura tras espera agotada.');
 process.exit(0);
})().catch(e=>{console.error(e);clearTimeout(limite);process.exit(1);});
