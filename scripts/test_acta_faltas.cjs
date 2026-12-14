// Acta administrativa de hechos por falta injustificada de un día (105-acta-faltas.js) dentro de Actas: un trabajador y
// una fecha específica (no el historial), consulta al calendario sólo para avisar, membrete de la razón social del centro
// del trabajador, contenido legal, firmas del trabajador y 2 testigos y reimpresión desde la lista (generarActaDoc).
// Código real de los módulos, DOM sintético (linkedom) y datos ficticios. Sin red ni escrituras reales.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const fuente=fs.readFileSync('frontend/modulos/105-acta-faltas.js','utf8'),actas=fs.readFileSync('frontend/modulos/24-actas-nom035.js','utf8');
const util=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8');
let comprobaciones=0;const ok=(c,m)=>{assert(c,m);comprobaciones++;};const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),m);comprobaciones++;};
const linea=re=>{const m=util.match(re);assert(m,'no se encontró '+re);return m[0];};
const ayudas=[/^const \$=.*$/m,/^const esc=.*$/m,/^const fullName=.*$/m,/^const fmtD=.*$/m,/^const today=.*$/m,/^const MES=.*$/m].map(linea).join('\n');

const OBRAS=[{id:'OBRA-P',nombre:'CENTRO PRUEBA UNO'},{id:'OBRA-J',nombre:'CENTRO PRUEBA DOS'}];
const persona=(id,ap,nom,datos={})=>({id,obra_id:'OBRA-P',primer_apellido:ap,segundo_apellido:'FICTICIO',nombres:nom,estatus:'ACTIVO',eliminado:false,
 no_trab:7,puesto:'AYUDANTE',nss:'00000000000',curp:'XXXX000000XXXXXX00',rfc:'XXXX000000XX0',fecha_alta:'2026-08-03',fecha_reingreso:null,periodo_pago:'SEMANAL',turno:'DIURNO',...datos});
const WORKERS=[persona('w1','PRUEBA','ANA'),persona('w2','OTRA','BETO',{obra_id:'OBRA-J',periodo_pago:'QUINCENAL',fecha_reingreso:'2026-10-05'}),persona('t-fijo','FIJO','TESTIGO'),persona('t-b','OPCION','BETA'),
 persona('x-z','ZETA','ELENA'),persona('x-sp','ESPACIO','LUZ  MARIA'),persona('x-baja','BAJA','CARLOS',{estatus:'BAJA'}),persona('x-elim','BORRADO','DAVID',{eliminado:true})];
const CFG={fijo:{id:'t-fijo',nombre:'FIJO FICTICIO TESTIGO'},opciones:[{id:'t-b',nombre:'OPCION FICTICIO BETA'},{id:'t-c',nombre:'OPCION GAMA'}]};
// Faltas del calendario (ficticias): w1 el 10 y el 14 de diciembre; la del 10 no debe aparecer en el acta del 14.
const CALENDARIO=[{empleado_id:'w1',fecha_aplicacion:'2026-12-10',clase:'AUSENCIA',id_incidencia:2,estado:'APLICADO'},
 {empleado_id:'w1',fecha_aplicacion:'2026-12-14',clase:'AUSENCIA',id_incidencia:2,estado:'APLICADO'},
 {empleado_id:'w1',fecha_aplicacion:'2026-12-11',clase:'AUSENCIA',id_incidencia:2,estado:'ANULADO'},
 {empleado_id:'w2',fecha_aplicacion:'2026-12-09',clase:'AUSENCIA',id_incidencia:9,estado:'APLICADO'}];

