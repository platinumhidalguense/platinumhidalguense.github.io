// Conciliador de aguinaldo · pagos fuera de la fotografía (14/12/2026): comprobantes de la segunda parte cargados sobre un expediente
// de pago único y altas posteriores a la fotografía. Código real (lectores 58/44, corrida 72/74, conciliador 88) con DOM sintético;
// el servidor se simula con las respuestas del contrato (la función vive en una migración privada). Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=10)=>{for(let i=0;i<k;i++)await new Promise(r=>setTimeout(r,8));};
const {window,document}=parseHTML('<html><body><div id="modals"></div></body></html>');
const u=i=>'71000000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA={id:u(10),nombre:'CENTRO FICTICIO',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',activa:true};
const W=(id,no,o)=>({id,obra_id:OBRA.id,no_trab:no,estatus:'ACTIVO',periodo_pago:'SEMANAL',eliminado:false,...o});
const A=W(u(20),1,{nombres:'JUAN',primer_apellido:'PEREZ',curp:'PEJX800101HDFRRN01',rfc:'PEJX800101AB1',nss:'11110000111',cuenta:'0123457890',clabe:'012180001234578901',banco:'BBVA',forma_pago:'TRANSFERENCIA'});
const B=W(u(21),2,{nombres:'ANA',primer_apellido:'LOPEZ',curp:'LOAX800101MDFPNN02',rfc:'LOAX800101AB2',nss:'11110000222',cuenta:'5555555555',banco:'BBVA',forma_pago:'TRANSFERENCIA',estatus:'BAJA',fecha_baja:'2026-12-07'});
const N=W(u(22),7,{nombres:'LUIS',primer_apellido:'RUIZ',curp:'RULX900101HDFZSS03',nss:'11110000333',cuenta:'7777773333',banco:'BBVA',forma_pago:'TRANSFERENCIA',fecha_alta:'2026-12-07'});
const R=W(u(23),8,{nombres:'EVA',primer_apellido:'SOTO',curp:'SOEX900101MDFTVV04',nss:'11110000444',cuenta:'8888884444',banco:'BBVA',forma_pago:'TRANSFERENCIA',fecha_alta:'2025-01-10',fecha_reingreso:'2026-12-08'});
const E=W(u(24),9,{nombres:'LUIS',primer_apellido:'RUIZ',curp:'RULX900101HDFZSS05',nss:'11110000555',cuenta:'9999993333',banco:'BBVA',forma_pago:'TRANSFERENCIA',fecha_alta:'2026-11-01',eliminado:true});
const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
for(const p of mods){const s=fs.readFileSync(p,'utf8');for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ERRORES_CLAROS','ESTADOS_CLAROS','ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1','ERRORES_CLAROS'].includes(x.id.name)))code.push(s.slice(node.start,node.end));}
const toasts=[],llamadas=[],descargas=[];let respuestas={};
const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setImmediate,TextDecoder,TextEncoder,Uint8Array,DOMParser:window.DOMParser,XLSX:{...XLSX,writeFile:(wb,nombre)=>descargas.push({wb,nombre})},
 crypto:require('node:crypto').webcrypto,OBRA,OBRAS:[OBRA],WORKERS:[A,B,N,R,E],USER:{id:u(2),email:'contador@prueba.test'},EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM'}},
 CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81}},confirm:()=>true,prompt:()=>null,scrollTo:()=>{}};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtD=v=>{if(!v)return'';const[y,m,d]=String(v).slice(0,10).split('-');return d+'/'+m+'/'+y;};
