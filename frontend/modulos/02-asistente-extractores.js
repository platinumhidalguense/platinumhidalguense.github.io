/* ============================================================
   v37 · ASISTENTE INTELIGENTE (RAG) + EXTRACTOR DE JSON
   Todo pasa por Edge Functions: la llave de Google NUNCA vive en este archivo
   (es público en GitHub Pages). El asistente hereda la sesión del usuario, así
   que la búsqueda respeta el RLS y nadie ve obras que no le tocan.
   ============================================================ */
const IA_FN={chat:'gemini-chat',extract:'gemini-extract',embed:'gemini-embed'};
function iaBaseUrl(){
  const c=getCfg();
  return c&&c.url?String(c.url).replace(/\/$/,'')+'/functions/v1/':'';
}
async function iaLlamar(fn,cuerpo,ms=45000){
  const base=iaBaseUrl();
  if(!base)throw new Error('Falta configurar Supabase en esta computadora.');
  const {data:{session}}=await sb.auth.getSession();
  if(!session)throw new Error('Tu sesión expiró. Vuelve a entrar.');
  const ctrl=new AbortController();
  const t=setTimeout(()=>ctrl.abort(),ms);
  try{
    const r=await fetch(base+fn,{method:'POST',signal:ctrl.signal,
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token},
      body:JSON.stringify(cuerpo||{})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok&&!j.respuesta&&!j.error)throw new Error('El servicio respondió '+r.status);
    return j;
  }catch(e){
    /* "Failed to fetch" no dice nada útil: el navegador lo suelta igual cuando la
       función no existe, cuando el permiso de origen (CORS) falla y cuando no hay
       internet. Aquí se traduce a algo accionable. */
    if(e&&e.name==='AbortError')throw new Error('Se tardó demasiado. Intenta otra vez.');
    if(e instanceof TypeError||/failed to fetch|networkerror|load failed/i.test(String(e.message||''))){
      throw new Error('No pude comunicarme con el asistente. Revisa el internet y vuelve a intentar.\n\n'+
        'Si lo demás del sistema sí funciona, avisa a quien lo administra: en ⚙ Administración → 🤖 Asistente e índice de IA → «Probar conexión» se ve la causa.');
    }
    throw e;
  }finally{clearTimeout(t);}
}
/* ---------- DIAGNÓSTICO: dice exactamente qué falta ----------
   Prueba las 3 funciones y traduce cada resultado a una instrucción concreta. */
async function iaProbarConexion(){
  const out=$('ia-diag'); if(out)out.innerHTML=skeletonRows(3,'1fr 2fr','Probando las 3 funciones...');
  const base=iaBaseUrl();
  const {data:{session}}=await sb.auth.getSession();
  const filas=[];
  if(!base)filas.push({fn:'—',ok:false,msg:'No hay Supabase configurado en esta computadora.',fix:''});
  else if(!session)filas.push({fn:'—',ok:false,msg:'No hay sesión iniciada.',fix:'Cierra sesión y vuelve a entrar.'});
  else{
    for(const fn of [IA_FN.chat,IA_FN.extract,IA_FN.embed]){
      let r={fn,ok:false,msg:'',fix:''};
      try{
        const resp=await fetch(base+fn,{method:'POST',
          headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token},
          body:JSON.stringify({pregunta:'ping',limite:0,tipo:'generico',texto:''})});
        const txt=await resp.text();
        let j={}; try{j=JSON.parse(txt);}catch(e){}
        if(resp.status===404){r.msg='No existe (404)';r.fix=`Falta desplegarla. Debe llamarse exactamente «${fn}».`;}
        else if(resp.status===401&&!j.respuesta&&!j.error){r.msg='Rechazada antes de entrar (401)';r.fix='Apaga "Verify JWT" en los ajustes de la función: ella valida la sesión por su cuenta.';}
        else if(/GEMINI_API_KEY/i.test(txt)){r.msg='Desplegada, pero sin llave de Google';r.fix='Edge Functions → Secrets → agrega GEMINI_API_KEY.';}
        else if(/Origen no autorizado/i.test(txt)){r.msg='Bloqueada por origen';r.fix='Agrega '+location.origin+' al secret ORIGENES_PERMITIDOS.';}
        else if(resp.ok||j.ok!==undefined||j.respuesta){r.ok=true;r.msg='Responde bien ('+resp.status+')';}
        else{r.msg='Respondió '+resp.status;r.fix=txt.slice(0,120);}
      }catch(e){
        /* El navegador tira el mismo error cuando el servidor NO contestó y cuando
           contestó pero sin permiso de lectura (CORS). Se distingue con una sonda
           "no-cors": si algo respondió, la sonda pasa aunque no podamos leerla. */
        let respondio=false;
        try{ await fetch(base+fn,{method:'POST',mode:'no-cors',
              headers:{'Content-Type':'text/plain'},body:'{}'}); respondio=true; }catch(e2){}
        if(respondio){
          r.msg='El servidor SÍ contesta, pero la respuesta viene sin permiso de lectura';
          r.fix=`Casi siempre es una de dos: (a) el nombre no es exactamente «${fn}» `+
                `—revísalo en la lista de Edge Functions, sin mayúsculas ni .ts—, o `+
                `(b) la función truena al arrancar. Ábrela en Supabase → pestaña Logs: `+
                `si trae un error de arranque, ahí sale.`;
        }else{
          r.msg='No respondió nada';
          r.fix='No está desplegada, o el proyecto de Supabase no es el que tienes configurado aquí.';
        }
      }
      filas.push(r);
    }
  }
  const bien=filas.every(f=>f.ok);
  if(out)out.innerHTML=`
    <div style="background:${bien?'var(--green-bg)':'var(--red-bg)'};border-radius:9px;padding:10px 13px;margin-bottom:10px;font-size:13px">
      <b style="color:${bien?'var(--green)':'var(--red)'}">${bien?'✅ Las 3 funciones responden bien.':'⚠ Algo falta todavía.'}</b>
    </div>
    ${filas.map(f=>`<div class="kv"><b>${esc(f.fn)}</b><span>${f.ok?'✔':'✘'} ${esc(f.msg)}${f.fix?`<br><span style="color:var(--mut);font-size:11.5px">→ ${esc(f.fix)}</span>`:''}</span></div>`).join('')}
    <div class="fhint" style="margin-top:8px">Tu dirección de Supabase: <b>${esc(base||'(sin configurar)')}</b></div>`;
}

