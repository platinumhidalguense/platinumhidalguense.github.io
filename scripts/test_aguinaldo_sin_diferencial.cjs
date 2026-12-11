// Aguinaldo «Registrado y diferencial» (11/12/2026): quien no tiene diferencial (sin control salarial interno ni
// diferenciales capturados) se calcula sólo con su registrado (desglose y total completos); quien lo tiene, registrado +
// diferencial. Antes quien no tenía quedaba bloqueado y el Excel sólo incluía a quienes tenían diferencial.
// Un diferencial capturado sin confirmar sigue pendiente (no se supone que no tiene).
// Código real de los módulos, datos ficticios; sin red ni escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style');
const A=require('../frontend/modulos/72-aguinaldo-nucleo.js');let n=0;
const J=x=>x===undefined?x:JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const pick=(p,names)=>{const s=fs.readFileSync(p,'utf8');let out='';for(const nd of acorn.parse(s,{ecmaVersion:'latest'}).body)if(nd.type==='FunctionDeclaration'&&names.includes(nd.id.name))out+=s.slice(nd.start,nd.end)+'\n';return out;};
const r2=A.util.r2,box={window:null,XLSX,console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,redondearCentavos:r2,
 fullName:w=>w.nombres,periodoPago:w=>w.periodo_pago,OBRAS:[{id:'o',nombre:'CENTRO FICTICIO'}],razonSocialEmpresa:()=>'EMPRESA FICTICIA',
 fmtD:v=>{const[y,m,d]=String(v).split('-');return d+'/'+m+'/'+y;},today:()=>'2026-12-11',money:v=>Number(v).toFixed(2),esc:v=>String(v??''),MOTOR_NOMINA_VERSION:'motor-ficticio'};
box.window=box;vm.createContext(box);
const ex=fs.readFileSync('frontend/modulos/07-exportacion-corporativa.js','utf8');vm.runInContext(ex.slice(0,ex.indexOf('function dlPlain')),box);
vm.runInContext(pick('frontend/modulos/10-proyeccion-nomina.js',['proyTransferenciaOtroBanco']),box);
vm.runInContext(fs.readFileSync('frontend/modulos/74-aguinaldo-corrida.js','utf8'),box);
const P=box.PLATINUM_AGUINALDO_UI._pruebas;

const entrada={ejercicio:2026,salario_base:500,dias_pactados:15,corte:'2026-12-31',hoy:'2026-11-26',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},
 fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-11',metodo_isr:'ART174',ingreso_mensual_ordinario:15200,tarifa_mensual:[[0.01,1e12,0,10]]};
const determinado={estado:'DETERMINADO',fuente:'SUELDO_INTERNO',monto:500,divisor:7,periodicidad:'SEMANAL'};
const sinDif={estado:'SIN_DIFERENCIAL',fuente:'SIN DIFERENCIAL REGISTRADO',motivo:'Sin diferencial registrado: se calcula sólo el aguinaldo registrado.'};

