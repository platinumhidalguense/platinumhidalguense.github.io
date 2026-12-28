// Dispersión de aguinaldo declarada sin comprobante bancario, desde la interfaz del Conciliador de aguinaldo (módulo 88).
// 1) Lector (siempre): hojas de pago de la corrida real (fiscal e interna, pago único y dos partes), el formato anterior
//    («NETO A PAGAR») y el Excel de dispersión por parte del conciliador; secciones de cheque/sin cuenta y otros centros
//    excluidos; subtotal alterado, otro ejercicio o libro sin hoja de pago se rechazan.
// 2) Con las definiciones privadas: flujo completo contra PostgreSQL local (PGlite) con las funciones de producción y la
//    migración nueva: permisos, comparación, confirmaciones, registro, marcas en pagos y finiquito, anulación; comprobante
//    general BBVA (resumen del lote sin detalle por persona): lectura, fecha de aplicación, diferencias y registro. Datos ficticios.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
const SOPORTE=require('./soporte_aguinaldo_dispersion_pg.cjs');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=10)=>{for(let i=0;i<k;i++)await new Promise(r=>setTimeout(r,8));};
const {window,document}=parseHTML('<html><body><div id="modals"></div></body></html>');
const u=i=>'71000000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA={id:u(10),nombre:'OBRA FICTICIA',empresa_codigo:'JIRE',fecha_inicio:'2026-01-05',activa:true},OTRA={id:u(11),nombre:'OTRA OBRA',empresa_codigo:'JIRE'};
const W=(id,no,o)=>({id,obra_id:OBRA.id,no_trab:no,estatus:'ACTIVO',periodo_pago:'SEMANAL',eliminado:false,banco:'BBVA',forma_pago:'TRANSFERENCIA',...o});
const A=W(u(20),1,{nombres:'ANA',primer_apellido:'PÉREZ',segundo_apellido:'LÓPEZ',cuenta:'0123451111'});
const B=W(u(21),2,{nombres:'BETO',primer_apellido:'GÓMEZ',segundo_apellido:'RUIZ',cuenta:'0123452222'});
const C=W(u(22),3,{nombres:'CARLA',primer_apellido:'DÍAZ',segundo_apellido:'SOTO',cuenta:'',clabe:''});
const X=W(u(23),9,{obra_id:OTRA.id,nombres:'XIMENA',primer_apellido:'OTRA',cuenta:'0123459999'});
// ---------- Código real ----------
const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
for(const p of mods){const s=fs.readFileSync(p,'utf8');for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1','BORD','ST','ERRORES_CLAROS','ESTADOS_CLAROS'].includes(x.id.name)))code.push(s.slice(node.start,node.end));}
const toasts=[];let uid=u(1),respuestas=[],confirma=true;
const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setImmediate,TextDecoder,TextEncoder,Uint8Array,DOMParser:window.DOMParser,XLSX,
 crypto:require('node:crypto').webcrypto,OBRA,OBRAS:[OBRA,OTRA],WORKERS:[A,B,C,X],USER:{id:u(1),email:'admin@prueba.test'},EMPRESA_ACTIVA:'JIRE',EMPRESAS:{JIRE:{nombre:'JIRE'}},
 CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81}},confirm:()=>confirma,prompt:()=>respuestas.shift()??null,scrollTo:()=>{}};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtD=v=>{if(!v)return'';const[y,m,d]=String(v).slice(0,10).split('-');return d+'/'+m+'/'+y;};