/* ---------- EXTRACTOR HÍBRIDO ----------
   Los lectores propios (regex calibrados contra los documentos reales) van
   PRIMERO. Solo si no reconocen nada entra el modelo. Nunca al revés: un regex
   probado contra el PDF real no se cambia por una respuesta generada. */
async function extraerConIA(tipo,texto,pista){
  try{
    const j=await iaLlamar(IA_FN.extract,{tipo,texto:String(texto||'').slice(0,60000),pista:pista||''});
    if(j&&j.ok&&Array.isArray(j.registros)&&j.registros.length)return j;
    return null;
  }catch(e){return null;}   // si la IA falla, la app sigue igual que antes
}
/* Aviso reutilizable: lo que salió del modelo SIEMPRE se revisa antes de guardar */
const IA_BANNER=`<div style="background:var(--amber-bg);border:1px solid var(--amber);border-radius:9px;padding:9px 12px;margin-bottom:10px;font-size:12px;line-height:1.6">
  🤖 <b>Leído con ayuda de la IA</b> porque el lector normal no reconoció el formato.
  <b>Revisa cada renglón antes de guardar</b> — sobre todo importes y fechas.</div>`;

/* ============================================================
   v37.1 · CONTEXTO CALCULADO — lo que la búsqueda por parecido NO puede dar
   Un índice vectorial encuentra TEXTOS parecidos; jamás va a saber "cuántos
   folios están salteados" ni "cuánto suma la proyección de la S20", porque eso
   no está escrito en ningún lado: SE CALCULA.
   Por eso el navegador —que ya tiene todo cargado y el motor de nómina real—
   hace las cuentas y se las entrega al asistente como dato duro. Así el
   modelo solo REDACTA; los números salen del mismo motor calibrado con NOI.
   ⚠ NO se reescribe ninguna fórmula aquí: se llaman las funciones que ya usan
   las pantallas (cfCargar, pyCandidatos, descuentosDe, retFilasDe, saldoVac...).
   ============================================================ */
const _n2=v=>Math.round((Number(v)||0)*100)/100;

/* ============================================================
   v37.3 · CÁLCULOS DE LA APP PARA EL ASISTENTE
   REPARTO DE TRABAJO:
     · Contar, sumar, agrupar y listar  → lo hace POSTGRES desde la Edge Function
       (Script 55). Ve TODAS las obras que el usuario puede ver, con COUNT(*) real
       y con el RLS aplicado. Antes esto se hacía en el navegador con lo que
       tuviera cargado de la obra abierta, y por eso contestaba de una sola obra.
     · Proyecciones, folios saltados, la nómina exacta de una persona, saldos de
       vacaciones, recibos faltantes y alertas → SOLO puede hacerlo la app, porque
       usan el motor de nómina calibrado contra NOI. Eso es lo que queda aquí.
   Aquí NO se reescribe ninguna fórmula: se llaman las funciones de la app.
   ============================================================ */


