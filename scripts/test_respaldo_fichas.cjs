// Respaldo de trabajadores (fichas): una hoja por centro, una fila por trabajador y una columna por dato de la ficha.
// Código real de la plataforma (34 + utilidades, puestos y contratos) con Excel real (xlsx-js-style) y datos ficticios.
// Comprueba que sólo se consultan centros, trabajadores, cuadrillas y la RPC de fechas de ingreso/bajas/reingresos
// (sin acuses, recibos, XML ni documentos) y que cada baja y reingreso sale en su propia columna, todas las veces.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
const {document,window:win}=parseHTML('<html><body><div id="modals"></div><div id="modals2"></div></body></html>');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(a,b,m);n++;};
const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
const constantes=['ERRORES_CLAROS','ESTADOS_CLAROS','ISR_M','F_SEM','PERIODOS','ISR_TABLA','SEMANA1','MES','RF_TEXTO','RF_DINERO','RF_COLUMNAS_TRAB','RESPALDO_ALCANCES','PUESTOS_NOI','CATALOGO_PUESTOS'];
for(const p of mods){const s=fs.readFileSync(p,'utf8');
 for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.id.type==='Identifier'&&x.init&&
  (constantes.includes(x.id.name)||['ArrowFunctionExpression','FunctionExpression'].includes(x.init.type)&&!['$','today'].includes(x.id.name))))code.push(s.slice(node.start,node.end));}
// Datos ficticios: 2 razones sociales, 3 centros con personal y 1 sin personal; 1,205 trabajadores (paginación de 1,000).
const obras=[{id:'o1',nombre:'OBRA NORTE',empresa_codigo:'PLATINUM',registro_patronal:'B0000000001'},{id:'o2',nombre:'ADMINISTRATIVOS: SUR/ESTE',empresa_codigo:'PLATINUM',registro_patronal:'B0000000002'},
 {id:'o3',nombre:'OBRA JIRE',empresa_codigo:'JIRE',registro_patronal:'J0000000003'},{id:'o4',nombre:'CENTRO VACÍO',empresa_codigo:'JIRE',registro_patronal:null}];
const T=(i,obra,extra={})=>({id:'t'+String(i).padStart(5,'0'),obra_id:obra,no_trab:i,estatus:'ACTIVO',primer_apellido:'PATERNO'+i,segundo_apellido:'MATERNO'+i,nombres:'NOMBRE'+i,
 curp:'XEXX010101HNEXXX'+String(i%100).padStart(2,'0'),rfc:'XAXX010101'+String(i%1000).padStart(3,'0'),nss:'0'+String(1000000000+i),fecha_nacimiento:'1990-05-17',genero:'MASCULINO',
 direccion:'CALLE FICTICIA '+i,cp:'01234',telefono:'0771000000',beneficiario:'BENEFICIARIO '+i,benef_parentesco:'HIJO',benef_telefono:'0771999999',benef_porcentaje:100,
 contratista:'MG',id_cuadrilla:'c1',puesto:'OFICIAL ALBAÑIL',fecha_alta:'2026-03-30',periodo_pago:'SEMANAL',sd:'362.00',sdi:'379.8521',sal_semanal:'2534.00',forma_pago:'TRANSFERENCIA',
 banco:'BBVA',cuenta:'0123456789',clabe:'012180001234567890',movimiento_imss:'ALTA CON ACUSE',docs:{INE:'ENTREGADO','CURP (documento)':'PENDIENTE'},eliminado:false,...extra});
const trab=[];for(let i=1;i<=1200;i++)trab.push(T(i,'o1'));
trab.push(T(7,'o2',{id:'a7',periodo_pago:'QUINCENAL',sal_semanal:'5430.00',registro_patronal:'',docs:{INE:'ENTREGADO','ACTA DE NACIMIENTO':'ENTREGADO'}}),T(3,'o2',{id:'a3',estatus:'BAJA',fecha_baja:'2026-11-20',motivo_baja:'RENUNCIA VOLUNTARIA',monto_finiquito:'1234.50'}),
 T(90,'o3',{id:'j90',registro_patronal:'J9999999999',prima_rt:'0.54355'}),T(1,'o3',{id:'j1',estatus:'PENDIENTE',pendiente_manual:true,motivo_pendiente:'SIN CUENTA'}),T(2,'o3',{id:'j2',docs:null,fecha_baja:'2026-04-01',motivo_baja:'TERMINO DE OBRA',fecha_reingreso:'2026-05-04'}));
