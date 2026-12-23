/* Personal por semana (2026-12-10): cuántas personas estuvieron registradas en el centro cada semana, desde la semana 1 de
   la obra hasta la semana en curso, con el desglose por contratista. Sólo lectura: no escribe fichas, historial ni nómina.
   Fuentes (las mismas del reporte IDSE, 100): historial_laboral_efectivo (sin bajas revertidas), fichas y calendario del
   centro (PLATINUM_PERIODOS + semana 1 del centro).
   - Una persona cuenta en la semana si estuvo registrada en el centro al menos un día de ella: desde su alta o reingreso
     en el centro (o su llegada por cambio de centro) hasta su baja (o su salida a otro centro, el día anterior).
   - La llegada por transferencia usa la fecha escrita en observaciones («TRANSFERIDO DE … EL aaaa-mm-dd»); sin ella, la
     fecha de captura del cambio. La fecha de alta de quien conserva antigüedad no es la de su llegada al centro.
   - El estado actual de la ficha manda sobre el último tramo (bajas deshechas con una reactivación, bajas recapturadas
     con su fecha original); si llegó y salió por cambio de centro el mismo día, no estuvo en el centro.
   - Alta y baja el mismo día: no llegó a trabajar (no aparece en la nómina); se informa aparte y no suma al total.
   - Fichas eliminadas (último movimiento: eliminación) no cuentan.
   - Contratista: el vigente al último día de la semana en que la persona estuvo en el centro, según el historial de
     cambios de la ficha (fecha de captura); antes del primer registro del historial, el primero conocido.
   - Altas y bajas de la semana incluyen las llegadas y salidas por cambio de centro.
   - Reactivación sin fecha de reingreso: deshace la baja capturada antes que ella.
   - Las semanas iniciales del calendario sin personal (numeración anterior a la obra) se omiten.
   Validado contra los cierres de nómina (personas distintas, 2026-12-10): INFONAVIT S24–S36 12 de 13 iguales (S28 difiere en 1
   por un reingreso corregido después de pagar la nómina); Jardines S18, S19, S20 y S23 iguales; Bancomer igual. */
