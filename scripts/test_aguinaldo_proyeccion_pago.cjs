// Proyección de pago del aguinaldo (nómina extraordinaria, timbrado aparte): Excel REAL (xlsx-js-style) con el
// formato de las proyecciones de dispersión, uno o dos pagos iguales, forma de pago por cuenta, diferencial íntegro
// en su propia columna y validaciones de fechas. Datos ficticios; sin red ni escrituras.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style');
const A=require('../frontend/modulos/72-aguinaldo-nucleo.js');let n=0;
const J=x=>x===undefined?x:JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const pick=(p,names)=>{const s=fs.readFileSync(p,'utf8');let out='';for(const nd of acorn.parse(s,{ecmaVersion:'latest'}).body)if(nd.type==='FunctionDeclaration'&&names.includes(nd.id.name))out+=s.slice(nd.start,nd.end)+'\n';return out;};
const r2=A.util.r2,box={window:null,XLSX,console,Date,Math,Number,String,Array,Object,Set,Map,JSON,redondearCentavos:r2,
 fullName:w=>w.nombres,periodoPago:w=>w.periodo_pago,OBRAS:[{id:'o',nombre:'CENTRO FICTICIO'},{id:'b',nombre:'ADMON FICTICIA'}],razonSocialEmpresa:()=>'EMPRESA FICTICIA',
 fmtD:v=>{const[y,m,d]=String(v).split('-');return d+'/'+m+'/'+y;},today:()=>'2026-12-03',money:v=>Number(v).toFixed(2),esc:v=>String(v??''),MOTOR_NOMINA_VERSION:'motor-ficticio'};
box.window=box;vm.createContext(box);
const ex=fs.readFileSync('frontend/modulos/07-exportacion-corporativa.js','utf8');vm.runInContext(ex.slice(0,ex.indexOf('function dlPlain')),box);
vm.runInContext(pick('frontend/modulos/10-proyeccion-nomina.js',['proyTransferenciaOtroBanco']),box);
vm.runInContext(fs.readFileSync('frontend/modulos/74-aguinaldo-corrida.js','utf8'),box);
const P=box.PLATINUM_AGUINALDO_UI._pruebas;
const entrada={ejercicio:2026,salario_base:500,dias_pactados:15,corte:'2026-12-31',hoy:'2026-11-26',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},
 fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-11',metodo_isr:'ART174',ingreso_mensual_ordinario:15200,tarifa_mensual:[[0.01,1e12,0,10]]};
const fuente={estado:'DETERMINADO',fuente:'SUELDO_INTERNO',monto:500,divisor:7,periodicidad:'SEMANAL'};
const persona=(no,w,cambios={},modo='REGISTRADO',fu=fuente)=>{const f=A.calcularComponentes({...entrada,...cambios},fu,modo,[]);
 return {w:{id:'w'+no,no_trab:no,nombres:'PERSONA FICTICIA '+no,obra_id:'o',periodo_pago:'SEMANAL',sd:entrada.salario_base,...w},fila:f,x:{fuente_diferencial:fu},dest:{fecha_pago:'2026-12-11'},puede_aplicar:f.estado==='LISTA'};};
// Transferencia BBVA, transferencia a otro banco, cheque, sin cuenta (por definir) y otro centro.
const gente=[persona(3,{cuenta:'1234567890',clabe:'012180012345678901',banco:'BBVA'}),persona(1,{clabe:'014180012345678902',banco:'SANTANDER'},{salario_base:333.33}),
 persona(2,{cuenta:'5555555555',banco:'BBVA',forma_pago:'CHEQUE'},{salario_base:410.17}),persona(4,{cuenta:'CREAR'}),persona(5,{cuenta:'7777777777',banco:'BBVA',obra_id:'b'},{fiscal_anual:{exento_usado:3000,pendientes:[]}})];
const p={ejercicio:2026,centro:'',metodo_isr:'ART174',componentes:'REGISTRADO'};
const arma=(pago,fs=gente,pp=p)=>P.armarProyeccion(fs,{p:pp,empresa:'PLATINUM',pago});
const real=wb=>XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer',cellFormula:true});
const filasDe=ws=>XLSX.utils.sheet_to_json(ws,{header:1,defval:''});

