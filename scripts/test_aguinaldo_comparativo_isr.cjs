// Comparativo de ISR del aguinaldo «Registrado y diferencial» (15/12/2026): por persona, el ISR del causado sin elevar
// (cálculo normal: se retiene y la persona recibe causado − ISR) contra el ISR del bruto NOI elevado (recibe el causado
// completo; la empresa absorbe el ISR). Hoja «COMPARATIVO ISR» de la proyección y resumen en pantalla.
// Tarifa mensual real 2026 (art. 174 RLISR); datos ficticios; sin red ni escrituras.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style');
const A=require('../frontend/modulos/72-aguinaldo-nucleo.js'),r2=A.util.r2;let n=0;
const J=x=>x===undefined?x:JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const pick=(p,names)=>{const s=fs.readFileSync(p,'utf8');let out='';for(const nd of acorn.parse(s,{ecmaVersion:'latest'}).body)if(nd.type==='FunctionDeclaration'&&names.includes(nd.id.name))out+=s.slice(nd.start,nd.end)+'\n';return out;};
const ISR_M=JSON.parse(fs.readFileSync('frontend/modulos/27-fiscal-costos.js','utf8').match(/const ISR_M=(\[\[.*?\]\]);/)[1]);
const box={window:null,XLSX,console,Date,Math,Number,String,Array,Object,Set,Map,JSON,redondearCentavos:r2,ISR_M,FISC:()=>({tarifa:ISR_M}),
 fullName:w=>w.nombres,periodoPago:w=>w.periodo_pago,OBRAS:[{id:'o',nombre:'CENTRO FICTICIO'},{id:'b',nombre:'ADMON FICTICIA'}],razonSocialEmpresa:()=>'EMPRESA FICTICIA',
 fmtD:v=>{const[y,m,d]=String(v).split('-');return d+'/'+m+'/'+y;},today:()=>'2026-12-03',money:v=>Number(v).toFixed(2),esc:v=>String(v??''),MOTOR_NOMINA_VERSION:'motor-ficticio'};
box.window=box;box.PLATINUM_AGUINALDO=A;vm.createContext(box);
const ex=fs.readFileSync('frontend/modulos/07-exportacion-corporativa.js','utf8');vm.runInContext(ex.slice(0,ex.indexOf('function dlPlain')),box);
vm.runInContext(pick('frontend/modulos/10-proyeccion-nomina.js',['proyTransferenciaOtroBanco']),box);
vm.runInContext(fs.readFileSync('frontend/modulos/74-aguinaldo-corrida.js','utf8'),box);
const P=box.PLATINUM_AGUINALDO_UI._pruebas,tope=A.exencion(1,'2026-12-11',0).tope;
const isr174=(gravado,sd)=>r2(A.isrArt174({gravado,ingreso_mensual_ordinario:r2(sd*30.4)},ISR_M).isr);
// Persona quincenal ficticia: año completo, 15 días pactados, sueldo real de la quincena (control interno) ÷ 15.
function persona(no,{sd=333,quincena=7500,usado=0,fuente,obra='o'}={}){
 const fu=fuente||{estado:'DETERMINADO',fuente:'SUELDO_INTERNO',monto:Math.max(0,r2(quincena-sd*15)),divisor:15,periodicidad:'QUINCENAL',sueldo_real:quincena};
 const anual={exento_usado:usado,pendientes:[],referencias:usado?[{tipo:'CFDI',id:'PAGO-ANTERIOR',exento:usado}]:[]};
 const fila=A.calcularComponentes({ejercicio:2026,salario_base:sd,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-03',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},
  fiscal_anual:anual,fecha_pago:'2026-12-11',metodo_isr:'ART174',ingreso_mensual_ordinario:r2(sd*30.4),tarifa_mensual:ISR_M},fu,'AMBOS',[]);
 return {w:{id:'w'+no,no_trab:no,nombres:'PERSONA FICTICIA '+no,obra_id:obra,estatus:'ACTIVO',periodo_pago:'QUINCENAL',sd,cuenta:'12345678'+no,banco:'BBVA'},fila,x:{fiscal_anual:anual,fuente_diferencial:fu},dest:{fecha_pago:'2026-12-11'},puede_aplicar:fila.estado==='LISTA'};
}
const p=(modo='AMBOS')=>({ejercicio:2026,centro:'',metodo_isr:'ART174',componentes:modo});
const armar=(fs,{interna=false,partes=1,modo='AMBOS'}={})=>P.armarProyeccion(fs,{p:p(modo),empresa:'PLATINUM',interna,pago:{partes,fecha1:'2026-12-04',fecha2:'2026-12-11'}});
const real=wb=>XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer',cellFormula:true,cellStyles:true});
const filas=ws=>XLSX.utils.sheet_to_json(ws,{header:1,defval:''});

