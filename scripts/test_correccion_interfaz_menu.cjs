// «Ir a…»: encuentra cualquier opción visible del menú por nombre u otra palabra; cada cuenta ve sólo lo que puede usar.
'use strict';
const assert=require('node:assert/strict'),{parseHTML}=require('linkedom'),{pagina,partes,leer,modulo}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const html=leer('frontend/index.template.html'),nav=parseHTML(html).document.querySelector('.sb-nav').outerHTML;
let editar=true,admin=true;const elegido=[];
const p=pagina('<div id="aviso-consulta" hidden></div><input id="q">'+nav,{OBRA:{id:'o1',nombre:'CENTRO UNO'},OBRAS:[{id:'o1',nombre:'CENTRO UNO'},{id:'o2',nombre:'CENTRO NORTE'},{id:'o3',nombre:'CENTRO CERRADO',activa:false}],EMPRESAS:{PLATINUM:{corto:'PLATINUM'}},
 USER:{id:'u'},NAV_STEP:'trabajadores',NAV_BUSY:false,VIEW:'trab',empresaDeObra:()=>'PLATINUM',puedeEditarTrabajador:()=>editar,esAdmin:()=>admin,resetWorkerFilters(){},setView(){},toast(){},esc:s=>String(s),$:null});
p.$=id=>p.document.getElementById(id);p.selectObra=id=>elegido.push('centro '+id);p.closeModal=()=>{p.$('modals').innerHTML='';};p.modal=h=>{p.$('modals').innerHTML='<div class="overlay"><div class="modal">'+h+'</div></div>';};
p.usar(partes('04',['padronTextoBusqueda'])+partes('03',['navActualizarPermisos','navPuedeCambiar','navBoton','NAV_SINONIMOS','navOpciones','navFiltrar','NAV_PERSONAS','navPersonas','abrirIrA','navBuscarPersona'])+partes('01',['navPestanaAbierta']));
const etiquetas=[...p.document.querySelectorAll('.sb-nav [data-nav-label]')].map(b=>b.dataset.navLabel);
for(const k of Object.keys(p.NAV_SINONIMOS))ok(etiquetas.includes(k),'los sinónimos corresponden a una opción del menú: '+k);
for(const b of p.document.querySelectorAll('.sb-nav .hide'))b.classList.remove('hide');
const primero=q=>p.navFiltrar(p.navOpciones(),q)[0]?.texto,todos=q=>p.navFiltrar(p.navOpciones(),q).map(x=>x.texto);
p.navActualizarPermisos();
eq(primero('gestion de cheques'),'Gestión de Cheques','por nombre, sin acentos');
ok(todos('finiquito').includes('Papeles de prestaciones y finiquitos'));ok(todos('falta').includes('Capturar incidencia'));ok(todos('sueldo').includes('Control de cambios de salario'));ok(todos('clabe').includes('Cargar respuesta del banco'));
eq(todos('norte'),['CENTRO NORTE'],'también cambia de centro');eq(todos('cerrado'),[],'no ofrece centros cerrados');
eq(todos('').length,etiquetas.length,'sin texto muestra el menú completo');
p.abrirIrA();const q=p.$('ir-q');q.value='centro norte';q.oninput();eq(p.$('ir-op-0').getAttribute('aria-selected'),'true');
const tecla=k=>q.onkeydown({key:k,preventDefault(){}});tecla('ArrowDown');eq(p.$('ir-op-1').getAttribute('aria-selected'),'true','flechas');tecla('ArrowDown');tecla('Enter');eq(elegido,['centro o2'],'Enter abre lo elegido');
p.abrirIrA();p.$('ir-q').value='perez juan';p.$('ir-q').oninput();p.$('ir-q').onkeydown({key:'Enter',preventDefault(){}});eq(p.$('q').value,'perez juan','lo que no es del menú se busca en la lista de trabajadores');
// Cada cuenta
editar=false;admin=false;p.navActualizarPermisos();
eq(p.$('aviso-consulta').hidden,false,'la cuenta de consulta lo ve escrito');
for(const l of ['Nueva alta','Usuarios y permisos','Nueva obra / centro','Importar acuses IMSS'])ok(!p.navOpciones().some(x=>x.texto===l),'consulta no recibe: '+l);
for(const l of ['Valores fiscales','Contratos PLATINUM','Dashboard ejecutivo','Gestión de Cheques'])ok(p.navOpciones().some(x=>x.texto===l),'lo que puede leer sigue visible: '+l);
editar=true;p.navActualizarPermisos();ok(p.$('aviso-consulta').hidden);ok(p.navOpciones().some(x=>x.texto==='Nueva alta'));ok(!p.navOpciones().some(x=>x.texto==='Usuarios y permisos'));
assert.match(html,/\.sb-nav \.sb-item\[hidden\][^{]*\{display:none!important\}/,'lo oculto por permiso de verdad se oculta');n++;
assert.match(modulo('03'),/navCajonInerte[\s\S]*?\n  navActualizarPermisos\(\);/,'también con el menú cerrado (teléfono)');n++;
console.log('PASS menú y buscador: '+n+' comprobaciones.');process.exit(0);
