// Lectores de contenido para la función de Drive (17/12/2026). Las bibliotecas se inyectan para usar las mismas reglas
// en el servidor (Deno) y en las pruebas (Node). Sin red ni escrituras.
// - PDF: texto por página y líneas con coordenadas (módulo 68, PLATINUM_CAMPOS_RECIBO.lineas); documentos largos: primeras 30 y últimas
//   10 páginas (el encabezado y los totales impresos), porque el servidor limita el procesador a 2 segundos por invocación.
// - Hojas: primeras 10 hojas y 2000 filas. En XLSX sheetRows evita cargar libros enormes; el formato 97-2003 (XLS) se recorre completo
//   aunque se pidan pocas filas, por eso tiene su propio límite de tamaño.
// - Word: texto de word/document.xml, sin macros ni objetos incrustados.
// - Word, Excel y los paquetes de la emisión del IMSS son ZIP: antes de descomprimir se leen los tamaños declarados en el directorio central y se rechazan
//   los que excedan los límites (un archivo pequeño puede inflarse a cientos de MB y tumbar la lectura). Como ese tamaño lo declara el
//   propio archivo, la descompresión de Word y de los paquetes se corta en cuanto rebasa lo declarado.
export const MAX_PAGINAS=40,PAGINAS_FINALES=10;
export const MAX_ZIP_TOTAL=64_000_000,MAX_ZIP_ENTRADA=40_000_000,MAX_WORD_XML=8_000_000;
export const MAX_XLS=6_000_000;
export const MAX_ZIP_PIEZAS=20,MAX_ZIP_PIEZA=8_000_000,MAX_ZIP_LEIDO=24_000_000;
// Error de contenido que no mejora con reintentos: el archivo queda «no legible» con su motivo.
export class ErrorLectura extends Error{constructor(m){super(m);this.definitivo=true;}}
// Tamaños descomprimidos declarados por el ZIP (directorio central). ZIP64 o estructura dañada: no se procesa.
export function tamanosZip(bytes){
 const u=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),v=new DataView(u.buffer,u.byteOffset,u.byteLength);
 let fin=-1;for(let i=u.length-22;i>=Math.max(0,u.length-22-65535);i--)if(v.getUint32(i,true)===0x06054b50){fin=i;break;}
 if(fin<0)throw new ErrorLectura('Archivo comprimido dañado (sin directorio ZIP)');
 const n=v.getUint16(fin+10,true),tam=v.getUint32(fin+12,true),ini=v.getUint32(fin+16,true);
 if(n===0xffff||tam===0xffffffff||ini===0xffffffff||ini+tam>u.length)throw new ErrorLectura('Archivo comprimido con estructura ZIP no admitida');
 const entradas=new Map();let total=0,p=ini;
 for(let k=0;k<n;k++){
  if(p+46>u.length||v.getUint32(p,true)!==0x02014b50)throw new ErrorLectura('Archivo comprimido dañado (directorio ZIP)');
  const sin=v.getUint32(p+24,true),ln=v.getUint16(p+28,true),le=v.getUint16(p+30,true),lc=v.getUint16(p+32,true);
  if(sin===0xffffffff)throw new ErrorLectura('Archivo comprimido con estructura ZIP no admitida');
  const nombre=new TextDecoder().decode(u.subarray(p+46,p+46+ln));
  entradas.set(nombre,sin);total+=sin;p+=46+ln+le+lc;
 }
 return {total,entradas};
}
function revisarZip(bytes,{clave=null,maxClave=MAX_ZIP_ENTRADA}={}){
 const z=tamanosZip(bytes);
 if(z.total>MAX_ZIP_TOTAL)throw new ErrorLectura('El archivo descomprimido excede el límite de lectura ('+Math.round(MAX_ZIP_TOTAL/1e6)+' MB)');
 for(const [k,t] of z.entradas)if(t>(k===clave?maxClave:MAX_ZIP_ENTRADA))throw new ErrorLectura('Una parte del archivo excede el límite de lectura al descomprimir');
 return z;
}
export function crearLectoresContenido({getDocumentProxy,XLSX,JSZip,contexto}){
 // Contenido dañado o protegido: no mejora con reintentos. Cualquier otra falla (red, memoria) sí se reintenta.
 const DANADO=/invalid pdf|password|encrypted|corrupt|xref|formaterror|missing pdf|bad (compressed|crc)|end of central directory|unsupported (zip|zip method)|can't find|mismatch/i;
 const definitivo=(e,m)=>e?.definitivo?e:DANADO.test(String(e?.name||'')+' '+String(e?.message||''))?new ErrorLectura(m):e;
 // Descomprime una pieza por partes y se detiene al rebasar el tope (el tamaño declarado puede ser falso).
 const inflar=(f,tope)=>new Promise((ok,no)=>{
  const partes=[];let n=0,fin=false;const s=f.internalStream('uint8array');
  s.on('data',b=>{if(fin)return;n+=b.length;if(n>tope){fin=true;s.pause();partes.length=0;no(new ErrorLectura('El contenido comprimido no coincide con el tamaño que declara'));return;}partes.push(b);})
   .on('error',e=>{if(!fin){fin=true;no(definitivo(e,'Archivo comprimido dañado o protegido con contraseña'));}})
   .on('end',()=>{if(fin)return;fin=true;const u=new Uint8Array(n);let p=0;for(const b of partes){u.set(b,p);p+=b.length;}ok(u);}).resume();});
 const abrirZip=async bytes=>{try{return await JSZip.loadAsync(bytes);}catch(e){throw definitivo(e,'Archivo comprimido dañado o protegido con contraseña');}};
 async function leerPdf(bytes,{maxPaginas=MAX_PAGINAS}={}){
  let pdf;try{pdf=await getDocumentProxy(new Uint8Array(bytes));}catch(e){throw definitivo(e,'PDF dañado o protegido con contraseña');}
  try{
   const paginas=[];
   const n=pdf.numPages,larga=n>maxPaginas,finales=Math.min(PAGINAS_FINALES,Math.floor(maxPaginas/4));
   for(let i=1;i<=n;i++){
    if(larga&&i===maxPaginas-finales+1){if(!finales)break;i=n-finales+1;}
    const items=(await (await pdf.getPage(i)).getTextContent()).items||[];
    paginas.push({numero:i,texto:items.map(x=>x.str||'').join(' '),lineas:contexto.lineas(items,i)});
   }
   return {paginas,total:n,truncado:larga};
  }finally{try{await pdf.destroy?.();}catch{/* sin efecto */}}
 }
 async function leerHoja(bytes,mime){
  const csv=/csv/.test(mime||'');
  if(!csv&&bytes.byteLength>=4&&bytes[0]===0x50&&bytes[1]===0x4b)revisarZip(bytes);
  if(bytes.byteLength>MAX_XLS&&bytes[0]===0xd0&&bytes[1]===0xcf&&bytes[2]===0x11&&bytes[3]===0xe0)throw new ErrorLectura('El Excel 97-2003 excede el límite de lectura ('+Math.round(MAX_XLS/1e6)+' MB): guárdalo como XLSX');
  let libro;
  try{libro=csv?XLSX.read(new TextDecoder().decode(bytes).slice(0,20_000_000),{type:'string',sheetRows:2000})
   :XLSX.read(bytes,{type:'array',sheetRows:2000,cellFormula:false,cellHTML:false,bookVBA:false});
  }catch(e){throw e instanceof RangeError?e:new ErrorLectura('Hoja de cálculo dañada o protegida con contraseña');}
  // sheetRows recorta la hoja y deja el rango original en «!fullref»: así se sabe que la lectura fue parcial.
  const hojas=libro.SheetNames.slice(0,10).map(n=>{const ws=libro.Sheets[n]||{};
   return {nombre:n,filas:XLSX.utils.sheet_to_json(ws,{header:1,raw:false,blankrows:false}),truncado:!!ws['!fullref']&&ws['!fullref']!==ws['!ref']};});
  hojas.total_hojas=libro.SheetNames.length;
  return hojas;
 }
 async function leerDocx(bytes){
  revisarZip(bytes,{clave:'word/document.xml',maxClave:MAX_WORD_XML});
  const zip=await abrirZip(bytes);
  const doc=zip.file('word/document.xml');
  if(!doc)return '';
  const xml=new TextDecoder().decode(await inflar(doc,MAX_WORD_XML));
  return xml.replace(/<\/w:p>/g,'\n').replace(/<w:tab\/>/g,' ').replace(/<[^>]+>/g,'')
   .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
 }
 // Paquetes ZIP (emisión del IMSS): se abren sólo las piezas con lector, con los mismos límites; un ZIP dentro de otro no se abre.
 // Cada pieza se descomprime cuando se va a leer: el clasificador decide cuántas caben en la pasada.
 async function leerZip(bytes){
  const z=revisarZip(bytes),nombres=[...z.entradas.keys()].filter(n=>!n.endsWith('/')),zip=await abrirZip(bytes),piezas=[];
  const legibles=nombres.filter(n=>/\.(txt|sua|log|pdf|xlsx?)$/i.test(n)&&z.entradas.get(n)>0&&z.entradas.get(n)<=MAX_ZIP_PIEZA);
  let suma=0;
  for(const n of legibles.slice(0,MAX_ZIP_PIEZAS)){
   const f=zip.file(n);if(!f||suma+z.entradas.get(n)>MAX_ZIP_LEIDO)continue;
   const declara=z.entradas.get(n);suma+=declara;
   piezas.push({nombre:n,tamano:declara,leer:()=>inflar(f,declara)});
  }
  return {piezas,total:nombres.length,omitidas:nombres.filter(n=>z.entradas.get(n)>0).length-piezas.length};
 }
 return Object.freeze({leerPdf,leerHoja,leerDocx,leerZip});
}
