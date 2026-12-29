// Comprobantes del banco: un PDF que no parece de la semana elegida se pregunta antes de subirlo y nada suyo se registra hasta
// que la persona confirma que sí es de esa semana; un pago tardío sigue siendo posible. También: respuestas perdidas,
// recorrido con fallas y renglones que no se pudieron leer. Código real (58, 59, 78, 79, 94, 114 y 115); servidor simulado, datos ficticios.
'use strict';const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const R=path.join(__dirname,'..'),leer=n=>fs.readFileSync(path.join(R,'frontend/modulos',n+'.js'),'utf8');
for(const m of ['121-guardado-confirmado','122-contexto-archivo-noi'])vm.runInThisContext(leer(m));
const core=require('../frontend/modulos/58-conciliador-core.js'),persistencia=require('../frontend/modulos/59-conciliador-persistencia.js'),api=require('../frontend/modulos/78-banco-historico-servicio.js'),apoyo=require('./soporte_semana_operativa.cjs');
let n=0;const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(j(a),j(b),m);n++;},ok=(v,m)=>{assert(v,m);n++;},tick=async(k=60)=>{for(let i=0;i<k;i++)await new Promise(r=>setImmediate(r));};
const NOM=['PEREZ JUAN','LOPEZ ANA'],MX=f=>f.split('-').reverse().join('/');
const pdf=(sem,fecha,otra='')=>`Pago global de nomina ${sem?'· Semana '+sem:''} Nombre del grupo de pago NOMINA Número de registros 2 Importe total 2,101.00 ${NOM.map((x,i)=>`${MX(fecha)} *000${i} ${x} - Exitoso 1,0${i}${i?1:0}.${i?'00':'00'} MXN`).join(' ')} ${otra}`;
// Servidor mínimo con la forma de control_importacion_bancaria: revisión que sube con cada cambio y huella por fila.
function servidor(){
 const s={archivos:new Map(),llamadas:[],pagos:[],cortar:{},error:{}};
 s.rpc=async(fn,{p_accion:a,p_datos:d})=>{if(fn==='control_importacion_contexto')return{error:{code:'PGRST202',message:'Could not find the function'}};
  if(fn==='control_importacion_pendientes'){const filas=[...s.archivos.values()].map(x=>{const m=x.propuesta.records?.length||0,k=s.pagos.filter(p=>p.a===x.id).length;return{id:x.id,nombre:x.nombre,estado:x.estado,operaciones:m,asociadas:m,registradas:k,finales:k,exitosas:m,exitosas_sin_registrar:m-k,pendiente:m>k};});return{data:{filas,totales:{archivos:filas.length,pendientes:filas.filter(x=>x.pendiente).length}}};}
  s.llamadas.push(a);const f=s.archivos.get(d.archivo_id),dar=x=>s.cortar[a]>0&&s.cortar[a]--?{error:{message:'TypeError: Failed to fetch'}}:{data:structuredClone(x)};
  if(s.error[a]){const m=s.error[a];if(--m.veces<=0)delete s.error[a];return{error:m.error};}
  if(a==='CONTEXTO')return{data:{obra_id:'O',personas:NOM.map((x,i)=>({id:'W'+i,nombre:x,cuenta:'111111000'+i})),fuentes:[],archivos:[...s.archivos.values()].map(x=>structuredClone(x)),puede_importar:true,puede_conciliar:true}};
  if(a==='INICIAR'){let x=[...s.archivos.values()].find(x=>x.sha256===d.sha256);if(!x){x={id:'A'+(s.archivos.size+1),obra_id:'O',nombre:d.nombre,sha256:d.sha256,contexto:d.contexto,ruta:'r',revision:1,estado:'SUBIENDO',propuesta:{}};s.archivos.set(x.id,x);}else x={...x,repetido:true};return dar(x);}
  if(a==='ARCHIVADO'){f.estado='ARCHIVADO';f.revision++;return dar(f);}
  if(a==='PROPUESTA'){if(d.revision!==f.revision)return{error:{code:'P0001',message:'La lectura cambió en otra sesión'}};f.propuesta=structuredClone(d.propuesta);f.estado='LEIDO';f.revision++;return dar(f);}
  if(a==='ABRIR')return{data:{...structuredClone(f),resoluciones:s.pagos.filter(p=>p.a===f.id).map(p=>({fila:p.fila,estado:'CONCILIADO',resultado:{fila:p.fila,estado:'CONCILIADO',conciliado:true}}))}};
  if(a==='PREVISUALIZAR')return{data:{archivo_id:f.id,revision:f.revision,filas:f.propuesta.records.map((r,i)=>({fila:i+1,estado:s.pagos.some(p=>p.a===f.id&&p.fila===i+1)?'YA_CONCILIADO':'LISTO',huella:'H'+i,trabajador_id:r.trabajador_id,fuente:{clave:'OB'+i,semana:f.contexto.semana},opciones:[],cheques:[],pagos_similares:[],accion_cheque:'NINGUNA'}))}};
  if(a==='CONFIRMAR'){for(const c of d.confirmaciones)s.pagos.push({a:f.id,fila:c.fila,semana:f.contexto.semana});f.revision++;return{data:{resultados:d.confirmaciones.map(c=>({fila:c.fila,estado:'CONCILIADO',conciliado:true})),revision:f.revision}};}
  return{data:{}};};
 return s;}
