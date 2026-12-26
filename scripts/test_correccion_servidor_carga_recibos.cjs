// Carga de recibos: avance total, tres a la vez (XML antes que PDF), «Detener», relectura tras una pausa y clic fuera.
'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom'),{modulo}=require('./soporte_correccion_servidor.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;},si=(v,m)=>{assert(v,m);n++;};
const tick=(ms=0)=>new Promise(r=>setTimeout(r,ms));
function servicio({alLeer}={}){
 const window={PLATINUM_ESPERA_REINTENTO:()=>Promise.resolve()},box=vm.createContext({window,Uint8Array,Date,AbortController,setTimeout,clearTimeout,URL});
 for(const m of ['85-lectura-asistida','83-recibos-contexto-servicio'])vm.runInContext(modulo(m),box);
 const h={window,orden:[],activos:0,maximo:0,filas:new Map(),estado:null,ocupado:false,fotos:[]};
 h.svc=window.PLATINUM_RECIBOS_CONTEXTO.crear({vigente:()=>true,cambio:(e,b)=>{h.estado=e;h.ocupado=b;if(e?.carga)h.fotos.push({...e.carga});},
  hash:async b=>Buffer.from(b).toString('hex').padEnd(64,'0'),archivo:(d,name)=>({name,size:1,arrayBuffer:async()=>new Uint8Array([1]).buffer}),
  rpc:async(_,{p_accion:a,p_datos:j})=>{
   if(a==='CONTEXTO')return{data:{contexto:{...j.contexto,desde:'2026-05-25',hasta:'2026-05-31'},archivos:[],cierres:[],escritura:true}};
   if(a==='INICIAR'){h.orden.push(j.archivo.nombre);h.activos++;h.maximo=Math.max(h.maximo,h.activos);const f={id:j.archivo.huella,datos:j.archivo,huella:j.archivo.huella,ruta:'r/'+j.archivo.huella,estado:'RECIBIENDO'};h.filas.set(f.id,f);return{data:{...f,ya_subido:false}};}
   if(a==='RECIBIDO')return{data:{estado:'PENDIENTE'}};
   if(a==='LECTURA')return{data:{estado:j.lectura.neto?'VALIDO':'REVISAR'}};
   return{data:{estado:'PENDIENTE'}};
  },storage:{from:()=>({upload:async()=>{await tick(2);return{};},download:async()=>({data:new Uint8Array([1])})})},
  leer:async f=>{const nombre=f.file?.name||f.datos?.nombre;await tick(2);h.activos=Math.max(0,h.activos-1);f.datos={nombre,neto:'100.00'};f.lectura={datos:{neto:100,recibos:1},errores:[],pendientes:[]};await alLeer?.(f,nombre,h);},
  verificar:async()=>({}),fragmento:async()=>({}),incorporar(){}});
 return h;
}
const archivo=(nombre,b)=>({name:nombre,size:2,arrayBuffer:async()=>new Uint8Array([b,b>>8]).buffer});
const ctx={empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:9};
(async()=>{
 {const h=servicio();await h.svc.abrir('o',ctx);
  const files=[...Array.from({length:6},(_,i)=>archivo('p'+i+'.pdf',i+1)),...Array.from({length:4},(_,i)=>archivo('x'+i+'.xml',i+100)),archivo('copia.pdf',1),archivo('notas.txt',77)];
  const c=await h.svc.subir(files);
  eq([c.total,c.procesados,c.listos,c.fallidos,c.repetidos,c.en_curso,c.detenida],[12,12,10,1,1,false,false],'cuenta total: listos, no completados y repetidos');
  eq(h.maximo,3,'tres a la vez');eq(h.orden.slice(0,4).every(x=>x.endsWith('.xml')),true,'todos los XML antes que los PDF');
  eq(h.orden.length,10,'el repetido y el de otro tipo no se envían');si(h.fotos.some(f=>f.en_curso&&f.procesados>0&&f.procesados<12),'el avance se informa durante la carga');eq(h.ocupado,false);}
 {const h=servicio();await h.svc.abrir('o',ctx);const p=h.svc.subir(Array.from({length:12},(_,i)=>archivo('p'+i+'.pdf',i+1)));
  while(!(h.estado.carga?.procesados>=2))await tick(1);h.svc.detener();si(h.estado.carga.deteniendo,'avisa que se está deteniendo');const c=await p;
  si(c.detenida&&c.procesados<12&&c.sin_subir===12-c.procesados,'se detiene y dice cuántos no se subieron');eq(c.procesados,h.orden.length,'los que ya habían empezado terminan completos');
  const c2=await h.svc.subir(Array.from({length:12},(_,i)=>archivo('p'+i+'.pdf',i+1)));eq([c2.procesados,c2.detenida],[12,false],'después se puede continuar con la misma selección');eq(h.estado.archivos.length,12,'sin duplicar los que ya estaban');}
 {let pausa=true;const leidos=[];const h=servicio({alLeer:(f,nombre)=>{leidos.push(nombre);f.vision_pausada=false;if(nombre==='p1.pdf'&&pausa){pausa=false;f.vision_pausada=true;f.datos.neto=null;f.lectura.datos.neto=null;}}});
  h.window.PLATINUM_LECTURA_HIBRIDA={pausaRestante:()=>5};await h.svc.abrir('o',ctx);await h.svc.subir([archivo('p0.pdf',1),archivo('p1.pdf',2)]);
  eq(leidos.filter(x=>x==='p1.pdf').length,2,'la lectura que coincidió con una pausa se repite sola');si(h.fotos.some(f=>f.esperando===1),'mientras tanto lo dice');}
 // Pantalla: contador, botón Detener activo durante la carga y clic fuera que no la corta.
 {const {document,window}=parseHTML('<div id="modals"></div>'),$=id=>document.getElementById(id),avisos=[];let dep,detenido=0,ocupado=false,est;
  window.PLATINUM_RECIBOS_CONTEXTO={crear:d=>(dep=d,{ocupado:()=>ocupado,cerrar(){},estado:()=>est,detener:()=>detenido++,pendientesRecuperacion:()=>0,abrir:async(o,c)=>{est={obra_id:o,contexto:{...c,desde:'2026-05-25',hasta:'2026-05-31'},archivos:[],cierres:[],escritura:true};dep.cambio(est,false);}})};
  window.PLATINUM_ARCHIVO_RECIBOS={leerArchivo(){}};const o={id:'o',empresa_codigo:'PLATINUM',nombre:'Centro ficticio'};
  const s=vm.createContext({window,document,$,USER:{id:'u'},OBRA:o,OBRAS:[o],EMPRESAS:{},empresaDeObra:x=>x.empresa_codigo,modal:h=>{$('modals').innerHTML=h;},closeModal(){$('modals').innerHTML='';},semObra:()=>9,sha256Hex(){},sb:{rpc:async()=>({})},Date,File:class{},toast:m=>avisos.push(m),confirm:()=>true,esc:x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')});
  vm.runInContext(modulo('84-recibos-contexto-interfaz'),s);await window.PLATINUM_ARCHIVO_LIBRE.abrir({semana:9,anio:2026});const host=$('modals').firstElementChild,q=x=>host.querySelector(x);
  eq(q('[data-rl="detener"]'),null,'sin carga no hay botón Detener');eq(window.PLATINUM_ARCHIVO_LIBRE.antesCerrar(),true,'sin carga la ventana cierra normal');
  ocupado=true;est.carga={total:200,procesados:57,listos:50,revisar:6,fallidos:1,repetidos:0,en_curso:true};dep.cambio(est,true);
  assert.match(q('[data-rl-carga]').textContent,/57 de 200 · 50 listos o registrados · 6 por revisar · 1 no se completaron/);n++;
  eq([q('[data-rl="detener"]').disabled,window.PLATINUM_ARCHIVO_LIBRE.antesCerrar(),avisos.length],[false,false,1],'clic fuera: avisa y no cierra; Detener sigue activo');
  await host.onclick({target:q('[data-rl="detener"]')});eq(detenido,1,'Detener llega al servicio aunque esté ocupado');
  ocupado=false;est.carga={total:200,procesados:60,listos:55,revisar:4,fallidos:1,repetidos:0,en_curso:false,detenida:true,sin_subir:140};dep.cambio(est,false);
  assert.match(q('[data-rl-carga]').textContent,/Carga detenida.*140 no se subieron/);n++;}
 // closeModal (clic en el fondo o Escape) consulta a la ventana antes de cerrar.
 si(/PLATINUM_ARCHIVO_LIBRE\?\.antesCerrar\?\.\(\)===false/.test(require('./soporte_correccion_servidor.cjs').extraer(modulo('00-configuracion-utilidades'),['closeModal'])),'closeModal pregunta a la carga de recibos');
 console.log('PASS carga de recibos: '+n+' comprobaciones.');
})().catch(e=>{console.error(e);process.exitCode=1;});
