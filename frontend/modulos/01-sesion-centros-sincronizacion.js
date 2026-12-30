/* ---------- arranque ---------- */
function getCfg(){
  if(CONFIG_URL&&CONFIG_KEY)return{url:CONFIG_URL,key:CONFIG_KEY};
  try{const c=JSON.parse(localStorage.getItem('platinum_cfg')||'null');if(c&&c.url&&c.key)return c;}catch(e){}
  return null;
}
function saveConfig(){
  const url=$('cfg-url').value.trim().replace(/\/$/,''), key=$('cfg-key').value.trim();
  if(!/^https:\/\/.+\.supabase\.co$/.test(url)){$('setup-err').textContent='La URL debe verse como https://xxxxx.supabase.co';$('setup-err').classList.remove('hide');return;}
  if(key.length<40){$('setup-err').textContent='La clave parece incompleta. Cópiala completa desde Supabase.';$('setup-err').classList.remove('hide');return;}
  localStorage.setItem('platinum_cfg',JSON.stringify({url,key}));
  location.reload();
}
async function init(){
  aplicarTema(temaGuardado());   // v36: tema antes de pintar nada
  pintarLogo();
  const cfg=getCfg();
  if(!cfg){$('scr-setup').classList.remove('hide');return;}
  try{
    if(!window.supabase)throw Error('No se descargó una parte del programa.');
    sb=window.supabase.createClient(cfg.url,cfg.key);
    const {data,error}=await sb.auth.getSession();
    if(error&&!data)throw error;
    vigilarSesion();
    if(data?.session){USER=data.session.user;await enterApp();}else{$('scr-login').classList.remove('hide');$('lg-email')?.focus();}
  }catch(e){entradaFallo('No se pudo abrir el sistema. '+(sinConexion(e)?'Revisa tu conexión a internet.':String(e?.message||e)));}
}
/* La entrada se detiene aquí si falta algo indispensable: nunca se abre con permisos o valores a medias. */
function entradaFallo(texto){
  $('scr-app')?.classList.add('hide');$('scr-login')?.classList.add('hide');
  const f=$('scr-fallo');if(!f){toast(texto,'err');return;}
  $('fallo-texto').textContent=typeof textoError==='function'?textoError(texto):texto;f.classList.remove('hide');$('fallo-reintentar')?.focus();
}
async function reintentarEntrada(){
  if(!sb||!USER||PERMISOS_RECHAZADOS){location.reload();return;} // rechazo del servidor: puede ser una versión anterior de la página
  const b=$('fallo-reintentar');if(b){b.disabled=true;b.textContent='Reintentando…';}
  $('scr-fallo').classList.add('hide');
  try{await enterApp();}catch(e){entradaFallo('No se pudo abrir el sistema. '+String(e?.message||e));}
  finally{if(b){b.disabled=false;b.textContent='Reintentar';}}
}
const sinConexion=e=>typeof navigator!=='undefined'&&navigator.onLine===false||/fetch|network|conexi|timeout|load failed/i.test(String(e?.message||e))||e?.name==='AuthRetryableFetchError'||e?.status===0;
async function doLogin(){
  const email=$('lg-email').value.trim(), pass=$('lg-pass').value,btn=$('lg-btn');
  if(btn.disabled)return;
  const aviso=(texto,campo)=>{$('login-err').textContent=texto;$('login-err').classList.remove('hide');campo?.focus();};
  if(!email)return aviso('Escribe tu correo electrónico.',$('lg-email'));
  if(!pass)return aviso('Escribe tu contraseña.',$('lg-pass'));
  btn.disabled=true;btn.innerHTML='<span class="spin"></span> Entrando...';$('login-err').classList.add('hide');
  let data,error;
  try{({data,error}=await sb.auth.signInWithPassword({email,password:pass}));}catch(e){error=e;}
  btn.disabled=false;btn.textContent='Iniciar sesión';
  if(error||!data?.user)return aviso(textoErrorAcceso(error),error&&sinConexion(error)?btn:$('lg-pass'));
  USER=data.user;$('lg-pass').value='';$('scr-login').classList.add('hide');
  try{await enterApp();}catch(e){entradaFallo('No se pudo abrir el sistema. '+String(e?.message||e));}
}
/* Por qué no se pudo entrar: la contraseña sólo se menciona cuando de verdad es la causa. */
function textoErrorAcceso(e){
  const c=String(e?.code||''),m=String(e?.message||'');
  if(e&&sinConexion(e)||e?.status>=500)return 'No hay conexión con el servidor. Tu contraseña puede estar bien: revisa el internet y vuelve a intentar.';
  if(e?.status===429||/rate_limit|too many/i.test(c+' '+m))return 'Demasiados intentos seguidos. Espera unos minutos antes de volver a intentar.';
  if(/banned/i.test(c+' '+m))return 'Tu cuenta está suspendida. Habla con el administrador.';
  if(/not_confirmed|not confirmed/i.test(c+' '+m))return 'Tu cuenta todavía no está confirmada. Habla con el administrador.';
  if(!e||c==='invalid_credentials'||/invalid login/i.test(m))return 'Correo o contraseña incorrectos. Revisa mayúsculas y vuelve a intentar.';
  return 'No se pudo iniciar sesión: '+m;
}
/* Salir cierra sólo este equipo. «Todos mis equipos» es otra opción, a propósito. */
let SESION_SALIENDO=false;
async function doLogout(todos=false){
  if(todos&&!confirm('Se cerrará tu sesión en este equipo y en todos los demás donde la tengas abierta. ¿Continuar?'))return;
  SESION_SALIENDO=true;
  try{sessionStorage.removeItem('platinum_lugar');}catch(e){}
  try{await sb.auth.signOut({scope:todos?'global':'local'});}catch(e){}
  window._PLATINUM_RT?.stop();window.PLATINUM_DATOS?.reiniciar();location.reload();
}
/* Si la sesión se cierra mientras se trabaja (venció o se cerró desde otro equipo), se pide la contraseña encima de lo
   que esté abierto: nada de lo capturado se pierde. */
function vigilarSesion(){
  if(vigilarSesion.activo||!sb.auth.onAuthStateChange)return;vigilarSesion.activo=true;
  sb.auth.onAuthStateChange(evento=>{
    if(evento!=='SIGNED_OUT'||SESION_SALIENDO||!USER)return;
    setTimeout(()=>{if(!SESION_SALIENDO&&!$('wf-sesion-pass')&&typeof formPedirSesion==='function')formPedirSesion();},0);
  });
}

async function enterApp(){
  $('scr-app').classList.remove('hide');
  $('user-chip').innerHTML=`<b>${esc(String(USER.email||'').split('@')[0])}</b>${esc(USER.email)}`;
  // Los permisos se vuelven a pedir si no hubo respuesta: sin ellos no se abre (parecería que la cuenta no puede editar).
  let permisos=await cargaPermisos(); // define si es VIP (control interno salarial)
  if(permisos===false){await new Promise(r=>setTimeout(r,800));permisos=await cargaPermisos();}
  if(permisos===false)return entradaFallo('No se pudieron leer los permisos de tu cuenta. '+(PERMISOS_RECHAZADOS?'Tu conexión está bien: avisa a quien administra el sistema.':'Revisa tu conexión y vuelve a intentar.'));
  if(SOLO_CONTRATOS){await window.PLATINUM_CONTRATOS_CONSULTA.abrir();if(typeof navHistorialListo==='function')navHistorialListo();return;}
  pintarLogo();renderCrumbs();initSidebar();iaMostrarFab();
  /* 2026-12-05: centros, configuración y contratistas son lecturas independientes; se piden juntas (antes, en cascada).
     El perfil de sólo contratos no las hace: se decide con los permisos, que van primero. */
  const [obras,configuracion]=await Promise.all([(async()=>sb.from('obras').select('*').order('orden'))(),loadConfig(),cargarContratistas()]);
  const {data,error}=obras||{};
  if(error||!Array.isArray(data))return entradaFallo('No se pudieron leer los centros de trabajo. Revisa tu conexión y vuelve a intentar.');
  // Sin la configuración los cálculos y documentos saldrían con datos de respaldo (año, razón social): no se abre a medias.
  if(configuracion===false)return entradaFallo('No se pudo leer la configuración general (empresas, valores del año y periodos). Revisa tu conexión y vuelve a intentar.');
  OBRAS=data;
  try{const guardada=localStorage.getItem('platinum_empresa_activa');if(EMPRESAS[guardada])EMPRESA_ACTIVA=guardada;}catch(e){}
  if(!obrasEmpresa().length&&OBRAS.length)EMPRESA_ACTIVA=empresaDeObra(OBRAS[0]);
  renderObraBar();
  chequearVersion();
  if($('btn-papelera'))$('btn-papelera').classList.toggle('hide',!esAdmin());
  if($('btn-edit-centro'))$('btn-edit-centro').classList.toggle('hide',!esAdmin());
  let lugar=null;try{lugar=JSON.parse(sessionStorage.getItem('platinum_lugar')||'null');}catch(e){}
  showNavStep('empresa');NAV_DESTINO='';
  startRealtime();
  if(lugar&&typeof volverAlLugar==='function')await volverAlLugar(lugar);
  if(typeof navHistorialListo==='function')navHistorialListo();
}
/* Al recargar esta misma pestaña (F5 o versión nueva) se vuelve al centro y a la vista donde se estaba. En una entrada
   nueva se elige: «Continuar en…» queda a un clic, para no capturar por rutina en el centro equivocado. */
async function volverAlLugar(l){
  const o=l.u===USER?.id&&OBRAS.find(x=>x.id===l.o&&x.activa!==false);
  if(!o)return;
  await selectObra(o.id);
  if(OBRA?.id!==o.id||NAV_STEP!=='trabajadores')return;
  toast(`Sigues en ${o.nombre}. Para cambiar de empresa o de centro ${window.matchMedia?.('(max-width:760px)').matches?'toca la lupa y escribe «centro»':'usa la ruta de arriba'}.`);
  if(l.v==='conciliador'&&l.p==='cheques'&&VIEW==='trab'&&window.PLATINUM_CONCILIADOR_SEMANAL?.cheques)await window.PLATINUM_CONCILIADOR_SEMANAL.cheques();
  else if(l.v&&l.v!=='trab'&&VISTAS[l.v]&&VIEW==='trab')await setView(l.v);
  if(typeof navModuloDeVista==='function')navModuloDeVista();
}
function guardarLugar(){try{sessionStorage.setItem('platinum_lugar',JSON.stringify({u:USER?.id,o:OBRA?.id,v:VIEW,p:window.PLATINUM_CONCILIADOR_SEMANAL?.pestana?.()||''}));}catch(e){}}
/* Últimos centros usados en este equipo por esta cuenta (sólo sus claves). */
function centrosRecientes(){
  let ids=[];
  try{ids=JSON.parse(localStorage.getItem('platinum_recientes_'+USER?.id)||'[]');}catch(e){}
  if(!Array.isArray(ids)||!ids.length){ids=[];for(const c of [EMPRESA_ACTIVA,...Object.keys(EMPRESAS)])try{const id=localStorage.getItem('platinum_obra_'+c);if(id&&!ids.includes(id))ids.push(id);}catch(e){}}
  return ids.map(id=>OBRAS.find(o=>o.id===id&&o.activa!==false)).filter(Boolean).slice(0,4);
}
function recordarCentro(id){
  try{localStorage.setItem('platinum_recientes_'+USER?.id,JSON.stringify([id,...centrosRecientes().map(o=>o.id).filter(x=>x!==id)].slice(0,4)));}catch(e){}
}
function renderContinuar(){
  const caja=$('continuar-centro');if(!caja)return;
  const [ultimo,...otros]=centrosRecientes();
  if(!OBRAS.length){caja.innerHTML=`<div class="aviso-cuenta" role="status">Tu cuenta no tiene centros de trabajo asignados o está desactivada. Pide al administrador que revise tus permisos.</div>`;return;}
  const boton=(o,clase)=>`<button type="button" class="${clase}" ${NAV_BUSY?'disabled':''} onclick="selectObra('${o.id}',NAV_DESTINO)">${NAV_BUSY&&OBRA?.id===o.id?'Abriendo '+esc(o.nombre)+'…':(clase==='continuar-btn'?'<small>Continuar en</small><b>'+esc(o.nombre)+'</b><small>'+esc(EMPRESAS[empresaDeObra(o)]?.corto||'')+'</small>':esc(o.nombre))}</button>`;
  caja.innerHTML=ultimo?`${boton(ultimo,'continuar-btn')}${otros.length?`<div class="continuar-otros"><span>Otros centros recientes:</span>${otros.map(o=>boton(o,'btn')).join('')}</div>`:''}`:'';
}

