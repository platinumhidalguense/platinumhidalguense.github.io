/* Cheques cuando se corta la conexión: el servidor pudo haber guardado y sólo se perdió la respuesta. La pantalla relee antes de decir
   que no se guardó, no culpa a otra persona de lo propio y no repite nada. Código real de 12, 16, 19, 26, 50, 63, 89 y pagos del sábado. */
const {tomar,caja,correr,leer,modulo,plano,settle,assert}=require('./soporte_correccion_cheques.cjs');
const CORTE={data:null,error:{message:'TypeError: Failed to fetch',code:''}},bien=data=>({data,error:null}),mal=message=>({data:null,error:{message,code:'P0001'}});
/* Base simulada con tablas en memoria. rpc(nombre,datos) responde; `perder` guarda y pierde la respuesta; `caer` corta sin llegar. */
function mundo(tablas,rpc=()=>bien(null)){
 const m={tablas,llamadas:[],perder:[],caer:[],lecturasCaidas:false};let n=0;
 const responder=hacer=>{const i=++n;if(m.caer.includes(i))return CORTE;const r=hacer();return m.perder.includes(i)?CORTE:r;};
 const from=t=>{const st={op:'select',f:[]},q={};
  for(const [k,cumple] of Object.entries({eq:(a,b)=>String(a)===String(b),in:(a,b)=>b.map(String).includes(String(a)),is:(a,b)=>a===b||a===undefined&&b===null}))q[k]=(c,v)=>{st.f.push(x=>cumple(x[c],v));return q;};
  for(const k of ['order','limit','or'])q[k]=()=>q;for(const k of ['insert','update','delete'])q[k]=v=>{st.op=k;st.v=v;return q;};
  q.select=()=>q;q.maybeSingle=q.single=()=>{st.una=true;return q;};
  q.then=(a,b)=>Promise.resolve().then(()=>{
   const filas=m.tablas[t]??=[],si=filas.filter(x=>st.f.every(f=>f(x)));
   if(st.op==='select'){if(m.lecturasCaidas)return CORTE;return bien(st.una?structuredClone(si[0]??null):structuredClone(si));}
   m.llamadas.push([st.op,t,plano(st.v??null)]);
   return responder(()=>{if(st.op==='insert'){const xs=[].concat(st.v),unica=m.unica?.[t];
     if(unica&&xs.some(x=>filas.some(y=>unica.every(k=>String(x[k])===String(y[k])))))return {data:null,error:{code:'23505',message:'duplicate key value violates unique constraint'}};
     const nuevas=xs.map((x,i)=>({id:x.id||t+filas.length+i,...x}));filas.push(...nuevas);return bien(structuredClone(nuevas));}
    if(st.op==='update'){si.forEach(x=>Object.assign(x,st.v));return bien(structuredClone(si));}
    m.tablas[t]=filas.filter(x=>!si.includes(x));return bien(structuredClone(si));});
  }).then(a,b);return q;};
 m.sb={from,rpc:async(nombre,p)=>{m.llamadas.push([nombre,plano(p)]);return responder(()=>rpc(nombre,p,m));}};return m;
}
const RE=['rePuedeEscribir','reAbierta','reAccion','reLinea','reCerrada','reError','reLeerIds','reFechaHora','reObraNombre','reFilas','reResumen','reFila','reRefrescar','rePintarDetalle','reCargar','reActualizar','reYaCreada','crearReunionEntrega','marcarChequeEntregado','entregarSeleccionReunion','cancelarReunionEntrega','cerrarReunionEntrega','openReunionEntrega'];
function reunion(rpc){
 const cheques=['a','b','c'].map((id,i)=>({id,no_trab:i+1,nombre:'PERSONA '+id,obra_id:'A',semana:'S37',importe:100,num_cheque:'50'+i,consecutivo:'50'+i,estatus:'EXPEDIDO',contratista:'C',tipo_pago:'NOMINA'}));
 const m=mundo({cheques,bloques_cheques:[{id:'b37',obra_id:'A',semana:37}],reunion_bloques_cheques:[{reunion_id:'r',bloque_id:'b37'}],reunion_cheques_entrega:cheques.map(q=>({id:'l'+q.id,reunion_id:'r',cheque_id:q.id,activo:true,entregado:false,origen:'BLOQUE'})),
  reuniones_entrega_cheques:[{id:'r',estado:'PROGRAMADA',empresa_codigo:'E',fecha_hora:'2026-12-22T18:00:00Z',responsable:'R',lugar:''}]},rpc);
 const c=caja({EMPRESA_ACTIVA:'E',ctrlEstado:e=>e,ctrlAuditar:async()=>{},fetchAllRows:async f=>f(),confirm:()=>true});c.sb=m.sb;correr(c,tomar('12-bloques-entregas.js',RE));return {c,m};
}
const ultimo=c=>c.avisos.at(-1);
(async()=>{
 // 1. Reunión creada con respuesta perdida: se abre la que quedó, sin crear otra. Doble clic: un solo envío.
 {const {c,m}=reunion((n,p,x)=>{const id='n'+x.tablas.reuniones_entrega_cheques.length;x.tablas.reuniones_entrega_cheques.push({id,estado:'PROGRAMADA',empresa_codigo:p.p_empresa,fecha_hora:p.p_fecha_hora,responsable:p.p_responsable,lugar:p.p_lugar,notas:p.p_notas,creada_por_email:'prueba@ficticio.test'});p.p_bloques.forEach(b=>x.tablas.reunion_bloques_cheques.push({reunion_id:id,bloque_id:b}));return bien(id);});
  const abrir=()=>{c.$('modals').innerHTML='<input class="re-bloque" type="checkbox" value="b37" checked><input id="re-fecha" value="2026-12-23T10:00"><input id="re-resp" value="ANA"><input id="re-lugar" value="OFICINA"><input id="re-notas" value=""><button id="re-crear">Crear reunión</button>';c.document.querySelectorAll=s=>s==='.re-bloque:checked'?[{value:'b37'}]:[];};
  abrir();m.perder=[1];const p=correr(c,'crearReunionEntrega()');correr(c,'crearReunionEntrega()');await p;
  assert.equal(m.llamadas.filter(x=>x[0]==='reunion_crear_entrega').length,1);assert.equal(m.tablas.reuniones_entrega_cheques.length,2);assert.match(ultimo(c)[0],/Reunión programada/);assert.equal(c.window._REUNION_ENTREGA.reunion.id,'n1');
  abrir();m.caer=[2];c.$('re-lugar').value='OTRO LUGAR';await correr(c,'crearReunionEntrega()');assert.match(ultimo(c)[0],/No se creó la reunión/);assert.equal(m.tablas.reuniones_entrega_cheques.length,2);
  abrir();m.caer=[3];m.lecturasCaidas=true;await correr(c,'crearReunionEntrega()');assert.match(ultimo(c)[0],/no sabemos si la reunión quedó guardad/);}
 // 2. Entregas: lo que la reunión ya registró cuenta como hecho aunque se pierda la respuesta; si no se puede leer, no se afirma nada.
 const entrega=(n,p,x)=>{if(n==='reunion_marcar_entregados'){p.p_cheques.forEach(id=>{x.tablas.reunion_cheques_entrega.find(l=>l.cheque_id===id).entregado=true;x.tablas.cheques.find(q=>q.id===id).estatus='ENTREGADO';});return bien(p.p_cheques.map(cheque_id=>({cheque_id,entregado:true})));}
  if(n==='reunion_marcar_entregado'){x.tablas.reunion_cheques_entrega.find(l=>l.cheque_id===p.p_cheque).entregado=true;return bien(null);}
  if(n==='reunion_cancelar_entrega'){const r=x.tablas.reuniones_entrega_cheques[0];if(r.estado==='CANCELADA')return mal('No se puede cancelar la reunión');r.estado='CANCELADA';return bien(null);}return bien(null);};
 {const {c,m}=reunion(entrega);await correr(c,"openReunionEntrega('r')");c.window._REUNION_ENTREGA.sel=new Set(['a','b','c']);correr(c,'reRefrescar()');m.perder=[1];await correr(c,"entregarSeleccionReunion('r')");assert.match(ultimo(c)[0],/3 entregas registradas/);assert.equal(ultimo(c)[1],'ok');}
 {const {c,m}=reunion(entrega);await correr(c,"openReunionEntrega('r')");c.window._REUNION_ENTREGA.sel=new Set(['a','b']);correr(c,'reRefrescar()');m.perder=[1];m.lecturasCaidas=true;await correr(c,"entregarSeleccionReunion('r')");assert.doesNotMatch(c.avisos.map(a=>a[0]).join(' '),/conservan su estado|El cambio se guardó/);assert.match(c.avisos.map(a=>a[0]).join(' '),/De 2 no sabemos/);}
 {const {c,m}=reunion(entrega);await correr(c,"openReunionEntrega('r')");m.perder=[1];await correr(c,"marcarChequeEntregado('r','a')");assert.match(ultimo(c)[0],/Entrega de PERSONA a registrada/);}
 // 3. Cancelar: con la respuesta perdida queda hecho; un segundo intento sobre una ya cancelada tampoco dice que falló.
 {const {c,m}=reunion(entrega);await correr(c,"openReunionEntrega('r')");c.boton=c.document.createElement('button');m.perder=[1];await correr(c,"cancelarReunionEntrega('r',boton)");assert.match(ultimo(c)[0],/Reunión cancelada/);assert.equal(c.window._REUNION_ENTREGA.reunion.estado,'CANCELADA');
  await correr(c,"cancelarReunionEntrega('r',boton)");assert.equal(ultimo(c)[1],'ok');}
 // 4. Salto de folios: los propios no son de «otra persona».
 {const CF=['CF_MOTIVOS','CF_LEJANO','_cfNum','cfAnalizar','cfCargar','openControlFolios','_cfPad','cfRango','cfRender','justificarFolio','quitarFolioJust','cfMarcarContador','cfContador'];
  const m=mundo({folios_cheque:[]},(n,p,x)=>bien({folios:['500','504'].map(k=>({consecutivo:k,num_cheque:k})),justificados:structuredClone(x.tablas.folios_cheque)}));m.unica={folios_cheque:['obra_id','numero']};
  const c=caja();c.sb=m.sb;correr(c,tomar('16-control-pagos-folios.js',CF));await correr(c,"openControlFolios('A')");c.b=()=>c.document.querySelector('[onclick^="justificarFolio(501,"]');
  c.$('cf-mot-501').value='Folio dañado';m.perder=[2];m.lecturasCaidas=false;await correr(c,'justificarFolio(501,b())');assert.match(ultimo(c)[0],/3 folios justificados/);assert.equal(m.tablas.folios_cheque.length,3);assert.equal(c.window._CF.sin,0);
  m.tablas.folios_cheque.splice(0,3,{id:'z',obra_id:'A',numero:'502',motivo:'FOLIO DAÑADO',capturado_por:'otra@ficticio.test'});await correr(c,"openControlFolios('A')");
  c.window._CF.justificados=[];correr(c,"window._CF={...cfAnalizar(window._CF.folios,[]),obra:'A'};cfRender()");c.$('cf-mot-501').value='Folio dañado';await correr(c,'justificarFolio(501,b())');assert.match(ultimo(c)[0],/Otra persona ya justificó/);}
 // 5. Importe: guardado con respuesta perdida; y si no se pudo comprobar, el reintento reconoce el cambio propio.
 for(const lectura of [true,false]){
  const m=mundo({cheques:[{id:'q',obra_id:'A',importe:100,updated_at:'v1',nombre:'P',semana:'S31',tipo_pago:'FINIQUITO',estatus:'PENDIENTE',num_cheque:'',consecutivo:''}]},(n,p,x)=>{const q=x.tablas.cheques[0];if(q.updated_at!==p.p_version)return mal('El cheque cambió; vuelve a abrirlo antes de corregir');Object.assign(q,{importe:p.p_nuevo,updated_at:'v2'});return bien({...q});});
  const c=caja({CHEQUES:[{...m.tablas.cheques[0]}],textoError:e=>String(e?.message??e)});c.sb=m.sb;correr(c,tomar('19-cheques.js',['chqTrasError']));correr(c,modulo('50-cheques-importes.js'));
  correr(c,"openCorregirImporteCheque('q')");c.$('chqi-nuevo').value='110.25';c.$('chqi-motivo').value='Error de captura en importe';m.perder=[1];m.lecturasCaidas=!lectura;await correr(c,'guardarImporteCheque()');
  if(!lectura){assert.match(ultimo(c)[0],/no sabemos/);assert(c.$('chqi-guardar'),'conserva la ventana');m.lecturasCaidas=false;await correr(c,'guardarImporteCheque()');}
  assert.match(ultimo(c)[0],/Importe corregido a \$110\.25/);assert.equal(m.tablas.cheques[0].importe,110.25);}
 // 6. Operaciones del cheque: se repiten una vez con la misma identidad; un rechazo del servidor se dice tal cual.
 {const c=caja(),ops=[];correr(c,modulo('89-cheques-preregistro.js'));let k=0;const s=r=>c.window.PLATINUM_CHEQUES_PRERREGISTRO.crearServicio({uuid:()=>'op'+(++k),rpc:async(n,p)=>{ops.push(p.p_datos.operacion_id);return r(ops.length);}});
  const ok=bien({estado:'ENTREGADO',cheque:{id:'q',version:'v2',estatus:'ENTREGADO'}}),q={id:'q',version:'v1'};
  assert.equal((await s(n=>n===1?CORTE:ok).entregar(q,'2026-12-22')).estatus,'ENTREGADO');assert.deepEqual(ops,['op1','op1']);
  ops.length=0;await assert.rejects(s(()=>CORTE).entregar(q,'2026-12-22'),e=>e.sinRespuesta===true);assert.equal(ops.length,2,'sólo un reintento automático');
  ops.length=0;await assert.rejects(s(()=>mal('Sin permiso')).entregar(q,'2026-12-22'),e=>e.sinRespuesta===false&&/Sin permiso/.test(e.message));assert.equal(ops.length,1,'una respuesta del servidor no se repite');
  // Con la respuesta perdida se relee el cheque: hecho, no hecho o sin comprobar.
  const m=mundo({cheques:[{id:'q',estatus:'ENTREGADO'}]});c.sb=m.sb;correr(c,tomar('19-cheques.js',['chqTrasError']));const tras=(e,est)=>{c.e=e;return correr(c,`chqTrasError(e,'q',x=>x.estatus==='${est}','No se marcó: ','la entrega')`);},corte=Object.assign(Error('No hay conexión con el servidor.'),{sinRespuesta:true});
  assert.equal((await tras(corte,'ENTREGADO')).q.id,'q');assert.match((await tras(corte,'EXPEDIDO')).texto,/^No se guardó porque se cortó/);assert.equal((await tras(Error('Falta la fecha'),'ENTREGADO')).texto,'No se marcó: Falta la fecha');
  assert.equal((await tras(Object.assign(Error('No se marcó: versión anterior'),{releer:true}),'EXPEDIDO')).texto,'No se marcó: versión anterior','sin repetir el prefijo');m.lecturasCaidas=true;assert.match((await tras(corte,'ENTREGADO')).texto,/no sabemos si la entrega/);}
 // 7. Reparto de utilidades: el guardado propio no se atribuye a otra persona y el importe corregido sí queda.
 {const g={v:null},m=mundo({},(n,p)=>{const d=p.p_datos;if(p.p_accion==='ABRIR')return bien({guardado:structuredClone(g.v)});if((g.v?.revision||0)!==d.revision)return mal('Otra persona guardó este reparto mientras lo revisabas: vuelve a abrirlo');g.v={revision:d.revision+1,utilidad:d.utilidad,no_reclamada:d.no_reclamada,personas:d.personas,repartido:10};return bien({revision:g.v.revision,repartido:10,utilidad:d.utilidad});});
  const c=caja({CFGEMP:{},textoError:e=>String(e?.message??e),renderAnualView(){},razonSocialEmpresa:e=>e,ptuPintarFilas(){},ptuDatos:()=>[{id:'w',incluir:true,final:10}]});c.sb=m.sb;correr(c,tomar('26-prestaciones-anuales.js',['ptuServidor','ptuFirma','ptuGuardar']));
  c.$('modals').innerHTML='<button id="ptu-guardar">Guardar</button>';c.window._PTU={anio:2025,empresa:'E',calc:{},utilidad:100,noReclamada:0,info:{guardado:null},filas:[]};
  m.perder=[1];assert.equal(await correr(c,'ptuGuardar()'),true);assert.match(ultimo(c)[0],/guardada \(revisión 1\)/);
  c.window._PTU.utilidad=200;m.perder=[3];m.caer=[4];assert.equal(await correr(c,'ptuGuardar()'),false,'ABRIR también falló');assert.match(ultimo(c)[0],/no sabemos/);assert.equal(g.v.revision,2);
  c.window._PTU.utilidad=300;assert.equal(await correr(c,'ptuGuardar()'),true);assert.equal(g.v.utilidad,300,'queda lo último');assert.equal(g.v.revision,3);
  g.v={...g.v,revision:9,utilidad:5};assert.equal(await correr(c,'ptuGuardar()'),false);assert.match(ultimo(c)[0],/Otra persona guardó/);}
 // 8. Pagos del sábado: se repite una vez con la misma clave; un segundo clic avisa; el aviso dice de qué semana son.
 {let soltar;const c=caja({setInterval:()=>0,clearInterval(){},confirm:()=>true,prompt:()=>'CREAR CHEQUES CONFIRMADOS'}),claves=[];let n=0;
  const fila={trabajador_id:'w1',numero:1,nombre:'P',importe:100,estado:'ELEGIBLE_CONFIRMACION'},datos={PERMISOS:{confirmar:true},AVISO:{},PROPUESTA:{filas:[fila],total:1,pagina:0,por_pagina:50,huella:'h',habilitado:true,resumen:{}}};
  c.sb={rpc:async(x,p)=>{if(p.p_accion!=='CREAR')return bien(datos[p.p_accion]);claves.push(p.p_datos.clave_idempotencia);n++;if(n===1){await new Promise(r=>soltar=r);return CORTE;}return bien({creados:1});}};
  correr(c,leer('platinum-pagos-sabado.js'));const S=c.window.PLATINUM_PAGOS_SABADO;S.configure({context:()=>({sb:c.sb,obra:c.OBRA,empresaNombre:'E'}),$:c.$,esc:c.esc,money:c.money,table:(h,f)=>'<table>'+f.map(x=>x.cells?.join('')??x).join('')+'</table>',modal:c.modal,close:c.closeModal,toast:c.toast,week:()=>39,reload:async()=>{},onChange(){},banner(){}});
  await S.abrir(39);S.seleccionar('w1',true);c.$('pago-sabado-reason').value='Sin cuenta bancaria registrada';const p=S.confirmar();await settle();
  assert.equal(c.$('pago-sabado-confirmar').disabled,true);assert.equal(c.$('pago-sabado-confirmar').textContent,'Guardando…');await S.confirmar();assert.match(ultimo(c)[0],/Todavía se está guardando/);soltar();await p;
  assert.equal(claves.length,2);assert.equal(claves[0],claves[1]);const aviso=c.avisos.find(a=>/confirmado/.test(a[0]));assert.match(aviso[0],/1 cheque pendiente de S39 confirmado\./);}
 console.log('OK cheques con la respuesta perdida');
})().catch(e=>{console.error(e);process.exit(1);});
