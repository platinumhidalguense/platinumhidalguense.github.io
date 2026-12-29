/* Vacaciones, permisos y prima: no se resta dos veces el mismo periodo, se señalan los registros repetidos para anular el que sobra
   (nunca solos), un año mal escrito se detiene y una respuesta perdida no duplica. Código real de 23 y 114. */
const assert=require('node:assert/strict'),S=require('./soporte_correccion_retenciones.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
(async()=>{
 const obras=S.obras(),norte=obras[2],w=S.persona(101,S.NORTE,'SEMANAL',{fecha_alta:'2020-06-01'});
 const reg=(id,a,b,dias,x={})=>({id,trabajador_id:'w101',obra_id:S.NORTE,tipo:'VACACIONES',fecha_inicio:a,fecha_fin:b,dias,activo:true,notas:'',creado_por:'captura@prueba.local',created_at:'2026-07-20T15:00:00Z',updated_at:'v0',...x});
 const nuevo=async(vac=[],x={})=>{const h=await S.crear({obras:[norte],workers:[w],...x,tablas:{vacaciones:vac,prima_pagos:[],...x.tablas}});h.box.VAC=JSON.parse(JSON.stringify(vac));h.box.PRIMAS=[];h.box.PRIMAS_PERSONA=null;h.box.PRIMAS_LECTURA=0;h.box.leerPrestacionesTraslado=async()=>null;h.box.window.PLATINUM_PRESTACIONES_FUENTES={cargar:async()=>null};
  h.box.window.PLATINUM_PERSONAL={leer:async(t,k,f)=>{const r=await f(h.box.sb.from(t));if(r.error)throw Error('sin conexión');return {filas:r.data};}};
  h.box.loadObraData=async()=>{h.box.VAC=h.filas.vacaciones.map(v=>({...v}));h.box.PRIMAS=h.filas.prima_pagos.map(v=>({...v}));return true;};return h;};
 const pon=(h,a,b,dias,tipo='VACACIONES')=>{h.$('vc-tipo').value=tipo;h.$('vc-d1').value=a;h.$('vc-d2').value=b;h.$('vc-dias').value=String(dias);},abrir=h=>h.box.openVacForm('w101');
 const vivas=h=>h.filas.vacaciones.filter(v=>v.activo).map(v=>[v.tipo,v.fecha_inicio,v.fecha_fin,v.dias]);
 // 1) Otra persona registró las mismas vacaciones con esta ventana abierta.
 {const h=await nuevo();await abrir(h);pon(h,'2026-12-14','2026-12-15',2);h.filas.vacaciones.push(reg('otra','2026-12-14','2026-12-15',2));await h.box.saveVac('w101');
  eq(vivas(h).length,1,'no resta dos veces');ok(/Ya tiene vacaciones del 14\/12\/2026 al 15\/12\/2026, y esas fechas se enciman/.test(h.ultimo()),'dice cuáles: '+h.ultimo());
  await abrir(h);pon(h,'2026-12-15','2026-12-18',4);await h.box.saveVac('w101');eq(vivas(h).length,1,'tampoco si sólo se toca un día');
  h.filas.vacaciones.push(reg('perm','2026-12-21','2026-12-21',1,{tipo:'PERMISO SIN GOCE'}));await abrir(h);pon(h,'2026-12-21','2026-12-21',1,'PERMISO SIN GOCE');await h.box.saveVac('w101');eq(vivas(h).length,2,'un permiso del mismo día tampoco se repite');}
 // 2) Guardó y se perdió la respuesta; se corrigen los días y se guarda otra vez.
 {const h=await nuevo();await abrir(h);pon(h,'2026-12-14','2026-12-15',2);h.fallar('insert:vacaciones','perdida');h.fallar('select:vacaciones','red',{saltar:1});await h.box.saveVac('w101');ok(/no sabemos si el registro quedó guardado/.test(h.ultimo()),'no afirma nada: '+h.ultimo());
  pon(h,'2026-12-14','2026-12-18',5);await h.box.saveVac('w101');eq(vivas(h),[['VACACIONES','2026-12-14','2026-12-18',5]],'queda uno, con los cinco días');ok(/registrado: 5 día/.test(h.ultimo()),'el aviso coincide con lo guardado: '+h.ultimo());}
 // 3) Años imposibles y días que no cuadran.
 {const h=await nuevo();await abrir(h);pon(h,'0026-12-21','0026-12-22',2);await h.box.saveVac('w101');ok(/anterior a su ingreso \(01\/06\/2020\)/.test(h.ultimo()),h.ultimo());pon(h,'2062-12-21','2062-12-22',2);await h.box.saveVac('w101');ok(/más de un año de hoy/.test(h.ultimo()),h.ultimo());
  h.responder(false);pon(h,'2026-01-05','2026-12-22',2);await h.box.saveVac('w101');ok(/día\(s\) laborable\(s\)/.test(h.preguntas().at(-1)),'un periodo de casi un año con 2 días se pregunta');eq(vivas(h).length,0,'nada quedó guardado');}
 // 4) Las que ya estaban repetidas se señalan en el control y en la persona; nada se anula solo.
 {const dos=[reg('a','2026-07-16','2026-07-17',2),reg('b','2026-07-16','2026-07-17',2,{created_at:'2026-11-05T15:00:00Z',creado_por:'contador@prueba.local'}),reg('c','2026-08-03','2026-08-04',2),reg('d','2026-07-16','2026-07-16',1,{tipo:'INCAPACIDAD'})],h=await nuevo(dos);
  const r=h.box.vacRepetidos(h.box.VAC);eq([...r.keys()].sort(),['a','b'],'sólo el mismo tipo en los mismos días');
  await abrir(h);const t=h.$('modals').textContent.replace(/\s+/g,' ');ok(/Hay 2 registros repetidos/.test(t),'lo dice al abrir');ok(/05\/11\/2026/.test(t)&&/contador@prueba\.local/.test(t),'con fecha y autor de cada captura para saber cuál sobra');eq(vivas(h).length,4,'nada se anuló');
  h.filas.vacaciones[1].activo=false;await h.box.loadObraData();eq(h.box.vacRepetidos(h.box.VAC).size,0,'al anular el que sobra deja de avisar');
  const ajuste=x=>reg(x,'2026-06-01','2026-06-01',3,{origen:'IMPORTACION',notas:'AJUSTE DE SALDO '+x});eq(h.box.vacRepetidos([ajuste('1'),ajuste('2')]).size,0,'dos ajustes distintos no son repetidos');
  const inc=(id,i,f)=>reg(id,i,f,3,{tipo:'INCAPACIDAD'});eq([h.box.vacRepetidos([inc('1','2026-12-01','2026-12-03'),inc('2','2026-12-03','2026-12-05')]).size,h.box.vacRepetidos([inc('1','2026-12-01','2026-12-03'),inc('2','2026-12-01','2026-12-03')]).size],[0,2],'dos certificados que se tocan no son repetidos; con las mismas fechas, sí');}
 // 5) La misma prima ya la pagó otra persona.
 {const h=await nuevo();await abrir(h);await h.box.openPrimaPago('w101');const monto=h.$('pp-monto').value;ok(Number(monto)>0,'propone lo que falta');const periodo=h.box.primaVac(w,h.$('pp-anio')?.value==='1',[]).periodo;h.filas.prima_pagos.push({id:'pago',trabajador_id:'w101',obra_id:S.NORTE,periodo,monto:Number(monto),fecha_pago:'2026-12-28',activo:true,notas:'',updated_at:'v0'});
  h.responder(false);await h.box.savePrimaPago('w101');eq(h.filas.prima_pagos.length,1,'no se registra dos veces sin preguntar');ok(/falta \$0\.00 de prima/.test(h.preguntas().at(-1)),'dice que ya está cubierta: '+h.preguntas().at(-1));}
 // 6) Vacaciones después del aniversario: cuentan en el año siguiente y no en el saldo de hoy.
 {const h=await nuevo([reg('f','2027-06-07','2027-06-08',2)]),s=h.box.saldoVac(w);eq([s.gozados,s.siguientes],[0,2],'no gastan el saldo vigente');}
 console.log(`PASS vacaciones sin repetir: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
