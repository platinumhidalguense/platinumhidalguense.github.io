// Listas de asistencia: las columnas de firma siguen el rango elegido (datos ficticios).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style');
const src=fs.readFileSync('frontend/modulos/22-asistencia-directorio.js','utf8'),excel=fs.readFileSync('frontend/modulos/07-exportacion-corporativa.js','utf8');
const box={XLSX,Date,Math,String,Number,Array,Object,fullName:w=>w.nombres};vm.createContext(box);
vm.runInContext(excel.slice(0,excel.indexOf('function dlPlain')),box);
const piezas=acorn.parse(src,{ecmaVersion:'latest'}).body.filter(n=>n.type==='FunctionDeclaration'&&['asAncho','asIso','asDiasRango','asDias','asSheet','asLeyendaJornada','asDiaCorto','asNoLaborable','asLetraQueCabe'].includes(n.id.name)||n.type==='VariableDeclaration'&&n.declarations[0].id.name==='AS');
vm.runInContext(piezas.map(n=>src.slice(n.start,n.end)).join('\n'),box);
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const encabezado=(d1,d2,excluir)=>{const ws=box.asSheet([{no_trab:1,nombres:'PERSONA FICTICIA',nss:'00000000000'}],{obra:'O',periodo:'P',d1,d2,excluir,h1:'8:00',h2:'17:00',h3:'9:00',h4:'13:00'},false);
 const r=XLSX.utils.sheet_to_json(ws,{header:1,defval:''});return {dias:r[4].slice(3).filter(Boolean),horas:r[6].slice(3),cols:ws['!cols'].length,merges:ws['!merges'].filter(m=>m.s.r===4&&m.s.c>=3).length};};