/* ---------- tiempo real ---------- */
/* Filtros Realtime por centro (2026-12-05). Las tablas con obra_id sólo entregan cambios del centro abierto; los
   DELETE (sólo traen la llave) se reciben sin filtro. Excepciones documentadas:
   - documentos: además, todos los ACUSE_IMSS (un acuse de una persona del centro puede archivarse en otro centro);
   - los traslados de trabajadores llegan al centro anterior por control_eventos_integracion (SALIDA_CENTRO);
   - una fila de otra tabla que cambie de centro sin SALIDA_CENTRO se corrige en la siguiente relectura
     (reconexión, ↻ o cambio de centro): el centro anterior ya no recibe su UPDATE;
   - pagos históricos de una persona del centro registrados en otro centro (sólo los ve la ficha) no se actualizan
     en vivo; la ficha los vuelve a consultar al abrir su sección. */
const RT_TABLAS_POR_OBRA=new Set(['trabajadores','cheques','descuentos','documentos','vacaciones','actas','nom035','pagos','prima_pagos','cuadrillas','diferenciales','bloques_cheques','control_cierres_nomina','control_conciliacion_noi','control_altas_bajas_cortas','control_finiquitos_transferencia','control_eventos_integracion','incidencias_empleados']);
function rtFiltrosObra(tabla,obra){
  if(!obra||!RT_TABLAS_POR_OBRA.has(tabla))return null;
  return tabla==='documentos'?['obra_id=eq.'+obra,'categoria=eq.ACUSE_IMSS']:['obra_id=eq.'+obra];
}
function startRealtime(){
  window.PLATINUM_ACTIVIDAD?.start();
  if(window._PLATINUM_RT)window._PLATINUM_RT.stop();
  if(!window.PLATINUM_SYNC){$('rt-status').textContent='Actualización manual';return;}
  window._PLATINUM_RT=window.PLATINUM_SYNC.connect({client:sb,userId:USER.id,window,document,
    getObraId:()=>OBRA?.id,
    filtros:rtFiltrosObra,
    apply:e=>{window.PLATINUM_RECORRIDO?.avisarCambio(e);return window.PLATINUM_DATOS?.aplicar(e);},
    onReconnect:()=>chequearVersionEnVivo(),
    canRefresh:()=>!NAV_BUSY&&!OBRA_APERTURA_HERRAMIENTAS&&!$('modals').innerHTML,
    refresh:cambio=>softRefresh(false,cambio),
    onDeferred:()=>{window._pendingRT=true;window.PLATINUM_FLOWS?.avisarCambio();window.PLATINUM_RRHH?.avisarCambio();window.PLATINUM_PAGOS_SABADO?.avisarCambio();window.PLATINUM_TABLERO?.avisarCambio();},
    onStatus:({transport,dataState,online})=>{
      const el=$('rt-status');if(!el)return;
      el.textContent=dataState==='pending'?'Cambios pendientes':dataState==='error'?'Sin actualizar':dataState==='loading'?'Actualizando…':transport==='connected'?`${online||1} en línea`:transport==='offline'?'Sin conexión en vivo':'Conectando…';
      el.title=dataState==='pending'?'Hay cambios compartidos. Se actualizarán al cerrar la ventana; tu captura se conserva.':dataState==='error'?'No se pudo verificar la actualización. Se conserva la última lectura completa. Usa ↻ para reintentar.':'Los avisos en vivo no sustituyen la conciliación ni autorizan pagos.';
    }
  });
  window._RTCH=window._PLATINUM_RT.channel;
}
function rtQueue(){
  if(window._PLATINUM_RT){window._PLATINUM_RT.request();return;}
  clearTimeout(rtTimer);
  rtTimer=setTimeout(()=>{
    const own=Date.now()-lastLocalWrite<3000;
    if($('modals').innerHTML){window._pendingRT=true;return;}
    softRefresh(!own);
  },600);
}
async function softRefresh(notify=true,cambio=null){
  const actualId=OBRA?.id,step=NAV_STEP;
  try{
    const fuentes=cambio?.sources;
    const lista=!Array.isArray(fuentes)||fuentes.includes('obras')||typeof loadPadronRapido!=='function';
    const {data:ob,error}=lista?await sb.from('obras').select('*').order('orden'):{data:OBRAS,error:null};
    if(error||!Array.isArray(ob))throw error||Error('Respuesta incompleta de centros');
    if(NAV_BUSY||OBRA?.id!==actualId||NAV_STEP!==step)return false;
    // Una herramienta empezó a leer el centro mientras llegaba esta lista: releer ahora anularía su lectura y el clic se perdería.
    if(typeof OBRA_APERTURA_HERRAMIENTAS!=='undefined'&&OBRA_APERTURA_HERRAMIENTAS)return 'pending';
    if(actualId&&!ob.some(o=>o.id===actualId))throw Error('El centro seleccionado ya no está disponible para esta sesión');
    OBRAS=ob;
    if(actualId)OBRA=OBRAS.find(o=>o.id===actualId);
    if(OBRA&&NAV_STEP==='trabajadores'&&(!fuentes||fuentes.some(x=>x!=='obras'))){
      EMPRESA_ACTIVA=empresaDeObra(OBRA);
      const lectura={segundoPlano:true,fuentes:fuentes?.filter(x=>x!=='obras')};
      const carga=typeof OBRA_CARGA_COMPLETA!=='undefined'&&!OBRA_CARGA_COMPLETA?loadPadronRapido:loadObraData;
      // Reconexión o ↻ con el centro completo: sólo las fuentes con desfase (conteo y última modificación), no todo.
      if(!fuentes&&carga===loadObraData&&typeof fuentesConDesfase==='function'&&OBRA_DATOS_ID===actualId){
        const desfase=await fuentesConDesfase(actualId);
        if(NAV_BUSY||OBRA?.id!==actualId||NAV_STEP!==step)return false;
        if(desfase)lectura.fuentes=desfase;
      }
      if(Array.isArray(lectura.fuentes)&&!lectura.fuentes.length){renderObraBar();if(notify)toast('🔄 Información compartida actualizada.');return true;}
      if(!await carga(actualId,lectura))return lectura.diferida?'pending':false;
      if(typeof OBRA_CARGA_COMPLETA!=='undefined'&&!OBRA_CARGA_COMPLETA&&VIEW==='conciliador'&&window.PLATINUM_CONCILIADOR_SEMANAL?.pestana()==='cheques'){
        if(!await loadChequesRapido(actualId,true))return false;
        window.PLATINUM_CONCILIADOR_SEMANAL.montar();
      }
    }
    renderObraBar();
    if(notify)toast('🔄 Información compartida actualizada.');
    return true;
  }catch(e){
    toast('No se pudo actualizar. Se conserva la última lectura completa: '+e.message,'err');
    return false;
  }
}
function actualizarDatosCompartidos(){
  if(NAV_BUSY){toast('Espera a que termine de abrir el centro.');return;}
  if($('modals').innerHTML){window._pendingRT=true;window._pendingRTManual=true;toast('Cierra la ventana actual para actualizar sin perder tu captura.');return;}
  chequearVersionEnVivo();
  if(window._PLATINUM_RT)window._PLATINUM_RT.request(true);
  else softRefresh(true);
}

/* ---------- obras ---------- */
let NAV_STEP='empresa',NAV_BUSY=false;
/* Quien cambia de centro desde el Conciliador o desde Gestión de Cheques sigue ahí en el centro nuevo; desde cualquier otra
   pantalla se abre el padrón. Se anota antes de salir, porque al salir el Conciliador olvida su pestaña. */
let NAV_DESTINO='';
function navPestanaAbierta(){return VIEW==='conciliador'&&window.PLATINUM_CONCILIADOR_SEMANAL?.pestana?.()||'';}
function showNavStep(step){
  if(NAV_BUSY)return;
  if(!['empresa','obra','trabajadores'].includes(step))return;
  if(step==='trabajadores'&&!OBRA)return;
  if(step!=='trabajadores'){if(NAV_STEP==='trabajadores')NAV_DESTINO=navPestanaAbierta();window.PLATINUM_CONCILIADOR_SEMANAL?.salir();try{sessionStorage.removeItem('platinum_lugar');}catch(e){}}
  NAV_STEP=step;
  $('scr-app').setAttribute('data-nav',step);
  const fab=$('ia-fab');if(fab)fab.classList.toggle('nav-hidden',step!=='trabajadores');
  renderObraBar();
  const heading=document.querySelector(step==='empresa'?'#empresa-step h1':step==='obra'?'#obra-step h1':'#q');
  if(heading)heading.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
}
function resetWorkerFilters(){
  window.PLATINUM_PADRON?.reset();
  ['q','f-estatus','flt-contratista','flt-siroc','flt-puesto','f-periodo','f-semana','flt-cuadrilla'].forEach(id=>{if($(id))$(id).value='';});
  renderTable();
}
function renderEmpresaSelector(){
  const box=$('empresa-selector'),titulo=$('empresa-nombre');if(!box)return;
  const actual=EMPRESAS[EMPRESA_ACTIVA]||EMPRESAS.PLATINUM;
  if(titulo)titulo.textContent=actual.nombre;
  box.innerHTML=Object.values(EMPRESAS).filter(e=>obrasEmpresa(e.codigo).length||esVip()).map(e=>{
    const centros=obrasEmpresa(e.codigo).length;
    return `<button class="empresa-btn" onclick="selectEmpresa('${e.codigo}')">
      <span class="empresa-mark"><img src="${logoEmpresa(e.codigo)}" alt="Logo ${esc(e.corto)}"></span><span class="empresa-copy"><b>${esc(e.corto)}</b><small>${esc(e.nombre)}</small></span><span class="empresa-count">${centros} centro${centros===1?'':'s'}</span>
    </button>`;
  }).join('');
  if(typeof renderContinuar==='function')renderContinuar();
  pintarLogo(EMPRESA_ACTIVA);
}
function renderCentroMeta(){
  const el=$('centro-meta');if(!el)return;
  if(!OBRA||empresaDeObra(OBRA)!==EMPRESA_ACTIVA){el.innerHTML='';return;}
  const siroc=OBRA.tipo==='OFICINA'?'No aplica':(OBRA.registro_siroc||'Sin capturar');
  el.innerHTML=`<span class="centro-tipo">${esc(OBRA.tipo||'OBRA')}</span><span><b>${esc(OBRA.nombre)}</b></span>${avisoCalendarioCentro()}
    <span>Registro patronal: <b>${esc(OBRA.registro_patronal||'Sin capturar')}</b></span>
    <span>SIROC: <b>${esc(siroc)}</b></span>${OBRA.ubicacion?`<span class="meta-ubic">Ubicación: <b>${esc(OBRA.ubicacion)}</b></span>`:''}`;
}
/* Calendario por terminarse (menos de 8 periodos por delante): se avisa en el encabezado del centro, sin bloquear. */
function avisoCalendarioCentro(){
  const a=typeof window!=='undefined'?window.PLATINUM_PERIODOS?.avisoVigencia?.(OBRA):null;
  return a?`<span role="status" data-aviso-calendario title="${esc(a.texto)}" aria-label="${esc(a.texto)}" style="background:var(--amber-bg);color:var(--amber);border-radius:8px;padding:2px 8px;white-space:nowrap">⚠ ${esc(a.corto)}${puedeEditarTrabajador()?` <button class="btn" style="padding:2px 8px" onclick="PLATINUM_PERIODOS.abrirCalendario('${a.periodicidad}')">Agregar</button>`:''}</span>`:'';
}
function renderObraBar(){
  renderEmpresaSelector();
  const obras=obrasEmpresa();
  $('obra-bar').innerHTML=(esAdmin()?`<button class="obra-tab" style="color:var(--gold)" onclick="openNuevaObra()" title="Agregar centro a ${esc(EMPRESAS[EMPRESA_ACTIVA].corto)}">➕ Centro</button>`:'')+obras.map(o=>`
    <button class="obra-tab ${OBRA&&o.id===OBRA.id?'on':''}" ${NAV_BUSY?'disabled':''} onclick="selectObra('${o.id}',NAV_DESTINO)">
      ${o.tipo==='OFICINA'?'🏢':'🏗'} ${esc(o.nombre)} <span class="cnt" id="cnt-${o.id}"></span>
      <small>Registro patronal: ${esc(o.registro_patronal||'Sin capturar')}${o.tipo!=='OFICINA'?' · SIROC: '+esc(o.registro_siroc||'Sin capturar'):''}</small>
    </button>`).join('');
  renderCentroMeta();
  if(NAV_STEP==='obra'&&!NAV_BUSY)refreshCounts();
  renderCrumbs();
}
async function refreshCounts(){
  if(NAV_STEP!=='obra'||NAV_BUSY)return;
  const obras=obrasEmpresa(),ids=obras.map(o=>o.id);if(!ids.length)return;
  const empresa=EMPRESA_ACTIVA,uid=USER?.id,{data,error}=await sb.rpc('control_conteo_centros_rapido',{p_obras:ids});
  if(error||!data||USER?.id!==uid||NAV_STEP!=='obra'||EMPRESA_ACTIVA!==empresa)return;
  obras.forEach(o=>{const el=$('cnt-'+o.id);if(el)el.textContent=data[o.id]??0;});
}
/* v.3: editar / eliminar obra — SOLO administrador. Editar incluye el TIPO de
   centro de trabajo (OBRA u OFICINA); las OFICINAS no usan SIROC. Eliminar pasa
   por doble filtro: (1) solo admin, (2) confirma su CONTRASEÑA real, y solo si
   la obra está VACÍA (sin trabajadores ni cheques). En la base, además, sólo el
   administrador puede crear, editar o borrar centros (políticas de obras). */
