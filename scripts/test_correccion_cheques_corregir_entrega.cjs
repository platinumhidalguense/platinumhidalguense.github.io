/* Entrega de cheque marcada por error: «Deshacer» y «Corregir entrega» regresan el cheque a EXPEDIDO con motivo,
   sin repetir la operación al reintentar y sin afirmar el cambio si el servidor no lo confirma. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const lee=n=>fs.readFileSync(path.join(__dirname,'../frontend/modulos',n),'utf8');
function servicio(responder){
  const ctx={console,setTimeout,crypto:{randomUUID:()=>'op'},document:{addEventListener(){}},addEventListener(){}};ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
  vm.runInContext(lee('89-cheques-preregistro.js'),ctx);let n=0;const llamadas=[];
  const s=ctx.PLATINUM_CHEQUES_PRERREGISTRO.crearServicio({uuid:()=>'op-'+(++n),rpc:async(nombre,a)=>{llamadas.push({nombre,...a});return responder(llamadas.length,a);}});
  return {s,llamadas,ctx};
}
(async()=>{
  const q={id:'c1',version:'v1'},bien={data:{estado:'EXPEDIDO',cheque:{id:'c1',version:'v2',estatus:'EXPEDIDO'}}};
  // El motivo viaja recortado, con la versión del cheque; un doble clic comparte la misma operación.
  {const {s,llamadas}=servicio(async()=>bien);const [a,b]=await Promise.all([s.corregirEntrega(q,'  Persona equivocada '),s.corregirEntrega(q,'Persona equivocada')]);
   assert.equal(llamadas.length,1);assert.equal(a.version,'v2');assert.equal(b.estatus,'EXPEDIDO');
   assert.deepEqual({...llamadas[0],p_datos:{...llamadas[0].p_datos}},{nombre:'control_cheque_operar',p_accion:'CORREGIR_ENTREGA',p_datos:{cheque_id:'c1',version:'v1',motivo:'Persona equivocada',operacion_id:'op-1'}});}
  // Si se pierde la respuesta, el reintento repite la misma identidad (el servidor no la aplica dos veces).
  {const {s,llamadas}=servicio(async n=>n===1?{error:{message:'Failed to fetch'}}:bien);await assert.rejects(s.corregirEntrega(q,'Persona equivocada'));await s.corregirEntrega(q,'Persona equivocada');
   assert.equal(llamadas[0].p_datos.operacion_id,llamadas[1].p_datos.operacion_id);}
  // Sin confirmación de EXPEDIDO no se da por hecho.
  {const {s}=servicio(async()=>({data:{cheque:{id:'c1',estatus:'ENTREGADO'}}}));await assert.rejects(s.corregirEntrega(q,'Persona equivocada'),/no confirmó/);}
  // Un servidor anterior no informa el permiso: la acción queda apagada con motivo.
  {const {ctx}=servicio(async()=>bien),p=ctx.PLATINUM_CHEQUES_PRERREGISTRO.normPermisos({puede:{entregar:true}});assert.equal(p.puede.corregir_entrega,false);assert.ok(p.motivo.corregir_entrega);}
  // El menú ofrece la corrección sólo en cheques entregados; la reunión, sólo mientras está abierta.
  const menu=lee('63-gestion-cheques.js'),reunion=lee('12-bloques-entregas.js');
  assert.match(menu,/q\.estatus==='ENTREGADO'\?accionDe\('corregir_entrega','corregir-entrega'\):accionDe\('entregar','entregar'\)/);
  assert.match(reunion,/st\.abierta&&x\.activo&&l\.entregado&&q\.estatus==='ENTREGADO'\?/);
  // El aviso con acción muestra el botón, lo ejecuta una vez y se cierra.
  {const nodo=()=>({hijos:[],dataset:{},appendChild(x){this.hijos.push(x);},setAttribute(){},replaceChildren(...x){this.hijos=x;},remove(){this.quitado=true;}}),caja=nodo();let espera=null,veces=0;
   const src=lee('00-configuracion-utilidades.js'),i=src.indexOf('function toast('),f=src.slice(i,src.indexOf('\n}',i)+2);
   const c={document:{createElement:nodo},$:()=>caja,textoError:x=>x,CAPTURA:{guardado(){}},quitarErrores(){},setTimeout:(fn,ms)=>{espera=ms;},Math,String};vm.createContext(c);vm.runInContext(f,c);
   c.toast('Entrega registrada.','ok',{texto:'Deshacer',hacer:()=>veces++});const t=caja.hijos[0],b=t.hijos.at(-1);assert.equal(b.textContent,'Deshacer');assert.equal(espera,12000);b.onclick();assert.equal(veces,1);assert.equal(t.quitado,true);
   c.toast('Listo','ok');assert.equal(caja.hijos[1].hijos.length,0);assert.equal(espera,4200);}
  // «Deshacer» de la reunión: cuenta lo que la base confirma aunque se pierda la respuesta, dice cada motivo una vez y no abre la reunión encima de otra captura.
  {const {tomar,caja,correr}=require('./soporte_correccion_cheques.cjs');
   const monta=(estatus,corregir,abierta=true)=>{const filas=estatus.map((e,i)=>({id:'q'+i,nombre:'PERSONA '+i,estatus:e,updated_at:'v1'})),repintadas=[],c=caja({ctrlAuditar:async()=>{}});c.filas=filas;
    c.sb={from:()=>{let id;const q={select:()=>q,eq:(k,v)=>{id=v;return q;},maybeSingle:async()=>({data:structuredClone(filas.find(x=>x.id===id)),error:null})};return q;}};
    correr(c,tomar('12-bloques-entregas.js',['reError','deshacerEntregasReunion']));correr(c,tomar('19-cheques.js',['chqTrasError','chqIncorporar']));
    c.reCargar=async()=>({reunion:{id:'r'},cheques:structuredClone(filas)});c.reActualizar=async()=>repintadas.push(1);c.chqServicio=()=>({corregirEntrega:async q=>corregir(filas.find(x=>x.id===q.id))});
    c.window._REUNION_ENTREGA=c._REUNION_ENTREGA={reunion:{id:'r'}};if(abierta)c.modal('<table><tbody id="re-tb"></tbody></table>');
    return {c,filas,repintadas,deshacer:()=>c.deshacerEntregasReunion('r',filas.map(x=>x.id))};};
   const perdida=q=>{q.estatus='EXPEDIDO';throw Object.assign(new Error('Failed to fetch'),{sinRespuesta:true});};
   {const m=monta(['ENTREGADO','ENTREGADO'],perdida);await m.deshacer();assert.deepEqual([...m.c.avisos.at(-1)],['2 cheques volvieron a «Expedido».','ok'],'la respuesta perdida no se anuncia como falla');assert.equal(m.repintadas.length,1);}
   {const m=monta(['ENTREGADO'],perdida,false);await m.deshacer();assert.equal(m.c.avisos.at(-1)[1],'ok');assert.equal(m.repintadas.length,0,'no reabre la reunión que ya se cerró');}
   {const m=monta(['ENTREGADO','ENTREGADO'],q=>Object.assign(q,{estatus:'EXPEDIDO'})),lee=m.c.reCargar;m.c.reCargar=async()=>({...await lee(),lineas:[{cheque_id:'q0',entregado_por_email:'otra@ficticio.test'},{cheque_id:'q1',entregado_por_email:m.c.USER.email}]});await m.deshacer();
    assert.deepEqual(m.filas.map(x=>x.estatus),['ENTREGADO','EXPEDIDO'],'no deshace la entrega que registró otra persona');assert.deepEqual([...m.c.avisos.at(-1)],['El cheque volvió a «Expedido». La entrega de PERSONA 0 la registró otra persona y se conserva.','ok']);}
   {const m=monta(['EXPEDIDO'],()=>assert.fail('no debe llamar al servidor'));await m.deshacer();assert.match(m.c.avisos.at(-1)[0],/^Esa entrega ya no estaba registrada: no se cambió nada\.$/);}
   {const m=monta(['ENTREGADO','ENTREGADO'],()=>{throw new Error('La reunión ya se cerró');});await m.deshacer();const [t,k]=m.c.avisos.at(-1);assert.equal(k,'err');assert.match(t,/^0 de 2 volvieron/);assert.equal(t.split('La reunión ya se cerró').length,2,'el mismo motivo se dice una vez');}
   {const m=monta(['ENTREGADO'],()=>{throw Object.assign(new Error('Failed to fetch'),{sinRespuesta:true});});m.c.sb.from=()=>{throw new Error('Failed to fetch');};await m.deshacer();assert.match(m.c.avisos.at(-1)[0],/^Comprobados: 0 de 1 volvieron.*no sabemos si/);}}
  console.log('OK corregir entrega de cheques');
})().catch(e=>{console.error(e);process.exit(1);});
