// Conciliador de aguinaldo · ciclo nuevo (21/12/2026): altas y reingresos posteriores a un pago ya realizado cobran su aguinaldo
// proporcional en un folio nuevo; quien reingresó deja en el folio anterior su ciclo anterior (acreditado en su finiquito).
// Código real (lectores 58/44, corrida 72/74, conciliador 88) con DOM sintético; el servidor se simula con las respuestas del
// contrato (la función vive en una migración privada). Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=10)=>{for(let i=0;i<k;i++)await new Promise(r=>setTimeout(r,8));};
const {window,document}=parseHTML('<html><body><div id="modals"></div></body></html>');
const u=i=>'72000000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA={id:u(10),nombre:'CENTRO FICTICIO',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',activa:true};
const W=(id,no,o)=>({id,obra_id:OBRA.id,no_trab:no,estatus:'ACTIVO',periodo_pago:'SEMANAL',eliminado:false,banco:'BBVA',forma_pago:'TRANSFERENCIA',fecha_alta:'2024-01-08',...o});
const A=W(u(20),1,{nombres:'JUAN',primer_apellido:'PEREZ',curp:'PEJX800101HDFRRN01',nss:'11110000111',cuenta:'0123457890'});
const R=W(u(21),8,{nombres:'EVA',primer_apellido:'SOTO',curp:'SOEX900101MDFTVV04',nss:'11110000444',cuenta:'8888884444',fecha_baja:'2026-12-07',fecha_reingreso:'2026-12-14'});
const N=W(u(22),7,{nombres:'LUIS',primer_apellido:'RUIZ',curp:'RULX900101HDFZSS03',nss:'11110000333',cuenta:'7777773333',fecha_alta:'2026-12-14'});
const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
for(const p of mods){const s=fs.readFileSync(p,'utf8');for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ERRORES_CLAROS','ESTADOS_CLAROS','ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1'].includes(x.id.name)))code.push(s.slice(node.start,node.end));}
const toasts=[],llamadas=[],confirmaciones=[];let respuestas={},responder=false;
const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setImmediate,TextDecoder,TextEncoder,Uint8Array,DOMParser:window.DOMParser,XLSX:{...XLSX,writeFile:()=>{}},
 crypto:require('node:crypto').webcrypto,OBRA,OBRAS:[OBRA],WORKERS:[A,R,N],USER:{id:u(2),email:'contador@prueba.test'},EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM'}},
 CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81}},confirm:m=>{confirmaciones.push(m);return responder;},prompt:()=>null,scrollTo:()=>{}};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtD=v=>{if(!v)return'';const[y,m,d]=String(v).slice(0,10).split('-');return d+'/'+m+'/'+y;};
