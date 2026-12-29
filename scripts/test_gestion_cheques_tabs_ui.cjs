// Gestión de Cheques con lista paginada en el servidor (doble de control_cheques_listar con la forma del contrato).
const fs=require('fs'),assert=require('node:assert/strict'),vm=require('vm'),{parseHTML}=require('linkedom');
const {window,document}=parseHTML('<html><body><section id="cs-gestion"><div id="gestion"></div></section><div id="modal"></div></body></html>');
let foco,ancho=1320,alto=625;Object.defineProperty(document,'activeElement',{get:()=>foco});window.HTMLElement.prototype.focus=function(){foco=this;};Object.defineProperties(window,{innerWidth:{get:()=>ancho},innerHeight:{get:()=>alto}});
window.HTMLElement.prototype.getBoundingClientRect=function(){if(this.id==='gq-lista')return {left:0,top:200,right:ancho,bottom:alto-10};if(this.id==='gq-menu')return {width:236,height:105};return {left:ancho-45,top:alto-52,right:ancho-12,bottom:alto-16};};
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._v=v;}});
const $=id=>document.getElementById(id),calls=[],messages=[];let allowed=true,hold=null,fail=false,listHold=null;
const todos={capturar:true,expedir:false,eliminar:false,cancelar:true,reponer:true},motivos={expedir:'Sólo se expide un cheque PENDIENTE.',eliminar:'Tiene número o consecutivo: cancélalo.'};
const rows=[{id:'a',no_trab:2,num_cheque:'10',consecutivo:'00010',importe:100.01,estatus:'EXPEDIDO',contratista:'MG',semana:'S26'},{id:'b',no_trab:1,num_cheque:'2',consecutivo:'00002',importe:20,estatus:'PENDIENTE',contratista:'OTRO',semana:'S30'},{id:'c',no_trab:3,num_cheque:'3',consecutivo:'00003',importe:30,estatus:'CANCELADO',contratista:'MG',semana:'S31'}].map((q,i)=>({...q,obra_id:'o',trabajador_id:'w'+i,nombre:'PERSONA '+i,periodo:'FICTICIO',tipo_pago:'FINIQUITO',updated_at:'2026-11-01T00:00:00Z'}));
let servidor=structuredClone(rows);
const puede=q=>q.estatus==='PENDIENTE'?{puede:{capturar:true,expedir:true,eliminar:false,cancelar:true,reponer:false},motivo_bloqueo:{eliminar:motivos.eliminar,reponer:'Sólo se repone un cheque expedido o entregado.'}}:q.estatus==='CANCELADO'?{puede:{capturar:false,expedir:false,eliminar:false,cancelar:false,reponer:false},motivo_bloqueo:{capturar:'Cheque CANCELADO: sus folios no se modifican.',expedir:'Cancelado.',eliminar:'Cancelado.',cancelar:'Ya cancelado.',reponer:'Ya cancelado.'}}:{puede:{...todos},motivo_bloqueo:motivos};
const fila=q=>({id:q.id,version:q.updated_at,obra_id:q.obra_id,obra:'CENTRO FICTICIO',contratista:q.contratista,trabajador_id:q.trabajador_id,no_trab:q.no_trab,nombre:q.nombre,semana:Number(String(q.semana).replace(/\D/g,'')),periodo:{desde:'2026-06-22',hasta:'2026-06-28'},
 concepto:q.tipo_pago==='FINIQUITO'?'FINIQUITO':'NOMINA',importe:q.importe,estatus:q.estatus,num_cheque:q.num_cheque,consecutivo:q.consecutivo,obligacion:{id:'ob-'+q.id,tipo:'FINIQUITO',importe:q.importe,saldo:0,estado:'PAGADA'},origen:'BAJA_FINIQUITO',respaldo:{pagos_exitosos:0,aplicado:true},reposicion:{},...puede(q)});
