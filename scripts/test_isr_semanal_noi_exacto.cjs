// 29/12/2026. La cuenta exacta de NOI para el ISR de la semana: sin diferencias de centavos en nóminas de 4, 7 o 10 días. Personas ficticias; sin red.
// Los importes se comparan con una cuenta escrita aparte y con pares gravable → ISR de NOI, sin datos de nadie.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),S=require('./soporte_isr_anual_semanal.cjs');
const {J,O}=S;let n=0;const eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const c2=x=>Math.round((x+1e-9)*100)/100,B=S.crear({diasMes:null,periodos:S.DICIEMBRE}),C=S.crear({diasMes:30.4});
/* Valores de 2027 ya publicados: el subsidio de enero cambia de porcentaje y el de febrero otra vez. */
const v=(clave,desde,hasta,valor)=>({clave,desde,hasta,valor,fuente:'DOF'});
B.FISC.valores=[...B.FISC.base,v('SUBSIDIO_PCT','2027-01-01','2027-01-31',17.82),v('SUBSIDIO_PCT','2027-02-01','2027-12-31',17.13),v('SUBSIDIO_TOPE','2027-01-01','2027-12-31',12699.39),v('SM_GENERAL','2027-01-01','2027-12-31',348.12)];
const T=B.FISC('2026-12-30').tarifa,DIC={cuota:535.65,tope:11492.66},ENE={cuota:635.5,tope:12699.39},FEB={cuota:B.FISC('2027-02-12').subsidio_mensual,tope:12699.39};
eq(['2026-12-30','2027-01-08'].map(f=>[B.FISC(f).subsidio_mensual,B.FISC(f).subsidio_tope_mensual]),[DIC,ENE].map(x=>[x.cuota,x.tope]),'subsidio y tope del mes');
/* NOI: ingreso al mes con 365 ÷ 12 días, excedente sobre el límite superior del renglón anterior, subsidio en proporción y un solo redondeo. */
const noi=(g,dias,x,conSubsidio=true)=>{if(!(g>0))return 0;const k=dias*12/365,m=g/k,t=T.filter(r=>m>=r[0]).at(-1),l=t[0]>.01?t[0]-.01:t[0],i=(t[2]+(m-l)*t[3]/100)*k;return c2(Math.max(0,i-(conSubsidio&&m<=x.tope?x.cuota*k:0)));};

/* ---------- Pares gravable → ISR de NOI ---------- */
for(const [g,isr] of [[1315.4,25.47],[1316,25.53],[1344,28.58],[1448,39.89],[1501.96,45.76],[1596,126.44],[3800,563.35]]){eq(B.isrOrdinarioSemanal(g,4,B.FISC('2026-12-30')).isr,isr,`4 días, ${g}`);eq(noi(g,4,DIC),isr,'la cuenta de esta prueba también');}
/* El centavo que salía: el subsidio diario truncado (17.61) y el impuesto truncado. En los pagos anteriores se conserva. */
{const f=B.FISC('2026-12-25'),viejo=g=>B.isrOrdinarioSemanal(g,4,f).isr;eq([viejo(1315.4),viejo(1344)],[25.46,28.57],'antes: un centavo menos');
 eq([1315.4,1344].map(g=>B.isrOrdinarioSemanal(g,4,f,{exacta:true}).isr),[25.47,28.58],'lo que NOI retuvo de verdad se puede pedir también en un pago anterior');}