/* Cálculos con nombre: los que necesitan el MOTOR de nómina o lógica propia.
   Aquí NO se reescribe ninguna fórmula: se llaman las funciones de la app. */
const IA_CALCULOS={
  proyeccion_semana:{
    desc:'Proyección de nómina de una semana, con las mismas cifras de la pantalla Proyección de nómina: a cuántos se paga, sueldos, descuentos por tipo (INFONAVIT, FONACOT...), finiquitos y total a dispersar. Parámetros: semana (número), periodo (SEMANAL, QUINCENAL o TODOS; opcional).',
    // La misma fotografía que usan la pantalla y los cierres (vigencia proporcional, previsión, tope por persona,
    // aguinaldo, jornada extra, ISR quincenal). Una semana autorizada responde con su versión sellada.
    fn:(a)=>iaConCentroCompleto(async()=>{
      const pedido=String(a&&a.periodo||'').toUpperCase(),mezcla=proyPeriodoCentro();
      const periodo=['SEMANAL','QUINCENAL','TODOS'].includes(pedido)?pedido:mezcla==='TODOS'?'SEMANAL':mezcla;
      const quincena=periodo==='QUINCENAL'?window.PLATINUM_PERIODOS?.resolver(OBRA?.id,{fecha:today(),periodicidad:'QUINCENAL'}):null;
      const W=parseInt(a&&a.semana)||Number(quincena?.semana)||semObra(),obra=OBRA;
      const {modelo:m,snapshot}=await proyModeloVigente(W,periodo);
      const nom=m.filas.filter(f=>!f.fin),fin=m.filas.filter(f=>f.fin),suma=(xs,fn)=>_n2(xs.reduce((t,f)=>t+(Number(fn(f))||0),0));
      const porTipo={};nom.forEach(f=>(f.items||[]).forEach(x=>{const t=x.tipo||'OTRO';porTipo[t]=porTipo[t]||{cuantos:0,total:0};porTipo[t].cuantos++;porTipo[t].total=_n2(porTipo[t].total+(Number(x.monto)||0));}));
      const prevision=suma(nom,f=>f.prevision);
      return {semana:'S'+W,periodo_de_pago:periodo,del:snapshot.desde,al:snapshot.hasta,obra:obra.nombre,trabajadores_a_pagar:nom.length,
        suma_sueldos:suma(nom,f=>f.sueldo),total_descuentos:suma(nom,f=>(Number(f.incidencias)||0)+(Number(f.creditos)||0)+(Number(f.otras)||0)),descuentos_por_tipo:porTipo,
        ...(esVip()&&prevision?{prevision_social:prevision}:{}),
        finiquitos:{cuantos:fin.length,importe:suma(fin,f=>f.neto)},total_a_dispersar:_n2(m.neto),
        version:m.versiones?.length?'Semana autorizada: cifras de su versión guardada.':'Cálculo con los datos actuales; todavía puede cambiar.',...iaDatosAl()};})},
  folios_saltados:{
    desc:'Folios de cheque que se saltaron en el consecutivo del centro abierto, cuáles están justificados y cuáles no. Sin parámetros.',
    fn:async()=>{const obra=OBRA,r=await cfCargar(obra.id),lista=j=>r.rangos.filter(x=>!!x.j===j);
      return {centro:obra.nombre,del:_cfPad(r.min,r),al:_cfPad(r.max,r),folios_usados:r.total,
        total_saltados:r.sin+r.con,sin_justificar:r.sin,justificados:r.con,folios_repetidos:r.repetidos.length,
        cuales_sin_justificar:lista(false).slice(0,50).map(x=>cfRango(x,r)),
        cuales_justificados:lista(true).slice(0,50).map(x=>cfRango(x,r)),...iaDatosAl()};}},
  revision_pagos_semana:{
    desc:'Cruce de una semana: quién tiene pago, quién cheque, a quién le rebotó y a quién NO se le pagó. Parámetro: semana (número).',
    // Asegura el desglose de la fotografía de esa semana (sólo las 8 recientes se precargan con el centro).
    fn:(a)=>iaConCentroCompleto(async()=>{const S='S'+(parseInt(a&&a.semana)||semObra());
      await window.PLATINUM_CIERRES?.asegurarSemana(Number(S.slice(1)));
      const f=conciliaSemanaDatos(S);
      return {semana:S,con_pago:f.filter(x=>x.estado==='OK').length,
        cheques_expedidos:f.filter(x=>x.estado==='CHEQUE EXPEDIDO').length,
        cheques_entregados:f.filter(x=>x.estado==='CHEQUE ENTREGADO').length,
        cheques_sin_expedir:f.filter(x=>x.estado==='CHEQUE PENDIENTE').length,
        rechazados_sin_reponer:f.filter(x=>x.estado==='RECHAZADO').map(x=>fullName(x.w)),
        sin_ningun_pago:f.filter(x=>x.estado==='SIN PAGO').map(x=>fullName(x.w)),
        otros_por_revisar:f.filter(x=>!['OK','CHEQUE EXPEDIDO','CHEQUE ENTREGADO','CHEQUE PENDIENTE','RECHAZADO','SIN PAGO'].includes(x.estado)).map(x=>fullName(x.w)+' · '+x.estado),...iaDatosAl()};})},
  nomina_de_trabajador:{
    desc:'Estimación ordinaria del periodo de UN trabajador (bruto, IMSS, ISR, subsidio, neto), con su motor semanal o quincenal. No sustituye la conciliación ni el ajuste mensual. Parámetros: nombre (texto), faltas (número, opcional).',
    fn:(a)=>{const q=String(a&&a.nombre||'').toUpperCase().replace(/\s+/g,' ').trim();if(!q)return {error:'Falta el nombre del trabajador.'};
      // Con varias coincidencias no se elige una al azar: sirve el nombre exacto y, entre iguales, la ficha activa.
      const c=(WORKERS||[]).filter(x=>fullName(x).toUpperCase().includes(q)),ex=c.filter(x=>fullName(x).toUpperCase()===q),act=ex.filter(x=>x.estatus==='ACTIVO'),l=act.length===1?act:ex.length?ex:c,w=l[0];
      if(l.length>1)return {error:'Hay '+l.length+' personas que coinciden con "'+q+'": '+l.slice(0,10).map(x=>fullName(x)+' #'+(x.no_trab??'—')+(x.estatus==='ACTIVO'?'':' ('+x.estatus+')')).join('; ')+'. Pide el nombre completo.'};
      if(!w)return {error:'No encontré a "'+q+'" en la obra abierta.'};
      const n=nominaPeriodo(w,{faltas:Number(a&&a.faltas)||0});
      return {trabajador:fullName(w),no_trab:w.no_trab,puesto:w.puesto,sd:w.sd,sdi:w.sdi,periodo:n.periodo,motor:motorNominaDe(w),calculo:'ORDINARIO',
        faltas:n.faltas,bruto:_n2(n.bruto),imss_obrero:_n2(n.imssObr),isr:_n2(n.isr),
        subsidio:_n2(n.subsidio),neto:_n2(n.neto)};}},
  vacaciones_de_todos:{
    desc:'Saldo de vacaciones de los activos: derecho, gozados, saldo y vigencia. Sin parámetros.',
    fn:()=>iaConCentroCompleto(()=>{const v=(WORKERS||[]).filter(w=>w.estatus==='ACTIVO').map(w=>{
        const s=saldoVac(w);return {trabajador:fullName(w),antiguedad:s.anios,derecho:s.derecho,
          gozados:s.gozados,saldo:s.saldo,vigencia:s.vigencia};});
      return {total_activos:v.length,con_saldo:v.filter(x=>x.saldo>0).length,
        dias_pendientes_en_total:v.reduce((s,x)=>s+(x.saldo||0),0),
        detalle:v.filter(x=>x.saldo>0).sort((a,b)=>b.saldo-a.saldo).slice(0,30),...iaDatosAl()};})},
  recibos_faltantes:{
    desc:'Trabajadores a los que les falta archivar el recibo de nómina de alguna semana. Sin parámetros.',
    fn:()=>iaConCentroCompleto(()=>{const set=recSetGlobal();
      const r=[];(WORKERS||[]).forEach(w=>{const f=faltantesReciboDe(w,set);
        if(f.length)r.push({trabajador:fullName(w),faltan_semanas:f.map(x=>'S'+x)});});
      return {cuantos_con_faltantes:r.length,detalle:r.slice(0,30)};})},
  pendientes_del_sistema:{
    desc:'Todas las alertas abiertas: documentación, acuses IMSS, REPSE, contratos, tarjetas, pagos, etc. Sin parámetros.',
    fn:()=>iaConCentroCompleto(()=>computeAlertas().filter(a=>a.items.length)
      .map(a=>({tema:a.txt,cuantos:a.items.length,
        ejemplos:a.items.slice(0,8).map(x=>x.nombre||(x.primer_apellido?fullName(x):String(x)))})))},
  resumen_general:{
    desc:'Panorama rápido de la obra abierta: activos, bajas, cheques por estatus, semana actual. Sin parámetros.',
    fn:()=>iaConCentroCompleto(()=>{const act=(WORKERS||[]).filter(w=>w.estatus==='ACTIVO');
      const chq={};(CHEQUES||[]).filter(c=>!c.eliminado).forEach(c=>{const k=c.estatus||'?';
        chq[k]=chq[k]||{cuantos:0,importe:0};chq[k].cuantos++;
        chq[k].importe=_n2(chq[k].importe+(Number(c.importe)||0));});
      return {obra:OBRA?OBRA.nombre:'—',semana_actual:semObra(),hoy:today(),
        activos:act.length,bajas:(WORKERS||[]).filter(w=>w.estatus==='BAJA').length,
        pendientes:(WORKERS||[]).filter(w=>w.estatus==='PENDIENTE').length,cheques:chq,...iaDatosAl()};})}
};
/* Proyección de un periodo tal como la ven la pantalla y los cierres; una semana autorizada responde con su versión sellada. */
function proyPeriodoCentro(){const q=new Set((WORKERS||[]).filter(w=>w.estatus==='ACTIVO').map(w=>periodoPago(w)));return q.size>1?'TODOS':q.has('QUINCENAL')?'QUINCENAL':'SEMANAL';}
async function proyModeloVigente(sem,periodo=proyPeriodoCentro()){
  const obra=OBRA,{snapshot,pendientes}=await proySnapshotIntegrado(sem,periodo,{consulta:true});
  const modelo=window.PLATINUM_FLOWS?.versionarModelo?await window.PLATINUM_FLOWS.versionarModelo(snapshot.modelo,{obras:[obra.id],sem:'S'+sem,periodo,desde:snapshot.desde,hasta:snapshot.hasta}):snapshot.modelo;
  if(OBRA?.id!==obra.id)throw Error('Cambió el centro durante el cálculo.');
  // Un ISR pendiente sólo detiene la consulta si el renglón sigue abierto; el de un cierre autorizado ya es el sellado.
  const abiertos=(pendientes||[]).filter(p=>snapshot.modelo.filas.some(f=>!f.fin&&f.w.id===p.id&&modelo.filas.includes(f)));
  const anual=p=>/anual de ISR \(/.test(p.motivo),ventanas=[abiertos.some(p=>!anual(p))?'«ISR mensual quincenal»':'',abiertos.some(anual)?`«${ISRA_NOMBRE}»`:''].filter(Boolean).join(' y ');
  if(abiertos.length)throw Error(abiertos.map(p=>p.quien+': '+p.motivo).join('; ')+`. Revísalo en ${ventanas}.`);
  return {modelo,snapshot,periodo};
}
/* Momento de los datos: acompaña a cada cálculo para que la respuesta diga a qué hora corresponde. */
function iaDatosAl(){return {datos_al:new Date().toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'short',timeStyle:'short'})};}

