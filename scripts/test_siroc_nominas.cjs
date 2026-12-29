// Centro con dos SIROC (construcción / urbanización) dentro de la misma nómina: proyección por SIROC, global o las 3
// juntas; previsión social sólo en dispersión (no al contratista ni en «Por contratista»); departamento NOI por SIROC;
// SIROC obligatorio en el alta. Código real de 00, 05, 10, 07 y 45; datos ficticios; sin red ni escrituras.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
let n=0;const J=v=>v===undefined?v:JSON.parse(JSON.stringify(v)),ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;};
const pick=(p,names)=>{const s=fs.readFileSync(p,'utf8');let out='';for(const nd of acorn.parse(s,{ecmaVersion:'latest'}).body){
 const k=nd.type==='FunctionDeclaration'?nd.id.name:nd.type==='VariableDeclaration'?nd.declarations[0].id.name:null;if(names.includes(k))out+=s.slice(nd.start,nd.end).replace(/^const /,'var ')+'\n';}return out;};
const fuente=fs.readFileSync('frontend/modulos/10-proyeccion-nomina.js','utf8'),excel=fs.readFileSync('frontend/modulos/07-exportacion-corporativa.js','utf8');
const {document}=parseHTML('<html><body><div id="host"></div></body></html>');
const SIROCS=[{clave:'CONSTRUCCION',nombre:'OBRA FICTICIA CONSTRUCCION',registro:'C0000001',departamento_noi:2},{clave:'URBANIZACION',nombre:'OBRA FICTICIA URBANIZACION',registro:'C0000002',departamento_noi:1}];
const OBRA={id:'o',nombre:'OBRA FICTICIA',sirocs:SIROCS},OTRA={id:'x',nombre:'OTRO CENTRO',sirocs:[]};
const caja={window:{},document,XLSX,console,Date,Map,Set,Number,Math,JSON,OBRAS:[OBRA,OTRA],OBRA,CFGEMP:{proyeccion_prevision:{solo_dispersion:['o']}},
 redondearCentavos:n=>Math.round((n+Number.EPSILON)*100)/100,fullName:w=>w.nombres,money:n=>Number(n).toFixed(2),esc:x=>String(x??''),proyColumnaConcepto:()=>null,pyPreview:()=>{}};
caja.window=caja;caja.$=id=>document.getElementById(id);vm.createContext(caja);
vm.runInContext(pick('frontend/modulos/00-configuracion-utilidades.js',['sirocsObra','sirocDe','sirocEtiqueta','previsionSoloDispersion']),caja);
vm.runInContext(excel.slice(0,excel.indexOf('function dlPlain')),caja);
vm.runInContext(fuente.slice(fuente.indexOf('function proySelector('),fuente.indexOf('function buildProyWS(')),caja);
vm.runInContext(pick('frontend/modulos/45-exportacion-altas-noi.js',['noiDepartamento']),caja);
const round=caja.redondearCentavos;
function fila(no,siroc,sueldo,prevision,op={}){
 const w={id:'w'+no,obra_id:op.obra||'o',no_trab:no,nombres:'PERSONA '+no,contratista:op.ct||'CONTRATISTA FICTICIO',cuenta:'1234567890',banco:'BBVA',periodo_pago:'SEMANAL',siroc};
 return {w,fin:!!op.fin,sinCuenta:false,pago:op.fin?'CHEQUE':'TRANSFERENCIA',sueldo,prevision,incidencias:0,creditos:0,otras:0,costo:sueldo,neto:round(sueldo+prevision),items:[]};
}
// 2 de construcción, 3 de urbanización (una con previsión, contratista interno) y un finiquito sin SIROC asignado.
const filas=[fila(1,'CONSTRUCCION',2500.27,0),fila(10,'CONSTRUCCION',5480.36,0),fila(2,'URBANIZACION',2500.27,0),fila(7,'URBANIZACION',1534.94,0),
 fila(53,'URBANIZACION',2400.26,785.28,{ct:'ADMINISTRACION INTERNA'}),fila(19,null,900,0,{fin:true})];
