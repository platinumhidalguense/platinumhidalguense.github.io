// Reparto de utilidades y provisión de aguinaldo (módulo 26): código real en DOM sintético, datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=10)=>{for(let i=0;i<k;i++)await new Promise(r=>setImmediate(r));};
const {window,document}=parseHTML('<html><body><div id="modals"></div><div id="anual-stats"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._valor??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._valor=v;}});
const code=[],CONST=['PTU_CLASES','ptuCentavos','ptuEsEventual','ptuIncluida','ptuSalarioFila','ptuPorRevisar','ptuFirma'];
for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules){const s=fs.readFileSync(p,'utf8');
 for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(d=>['ISR_M','F_SEM','PERIODOS','ISR_TABLA','SEMANA1'].includes(d.id.name)||CONST.includes(d.id.name)))code.push(s.slice(node.start,node.end));}
const O={id:'O1',nombre:'CENTRO UNO',empresa_codigo:'PLATINUM',activa:true,fecha_inicio:'2025-01-06',tipo:'OBRA'},O2={...O,id:'O2',nombre:'OFICINA',tipo:'OFICINA'};
const W=(id,no,o)=>({id,obra_id:'O1',no_trab:no,nombres:'PERSONA '+no,primer_apellido:'FICTICIA',puesto:'AYUDANTE',estatus:'ACTIVO',periodo_pago:'SEMANAL',sd:400,fecha_alta:'2025-06-02',fecha_baja:null,fecha_reingreso:null,eliminado:false,...o});
const TODOS=[
 W('a',1,{sd:400}),                                                                             // eventual todo el año
 W('b',2,{sd:362,fecha_alta:'2026-01-01'}),                                                     // con aumento el 01/12
 W('c',3,{sd:400,fecha_alta:'2026-11-10'}),                                                     // 52 días: eventual, no alcanza 60
 W('d',4,{sd:400,fecha_alta:'2026-11-02'}),                                                     // 60 días: sí participa
 W('e',5,{sd:900,obra_id:'O2',puesto:'JEFE DE NÓMINA',tipo_contrato:'TIEMPO INDETERMINADO'}),   // planta
 W('g',7,{sd:2500,obra_id:'O2',puesto:'DIRECTOR GENERAL',tipo_contrato:'TIEMPO INDETERMINADO'}),// excluido por ley
 W('h',8,{sd:3000,obra_id:'O2',puesto:'GERENTE DE OBRA',tipo_contrato:'TIEMPO INDETERMINADO'}), // confianza
 W('i',9,{sd:400,estatus:'BAJA',fecha_baja:'2026-08-31'})];                                     // baja: también participa
