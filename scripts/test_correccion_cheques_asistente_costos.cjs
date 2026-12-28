// El asistente da las cifras de las pantallas y «Costo real de obra» suma sólo dinero que ya salió. Código real de 02, 16 y 35.
const {tomar,caja,base,correr,leer,plano,assert}=require('./soporte_correccion_cheques.cjs');
(async()=>{
 // 1. Proyección: usa el mismo modelo de la pantalla; previsión sólo con acceso; dice a qué hora corresponden los datos.
 {const c=caja({semObra:()=>39,_n2:v=>Math.round(v*100)/100,periodoPago:w=>w.periodo_pago||'SEMANAL',CTRL:{},IA_FN:{embed:'e'}});c.WORKERS=[{estatus:'ACTIVO'}];const pedidos=[];
  const modelo={neto:7300,filas:[{sueldo:3000,prevision:500,incidencias:100,creditos:50,otras:0,items:[{tipo:'INFONAVIT',monto:50}],neto:3350},{sueldo:2000,prevision:0,incidencias:0,creditos:0,otras:0,items:[],neto:1950},{fin:true,neto:2000}]};
  c.proySnapshotIntegrado=async(s,p)=>{pedidos.push([s,p]);return {snapshot:{modelo,desde:'2026-12-21',hasta:'2026-12-27'}};};
  c.window.PLATINUM_FLOWS={versionarModelo:async m=>({...m,neto:7350,versiones:[1]})};c.iaConCentroCompleto=async f=>f();
  correr(c,tomar('02-asistente-extractores.js',['IA_CALCULOS','proyPeriodoCentro','proyModeloVigente','iaDatosAl']));
  const r=plano(await correr(c,'IA_CALCULOS.proyeccion_semana.fn({semana:39})'));
  assert.deepEqual(pedidos,[[39,'SEMANAL']]);assert.deepEqual([r.semana,r.trabajadores_a_pagar,r.suma_sueldos,r.total_descuentos,r.prevision_social,r.finiquitos,r.total_a_dispersar],['S39',2,5000,150,500,{cuantos:1,importe:2000},7350]);
  assert(/autorizada/.test(r.version)&&r.datos_al);c.vip=false;assert.equal((await correr(c,'IA_CALCULOS.proyeccion_semana.fn({semana:39})')).prevision_social,undefined);
  // Consultar no guarda ISR; un ISR pendiente sólo detiene si el renglón sigue abierto (en un cierre autorizado responde lo sellado).
  {const ops=[],q=(id,o={})=>({w:{id},neto:100,...o}),filas=[q('a'),q('b')],m2={neto:200,filas};c.proySnapshotIntegrado=async(s,p,op)=>{ops.push(op);return {snapshot:{modelo:m2,desde:'x',hasta:'y'},pendientes:[{id:'a',quien:'#1 A',motivo:'falta su ajuste ISR mensual'}]};};
   c.window.PLATINUM_FLOWS={versionarModelo:async m=>({...m,filas:[...m.filas.filter(f=>f.w.id!=='a'),q('a',{neto:90})]})};assert.equal((await correr(c,"proyModeloVigente(39,'QUINCENAL')")).modelo.filas.length,2);
   c.window.PLATINUM_FLOWS={versionarModelo:async m=>({...m,filas:m.filas.slice()})};await assert.rejects(correr(c,"proyModeloVigente(39,'QUINCENAL')"),/#1 A: falta su ajuste ISR mensual.*ISR mensual quincenal/);assert(ops.every(o=>o.consulta===true&&!o.guardar));}
  // Folios: el mismo control por centro que la ventana.
  c.sb=base(()=>({data:{folios:['10','11','15'].map(x=>({consecutivo:x,num_cheque:x})),justificados:[{id:'j',numero:'12',motivo:'X',obra_id:'A'}]},error:null}));
  correr(c,tomar('16-control-pagos-folios.js',['CF_LEJANO','_cfNum','cfAnalizar','cfCargar','_cfPad','cfRango']));const f=plano(await correr(c,'IA_CALCULOS.folios_saltados.fn()'));
  assert.deepEqual([f.centro,f.folios_usados,f.sin_justificar,f.justificados,f.cuales_sin_justificar],['CENTRO A',3,2,1,['13 – 14']]);}
 // 2. Índice del buscador: conteo del servidor, no filas cortadas en 1,000; se detiene y explica un rechazo.
 {const c=caja({IA_FN:{embed:'e'}});c.document.body.insertAdjacentHTML('beforeend','<div id="ia-stats"></div><button id="ia-reindex"></button>');
  c.sb=base(st=>({data:null,error:null,count:st.opciones?.head?(st.tabla==='ia_cola_embeddings'?(st.filtros.some(f=>f[0]==='not')?0:2030):836):null}));correr(c,tomar('02-asistente-extractores.js',['iaEstadoIndice','iaReindexar','iaMotivoIndice']));
  await correr(c,'iaEstadoIndice()');assert(/2,030/.test(c.$('ia-stats').textContent)&&c.sb.reg.every(x=>x.opciones?.count==='exact'),'pendientes reales');
  let v=0;c.iaLlamar=async()=>++v<13?{ok:true,procesados:50}:v===13?{ok:true,procesados:20,con_error:30,motivo:'429 quota exceeded'}:assert.fail('no debe insistir');
  await correr(c,'iaReindexar()');assert.equal(v,13,'sigue más allá de 500 y para al primer rechazo');assert(/Se indexaron 620/.test(c.avisos.at(-1)[0])&&/cuota/.test(c.avisos.at(-1)[0])&&c.avisos.at(-1)[1]==='err');}
 // 3. Costo real.
 {const src=leer('platinum-workflows.js'),i=src.indexOf('function pagosUnicos(');let j=src.indexOf('{',i),k=0;for(;j<src.length;j++){if(src[j]==='{')k++;else if(src[j]==='}'&&!--k)break;}
  const c=caja({CTRL_TABLAS:{costos:'costos'},ctrlAuditar:async()=>{},ctrlFaltaScript:e=>e.message});c.round=v=>Math.round(v*100)/100;correr(c,src.slice(i,j+1));c.window.PLATINUM_FLOWS={pagosUnicos:c.pagosUnicos};
  c.WORKERS=[{id:'a',contratista:'X'},{id:'b',contratista:'Y'}];const p=(id,t,importe,x={})=>({id,trabajador_id:t,semana:'S38',importe,estado:'EXITOSO',...x});
  c.PAGOS=[p('1','a',1200,{folio_lote:'F1',origen:'GLOBAL',fecha_pago:'2026-12-19',banco:'BBVA'}),p('2','a',1200,{folio_lote:'F1',origen:'INDIVIDUAL',fecha_pago:'2026-12-19',banco:'BBVA'}),p('3','b',900),p('4','b',700,{estado:'RECHAZADO'}),p('5','b',300,{banco_contexto:{concepto:'FINIQUITO'}}),p('6',null,40)];
  c.DIFS=[{trabajador_id:'a',semana:38,monto:200},{trabajador_id:'b',semana:38,monto:150}];c.ctrlEsperadosPagoSemana=()=>[{w:{id:'a'},tipo:'NOMINA',monto:1000},{w:{id:'b'},tipo:'NOMINA',monto:900}];
  c.CHEQUES=[['EXPEDIDO',500],['ENTREGADO',400],['PENDIENTE',300],['CANCELADO',999]].map(([estatus,importe],n)=>({id:n,trabajador_id:'a',semana:'S38',estatus,importe,tipo_pago:'CHEQUE'}));
  correr(c,tomar('35-centro-control.js',['ctrlCostosReales','ctrlAvisoSemanaCostos','ctrlGuardarCosto']));
  assert.deepEqual(plano(correr(c,'ctrlCostosReales(38)')),{transfer:1900,cheques:900,prevision:200,finiquitos:300,comprometido:300,sinVinculo:40},'pendiente comprometido, previsión sólo la pagada, sin sumarla dos veces');
  // Guardar con otra semana escrita no reemplaza la de esa semana.
  c.document.body.insertAdjacentHTML('beforeend','<input id="co-sem" value="37"><span id="co-aviso"></span><button id="co-guardar"></button>'+['pn','pp','pf','pc','po','rc','ro','obs'].map(k=>`<input id="co-${k}" value="1">`).join(''));
  c.window._CTRLCOST={obra:'A',sem:38,b:{updated_at:'v1'}};c.openCtrlCostos=()=>{};let version='v2';c.sb=base(st=>({data:st.valor?{id:'z'}:{updated_at:version},error:null}));await correr(c,'ctrlGuardarCosto()');assert.equal(c.sb.reg.length,0);assert(c.$('co-guardar').disabled&&/S38/.test(c.$('co-aviso').textContent));
  const guardados=()=>c.sb.reg.filter(x=>x.valor);
  c.$('co-sem').value='38';await correr(c,'ctrlGuardarCosto()');assert.equal(guardados().length,0,'lo que otra persona guardó no se reemplaza');assert(/Otra persona guardó/.test(c.avisos.at(-1)[0]));
  version='v1';await correr(c,'ctrlGuardarCosto()');assert.equal(guardados()[0].valor.semana,38);}
 console.log('OK asistente igual a las pantallas y costo real de obra');
})().catch(e=>{console.error(e);process.exit(1);});
