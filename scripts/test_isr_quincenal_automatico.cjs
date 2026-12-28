// ISR quincenal automático e importación de los desgloses de NOI. Código real de 27, 48 y 53; libros Excel reales
// (xlsx-js-style) con la misma forma del reporte NOI: Mensual, Ajustado y Anual. Datos ficticios; sin red ni escrituras.
'use strict';
const assert=require('node:assert/strict'),XLSX=require('xlsx-js-style'),sop=require('./soporte_isr_quincenal.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(sop.limpio(a),sop.limpio(b),m);n++;},bad=(f,rx,m)=>{assert.throws(f,rx,m);n++;},r2=x=>Math.round(x*100)/100;
const perfil={codigo:'NOI_Q_FICTICIO',dias_fiscales:15.21,divisor_isr:30.416666666666668,factor_falta:7/6,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'};
const box=sop.crear({perfiles:{por_obra:{O:perfil}},hoy:'2026-12-20'});
const gente=(xs,extra)=>xs.map(([no,nom,sd,alta])=>{const w={id:'w'+no,obra_id:'O',no_trab:no,nombres:nom,primer_apellido:'PRUEBA',segundo_apellido:'FICTICIA',sd,sdi:r2(sd*1.0493),periodo_pago:'QUINCENAL',fecha_alta:alta||'2024-03-04'};
 w.sal_semanal=box.nominaQuincenal(w,{dias:15,desde:'2026-11-01',hasta:'2026-11-15'}).neto;return sop.persona(w,extra);});
const G=gente([[1,'ANA',321.7],[2,'BETO',468.35],[3,'CARLA',873.9],[4,'DARIO',571.25,'2026-02-09'],[5,'ELSA',362.8]]),datos=(x={})=>({filas:[],primera:[],personal:G,anual:{},...x});
const Q=box.isrQQuincena,auto=(w,d,q)=>{const a=box.isrQAutomatico(w,w,d,Q(q));a.resultado=box.isrQCalcular(a);return a;};

// 1. Quincenas válidas.
eq([Q('2026-12-01').hasta,Q('2026-12-16').hasta,Q('2028-02-16').hasta,Q('2026-12-16').diciembre,Q('2026-11-16').diciembre],['2026-12-15','2026-12-31','2028-02-29',true,false]);
for(const [a,b] of [['2026-12-02'],['2026-13-01'],['2026-12-01','2026-12-31'],['2026-02-16','2026-02-29'],['x']])bad(()=>Q(a,b),/quincena completa|inválidas/);
eq(box.isrQQuincenas('2026-12-20').slice(0,3),['2027-01-01','2026-12-16','2026-12-01']);eq(box.isrQQuincenas('2026-12-20').at(-1),'2026-10-01');eq(box.isrQQuincenas('2026-10-03'),['2026-10-16','2026-10-01']);

// 2. Primera quincena: el mismo ISR que ya trae el sueldo. Segunda: ajuste del mes completo.
for(const w of G){const a=auto(w,datos(),'2026-11-01'),N=box.nominaQuincenal(w,{dias:15,desde:'2026-11-01',hasta:'2026-11-15'});eq([a.metodo,a.resultado.isr_quincenal,a.resultado.delta_isr],['MENSUAL',N.isr,0]);
 const b=auto(w,datos(),'2026-11-16');eq([b.metodo,b.acumulado_origen,b.gravable_acumulado,b.isr_acumulado],['AJUSTADO','MOTOR',N.bruto,N.isr]);ok(Math.abs(b.resultado.isr_acumulado+b.resultado.isr_quincenal-b.resultado.isr_mensual)<.011,'lo retenido en el mes es el ISR del mes');}
// Una falta en la primera: la segunda recupera el ISR del mes con lo realmente pagado.
{const w={...G[1]},f=box.descuentoFaltasQuincenal(w,1,0,15,0,{desde:'2026-11-01',hasta:'2026-11-15',dias:15});w.incidencias_q1=[{id:'d',tipo:'FALTA',monto:f.monto}];const a=auto(w,datos(),'2026-11-16');
 eq([a.gravable_acumulado,a.isr_acumulado],[f.conFaltas.bruto,f.conFaltas.isr],'gravable e ISR de una quincena con falta');ok(Math.abs(a.resultado.isr_quincenal+f.conFaltas.isr-a.resultado.isr_mensual)<.011,'entre las dos quincenas queda el ISR del mes');
 w.incidencias_q1=[{id:'d',tipo:'FALTA',monto:w.sal_semanal}];eq(auto(w,datos(),'2026-11-16').gravable_acumulado,0,'quincena sin pago');
 w.incidencias_q1=[{id:'d',tipo:'INCIDENCIA',monto:777.77}];const c=auto(w,datos(),'2026-11-16');ok(/días completos/.test(c.notas.join()),'descuento libre: queda anotado');
 const imss=box.nominaQuincenal(w,{dias:15,desde:'2026-11-01',hasta:'2026-11-15'});ok(Math.abs(c.gravable_acumulado*(1-imss.obrDia/imss.sd)-c.isr_acumulado-(w.sal_semanal-777.77))<.03,'el gravable deja exactamente ese neto');}
// Incapacidad IMSS y falta juntas, y falta en la segunda quincena.
{const w={...G[2]},c={desde:'2026-11-16',hasta:'2026-11-30',dias:15},f=box.descuentoFaltasQuincenal(w,2,0,15,3,c);w.incidencias=[{id:'a',tipo:'INCIDENCIA',monto:f.monto,faltas:2,incapacidad:3}];const a=auto(w,datos(),'2026-11-16');eq([a.gravable_actual,a.isr_ordinario],[f.conFaltas.bruto,f.normal.isr]);}
// Entró a media quincena; cambió de salario entre quincenas.
{const w={...G[0],fecha_alta:'2026-11-10',ingresos:[{desde:'2026-11-01',ingreso:'2026-11-10',sueldo_registrado:G[0].sal_semanal,importe:r2(G[0].sal_semanal*6/15)}]},a=auto(w,datos(),'2026-11-01'),N=box.nominaQuincenal(w,{dias:15,desde:'2026-11-01',hasta:'2026-11-15'});
 ok(Math.abs(a.gravable_actual-N.bruto*.4)<.02&&/entró el 10\/11\/2026/.test(a.notas.join()));eq(auto(w,datos(),'2026-11-16').dias_subsidio,21,'subsidio sólo por los días trabajados del mes');
 const x={...G[0],fecha_alta:'2026-11-16'};eq([auto(x,datos(),'2026-11-16').gravable_acumulado,auto(x,datos(),'2026-11-16').acumulado_origen],[0,'SIN_PERIODO']);
 const y={...G[0],sd_cambio:{antes:300,despues:321.7,fecha:'2026-11-18'}},b=auto(y,datos(),'2026-11-16');eq(b.gravable_acumulado,r2(300*15.21));ok(/\$300\.00 a \$321\.70/.test(b.notas.join()));}
// Sueldo registrado distinto del motor: se avisa y no se corrige solo.
ok(/no es el neto que da el motor/.test(auto({...G[0],sal_semanal:G[0].sal_semanal+18.52},datos(),'2026-11-01').notas.join()));

// 3. Libros NOI.
const base=['Nombre de la Empresa: EMPRESA FICTICIA','Desglose de ISR'],tasa=(t,b)=>{let x;for(const y of t)if(b>=y[0])x=y;const li=x[0]>.01?r2(x[0]-.01):x[0];return {li,imp:x[2]+(b-li)*x[3]/100,x};};
const ACUM={w1:{g:112000,isr:1900,sub:6200},w2:{g:149000,isr:11900,sub:900},w3:{g:290000,isr:41000,sub:0},w5:{g:123500,isr:4200,sub:5900}};
function libro(tipo,periodo,{rotulo=tipo,alterar={},dias='15.210000',mes='30.416667',factor,extra=[]}={}){
 const F=30.416666666666668/15.21,f=factor||(tipo==='Mensual'?F.toFixed(6):'1.000000'),filas=[[base[0]],[base[1]],['Periodo de Pago: '+periodo],['Deducción: D001 ISR'],['Tipo de Cálculo de ISR: '+rotulo],['Usuario: Prueba'],['Fecha y Hora: 27/12/2026'],['Tabla: 01'],['Subsidio: 03'],
  ...(tipo==='Anual'?[['Días del año: 365.000000'],['Días transcurridos: 365.000000'],['Factor anual (Días año/ Días transcurridos): '+f]]:[['Días de la nómina: '+dias],['Días del mes: '+mes],['Factor Mensual (Días Mes/ Días Nómina): '+f]]),['','','','Base Gravable']];
 const cab=Array(26).fill('');Object.assign(cab,{0:'Trabajador',1:'Nombre',2:'Salario Diario',3:tipo==='Mensual'?'Gravable del Periodo':tipo==='Anual'?'Gravable Acumulado a la Fecha':'Gravable Acumulado',4:tipo==='Ajustado'?'Gravable del Periodo':' - Impuesto Local',[tipo==='Anual'?24:22]:' = ISR del Periodo'});filas.push(cab);
 for(const w of G){if(tipo==='Anual'&&!ACUM[w.id])continue;const N=box.nominaQuincenal(w,{dias:15,desde:'2026-11-01',hasta:'2026-11-15'}),x=Array(26).fill(0);let isr;Object.assign(x,{0:String(w.no_trab).padStart(10),1:[w.primer_apellido,w.segundo_apellido,w.nombres].join(' '),2:w.sd});
  if(tipo==='Mensual'){const b=N.bruto*F,t=tasa(box.ISR_M,b),m=Math.max(0,t.imp-(b<=11492.66?535.65:0));isr=m/F;Object.assign(x,{3:N.bruto,6:1.9998,7:b,20:m,21:1.9998});}
  else if(tipo==='Ajustado'){const b=r2(N.bruto*2),t=tasa(box.ISR_M,b);isr=Math.max(0,t.imp-(b<=11492.66?535.65:0))-N.isr;Object.assign(x,{3:N.bruto,4:N.bruto,5:0,21:N.isr});}
  else{const a=ACUM[w.id],b=r2(a.g+N.bruto),t=tasa(box.ISR_A,b);isr=t.imp-a.sub-a.isr;Object.assign(x,{3:b,19:a.sub,23:a.isr});}
  x[tipo==='Anual'?24:22]=Math.round(isr*1e4)/1e4;Object.assign(x,alterar[w.no_trab]||{});filas.push(x);}
 filas.push(...extra);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(filas),'Desglose de ISR '+tipo);return XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});}
