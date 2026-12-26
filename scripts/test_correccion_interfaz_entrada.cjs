// Entrada: el motivo real cuando no se puede entrar, nada a medias si falta una lectura, y volver a donde se estaba.
'use strict';
const assert=require('node:assert/strict'),{pagina,modulo,partes,espera}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const cuerpo='<div id="scr-login"><input id="lg-email"><input id="lg-pass" type="password"><button id="lg-btn">Iniciar sesión</button><div id="login-err" class="hide"></div></div><div id="scr-fallo" class="hide"><p id="fallo-texto"></p><button id="fallo-reintentar">Reintentar</button></div><div id="scr-app" class="hide"></div><div id="user-chip"></div><div id="continuar-centro"></div>';
(async()=>{
 let respuesta,perfil=[{activo:true,rol:'CAPTURISTA',puede_escribir:true}],perfilError=null,obras={data:[{id:'o1',nombre:'CENTRO UNO'},{id:'o2',nombre:'CENTRO DOS'}],error:null},config=true;const pasos=[],entradas=[];
 const consulta=t=>{const q={select:()=>q,eq:()=>q,order:async()=>obras,limit:async()=>({data:perfilError?null:perfil,error:perfilError})};return q;};
 const sb={auth:{signInWithPassword:async x=>{entradas.push(x.email);if(respuesta instanceof Error)throw respuesta;return respuesta;}},from:consulta,rpc:async()=>({data:false,error:null})};
 const p=pagina(cuerpo,{NAV_STEP:'empresa',NAV_BUSY:false,VIEW:'trab',CFGEMP:{},VISTAS:{trab:{},vac:{}},pintarLogo(){},renderCrumbs(){},initSidebar(){},iaMostrarFab(){},renderObraBar(){},chequearVersion(){},startRealtime(){},obrasEmpresa:()=>[1],
  showNavStep:s=>pasos.push('menú '+s),loadConfig:async()=>config,cargarContratistas:async()=>{},selectObra:async id=>{pasos.push('centro '+id);p.fijar({OBRA:{id}});p.NAV_STEP='trabajadores';},setView:async v=>pasos.push('vista '+v)});
 p.usar(modulo('00'),partes('01',['entradaFallo','reintentarEntrada','sinConexion','doLogin','textoErrorAcceso','enterApp','volverAlLugar','guardarLugar','centrosRecientes','recordarCentro','renderContinuar']));
 p.fijar({sb});const $=id=>p.document.getElementById(id),error=()=>$('login-err').textContent;
 await p.doLogin();ok(/correo/i.test(error()));eq(entradas,[],'sin datos no consulta al servidor');
 $('lg-email').value='a@prueba.local';await p.doLogin();ok(/contraseña/.test(error()));
 $('lg-pass').value='x';respuesta={data:{},error:{code:'invalid_credentials',status:400,message:'Invalid login credentials'}};await p.doLogin();ok(/incorrectos/.test(error()));
 respuesta=new TypeError('Failed to fetch');await p.doLogin();ok(/No hay conexión/.test(error())&&!/incorrectos/.test(error()),'sin red no culpa a la contraseña');eq($('lg-btn').disabled,false,'se puede volver a intentar');
 respuesta={data:{},error:{status:429,message:'Request rate limit reached'}};await p.doLogin();ok(/Demasiados intentos/.test(error()));
 respuesta={data:{},error:{status:400,message:'Email not confirmed'}};await p.doLogin();ok(/no está confirmada/.test(error()));
 // Lecturas indispensables
 p.fijar({USER:{id:'u1',email:'a@prueba.local'}});perfilError={message:'x'};await p.enterApp();ok(!$('scr-fallo').classList.contains('hide')&&/permisos/.test($('fallo-texto').textContent),'sin permisos leídos no entra a medias');eq(pasos,[],'ni pinta el menú');
 perfilError=null;obras={data:null,error:{message:'x'}};await p.reintentarEntrada();ok(/centros de trabajo/.test($('fallo-texto').textContent));
 obras={data:[{id:'o1',nombre:'CENTRO UNO'},{id:'o2',nombre:'CENTRO DOS'}],error:null};config=false;await p.reintentarEntrada();ok(/configuración/.test($('fallo-texto').textContent));
 config=true;await p.reintentarEntrada();ok($('scr-fallo').classList.contains('hide'));eq(pasos,['menú empresa'],'al reintentar entra');
 // Recientes y regreso tras recargar
 p.recordarCentro('o1');p.recordarCentro('o2');p.renderContinuar();const botones=[...$('continuar-centro').querySelectorAll('button')];eq(botones.map(b=>/CENTRO (UNO|DOS)/.exec(b.textContent)[0]),['CENTRO DOS','CENTRO UNO'],'el último centro a un clic y los recientes después');
 p.fijar({OBRA:{id:'o2'}});p.fijar({VIEW:'vac'});p.guardarLugar();p.fijar({VIEW:'trab'});pasos.length=0;await p.enterApp();eq(pasos,['menú empresa','centro o2','vista vac'],'al recargar vuelve al mismo centro y pantalla');
 p.fijar({USER:{id:'u2',email:'b@prueba.local'}});pasos.length=0;await p.enterApp();eq(pasos,['menú empresa'],'otra cuenta no hereda el lugar');
 p.fijar({OBRAS:[]});p.renderContinuar();ok(/no tiene centros/.test($('continuar-centro').textContent),'sin centros asignados lo dice');
 await espera();console.log('PASS entrada: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
