// Presupuesto interno separado de exención fiscal. Datos ficticios; sin red ni escrituras.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),XLSX=require('xlsx-js-style');
const A=require('../frontend/modulos/72-aguinaldo-nucleo.js'),r2=A.util.r2,J=x=>JSON.parse(JSON.stringify(x));let n=0;
const eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
let llamadas=[];
const tarifa=[[0.01,1e12,0,10]],fiscal={uma:117.31,subsidio_pct:15.02,subsidio_tope_mensual:11492.66,tarifa};
const box={window:null,XLSX,console,Date,Math,Number,String,Array,Object,Set,Map,JSON,redondearCentavos:r2,ISR_M:tarifa,
 fullName:w=>w.nombres,periodoPago:w=>w.periodo_pago,OBRAS:[{id:'o',nombre:'CENTRO PLATINUM'},{id:'j',nombre:'CENTRO JIRE'}],razonSocialEmpresa:()=>'EMPRESA FICTICIA',
 fmtD:v=>String(v).split('-').reverse().join('/'),today:()=>'2026-12-03',money:v=>Number(v).toFixed(2),esc:v=>String(v??''),
 FISC:()=>fiscal,calendarioConParametros:()=>null,calendarioSemanalFechas:(o,desde,hasta)=>({desde,hasta}),nominaSemanal:w=>{llamadas.push('SEMANAL');return{bruto:w.sd*7};},nominaQuincenal:w=>{llamadas.push('QUINCENAL');return{bruto:w.sd*15};},
 perfilNominaQuincenal:()=>({dias_fiscales:15}),isrPeriodo:b=>b*.1,isrOrdinarioQuincenal:b=>({isr:r2(b*.1),subsidio:0})};