// Martes 17 a sábado 21 de noviembre de 2026: cinco días, empieza en MARTES.
let h=encabezado('2026-11-17','2026-11-21');
eq(h.dias,['MARTES\n17/NOV','MIÉ.\n18/NOV','JUEVES\n19/NOV','VIERNES\n20/NOV','SÁBADO\n21/NOV'],'columnas sólo de martes a sábado');
eq([h.cols,h.merges],[3+10,5],'diez columnas de firma, sin lunes');
eq(h.horas,['8:00','17:00','8:00','17:00','8:00','17:00','8:00','17:00','9:00','13:00'],'horario de sábado en su columna');
// Semana completa: igual que antes (lunes a sábado, 12 columnas; el domingo nunca tuvo columna).
h=encabezado('2026-11-16','2026-11-22');
eq(h.dias,['LUNES\n16/NOV','MARTES\n17/NOV','MIÉ.\n18/NOV','JUEVES\n19/NOV','VIERNES\n20/NOV','SÁBADO\n21/NOV'],'semana completa sin cambios');
eq([h.cols,h.horas.slice(-2)],[15,['9:00','13:00']],'formato de semana completa intacto');
// Lunes a miércoles: tres días.
h=encabezado('2026-11-16','2026-11-18');eq([h.dias.length,h.cols],[3,9],'rango corto');
// Sólo domingo: ningún día de firma.
eq(box.asDiasRango('2026-11-22','2026-11-22').length,0,'domingo no genera columna');
eq(box.asDiasRango('2026-12-21','2027-01-03').length,6,'un rango de dos semanas nunca pasa de las seis columnas de la hoja');
// Hoja de nuevo ingreso con el mismo rango.
const nb=XLSX.utils.sheet_to_json(box.asSheet([],{obra:'O',periodo:'P',d1:'2026-11-17',d2:'2026-11-21',h1:'8:00',h2:'17:00',h3:'9:00',h4:'13:00'},true),{header:1,defval:''});
eq(nb[4].slice(2).filter(Boolean)[0],'MARTES\n17/NOV','nuevo ingreso con el mismo rango');
// Días excluidos (2026-12-19): semana del 21 al 27 de diciembre sin el viernes 25 (descanso obligatorio).
h=encabezado('2026-12-21','2026-12-27',['2026-12-25']);
eq(h.dias,['LUNES\n21/DIC','MARTES\n22/DIC','MIÉ.\n23/DIC','JUEVES\n24/DIC','SÁBADO\n26/DIC'],'sin la columna del viernes 25');
eq([h.cols,h.merges],[3+10,5],'diez columnas de firma');
eq(h.horas,['8:00','17:00','8:00','17:00','8:00','17:00','8:00','17:00','9:00','13:00'],'el sábado conserva su horario');
// Una fecha fuera del rango o en domingo no quita nada; sin exclusiones queda igual que antes.
eq(encabezado('2026-12-21','2026-12-27',['2026-12-27','2026-12-31','2026-12-18']).dias.length,6,'domingo o fechas ajenas no cambian la hoja');
eq(encabezado('2026-12-21','2026-12-27',[]).dias,encabezado('2026-12-21','2026-12-27').dias,'lista vacía = sin exclusiones');
// Varios días excluidos y todos excluidos.
eq(encabezado('2026-12-21','2026-12-27',['2026-12-25','2026-12-21']).dias,['MARTES\n22/DIC','MIÉ.\n23/DIC','JUEVES\n24/DIC','SÁBADO\n26/DIC'],'dos días fuera');
eq(box.asDiasRango('2026-12-21','2026-12-27',['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26']).length,0,'todo excluido: ningún día');
// Hoja de nuevo ingreso con la misma exclusión.
const nbx=XLSX.utils.sheet_to_json(box.asSheet([],{obra:'O',periodo:'P',d1:'2026-12-21',d2:'2026-12-27',excluir:['2026-12-25'],h1:'8:00',h2:'17:00',h3:'9:00',h4:'13:00'},true),{header:1,defval:''});
eq(nbx[4].slice(2).filter(Boolean),['LUNES\n21/DIC','MARTES\n22/DIC','MIÉ.\n23/DIC','JUEVES\n24/DIC','SÁBADO\n26/DIC'],'nuevo ingreso también sin el viernes');
// El ancho sobrante se reparte entre las firmas que quedan: cabe en carta horizontal igual que la semana completa.
{const anchos=ex=>box.asSheet([{no_trab:1,nombres:'PERSONA FICTICIA',nss:'00000000000'}],{obra:'O',periodo:'P',d1:'2026-12-21',d2:'2026-12-27',excluir:ex,h1:'8:00',h2:'17:00',h3:'9:00',h4:'13:00'},false)['!cols'].map(c=>c.wch);
 const a5=anchos(['2026-12-25']),a6=anchos([]),suma=xs=>xs.reduce((s,x)=>s+x,0);
 if(!(suma(a5)<=117.5&&suma(a6)<=117.5))throw Error('Ancho excedido: '+suma(a5)+' / '+suma(a6));n++;
 if(!(a5[3]>a6[3]))throw Error('Las firmas no se ensancharon');n++;}
