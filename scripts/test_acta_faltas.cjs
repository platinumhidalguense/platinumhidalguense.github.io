// Acta administrativa de hechos por falta injustificada de un día (105-acta-faltas.js): diseño del 14/12/2026 que ya sólo
// se reimprime. Las actas guardadas con él salen idénticas desde la lista; las nuevas usan RH-RES-02 (107 y 108).
// Código real de los módulos, DOM sintético (linkedom) y datos ficticios. Sin red ni escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const fuente=fs.readFileSync('frontend/modulos/105-acta-faltas.js','utf8'),actas=fs.readFileSync('frontend/modulos/24-actas-nom035.js','utf8');
const util=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8');
let comprobaciones=0;const ok=(c,m)=>{assert(c,m);comprobaciones++;};const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),m);comprobaciones++;};
const linea=re=>{const m=util.match(re);assert(m,'no se encontró '+re);return m[0];};
const ayudas=[/^const \$=.*$/m,/^const esc=.*$/m,/^const fullName=.*$/m,/^const fechaMexico=.*$/m,/^const fmtD=.*$/m,/^const today=.*$/m,/^const MES=.*$/m].map(linea).join('\n');

const OBRAS=[{id:'OBRA-P',nombre:'CENTRO PRUEBA UNO'},{id:'OBRA-J',nombre:'CENTRO PRUEBA DOS'}];
const persona=(id,ap,nom,datos={})=>({id,obra_id:'OBRA-P',primer_apellido:ap,segundo_apellido:'FICTICIO',nombres:nom,estatus:'ACTIVO',eliminado:false,
 no_trab:7,puesto:'AYUDANTE',nss:'00000000000',curp:'XXXX000000XXXXXX00',rfc:'XXXX000000XX0',fecha_alta:'2026-08-03',fecha_reingreso:null,periodo_pago:'SEMANAL',turno:'DIURNO',...datos});
const WORKERS=[persona('w1','PRUEBA','ANA'),persona('w2','OTRA','BETO',{obra_id:'OBRA-J',periodo_pago:'QUINCENAL',fecha_reingreso:'2026-10-05'}),persona('t-fijo','FIJO','TESTIGO'),persona('t-b','OPCION','BETA'),
 persona('x-z','ZETA','ELENA'),persona('x-sp','ESPACIO','LUZ  MARIA'),persona('x-baja','BAJA','CARLOS',{estatus:'BAJA'}),persona('x-elim','BORRADO','DAVID',{eliminado:true})];
const CFG={fijo:{id:'t-fijo',nombre:'FIJO FICTICIO TESTIGO'},opciones:[{id:'t-b',nombre:'OPCION FICTICIO BETA'},{id:'t-c',nombre:'OPCION GAMA'}]};
function contexto({ACTAS=[]}={}){
 const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div></body></html>');
 const ctx={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt,isFinite,isNaN,document};
 ctx.globalThis=ctx;ctx.window=ctx;ctx.OBRA=OBRAS[0];ctx.OBRAS=OBRAS;ctx.USER={email:'usuario@prueba.invalid'};ctx.WORKERS=WORKERS;ctx.ACTAS=ACTAS;
 ctx.CFGEMP={empresa_PLATINUM:{razon:'EMPRESA UNO DE PRUEBA SA DE CV',rfc:'AAA000000AA0',domicilio:'CALLE FICTICIA 1, CIUDAD DE PRUEBA'},
  empresa_JIRE:{razon:'EMPRESA DOS DE PRUEBA SA DE CV',rfc:'BBB000000BB0',domicilio:'AVENIDA FICTICIA 2, CIUDAD DE PRUEBA'}};
 ctx.avisos=[];ctx.ventanas=[];ctx.abiertos=[];ctx.toast=(m,c)=>ctx.avisos.push([m,c]);ctx.setTimeout=f=>f();
 ctx.cartaCfg=()=>({lugar:'CIUDAD DE PRUEBA'});ctx.empresaDeTrabajador=w=>(w&&w.obra_id)==='OBRA-J'?'JIRE':'PLATINUM';
 ctx.logoEmpresa=c=>'data:image/png;base64,LOGO'+c;ctx.razonSocialEmpresa=c=>'RAZON '+c;
 ctx.rpDe=w=>w&&w.obra_id==='OBRA-J'?'Z0000000002':'Y0000000001';ctx.puestoNombre=w=>'PUESTO '+w.puesto;
 ctx.PLATINUM_FORMATOS_RH={es:a=>/^RH-/.test(a?.detalle?.formato||''),abrir:(...x)=>ctx.abiertos.push(x)};
 ctx.sb={from(t){throw Error('una reimpresión no consulta ni escribe: '+t);}};
 ctx.open=()=>{const w={html:'',document:{write(h){w.html+=h;},close(){}}};ctx.ventanas.push(w);return w;};
 vm.createContext(ctx);vm.runInContext(ayudas,ctx);require('./soporte_datos_patron.cjs').instalar(ctx,{carta:false});vm.runInContext(actas,ctx);vm.runInContext(fuente,ctx);
 return ctx;
}
const firmas=html=>[...html.matchAll(/<div><b>([^<]+)<\/b>/g)].map(m=>m[1]);
const acta=(id,trab,obra,falta,datos={},detalle={})=>({id,trabajador_id:trab,obra_id:obra,tipo:'ACTA ADMINISTRATIVA',fecha:falta,motivo:'FALTA DE ASISTENCIA INJUSTIFICADA',descripcion:'',sancion:'',testigo1:'FIJO FICTICIO TESTIGO',testigo2:'OPCION GAMA',activo:true,...datos,
 detalle:{formato:'FALTAS_INJUSTIFICADAS',version:1,falta:{fecha:falta,en_calendario:true},hora:'09:30',horario:'DIURNO',audiencia:true,manifestacion:'',notas:'No dio aviso.',...detalle}});

