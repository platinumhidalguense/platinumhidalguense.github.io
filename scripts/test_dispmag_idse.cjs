// DISPMAG para IDSE (111-dispmag-idse.js, con el cálculo de 100): código real de los módulos, DOM sintético (linkedom) y datos
// ficticios. Las posiciones esperadas vienen de «Estructura de los movimientos afiliatorios» del IMSS, no del módulo. Sin red,
// sin Supabase y sin escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const nucleo=fs.readFileSync('frontend/modulos/100-reporte-idse.js','utf8'),fuente=fs.readFileSync('frontend/modulos/111-dispmag-idse.js','utf8');
let comprobaciones=0;const plano=x=>x===undefined?null:JSON.parse(JSON.stringify(x));
const ok=(c,m)=>{assert(c,m);comprobaciones++;},eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);comprobaciones++;};
const falla=(f,re,m)=>{assert.throws(f,re,m);comprobaciones++;};
const base={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Uint8Array,Blob,setTimeout:()=>0};
const crear=mas=>{const c={...base,...mas};c.globalThis=c;c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8').match(/^const fechaMexico=.*$/m)[0],c);vm.runInContext(nucleo,c);vm.runInContext(fuente,c);return c;};
const D=crear({}).PLATINUM_DISPMAG;

/* ---------- Registro de 168 posiciones, campo por campo ---------- */
const campos=l=>({rp:l.slice(0,11),nss:l.slice(11,22),paterno:l.slice(22,49),materno:l.slice(49,76),nombres:l.slice(76,103),salario:l.slice(103,109),f110:l.slice(109,115),
 trabajador:l.slice(115,116),tipoSalario:l.slice(116,117),jornada:l.slice(117,118),fecha:l.slice(118,126),umf:l.slice(126,129),f130:l.slice(129,131),tipo:l.slice(131,133),
 guia:l.slice(133,138),clave:l.slice(138,148),causa:l.slice(148,149),curp:l.slice(149,167),id:l.slice(167)});
const dato={registro:'X1234567890',nss:'01234567890',paterno:'MUÑOZ',materno:"D'ANGELO",nombres:'MA. ELENA',sdi:379.85,trabajador:'3',salario:'0',jornada:'0',fecha:'2026-12-01',umf:'32',guia:'14400',clave:'872',causa:'2',curp:'XEXX010101MNEXXXA4'};
const p=(v,n)=>v.padEnd(n),comun={rp:'X1234567890',nss:'01234567890',paterno:p('MUÑOZ',27),materno:p("D'ANGELO",27),nombres:p('MA. ELENA',27),fecha:'01122026',f130:'  ',guia:'14400',clave:p('872',10),id:'9'};
for(const t of ['ALTAS','BAJAS','MODIFICACIONES'])ok(D.registro(t,dato).length===168,t+': 168 posiciones');
eq(campos(D.registro('ALTAS',dato)),{...comun,salario:'037985',f110:p('',6),trabajador:'3',tipoSalario:'0',jornada:'0',umf:'032',tipo:'08',causa:' ',curp:'XEXX010101MNEXXXA4'},'alta o reingreso (08)');
eq(campos(D.registro('MODIFICACIONES',dato)),{...comun,salario:'037985',f110:p('',6),trabajador:'3',tipoSalario:'0',jornada:'0',umf:'   ',tipo:'07',causa:' ',curp:'XEXX010101MNEXXXA4'},'modificación de salario (07): sin UMF');
eq(campos(D.registro('BAJAS',dato)),{...comun,salario:'000000',f110:'000000',trabajador:'0',tipoSalario:'0',jornada:'0',umf:'   ',tipo:'02',causa:'2',curp:p('',18)},'baja (02): quince ceros, causa y sin CURP ni UMF');
{const v=campos(D.registro('ALTAS',{...dato,umf:'',guia:'',clave:'',curp:'',materno:''}));eq([v.umf,v.guia,v.clave,v.curp,v.materno],['   ','     ',p('',10),p('',18),p('',27)],'opcionales vacíos: espacios');}
eq(['900.5','2932.75','330.57','605.45','1000','0.29'].map(s=>campos(D.registro('ALTAS',{...dato,sdi:Number(s)})).salario),['090050','293275','033057','060545','100000','000029'],'salario: cuatro enteros y dos decimales sin punto');
eq(campos(D.registro('ALTAS',{...dato,paterno:'A'.repeat(40)})).paterno,'A'.repeat(27),'el nombre largo no recorre los demás campos');
eq((l=>[l.slice(115,118),l.slice(126,129),l.slice(133,138)])(D.registro('ALTAS',{...dato,trabajador:'2',salario:'1',jornada:'6',umf:'5',guia:'123'})),['216','005','00123'],'tipo de trabajador, de salario y jornada en su orden; UMF y guía con ceros a la izquierda');
falla(()=>D.registro('ALTAS',{...dato,sdi:12345.67}),/169 posiciones/,'un dato que desborda no genera un renglón corrido');
falla(()=>D.registro('OTRO',dato),/no válido/,'tipo desconocido');
{const l=D.pie(12);eq([l.length,l.slice(0,13),l.slice(13,56),l.slice(56,62),l.slice(62,133),l.slice(133,138),l.slice(138,167),l.slice(167)],[168,'*'.repeat(13),' '.repeat(43),'000012',' '.repeat(71),'00001',' '.repeat(29),'9'],'pie: asteriscos, total, 00001 y 9');}
{const t=D.contenido('BAJAS',[dato,{...dato,nss:'01234567891'}]),b=D.bytes(t),ls=Buffer.from(b).toString('latin1').split('\r\n');
 eq([ls.length,ls.map(l=>l.length),ls[2].slice(56,62)],[4,[168,168,168,0],'000002'],'renglones con CRLF, pie con el total y sin renglones de más');
 eq([b.length,b[23],b[24],b[25]],[3*170,85,0xD1,79],'la Ñ ocupa un byte (0xD1): el renglón conserva su longitud');ok(b[0]===88,'sin marca BOM');}
falla(()=>D.bytes('Ω'),/no admitido/,'ningún carácter fuera de un byte');
eq(['José  Ángel','Muñoz','ÑÁÑEZ','D’Angelo','D´Angelo','MUN\u0303OZ','Pérez–Gil','Ma. Güera','O/Brien (2)',null].map(D.nombreImss),['JOSE ANGEL','MUÑOZ','ÑAÑEZ',"D'ANGELO","D'ANGELO",'MUÑOZ','PEREZ-GIL','MA. GUERA','O BRIEN 2',''],'nombres: sin acentos, con Ñ, punto, guión y apóstrofo');
eq(D.limites({uma:117.31,sm:315.04}),{tope:2932.75,minimo:330.57},'tope de 25 UMA y mínimo integrado de 2026');

/* ---------- Revisión de cada movimiento ---------- */
const lim={tope:2932.75,minimo:330.57},mov={trabajador_id:'w',tipo:'ALTA',subtipo:'ALTA',fecha:'2026-12-22',nss:'01234567890',primer_apellido:'Muñoz',segundo_apellido:'Soto',nombres:'Ana',curp:'XEXX010101MNEXXXA4',sdi:379.8521,registro:'X1234567890',numero:872};
const rev=(t,m={},o={})=>D.revisar(t,{...mov,...m},{op:{trabajador:'3'},hoy:'2026-12-23',lim,...o});
{const r=rev('ALTAS');eq([r.errores,r.avisos,r.incluir,r.entra,r.datos.sdi,r.datos.clave],[[],[],true,true,379.85,'872'],'alta completa: entra');}
const errores=(t,m,o)=>rev(t,m,o).errores;
eq([errores('ALTAS',{registro:'X12'}),errores('ALTAS',{registro:''}),errores('ALTAS',{nss:'123'}),errores('ALTAS',{nss:''}),errores('ALTAS',{nombres:''}),errores('ALTAS',{primer_apellido:'',segundo_apellido:''}),errores('ALTAS',{fecha:null}),errores('ALTAS',{sdi:null}),errores('ALTAS',{curp:'XEXX010101MNEXXXA'}),errores('ALTAS',{registro:'X123456789'})],
 [['Registro patronal sin 11 caracteres'],['Falta el registro patronal'],['NSS sin 11 dígitos'],['Falta el NSS'],['Falta el nombre'],['Falta el apellido'],['Falta la fecha'],['Falta el SDI'],['CURP sin 18 caracteres'],['Registro patronal sin 11 caracteres']],'errores que no entran al TXT');
eq([errores('ALTAS',{sdi:2932.75}),errores('ALTAS',{curp:''}),errores('ALTAS',{},{op:{}}),errores('BAJAS',{sdi:null,curp:''},{op:{},ed:{causa:'2'}})],[[],[],['Elige el tipo de trabajador'],[]],'tope exacto y CURP vacía sí; el tipo de trabajador se elige; la baja no pide SDI, CURP ni tipo');
eq(['0026-12-22','0226-02-12','1926-12-22','2206-12-22','2026-12-22'].map(f=>errores('MODIFICACIONES',{},{op:{trabajador:'3',fecha:f}})),[...Array(4).fill(['Revisa el año de la fecha']),[]],'año tecleado con dos cifras: no entra');
eq([errores('MODIFICACIONES',{},{op:{trabajador:'3'},ed:{fecha:'0026-12-22'}}),errores('MODIFICACIONES',{},{op:{trabajador:'3'},ed:{fecha:''}})],[['Revisa el año de la fecha'],['Falta la fecha']],'la fecha del renglón también; borrada, no se usa la propuesta');
{const r=rev('ALTAS',{sdi:3100});eq([r.entra,r.datos.sdi,r.avisos,r.m.sdi],[true,2932.75,['Va con el tope de $2,932.75: su ficha tiene $3,100.00'],3100],'SDI sobre 25 UMA: va con el tope y avisa; la ficha no se toca');
 eq([[3000,3100],[2932.75,3100],[2500,3100],[3100,2000]].map(([a,b])=>{const x=rev('MODIFICACIONES',{sdi_previo:a,sdi:b});return [x.fuera,x.datos.sdi];}),[['Ya cotizaba con el tope',2932.75],['Ya cotizaba con el tope',2932.75],['',2932.75],['',2000]],'modificación entre salarios topados: sin marcar');}
{const c=crear({nssDigitoOk:n=>n==='01234567897'}).PLATINUM_DISPMAG,r=n=>{const x=c.revisar('ALTAS',{...mov,nss:n},{op:{trabajador:'3'},hoy:'2026-12-23',lim});return [x.avisos,x.entra];};
 eq([r('01234567890'),r('01234567897')],[[['Revisa el NSS: su dígito verificador no corresponde'],true],[[],true]],'dígito verificador del NSS: avisa');}
{const r=rev('ALTAS',{sdi:320});eq([r.avisos,r.entra],[['SDI menor al mínimo de $330.57'],true],'menor al mínimo: avisa y sí se descarga');eq(rev('ALTAS',{sdi:320},{op:{trabajador:'3',jornada:'2'}}).avisos,[],'con jornada reducida no avisa');}
{const r=rev('ALTAS',{primer_apellido:'',segundo_apellido:'Soto'});eq([r.datos.paterno,r.datos.materno,r.entra],['SOTO','',true],'un solo apellido va en «paterno»');}
eq(rev('ALTAS',{nss:'012-34567890'}).datos.nss,'01234567890','NSS sin guiones');
eq(rev('ALTAS',{nombres:'A'.repeat(28)}).avisos,['Nombre recortado a 27 letras'],'nombre largo: avisa');
eq(Object.keys(D.CAUSA_DE_MOTIVO).concat('MUTUO ACUERDO','',null).map(m=>rev('BAJAS',{motivo_baja:m}).datos.causa),['2','1','3','8','4','6','','',''],'causa del IMSS según el motivo de baja; mutuo acuerdo o vacío: se elige');
{const motivos=/MOTIVOS_BAJA=\[([^\]]*)\]/.exec(fs.readFileSync('frontend/modulos/29-bajas-creditos-motor.js','utf8'))[1].match(/'([^']+)'/g).map(x=>x.slice(1,-1));
 eq(motivos.filter(m=>!(m in D.CAUSA_DE_MOTIVO)),['MUTUO ACUERDO'],'los motivos de la plataforma son los del mapa, salvo mutuo acuerdo');}