function openEditObra(id){
  if(!esAdmin()){toast('Solo el administrador puede editar obras.','err');return;}
  const o=OBRAS.find(x=>x.id===id); if(!o)return;
  modal(`
    <div class="m-head"><h2>✎ Editar centro de trabajo</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="c2" style="grid-column:span 2"><label>Nombre *</label><input id="eo-nombre" value="${esc(o.nombre||'')}"></div>
        <div class="c2" style="grid-column:span 2"><label>Ubicación (aparece en la requisición)</label><input id="eo-ubic" value="${esc(o.ubicacion||'')}"></div>
        <div><label>Empresa propietaria</label><select id="eo-empresa">${Object.values(EMPRESAS).map(e=>`<option value="${e.codigo}" ${empresaDeObra(o)===e.codigo?'selected':''}>${esc(e.nombre)}</option>`).join('')}</select></div>
        <div><label>Tipo de centro de trabajo</label><select id="eo-tipo" onchange="eoTipoUI()">
          <option value="OBRA" ${((o.tipo||'OBRA')==='OBRA')?'selected':''}>OBRA</option>
          <option value="OFICINA" ${o.tipo==='OFICINA'?'selected':''}>OFICINA</option></select></div>
        <div><label for="eo-fi">Fecha de inicio</label><input id="eo-fi" type="date" value="${esc((o.fecha_inicio||'').slice(0,10))}" onchange="eoInicioUI('${o.id}')"><div class="fhint" id="eo-fi-ayuda">${esc(eoNumeracion(o))}</div></div>
        <div><label>Registro patronal IMSS</label><input id="eo-rp" value="${esc(o.registro_patronal||'')}"></div>
        <div><label>Prima de riesgo (%)</label><input id="eo-prima" type="number" step="0.00001" value="${o.prima_rt??''}" placeholder="7.58875"></div>
        <div class="c2" style="grid-column:span 2" id="eo-efecto" role="status"></div>
        <div class="c2" style="grid-column:span 2" id="eo-siroc-wrap"><label>Registro SIROC</label><input id="eo-siroc" value="${esc(o.registro_siroc||'')}"><div class="fhint" id="eo-siroc-hint"></div></div>
      </div>
    </div>
    <div class="m-foot">
      <button class="btn danger" style="background:#7a1414;border-color:#7a1414;margin-right:auto" onclick="askDeleteObra('${o.id}')">🗑 Eliminar obra</button>
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark" onclick="unaVez(this,()=>saveEditObra('${o.id}'))">💾 Guardar cambios</button>
    </div>`,'md');
  EO_LEIDO={...o};EO_EFECTO=null;eoTipoUI();
}
/* El centro como se leyó al abrir la edición: sólo se manda lo que la persona cambió y sólo si eso sigue igual en la base,
   para no regresar lo que otra persona corrigió mientras tanto. */
let EO_LEIDO=null;
const EO_CAMPOS={nombre:'el nombre',ubicacion:'la ubicación',empresa_codigo:'la empresa',tipo:'el tipo de centro',registro_patronal:'el registro patronal',prima_rt:'la prima de riesgo',registro_siroc:'el registro SIROC'};
function eoCambios(upd,leido){
  const antes={...leido,tipo:leido.tipo||'OBRA',empresa_codigo:empresaDeObra(leido)},igual=(a,b)=>String(a??'').trim().toUpperCase()===String(b??'').trim().toUpperCase()||a!=null&&b!=null&&a!==''&&b!==''&&Number(a)===Number(b);
  return Object.fromEntries(Object.entries(upd).filter(([k,v])=>!igual(v,antes[k])));
}
/* La fecha de inicio es el origen de los números de semana (salvo en centros con calendario de NOI). Antes de guardar otra
   fecha, el servidor dice qué pasaría y aquí se elige: conservar los números o volver a numerar. */
