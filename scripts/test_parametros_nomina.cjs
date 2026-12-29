// Parámetros de nómina (29/12/2026): nómina de 4 días (28–31 dic 2026) y de 10 días (1–10 ene 2027). Personas ficticias; sin red.
// Los importes se comparan con una cuenta escrita aparte, no con el propio motor.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
let n=0;const J=x=>JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;},falla=(f,r,m)=>{assert.throws(f,r,m);n++;};
const code=[];for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json')).modules){const s=fs.readFileSync(p,'utf8');for(const k of acorn.parse(s,{ecmaVersion:'latest'}).body)if(k.type==='FunctionDeclaration'||k.type==='VariableDeclaration'&&k.declarations.some(d=>['PERIODOS','ISR_M','ISR_A','F_SEM','SEMANA1','normSem'].includes(d.id.name)))code.push(s.slice(k.start,k.end));}
const O='centro',box={CFGEMP:{},DESC:[],WORKERS:[],OBRA:{id:O,nombre:'CENTRO FICTICIO',fecha_inicio:'2026-03-30'},OBRAS:[],console,document:{getElementById:()=>null,addEventListener(){},querySelector:()=>null}};box.window=box;vm.createContext(box);
vm.runInContext(code.join('\n'),box);box.today=()=>'2026-12-29';box.fechaMexico=f=>String(f).slice(0,10);Object.assign(box,{fmtD:f=>f?String(f).slice(0,10).split('-').reverse().join('/'):'',money:v=>Number(v).toFixed(2),esc:x=>String(x??'')});
vm.runInContext(fs.readFileSync('frontend/modulos/114-parametros-nomina.js','utf8'),box);
const P=box.PLATINUM_PARAMETROS;

/* ---------- Valores fiscales: 2026 vigentes y los de 2027 ya publicados (DOF 21 y 28/12/2026) ---------- */
box.FISC();const v=(clave,desde,hasta,valor)=>({clave,desde,hasta,valor,fuente:'DOF'});
box.FISC.valores=[...box.FISC.base,v('SUBSIDIO_PCT','2027-01-01','2027-01-31',17.82),v('SUBSIDIO_PCT','2027-02-01','2027-12-31',17.13),v('SUBSIDIO_TOPE','2027-01-01','2027-12-31',12699.39),v('SM_GENERAL','2027-01-01','2027-12-31',348.12)];

/* ---------- Periodos: el corte entre dos semanas ---------- */
eq(P.repartir('2026-12-28','2026-12-31'),{primera:{desde:'2026-12-28',hasta:'2026-12-31',dias:4},segunda:{desde:'2027-01-01',hasta:'2027-01-10',dias:10}});
eq(P.repartir('2026-12-28','2027-01-03'),{primera:{desde:'2026-12-28',hasta:'2027-01-03',dias:7},segunda:{desde:'2027-01-04',hasta:'2027-01-10',dias:7}},'semana normal');
{const c=P.cambioDeAnio('2026-12-29');eq([c.fecha,c.corte,c.primera.fecha_pago,c.segunda.fecha_pago],['2026-12-28','2026-12-31','2026-12-30','2027-01-08'],'28 al 31 pagado el 30, y 1 al 10 pagado el viernes 8');}
eq(P.cambioDeAnio('2027-01-04').fecha,'2026-12-28','en enero sigue siendo la misma semana');eq([P.cambioDeAnio('2026-11-02'),P.cambioDeAnio('2027-01-15')],[null,null],'lejos del cambio de año no se propone');
eq([P.cambioDeAnio('2027-12-20').fecha,P.cambioDeAnio('2027-12-20').corte],['2027-12-27','2027-12-31']);eq(P.cambioDeAnio('2028-12-20'),null,'el 31 de diciembre de 2028 es domingo: no hay que partir');
eq(['2026-12-27','2026-12-28','2027-01-09','2027-01-10',''].map(x=>P.corteValido('2026-12-28',x)),[false,true,true,false,false]);

