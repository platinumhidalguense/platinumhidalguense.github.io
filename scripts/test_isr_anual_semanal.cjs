// 29/12/2026. Ajuste anual de ISR en la última nómina semanal y mes de 30.4 días por centro. Personas ficticias; servidor simulado; sin red.
// Los importes se comparan con una cuenta escrita aparte.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),S=require('./soporte_isr_anual_semanal.cjs');
const {J,O}=S;let n=0;const eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;},falla=(f,r,m)=>{assert.throws(f,r,m);n++;},rechaza=async(p,r,m)=>{await assert.rejects(p,r,m);n++;};
const c2=x=>Math.round((x+1e-9)*100)/100,B=S.crear(),B0=S.crear({diasMes:null}),M=B.FISC('2026-12-30').tarifa,A=B.FISC('2026-12-30',true).tarifa_anual;
/* ---------- Motor: mes de 30.4 días sólo en el centro que lo tiene ---------- */
const manual=(w,dias,falta=0)=>{const pag=dias-falta*7/6,bruto=c2(w.sd*pag),k=dias/30.4,imss=c2(c2((Math.max(0,w.sdi-3*117.31)*.004+w.sdi*.02375)*1e4)/1e4*pag),t=M.filter(r=>bruto/k>=r[0]).at(-1),isr=(t[2]+(bruto/k-t[0])*t[3]/100)*k,sub=bruto/k<=11492.66?Math.min(isr,535.65*k):0;return {bruto,imss,isr:c2(isr-sub),neto:c2(bruto-c2(isr-sub)-imss)};};
for(const sd of [315.04,329,352.5,376,410.74,450,524.66,671,1200])for(const dias of [7,4])for(const falta of [0,1,2]){
 const w=S.persona(1,sd),op={faltas:falta,dias,fecha:'2026-12-30',...(dias===4?{parametros:S.PERIODO.parametros}:{})},a=B.nominaSemanal(w,op),m=manual(w,dias,falta);
 ok(['bruto','imssObr','isr','neto'].every((k,i)=>Math.abs(a[k]-m[['bruto','imss','isr','neto'][i]])<=.0101),`30.4: SD ${sd}, ${dias} días, ${falta} faltas ${JSON.stringify([a,m])}`);eq([a.neto,a.isr],[c2(a.bruto-a.isr-a.imssObr),c2(a.isrBruto-a.subsidio)],'cuadra');
 const otro={...w,obra_id:'otro'};eq(B.nominaSemanal(otro,op),B0.nominaSemanal(otro,op),'los demás centros no cambian');ok(Math.abs(a.neto-B0.nominaSemanal(w,op).neto)<1.5,'la diferencia es de centavos');}
eq([B.perfilNominaSemanal({obra_id:O}),B.perfilNominaSemanal({obra_id:'x'}),B0.perfilNominaSemanal({obra_id:O})],[{dias_mes:30.4},{dias_mes:null},{dias_mes:null}]);
// Rige desde su fecha: una semana ya pagada, y una falta guardada entonces, conservan su importe.
{const w=S.persona(1,376),x={...w,obra_id:'otro'};for(const f of ['2026-12-11','2026-12-27'])eq(B.nominaSemanal(w,{fecha:f,faltas:1}),B0.nominaSemanal(w,{fecha:f,faltas:1}),'antes de su fecha no cambia');ok(B.nominaSemanal(w,{fecha:'2026-12-28'}).isr!==B0.nominaSemanal(w,{fecha:'2026-12-28'}).isr);
 w.sal_semanal=B.nominaSemanal(w,{fecha:'2026-12-18'}).neto;const c={fecha_pago:'2026-12-18',dias:7},d={id:'d',trabajador_id:w.id,obra_id:O,activo:true,tipo:'FALTA',semana:'S21',monto:B0.descuentoFaltasNOI(w,1,0,7,0,c).monto,ajustes_semana:{_calculo_incidencia:{modo:'AUTOMATICO',faltas:1,incapacidad_imss:0,premios:0}}};
 const real=B.contextoIncidenciaNomina;B.contextoIncidenciaNomina=()=>c;eq(B.incAuditarCalculoGuardado(d,w).desactualizado,false,'la falta de una semana pagada sigue vigente');c.fecha_pago='2027-01-08';eq(B.incAuditarCalculoGuardado({...d,monto:B0.descuentoFaltasNOI(w,1,0,7,0,{fecha_pago:'2026-12-30',dias:7}).monto},w).desactualizado,true);B.contextoIncidenciaNomina=real;}
