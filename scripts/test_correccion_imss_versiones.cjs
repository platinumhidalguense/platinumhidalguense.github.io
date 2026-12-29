// Dos personas en el mismo registro: lo que una ya guardó no lo borra la otra, se le avisa y lo que escribió no se pierde.
'use strict';
const {pantallas,settle,assert}=require('./soporte_imss.cjs');
(async()=>{let n=0;
 const cuad=()=>pantallas({cuadrillas:[{id:'c1',obra_id:'A',contratista:'CONTRATISTA UNO',nombre:'ALBAÑILES',lider_id:'w101',orden:1,activa:true,updated_at:'v0'},{id:'c2',obra_id:'A',contratista:'CONTRATISTA UNO',nombre:'FIERREROS',activa:true,updated_at:'v0'}],trabajadores:[]});
 // Cuadrilla: otra persona cambió nombre y cabeza.
 {const p=cuad();p.c.CUADS=p.db.t.cuadrillas.map(x=>({...x}));p.correr('openCuadrillas()');p.correr("openEditCuadrilla('c1')");p.db.cambiar('cuadrillas','c1',{nombre:'ACABADOS',lider_id:'w102'});
  p.poner({'ec-orden':'7'});await p.pulsar('Guardar cambios');await settle(3);const d=p.textos();assert(/^err: No se guardó: otra persona cambió esta cuadrilla/.test(d.at(-1)),String(d));
  const f=p.db.t.cuadrillas[0];assert.deepEqual([f.nombre,f.lider_id,f.orden],['ACABADOS','w102',1]);assert(p.c.$('ec-orden'),'la ventana sigue abierta');
  p.c.closeModal2();p.correr("openEditCuadrilla('c1')");assert.equal(p.c.$('ec-nom').value,'ACABADOS','al abrirla otra vez ya se ve lo nuevo');p.poner({'ec-orden':'7'});await p.pulsar('Guardar cambios');await settle(3);assert(p.textos().at(-1).startsWith('ok'));assert.deepEqual([f.nombre,f.orden],['ACABADOS',7]);n++;}
 // Cuadrilla que otra persona inactivó: no revive. Al inactivarla, sólo se mueve a quien sigue en ella y un corte se termina con otro intento.
 {const p=cuad();p.c.CUADS=p.db.t.cuadrillas.map(x=>({...x}));p.correr('openCuadrillas()');p.correr("openEditCuadrilla('c1')");p.db.cambiar('cuadrillas','c1',{activa:false});await p.pulsar('Guardar cambios');await settle(3);
  assert(/ahora está inactiva/.test(p.textos().at(-1)));assert.equal(p.db.t.cuadrillas[0].activa,false);
  const q=cuad();q.db.t.trabajadores=[{id:'w101',obra_id:'A',id_cuadrilla:'c1'},{id:'w102',obra_id:'A',id_cuadrilla:'c9'}];q.c.WORKERS[0].id_cuadrilla=q.c.WORKERS[1].id_cuadrilla='c1';q.c.CUADS=q.db.t.cuadrillas.map(x=>({...x}));q.correr('openCuadrillas()');q.correr("openEditCuadrilla('c1')");
  q.poner({'ec-activa':'0','ec-mover':'c2'});q.db.fallas=[{que:'update:trabajadores',modo:'red'}];await q.pulsar('Guardar cambios');await settle(3);assert(/ya quedó inactiva, pero se cortó/.test(q.textos().at(-1)));
  await q.pulsar('Guardar cambios');await settle(3);assert(q.textos().at(-1).startsWith('ok'));assert.deepEqual(q.db.t.trabajadores.map(x=>x.id_cuadrilla),['c2','c9'],'a quien otra persona ya movió no se le toca');n++;}
 const inc=()=>({id:'i1',obra_id:'A',trabajador_id:'w101',trabajador_nombre:'PERSONA UNO',tipo:'INCIDENTE',severidad:'LEVE',estado:'EN_SEGUIMIENTO',calificacion:'PENDIENTE_AUTORIDAD',fecha_hora:'2026-12-20T10:00:00Z',updated_at:'v0'});
 const abreInc=async()=>{const p=pantallas({control_incidentes_laborales:[inc()]});await p.correr('openCtrlIncidentes()');await p.correr("openCtrlSeguimientoInc('i1')");p.textos();p.poner({'cis-seg':'SE LE LLAMO A SU CASA'});return {p,f:p.db.t.control_incidentes_laborales[0]};};
 // Incidente: una nota no reabre ni quita la calificación que otra persona registró, y lo dice.
 {const {p,f}=await abreInc();p.db.cambiar('control_incidentes_laborales','i1',{estado:'CERRADO',calificacion:'SI_TRABAJO'});await p.pulsar('Guardar nota');await settle(4);assert.deepEqual([f.estado,f.calificacion],['CERRADO','SI_TRABAJO']);assert.match(f.seguimiento,/SE LE LLAMO/);assert.match(p.textos().at(-1),/ahora está cerrado/);}
 // Si además se cambiaba el estado, no se guarda encima: se muestra cómo quedó y el texto sigue escrito.
 {const {p,f}=await abreInc();p.poner({'cis-est':'CERRADO'});p.db.cambiar('control_incidentes_laborales','i1',{calificacion:'NO_TRABAJO'});await p.pulsar('Guardar nota');await settle(4);assert.deepEqual([f.estado,f.calificacion,f.seguimiento||null],['EN_SEGUIMIENTO','NO_TRABAJO',null]);
  assert.match(p.textos().at(-1),/^err: No se guardó: otra persona cambió este incidente.*No es de trabajo.*Tu nota sigue escrita/);assert.equal(p.c.$('cis-seg').value,'SE LE LLAMO A SU CASA');}
 // Cancelado por otra persona: no se guarda y se dice.
 {const {p,f}=await abreInc();p.db.cambiar('control_incidentes_laborales','i1',{estado:'CANCELADO'});await p.pulsar('Guardar nota');await settle(4);assert.equal(f.estado,'CANCELADO');assert.match(p.textos().at(-1),/^err: .*cancelad/);n++;}
 // Caso del IMSS, en seguimiento y en edición: el folio que otra persona capturó no se borra.
 for(const [abrir,campo,boton] of [["openCtrlActualizarCasoIMSS('k1')",'imu-nota','Guardar'],["openCtrlEditarCasoIMSS('k1')",'ime-nota','Guardar']]){
  const p=pantallas({control_casos_imss:[{id:'k1',obra_id:'A',trabajador_id:'w101',tipo_caso:'INCAPACIDAD',ramo_certificado:'ENFERMEDAD_GENERAL',tipo_certificado:'INICIAL',estado:'EN_SEGUIMIENTO',certificado_desde:'2026-12-01',certificado_hasta:'2026-12-03',dias_certificados:3,updated_at:'v0',control_casos_imss_semanas:[]}]}),f=p.db.t.control_casos_imss[0];
  await p.correr('openCtrlCasosIMSS()');await p.correr(abrir);p.textos();p.poner({[campo]:'NOTA DE PRUEBA'});p.db.cambiar('control_casos_imss','k1',{folio_certificado:'FOLIO-OTRO',folio_st7:'ST7-OTRO'});await p.pulsar(boton);await settle(4);
  assert.deepEqual([f.folio_certificado,f.folio_st7,f.observaciones_operativas||null],['FOLIO-OTRO','ST7-OTRO',null],abrir);assert.match(p.textos().at(-1),/^err: Otra persona cambió este caso/);assert.equal(p.c.$(campo).value,'NOTA DE PRUEBA');n++;}
 // Alta y baja corta.
 {const p=pantallas({control_altas_bajas_cortas:[{id:'a1',obra_id:'A',trabajador_id:'w101',anio:2026,semana:39,estado_servicio:'PENDIENTE',fecha_alta_base:'2026-12-21',fecha_baja_base:'2026-12-22',updated_at:'v0'}]}),f=p.db.t.control_altas_bajas_cortas[0];
  await p.correr('openCtrlAltasCortas()');await p.correr("openCtrlEditarAltaCorta('a1')");p.textos();p.poner({'abe-nota':'MI NOTA'});p.db.cambiar('control_altas_bajas_cortas','a1',{estado_servicio:'CON_SERVICIO',fecha_alta_idse:'2026-12-21'});await p.pulsar('Guardar');await settle(4);
  assert.deepEqual([f.estado_servicio,f.fecha_alta_idse,f.observaciones||null],['CON_SERVICIO','2026-12-21',null]);assert.match(p.textos().at(-1),/^err: Otra persona/);n++;}
 // Movimiento que otra persona ya presentó y aceptó: «No aplica» no lo cancela y dice cómo quedó.
 {const p=pantallas({control_movimientos_seguridad_social:[{id:'m1',obra_id:'A',trabajador_id:'w101',trabajador_nombre:'PERSONA UNO',trabajador_numero:101,tipo:'BAJA',estado:'PENDIENTE',fecha_solicitud:'2026-12-21',fecha_efectiva:'2026-12-21',canales:['IMSS'],updated_at:'v0'}]}),f=p.db.t.control_movimientos_seguridad_social[0];
  await p.correr('openCtrlMovimientos()');await settle(3);p.textos();p.db.cambiar('control_movimientos_seguridad_social','m1',{estado:'ACEPTADO',folio:'IDSE-1'});await p.pulsar('No aplica');await settle(4);assert.deepEqual([f.estado,f.folio],['ACEPTADO','IDSE-1']);assert.match(p.textos().join(),/Otra persona ya cambió este movimiento: PERSONA UNO ahora está aceptado con folio IDSE-1/);n++;}
 // Dos personas regresan el mismo movimiento: la segunda no lo regresa otro paso; se le dice cómo quedó y su motivo no se pierde.
 {const PASO={ACEPTADO:'PRESENTADO',PRESENTADO:'PREPARADO'},t='control_movimientos_seguridad_social',p=pantallas({[t]:[{id:'m1',obra_id:'A',trabajador_id:'w101',trabajador_nombre:'PERSONA UNO',tipo:'BAJA',estado:'ACEPTADO',folio:'L-1',fecha_solicitud:'2026-12-21',fecha_efectiva:'2026-12-21',canales:[],updated_at:'v0'}]}),f=p.db.t[t][0];let veces=0;
  p.db.sb.rpc=async nombre=>{if(nombre==='control_movimiento_ss_corregir'){veces++;f.estado=PASO[f.estado];}return {data:{},error:null};};
  const abrir=async()=>{await p.correr('openCtrlMovimientos()');await p.correr("openCtrlCorregirMov('m1')");await p.pulsar('Regresar a');p.poner({'ctrl-motivo':'SE ACEPTO POR ERROR'});};
  await abrir();f.estado='PRESENTADO';await p.pulsar('Guardar');await settle(4);assert.equal(f.estado,'PRESENTADO','no regresa dos pasos');assert.equal(veces,0);
  assert.match(p.ventana(),/otra persona ya cambió este movimiento y ahora está presentado/);assert.equal(p.c.$('ctrl-motivo').value,'SE ACEPTO POR ERROR');
  f.estado='ACEPTADO';await abrir();await p.pulsar('Guardar');await settle(4);assert.deepEqual([f.estado,veces],['PRESENTADO',1],'sin nadie más, el camino normal sigue igual');n++;}
 console.log(`OK dos personas en el mismo registro: ${n} pantallas`);
})().catch(e=>{console.error(e);process.exit(1);});
