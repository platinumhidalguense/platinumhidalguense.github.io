/* Flujo del Conciliador con el servidor lento o la respuesta perdida: se avisa que sigue trabajando, no se mueve de lugar a
   quien ya abrió otra cosa, y un guardado que sí quedó no se anuncia como rechazado ni se repite. Datos ficticios. */
'use strict';
const assert=require('node:assert/strict'),{leer,pagina,espera}=require('./soporte_interfaz.cjs');
const CORTE={message:'TypeError: Failed to fetch',code:''},copia=x=>structuredClone(x);
function mundo(){
 const avisos=[],abiertos=[],llamadas=[],vistas=[],m={avisos,abiertos,llamadas,vistas,obra:{id:'o',nombre:'CENTRO UNO'},demora:0,perder:null,antes:null,frase:'AUTORIZAR S39',
  cierre:{id:'c',obra_id:'o',semana:39,periodo:'SEMANAL',estado:'REVISADO',total_neto:3000,total_trabajadores:3,snapshot_sha256:'h1',snapshot:{semana:39,items:[1,2,3].map(n=>({trabajador_id:'w'+n,numero:n,nombre:'PERSONA '+n,neto:1000}))}},
  solicitudes:[],sinLeer:[],timbrado:null,vinculos:0,plan:'p0'};
 const box=pagina('<main id="pantalla"></main>',{semanaValida:n=>n>0,crypto:require('node:crypto').webcrypto,NAV_STEP:'trabajadores',VIEW:'conciliador',structuredClone});m.box=box;
 box.prompt=()=>m.frase;
 box.usar("var OBRA=null");
 const det=()=>({cierre:copia(m.cierre),flujo:{version_id:'v',preparado_en:'t0'},diagnostico:{filas:[],pendientes:0},saldos:[],solicitudes:copia(m.solicitudes),recibos_sin_leer:copia(m.sinLeer),pagos:[],cheques:[],aplicaciones:[],versiones:[],timbrado:copia(m.timbrado)});m.det=det;
 const permisos={admin:true,escritura:true,aprobar_cierre:true};
 box.PLATINUM_CONCILIADOR_SEMANAL={pestana:()=>'flujo',invalidarDerivados(){},cierre:async(id,paso)=>{abiertos.push([id,paso]);if(box.document.querySelector('#modals .overlay'))box.document.getElementById('modals').innerHTML='';box.PLATINUM_FLOWS.cargarContexto(det(),permisos);}};
 box.PLATINUM_CONCILIADOR={mostrarCierre(){}};box.PLATINUM_RECIBOS_VERIFICACION={procesarCierre:async()=>{m.alVerificar?.();return{ok:m.sinLeer.length,failed:[]};}};
 const hacer={
  TRANSICION:j=>{m.cierre.estado=j.estado;return{ok:true};},
  PLAN_COMPROBANTES:()=>({cierre_id:'c',semana:39,vinculables:42-m.vinculos,pendientes:42-m.vinculos,plan_sha256:m.plan+m.vinculos,puede_confirmar:true,filas:[]}),
  VINCULAR_COMPROBANTES_LOTE:j=>{if(j.plan_sha256!==m.planEnviado&&j.plan_sha256!==m.plan+m.vinculos)return{error:{code:'P0001',message:'Cambió la evidencia'}};m.planEnviado=j.plan_sha256;const n=Math.min(20,42-m.vinculos);m.vinculos+=n;return{plan_sha256:j.plan_sha256,vinculados:n,restantes:42-m.vinculos};}};
 const sb={rpc:async(_,{p_accion:a,p_datos:j})=>{llamadas.push(a);if(a==='PERMISOS')return{data:permisos};if(a==='DETALLE')return{data:det()};
  if(m.demora&&!['PLAN_COMPROBANTES'].includes(a))await espera(m.demora);
  m.antes?.(a);const r=hacer[a]?hacer[a](j):{ok:true};if(r?.error)return r;
  if(m.perder===a&&!(m.saltar-->0)){m.perder=null;return{data:null,error:CORTE};}return{data:r};}};
 box.sb=sb;box.usar(leer('platinum-workflows.js'));
 box.PLATINUM_FLOWS.configure({context:()=>({obra:m.obra,workers:[],sb}),$:id=>box.document.getElementById(id),esc:x=>String(x??''),money:x=>Number(x||0).toFixed(2),table:(h,r)=>r.join(''),toast:(t,c,b)=>avisos.push([t,c||'',b]),go:async o=>{m.obra={id:o,nombre:'CENTRO'};},reload:async()=>{},
  modal:h=>{vistas.push(h);box.document.getElementById('modals').innerHTML='<div class="overlay">'+h+'</div>';},capture:async(s,p)=>({obra_id:'o',semana:s,periodo:p,snapshot:{semana:s}})});
 m.f=box.PLATINUM_FLOWS;m.n=a=>llamadas.filter(x=>x===a).length;m.abrir=()=>box.PLATINUM_CONCILIADOR_SEMANAL.cierre('c');return m;
}
(async()=>{
 {// Servidor lento: a la vista «Guardando…», se quita al terminar y otro clic recibe respuesta en vez de silencio.
  const m=mundo();await m.abrir();m.demora=650;const p=m.f.transicion('c','AUTORIZADO');await espera(480);
  assert.match(m.box.document.getElementById('toasts').textContent,/Guardando…/,'Se ve que sigue trabajando');
  await m.f.revisarComprobantes('c');assert.match(m.avisos.at(-1)[0],/Todavía no termina la operación anterior/);await p;
  assert.equal(m.n('TRANSICION'),1);assert.equal(m.box.document.getElementById('toasts').textContent,'');assert.equal(m.abiertos.at(-1)[1],2);
  m.demora=0;await m.f.revisarComprobantes('c');assert.equal(m.box.document.getElementById('toasts').textContent,'','Una respuesta rápida no parpadea');}
 {// Mientras se guardaba se abrió otra ventana: sigue ahí, con lo escrito, y el aviso ofrece abrir el cierre.
  const m=mundo();await m.abrir();m.demora=80;const n=m.abiertos.length,p=m.f.transicion('c','AUTORIZADO');await espera(30);
  m.box.document.getElementById('modals').innerHTML='<div class="overlay"><input id="folio" value="123"></div>';await p;
  assert(m.box.document.getElementById('folio'),'La ventana abierta no se cierra sola');assert.equal(m.abiertos.length,n);const a=m.avisos.at(-1);assert.match(a[0],/Etapa confirmada: AUTORIZADO/);assert.notEqual(a[1],'ok','No da por guardado lo de la otra ventana');assert.equal(a[2].texto,'Abrir');}
 {// Cambió de centro mientras se guardaba: no se le regresa; el aviso dice de qué centro es.
  const m=mundo();await m.abrir();m.demora=80;const n=m.abiertos.length,p=m.f.transicion('c','AUTORIZADO');await espera(30);m.obra={id:'o2',nombre:'CENTRO DOS'};await p;
  assert.equal(m.obra.id,'o2');assert.equal(m.abiertos.length,n);assert.match(m.avisos.at(-1)[0],/^CENTRO UNO · S39 · Etapa confirmada/);}
 {// La autorización quedó pero se perdió la respuesta: se relee y se dice que quedó, sin mandarla otra vez.
  const m=mundo();await m.abrir();m.perder='TRANSICION';await m.f.transicion('c','AUTORIZADO');assert.equal(m.n('TRANSICION'),1);assert.match(m.avisos.at(-1)[0],/Etapa confirmada: AUTORIZADO/);
  // Se perdió antes de llegar: se dice que no se guardó y se puede repetir.
  const k=mundo();await k.abrir();const r=k.box.sb.rpc;let corte=true;k.box.sb.rpc=async(n,p)=>p.p_accion==='TRANSICION'&&corte?(corte=false,{data:null,error:CORTE}):r(n,p);await k.f.transicion('c','AUTORIZADO');assert.equal(k.cierre.estado,'REVISADO');assert.match(k.avisos.at(-1)[0],/^No se guardó porque se cortó la conexión/);
  await k.f.transicion('c','AUTORIZADO');assert.equal(k.cierre.estado,'AUTORIZADO');}
 {// Vincular pagos: el tercer lote guardó y se perdió la respuesta. La lista se pone al día y el mismo botón termina.
  const m=mundo();m.cierre.estado='AUTORIZADO';await m.abrir();await m.f.revisarComprobantes('c');m.perder='VINCULAR_COMPROBANTES_LOTE';m.saltar=1;await m.f.confirmarVinculos('c');
  assert.equal(m.vinculos,40);assert.match(m.avisos.at(-1)[0],/falta\(n\) 2 por vincular/);assert.match(m.vistas.at(-1),/Vincular todos los coincidentes \(2\)/);
  // Un aviso de otra pantalla refresca el cierre mientras se lee la lista: el botón sigue sirviendo al primer clic.
  m.f.cargarContexto(m.det(),{admin:true,escritura:true,aprobar_cierre:true});await m.f.confirmarVinculos('c');assert.equal(m.vinculos,42);}
 {// Faltan recibos: se dice cuántos y de quién antes de pedir confirmaciones; no se manda al servidor.
  const m=mundo();m.cierre.estado='AUTORIZADO';const fila=(t,e)=>({tid:t,estado:e});m.timbrado={pendientes:2,filas:[fila('w1','COINCIDE'),fila('w2','SIN_XML_O_PDF_TIMBRADO'),fila('w3','SIN_XML_O_PDF_TIMBRADO')]};await m.abrir();
  await m.f.transicion('c','TIMBRADO');assert.equal(m.n('TRANSICION'),0);assert.deepEqual(m.box.preguntas,[]);assert.match(m.avisos.at(-1)[0],/Faltan 2 de 3 recibos: #2 PERSONA 2, #3 PERSONA 3/);
  // Uno ya está archivado: se ofrece verificarlo, y se dice quién sigue faltando.
  m.sinLeer=[{id:'d2',trabajador_id:'w2'}];await m.abrir();m.alVerificar=()=>{m.sinLeer=[];m.timbrado.filas[1].estado='COINCIDE';m.timbrado.pendientes=1;};await m.f.transicion('c','TIMBRADO');
  assert.equal(m.n('TRANSICION'),0);assert.equal(m.box.preguntas.length,1);assert.match(m.avisos.at(-1)[0],/Falta 1 de 3 recibos: #3 PERSONA 3\. No se marcó timbrado/);
  // Completos: el camino normal no cambia.
  m.timbrado={pendientes:0,filas:['w1','w2','w3'].map(t=>fila(t,'COINCIDE'))};await m.abrir();await m.f.transicion('c','TIMBRADO');assert.equal(m.cierre.estado,'TIMBRADO');}
 console.log('PASS flujo del Conciliador: espera visible, sin cambiar de lugar, respuesta perdida, lotes y recibos faltantes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
