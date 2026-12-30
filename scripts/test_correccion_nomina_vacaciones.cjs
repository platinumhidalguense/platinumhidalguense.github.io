// Vacaciones: importar sin duplicar ni omitir, editar y anular con historial, y permiso sin goce que avisa que no descuenta.
// Código real de 23 con libros de Excel reales en memoria (xlsx) y datos ficticios; sin red.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom'),XLSX=require('xlsx-js-style');
let n=0;const J=v=>v===undefined?v:JSON.parse(JSON.stringify(v)),ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;};
const DIR=path.join(__dirname,'../frontend/modulos/'),src=fs.readFileSync(DIR+'23-vacaciones.js','utf8');
const D={vacaciones:[],prima_pagos:[],incidencias_empleados:[]};let falla=null,edita=true;const dialogos=[];let responde=()=>true;
function tabla(t){let op='leer',v=null;const f=[];const q={select:()=>q,order:()=>q,eq:(c,x)=>{f.push(r=>String(r[c]??'')===String(x));return q;},gte:(c,x)=>{f.push(r=>r[c]>=x);return q;},lte:(c,x)=>{f.push(r=>r[c]<=x);return q;},insert:x=>{op='insertar';v=Array.isArray(x)?x:[x];return q;},update:x=>{op='editar';v=x;return q;},maybeSingle:()=>q.then(r=>({...r,data:r.data?.[0]||null})),
 then:(a,b)=>Promise.resolve().then(()=>{
  if(op==='insertar'){const e=falla&&falla(v);if(e)return {error:{message:e}};D[t].push(...v.map(x=>({activo:true,updated_at:'v1',...x})));return {error:null};}
  const van=D[t].filter(r=>f.every(p=>p(r)));if(op==='editar'){van.forEach(r=>Object.assign(r,v,{updated_at:r.updated_at+'+'}));}
  return {data:J(van),error:null};}).then(a,b)};return q;}
const {document}=parseHTML('<html><body><div id="m"></div><div id="m2"></div></body></html>'),avisos=[];
// linkedom no calcula el valor de un select: se completa con la primera opción o la marcada.
const Sel=document.createElement('select').constructor;Object.defineProperty(Sel.prototype,'value',{configurable:true,get(){return this._v??(this.querySelector('option[selected]')||this.querySelector('option'))?.textContent??'';},set(v){this._v=v;}});
document.createElement('div').constructor.prototype.scrollIntoView=()=>{};
const fichas=[{id:'w1',no_trab:1,obra_id:'A',nombres:'ANA FICTICIA',rfc:'AAAA900101AA1',fecha_alta:'2020-05-11',estatus:'ACTIVO',sd:400},{id:'w1b',no_trab:91,obra_id:'B',nombres:'ANA FICTICIA',rfc:'AAAA900101AA1',fecha_alta:'2018-02-01',estatus:'BAJA'},
 {id:'w2',no_trab:2,obra_id:'A',nombres:'BETO FICTICIO',rfc:'BBBB900101BB2',fecha_alta:'2024-09-07',estatus:'ACTIVO',sd:400}];
const box={document,console,XLSX,Date,Math,Number,String,Object,Array,JSON,Map,Set,RegExp,Promise,Error,parseFloat,setTimeout:()=>0,VAC:[],PRIMAS:[],WORKERS:fichas.filter(w=>w.obra_id==='A'),OBRA:{id:'A',nombre:'CENTRO A'},OBRAS:[{id:'A',nombre:'CENTRO A'},{id:'B',nombre:'CENTRO B'}],
 USER:{email:'prueba@ficticio.test'},PLATINUM_JORNADA:require(DIR+'94-jornada-extra-core.js'),sb:{from:tabla},esc:s=>String(s??''),fmtD:s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'',money:v=>Number(v||0).toFixed(2),fullName:w=>w.nombres,
 today:()=>'2026-12-23',iniAntig:w=>w.fecha_reingreso||w.fecha_alta,puedeEditarTrabajador:()=>edita,exigeEdicion:()=>edita,esAdmin:()=>false,esVip:()=>false,markWrite(){},skeletonRows:()=>'',toast:(m,t)=>avisos.push([t,m]),
 confirm:m=>{dialogos.push(m);return responde(m);},prompt:m=>{dialogos.push(m);return responde(m);},modal:h=>{document.getElementById('m').innerHTML=h;},modal2:h=>{document.getElementById('m2').innerHTML=h;},closeModal(){document.getElementById('m').innerHTML='';},closeModal2(){document.getElementById('m2').innerHTML='';},
 loadObraData:async()=>{box.VAC=J(D.vacaciones);box.PRIMAS=J(D.prima_pagos.filter(p=>p.activo!==false));},guardadoSinConfirmar:async q=>{const r=await q.select('id');return r.error?r.error.message:r.data.length?'':'no se guardó: el registro cambió';},
 unaVez:async(b,f)=>f(),leerPorEmpresa:async t=>({data:J(t==='trabajadores'?fichas:D[t].filter(x=>x.activo)),error:null})};