const leer=wb=>box.isrQLeerLibro(wb)[0],proponer=(wb,d=datos())=>box.isrQProponer(leer(wb),d);
const Q1='Del 01/Dic/26 al 15/Dic/26',Q2='Del 16/Dic/26 al 31/Dic/26';
{const d=leer(libro('Mensual',Q1));eq([d.tipo,d.q.desde,d.filas.length,d.dias],['MENSUAL','2026-12-01',5,15.21],'reconoce tipo y periodo sin preguntar');
 const p=proponer(libro('Mensual',Q1));eq([p.filas.length,p.omitidas.length,p.faltan.length],[5,0,0]);ok(p.filas.every(x=>x.resultado.delta_isr===0&&x.fila.origen==='NOI'),'la primera quincena no cambia el sueldo');}
{const p=proponer(libro('Ajustado','Del 16/Nov/26 al 30/Nov/26'));eq(p.filas.length,5);for(const x of p.filas)eq(x.resultado.isr_quincenal,auto(G.find(w=>w.id===x.fila.trabajador_id),datos(),'2026-11-16').resultado.isr_quincenal,'PLATINUM llega solo al mismo ajuste que NOI');}
const anual=proponer(libro('Anual',Q2));eq([anual.tipo,anual.filas.length,anual.faltan.map(w=>w.no_trab)],['ANUAL',4,[4]],'el anual trae sólo a quien le corresponde');
for(const {fila,resultado:a} of anual.filas){const w=G.find(x=>x.id===fila.trabajador_id),u=ACUM[w.id];eq([fila.gravable_acumulado,fila.isr_acumulado,fila.subsidio_acumulado],[u.g,u.isr,u.sub]);eq(a.isr_quincenal,r2(Math.max(0,fila.isr_noi_raw)));}
ok(anual.filas.some(x=>x.fila.isr_noi_raw<0&&x.resultado.saldo_favor>0&&x.resultado.isr_quincenal===0),'saldo a favor: no se retiene');
// Lo que no cuadra queda fuera con su motivo y no detiene a los demás.
{const p=proponer(libro('Mensual',Q1,{alterar:{2:{22:900},3:{2:874},5:{1:'OTRA PERSONA DISTINTA'}}}));eq([p.filas.length,p.omitidas.map(o=>o.motivo.replace(/\$[\d,.]+/g,'$'))],[2,['NOI retiene $ y con la tarifa oficial salen $','su salario diario es $ en NOI y $ en PLATINUM','su número y nombre no corresponden a una persona quincenal de este centro']]);}
eq(proponer(libro('Mensual',Q1,{dias:'15.208300',mes:'30.400000'})).filas.length,0,'días de nómina de otro centro');
eq(leer(libro('Mensual',Q1,{extra:[['Total de trabajadores: 5'],['','']]})).filas.length,5,'ignora los totales al pie');
for(const [wb,rx] of [[()=>libro('Mensual','Del 16/Nov/26 al 30/Nov/26'),/segunda quincena sin el ajuste del mes.*Ajustado/],[()=>libro('Ajustado',Q1),/corresponde a la segunda quincena/],[()=>libro('Ajustado',Q2),/no se usa en la segunda quincena de diciembre/],[()=>libro('Anual','Del 16/Nov/26 al 30/Nov/26'),/segunda quincena de diciembre/],[()=>libro('Mensual','Del 01/Dic/26 al 31/Dic/26'),/quincena completa/],
 [()=>libro('Mensual','Del 01/Sep/26 al 15/Sep/26'),/anterior a octubre/],[()=>libro('Mensual',Q1,{rotulo:'Otro'}),/no es un «Desglose de ISR»/],[()=>libro('Anual',Q2,{factor:'1.100000'}),/otro factor anual/],[()=>libro('Mensual',Q1,{alterar:{1:{3:''}}}),/gravable del periodo en la fila/],[()=>libro('Mensual',Q1,{alterar:{1:{22:'x'}}}),/ISR del periodo/],[()=>libro('Mensual',Q1,{alterar:{2:{0:1}}}),/repetidos/]])bad(()=>leer(wb()),rx);
