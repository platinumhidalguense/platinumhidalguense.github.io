// Conciliador de aguinaldo · segunda parte (10/12/2026): la corrida recalculada se envía sobre el expediente cuya primera parte
// ya se pagó. Código real (corrida 72/74, lectores 58/44, conciliador 88) con DOM sintético; el servidor se simula con las
// respuestas del contrato (la función vive en una migración privada y se prueba en el sandbox). Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=10)=>{for(let i=0;i<k;i++)await new Promise(r=>setTimeout(r,8));};
const {window,document}=parseHTML('<html><body><div id="modals"></div></body></html>');
const u=i=>'71000000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA={id:u(10),nombre:'CENTRO FICTICIO',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',activa:true};
const W=(id,no,o)=>({id,obra_id:OBRA.id,no_trab:no,estatus:'ACTIVO',periodo_pago:'SEMANAL',eliminado:false,...o});
const A=W(u(20),1,{nombres:'JUAN',primer_apellido:'PEREZ',curp:'PEJX800101HDFRRN01',rfc:'PEJX800101AB1',nss:'11110000111',cuenta:'0123457890',clabe:'012180001234578901',banco:'BBVA',forma_pago:'TRANSFERENCIA'});
const B=W(u(21),2,{nombres:'ANA',primer_apellido:'LOPEZ',curp:'LOAX800101MDFPNN02',rfc:'LOAX800101AB2',nss:'11110000222',cuenta:'5555555555',banco:'BBVA',forma_pago:'TRANSFERENCIA',estatus:'BAJA',fecha_baja:'2026-12-07'});
const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
for(const p of mods){const s=fs.readFileSync(p,'utf8');for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ERRORES_CLAROS','ESTADOS_CLAROS','ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1'].includes(x.id.name)))code.push(s.slice(node.start,node.end));}
const toasts=[],llamadas=[],descargas=[];let respuestas={};
const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setImmediate,TextDecoder,TextEncoder,Uint8Array,DOMParser:window.DOMParser,XLSX:{...XLSX,writeFile:(wb,nombre)=>descargas.push({wb,nombre})},
 crypto:require('node:crypto').webcrypto,OBRA,OBRAS:[OBRA],WORKERS:[A,B],USER:{id:u(2),email:'contador@prueba.test'},EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM'}},
 CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81}},confirm:()=>true,prompt:()=>null,scrollTo:()=>{}};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtD=v=>{if(!v)return'';const[y,m,d]=String(v).slice(0,10).split('-');return d+'/'+m+'/'+y;};
