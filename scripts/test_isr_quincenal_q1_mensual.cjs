// Ajuste ISR de la segunda quincena con el «Desglose de ISR» Mensual de NOI de la primera quincena del mismo mes.
// Código real de 27 (tarifa), 53 (motor quincenal) y 48 (lector y ajuste); libro Excel real (xlsx-js-style) con la
// misma forma del reporte NOI (encabezados en filas 1–14, 26 columnas). Datos ficticios; sin red ni escrituras.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(a,b,m);n++;},bad=(f,rx,m)=>{assert.throws(f,rx,m);n++;};
const pick=(p,names)=>{const s=fs.readFileSync(p,'utf8');let out='';for(const nd of acorn.parse(s,{ecmaVersion:'latest'}).body){
 const k=nd.type==='FunctionDeclaration'?nd.id.name:nd.type==='VariableDeclaration'?nd.declarations[0].id.name:null;if(names.includes(k))out+=s.slice(nd.start,nd.end).replace(/^const /,'var ')+'\n';}return out;};
const box={console,Math,Number,String,Object,Array,Error,JSON,Date,RegExp,Set,Map,XLSX,
 CFGEMP:{fiscal:{},motores_nomina:{QUINCENAL:{por_obra:{O:{codigo:'NOI_Q_FICTICIO_152083',divisor_isr:30.4,factor_falta:1,dias_fiscales:15.2083,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'}}}}}};
vm.createContext(box);
vm.runInContext('function periodoPago(w){return w.periodo_pago||"SEMANAL";}\n'+
 pick('frontend/modulos/27-fiscal-costos.js',['FISC','redondearCentavos','ISR_M'])+
 pick('frontend/modulos/53-motor-nomina-quincenal.js',['nominaQuincenalParametros','perfilNominaQuincenal','isrOrdinarioQuincenal','nominaQuincenal'])+
 pick('frontend/modulos/10-proyeccion-nomina.js',['proyOrdenRetencion','proyRepartirRetenciones','proySumarRetenciones'])+
 pick('frontend/modulos/48-isr-mensual-quincenal.js',['isrQNumero','isrQPeriodo','isrQCalcular','isrQNormalizar','isrQFechasNOI','isrQIdentificar','isrQParsearLibro','isrQCompletarDesdeQ1','isrQAplicarFila']),box);
const r2=x=>Math.round(x*100)/100;
// Personal ficticio (mismos salarios que un centro quincenal real; nombres inventados).
const personal=[[3,'ANA','PRUEBA','UNO',333],[14,'BETO','PRUEBA','DOS',540],[16,'CARLA','PRUEBA','TRES',793],[18,'DANIEL','PRUEBA','CUATRO',850]]
 .map(([no,nom,ap1,ap2,sd])=>({id:'w'+no,obra_id:'O',no_trab:no,nombres:nom,primer_apellido:ap1,segundo_apellido:ap2,sd,sdi:r2(sd*1.0493),periodo_pago:'QUINCENAL'}));
// Libro con la forma NOI «Desglose de ISR» Mensual de Q1.
function libro(periodo,{tipo='Mensual',alterar}={}){
 const f=1.998908,enc=[['Nombre de la Empresa: EMPRESA FICTICIA'],['Desglose de ISR'],['Periodo de Pago: '+periodo],['Deducción: D001 ISR'],['Tipo de Cálculo de ISR: '+tipo],['Usuario: Prueba'],['Fecha y Hora: 27/11/2026'],
  ['Número de la tabla de Impuesto: 01'],['Número de la tabla de Subsidio al Empleo: 03'],['Días de la nómina: 15.208300'],['Días del mes: 30.400000'],['Factor Mensual (Días Mes/ Días Nómina): '+f.toFixed(6)],
  ['','','','Base Gravable Mensual'],['Trabajador','Nombre','Salario Diario','Gravable del Periodo',' - Impuesto Local',' = Base Gravable',' * Factor Mensual',' = Base Gravable Mensual','Gravable Mensual',' - Límite Inferior',' = Exc. Límite Inferior',' * Porcentaje',' = Impuesto Marginal',' + Cuota Fija',' = Imp. Determinado (art. 113)','Subsidio Empleo (art. 8)','ISR Determinado',' - Subs. Empledo',' = ISR Mensual',' = Excedente Subs. Empleo Mensual','ISR Mensual',' / Factor del Periodo',' = ISR del Periodo','Exc. Subs. Empleo Mensual',' / Factor del Periodo',' = Excedente  Subsidio Empleo del Periodo']];
 for(const w of personal){
  const g=r2(w.sd*15.2083),base=g*f;let t;for(const x of box.ISR_M)if(base>=x[0])t=x;const li=t[0]>0.01?r2(t[0]-0.01):t[0],imp=t[2]+(base-li)*t[3]/100;
  const sub=base<=11492.66?535.65:0,mens=Math.max(0,imp-sub);let nom=mens/f;if(alterar&&alterar.no===w.no_trab)nom=alterar.valor;
  enc.push([String(w.no_trab).padStart(10),[w.nombres,w.primer_apellido,w.segundo_apellido].join(' '),w.sd,g,0,g,f,base,base,li,base-li,t[3]/100,(base-li)*t[3]/100,t[2],imp,sub,imp,sub,mens,0,mens,f,nom,0,f,0]);
 }
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(enc),'Desglose de ISR Mensual');
 return XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});
}
const D='2026-11-16',H='2026-11-30',parse=(wb,d=D,h=H)=>JSON.parse(JSON.stringify(vm.runInContext('isrQParsearLibro',box)(wb,personal,d,h)));
const completar=f=>JSON.parse(JSON.stringify(vm.runInContext('isrQCompletarDesdeQ1',box)(f,personal,D,H)));
// 1) Lectura del desglose Mensual de Q1 de noviembre para ajustar Q2 de noviembre.
const filas=parse(libro('Del 01/Nov/26 al 15/Nov/26'));
eq(filas.length,4,'lee las cuatro filas');
eq(filas.map(f=>[f.no_trab,f.fuente_tipo,f.gravable_acumulado]),[[3,'NOI_Q1_MENSUAL',5064.36],[14,'NOI_Q1_MENSUAL',8212.48],[16,'NOI_Q1_MENSUAL',12060.18],[18,'NOI_Q1_MENSUAL',12927.06]],'gravable de Q1 por trabajador');
eq(filas.map(f=>f.isr_acumulado),[103.44,828.74,1631.37,1816.53],'ISR retenido en Q1 (ISR de la nómina, a centavos)');
// 2) Completar con el motor quincenal: base Q2 = sueldo ordinario; ISR Q2 = ISR mensual − ISR Q1.
const comp=completar(filas);
eq(comp.map(f=>f.gravable_actual),[5064.36,8212.48,12060.18,12927.06],'gravable de Q2 del motor (sin incidencias)');
eq(comp.map(f=>f.isr_ordinario),[103.44,828.74,1631.37,1816.53],'ISR ordinario de Q2 del motor');
eq(comp.map(f=>f.isr_noi_raw),[103.93,829.43,1632.39,1817.56],'ISR Q2 ajustado (mismo resultado que el desglose ajustado de NOI)');
ok(comp.every(f=>f.criterio_limite_inferior==='NOI_SUPERIOR_ANTERIOR'&&f.perfil==='NOI_Q_FICTICIO_152083'),'criterio y perfil del centro registrados');
const calc=JSON.parse(JSON.stringify(vm.runInContext('isrQCalcular',box)(comp[0])));
eq([calc.base_mensual,calc.isr_mensual,calc.isr_quincenal,calc.delta_isr],[10128.72,207.37,103.93,0.49],'#3: base mensual, ISR mensual, ISR Q2 y diferencia');
// 3) Aplicación en la nómina de Q2: el motor acepta la fuente y retiene el ISR ajustado.
const N=JSON.parse(JSON.stringify(vm.runInContext('nominaQuincenal',box)(personal[0],{dias:15,desde:D,hasta:H,fuenteISR:comp[0]})));
eq([N.bruto,N.isr,N.ajuste_mensual.isr_quincenal],[5064.36,103.93,103.93],'nómina Q2: ISR ajustado aplicado');
bad(()=>vm.runInContext('nominaQuincenal',box)(personal[0],{dias:15,desde:D,hasta:H,faltas:1,fuenteISR:comp[0]}),/base quincenal/,'con faltas en Q2 la fuente no se aplica en silencio');
// Aplicación en el modelo de nómina (proyección / control salarial): el ISR sube y la previsión lo compensa; neto igual.
const fila={w:personal[0],sueldo:4834.71,prevision:1035.71,incidencias:0,creditos:0,otras:0,neto:5870.42,costo:7000};
const fuente={...comp[0],id:'S1',archivo_sha256:'h',revision:1,resultado:calc};
const ap=JSON.parse(JSON.stringify(vm.runInContext('isrQAplicarFila',box)(fila,fuente)));
eq([ap.sueldo,ap.prevision,ap.neto,ap.isr_mensual.isr_quincenal,ap.isr_mensual.delta_isr],[4834.22,1036.2,5870.42,103.93,0.49],'aplicación: sueldo −0.49, previsión +0.49, neto sin cambio');
bad(()=>vm.runInContext('isrQAplicarFila',box)({...fila,prevision:0,neto:4834.71},fuente),/previsión o neto fiscal insuficiente/,'sin previsión para compensar: revisión requerida');
// 4) Rechazos con mensaje claro.
bad(()=>parse(libro('Del 01/Oct/26 al 15/Oct/26')),/primera quincena del mismo mes \(01–15\/11\).*01 al/,'desglose de otro mes');
bad(()=>parse(libro('Del 16/Nov/26 al 30/Nov/26')),/primera quincena del mismo mes/,'desglose mensual que no es de Q1');
bad(()=>completar(parse(libro('Del 01/Nov/26 al 15/Nov/26',{alterar:{no:14,valor:900}}))),/ISR de la nómina no corresponde|no coincide con el motor/,'ISR de Q1 alterado');
bad(()=>parse(libro('Del 01/Nov/26 al 15/Nov/26',{tipo:'Anual'})),/no es un «Desglose de ISR» de NOI/,'tipo de cálculo no reconocido');
bad(()=>vm.runInContext('isrQParsearLibro',box)(libro('Del 01/Nov/26 al 15/Nov/26'),[{...personal[0],sd:334},...personal.slice(1)],D,H),/SD distinto/,'SD distinto de la ficha');
bad(()=>vm.runInContext('isrQParsearLibro',box)(libro('Del 01/Nov/26 al 15/Nov/26'),personal,'2026-11-01','2026-11-15'),/segunda quincena/,'sólo se ajusta la segunda quincena');
// 5) El ISR de Q1 del archivo debe cuadrar con el motor (perfil distinto → error).
box.CFGEMP.motores_nomina.QUINCENAL.por_obra.O.dias_fiscales=15.21;box.CFGEMP.motores_nomina.QUINCENAL.por_obra.O.divisor_isr=30.416666666666668;
bad(()=>completar(filas),/no coincide con el motor quincenal/,'perfil del centro distinto al del archivo: no aplica');
console.log('PASS ISR Q2 con desglose Mensual de Q1: '+n+' comprobaciones; lectura, cuadre con el motor, ajuste art. 96, aplicación y rechazos.');