const CAMBIOS={b:[{f:'2026-12-01',a:300,d:362}]};
const descargas=[],toasts=[],rpcs=[];let guardado=null,previos=[],hoy='2027-04-06',admin=true;
const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,BigInt,parseInt,parseFloat,isNaN,setImmediate,setTimeout,clearTimeout,
 OBRA:O,OBRAS:[O,O2],WORKERS:TODOS.filter(w=>w.obra_id==='O1'),EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM',corto:'PLATINUM'}},USER:{id:'u'},CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81}},DESC:[],DIFS:[],FINTRANS:[],CUADS:[],
 ST:new Proxy({},{get:()=>({})}),confirm:()=>true,prompt:()=>null,scrollTo:()=>{},addEventListener:()=>{},
 XLSX:{utils:{encode_col:i=>String.fromCharCode(65+i),book_new:()=>({SheetNames:[],Sheets:{}}),book_append_sheet:(wb,ws,name)=>{wb.SheetNames.push(name);wb.Sheets[name]=ws;}}}};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();const fmtD=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'';
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});\n`+code.join('\n'),box);
Object.assign(box,{today:()=>hoy,fechaMexico:d=>new Date(d||hoy+'T12:00').toISOString().slice(0,10),toast:(s,t)=>toasts.push({s,t}),puedeEditarTrabajador:()=>admin,razonSocialEmpresa:()=>'RAZÓN FICTICIA',dl:async(wb,nombre)=>descargas.push({wb,nombre}),leerPorEmpresa:async()=>({data:TODOS,error:null}),
 buildSheet:rows=>({_rows:rows}),
 sb:{rpc:async(fn,a)=>{rpcs.push({fn,...a});if(fn!=='control_ptu')return {data:null,error:{message:'RPC no esperada '+fn}};
   if(a.p_accion==='ABRIR')return {data:{completo:true,puede_guardar:admin,revision:guardado?.revision||0,centros:[],historial_desde:'2025-01-01',cambios:Object.entries(CAMBIOS).flatMap(([id,cs])=>cs.map(c=>({t:id,...c}))),salarios:CAMBIOS,cambio_empresa:[],guardado,previos},error:null};
   guardado={revision:(guardado?.revision||0)+1,...a.p_datos};return {data:{revision:guardado.revision,...guardado},error:null};}}});
const cent=v=>Math.round(v*100),suma=xs=>xs.reduce((t,x)=>t+cent(x),0);

(async()=>{
 const F=(id,o={})=>Object.assign(box.ptuFila(TODOS.find(w=>w.id===id),2026,CAMBIOS[id]),o),mapa=xs=>Object.fromEntries(xs.map(f=>[f.w.id,f]));
 // 1) Quién participa.
 const filas=TODOS.map(w=>F(w.id)),m=mapa(filas);
 eq([m.c.dias,m.d.dias],[52,60],'días del vínculo en el ejercicio');
 ok(/60 días/.test(box.ptuMotivo(m.c)),'eventual con menos de 60 días: no participa y se dice por qué');
 eq(box.ptuMotivo(m.d),'','eventual con 60 días exactos: sí participa');
 ok(/fr\. I|director/i.test(box.ptuMotivo(m.g)),'director general: excluido por ley');
 eq([box.ptuMotivo(m.i),m.i.dias],['',243],'quien se dio de baja en el año también participa, por sus días');
 // 2) Salarios del ejercicio, no el de hoy.
 eq([m.b.sal.total,m.b.sal.sdFin],[334*300+31*362,362],'salario del año por tramos: 334 días a 300 y 31 a 362');
 // 3) Mitad por días y mitad por salarios, al centavo.
 for(const renta of [100000,1234567.89,777777.77,3333.33]){
  const c=box.ptuRepartir(filas,renta),xs=filas.filter(f=>f.r);
  eq(c.bolsa,Math.round(renta*100/10)/100,`el 10% de ${renta}`);
  eq(suma(xs.map(f=>f.r.bruto)),cent(c.bolsa),`${renta}: la suma de lo que toca a cada persona es la bolsa exacta`);
  eq([suma(xs.map(f=>f.r.dias)),suma(xs.map(f=>f.r.salarios))],[Math.floor(cent(c.bolsa)/2),cent(c.bolsa)-Math.floor(cent(c.bolsa)/2)],`${renta}: mitad por días y mitad por salarios`);
  eq(suma(xs.map(f=>f.r.final))+cent(c.excedente),cent(c.bolsa),`${renta}: repartido + sin repartir = bolsa`);}
 ok(vm.runInContext('ptuPorRevisar',box)(m.h),'un gerente de obra queda por revisar: la persona que captura decide si es de confianza');m.h.clase='CONFIANZA';
 const c0=box.ptuRepartir(filas,100000);eq([c0.participan,!!m.c.r,!!m.g.r],[6,false,false],'los excluidos no reciben importe');
 eq(m.a.r.dias,m.b.r.dias,'mismos días, misma parte por días');ok(m.a.r.salarios>m.b.r.salarios,'más salario devengado, más parte por salarios');
 // 4) Personal de confianza: su salario cuenta hasta 1.2 veces el de planta mejor pagado.
 eq([c0.topeSD,m.h.r.limitado,m.h.r.base],[1080,true,1080*365],'confianza: 900 × 1.2 = 1,080 diarios');
 // 5) Límite por persona: tres meses de salario o el promedio de tres años, lo mayor.
 const c5=box.ptuRepartir(filas,30000000);
 eq([m.a.r.final,m.a.r.topePor,m.a.r.topado],[36000,'3 meses',true],'tope de tres meses: 400 × 90');
 ok(c5.excedente>0&&c5.topados>0,'lo que pasa del límite queda sin repartir y se informa');
 m.a.prom=52000;box.ptuRepartir(filas,30000000);
 eq([m.a.r.final,m.a.r.topePor],[52000,'promedio de 3 años'],'si el promedio de tres años es mayor, ése es el límite');
 // 6) Pantalla: calcula, guarda lo mismo que se ve y exporta lo mismo que se guarda.
 await box.openPTU();await tick(20);
 ok(document.getElementById('ptu'),'abre el reparto');
 const u=document.getElementById('ptu-utilidad');u.value='1234567.89';u.dispatchEvent(new window.Event('input',{bubbles:true}));u.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(20);
 ok(box._PTU?.calc?.bolsa===123456.79,'la pantalla calcula la misma bolsa');
 const pantalla=document.getElementById('ptu-tot').textContent;ok(pantalla.includes('123,456.79'),'se muestra el importe por repartir');
 await box.ptuGuardar();await tick(20);
 const g=rpcs.find(r=>r.p_accion==='GUARDAR');ok(g,'guarda el reparto');
 const per=(g.p_datos.personas||g.p_datos.detalle).filter(p=>p.incluir),calc=box._PTU.calc;
 eq(suma(per.map(p=>p.final)),cent(calc.repartido),'lo guardado suma lo repartido');
 // Lo que se edita mientras guarda no queda como guardado.
 const fila=box._PTU.filas.find(f=>f.incluir!==false),dias=fila.dias,rpc=box.sb.rpc;
 box.sb.rpc=async(fn,a)=>{const r=await rpc(fn,a);if(a.p_accion==='GUARDAR')fila.dias=dias-1;return r;};
 await box.ptuGuardar();box.sb.rpc=rpc;await tick(20);
 const enviado=rpcs.filter(r=>r.p_accion==='GUARDAR').at(-1).p_datos.personas.find(p=>p.id===fila.w.id),queda=box._PTU.info.guardado.personas.find(p=>p.id===fila.w.id);
 eq([Number(enviado.dias),Number(queda.dias)],[dias,dias],'se recuerda lo enviado, no lo editado durante el guardado');fila.dias=dias;box.ptuPintarFilas();
 await box.ptuExportar();const x=descargas.at(-1);ok(/^PTU_2026/.test(x.nombre),'archivo del reparto');
 const filasX=x.wb.Sheets[x.wb.SheetNames[0]]._rows,tot=filasX.find(r=>/^TOTAL/i.test(String(r[0]))||/^TOTAL/i.test(String(r[1])));
 ok(tot&&tot.some(v=>typeof v==='number'&&cent(v)===cent(calc.repartido)),'el archivo totaliza lo mismo que la pantalla');
 // 7) Provisión de aguinaldo: sólo el ciclo vigente (lo anterior ya se pagó en su finiquito).
 const R=W('r',10,{fecha_alta:'2026-01-05',fecha_baja:'2026-05-31',fecha_reingreso:'2026-10-05'});
 ok(box.cicloAguinaldo(R,2026,'2026-12-31').dias===88,'reingreso: 88 días del ciclo vigente (5 de octubre al 31 de diciembre)');
 console.log(`PASS PTU y provisión de aguinaldo: ${n} comprobaciones; participación, salarios del ejercicio, mitad y mitad al centavo, confianza, límites, guardar y exportar.`);
})().catch(e=>{console.error(e);process.exit(1);});
