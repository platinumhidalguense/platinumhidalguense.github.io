// R-13 (simulación semanal 09/12/2026): #4 con incapacidad toda la semana (neto 0.00) salía en «NÓMINA POR TRANSFERENCIA»
// de la proyección para dispersión como TRANSFERENCIA $0.00. Un neto en cero no es un pago: el servidor ya trata la
// obligación de importe 0 como SIN_OBLIGACION (control_saldos_pago) y SIN_IMPORTE (conciliación semanal), y el importador
// bancario rechaza importes no positivos. Ahora queda en «SIN PAGO · NETO EN CERO», fuera de transferencias y cheques; el
// modelo, la fotografía y los importes no cambian. Módulos 10 y 73 en una VM con datos ficticios (sin navegador ni Supabase).
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const pad=x=>Math.round((x+Number.EPSILON)*100)/100;
const box={console,Date,Number,Math,Error,Set,Map,JSON,Object,Array,String,
 OBRAS:[{id:'obra',nombre:'CENTRO FICTICIO'}],redondearCentavos:pad,fullName:w=>'PERSONA FICTICIA '+w.no_trab,
 XLSX:{utils:{encode_col:i=>String.fromCharCode(65+i)}},
 ST:Object.fromEntries(['title','sub','head','cell','cellC','money','fin','finMoney','total','totalMoney','sect'].map(k=>[k,{}])),
 buildSheet:(rows,styles,widths,merges,hs)=>{const ws={_rows:rows,_styles:styles};rows.forEach((row,r)=>row.forEach((v,c)=>ws[String.fromCharCode(65+c)+(r+1)]={t:typeof v==='number'?'n':'s',v,s:Array.isArray(styles[r])?styles[r][c]:styles[r]}));return ws;}};
vm.createContext(box);
for(const f of ['10-proyeccion-nomina.js','73-aguinaldo-integracion.js'])vm.runInContext(fs.readFileSync('frontend/modulos/'+f,'utf8'),box,{filename:f});
const w=(no,o={})=>({id:'w'+no,obra_id:'obra',no_trab:no,contratista:'CONTRATISTA FICTICIO',cuenta:'29990001'+String(no).padStart(2,'0'),clabe:'0121800299900010'+String(no).padStart(2,'0'),banco:'BBVA',...o});
const fila=(no,neto,o={})=>({w:w(no,o.w),fin:false,sueldo:2400.26,incidencias:0,creditos:0,otras:0,prevision:0,costo:neto,neto,items:[],pago:'TRANSFERENCIA',sinCuenta:false,...o,w:w(no,o.w)});
// S36 sintética: #2 transferencia, #4 incapacidad (neto 0, cuenta válida), #9 sin cuenta, #8 finiquito por cheque y una
// persona sin cuenta con neto 0 (tampoco es «por definir»).
const filas=[fila(2,2400.26),fila(4,0,{incidencias:2400.26,costo:0}),fila(9,2300.69,{pago:'POR DEFINIR',sinCuenta:true,w:{cuenta:'CREAR',clabe:''}}),
 fila(8,8023.19,{fin:true,pago:'CHEQUE',sueldo:8023.19}),fila(11,0,{pago:'POR DEFINIR',sinCuenta:true,incidencias:2400.26,costo:0,w:{cuenta:'CREAR',clabe:''}})];
const modelo={filas,items:[],sem:'S36',neto:pad(filas.reduce((s,x)=>s+x.neto,0)),costo:pad(filas.reduce((s,x)=>s+x.costo,0))};
const ws=box.buildProyDispersionWS({titulo:'PROYECCIÓN S36',sub:'PLATINUM · CENTRO FICTICIO',pie:'30 nov a 6 dic 2026',colB:'CONTRATISTA',modelo});
const R=ws._rows,sec=nombre=>R.findIndex(r=>String(r[0]).startsWith(nombre+' · ')),de=no=>R.find(r=>r[0]===no);
const forma=R[2].indexOf('FORMA DE PAGO'),neto=R[2].indexOf('NETO A PAGAR');
const enSeccion=(no,nombre)=>{const i=sec(nombre);if(i<0)return false;for(let k=i+1;k<R.length&&!String(R[k][0]).startsWith('SUBTOTAL');k++)if(R[k][0]===no)return true;return false;};
ok(/NÓMINA POR TRANSFERENCIA · 1 trabajadores/.test(R[sec('NÓMINA POR TRANSFERENCIA')][0])&&enSeccion(2,'NÓMINA POR TRANSFERENCIA')&&!enSeccion(4,'NÓMINA POR TRANSFERENCIA'),'transferencias: sólo #2; #4 (neto 0) fuera');
ok(R.find(r=>r[0]==='SUBTOTAL NÓMINA POR TRANSFERENCIA')[neto]===2400.26,'subtotal de transferencias = 2,400.26 (sin la línea de $0.00)');
ok(enSeccion(4,'SIN PAGO · NETO EN CERO')&&enSeccion(11,'SIN PAGO · NETO EN CERO')&&/SIN PAGO · NETO EN CERO · 2 trabajadores/.test(R[sec('SIN PAGO · NETO EN CERO')][0]),'#4 y la persona sin cuenta con neto 0 van a «SIN PAGO · NETO EN CERO»');
ok(de(4)[forma]==='SIN PAGO'&&de(4)[neto]===0&&de(11)[forma]==='SIN PAGO','su forma de pago es SIN PAGO y su neto 0.00');
ok(enSeccion(9,'NÓMINA SIN CUENTA · POR DEFINIR')&&!enSeccion(11,'NÓMINA SIN CUENTA · POR DEFINIR')&&/· 1 trabajadores/.test(R[sec('NÓMINA SIN CUENTA · POR DEFINIR')][0]),'«por definir» conserva a #9 y no incluye netos en cero');
ok(enSeccion(8,'FINIQUITOS POR CHEQUE')&&de(8)[forma]==='CHEQUE','el finiquito por cheque no cambia');
ok(R.find(r=>String(r[0]).startsWith('TOTAL · '))[0]==='TOTAL · 5 TRABAJADORES'&&R.find(r=>String(r[0]).startsWith('TOTAL · '))[neto]===modelo.neto,'todas las personas siguen en la proyección y el total no cambia');
ok(filas.every(x=>x.pago!=='SIN PAGO')&&filas[1].pago==='TRANSFERENCIA','el modelo (y la fotografía que se sella con él) no cambia: el método sólo se presenta como SIN PAGO');
// Otro banco (amarillo) nunca marca una fila sin pago.
const ws2=box.buildProyDispersionWS({titulo:'T',sub:'S',pie:'P',colB:'CONTRATISTA',modelo:{...modelo,filas:[fila(2,2400.26),fila(4,0,{w:{clabe:'002180029990001040',banco:'BANAMEX'}})]}});
const r4=ws2._rows.findIndex(r=>r[0]===4),st=ws2._styles[r4];
ok(Array.isArray(st)&&st.every(s=>s.fill?.fgColor?.rgb!=='FFFF00')&&ws2._rows[r4][8]==='SIN PAGO','neto 0 con cuenta de otro banco: sin resaltado de transferencia interbancaria');
console.log(`PASS test_proyeccion_dispersion_sin_pago: ${n} comprobaciones (neto 0 fuera de transferencias/cheques; totales y modelo intactos).`);