eq([errores('BAJAS',{motivo_baja:null}),rev('BAJAS',{motivo_baja:'OTRO'},{ed:{causa:'A'}}).datos.causa],[['Elige la causa'],'A'],'la causa elegida manda');
const acuse=(f,s='ALTA',c)=>({subtipo:s,fecha_doc:f,created_at:c});
{const r=rev('ALTAS',{},{acuses:[acuse('2026-12-22')]});eq([r.fuera,r.incluir,r.entra],['Ya tiene acuse',false,false],'con acuse del mismo día: sin marcar');
 eq(rev('ALTAS',{},{acuses:[acuse('2026-12-22')],ed:{incluir:true}}).entra,true,'se puede marcar a mano');
 eq(rev('ALTAS',{},{acuses:[acuse('2026-12-22','BAJA')]}).incluir,true,'el acuse de otro movimiento no cuenta');
 eq(rev('ALTAS',{subtipo:'REINGRESO'},{acuses:[acuse('2026-12-22','REINGRESO')]}).fuera,'Ya tiene acuse','acuse archivado como reingreso');
 // Con acuse de su fecha, cambiarle la fecha (una por una o a todas) no lo vuelve a proponer.
 for(const o of [{op:{trabajador:'3',fecha:'2026-12-01'}},{op:{trabajador:'3'},ed:{fecha:'2026-12-23'}}])eq([rev('MODIFICACIONES',{sdi_previo:350},{...o,acuses:[acuse('2026-12-22','MODIFICACION SALARIAL')]})].map(x=>[x.fuera,x.incluir])[0],['Ya tiene acuse',false],'otra fecha: sigue con acuse');
 eq(rev('MODIFICACIONES',{fecha:null},{ed:{fecha:'2026-12-16'},acuses:[acuse('2026-12-16','MODIFICACION SALARIAL')]}).fuera,'Ya tiene acuse','persona agregada con acuse de esa fecha');
 // Presentada con otra fecha: el acuse se archivó después de capturar el cambio.
 const mod=(cre,o)=>rev('MODIFICACIONES',{sdi_previo:350,capturado:'2026-12-21T15:00:00Z'},{acuses:[acuse('2026-12-10','MODIFICACION SALARIAL',cre)],...o});
 eq([mod('2026-12-22T15:00:00Z').fuera,mod('2026-12-11T15:00:00Z').incluir,mod('2026-12-22T15:00:00Z',{otrasFechas:new Set(['2026-12-10'])}).incluir],['Hay un acuse del 10/12/2026 archivado después de este cambio: márcala sólo si es de otro',true,true],'salario presentado con otra fecha: sin marcar; un acuse anterior o de otro cambio no cuenta');
 eq((x=>[x.avisos,x.entra])(rev('ALTAS',{fecha:'2026-12-02',capturado:'2026-12-02T15:00:00Z'},{acuses:[acuse('2026-12-23','ALTA','2026-12-23T15:00:00Z')]})),[['Tiene acuse con otra fecha: 23/12/2026'],true],'constancia archivada con la fecha en que se subió: avisa y no quita el alta');
 eq(rev('BAJAS',{motivo_baja:'OTRO'},{acuses:[acuse('2026-12-22','BAJA')]}).fuera,'Ya tiene acuse','baja con acuse');
 eq(rev('MODIFICACIONES',{sdi_previo:350},{acuses:[acuse('2026-12-22','MODIFICACION SALARIAL')]}).fuera,'Ya tiene acuse','modificación con acuse');
 eq([rev('ALTAS',{},{acuses:[acuse('2026-12-21')]}).avisos,rev('ALTAS',{},{acuses:[acuse('2026-12-21')]}).entra],[['Tiene acuse con otra fecha: 21/12/2026'],true],'acuse de otra fecha cercana: avisa y no lo quita');
 eq([rev('ALTAS',{},{acuses:[acuse('2026-12-21')],otrasFechas:new Set(['2026-12-21','2026-12-22'])}).avisos,rev('ALTAS',{},{acuses:[acuse('2026-12-10'),acuse(null)]}).avisos],[[],[]],'si es de otro movimiento de la persona o de hace más de 7 días, no avisa');}