// 1) Un solo pago.
const uno=arma({partes:1,fecha1:'2026-12-04'});
eq(uno.filas.map(x=>[x.w.no_trab,x.pago]),[[5,'TRANSFERENCIA'],[1,'TRANSFERENCIA'],[2,'CHEQUE'],[3,'TRANSFERENCIA'],[4,'POR DEFINIR']],'orden por centro y número; forma de pago por cuenta');
let wb=P.libroProyeccion(uno);eq(wb.SheetNames,['PAGO 04-12-2026'],'una hoja con la fecha de pago');
let out=real(wb),ws=out.Sheets['PAGO 04-12-2026'],rows=filasDe(ws);
eq(rows[2],['NO.','NOMBRE COMPLETO','CENTRO','CUENTA','CLABE','BANCO','AGUINALDO\nCAUSADO','EXENTO','GRAVADO','RETENCIÓN\nISR','NETO A\nTRANSFERIR','FORMA DE PAGO'],'columnas: número, nombre, centro, cuenta, CLABE, banco, causado, exento, gravado, ISR, neto');
ok(rows[0][0]==='PROYECCIÓN DE AGUINALDO 2026 · NÓMINA EXTRAORDINARIA · PAGO 04/12/2026','título');
const secciones=rows.filter(r=>/^(AGUINALDO POR|SIN CUENTA)/.test(r[0])).map(r=>r[0]);
eq(secciones,['AGUINALDO POR TRANSFERENCIA · 3 trabajadores','AGUINALDO POR CHEQUE · 1 trabajadores','SIN CUENTA · POR DEFINIR · 1 trabajadores'],'secciones como la proyección de dispersión');
for(const g of gente){
 const r=rows.find(x=>x[0]===g.w.no_trab),x=g.fila.fiscal;
 eq(r.slice(6,11),[g.fila.bruto_a_pagar,x.exento,x.gravado,x.isr,x.neto],`#${g.w.no_trab}: importes = cálculo`);
 ok(Math.abs(r[7]+r[8]-r[6])<0.005&&Math.abs(r[6]-r[9]-r[10])<0.005,`#${g.w.no_trab}: causado = exento + gravado; neto = causado − ISR`);
}
{const r3=rows.find(x=>x[0]===3),r4=rows.find(x=>x[0]===4),r5=rows.find(x=>x[0]===5);
 eq(r3.slice(1,6),['PERSONA FICTICIA 3','CENTRO FICTICIO','1234567890','/012180012345678901','BBVA'],'datos bancarios como texto');
 eq([r4[3],r4[4],r4[11]],['—','—','POR DEFINIR'],'«CREAR» no es cuenta: por definir');
 eq(r5[2],'ADMON FICTICIA','varios centros en la misma proyección');
 ok(r5[7]===519.3&&r5[8]>0,'exención restante del año (30 UMA − 3,000 consumidos)');}
{const i=rows.findIndex(x=>x[0]===1)+1,st=P.libroProyeccion(uno).Sheets['PAGO 04-12-2026']['A'+i].s;eq(st.fill.fgColor.rgb,'FFFF00','transferencia a otro banco en amarillo');
 const j=rows.findIndex(x=>x[0]===3)+1;ok(P.libroProyeccion(uno).Sheets['PAGO 04-12-2026']['A'+j].s.fill?.fgColor?.rgb!=='FFFF00','BBVA sin resaltar');}
{const i=rows.findIndex(x=>String(x[0]).startsWith('TOTAL ·'))+1,t=rows[i-1];
 eq(t.slice(6,11),['bruto','exento','gravado','isr','neto'].map(c=>r2(gente.reduce((s,g)=>s+(c==='bruto'?g.fila.bruto_a_pagar:g.fila.fiscal[c]),0))),'total general');
 ok(/^SUM\(/.test(ws['K'+i].f)&&ws['K'+i].f.includes(','),'total con fórmula sobre los renglones de cada sección');
 const r=rows.findIndex(x=>x[0]===3)+1;eq([ws['G'+r].f,ws['K'+r].f],[`H${r}+I${r}`,`G${r}-J${r}`],'fórmulas por renglón');
 eq([ws['D'+r].t,ws['E'+r].t],['s','s'],'cuenta y CLABE como texto');}
ok(rows.at(-1)[0].includes('Sin descuentos por incidencias ni créditos')&&!rows[2].some(c=>/INCIDENCIA|CRÉDITO/.test(c)),'sin incidencias ni créditos');

// 2) Dos partes iguales.
const dos=arma({partes:2,fecha1:'2026-12-04',fecha2:'2026-12-11'});
wb=P.libroProyeccion(dos);eq(wb.SheetNames,['CONCENTRADO','PARTE 1 04-12-2026','PARTE 2 11-12-2026'],'concentrado y una hoja por parte');
eq(wb.__empresaPorHoja,{CONCENTRADO:'PLATINUM','PARTE 1 04-12-2026':'PLATINUM','PARTE 2 11-12-2026':'PLATINUM'},'marca de la razón social por hoja');
out=real(wb);const h1=filasDe(out.Sheets['PARTE 1 04-12-2026']),h2=filasDe(out.Sheets['PARTE 2 11-12-2026']),con=filasDe(out.Sheets.CONCENTRADO);
ok(h1[0][0].endsWith('PARTE 1 DE 2 · PAGO 04/12/2026')&&h2[0][0].endsWith('PARTE 2 DE 2 · PAGO 11/12/2026'),'títulos de cada parte');
for(const g of gente){
 const a=h1.find(x=>x[0]===g.w.no_trab),b=h2.find(x=>x[0]===g.w.no_trab),x=g.fila.fiscal,tot=[g.fila.bruto_a_pagar,x.exento,x.gravado,x.isr,x.neto];
 eq([6,7,8,9,10].map(c=>r2(a[c]+b[c])),tot,`#${g.w.no_trab}: parte 1 + parte 2 = total`);
 ok([7,8,9].every(c=>[0,1].includes(Math.round((a[c]-b[c])*100)))&&[6,10].every(c=>Math.abs(Math.round((a[c]-b[c])*100))<=2),`#${g.w.no_trab}: mitades iguales (centavo impar de exento, gravado e ISR en la 1.ª)`);
 ok([a,b].every(v=>Math.abs(v[7]+v[8]-v[6])<0.005&&Math.abs(v[6]-v[9]-v[10])<0.005),`#${g.w.no_trab}: cada parte cuadra`);
 const c=con.find(v=>v[0]===g.w.no_trab);eq([c[8],c[9],c[10]],[x.neto,a[10],b[10]],`#${g.w.no_trab}: concentrado`);
}
eq(con[2].slice(4),['AGUINALDO CAUSADO','EXENTO','GRAVADO','RETENCIÓN ISR','NETO A TRANSFERIR','PARTE 1 · 04/12/2026\nA TRANSFERIR','PARTE 2 · 11/12/2026\nA TRANSFERIR'],'columnas del concentrado');
{const tc=con.find(v=>v[0]==='TOTAL'),t1=h1.find(v=>String(v[0]).startsWith('TOTAL ·')),t2=h2.find(v=>String(v[0]).startsWith('TOTAL ·'));
 eq([tc[9],tc[10]],[t1[10],t2[10]],'totales del concentrado = total de cada parte');eq(r2(t1[10]+t2[10]),tc[8],'las dos partes suman el neto total');}
{const [a,b]=P.partesDe({bruto:0.03,exento:0.01,gravado:0.02,isr:0.01,neto:0.02,dif:0,transferir:0.02},2);
 eq([a.exento,b.exento,a.gravado,b.gravado,a.isr,b.isr,a.neto,b.neto],[0.01,0,0.01,0.01,0.01,0,0.01,0.01],'centavos: nunca negativos y suman exacto');}

// 3) «Registrado y diferencial» (VIP, 15/12/2026): causado con la base mayor (sueldo real 4,000 ÷ 7 > SD 500), depositado
//    completo por IMSS; bruto NOI elevado; causado IMSS y diferencial (real − IMSS) informativos en su propia columna.
const amb=[persona(9,{cuenta:'1234567890',banco:'BBVA'},{},'AMBOS',{...fuente,sueldo_real:4000})];
const pd=arma({partes:2,fecha1:'2026-12-04',fecha2:'2026-12-11'},amb,{...p,componentes:'AMBOS'});
{const libro=real(P.libroProyeccion(pd)),h=filasDe(libro.Sheets['PARTE 1 04-12-2026']),r=h.find(x=>x[0]===9),k=h.indexOf(r)+1,g=amb[0].fila.integro,t=pd.filas[0].total;
 eq(h[2].slice(6,13),['BRUTO NOI\n(ELEVADO)','EXENTO','GRAVADO','ISR A CARGO\nDE LA EMPRESA','AGUINALDO\nCAUSADO IMSS','DIFERENCIAL\n(REAL − IMSS)','A DISPERSAR\nPOR IMSS'],'columnas del íntegro');
 eq([pd.integro,pd.diferencial,t.transferir,t.neto,t.dif,t.imss,t.dif_real],[true,false,8571.43,8571.43,0,7500,1071.43],'a dispersar por IMSS = causado real; diferencial informativo (no se suma otra vez)');
 eq([r2(t.bruto-t.isr),g.bruto_noi,g.isr_empresa],[8571.43,t.bruto,t.isr],'bruto NOI elevado − ISR = causado exacto');
 eq([r[11],r2(r[10]+r[11]),r[12]],[P.mitades(1071.43)[0],r[12],pd.filas[0].partes[0].transferir],'cada parte: mitad del diferencial; IMSS + diferencial = a dispersar');
 eq([libro.Sheets['PARTE 1 04-12-2026']['L'+k].f,libro.Sheets['PARTE 1 04-12-2026']['M'+k].f],['M'+k+'-K'+k,'G'+k+'-J'+k],'fórmulas: diferencial = a dispersar − IMSS; a dispersar = bruto − ISR');
 ok(h.some(x=>String(x[0]).includes('se dispersa completo por IMSS')),'nota del depósito íntegro en la proyección');
 const c=filasDe(libro.Sheets.CONCENTRADO);eq(c[2].slice(4,11),['BRUTO NOI (ELEVADO)','EXENTO','GRAVADO','ISR A CARGO DE LA EMPRESA','AGUINALDO CAUSADO IMSS','DIFERENCIAL (REAL − IMSS)','A DISPERSAR POR IMSS'],'concentrado del íntegro');}
{const bloq=persona(10,{cuenta:'1234567890'},{},'AMBOS',fuente);ok(bloq.fila.estado==='BLOQUEADA'&&bloq.fila.observaciones.some(o=>o.codigo==='SUELDO_REAL_NO_DETERMINADO'),'sin sueldo real del control interno no se proyecta');
 assert.throws(()=>arma({partes:1,fecha1:'2026-12-04'},[{...amb[0],fila:{...amb[0].fila,integro:{...amb[0].fila.integro,diferencial:1000}}}],{...p,componentes:'AMBOS'}),/no cuadra/);n++;
 assert.throws(()=>arma({partes:1,fecha1:'2026-12-04'},[persona(11,{cuenta:'1'})],{...p,componentes:'AMBOS'}),/Registrado y diferencial/);n++;}
eq(arma({partes:1,fecha1:'2026-12-04'},[persona(8,{cuenta:'1234567890'},{},'DIFERENCIAL')],{...p,componentes:'DIFERENCIAL'}).filas[0].total.bruto,0,'sólo diferencial: el registrado no se paga');

// 4) Validaciones.
assert.throws(()=>arma({partes:1,fecha1:''}),/Captura la fecha de pago/);n++;
assert.throws(()=>arma({partes:2,fecha1:'2026-12-11',fecha2:'2026-12-11'}),/después de la primera/);n++;
assert.throws(()=>arma({partes:2,fecha1:'2026-12-04',fecha2:''}),/segunda parte/);n++;
assert.throws(()=>arma({partes:2,fecha1:'2026-12-31',fecha2:'2027-01-08'}),/otro ejercicio fiscal/);n++;
{const malo=persona(6,{cuenta:'1234567890'});malo.fila={...malo.fila,fiscal:{...malo.fila.fiscal,isr:malo.fila.fiscal.isr+5}};
 assert.throws(()=>arma({partes:1,fecha1:'2026-12-04'},[malo]),/no cuadra/);n++;}
eq([P.viernesDesde('2026-12-03'),P.viernesDesde('2026-12-04'),P.viernesDesde('2026-12-05'),P.viernesDesde('2026-12-31')],['2026-12-04','2026-12-04','2026-12-11','2027-01-01'],'viernes de la semana');
eq(J(gente.map(g=>g.fila.bruto_a_pagar)),J(gente.map(g=>A.calcularComponentes({...entrada,...(g.w.no_trab===1?{salario_base:333.33}:g.w.no_trab===2?{salario_base:410.17}:g.w.no_trab===5?{fiscal_anual:{exento_usado:3000,pendientes:[]}}:{})},fuente,'REGISTRADO',[]).bruto_a_pagar)),'generar la proyección no modifica el cálculo');
console.log(`PASS proyección de aguinaldo: ${n} comprobaciones; Excel real, un pago y dos partes iguales, transferencia/cheque/por definir, otro banco, varios centros, diferencial íntegro, fórmulas y validaciones de fechas.`);
