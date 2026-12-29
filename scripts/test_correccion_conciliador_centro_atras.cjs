/* Editar un centro sin regresar lo que otra persona corrigió, y el botón Atrás del navegador: cierra la ventana, regresa a la
   pantalla anterior y sólo sale desde la primera al volver a pulsarlo. Código real de 01, 03 y 114; datos ficticios. */
'use strict';
const assert=require('node:assert/strict'),{partes,pagina,espera}=require('./soporte_interfaz.cjs');
const CORTE={message:'TypeError: Failed to fetch',code:''};
/* ---------- Editar centro ---------- */
async function centro({mientras=null,perder=0,fuera=false}={}){
 const fila={id:'o1',nombre:'CENTRO UNO',ubicacion:'LUGAR',tipo:'OBRA',empresa_codigo:'PLATINUM',registro_patronal:'A1',prima_rt:7.58875,registro_siroc:'C1',fecha_inicio:'2026-03-30',semana_base:'2026-03-30'},avisos=[],enviados=[];
 const box=pagina('',{OBRAS:[{...fila}],OBRA:null,EMPRESAS:{PLATINUM:{codigo:'PLATINUM',nombre:'EMPRESA'}},EMPRESA_ACTIVA:'PLATINUM',NAV_STEP:'obra',esAdmin:()=>true,exigeEdicion:()=>true,empresaDeObra:o=>o.empresa_codigo||'PLATINUM',esc:x=>String(x??''),eoTipoUI(){},eoNumeracion:()=>'',eoInicioDatos:async()=>undefined,renderObraBar(){},
  toast:(t,c)=>avisos.push([t,c||'']),markWrite(){},today:()=>'2026-12-29',textoError:e=>String(e?.message??e)});
 box.modal=h=>{box.document.getElementById('modals').innerHTML='<div class="overlay">'+h+'</div>';};box.closeModal=()=>{box.document.getElementById('modals').innerHTML='';};
 box.sb={from:()=>{const q={f:[],update(d){q.d=d;return q;},select:()=>q,eq(k,v){q.f.push([k,v]);return q;},is(k,v){q.f.push([k,v]);return q;},maybeSingle(){q.uno=true;return q;},
  then(si,no){return Promise.resolve().then(()=>{if(fuera)return{data:null,error:CORTE};const va=q.f.every(([k,v])=>fila[k]===v);if(!q.d)return{data:va?{...fila}:null,error:null};enviados.push(JSON.parse(JSON.stringify(q.d)));if(va)Object.assign(fila,q.d);return perder-->0?{data:null,error:CORTE}:{data:va?[{...fila}]:[],error:null};}).then(si,no);}};return q;}};
 box.usar("var $=id=>document.getElementById(id)",partes('01',['openEditObra','saveEditObra','EO_EFECTO','EO_LEIDO','EO_CAMPOS','eoCambios']));
 box.openEditObra('o1');mientras?.(fila);
 return{box,fila,avisos,enviados,pon:(id,v)=>{box.document.getElementById(id).value=v;},guardar:()=>box.saveEditObra('o1'),abierto:()=>!!box.document.getElementById('eo-nombre')};
}
/* ---------- Atrás ---------- */
function navegador(){
 const m={lugar:{paso:'empresa',obra:null,vista:'trab',pestana:'flujo'},avisos:[],fuera:false};
 const box=pagina('',{USER:{id:'u'},NAV_BUSY:false,NAV_STEP:'empresa',VIEW:'trab',EMPRESA_ACTIVA:'P',EMPRESAS:{P:{}},OBRAS:[{id:'a'},{id:'b'}],OBRA:null,empresaDeObra:()=>'P',textoError:e=>e.message,toast:t=>m.avisos.push(t)});
 // Historial como el del navegador: agregar borra lo de adelante; moverse avisa después con popstate.
 const pila=[{estado:null}];let i=0;box.removeEventListener=(t,f)=>{box.oyentes[t]=(box.oyentes[t]||[]).filter(x=>x!==f);};
 const go=n=>{const j=i+n;if(j<0){m.fuera=true;return;}if(j>=pila.length)return;i=j;setTimeout(()=>{for(const f of [...box.oyentes.popstate||[]])f({state:pila[i].estado});},1);};
 box.history={get state(){return pila[i].estado;},pushState(e){pila.splice(++i,pila.length,{estado:structuredClone(e)});},replaceState(e){pila[i].estado=structuredClone(e);},go};
 let pestana='flujo';box.PLATINUM_CONCILIADOR_SEMANAL={pestana:()=>pestana,cheques:async()=>{box.VIEW='conciliador';pestana='cheques';},flujo:async()=>{box.VIEW='conciliador';pestana='flujo';}};
 box.showNavStep=p=>{box.NAV_STEP=p;};box.setView=async v=>{box.NAV_STEP='trabajadores';box.VIEW=v;pestana='flujo';};box.selectObra=async id=>{await espera(5);box.OBRA=box.OBRAS.find(o=>o.id===id);await box.setView('trab');};
 box.esPantallaChica=()=>!!m.telefono;box.sidebarVisible=()=>!!m.menu;box.toggleSidebar=v=>{m.menu=v;};box.navPuedeCambiar=()=>!m.capturando;m.pregunta=true;
 box.cerrarVentana=async()=>{const v=box.document.getElementById('modals');if(m.guardando||m.escrito&&!m.pregunta)return;v.lastElementChild?.remove();};
 box.usar("var $=id=>document.getElementById(id)",partes('03',['NAV_ATRAS','navHayVentana','navMismo','navLugar','navPoner','navAnotar','navAnotarYa','navHistorialListo','navMover','navSeguirHistorial','navRestaurar']));
 box.navHistorialListo();
 m.box=box;m.go=async n=>{go(n);await espera(140);};m.atras=()=>m.go(-1);m.pasos=()=>pila.length;
 m.ir=async f=>{box.clic(box.document.body);await f();box.navAnotar();await espera(75);};
 m.ventana=async()=>{box.clic(box.document.body);box.document.getElementById('modals').innerHTML='<div class="overlay">x</div>';box.navAnotar();await espera(75);};
 m.x=async()=>{box.document.getElementById('modals').innerHTML='';box.navAnotar();await espera(75);};
 m.aqui=()=>[box.NAV_STEP,box.OBRA?.id||'',box.VIEW,box.VIEW==='conciliador'?pestana:''].join('/');m.hay=()=>!!box.document.querySelector('.overlay');return m;
}
(async()=>{
 {// Otra persona corrigió el SIROC y la prima: cambiar la ubicación no los regresa.
  const c=await centro({mientras:f=>Object.assign(f,{registro_siroc:'C2',prima_rt:5})});c.pon('eo-ubic','otra calle');await c.guardar();
  assert.deepEqual(c.enviados,[{ubicacion:'OTRA CALLE'}]);assert.equal(c.fila.registro_siroc,'C2');assert.equal(c.fila.prima_rt,5);assert.equal(c.box.OBRAS[0].registro_siroc,'C2','La lista queda con lo que hay en la base');assert.equal(c.abierto(),false);assert.equal(c.avisos.at(-1)[1],'ok');}
 {// Los dos cambiaron el mismo dato: no se pisa, se dice cuál es y cuánto vale ahora.
  const c=await centro({mientras:f=>Object.assign(f,{registro_siroc:'C2'})});c.pon('eo-siroc','C9');await c.guardar();
  assert.equal(c.fila.registro_siroc,'C2');assert.match(c.avisos.at(-1)[0],/Otra persona cambió el registro SIROC \(ahora es C2\)/);assert.equal(c.abierto(),true,'La captura sigue a la vista');}
 {// Respuesta perdida: quedó guardado y así se dice. Sin conexión: no se afirma que quedó.
  const c=await centro({perder:1});c.pon('eo-prima','6.5');await c.guardar();assert.equal(c.fila.prima_rt,6.5);assert.equal(c.avisos.at(-1)[1],'ok');
  const d=await centro({fuera:true});d.pon('eo-prima','6.5');await d.guardar();assert.equal(d.avisos.at(-1)[1],'err');assert.equal(d.abierto(),true);}
 {// Sin cambios no se escribe nada; vaciar un dato sí es un cambio.
  const c=await centro();await c.guardar();assert.deepEqual(c.enviados,[]);assert.match(c.avisos.at(-1)[0],/No había cambios/);
  const d=await centro();d.pon('eo-prima','');await d.guardar();assert.deepEqual(d.enviados,[{prima_rt:null}]);}

 {// Tres pantallas y dos Atrás: regresa por donde vino, incluida Gestión de Cheques y el otro centro.
  const m=navegador();await m.ir(()=>m.box.selectObra('a'));await m.ir(()=>m.box.setView('vac'));await m.ir(()=>m.box.PLATINUM_CONCILIADOR_SEMANAL.cheques());await m.ir(()=>m.box.selectObra('b'));
  await m.atras();assert.equal(m.aqui(),'trabajadores/a/conciliador/cheques');await m.atras();assert.equal(m.aqui(),'trabajadores/a/vac/');await m.go(1);assert.equal(m.aqui(),'trabajadores/a/conciliador/cheques','Adelante también sirve');
  await m.atras();await m.atras();await m.atras();assert.equal(m.aqui(),'empresa/a/trab/');assert.equal(m.avisos.length,0);
  await m.atras();assert.match(m.avisos.at(-1),/primera pantalla\. Pulsa Atrás otra vez/);assert.equal(m.fuera,false);await m.atras();assert.equal(m.fuera,true,'La segunda sí sale');}
 {// Con ventana abierta Atrás sólo la cierra; con captura que se quiere conservar, o guardando, no cambia nada.
  const m=navegador();await m.ir(()=>m.box.selectObra('a'));await m.ir(()=>m.box.setView('vac'));await m.ventana();await m.atras();assert.equal(m.hay(),false);assert.equal(m.aqui(),'trabajadores/a/vac/');
  await m.go(1);assert.equal(m.hay(),false);assert.equal(m.aqui(),'trabajadores/a/vac/','Adelante no reabre la ventana ni se mueve de pantalla');
  await m.ventana();m.escrito=true;m.pregunta=false;await m.atras();assert.equal(m.hay(),true);assert.equal(m.aqui(),'trabajadores/a/vac/');m.pregunta=true;await m.atras();assert.equal(m.hay(),false);m.escrito=false;
  await m.ventana();m.guardando=true;await m.atras();await m.atras();assert.equal(m.hay(),true);m.guardando=false;await m.atras();assert.equal(m.hay(),false);await m.atras();assert.equal(m.aqui(),'trabajadores/a/trab/');}
 {// Ventanas cerradas con ×: no quedan pulsaciones que no hacen nada.
  const m=navegador();await m.ir(()=>m.box.selectObra('a'));await m.ir(()=>m.box.setView('vac'));for(let i=0;i<4;i++){await m.ventana();await m.x();}
  assert.equal(m.pasos(),5);await m.atras();assert.equal(m.aqui(),'trabajadores/a/trab/');await m.ir(()=>m.box.setView('actas'));await m.atras();assert.equal(m.aqui(),'trabajadores/a/trab/');}
 {// Lectura abierta que no se puede dejar: Atrás no cambia de pantalla ni pierde el lugar.
  const m=navegador();await m.ir(()=>m.box.selectObra('a'));await m.ir(()=>m.box.setView('vac'));m.capturando=true;await m.atras();assert.equal(m.aqui(),'trabajadores/a/vac/');m.capturando=false;await m.atras();assert.equal(m.aqui(),'trabajadores/a/trab/');}
 {// En el teléfono, con el menú abierto, Atrás primero cierra el menú.
  const m=navegador();m.telefono=true;await m.ir(()=>m.box.selectObra('a'));await m.ir(()=>m.box.setView('vac'));m.menu=true;await m.atras();assert.equal(m.menu,false);assert.equal(m.aqui(),'trabajadores/a/vac/');await m.atras();assert.equal(m.aqui(),'trabajadores/a/trab/');}
 {// Dos Atrás seguidos mientras carga un centro: se atienden los dos.
  const m=navegador();await m.ir(()=>m.box.selectObra('a'));await m.ir(()=>m.box.setView('vac'));await m.ir(()=>m.box.selectObra('b'));m.box.history.go(-1);await espera(3);m.box.history.go(-1);await espera(250);assert.equal(m.aqui(),'trabajadores/a/trab/');}
 console.log('PASS centro con dos personas y botón Atrás: '+'pantallas, ventanas, captura, guardado en curso y salida.');
})().catch(e=>{console.error(e);process.exitCode=1;});