// 1) Núcleo: el cálculo íntegro guarda el ISR del mismo causado sin elevar (misma exención y método).
const a=persona(1);
{const g=a.fila.integro,s=g.sin_elevar;
 eq([a.fila.estado,g.origen,g.causado,g.causado_imss],['LISTA','SUELDO_REAL',7500,4995],'sueldo real 7,500 ÷ 15 = 500 diarios sobre SD 333');
 eq([s.bruto,s.exento,s.gravado,s.isr,s.neto],[7500,tope,r2(7500-tope),isr174(r2(7500-tope),333),r2(7500-s.isr)],'sin elevar: ISR art. 174 del causado tal cual');
 eq([s.isr,g.bruto_noi,g.isr_empresa,r2(g.isr_empresa-s.isr)],[433.1,7985.97,485.97,52.87],'tarifa 2026: 433.10 sin elevar contra 485.97 elevado (52.87 más)');
 eq(g.isr_empresa,isr174(r2(g.bruto_noi-tope),333),'el ISR elevado es el art. 174 del bruto NOI');}

// 2) Proyección fiscal (la que va a conciliación): comparativo por persona = columnas de la proyección.
const b=persona(2,{sd:480,quincena:6600}),c=persona(3,{sd:150,quincena:1500,obra:'b'}),d=persona(4,{sd:400,quincena:9000,usado:1000});
ok([b,c,d].every(x=>x.puede_aplicar),'cuatro personas listas');
eq([b.fila.integro.origen,b.fila.integro.causado],['REGISTRADO',7200],'sueldo real menor al SD: base SD (480 × 15)');
const pr=armar([a,b,c,d]);
for(const x of pr.filas){const k=x.comparativo_isr,t=x.total,g=x.f.fila.integro;
 eq([k.causado,k.bruto,k.isr,k.gravado,k.exento_elevado],[t.transferir,t.bruto,t.isr,t.gravado,t.exento],`#${x.w.no_trab}: el lado elevado es el de la proyección`);
 eq([k.isr_sin,k.gravado_sin,k.neto_sin,k.diferencia],[g.sin_elevar.isr,g.sin_elevar.gravado,g.sin_elevar.neto,r2(t.isr-g.sin_elevar.isr)],`#${x.w.no_trab}: el lado sin elevar es el del núcleo`);
 ok(k.exento===k.exento_elevado&&k.isr>=k.isr_sin&&r2(k.exento+k.gravado_sin)===k.causado&&r2(k.causado-k.isr_sin)===k.neto_sin,`#${x.w.no_trab}: misma exención; el ISR no baja al elevar; cada lado cuadra`);}
{const k=pr.filas.find(x=>x.w.no_trab===3).comparativo_isr;eq([k.causado<=tope,k.isr_sin,k.isr,k.diferencia,k.bruto],[true,0,0,0,k.causado],'causado dentro de las 30 UMA: sin ISR en ambos (no se eleva)');}
{const k=pr.filas.find(x=>x.w.no_trab===4).comparativo_isr;eq([k.exento,k.gravado_sin,k.isr_sin],[r2(tope-1000),r2(9000*15/15-tope+1000),isr174(r2(9000-tope+1000),400)],'fiscal: exención anual menos lo ya usado en ambos lados');}

// 3) Excel real: hoja COMPARATIVO ISR después de las hojas de pago; fórmulas, totales y porcentaje.
{const libro=real(P.libroProyeccion(pr)),ws=libro.Sheets['COMPARATIVO ISR'],h=filas(ws);
 eq(libro.SheetNames,['PAGO 04-12-2026','COMPARATIVO ISR'],'la proyección del íntegro agrega el comparativo');
 eq(h[2],['NO.','NOMBRE COMPLETO','CENTRO','AGUINALDO CAUSADO\n(A DISPERSAR)','EXENTO','GRAVADO\nSIN ELEVAR','ISR SIN ELEVAR\n(CÁLCULO NORMAL)','NETO CON RETENCIÓN\n(CAUSADO − ISR)','BRUTO NOI\n(ELEVADO)','GRAVADO\nELEVADO','ISR ELEVADO\n(ACTUAL · EMPRESA)','DIFERENCIA DE ISR\n(ELEVADO − SIN ELEVAR)','INCREMENTO\nDEL ISR'],'columnas del comparativo');
 ok(h[0][0].startsWith('COMPARATIVO DE ISR · AGUINALDO 2026')&&h[1][0].includes('art. 174 RLISR')&&h[1][0].includes('exención fiscal anual'),'título y criterio');
 const v=h.find(r=>r[0]===1);eq(v.slice(3),[7500,tope,r2(7500-tope),433.1,7066.9,7985.97,r2(7985.97-tope),485.97,52.87,Math.round(52.87/433.1*1e6)/1e6],'renglón de la persona 1');
 const u=3+pr.filas.length,tot=h[u];
 eq(tot[0],'TOTAL · 4 TRABAJADORES','renglón de totales');
 eq([tot[6],tot[10],tot[11]],[r2(pr.filas.reduce((s,x)=>s+x.comparativo_isr.isr_sin,0)),r2(pr.filas.reduce((s,x)=>s+x.total.isr,0)),r2(pr.filas.reduce((s,x)=>s+x.comparativo_isr.diferencia,0))],'totales de ISR sin elevar, elevado y diferencia');
 eq(r2(tot[10]-tot[6]),tot[11],'diferencia total = ISR elevado − ISR sin elevar');
 const k=4;eq([ws['H'+k].f,ws['L'+k].f,ws['M'+k].f],['D4-G4','K4-G4','IF(G4>0,L4/G4,0)'],'fórmulas por persona');
 eq([ws['D'+(u+1)].f,ws['L'+(u+1)].f,ws['M'+(u+1)].f],[`SUM(D4:D${u})`,`SUM(L4:L${u})`,`IF(G${u+1}>0,L${u+1}/G${u+1},0)`],'fórmulas de totales');
 const crudo=P.libroProyeccion(pr).Sheets['COMPARATIVO ISR'];eq([crudo['M4'].s.numFmt,crudo['L4'].s.numFmt],['0.00%','$#,##0.00'],'formatos de porcentaje y moneda');
 eq(crudo['!autofilter'].ref,'A3:M'+u,'autofiltro');
 ok(String(h[u+1][0]).startsWith('ISR sin elevar: el cálculo normal')&&!h[u+1][0].includes('dos partes'),'nota explicativa (un pago)');}