const sinAcentos=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase();
function listar(d){
 let rs=servidor.filter(q=>d.obra_ids.includes(q.obra_id)&&(!d.estatus||d.estatus.includes(q.estatus))&&(!d.contratista||q.contratista===d.contratista)&&(!d.semana||Number(String(q.semana).replace(/\D/g,''))===d.semana)&&(!d.q||sinAcentos([q.no_trab,q.nombre,q.num_cheque,q.consecutivo].join(' ')).includes(sinAcentos(d.q))));
 const por=Math.min(200,d.por_pagina);return {filas:rs.slice(d.pagina*por,(d.pagina+1)*por).map(fila),total:rs.length,conteos:{PENDIENTE:{n:rs.filter(q=>q.estatus==='PENDIENTE').length,importe:0}},pagina:d.pagina,por_pagina:por};
}
const rpc=async(name,p)=>{calls.push({name,p:JSON.parse(JSON.stringify(p))});
 if(name==='control_cheques_listar'){if(listHold)await listHold;return {data:listar(p.p_datos)};}
 if(name==='control_cheque_operar'&&p.p_accion==='CAPTURAR_FOLIOS'){if(fail)return{error:{message:'El cheque cambió; actualiza'}};const d=p.p_datos,q=servidor.find(x=>x.id===d.cheque_id);Object.assign(q,{num_cheque:d.num_cheque,consecutivo:d.consecutivo,updated_at:'2026-11-06T00:00:00Z'});return{data:{estado:'OK',cheque:structuredClone(q)}};}
 throw Error('RPC no prevista '+name);};
