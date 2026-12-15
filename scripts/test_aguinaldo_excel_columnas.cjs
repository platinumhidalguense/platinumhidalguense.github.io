
// Excel real con datos ficticios. Nunca conecta a Supabase ni modifica el modelo recibido.
// «Registrado y diferencial» (15/12/2026) es el depósito íntegro (hojaIntegro); «Sólo diferencial» conserva la hoja por componentes.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),XLSX=require('xlsx-js-style');
const A=require('../frontend/modulos/72-aguinaldo-nucleo.js');let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const round=A.util.r2,box={window:null,XLSX,console,Date,Math,Number,String,Array,Object,Set,Map,JSON,redondearCentavos:round,
 fullName:w=>w.nombres,periodoPago:w=>w.periodo_pago,OBRAS:[{id:'o',nombre:'Centro ficticio'}],razonSocialEmpresa:()=> 'Empresa ficticia',fmtD:v=>v,money:v=>Number(v).toFixed(2),esc:v=>String(v??''),MOTOR_NOMINA_VERSION:'motor-ficticio',today:()=>'2026-12-15'};
box.window=box;vm.createContext(box);const ex=fs.readFileSync('frontend/modulos/07-exportacion-corporativa.js','utf8');vm.runInContext(ex.slice(0,ex.indexOf('function dlPlain')),box);vm.runInContext(fs.readFileSync('frontend/modulos/74-aguinaldo-corrida.js','utf8'),box);
const UI=box.PLATINUM_AGUINALDO_UI,p={ejercicio:2026,corte:'2026-12-31',dias_pactados:15,componentes:'AMBOS',metodo_isr:'ART174'};
const src=(monto=500,divisor=7,real=null)=>({estado:'DETERMINADO',fuente:'SUELDO_INTERNO',monto,divisor,periodicidad:divisor===7?'SEMANAL':'QUINCENAL',...(real!=null?{sueldo_real:real}:{})});
const entrada={ejercicio:2026,salario_base:500,dias_pactados:15,corte:'2026-12-31',hoy:'2026-11-26',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-11',metodo_isr:'ART174',ingreso_mensual_ordinario:15200,tarifa_mensual:[[0.01,1e12,0,10]]};
const fila=(no=1,fu=src(500,7,4000),cambios={},apps=[],mode='AMBOS')=>{const f=A.calcularComponentes({...entrada,...cambios},fu,mode,apps);return{w:{no_trab:no,nombres:'Persona ficticia '+no,nss:'00000000000',obra_id:'o',periodo_pago:fu?.periodicidad||'SEMANAL',sd:cambios.salario_base||500},fila:f,x:{fuente_diferencial:fu},sel:{incluido:true},estado_revision:f.estado==='LISTA'?'LISTA':'DATOS_PENDIENTES',motivo:null};};

/* ---------- Íntegro: base mayor, causado IMSS y real, diferencial informativo, bruto NOI elevado ---------- */
const hoja=(fs,params=p,analisis=false)=>UI._pruebas.hojaIntegro(fs,params,analisis);
let f=fila(),original=JSON.stringify(f),ws=hoja([f]);const heads=XLSX.utils.sheet_to_json(ws,{header:1})[2];
eq(heads.length,23,'columnas completas en la hoja del íntegro');eq([heads[9],heads[12],heads[13],heads[14],heads[15],heads[16],heads[19],heads[20],heads[22]],['SD IMSS','BASE USADA (LA MAYOR)','AGUINALDO CAUSADO IMSS','AGUINALDO CAUSADO REAL','DIFERENCIAL (REAL − IMSS)','BRUTO NOI (ELEVADO)','ISR A CARGO DE LA EMPRESA','A DISPERSAR POR IMSS','FIRMA DE RECIBIDO'],'encabezados del íntegro');
eq([ws.J4.v,ws.K4.v,ws.L4.v,ws.M4.v],[500,571.43,'SUELDO_INTERNO · $4000.00 SEMANAL ÷ 7',571.43],'SD, sueldo real diario y fuente');
eq([ws.N4.v,ws.O4.v,ws.P4.v,ws.U4.v],[7500,8571.43,1071.43,8571.43],'causado IMSS + diferencial = causado real = a dispersar');
eq([round(ws.Q4.v-ws.T4.v),round(ws.R4.v+ws.S4.v),ws.R4.v],[8571.43,ws.Q4.v,3519.3],'bruto NOI − ISR = causado; exento 30 UMA');
eq([ws.P4.f,ws.Q4.f,ws.U4.f,ws.U5.f],['O4-N4','R4+S4','Q4-T4','SUM(U4:U4)'],'fórmulas legibles');eq(ws.V4.v,'Lista para pagar · base sueldo real','estado con la base usada');
eq(JSON.stringify(f),original,'exportar no modifica cálculo, fuentes ni aplicaciones');
const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'AGUINALDO 2026');const out=XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});
eq([out.Sheets['AGUINALDO 2026'].U4.v,out.Sheets['AGUINALDO 2026'].P4.f],[8571.43,'O4-N4'],'XLSX serializado conserva importe y fórmula');
const muchos=[f,fila(2,src(500,7,3200)),fila(3,{estado:'SIN_DIFERENCIAL',fuente:'SIN DIFERENCIAL REGISTRADO'}),fila(4,src(2000,15.21,9605.25))];ws=hoja(muchos);
eq([ws.M5.v,ws.P5.v,ws.V5.v],[500,0,'Lista para pagar · base SD IMSS'],'SD IMSS mayor que el real (3,200 ÷ 7): sólo cuenta el IMSS');
eq([ws.L6.v,ws.K6.v,ws.P6.v,ws.U6.v],['Sin diferencial registrado','',0,7500],'sin diferencial: causado sobre SD, íntegro');
eq([ws.L7.v,ws.K7.v],['SUELDO_INTERNO · $9605.25 QUINCENAL ÷ 15.21',631.51],'quincenal no divide entre siete');
eq([ws.U8.f,ws.U8.v,ws.P8.v],['SUM(U4:U7)',round(muchos.reduce((s,x)=>s+x.fila.integro.dispersar_imss,0)),round(muchos.reduce((s,x)=>s+x.fila.integro.diferencial,0))],'totales de lo dispersado y del diferencial');
const sin=fila(7,null);ws=hoja([f,sin],p,true);
eq([ws.N5.v,ws.O5.v,ws.U5.v,ws.Q5.v],[7500,'','',''],'pendiente: causado IMSS visible; íntegro, bruto y dispersión vacíos (no se inventa cero)');eq(ws.W3.v,'MOTIVO / DATO PENDIENTE','análisis conserva observaciones');
eq([ws.U6.v,ws.N6.v],[8571.43,15000],'el total suma lo confirmado; causado IMSS de ambos');
const falta=fila(6,src(500,7,4000),{ausencias:{digitales:[{fecha:'2026-07-01',naturaleza:'FALTA_INJUSTIFICADA'}],rangos:[],historicas:[]}});ws=hoja([falta]);
eq([ws.H4.v,ws.O4.v],[364,round(4000/7*15*364/365)],'falta afecta días una vez sobre la base mayor');