eq([rev('BAJAS',{motivo_baja:'OTRO',fecha:'2026-12-24'}).fuera,rev('MODIFICACIONES',{fecha:'2026-12-24'}).fuera,rev('BAJAS',{motivo_baja:'OTRO',fecha:'2026-12-23'}).fuera,rev('ALTAS',{fecha:'2026-12-24'}).fuera],[...Array(2).fill('Fecha futura: IDSE la acepta a partir de ese día'),'',''],'baja y salario con fecha futura: sin marcar');
eq(['2026-12-28','2026-12-29'].map(f=>rev('ALTAS',{fecha:f},{hoy:'2026-12-25'}).avisos),[[],['IDSE acepta altas con un día hábil de anticipación']],'alta anticipada: viernes admite el lunes, no el martes');
eq([rev('MODIFICACIONES',{sdi_previo:379.84}).incluir,rev('MODIFICACIONES',{sdi_previo:379.83}).incluir,rev('MODIFICACIONES',{sdi_previo:345.1,en_ingreso:true}).incluir],[false,true,false],'un centavo de redondeo o la corrección del alta: sin marcar');
eq([rev('MODIFICACIONES',{},{op:{trabajador:'3',fecha:'2026-12-01'}}).datos.fecha,rev('MODIFICACIONES',{},{op:{trabajador:'3',fecha:'2026-12-01'},ed:{fecha:'2026-12-02'}}).datos.fecha,rev('ALTAS',{},{op:{trabajador:'3',fecha:'2026-12-01'}}).datos.fecha],['2026-12-01','2026-12-02','2026-12-22'],'fecha para todas sólo en salario; la del renglón manda');
{const ep=[{tipo:'ALTA',fecha:'2026-05-04'},{tipo:'BAJA',fecha:'2026-12-19'},{tipo:'ALTA',fecha:'2026-12-28'}],f=x=>rev('MODIFICACIONES',{fecha:x,sdi_previo:350},{hoy:'2026-12-31',episodios:ep}).fuera;
 eq(['2026-05-01','2026-05-04','2026-12-19','2026-12-22','2026-12-28'].map(f),['Anterior a su ingreso del 04/05/2026','','','Posterior a su baja del 19/12/2026',''],'salario antes del ingreso o después de la baja: sin marcar');
 eq((x=>[x.fuera,x.errores])(rev('MODIFICACIONES',{},{op:{trabajador:'3',fecha:'0026-12-22'},episodios:ep})),['',['Revisa el año de la fecha']],'con el año mal, sólo se pide corregirlo');
 eq(rev('ALTAS',{},{episodios:[{tipo:'BAJA',fecha:'2026-12-01'}]}).incluir,true,'sólo aplica a salarios');}
{const a=rev('MODIFICACIONES'),b=rev('MODIFICACIONES',{sdi:400}),c=rev('MODIFICACIONES',{},{ed:{fecha:'2026-12-21'}}),d=rev('MODIFICACIONES',{},{ed:{incluir:false}});D.sinRepetidos([a,b,c,d]);
 eq([a,b,c,d].map(r=>[r.entra,r.errores.length]),[[false,1],[false,1],[true,0],[false,0]],'misma persona y fecha dos veces: ninguna entra hasta dejar una');}
{const as=D.archivos([rev('ALTAS'),rev('ALTAS',{registro:'Z1234567890'}),rev('ALTAS',{nss:'02234567890'}),rev('ALTAS',{nss:'1'}),rev('ALTAS',{},{ed:{incluir:false}})]);
 eq(as.map(a=>[a.rp,a.datos.map(d=>d.nss)]),[['X1234567890',['01234567890','02234567890']],['Z1234567890',['01234567890']]],'un archivo por registro patronal, sin los incompletos ni los desmarcados');}
eq(D.nombreTxt('REINGRESOS','X1234567890',{nombre:'Obra Ñandú 2ª etapa'},{ejercicio:2026,numero:39,fuente:'NUMERACION'}),'DISPMAG_REINGRESOS_X1234567890_OBRA_NANDU_2A_ETAPA_2026_S39.txt','nombre sin espacios ni acentos');