let EO_EFECTO=null;
function eoNumeracion(o){
  if(empresaDeObra(o)==='JIRE')return 'Este centro usa el calendario de NOI: la fecha de inicio no mueve sus periodos.';
  const base=semanaBaseObra(o),n=Math.floor((Date.parse(today()+'T12:00:00Z')-Date.parse(base+'T12:00:00Z'))/604800000)+1;
  return `Las semanas se cuentan desde el ${fmtD(base)}; hoy es la semana ${n}.`;
}
async function eoInicioUI(id){
  const o=OBRAS.find(x=>x.id===id),caja=$('eo-efecto'),fi=$('eo-fi').value;EO_EFECTO=null;
  if(!o||!caja)return false;
  if(fi===(o.fecha_inicio||'').slice(0,10)){caja.innerHTML='';return true;}
  caja.innerHTML='<p class="fhint">Revisando qué pasaría con los números de semana…</p>';
  const {data:e,error}=await sb.rpc('control_inicio_centro',{p_accion:'EFECTO',p_datos:{obra_id:id,fecha:fi||null}});
  if($('eo-efecto')!==caja||$('eo-fi').value!==fi)return false;
  if(error){caja.innerHTML=`<p class="fhint" style="color:var(--red)">No se pudo revisar el efecto del cambio: ${esc(typeof textoError==='function'?textoError(error):error.message)}</p>`;return false;}
  EO_EFECTO={...e,fecha:fi};
  if(!e.mueve_semanas){caja.innerHTML='<p class="fhint">Este cambio no mueve los números de semana.</p>';return true;}
  if(e.base_fija&&e.con_historial){caja.innerHTML=`<p class="fhint">Las semanas se siguen contando desde el lunes ${fmtD(e.semana_1_actual)}. Este cambio no mueve sus números.</p>`;return true;}
  const h=e.historial||{},n=[[h.cierres,'cierre(s)'],[h.cheques,'cheque(s)'],[h.pagos,'pago(s)'],[h.recibos,'recibo(s) y documento(s)']].filter(x=>Number(x[0])>0).map(x=>`${x[0]} ${x[1]}`).join(', ');
  caja.innerHTML=`<div role="group" aria-labelledby="eo-efecto-t" style="border:1px solid var(--line);border-radius:8px;padding:10px 12px;background:var(--amber-bg)">
    <p id="eo-efecto-t" style="margin:0 0 8px"><b>Este cambio puede mover los números de semana</b></p>
    <p style="margin:0 0 8px">Hoy es la semana <b>${esc(e.semana_hoy_actual)}</b>. Si se vuelve a numerar, hoy sería la semana <b>${esc(e.semana_hoy_nueva)}</b>.</p>
    ${e.con_historial?`<p style="margin:0 0 8px">Este centro ya tiene <b>${esc(n)}</b> con los números actuales. Si se vuelve a numerar, conservan su número pero dejarán de corresponder a las mismas fechas.</p>`:''}
    <label style="display:flex;gap:8px;align-items:flex-start;margin:8px 0;text-transform:none;letter-spacing:normal;font-size:14px;font-weight:400;color:var(--txt)"><input type="radio" style="width:auto;flex:none;margin:3px 0 0" name="eo-modo" value="CONSERVAR" ${e.con_historial?'checked':''} onchange="eoModoUI()"><span>Sólo corregir la fecha. Los números de semana se quedan igual${e.con_historial?' (recomendado)':''}.</span></label>
    <label style="display:flex;gap:8px;align-items:flex-start;margin:8px 0;text-transform:none;letter-spacing:normal;font-size:14px;font-weight:400;color:var(--txt)"><input type="radio" style="width:auto;flex:none;margin:3px 0 0" name="eo-modo" value="RENUMERAR" onchange="eoModoUI()"><span>Volver a numerar: la semana 1 será la del lunes ${fmtD(e.semana_1_nueva)}.</span></label>
    <div id="eo-refuerzo" class="hide"><label for="eo-frase">Para confirmar escribe RENUMERAR SEMANAS</label><input id="eo-frase" autocomplete="off">
      <label for="eo-motivo">Motivo (queda en la bitácora)</label><input id="eo-motivo" maxlength="500"></div>
  </div>`;
  return true;
}
function eoModo(){return document.querySelector('input[name="eo-modo"]:checked')?.value||'';}
function eoModoUI(){$('eo-refuerzo')?.classList.toggle('hide',!(eoModo()==='RENUMERAR'&&EO_EFECTO?.con_historial));}
/* Devuelve los datos para guardar la fecha, null si falta elegir o confirmar algo, o false si la fecha no cambió. */
async function eoInicioDatos(id,o){
  const fi=$('eo-fi').value,leida=(o.fecha_inicio||'').slice(0,10);
  if(fi===leida)return false;
  if(!EO_EFECTO||EO_EFECTO.fecha!==fi){if(!await eoInicioUI(id)){toast('Revisa la fecha de inicio antes de guardar.','err');return null;}
    if(EO_EFECTO.mueve_semanas&&!(EO_EFECTO.base_fija&&EO_EFECTO.con_historial)){toast('Revisa el efecto en los números de semana y vuelve a guardar.','err');$('eo-efecto').scrollIntoView?.({block:'center'});return null;}}
  const d={obra_id:id,fecha:fi||null,fecha_leida:leida||null};
  if(!EO_EFECTO.mueve_semanas)return d;
  d.modo=EO_EFECTO.base_fija&&EO_EFECTO.con_historial?'CONSERVAR':eoModo();
  if(!d.modo){toast('Elige si los números de semana se quedan igual o se vuelven a numerar.','err');return null;}
  if(d.modo==='RENUMERAR'&&EO_EFECTO.con_historial){
    d.confirmacion=$('eo-frase').value.trim().toUpperCase();d.motivo=$('eo-motivo').value.trim();
    if(d.confirmacion!=='RENUMERAR SEMANAS'){toast('Para volver a numerar escribe RENUMERAR SEMANAS.','err');$('eo-frase').focus();return null;}
    if(d.motivo.length<10){toast('Escribe el motivo del cambio (al menos 10 letras).','err');$('eo-motivo').focus();return null;}
  }
  return d;
}
function eoTipoUI(){
  const ofi=$('eo-tipo').value==='OFICINA';
  $('eo-siroc').disabled=ofi;
  if(ofi){$('eo-siroc').value='';}
  $('eo-siroc-wrap').style.opacity=ofi?'.5':'1';
  $('eo-siroc-hint').textContent=ofi?'Las oficinas no usan SIROC (se deja vacío).':'Registro de obra ante el IMSS (SIROC).';
}
async function saveEditObra(id){
  if(!esAdmin()){toast('Solo el administrador puede editar obras.','err');return;}
  const o=OBRAS.find(x=>x.id===id); if(!o)return;
  const n=$('eo-nombre').value.trim(); if(!n){toast('Ponle nombre a la obra.','err');return;}
  const inicio=await eoInicioDatos(id,o);if(inicio===null)return;
  const tipo=$('eo-tipo').value;
  const upd={
    nombre:n.toUpperCase(), ubicacion:$('eo-ubic').value.trim().toUpperCase(),
    empresa_codigo:$('eo-empresa').value, tipo,
    registro_patronal:$('eo-rp').value.trim().toUpperCase(),
    prima_rt:$('eo-prima').value!==''?parseFloat($('eo-prima').value):null,
    // las oficinas no usan SIROC: se guarda vacío
    registro_siroc:tipo==='OFICINA'?null:$('eo-siroc').value.trim().toUpperCase()
  };
  const leido=EO_LEIDO?.id===id?EO_LEIDO:o,cambio=eoCambios(upd,leido);
  if(!inicio&&!Object.keys(cambio).length){closeModal();toast('No había cambios que guardar.');return;}
  markWrite();
  let renumerada=false;
  if(inicio){
    // La fecha va primero y por separado: si se rechaza, no se guarda nada más.
    let {data,error}=await sb.rpc('control_inicio_centro',{p_accion:'APLICAR',p_datos:inicio});
    if(error&&sinRespuesta(error)){
      // Se perdió la respuesta: la fecha pudo haber quedado. Se relee antes de decir algo.
      const l=await sb.from('obras').select('fecha_inicio,semana_base').eq('id',id).maybeSingle();
      if(l.error||!l.data){toast(avisoDudoso('la fecha de inicio'),'err');return;}
      if(String(l.data.fecha_inicio||'').slice(0,10)===(inicio.fecha||''))({data,error}={data:l.data,error:null});
    }
    if(error){toast('No se guardó ningún cambio: '+(sinRespuesta(error)?'se cortó la conexión. Vuelve a guardar.':error.message),'err');return;}
    renumerada=inicio.modo==='RENUMERAR';
    Object.assign(o,{fecha_inicio:data.fecha_inicio,semana_base:data.semana_base});if(OBRA&&OBRA.id===id)Object.assign(OBRA,{fecha_inicio:data.fecha_inicio,semana_base:data.semana_base});
  }
  if(Object.keys(cambio).length){
    const r=await guardarCambio('obras',id,cambio,null,{que:'el cambio del centro',filtro:q=>Object.keys(cambio).reduce((x,k)=>leido[k]==null?x.is(k,null):x.eq(k,leido[k]),q)});
    if(r.error){
      const otros=r.actual?Object.keys(cambio).filter(k=>!mismoDato(r.actual,{[k]:leido[k]})):[];
      if(r.actual)Object.assign(o,r.actual);// al volver a abrirlo se ve lo que hay ahora
      toast((inicio?'La fecha de inicio se guardó, pero los demás datos no. ':'')+(otros.length?`Otra persona cambió ${otros.map(k=>EO_CAMPOS[k]+(r.actual[k]==null||r.actual[k]===''?' (ahora está vacío)':` (ahora es ${r.actual[k]})`)).join(', ')} mientras tenías abierto el centro. No se guardó tu cambio: ciérralo, ábrelo otra vez y revísalo.`:r.error.message),'err');return;
    }
    Object.assign(o,r.data[0]);if(OBRA&&OBRA.id===id)Object.assign(OBRA,r.data[0]);
  }
  if(OBRA&&OBRA.id===id){
    EMPRESA_ACTIVA=empresaDeObra(OBRA);
    try{localStorage.setItem('platinum_empresa_activa',EMPRESA_ACTIVA);localStorage.setItem('platinum_obra_'+EMPRESA_ACTIVA,id);}catch(e){}
  }
  closeModal(); renderObraBar();
  if(renumerada&&OBRA&&OBRA.id===id&&NAV_STEP==='trabajadores')await selectObra(id);
  toast('Centro de trabajo actualizado.','ok');
}
async function askDeleteObra(id){
  if(!esAdmin()){toast('Solo el administrador puede eliminar obras.','err');return;}
  const o=OBRAS.find(x=>x.id===id); if(!o)return;
  // filtro 1: la obra debe estar VACÍA. Si algún conteo falla no se supone cero: se detiene.
  const que=[['trabajadores','trabajador(es)'],['cheques','cheque(s)'],['pagos','pago(s)'],['control_cierres_nomina','cierre(s) de nómina'],['documentos','documento(s)']];
  let cuentas;
  try{cuentas=await Promise.all(que.map(async([tabla,nombre])=>{
    const {count,error}=await sb.from(tabla).select('id',{count:'exact',head:true}).eq('obra_id',id);
    if(error||count==null)throw Error(error?.message||'sin respuesta de '+nombre);return [count,nombre];
  }));}
  catch(e){toast('No se pudo comprobar si el centro está vacío, así que no se puede eliminar: '+e.message,'err');return;}
  const tiene=cuentas.filter(x=>x[0]>0);
  if(tiene.length){
    modal(`<div class="m-head"><h2>🗑 No se puede eliminar</h2><button class="x" onclick="closeModal()">×</button></div>
      <div class="m-body"><div style="background:var(--amber-bg);border-radius:8px;padding:12px 14px;line-height:1.6">
      La obra <b>${esc(o.nombre)}</b> tiene ${tiene.map(x=>`<b>${x[0]} ${esc(x[1])}</b>`).join(', ')} asociados.<br>
      Por seguridad, solo se puede eliminar una obra <b>vacía</b>. Primero <b>transfiere</b> a su gente a otra obra (Empleados → Transferir de obra) y luego intenta de nuevo.</div></div>
      <div class="m-foot"><button class="btn" onclick="closeModal()">Entendido</button></div>`,'md');
    return;
  }
  // filtro 2: confirmar con la CONTRASEÑA real del administrador
  modal(`
    <div class="m-head"><h2>🗑 Eliminar obra · ${esc(o.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div style="background:var(--red-bg,#fdecec);border-radius:8px;padding:11px 13px;margin-bottom:12px;line-height:1.6">
        Vas a <b>eliminar definitivamente</b> el centro de trabajo <b>${esc(o.nombre)}</b>. Esta acción <b>no se puede deshacer</b>. La obra está vacía, así que no afecta a ningún trabajador.
      </div>
      <label>Confirma tu contraseña de administrador (${esc(USER.email)})</label>
      <input id="del-obra-pass" type="password" autocomplete="off" placeholder="contraseña" style="width:100%">
      <div id="del-obra-msg" style="font-size:12px;color:var(--red);margin-top:6px"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn danger" style="background:#7a1414;border-color:#7a1414" id="del-obra-btn" onclick="unaVez(this,()=>execDeleteObra('${id}'))">🗑 Eliminar definitivamente</button>
    </div>`,'md');
}
async function execDeleteObra(id){
  const o=OBRAS.find(x=>x.id===id); if(!o)return;
  const pass=($('del-obra-pass')&&$('del-obra-pass').value)||'';
  if(!pass){$('del-obra-msg').textContent='Escribe tu contraseña.';return;}
  $('del-obra-btn').innerHTML='<span class="spin"></span> Verificando...';
  // verifica la contraseña REAL contra Supabase (mismo usuario)
  const {error:ae}=await sb.auth.signInWithPassword({email:USER.email,password:pass});
  if(ae){$('del-obra-btn').innerHTML='🗑 Eliminar definitivamente';$('del-obra-msg').textContent='Contraseña incorrecta. No se eliminó nada.';return;}
  markWrite();
  let {data:borradas,error}=await sb.from('obras').delete().eq('id',id).select('id');
  if(error&&sinRespuesta(error)){
    const l=await sb.from('obras').select('id').eq('id',id).maybeSingle();
    if(l.error){$('del-obra-btn').innerHTML='🗑 Eliminar definitivamente';$('del-obra-msg').textContent='Se cortó la conexión y no sabemos si se eliminó. Actualiza la página y revisa.';return;}
    if(!l.data)({borradas,error}={borradas:[{id}],error:null});
  }
  if(error||!borradas?.length){
    $('del-obra-btn').innerHTML='🗑 Eliminar definitivamente';
    // Sin permiso la base no marca error: simplemente no borra ningún renglón.
    $('del-obra-msg').textContent=!error||/permission|policy|row-level|denied/i.test(error.message)
      ?'No se eliminó: sólo la cuenta administradora puede eliminar centros de trabajo.'
      :/foreign key|violates/i.test(error.message)?'No se eliminó: el centro todavía tiene registros (documentos, pagos o historial). Se conserva para no perderlos.'
      :'No se pudo eliminar: '+(typeof textoError==='function'?textoError(error):error.message);
    return;
  }
  closeModal();
  const {data}=await sb.from('obras').select('*').order('orden');
  OBRAS=data||OBRAS.filter(x=>x.id!==id);
  if(OBRA&&OBRA.id===id)OBRA=obrasEmpresa()[0]||OBRAS[0]||null;
  if(OBRA)EMPRESA_ACTIVA=empresaDeObra(OBRA);
  renderObraBar(); if(OBRA)selectObra(OBRA.id);
  toast(`Obra "${o.nombre}" eliminada.`,'ok');
}
/* pestana: 'flujo' o 'cheques' para quedar en el Conciliador; sin ella se abre el padrón. */
async function selectObra(id,pestana=''){
  if(NAV_BUSY)return;
  const nueva=OBRAS.find(o=>o.id===id);if(!nueva)return;
  const anterior=OBRA,empresaAnterior=EMPRESA_ACTIVA;
  NAV_BUSY=true;
  OBRA=nueva;EMPRESA_ACTIVA=empresaDeObra(nueva);
  renderObraBar();
  $('nav-loading').classList.remove('hide');
  let revertido=false;
  // Realtime nunca impide abrir ni revertir un centro: cualquier fallo del canal se degrada a «sin conexión en vivo».
  const enfocarCanal=()=>Promise.resolve().then(()=>window._PLATINUM_RT?.enfocar?.()).catch(()=>false);
  const revertir=()=>{revertido=true;OBRA=anterior;EMPRESA_ACTIVA=empresaAnterior;repintarInstantaneaObra();enfocarCanal();};
  try{
    /* Calendario ∥ (canal en vivo del centro → padrón). El canal se enfoca antes de leer para no perder cambios
       entre la lectura y la suscripción; el padrón sólo se publica si el calendario también se confirmó. */
    const periodos=window.PLATINUM_PERIODOS?window.PLATINUM_PERIODOS.cargar(id,null,true):Promise.resolve(null);
    periodos.catch(()=>{});
    const enfoque=enfocarCanal();
    const [,loaded]=await Promise.all([periodos,enfoque.then(()=>loadPadronRapido(id,{espera:periodos}))]);
    if(loaded===false){revertir();return;}
    if(!anterior||anterior.id!==id)resetWorkerFilters();
    try{localStorage.setItem('platinum_empresa_activa',EMPRESA_ACTIVA);localStorage.setItem('platinum_obra_'+EMPRESA_ACTIVA,id);}catch(e){}
    if(typeof recordarCentro==='function')recordarCentro(id);
    NAV_BUSY=false;
    const conciliador=pestana&&window.PLATINUM_CONCILIADOR_SEMANAL;
    if(conciliador?.[pestana]){conciliador.salir();VIEW='trab';conciliador[pestana]();}else setView('trab');
    activarPadronProgramado(id).catch(e=>{if(OBRA?.id===id)toast(e.message,'err');});
    // Los calendarios de los demás centros se leen después, sin detener la pantalla.
    if(window.PLATINUM_PERIODOS?.precargar)setTimeout(()=>window.PLATINUM_PERIODOS.precargar(OBRAS.filter(o=>o.activa!==false).map(o=>o.id)),3000);
  }catch(e){if(!revertido)revertir();toast('No se pudo abrir el centro: '+e.message,'err');}
  finally{NAV_BUSY=false;$('nav-loading').classList.add('hide');renderObraBar();if(typeof window!=='undefined'&&window._PLATINUM_RT)window._PLATINUM_RT.resume();}
}
async function selectEmpresa(codigo){
  if(NAV_BUSY)return;
  if(!EMPRESAS[codigo])return;
  const disponibles=obrasEmpresa(codigo);
  if(!disponibles.length){toast('Esta empresa todavía no tiene centros de trabajo.','err');return;}
  EMPRESA_ACTIVA=codigo;
  try{localStorage.setItem('platinum_empresa_activa',codigo);}catch(e){}
  showNavStep('obra');
}
let OBRA_CARGA_SECUENCIA=0,OBRA_DATOS_ID=null,OBRA_LECTURA_VERIFICADA=null;
let OBRA_CARGA_COMPLETA=false,OBRA_APERTURA_HERRAMIENTAS=null;
let OBRA_CHEQUES_VERIFICADOS=null,OBRA_LECTURA_CHEQUES=null;
function chequesCentroVerificados(){return OBRA_DATOS_ID===OBRA?.id&&(OBRA_CARGA_COMPLETA||OBRA_CHEQUES_VERIFICADOS?.obra===OBRA?.id&&OBRA_CHEQUES_VERIFICADOS?.usuario===USER?.id);}
/* Lista operativa independiente del diagnóstico fiscal y de los expedientes.
   No acredita que pagos, documentos o fotografías estén cargados. */
