// Usuarios y permisos: sólo el administrador, con reglas claras, sin quitarse el acceso a sí mismo ni pisar cambios ajenos.
'use strict';
const assert=require('node:assert/strict'),{pagina,modulo,partes,espera}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
(async()=>{
 const U=(id,x)=>({user_id:id,email:id+'@prueba.local',nombre:id.toUpperCase(),rol:'CAPTURISTA',activo:true,full_access:false,puede_escribir:true,puede_eliminar:false,solo_contratos:false,empresas_permitidas:['PLATINUM'],obras_permitidas:[],updated_at:'t1',...x});
 let usuarios=[U('jefe',{rol:'ADMIN',full_access:true}),U('ana'),U('luis',{activo:false})],coincide=true;const cambios=[];
 const sb={from:t=>{if(t!=='app_usuarios'){const q={select:()=>q,order:()=>q,limit:async()=>({data:null,error:{message:'no existe'}})};return q;}
  return{select:()=>({order:async()=>({data:structuredClone(usuarios),error:null}),eq:(k,v)=>({maybeSingle:async()=>({data:{...usuarios.find(u=>u[k]===v),activo:false,updated_at:'t2'},error:null})})}),update:c=>{const f={};const q={eq:(k,v)=>{f[k]=v;return q;},select:async()=>{cambios.push([f,c]);return{data:coincide?[{user_id:f.user_id}]:[],error:null};}};return q;}};}};
 const p=pagina('',{NAV_STEP:'trabajadores',NAV_BUSY:false,NAV_MENU_ACCION:null,VIEW:'trab'});
 const m43=modulo('43');p.usar(modulo('00')+partes('29',['unaVez'])+m43.slice(m43.indexOf('/* ---------- USUARIOS Y PERMISOS')));
 const $=id=>p.document.getElementById(id),A=p.PLATINUM_USUARIOS;
 p.fijar({sb,USER:{id:'ana'},OBRAS:[{id:'o1',nombre:'CENTRO UNO',empresa_codigo:'PLATINUM'},{id:'o2',nombre:'CENTRO JIRE',empresa_codigo:'JIRE'}],ES_ADMIN:false});
 await A.abrir();eq(!!$('us-lista'),false,'sólo el administrador entra');
 p.fijar({USER:{id:'jefe'},ES_ADMIN:true,ES_VIP:true});await A.abrir();
 const lista=$('us-lista').textContent;ok(/ANA/.test(lista)&&/Todos los centros de PLATINUM/.test(lista)&&/no puede eliminar/.test(lista)&&/Sin acceso/.test(lista),'dice en palabras qué puede hacer cada quien');
 A.editar('jefe');ok($('us-activo').disabled&&$('us-total').disabled&&[...p.document.querySelectorAll('[name=us-rol]')].every(x=>x.disabled),'nadie se quita su propio acceso');p.correr('closeModal2()');
 A.editar('ana');await A.guardar();eq(cambios,[]);ok(/No cambiaste nada/.test($('us-error').textContent));
 // Restringir a un centro marca su empresa; mezclar empresa completa y centros sueltos no se guarda ambiguo.
 const obra=p.document.querySelector('[data-obra=o2]');p.escribir(obra,true,'change');eq(p.document.querySelector('[data-empresa=JIRE]').checked,true,'marcar un centro marca su empresa');
 await A.guardar();eq(cambios,[]);ok(/Marca también los centros/.test($('us-error').textContent));
 p.escribir(p.document.querySelector('[data-obra=o1]'),true,'change');p.respuesta=false;await A.guardar();eq(cambios,[],'pide confirmar');ok(/centros: todos → CENTRO UNO, CENTRO JIRE/.test(p.preguntas.at(-1)),'y dice exactamente qué cambia');
 p.respuesta=true;coincide=false;await A.guardar();ok(/alguien cambió estos permisos/.test($('us-error').textContent),'no pisa el cambio de otra persona');eq(cambios[0][0],{user_id:'ana',updated_at:'t1'});
 coincide=true;cambios.length=0;await A.guardar();eq(cambios,[[{user_id:'ana',updated_at:'t1'},{empresas_permitidas:['PLATINUM','JIRE'],obras_permitidas:['o1','o2']}]],'sólo manda lo que cambió');
 A.editar('ana');const rol=v=>{for(const r of p.document.querySelectorAll('[name=us-rol]'))r.checked=r.value===v;p.document.querySelector(`[name=us-rol][value=${v}]`).dispatchEvent(new p.Event('change',{bubbles:true}));};
 rol('CONSULTA');cambios.length=0;await A.guardar();eq([cambios[0][1].rol,cambios[0][1].puede_escribir],['CONSULTA',false],'sólo consulta no guarda');
 await espera();console.log('PASS usuarios: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
