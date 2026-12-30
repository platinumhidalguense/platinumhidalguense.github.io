/* DE QUÉ PERIODO Y CENTRO ES UN ARCHIVO DE NOI. Lee sólo lo que el archivo dice de sí mismo (renglones anteriores a los
   encabezados y nombre del archivo). Si no trae esos datos no se afirma nada: el aviso sale únicamente cuando contradicen lo
   que está abierto en pantalla. Nunca bloquea: quien captura confirma. */
function noiTextoPlano(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[_\s]+/g,' ').trim();}
/* filas: renglones previos a los encabezados (matriz) o texto; nombre: nombre del archivo; obras: [{id,nombre}] */
function contextoArchivoNOI({filas='',nombre='',obras=[]}={}){
  const lineas=(Array.isArray(filas)?filas.map(r=>(Array.isArray(r)?r:[r]).map(v=>v instanceof Date?v.toISOString().slice(0,10).split('-').reverse().join('/'):v).join(' ')):String(filas??'').split('\n')).map(noiTextoPlano),
    cabeza=lineas.join(' '),archivo=noiTextoPlano(String(nombre||'').replace(/\.[a-z0-9]{2,5}$/i,'')),todo=cabeza+' | '+archivo;
  const iso=(d,m,a)=>{const y=Number(a)<100?2000+Number(a):Number(a),f=new Date(Date.UTC(y,m-1,d));return f.getUTCMonth()===m-1&&f.getUTCDate()===Number(d)?f.toISOString().slice(0,10):'';};
  /* NOI escribe el mes con número, completo o abreviado: «Del 03/Nov/25 al 09/Nov/25», «Del 21 al 27 de diciembre de 2026». */
  const MESES='ENEFEBMARABRMAYJUNJULAGOSEPOCTNOVDIC',MES='(?:ENE(?:RO)?|FEB(?:RERO)?|MAR(?:ZO)?|ABR(?:IL)?|MAY(?:O)?|JUN(?:IO)?|JUL(?:IO)?|AGO(?:STO)?|SEP(?:T|TIEMBRE)?|OCT(?:UBRE)?|NOV(?:IEMBRE)?|DIC(?:IEMBRE)?)',
    mes=v=>Number(v)||MESES.indexOf(String(v).slice(0,3))/3+1,FECHA=`(\\d{1,2})[\\/\\-.](\\d{1,2}|${MES}\\.?)[\\/\\-.](\\d{4}|\\d{2})`;
  let desde='',hasta='';
  const n=new RegExp(`\\b(?:DEL?:?|SEM(?:ANA)?\\.?)\\s+${FECHA}\\s+(?:AL?|HASTA(?: EL)?)\\s+${FECHA}\\b`).exec(todo);
  if(n){desde=iso(n[1],mes(n[2]),n[3]);hasta=iso(n[4],mes(n[5]),n[6]);}
  else{
    const t=new RegExp(`\\b(?:DEL?:?|SEM(?:ANA)?\\.?)\\s+(\\d{1,2})[°º]?(?:\\s+(?:DE\\s+)?(${MES})\\.?)?(?:\\s+(?:DEL?\\s+)?(\\d{4}))?\\s+AL?\\s+(\\d{1,2})\\s+(?:DE\\s+)?(${MES})\\.?\\s+(?:DEL?\\s+)?(\\d{4})\\b`).exec(todo);
    if(t){const m2=mes(t[5]),m1=t[2]?mes(t[2]):m2;hasta=iso(t[4],m2,t[6]);desde=iso(t[1],m1,t[3]||(m1>m2?Number(t[6])-1:t[6]));}
  }
  if(!desde||!hasta||desde>hasta)desde=hasta='';
  // «SEMANA 21 AL 27 DE DICIEMBRE» o «SEMANA 5 ENERO» traen el día, no el número de la semana.
  const dia=new RegExp(`^\\s*(?:(?:AL?|-)\\s*\\d{1,2}(?!\\d)|(?:DE\\s+)?${MES}\\b)`);
  const semanas=[...new Set([...todo.matchAll(/\bSEM(?:ANA)?\.?\s*:?\s*(?:N(?:O|UM|UMERO)?\.?\s*|NOI\s*|#\s*)?(\d{1,2})(?![\d\/\-.]\d|\d)/g)].filter(x=>Number(x[1])>31||!dia.test(todo.slice(x.index+x[0].length))).map(x=>Number(x[1])).filter(x=>x>0))];
  // El año de una tarifa, una tabla o la versión del programa no es el del periodo.
  const anios=[...new Set([...[...lineas.filter(l=>!/\b(?:TARIFAS?|TABLAS?|COPYRIGHT|VERSION|ASPEL)\b|©|\(C\)/.test(l)),archivo].join(' | ').matchAll(/(?<!\d)(20[2-4]\d)(?!\d)/g)].map(x=>Number(x[1])))];
  // Un nombre contenido en otro («San Cristóbal» en «Jardines de San Cristóbal») sólo cuenta si aparece por su cuenta.
  let resto=' '+todo.replace(/[^A-Z0-9Ñ]+/g,' ')+' ';const centros=[];
  for(const o of [...obras].map(o=>({id:o.id,nombre:o.nombre,t:noiTextoPlano(o.nombre).replace(/[^A-Z0-9Ñ]+/g,' ').trim()})).filter(o=>o.t.length>3).sort((a,b)=>b.t.length-a.t.length))
    if(resto.includes(' '+o.t+' ')){centros.push({id:o.id,nombre:o.nombre});resto=resto.split(' '+o.t+' ').join(' · ');}
  return {desde,hasta,semanas,anios,centros};
}
/* Motivos, en palabras, por los que el archivo no parece ser del periodo o centro abiertos. [] = nada que lo contradiga.
   esperado: {desde,hasta,numeros:[números con que se conoce el periodo],obraId,obraNombre,ejercicio} */
function contradiccionesNOI(ctx,{desde='',hasta='',numeros=[],obraId=null,obraNombre='',ejercicio=null,propios=[]}={}){
  const f=v=>String(v).split('-').reverse().join('/'),m=[];
  // propios: días de quienes no siguen al centro en esta nómina. Entonces el archivo debe ser de uno de esos rangos exactos.
  if(ctx.desde&&desde&&hasta){if(propios.length?![{desde,hasta},...propios].some(p=>p.desde===ctx.desde&&p.hasta===ctx.hasta):ctx.hasta<desde||ctx.desde>hasta)m.push(`el archivo dice del ${f(ctx.desde)} al ${f(ctx.hasta)}, y aquí se trabaja del ${f(desde)} al ${f(hasta)}`);}
  else if(ctx.semanas.length&&numeros.length&&!ctx.semanas.some(s=>numeros.map(Number).includes(s)))m.push(`el archivo dice semana ${ctx.semanas.join(' y ')}, y aquí se trabaja la ${numeros[0]}`);
  else if(ctx.anios.length&&(ejercicio||desde&&hasta)){const ok=ejercicio?[Number(ejercicio)]:[...propios.map(p=>Number(p.hasta.slice(0,4))),Number(desde.slice(0,4)),Number(hasta.slice(0,4))];if(!ctx.anios.some(a=>ok.includes(a)))m.push(`el archivo dice ${ctx.anios.join(' y ')}, y aquí se trabaja ${ok[ok.length-1]}`);}
  if(obraId&&ctx.centros.length&&!ctx.centros.some(c=>c.id===obraId))m.push(`el archivo dice ${ctx.centros.map(c=>c.nombre).join(' y ')}, y aquí está abierto ${obraNombre||'otro centro'}`);
  return m;
}