// Los pagos de prima se leen de la persona, en todos sus centros, y de su ficha anterior.
box.PLATINUM_PERSONAL={leer:async(t,k,f)=>{const r=await f(tabla(t));if(r.error)throw Error(r.error.message);return {filas:r.data};}};
let previas=null;box.leerPrestacionesTraslado=async()=>previas;
let uid=0;box._uuid=()=>'u'+(++uid);box.window=box;box.$=id=>document.getElementById(id);vm.createContext(box);
vm.runInContext(fs.readFileSync(DIR+'33-finiquitos.js','utf8').match(/^function diasVacaciones[^\n]*/m)[0],box);
vm.runInContext("{const R=Date,f=Date.UTC(2026,11,23,18);Date=class extends R{constructor(...a){a.length?super(...a):super(f);}static now(){return f;}};}",box); // la fecha de hoy es fija
vm.runInContext(fs.readFileSync(DIR+'121-guardado-confirmado.js','utf8')+"\nfunction textoError(e){return String(e?.message??e??'');}function redondearCentavos(x){return Math.round((Number(x)||0)*100)/100;}function fechaClara(v){return fmtD(v);}",box);
vm.runInContext(src,box);
const cab=['NO','NOMBRE','R.F.C','PERIODO','DIAS CORRESPONDEN','DIAS GOZADOS'];
const hojas=o=>Object.entries(o).map(([nombre,filas])=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(filas),'H');const r=XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer',cellDates:true});return {nombre,filas:XLSX.utils.sheet_to_json(r.Sheets.H,{header:1,raw:true,defval:'',blankrows:true})};});
const comparar=o=>{const r=box.vacComparar(box.vacLeerHojas(hojas(o)),fichas,D.vacaciones,'A');box.VACIMP_=r;return r;};
(async()=>{
 // 1. Lectura: fechas en varios formatos y días que nunca se redondean.
 eq(['11/05/2026','2026-05-11','5 ENERO 2026','5 de enero de 2026','1 SEPTIEMBRE 2026',46153,'2025-2026','31/02/2026',''].map(x=>box.celdaAiso(x)),['2026-05-11','2026-05-11','2026-01-05','2026-01-05','2026-09-01','2026-05-11',null,null,null],'fechas');
 eq(['6','6 DIAS','',' - ',6,'2.5',0.5,-1,'SEIS',400].map(x=>{const r=box.vacDiasCelda(x);return r.motivo?'NO':r.dias;}),[6,6,0,0,6,'NO','NO','NO','NO','NO'],'días completos o motivo, sin redondear');
 // 2. Lo capturado a mano cuenta: sólo se propone la diferencia.
 D.vacaciones=[{id:'v1',trabajador_id:'w2',activo:true,tipo:'VACACIONES',fecha_inicio:'2026-10-05',fecha_fin:'2026-10-10',dias:6,updated_at:'v1'}];
 let r=comparar({UNO:[['CONTROL'],['RFC: XXX010101XX1'],cab,[2,'BETO','BBBB900101BB2','07/09/2026',14,6]]});
 eq([r.personas[0].periodos.map(x=>[x.excel,x.sistema,x.diferencia]),r.personas[0].sel],[[[6,6,0]],false],'los mismos 6 días no se registran otra vez');
 r=comparar({UNO:[cab,[2,'BETO','BBBB900101BB2','07/09/2026',14,10]]});eq(r.personas[0].periodos.map(x=>[x.desde,x.excel,x.sistema,x.diferencia]),[['2026-09-07',10,6,4]],'corregido a 10: faltan 4');
 r=comparar({UNO:[cab,[2,'BETO','BBBB900101BB2','05/09/2026',14,10]]});eq(r.personas[0].periodos[0].desde,'2026-09-07','la víspera del aniversario es ese periodo');
 r=comparar({UNO:[cab,[2,'BETO','BBBB900101BB2','07/09/2026',14,2]]});eq([r.personas[0].periodos[0].diferencia,r.personas[0].sel],[-4,false],'si el sistema tiene de más, se avisa y no se borra');
 // 3. Nada se descarta en silencio: todas las hojas, cada renglón con su motivo.
 r=comparar({UNO:[cab,[2,'BETO','BBBB900101BB2','2025-2026',14,3],['','SIN CLAVE','','07/09/2026',14,3],['','CORTA','AB1','07/09/2026',14,3],['','AJENA','ZZZZ900101ZZ9','07/09/2026',14,3],['','','TOTAL','','',12]],DOS:[cab,[1,'ANA','AAAA900101AA1','11/05/2026',20,2.5],[1,'ANA','AAAA900101AA1','11/05/2025',20,8]],TRES:[['otra cosa']],CUATRO:[cab,[1,'ANA','AAAA900101AA1','11/05/2025',20,8]]});
 eq(r.noLeidos.map(x=>[x.hoja,x.fila]).sort(),[['CUATRO',2],['DOS',2],['TRES',''],['UNO',2],['UNO',3],['UNO',4],['UNO',5]],'los siete renglones u hojas con problema, con hoja y fila');ok(r.noLeidos.every(x=>x.motivo&&x.quien),'todos dicen quién y por qué');
 eq(r.personas.map(p=>[p.w.id,p.candidatos.length,p.periodos.map(x=>x.excel)]),[['w1',2,[8]]],'RFC en dos fichas: prefiere la activa; un periodo repetido no se suma');
 // 4. Vista previa y guardado: un renglón que falla no tira a los demás y repetir la importación no duplica.
 D.vacaciones=[];const libro={UNO:[cab,[1,'ANA','AAAA900101AA1','11/05/2026',20,5],[2,'BETO','BBBB900101BB2','07/09/2026',14,4]]};
 box.openImportVac();const cargar=()=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(libro.UNO),'UNO');return box.parseImportVac({files:[{arrayBuffer:async()=>XLSX.write(wb,{type:'array',bookType:'xlsx'})}]});};
 await cargar();const previa=document.getElementById('vi-prev').textContent;ok(/Excel 5 · sistema 0/.test(previa)&&/CENTRO A · ACTIVO/.test(previa),'se ve Excel, sistema, centro y estatus');ok(/Registrar 9 día\(s\) de 2/.test(document.getElementById('vi-btn').textContent),'el botón dice cuánto se registra');
 falla=l=>l.some(x=>x.trabajador_id==='w2')?'rechazo ficticio':null;await box.applyImportVac();falla=null;
 eq(D.vacaciones.map(v=>[v.trabajador_id,v.dias,v.origen,v.fecha_inicio===v.fecha_fin]),[['w1',5,'IMPORTACION',true]],'se guarda lo que sí pasó, marcado como ajuste');ok(/BETO FICTICIO.*rechazo ficticio/.test(document.getElementById('vi-prev').textContent),'y se nombra al que falló');
 box.openImportVac();await cargar();ok(/Registrar 4 día\(s\) de 1/.test(document.getElementById('vi-btn').textContent),'al repetir sólo propone lo que falta');await box.applyImportVac();
 box.openImportVac();await cargar();eq([document.getElementById('vi-btn').disabled,D.vacaciones.reduce((s,v)=>s+v.dias,0)],[true,9],'una tercera vez no hay nada que registrar');
 // 5. Un ajuste de saldo no es una ausencia.
 await box.loadObraData();ok(box.VAC.every(v=>box.vacEsAjuste(v)),'se reconoce como ajuste');ok(box.vacEsAjuste({notas:'IMPORTADO CONTROL VACACIONES 2025'})&&!box.vacEsAjuste({notas:'VIAJE'}),'también los importados antes');
 // 6. Encimar vacaciones se bloquea señalando el registro que ya existe.
 D.vacaciones=[{id:'v1',trabajador_id:'w2',activo:true,tipo:'VACACIONES',fecha_inicio:'2026-12-28',fecha_fin:'2026-12-30',dias:3,notas:'',updated_at:'v1'}];await box.loadObraData();dialogos.length=0;
 const poner=o=>{for(const k in o)document.getElementById(k).value=o[k];};
 box.openVacForm('w2');poner({'vc-tipo':'VACACIONES','vc-d1':'2026-12-29','vc-d2':'2026-12-31','vc-dias':3,'vc-notas':''});await box.saveVac('w2');
 ok(/Ya tiene vacaciones del 28\/12\/2026 al 30\/12\/2026.*Edita ese registro/.test(avisos.at(-1)[1])&&D.vacaciones.length===1,'no se capturan dos veces');
 // 6b. Un día que ya se descontó como falta no se registra además como vacaciones: perdería los dos (30/12/2026).
 const antesVac=JSON.stringify(D.vacaciones);D.incidencias_empleados=[{id:'i1',empleado_id:'w2',clase:'AUSENCIA',estado:'APLICADO',fecha_aplicacion:'2026-12-23'},{id:'i2',empleado_id:'w2',clase:'AUSENCIA',estado:'ANULADO',fecha_aplicacion:'2026-12-22'},{id:'i3',empleado_id:'w9',clase:'AUSENCIA',estado:'APLICADO',fecha_aplicacion:'2026-12-22'}];
 for(const tipo of ['VACACIONES','PERMISO CON GOCE']){box.openVacForm('w2');poner({'vc-tipo':tipo,'vc-d1':'2026-12-22','vc-d2':'2026-12-23','vc-dias':2,'vc-notas':''});await box.saveVac('w2');
  ok(/Ya tiene falta descontada el 23\/12\/2026\. Anúlala primero/.test(avisos.at(-1)[1])&&JSON.stringify(D.vacaciones)===antesVac,tipo+': no se encima con una falta aplicada');}
 box.openVacForm('w2');poner({'vc-tipo':'VACACIONES','vc-d1':'2026-12-22','vc-d2':'2026-12-22','vc-dias':1,'vc-notas':''});await box.saveVac('w2');eq(D.vacaciones.length,2,'una falta anulada, o de otra persona, no estorba');D.vacaciones=JSON.parse(antesVac);await box.loadObraData();
 // El domingo no cuenta como vacaciones: una falta de ese día no estorba. Recuperar un registro anulado se revisa igual.
 D.incidencias_empleados=[{id:'i4',empleado_id:'w2',clase:'AUSENCIA',estado:'APLICADO',fecha_aplicacion:'2026-12-20'}];box.openVacForm('w2');poner({'vc-tipo':'VACACIONES','vc-d1':'2026-12-19','vc-d2':'2026-12-21','vc-dias':2,'vc-notas':''});await box.saveVac('w2');eq(D.vacaciones.length,2,'domingo');
 const anulado=(id,x)=>({id,trabajador_id:'w2',activo:false,tipo:'VACACIONES',fecha_inicio:'2026-12-09',fecha_fin:'2026-12-10',dias:2,notas:'',updated_at:'v1',motivo_anulacion:'PRUEBA',...x});D.incidencias_empleados=[{id:'i5',empleado_id:'w2',clase:'AUSENCIA',estado:'APLICADO',fecha_aplicacion:'2026-12-10'}];
 D.vacaciones=[...JSON.parse(antesVac),anulado('r1'),anulado('r2',{fecha_inicio:'2026-12-11',fecha_fin:'2026-12-11',dias:1}),anulado('r3',{tipo:'PERMISO SIN GOCE'})];box.esAdmin=()=>true;for(const id of ['r1','r2','r3'])await box.vacRecuperar('vacaciones',id,'w2');box.esAdmin=()=>false;
 eq(D.vacaciones.filter(v=>v.id[0]==='r').map(v=>v.activo),[false,true,true],'sólo se detiene el que perdería el día dos veces');ok(avisos.some(a=>/^Sigue anulado\. Ya tiene falta descontada el 10\/12\/2026/.test(a[1])),'y dice por qué');
 D.vacaciones=JSON.parse(antesVac);D.incidencias_empleados=[];await box.loadObraData();
 // 7. Editar: el propio registro no choca consigo mismo y se respeta lo que cambió otra persona.
 box.openVacForm('w2');box.vacEditar('v1');eq([document.getElementById('vc-d1').value,document.getElementById('vc-btn').textContent],['2026-12-28','Guardar cambios'],'carga el registro en el formulario');
 poner({'vc-d2':'2026-12-29','vc-dias':2});await box.saveVac('w2');eq(D.vacaciones.map(v=>[v.fecha_fin,v.dias,v.actualizado_por]),[['2026-12-29',2,'prueba@ficticio.test']],'edita el mismo registro');
 box.openVacForm('w2');box.vacEditar('v1');D.vacaciones[0].updated_at='otra';poner({'vc-dias':1});await box.saveVac('w2');eq([D.vacaciones[0].dias,avisos.at(-1)[0]],[2,'err'],'no pisa un cambio ajeno');await box.loadObraData();
 // 8. Anular pide motivo y deja la ventana abierta; sin motivo no se anula.
 responde=()=>'';await box.quitarVac('v1','w2');ok(D.vacaciones[0].activo,'sin motivo no se anula');responde=()=>null;await box.quitarVac('v1','w2');ok(D.vacaciones[0].activo,'cancelar no anula');
 responde=()=>'capturado por error';await box.quitarVac('v1','w2');eq([D.vacaciones[0].activo,D.vacaciones[0].motivo_anulacion],[false,'CAPTURADO POR ERROR'],'se conserva con su motivo');ok(document.getElementById('vc-anulados'),'la ventana sigue abierta');responde=()=>true;
 // 9. Todos los registros, agrupados por año; un pago de prima de otro periodo también se corrige.
 D.vacaciones=Array.from({length:14},(_,i)=>({id:'h'+i,trabajador_id:'w1',activo:true,tipo:'PERMISO CON GOCE',fecha_inicio:`${2023+i%4}-03-0${1+i%9}`,fecha_fin:`${2023+i%4}-03-0${1+i%9}`,dias:1,notas:'',updated_at:'v1'}));
 D.prima_pagos=[{id:'p1',trabajador_id:'w1',periodo:2023,monto:300,fecha_pago:'2023-05-20',activo:true,updated_at:'v1',notas:''}];await box.loadObraData();await box.openVacForm('w1');
 const html=document.getElementById('m').innerHTML;eq((html.match(/vacEditar\('h/g)||[]).length,14,'los 14, no sólo los 10 más recientes');ok(html.includes('periodo 2023')&&html.includes("openPrimaPago('w1','p1')"),'la prima de 2023 se puede editar');
 await box.openPrimaPago('w1','p1');poner({'pp-monto':'320.5','pp-periodo':2023});await box.savePrimaPago('w1','p1');eq([D.prima_pagos[0].monto,D.prima_pagos.length],[320.5,1],'corrige el mismo pago');
 // Lo que pagó su ficha anterior también cuenta: el pago capturado allá y el finiquito, éste sólo en el año que pagó.
 previas={prima_pagos:[{id:'pa',trabajador_id:'w1',ficha_origen:'w1b',periodo:2027,monto:500,fecha_pago:'2026-06-15',activo:true}]};
 box.leerPrestacionesTraslado.previo={sueldos:new Map(),finiquitos:new Map([['w1',{filas:[{fecha_baja:'2025-08-01',desglosado:true,importe:900,dias_ganados:0,dias_proporcional:4,prima_ganada:0,prima_proporcional:4}]}]])};
 await box.openVacForm('w1');const conPrevia=document.getElementById('vc-prima').textContent.replace(/\s+/g,' ');
 ok(/Su finiquito anterior ya le pagó \$400\.00 de esta prima/.test(conPrevia)&&/Pagado: \$500\.00 · Falta: \$1300\.00/.test(conPrevia),'finiquito y pago de la ficha anterior: '+conPrevia);
 eq([box.primaVac(box.WORKERS[0],true,[]).finiquito,box.primaVac(box.WORKERS[0],false,[]).finiquito],[0,400],'el finiquito no se descuenta también del año anterior');
 previas=null;delete box.leerPrestacionesTraslado.previo;ok(!/supabase/i.test(src.replace(/\/\*[\s\S]*?\*\//g,'')),'sin instrucciones técnicas para la oficina');
 // 10. Permiso sin goce: se registra y dice que falta aplicarlo; consulta no ve botones.
 D.vacaciones=[];await box.loadObraData();box.openVacForm('w1');poner({'vc-tipo':'PERMISO SIN GOCE','vc-d1':'2026-12-22','vc-d2':'2026-12-22','vc-dias':1});box.vcDias();ok(/no descuenta en la nómina/.test(document.getElementById('vc-nomina').textContent),'lo dice antes de guardar');
 await box.saveVac('w1');const h2=document.getElementById('m').innerHTML;ok(/todavía no descuenta en la nómina/.test(h2)&&/faltasSemana\(\{desde:'2026-12-22',lunes:true,persona:'w1'\}\)/.test(h2),'y después lleva a la semana correcta');
 edita=false;box.openVacForm('w1');ok(!/vacEditar|quitarVac|saveVac/.test(document.getElementById('m').innerHTML)&&/PERMISO SIN GOCE/.test(document.getElementById('m').textContent),'consulta ve el historial sin botones de cambio');
 console.log('PASS vacaciones: '+n+' comprobaciones; importación por diferencia, renglones no leídos, edición con versión, anulación con motivo y aviso de nómina.');
})().catch(e=>{console.error(e);process.exitCode=1;});
