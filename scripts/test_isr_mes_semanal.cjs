// 29/12/2026. Ajuste del mes de ISR («Ajustado» de NOI) en la última nómina semanal del año, para quien no lleva el anual. Personas ficticias;
// servidor simulado; sin red. Los importes se comparan con una cuenta escrita aparte.
const assert=require('node:assert/strict'),fs=require('node:fs'),S=require('./soporte_isr_anual_semanal.cjs');
const {J,O}=S;let n=0;const eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;},falla=(f,r,m)=>{assert.throws(f,r,m);n++;},rechaza=async(p,r,m)=>{await assert.rejects(p,r,m);n++;};
const c2=x=>Math.round((x+1e-9)*100)/100,B=S.crear({periodos:S.DICIEMBRE}),T=B.FISC('2026-12-30',true).tarifa,CUOTA=535.65,TOPE=11492.66,U=S.ULTIMA;
const imp=b=>{const t=T.filter(r=>b>=r[0]).at(-1),l=t[0]>.01?t[0]-.01:t[0];return t[2]+(b-l)*t[3]/100;};
// ISR de la semana con el mes de 30.4 días, con la tarifa tal como la publica el SAT.
const semana=(g,dias=7)=>{const k=dias/30.4,b=g/k,t=T.filter(r=>b>=r[0]).at(-1),i=(t[2]+(b-t[0])*t[3]/100)*k;return c2(Math.max(0,i-(b<=TOPE?Math.min(i,CUOTA*k):0)));};
const cuenta=(sd,ag=0,ia=0)=>{const base=c2(sd*31+ag),ret=semana(c2(sd*7))*27/7+ia,sub=base<=TOPE?CUOTA:0;return {base,sub,ret,isr:c2(Math.max(0,Math.max(0,imp(base)-sub)-ret))};};

/* ---------- El cálculo ---------- */
eq([B.FISC('2026-12-30',true).subsidio_mensual,B.FISC('2026-12-30',true).subsidio_tope_mensual],[CUOTA,TOPE]);
for(const [previo,act,ret] of [[9000.1234,1280,201.18],[TOPE-1280,1280,300],[TOPE-1279.99,1280,300],[40000,9000,5000],[500,0,0],[0,0,0],[12000,1500,5000]])for(const k of ['NOI_SUPERIOR_ANTERIOR','TARIFA_SAT']){
 const r=B.isrMCalcular({gravable_acumulado:previo,isr_acumulado:ret,criterio_limite_inferior:k},act,'2026-12-30'),b=c2(previo+act),t=T.filter(x=>b>=x[0]).at(-1)||T[0],i=b?t[2]+(b-(k==='TARIFA_SAT'||t[0]<=.01?t[0]:t[0]-.01))*t[3]/100:0,sub=b>0&&b<=TOPE?CUOTA:0,q=Math.max(0,i-sub)-ret;
 eq([r.base_mes,r.subsidio_mes,r.saldo_favor],[b,sub,0]);ok(Math.abs(r.isr_periodo-Math.max(0,q))<.0051&&Math.abs(r.retenido_de_mas-Math.max(0,-q))<.0051,`${previo} ${act} ${ret} ${k}`);}
eq(B.isrACalcular({metodo:'MES',gravable_acumulado:9000,isr_acumulado:100},1280,'2026-12-30'),B.isrMCalcular({gravable_acumulado:9000,isr_acumulado:100},1280,'2026-12-30'),'el paso común lo reconoce por su método');
falla(()=>B.isrMCalcular({gravable_acumulado:9000,isr_acumulado:null},1280,'2026-12-30'),/./);falla(()=>B.isrMCalcular({gravable_acumulado:9000,isr_acumulado:1,impuesto_local:5000},1280,'2026-12-30'),/impuesto local/);

