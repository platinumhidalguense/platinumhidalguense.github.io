// Aguinaldo «Registrado y diferencial» (11/12/2026; depósito íntegro desde el 15/12/2026): quien no tiene diferencial (sin
// control salarial interno ni diferenciales capturados) se calcula con su SD IMSS y se deposita íntegro; quien lo tiene, con la
// base mayor (sueldo real). Antes quien no tenía quedaba bloqueado y el Excel sólo incluía a quienes tenían diferencial.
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
const determinado={estado:'DETERMINADO',fuente:'SUELDO_INTERNO',monto:500,divisor:7,periodicidad:'SEMANAL',sueldo_real:4000};
const sinDif={estado:'SIN_DIFERENCIAL',fuente:'SIN DIFERENCIAL REGISTRADO',motivo:'Sin diferencial registrado: se calcula sólo el aguinaldo registrado.'};

(async()=>{
 /* ---------- 1) Núcleo ---------- */
 const solo=A.calcularFila(entrada),f=A.calcularComponentes(entrada,sinDif,'AMBOS',[]);
 eq([f.estado,f.sin_diferencial,f.integro.origen,f.integro.causado,f.integro.diferencial,f.fiscal.neto],['LISTA',true,'REGISTRADO',solo.bruto_a_pagar,0,solo.bruto_a_pagar],'sin diferencial: aguinaldo sobre el SD IMSS, depositado completo');
 eq([f.fiscal.exento,r2(f.bruto_a_pagar-f.fiscal.isr)],[solo.fiscal.exento,solo.bruto_a_pagar],'misma exención; bruto NOI elevado − ISR = causado');ok(f.fiscal.isr>solo.fiscal.isr&&f.fiscal.neto>solo.fiscal.neto,'el ISR lo absorbe la empresa');
 eq(f.componentes,undefined,'sin componente diferencial (no entra en $0)');
 eq(f.observaciones.filter(o=>o.codigo==='SIN_DIFERENCIAL').map(o=>o.bloquea),[false],'aviso visible que no bloquea');
 const con=A.calcularComponentes(entrada,determinado,'AMBOS',[]);
 eq([con.estado,con.integro.origen,con.integro.causado_imss,con.integro.diferencial,con.fiscal.neto],['LISTA','SUELDO_REAL',solo.bruto_causado,1071.43,r2(solo.bruto_causado+1071.43)],'con diferencial: causado con el sueldo real, depositado completo');
 eq(A.calcularComponentes(entrada,{...determinado,sueldo_real:undefined},'AMBOS',[]).estado,'BLOQUEADA','control interno sin sueldo real: pendiente');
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
 const persona=(no,fuente,cambios={})=>{const fila=A.calcularComponentes({...entrada,...cambios},fuente,'AMBOS',[]),sd=cambios.salario_base||entrada.salario_base;
  return {w:{id:'w'+no,no_trab:no,nombres:'PERSONA FICTICIA '+no,obra_id:'o',periodo_pago:'SEMANAL',cuenta:'12345678'+no,banco:'BBVA',sd},fila,x:{fuente_diferencial:fuente},dest:{fecha_pago:'2026-12-11'},puede_aplicar:fila.estado==='LISTA',estado_revision:'LISTA'};};
 const gente=[persona(1,determinado),persona(2,sinDif),persona(3,sinDif,{salario_base:410.17})];
 ok(gente.every(g=>g.puede_aplicar),'las tres personas quedan listas (con y sin diferencial)');
 const p={ejercicio:2026,centro:'',metodo_isr:'ART174',componentes:'AMBOS',corte:'2026-12-31',dias_pactados:15};
 const pr=P.armarProyeccion(gente,{p,empresa:'PLATINUM',pago:{partes:1,fecha1:'2026-12-11'}});
 eq(pr.filas.map(x=>[x.w.no_trab,x.sin_diferencial]),[[1,false],[2,true],[3,true]],'proyección: todos, marcando a quien no tiene diferencial');
 eq(pr.filas.find(x=>x.w.no_trab===2).total.transferir,solo.bruto_a_pagar,'sin diferencial: dispersa su aguinaldo causado completo');
 eq(pr.filas.find(x=>x.w.no_trab===1).total.transferir,con.integro.causado,'con diferencial: dispersa el causado con el sueldo real');
 const hoja=P.libroProyeccion(pr).Sheets['PAGO 11-12-2026'],aoa=XLSX.utils.sheet_to_json(hoja,{header:1,defval:null}),enc=aoa[2],cDif=enc.indexOf('DIFERENCIAL\n(REAL − IMSS)'),cNet=enc.indexOf('A DISPERSAR\nPOR IMSS'),cImss=enc.indexOf('AGUINALDO\nCAUSADO IMSS');
 const fila=no=>aoa.findIndex(r=>r[0]===no);
 eq([aoa[fila(1)][cDif],aoa[fila(2)][cDif],aoa[fila(2)][cImss]],[1071.43,0,solo.bruto_a_pagar],'Excel de proyección: diferencial (real − IMSS) de cada persona; sin diferencial = 0');
 const celda=(no,c)=>hoja[XLSX.utils.encode_cell({r:fila(no),c})];
 ok(!celda(2,cNet).f.includes(XLSX.utils.encode_col(cDif))&&!celda(1,cNet).f.includes(XLSX.utils.encode_col(cDif)),'a dispersar = bruto − ISR (el diferencial ya va incluido, no se suma)');
 const tot=aoa.find(r=>String(r[0]).startsWith('TOTAL ·'));eq(tot[cNet],r2(pr.filas.reduce((s,x)=>s+x.total.transferir,0)),'total del Excel con las tres personas');
 const ws=P.hojaIntegro(gente,p,false),filas=XLSX.utils.sheet_to_json(ws,{header:1,defval:''}).slice(3,6);
 eq(filas.map(r=>r[0]),[1,2,3],'Excel del íntegro: las tres personas');
 eq(filas.slice(1).map(r=>[r[11],r[15],r[20]===r[14],r[14]===r[13]]),[['Sin diferencial registrado',0,true,true],['Sin diferencial registrado',0,true,true]],'sin diferencial: causado real = IMSS = a dispersar');
 eq([filas[0][15],filas[0][20]],[1071.43,con.integro.causado],'con diferencial: diferencial y causado real');
 const total=XLSX.utils.sheet_to_json(ws,{header:1,defval:''})[6];
 eq([total[20],total[15]],[r2(filas.reduce((s,r)=>s+r[20],0)),1071.43],'totales completos (a dispersar y diferencial)');

 console.log(`PASS aguinaldo sin diferencial: ${n} comprobaciones (sin diferencial: SD IMSS íntegro; con diferencial: base mayor; aviso sin bloqueo, pendientes reales conservados, lectura del servidor, proyección y Excel del íntegro).`);
})().catch(e=>{console.error(e);process.exit(1);});
