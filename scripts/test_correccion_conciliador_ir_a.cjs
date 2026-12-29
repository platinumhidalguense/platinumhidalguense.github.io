/* Moverse con menos clics: «Ir a…» encuentra a una persona en cualquier centro del usuario y más palabras de la oficina, y cambiar
   de centro desde el Conciliador no regresa al padrón. Código real de 01, 03, 04 y 70; datos ficticios. */
'use strict';
const assert=require('node:assert/strict'),{parseHTML}=require('linkedom'),{pagina,partes,leer,modulo,espera}=require('./soporte_interfaz.cjs');
const nav=parseHTML(leer('frontend/index.template.html')).document.querySelector('.sb-nav').outerHTML,copia=x=>JSON.parse(JSON.stringify(x));
const w=(id,no,p,s,n,obra,estatus='ACTIVO')=>({id,no_trab:no,primer_apellido:p,segundo_apellido:s,nombres:n,obra_id:obra,estatus,curp:p.slice(0,4)+'900101HHGXXX0'+id.slice(1),rfc:'',nss:'',eliminado:false});
const GENTE=[w('p1',182,'ORTEGA','FICTICIO','ERNESTO','o2'),w('p2',152,'PEÑA','DEMO','JOSÉ LUIS','o3'),w('p3',90,'ORTEGA','EJEMPLO','VERONICA','o1','BAJA'),w('p4',91,'ORTEGA','OCULTO','SAUL','ajeno'),...Array.from({length:12},(_,i)=>w('q'+i,300+i,'REPETIDO','DEMO','ANA '+i,'o2'))];
/* La base ficticia aplica los mismos filtros que recibe: así se comprueba la consulta y no sólo que se llamó. */
function base(m){return{from:t=>{const f=[],q={select:()=>q,order:()=>q,eq(k,v){f.push(x=>x[k]===v);return q;},
 or(s){const cs=s.split(',').map(c=>{const [k,op,...v]=c.split('.'),val=v.join('.');assert(['imatch','ilike'].includes(op),op);const r=op==='imatch'?new RegExp(val,'i'):new RegExp('^'+val.replace(/\*/g,'.*')+'$','i');return x=>r.test(x[k]||'');});f.push(x=>cs.some(c=>c(x)));return q;},
 limit(n){m.consultas++;assert.equal(t,'trabajadores');const d=GENTE.filter(x=>f.every(p=>p(x))).slice(0,n);return new Promise(r=>setTimeout(()=>r(m.falla?{error:{message:m.falla===true?'corte':m.falla}}:{data:copia(d)}),m.demora||0));}};return q;}};}
