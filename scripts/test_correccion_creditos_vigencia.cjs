// Un crédito está vigente por FECHAS (alta en el sistema, día de México, ≤ último día del periodo del centro del trabajador),
// nunca por comparar números de semana. Ejecuta el código real con datos ficticios.
const assert=require('node:assert/strict'),S=require('./soporte_correccion_creditos.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
(async()=>{
 const obras=S.obras(),q=S.persona(161,S.QUIN,'QUINCENAL'),j=S.persona(167,S.JIRE,'QUINCENAL'),a=S.persona(101,S.NORTE),b=S.persona(182,S.SUR);
 const desc=[S.credito('dq',q,1250.4,'2026-09-14T15:00:00Z'),S.credito('dj',j,1420.6,'2026-11-10T15:00:00Z'),S.credito('da',a,388.15,'2026-10-14T15:00:00Z'),
  // 23:30 del domingo 25/10 en México ya es lunes 26 en hora universal: pertenece a la semana que termina el 25.
  S.credito('db',b,398.2,'2026-10-26T05:30:00Z')];
 const h=await S.crear({obras,periodos:S.periodos(),workers:[q,j,a,b],desc}),B=h.box;
 const ret=(w,s)=>B.descuentosDe(w,s).total;
 // Quincenal PLATINUM: alta del 14/09 = quincena 17 (1–15 sep). Antes daba $0 porque 24 < semana 25 del centro.
 eq(['S16','S17','S23','S24'].map(s=>ret(q,s)),[0,1250.4,1250.4,1250.4],'quincenal PLATINUM');
 // JIRE: claves no cronológicas. Alta el 10/11 = clave 33; las claves 25 y 1 son posteriores aunque su número sea menor.
 h.abrirCentro(S.JIRE);eq(['S33','S34','S35','S25','S1'].map(s=>ret(j,s)),[1420.6,1420.6,1420.6,1420.6,1420.6],'JIRE');
 // Semanal: semana 42 (12–18 oct) sí, la 41 no; semana 53 y 54 (cambio de año) también.
 h.abrirCentro(S.NORTE);eq(['S41','S42','S52','S53','S54'].map(s=>ret(a,s)),[0,388.15,388.15,388.15,388.15],'semanal y cambio de año');
 eq(B.rangoRetencion(a,'S54'),['2027-01-04','2027-01-10'],'semana 54');
 // Trabajador de SUR (semana 1 = 5–11 oct) con NORTE abierto, como en «Por contratista»: manda el calendario de SUR.
 eq(['S2','S3','S12'].map(s=>ret(b,s)),[0,398.2,398.2],'otro centro abierto');
 eq(B.rangoRetencion(b,'S3'),['2026-10-19','2026-10-25'],'fechas del centro del trabajador');
 h.abrirCentro(S.SUR);eq(['S2','S3','S12'].map(s=>ret(b,s)),[0,398.2,398.2],'mismo resultado con su centro abierto');
 // Aviso de la proyección: créditos activos que darán $0, con persona y motivo.
 h.abrirCentro(S.QUIN);eq(B.retCreditosEnCero([q],'S24').length,0,'sin avisos falsos');
 B.DESC.find(d=>d.id==='dq').excepciones={S24:'SUSPENDER'};
 const html=B.retAvisoEnCero([q],'S24');assert.match(html,/Créditos activos con retención en \$0 \(1\)/);assert.match(html,/#161/);assert.match(html,/suspendida/);n+=3;
 assert.match(B.retAvisoEnCero([q],'S16'),/posterior|después|empieza/i,'motivo: todavía no empieza');n++;
 console.log(`PASS vigencia de créditos por fechas: ${n} comprobaciones (quincenal, JIRE, semanal, cambio de año y otro centro abierto).`);
})().catch(e=>{console.error(e);process.exit(1);});
