// Alta o reingreso a media semana (simulación semanal S36, R-6): la proyección y la fotografía pagan sólo los días
// naturales de vigencia del periodo con el mismo motor semanal (tarifa y subsidio del periodo de pago). Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
const code=[];for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json')).modules){const s=fs.readFileSync(p,'utf8');for(const n of acorn.parse(s,{ecmaVersion:'latest'}).body)if(n.type==='FunctionDeclaration'||n.type==='VariableDeclaration'&&n.declarations.some(d=>['PERIODOS','ISR_M','F_SEM','SEMANA1','normSem'].includes(d.id.name)))code.push(s.slice(n.start,n.end));}
const fiscal={anio:2026,sm:315.04,uma:117.31,umi:100.81,subsidio_pct:15.02,subsidio_tope_mensual:11492.66};
const box={CFGEMP:{fiscal,motores_nomina:{}},window:{},DESC:[],DIFS:[]};vm.createContext(box);vm.runInContext(code.join('\n'),box);
box.semRange=()=>['2026-11-30','2026-12-06'];
let n=0;const plano=x=>x===undefined?x:JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);n++;};
const base={obra_id:'CENTRO-FICTICIO',periodo_pago:'SEMANAL',sd:362,sdi:379.8521,sal_semanal:2400.26,forma_pago:'TRANSFERENCIA',cuenta:'2999000101'};
const N=box.nominaSemanal(base,{faltas:0});eq(N.neto,2400.26,'semana completa del motor = sueldo de la ficha');
// 1. Alta el miércoles 02/12: 5 días naturales (02–06/12), tarifa y subsidio semanales, IMSS sólo 5 días.
let r=box.proySueldoPeriodo({...base,fecha_alta:'2026-12-02'},'S36');
eq([r.sueldo,r.vigencia.dias,r.vigencia.desde,r.vigencia.hasta],[1764.33,5,'2026-12-02','2026-12-06'],'alta del miércoles: 1,764.33 por 5 días');
const V=box.nominaSemanal(base,{faltas:0,incapacidadIMSS:2});eq([V.bruto,V.isr,V.imssObr,V.diasCot],[1810,0,45.67,5],'bruto 5×362, ISR cubierto por el subsidio semanal, IMSS de 5 días');
// 2. Alta el lunes (primer día del periodo) o antes: semana completa, sin marca de vigencia.
for(const f of ['2026-11-30','2026-04-06']){r=box.proySueldoPeriodo({...base,fecha_alta:f},'S36');eq([r.sueldo,r.vigencia],[2400.26,undefined],'alta '+f+': semana completa');}
// 3. Alta el domingo: un día.
r=box.proySueldoPeriodo({...base,fecha_alta:'2026-12-06'},'S36');eq(r.vigencia.dias,1,'alta en domingo: 1 día');assert(r.sueldo>0&&r.sueldo<400);n++;
// 4. Reingreso a media semana manda sobre una alta antigua.
r=box.proySueldoPeriodo({...base,fecha_alta:'2025-01-06',fecha_reingreso:'2026-12-02'},'S36');eq([r.sueldo,r.vigencia.dias],[1764.33,5],'reingreso del miércoles: mismo criterio');
r=box.proySueldoPeriodo({...base,fecha_alta:'2025-01-06',fecha_reingreso:'2026-11-30'},'S36');eq(r.sueldo,2400.26,'reingreso el lunes: completa');
// 5. Sueldo semanal capturado a mano: se conserva el ajuste (sal_semanal − diferencia del motor).
r=box.proySueldoPeriodo({...base,sal_semanal:2500,fecha_alta:'2026-12-02'},'S36');eq(r.sueldo,1864.07,'sueldo manual 2,500 − 635.93');
// 6. Quincenal: sin cambio en este módulo.
r=box.proySueldoPeriodo({...base,periodo_pago:'QUINCENAL',fecha_alta:'2026-12-02'},'S36');eq([r.sueldo,r.vigencia],[2400.26,undefined],'quincenal sin cambio');
// 7. En el modelo: la fila lleva el sueldo de vigencia y la marca; el neto descuenta lo demás igual que antes.
box.proyRetenciones=()=>[];box.difDe=()=>0;box.finTransDe=()=>false;
const m=box.proyModelo([{...base,id:'A',no_trab:10,fecha_alta:'2026-12-02'},{...base,id:'B',no_trab:2,fecha_alta:'2026-04-06'}],[],'S36');
eq(m.filas.map(f=>[f.w.id,f.sueldo,f.neto,f.vigencia?.dias??7]),[['A',1764.33,1764.33,5],['B',2400.26,2400.26,7]],'modelo: alta parcial y semana completa');
eq(m.neto,4164.59,'total del modelo');
console.log(`PASS alta/reingreso a media semana: ${n} comprobaciones (5 días = 1,764.33 con tarifa y subsidio del periodo semanal; lunes, alta antigua y quincena sin cambio; sueldo manual conservado).`);
