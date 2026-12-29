// Reuniones de entrega (varios a la vez, sin presentarse, cierre con pendientes) y totales del Excel y del acta. Código real de 12 y 19.
const {tomar,caja,base,correr,plano,settle,assert}=require('./soporte_correccion_cheques.cjs');
const RE=['rePuedeEscribir','reAbierta','reAccion','reLinea','reCerrada','reError','reFechaHora','reObraNombre','reFilas','reResumen','reFila','reRefrescar','reBuscar','reSeleccionar','reSeleccionarTodos','rePintarDetalle','entregarSeleccionReunion','RE_MOTIVOS','reMotivoHtml','reMotivo','openLiberarChequesReunion','liberarChequesReunion','openCerrarConPendientes','cerrarConPendientes','exportReunionEntrega'];
const ST=new Proxy({},{get:(_,k)=>String(k)});
const cheque=(id,n,x={})=>({id,no_trab:n,nombre:'PERSONA '+id,obra_id:'A',semana:'S37',importe:100*n,num_cheque:'50'+n,consecutivo:'50'+n,estatus:'EXPEDIDO',contratista:'C',tipo_pago:'NOMINA',...x});
function preparar(respuesta){
 const hojas=[],c=caja({ST,ctrlEstado:e=>e,ctrlAuditar:async()=>{},buildSheet:rows=>(hojas.push(rows),{}),dl(){},XLSX:{utils:{encode_range:()=>'',book_new:()=>({}),book_append_sheet(){}}}});c.hojas=hojas;c.reActualizar=async()=>{};c.sb=base(respuesta);
 correr(c,tomar('12-bloques-entregas.js',RE));
 const cheques=[cheque('d',4),cheque('a',1),cheque('b',2),cheque('c',3),cheque('x',5,{estatus:'CANCELADO'}),cheque('l',6),cheque('p',7,{estatus:'PENDIENTE',num_cheque:null,consecutivo:null})];
 const lineas=cheques.map(q=>({cheque_id:q.id,activo:q.id!=='l',entregado:q.id==='d',origen:'SEMANA',observaciones:q.id==='l'?'No se presentó':null}));
 c.window._REUNION_ENTREGA={reunion:{id:'r',estado:'EN_CURSO',empresa_codigo:'E',fecha_hora:'2026-12-22T18:00:00Z',responsable:'R'},cheques,lineas};
 correr(c,'rePintarDetalle()');return c;
}
(async()=>{
 // 1. Un cancelado o liberado ya no detiene el cierre, y la lista va por consecutivo.
 {const c=preparar(),z=plano(correr(c,'(()=>{const z=reResumen(reFilas(window._REUNION_ENTREGA));return [z.entregados.length,z.expedidos.length,z.sinExpedir,z.liberados.length,z.cancelados.length,z.montoEntregado,z.montoPorEntregar]})()'));
  assert.deepEqual(z,[1,3,1,1,1,400,1300]);
  assert.deepEqual([...c.document.querySelectorAll('#re-tb tr')].map(t=>t.dataset.reCheque),['a','b','c','d','x','l','p'],'por semana y consecutivo; sin folio al final');}
 // 2. Varios con una confirmación y un envío; el que falla queda con su motivo.
 {const c=preparar(st=>({data:st.p.p_cheques.map(id=>({cheque_id:id,entregado:id!=='b',motivo:id==='b'?'El cheque cambió de estado':null})),error:null}));
  correr(c,'reSeleccionarTodos(true)');await correr(c,"entregarSeleccionReunion('r')");
  assert.equal(c.preguntas.length,1);assert.deepEqual(c.sb.rpcs,[['reunion_marcar_entregados',{p_reunion:'r',p_cheques:['a','b','c']}]]);
  assert(/Se entregaron 2 de 3/.test(c.avisos.at(-1)[0])&&c.avisos.at(-1)[1]==='err');correr(c,'reRefrescar()');assert(/El cheque cambió de estado/.test(c.$('re-tb').textContent));}
 // 3. «No se presentaron» y «Cerrar con pendientes» llevan motivo; sin él no llegan al servidor.
 {const c=preparar(()=>({data:2,error:null}));correr(c,"openLiberarChequesReunion('r',['a','b'])");await correr(c,"liberarChequesReunion('r')");
  assert.deepEqual(c.sb.rpcs[0],['reunion_liberar_cheques',{p_reunion:'r',p_cheques:['a','b'],p_motivo:'No se presentó'}]);
  correr(c,"openCerrarConPendientes('r')");assert(/Quedan 4 sin entregar/.test(c.$('modals').textContent.replace(/\s+/g,' ')));c.$('re-mot').value='';await correr(c,"cerrarConPendientes('r')");assert.equal(c.sb.rpcs.length,1,'«Otro» exige escribir el motivo');
  c.$('re-mot').value='Se entregará otro día';await correr(c,"cerrarConPendientes('r')");assert.equal(c.sb.rpcs[1][0],'reunion_cerrar_con_pendientes');}
 // 4. El acta suma lo entregado; pendientes, liberados y cancelados aparte.
 {const c=preparar();await correr(c,'exportReunionEntrega()');const t=Object.fromEntries(plano(c.hojas[0]).filter(r=>/\(\d+\)$/.test(r[7])).map(r=>[r[7],r[8]]));
  assert.deepEqual(t,{'TOTAL ENTREGADO (1)':400,'POR ENTREGAR (4)':1300,'LIBERADOS SIN ENTREGAR (1)':600,'CHEQUES CANCELADOS (1)':500});}
 // 5. Excel de cheques: uno cancelado y repuesto cuenta una vez.
 {const hojas=[],c=caja({ST,buildSheet:rows=>(hojas.push(rows),{}),dl(){},XLSX:{utils:{book_new:()=>({}),book_append_sheet(){}}}});correr(c,tomar('19-cheques.js',['chqTotales','exportCheques']));
  c.filas=[cheque('v',1,{importe:1000}),cheque('w',2,{importe:1000,estatus:'CANCELADO'}),cheque('z',3,{importe:50,eliminado:true})];correr(c,'exportCheques(filas)');
  const t=plano(hojas[0]).slice(-3).map(r=>[r[6],r[7]]);assert.deepEqual(t,[['TOTAL VIGENTE (1)',1000],['TOTAL CANCELADO (1)',1000],['EN PAPELERA (1)',50]]);}
 console.log('OK reuniones de entrega, acta y totales de cheques');
})().catch(e=>{console.error(e);process.exit(1);});