/* El catálogo de cálculos ya no se manda: el modelo los pide por herramienta
   (calculo_del_motor) dentro de la misma llamada. Así se ahorra una petición a
   Google por pregunta, que era la mitad del gasto de cuota. */
/* Faltantes y pendientes sólo con las fuentes completas y verificadas del centro (04/12/2026): con el padrón ligero
   (sin recibos ni cierres en memoria) todo saldría «faltante». */
async function iaConCentroCompleto(calculo){
  if(typeof OBRA_CARGA_COMPLETA==='undefined'||OBRA_CARGA_COMPLETA&&OBRA_DATOS_ID===OBRA?.id)return calculo();
  const r=await conCentroCompleto(calculo);
  return r??{error:'No se pudieron verificar las fuentes completas del centro; no se calculan faltantes con datos parciales. Intenta de nuevo.'};
}
/* Ejecuta el cálculo que pidió la Edge Function */
async function iaEjecutaPlan(plan){
  const res={};
  for(const c of (plan||[]).slice(0,2)){
    if(!c||!c.calculo)continue;
    try{
      const k=IA_CALCULOS[c.calculo];
      res[c.calculo+(c.parametros&&c.parametros.semana?'_S'+c.parametros.semana:'')]=
        k?await k.fn(c.parametros||{}):{error:'No existe el cálculo "'+c.calculo+'"'};
    }catch(e){res['error_'+c.calculo]={error:String(e.message||e)};}
  }
  return res;
}

