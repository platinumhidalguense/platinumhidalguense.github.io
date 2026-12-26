// R-9 (simulación semanal 09/12/2026, cliente): con una cuenta que registra pero no concilia (contador@), el servidor
// deja el pago registrado y la resolución AUTORIZACION_PENDIENTE. El lote ya no lo cuenta como «pendiente sin registrar»
// ni como fallida: «registradas por autorizar». Con la cuenta VIP (conciliador autorizado) esos originales aparecen en
// «Registrar lo listo en N original(es) pendiente(s)» (servidor 20261209150000) y quedan conciliados sin duplicar el pago.
// Interfaz 79 + servicio 78 + núcleo 58 en DOM sintético (linkedom) con un servidor doble del contrato. Datos ficticios.
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto'),{parseHTML}=require('linkedom');
const core=require('../frontend/modulos/58-conciliador-core.js'),api=require('../frontend/modulos/78-banco-historico-servicio.js');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const tick=async(k=40)=>{for(let i=0;i<k;i++)await new Promise(r=>setImmediate(r));};
const espera=ms=>new Promise(r=>setTimeout(r,ms));
const ctx={empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,concepto:'TODOS'};
const rec=(k,o={})=>({titular:'PERSONA FICTICIA '+k,cuenta:'12345678'+String(k).padStart(2,'0'),mask:String(k).padStart(4,'0'),fecha:'2026-12-04',importe:1000+k,estado:'EXITOSO',folio:'REF'+k,trabajador_id:'W'+k,seleccionado:true,...o});
// Servidor compartido por las dos sesiones: un global de 2 operaciones y dos individuales (uno con importe no positivo).
const S={archivos:new Map(),res:new Map(),pagos:0};
S.archivos.set('G',{id:'G',obra_id:'O',nombre:'GLOBAL_S36.pdf',estado:'LEIDO',revision:2,contexto:ctx,sha256:'a'.repeat(64),ruta:'r/G',created_at:'2026-12-05T18:00:00Z',propuesta:{tipo:'GLOBAL',lector_version:core.LECTOR_VERSION,records:[rec(1),rec(2)],paginas:[]}});
S.archivos.set('I1',{id:'I1',obra_id:'O',nombre:'INDIVIDUAL_1.pdf',estado:'LEIDO',revision:2,contexto:ctx,sha256:'b'.repeat(64),ruta:'r/I1',created_at:'2026-12-05T17:59:00Z',propuesta:{tipo:'INDIVIDUAL',lector_version:core.LECTOR_VERSION,records:[rec(1)],paginas:[]}});
S.archivos.set('I4',{id:'I4',obra_id:'O',nombre:'INDIVIDUAL_4.pdf',estado:'LEIDO',revision:2,contexto:ctx,sha256:'c'.repeat(64),ruta:'r/I4',created_at:'2026-12-05T17:58:00Z',propuesta:{tipo:'INDIVIDUAL',lector_version:core.LECTOR_VERSION,records:[rec(4,{importe:0.01})],paginas:[]}});
const FINALES=['CONCILIADO','CONCILIADO_REUTILIZADO','CHEQUE_CANCELADO','RECHAZADO_REGISTRADO'];
function entorno(usuario,puedeConciliar){
 const {window,document}=parseHTML('<html><body><div id="modals"></div><div id="modal2"></div><div id="toasts"></div></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._valor??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._valor=String(v);}});
 const t={llamadas:[],toasts:[],preguntas:[]};
 const resoluciones=id=>[...S.res.values()].filter(r=>r.archivo_id===id);
 const fila=(a,i)=>{const r=a.propuesta.records[i-1],hecha=S.res.get(a.id+':'+i);
  // Como banco_previo: una operación cuyo pago ya está aplicado se propone «YA_CONCILIADO» (reutilizar el pago).
  return{fila:i,huella:'H'+a.id+i,trabajador_id:r.trabajador_id,estado:hecha?.pago_id?'YA_CONCILIADO':'LISTO',
   fuente:{clave:'OB'+r.trabajador_id,nombre:r.titular,semana:36,concepto:'NOMINA',desde:'2026-11-30',hasta:'2026-12-06',periodicidad:'SEMANAL'},opciones:[],cheques:[],pagos_similares:[],saldo_antes:r.importe,accion_cheque:'NINGUNA'};};
 // Modelo del servidor con 20261209150000: AUTORIZACION_PENDIENTE es pendiente sólo para quien puede conciliar.
 const resumenFilas=()=>[...S.archivos.values()].map(a=>{const rs=resoluciones(a.id),recs=a.propuesta.records;
  const x={id:a.id,nombre:a.nombre,estado:a.estado,created_at:a.created_at,tipo:a.propuesta.tipo,operaciones:recs.length,asociadas:recs.length,exitosas:recs.length,
   registradas:rs.filter(r=>r.pago_id).length,finales:rs.filter(r=>FINALES.includes(r.estado)).length,por_autorizar:rs.filter(r=>r.estado==='AUTORIZACION_PENDIENTE').length,
   exitosas_sin_registrar:recs.filter((r,i)=>!rs.some(z=>z.fila===i+1&&(z.pago_id||FINALES.includes(z.estado)))).length};
  return{...x,pendiente:x.estado!=='ERROR'&&(x.exitosas_sin_registrar>0||puedeConciliar&&x.por_autorizar>0)};});
 const rpc=async(fn,{p_accion:a,p_datos:j}={})=>{t.llamadas.push({fn,a,j});await new Promise(r=>setImmediate(r));
  if(fn==='control_importacion_pendientes'){const f=resumenFilas();return{data:{filas:f,totales:{archivos:f.length,pendientes:f.filter(x=>x.pendiente).length,
   por_autorizar:f.reduce((s,x)=>s+x.por_autorizar,0),puede_conciliar:puedeConciliar}}};}
  if(fn==='control_importacion_contexto'){
   if(a==='CONTEXTO')return{data:{empresa_codigo:'PLATINUM',puede_importar:true,puede_conciliar:puedeConciliar,totales:{personas:3}}};
   if(a==='PERSONAS')return{data:{filas:[1,2,4].map(k=>({id:'W'+k,nombre:'PERSONA FICTICIA '+k})),siguiente:null}};
   if(a==='ARCHIVOS')return{data:{filas:[...S.archivos.values()].map(x=>({id:x.id,nombre:x.nombre,estado:x.estado,revision:x.revision,contexto:x.contexto,created_at:x.created_at})),siguiente:null}};
   if(a==='ANTERIORES')return{data:{filas:[],siguiente:null}};if(a==='FUENTES')return{data:{fuentes:[],semanas:[36]}};}
  if(fn==='control_importacion_bancaria'){const x=S.archivos.get(j.archivo_id);
   if(a==='ABRIR')return{data:{...structuredClone(x),resoluciones:structuredClone(resoluciones(x.id))}};
   if(a==='PREVISUALIZAR'){const tot=x.propuesta.records.length,d=Math.max(1,j.desde||1),h=Math.min(tot,j.hasta||tot),filas=[];for(let i=d;i<=h;i++)filas.push(fila(x,i));return{data:{archivo_id:x.id,revision:x.revision,filas,total:tot,desde:d,hasta:h}};}
   if(a==='CONFIRMAR'){let rep=true;const out=j.confirmaciones.map(c=>{const k=x.id+':'+c.fila,r=x.propuesta.records[c.fila-1],previa=S.res.get(k);
     if(previa&&FINALES.includes(previa.estado))return{...previa.resultado};
     // Importe de un centavo: el doble lo trata como fallo recuperable de esa operación (como el importe no positivo real).
     if(r.importe<1)return{fila:c.fila,estado:'ERROR_RECUPERABLE',explicacion:'Revisa importe, fecha y estado bancario'};
     rep=false;const pago=previa?.pago_id||[...S.res.values()].find(z=>z.trabajador_id===r.trabajador_id&&z.pago_id)?.pago_id||'P'+(++S.pagos);
     const estado=!puedeConciliar?'AUTORIZACION_PENDIENTE':previa||pago!=='P'+S.pagos?'CONCILIADO_REUTILIZADO':'CONCILIADO';
     const rr={fila:c.fila,estado,pago_id:pago,conciliado:FINALES.includes(estado),explicacion:estado.replace(/_/g,' ')};
     S.res.set(k,{archivo_id:x.id,fila:c.fila,trabajador_id:r.trabajador_id,estado,pago_id:pago,resultado:rr});return rr;});
    x.estado='PARCIAL';x.revision++;return{data:{archivo_id:x.id,revision:x.revision,estado:x.estado,resultados:out,repetido:rep,errores:0}};}
  }
  if(fn==='control_periodos_nomina')return{data:{periodos:[],estricto:false}};
  return{error:{code:'PGRST202',message:'RPC no simulada '+fn}};};
 const box={window:null,document,console,Date,Number,String,Array,Object,Map,Set,Promise,Error,Math,JSON,Uint8Array,setTimeout,clearTimeout,setImmediate,
  USER:{id:usuario},OBRA:{id:'O',empresa_codigo:'PLATINUM'},OBRAS:[{id:'O',nombre:'CENTRO SINTÉTICO',empresa_codigo:'PLATINUM'}],EMPRESAS:{PLATINUM:{corto:'PLATINUM'}},
  empresaDeObra:o=>o.empresa_codigo,semObra:()=>36,today:()=>'2026-12-05',$:id=>document.getElementById(id),esc:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money:x=>Number(x).toFixed(2),
  modal:html=>{document.getElementById('modals').innerHTML=html;},modal2:html=>{document.getElementById('modal2').innerHTML=html;},closeModal:()=>{document.getElementById('modals').innerHTML='';},closeModal2:()=>{document.getElementById('modal2').innerHTML='';},
  ctrlTabla:(heads,rows,vacio)=>'<table><tbody>'+(rows.length?rows.join(''):'<tr><td>'+vacio+'</td></tr>')+'</tbody></table>',toast:(m,k)=>t.toasts.push([m,k]),markWrite:()=>{},confirm:x=>{t.preguntas.push(x);return true;},
  PLATINUM_CONCILIADOR_CORE:core,PLATINUM_BANCO_HISTORICO:api,parsePagoGlobal:()=>[],parsePagoIndividual:()=>[],IA_FN:{extract:'IA'},iaLlamar:async()=>({ok:false}),
  sha256Hex:async b=>crypto.createHash('sha256').update(Buffer.from(b)).digest('hex'),sb:{rpc,storage:{from:()=>({upload:async()=>({}),download:async()=>({error:{message:'no'}})})}}};
 box.window=box;vm.createContext(Object.assign(box,require('./soporte_semana_operativa.cjs')));vm.runInContext(fs.readFileSync(__dirname+'/../frontend/modulos/79-importacion-bancaria-interfaz.js','utf8'),box);
 return{t,box,document,q:s=>document.querySelector('#modals '+s)};
}
(async()=>{
 // ---- 1) contador@: registra, no concilia.
 let e=entorno('CONTA',false);await e.box.PLATINUM_IMPORTACION_BANCARIA.abrir({obra_id:'O',semana:36,anio:2026});await tick();await espera(30);await tick();
 ok(/Originales con transferencias exitosas sin registrar: 3 · 4 operación/.test(e.q('[data-bh-pendientes]').textContent),'contador: 3 originales y 4 operaciones sin registrar');
 e.q('[data-bh="pendientes-lote"]').click();await tick(400);await espera(30);await tick(300);
 const msg=e.q('[data-bh-mensaje]').textContent,panel=e.q('[data-bh-pendientes]').textContent;
 ok(e.t.preguntas.some(x=>/Tu cuenta registra los pagos, pero no concilia: quedarán «por autorizar»/.test(x)),'contador: se le avisa ANTES de registrar que los pagos quedarán por autorizar');
 ok(/registradas 0 · ya existentes 0 · fallidas 1 · pendientes 0 · registradas por autorizar 3 \(falta conciliador autorizado\)/.test(msg),'contador: el lote separa «registradas por autorizar» (3) de las fallidas reales (1) y no deja «pendientes»: '+msg);
 ok(/por autorizar 1/.test(panel)&&/fallidas 1/.test(panel),'contador: el detalle por original muestra por autorizar y la fallida');
 ok([...S.res.values()].filter(r=>r.estado==='AUTORIZACION_PENDIENTE').length===3&&S.pagos===2,'contador: 3 resoluciones por autorizar con 2 pagos (el global reutiliza el del individual)');
 ok(e.t.toasts.some(([m])=>/aparecen en la ficha/.test(m)),'contador: los pagos registrados actualizan la ficha (aviso)');
 ok(/3 pago\(s\) registrado\(s\) esperan a un conciliador autorizado/.test(e.q('[data-bh-por-autorizar="esperar"]')?.textContent||''),'contador: aviso de los 3 pagos que esperan a un conciliador autorizado');
 ok(!e.q('[data-bh-pendiente="I1"]'),'contador: el original por autorizar no se le vuelve a ofrecer como pendiente');
 // ---- 2) vip.autoriza@: concilia lo que quedó por autorizar (individual y global) por la interfaz.
 e=entorno('VIP',true);await e.box.PLATINUM_IMPORTACION_BANCARIA.abrir({obra_id:'O',semana:36,anio:2026});await tick();await espera(30);await tick();
 const p2=e.q('[data-bh-pendientes]').textContent;
 ok(/Originales con transferencias exitosas sin registrar: 3/.test(p2)&&/3 pago\(s\) registrado\(s\) por autorizar/.test(p2),'VIP: los originales por autorizar (global e individual) aparecen como pendientes: '+p2.slice(0,160));
 ok(e.q('[data-bh-pendiente="I1"]')&&e.q('[data-bh-pendiente="G"]')&&e.q('[data-bh-por-autorizar="conciliar"]'),'VIP: individual y global listados, con la explicación de conciliar');
 ok([...e.q('[data-bh-archivo]').querySelectorAll('option')].some(o=>/INDIVIDUAL_1\.pdf · Registrado · 1 de 1 · 1 por autorizar/.test(o.textContent)),'VIP: el avance del original dice «por autorizar»');
 const confAntes=e.t.llamadas.filter(x=>x.a==='CONFIRMAR').length;
 e.q('[data-bh="pendientes-lote"]').click();await tick(400);await espera(30);await tick(300);
 ok(!e.t.preguntas.some(x=>/no concilia/.test(x)),'VIP: sin aviso de «no concilia»');
 const conf=e.t.llamadas.filter(x=>x.a==='CONFIRMAR').slice(confAntes);
 ok(conf.some(x=>x.j.archivo_id==='I1')&&conf.some(x=>x.j.archivo_id==='G'),'VIP: «Registrar lo listo» confirma también los originales por autorizar');
 ok([...S.res.values()].filter(r=>r.estado==='AUTORIZACION_PENDIENTE').length===0&&S.pagos===2,'VIP: ninguna resolución queda por autorizar y no se crean pagos nuevos');
 const m2=e.q('[data-bh-mensaje]').textContent;
 ok(/ya existentes 3/.test(m2)&&!/registradas por autorizar/.test(m2),'VIP: el lote informa los pagos existentes conciliados: '+m2);
 ok(!e.q('[data-bh-pendiente="I1"]')&&!e.q('[data-bh-pendiente="G"]'),'VIP: tras conciliar, ya no quedan como pendientes');
 console.log(`PASS test_banco_por_autorizar_ui: ${n} comprobaciones (registradas por autorizar ≠ fallidas; el conciliador autorizado retoma individuales y global).`);
})().catch(e=>{console.error('FAIL test_banco_por_autorizar_ui:',e.stack||e.message);process.exit(1);});