// Movimientos del servidor: a3 con 4 bajas y 3 reingresos; j90 con un reingreso sin baja capturada; j2 sin respuesta (usa su ficha).
const B=(fecha,motivo)=>({tipo:'BAJA',fecha,motivo}),R=fecha=>({tipo:'REINGRESO',fecha,motivo:null});
const movs=trab.filter(w=>w.id!=='j2').map(w=>({trabajador_id:w.id,ingreso:w.fecha_alta,movimientos:
 w.id==='a3'?[B('2026-05-10','RENUNCIA'),R('2026-06-01'),B('2026-08-15','ABANDONO'),R('2026-09-01'),B('2026-10-10',null),R('2026-10-20'),B('2026-11-20','RENUNCIA VOLUNTARIA')]:
 w.id==='j90'?[R('2026-07-01')]:[]}));
let rpcFalla=null,rpcFallaUnaVez=null,rpcPorCentro=false;
function rpc(nombre,args){consultas.push({rpc:nombre});
 if(nombre!=='respaldo_movimientos_laborales')return Promise.resolve({data:null,error:{message:'RPC no permitida: '+nombre}});
 if(rpcFallaUnaVez){const m=rpcFallaUnaVez;rpcFallaUnaVez=null;return Promise.resolve({data:null,error:{message:m}});}
 if(rpcPorCentro&&args?.p_obra_id){const ids=new Set(trab.filter(w=>w.obra_id===args.p_obra_id).map(w=>w.id));return Promise.resolve({data:JSON.parse(JSON.stringify(movs.filter(m=>ids.has(m.trabajador_id)))),error:null});}
 return Promise.resolve(rpcFalla?{data:null,error:{message:rpcFalla}}:{data:JSON.parse(JSON.stringify(movs)),error:null});}
const consultas=[];
function q(tabla){const st={tabla,filtros:[],orden:null,rango:null,campos:null};const api={
 select(c){st.campos=c;return api;},eq(k,v){st.filtros.push([k,v]);return api;},order(c){st.orden=c;return api;},range(a,b){st.rango=[a,b];return api;},
 then(res,rej){consultas.push({tabla,campos:st.campos,filtros:st.filtros.slice(),rango:st.rango});
  let rows=tabla==='obras'?obras:tabla==='trabajadores'?trab:tabla==='cuadrillas'?[{id:'c1',nombre:'CUADRILLA UNO'}]:null;
  if(!rows)return Promise.resolve({data:null,error:{message:'Tabla no permitida en el respaldo: '+tabla}}).then(res,rej);
  rows=rows.filter(r=>st.filtros.every(([k,v])=>r[k]===v)).slice().sort((a,b)=>String(a[st.orden||'id']).localeCompare(String(b[st.orden||'id'])));
  if(st.rango)rows=rows.slice(st.rango[0],st.rango[1]+1);
  return Promise.resolve({data:rows.map(r=>({...r})),error:null}).then(res,rej);}};return api;}