(async()=>{
 const A=contexto({ACTAS:[acta('acta-1','w1','OBRA-P','2026-12-14')]});
 A.generarActaDoc('acta-1');eq(A.ventanas.length,1,'la lista reimprime el acta guardada');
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
 eq(A.ventanas.length,2,'la lista reimprime');ok(A.ventanas[1].html===h,'idéntica cada vez');
 A.ACTAS.push({id:'general',trabajador_id:'w1',tipo:'AMONESTACION ESCRITA',fecha:'2026-11-02',motivo:'RETARDOS',descripcion:'',sancion:'',testigo1:'',testigo2:'',detalle:{}});
 A.generarActaDoc('general');
 ok(!/class="membrete"|ACTA ADMINISTRATIVA DE HECHOS/.test(A.ventanas[2].html)&&/<h1>AMONESTACION ESCRITA<\/h1>/.test(A.ventanas[2].html),'las demás actas conservan su formato');
 eq([A.PLATINUM_ACTA_FALTAS.es({detalle:{}}),A.PLATINUM_ACTA_FALTAS.es(null),A.PLATINUM_ACTA_FALTAS.documento({detalle:{}})],[false,false,false],'sólo el formato de faltas se desvía');

 /* ---------- Las nuevas usan el formato RH-RES-02 ---------- */
 A.PLATINUM_ACTA_FALTAS.abrir('w1');A.openActaForm('w2');A.openActaForm(null,'RH-RES-02');
 eq(A.abiertos,[['w1','RH-RES-02'],['w2',null],[null,'RH-RES-02']],'los accesos anteriores abren los formatos de Recursos Humanos');
 ok(/function saveActa\(\)\{return openActaForm\(\);\}/.test(actas)&&!/insert\(|update\(/.test(fuente+actas.slice(0,actas.indexOf('function generarActaDoc'))),'ya no hay otra captura de actas');

 /* ---------- Otra razón social, sin audiencia, testigos escritos ---------- */
 const J=contexto({ACTAS:[acta('j','w2','OBRA-J','2026-12-09',{fecha:'2026-12-10',testigo1:'TESTIGO UNO',testigo2:'TESTIGO DOS'},{falta:{fecha:'2026-12-09',en_calendario:false},hora:'',horario:'',audiencia:false,manifestacion:'',notas:''}),
  acta('m','w1','OBRA-P','2026-12-10',{},{manifestacion:'Tuve un problema familiar.'})]});
 J.generarActaDoc('j');
 const hj=J.ventanas[0].html;
 ok(/alt="JIRE"><div class="empresa"><b>EMPRESA DOS DE PRUEBA SA DE CV<\/b><br>RFC BBB000000BB0<br>AVENIDA FICTICIA 2, CIUDAD DE PRUEBA<br>Registro patronal IMSS Z0000000002/.test(hj)&&/LOGOJIRE/.test(hj),'membrete de la otra razón social según el centro del trabajador');
 ok(/en el centro de trabajo <b>CENTRO PRUEBA DOS<\/b>/.test(hj),'centro del acta');
 ok(/siendo las <span class="vacio">____________<\/span> horas/.test(hj),'hora en blanco para llenar');
 ok(h.includes('Fecha de ingreso')&&hj.includes('<td>03/08/2026 (reingreso 05/10/2026)</td>'),'fecha de ingreso con reingreso');
 ok(!/AUDIENCIA DEL TRABAJADOR|No debería salir/.test(hj)&&/Se hizo saber al trabajador el contenido de la presente/.test(hj),'sin audiencia cuando se desmarca');
 ok(!/La inasistencia está asentada/.test(hj)&&!/\(horario /.test(hj),'no afirma registro en calendario ni horario que no se capturó');
 ok(/<b>TESTIGO<\/b><br><br><br>TESTIGO UNO<\/div>/.test(hj),'testigos escritos');

 J.generarActaDoc('m');
 ok(/<p class="manif">«Tuve un problema familiar\.»<\/p>/.test(J.ventanas[1].html)&&!/class="renglon"/.test(J.ventanas[1].html),'manifestación capturada sin renglones');

 /* ---------- Integración ---------- */
 const plantilla=parseHTML(fs.readFileSync('frontend/index.template.html','utf8')).document;
 const boton=plantilla.querySelector(`#view-actas .toolbar button[onclick="openActaForm(null,'RH-RES-02')"]`);
 ok(boton&&/Acta por inasistencia/.test(boton.textContent),'botón en el apartado de Actas');
 const mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
 ok(mods.indexOf('frontend/modulos/105-acta-faltas.js')>mods.indexOf('frontend/modulos/24-actas-nom035.js'),'módulo registrado');
 const resp=fs.readFileSync('frontend/modulos/93-respaldo-integral.js','utf8').match(/\{"clave":"actas"[^\n]*?\}/);
 ok(resp&&/\["detalle","jsonb"\]/.test(resp[0])&&/,detalle[,"]/.test(resp[0]),'el respaldo incluye el detalle de las actas');

 console.log(`PASS acta por falta: ${comprobaciones} comprobaciones (actas ya guardadas idénticas por razón social, contenido legal, firmas; las nuevas pasan a RH-RES-02).`);
})().catch(e=>{console.error(e);process.exit(1);});
