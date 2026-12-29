/* Fechas de entrega por semana: lo que otra persona guardó no se encima. Reuniones: quien sólo consulta no ve botones de captura.
   La semana propuesta de un centro quincenal sale de las fechas del periodo. Código real de 12 y 16. */
const {tomar,caja,correr,plano,assert}=require('./soporte_correccion_cheques.cjs');
function tabla(filas){
 const w=[],from=()=>{const st={op:'select',f:[]},q={eq(k,v){st.f.push([k,v]);return q;},select:()=>q,maybeSingle(){st.una=true;return q;},single(){st.una=true;return q;},update(v){st.op='update';st.v=v;return q;},insert(v){st.op='insert';st.v=v;return q;},upsert(v){st.op='upsert';st.v=v;return q;},
  then:(a,b)=>Promise.resolve().then(()=>{const si=filas.filter(x=>st.f.every(([k,v])=>String(x[k])===String(v)));if(st.op!=='select')w.push([st.op,plano(st.v)]);
   if(st.op==='update'){si.forEach(x=>Object.assign(x,st.v));return {data:structuredClone(si),error:null};}
   if(st.op==='insert'){if(filas.some(x=>x.obra_id===st.v.obra_id&&x.semana===st.v.semana))return {data:null,error:{code:'23505',message:'duplicate key'}};filas.push({...st.v});return {data:[{...st.v}],error:null};}
   if(st.op==='upsert'){const x=filas.find(x=>x.obra_id===st.v.obra_id&&x.semana===st.v.semana);x?Object.assign(x,st.v):filas.push({id:'n',...st.v});return {data:structuredClone(filas),error:null};}
   return {data:st.una?structuredClone(si[0]??null):structuredClone(si),error:null};}).then(a,b)};return q;};return {from,w};}
