/* ================= ARCHIVOS PARA NOI, IDSE Y SUA (29/12/2026) =================
   Una sola ventana para los archivos que se suben a cada programa. Arriba se elige el programa y el archivo; cada archivo lo
   sigue haciendo su módulo: altas (29 y 45), faltas y vacaciones (109 y 110), salarios (116) y DISPMAG (111). Aquí sólo están el
   selector, que conserva centro y semana al pasar de uno a otro, y la lista de bajas para NOI.
   NOI no importa bajas: su plantilla de trabajadores no tiene estatus ni fecha de baja. Se da la lista exacta para capturarlas. */
(function(root){
 'use strict';
 const SISTEMAS={
  NOI:{texto:'NOI',archivos:{ALTAS:'Altas',BAJAS:'Bajas',FALTAS:'Faltas y vacaciones',SALARIOS:'Salarios'},ligas:[]},
  IDSE:{texto:'IDSE',archivos:{ALTAS:'Altas y reingresos',BAJAS:'Bajas',SALARIOS:'Salarios'},ligas:[['Abrir IDSE','https://idse.imss.gob.mx/imss/']]},
  SUA:{texto:'SUA',archivos:{ALTAS:'Altas'},ligas:[['Abrir SIPARE','https://sipare.imss.gob.mx/'],['Escritorio Virtual','https://serviciosdigitales.imss.gob.mx']]}
 };
 const FILTRO={ALTAS:'ALTAS_REINGRESOS',BAJAS:'BAJAS',SALARIOS:'AJUSTE'},DE_TIPO={ALTAS:'ALTAS',BAJAS:'BAJAS',MODIFICACIONES:'SALARIOS'};
 const el=id=>document.getElementById(id),abierta=()=>!!document.querySelector('#modals .arch'),plural=(n,uno,varios)=>n+' '+(n===1?uno:varios),dmy=f=>root.PLATINUM_IDSE.fechaTexto(f);
 let donde={sistema:'NOI',archivo:'ALTAS'},turno=0,ultima=null;
 const st={turno:0,obra:null,semanas:[],semana:null,filas:[],bajas:[],salidas:[],sinFecha:0,sinPeriodo:0,papelera:0};

 /* Selector de arriba. extra: los archivos los pinta la propia pantalla (el DISPMAG lleva sus movimientos con conteo). */
 function barra(sistema,archivo,extra=''){
  donde={sistema,archivo};const s=SISTEMAS[sistema],op=(xs,v,f)=>xs.map(([k,t])=>`<button type="button" class="arch-op"${k===v?' aria-current="true"':''} onclick="PLATINUM_ARCHIVOS.ir(${f(k)})">${t}</button>`).join('');
  return `<nav class="arch" aria-label="Archivos para NOI, IDSE y SUA"><div class="arch-sistemas" role="group" aria-label="Programa">${op(Object.entries(SISTEMAS).map(([k,x])=>[k,x.texto]),sistema,k=>`'${k}'`)}</div>`
   +(extra||`<div class="arch-archivos" role="group" aria-label="Archivo para ${s.texto}">${op(Object.entries(s.archivos),archivo,k=>`'${sistema}','${k}'`)}</div>`)
   +(s.ligas.length?`<div class="arch-ligas">${s.ligas.map(([t,u])=>`<a class="btn" href="${u}" target="_blank" rel="noopener noreferrer">${t} ↗</a>`).join('')}</div>`:'')+'</nav>';
 }
 /* Centros activos por razón social; el elegido siempre está. */
 function centros(id){
  const g=new Map();for(const o of OBRAS)if(o.activa!==false||o.id===id){const e=razonSocialEmpresa(empresaDeObra(o));if(!g.has(e))g.set(e,[]);g.get(e).push(o);}
  return [...g].map(([e,os])=>`<optgroup label="${esc(e)}">${os.sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),'es')).map(o=>`<option value="${esc(o.id)}"${o.id===id?' selected':''}>${esc(o.nombre)}</option>`).join('')}</optgroup>`).join('');
 }
 const centro=()=>`<div class="idse-filtro-semana" data-sin-guardar><label for="arch-centro">Centro</label><select id="arch-centro" onchange="PLATINUM_ARCHIVOS.cambiarCentro(this)">${centros(OBRA.id)}</select></div>`;
 function actual(){
  const D=root.PLATINUM_DISPMAG._estado(),A=root.PLATINUM_AJUSTE._estado();
  if(donde.sistema==='IDSE')return {sistema:'IDSE',archivo:DE_TIPO[D.tipo],obra:D.obra||OBRA};
  return {...donde,obra:donde.archivo==='SALARIOS'&&A.obra||OBRA};
 }
 /* Semana elegida en la pantalla abierta. La de hoy no se arrastra: cada archivo abre en su periodo actual. Los salarios de NOI no
    tienen semana y una pantalla que aún carga no la ha puesto: ahí sigue valiendo la última que se eligió. También si la pantalla
    abrió el periodo que contiene a ésa: de una quincena se pasa a su primera semana y, al volver, a la misma quincena. */
 function elegida(){
  const D=root.PLATINUM_DISPMAG._estado(),F=root.PLATINUM_FALTAS_NOI._estado(),{sistema,archivo}=donde,hoy=today(),porFechas=sistema!=='IDSE'&&archivo==='ALTAS';
  const s=sistema==='IDSE'?D.semana:archivo==='SALARIOS'?null:archivo==='FALTAS'?F.semana:archivo==='BAJAS'?st.semana:rango();
  if(s&&(porFechas||!ultima||!(s.desde<=ultima.desde&&s.hasta>=ultima.desde)))ultima=!(s.desde<=hoy&&s.hasta>=hoy)?{desde:s.desde,hasta:s.hasta}:null;
  return ultima;
 }
 const rango=()=>{const desde=el('na-d1')?.value,hasta=el('na-d2')?.value;return desde&&hasta&&desde<=hasta?{desde,hasta}:null;};
 /* Altas: de NOI a SUA son las mismas personas, así que pasan las fechas tal cual y a quién se desmarcó. */
 const mismasAltas=()=>{const r=rango();return r?{...r,marcas:Object.fromEntries((window._NA||[]).map((w,i)=>[w.id,!!el('na-'+i)?.checked]))}:null;};
 const centroListo=()=>OBRA_DATOS_ID===OBRA.id&&OBRA_CARGA_COMPLETA;
 async function mostrar(sistema,archivo,obra,semana){
  const t=++turno,habia=abierta(),sigue=()=>t===turno&&(!habia||abierta()),desde=semana===undefined?undefined:semana?.desde??null;
  if(sistema==='IDSE')return root.PLATINUM_DISPMAG.abrir(FILTRO[archivo],obra,desde);
  if(archivo==='SALARIOS')return root.PLATINUM_AJUSTE.abrir(obra);
  // Lo demás se arma con el centro abierto en la plataforma.
  if(obra&&obra.id!==OBRA?.id){await selectObra(obra.id);if(OBRA?.id!==obra.id||!sigue())return;}
  if(archivo==='FALTAS')return root.PLATINUM_FALTAS_NOI.abrir(desde);
  if(archivo==='BAJAS')return abrirBajas(desde);
  return abrirAltas(sistema,semana,t);
 }
 /* Las altas usan todos los datos del centro. Mientras llegan, o si no llegan, la ventana ya está y se puede ir a otro archivo. */
 async function abrirAltas(sistema,semana,t){
  if(centroListo())return openAltasNOI(sistema,semana);
  modal(`<div class="m-head"><h2>Altas para ${SISTEMAS[sistema].texto}</h2><span class="idse-contexto">${esc(razonSocialEmpresa(empresaDeObra(OBRA)))}</span><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="arch-espera" data-sin-guardar>${barra(sistema,'ALTAS')}<div class="idse-filtros arch-altas">${centro()}</div><p class="idse-estado" role="status" id="arch-estado">Leyendo los datos del centro…</p></div>
   <div class="m-foot"><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg idse-modal');
  const sigue=()=>t===turno&&el('arch-espera');
  await conCentroCompleto(()=>{if(sigue())return openAltasNOI(sistema,semana);});
  if(!sigue())return;
  el('arch-estado').setAttribute('role','alert');el('arch-estado').innerHTML='No se pudieron leer los datos del centro. <button type="button" class="btn">Reintentar</button>';
  el('arch-estado').lastElementChild.onclick=()=>mostrar(sistema,'ALTAS',undefined,semana);
 }
 async function ir(sistema,archivo){
  const s=SISTEMAS[sistema],de=actual();if(!s)return;
  archivo=archivo||(s.archivos[de.archivo]?de.archivo:'ALTAS');if(abierta()&&de.sistema===sistema&&de.archivo===archivo)return;
  const altas=de.archivo==='ALTAS'&&archivo==='ALTAS'&&de.sistema!=='IDSE'&&sistema!=='IDSE',fechas=elegida(),semana=altas&&mismasAltas()||fechas,pregunta=CAPTURA.aviso(el('modals'));if(pregunta){if(!confirm(pregunta))return;CAPTURA.olvida();}
  return mostrar(sistema,archivo,de.obra,semana);
 }
 async function cambiarCentro(x){
  const o=OBRAS.find(y=>y.id===x.value);if(!o)return;x.disabled=true;
  try{await mostrar(donde.sistema,donde.archivo,o,elegida());}finally{if(x.isConnected){x.disabled=false;x.value=OBRA.id;}}
 }
 function abrir(){ultima=null;if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}return mostrar(donde.sistema,donde.archivo);}

 /* ---------- Bajas para NOI ---------- */
 const vigente=(t,obra)=>t===st.turno&&el('nb-root')?.dataset.turno===String(t)&&OBRA?.id===obra.id;
 function abrirBajas(desde){
  const obra=OBRA;if(desde!==undefined||st.obra?.id!==obra.id)st.semana=null;Object.assign(st,{obra,semanas:[],filas:[],bajas:[],salidas:[]});
  modal(`<div class="m-head"><h2>Bajas para NOI</h2><span class="idse-contexto">${esc(razonSocialEmpresa(empresaDeObra(obra)))}</span><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="nb-root" data-sin-guardar>
    ${barra('NOI','BAJAS')}
    <div class="idse-filtros idse-filtros-dispmag">${centro()}
     <div class="idse-filtro-semana"><label for="nb-semana">Nómina</label><select id="nb-semana" disabled><option>Consultando calendario…</option></select></div>
     <div class="idse-generar"><button type="button" class="btn dark" id="nb-excel" disabled>Excel de bajas</button></div></div>
    <p id="nb-estado" class="idse-estado" role="status" aria-live="polite"></p>
    <div id="nb-avisos" class="idse-avisos"><p class="idse-aviso" role="note"><strong>NOI no importa bajas desde un archivo.</strong> Se capturan una por una con esta lista.</p></div>
    <div class="tbl-card idse-tabla" id="nb-tabla" tabindex="0" aria-labelledby="nb-estado"></div>
    <details class="idse-excepciones" id="nb-salidas" open hidden><summary></summary><div></div></details>
    <details class="idse-excepciones" open><summary>Cómo capturarlas en NOI</summary><ol class="fhint">
     <li>Con la nómina de la baja abierta: <b>Procesos de nómina › Renuncia voluntaria</b>, o el finiquito que corresponda al motivo. Elige a la persona y presiona <b>Aceptar</b>: queda finiquitada.</li>
     <li>Si no lleva finiquito en NOI, abre su expediente y cambia su estatus a baja con la fecha de esta lista.</li>
     <li>Para el IMSS sí hay archivo: <b>IDSE › Bajas</b>.</li></ol></details>
   </div>
   <div class="m-foot"><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg idse-modal');
  el('nb-semana').onchange=e=>{const s=st.semanas.find(x=>x.id===e.target.value);if(s){st.semana=s;pintarBajas();}};
  el('nb-excel').onclick=excelBajas;
  return cargarBajas(obra,desde);
 }
 async function cargarBajas(obra,desde){
  const I=root.PLATINUM_IDSE,t=++st.turno,c=root.PLATINUM_PERSONAL.contexto();el('nb-root').dataset.turno=String(t);el('nb-estado').textContent='Consultando bajas del centro…';
  try{
   const cal=await root.PLATINUM_FALTAS_NOI.calendario(obra,desde),datos=await I.leerCentro(obra,c,'nb'+t,x=>{if(vigente(t,obra))el('nb-estado').textContent=x;});if(!vigente(t,obra))return;
   const r=I.construir({obraId:obra.id,filas:datos.filas,fichas:datos.fichas,obras:OBRAS,semanas:cal.semanales,observaciones:datos.observaciones}),fichas=new Map(datos.fichas.map(w=>[w.id,w]));
   const persona=m=>[m.primer_apellido,m.segundo_apellido,m.nombres].filter(Boolean).join(' '),todas=[...r.movimientos,...r.excepciones].filter(m=>m.tipo==='BAJA'),vistas=new Set();
   // La nómina se elige por fecha: una baja con fecha se lista aunque su semana no esté documentada o esté en dos.
   st.bajas=todas.filter(m=>I.fechaValida(m.fecha)&&!vistas.has(m.trabajador_id+m.fecha)&&vistas.add(m.trabajador_id+m.fecha)).map(m=>{
    const ingreso=(r.episodios.get(m.trabajador_id)||[]).filter(e=>e.tipo!=='BAJA'&&e.fecha<=m.fecha).pop()?.fecha||'';
    return {no:m.numero,nombre:persona(m),nss:m.nss,fecha:m.fecha,motivo:m.motivo_baja||'',ingreso};
   });
   st.sinFecha=todas.filter(m=>!I.fechaValida(m.fecha)&&m.motivo!=='CAMBIO_CENTRO_SALIDA').length;
   // Cambio directo de centro: no hay baja, pero en NOI pudo quedar activo el número que tenía aquí.
   const aqui=w=>w.obra_id===obra.id&&w.estatus!=='BAJA';
   st.papelera=r.papelera;st.salidas=datos.filas.filter(h=>h.accion!=='CORRECCION_REINGRESO'&&h.a_obra===obra.id&&h.obra&&h.obra!==obra.id&&fichas.get(h.trabajador_id)&&!fichas.get(h.trabajador_id).eliminado).map(h=>{
    const o=datos.observaciones.get(String(h.id)),dicha=o&&I.fechaTransferencia(o.despues,o.antes);
    return {no:o?.numero??null,nombre:persona(fichas.get(h.trabajador_id)),fecha:dicha||fechaMexico(new Date(h.fecha)),capturada:!dicha,destino:OBRAS.find(x=>x.id===h.obra)?.nombre||'Otro centro',ficha:fichas.get(h.trabajador_id)};
   // Quien ya regresó sigue activo aquí: sólo se avisa si volvió con otro número.
   }).filter(f=>!aqui(f.ficha)||f.no!=null&&Number(f.no)!==Number(f.ficha.no_trab)).map(({ficha,...f})=>aqui(ficha)?{...f,destino:'Regresó a este centro con el #'+(ficha.no_trab??'—')+': en NOI sólo debe quedar activo ése'}:f);
   st.semanas=cal.semanas;st.semana=cal.semanas.find(s=>s.id===st.semana?.id)||cal.actual;
   const primera=cal.semanas.reduce((m,x)=>!m||x.desde<m?x.desde:m,'');st.sinPeriodo=st.bajas.filter(f=>f.fecha>primera&&!cal.semanas.some(x=>x.desde<=f.fecha&&x.hasta>=f.fecha)).length;
   const s=el('nb-semana');s.innerHTML=cal.semanas.slice().reverse().map(x=>`<option value="${esc(x.id)}"${x.id===st.semana.id?' selected':''}>${esc(I.etiquetaSemana(x))}</option>`).join('');s.disabled=false;pintarBajas();
  }catch(e){if(!vigente(t,obra))return;el('nb-estado').setAttribute('role','alert');el('nb-estado').textContent='No se pudo consultar: '+textoError(e);}
 }
 const COLUMNAS=[['Clave','CLAVE',10],['Trabajador','NOMBRE COMPLETO',40],['NSS','NSS',15],['Ingreso','INGRESO',13],['Fecha de baja','FECHA DE BAJA',14],['Motivo','MOTIVO',36]];
 const valores=f=>[f.no??'',f.nombre,f.nss||'',dmy(f.ingreso)||'',dmy(f.fecha),f.motivo||'Sin motivo'];
 function pintarBajas(){
  const s=st.semana;st.filas=st.bajas.filter(f=>f.fecha>=s.desde&&f.fecha<=s.hasta).sort((a,b)=>a.fecha.localeCompare(b.fecha)||(a.no??1e9)-(b.no??1e9));
  el('nb-estado').textContent=plural(st.filas.length,'baja','bajas')+' · '+root.PLATINUM_IDSE.etiquetaSemana(s)+(st.sinFecha?' · '+plural(st.sinFecha,'baja del centro no tiene fecha: revísala','bajas del centro no tienen fecha: revísalas')+' en IDSE › Bajas':'')+(st.sinPeriodo?' · '+plural(st.sinPeriodo,'baja cae','bajas caen')+' en una nómina que falta en el calendario del centro':'')+(st.papelera?' · '+plural(st.papelera,'expediente del centro está en papelera y no se muestra','expedientes del centro están en papelera y no se muestran'):'');
  el('nb-tabla').innerHTML=`<table class="idse"><thead><tr>${COLUMNAS.map(c=>`<th scope="col">${c[0]}</th>`).join('')}</tr></thead><tbody>${st.filas.map(f=>'<tr>'+valores(f).map(v=>`<td>${esc(v===''?'—':v)}</td>`).join('')+'</tr>').join('')||`<tr><td colspan="${COLUMNAS.length}"><div class="empty">No hay bajas con fecha de esta nómina.</div></td></tr>`}</tbody></table>`;
  el('nb-excel').disabled=!st.filas.length;
  const van=st.salidas.filter(f=>f.fecha>=s.desde&&f.fecha<=s.hasta).sort((a,b)=>a.fecha.localeCompare(b.fecha)||(a.no??1e9)-(b.no??1e9)),caja=el('nb-salidas');caja.hidden=!van.length;
  caja.firstElementChild.textContent='Pasaron a otro centro sin baja: '+van.length;
  caja.lastElementChild.innerHTML='<p class="fhint">Si en NOI siguen activas con el número que tenían en este centro, dalas de baja ahí para que no se paguen dos veces.</p><div class="tbl-card"><table class="idse"><thead><tr><th scope="col">Clave en este centro</th><th scope="col">Trabajador</th><th scope="col">Fecha</th><th scope="col">Ahora está en</th></tr></thead><tbody>'+van.map(f=>`<tr><td>${esc(f.no??'—')}</td><td>${esc(f.nombre)}</td><td>${esc(dmy(f.fecha))}${f.capturada?' <small>(se capturó ese día)</small>':''}</td><td>${esc(f.destino)}</td></tr>`).join('')+'</tbody></table></div>';
 }
 async function excelBajas(){
  const b=el('nb-excel');if(b.disabled)return;b.disabled=true;
  const X=XLSX,I=root.PLATINUM_IDSE,s=st.semana,n=COLUMNAS.length-1,filas=st.filas.map(valores),wb=X.utils.book_new(),T=ST.cell,C=ST.cellC;
  try{
   X.utils.book_append_sheet(wb,buildSheet([['BAJAS PARA CAPTURAR EN NOI'],[st.obra.nombre+' · '+I.etiquetaSemana(s)],COLUMNAS.map(c=>c[1]),...filas],[ST.title,[ST.sub],ST.head,...filas.map(()=>[C,T,C,C,C,T])],COLUMNAS.map(c=>c[2]),[0,1].map(r=>({s:{r,c:0},e:{r,c:n}})),[{hpt:26},{hpt:16},{hpt:24}]),'Bajas');
   wb.__auditObraIds=[st.obra.id];wb.__empresaPorHoja={Bajas:empresaDeObra(st.obra)};
   await dl(wb,['NOI_BAJAS',I.limpiar(st.obra.nombre),s.ejercicio,I.rotuloArchivo(s)].join('_')+'.xlsx');toast('Excel generado: '+plural(filas.length,'baja','bajas')+'.','ok');
  }catch(e){toast('No se pudo generar el Excel: '+textoError(e),'err');}finally{if(b.isConnected)b.disabled=!st.filas.length;}
 }
 root.PLATINUM_ARCHIVOS=Object.freeze({abrir,ir,barra,centro,centros,cambiarCentro,SISTEMAS,_estado:()=>({...donde,bajas:st})});
})(window);
