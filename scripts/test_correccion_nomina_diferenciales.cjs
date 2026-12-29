// Diferenciales: se guarda sólo lo que cambió, no se pisa lo que otra persona corrigió, un borrado que falla se dice y las
// bajas no se capturan. Código real de 13 sobre DOM sintético y una tabla en memoria; datos ficticios.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
let n=0;const J=v=>JSON.parse(JSON.stringify(v)),ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;};
const src=fs.readFileSync(path.join(__dirname,'../frontend/modulos/13-control-salarial-diferenciales.js'),'utf8');
const fns=['openDiferenciales','dfValor','dfMarcaTocado','dfPinta','dfResumen','dfGuardar','dfResolver'],cod=acorn.parse(src,{ecmaVersion:'latest'}).body.filter(x=>x.type==='FunctionDeclaration'&&fns.includes(x.id.name)).map(x=>src.slice(x.start,x.end));
assert.equal(cod.length,fns.length,'funciones de 13');
function sesion(tabla,{borrar=true}={}){
 const {document}=parseHTML('<html><body><div id="m"></div></body></html>'),avisos=[],escrito=[];
 const gente=[1,2,3].map(i=>({id:'w'+i,no_trab:i,nombres:'PERSONA '+i,sal_semanal:2000,estatus:'ACTIVO'})),baja={id:'w9',no_trab:9,nombres:'BAJA NUEVE',estatus:'BAJA',monto_finiquito:5000};
 const from=()=>{const f=[];let op='leer',filas=null;const q={select:()=>q,eq:(c,v)=>{f.push(x=>String(x[c])===String(v));return q;},in:(c,v)=>{f.push(x=>v.includes(x[c]));return q;},
  upsert:v=>{op='upsert';filas=v;return q;},delete:()=>{op='borrar';return q;},
  then:(a,b)=>Promise.resolve().then(()=>{const van=tabla.filter(x=>f.every(p=>p(x)));
   if(op==='upsert'){escrito.push(...filas.map(x=>[x.trabajador_id,x.monto]));for(const x of filas){const i=tabla.findIndex(y=>y.trabajador_id===x.trabajador_id&&y.semana===x.semana);if(i<0)tabla.push({...x});else tabla[i]={...x};}return {error:null};}
   if(op==='borrar'){if(!borrar)return {data:[],error:null};for(const x of van)tabla.splice(tabla.indexOf(x),1);return {data:van,error:null};}
   return {data:J(van),error:null};}).then(a,b)};return q;};
 const box={document,console,Number,Math,String,Object,Array,Map,Set,Date,Promise,Error,JSON,avisos,escrito,OBRA:{id:'o'},USER:{email:'prueba@ficticio.test'},DIFS:J(tabla),sb:{from},fetchAllRows:f=>f(),
  esc:s=>String(s??''),argJs:v=>"'"+v+"'",money:v=>Number(v||0).toFixed(2),fmtD:x=>x,fullName:w=>w.nombres,toast:(m,t)=>avisos.push([t,m]),markWrite(){},closeModal2(){box.cerrada=true;},
  modal2:h=>{document.getElementById('m').innerHTML=h;},difSugerido:()=>null,periodoPago:w=>w.periodo_pago||'SEMANAL',sueldoDelPeriodo:w=>Number(w.sal_semanal),sueldosInternosCarga:async()=>{},esVip:()=>false,puedeEditarTrabajador:()=>true,exigeEdicion:()=>true,pyPreview(){},
  pyCandidatos:()=>({act:[...gente],fins:[baja]}),pySemanaSel:()=>39,conCentroCompleto:f=>f(),setTimeout:f=>f&&0};
 box.window=box;box.$=id=>document.getElementById(id);vm.createContext(box);
 box.difDe=(id,s)=>Number(box.DIFS.find(x=>x.trabajador_id===id&&String(x.semana)===String(s).replace(/\D/g,''))?.monto)||0;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../frontend/modulos/121-guardado-confirmado.js'),'utf8')+/async function unaVez[\s\S]*?\n}/.exec(fs.readFileSync(path.join(__dirname,'../frontend/modulos/29-bajas-creditos-motor.js'),'utf8'))[0]+"\nfunction textoError(e){return String(e?.message??e??'');}function redondearCentavos(x){return Math.round((Number(x)||0)*100)/100;}",box);
 vm.runInContext(cod.join('\n'),box);
 box.document.body.insertAdjacentHTML('beforeend','<input id="py-sem" value="39"><input id="py-d1" value="2026-12-21"><input id="py-d2" value="2026-12-27"><select id="py-periodo"></select>');
 // La ventana real, con la gente que da la proyección.
 const st=box._DF={sem:'39',obra:'o',gente:[...gente],tocado:{},inicial:Object.fromEntries(gente.map(w=>[w.id,box.difDe(w.id,'39')]))};
 document.getElementById('m').innerHTML='<div id="df-choque"></div><input id="df-q" value=""><div id="df-out"></div><span id="df-res"></span><button id="df-btn">Guardar diferenciales</button>';
 box.dfPinta();const poner=(id,v)=>{document.getElementById('df-m-'+id).value=v;box.dfMarcaTocado(id);};
 return {box,document,avisos,escrito,poner,st};
}
(async()=>{
 const base=()=>[{obra_id:'o',trabajador_id:'w1',semana:39,monto:300,activo:true},{obra_id:'o',trabajador_id:'w2',semana:39,monto:500,activo:true}];
 // La ventana no ofrece a las bajas: su pago es el finiquito.
 ok(!/\.\.\.act,\s*\.\.\.fins/.test(cod.join('')),'las bajas no se juntan con los activos');
 // 1. Sólo se escribe el renglón que cambió.
 let t=base(),a=sesion(t);a.poner('w1','350');await a.box.dfGuardar();eq(a.escrito,[['w1',350]],'un cambio, un renglón');eq(t.map(x=>x.monto).sort(),[350,500],'lo demás intacto');ok(a.box.cerrada,'cierra al terminar');
 // 2. Dos personas a la vez: la segunda no regresa el valor viejo de la primera.
 t=base();const p1=sesion(t),p2=sesion(t);p1.poner('w2','650');await p1.box.dfGuardar();p2.poner('w1','310');await p2.box.dfGuardar();
 eq(Object.fromEntries(t.map(x=>[x.trabajador_id,x.monto])),{w1:310,w2:650},'cada quien conserva lo suyo');
 // 3. El mismo renglón: no se pisa y se muestran ambos importes para elegir.
 t=base();const q1=sesion(t),q2=sesion(t);q1.poner('w1','400');await q1.box.dfGuardar();q2.poner('w1','450');await q2.box.dfGuardar();
 eq(t.find(x=>x.trabajador_id==='w1').monto,400,'se conserva lo que guardó la otra persona');const aviso=q2.document.getElementById('df-choque').textContent;
 ok(/otra persona lo cambió/.test(aviso)&&['300.00','400.00','450.00'].every(x=>aviso.includes(x))&&!q2.box.cerrada,'enseña antes, ahora y lo propio sin cerrar');
 await q2.box.dfResolver('w1',true);eq(t.find(x=>x.trabajador_id==='w1').monto,450,'al elegir el propio, se guarda');
 // 4. Quitar un importe: si la base no lo borra, se dice.
 t=base();const r=sesion(t,{borrar:false});r.poner('w1','');await r.box.dfGuardar();ok(!r.box.cerrada&&r.avisos.at(-1)[0]==='err','no anuncia éxito si no se borró');eq(t.length,2,'sigue registrado');
 t=base();const r2=sesion(t);r2.poner('w1','');await r2.box.dfGuardar();eq(t.map(x=>x.trabajador_id),['w2'],'vacío quita el diferencial');
 // 5. Negativos y sin cambios.
 t=base();const s=sesion(t);s.poner('w3','-5');await s.box.dfGuardar();eq(s.escrito,[],'no admite negativos');s.poner('w3','');await s.box.dfGuardar();eq(s.escrito,[],'sin cambios no escribe');ok(s.box.cerrada,'y cierra');
 console.log('PASS diferenciales: '+n+' comprobaciones; sólo cambios, dos personas a la vez, borrado confirmado y bajas fuera.');
})().catch(e=>{console.error(e);process.exitCode=1;});