const modelo={filas,items:[],sem:'S24',costo:round(filas.reduce((s,x)=>s+x.costo,0)),neto:round(filas.reduce((s,x)=>s+x.neto,0))},original=JSON.stringify(modelo);
// 1) Subconjuntos de la misma fotografía: global = construcción + urbanización + sin SIROC.
const c=caja.proySubmodelo(modelo,'CONSTRUCCION'),u=caja.proySubmodelo(modelo,'URBANIZACION'),g=caja.proySubmodelo(modelo,'GLOBAL');
eq([c.filas.length,u.filas.length,g.filas.length],[2,3,6],'trabajadores por nómina');
eq([c.neto,u.neto],[7980.63,7220.75],'neto por SIROC');
eq(round(c.neto+u.neto+900),g.neto,'global = suma de SIROC + sin SIROC');
ok(g===modelo,'la global es la fotografía completa');
// 2) Dispersión por SIROC: la previsión se conserva (columnas de tres importes).
const hoja=wb=>XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});
const meta={titulo:'PROYECCIÓN FICTICIA',sub:'Empresa / centro',pie:'Periodo',colB:'CONTRATISTA',codigo:'PLATINUM'};
const disp=hoja(caja.proyLibro(u,'DISPERSION',meta));
ok(disp[2].includes('PREVISIÓN SOCIAL'),'dispersión de urbanización: muestra previsión');
const p53=disp.find(r=>r[0]===53);eq(p53.slice(6,9),[2400.26,785.28,3185.54],'previsión de #53 en dispersión');
// 3) Presentación al contratista: sin previsión en centros configurados; el costo no cambia.
const con=hoja(caja.proyLibro(u,'CONTRATISTA',meta));
ok(!con[2].includes('PREVISIÓN SOCIAL')&&!con.flat().includes(785.28),'contratista: sin previsión');
eq(con.find(r=>r[0]===53)[6],2400.26,'contratista: #53 con su costo sin previsión');
// 4) «Por contratista» (03/12, a petición del usuario): la dispersión conserva la previsión aunque se pida otra marca.
const pc=hoja(caja.proyLibro(u,'DISPERSION',{...meta,sinPrevision:true}));
ok(pc[2].includes('PREVISIÓN SOCIAL')&&pc.flat().includes(785.28),'por contratista: conserva la previsión');
// 5) Centro no configurado: conserva el comportamiento anterior (previsión en ambas presentaciones).
const otro={...u,filas:u.filas.map(x=>({...x,w:{...x.w,obra_id:'x'}}))};
ok(hoja(caja.proyLibro(otro,'CONTRATISTA',meta))[2].includes('PREVISIÓN SOCIAL'),'otro centro: sin cambios');
eq(JSON.stringify(modelo),original,'no muta la fotografía');
const sp=caja.proySinPrevision(u);eq([sp.neto,sp.filas.find(x=>x.w.no_trab===53).prevision_omitida],[round(u.neto-785.28),785.28],'omisión trazable');
// 6) Casillas: SIROC + global; «las 3 juntas»; selección.
document.getElementById('host').innerHTML=caja.proySirocSelector();
const cajas=[...document.querySelectorAll('#py-sirocs input[type=checkbox]')];
cajas.forEach(x=>{x.checked=x.hasAttribute('checked');});// como el navegador: el atributo fija el estado inicial
eq(cajas.map(x=>[x.value,!!x.checked]),[['CONSTRUCCION',false],['URBANIZACION',false],['GLOBAL',true]],'casillas: global marcada por defecto');
ok(document.getElementById('host').textContent.includes('Las 3 juntas'),'botón «Las 3 juntas»');
eq(caja.pySirocsSeleccion(),['GLOBAL'],'selección inicial');
caja.pySirocTodas();eq(caja.pySirocsSeleccion(),['CONSTRUCCION','URBANIZACION','GLOBAL'],'las 3 juntas');
let r=caja.proySirocResumen(modelo);ok(r.listo&&/#19/.test(r.html)&&/sólo aparecen en la global/.test(r.html),'resumen: listo y aviso de quien no tiene SIROC');
cajas.forEach(x=>{x.checked=false;});r=caja.proySirocResumen(modelo);ok(!r.listo&&/Selecciona al menos una nómina/.test(r.html),'sin selección: no se exporta');
caja.OBRA=OTRA;eq([caja.proySirocSelector(),caja.proySirocResumen(modelo).listo],['',true],'centro sin SIROC: sin casillas ni bloqueo');caja.OBRA=OBRA;
// 7) Departamento NOI de las altas por SIROC.
eq([caja.noiDepartamento({obra_id:'o',siroc:'URBANIZACION'}),caja.noiDepartamento({obra_id:'o',siroc:'CONSTRUCCION'}),caja.noiDepartamento({obra_id:'x'})],[1,2,1],'departamento NOI');
eq(caja.sirocEtiqueta({obra_id:'o',siroc:'CONSTRUCCION'}),'OBRA FICTICIA CONSTRUCCION · SIROC C0000001','etiqueta del SIROC');
// 8) Alta: SIROC obligatorio en centros con catálogo (código real de 05).
const s05=fs.readFileSync('frontend/modulos/05-alta-edicion.js','utf8'),rx=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8').match(/const RX = \{[^\n]*\};/)[0];
vm.runInContext(rx+'\nfunction valMark(){} function bankFromClabe(){return "BBVA";} var WORKERS=[],today=()=>"2026-12-01",fmtD=v=>v;\n'+pick('frontend/modulos/05-alta-edicion.js',['nssDigitoOk','nssDeOtraPersona','fechasIncongruentes','sueldoIncongruente','validateWorker','sirocCampoFormulario']),caja);
const base={nombres:'X',primer_apellido:'Y',curp:'',rfc:'',nss:'',clabe:'',cp:'',telefono:'',correo:'',cuenta:'',observaciones:'',fecha_alta:'2026-12-01'};
ok(caja.validateWorker({...base,obra_id:'o'}).errs.some(e=>/Selecciona el SIROC/.test(e)),'alta sin SIROC en centro con catálogo: bloquea');
ok(!caja.validateWorker({...base,obra_id:'o',siroc:'URBANIZACION'}).errs.length,'con SIROC: sin errores');
ok(!caja.validateWorker({...base,obra_id:'x'}).errs.length,'centro sin catálogo: no se exige');
ok(/<select id="f-siroc">/.test(caja.sirocCampoFormulario('o','CONSTRUCCION'))&&/value="CONSTRUCCION" selected/.test(caja.sirocCampoFormulario('o','CONSTRUCCION'))&&caja.sirocCampoFormulario('x','')==='','selector del formulario');
console.log('PASS SIROC por centro: '+n+' comprobaciones; nóminas por SIROC/global/las 3 juntas, previsión sólo en dispersión, departamento NOI y alta.');
