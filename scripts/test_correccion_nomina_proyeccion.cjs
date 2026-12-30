// Proyección de nómina: sueldo que no alcanza, ingreso a media quincena, «Todos» con quincenas, avisos e ISR mensual pendiente.
// Código real de 10, 38 y 48 con los motores reales; datos ficticios, sin red.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
let n=0;const J=v=>v===undefined?v:JSON.parse(JSON.stringify(v)),ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;};
const DIR=path.join(__dirname,'../frontend/modulos/');
const tomar=(archivo,nombres)=>{const src=fs.readFileSync(DIR+archivo,'utf8'),r={};
 for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body)if(nd.type==='FunctionDeclaration'&&nombres.includes(nd.id.name))r[nd.id.name]=src.slice(nd.start,nd.end);
 for(const k of nombres)assert(r[k],'falta '+k+' en '+archivo);return nombres.map(k=>r[k]).join('\n');};
const box={console,Date,Math,Number,String,Object,Array,JSON,Map,Set,Error,RegExp,Promise,window:{},today:()=>'2026-12-20',DIFS:[],WORKERS:[],OBRA:{id:'o'},
 esc:s=>String(s??''),argJs:v=>"'"+v+"'",fmtD:s=>String(s).split('-').reverse().join('/'),money:v=>Number(v||0).toFixed(2),fullName:w=>w.nombres,redondearCentavos:x=>Math.round((x+Number.EPSILON)*100)/100,
 puedeEditarTrabajador:()=>true,esVip:()=>false,motorNominaDe:()=>'FICTICIO',motorNominaConfiguracion:()=>null,finTransDe:()=>false,proyFiniquito:w=>({w,fin:true,costo:0,neto:0,items:[]}),
 difDe:()=>0,difSugerido:()=>null,asSinServicioSemana:()=>new Set(),retenciones:{},periodos:{}};
box.globalThis=box;box.calendarioConParametros=()=>null;box.sueldoDelPeriodo=w=>Math.round((Number(w.sal_semanal)||0)*100)/100;vm.createContext(box);require('./soporte_periodo_propio.cjs')(box);
box.proyRetenciones=w=>box.retenciones[w.id]||[];box.calendarioNominaDe=(w)=>box.periodos[w.periodo_pago||'SEMANAL'];
vm.runInContext(tomar('08-retenciones-incidencias.js',['retFecha','periodoPago'])+'\n'+tomar('10-proyeccion-nomina.js',['proyModelo','proySueldoPeriodo','proyInicioVigencia','proyIngresoParcial','proyExigirIngresos','proyOrdenRetencion',
 'proyRepartirRetenciones','proySumarRetenciones','proyVistaNoAlcanzo','proyVistaIngresos','proyIngresoCampos','proyQuincenasDeLaSemana','proyQuincenaDeOtroCiclo','proyVistaQuincenasFuera','pyCandidatos','proyFiniquitosSemana','proyAvisoFechas','proyVistaBajasSinFiniquito'])
 +'\n'+tomar('22-asistencia-directorio.js',['asVigenteSemana'])+'\n'+tomar('48-isr-mensual-quincenal.js',['isrQAplicarModelo','isrQVistaPendientes','isrQVistaResumen','isrQTabla','isrQQuincena','isrQElegir','isrQLeer']),box);
const w=(id,op={})=>({id,no_trab:Number(id.slice(1)),nombres:'PERSONA '+id,obra_id:'o',periodo_pago:'SEMANAL',sal_semanal:2000,sd:400,sdi:420,cuenta:'1234567890',forma_pago:'TRANSFERENCIA',estatus:'ACTIVO',...op});
const ret=(x,tipo,clase,monto,motivo='')=>({w:x,tipo,clase,monto,motivo,estado:'NORMAL',origen:'FICTICIO'});
box.periodos={SEMANAL:{desde:'2026-12-21',hasta:'2026-12-27'},QUINCENAL:{desde:'2026-12-16',hasta:'2026-12-31'}};
// 1. El sueldo alcanza: la fila queda exactamente igual, sin marcas nuevas.
{const a=w('w1');box.retenciones={w1:[ret(a,'INFONAVIT','CREDITO',500),ret(a,'FALTA','INCIDENCIA',300)]};const f=box.proyModelo([a],[],'S39').filas[0];
 eq([f.neto,f.incidencias,f.creditos,f.costo,'no_alcanzo' in f],[1200,300,500,1700,false],'sueldo suficiente sin cambios');
 eq(f.items.map(i=>[i.tipo,i.monto,'solicitado' in i]),[['INFONAVIT',500,false],['FALTA',300,false]],'renglones intactos y en su orden');}