/* iaContextoLocal() se eliminó: armaba conteos de la obra abierta a partir de
   palabras clave y competía con las herramientas de la Edge Function, que
   consultan TODAS las obras contra la base. Dos fuentes para el mismo número
   es exactamente el error que hacía que contestara "solo la obra abierta". */

/* ---------- PANEL DE ADMINISTRACIÓN DE LA IA ---------- */
async function openIA(){
  modal(`
    <div class="m-head"><h2>🤖 Asistente e índice de IA</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);font-size:12.5px;margin-bottom:12px">El asistente busca en un <b>índice</b> que se arma con los trabajadores, cheques y finiquitos. Cada vez que capturas o editas algo, ese registro se vuelve a poner en cola solo. Aquí puedes ver cómo va y forzar la indexación.</p>
      <div id="ia-stats"><div class="empty">Consultando el estado del índice...</div></div>
      <div class="sect">Conexión con las funciones de IA</div>
      <div id="ia-diag"><div class="fhint">Si el asistente marca error, aquí te digo exactamente qué falta.</div></div>
      <div class="sect">Privacidad</div>
      <p style="font-size:12.5px;line-height:1.7">Al índice <b>NO</b> se mandan CURP, RFC, NSS, cuentas ni CLABE — solo nombre, puesto, contratista, estatus, fechas, sueldo y notas, que es lo que el asistente necesita para responder. Cada quien recibe únicamente información de las obras que tiene permitidas.</p>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn" onclick="iaProbarConexion()">🔌 Probar conexión</button>
      <button class="btn dark" id="ia-reindex" onclick="iaReindexar()">⚙ Indexar pendientes</button>
    </div>`,'md');
  iaEstadoIndice();
}
async function iaEstadoIndice(){
  const el=$('ia-stats'); if(!el)return;
  try{
    // Conteo del servidor: una lectura de filas se corta en 1,000 y mostraba menos pendientes de los reales.
    const contar=(t,f=q=>q)=>f(sb.from(t).select('id',{count:'exact',head:true}));
    const [emb,cola,conError]=await Promise.all([contar('ia_embeddings'),contar('ia_cola_embeddings',q=>q.is('procesado_en',null)),
      contar('ia_cola_embeddings',q=>q.is('procesado_en',null).not('error','is',null))]),e1=emb.error;
    if(e1&&/does not exist/i.test(e1.message||'')){
      el.innerHTML='<div class="empty">La búsqueda por parecido todavía no está activada en el servidor. El asistente sí responde con los datos en vivo.</div>';return;
    }
    if(e1||cola.error||conError.error)throw Error((e1||cola.error||conError.error).message);
    const por=await Promise.all(['trabajadores','cheques'].map(async t=>[t,await contar('ia_embeddings',q=>q.eq('tabla',t))]));
    let motivo='';
    if(conError.count){const u=await sb.from('ia_cola_embeddings').select('error').is('procesado_en',null).not('error','is',null).order('id',{ascending:false}).limit(1);motivo=iaMotivoIndice(u.data?.[0]?.error);}
    el.innerHTML=`<div class="stats">
      <div class="stat g"><div class="n">${(emb.count||0).toLocaleString('es-MX')}</div><div class="l">Registros indexados</div></div>
      ${esVip()?`<div class="stat ${cola.count?'a':''}"><div class="n">${(cola.count||0).toLocaleString('es-MX')}</div><div class="l">Pendientes de indexar</div></div>`:''}
      ${conError.count?`<div class="stat r"><div class="n">${conError.count.toLocaleString('es-MX')}</div><div class="l">Con error al indexar</div></div>`:''}
    </div>
    ${motivo?`<p class="fhint" style="color:var(--red)">Último rechazo: ${esc(motivo)}</p>`:''}
    ${por.filter(([,c])=>c.count).map(([k,c])=>`<div class="kv"><b>${esc(k)}</b><span>${c.count.toLocaleString('es-MX')}</span></div>`).join('')||'<div class="kv"><b>—</b><span>Aún no hay nada indexado.</span></div>'}`;
  }catch(e){el.innerHTML='<div class="empty">No pude leer el estado: '+esc(typeof textoError==='function'?textoError(e):e.message)+'</div>';}
}
function iaMotivoIndice(e){const t=String(e||'').trim();
  return !t?'':/429|quota|exceeded/i.test(t)?'el servicio de Google rechazó los registros porque se agotó la cuota contratada. Repetir ahora no avanza: hay que esperar a que se renueve o ampliarla.':t.slice(0,240);}