/* ---------- Personas ---------- */
const P=(k,sd,x)=>{const w=S.persona(k,sd,x);w.sal_semanal??=B.nominaSemanal(w,{fecha:'2026-12-30'}).neto;return w;};
const gente=()=>[P(1,376),P(2,338.5),P(3,377.77),P(4,352.5),P(5,320),P(6,376),P(7,450,{periodo_pago:'QUINCENAL',sal_semanal:6000})];
const AG={1:[0,0],2:[0,0],3:[0,0],4:[1688.4,183.7],5:[41.08,4.47],6:[1000,108.8]};
const mesDe=(ws,x={})=>({ejercicio:2026,ultima:U,mes_desde:'2026-12-01',personas:ws.filter(w=>w.periodo_pago!=='QUINCENAL').map(w=>({trabajador_id:w.id,aguinaldo_gravado:AG[w.no_trab]?.[0]||0,aguinaldo_isr:AG[w.no_trab]?.[1]||0,fuente:AG[w.no_trab]?.[0]?'CONCILIADOR':null,pagado:true,revisar:null,...x[w.no_trab]}))});
const A=B.FISC('2026-12-30',true).tarifa_anual,anual={no_trab:1,nombre:'x',sd:376,gravable_total:139800.35,gravable_acumulado:c2(139800.35-1504),impuesto_local:0,subsidio_acumulado:5867.48,isr_acumulado:4900.12,isr_noi_raw:1,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'};
let W=gente();const w=k=>W.find(x=>x.no_trab===k),renglon=(x,e)=>({id:'r'+x.no_trab,trabajador_id:x.id,no_trab:x.no_trab,desde:U.desde,hasta:U.hasta,vigente:true,revision:1,entradas:J(e)});
let filas=[renglon(w(1),anual)],mes=mesDe(W),rpcs=[],fallo=null;
B.sb={rpc:async(f,p)=>{rpcs.push(J([f,p.p_accion,p.p_datos]));if(fallo)return {data:null,error:{message:fallo}};
 if(f==='control_isr_mes_semanal'){if(p.p_accion==='LEER')return {data:J(mes),error:null};
  filas=[...filas.filter(x=>!p.p_datos.filas.some(y=>y.trabajador_id===x.trabajador_id)),...p.p_datos.filas.map(({trabajador_id,...e})=>({...renglon(W.find(x=>x.id===trabajador_id),{...e,metodo:'MES',origen:p.p_datos.origen})}))];return {data:{guardados:p.p_datos.filas.length},error:null};}
 if(p.p_accion==='QUITAR')filas=filas.filter(x=>x.trabajador_id!==p.p_datos.trabajador_id);
 return {data:p.p_accion==='LEER'?{ejercicio:p.p_datos.ejercicio,ultima:U,filas:J(filas)}:{quitado:true},error:null};}};
const DATA=()=>({ejercicio:2026,ultima:U,filas:J(filas)}),modelo=(desc=[])=>{B.WORKERS=W;B.DESC=desc;return B.proyModelo(W.filter(x=>x.periodo_pago!=='QUINCENAL'),[],'S23',[]);};
const falta=(k,sem,dias=1)=>{const x=w(k),op=sem==='S23'?{dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30'}:{fecha:'2026-12-18'};return {id:'d'+k+sem,trabajador_id:x.id,obra_id:O,tipo:'FALTA',monto:c2(B.nominaSemanal(x,op).neto-B.nominaSemanal(x,{...op,faltas:dias}).neto),semana:sem,activo:true,ajustes_semana:{},excepciones:{}};};
const proponer=(desc=[])=>{const m=modelo(desc);return B.isrMProponer(DATA(),mes,m,B.isrMAcumular(O,U));};

(async()=>{
 /* ---------- Las nóminas de diciembre ---------- */
 modelo();eq(B.isrMSemanas(O,U).map(c=>[c.semana,c.desde,c.hasta,c.fecha_pago]),[[19,'2026-11-30','2026-12-06','2026-12-04'],[20,'2026-12-07','2026-12-13','2026-12-11'],[21,'2026-12-14','2026-12-20','2026-12-18'],[22,'2026-12-21','2026-12-27','2026-12-25']]);
 {const X=S.crear({periodos:S.DICIEMBRE.filter(p=>p.semana!==20)});X.WORKERS=W;falla(()=>X.isrMAcumular(O,U),/falta la nómina que termina el 13\/12\/2026/,'un hueco en el calendario no se rellena');}
 /* ---------- Propuesta calculada ---------- */
 let p=proponer();eq([p.filas.map(x=>x.entrada.no_trab),p.omitidas],[[2,3,4,5,6],[]],'el del anual y el quincenal no entran');
 for(const x of p.filas){const k=x.entrada.no_trab,wk=w(k),q=cuenta(wk.sd,...AG[k]),a=x.fila.isr_anual,N=B.nominaSemanal(wk,{dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30'});
  eq([a.metodo,a.base_mes,a.subsidio_mes,a.isr_periodo,a.isr_ordinario,a.saldo_favor],['MES_SEMANAL',q.base,q.sub,q.isr,N.isr,0],'#'+k);ok(Math.abs(x.entrada.isr_acumulado-q.ret)<.001,'retenido #'+k);eq(x.fila.neto,c2(N.bruto-N.imssObr-q.isr),'neto #'+k);
  eq([x.entrada.metodo,x.entrada.origen,x.entrada.aguinaldo_gravado,x.entrada.aguinaldo_isr],['MES','PLATAFORMA',...AG[k]]);}
 ok(cuenta(377.77).sub===0&&cuenta(338.5).sub===CUOTA&&p.filas[1].fila.neto<p.filas[1].fila.isr_anual.neto_sin_ajuste-500,'rebasar el tope quita el subsidio del mes');
 {const h=B.isrMVistaPropuesta(p),t=h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');ok(/#3, #4, #6 : con todo lo de diciembre rebasan el tope del subsidio \(\$11,492\.66\)/.test(t),t.slice(0,600));ok(/Guardar el ajuste del mes de 5 personas/.test(t)&&!/NaN|undefined/.test(h));}
 // El aviso del tope nombra sólo a quien sí recibió subsidio en diciembre: con sueldo más alto no hay nada que devolver.
 {W=[...gente(),P(8,600)];AG[8]=[0,0];mes=mesDe(W);const q=proponer();ok(q.filas.some(x=>x.entrada.no_trab===8&&x.fila.isr_anual.subsidio_mes===0));ok(!/#8[^<]*<\/b>: con todo/.test(B.isrMVistaPropuesta(q))&&/#3, #4, #6<\/b>: con todo/.test(B.isrMVistaPropuesta(q)));W=gente();mes=mesDe(W);}
 // Una falta vieja que ya no cuadra con la ficha detiene sólo a su dueño; si lleva el anual, no estorba.
 {for(const k of [1,3]){W=gente();mes=mesDe(W);const f=falta(k,'S20'),d=[{...f,monto:c2(f.monto+1),ajustes_semana:{_calculo_incidencia:{modo:'AUTOMATICO',faltas:1,incapacidad_imss:0,premios:0}}}];B.WORKERS=W;B.DESC=d;falla(()=>B.proyModelo([w(k)],[],'S20',[]),/incidencia automática guardada/);const q=proponer(d);eq(q.filas.map(x=>x.entrada.no_trab),k===1?[2,3,4,5,6]:[2,4,5,6]);if(k===3)ok(/#3 /.test(q.omitidas[0].quien)&&/^S20: su falta se guardó con otro salario o SDI$/.test(q.omitidas[0].motivo));else eq(q.omitidas,[]);}
  B.DESC=[];const t=B.isrMAcumular(O,U,new Set([w(2).id]));ok(!t.has(w(2).id)&&t.has(w(3).id));W=gente();mes=mesDe(W);}
 // Faltas de diciembre: cuentan en lo gravado y en lo retenido, y la semana que empieza en noviembre sólo por sus 6 días de diciembre.
 {const q=proponer([falta(2,'S21')]).filas[0],x=w(2),g=c2(x.sd*(7-7/6)),base=c2(x.sd*20+g+x.sd*4),ret=semana(c2(x.sd*7))*20/7+semana(g);eq(q.fila.isr_anual.base_mes,base);eq(q.fila.isr_anual.isr_periodo,c2(Math.max(0,Math.max(0,imp(base)-CUOTA)-ret)));ok(/S21 con faltas/.test(q.notas.join()));
  const s=proponer([falta(2,'S19')]).filas[0];ok(Math.abs(s.fila.isr_anual.base_mes-(x.sd*21+g*6/7+x.sd*4))<.0101,'S19 en proporción');
  const a=proponer([falta(2,'S23')]).filas[0],F=B.nominaSemanal(x,{dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30',faltas:1});eq([a.fila.isr_anual.gravable_actual,a.fila.isr_anual.base_mes],[F.bruto,c2(x.sd*27+F.bruto)]);}
 // Nadie se calcula con datos incompletos: se dice por qué.
 for(const [cambia,rx] of [[()=>{w(2).fecha_alta='2026-12-08';},/#2 .*no estuvo en todas las nóminas de diciembre \(21 de 27 días\)|entró en diciembre/],[()=>{mes=mesDe(W,{2:{revisar:'su salario diario cambió en diciembre'}});},/salario diario cambió en diciembre/],[()=>{mes.personas=mes.personas.filter(x=>x.trabajador_id!==w(2).id);},/no está en las nóminas anteriores/]]){W=gente();mes=mesDe(W);cambia();const q=proponer();eq(q.filas.map(x=>x.entrada.no_trab),[3,4,5,6]);ok(rx.test(q.omitidas.map(o=>o.quien+' '+o.motivo).join()),JSON.stringify(q.omitidas));ok(/importa su desglose «Ajustado» de NOI/i.test(B.isrMVistaPropuesta(q)));}
 W=gente();mes=mesDe(W,{4:{pagado:false}});ok(/no tiene pago registrado/.test(proponer().filas[2].notas.join()));mes=mesDe(W);

 /* ---------- Aplicación a la proyección ---------- */
 p=proponer();const guardar=q=>{filas=[renglon(w(1),anual),...q.filas.map(({entrada:{trabajador_id,...e}})=>renglon(W.find(x=>x.id===trabajador_id),e))];};guardar(p);
 let m=await B.isrAplicarAjustes(modelo());for(const x of p.filas)eq(m.filas.find(f=>f.w.id===x.entrada.trabajador_id).neto,x.fila.neto,'igual que la vista previa');ok(m.filas[0].isr_anual.metodo==='ANUAL_SEMANAL'&&m.filas[0].isr_anual.base_anual===139800.35,'el anual no cambia');
 const solo=await(async()=>{const g=filas;filas=[filas[0]];const r=await B.isrAplicarAjustes(modelo());filas=g;return r;})();eq(m.filas[0].neto,solo.filas[0].neto);
 eq([m.neto,m.costo],[c2(m.filas.reduce((s,f)=>s+f.neto,0)),c2(m.filas.reduce((s,f)=>s+f.costo,0))]);
 {const a=B.isrAVistaResumen(m),b=B.isrMVistaResumen(m);ok(/1 persona/.test(a)&&/Ajuste del mes de ISR · 5 personas/.test(b)&&!/data-isrm-sin/.test(b)&&!/NaN|undefined/.test(a+b));}
 // Diciembre cambió después de guardarlo: la proyección lo dice (no lo cambia sola) y deja de decirlo al recalcular.
 {const vista={reunir:true,vista:true},nota=async(d,k=2)=>(await B.isrAplicarAjustes(modelo(d),vista)).filas[k-1].isr_anual.notas.join();ok(!/algo de diciembre/.test(await nota([])+await nota([],4)));ok(/hoy su ISR sería \$[\d,.]+: vuelve a calcular/.test(await nota([falta(3,'S22')],3)));ok(await nota([falta(2,'S22')])==='','si el ISR del mes queda igual no hay nada que avisar');ok(/algo de diciembre cambió/.test(B.isrMVistaResumen(await B.isrAplicarAjustes(modelo([falta(3,'S22')]),vista))));
  ok(!/algo de diciembre/.test(await nota([falta(2,'S23')])),'una falta de esta nómina se recalcula sola');mes=mesDe(W,{4:{aguinaldo_gravado:1650,aguinaldo_isr:180}});ok(/hoy su ISR sería/.test(await nota([],4))&&!/algo de diciembre/.test(await nota([])));
  mes=mesDe(W,{2:{revisar:'su salario diario cambió en diciembre'}});ok(/su salario diario cambió en diciembre\): importa su desglose/.test(await nota([])));mes=mesDe(W);const r=B.sb.rpc;B.sb.rpc=async(f,p)=>f==='control_isr_mes_semanal'?{data:null,error:{message:'sin red'}}:r(f,p);ok(/no se pudo comprobar/.test(await nota([])));B.sb.rpc=r;
  rpcs=[];await B.isrAplicarAjustes(modelo());ok(!rpcs.some(x=>x[0]==='control_isr_mes_semanal'),'el archivo no hace la consulta extra');}
 // Falta capturada después de guardarlo: se recalcula con lo que de verdad gana y no pide importar nada.
 {const f=(await B.isrAplicarAjustes(modelo([falta(2,'S23')]))).filas[1],F=B.nominaSemanal(w(2),{dias:4,parametros:S.PERIODO.parametros,fecha:'2026-12-30',faltas:1}),q=c2(Math.max(0,Math.max(0,imp(c2(w(2).sd*27+F.bruto))-CUOTA)-semana(c2(w(2).sd*7))*27/7));eq([f.isr_anual.isr_periodo,f.neto],[q,c2(F.bruto-F.imssObr-q)]);ok(!/impórtalo/.test(f.isr_anual.notas.join()));}
 // Ya se le retuvo de más: $0.00 en esta nómina y nada por compensar después.
 filas[1].entradas.isr_acumulado=900;m=await B.isrAplicarAjustes(modelo());eq([m.filas[1].isr_anual.isr_periodo,m.filas[1].isr_anual.saldo_favor],[0,0]);ok(/se le retuvieron \$[\d.]+ de más/.test(m.filas[1].isr_anual.notas.join()));
 // No alcanza, o cambiaron los días de la nómina: se detiene y nombra a la persona.
 filas[1].entradas.isr_acumulado=0;filas[1].entradas.gravable_acumulado=30000;await rechaza(B.isrAplicarAjustes(modelo()),/#2 .*el ajuste del mes le retiene .*no le alcanza/);guardar(p);filas[1].vigente=false;await rechaza(B.isrAplicarAjustes(modelo()),/#2 .*del mes se guardó.*calcúlalo otra vez/);guardar(p);
 // Quien no lleva ninguno: aviso en la proyección sólo para quien puede editar.
 filas=filas.filter(x=>x.no_trab!==3);m=await B.isrAplicarAjustes(modelo(),{reunir:true,vista:true});ok(/data-isrm-sin/.test(B.isrMVistaResumen(m))&&/1 persona lleva la retención normal de la semana: #3\./.test(B.isrMVistaResumen(m)));B.puedeEditarTrabajador=()=>false;ok(!/data-isrm-sin/.test(B.isrMVistaResumen(m)));B.puedeEditarTrabajador=()=>true;guardar(p);
 filas=[];m=await B.isrAplicarAjustes(modelo(),{reunir:true,vista:true});ok(/data-isra-sin/.test(B.isrAVistaResumen(m))&&B.isrMVistaResumen(m)==='','sin ningún ajuste sólo sale el aviso del anual');guardar(p);

 /* ---------- «Ajustado» de NOI ---------- */
 const nombre=x=>B.fullName(x),noi=(k,{mas=0,ag=AG[k][0],ia=AG[k][1],actual}={})=>{const x=w(k),act=actual??c2(x.sd*4),prev=x.sd*27+ag,ret=Math.round((semana(c2(x.sd*7))*27/7+ia)*1e4)/1e4,b=prev+act,isr=Math.max(0,imp(b)-(b<=TOPE?CUOTA:0))-ret;return [k,nombre(x),x.sd,prev,act,ret,isr+mas];};
 const leer=(f,op)=>B.isrALeerLibro(S.libroAjustado(f,op)),d=leer([1,2,4].map(k=>noi(k)));eq([d.tipo,d.desde,d.hasta,d.filas.length,d.filas[1].isr_acumulado],['AJUSTADO',U.desde,U.hasta,3,noi(2)[5]]);
 for(const [op,rx] of [[{alterar:r=>{r[7][22]='Otra';}},/columnas del desglose ajustado/],[{alterar:r=>{r[8][22]='';}},/ISR del periodo en la fila 9/],[{alterar:r=>{r[9][0]=r[8][0];}},/repetidos/],[{alterar:r=>r.splice(8)},/no trae trabajadores/]])falla(()=>leer([noi(2),noi(4)],op),rx,JSON.stringify(op.alterar?.toString()));
 let q=B.isrMProponerNOI(d,DATA(),modelo());eq([q.filas.map(x=>x.entrada.no_trab),q.anuales,q.omitidas],[[2,4],['#1'],[]],'a quien lleva el anual no se le cambia');for(const x of q.filas)eq([x.fila.isr_anual.isr_periodo,x.noi,x.entrada.origen],[c2(noi(x.entrada.no_trab)[6]),c2(noi(x.entrada.no_trab)[6]),'NOI']);
 // NOI le contó menos aguinaldo: manda su cifra.
 q=B.isrMProponerNOI(leer([noi(4,{ag:1640,ia:178.43})]),DATA(),modelo());eq(q.filas[0].fila.isr_anual.isr_periodo,c2(noi(4,{ag:1640,ia:178.43})[6]));ok(q.filas[0].fila.isr_anual.isr_periodo!==p.filas[2].fila.isr_anual.isr_periodo);
 {const u={...U,hasta:'2027-01-03',fecha_pago:'2026-12-31'};falla(()=>B.isrMExigirDiciembre(u),/termina en enero.*Pártela en «Parámetros de nómina»/);falla(()=>B.isrMProponerNOI({...leer([noi(2)]),hasta:u.hasta},{...DATA(),ultima:u},modelo()),/termina en enero/,'tampoco con el archivo de NOI');}
 // Lo que no se reproduce, otro salario, otra persona u otra nómina no se guardan.
 {const a=noi(3);a[2]=380;const b=noi(4);b[1]='OTRA PERSONA';q=B.isrMProponerNOI(leer([noi(2,{mas:.5}),a,b]),DATA(),modelo());eq(q.filas.length,0);ok(/NOI retiene/.test(q.omitidas[0].motivo)&&/salario diario/.test(q.omitidas[1].motivo)&&/número y nombre/.test(q.omitidas[2].motivo));}
 falla(()=>B.isrMProponerNOI(leer([noi(2)],{periodo:'Del 21/Dic/26 al 27/Dic/26'}),DATA(),modelo()),/la última del año en este centro es del 28\/12\/2026/);
 q=B.isrMProponerNOI(leer([noi(2)]),DATA(),modelo([falta(2,'S23')]));ok(/NOI gravó/.test(q.filas[0].notas.join()),'NOI sin la falta');
 // Importado de NOI: si después cambia lo que gana, avisa; y al recalcular no se le cambia por el de la plataforma.
 filas=[renglon(w(2),{...B.isrMProponerNOI(leer([noi(2)]),DATA(),modelo()).filas[0].entrada})];ok(/impórtalo otra vez/.test((await B.isrAplicarAjustes(modelo([falta(2,'S23')]))).filas[1].isr_anual.notas.join()));ok(!proponer().filas.some(x=>x.entrada.no_trab===2),'el de NOI manda');guardar(p);

 /* ---------- Excel ---------- */
 m=await B.isrAplicarAjustes(modelo());let hoja=null;B.buildSheet=rows=>{hoja=J(rows);return {};};B.isrMHoja(m);eq([hoja.length,hoja[1].length,hoja[2][7],hoja[2][11]],[7,13,m.filas[1].isr_anual.isr_periodo,m.filas[1].neto]);B.isrAHoja(m);eq(hoja.length,3,'el anual lleva sólo su renglón');eq(B.isrMHoja(modelo()),null);

 /* ---------- Pantalla ---------- */
 filas=[renglon(w(1),anual)];B.WORKERS=W;B.DESC=[];await B.openISRAnualSemanal();const doc=B.documento,out=()=>doc.getElementById('ia-out').innerHTML,txt=()=>doc.getElementById('ia-out').textContent.replace(/\s+/g,' ');
 ok(/1 de 6 con ajuste anual/.test(txt())&&/5 personas no llevan ajuste anual: #2, #3, #4, #5, #6/.test(txt()),txt().slice(0,500));rpcs=[];await B.isrMPreparar({});ok(/data-isrm-propuesta/.test(out())&&/Guardar el ajuste del mes de 5 personas/.test(txt()),txt().slice(0,400));ok(rpcs.some(r=>r[0]==='control_isr_mes_semanal'&&r[1]==='LEER'));
 rpcs=[];await B.isrMConfirmar({});const g=rpcs.find(r=>r[1]==='GUARDAR');eq([g[0],g[2].origen,g[2].desde,g[2].hasta,g[2].confirmado,g[2].filas.length],['control_isr_mes_semanal','PLATAFORMA','2026-12-28','2026-12-31',true,5]);ok(!('archivo_nombre' in g[2])&&!('neto' in g[2].filas[0]));
 ok(/1 de 6 con ajuste anual y 5 con ajuste del mes/.test(txt())&&/Volver a calcular/.test(txt())&&/Del mes/.test(txt()));await B.isrAQuitar({},w(3).id);ok(/y 4 con ajuste del mes/.test(txt())&&/1 persona no lleva ajuste anual: #3/.test(txt()));
 const archivo=async wb=>{const e=doc.getElementById('ia-file'),b=B.XLSX.write(wb,{type:'buffer',bookType:'xlsx'});Object.defineProperty(e,'files',{configurable:true,value:[{name:'AJUSTADO.xls',arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}]});await B.isrALeerArchivo();};
 await archivo(S.libroAjustado([noi(1),noi(2)]));ok(/ISR en NOI/.test(txt())&&/ya llevan el ajuste anual y no cambian: #1/.test(txt()),txt().slice(0,500));rpcs=[];await B.isrMConfirmar({});{const x=rpcs.find(r=>r[1]==='GUARDAR')[2];eq([x.origen,x.archivo_nombre,x.archivo_sha256.length,x.filas.length],['NOI','AJUSTADO.xls',64,1]);}
 // Anual importado para otros días: se queda como está y se dice.
 {const g=filas;filas=[{...renglon(w(1),anual),vigente:false,desde:'2026-12-21',hasta:'2026-12-27'}];await B.openISRAnualSemanal();await B.isrMPreparar({});ok(/No se guardarán: #1 [^(]*\(tiene un ajuste anual importado para otros días/.test(txt())&&/de 5 personas/.test(txt()),txt().slice(-500));filas=g;}
 // Un error al leer diciembre se dice y no deja nada a medias; sólo lectura no ofrece calcular.
 {const r=B.sb.rpc;B.sb.rpc=async(f,p)=>f==='control_isr_mes_semanal'?{data:null,error:{message:'sin conexión'}}:r(f,p);let aviso='';B.toast=t=>{aviso+=t;};await B.isrMPreparar({}).catch(e=>{aviso+=e.message;});ok(/No se pudieron leer los datos de diciembre/.test(aviso+txt()));B.sb.rpc=r;}
 B.puedeEditarTrabajador=()=>false;await B.openISRAnualSemanal();ok(!/data-isrm-opcion/.test(out()));B.puedeEditarTrabajador=()=>true;
 filas=[];w(5).nombres='<img src=x>';await B.openISRAnualSemanal();await B.isrMPreparar({});ok(!/<img/.test(out()),'nombres con HTML');

 /* ---------- Conexiones ---------- */
 const src=fs.readFileSync('frontend/modulos/10-proyeccion-nomina.js','utf8');ok(/isrMVistaResumen\(m\)/.test(src)&&/'ISR DEL MES'/.test(src));
 console.log(`PASS ajuste del mes de ISR semanal: ${n} comprobaciones`);
})().catch(e=>{console.error(e);process.exit(1);});
