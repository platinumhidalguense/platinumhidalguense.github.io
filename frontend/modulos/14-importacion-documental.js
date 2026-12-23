/* ---------- IMPORTAR PDFs (acuses IMSS y recibos de nómina) ---------- */
/* Detecta la SEMANA de un recibo NOI desde su periodo ("Del DD/Mmm/AA al ...").
   Así, aunque subas un lote de varias semanas, cada recibo se archiva en su
   semana correcta (antes se usaba una sola semana escrita a mano para todo). */
const _MABREV={ENE:0,FEB:1,MAR:2,ABR:3,MAY:4,JUN:5,JUL:6,AGO:7,SEP:8,OCT:9,NOV:10,DIC:11};
function detectaSemanaRecibo(txt){
  const t=String(txt||'');
  // recibo individual NOI: "Número de Nómina: 17" (pdf.js mete espacios en las palabras)
  const mn=t.match(/N[uú]m\s*ero\s+de\s+N[oó]m\s*ina[:\s]+(\d{1,3})/i);
  if(mn)return 'S'+mn[1];
  // reporte/otros: periodo "DD/mmm./YYYY al ..." o "Del DD/Mmm/AA"
  const m=t.match(/(\d{1,2})\/([A-Za-zÁÉÍÓÚ]{3})[a-z]*\.?\/(\d{2,4})\s+al\b/i);
  if(!m)return null;
  const mo=_MABREV[m[2].toUpperCase().slice(0,3)]; if(mo==null)return null;
  const yy=+m[3], y=yy<100?2000+yy:yy;
  const d=new Date(y,mo,+m[1],12,0,0); if(isNaN(d.getTime()))return null;
  const wk=isoWeekDe(OBRA,d); return wk>0?('S'+wk):null;
}
/* Lee un recibo de nómina NOI (texto pdf.js): neto pagado, tipo (SUELDO normal
   vs FINIQUITO si trae AGUINALDO/PRIMA VACACIONAL) y la semana. */
function parseReciboText(txt){
  const t=String(txt||'');
  const lectura=window.PLATINUM_RESPALDO_RECIBO?.parsear(t);
  const neto=lectura?.errores?.length?null:lectura?.neto??null;
  const tipo=lectura?.tipo==='NOMINA'?'SUELDO':lectura?.tipo||null;
  return {neto,tipo,sem:detectaSemanaRecibo(t)};
}
async function pdfBytesToText(bytes){
  const doc=await pdfjsLib.getDocument({data:bytes}).promise; let t='';
  for(let p=1;p<=doc.numPages;p++){const tc=await(await doc.getPage(p)).getTextContent();t+=tc.items.map(i=>i.str).join(' ')+' ';}
  return t;
}
let PDFIMP=[];
function openPdfImport(){
  modal(`
    <div class="m-head"><h2>📎 Importar acuses IMSS</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:14px">Sube los PDF del IDSE, uno por constancia o varias constancias unidas. De cada renglón se toman el trabajador (por NSS), el <b>tipo de movimiento</b> y la <b>fecha</b> que dice el propio acuse. Revísalos en la lista; nada se guarda hasta que confirmes.</p>
      <input type="hidden" id="pdf-cat" value="ACUSE_IMSS">
      <input type="file" id="pdf-files" accept=".pdf" multiple onchange="parsePdfs(this)">
      <div id="pdf-manual" class="hide" style="margin-top:12px;padding:10px 12px;background:var(--amber-bg);border-radius:8px">
        <b style="font-size:12.5px">Acuses que no se pudieron leer</b><p class="fhint">Ábrelos y elige lo que dice cada uno en su renglón, o llena aquí los datos si todos son iguales.</p>
        <div class="grid" style="grid-template-columns:1fr 1fr 1fr;margin-top:8px">
          <div><label>Tipo de movimiento</label><select id="pdf-sub">${pdfOpcionesTipo('')}</select></div>
          <div><label>Fecha del movimiento</label><input id="pdf-fecha" type="date"></div>
          <div><label>Semana (opcional)</label><input id="pdf-sem" placeholder="S15"></div>
        </div></div>
      <div id="pdf-prev" style="margin-top:14px"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark hide" id="pdf-btn" onclick="applyPdfImport()">💾 Archivar seleccionados</button>
    </div>`,'lg');
}
const PDF_TIPOS={ALTA:'Alta / reingreso',BAJA:'Baja','MODIFICACION SALARIAL':'Modificación de salario'};
function pdfOpcionesTipo(elegido){return '<option value="">Elige el tipo</option>'+Object.entries(PDF_TIPOS).map(([k,v])=>`<option value="${k}" ${k===elegido?'selected':''}>${v}</option>`).join('');}
function matchWorkerInText(txt){
  const compact=txt.replace(/[\s\-\.]+/g,'');
  for(const w of WORKERS){if(w.nss&&w.nss.length===11&&compact.includes(w.nss))return w;}
  for(const w of WORKERS){if(w.curp&&w.curp.length===18&&compact.includes(w.curp))return w;}
  return null;
}

