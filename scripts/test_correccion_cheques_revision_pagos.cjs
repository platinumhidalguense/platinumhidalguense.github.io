// Revisión semanal de pagos: cada comprobante se compara con su concepto, las alertas separan a quien no cobró y la respuesta se guarda. Código real de 15, 30 y 103.
const {tomar,caja,base,correr,plano,settle,assert}=require('./soporte_correccion_cheques.cjs');
const w=(id,n)=>({id,no_trab:n,nombre:'PERSONA '+n,contratista:'C',estatus:'ACTIVO',puesto:''});
const pago=(id,t,importe,concepto,x={})=>({id,trabajador_id:t,semana:'S38',importe,estado:'EXITOSO',origen:'INDIVIDUAL',banco_contexto:concepto?{concepto}:null,...x});
const W=Array.from({length:12},(_,i)=>w('w'+i,100+i));
const nomina=(i,prevision=0,x={})=>({w:W[i],tipo:'NOMINA',metodo:'TRANSFERENCIA',monto:1000,prevision,cierre:null,...x});
const ESPERADOS=[nomina(0,200),nomina(1,200),nomina(2),nomina(3),nomina(4),nomina(5),nomina(6,0,{metodo:'CHEQUE'}),{w:W[7],tipo:'FINIQUITO',metodo:'TRANSFERENCIA',monto:5000,cierre:null,finTrans:null},{w:W[8],tipo:'FINIQUITO',metodo:'TRANSFERENCIA',monto:5000,cierre:null,finTrans:null},nomina(9,200),nomina(10,200),nomina(11)];
const PAGOS=[pago('p0a','w0',1000,'NOMINA'),pago('p0b','w0',200,'PREVISION_SOCIAL'),pago('p1','w1',1200,'NOMINA'),pago('p2a','w2',1000,''),pago('p2b','w2',1500,''),pago('p3','w3',5000,'FINIQUITO'),
 pago('p4','w4',1000,'NOMINA',{estado:'RECHAZADO'}),pago('p5','w5',600,'NOMINA'),pago('p7','w7',5000,'FINIQUITO'),pago('p8','w8',4000,'FINIQUITO'),pago('p9','w9',200,'PREVISION_SOCIAL'),pago('p10a','w10',1000,'NOMINA'),pago('p10b','w10',150,'PREVISION_SOCIAL')];
