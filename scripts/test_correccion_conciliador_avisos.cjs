/* Pantallas del Conciliador que decían algo que no pasó: «Pago parcial» en $0.00, paso 2 «· 0» con pagos registrados, recibos
   faltantes sin nombre, comparador vacío sin explicación, «Reintentar» que repite el mismo error y el reporte elegido que se perdía. Datos ficticios. */
'use strict';
const assert=require('node:assert/strict'),{leer,modulo,partes,pagina}=require('./soporte_interfaz.cjs');
const copia=x=>structuredClone(x),espera=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));},money=v=>Number(v||0).toFixed(2);
async function pasos({estado='TIMBRADO',paso=3,personas=[],pagos=[],timbrado=null,sinLeer=[],items=[],transferencias=[],archivos=[]}={}){
 const box=pagina('<div id="modal"></div>',{USER:{id:'yo'},OBRA:{id:'o',nombre:'CENTRO'},WORKERS:[],structuredClone,sha256Hex:async()=>'',semanaValida:n=>n>0,crypto:require('node:crypto').webcrypto,esc:v=>String(v??''),money,textoEstado:v=>({PAGO_PARCIAL:'Pago parcial',SIN_PAGO:'Sin pago',COINCIDE:'Coincide'})[v]||String(v),ctrlTabla:(h,r)=>'<table><tbody>'+r.join('')+'</tbody></table>',
  razonSocialEmpresa:()=>'E',empresaDeObra:()=>'P',puedeEditarTrabajador:()=>true,esAdmin:()=>true,esVip:()=>true,semObra:()=>39,toast(){},closeModal(){}});
 const $=id=>box.document.getElementById(id);box.$=$;box.modal=h=>{$('modal').innerHTML=h;};
 box.PLATINUM_CONCILIADOR_CORE=require('../frontend/modulos/58-conciliador-core.js');box.PLATINUM_CONCILIADOR_PERSISTENCIA=require('../frontend/modulos/59-conciliador-persistencia.js');
 const cierre={id:'c',obra_id:'o',semana:39,periodo:'SEMANAL',estado,autorizado_por:'otra',snapshot_sha256:'h',snapshot:{items}},exp={obra_id:'o',cierre_id:'c',estado:{paso_actual:paso,revision:1},archivos,resumen:{noi:{cero:true,guardado:true,diferencias:0},personas},solo_lectura:false};
 box.sb={rpc:async()=>({data:copia(exp)}),storage:{from:()=>({})}};box.usar(leer('platinum-workflows.js'));
 box.PLATINUM_FLOWS.configure({context:()=>({obra:box.OBRA,workers:[],sb:box.sb}),$,esc:box.esc,money,table:box.ctrlTabla,modal:box.modal,toast(){}});
 const d={cierre,diagnostico:{filas:[]},pagos,versiones:[],saldos:[],solicitudes:[],flujo:{},timbrado,recibos_sin_leer:sinLeer,cheques:[],aplicaciones:[]},per={admin:true,escritura:true,aprobar_cierre:true};
 box.PLATINUM_FLOWS.cargarContexto(d,per);box.usar(modulo('60'));
 const montar=(id='c')=>{const c={...cierre,id},x={...exp,cierre_id:id},y={...d,cierre:c};return box.PLATINUM_CONCILIADOR.mostrarCierre(y,per,{contexto:{detalle:y,expediente:x,cierres:[c],semana:39,transferencias},expediente:x,paso});};
 await montar();await espera();
 return{box,montar,q:s=>box.document.querySelector(s),texto:s=>(box.document.querySelector(s)?.textContent||'').replace(/\s+/g,' ').trim()};
}
(async()=>{
 {// Nadie ha pagado: no es un pago parcial. Quien sí recibió una parte, sí.
  const p=(n,pagado)=>({tid:'w'+n,numero:n,nombre:'PERSONA '+n,prevision:0,esperado:1000,neto_timbrado:1000,pagado,saldo:1000-pagado,diferencia:pagado-1000,estado_pago:'PAGO_PARCIAL'});
  const a=await pasos({personas:[p(1,0),p(2,400)]}),filas=[...a.box.document.querySelectorAll('#cg-panel tr')].map(x=>x.textContent);
  assert.match(filas.find(x=>/#1 /.test(x)),/Sin pago/);assert.doesNotMatch(filas.find(x=>/#1 /.test(x)),/Pago parcial/);assert.match(filas.find(x=>/#2 /.test(x)),/Pago parcial/);}
 {// Paso 2: lo registrado va primero, con rechazos aparte y sin contar dos veces un comprobante repetido.
  const g=(id,estado,importe)=>({id,trabajador_id:'w1',estado,importe,fecha:'2026-12-26',origen:'GLOBAL'}),a=await pasos({estado:'AUTORIZADO',paso:2,pagos:[g('a','EXITOSO',2000.1),g('b','EXITOSO',2010.27),g('c','EXITOSO',2010.27),g('d','RECHAZADO',2400.26)],transferencias:[{id:'c',repetido:true}]});
  assert.match(a.texto('#cg-pagos'),/Pagos registrados: 2 · \$4010\.37\. Rechazados por el banco: 1 · \$2400\.26 \(no cuentan como pago\)/);assert.doesNotMatch(a.texto('#cg-panel'),/guardadas · 0/);
  const b=await pasos({estado:'AUTORIZADO',paso:2});assert.match(b.texto('#cg-pagos'),/Todavía no hay pagos registrados de este periodo/);
  const c=await pasos({estado:'AUTORIZADO',paso:2,archivos:[{id:'f1234567',etapa:2,nombre:'global.pdf',estado:'LEIDO'}]});assert.match(c.texto('#cg-panel'),/guardadas · 1.*global\.pdf/,'Los originales del paso siguen a la vista cuando existen');}
 {// Paso 3 autorizado: cuántos recibos faltan y de quién, antes de pulsar; los archivados no cuentan como faltantes.
  const items=[1,2,3,4,5,6,7,8].map(n=>({trabajador_id:'w'+n,numero:n,nombre:'PERSONA '+n})),f=(n,estado)=>({tid:'w'+n,estado}),tim={pendientes:7,filas:[f(1,'COINCIDE'),f(2,'DIFERENCIA_TIMBRADO'),...[3,4,5,6,7,8].map(n=>f(n,'SIN_XML_O_PDF_TIMBRADO'))]};
  const a=await pasos({estado:'AUTORIZADO',items,timbrado:tim}),t=a.texto('#cg-falta');assert.match(t,/Faltan 6 de 8 recibos para timbrar: #3 PERSONA 3, .*#7 PERSONA 7 y 1 más/);assert.match(t,/Ver a las 6 personas/);assert.match(t,/1 recibo\(s\) no coinciden con la fotografía: #2 PERSONA 2/);assert(a.q('#cg-falta [data-cg="importar-recibos"]'));
  const b=await pasos({estado:'AUTORIZADO',items,timbrado:tim,sinLeer:[2,3,4,5,6,7,8].map(n=>({id:'d'+n,trabajador_id:'w'+n}))});assert.match(b.texto('#cg-falta'),/7 recibo\(s\) ya están archivados.*No falta ningún recibo por importar/);assert.equal(b.q('#cg-falta [data-cg="importar-recibos"]'),null);
  const c=await pasos({estado:'AUTORIZADO',items,timbrado:{pendientes:0,filas:items.map((_,i)=>f(i+1,'COINCIDE'))}});assert.match(c.texto('#cg-falta'),/Los 8 recibos ya están verificados/);}
 {// La pantalla se volvió a montar sola con el selector de archivos abierto: el reporte elegido sigue en la nueva, no se pierde en silencio.
  const elegir=async otro=>{const a=await pasos({estado:'BORRADOR',paso:1}),subidos=[],leidos=[],avisos=[],rpc=a.box.sb.rpc,viejo=a.q('#noi-file'),pausa=ms=>new Promise(r=>setTimeout(r,ms));
   a.box.toast=t=>avisos.push(t);a.box._CTRLNOI=null;a.box.ctrlLeerArchivoNOI=async x=>{leidos.push(x.files[0].name);};
   a.box.sb.rpc=async(n,p)=>p.p_accion==='ARCHIVO_INICIAR'?(subidos.push([p.p_datos.cierre_id,p.p_datos.nombre]),{data:{id:'arch0001',etapa:1,estado:'ARCHIVADO',nombre:p.p_datos.nombre,revision:1}}):rpc(n,p);
   Object.defineProperty(viejo,'files',{configurable:true,value:[new File(['x'],'noi.xlsx')]});a.box.PLATINUM_CONCILIADOR.desmontar();const listo=viejo.onchange();await pausa(30);await a.montar(otro);await listo;return{subidos,leidos,avisos};};
  const a=await elegir();assert.deepEqual([a.subidos,a.leidos,a.avisos],[[['c','noi.xlsx']],['noi.xlsx'],[]],'Se archiva una vez y se lee');
  const b=await elegir('c2');assert.deepEqual([b.subidos,b.leidos],[[],[]],'Nunca se sube a otro cierre');assert.match(b.avisos.join(),/no se subió\. Vuelve a elegirlo/);}
 {// Comparador sin suficientes fotografías: dice cuántas hay; con más páginas por ver no afirma nada.
  const box=pagina();const f=modulo('66'),i=f.indexOf('function faltanVersiones(');assert(i>0,'El comparador vacío se explica');box.usar(f.slice(i,f.indexOf('\n  function ',i+10)));
  const v=(n,mas)=>box.faltanVersiones({refs:new Map(Array.from({length:n},(_,k)=>[k,{}])),vp:0,masVersiones:!!mas});
  assert.match(v(0),/hay 0 y hacen falta 2/);assert.match(v(1),/hay 1 y hacen falta 2/);assert.equal(v(2),'');assert.equal(v(1,true),'');}
 {// El cierre que se tenía abierto ya no existe: Reintentar vuelve a la semana en vez de repetir el error.
  const pedidos=[];let falla=true;const box=pagina('<main id="scr-app"><section id="conciliador-root"></section></main>',{AbortController,structuredClone,USER:{id:'u'},OBRA:{id:'o',nombre:'CENTRO'},VIEW:'conciliador',NAV_STEP:'trabajadores',WORKERS:[],CHEQUES:[],esc:v=>String(v??''),money,ctrlTabla:()=>'',toast(){},closeModal(){},razonSocialEmpresa:()=>'E',empresaDeObra:()=>'P',semObra:()=>39,puedeEditarTrabajador:()=>true,unaVez:(b,f)=>f(),setView(){},PLATINUM_FLOWS:{}});
  box.$=id=>box.document.getElementById(id);Object.assign(globalThis,require('./soporte_semana_operativa.cjs'));Object.assign(box,require('./soporte_semana_operativa.cjs'));
  box.PLATINUM_CONCILIACION_SEMANAL=require('../frontend/modulos/61-conciliacion-semanal.js');box.PLATINUM_CONCILIADOR={desmontar(){},estaCapturando:()=>false,estado:()=>null,mostrarCierre(){}};
  box.sb={rpc:async(_,p)=>{pedidos.push(p.p_cierre||null);return falla?{data:null,error:{code:'P0002',message:'Ese registro ya no existe o cambió. Actualiza la página.'}}:{data:{obra_id:'o',semana:39,semana_actual:39,desde:'2026-12-21',hasta:'2026-12-27',modo:'ACTUAL',semanas:[{semana:39}],cierres:[],personas:[],transferencias:[],cheques:[],alertas:[],permisos:{escritura:true}}};}};
  box.usar(modulo('62'));await box.PLATINUM_CONCILIADOR_SEMANAL.cierre('perdido');await espera();const b=box.document.querySelector('[data-cs="recargar"]');assert(b,'Hay botón para reintentar');assert.equal(pedidos.at(-1),'perdido');
  falla=false;const e=new box.Event('click',{bubbles:true});b.dispatchEvent(e);await espera();assert.equal(pedidos.at(-1),null,'No vuelve a pedir el cierre que ya no existe');}
 console.log('PASS avisos del Conciliador: pago en cero, pagos registrados, recibos faltantes, archivo elegido, comparador y reintentar.');
})().catch(e=>{console.error(e);process.exitCode=1;});
