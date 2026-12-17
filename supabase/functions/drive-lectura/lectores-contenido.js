// Lectores de contenido para la función de Drive (17/12/2026). Las bibliotecas se inyectan para usar las mismas reglas
// en el servidor (Deno) y en las pruebas (Node). Sin red ni escrituras.
// - PDF: texto por página y líneas con coordenadas (módulo 68, PLATINUM_CAMPOS_RECIBO.lineas); máximo 80 páginas.
// - Hojas: primeras 10 hojas y 2000 filas (sheetRows evita cargar libros enormes en memoria).
// - Word: texto de word/document.xml, sin macros ni objetos incrustados.
export const MAX_PAGINAS=80;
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
  const libro=/csv/.test(mime||'')?XLSX.read(new TextDecoder().decode(bytes),{type:'string',sheetRows:2000})
   :XLSX.read(bytes,{type:'array',sheetRows:2000,cellFormula:false,cellHTML:false,bookVBA:false});
  return libro.SheetNames.slice(0,10).map(n=>({nombre:n,filas:XLSX.utils.sheet_to_json(libro.Sheets[n],{header:1,raw:false,blankrows:false})}));
 }
 async function leerDocx(bytes){
  const zip=await JSZip.loadAsync(bytes);
  const doc=zip.file('word/document.xml');
  if(!doc)return '';
  const xml=await doc.async('string');
  if(xml.length>8_000_000)throw new Error('Documento de Word demasiado grande para lectura');
  return xml.replace(/<\/w:p>/g,'\n').replace(/<w:tab\/>/g,' ').replace(/<[^>]+>/g,'')
   .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
 }
 return Object.freeze({leerPdf,leerHoja,leerDocx});
}