const descargas=[];
const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,XLSX,performance:{now:()=>0},
 OBRA:obras[0],OBRAS:obras,WORKERS:[],USER:{id:'u'},EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM',corto:'PLATINUM'},JIRE:{nombre:'JIRE',corto:'JIRE'}},
 CFGEMP:{},CUADS:[],sb:{from:q,rpc},setTimeout,clearTimeout,queueMicrotask};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);const today=()=>'2026-12-01';`+code.join('\n')+`
 function toast(){} async function dl(wb,nombre){__descargas.push({wb,nombre});}`,Object.assign(box,{__descargas:descargas}));
const tick=async(k=40)=>{for(let i=0;i<k;i++)await new Promise(r=>setImmediate(r));};
(async()=>{
 await vm.runInContext('exportRespaldo()',box);
 ok(document.getElementById('rf-generar'),'ventana con «Generar Excel»');
 ok(/Incluye/.test(document.getElementById('rf-alcance').textContent)&&/No incluye.*Nóminas, pagos y cheques/.test(document.getElementById('rf-alcance').textContent),'la ventana dice qué incluye y qué no');
 document.getElementById('rf-banco').checked=true; // cuentas completas sólo si se piden
 await vm.runInContext('generarRespaldoFichas()',box);await tick();
 eq(descargas.length,1,'un solo Excel descargado: '+document.getElementById('rf-estado')?.textContent);
 // Sólo padrón: centros, trabajadores (sin eliminados) y cuadrillas; ninguna tabla documental.
 eq([...new Set(consultas.filter(c=>c.tabla).map(c=>c.tabla))].sort(),['cuadrillas','obras','trabajadores'],'sólo se consultan centros, trabajadores y cuadrillas');
 eq(consultas.filter(c=>c.rpc).map(c=>c.rpc),['respaldo_movimientos_laborales'],'una sola RPC: fechas de ingreso, bajas y reingresos');
 ok(consultas.filter(c=>c.tabla==='trabajadores').every(c=>c.filtros.some(([k,v])=>k==='eliminado'&&v===false)),'trabajadores eliminados excluidos en la consulta');
 ok(consultas.filter(c=>c.tabla==='trabajadores').length>=2,'padrón paginado (más de 1,000 filas)');
 // Releer el archivo escrito por la librería real.
 const {wb,nombre}=descargas[0];eq(nombre,'RESPALDO_TRABAJADORES_2026-12-01.xlsx','nombre del archivo');
 const libro=XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});
 eq(libro.SheetNames,['OBRA JIRE','ADMINISTRATIVOS SUR ESTE','OBRA NORTE'],'una hoja por centro con personal (ordenadas por razón social y nombre; caracteres inválidos depurados)');
 const hoja=s=>XLSX.utils.sheet_to_json(libro.Sheets[s],{defval:'',raw:false}),crudo=s=>XLSX.utils.sheet_to_json(libro.Sheets[s],{defval:'',raw:true});
 const norte=hoja('OBRA NORTE'),cab=Object.keys(norte[0]);
 for(const c of ['Número','Apellido paterno','Apellido materno','Nombre(s)','CURP','RFC','NSS','SD','SDI (SBC)','Salario del periodo','Cuenta','CLABE','Banco','Domicilio','Beneficiario','Parentesco del beneficiario','Teléfono del beneficiario','Puesto','Fecha de ingreso','Baja 1','Motivo de baja 1','Reingreso 1','Registro patronal','Expediente: INE'])ok(cab.includes(c),'columna '+c);
 eq(norte.length,1200,'todas las fichas del centro (paginación completa)');
 eq([norte[0]['Número'],norte[1]['Número'],norte[1199]['Número']],['1','2','1200'],'ordenadas por número');
 const r1=norte[0];
 eq([r1['Apellido paterno'],r1['Apellido materno'],r1['Nombre(s)'],r1['Cuadrilla'],r1['Centro de trabajo'],r1['Razón social'],r1['Registro patronal']],['PATERNO1','MATERNO1','NOMBRE1','CUADRILLA UNO','OBRA NORTE','PLATINUM','B0000000001'],'datos de identidad, cuadrilla, centro y registro patronal de la obra');
 eq([r1['CLABE'],r1['Cuenta'],r1['NSS'],r1['C.P.']],['012180001234567890','0123456789','01000000001','01234'],'CLABE, cuenta, NSS y C.P. como texto (ceros a la izquierda conservados)');
 const c1=crudo('OBRA NORTE')[0];eq([c1['SD'],c1['SDI (SBC)'],c1['Salario del periodo']],[362,379.8521,2534],'SD, SDI y salario como números');
 eq([r1['Fecha de nacimiento'],r1['Fecha de ingreso'],r1['Expediente: INE'],r1['Expediente: CURP (documento)']],['17/05/1990','30/03/2026','ENTREGADO','PENDIENTE'],'fechas legibles y estado del expediente documental');
 const adm=hoja('ADMINISTRATIVOS SUR ESTE');
 eq(adm.map(r=>[r['Número'],r['Estatus']]),[['3','BAJA'],['7','ACTIVO']],'incluye bajas, ordenado por número');
 eq(crudo('ADMINISTRATIVOS SUR ESTE')[0]['Monto de finiquito'],1234.5,'monto de finiquito');
 const ciclos=r=>[1,2,3,4].map(i=>[r['Baja '+i],r['Motivo de baja '+i],r['Reingreso '+i]]);
 eq(ciclos(adm[0]),[['10/05/2026','RENUNCIA','01/06/2026'],['15/08/2026','ABANDONO','01/09/2026'],['10/10/2026','','20/10/2026'],['20/11/2026','RENUNCIA VOLUNTARIA','']],'cada baja con su motivo y cada reingreso en su propia columna (4 bajas, 3 reingresos)');
 eq([adm[0]['Fecha de ingreso'],adm[0]['Bajas registradas'],adm[0]['Reingresos registrados']],['30/03/2026','4','3'],'fecha de ingreso y conteos');
 eq(adm[0]['Historial de ingresos y bajas'],'Ingreso 30/03/2026 · Baja 10/05/2026 (RENUNCIA) · Reingreso 01/06/2026 · Baja 15/08/2026 (ABANDONO) · Reingreso 01/09/2026 · Baja 10/10/2026 · Reingreso 20/10/2026 · Baja 20/11/2026 (RENUNCIA VOLUNTARIA)','historial completo en una columna');
 for(const s of libro.SheetNames){const c=Object.keys(hoja(s)[0]);ok(c.includes('Reingreso 4')&&!c.includes('Baja 5'),'hoja '+s+': parejas hasta el máximo de ciclos (4), iguales en todas las hojas');}
 eq(ciclos(adm[1]),[['','',''],['','',''],['','',''],['','','']],'sin movimientos: columnas vacías');
 eq([r1['Baja 1'],r1['Reingreso 1'],r1['Bajas registradas']],['','','0'],'trabajador sin bajas');
 eq([adm[1]['Periodicidad de pago'],crudo('ADMINISTRATIVOS SUR ESTE')[1]['Salario del periodo'],adm[1]['Expediente: ACTA DE NACIMIENTO']],['QUINCENAL',5430,'ENTREGADO'],'salario del periodo quincenal y documentos de otra ficha');
 const jire=hoja('OBRA JIRE');
 eq(jire.map(r=>[r['Número'],r['Estatus'],r['Pendiente']]),[['1','PENDIENTE','SIN CUENTA'],['2','ACTIVO',''],['90','ACTIVO','']],'pendientes con su motivo');
 eq(ciclos(jire[2])[0],['','','01/07/2026'],'reingreso sin baja capturada: pareja con la baja vacía');
 eq([ciclos(jire[1])[0],jire[1]['Historial de ingresos y bajas']],[['01/04/2026','TERMINO DE OBRA','04/05/2026'],'Ingreso 30/03/2026 · Baja 01/04/2026 (TERMINO DE OBRA) · Reingreso 04/05/2026'],'sin respuesta del servidor para un trabajador: fechas de su ficha');
 eq([jire[2]['Registro patronal'],crudo('OBRA JIRE')[2]['Prima RT'],jire[1]['Expediente: INE']],['J9999999999',0.54355,''],'registro patronal propio, prima RT y ficha sin expediente');
 ok(!libro.SheetNames.includes('CENTRO VACÍO'),'centros sin personal no generan hoja');
 ok(/1205 trabajadores en 3 hojas/.test(document.getElementById('rf-estado').textContent),'resumen en pantalla: '+document.getElementById('rf-estado').textContent);
 // Error de lectura: mensaje claro y sin descarga.
 const antes=descargas.length;box.sb={from:t=>t==='trabajadores'?{select(){return this;},eq(){return this;},order(){return this;},range(){return this;},then(r){return Promise.resolve({data:null,error:{message:'tiempo de espera agotado'}}).then(r);}}:q(t),rpc};
 await vm.runInContext('exportRespaldo()',box);await vm.runInContext('generarRespaldoFichas()',box);
 ok(descargas.length===antes&&/No se generó el respaldo: No se pudo leer el padrón: tiempo de espera agotado/.test(document.getElementById('rf-estado').textContent),'error de lectura sin archivo parcial');
 box.sb={from:q,rpc};rpcFalla='canceling statement due to statement timeout';
 await vm.runInContext('exportRespaldo()',box);await vm.runInContext('generarRespaldoFichas()',box);
 ok(descargas.length===antes&&/No se generó el respaldo: No se pudieron leer las fechas de ingreso, bajas y reingresos: el servidor tardó demasiado en contestar/.test(document.getElementById('rf-estado').textContent),'error de movimientos sin archivo parcial: '+document.getElementById('rf-estado').textContent);
 // Primera lectura en frío agota el tiempo: un reintento y el respaldo sale completo.
 rpcFalla=null;rpcFallaUnaVez='canceling statement due to statement timeout';const llamadas=consultas.filter(c=>c.rpc).length;
 await vm.runInContext('exportRespaldo()',box);await vm.runInContext('generarRespaldoFichas()',box);
 ok(descargas.length===antes+1&&consultas.filter(c=>c.rpc).length===llamadas+2,'timeout en frío: un solo reintento y descarga completa');
 const re=XLSX.read(XLSX.write(descargas[descargas.length-1].wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});
 eq(XLSX.utils.sheet_to_json(re.Sheets['ADMINISTRATIVOS SUR ESTE'],{defval:'',raw:false})[0]['Baja 4'],'20/11/2026','tras el reintento conserva todas las bajas');
 // Sin pedir las cuentas completas: 4 últimos dígitos y encabezado que lo dice.
 const tapado=XLSX.utils.sheet_to_json(re.Sheets['OBRA NORTE'],{defval:'',raw:false})[0];eq([tapado['CLABE (últimos 4)'],tapado['Cuenta (últimos 4)'],'CLABE' in tapado],['•••• 7890','•••• 6789',false],'cuentas tapadas por omisión');
 // Agotado dos veces: se lee centro por centro y sale completo.
 rpcFalla='canceling statement due to statement timeout';rpcPorCentro=true;const porCentro=consultas.filter(c=>c.rpc).length;
 await vm.runInContext('exportRespaldo()',box);await vm.runInContext('generarRespaldoFichas()',box);
 ok(descargas.length===antes+2&&consultas.filter(c=>c.rpc).length===porCentro+2+obras.length,'historial grande: movimientos centro por centro');
 const ce=XLSX.read(XLSX.write(descargas[descargas.length-1].wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});
 eq(XLSX.utils.sheet_to_json(ce.Sheets['ADMINISTRATIVOS SUR ESTE'],{defval:'',raw:false})[0]['Baja 4'],'20/11/2026','centro por centro conserva todas las bajas');rpcFalla=null;rpcPorCentro=false;
 // Otro error (permisos) no se reintenta.
 rpcFallaUnaVez='permission denied for function';const ll2=consultas.filter(c=>c.rpc).length;
 await vm.runInContext('exportRespaldo()',box);await vm.runInContext('generarRespaldoFichas()',box);
 ok(descargas.length===antes+2&&consultas.filter(c=>c.rpc).length===ll2+1&&/no tiene permiso/.test(document.getElementById('rf-estado').textContent),'error de permisos: sin reintento ni descarga');
 console.log('PASS respaldo de trabajadores (fichas): '+n+' comprobaciones; 1,205 fichas ficticias en 3 hojas, sólo padrón y movimientos (4 bajas / 3 reingresos detallados).');
})().catch(e=>{console.error(e);process.exit(1);});
