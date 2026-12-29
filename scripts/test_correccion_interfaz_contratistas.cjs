// Contratistas: el registro automático sólo lo intenta quien puede; guardar uno no borra lo escrito en los demás.
'use strict';
const assert=require('node:assert/strict'),{pagina,modulo,partes,espera}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
(async()=>{
 const altas=[],cambios=[];let base=[{id:'c1',nombre:'ACABADOS',rfc:''},{id:'c2',nombre:'CIMBRAS',rfc:''}],falla=null;
 const sb={from:t=>({select:async()=>falla?{data:null,error:{message:'sin respuesta'}}:{data:base.map(x=>({...x})),error:null},upsert:async f=>{altas.push(...f.map(x=>x.nombre));return{error:null};},update:u=>({eq:(k,id)=>({select:async()=>{cambios.push([id,u.rfc]);Object.assign(base.find(x=>x.id===id),u);return{data:[{id}],error:null};}})})})};
 const p=pagina('',{NAV_STEP:'trabajadores',NAV_BUSY:false,NAV_MENU_ACCION:null,VIEW:'trab'});
 p.usar(modulo('00')+partes('29',['guardadoSinConfirmar','motivoNoGuardado','guardarCaptura'])+modulo('30')+';Object.assign(globalThis,{sincronizarContratistas,openContratistas,guardarContratista,renderContratistasLista});');
 p.computeAlertas=null;p.correr('updateAlertas=()=>{}');
 p.fijar({sb,OBRA:{id:'o1',nombre:'CENTRO'},OBRAS:[{id:'o1',nombre:'CENTRO'}],USER:{id:'u',email:'captura@prueba.local'},WORKERS:[{id:'w1',contratista:'NUEVO CONTRATISTA'},{id:'w2',contratista:'ACABADOS'}],CONTRATISTAS:base,PUEDE_EDITAR_TRABAJADORES:true,ES_VIP:false});
 await p.sincronizarContratistas();eq(altas,[],'la cuenta de un centro no lo intenta (el servidor lo rechazaba siempre)');
 p.fijar({PUEDE_EDITAR_TRABAJADORES:false});await p.sincronizarContratistas();eq(altas,[],'ni la de consulta');
 p.fijar({PUEDE_EDITAR_TRABAJADORES:true,ES_VIP:true});await p.sincronizarContratistas();eq(altas,['NUEVO CONTRATISTA'],'quien ve todos los centros registra sólo los nuevos');
 p.fijar({ES_VIP:false});await p.openContratistas();
 const campo=(id,k)=>p.document.querySelector(`#ctr-lista [data-ctr="${id}"] [data-campo="${k}"]`);
 p.escribir(campo('c1','rfc'),'aaa010101aaa');p.escribir(campo('c2','notas'),'en trámite');
 await p.guardarContratista('c1',0);
 eq(cambios,[['c1','AAA010101AAA']],'guarda el renglón elegido');
 eq([campo('c1','rfc').value,campo('c2','notas').value],['AAA010101AAA','en trámite'],'lo escrito en otro renglón se conserva');
 p.respuesta=false;p.preguntas.length=0;p.correr('cerrarVentana()');await espera();eq(p.preguntas.length,1,'y se avisa antes de cerrar');
 falla=true;await p.openContratistas();eq(/No significa que no haya registros/.test(p.document.getElementById('ctr-lista').textContent),true,'si no se pudo leer no dice que está vacío');
 console.log('PASS contratistas: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
