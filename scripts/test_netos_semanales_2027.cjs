// 29/12/2026. Desde los pagos de 2027 el neto semanal que calculó la plataforma se paga con los valores fiscales de la fecha de pago; el
// pactado se paga como está y la ficha no cambia. Personas ficticias; sin red.
const assert=require('node:assert/strict'),S=require('./soporte_isr_anual_semanal.cjs');
const {J,O}=S;let n=0;const eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;},c2=x=>Math.round((x+Number.EPSILON)*100)/100;
const s7=(semana,desde,hasta,fecha_pago)=>({semana,desde,hasta,fecha_pago}),v=(clave,desde,hasta,valor)=>({clave,desde,hasta,valor,fuente:'DOF'});
const P={dic:s7(22,'2026-12-21','2026-12-27','2026-12-25'),ene:s7(25,'2027-01-11','2027-01-17','2027-01-15'),feb:s7(29,'2027-02-08','2027-02-14','2027-02-12'),
 diez:{...s7(24,'2027-01-01','2027-01-10','2027-01-08'),parametros:{...S.PERIODO.parametros,dias_pago:10,parte:'2'}}};
const B=S.crear({diasMes:null,periodos:Object.values(P)}),DOF=[v('SUBSIDIO_PCT','2027-01-01','2027-01-31',17.82),v('SUBSIDIO_PCT','2027-02-01','2027-12-31',17.13),v('SUBSIDIO_TOPE','2027-01-01','2027-12-31',12699.39),v('SM_GENERAL','2027-01-01','2027-12-31',348.12)];
B.FISC.valores=[...B.FISC.base,...DOF];
const motor=(w,f)=>B.nominaSemanal(w,{faltas:0,fecha:f}).neto,ficha=(k,sd,f='2026-12-18',mas=0)=>{const w=S.persona(k,sd);w.sal_semanal=c2(motor(w,f)+mas);return w;},pago=(w,p)=>B.sueldoDelPeriodo(w,'S'+p.semana);

/* ---------- Se recalcula sólo lo que calculó la plataforma ---------- */
for(const sd of [348.12,362,400,410]){const w=ficha(1,sd),antes=J(w);
 eq(pago(w,P.dic),w.sal_semanal,'2026 no cambia');eq([pago(w,P.ene),pago(w,P.feb)],[motor(w,'2027-01-15'),motor(w,'2027-02-12')],'con los valores de cada fecha de pago, SD '+sd);ok(pago(w,P.ene)-w.sal_semanal>20&&pago(w,P.feb)<pago(w,P.ene),'el subsidio de enero es mayor que el de febrero');
 eq(B.proySueldoPeriodo(w,'S25').sueldo,pago(w,P.ene),'la proyección paga lo mismo');eq(w,antes,'la ficha no se modifica');
 for(const mas of [1.5,-30,250,900]){const p=ficha(2,sd,'2026-12-18',mas);for(const q of [P.dic,P.ene,P.feb])eq(pago(p,q),p.sal_semanal,'pactado: se paga como está');}}
{const alto=ficha(3,900);eq(pago(alto,P.ene),alto.sal_semanal,'quien no recibe subsidio cobra igual');
 const subido={...ficha(4,330),sd:362,sdi:S.persona(4,362).sdi};eq(pago(subido,P.ene),subido.sal_semanal,'subió el salario y no el neto: no se adivina, se avisa');
 eq(pago({...ficha(5,362),sal_semanal:0},P.ene),0);eq(pago({...ficha(5,362),periodo_pago:'QUINCENAL',sal_semanal:5000},P.ene),5000,'la quincena no cambia');}
