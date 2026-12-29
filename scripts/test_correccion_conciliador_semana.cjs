/* Menos pasos en la semana: qué cambió contra el periodo anterior, qué pagos faltan y por qué, avisos normales plegados y el
   timbrado con una sola pregunta. Código real de 60, 62, 65, 84 y platinum-workflows; datos ficticios. */
'use strict';
const assert=require('node:assert/strict'),{leer,modulo,pagina,espera}=require('./soporte_interfaz.cjs');
const copia=x=>structuredClone(x),money=v=>Number(v||0).toFixed(2),lee=async()=>{for(let i=0;i<25;i++)await new Promise(r=>setImmediate(r));};
const base={structuredClone,sha256Hex:async()=>'',File:class{},crypto:require('node:crypto').webcrypto,semanaValida:n=>n>0,USER:{id:'yo'},OBRA:{id:'o',nombre:'CENTRO'},esc:v=>String(v??''),money,textoEstado:v=>String(v),textoError:e=>String(e?.message??e),ctrlTabla:(h,r)=>'<table><thead><tr><th>'+h.join('</th><th>')+'</th></tr></thead><tbody>'+r.join('')+'</tbody></table>',
 razonSocialEmpresa:()=>'E',empresaDeObra:()=>'P',puedeEditarTrabajador:()=>true,esAdmin:()=>true,semObra:()=>39,toast(){},closeModal(){}};