function pantalla(s,hoy='2026-12-28'){
 const {window,document}=parseHTML('<html><body><div id="modals"></div><div id="modal2"></div></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._v=String(v);}});
 const avisos=[],preguntas=[],id=k=>document.getElementById(k),box={window:null,document,console,Date,Number,String,Array,Object,Map,Set,Promise,Error,Math,JSON,Uint8Array,setTimeout,clearTimeout,setImmediate,
  File:class{constructor(p,name){this.name=name;}},USER:{id:'U'},OBRA:{id:'O',empresa_codigo:'P'},OBRAS:[{id:'O',nombre:'CENTRO FICTICIO',empresa_codigo:'P'}],EMPRESAS:{P:{corto:'P'}},empresaDeObra:o=>o.empresa_codigo,semObra:()=>39,today:()=>hoy,
  $:id,esc:x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money:x=>Number(x).toFixed(2),
  modal:h=>{id('modals').innerHTML='<div class="overlay">'+h+'</div>';},modal2:h=>{id('modal2').innerHTML='<div class="overlay">'+h+'</div>';},closeModal:()=>{id('modals').innerHTML='';},closeModal2:()=>{id('modal2').innerHTML='';},
  ctrlTabla:(h,rows,vacio)=>'<table><tbody>'+(rows.length?rows.join(''):vacio||'')+'</tbody></table>',toast:(m,k)=>avisos.push([m,k]),markWrite(){},confirm:t=>{preguntas.push(t);return true;},
  PLATINUM_CONCILIADOR_CORE:core,PLATINUM_BANCO_HISTORICO:api,parsePagoGlobal:()=>[],parsePagoIndividual:()=>[],IA_FN:{},iaLlamar:async()=>({ok:false}),textoError:e=>String(e?.message??e),sha256Hex:async b=>crypto.createHash('sha256').update(Buffer.from(b)).digest('hex'),
  sb:{rpc:s.rpc,storage:{from:()=>({upload:async()=>({})})}},pdfjsLib:{getDocument:({data})=>({promise:Promise.resolve({numPages:1,getPage:async()=>({getTextContent:async()=>({items:[{str:Buffer.from(data).toString()}]})}),destroy:async()=>{}})})}};
 box.window=box;vm.createContext(Object.assign(box,apoyo));box.module=undefined;vm.runInContext(leer('94-jornada-extra-core'),box);for(const m of ['121-guardado-confirmado','79-importacion-bancaria-interfaz'])vm.runInContext(leer(m),box);
 const q=x=>document.querySelector(x),clic=async x=>{const b=q(x);assert(b,'no está '+x);b.click();await tick();};
 const subir=async(nombre,texto)=>{const f=q('[data-bh-files]'),b=Buffer.from(texto);Object.defineProperty(f,'files',{configurable:true,value:[{name:nombre,size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}]});f.dispatchEvent(new window.Event('change',{bubbles:true}));await tick();};
 return{box,q,clic,subir,avisos,preguntas,texto:x=>(q(x)?.textContent||'').replace(/\s+/g,' ')};}
const abrir=async(s,o={})=>{const p=pantalla(s,o.hoy);await p.box.PLATINUM_IMPORTACION_BANCARIA.abrir({obra_id:'O',semana:39,anio:2026,...o});await tick();return p;};
(async()=>{
 // S38: 14 al 20/12/2026. S39: 21 al 27/12/2026.
 {// 1) Decir que no: no se sube nada.
  const s=servidor(),p=await abrir(s);await p.subir('banco.pdf',pdf(38,'2026-12-18'));
  ok(/¿De qué periodo son estos pagos\?/.test(p.texto('#modal2'))&&/semana 38/.test(p.texto('#modal2')),'pregunta antes de subir, con el motivo');
  ok(!s.llamadas.includes('INICIAR'),'todavía no se subió nada');await p.clic('#modal2 [data-bp="NO"]');
  eq([s.archivos.size,s.pagos.length],[0,0],'«No subirlo» no deja archivo ni pagos');}
 {// 2) Pasarlo a su semana: se archiva y se registra en la 38, no en la 39.
  const s=servidor(),p=await abrir(s);await p.subir('banco.pdf',pdf(38,'2026-12-18'));ok(/Son de la semana 38/.test(p.texto('#modal2 [data-bp="CAMBIAR"]')),'propone la semana del archivo');
  await p.clic('#modal2 [data-bp="CAMBIAR"]');eq([...s.archivos.values()].map(a=>a.contexto.semana),[38],'archivado en la semana 38');}
 {// 3) Pago tardío legítimo: se confirma una vez, queda guardado quién y qué confirmó, y se registra.
  const s=servidor(),p=await abrir(s,{semana:38});await p.subir('banco.pdf',pdf(null,'2026-12-24'));ok(/24\/12\/2026/.test(p.texto('#modal2')),'dice la fecha que no corresponde');
  await p.clic('#modal2 [data-bp="SI"]');const a=[...s.archivos.values()][0];eq([a.contexto.semana,a.propuesta.periodo_confirmado.fechas,a.propuesta.periodo_confirmado.usuario_id],[38,['2026-12-24'],'U'],'la confirmación queda en el original');
  await p.clic('[data-bh="lote"]');eq(s.pagos.map(x=>x.semana),[38,38],'los pagos tardíos sí se registran');}
 {// 4) Lo normal no pregunta: su semana, y lo que el banco aplicó el lunes siguiente.
  const s=servidor(),p=await abrir(s);await p.subir('a.pdf',pdf(39,'2026-12-25'));await p.subir('b.pdf',pdf(null,'2026-12-28'));
  eq([p.q('#modal2 [data-bp]')===null,[...s.archivos.values()].map(a=>[a.contexto.semana,!!a.propuesta.periodo_confirmado])],[true,[[39,false],[39,false]]],'sin preguntas en el camino normal');}
 {// 4b) Manda lo que dice el PDF: con «Semana 38» adentro y «semana 39» en el nombre se pregunta. Con texto de la 39, un nombre equivocado no.
  let s=servidor(),p=await abrir(s);await p.subir('Pago semana 39.pdf',pdf(38,'2026-12-19'));ok(/dice semana 38/.test(p.texto('#modal2'))&&/Son de la semana 38/.test(p.texto('#modal2 [data-bp="CAMBIAR"]')),'el nombre no tapa lo que dice el PDF');
  await p.clic('#modal2 [data-bp="NO"]');eq(s.archivos.size,0,'nada archivado en la 39');ok(/1 no se subió\./.test(p.texto('[data-bh-mensaje]')),'mensaje en singular: '+p.texto('[data-bh-mensaje]'));
  await p.subir('Pago semana 39.pdf',pdf(null,'2026-12-19'));ok(/19\/12\/2026/.test(p.texto('#modal2')),'el nombre tampoco da por buenas unas fechas anteriores');await p.clic('#modal2 [data-bp="NO"]');
  await p.subir('Pago semana 38.pdf',pdf(39,'2026-12-25'));eq([p.q('#modal2 [data-bp]')===null,s.archivos.size],[true,1],'el PDF dice su semana: no se pregunta por el nombre');}
 {// 4c) Si el lunes es descanso obligatorio, el banco aplica el martes: tampoco se pregunta. El miércoles, sí.
  const s=servidor(),p=await abrir(s,{semana:44,anio:2027,hoy:'2027-02-04'});await p.subir('martes.pdf',pdf(null,'2027-02-02'));eq([p.q('#modal2 [data-bp]')===null,s.archivos.size],[true,1],'martes después de un lunes inhábil');
  await p.subir('miercoles.pdf',pdf(null,'2027-02-03'));ok(/03\/02\/2027/.test(p.texto('#modal2')),'un día más tarde sí se pregunta');await p.clic('#modal2 [data-bp="NO"]');}
 {// 4d) El mismo PDF ya estaba archivado en otra semana: conserva la suya y se dice al subirlo y antes de registrar. Si es la misma, nada.
  const s=servidor(),t=pdf(38,'2026-12-18'),p=await abrir(s);await p.subir('b.pdf',t);await p.clic('#modal2 [data-bp="SI"]');await p.subir('b.pdf',t);await p.clic('#modal2 [data-bp="SI"]');ok(!/OJO/.test(p.texto('[data-bh-mensaje]')),'misma semana: sin aviso');
  const p2=await abrir(s,{semana:38});await p2.subir('b.pdf',t);ok(/ya estaba archivado en la semana 39/.test(p2.texto('[data-bh-mensaje]')),'lo dice al subirlo: '+p2.texto('[data-bh-mensaje]'));
  await p2.clic('[data-bh="subidos-lote"]');ok(p2.preguntas.some(x=>/OJO: «b.pdf» ya estaba archivado en la semana 39/.test(x)),'y antes de registrar: '+p2.preguntas.join('|').slice(0,300));}
 {// 5) Original que ya estaba archivado en la semana equivocada: ningún camino lo registra sin confirmarlo.
  const s=servidor(),p0=await abrir(s,{semana:39});await p0.subir('viejo.pdf',pdf(39,'2026-12-25'));const a=[...s.archivos.values()][0];a.propuesta.records.forEach(r=>{r.fecha='2026-12-18';});a.propuesta.paginas[0].texto=pdf(38,'2026-12-18');a.nombre='viejo.pdf';s.pagos.length=0;
  const p=await abrir(s,{archivo_id:a.id});ok(/No parece/i.test(p.texto('[data-bh-otro-periodo]')),'aviso rojo en el original');
  await p.clic('[data-bh="pendientes-lote"]');eq(s.pagos.length,0,'«Registrar lo listo» no registra nada');ok(p.avisos.some(([m,k])=>k==='err'&&/no parecen del periodo elegido/.test(m)),'y lo dice en rojo');
  const svc=api.crear({context:()=>({obra_id:'O',usuario_id:'U',firma:'x'}),rpc:s.rpc,storage:{},core,legacy:{},hash:async()=>'',file:()=>null,paginas:async()=>[],periodo:()=>({desde:'2026-12-21',hasta:'2026-12-27',numeros:[39],nombre:'la semana 39'}),cambio(){},onConfirmed(){}});
  await svc.abrir(a.contexto);await svc.seleccionar(a.id);await svc.revisar();await assert.rejects(svc.confirmar([{fila:1,huella:'H0'}]),/No parece de la semana 39/);n++;eq(s.pagos.length,0,'el pie tampoco');
  await svc.confirmarPeriodo();await svc.revisar();await svc.confirmar([{fila:1,huella:'H0'}]);eq(s.pagos.length,1,'confirmado expresamente, sí se registra');}
 {// 6) Se guarda y se pierde la respuesta: no dice que falló. Si de verdad no se guardó, lo dice y la casilla queda como está guardada.
  const s=servidor(),p=await abrir(s);await p.subir('a.pdf',pdf(39,'2026-12-25'));const a=[...s.archivos.values()][0];s.cortar.PROPUESTA=1;p.avisos.length=0;
  let c=p.q('[data-bh-sel="0"]');c.checked=false;c.dispatchEvent(new p.box.document.defaultView.Event('change',{bubbles:true}));await tick();
  eq([a.propuesta.records[0].seleccionado,p.avisos.filter(x=>x[1]==='err').length],[false,0],'respuesta perdida: reconocida como guardada, sin error');
  s.error.PROPUESTA={veces:1,error:{message:'TypeError: Failed to fetch'}};c=p.q('[data-bh-sel="0"]');c.checked=true;c.dispatchEvent(new p.box.document.defaultView.Event('change',{bubbles:true}));await tick();
  ok(p.avisos.some(([m,k])=>k==='err'&&/No se guardó/.test(m)),'sin guardar: aviso rojo');eq([a.propuesta.records[0].seleccionado,p.q('[data-bh-sel="0"]').hasAttribute('checked')],[false,false],'la casilla muestra lo que está guardado');}
 {// 7) Recorrido con un original que falla: no termina en verde y ofrece reintentar sólo ése.
  const s=servidor(),p=await abrir(s);await p.subir('a.pdf',pdf(39,'2026-12-25'));await p.subir('b.pdf',pdf(39,'2026-12-24'));p.avisos.length=0;s.error.ABRIR={veces:1,error:{code:'P0001',message:'Falla ficticia'}};
  await p.clic('[data-bh="pendientes-lote"]');ok(p.avisos.some(([m,k])=>k==='err'&&/no se terminaron de registrar/.test(m))&&!p.avisos.some(x=>x[1]==='ok'),'aviso rojo, sin verde');
  const antes=s.pagos.length;ok(antes===2&&/Reintentar ese original/.test(p.texto('[data-bh="reintentar-originales"]')),'se registró el otro y se ofrece reintentar');
  await p.clic('[data-bh="reintentar-originales"]');eq([s.pagos.length,new Set(s.pagos.map(x=>x.a+x.fila)).size],[4,4],'el reintento completa sin repetir');}
 {// 8) Un renglón que el lector no entiende se dice, aunque el PDF no traiga su número de registros.
  const l=core.leerTradicional('RESUMEN GENERAL 22/12/2026 *0001 PEREZ JUAN - Exitoso 1,000.00 MXN 22/12/2026 *0956 RUIZ EVA - En tramite 750.00 MXN 22/12/2026 *0002 LOPEZ ANA - Exitoso 1,011.00 MXN',{});
  eq(l.records.map(r=>r.importe),[1000,1011],'los demás renglones se conservan completos');const v=core.revisarBanco(l,'');ok(v.errores.some(x=>/no se pudo leer/.test(x)&&/RUIZ EVA/.test(x)),'dice cuál no se leyó');}
 {// 9) Nombre de archivo larguísimo: se recorta conservando su extensión.
  let nombre='';const c=persistencia.useEstadoConciliacion({context:()=>({obra_id:'O',usuario_id:'U'}),hash:async()=>'h',storage:{from:()=>({upload:async()=>({})})},
   rpc:async(f,p)=>{if(p.p_accion==='ARCHIVO_INICIAR')nombre=p.p_datos.nombre;return{data:{id:'x',cierre_id:'c',obra_id:'O',estado:'ARCHIVADO',ruta:'r',revision:1}};}});
  c.adoptar({obra_id:'O',cierre_id:'c',estado:{id:'e',revision:1},archivos:[],resumen:{}});await c.subir({name:'N'.repeat(300)+'.xlsx',size:3,type:'',arrayBuffer:async()=>new ArrayBuffer(3)},1);
  eq([nombre.length<=180,nombre.endsWith('.xlsx')],[true,true],'nombre de NOI recortado');}
 console.log(`PASS comprobantes del banco por periodo: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
