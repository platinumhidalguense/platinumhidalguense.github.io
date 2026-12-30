// Apoyo de test_correccion_imss_*: las pantallas reales de 21, 35 y 36 con una base en memoria que puede perder la respuesta. Datos ficticios.
'use strict';
const {caja,modulo,tomar,correr,settle,assert}=require('./soporte_correccion_cheques.cjs');
const PERDIDA={message:'TypeError: Failed to fetch',code:''};
/* Base en memoria: identificador único, updated_at por disparador y la nota de un incidente agregada a las anteriores, como en el servidor. */
function memoria(tablas={},{unicos={},correo='prueba@ficticio.test'}={}){
 const db={t:tablas,fallas:[],hechas:[],archivos:new Set(),freno:null,correo};let reloj=0,k=0;
 const hora=()=>'2026-12-22T10:00:'+String(++reloj).padStart(2,'0')+'.000000+00:00',tabla=t=>db.t[t==='v_control_documentos_semaforo'?'control_documentos_cumplimiento':t]??=[];
 const CON_RELOJ=['cuadrillas','control_incidentes_laborales','control_documentos_cumplimiento'];
 db.cambiar=(t,id,v)=>Object.assign(tabla(t).find(x=>x.id===id),v,{updated_at:hora()}); // lo que guarda otra persona
 function insertar(t,filas){
  for(const f of filas){
   if(f.id&&tabla(t).some(x=>x.id===f.id))return {data:null,error:{code:'23505',message:'duplicate key value violates unique constraint "'+t+'_pkey"'}};
   const u=unicos[t];if(u&&tabla(t).some(x=>u.campos.every(c=>String(x[c]??'')===String(f[c]??''))))return {data:null,error:{code:'23505',message:'duplicate key value violates unique constraint "'+u.nombre+'"'}};
  }
  const n=filas.map(f=>({id:f.id||'n'+(++k),created_at:hora(),estado:t==='control_incidentes_laborales'?'ABIERTO':t==='control_movimientos_seguridad_social'?'PENDIENTE':undefined,...f,updated_at:hora()}));tabla(t).push(...n);return {data:n.map(x=>({...x})),error:null};
 }
 function actualizar(t,filas,v){
  for(const x of filas){
   const antes=x.seguimiento,c={...v};
   if(t==='control_incidentes_laborales'){
    if(x.estado==='CANCELADO')return {data:null,error:{code:'P0001',message:'Este registro está cancelado: ya no admite cambios.'}};
    if(c.seguimiento)c.seguimiento=(antes?antes+'\n\n':'')+`[22/12/2026 10:00 · ${db.correo} · ${String(c.estado||x.estado).replaceAll('_',' ')} · calificación pendiente] ${c.seguimiento}`;
   }
   Object.assign(x,c);if(CON_RELOJ.includes(t))x.updated_at=hora();
  }
  return {data:filas.map(x=>({...x})),error:null};
 }
 db.sb={
  from(t){const f=[],s={op:'select'},q={};
   const p=(k,fn)=>{q[k]=(...a)=>{f.push(fn(...a));return q;};};
   p('eq',(c,v)=>x=>String(x[c]??null)===String(v));p('is',(c,v)=>x=>(x[c]??null)===v);p('in',(c,v)=>x=>v.includes(x[c]));p('neq',(c,v)=>x=>x[c]!==v);
   for(const k of ['order','limit','range','gte','lte','not','or'])q[k]=()=>q;
   for(const k of ['insert','update','delete'])q[k]=v=>{s.op=k;s.v=v;return q;};
   q.select=()=>q;q.single=q.maybeSingle=()=>{s.una=true;return q;};
   q.then=(a,b)=>(async()=>{
    const que=s.op+':'+t,i=db.fallas.findIndex(x=>x.que===que&&(!x.tras||db.hechas.includes(x.tras))),falla=i<0?null:db.fallas.splice(i,1)[0];
    if(falla?.modo==='red')return {data:null,error:PERDIDA};
    if(s.op!=='select'&&db.freno)await db.freno;
    db.hechas.push(que);const w=tabla(t).filter(x=>f.every(fn=>fn(x)));let r;
    if(s.op==='insert')r=insertar(t,[].concat(s.v));else if(s.op==='update')r=actualizar(t,w,s.v);
    else if(s.op==='delete'){db.t[t]=tabla(t).filter(x=>!w.includes(x));r={data:w,error:null};}else r={data:w.map(x=>({...x})),error:null};
    if(falla)return {data:null,error:PERDIDA};
    return s.una&&r.data?{data:r.data[0]||null,error:null}:r;
   })().then(a,b);return q;},
  rpc:async n=>n==='control_rrhh_operar'?{data:{salud:true,usuario_id:'u'},error:null}:{data:null,error:null},
  storage:{from:()=>({upload:async ruta=>{const i=db.fallas.findIndex(x=>x.que==='subir'),falla=i<0?null:db.fallas.splice(i,1)[0];if(falla?.modo==='red')return {error:PERDIDA};
   if(db.archivos.has(ruta))return {error:{message:'The resource already exists',error:'Duplicate',statusCode:'409'}};db.archivos.add(ruta);return falla?{error:PERDIDA}:{data:{path:ruta},error:null};}})}};
 return db;
}
function pantallas(tablas,opciones={}){
 const db=memoria(tablas,opciones),persona=(no,nombre,q={})=>({id:'w'+no,obra_id:'A',no_trab:no,nombre,estatus:'ACTIVO',contratista:'CONTRATISTA UNO',fecha_alta:'2026-12-01',...q});let k=0;
 const c=caja({sb:db.sb,Blob,crypto:require('node:crypto').webcrypto,_uuid:()=>'id-'+(++k),CUADS:(db.t.cuadrillas||[]).map(x=>({...x})),DOCSX:[],NAV_MENU_ACCION:null,fetchAllRows:async f=>f().order(),updateAlertas(){},renderTable(){},
  EMPRESAS:{E:{nombre:'EMPRESA DE PRUEBA'}},empresaDeObra:()=>'E',empDeObra:()=>({nombre:'EMPRESA DE PRUEBA'}),semObra:()=>39,semRange:()=>['2026-12-21','2026-12-27'],semanaValida:n=>n>0,isoWeekDe:()=>39,HIST_SALARIO:'trabajadores_historial',histSalarioFila:x=>x,histCambiaSBC:()=>false,fechaMexico:x=>String(x).slice(0,10),acusesPorCambio:()=>new Map(),periodoBreve:n=>'S'+n,CAPTURA:{restaurar:(campo,v)=>{campo.value=v;}},textoError:e=>String(e?.message??e),
  prompt:()=>c.escrito,sbTexto:null,...opciones.extra});
 Object.defineProperty(c.window.HTMLInputElement.prototype,'checked',{configurable:true,get(){return this._c??this.hasAttribute('checked');},set(v){this._c=!!v;}}); // linkedom no refleja la marca
 const capa=h=>{const d=c.document.createElement('div');d.className='overlay';d.innerHTML='<div class="modal">'+h+'</div>';return d;};
 c.WORKERS=[persona(101,'PERSONA UNO'),persona(102,'PERSONA DOS'),persona(103,'PERSONA TRES')];
 c.modal=h=>{const m=c.$('modals');m.innerHTML='';m.append(capa(h));};c.modal2=h=>{c.$('modals').append(capa(h));};c.closeModal2=()=>{c.$('modals').lastElementChild?.remove();};
 for(const k of Object.keys(globalThis))if(/^_(CTRL|CUAD|ST7)/.test(k))delete globalThis[k]; // window de linkedom escribe en el global de node: cada pantalla empieza limpia
 correr(c,modulo('121-guardado-confirmado.js')+'\n'+tomar('29-bajas-creditos-motor.js',['guardadoSinConfirmar','unaVez'])+'\n'+tomar('04-padron-expedientes.js',['fechaAcuseISO','indiceAcusesIMSS','estadoAcuseIMSS','altaImssPendiente'])+'\n'+tomar('08-retenciones-incidencias.js',['periodoPago','retFecha','retISO','retSumarDias','rangoRetencion'])+'\n'+tomar('53-motor-nomina-quincenal.js',['calendarioNominaQuincenal'])+'\n'+tomar('52-motor-nomina-semanal.js',['calendarioNominaSemanal'])+'\n'+tomar('54-asignacion-motores-nomina.js',['calendarioNominaDe'])+'\n'
  +['21-cuadrillas.js','35-centro-control.js','36-imss-sin-servicio-st7.js'].map(modulo).join('\n')+'\n;ctrlAuditar=async()=>{};');
 /* Presiona el botón que la persona ve (por su texto) y devuelve lo que tarde en terminar. */
 const boton=t=>[...c.$('modals').querySelectorAll('button')].filter(b=>b.textContent.includes(t)).at(-1),
  pulsar=t=>{const b=typeof t==='string'?boton(t):t;assert(b,'Falta el botón '+t);if(b.disabled)return Promise.resolve();c.__b=b;return b.onclick&&typeof b.onclick==='function'?b.onclick():correr(c,'(function(){return ('+b.getAttribute('onclick')+')}).call(__b)');},
  poner=v=>{for(const [i,x] of Object.entries(v)){const e=c.$(i);assert(e,'Falta el campo '+i);e.value=x;}},textos=()=>c.avisos.splice(0).map(a=>(a[1]||'info')+': '+a[0]);
 return {c,db,boton,pulsar,poner,textos,persona,ventana:()=>c.$('modals').textContent,correr:js=>correr(c,js)};
}
module.exports={pantallas,memoria,settle,assert,PERDIDA};