function contexto({cfg=CFG,falla=false,fichas=null}={}){
 const {document,window:vista}=parseHTML('<!doctype html><html><body><div id="modals"></div></body></html>');
 // linkedom no refleja el atributo checked en la propiedad (el navegador sí).
 Object.defineProperty(vista.HTMLInputElement.prototype,'checked',{configurable:true,get(){return this._marcado??this.hasAttribute('checked');},set(v){this._marcado=!!v;}});
 const ctx={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt,isFinite,isNaN,document};
 ctx.globalThis=ctx;ctx.window=ctx;ctx.OBRA=OBRAS[0];ctx.OBRAS=OBRAS;ctx.USER={email:'usuario@prueba.invalid'};ctx.WORKERS=WORKERS;ctx.ACTAS=[];
 ctx.CFGEMP={actas_testigos:cfg,empresa_PLATINUM:{razon:'EMPRESA UNO DE PRUEBA SA DE CV',rfc:'AAA000000AA0',domicilio:'CALLE FICTICIA 1, CIUDAD DE PRUEBA'},
  empresa_JIRE:{razon:'EMPRESA DOS DE PRUEBA SA DE CV',rfc:'BBB000000BB0',domicilio:'AVENIDA FICTICIA 2, CIUDAD DE PRUEBA'}};
 if(!cfg)delete ctx.CFGEMP.actas_testigos;
 ctx.avisos=[];ctx.insertados=[];ctx.consultas=[];ctx.ventanas=[];ctx.lecturas=0;
 ctx.toast=(m,c)=>ctx.avisos.push([m,c]);ctx.markWrite=()=>{};ctx.loadObraData=async()=>{ctx.lecturas++;};ctx.setTimeout=f=>f();
 ctx.modal=html=>{document.getElementById('modals').innerHTML=`<div class="overlay"><div class="modal md">${html}</div></div>`;};
 ctx.closeModal=()=>{document.getElementById('modals').innerHTML='';};
 ctx.cartaCfg=()=>({lugar:'CIUDAD DE PRUEBA'});
 ctx.empresaDeTrabajador=w=>(w&&w.obra_id)==='OBRA-J'?'JIRE':'PLATINUM';
 ctx.logoEmpresa=c=>'data:image/png;base64,LOGO'+c;ctx.razonSocialEmpresa=c=>'RAZON '+c;
 ctx.rpDe=w=>w&&w.obra_id==='OBRA-J'?'Z0000000002':'Y0000000001';ctx.puestoNombre=w=>'PUESTO '+w.puesto;
 ctx.sb={from(tabla){
  if(tabla==='incidencias_empleados'){const f=[];const q={select(c){f.push(['select',c]);return q;},eq(k,v){f.push(['eq',k,v]);return q;},in(k,v){f.push(['in',k,v]);return q;},
   limit(n){f.push(['limit',n]);ctx.consultas.push(f);if(falla)return Promise.resolve({data:null,error:{message:'sin permiso'}});
    const filas=CALENDARIO.filter(r=>f.filter(x=>x[0]==='eq').every(([,k,v])=>r[k]===v)&&f.filter(x=>x[0]==='in').every(([,k,v])=>v.includes(r[k])));
    return Promise.resolve({data:filas.slice(0,n).map(()=>({id:'x'})),error:null});}};return q;}
  if(tabla==='trabajadores')return {select(){return {in(k,ids){ctx.fichasPedidas=ids;return Promise.resolve(fichas?{data:fichas.filter(f=>ids.includes(f.id)),error:null}:{data:null,error:{message:'sin permiso'}});}};}};
  if(tabla==='actas')return {insert(rec){return {select(){const fila={id:'acta-'+(ctx.insertados.length+1),activo:true,...rec};ctx.insertados.push(rec);ctx.ACTAS.push(fila);return Promise.resolve({data:[fila],error:null});}};}};
  throw Error('tabla inesperada '+tabla);}};
 ctx.open=()=>{const w={html:'',document:{write(h){w.html+=h;},close(){}}};ctx.ventanas.push(w);return w;};
 vm.createContext(ctx);vm.runInContext(ayudas,ctx);vm.runInContext(actas,ctx);vm.runInContext(fuente,ctx);
 ctx.$=id=>document.getElementById(id);ctx.cambiar=(id,v)=>{const el=document.getElementById(id);el.value=v;el.dispatchEvent(new vista.Event('change'));};
 return ctx;
}
const espera=()=>new Promise(r=>setImmediate(r));
const elegir=(ctx,nombre)=>{ctx.$('ac-t2').value=nombre;};
const opciones=ctx=>[...ctx.$('dl-testigos-af').querySelectorAll('option')].map(o=>o.getAttribute('value'));
const llenar=(ctx,{trab='PRUEBA FICTICIO ANA',falta='2026-12-14',fecha='2026-12-14',hora='09:30'}={})=>{
 ctx.$('af-trab').value=trab;ctx.$('af-falta').value=falta;ctx.$('af-fecha').value=fecha;ctx.$('af-hora').value=hora;
};
const firmas=html=>[...html.matchAll(/<div><b>([^<]+)<\/b>/g)].map(m=>m[1]);

