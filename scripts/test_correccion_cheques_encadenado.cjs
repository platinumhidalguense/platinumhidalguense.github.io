/* Crear cheques → capturar sus folios → programar su entrega sin volver a buscar a las mismas personas, con todas las confirmaciones.
   Código real de 12, 16, 19, 63, 89 y de la revisión del sábado con datos ficticios. */
const {tomar,caja,correr,leer,modulo,plano,settle,assert}=require('./soporte_correccion_cheques.cjs');
const CF=['CF_MOTIVOS','CF_LEJANO','_cfNum','cfAnalizar','cfCargar','_cfPad','cfSiguiente'],texto=n=>n.textContent.replace(/\s+/g,' ').trim();
/* Centro con cheques pendientes de S38 (uno de finiquito) y S39, sin la lista de Cheques abierta. */
function centro(semanaPago=39){
 const c=caja({VIEW:'cierre',CSS:{escape:String},crypto:{randomUUID:()=>'op'},fechaMexico:()=>'2026-12-27'}),ops=[],consultas=[];
 const lista=[['w1',38,'NOMINA'],['w2',38,'FINIQUITO'],['w1',39,'NOMINA'],['w2',39,'NOMINA'],['w3',39,'NOMINA'],['w3',39,'FINIQUITO']].map(([trabajador_id,semana,concepto],i)=>({id:'q'+i,version:'v1',obra_id:'A',obra:'CENTRO A',contratista:'C',trabajador_id,no_trab:i+1,nombre:'PERSONA '+i,semana,concepto,importe:100+i,estatus:'PENDIENTE',num_cheque:'',consecutivo:'',
  puede:{capturar:true,expedir:false,entregar:false,cancelar:true,reponer:true,eliminar:false},motivo_bloqueo:{}}));
 c.sb={rpc:async(n,p)=>{const d=p.p_datos||{};
  if(n==='control_cheques_listar'){consultas.push(d.semana??null);const f=lista.filter(q=>d.estatus.includes(q.estatus)&&(!d.semana||q.semana===d.semana));return {data:{filas:structuredClone(f),total:f.length,conteos:{},pagina:0,por_pagina:200}};}
  if(n==='cheques_folios_centro')return {data:{folios:[{consecutivo:'500',num_cheque:'500'}],justificados:[]}};
  if(n==='control_cheque_operar'){ops.push([d.cheque_id,d.num_cheque]);const q=lista.find(x=>x.id===d.cheque_id);Object.assign(q,{num_cheque:d.num_cheque,consecutivo:d.consecutivo,estatus:'EXPEDIDO'});return {data:{estado:'OK',expedido:true,cheque:{...q,updated_at:'v2',tipo_pago:'NOMINA'}}};}
  return {data:null,error:{message:'no prevista '+n}};}};
 c.CHEQUES=structuredClone(lista);c.window.PLATINUM_CONCILIADOR={semanaPago:()=>semanaPago};
 correr(c,tomar('16-control-pagos-folios.js',CF));correr(c,tomar('19-cheques.js',['chqTrasError','chqIncorporar']));correr(c,modulo('89-cheques-preregistro.js'));correr(c,modulo('63-gestion-cheques.js'));
 const G=c.window.PLATINUM_GESTION_CHEQUES,marcados=()=>[...c.document.querySelectorAll('.gl-sel')].filter(x=>x.hasAttribute('checked')).map(x=>x.closest('tr').dataset.gl),
  todos=()=>{const t=c.$('gl-todos');t.checked=true;c.$('gq-lote').onchange({target:t});},pulsar=async s=>{const b=c.document.querySelector(s);await c.$('gq-lote').onclick({target:b});await settle(20);};
 return {c,G,ops,consultas,lista,marcados,todos,pulsar};
}
(async()=>{
 // 1. «Capturar folios de estos»: la ventana abre con esas personas y esa semana, sin sus finiquitos ni otras semanas; se confirma y ofrece la entrega.
 {const {c,G,ops,marcados,pulsar}=centro();assert.equal(typeof G.foliosLote,'function','la ventana de folios se abre sin la lista de Cheques');
  const reuniones=[];c.openNuevaReunionEntrega=o=>reuniones.push(plano(o));
  await G.foliosLote({semana:39,trabajadores:['w1','w3']});await settle(20);assert.equal(c.$('gl-semana').value,'39');assert.deepEqual(marcados(),['q2','q4']);assert.equal(ops.length,0,'abrir no guarda nada');
  c.responde=false;await c.$('gl-guardar').onclick();assert.equal(ops.length,0,'sin confirmar no se expide');assert.match(c.preguntas[0],/¿Expedir 2 cheque\(s\) de S39 por \$206\.00\?/);assert.match(c.preguntas[0],/501 al 502/);assert.match(c.preguntas[0],/EXPEDIDO y contará como pagado/);
  c.responde=true;await c.$('gl-guardar').onclick();await settle(20);assert.deepEqual(ops,[['q2','501'],['q4','502']]);assert.match(texto(c.$('gl-resumen')),/2 cheque\(s\) expedidos/);
  assert.equal(texto(c.document.querySelector('[data-gl-seguir]')),'Programar la entrega de S39');assert.equal(reuniones.length,0,'la reunión no se crea sola');await pulsar('[data-gl-seguir]');assert.deepEqual(reuniones,[{semanas:[39]}]);}
 {const {c,G,lista,marcados}=centro();lista[4].estatus='EXPEDIDO';await G.foliosLote({semana:39,trabajadores:['w1','w3']});await settle(20);assert.deepEqual(marcados(),['q2']);assert.match(texto(c.$('gl-resumen')),/1 de los recién creados ya no aparece/,'dice si alguno ya no está pendiente');}
 // 1b. Expedir en tandas sin cerrar la ventana: la segunda sigue después de la primera y el que no se guardó conserva el folio que tenía.
 {const {c,G,ops,todos,lista}=centro(),marcar=(...ids)=>{for(const x of c.document.querySelectorAll('.gl-sel')){x.checked=ids.includes(x.closest('tr').dataset.gl);if(x.checked)c.$('gq-lote').onchange({target:x});}};
  await G.foliosLote({semana:39});await settle(20);marcar('q2');await c.$('gl-guardar').onclick();await settle(20);assert.deepEqual(ops,[['q2','501']]);assert.deepEqual([c.$('gl-num').value,c.$('gl-con').value],['502','502'],'propone el folio que sigue');
  const rpc=c.sb.rpc;let falla=true;c.sb.rpc=async(n,p)=>n==='control_cheque_operar'&&p.p_datos.cheque_id==='q3'&&falla?(falla=false,{data:null,error:{message:'El importe no coincide con NOI'}}):rpc(n,p);
  marcar('q3','q4');await c.$('gl-guardar').onclick();await settle(20);assert.deepEqual(ops,[['q2','501'],['q4','503']]);assert.equal(c.$('gl-num').value,'502','el que faltó conserva su folio');assert.match(texto(c.$('gl-resumen')),/1 no se guardó: el motivo está en su renglón/);
  marcar('q3','q5');assert.match(texto(c.$('gl-resumen')),/Se saltan 1 folio\(s\) ya usados: 503/);await c.$('gl-guardar').onclick();await settle(20);assert.deepEqual(ops.slice(2),[['q3','502'],['q5','504']]);assert.equal(new Set(lista.filter(q=>q.num_cheque).map(q=>q.num_cheque)).size,4,'ningún folio repetido');}
 // 2. Abre en la semana de pago; al ver todas, el resumen y la confirmación dicen qué semanas y finiquitos se juntan.
 {const {c,G,ops,consultas,todos,pulsar}=centro();await G.foliosLote();await settle(20);assert.deepEqual(consultas,[39],'propone la semana de pago');assert.equal(c.$('gl-semana').value,'39');
  await pulsar('[data-gl-todas]');assert.deepEqual(consultas,[39,null]);assert.equal(c.$('gl-semana').value,'');todos();assert.match(texto(c.$('gl-resumen')),/S38: 2 · S39: 4 · 2 finiquitos/);
  c.responde=false;await c.$('gl-guardar').onclick();assert.match(c.preguntas[0],/REVISA lo que elegiste: S38: 2 · S39: 4 · 2 finiquitos/);assert.equal(ops.length,0);}
 // 2b. Un solo finiquito no es mezcla: la pregunta dice qué es, sin el aviso de revisar.
 {const {c,G,ops}=centro();await G.foliosLote({semana:38});await settle(20);for(const x of c.document.querySelectorAll('.gl-sel')){x.checked=x.closest('tr').dataset.gl==='q1';if(x.checked)c.$('gq-lote').onchange({target:x});}
  c.responde=false;await c.$('gl-guardar').onclick();assert.match(c.preguntas[0],/¿Expedir 1 cheque\(s\) de finiquito de S38 por \$101\.00\?/);assert(!/REVISA/.test(c.preguntas[0]));assert.equal(ops.length,0);}
 // 3. Si en la semana propuesta no hay ninguno se muestran todas y se dice; una semana escrita por la persona se respeta.
 {const {c,G,consultas}=centro(40);await G.foliosLote();await settle(20);assert.deepEqual(consultas,[40,null]);assert.match(texto(c.$('gl-resumen')),/No hay cheques pendientes sin folio en S40: se muestran todas las semanas/);assert.equal(c.document.querySelectorAll('.gl-sel').length,6);}
 {const {c,G,consultas}=centro();await G.foliosLote({semana:30});await settle(20);assert.deepEqual(consultas,[30]);assert.match(texto(c.$('gl-tb')),/No hay cheques pendientes sin folio en esa semana/);}
 {const {c,G}=centro();c.edita=false;assert.throws(()=>G.foliosLote({semana:39}),/consulta/,'quien sólo consulta no captura folios');}
 // 4. Revisión del sábado: motivo frecuente sin borrar lo escrito, la frase se sigue pidiendo y al terminar se ofrecen los folios de esas personas.
 {const c=caja({crypto:{randomUUID:()=>'k'},setInterval:()=>0,clearInterval(){}}),llamadas=[],abiertas=[];let frase='';correr(c,modulo('89-cheques-preregistro.js'));correr(c,leer('platinum-pagos-sabado.js'));
  c.prompt=()=>frase;c.window.PLATINUM_GESTION_CHEQUES={foliosLote:o=>abiertas.push(plano(o)),refrescar(){}};
  c.sb={rpc:async(n,p)=>{llamadas.push([p.p_accion,plano(p.p_datos)]);
   if(p.p_accion==='PERMISOS')return {data:{confirmar:true,retirar:false,transferencia:false}};if(p.p_accion==='CREAR')return {data:{creados:2}};
   return {data:{huella:'h'+llamadas.length,habilitado:true,resumen:{},total:3,pagina:0,por_pagina:100,filas:['w1','w2','w3'].map((id,i)=>({trabajador_id:id,numero:i+1,nombre:'P'+i,importe:100,estado:'ELEGIBLE_CONFIRMACION'}))}};}};
  const S=c.window.PLATINUM_PAGOS_SABADO;S.configure({context:()=>({sb:c.sb,obra:c.OBRA,empresaNombre:'E'}),$:c.$,esc:c.esc,money:c.money,table:(h,r)=>`<table>${r.join('')}</table>`,modal:c.modal,close:c.closeModal,toast:c.toast,week:()=>39,reload:async()=>{},onChange(){},banner(){}});
  await S.abrir(39);assert(!c.$('pago-sabado-creados'));S.seleccionar('w1',true);S.seleccionar('w3',true);
  assert.equal(typeof S.motivoFrecuente,'function','hay motivos frecuentes');c.$('pago-sabado-reason').value='Revisado con el residente';S.motivoFrecuente(0);S.motivoFrecuente(0);assert.equal(c.$('pago-sabado-reason').value,'Revisado con el residente; Sin cuenta bancaria registrada');
  await S.confirmar();assert.equal(llamadas.filter(x=>x[0]==='CREAR').length,0,'sin la frase no se crea nada');
  frase='CREAR CHEQUES CONFIRMADOS';await S.confirmar();assert.deepEqual(llamadas.find(x=>x[0]==='CREAR')[1].ids,['w1','w3']);
  assert.match(texto(c.$('pago-sabado-creados')),/2 cheques pendientes de S39 creados/);assert.match(texto(c.$('pago-sabado-folios')),/Capturar folios de estos 2/);assert.equal(abiertas.length,0);
  await S.folios();assert.deepEqual(abiertas,[{semana:39,trabajadores:['w1','w3']}]);assert(!c.$('pago-sabado-body'),'la revisión se cierra al pasar a los folios');}
 // 5. Desde el renglón de una persona la obligación se revisa sola; crear sigue pidiendo motivo, casilla y botón.
 {const c=caja({crypto:{randomUUID:()=>'k'}}),pasos=[];c.WORKERS=[{id:'w1',obra_id:'A',no_trab:1,nombre:'P1'}];correr(c,modulo('89-cheques-preregistro.js'));
  c.sb={rpc:async(n,p)=>{pasos.push(p.p_accion);return {data:p.p_accion==='PREPARAR'?{huella:'h',resumen:{importe:100,obligacion:{id:'o',importe:100,saldo:100},bloqueos:[]}}:{estado:'CREADO',cheque:{id:'q',estatus:'PENDIENTE',obra_id:'A',trabajador_id:'w1',importe:100}}};}};
  const P=c.window.PLATINUM_CHEQUES_PRERREGISTRO,espera=()=>new Promise(r=>setTimeout(r,15));
  P.crear({obra_id:'A',semana:39});await espera();assert.deepEqual(pasos,[],'sin persona elegida no consulta');
  P.crear({obra_id:'A',semana:39,trabajador_id:'w1'});await espera();assert.deepEqual(pasos,['PREPARAR'],'la obligación se revisa sola');assert.match(texto(c.$('cpr-resumen')),/Resumen para confirmar/);
  assert(!c.$('cpr-motivo').value,'el motivo no se llena solo');assert(c.document.querySelectorAll('#cpr-motivos option').length>=3);
  await c.$('cpr-confirmar').onclick();assert.match(c.$('cpr-error').textContent,/motivo de al menos 10/);c.$('cpr-motivo').value='Cuenta en trámite';await c.$('cpr-confirmar').onclick();assert.match(c.$('cpr-error').textContent,/Confirma que revisaste/);assert.deepEqual(pasos,['PREPARAR'],'nada se crea sin motivo ni casilla');}
 // 6. Programar la entrega: marca la semana recién expedida, dice cuántos faltan de expedir y propone el lugar y responsable de la última reunión.
 {const RE=['rePuedeEscribir','reError','reObraNombre','reFechaHora','openReunionesEntrega','openNuevaReunionEntrega'],bien=data=>({data,error:null});
  const tablas={bloques_cheques:[{id:'b40',obra_id:'A',semana:40},{id:'b39',obra_id:'A',semana:39}],reunion_cheques_entrega:[],reuniones_entrega_cheques:[{id:'r',empresa_codigo:'E',lugar:'CASETA',responsable:'RESIDENTE',estado:'CERRADA',fecha_hora:'2026-12-20T18:00:00Z'}],
   cheques:[['q1',40,'EXPEDIDO'],['q2',39,'EXPEDIDO'],['q3',39,'PENDIENTE']].map(([id,semana,estatus])=>({id,obra_id:'A',semana:'S'+semana,estatus,importe:100}))};
  const c=caja({EMPRESA_ACTIVA:'E',ctrlEstado:e=>e,obrasEmpresa:()=>[{id:'A'}],fetchAllRows:async f=>f(),reAhoraLocal:()=>'2026-12-27T21:00'});
  c.sb={from:t=>{const q={};for(const k of ['select','eq','in','or','order','limit'])q[k]=()=>q;q.then=(a,b)=>Promise.resolve(bien(structuredClone(tablas[t]||[]))).then(a,b);return q;}};correr(c,tomar('12-bloques-entregas.js',RE));
  const marcadas=()=>[...c.document.querySelectorAll('.re-bloque')].filter(x=>x.hasAttribute('checked')).map(x=>x.getAttribute('value'));
  await correr(c,'openNuevaReunionEntrega({semanas:[39]})');assert.deepEqual(marcadas(),['b39'],'marca la semana recién expedida, no la más nueva');assert.match(texto(c.$('modals')),/2 cheque\(s\) disponibles \(1 sin expedir\)/);
  assert.equal(c.$('re-lugar').getAttribute('value'),'CASETA');assert.equal(c.$('re-resp').getAttribute('value'),'RESIDENTE');assert.match(texto(c.$('modals')),/última reunión/,'dice de dónde salen');
  c.closeModal();await correr(c,'openNuevaReunionEntrega()');assert.deepEqual(marcadas(),['b40'],'abierta a mano sigue proponiendo la más nueva');
  c.closeModal();tablas.reunion_cheques_entrega=[{id:'l2',cheque_id:'q2'},{id:'l3',cheque_id:'q3'}];await correr(c,'openNuevaReunionEntrega({semanas:[39]})');assert(!c.$('re-crear'),'esos cheques ya tienen reunión: no ofrece otra');assert.match(c.avisos.at(-1)[0],/ya están en una reunión de entrega/);}
 console.log('OK cheques: crear, folios y entrega encadenados');
})().catch(e=>{console.error(e);process.exit(1);});
