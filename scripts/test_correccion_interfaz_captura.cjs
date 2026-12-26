// Lo capturado en una ventana no se pierde por un clic afuera, Escape, × o recargar; sin cambios no se pregunta.
'use strict';
const assert=require('node:assert/strict'),{pagina,modulo,espera}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
(async()=>{
 const p=pagina('<div id="scr-app"></div>',{OBRA:{id:'o1'},NAV_STEP:'trabajadores',NAV_BUSY:false,NAV_MENU_ACCION:null,VIEW:'trab',WORKERS:[],USER:{id:'u'}});
 p.usar(modulo('00')+';globalThis.CAPTURA=CAPTURA;globalThis.modal=modal;globalThis.modal2=modal2;');
 const abierta=()=>p.document.querySelectorAll('.overlay').length,capa=()=>[...p.document.querySelectorAll('.overlay')].pop();
 const form='<div class="m-head"><h2>Prueba</h2><button class="x" onclick="closeModal()">×</button></div><div class="m-body"><label>Notas</label><input id="a" value="uno"><select id="t"><option value="A">A</option><option value="B">B</option></select><input id="buscar" placeholder="Buscar persona"></div><div class="m-foot"><button id="cancelar" onclick="closeModal()">Cancelar</button><button id="ok">Guardar</button></div>';
 const nueva=()=>{p.preguntas.length=0;p.correr('closeModal(true)');p.modal(form);},fuera=()=>{const c=capa();c.dispatchEvent(new p.Event('pointerdown',{bubbles:true}));p.correr('cerrarFondo(document.querySelector(".overlay"))');};
 nueva();fuera();await espera();eq([abierta(),p.preguntas.length],[0,0],'sin cambios cierra sin preguntar');
 nueva();p.escribir('a','dos');p.escribir('a','uno');fuera();await espera();eq([abierta(),p.preguntas.length],[0,0],'lo que volvió a su valor no es un cambio');
 nueva();p.escribir('buscar','perez');fuera();await espera();eq([abierta(),p.preguntas.length],[0,0],'un buscador no es captura');
 p.respuesta=false;nueva();p.escribir('a','dos');fuera();await espera();eq([abierta(),p.preguntas.length,p.document.getElementById('a').value],[1,1,'dos'],'con cambios pregunta y conserva lo escrito');
 p.correr('cerrarVentana()');await espera();eq([abierta(),p.preguntas.length],[1,2],'Escape pregunta igual');
 p.clic(p.document.querySelector('.x'));await espera();eq([abierta(),p.preguntas.length],[1,3],'la × pregunta igual');
 p.clic(p.document.getElementById('cancelar'));await espera();eq([abierta(),p.preguntas.length],[1,4],'Cancelar pregunta igual');
 const recarga={preventDefault(){this.detenida=true;}};for(const f of p.oyentes.beforeunload||[])f(recarga);eq(!!recarga.detenida,true,'recargar la página avisa');
 // Guardar con éxito: ya no hay nada pendiente aunque la ventana siga abierta.
 await espera(3);p.clic(p.document.getElementById('ok'));p.correr("toast('Guardado','ok')");p.preguntas.length=0;fuera();await espera();eq([abierta(),p.preguntas.length],[0,0],'después de guardar no pregunta');
 p.respuesta=true;nueva();p.escribir('t','B','change');fuera();await espera();eq([abierta(),p.preguntas.length],[0,1],'al aceptar se descarta y cierra');
 // Seleccionar texto dentro y soltar afuera no cierra.
 nueva();p.document.getElementById('a').dispatchEvent(new p.Event('pointerdown',{bubbles:true}));p.correr('cerrarFondo(document.querySelector(".overlay"))');await espera();eq(abierta(),1,'soltar el ratón afuera no cierra');
 // Ventana encima de otra: sólo se revisa y cierra la de arriba.
 p.modal2('<div class="m-head"><h2>Encima</h2></div><input id="b"><button>Guardar</button>');p.escribir('b','x');p.respuesta=false;p.preguntas.length=0;p.correr('cerrarVentana(true)');await espera();eq([abierta(),p.preguntas.length],[2,1],'la ventana de encima también se protege');
 p.respuesta=true;p.correr('cerrarVentana(true)');await espera();eq(abierta(),1,'cierra sólo la de encima');
 // «data-captura» es sólo el texto de la pregunta al cerrar: ningún módulo guarda ahí una clave interna.
 {const fs=require('node:fs'),d=require('node:path').join(__dirname,'../frontend/modulos');for(const f of fs.readdirSync(d).filter(f=>f.endsWith('.js')))for(const m of fs.readFileSync(d+'/'+f,'utf8').matchAll(/dataset\.captura\s*={1,3}\s*([^;,)]{1,20})/g))eq(/^(token|clave|crypto)/.test(m[1]),false,f+' usa data-captura con una clave');}
 console.log('PASS captura protegida: '+n+' comprobaciones.');
})().catch(e=>{console.error(e);process.exitCode=1;});
