// Página publicada con una base simulada en memoria, para «Ajuste de salarios» (116) y «Archivos para NOI, IDSE y SUA» (118).
// Personas, centros y registros patronales ficticios. Nada sale de 127.0.0.1.
'use strict';
const L=require('./soporte_librerias.cjs');
const nss=k=>{const b=String(1200000000+k*13);let s=0;for(let i=0;i<10;i++){let d=+b[i];if(i%2){d*=2;if(d>9)d-=9;}s+=d;}return b+(10-s%10)%10;};
let serie=0;
const persona=(id,obra_id,no_trab,puesto,sd,x={})=>{const k=++serie;return {id,obra_id,no_trab,primer_apellido:'APELLIDO'+String.fromCharCode(65+k%26),segundo_apellido:'PRUEBA',nombres:'PERSONA '+id.toUpperCase(),puesto,sd,sdi:null,sal_semanal:null,estatus:'ACTIVO',eliminado:false,nss:nss(k),
 curp:'XEXX010101HNEXXX'+String(k%100).padStart(2,'0'),rfc:'XEXX010101AB'+k%10,periodo_pago:'SEMANAL',fecha_alta:'2026-05-04',fecha_baja:null,fecha_reingreso:null,registro_patronal:null,prima_rt:null,motivo_baja:null,updated_at:'2026-12-20T10:00:00+00:00',...x};};