const BQ=['rePuedeEscribir','bloquesDatos','openBloques','bqPeriodo','bqPinta','bqVer','openBloqueFechas','bqAjeno','bqAplicar','bqGuardar','bqBorrar'];
const nueva=(filas,extra={})=>{const c=caja({BLOQUES:structuredClone(filas),textoError:e=>String(e?.message??e),...extra}),b=tabla(filas);c.sb=b;c.w=b.w;correr(c,tomar('12-bloques-entregas.js',BQ));c.boton=t=>[...c.document.querySelectorAll('.m2 .m-foot button')].find(x=>x.textContent===t);return c;};
const semana=()=>({id:'b37',obra_id:'A',semana:37,fecha_creacion:'2026-12-20',fecha_entrega:'2026-12-23',notas:null,updated_at:'2026-12-20T10:00:00+00:00'});
(async()=>{
 // 1. Otra persona reprogramó: se conserva su fecha, se avisa y volver a guardar deja lo que se ve.
 {const filas=[semana()],c=nueva(filas);correr(c,"openBloques();openBloqueFechas('37')");Object.assign(filas[0],{fecha_entrega:'2026-12-28',notas:'SE CAMBIÓ A LUNES',updated_at:'2026-12-22T10:00:00+00:00'});
  c.$('bq-notas').value='LLEVAR SELLO';await correr(c,"bqGuardar(boton('Guardar'))");assert.equal(filas[0].fecha_entrega,'2026-12-28');assert.equal(filas[0].notas,'SE CAMBIÓ A LUNES');
  assert.match(c.$('bq-otro').textContent,/Otra persona guardó esta semana.*28\/12\/2026.*SE CAMBIÓ A LUNES/);assert.equal(c.$('bq-f2').value,'2026-12-28','lo no tocado toma el valor nuevo');assert.equal(c.$('bq-notas').value,'LLEVAR SELLO','lo escrito se conserva');assert(!c.avisos.length);
  await correr(c,"bqGuardar(boton('Guardar'))");assert.deepEqual([filas[0].fecha_entrega,filas[0].notas],['2026-12-28','LLEVAR SELLO']);assert.match(c.avisos.at(-1)[0],/semana 37 guardadas/);assert(!c.$('bq-otro'),'cierra al guardar');}
 // 1b. Donde se paga por quincena se nombra el periodo, no su clave interna.
 {const c=nueva([{...semana(),semana:2701}],{periodoBreve:n=>Number(n)===2701?'NOI 1':'S'+n});c.CHEQUES=[{id:'q',obra_id:'A',semana:'S2701',estatus:'EXPEDIDO',importe:1,contratista:'C'}];correr(c,"openBloques();openBloqueFechas('2701')");
  const t=c.$('modals').textContent;assert.match(t,/Entrega · NOI 1/);assert(!t.includes('2701'),'sin clave interna');await correr(c,"bqGuardar(boton('Guardar'))");assert.match(c.avisos.at(-1)[0],/Fechas de entrega de NOI 1 guardadas/);}
 // 2. Limpiar tampoco borra lo que otra persona acaba de programar.
 {const filas=[semana()],c=nueva(filas);correr(c,"openBloques();openBloqueFechas('37')");Object.assign(filas[0],{fecha_entrega:'2026-12-28',updated_at:'2026-12-22T10:00:00+00:00'});await correr(c,"bqBorrar(boton('Limpiar datos manuales'))");assert.equal(filas[0].fecha_entrega,'2026-12-28');assert(c.$('bq-otro').textContent);}
 // 3. Semana sin fechas: se crea; si mientras tanto se registró sola al expedir, se completa; si alguien ya la programó, se avisa.
 {const filas=[],c=nueva(filas);correr(c,"openBloques();openBloqueFechas('38')");c.$('bq-f2').value='2026-12-24';await correr(c,"bqGuardar(boton('Guardar'))");assert.equal(filas.length,1);assert.equal(filas[0].creado_por,'prueba@ficticio.test');}
 {const filas=[],c=nueva(filas);correr(c,"openBloques();openBloqueFechas('38')");filas.push({id:'auto',obra_id:'A',semana:38,fecha_creacion:'2026-12-22',fecha_entrega:null,notas:null,updated_at:'2026-12-22T09:00:00+00:00'});c.$('bq-f2').value='2026-12-24';await correr(c,"bqGuardar(boton('Guardar'))");assert.equal(filas.length,1);assert.equal(filas[0].fecha_entrega,'2026-12-24');}
 {const filas=[],c=nueva(filas);correr(c,"openBloques();openBloqueFechas('38')");filas.push({id:'otra',obra_id:'A',semana:38,fecha_creacion:'2026-12-22',fecha_entrega:'2026-12-30',notas:null,updated_at:'2026-12-22T09:00:00+00:00'});c.$('bq-f2').value='2026-12-24';await correr(c,"bqGuardar(boton('Guardar'))");assert.equal(filas[0].fecha_entrega,'2026-12-30');assert.match(c.$('bq-otro').textContent,/30\/12\/2026/);}
 // 4. Usuario de consulta: sin botones de captura en semanas ni reuniones, y el formulario no abre.
 for(const edita of [true,false]){const c=nueva([semana()],{EMPRESA_ACTIVA:'E',ctrlEstado:e=>e,fetchAllRows:async()=>({data:[],error:null})});c.edita=edita;correr(c,tomar('12-bloques-entregas.js',['reAbierta','reError','reFechaHora','openReunionesEntrega','openNuevaReunionEntrega','reFilas']));correr(c,'openBloques()');
  const hay=t=>c.$('modals').textContent.includes(t);assert.equal(hay('Editar fechas'),edita);await correr(c,'openReunionesEntrega()');assert.equal(hay('＋ Programar reunión'),edita);assert(hay('Ver cheques por semana'),'consultar sigue disponible');
  await correr(c,'openNuevaReunionEntrega()');assert.match(c.avisos.at(-1)[0],edita?/No hay semanas/:/sólo puede consultar/);
  c.st={reunion:{estado:'PROGRAMADA'},cheques:[{id:'q',estatus:'EXPEDIDO',num_cheque:'1',consecutivo:'1'}],lineas:[{cheque_id:'q',activo:true}]};assert.equal(correr(c,'reFilas(st)[0].puede'),edita);}
 // 5. Quincenas que vuelven a empezar en 1: la propuesta es la más reciente por fecha, no la clave más alta.
 {const c=caja({semObra:()=>39,isoWeekDe:()=>39,CIERRES:[34,24,25,1].map(semana=>({semana,estado:'BORRADOR'}))}),desde={34:'2026-11-16',24:'2026-12-01',25:'2026-12-16',1:'2027-01-01'};correr(c,tomar('16-control-pagos-folios.js',['concSemanaDefault']));
  c.window.PLATINUM_PERIODOS={resolver:(o,x)=>desde[x.semana]?{desde:desde[x.semana]}:null};assert.equal(correr(c,'concSemanaDefault()'),'1');c.CIERRES=c.CIERRES.slice(0,3);assert.equal(correr(c,'concSemanaDefault()'),'25');
  c.window.PLATINUM_PERIODOS=null;assert.equal(correr(c,'concSemanaDefault()'),'34','sin calendario se conserva la clave más alta');c.CIERRES=[];assert.equal(correr(c,'concSemanaDefault()'),'39');}
 console.log('OK fechas de entrega, permisos de reuniones y semana propuesta');
})().catch(e=>{console.error(e);process.exit(1);});