/* ---------- «Sólo diferencial»: hoja por componentes (registrado como referencia) ---------- */
const sheet=(fs,params,analysis=false)=>UI._pruebas.hojaComponentesColumnas(fs,params,analysis),pd={...p,componentes:'DIFERENCIAL'};
const d1=fila(8,src(),{},[],'DIFERENCIAL');ws=sheet([d1],pd);const hd=XLSX.utils.sheet_to_json(ws,{header:1})[2];
eq([hd.length,hd[10],hd[21]],[32,'REGISTRADO: AGUINALDO CAUSADO','DIFERENCIAL: AGUINALDO CAUSADO'],'componentes identificados');
eq([ws.K4.v,ws.V4.v,ws.AA4.v,ws.AB4.v,ws.AB4.f],[7500,1071.43,1071.43,1071.43,'AA4'],'diferencial íntegro; registrado de referencia no se duplica');
const masD=[d1,fila(9,src(10000),{},[],'DIFERENCIAL'),fila(10,src(0),{},[],'DIFERENCIAL'),fila(11,src(2000,15.21),{},[],'DIFERENCIAL')];ws=sheet(masD,pd);
eq([ws.AA5.v,ws.AA6.v,ws.T7.v,ws.AA7.v,ws.AB8.f],[21428.57,0,15.21,1972.39,'SUM(AB4:AB7)'],'diferencial grande, cero confirmado, quincenal y total');
const apps=[{id:'a',componente:'REGISTRADO',estado:'APLICADO',estado_destino:'PAGADO',bruto:7500,exento:3519.3,gravado:3980.7,isr:398.07,neto:7101.93,metodo_isr:'ART174',fecha_pago:'2026-12-11'}],prev={fiscal_anual:{exento_usado:3519.3,pendientes:[]},evidencias:[{id:'a',operacion:'APL:a',origen:'APLICACION',estado:'PAGADO',importe_bruto:7500,exento:3519.3,fecha_pago:'2026-12-11',aplicado:true}]};
ws=sheet([fila(5,src(),prev,apps,'DIFERENCIAL')],pd);eq([ws.N4.v,ws.AB4.v],[0,1071.43],'registrado ya aplicado no se entrega otra vez; sólo complemento');
const sinD=fila(12,null,{},[],'DIFERENCIAL');ws=sheet([sinD],pd,true);eq([ws.S4.v,ws.AA4.v,ws.AB5.v,ws.AF3.v],['','','','MOTIVO / DATO PENDIENTE'],'fuente desconocida sin convertir a cero');
eq(JSON.stringify(hd).includes('DIFERENCIAL: EXENTO'),false,'no etiqueta el pago separado como exento fiscal');
console.log('PASS Excel aguinaldo por columnas:',n,'comprobaciones; íntegro (base mayor, causado IMSS/real, diferencial informativo, bruto NOI elevado, pendientes, quincenal, totales y XLSX real) y sólo diferencial por componentes; no escribe nómina.');
