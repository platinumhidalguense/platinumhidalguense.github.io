// Acuses y movimientos del IMSS: código real de 04, 06, 14, 35 y 36 con datos ficticios.
const assert=require('node:assert/strict'),{contexto,base,fechas}=require('./soporte_documentos.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const tablas={mov:[],trabajadores:[]},db=base(tablas),avisos=[];
const c=contexto([['00-configuracion-utilidades.js',['fechaMexico']],...fechas,
 ['06-movimientos-historial.js',['CAMPOS_SAL','histCambiaSalario','histCambiaSBC','histSalarioFila','acusesPorCambio']],
 ['14-importacion-documental.js',['MOV_IMSS','CAUSA_BAJA','parseAcuseIMSS','partirConstancias','tipoMovAcuse']],
 ['114-guardado-confirmado.js',['sinRespuesta','avisoDudoso','mismoValor','mismoDato','guardarCambio']],
 ['36-imss-sin-servicio-st7.js',['CTRL_DIAS_MOV','CTRL_MOV_FICHA','CTRL_MOV_ABIERTOS','ctrlDiasEntre','ctrlMovimientosDeFichas','ctrlMovimientosDeSalario','ctrlFichaPresentada','ctrlCerrarMovimientoAcuse','bajaImssPendiente']]],{
 window:{},WORKERS:[],DOCSX:[],OBRA:{id:'o'},USER:{email:'x@prueba.test'},CTRL_TABLAS:{mov:'mov'},Intl,today:()=>'2026-12-23',semObra:()=>39,semRange:()=>['2026-12-21','2026-12-27'],fmtD:v=>v,money:v=>Number(v).toFixed(2),fullName:w=>w.nombres,toast:m=>avisos.push(m),renderTable(){},
 guardadoSinConfirmar:async q=>{const r=await q;return r.error?.message||(r.data?.length?'':'sin cambios');},sb:db});
(async()=>{
 // 1. Un PDF con dos constancias unidas: cada una conserva su folio, su lote y sus páginas
 const enc=(f,l)=>`Constancia de presentacion de movimientos afiliatorios A1234567890 PDE010101AA1 2026-12-17 10:15 ${f} ${l} Relacion de movimientos operados `,fin=' Para efectos de lo anterior se expide.';
 const r=(t,x,f,s)=>`$ ${t} ${x} 350.00 0 100 0 ${f} ${s} 1 ${t===2?2:0}`;
 const b=c.partirConstancias([enc('1'.repeat(20),'440000001')+r(1,'PERSONA UNO DEMO','02/11/2026','99000000001'),r(8,'PERSONA DOS DEMO','03/11/2026','99000000002')+fin,enc('2'.repeat(20),'440000002')+r(2,'PERSONA TRES DEMO','09/12/2026','99000000003')+fin]);
 eq(b.map(x=>[x.desde,x.hasta,x.ac.lote,x.ac.total]),[[0,1,'440000001',2],[2,2,'440000002',1]]);
 // 2. La constancia de UNA sola baja dice baja: no se archiva como alta
 eq(b.flatMap(x=>x.ac.movimientos.map(m=>c.tipoMovAcuse(m.tipo))),['ALTA','ALTA','BAJA']);
 // 3. Movimientos que faltan en la lista
 const w=(id,x)=>({id,obra_id:'o',no_trab:1,nombres:id,estatus:'ACTIVO',movimiento_imss:'SIN MOVIMIENTO',fecha_alta:'2026-01-05',...x});
 c.WORKERS=[w('nuevo',{fecha_alta:'2026-12-21'}),w('baja',{estatus:'BAJA',fecha_baja:'2026-12-09'}),w('presentada',{estatus:'BAJA',fecha_baja:'2026-12-16',movimiento_imss:'BAJA PRESENTADA'}),w('conacuse',{fecha_alta:'2026-12-01'}),w('antigua')];
 c.DOCSX=[{trabajador_id:'conacuse',categoria:'ACUSE_IMSS',subtipo:'ALTA',fecha_doc:'2026-12-01'}];
 eq(c.ctrlMovimientosDeFichas([]).map(x=>[x.w.id,x.tipo,x.marcar]),[['nuevo','ALTA',true],['baja','BAJA',true],['presentada','BAJA',false]]);
 eq(c.ctrlMovimientosDeFichas([{trabajador_id:'baja',tipo:'BAJA',fecha_efectiva:'2026-12-09'}]).map(x=>x.w.id),['nuevo','presentada']);
 const indice=c.indiceAcusesIMSS(c.DOCSX);eq(c.WORKERS.filter(x=>c.bajaImssPendiente(x,indice)).map(x=>x.id),['baja'],'la campana avisa la baja sin presentar');
 // 4. Cada cambio de salario con SU acuse; un cambio sólo del sueldo semanal no lleva acuse
 const h=(id,t,f,a,d)=>({id,trabajador_id:t,fecha:f,accion:'MODIFICACION',datos_antes:a,datos_despues:d}),cambios=[h('c2','antigua','2026-12-15T18:00:00Z',{sd:340,sdi:357},{sd:360,sdi:378}),h('c1','antigua','2026-09-01T18:00:00Z',{sd:320,sdi:336},{sd:340,sdi:357}),h('c0','nuevo','2026-12-22T18:00:00Z',{sd:320,sdi:336,sal_semanal:2400},{sd:320,sdi:336,sal_semanal:2600})];
 const docs=[{trabajador_id:'antigua',categoria:'ACUSE_IMSS',subtipo:'MODIFICACION SALARIAL',fecha_doc:'2026-09-01'}];
 eq([...c.acusesPorCambio(cambios,docs,[])],['c1'],'el acuse de septiembre no ampara el cambio de diciembre');
 eq(cambios.map(x=>c.histCambiaSBC(x)),[true,true,false]);
 eq(c.ctrlMovimientosDeSalario([],cambios.filter(x=>c.histCambiaSBC(x)),docs).map(x=>[x.w.id,x.fecha,x.marcar,x.cambio]),[['antigua','2026-12-15',true,'SDI $357.00 → $378.00']]);
 eq(c.ctrlMovimientosDeSalario([],[h('c3','antigua','2026-12-15T18:00:00Z',{sdi:0},{sdi:378})],[]).map(x=>x.marcar),[false],'sin SDI anterior se muestra sin marcar');
 // 4 bis. Dos correcciones del mismo día se presentan en un solo aviso: su acuse ampara las dos.
 {const dos=[h('d2','antigua','2026-12-15T18:20:00Z',{sdi:378},{sdi:400}),h('d1','antigua','2026-12-15T18:00:00Z',{sdi:357},{sdi:378})],ac=[{trabajador_id:'antigua',categoria:'ACUSE_IMSS',subtipo:'MODIFICACION SALARIAL',fecha_doc:'2026-12-15'}];
  eq([[...c.acusesPorCambio(dos,ac,[])].sort(),c.ctrlMovimientosDeSalario([],dos,ac).length],[['d1','d2'],0],'un aviso por persona y día');}
 // 5. Presentar un cambio de salario se refleja en la ficha y nunca quita un acuse ya importado
 tablas.trabajadores=c.WORKERS;await c.ctrlFichaPresentada([{trabajador_id:'antigua',tipo:'MODIFICACION_SALARIO',fecha_efectiva:'2026-12-15'}]);
 eq([c.WORKERS[4].movimiento_imss,c.WORKERS[4].fecha_mov_imss],['MODIFICACION PRESENTADA','2026-12-15']);
 Object.assign(c.WORKERS[1],{movimiento_imss:'BAJA CON ACUSE',fecha_mov_imss:'2026-12-09'});await c.ctrlFichaPresentada([{trabajador_id:'baja',tipo:'BAJA',fecha_efectiva:'2026-12-09'}]);eq(c.WORKERS[1].movimiento_imss,'BAJA CON ACUSE');
 // 6. Importar el acuse acepta el movimiento de esa persona, tipo y fecha con folio y lote
 tablas.mov.push({id:'m1',trabajador_id:'baja',tipo:'BAJA',estado:'PENDIENTE',fecha_efectiva:'2026-12-09'},{id:'m2',trabajador_id:'baja',tipo:'BAJA',estado:'PENDIENTE',fecha_efectiva:'2026-11-01'});
 eq((await c.ctrlCerrarMovimientoAcuse(c.WORKERS[1],'BAJA','2026-12-09',{folio:'F1',lote:'L1'})).cerrados,1);
 eq(tablas.mov.map(x=>[x.estado,x.folio||'']),[['ACEPTADO','F1 · Lote L1'],['PENDIENTE','']]);
 eq((await c.ctrlCerrarMovimientoAcuse(c.WORKERS[1],'BAJA','2026-10-01',{folio:'F2'})).cerrados,0,'un acuse de otra fecha no cierra nada');
 console.log(`PASS documentos · acuses y movimientos: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