function loadChequesRapido(id,actualizar=false){
  const uid=USER?.id;
  if(!OBRA||OBRA.id!==id||!uid)return Promise.resolve(false);
  if(!actualizar&&chequesCentroVerificados())return Promise.resolve(true);
  if(OBRA_LECTURA_CHEQUES?.obra===id&&OBRA_LECTURA_CHEQUES.usuario===uid)return OBRA_LECTURA_CHEQUES.promesa;
  const lectura={obra:id,usuario:uid},secuencia=OBRA_CARGA_SECUENCIA,completaInicio=OBRA_CARGA_COMPLETA,replica=window.PLATINUM_DATOS,t=replica?.iniciar();
  OBRA_LECTURA_CHEQUES=lectura;
  const vigente=()=>OBRA?.id===id&&USER?.id===uid&&OBRA_LECTURA_CHEQUES===lectura;
  lectura.promesa=(async()=>{try{
    const [w,q]=await Promise.all([
      fetchAllRows(()=>sb.from('trabajadores').select('*').eq('obra_id',id).eq('eliminado',false)),
      fetchAllRows(()=>sb.from('cheques').select('*').eq('obra_id',id))
    ]);
    if(!vigente())return false;
    if([w,q].some(r=>r.error||!Array.isArray(r.data)))throw Error(w.error?.message||q.error?.message||'Respuesta incompleta');
    // Una lectura completa puede haber terminado mientras llegaba esta lista.
    if(!OBRA_CARGA_COMPLETA){
      WORKERS=replica?.publicar(t,w.data,'trabajadores')??w.data;
      CHEQUES=replica?.publicar(t,q.data.filter(c=>!c.eliminado),'cheques')??q.data.filter(c=>!c.eliminado);
      OBRA_DATOS_ID=id;
    }else if(actualizar&&completaInicio&&secuencia===OBRA_CARGA_SECUENCIA)CHEQUES=replica?.publicar(t,q.data.filter(c=>!c.eliminado),'cheques')??q.data.filter(c=>!c.eliminado);
    OBRA_CHEQUES_VERIFICADOS={obra:id,usuario:uid};return true;
  }catch(e){if(vigente())toast('No se pudo verificar la lista de cheques: '+e.message+'. Se conserva la lectura anterior.','err');return false;}
  finally{replica?.cerrar(t);if(OBRA_LECTURA_CHEQUES===lectura)OBRA_LECTURA_CHEQUES=null;}})();
  return lectura.promesa;
}
/* Limitar trabajo simultáneo sin cambiar el orden ni la atomicidad de publicación. */
async function cargarFuentesObra(consultas){
  const resultados=new Array(consultas.length);let siguiente=0;
  await Promise.all(Array.from({length:Math.min(4,consultas.length)},async()=>{for(;;){const i=siguiente++;if(i>=consultas.length)return;resultados[i]=await consultas[i]();}}));
  return resultados;
}
function actualizarFiltrosPadron(){
  for(const [id,clave,etiqueta] of [['flt-contratista','contratista','Contratista: todos'],['f-semana','semana_ingreso','Ingreso: todas'],['flt-puesto','puesto','Puesto: todos']]){
    const sel=$(id);if(!sel)continue;const previo=sel.value;
    const opciones=[...new Set(WORKERS.map(w=>w[clave]).filter(Boolean))].sort(clave==='semana_ingreso'?(a,b)=>(parseInt(String(a).replace(/\D/g,''))||0)-(parseInt(String(b).replace(/\D/g,''))||0):undefined);
    const sin=clave==='contratista'&&WORKERS.some(w=>!w.contratista);if(sin)opciones.unshift('__SIN__');
    const html='<option value="">'+etiqueta+'</option>'+opciones.map(x=>x==='__SIN__'?'<option value="__SIN__" '+(x===previo?'selected':'')+'>(Sin contratista)</option>':x).map(x=>x.startsWith('<option')?x:'<option '+(x===previo?'selected':'')+'>'+esc(x)+'</option>').join('');
    if(sel._opcionesPadron!==opciones.join('\u0000')){sel.innerHTML=html;sel._opcionesPadron=opciones.join('\u0000');if(opciones.includes(previo))sel.value=previo;}
  }
}
async function loadPadronRapido(id,opciones={}){
  const secuencia=++OBRA_CARGA_SECUENCIA,uid=USER?.id,replica=window.PLATINUM_DATOS,t=replica?.iniciar();
  const vigente=()=>OBRA?.id===id&&USER?.id===uid&&secuencia===OBRA_CARGA_SECUENCIA;
  try{
    const {data:d,error}=await sb.rpc('control_padron_centro_rapido',{p_obra:id});
    if(!vigente())return false;
    if(error||d?.obra_id!==id||[d?.trabajadores,d?.acuses,d?.casos].some(x=>!Array.isArray(x)))throw Error(error?.message||'Respuesta incompleta del padrón');
    // Lectura paralela que debe confirmarse antes de publicar (p. ej. el calendario del centro): si falla, no se publica.
    if(opciones.espera){try{await opciones.espera;}catch(e){return false;}if(!vigente())return false;}
    const conservar=OBRA_DATOS_ID===id&&OBRA_CARGA_COMPLETA;
    if(conservar)return true; // una herramienta completó la lectura entretanto
    const publicar=(rows,tabla)=>replica?.publicar(t,rows,tabla,true)??rows;
    WORKERS=publicar(d.trabajadores,'trabajadores');
    DOCSX=publicar(d.acuses,'documentos');ALTAS_CORTAS=publicar(d.casos,'control_altas_bajas_cortas');
    if(OBRA_DATOS_ID!==id){
      CHEQUES=[];DESC=[];VAC=[];ACTAS=[];NOM=[];PAGOS=[];PRIMAS=[];CUADS=[];DIFS=[];BLOQUES=[];SUELDOSINT=[];CIERRES=[];CTRLNOI=[];FINTRANS=[];OBRA_CHEQUES_VERIFICADOS=null;OBRA_LECTURA_CHEQUES=null;
      OBRA_LECTURA_VERIFICADA=null;
    }
    OBRA_DATOS_ID=id;OBRA_CARGA_COMPLETA=false;actualizarFiltrosPadron();
    // El contador de pendientes se calcula con esta misma lista, después de pintarla y sin otra consulta.
    setTimeout(()=>{if(vigente())updateAlertas();},0);
    if(!NAV_BUSY&&VIEW==='trab')replica?.mostrar('trabajadores');
    return true;
  }catch(e){return vigente()?falloLecturaObra(id,'No se pudo verificar el padrón: '+e.message):false;}
  finally{replica?.cerrar(t);}
}
async function activarPadronProgramado(id){
  if(OBRA?.id!==id||!puedeEditarTrabajador()||!WORKERS.some(w=>w.estatus==='PENDIENTE'&&w.fecha_alta&&w.fecha_alta<=today()))return;
  const uid=USER?.id,r=await fetchAllRows(()=>sb.from('trabajadores').select('*').eq('obra_id',id).eq('eliminado',false).eq('estatus','PENDIENTE').lte('fecha_alta',today()));
  if(OBRA?.id!==id||USER?.id!==uid)return;
  if(r.error)throw Error('No se pudieron comprobar las altas programadas: '+r.error.message);
  await activarProgramados(r.data);
}
function conCentroCompleto(accion,medicion){
  if(!OBRA)return;
  if(OBRA_DATOS_ID===OBRA.id&&OBRA_CARGA_COMPLETA)return accion();
  const id=OBRA.id,uid=USER?.id;
  let token=OBRA_APERTURA_HERRAMIENTAS;
  if(token?.id!==id||token.uid!==uid){
    token={id,uid,turno:0};OBRA_APERTURA_HERRAMIENTAS=token;
    const label=$('rt-status');if(label)label.textContent='Verificando fuentes del centro…';
    // La primera herramienta de cada centro espera esta lectura: se avisa a la vista, no sólo en el rincón de arriba.
    const caja=$('carga-centro'),aviso=caja&&setTimeout(()=>{$('carga-centro-texto').textContent=`Leyendo pagos, recibos y documentos de ${OBRA?.nombre||'este centro'}… La primera herramienta tarda un poco más; las siguientes abren al momento.`;caja.hidden=false;},350);
    token.lectura=loadObraData(id,{vista:'trab',medicion}).finally(()=>{
      if(caja){clearTimeout(aviso);caja.hidden=true;}
      if(OBRA_APERTURA_HERRAMIENTAS!==token)return;
      OBRA_APERTURA_HERRAMIENTAS=null;
      if(label?.textContent==='Verificando fuentes del centro…')label.textContent='';
      window._PLATINUM_RT?.resume();
    });
  }
  const turno=++token.turno;
  return token.lectura.then(ok=>{
    if(ok&&turno===token.turno&&OBRA?.id===id&&USER?.id===uid&&NAV_STEP==='trabajadores')return accion();
  }).catch(e=>{if(turno===token.turno&&OBRA?.id===id&&USER?.id===uid)toast(e.message,'err');});
}
/* Todos los datos siguen completos y sincronizados. Sólo se construye el DOM
   de la herramienta visible; las demás se pintan al abrirlas. */
function pintarVistaObra(vista){
  switch(vista||(typeof VIEW==='undefined'?'trab':VIEW)){
    case 'trab':renderTable();break;
    case 'conciliador':window.PLATINUM_CONCILIADOR_SEMANAL?.montar();break;
    case 'vac':renderVacViews();break;
    case 'actas':renderActasView();break;
    case 'nom':renderNomView();break;
    case 'anual':renderAnualView();break;
  }
}
/* Una instantánea completa por centro. Un fallo de consulta nunca significa
   que no existan pagos, cheques o documentos. No mezclar respuestas atrasadas. */
function repintarInstantaneaObra(){
  if(!OBRA||OBRA_DATOS_ID!==OBRA.id)return;
  pintarVistaObra();
}
function falloLecturaObra(id,mensaje){
  if(!OBRA||OBRA.id!==id)return false;
  toast(mensaje,'err');
  // En una actualización del mismo centro el DOM anterior nunca se retiró.
  if(OBRA_DATOS_ID!==id)for(const [el,cols] of [['tbody',6],['chq-tbody',10],['pg-v-tbody',9]]){
    const nodo=$(el);if(nodo)nodo.innerHTML=`<tr><td colspan="${cols}"><div class="empty">No se pudo verificar la información de este centro. Reintenta la carga; esto no indica ausencia de trabajadores ni de pagos.</div></td></tr>`;
  }
  return false;
}
/* ---------- cierres sin fotografía (2026-12-05) ----------
   control_cierres_resumen(p_obra, p_cierre) devuelve un jsonb por fila: todas las columnas de control_cierres_nomina
   excepto `snapshot`, más resumen {desde,hasta,semana,periodo,trabajadores:[uuid],numeros:[int]}. Las filas de CIERRES
   nunca llevan `snapshot`: un consumidor no migrado falla a la vista en vez de calcular con una fotografía vacía. */
