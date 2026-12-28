// Datos sintéticos; sin navegador, cuentas ni cambios en producción.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
const functions=(file,names)=>{const s=fs.readFileSync(file,'utf8');return acorn.parse(s,{ecmaVersion:'latest'}).body.filter(n=>n.type==='FunctionDeclaration'&&names.includes(n.id.name)).map(n=>s.slice(n.start,n.end)).join('\n');};
const fiscal=fs.readFileSync('frontend/modulos/27-fiscal-costos.js','utf8'),tarifa=fiscal.match(/const ISR_M=\[[\s\S]*?\];/)[0];
const box={console,Date,Map,Set,Number,Math,Error,window:{},fullName:w=>w.nombres||'PERSONA FICTICIA',today:()=>'2026-10-20',rangoRetencion:()=>['2026-10-16','2026-10-31']};
box.CFGEMP={motores_nomina:{QUINCENAL:{por_obra:{OBRA:{codigo:'SINTETICO',dias_fiscales:15,divisor_isr:365/12,factor_falta:1,criterio_limite_inferior:'TARIFA_SAT'}}}}};
vm.createContext(box);vm.runInContext(require('./soporte_motores_nomina.cjs').source(),box);
vm.runInContext("const PERIODOS={SEMANAL:{cve:'SEMANAL',dias:7,lab:6,etiqueta:'semanal'},QUINCENAL:{cve:'QUINCENAL',dias:15,lab:15,etiqueta:'quincenal'}};"+tarifa+
 functions('frontend/modulos/08-retenciones-incidencias.js',['perDe','periodoPago'])+functions('frontend/modulos/27-fiscal-costos.js',['FISC','isrTarifa','factorISR','isrPeriodo','redondearCentavos'])+functions('frontend/modulos/29-bajas-creditos-motor.js',['nominaPeriodo'])+functions('frontend/modulos/10-proyeccion-nomina.js',['proyOrdenRetencion','proyRepartirRetenciones','proySumarRetenciones'])+fs.readFileSync('frontend/modulos/48-isr-mensual-quincenal.js','utf8'),box);