/* ---------- Pantalla: centro, semana, tipo, reingresos aparte, acuses, ediciones y descarga ---------- */
(async()=>{
 const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div></body></html>'),guardado=new Map(),bajados=[],lecturas=[];
 let bloqueado=false;const v=crear({document,localStorage:{getItem:k=>guardado.get(k)??null,setItem:(k,x)=>{if(bloqueado)throw Error('SecurityError');guardado.set(k,x);}},URL:{createObjectURL:b=>{bajados.push({blob:b});return 'blob:x';},revokeObjectURL(){}}});
 const clic=document.createElement('a').constructor.prototype;clic.click=function(){if(this.download)bajados[bajados.length-1].nombre=this.download;};
 const OBRAS=[{id:'A',nombre:'CENTRO UNO',empresa_codigo:'PLATINUM',registro_patronal:'X1234567890',fecha_inicio:'2026-03-30'},{id:'B',nombre:'CENTRO DOS',empresa_codigo:'PLATINUM',registro_patronal:'Z1234567890',semana_base:'2026-01-05'},
  {id:'J',nombre:'CENTRO JIRE',empresa_codigo:'JIRE',registro_patronal:'Y1234567890'},{id:'C',nombre:'CERRADO',empresa_codigo:'PLATINUM',activa:false}];
 v.OBRAS_P=OBRAS;vm.runInContext(`var OBRAS=OBRAS_P,OBRA=OBRAS[0],TOASTS=[];function modal(h,w){document.getElementById('modals').innerHTML='<div class="'+w+'">'+h+'</div>';}function closeModal(){document.getElementById('modals').innerHTML='';}
  function toast(m,c){TOASTS.push([m,c]);}function semanaBaseObra(o){return o.semana_base||o.fecha_inicio;}function empresaDeObra(o){return o.empresa_codigo;}function razonSocialEmpresa(c){return c;}function today(){return '2026-12-23';}`,v);
 // Valores fiscales reales de la plataforma (27), con importes de prueba y sin los de 2027.
 {const f=fs.readFileSync('frontend/modulos/27-fiscal-costos.js','utf8');for(const x of require('acorn').parse(f,{ecmaVersion:'latest'}).body)if(['FISC','valoresFiscalesDe','vigenciaFiscal'].includes(x.id?.name))vm.runInContext(f.slice(x.start,x.end),v);}
 vm.runInContext("FISC.valores=[{clave:'UMA',desde:'2026-02-01',hasta:'2027-01-31',valor:120},{clave:'SM_GENERAL',desde:'2026-01-01',hasta:'2026-12-31',valor:330}];",v);
 let h=0;const W=[],H=[];
 const persona=(id,obra,datos,mas=()=>[])=>{const w={id,obra_id:obra,no_trab:W.length+1,estatus:'ACTIVO',fecha_alta:null,fecha_baja:null,fecha_reingreso:null,motivo_baja:null,eliminado:false,nss:String(20000000000+W.length),curp:'XEXX010101HNEXXXA'+W.length%10,nombres:'NOMBRE',primer_apellido:id.toUpperCase(),segundo_apellido:'SOTO',sdi:379.8521,registro_patronal:null,observaciones:'',...datos};W.push(w);
  const s=x=>({alta:x.fecha_alta,baja:x.fecha_baja,re:x.fecha_reingreso,est:x.estatus,obra:x.obra_id,sdi:String(x.sdi)}),a=x=>Object.fromEntries(Object.entries(s(x)).map(([k,y])=>['a_'+k,y]));
  let x={...w,estatus:'ACTIVO',fecha_baja:null,fecha_reingreso:null,sdi:datos.sdi_alta??w.sdi};H.push({id:++h,obra_id:obra,trabajador_id:id,accion:'ALTA',fecha:(w.fecha_alta)+'T15:00:00Z',...s(x)});
  for(const [accion,fecha,cambio] of mas(w)){const y={...x,...cambio};H.push({id:++h,obra_id:obra,trabajador_id:id,accion,fecha:fecha+'T15:00:00Z',...a(x),...s(y)});x=y;}return w;};
 persona('ana','A',{fecha_alta:'2026-12-21'});persona('beto','A',{fecha_alta:'2026-12-22',registro_patronal:'W1234567890'});persona('caro','A',{fecha_alta:'2026-12-23'});
 persona('rita','A',{fecha_alta:'2026-05-04',fecha_baja:'2026-10-01',fecha_reingreso:'2026-12-22'},()=>[['BAJA','2026-10-01',{estatus:'BAJA',fecha_baja:'2026-10-01'}],['REACTIVACION','2026-12-22',{estatus:'ACTIVO',fecha_reingreso:'2026-12-22'}]]);
 persona('bruno','A',{fecha_alta:'2026-05-04',estatus:'BAJA',fecha_baja:'2026-12-22',motivo_baja:'RENUNCIA VOLUNTARIA'},()=>[['BAJA','2026-12-22',{estatus:'BAJA',fecha_baja:'2026-12-22'}]]);
 persona('mutuo','A',{fecha_alta:'2026-05-04',estatus:'BAJA',fecha_baja:'2026-12-23',motivo_baja:'MUTUO ACUERDO'},()=>[['BAJA','2026-12-23',{estatus:'BAJA',fecha_baja:'2026-12-23'}]]);
 persona('sube','A',{fecha_alta:'2026-05-04',sdi:420.5,sdi_alta:379.85},()=>[['MODIFICACION','2026-12-21',{sdi:420.5}]]);persona('fijo','A',{fecha_alta:'2026-05-04',sdi:500});
 persona('sinfecha','A',{fecha_alta:'2026-05-04',fecha_baja:'2026-08-10'},()=>[['BAJA','2026-08-10',{estatus:'BAJA',fecha_baja:'2026-08-10'}],['REACTIVACION','2026-08-20',{estatus:'ACTIVO'}]]);
 persona('dora','B',{fecha_alta:'2026-12-24'});persona('dino','B',{fecha_alta:'2026-05-04',fecha_baja:'2026-10-01',fecha_reingreso:'2026-12-21'},()=>[['BAJA','2026-10-01',{estatus:'BAJA',fecha_baja:'2026-10-01'}],['REACTIVACION','2026-12-21',{estatus:'ACTIVO',fecha_reingreso:'2026-12-21'}]]);
 persona('nueva','A',{fecha_alta:'2026-12-27',sdi:2950});H.splice(H.findIndex(x=>x.trabajador_id==='nueva'),1); // sólo ficha, sin historial
 persona('pend','A',{fecha_alta:'2027-01-02',estatus:'PENDIENTE'});persona('papel','A',{fecha_alta:'2026-12-21',eliminado:true});
 // Transferida de B a A, y alta que conserva antigüedad: su fecha es la de la transferencia, y el SDI, el que tenía entonces.
 const ta=persona('trans','A',{fecha_alta:'2026-05-04',sdi:480,registro_patronal:null},()=>[]);{const x=H.find(y=>y.trabajador_id==='trans');Object.assign(x,{obra_id:'B',obra:'B',sdi:'379.85'});
  const s={alta:'2026-05-04',baja:null,re:null,est:'ACTIVO'},a=Object.fromEntries(Object.entries(s).map(([k,y])=>['a_'+k,y]));
  H.push({id:++h,obra_id:'A',trabajador_id:'trans',accion:'MODIFICACION',fecha:'2026-10-05T15:00:00Z',...a,a_obra:'B',a_sdi:'379.85',...s,obra:'A',sdi:'379.85',despues:'TRANSFERIDO DE CENTRO DOS EL 2026-10-05',antes:''});
  H.push({id:++h,obra_id:'A',trabajador_id:'trans',accion:'MODIFICACION',fecha:'2026-11-17T15:00:00Z',...a,a_obra:'A',a_sdi:'379.85',...s,obra:'A',sdi:'480'});}
 persona('conserva','A',{fecha_alta:'2026-04-06',observaciones:'REINGRESO POR TRANSFERENCIA DESDE CENTRO DOS EL 2026-12-22 · CONSERVA ANTIGÜEDAD'});
 // En B: reingreso de quien causó alta en A días antes (con acuse), y aumento presentado con otra fecha de quien no tiene su alta en el historial.
 persona('mixta','B',{fecha_alta:'2026-12-18',fecha_baja:'2026-12-20',fecha_reingreso:'2026-12-23'},()=>[['BAJA','2026-12-20',{estatus:'BAJA',fecha_baja:'2026-12-20'}],['REACTIVACION','2026-12-23',{estatus:'ACTIVO',fecha_reingreso:'2026-12-23'}]]);
 for(const x of H)if(x.trabajador_id==='mixta'&&x.accion!=='REACTIVACION')x.obra_id='A';
 persona('otrafecha','B',{fecha_alta:'2026-05-04',sdi:420,sdi_alta:350},()=>[['MODIFICACION','2026-12-21',{sdi:420}]]);H.splice(H.findIndex(x=>x.trabajador_id==='otrafecha'),1);
 persona('jairo','J',{fecha_alta:'2026-12-22'});
 for(let i=0;i<120;i++)persona('m'+String(i).padStart(3,'0'),'A',{fecha_alta:'2026-11-09'});
 const DOCS=[{id:'d1',trabajador_id:'ana',subtipo:'ALTA',fecha_doc:'2026-12-21',categoria:'ACUSE_IMSS',anulado:false},{id:'d2',trabajador_id:'caro',subtipo:'ALTA',fecha_doc:'2026-12-23',categoria:'ACUSE_IMSS',anulado:true},
  {id:'d3',trabajador_id:'mixta',subtipo:'ALTA',fecha_doc:'2026-12-18',categoria:'ACUSE_IMSS',anulado:false},{id:'d4',trabajador_id:'otrafecha',subtipo:'MODIFICACION SALARIAL',fecha_doc:'2026-12-10',created_at:'2026-12-22T15:00:00Z',categoria:'ACUSE_IMSS',anulado:false}];
 const T={trabajadores:W,historial:H,historial_laboral_efectivo:H,documentos:DOCS};let freno=null,soloTabla='',fallo='';
 v.PLATINUM_PERSONAL={contexto:()=>'c',vigente:c=>c==='c',leer:async(t,k,f)=>{lecturas.push(t);const espera=freno&&(!soloTabla||soloTabla===t)?freno:null,fs=[],prohibido=()=>{throw Error('escritura prohibida');};let cols=null;const q={select:x=>{cols=x.split(',').map(k=>k.split(':')[0].trim());return q;},eq:(c,x)=>{const k=c==='datos_antes->>obra_id'?'a_obra':c;fs.push(r=>(r[k]??false)===x);return q;},in:(c,xs)=>{fs.push(r=>xs.includes(r[c]));return q;},neq:(c,x)=>{fs.push(r=>r[c]!==x);return q;},insert:prohibido,update:prohibido,upsert:prohibido,delete:prohibido};f(q);if(espera)await espera;if(fallo===t)throw Error('sin conexión');return {filas:T[t].filter(r=>fs.every(x=>x(r))).map(r=>Object.fromEntries(cols.filter(k=>k in r).map(k=>[k,r[k]])))};}};
 v.PLATINUM_PERIODOS={estricto:o=>o.empresa_codigo==='JIRE',fechaLocal:()=>'2026-12-23',cargar:async id=>({periodos:id==='J'?[{periodo_id:'j51',anio:2026,numero_noi:51,semana:21,desde:'2026-12-21',hasta:'2026-12-27',periodicidad:'SEMANAL',clase:'ORDINARIO'}]:[]})};
 const X=v.PLATINUM_DISPMAG,$=id=>document.getElementById(id),texto=id=>$(id).textContent,st=X._estado();
 const nombres=()=>[...document.querySelectorAll('#idse-tabla tbody tr[data-idse-fila]')].map(tr=>tr.children[3].textContent.split(' ')[0].toLowerCase()+(tr.querySelector('.idse-reingreso')?'*':'')+(tr.querySelector('[data-idse-campo="incluir"]').hasAttribute('checked')?'':'-'));
 const filtro=f=>{for(const r of document.querySelectorAll('input[name="idse-tipo"]'))if(r.value===f)r.onchange({target:{checked:true,value:f}});};
 const fila=q=>[...document.querySelectorAll('#idse-tabla tbody tr')].find(tr=>tr.children[3]?.textContent.toLowerCase().startsWith(q)),revision=q=>fila(q).querySelector('.idse-rev').textContent;
 const pon=(q,campo,valor)=>{const x=fila(q).querySelector(`[data-idse-campo="${campo}"]`);if(typeof valor==='boolean')x.checked=valor;$('idse-tabla').onchange({target:{id:'',dataset:{idseI:x.getAttribute('data-idse-i'),idseCampo:campo},checked:valor===true,get value(){return valor;},set value(y){valor=y;}}});};
 const opcion=(k,valor)=>$('idse-opciones').onchange({target:{dataset:{idseOp:k},value:valor}});
 const botones=()=>[...$('idse-txt').querySelectorAll('button')].map(b=>b.textContent+(b.disabled?' [no]':''));
 const semana=n=>{const s=st.semanas.find(x=>x.numero===n);$('idse-semana').onchange({target:{value:s.id}});};
 const txt=async()=>Buffer.from(await bajados[bajados.length-1].blob.arrayBuffer()).toString('latin1').split('\r\n');

 await X.abrir();
 eq([...document.querySelectorAll('#idse-centro optgroup')].map(g=>[g.getAttribute('label'),[...g.querySelectorAll('option')].map(o=>o.textContent+(o.hasAttribute('selected')?'*':''))]),[['PLATINUM',['CENTRO DOS','CENTRO UNO*']],['JIRE',['CENTRO JIRE']]],'centros activos por razón social; abre en el centro actual');
 eq([texto('idse-contexto'),st.semana.numero],['PLATINUM · Registro patronal X1234567890',39],'registro patronal y semana vigente (39)');
 eq([...document.querySelectorAll('[data-idse-cuenta]')].map(x=>x.getAttribute('data-idse-cuenta')+':'+x.textContent),['ALTAS_REINGRESOS:5','ALTAS:4','REINGRESOS:1','BAJAS:2','MODIFICACIONES:1','AJUSTE:'],'cuántos hay de cada tipo en la semana');ok($('idse-ajuste').hasAttribute('hidden'),'sin ajuste de salarios, esa opción no se ofrece');
 eq(nombres(),['ana-','beto','rita*','caro','nueva'],'altas y reingresos juntos; con acuse, sin marcar; un acuse anulado no cuenta');
 eq([botones(),revision('caro'),revision('ana'),texto('idse-avisos').includes('tipo de trabajador')],[['Descargar TXT [no]'],'Elige el tipo de trabajador','Ya tiene acuse',true],'sin tipo de trabajador no hay descarga y se explica');
 filtro('REINGRESOS');eq([nombres(),texto('idse-estado').startsWith('1 reingreso · Semana 39')],[['rita*'],true],'sólo reingresos');
 filtro('ALTAS');eq(nombres(),['ana-','beto','caro','nueva'],'sólo altas');ok(!$('idse-excepciones').hidden&&texto('idse-excepciones').includes('1 expediente del centro está en papelera'),'papelera: se avisa');
 opcion('trabajador','3');opcion('guia','14 400');
 eq([botones(),JSON.parse(guardado.get('platinum_dispmag'))],[['Descargar TXT · W1234567890 (1)','Descargar TXT · X1234567890 (2)'],{X1234567890:{salario:'0',jornada:'0',trabajador:'3',umf:'',guia:'14400'}}],'un botón por registro patronal; se recuerda lo elegido, por registro y sin la fecha');
 ok(+$('idse-op-guia').getAttribute('maxlength')>='14 400'.length,'la guía con espacio cabe completa en su campo');
 opcion('guia','144001');eq([botones(),revision('caro')],[['Descargar TXT [no]'],'La guía lleva hasta 5 dígitos'],'guía con dígitos de más: no se recorta en silencio');opcion('guia','14 400');
 $('idse-txt').querySelector('[data-idse-rp="X1234567890"]').onclick();
 eq([bajados[0].nombre,(await txt()).length,(await txt()).slice(0,1).map(l=>[l.slice(0,11),l.slice(22,26),l.slice(115,116),l.slice(118,126),l.slice(131,138),l.slice(138,148).trim()])],['DISPMAG_ALTAS_X1234567890_CENTRO_UNO_2026_S39.txt',4,[['X1234567890','CARO','3','23122026','0814400','3']]],'TXT de altas del registro elegido');
 ok(/^TXT generado: 2 altas\. /.test(v.TOASTS.at(-1)[0]),'aviso de descarga');eq(revision('nueva'),'IDSE acepta altas con un día hábil de anticipación','tope con la UMA vigente en la plataforma, no la de 2026');
 $('idse-txt').querySelector('[data-idse-rp="W1234567890"]').onclick();eq([bajados.at(-1).nombre,(await txt())[0].slice(0,11)],['DISPMAG_ALTAS_W1234567890_CENTRO_UNO_2026_S39.txt','W1234567890'],'el otro registro patronal, con su nombre');
 pon('ana','incluir',true);eq([botones()[0],botones()[1]],['Descargar TXT · X1234567890 (3)','Descargar TXT · W1234567890 (1)'],'marcar a mano incluye la que ya tiene acuse');eq([revision('ana'),texto('idse-avisos').includes('1 movimiento marcado ya tiene acuse')],['Ya tiene acuse',true],'marcada, sigue diciendo que ya tiene acuse');
 pon('caro','umf','4a');pon('caro','trabajador','1');$('idse-txt').querySelector('[data-idse-rp="X1234567890"]').onclick();
 eq((await txt()).slice(0,2).map(l=>[l.slice(22,26).trim(),l.slice(115,116),l.slice(126,129)]),[['ANA','3','   '],['CARO','1','004']],'UMF y tipo de trabajador por persona');
 opcion('umf','32');opcion('salario','1');opcion('jornada','6');$('idse-txt').querySelector('[data-idse-rp="X1234567890"]').onclick();eq((await txt()).slice(0,2).map(l=>[l.slice(115,118),l.slice(126,129)]),[['316','032'],['116','004']],'tipo de salario, jornada y UMF para todos; la UMF del renglón manda');
 opcion('umf','');opcion('salario','0');opcion('jornada','0');
 {const b=$('idse-txt').firstChild;opcion('umf','');ok($('idse-txt').firstChild===b,'salir de un campo sin cambiarlo no rehace los botones');$('idse-opciones').oninput({target:{dataset:{idseOp:'guia'},value:'7a'}});eq(st.op.guia,'7','la guía se aplica al escribir');opcion('guia','14400');}
 $('idse-tabla').onchange({target:{id:'idse-todas',checked:false,dataset:{}}});eq([nombres(),botones()],[['ana-','beto-','caro-','nueva-'],['Descargar TXT [no]']],'desmarcar todas');

 filtro('BAJAS');eq([nombres(),fila('bruno').querySelector('option[selected]').getAttribute('value'),revision('mutuo'),botones()],[['bruno','mutuo'],'2','Elige la causa',['Descargar TXT (1)']],'bajas: causa por el motivo; la que no tiene equivalencia se elige');
 eq([...$('idse-opciones').querySelectorAll('[data-idse-op]')].map(x=>x.getAttribute('data-idse-op')),['guia'],'la baja sólo pide la guía');
 pon('mutuo','causa','6');$('idse-txt').querySelector('button').onclick();eq((await txt()).slice(0,3).map(l=>[l.slice(103,118),l.slice(148,149),l.slice(56,62)]).slice(0,2).map(x=>x.slice(0,2)).concat([(await txt())[2].slice(56,62)]),[['0'.repeat(15),'2'],['0'.repeat(15),'6'],'000002'],'TXT de bajas con su causa y total');
 ok(bajados.at(-1).nombre.startsWith('DISPMAG_BAJAS_'),'archivo de bajas');

 filtro('MODIFICACIONES');eq([nombres(),fila('sube').children[5].textContent,fila('sube').children[6].textContent],[['sube'],'379.85','420.50'],'cambio de SDI con el importe anterior y el nuevo');
 eq([[...$('idse-persona').querySelectorAll('option')][1].textContent],['Todo el personal activo ('+(W.filter(w=>w.obra_id==='A'&&w.estatus==='ACTIVO'&&!w.eliminado).length-1)+')'],'todo el personal: sólo activos');
 pon('sube','fecha','2026-12-20');opcion('fecha','2026-12-16');
 const agregar=val=>{const s=$('idse-persona');for(const o of s.querySelectorAll('option'))o.toggleAttribute('selected',o.getAttribute('value')===val);Object.defineProperty(s,'value',{value:val,configurable:true});$('idse-agregar-ya').onclick();};
 const opt=[...$('idse-persona').querySelectorAll('option')].find(o=>o.textContent.startsWith('FIJO'));ok(![...$('idse-persona').querySelectorAll('option')].some(o=>/^(SUBE|BRUNO|MUTUO|DORA|PAPEL)/.test(o.textContent)),'para agregar: activas del centro que no están en la lista');
 agregar(opt.getAttribute('value'));eq([nombres(),botones()],[['sube','fijo'],['Descargar TXT (2)']],'se agrega a una persona con el SDI de su ficha');
 $('idse-txt').querySelector('button').onclick();eq((await txt()).slice(0,2).map(l=>[l.slice(103,109),l.slice(118,126),l.slice(131,133)]),[['042050','16122026','07'],['050000','16122026','07']],'TXT de salarios con la fecha para todas');
 pon('fijo','fecha','2026-05-01');eq(revision('fijo'),'Anterior a su ingreso del 04/05/2026','fecha anterior a su alta');pon('fijo','fecha','2026-11-01');pon('fijo','incluir',false);$('idse-quitar').onclick();eq(nombres(),['sube'],'quitar agregados');
 {const b=[...$('idse-persona').querySelectorAll('option')].find(o=>o.textContent.startsWith('BETO'));agregar(b.getAttribute('value'));const r=st.filas.find(x=>x.m.trabajador_id==='beto').datos;eq([r.registro,r.clave],['W1234567890','2'],'agregada con su registro patronal y su número');$('idse-quitar').onclick();}
agregar('*');eq([st.filas.length,texto('idse-pagina').includes('página 2 de 2'),nombres().length],[W.filter(w=>w.obra_id==='A'&&w.estatus==='ACTIVO'&&!w.eliminado).length,true,st.filas.length-100],'todo el personal activo, con páginas de 100');
 document.querySelector('[data-idse-pag="-1"]').onclick();ok(nombres().length===100,'página anterior');eq((r=>[r.fuera,r.datos.fecha,r.incluir])(st.filas.find(r=>r.m.trabajador_id==='fijo')),['','2026-12-16',true],'al volver a agregar no conserva lo editado antes');

 semana(38);eq([nombres(),st.op.fecha],[[],''],'los agregados y la fecha para todas son de su semana');
 semana(33);filtro('ALTAS');eq([st.filas.length,nombres().length,botones()],[120,100,['Descargar TXT (120)']],'otra semana (33): el TXT lleva todas las páginas');
 $('idse-txt').querySelector('button').onclick();eq([(await txt()).length,bajados.at(-1).nombre.endsWith('_2026_S33.txt')],[122,true],'120 altas, pie y fin de archivo');
 document.querySelector('[data-idse-pag="1"]').onclick();{const i=105,x=document.querySelector(`[data-idse-fila="${i}"] [data-idse-campo="incluir"]`);x.checked=false;$('idse-tabla').onchange({target:x});eq([st.filas.map((r,k)=>r.incluir?-1:k).filter(k=>k>=0),botones()],[[i],['Descargar TXT (119)']],'en la página 2 se desmarca a esa persona');}
 $('idse-tabla').onchange({target:{id:'idse-todas',checked:false,dataset:{}}});eq(botones(),['Descargar TXT [no]'],'desmarcar todas incluye las otras páginas');$('idse-tabla').onchange({target:{id:'idse-todas',checked:true,dataset:{}}});
 // Mismas fechas al cambiar de centro, también tras una carga interrumpida o fallida, o si un centro no las tiene.
 const ir=x=>$('idse-centro').onchange({target:{value:x}}),donde=()=>[st.obra.id,st.semana.numero,st.semana.desde];
 await ir('B');eq(donde(),['B',45,'2026-11-09'],'semana 33 de un centro = 45 del otro: mismas fechas');await ir('A');
 {const x=ir('J'),y=ir('B');await x;await y;eq(donde(),['B',45,'2026-11-09'],'dos cambios seguidos conservan las fechas');await ir('A');}
 fallo='documentos';await ir('B');fallo='';await $('idse-recargar').onclick();eq(donde(),['B',45,'2026-11-09'],'tras un fallo, Actualizar conserva las fechas');
 await ir('J');eq([donde(),texto('idse-avisos').includes('no tiene un periodo con las fechas que elegiste (09/11/2026)')],[['J',51,'2026-12-21'],true],'el centro no tiene esas fechas: se dice');
 await ir('A');eq([donde(),texto('idse-avisos').includes('no tiene un periodo')],[['A',33,'2026-11-09'],false],'al regresar vuelve la semana elegida');
 filtro('REINGRESOS');ok(!$('idse-excepciones').hidden&&texto('idse-excepciones').includes('SINFECHA'),'reingreso sin fecha: aparte, no se inventa');
 const exc=q=>{const tr=[...$('idse-excepciones').querySelectorAll('tbody tr')].find(x=>x.textContent.startsWith(q));tr.querySelector('[data-idse-exc]').onclick();},hayExc=q=>texto('idse-excepciones').includes(q);
 semana(38);exc('SINFECHA');semana(33);ok(!nombres().length&&hayExc('SINFECHA'),'agregado en otra semana: aquí se sigue ofreciendo');exc('SINFECHA');semana(38);eq(nombres(),[],'agregarlo aquí lo mueve de semana');semana(33);
 eq([nombres(),revision('sinfecha'),hayExc('SINFECHA')],[['sinfecha*'],'Falta la fecha',false],'se puede agregar, pero exige su fecha');
 pon('sinfecha','fecha','2026-12-14');eq(botones(),['Descargar TXT (1)'],'con fecha ya entra');filtro('ALTAS');ok(!nombres().includes('sinfecha*'),'el reingreso agregado no se mezcla con las altas');
 exc('TRANS');exc('CONSERVA');eq(st.filas.filter(r=>r.m.agregado).map(r=>[r.m.trabajador_id,r.datos.fecha,r.datos.sdi,r.entra]),[['trans','2026-10-05',379.85,true],['conserva','2026-12-22',379.85,true]],'transferencias: fecha de la transferencia y SDI de ese momento');

 semana(39);filtro('ALTAS_REINGRESOS');W.find(w=>w.id==='caro').primer_apellido='$`AUTOFOCUS ONFOCUS=X "><b>';
 await $('idse-centro').onchange({target:{value:'B'}});
 eq([st.obra.id,st.semana.numero,st.semana.desde,texto('idse-contexto'),nombres(),st.op.trabajador],['B',51,'2026-12-21','PLATINUM · Registro patronal Z1234567890',['dino*','mixta*','dora'],''],'otro centro sin salir: mismas fechas (su semana 51), sus personas y sus propios datos');
 bloqueado=true;opcion('trabajador','2');await $('idse-recargar').onclick();eq([st.op.trabajador,revision('mixta')],['2','Lista'],'sin almacenamiento, lo elegido dura la sesión; el acuse de su alta en otro centro no es de este reingreso');bloqueado=false;
 filtro('MODIFICACIONES');eq([nombres(),fila('otrafecha').children[5].textContent,revision('otrafecha')],[['otrafecha-'],'350.00','Hay un acuse del 10/12/2026 archivado después de este cambio: márcala sólo si es de otro'],'salario ya presentado con otra fecha');filtro('ALTAS_REINGRESOS');
 $('idse-txt').querySelector('button').onclick();eq([bajados.at(-1).nombre,(await txt())[0].slice(0,11)],['DISPMAG_ALTAS_REINGRESOS_Z1234567890_CENTRO_DOS_2026_S51.txt','Z1234567890'],'TXT del otro centro con su registro patronal');
 await $('idse-centro').onchange({target:{value:'J'}});eq([st.semana.numero,nombres()],[51,['jairo']],'centro JIRE con su periodo NOI');
 await $('idse-centro').onchange({target:{value:'A'}});eq([st.semana.numero,st.op.trabajador,st.op.guia,nombres().map(x=>x.replace(/^\$.*/,'caro'))],[39,'3','14400',['ana-','beto','rita*','caro','nueva']],'de regreso: misma semana y datos recordados; las marcas se revisan de nuevo');
 ok(!$('idse-tabla').querySelector('b,[onfocus],[autofocus]')&&[...$('idse-tabla').querySelectorAll('select')].some(x=>x.getAttribute('aria-label').includes('$`AUTOFOCUS')),'el nombre de una persona nunca se interpreta como HTML');W.find(w=>w.id==='caro').primer_apellido='CARO';
 // Respuesta tardía de un centro anterior: no pisa al elegido.
 let suelta;freno=new Promise(r=>{suelta=r;});const lenta=$('idse-centro').onchange({target:{value:'B'}});eq([botones(),texto('idse-tabla'),$('idse-semana').disabled],[['Descargar TXT [no]'],'',true],'mientras carga no queda nada del centro anterior');
 freno=null;await $('idse-centro').onchange({target:{value:'J'}});suelta();await lenta;eq([st.obra.id,nombres()],['J',['jairo']],'la respuesta tardía se descarta');
 soloTabla='documentos';freno=new Promise(r=>{suelta=r;});{const l=ir('A');await new Promise(r=>setImmediate(r));freno=null;soloTabla='';await ir('J');suelta();await l;eq([st.obra.id,nombres()],['J',['jairo']],'también si sólo faltaban los acuses');}
 fallo='documentos';await $('idse-recargar').onclick();eq([texto('idse-estado'),botones(),$('idse-recargar').disabled],['No se pudo consultar: sin conexión',['Descargar TXT [no]'],false],'sin poder leer los acuses no se ofrece el archivo');
 fallo='';await $('idse-recargar').onclick();eq(nombres(),['jairo'],'Actualizar lo recupera');
 v.closeModal();await X.abrir();eq(st.obra.id,'J','reabrir en el mismo centro conserva el elegido');await $('idse-centro').onchange({target:{value:'A'}});semana(33);vm.runInContext('OBRA=OBRAS[1]',v);await X.abrir();eq([st.obra.id,st.semana.numero],['B',51],'al cambiar de centro en la plataforma abre en ese centro y su semana vigente');
 // Año siguiente: la numeración sigue (54, 55…), y si falta un valor fiscal de 2027 se dice y se usa el último registrado.
 ok(st.semanas.some(x=>x.numero===54&&x.desde==='2027-01-11'&&x.ejercicio===2027),'la semana 54 del centro sigue disponible en 2027');
 vm.runInContext('OBRA=OBRAS[0]',v);await X.abrir();filtro('ALTAS');ok(!texto('idse-avisos').includes('Falta capturar'),'movimientos de 2026: sus valores están completos');
 semana(40);eq([nombres(),texto('idse-avisos').includes('Falta capturar el salario mínimo de 2027')],[['pend'],true],'alta de 2027 sin salario mínimo capturado: se avisa');
 vm.runInContext("FISC.valores.push({clave:'SM_GENERAL',desde:'2027-01-01',hasta:'2027-12-31',valor:400})",v);filtro('ALTAS');
 eq([texto('idse-avisos').includes('Falta capturar'),revision('pend').includes('SDI menor al mínimo de $419.72')],[false,true],'con el mínimo de 2027 capturado se revisa contra ése');
 // Con el registro de descargas: primero se anota y después se entrega; si no se pudo anotar, no se descarga.
 {const antes=bajados.length,anotadas=[];let puede=true;v.registrarDescarga=async(n,o)=>{anotadas.push([n,o.renglones,plano(o.contiene),bajados.length-antes]);if(!puede)throw Error('sin registro');return true;};
  await $('idse-txt').querySelector('button').onclick();eq([anotadas[0],bajados.length-antes],[[bajados.at(-1).nombre,1,['NSS','CURP','SUELDOS'],0],1],'la descarga se anota antes de entregarla');
  puede=false;await $('idse-txt').querySelector('button').onclick();eq([anotadas.length,bajados.length-antes],[2,1],'sin registro no hay descarga');delete v.registrarDescarga;}
 // Anticipación de un día hábil: no cuentan sábado, domingo ni descanso obligatorio.
 v.PLATINUM_JORNADA={descansosObligatorios:()=>[{fecha:'2026-12-25'}]};eq(['2026-12-23','2026-12-24','2026-12-26'].map(X.diaHabilSiguiente),['2026-12-24','2026-12-28','2026-12-28'],'día hábil siguiente');
 ok(lecturas.every(t=>t in T),'sólo lee fichas, historial y acuses');
 ok(!/\.(insert|update|upsert|delete)\(|\.rpc\(/.test(nucleo+fuente),'los módulos no escriben ni invocan RPC');
 ok(!/XLSX|\.xlsx/.test(fuente),'no genera Excel');
 const plantilla=fs.readFileSync('frontend/index.template.html','utf8');ok(!plantilla.includes('PLATINUM_IDSE.abrir()')&&!/Altas y bajas para IDSE/.test(plantilla),'el Excel anterior ya no está en el menú');
 console.log('PASS DISPMAG para IDSE: '+comprobaciones+' comprobaciones · registros de 168 posiciones, pie, codificación, revisión, acuses, centro, semana, reingresos, agregados y descarga. Sin red ni escrituras.');
})().catch(e=>{console.error(e);process.exit(1);});