// Horas extra (código real) y aguinaldo gravado parten del mismo ISR que la nómina, con el mes de cada centro.
for(const Q of [B,B0]){vm.runInContext(fs.readFileSync('frontend/modulos/72-aguinaldo-nucleo.js','utf8'),Q);const w=S.persona(2,400.25),N=Q.nominaSemanal(w,{dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30'}),e=Q.jornadaIsrDe({w},'S23'),dm=Q.perfilNominaSemanal(w,'2026-12-30').dias_mes,f=Q.FISC('2026-12-30');
 eq(e.isr(0).isr,N.isr,'horas extra: con gravado 0 da el ISR de la nómina');const g=300,motor=b=>Q.isrOrdinarioSemanal(b,4,f,{diasMes:dm}),a=Q.PLATINUM_AGUINALDO.isrArt96Semanal({bruto_ordinario:N.bruto,dias:4,gravado:g,motor},f,Q.isrPeriodo);eq([a.isr_ordinario,a.isr_con_aguinaldo],[N.isr,e.isr(g).isr],'aguinaldo gravado: igual que horas extra');}
{const t=fs.readFileSync('frontend/modulos/74-aguinaldo-corrida.js','utf8');ok(/motor:b=>isrOrdinarioSemanal\(b,c\?\.dias\|\|7,fis,\{diasMes,sinSubsidio/.test(t));}
for(const v of [0,29,45,'x',null]){B.CFGEMP.motores_nomina.SEMANAL.por_obra.y={dias_mes:v};eq(B.perfilNominaSemanal({obra_id:'y'}),{dias_mes:null},'un dato fuera de rango no se usa');}

/* ---------- Personas y archivo ---------- */
const neto7=w=>B.nominaSemanal(w,{fecha:'2026-12-30'}).neto,P=(k,sd,x)=>{const w=S.persona(k,sd,x);w.sal_semanal??=neto7(w);return w;};
const gente=()=>[P(1,376),P(2,352.5),P(3,410.74),P(4,329),P(5,376),P(6,376),P(7,450,{periodo_pago:'QUINCENAL',sal_semanal:6000})];
const bruto4=w=>B.nominaSemanal(w,{dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30'}).bruto,nombre=w=>B.fullName(w);
// Acumulados con esta nómina incluida; el 4 ya tiene retenido de más.
const ACUM={1:[139800.35,5867.4819,4900.12],2:[126340.2,5867.4819,3500.4],3:[152700,2100,9800.55],4:[118000.75,5867.48,3000]};
const datos=(w,tarifa=A)=>{const [total,subsidio,retenido]=ACUM[w.no_trab];return [w.no_trab,nombre(w),w.sd,total,subsidio,retenido,S.noi(tarifa,{total,subsidio,retenido})];};
let filas=[],saldos=[];const srv=(ultima=S.ULTIMA)=>async(f,p)=>{if(f==='control_isr_saldo_favor'){assert.equal(p.p_accion,'LEER');return Array.isArray(saldos)?{data:{ejercicio:p.p_datos.ejercicio,filas:J(saldos)},error:null}:{data:null,error:{message:saldos}};}assert.equal(f,'control_isr_anual_semanal');rpcs.push(J([p.p_accion,p.p_datos]));if(fallo)return {data:null,error:{message:fallo}};
 if(p.p_accion==='LEER')return {data:{ejercicio:p.p_datos.ejercicio,ultima,filas:J(filas)},error:null};
 if(p.p_accion==='QUITAR'){filas=filas.filter(x=>x.trabajador_id!==p.p_datos.trabajador_id);return {data:{quitado:true},error:null};}
 filas=[...filas.filter(x=>!p.p_datos.filas.some(y=>y.trabajador_id===x.trabajador_id)),...p.p_datos.filas.map(({trabajador_id,...entradas})=>({id:'r'+entradas.no_trab,trabajador_id,no_trab:entradas.no_trab,desde:ultima.desde,hasta:ultima.hasta,vigente:true,revision:1,archivo_nombre:p.p_datos.archivo_nombre,archivo_sha256:p.p_datos.archivo_sha256,entradas:J(entradas)}))];return {data:{guardados:p.p_datos.filas.length},error:null};};
let rpcs=[],fallo=null;B.sb={rpc:srv()};
const modelo=(ws,desc=[])=>{B.WORKERS=ws;B.DESC=desc;return B.proyModelo(ws.filter(w=>w.periodo_pago!=='QUINCENAL'),[],'S23',[]);};
const DATA=()=>({ejercicio:2026,ultima:S.ULTIMA,filas:J(filas)});

(async()=>{
 const W=gente(),w=k=>W.find(x=>x.no_trab===k);
 /* ---------- Lectura del archivo ---------- */
 const d=B.isrALeerLibro(S.libro([1,2,3,4].map(k=>datos(w(k)))));eq([d.desde,d.hasta,d.filas.length],['2026-12-28','2026-12-31',4]);
 eq(d.filas[0],{fila:9,no_trab:1,nombre:nombre(w(1)),sd:376,gravable_total:139800.35,impuesto_local:0,subsidio_acumulado:5867.4819,isr_acumulado:4900.12,isr_noi_raw:S.noi(A,{total:139800.35,subsidio:5867.4819,retenido:4900.12}).isr,tabla:{limite:86022.11,tasa:A.find(t=>t[0]===86022.12)[3]/100,cuota:A.find(t=>t[0]===86022.12)[2]}},'columnas');
 ok(d.filas[3].isr_noi_raw<0,'NOI puede traer un ISR negativo');
 for(const [op,rx] of [[{tipo:'Mensual'},/tipo de cálculo Anual/],[{periodo:'Del 16/Dic/26 al 31/Dic/26'},/quincena/],[{periodo:'sin fechas'},/de qué nómina/],[{factor:'1.013889'},/otro factor anual/],[{alterar:r=>{r[7][19]='Otra cosa';}},/columnas/],[{alterar:r=>{r[8][24]='';}},/ISR del periodo en la fila 9/],[{alterar:r=>{r[9][0]=r[8][0];}},/repetidos/],[{alterar:r=>r.splice(8)},/no trae trabajadores/],[{alterar:r=>{r[4][0]='x';}},/no es un «Desglose/]])falla(()=>B.isrALeerLibro(S.libro([datos(w(1)),datos(w(2))],op)),rx,JSON.stringify(op));
 assert.throws(()=>B.isrQLeerLibro(S.libro([datos(w(1))])),/Ajuste anual de ISR semanal/);n++;

 /* ---------- Propuesta con la tarifa oficial en NOI ---------- */
 let p=B.isrAProponer(d,DATA(),modelo(W));eq([p.filas.length,p.omitidas,p.tabla,p.faltan.map(f=>f.w.no_trab)],[4,[],false,[5,6]]);
 for(const x of p.filas){const [t,s,r]=ACUM[x.entrada.no_trab],q=S.noi(A,{total:t,subsidio:s,retenido:r}).isr,f=x.fila,a=f.isr_anual,wk=w(x.entrada.no_trab),N=B.nominaSemanal(wk,{dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30'});
  eq([a.isr_periodo,a.saldo_favor,a.isr_ordinario,a.gravable_actual],[c2(Math.max(0,q)),c2(Math.max(0,-q)),N.isr,N.bruto],'ISR de #'+wk.no_trab);eq(f.neto,c2(N.bruto-N.imssObr-c2(Math.max(0,q))),'el neto es bruto − IMSS − ISR anual');eq([f.sueldo,f.costo],[f.neto,f.neto]);eq(x.entrada.gravable_acumulado,c2(t-N.bruto),'el acumulado se guarda sin esta nómina');}
 ok(p.filas[3].fila.neto>p.filas[3].fila.isr_anual.neto_sin_ajuste&&/saldo a favor/.test(p.filas[3].notas.join()),'a quien ya se le retuvo de más no se le retiene ISR en esta nómina');
 ok(/mismo ISR en NOI y en la tarifa oficial/.test(B.isrAVistaPropuesta({...p,archivo_nombre:'x.xls'})));

 /* ---------- NOI con la tarifa anual sin actualizar ---------- */
 const V=S.vencida(A);p=B.isrAProponer(B.isrALeerLibro(S.libro([1,2,3,4].map(k=>datos(w(k),V)))),DATA(),modelo(W));eq([p.filas.length,p.omitidas,p.tabla],[4,[],true]);
 for(const x of p.filas){const [t,s,r]=ACUM[x.entrada.no_trab];eq(x.fila.isr_anual.isr_periodo,c2(Math.max(0,S.noi(A,{total:t,subsidio:s,retenido:r}).isr)),'manda la tarifa oficial');ok(x.entrada.tabla_noi&&x.noi>x.fila.isr_anual.isr_periodo);}
 {const h=B.isrAVistaPropuesta({...p,archivo_nombre:'<b>x</b>.xls'}),dif=c2(p.filas.reduce((s,x)=>s+x.noi-x.fila.isr_anual.isr_periodo,0));ok(/no es la de 2026/.test(h)&&h.includes('$'+B.money(dif)+' de más'),'explica cuánto retiene de más');ok(!h.includes('<b>x</b>')&&/con la tarifa de 2026<\/button>/.test(h));}
 // Un ISR que no sale ni con la tarifa del archivo no se guarda.
 {const x=datos(w(1),V);x[6]={...x[6],isr:x[6].isr+5};const y=datos(w(2));y[6]={...y[6],isr:y[6].isr+.5};const q=B.isrAProponer(B.isrALeerLibro(S.libro([x,y])),DATA(),modelo(W));eq(q.filas.length,0);ok(q.omitidas.every(o=>/NOI retiene/.test(o.motivo)));}
 // Identidad: número, nombre, salario, quincenal y archivo de otra nómina.
 {const x=datos(w(1));x[2]=380;const y=datos(w(2));y[1]='OTRA PERSONA';const z=[7,nombre(w(7)),450,139800,0,1,S.noi(A,{total:139800,subsidio:0,retenido:1})],q=B.isrAProponer(B.isrALeerLibro(S.libro([x,y,z])),DATA(),modelo(W));eq(q.filas.length,0);ok(/salario diario/.test(q.omitidas[0].motivo)&&/número y nombre/.test(q.omitidas[1].motivo)&&/número y nombre/.test(q.omitidas[2].motivo));}
 falla(()=>B.isrAProponer(B.isrALeerLibro(S.libro([datos(w(1))],{periodo:'Del 21/Dic/26 al 27/Dic/26'})),DATA(),modelo(W)),/la última del año en este centro es del 28\/12\/2026 al 31\/12\/2026/);
 // Días propios de una persona (Parámetros de nómina): vale el desglose de su grupo, no el del centro; los demás, al revés.
 {const suyo={...S.PERIODO,hasta:'2027-01-03',parametros:{...S.PERIODO.parametros,dias_pago:7}},P=B.PLATINUM_PERIODOS;B.PLATINUM_PERIODOS={...P,propio:(o,id,q)=>id===w(1).id&&(q.semana===23||q.desde===suyo.desde&&q.hasta===suyo.hasta)?suyo:null};
  try{const de=periodo=>B.isrAProponer(B.isrALeerLibro(S.libro([datos(w(1)),datos(w(2))],periodo?{periodo}:{})),DATA(),modelo(W)),grupo=de('Del 28/Dic/26 al 03/Ene/27'),centro=de();
   eq([grupo.filas.map(x=>x.entrada.no_trab),centro.filas.map(x=>x.entrada.no_trab)],[[1],[2]],'cada quien con el desglose de sus días');ok(/es del 28\/12\/2026 al 03\/01\/2027 y su nómina es del 28\/12\/2026 al 31\/12\/2026/.test(grupo.omitidas[0].motivo)&&/es del 28\/12\/2026 al 31\/12\/2026 y su nómina es del 28\/12\/2026 al 03\/01\/2027/.test(centro.omitidas[0].motivo),JSON.stringify([grupo.omitidas,centro.omitidas]));
   eq(grupo.filas[0].entrada.gravable_acumulado,c2(ACUM[1][0]-B.nominaSemanal(w(1),{dias:7,parametros:{...S.PERIODO.parametros,dias_pago:7},fecha:'2026-12-30'}).bruto),'se le restan sus siete días');falla(()=>de('Del 21/Dic/26 al 27/Dic/26'),/la última del año/);}finally{B.PLATINUM_PERIODOS=P;}}

 /* ---------- Aplicación a la proyección ---------- */
 const guardar=q=>{filas=q.filas.map(({entrada:{trabajador_id,...entradas}})=>({id:'r'+entradas.no_trab,trabajador_id,no_trab:entradas.no_trab,desde:S.ULTIMA.desde,hasta:S.ULTIMA.hasta,vigente:true,revision:1,entradas:J(entradas)}));};guardar(p);
 let m=await B.isrAplicarAjustes(modelo(W));eq(m.filas.map(f=>f.neto),modelo(W).filas.map(f=>p.filas.find(x=>x.entrada.no_trab===f.w.no_trab)?.fila.neto??f.neto),'la proyección da lo mismo que la vista previa');
 eq([m.neto,m.costo],[c2(m.filas.reduce((s,f)=>s+f.neto,0)),c2(m.filas.reduce((s,f)=>s+f.costo,0))]);ok(m.filas.filter(f=>f.isr_anual).length===4&&!m.isr_anual_periodo&&!m.isr_pendientes);ok(m.filas[0].isr_anual.fuente_id==='r1'&&m.filas[0].isr_anual.revision===1);
 {const h=B.isrAVistaResumen(m);ok(/4 personas/.test(h)&&/otra tarifa anual/.test(h)&&/saldo a favor/.test(h)&&!/data-isra-sin/.test(h));}
 // Con previsión no se compensa: el ISR lo paga la persona.
 B.DIFS=[{trabajador_id:w(1).id,obra_id:O,semana:23,monto:900,activo:true}];m=await B.isrAplicarAjustes(modelo(W));eq(m.filas[0].neto,c2(p.filas[0].fila.neto+m.filas[0].prevision),'la previsión no absorbe el ISR anual');B.DIFS=[];
 // Falta capturada después de importar: el gravable y el ISR se recalculan.
 for(const faltas of [1,2,4]){const op={dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30'},N=B.nominaSemanal(w(1),op),F=B.nominaSemanal(w(1),{...op,faltas}),desc=[{id:'d',trabajador_id:w(1).id,obra_id:O,tipo:'FALTA',monto:c2(N.neto-F.neto),semana:'S23',activo:true,ajustes_semana:{},excepciones:{}}];
  m=await B.isrAplicarAjustes(modelo(W,desc));const f=m.filas[0],a=f.isr_anual;
  if(F.neto<=0){eq([a.sin_pago,f.neto],[true,0]);continue;}
  ok(a.notas.some(t=>/cambió después de importar.*impórtalo otra vez/.test(t)),'avisa por si NOI ya traía la falta');
  const [t,s,r]=ACUM[1],q=c2(Math.max(0,S.noi(A,{total:c2(t-N.bruto+F.bruto),subsidio:s,retenido:r}).isr));eq([a.gravable_actual,a.isr_ordinario,a.isr_periodo,a.ausencias],[F.bruto,F.isr,q,true],faltas+' faltas');eq(f.neto,c2(F.bruto-F.imssObr-q),'neto con falta');}
 ok((await B.isrAplicarAjustes(modelo(W))).filas.every(f=>!(f.isr_anual?.notas||[]).some(t=>/después de importar/.test(t))),'sin cambios no hay aviso');
 // Quien tiene capturados los cuatro días como falta: se avisa que NOI debe traerlos, y el ejemplo de la tarifa vencida es de alguien que sí cobra.
 {const N=B.nominaSemanal(w(1),{dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30'}),desc=[{id:'d',trabajador_id:w(1).id,obra_id:O,tipo:'FALTA',monto:N.neto,semana:'S23',activo:true,ajustes_semana:{},excepciones:{}}],q=k=>B.isrAProponer(B.isrALeerLibro(S.libro(k.map(x=>datos(w(x),V)))),DATA(),modelo(W,desc)),uno=q([1]),dos=q([1,2]);
  ok(uno.filas[0].fila.isr_anual.sin_pago&&uno.filas[0].notas.some(t=>/confirma que NOI ya los traía/.test(t)),'aviso con 4 faltas');for(const [p2,rx] of [[uno,/no es la de 2026\.<\/b> Con la suya/],[dos,/Por ejemplo, en #2 /]]){const h=B.isrAVistaPropuesta(p2,'x.xls');ok(rx.test(h)&&!/NaN/.test(h),h.slice(0,500));}}
 // Descuento que no es de días completos: gravable que deja ese neto.
 {const m2=await B.isrAplicarAjustes(modelo(W,[{id:'d',trabajador_id:w(1).id,obra_id:O,tipo:'INCIDENCIA',monto:123.45,semana:'S23',activo:true,ajustes_semana:{},excepciones:{}}])),f=m2.filas[0],a=f.isr_anual,x={...w(1)};
  ok(a.notas.some(t=>/no corresponde a días completos/.test(t)));const imss=B.nominaSemanal(x,{}).obrDia/x.sd;ok(Math.abs(a.gravable_actual*(1-imss)-a.isr_ordinario-(a.sueldo_sin_ajuste-123.45))<.02,'reproduce el neto pagado');ok(f.neto>0);}
 // No alcanza: se detiene y nombra a la persona; en la vista previa queda pendiente.
 filas[1].entradas.isr_acumulado=1000;await rechaza(B.isrAplicarAjustes(modelo(W)),/#2 .*no le alcanza.*Ajuste anual de ISR semanal/);
 m=await B.isrAplicarAjustes(modelo(W),{reunir:true,vista:true});eq(m.isr_pendientes.map(x=>[x.id,x.anual]),[[w(2).id,true]]);ok(/Falta resolver/.test(B.isrAVistaPendientes(m))&&B.isrQVistaPendientes(m)==='','no se confunde con el ISR mensual');guardar(p);
 filas[0].vigente=false;await rechaza(B.isrAplicarAjustes(modelo(W)),/impórtalo otra vez/,'cambiaron los días de la nómina');guardar(p);
 // Nadie importado: todo igual, con el aviso para importarlo.
 filas=[];m=await B.isrAplicarAjustes(modelo(W),{reunir:true,vista:true});eq(m.filas.map(f=>f.neto),modelo(W).filas.map(f=>f.neto));ok(/data-isra-sin/.test(B.isrAVistaResumen(m)));B.puedeEditarTrabajador=()=>false;eq(B.isrAVistaResumen(m),'');B.puedeEditarTrabajador=()=>true;
 fallo='sin conexión';await rechaza(B.isrAplicarAjustes(modelo(W)),/No se pudo comprobar el ajuste anual/,'sin respuesta no sale con el ISR normal');fallo=null;
 // Otra semana del año: ni siquiera se consulta.
 {const X=S.crear({periodo:{semana:22,numero_noi:53,desde:'2026-12-14',hasta:'2026-12-20',fecha_pago:'2026-12-18'}});X.sb={rpc:async()=>{throw Error('no debía consultarse');}};const ws=gente().slice(0,2);X.WORKERS=ws;const m0=X.proyModelo(ws,[],'S22',[]);eq((await X.isrAplicarAjustes(m0)).neto,m0.neto);}
 // La última del año del centro es otra (la del 28 se paga en enero): no se ajusta aquí.
 {const g=B.sb.rpc;B.sb.rpc=srv({...S.ULTIMA,semana:22,desde:'2026-12-21',hasta:'2026-12-27'});guardar(p);m=await B.isrAplicarAjustes(modelo(W));ok(m.filas.every(f=>!f.isr_anual));B.sb.rpc=g;}

 /* ---------- Excel ---------- */
 guardar(p);m=await B.isrAplicarAjustes(modelo(W));let hoja=null;B.buildSheet=rows=>{hoja=J(rows);return {};};B.isrAHoja(m);eq([hoja.length,hoja[1].length],[6,13]);eq([hoja[2][7],hoja[2][11]],[m.filas[0].isr_anual.isr_periodo,m.filas[0].neto]);eq(B.isrAHoja(modelo(W)),null);

 /* ---------- Pantalla ---------- */
 filas=[];B.WORKERS=W;B.pyCandidatos=()=>({act:W.filter(x=>x.periodo_pago!=='QUINCENAL'),fins:[]});await B.openISRAnualSemanal();const doc=B.documento,out=()=>doc.getElementById('ia-out').innerHTML,txt=()=>doc.getElementById('ia-out').textContent.replace(/\s+/g,' ');
 ok(/NOI 54/.test(txt())&&/ninguna con ajuste anual/.test(txt()));eq(rpcs.at(-1)[1],{obra_id:O,ejercicio:2026});
 const archivo=async wb=>{const e=doc.getElementById('ia-file');Object.defineProperty(e,'files',{configurable:true,value:[{name:'DESGLOSE.xls',arrayBuffer:async()=>S.libro.bytes(wb)}]});await B.isrALeerArchivo();};
 S.libro.bytes=wb=>{const b=B.XLSX.write(wb,{type:'buffer',bookType:'xlsx'});return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
 await archivo(S.libro([1,2,3,4].map(k=>datos(w(k),V))));ok(/data-isra-tabla/.test(out())&&/Guardar el ajuste de 4 personas con la tarifa de 2026/.test(txt()),txt().slice(0,300));ok(/No vienen en el archivo.*#5 .*#6 /.test(txt()));
 rpcs=[];await B.isrAConfirmar({});eq(rpcs[0][0],'GUARDAR');eq([rpcs[0][1].tarifa_oficial,rpcs[0][1].confirmado,rpcs[0][1].desde,rpcs[0][1].hasta,rpcs[0][1].filas.length],[true,true,'2026-12-28','2026-12-31',4]);ok(!('neto' in rpcs[0][1].filas[0]),'sólo viajan los datos del archivo');
 ok(/4 de 6 con ajuste anual/.test(txt())&&/Quitar/.test(txt()));await B.isrAQuitar({},w(2).id);ok(/3 de 6 con ajuste anual/.test(txt()));
 // Importar un archivo con menos personas conserva a las demás y lo dice.
 await archivo(S.libro([datos(w(1))]));ok(/Conservan el ajuste guardado antes: #3, #4/.test(txt())&&/Guardar el ajuste de 1 persona(?! con)/.test(txt()),txt().slice(-600));
 await archivo(S.libro([datos(w(1))],{tipo:'Mensual'}));ok(/tipo de cálculo Anual/.test(txt()));
 // Sólo lectura: ve, no importa ni quita.
 B.puedeEditarTrabajador=()=>false;await B.openISRAnualSemanal();ok(!doc.getElementById('ia-file')&&!/Quitar/.test(txt())&&/3 de 6/.test(txt()));B.puedeEditarTrabajador=()=>true;
 // Nombres con marcas de HTML.
 ok(!/Saldos a favor/.test(txt()));saldos=[{trabajador_id:w(4).id,no_trab:4,estatus:'ACTIVO',saldo:195.99,hasta:'2026-12-31',origen:'ARCHIVO',compensado:[]}];await B.openISRAnualSemanal();ok(/Saldos a favor por compensar.*#?4.*195\.99/.test(txt())&&/3 de 6/.test(txt()),txt());saldos='sin conexión';await B.openISRAnualSemanal();ok(/No se pudo comprobar el saldo a favor de ISR: sin conexión/.test(txt())&&/3 de 6/.test(txt()),'la pantalla sigue sirviendo');saldos=[];
 /* La fotografía de esa nómina dejó otro saldo: el renglón aclara cuál se compensa. */
 {const g=saldos,s={trabajador_id:w(4).id,no_trab:4,estatus:'ACTIVO',saldo:123.45,hasta:'2026-12-31',origen:'NOMINA',compensado:[]},a={hasta:'2026-12-31',saldo_favor:195.99,notas:['ya se le retuvo de más en el año: x','otra']},m={filas:[{w:w(4),isr_anual:a},{w:w(1),isr_anual:a},{w:w(2)}]},notas=d=>B.isrSNotasFotografia(m,d).filas.map(f=>f.isr_anual?.notas||null);
  eq(notas({filas:[s]}),[['otra','este renglón es con los datos de hoy; el saldo a favor que se compensa es el de la fotografía de esa nómina: $123.45'],a.notas,null]);for(const x of [{...s,saldo:195.99},{...s,origen:'ARCHIVO'},{...s,hasta:'2026-12-27'}])eq(notas({filas:[x]}),[a.notas,a.notas,null]);eq([notas(null),notas({error:1})],[[a.notas,a.notas,null],[a.notas,a.notas,null]]);saldos=g;}
 /* Una falta guardada con otro salario sólo detiene a esa persona: las demás y la tabla de saldos se siguen viendo. */
 {const g=B.DESC,s=saldos;saldos=[{trabajador_id:w(4).id,no_trab:4,estatus:'ACTIVO',saldo:195.99,hasta:'2026-12-31',origen:'ARCHIVO',compensado:[]}];B.DESC=[{id:'v',trabajador_id:w(2).id,obra_id:O,activo:true,tipo:'FALTA',semana:'S23',monto:1,ajustes_semana:{_periodo_nomina:{desde:'2026-12-28',hasta:'2026-12-31'},_calculo_incidencia:{modo:'AUTOMATICO',faltas:1,incapacidad_imss:0,premios:0}},excepciones:{}}];
  await B.openISRAnualSemanal();const t=txt();ok(/incidencia automática guardada \$1\.00/.test(t)&&/Saldos a favor por compensar/.test(t)&&/de 6/.test(t),t);eq(B._ISRA.modelo.filas.length,5);eq(B._ISRA.modelo.sin_calcular.map(x=>x.w.no_trab),[2]);
  const q=B.isrAProponer(B.isrALeerLibro(S.libro([datos(w(1)),datos(w(2))])),DATA(),B._ISRA.modelo);eq(q.filas.map(f=>f.entrada.no_trab),[1]);ok(/incidencia automática guardada/.test(q.omitidas[0].motivo));B.DESC=g;saldos=s;}
 /* Desglose corregido después de un aumento: el gravable es el del salario de entonces con las faltas de hoy, capturadas con uno u otro importe. */
 for(const [antes,hoy] of [[376,410],[334.97,360],[524.66,560]])for(const faltas of [0,1,2])for(const con of [antes,hoy]){
  const op={dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30'},viejo=S.persona(8,antes),x=S.persona(8,hoy),N=(p,k)=>B.nominaSemanal(p,{...op,faltas:k});for(const p of [viejo,x])p.sal_semanal=B.nominaSemanal(p,{fecha:'2026-12-30'}).neto;const c=con===antes?viejo:x,monto=c2(N(c,0).neto-N(c,faltas).neto);
  const g=B.DESC,W0=B.WORKERS;B.WORKERS=[x];const f=B.proyModelo([x],[],'S23',[]).filas[0],z=B.isrAGravableDeEntonces({...f,incidencias:monto},B.isrAPeriodo(x,'S23'),'S23',antes);eq([z.gravable,!!z.ausencias],[N(viejo,faltas).bruto,faltas>0],[antes,hoy,faltas,con].join());B.DESC=g;B.WORKERS=W0;}
 /* Lo que ya se pagó se conserva si con el ajuste importado otra vez su ISR es el mismo; si no, no. */
 {const e={gravable_acumulado:116660.87,subsidio_acumulado:5867.48,isr_acumulado:0,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'},anual=(isr,act,revision,id='f')=>({fuente_id:id,revision,archivo_nombre:'r'+revision,fecha_pago:'2026-12-30',gravable_actual:act,isr_ordinario:1,delta_isr:-1,notas:[],...B.isrACalcular({...e,isr_acumulado:isr},act,'2026-12-30')}),isr0=B.isrACalcular(e,1339.88,'2026-12-30').isr_anual,p={isr_anual:anual(c2(isr0+195.99),1339.88,1)};
  let z=B.isrAConservable(p,{isr_anual:anual(c2(isr0+149.99),1406.88,2,'g')});eq([z.isr_periodo,z.saldo_favor,z.gravable_actual,z.revision,z.fuente_id,z.archivo_nombre],[0,149.99,1339.88,2,'g','r2']);ok(/saldo a favor de \$149\.99/.test(z.notas[0]));
  eq(B.isrAConservable(p,{isr_anual:anual(c2(isr0-20),1406.88,2)}),null,'su ISR cambió');for(const x of [{},{isr_anual:{...p.isr_anual,sin_pago:true}},{isr_anual:{...p.isr_anual,metodo:'MES_SEMANAL'}}])eq([B.isrAConservable(p,x),B.isrAConservable(x,p)],[null,null]);}
 w(5).nombres='<img src=x>';await B.openISRAnualSemanal();ok(!/<img/.test(out()));
 eq(['2026-12-29','2027-01-04','2027-08-01'].map(B.isrAEjercicio),[2026,2026,2027],'en enero todavía se trabaja la última nómina del año anterior');

 /* ---------- Conexiones ---------- */
 const src=f=>fs.readFileSync('frontend/modulos/'+f,'utf8');for(const [f,k] of [['10-proyeccion-nomina.js',1],['13-control-salarial-diferenciales.js',2],['38-adaptadores-arranque.js',1],['39-rrhh-adaptadores.js',1]]){const s=src(f);eq((s.match(/await isrAplicarAjustes\(/g)||[]).length,k,f);ok(!/isrQAplicarModelo\(/.test(s),f+' usa el paso común');}
 ok(/'ISR ANUAL'/.test(src('10-proyeccion-nomina.js'))&&/openISRAnualSemanal\(\)/.test(src('35-centro-control.js'))&&/openISRAnualSemanal/.test(fs.readFileSync('frontend/index.template.html','utf8')));
 console.log(`PASS ajuste anual de ISR semanal: ${n} comprobaciones`);
})().catch(e=>{console.error(e);process.exit(1);});