const input={desde:'2026-10-16',hasta:'2026-10-31',gravable_acumulado:10000,gravable_actual:10000,impuesto_local:0,isr_acumulado:1050,isr_ordinario:1000,dias_subsidio:30.4};
let checks=0;const plain=x=>x===undefined?'__undefined__':JSON.parse(JSON.stringify(x));const eq=(a,b)=>{assert.deepEqual(plain(a),plain(b));checks++;};
const bad=(f,re)=>{assert.throws(f,re);checks++;};
(async()=>{
 const a=box.isrQCalcular(input);eq(a.isr_mensual,2383.65);eq(a.isr_quincenal,1333.65);eq(a.delta_isr,333.65);
 const perfil={...input,gravable_acumulado:5331.11,gravable_actual:5331.11,isr_acumulado:132.66,isr_ordinario:132.66,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'};
 eq(box.isrQCalcular(perfil).limite_inferior,7168.51);eq(box.isrQCalcular(perfil).isr_quincenal,132.76);
 eq(box.isrQCalcular({...perfil,criterio_limite_inferior:'TARIFA_SAT'}).isr_quincenal,132.75);
 bad(()=>box.isrQCalcular({...perfil,criterio_limite_inferior:'DESCONOCIDO'}),/Criterio/);
 bad(()=>box.isrQCalcular({...perfil,compensar_prevision:false}),/Confirma/);
 for(const [m,last]of[['02','28'],['04','30'],['10','31']])eq(box.isrQCalcular({...input,desde:`2026-${m}-16`,hasta:`2026-${m}-${last}`}).isr_quincenal,1333.65);
 bad(()=>box.isrQCalcular({...input,desde:'2026-10-01',hasta:'2026-10-15'}),/segunda/);
 bad(()=>box.isrQCalcular({...input,desde:'2026-02-16',hasta:'2026-02-29'}),/quincena|fiscales/);
 bad(()=>box.isrQCalcular({...input,desde:'2027-01-16',hasta:'2027-01-31'}),/2026/);
 for(const key of ['gravable_acumulado','gravable_actual','impuesto_local','isr_acumulado','isr_ordinario','dias_subsidio'])for(const value of [null,'',NaN,Infinity,-1])bad(()=>box.isrQCalcular({...input,[key]:value}),/inválid|Falta|Revisa/);
 bad(()=>box.isrQCalcular({...input,dias_subsidio:31}),/Revisa/);
 bad(()=>box.isrQCalcular({...input,impuesto_local:1001}),/Revisa/);
 const low=box.isrQCalcular({...input,gravable_acumulado:5000,gravable_actual:5000,isr_acumulado:80});eq(low.subsidio_mensual,535.65);
 eq(box.isrQCalcular({...input,gravable_acumulado:0,gravable_actual:0,isr_acumulado:0,isr_ordinario:0}).isr_quincenal,0);
 const row={w:{id:'FICTICIO',no_trab:1,obra_id:'OBRA',periodo_pago:'QUINCENAL'},fin:false,sueldo:10000,prevision:2000,incidencias:400,creditos:500,otras:50,costo:9600,neto:11050,items:[]};
 const source={...input,id:'FUENTE',revision:1};
 const f=box.isrQAplicarFila(row,source);eq(f.sueldo,9666.35);eq(f.prevision,2333.65);eq(f.neto,row.neto);eq([f.incidencias,f.creditos,f.otras],[400,500,50]);eq(row.sueldo,10000);
 eq(box.isrQAplicarFila(f,source),f);bad(()=>box.isrQAplicarFila(f,{...source,id:'OTRA'}),/otro ajuste/);
 const down=box.isrQAplicarFila(row,{...source,isr_ordinario:1500});eq(down.prevision,1833.65);eq(down.sueldo,10166.35);eq(down.neto,row.neto);
 const interna=box.isrQAplicarFila({...row,prevision:0,neto:9050},{...source,prevision_referencia:2000});eq(interna.neto,11050);eq(interna.prevision,2333.65);eq(interna.isr_mensual.prevision_origen,'CONTROL_INTERNO_QUINCENAL');
 // Sin previsión que compense, o si no alcanza, el neto refleja el ISR correcto en vez de detener la nómina.
 const sinPrev=box.isrQAplicarFila({...row,prevision:0,neto:9050},source);eq([sinPrev.sueldo,sinPrev.prevision,sinPrev.neto,sinPrev.isr_mensual.compensar_prevision],[9666.35,0,8716.35,false]);
 for(const [k,re]of[['prevision_reservada',/tu cuenta no puede ver/],['prevision_descuadre',/control interno salarial/]])bad(()=>box.isrQAplicarFila({...row,prevision:0,neto:9050},{...source,[k]:true}),re);
 bad(()=>box.isrQAplicarFila({...row,sueldo:300,incidencias:0,prevision:0,neto:0},source),/insuficiente/);
 const sinComp=box.isrQAplicarFila({...row,prevision:0,neto:9050},{...source,compensar_prevision:false,confirmar_sin_compensacion:true});
 eq(sinComp.prevision,0);eq(sinComp.neto,8716.35);eq(sinComp.isr_mensual.compensar_prevision,false);
 const poca=box.isrQAplicarFila({...row,prevision:10,neto:9060},{...source,isr_ordinario:1500});eq([poca.sueldo,poca.prevision,poca.neto],[10166.35,0,9216.35]);
 const favor=box.isrQAplicarFila(row,{...source,isr_acumulado:9999});eq([favor.isr_mensual.isr_quincenal,favor.isr_mensual.saldo_favor,favor.sueldo,favor.prevision,favor.neto],[0,7615.35,11000,1000,row.neto]);
 eq(box.isrQAplicarFila({...row,fin:true},source),{...row,fin:true});
 let calls=0;box.sb={rpc:async()=>{calls++;return {data:{filas:[{...source,trabajador_id:'FICTICIO',vigente:true}]}};}};
 const model={filas:[row],items:[],sem:'S30',costo:9600,neto:11050};
 const out=await box.isrQAplicarModelo(model);eq(out.filas[0].neto,11050);eq(calls,1);
 box.sb.rpc=async()=>({data:{filas:[]}});await assert.rejects(box.isrQAplicarModelo(model),/falta un ajuste ISR mensual vigente/);checks++;
 box.sb.rpc=async()=>({data:{filas:[{...source,trabajador_id:'FICTICIO',vigente:false}]}});await assert.rejects(box.isrQAplicarModelo(model),/vigente/);checks++;
 const weekly={...model,filas:[{...row,w:{...row.w,periodo_pago:'SEMANAL'}}]};eq(await box.isrQAplicarModelo(weekly),weekly);
 box.rangoRetencion=()=>['2026-10-01','2026-10-15'];eq(await box.isrQAplicarModelo(model),model);
 // Barrido de regresión semanal: el motor original conserva toda su salida.
 for(const sd of [315.04,329,362,500,1000,3500])for(let faltas=0;faltas<=7;faltas++)for(const incapacidadIMSS of [0,1,7]){
  const w={sd,sdi:sd*1.0493,periodo_pago:'SEMANAL'},opts={faltas,incapacidadIMSS,premios:123.45};
  eq(box.nominaQuincenalAjustada(w,opts,null),box.nominaPeriodo(w,opts));
 }
 const q={obra_id:'OBRA',sd:600,sdi:630,periodo_pago:'QUINCENAL'},base=box.nominaPeriodo(q,{}),coherente={...input,gravable_actual:base.bruto},ajuste=box.isrQCalcular(coherente),adjusted=box.nominaQuincenalAjustada(q,{},coherente);
 eq(adjusted.isr,ajuste.isr_quincenal);eq(adjusted.neto,box.redondearCentavos(base.neto+base.isr-ajuste.isr_quincenal));eq(adjusted.imssObr,base.imssObr);
 bad(()=>box.nominaQuincenalAjustada(q,{},input),/base quincenal/);
 console.log('PASS ISR quincenal: '+checks+' comprobaciones de cálculo, fechas, compensación, fuentes, quincena y regresión semanal.');
})().catch(e=>{console.error(e);process.exitCode=1;});