async function iaReindexar(){
  const b=$('ia-reindex'); if(b){b.disabled=true;b.innerHTML='<span class="spin"></span> Indexando...';}
  let total=0,errores=0,aviso='';
  try{
    // Avanza mientras el servicio procese. Una tanda con rechazos detiene el recorrido: repetir chocaría con lo mismo.
    for(let v=0;v<60;v++){
      const j=await iaLlamar(IA_FN.embed,{limite:50},60000);
      if(!j||!j.ok)throw new Error(j&&j.error?j.error:'El servicio no respondió bien');
      total+=j.procesados||0;errores=Number(j.con_error)||0;
      if(b&&$('ia-reindex')===b)b.innerHTML=`<span class="spin"></span> ${total} indexados...`;
      if(errores){aviso=iaMotivoIndice(j.motivo||j.ultimo_error||(Array.isArray(j.errores)?j.errores[0]?.error||j.errores[0]:''));break;}
      if(!j.procesados)break;
    }
    if(errores)toast(`${total?`Se indexaron ${total}, pero ${errores}`:errores} registro(s) no se pudieron indexar y siguen pendientes.${aviso?' Motivo: '+aviso:' El motivo aparece en esta ventana.'}`,'err');
    else toast(total?`Indexados ${total} registro(s).`:'No había nada pendiente.','ok');
  }catch(e){toast((total?`Se indexaron ${total} y luego se detuvo: `:'No se pudo indexar: ')+(iaMotivoIndice(e.message)||e.message),'err');}
  if(b){b.disabled=false;b.textContent='⚙ Indexar pendientes';}
  iaEstadoIndice();
}

