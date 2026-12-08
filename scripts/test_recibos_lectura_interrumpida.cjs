// Flujo documental 08/12/2026 (cliente, módulo 83): una falla transitoria del servidor (57014 statement timeout, red,
// 502/503/504) se reintenta sin sobrescribir la lectura guardada; si persiste, el archivo queda pendiente de relectura
// automática (no «Revisión pendiente» con la identidad perdida). Caso de la captura: dos XML de S36 cargados con S37
// elegido. Datos ficticios, sin red.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const window={},box=vm.createContext({window,Uint8Array,Date,AbortController,setTimeout,clearTimeout});
for(const m of ['85-lectura-asistida','83-recibos-contexto-servicio'])vm.runInContext(fs.readFileSync(`${__dirname}/../frontend/modulos/${m}.js`,'utf8'),box);
const S37={empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:37,desde:'2026-12-07',hasta:'2026-12-13'};
const S36={...S37,semana:36,desde:'2026-11-30',hasta:'2026-12-06'};
const timeout=()=>({error:{message:'canceling statement due to statement timeout',code:'57014'}});
function entorno({fallasLectura=0,fallasRegistrar=0,fallasIniciar=0,archivos=[],leerFalla=null}={}){
 const t={llamadas:[],lecturas:[],esperas:0,s:null,filas:new Map()};
 const dep={vigente:()=>true,cambio:e=>{t.s=e;},hash:async()=>'b'.repeat(64),espera:async()=>{t.esperas++;},
  archivo:(data,name)=>({name,size:3,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer}),
  rpc:async(name,{p_accion:a,p_datos:j})=>{t.llamadas.push(a);
   if(a==='CONTEXTO')return{data:{contexto:j.contexto,archivos:JSON.parse(JSON.stringify([...archivos,...t.filas.values()])),cierres:[],escritura:true}};
   if(a==='INICIAR'){if(fallasIniciar-->0)return timeout();const fila={id:'x1',datos:j.archivo,huella:j.archivo.huella,ruta:'privado/x1',estado:'RECIBIENDO'};t.filas.set('x1',fila);return{data:{...fila,ya_subido:false}};}
   if(a==='RECIBIDO')return{data:{estado:'PENDIENTE'}};
   if(a==='ABRIR'){const f=archivos.find(x=>x.id===j.archivo_id)||{id:j.archivo_id,datos:{nombre:'r.xml'}};return{data:{...f,ruta:'privado/'+f.id,huella:'b'.repeat(64),ya_subido:true}};}
   if(a==='LECTURA'){t.lecturas.push(j.lectura);if(j.lectura.error)return{data:{estado:'REVISAR',motivo:j.lectura.error}};
    if(fallasLectura-->0)return timeout();
    // El servidor detecta el periodo de las fechas (DETECTAR_PERIODO) y resuelve la identidad.
    const res={estado:'VALIDO',trabajador_id:'w36',trabajador:'PERSONA FICTICIA',contexto:S36};const fila=t.filas.get(j.archivo_id);if(fila)Object.assign(fila,{estado:'CONFLICTO',contexto:S36,datos:{...fila.datos,...j.lectura,resultado:res}});return{data:res};}
   if(a==='REGISTRAR'){if(fallasRegistrar-->0)return timeout();return{data:{estado:'ARCHIVADO',documento_id:'d-'+j.archivo_id,vinculacion:'PENDIENTE'}};}
   if(a==='PREPARAR')return{data:{estado:'LISTO',lote_id:'l',token:'t'}};
   if(a==='VERIFICAR'||name==='control_revision_recibo')return{data:{estado:'VERIFICADO'}};
   return{data:{}};},
  storage:{from:()=>({upload:async()=>({}),download:async()=>({data:new Uint8Array([1,2,3])})})},
  leer:async f=>{if(leerFalla)throw Error(leerFalla);f.datos={neto:'2400.26',desde:'2026-11-30',hasta:'2026-12-06',rfc:'XAXX010101AB1',uuid:'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE',concepto:'NOMINA'};
   f.lectura={datos:{neto:2400.26,recibos:1,percepciones:2400.26,deducciones:0},errores:[],pendientes:[]};},
  verificar:async()=>({}),incorporar:()=>{}};
 t.svc=window.PLATINUM_RECIBOS_CONTEXTO.crear(dep);return t;
}
const archivo={name:'CPH221209K10_NOM_NOMINA7158_69.XML',size:3,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};
(async()=>{
 // 1) Un tiempo de espera y luego éxito: se reintenta solo, sin enviar {error}, y queda listo en S36.
 let t=entorno({fallasLectura:1});await t.svc.abrir('o',S37);await t.svc.subir([archivo]);let f=t.s.archivos[0];
 ok(f.estado==='VALIDO'&&f.trabajador_id==='w36','Tras un 57014 la lectura se reintenta y queda lista con identidad');
 ok(f.contexto.semana===36,'El periodo se toma de las fechas del comprobante (S36), no del selector (S37)');
 ok(t.lecturas.length===2&&t.lecturas.every(l=>!l.error&&l.desde==='2026-11-30'),'Ningún reintento envía {error}: siempre la lectura real');
 ok(t.esperas===1,'Una espera antes del reintento');
 // 2) Tiempo de espera persistente: pendiente de relectura, sin perder nada en el servidor.
 t=entorno({fallasLectura:9});await t.svc.abrir('o',S37);await t.svc.subir([archivo]);f=t.s.archivos[0];
 ok(f.estado==='PENDIENTE'&&f.lectura_interrumpida===true&&/se reintenta automáticamente/.test(f.motivo),'Tras 3 intentos queda pendiente (no «Revisión pendiente»)');
 ok(t.lecturas.length===3&&t.lecturas.every(l=>!l.error),'No se sobrescribe la lectura con el error transitorio');
 ok(t.svc.resumen().excluidos.LECTURA.length===1&&t.svc.resumen().excluidos.DISCREPANCIA.length===0,'Cuenta como pendiente de lectura, no como discrepancia');
 ok(t.svc.pendientesRecuperacion()===1,'Queda en la recuperación automática del periodo');
 // 3) Histórico de producción (07/12): el servidor guardó sólo {error}; al abrir el periodo se relee del original.
 const historico={id:'h1',formato:'PDF',estado:'CONFLICTO',documento_id:null,contexto:S37,
  datos:{nombre:'r.pdf',formato:'PDF',huella:'b'.repeat(64),tamano:'3',error:'canceling statement due to statement timeout',resultado:{estado:'REVISAR',motivo:'Neto pendiente de lectura'}}};
 t=entorno({archivos:[historico]});await t.svc.abrir('o',S37);
 ok(t.svc.pendientesRecuperacion()===1,'El histórico con error transitorio se detecta para relectura');
 const r=await t.svc.recuperar();f=t.s.archivos[0];
 ok(r.releidos===1&&r.pendientes.length===0,'Recuperación automática: 1 original releído, ninguno sin resolver');
 ok(f.estado==='VALIDO'&&f.trabajador_id==='w36'&&f.contexto.semana===36,'Identidad y periodo (S36) resueltos sin «Mover al periodo» manual');
 ok(t.llamadas.includes('ABRIR')&&!t.llamadas.includes('INICIAR'),'Relee el original archivado; no vuelve a subirlo');
 ok(t.svc.pendientesRecuperacion()===0,'Una vez releído ya no queda pendiente');
 // 4) Error no transitorio (lectura ilegible): conserva el comportamiento anterior (revisión con motivo).
 t=entorno({leerFalla:'Texto ilegible'});await t.svc.abrir('o',S37);await t.svc.subir([archivo]);f=t.s.archivos[0];
 ok(f.estado==='REVISAR'&&t.lecturas.at(-1).error==='Texto ilegible'&&t.esperas===0,'Un error de lectura real no se reintenta y queda en revisión');
 // 5) Lote: un tiempo de espera al registrar se reintenta y se confirma (no «fallido»).
 t=entorno({fallasRegistrar:1});await t.svc.abrir('o',S37);await t.svc.subir([archivo]);
 const l=await t.svc.confirmarLote();
 ok(l.totales.CONFIRMADO===1&&l.totales.FALLIDO===0&&t.llamadas.filter(x=>x==='REGISTRAR').length===2,'REGISTRAR reintentado: confirmado sin fallidos');
 // 6) INICIAR con tiempo de espera transitorio: se reintenta (idempotente por huella) y el archivo continúa.
 t=entorno({fallasIniciar:1});await t.svc.abrir('o',S37);await t.svc.subir([archivo]);
 ok(t.s.archivos[0].estado==='VALIDO'&&t.llamadas.filter(x=>x==='INICIAR').length===2,'INICIAR reintentado sin marcar fallo');
 console.log(`PASS lectura interrumpida (cliente): ${n} comprobaciones (reintento, sin sobrescribir lectura, recuperación automática, periodo por fechas, lote).`);
})().catch(e=>{console.error('FAIL lectura interrumpida:',e.message);process.exit(1);});