(async()=>{
 const A=contexto();
 /* ---------- Formulario: un trabajador y un día ---------- */
 await A.PLATINUM_ACTA_FALTAS.abrir('w1');
 eq(A.$('af-trab').value,'PRUEBA FICTICIO ANA','el trabajador llega elegido desde la llamada');
 eq(A.$('af-falta').getAttribute('type'),'date','un solo día de falta');
 ok(!A.$('modals').querySelector('[id^="af-desde"],[id^="af-hasta"]'),'sin periodo ni recuento de faltas históricas');
 eq(A.$('af-horario').value,'DIURNO','horario sugerido con el turno de la ficha');
 ok(['ac-t1','ac-t2'].every(id=>A.$(id).tagName==='INPUT'&&A.$(id).getAttribute('list')==='dl-testigos-af'&&!A.$(id).hasAttribute('readonly')),'los dos testigos se eligen de la lista o se escriben a mano');
 eq([A.$('ac-t1').value,A.$('ac-t2').value],['FIJO FICTICIO TESTIGO',''],'el testigo fijo llega propuesto (se puede cambiar) y el segundo se elige');
 eq(opciones(A),['FIJO FICTICIO TESTIGO','OPCION FICTICIO BETA','OPCION GAMA','ESPACIO FICTICIO LUZ MARIA','PRUEBA FICTICIO ANA','ZETA FICTICIO ELENA'],'lista: testigos configurados y después cualquier activo del centro, sin bajas, eliminados ni otros centros');

 /* ---------- Calendario: sólo avisa ---------- */
 A.cambiar('af-falta','2026-12-14');await espera();
 ok(/registrado en el calendario como falta injustificada/.test(A.$('af-cal').textContent),'avisa que el día ya es falta en el calendario');
 const q=A.consultas.at(-1);
 eq(q.filter(x=>x[0]!=='select'&&x[0]!=='limit'),[['eq','empleado_id','w1'],['eq','fecha_aplicacion','2026-12-14'],['eq','clase','AUSENCIA'],['in','id_incidencia',[2,9]],['eq','estado','APLICADO']],'consulta sólo ese trabajador y ese día, faltas injustificadas aplicadas');
 A.cambiar('af-falta','2026-12-11');await espera();
 ok(/no tiene falta injustificada registrada/.test(A.$('af-cal').textContent),'una falta anulada no cuenta y se advierte');

 /* ---------- Guardar ---------- */
 llenar(A);elegir(A,'OPCION GAMA');A.$('af-notas').value='No dio aviso.';
 await A.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 eq(A.insertados.length,1,'se guarda una acta');
 const r=A.insertados[0];
 eq([r.trabajador_id,r.obra_id,r.tipo,r.fecha,r.motivo,r.sancion,r.testigo1,r.testigo2],
  ['w1','OBRA-P','ACTA ADMINISTRATIVA','2026-12-14','FALTA DE ASISTENCIA INJUSTIFICADA DEL 14/12/2026','','FIJO FICTICIO TESTIGO','OPCION GAMA'],'registro en actas con el tipo existente y el día en el motivo');
 eq(r.detalle,{formato:'FALTAS_INJUSTIFICADAS',version:1,falta:{fecha:'2026-12-14',en_calendario:true},hora:'09:30',horario:'DIURNO',audiencia:true,manifestacion:'',notas:'No dio aviso.'},'detalle del formato para reimprimir');
 ok(/lunes 14 de diciembre de 2026/.test(r.descripcion)&&!/10\/12|10 de diciembre/.test(r.descripcion),'la descripción sólo habla de ese día');
 eq([A.lecturas,A.ventanas.length,A.$('modals').innerHTML],[1,1,''],'recarga el centro, cierra el formulario y abre el documento');

 /* ---------- Documento ---------- */
 const h=A.ventanas[0].html;
 ok(/<div class="membrete"><img src="data:image\/png;base64,LOGOPLATINUM" alt="PLATINUM"><div class="empresa"><b>EMPRESA UNO DE PRUEBA SA DE CV<\/b><br>RFC AAA000000AA0<br>CALLE FICTICIA 1, CIUDAD DE PRUEBA<br>Registro patronal IMSS Y0000000001<\/div><\/div>/.test(h),'membrete: logo, razón social, RFC, domicilio y registro patronal de la empresa del centro');
 ok(/<h1>ACTA ADMINISTRATIVA DE HECHOS<\/h1>/.test(h)&&/Falta de asistencia injustificada del lunes 14 de diciembre de 2026/.test(h),'título y día de la falta');
 ok(/En CIUDAD DE PRUEBA, siendo las 09:30 horas del día 14 de diciembre de 2026, en el centro de trabajo <b>CENTRO PRUEBA UNO<\/b>/.test(h),'lugar, hora, fecha y centro');
 for(const [k,v] of [['Nombre','PRUEBA FICTICIO ANA'],['Número de trabajador','7'],['Puesto','PUESTO AYUDANTE'],['NSS','00000000000'],['CURP','XXXX000000XXXXXX00'],['RFC','XXXX000000XX0'],['Fecha de ingreso','03/08/2026'],['Periodo de pago','SEMANAL'],['Horario o turno','DIURNO']])
  ok(h.includes(`<tr><td class="k">${k}</td><td>${v}</td></tr>`),'dato del trabajador: '+k);
 ok(/<b>PRIMERO\.<\/b> El lunes 14 de diciembre de 2026, el trabajador <b>PRUEBA FICTICIO ANA<\/b> no se presentó a laborar en su jornada \(horario DIURNO\)/.test(h),'hecho principal');
 ok(/<b>SEGUNDO\.<\/b> A la fecha de la presente acta, el trabajador no ha acreditado causa justificada/.test(h),'sin causa justificada acreditada');
 ok(/<b>TERCERO\.<\/b> La inasistencia está asentada en el control de asistencia/.test(h)&&/<b>CUARTO\.<\/b> No dio aviso\./.test(h),'registro en el calendario y hechos adicionales');
 ok(!/10 de diciembre|11 de diciembre|10\/12\/2026/.test(h),'no se mezclan otras faltas del historial');
 ok(/AUDIENCIA DEL TRABAJADOR/.test(h)&&(h.match(/class="renglon"/g)||[]).length===3,'audiencia con renglones para escribir a mano');
 for(const t of ['artículo 134','artículo 135, fracción II','artículo 42, fracción II','artículo 47, fracción X','artículo 72','artículo 423, fracción X','artículo 517, fracción I','784, fracción III, y 804, fracción III','Ley del Seguro Social, artículo 31'])ok(h.includes(t),'fundamento: '+t);
 ok(/Esta acta no es aviso de rescisión/.test(h)&&/se integra al expediente laboral/.test(h),'efectos: constancia, no rescisión');
 ok(/Si el trabajador se niega a firmar o a recibir copia, los testigos hacen constar esa circunstancia/.test(h),'negativa a firmar');
 eq(firmas(h),['EL TRABAJADOR','TESTIGO','TESTIGO'],'firmas del trabajador y 2 testigos');
 ok(!/POR LA EMPRESA|Documento generado|Base de Trabajadores|folio/i.test(h),'sin firma de la empresa ni leyenda al pie');
 ok(/<b>TESTIGO<\/b><br><br><br>FIJO FICTICIO TESTIGO<\/div>\s*<div><b>TESTIGO<\/b><br><br><br>OPCION GAMA<\/div>/.test(h),'nombres de los testigos');

 /* ---------- Reimpresión desde la lista ---------- */
 A.generarActaDoc('acta-1');
 eq(A.ventanas.length,2,'la lista reimprime');ok(A.ventanas[1].html===h,'idéntica');
 A.ACTAS.push({id:'general',trabajador_id:'w1',tipo:'AMONESTACION ESCRITA',fecha:'2026-11-02',motivo:'RETARDOS',descripcion:'',sancion:'',testigo1:'',testigo2:'',detalle:{}});
 A.generarActaDoc('general');
 ok(!/class="membrete"|ACTA ADMINISTRATIVA DE HECHOS/.test(A.ventanas[2].html)&&/<h1>AMONESTACION ESCRITA<\/h1>/.test(A.ventanas[2].html),'las demás actas conservan su formato');
 eq([A.PLATINUM_ACTA_FALTAS.es({detalle:{}}),A.PLATINUM_ACTA_FALTAS.es(null),A.PLATINUM_ACTA_FALTAS.documento({detalle:{}})],[false,false,false],'sólo el formato de faltas se desvía');

 /* ---------- Validaciones ---------- */
 await A.PLATINUM_ACTA_FALTAS.abrir('w1');llenar(A);elegir(A,'OPCION GAMA');await A.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 ok(A.insertados.length===1&&A.avisos.some(([m,t])=>/Ya hay un acta por la falta de ese día/.test(m)&&t==='err'),'no se repite la misma falta');
 A.cambiar('af-falta','2026-12-14');await espera();
 ok(/Ya hay un acta por la falta de ese día/.test(A.$('af-avisos').textContent),'aviso de duplicado en el formulario');
 llenar(A,{falta:'2026-12-15',fecha:'2026-12-14'});await A.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 ok(A.insertados.length===1&&A.avisos.some(([m])=>/no puede ser posterior a la del acta/.test(m)),'no se documenta una falta futura');
 llenar(A,{trab:'NADIE'});await A.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 ok(A.insertados.length===1&&A.avisos.some(([m])=>/trabajador válido/.test(m)),'trabajador de la lista');
 llenar(A,{trab:'OPCION FICTICIO BETA',falta:'2026-12-12'});elegir(A,'OPCION FICTICIO BETA');await A.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 ok(A.insertados.length===1&&A.avisos.some(([m])=>/no puede ser testigo de su propia acta/.test(m)),'el trabajador no es su propio testigo');
 llenar(A,{falta:'2026-12-12'});A.$('ac-t2').value='';await A.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 ok(A.insertados.length===1&&A.avisos.at(-1)[0].includes('los dos testigos'),'se exigen los dos testigos');
 A.$('ac-t2').value=' fijo  ficticio testigo ';await A.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 ok(A.insertados.length===1&&A.avisos.at(-1)[0].includes('personas distintas'),'no se repite el mismo testigo (sin importar mayúsculas ni espacios)');
 A.$('ac-t2').value='prueba   ficticio ana';await A.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 ok(A.insertados.length===1&&A.avisos.at(-1)[0].includes('no puede ser testigo de su propia acta'),'el trabajador tampoco puede ser testigo escrito a mano');
 llenar(A,{trab:'ESPACIO FICTICIO LUZ  MARIA',falta:'2026-12-12'});A.$('ac-t2').value='espacio ficticio luz maria';await A.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 ok(A.insertados.length===1&&A.avisos.at(-1)[0].includes('no puede ser testigo de su propia acta'),'se compara el nombre del trabajador normalizado (espacios dobles en la ficha)');
 llenar(A,{falta:'2026-12-12'});A.$('ac-t1').value='ZETA FICTICIO ELENA';A.$('ac-t2').value='  maria   de prueba ';await A.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 eq([A.insertados.length,A.insertados.at(-1).testigo1,A.insertados.at(-1).testigo2],[2,'ZETA FICTICIO ELENA','MARIA DE PRUEBA'],'cualquier activo del centro en lugar del fijo y un testigo escrito a mano');
 await A.PLATINUM_ACTA_FALTAS.abrir('w1');
 A.$('af-trab').value='PRUEBA FICTICIO ANA';A.cambiar('af-falta','2026-11-02');A.cambiar('af-fecha','2026-12-14');await espera();
 ok(/Pasó más de un mes desde la falta/.test(A.$('af-avisos').textContent),'aviso del plazo del artículo 517');

 /* ---------- Otra razón social, sin audiencia, testigos a mano, calendario sin respuesta ---------- */
 const J=contexto({cfg:null,falla:true});
 await J.PLATINUM_ACTA_FALTAS.abrir(null);
 eq(J.$('af-trab').value,'','sin trabajador preseleccionado');
 ok(/No se pudo consultar el calendario/.test(J.$('af-cal').textContent)===false,'sin trabajador no se consulta');
 J.$('af-trab').value='OTRA FICTICIO BETO';J.cambiar('af-falta','2026-12-09');await espera();
 ok(/No se pudo consultar el calendario: sin permiso/.test(J.$('af-cal').textContent),'si el calendario no responde se dice y se puede seguir');
 llenar(J,{trab:'OTRA FICTICIO BETO',falta:'2026-12-09',fecha:'2026-12-10',hora:''});
 J.$('ac-t1').value='testigo uno';J.$('ac-t2').value='testigo dos';J.$('af-horario').value='';
 J.$('af-audiencia').checked=false;J.$('af-manif').value='No debería salir';
 await J.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 eq(J.insertados.length,1,'se guarda aunque el calendario no responda');
 eq([J.insertados[0].obra_id,J.insertados[0].detalle.falta,J.insertados[0].detalle.audiencia,J.insertados[0].detalle.manifestacion,J.insertados[0].testigo1,J.insertados[0].testigo2],
  ['OBRA-J',{fecha:'2026-12-09',en_calendario:false},false,'','TESTIGO UNO','TESTIGO DOS'],'centro, día, sin audiencia y testigos escritos');
 const hj=J.ventanas[0].html;
 ok(/alt="JIRE"><div class="empresa"><b>EMPRESA DOS DE PRUEBA SA DE CV<\/b><br>RFC BBB000000BB0<br>AVENIDA FICTICIA 2, CIUDAD DE PRUEBA<br>Registro patronal IMSS Z0000000002/.test(hj)&&/LOGOJIRE/.test(hj),'membrete de la otra razón social según el centro del trabajador');
 ok(/en el centro de trabajo <b>CENTRO PRUEBA DOS<\/b>/.test(hj),'centro del acta');
 ok(/siendo las <span class="vacio">____________<\/span> horas/.test(hj),'hora en blanco para llenar');
 ok(h.includes('Fecha de ingreso')&&hj.includes('<td>03/08/2026 (reingreso 05/10/2026)</td>'),'fecha de ingreso con reingreso');
 ok(!/AUDIENCIA DEL TRABAJADOR|No debería salir/.test(hj)&&/Se hizo saber al trabajador el contenido de la presente/.test(hj),'sin audiencia cuando se desmarca');
 ok(!/La inasistencia está asentada/.test(hj)&&!/\(horario /.test(hj),'no afirma registro en calendario ni horario que no se capturó');
 ok(/<b>TESTIGO<\/b><br><br><br>TESTIGO UNO<\/div>/.test(hj),'testigos escritos');

 /* ---------- Testigos configurados: ficha vigente ---------- */
 const R=contexto({fichas:[{id:'t-fijo',nombres:'TESTIGO',primer_apellido:'FIJO',segundo_apellido:'RENOMBRADO',estatus:'ACTIVO',eliminado:false},
  {id:'t-c',nombres:'GAMA',primer_apellido:'OPCION',segundo_apellido:null,estatus:'BAJA',eliminado:false}]});
 await R.PLATINUM_ACTA_FALTAS.abrir('w1');
 eq(R.fichasPedidas,['t-fijo','t-b','t-c'],'consulta sólo las fichas de los testigos configurados');
 eq([R.$('ac-t1').value,opciones(R)],['FIJO RENOMBRADO TESTIGO',['FIJO RENOMBRADO TESTIGO','OPCION FICTICIO BETA','ESPACIO FICTICIO LUZ MARIA','PRUEBA FICTICIO ANA','ZETA FICTICIO ELENA']],'nombre vigente del fijo y fuera el configurado que ya no está activo');
 const R2=contexto({fichas:[{id:'t-fijo',nombres:'TESTIGO',primer_apellido:'FIJO',segundo_apellido:'FICTICIO',estatus:'BAJA',eliminado:false}]});
 await R2.PLATINUM_ACTA_FALTAS.abrir('w1');
 eq([R2.$('ac-t1').value,opciones(R2).includes('FIJO FICTICIO TESTIGO')],['',false],'si el fijo ya no está activo no se propone');

 const M=contexto();await M.PLATINUM_ACTA_FALTAS.abrir('w1');llenar(M,{falta:'2026-12-10'});elegir(M,'OPCION GAMA');M.$('af-manif').value='Tuve un problema familiar.';
 await M.PLATINUM_ACTA_FALTAS._pruebas.guardar();
 ok(/<p class="manif">«Tuve un problema familiar\.»<\/p>/.test(M.ventanas[0].html)&&!/class="renglon"/.test(M.ventanas[0].html),'manifestación capturada sin renglones');

 /* ---------- Integración ---------- */
 const plantilla=parseHTML(fs.readFileSync('frontend/index.template.html','utf8')).document;
 const boton=plantilla.querySelector('#view-actas .toolbar button[onclick="PLATINUM_ACTA_FALTAS.abrir(null)"]');
 ok(boton&&/Acta por falta injustificada/.test(boton.textContent),'botón en el apartado de Actas');
 const mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
 ok(mods.indexOf('frontend/modulos/105-acta-faltas.js')>mods.indexOf('frontend/modulos/24-actas-nom035.js'),'módulo registrado');
 const resp=fs.readFileSync('frontend/modulos/93-respaldo-integral.js','utf8').match(/\{"clave":"actas"[^\n]*?\}/);
 ok(resp&&/\["detalle","jsonb"\]/.test(resp[0])&&/,detalle"\}/.test(resp[0]),'el respaldo incluye el detalle de las actas');

 console.log(`PASS acta por falta: ${comprobaciones} comprobaciones (un trabajador y un día, aviso del calendario, membrete por razón social, contenido legal, firmas, reimpresión y validaciones).`);
})().catch(e=>{console.error(e);process.exit(1);});