// 4) Dos partes: el ISR total no cambia; las mitades de la proyección suman el ISR elevado del comparativo.
{const dos=armar([a,b],{partes:2}),libro=real(P.libroProyeccion(dos));
 eq(libro.SheetNames,['CONCENTRADO','PARTE 1 04-12-2026','PARTE 2 11-12-2026','COMPARATIVO ISR'],'dos partes: concentrado, partes y comparativo');
 for(const x of dos.filas)eq(r2(x.partes[0].isr+x.partes[1].isr),x.comparativo_isr.isr,`#${x.w.no_trab}: parte 1 + parte 2 = ISR elevado`);
 ok(filas(libro.Sheets['COMPARATIVO ISR']).some(r=>String(r[0]).includes('En dos partes el ISR total no cambia')),'nota de dos partes');}

// 5) Proyección interna (30 UMA completas): el comparativo usa el mismo criterio interno en ambos lados.
{const agotado=persona(5,{sd:333,quincena:7500,usado:tope}),fiscal=armar([agotado]).filas[0].comparativo_isr,int=armar([agotado],{interna:true}),x=int.filas[0],k=x.comparativo_isr;
 eq([fiscal.exento,fiscal.isr_sin,fiscal.isr],[0,isr174(7500,333),agotado.fila.integro.isr_empresa],'fiscal con la exención agotada');
 eq([k.exento,k.isr_sin,k.isr,k.bruto,k.causado],[tope,433.1,x.total.isr,x.total.bruto,7500],'interno: 30 UMA completas en ambos lados');
 eq([k.isr,k.diferencia],[485.97,52.87],'interno: mismo resultado que sin exención usada');
 const libro=real(P.libroProyeccion(int)),h=filas(libro.Sheets['COMPARATIVO ISR']);
 eq(libro.SheetNames,['PAGO 04-12-2026','COMPARATIVO ISR','REFERENCIA FISCAL'],'interna: comparativo antes de la referencia fiscal');
 ok(/INTERNA/.test(h[0][0])&&h[2][4]==='BASE INTERNA\n30 UMA'&&h[1][0].includes('30 UMA completas por persona'),'rótulo interno');}

// 6) Sólo en «Registrado y diferencial»; sin el ISR sin elevar vigente no se proyecta.
{const reg=A.calcularComponentes({ejercicio:2026,salario_base:333,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-03',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{},fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-11',metodo_isr:'ART174',ingreso_mensual_ordinario:r2(333*30.4),tarifa_mensual:ISR_M},null,'REGISTRADO',[]);
 const pr2=armar([{...a,fila:reg}],{modo:'REGISTRADO'});
 ok(!pr2.integro&&!('comparativo_isr' in pr2.filas[0])&&!P.libroProyeccion(pr2).SheetNames.includes('COMPARATIVO ISR'),'sólo registrado: sin comparativo');}
assert.throws(()=>armar([{...a,fila:{...a.fila,integro:{...a.fila.integro,sin_elevar:null}}}]),/ISR del causado sin elevar/);n++;
assert.throws(()=>armar([{...a,fila:{...a.fila,integro:{...a.fila.integro,sin_elevar:{...a.fila.integro.sin_elevar,bruto:7000}}}}]),/ISR del causado sin elevar/);n++;
assert.throws(()=>armar([{...a,fila:{...a.fila,integro:{...a.fila.integro,sin_elevar:{...a.fila.integro.sin_elevar,isr:-1}}}}]),/ISR del causado sin elevar/);n++;

// 7) La proyección no modifica el cálculo.
{const antes=J(a.fila);armar([a],{partes:2});armar([a],{interna:true});eq(J(a.fila),antes,'el cálculo de la persona no cambia');}
console.log(`PASS comparativo de ISR del aguinaldo íntegro: ${n} comprobaciones; tarifa 2026 art. 174, sin elevar vs elevado, exención fiscal e interna, dos partes, Excel real con fórmulas y totales.`);