// 2. No alcanza: neto cero, lo retenido suma lo disponible y lo que faltó queda por concepto, en el orden documentado.
{const a=w('w2',{sal_semanal:1000});box.retenciones={w2:[ret(a,'PRESTAMO','OTRA',200),ret(a,'FONACOT','CREDITO',300),ret(a,'INFONAVIT','CREDITO',400),ret(a,'OTRO','OTRA',100,'PENSIÓN ALIMENTICIA'),ret(a,'FALTA','INCIDENCIA',350)]};
 const m=box.proyModelo([a],[],'S39'),f=m.filas[0],t=Object.fromEntries(f.items.map(i=>[i.tipo,[i.monto,i.no_alcanzo||0]]));
 eq([f.neto,f.no_alcanzo,box.redondearCentavos(f.incidencias+f.creditos+f.otras)],[0,350,1000],'nunca negativo: se retiene lo que hay y se dice lo que faltó');
 eq(t,{PRESTAMO:[0,200],FONACOT:[150,150],INFONAVIT:[400,0],OTRO:[100,0],FALTA:[350,0]},'primero falta y pensión, después INFONAVIT, FONACOT y al final el préstamo');
 const v=box.proyVistaNoAlcanzo(m);ok(/data-py-no-alcanzo/.test(v)&&v.includes('PERSONA w2')&&v.includes('150.00'),'la vista previa avisa y nombra a la persona');
 eq(box.proyVistaNoAlcanzo({filas:[]}),'','sin casos no hay aviso');
 // Repetir el reparto con más o menos sueldo parte siempre de lo solicitado, no de lo ya recortado.
 const mas=box.proyRepartirRetenciones({...f,sueldo:2000});eq([mas.neto,'no_alcanzo' in mas,mas.items.every(i=>!('solicitado' in i))],[650,false,true],'con sueldo suficiente se recuperan los importes solicitados');
 eq(box.proyRepartirRetenciones(f),f,'aplicarlo dos veces da lo mismo');}
