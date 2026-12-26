// Suspender, duplicar o ajustar una retención: periodo con fechas, control de versión, días que no se cobran dos veces y
// calendario de retenciones por periodo de pago. Código real de los módulos 08 y 29 con datos ficticios.
const assert=require('node:assert/strict'),S=require('./soporte_correccion_creditos.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
(async()=>{
 const obras=S.obras(),q=S.persona(161,S.QUIN,'QUINCENAL'),baja=S.persona(163,S.QUIN,'QUINCENAL',{estatus:'BAJA',fecha_baja:'2026-12-10'}),a=S.persona(101,S.NORTE),s1=S.persona(191,S.QUIN);
 const desc=[S.credito('dq',q,1000,'2026-08-01T15:00:00Z'),S.credito('dbaja',baja,500,'2026-08-01T15:00:00Z'),S.credito('da',a,300,'2026-08-01T15:00:00Z'),S.credito('ds',s1,200,'2026-08-01T15:00:00Z')];
 const eventos=[{credito_id:'da',clase:'RETENCION_EXTRA',estado:'APLICADO',fecha_aplicacion:'2026-12-08',detalle:{solicitud:{dias_extra:3}}},{credito_id:'da',clase:'RETENCION_EXTRA',estado:'ANULADO',fecha_aplicacion:'2026-12-01',detalle:{solicitud:{dias_extra:3}}}];
 const cierres=[];
 const h=await S.crear({obras,periodos:S.periodos(),workers:[q,baja,a,s1],desc,cierres,tablas:{incidencias_empleados:eventos}}),B=h.box,$=h.$;
 // 1) Quincenal: propone la quincena de hoy (NOI 24), no la semana 39, y enseña fechas y resultado antes de guardar.
 B.openExcepcion('dq');
 eq($('ex-sem').value,'24','propone la quincena vigente');ok(/16\/12\/2026 al 31\/12\/2026/.test($('ex-sem').selectedOptions[0].textContent),'fechas a la vista');
 ok(/1,000\.00.*0\.00/.test($('ex-preview').textContent),'resultado antes de guardar');
 await B.saveExcepcion('dq');
 eq(B.DESC.find(d=>d.id==='dq').excepciones,{S24:'SUSPENDER',_fechas:{S24:{desde:'2026-12-16',hasta:'2026-12-31'}}},'guarda la quincena con sus fechas');
 eq(['S23','S24'].map(s=>B.descuentosDe(q,s).total),[1000,0],'el cálculo suspende esa quincena');
 ok(/NOI 24.*\$0\.00/.test(B.retTextoActual(B.DESC.find(d=>d.id==='dq'),q)),'la ficha dice lo mismo que el cálculo');
 // 2) Dos personas: la segunda no borra la suspensión de la primera.
 h.base.descuentos.find(d=>d.id==='dq').excepciones={S24:'SUSPENDER',S23:'DOBLE',_fechas:{S24:{desde:'2026-12-16',hasta:'2026-12-31'}}};h.base.descuentos.find(d=>d.id==='dq').updated_at='otra';
 B.openExcepcion('dq');$('ex-acc').value='NORMAL';const antes=h.escrituras.length;await B.saveExcepcion('dq');
 eq(h.escrituras.length,antes,'no escribe sobre una versión distinta');eq(h.base.descuentos.find(d=>d.id==='dq').excepciones.S23,'DOBLE','se conserva lo de la otra persona');
 ok(/Otra persona cambió/.test(h.toasts.at(-1)[0]),'lo dice con claridad');ok($('ex-sem'),'vuelve a abrir la ventana con los datos nuevos');B.closeModal();
 // 3) Una nómina autorizada no admite suspensiones.
 cierres.push({id:'c24',obra_id:S.QUIN,semana:24,periodo:'QUINCENAL',estado:'AUTORIZADO',total_retenciones:777,snapshot:{desde:'2026-12-16',hasta:'2026-12-31'}});
 B.openExcepcion('dq',24);$('ex-sem').value='24';await B.saveExcepcion('dq');ok(/ya está autorizada/.test(h.toasts.at(-1)[0]),'periodo autorizado protegido');B.closeModal();cierres.length=0;
 // 4) Días adicionales: los del calendario de la ficha y los de «Días/importe» no se repiten.
 h.abrirCentro(S.NORTE);B.openAjusteRetencion('da');eq(B.rangoRetencion(a,'S'+$('ar-sem').value),['2026-12-21','2026-12-27'],'semana de hoy');
 $('ar-desde').value='2026-12-10';$('ar-dias').value='2';$('ar-motivo').value='DIAS PENDIENTES FICTICIOS';let e0=h.escrituras.length;await B.saveAjusteRetencion('da');
 eq(h.escrituras.length,e0,'no guarda días repetidos');ok(/calendario de su ficha/.test(h.toasts.at(-1)[0]),'dice dónde están');
 $('ar-desde').value='2026-12-01';$('ar-dias').value='2';await B.saveAjusteRetencion('da');eq(h.escrituras.length,e0+1,'días libres sí se guardan (los anulados no cuentan)');
 ok(/Días\/importe/.test(B.retDiasEncimados(B.retDiasAjustes(B.DESC.find(d=>d.id==='da')),'2026-12-02',1)),'y el calendario tampoco acepta los de «Días/importe»');
 // 5) Calendario de retenciones: cada quincena una sola vez; una baja no cambia los periodos en que sí trabajó.
 h.abrirCentro(S.QUIN);const filas=(s,p)=>B.retFilasDe(s,p).map(f=>[f.w.no_trab,f.total??f.ret?.total,f.enNomina]);
 eq(filas('S22','QUINCENAL').map(f=>f[0]).sort(),[161,163],'quincenales en su quincena');
 ok(!filas('S38','SEMANAL').some(f=>[161,163].includes(f[0])),'los quincenales no se repiten en las semanas');
 ok(filas('S22','QUINCENAL').find(f=>f[0]===163)[2]===true,'en noviembre la persona todavía trabajaba');
 ok(!filas('S24','QUINCENAL').some(f=>f[0]===163&&f[2]),'después de su baja ya no cuenta');
 B.openCalendarioRet();ok($('cr-periodo'),'se elige semanal o quincenal');ok(![...$('cr-sem').querySelectorAll('option')].some(o=>Number(o.getAttribute('value'))<1),'sin semanas inexistentes');
 console.log(`PASS periodo de una retención: ${n} comprobaciones (fechas, versión, nómina autorizada, días repetidos y calendario).`);
})().catch(e=>{console.error(e);process.exit(1);});
