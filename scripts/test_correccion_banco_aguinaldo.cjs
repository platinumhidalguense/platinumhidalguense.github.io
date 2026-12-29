// Conciliador de aguinaldo: la nómina semanal no se toma por aguinaldo, el reporte NOI de otro año o centro se avisa, el recibo de
// otra empresa se rechaza, y una respuesta perdida o un segundo clic no repite ni oculta lo guardado. Código real (74 y 88 con 114 y
// 115) en DOM sintético; el servidor se simula. Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=12)=>{for(let i=0;i<k;i++)await new Promise(r=>setTimeout(r,4));};
const {window,document}=parseHTML('<html><body><div id="modals"></div></body></html>');
const OBRA={id:'O1',nombre:'CENTRO UNO',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',activa:true},OTRA={...OBRA,id:'O2',nombre:'CENTRO DOS'};
const NOMBRES=['PEREZ JUAN','LOPEZ ANA','GARCIA LUIS','RUIZ EVA','SOTO RAUL','MORA INES'];
const WS=NOMBRES.map((x,i)=>({id:'t'+(i+1),obra_id:'O1',no_trab:i+1,estatus:'ACTIVO',eliminado:false,primer_apellido:x.split(' ')[0],nombres:x.split(' ')[1],curp:'CURP'+i,cuenta:i<4?'012345100'+i:null,clabe:i<4?'01218000123451000'+i:null,banco:i<4?'BBVA':null}));
const code=[];
for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules){const s=fs.readFileSync(p,'utf8');for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ERRORES_CLAROS','ESTADOS_CLAROS','ISR_M','F_SEM','PERIODOS','ISR_TABLA','SEMANA1','ERRORES_CLAROS'].includes(x.id.name)))code.push(s.slice(node.start,node.end));}
const preguntas=[];let acepta=true;const toasts=[],llamadas=[],descargas=[];let pagos=[],cheques=[],responder=()=>null;
const importe=i=>1000+i*100+0.01*i,items=WS.map((w,i)=>({trabajador_id:w.id,numero:w.no_trab,nombre:NOMBRES[i],pago:i<4?'TRANSFERENCIA':'CHEQUE',transferir:importe(i)*2,bruto:importe(i)*2,neto:importe(i)*2,isr:0,partes:[1,2].map(parte=>({parte,fecha:parte===1?'2026-12-04':'2026-12-18',transferir:importe(i)}))}));
const exp={id:'exp1',folio:1,ejercicio:2026,revision:3,paso_actual:4,estado:'ABIERTO',empresa_codigo:'PLATINUM',snapshot:{partes:2,fechas:['2026-12-04','2026-12-18'],items},snapshot_sha256:'c'.repeat(64),noi:null};
const abrirResp=()=>({expediente:exp,resumen:{noi:{cero:true,guardado:true,diferencias:0},personas:items.map(i=>{const p=[1,2].map(k=>pagos.filter(x=>x.trabajador_id===i.trabajador_id&&x.parte===k).reduce((t,x)=>t+x.importe,0));return {...i,pagado:p[0]+p[1],pagado_partes:p,estado_pago:p[0]+p[1]?'PARCIAL':'PENDIENTE',estado_timbrado:'COINCIDE',cfdi:[],cheques:cheques.filter(q=>q.trabajador_id===i.trabajador_id)};}),
  totales:{personas:6,transferir:0,isr:0,neto:0,pagado:0,pagados:0,timbrados_coinciden:6}},pagos,archivos:[],timbrados:[],cheques,permisos:{aprobar:true},solo_lectura:false});
const propuestas=new Map(),estado=new Map();
const sb={storage:{from:()=>({upload:async()=>({error:null})})},rpc:async(fn,a)=>{const acc=a.p_accion||'',d=a.p_datos||{};llamadas.push({fn,acc,d:JSON.parse(JSON.stringify(d))});
 const propia=responder(fn,acc,d);if(propia)return propia;
 if(fn==='control_conciliador_aguinaldo_conflictos')return {data:{conflictos:[]},error:null};
 if(fn==='registrar_descarga')return {data:null,error:null};
 if(fn!=='control_conciliador_aguinaldo')return {data:null,error:{message:'RPC no simulada '+fn+'/'+acc}};
 if(acc==='ABRIR')return {data:abrirResp(),error:null};if(acc==='CANDIDATOS')return {data:{huella:'H',filas:items.slice(4).map(i=>({trabajador_id:i.trabajador_id,numero:i.numero,nombre:i.nombre,parte:1,importe:i.partes[0].transferir,elegible:!cheques.some(q=>q.trabajador_id===i.trabajador_id),motivo:''}))},error:null};
 if(acc==='REGISTRAR_TIMBRADO')return {data:{estado_timbrado:'COINCIDE'},error:null};if(acc==='GUARDAR_NOI')return {data:{cero:true,diferencias:0},error:null};if(acc==='PASO')return {data:{revision:3},error:null};
 if(acc==='ARCHIVO_INICIAR')return {data:{id:'a-'+d.nombre,estado:estado.get(d.nombre)||'ARCHIVADO',revision:1,ruta:'r'},error:null};
 if(acc==='PROPUESTA'){propuestas.set(d.archivo_id,d.propuesta);return {data:{id:d.archivo_id,estado:'LEIDO',revision:2},error:null};}
 if(acc==='IMPORTAR_BANCO'){const rs=propuestas.get(d.archivo_id).records.filter(r=>r.seleccionado);pagos=[...pagos,...rs.map((r,i)=>({id:d.archivo_id+i,trabajador_id:r.trabajador_id,parte:r.parte,importe:Number(r.importe),estado:'EXITOSO',fecha_pago:r.fecha,medio:'TRANSFERENCIA'}))];return {data:{archivo_id:d.archivo_id,importados:rs.length,reutilizados:0},error:null};}
 if(acc==='EXPEDIR_CHEQUE'){cheques=cheques.map(q=>q.id===d.cheque_id?{...q,estatus:'EXPEDIDO',num_cheque:d.num_cheque,consecutivo:d.consecutivo}:q);return {data:{},error:null};}
 return {data:null,error:{message:'Acción no simulada '+acc}};}};
const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setImmediate,setTimeout,clearTimeout,TextDecoder,TextEncoder,Uint8Array,DOMParser:window.DOMParser,XLSX:{...XLSX,writeFile:(wb,nombre)=>descargas.push({wb,nombre})},
 crypto:require('node:crypto').webcrypto,OBRA,OBRAS:[OBRA,OTRA],WORKERS:WS,USER:{id:'u'},EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM'}},CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81},empresa_PLATINUM:{rfc:'AAA-010101-AA1'}},confirm:m=>(preguntas.push(m),acepta),prompt:()=>null,scrollTo:()=>{},sb};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtD=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'';
const today=()=>'2026-12-10';
`+code.join('\n'),box);
for(const m of ['58-conciliador-core','44-respaldo-recibos','72-aguinaldo-nucleo','74-aguinaldo-corrida','114-guardado-confirmado','115-contexto-archivo-noi','88-conciliador-aguinaldo'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
Object.assign(box,{modal:h=>{document.getElementById('modals').innerHTML='<div class="overlay"><div class="modal">'+h+'</div></div>';},toast:(s,t)=>toasts.push({s,t}),puedeEditarTrabajador:()=>true,razonSocialEmpresa:()=>'RAZÓN FICTICIA',pdfBytesToText:async b=>{const t=new TextDecoder().decode(b);if(t==='DAÑADO')throw Error('El PDF está dañado');return t;}});
const CA=box.PLATINUM_CONCILIADOR_AGUINALDO,P=CA._pruebas,$=id=>document.getElementById(id),q=s=>document.querySelector(s);
const click=el=>{assert(el,'elemento inexistente');el.dispatchEvent(new window.Event('click',{bubbles:true}));},cag=(a,x='')=>click(q(`[data-cag="${a}"]${x}`));
const imp=v=>Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),r2=v=>Math.round(v*100)/100;
const comprobante=(nombre,is,dif=0,cabeza='')=>{const xs=is.map((i,k)=>[i,r2(importe(i)+(k?0:dif))]),texto=`${cabeza} Resumen general Número de registros: ${xs.length} Importe total: ${imp(xs.reduce((t,x)=>t+x[1],0))} `+xs.map(([i,v])=>`04/12/2026 *${WS[i].cuenta.slice(-4)} ${NOMBRES[i]} EXITOSO ${imp(v)} MXP`).join(' ');return archivo(nombre,texto);};
const archivo=(name,texto)=>({name,size:texto.length,type:'application/pdf',arrayBuffer:async()=>new TextEncoder().encode(texto).buffer});
const subir=async (files,id='cag-banco')=>{const el=$(id);Object.defineProperty(el,'files',{value:files,configurable:true});el.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(40);};

const corte={data:null,error:{message:'TypeError: Failed to fetch'}},panel=()=>$('cag').textContent.replace(/\s+/g,' '),veces=a=>llamadas.filter(x=>x.acc===a).length;
const libro=(cabeza,dif=0)=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([[cabeza],[],['NO. EMPLEADO','NOMBRE','CURP','PERCEPCIONES','ISR','NETO'],...WS.map((w,i)=>[w.no_trab,NOMBRES[i],w.curp,items[i].neto,0,r2(items[i].neto+dif)])]),'NOMINA');return new Uint8Array(XLSX.write(wb,{type:'array',bookType:'xlsx'}));};
const excel=(name,b)=>({name,size:b.length,type:'',arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)});
const xml=(i,rfc)=>`<?xml version="1.0"?><cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:nomina12="http://www.sat.gob.mx/nomina12" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="4.0" Total="${items[i].neto.toFixed(2)}" TipoDeComprobante="N"><cfdi:Emisor Rfc="${rfc}"/><cfdi:Receptor Rfc="XAXX010101000"/><cfdi:Complemento><nomina12:Nomina TipoNomina="E" FechaPago="2026-12-04" FechaInicialPago="2026-12-04" FechaFinalPago="2026-12-04" TotalPercepciones="${items[i].neto.toFixed(2)}" TotalDeducciones="0.00"><nomina12:Receptor Curp="${WS[i].curp}" NumEmpleado="${WS[i].no_trab}"/><nomina12:Percepciones><nomina12:Percepcion TipoPercepcion="002" Concepto="AGUINALDO" ImporteGravado="0.00" ImporteExento="${items[i].neto.toFixed(2)}"/></nomina12:Percepciones></nomina12:Nomina><tfd:TimbreFiscalDigital UUID="A1A1A1A1-1111-4222-8333-44444444444${i}" SelloSAT="${'S'.repeat(60)}"/></cfdi:Complemento></cfdi:Comprobante>`;
(async()=>{
 // 1) PDF de la nómina semanal del mismo día: avisa, no viene marcado y exige confirmarlo; el comprobante del aguinaldo sigue igual.
 await CA.abrirExpediente('exp1',2);await tick();
 await subir([comprobante('nomina.pdf',[0,1],-300.5,'Pago global de nomina · Semana 37')]);let l=P.estado().banco.lectura;
 eq([l.dice_semana,l.records.map(r=>[r.trabajador_id,r.seleccionado])],[37,[['t1',false],['t2',true]]],'dice semana y no aguinaldo: sólo queda marcado lo que coincide al centavo');
 ok(/parece de la nómina semanal/.test(panel())&&/Importe distinto al esperado/.test(panel()),'aviso visible en el comprobante y en la persona');
 for(const r of l.records){r.dia=r.fecha;r.fecha='2026-12-05';r.sel=r.seleccionado;r.seleccionado=false;}P.pintar();ok(!/segunda parte del aguinaldo/.test(panel()),'de una nómina semanal no se dan los pasos para registrar una segunda parte');
 for(const r of l.records){r.fecha=r.dia;r.seleccionado=r.sel;delete r.dia;delete r.sel;}
 acepta=false;preguntas.length=0;P.estado().banco.lectura.records[0].seleccionado=true;P.pintar();cag('importar-banco');await tick(20);
 ok(/semana 37/.test(preguntas[0])&&/PEREZ JUAN/.test(preguntas[0])&&/AGUINALDO/.test(preguntas[0]),'pregunta con la persona y el importe');eq([veces('IMPORTAR_BANCO'),pagos.length],[0,0],'si dice que no, no se registra nada');acepta=true;
 await CA.abrirExpediente('exp1',2);await tick();await subir([comprobante('aguinaldo.pdf',[0,1],0,'AGUINALDO 2026')]);preguntas.length=0;
 ok(P.estado().banco.lectura.records.every(r=>r.seleccionado)&&!/parece de la nómina semanal/.test(panel()),'el comprobante del aguinaldo viene marcado, sin aviso');
 // 1b) Igual cuando el banco lo abrevia o dice quincena: un importe menor no se toma como primera parte del aguinaldo.
 for(const [cabeza,semana,dice] of [['Grupo NOMINA SEM 37',37,/nómina semanal:.*dice semana 37/],['Grupo NOMINASEM37',37,/nómina semanal:/],['Grupo NOMINA QUINCENA 23',undefined,/nómina quincenal:.*dice quincena y no menciona/]]){
  await CA.abrirExpediente('exp1',2);await tick();await subir([comprobante('n.pdf',[0,1],-300.5,cabeza)]);const l=P.estado().banco.lectura;
  eq([l.dice_semana,l.records.map(r=>r.seleccionado)],[semana,[false,true]],cabeza+': sólo queda marcado lo exacto');ok(dice.test(panel()),cabeza+': lo dice en pantalla');}
 await CA.abrirExpediente('exp1',2);await tick();await subir([comprobante('aguinaldo.pdf',[0,1],0,'AGUINALDO 2026')]);preguntas.length=0;
 // 2) Se registró y se perdió la respuesta: se relee el expediente y no se afirma que falló.
 responder=(fn,acc,d)=>acc==='IMPORTAR_BANCO'&&(pagos=[0,1].map(i=>({id:'p'+i,trabajador_id:'t'+(i+1),parte:1,importe:importe(i),estado:'EXITOSO',fecha_pago:'2026-12-04',medio:'TRANSFERENCIA'})))?corte:null;
 toasts.length=0;cag('importar-banco');await tick(30);responder=()=>null;
 ok(/ya se volvió a leer/.test($('cag-msg').textContent)&&!/No se guardó/.test($('cag-msg').textContent)&&P.estado().d.pagos.length===2,'dice que revise lo guardado y ya lo muestra');
 // 3) NOI de otro año y centro: se avisa y se pregunta; un archivo que no se lee no se confunde con el anterior.
 await CA.abrirExpediente('exp1',1);await tick();await subir([excel('AGUINALDO.xlsx',libro('AGUINALDO 2025 · CENTRO DOS'))],'cag-noi');
 ok(/no parece de este expediente/.test(panel())&&/2025/.test(panel())&&/CENTRO DOS/.test(panel()),'aviso de año y centro');
 acepta=false;preguntas.length=0;cag('guardar-noi');await tick();eq([preguntas.length,veces('GUARDAR_NOI')],[1,0],'pregunta antes de guardar');acepta=true;
 await subir([excel('AGUINALDO 2026.xlsx',libro('AGUINALDO 2026 · CENTRO UNO'))],'cag-noi');ok(!/no parece de este expediente/.test(panel()),'el reporte correcto no trae aviso');
 await subir([excel('vacio.xlsx',new Uint8Array([1]))],'cag-noi');ok(/vacio\.xlsx no se leyó/.test(panel())&&/es de AGUINALDO 2026\.xlsx/.test(panel()),'dice que la comparación es del archivo anterior');
 // Renglones que el lector de NOI descartó: se dicen, y se pregunta antes de guardar.
 const lector=box.ctrlExtraerFilasNOI;box.ctrlExtraerFilasNOI=(...a)=>Object.assign(lector(...a),{descartadas:[{hoja:'NOMINA',fila:9,texto:'E-900 PERSONA EXTRA 5000'}]});
 await subir([excel('AGUINALDO 2026.xlsx',libro('AGUINALDO 2026 · CENTRO UNO'))],'cag-noi');box.ctrlExtraerFilasNOI=lector;ok(/1 renglón del reporte no se pudo leer/.test(panel())&&/PERSONA EXTRA/.test(panel()),'renglón descartado a la vista');
 preguntas.length=0;cag('guardar-noi');await tick(20);eq([preguntas.length,veces('GUARDAR_NOI')],[1,1],'con confirmación sí se guarda');
 // 4) Recibo timbrado por otra empresa: no se registra. El de la empresa sí; sin RFC configurado sólo se avisa.
 await CA.abrirExpediente('exp1',3);await tick();const recibo=async(i,rfc)=>{llamadas.length=0;await subir([archivo('r'+i+'.xml',xml(i,rfc))],'cag-cfdi');return veces('REGISTRAR_TIMBRADO');};
 eq(await recibo(0,'BBB010101BB2'),0,'otra empresa: rechazado');ok(/emisor no corresponde/.test(panel()),'con su motivo');eq(await recibo(1,'AAA010101AA1'),1,'la empresa del centro: registrado');
 const rfc=box.CFGEMP.empresa_PLATINUM;delete box.CFGEMP.empresa_PLATINUM;eq(await recibo(2,'AAA010101AA1'),1,'sin RFC configurado se registra');ok(/no se comprobó la empresa/.test(panel()),'y se dice que no se comprobó');box.CFGEMP.empresa_PLATINUM=rfc;
 // 5) Cheques creados con la respuesta perdida: «Actualizar candidatos» los muestra con sus campos de folio.
 await CA.abrirExpediente('exp1',4);await tick();const ver=()=>document.querySelectorAll('[data-cag-num]').length,creados=()=>['t5','t6'].map((t,k)=>({id:'q'+(k+5),trabajador_id:t,parte:1,importe:importe(k+4),estatus:'PENDIENTE',num_cheque:null,consecutivo:null}));
 eq(ver(),0,'todavía sin cheques');cheques=creados();cag('candidatos');await tick(20);eq(ver(),2,'los dos cheques aparecen para capturar su folio');
 // 6) Expedir: un segundo clic no repite, la ventana queda ocupada y la respuesta perdida se reconoce.
 for(const [a,v] of [['num','8101'],['con','N-501']]){const el=q(`[data-cag-${a}]`);el.value=v;el.dispatchEvent(new window.Event('input',{bubbles:true}));el.dispatchEvent(new window.Event('change',{bubbles:true}));}
 cag('cheques-numerar');await tick(2);let soltar;const espera=new Promise(r=>soltar=r);const real=sb.rpc;let k=0;
 sb.rpc=async(fn,a)=>{if(a.p_accion!=='EXPEDIR_CHEQUE')return real(fn,a);await espera;const r=await real(fn,a);return ++k===1?corte:r;};llamadas.length=0;toasts.length=0;
 cag('cheques-expedir');await tick(4);const b=q('[data-cag="cheques-expedir"]');ok(b.disabled&&!!b.closest('.overlay').dataset.guardando&&/Expidiendo 1 de 2/.test($('cag-msg').textContent),'botón apagado, ventana ocupada y avance a la vista');
 click(b);soltar();await tick(40);sb.rpc=real;eq([llamadas.filter(x=>x.acc==='EXPEDIR_CHEQUE').map(x=>x.d.cheque_id),cheques.map(q=>q.estatus)],[['q5','q6'],['EXPEDIDO','EXPEDIDO']],'cada cheque se expide una vez');
 eq(toasts.at(-1)?.t,'ok','la respuesta perdida se reconoce: los dos quedaron expedidos');
 // 6b) Folios propuestos: siguen a los del centro, son editables y lo que la persona escribe o borra se respeta.
 vm.runInContext(fs.readFileSync('frontend/modulos/16-control-pagos-folios.js','utf8').split('\n').filter(l=>/^const (_cfNum|CF_LEJANO)=/.test(l)).join('\n'),box);
 const folios=(...xs)=>(fn=>fn==='cheques_folios_centro'?{data:{folios:xs.map(([num_cheque,consecutivo])=>({num_cheque,consecutivo})),justificados:[]},error:null}:null),vals=()=>[...document.querySelectorAll('[data-cag-num],[data-cag-con]')].map(x=>x.value);
 const pon=(sel,v)=>{const el=q(sel);el.value=v;el.dispatchEvent(new window.Event('change',{bubbles:true}));};
 cheques=[...creados(),{...creados()[0],id:'q9',parte:2}];responder=folios(['0512','512'],['0513','513'],['CANCELADO','']);await CA.abrirExpediente('exp1',4);await tick(20);
 eq(vals(),['0514','514','','','0515','515'],'propone la primera parte pendiente, con sus ceros; la segunda parte no');ok(/Numeración propuesta/.test($('cag').querySelector('[data-cag-folio]').textContent),'y dice que se compare con los impresos');
 cheques=creados();await CA.abrirExpediente('exp1',4);await tick(20);pon('[data-cag-num]','9001');pon('[data-cag-con]','A-007');cag('cheques-numerar');await tick(2);eq(vals(),['9001','A-007','9002','A-008'],'otra chequera: se renumera desde el renglón escrito');
 pon('[data-cag-num="q5"]','');pon('[data-cag-con="q5"]','');pon('[data-cag-num="q6"]','');pon('[data-cag-con="q6"]','');cag('candidatos');await tick(20);eq(vals(),['','','',''],'lo que se borró no se vuelve a llenar');
 await CA.abrirExpediente('exp1',4);await tick(20);preguntas.length=0;acepta=false;cag('cheques-expedir');await tick(10);ok(/cheque 0514 \/ 514/.test(preguntas[0])&&/Compara cada folio con el cheque impreso/.test(preguntas[0]),'la confirmación lista los folios propuestos');acepta=true;eq(cheques.map(q=>q.estatus),['PENDIENTE','PENDIENTE'],'sin confirmar no se expide');
 let dar;const tarde=new Promise(r=>dar=r),directo=sb.rpc;sb.rpc=async(fn,a)=>{if(fn==='cheques_folios_centro')await tarde;return directo(fn,a);};await CA.abrirExpediente('exp1',4);await tick(5);q('[data-cag-num]').value='77';dar();await tick(20);sb.rpc=directo;eq(vals(),['77','','',''],'si la persona ya estaba escribiendo, no se le cambia');
 responder=fn=>fn==='cheques_folios_centro'?corte:null;await CA.abrirExpediente('exp1',4);await tick(20);eq(vals(),['','','',''],'sin control de folios quedan vacíos, como siempre');responder=()=>null;
 // 7) La corrida: enviar a conciliación apaga su botón mientras responde el servidor.
 ok(/ocupado\(b,enviar,'Enviando…'\)/.test(fs.readFileSync('frontend/modulos/74-aguinaldo-corrida.js','utf8')),'«Enviar» no admite un segundo clic');
 console.log(`PASS conciliador de aguinaldo (archivos equivocados y respuestas perdidas): ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