const today=()=>'2026-12-21';
`+code.join('\n'),box);
for(const m of ['58-conciliador-core','44-respaldo-recibos','72-aguinaldo-nucleo','74-aguinaldo-corrida','88-conciliador-aguinaldo'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
Object.assign(box,{toast:(s,t)=>toasts.push({s,t}),puedeEditarTrabajador:()=>true,razonSocialEmpresa:()=>'RAZÓN FICTICIA',pdfBytesToText:async b=>new TextDecoder().decode(b)});
const CA=box.PLATINUM_CONCILIADOR_AGUINALDO,P=CA._pruebas,AG=box.PLATINUM_AGUINALDO,UI=box.PLATINUM_AGUINALDO_UI._pruebas,$=id=>document.getElementById(id);
const imp=v=>Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),mx=v=>Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const banco=ops=>`Resumen general Número de registros: ${ops.length} Importe total: ${imp(ops.reduce((s,o)=>s+o[3],0))} `+ops.map(([f,c,t,i])=>`${f} *${c} ${t} EXITOSO ${imp(i)} MXP`).join(' ');
const it=(w,no,nombre,v,f)=>({trabajador_id:w.id,numero:no,nombre,pago:'TRANSFERENCIA',transferir:v,partes:[{parte:1,fecha:f,transferir:v,bruto:v}]});
// Folio 1: pago único del 04/12 (A y R; R causó baja el 07/12 y reingresó el 14/12). Folio 2: pago del 18/12 (R y N).
const F1=[it(A,1,'PEREZ JUAN',1000,'2026-12-04'),it(R,8,'SOTO EVA',1200,'2026-12-04')],F2=[it(R,8,'SOTO EVA',267.78,'2026-12-18'),it(N,7,'RUIZ LUIS',267.78,'2026-12-18')];
let expediente,pagosAbrir=[],archivosAbrir=[];
const abrirResp=()=>({expediente,resumen:{noi:{cero:false,guardado:false,diferencias:0},personas:expediente.snapshot.items.map(i=>({...i,pagado:0,pagado_partes:[0,0],estado_pago:'PENDIENTE',estado_timbrado:'SIN_TIMBRAR',cfdi:[],cheques:[]})),
 totales:{personas:expediente.snapshot.items.length,transferir:0,isr:0,pagado:0,pagados:0,timbrados_coinciden:0}},pagos:pagosAbrir,archivos:archivosAbrir,timbrados:[],cheques:[],permisos:{aprobar:true},solo_lectura:false});
box.sb={rpc:async(fn,args)=>{const acc=args.p_accion||'';llamadas.push(fn+(acc?'/'+acc:''));
 if(fn==='control_conciliador_aguinaldo_conflictos')return {data:respuestas.conflictos,error:null};
 if(fn==='control_conciliador_aguinaldo'&&acc==='ABRIR')return {data:respuestas.abrir?.[args.p_datos.expediente_id]||abrirResp(),error:null};
 if(fn==='control_conciliador_aguinaldo'&&acc==='ARCHIVO_INICIAR')return {data:{id:'arch1',estado:'ARCHIVADO',revision:1,ruta:'r'},error:null};
 if(fn==='control_conciliador_aguinaldo'&&acc==='PROPUESTA'){respuestas.propuesta=args.p_datos.propuesta;return {data:{id:'arch1',estado:'LEIDO',revision:args.p_datos.revision+1},error:null};}
 if(fn==='control_conciliador_aguinaldo'&&acc==='CREAR'){respuestas.creado=args.p_datos;return {data:{id:'exp2',folio:2},error:null};}
 if(fn==='control_conciliador_aguinaldo_segunda_parte'&&acc==='PREVISUALIZAR')return {data:respuestas.vista,error:null};
 return {data:null,error:{message:'RPC no simulada '+fn+'/'+acc}};}};
const cargar=async(nombre,texto)=>{const el=$('cag-banco');Object.defineProperty(el,'files',{value:[{name:nombre,size:texto.length,type:'application/pdf',arrayBuffer:async()=>new TextEncoder().encode(texto).buffer}],configurable:true});
 el.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(40);};
const abrirCon=async(folio,snapshot)=>{expediente={id:'exp'+folio,folio,ejercicio:2026,revision:3,paso_actual:1,estado:'ABIERTO',empresa_codigo:'PLATINUM',snapshot,snapshot_sha256:'c'.repeat(64),noi:null};box.closeModal?.(true);await CA.abrirExpediente(expediente.id,2);await tick(10);};
const lote18=banco([['18/12/2026','4444','SOTO EVA',267.78],['18/12/2026','3333','RUIZ LUIS',267.78]]),lote04=banco([['04/12/2026','4444','SOTO EVA',1200]]);
(async()=>{
 // 1) Lector.
 {const [rR,rN]=P.leerBanco(lote18,F1,[A,R,N],['2026-12-04']).records;
  eq([rR.trabajador_id,rR.seleccionado,rR.ciclo_nuevo,rR.fuera_fotografia],[null,false,{trabajador_id:R.id,numero:8,nombre:'SOTO EVA',fecha_ingreso:'2026-12-14'},undefined],'folio 1: el pago del 18/12 de quien reingresó el 14/12 es de su ciclo nuevo (no se asocia)');
  eq([rN.trabajador_id,rN.fuera_fotografia?.alta],[null,'2026-12-14'],'folio 1: el alta del 14/12 no está en la fotografía');
  const [vR]=P.leerBanco(lote04,F1,[A,R,N],['2026-12-04']).records;
  eq([vR.trabajador_id,vR.seleccionado,vR.ciclo_nuevo,vR.ciclo_previo],[R.id,true,undefined,undefined],'folio 1: su pago del 04/12 (ciclo anterior) se registra ahí como siempre');
  const [pR]=P.leerBanco(lote04,F2,[A,R,N],['2026-12-18']).records;
  eq([pR.trabajador_id,pR.seleccionado,pR.ciclo_previo],[null,false,{trabajador_id:R.id,numero:8,nombre:'SOTO EVA',fecha_ingreso:'2026-12-14'}],'folio 2: el pago del 04/12 es anterior a su reingreso (ciclo anterior)');
  const [sR,sN]=P.leerBanco(lote18,F2,[A,R,N],['2026-12-18']).records;
  eq([sR.trabajador_id,sR.seleccionado,!!sR.ciclo_nuevo,!!sR.ciclo_previo,sN.trabajador_id,sN.seleccionado],[R.id,true,false,false,N.id,true],'folio 2: el lote del 18/12 se asocia y selecciona');
  const [aA]=P.leerBanco(banco([['04/12/2026','7890','PEREZ JUAN',1000]]),F1,[A,R,N],['2026-12-04']).records;
  eq([aA.trabajador_id,aA.seleccionado],[A.id,true],'sin reingreso ni alta posterior: sin cambio');
  // El servidor dice quién está sólo por su ciclo anterior (fecha real de cada pago, pagos y cheques desde el reingreso).
  const [xR]=P.leerBanco(lote18,F1,[A,R,N],['2026-12-04'],{ciclo_anterior:[]}).records;
  eq([xR.trabajador_id,!!xR.ciclo_nuevo],[R.id,false],'si el servidor no lo marca como ciclo anterior (p. ej. ya cobró aquí tras reingresar), se asocia');
  const [yR]=P.leerBanco(lote18,F1,[A,R,N],['2026-12-04'],{ciclo_anterior:[R.id]}).records;
  eq([yR.trabajador_id,yR.ciclo_nuevo?.fecha_ingreso],[null,'2026-12-14'],'si el servidor lo marca, su pago del 18/12 es de su ciclo nuevo');
  // Dos partes que cruzan el reingreso (04/12 y 18/12, reingreso 14/12): el pago del 04/12 es de este expediente.
  const Z=[{...it(R,8,'SOTO EVA',600,'2026-12-04'),partes:[{parte:1,fecha:'2026-12-04',transferir:300,bruto:300},{parte:2,fecha:'2026-12-18',transferir:300,bruto:300}]}];
  const [zR]=P.leerBanco(lote04,Z,[A,R,N],['2026-12-04','2026-12-18'],{ciclo_anterior:[]}).records;
  eq([zR.trabajador_id,!!zR.ciclo_previo,zR.parte],[R.id,false,1],'expediente que cruza el reingreso: su primera parte no es «ciclo anterior»');
  // Baja que ingresó después de la fotografía: no se ofrece agregarla aquí; tampoco una baja pagada antes de su ingreso.
  const B={...W(u(23),9,{nombres:'ANA',primer_apellido:'LARA',curp:'LAXA900101MDFRNN05',nss:'11110000555',cuenta:'6666665555',fecha_alta:'2026-12-08',estatus:'BAJA',fecha_baja:'2026-12-12'})};
  const [bB]=P.leerBanco(banco([['11/12/2026','5555','LARA ANA',150]]),F1,[A,B],['2026-12-04']).records;
  eq([bB.trabajador_id,bB.baja_fuera?.posterior,bB.baja_fuera?.fecha_ingreso],[null,true,'2026-12-08'],'baja con alta posterior a la fotografía: marcada como posterior');
  const [cB]=P.leerBanco(banco([['04/12/2026','5555','LARA ANA',150]]),F1,[A,B],['2026-12-04']).records;
  eq([cB.baja_fuera,cB.ciclo_previo?.fecha_ingreso],[undefined,'2026-12-08'],'baja pagada antes de su ingreso: ciclo anterior, no baja pagada de este folio');}

 // 2) Pantalla: lote del 18/12 cargado en el folio 1 → ruta de folio nuevo, no segunda parte.
 await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});await cargar('AGUINALDO 18 DIC.pdf',lote18);
 let panel=$('cag-panel').textContent;
 ok(panel.includes('2 pago(s) para un folio nuevo')&&panel.includes('después del pago del 04/12/2026 de esta fotografía'),'avisa que es un ciclo nuevo');
 ok(panel.includes('#8 SOTO EVA (reingresó 14/12/2026, pago 18/12/2026) · $'+mx(267.78))&&panel.includes('#7 RUIZ LUIS (alta 14/12/2026) · $'+mx(267.78)),'lista al reingresado y al alta con su fecha e importe');
 ok(panel.includes('corrida con la fecha de pago 18/12/2026 sólo con esas personas')&&panel.includes('«⚖️ Enviar cálculo fiscal a conciliación» (crea el folio siguiente)'),'indica los pasos del folio nuevo');
 ok(panel.includes('ya cuenta en el finiquito de esa baja'),'explica que lo del folio anterior ya está en su finiquito');
 ok(!panel.includes('posteriores al pago único')&&!panel.includes('Registra la segunda parte'),'no lo trata como segunda parte');
 ok(panel.includes('Ciclo nuevo · no se registra aquí')&&panel.includes('#8 SOTO EVA · reingresó 14/12/2026: va en el expediente de su ciclo nuevo'),'la columna Persona dice por qué');
 ok(document.querySelector('[data-cag-rec="0"]').hasAttribute('disabled')&&document.querySelector('[data-cag-rec="1"]').hasAttribute('disabled'),'ninguno se puede seleccionar');
 eq(respuestas.propuesta.records[0].ciclo_nuevo.trabajador_id,R.id,'la explicación viaja en la propuesta guardada');

 // 3) Pantalla: comprobante del 04/12 cargado en el folio 2 → pago del ciclo anterior.
 await abrirCon(2,{partes:1,fechas:['2026-12-18'],items:F2});await cargar('AGUINALDO 04 DIC.pdf',lote04);
 panel=$('cag-panel').textContent;
 ok(panel.includes('1 pago(s) anteriores al ingreso o reingreso de la persona')&&panel.includes('#8 SOTO EVA (ingreso o reingreso 14/12/2026, pago 04/12/2026) · $'+mx(1200))&&panel.includes('no se registran en este expediente'),'avisa el pago del ciclo anterior');
 ok(panel.includes('Ciclo anterior · no se registra aquí')&&document.querySelector('[data-cag-rec="0"]').hasAttribute('disabled'),'renglón explicado y no seleccionable');
 // Folio 2 con su propio lote: sin avisos.
 await abrirCon(2,{partes:1,fechas:['2026-12-18'],items:F2});await cargar('AGUINALDO 18 DIC.pdf',lote18);
 panel=$('cag-panel').textContent;
 ok(!panel.includes('ciclo nuevo')&&!panel.includes('anteriores al ingreso')&&!panel.includes('no están en esta fotografía')&&document.querySelector('[data-cag-rec="0"]').hasAttribute('checked'),'folio 2 con su lote: normal');

 // 4) Lote mixto del 11/12 en el folio 1 (cobró gente de la fotografía): segunda parte para A y el alta; el reingresado aparte.
 {const R2={...R,fecha_reingreso:'2026-12-08'},N2={...N,fecha_alta:'2026-12-08'};box.WORKERS=[A,R2,N2];
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});
  await cargar('REPORTE 11 DIC.pdf',banco([['11/12/2026','7890','PEREZ JUAN',500],['11/12/2026','4444','SOTO EVA',300],['11/12/2026','3333','RUIZ LUIS',338.01]]));
  panel=$('cag-panel').textContent;
  ok(panel.includes('Pagos del 11/12/2026: posteriores al pago único del 04/12/2026')&&panel.includes('#7 RUIZ LUIS (alta 08/12/2026) · $'+mx(338.01)),'segunda parte: el alta va con ella');
  ok(panel.includes('1 pago(s) para un folio nuevo')&&panel.includes('#8 SOTO EVA (reingresó 08/12/2026, pago 11/12/2026)')&&!panel.slice(panel.indexOf('1 pago(s) para un folio nuevo'),panel.indexOf('No se registran en este expediente')).includes('RUIZ LUIS'),'el reingresado se señala aparte (nunca en la segunda parte de este folio)');
  box.WORKERS=[A,R,N];}

 // 4b) Un solo renglón del 11/12 (un alta) cuando la segunda parte de esa fecha ya está registrada aquí: es segunda parte.
 {const N2={...N,fecha_alta:'2026-12-08'};box.WORKERS=[A,R,N2];
  const solo=banco([['11/12/2026','3333','RUIZ LUIS',338.01]]);
  pagosAbrir=[{id:u(90),trabajador_id:A.id,parte:1,medio:'TRANSFERENCIA',estado:'EXITOSO',fecha_pago:'2026-12-11',importe:500,archivo_id:u(91)}];
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});await cargar('REPORTE 11 DIC (2).pdf',solo);
  panel=$('cag-panel').textContent;
  ok(panel.includes('Pagos del 11/12/2026: posteriores al pago único')&&!panel.includes('pago(s) para un folio nuevo'),'con pagos ya registrados ese día, el alta va con la segunda parte (no folio nuevo)');
  pagosAbrir=[{...pagosAbrir[0],declaracion:{tipo:'DISPERSION_DECLARADA'}}];
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});await cargar('REPORTE 11 DIC (2).pdf',solo);
  panel=$('cag-panel').textContent;
  ok(panel.includes('1 pago(s) para un folio nuevo')&&!panel.includes('posteriores al pago único'),'una dispersión declarada de esa fecha no cuenta como segunda parte');
  pagosAbrir=[];
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});await cargar('REPORTE 11 DIC (2).pdf',solo);
  ok($('cag-panel').textContent.includes('1 pago(s) para un folio nuevo'),'sin pagos de la fotografía ese día: folio nuevo');
  // Alta de la fotografía nueva con un pago anterior a su alta: ciclo anterior, no folio nuevo ni segunda parte.
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});await cargar('REPORTE 04 DIC.pdf',banco([['04/12/2026','3333','RUIZ LUIS',100]]));
  panel=$('cag-panel').textContent;
  ok(panel.includes('1 pago(s) anteriores al ingreso o reingreso')&&panel.includes('#7 RUIZ LUIS (ingreso o reingreso 08/12/2026, pago 04/12/2026)')&&!panel.includes('ciclo nuevo')&&!panel.includes('no están en esta fotografía'),'pago anterior al alta: ciclo anterior');
  // Bajas con alta posterior a la fotografía: con la segunda parte (después de confirmarla) o en el folio nuevo; nunca «Agregar» ahora.
  const B={...W(u(23),9,{nombres:'ANA',primer_apellido:'LARA',curp:'LAXA900101MDFRNN05',nss:'11110000555',cuenta:'6666665555',fecha_alta:'2026-12-08',estatus:'BAJA',fecha_baja:'2026-12-12'})};
  box.WORKERS=[A,R,B];
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});await cargar('REPORTE 11 DIC (3).pdf',banco([['11/12/2026','7890','PEREZ JUAN',500],['11/12/2026','5555','LARA ANA',150]]));
  panel=$('cag-panel').textContent;
  ok(panel.includes('1 pago(s) de baja(s) que no están en la fotografía')&&panel.includes('#9 LARA ANA (ingresó o reingresó 08/12/2026, baja 12/12/2026, pago 11/12/2026)')&&panel.includes('después de confirmar la segunda parte'),'baja con la segunda parte: después de confirmarla');
  ok(!panel.includes('baja(s) posteriores al pago que no están en la fotografía')&&!document.querySelector('[data-cag="agregar-bajas"]'),'no se ofrece agregarla todavía');
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});await cargar('REPORTE 11 DIC (4).pdf',banco([['11/12/2026','5555','LARA ANA',150]]));
  panel=$('cag-panel').textContent;
  ok(panel.includes('1 pago(s) de baja(s) en una fecha en que sólo cobraron bajas')&&panel.includes('#9 LARA ANA (ingresó o reingresó 08/12/2026, baja 12/12/2026, pago 11/12/2026)')&&panel.includes('No hay corrida posible')&&!panel.includes('pago(s) para un folio nuevo'),'sólo bajas ese día: sin corrida posible, se revisa (no se indica una corrida vacía)');
  // Expediente ya de dos partes: un alta pagada después de la segunda parte va a un folio nuevo (no a «la segunda parte»).
  box.WORKERS=[A,R,{...N,fecha_alta:'2026-12-07'}];
  await abrirCon(1,{partes:2,fechas:['2026-12-04','2026-12-11'],items:F1.map(i=>({...i,partes:[...i.partes,{parte:2,fecha:'2026-12-11',transferir:10,bruto:10}]}))});
  await cargar('AGUINALDO 18 DIC (b).pdf',banco([['18/12/2026','3333','RUIZ LUIS',267.78]]));
  panel=$('cag-panel').textContent;
  ok(panel.includes('1 pago(s) para un folio nuevo')&&panel.includes('#7 RUIZ LUIS (alta 07/12/2026)')&&!panel.includes('inclúyelas desde la corrida de aguinaldo'),'dos partes ya registradas: lo posterior va a un folio nuevo');
  // Un cheque expedido ese día no hace de la fecha una segunda parte.
  box.WORKERS=[A,R,{...N,fecha_alta:'2026-12-08'}];
  pagosAbrir=[{id:u(92),trabajador_id:A.id,parte:1,medio:'CHEQUE',estado:'EXITOSO',fecha_pago:'2026-12-11',importe:500}];
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});await cargar('REPORTE 11 DIC (5).pdf',banco([['11/12/2026','3333','RUIZ LUIS',338.01]]));
  ok($('cag-panel').textContent.includes('1 pago(s) para un folio nuevo'),'un cheque de esa fecha no cuenta como segunda parte');
  pagosAbrir=[];
  // Un rechazo del reingresado no es un pago: no pide una corrida de esa fecha.
  box.WORKERS=[A,R,N];
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});
  await cargar('AGUINALDO 17-18 DIC.pdf',`Resumen general Número de registros: 2 Importe total: ${imp(535.56)} 17/12/2026 *4444 SOTO EVA RECHAZADO ${imp(267.78)} MXP 18/12/2026 *4444 SOTO EVA EXITOSO ${imp(267.78)} MXP`);
  panel=$('cag-panel').textContent;
  ok(panel.includes('1 pago(s) para un folio nuevo')&&panel.includes('fecha de pago 18/12/2026 sólo')&&!panel.includes('17/12/2026 sólo')&&!panel.includes('17/12/2026, 18/12/2026'),'los rechazos no cuentan como pagos de ciclo nuevo');
  // Baja de la fotografía original (alta anterior) pagada en una fecha que aún no es del expediente: no se ofrece «Agregar» todavía.
  const V={...W(u(24),5,{nombres:'RAUL',primer_apellido:'VEGA',curp:'VEXR900101HDFGLL06',nss:'11110000666',cuenta:'5555556666',estatus:'BAJA',fecha_baja:'2026-12-12'})};
  box.WORKERS=[A,R,V];
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});await cargar('REPORTE 11 DIC (6).pdf',banco([['11/12/2026','7890','PEREZ JUAN',500],['11/12/2026','6666','VEGA RAUL',120]]));
  panel=$('cag-panel').textContent;
  ok(panel.includes('1 pago(s) de baja(s) que no están en la fotografía')&&panel.includes('#5 VEGA RAUL (baja 12/12/2026, pago 11/12/2026)')&&!document.querySelector('[data-cag="agregar-bajas"]'),'baja pagada en la fecha de la segunda parte: después de confirmarla');
  await abrirCon(1,{partes:1,fechas:['2026-12-04'],items:F1});await cargar('REPORTE 04 DIC (2).pdf',banco([['04/12/2026','6666','VEGA RAUL',120]]));
  ok(!!document.querySelector('[data-cag="agregar-bajas"]')&&$('cag-panel').textContent.includes('baja(s) posteriores al pago que no están en la fotografía'),'baja pagada en la fecha de la fotografía: se agrega como siempre');
  box.WORKERS=[A,R,N];}

 // 5) Crear el folio del ciclo nuevo: la confirmación dice qué folio tiene su ciclo anterior.
 const entrada={ejercicio:2026,salario_base:400,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-18',tramos:[{desde:'2026-12-14',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},
  fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-18',metodo_isr:'ART174',ingreso_mensual_ordinario:15200,tarifa_mensual:[[0.01,1e12,0,10]]};
 const fila=AG.calcularComponentes(entrada,null,'REGISTRADO',[]);
 const pr=UI.armarProyeccion([{w:R,fila,x:{},dest:{fecha_pago:'2026-12-18'},puede_aplicar:true},{w:N,fila,x:{},dest:{fecha_pago:'2026-12-18'},puede_aplicar:true}],
  {p:{ejercicio:2026,centro:OBRA.id,metodo_isr:'ART174',componentes:'REGISTRADO'},empresa:'PLATINUM',pago:{partes:1,fecha1:'2026-12-18'}});
 respuestas={conflictos:{conflictos:[],puede_reemplazar:true,ciclo_anterior:[{id:'exp1',obra_id:OBRA.id,centro:'CENTRO FICTICIO',folio:1,estado:'ABIERTO',personas:1,numeros:[8]}]}};
 confirmaciones.length=0;responder=false;llamadas.length=0;
 await CA.enviar(pr);await tick(10);
 const t=confirmaciones.at(-1)||'';
 ok(t.startsWith('Crear 1 expediente(s)')&&t.includes('Ciclo nuevo por reingreso:')&&t.includes('CENTRO FICTICIO: 1 persona(s) del folio 1 (#8) reingresaron después de ese pago')&&t.includes('Este expediente concilia su aguinaldo del ciclo nuevo.'),'confirmación con el folio de su ciclo anterior');
 ok(!llamadas.some(x=>x.endsWith('/CREAR'))&&!llamadas.some(x=>x.startsWith('control_conciliador_aguinaldo_segunda_parte')),'sin confirmar no se crea; tampoco se manda a segunda parte');
 responder=true;await CA.enviar(pr);await tick(10);
 ok(llamadas.some(x=>x.endsWith('/CREAR'))&&respuestas.creado.snapshot.fechas[0]==='2026-12-18','al confirmar se crea el folio del 18/12');
 respuestas.conflictos={conflictos:[],puede_reemplazar:true,ciclo_anterior:[]};confirmaciones.length=0;responder=false;await CA.enviar(pr);
 ok(!confirmaciones.at(-1).includes('Ciclo nuevo por reingreso'),'sin ciclo anterior, la confirmación de siempre');

 // 6) Segunda parte del folio anterior: el reingresado conserva lo pagado (estado propio y aviso).
 respuestas={conflictos:{conflictos:[{id:'exp1',obra_id:OBRA.id,obra_pedida:OBRA.id,centro:'CENTRO FICTICIO',folio:1,estado:'ABIERTO',pagos:2,timbrados:0,cheques:0,reemplazable:false,en_conflicto:1,motivo:'Ya tiene pagos'}],puede_reemplazar:true,ciclo_anterior:[]},
  vista:{filas:[{trabajador_id:A.id,numero:1,nombre:'PEREZ JUAN',estado:'RECALCULADO',total_antes:1000,pagado:1000,total:1050,parte2:50},
   {trabajador_id:R.id,numero:8,nombre:'SOTO EVA',estado:'CICLO_ANTERIOR',motivo:'Reingresó el 14/12/2026: lo pagado el 04/12/2026 cerró su ciclo anterior',total_antes:1200,pagado:1200,total:1200,parte2:0},
   {trabajador_id:u(30),numero:9,nombre:'MORA LUZ',estado:'CICLO_ANTERIOR_SIN_PAGO',total_antes:300,pagado:0,total:0,parte2:0}],huella:'h',errores:0,puede_confirmar:true,
   resumen:{personas:2,recalculados:1,bajas:0,sin_recalculo:0,ciclo_anterior:2,pagado:2200,total:2250,parte2:50,pagos_segunda_parte:0}}};
 expediente={...expediente,id:'exp1',folio:1,snapshot:{partes:1,fechas:['2026-12-04'],items:F1}};
 const pr2=UI.armarProyeccion([{w:A,fila,x:{},dest:{fecha_pago:'2026-12-26'},puede_aplicar:true}],{p:{ejercicio:2026,centro:OBRA.id,metodo_isr:'ART174',componentes:'REGISTRADO'},empresa:'PLATINUM',pago:{partes:1,fecha1:'2026-12-26'}});
 const p=CA.enviar(pr2);await tick(20);
 const t2=$('cag2').textContent;
 ok(t2.includes('Reingreso: ciclo anterior cerrado (en finiquito)')&&t2.includes('Reingreso sin 1ª parte (sale de la fotografía)'),'estados de la segunda parte con nombre');
 ok(t2.includes('2 persona(s) reingresaron después de lo que cobraron en este folio')&&t2.includes('no reciben más aquí'),'aviso del ciclo anterior en la vista previa');
 ok(!t2.includes('sin pago registrado de la 1ª parte'),'el reingresado sin 1ª parte no se confunde con un pago faltante');
 ok(t2.includes('1 persona(s) salen de la fotografía sin pago registrado')&&t2.includes('#9 MORA LUZ')&&t2.includes('después de confirmar ya no se podrá registrar'),'aviso rojo: quien sale sin pago registrado (por si su pago no se ha registrado)');
 click($('cag2-cancelar'));await p;
 // Errores por causa y altas nuevas sin pago leído del día de la segunda parte.
 respuestas.vista={...respuestas.vista,errores:2,puede_confirmar:false,filas:[...respuestas.vista.filas,
  {trabajador_id:u(31),numero:12,nombre:'PAZ ROSA',estado:'ERROR',motivo:'Baja con pago(s) del 04/12/2026 leídos en el paso 2 sin registrar: regístralos antes (al confirmar saldría de la fotografía)',total_antes:200,pagado:0,total:0,parte2:0},
  {trabajador_id:u(32),numero:13,nombre:'LUNA IVAN',estado:'ERROR',motivo:'Baja el 20/12/2026 y tiene un pago del 26/12/2026 registrado aquí, posterior a su baja: su finiquito no lo acredita',total_antes:200,pagado:200,total:0,parte2:0},
  {trabajador_id:N.id,numero:7,nombre:'RUIZ LUIS',estado:'NUEVO',total_antes:0,pagado:0,total:120,parte2:120}]};
 archivosAbrir=[{id:'a1',etapa:2,estado:'APLICADO',propuesta:{records:[{estado:'EXITOSO',fecha:'2026-12-26',trabajador_id:A.id}]}}];
 {const p3=CA.enviar(pr2);await tick(20);const t3=$('cag2').textContent;
  ok(t3.includes('1 persona(s) con pagos leídos en el paso 2 sin registrar: cancela, regístralos en el paso 2')&&t3.includes('1 baja(s) con un pago del 26/12/2026 posterior a su baja')&&!t3.includes('con lo pagado mayor al recalculado'),'cada error con su remedio');
  ok(t3.includes('1 alta(s) nueva(s) sin pago leído del 26/12/2026')&&t3.includes('#7 RUIZ LUIS'),'alta nueva sin pago leído de esa fecha: aviso');
  click($('cag2-cancelar'));await p3;}
 // Un renglón leído antes (sin la identificación de quien no está en la fotografía) se asocia con su ficha: sin aviso.
 archivosAbrir=[{id:'a1',etapa:2,estado:'LEIDO',propuesta:{records:[{estado:'EXITOSO',fecha:'2026-12-26',trabajador_id:A.id},{estado:'EXITOSO',fecha:'2026-12-26',titular:'RUIZ LUIS',cuenta:'3333',trabajador_id:null}]}}];
 {const p3=CA.enviar(pr2);await tick(20);ok(!$('cag2').textContent.includes('sin pago leído'),'pago leído sin asociar que coincide con la ficha del alta: sin aviso');click($('cag2-cancelar'));await p3;}
 // Un renglón de otra persona con los mismos 4 dígitos de cuenta (o ya identificado como otra persona) no le quita el aviso.
 archivosAbrir=[{id:'a1',etapa:2,estado:'LEIDO',propuesta:{records:[{estado:'EXITOSO',fecha:'2026-12-26',trabajador_id:A.id},{estado:'EXITOSO',fecha:'2026-12-26',titular:'GIL ANA',cuenta:'3333',trabajador_id:null},
  {estado:'EXITOSO',fecha:'2026-12-26',titular:'RUIZ LUIS',cuenta:'3333',trabajador_id:null,baja_fuera:{trabajador_id:u(77)}}]}}];
 {const p3=CA.enviar(pr2);await tick(20);ok($('cag2').textContent.includes('1 alta(s) nueva(s) sin pago leído del 26/12/2026'),'otra persona con la misma terminación de cuenta: el aviso sigue');click($('cag2-cancelar'));await p3;}
 archivosAbrir=[];
 // Folio posterior del mismo centro (el del ciclo vigente de algunas personas de la corrida): no impide la segunda parte del anterior.
 {const exp2={...abrirResp(),expediente:{...expediente,id:'exp2',folio:2,snapshot:{partes:1,fechas:['2026-12-28'],items:F2}}};
  respuestas.abrir={exp2};
  respuestas.conflictos={conflictos:[respuestas.conflictos.conflictos[0],{id:'exp2',obra_id:OBRA.id,obra_pedida:OBRA.id,centro:'CENTRO FICTICIO',folio:2,estado:'ABIERTO',pagos:2,timbrados:0,cheques:0,reemplazable:false,en_conflicto:1,motivo:'Ya tiene pagos'}],puede_reemplazar:true,ciclo_anterior:[]};
  const p4=CA.enviar(pr2);await tick(20);const t4=$('cag2')?.textContent||'';
  ok(t4.includes('CENTRO FICTICIO · folio 1')&&t4.includes('Folio 2 (28/12/2026): ciclo vigente de algunas personas de esta corrida')&&t4.includes('quítalas de la corrida'),'el folio posterior se señala y la vista previa del folio 1 sigue');
  click($('cag2-cancelar'));await p4;
  respuestas.conflictos.conflictos[1]={...respuestas.conflictos.conflictos[1],pagos:0,reemplazable:true};
  const p5=CA.enviar(pr2);await tick(20);
  ok(($('cag2')?.textContent||'').includes('Folio 2 (28/12/2026)'),'también si el folio posterior aún no tiene pagos (no se ofrece reemplazarlo)');
  click($('cag2-cancelar'));await p5;delete respuestas.abrir;}

 // 7) Textos: dispersión declarada y ayuda.
 const src=fs.readFileSync('frontend/modulos/88-conciliador-aguinaldo.js','utf8');
 ok(/CICLO_NUEVO:'Pago de su ciclo nuevo \(otro expediente\)'/.test(src)&&/CICLO_ANTERIOR:'Pago de su ciclo anterior'/.test(src),'etiquetas de la dispersión declarada');
 ok(src.includes('Altas y reingresos posteriores a un pago ya realizado cobran su aguinaldo proporcional en un folio nuevo'),'ayuda de la lista de expedientes');
 console.log(`PASS conciliador de aguinaldo · ciclo nuevo: ${n} comprobaciones; reingresos y altas posteriores al pago van a un folio nuevo, pagos del ciclo anterior no se registran en el nuevo y la segunda parte conserva lo pagado.`);
})().catch(e=>{console.error(e);process.exit(1);});
function click(el){assert(el,'elemento inexistente');el.dispatchEvent(new window.Event('click',{bubbles:true}));}