// 3. Ingreso a media quincena: propone los días trabajados, no se exporta sin confirmar y la confirmación caduca si cambia el sueldo.
{const a=w('w3',{periodo_pago:'QUINCENAL',sal_semanal:6000,fecha_alta:'2026-12-21'});box.retenciones={};let m=box.proyModelo([a],[],'S39'),f=m.filas[0];
 eq([f.ingreso_por_confirmar.dias,f.ingreso_por_confirmar.dias_periodo,f.ingreso_por_confirmar.propuesto],[11,16,4125],'11 de 16 días = 4,125.00');
 assert.throws(()=>box.proyExigirIngresos(m),/Falta confirmar cuánto se paga.*#3 PERSONA w3/);n++;
 ok(/Pagar 11 días: \$4125\.00/.test(box.proyVistaIngresos(m)),'ofrece confirmarlo en la misma ventana');
 box._PY_INGRESOS_PARCIALES=[{id:'c1',trabajador_id:'w3',desde:'2026-12-16',ingreso:'2026-12-21',sueldo_registrado:6000,importe:4125,opcion:'DIAS_TRABAJADOS',revision:1}];
 m=box.proyModelo([a],[],'S39');f=m.filas[0];eq([f.sueldo,f.neto,f.vigencia.confirmacion,box.proyExigirIngresos(m)===m],[4125,4125,'c1',true],'confirmado: se paga ese importe y ya se puede exportar');
 ok(box.proyModelo([{...a,sal_semanal:6500}],[],'S39').filas[0].ingreso_por_confirmar,'si cambia el sueldo se vuelve a pedir');
 ok(!box.proyModelo([w('w4',{periodo_pago:'QUINCENAL',fecha_alta:'2026-12-16'})],[],'S39').filas[0].ingreso_por_confirmar,'quien entró el primer día no pide nada');box._PY_INGRESOS_PARCIALES=[];}
// 4. «Todos»: la quincena sale sólo en la semana en que termina.
{const a=w('w5'),q=w('w6',{periodo_pago:'QUINCENAL'});
 let r=box.proyQuincenasDeLaSemana([a,q],'S39','2026-12-21','2026-12-27');eq([r.act.map(x=>x.id),r.fuera.map(x=>x.w.id)],[['w5'],['w6']],'21–27 dic: la quincena termina el 31 y no entra');
 r=box.proyQuincenasDeLaSemana([a,q],'S40','2026-12-28','2027-01-03');eq([r.act.map(x=>x.id),r.fuera.length],[['w5','w6'],0],'28 dic–3 ene: entra una sola vez');
 // Entró, o reingresó, después de que terminó la quincena que paga esa semana: no se le paga; quien la trabajó completa, sí.
 const xs=[w('w7',{periodo_pago:'QUINCENAL',fecha_alta:'2027-01-02'}),w('w8',{periodo_pago:'QUINCENAL',fecha_alta:'2024-01-02',fecha_baja:'2026-12-10',fecha_reingreso:'2027-01-02'}),w('w9',{periodo_pago:'QUINCENAL',fecha_alta:'2024-01-02',fecha_baja:'2026-12-20',fecha_reingreso:'2027-01-02'}),w('w10',{periodo_pago:'QUINCENAL',fecha_alta:'2024-01-02',fecha_baja:'2027-01-01',fecha_reingreso:'2027-01-03'}),w('w11',{periodo_pago:'QUINCENAL',fecha_alta:'2024-01-02',fecha_baja:'2026-10-01',fecha_reingreso:'2026-12-20'})];
 r=box.proyQuincenasDeLaSemana(xs,'S40','2026-12-28','2027-01-03');eq([r.act.map(x=>x.id),r.fuera.map(x=>x.otro_ciclo)],[['w10','w11'],[true,true,true]]);const v=box.proyVistaQuincenasFuera([...r.fuera,{w:q,desde:'2026-12-16',hasta:'2026-12-31'}]);ok(/1 trabajador de quincena no entra en esta semana/.test(v)&&/#7 PERSONA w7, #8 PERSONA w8, #9 PERSONA w9 no entran: según su ficha ingresó después/.test(v));eq(box.proyVistaQuincenasFuera([]),'');}
// Nómina quincenal: quien salió dentro de la quincena y reingresó después va sólo a finiquitos, igual que antes de reingresar; el resto no cambia.
{const q=(id,x)=>w(id,{periodo_pago:'QUINCENAL',fecha_alta:'2024-01-02',...x}),sale={fecha_baja:'2026-12-20'};box._PY_FINIQUITOS_HISTORICOS=[{trabajador_id:'w20',obra_id:'o',periodo:'2026-12-20',monto_aplicado:9000,resultado:{}}];
 const caso=(xs,per='QUINCENAL',d=['2026-12-16','2026-12-31'])=>{box.WORKERS=xs;const r=box.pyCandidatos(...d,per);return [r.act.map(x=>x.id),r.fins.map(x=>[x.id,x.monto_finiquito])];};
 eq(caso([q('w20',{...sale,estatus:'BAJA',monto_finiquito:9000})]),[[],[['w20',9000]]],'antes de reingresar');eq(caso([q('w20',{...sale,fecha_reingreso:'2027-01-05'}),q('w21'),q('w22',{fecha_baja:'2027-01-03',fecha_reingreso:'2027-01-08'}),q('w23',{...sale,fecha_reingreso:'2026-12-28'})]),[['w21','w22','w23'],[['w20',9000]]],'ya reingresado: no se le paga dos veces');
 box.WORKERS=[];box._PY_FINIQUITOS_HISTORICOS=[];}
// 5. Avisos: fechas que no son las de la semana y bajas sin finiquito.
box.semRange=()=>['2026-12-21','2026-12-27'];
eq(box.proyAvisoFechas('S39','2026-12-21','2026-12-27','SEMANAL'),'','fechas de la semana: sin aviso');
ok(/data-py-fechas/.test(box.proyAvisoFechas('S39','2026-12-14','2026-12-20','SEMANAL')),'otras fechas: aviso');
box.WORKERS=[w('w7',{estatus:'BAJA',fecha_baja:'2026-12-23'}),w('w8',{estatus:'BAJA',fecha_baja:'2026-12-10'})];
{const v=box.proyVistaBajasSinFiniquito('2026-12-21','2026-12-27','SEMANAL',[]);ok(v.includes('#7')&&!v.includes('#8'),'sólo la baja de este periodo');eq(box.proyVistaBajasSinFiniquito('2026-12-21','2026-12-27','SEMANAL',[box.WORKERS[0]]),'','con finiquito aplicado no avisa');}
// 6. ISR mensual: la vista previa junta a todos los pendientes; exportar se detiene y los nombra.
(async()=>{
 const q=[1,2,3].map(i=>({w:w('w1'+i,{periodo_pago:'QUINCENAL'}),fin:false,items:[],costo:100,neto:100}));
 Object.assign(box,{rangoRetencion:()=>['2026-12-16','2026-12-31'],sb:{rpc:async()=>({data:{filas:[{trabajador_id:'w12',vigente:false}]}})}});
 const modelo={filas:q,items:[],sem:'S39',costo:300,neto:300},m=await box.isrQAplicarModelo(modelo,{reunir:true});
 eq(m.isr_pendientes.map(p=>[p.id,p.motivo]),[['w11','sin capturar'],['w12','sus datos cambiaron; hay que revisarlo otra vez'],['w13','sin capturar']],'los tres pendientes con su motivo');
 const v=box.isrQVistaPendientes(m);ok(/data-isrq-pendientes/.test(v)&&['w11','w12','w13'].every(x=>v.includes('PERSONA '+x)),'se listan juntos');eq(box.isrQVistaPendientes({filas:[]}),'','sin pendientes no hay aviso');
 await assert.rejects(box.isrQAplicarModelo(modelo),e=>['w11','w12','w13'].every(x=>e.message.includes('PERSONA '+x))&&/falta un ajuste ISR mensual vigente/.test(e.message));n++;
 // 7. Cuando el ISR baja, la diferencia se lee «−$343.14», no «$-343.14».
 {box.ISRQ_METODOS={AJUSTADO:'Retención normal'};const isr=d=>({metodo:'AJUSTADO',isr_quincenal:1000+d,isr_ordinario:1000,delta_isr:d}),ver=d=>box.isrQVistaResumen({filas:[{w:w('w1'),isr_mensual:isr(d)}]});
  ok(ver(-343.14).includes('diferencia −$343.14.')&&!/\$-/.test(ver(-343.14)),'diferencia a la baja');ok(ver(343.14).includes('diferencia $343.14.'),'diferencia al alza');
  Object.assign(box,{isrQElegir:()=>({fuente:{resultado:isr(-343.14)}}),isrQCalcular:()=>({}),isrQResumen:()=>({base:1,total:1}),isrQDeNOI:()=>false,isrQImportado:()=>false,isrQNotaSd:()=>'',isrQEtiquetaOrigen:()=>'',puedeEditarTrabajador:()=>false,ctrlTabla:(t,f)=>f.join('')});
  const t=box.isrQTabla({personal:[w('w1')],filas:[]},{desde:'2026-12-16',segunda:true});ok(t.split('−$343.14').length===3&&!/\$-/.test(t),'también en el renglón y en el total de la tabla');}
 // Los motivos salen en claro: la referencia interna del calendario no llega a los Excel de retenciones ni a la lista de incidencias aplicadas.
{const marca=' · CAL:0a1b2c3d-1111-4222-8333-444455556666',a=w('w9',{contratista:'EMPRESA FICTICIA'}),hojas=[];let html='';
 Object.assign(box,{ST:new Proxy({},{get:()=>({})}),buildSheet:r=>{hojas.push(r);return {};},OBRA:{id:'o',nombre:'CENTRO'},OBRAS:[],XLSX:{utils:{book_new:()=>({}),book_append_sheet(){}}},dl(){},retFechas:()=>'',toast(){},WORKERS:[a],_INCSEM:39,
  DESC:[{id:'d',trabajador_id:'w9',obra_id:'o',tipo:'PRESTAMO',monto:250,motivo:'ABONO'+marca,activo:true,semana:'S39'}],compararNumeroTrabajador:()=>0,$:id=>id==='inc-exist'?{set innerHTML(v){html=v;}}:id==='inc-sem'?{value:39}:id==='inc-total'?{}:null});
 const f={w:a,d:box.DESC[0],origen:'INCIDENCIA',estado:'—',monto:250,extra:0,enNomina:true};box.retFilasDe=()=>[f];box.window._CRVISTA={p:{desde:'2026-12-21',hasta:'2026-12-27',periodicidad:'SEMANAL',rotulo:'Semana 39'},filas:[f]};
 vm.runInContext(tomar('20-movimientos-semanales.js',['movMotivo'])+'\n'+tomar('08-retenciones-incidencias.js',['incTextoBusqueda','incExistentes','buildRetDetalleWS','exportCalendarioRet'])+'\n'+tomar('10-proyeccion-nomina.js',['buildProyRetencionesWS']),box);
 box.buildProyRetencionesWS({sem:'S39',items:[ret(a,'PRESTAMO','OTRA',250,'ABONO'+marca),ret(a,'FALTA','INCIDENCIA',100,marca.slice(3))]},'CONTRATISTA');eq(hojas[0].slice(2,4).map(r=>r[7]),['FALTA','ABONO'],'proyección: motivo en claro o, sin él, el concepto');
 box.buildRetDetalleWS([a],'S39','CONTRATISTA');box.exportCalendarioRet();eq([hojas[1][2][7],hojas[2][2][8]],['ABONO','ABONO'],'desglose y registro de retenciones');
 box.incExistentes();ok(html.includes('ABONO')&&!html.includes('CAL:'),'incidencias aplicadas sin la referencia interna');}
console.log('PASS proyección de nómina: '+n+' comprobaciones; retenciones que no alcanzan, media quincena, quincena una sola vez, avisos e ISR pendiente.');
})().catch(e=>{console.error(e);process.exitCode=1;});