box.window=box;box.PLATINUM_AGUINALDO=A;vm.createContext(box);
const excel=fs.readFileSync('frontend/modulos/07-exportacion-corporativa.js','utf8');vm.runInContext(excel.slice(0,excel.indexOf('function dlPlain')),box);
for(const mod of ['74-aguinaldo-corrida','88-conciliador-aguinaldo'])vm.runInContext(fs.readFileSync('frontend/modulos/'+mod+'.js','utf8'),box);
const P=box.PLATINUM_AGUINALDO_UI._pruebas,Q=box.PLATINUM_CONCILIADOR_AGUINALDO._pruebas,tope=A.exencion(1,'2026-12-11',0).tope;
let serial=0;
function persona({empresa='PLATINUM',periodo='SEMANAL',metodo='ART174',usado=0,inicio='2026-11-30',sd=300,modo='REGISTRADO'}={}){
 const w={id:'w'+(++serial),no_trab:serial,nombres:'PERSONA FICTICIA '+serial,obra_id:empresa==='JIRE'?'j':'o',estatus:'ACTIVO',periodo_pago:periodo,sd,fecha_reingreso:inicio,cuenta:'1234567890',banco:'BBVA'};
 const dest={fecha_pago:'2026-12-11',periodicidad:periodo,desde:'2026-12-01',hasta:'2026-12-15',dias:15};
 const calc=g=>periodo==='SEMANAL'?A.isrArt96Semanal({bruto_ordinario:sd*7,dias:7,gravado:g},fiscal,b=>b*.1):A.isrArt96Quincenal({bruto_ordinario:sd*15,gravado:g},b=>({isr:r2(b*.1),subsidio:0}));
 const anual={exento_usado:usado,pendientes:[],referencias:[{tipo:'CFDI',id:'PAGO-ANTERIOR',exento:usado}]};
 const fuente={estado:'DETERMINADO',monto:350,divisor:7,periodicidad:'SEMANAL',fuente:'SUELDO_INTERNO',sueldo_real:r2(sd*7+350)};
 const fila=A.calcularComponentes({ejercicio:2026,salario_base:sd,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-03',tramos:[{desde:inicio,hasta:null}],ausencias:{},fiscal_anual:anual,fecha_pago:dest.fecha_pago,metodo_isr:metodo,ingreso_mensual_ordinario:sd*30.4,tarifa_mensual:tarifa,calcularIsr96:calc},fuente,modo,[]);
 return{w,dest,fila,x:{fiscal_anual:anual,fuente_diferencial:fuente},puede_aplicar:fila.estado==='LISTA'};
}
const parametros=(metodo='ART174',modo='REGISTRADO')=>({ejercicio:2026,metodo_isr:metodo,componentes:modo});
const armar=(fs,{metodo='ART174',modo='REGISTRADO',interna=true,partes=1,empresa='PLATINUM'}={})=>P.armarProyeccion(fs,{p:parametros(metodo,modo),empresa,interna,pago:{partes,fecha1:'2026-12-04',fecha2:'2026-12-11'}});
for(const empresa of ['PLATINUM','JIRE'])for(const periodo of ['SEMANAL','QUINCENAL'])for(const metodo of ['ART174','ART96'])for(const usado of [0,tope/2,tope*10]){
 const f=persona({empresa,periodo,metodo,usado}),antes=J(f);freeze(f);const pr=armar([f],{empresa,metodo}),x=pr.filas[0];
 eq(f.fila.derecho.dias_computables,32,'Último ciclo30nov–31dic');eq(x.total.exento,x.total.bruto,'Proporcional cabe en30UMA completas');eq(x.total.isr,0,'ISR interno estimado cero');
 eq(x.criterio_interno.tope,tope);eq(x.criterio_interno.exento_anual_usado_referencia,usado);eq(x.referencia_fiscal.isr,f.fila.fiscal.isr,'Referencia fiscal original');eq(J(f),antes,'Fuentes y acumulados no mutados');
 ok(pr.interna&&pr.criterio==='30_UMA_COMPLETAS_INTERNO_V1');
}
ok(llamadas.includes('SEMANAL')&&llamadas.includes('QUINCENAL'),'Art96 conserva adaptadores por motor');
const muestra=[persona({inicio:'2026-01-01',sd:500,usado:tope}),persona({empresa:'JIRE',inicio:'2026-01-01',sd:333.33,usado:1000})];
const internal=armar(muestra,{partes:2}),oficial=armar(muestra,{interna:false,partes:2});
for(const x of internal.filas){
 const f=muestra.find(f=>f.w.id===x.w.id),ref=oficial.filas.find(y=>y.w.id===x.w.id).total;
 eq(x.total.exento,Math.min(x.total.bruto,tope));eq(x.referencia_fiscal,ref);ok(x.total.isr<ref.isr,'Consumo anterior no reduce el tope interno');
 eq(x.criterio_interno.diferencia_neto,r2(x.total.neto-ref.neto));
 for(const key of ['bruto','exento','gravado','isr','neto','dif','transferir'])eq(r2(x.partes[0][key]+x.partes[1][key]),x.total[key],'Dos partes suman '+key);
 ok(x.partes.every(p=>r2(p.exento+p.gravado)===p.bruto&&r2(p.bruto-p.isr)===p.neto),'Cada parte cuadra');
}
const out=XLSX.read(XLSX.write(P.libroProyeccion(internal),{type:'buffer',bookType:'xlsx'}),{type:'buffer',cellFormula:true});
eq(out.SheetNames,['CONCENTRADO','PARTE 1 04-12-2026','PARTE 2 11-12-2026','REFERENCIA FISCAL']);
const rows=n=>XLSX.utils.sheet_to_json(out.Sheets[n],{header:1,defval:''});
for(const sheet of out.SheetNames){ok(/INTERNA|INTERNO/.test(rows(sheet)[0][0]),'Rótulo interno en cada hoja');}
const refRows=rows('REFERENCIA FISCAL'),part1=rows('PARTE 1 04-12-2026'),part2=rows('PARTE 2 11-12-2026'),con=rows('CONCENTRADO');
for(const x of internal.filas){const r=refRows.find(r=>r[0]===x.w.no_trab),a=part1.find(r=>r[0]===x.w.no_trab),b=part2.find(r=>r[0]===x.w.no_trab),c=con.find(r=>r[0]===x.w.no_trab);
 eq(r.slice(3),[x.referencia_fiscal.bruto,x.referencia_fiscal.exento,x.referencia_fiscal.gravado,x.referencia_fiscal.isr,x.referencia_fiscal.neto,x.referencia_fiscal.dif,x.referencia_fiscal.transferir,x.total.exento,x.total.isr,x.total.transferir,x.criterio_interno.diferencia_neto]);
 eq(r2(a[10]+b[10]),x.total.transferir);eq(c[8],x.total.transferir);eq([a[3],out.Sheets['PARTE 1 04-12-2026']['D'+(part1.indexOf(a)+1)].t],['1234567890','s'],'Cuenta como texto');
}
const total=refRows.find(r=>r[0]==='TOTAL');eq(total[12],r2(internal.filas.reduce((s,x)=>s+x.total.transferir,0)));ok(out.Sheets['REFERENCIA FISCAL']['M'+refRows.length].f.startsWith('SUM('),'Total de referencia con fórmula');
const ambosF=persona({inicio:'2026-01-01',sd:500,usado:tope,modo:'AMBOS'}),ambos=armar([ambosF],{modo:'AMBOS'}).filas[0];
// «Registrado y diferencial» (íntegro): el depósito no cambia con el criterio interno; sólo se vuelve a elevar el bruto con 30 UMA completas.
{const g=ambosF.fila.integro,t=ambos.total,rf=ambos.referencia_fiscal;
 eq([t.dif,t.transferir,rf.transferir,t.neto,ambos.criterio_interno.diferencia_neto],[0,g.causado,g.causado,g.causado,0],'íntegro: a dispersar = causado real con ambos criterios');
 eq([r2(t.bruto-t.isr),r2(rf.bruto-rf.isr),t.exento,rf.exento],[g.causado,g.causado,tope,0],'bruto elevado al centavo; interno con 30 UMA completas, fiscal con la exención ya usada');
 ok(rf.isr>t.isr&&rf.bruto>t.bruto,'con la exención agotada el ISR fiscal (a cargo de la empresa) es mayor');
 eq([t.imss,t.dif_real,r2(t.imss+t.dif_real)],[g.causado_imss,g.diferencial,g.causado],'causado IMSS + diferencial = a dispersar');ok(g.diferencial>0,'sueldo real mayor que el SD');}
const solo=persona({modo:'DIFERENCIAL'});eq(armar([solo],{modo:'DIFERENCIAL'}).filas[0].total.neto,0,'Sólo diferencial no fabrica registrado');
assert.throws(()=>armar([{...muestra[0],w:{...muestra[0].w,estatus:'BAJA'}}]),/sólo.*activos/i);n++;
assert.throws(()=>Q.fotografias(internal),/proyección interna/);n++;assert.throws(()=>Q.fotografias({...internal,interna:false,criterio:'FISCAL_ANUAL'}),/proyección interna/);n++;
eq(Q.fotografias(oficial).map(x=>x.snapshot.items[0].neto),oficial.filas.map(x=>x.total.neto),'Conciliador sólo recibe referencia fiscal');
const codigo=fs.readFileSync('frontend/modulos/74-aguinaldo-corrida.js','utf8');ok(codigo.includes('enviar(filasProyeccion({interna:false}))'),'Botón de conciliación pide cálculo fiscal explícito');
console.log('PASS proyección interna: '+n+' comprobaciones;24 escenarios PLATINUM/JIRE y semanal/quincenal,0/medio/10topes usados,32días,reutilización96/174,diferencial íntegro,centavos,Excel real y separación fiscal sin escrituras.');