function cierreResumenFila(x){
  if(!x||typeof x!=='object')return null;
  const {snapshot,...fila}=x;return fila;
}
async function leerCierresResumen(obra,cierre=null,medicion=null){
  const t=typeof performance!=='undefined'?performance.now():0;
  const r=await sb.rpc('control_cierres_resumen',cierre?{p_obra:obra,p_cierre:cierre}:{p_obra:obra});
  medicion?.consulta?.(r?.data,(typeof performance!=='undefined'?performance.now():0)-t);
  if(r?.error)return {data:null,error:r.error};
  if(!Array.isArray(r?.data))return {data:null,error:{message:'Respuesta incompleta de cierres'}};
  // Una respuesta del tamaño máximo de PostgREST podría venir recortada: no se acredita como completa.
  if(r.data.length>=1000)return {data:null,error:{message:'La lista de cierres llegó al límite de una lectura; no se puede verificar completa'}};
  const filas=r.data.map(cierreResumenFila);
  if(filas.some(f=>!f?.id||f.obra_id!==obra||!f.resumen||typeof f.resumen!=='object'||cierre&&f.id!==cierre))return {data:null,error:{message:'Resumen de cierres incompleto'}};
  return {data:filas,error:null};
}
/* Cierre vigente de una semana dentro de una lista (el más reciente no cancelado), igual que ctrlCierreDeSemana. */
function cierreDeSemanaEn(lista,n){
  return (lista||[]).filter(c=>c.semana===n&&c.estado!=='CANCELADO').sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))[0]||null;
}
/* Reconexión / ↻ con el centro completo: sólo se sondean (conteo + última modificación) las tablas cuyo updated_at
   mantiene un trigger (catálogo de producción, 05/12): trabajadores, cheques, descuentos, vacaciones, actas y
   control_cierres_nomina. Las demás nunca se consultan por updated_at (documentos, pagos, nom035, prima_pagos y
   control_conciliacion_noi no tienen la columna; cuadrillas y sueldos_internos no la mantienen; del resto no consta):
   se releen completas. Pagos y documentos cambian en su lugar (estado, anulado), así que un conteo no bastaría.
   Un error de la sonda cuenta como desfase. Devuelve null si no hay una lectura completa que comparar. */
const HUELLA_SIN_FECHA=new Set();
const HUELLAS_CENTRO={
  trabajadores:{q:(b,id)=>b.eq('obra_id',id).eq('eliminado',false),local:id=>WORKERS.filter(w=>w.obra_id===id)},
  cheques:{q:(b,id)=>b.eq('obra_id',id).or('eliminado.is.null,eliminado.eq.false'),local:id=>CHEQUES.filter(c=>c.obra_id===id)},
  descuentos:{q:(b,id)=>b.eq('obra_id',id),local:id=>DESC.filter(d=>d.obra_id===id)},
  vacaciones:{q:(b,id)=>b.eq('obra_id',id),local:id=>VAC.filter(v=>v.obra_id===id)},
  actas:{q:(b,id)=>b.eq('obra_id',id),local:id=>ACTAS.filter(a=>a.obra_id===id)},
  control_cierres_nomina:{q:(b,id)=>b.eq('obra_id',id),local:id=>CIERRES.filter(c=>c.obra_id===id)}
};
const FUENTES_SIN_SONDA=['documentos','pagos','nom035','prima_pagos','cuadrillas','diferenciales','bloques_cheques','sueldos_internos','control_conciliacion_noi','control_altas_bajas_cortas','control_finiquitos_transferencia'];
function marcaTiempo(v){const s=String(v||''),ms=Date.parse(s);if(!ms)return 0;const m=s.match(/\.\d{3}(\d{1,3})/);return ms+(m?Number(m[1].padEnd(3,'0'))/1000:0);}
async function fuentesConDesfase(id){
  if(typeof OBRA_CARGA_COMPLETA==='undefined'||!OBRA_CARGA_COMPLETA||OBRA_DATOS_ID!==id||!OBRA_LECTURA_VERIFICADA||typeof window==='undefined'||!window.PLATINUM_DATOS)return null;
  const claves=Object.keys(HUELLAS_CENTRO),uid=USER?.id;
  const res=await cargarFuentesObra(claves.map(tabla=>async()=>{
    const h=HUELLAS_CENTRO[tabla];
    if(HUELLA_SIN_FECHA.has(tabla))return true;
    try{
      const r=await h.q(sb.from(tabla).select('updated_at',{count:'exact'}),id).order('updated_at',{ascending:false}).limit(1);
      if(r?.error){if(/updated_at/.test(r.error.message||'')&&/column|does not exist|42703/i.test(r.error.message||''))HUELLA_SIN_FECHA.add(tabla);return true;}
      const local=h.local(id),maxLocal=local.reduce((m,x)=>Math.max(m,marcaTiempo(x.updated_at)),0),maxServ=marcaTiempo(r.data?.[0]?.updated_at);
      return maxLocal!==maxServ||r.count!==local.length;
    }catch(e){return true;}
  }));
  if(OBRA?.id!==id||USER?.id!==uid)return null;
  return claves.filter((k,i)=>res[i]).concat(FUENTES_SIN_SONDA);
}
/* opciones.trasGuardar=['tabla',…]: después de guardar un dato se releen sólo esas tablas (con el centro ya completo);
   si todavía no hay una lectura completa verificada, se relee todo como siempre. */
