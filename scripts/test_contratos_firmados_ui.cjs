// Contratos firmados (28/12/2026): a quién pertenece cada archivo, carga del centro, ficha y permisos. Personas ficticias; sin red.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom'),crypto=require('crypto');
const {document,window}=parseHTML('<html><body><div id="modal"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._v=v;}});
const W=(id,no,a,b,n,x={})=>({id,no_trab:no,primer_apellido:a,segundo_apellido:b,nombres:n,obra_id:'centro',estatus:'ACTIVO',fecha_alta:'2026-02-10',curp:'',nss:'',...x});
const G=[
 W('w1',1,'MUÑOZ','ÁLVAREZ','JOSÉ ÁNGEL',{nss:'13958800001',curp:'MUAJ900101HHGXLS01'}),
 W('w2',2,'HERNÁNDEZ','LÓPEZ','MARÍA GUADALUPE',{nss:'13958800002',curp:'HELM900102MHGRPR02'}),
 W('w3',3,'LÓPEZ','HERNÁNDEZ','MARÍA GUADALUPE',{nss:'13958800003'}),
 W('w4',4,'GARCÍA','DE LA CRUZ','JUAN CARLOS',{nss:'13958800004'}),
 W('w5',5,'OROZCO','SOLÍS','BRENDA',{nss:'13958800005',fecha_reingreso:'2026-10-01'}),
 W('w6',6,'PÉREZ','RUIZ','ANA',{nss:'13958800006',estatus:'BAJA'}),
 W('w7',7,'PÉREZ','RUIZ','ANA',{nss:'13958800006'}),
 W('ajeno',8,'OTRO','CENTRO','AJENO',{obra_id:'otro',nss:'13958800008'})];
const docs=[],subidas=[],escritos=[],avisos=[],cambios=[];let confirma=true;const preguntas=[];let editor=true,fallaInsertar=0,fallaLeer=false,pregunta='MOTIVO',cerrados=0;
const consulta=()=>{const f=[];let accion=null,dato=null;const q={select(){return q;},eq(k,v){f.push(d=>d[k]===v);return q;},in(k,v){f.push(d=>v.includes(d[k]));return q;},insert(x){accion='insert';dato=x;return q;},update(x){accion='update';dato=x;return q;},single(){return q;},
 then(r,m){let out;if(accion==='insert'){if(fallaInsertar){fallaInsertar--;out={data:null,error:{message:'sin conexión'}};}else{const d={id:'doc'+(docs.length+1),anulado:false,created_at:'2026-12-28T12:00:00Z',...dato};docs.push(d);escritos.push(['insert',d]);out={data:d,error:null};}}
  else{const xs=docs.filter(d=>f.every(g=>g(d)));if(accion==='update'){xs.forEach(d=>Object.assign(d,dato));escritos.push(['update',dato]);}out=fallaLeer?{data:null,error:{message:'sin conexión'}}:{data:xs.map(d=>({...d})),error:null};}return Promise.resolve(out).then(r,m);}};return q;};
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
// PDF de mentira: «%PDF» y luego el texto de cada hoja separado por «|». Una hoja «IMG:…» es escaneo y sólo la lee el OCR.
const leerPdf=b=>{const t=Buffer.from(b).toString();if(/ROTO/.test(t))throw Error('Invalid PDF');return t.slice(4).split('|');};
let lectores=0,abiertos=0,leidas=0;const ventanas=[];
const box={window,document,console,Blob,URL:{createObjectURL:()=> 'blob:x',revokeObjectURL(){}},setTimeout,clearTimeout,USER:{id:'u',email:'qa@example.test'},OBRA:{id:'centro',nombre:'CENTRO FICTICIO'},WORKERS:G,SOLO_CONTRATOS:false,
 $:id=>document.getElementById(id),esc,today:()=>'2026-12-28',fmtD:s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'',fechaMexico:s=>String(s).slice(0,10),toast:(m,t)=>avisos.push([t||'',m]),markWrite(){},prompt:()=>pregunta,confirm:m=>{preguntas.push(m);return confirma;},
 puedeEditarTrabajador:()=>editor,textoError:e=>e.message,modal(h){document.getElementById('modal').innerHTML='<div class="m">'+h+'</div>';},closeModal(){cerrados++;},
 fetchAllRows:async f=>f(),sha256Hex:async b=>crypto.createHash('sha256').update(Buffer.from(b)).digest('hex'),pdfPaginas:async(doc,a,b)=>Buffer.from('%PDF'+doc.hojas.slice(a,b+1).join('|')),
 sb:{from:t=>{assert.equal(t,'documentos');return consulta();},rpc:async(n,p)=>{assert.equal(n,'control_buscar_persona');return{data:{fichas:p.p.nss==='13958800008'?[{obra_id:'otro',obra:'CENTRO DOS',no_trab:8}]:[],otros:0},error:null};},
  storage:{from:()=>({upload:async(r,b)=>{subidas.push([r,Buffer.from(await b.arrayBuffer()).toString()]);return{data:{path:r},error:null};},createSignedUrl:async r=>({data:{signedUrl:'https://ficticio.test/'+r},error:null})})}}};
window.PLATINUM_LECTURA_HIBRIDA={abrirLector:async()=>{lectores++;abiertos++;return{leer:async c=>{leidas++;return c.texto||'';},cerrar:async()=>{abiertos--;}};}};
window.PLATINUM_FICHA={documentosCambiaron:ids=>cambios.push(...ids)};window.open=()=>{const v={location:{href:''},close(){this.cerrada=true;}};ventanas.push(v);return v;};
box.PDFLib=window.PDFLib={PDFDocument:{load:async b=>({hojas:leerPdf(b)}),create:async()=>{const p=[];return{embedJpg:async()=>({width:100,height:200}),addPage:()=>{p.push('FOTO');return{drawImage(){}};},save:async()=>Buffer.from('%PDF'+p.join('|'))};}}};
box.pdfjsLib=window.pdfjsLib={getDocument:({data})=>({promise:(async()=>{const h=leerPdf(data);return{numPages:h.length,destroy:async()=>{},getPage:async p=>({getTextContent:async()=>({items:h[p-1].startsWith('IMG:')?[]:[{str:h[p-1]}]}),getViewport:({scale})=>({width:612*scale,height:792*scale}),render:({canvasContext})=>{canvasContext.lienzo.texto=h[p-1].slice(4);return{promise:Promise.resolve()};}})};})()})};
box.createImageBitmap=async()=>({width:100,height:200,close(){}});
const crear=document.createElement.bind(document);document.createElement=t=>{const e=crear(t);if(t==='canvas'){e.getContext=()=>({lienzo:e,fillRect(){},drawImage(){}});e.toBlob=r=>r(new Blob(['jpg']));}return e;};
vm.createContext(box);for(const m of ['114-guardado-confirmado','113-contratos-firmados'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
const C=window.PLATINUM_CONTRATOS_FIRMADOS,centro=G.filter(w=>w.obra_id==='centro'),quien=(o,p=centro)=>C.identificar(o,p).w?.id||null;
const pdf=(n,t)=>new File(['%PDF'+t],n),jpg=(n,t='')=>new File([Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.from(t)])],n);
const $=id=>document.getElementById(id),filas=()=>[...document.querySelectorAll('[data-cf-fila]')],espera=async(f,q)=>{for(let i=0;i<400;i++){if(f())return;await new Promise(r=>setTimeout(r,5));}assert.fail('no terminó: '+q);};
const cambio=(e,props)=>{for(const k in props)Object.defineProperty(e,k,{configurable:true,writable:true,value:props[k]});e.dispatchEvent(new window.Event('change',{bubbles:true}));};
const elegir=async(id,files)=>{cambio($(id),{files,value:''});await espera(()=>!C._estado.ocupado&&!$('cf-progreso').innerHTML,'lectura');};
const pulsar=s=>{const b=typeof s==='string'?document.querySelector(s):s;assert(b,'botón '+s);b.dispatchEvent(new window.Event('click',{bubbles:true}));};
(async()=>{
 /* ---------- De quién es ---------- */
 assert.equal(quien({texto:'CONTRATO … NSS 13958800001 …'}),'w1');assert.equal(quien({texto:'CURP: MUAJ 900101 HHGXLS 01'}),'w1','con espacios');
 assert.equal(quien({texto:'NSS l39588OOOO2'}),'w2','confusiones del lector entre letras y números');
 assert.equal(quien({texto:'13958800001 y 13958800002'}),null,'dos personas en el documento: se elige');
 assert.equal(quien({texto:'NSS 13958800006'}),'w7','misma persona con dos fichas: la vigente');
 assert.equal(quien({texto:'NSS 13958800001',archivo:'HERNANDEZ LOPEZ MARIA GUADALUPE.pdf'}),null,'el documento y el nombre del archivo no coinciden');
 assert.equal(quien({texto:'NSS 13958800001',archivo:'2.pdf'}),'w1');
 assert.equal(quien({archivo:'2.pdf'}),null,'un número suelto suele ser el consecutivo del escáner');
 assert.equal(quien({archivo:'Contrato 2 Hernandez Maria.pdf'}),'w2','número y nombre parcial de la misma persona');assert.equal(quien({archivo:'Contrato 4 Hernandez Maria.pdf'}),null);
 assert.equal(quien({archivo:'HERNANDEZ LOPEZ MARIA GUADALUPE.pdf'}),'w2');assert.equal(quien({archivo:'Maria Guadalupe Lopez Hernandez contrato firmado.pdf'}),'w3','el orden de los apellidos distingue');
 assert.equal(quien({archivo:'GARCIA DE LA CRUZ JUAN CARLOS.pdf'}),'w4');
 {const r=C.identificar({archivo:'OROZCO SOLIS BRENDA PATRICIA.pdf'},centro);assert(r.w&&r.dudoso&&r.aviso,'con palabras de más se propone, sin darlo por hecho');}
 assert.equal(quien({archivo:'HERNANDEZ.pdf'}),null);assert.equal(quien({archivo:'13958800004.pdf'}),'w4');
 assert.equal(quien({texto:'CELEBRAN POR UNA PARTE EMPRESA REPRESENTADA POR BRENDA OROZCO SOLÍS Y POR LA OTRA JUAN CARLOS GARCÍA DE LA CRUZ'}),'w4','quien representa a la empresa no es la persona contratada');
 assert.equal(quien({texto:'NSS 13958800008'}),null,'una persona de otro centro no se asigna');
 // Revisión del 28/12/2026: casos en que el contrato quedaba marcado para otra persona.
 {
  const H=[W('juan',57,'PÉREZ','LÓPEZ','JUAN',{nss:'13958801057',curp:'PELJ800101HHGRPN01'}),W('luis',15,'PÉREZ','LÓPEZ','LUIS',{nss:'13958801015',curp:'PELL820202HHGRPS02'}),W('rosa',9,'GÓMEZ','TORRES','ROSA',{nss:'13958801009',curp:'GOTR850303MHGMRS03'}),W('sin1',20,'RAMOS','VEGA','INÉS',{nss:'13958801020'}),W('sin2',21,'CRUZ','MORA','PABLO',{nss:'13958801021'})],q=o=>C.identificar(o,H);
  assert.equal(q({texto:'EN CASO DE FALLECIMIENTO DESIGNA COMO BENEFICIARIO A ROSA GÓMEZ TORRES . EL TRABAJADOR C. AJENO OTRO'}).w,null,'el beneficiario no es la persona contratada');
  assert.equal(q({texto:'Las facultades de ROSA GÓMEZ TORRES, como apoderada, constan en…'}).w,null,'el apoderado tampoco');assert.equal(q({texto:'TESTIGO C. ROSA GÓMEZ TORRES'}).w,null);
  assert.equal(q({texto:'POR LA OTRA PARTE, EL (LA) C. GÓMEZ TORRES ROSA A QUIEN EN LO SUCESIVO'}).w.id,'rosa');assert.equal(q({texto:'"EL TRABAJADOR" declara llamarse GÓMEZ TORRES ROSA, sexo F'}).w.id,'rosa');
  assert.equal(q({texto:'POR LA OTRA PARTE, EL (LA) C. PÉREZ LÓPEZ JUAN CARLOS A QUIEN EN LO SUCESIVO'}).w,null,'JUAN CARLOS no es JUAN');
  const homonimo='POR LA OTRA PARTE, EL (LA) C. PÉREZ LÓPEZ JUAN A QUIEN … número de seguridad social 99887766554, CURP PELJ550505HHGRPN09';
  for(const archivo of ['Escaneo.pdf','PEREZ LOPEZ JUAN.pdf']){const x=q({texto:homonimo,archivo});assert.equal(x.w,null,'homónimo con otro NSS y CURP');assert.match(x.aviso,/no es de PÉREZ LÓPEZ JUAN/);}
  assert.equal(q({texto:'POR LA OTRA PARTE, EL (LA) C. PÉREZ LÓPEZ JUAN A QUIEN … seguridad social 13958801058'}).w.id,'juan','un dígito mal leído no es otra persona');
  for(const archivo of ['PEREZ LOPEZ 15-10-2026.pdf','Contrato firmado PEREZ LOPEZ 15 10 26.pdf','PEREZ LOPEZ (15).pdf','PEREZ LOPEZ 15 2 .pdf','PEREZ LOPEZ 2026.pdf'])assert.equal(q({archivo}).w,null,archivo);{const x=q({archivo:'15 PEREZ LOPEZ.pdf'});assert(x.w.id==='luis'&&x.dudoso,'número y apellidos: se propone, sin marcarlo');}assert(!q({archivo:'15 PEREZ LOPEZ.pdf',texto:'POR LA OTRA PARTE, EL (LA) C. PÉREZ LÓPEZ LUIS A QUIEN'}).dudoso);
  for(const archivo of ['PEREZ LOPEZ hoja 15.jpg','PEREZ LOPEZ pag. 15.jpg','PEREZ LOPEZ FOTO15.jpg'])assert.equal(q({archivo}).w,null,archivo);
  {const J=[...H,W('jc',58,'PÉREZ','LÓPEZ','JUAN CARLOS',{nss:'13958801058'})];assert.equal(C.identificar({archivo:'PEREZ LOPEZ JUAN.pdf'},J).w,null,'pudo faltar el segundo nombre');assert.equal(C.identificar({archivo:'PEREZ LOPEZ JUAN CARLOS.pdf'},J).w.id,'jc');assert.equal(C.identificar({archivo:'PEREZ LOPEZ JUAN.pdf',texto:'seguridad social 13958801058'},[H[1],H[2],J.at(-1)]).w.id,'jc');}
  assert.equal(q({texto:'POR LA OTRA PARTE, EL (LA) C. PÉREZ LÓPEZ JUAN A QUIEN',archivo:'GOMEZ TORRES ROSA.pdf'}).w,null,'texto y archivo no coinciden');
  assert.equal(q({texto:'seguridad social 13958801020',archivo:'CRUZ MORA PABLO.pdf'}).w,null,'también sin CURP en las fichas');
  {const x=q({texto:'seguridad social 13958801057 … seguridad social 99887766554'});assert(x.w.id==='juan'&&x.dudoso,'el NSS de alguien más en el mismo archivo exige confirmar');}
 }
 /* ---------- Vigencia, tipos y separación ---------- */
 assert.equal(C.situacion(G[0],[]),'FALTA');assert.equal(C.situacion(G[0],[{fecha_doc:'2020-01-01'}]),'FIRMADO');assert.equal(C.situacion(G[4],[{fecha_doc:'2026-02-10'}]),'ANTERIOR');assert.equal(C.situacion(G[4],[{fecha_doc:'2026-09-25'}]),'FIRMADO','firma anticipada');assert.equal(C.situacion(G[4],[{fecha_doc:null}]),'FIRMADO');
 assert(C.esContrato({categoria:'OTRO',subtipo:'CONTRATO_LABORAL'})&&!C.esContrato({categoria:'OTRO',subtipo:'CONTRATO_LABORAL',anulado:true})&&!C.esContrato({categoria:'OTRO',subtipo:'CONTRATISTA'})&&!C.esContrato({categoria:'INE',subtipo:'CONTRATO'}));
 assert.equal(C.tipoReal(Buffer.from('%PDF')),'application/pdf');assert.equal(C.tipoReal(Buffer.from('<htm')),'');
 const ini='QUE CELEBRAN POR UNA PARTE ',g=C.partir([ini+'NSS 13958800001','hoja 2',ini+'NSS 13958800002','NSS 13958800002 firma',ini+'ilegible','NSS 13958800004'],centro).map(x=>[x.desde,x.hasta,x.w?.id||null]);
 assert.deepEqual(JSON.parse(JSON.stringify(g)),[[0,1,'w1'],[2,3,'w2'],[4,5,'w4']]);assert.equal(C.partir([ini+'NSS 13958800001','anexo',ini+'NSS 13958800001'],centro).length,1,'un anexo de la misma persona no se separa');
 /* ---------- Carga del centro ---------- */
 await C.abrir();assert.match($('cf-totales').textContent,/6 activos.*0 con contrato firmado.*6 sin contrato firmado/s);assert.equal(document.querySelectorAll('[data-cf-trabajador]').length,6,'por omisión sólo activos del centro');
 assert.match($('cf-contrato').parentElement.parentElement.getAttribute('style'),/repeat\(auto-fit,minmax\(150px,1fr\)\)/,'en el teléfono los filtros bajan de renglón en vez de salirse');
 const contrato=ini+'NSS 13958800001 '+'clausulas '.repeat(6);
 await elegir('cf-archivos',[pdf('a.pdf',contrato),pdf('b.pdf',contrato),pdf('Escaneo.pdf','IMG:|IMG:NSS 13958800002|IMG:'),pdf('OROZCO SOLIS BRENDA.pdf','IMG:nada'),pdf('lote.pdf',ini+'NSS 13958800004 '+'x'.repeat(50)+'|'+ini+'NSS 13958800003 '+'x'.repeat(50)),new File(['<html>'],'pagina.pdf'),pdf('danado.pdf','ROTO'),pdf('ajeno.pdf','NSS 13958800008 '+'x'.repeat(50)),new File([],'vacio.pdf'),new File(['ftypheic'],'foto.heic')]);
 const texto=filas().map(f=>f.textContent.replace(/\s+/g,' ')),de=n=>texto.find(t=>t.includes(n));
 assert.equal(filas().length,11);assert.match(de('a.pdf'),/LISTO/);assert.match(de('b.pdf'),/mismo archivo.*REPETIDO/);assert.match(de('Escaneo.pdf'),/NSS o CURP.*LISTO/);assert.match(de('OROZCO'),/nombre del archivo.*LISTO/);
 assert.match(de('pagina.pdf'),/Sólo se aceptan.*NO SE PUEDE/);assert.match(de('danado'),/dañado o incompleto/);assert.match(de('ajeno'),/Está en CENTRO DOS \(#8\).*ELIGE/);assert.match(de('vacio'),/vacío/);assert.match(de('foto.heic'),/HEIC/);
 assert.equal(texto.filter(t=>t.includes('lote.pdf')&&/hoja [12]/.test(t)).length,2,'un PDF con texto y dos contratos se separa solo');
 assert.equal(leidas,4,'los escaneos se leen aunque el archivo tenga nombre, y se deja de leer al reconocerlo');assert.equal(abiertos,0,'los lectores se cierran');
 assert.match($('cf-carga').dataset.captura,/no se han guardado/,'cerrar con archivos pendientes pregunta');assert.equal(escritos.length,0,'leer no guarda nada');assert.match($('cf-guardar').textContent,/Guardar 5 contrato/);
 assert.equal(C._estado.fila.filter(x=>x.bytes).length,0,'la lista no retiene el contenido de los archivos');
 // Uno falla al registrar: conserva su renglón y al reintentar no vuelve a subir el archivo.
 fallaInsertar=1;pulsar('#cf-guardar');await espera(()=>!C._estado.ocupado&&escritos.length===4,'guardar');assert.equal(subidas.length,5);assert.equal(filas().filter(f=>/GUARDADO/.test(f.textContent)).length,4);assert.equal(filas().filter(f=>/FALTÓ/.test(f.textContent)).length,1);
 pulsar('#cf-guardar');await espera(()=>!C._estado.ocupado&&escritos.length===5,'reintento');assert.equal(subidas.length,5,'no deja copias sueltas');assert.equal(new Set(docs.map(d=>d.trabajador_id)).size,5);
 for(const d of docs){assert.equal(d.categoria,'OTRO');assert.equal(d.subtipo,'CONTRATO_LABORAL');assert.equal(d.obra_id,'centro');assert(d.archivo.startsWith(d.trabajador_id+'/'),'la carpeta es la del trabajador');assert.equal(d.subido_por,'qa@example.test');assert.match(d.nombre_archivo,/^CONTRATO_FIRMADO_[A-Z0-9_-]+\.pdf$/i);assert.equal(d.hash.length,64);}
 assert.equal(docs.find(d=>d.trabajador_id==='w5').fecha_doc,'2026-10-01','la fecha propuesta es la del ingreso vigente');assert.equal(subidas.find(([r])=>r.startsWith('w3/'))[1],'%PDF'+ini+'NSS 13958800003 '+'x'.repeat(50),'cada persona recibe sólo sus hojas');
 assert.deepEqual([...new Set(cambios)].sort(),['w1','w2','w3','w4','w5']);assert.match($('cf-totales').textContent,/5 con contrato firmado.*1 sin contrato firmado/s);
 // Lo ya archivado no se vuelve a guardar; un segundo contrato exige marcarlo.
 pulsar('#cf-limpiar');await espera(()=>!filas().length,'vaciar');await elegir('cf-archivos',[pdf('otra vez.pdf',contrato),pdf('nuevo.pdf',contrato+' otro'),pdf('OROZCO SOLIS BRENDA PATRICIA.pdf',Array(9).fill('IMG:').join('|'))]);
 assert.match(filas().map(f=>f.textContent).find(t=>t.includes('otra vez')),/Ya está guardado en MUÑOZ.*REPETIDO/s);assert.match(filas().map(f=>f.textContent).find(t=>t.includes('nuevo.pdf')),/Ya tiene un contrato firmado.*YA TIENE/s);assert.match(filas().map(f=>f.textContent).find(t=>t.includes('PATRICIA')),/separar/);assert.equal(C._estado.fila.filter(x=>x.sel).length,0,'nada queda marcado por sí solo');
 // Un lote escaneado se separa a petición y cada hoja se lee.
 pulsar('#cf-limpiar');await espera(()=>!filas().length,'vaciar');await elegir('cf-archivos',[pdf('lote esc.pdf',['IMG:'+ini+'NSS 13958800007','IMG:','IMG:','IMG:','IMG:'+ini+'NSS 13958800006','IMG:','IMG:','IMG:'].join('|'))]);
 pulsar('[data-cf="separar"]');await espera(()=>!C._estado.ocupado&&filas().length===2,'separar');assert.match(filas()[0].textContent,/hojas 1 a 4.*ELIGE/s);assert.match(filas()[1].textContent,/hojas 5 a 8.*LISTO/s);assert.equal(abiertos,0);
 // Corregir la persona a mano; la fecha posterior a hoy no se acepta.
 cambio(filas()[0].querySelector('[data-cf-campo="w"]'),{value:'7'});assert.equal(C._estado.fila[0].w,'w7');cambio(filas()[0].querySelector('[data-cf-campo="w"]'),{value:'Perez'});assert.equal(C._estado.fila[0].w,null,'dos coincidencias no asignan');
 cambio(filas()[1].querySelector('[data-cf-campo="fecha"]'),{value:'2027-01-05'});const n=escritos.length;pulsar('#cf-guardar');await new Promise(r=>setTimeout(r,20));assert.equal(escritos.length,n);assert.match(avisos.at(-1)[1],/posterior a hoy/);
 // Fotos del mismo trabajador: un solo contrato.
 pulsar('#cf-limpiar');await espera(()=>!filas().length,'vaciar');pulsar('[data-cf-trabajador="w7"] [data-cf="subir"]');await elegir('cf-uno',[jpg('h2.jpg','2'),jpg('h1.jpg','1')]);assert.equal(filas().length,2);assert.match(filas()[0].textContent,/h1\.jpg/);
 pulsar('#cf-guardar');await espera(()=>!C._estado.ocupado&&escritos.length===n+1,'fotos');assert.equal(subidas.at(-1)[1],'%PDFFOTO|FOTO');assert.equal(docs.at(-1).trabajador_id,'w7');assert.match($('cf-totales').textContent,/6 con contrato firmado.*0 sin/s);
 // Quitar: anula con motivo, no borra.
 pregunta='x';const total=docs.length;pulsar('[data-cf-trabajador="w1"] [data-cf="anular"]');await new Promise(r=>setTimeout(r,20));assert(!docs.some(d=>d.anulado),'sin motivo no se quita');
 pregunta='SE SUBIÓ POR ERROR';pulsar('[data-cf-trabajador="w1"] [data-cf="anular"]');await espera(()=>docs.some(d=>d.anulado),'anular');assert.equal(docs.length,total);const an=docs.find(d=>d.anulado);assert.equal(an.motivo_anulacion,'SE SUBIÓ POR ERROR');assert.equal(an.anulado_por,'qa@example.test');await espera(()=>/5 con contrato/.test($('cf-totales').textContent),'totales');
 // Mientras guarda no se cierra; al cerrar se suelta la lista.
 C._estado.guardando=true;assert.equal(C.antesCerrar(),false);C._estado.guardando=false;assert.equal(C.antesCerrar(),true);assert.equal(C._estado.fila.length,0);
 // Si no se pudo consultar lo guardado, no se deja subir a ciegas.
 fallaLeer=true;await C.abrir();assert.match($('cf-lista').textContent,/No se pudieron consultar/);cambio($('cf-archivos'),{files:[pdf('a.pdf',contrato)],value:''});await new Promise(r=>setTimeout(r,20));assert.match(avisos.at(-1)[1],/Espera a que termine/);assert.equal(filas().length,0);fallaLeer=false;
 /* ---------- Revisión del 28/12/2026: guardado ---------- */
 const estado=n=>filas().find(f=>f.textContent.includes(n))?.textContent.replace(/\s+/g,' ')||'',limpia=async()=>{if(filas().length){pulsar('#cf-limpiar');await espera(()=>!filas().length,'vaciar');}},it=n=>C._estado.fila.find(x=>x.nombre===n);
 docs.length=0;escritos.length=0;subidas.length=0;await C.abrir();
 // «Separar» que encuentra un solo contrato, de otra persona: no se marca ni se queda con la del nombre del archivo.
 await elegir('cf-archivos',[pdf('OROZCO SOLIS BRENDA.pdf',['IMG:','IMG:','IMG:'+ini+'NSS 13958800001',...Array(3).fill('IMG:')].join('|'))]);assert.match(estado('OROZCO'),/6 hojas y puede traer varios.*REVISA/,'seis hojas ya pueden ser dos contratos');
 pulsar('[data-cf="separar"]');await espera(()=>!C._estado.ocupado&&!C._estado.ocupado&&/ELIGE/.test(estado('OROZCO')),'separar uno');assert.equal(it('OROZCO SOLIS BRENDA.pdf').w,null);assert.equal(it('OROZCO SOLIS BRENDA.pdf').sel,false);assert.match(estado('OROZCO'),/El documento es de MUÑOZ.*ELIGE/);
 // Un PDF largo con capa de texto también pide revisión; quitar su copia no lo marca.
 await limpia();const largo=[ini+'NSS 13958800001 '+'x'.repeat(50),...Array(8).fill('y'.repeat(60))].join('|');await elegir('cf-archivos',[pdf('largo (1).pdf',largo),pdf('largo.pdf',largo)]);assert.equal(C._estado.fila.filter(x=>x.sel).length,0);
 pulsar([...filas()].find(f=>!/REPETIDO/.test(f.textContent)).querySelector('[data-cf="sacar"]'));await espera(()=>filas().length===1,'sacar');assert.equal(C._estado.fila[0].sel,false);assert.match(filas()[0].textContent,/REVISA/);
 // Se registró pero la respuesta se perdió: al reintentar se reconoce, sin un segundo contrato ni hojas sueltas.
 await limpia();const real=box.sb.from;let perder=true;box.sb.from=t=>{const c=real(t),ins=c.insert;c.insert=x=>{ins(x);const t2=c.then;c.then=(ok,no)=>t2.call(c,v=>v).then(v=>perder?(perder=false,Promise.reject(Error('Failed to fetch'))):v).then(ok,no);return c;};return c;};
 pulsar('[data-cf-trabajador="w2"] [data-cf="subir"]');await elegir('cf-uno',[jpg('h1.jpg','a'),jpg('h2.jpg','b'),jpg('h3.jpg','c')]);pulsar('#cf-guardar');await espera(()=>!C._estado.ocupado&&/FALTÓ/.test(estado('h1.jpg')),'respuesta perdida');assert.equal(docs.length,1);
 assert.match(estado('h1.jpg'),/no sabemos si el contrato quedó guardado/);assert.doesNotMatch(estado('h1.jpg'),/no quedó en el expediente/);assert.match(avisos.at(-1)[1],/ 1 quedó pendiente: revisa el motivo/);
 pulsar('#cf-guardar');await espera(()=>!C._estado.ocupado&&/GUARDADO/.test(estado('h3.jpg')),'reconocido');assert.equal(docs.length,1);assert.equal(subidas.length,1);assert.match(avisos.at(-1)[1],/^1 contrato\(s\) guardado/);assert.match($('cf-totales').textContent,/1 con contrato firmado/);box.sb.from=real;
 await limpia();pulsar('[data-cf-trabajador="w2"] [data-cf="subir"]');await elegir('cf-uno',[jpg('h1.jpg','a'),jpg('h2.jpg','b')]);assert.match(estado('h2.jpg'),/Otra hoja de este contrato ya está guardada.*REPETIDO/);assert($('cf-guardar').disabled,'subir otra vez las mismas fotos no crea un contrato incompleto');
 // Segunda revisión: la hoja ya guardada en OTRA persona detiene el lote completo, y quitar ese contrato lo libera.
 await limpia();pulsar('[data-cf-trabajador="w3"] [data-cf="subir"]');await elegir('cf-uno',[jpg('h1.jpg','a'),jpg('h2.jpg','b')]);assert.match(estado('h1.jpg'),/Ya está guardado en HERNÁNDEZ/);assert.match(estado('h2.jpg'),/ya está guardada en HERNÁNDEZ.*REPETIDO/);assert($('cf-guardar').disabled);
 pulsar('[data-cf-trabajador="w2"] [data-cf="anular"]');await espera(()=>/LISTO/.test(estado('h1.jpg'))&&/LISTO/.test(estado('h2.jpg')),'se libera al quitarlo');assert.equal(C._estado.fila.filter(x=>x.sel).length,2);
 // Respuesta perdida y persona o fecha corregidas antes de reintentar: no dice GUARDADO con un dato que no quedó.
 {const de=box.sb.from;let perder2=true;box.sb.from=t=>{const c=de(t),ins=c.insert;c.insert=x=>{ins(x);const t2=c.then;c.then=(ok,no)=>t2.call(c,v=>v).then(v=>perder2?(perder2=false,Promise.reject(Error('Failed to fetch'))):v).then(ok,no);return c;};return c;};
  await limpia();const n1=docs.length;await elegir('cf-archivos',[pdf('perdido.pdf','NSS 13958800004 '+'x'.repeat(50))]);pulsar('#cf-guardar');await espera(()=>!C._estado.ocupado&&/FALTÓ/.test(estado('perdido')),'perdida');cambio(filas()[0].querySelector('[data-cf-campo="fecha"]'),{value:'2026-03-15'});pulsar('#cf-guardar');await espera(()=>!C._estado.ocupado&&/REPETIDO/.test(estado('perdido')),'dato corregido');
  assert.equal(docs.length,n1+1);assert.match(estado('perdido'),/Ya está guardado en GARCÍA DE LA CRUZ JUAN CARLOS con fecha 10\/02\/2026\. Para guardarlo con otros datos, quítalo primero/);assert.match(avisos.at(-1)[1],/No se guardó nada/);pulsar('[data-cf-trabajador="w4"] [data-cf="anular"]');await espera(()=>/LISTO/.test(estado('perdido')),'liberado');box.sb.from=de;
  // Sin poder comprobar repetidos no se guarda.
  const n2=docs.length,rep=box.sb.from;box.sb.from=t=>{const c=rep(t);c.in=()=>({then:(ok)=>Promise.resolve({data:null,error:{message:'sin conexión'}}).then(ok)});return c;};pulsar('#cf-guardar');await espera(()=>!C._estado.ocupado&&/No se pudo comprobar/.test(avisos.at(-1)[1]),'obligatorio');assert.equal(docs.length,n2);box.sb.from=rep;
  pulsar('#cf-guardar');await espera(()=>docs.length===n2+1,'ahora sí');await espera(()=>!C._estado.ocupado,'libre');assert.equal(docs.at(-1).fecha_doc,'2026-03-15');docs.splice(0,docs.length,...docs.filter(d=>d.trabajador_id==='w2'&&d.anulado));docs[0].anulado=false;C.antesCerrar();await C.abrir();}
 // «Subir» en el renglón equivocado: el texto del PDF dice de quién es.
 pulsar('[data-cf-trabajador="w5"] [data-cf="subir"]');await elegir('cf-uno',[pdf('otro.pdf','NSS 13958800001 '+'x'.repeat(50))]);assert.match(estado('otro.pdf'),/datos de otra persona.*OROZCO SOLÍS BRENDA.*REVISA/);assert($('cf-guardar').disabled);
 // Si el lector de imágenes falla, el nombre del archivo solo no basta.
 await limpia();{const l=window.PLATINUM_LECTURA_HIBRIDA.abrirLector;window.PLATINUM_LECTURA_HIBRIDA.abrirLector=async()=>{throw Error('no respondió');};await elegir('cf-archivos',[pdf('OROZCO SOLIS BRENDA.pdf','IMG:x')]);assert.match(estado('OROZCO'),/No se pudo leer la imagen.*REVISA/);window.PLATINUM_LECTURA_HIBRIDA.abrirLector=l;}
 // Verificación final: la hoja 1 contradice el nombre y las demás hojas con ese nombre no se dan por buenas.
 await limpia();{const antes=box.createImageBitmap,img=[];const L=window.PLATINUM_LECTURA_HIBRIDA.abrirLector;window.PLATINUM_LECTURA_HIBRIDA.abrirLector=async()=>({leer:async()=>img.length?'':(img.push(1),'NSS 13958800001'),cerrar:async()=>{}});
  await elegir('cf-archivos',[jpg('OROZCO SOLIS BRENDA 1.jpg','1')]);await elegir('cf-archivos',[jpg('OROZCO SOLIS BRENDA 2.jpg','2'),jpg('OROZCO SOLIS BRENDA 3.jpg','3')]);window.PLATINUM_LECTURA_HIBRIDA.abrirLector=L;box.createImageBitmap=antes;
  assert.match(estado('BRENDA 1'),/El documento es de MUÑOZ.*ELIGE/);for(const n of ['BRENDA 2','BRENDA 3'])assert.match(estado(n),/Otro archivo con este nombre.*REVISA/);assert($('cf-guardar').disabled);}
 // Escaneo con marca de la aplicación o anexo con texto: también se lee la imagen.
 await limpia();{const L=window.PLATINUM_LECTURA_HIBRIDA.abrirLector;window.PLATINUM_LECTURA_HIBRIDA.abrirLector=async()=>({leer:async()=>'NSS 13958800001',cerrar:async()=>{}});await elegir('cf-archivos',[pdf('OROZCO SOLIS BRENDA.pdf','Digitalizado con una aplicación de escaneo de prueba|'+'anexo '.repeat(40))]);window.PLATINUM_LECTURA_HIBRIDA.abrirLector=L;assert.match(estado('OROZCO'),/El documento es de MUÑOZ/);}
 // «Subir» con el contrato de esa persona y el de otra, o con un escaneo largo: pide revisarlo.
 await limpia();pulsar('[data-cf-trabajador="w5"] [data-cf="subir"]');await elegir('cf-uno',[pdf('dos.pdf',ini+'NSS 13958800005 '+'x'.repeat(150)+'|'+ini+'NSS 13958800001 '+'x'.repeat(150))]);assert.match(estado('dos.pdf'),/datos de otra persona.*REVISA/);
 await limpia();pulsar('[data-cf-trabajador="w5"] [data-cf="subir"]');await elegir('cf-uno',[pdf('largo5.pdf',Array(7).fill('IMG:').join('|'))]);assert.match(estado('largo5.pdf'),/7 hojas y puede traer varios.*REVISA/);
 // Respuesta perdida y luego se quita una foto que era de otra persona: no se da por guardado lo que quedó con esa hoja.
 {const de=box.sb.from;let falta=true;box.sb.from=t=>{const c=de(t),ins=c.insert;c.insert=x=>{ins(x);const t2=c.then;c.then=(ok,no)=>t2.call(c,v=>v).then(v=>falta?(falta=false,Promise.reject(Error('Failed to fetch'))):v).then(ok,no);return c;};return c;};
  for(const quien of ['k1.jpg','k3.jpg']){falta=true;await limpia();const n0=docs.length;pulsar('[data-cf-trabajador="w5"] [data-cf="subir"]');await elegir('cf-uno',[jpg('k1.jpg','k1'),jpg('k2.jpg','k2'),jpg('k3.jpg','k3')]);pulsar('#cf-guardar');await espera(()=>!C._estado.ocupado&&/FALTÓ/.test(estado('k2.jpg')),'perdida');
   pulsar(filas().find(f=>f.textContent.includes(quien)).querySelector('[data-cf="sacar"]'));await espera(()=>filas().length===2&&/REPETIDO/.test(estado('k2.jpg')),'no da por hecho');assert(filas().every(f=>/REPETIDO/.test(f.textContent)));assert.equal(docs.length,n0+1);docs.pop();}
  box.sb.from=de;C.antesCerrar();await C.abrir();}
 // Fecha tecleada: sin redibujar, común a las fotos y completa antes de guardar.
 await limpia();pulsar('[data-cf-trabajador="w3"] [data-cf="subir"]');await elegir('cf-uno',[jpg('f1.jpg','f'),jpg('f2.jpg','g')]);
 {const campos=()=>[...document.querySelectorAll('[data-cf-campo="fecha"]')],c=campos()[1],boton=$('cf-guardar');cambio(c,{value:'0002-05-20'});await new Promise(r=>setTimeout(r,5));assert(campos()[1]===c,'teclear no destruye el campo');pulsar('#cf-guardar');await new Promise(r=>setTimeout(r,10));assert.match(avisos.at(-1)[1],/incompleta/);
  cambio(c,{value:''});pulsar('#cf-guardar');await new Promise(r=>setTimeout(r,10));assert.match(avisos.at(-1)[1],/falta la fecha/);cambio(c,{value:'2026-05-20'});assert.equal(campos()[0].value,'2026-05-20');pulsar('#cf-guardar');await espera(()=>docs.length===2,'fecha');assert.equal(docs.at(-1).fecha_doc,'2026-05-20');assert($('cf-guardar')===boton,'el botón de guardar es siempre el mismo');}
 await espera(()=>!C._estado.ocupado,'libre');
 // Alta de otra persona con la ventana abierta.
 await limpia();G.push(W('nuevo',30,'ALTA','EN VIVO','ZOE',{nss:'13958800030'}));await elegir('cf-archivos',[pdf('vivo.pdf','NSS 13958800030 '+'x'.repeat(50))]);assert.match(filas()[0].innerHTML,/30 · ALTA EN VIVO ZOE/);pulsar('#cf-guardar');await espera(()=>docs.length===3,'alta en vivo');assert.equal(docs.at(-1).trabajador_id,'nuevo');await espera(()=>!C._estado.ocupado,'libre');
 await limpia();await elegir('cf-archivos',[pdf('se fue.pdf','NSS 13958800030 otro '+'x'.repeat(50))]);cambio(filas()[0].querySelector('[data-cf-campo="sel"]'),{checked:true});await espera(()=>!$('cf-guardar').disabled,'marcado');G.pop();C._estado.personas.delete('nuevo');pulsar('#cf-guardar');await espera(()=>!C._estado.ocupado&&/ya no está en el centro/.test(estado('se fue')),'aviso');assert.equal(docs.length,3);
 C.antesCerrar();
 /* ---------- Sin permiso de edición ---------- */
 editor=false;await C.abrir();assert(!$('cf-archivos')&&!document.querySelector('[data-cf="anular"],[data-cf="subir"]')&&document.querySelector('[data-cf="ver"]'),'quien sólo consulta ve y descarga');editor=true;
 box.SOLO_CONTRATOS=true;await C.abrir();assert(!$('cf-archivos'),'la cuenta de sólo contratos nunca sube');box.SOLO_CONTRATOS=false;
 /* ---------- Ficha ---------- */
 $('modal').innerHTML='<div id="ficha"><p>EXPEDIENTE</p></div>';const cuerpo=$('ficha');Object.defineProperty(window.Node.prototype,'isConnected',{configurable:true,get(){return document.documentElement.contains(this);}});
 await C.montarFicha(cuerpo,G[0],()=>true,true);const caja=cuerpo.querySelector('[data-cf-ficha]');assert.equal(cuerpo.firstElementChild,caja);assert.match(caja.textContent,/Sin contrato firmado guardado/);
 const sube=async files=>{const i=caja.querySelector('[data-cff-archivo]');cambio(i,{files});};const antes=docs.length;
 await sube([pdf('x.pdf','uno'),jpg('y.jpg')]);assert.match(caja.dataset.captura,/todavía no se ha guardado/);pulsar(caja.querySelector('[data-cff="guardar"]'));await espera(()=>/Elige un solo PDF/.test(avisos.at(-1)[1]),'mezcla');assert.equal(docs.length,antes);
 await sube([pdf('x.pdf','contrato nuevo')]);fallaInsertar=1;const s0=subidas.length;pulsar(caja.querySelector('[data-cff="guardar"]'));await espera(()=>/no quedó en el expediente/.test(avisos.at(-1)[1]),'falla');await espera(()=>!caja.querySelector('[data-cff="guardar"]').disabled,'libre');
 pulsar(caja.querySelector('[data-cff="guardar"]'));await espera(()=>docs.length===antes+1,'ficha');assert.equal(subidas.length,s0+1,'el reintento usa la copia que ya subió');assert.equal(docs.at(-1).trabajador_id,'w1');assert.equal(docs.at(-1).fecha_doc,'2026-02-10');await espera(()=>caja.dataset.captura==='','listo');
 await sube([pdf('x.pdf',contrato+' otro distinto')]);docs.push({id:'z',trabajador_id:'w2',obra_id:'centro',categoria:'OTRO',subtipo:'CONTRATO_LABORAL',anulado:false,hash:crypto.createHash('sha256').update('%PDF'+contrato+' otro distinto').digest('hex')});pulsar(caja.querySelector('[data-cff="guardar"]'));await espera(()=>/expediente de otra persona/.test(avisos.at(-1)[1]),'ajeno');
 // Pasar a otra sección mientras guarda no cancela lo que ya se pidió.
 {let sigue=true;const otra=document.createElement('div');cuerpo.append(otra);await C.montarFicha(otra,G[3],()=>sigue,false);const c2=otra.querySelector('[data-cf-ficha]'),n0=docs.length;cambio(c2.querySelector('[data-cff-archivo]'),{files:[jpg('p1.jpg','p'),jpg('p2.jpg','q')]});pulsar(c2.querySelector('[data-cff="guardar"]'));sigue=false;otra.remove();await espera(()=>docs.length===n0+1,'sigue guardando');assert.equal(docs.at(-1).trabajador_id,'w4');await espera(()=>/GARCÍA DE LA CRUZ JUAN CARLOS guardado/.test(avisos.at(-1)[1]),'aviso con nombre');}
 // En la ficha, un PDF con datos de otra persona se pregunta antes de guardar.
 {await sube([pdf('ajeno.pdf','NSS 13958800004 '+'x'.repeat(50))]);confirma=false;const n0=docs.length;pulsar(caja.querySelector('[data-cff="guardar"]'));await espera(()=>/trae datos de otra persona[\s\S]*MUÑOZ/.test(preguntas.at(-1)||'')&&!caja.querySelector('[data-cff="guardar"]').disabled,'pregunta');assert.equal(docs.length,n0);confirma=true;pulsar(caja.querySelector('[data-cff="cancelar"]'));}
 // La otra sección de la ficha muestra que se está guardando y, al terminar, el contrato; no permite una segunda subida.
 {const a=document.createElement('div'),b=document.createElement('div');cuerpo.append(a);let enA=true;await C.montarFicha(a,G[2],()=>enA,false);const n0=docs.length,ca=a.querySelector('[data-cf-ficha]');cambio(ca.querySelector('[data-cff-archivo]'),{files:[pdf('dos.pdf','ficha en dos secciones')]});
  const subir=box.sb.storage.from;let soltar;box.sb.storage.from=()=>({upload:async(r,x)=>{await new Promise(ok=>{soltar=ok;});return subir().upload(r,x);},createSignedUrl:subir().createSignedUrl});pulsar(ca.querySelector('[data-cff="guardar"]'));await espera(()=>soltar,'subiendo');enA=false;a.remove();cuerpo.append(b);const m=C.montarFicha(b,G[2],()=>true,false);
  assert.match(b.textContent,/Guardando el contrato firmado/);assert(!b.querySelector('[data-cff="elegir"]'));soltar();await m;assert.equal(docs.length,n0+1);assert.match(b.textContent,/CONTRATO_FIRMADO_3_/);box.sb.storage.from=subir;b.remove();}
 pulsar(caja.querySelector('[data-cff="ver"]'));await espera(()=>ventanas.length&&ventanas.at(-1).location.href,'ver');assert.match(ventanas.at(-1).location.href,/ficticio\.test\/w1\//);
 console.log('PASS contratos firmados: identificación sin suposiciones, repetidos, separación, reintento sin copias, fotos, anulación con motivo, permisos y ficha.');
 process.exit(0);
})().catch(e=>{console.error(e.stack,avisos.slice(-3));process.exit(1);});
