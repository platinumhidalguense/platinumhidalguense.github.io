// Comprobantes bancarios 11/12/2026. Datos ficticios; sin navegador ni red.
// 1) Lector: el banco recorta el nombre (campo de longitud fija) o cambia una letra (B/V). Con la cuenta de la ficha única,
//    la variante en ambos sentidos identifica a la persona; sin cuenta, con nombre incompleto o anagrama, no.
// 2) Periodo sin nómina: ninguna operación del original tiene obligación de su semana (sin conciliación NOI guardada,
//    nómina autorizada ni recibos timbrados). Aviso explícito y motivo real por operación (antes: «obligación en otro periodo (S36)»).
// 3) «Confirmar importación y conciliación» (pie) por tramos: una sola llamada con cientos de operaciones excedía el
//    límite del servidor y se revertía completa sin registrar nada.
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const core=require('../frontend/modulos/58-conciliador-core.js'),api=require('../frontend/modulos/78-banco-historico-servicio.js');
let n=0;const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(j(a),j(b),m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const clone=x=>JSON.parse(JSON.stringify(x)),tick=async()=>{for(let i=0;i<25;i++)await new Promise(r=>setImmediate(r));};

// ---------- 1) Lector (núcleo) ----------
{
 const P=[{id:'A',nombres:'ROSA ELENA',primer_apellido:'VILLASEÑOR DE LOS SANTOS',segundo_apellido:'IBARRA',cuenta:'1111114455'},
  {id:'B',nombres:'PEDRO PABLO',primer_apellido:'ESCOBAR',segundo_apellido:'NAVA',cuenta:'2222226677'},
  {id:'C',nombres:'MARTA',primer_apellido:'LUNA',segundo_apellido:'SOTO',cuenta:'3333338899'}];
 const a1=core.asociar({titular:'ROSA ELENA VILLASENOR DE LOS SANT IBARRA',mask:'4455'},P);
 eq([a1.estado,a1.trabajador_id,a1.metodo],['COINCIDE','A','NOMBRE_VARIANTE_Y_CUENTA'],'apellido recortado por el banco + cuenta de la ficha: coincide');
 ok(/abrevia o escribe distinto/.test(a1.aviso),'la variante deja aviso visible');
 const a2=core.asociar({titular:'PEDRO PABLO ESCOVAR NAVA',mask:'6677'},P);
 eq([a2.estado,a2.trabajador_id,a2.metodo],['COINCIDE','B','NOMBRE_VARIANTE_Y_CUENTA'],'una letra distinta (B/V) + cuenta: coincide');
 eq(core.asociar({titular:'PEDRO NAVA',mask:'6677'},P).estado,'REVISAR_NOMBRE','nombre incompleto (faltan palabras de la ficha): sigue por revisar');
 eq(core.asociar({titular:'ATRAM ANUL OTOS',mask:'8899'},P).estado,'REVISAR_NOMBRE','nombre distinto con la cuenta: sigue por revisar');
 eq(core.asociar({titular:'PEDRO PABLO ESCOVAR NAVA',mask:'0000'},P).metodo,null,'variante sin la cuenta de la ficha: no se asocia');
 eq(core.asociar({titular:'PEDRO PABLO ESCOBAR NAVA',mask:'6677'},P).metodo,'NOMBRE_Y_CUENTA','nombre exacto: método de siempre');
 eq([core.nombreVariante('LOPEZ NAA','ANA LOPEZ'),core.nombreVariante('LUIS MORA','LUISA MORALES')],[false,false],'anagramas y palabras de otra persona no son variante');
 eq([core.nombreVariante('JUAN DE LA ROSA','JUAN DE LA ROSALES'),core.nombreVariante('JUAN DE LA ROS','JUAN DE LA ROSALES')],[true,false],'una letra de más se admite; recorte con menos de 4 letras no');
}

// ---------- servidor simulado (semántica de control_importacion_bancaria) ----------
function servidor(total,{semana=37,fecha='2026-12-11',estado='VINCULACION_PENDIENTE'}={}){
 const s={llamadas:[],opciones:{},timeoutFila:null,
  archivo:{id:'F',obra_id:'O',nombre:'GLOBAL FICTICIO.pdf',contexto:{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana,concepto:'NOMINA'},revision:3,estado:'LEIDO',resoluciones:[],
   propuesta:{paginas:[{numero:1,records:[]}],records:Array.from({length:total},(_,i)=>({titular:'PERSONA FICTICIA '+(i+1),cuenta:'',mask:String(1000+i),importe:1000+i,folio:'REF'+i,fecha,estado:'EXITOSO',pagina:1,seleccionado:true,trabajador_id:'W'+(i+1),asociacion:{metodo:'NOMBRE_Y_CUENTA',estado:'COINCIDE'}}))}}};
 s.estados=Object.fromEntries(Array.from({length:total},(_,i)=>[i+1,estado]));
 const prev=f=>{const e=s.estados[f];return{fila:f,estado:e,trabajador_id:'W'+f,fuente:e==='LISTO'?{semana,clave:'OB'+f}:null,opciones:s.opciones[f]||[],huella:'H'+f,accion_cheque:'NINGUNA',cheques:[],pagos_similares:[],periodo:{semana:e==='LISTO'?semana:null}};};
 s.rpc=async(fn,{p_accion:a,p_datos:d})=>{
  if(fn==='control_importacion_contexto')return{error:{code:'PGRST202',message:'Could not find the function'}};
  s.llamadas.push({a,filas:d.confirmaciones?.map(c=>c.fila)});
  if(a==='CONTEXTO')return{data:{obra_id:d.obra_id,personas:[],fuentes:[],archivos:[{id:'F',nombre:s.archivo.nombre,estado:'LEIDO'}],puede_importar:true}};
  if(a==='ABRIR')return{data:clone(s.archivo)};
  if(a==='PREVISUALIZAR')return{data:{archivo_id:'F',revision:s.archivo.revision,filas:s.archivo.propuesta.records.map((r,i)=>prev(i+1))}};
  if(a==='CONFIRMAR'){
   if(d.confirmaciones.length>(s.limite||Infinity)||s.timeoutFila&&d.confirmaciones.some(c=>c.fila===s.timeoutFila))return{error:{code:'57014',message:'canceling statement due to statement timeout'}};
   if(d.revision!==s.archivo.revision)return{error:{message:'La lectura cambió en otra sesión; actualiza el archivo'}};
   const out=d.confirmaciones.map(c=>s.estados[c.fila]==='LISTO'?{fila:c.fila,estado:'CONCILIADO',pago_id:'P'+c.fila}:{fila:c.fila,estado:s.estados[c.fila],explicacion:'Pendiente'});
   for(const rr of out)s.archivo.resoluciones=s.archivo.resoluciones.filter(x=>x.fila!==rr.fila).concat({fila:rr.fila,estado:rr.estado,pago_id:rr.pago_id||null,resultado:rr});
   s.archivo.revision++;return{data:{archivo_id:'F',revision:s.archivo.revision,estado:'PARCIAL',resultados:out,errores:0}};}
  throw Error('acción '+a);};
 return s;
}
async function abrir(srv){
 const svc=api.crear({context:()=>({obra_id:'O',usuario_id:'U',firma:'A'}),core,rpc:(...a)=>srv.rpc(...a),hash:async()=>'',file:()=>({}),legacy:{},storage:{},paginas:async()=>[],fragmento:async()=>null,ia:async()=>({})});
 await svc.abrir({...srv.archivo.contexto});await tick();await svc.seleccionar('F');if(!svc.estado().previa)await svc.revisar();return svc;}
const S36={semana:36,desde:'2026-11-30',hasta:'2026-12-06',importe:1000};

(async()=>{
 // ---------- 2) Periodo sin nómina ----------
 {const s=servidor(4);for(let f=1;f<=4;f++)s.opciones[f]=[{...S36,trabajador_id:'W'+f,clave:'OB36-'+f}];
  const svc=await abrir(s),av=svc.periodoSinNomina();
  ok(av&&av.operaciones===4&&av.semana===37,'S37 sin obligación de ninguna persona: aviso del original con 4 operaciones');
  ok(/obligación de S37/.test(av.texto)&&/no es un error de lectura/.test(av.texto)&&/Guarda la conciliación NOI de S37/.test(av.texto)&&/no hace falta autorizar ni timbrar/.test(av.texto)&&/Registrar lo listo/.test(av.texto),'el aviso dice la causa y qué hacer');
  const p1=svc.estado().previa.filas[0],b=svc.bloqueoVinculo(p1);
  eq(b.categoria,'PERIODO','la categoría no cambia (periodo por resolver)');
  ok(/^Sin conciliación NOI guardada ni recibo timbrado de S37/.test(b.motivo)&&!/Hay una obligación de esta persona en otro periodo/.test(b.motivo),'motivo real: S37 sin nómina (no «obligación en S36»)');
  const rl=svc.resumenListas();eq([rl.listas.length,rl.excluidas.PERIODO.length],[0,4],'nada se registra solo: las 4 quedan por periodo con su causa');
  ok(svc.periodoSinNomina()===av,'el aviso se calcula una vez por vista previa');
 }
 {const s=servidor(3);s.opciones[1]=[{semana:37,trabajador_id:'W1',desde:'2026-12-07',hasta:'2026-12-13',clave:'OB37-1'}];s.opciones[2]=[{...S36,trabajador_id:'W2',clave:'OB36-2'}];
  const svc=await abrir(s);eq(svc.periodoSinNomina(),null,'con una obligación de S37 en el original no hay aviso de periodo');
  ok(/Hay una obligación de esta persona en otro periodo \(S36\)/.test(svc.bloqueoVinculo(svc.estado().previa.filas[1]).motivo),'sin aviso, el motivo de periodo se conserva');
 }
 {const s=servidor(2,{semana:null});s.opciones[1]=[{...S36,trabajador_id:'W1'}];s.opciones[2]=[{...S36,trabajador_id:'W2'}];
  const svc=await abrir(s),av=svc.periodoSinNomina();
  ok(av&&av.semana===null&&/el periodo del 11\/12\/2026/.test(av.texto),'«Varios periodos»: el aviso nombra la fecha bancaria');
  s.opciones[2]=[{semana:37,trabajador_id:'W2',desde:'2026-12-07',hasta:'2026-12-13'}];await svc.revisar();
  eq(svc.periodoSinNomina(),null,'«Varios periodos» con obligación cuyo periodo contiene la fecha: sin aviso');
 }
 {const s=servidor(2);s.estados={1:'LISTO',2:'IDENTIDAD_POR_REVISAR'};const svc=await abrir(s);
  eq(svc.periodoSinNomina(),null,'sin vinculaciones pendientes no hay aviso');}

 // ---------- 3) Pie por tramos ----------
 {const s=servidor(45,{estado:'LISTO'});const svc=await abrir(s),cs=svc.estado().previa.filas.map(p=>({fila:p.fila,huella:p.huella}));
  const r=await svc.confirmar(cs);
  eq(s.llamadas.filter(x=>x.a==='CONFIRMAR').map(x=>x.filas.length),[20,20,5],'pie: tramos de 20 con la revisión vigente de cada respuesta');
  eq([r.resultados.length,r.resultados.filter(x=>x.estado==='CONCILIADO').length,r.errores],[45,45,0],'las 45 conciliadas; ninguna se pierde entre tramos');
 }
 {const s=servidor(30,{estado:'LISTO'});s.limite=6;s.timeoutFila=17;const svc=await abrir(s),cs=svc.estado().previa.filas.map(p=>({fila:p.fila,huella:p.huella}));
  const r=await svc.confirmar(cs),L=s.llamadas.filter(x=>x.a==='CONFIRMAR');
  ok(L.some(x=>x.filas.length===20)&&L.filter(x=>!x.filas.includes(17)).every(x=>x.filas.length<=20),'tiempo agotado: el tramo se divide');
  const e17=r.resultados.find(x=>x.fila===17);eq([e17.estado,e17.codigo],['ERROR_RECUPERABLE','57014'],'una operación que sola agota el tiempo queda como error recuperable visible');
  eq([r.resultados.filter(x=>x.estado==='CONCILIADO').length,r.errores,new Set(r.resultados.map(x=>x.fila)).size],[29,1,30],'las demás se conservan conciliadas, sin duplicados');
  eq(s.archivo.resoluciones.length,29,'el servidor guardó las 29 conciliadas');
 }

 // ---------- 4) Interfaz: sin pago registrado no hay aviso en verde; «listas» honestas ----------
 {const ui=fs.readFileSync(path.join(__dirname,'../frontend/modulos/79-importacion-bancaria-interfaz.js'),'utf8'),sv=fs.readFileSync(path.join(__dirname,'../frontend/modulos/78-banco-historico-servicio.js'),'utf8');
  ok(/toast\(c\.registradas\?'Resultado guardado: '\+textoConteo\(c\):'No se registró ningún pago: '\+textoConteo\(c\),c\.registradas\?'ok':'err'\)/.test(ui),'toast verde sólo con pagos registrados; si no, error visible');
  ok(/data-bh-sin-nomina/.test(ui)&&/avisosPeriodo\(u\.filas\)/.test(ui),'aviso del periodo en la vista previa y en «Resultado de la carga»');
  ok(/listas:pv\?pv\.filas\.filter\(x=>LISTAS\.has\(x\.estado\)\|\|vinculoRegistrable\(/.test(sv),'«Listas para registrar» sólo cuenta lo que se registraría');
 }
 console.log('PASS comprobantes bancarios sin nómina y variantes de nombre: '+n+' comprobaciones (recorte y B/V con cuenta, aviso de periodo sin nómina, motivo real, pie por tramos, sin verde sin pagos).');
})().catch(e=>{console.error(e);process.exit(1);});