(async()=>{
 /* ---------- 1) Núcleo ---------- */
 const solo=A.calcularFila(entrada),f=A.calcularComponentes(entrada,sinDif,'AMBOS',[]);
 eq([f.estado,f.bruto_a_pagar,f.sin_diferencial],['LISTA',solo.bruto_a_pagar,true],'sin diferencial: lista con su registrado completo');
 eq([f.fiscal.exento,f.fiscal.gravado,f.fiscal.isr,f.fiscal.neto],[solo.fiscal.exento,solo.fiscal.gravado,solo.fiscal.isr,solo.fiscal.neto],'mismo cálculo y desglose que «Aguinaldo registrado»');
 eq(Object.keys(f.componentes),['REGISTRADO'],'sin componente diferencial (no entra en $0)');
 eq(f.observaciones.filter(o=>o.codigo==='SIN_DIFERENCIAL').map(o=>o.bloquea),[false],'aviso visible que no bloquea');
 const con=A.calcularComponentes(entrada,determinado,'AMBOS',[]);
 eq([con.estado,Object.keys(con.componentes),con.componentes.DIFERENCIAL.bruto_a_pagar,con.bruto_a_pagar],['LISTA',['REGISTRADO','DIFERENCIAL'],1071.43,r2(solo.bruto_a_pagar+1071.43)],'con diferencial: registrado + diferencial completos');
 eq(A.calcularComponentes(entrada,sinDif,'DIFERENCIAL',[]).estado,'SIN_SALDO','«sólo diferencial» sin diferencial: nada que pagar');
 const previa=[{id:'d1',componente:'DIFERENCIAL',estado:'APLICADO',bruto:500,exento:500,gravado:0,isr:0,neto:500,fecha_pago:'2026-12-11',metodo_isr:'ART174'}];
 eq(A.calcularComponentes(entrada,sinDif,'AMBOS',previa).estado,'BLOQUEADA','con diferencial ya aplicado y ahora sin fuente: requiere revisión');
 eq(A.calcularComponentes(entrada,{estado:'NO_DETERMINADO',motivo:'La fuente salarial cambió'},'AMBOS',[]).estado,'BLOQUEADA','diferencial capturado sin confirmar: sigue pendiente');
 eq(A.calcularComponentes(entrada,null,'AMBOS',[]).estado,'BLOQUEADA','sin respuesta del servidor: no se supone que no tiene');

 /* ---------- 2) Lectura del servidor: sólo «sin ninguna fuente» se vuelve $0 ---------- */
 const llamadas=[];
 box.sb={rpc(fn,{p_accion,p_datos}){llamadas.push(p_accion);
  if(p_accion==='CONTEXTO')return Promise.resolve({data:{contrato_version:'AG_CICLO_V1',personas:p_datos.trabajadores.map(id=>({trabajador_id:id,contrato_version:'AG_CICLO_V1'}))},error:null});
  return Promise.resolve({data:{personas:[
   {trabajador_id:'a',fuente:determinado,opciones:[{fuente:'SUELDO_INTERNO',monto:500}]},
   {trabajador_id:'b',fuente:{estado:'NO_DETERMINADO',motivo:'Diferencial no determinado: falta control salarial interno completo'},opciones:[]},
   {trabajador_id:'c',fuente:{estado:'NO_DETERMINADO',motivo:'Diferencial no determinado: falta control salarial interno completo'},opciones:[{fuente:'DIFERENCIAL_PERIODO',monto:300,semana:30}]},
   {trabajador_id:'d',fuente:{estado:'RESERVADO',motivo:'Control salarial reservado'},opciones:[]}]},error:null});}};
 const datos=await P.llamarCiclo(2026,{corte:'2026-12-31',fecha_destino:'2026-12-11',componentes:'AMBOS'},null)(['a','b','c','d','e']);
 const est=Object.fromEntries(datos.personas.map(x=>[x.trabajador_id,x.fuente_diferencial?.estado??null]));
 eq(est,{a:'DETERMINADO',b:'SIN_DIFERENCIAL',c:'NO_DETERMINADO',d:'RESERVADO',e:null},'sin ninguna fuente → $0; capturado sin confirmar, reservado o sin respuesta → pendiente');
 const b=datos.personas.find(x=>x.trabajador_id==='b').fuente_diferencial;
 eq([b.monto,/sólo el aguinaldo registrado/.test(b.motivo),b.motivo_servidor],[undefined,true,'Diferencial no determinado: falta control salarial interno completo'],'sin importe supuesto; conserva el motivo del servidor');
 eq(llamadas,['CONTEXTO','DIFERENCIALES'],'una consulta de contexto y una de fuentes');
 llamadas.length=0;await P.llamarCiclo(2026,{corte:'2026-12-31',fecha_destino:'2026-12-11',componentes:'REGISTRADO'},null)(['b']);
 eq(llamadas,['CONTEXTO'],'«sólo registrado» no consulta diferenciales');

 /* ---------- 3) Proyección y Excel con todo el contratista ---------- */
 const persona=(no,fuente,cambios={})=>{const fila=A.calcularComponentes({...entrada,...cambios},fuente,'AMBOS',[]);
  return {w:{id:'w'+no,no_trab:no,nombres:'PERSONA FICTICIA '+no,obra_id:'o',periodo_pago:'SEMANAL',cuenta:'12345678'+no,banco:'BBVA'},fila,x:{fuente_diferencial:fuente},dest:{fecha_pago:'2026-12-11'},puede_aplicar:fila.estado==='LISTA',estado_revision:'LISTA'};};
 const gente=[persona(1,determinado),persona(2,sinDif),persona(3,sinDif,{salario_base:410.17})];
 ok(gente.every(g=>g.puede_aplicar),'las tres personas quedan listas (con y sin diferencial)');
 const p={ejercicio:2026,centro:'',metodo_isr:'ART174',componentes:'AMBOS',corte:'2026-12-31',dias_pactados:15};
 const pr=P.armarProyeccion(gente,{p,empresa:'PLATINUM',pago:{partes:1,fecha1:'2026-12-11'}});
 eq(pr.filas.map(x=>[x.w.no_trab,x.sin_diferencial]),[[1,false],[2,true],[3,true]],'proyección: todos, marcando a quien no tiene diferencial');
 eq(pr.filas.find(x=>x.w.no_trab===2).total.transferir,solo.fiscal.neto,'sin diferencial: transfiere su neto registrado');
 eq(pr.filas.find(x=>x.w.no_trab===1).total.transferir,r2(con.componentes.REGISTRADO.fiscal.neto+1071.43),'con diferencial: neto registrado + diferencial');
 const hoja=P.libroProyeccion(pr).Sheets['PAGO 11-12-2026'],aoa=XLSX.utils.sheet_to_json(hoja,{header:1,defval:null}),enc=aoa[2],cDif=enc.indexOf('AGUINALDO\nDIFERENCIAL'),cNet=enc.indexOf('NETO A\nTRANSFERIR');
 const fila=no=>aoa.findIndex(r=>r[0]===no);
 eq([aoa[fila(1)][cDif],aoa[fila(2)][cDif]],[1071.43,''],'Excel de proyección: diferencial sólo a quien lo tiene; vacío (no $0) a quien no');
 const celda=(no,c)=>hoja[XLSX.utils.encode_cell({r:fila(no),c})];
 ok(!celda(2,cNet).f.includes(XLSX.utils.encode_col(cDif))&&celda(1,cNet).f.includes(XLSX.utils.encode_col(cDif)),'fórmula del neto: sin sumar la celda vacía (evita #VALOR!)');
 const tot=aoa.find(r=>String(r[0]).startsWith('TOTAL ·'));eq(tot[cNet],r2(pr.filas.reduce((s,x)=>s+x.total.transferir,0)),'total del Excel con las tres personas');
 const ws=P.hojaComponentesColumnas(gente,p,false),filas=XLSX.utils.sheet_to_json(ws,{header:1,defval:''}).slice(3,6);
 eq(filas.map(r=>r[0]),[1,2,3],'Excel por columnas: las tres personas');
 eq(filas.slice(1).map(r=>[[18,19,20,21,24,25,26].map(i=>r[i]).every(v=>v===''),r[27]===r[17],/SÓLO REGISTRADO/.test(r[30])]),[[true,true,true],[true,true,true]],'sin diferencial: columnas del diferencial vacías, total = neto registrado, marcado «sólo registrado»');
 eq([filas[0][26],filas[0][27]],[1071.43,r2(filas[0][17]+1071.43)],'con diferencial: registrado + diferencial');
 const total=XLSX.utils.sheet_to_json(ws,{header:1,defval:''})[6];
 eq([total[27],total[26],total[17]],[r2(filas.reduce((s,r)=>s+r[27],0)),1071.43,r2(filas.reduce((s,r)=>s+r[17],0))],'totales completos (entrega, diferencial y registrado)');

 console.log(`PASS aguinaldo sin diferencial: ${n} comprobaciones (sin diferencial: sólo su registrado completo; con diferencial: ambos; aviso sin bloqueo, pendientes reales conservados, lectura del servidor, proyección y Excel por columnas).`);
})().catch(e=>{console.error(e);process.exit(1);});