const today=()=>'2026-12-10';
`+code.join('\n'),box);
for(const m of ['58-conciliador-core','44-respaldo-recibos','72-aguinaldo-nucleo','74-aguinaldo-corrida','88-conciliador-aguinaldo'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
Object.assign(box,{toast:(s,t)=>toasts.push({s,t}),puedeEditarTrabajador:()=>true,razonSocialEmpresa:()=>'RAZÓN FICTICIA'});
const CA=box.PLATINUM_CONCILIADOR_AGUINALDO,P=CA._pruebas,AG=box.PLATINUM_AGUINALDO,UI=box.PLATINUM_AGUINALDO_UI._pruebas,$=id=>document.getElementById(id);
const click=el=>{assert(el,'elemento inexistente');el.dispatchEvent(new window.Event('click',{bubbles:true}));};
const r2=v=>Math.round(v*100)/100,mx=v=>Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
(async()=>{
 // Corrida recalculada: un solo pago el 11/12 con el aguinaldo TOTAL de los activos (la baja no está en la corrida).
 const entrada={ejercicio:2026,salario_base:400,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-10',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},
  fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-11',metodo_isr:'ART174',ingreso_mensual_ordinario:15200,tarifa_mensual:[[0.01,1e12,0,10]]};
 const f=AG.calcularComponentes(entrada,null,'REGISTRADO',[]);
 const pr=UI.armarProyeccion([{w:A,fila:f,x:{},dest:{fecha_pago:'2026-12-11'},puede_aplicar:true}],{p:{ejercicio:2026,centro:OBRA.id,metodo_isr:'ART174',componentes:'REGISTRADO'},empresa:'PLATINUM',pago:{partes:1,fecha1:'2026-12-11'}});
 const total=pr.filas[0].total.transferir,pagado=r2(total/2-5),p2=r2(total-pagado);
 const snap1={partes:1,fechas:['2026-12-04'],items:[{trabajador_id:A.id,numero:1,nombre:'PEREZ JUAN',pago:'TRANSFERENCIA',transferir:r2(total+10),partes:[{parte:1,fecha:'2026-12-04',transferir:r2(total+10)}]},
  {trabajador_id:B.id,numero:2,nombre:'LOPEZ ANA',pago:'TRANSFERENCIA',transferir:900,partes:[{parte:1,fecha:'2026-12-04',transferir:900}]}]};
 const vista={filas:[{trabajador_id:A.id,numero:1,nombre:'PEREZ JUAN',estado:'RECALCULADO',total_antes:r2(total+10),pagado,total,parte2:p2},
  {trabajador_id:B.id,numero:2,nombre:'LOPEZ ANA',estado:'BAJA_FINIQUITO',motivo:'Baja: lo pagado el 04/12/2026 se resta en su finiquito; no recibe segunda parte',total_antes:900,pagado:450,total:450,parte2:0}],
  huella:'h-2a',errores:0,puede_confirmar:true,resumen:{personas:2,recalculados:1,bajas:1,sin_recalculo:0,pagado:r2(pagado+450),total:r2(total+450),parte2:p2}};
 const snap2={partes:2,fechas:['2026-12-04','2026-12-11'],items:[{trabajador_id:A.id,numero:1,nombre:'PEREZ JUAN',pago:'TRANSFERENCIA',bruto:total,exento:total,gravado:0,isr:0,neto:total,dif:0,transferir:total,
   partes:[{parte:1,fecha:'2026-12-04',transferir:pagado},{parte:2,fecha:'2026-12-11',transferir:p2}]},
  {trabajador_id:B.id,numero:2,nombre:'LOPEZ ANA',pago:'TRANSFERENCIA',bruto:450,exento:450,gravado:0,isr:0,neto:450,dif:0,transferir:450,finiquito:true,partes:[{parte:1,fecha:'2026-12-04',transferir:450},{parte:2,fecha:'2026-12-11',transferir:0}]}]};
 let expediente={id:'exp1',folio:1,ejercicio:2026,revision:7,paso_actual:1,estado:'ABIERTO',empresa_codigo:'PLATINUM',snapshot:snap1,snapshot_sha256:'a'.repeat(64),noi:null};
 const abrirResp=()=>({expediente,resumen:{noi:{cero:false,guardado:false,diferencias:0},personas:expediente.snapshot.items.map(i=>({...i,pagado:0,pagado_partes:[0,0],estado_pago:'PENDIENTE',estado_timbrado:i.finiquito?'EN_FINIQUITO':'SIN_TIMBRAR',cfdi:[],cheques:[]})),
  totales:{personas:expediente.snapshot.items.length,transferir:0,isr:0,pagado:0,pagados:0,timbrados_coinciden:0}},pagos:[],archivos:[],timbrados:[],cheques:[],permisos:{aprobar:true},solo_lectura:false});
 let registro=null;
 box.sb={rpc:async(fn,args)=>{const acc=args.p_accion||'';llamadas.push(fn+(acc?'/'+acc:''));
  if(fn==='control_conciliador_aguinaldo_conflictos')return {data:respuestas.conflictos,error:null};
  if(fn==='control_conciliador_aguinaldo'&&acc==='ABRIR')return {data:abrirResp(),error:null};
  if(fn==='control_conciliador_aguinaldo'&&acc==='ARCHIVO_INICIAR')return {data:{id:'arch1',estado:'ARCHIVADO',revision:1,ruta:'r'},error:null};
  if(fn==='control_conciliador_aguinaldo'&&acc==='PROPUESTA'){respuestas.propuesta=args.p_datos.propuesta;return {data:{id:'arch1',estado:'LEIDO',revision:2},error:null};}
  if(fn==='control_conciliador_aguinaldo'&&acc==='IMPORTAR_BANCO')return {data:{archivo_id:'arch1',importados:respuestas.propuesta.records.filter(r=>r.seleccionado).length,reutilizados:0},error:null};
  if(fn==='control_conciliador_aguinaldo_bajas_pagadas'){respuestas.bajas=args.p_datos;
   if(acc==='PREVISUALIZAR')return {data:respuestas.vistaBajas,error:null};
   if(acc==='CONFIRMAR'){expediente={...expediente,revision:expediente.revision+1,snapshot:{...expediente.snapshot,items:[...expediente.snapshot.items,{trabajador_id:B.id,numero:2,nombre:'LOPEZ ANA',pago:'TRANSFERENCIA',transferir:900,finiquito:true,partes:[{parte:1,fecha:'2026-12-04',transferir:900}]}]}};return {data:{agregadas:1},error:null};}}
  if(fn==='control_conciliador_aguinaldo_segunda_parte'){respuestas.ultima=args.p_datos;
   if(acc==='PREVISUALIZAR')return {data:respuestas.vista,error:null};
   if(acc==='CONFIRMAR'){expediente={...expediente,snapshot:snap2,revision:8,snapshot_sha256:'b'.repeat(64)};return {data:{expediente_id:'exp1',folio:1,revision:8,personas:2},error:null};}}
  if(fn==='registrar_descarga'){registro=args.p_datos;return {data:'d1',error:null};}
  return {data:null,error:{message:'RPC no simulada '+fn+'/'+acc}};}};
 const conflicto=o=>({conflictos:[{id:'exp1',obra_id:OBRA.id,obra_pedida:OBRA.id,centro:'CENTRO FICTICIO',folio:1,estado:'ABIERTO',pagos:3,timbrados:0,cheques:0,reemplazable:false,en_conflicto:1,
  motivo:'Ya tiene 3 pago(s), 0 CFDI y 0 cheque(s) vigentes: continúa la conciliación en ese expediente',...o}],puede_reemplazar:true});

 // 1) Enviar la corrida recalculada: el folio con la 1ª parte pagada ofrece la 2ª parte con vista previa.
 respuestas={conflictos:conflicto(),vista};
 const prom=CA.enviar(pr);await tick(20);
 ok($('cag2')&&$('cag2').textContent.includes('Primera parte del 04/12/2026 ya pagada'),'vista previa de la segunda parte (no se intenta crear otra fotografía)');
 ok(!llamadas.includes('control_conciliador_aguinaldo/CREAR'),'no crea expediente nuevo');
 eq([respuestas.ultima.expediente_id,respuestas.ultima.revision,respuestas.ultima.fecha,respuestas.ultima.snapshot.partes,respuestas.ultima.snapshot.fechas],['exp1',7,'2026-12-11',1,['2026-12-11']],'previsualiza con la fotografía recalculada de un solo pago del 11/12 y la revisión del expediente');
 const txt=$('cag2').textContent;
 ok(txt.includes('Recalculado')&&txt.includes('Baja: saldo en finiquito')&&txt.includes('no recibe segunda parte')&&txt.includes(mx(p2)),'muestra recalculado, baja al finiquito y el importe de la 2ª parte');
 click($('cag2-ok'));const hechos=await prom;await tick(30);
 eq([llamadas.filter(x=>x.endsWith('/CONFIRMAR')).length,respuestas.ultima.huella,hechos[0].folio],[1,'h-2a',1],'confirma con la huella revisada');
 ok(toasts.at(-1).s.includes('Segunda parte registrada')&&toasts.at(-1).s.includes('NOI'),'aviso: cargar el NOI con el total recalculado');
 const S=P.estado();ok(S&&S.vista===1&&S.d.expediente.snapshot.partes===2,'abre el expediente en el paso 1 ya en dos partes');

 // 2) NOI: la baja «en finiquito» no viene en la nómina extraordinaria y no es diferencia.
 const hoja=[['NO. EMPLEADO','NOMBRE','RFC','CURP','PERCEPCIONES','ISR','NETO'],[1,'PEREZ JUAN',A.rfc,A.curp,total,0,total]];
 const l=P.leerNOI([{nombre:'NOMINA',matriz:hoja}],snap2.items.map(i=>({...i,neto:i.neto})),[A,B],OBRA.id);
 eq([l.diferencias,l.comparacion.map(c=>c.estado)],[0,['COINCIDE','EN_FINIQUITO']],'NOI con el total recalculado: cero diferencias; la baja queda «en finiquito»');
 const l2=P.leerNOI([{nombre:'NOMINA',matriz:hoja}],snap2.items.map(i=>({...i,finiquito:false})),[A,B],OBRA.id);
 eq(l2.comparacion[1].estado,'SIN_NOI','sin la marca de finiquito, la ausencia sí es diferencia');

 // 3) Excel de dispersión de la parte 2: cuentas de la ficha y sólo lo que falta transferir.
 click(document.querySelector('.cg-paso[data-paso="2"]'));await tick(20);
 ok(/PARTE_2_11-12-2026\.xlsx$/.test(descargas.at(-1)?.nombre||''),'al registrar la segunda parte se descarga su archivo');
 eq([...document.querySelectorAll('[data-cag="excel-parte"]')].map(b=>b.dataset.parte),['2','1'],'cada parte tiene su archivo de dispersión');
 click(document.querySelector('[data-cag="excel-parte"][data-parte="2"]'));await tick(5);
 const d=descargas.at(-1),filas=XLSX.utils.sheet_to_json(d.wb.Sheets['PARTE 2'],{header:1});
 ok(/PARTE_2_11-12-2026\.xlsx$/.test(d.nombre),'archivo de la parte 2 con su fecha');
 eq([registro.archivo,registro.centros],[d.nombre,[OBRA.id]],'la descarga queda anotada con su centro');
 ok(filas[2][0].startsWith('AGUINALDO POR TRANSFERENCIA · 1')&&filas[4][0]==='SUBTOTAL AGUINALDO POR TRANSFERENCIA'&&filas[4][8]===p2,'sección de transferencias con su subtotal');
 eq(filas.slice(3,-2).map(r=>[r[0],r[3],r[6],r[7],r[8]]),[[1,'0123457890',total,pagado,p2]],'sólo personas con importe en la parte 2 (la baja no), con cuenta, total, pagado y neto a transferir');
 eq(filas.at(-1)[8],p2,'total de la dispersión');

 // 4) Bloqueos: con timbrados no se recalcula; con fecha no posterior no se ofrece; sin permiso o con errores no se registra.
 llamadas.length=0;respuestas={conflictos:conflicto({timbrados:2}),vista};
 let err=null;box.confirm=()=>false;try{await CA.enviar(pr);}catch(e){err=e;}box.confirm=()=>true;
 ok(err&&/expediente vigente/.test(err.message)&&!llamadas.some(x=>x.includes('segunda_parte')),'con CFDI de la nómina extraordinaria ya no se recalcula: se explica el bloqueo');
 llamadas.length=0;expediente={...expediente,snapshot:snap1};respuestas={conflictos:conflicto(),vista};
 const prAntes=UI.armarProyeccion([{w:A,fila:f,x:{},dest:{fecha_pago:'2026-12-04'},puede_aplicar:true}],{p:{ejercicio:2026,centro:OBRA.id,metodo_isr:'ART174',componentes:'REGISTRADO'},empresa:'PLATINUM',pago:{partes:1,fecha1:'2026-12-04'}});
 err=null;try{await CA.enviar(prAntes);}catch(e){err=e;}
 ok(err&&/fecha posterior/.test(err.message)&&!llamadas.some(x=>x.includes('segunda_parte')),'misma fecha que la 1ª parte: pide una fecha posterior');
 respuestas={conflictos:conflicto(),vista:{...vista,puede_confirmar:false}};
 const p3=CA.enviar(pr);await tick(20);
 ok(!$('cag2-ok')&&$('cag2').textContent.includes('administración o contabilidad'),'sin permiso no aparece el botón de registrar');
 click($('cag2-cancelar'));eq(await p3,[],'cancelar no registra nada');
 respuestas={conflictos:conflicto(),vista:{...vista,errores:1,puede_confirmar:false,filas:[{...vista.filas[0],estado:'ERROR',motivo:'Lo pagado excede el aguinaldo recalculado'}]}};
 const p4=CA.enviar(pr);await tick(20);
 ok(!$('cag2-ok')&&$('cag2').textContent.includes('mayor al recalculado'),'lo pagado mayor al recalculado: se señala y no se registra');
 click($('cag2-cancelar'));await p4;
 // 5) Pago único ya hecho (otro centro) y bajas posteriores: el comprobante de una baja fuera de la fotografía se agrega «en finiquito».
 Object.assign(box,{pdfBytesToText:async b=>new TextDecoder().decode(b)});
 const imp=v=>Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const texto=`Resumen general Número de registros: 2 Importe total: ${imp(1000+900)} 04/12/2026 *7890 PEREZ JUAN EXITOSO ${imp(1000)} MXP 04/12/2026 *5555 LOPEZ ANA EXITOSO ${imp(900)} MXP`;
 const itemA={trabajador_id:A.id,numero:1,nombre:'PEREZ JUAN',pago:'TRANSFERENCIA',transferir:1000,partes:[{parte:1,fecha:'2026-12-04',transferir:1000}]};
 const lb=P.leerBanco(texto,[itemA],[A,B],['2026-12-04']);
 const rA=lb.records.find(r=>r.trabajador_id===A.id),rB=lb.records.find(r=>!r.trabajador_id);
 ok(rA&&rA.seleccionado&&rB&&rB.baja_fuera&&rB.baja_fuera.trabajador_id===B.id&&!rB.seleccionado,'lector: la baja posterior al pago fuera de la fotografía se reconoce y no se selecciona sola');
 ok(!P.leerBanco(texto,[itemA],[A,{...B,fecha_baja:'2026-12-01'}],['2026-12-04']).records.some(r=>r.baja_fuera),'una baja anterior al pago no se propone');
 ok(!P.leerBanco(texto,[itemA],[A,{...B,estatus:'ACTIVO'}],['2026-12-04']).records.some(r=>r.baja_fuera),'un activo fuera de la fotografía no se propone (se incluye desde la corrida)');
 expediente={id:'exp1',folio:1,ejercicio:2026,revision:3,paso_actual:1,estado:'ABIERTO',empresa_codigo:'PLATINUM',snapshot:{partes:1,fechas:['2026-12-04'],items:[itemA]},snapshot_sha256:'c'.repeat(64),noi:null};
 respuestas={vistaBajas:{filas:[{trabajador_id:B.id,numero:2,nombre:'LOPEZ ANA',importe:900,fecha:'2026-12-04',estado:'AGREGAR'}],errores:0,huella:'hb',puede_confirmar:true}};
 box.closeModal?.(true);await CA.abrirExpediente('exp1',2);await tick(10);
 const el=$('cag-banco');Object.defineProperty(el,'files',{value:[{name:'AGUINALDO_04_DIC.pdf',size:texto.length,type:'application/pdf',arrayBuffer:async()=>new TextEncoder().encode(texto).buffer}],configurable:true});
 el.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(40);
 ok($('cag-panel').textContent.includes('1 pago(s) de baja(s) posteriores al pago')&&document.querySelector('[data-cag="agregar-bajas"]'),'el paso 2 avisa y ofrece agregar la baja pagada');
 click(document.querySelector('[data-cag="agregar-bajas"]'));await tick(40);
 eq([respuestas.bajas.revision,respuestas.bajas.huella,respuestas.bajas.filas],[3,'hb',[{trabajador_id:B.id,importe:'900.00',fecha:'2026-12-04'}]],'vista previa y confirmación con la huella, el importe y la fecha del comprobante');
 ok(toasts.at(-1).s.includes('agregadas a la fotografía')&&!document.querySelector('[data-cag="agregar-bajas"]'),'agregada: desaparece el aviso');
 click(document.querySelector('[data-cag="importar-banco"]'));await tick(40);
 const sel=respuestas.propuesta.records.filter(r=>r.seleccionado);
 eq(sel.map(r=>[r.trabajador_id,r.asociacion.estado]).sort(),[[A.id,'COINCIDE'],[B.id,'COINCIDE']].sort(),'se registran ambos pagos: el activo y la baja ya agregada');
 respuestas={vistaBajas:{filas:[{trabajador_id:B.id,numero:2,estado:'ERROR',motivo:'Supera la exención de 30 UMA'}],errores:1,huella:'hx',puede_confirmar:false}};
 expediente={...expediente,snapshot:{partes:1,fechas:['2026-12-04'],items:[itemA]}};await CA.abrirExpediente('exp1',2);await tick(10);
 const el2=$('cag-banco');Object.defineProperty(el2,'files',{value:[{name:'B.pdf',size:texto.length,type:'application/pdf',arrayBuffer:async()=>new TextEncoder().encode(texto).buffer}],configurable:true});
 el2.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(40);
 click(document.querySelector('[data-cag="agregar-bajas"]'));await tick(40);
 ok(toasts.at(-1).t==='err'&&toasts.at(-1).s.includes('30 UMA')&&!respuestas.bajas.huella,'con error del servidor no se confirma y se explica');
 console.log(`PASS conciliador de aguinaldo · segunda parte (interfaz): ${n} comprobaciones; corrida recalculada sobre el expediente con la 1ª parte pagada, vista previa, confirmación con huella, bajas «en finiquito» sin diferencia NOI, dispersión de la parte 2, bloqueos y bajas pagadas fuera de la fotografía.`);
})().catch(e=>{console.error(e);process.exit(1);});
