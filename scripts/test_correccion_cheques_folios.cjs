// Folios por centro, propuesta del siguiente, expedición y entrega de varios cheques. Código real de 16, 89 y 63 con datos ficticios.
const {tomar,caja,base,correr,modulo,plano,settle,assert}=require('./soporte_correccion_cheques.cjs');
const CF=['CF_MOTIVOS','CF_LEJANO','_cfNum','cfAnalizar','cfCargar','openControlFolios','_cfPad','cfRango','cfRender','justificarFolio','cfMarcarContador','cfContador','cfSiguiente'];
(async()=>{
 // 1. Saltos por rango, cancelados y papelera cuentan como usados; un motivo cubre el rango completo.
 {const c=caja(),folios=[['00100','EXPEDIDO'],['00101','CANCELADO'],['00105','PENDIENTE'],['00110','ENTREGADO']].map(([consecutivo,estatus],i)=>({consecutivo,num_cheque:String(Number(consecutivo)+400),estatus,nombre:'P'+i}));
  c.sb=base(st=>st.op==='rpc'?{data:{folios,justificados:[{id:'j1',numero:'107',motivo:'DAÑADO',obra_id:'A'}]},error:null}:st.op==='insert'?{data:st.valor.map((v,i)=>({id:'n'+i,...v})),error:null}:{data:[],error:null});
  correr(c,tomar('16-control-pagos-folios.js',CF));await correr(c,"openControlFolios('A')");
  assert.deepEqual(c.sb.rpcs[0],['cheques_folios_centro',{p_obra:'A'}],'el control es del centro pedido');
  const r=c.window._CF;assert.deepEqual(plano(r.rangos.map(x=>[x.desde,x.hasta,!!x.j])),[[102,104,false],[106,106,false],[107,107,true],[108,109,false]]);assert.equal(r.sin,6);assert.equal(r.con,1);
  assert(/00102 – 00104/.test(c.$('cf-out').textContent)&&/hay 4 folios usados/.test(c.$('cf-out').textContent.replace(/\s+/g,' ')),'el rango se ve con los ceros del folio');
  assert.deepEqual(plano(correr(c,'cfSiguiente(window._CF)')),{numero:'511',consecutivo:'00111'},'siguiente libre con los mismos ceros');
  c.$('cf-mot-102').value='Folio dañado';await correr(c,'justificarFolio(102,document.querySelector(\'[onclick^="justificarFolio(102,"]\'))');
  const ins=c.sb.reg.find(x=>x.op==='insert');assert.deepEqual(plano(ins.valor.map(v=>[v.numero,v.obra_id])),[['102','A'],['103','A'],['104','A']],'un motivo para todo el rango, en su centro');assert.equal(c.window._CF.sin,3);}
 // 2. Si la lectura falla no se da por bueno.
 {const c=caja();c.document.body.insertAdjacentHTML('beforeend','<button id="gq-folios" hidden></button>');c.sb=base(()=>({data:null,error:{message:'sin conexión'}}));correr(c,tomar('16-control-pagos-folios.js',CF));
  await correr(c,"openControlFolios('A')");assert(/No se pudo verificar/.test(c.$('cf-out').textContent)&&!/Sin saltos/.test(c.$('cf-out').textContent));
  await correr(c,'cfContador()');assert.equal(c.$('gq-folios').textContent,'Folios sin verificar');}
 // 3. Un consecutivo aislado y lejano no arrastra la propuesta; motivo sin confirmar de la base no se anuncia.
 {const c=caja();c.sb=base(st=>st.op==='rpc'?{data:{folios:['1','2','4','900000'].map(x=>({consecutivo:x,num_cheque:x})),justificados:[]},error:null}:{data:[],error:null});correr(c,tomar('16-control-pagos-folios.js',CF));
  await correr(c,"openControlFolios('A')");assert.equal(correr(c,'cfSiguiente(window._CF)').consecutivo,'5');c.$('cf-mot-3').value='Folio dañado';await correr(c,'justificarFolio(3,document.querySelector(\'[onclick^="justificarFolio(3,"]\'))');
  assert(/No se guardó/.test(c.avisos.at(-1)[0]),'cero filas guardadas no es un motivo guardado');}
 // 4. Expedir y entregar varios: folios de corrido, se saltan los ocupados y un rechazo no detiene a los demás.
 {const c=caja({VIEW:'conciliador',CSS:{escape:String},crypto:{randomUUID:()=>'op'},renderChqStats(){},IntersectionObserver:undefined,fechaMexico:()=>'2026-12-22',innerWidth:1300,innerHeight:700});
  c.document.body.insertAdjacentHTML('beforeend','<section id="cs-gestion"><div id="gestion"></div></section>');
  const lista=['PENDIENTE','PENDIENTE','PENDIENTE','EXPEDIDO','EXPEDIDO'].map((estatus,i)=>({id:'q'+i,version:'v1',obra_id:'A',obra:'CENTRO A',contratista:'C',trabajador_id:'w'+i,no_trab:10-i,nombre:'PERSONA '+i,semana:38,concepto:'NOMINA',importe:100+i,estatus,num_cheque:estatus==='EXPEDIDO'?'70'+i:null,consecutivo:estatus==='EXPEDIDO'?'70'+i:null,
   puede:{capturar:estatus==='PENDIENTE',expedir:false,entregar:estatus==='EXPEDIDO',cancelar:true,reponer:true,eliminar:false},motivo_bloqueo:{}}));
  const ops=[];c.sb={rpc:async(n,p)=>{const d=p.p_datos||{};
   if(n==='control_cheques_listar'){const f=lista.filter(q=>!d.estatus||d.estatus.includes(q.estatus));return {data:{filas:structuredClone(f),total:f.length,conteos:{},pagina:0,por_pagina:200}};}
   if(n==='cheques_folios_centro')return {data:{folios:[{consecutivo:'703',num_cheque:'703',nombre:'PERSONA 3'},{consecutivo:'704',num_cheque:'704',nombre:'PERSONA 4'},{consecutivo:'706',num_cheque:'706',nombre:'AGUINALDO X'}],justificados:[]}};
   if(n==='control_cheque_operar'){ops.push([p.p_accion,d.cheque_id,d.num_cheque??null,d.consecutivo??null,d.fecha_entrega??null]);const q=lista.find(x=>x.id===d.cheque_id);
    if(d.cheque_id==='q1')return {error:{message:'El importe no coincide con el NOI'}};
    if(p.p_accion==='CAPTURAR_FOLIOS')Object.assign(q,{num_cheque:d.num_cheque,consecutivo:d.consecutivo,estatus:'EXPEDIDO'});if(p.p_accion==='ENTREGAR')q.estatus='ENTREGADO';
    return {data:{estado:'OK',expedido:p.p_accion==='CAPTURAR_FOLIOS',cheque:{...q,updated_at:'v2',tipo_pago:'NOMINA'}}};}
   return {data:null,error:{message:'no prevista '+n}};}};
  correr(c,tomar('16-control-pagos-folios.js',CF));correr(c,tomar('19-cheques.js',['chqTrasError','chqIncorporar']));correr(c,modulo('89-cheques-preregistro.js'));correr(c,modulo('63-gestion-cheques.js'));
  await c.window.PLATINUM_GESTION_CHEQUES.montar('gestion');await settle();
  c.document.querySelector('[data-gq="folios-lote"]').click();await settle(20);
  assert.equal(c.$('gl-num').value,'707','propone el siguiente folio libre');c.$('gl-num').value='705';c.$('gl-con').value='705';
  const todos=c.$('gl-todos');todos.checked=true;c.$('gq-lote').onchange({target:todos});
  const celdas=[...c.document.querySelectorAll('#gl-tb tr')].map(t=>[t.dataset.gl,t.querySelectorAll('td')[4].textContent]);
  assert.deepEqual(celdas,[['q2','705'],['q1','707'],['q0','708']],'de corrido por número de trabajador, saltando el 706 ya usado');assert(/Se saltan 1 folio/.test(c.$('gl-resumen').textContent));
  await c.$('gl-guardar').onclick();await settle(20);
  assert.equal(c.preguntas.length,1,'una sola confirmación');assert.deepEqual(ops.map(o=>o.slice(0,4)),[['CAPTURAR_FOLIOS','q2','705','705'],['CAPTURAR_FOLIOS','q1','707','707'],['CAPTURAR_FOLIOS','q0','708','708']]);
  assert(/2 cheque\(s\) expedidos/.test(c.$('gl-resumen').textContent)&&/1 no se guardó:/.test(c.$('gl-resumen').textContent)&&/no coincide con el NOI/.test(c.$('gl-tb').textContent),'el rechazo queda explicado en su renglón');
  c.closeModal();ops.length=0;c.preguntas.length=0;c.document.querySelector('[data-gq="entrega-lote"]').click();await settle(20);
  const t2=c.$('gl-todos');t2.checked=true;c.$('gq-lote').onchange({target:t2});await c.$('gl-guardar').onclick();await settle(20);
  assert.equal(c.preguntas.length,1);assert.equal(ops.length,2);assert(ops.every(o=>o[0]==='ENTREGAR'&&o[4]==='2026-12-22'),'todas con la misma fecha: '+JSON.stringify(ops));}
 console.log('OK folios por centro, siguiente folio y expedición/entrega de varios cheques');
})().catch(e=>{console.error(e);process.exit(1);});
