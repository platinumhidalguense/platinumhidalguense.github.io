// Aviso de versión nueva: compara lo publicado con lo que la pestaña tiene cargado, sin depender de un paso manual.
'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict'),{modulo,extraer}=require('./soporte_correccion_servidor.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
(async()=>{
 const A='platinum-app.aaaaaaaaaaaaaaaa.js',B='platinum-app.bbbbbbbbbbbbbbbb.js';
 let fiscales=0;let publicado={version:'2026-12-22.9',entry:'assets/'+A},ok=true,ahora=1e12,preguntas=[],respuesta=false,banner=null,modales='',pedidos=0;const oyentes={},relojes=[];
 const boton=()=>({onclick:null});
 const c=vm.createContext({console,cargarValoresFiscales:async()=>{fiscales++;},Date:Object.assign(function(){},{now:()=>ahora}),CFGEMP:{},_verIgnorada:null,APP_VERSION:'2026-12-22.9',
  fetch:async(u,o)=>{pedidos++;assert.match(u,/^frontend\/build\.json\?t=/);assert.equal(o.cache,'no-store');if(!ok)throw Error('sin red');return{ok:true,json:async()=>publicado};},
  setInterval:(f,ms)=>relojes.push([f,ms]),location:{pathname:'/',href:'/'},confirm:t=>{preguntas.push(t);return respuesta;},
  $:id=>id==='banner-update'?banner:id==='modals'?{innerHTML:modales}:null,sb:{from:()=>{const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:null})};return q;}},
  document:{hidden:false,scripts:[{getAttribute:()=>'assets/'+A}],addEventListener:(e,f)=>oyentes[e]=f,createElement:()=>{const bs=[boton(),boton()];return{style:{},set innerHTML(v){this.html=v;},querySelectorAll:()=>bs,bs,remove(){banner=null;}};},body:{prepend:b=>banner=b}}});
 vm.runInContext(extraer(modulo('01-sesion-centros-sincronizacion'),['versionPosterior','chequearVersion','_verPublicadaEn','chequearVersionPublicada','vigilarVersion','mostrarBannerActualizacion','chequearVersionEnVivo']),c);
 const post=(a,b)=>vm.runInContext(`versionPosterior(${JSON.stringify(a)},${JSON.stringify(b)})`,c);
 eq([post('2026-12-22.10','2026-12-22.9'),post('2026-12-22.9','2026-12-22.10'),post('2027-01-02.1','2026-12-31.12'),post('2026-12-22.9','2026-12-22.9'),post(undefined,'2026-12-22.9'),post('texto','2026-12-22.9')],[true,false,true,false,false,false],'orden de versiones con el consecutivo como número');
 const espera=()=>new Promise(r=>setImmediate(r));
 vm.runInContext('chequearVersion()',c);await espera();eq([pedidos,banner,relojes.length,relojes[0][1]],[1,null,1,900000],'misma publicación: sin aviso y con revisión cada 15 minutos');
 vm.runInContext('chequearVersion()',c);eq(relojes.length,1,'un solo vigilante por pestaña');eq(fiscales,0,'los valores fiscales ya se leyeron al entrar');
 publicado={version:'2026-12-22.9',entry:'assets/'+B};oyentes.visibilitychange();await espera();eq([pedidos,banner],[1,null],'no pregunta más de una vez cada 10 minutos');
 ahora+=600001;oyentes.visibilitychange();await espera();eq([pedidos,!!banner],[2,true],'otro paquete con la MISMA versión también se avisa');
 modales='<form>';banner.bs[0].onclick();eq([preguntas.length,c.location.href],[1,'/'],'con una ventana abierta pregunta y no recarga si se cancela');
 respuesta=true;banner.bs[0].onclick();assert.match(c.location.href,/^\/\?v=/);n++;
 banner.bs[1].onclick();ahora+=900000;await relojes[0][0]();eq(banner,null,'«Después» se respeta para esa publicación');eq(fiscales,1,'cada 15 minutos también se releen los valores fiscales');
 publicado={version:'2026-12-21.1',entry:'assets/platinum-app.cccccccccccccccc.js'};ahora+=900000;await relojes[0][0]();eq(banner,null,'una publicación anterior no se anuncia');
 ok=false;ahora+=900000;await relojes[0][0]();eq(banner,null,'sin red no interrumpe');
 ok=true;c.CFGEMP.app_version={v:'2026-12-22.10'};vm.runInContext('chequearVersion()',c);eq(!!banner,true,'el anuncio manual .10 es posterior a .9');
 console.log('PASS aviso de versión: '+n+' comprobaciones.');
})().catch(e=>{console.error(e);process.exitCode=1;});