/* El neto guardado con valores de cualquier vigencia, aunque hayan pasado años, o antes de que se capturara la tarifa del año. */
{const w=ficha(6,362,'2027-01-15');eq(pago(w,P.feb),motor(w,'2027-02-12'),'guardado en enero, pagado en febrero');
 B.today=()=>'2027-02-10';const f=ficha(7,362,'2027-02-10');eq(pago(f,P.ene),motor(f,'2027-01-15'),'guardado en febrero con una nómina de enero abierta');B.today=()=>'2026-12-29';
 const provisional=ficha(8,362,'2027-01-15'),isr=B.FISC.base.find(x=>x.clave==='ISR_MENSUAL').valor.map(t=>[c2(t[0]*1.13),t[1]>=1e12?t[1]:c2(t[1]*1.13),c2(t[2]*1.13),t[3]]);
 B.FISC.valores=[...B.FISC.base,...DOF,v('ISR_MENSUAL','2027-01-01','2027-12-31',isr)];const antes=B.FISC.valores;
 ok(Math.abs(motor(provisional,'2027-01-15')-provisional.sal_semanal)>1,'la tarifa nueva cambia el neto');eq(pago(provisional,P.ene),motor(provisional,'2027-01-15'),'neto guardado antes de capturar la tarifa');eq(pago(ficha(9,362),P.ene),motor(ficha(9,362),'2027-01-15'));eq(pago(ficha(9,362,'2026-12-18',40),P.ene),ficha(9,362,'2026-12-18',40).sal_semanal);ok(B.FISC.valores===antes,'la tabla de valores queda como estaba');
 B.FISC.valores=[...B.FISC.base,...DOF,v('SUBSIDIO_PCT','2028-01-01','2028-12-31',18)];eq(B.sueldoPeriodoSemanal(ficha(10,362),{desde:'2028-06-05',hasta:'2028-06-11',dias:7,fecha_pago:'2028-06-09'}),motor(ficha(10,362),'2028-06-09'),'una ficha de 2026 en 2028');B.FISC.valores=[...B.FISC.base,...DOF];}

/* ---------- Faltas, ingreso a media semana, incapacidad, nómina de diez días y diferencial ---------- */
{const w=ficha(11,362),F=k=>B.nominaSemanal(w,{faltas:k,fecha:'2027-01-15'}).neto,x={semana:25,desde:P.ene.desde,hasta:P.ene.hasta,fecha_pago:P.ene.fecha_pago};
 for(const k of [1,2,3]){const d=B.descuentoFaltasNOI(w,k,0,undefined,0,x);eq(c2(pago(w,P.ene)-d.monto),F(k),`${k} faltas: se paga el neto de NOI con faltas`);eq(d.sueldo,pago(w,P.ene));}
 const inc=B.descuentoFaltasNOI(w,0,0,undefined,7,x);eq(inc.monto,pago(w,P.ene),'semana completa de incapacidad: no queda nada por pagar');
 const p=ficha(12,362,'2026-12-18',300),d=B.descuentoFaltasNOI(p,1,0,undefined,0,x);eq(c2(p.sal_semanal-d.monto),F(1),'el pactado conserva su contrato');ok(!('sueldo' in d));
 const viejo={semana:22,desde:P.dic.desde,hasta:P.dic.hasta,fecha_pago:P.dic.fecha_pago};eq(B.descuentoFaltasNOI(w,1,0,undefined,0,viejo).monto,c2(w.sal_semanal-B.nominaSemanal(w,{faltas:1,fecha:'2026-12-25'}).neto),'una falta de 2026 no cambia');
 const nuevo={...w,fecha_alta:'2027-01-13'},r=B.proySueldoPeriodo(nuevo,'S25');eq(r.sueldo,B.nominaSemanal(w,{faltas:0,incapacidadIMSS:2,fecha:'2027-01-15'}).neto,'ingreso a media semana');
 const c=B.calendarioConParametros(w,'S24');eq([pago(w,P.diez),B.sueldoPeriodoDiferencia(w,c)],[B.nominaSemanal(w,{dias:10,parametros:P.diez.parametros,fecha:'2027-01-08'}).neto,0],'diez días');
 B.esVip=()=>true;B.sueldoInternoDe=()=>({sueldo_real:4000,sueldo_imss:w.sal_semanal});eq(['22','25'].map(s=>B.difSugerido(w,s)),[c2(4000-w.sal_semanal),c2(4000-pago(w,P.ene))],'el total sigue siendo el sueldo real');}

/* ---------- Avisos ---------- */
{const ver=(ws,s)=>B.proyVistaFiscales(ws,s),h=ver([ficha(13,362),ficha(14,400),ficha(15,362,'2026-12-18',300),ficha(16,900)],'S25'),mas=[ficha(13,362),ficha(14,400)].reduce((s,w)=>s+pago(w,P.ene)-w.sal_semanal,0);
 ok(h.includes('data-py-fiscales="neto"')&&h.includes(`El neto de 2 personas se recalculó con los valores capturados hasta hoy: $${mas.toFixed(2)} más`)&&/no hay que cambiar su ficha/.test(h)&&/falta \(Tarifa mensual de ISR\)/.test(h),h);
 ok(!ver([ficha(13,362)],'S22'),'2026 no avisa');ok(!/"neto"/.test(ver([ficha(13,362)],'S24')),'la de diez días lo dice en su recuadro');ok(/"menor"/.test(ver([ficha(13,362,'2026-12-18',-200)],'S25')),'un neto menor al de su salario se sigue avisando');}
console.log(`PASS netos semanales de 2027: ${n} comprobaciones`);
