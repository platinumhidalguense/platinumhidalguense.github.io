// Una captura deja un solo registro aunque se pierda la respuesta, se repita el clic o se vuelva a intentar; y al terminar no toca la ventana de otra captura.
'use strict';
const {pantallas,settle,assert}=require('./soporte_imss.cjs');
const CASOS={
 movimiento:{t:'control_movimientos_seguridad_social',abrir:'openCtrlNuevoMovimiento()',campos:{'cm-w':'w101','cm-t':'BAJA','cm-sol':'2026-12-22','cm-efe':'2026-12-22'},boton:'Guardar'},
 documento:{t:'control_documentos_cumplimiento',abrir:'openCtrlNuevoDocumento()',campos:{'cd-n':'POLIZA DE PRUEBA','cd-fol':'F-1'},boton:'Guardar'},
 incidente:{t:'control_incidentes_laborales',abrir:'openCtrlNuevoIncidente()',campos:{'ci-w':'w101','ci-lu':'PATIO','ci-de':'DESCRIPCION DE PRUEBA'},boton:'Guardar'},
 caso:{t:'control_casos_imss',abrir:'openCtrlNuevoCasoIMSS()',campos:{'im-w':'w101','im-d':'2026-12-01','im-h':'2026-12-03'},boton:'Guardar caso'},
 st7:{t:'control_st7_acuses',abrir:'openCtrlNuevoST7()',campos:{'st7-w':'w101','st7-folio':'ST7-PRUEBA','st7-de':'QUIEN ENTREGA','st7-por':'QUIEN RECIBE'},boton:'Guardar recepción',unico:{nombre:'st7_folio',campos:['obra_id','folio_st7']}},
 altaCorta:{t:'control_altas_bajas_cortas',abrir:'openCtrlNuevaAltaCorta()',antes:p=>Object.assign(p.c.WORKERS[0],{fecha_alta:'2026-12-21',fecha_baja:'2026-12-22'}),campos:{'ab-w':'w101','ab-sem':'39','ab-est':'PENDIENTE'},boton:'Guardar'},
 cuadrilla:{t:'cuadrillas',abrir:'openCuadrillas()',campos:{'cu-contr':'CONTRATISTA UNO','cu-nom':'CUADRILLA NUEVA'},boton:'Agregar',unico:{nombre:'ux_cuadrilla_obra_contr_nombre',campos:['obra_id','contratista','nombre']}}
};
(async()=>{let n=0;
 for(const [nombre,x] of Object.entries(CASOS)){
  const nueva=async()=>{const p=pantallas({cuadrillas:[]},{unicos:x.unico?{[x.t]:x.unico}:{}});x.antes?.(p);await p.correr(x.abrir);await settle(3);p.poner(x.campos);p.textos();return p;},filas=p=>(p.db.t[x.t]||[]).length;
  // La respuesta se pierde: se comprueba, se dice que quedó y hay uno.
  {const p=await nueva();p.db.fallas=[{que:'insert:'+x.t,modo:'perdida'}];await p.pulsar(x.boton);await settle(4);const d=p.textos();assert.equal(filas(p),1,nombre);assert(d.length===1&&d[0].startsWith('ok'),nombre+' perdida: '+d);}
  // Tampoco se pudo comprobar: no afirma nada, conserva lo escrito y el reintento no crea otro.
  {const p=await nueva();p.db.fallas=[{que:'insert:'+x.t,modo:'perdida'},{que:'select:'+x.t,modo:'red',tras:'insert:'+x.t}];await p.pulsar(x.boton);await settle(4);let d=p.textos();
   assert(d.length===1&&d[0].startsWith('err')&&/no sabemos si/.test(d[0]),nombre+' sin comprobar: '+d);assert(p.boton(x.boton)&&!p.boton(x.boton).disabled,nombre+' sigue abierta');
   await p.pulsar(x.boton);await settle(4);d=p.textos();assert.equal(filas(p),1,nombre+' reintento');assert(d.at(-1).startsWith('ok'),nombre+' reintento: '+d);}
  // Sin conexión no se guardó: lo dice y el siguiente intento sí entra.
  {const p=await nueva();p.db.fallas=[{que:'insert:'+x.t,modo:'red'}];await p.pulsar(x.boton);await settle(4);assert.match(p.textos().join(),/No se guardó porque se cortó/,nombre);assert.equal(filas(p),0);await p.pulsar(x.boton);await settle(4);assert.equal(filas(p),1,nombre);}
  // Doble clic, y otra captura abierta mientras guardaba: queda uno y lo que se estaba escribiendo sigue ahí.
  {const p=await nueva();let soltar;p.db.freno=new Promise(r=>soltar=r);const z=p.boton(x.boton),a=p.pulsar(z),b=p.pulsar(z);await settle(4);p.c.modal('<input id="otra" value="LO QUE ESCRIBIA">');soltar();await a;await b;await settle(4);
   assert.equal(filas(p),1,nombre+' doble clic');assert.equal(p.c.$('otra')?.value,'LO QUE ESCRIBIA',nombre+' respeta la otra captura');}
  n++;
 }
 // Nota de seguimiento: respuesta perdida y reintento dejan una sola nota.
 {const inc={id:'i1',obra_id:'A',trabajador_id:'w101',trabajador_nombre:'PERSONA UNO',tipo:'INCIDENTE',severidad:'LEVE',estado:'EN_SEGUIMIENTO',calificacion:'PENDIENTE_AUTORIDAD',fecha_hora:'2026-12-20T10:00:00Z',updated_at:'v0'},notas=p=>p.db.t.control_incidentes_laborales[0].seguimiento.split('\n\n').length;
  const p=pantallas({control_incidentes_laborales:[inc]});await p.correr('openCtrlIncidentes()');await p.correr("openCtrlSeguimientoInc('i1')");p.poner({'cis-seg':'SE ENTREGO EQUIPO'});p.textos();
  p.db.fallas=[{que:'update:control_incidentes_laborales',modo:'perdida'},{que:'select:control_incidentes_laborales',modo:'red'}];await p.pulsar('Guardar nota');await settle(4);assert.match(p.textos().join(),/no sabemos si la nota quedó/);assert.equal(p.c.$('cis-seg').value,'SE ENTREGO EQUIPO');
  await p.pulsar('Guardar nota');await settle(4);assert(p.textos().at(-1).startsWith('ok'));assert.equal(notas(p),1);n++;}
 // Movimientos detectados en las fichas: dice cuántos quedaron de verdad y repetirlo no los duplica.
 {const p=pantallas({}),t='control_movimientos_seguridad_social',filas=()=>p.db.t[t].length;await p.correr('ctrlSincronizarMovimientos()');await settle(4);p.textos();p.db.fallas=[{que:'insert:'+t,modo:'perdida'},{que:'select:'+t,modo:'red',tras:'insert:'+t}];
  await p.pulsar('Agregar los marcados');await settle(4);assert.match(p.textos().join(),/no sabemos si la lista/);assert.equal(filas(),3);await p.pulsar('Agregar los marcados');await settle(4);assert.match(p.textos().join(),/^ok: 3 movimiento\(s\) agregado/);assert.equal(filas(),3);
  // Otra persona ya había agregado uno: se agregan los que faltan y se dice.
  const q=pantallas({});await q.correr('ctrlSincronizarMovimientos()');await settle(4);q.textos();q.db.t[t]=[{id:'z',obra_id:'A',trabajador_id:'w102',tipo:'ALTA',fecha_efectiva:'2026-12-01',estado:'PRESENTADO',canales:[]}];await q.pulsar('Agregar los marcados');await settle(4);
  assert.match(q.textos().join(),/2 movimiento\(s\) agregado\(s\)\. 1 ya estaba en la lista/);assert.equal(q.db.t[t].length,3);n++;}
 // «Regresar un paso» con la respuesta perdida: el segundo intento no regresa dos.
 {const PASO={ACEPTADO:'PRESENTADO',PRESENTADO:'PREPARADO'},t='control_movimientos_seguridad_social',p=pantallas({[t]:[{id:'m1',obra_id:'A',trabajador_id:'w101',trabajador_nombre:'PERSONA UNO',tipo:'BAJA',estado:'ACEPTADO',folio:'L-1',fecha_solicitud:'2026-12-21',fecha_efectiva:'2026-12-21',canales:[],updated_at:'v0'}]}),f=p.db.t[t][0];let veces=0;
  p.db.sb.rpc=async nombre=>{if(nombre!=='control_movimiento_ss_corregir')return {data:null,error:null};f.estado=PASO[f.estado];if(veces++)return {data:{},error:null};p.db.fallas=[{que:'select:'+t,modo:'red'}];return {data:null,error:{message:'TypeError: Failed to fetch',code:''}};};
  await p.correr('openCtrlMovimientos()');await p.correr("openCtrlCorregirMov('m1')");await p.pulsar('Regresar a');p.poner({'ctrl-motivo':'Se aceptó por error'});await p.pulsar('Guardar');await settle(4);assert.equal(f.estado,'PRESENTADO');
  assert.match(p.ventana(),/no sabemos si la corrección/);await p.pulsar('Guardar');await settle(4);assert.equal(f.estado,'PRESENTADO','no regresa dos pasos');assert.equal(veces,1);n++;}
 // Mientras guardaba se volvió a la lista: al terminar la lista se lee otra vez y lo guardado sale; así nadie lo captura de nuevo.
 for(const [nombre,lista,seVe] of [['movimiento','openCtrlMovimientos()',/#101/],['documento','openCtrlDocumentos()',/POLIZA DE PRUEBA/],['incidente','openCtrlCasosIMSS()',/DESCRIPCION DE PRUEBA|PATIO/],['caso','openCtrlCasosIMSS()',/#101/],['st7','openCtrlST7()',/ST7-PRUEBA/],['altaCorta','openCtrlAltasCortas()',/#101/]]){
  const x=CASOS[nombre],p=pantallas({cuadrillas:[]});x.antes?.(p);await p.correr(x.abrir);await settle(3);p.poner(x.campos);let soltar;p.db.freno=new Promise(r=>soltar=r);const a=p.pulsar(x.boton);await settle(3);
  await p.correr(lista);assert.doesNotMatch(p.ventana(),seVe,nombre+': la lista se leyó antes de guardar');soltar();p.db.freno=null;await a;await settle(4);assert.match(p.ventana(),seVe,nombre+': lo guardado sale en la lista');assert.equal(p.db.t[x.t].length,1,nombre);n++;}
 // La misma incapacidad otra vez: con el mismo folio se dice que ya está y no se ofrece repetirla; sin folio se pregunta; el certificado que sigue entra sin preguntas.
 {const preguntas=[],p=pantallas({cuadrillas:[]}),filas=()=>p.db.t.control_casos_imss.length;p.c.confirm=m=>{preguntas.push(m);return false;};
  const captura=async(desde,hasta,folio)=>{await p.correr('openCtrlNuevoCasoIMSS()');await settle(3);p.poner({'im-w':'w101','im-d':desde,'im-h':hasta,'im-f':folio});p.textos();await p.pulsar('Guardar caso');await settle(4);return p.textos().join();};
  await captura('2026-12-21','2026-12-23','AB1');assert.equal(filas(),1);
  assert.match(await captura('2026-12-21','2026-12-23','AB1'),/^err: No se guardó: .* ya tiene el certificado con folio AB1, del .*«Editar»/);assert.deepEqual([filas(),preguntas.length],[1,0],'mismo folio: no pregunta ni repite');
  await captura('2026-12-21','2026-12-23','');assert.deepEqual([filas(),preguntas.length],[1,1]);assert.match(preguntas[0],/ya tiene un caso IMSS .*AB1/);
  await captura('2026-12-24','2026-12-26','AB2');assert.deepEqual([filas(),preguntas.length],[2,1],'el certificado que sigue no pregunta');n++;}
 // Las listas se leen en palabras y se guarda la misma clave de siempre; «Corregir movimiento» lo llama igual que la lista.
 {const caso={id:'c1',obra_id:'A',trabajador_id:'w101',tipo_caso:'INCAPACIDAD',ramo_certificado:'RIESGO_TRABAJO',tipo_certificado:'SIN_CERTIFICADO',certificado_desde:'2026-12-01',certificado_hasta:'2026-12-03',estado:'ABIERTO',control_casos_imss_semanas:[],updated_at:'v0'},
   corta={id:'a1',obra_id:'A',trabajador_id:'w101',semana:39,estado_servicio:'SIN_SERVICIO_CONFIRMADO',fecha_alta_base:'2026-12-21',fecha_baja_base:'2026-12-22',updated_at:'v0'},
   p=pantallas({cuadrillas:[],control_movimientos_seguridad_social:[{id:'m1',obra_id:'A',trabajador_id:'w101',trabajador_nombre:'PERSONA UNO',tipo:'MODIFICACION_SALARIO',estado:'PRESENTADO',fecha_solicitud:'2026-12-21',fecha_efectiva:'2026-12-21',canales:[],updated_at:'v0'}]});
  await p.correr('window._CTRLIMSS='+JSON.stringify([caso])+';window._CTRLALT='+JSON.stringify([corta]));
  for(const [abrir,listas] of [['openCtrlNuevoCasoIMSS()',{'im-r':'RIESGO_TRABAJO','im-tc':'SIN_CERTIFICADO'}],["openCtrlEditarCasoIMSS('c1')",{'ime-r':'RIESGO_TRABAJO','ime-tc':'SIN_CERTIFICADO'}],['openCtrlNuevoDocumento()',{'cd-t':'OPINION_32D','cd-es':'EN_TRAMITE'}],["openCtrlEditarAltaCorta('a1')",{'abe-est':'SIN_SERVICIO_CONFIRMADO'}]]){
   await p.correr(abrir);await settle(3);
   for(const [id,clave] of Object.entries(listas)){const o=[...p.c.$(id).querySelectorAll('option')];assert.deepEqual(o.filter(x=>x.textContent.includes('_')).map(x=>x.textContent),[],id+' sin claves a la vista');assert(o.some(x=>(x.getAttribute('value')??x.textContent)===clave),id+' conserva la clave '+clave);}
  }
  await p.correr('openCtrlNuevoDocumento()');p.poner({'cd-t':'OPINION_32D','cd-n':'OPINION DE PRUEBA'});await p.pulsar('Guardar');await settle(4);assert.equal(p.db.t.control_documentos_cumplimiento[0].tipo,'OPINION_32D');await p.correr('openCtrlDocumentos()');assert.match(p.ventana(),/OPINION 32D/);
  await p.correr('openCtrlMovimientos()');assert.match(p.ventana(),/Cambio de salario/);await p.correr("openCtrlCorregirMov('m1')");assert.match(p.ventana(),/PERSONA UNO · Cambio de salario ·/);n++;}
 console.log(`OK una captura, un registro: ${n} pantallas`);
})().catch(e=>{console.error(e);process.exit(1);});
