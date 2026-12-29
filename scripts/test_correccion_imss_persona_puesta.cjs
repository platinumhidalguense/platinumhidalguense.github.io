// Desde la ficha de una persona, el incidente, la incapacidad y el ST-7 se abren con ella ya elegida y al terminar se vuelve a su expediente. Datos ficticios.
// Desde la lista de todo el centro nadie viene elegido.
const {pantallas,settle,assert}=require('./soporte_imss.cjs');
(async()=>{let n=0;
 const inc=(id,no,folio)=>({id,obra_id:'A',trabajador_id:'w'+no,trabajador_numero:no,trabajador_nombre:'PERSONA '+no,fecha_hora:'2026-12-20T16:00:00+00:00',tipo:'ACCIDENTE',severidad:'LEVE',estado:'ABIERTO',folio_st7:folio,lugar:'PATIO',updated_at:'v0'}),
  abrir=()=>pantallas({control_incidentes_laborales:[inc('i1',102,'ST7-DE-DOS'),inc('i2',103,'ST7-DE-TRES')],control_casos_imss:[],control_st7_acuses:[],control_casos_imss_semanas:[]}),
  elegido=(p,campo)=>[...p.c.$(campo).querySelectorAll('option')].filter(o=>o.hasAttribute('selected')&&o.value).map(o=>o.value).join(),
  de=async(p,quien)=>{const v=p.ventana();assert.match(v,quien==='todos'?/Expediente único/:/Sólo se muestra a #102/);assert.equal(/#103/.test(v),quien==='todos','la otra persona sólo se ve en la lista del centro');};
 // Los tres botones, desde la ficha de la 102 y desde el centro.
 for(const [boton,campo] of [['＋ Incidente','ci-w'],['Incapacidad / importar certificado','im-w'],['Recepción ST-7','st7-w']]){
  const p=abrir();await p.correr("openCtrlIncidentes('w102')");await de(p,'una');await p.pulsar(boton);await settle(3);assert.equal(elegido(p,campo),'w102',boton+': la persona ya viene elegida');
  if(campo==='st7-w'){assert.equal(p.c.$('st7-folio').value,'ST7-DE-DOS','trae el folio de su incidente');assert.match(p.c.$('st7-inc').innerHTML,/value="i1"/);assert.doesNotMatch(p.c.$('st7-inc').innerHTML,/value="i2"/);}
  await p.pulsar('Cancelar');await settle(3);await de(p,'una');
  await p.pulsar('Ver a todo el centro');await settle(3);await de(p,'todos');await p.pulsar(boton);await settle(3);assert.equal(elegido(p,campo),'',boton+': desde el centro nadie viene elegido');
  await p.pulsar('Cancelar');await settle(3);await de(p,'todos');n++;}
 // Guardar también regresa al expediente de esa persona, con lo nuevo a la vista.
 {const p=abrir();await p.correr("openCtrlIncidentes('w102')");await p.pulsar('＋ Incidente');p.poner({'ci-w':elegido(p,'ci-w'),'ci-lu':'BODEGA NUEVA','ci-de':'CAIDA DE PRUEBA'});await p.pulsar('Guardar');await settle(4);
  assert.equal(p.db.t.control_incidentes_laborales.filter(x=>x.trabajador_id==='w102').length,2);await de(p,'una');assert.match(p.ventana(),/BODEGA NUEVA/);n++;}
 // Desde la ficha de una persona se captura a otra: lo guardado queda a la vista (lista del centro o calendario de esa persona), no una lista vacía.
 {const p=abrir();await p.correr("openCtrlIncidentes('w102')");await p.pulsar('＋ Incidente');p.poner({'ci-w':'w103','ci-lu':'BODEGA NUEVA','ci-de':'CAIDA DE PRUEBA'});await p.pulsar('Guardar');await settle(4);await de(p,'todos');assert.match(p.ventana(),/BODEGA NUEVA/);
  const q=abrir();await q.correr("openCtrlIncidentes('w102')");await q.pulsar('Incapacidad / importar certificado');await settle(3);q.poner({'im-w':'w103','im-d':'2026-12-21','im-h':'2026-12-23'});await q.pulsar('Guardar caso');await settle(4);assert.match(q.ventana(),/Calendario de incapacidad/);assert.match(q.ventana(),/#103/);
  const r=abrir();await r.correr("openCtrlIncidentes('w102')");await r.pulsar('Recepción ST-7');await settle(3);r.poner({'st7-w':'w103','st7-inc':'','st7-folio':'ST7-NUEVO','st7-de':'QUIEN ENTREGA','st7-por':'QUIEN RECIBE'});await r.pulsar('Guardar recepción');await settle(4);await de(r,'todos');assert.match(r.ventana(),/ST7-NUEVO/);n++;}
 // Sin registros se dice de quién se habla, y al cambiar de centro no se queda la persona del anterior.
 {const p=abrir();await p.correr("openCtrlIncidentes('w101')");assert.match(p.ventana(),/No hay .* de esta persona/);assert.doesNotMatch(p.ventana(),/en este centro/);
  p.c.WORKERS=p.c.WORKERS.filter(w=>w.id!=='w101');await p.correr('openCtrlCasosIMSS()');assert.match(p.ventana(),/#102/);assert.doesNotMatch(p.ventana(),/Sólo se muestra a/);n++;}
 console.log(`OK la persona ya viene puesta desde su ficha: ${n} recorridos`);
})().catch(e=>{console.error(e);process.exit(1);});