function menu(){
 const m={consultas:0,centros:[],abiertas:[]},p=pagina('<div id="aviso-consulta" hidden></div><input id="q">'+nav,{OBRA:{id:'o1',nombre:'CENTRO UNO'},OBRAS:[{id:'o1',nombre:'CENTRO UNO'},{id:'o2',nombre:'CENTRO NORTE'},{id:'o3',nombre:'CENTRO SUR'}],EMPRESAS:{P:{corto:'P'}},USER:{id:'u'},NAV_STEP:'trabajadores',NAV_BUSY:false,VIEW:'trab',
  empresaDeObra:()=>'P',puedeEditarTrabajador:()=>m.edita!==false,esAdmin:()=>true,resetWorkerFilters(){},setView(){},toast(){},esc:s=>String(s),textoEstado:s=>s,textoError:e=>e.message==='JWT expired'?'Tu sesión terminó. Vuelve a iniciar sesión.':'No hay conexión con el servidor.',fullName:x=>[x.primer_apellido,x.segundo_apellido,x.nombres].join(' '),openReunionesEntrega(){m.abiertas.push('reuniones');},sbGo:f=>f()});
 p.$=id=>p.document.getElementById(id);p.sb=base(m);p.selectObra=(...a)=>m.centros.push(a);p.personaIr=(...a)=>m.abiertas.push(a);p.closeModal=()=>{p.$('modals').innerHTML='';};p.modal=h=>{p.$('modals').innerHTML='<div class="overlay"><div class="modal">'+h+'</div></div>';};
 p.usar(partes('04',['padronTextoBusqueda'])+partes('03',['navActualizarPermisos','navPuedeCambiar','navBoton','NAV_SINONIMOS','navOpciones','navFiltrar','NAV_PERSONAS','navPersonas','abrirIrA','navBuscarPersona'])+partes('01',['navPestanaAbierta']));
 for(const b of p.document.querySelectorAll('.sb-nav .hide'))b.classList.remove('hide');p.navActualizarPermisos();
 m.p=p;m.ops=()=>[...p.document.querySelectorAll('#ir-lista [role=option]')].map(b=>b.querySelector('b').textContent+' | '+b.querySelector('small').textContent);m.gente=()=>m.ops().filter(x=>/Abrir ficha/.test(x));m.nota=()=>p.$('ir-nota').textContent;
 m.busca=async t=>{p.$('ir-q').value=t;p.$('ir-q').oninput();await espera(290);return m.gente();};m.tecla=k=>p.$('ir-q').onkeydown({key:k,preventDefault(){}});return m;
}
(async()=>{
 {// Por nombre en cualquier orden, sin acentos, número con o sin #, y CURP; sólo de centros que la cuenta conoce.
  const m=menu();m.p.abrirIrA();const uno=['ORTEGA FICTICIO ERNESTO | Abrir ficha · #182 · CENTRO NORTE · ACTIVO'];
  for(const t of ['ortega ernesto','ERNESTO ORTEGA','182','#182','orte900101hhgxxx01'])assert.deepEqual(await m.busca(t),uno,t);
  assert.deepEqual(await m.busca('pena jose luis'),['PEÑA DEMO JOSÉ LUIS | Abrir ficha · #152 · CENTRO SUR · ACTIVO']);
  assert.deepEqual((await m.busca('ortega')).map(x=>x.split(' | ')[0]),['ORTEGA FICTICIO ERNESTO','ORTEGA EJEMPLO VERONICA'],'Primero los activos; la de un centro que no se ve no se ofrece');assert.equal(m.nota(),'2 personas en tus centros.');
  assert.equal((await m.busca('repetido')).length,8);assert.match(m.nota(),/Hay más de 8 personas/);await m.busca('zzzz');assert.match(m.nota(),/Ninguna persona de tus centros/);
  const n=m.consultas;await m.busca('ab');assert.equal(m.consultas,n,'Con dos letras no se consulta');assert.equal(m.nota(),'');await m.busca('a),b(*%');}
 {// Enter abre la ficha en su centro; lo que llega tarde no cambia la opción marcada; una falla se dice y el menú sigue sirviendo.
  const m=menu();m.p.abrirIrA();await m.busca('ortega ernesto');m.tecla('ArrowDown');m.tecla('Enter');assert.deepEqual(copia(m.abiertas),[['abrir','p1','o2']]);assert.equal(m.p.document.querySelector('.overlay'),null);
  m.p.abrirIrA();m.demora=120;m.p.$('ir-q').value='ortega';m.p.$('ir-q').oninput();await espera(270);m.demora=0;await m.busca('repetido');await espera(80);assert(m.gente().every(x=>/REPETIDO/.test(x)),'La respuesta atrasada no se pinta');
  m.falla=true;await m.busca('cheque');assert.match(m.nota(),/No se pudo buscar en los demás centros\. No hay conexión/);assert(m.ops().some(x=>/Gestión de Cheques/.test(x)));
  m.falla='JWT expired';await m.busca('cheques');assert.match(m.nota(),/Tu sesión terminó/,'Con la sesión vencida no se culpa a la conexión');
  // Las personas que llegan mientras se pulsa otra opción no la vuelven a dibujar: el clic no se pierde.
  m.falla=false;m.p.$('ir-q').value='182';m.p.$('ir-q').oninput();const boton=m.p.$('ir-op-0');await espera(290);assert.equal(m.gente().length,1);assert.equal(m.p.$('ir-op-0'),boton);assert.equal(m.p.$('ir-op-0').getAttribute('aria-selected'),'true');assert.equal(m.ops().length,2);
  m.p.closeModal();m.p.abrirIrA(' ortega ernesto ');await espera(290);assert.equal(m.gente().length,1,'Desde el padrón llega con lo que ya se había escrito');}
 {// Palabras que se dicen en la oficina.
  const m=menu(),primero=t=>m.p.navFiltrar(m.p.navOpciones(),t)[0]?.texto;
  for(const [t,e] of [['horas extra','Capturar incidencia'],['festivo','Capturar incidencia'],['descanso laborado','Capturar incidencia'],['bono','Capturar incidencia'],['diferencial','Proyección de nómina'],['timbrar','Conciliador General'],['fotografía','Conciliador General'],['otra semana','Conciliador General'],['reunion','Reuniones de entrega de cheques'],['cheques','Gestión de Cheques'],['finiquito','Papeles de prestaciones y finiquitos']])assert.equal(primero(t),e,t);
  m.p.navOpciones().find(x=>x.texto==='Reuniones de entrega de cheques').ir();assert.deepEqual(m.abiertas,['reuniones']);m.edita=false;m.p.navActualizarPermisos();assert(!m.p.navOpciones().some(x=>/^Reuniones/.test(x.texto)),'Consulta no recibe lo que no puede usar');}
 {// Cambiar de centro con «Ir a…» dice en qué pestaña estaba.
  const m=menu();const norte=()=>m.p.navFiltrar(m.p.navOpciones(),'centro norte')[0].ir();norte();m.p.VIEW='conciliador';m.p.PLATINUM_CONCILIADOR_SEMANAL={pestana:()=>'cheques'};norte();assert.deepEqual(copia(m.centros),[['o2',''],['o2','cheques']]);}
 {// Con las pestañas de centros: del Conciliador se sigue en el Conciliador, del padrón en el padrón.
  const dado=[];let pestana='flujo';const p=pagina('<div id="scr-app"></div><div id="nav-loading"></div>',{NAV_BUSY:false,NAV_STEP:'trabajadores',VIEW:'conciliador',EMPRESA_ACTIVA:'P',OBRA:{id:'o1'},OBRAS:[{id:'o1'},{id:'o2'}],empresaDeObra:()=>'P',renderObraBar(){},loadPadronRapido:async()=>true,resetWorkerFilters(){},activarPadronProgramado:async()=>{},toast:t=>assert.fail(t),setView:v=>{p.VIEW=v;dado.push(v);}});
  p.$=id=>p.document.getElementById(id);p.PLATINUM_CONCILIADOR_SEMANAL={pestana:()=>pestana,salir(){pestana='flujo';},flujo(){dado.push('flujo');},cheques(){dado.push('cheques');}};
  p.usar('var NAV_DESTINO="";',partes('01',['navPestanaAbierta','showNavStep','selectObra']));
  const cambia=async o=>{p.showNavStep('obra');p.NAV_STEP='obra';p.showNavStep('empresa');p.showNavStep('obra');const d=p.NAV_DESTINO;await p.selectObra(o,d);p.NAV_STEP='trabajadores';};
  await cambia('o2');pestana='cheques';p.VIEW='conciliador';await cambia('o1');p.VIEW='trab';await cambia('o2');assert.deepEqual(dado,['flujo','cheques','trab']);
  assert.match(modulo('01'),/onclick="selectObra\('\$\{o\.id\}',NAV_DESTINO\)"/);}
 {// El padrón vacío ofrece buscar en los demás centros con lo que ya se escribió.
  assert.match(modulo('70'),/Sin coincidencias con los filtros del padrón[^\n]*abrirIrA\(\$\(\\'q\\'\)\.value\)[^\n]*Buscar en todos mis centros/);}
 console.log('PASS moverse en la plataforma: personas de todos los centros, palabras de la oficina y cambio de centro sin salir del Conciliador.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