// Retención normal de la segunda de diciembre, para quien no lleva ajuste anual.
{const p=proponer(libro('Mensual',Q2));eq([p.tipo,p.q.desde,p.filas.length],['MENSUAL','2026-12-16',5]);ok(p.filas.every(x=>x.resultado.delta_isr===0));}

// 4. Diciembre: a quién se le hace el ajuste anual.
const guardadas=anual.filas.map((x,i)=>({...sop.limpio(x.fila),id:'S'+i,revision:1,vigente:true,resultado:sop.limpio(x.resultado)})),conNOI=datos({filas:guardadas}),elegir=(w,p,d=conNOI,op)=>box.isrQElegir(w,p,d,Q('2026-12-16'),op);
eq(elegir(G[1],G[1]).fuente.metodo,'ANUAL');
{const a=elegir(G[3],G[3]).fuente;eq([a.metodo,a.resultado.delta_isr,a.importar_anual],['MENSUAL',0,undefined]);ok(/entró el 09\/02\/2026/.test(a.motivo_sin_anual),'sin el año completo: retención normal, sin pedir nada');}
{const a=elegir(G[1],{...G[1],anual_aplica:false}).fuente;eq([a.metodo,a.motivo_sin_anual,a.noi_anual.gravable_acumulado],['MENSUAL','marcado sin ajuste anual',149000]);eq(a.resultado.isr_quincenal,a.isr_ordinario,'en «No» se retiene lo normal de la quincena');
 const luego=datos({filas:[{...sop.limpio(a),id:'S9',revision:2,vigente:true}]});eq(elegir(G[1],{...G[1],anual_aplica:true},luego).fuente.resultado.isr_quincenal,anual.filas[1].resultado.isr_quincenal,'al volver a «Sí» usa lo que ya se había importado');}
{const a=elegir(G[1],G[1],datos()).fuente;eq([a.metodo,a.importar_anual],['MENSUAL',true],'sin acumulados se pide el anual y no se inventa');}
eq(proponer(libro('Anual',Q2),datos({personal:G.map(w=>w.id==='w2'?{...w,anual_aplica:false}:w)})).omitidas.map(o=>o.motivo),['está marcado sin ajuste anual; cámbialo a «Sí» si quieres usar el de NOI']);
// Ejercicio completo guardado por la plataforma, y con «Sí» desde el mes en que entró.
{const mes=auto(G[1],datos(),'2026-11-16'),t={meses:[1,2,3,4,5,6,7,8,9,10,11],gravable:r2(mes.resultado.base_mensual*11),isr:r2(mes.resultado.isr_mensual*11),subsidio:0},a=elegir(G[1],G[1],datos({anual:{w2:t}})).fuente;eq([a.metodo,a.acumulado_origen],['ANUAL','PLATAFORMA']);ok(Math.abs(a.resultado.isr_acumulado+a.resultado.isr_quincenal-a.resultado.isr_anual)<.011||a.resultado.saldo_favor>0);
 eq(elegir(G[1],G[1],datos({anual:{w2:{...t,meses:t.meses.slice(1)}}})).fuente.importar_anual,true);eq(elegir(G[1],G[1],datos({anual:{w2:{...t,gravable:395000}}})).fuente.motivo_sin_anual,'sus ingresos del año pasan de $400,000 (LISR art. 97)');
 eq(elegir(G[3],{...G[3],anual_aplica:true},datos({anual:{w4:{...t,meses:t.meses.slice(1)}}})).fuente.metodo,'ANUAL','si se marca «Sí», cuenta desde el mes en que entró');}
// Datos que cambian: mientras la quincena corre se recalcula; terminada, lo pide una persona.
{const vieja=datos({filas:guardadas.map(f=>({...f,vigente:false,resultado:{...f.resultado,isr_quincenal:1}}))});eq(elegir(G[1],G[1],vieja).nueva,true);box.today=()=>'2027-01-05';bad(()=>elegir(G[1],G[1],vieja),/ya terminó/);eq(elegir(G[1],G[1],vieja,{recalcular:true}).fuente.acumulado_origen,'NOI');box.today=()=>'2026-12-20';bad(()=>elegir(G[1],null,datos()),/sin capturar/);}

