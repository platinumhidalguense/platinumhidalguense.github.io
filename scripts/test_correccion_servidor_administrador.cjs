// Quién es administrador: lo decide el perfil de la cuenta (rol y acceso total), no un correo escrito en el programa.
'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict'),{modulo,extraer,modulos,leer}=require('./soporte_correccion_servidor.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
(async()=>{
 let perfil=[],falla=null;
 const c=vm.createContext({console,USER:{id:'u1',email:'cuenta@ejemplo.test'},CFGEMP:{admin_papelera:{email:'cuenta@ejemplo.test'}},SOLO_CONTRATOS:false,ES_VIP:false,PUEDE_EDITAR_TRABAJADORES:false,PUEDE_ELIMINAR_CHEQUES:false,
  sb:{from:()=>{const q={select:()=>q,eq:()=>q,ilike:()=>q,limit:()=>q,then:(r,x)=>(falla?Promise.reject(falla):Promise.resolve({data:perfil,error:null})).then(r,x)};return q;},rpc:async()=>({data:false,error:null})}});
 vm.runInContext(extraer(modulo('00-configuracion-utilidades'),['ES_ADMIN','esAdmin','esVip','cargaPermisos']),c);
 const con=async p=>{perfil=p?[p]:[];await vm.runInContext('cargaPermisos()',c);return vm.runInContext('esAdmin()',c);};
 const base={email:'cuenta@ejemplo.test',activo:true,full_access:true,puede_escribir:true,solo_contratos:false};
 eq(await con({...base,rol:'ADMIN'}),true,'rol ADMIN con acceso total activo');
 eq(await con({...base,rol:'CONTADOR'}),false,'acceso total con otro rol no es administrador, aunque su correo esté en la configuración');
 eq(await con({...base,rol:'ADMIN',full_access:false}),false,'rol sin acceso total');
 eq(await con({...base,rol:'ADMIN',activo:false}),false,'cuenta desactivada');
 eq(await con({...base,rol:'ADMIN',solo_contratos:true}),false,'cuenta limitada a contratos');
 eq(await con(null),false,'sin perfil');
 await con({...base,rol:'ADMIN'});falla=Error('sin red');await vm.runInContext('cargaPermisos()',c);eq(vm.runInContext('esAdmin()',c),false,'si el perfil no responde, nadie es administrador');falla=null;
 await con({...base,rol:'ADMIN'});c.USER=null;eq(vm.runInContext('esAdmin()',c),false,'sin sesión');

 // Ningún programa publicado lleva correos personales.
 const personales=/[\w.+-]+@(?:gmail|hotmail|outlook|live|yahoo|icloud)\.[a-z.]+/i;
 eq(modulos().filter(f=>personales.test(leer('frontend/modulos/'+f))),[],'módulos sin correos personales');
 eq(personales.test(leer('frontend/index.template.html')),false,'plantilla sin correos personales');

 // Borrar un centro sin permiso: la base responde sin error y sin renglones; no se anuncia como hecho.
 const nodo=()=>({innerHTML:'',textContent:'',value:'clave',disabled:false}),el={},avisos=[];let resp;
 const d=vm.createContext({$:id=>el[id]??=nodo(),USER:{email:'cuenta@ejemplo.test'},OBRAS:[{id:'o1',nombre:'CENTRO'}],OBRA:null,WORKERS:[],esAdmin:()=>true,markWrite(){},toast:m=>avisos.push(m),closeModal(){avisos.push('CERRADO');},loadObras:async()=>{},renderObraBar(){},esc:String,showNavStep(){},setView(){},
  sb:{auth:{signInWithPassword:async()=>({error:null})},from:()=>{const q={delete:()=>q,eq:()=>q,select:()=>q,then:(r,x)=>Promise.resolve(resp).then(r,x)};return q;}}});
 vm.runInContext(modulo('121-guardado-confirmado'),d);vm.runInContext(extraer(modulo('01-sesion-centros-sincronizacion'),['execDeleteObra']),d);
 resp={data:[],error:null};await vm.runInContext("execDeleteObra('o1')",d);
 assert.match(el['del-obra-msg'].textContent,/No se eliminó: sólo la cuenta administradora/);n++;eq(avisos,[],'ni aviso de éxito ni ventana cerrada');
 resp={data:null,error:{message:'update or delete on table "obras" violates foreign key constraint'}};await vm.runInContext("execDeleteObra('o1')",d);
 assert.match(el['del-obra-msg'].textContent,/todavía tiene registros/);n++;assert(!/foreign|constraint/i.test(el['del-obra-msg'].textContent),'mensaje sin términos internos');n++;
 console.log('PASS administrador por perfil: '+n+' comprobaciones.');
})().catch(e=>{console.error(e);process.exitCode=1;});