/* ============================================================
   ACUSE IMSS MULTIPÁGINA — "Constancia de presentación de movimientos
   afiliatorios" (IDSE). Un solo acuse trae HASTA 10 movimientos (altas,
   reingresos, bajas o modificaciones) y puede repartirlos en varias
   páginas: la tabla sigue en la página 2 sin repetir el encabezado.
   Antes la app leía 1 trabajador por acuse (se quedaba con el primer NSS
   que encontraba en la página); ahora extrae TODOS los renglones, liga
   cada uno a su trabajador por NSS y archiva la constancia completa en
   el expediente de cada uno (es un documento único que ampara a todos).
   Verificado con el acuse real Lote 440862790 (10 reingresos, 2 páginas).
   ============================================================ */
const MOV_IMSS={'1':'ALTA','2':'BAJA','7':'MODIFICACION SALARIAL','8':'REINGRESO'};
const CAUSA_BAJA={'0':'','1':'TÉRMINO DEL CONTRATO','2':'SEPARACIÓN VOLUNTARIA','3':'ABANDONO DE EMPLEO','4':'DEFUNCIÓN','5':'CLAUSURA','6':'OTRA','7':'AUSENTISMO','8':'RESCISIÓN DE CONTRATO','9':'JUBILACIÓN','A':'PENSIÓN'};
/* Subtipo con el que se archiva y movimiento IMSS que queda en la ficha */
const tipoMovAcuse=t=>['ALTA','REINGRESO'].includes(t)?'ALTA':['BAJA','MODIFICACION SALARIAL'].includes(t)?t:'';
const SUBTIPO_ACUSE=t=>t==='BAJA'?'BAJA':(t==='MODIFICACION SALARIAL'?'MODIFICACION SALARIAL':'ALTA');
function parseAcuseIMSS(txt){
  const t=String(txt||'').replace(/\s+/g,' ');
  if(!/movimientos afiliatorios|Relaci[oó]n de movimientos/i.test(t))return null;
  const cap=(rx,i=1)=>{const m=t.match(rx);return m?String(m[i]).trim():'';};
  const enc={
    registro_patronal:cap(/\b([A-Z]\d{10})\b/),
    rfc_patron:cap(/\b([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3})\b/),
    folio:cap(/\b(\d{20})\b/),
    huella:cap(/\b([0-9a-f]{40})\b/),
    fecha_lote:cap(/(\d{4}-\d{2}-\d{2})\s+\d{2}:\d{2}/),
    hora_lote:cap(/\d{4}-\d{2}-\d{2}\s+(\d{2}:\d{2})/),
    razon_social:cap(/Informaci[oó]n\s*General\s+(.+?)\s+En t[eé]rminos/i),
    lote:''
  };
  enc.lote=cap(/\b\d{15,25}\s+(\d{6,12})\b/)||cap(/lote[^\d]{0,60}?(\d{6,12})/i);
  let cuerpo=t;
  const ini=t.search(/Relaci[oó]n de movimientos operados/i);
  if(ini>=0)cuerpo=t.slice(ini);
  cuerpo=cuerpo.replace(/Para efectos de lo anterior[\s\S]*$/i,'');
  const movs=[],vistos=new Set();
  const push=o=>{const k=(o.nss||'')+'|'+(o.tipo_mov||'')+'|'+(o.fecha_mov||'');
    if(!o.nss||vistos.has(k))return;vistos.add(k);movs.push(o);};
  /* Orden REAL en que pdf.js entrega cada renglón (probado con el PDF real):
     $ <tipoMov> <NOMBRE> <sal.base> <tipoSal> <UMF> <ext> <dd/mm/aaaa> <NSS> <tipoTrab> <causaBaja> */
  const rx=/\$\s*(\d{1,2})\s+([A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ'.\- ]{3,70}?)\s+([\d,]*\d\.\d{2})\s+(\d{1,2})\s+(\d{2,4})\s+(\d{1,2})\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{10,11})\s+(\d{1,2})\s+([0-9A-Z])(?=\s|$)/g;
  let m;
  while((m=rx.exec(cuerpo))!==null){
    push({tipo_mov:m[1],tipo:MOV_IMSS[Number(m[1])]||('MOV '+m[1]),nombre:m[2].replace(/\s+/g,' ').trim(),
      sal_base:parseFloat(m[3].replace(/,/g,'')),tipo_salario:m[4],umf:m[5],ext:m[6],
      fecha_mov:m[7],nss:m[8],tipo_trab:m[9],causa_baja:m[10],causa_baja_txt:CAUSA_BAJA[m[10]]||''});
  }
  /* Respaldo: si algún acuse trae las columnas en otro orden, se rescatan los
     datos por su FORMA (NSS de 11 dígitos, fecha, importe) dentro de cada
     renglón — cada renglón siempre empieza con "$". */
  if(!movs.length){
    cuerpo.split('$').slice(1).forEach(ch=>{
      const trozo=ch.slice(0,220);
      const nss=(trozo.match(/\b(\d{11})\b/)||[])[1]||(trozo.match(/\b(\d{10})\b/)||[])[1]||'';
      if(!nss)return;
      const fec=(trozo.match(/(\d{2}\/\d{2}\/\d{4})/)||[])[1]||'';
      const sal=(trozo.match(/([\d,]*\d\.\d{2})/)||[])[1]||'';
      const tm=(trozo.match(/^\s*(\d{1,2})\b/)||[])[1]||'';
      const nom=(trozo.match(/^\s*\d{1,2}\s+([A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ'.\- ]{3,70}?)\s+(?:[\d,]*\d\.\d{2}|\d{2}\/\d{2}\/\d{4}|\d{10,11})/)||[])[1]||'';
      push({tipo_mov:tm,tipo:MOV_IMSS[Number(tm)]||('MOV '+tm),nombre:nom.replace(/\s+/g,' ').trim(),
        sal_base:sal?parseFloat(sal.replace(/,/g,'')):null,fecha_mov:fec,nss,causa_baja:'',causa_baja_txt:''});
    });
  }
  return movs.length?{...enc,movimientos:movs,total:movs.length}:null;
}
/* Un PDF puede traer varias constancias unidas: cada una empieza en la página con su encabezado y otro folio o lote, o
   después de que la anterior ya cerró. La segunda página de una constancia larga no repite folio y sigue siendo de ella. */
function partirConstancias(textos){
  const bloques=[];let actual=null;
  textos.forEach((txt,i)=>{
    const t=String(txt||'').replace(/\s+/g,' '),encabezado=/Relaci[oó]n de movimientos operados|Constancia de presentaci[oó]n/i.test(t),folio=(t.match(/\b\d{20}\b/)||[])[0]||'';
    if(!actual||(encabezado?!actual.leida||actual.cerrada||folio&&actual.folio&&folio!==actual.folio:actual.cerrada&&!/sello digital|cadena original/i.test(t))){actual={desde:i,hasta:i,texto:t,folio,cerrada:false,leida:encabezado};bloques.push(actual);}
    else{actual.hasta=i;actual.texto+=' '+t;actual.folio=actual.folio||folio;}
    if(/Para efectos de lo anterior/i.test(t))actual.cerrada=true;
  });
  return bloques.map(b=>({desde:b.desde,hasta:b.hasta,ac:parseAcuseIMSS(b.texto)}));
}
/* Copia sólo esas páginas. Sin fechas internas: las mismas páginas dan siempre la misma huella y se detecta el duplicado. */
async function pdfPaginas(src,desde,hasta){
  const nd=await PDFLib.PDFDocument.create({updateMetadata:false}),idxs=[];for(let k=desde;k<=hasta;k++)idxs.push(k);
  (await nd.copyPages(src,idxs)).forEach(pg=>nd.addPage(pg));return nd.save();
}
/* dd/mm/aaaa → aaaa-mm-dd (para guardar fecha_doc) */
function dmyISO(v){const m=String(v||'').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);return m?`${m[3]}-${m[2]}-${m[1]}`:null;}
/* Empareja un renglón del acuse con un trabajador: 1º NSS, 2º nombre completo */
function matchWorkerAcuse(mov){
  const nss=String(mov.nss||'').replace(/\D/g,'');
  if(nss){const w=WORKERS.find(x=>String(x.nss||'').replace(/\D/g,'')===nss);if(w)return w;}
  const norm=s=>String(s||'').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Z ]/g,'').split(/\s+/).filter(Boolean).sort().join(' ');
  const objetivo=norm(mov.nombre);
  if(!objetivo)return null;
  return WORKERS.find(x=>norm(fullName(x))===objetivo)||null;
}
async function parsePdfs(inp){
  if(!window.pdfjsLib||!window.PDFLib){toast('Las librerías de PDF no cargaron. Revisa tu internet y reabre la app.','err');return;}
  PDFIMP=[];
  $('pdf-prev').innerHTML=skeletonRows(Math.min(8,Math.max(3,inp.files.length)),'26px 1.6fr 1.6fr .8fr','Leyendo los PDFs y buscando a cada trabajador...');
  for(const file of inp.files){
    try{
      const buf=await file.arrayBuffer();
      const doc=await pdfjsLib.getDocument({data:buf.slice(0)}).promise;
      const owners=[],texts=[];
      for(let p=1;p<=doc.numPages;p++){
        const tc=await (await doc.getPage(p)).getTextContent();
        const t=tc.items.map(it=>it.str).join(' ');
        texts.push(t);
        owners.push(matchWorkerInText(t.toUpperCase()));
      }
      /* Constancias del IDSE: una fila por movimiento, con el tipo y la fecha de SU renglón, aunque la constancia traiga uno
         solo. Si vienen varias unidas, cada una se separa con sus páginas y su lote; lo que no se pudo leer se avisa. */
      let bloques=partirConstancias(texts);
      if(!bloques.some(b=>b.ac))bloques=[{desde:0,hasta:doc.numPages-1,ac:parseAcuseIMSS(texts.join(' '))}];
      /* Híbrido: si el lector propio no reconoció el acuse pero el PDF SÍ trae
         texto, se intenta con la IA. El lector de siempre manda; la IA es red
         de seguridad para formatos nuevos del IDSE. */
      if(!bloques[0].ac&&bloques.length===1&&$('pdf-cat')&&$('pdf-cat').value==='ACUSE_IMSS'&&texts.join(' ').trim().length>200&&!owners.some(Boolean)){
        const ia=await extraerConIA('acuse_imss',texts.join(' '),'Constancia de movimientos afiliatorios del IDSE');
        if(ia&&ia.registros.length){
          bloques[0].ac={lote:ia.lote||'',registro_patronal:ia.registro_patronal||'',rfc_patron:ia.rfc_patron||'',
              folio:ia.folio||'',fecha_lote:ia.fecha_lote||'',hora_lote:'',razon_social:ia.razon_social||'',
              porIA:true,total:ia.registros.length,
              movimientos:ia.registros.map(r=>({
                tipo_mov:String(r.tipo_mov||''),
                tipo:(MOV_IMSS[Number(r.tipo_mov)]||r.tipo||'').toUpperCase(),
                nombre:r.nombre||'',nss:String(r.nss||'').replace(/\D/g,''),
                sal_base:r.sal_base,fecha_mov:r.fecha_mov?isoADMY(r.fecha_mov):'',
                causa_baja:'',causa_baja_txt:''}))};
        }
      }
      bloques.forEach(b=>{if(b.ac)b.ac.paginas=b.desde===b.hasta?`pág. ${b.desde+1}`:`págs. ${b.desde+1} a ${b.hasta+1}`;});
      if(bloques.some(b=>b.ac)){
        const src=bloques.length>1?await PDFLib.PDFDocument.load(buf,{ignoreEncryption:true}):null;
        for(const b of bloques){
          const nombre=src?file.name.replace(/\.pdf$/i,'')+`_p${b.desde+1}-${b.hasta+1}.pdf`:file.name,bytes=src?await pdfPaginas(src,b.desde,b.hasta):buf,pages=b.hasta-b.desde+1;
          if(!b.ac){const w=owners.slice(b.desde,b.hasta+1).find(Boolean);PDFIMP.push({name:nombre,bytes,ownerId:w?w.id:null,pages,sel:false,sem:'',sinLeer:true});continue;}
          /* La persona es la del NSS del renglón; si ninguna ficha lo tiene, la que ya se halló por NSS o CURP en el texto; al
             final, la del mismo nombre. Con un solo movimiento, un homónimo con otro NSS no se asigna: queda por identificar. */
          const personas=[...new Set(owners.slice(b.desde,b.hasta+1).filter(Boolean))],unico=b.ac.total===1,hallada=unico&&personas.length===1?personas[0]:null;
          b.ac.movimientos.forEach((mv,k)=>{
            const tocayo=matchWorkerAcuse({nombre:mv.nombre}),otroNss=unico&&mv.nss&&tocayo&&String(tocayo.nss||'').trim();
            const w=matchWorkerAcuse({nss:mv.nss})||hallada||(otroNss?null:tocayo);
            PDFIMP.push({name:nombre,bytes,ownerId:w?w.id:null,pages,sel:!!w,sem:'',
              acuse:b.ac,mov:mv,multi:b.ac.total>1,idx:k+1,tipoDoc:tipoMovAcuse(mv.tipo),fechaDoc:dmyISO(mv.fecha_mov)||''});
          });
        }
        continue;
      }
      const groups=[];let cur=null;
      owners.forEach((w,idx)=>{
        if(w&&(!cur||cur.w!==w)){cur={w,from:idx,to:idx};groups.push(cur);}
        else if(cur){cur.to=idx;}
        else{cur={w:null,from:idx,to:idx};groups.push(cur);}
      });
      if(groups.length<=1){
        const w=groups.length?groups[0].w:null;
        PDFIMP.push({name:file.name,bytes:buf,ownerId:w?w.id:null,pages:doc.numPages,sel:!!w,sem:detectaSemanaRecibo(texts[0]||'')});
      }else{
        const src=await PDFLib.PDFDocument.load(buf,{ignoreEncryption:true});
        for(const g of groups){
          const bytes=await pdfPaginas(src,g.from,g.to);
          PDFIMP.push({name:file.name.replace(/\.pdf$/i,'')+`_p${g.from+1}-${g.to+1}.pdf`,bytes,ownerId:g.w?g.w.id:null,pages:g.to-g.from+1,sel:!!g.w,sem:detectaSemanaRecibo(texts[g.from]||'')});
        }
      }
    }catch(e){PDFIMP.push({name:file.name,error:String(e).slice(0,80),sel:false});}
  }
  await marcarDuplicadosPdf();
  await pdfBuscarOtrosCentros();
  renderPdfImp();
}
/* Quien no está en el padrón abierto puede estar en otro centro: se dice en cuál, para no archivarlo a otra persona. */
async function pdfBuscarOtrosCentros(){
  if($('pdf-cat')?.value!=='ACUSE_IMSS')return;
  for(const x of PDFIMP.filter(x=>x.mov&&!x.ownerId&&String(x.mov.nss||'').length===11).slice(0,40)){
    const {data,error}=await sb.rpc('control_buscar_persona',{p:{nss:x.mov.nss}}).then(r=>r,e=>({error:e}));
    if(error)continue;
    const otras=(data?.fichas||[]).filter(y=>!y.papelera&&y.obra_id!==OBRA?.id);
    x.otroCentro=otras.length?'Está en '+otras.map(y=>`${y.obra} (#${y.no_trab??'—'}, ${String(y.estatus||'').toLowerCase()})`).join('; ')+'. Abre ese centro para archivarlo.':Number(data?.otros)?'Está en otro centro que no puedes ver.':'Ese NSS no está en ninguna ficha: revisa si falta el alta o si el NSS de la ficha es otro.';
  }
}
/* ---------- v31: detección de archivos duplicados (huella SHA-256) ---------- */
async function sha256Hex(buf){
  const h=await crypto.subtle.digest('SHA-256',buf);
  return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function marcarDuplicadosPdf(){
  try{
    const conBytes=PDFIMP.filter(x=>!x.error&&x.bytes);
    for(const x of conBytes)x.hash=await sha256Hex(x.bytes);
    // duplicados dentro del mismo lote (el mismo archivo seleccionado dos veces).
    // En un acuse MULTIPÁGINA el mismo PDF va a varios trabajadores a propósito,
    // así que la huella se compara junto con el trabajador destino.
    const clave=x=>x.hash+'|'+(x.multi?(x.ownerId||'sin'):'');
    const vistos={};
    conBytes.forEach(x=>{
      const k=clave(x);
      if(vistos[k]){x.dup='MISMO LOTE: '+vistos[k];x.sel=false;}
      else vistos[k]=x.name;
    });
    // duplicados contra lo YA archivado en cualquier obra
    const hashes=[...new Set(conBytes.filter(x=>!x.dup).map(x=>x.hash))];
    if(!hashes.length)return;
    const {data,error}=await sb.from('documentos').select('hash,nombre_archivo,trabajador_id,created_at').eq('anulado',false).in('hash',hashes);
    if(error||!data)throw error||Error('respuesta incompleta');
    conBytes.forEach(x=>{
      // el acuse multipágina solo es duplicado si YA está en el expediente de ESE trabajador
      const ya=x.multi?data.find(d=>d.hash===x.hash&&d.trabajador_id===x.ownerId)
                      :data.find(d=>d.hash===x.hash);
      if(ya&&!x.dup){
        const w=WORKERS.find(z=>z.id===ya.trabajador_id);
        x.dup=`YA ARCHIVADO${w?' — '+fullName(w):''} (${fmtD(ya.created_at)})`;
        x.sel=false;
      }
    });
  }catch(e){PDFIMP.sinComprobar=true;PDFIMP.forEach(x=>{x.sel=false;});} // no impide importar: se marcan a mano
}
function renderPdfImp(){
  if(!PDFIMP.length){$('pdf-prev').innerHTML='<div class="empty">No se pudo leer ningún PDF.</div>';return;}
  const okN=PDFIMP.filter(x=>x.ownerId).length,esAcuse=$('pdf-cat')?.value==='ACUSE_IMSS',cols=esAcuse?'26px 1.4fr 1.3fr 1fr .7fr':'26px 1.6fr 1.6fr .8fr';
  /* Una línea por constancia leída (lote, registro patronal, folio, movimientos) y aviso de las páginas que no se leyeron. */
  const constancias=[...new Set(PDFIMP.map(x=>x.acuse).filter(Boolean))],movs=constancias.reduce((s,a)=>s+a.total,0),sinLeer=PDFIMP.filter(x=>x.sinLeer);
  const cab=constancias.length?(constancias.some(a=>a.porIA)?IA_BANNER:'')+`
    <div style="background:var(--blue-bg);border:1px solid var(--border);border-radius:9px;padding:11px 14px;margin-bottom:10px;font-size:12.5px;line-height:1.7">
      <b>📄 ${constancias.length===1?'1 constancia':constancias.length+' constancias'} del IMSS · ${movs} movimiento(s) leídos.</b> Compara el número con el que dice cada acuse.
      ${constancias.map(ac=>`<div><span style="color:var(--mut)">Lote</span> <b>${esc(ac.lote||'—')}</b> · <b>${ac.total}</b> movimiento(s) · ${esc(ac.paginas||'')} ·
      <span style="color:var(--mut)">Registro patronal</span> <b>${esc(ac.registro_patronal||'—')}</b> ·
      <span style="color:var(--mut)">Folio</span> <b>${esc(ac.folio||'—')}</b> ·
      <span style="color:var(--mut)">Recibido</span> <b>${esc(typeof fechaClara==='function'?fechaClara(ac.fecha_lote||'—'):ac.fecha_lote||'—')} ${esc(ac.hora_lote||'')}</b></div>`).join('')}
      <div style="color:var(--mut);font-size:11.5px;margin-top:4px">Cada constancia se archiva completa en el expediente de quienes aparecen en ella, cada quien con su propio movimiento.</div>
    </div>${sinLeer.length?`<p role="alert" style="background:var(--amber-bg);border-radius:8px;padding:9px 12px;font-size:12.5px;margin-bottom:10px">⚠ No se pudo leer: ${sinLeer.map(x=>esc(x.name)).join(', ')}. Ábrelo y elige a mano el trabajador, el tipo y la fecha, o déjalo sin marcar.</p>`:''}`:'';
  if($('pdf-manual'))$('pdf-manual').classList.toggle('hide',!PDFIMP.some(x=>!x.error&&!x.hecho&&!x.mov));
  const trabajadores=[...WORKERS].sort((a,b)=>fullName(a).localeCompare(fullName(b),'es'));
  $('pdf-prev').innerHTML=cab+(PDFIMP.sinComprobar?'<p role="alert" style="color:var(--red);font-size:12.5px;margin-bottom:10px">No se pudo comprobar si estos documentos ya estaban archivados y quedaron desmarcados. Vuelve a elegir los archivos o márcalos si sabes que son nuevos.</p>':'')+`
    <div style="margin-bottom:8px;font-size:12.5px"><b>${okN}</b> de <b>${PDFIMP.length}</b> documentos identificados automáticamente. Asigna manualmente los que falten.</div>
    <div class="imp-row head" style="grid-template-columns:${cols}"><span></span><span>Documento</span><span>Trabajador</span>${esAcuse?'<span>Movimiento y fecha</span>':''}<span>Estado</span></div>
    ${PDFIMP.map((x,i)=>x.error
      ?`<div class="imp-row" style="grid-template-columns:${cols}"><span></span><span>${esc(x.name)}</span><span style="color:var(--red)">${esc(textoError(String(x.error).replace(/^\w+(Exception|Error):\s*/,'')))}</span>${esAcuse?'<span></span>':''}<span class="imp-tag imp-SINREGISTRO">ERROR</span></div>`
      :`<div class="imp-row" style="grid-template-columns:${cols}${x.fallo?';background:var(--red-bg)':x.dup?';background:var(--amber-bg)':''}">
        <span>${x.hecho?'✓':`<input type="checkbox" style="width:auto" aria-label="Archivar" ${x.sel?'checked':''} onchange="PDFIMP[${i}].sel=this.checked">`}</span>
        <span style="min-width:0;overflow-wrap:anywhere">${esc(x.name)}<br><span style="color:var(--mut);font-size:11px">${x.pages} pág.${x.sem?' · semana <b style="color:var(--green)">'+esc(x.sem)+'</b> (auto)':''}${x.mov?` · <b>${esc(x.idx)}/${esc(x.acuse.total)}</b> · NSS ${esc(x.mov.nss)}${x.mov.sal_base?' · SBC $'+money(x.mov.sal_base):''}${x.mov.causa_baja_txt?' · '+esc(x.mov.causa_baja_txt):''}<br><span style="color:var(--mut)">en el acuse: ${esc(x.mov.tipo)} · ${esc(x.mov.fecha_mov||'sin fecha')} · ${esc(x.mov.nombre||'—')}</span>`:''}</span>${x.dup?`<br><span style="color:var(--amber);font-size:11px;font-weight:700">⚠ DUPLICADO: ${esc(x.dup)}</span>`:''}${x.fallo?`<br><span role="alert" style="color:var(--red);font-size:11.5px;font-weight:700">No se archivó: ${esc(x.fallo)}</span>`:''}</span>
        <span>${x.hecho?esc(fullName(WORKERS.find(w=>w.id===x.ownerId)||{})):`<select aria-label="Trabajador" onchange="PDFIMP[${i}].ownerId=this.value||null;PDFIMP[${i}].sel=!!this.value">
          <option value="">— asignar trabajador —</option>
          ${trabajadores.map(w=>`<option value="${w.id}" ${x.ownerId===w.id?'selected':''}>${esc(fullName(w))}</option>`).join('')}
        </select>${!x.ownerId&&x.otroCentro?`<small style="display:block;color:var(--amber);margin-top:3px">${esc(x.otroCentro)}</small>`:''}`}</span>
        ${esAcuse?`<span>${x.hecho?`${PDF_TIPOS[x.tipoFinal]||''}<br><small>${fmtD(x.fechaFinal)||'sin fecha'}</small>`:`<select aria-label="Tipo de movimiento" onchange="PDFIMP[${i}].tipoDoc=this.value">${pdfOpcionesTipo(x.tipoDoc||'')}</select><input type="date" aria-label="Fecha del movimiento" value="${esc(x.fechaDoc||'')}" onchange="PDFIMP[${i}].fechaDoc=this.value" style="margin-top:4px">`}</span>`:''}
        <span class="imp-tag ${x.hecho?'imp-COINCIDE':x.fallo||x.dup?'imp-SINREGISTRO':x.ownerId?'imp-ASIGNAR':'imp-SINREGISTRO'}">${x.hecho?'ARCHIVADO':x.fallo?'FALTA':x.dup?'DUPLICADO':x.ownerId?'IDENTIFICADO':'SIN IDENTIFICAR'}</span>
      </div>`).join('')}
    ${PDFIMP.some(x=>x.dup)?'<div class="fhint" style="margin-top:8px">Los marcados como DUPLICADO ya existen en un expediente (misma huella digital del contenido, aunque el nombre sea distinto) y vienen desmarcados. Solo márcalos si de verdad quieres archivarlos otra vez.</div>':''}`;
  $('pdf-btn').classList.remove('hide');
}
async function applyPdfImport(){
  const contextoImportacion={obra:OBRA?.id,user:USER?.id};
  const mismaCaptura=()=>OBRA?.id===contextoImportacion.obra&&USER?.id===contextoImportacion.user;
  const cat=$('pdf-cat').value, sub=$('pdf-sub')?.value||'', sem=($('pdf-sem')?.value||'').trim().toUpperCase(), fd=$('pdf-fecha')?.value||null,boton=$('pdf-btn');
  if(boton.disabled)return;
  const sel=PDFIMP.filter(x=>x.sel&&x.ownerId&&!x.error&&!x.hecho);
  if(!sel.length){toast('No hay documentos identificados y seleccionados.','err');return;}
  /* Cada acuse lleva el tipo y la fecha de SU renglón (o los que se corrigieron en la lista). Los del formulario sólo
     valen para los que no se pudieron leer, y nunca se suponen. */
  const tipoDe=x=>x.tipoDoc!==undefined?x.tipoDoc:sub,fechaDe=x=>x.fechaDoc!==undefined?x.fechaDoc||null:fd;
  if(cat==='ACUSE_IMSS'){
    const sinTipo=sel.filter(x=>!tipoDe(x));
    if(sinTipo.length){toast(`Elige el tipo de movimiento de ${sinTipo.length} acuse(s): ${sinTipo.slice(0,3).map(x=>x.name).join(', ')}${sinTipo.length>3?'…':''}.`,'err');return;}
  }
  const nDup=sel.filter(x=>x.dup).length,sinFecha=cat==='ACUSE_IMSS'?sel.filter(x=>!fechaDe(x)).length:0;
  const detalle=cat==='ACUSE_IMSS'
    ? `${sel.length} movimiento(s) del IMSS:\n`+
      Object.entries(sel.reduce((a,x)=>{const t=typeof PDF_TIPOS==='object'?PDF_TIPOS[tipoDe(x)]:tipoDe(x);a[t]=(a[t]||0)+1;return a;},{})).map(([k,v])=>`   · ${v} ${k}`).join('\n')+
      `\n\nCada constancia se archiva completa en el expediente de cada persona, con SU movimiento.${sinFecha?`\n\n${sinFecha} va(n) sin fecha: quedarán por cotejar y no cambian la ficha.`:''}`
    : `${sel.length} documento(s) como RECIBO DE NÓMINA`;
  if(!confirm(`¿Archivar ${detalle}${nDup?`\n\n⚠ ATENCIÓN: ${nDup} de ellos están marcados como DUPLICADOS (ya existen en un expediente) y se archivarían POR SEGUNDA VEZ.`:''}`))return;
  boton.disabled=true;boton.innerHTML='<span class="spin"></span> Archivando...';
  markWrite();
  let ok=0,fail=0,cerrados=0;const recibosArchivados=[],avisos=[];
  for(const x of sel){
    x.fallo='';
    if(!mismaCaptura()){toast('Cambió el centro o la sesión. Se detuvo la importación; los archivos ya guardados se conservan.','err');return;}
    const w=WORKERS.find(z=>z.id===x.ownerId);
    /* En un acuse multipágina cada trabajador manda su propio subtipo y su
       propia fecha de movimiento (las que trae SU renglón del acuse), no las
       del formulario: un mismo lote puede traer altas, bajas y modificaciones. */
    const subX=cat==='ACUSE_IMSS'?tipoDe(x):sub;
    const fdX=cat==='ACUSE_IMSS'?fechaDe(x):fd;
    const nombreX=x.mov
      ?`ACUSE_IMSS_${subX.replace(/\s+/g,'_')}_LOTE${x.acuse.lote||''}_${(w?fullName(w):x.mov.nombre||'').replace(/\s+/g,'_')}.pdf`
      :x.name;
    const safe=nombreX.replace(/[^A-Za-z0-9._-]+/g,'_').slice(-70);
    // Al reintentar se usa el archivo que ya había subido, para no dejar copias sueltas.
    const path=x._ruta?.startsWith(x.ownerId+'/')?x._ruta:`${x.ownerId}/${cat}/${Date.now()}_${safe}${safe.toLowerCase().endsWith('.pdf')?'':'.pdf'}`;
    if(path!==x._ruta){
      const {error:e1}=await sb.storage.from('expedientes').upload(path,new Blob([x.bytes],{type:'application/pdf'})).then(r=>r,e=>({error:e}));
      if(e1){fail++;x.fallo='no subió el archivo: '+(typeof textoError==='function'?textoError(e1):e1.message||e1);continue;}
      x._ruta=path;
    }
    if(!mismaCaptura()){toast('Cambió el centro o la sesión después de subir el archivo. Revisa los documentos antes de reintentar.','err');return;}
    const fila={trabajador_id:x.ownerId,obra_id:w?w.obra_id:OBRA.id,categoria:cat,
      subtipo:cat==='ACUSE_IMSS'?subX:'RECIBO',semana:(cat==='RECIBO_NOMINA'?(sem||x.sem||''):sem),fecha_doc:fdX,archivo:path,nombre_archivo:nombreX.slice(0,120),subido_por:USER.email,hash:x.hash||'',mime_type:'application/pdf'};
    if(x._conciliacion_archivo_id)fila.conciliacion_archivo_id=x._conciliacion_archivo_id;
    const guardar=()=>{const q=sb.from('documentos').insert(fila);return cat==='RECIBO_NOMINA'?q.select('id,archivo,hash,trabajador_id,obra_id,semana').single():q;};
    let {error:e2,data:documentoGuardado}=await guardar();
    if(e2&&/hash/i.test(e2.message||'')){delete fila.hash;({error:e2,data:documentoGuardado}=await guardar());} // compatibilidad con archivos antiguos sin huella
    if(e2){fail++;x.fallo='el archivo subió, pero no quedó en el expediente: '+(typeof textoError==='function'?textoError(e2):e2.message);continue;}
    x.hecho=true;x.sel=false;x.tipoFinal=subX;x.fechaFinal=fdX;
    if(cat==='RECIBO_NOMINA'&&documentoGuardado?.id)recibosArchivados.push({...documentoGuardado,bytes:x.bytes});
    ok++;
    if(cat==='ACUSE_IMSS'&&w){
      const mv=subX==='ALTA'?'ALTA CON ACUSE':(subX==='BAJA'?'BAJA CON ACUSE':'MODIFICACION CON ACUSE');
      const candidato={...w,movimiento_imss:mv,fecha_mov_imss:fdX};
      const actual=estadoAcuseIMSS(candidato,subX==='BAJA'?'BAJA':'ALTA',indiceAcusesIMSS([fila]));
      const vigente=subX==='MODIFICACION SALARIAL'
        ?fechaAcuseISO(fdX)>=([fechaAcuseISO(w.fecha_alta),fechaAcuseISO(w.fecha_reingreso)].sort().pop()||'9999')
        :actual.ok;
      // Archivar un documento histórico/sin fecha no sustituye el último
      // movimiento por el de otro episodio ni inventa su fecha con "hoy".
      if(fdX&&vigente&&(!fechaAcuseISO(w.fecha_mov_imss)||fdX>=w.fecha_mov_imss)){
        const cambio={movimiento_imss:mv,fecha_mov_imss:fdX};
        const eMov=await guardadoSinConfirmar(sb.from('trabajadores').update(cambio).eq('id',w.id));
        if(!eMov)Object.assign(w,cambio);
        else avisos.push('Acuse archivado; no se actualizó el movimiento IMSS de '+fullName(w)+': '+eMov);
      }
      if(fdX&&typeof ctrlCerrarMovimientoAcuse==='function'){
        const r=await ctrlCerrarMovimientoAcuse(w,subX,fdX,x.acuse);cerrados+=r.cerrados;if(r.error)avisos.push('No se cerró el movimiento de '+fullName(w)+' en IMSS · IDSE · SUA: '+r.error);
      }
    }
  }
  if(ok)(typeof window!=='undefined'?window:globalThis).PLATINUM_FICHA?.documentosCambiaron?.(sel.map(x=>x.ownerId));
  toast(`Expedientes actualizados: ${ok} documento(s) archivados${cerrados?`, ${cerrados} movimiento(s) aceptado(s) con su lote`:''}${fail?`, ${fail} con error`:''}.`,fail?'err':'ok');
  avisos.slice(0,3).forEach(a=>toast(a,'err'));
  if(fail&&cat==='ACUSE_IMSS'){
    // La ventana se queda abierta con los que faltan y su causa; lo archivado ya no se vuelve a enviar.
    PDFIMP.forEach(x=>{x.sel=!!x.fallo;});boton.disabled=false;boton.innerHTML=`↻ Reintentar los ${fail} que faltan`;renderPdfImp();
  }else closeModal();
  await loadObraData(OBRA.id);
  if(mismaCaptura()&&recibosArchivados.length&&window.PLATINUM_RECIBOS_VERIFICACION){
    try{await window.PLATINUM_RECIBOS_VERIFICACION.trasImportar(recibosArchivados);}
    catch(e){toast('Los PDF sí quedaron archivados; la verificación se detuvo: '+e.message+'. Continúa en Verificación de recibos por semana.','err');}
  }
}

