/* Lo que usa las faltas cuadra entre sí cuando alguien falta casi todo el periodo: ingreso a media semana, revisión semanal,
   calendario de retenciones, ISR de las horas extra, avisos y retiro de una incapacidad. Motores y módulos reales; datos ficticios. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
const RAIZ=path.join(__dirname,'..'),leer=p=>fs.readFileSync(path.join(RAIZ,p),'utf8'),O='centro';
let n=0;const J=v=>JSON.parse(JSON.stringify(v)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;},r2=x=>Math.round(x*100)/100;
const par=(dias,parte)=>({dias_pago:dias,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO',parte}),semana=(s,desde,hasta,x={})=>({periodo_id:'p'+s,semana:s,anio:Number(hasta.slice(0,4)),periodicidad:'SEMANAL',clase:'ORDINARIO',numero_noi:null,desde,hasta,...x});
const PERIODOS_NOI=[semana(38,'2026-12-14','2026-12-20'),semana(39,'2026-12-21','2026-12-27'),semana(40,'2026-12-28','2026-12-31',{fecha_pago:'2026-12-30',parametros:par(4,'1')}),semana(41,'2027-01-01','2027-01-10',{fecha_pago:'2027-01-08',parametros:par(10,'2')}),semana(42,'2027-01-11','2027-01-17')];
const CATALOGO=[{id:2,clase:'AUSENTISMO',automatismo:'FALTA'}];
async function plataforma(){
 const code=[],K=['PERIODOS','ISR_M','ISR_A','F_SEM','SEMANA1','normSem','_MABREV','ISRA_NOMBRE','ISRQ_METODOS','argJs'];
 for(const p of JSON.parse(leer('frontend/modulos.json')).modules){const s=leer(p);for(const k of acorn.parse(s,{ecmaVersion:'latest'}).body)if(k.type==='FunctionDeclaration'||k.type==='VariableDeclaration'&&k.declarations.some(d=>K.includes(d.id.name)))code.push(s.slice(k.start,k.end).replace(/^const /,'var '));}
 const b={CFGEMP:{motores_nomina:{SEMANAL:{}}},DESC:[],WORKERS:[],DIFS:[],FINTRANS:[],ALTAS_CORTAS:[],CIERRES:[],CTRLNOI:[],SUELDOSINT:[],EMPRESAS:{},USER:{id:'u'},OBRA:{id:O,nombre:'CENTRO FICTICIO',fecha_inicio:'2026-03-30',empresa_codigo:'PLATINUM'},console,document:{getElementById:()=>null,addEventListener(){},querySelector:()=>null},Date,setTimeout,clearTimeout};
 b.OBRAS=[b.OBRA];b.window=b;vm.createContext(b);vm.runInContext(code.join('\n'),b);b.today=()=>'2026-12-30';b.fechaMexico=f=>String(f instanceof Date?f.toISOString():f).slice(0,10);
 Object.assign(b,{$:()=>null,fmtD:f=>f?String(f).slice(0,10).split('-').reverse().join('/'):'',money:v=>Number(v).toFixed(2),esc:x=>String(x??''),fullName:w=>w.nombres,puedeEditarTrabajador:()=>true,esAdmin:()=>true,textoError:e=>e.message,toast(){},asSinServicioSemana:()=>new Set(),
  sb:{rpc:async(f,p)=>{if(f!=='control_periodos_nomina')throw Error('rpc '+f);return {data:{obra_id:p.p_datos.obra_id,estricto:false,periodos:PERIODOS_NOI,personas:[]},error:null};}}});
 for(const m of ['98-periodos-noi','56-calendario-core','72-aguinaldo-nucleo','94-jornada-extra-core'])vm.runInContext(leer('frontend/modulos/'+m+'.js'),b);
 b.FISC();const v=(clave,desde,hasta,valor)=>({clave,desde,hasta,valor,fuente:'FICTICIO'});b.FISC.valores=[...b.FISC.base,v('SUBSIDIO_PCT','2027-01-01','2027-01-31',17.82),v('SUBSIDIO_TOPE','2027-01-01','2027-12-31',12699.39),v('SM_GENERAL','2027-01-01','2027-12-31',348.12)];
 await b.PLATINUM_PERIODOS.cargar(O);return b;
}
(async()=>{
 const b=await plataforma();let k=0;
 const persona=(sd,x={})=>{const w={id:'w'+(++k),obra_id:O,no_trab:k,nombres:'PERSONA '+k,estatus:'ACTIVO',periodo_pago:'SEMANAL',fecha_alta:'2026-05-04',sd,sdi:r2(sd*1.0493),contratista:'UNO',cuenta:'1234567890',forma_pago:'TRANSFERENCIA',...x};if(x.sal_semanal==null)w.sal_semanal=b.nominaSemanal(w,{fecha:'2026-12-24'}).neto;return w;};
 const dias=(d,h)=>{const o=[];for(let x=d;x<=h;x=b.retSumarDias(x,1))o.push(x);return o;},rango=(w,s)=>b.rangoRetencion(w,'S'+s);
 // Captura día por día, como la guarda el calendario: un solo descuento por periodo.
 const faltas=(w,s,fechas,imss=null)=>{const [desde,hasta]=rango(w,s),ev=[];let g=null,ds=imss?[imss]:[];
  for(const f of fechas){const q={destino:{semana:s,desde,hasta},origen:{semana:s,desde,hasta},eventos:ev.slice(),descuentos:ds,retroactivo:false},r=b.PLATINUM_CALENDARIO_CORE.useIncidencias(w,{fecha:f,id_incidencia:2},q,CATALOGO,b.descuentoFaltasNOI);
   ev.push({id:'e'+f,clase:'AUSENCIA',estado:'APLICADO',fecha_aplicacion:f,id_incidencia:2});if(!g){g={id:'d'+w.id+s,trabajador_id:w.id,obra_id:O,activo:true,recurrente:false,tipo:'FALTA',semana:'S'+s,calendario_evento_id:'g',motivo:'AUSENCIAS CALENDARIO · S'+s};ds=[...ds,g];}g.monto=r.monto_grupo;g.ajustes_semana={_grupo_calendario:true,...r.contrato};}return g;};
 const incapacidad=(w,s,fechas,pagador='IMSS')=>{const [desde,hasta]=rango(w,s);return {id:'i'+w.id+s,trabajador_id:w.id,obra_id:O,activo:true,recurrente:false,tipo:'INCIDENCIA',semana:'S'+s,motivo:'INCAPACIDAD',monto:b.descuentoFaltasNOI(w,0,0,undefined,fechas.length,b.contextoIncidenciaNomina(w,'S'+s,{desde,hasta})).monto,ajustes_semana:{_periodo_nomina:{desde,hasta},_imss_certificados:[{dias:fechas.map(fecha=>({fecha,pagador}))}]}};};
 const credito=(w,tipo,monto)=>({id:'c'+tipo+w.id,trabajador_id:w.id,obra_id:O,activo:true,recurrente:true,tipo,monto,created_at:'2026-06-01T12:00:00Z',excepciones:{},ajustes_semana:{}});
 const modelo=(ws,s,ds=[])=>{b.WORKERS=ws;b.DESC=ds;return b.proyModelo(ws,[],'S'+s,[]);};
 const motor=(w,s,f,i)=>{const [desde,hasta]=rango(w,s),c=b.contextoIncidenciaNomina(w,'S'+s,{desde,hasta});return b.nominaSemanal(w,{faltas:f,incapacidadIMSS:i,fecha:c.fecha_pago,...(c.parametros?{dias:c.dias,parametros:c.parametros}:{})}).neto;};
 const TRES=[39,40,41].map(s=>[s,...rango({obra_id:O,periodo_pago:'SEMANAL'},s)]);eq(TRES.map(x=>dias(x[1],x[2]).length),[7,4,10]);

 // 1. Ingreso o reingreso a medio periodo: se paga lo que da el motor con esos días sin pago; con todos sus días en falta, cero.
 for(const sd of [376,671,2000])for(const extra of [0,300])for(const [s,d,h] of TRES){const ds=dias(d,h);for(const campo of ['fecha_alta','fecha_reingreso'])for(const i of [1,2,ds.length-1])for(const f of new Set([1,ds.length-i])){
  const w=persona(sd,{[campo]:ds[i]});w.sal_semanal=r2(w.sal_semanal+extra);const g=faltas(w,s,ds.slice(i,i+f)),m=modelo([w],s,[g]).filas[0],caso=`SD ${sd} S${s} ${campo} ${ds[i]} ${f} falta(s)`;
  eq(m.neto,motor(w,s,f,i),caso);if(f===ds.length-i)eq(m.neto,0,caso+': faltó todos sus días');eq(b.incAuditarCalculoGuardado(g,w).desactualizado,false,caso+': lo guardado sigue vigente');
  // 2. La revisión de la semana, antes del cierre, espera lo mismo que la proyección.
  eq(b.nominaEsperada(w,'S'+s),m.neto,caso+': revisión semanal');}}
 {const w=persona(450,{fecha_alta:'2026-12-23'}),im=incapacidad(w,39,dias('2026-12-23','2026-12-24')),g=faltas(w,39,dias('2026-12-25','2026-12-27'),im),m=modelo([w],39,[im,g]).filas[0];eq([m.neto,g.ajustes_semana._calculo_incidencia.modo],[0,'INCREMENTAL_IMSS'],'incapacidad y faltas cubren todos sus días');}
 {const w=persona(450),g=faltas(w,39,dias('2026-12-21','2026-12-27')),x=b.descuentoFaltasSemanal(w,7,0,undefined,0,b.contextoIncidenciaNomina(w,'S39'));eq([g.monto,modelo([w],39,[g]).neto],[x.monto,0],'quien ya estaba conserva su cálculo');}

 // 3. Calendario de retenciones: lo mismo que va a retener la proyección cuando el sueldo no alcanza.
 for(const sd of [329,671])for(const [s,d,h] of TRES){const ds=dias(d,h);for(const f of [0,ds.length-1,ds.length]){const w=persona(sd),D=[credito(w,'INFONAVIT',300),credito(w,'FONACOT',150),credito(w,'PRESTAMO',200)];if(f)D.push(faltas(w,s,ds.slice(0,f)));
  const m=modelo([w],s,D),pedido=b.retFilasDe('S'+s,'SEMANAL'),xs=b.retLoQueAlcanza(pedido,'S'+s),suma=l=>r2(l.reduce((a,x)=>a+x.monto,0));eq(suma(xs),suma(m.items),`S${s} ${f} falta(s)`);eq(r2(suma(xs)+suma(xs.filter(x=>x.no_alcanzo).map(x=>({monto:x.no_alcanzo})))),suma(pedido),'y lo que falta se dice');if(f===ds.length)ok(suma(xs)<=m.filas[0].sueldo,'nunca más que su sueldo');}}
 {const w=persona(400,{sal_semanal:0});b.WORKERS=[w];b.DESC=[credito(w,'FONACOT',150)];eq(b.retLoQueAlcanza(b.retFilasDe('S39','SEMANAL'),'S39').map(x=>[x.monto,x.no_alcanzo??null]),[[150,null]],'sin sueldo registrado no se inventa que no alcanzó');}

 // Dos créditos del mismo tipo: a cada renglón le falta lo mismo que en la proyección, no sólo en suma.
 for(const orden of [[0,1],[1,0]]){const w=persona(450),cs=[{...credito(w,'FONACOT',500),id:'f1'},{...credito(w,'FONACOT',300),id:'f2'}],D=[...orden.map(i=>cs[i]),faltas(w,39,dias('2026-12-21','2026-12-25'))],m=modelo([w],39,D);
  const cobra=m.items.filter(x=>x.tipo==='FONACOT').map(x=>[x.solicitado??x.monto,x.monto]).sort((a,b)=>a[0]-b[0]),ve=b.retLoQueAlcanza(b.retFilasDe('S39','SEMANAL'),'S39').filter(x=>x.d.tipo==='FONACOT').map(x=>[x.solicitado??x.monto,x.monto]).sort((a,b)=>a[0]-b[0]);
  eq(ve,cobra,'orden '+orden);ok(cobra.some(x=>x[1]>0)&&cobra.some(x=>x[1]<x[0]),'el caso reparte: '+JSON.stringify(cobra));}

 // 4. ISR de las horas extra: cuentan los días de incapacidad IMSS y los anteriores al ingreso.
 {const s=39,[d,h]=rango({obra_id:O,periodo_pago:'SEMANAL'},s),pago='2026-12-25',ds=dias(d,h),fis=b.FISC(pago);
  const evento=(w,fecha)=>{const c=b.PLATINUM_JORNADA.calcularSemana([{id:'h'+w.id,tipo:'HORAS_EXTRA',fecha,fecha_pago:pago,orden:'1',captura:{jornada:{tipo:'DIURNA'},salario_base:w.sd,sd_registrado:w.sd,minutos:180}}]).eventos[0];return {id:c.id,obra_id:O,trabajador_id:w.id,tipo:c.tipo,fecha_trabajada:fecha,periodicidad:'SEMANAL',semana_origen:s,semana_aplicacion:s,desde_aplicacion:d,hasta_aplicacion:h,fecha_pago:pago,bruto:c.bruto,exento:c.exento,gravado:c.gravado,calculo:c,retroactivo:false,estado:'APLICADO',version:1};};
  const referencia=(w,i,g)=>{const N=b.nominaSemanal(w,{faltas:0,incapacidadIMSS:i,fecha:pago}),isr=x=>b.isrOrdinarioSemanal(x,7,fis).isr;return r2(isr(r2(N.bruto+g))-isr(N.bruto));};
  for(const sd of [450,671,1200])for(const i of [1,3,5]){const w=persona(sd),f=b.jornadaAplicarModelo(modelo([w],s,[incapacidad(w,s,ds.slice(7-i))]),[evento(w,ds[0])]).filas[0];ok(Math.abs(f.jornada.isr-referencia(w,i,f.jornada.gravado))<.011,`SD ${sd}, ${i} día(s) de incapacidad`);eq([f.jornada.isr_detalle.incapacidad_imss,f.jornada.isr_detalle.incidencias_sin_desglose],[i,false]);}
  {const w=persona(671),f=b.jornadaAplicarModelo(modelo([w],s,[incapacidad(w,s,ds.slice(4),'EMPRESA')]),[evento(w,ds[0])]).filas[0];eq(f.jornada.isr_detalle.incapacidad_imss,0,'los días que paga la empresa sí tienen sueldo');}
  {const w=persona(671,{fecha_alta:'2026-12-25'}),f=b.jornadaAplicarModelo(modelo([w],s,[]),[evento(w,ds[4])]).filas[0];ok(Math.abs(f.jornada.isr-referencia(w,4,f.jornada.gravado))<.011,'ingreso en viernes');eq(f.jornada.isr_detalle.incapacidad_imss,0,'esos días no se reportan como incapacidad');}
  // La vista previa de las horas extra da el mismo ISR que la nómina, también si entró a media semana.
  {const src=leer('frontend/modulos/96-jornada-extra-interfaz.js'),i=src.indexOf(' function isrEstimado('),j=src.indexOf('\n }\n',i)+3;assert(i>0&&j>i);b.J=()=>b.PLATINUM_JORNADA;vm.runInContext(src.slice(i,j),b);
   for(const alta of ['2026-05-04','2026-12-25']){const w=persona(671,{fecha_alta:alta}),e=evento(w,ds[4]),f=b.jornadaAplicarModelo(modelo([w],s,[]),[e]).filas[0],x=b.isrEstimado(w,{evento:e,destino:{semana:s}});eq([x.ok,r2(x.isr??x.efecto??x.monto)],[true,f.jornada.isr],'ingreso '+alta+' '+JSON.stringify(x));}}
  // 5. El aviso distingue el sueldo en cero de lo que sí se cobra aparte.
  const w=persona(450),D=[credito(w,'INFONAVIT',300),faltas(w,s,ds)],m=modelo([w],s,D);ok(/Su neto queda en \$0\.00/.test(b.proyVistaNoAlcanzo(m)));const con=b.proyVistaNoAlcanzo(b.jornadaAplicarModelo(m,[evento(w,ds[0])]));ok(!/Su neto queda/.test(con)&&/Su sueldo queda en \$0\.00/.test(con)&&/sí cobra \$\d+\.\d\d de horas extra/.test(con),con.slice(0,400));
  // 6. Movimientos de la semana dice cuántas faltas son; lo demás conserva su texto.
  eq([b.movMotivo(D[1]),b.movMotivo({...D[1],ajustes_semana:{...D[1].ajustes_semana,_calculo_incidencia:{faltas:1}}}),b.movMotivo({motivo:'ACUERDO · CAL:00000000-0000-0000-0000-000000000000'})],['7 FALTAS · S39','1 FALTA · S39','ACUERDO']);}

 // 7. Dos incapacidades de la misma nómina comparten un descuento: antes de retirar una se avisa lo que pasa con la otra.
 {const preguntas=[],w=persona(450),caso=(id,des,d,h)=>({id,trabajador_id:w.id,folio_certificado:'F-'+id,certificado_desde:d,certificado_hasta:h,control_casos_imss_semanas:[{descuento_id:des}]});b.WORKERS=[w];b.confirm=m=>{preguntas.push(m);return false;};
  b._CTRLIMSS=[caso('a','x','2026-12-21','2026-12-22'),caso('b','x','2026-12-23','2026-12-25'),caso('c','y','2026-12-14','2026-12-15'),caso('e',null,'2026-12-14','2026-12-15'),caso('f',null,'2026-12-14','2026-12-15')];
  for(const id of ['a','c','e'])await b.ctrlArchivarCasoIMSS(id);eq(preguntas.length,3);ok(/comparte su descuento de nómina con otra \(certificado F-b\), del 23\/12\/2026 al 25\/12\/2026/.test(preguntas[0])&&/el descuento de las dos se quita/.test(preguntas[0]),preguntas[0]);ok(/^Primera confirmación/.test(preguntas[1])&&/^Primera confirmación/.test(preguntas[2]),'las que no comparten siguen igual');}
 console.log('PASS consumidores de faltas: '+n+' comprobaciones; ingreso a medio periodo, revisión semanal, calendario de retenciones, ISR de horas extra y avisos dan lo mismo que la proyección.');
})().catch(e=>{console.error(e);process.exitCode=1;});