eq(box.asNoLaborable(['2026-12-25']),'NO LABORABLE: VIE 25/DIC','texto del encabezado');
eq(box.asNoLaborable(['2026-12-26','2026-12-21']),'NO LABORABLE: LUN 21/DIC, SÁB 26/DIC','ordenados por fecha');
eq([box.asNoLaborable([]),box.asNoLaborable(null)],['',''],'sin exclusiones no agrega texto');
// PERÍODO: a 12 pt mientras quepa; con «NO LABORABLE» largo baja la letra sólo de ese renglón (no se corta).
// Comprobación independiente con el modelo de Excel: SheetJS guarda cada columna como wch+0.832; Excel la pinta de
// trunc((ancho+0.0703)·7) px (ECMA-376, Calibri 11) y deja ~6 px de relleno; Calibri negrita en mayúsculas mide
// ~7.42 px por carácter a 12 pt (medido con Carlito sobre «…NOVIEMBRE…»); aquí se exige caber con 7.45.
{const LARGO='NOMBRE FICTICIO DE PRUEBA BASTANTE LARGO';   // columna de nombre al máximo (24)
 const per=(periodo,blanco,ex,{d1='2026-12-21',d2='2026-12-27',nombre='PERSONA FICTICIA'}={})=>{
  const ws=box.asSheet(blanco?[]:[{no_trab:1,nombres:nombre,nss:'00000000000'}],{obra:'O',periodo,d1,d2,excluir:ex,h1:'8:00',h2:'17:00',h3:'9:00',h4:'13:00'},blanco);
  const cols=Array.from(ws['!cols'],c=>c.wch),px=cols.slice(2).reduce((a,w)=>a+Math.floor((w+0.832+0.0703)*7),0)-6;
  return {sz:ws[XLSX.utils.encode_cell({r:2,c:2})].s.font.sz,etq:ws[XLSX.utils.encode_cell({r:2,c:0})].s.font.sz,px,cols};};
 const cabe=(x,t,m)=>{if(!(x.sz>=8&&x.sz<=12&&t.length*7.45*x.sz/12<=x.px))throw Error('No cabe: '+m+' '+JSON.stringify({sz:x.sz,px:x.px,texto:t.length*7.45*x.sz/12}));n++;
  eq(x.etq,12,'la etiqueta PERÍODO conserva su tamaño ('+m+')');};
 const normal='DEL 21 DE DICIEMBRE AL 27 DE DICIEMBRE DEL 2026   |   SEMANA 39',uno=normal+'   |   NO LABORABLE: VIE 25/DIC',dos=normal+'   |   NO LABORABLE: JUE 24/DIC, VIE 25/DIC';
 // Sin días excluidos: 12 pt como siempre en ambos tipos de hoja, también con el nombre al máximo y meses largos.
 const sep='DEL 28 DE SEPTIEMBRE AL 4 DE OCTUBRE DEL 2026   |   SEMANA 40';
 eq([per(normal,false).sz,per(normal,true).sz,per(normal,false,[],{nombre:LARGO}).sz,per(sep,true,[],{d1:'2026-09-28',d2:'2026-10-04'}).sz,per(sep,false,[],{d1:'2026-09-28',d2:'2026-10-04',nombre:LARGO}).sz],[12,12,12,12,12],'sin días excluidos, 12 pt como siempre');
 eq(per(normal,false,[],{nombre:LARGO}).cols.slice(0,3),[5,24,12],'caso de revisión: nombre al máximo (5/24/12)');
 // Caso de la revisión adversarial: semana del 16 de noviembre (descanso obligatorio) con nombre largo: antes 12 pt y se cortaba.
 const nov='DEL 16 DE NOVIEMBRE AL 22 DE NOVIEMBRE DEL 2026   |   SEMANA 46   |   NO LABORABLE: LUN 16/NOV';
 const nov1=per(nov,false,['2026-11-16'],{d1:'2026-11-16',d2:'2026-11-22',nombre:LARGO});
 if(!(nov1.sz<12))throw Error('NOV con nombre largo debía bajar de 12 pt: '+nov1.sz);n++;
 const mar='DEL 16 DE MARZO AL 22 DE MARZO DEL 2026   |   SEMANA 12   |   NO LABORABLE: LUN 16/MAR';
 for(const [x,t,m] of [
  [per(uno,false,['2026-12-25']),uno,'cuadrilla, VIE 25/DIC'],
  [per(uno,false,['2026-12-25'],{nombre:LARGO}),uno,'cuadrilla con nombre largo, VIE 25/DIC'],
  [per(uno,true,['2026-12-25']),uno,'nuevo ingreso, VIE 25/DIC'],
  [per(dos,true,['2026-12-24','2026-12-25']),dos,'nuevo ingreso, dos días'],
  [per(dos,false,['2026-12-24','2026-12-25'],{nombre:LARGO}),dos,'cuadrilla con nombre largo, dos días'],
  [nov1,nov,'cuadrilla con nombre largo, LUN 16/NOV'],
  [per(nov,true,['2026-11-16'],{d1:'2026-11-16',d2:'2026-11-22'}),nov,'nuevo ingreso, LUN 16/NOV'],
  [per(mar,true,['2026-03-16'],{d1:'2026-03-16',d2:'2026-03-22'}),mar,'nuevo ingreso, LUN 16/MAR'],
  [per(mar,false,['2026-03-16'],{d1:'2026-03-16',d2:'2026-03-22',nombre:LARGO}),mar,'cuadrilla con nombre largo, LUN 16/MAR']])cabe(x,t,m);
 eq([box.asLetraQueCabe('',[10],12),box.asLetraQueCabe('X'.repeat(500),[10],12),box.asLetraQueCabe('ABC',10,12),box.asLetraQueCabe('ABC',[],12)],[12,8,12,12],'vacío o sin columnas = máximo; nunca menos de 8 pt; acepta un ancho suelto');}