/* ---------- Todas las nóminas desde el 28/12/2026, con y sin faltas ---------- */
let maxEnero=0;
for(const [dias,fecha,x] of [[4,'2026-12-30',DIC],[7,'2026-12-31',DIC],[10,'2027-01-08',ENE],[7,'2027-01-15',ENE],[7,'2027-02-12',FEB]]){
 const parametros={...S.PERIODO.parametros,dias_pago:dias},op={dias,fecha,...(dias===7?{}:{parametros})},f=B.FISC(fecha),anterior={...f,fecha:'2026-12-25'};let casos=0;
 for(let sd=315.04;sd<=1500;sd=c2(sd+(sd<420?.37:7.13)))for(const faltas of [0,1,2,3]){
  const w=S.persona(1,sd),r=B.nominaSemanal(w,{...op,faltas});assert.equal(r.isr,noi(r.bruto,dias,x),`SD ${sd}, ${dias} días al ${fecha}, ${faltas} faltas`);assert.equal(r.neto,c2(r.bruto-r.isr-r.imssObr));assert.equal(r.isr,c2(r.isrBruto-r.subsidio));casos++;
  const antes=B.isrOrdinarioSemanal(r.bruto,dias,anterior);if(dias===10&&!faltas&&antes.subsidio&&r.subsidio)maxEnero=Math.max(maxEnero,c2(Math.abs(r.isr-antes.isr)));
 }
 n+=casos;ok(casos>1500);
 eq(B.isrOrdinarioSemanal(0,dias,f),{isrBruto:0,subsidio:0,isr:0},'sin ingreso no hay impuesto');
 const tope=x.tope*dias*12/365;for(const g of [Math.floor(tope*100)/100,Math.floor(tope*100+1)/100,.05])eq(B.isrOrdinarioSemanal(g,dias,f).isr,noi(g,dias,x),`${dias} días, en el tope del subsidio: ${g}`);
 eq(B.nominaSemanal(S.persona(1,362),{...op,dias,parametros:{...parametros,subsidio:'NO'}}).isr,noi(c2(362*dias),dias,x,false),'sin subsidio');
}
ok(maxEnero>=.06&&maxEnero<=.1,'con el redondeo anterior, la nómina de diez días de enero salía hasta '+maxEnero+' distinta');
/* La falta descuenta exactamente la diferencia entre los dos netos y sigue vigente al revisarla. */
{const w=S.persona(3,336);w.sal_semanal=B.nominaSemanal(w,{fecha:'2026-12-30'}).neto;const c={semana:23,...S.PERIODO,dias:4},d=B.descuentoFaltasNOI(w,1,0,undefined,0,c),N=B.nominaSemanal(w,{dias:4,parametros:c.parametros,fecha:c.fecha_pago}),F=B.nominaSemanal(w,{dias:4,faltas:1,parametros:c.parametros,fecha:c.fecha_pago});
 eq([d.monto,B.sueldoPeriodoSemanal(w,c)],[c2(N.neto-F.neto),N.neto]);eq(c2(N.bruto-N.imssObr-N.neto),28.58);
 eq(B.incAuditarCalculoGuardado({id:'d',trabajador_id:w.id,obra_id:O,activo:true,tipo:'FALTA',semana:'S23',monto:d.monto,ajustes_semana:{_calculo_incidencia:{modo:'AUTOMATICO',faltas:1,incapacidad_imss:0,premios:0}}},w).desactualizado,false);
 // El neto de la ficha de siete días guardado con el redondeo anterior no se toma como un sueldo pactado.
 for(const m of [-.01,.01,.06])eq(B.sueldoPeriodoSemanal({...w,sal_semanal:c2(w.sal_semanal+m)},c),N.neto,'un centavo en la ficha no mueve la nómina');}

/* ---------- El centro con el mes de 30.4 días no cambia ---------- */
for(let g=1200;g<9000;g+=77.77)for(const dias of [4,7]){const k=dias/30.4,m=c2(g)/k,t=T.filter(r=>m>=r[0]).at(-1),i=(t[2]+(m-t[0])*t[3]/100)*k,r=C.isrOrdinarioSemanal(c2(g),dias,C.FISC('2026-12-30'),{diasMes:30.4});assert.equal(r.isr,c2(i-(m<=DIC.tope?Math.min(i,DIC.cuota*k):0)));n++;}

/* ---------- Aguinaldo gravado, horas extra y ajuste del mes parten de la misma cuenta ---------- */
vm.runInContext(fs.readFileSync('frontend/modulos/72-aguinaldo-nucleo.js','utf8'),B);
for(const sd of [328.85,336,372,500]){const w=S.persona(4,sd),f=B.FISC('2026-12-30'),N=B.nominaSemanal(w,{dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30'}),e=B.jornadaIsrDe({w},'S23'),A=B.PLATINUM_AGUINALDO,a=A.isrArt96Semanal({bruto_ordinario:N.bruto,dias:4,gravado:300},f,B.isrPeriodo);
 eq([e.isr(0).isr,a.isr_ordinario,e.isr(300).isr,a.isr_con_aguinaldo],[N.isr,N.isr,noi(c2(N.bruto+300),4,DIC),noi(c2(N.bruto+300),4,DIC)],'SD '+sd);
 eq(A.isrSemanalMotor(N.bruto,4,{...f,subsidio_pct:0},B.isrPeriodo).isr,noi(N.bruto,4,DIC,false),'periodo sin subsidio');}
{const w=S.persona(5,372);w.sal_semanal=B.nominaSemanal(w,{fecha:'2026-12-18'}).neto;B.WORKERS=[w];const x=B.isrMAcumular(O,S.ULTIMA).get(w.id),semana=noi(2604,7,DIC);
 eq([semana,B.isrOrdinarioSemanal(2604,7,B.FISC('2026-12-18')).isr],[77.43,77.42]);eq(x.isr,Math.round(semana*27/7*1e4)/1e4,'el ajuste de diciembre resta lo que NOI retuvo en cada semana');}
console.log(`PASS ISR semanal exacto como NOI: ${n} comprobaciones`);