const box={window,document,$,setTimeout,clearTimeout,OBRA:{id:'o'},USER:{id:'u'},VIEW:'conciliador',CHEQUES:structuredClone(rows),WORKERS:[],esc:x=>String(x??'').replaceAll('"','&quot;'),money:n=>Number(n).toFixed(2),normSem:v=>String(v||'').replace(/\D/g,''),fullName:w=>w.nombre,puedeEditarTrabajador:()=>allowed,esAdmin:()=>false,obrasEmpresa:()=>[{id:'o',nombre:'CENTRO FICTICIO'}],markWrite:()=>{},renderChqStats:()=>{},modal:h=>$('modal').innerHTML=h,closeModal:()=>$('modal').innerHTML='',toast:(s,t)=>messages.push({s,t}),openChequeForm:()=>{},openControlFolios:()=>{},openReunionesEntrega:()=>{},openChequerasFisicas:()=>{},exportCheques:r=>calls.push({export:r.map(x=>x.id)}),PLATINUM_RECIBOS_VERIFICACION:{abrir:s=>calls.push({regex:s})},chqResolverNeto:async q=>{if(hold)return await hold;return q.id==='a'?{neto:100,cfdi_prioritario:true,origen:'PDF TIMBRADO'}:q.id==='b'?{neto:20,origen:'NOI'}:{neto:30,cfdi_prioritario:true,origen:'XML'};},sb:{rpc}};
vm.createContext(Object.assign(box,require('./soporte_semana_operativa.cjs')));vm.runInContext(fs.readFileSync('frontend/modulos/121-guardado-confirmado.js','utf8'),box);vm.runInContext(fs.readFileSync('frontend/modulos/89-cheques-preregistro.js','utf8'),box);box.crypto={randomUUID:()=> 'op-unica'};{const s=fs.readFileSync('frontend/modulos/19-cheques.js','utf8'),i=s.indexOf('async function chqTrasError(');vm.runInContext(s.slice(i,s.indexOf('\n}',i)+2),box);}vm.runInContext(fs.readFileSync('frontend/modulos/63-gestion-cheques.js','utf8'),box);const api=window.PLATINUM_GESTION_CHEQUES;
const settle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));},click=async s=>{assert(document.querySelector(s),s);document.querySelector(s).click();await settle();},filter=async(k,v)=>{const e=$('gq-'+k);e.value=v;(k==='q'?e.onchange:e.onchange)();await settle();};
const gq=(a,id)=>document.querySelector(`[data-gq="${a}"]${id?`[data-id="${id}"]`:''}`),gm=(a,id)=>$('gq-menu')?.querySelector(`[data-gq="${a}"][data-id="${id}"]`);
// Comparar nodos sin que assert los serialice (los nodos de linkedom son circulares y enormes).
const mismo=(a,b,m='Mismo nodo')=>assert.ok(a===b,m);
const tecla=(host,target,key)=>host.onkeydown({target,key,preventDefault(){},stopPropagation(){}});
const listados=()=>calls.filter(c=>c.name==='control_cheques_listar').map(c=>c.p.p_datos);
box.iaDisponible=()=>true;box.iaAbrir=()=>calls.push('asistente');box.openChequeForm=id=>calls.push({captura:id});box.openControlFolios=()=>calls.push('folios');box.openReunionesEntrega=()=>calls.push('reuniones');box.openChequerasFisicas=()=>calls.push('chequeras');
box.OBRA={id:'o',nombre:'CENTRO FICTICIO',registro_patronal:'RP FICTICIO',registro_siroc:'SIROC FICTICIO',ubicacion:'UBICACIÓN FICTICIA'};
window.PLATINUM_CHEQUES_PRERREGISTRO=Object.freeze({...window.PLATINUM_CHEQUES_PRERREGISTRO,crear:o=>calls.push({nuevo:o}),pendientes:o=>calls.push({pendientes:o})});
(async()=>{await api.montar('gestion');await settle();assert.equal($('gq-tbody').children.length,3,'Todas las semanas del centro');assert.deepEqual(listados()[0].obra_ids,['o']);
 assert.equal($('gq-tbody').firstElementChild.dataset.cheque,'a','Orden estable del servidor');
 await filter('contratista','MG');assert.equal($('gq-tbody').children.length,2);assert.equal(listados().at(-1).contratista,'MG');await filter('estatus','CANCELADO');assert.equal($('gq-tbody').children.length,1);assert.deepEqual(listados().at(-1).estatus,['CANCELADO']);
 await filter('estatus','');await filter('contratista','');await filter('semana','26');assert.equal($('gq-tbody').children.length,1);assert.equal(listados().at(-1).semana,26);await filter('semana','');
 await api.verificar(api.filas());assert.equal(document.querySelector('[data-cheque="a"] [data-recibo]').textContent,'Diferencia');assert.equal(document.querySelector('[data-cheque="b"] [data-recibo]').textContent,'Revisar');assert.equal(document.querySelector('[data-cheque="c"] [data-recibo]').textContent,'Cuadra');await click('[data-gq="detalle"][data-id="a"]');assert.match($('modal').textContent,/Diferencia: recibo \$100.00/);assert.match($('modal').textContent,/Historial/);box.closeModal();assert.deepEqual(box.CHEQUES,rows,'Verificar no altera importes ni folios');
 // Capturar folios: CAPTURAR_FOLIOS con versión; el estatus no cambia; no se ofrece donde el servidor lo bloquea.
 await click('[data-gq="fila-menu"][data-id="c"]');assert.equal(gq('editar','c').disabled,true);assert.match(gq('editar','c').textContent,/CANCELADO: sus folios/);api.ocultar();
 await click('[data-gq="fila-menu"][data-id="a"]');await click('[data-gq="editar"][data-id="a"]');assert.equal($('gf-numero').value,'10');$('gf-numero').value='11';$('gf-consecutivo').value='00011';await $('gf-guardar').onclick();await settle();
 const op=calls.find(c=>c.name==='control_cheque_operar');assert.equal(op.p.p_accion,'CAPTURAR_FOLIOS');assert.deepEqual(Object.keys(op.p.p_datos).sort(),['cheque_id','consecutivo','num_cheque','operacion_id','version']);assert.equal(op.p.p_datos.version,'2026-11-01T00:00:00Z');
 assert.equal(box.CHEQUES[0].importe,100.01);assert.equal(box.CHEQUES[0].estatus,'EXPEDIDO');assert.equal(box.CHEQUES[0].num_cheque,'11');
 fail=true;api.editar('a');$('gf-numero').value='12';await $('gf-guardar').onclick();assert($('gf-error').textContent.includes('cambió'));assert.equal($('gf-numero').value,'12');assert.equal(box.CHEQUES[0].num_cheque,'11');fail=false;box.closeModal();
 window.PLATINUM_ARCHIVO_RECIBOS={cotejar:async q=>({semana:30,id:q.id}),abrirCheque:(q,d,volver,anidado)=>calls.push({revisar:q.id,semana:d.semana,anidado})};
 await filter('semana','30');await click('[data-gq="fila-menu"][data-id="b"]');await click('[data-gq="fuentes"][data-id="b"]');assert.equal(calls.at(-1).revisar,'b');assert.equal(calls.at(-1).semana,30);await click('[data-gq="herramientas"]');await click('[data-gq="tradicional"]');assert.equal(calls.at(-1).regex,30);await click('[data-gq="herramientas"]');await click('[data-gq="exportar"]');assert.deepEqual(Array.from(calls.at(-1).export),['b']);
 await api.montar('gestion',{importar:()=>calls.push('importar'),actualizar:()=>calls.push('actualizar'),preparacion:()=>calls.push('preparacion')});await settle();
 assert(!gq('asistente').closest('table'));await click('[data-gq="asistente"]');assert.equal(calls.at(-1),'asistente');
 await click('[data-gq="nuevo"]');assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))),{nuevo:{obra_id:'o',semana:30}},'Nuevo cheque abre el asistente controlado');
 await click('[data-gq="pendientes"]');assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))),{pendientes:{semana:30}},'Acceso a pendientes y prerregistro');
 await click('[data-cheque="b"] [data-gq="captura"]');assert.deepEqual(calls.at(-1),{captura:'b'});
 assert.ok(!gq('uno','b'),'El acceso principal abre captura');
 await click('[data-gq="fuentes-lista"]');await settle();
 const panel=$('gq-fuentes-lista');assert(panel);
 assert.deepEqual([...panel.querySelectorAll('[data-revision-id]')].map(b=>b.dataset.revisionId),['b'],'La revisión global toma los filtros de la lista');
 await click('[data-revision="verificar"]');assert.match(panel.textContent,/Revisar 1/);assert.match(panel.textContent,/NOI/);
 await click('[data-revision-id="b"]');assert.equal(calls.at(-1).revisar,'b');assert.equal(calls.at(-1).anidado,true);box.closeModal();
 for(const a of ['folios','reuniones','chequeras','importar','actualizar','preparacion']){
  await click('[data-gq="herramientas"]');await click(`[data-gq="${a}"]`);assert.equal(calls.at(-1),a);
 }
 await click('[data-gq="herramientas"]');await click('[data-gq="centro"]');
 assert.match($('modal').textContent,/RP FICTICIO.*SIROC FICTICIO.*UBICACIÓN FICTICIA/);box.closeModal();
 // Menú de fila: portal, teclado y motivos; sólo acciones habilitadas reciben foco.
 for([ancho,alto] of [[1320,625],[1366,768],[1056,500],[390,844]]){
  const b=gq('fila-menu','b');b.focus();tecla($('gestion'),b,'ArrowDown');
  const p=$('gq-menu');mismo(p.parentNode,document.body,'Fuera del contenedor con scroll');
  const x=parseInt(p.style.left,10),y=parseInt(p.style.top,10);
  assert(x>=8&&x+236<=ancho-8&&y>=8&&y+105<alto-52,'El menú de la última fila cabe y abre hacia arriba');
  mismo(document.activeElement,gm('detalle','b'),'Foco en la primera acción');
  tecla(p,document.activeElement,'ArrowDown');mismo(document.activeElement,gm('editar','b'),'Flecha abajo');
  tecla(p,document.activeElement,'End');mismo(document.activeElement,gm('uno','b'),'Fin');
  tecla(p,document.activeElement,'Home');mismo(document.activeElement,gm('detalle','b'),'Foco en la primera acción');
  assert.equal(gm('eliminar','b').disabled,true);assert.match(gm('eliminar','b').textContent,/cancélalo/);assert.equal(gm('expedir','b').disabled,false);
  tecla(p,document.activeElement,'Escape');mismo(document.activeElement,b,'Escape devuelve el foco');assert.equal(b.getAttribute('aria-expanded'),'false');
 }
 let resultado;
 hold=new Promise(r=>resultado=r);
 const verificacion=api.verificar([api.filas()[0]]),lista=$('gq-lista'),filaB=document.querySelector('[data-cheque="b"]');
 assert.equal(gq('verificar').getAttribute('aria-disabled'),'true');assert.equal(gq('fuentes-lista').getAttribute('aria-disabled'),'true');
 assert.equal(gq('captura','b').disabled,false);
 lista.scrollTop=173;lista.scrollLeft=48;await click('[data-gq="fila-menu"][data-id="b"]');
 const abierto=$('gq-menu'),seleccion=document.activeElement;
 resultado({neto:20,cfdi_prioritario:true,origen:'XML'});await verificacion;hold=null;
 mismo($('gq-menu'),abierto,'Menú abierto conservado');mismo(document.activeElement,seleccion,'Foco conservado');assert.equal(seleccion.dataset.id,'b');
 mismo(document.querySelector('[data-cheque="b"]'),filaB,'Fila conservada');assert.equal(filaB.querySelector('[data-recibo]').textContent,'Cuadra');
 assert.equal(lista.scrollTop,173);assert.equal(lista.scrollLeft,48);
 await api.refrescar();await settle();assert.ok(!$('gq-menu'),'Menú cerrado al repintar');mismo(document.activeElement,gq('fila-menu','b'),'Foco restaurado al botón de la fila');assert.equal(lista.scrollTop,173);
 // Respuestas tardías de una consulta anterior no pisan la vigente.
 let soltar;listHold=new Promise(r=>soltar=r);const p1=filter('q','PERSONA 0');const e=$('gq-q');e.value='PERSONA 1';e.onchange();listHold=null;soltar();await p1;await settle();
 assert.deepEqual([...$('gq-tbody').querySelectorAll('[data-cheque]')].map(x=>x.dataset.cheque),['b'],'Sólo pinta la consulta vigente');await filter('q','');
 // Consulta sin permisos.
 allowed=false;await api.montar('gestion');await settle();assert.ok(!document.querySelector('[data-gq="fila-menu"]'));assert.ok(!gq('captura','b'));assert(gq('verificar').hidden);assert(gq('fuentes-lista').hidden);assert(gq('nuevo').hidden);await assert.rejects(api.guardarFolios('a','12','12'),/consulta/);allowed=true;
 await filter('semana','');box.DOCSX=[{id:'doc',trabajador_id:'w2',semana:'S31',hash:'cambio'}];await api.refrescar();await settle();assert.equal(document.querySelector('[data-cheque="c"] [data-recibo]').textContent,'Sin verificar','Cambiar la fuente fiscal invalida el marcador anterior');
 let release;hold=new Promise(r=>release=r);let late=api.verificar([api.filas()[0]]);await click('[data-gq="detener"]');release({neto:100.01,cfdi_prioritario:true});await late;assert($('gq-progreso').textContent.includes('detenida'));hold=new Promise(r=>release=r);late=api.verificar([api.filas()[0]]);api.salir();box.OBRA={id:'otra'};box.CHEQUES=[];servidor=[];await api.montar('gestion');await settle();release({neto:100.01,cfdi_prioritario:true});await late;assert(!$('gestion').textContent.includes('PERSONA 0'));assert.equal(messages.filter(x=>x.t==='err').length,0);
 // 0, 1, 2 y 145 registros paginados en el servidor (página de 100).
 assert.match($('gq-tbody').textContent,/No hay cheques/);
 servidor=Array.from({length:145},(_,i)=>({...rows[0],id:'lista'+String(i).padStart(3,'0'),no_trab:i+1,obra_id:'otra',consecutivo:String(i+1),num_cheque:i===0?null:String(101+i),nombre:i<2?'NOMBRE MUY LARGO CON APELLIDOS ADICIONALES Y VARIAS PALABRAS '+(i+1):'PERSONA DE PRUEBA '+(i+1)}));
 await api.refrescar();await settle();assert.equal($('gq-tbody').children.length,100);assert.match($('gq-resultados').textContent,/^145 resultados · página 1 de 2/);
 for(const [criterio,total] of [['NO EXISTE',0],['MUY LARGO',2],['PALABRAS 1',1]]){
  await filter('q',criterio);assert.equal($('gq-tbody').querySelectorAll('[data-cheque]').length,total);
  assert($('gq-pagina').hidden);assert.match($('gq-resultados').textContent,new RegExp('^'+total+(total===1?' resultado':' resultados')));
 }
 assert.match($('gq-tbody').textContent,/Sin número de cheque/);
 await filter('q','');$('gq-lista').scrollTop=200;await click('#gq-pagina [data-paso="1"]');
 assert.equal($('gq-tbody').firstElementChild.dataset.cheque,'lista100');assert.equal($('gq-lista').scrollTop,0);assert.equal(listados().at(-1).pagina,1);assert.equal($('gq-tbody').children.length,45);
 await click('[data-gq="fuentes-lista"]');await settle();
 const global=$('gq-fuentes-lista');assert.match(global.textContent,/145 cheque/,'La revisión global recorre todas las páginas del servidor');
 box.closeModal();
 const master=fs.readFileSync('frontend/modulos/62-conciliador-semanal-interfaz.js','utf8');assert(master.includes('role="tablist"'));assert(master.includes('Flujo de Conciliación'));assert(master.includes('Gestión de Cheques'));assert(master.includes("PLATINUM_GESTION_CHEQUES?.salir()"));
 const css=fs.readFileSync('assets/platinum-cinta.css','utf8');
 assert.match(css,/\.gq-tabla\{[^}]*height:auto/);
 assert.match(css,/\.gq-tabla th\{[^}]*position:sticky/);
 assert.match(css,/\.gq-accion-fija\{[^}]*inset-inline-end:0/);
 assert.match(css,/\.gq-lista\{[^}]*min-width:0[^}]*overflow:auto/);
 // Sin espacio muerto sobre la lista (15/12/2026): resumen en línea con el id que pinta la gestión, filtros compactos y
 // encabezado (título · centro · pestañas) en una sola fila de escritorio.
 assert.ok(fs.readFileSync('frontend/modulos/63-gestion-cheques.js','utf8').includes('id="gq-stats"'),'La gestión pinta #gq-stats');
 assert.match(css,/#cs-gestion #gq-stats\{[^}]*display:flex[^}]*margin:0 0 0 auto/,'Resumen en línea junto a las acciones');
 assert.match(css,/#cs-gestion \.stat\{[^}]*box-shadow:none/);
 assert.match(css,/#cs-gestion \.gq-filtros\{display:flex;flex-wrap:wrap;align-items:flex-end/,'Filtros que se acomodan en pocas filas');
 assert.match(css,/#cs-gestion \.gq-filtros>label:has\(input\[type="checkbox"\]\)\{display:flex[^}]*height:30px/,'Casillas en línea, no cuadros de 30 px apilados');
 assert.match(css,/#cs-gestion \.gq-filtros input\[type="checkbox"\]\{width:16px;height:16px/);
 assert.match(css,/@media\(min-width:761px\)\{\s*\.gestion-cheques-activa #view-conciliador #conciliador-root\{\s*display:grid/,'Encabezado en una fila de escritorio');
 assert.match(css,/#conciliador-root>:is\(#cs-flujo,#cs-gestion\)\{grid-column:1\/-1;grid-row:2;align-self:stretch/,'La sección ocupa la altura restante');
 assert.doesNotMatch(css,/#chq-stats/,'Sin selector obsoleto del resumen');
 assert.match(css,/\.gq-acciones-fila\{[^}]*flex-wrap:nowrap/);
 assert.match(css,/\.gq-acciones-fila \.btn\{min-height:28px/);
 assert.match(css,/\.gq-tabla td\{[^}]*padding:4px 7px[^}]*border-bottom:1px/);
 assert.match(css,/@media\(max-width:760px\)\{[\s\S]*\.gq-acciones-fila \.btn\{width:44px;min-height:44px/);
 assert.match(css,/\.gq-fiscal-tag\[data-fiscal="DIFERENCIA"\]\{background:var\(--red-bg\);color:var\(--txt\)/);
 console.log('PASS Gestión de Cheques: 0, 1, 2 y 145 registros paginados en el servidor, búsqueda, filtros, consulta vigente, exportación, herramientas, acciones con motivo, menú portal/teclado en cuatro tamaños simulados, foco y scroll, permisos, folios con versión y cambio de centro. Reglas CSS inspeccionadas, sin navegador.');
})().catch(e=>{console.error(e.stack,messages);process.exitCode=1;});
