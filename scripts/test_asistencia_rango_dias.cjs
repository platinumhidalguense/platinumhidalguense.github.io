// Listas de asistencia: las columnas de firma siguen el rango elegido (datos ficticios).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style');
const src=fs.readFileSync('frontend/modulos/22-asistencia-directorio.js','utf8'),excel=fs.readFileSync('frontend/modulos/07-exportacion-corporativa.js','utf8');
const box={XLSX,Date,Math,String,Number,Array,Object,fullName:w=>w.nombres};vm.createContext(box);
vm.runInContext(excel.slice(0,excel.indexOf('function dlPlain')),box);
const piezas=acorn.parse(src,{ecmaVersion:'latest'}).body.filter(n=>n.type==='FunctionDeclaration'&&['asAncho','asDiasRango','asDias','asSheet','asLeyendaJornada'].includes(n.id.name)||n.type==='VariableDeclaration'&&n.declarations[0].id.name==='AS');
vm.runInContext(piezas.map(n=>src.slice(n.start,n.end)).join('\n'),box);
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const encabezado=(d1,d2)=>{const ws=box.asSheet([{no_trab:1,nombres:'PERSONA FICTICIA',nss:'00000000000'}],{obra:'O',periodo:'P',d1,d2,h1:'8:00',h2:'17:00',h3:'9:00',h4:'13:00'},false);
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
// Hoja de nuevo ingreso con el mismo rango.
const nb=XLSX.utils.sheet_to_json(box.asSheet([],{obra:'O',periodo:'P',d1:'2026-11-17',d2:'2026-11-21',h1:'8:00',h2:'17:00',h3:'9:00',h4:'13:00'},true),{header:1,defval:''});
eq(nb[4].slice(2).filter(Boolean)[0],'MARTES\n17/NOV','nuevo ingreso con el mismo rango');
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