const CHEQUES=[{id:'c6',trabajador_id:'w6',semana:'S38',estatus:'PENDIENTE',tipo_pago:'CHEQUE',importe:1000}];
function preparar(extra={}){
 const c=caja({WORKERS:W,PAGOS,CHEQUES,ESPERADOS,nominaEsperada:()=>1000,ctrlSincronizarChequesCierre:async()=>0,pagoGlobalSemana:()=>null,conCentroCompleto:async f=>f(),...extra});
 c.ctrlEsperadosPagoSemana=()=>ESPERADOS;correr(c,tomar('15-banca-conciliacion.js',['conciliaSemanaDatos','conciliarSemana','concSubirPago','concFila','CONC_MOTIVOS','concRespuesta','concGuardarMotivo','concMotivo','concNuevoCheque']));return c;
}
const estados=c=>Object.fromEntries(plano(correr(c,"conciliaSemanaDatos('S38').map(f=>[f.w.id,f.estado])")));
(async()=>{
 // 1. Previsión y nómina, juntas o separadas, son correctas; un finiquito no paga la nómina; un parcial sí es diferencia.
 {const c=preparar();assert.deepEqual(estados(c),{w0:'OK',w1:'OK',w2:'PAGO POR CLASIFICAR',w3:'SIN PAGO',w4:'RECHAZADO',w5:'DIFERENCIA DE IMPORTE',w6:'CHEQUE PENDIENTE',w7:'OK',w8:'DIFERENCIA DE IMPORTE',w9:'SIN PAGO',w10:'DIFERENCIA DE IMPORTE',w11:'SIN PAGO'});
  const t=correr(c,"conciliaSemanaDatos('S38').map(f=>f.motivo).join(' | ')");assert(/previsión social/i.test(t));
  // Quien no tiene acceso a la previsión no la ve nombrada.
  c.vip=false;assert(!/previsi/i.test(correr(c,"conciliaSemanaDatos('S38').map(f=>f.motivo).join(' | ')")));assert.equal(estados(c).w11,'SIN PAGO');}
 // 2. Alertas: urgente sólo quien no cobró; lo demás, por revisar. Cada renglón abre a su persona.
 {const c=preparar({CONTRATISTAS:[],DOCS:[],DOCSX:[],CTRLNOI:[],isoWeekDe:()=>39,indiceAcusesIMSS:()=>({}),minimoVigente:()=>({texto:'',sm:0}),recSetGlobal:()=>new Set(),faltantesReciboDe:()=>[],bajaImssPendiente:()=>false,nomAlerta:()=>[],esRecibo:()=>false,datosFaltantes:()=>[],altaImssPendiente:()=>false,acuseAltaPendiente:()=>false,estadoAcuseIMSS:()=>({}),docsOk:()=>0,puestoResolver:()=>({resuelto:true}),valoresFiscalesFaltantes:()=>[],retSumarDias:()=>'',recalcPendiente:()=>''});
  c.PAGOS=[...PAGOS,{id:'g',trabajador_id:'w0',semana:'S38',importe:0,estado:'PENDIENTE',origen:'GLOBAL'}];
  correr(c,tomar('04-padron-expedientes.js',['padronTextoBusqueda']));correr(c,tomar('30-contratistas-alertas.js',['alertasSemanasPagoGlobal','computeAlertas','ALERTA_DEF','ALERTA_NIVELES','ALERTAS_IDS','semanasTexto','alertaRenglon','alertaLista','alertaTarjeta','openAlertas']));
  const de=k=>plano(correr(c,'computeAlertas()')).find(a=>a.k===k)?.items.map(x=>x.trabajador_id);
  assert.deepEqual(de('SINPAGO'),['w3','w4','w6','w9','w11']);assert.deepEqual(de('PAGOREV'),['w2','w5','w8','w10']);
  correr(c,'openAlertas()');const b=[...c.document.querySelectorAll('.al-lista li')].find(x=>/PERSONA 104/.test(x.textContent)).querySelector('button');assert(/conciliarSemana\("S38","w4"\)/.test(b.getAttribute('onclick').replace(/&quot;/g,'"')));}
 // 3. La respuesta queda guardada, se vuelve a mostrar, y «Subir el comprobante» conserva la semana y regresa.
 {const guardadas=[],c=preparar();c.sb=base(st=>st.op==='rpc'?(guardadas.push(st.p),{data:{motivo:st.p.p_motivo,capturado_por:'x',updated_at:'2026-12-22'},error:null}):{data:[{trabajador_id:'w4',tipo:'NOMINA',motivo:'REINTENTO',capturado_por:'otra@ficticio.test',updated_at:'2026-12-21'}],error:null});
  await correr(c,"conciliarSemana('S38','w4')");assert(/Respuesta anotada: Se rechazó y se reintentó/.test(c.$('modals').textContent.replace(/\s+/g,' ')));
  const i=c.window._CONC.acciones.findIndex(f=>f.w.id==='w11');correr(c,`concMotivo(${i},'OTRO_BANCO')`);await settle();
  assert.deepEqual([guardadas[0].p_obra,guardadas[0].p_trabajador,guardadas[0].p_semana,guardadas[0].p_tipo,guardadas[0].p_motivo],['A','w11',38,'NOMINA','OTRO_BANCO']);
  // Captura anota la respuesta; el botón para registrar el cheque es de quien puede crearlo.
  correr(c,`concMotivo(${i},'CHEQUE')`);await settle();assert(/Registrar el cheque/.test(c.$('conc-acc-'+i).textContent));c.crea=false;correr(c,`concMotivo(${i},'CHEQUE')`);await settle();assert(!/Registrar el cheque/.test(c.$('conc-acc-'+i).textContent)&&/Administración o contabilidad/.test(c.$('conc-acc-'+i).textContent));c.crea=true;
  let abierto;c.openImportPago=o=>{abierto=o;};correr(c,`concSubirPago(${i})`);assert.equal(abierto.semana,38);assert(/#111 PERSONA 111 de S38/.test(abierto.aviso));
  await abierto.volver();assert(c.$('modals').textContent.includes('PERSONA 111'),'al cerrar el importador vuelve a la revisión');
  let sabado;c.window.PLATINUM_PAGOS_SABADO={abrir:(...a)=>{sabado=a;}};correr(c,"concNuevoCheque('w11','S38',1000)");assert.deepEqual(plano(sabado),[38,'PROPUESTA','111','w11'],'el botón por persona abre a esa persona');}
 // 4. Cuenta de consulta: ve el problema, no los botones para resolverlo.
 {const c=preparar();c.edita=false;c.sb=base();await correr(c,"conciliarSemana('S38')");const t=c.$('modals').textContent;assert(/SIN PAGO/.test(t)&&!/Se pagó con cheque|Subir pagos individuales|Capturar número/.test(t));}
 console.log('OK revisión de pagos por concepto, alertas, respuestas guardadas y regreso');
})().catch(e=>{console.error(e);process.exit(1);});
