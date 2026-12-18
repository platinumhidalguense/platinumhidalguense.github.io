// Lectores de contenido para la función de Drive (17/12/2026). Las bibliotecas se inyectan para usar las mismas reglas
// en el servidor (Deno) y en las pruebas (Node). Sin red ni escrituras.
// - PDF: texto por página y líneas con coordenadas (módulo 68, PLATINUM_CAMPOS_RECIBO.lineas); máximo 80 páginas.
// - Hojas: primeras 10 hojas y 2000 filas (sheetRows evita cargar libros enormes en memoria).
// - Word: texto de word/document.xml, sin macros ni objetos incrustados.
// - Word y Excel son ZIP: antes de descomprimir se leen los tamaños declarados en el directorio central y se rechazan
//   los que excedan los límites (un archivo pequeño puede inflarse a cientos de MB y tumbar la lectura).
export const MAX_PAGINAS=80;
export const MAX_ZIP_TOTAL=64_000_000,MAX_ZIP_ENTRADA=40_000_000,MAX_WORD_XML=8_000_000;
// Error de contenido que no mejora con reintentos: el archivo queda «no legible» con su motivo.
export class ErrorLectura extends Error{constructor(m){super(m);this.definitivo=true;}}
// Tamaños descomprimidos declarados por el ZIP (directorio central). ZIP64 o estructura dañada: no se procesa.
export function tamanosZip(bytes){
 const u=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),v=new DataView(u.buffer,u.byteOffset,u.byteLength);
 let fin=-1;for(let i=u.length-22;i>=Math.max(0,u.length-22-65535);i--)if(v.getUint32(i,true)===0x06054b50){fin=i;break;}
 if(fin<0)throw new ErrorLectura('Archivo de Office dañado (sin directorio ZIP)');
 const n=v.getUint16(fin+10,true),tam=v.getUint32(fin+12,true),ini=v.getUint32(fin+16,true);
 if(n===0xffff||tam===0xffffffff||ini===0xffffffff||ini+tam>u.length)throw new ErrorLectura('Archivo de Office con estructura ZIP no admitida');
 const entradas=new Map();let total=0,p=ini;
 for(let k=0;k<n;k++){
  if(p+46>u.length||v.getUint32(p,true)!==0x02014b50)throw new ErrorLectura('Archivo de Office dañado (directorio ZIP)');
  const sin=v.getUint32(p+24,true),ln=v.getUint16(p+28,true),le=v.getUint16(p+30,true),lc=v.getUint16(p+32,true);
  if(sin===0xffffffff)throw new ErrorLectura('Archivo de Office con estructura ZIP no admitida');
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
 async function leerPdf(bytes){
  const pdf=await getDocumentProxy(new Uint8Array(bytes));
  try{
   const paginas=[];
   for(let i=1;i<=Math.min(pdf.numPages,MAX_PAGINAS);i++){
    const items=(await (await pdf.getPage(i)).getTextContent()).items||[];
    paginas.push({numero:i,texto:items.map(x=>x.str||'').join(' '),lineas:contexto.lineas(items,i)});
   }
   return {paginas,total:pdf.numPages,truncado:pdf.numPages>MAX_PAGINAS};
  }finally{try{await pdf.destroy?.();}catch{/* sin efecto */}}
 }
 async function leerHoja(bytes,mime){
  const csv=/csv/.test(mime||'');
  if(!csv&&bytes.byteLength>=4&&bytes[0]===0x50&&bytes[1]===0x4b)revisarZip(bytes);
  const libro=csv?XLSX.read(new TextDecoder().decode(bytes).slice(0,20_000_000),{type:'string',sheetRows:2000})
   :XLSX.read(bytes,{type:'array',sheetRows:2000,cellFormula:false,cellHTML:false,bookVBA:false});
  // sheetRows recorta la hoja y deja el rango original en «!fullref»: así se sabe que la lectura fue parcial.
  const hojas=libro.SheetNames.slice(0,10).map(n=>{const ws=libro.Sheets[n]||{};
   return {nombre:n,filas:XLSX.utils.sheet_to_json(ws,{header:1,raw:false,blankrows:false}),truncado:!!ws['!fullref']&&ws['!fullref']!==ws['!ref']};});
  hojas.total_hojas=libro.SheetNames.length;
  return hojas;
 }
 async function leerDocx(bytes){
  revisarZip(bytes,{clave:'word/document.xml',maxClave:MAX_WORD_XML});
  const zip=await JSZip.loadAsync(bytes);
  const doc=zip.file('word/document.xml');
  if(!doc)return '';
  const xml=await doc.async('string');
  if(xml.length>MAX_WORD_XML)throw new ErrorLectura('Documento de Word demasiado grande para lectura');
  return xml.replace(/<\/w:p>/g,'\n').replace(/<w:tab\/>/g,' ').replace(/<[^>]+>/g,'')
   .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
 }
 return Object.freeze({leerPdf,leerHoja,leerDocx});
}
