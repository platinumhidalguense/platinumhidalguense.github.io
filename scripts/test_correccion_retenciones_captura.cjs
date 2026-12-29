/* Retenciones y control interno: dos personas (o dos pestañas) no registran dos veces lo mismo, una respuesta perdida no se repite
   y escribir sólo una nota no regresa el sueldo que otra persona corrigió. Código real de 08, 13 y 114. */
const assert=require('node:assert/strict'),S=require('./soporte_correccion_retenciones.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
(async()=>{
 const obras=S.obras(),norte=obras[2],w=S.persona(101,S.NORTE),activos=h=>h.filas.descuentos.filter(d=>d.activo&&d.recurrente);
 const nuevo=async(x={})=>{const h=await S.crear({obras:[norte],workers:[w],...x});h.box.SUELDOSINT=[];h.box.openDetail=()=>{};h.box.esVip=()=>true;return h;};
 const infonavit=(h,numero='1326000999')=>{h.box.openDescuento('w101');h.$('ds-tipo').value='INFONAVIT';h.box.dsModalidad();h.$('ds-credito').value=numero;h.$('ds-monto').value='345.98';h.$('ds-mensual').value='1500';};
 // 1) El mismo crédito, capturado por otra persona con esta ventana abierta.
 {const h=await nuevo();infonavit(h);h.filas.descuentos.push(S.credito('otro',w,345.98,'2026-12-29T10:00:00Z',{numero_credito:'1326000999'}));
  await h.box.saveDescuento('w101');eq(activos(h).length,1,'no queda dos veces');ok(/crédito INFONAVIT 1326000999 .* ya está registrado y activo \(\$345\.98\)/.test(h.ultimo()),'dice cuál y por cuánto: '+h.ultimo());}
 // 2) Al mismo tiempo: el servidor no admite el segundo y se explica sin claves.
 {const h=await nuevo();infonavit(h);h.fallar('insert:descuentos','',{codigo:'23505'});await h.box.saveDescuento('w101');eq(activos(h).length,0,'sin registro');
  ok(/ya está registrado y activo para esta persona/.test(h.ultimo())&&!/duplicate|constraint|23505/.test(h.ultimo()),'en claro: '+h.ultimo());}
 // 3) Guardó y se perdió la respuesta; tampoco se pudo releer. Guardar otra vez no crea otra.
 {const h=await nuevo();h.box.openDescuento('w101');h.$('ds-tipo').value='PRESTAMO';h.box.dsModalidad();h.$('ds-monto').value='200';
  h.fallar('insert:descuentos','perdida');h.fallar('select:descuentos','red',{saltar:1});await h.box.saveDescuento('w101');ok(/no sabemos si la retención quedó guardad/.test(h.ultimo()),'no afirma que no se guardó: '+h.ultimo());
  h.$('ds-monto').value='250';await h.box.saveDescuento('w101');eq(activos(h).map(d=>d.monto),[250],'queda una sola, con lo corregido');}
 // 4) Otra igual pregunta; sin poder revisar lo que ya tiene no se guarda.
 {const h=await nuevo();h.filas.descuentos.push(S.credito('p1',w,200,'2026-12-20T10:00:00Z',{tipo:'PRESTAMO',numero_credito:null}));const abre=()=>{h.box.openDescuento('w101');h.$('ds-tipo').value='PRESTAMO';h.box.dsModalidad();h.$('ds-monto').value='200';};
  abre();h.responder(false);await h.box.saveDescuento('w101');eq(activos(h).length,1,'se puede cancelar');ok(/ya tiene activa una retención igual/.test(h.preguntas().at(-1)),'pregunta');
  h.responder(true);await h.box.saveDescuento('w101');eq(activos(h).length,2,'si es otra, se registra');
  h.sanar();abre();h.fallar('select:descuentos','red');await h.box.saveDescuento('w101');eq(activos(h).length,2,'sin revisar no guarda');ok(/^No se guardó/.test(h.ultimo()),'lo dice');}
 // 5) Una retención a centavos: 0.001 no es un descuento.
 {const h=await nuevo();h.box.openDescuento('w101');h.$('ds-tipo').value='PRESTAMO';h.box.dsModalidad();h.$('ds-monto').value='0.001';await h.box.saveDescuento('w101');eq(activos(h).length,0,'0.001 no se guarda');
  h.$('ds-monto').value='30000000';h.responder(false);await h.box.saveDescuento('w101');eq(activos(h).length,0,'mayor que el sueldo se pregunta');ok(/mayor que el sueldo/.test(h.preguntas().at(-1)),'y dice por qué');}
 // 6) Control interno: sólo la nota.
 {const base={trabajador_id:'w101',obra_id:S.NORTE,sueldo_imss:2500,sueldo_real:2600,notas:null,updated_at:'2026-12-28T10:00:00Z'},h=await nuevo({admin:true,tablas:{sueldos_internos:[base]}});h.box.SUELDOSINT=[{...base}];
  h.box.openSueldoInterno('w101');Object.assign(h.filas.sueldos_internos[0],{sueldo_real:3100,updated_at:'2026-12-29T11:00:00Z'});h.$('si-notas').value='REVISADO';await h.box.siGuardar('w101');
  eq(h.filas.sueldos_internos[0].sueldo_real,3100,'conserva lo que corrigió la otra persona');ok(/Otra persona cambió este control/.test(h.ultimo())&&/3,?100\.00/.test(h.ultimo()),'y lo muestra: '+h.ultimo());eq([h.$('si-real').value,h.$('si-notas').value],['3100','REVISADO'],'la ventana trae lo actual y la nota escrita');
  await h.box.siGuardar('w101');eq([h.filas.sueldos_internos[0].sueldo_real,h.filas.sueldos_internos[0].notas],[3100,'REVISADO'],'al volver a guardar entra la nota');}
 {const base={trabajador_id:'w101',obra_id:S.NORTE,sueldo_imss:2500,sueldo_real:2600,notas:null,updated_at:'2026-12-28T10:00:00Z'},h=await nuevo({admin:true,tablas:{sueldos_internos:[base]}});h.box.SUELDOSINT=[{...base}];
  h.box.openSueldoInterno('w101');h.$('si-real').value='-5';await h.box.siGuardar('w101');eq(h.filas.sueldos_internos[0].sueldo_real,2600,'un sueldo negativo no se guarda');
  h.$('si-real').value='2700';h.fallar('update:sueldos_internos','perdida');await h.box.siGuardar('w101');eq(h.filas.sueldos_internos[0].sueldo_real,2700,'guardado');ok(/guardado\.$/.test(h.ultimo())&&!/Otra persona/.test(h.ultimo()),'reconoce lo propio aunque se perdió la respuesta: '+h.ultimo());
  h.box.openSueldoInterno('w101');Object.assign(h.filas.sueldos_internos[0],{sueldo_real:3300,updated_at:'2026-12-29T12:00:00Z'});await h.box.siBorrar('w101');eq(h.filas.sueldos_internos.length,1,'no quita lo que otra persona acaba de cambiar');ok(/No se quitó/.test(h.ultimo()),'y lo dice');
  await h.box.siBorrar('w101');eq(h.filas.sueldos_internos.length,0,'ya revisado, sí se quita');}
 console.log(`PASS captura de retenciones y control interno: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
