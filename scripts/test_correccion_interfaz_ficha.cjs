// La ficha del trabajador no se pierde al usar una herramienta: al cerrarla o guardar se vuelve a la misma persona y sección.
'use strict';
const assert=require('node:assert/strict'),{pagina,modulo,espera}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
(async()=>{
 const abiertas=[];
 const p=pagina('',{NAV_STEP:'trabajadores',NAV_BUSY:false,NAV_MENU_ACCION:null,VIEW:'trab'});
 p.usar(modulo('00')+';Object.assign(globalThis,{modal,modal2});');
 p.fijar({OBRA:{id:'o1'},WORKERS:[{id:'w1'},{id:'w2'}],USER:{id:'u'}});
 let viva=null;
 p.openDetail=(id,m,x)=>{abiertas.push([id,x?.seccion]);p.modal('<div class="m-head"><h2>Ficha</h2></div><div id="ficha-personal"></div>');viva={id,seccion:x?.seccion||'resumen',ids:['w1','w2'],origen:null,capa:p.document.querySelector('.overlay')};};
 p.PLATINUM_FICHA={estado:()=>viva&&p.document.getElementById('ficha-personal')?viva:null,antesCerrar(){}};
 const herramienta='<div class="m-head"><h2>Vacaciones</h2></div><input id="x">',cerrar=async()=>{p.correr('closeModal()');await espera(5);};
 const titulos=()=>[...p.document.querySelectorAll('.overlay h2')].map(x=>x.textContent);
 p.openDetail('w1',null,{seccion:'incidencias'});abiertas.length=0;p.modal(herramienta);await cerrar();
 eq([abiertas,titulos()],[[['w1','incidencias']],['Ficha']],'vuelve a la misma persona y sección');
 await cerrar();eq(titulos(),[],'cerrar la ficha sí la cierra');
 p.modal(herramienta);await cerrar();eq(titulos(),[],'una herramienta abierta del menú no abre ninguna ficha');
 abiertas.length=0;p.openDetail('w1',null,{seccion:'nomina'});p.modal(herramienta);p.fijar({VIEW:'chq'});await cerrar();eq(titulos(),[],'si la herramienta llevó a otra pantalla no estorba');p.fijar({VIEW:'trab'});
 p.openDetail('w1',null,{seccion:'nomina'});p.modal(herramienta);p.fijar({OBRA:{id:'o2'}});await cerrar();eq(titulos(),[],'ni en otro centro');p.fijar({OBRA:{id:'o1'}});
 p.openDetail('w2',null,{seccion:'nomina'});p.modal(herramienta);p.fijar({WORKERS:[{id:'w1'}]});await cerrar();eq(titulos(),[],'ni si la persona ya no está en el centro');p.fijar({WORKERS:[{id:'w1'},{id:'w2'}]});
 // Una segunda ventana encadenada conserva el regreso.
 p.openDetail('w2',null,{seccion:'expediente'});p.modal(herramienta);p.modal('<div class="m-head"><h2>Paso 2</h2></div>');await cerrar();eq([abiertas.at(-1),titulos()],[['w2','expediente'],['Ficha']],'dos pasos seguidos también vuelven');await cerrar();
 // Una ventana que se sabe reabrir (_reabrir) se recupera aunque no haya ficha.
 let baja=0;const abrirBaja=()=>{baja++;p.modal('<div class="m-head"><h2>Baja</h2></div>');p.document.querySelector('.overlay')._reabrir=abrirBaja;};abrirBaja();p.modal('<div class="m-head"><h2>Carta</h2></div>');await cerrar();
 eq([baja,titulos()],[2,['Baja']],'de la carta se vuelve a la baja');
 console.log('PASS regreso a la ficha: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