const today=()=>'2026-12-18';
`+code.join('\n'),box);
for(const m of ['58-conciliador-core','44-respaldo-recibos','72-aguinaldo-nucleo','74-aguinaldo-corrida','88-conciliador-aguinaldo'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
Object.assign(box,{toast:(s,t)=>toasts.push({s,t}),puedeEditarTrabajador:()=>true,razonSocialEmpresa:()=>'RAZÓN FICTICIA',pdfBytesToText:async b=>new TextDecoder().decode(b)});
const CA=box.PLATINUM_CONCILIADOR_AGUINALDO,P=CA._pruebas,AG=box.PLATINUM_AGUINALDO,UI=box.PLATINUM_AGUINALDO_UI._pruebas,$=id=>document.getElementById(id);
const click=el=>{assert(el,'elemento inexistente');el.dispatchEvent(new window.Event('click',{bubbles:true}));};
const cambiar=(el,prop,valor)=>{assert(el,'elemento inexistente');el[prop]=valor;el.dispatchEvent(new window.Event('change',{bubbles:true}));};
const archivo=(nombre,bytes)=>{bytes=new Uint8Array(bytes);return {name:nombre,size:bytes.length,type:'',arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};};
const subirA=async(id,files)=>{const el=$(id);assert(el,'falta '+id);Object.defineProperty(el,'files',{value:files,configurable:true});el.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(40);};
const hojasDe=bytes=>{const wb=XLSX.read(bytes,{type:'array'});return wb.SheetNames.map(nombre=>({nombre,matriz:XLSX.utils.sheet_to_json(wb.Sheets[nombre],{header:1,defval:'',raw:true,blankrows:true})}));};
const libro=hs=>{const wb=XLSX.utils.book_new();for(const [nombre,rows] of hs)XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),nombre);return XLSX.write(wb,{type:'array',bookType:'xlsx'});};
// ---------- Proyección real de la corrida ----------
const entrada={ejercicio:2026,salario_base:500,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-03',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},
 fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-11',metodo_isr:'ART174',ingreso_mensual_ordinario:15200,tarifa_mensual:[[0.01,1e12,0,10]]};
const fila=(w,sb)=>{const f=AG.calcularComponentes({...entrada,salario_base:sb},null,'REGISTRADO',[]);return {w,fila:f,x:{},dest:{fecha_pago:'2026-12-11'},puede_aplicar:f.estado==='LISTA'};};
const P_={ejercicio:2026,centro:OBRA.id,metodo_isr:'ART174',componentes:'REGISTRADO'};
const pr=UI.armarProyeccion([fila(A,500),fila(B,333.33),fila(C,250),fila(X,400)],{p:P_,empresa:'JIRE',pago:{partes:1,fecha1:'2026-12-11'}});
const pr2=UI.armarProyeccion([fila(A,500),fila(B,333.33)],{p:P_,empresa:'JIRE',pago:{partes:2,fecha1:'2026-12-04',fecha2:'2026-12-11'}});
const tr=w=>pr.filas.find(x=>x.w.id===w.id).total.transferir;

(async()=>{
 // ---------- 1) Lector ----------
 {const h=P.leerProyeccionPagada(hojasDe(XLSX.write(UI.libroProyeccion(pr),{type:'array',bookType:'xlsx'})),{obra:OBRA.nombre,ejercicio:2026});
  eq(h.map(x=>[x.nombre,x.fecha,x.parte,x.ejercicio,x.interna,x.errores]),[['PAGO 11-12-2026','2026-12-11',1,2026,false,[]]],'corrida fiscal: hoja de pago, fecha y ejercicio del título');
  eq(h[0].filas.map(f=>[f.numero,f.nombre,f.cuenta_mask,f.importe]),[['1','PÉREZ LÓPEZ ANA','1111',tr(A).toFixed(2)],['2','GÓMEZ RUIZ BETO','2222',tr(B).toFixed(2)]],'transferencias del centro con cuenta (últimos 4) y neto');
  eq([h[0].excluidos,h[0].subtotal,h[0].suma],[{cheque:0,por_definir:1,otro_centro:1},h[0].suma,Math.round((tr(A)+tr(B)+tr(X))*100)/100],'sin cuenta y otro centro no se declaran; el subtotal cuadra');}
 {const h=P.leerProyeccionPagada(hojasDe(XLSX.write(UI.libroProyeccion(pr2),{type:'array',bookType:'xlsx'})),{obra:OBRA.nombre,ejercicio:2026});
  eq(h.map(x=>[x.nombre,x.fecha,x.parte,x.filas.length]),[['PARTE 1 04-12-2026','2026-12-04',1,2],['PARTE 2 11-12-2026','2026-12-11',2,2]],'dos partes: una hoja por parte (el concentrado no es hoja de pago)');
  eq(h[1].filas.map(f=>f.importe),pr2.filas.map(x=>x.partes[1].transferir.toFixed(2)),'neto de la parte 2');}
 {const pri=UI.armarProyeccion([fila(A,500),fila(B,333.33)],{p:P_,empresa:'JIRE',pago:{partes:1,fecha1:'2026-12-11'},interna:true});
  const h=P.leerProyeccionPagada(hojasDe(XLSX.write(UI.libroProyeccion(pri),{type:'array',bookType:'xlsx'})),{obra:OBRA.nombre,ejercicio:2026});
  eq(h.map(x=>[x.nombre,x.interna,x.filas.length,x.errores]),[['PAGO 11-12-2026',true,2,[]]],'proyección interna: se lee su neto de proyección (la referencia fiscal no es hoja de pago)');}
 // Formato anterior de la corrida (el Excel con el que se dispersó): «NETO A PAGAR», ISR, sección, subtotal y nota.
 const anterior=(o={})=>libro([['PAGO 11-12-2026',[['PROYECCIÓN INTERNA DE AGUINALDO 2026 · CÁLCULO INTERNO · PAGO 11/12/2026'],['RAZÓN FICTICIA · OBRA FICTICIA · ISR art. 174 RLISR · simulación 11/12/2026'],
  ['NO.','NOMBRE COMPLETO','CENTRO','CUENTA','CLABE','BANCO','AGUINALDO\r\nCAUSADO','ISR','NETO A PAGAR','FORMA DE PAGO'],['AGUINALDO POR TRANSFERENCIA · 2 trabajadores'],
  [1,'PÉREZ LÓPEZ ANA','OBRA FICTICIA','0123451111','—','BBVA',o.bA??6000,280.15,o.nA??5719.85,'TRANSFERENCIA'],[2,'GOMEZ RUIZ BETO','OBRA FICTICIA','0123452222','—','BBVA',2396.01,0,2396.01,'TRANSFERENCIA'],
  ['SUBTOTAL AGUINALDO POR TRANSFERENCIA','','','','','','','',o.sub??8115.86,''],['TOTAL · 2 TRABAJADORES'],['Cálculo interno: nota.']]],['REFERENCIA FISCAL',[['REFERENCIA FISCAL'],[''],['NO.','NOMBRE COMPLETO','NETO FISCAL'],[1,'X',1]]]]);
 {const h=P.leerProyeccionPagada(hojasDe(anterior()),{obra:OBRA.nombre,ejercicio:2026});
  eq(h.map(x=>[x.nombre,x.fecha,x.interna,x.subtotal,x.suma,x.errores,x.filas.map(f=>[f.linea,f.numero,f.importe,f.cuenta_mask])]),[['PAGO 11-12-2026','2026-12-11',true,8115.86,8115.86,[],[[5,'1','5719.85','1111'],[6,'2','2396.01','2222']]]],'formato anterior: NETO A PAGAR');
  ok(/no coincide con la suma/.test(P.leerProyeccionPagada(hojasDe(anterior({nA:5700})),{obra:OBRA.nombre})[0].errores[0]),'renglón alterado frente al subtotal: se rechaza');
  ok(/aguinaldo 2026 y el expediente del 2025/.test(P.leerProyeccionPagada(hojasDe(anterior()),{obra:OBRA.nombre,ejercicio:2025})[0].errores[0]),'otro ejercicio');
  eq(P.leerProyeccionPagada(hojasDe(anterior()),{obra:'OTRA OBRA'})[0].errores,['La hoja no tiene transferencias de este centro.'],'otro centro: nada que declarar');
  assert.throws(()=>P.leerProyeccionPagada(hojasDe(libro([['NOMINA',[['NO. EMPLEADO','NOMBRE','NETO']]]])),{}),/no tiene una hoja de proyección de pago/);n++;}
 // Excel de dispersión por parte del conciliador (88): «NETO A TRANSFERIR», forma de pago por renglón y TOTAL.
 {const capt=[];const w0=box.XLSX.writeFile;box.XLSX.writeFile=(wb,nombre)=>capt.push({wb,nombre});
  const snap={partes:2,fechas:['2026-12-04','2026-12-11'],items:[{trabajador_id:A.id,numero:1,nombre:'PÉREZ LÓPEZ ANA',pago:'TRANSFERENCIA',transferir:200,partes:[{transferir:100},{transferir:100}]},{trabajador_id:C.id,numero:3,nombre:'DÍAZ SOTO CARLA',pago:'POR DEFINIR',transferir:50,partes:[{transferir:25},{transferir:25}]}]};
  await P.excelParte({d:{expediente:{ejercicio:2026,folio:7,snapshot:snap}}},1);box.XLSX.writeFile=w0;
  const h=P.leerProyeccionPagada(hojasDe(XLSX.write(capt[0].wb,{type:'array',bookType:'xlsx'})),{obra:OBRA.nombre,ejercicio:2026});
  eq(h.map(x=>[x.fecha,x.parte,x.excluidos.por_definir,x.filas.map(f=>[f.numero,f.importe,f.cuenta_mask])]),[['2026-12-11',2,1,[['1','100.00','1111']]]],'Excel de dispersión de la parte 2 del conciliador');}
 if(!SOPORTE.disponible()){console.log(`PASS dispersión declarada (lector): ${n} comprobaciones. ALCANCE PÚBLICO: el flujo con servidor requiere las definiciones privadas.`);return;}

 // ---------- 2) Servidor real (PGlite) ----------
 let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
 const db=new PGlite();await SOPORTE.esquema(db);await SOPORTE.base(db);await SOPORTE.migracion(db);
 const ADMIN=u(1),OPER=u(2);
 await db.query(`insert into public.usuarios_prueba values($1,'ADMIN',true,true,$3),($2,'OPERADOR',true,false,$3)`,[ADMIN,OPER,[OBRA.id,OTRA.id]]);
 await db.query(`insert into public.obras values($1,$2,'JIRE'),($3,$4,'JIRE')`,[OBRA.id,OBRA.nombre,OTRA.id,OTRA.nombre]);
 for(const w of [A,B,C,X])await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres) values($1,$2,$3,$4)',[w.id,w.obra_id,w.no_trab,w.nombres]);
 const snap=P.fotografias(pr).find(f=>f.obra_id===OBRA.id).snapshot;
 const E=(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'JIRE',2026,1,$2::jsonb,encode(sha256(convert_to($2::text,'UTF8')),'hex')) returning id`,[OBRA.id,JSON.stringify(snap)])).rows[0].id;
 box.sb={rpc:async(fn,args)=>{await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:uid,email:uid===ADMIN?'admin@prueba.test':'oper@prueba.test'})]);
   try{const r=['control_conciliador_aguinaldo','control_conciliador_aguinaldo_dispersion'].includes(fn)?await db.query(`select public.${fn}($1,$2::jsonb) r`,[args.p_accion,JSON.stringify(args.p_datos)])
    :await db.query(`select public.${fn}($1::jsonb) r`,[JSON.stringify(args.p_datos)]);return {data:r.rows[0].r,error:null};}catch(e){return {data:null,error:{message:e.message}};}},
  storage:{from:b=>({upload:async ruta=>{await db.query('insert into storage.objects values($1,$2)',[b,ruta]);return {error:null};}})}};
 const panel=()=>$('cag-panel')?.textContent||'',msg=()=>$('cag-msg')?.textContent||'',ultimo=()=>toasts.at(-1)?.s||'';
 // Operador: ve la sección pero no declara.
 uid=OPER;await CA.abrirExpediente(E,2);await tick();
 ok(panel().includes('Registrar dispersión declarada')&&panel().includes('requiere administración o contabilidad')&&!$('cag-decl'),'operador: sin carga de la proyección pagada');
 // Administración: carga el Excel pagado (formato anterior con los netos de la corrida).
 uid=ADMIN;await CA.abrirExpediente(E,2);await tick();ok($('cag-decl'),'administración ve la carga');
 const pagado=(o={})=>anterior({nA:o.nA??tr(A),bA:tr(A),sub:o.sub??Math.round(((o.nA??tr(A))+2396.01)*100)/100});
 // B en la fotografía tiene otro neto: se usa el neto real de B para que coincida.
 const libroOK=libro([['PAGO 11-12-2026',[['PROYECCIÓN INTERNA DE AGUINALDO 2026 · CÁLCULO INTERNO · PAGO 11/12/2026'],['RAZÓN FICTICIA'],['NO.','NOMBRE COMPLETO','CENTRO','CUENTA','CLABE','BANCO','NETO A PAGAR','FORMA DE PAGO'],['AGUINALDO POR TRANSFERENCIA · 2 trabajadores'],
  [1,'PEREZ LOPEZ ANA','OBRA FICTICIA','0123451111','—','BBVA',tr(A),'TRANSFERENCIA'],[2,'GOMEZ RUIZ BETO','OBRA FICTICIA','0123452222','—','BBVA',tr(B),'TRANSFERENCIA'],
  ['SUBTOTAL AGUINALDO POR TRANSFERENCIA','','','','','',Math.round((tr(A)+tr(B))*100)/100,'']]]]);
 await subirA('cag-decl',[archivo('PAGO_AGUINALDO_2026.xlsx',libroOK)]);await tick(20);
 let S=P.estado();ok(S.decl&&S.decl.v,'comparación hecha → '+(S.decl?.error||msg()));
 eq([S.decl.v.ok,S.decl.v.totales.registrar,S.decl.v.totales.bloqueados,S.decl.v.sin_proyeccion.length,S.decl.fecha],[true,2,0,0,'2026-12-11'],'dos coinciden; C (sin cuenta) no se espera por transferencia; fecha del título');
 ok(panel().includes('Coincide')&&panel().includes('Declaro que esta dispersión se pagó tal cual'),'tabla y declaración visibles');
 // Sin motivo ni declaración no registra.
 click(document.querySelector('[data-cag="decl-confirmar"]'));await tick();ok(/mínimo 15/.test(ultimo()),'exige motivo → '+ultimo());
 cambiar($('cag-decl-motivo'),'value','No se descargó el comprobante del lote del banco');
 click(document.querySelector('[data-cag="decl-confirmar"]'));await tick();ok(/Marca la declaración/.test(ultimo()),'exige la declaración → '+ultimo());
 cambiar($('cag-decl-acepto'),'checked',true);
 confirma=false;click(document.querySelector('[data-cag="decl-confirmar"]'));await tick();
 eq((await db.query('select count(*)::int c from public.control_aguinaldo_pagos')).rows[0].c,0,'cancelar el diálogo no registra');
 confirma=true;click(document.querySelector('[data-cag="decl-confirmar"]'));await tick(30);
 ok(/2 pago\(s\) declarados/.test(ultimo()),'registrado → '+ultimo());
 const pg=(await db.query("select trabajador_id,importe::float8 i,declaracion->>'tipo' t,declaracion->>'motivo' m from public.control_aguinaldo_pagos order by linea")).rows;
 eq(pg.map(p=>[p.trabajador_id,p.i,p.t,p.m]),[[A.id,tr(A),'DISPERSION_DECLARADA','No se descargó el comprobante del lote del banco'],[B.id,tr(B),'DISPERSION_DECLARADA','No se descargó el comprobante del lote del banco']],'pagos declarados con su motivo');
 S=P.estado();ok(!S.decl&&panel().includes('sin comprobante bancario')&&panel().includes('Declarada sin comprobante bancario')&&panel().includes('Vigente · 2 sin comprobante bancario'),'marcas en pagos por persona, operaciones y lista de declaradas');
 ok(S.d.resumen.personas.filter(p=>p.estado_pago==='PAGADO').length===2,'A y B pagados');
 // Volver a cargar el mismo Excel: ya declarado.
 await subirA('cag-decl',[archivo('PAGO_AGUINALDO_2026.xlsx',libroOK)]);await tick(20);ok(/ya se declaró/.test(ultimo()),'mismo archivo: ya declarado → '+ultimo());
 // Otro Excel con diferencia de nombre: pide confirmar el renglón; ya registrados no se duplican.
 const libroDif=libro([['PAGO 11-12-2026',[['PROYECCIÓN DE AGUINALDO 2026 · NÓMINA EXTRAORDINARIA · PAGO 11/12/2026'],['RAZÓN FICTICIA'],['NO.','NOMBRE COMPLETO','CENTRO','CUENTA','CLABE','BANCO','NETO A TRANSFERIR','FORMA DE PAGO'],
  [1,'PEREZ LOPEZ ANA','OBRA FICTICIA','0123451111','—','BBVA',tr(A),'TRANSFERENCIA'],[3,'DIAZ SOTO KARLA','OBRA FICTICIA','0123453333','—','BBVA',100,'TRANSFERENCIA']]]]);
 await subirA('cag-decl',[archivo('OTRO.xlsx',libroDif)]);await tick(20);S=P.estado();
 eq(S.decl.v.filas.map(f=>[f.numero,f.estado,f.requiere_confirmacion]),[['1','YA_REGISTRADO',false],['3','POR_CONFIRMAR',true]],'ya registrado y diferencia por confirmar');
 cambiar($('cag-decl-motivo'),'value','Pago aparte sin comprobante del banco a la mano');cambiar($('cag-decl-acepto'),'checked',true);
 click(document.querySelector('[data-cag="decl-confirmar"]'));await tick();ok(/Confirma los renglones con diferencias: #3/.test(ultimo()),'exige confirmar el renglón → '+ultimo());
 cambiar(document.querySelector('[data-cag-decl-conf="5"]'),'checked',true);
 click(document.querySelector('[data-cag="decl-confirmar"]'));await tick(30);ok(/1 pago\(s\) declarados.*1 ya estaban registrados/.test(ultimo()),'registra sólo la nueva → '+ultimo());
 // Anular la primera declaración.
 const primera=(await db.query("select id from public.control_aguinaldo_archivos where nombre='PAGO_AGUINALDO_2026.xlsx'")).rows[0].id;
 respuestas=['Se declaró con la proyección equivocada'];click(document.querySelector(`[data-cag="decl-anular"][data-id="${primera}"]`));await tick(30);
 ok(/2 pago\(s\) declarados anulados/.test(ultimo()),'anulada → '+ultimo());
 ok(panel().includes('Anulada')&&panel().includes('declarado(s) anulado(s)')&&!panel().includes(' rechazado(s)'),'la anulación se distingue de un rechazo bancario');
 // El mismo Excel anulado vuelve a declararse (nuevo intento); con fecha distinta de la programada se confirma la fecha.
 await subirA('cag-decl',[archivo('PAGO_AGUINALDO_2026.xlsx',libroOK)]);await tick(20);S=P.estado();
 eq([S.decl?.v?.totales.registrar,S.decl?.archivo.id],[2,primera],'el Excel anulado vuelve a compararse → '+(S.decl?.error||ultimo()));
 cambiar($('cag-decl-fecha'),'value','2026-12-10');await tick(20);S=P.estado();
 ok(S.decl.v.fecha_distinta&&panel().includes('estaba programada el 11/12/2026 y se declara pagada el 10/12/2026'),'aviso de fecha distinta de la programada');
 cambiar($('cag-decl-motivo'),'value','Se vuelve a declarar con la fecha real del lote');cambiar($('cag-decl-acepto'),'checked',true);
 click(document.querySelector('[data-cag="decl-confirmar"]'));await tick();ok(/Confirma que la parte 1 se pagó el 10\/12\/2026/.test(ultimo()),'exige confirmar la fecha → '+ultimo());
 cambiar($('cag-decl-fecha-ok'),'checked',true);click(document.querySelector('[data-cag="decl-confirmar"]'));await tick(30);
 ok(/2 pago\(s\) declarados/.test(ultimo()),'nuevo intento registrado → '+ultimo());
 eq((await db.query("select fecha_pago::text f,linea,declaracion->>'intento' i from public.control_aguinaldo_pagos where archivo_id=$1 and estado='EXITOSO' order by linea",[primera])).rows,[{f:'2026-12-10',linea:100005,i:'2'},{f:'2026-12-10',linea:100006,i:'2'}],'pagos del segundo intento con la fecha confirmada');
 // Llega el comprobante BBVA: A con la misma fecha e importe declarados (se marca solo) y B con otra fecha (se pregunta: en un
 // pago único puede ser la segunda parte). Sólo administración o contabilidad sustituyen; el operador ve el aviso.
 {let b=(await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:OPER,email:'oper@prueba.test'})]),await db.query("select public.control_conciliador_aguinaldo('ARCHIVO_INICIAR',$1::jsonb) r",[JSON.stringify({expediente_id:E,etapa:2,nombre:'lote.pdf',sha256:'9'.repeat(64)})])).rows[0].r;
  await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[b.ruta]);
  uid=OPER;await CA.abrirExpediente(E,2);await tick();S=P.estado();
  const rec=(w,f,m)=>({titular:[w.primer_apellido,w.segundo_apellido,w.nombres].join(" "),mask:m,estado:'EXITOSO',banco:'BBVA',asociacion:{estado:'COINCIDE',trabajador_id:w.id},seleccionado:true,trabajador_id:w.id,importe:tr(w).toFixed(2),fecha:f,parte:1});
  b=(await db.query("select public.control_conciliador_aguinaldo('ARCHIVO_FINALIZAR',$1::jsonb) r",[JSON.stringify({expediente_id:E,archivo_id:b.id})])).rows[0].r;
  const lote=()=>({tipo:'GLOBAL',folio:'',validacion:{ok:true,errores:[]},records:[rec(A,'2026-12-10','1111'),rec(B,'2026-12-12','2222')]});
  S.banco={archivo:b,nombre:'lote.pdf',lectura:P.marcarDeclarados(lote())};P.pintar();
  ok(!S.banco.lectura.records[0].seleccionado&&!S.banco.lectura.records[0].sustituye_declarado&&panel().includes('lo sustituye o retira administración o contabilidad')&&!document.querySelector('[data-cag-sust]'),
   'operador: la operación del pago declarado queda sin seleccionar y sin casilla');
  {const l=P.marcarDeclarados({tipo:'GLOBAL',folio:'',validacion:{ok:true,errores:[]},records:[{...rec(A,'2026-12-10','1111'),estado:'RECHAZADO'}]});S.banco={archivo:b,nombre:'lote.pdf',lectura:l};P.pintar();
   ok(!l.records[0].seleccionado&&panel().includes('este rechazo lo registra administración o contabilidad'),'operador: el rechazo del pago declarado queda sin seleccionar');
   l.records[0].seleccionado=true;click(document.querySelector('[data-cag="importar-banco"]'));await tick(20);
   ok(/lo registra administración o contabilidad \(decide si retira la declaración\); quítalo de la selección/.test(ultimo()),'operador: no lo registra aunque lo vuelva a seleccionar → '+ultimo());
   eq((await db.query('select count(*)::int c from public.control_aguinaldo_pagos where archivo_id=$1',[b.id])).rows[0].c,0,'nada registrado');}
  uid=ADMIN;await CA.abrirExpediente(E,2);await tick();S=P.estado();
  S.banco={archivo:b,nombre:'lote.pdf',lectura:P.marcarDeclarados(lote())};P.pintar();
  ok(S.banco.lectura.records[0].sustituye_declarado&&!S.banco.lectura.records[1].sustituye_declarado,'misma fecha e importe: marcada; otra fecha: no');
  ok(panel().includes('Sustituye el pago declarado sin comprobante del 10/12/2026')&&panel().includes('¿Es el comprobante del pago declarado sin comprobante del 10/12/2026')&&panel().includes('si es la segunda parte, no lo marques')
   &&panel().includes('es la segunda parte del aguinaldo'),'la otra fecha se pregunta y conserva el aviso de segunda parte');
  {const l=P.marcarDeclarados({tipo:'GLOBAL',folio:'',validacion:{ok:true,errores:[]},records:[{...rec(A,'2026-12-10','1111'),estado:'RECHAZADO',seleccionado:false},rec(A,'2026-12-10','1111')]});
   ok(!l.records[0].sustituye_declarado&&l.records[1].sustituye_declarado,'rechazo y reintento exitoso del mismo día: se marca el exitoso');}
  {const prev=S.banco;S.banco={archivo:b,nombre:'otro.pdf',lectura:P.marcarDeclarados({tipo:'GLOBAL',folio:'',validacion:{ok:true,errores:[]},records:[rec(A,'2026-12-09','1111')]})};P.pintar();
   ok(!S.banco.lectura.records[0].sustituye_declarado&&document.querySelector('[data-cag-otra="0"]')&&panel().includes('Esta persona tiene un pago declarado sin comprobante que puede ser esta misma operación'),
    'otra fecha del mismo lado del pago único: no se marca sola y se pide decidir');
   S.banco=prev;P.pintar();}
  cambiar(document.querySelector('[data-cag-sust="0"]'),'checked',false);await tick();
  ok(document.querySelector('[data-cag-otra="0"]')&&!document.querySelector('[data-cag-otra="1"]')&&panel().includes('Esta persona tiene un pago declarado sin comprobante del mismo día'),'misma fecha sin marcar: se pide decidir (sustituye u otra operación)');
  click(document.querySelector('[data-cag="importar-banco"]'));await tick(20);ok(/de una persona con pago declarado sin comprobante del mismo día: marca si lo sustituye o si es otra operación/.test(ultimo()),'sin decidir no se registra (doble pago) → '+ultimo());
  eq((await db.query('select count(*)::int c from public.control_aguinaldo_pagos where archivo_id=$1',[b.id])).rows[0].c,0,'nada registrado');
  cambiar(document.querySelector('[data-cag-sust="0"]'),'checked',true);await tick();cambiar(document.querySelector('[data-cag-sust="1"]'),'checked',true);await tick();
  ok((panel().match(/Sustituye el pago declarado sin comprobante del 10\/12\/2026/g)||[]).length===2&&!panel().includes('es la segunda parte del aguinaldo')&&panel().includes('marcadas como comprobante de la dispersión declarada'),
   'marcadas ambas: sustituyen y no se toman por segunda parte');
  click(document.querySelector('[data-cag="importar-banco"]'));await tick(40);ok(/2 pago\(s\) registrados/.test(ultimo()),'comprobante registrado sin pedir vincular → '+ultimo());}
 {const ps=(await db.query("select trabajador_id t,estado,fecha_pago::text f,declaracion is not null d from public.control_aguinaldo_pagos where trabajador_id=any($1) and (declaracion is null or declaracion->>'intento'='2') order by trabajador_id,d desc",[[A.id,B.id]])).rows;
  eq(ps.map(p=>[p.t,p.estado,p.f,p.d]),[[A.id,'RECHAZADO','2026-12-10',true],[A.id,'EXITOSO','2026-12-10',false],[B.id,'RECHAZADO','2026-12-10',true],[B.id,'EXITOSO','2026-12-12',false]],'cada declarado queda sustituido por su pago bancario (B con la fecha del banco)');
  S=P.estado();eq(S.d.resumen.personas.filter(p=>p.trabajador_id!==C.id).map(p=>[p.estado_pago,p.pagado]),[['PAGADO',tr(A)],['PAGADO',tr(B)]],'sin excedente: no se duplicó');
  ok(panel().includes('declarado sustituido por comprobante BBVA')&&panel().includes('Declarada · sustituida por comprobante BBVA')&&panel().includes('2 sustituido(s) por comprobante BBVA')&&!panel().includes(' rechazado(s)'),'la sustitución se distingue de un rechazo y de una anulación');
  ok(panel().includes('Resuelta con comprobantes BBVA')&&panel().includes('intento 1')&&panel().includes('intento 2')&&!document.querySelector(`[data-cag="decl-anular"][data-id="${primera}"]`),'historial de intentos; resuelta sin «Anular»');}
 // Regla de alcance del cliente (misma regla que el servidor), sobre un estado simulado: dos partes y pago único.
 {S=P.estado();const snap0=S.d.expediente.snapshot,pagos0=S.d.pagos;
  const dp={id:'d1',trabajador_id:A.id,estado:'EXITOSO',declaracion:{tipo:'DISPERSION_DECLARADA'},fecha_pago:'2026-12-04',parte:1,importe:3000};
  const r=(f,parte,estado='EXITOSO')=>({trabajador_id:A.id,estado,fecha:f,parte,importe:'3000.00'});
  S.d.expediente.snapshot={...snap0,partes:2,fechas:['2026-12-04','2026-12-11']};S.d.pagos=[dp];
  eq([r('2026-12-04',2),r('2026-12-08',2),r('2026-12-11',2),r('2026-12-03',1),r('2026-12-05',1,'RECHAZADO'),r('2026-12-03',1,'RECHAZADO')].map(x=>!!P.conflicto(x)),[true,true,false,true,true,false],
   'dos partes: mismo día en otra parte y ventana de la parte declarada sí; la parte 2 en su fecha no; un rechazo sólo de su fecha o posterior');
  S.d.expediente.snapshot={...snap0,partes:1,fechas:['2026-12-11']};S.d.pagos=[{...dp,id:'d2',fecha_pago:'2026-12-11'},{...dp,id:'d3',fecha_pago:'2026-12-17'}];
  eq([P.conflicto(r('2026-12-16',1))?.id,P.candidato(r('2026-12-16',1),[])?.id],['d3','d3'],'pago único: se ofrece el mismo declarado que el servidor cita (mismo lado)');
  S.d.expediente.snapshot=snap0;S.d.pagos=pagos0;P.pintar();}
 // El comprobante RECHAZA la transferencia declarada de C (#3): al registrarlo se retira la declaración.
 {let b=(await db.query("select public.control_conciliador_aguinaldo('ARCHIVO_INICIAR',$1::jsonb) r",[JSON.stringify({expediente_id:E,etapa:2,nombre:'rechazo.pdf',sha256:'8'.repeat(64)})])).rows[0].r;
  await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[b.ruta]);b=(await db.query("select public.control_conciliador_aguinaldo('ARCHIVO_FINALIZAR',$1::jsonb) r",[JSON.stringify({expediente_id:E,archivo_id:b.id})])).rows[0].r;
  S=P.estado();S.banco={archivo:b,nombre:'rechazo.pdf',lectura:P.marcarDeclarados({tipo:'INDIVIDUAL',folio:'',validacion:{ok:true,errores:[]},records:[{titular:'DIAZ SOTO CARLA',mask:'3333',estado:'RECHAZADO',banco:'BBVA',asociacion:{estado:'COINCIDE',trabajador_id:C.id},seleccionado:false,trabajador_id:C.id,importe:'100.00',fecha:'2026-12-11',parte:1}]})};P.pintar();
  ok(S.banco.lectura.records[0].seleccionado&&S.banco.lectura.records[0].sustituye_declarado,'el rechazo de la misma fecha e importe se marca y selecciona');
  ok(panel().includes('El banco rechazó el pago declarado del 11/12/2026'),'el renglón rechazado avisa que retira la declaración');
  click(document.querySelector('[data-cag="importar-banco"]'));await tick(40);ok(/1 pago\(s\) registrados/.test(ultimo()),'rechazo registrado → '+ultimo());
  eq((await db.query("select estado,declaracion ? 'rechazado_banco' rb from public.control_aguinaldo_pagos where trabajador_id=$1 and declaracion is not null",[C.id])).rows,[{estado:'RECHAZADO',rb:true}],'la declaración de C se retira');
  ok(panel().includes('el banco rechazó el pago declarado')&&panel().includes('Declarada · rechazada por el banco'),'situación y evidencia del rechazo');
  const otro=(await db.query("select id from public.control_aguinaldo_archivos where nombre='OTRO.xlsx'")).rows[0].id;
  ok(panel().includes('Retirada: el banco rechazó 1 pago(s) declarado(s)')&&document.querySelector(`[data-cag="decl-anular"][data-id="${otro}"]`),'retirada por el banco: se puede anular para volver a declarar el mismo Excel');
  respuestas=['El banco rechazó la transferencia; se vuelve a pagar'];click(document.querySelector(`[data-cag="decl-anular"][data-id="${otro}"]`));await tick(30);
  ok(/Declaración anulada \(sus pagos ya los había rechazado el banco\)/.test(ultimo()),'anulada sin pagos vigentes → '+ultimo());
  // El rechazo bancario del mismo día e importe que un pago declarado ya anulado (B, primera declaración) se registra sin pedir
  // vincular: el único pago igual es el declarado anulado.
  let r2b=(await db.query("select public.control_conciliador_aguinaldo('ARCHIVO_INICIAR',$1::jsonb) r",[JSON.stringify({expediente_id:E,etapa:2,nombre:'rechazo2.pdf',sha256:'7'.repeat(64)})])).rows[0].r;
  await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[r2b.ruta]);r2b=(await db.query("select public.control_conciliador_aguinaldo('ARCHIVO_FINALIZAR',$1::jsonb) r",[JSON.stringify({expediente_id:E,archivo_id:r2b.id})])).rows[0].r;
  S=P.estado();S.banco={archivo:r2b,nombre:'rechazo2.pdf',lectura:P.marcarDeclarados({tipo:'INDIVIDUAL',folio:'',validacion:{ok:true,errores:[]},records:[{titular:'GOMEZ RUIZ BETO',mask:'2222',estado:'RECHAZADO',banco:'BBVA',asociacion:{estado:'COINCIDE',trabajador_id:B.id},seleccionado:true,trabajador_id:B.id,importe:tr(B).toFixed(2),fecha:'2026-12-11',parte:1}]})};P.pintar();
  click(document.querySelector('[data-cag="importar-banco"]'));await tick(40);ok(/1 pago\(s\) registrados/.test(ultimo()),'rechazo del día de un pago declarado anulado se registra → '+ultimo());}
 // Lo escrito en la propuesta se escapa y sólo la marca del servidor cuenta como dispersión declarada.
 {S=P.estado();const malo='<img src=x onerror="window.__x=1">';
  S.d.archivos=[...S.d.archivos,{id:'f1',etapa:2,declarada:true,estado:'APLICADO',propuesta:{fecha:malo,parte:malo,pagos:[],totales:{importe_registrar:malo},declaracion:{declarado_email:malo,declarado_en:malo,motivo:malo},anulada:{sustituidos:malo,motivo:malo}}},
   {id:'f2',etapa:2,declarada:false,estado:'APLICADO',propuesta:{tipo:'DISPERSION_DECLARADA',fecha:'2026-12-01',pagos:[1,2,3],declaracion:{declarado_email:'falso@prueba.test'}}}];
  P.pintar();ok(!document.querySelector('#cag img')&&panel().includes('<img src=x'),'texto de la propuesta escapado (sin elementos inyectados)');
  ok(!panel().includes('falso@prueba.test'),'una propuesta que dice ser declaración sin la marca del servidor no se lista');
  uid=ADMIN;await CA.abrirExpediente(E,2);await tick();}
 // Comprobante general BBVA (resumen del lote sin detalle por persona), en otro expediente del centro con la misma fotografía.
 {const E2=(await db.query(`insert into public.control_aguinaldo_expedientes(obra_id,empresa_codigo,ejercicio,folio,snapshot,snapshot_sha256) values($1,'JIRE',2026,2,$2::jsonb,encode(sha256(convert_to($2::text,'UTF8')),'hex')) returning id`,[OBRA.id,JSON.stringify(snap)])).rows[0].id;
  const total=Math.round((tr(A)+tr(B))*100)/100,fmt=v=>v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const resumen=(o={})=>`Fecha y hora de consulta 14/12/2026 10:40:23 AM Contrato 00000000 Nombre del Cliente EMPRESA FICTICIA SA DE CV BBVA Net Cash - Nómina dispersión Operación autorizada
   Datos del firmante Usuario: PRUEBA1 Poder: 100% Datos de operación Descripción: AGUINALDO OBRA Cifra de control: ${o.cifra??fmt(total)} Fecha de creación: 14/12/2026 Número de registros: ${o.registros??2}
   Fecha de aplicación: ${o.fecha??'14/12/2026'} Instrumento de seguridad: ASD 0000000000 Folio: ${o.folio??'999001'} Folio único: IPF0000000000000000000000000001 Estado operación Porcentaje firmado: 100%
   ${o.sinEstado?'':'Estado: '+(o.estado??'Enviado')} Detalle de firmas Acción Usuario Porcentaje aportado Fecha CREO PRUEBA1 --- 14/12/2026 ${o.extra??''}`;
  const enc=t=>new TextEncoder().encode(t);
  eq(P.leerComprobanteGeneral(resumen()).campos,{folio:'999001',folio_unico:'IPF0000000000000000000000000001',cifra_control:total.toFixed(2),registros:'2',fecha_aplicacion:'2026-12-14',fecha_creacion:'2026-12-14',
   descripcion:'AGUINALDO OBRA',estado:'Enviado',operacion:'Operación autorizada'},'lector: cifra de control, registros, fecha de aplicación, folios y estado del resumen');
  eq(P.leerComprobanteGeneral(resumen({sinEstado:true})).faltan,['el estado'],'lector: avisa lo que no pudo leer');
  ok(P.leerComprobanteGeneral('BBVA Net Cash Datos de la operación Importe: $1,000.00')===null,'lector: un comprobante individual no es comprobante general');
  // Revisión 6 (R6-5): folio sólo con dígitos y sin texto pegado; cifra con dos decimales y miles con coma o espacio; un detalle
  // sin «MXN» (más de dos importes) no es el resumen; «Detalle de firmas» no es un estado.
  {const g=t=>P.leerComprobanteGeneral(t),r0=resumen();
   eq(g(resumen({folio:''})).faltan,['el folio'],'lector: «Folio: Folio único: …» no lee la etiqueta como folio');
   const pegado=g(r0.replace(/Folio: 999001 Folio único: (IPF\d+) Estado operación/,'Folio:999001Folio único:$1Estado operación')).campos;
   eq([pegado.folio,pegado.folio_unico],['999001','IPF0000000000000000000000000001'],'lector: folio y folio único pegados a la etiqueta siguiente');
   eq([g(resumen({cifra:'123 456.78'})).campos.cifra_control,g(resumen({cifra:'123\u00a0456.78'})).campos.cifra_control,g(resumen({cifra:'6000.00'})).campos.cifra_control],['123456.78','123456.78','6000.00'],
    'lector: miles con espacio o espacio duro');
   eq([g(resumen({cifra:'1,234.567'})).faltan,g(resumen({cifra:'6,000'})).faltan],[['la cifra de control'],['la cifra de control']],'lector: una cifra sin dos decimales exactos no se lee');
   eq([g(r0).detalle,g(resumen({extra:'0123451111 PEREZ LOPEZ ANA 100.00 0123452222 DIAZ SOTO CARLA 100.00'})).detalle],[false,true],'lector: importes por persona (sin MXN) = detalle');
   eq(g(resumen({estado:''})).faltan,['el estado'],'lector: «Estado: Detalle de firmas» no es un estado');
   // Revisión 7: porcentajes y montos del resumen con su etiqueta no son detalle; un detalle de una sola operación sí; registros
   // con miles; una sola etiqueta «Folio:» (pegada a un número también); el estado no toma la etiqueta siguiente.
   eq([g(resumen({extra:'Comisión: 15.00 IVA: 2.40 Porcentaje: 100.00% Avance 100.00 %'})).detalle,g(r0.replace('Cifra de control: ','Cifra de control ')).detalle,
     g(r0.replace('Cifra de control: ','Cifra de control ')).campos.cifra_control],[false,false,total.toFixed(2)],'lector (C-2): porcentajes, comisión, IVA y la cifra sin «:» no son detalle');
   eq([g(resumen({extra:'0123451111 PEREZ LOPEZ ANA 100.00'})).detalle,g(resumen({extra:'Importe: $100.00'})).detalle],[true,true],'lector (C-3): un detalle de una sola operación es detalle');
   eq([g(resumen({registros:'1,024'})).campos.registros,g(resumen({registros:'1,02'})).faltan],['1024',['el número de registros']],'lector (C-4): registros con separador de miles');
   eq([g(r0.replace('Folio: 999001','Folio: 999001 Folio: 999555')).faltan,g(r0.replace('Folio: 999001','Folio: 999001 Folio: 999001')).campos.folio,
     g(r0.replace(' Folio: 999001','Folio: 999001')).campos.folio],[['el folio'],'999001','999001'],'lector (C-5): folios distintos no se adivinan; el mismo repetido o pegado a un número sí');
   eq([g(resumen({estado:'Enviado Fecha de envío 14/12/2026'})).campos.estado,g(resumen({estado:'ENVIADO'})).campos.estado,g(resumen({estado:'Folio 1'})).faltan],
    ['Enviado','ENVIADO',['el estado']],'lector (C-6): el estado es la palabra, sin la etiqueta siguiente');
   eq([g(r0.replace(/Folio único: (IPF\d+) Estado operación/,'Folio único: $1estado operación')).campos.folio_unico,g(r0.replace(/Folio único: (IPF\d+) Estado operación/,'Folio único: IPF000ABC123Porcentaje')).campos.folio_unico],
    ['IPF0000000000000000000000000001','IPF000ABC123'],'lector (R7C-5): sólo se quita la mayúscula de una etiqueta pegada conocida');
   eq([g(resumen({extra:'Página 1 de 1 10:40:23.12'})).detalle,g(resumen({estado:'DETALLE DE FIRMAS'})).faltan,g(r0.replace('Estado operación','Estado: Detalle')).campos.estado],
    [false,['el estado'],'Enviado'],'lector: una hora con centésimas no es importe; «DETALLE» no es estado; se toma el primer estado que no es etiqueta');
   // R8-2: el estado con calificativo llega entero (la lista permitida del servidor lo rechaza).
   eq(['ENVIADA PARCIALMENTE','Aplicada Parcialmente','APLICADA CON RECHAZOS','Enviado con errores'].map(e=>g(resumen({estado:e})).campos.estado),
    ['ENVIADA PARCIALMENTE','Aplicada Parcialmente','APLICADA CON RECHAZOS','Enviado con errores'],'lector (R8-2): el estado con calificativo no se recorta');
   // R8-3: fechas con puntos, decimales de la descripción y montos del resumen con etiqueta larga no son detalle.
   eq([g(r0.replace('AGUINALDO OBRA','AGUINALDO 11.12.2026')).detalle,g(r0.replace('AGUINALDO OBRA','AGUINALDO PAGO 1.50')).detalle,g(r0.replace('AGUINALDO OBRA','AGUINALDO PAGO 1.50')).campos.descripcion,
     g(resumen({extra:'Fecha de consulta 14.12.2026'})).detalle,g(resumen({extra:'Poder: 100.00'})).detalle,g(resumen({extra:'Total cargado: 9,000.00'})).detalle,
     g(resumen({extra:'0123451111 PEREZ LOPEZ ANA 3,000.00 Aplicado'})).detalle],[false,false,'AGUINALDO PAGO 1.50',false,false,false,true],
    'lector (R8-3): sólo los importes de operación son detalle');}
  uid=ADMIN;await CA.abrirExpediente(E2,2);await tick();
  // R6-1 (espejo de ag_disp_alcance): en un pago único, la declarada con fecha posterior a la programada alcanza toda operación.
  {const fs1=P.estado().d.expediente.snapshot.fechas;eq(fs1.length,1,'el expediente de prueba es de pago único');
   const f1=fs1[0],al=(df,nf)=>P.alcance({fecha_pago:df,parte:1},{fecha:nf,parte:1}),antes='2026-12-01',despues='2026-12-17',tarde='2026-12-14';
   eq([al(tarde,f1),al(tarde,antes),al(tarde,despues),al(tarde,tarde),al(f1,antes),al(f1,despues),al(antes,f1)],[true,true,true,true,true,false,true],
    'alcance: declarada tarde (14/12) → cualquier operación; declarada en o antes de la programada → posterior puede ser la segunda parte');}
  await subirA('cag-decl',[archivo('PAGO_AGUINALDO_2026.xlsx',libroOK)]);await tick(20);S=P.estado();eq([S.decl.v.ok,S.decl.fecha],[true,'2026-12-11'],'proyección cargada con la fecha de la hoja');
  ok($('cag-decl-comp')&&panel().includes('Comprobante general BBVA'),'se ofrece cargar el comprobante general');
  // Un comprobante con detalle por persona se carga como comprobante BBVA, no como general.
  await subirA('cag-decl-comp',[archivo('DETALLE.pdf',enc(resumen({folio:'999009',extra:'11/12/2026 0123451111 PEREZ LOPEZ ANA EXITOSO $'+fmt(tr(A))+' MXN'})))]);await tick(20);
  ok(/trae el detalle por persona/.test(ultimo())&&!P.estado().decl.comp,'con detalle por persona no es comprobante general → '+ultimo());
  await subirA('cag-decl-comp',[archivo('DETALLE2.pdf',enc(resumen({folio:'999008',extra:'0123451111 PEREZ LOPEZ ANA 100.00 0123452222 DIAZ SOTO CARLA 100.00'})))]);await tick(20);
  ok(/trae el detalle por persona/.test(ultimo())&&!P.estado().decl.comp,'R6-5: un detalle sin «MXN» tampoco es comprobante general → '+ultimo());
  // Uno que no coincide: se muestra la diferencia y no se registra; se quita y se carga el correcto.
  await subirA('cag-decl-comp',[archivo('MAL.pdf',enc(resumen({registros:3,folio:'999002'})))]);await tick(20);S=P.estado();
  eq([S.decl.fecha,S.decl.v.ok,S.decl.v.comprobante.ok],['2026-12-14',false,false],'la fecha pasa a la de aplicación; no coincide');
  ok(/ampara 3 registro\(s\) y la proyección trae 2/.test(panel())&&panel().includes('El comprobante general no coincide con la proyección')&&!document.querySelector('[data-cag="decl-confirmar"]'),'diferencia visible y sin botón de registro');
  click(document.querySelector('[data-cag="decl-comp-quitar"]'));await tick(20);S=P.estado();ok(!S.decl.comp&&S.decl.v.ok&&!S.decl.v.comprobante&&$('cag-decl-comp'),'quitar el comprobante');
  eq([S.decl.fecha,S.decl.fechaHoja],['2026-12-11',null],'C-1: al quitar el comprobante vuelve la fecha de la hoja');
  await subirA('cag-decl-comp',[archivo('AGUINALDO_OBRA_14_DICIEMBRE.pdf',enc(resumen()))]);await tick(20);S=P.estado();
  eq([S.decl.fecha,S.decl.v.ok,S.decl.v.comprobante.ok,S.decl.v.comprobante.folio,S.decl.v.fecha_distinta],['2026-12-14',true,true,'999001',true],'comprobante correcto: coincide; la fecha de pago es la de aplicación');
  ok(panel().includes('✓ Coincide con la proyección')&&panel().includes('la hoja dice 11/12/2026')&&panel().includes('como lo ampara el comprobante general BBVA folio 999001'),'se explica la fecha y la declaración cita el folio');
  cambiar($('cag-decl-motivo'),'value','Sólo se tiene el resumen del lote, sin detalle por persona');cambiar($('cag-decl-acepto'),'checked',true);cambiar($('cag-decl-fecha-ok'),'checked',true);
  click(document.querySelector('[data-cag="decl-confirmar"]'));await tick(30);ok(/2 pago\(s\) declarados/.test(ultimo()),'registrado con comprobante general → '+ultimo());
  const cgs=(await db.query("select declaracion->'comprobante_general'->>'folio' f,fecha_pago::text d from public.control_aguinaldo_pagos where expediente_id=$1 order by linea",[E2])).rows;
  eq(cgs.map(r=>[r.f,r.d]),[['999001','2026-12-14'],['999001','2026-12-14']],'cada pago con el folio y la fecha de aplicación');
  // NEW-2 (espejo del servidor): pago único declarado el 14/12 (programado el 11/12): un rechazo desde el 11/12 puede ser el de
  // la declaración; uno anterior al 11/12 es otro intento.
  {const rech=f=>P.conflicto({trabajador_id:A.id,estado:'RECHAZADO',fecha:f,parte:1,importe:tr(A).toFixed(2)});
   eq([!!rech('2026-12-12'),!!rech('2026-12-11'),!!rech('2026-12-14'),!!rech('2026-12-10')],[true,true,true,false],'rechazo desde la fecha programada alcanza el pago único declarado tarde');
   // R8-1: igual con dos fechas (p. ej. tras registrar la segunda parte): desde la fecha programada de la parte del declarado.
   const sn=P.estado().d.expediente.snapshot,fs0=sn.fechas;sn.fechas=['2026-12-11','2026-12-17'];
   try{eq([!!rech('2026-12-12'),!!rech('2026-12-10')],[true,false],'R8-1: con dos fechas, el rechazo desde la fecha de su parte alcanza al declarado tarde');}finally{sn.fechas=fs0;}}
  ok(panel().includes('Comprobante general BBVA folio 999001')&&panel().includes('comprobante general sin detalle por persona')&&panel().includes('Declarada · comprobante general BBVA folio 999001'),'lista, pagos por persona y operaciones lo indican');
  // El resumen cargado como comprobante BBVA se orienta a la dispersión declarada (no se lee como lote vacío).
  await subirA('cag-banco',[archivo('OTRO_RESUMEN.pdf',enc(resumen({folio:'999003'})))]);await tick(20);
  ok(/es el comprobante general .*Registrar dispersión declarada/i.test(ultimo())&&!P.estado().banco,'en «Comprobantes BBVA» se avisa → '+ultimo());
  // R6-5 (d): un detalle sin «MXN» no se acepta como comprobante general ni se orienta a la dispersión declarada.
  const sinMxn=enc(resumen({folio:'999004',extra:'0123451111 PEREZ LOPEZ ANA 100.00 0123452222 DIAZ SOTO CARLA 100.00'}));
  await CA.abrirExpediente(E2,2);await tick();
  const n0=toasts.length;await subirA('cag-banco',[archivo('DETALLE_SIN_MXN.pdf',sinMxn)]);await tick(20);
  ok(!toasts.slice(n0).some(x=>/es el comprobante general/i.test(x.s)),'en «Comprobantes BBVA» un detalle sin MXN no se confunde con el resumen');}
 // Cerrar avisa de los pagos declarados sin comprobante que queden.
 {const src=fs.readFileSync('frontend/modulos/88-conciliador-aguinaldo.js','utf8');ok(/son dispersión declarada sin comprobante bancario: al cerrar quedan así/.test(src),'el cierre avisa de pagos declarados vigentes');}
 // Finiquito: la referencia del aguinaldo acreditado indica la dispersión declarada.
 {const f=fs.readFileSync('frontend/modulos/33-finiquitos.js','utf8');ok(f.includes("p.evidencia==='DISPERSION_DECLARADA'")&&f.includes('dispersión declarada sin comprobante bancario')&&f.includes('comprobante_general_folio')&&f.includes('con comprobante general BBVA folio'),'finiquito marca la referencia declarada y el folio del comprobante general');}
 console.log(`PASS dispersión declarada de aguinaldo (interfaz + PostgreSQL local): ${n} comprobaciones`);
})().catch(e=>{console.error(e);process.exit(1);});