async function loadObraData(id,opciones={}){
  if(opciones.trasGuardar){const {trasGuardar,...resto}=opciones;
    opciones=typeof OBRA_CARGA_COMPLETA!=='undefined'&&OBRA_CARGA_COMPLETA&&OBRA_DATOS_ID===id&&OBRA_LECTURA_VERIFICADA?.obra===id?{...resto,segundoPlano:true,conVentana:true,fuentes:trasGuardar}:resto;}
  const secuencia=++OBRA_CARGA_SECUENCIA;
  const sesionActual=()=>(typeof USER==='undefined'?'':USER?.id||'')+':'+(typeof esVip==='function'?esVip():false);
  const sesion=sesionActual();
  const vigente=()=>secuencia===OBRA_CARGA_SECUENCIA&&OBRA&&OBRA.id===id&&sesion===sesionActual();
  if(!vigente())return false;
  const replica=typeof window!=='undefined'?window.PLATINUM_DATOS:null,t=replica?.iniciar();
  // 2026-12-05: páginas de 1000 (fetchAllRows reduce la página ante 57014 y vuelve a crecer).
  const medirFilas=(q,orden,extra={})=>fetchAllRows(q,orden,opciones.medicion?.consulta,extra);
  try{
  const conservarVista=OBRA_DATOS_ID===id;
  const tablas=['trabajadores','cheques','descuentos','documentos','vacaciones','actas','nom035','pagos','prima_pagos','cuadrillas','diferenciales','bloques_cheques','sueldos_internos','control_cierres_nomina','control_conciliacion_noi','control_altas_bajas_cortas','control_finiquitos_transferencia'];
  const cache=OBRA_LECTURA_VERIFICADA;
  // Memoria de una sola obra, una sola sesión, máximo 60 s desde la lectura
  // completa. Manual, reconexión, cambio de centro y eventos no específicos
  // siempre releen todo. No se guarda personal en localStorage/IndexedDB.
  const edad=cache?Date.now()-cache.completa:Infinity;
  const parcial=opciones.segundoPlano&&conservarVista&&cache?.obra===id&&cache.sesion===sesion&&(replica?OBRA_CARGA_COMPLETA:edad>=0&&edad<60000)&&Array.isArray(opciones.fuentes)&&opciones.fuentes.length>0&&opciones.fuentes.every(t=>tablas.includes(t));
  const fuentes=parcial?new Set(opciones.fuentes):null;
  const leer=(tabla,consulta)=>fuentes&&!fuentes.has(tabla)?Promise.resolve({data:replica?.cache(tabla)??JSON.parse(JSON.stringify(cache.datos[tabla]))}):consulta();
  const inicioLectura=Date.now();
  OBRA_LECTURA_VERIFICADA=null;
  // Sólo al entrar por primera vez o cambiar de centro: nunca borrar la lista
  // verificada del mismo centro por una señal en vivo, foco o actualización.
  if(!conservarVista){
    skeletonTabla('tbody',6,6,'Cargando trabajadores...');
    skeletonTabla('chq-tbody',6,10,'Cargando cheques...');
    skeletonTabla('pg-v-tbody',5,9,'Cargando pagos...');
  }
  /* Acuses IMSS de las personas del centro: los del propio centro ya llegan con `documentos`; sólo se consultan los
     archivados en otros centros, en cuanto se confirma la lista de trabajadores (en paralelo con las demás fuentes). */
  const reutilizarAcuses=parcial&&!fuentes.has('trabajadores')&&!fuentes.has('documentos');
  const trabajadoresP=leer('trabajadores',()=>medirFilas(()=>sb.from('trabajadores').select('*').eq('obra_id',id).eq('eliminado',false)));
  const otrosAcusesP=reutilizarAcuses?Promise.resolve({data:[],error:null}):trabajadoresP.then(r=>r?.error||!Array.isArray(r?.data)?{data:null,error:r?.error||{message:'respuesta incompleta'}}:cargarAcusesTrabajadores(r.data,{excluirObra:id,concurrencia:2})).catch(e=>({data:null,error:{message:e.message}}));
  // El estado del recálculo INFONAVIT no depende del centro: se consulta a la vez que las fuentes.
  // Vacaciones, primas, actas y NOM-035 capturadas en otro centro o en la ficha anterior de quien fue transferido (29).
  const PREST=['vacaciones','actas','nom035','prima_pagos'];
  const trasladoP=typeof leerPrestacionesTraslado==='function'&&(!fuentes||PREST.some(t=>fuentes.has(t)))?leerPrestacionesTraslado(id).catch(e=>({error:e})):Promise.resolve(null);
  const recalcP=typeof cargarRecalcInfonavit==='function'?Promise.resolve().then(cargarRecalcInfonavit).catch(()=>null):Promise.resolve(null);
  let lecturas;
  try{lecturas=await cargarFuentesObra([
    ()=>trabajadoresP,
    ()=>leer('cheques',()=>medirFilas(()=>sb.from('cheques').select('*').eq('obra_id',id))),
    ()=>leer('descuentos',()=>medirFilas(()=>sb.from('descuentos').select('*').eq('obra_id',id))),
    ()=>leer('documentos',()=>medirFilas(()=>sb.from('documentos').select('*').eq('obra_id',id).eq('anulado',false))),
    ()=>leer('vacaciones',()=>medirFilas(()=>sb.from('vacaciones').select('*').eq('obra_id',id))),
    ()=>leer('actas',()=>medirFilas(()=>sb.from('actas').select('*').eq('obra_id',id))),
    ()=>leer('nom035',()=>medirFilas(()=>sb.from('nom035').select('*').eq('obra_id',id))),
    ()=>leer('pagos',()=>medirFilas(()=>sb.from('pagos').select('*').eq('obra_id',id))),
    ()=>leer('prima_pagos',()=>medirFilas(()=>sb.from('prima_pagos').select('*').eq('obra_id',id))),
    ()=>leer('cuadrillas',()=>medirFilas(()=>sb.from('cuadrillas').select('*').eq('obra_id',id))),
    ()=>leer('diferenciales',()=>medirFilas(()=>sb.from('diferenciales').select('*').eq('obra_id',id).eq('activo',true))),
    ()=>leer('bloques_cheques',()=>medirFilas(()=>sb.from('bloques_cheques').select('*').eq('obra_id',id))),
    /* Si el usuario NO es VIP, la política de la base devuelve cero filas: la
       cifra no llega al navegador, no es que se esconda con CSS. */
    // Llave de sueldos_internos: trabajador_id (no tiene `id`; ordenar por id producía 42703).
    ()=>leer('sueldos_internos',()=>medirFilas(()=>sb.from('sueldos_internos').select('*').eq('obra_id',id),'trabajador_id',{desempate:false})),
    // Cierres SIN fotografía: resumen del servidor (fechas, trabajadores y números). La fotografía va por PLATINUM_CIERRES.
    ()=>leer('control_cierres_nomina',()=>leerCierresResumen(id,null,opciones.medicion)),
    ()=>leer('control_conciliacion_noi',()=>medirFilas(()=>sb.from('control_conciliacion_noi').select('*').eq('obra_id',id))),
    ()=>leer('control_altas_bajas_cortas',()=>medirFilas(()=>sb.from('control_altas_bajas_cortas').select('id,trabajador_id,anio,semana,estado_servicio').eq('obra_id',id))),
    ()=>leer('control_finiquitos_transferencia',()=>medirFilas(()=>sb.from('control_finiquitos_transferencia').select('*').eq('obra_id',id)))
  ]);}catch(e){if(vigente())OBRA_LECTURA_VERIFICADA=null;return vigente()?falloLecturaObra(id,'No se pudo actualizar el centro: '+e.message):false;}
  if(!vigente())return false;
  const etiquetas=['trabajadores','cheques','incidencias y retenciones','documentos','vacaciones','actas','NOM-035','pagos','primas','cuadrillas','diferenciales','bloques de cheques','control interno autorizado','cierres de nómina','conciliación NOI','altas y bajas sin servicio','finiquitos por transferencia'];
  const fallo=lecturas.findIndex(r=>r?.error||!Array.isArray(r?.data));
  if(fallo>=0){OBRA_LECTURA_VERIFICADA=null;return falloLecturaObra(id,`No se pudieron verificar ${etiquetas[fallo]}: ${lecturas[fallo]?.error?.message||'respuesta incompleta'}. No se sustituyeron los datos por listas vacías.`);}
  const traslado=await trasladoP;
  if(!vigente())return false;
  if(traslado?.error)return falloLecturaObra(id,'No se pudieron verificar las vacaciones y primas de personas transferidas: '+traslado.error.message);
  if(traslado)for(const t of PREST)if((!fuentes||fuentes.has(t))&&traslado[t].length){const i=tablas.indexOf(t),propios=new Set(lecturas[i].data.map(x=>x.id));lecturas[i]={...lecturas[i],data:lecturas[i].data.concat(traslado[t].filter(x=>!propios.has(x.id)))};}
  let [{data:tw},{data:ch},{data:ds},{data:dx},{data:vc},{data:ac},{data:nm},{data:pg},{data:pr},{data:cd},{data:df},{data:bq},{data:si},{data:cc},{data:cn},{data:ab},{data:ft}]=lecturas;
  // El expediente pertenece al trabajador, incluso si el acuse se archivó
  // antes de un cambio de centro. Consulta dirigida y paginada; respeta RLS.
  let acuses;
  try{
    if(reutilizarAcuses)acuses={data:replica?DOCSX.filter(d=>d.categoria==='ACUSE_IMSS'):JSON.parse(JSON.stringify(cache.acuses))};
    else{
      const otros=await otrosAcusesP;
      if(otros?.error||!Array.isArray(otros?.data))acuses=otros;
      else{
        // Mismo conjunto que la consulta anterior por trabajador: categoría exacta, sin anulados, de cualquier centro visible.
        const ids=new Set(tw.map(w=>w.id)),propios=dx.filter(d=>d.categoria==='ACUSE_IMSS'&&!d.anulado&&d.obra_id===id&&ids.has(d.trabajador_id));
        const vistos=new Set(propios.map(d=>d.id));
        acuses={data:propios.concat(otros.data.filter(d=>!vistos.has(d.id))),error:null};
      }
    }
  }catch(e){return vigente()?falloLecturaObra(id,'No se pudieron verificar los acuses IMSS: '+e.message):false;}
  if(!vigente())return false;
  if(acuses?.error||!Array.isArray(acuses?.data))return falloLecturaObra(id,'No se pudieron verificar los acuses IMSS: '+(acuses?.error?.message||'respuesta incompleta'));
  /* Desgloses (items) de las fotografías que usan las alertas de pago de esta lectura: se confirman ANTES de publicar.
     Sin ellos no se calcula «sin pago» (nunca se sustituye la fotografía por un cálculo del día). */
  try{
    const precarga=(typeof window!=='undefined'?window.PLATINUM_CIERRES:null)?.precargarAlertas?.(cc,pg);
    if(precarga)await precarga;
  }catch(e){return vigente()?falloLecturaObra(id,'No se pudieron verificar las fotografías de cierre: '+e.message):false;}
  if(!vigente())return false;
  if(opciones.segundoPlano&&!opciones.conVentana&&typeof window!=='undefined'&&$('modals')?.innerHTML){window._pendingRT=true;opciones.diferida=true;return false;}
  const padronAnterior=conservarVista?JSON.stringify([WORKERS,DOCSX.filter(d=>String(d.categoria||'').trim().toUpperCase()==='ACUSE_IMSS'),ALTAS_CORTAS]):null;
  const aplicar=(rows,tabla)=>replica?.publicar(t,rows,tabla)??rows;
  WORKERS=aplicar(tw,'trabajadores');CHEQUES=aplicar(ch.filter(c=>!c.eliminado),'cheques');DESC=aplicar(ds,'descuentos');DOCSX=aplicar(dx.filter(d=>String(d.categoria||'').trim().toUpperCase()!=='ACUSE_IMSS').concat(acuses.data),'documentos');
  VAC=aplicar(vc,'vacaciones');ACTAS=aplicar(ac,'actas');NOM=aplicar(nm,'nom035');PAGOS=aplicar(pg,'pagos');PRIMAS=aplicar(pr.filter(p=>p.activo!==false),'prima_pagos');CUADS=aplicar(cd,'cuadrillas');DIFS=aplicar(df,'diferenciales');BLOQUES=aplicar(bq,'bloques_cheques');SUELDOSINT=si;CIERRES=aplicar(cc,'control_cierres_nomina');CTRLNOI=aplicar(cn,'control_conciliacion_noi');ALTAS_CORTAS=aplicar(ab,'control_altas_bajas_cortas');FINTRANS=aplicar(ft,'control_finiquitos_transferencia');
  OBRA_DATOS_ID=id;
  OBRA_CARGA_COMPLETA=true;replica?.cerrar(t);
  await activarProgramados();
  if(!vigente())return false;
  const padronCambio=!conservarVista||!opciones.segundoPlano||opciones.conVentana||padronAnterior!==JSON.stringify([WORKERS,acuses.data,ALTAS_CORTAS]);
  const cs=[...new Set(WORKERS.map(w=>w.contratista).filter(Boolean))].sort();
  const cur=$('flt-contratista').value;
  $('flt-contratista').innerHTML='<option value="">Contratista: todos</option>'+(WORKERS.some(w=>!w.contratista)?`<option value="__SIN__" ${cur==='__SIN__'?'selected':''}>(Sin contratista)</option>`:'')+cs.map(c=>`<option ${c===cur?'selected':''}>${esc(c)}</option>`).join('');
  if($('flt-siroc')&&typeof sirocsObra==='function'){const cat=sirocsObra(OBRA),curSi=$('flt-siroc').value;$('flt-siroc').hidden=!cat.length;
    $('flt-siroc').innerHTML='<option value="">SIROC: todos</option>'+cat.map(s=>`<option value="${esc(s.clave)}" ${s.clave===curSi?'selected':''}>${esc(s.nombre)}${s.registro?' · '+esc(s.registro):''}</option>`).join('')+(cat.length?`<option value="__SIN__" ${curSi==='__SIN__'?'selected':''}>Sin SIROC</option>`:'');}
  const sems=[...new Set(WORKERS.map(w=>w.semana_ingreso).filter(Boolean))]
    .sort((a,b)=>(parseInt(String(a).replace(/\D/g,''))||0)-(parseInt(String(b).replace(/\D/g,''))||0));
  const curS=$('f-semana').value;
  $('f-semana').innerHTML='<option value="">Ingreso: todas</option>'+sems.map(s=>`<option ${s===curS?'selected':''}>${esc(s)}</option>`).join('');
  const pus=[...new Set(WORKERS.map(w=>w.puesto).filter(Boolean))].sort();
  const curP=$('flt-puesto')?$('flt-puesto').value:'';
  if($('flt-puesto'))$('flt-puesto').innerHTML='<option value="">Puesto: todos</option>'+pus.map(s=>`<option ${s===curP?'selected':''}>${esc(s)}</option>`).join('');
  const vistaActual=opciones.vista||(typeof VIEW==='undefined'?'trab':VIEW);
  if(padronCambio||vistaActual!=='trab'){
    const scrollLista=typeof document!=='undefined'?document.querySelector('.worker-list'):null;
    const scrollAnterior=scrollLista?{top:scrollLista.scrollTop,left:scrollLista.scrollLeft}:null;
    if(vistaActual!=='trab')renderStats();pintarVistaObra(vistaActual);
    if(conservarVista&&scrollLista&&scrollAnterior){scrollLista.scrollTop=scrollAnterior.top;scrollLista.scrollLeft=scrollAnterior.left;}
  }
  await sincronizarContratistas();
  if(!vigente())return false;
  // el estado del recálculo automático del INFONAVIT (Script 63): la
  // campanita solo avisa si el bimestre en curso NO se ha aplicado
  await recalcP;
  if(!vigente())return false;
  updateAlertas();
  globalThis.PLATINUM_PAGOS_SABADO?.avisarDesdeContexto();
  // Copia privada: editar un formulario o activar un alta programada no puede
  // mutar una lectura reutilizable. Sólo se publica después de verificar todo.
  OBRA_LECTURA_VERIFICADA={obra:id,sesion,completa:parcial?cache.completa:inicioLectura,
    datos:replica?null:JSON.parse(JSON.stringify(Object.fromEntries(tablas.map((t,i)=>[t,i===0?WORKERS:lecturas[i].data])))),
    acuses:replica?null:JSON.parse(JSON.stringify(acuses.data))};
  return true;
  }finally{replica?.cerrar(t);}
}
/* Fotografías de cierre bajo demanda (2026-12-05). Caché por cierre y updated_at, lecturas en curso compartidas,
   alcance de un centro y un usuario. items(): sólo el desglose snapshot->items (lo que usan la revisión de pagos y las
   alertas); completo(): la fila con la fotografía completa. releer(): un evento Realtime de cierre relee sólo ese
   cierre con control_cierres_resumen(p_cierre). */