(function(root){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??'');
 const ISO=/^\d{4}-\d{2}-\d{2}$/;
 const SIN='SIN CONTRATISTA';
 const MESES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
 const I=()=>{const x=root.PLATINUM_IDSE;if(!x)throw Error('No cargó el módulo de movimientos (IDSE). Recarga la plataforma.');return x;};
 function valida(v){if(typeof v!=='string'||!ISO.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;}
 function dia(iso,n){const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
 /* Una marca de tiempo (captura) se lee como el día de la Ciudad de México; una fecha escrita se conserva. */
 const fecha10=v=>v==null?null:String(v).length>10?fechaMexico(String(v)):String(v);
 const contratistaDe=v=>{const s=String(v??'').trim().toUpperCase();return s||SIN;};
 function rango(d,h){
  const [a,m,x]=d.split('-').map(Number),[b,n,y]=h.split('-').map(Number);
  return a===b&&m===n?`${x}–${y} ${MESES[m-1]} ${a}`:a===b?`${x} ${MESES[m-1]} – ${y} ${MESES[n-1]} ${a}`:`${x} ${MESES[m-1]} ${a} – ${y} ${MESES[n-1]} ${b}`;
 }
 const ordenHist=(a,b)=>String(a.fecha||'').localeCompare(String(b.fecha||''))||(Number(a.id)-Number(b.id)||String(a.id).localeCompare(String(b.id)));

 /* ---------------- Núcleo puro (sin DOM ni red) ---------------- */
 /* Tramos [inicio, fin|null] de una persona en el centro a partir de sus eventos reconstruidos (IDSE) y sus cambios de
    centro. Entradas: alta/reingreso en el centro y cambio hacia el centro. Salidas: baja en el centro y cambio hacia otro
    centro (la persona deja el centro el día anterior al cambio). */
 function tramosPersona({obraId,eventos=[],cambios=[],ficha=null,fechaCambio=c=>fecha10(c.capturado)}){
  const marcas=[],excepciones=[];
  const conserva=ficha&&/REINGRESO POR TRANSFERENCIA/i.test(ficha.observaciones||'')&&/CONSERVA ANTIG/i.test(ficha.observaciones||'');
  const bajas=eventos.filter(e=>e.obra_id===obraId&&e.tipo==='BAJA'&&valida(e.fecha)&&secuencia(e.historial_id)!=null);
  for(const e of eventos){
   if(e.obra_id!==obraId)continue;
   let f=e.fecha;
   // Alta que conserva antigüedad: la fecha de la ficha es la de antigüedad; la llegada es la de la transferencia o su captura.
   if(conserva&&e.subtipo==='ALTA'&&String(e.id).startsWith('h'))f=I().fechaTransferencia(ficha.observaciones,'')||fecha10(e.capturado)||f;
   /* Reactivación sin fecha de reingreso: deshace la última baja capturada antes que ella; se ubica justo después de esa
      baja (misma fecha, orden de captura), de modo que una baja recapturada después la vuelve a cerrar. */
   if(!valida(f)&&e.subtipo==='REINGRESO'&&e.motivo==='REACTIVACION_SIN_FECHA'){
    const o=secuencia(e.historial_id),previa=o==null?null:bajas.filter(b=>secuencia(b.historial_id)<o).sort((a,b)=>secuencia(b.historial_id)-secuencia(a.historial_id))[0];
    const fd=previa?previa.fecha:fecha10(e.capturado);
    if(valida(fd)){marcas.push({fecha:fd,fin:fd,entra:true,deshace:true,orden:o,cambio:false});continue;}
   }
   if(!valida(f)){excepciones.push({motivo:e.motivo||'FECHA_INVALIDA',subtipo:e.subtipo,fecha:e.fecha});continue;}
   const entra=e.tipo!=='BAJA';
   marcas.push({fecha:f,fin:f,entra,orden:secuencia(e.historial_id),cambio:false});
  }
  for(const c of cambios){
   if(c.de!==obraId&&c.a!==obraId)continue;
   const f=fechaCambio(c);
   if(!valida(f)){excepciones.push({motivo:'CAMBIO_SIN_FECHA',subtipo:c.a===obraId?'ENTRADA':'SALIDA',fecha:null});continue;}
   if(c.a===obraId)marcas.push({fecha:f,fin:f,entra:true,orden:secuencia(c.historial_id),cambio:true});
   if(c.de===obraId)marcas.push({fecha:f,fin:dia(f,-1),entra:false,orden:secuencia(c.historial_id),cambio:true});
  }
  /* Orden: fecha del suceso y, el mismo día, el orden de captura (llegó y se fue el mismo día por cambio de centro = nunca
     estuvo). Sin orden de captura, primero la entrada (alta y baja el mismo día = un día en el centro). */
  marcas.sort((a,b)=>a.fecha.localeCompare(b.fecha)||(a.orden!=null&&b.orden!=null&&a.orden!==b.orden?a.orden-b.orden:(a.entra===b.entra?0:a.entra?-1:1)));
  const tramos=[];let dentro=null,porBaja=false;
  for(const m of marcas){
   if(m.deshace&&dentro==null&&porBaja&&tramos.length){dentro=tramos.pop()[0];porBaja=false;continue;}
   if(m.entra){if(dentro==null)dentro=m.fecha;continue;}
   if(dentro==null)continue;
   // Salida por cambio el mismo día de la llegada: el tramo queda vacío (no se cuenta). Baja: al menos el día de la baja.
   if(m.fin>=dentro)tramos.push([dentro,m.fin]);else if(!m.cambio)tramos.push([dentro,dentro]);
   porBaja=!m.cambio;dentro=null;
  }
  if(dentro!=null)tramos.push([dentro,null]);
  cuadrarConFicha(tramos,ficha,obraId,conserva);
  return {tramos:fundir(tramos),excepciones};
 }
 /* El estado actual de la ficha manda sobre el último tramo (historial corregido a mano: bajas deshechas con una
    reactivación sin fecha, bajas recapturadas con su fecha original, etc.). Sólo si la ficha está en este centro. */
 function cuadrarConFicha(tramos,ficha,obraId,conserva){
  if(!ficha||ficha.eliminado||ficha.obra_id!==obraId)return;
  const ult=tramos[tramos.length-1],abierto=!!ult&&ult[1]==null;
  if(String(ficha.estatus||'').trim().toUpperCase()==='BAJA'){
   if(!abierto)return;
   const fb=fecha10(ficha.fecha_baja);tramos.pop();
   if(valida(fb)&&fb>=ult[0])tramos.push([ult[0],fb]); // baja anterior a la llegada: el tramo no existió
   return;
  }
  if(abierto)return;
  const re=fecha10(ficha.fecha_reingreso),al=fecha10(ficha.fecha_alta);
  let inicio=valida(re)?re:valida(al)?al:null;
  if(conserva&&!valida(re))inicio=I().fechaTransferencia(ficha.observaciones,'')||inicio;
  if(ult&&(!valida(inicio)||inicio<=dia(ult[1],1)))ult[1]=null; // sigue activa: la última baja se deshizo
  else if(valida(inicio))tramos.push([inicio,null]);
 }
 /* Tramos encimados (reingreso con fecha anterior a la baja, etc.) se funden en uno. */
 function fundir(tramos){
  const xs=tramos.slice().sort((a,b)=>a[0].localeCompare(b[0])),out=[];
  for(const [i,f] of xs){
   const u=out[out.length-1];
   if(u&&(u[1]==null||i<=u[1])){if(u[1]!=null&&(f==null||f>u[1]))u[1]=f;continue;}
   out.push([i,f]);
  }
  return out;
 }
 const secuencia=v=>{const n=Number(v);return v!=null&&v!==''&&Number.isFinite(n)?n:null;};
 /* Contratista vigente por fecha: cambios del historial (fecha de captura) y, antes del primero, el primer valor conocido. */
 function lineaContratista(filas,ficha){
  const cambios=[];let actual;
  for(const h of filas){
   // null = la fila no trae el dato (no es un cambio); cadena vacía = sin contratista.
   const d=h.c==null?undefined:contratistaDe(h.c),a=h.a_c==null?undefined:contratistaDe(h.a_c);
   if(actual===undefined){
    actual=h.accion==='ALTA'?(d??a):(a??d);
    if(actual!==undefined)cambios.push({desde:null,contratista:actual});
   }
   if(d!==undefined&&d!==actual){actual=d;cambios.push({desde:fecha10(h.fecha),contratista:d});}
  }
  if(!cambios.length)cambios.push({desde:null,contratista:contratistaDe(ficha?.contratista)});
  return fecha=>{let c=cambios[0].contratista;for(const x of cambios){if(x.desde==null||x.desde<=fecha)c=x.contratista;else break;}return c;};
 }
 /* Plantilla por semana del centro. semanas: calendario del centro (IDSE.semanasCentro); hasta: fecha de hoy del centro. */
 function plantilla({obraId,filas=[],fichas=[],observaciones=new Map(),semanas=[],hasta}){
  if(!valida(hasta))throw Error('Fecha de corte inválida.');
  const X=I(),porTrab=new Map(),fichaDe=new Map(fichas.filter(w=>w&&w.id).map(w=>[w.id,w]));
  // Ficha eliminada: su último movimiento es la eliminación (no se volvió a capturar después).
  const ultimo=new Map();
  for(const h of filas){if(h&&h.trabajador_id){const u=ultimo.get(h.trabajador_id);if(!u||ordenHist(u,h)<0)ultimo.set(h.trabajador_id,h);}}
  const eliminada=id=>ultimo.get(id)?.accion==='ELIMINACION';
  for(const h of filas){
   if(!h||!h.trabajador_id||!X.ACCIONES.includes(h.accion))continue;
   if(!porTrab.has(h.trabajador_id))porTrab.set(h.trabajador_id,[]);
   porTrab.get(h.trabajador_id).push(h);
  }
  const ids=new Set([...porTrab.keys(),...fichas.filter(w=>w&&w.obra_id===obraId).map(w=>w.id)]);
  const fechaCambio=c=>{const o=observaciones.get(String(c.historial_id));return (o&&X.fechaTransferencia(o.despues,o.antes))||fecha10(c.capturado);};
  const personas=[],excepciones=[];let papelera=0;
  for(const id of ids){
   const w=fichaDe.get(id);
   if(w?.eliminado||(!w&&eliminada(id))){papelera++;continue;}
   const hs=(porTrab.get(id)||[]).slice().sort(ordenHist);
   if(!hs.some(h=>h.obra_id===obraId)&&w?.obra_id!==obraId)continue;
   const r=X.reconstruir(id,hs,w),t=tramosPersona({obraId,eventos:r.eventos,cambios:r.cambios,ficha:w,fechaCambio});
   for(const e of t.excepciones)excepciones.push({trabajador_id:id,numero:w?.no_trab??null,...e});
   if(t.tramos.length)personas.push({id,numero:w?.no_trab??null,tramos:t.tramos,contratista:lineaContratista(hs,w)});
  }
  const lista=semanas.filter(s=>valida(s.desde)&&valida(s.hasta)&&s.desde<=hasta).slice().sort((a,b)=>a.desde.localeCompare(b.desde));
  const contratistas=new Set(),resultado=lista.map(s=>{
   const cuenta=new Map();let total=0,altas=0,bajas=0,mismoDia=0;
   for(const p of personas){
    let fin=null,esta=false,unDia=false;
    for(const [i,f] of p.tramos){
     if(i>s.hasta||(f!=null&&f<s.desde))continue;
     // Alta y baja el mismo día: no llegó a trabajar (no se paga en la nómina); se informa aparte.
     if(f===i){unDia=true;continue;}
     esta=true;const fz=f==null||f>s.hasta?s.hasta:f;if(!fin||fz>fin)fin=fz;
     if(i>=s.desde)altas++;
     if(f!=null&&f<=s.hasta)bajas++;
    }
    if(!esta){if(unDia)mismoDia++;continue;}
    total++;const c=p.contratista(fin);contratistas.add(c);cuenta.set(c,(cuenta.get(c)||0)+1);
   }
   return {semana:s,total,altas,bajas,mismo_dia:mismoDia,en_curso:s.desde<=hasta&&s.hasta>=hasta,
    contratistas:[...cuenta].map(([nombre,n])=>({nombre,total:n})).sort((a,b)=>b.total-a.total||a.nombre.localeCompare(b.nombre,'es'))};
  });
  const cuentan=personas.filter(p=>p.tramos.some(([i,f])=>f!==i)).length;
  // Semanas iniciales sin personal (calendarios cuya numeración empieza antes de la obra): se omiten.
  const primera=resultado.findIndex(x=>x.total>0),omitidas=primera<0?resultado.length:primera;
  return {semanas:resultado.slice(omitidas),omitidas,contratistas:[...contratistas].sort((a,b)=>a.localeCompare(b,'es')),personas:cuentan,mismo_dia:personas.length-cuentan,excepciones,papelera};
 }
 function etiqueta(s){
  if(!s)return '';
  if(s.fuente==='NOI')return (s.numero!=null?'NOI '+s.numero:'Clave S'+s.clave)+(s.periodicidad==='QUINCENAL'?' (quincena)':'');
  return 'Semana '+s.numero;
 }
 /* Libro: una fila por semana con total, altas, bajas y una columna por contratista. */
 function libro(X,obra,datos){
  const cs=datos.contratistas,enc=['SEMANA','DESDE','HASTA','TOTAL','ALTAS','BAJAS',...cs,'ALTA Y BAJA EL MISMO DÍA (NO CUENTAN)'];
  const rows=[[`PERSONAL POR SEMANA · ${obra?.nombre||''}`],enc,...datos.semanas.map(x=>{const m=new Map(x.contratistas.map(c=>[c.nombre,c.total]));
   return [etiqueta(x.semana)+(x.en_curso?' (en curso)':''),x.semana.desde,x.semana.hasta,x.total,x.altas,x.bajas,...cs.map(c=>m.get(c)||0),x.mismo_dia||0];})];
  const ws=X.utils.aoa_to_sheet(rows);ws['!cols']=enc.map((_,i)=>({wch:i===0?20:i<3?12:Math.min(24,Math.max(10,String(enc[i]).length+2))}));
  ws['!merges']=[{s:{r:0,c:0},e:{r:0,c:enc.length-1}}];
  const wb=X.utils.book_new();X.utils.book_append_sheet(wb,ws,'Personal por semana');return wb;
 }

 /* ---------------- Lectura (sólo lectura, paginada, contexto vigente) ---------------- */
 const COLS_FICHA='id,obra_id,no_trab,eliminado,estatus,fecha_alta,fecha_baja,fecha_reingreso,contratista,observaciones';
 const COLS_HIST='id,obra_id,trabajador_id,accion,fecha,alta:datos_despues->>fecha_alta,baja:datos_despues->>fecha_baja,re:datos_despues->>fecha_reingreso,est:datos_despues->>estatus,obra:datos_despues->>obra_id,'
  +'a_alta:datos_antes->>fecha_alta,a_baja:datos_antes->>fecha_baja,a_re:datos_antes->>fecha_reingreso,a_est:datos_antes->>estatus,a_obra:datos_antes->>obra_id,reversion:datos_despues->>reversion_historial_id,'
  +'c:datos_despues->>contratista,a_c:datos_antes->>contratista';
 const LOTE=80,PARALELO=3;
 async function enLotes(ids,fn,avance){
  const lotes=[];for(let i=0;i<ids.length;i+=LOTE)lotes.push(ids.slice(i,i+LOTE));
  const out=[];let hechos=0,sig=0;
  async function trabajador(){while(sig<lotes.length){const i=sig++;out[i]=await fn(lotes[i],i);hechos++;avance?.(hechos,lotes.length);}}
  await Promise.all(Array.from({length:Math.min(PARALELO,lotes.length)},trabajador));
  return out.flat();
 }
 async function leerCentro(obra,turno,avance){
  const P=root.PLATINUM_PERSONAL,k='plantilla:'+obra.id+':'+turno,leer=(t,clave,f)=>P.leer(t,k+':'+clave,f).then(r=>r.filas),A=I().ACCIONES;
  avance?.('Consultando calendario y personas del centro…');
  const [cal,fichasCentro,conMovimiento]=await Promise.all([
   root.PLATINUM_PERIODOS.cargar(obra.id),
   leer('trabajadores','fichas',q=>q.select(COLS_FICHA).eq('obra_id',obra.id).eq('eliminado',false)),
   leer('historial','personas',q=>q.select('id,trabajador_id').eq('obra_id',obra.id).in('accion',A))
  ]);
  const enCentro=new Set(fichasCentro.map(w=>w.id));
  const ids=[...new Set([...fichasCentro.map(w=>w.id),...conMovimiento.map(h=>h.trabajador_id)])].filter(Boolean).sort();
  const fuera=ids.filter(id=>!enCentro.has(id));
  const fichasFuera=fuera.length?await enLotes(fuera,(lote,i)=>leer('trabajadores','fuera'+i,q=>q.select(COLS_FICHA).in('id',lote))):[];
  const filas=await enLotes(ids,(lote,i)=>leer('historial_laboral_efectivo','lote'+i,q=>q.select(COLS_HIST).in('trabajador_id',lote).in('accion',[...A,'ELIMINACION'])),
   (n,t)=>avance?.('Consultando historial laboral (lote '+n+' de '+t+')…'));
  const cambios=filas.filter(h=>h.accion==='MODIFICACION'&&h.a_obra&&h.obra&&h.a_obra!==h.obra&&(h.a_obra===obra.id||h.obra===obra.id)).map(h=>h.id);
  const obs=cambios.length?await enLotes(cambios,(lote,i)=>leer('historial','obs'+i,q=>q.select('id,despues:datos_despues->>observaciones,antes:datos_antes->>observaciones').in('id',lote))):[];
  return {periodos:cal?.periodos||[],fichas:[...fichasCentro,...fichasFuera],filas,observaciones:new Map(obs.map(o=>[String(o.id),o]))};
 }

 /* ---------------- Vista ---------------- */
 const obraActual=()=>typeof OBRA!=='undefined'?OBRA:null;
 const aviso=(m,c)=>{if(typeof toast==='function')toast(m,c);};
 const el=id=>document.getElementById(id);
 const escH=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const st={turno:0,obra:null,datos:null,resultado:null,recientes:false,error:null};
 function vigente(t,c,obra){const P=root.PLATINUM_PERSONAL;return t===st.turno&&el('ps-root')?.dataset.turno===String(t)&&(!P||P.vigente(c))&&obraActual()?.id===obra.id;}
 function hoyCentro(){return root.PLATINUM_PERIODOS?.fechaLocal?root.PLATINUM_PERIODOS.fechaLocal(new Date()):today();}
 function abrir(){
  const obra=obraActual();if(!obra){aviso('Selecciona un centro de trabajo.','err');return;}
  const t=++st.turno,c=root.PLATINUM_PERSONAL?.contexto();
  Object.assign(st,{obra,datos:null,resultado:null,error:null});
  modal(`<div class="m-head"><h2>👷 Personal por semana</h2><span class="fhint" style="margin-left:8px">${escH(obra.nombre)}</span><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="ps-root" data-turno="${t}">
    <style>${ESTILO}</style>
    <p class="fhint">Personas registradas en el centro <b>al menos un día</b> de cada semana (por eso puede dar más que «Plantilla a una fecha», que cuenta un solo día), desde la primera semana con personal hasta la semana en curso. Abre una semana para ver el desglose por contratista. Altas y bajas incluyen los cambios de centro. Se calcula con el padrón y su historial cada vez que abres esta pantalla.</p>
    <p id="ps-estado" role="status" aria-live="polite">Consultando el personal del centro…</p>
    <div id="ps-resumen"></div>
    <div class="cg-toolbar" style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0">
     <button type="button" class="btn" id="ps-abrir" disabled>Desplegar todas</button><button type="button" class="btn" id="ps-cerrar" disabled>Contraer todas</button>
     <button type="button" class="btn" id="ps-orden" disabled>Más recientes primero</button><button type="button" class="btn dark" id="ps-excel" disabled>Descargar Excel</button></div>
    <div id="ps-lista"></div>
    <details id="ps-notas" hidden><summary></summary><div class="fhint"></div></details>
   </div>
   <div class="m-foot"><button type="button" class="btn" id="ps-recargar" disabled>Actualizar</button><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  el('ps-abrir').onclick=()=>document.querySelectorAll('#ps-lista details').forEach(d=>d.open=true);
  el('ps-cerrar').onclick=()=>document.querySelectorAll('#ps-lista details').forEach(d=>d.open=false);
  el('ps-orden').onclick=()=>{st.recientes=!st.recientes;pintar();};
  el('ps-excel').onclick=descargar;
  el('ps-recargar').onclick=()=>abrir();
  return cargar(t,c,obra);
 }
 async function cargar(t,c,obra){
  try{
   const datos=await leerCentro(obra,t,txt=>{if(vigente(t,c,obra))el('ps-estado').textContent=txt;});
   if(!vigente(t,c,obra))return;
   const X=I(),estricto=!!root.PLATINUM_PERIODOS?.estricto(obra);
   const base=typeof semanaBaseObra==='function'?semanaBaseObra(obra):(obra.semana_base||obra.fecha_inicio||'2026-03-30');
   const semanas=X.semanasCentro({periodos:datos.periodos,estricto,base:estricto?null:String(base).slice(0,10),hasta:hoyCentro()});
   if(!semanas.length)throw Error(estricto?'El centro no tiene periodos NOI documentados. Incorpóralos en Recibos PDF y XML → Calendario NOI.':'No se pudo construir el calendario del centro.');
   st.datos=datos;st.resultado=plantilla({obraId:obra.id,filas:datos.filas,fichas:datos.fichas,observaciones:datos.observaciones,semanas,hasta:hoyCentro()});
   for(const b of ['ps-abrir','ps-cerrar','ps-orden','ps-excel','ps-recargar'])el(b).disabled=false;
   pintar();
  }catch(e){
   if(!vigente(t,c,obra))return;
   st.error=e.message;el('ps-estado').textContent='No se pudo calcular el personal por semana: '+textoError(e);el('ps-estado').setAttribute('role','alert');el('ps-recargar').disabled=false;
  }
 }
 /* Estilos de la vista (acotados a #ps-root). En pantallas angostas la variación pasa a su propio renglón. */
 const ESTILO='#ps-root .ps-semana{border:1px solid var(--line,#d8dee8);border-radius:8px;margin:6px 0;padding:0 10px}'
  +'#ps-root .ps-semana.en-curso{border-color:var(--blue,#2563eb)}'
  +'#ps-root .ps-sum{display:grid;grid-template-columns:minmax(150px,1.3fr) minmax(120px,.6fr) minmax(60px,1fr) minmax(190px,1fr);gap:4px 12px;align-items:center;padding:8px 0;list-style:none}'
  +'#ps-root .ps-sum::-webkit-details-marker{display:none}'
  +'#ps-root .ps-chev{display:inline-block;width:1em;transition:transform .15s;color:var(--mut,#667085)}#ps-root .ps-semana[open] .ps-chev{transform:rotate(90deg)}'
  +'#ps-root .ps-fechas{font-weight:500;color:var(--mut,#667085);font-size:12px;margin-left:1em}'
  +'#ps-root .ps-total{white-space:nowrap;font-weight:500}#ps-root .ps-total b{font-size:15px}'
  +'#ps-root .ps-var{font-weight:500;color:var(--mut,#667085);font-size:12px}'
  +'#ps-root .ps-barra{height:8px;border-radius:4px;background:var(--blue,#2563eb)}#ps-root .ps-barra.c{background:var(--green,#16a34a)}'
  +'#ps-root .ps-det{width:100%;min-width:0;margin:0 0 10px}#ps-root .ps-det td,#ps-root .ps-det th{padding:4px 6px}#ps-root .ps-det th{position:static;cursor:default}'
  +'@media (max-width:640px){#ps-root .ps-sum{grid-template-columns:1fr auto}#ps-root .ps-sum .ps-pista{display:none}#ps-root .ps-var{grid-column:1/-1;margin-left:1em}#ps-root .ps-det th:last-child,#ps-root .ps-det td:last-child{display:none}}'
  +'@media (prefers-reduced-motion:reduce){#ps-root .ps-chev{transition:none}}';
 function pintar(){
  const r=st.resultado;if(!r)return;
  const xs=r.semanas,actual=xs.find(x=>x.en_curso)||xs[xs.length-1],max=xs.reduce((m,x)=>!m||x.total>m.total?x:m,null);
  el('ps-estado').textContent=xs.length+' semana(s) del centro · '+r.personas+' persona(s) distintas registradas';
  el('ps-resumen').innerHTML=actual?`<div class="stats"><div class="stat b"><div class="n">${actual.total}</div><div class="l">${escH(etiqueta(actual.semana))}${actual.en_curso?' (en curso)':''}</div></div>
   <div class="stat"><div class="n">${max.total}</div><div class="l">Máximo · ${escH(etiqueta(max.semana))}</div></div>
   <div class="stat g"><div class="n">${actual.contratistas.length}</div><div class="l">Contratistas esta semana</div></div></div>`:'';
  el('ps-orden').textContent=st.recientes?'Semana 1 primero':'Más recientes primero';
  const tope=Math.max(1,...xs.map(x=>x.total)),orden=st.recientes?xs.slice().reverse():xs;
  const barra=(n,de,c)=>`<div aria-hidden="true" class="ps-barra${c?' c':''}" style="width:${Math.round(100*n/Math.max(1,de))}%;min-width:${n?2:0}px"></div>`;
  el('ps-lista').innerHTML=orden.length?orden.map(x=>{const i=xs.indexOf(x),prev=i>0?xs[i-1].total:null,d=prev==null?null:x.total-prev;
   const variacion=[d==null?null:d===0?'Sin cambio':(d>0?'+':'')+d+' vs anterior',x.altas+' alta'+(x.altas===1?'':'s'),x.bajas+' baja'+(x.bajas===1?'':'s')].filter(Boolean).join(' · ');
   return `<details class="ps-semana${x.en_curso?' en-curso':''}" data-semana="${escH(x.semana.id)}">
    <summary class="ps-sum">
     <div><b><i class="ps-chev" aria-hidden="true">▸</i>${escH(etiqueta(x.semana))}</b>${x.en_curso?' <i class="tag">En curso</i>':''}<br><div class="ps-fechas">${escH(rango(x.semana.desde,x.semana.hasta))}</div></div>
     <div class="ps-total"><b>${x.total}</b> trabajador${x.total===1?'':'es'}</div>
     <div class="ps-pista">${barra(x.total,tope)}</div>
     <div class="ps-var">${variacion}</div></summary>
    ${x.contratistas.length?`<table class="ps-det"><thead><tr><th scope="col">Contratista</th><th scope="col">Trabajadores</th><th scope="col">%</th><th scope="col" style="width:40%">Proporción</th></tr></thead><tbody>
     ${x.contratistas.map(c=>`<tr><td>${escH(c.nombre)}</td><td><b>${c.total}</b></td><td>${(100*c.total/x.total).toFixed(1)}%</td><td>${barra(c.total,x.total,true)}</td></tr>`).join('')}</tbody></table>`
     :'<p class="fhint">Sin personal registrado en esta semana.</p>'}
    ${x.mismo_dia?`<p class="fhint" style="margin:6px 0 0">Además, ${x.mismo_dia} alta${x.mismo_dia===1?'':'s'} dada${x.mismo_dia===1?'':'s'} de baja el mismo día (no llegaron a trabajar; no se cuentan).</p>`:''}</details>`;}).join(''):'<div class="empty">El centro aún no tiene personal registrado en su calendario.</div>';
  const notas=el('ps-notas'),n=r.excepciones.length,md=r.mismo_dia||0;
  notas.hidden=!n&&!r.papelera&&!md&&!r.omitidas;
  notas.querySelector('summary').textContent='Notas del cálculo'+(md?' · '+md+' persona(s) sólo con alta y baja el mismo día':'')+(n?' · '+n+' movimiento(s) sin fecha':'')+(r.papelera?' · '+r.papelera+' expediente(s) eliminados omitidos':'');
  const ps=[];
  if(md)ps.push(md+' persona(s) tuvieron alta y baja el mismo día y nunca más volvieron: no llegaron a trabajar y no cuentan en ninguna semana (se indican dentro de cada semana).');
  if(n)ps.push('Movimientos del historial sin fecha (por ejemplo, reactivaciones sin fecha de reingreso); para esas personas se tomó el estado actual de su ficha: '+[...new Set(r.excepciones.map(x=>'#'+(x.numero??'?')))].slice(0,40).map(escH).join(', ')+(n>40?'…':'')+'.');
  if(r.papelera)ps.push(r.papelera+' expediente(s) eliminados no se cuentan.');
  if(r.omitidas)ps.push('Se omiten '+r.omitidas+' semana(s) iniciales del calendario del centro sin personal registrado.');
  notas.querySelector('div').innerHTML=ps.map(t=>'<p>'+t+'</p>').join('');
 }
 function descargar(){
  const X=root.XLSX;if(!X){aviso('No se cargó el generador de Excel. Recarga la página.','err');return;}
  if(!st.resultado)return;
  try{
   const wb=libro(X,st.obra,st.resultado),archivo='PERSONAL_POR_SEMANA_'+String(st.obra?.nombre||'CENTRO').normalize('NFKD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,'_')+'.xlsx',bajar=()=>X.writeFile(wb,archivo);
   if(typeof root.registrarExportacion!=='function')bajar();
   else root.registrarExportacion(wb,archivo,{centros:[st.obra?.id]}).then(bajar).catch(e=>aviso(e.message,'err'));
  }
  catch(e){aviso('No se pudo generar el Excel: '+e.message,'err');}
 }
 root.PLATINUM_PERSONAL_SEMANA=Object.freeze({abrir,tramosPersona,lineaContratista,plantilla,etiqueta,libro,leerCentro,_estado:()=>st});
})(typeof window!=='undefined'?window:globalThis);
