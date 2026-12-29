/* Contratos firmados (2026-12-28): carga, consulta y control de los contratos escaneados con firma. Hasta aquí la plataforma sólo
   generaba el formato; no había dónde guardar el firmado y por eso la cuenta de sólo contratos no tenía ninguno que ver.
   Cada contrato es un PDF en el expediente del trabajador (documentos: categoría OTRO, subtipo CONTRATO_LABORAL, que es lo que el
   servidor reconoce como contrato para esa cuenta). Las fotos se juntan en un solo PDF. No se borra nada: «Quitar» anula con motivo.
   No cambia ficha, sueldo, tipo ni vigencia del contrato: archivar un papel firmado no modifica datos.
   A quién pertenece: NSS o CURP dentro del documento, luego el nombre del archivo, luego el nombre dentro del documento. Si dos datos
   señalan a personas distintas, o sólo hay un número suelto («12.pdf» suele ser el consecutivo del escáner), no se asigna: se elige. */
(function(root){
 'use strict';
 const CATEGORIA='OTRO',SUBTIPO='CONTRATO_LABORAL',ES_CONTRATO=/^CONTRATO([ _-]|$)/i,MAXIMO=50*1024*1024,LADO=2200,VARIOS=6;
 const COLUMNAS='id,trabajador_id,obra_id,categoria,subtipo,fecha_doc,archivo,nombre_archivo,subido_por,created_at,hash,anulado';
 const $i=id=>document.getElementById(id),falla=e=>typeof textoError==='function'?textoError(e):String(e?.message??e??'');
 const editor=()=>typeof puedeEditarTrabajador==='function'&&puedeEditarTrabajador()&&!(typeof SOLO_CONTRATOS!=='undefined'&&SOLO_CONTRATOS);
 const plano=t=>String(t??'').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z0-9]+/g,' ').trim();
 const junto=t=>plano(t).replace(/ /g,'');
 // Confusiones del lector de imágenes entre letras y números: se aplican igual al texto y a la clave que se busca.
 const canon=t=>junto(t).replace(/[OQD]/g,'0').replace(/[IL]/g,'1').replace(/Z/g,'2').replace(/S/g,'5').replace(/G/g,'6').replace(/B/g,'8');
 const mayusculas=w=>[w?.primer_apellido,w?.segundo_apellido,w?.nombres].filter(Boolean).join(' ').trim();
 const ingreso=w=>String(w?.fecha_reingreso||w?.fecha_alta||'').slice(0,10);
 const dias=(iso,n)=>{const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const esContrato=d=>!!d&&!d.anulado&&String(d.categoria||'').toUpperCase()===CATEGORIA&&ES_CONTRATO.test(String(d.subtipo||''));

 /* ---------- Núcleo sin pantalla ---------- */
 // Un contrato de antes del reingreso ampara la relación anterior, no la vigente (15 días de margen por firmas anticipadas).
 function situacion(w,contratos){
  if(!contratos?.length)return 'FALTA';
  const re=String(w?.fecha_reingreso||'').slice(0,10);if(!re)return 'FIRMADO';
  const limite=dias(re,-15);
  return contratos.some(d=>!d.fecha_doc||String(d.fecha_doc).slice(0,10)>=limite)?'FIRMADO':'ANTERIOR';
 }
 const unicos=xs=>[...new Map(xs.map(w=>[w.id,w])).values()];
 function porClave(texto,personas){
  const exacto=junto(texto),dudoso=canon(texto);if(!exacto)return [];
  const claves=w=>[[String(w.nss||'').replace(/\D/g,''),11],[junto(w.curp),18]].filter(([k,n])=>k.length===n).map(([k])=>k);
  const xs=personas.filter(w=>claves(w).some(k=>exacto.includes(k)));
  return unicos(xs.length?xs:personas.filter(w=>claves(w).some(k=>dudoso.includes(canon(k)))));
 }
 // NSS (con su rótulo) y CURP que se leen en el documento, sean o no de alguien del centro.
 function clavesLeidas(texto){
  const distintas=xs=>xs.reduce((ys,x)=>ys.some(y=>cerca(x,y))?ys:[...ys,x],[]);
  return {nss:distintas([...plano(texto).matchAll(/(?:SEGURIDAD SOCIAL|NSS|IMSS)[^0-9]{0,20}(\d{11})(?!\d)/g)].map(m=>m[1])),curp:distintas(junto(texto).match(/[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z0-9]\d/g)||[])};
 }
 // Un solo carácter de diferencia es error de lectura, no otra persona.
 const cerca=(a,b)=>{const x=canon(a),y=canon(b);return x.length===y.length&&[...x].filter((c,i)=>c!==y[i]).length<=1;};
 // El documento trae un NSS o CURP que no es de esta persona: un homónimo, o el contrato de alguien más.
 const ajeno=(w,k)=>[...k.nss.map(x=>[x,w.nss]),...k.curp.map(x=>[x,w.curp])].length>0&&!k.nss.some(x=>w.nss&&cerca(x,w.nss))&&!k.curp.some(x=>w.curp&&cerca(x,w.curp));
 const misma=(a,b)=>a.id===b.id||['curp','nss'].some(k=>junto(a[k])&&junto(a[k])===junto(b[k]));
 /* Nombre de la persona contratada: sólo cuenta donde el contrato la presenta («por la otra parte, el (la) C. …», «declara llamarse …») y
    completo. Beneficiario, testigos y representante de la empresa también pueden ser trabajadores y no son de quien es el contrato. */
 const PRESENTA=/ (POR LA OTRA( PARTE)?( EL LA| EL| LA)?( C| CIUDADANO| CIUDADANA| SR| SRA| SENOR| SENORA)?|LLAMARSE) $/,SIGUE=/^ ?(A QUIEN|QUIEN|SEXO|EN LO SUCESIVO|EN ADELANTE|DE NACIONALIDAD|$)/;
 function porNombreEnTexto(texto,personas){
  const t=' '+plano(texto)+' ',xs=[];
  for(const w of personas){
   const a=plano(mayusculas(w)),b=plano([w.nombres,w.primer_apellido,w.segundo_apellido].filter(Boolean).join(' '));
   if(a.split(' ').length<3)continue;
   let propio=false;
   for(const n of new Set([a,b]))for(let i=t.indexOf(' '+n+' ');i>=0&&!propio;i=t.indexOf(' '+n+' ',i+1))if(PRESENTA.test(t.slice(Math.max(0,i-50),i+1))&&SIGUE.test(t.slice(i+n.length+1)))propio=true;
   if(propio)xs.push(w);
  }
  return unicos(xs);
 }
 const RUIDO=new Set(['CONTRATO','CONTRATOS','FIRMADO','FIRMADOS','FIRMADA','LABORAL','INDIVIDUAL','TRABAJO','DE','DEL','LA','LAS','LOS','Y','PDF','JPG','JPEG','PNG','ESCANEO','ESCANEADO','SCAN','COPIA','NO','NUM','NUMERO','TRABAJADOR','OBRA','DETERMINADA','TIEMPO','INDETERMINADO','PLATINUM','JIRE','PAGINA','PAG','HOJA','FOTO','IMG']);
 function porArchivo(nombre,personas){
  const base=String(nombre||'').replace(/\.[A-Za-z0-9]{2,4}$/,''),clave=porClave(base,personas);
  if(clave.length)return {xs:clave,via:'CLAVE_ARCHIVO'};
  const trozos=plano(base).split(' ').filter(Boolean),letras=trozos.filter(x=>!/\d/.test(x)&&!RUIDO.has(x)&&x.length>1);
  if(letras.length<2)return {xs:[],via:''};
  // Una fecha, un año o el «(2)» de una copia no son el número del trabajador; con varios números no se adivina cuál es.
  const sueltos=plano(base.replace(/\(\d+\)|(?:HOJA|PAGINA|PAG|FOTO|IMG|SCAN|ESCANEO)[^A-Z0-9]*\d+|\d{1,4}([-_. ])\d{1,2}\1\d{2,4}/gi,' ')).split(' ').filter(x=>/^\d{1,5}$/.test(x)&&!/^(19|20)\d\d$/.test(x)),numero=sueltos.length===1?sueltos:[];
  const piezas=w=>plano(mayusculas(w)).split(' ').filter(x=>x.length>1&&!RUIDO.has(x)),cuantas=(xs,x)=>xs.filter(y=>y===x).length;
  const dentro=(a,b)=>a.every(x=>cuantas(a,x)<=cuantas(b,x)),limpio=t=>plano(t).split(' ').filter(x=>x.length>1&&!RUIDO.has(x)).join(' '),corrido=' '+letras.join(' ')+' ';
  // Apellidos en su orden: «PÉREZ LÓPEZ» y «LÓPEZ PÉREZ» son personas distintas.
  const enOrden=w=>corrido.includes(' '+limpio([w.primer_apellido,w.segundo_apellido].filter(Boolean).join(' '))+' ');
  const completos=unicos(personas.filter(w=>{const p=piezas(w);return p.length>=3&&dentro(p,letras)&&enOrden(w);}));
  const exactos=completos.filter(w=>dentro(letras,piezas(w)));
  // «PÉREZ TORRES JUAN» también puede ser JUAN CARLOS sin su segundo nombre: con los dos en el centro, decide el contenido.
  if(exactos.length)return {xs:unicos([...exactos,...personas.filter(w=>dentro(letras,piezas(w))&&enOrden(w))]),via:'NOMBRE_ARCHIVO'};
  // Nombre incompleto: sólo vale si además trae el número de esa misma persona.
  const parcial=numero.length?personas.filter(w=>w.no_trab!=null&&numero.includes(String(Number(w.no_trab)))&&dentro(letras,piezas(w))):[];
  if(parcial.length)return {xs:unicos(parcial),via:'NUMERO_Y_NOMBRE'};
  // Con palabras de más puede ser otra persona (JUAN y JUAN CARLOS): se propone, pero hay que confirmarla.
  return completos.length?{xs:completos,via:'NOMBRE_ARCHIVO',dudoso:true}:{xs:[],via:''};
 }
 // Con varias fichas de la misma persona (mismo CURP o NSS) se propone la vigente.
 function una(xs){
  if(xs.length<2)return xs[0]||null;
  const misma=new Set(xs.map(w=>junto(w.curp)||junto(w.nss)||w.id)).size===1,vivos=xs.filter(w=>w.estatus!=='BAJA');
  return misma&&vivos.length===1?vivos[0]:null;
 }
 const DISTINTOS=(d,f)=>({w:null,via:'',nombrado:f.id,aviso:`El documento es de ${mayusculas(d)}, pero el archivo se llama como ${mayusculas(f)}. Ábrelo y elige.`});
 function identificar({texto='',archivo=''},personas){
  const dentro=porClave(texto,personas),fuera=porArchivo(archivo,personas),d=una(dentro),f=una(fuera.xs),leidas=clavesLeidas(texto);
  if(dentro.length){
   if(!d)return {w:null,via:'',aviso:'El documento trae datos de varias personas. Elige de quién es.'};
   if(f&&!misma(f,d))return DISTINTOS(d,f);
   if(leidas.nss.length>1||leidas.curp.length>1)return {w:d,via:'CLAVE_DOCUMENTO',dudoso:true,aviso:'El documento trae también el NSS o CURP de otra persona. Ábrelo y márcalo sólo si es un contrato de esta persona.'};
   return {w:d,via:'CLAVE_DOCUMENTO',aviso:''};
  }
  const nombres=porNombreEnTexto(texto,personas),n=una(nombres),x=n||f;
  if(n&&f&&!fuera.dudoso&&!misma(n,f))return DISTINTOS(n,f);
  if(x&&ajeno(x,leidas))return {w:null,via:'',nombrado:f?.id,aviso:`El contrato trae un NSS o CURP que no es de ${mayusculas(x)}. Ábrelo y elige.`};
  if(f&&fuera.via==='NUMERO_Y_NOMBRE'&&!(n&&misma(n,f)))return {w:f,via:fuera.via,dudoso:true,aviso:'El número del archivo puede ser de hoja o consecutivo. Confirma que sea esta persona y márcalo.'};
  if(f&&!fuera.dudoso)return {w:f,via:fuera.via,aviso:''};
  if(n)return {w:n,via:'NOMBRE_DOCUMENTO',aviso:''};
  if(fuera.xs.length>1&&!fuera.dudoso)return {w:null,via:'',aviso:'Hay varias personas con ese nombre. Elige de quién es.'};
  if(f)return {w:f,via:fuera.via,dudoso:true,aviso:'El nombre del archivo trae otras palabras. Confirma que sea esta persona y márcalo.'};
  return {w:null,via:'',aviso:nombres.length>1?'El documento trae el nombre de varias personas. Elige de quién es.':''};
 }
 // Quien eligió a la persona a mano también puede equivocarse de renglón: el texto del documento dice si es de alguien más.
 function deOtra(texto,w,personas){
  if(!String(texto||'').trim())return false;const o=identificar({texto},personas);
  return !!o.aviso||(o.w?!misma(o.w,w):ajeno(w,clavesLeidas(texto)));
 }
 const VIAS={CLAVE_DOCUMENTO:'NSS o CURP del contrato',CLAVE_ARCHIVO:'NSS o CURP en el nombre del archivo',NOMBRE_ARCHIVO:'nombre del archivo',NUMERO_Y_NOMBRE:'número y nombre del archivo',NOMBRE_DOCUMENTO:'nombre escrito en el contrato',MANUAL:'elegido a mano',MANUAL_REVISAR:'elegido a mano'};
 const INICIO=/CELEBRAN (POR|DE) (UNA PARTE|UN LADO)/;
 /* Varios contratos en un solo PDF: cada uno empieza en la hoja donde las partes lo celebran, o donde aparece otra persona. */
 function partir(textos,personas){
  const grupos=[];let g=null;
  textos.forEach((t,i)=>{
   const inicio=INICIO.test(plano(t)),w=una(porClave(t,personas))||(inicio?una(porNombreEnTexto(t,personas)):null);
   if(!g||(inicio&&(g.inicio||g.w))||(w&&g.w&&w.id!==g.w.id)){g={desde:i,hasta:i,w:null,inicio:false};grupos.push(g);}
   g.hasta=i;g.inicio=g.inicio||inicio;if(w&&!g.w)g.w=w;
  });
  // Un anexo de la misma persona sigue siendo parte de su contrato.
  return grupos.reduce((xs,g)=>{const u=xs[xs.length-1];if(u&&u.w&&g.w&&u.w.id===g.w.id)u.hasta=g.hasta;else xs.push(g);return xs;},[]);
 }
 function tipoReal(b){
  if(b[0]===0x25&&b[1]===0x50&&b[2]===0x44&&b[3]===0x46)return 'application/pdf';
  if(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)return 'image/jpeg';
  if(b[0]===0x89&&b[1]===0x50&&b[2]===0x4e&&b[3]===0x47)return 'image/png';
  return '';
 }

 /* ---------- Lectura y armado de archivos ---------- */
 async function abrirPdf(datos){
  try{return await pdfjsLib.getDocument({data:new Uint8Array(datos.slice(0))}).promise;}
  catch(e){throw Error(/password/i.test(e?.name+' '+e?.message)?'El PDF tiene contraseña. Guárdalo sin contraseña y vuelve a subirlo.':'El PDF está dañado o incompleto. Vuelve a escanearlo.');}
 }
 async function textoHoja(doc,p){const c=await(await doc.getPage(p)).getTextContent();return c.items.map(x=>x.str).join(' ');}
 async function hojaImagen(doc,p){
  const h=await doc.getPage(p),b=h.getViewport({scale:1}),escala=Math.min(2.4,Math.sqrt(3.5e6/(b.width*b.height))),v=h.getViewport({scale:escala}),c=document.createElement('canvas');
  c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);await h.render({canvasContext:c.getContext('2d'),viewport:v}).promise;return c;
 }
 async function fotoLienzo(file){
  let img;try{img=await createImageBitmap(file,{imageOrientation:'from-image'});}catch(_){throw Error('No se pudo abrir la imagen. Vuelve a tomarla o guárdala como JPG.');}
  const k=Math.min(1,LADO/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);img.close?.();return c;
 }
 // Las fotos de un contrato quedan en un solo PDF carta, en el orden de la lista.
 async function fotosAPdf(files){
  const pdf=await PDFLib.PDFDocument.create({updateMetadata:false});
  for(const f of files){
   const c=await fotoLienzo(f),b=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));if(!b)throw Error('No se pudo preparar la imagen '+f.name+'.');
   const j=await pdf.embedJpg(await b.arrayBuffer()),horizontal=j.width>j.height,W=horizontal?792:612,H=horizontal?612:792,k=Math.min(W/j.width,H/j.height),h=pdf.addPage([W,H]);
   h.drawImage(j,{x:(W-j.width*k)/2,y:(H-j.height*k)/2,width:j.width*k,height:j.height*k});
  }
  return new Uint8Array(await pdf.save());
 }

 /* ---------- Datos ---------- */
 let contratos=[],leidos=false;
 const st={fila:[],sigue:0,ocupado:false,guardando:false,cancelar:false,abierta:0,personas:new Map(),etiquetas:new Map(),marcas:new Set(),desde:0,omitidos:[],imprimiendo:false};
 const deTrabajador=(id,lista=contratos)=>lista.filter(d=>d.trabajador_id===id);
 // Todos los centros visibles: si la persona se trasladó, su contrato quedó en el centro anterior y sigue siendo suyo.
 async function leer(trabajador){
  const r=await fetchAllRows(()=>{const q=sb.from('documentos').select(COLUMNAS).eq('categoria',CATEGORIA).eq('anulado',false);return trabajador?q.eq('trabajador_id',trabajador):q;});
  if(r.error)throw Error(r.error.message||'No se pudieron leer los contratos.');
  return (r.data||[]).filter(esContrato).sort((a,b)=>String(b.fecha_doc||b.created_at).localeCompare(String(a.fecha_doc||a.created_at)));
 }
 async function url(d,descargar){
  const r=await sb.storage.from('expedientes').createSignedUrl(d.archivo,120,descargar?{download:d.nombre_archivo||'Contrato.pdf'}:undefined);
  if(r.error||!r.data?.signedUrl)throw Error('No se pudo abrir el contrato: '+(r.error?.message||'el archivo no está disponible.'));
  return r.data.signedUrl;
 }
 async function ver(d,descargar){
  if(descargar){const a=document.createElement('a');a.href=await url(d,true);a.rel='noopener';document.body.appendChild(a);a.click();a.remove();return;}
  // La pestaña se abre con el clic; pedirla después de esperar al servidor la bloquearía el navegador.
  const v=root.open('','_blank');if(!v)throw Error('Tu navegador bloqueó la ventana. Permite ventanas emergentes para ver el contrato.');
  try{v.opener=null;const u=await url(d);v.location.href=u;}catch(e){v.close();throw e;}
 }
 async function quitar(d,b){
  if(!editor())throw Error('Tu usuario no puede modificar expedientes.');
  const m=prompt(`¿Quitar este contrato firmado?\n\n${d.nombre_archivo||''}\n\nNo se borra: deja de aparecer en la ficha y en el portal de contratos, y queda registrado quién lo quitó y por qué.\n\nEscribe el motivo:`);
  if(m===null)return false;if(m.trim().length<3)throw Error('Escribe el motivo para quitarlo.');
  // La ventana no se cierra a medias, y si se pierde la respuesta se comprueba si quedó antes de decir que no (ver 114).
  let hecho=false;
  await ocupado(b,async()=>{
   markWrite();
   const r=await guardarCambio('documentos',d.id,{anulado:true,anulado_por:USER.email,anulado_en:new Date().toISOString(),motivo_anulacion:m.trim().toUpperCase()},null,{filtro:q=>q.eq('anulado',false)});
   if(r.error&&!r.actual?.anulado)throw Error(falla(r.error));
   contratos=contratos.filter(x=>x.id!==d.id);root.PLATINUM_FICHA?.documentosCambiaron?.([d.trabajador_id]);hecho=true;
  },'Quitando…');
  return hecho;
 }
 async function repetidos(huellas){
  const hs=[...new Set(huellas.filter(Boolean))],xs=[];
  for(let i=0;i<hs.length;i+=50){const r=await sb.from('documentos').select(COLUMNAS).eq('anulado',false).in('hash',hs.slice(i,i+50));if(r.error)throw Error(r.error.message);xs.push(...(r.data||[]));}
  return new Map(xs.map(d=>[d.hash,d]));
 }
 /* Sube el archivo y lo registra. Al reintentar se usa la copia que ya había subido, para no dejar archivos sueltos. */
 async function archivar(w,item){
  const nombre=('CONTRATO_FIRMADO_'+(w.no_trab??'')+'_'+mayusculas(w)).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'_').slice(0,90)+'_'+(item.fecha||'SIN_FECHA')+'.pdf';
  if(!item.ruta?.startsWith(w.id+'/')){
   const ruta=`${w.id}/CONTRATO_FIRMADO/${Date.now()}_${nombre.slice(-80)}`;
   const r=await sb.storage.from('expedientes').upload(ruta,new Blob([item.bytes],{type:'application/pdf'}),{upsert:false,contentType:'application/pdf'}).then(x=>x,e=>({error:e}));
   if(r.error)throw Error(/exceed|too large|maximum|413/i.test(r.error.message||'')?'El servidor no aceptó el tamaño del archivo. Escanéalo en blanco y negro o a 200 puntos.':'No subió el archivo: '+falla(r.error));
   item.ruta=ruta;
  }
  const fila={trabajador_id:w.id,obra_id:w.obra_id,categoria:CATEGORIA,subtipo:SUBTIPO,fecha_doc:item.fecha||null,archivo:item.ruta,nombre_archivo:nombre,subido_por:USER.email,hash:item.hash||'',mime_type:'application/pdf'};
  const r=await sb.from('documentos').insert(fila).select(COLUMNAS).single().then(x=>x,e=>({error:e}));
  // Sin respuesta no se afirma que faltó: al volver a guardar se busca primero su huella y no se repite.
  if(r.error)throw Error(sinRespuesta(r.error)?'Se cortó la conexión y no sabemos si el contrato quedó guardado. Vuelve a presionar «Guardar»: no se va a repetir.':'El archivo subió, pero no quedó en el expediente: '+falla(r.error)+' Vuelve a presionar «Guardar».');
  contratos=[r.data,...contratos.filter(x=>x.id!==r.data.id)];return r.data;
 }

 /* ---------- Fila de carga ---------- */
 const personas=()=>(typeof WORKERS==='undefined'?[]:WORKERS).filter(w=>w.obra_id===OBRA?.id);
 // Quien se da de alta con la ventana abierta también se reconoce.
 const persona=id=>{if(id&&!st.personas.has(id)&&personas().some(w=>w.id===id))prepararPersonas();return st.personas.get(id)||null;};
 function prepararPersonas(){
  const xs=personas(),veces=new Map();st.personas=new Map(xs.map(w=>[w.id,w]));st.etiquetas=new Map();
  const corta=w=>`${w.no_trab??'S/N'} · ${mayusculas(w)}`;xs.forEach(w=>veces.set(corta(w),(veces.get(corta(w))||0)+1));
  for(const w of [...xs].sort((a,b)=>mayusculas(a).localeCompare(mayusculas(b),'es')))st.etiquetas.set(w.id,corta(w)+(w.estatus==='BAJA'?' · BAJA':'')+(veces.get(corta(w))>1?' · '+(w.curp||String(w.id).slice(0,8)):''));
  const l=$i('cf-personas');if(l)l.innerHTML=[...st.etiquetas.values()].map(t=>`<option value="${esc(t)}"></option>`).join('');
 }
 // Se marca solo únicamente lo que no deja dudas; lo demás exige que alguien lo marque.
 const claro=x=>!!x.w&&!x.error&&!x.repetido&&!x.previo&&!x.largo&&(!x.aviso||x.via==='MANUAL');
 const hermanas=x=>x.foto&&x.w?st.fila.filter(y=>y!==x&&y.foto&&y.w===x.w&&!y.hecho):[];
 function asignar(x,w,via,aviso=''){
  x.w=w?.id||null;x.via=w?via:'';x.aviso=aviso;x.otro='';
  // Las fotos de una persona son un solo contrato: comparten la fecha.
  const y=hermanas(x)[0];if(y){x.fecha=y.fecha;x.fechaPropia=y.fechaPropia;}else if(w&&!x.fechaPropia)x.fecha=ingreso(w);
  previos(x);x.sel=claro(x);
 }
 // Lo ya archivado no se marca solo: un segundo contrato de la misma persona se guarda únicamente si así se decide.
 function previos(x){const ya=x.w?deTrabajador(x.w):[];x.previo=ya[0]||null;}
 const recontar=()=>st.fila.forEach(x=>{if(!x.hecho){previos(x);x.sel=x.sel&&!!x.w&&!x.repetido;}});
 const nueva=o=>({id:++st.sigue,nombre:'',hojas:0,w:null,via:'',aviso:'',otro:'',fecha:'',fechaPropia:false,sel:false,error:'',hecho:false,repetido:'',previo:null,ruta:'',hash:'',fallo:'',origen:null,rango:null,largo:false,guardado:null,copia:false,nombrado:'',...o});
 const vigenteCarga=turno=>st.abierta===turno&&!st.cancelar&&!!$i('cf-carga');
 /* La lista guarda el archivo elegido, no su contenido: con cientos de escaneos agotaría la memoria. Se lee al verlo o guardarlo. */
 async function bytesDe(x){
  let b;try{b=new Uint8Array(await x.origen.arrayBuffer());}catch(_){throw Error('Ya no se puede leer '+x.nombre+'. Vuelve a elegir el archivo.');}
  return x.rango?pdfPaginas(await PDFLib.PDFDocument.load(b,{ignoreEncryption:true}),x.rango[0],x.rango[1]):b;
 }
 // Dos lectores a la vez en equipos con procesador suficiente: el tiempo se va en leer imágenes.
 const enParalelo=async(xs,hacer)=>{let k=0;const n=Math.min(xs.length,(root.navigator?.hardwareConcurrency||1)>=4?2:1);await Promise.all(Array.from({length:n},async()=>{const lector={r:null};try{while(k<xs.length){const i=k++;if(await hacer(xs[i],i,lector)===false)return;}}finally{await lector.r?.cerrar?.().catch?.(()=>{});}}));};
 async function agregar(files,fijo){
  if(st.ocupado||!editor())return;
  if(!leidos)throw Error('Espera a que termine la consulta de contratos y vuelve a elegir los archivos.');
  if(!root.pdfjsLib||!root.PDFLib)throw Error('Las librerías de PDF no cargaron. Revisa tu conexión y recarga la plataforma.');
  prepararPersonas();const lista=[...files].sort((a,b)=>a.name.localeCompare(b.name,'es',{numeric:true})),turno=st.abierta,antes=st.fila,leidas=[];if(!lista.length)return;
  st.ocupado=true;st.cancelar=false;let n=0;
  try{
   progreso(`Leyendo ${lista.length} archivo(s)…`,true);
   await enParalelo(lista,async(f,i,lector)=>{
    if(!vigenteCarga(turno))return false;
    leidas[i]=await leerArchivo(f,fijo,lector);if(!vigenteCarga(turno)&&st.abierta!==turno)return false;
    st.fila=antes.concat(leidas.flat().filter(Boolean));progreso(`Leídos ${++n} de ${lista.length}: ${f.name}`,true);pintarFila();
   });
   if(st.abierta===turno){progreso('Buscando archivos repetidos…');frenarNombre();await marcarRepetidos();await buscarOtroCentro();if(n<lista.length)toast(`Se detuvo la lectura: faltaron ${lista.length-n} archivo(s) por leer.`,'err');}
  }finally{if(st.abierta===turno){st.ocupado=false;progreso('');pintarFila();}}
 }
 async function lectorDe(lector){return lector.r??=await root.PLATINUM_LECTURA_HIBRIDA.abrirLector();}
 async function leerArchivo(file,fijo,lector){
  const base={nombre:file.name,origen:file};
  try{
   if(!file.size)throw Error('El archivo está vacío.');
   if(file.size>MAXIMO)throw Error('Pesa más de 50 MB. Escanéalo en blanco y negro o a 200 puntos, o divídelo.');
   const tipo=tipoReal(new Uint8Array(await file.slice(0,8).arrayBuffer()));
   if(!tipo)throw Error(/\.hei[cf]$/i.test(file.name)?'Las fotos HEIC no se pueden abrir aquí. Envíalas como JPG o en PDF.':'Sólo se aceptan PDF, JPG o PNG.');
   if(tipo!=='application/pdf'){
    const x=nueva({...base,foto:tipo,hojas:1});await identificarFila(x,'',fijo,async()=>(await lectorDe(lector)).leer(await fotoLienzo(file)));return [x];
   }
   const doc=await abrirPdf(await file.arrayBuffer());
   try{
    const textos=[];for(let p=1;p<=doc.numPages;p++)textos.push(await textoHoja(doc,p));
    const imagen=textos.filter(t=>t.trim().length<40).length;
    if(!fijo&&doc.numPages>1&&imagen<textos.length){const g=partir(textos,personas());if(g.length>1)return separados(base,g,textos);}
    // Hojas en imagen, aunque traigan la marca de la aplicación de escaneo o un anexo con texto: se leen las dos primeras.
    const x=nueva({...base,hojas:doc.numPages}),porLeer=textos.map((t,i)=>t.trim().length<150?i+1:0).filter(Boolean).slice(0,2);
    await identificarFila(x,textos.join(' '),fijo,porLeer.length?async()=>{const l=await lectorDe(lector);let t=textos.join(' ');for(const p of porLeer){t+=' '+await l.leer(await hojaImagen(doc,p));if(identificar({texto:t},personas()).w)break;}return t;}:null);
    // El contrato son tres a cinco hojas: un archivo más largo puede traer los de otras personas y no se marca solo.
    if(x.hojas>=VARIOS){x.sel=false;x.largo=true;}
    return [x];
   }finally{await doc.destroy?.();}
  }catch(e){return [nueva({...base,error:falla(e)})];}
 }
 /* Un escaneo se lee aunque el archivo se llame como alguien: un nombre equivocado lo mandaría al expediente de otra persona. Se deja de
    leer en cuanto aparece su NSS o CURP. */
 async function identificarFila(x,texto,fijo,leerImagen){
  if(fijo){
   if(deOtra(texto,fijo,personas()))return asignar(x,fijo,'MANUAL_REVISAR',`El documento trae datos de otra persona. Ábrelo y márcalo sólo si es de ${mayusculas(fijo)}.`);
   asignar(x,fijo,'MANUAL');x.sel=!x.error;return;
  }
  let r=identificar({texto,archivo:x.nombre},personas());
  if(r.via!=='CLAVE_DOCUMENTO'&&leerImagen){
   try{texto=await leerImagen();r=identificar({texto,archivo:x.nombre},personas());}
   catch(e){r=r.w?{...r,dudoso:true,aviso:'No se pudo leer la imagen; sólo se tomó el nombre del archivo. Confirma que sea esta persona y márcalo.'}:{w:null,via:'',aviso:'No se pudo leer la imagen. Elige de quién es.'};}
  }
  x.nombrado=r.nombrado||'';x.texto=r.w?'':texto;asignar(x,r.w,r.via,r.aviso);
 }
 // La hoja 1 dijo que el nombre está equivocado: las demás con ese nombre no traen datos que lo digan y tampoco se dan por buenas.
 function frenarNombre(){
  for(const x of st.fila)if(!x.hecho&&x.w&&!x.aviso&&x.via==='NOMBRE_ARCHIVO'&&st.fila.some(y=>y!==x&&y.nombrado===x.w)){x.aviso='Otro archivo con este nombre trae datos de otra persona. Ábrelo y márcalo sólo si es de ésta.';x.sel=false;}
 }
 function separados(base,grupos,textos){
  return grupos.map(g=>{
   const x=nueva({...base,rango:[g.desde,g.hasta],hojas:g.hasta-g.desde+1,paginas:g.desde===g.hasta?`hoja ${g.desde+1}`:`hojas ${g.desde+1} a ${g.hasta+1}`}),texto=textos.slice(g.desde,g.hasta+1).join(' '),r=identificar({texto},personas());
   x.largo=x.hojas>=VARIOS;x.texto=r.w?'':texto;asignar(x,r.w,r.via,r.aviso);return x;
  });
 }
 async function separar(x){
  if(st.ocupado||!x?.origen)return;const turno=st.abierta;st.ocupado=true;st.cancelar=false;let doc=null,n=0;pintarFila();
  try{
   doc=await abrirPdf(await bytesDe(x));const textos=[],hojas=Array.from({length:doc.numPages},(_,i)=>i+1);progreso(`Buscando dónde empieza cada contrato: ${hojas.length} hojas…`,true);
   await enParalelo(hojas,async(p,i,lector)=>{if(!vigenteCarga(turno))return false;textos[i]=await textoHoja(doc,p)+' '+await(await lectorDe(lector)).leer(await hojaImagen(doc,p));progreso(`Buscando dónde empieza cada contrato: ${++n} de ${hojas.length} hojas`,true);});
   if(n<hojas.length||st.abierta!==turno)return;
   const g=partir(textos,personas());
   if(g.length<2){
    // Sigue pidiendo que alguien lo abra y lo marque: pudo no reconocerse dónde empieza el otro.
    x.revisado=true;if(x.via!=='MANUAL'){const texto=textos.join(' '),r=identificar({texto,archivo:x.nombre},personas());x.texto=r.w?'':texto;asignar(x,r.w,r.via,r.aviso);}
    x.sel=false;await buscarOtroCentro();toast('Sólo se reconoció un contrato en ese archivo. Ábrelo y márcalo si es uno solo.');return;
   }
   const nuevos=separados({nombre:x.nombre,origen:x.origen},g,textos);
   st.fila.splice(st.fila.indexOf(x),1,...nuevos);await marcarRepetidos();await buscarOtroCentro();toast(`${nuevos.length} contratos separados. Revisa las hojas y la persona de cada uno antes de guardar.`,'ok');
  }catch(e){toast(falla(e),'err');}
  finally{await doc?.destroy?.();if(st.abierta===turno){st.ocupado=false;progreso('');pintarFila();}}
 }
 /* Compara con lo guardado y dentro de la lista. Devuelve a quiénes sí se les había guardado aunque la respuesta no llegó. */
 async function marcarRepetidos(exigir){
  const xs=st.fila.filter(x=>!x.error&&!x.hecho),recuperados=[];
  for(const x of xs)if(!x.hash)try{x.hash=await sha256Hex(await bytesDe(x));}catch(e){x.error=falla(e);x.sel=false;}
  let ya=null;try{ya=await repetidos(xs.flatMap(x=>[x.hash,x.lote?.hash]));}catch(_){
   // Al leer basta con intentarlo; al guardar es obligatorio, o el mismo contrato quedaría dos veces.
   if(exigir)throw Error('No se pudo comprobar si ya estaban guardados. No se guardó nada: vuelve a presionar «Guardar».');
  }
  const vistos=new Set();
  for(const x of xs.filter(x=>x.hash)){
   if(x.hecho)continue;const lote=x.lote||x,propio=lote.ruta?ya?.get(lote.hash):null,mio=!!propio&&propio.archivo===lote.ruta,d=mio?propio:ya?ya.get(x.hash)||null:x.guardado;
   if(mio){
    const ids=x.lote?x.lote.firma.split(','):[String(x.id)],suyos=st.fila.filter(y=>ids.includes(String(y.id)));contratos=[d,...contratos.filter(c=>c.id!==d.id)];
    // Si entre tanto se corrigió la persona, la fecha o las hojas, lo guardado es lo anterior: se dice, no se da por hecho.
    if(suyos.length===ids.length&&suyos.every(y=>y.sel&&y.w===d.trabajador_id&&(y.fecha||'')===String(d.fecha_doc||'').slice(0,10))){suyos.forEach(terminar);recuperados.push(d.trabajador_id);continue;}
   }
   x.guardado=d;x.copia=vistos.has(x.hash);vistos.add(x.hash);
  }
  avisarRepetidos();return recuperados;
 }
 const terminar=y=>{y.hecho=true;y.sel=false;y.fallo=y.repetido='';y.origen=null;y.bytes=null;y.lote=null;};
 function avisarRepetidos(){
  for(const x of st.fila.filter(x=>!x.error&&!x.hecho)){
   const d=x.guardado,otra=d?null:hermanas(x).find(y=>y.guardado)?.guardado,antes=x.repetido,en=d=>{const p=persona(d.trabajador_id);return p?' en '+mayusculas(p):' en otro expediente';};
   x.repetido=d?`Ya está guardado${en(d)}${d.fecha_doc?' con fecha '+fmtD(d.fecha_doc):''}. Para guardarlo con otros datos, quítalo primero de ahí.`:x.copia?'Es el mismo archivo que otro renglón de esta lista.':otra?`Otra hoja de este contrato ya está guardada${en(otra)}. Quítalo de ahí si quieres subirlo completo.`:'';
   if(x.repetido){x.sel=false;x.fallo='';}else if(antes)x.sel=claro(x);
  }
 }
 // Quien no está en este centro puede estar en otro: se dice en cuál, para no archivarlo a otra persona.
 async function buscarOtroCentro(){
  for(const x of st.fila.filter(x=>!x.w&&!x.error&&x.texto&&!x.otro)){
   if(st.cancelar)return;
   const k=clavesLeidas(x.texto),curp=k.curp[0],nss=k.nss[0]||(plano(x.texto).match(/\b\d{11}\b/)||[])[0];x.texto='';if(!curp&&!nss)continue;
   const r=await sb.rpc('control_buscar_persona',{p:{curp,nss}}).then(y=>y,e=>({error:e}));if(r.error)continue;
   const f=(r.data?.fichas||[]).filter(y=>!y.papelera&&y.obra_id!==OBRA?.id);
   x.otro=f.length?'Está en '+f.map(y=>`${y.obra} (#${y.no_trab??'—'})`).join('; ')+'. Abre ese centro para guardarlo.':Number(r.data?.otros)?'Está en otro centro que no puedes ver.':'';
  }
 }
 // Las fotos de la misma persona forman un solo contrato.
 function lotes(){
  const xs=st.fila.filter(x=>x.sel&&x.w&&!x.error&&!x.hecho),fotos=new Map(),out=[];
  for(const x of xs){if(!x.foto){out.push([x]);continue;}const g=fotos.get(x.w);if(g)g.push(x);else{const n=[x];fotos.set(x.w,n);out.push(n);}}
  return out;
 }
 const fechaMala=(f,hoy=today())=>!f?'falta la fecha del contrato.':f>hoy?'la fecha del contrato es posterior a hoy.':f<'1990-01-01'?'la fecha del contrato está incompleta.':'';
 async function guardarFila(){
  if(st.ocupado||!editor())return;
  const grupos=lotes();if(!grupos.length)return toast('Marca al menos un contrato con su trabajador.','err');
  const hoy=today();const mala=grupos.find(g=>fechaMala(g[0].fecha,hoy));if(mala)return toast(`${mala[0].nombre}: ${fechaMala(mala[0].fecha,hoy)}`,'err');
  const turno=st.abierta,obra=OBRA?.id,uid=USER?.id,cambiados=[];st.ocupado=st.guardando=true;st.cancelar=false;pintarFila();let ok=0,mal=0,avisado=false;
  try{
   const listos=await marcarRepetidos(true);ok+=listos.length;cambiados.push(...listos);
   for(let i=0;i<grupos.length;i++){
    if(OBRA?.id!==obra||USER?.id!==uid)throw Error('Cambió el centro o la sesión. Se detuvo la carga; lo ya guardado se conserva.');
    if(st.cancelar)break;
    const g=grupos[i].filter(x=>x.sel&&!x.repetido),w=g.length?persona(g[0].w):null;if(!g.length)continue;
    if(!w){for(const y of g)y.fallo='Esta persona ya no está en el centro. Presiona «Actualizar».';mal++;continue;}
    progreso(`Guardando ${i+1} de ${grupos.length}: ${mayusculas(w)}`,true);
    try{
     const x=g[0],lote=x.foto?(x.lote&&x.lote.firma===g.map(y=>y.id).join()?x.lote:(x.lote={firma:g.map(y=>y.id).join(),hash:x.hash,ruta:''})):x;
     if(x.foto)for(const y of g)y.lote=lote;
     lote.fecha=x.fecha;if(!lote.ruta?.startsWith(w.id+'/'))lote.bytes=x.foto?await fotosAPdf(g.map(y=>y.origen)):await bytesDe(x);markWrite();await archivar(w,lote);
     g.forEach(terminar);ok++;cambiados.push(w.id);
    }catch(e){for(const y of g)y.fallo=falla(e);mal++;}finally{for(const y of g){y.bytes=null;if(y.lote)y.lote.bytes=null;}}
    if(st.abierta===turno)pintarFila();
   }
  }catch(e){avisado=true;toast(falla(e),'err');}
  finally{st.ocupado=st.guardando=false;if(cambiados.length)root.PLATINUM_FICHA?.documentosCambiaron?.(cambiados);if(st.abierta===turno){progreso('');recontar();pintarFila();pintarLista();}}
  if(ok||mal)toast(`${ok} contrato(s) guardado(s).${mal?` ${mal} ${mal===1?'quedó pendiente':'quedaron pendientes'}: revisa el motivo en su renglón.`:''}`,mal?'err':'ok');
  else if(!avisado)toast(st.cancelar?'Se detuvo antes de guardar.':'No se guardó nada: revisa el motivo en cada renglón.','err');
  avisarPendientes();
 }

 /* ---------- Ventana del centro ---------- */
 const pastilla=(t,n)=>`<span class="imp-tag imp-${t}">${n}</span>`;
 const boton=(a,id,t,extra='')=>`<button type="button" class="btn" style="padding:3px 10px;font-size:12px" data-cf="${a}" data-id="${esc(id)}" ${extra}>${t}</button>`;
 function progreso(t,cancelar){const p=$i('cf-progreso');if(p)p.innerHTML=t?`<span class="spin"></span> ${esc(t)}${cancelar?' <button type="button" class="btn" style="padding:3px 10px;font-size:12px" data-cf="detener">Detener</button>':''}`:'';for(const b of document.querySelectorAll('#cf-guardar,#cf-archivos,#cf-limpiar'))b.disabled=!!t||st.ocupado;}
 function estadoFila(x){
  if(x.hecho)return pastilla('COINCIDE','GUARDADO');if(x.error||x.fallo)return pastilla('CONFLICTO',x.error?'NO SE PUEDE':'FALTÓ');
  if(x.repetido)return pastilla('SINREGISTRO','REPETIDO');if(!x.w)return pastilla('SINREGISTRO','ELIGE');return (x.largo||x.aviso&&x.via!=='MANUAL')&&!x.sel?pastilla('SINREGISTRO','REVISA'):x.previo?pastilla('SINREGISTRO','YA TIENE'):pastilla('ASIGNAR','LISTO');
 }
 // La plataforma pregunta antes de cerrar o recargar mientras haya archivos sin guardar.
 function avisarPendientes(){const c=$i('cf-carga');if(c)c.dataset.captura=st.fila.some(x=>!x.hecho&&!x.error)?'Hay contratos firmados en la lista que todavía no se han guardado. ¿Cerrar de todos modos?':'';}
 function pintarFila(){
  const c=$i('cf-carga');if(!c)return;const xs=st.fila;avisarPendientes();
  if(!xs.length){c.innerHTML='';return;}
  const n=lotes().length,cols='24px minmax(150px,1.3fr) minmax(210px,1.6fr) 140px 96px',fijo=st.ocupado?'disabled':'';
  // El botón y el marco se conservan entre cambios: redibujarlos regresaba la lista al principio y perdía el clic en «Guardar».
  if(!$i('cf-renglones'))c.innerHTML=`<div id="cf-marco" style="overflow:auto;max-height:46vh;border:1px solid var(--border);border-radius:8px"><div style="min-width:680px"><div class="imp-row head" style="grid-template-columns:${cols}"><span></span><span>Archivo</span><span>Trabajador</span><span>Fecha del contrato</span><span>Estado</span></div><div id="cf-renglones"></div></div></div>
   <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0"><button type="button" class="btn dark" id="cf-guardar" data-cf="guardar"></button><button type="button" class="btn" id="cf-limpiar" data-cf="limpiar">Vaciar lista</button><span class="fhint">Revisa a quién se asignó cada archivo. La fecha propuesta es la de su ingreso; cámbiala si el contrato dice otra.</span></div>`;
  const marco=$i('cf-marco'),alto=marco.scrollTop,foco=document.activeElement?.dataset?.cfCampo?document.activeElement.dataset:null,donde=foco&&`[data-cf-campo="${foco.cfCampo}"][data-id="${foco.id}"]`;
  const g=$i('cf-guardar');g.textContent=`Guardar ${n} contrato(s)`;g.disabled=!n||st.ocupado;$i('cf-limpiar').disabled=st.ocupado;
  $i('cf-renglones').innerHTML=`
   ${xs.map(x=>`<div class="imp-row" data-cf-fila="${x.id}" style="grid-template-columns:${cols}">
    <span>${x.hecho||x.error?'':`<input type="checkbox" style="width:auto" aria-label="Guardar ${esc(x.nombre)}" data-cf-campo="sel" data-id="${x.id}" ${x.sel?'checked':''} ${!x.w||x.repetido?'disabled':fijo}>`}</span>
    <span style="min-width:0;overflow-wrap:anywhere">${esc(x.nombre)}<small style="display:block;color:var(--mut)">${x.hojas?x.hojas+' hoja(s)':''}${x.paginas?' · '+esc(x.paginas):''}${x.foto?' · foto':''}</small>${!x.hecho&&!x.error?`<span style="display:inline-flex;gap:4px;flex-wrap:wrap;margin-top:3px">${boton('previa',x.id,'Ver',fijo)}${boton('sacar',x.id,'Quitar de la lista',fijo)}${x.hojas>=VARIOS&&!x.revisado&&!x.rango?boton('separar',x.id,'Trae varios contratos: separar',fijo):''}</span>`:''}</span>
    <span style="min-width:0">${x.hecho?esc(st.etiquetas.get(x.w)||''):x.error?`<small style="color:var(--red)">${esc(x.error)}</small>`:`<input list="cf-personas" aria-label="Trabajador de ${esc(x.nombre)}" placeholder="Escribe número o nombre" data-cf-campo="w" data-id="${x.id}" value="${esc(st.etiquetas.get(x.w)||'')}" autocomplete="off" ${fijo}>
     <small style="display:block;color:${x.aviso||x.otro||x.repetido||x.fallo||x.largo?'var(--red)':'var(--mut)'}">${esc(x.fallo||x.repetido||[x.aviso,x.otro].filter(Boolean).join(' ')||(x.largo?(x.revisado||x.rango?`Tiene ${x.hojas} hojas y sólo se reconoció un contrato. Ábrelo y márcalo si es uno solo.`:`Tiene ${x.hojas} hojas y puede traer varios contratos. Sepáralos, o ábrelo y márcalo si es uno solo.`):'')||(x.w?'Reconocido por: '+VIAS[x.via]:'No se reconoció: elige de quién es.'))}</small>${x.previo&&!x.repetido?`<small style="display:block;color:var(--amber)">Ya tiene un contrato firmado${x.previo.fecha_doc?' del '+fmtD(x.previo.fecha_doc):''}. Márcalo sólo si éste es otro.</small>`:''}${x.w&&!x.foto&&!x.repetido&&xs.some(y=>y!==x&&y.w===x.w&&!y.foto&&!y.error&&!y.repetido)?'<small style="display:block;color:var(--amber)">Hay otro archivo de esta persona en la lista.</small>':''}`}</span>
    <span>${x.error?'':x.hecho?fmtD(x.fecha)||'—':`<input type="date" aria-label="Fecha del contrato de ${esc(x.nombre)}" data-cf-campo="fecha" data-id="${x.id}" value="${esc(x.fecha||'')}" max="${today()}" ${fijo}>`}</span>
    <span>${estadoFila(x)}</span></div>`).join('')}`;
  marco.scrollTop=alto;if(donde)c.querySelector(donde)?.focus?.();
 }
 const filtros=()=>({buscar:plano($i('cf-buscar')?.value),estatus:$i('cf-estatus')?.value??'ACTIVO',contrato:$i('cf-contrato')?.value||''});
 function filas(f=filtros()){
  const por=new Map();for(const d of contratos){const a=por.get(d.trabajador_id);if(a)a.push(d);else por.set(d.trabajador_id,[d]);}
  const base=personas().map(w=>{const ds=por.get(w.id)||[];return {w,ds,s:situacion(w,ds)};});
  const vistos=base.filter(x=>(!f.estatus||x.w.estatus===f.estatus)&&(!f.contrato||(f.contrato==='SI'?x.s==='FIRMADO':x.s!=='FIRMADO'))&&(!f.buscar||f.buscar.split(' ').every(t=>plano(`${x.w.no_trab??''} ${mayusculas(x.w)} ${x.w.contratista||''} ${x.w.curp||''} ${x.w.nss||''}`).includes(t))));
  return {base,vistos:vistos.sort((a,b)=>(Number(a.w.no_trab)||1e9)-(Number(b.w.no_trab)||1e9))};
 }
 /* Imprimir contratos para firma: las marcas se conservan al buscar o filtrar, para juntar a varias personas. El documento lo arma
    el mismo generador de la ficha (31) y no cambia ninguna. */
 const marcados=()=>personas().filter(w=>st.marcas.has(w.id)).sort((a,b)=>(Number(a.no_trab)||1e9)-(Number(b.no_trab)||1e9));
 const leFalta=x=>x.s!=='FIRMADO'&&x.w.estatus!=='BAJA';
 function pintarMarcas(){
  const b=$i('cf-imprimir');if(!b)return;const xs=marcados(),n=xs.length,cajas=[...document.querySelectorAll('[data-cf-marca]')],aqui=cajas.filter(c=>c.checked).length,todos=$i('cf-todos');
  b.textContent=st.imprimiendo?'Preparando…':n?`🖨 Imprimir ${contratosTramo(n,st.desde)}${n} contrato${n===1?'':'s'}`:'🖨 Imprimir contratos';b.disabled=!n||st.imprimiendo;
  $i('cf-desmarcar').hidden=!n;$i('cf-marcados').textContent=!n?'Marca a quienes vas a imprimir su contrato para firma.':n>aqui?`Con este filtro no se ven ${n-aqui} de los marcados.`:'';
  if(todos){todos.checked=!!cajas.length&&aqui===cajas.length;todos.indeterminate=aqui>0&&aqui<cajas.length;}
 }
 function marcar(ids,si=true){for(const id of ids)si?st.marcas.add(id):st.marcas.delete(id);st.desde=0;for(const c of document.querySelectorAll('[data-cf-marca]'))c.checked=st.marcas.has(c.dataset.cfMarca);pintarMarcas();}
 async function imprimir(){
  const turno=st.abierta,xs=marcados();if(st.imprimiendo||!xs.length)return;
  st.imprimiendo=true;pintarMarcas();
  try{
   const r=await imprimirContratos(xs.slice(st.desde,st.desde+CONTRATOS_POR_LOTE).map(w=>({id:w.id,no:w.no_trab,nombre:mayusculas(w)})));
   // La lista de quienes no salieron se junta entre un grupo y otro del mismo pedido.
   if(st.abierta===turno){st.omitidos=[...(st.desde?st.omitidos:[]),...r.omitidos];st.desde=contratosSiguiente(xs.length,st.desde);if($i('cf-omitidos'))$i('cf-omitidos').innerHTML=contratosOmitidosHTML(st.omitidos);}
   avisarContratos(r);
  }finally{st.imprimiendo=false;pintarMarcas();}
 }
 function pintarLista(){
  const out=$i('cf-lista');if(!out||!leidos)return;const {base,vistos}=filas(),act=base.filter(x=>x.w.estatus==='ACTIVO'),con=act.filter(x=>x.s==='FIRMADO').length;
  $i('cf-totales').innerHTML=`${pastilla('SINREGISTRO',act.length+' activos')} ${pastilla('ASIGNAR',con+' con contrato firmado')} ${pastilla(act.length-con?'CONFLICTO':'ASIGNAR',(act.length-con)+' sin contrato firmado')} ${pastilla('SINREGISTRO',base.filter(x=>x.w.estatus!=='ACTIVO'&&x.s==='FIRMADO').length+' firmados de bajas y pendientes')}`;
  const ed=editor(),faltan=vistos.filter(leFalta).length;
  out.innerHTML=vistos.length?`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 6px"><span class="fhint">${vistos.length} trabajador(es) en la lista.</span>${faltan?`<button type="button" class="btn" data-cf="marcar-falta">Marcar a quienes les falta (${faltan})</button>`:''}<button type="button" class="btn" id="cf-desmarcar" data-cf="desmarcar" hidden>Quitar marcas</button><button type="button" class="btn dark" id="cf-imprimir" data-cf="imprimir" disabled>🖨 Imprimir contratos</button><span class="fhint" id="cf-marcados" aria-live="polite"></span></div>
   <p class="fhint" style="margin:0 0 6px">Imprimir no cambia ninguna ficha. Cada contrato sale con la fecha de ingreso de la persona; para otra fecha, imprímelo desde su ficha.</p>
   <div class="tbl-card" style="overflow:auto;max-height:52vh"><table><thead><tr><th style="width:36px"><input type="checkbox" id="cf-todos" style="width:auto" aria-label="Marcar a todos los de la lista"></th><th>No.</th><th>Trabajador</th><th>Contratista</th><th>Ingreso</th><th>Contrato firmado</th><th></th></tr></thead><tbody>${vistos.map(({w,ds,s})=>`<tr data-cf-trabajador="${esc(w.id)}"><td><label style="display:block;margin:-8px;padding:8px"><input type="checkbox" style="width:auto" data-cf-marca="${esc(w.id)}" aria-label="Imprimir el contrato de ${esc(mayusculas(w))}" ${st.marcas.has(w.id)?'checked':''}></label></td><td>${esc(w.no_trab??'—')}</td><td><b>${esc(mayusculas(w))}</b>${w.estatus!=='ACTIVO'?`<br><small>${esc(w.estatus||'')}</small>`:''}</td><td>${esc(w.contratista||'')}</td><td>${fmtD(ingreso(w))}</td><td>${ds.length?ds.map(d=>renglon(d,ed)).join(''):'<span style="color:var(--red);font-weight:600">Falta</span>'}${s==='ANTERIOR'?`<small style="display:block;color:var(--amber)">Es de antes de su reingreso (${fmtD(w.fecha_reingreso)}). Falta el nuevo.</small>`:''}</td><td>${ed?boton('subir',w.id,ds.length?'Subir otro':'Subir',st.ocupado?'disabled':''):''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Ningún trabajador coincide con los filtros.</div>';
  $i('cf-excel').disabled=!vistos.length;pintarMarcas();
 }
 const renglon=(d,ed)=>`<div data-cf-doc="${esc(d.id)}" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:2px 0"><span>${d.fecha_doc?fmtD(d.fecha_doc):'Sin fecha'}</span>${boton('ver',d.id,'Ver')}${boton('bajar',d.id,'Descargar')}${ed?boton('anular',d.id,'Quitar'):''}</div>`;
 function excel(){
  const {vistos}=filas();if(!vistos.length)return;const rows=[[`CONTRATOS FIRMADOS — ${OBRA.nombre} — ${fmtD(today())}`],['NO.','TRABAJADOR','ESTATUS','CONTRATISTA','INGRESO','CONTRATO FIRMADO','FECHA DEL CONTRATO','GUARDADO POR']],styles=[ST.title,ST.head],r=[ST.cellC,ST.cell,ST.cellC,ST.cell,ST.cellC,ST.cellC,ST.cellC,ST.cell];
  for(const {w,ds,s} of vistos){rows.push([w.no_trab??'',mayusculas(w),w.estatus||'',w.contratista||'',fmtD(ingreso(w)),s==='FIRMADO'?'SÍ':s==='ANTERIOR'?'FALTA EL DEL REINGRESO':'FALTA',ds[0]?.fecha_doc?fmtD(ds[0].fecha_doc):'',ds[0]?.subido_por||'']);styles.push(r);}
  const ws=buildSheet(rows,styles,[8,38,12,22,13,26,20,30],[{s:{r:0,c:0},e:{r:0,c:7}}],[{hpt:24},{hpt:26}]);ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:1,c:0},e:{r:rows.length-1,c:7}})};
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'CONTRATOS FIRMADOS');return dl(wb,`CONTRATOS_FIRMADOS_${OBRA.nombre.slice(0,24).replace(/[^A-Za-z0-9]+/g,'_')}_${today()}.xlsx`);
 }
 async function actualizar(){
  const turno=st.abierta,out=$i('cf-lista');if(!out)return;leidos=false;out.innerHTML='<div class="empty"><span class="spin"></span> Consultando contratos firmados…</div>';
  try{const xs=await leer();if(st.abierta!==turno||!$i('cf-lista'))return;contratos=xs;leidos=true;prepararPersonas();recontar();if(st.fila.length&&!st.ocupado)await marcarRepetidos();if(st.abierta!==turno||!$i('cf-lista'))return;pintarFila();pintarLista();}
  catch(e){if(st.abierta===turno&&$i('cf-lista'))$i('cf-lista').innerHTML=`<div class="empty" role="alert" style="color:var(--red)">No se pudieron consultar: ${esc(falla(e))} <button type="button" class="btn" data-cf="actualizar">Reintentar</button></div>`;}
 }
 async function previa(x){
  const v=root.open('','_blank');if(!v)throw Error('Tu navegador bloqueó la ventana. Permite ventanas emergentes para ver el archivo.');
  try{const u=URL.createObjectURL(new Blob([await bytesDe(x)],{type:x.foto||'application/pdf'}));v.location.href=u;setTimeout(()=>URL.revokeObjectURL(u),120000);}catch(e){v.close();throw e;}
 }
 async function accion(b,raiz){
  const a=b.dataset.cf,id=b.dataset.id,x=st.fila.find(y=>String(y.id)===id),d=contratos.find(y=>y.id===id);
  if(a==='detener'){st.cancelar=true;b.disabled=true;return;}
  if(a==='actualizar')return actualizar();if(a==='excel')return excel();if(a==='guardar')return guardarFila();
  if(a==='imprimir')return imprimir();if(a==='desmarcar')return marcar([...st.marcas],false);if(a==='marcar-falta')return marcar(filas().vistos.filter(leFalta).map(x=>x.w.id));
  if(a==='ver'&&d)return ver(d);if(a==='bajar'&&d)return ver(d,true);
  if(a==='anular'&&d){if(st.ocupado)return;if(await quitar(d,b)){toast('Contrato quitado. Queda registrado quién y por qué.','ok');for(const y of st.fila)if(y.guardado?.id===d.id)y.guardado=null;recontar();await marcarRepetidos();pintarFila();pintarLista();}return;}
  if(st.ocupado)return;
  if(a==='previa'&&x)return previa(x);if(a==='separar'&&x)return separar(x);
  if(a==='sacar'&&x){st.fila=st.fila.filter(y=>y!==x);await marcarRepetidos();pintarFila();return;}
  if(a==='limpiar'){if(st.fila.some(y=>!y.hecho&&!y.error)&&!confirm('¿Vaciar la lista? Los archivos que no se han guardado se quitan de aquí.'))return;st.fila=[];pintarFila();return;}
  if(a==='subir'){const i=$i('cf-uno');st.destino=id;i.value='';i.click();}
 }
 function campo(e){
  const t=e.target,x=st.fila.find(y=>String(y.id)===t.dataset?.id);if(!x||st.ocupado)return;const k=t.dataset.cfCampo;
  if(k==='sel'){x.sel=t.checked;if(x.sel)x.largo=false;}
  else if(k==='fecha'){
   // Al teclear, el navegador avisa en cada dígito: redibujar aquí cortaba la captura y dejaba una fecha a medias.
   for(const y of [x,...hermanas(x)]){y.fecha=t.value;y.fechaPropia=true;if(y!==x){const c=document.querySelector(`[data-cf-campo="fecha"][data-id="${y.id}"]`);if(c)c.value=t.value;}}
   return;
  }
  else if(k==='w'){const v=plano(t.value),xs=[...st.etiquetas].filter(([,n])=>plano(n)===v),uno=xs.length?xs:v?[...st.etiquetas].filter(([,n])=>v.split(' ').every(p=>plano(n).split(' ').includes(p))):[];
   asignar(x,uno.length===1?persona(uno[0][0]):null,'MANUAL',v&&uno.length!==1?(uno.length?'Hay varias personas con eso. Elige una de la lista.':'No está en este centro. Elige una persona de la lista.'):'');avisarRepetidos();}
  // Después de que el foco pase al siguiente campo, para no perderlo.
  setTimeout(pintarFila,0);
 }
 const error=e=>toast(falla(e),'err');
 function abrir(){
  if(!OBRA)return;st.abierta++;Object.assign(st,{fila:[],ocupado:false,guardando:false,cancelar:false,destino:null,marcas:new Set(),desde:0,omitidos:[]});contratos=[];leidos=false;prepararPersonas();const ed=editor();
  modal(`<div class="m-head"><h2>Contratos firmados · ${esc(OBRA.nombre)}</h2><button type="button" class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
   <div class="m-body" id="cf-cuerpo">
    ${ed?`<p class="fhint" style="font-size:12.5px;margin:0 0 8px">Sube los contratos ya firmados y escaneados: <b>PDF, JPG o PNG</b>, uno o varios a la vez. La plataforma reconoce de quién es cada uno y tú confirmas antes de guardar. Quien tiene acceso de sólo contratos los ve en su portal.</p>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><label for="cf-archivos" style="margin:0">Archivos firmados</label><input type="file" id="cf-archivos" data-sin-guardar multiple accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" style="max-width:360px"><input type="file" id="cf-uno" data-sin-guardar class="hide" multiple accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" aria-label="Contrato firmado del trabajador"><span id="cf-progreso" role="status" aria-live="polite"></span></div>
    <datalist id="cf-personas"></datalist><div id="cf-carga" data-sin-guardar data-captura=""></div>`:'<p class="fhint" style="font-size:12.5px;margin:0 0 8px">Consulta de contratos firmados. Tu usuario no puede subir ni quitar.</p>'}
    <div id="cf-totales" style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 10px"></div>
    <div data-sin-guardar style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end;margin-bottom:10px"><div><label for="cf-buscar">Buscar</label><input id="cf-buscar" placeholder="Número, nombre o contratista" autocomplete="off"></div><div><label for="cf-estatus">Estatus</label><select id="cf-estatus"><option value="ACTIVO">Activos</option><option value="PENDIENTE">Pendientes</option><option value="BAJA">Bajas</option><option value="">Todos</option></select></div><div><label for="cf-contrato">Contrato firmado</label><select id="cf-contrato"><option value="">Todos</option><option value="NO">Sin contrato firmado</option><option value="SI">Con contrato firmado</option></select></div></div>
    <div id="cf-omitidos" aria-live="polite"></div><div id="cf-lista" aria-live="polite"></div>
   </div>
   <div class="m-foot"><button type="button" class="btn" onclick="closeModal()">Cerrar</button><button type="button" class="btn" data-cf="actualizar">Actualizar</button><button type="button" class="btn dark" id="cf-excel" data-cf="excel" disabled>Exportar lista a Excel</button></div>`,'xl');
  const caja=$i('cf-cuerpo').parentElement;
  caja.addEventListener('click',e=>{const b=e.target.closest?.('[data-cf]');if(b&&!b.disabled)Promise.resolve(accion(b,caja)).catch(error);});
  caja.addEventListener('change',e=>{
   const t=e.target;if(t.id==='cf-archivos'||t.id==='cf-uno'){const fs=[...t.files],fijo=t.id==='cf-uno'?persona(st.destino):null;t.value='';if(t.id==='cf-uno'&&!fijo)return;agregar(fs,fijo).then(()=>{if(fijo)$i('cf-carga')?.scrollIntoView?.({block:'nearest'});}).catch(error);}
   else if(t.dataset?.cfMarca)marcar([t.dataset.cfMarca],t.checked);else if(t.id==='cf-todos')marcar(filas().vistos.map(x=>x.w.id),t.checked);
   else if(t.dataset?.cfCampo)campo(e);else if(['cf-estatus','cf-contrato'].includes(t.id))pintarLista();
  });
  $i('cf-buscar').addEventListener('input',()=>{clearTimeout(st.espera);st.espera=setTimeout(pintarLista,150);});
  return actualizar();
 }
 function antesCerrar(){
  if(!$i('cf-cuerpo'))return true;
  if(st.guardando){toast('Se están guardando contratos. Espera a que termine o presiona «Detener».','err');return false;}
  st.abierta++;st.fila=[];st.ocupado=false;st.cancelar=true;return true;
 }

 /* ---------- Bloque dentro de la ficha ---------- */
 // Subidas en curso por persona: la misma ficha tiene este bloque en dos secciones.
 const subiendo=new Map();
 async function montarFicha(cuerpo,w,vigente,arriba){
  if(!cuerpo||!w)return;let caja=cuerpo.querySelector('[data-cf-ficha]');
  if(!caja){caja=document.createElement('section');caja.dataset.cfFicha=w.id;caja.setAttribute('data-sin-guardar','');if(arriba)cuerpo.prepend(caja);else cuerpo.append(caja);}
  const est={docs:[],files:[],ocupado:false,error:'',item:null},ok=()=>caja.isConnected&&vigente();
  const pintar=()=>{
   const ed=editor(),s=est.docs?situacion(w,est.docs):'';caja.dataset.captura=est.files.length?'El contrato firmado que elegiste todavía no se ha guardado. ¿Cerrar de todos modos?':'';
   caja.innerHTML=`<div class="sect">Contrato firmado</div>${est.docs===null?'<p class="fhint" role="status">Consultando…</p>':est.error?`<div class="kv" role="alert"><b style="color:var(--amber)">Sin verificar</b><span>${esc(est.error)} <button type="button" class="btn" style="padding:2px 10px;font-size:11px" data-cff="leer">Reintentar</button></span></div>`:est.docs.length?est.docs.map(d=>`<div class="kv"><b>${d.fecha_doc?fmtD(d.fecha_doc):'Sin fecha'}</b><span>${esc(d.nombre_archivo||'Contrato')} <button type="button" class="btn" style="padding:2px 10px;font-size:11px" data-cff="ver" data-id="${esc(d.id)}">Ver</button> <button type="button" class="btn" style="padding:2px 10px;font-size:11px" data-cff="bajar" data-id="${esc(d.id)}">Descargar</button>${ed?` <button type="button" class="btn" style="padding:2px 10px;font-size:11px" data-cff="anular" data-id="${esc(d.id)}">Quitar</button>`:''}</span></div>`).join(''):'<div class="kv"><b>—</b><span>Sin contrato firmado guardado.</span></div>'}
    ${s==='ANTERIOR'?`<p class="fhint" style="color:var(--amber)">El que está guardado es de antes de su reingreso (${fmtD(w.fecha_reingreso)}). Falta el nuevo.</p>`:''}
    ${ed&&est.docs?`<div class="ficha-section-actions">${est.files.length?`<span class="fhint">${esc(est.files.map(f=>f.name).join(', '))}</span><label style="display:inline-flex;gap:6px;align-items:center;margin:0">Fecha del contrato <input type="date" data-cff-fecha value="${esc(est.fecha||'')}" max="${today()}" style="width:auto" ${est.ocupado?'disabled':''}></label><button type="button" class="btn dark" data-cff="guardar" ${est.ocupado?'disabled':''}>${est.ocupado?'<span class="spin"></span> Guardando…':'Guardar contrato firmado'}</button><button type="button" class="btn" data-cff="cancelar" ${est.ocupado?'disabled':''}>Cancelar</button>`:'<button type="button" class="btn" data-cff="elegir">Subir contrato firmado</button>'}<input type="file" class="hide" multiple accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" data-cff-archivo aria-label="Contrato firmado"></div>`:''}`;
  };
  const cargar=async()=>{est.docs=null;est.error='';pintar();try{const xs=await leer(w.id);est.docs=xs;}catch(e){est.docs=[];est.error=falla(e);}if(ok())pintar();};
  const guardar=async()=>{
   if(est.ocupado||!editor())return;const fecha=caja.querySelector('[data-cff-fecha]')?.value||'';est.fecha=fecha;if(fechaMala(fecha))throw Error('Revisa la fecha: '+fechaMala(fecha));const uid=USER?.id;
   if(subiendo.has(w.id))throw Error('Ya se está guardando un contrato de esta persona. Espera a que termine.');
   let listo;subiendo.set(w.id,new Promise(r=>{listo=r;}));est.ocupado=true;pintar();
   try{
    if(!est.item){
     const tipos=[];for(const f of est.files){if(!f.size)throw Error(f.name+' está vacío.');if(f.size>MAXIMO)throw Error(f.name+' pesa más de 50 MB. Escanéalo en blanco y negro o a 200 puntos.');const t=tipoReal(new Uint8Array(await f.slice(0,8).arrayBuffer()));if(!t)throw Error(f.name+' no es PDF, JPG ni PNG.');tipos.push(t);}
     const pdfs=tipos.filter(t=>t==='application/pdf').length;if(pdfs>1||(pdfs&&tipos.length>1))throw Error('Elige un solo PDF, o sólo las fotos de sus hojas.');
     let bytes,hash;
     if(pdfs){bytes=new Uint8Array(await est.files[0].arrayBuffer());const doc=await abrirPdf(bytes);let texto='';try{for(let p=1;p<=doc.numPages;p++)texto+=' '+await textoHoja(doc,p);}finally{await doc.destroy?.();}
      if(deOtra(texto,w,personas())&&!confirm(`El documento trae datos de otra persona.\n\n¿Guardarlo de todos modos en el expediente de ${mayusculas(w)}?`))return;
      hash=await sha256Hex(bytes);}
     else{bytes=await fotosAPdf(est.files);hash=await sha256Hex(await est.files[0].arrayBuffer());}
     est.item={bytes,hash,ruta:''};
    }
    let ya=(await repetidos([est.item.hash])).get(est.item.hash);
    // Quedó guardado aunque la respuesta anterior no llegó.
    if(ya&&est.item.ruta&&ya.archivo===est.item.ruta&&String(ya.fecha_doc||'').slice(0,10)===fecha){est.docs=[ya,...(est.docs||[]).filter(x=>x.id!==ya.id)];est.files=[];est.item=null;root.PLATINUM_FICHA?.documentosCambiaron?.([w.id]);toast(`Contrato firmado de ${mayusculas(w)} guardado.`,'ok');return;}
    if(ya){est.item=null;if(ya.trabajador_id===w.id&&!est.docs?.some(x=>x.id===ya.id))est.docs=[ya,...est.docs||[]];throw Error(ya.trabajador_id===w.id?`Ese archivo ya está guardado en su expediente${ya.fecha_doc?' con fecha '+fmtD(ya.fecha_doc):''}. Para cambiar la fecha, quítalo primero.`:'Ese archivo ya está guardado en el expediente de otra persona. Revisa que sea el correcto.');}
    // Pasar a otra sección o a otra persona no cancela lo que ya se pidió guardar.
    if(USER?.id!==uid)throw Error('Cambió la sesión. El contrato de '+mayusculas(w)+' no se guardó.');
    est.item.fecha=fecha;markWrite();const d=await archivar(w,est.item);
    est.docs=[d,...est.docs||[]];est.files=[];est.item=null;root.PLATINUM_FICHA?.documentosCambiaron?.([w.id]);toast(`Contrato firmado de ${mayusculas(w)} guardado.`,'ok');
   }finally{est.ocupado=false;subiendo.delete(w.id);listo();if(ok())pintar();}
  };
  caja.onclick=e=>{
   const b=e.target.closest?.('[data-cff]');if(!b||b.disabled||!ok())return;const a=b.dataset.cff,d=est.docs?.find(x=>x.id===b.dataset.id);
   (async()=>{
    if(a==='leer')return cargar();if(a==='elegir')return caja.querySelector('[data-cff-archivo]').click();
    if(a==='cancelar'){est.files=[];est.item=null;return pintar();}if(a==='guardar')return guardar();
    if(a==='ver'&&d)return ver(d);if(a==='bajar'&&d)return ver(d,true);
    if(a==='anular'&&d&&await quitar(d,b)){est.docs=est.docs.filter(x=>x.id!==d.id);toast('Contrato quitado. Queda registrado quién y por qué.','ok');if(ok())pintar();}
   })().catch(error);
  };
  caja.onchange=e=>{const t=e.target;if(!t.matches?.('[data-cff-archivo]')){if(t.matches?.('[data-cff-fecha]'))est.fecha=t.value;return;}
   est.files=[...t.files].sort((a,b)=>a.name.localeCompare(b.name,'es',{numeric:true}));est.item=null;est.fecha=ingreso(w);pintar();};
  if(subiendo.has(w.id)){caja.innerHTML='<div class="sect">Contrato firmado</div><p class="fhint" role="status"><span class="spin"></span> Guardando el contrato firmado…</p>';await subiendo.get(w.id);if(!ok())return;}
  await cargar();
 }
 root.PLATINUM_CONTRATOS_FIRMADOS=Object.freeze({abrir,antesCerrar,montarFicha,identificar,partir,situacion,esContrato,tipoReal,_estado:st});
})(typeof window==='undefined'?globalThis:window);