(function(G){
  'use strict';
  if(!G)return;
  const desgloses=new Map(),fotos=new Map(),enCurso=new Map(),releyendo=new Map();let alcance='';
  const llave=c=>c.id+'|'+marcaTiempo(c.updated_at);
  function contexto(){const k=[typeof OBRA!=='undefined'?OBRA?.id:'',typeof USER!=='undefined'?USER?.id:''].join(':');if(k!==alcance){alcance=k;desgloses.clear();fotos.clear();enCurso.clear();releyendo.clear();}return k;}
  /* {items,desde,hasta} del cierre en su versión actual, o undefined si no se ha leído. */
  function itemsDe(c){contexto();return c?desgloses.get(llave(c)):undefined;}
  function items(lista){
    const k0=contexto(),obra=OBRA?.id,esperas=[],nuevos=[];
    for(const c of lista||[]){if(!c?.id||desgloses.has(llave(c)))continue;const k='i:'+llave(c);if(enCurso.has(k))esperas.push(enCurso.get(k));else if(!nuevos.includes(c))nuevos.push(c);}
    for(let i=0;i<nuevos.length;i+=100){
      const lote=nuevos.slice(i,i+100);
      const p=(async()=>{
        const r=await fetchAllRows(()=>sb.from('control_cierres_nomina').select('id,obra_id,updated_at,items:snapshot->items').eq('obra_id',obra).in('id',lote.map(c=>c.id)));
        if(contexto()!==k0)throw Error('Cambió el centro durante la consulta de fotografías.');
        if(r.error||!Array.isArray(r.data))throw Error(r.error?.message||'Respuesta incompleta de fotografías de cierre');
        for(const c of lote){
          const x=r.data.find(y=>y.id===c.id);
          if(!x||x.obra_id!==obra)throw Error('No se encontró la fotografía del cierre S'+c.semana+'.');
          if(x.items!=null&&!Array.isArray(x.items))throw Error('Fotografía del cierre S'+c.semana+' ilegible.');
          // Se guarda con la versión leída: si el cierre cambió entretanto, la fila vieja sigue «sin cargar».
          desgloses.set(x.id+'|'+marcaTiempo(x.updated_at),{items:x.items??null,desde:c.resumen?.desde??null,hasta:c.resumen?.hasta??null});
        }
      })();
      for(const c of lote)enCurso.set('i:'+llave(c),p);
      p.catch(()=>{}).finally(()=>{for(const c of lote)if(enCurso.get('i:'+llave(c))===p)enCurso.delete('i:'+llave(c));});
      esperas.push(p);
    }
    return Promise.all(esperas).then(()=>true);
  }
  function asegurarSemana(n){const c=cierreDeSemanaEn(typeof CIERRES!=='undefined'?CIERRES:[],Number(n));return c?items([c]):Promise.resolve(true);}
  /* Semanas que revisan las alertas «sin pago»: sus desgloses deben estar antes de calcularlas. */
  function precargarAlertas(cierres,pagos){
    if(typeof alertasSemanasPagoGlobal!=='function')return null;
    const lista=alertasSemanasPagoGlobal(pagos).map(n=>cierreDeSemanaEn(cierres,n)).filter(Boolean);
    return lista.length?items(lista):null;
  }
  function completo(id){
    const k0=contexto(),obra=OBRA?.id,c=(typeof CIERRES!=='undefined'?CIERRES:[]).find(x=>x.id===id),k='f:'+id+'|'+(c?marcaTiempo(c.updated_at):'?');
    if(fotos.has(k))return Promise.resolve(fotos.get(k));
    if(enCurso.has(k))return enCurso.get(k);
    const p=(async()=>{
      const r=await sb.from('control_cierres_nomina').select('*').eq('obra_id',obra).eq('id',id).maybeSingle();
      if(contexto()!==k0)throw Error('Cambió el centro durante la consulta del cierre.');
      if(r.error)throw Error(r.error.message);if(!r.data)throw Error('No se encontró el cierre.');
      fotos.set('f:'+id+'|'+marcaTiempo(r.data.updated_at),r.data);
      while(fotos.size>4)fotos.delete(fotos.keys().next().value); // cada fotografía puede pesar más de 1 MB
      return r.data;
    })();
    enCurso.set(k,p);p.catch(()=>{}).finally(()=>{if(enCurso.get(k)===p)enCurso.delete(k);});
    return p;
  }
  function releer(id){
    contexto();
    const previo=releyendo.get(id);if(previo){previo.otra=true;return previo.p;}
    const estado={otra:false};releyendo.set(id,estado);
    estado.p=(async()=>{
      await new Promise(r=>setTimeout(r,120)); // agrupa la ráfaga de cambios de una misma preparación
      const k0=contexto(),obra=OBRA?.id;
      do{
        estado.otra=false;
        const r=await leerCierresResumen(obra,id);
        if(contexto()!==k0||OBRA_DATOS_ID!==obra||!OBRA_CARGA_COMPLETA)return false;
        if(r.error){
          // Sin confirmar el cierre no se conserva como vigente: se pide la relectura de la fuente de cierres.
          G._PLATINUM_RT?.request(false,'control_cierres_nomina');return false;
        }
        G.PLATINUM_DATOS?.fila('control_cierres_nomina',id,r.data[0]||null);
      }while(estado.otra);
      try{const pre=precargarAlertas(CIERRES,PAGOS);if(pre)await pre;}catch(e){}
      if(contexto()===k0&&typeof updateAlertas==='function')updateAlertas();
      return true;
    })().finally(()=>{if(releyendo.get(id)===estado)releyendo.delete(id);});
    return estado.p;
  }
  G.PLATINUM_CIERRES=Object.freeze({items,itemsDe,asegurarSemana,precargarAlertas,completo,releer});
})(typeof window!=='undefined'?window:typeof globalThis!=='undefined'?globalThis:null);
let CFGEMP={};
async function loadConfig(){
  // Devuelve false si después de tres intentos no se pudo leer: quien llama no debe seguir con valores de respaldo.
  const leer=async()=>{try{const {data,error}=await sb.from('config').select('*');if(error||!Array.isArray(data))return false;data.forEach(c=>CFGEMP[c.clave]=c.valor);return true;}catch(e){return false;}};
  let ok=await leer();
  for(const ms of [600,1500]){if(ok)break;await new Promise(r=>setTimeout(r,ms));ok=await leer();}
  if(!await cargarValoresFiscales()&&!cargarValoresFiscales.negado)cargarValoresFiscales(3); // sigue intentando sin detener la entrada; la nómina los vuelve a leer antes de calcular
  return ok;
}

/* ---------- v28: aviso de nueva versión disponible ----------
   Cada vez que se publique una actualización del archivo, se sube el HTML
   nuevo a Storage Y se sube la versión en `config.app_version` (Script 30).
   Cualquier copia abierta (aunque esté cacheada por el navegador o sea un
   archivo local viejo que alguien no borró) compara su propio APP_VERSION
   contra el de la base de datos — que siempre está al día — y si no
   coinciden, muestra un aviso para recargar. No requiere que nadie refresque
   "porque sí": el aviso solo aparece cuando de verdad hay algo más nuevo. */
const APP_VERSION='2026-12-29.20';
window.__PLATINUM_REQUIERE_FLUJO=true;
let _verIgnorada=null; // "Después" silencia esa versión durante la sesión
/* La versión es AAAA-MM-DD.N: primero la fecha y luego N como NÚMERO (.10 es posterior a .9). */
function versionPosterior(a,b){
  const p=v=>{const m=/^(\d{4}-\d{2}-\d{2})(?:\.(\d+))?$/.exec(String(v||'').trim());return m?[m[1],Number(m[2]||0)]:null;},x=p(a),y=p(b);
  return !!x&&!!y&&(x[0]>y[0]||x[0]===y[0]&&x[1]>y[1]);
}
function chequearVersion(){
  const remota=(CFGEMP['app_version']||{}).v;
  // solo avisa si la versión anunciada es MÁS NUEVA que la de este archivo. Antes se
  // comparaba "diferente", y si config y archivo quedaban desfasados el
  // aviso salía en bucle aunque ya tuvieras la última versión.
  if(versionPosterior(remota,APP_VERSION) && remota!==_verIgnorada) mostrarBannerActualizacion(remota);
  vigilarVersion();
}
/* Además del anuncio en la configuración (que se captura a mano y se puede olvidar) se compara el paquete que esta
   pestaña tiene cargado con el publicado: frontend/build.json viaja en la misma publicación que la página. */
let _verPublicadaEn=0;
async function chequearVersionPublicada(){
  const cargado=[...document.scripts].map(s=>/platinum-app\.[0-9a-f]+\.js/.exec(s.getAttribute('src')||'')?.[0]).find(Boolean);
  if(!cargado||Date.now()-_verPublicadaEn<600000)return;
  _verPublicadaEn=Date.now();
  try{
    const r=await fetch('frontend/build.json?t='+Date.now(),{cache:'no-store'}); if(!r.ok)return;
    const b=await r.json(),entrada=String(b.entry||'').split('/').pop();
    // una copia intermedia de la red puede devolver por unos minutos la publicación anterior: ésa no se anuncia
    if(/^platinum-app\.[0-9a-f]+\.js$/.test(entrada)&&entrada!==cargado&&!versionPosterior(APP_VERSION,b.version)&&entrada!==_verIgnorada)mostrarBannerActualizacion(entrada);
  }catch(e){/* sin red o sin archivo: no interrumpe */}
}
function vigilarVersion(){
  if(vigilarVersion.activo)return;vigilarVersion.activo=true;
  setInterval(()=>{chequearVersionPublicada();cargarValoresFiscales();},900000); // también los valores fiscales que se capturen mientras la pestaña sigue abierta
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)chequearVersionPublicada();});
  chequearVersionPublicada();
}
function mostrarBannerActualizacion(remota){
  if($('banner-update'))return;
  const b=document.createElement('div');
  b.id='banner-update';
  b.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;background:#14213D;color:#fff;padding:10px 16px;text-align:center;font:600 13px Calibri,Arial,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.3);display:flex;gap:14px;align-items:center;justify-content:center;flex-wrap:wrap';
  b.innerHTML=`<span>🔄 Hay una nueva versión de la base disponible.</span>
    <button style="background:#c9a227;color:#14213D;border:none;border-radius:6px;padding:6px 16px;font-weight:800;cursor:pointer;font-size:13px">Actualizar ahora</button>
    <button style="background:transparent;color:#cbd5e1;border:1px solid #3a4a6b;border-radius:6px;padding:6px 12px;cursor:pointer;font-size:12px">Después</button>`;
  const btns=b.querySelectorAll('button');
  btns[0].onclick=()=>{
    if((typeof CAPTURA==='undefined'?$('modals')?.innerHTML:CAPTURA.hay())&&!confirm('Hay información capturada sin guardar. Si la página se actualiza ahora se pierde. ¿Actualizar de todos modos?'))return;
    if(typeof CAPTURA!=='undefined')CAPTURA.permitirSalida();
    location.href=location.pathname+'?v='+Date.now();
  };
  btns[1].onclick=()=>{_verIgnorada=remota;b.remove();};
  document.body.prepend(b);
}
async function chequearVersionEnVivo(){
  try{
    const {data}=await sb.from('config').select('valor').eq('clave','app_version').maybeSingle();
    if(data)CFGEMP['app_version']=data.valor;
    chequearVersion();chequearVersionPublicada();
  }catch(e){/* silencioso: si falla la verificación, nunca interrumpe el trabajo normal */}
}
/* ============================================================
   v36 · NAVEGACIÓN: vistas + migas de pan (breadcrumbs)
   ============================================================ */
const VISTAS={
  trab :{ic:'👷',txt:'Trabajadores'},
  conciliador:{ic:'⚖️',txt:'Conciliador General'},
  vac  :{ic:'🌴',txt:'Vacaciones y permisos'},
  actas:{ic:'📋',txt:'Actas'},
  nom  :{ic:'🧠',txt:'NOM-035'},
  anual:{ic:'🪙',txt:'PTU / Aguinaldo'},
  papeles:{ic:'📂',txt:'Control de papeles'}
};
function setView(v){
  if(['chq','pagos','audit'].includes(v))v='conciliador';
  if(v!=='conciliador')window.PLATINUM_CONCILIADOR_SEMANAL?.salir();
  if(!OBRA||NAV_STEP!=='trabajadores'&&empresaDeObra(OBRA)!==EMPRESA_ACTIVA){showNavStep('obra');return;}
  if(v!=='trab'&&v!=='conciliador'&&OBRA_DATOS_ID===OBRA.id&&!OBRA_CARGA_COMPLETA)return conCentroCompleto(()=>setView(v));
  NAV_STEP='trabajadores';$('scr-app').setAttribute('data-nav',NAV_STEP);
  if($('ia-fab'))$('ia-fab').classList.remove('nav-hidden');
  if(!VISTAS[v])v='trab';
  VIEW=v;
  Object.keys(VISTAS).forEach(k=>{
    const b=$('vb-'+k),d=$('view-'+k);
    if(b)b.classList.toggle('on',v===k);
    if(d)d.classList.toggle('hide',v!==k);
  });
  if(typeof guardarLugar==='function')guardarLugar();
  pintarVistaObra(v);
  if(v==='papeles')cpCargar();
  renderCrumbs();
  window.scrollTo({top:0,behavior:'instant'});
}
/* Migas de pan: siempre se ve dónde está uno parado */
function renderCrumbs(){
  if(typeof navAnotar==='function')navAnotar();
  const c=$('crumbs'); if(!c)return;
  const v=VISTAS[VIEW]||VISTAS.trab;
  const obra=(OBRA&&OBRA.nombre)||'—';
  const empresa=razonSocialEmpresa(EMPRESA_ACTIVA);
  if(NAV_STEP!=='trabajadores'){
    c.innerHTML=`<span class="c-i"><a href="#" onclick="navPaso('empresa');return false">Empresas</a></span>${NAV_STEP==='obra'?`<span class="sep" aria-hidden="true">›</span><span class="c-i cur">${esc(empresa)} · Centros de trabajo</span>`:''}`;
    return;
  }
  const ruta=navRutaActual(VIEW);
  const secciones=[ruta?.modulo,ruta?.seccion].filter(Boolean)
    .map(txt=>`<span class="sep hide-sm" aria-hidden="true">›</span><span class="c-i hide-sm">${esc(txt)}</span>`).join('');
  c.innerHTML=`
    <span class="c-i nav-empresa"><a href="#" onclick="navPaso('empresa');return false" title="Cambiar de empresa">${esc(empresa)}</a></span>
    <span class="sep" aria-hidden="true">›</span>
    <span class="c-i"><a href="#" onclick="navPaso('obra');return false" title="Cambiar de centro">${esc(obra)}</a></span>
    ${secciones}
    <span class="sep" aria-hidden="true">›</span>
    <span class="c-i cur" aria-current="location">${esc(ruta?.herramienta||v.txt)}</span>`;
}