// Leyenda de la hora de comida al pie de cada hoja (comprobación de 8 horas ante el IMSS).
const pie=(grupo,blanco,h={})=>{const ws=box.asSheet(grupo,{obra:'O',periodo:'P',d1:'2026-11-16',d2:'2026-11-22',h1:'8:00',h2:'17:00',h3:'9:00',h4:'13:00',hoja:3,...h},blanco);
 const r=XLSX.utils.sheet_to_json(ws,{header:1,defval:''}),u=r.length-1,cols=ws['!cols'].length;
 return {texto:r[u][0],penultima:r[u-1][0],total:r[u-2][0],alto:ws['!rows'][u].hpt,combinada:ws['!merges'].some(m=>m.s.r===u&&m.s.c===0&&m.e.r===u&&m.e.c===cols-1),
  estilo:ws[XLSX.utils.encode_cell({r:u,c:0})].s,filas:r.length,altoTotal:ws['!rows'].reduce((s,x)=>s+x.hpt,0)};};
const once=Array.from({length:11},(_,i)=>({no_trab:i+1,nombres:'PERSONA '+(i+1),nss:'0000000000'+i}));
let L=pie(once,false);
eq(L.texto,'Horario de labores de lunes a viernes: 8:00 a 17:00 h. De 13:00 a 14:00 h el personal dispone de una hora para la toma de alimentos, que no forma parte de la jornada efectiva de 8 horas diarias.','leyenda corporativa: comida de 13:00 a 14:00 fuera de la jornada efectiva de 8 horas');
eq([L.penultima,L.total],['HOJA 3','TOTAL DE TRABAJADORES: 11'],'la leyenda va debajo del número de hoja; total y hoja sin cambios');
eq([L.combinada,L.alto,L.estilo.font.sz,L.estilo.font.italic,L.estilo.alignment.horizontal],[true,12,8,true,'center'],'renglón a todo lo ancho, 12 pt, letra de 8 puntos centrada');
eq(L.filas,7+11+3,'once firmas + total + hoja + leyenda');
// Cabe en el espacio en blanco del pie: carta horizontal (612 pt) − márgenes 0.95" y 0.2" = 529.2 pt útiles.
for(const k of [1,4,6,7,8,9,10,11]){const x=pie(once.slice(0,k),false);if(!(x.altoTotal<=529.2))throw Error('No cabe con '+k+' personas: '+x.altoTotal);n++;}
const nb2=pie([],true);eq([nb2.texto.includes('13:00 a 14:00'),nb2.penultima,nb2.combinada],[true,'HOJA 3',true],'la hoja de nuevo ingreso también lleva la leyenda');
if(!(nb2.altoTotal<=529.2))throw Error('Nuevo ingreso no cabe');n++;
eq(pie(once,false,{h1:'7:00',h2:'16:00'}).texto.endsWith('jornada efectiva de 8 horas diarias.'),true,'calcula las horas con el horario capturado');
eq(pie(once,false,{h1:'7:00',h2:'17:00'}).texto.endsWith('jornada efectiva de 9 horas diarias.'),true,'otro horario: 10 h menos la comida');
eq(pie(once,false,{h1:'6:00',h2:'12:00'}).texto.endsWith('que no forma parte de la jornada efectiva de trabajo.'),true,'si la comida no cae en el horario, no inventa horas');
console.log(`OK test_asistencia_rango_dias: ${n} comprobaciones`);