const OBRAS=[{id:'A',nombre:'CENTRO UNO',empresa_codigo:'PLATINUM',registro_patronal:'X1234567890',fecha_inicio:'2026-03-30'},{id:'B',nombre:'CENTRO DOS',empresa_codigo:'PLATINUM',registro_patronal:'X1234567890',fecha_inicio:'2026-03-30'},{id:'J',nombre:'OFICINA TRES',empresa_codigo:'JIRE',registro_patronal:'X1234567891',fecha_inicio:'2026-03-30'}];
async function navegador(nombre){return L.chromiumOmitible(nombre).launch({headless:true});}
/* o: {gente, hoy, tablas, vip, vista}. Ganchos de la base: _antes (otra persona escribe en medio), _falla, _noRegistra, _sinRecibos, _sinFiscales. Devuelve la página y utilidades; T es la base dentro de la página (_T). */
async function abrir(b,o){
 const ctx=await b.newContext({viewport:o.vista||{width:1366,height:850},acceptDownloads:true,timezoneId:'America/Mexico_City'}),p=await ctx.newPage(),errores=[],preguntas=[];let responde=true;
 p.setDefaultTimeout(10000);p.on('pageerror',e=>errores.push(e.message));p.on('dialog',d=>{preguntas.push(d.message());return responde?d.accept():d.dismiss();});
 await p.clock.install({time:new Date(o.hoy||'2026-12-29T18:00:00Z')});await L.abrirIndex(p);
 await p.evaluate(({gente,tablas,vip,OB})=>{
  const T=window._T={trabajadores:gente,config:[],historial:[],historial_laboral_efectivo:[],documentos:[],control_cierres_nomina:[],...tablas};
  Object.assign(window,{_esc:[],_falla:null,_antes:null,_desc:[],_noRegistra:false});
  const val=(r,k)=>{const m=k.match(/^(\w+)(->>?)(\w+)$/);if(!m)return r[k];const x=r[m[1]]?.[m[3]];return x==null?null:m[2]==='->>'?String(x):x;};
  const q=t=>{const fs=[];let op='select',v,uno=false,lim=null,col='';const x={};for(const k of ['order','limit','is','not','or','gte','lte','gt','lt'])x[k]=()=>x;
   Object.assign(x,{select:c=>{col=c||'';return x;},range:(a,z)=>{lim=[a,z];return x;},eq:(k,y)=>{fs.push(r=>String(val(r,k))===String(y));return x;},neq:(k,y)=>{fs.push(r=>val(r,k)!==y);return x;},in:(k,y)=>{fs.push(r=>y.includes(val(r,k)));return x;},like:(k,y)=>{fs.push(r=>String(val(r,k)).startsWith(y.replace('%','')));return x;},maybeSingle:()=>{uno=true;return x;},single:()=>{uno=true;return x;},insert:y=>{op='insert';v=y;return x;},update:y=>{op='update';v=y;return x;},delete:()=>{op='delete';return x;},
    then:(a,b)=>Promise.resolve().then(async()=>{
     if(window._antes&&await window._antes(t,op,v)===true)window._antes=null;
     const f=window._falla?.(t,op,v);if(f)return {data:null,error:f};let rs=(T[t]||[]).filter(r=>fs.every(f=>f(r)));
     if(op!=='select'){window._esc.push({t,op,v:v&&JSON.parse(JSON.stringify(v)),n:rs.length});if(op==='insert'){if(t==='config'&&T.config.some(r=>r.clave===v.clave))return {data:null,error:{code:'23505',message:'duplicado'}};T[t].push(JSON.parse(JSON.stringify(v)));rs=[v];}else if(op==='update')rs.forEach(r=>{Object.assign(r,JSON.parse(JSON.stringify(v)));if(t==='trabajadores')r.updated_at='rev'+window._esc.length;});}
     if(lim)rs=rs.slice(lim[0],lim[1]+1);rs=JSON.parse(JSON.stringify(rs));for(const m of col.matchAll(/(\w+):(\w+->>?\w+)/g))for(const r of rs)r[m[1]]=val(r,m[2]);
     return {data:uno?rs[0]||null:rs,error:null};}).then(a,b)});return x;};
  sb={from:q,rpc:async(n,a)=>n==='control_valores_fiscales'?window._sinFiscales?{data:null,error:{message:'sin respuesta'}}:{data:{valores:JSON.parse(JSON.stringify(FISC.valores||(FISC(),FISC.base)))},error:null}:n==='control_periodos_nomina'?{data:{obra_id:a.p_datos.obra_id,empresa_codigo:OB.find(o=>o.id===a.p_datos.obra_id).empresa_codigo,periodos:[]},error:null}:n==='control_archivo_recibos'?window._sinRecibos?{data:null,error:{message:'sin respuesta'}}:{data:{archivos:window._recibos||[]},error:null}:{data:null,error:null},auth:{},channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){}};
  USER={id:'u1',email:'prueba@example.invalid'};ES_VIP=ES_ADMIN=vip;PUEDE_EDITAR_TRABAJADORES=true;OBRAS=OB;OBRA=OB[0];EMPRESA_ACTIVA='PLATINUM';NAV_STEP='trabajadores';
  CFGEMP={tabulador:{},motores_nomina:{QUINCENAL:{por_obra:{J:{codigo:'PRUEBA',dias_fiscales:15.2,divisor_isr:30.4,factor_falta:7/6,criterio_limite_inferior:'TARIFA_SAT'}}}}};
  registrarDescarga=window.registrarDescarga=async(n,x)=>{if(window._noRegistra)throw Error('sin registro');_desc.push([n,x]);return true;};
  selectObra=window.selectObra=async id=>{OBRA=OBRAS.find(o=>o.id===id);EMPRESA_ACTIVA=empresaDeObra(OBRA);OBRA_DATOS_ID=id;OBRA_CARGA_COMPLETA=true;WORKERS=_T.trabajadores.filter(w=>w.obra_id===id);};
  loadObraData=window.loadObraData=async(...a)=>{(window._cargas??=[]).push(a);return true;};
  for(const w of gente)if(w.sd&&w.sdi==null){w.sdi=Number(sdiInicialSugerido(w.sd,w.fecha_alta));w.sal_semanal=PLATINUM_AJUSTE.netoEn(w,w.sd,w.sdi,today());}
  return selectObra('A');
 },{gente:JSON.parse(JSON.stringify(o.gente)),tablas:o.tablas||{},vip:o.vip!==false,OB:OBRAS});
 const texto=s=>p.locator(s).first().innerText().then(t=>t.replace(/\s+/g,' ').trim());
 const baja=async f=>{const [d]=await Promise.all([p.waitForEvent('download'),f()]);return {nombre:d.suggestedFilename(),bytes:require('node:fs').readFileSync(await d.path())};};
 return {p,ctx,errores,preguntas,texto,baja,di:f=>{responde=f;},cerrar:()=>ctx.close()};
}
module.exports={OBRAS,persona,navegador,abrir,cerrarLocal:L.cerrarLocal};