/* ---------- Cálculo por persona ---------- */
const c4={desde:'2026-12-28',hasta:'2026-12-31',fecha_pago:'2026-12-30',parametros:{dias_pago:4,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO',parte:'1'}},
 c10={desde:'2027-01-01',hasta:'2027-01-10',fecha_pago:'2027-01-08',parametros:{dias_pago:10,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO',parte:'2'}};
const cent=x=>Math.round((x+1e-9)*100)/100;
/* Tarifa mensual de ISR 2026 (Anexo 8 RMF 2026): límite inferior, cuota fija y tasa de los primeros renglones. */
const T=box.FISC('2026-12-30').tarifa.map(t=>[t[0],t[2],t[3]]);
/* NOI: ingreso llevado al mes, excedente sobre el límite superior del renglón anterior, subsidio del mes en proporción y un solo redondeo. */
const CUOTA={15.02:535.65,17.82:635.5};
function manual({sd,sdi},dias,pct,tope,faltas=0){
 const pagados=dias-faltas*7/6,bruto=cent(sd*pagados),imss=cent(cent((Math.max(0,sdi-3*117.31)*.004+sdi*.02375)*1e6)/1e6*pagados),k=dias*12/365,mensual=bruto/k;
 const t=T.filter(r=>mensual>=r[0]).at(-1),limite=t[0]>.01?t[0]-.01:t[0],impuesto=(t[1]+(mensual-limite)*t[2]/100)*k,sub=mensual<=tope?Math.min(CUOTA[pct]*k,impuesto):0;
 return {bruto,imss,sub:cent(sub),isr:cent(impuesto-sub)};
}
eq([box.FISC('2026-12-30').subsidio_mensual,box.FISC('2027-01-08').subsidio_mensual],[CUOTA[15.02],CUOTA[17.82]],'subsidio del mes de diciembre y de enero');
const casos=[[315.04,330.58],[329,345.2247],[362,379.8521],[376,394.5425],[410.74,430.989482],[450,472.2],[500,524.66],[671,704.09],[1200,1259.18]];
for(const [sd,sdi] of casos)for(const [c,pct,tope] of [[c4,15.02,11492.66],[c10,17.82,12699.39]])for(const faltas of [0,1,2]){
 const w={id:'w',obra_id:O,no_trab:1,periodo_pago:'SEMANAL',sd,sdi},dias=c.parametros.dias_pago,r=box.nominaSemanal(w,{dias,faltas,parametros:c.parametros,fecha:c.fecha_pago}),m=manual(w,dias,pct,tope,faltas),t=`SD ${sd}, ${dias} días, ${faltas} faltas`;
 eq([r.dias,r.bruto,r.subsidio,r.isr,r.isrBruto],[dias,m.bruto,m.sub,m.isr,cent(m.isr+m.sub)],t);ok(Math.abs(r.imssObr-m.imss)<=.011,`${t}: ${JSON.stringify([r,m])}`);
 eq(r.neto,cent(r.bruto-r.isr-r.imssObr),t+': cuadra al centavo');
}
{const w={id:'w',obra_id:O,no_trab:1,periodo_pago:'SEMANAL',sd:362,sdi:379.8521};
 eq(box.nominaSemanal(w,{dias:4,parametros:c4.parametros,fecha:c4.fecha_pago}).subsidio,70.44,'535.65 × 4 × 12 ÷ 365');eq(box.nominaSemanal(w,{dias:10,parametros:c10.parametros,fecha:c10.fecha_pago}).subsidio,208.93,'635.50 × 10 × 12 ÷ 365');
 eq(box.nominaSemanal(w,{dias:10,parametros:{...c10.parametros,subsidio:'NO'},fecha:c10.fecha_pago}).subsidio,0,'sin subsidio');
 eq([5,6,7].map(d=>box.nominaSemanal(w,{dias:4,faltas:1,parametros:{...c4.parametros,dias_laborables:d},fecha:c4.fecha_pago}).diasPag),[2.6,2.8333,3],'séptimo día proporcional');
 falla(()=>box.nominaSemanal(w,{dias:10}),/siete/,'sin parámetros nunca más de siete días');falla(()=>box.nominaSemanal(w,{dias:10,parametros:c4.parametros}),/siete/,'los parámetros de otro periodo no sirven');}

/* ---------- Sueldo del periodo a partir de la ficha ---------- */
const ficha=(id,sd,sdi,x={})=>{const w={id,obra_id:O,no_trab:Number(id.slice(1)),periodo_pago:'SEMANAL',estatus:'ACTIVO',sd,sdi,...x};if(!('sal_semanal' in x))w.sal_semanal=box.nominaSemanal(w,{fecha:'2026-12-30'}).neto;return w;};
const gente=[ficha('w1',315.04,330.58),ficha('w2',362,379.8521),ficha('w3',671,704.09),ficha('w4',362,379.8521,{sal_semanal:3000}),ficha('w5',362,379.8521,{sal_semanal:null})];
const cal=c=>box.calendarioNominaSemanal(c.desde,c.hasta,c);
for(const w of gente.slice(0,3)){eq(box.sueldoPeriodoDiferencia(w,cal(c4)),0);eq(box.sueldoPeriodoSemanal(w,cal(c4)),box.nominaSemanal(w,{dias:4,parametros:c4.parametros,fecha:'2026-12-30'}).neto,'la ficha es el neto del motor: manda el motor con cuatro días');}
{const base=box.nominaSemanal(gente[3],{fecha:'2026-12-30'}).neto,m=box.nominaSemanal(gente[3],{dias:4,parametros:c4.parametros,fecha:'2026-12-30'}).neto;
 eq(box.sueldoPeriodoSemanal(gente[3],cal(c4)),cent(m+cent((3000-base)*4/7)),'neto capturado a mano: su diferencia va por días');}
eq(box.sueldoPeriodoSemanal(gente[4],cal(c4)),0,'sin sueldo registrado no se inventa');
{const s={...c4,desde:'2026-12-28',hasta:'2027-01-03',parametros:{...c4.parametros,dias_pago:7}};eq(box.sueldoPeriodoSemanal(gente[3],cal(s)),3000,'siete días con otra fecha de pago: el sueldo de la ficha');}
{const r=P.calcular(gente,{fecha:'2026-12-28',corte:'2026-12-31',primera:{dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO',fecha_pago:'2026-12-30'},segunda:{dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO',fecha_pago:'2027-01-08'}});
 eq([r.filas.length,r.mano,r.sinSueldo],[5,1,1]);eq(r.total.primera,cent(gente.reduce((s,w)=>s+box.sueldoPeriodoSemanal(w,cal(c4)),0)),'la vista previa suma lo mismo que la proyección');eq(r.total.segunda,cent(gente.reduce((s,w)=>s+box.sueldoPeriodoSemanal(w,cal(c10)),0)));}

/* ---------- Valores que usa cada nómina y cuáles faltan ---------- */
{const d=P.fiscales('2026-12-30',4),e=P.fiscales('2027-01-08',10);
 eq([d.pct,d.porDia,d.subsidio,d.topePeriodo,d.faltan],[15.02,17.61,70.44,1511.36,[]]);
 eq([e.pct,e.porDia,e.subsidio,e.topePeriodo,e.sm],[17.82,20.89,208.93,4175.14,348.12]);eq(e.faltan,['ISR_MENSUAL'],'la tarifa de ISR de 2027 todavía no se captura: se dice');}

/* ---------- Retenciones e incidencias del periodo ---------- */
const lista=[{...c4,semana:40},{...c10,semana:41}],sin=[];let activos=lista;
box.PLATINUM_PERIODOS={resolver:(o,q)=>o!==O?null:activos.find(p=>q.fecha?p.desde<=q.fecha&&p.hasta>=q.fecha:p.semana===Number(q.semana))||null,porRango:(o,a,b)=>activos.find(p=>p.desde===a&&p.hasta===b)||null,de:(o,q)=>activos.find(p=>p.semana===Number(q.semana))||null,estricto:()=>false};
const w=gente[1];
eq(box.sueldoDelPeriodo(w,'S40'),box.sueldoPeriodoSemanal(w,cal(c4)));activos=sin;eq(box.sueldoDelPeriodo(w,'S40'),w.sal_semanal,'sin parámetros, la semana de siempre');activos=lista;
eq(box.sueldoDelPeriodo({...w,obra_id:'otro'},'S40'),w.sal_semanal,'otro centro no se parte');eq(box.calendarioConParametros({...w,periodo_pago:'QUINCENAL'},'S40'),null,'la quincena no cambia');
{const falta=box.descuentoFaltasNOI(w,1,0,undefined,0,{semana:40,...cal(c4)}),base=box.sueldoPeriodoSemanal(w,cal(c4)),con=box.nominaSemanal(w,{dias:4,faltas:1,parametros:c4.parametros,fecha:'2026-12-30'}).neto;
 eq([falta.dias,falta.monto],[4,cent(base-con)],'una falta en la nómina de cuatro días');}
falla(()=>box.descuentoFaltasNOI(w,1,0,undefined,0,{semana:40,desde:'2027-02-01',hasta:'2027-02-04'}),/4 días y sus parámetros no están cargados/,'nunca calcula siete días para un periodo de otros');
const cobro=(d,s,x={})=>{activos=lista.map(p=>({...p,parametros:{...p.parametros,...x}}));const r=box.montoDescuento(d,box.perDePeriodo(w,s),s,w);activos=lista;return r;};
eq([cobro({tipo:'PRESTAMO',monto:350,recurrente:true},'S40'),cobro({tipo:'PRESTAMO',monto:350,recurrente:true},'S40',{prestamos:'PROPORCIONAL'}),cobro({tipo:'PRESTAMO',monto:350,recurrente:true},'S41',{prestamos:'PROPORCIONAL'})],[350,200,500],'préstamo completo, o por días');
activos=sin;eq(box.montoDescuento({tipo:'PRESTAMO',monto:350,recurrente:true},box.perDePeriodo(w,'S40'),'S40',w),350);activos=lista;
// Lo capturado con las fechas anteriores detiene la nómina; nunca se pierde ni se aplica con otros días.
box.DESC.push({id:'d',trabajador_id:w.id,obra_id:O,activo:true,recurrente:false,tipo:'FALTA',semana:'S40',monto:400,ajustes_semana:{_periodo_nomina:{desde:'2026-12-28',hasta:'2027-01-03'}}});
falla(()=>box.retencionesDePeriodo(w,'S40'),/cambió de días en Parámetros de nómina/);box.DESC[0].ajustes_semana._periodo_nomina.hasta='2026-12-31';box.retencionesDePeriodo(w,'S40');n++;box.DESC.length=0;
// El mismo número de semana en otro centro, en otras fechas o en una quincena no tiene que ver con esta nómina.
{const captura=(x,p={desde:'2026-12-28',hasta:'2027-01-03'},m={})=>({id:'d',trabajador_id:w.id,obra_id:O,activo:true,recurrente:false,tipo:'FALTA',semana:'S40',monto:400,ajustes_semana:{_periodo_nomina:p,...m},...x});
 for(const d of [captura({obra_id:'otro'}),captura({},{desde:'2026-01-05',hasta:'2026-01-11'}),captura({periodicidad:'QUINCENAL'},{desde:'2026-12-16',hasta:'2026-12-31'}),captura({},{desde:'2026-12-16',hasta:'2026-12-31'},{_calculo_incidencia:{motor_nomina:'QUINCENAL_V1'}})]){box.DESC.push(d);box.retencionesDePeriodo(w,'S40');n++;box.DESC.length=0;}
 box.DESC.push(captura({obra_id:null}));falla(()=>box.retencionesDePeriodo(w,'S40'),/cambió de días/,'sin centro anotado sí se revisa');box.DESC.length=0;}
// La fecha de pago documentada en Calendario NOI no cambia el cálculo: sólo la que se captura en Parámetros de nómina.
eq(box.calendarioNominaSemanal('2026-12-28','2027-01-03',{desde:'2026-12-28',hasta:'2027-01-03',fecha_pago:'2026-12-30'}).fecha_pago,'2027-01-01');eq(cal(c4).fecha_pago,'2026-12-30');
const calendarioReal=box.calendarioNominaDe;
// Incapacidad calculada con siete días: la marca del servidor detiene la nómina, partida o de nuevo normal, hasta volver a aplicarla.
{const dias=['28','29','30','31'].map(d=>({fecha:'2026-12-'+d,pagador:'IMSS'})),d={id:'i',trabajador_id:w.id,obra_id:O,activo:true,recurrente:false,tipo:'INCIDENCIA',semana:'S40',monto:w.sal_semanal,ajustes_semana:{_periodo_movido:true,_imss_certificados:[{dias}]}};box.DESC.push(d);
 falla(()=>box.retencionesDePeriodo(w,'S40'),/28\/12\/2026 al 31\/12\/2026.*Abre Casos IMSS/);d.ajustes_semana._periodo_movido=false;
 falla(()=>box.retencionesDePeriodo(w,'S40'),/calculada con los parámetros anteriores/,'sin marca, un importe que ya no corresponde también detiene la nómina');
 d.monto=box.descuentoFaltasNOI(w,0,0,undefined,4,{semana:40,...cal(c4)}).monto;box.retencionesDePeriodo(w,'S40');n++;
 d.monto=w.sal_semanal;box.today=()=>'2026-12-31';box.retencionesDePeriodo(w,'S40');n++;box.today=()=>'2026-12-29'; // ya pagada: no se vuelve a juzgar
 // Con una falta además de la incapacidad se dice el orden que el servidor acepta.
 {d.ajustes_semana._periodo_movido=true;falla(()=>box.retencionesDePeriodo(w,'S40'),/recalcularla\.$/);const f={id:'f',trabajador_id:w.id,obra_id:O,activo:true,recurrente:false,tipo:'FALTA',semana:'S40',monto:1,ajustes_semana:{}};box.DESC.push(f);
  falla(()=>box.retencionesDePeriodo(w,'S40'),/también hay una falta: retírala antes/);f.activo=false;falla(()=>box.retencionesDePeriodo(w,'S40'),/recalcularla\.$/);box.DESC.pop();d.ajustes_semana._periodo_movido=false;}
 activos=sin;box.calendarioNominaDe=()=>cal({desde:'2026-12-28',hasta:'2027-01-03'});box.retencionesDePeriodo(w,'S40');n++;d.ajustes_semana._periodo_movido=true;
 falla(()=>box.retencionesDePeriodo(w,'S40'),/28\/12\/2026 al 03\/01\/2027.*Abre Casos IMSS/);activos=lista;box.DESC.length=0;box.calendarioNominaDe=calendarioReal;}

// Crédito suspendido, doble o ajustado: con las fechas de la nómina se respeta; con las anteriores, la nómina se detiene.
{const cred=x=>({id:'c',trabajador_id:w.id,obra_id:O,activo:true,recurrente:true,tipo:'PRESTAMO',monto:500,created_at:'2026-05-01T12:00:00Z',semana:'',excepciones:{},ajustes_semana:{},...x}),con=(x,s)=>{box.DESC.length=0;box.DESC.push(cred(x));return box.retencionAplicadaPeriodo(box.DESC[0],w,s,box.perDePeriodo(w,s)).monto;};
 const viejas={desde:'2026-12-28',hasta:'2027-01-03'},cuatro={desde:'2026-12-28',hasta:'2026-12-31'};
 eq(con({excepciones:{S40:'SUSPENDER',_fechas:{S40:cuatro}}},'S40'),0,'suspendido en la nómina de cuatro días');box.retencionesDePeriodo(w,'S40');n++;
 eq(con({ajustes_semana:{S40:{importe_base:100,periodo:cuatro}}},'S40'),100);box.retencionesDePeriodo(w,'S40');n++;
 con({excepciones:{S40:'SUSPENDER',_fechas:{S40:viejas}}},'S40');falla(()=>box.retencionesDePeriodo(w,'S40'),/crédito PRESTAMO tiene una suspensión.*28\/12\/2026 al 03\/01\/2027/);box.retencionesDePeriodo(w,'S41');n++;
 con({ajustes_semana:{S41:{importe_base:100,periodo:{desde:'2027-01-04',hasta:'2027-01-10'}}}},'S41');falla(()=>box.retencionesDePeriodo(w,'S41'),/vuelve a capturarlo/);
 con({excepciones:{S40:'SUSPENDER',_fechas:{S40:{desde:'2026-05-04',hasta:'2026-05-10'}}}},'S40');box.retencionesDePeriodo(w,'S40');n++; // el mismo número en otras fechas es otra nómina
 activos=sin;con({excepciones:{S40:'SUSPENDER',_fechas:{S40:viejas}}},'S40');box.calendarioNominaDe=()=>cal({desde:'2026-12-28',hasta:'2027-01-03'});box.retencionesDePeriodo(w,'S40');n++;activos=lista;box.DESC.length=0;box.calendarioNominaDe=calendarioReal;}
// Una pestaña que no tiene los parámetros nunca calcula siete días para una nómina de cuatro.
activos=sin;falla(()=>box.contextoIncidenciaNomina(w,'S40',{desde:'2026-12-28',hasta:'2026-12-31'}),/4 días y sus parámetros no están cargados/);eq(box.contextoIncidenciaNomina(w,'S39',{desde:'2026-12-21',hasta:'2026-12-27'}).dias,7);
activos=lista;eq(box.contextoIncidenciaNomina(w,'S40',{desde:'2026-12-28',hasta:'2026-12-31'}).dias,4);
// INFONAVIT de una baja en lunes: los días desde que empezó la nómina vigente.
eq(['2026-12-28','2027-01-04','2027-01-11','2027-01-06'].map(f=>box.diasInfonavitBaja({...w,obra_id:O},f)),[1,4,1,0]);eq(box.diasInfonavitBaja({...w,obra_id:O,periodo_pago:'QUINCENAL'},'2027-01-04'),1);
// Las hojas de asistencia conservan seis columnas; el lote de faltas ve todos los días de su nómina.
eq([box.asDiasRango('2026-12-21','2027-01-03').length,box.asDiasRango('2026-12-28','2026-12-31').length,box.asDiasRango('2027-01-01','2027-01-10',null,13).length],[6,4,8]);

/* ---------- La incapacidad se calcula con los valores del día en que se paga, no con los de hoy ---------- */
{const antes=[box.WORKERS,box._CTRLIMSS,box.calendarioNominaDe,box.semRange];box.WORKERS=[w];
 const caso=(desde,hasta)=>{const l=[];for(let f=desde;f<=hasta;f=new Date(Date.parse(f+'T12:00Z')+864e5).toISOString().slice(0,10))l.push({fecha:f,pagador:'IMSS'});return {id:'c',trabajador_id:w.id,obra_id:O,certificado_desde:desde,certificado_hasta:hasta,control_casos_imss_semanas:[40,41].map(s=>({semana:s,detalle_dias:l}))};};
 for(const [c,s,dias] of [[c4,40,4],[c10,41,8]]){const k=caso(c.desde,s===40?c.hasta:'2027-01-08');box._CTRLIMSS=[k];box.semRange=()=>[c.desde,c.hasta];
  const neto=x=>box.nominaSemanal(w,{dias:dias===4?4:10,incapacidadIMSS:x,parametros:c.parametros,fecha:c.fecha_pago}).neto;
  eq(box.ctrlImporteIMSSPeriodo(k,s),box.descuentoFaltasNOI(w,0,0,undefined,dias,{semana:s,...cal(c)}).monto,'S'+s);ok(Math.abs(box.ctrlImporteIMSSPeriodo(k,s)-(neto(0)-neto(dias)))<0.02,'S'+s+' con los valores de su fecha de pago');}
 [box.WORKERS,box._CTRLIMSS,box.calendarioNominaDe,box.semRange]=antes;}

/* ---------- Faltan recibos: una nómina partida empieza en su fecha, no en lunes ---------- */
{const antes=[box.OBRA,box.CIERRES,box.recibosDe,box.activoEn,box.isoWeekDe,box.semanaBaseObra];box.OBRA={id:O,fecha_inicio:'2026-03-30'};box.recibosDe=()=>[];box.semanaBaseObra=()=>'2026-03-30';
 box.isoWeekDe=(o,d)=>{if(Math.abs(d-Date.now())<6e4)return 43;const f=d.toISOString().slice(0,10),p=activos.find(p=>p.desde<=f&&p.hasta>=f);return p?.semana||Math.floor((Date.parse(f+'T12:00Z')-Date.parse('2026-03-30T12:00Z'))/6048e5)+1;};box.today=()=>'2027-01-20';
 const falta=baja=>{const r=box.faltantesReciboDe({id:'r',obra_id:O,periodo_pago:'SEMANAL',estatus:'BAJA',fecha_alta:'2026-12-14',fecha_baja:baja},new Set());return J(r).filter(s=>s>=40);};
 eq(['2026-12-30','2027-01-01','2027-01-02','2027-01-04','2027-01-05'].map(b=>falta(b)),[[40],[40],[40,41],[40,41],[40,41]],'S41 empieza el 1 de enero');
 [box.OBRA,box.CIERRES,box.recibosDe,box.activoEn,box.isoWeekDe,box.semanaBaseObra]=antes;box.today=()=>'2026-12-29';}

/* ---------- Avisos de la proyección: valores que faltan, salario mínimo del día de pago y netos con valores anteriores ---------- */
{const antes=[box.calendarioNominaDe,box.FISC.valores],s7=(desde,pago)=>({desde,hasta:pago,fecha_pago:pago}),CAL={S39:s7('2026-12-21','2026-12-25'),S42:s7('2027-01-11','2027-01-15'),S46:s7('2027-02-08','2027-02-12')};
 box.calendarioNominaDe=(w,s)=>w.periodo_pago==='QUINCENAL'?{desde:'2027-01-01',hasta:'2027-01-15',fecha_pago:'2027-01-15'}:s==='S40'?cal(c4):s==='S41'?cal(c10):CAL[s];
 const ver=(ws,s)=>{const h=box.proyVistaFiscales(ws,s);return Object.fromEntries([...h.matchAll(/data-py-fiscales="(\w+)"[^>]*>(.*?)<\/div>/g)].map(m=>[m[1],m[2].replace(/<[^>]+>/g,'')]));};
 const [bajo,medio,alto,mano]=gente,isr=box.FISC.base.find(x=>x.clave==='ISR_MENSUAL').valor;
 eq(ver(gente,'S39'),{},'una semana de 2026 no avisa nada');eq(ver(gente,'S40'),{},'la nómina de 4 días se paga con valores de 2026: no avisa nada');
 const a=ver(gente,'S41');eq(Object.keys(a),['faltan','minimo'],'la de 10 días recalcula el neto: no lo reporta como anterior');
 ok(/Falta capturar para el 08\/01\/2027: Tarifa mensual de ISR\./.test(a.faltan)&&!/Seguro|UMI|sobre nóminas/.test(a.faltan),'sólo lo que cambia el sueldo');
 ok(/^1 persona tiene un salario diario menor al mínimo de \$348\.12 que rige el 08\/01\/2027\..*#1\.$/.test(a.minimo),a.minimo);
 const b=ver(gente,'S42'),dif=cent([medio].reduce((s,w)=>s+box.nominaSemanal(w,{fecha:'2027-01-15'}).neto-w.sal_semanal,0));
 ok(b.faltan&&b.minimo,'también en semanas de siete días');ok([a.minimo,b.minimo].every(m=>/cuando la nómina anterior ya esté autorizada y a partir del 01\/01\/2027/.test(m)),'dice cuándo actualizar la ficha: una nómina abierta también cambiaría');ok(dif>1&&b.neto.startsWith('1 persona tiene en su ficha un sueldo neto calculado con valores fiscales anteriores. Con los capturados hasta hoy les corresponden $'+dif.toFixed(2)+' más entre todos por el periodo completo, sin faltas. No actualices el neto todavía')&&/lo que falta \(Tarifa mensual de ISR\)\. Son: #2\.$/.test(b.neto),b.neto);
 eq(box.nominaSemanal(alto,{fecha:'2027-01-15'}).neto,alto.sal_semanal,'quien no recibe subsidio no cambia y no se reporta');ok(!/#4/.test(b.neto),'el neto capturado a mano no se reporta');
 const nueva={...medio,sal_semanal:box.nominaSemanal(medio,{fecha:'2027-01-15'}).neto};ok(!ver([nueva],'S42').neto,'ficha ya actualizada: sin aviso');
 ok(/^1 persona tiene en su ficha/.test(ver([medio],'S46').neto),'en febrero todavía reconoce el neto de 2026');
 box.FISC.valores=[...box.FISC.valores,v('ISR_MENSUAL','2027-01-01','2027-12-31',isr)];eq(ver([nueva],'S42'),{},'con todo capturado y la ficha al día no hay avisos');eq(ver([nueva],'S41'),{});
 // Con todo capturado sí se pide actualizar; antes de que rijan, dice desde cuándo: la ficha calcula con los valores del día en que se cambia.
 const ya=ver([medio],'S42').neto;ok(/^1 persona tiene en su ficha.*Con los del 15\/01\/2027 les corresponden \$[\d.]+ más entre todos por el periodo completo, sin faltas\. Elige «Usar ese neto» en su ficha cuando la nómina anterior ya esté autorizada y a partir del 01\/01\/2027, porque la ficha calcula/.test(ya),ya);
 box.today=()=>'2027-01-11';ok(/autorizada: #2\.$/.test(ver([medio],'S42').neto),'ya en enero no repite la fecha');box.today=()=>'2026-12-29';
 // Una semana de siete días con parámetros (otro día de pago) también paga el neto de la ficha; sin subsidio se recalcula.
 const p7=x=>cal({desde:'2027-01-11',hasta:'2027-01-17',fecha_pago:'2027-01-14',parametros:{dias_pago:7,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO',...x}});
 CAL.S42P=p7({});CAL.S42N=p7({subsidio:'NO'});eq(box.sueldoPeriodoSemanal(medio,CAL.S42P),medio.sal_semanal);ok(ver([medio],'S42P').neto,'siete días pagados en jueves');{const v=ver([medio],'S42N').neto,x=cent(-box.sueldoPeriodoDiferencia(medio,CAL.S42N));ok(x>1&&v.includes('$'+x.toFixed(2)+' más entre todos'),'sin subsidio se recalcula, pero el neto anterior cuenta como capturado: '+v);eq(ver([nueva],'S42N'),{});}
 // Seguro de daños y UMI sólo cuentan cuando la retención va por días y hay créditos activos.
 const cred=(id,modalidad,factor,x={})=>{const d={trabajador_id:id,tipo:'INFONAVIT',modalidad,factor,periodicidad:'SEMANAL',activo:true,recurrente:true,...x};return {...d,monto:box.retencionInfonavitDesdeAviso(d,nueva,7,box.retFecha('2027-01-17')),...x};};
 box.DESC=[cred('w2','CUOTA_FIJA',1250),cred('w3','VSM_UMI',12,{activo:false})];
 ok(/01\/2027: Seguro de daños INFONAVIT\./.test(ver([nueva,alto],'S41').faltan),'cuota fija: sólo el seguro');eq(ver([nueva,alto],'S42'),{},'en semana normal se retiene lo guardado');box.DESC[1].activo=true;ok(/Seguro de daños INFONAVIT, UMI de INFONAVIT\./.test(ver([nueva,alto],'S41').faltan));
 box.DESC=[cred('w2','CUOTA_FIJA',1250,{monto:400})];eq(ver([nueva],'S41'),{},'importe capturado a mano: no usa el seguro');box.DESC=[cred('w2','CUOTA_FIJA',0,{monto:400})];eq(ver([nueva],'S41'),{},'sin factor tampoco');
 box.DESC=[cred('w2','CUOTA_FIJA',1250,{infonavit_avisos_historial:[{desde:'2027-02-01',antes:{modalidad:'VSM_UMI',factor:12},despues:{modalidad:'CUOTA_FIJA',factor:1250}}]})];ok(/UMI de INFONAVIT\./.test(ver([nueva],'S41').faltan||''),'cuenta la modalidad que rige en el periodo');box.DESC=[];
 // Subir sólo el salario diario deja el neto anterior: se pagaría menos y se avisa, también en la nómina por días.
 const aMedias={...bajo,sd:348.12,sdi:365.29},bien={...aMedias,sal_semanal:box.nominaSemanal(aMedias,{fecha:'2027-01-15'}).neto},menos=cent(bien.sal_semanal-aMedias.sal_semanal);
 let m=ver([aMedias],'S42');eq(Object.keys(m),['menor']);ok(m.menor.startsWith('1 persona tiene en su ficha un neto menor al que da su salario diario: en este periodo se les pagarían $'+menos.toFixed(2)+' menos entre todos')&&m.menor.endsWith('#1.'),m.menor);
 m=ver([aMedias],'S41');const real=cent(box.sueldoPeriodoSemanal(bien,cal(c10))-box.sueldoPeriodoSemanal(aMedias,cal(c10)));eq(Object.keys(m),['menor']);ok(real>200&&m.menor.includes('$'+real.toFixed(2)+' menos'),'10 días: '+real+' '+m.menor);
 eq([ver([bien],'S42'),ver([bien],'S41')],[{},{}],'con el neto actualizado no hay avisos');eq(ver([mano],'S42'),{},'un neto pactado mayor no se reporta');
 const sinSubir=ver([bajo],'S42');eq(Object.keys(sinSubir),['minimo'],'quien está debajo del mínimo recibe una sola instrucción');ok(/el salario diario, el SDI y el neto antes de generar/.test(sinSubir.minimo));
 const q={id:'q',obra_id:O,no_trab:9,periodo_pago:'QUINCENAL',sd:316,sdi:332.46,sal_semanal:4610.69};eq(Object.keys(ver([q],'Q2701')),['minimo'],'la quincena avisa del mínimo; su neto lo revisa el ISR quincenal');
 eq(Object.keys(ver(Array.from({length:14},(_,i)=>({...bajo,no_trab:i+1})),'S41')),['minimo']);ok(/#12 y 2 más\.$/.test(ver(Array.from({length:14},(_,i)=>({...bajo,no_trab:i+1})),'S41').minimo),'lista larga resumida');
 eq(ver([{...bajo,sd:null},{...bajo,sd:0}],'S41'),{},'sin salario capturado no se inventa');
 eq(['S39','S40','S41','S42'].map(s=>Object.keys(ver([{...medio,sal_semanal:2000}],s))),[['menor'],['menor'],['menor'],['menor']],'neto capturado por debajo del cálculo: se dice en cualquier periodo');
 [box.calendarioNominaDe,box.FISC.valores]=antes;}

/* ---------- Pares configurados ---------- */
eq(P.pares({configurados:[c4,c10]}).map(x=>[x.lunes,x.primera.hasta,x.segunda.desde]),[['2026-12-28','2026-12-31','2027-01-01']]);eq(P.pares({configurados:[c10]})[0].lunes,'2026-12-28','una sola parte conserva su par');eq(P.pares({}),[]);
console.log('PASS parámetros de nómina: '+n+' comprobaciones');