const today=()=>'2026-12-14';
`+code.join('\n'),box);
for(const m of ['58-conciliador-core','44-respaldo-recibos','72-aguinaldo-nucleo','74-aguinaldo-corrida','88-conciliador-aguinaldo'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
Object.assign(box,{toast:(s,t)=>toasts.push({s,t}),puedeEditarTrabajador:()=>true,razonSocialEmpresa:()=>'RAZÓN FICTICIA'});
const CA=box.PLATINUM_CONCILIADOR_AGUINALDO,P=CA._pruebas,AG=box.PLATINUM_AGUINALDO,UI=box.PLATINUM_AGUINALDO_UI._pruebas,$=id=>document.getElementById(id);
const click=el=>{assert(el,'elemento inexistente');el.dispatchEvent(new window.Event('click',{bubbles:true}));};
const mx=v=>Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2}),imp=v=>Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const banco=ops=>`Resumen general Número de registros: ${ops.length} Importe total: ${imp(ops.reduce((s,o)=>s+o[3],0))} `+ops.map(([f,c,t,i])=>`${f} *${c} ${t} EXITOSO ${imp(i)} MXP`).join(' ');
Object.assign(box,{pdfBytesToText:async b=>new TextDecoder().decode(b)});
const itemA={trabajador_id:A.id,numero:1,nombre:'PEREZ JUAN',pago:'TRANSFERENCIA',transferir:1000,partes:[{parte:1,fecha:'2026-12-04',transferir:1000}]};
const itemA2={...itemA,partes:[{parte:1,fecha:'2026-12-04',transferir:500},{parte:2,fecha:'2026-12-11',transferir:500}]};
let expediente,archivo=null;
const abrirResp=()=>({expediente,resumen:{noi:{cero:false,guardado:false,diferencias:0},personas:expediente.snapshot.items.map(i=>({...i,pagado:0,pagado_partes:[0,0],estado_pago:'PENDIENTE',estado_timbrado:'SIN_TIMBRAR',cfdi:[],cheques:[]})),
 totales:{personas:expediente.snapshot.items.length,transferir:0,isr:0,pagado:0,pagados:0,timbrados_coinciden:0}},pagos:respuestas.pagos||[],archivos:[],timbrados:[],cheques:[],permisos:{aprobar:true},solo_lectura:false});
box.sb={rpc:async(fn,args)=>{const acc=args.p_accion||'';llamadas.push(fn+(acc?'/'+acc:''));
 if(fn==='control_conciliador_aguinaldo_conflictos')return {data:respuestas.conflictos,error:null};
 if(fn==='control_conciliador_aguinaldo'&&acc==='ABRIR')return {data:abrirResp(),error:null};
 if(fn==='control_conciliador_aguinaldo'&&acc==='ARCHIVO_INICIAR')return {data:archivo||{id:'arch1',estado:'ARCHIVADO',revision:1,ruta:'r'},error:null};
 if(fn==='control_conciliador_aguinaldo'&&acc==='PROPUESTA'){respuestas.propuesta=args.p_datos.propuesta;respuestas.revision=args.p_datos.revision;return {data:{id:'arch1',estado:'LEIDO',revision:args.p_datos.revision+1},error:null};}
 if(fn==='control_conciliador_aguinaldo'&&acc==='IMPORTAR_BANCO')return {data:{archivo_id:'arch1',importados:respuestas.propuesta.records.filter(r=>r.seleccionado&&!r.registrado).length,reutilizados:0},error:null};
 if(fn==='control_conciliador_aguinaldo_segunda_parte'){respuestas.ultima=args.p_datos;if(acc==='PREVISUALIZAR')return {data:respuestas.vista,error:null};}
 return {data:null,error:{message:'RPC no simulada '+fn+'/'+acc}};}};
const cargar=async(nombre,texto)=>{const el=$('cag-banco');Object.defineProperty(el,'files',{value:[{name:nombre,size:texto.length,type:'application/pdf',arrayBuffer:async()=>new TextEncoder().encode(texto).buffer}],configurable:true});
 el.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(40);};
const abrirCon=async snapshot=>{expediente={id:'exp1',folio:1,ejercicio:2026,revision:3,paso_actual:1,estado:'ABIERTO',empresa_codigo:'PLATINUM',snapshot,snapshot_sha256:'c'.repeat(64),noi:null};box.closeModal?.(true);await CA.abrirExpediente('exp1',2);await tick(10);};
(async()=>{
 // 1) Lector: el pago de una persona activa que no está en la fotografía (alta posterior) se explica; no se selecciona.
 const texto=banco([['11/12/2026','7890','PEREZ JUAN',500],['11/12/2026','3333','RUIZ LUIS',338.01]]);
 const lb=P.leerBanco(texto,[itemA],[A,B,N,R,E],['2026-12-04']),[rA,rN]=lb.records;
 ok(lb.validacion.ok&&lb.records.length===2,'comprobante ficticio leído y cuadrado');
 eq([rA.trabajador_id,rA.parte,rA.seleccionado,rA.fuera_fotografia],[A.id,1,true,undefined],'la persona de la fotografía se asocia como siempre');
 eq([rN.trabajador_id,rN.seleccionado,rN.asociacion.estado,rN.fuera_fotografia],[null,false,'SIN_ASOCIAR',{trabajador_id:N.id,numero:7,nombre:'RUIZ LUIS',alta:'2026-12-07',estado:'COINCIDE'}],'alta posterior: sin asociar a la fotografía, pero se dice quién es y su fecha de alta');
 ok(!P.leerBanco(texto,[itemA],[A,{...N,eliminado:true}],['2026-12-04']).records[1].fuera_fotografia,'un registro eliminado no se propone');
 const rb=P.leerBanco(texto,[itemA],[A,{...N,estatus:'BAJA',fecha_baja:'2026-12-12'}],['2026-12-04']).records[1];
 ok(rb.baja_fuera&&!rb.fuera_fotografia,'una baja posterior al pago sigue la ruta de bajas pagadas, no la de altas');
 const rr=P.leerBanco(banco([['11/12/2026','4444','SOTO EVA',300]]),[itemA],[A,R],['2026-12-04']).records[0];
 eq(rr.fuera_fotografia&&rr.fuera_fotografia.alta,'2026-12-08','con reingreso se muestra la fecha de reingreso');
 eq(P.leerBanco(texto,[itemA2],[A,N],['2026-12-04','2026-12-11']).records.map(r=>[r.trabajador_id,r.parte]),[[A.id,2],[null,2]],'con dos partes, el pago del 11/12 va a la parte 2');

 // 2) Pantalla: expediente de pago único (04/12) con comprobantes del 11/12: se explica la ruta de la segunda parte.
 await abrirCon({partes:1,fechas:['2026-12-04'],items:[itemA]});
 await cargar('REPORTE 11 DIC.pdf',texto);
 let panel=$('cag-panel').textContent;
 ok(panel.includes('Pagos del 11/12/2026: posteriores al pago único del 04/12/2026'),'avisa que los pagos son posteriores al pago único (segunda parte)');
 ok(panel.includes('#7 RUIZ LUIS (alta 07/12/2026) · $'+mx(338.01)),'lista a quien no está en la fotografía, con su alta y el importe');
 ok(panel.includes('corrida recalculada con un solo pago el 11/12/2026')&&panel.includes('pasan solos a la parte 2')&&panel.includes('vuelve a cargar este comprobante'),'indica los pasos: segunda parte desde la corrida y volver a cargar');
 ok(panel.includes('Sin asociar · no está en la fotografía')&&panel.includes('#7 RUIZ LUIS · alta 07/12/2026'),'la columna Persona dice por qué está sin asociar');
 ok(document.querySelector('[data-cag-rec="1"]').hasAttribute('disabled')&&document.querySelector('[data-cag-rec="0"]').hasAttribute('checked')&&!document.querySelector('[data-cag-rec="0"]').hasAttribute('disabled'),'el renglón fuera de la fotografía no se puede seleccionar');
 eq(respuestas.propuesta.records[1].fuera_fotografia.trabajador_id,N.id,'la explicación viaja en la propuesta guardada');

 // 3) Volver a cargar un comprobante con operaciones ya registradas: se conservan intactas y sólo se releen las pendientes.
 const {fuera_fotografia:_f,...nViejo}=rN,regA={...rA,registrado:true,pago_registrado_id:'pg-1',parte:2,confirmar_identidad:false};
 archivo={id:'arch1',estado:'LEIDO',revision:4,ruta:'r',propuesta:{...lb,records:[regA,nViejo]}};
 llamadas.length=0;await cargar('REPORTE 11 DIC.pdf',texto);
 eq([llamadas.filter(x=>x.endsWith('/PROPUESTA')).length,respuestas.revision],[1,4],'propuesta sobre la revisión vigente del archivo');
 eq(respuestas.propuesta.records[0],regA,'la operación registrada se envía idéntica (el servidor la exige intacta)');
 ok(respuestas.propuesta.records[1].fuera_fotografia&&!respuestas.propuesta.records[1].registrado,'la pendiente toma la lectura nueva');
 ok($('cag-msg').textContent.includes('(1 ya registradas)'),'el mensaje dice cuántas ya estaban registradas');
 ok(!document.querySelector('[data-cag-rec="0"]')&&$('cag-panel').innerHTML.includes('✔'),'la registrada se muestra como registrada');
 click(document.querySelector('[data-cag="importar-banco"]'));await tick(40);
 eq(respuestas.propuesta.records[0],regA,'al registrar, la operación anterior sigue intacta');
 archivo={...archivo,propuesta:{...lb,records:[{...regA,importe:501},nViejo]}};llamadas.length=0;toasts.length=0;
 await abrirCon({partes:1,fechas:['2026-12-04'],items:[itemA]});await cargar('REPORTE 11 DIC.pdf',texto);
 ok(toasts.at(-1)?.t==='err'&&toasts.at(-1).s.includes('no coincide renglón por renglón')&&!llamadas.some(x=>x.endsWith('/PROPUESTA')),'si la lectura no coincide con lo registrado no se envía nada');
 archivo={...archivo,propuesta:{...lb,records:[regA]}};llamadas.length=0;toasts.length=0;
 await abrirCon({partes:1,fechas:['2026-12-04'],items:[itemA]});await cargar('REPORTE 11 DIC.pdf',texto);
 ok(toasts.at(-1)?.t==='err'&&!llamadas.some(x=>x.endsWith('/PROPUESTA')),'otro número de renglones: tampoco se relee');
 archivo={...archivo,propuesta:{...lb,records:[{...rA},nViejo]}};llamadas.length=0;
 await abrirCon({partes:1,fechas:['2026-12-04'],items:[itemA]});await cargar('REPORTE 11 DIC.pdf',texto);
 ok(respuestas.propuesta.records[1].fuera_fotografia&&!$('cag-msg').textContent.includes('ya registradas'),'sin registradas, la lectura nueva reemplaza la anterior como siempre');
 archivo=null;

 // 4) Ya en dos partes: no se habla de pago único; sólo de quien no está en la fotografía.
 await abrirCon({partes:2,fechas:['2026-12-04','2026-12-11'],items:[itemA2]});await cargar('REPORTE 11 DIC.pdf',texto);
 panel=$('cag-panel').textContent;
 ok(!panel.includes('posteriores al pago único')&&panel.includes('1 pago(s) de personas que no están en esta fotografía')&&panel.includes('#7 RUIZ LUIS'),'en dos partes sólo se señala a quien falta en la fotografía');
 // 5) Sin altas ni fechas posteriores: sin aviso.
 await abrirCon({partes:1,fechas:['2026-12-04'],items:[itemA]});await cargar('A.pdf',banco([['04/12/2026','7890','PEREZ JUAN',1000]]));
 panel=$('cag-panel').textContent;
 ok(!panel.includes('posteriores al pago único')&&!panel.includes('no están en esta fotografía'),'comprobante normal: sin avisos');
 // 5b) Pago único declarado con fecha posterior a la programada (p. ej. la de aplicación del comprobante general): el comprobante
 // de esa persona no se anuncia como segunda parte; su renglón pide indicar si lo sustituye o si es otra operación.
 respuestas={pagos:[{id:u(90),trabajador_id:A.id,parte:1,medio:'TRANSFERENCIA',estado:'EXITOSO',fecha_pago:'2026-12-08',importe:1000,archivo_id:u(91),declaracion:{tipo:'DISPERSION_DECLARADA'}}]};
 await abrirCon({partes:1,fechas:['2026-12-04'],items:[itemA]});await cargar('B.pdf',banco([['11/12/2026','7890','PEREZ JUAN',1000]]));
 panel=$('cag-panel').textContent;
 ok(!panel.includes('posteriores al pago único')&&panel.includes('que puede ser esta misma operación'),'declarado el 08/12 (pago único del 04/12): el comprobante del 11/12 se decide en su renglón, no como segunda parte');
 respuestas={};

 // 6) Vista previa de la segunda parte: avisa cuántos pagos ya registrados de esa fecha pasan a la parte 2.
 const entrada={ejercicio:2026,salario_base:400,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-10',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},
  fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-11',metodo_isr:'ART174',ingreso_mensual_ordinario:15200,tarifa_mensual:[[0.01,1e12,0,10]]};
 const f=AG.calcularComponentes(entrada,null,'REGISTRADO',[]);
 const pr=UI.armarProyeccion([{w:A,fila:f,x:{},dest:{fecha_pago:'2026-12-11'},puede_aplicar:true}],{p:{ejercicio:2026,centro:OBRA.id,metodo_isr:'ART174',componentes:'REGISTRADO'},empresa:'PLATINUM',pago:{partes:1,fecha1:'2026-12-11'}});
 expediente={...expediente,snapshot:{partes:1,fechas:['2026-12-04'],items:[itemA]}};
 const conflictos={conflictos:[{id:'exp1',obra_id:OBRA.id,obra_pedida:OBRA.id,centro:'CENTRO FICTICIO',folio:1,estado:'ABIERTO',pagos:2,timbrados:0,cheques:0,reemplazable:false,en_conflicto:1,motivo:'Ya tiene pagos'}],puede_reemplazar:true};
 const vista=k=>({filas:[{trabajador_id:A.id,numero:1,nombre:'PEREZ JUAN',estado:'RECALCULADO',total_antes:1000,pagado:500,total:1000,parte2:500}],huella:'h',errores:0,puede_confirmar:true,
  resumen:{personas:1,recalculados:1,bajas:0,sin_recalculo:0,pagado:500,total:1000,parte2:500,pagos_segunda_parte:k}});
 respuestas={conflictos,vista:vista(2)};
 let p=CA.enviar(pr);await tick(20);
 ok($('cag2').textContent.includes('2 pago(s) del 11/12/2026 ya registrados')&&$('cag2').textContent.includes('pasan a la 2ª parte al confirmar'),'vista previa: los pagos ya registrados de esa fecha pasan a la parte 2');
 click($('cag2-cancelar'));await p;
 respuestas={conflictos,vista:vista(0)};p=CA.enviar(pr);await tick(20);
 ok($('cag2')&&!$('cag2').textContent.includes('ya registrados')&&!$('cag2').textContent.includes('sin pago registrado'),'sin pagos previos de esa fecha no aparece el aviso');
 click($('cag2-cancelar'));await p;
 const v3=vista(0);v3.filas.push({trabajador_id:u(25),numero:4,nombre:'DIAZ RITA',estado:'RECALCULADO',total_antes:800,pagado:0,total:780,parte2:780},{trabajador_id:N.id,numero:7,nombre:'RUIZ LUIS',estado:'NUEVO',total_antes:0,pagado:0,total:338.01,parte2:338.01},{trabajador_id:u(26),numero:5,nombre:'MORA LUZ',estado:'BAJA_SIN_PAGO',total_antes:600,pagado:0,total:0,parte2:0});
 respuestas={conflictos,vista:v3};p=CA.enviar(pr);await tick(20);
 const t3=$('cag2').textContent;
 ok(t3.includes('1 persona(s) sin pago registrado de la 1ª parte')&&t3.includes('#4 DIAZ RITA')&&!t3.includes('#7 RUIZ LUIS):')&&!t3.includes('DIAZ RITA, #5')&&t3.includes('pagó el 04/12/2026'),'avisa (sin bloquear) a quien no tiene registrado el pago de la 1ª parte; las altas nuevas y las bajas sin 1ª parte (ya señaladas) no cuentan');
 ok(!!$('cag2-ok'),'el aviso no bloquea la confirmación');
 ok(!t3.includes('conservan su total anterior'),'sin corrida íntegra no aparece el aviso de totales conservados');
 click($('cag2-cancelar'));await p;
 // Corrida «Registrado y diferencial» (íntegro): el servidor conserva el total de quien ya cobró; la vista previa lo explica.
 const v4=vista(0);v4.resumen.conservados_integro=3;respuestas={conflictos,vista:v4};p=CA.enviar(pr);await tick(20);
 ok($('cag2').textContent.includes('3 persona(s) con pagos registrados conservan su total anterior')&&$('cag2').textContent.includes('aplica sólo a quien no ha cobrado'),'vista previa: quien ya cobró conserva su total; el íntegro sólo para pendientes');
 click($('cag2-cancelar'));await p;
 console.log(`PASS conciliador de aguinaldo · pagos fuera de la fotografía: ${n} comprobaciones; altas posteriores explicadas, aviso de segunda parte no registrada, relectura que conserva lo registrado y aviso en la vista previa.`);
})().catch(e=>{console.error(e);process.exit(1);});