const item=(n,monto,mas={})=>({tipo:'NOMINA',trabajador_id:'w'+n,numero:n,nombre:'PERSONA '+n,monto,sueldo_nomina:monto,retenciones:0,prevision_social:0,...mas});
const foto=(semana,desde,hasta,items)=>({obra_id:'o',empresa_codigo:'P',periodo:'SEMANAL',semana,desde,hasta,items});
/* ---------- Pasos del Conciliador ---------- */
async function pasos({estado='BORRADOR',paso=1,items=[],previo=null,errorPrevio=null,vip=true,lectura=false,saldos=[],pagos=[],aplicaciones=[],transferencias=[],workers=[],originales=[],otros=[],semanas,cheques=[]}={}){
 const lecturas=[],avisos=[],box=pagina('<div id="cs-rechazadas" class="stat g"><div class="n">0</div></div><div id="modal"></div>',{...base,WORKERS:workers,esVip:()=>vip,toast:t=>avisos.push(t)}),$=id=>box.document.getElementById(id);box.$=$;box.modal=h=>{$('modal').innerHTML=h;};
 box.PLATINUM_CONCILIADOR_CORE=require('../frontend/modulos/58-conciliador-core.js');box.PLATINUM_CONCILIADOR_PERSISTENCIA=require('../frontend/modulos/59-conciliador-persistencia.js');box.PLATINUM_PAGOS_SABADO={};
 box.usar(modulo('65'));if(!box.PLATINUM_RECORRIDO_CORE)box.PLATINUM_RECORRIDO_CORE=require('../frontend/modulos/65-recorrido-core.js');
 box.PLATINUM_FALTAN_COMPROBANTES={operacionesDeSemana:d=>d};box.fetchAllRows=async f=>{f();return{data:originales};};
 const cierre={id:'c',obra_id:'o',semana:39,periodo:'SEMANAL',estado,autorizado_por:'otra',snapshot_sha256:'h',snapshot:foto(39,'2026-12-21','2026-12-27',items)},exp={obra_id:'o',cierre_id:'c',estado:{paso_actual:paso,revision:1},archivos:[],resumen:{noi:{cero:true,guardado:true,diferencias:0},personas:[]},solo_lectura:lectura};
 box.sb={rpc:async()=>({data:copia(exp)}),storage:{from:()=>({})},from:t=>{const q={select:()=>q,is:()=>q,gte:()=>q,eq(k,v){(q.f??={})[k]=v;return q;},maybeSingle:async()=>{lecturas.push([t,q.f]);return errorPrevio?{error:{message:errorPrevio}}:{data:copia(previo)};}};return q;}};
 box.usar(leer('platinum-workflows.js'));box.PLATINUM_FLOWS.configure({context:()=>({obra:box.OBRA,workers:[],sb:box.sb}),$,esc:box.esc,money,table:box.ctrlTabla,modal:box.modal,toast(){}});
 const d={cierre,diagnostico:{filas:[]},pagos,versiones:[],saldos:saldos.map(s=>({vigente:true,cierre_id:'c',metodo:'TRANSFERENCIA',pago_registrado:0,...s})),solicitudes:[],flujo:{},timbrado:null,recibos_sin_leer:[],cheques:[],aplicaciones},per={admin:true,escritura:!lectura,aprobar_cierre:vip};
 box.PLATINUM_FLOWS.cargarContexto(d,per);box.usar(modulo('60'));
 const cierres=[cierre,...(previo?[{id:previo.id,semana:previo.semana,periodo:previo.periodo||'SEMANAL',estado:previo.estado}]:[]),...otros];
 await box.PLATINUM_CONCILIADOR.mostrarCierre(d,per,{contexto:{detalle:d,expediente:exp,cierres,semanas,cheques,semana:39,desde:'2026-12-21',hasta:'2026-12-27',transferencias},expediente:exp,paso});await lee();
 return{box,lecturas,avisos,q:s=>box.document.querySelector(s),texto:s=>(box.document.querySelector(s)?.textContent||'').replace(/\s+/g,' ').trim(),filas:s=>[...box.document.querySelectorAll(s+' tbody tr')].map(x=>x.textContent.replace(/\s+/g,' ').trim())};
}
/* ---------- Transición a TIMBRADO ---------- */
function flujo(){
 const m={avisos:[],preguntas:[],llamadas:[],falla:0,cierre:{id:'c',obra_id:'o',semana:39,periodo:'SEMANAL',estado:'AUTORIZADO',total_neto:3000,total_trabajadores:3,snapshot_sha256:'h1',snapshot:{semana:39,items:[1,2,3].map(n=>item(n,1000))}},sinLeer:[1,2,3].map(n=>({id:'d'+n,trabajador_id:'w'+n})),estados:['SIN_XML_O_PDF_TIMBRADO','SIN_XML_O_PDF_TIMBRADO','SIN_XML_O_PDF_TIMBRADO'],verificar:()=>{m.sinLeer=[];m.estados=m.estados.map(()=>'COINCIDE');}};
 const box=pagina('',{...base,NAV_STEP:'trabajadores',VIEW:'conciliador',confirm:t=>{m.preguntas.push(t);return m.responde?m.responde(t):true;}}),per={admin:true,escritura:true,aprobar_cierre:true};
 const det=()=>({cierre:copia(m.cierre),flujo:{version_id:'v'},diagnostico:{filas:[],pendientes:0},saldos:[],solicitudes:[],recibos_sin_leer:copia(m.sinLeer),pagos:[],cheques:[],aplicaciones:[],versiones:[],timbrado:{pendientes:m.estados.filter(e=>e!=='COINCIDE').length,filas:m.estados.map((estado,i)=>({tid:'w'+(i+1),estado}))}});
 box.PLATINUM_CONCILIADOR_SEMANAL={pestana:()=>'flujo',invalidarDerivados(){},cierre:async()=>box.PLATINUM_FLOWS.cargarContexto(det(),per)};box.PLATINUM_CONCILIADOR={mostrarCierre(){}};
 box.PLATINUM_RECIBOS_VERIFICACION={procesarCierre:async()=>{const n=m.sinLeer.length;m.verificar();return{ok:n-m.falla,failed:Array.from({length:m.falla},()=>({nombre:'PERSONA 3',error:'ilegible'}))};}};
 const sb={rpc:async(_,{p_accion:a,p_datos:j})=>{m.llamadas.push(a);if(a==='PERMISOS')return{data:per};if(a==='DETALLE')return{data:det()};if(a==='TRANSICION')m.cierre.estado=j.estado;return{data:{ok:true}};}};box.sb=sb;box.usar(leer('platinum-workflows.js'));
 box.PLATINUM_FLOWS.configure({context:()=>({obra:base.OBRA,workers:[],sb}),$:id=>box.document.getElementById(id),esc:base.esc,money,table:(h,r)=>r.join(''),toast:t=>m.avisos.push(t),go:async()=>{},reload:async()=>{},modal(){},capture:async()=>({})});
 m.timbrar=async()=>{await box.PLATINUM_CONCILIADOR_SEMANAL.cierre('c');await box.PLATINUM_FLOWS.transicion('c','TIMBRADO');};m.n=a=>m.llamadas.filter(x=>x===a).length;return m;
}
/* ---------- Avisos del periodo ---------- */
async function avisosDe(mas){
 const box=pagina('<main id="scr-app"><section id="conciliador-root"></section></main>',{...base,AbortController,VIEW:'conciliador',NAV_STEP:'trabajadores',WORKERS:[],CHEQUES:[],setView(){},PLATINUM_FLOWS:{},...require('./soporte_semana_operativa.cjs')});Object.assign(globalThis,require('./soporte_semana_operativa.cjs'));
 box.usar(modulo('29').match(/async function unaVez[\s\S]*?\n}/)?.[0]||'');box.$=id=>box.document.getElementById(id);box.PLATINUM_CONCILIACION_SEMANAL=require('../frontend/modulos/61-conciliacion-semanal.js');box.PLATINUM_CONCILIADOR={desmontar(){},estaCapturando:()=>false,estado:()=>null,mostrarCierre(){}};
 const a=(n,tipo,severidad='AMARILLO')=>({tipo,severidad,trabajador_id:'w'+n,numero:n,nombre:'PERSONA '+n,importe:100,descripcion:tipo});
 box.sb={rpc:async()=>({data:{obra_id:'o',semana:39,semana_actual:39,desde:'2026-12-21',hasta:'2026-12-27',modo:'ACTUAL',semanas:[{semana:39}],cierres:[],personas:[],transferencias:[],cheques:[],permisos:{escritura:true},alertas:[a(1,'SALDO_PENDIENTE'),a(2,'SALDO_PENDIENTE')],...(typeof mas==='function'?mas(a):mas)}})};
 box.usar(modulo('62'));await box.PLATINUM_CONCILIADOR_SEMANAL.flujo();await lee();
 const nodo=box.document.getElementById('cs-alertas'),normal=box.document.getElementById('cs-sin-comprobante');assert(nodo);return{texto:nodo.textContent.replace(/\s+/g,' '),normal:normal?.textContent.replace(/\s+/g,' ')||'',abierto:!!normal?.hasAttribute('open'),abiertos:[...nodo.querySelectorAll('details[open]')].map(x=>x.textContent)};
}
(async()=>{
 {// Cambios contra la semana anterior: nueva, quien ya no está, cambio grande y neto en cero; 20 % y $500 a la vez.
  const hoy=[item(1,1000),item(2,2600),item(3,1400),item(4,9000),item(5,0),item(6,1500)],antes=[item(1,1000),item(2,2000),item(3,1000),item(4,8000),item(5,900),item(7,700)];
  const a=await pasos({items:hoy,previo:{id:'p',obra_id:'o',semana:38,estado:'AUTORIZADO',snapshot:foto(38,'2026-12-14','2026-12-20',antes)}}),t=a.texto('#cg-cambios');
  assert.match(t,/Cambios contra S38: 1 persona nueva, 1 que ya no está, 1 con más de 20 % y más de \$500 de diferencia y 1 con neto en cero\. Neto total: antes \$13600\.00, ahora \$15500\.00\./);
  const f=a.filas('#cg-cambios');assert.equal(f.length,4);assert.match(f[0],/#5 PERSONA 5\s?Neto en cero/);assert.match(f[1],/#6 PERSONA 6\s?Persona nueva/);assert.match(f[2],/#7 PERSONA 7\s?Ya no está/);assert.match(f[3],/#2 PERSONA 2\s?Subió 30 %/,'$400 (40 %) y $1,000 (12.5 %) no se señalan');
  assert(a.q('[data-cg="autorizar"]')&&!a.q('[data-cg="autorizar"]').disabled,'Sólo informa: se puede autorizar');assert.equal(a.q('#cg-cambios details').hasAttribute('open'),false);assert.deepEqual(copia(a.lecturas),[['control_cierres_nomina',{obra_id:'o',id:'p'}]]);}
 {// Sin cambios lo dice; una anterior sin autorizar se advierte; sin anterior no inventa.
  const p=e=>({id:'p',obra_id:'o',semana:38,estado:e,snapshot:foto(38,'2026-12-14','2026-12-20',[item(1,1000)])});
  const a=await pasos({items:[item(1,1010)],previo:p('PAGADO')});assert.match(a.texto('#cg-cambios'),/las mismas personas, ninguna con más de 20 %/);assert.doesNotMatch(a.texto('#cg-cambios'),/todavía pueden cambiar/);assert.equal(a.q('#cg-cambios details'),null);
  const b=await pasos({items:[item(1,1010)],previo:p('BORRADOR')});assert.match(b.texto('#cg-cambios'),/La fotografía anterior no está autorizada: sus importes todavía pueden cambiar/);
  const c=await pasos({items:[item(1,1010)],otros:[{id:'q',semana:38,periodo:'QUINCENAL',estado:'PAGADO'},{id:'z',semana:40,periodo:'SEMANAL',estado:'PAGADO'}]});assert.match(c.texto('#cg-cambios'),/No hay una fotografía anterior de esta periodicidad/);assert.equal(c.lecturas.length,0);}
 {// JIRE: las claves del calendario no van en orden de fechas. Manda la fecha en que empieza el periodo, no el número.
  const previo={id:'p',obra_id:'o',semana:52,estado:'PAGADO',snapshot:foto(52,'2026-12-14','2026-12-20',[item(1,1000)])},semanas=[{semana:38,desde:'2026-11-01'},{semana:39,desde:'2026-12-21'},{semana:40,desde:'2027-01-01'},{semana:52,desde:'2026-12-14'}];
  const otros=[{id:'q',semana:38,periodo:'SEMANAL',estado:'PAGADO'},{id:'z',semana:40,periodo:'SEMANAL',estado:'BORRADOR'}];
  const a=await pasos({items:[item(1,2000)],previo,semanas,otros});assert.match(a.texto('#cg-cambios'),/Cambios contra S52: 1 con más de 20 %/,'La anterior por fecha aunque su clave sea mayor');assert.deepEqual(copia(a.lecturas),[['control_cierres_nomina',{obra_id:'o',id:'p'}]]);
  const b=await pasos({items:[item(1,2000)],semanas,otros:[otros[1]]});assert.match(b.texto('#cg-cambios'),/No hay una fotografía anterior/);assert.equal(b.lecturas.length,0,'Una posterior no es la anterior');}
 {// Quien no tiene acceso total no recibe los importes de otra semana; ya autorizada no estorba; una falla se dice y no bloquea.
  const previo={id:'p',obra_id:'o',semana:38,estado:'PAGADO',snapshot:foto(38,'2026-12-14','2026-12-20',[item(1,1000)])};
  const a=await pasos({items:[item(1,1)],previo,vip:false});assert.equal(a.texto('#cg-cambios'),'');assert.equal(a.lecturas.length,0);
  const b=await pasos({items:[item(1,1)],previo,estado:'AUTORIZADO'});assert.equal(b.texto('#cg-cambios'),'');
  const c=await pasos({items:[item(1,1)],previo,errorPrevio:'sin conexión'});assert.match(c.texto('#cg-cambios'),/No se pudo comparar contra S38: sin conexión/);assert(!c.q('[data-cg="autorizar"]').disabled);}
 {// Faltan pagos: cuántos, quiénes, por qué y a dónde ir.
  const s=(n,saldo,mas)=>({trabajador_id:'w'+n,numero:n,nombre:'PERSONA '+n,saldo,...mas}),w=n=>({id:'w'+n,cuenta:'123'+n}),saldos=[s(1,0),s(2,100),s(3,200.5),s(4,300),s(5,400),s(6,500,{pago_registrado:50}),s(7,-20)];
  const o={estado:'TIMBRADO',paso:3,saldos,workers:[w(1),w(2),{id:'w3'},w(4),w(5),w(6),w(7)],pagos:[{id:'g',trabajador_id:'w4',estado:'EXITOSO',importe:300}],originales:[{trabajador_id:'w5',estado:'RECHAZADO'},{trabajador_id:'w2',estado:'RECHAZADO'},{trabajador_id:'w2',estado:'EXITOSO'}]};
  const a=await pasos(o),t=a.texto('#cg-falta');
  assert.match(t,/Faltan 5 pagos por \$1500\.50: 1 con pago registrado sin vincular \(#4\), 1 sin cuenta \(#3\), 1 rechazado por el banco \(#5\), 1 con pago incompleto \(#6\) y 1 sin comprobante del banco \(#2\)/);
  assert.match(t,/se liga con «Vincular comprobantes»/);assert.match(t,/1 pago\(s\) de más por \$20\.00 \(#7\)/);assert(a.q('#cg-falta [data-cg="revision-sabado"]'),'Lleva a la revisión para cheque');assert.equal(a.texto('#cs-rechazadas'),'1','La tarjeta no dice 0 junto a un rechazo');
  const b=await pasos({...o,saldos:[s(2,100)],originales:[]});assert.match(b.texto('#cg-falta'),/Falta 1 pago por \$100\.00: 1 sin comprobante del banco \(#2\)/);assert.equal(b.q('#cg-falta [data-cg="revision-sabado"]'),null,'Con cuenta y sin rechazo no se manda a cheque');assert.equal(b.texto('#cs-rechazadas'),'0');
  const c=await pasos({...o,saldos:[s(1,0)]});assert.match(c.texto('#cg-falta'),/Pagos completos\. Falta marcar pagado/);
  // Con el cheque ya creado no se manda otra vez a crearlo: falta capturar su número. El de finiquito no cubre la nómina ni uno cancelado cuenta.
  const q=(n,estatus,tipo_pago='CHEQUE')=>({trabajador_id:'w'+n,estatus,tipo_pago}),x=await pasos({...o,saldos:[s(3,200.5),s(5,400)],cheques:[q(3,'PENDIENTE'),q(5,'PENDIENTE')]});
  assert.match(x.texto('#cg-falta'),/Faltan 2 pagos por \$600\.50: 2 con cheque pendiente de expedir \(#3, #5\)\. Captura el número de los cheques pendientes en «Gestión de Cheques»/);assert.equal(x.q('#cg-falta [data-cg="revision-sabado"]'),null);
  const y=await pasos({...o,saldos:[s(3,200.5),s(5,400)],cheques:[q(3,'PENDIENTE','FINIQUITO'),q(5,'CANCELADO')]});assert.match(y.texto('#cg-falta'),/1 sin cuenta \(#3\) y 1 rechazado por el banco \(#5\)/);assert(y.q('#cg-falta [data-cg="revision-sabado"]'));}
 {// Antes de pagar, los saldos van en un renglón cerrado; un rechazo sigue a la vista; con el primer pago vuelven todos.
  const a=await avisosDe({});assert.match(a.normal,/2 personas sin comprobante todavía: es normal antes de pagar/);assert.equal(a.abierto,false);assert.doesNotMatch(a.texto,/requieren revisión/);
  const b=await avisosDe(a=>({alertas:[a(1,'SALDO_PENDIENTE'),a(3,'RECHAZO','ROJO')]}));assert.match(b.texto,/1 aviso\(s\) de este periodo requieren revisión/);assert.match(b.abiertos.join(),/PERSONA 3/);assert.doesNotMatch(b.abiertos.join(),/PERSONA 1/);assert.match(b.normal,/1 persona sin comprobante todavía/);
  for(const mas of [{transferencias:[{id:'p',trabajador_id:'w1',estado:'EXITOSO',importe:1}]},{modo:'HISTORICO'},{cheques:[{id:'q',trabajador_id:'w1',estatus:'EXPEDIDO',importe:1}]}]){const c=await avisosDe(mas);assert.match(c.texto,/2 aviso\(s\) de este periodo requieren revisión/);assert.equal(c.normal,'');}}
 {// Recibos confirmados sin verificar: una pregunta dice las dos cosas y la etapa cambia sólo si todo coincide.
  const m=flujo();await m.timbrar();assert.equal(m.preguntas.length,1);assert.match(m.preguntas[0],/Se verificarán 3 PDF archivados y, si todo coincide, S39 pasará a TIMBRADO/);assert.match(m.preguntas[0],/3 trabajador\(es\) · neto \$3000\.00/);assert.equal(m.n('TRANSICION'),1);assert.equal(m.cierre.estado,'TIMBRADO');
  const no=flujo();no.responde=()=>false;await no.timbrar();assert.equal(no.n('TRANSICION'),0);assert.equal(no.sinLeer.length,3,'Sin aceptar no se verifica nada');}
 {// Uno no se pudo leer, o quedó distinto: no se marca. Si la fotografía cambió mientras tanto, se vuelve a preguntar.
  const a=flujo();a.falla=1;await a.timbrar();assert.equal(a.n('TRANSICION'),0);
  const b=flujo(),v=b.verificar;b.verificar=()=>{v();b.estados[2]='DIFERENCIA_TIMBRADO';};await b.timbrar();assert.equal(b.n('TRANSICION'),0);assert.match(b.avisos.at(-1),/#3 PERSONA 3.*No se marcó timbrado/);
  const c=flujo(),w=c.verificar;c.verificar=()=>{w();c.cierre.snapshot_sha256='h2';c.cierre.total_neto=3500;};c.responde=()=>c.preguntas.length<2;await c.timbrar();assert.equal(c.preguntas.length,2);assert.match(c.preguntas[1],/neto \$3500\.00/);assert.equal(c.n('TRANSICION'),0,'No se marca con un importe que no se aceptó');}
 {// Al terminar el lote de recibos se ofrece volver al paso 3 y timbrar; sólo desde un cierre autorizado y sin fallidos.
  const pasosDados=[],lote=(mas={})=>({en_curso:false,detenido:'',excluidos:[],filas:{},totales:{total:3,procesados:3,CONFIRMADO:3,FALLIDO:0,...mas}});
  const box=pagina('',{...base,OBRAS:[base.OBRA],EMPRESAS:{},sb:{rpc:async()=>({data:{periodos:[]}})},...require('./soporte_semana_operativa.cjs')});box.$=id=>box.document.getElementById(id);box.modal=h=>{box.$('modals').innerHTML=h;};box.closeModal=()=>{box.$('modals').innerHTML='';};
  let dep,estado,cierre={id:'c',estado:'AUTORIZADO'};box.PLATINUM_CONCILIADOR_SEMANAL={estado:()=>({data:{detalle:{cierre}}}),cierre:async(id,p)=>pasosDados.push(['cierre',id,p])};box.PLATINUM_FLOWS={transicion:async(id,e)=>pasosDados.push(['transicion',id,e])};
  box.PLATINUM_RECIBOS_CONTEXTO={crear:d=>(dep=d,{ocupado:()=>false,cerrar(){},estado:()=>estado,resumen:()=>({listos:[],excluidos:{LECTURA:[],DISCREPANCIA:[],ERROR:[],DUPLICADO:[]}}),abrir:async(o,c)=>{estado={obra_id:o,contexto:{...c,desde:'2026-12-21',hasta:'2026-12-27'},archivos:[],cierres:[],escritura:true,lote:lote()};dep.cambio(estado,false);}})};box.PLATINUM_ARCHIVO_RECIBOS={leerArchivo(){},abrirPorCierre(){}};box.usar(modulo('84'));
  const abrir=async(opc,l)=>{await box.PLATINUM_ARCHIVO_LIBRE.abrir({semana:39,anio:2026,...opc});if(l){estado.lote=l;dep.cambio(estado,false);}return box.document.querySelector('[data-rl="timbrar"]');};
  const del={volver:'conciliador',cierre:'c'};assert.equal(await abrir({}),null,'Fuera del Conciliador no se ofrece');assert.equal(await abrir(del,lote({FALLIDO:1})),null,'Con fallidos no se ofrece');assert(box.document.querySelector('[data-rl-lote-estado]'),'El resultado del lote sí está a la vista');
  cierre={id:'c',estado:'TIMBRADO'};assert.equal(await abrir(del),null,'Ya timbrado no se ofrece');cierre={id:'c',estado:'AUTORIZADO'};const b=await abrir(del);assert(b);assert.match(b.textContent,/Volver al paso 3 y marcar timbrado/);
  await box.$('modals').firstElementChild.onclick({target:b});assert.deepEqual(copia(pasosDados),[['cierre','c',3],['transicion','c','TIMBRADO']]);}
 console.log('PASS semana del Conciliador: cambios contra la anterior, pagos que faltan, avisos plegados y timbrado con una pregunta.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