// 5. Nómina: el ISR se aplica solo; el neto se conserva con previsión y sin ella refleja el ISR correcto.
(async()=>{
 const fila=(w,prevision)=>({w,fin:false,sueldo:w.sal_semanal,prevision,incidencias:0,creditos:0,otras:0,neto:r2(w.sal_semanal+prevision),costo:9000,items:[]}),modelo={sem:104,filas:[fila(G[0],0),fila(G[1],1500),fila(G[3],1500)],items:[]};
 const rpcs=[];let resp=conNOI,falla=false;box.sb={rpc:async(f,x)=>{rpcs.push(x);return falla?{error:{message:'sin red'}}:x.p_accion==='LEER'?{data:resp}:{data:{guardados:1}};}};box.rangoRetencion=()=>['2026-12-16','2026-12-31'];
 let m=await box.isrQAplicarModelo(modelo,{reunir:true});eq(m.isr_pendientes,undefined);eq(rpcs.length,1,'la vista previa no guarda');eq([m.filas[1].neto,m.filas[2].neto],[modelo.filas[1].neto,modelo.filas[2].neto]);eq(m.filas[1].sueldo,r2(modelo.filas[1].sueldo-anual.filas[1].resultado.delta_isr));eq(m.filas[0].neto,r2(modelo.filas[0].sueldo-anual.filas[0].resultado.delta_isr));
 eq(m.filas.map(f=>[f.isr_mensual.metodo,f.isr_mensual.origen]),[['ANUAL','NOI'],['ANUAL','NOI'],['MENSUAL','PLATAFORMA']]);
 const v=box.isrQVistaResumen(m);ok(/ISR de la quincena · 3 personas/.test(v)&&/retención normal: 1 · ajuste anual: 2/.test(v)&&!/faltan los acumulados/.test(v),v);
 resp=datos();m=await box.isrQAplicarModelo(modelo,{reunir:true});ok(/A 2 personas les faltan/.test(box.isrQVistaResumen(m)),'avisa a quién le falta el acumulado, sin detener');
 rpcs.length=0;await box.isrQAplicarModelo(modelo,{guardar:true});eq(rpcs.map(x=>x.p_accion),['LEER','GUARDAR','LEER'],'al exportar se conserva el cálculo');const g=rpcs[1].p_datos;eq([g.automatico,g.confirmado,g.filas.length,g.filas[0].isr_calculado,'resultado' in g.filas[0],'prevision_referencia' in g.filas[0]],[true,true,3,m.filas[0].isr_mensual.isr_quincenal,false,false]);
 box.puedeEditarTrabajador=()=>false;rpcs.length=0;await box.isrQAplicarModelo(modelo,{guardar:true});eq(rpcs.length,1,'sin permiso de captura no intenta guardar');box.puedeEditarTrabajador=()=>true;
 // Primera quincena: sólo informa y nunca detiene.
 box.rangoRetencion=()=>['2026-12-01','2026-12-15'];m=await box.isrQAplicarModelo(modelo,{});eq(m.filas.map(f=>[f.sueldo,f.neto,f.isr_quincena.metodo]),modelo.filas.map(f=>[f.sueldo,f.neto,'MENSUAL']));falla=true;eq(await box.isrQAplicarModelo(modelo,{}),modelo);
 box.rangoRetencion=()=>['2026-12-16','2026-12-31'];await assert.rejects(box.isrQAplicarModelo(modelo,{}),/No se verificó/);n++;falla=false;
 box.rangoRetencion=()=>['2026-09-16','2026-09-30'];eq(await box.isrQAplicarModelo(modelo,{}),modelo,'antes de octubre de 2026 no aplica');box.rangoRetencion=()=>['2026-12-16','2026-12-31'];

 // 6. Pantalla: opción por persona e importación de varios archivos.
 const e={},el=id=>e[id]||(e[id]={value:'',innerHTML:'',textContent:'',disabled:false});box.$=id=>el(id);box.sha256Hex=async()=>'d'.repeat(64);
 resp=conNOI;box.window._ISRQ={obra:'O'};el('iq-quincena').value='2026-12-16';await box.isrQCargar();let h=el('iq-out').innerHTML;
 ok(/<th>Ajuste anual<\/th>/.test(h)&&(h.match(/<select/g)||[]).length===5,'una opción por persona');ok(/Ajuste anual de DARIO PRUEBA FICTICIA"[^>]*><option value="si">Sí<\/option><option value="no" selected>/.test(h),'ya viene en No para quien no trabajó el año completo');ok(/Ajuste anual de BETO PRUEBA FICTICIA"[^>]*><option value="si" selected>/.test(h));ok(/Quitar lo importado/.test(h));
 rpcs.length=0;await box.isrQMarcarAnual({value:'no'},'w2');eq(rpcs[0],{p_accion:'ANUAL',p_datos:{obra_id:'O',desde:'2026-12-16',hasta:'2026-12-31',trabajador_id:'w2',aplica:false,confirmado:true}});
 el('iq-quincena').value='2026-11-16';await box.isrQCargar();ok(!/<select/.test(el('iq-out').innerHTML),'fuera de diciembre no aparece');
 const archivo=(name,wb)=>({name,arrayBuffer:async()=>XLSX.write(wb,{type:'array',bookType:'xlsx'})});
 resp=datos();el('iq-file').files=[archivo('anual.xls',libro('Anual',Q2)),archivo('mensual.xls',libro('Mensual',Q1)),archivo('malo.xls',libro('Mensual',Q1,{rotulo:'Otro'})),archivo('repetido.xls',libro('Mensual',Q1))];await box.isrQLeerArchivo();h=el('iq-out').innerHTML;
 eq(box.window._ISRQ.propuestas.map(p=>[p.tipo,p.q.desde,p.filas.length]),[['MENSUAL','2026-12-01',5],['ANUAL','2026-12-16',4]],'los dos desgloses de diciembre en una sola carga');ok(/malo\.xls: El archivo no es/.test(h)&&/repetido\.xls: otro archivo de esta selección, del mismo tipo y periodo, ya trae a #1, #2/.test(h)&&/Guardar 5 de la 1\.ª quincena de diciembre de 2026 y 4 de la 2\.ª quincena/.test(h));
 rpcs.length=0;await box.isrQConfirmar();const env=rpcs.filter(x=>x.p_accion==='GUARDAR').map(x=>x.p_datos);eq(env.map(x=>[x.desde,x.archivo_nombre,x.filas.length,x.confirmado,x.automatico]),[['2026-12-01','mensual.xls',5,true,undefined],['2026-12-16','anual.xls',4,true,undefined]]);eq(el('iq-quincena').value,'2026-12-16');

 // 7. Casos encontrados en la revisión independiente.
 resp=datos();const c2={desde:'2026-11-16',hasta:'2026-11-30',dias:15};
 // Casi toda la quincena sin pago: el descuento puede pasar del sueldo y aun así queda lo trabajado.
 for(const w of G)for(let d=1;d<=15;d++){const f=box.descuentoFaltasQuincenal(w,d,0,15,0,c2),x={...w,incidencias:[{id:'d',tipo:'FALTA',monto:f.monto,faltas:d}]},a=auto(x,datos(),'2026-11-16');eq(a.gravable_actual,f.conFaltas.bruto,`${d} días sin pago con SD ${w.sd}`);
  const neto=box.isrQAplicarFila({w:x,fin:false,sueldo:w.sal_semanal,prevision:0,incidencias:f.monto,creditos:0,otras:0,neto:0,costo:9000,items:[]},a).neto;ok(neto>=0&&Math.abs(neto-Math.max(0,f.conFaltas.bruto-(f.conFaltas.bruto>0?f.conFaltas.imssObr:0)-a.resultado.isr_quincenal))<.02,'el neto es lo trabajado menos IMSS e ISR');}
 {const x={...G[1],incidencias:[{id:'d',tipo:'INCIDENCIA',monto:G[1].sal_semanal+200.5}]},a=auto(x,datos(),'2026-11-16');ok(a.gravable_actual>0&&/días completos/.test(a.notas.join()),'descuento libre mayor que el sueldo');}
 // Primera quincena pagada: un aumento posterior no la cambia, y al recalcularla usa el salario de entonces.
 {const w=G[1],a=auto(w,datos(),'2026-12-01'),s={...sop.limpio(a),id:'P',revision:1,vigente:true},sube={...w,sd:520,sdi:545.64,sd_cambio:{antes:w.sd,despues:520,fecha:'2026-12-18'}};sube.sal_semanal=box.nominaQuincenal(sube,{dias:15,desde:'2026-12-16',hasta:'2026-12-31'}).neto;
  const e1=box.isrQElegir(sube,sube,datos({filas:[s]}),Q('2026-12-01'));eq([e1.nueva,e1.fuente.id],[false,'P']);const e2=box.isrQElegir(sube,sube,datos({filas:[s]}),Q('2026-12-01'),{recalcular:true}).fuente;eq([e2.gravable_actual,e2.resultado.isr_quincenal],[a.gravable_actual,a.resultado.isr_quincenal]);ok(/esta quincena se calculó con/.test(e2.notas.join())&&!/no es el neto/.test(e2.notas.join()));}
 // Reingreso: los meses se cuentan desde el alta; lo que cobró antes de una baja del mismo mes también cuenta.
 {const w={...G[1],fecha_reingreso:'2026-10-05',anual_aplica:true},t={meses:[10,11],gravable:28000,isr:2500,subsidio:0};eq(elegir(w,w,datos({anual:{w2:t}})).fuente.importar_anual,true,'faltan los meses de antes de la baja');
  const x={...G[1],fecha_reingreso:'2026-11-20'},q1=auto(G[1],datos(),'2026-11-01'),a=auto(x,datos({primera:[{...sop.limpio(q1),incidencias_iguales:false}]}),'2026-11-16');eq([a.gravable_acumulado,a.isr_acumulado,a.acumulado_origen,a.dias_subsidio],[q1.gravable_actual,q1.resultado.isr_quincenal,'GUARDADO',26]);eq(auto(x,datos(),'2026-11-16').acumulado_origen,'SIN_PERIODO');}
 // Entró ya comenzada la segunda de diciembre: esa quincena es todo su mes, no se proyecta como si hubiera trabajado completo.
 {const w={...G[3],fecha_alta:'2026-12-24'},a=auto(w,datos(),'2026-12-16'),N=box.nominaQuincenal(w,{dias:15,desde:'2026-12-16',hasta:'2026-12-31'});eq([a.metodo,a.dias_fiscales],['MENSUAL',15.21]);ok(a.resultado.isr_quincenal<a.isr_ordinario&&Math.abs(a.isr_ordinario-N.isr*8/16)<.01);}
 ok(/horas extra.*«Ajustado»/.test(auto({...G[0],jornada_mes:true},datos(),'2026-11-16').notas.join()),'horas extra gravadas del mes');
 // El anual no alcanza: el mensaje dice qué hacer.
 {const a={...auto(G[1],datos(),'2026-12-16'),metodo:'ANUAL',gravable_acumulado:260000,isr_acumulado:0,subsidio_acumulado:0};delete a.resultado;assert.throws(()=>box.isrQAplicarFila(fila(G[1],0),a),/ajuste anual le retiene \$[\d,.]+ y en esta quincena no le alcanza\. Cambia su «Ajuste anual» a No/);n++;}
 // Falta capturada después de importar el Anual: se avisa que NOI pudo traerla ya.
 {const f=box.descuentoFaltasQuincenal(G[2],1,0,15,0,{desde:'2026-12-16',hasta:'2026-12-31',dias:15}),w={...G[2],incidencias:[{id:'d',tipo:'FALTA',monto:f.monto,faltas:1}]},vieja=datos({filas:guardadas.map(x=>({...x,vigente:false}))}),a=elegir(w,w,vieja).fuente;eq([a.metodo,a.acumulado_origen,a.noi_anual.gravable_quincena],['ANUAL','NOI',guardadas[2].gravable_actual]);ok(/impórtalo otra vez/.test(a.notas.join()));
  eq(elegir(w,w,datos({filas:[{...sop.limpio(a),id:'S',revision:2,vigente:false}]})).fuente.notas.length,1,'el aviso se conserva en los cálculos siguientes');ok(!/impórtalo/.test(elegir(G[2],G[2],vieja).fuente.notas.join()));}
 // Diciembre: un ajuste del mes guardado por la versión anterior no vale; «Sí» sin acumulados no reabre una quincena terminada.
 {const viejo={...sop.limpio({...auto(G[3],datos(),'2026-11-16'),desde:'2026-12-16',hasta:'2026-12-31'}),id:'V',revision:1,vigente:true,origen:'NOI'};delete viejo.metodo;const r=elegir(G[3],G[3],datos({filas:[viejo]}));eq([r.nueva,r.fuente.metodo,r.fuente.resultado.delta_isr],[true,'MENSUAL',0]);
  const si={...G[1],anual_aplica:true},m0=elegir(si,si,datos()).fuente,sm={...sop.limpio(m0),id:'M',revision:1,vigente:true};eq([m0.importar_anual,elegir(si,si,datos({filas:[sm]})).nueva],[true,false]);
  const noi={...sm,origen:'NOI'};eq([elegir(si,si,datos({filas:[noi]})).nueva,elegir(si,si,datos({filas:[noi]})).fuente.importar_anual],[false,true],'el Mensual de NOI se respeta mientras no haya acumulados');
  box.today=()=>'2027-01-11';const caro={...si,sd:600,sdi:629.58};caro.sal_semanal=box.nominaQuincenal(caro,{dias:15,desde:'2026-12-16',hasta:'2026-12-31'}).neto;bad(()=>elegir(caro,caro,datos({filas:[{...sm,vigente:false}]})),/ya terminó/);box.today=()=>'2026-12-20';}
 // Sin cambio de ISR también se protege la previsión que la cuenta no puede ver o que no cuadra.
 for(const [k,rx] of [['prevision_reservada',/tu cuenta no puede ver/],['prevision_descuadre',/control interno salarial no es el de la ficha/]]){const w={...G[3],[k]:true},a=elegir(w,w,datos()).fuente;eq(a.resultado.delta_isr,0);bad(()=>box.isrQAplicarFila(fila(w,0),a),rx);eq(box.isrQAplicarFila(fila(w,900),a).neto,r2(w.sal_semanal+900));}
 // El importe del servidor manda si difiere un centavo; más de eso no es la misma cuenta.
 {const a=auto(G[1],datos(),'2026-11-16'),con=d=>({...sop.limpio(a),id:'X',revision:1,resultado:{...sop.limpio(a.resultado),isr_quincenal:r2(a.resultado.isr_quincenal+d),delta_isr:r2(a.resultado.delta_isr+d)}});eq(box.isrQAplicarFila(fila(G[1],1500),con(.01)).isr_mensual.delta_isr,r2(a.resultado.delta_isr+.01));bad(()=>box.isrQAplicarFila(fila(G[1],1500),con(.02)),/difiere del respaldo/);}
 // op.solo guarda sólo a esas personas y el renglón sin guardar dice qué había en la base.
 {box.rangoRetencion=()=>['2026-12-16','2026-12-31'];resp=datos({filas:[{...sop.limpio(auto(G[3],datos(),'2026-12-16')),id:'Z',revision:1,vigente:false,resultado:{isr_quincenal:1,delta_isr:-5}}]});rpcs.length=0;const m1=await box.isrQAplicarModelo(modelo,{});eq(rpcs.length,1);eq(m1.filas.map(f=>f.isr_mensual.delta_guardado),[undefined,undefined,-5]);
  await box.isrQAplicarModelo(modelo,{guardar:true,solo:['w4']});eq(rpcs.filter(x=>x.p_accion==='GUARDAR').map(x=>x.p_datos.filas.map(f=>f.trabajador_id)),[['w4']]);}
 // Importar: un archivo por registro patronal, avisos por persona y quien queda fuera del anual por la regla.
 {const parte=(xs,t,q)=>{const wb=libro(t,q),h=wb.Sheets[wb.SheetNames[0]],rows=XLSX.utils.sheet_to_json(h,{header:1,defval:''}).filter(x=>!/^\d+$/.test(String(x[0]).trim())||xs.includes(Number(x[0]))),w2=XLSX.utils.book_new();XLSX.utils.book_append_sheet(w2,XLSX.utils.aoa_to_sheet(rows),'D');return w2;};
  resp=datos();el('iq-file').files=[archivo('a.xls',parte([1,2],'Anual',Q2)),archivo('b.xls',parte([3],'Anual',Q2)),archivo('m.xls',parte([3,4],'Mensual',Q2))];await box.isrQLeerArchivo();const ps=box.window._ISRQ.propuestas;h=el('iq-out').innerHTML;
  eq(ps.map(p=>[p.tipo,p.filas.map(x=>x.fila.no_trab),p.faltan.map(w=>w.no_trab)]),[['MENSUAL',[4],[]],['ANUAL',[1,2],[]],['ANUAL',[3],[5]]]);ok(/#3 [^(]+\(también viene en el Anual/.test(h)&&/retención normal mientras no se importe su acumulado del año: #5 ELSA/.test(h),h);
  const completo={meses:[1,2,3,4,5,6,7,8,9,10,11],gravable:120000,isr:3000,subsidio:5000};resp=datos({anual:{w5:completo,w1:{...completo,gravable:395000}}});const k=box.isrQProponer(leer(parte([2],'Anual',Q2)),resp);eq([k.ausentes.anual.map(x=>x.p.no_trab),k.ausentes.normal.map(x=>x.p.no_trab),k.ausentes.acumulado.map(x=>x.p.no_trab)],[[5],[1,4],[3]]);
  const t=box.isrQTabla(resp,Q('2026-12-16'));ok(/Ajuste anual de ANA PRUEBA FICTICIA"[^>]*><option value="si">Sí<\/option><option value="no" selected>/.test(t)&&/Ajuste anual de CARLA PRUEBA FICTICIA"[^>]*><option value="si" selected>/.test(t),'pasa de $400,000: «No»; sólo falta el acumulado: «Sí»');
  const q=proponer(libro('Mensual',Q1,{alterar:{2:{3:6000,22:0}}})),bruto=6000,F2=30.416666666666668/15.21,b=bruto*F2,tt=tasa(box.ISR_M,b),z=proponer(libro('Mensual',Q1,{alterar:{2:{3:bruto,22:Math.round(tt.imp/F2*1e4)/1e4}}})).filas.find(x=>x.fila.no_trab===2);eq(q.filas.length,4);ok(z.resultado.delta_isr<0&&z.fila.isr_ordinario===auto(G[1],datos(),'2026-12-01').isr_ordinario&&/NOI gravó/.test(z.fila.notas.join()),'la diferencia de la primera quincena se ve y su nota se guarda');}

 // 8. Casos de la segunda revisión.
 const nov1={desde:'2026-11-01',hasta:'2026-11-15',dias:15},inc=(id,monto,x={})=>({id,tipo:'FALTA',monto,...x}),guardada=(a,x={})=>({...sop.limpio(a),id:'G',revision:1,vigente:true,...x}),filaCon=(w,prev,m)=>({...fila(w,prev),incidencias:m,neto:r2(Math.max(0,w.sal_semanal+prev-m)),costo:0});
 // Sin trabajar ningún día, otro descuento encima no le inventa un pago; y con los días que sean, un descuento más no sube el neto.
 for(const w of G)for(const d of ['2026-11-16','2026-12-16']){const q=Q(d),c={desde:q.desde,hasta:q.hasta,dias:q.dias},todas=box.descuentoFaltasQuincenal(w,q.dias,0,q.dias,0,c).monto,x={...w,incidencias:[inc('a',todas,{faltas:q.dias}),inc('b',300,{faltas:1})]},a=auto(x,datos(),d);eq([a.gravable_actual,a.resultado.delta_isr],[0,0]);
  eq(box.isrQAplicarFila(filaCon(x,0,r2(todas+300)),a).neto,0);eq(box.isrQAplicarFila(filaCon(x,1500,r2(todas+300)),a).neto,1200,'la previsión alcanza: no se detiene el centro');}
 // Costo: el sueldo ya ajustado menos lo descontado, nunca negativo ni inflado por la previsión.
 {const w=G[2],f=box.descuentoFaltasQuincenal(w,12,0,15,0,c2),x={...w,incidencias:[inc('a',f.monto,{faltas:12})]},o=box.isrQAplicarFila(filaCon(x,3000,f.monto),auto(x,datos(),'2026-11-16'));eq(o.costo,r2(Math.max(0,o.sueldo-f.monto)));}
 // Reingreso posterior: la quincena es del ciclo anterior. Baja dentro de la primera y reingreso en la segunda: no se inventa lo cobrado.
 {const w={...G[1],fecha_baja:'2026-12-05',fecha_reingreso:'2026-12-12'};for(const d of ['2026-11-01','2026-11-16'])eq(sop.limpio(auto(w,datos(),d)),sop.limpio(auto(G[1],datos(),d)));eq(box.isrQIngreso(w,Q('2026-12-16')),'2026-12-12');eq(box.isrQIngreso({...w,fecha_baja:'2026-10-05'},Q('2026-11-16')),'2026-12-12','la baja fue antes: no trabajó esa quincena');
  const y={...G[1],fecha_baja:'2026-11-08',fecha_reingreso:'2026-11-18'},a=auto(y,datos(),'2026-11-16');eq([a.gravable_acumulado,a.acumulado_origen],[0,'SIN_PERIODO']);ok(/salió el 08\/11\/2026.*importa su «Ajustado»/.test(a.notas.join()));
  const n5={...G[1],fecha_baja:'2027-01-05',fecha_reingreso:'2027-01-12'};eq(elegir(n5,n5,datos()).fuente.importar_anual,true,'el reingreso del año siguiente no quita el ajuste anual');}
 // Entró a media primera quincena y además faltó: lo que guarda la primera es lo «ya retenido» de la segunda.
 for(const [alta,dias,f] of [['2026-11-04',12,1],['2026-11-06',10,2],['2026-11-04',12,0]]){const m=f?box.descuentoFaltasQuincenal(G[1],f,0,15,0,nov1).monto:0,xs=f?[inc('a',m,{faltas:f})]:[],w={...G[1],fecha_alta:alta,incidencias_q1:xs,ingresos:[{desde:'2026-11-01',ingreso:alta,sueldo_registrado:G[1].sal_semanal,importe:r2(G[1].sal_semanal*dias/15)}]},q1=auto({...w,incidencias:xs},datos(),'2026-11-01'),a=auto(w,datos({primera:[guardada(q1,{incidencias_iguales:true})]}),'2026-11-16');
  eq([a.gravable_acumulado,a.isr_acumulado],[q1.gravable_actual,q1.resultado.isr_quincenal]);ok(Math.abs(q1.resultado.isr_quincenal+a.resultado.isr_quincenal-a.resultado.isr_mensual)<.011);}
 // Primera importada de NOI: manda mientras no cambien sus incidencias; al quitarla o recalcularla, la segunda deja de usarla.
 {const w=G[1],q1=auto(w,datos(),'2026-11-01'),noi=guardada(q1,{origen:'NOI',gravable_actual:9000,incidencias_iguales:true}),a=auto(w,datos({primera:[noi]}),'2026-11-16');eq([a.gravable_acumulado,a.acumulado_origen,a.fuente_tipo],[9000,'NOI',undefined]);
  const f=box.descuentoFaltasQuincenal(w,5,0,15,0,nov1),x={...w,incidencias_q1:[inc('a',f.monto,{faltas:5})]},b=auto(x,datos({primera:[{...noi,incidencias_iguales:false}]}),'2026-11-16');eq([b.gravable_acumulado,b.isr_acumulado,b.acumulado_origen],[f.conFaltas.bruto,f.conFaltas.isr,'MOTOR']);ok(/se importó de NOI y después cambiaron sus incidencias/.test(b.notas.join()));
  const segunda=guardada(a),e=(d,op)=>box.isrQElegir(w,w,d,Q('2026-11-16'),op),hoy=box.today;box.today=()=>'2026-11-20';const r=e(datos({filas:[segunda],primera:[guardada(q1,{incidencias_iguales:true})]}));eq([r.nueva,r.fuente.gravable_acumulado,r.fuente.acumulado_origen],[true,q1.gravable_actual,'GUARDADO'],'quitar lo importado de la primera llega a la segunda');
  // Mismo ISR con otros acumulados: antes de terminar se actualiza (forman el del año); terminada, no se toca.
  const otra=guardada(a,{gravable_acumulado:9000.5});eq(e(datos({filas:[otra],primera:[noi]})).nueva,true);box.today=()=>'2026-12-02';eq(e(datos({filas:[otra],primera:[noi]})).nueva,false);box.today=()=>'2026-11-20';
  const t=box.isrQTabla(datos({filas:[segunda],primera:[noi]}),Q('2026-11-16'));ok(!/Quitar lo importado/.test(t)&&/usa el «Mensual» importado en la primera quincena/.test(t),'el botón sólo sale donde está lo importado');
  // Ajustado importado para la segunda: sigue valiendo aunque la plataforma recalcule con él.
  const aj=guardada(a,{origen:'NOI',vigente:false,gravable_acumulado:9500,isr_acumulado:1100});aj.resultado=sop.limpio(box.isrQCalcular({...aj,resultado:undefined}));const k=e(datos({filas:[aj]}),{recalcular:true}).fuente;eq([k.gravable_acumulado,k.acumulado_origen,k.fuente_tipo],[9500,'NOI','NOI_AJUSTADO']);const k2=e(datos({filas:[guardada(k)]}),{recalcular:true}).fuente;eq([k2.gravable_acumulado,k2.fuente_tipo],[9500,'NOI_AJUSTADO']);
  ok(/Quitar lo importado/.test(box.isrQTabla(datos({filas:[guardada(k)]}),Q('2026-11-16'))));
  // Sólo cambió la previsión: lo importado se queda y se pone al día su respaldo.
  const ren=e(datos({filas:[{...aj,vigente:true,renovar:true}]}));eq([ren.nueva,ren.fuente.gravable_acumulado,ren.fuente.origen],[true,9500,'NOI']);eq(e(datos({filas:[{...aj,vigente:true,renovar:false}]})).nueva,false);
  box.rangoRetencion=()=>['2026-11-16','2026-11-30'];resp=datos({filas:[{...aj,vigente:true,renovar:true}]});const mr=async op=>(await box.isrQAplicarModelo({sem:102,filas:[fila(w,1500)],items:[]},op)).filas[0].isr_mensual;eq([(await mr({})).renovar,(await mr({})).fuente_id],[true,'G']);resp=datos({filas:[{...aj,vigente:true,renovar:false}]});eq((await mr({})).renovar,undefined,'la marca no queda en la fotografía');box.rangoRetencion=()=>['2026-12-16','2026-12-31'];
  rpcs.length=0;await box.isrQGuardarAutomatico('O',Q('2026-11-16'),[ren.fuente]);eq('renovar' in rpcs[0].p_datos.filas[0],false);box.today=hoy;}
 // Mensual de la segunda de diciembre después del Anual: no quita el anual a quien lo lleva; con «No», guarda los acumulados por si cambia.
 {const p=proponer(libro('Mensual',Q2),conNOI);eq(p.filas.map(x=>x.fila.no_trab),[4]);eq(p.omitidas.map(o=>o.motivo.split(';')[0]),Array(4).fill('ya tiene importado su Anual'));eq(p.faltan,[]);
  const d=datos({filas:guardadas,personal:G.map(w=>w.id==='w2'?{...w,anual_aplica:false}:w)}),k=proponer(libro('Mensual',Q2),d).filas.find(x=>x.fila.no_trab===2);eq(k.fila.noi_anual.gravable_acumulado,149000);
  const completo={meses:[1,2,3,4,5,6,7,8,9,10,11],gravable:120000,isr:3000,subsidio:5000},z=proponer(libro('Mensual',Q2),datos({anual:{w5:completo}}));eq(z.filas.map(x=>x.fila.no_trab),[1,2,3,4]);ok(/le hace el ajuste anual con sus acumulados/.test(z.omitidas[0].motivo));}
 // Dos centros con el mismo número en archivos distintos: se comparan personas, no números.
 {const otro=libro('Mensual',Q1,{alterar:Object.fromEntries(G.map(w=>[w.no_trab,{1:'AJENA AL CENTRO '+w.no_trab}]))});resp=datos();el('iq-file').files=[archivo('ajeno.xls',otro),archivo('propio.xls',libro('Mensual',Q1))];await box.isrQLeerArchivo();const ps=box.window._ISRQ.propuestas;h=el('iq-out').innerHTML;eq(ps.map(p=>[p.filas.length,p.omitidas.length]),[[0,5],[5,0]]);ok(!/propio\.xls: otro archivo/.test(h)&&/Guardar 5 de la 1\.ª quincena de diciembre de 2026<\/button>/.test(h),'el botón sólo cuenta lo que se guarda');
  el('iq-file').files=[archivo('ajeno.xls',otro)];await box.isrQLeerArchivo();eq(box.window._ISRQ.propuestas[0].faltan.length,5,'quien no viene se avisa aunque su número sí esté');}
 // Diciembre: la primera no promete una corrección que no ocurre.
 {ok(/sólo se corrige con el ajuste anual/.test(box.isrQTabla(datos(),Q('2026-12-01')))&&/se corrige en el ajuste de la segunda/.test(box.isrQTabla(datos(),Q('2026-11-01'))));ok(/sólo se corrige con el ajuste anual/.test(box.isrQVistaPropuesta({...proponer(libro('Mensual',Q1)),data:datos(),archivo_nombre:'x'})));}
 // 9. Casos de la tercera revisión.
 // La primera guardada de quien, según su ficha corregida, entró después, no se le descuenta; se avisa.
 {const w={...G[1],fecha_alta:'2026-11-16'},s=guardada(auto(G[1],datos(),'2026-11-01'),{incidencias_iguales:true}),a=auto(w,datos({primera:[s]}),'2026-11-16'),b=auto(w,datos(),'2026-11-16');eq([a.gravable_acumulado,a.isr_acumulado,a.resultado.isr_quincenal],[0,0,b.resultado.isr_quincenal]);ok(/entró el 16\/11\/2026: no se cuenta/.test(a.notas.join())&&!b.notas.length);}
 // Baja y reingreso que no tocan la primera quincena: ni se pide su «Ajustado» ni se dice que reingresó en el mes.
 for(const x of [{fecha_alta:'2026-11-17',fecha_baja:'2026-11-20',fecha_reingreso:'2026-11-25'},{fecha_alta:'2026-11-17',fecha_baja:'2026-12-05',fecha_reingreso:'2026-12-12'}])ok(!/Ajustado|reingresó/.test(auto({...G[1],...x},datos(),'2026-11-16').notas.join()));
 // Salió dentro de la quincena y reingresó cuando ya había terminado: lo paga su finiquito, aquí no hay gravable ni días negativos.
 {const w={...G[1],fecha_baja:'2026-11-20',fecha_reingreso:'2026-12-05'},a=auto(w,datos(),'2026-11-16');eq([a.gravable_actual,a.dias_subsidio,a.resultado.isr_quincenal],[0,15,0]);ok(/no trabajó la quincena/.test(a.notas.join()));eq(box.isrQIngreso({...w,fecha_baja:'2026-11-30'},Q('2026-11-16')),G[1].fecha_alta,'salió el último día: sí la trabajó');
  const z={...G[1],fecha_alta:'2026-12-02'},b=auto(z,datos(),'2026-11-16');eq([b.gravable_actual,b.dias_subsidio,b.resultado.isr_quincenal],[0,0,0]);}
 // Ajustado importado y después faltas de la primera: el servidor lo da por no vigente y se calcula con las de hoy.
 {const w=G[1],f=box.descuentoFaltasQuincenal(w,5,0,15,0,nov1),x={...w,incidencias_q1:[inc('a',f.monto,{faltas:5})]},q1=auto(w,datos(),'2026-11-01'),a=auto(w,datos({primera:[guardada(q1,{incidencias_iguales:true})]}),'2026-11-16');
  for(const extra of [{origen:'NOI'},{acumulado_origen:'NOI',fuente_tipo:'NOI_AJUSTADO'}])for(const primera of [[],[guardada(q1,{origen:'NOI',incidencias_iguales:false})]]){const hoy=box.today;box.today=()=>'2026-11-28';const s=guardada(a,{...extra,vigente:false,q1_iguales:false}),r=box.isrQElegir(x,x,datos({filas:[s],primera}),Q('2026-11-16'));eq([r.nueva,r.fuente.gravable_acumulado,r.fuente.isr_acumulado,r.fuente.fuente_tipo],[true,f.conFaltas.bruto,f.conFaltas.isr,'NOI_AJUSTADO_ANTERIOR']);ok(!box.isrQImportado(r.fuente)&&/impórta(lo|la) otra vez/.test(r.fuente.notas.join()));
   const v=box.isrQElegir(w,w,datos({filas:[{...s,vigente:true,q1_iguales:true}]}),Q('2026-11-16')).fuente;eq(v.gravable_acumulado,a.gravable_acumulado,'sin cambios manda lo importado');box.today=hoy;}}
 // Diciembre terminado y una falta tardía: el Mensual tampoco quita el ajuste anual que hace la plataforma.
 {const hoy=box.today;box.today=()=>'2027-01-04';const completo={meses:[1,2,3,4,5,6,7,8,9,10,11],gravable:120000,isr:3000,subsidio:5000},d0=datos({anual:{w5:completo}}),s=guardada(elegir(G[4],G[4],d0).fuente,{id:'A5',vigente:false}),f=box.descuentoFaltasQuincenal(G[4],1,0,15,0,{desde:'2026-12-16',hasta:'2026-12-31',dias:15});eq(s.metodo,'ANUAL');
  const z=proponer(libro('Mensual',Q2),datos({anual:{w5:completo},filas:[s],personal:G.map(w=>w.id==='w5'?{...w,incidencias:[inc('t',f.monto,{faltas:1})]}:w)}));ok(!z.filas.some(x=>x.fila.no_trab===5)&&z.omitidas.some(o=>/le hace el ajuste anual con sus acumulados/.test(o.motivo)));const m=guardada({...sop.limpio(proponer(libro('Mensual',Q2),datos()).filas.find(x=>x.fila.no_trab===5).fila)},{id:'M5',vigente:false});ok(proponer(libro('Mensual',Q2),datos({anual:{w5:completo},filas:[m],personal:G.map(w=>w.id==='w5'?{...w,incidencias:[inc('t',f.monto,{faltas:1})]}:w)})).filas.some(x=>x.fila.no_trab===5),'quien ya llevaba el Mensual de NOI lo puede volver a importar');box.today=hoy;}
 console.log('PASS ISR quincenal automático: '+n+' comprobaciones; retención normal, ajuste del mes y anual, opción por trabajador, importación de los tres desgloses, nómina y pantalla.');
})().catch(x=>{console.error(x);process.exitCode=1;});