/* ---------- WIDGET DEL ASISTENTE ---------- */
let IA_HIST=[], IA_OCUPADO=false;
function iaDisponible(){return !!(sb&&USER&&iaBaseUrl());}
function iaMostrarFab(){const f=$('ia-fab');if(f)f.classList.toggle('hide',!iaDisponible());}
function iaAbrir(){
  const p=$('ia-panel'),f=$('ia-fab');
  if(!p)return;
  p.classList.add('abierto');
  if(f)f.classList.add('oculto');
  if(!IA_HIST.length)iaBienvenida();
  setTimeout(()=>{const i=$('ia-input');if(i)i.focus();},180);
}
function iaCerrar(){
  const p=$('ia-panel'),f=$('ia-fab');
  if(p)p.classList.remove('abierto');
  if(f)f.classList.remove('oculto');
}
function iaBienvenida(){
  iaPinta('bot',`Hola ${esc(String(USER&&USER.email||'').split('@')[0])} 👋 Soy el asistente de PLATINUM.
Pregúntame de <b>trabajadores, cheques, pagos, IMSS, vacaciones</b> o de cómo usar el sistema.`);
  iaSugerencias(['¿Cuántos cheques tenemos pendientes por expedir?',
                 '¿Quién no tiene acuse del IMSS?',
                 '¿Cómo registro un pago en otro banco?']);
}
function iaAutoAlto(el){el.style.height='auto';el.style.height=Math.min(96,el.scrollHeight)+'px';}
function iaTecla(e){
  if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();iaEnviar();}
  if(e.key==='Escape')iaCerrar();
}
/* Texto plano → HTML seguro. Solo se permiten **negritas** y saltos de línea:
   nada de inyectar marcado desde la respuesta del modelo. */
