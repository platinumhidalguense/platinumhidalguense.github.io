// «Registrado y diferencial» como depósito íntegro (15/12/2026), con datos ficticios: el aguinaldo causado se calcula con la
// base mayor entre el SD registrado (IMSS) y el sueldo real diario; se dispersa completo por IMSS y el bruto NOI se eleva
// para que bruto − ISR = causado exacto (ISR a cargo de la empresa). Diferencial = causado real − causado IMSS (informativo).
const assert=require('node:assert/strict');
const A=require('../frontend/modulos/72-aguinaldo-nucleo.js'),r=A.util.r2,r4=v=>Math.round(v*1e4)/1e4;
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;},ok=(c,m)=>{assert.ok(c,m);n++;};
// Tarifa mensual pública (art. 96 LISR, anexo 8) para que la progresividad sea real.
const ISR_M=[[0.01,844.59,0,1.92],[844.60,7168.51,16.22,6.40],[7168.52,12598.02,420.95,10.88],[12598.03,14644.64,1011.68,16.00],[14644.65,17533.64,1339.14,17.92],[17533.65,35362.83,1856.84,21.36],[35362.84,55736.68,5665.16,23.52],[55736.69,106410.50,10457.09,30.00],[106410.51,141880.66,25659.23,32.00],[141880.67,425641.99,37009.69,34.00],[425642.00,1e12,133488.54,35.00]];
const base=(sd,o={})=>({ejercicio:2026,salario_base:sd,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-15',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},
 fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-18',metodo_isr:'ART174',ingreso_mensual_ordinario:r(sd*30.4),tarifa_mensual:ISR_M,...o});
const interno=(real,divisor=7)=>({estado:'DETERMINADO',fuente:'SUELDO_INTERNO',monto:null,divisor,periodicidad:'SEMANAL',sueldo_real:real});
const integro=(sd,fuente,o={},apps=[])=>A.calcularComponentes(base(sd,o),fuente,'AMBOS',apps);
const cuadra=(f,m)=>{const x=f.fiscal,g=f.integro;
 eq([r(x.exento+x.gravado),r(f.bruto_a_pagar-x.isr),x.neto,g.dispersar_imss,g.bruto_noi,g.isr_empresa],[f.bruto_a_pagar,g.causado,g.causado,g.causado,f.bruto_a_pagar,x.isr],m+': bruto = exento + gravado; bruto − ISR = causado = a dispersar');
 eq(r(g.causado_imss+g.diferencial),g.causado,m+': causado IMSS + diferencial = causado real');};
// ISR del mismo criterio para verificar que el bruto es el menor que deja el neto exacto.
const isrDe=(e,usado=0)=>v=>{const x=A.exencion(v,e.fecha_pago,usado),d=e.metodo_isr==='ART174'?A.isrArt174({gravado:x.gravado,ingreso_mensual_ordinario:e.ingreso_mensual_ordinario},e.tarifa_mensual):e.calcularIsr96(x.gravado);return {x,isr:r(d.isr)};};
const minimo=(f,e,usado,m)=>{const s=isrDe(e,usado)(r(f.bruto_a_pagar-0.01));ok(r(f.bruto_a_pagar-0.01-s.isr)<f.integro.causado,m+': el bruto es el mínimo que deja el neto exacto');};

/* 1. Con sueldo real mayor (control interno): base = sueldo real ÷ días. */
let f=integro(318.08,interno(2644.62));
eq([f.estado,f.componente,f.integro.origen,r4(f.integro.base),f.integro.sueldo_real,f.integro.divisor],['LISTA','INTEGRO','SUELDO_REAL',377.8029,2644.62,7],'sueldo real 2,644.62 ÷ 7 mayor que SD 318.08');
eq([f.integro.causado,f.integro.causado_imss,f.integro.diferencial],[r(377.80285714285714*15),r(318.08*15),r(r(377.80285714285714*15)-r(318.08*15))],'causado real, IMSS y diferencial del año completo');
cuadra(f,'sueldo real');minimo(f,base(318.08),0,'sueldo real');ok(f.fiscal.isr>0&&f.bruto_a_pagar>f.integro.causado,'el ISR se suma al bruto (no se descuenta al trabajador)');
ok(!f.componentes&&!f.observaciones.some(o=>o.bloquea),'un solo depósito, sin bloqueos');

/* 2. SD IMSS mayor que el sueldo real (4,000 ÷ 7 = 571.43 < 577): sólo cuenta el aguinaldo IMSS, también elevado. */
f=integro(577,interno(4000),{tramos:[{desde:'2026-06-02',hasta:null}]});
const reg=A.calcularFila(base(577,{tramos:[{desde:'2026-06-02',hasta:null}]}));
eq([f.integro.origen,f.integro.base,f.integro.causado,f.integro.causado_imss,f.integro.diferencial],['REGISTRADO',577,reg.bruto_causado,reg.bruto_causado,0],'SD mayor: base SD, diferencial 0');
eq(r4(f.integro.real_diario),571.4286,'muestra el sueldo real diario menor');cuadra(f,'SD mayor');ok(f.fiscal.neto>reg.fiscal.neto,'el depósito íntegro es mayor que el neto registrado (sin retención al trabajador)');

/* 3. Sin diferencial registrado: base SD (como el aguinaldo registrado) pero depositado íntegro. */
f=integro(807.2,{estado:'SIN_DIFERENCIAL',fuente:'SIN DIFERENCIAL REGISTRADO'},{tramos:[{desde:'2026-06-02',hasta:null}]});
const r3=A.calcularFila(base(807.2,{tramos:[{desde:'2026-06-02',hasta:null}]}));
eq([f.estado,f.sin_diferencial,f.integro.origen,f.integro.real_diario,f.integro.causado,f.integro.diferencial],['LISTA',true,'REGISTRADO',null,r3.bruto_causado,0],'sin diferencial: causado sobre SD');
eq(f.fiscal.neto,r3.bruto_a_pagar,'deposita el causado completo (no el neto registrado)');ok(r3.fiscal.neto<f.fiscal.neto,'el registrado retiene ISR; el íntegro no');cuadra(f,'sin diferencial');

/* 4. Diferencial por periodo capturado: real = SD + diferencial ÷ días. */
f=integro(318.08,{estado:'DETERMINADO',fuente:'DIFERENCIAL_PERIODO',monto:509.91,divisor:7,periodicidad:'SEMANAL'});
eq([f.integro.origen,r4(f.integro.base),f.integro.sueldo_real],['SUELDO_REAL',r4(318.08+509.91/7),null],'diferencial por periodo suma al SD');cuadra(f,'diferencial por periodo');

/* 5. Fuentes incompletas bloquean (nunca se supone cero). */
f=integro(500,{estado:'DETERMINADO',fuente:'SUELDO_INTERNO',monto:500,divisor:7});
eq([f.estado,f.bruto_a_pagar,f.saldo,f.fiscal,f.observaciones.find(o=>o.bloquea)?.codigo],['BLOQUEADA',null,null,null,'SUELDO_REAL_NO_DETERMINADO'],'control interno sin sueldo real: actualizar y recalcular');
ok(/actualiza la plataforma/.test(f.observaciones.find(o=>o.bloquea).texto),'motivo accionable');
f=integro(500,{estado:'NO_DETERMINADO',motivo:'El control interno es posterior al corte; confirma una fuente histórica'});
eq([f.estado,f.observaciones.find(o=>o.bloquea)?.texto],['BLOQUEADA','El control interno es posterior al corte; confirma una fuente histórica'],'fuente no determinada conserva el motivo del servidor');
eq(integro(500,null).estado,'BLOQUEADA','sin fuente');eq(integro(500,interno(0)).integro.origen,'REGISTRADO','sueldo real 0: base SD');
eq(integro(500,{...interno(3500),divisor:0}).estado,'BLOQUEADA','divisor inválido');

/* 6. Pagos previos del ciclo: el íntegro no se mezcla con lo ya cobrado. */
const apps=[{id:'a1',estado:'APLICADO',componente:'REGISTRADO',bruto:7500,exento:3519.3,gravado:3980.7,isr:398.07,neto:7101.93,fecha_pago:'2026-12-04',metodo_isr:'ART174'}];
f=integro(500,interno(4000),{},apps);eq([f.estado,f.observaciones.some(o=>o.codigo==='INTEGRO_CON_PAGOS_PREVIOS'&&o.bloquea)],['BLOQUEADA',true],'con aplicación previa se revisa en el conciliador');
f=integro(500,interno(4000),{evidencias:[{id:'e1',origen:'CFDI_DESGLOSADO',operacion:'CFDI:e1',estado:'PAGADO',importe_bruto:2000,exento:2000,fecha_pago:'2026-12-04'}]});
ok(f.observaciones.some(o=>o.codigo==='INTEGRO_CON_PAGOS_PREVIOS'),'con evidencia de pago acreditada también');

/* 7. Exención ya usada en el año (finiquito anterior): sólo queda el remanente; el neto sigue exacto. */
f=integro(500,interno(4000),{fiscal_anual:{exento_usado:2000,pendientes:[]}});
eq(f.fiscal.exento,r(3519.3-2000),'exento restante del año');cuadra(f,'exención usada');minimo(f,base(500),2000,'exención usada');

/* 8. Aguinaldo pequeño totalmente exento: el bruto es el propio causado (ISR 0). */
f=integro(318.08,interno(2644.62),{tramos:[{desde:'2026-12-07',hasta:null}]});
eq([f.fiscal.isr,f.bruto_a_pagar,f.fiscal.gravado],[0,f.integro.causado,0],'exento: bruto = causado, sin ISR');

/* 9. Art. 96 (ISR incremental del periodo con subsidio): mismo depósito exacto. */
const isrPeriodo=(b,d)=>A.isrMensualTarifa(b/d*30.4,ISR_M).impuesto/30.4*d;
const isr96=sd=>g=>A.isrArt96Semanal({bruto_ordinario:r(sd*7),dias:7,gravado:g},{uma:117.31,subsidio_pct:15.02,subsidio_tope_mensual:11492.66},isrPeriodo);
f=integro(318.08,interno(2644.62),{metodo_isr:'ART96',calcularIsr96:isr96(318.08)});cuadra(f,'art. 96');ok(f.fiscal.isr_detalle.integro===true&&f.fiscal.isr_detalle.neto_objetivo===f.integro.causado,'detalle fiscal marca el íntegro');
minimo(f,base(318.08,{metodo_isr:'ART96',calcularIsr96:isr96(318.08)}),0,'art. 96');
f=integro(318.08,interno(2644.62),{metodo_isr:'ART96'});eq([f.estado,f.observaciones.find(o=>o.bloquea)?.codigo],['BLOQUEADA','FISCAL_INCOMPLETO'],'sin contexto fiscal del periodo se bloquea');

/* 10. Barrido: muchas bases, ingresos y ambos métodos → siempre al centavo y con el bruto mínimo. */
let casos=0;
for(let sd=180;sd<=2400;sd+=97.37)for(const real of [0.8,1,1.35,2.2])for(const desde of ['2026-01-01','2026-05-19','2026-10-30'])for(const metodo of ['ART174','ART96']){
 const s=r(sd),o={tramos:[{desde,hasta:null}],metodo_isr:metodo,...(metodo==='ART96'?{calcularIsr96:isr96(s)}:{})},q=integro(s,interno(r(s*7*real)),o);
 assert.equal(q.estado,'LISTA',`${s}/${real}/${desde}/${metodo}`);
 assert.equal(r(q.bruto_a_pagar-q.fiscal.isr),q.integro.causado);assert.equal(r(q.fiscal.exento+q.fiscal.gravado),q.bruto_a_pagar);
 assert.equal(q.integro.origen,real>1?'SUELDO_REAL':'REGISTRADO');assert.ok(q.integro.causado>=q.integro.causado_imss);
 const e=base(s,o),t=isrDe(e)(r(q.bruto_a_pagar-0.01));assert.ok(q.fiscal.isr===0||r(q.bruto_a_pagar-0.01-t.isr)<q.integro.causado);casos++;
}
ok(casos===552,'barrido de '+casos+' casos al centavo');

/* 11. Punto fijo del bruto: ISR que baja al subir el bruto se rechaza; caso simple exacto. */
assert.throws(()=>A.brutoIntegro(100,v=>({isr:v>100?0:10})),/El ISR bajó/);n++;
eq(A.brutoIntegro(100,v=>({isr:r(Math.max(0,v-50)*0.2)})).bruto,112.5,'100 + 20% sobre el excedente de 50 → 112.50');

console.log(`PASS aguinaldo íntegro: ${n} comprobaciones (base mayor SD/sueldo real, bruto NOI elevado al centavo, diferencial informativo, fuentes incompletas, pagos previos, exención usada, art. 174 y 96).`);