function iaFormato(t){
  return esc(String(t||''))
    .replace(/\*\*(.+?)\*\*/g,'<b>$1</b>')
    .replace(/^[-•]\s+/gm,'• ')
    .replace(/\n/g,'<br>');
}
function iaPinta(quien,html,fuentes){
  const c=$('ia-msgs'); if(!c)return null;
  const d=document.createElement('div');
  d.className='ia-msg '+(quien==='yo'?'yo':quien==='err'?'err':'bot');
  d.innerHTML=html+(fuentes&&fuentes.length
    ?`<div class="fuentes">📎 ${fuentes.length} registro(s) consultado(s) de tu base</div>`:'');
  c.appendChild(d); iaAbajo(); return d;
}
function iaSugerencias(lista){
  const c=$('ia-msgs'); if(!c||!lista||!lista.length)return;
  const d=document.createElement('div');
  d.className='ia-sug';
  d.innerHTML=lista.slice(0,3).map(s=>`<button onclick="iaPreguntar(this.textContent)">${esc(s)}</button>`).join('');
  c.appendChild(d); iaAbajo();
}
function iaAbajo(){const c=$('ia-msgs');if(c)c.scrollTop=c.scrollHeight;}
function iaEscribiendo(on){
  const c=$('ia-msgs'); if(!c)return;
  const v=c.querySelector('.ia-typing'); if(v)v.remove();
  if(on){
    const d=document.createElement('div');
    d.className='ia-typing'; d.innerHTML='<i></i><i></i><i></i>';
    c.appendChild(d); iaAbajo();
  }
}
function iaPreguntar(txt){const i=$('ia-input');if(i){i.value=txt;iaEnviar();}}
/* Motivo técnico en corto: sin direcciones web ni identificadores largos, que no le dicen nada al usuario. */
function iaDetalleCorto(t){
  return String(t??'').replace(/https?:\/\/[^\s)"']+/gi,'(servicio)').replace(/[\w-]{30,}/g,'…').slice(0,300);
}
async function iaEnviar(){
  const i=$('ia-input'); if(!i||IA_OCUPADO)return;
  const q=i.value.trim(); if(!q)return;
  i.value=''; iaAutoAlto(i);
  const sug=$('ia-msgs').querySelectorAll('.ia-sug'); sug.forEach(s=>s.remove());
  iaPinta('yo',iaFormato(q));
  IA_HIST.push({rol:'user',texto:q});
  IA_OCUPADO=true;
  const btn=$('ia-enviar'); if(btn)btn.disabled=true;
  const est=$('ia-estado'); if(est)est.textContent='Consultando tu base...';
  iaEscribiendo(true);
  try{
    /* UNA sola llamada. Antes eran dos (una para planear y otra para responder) y
       cada una gastaba cuota de Google; el 429 salía por eso. Ahora la función
       consulta la base con sus herramientas y solo vuelve a pedir algo si de
       verdad necesita el MOTOR de nómina, que únicamente puede correr aquí. */
    const est=$('ia-estado');
    let datos={}, j=null;
    for(let ronda=0;ronda<2;ronda++){
      if(est)est.textContent=ronda?'Sacando los números...':'Consultando tu base...';
      j=await iaLlamar(IA_FN.chat,{pregunta:q,obra_id:(OBRA&&OBRA.id)||null,
        obra_nombre:(OBRA&&OBRA.nombre)||null,
        historial:IA_HIST.slice(-6),contexto_calculado:datos},60000);
      if(!(j&&j.necesita_calculo))break;
      /* La función pidió un cálculo del motor: se corre aquí y se vuelve a preguntar
         UNA vez. Nunca más: si insistiera, se rompería el ciclo con lo que haya. */
      const nc=j.necesita_calculo;
      const res=await iaEjecutaPlan([{calculo:nc.calculo,parametros:nc.parametros||{}}]);
      /* La clave tiene que ser EXACTAMENTE el nombre que pidió la función: si no
         coincide, creería que sigue faltando y volvería a pedirlo. */
      const valor=Object.values(res)[0];
      datos[nc.calculo]=(valor===undefined)?{error:'La aplicación no pudo hacer ese cálculo.'}:valor;
    }
    iaEscribiendo(false);
    let txt=j&&j.respuesta?j.respuesta:'No pude responder en este momento.';
    /* Nunca se le enseña al usuario el JSON de una consulta: la función siempre
       manda texto ya redactado. Aquí solo se agrega el motivo técnico si falló. */
    if(j&&j.ok===false&&j.detalle)txt+='\n\n**Motivo técnico:** '+iaDetalleCorto(j.detalle);
    iaPinta(j&&j.ok===false?'err':'bot',iaFormato(txt),j&&j.fuentes);
    IA_HIST.push({rol:'bot',texto:txt});
    if(j&&j.sugerencias&&j.sugerencias.length)iaSugerencias(j.sugerencias);
  }catch(e){
    iaEscribiendo(false);
    iaPinta('err',iaFormato(e.message||'No pude consultar.'));
  }finally{
    IA_OCUPADO=false;
    if(btn)btn.disabled=false;
    if(est)est.textContent='Solo temas de la empresa';
    const inp=$('ia-input'); if(inp)inp.focus();
  }
}

