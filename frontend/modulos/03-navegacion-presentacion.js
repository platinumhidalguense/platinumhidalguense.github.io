/* Barra lateral de módulos (2026-12-04). Los nombres de apertura conservan su contrato histórico.
   #sidebar (panel de herramientas del módulo) abierto/cerrado sigue siendo el estado de toggleSidebar/sidebarVisible.
   Presentación en #scr-app[data-lateral]:
   - escritorio «expandida»: módulos con nombre y herramientas del módulo elegido; «compacta»: sólo iconos de módulos;
     «flotante»: en modo compacto, el panel del módulo elegido se abre encima del área de trabajo y se cierra al elegir.
   - pantallas ≤1024 px «cajon-abierto»/«cajon-cerrado»: cajón superpuesto con fondo de cierre; no comprime el contenido. */
function esPantallaChica(){
  return !!(typeof window!=='undefined'&&window.matchMedia?.('(max-width:1024px)').matches);
}
/* Preferencia de escritorio (lateral expandida o compacta); sin almacenamiento disponible, expandida. */
function navLateralPreferencia(){
  try{return localStorage.getItem('platinum_lateral')==='compacta'?'compacta':'expandida';}catch(e){return 'expandida';}
}
function navGuardarPreferencia(v){
  try{localStorage.setItem('platinum_lateral',v);}catch(e){}
}
function sidebarVisible(){
  const app=$('scr-app'),sb=$('sidebar');
  if(!app||!sb)return false;
  return sb.classList.contains('open');
}
function navModoLateral(abierto=sidebarVisible()){
  if(esPantallaChica())return abierto?'cajon-abierto':'cajon-cerrado';
  return !abierto?'compacta':navLateralPreferencia()==='compacta'?'flotante':'expandida';
}
/* Mientras el cajón está abierto, el área de trabajo no recibe foco ni clics (inert). */
function navCajonInerte(activo){
  for(const el of document.querySelectorAll('#scr-app .empresa-nav,#scr-app .wrap,#ia-fab'))el.inert=!!activo;
}
function toggleSidebar(forzar){
  const sb=$('sidebar'),b=$('burger'),app=$('scr-app');
  if(!sb)return;
  const antes=app?.dataset.lateral;
  const abrir=(forzar===undefined)?(esPantallaChica()?!sidebarVisible():antes!=='expandida'):!!forzar;
  // El botón de menú fija la preferencia de escritorio; abrir un módulo o cerrar el panel no la cambian.
  if(forzar===undefined&&!esPantallaChica())navGuardarPreferencia(abrir?'expandida':'compacta');
  sb.classList.toggle('open',abrir);
  sb.hidden=!abrir;
  const modo=navModoLateral(abrir);
  if(app)app.dataset.lateral=modo;
  const fondo=document.querySelector('[data-nav-cajon-fondo]');
  if(fondo)fondo.hidden=modo!=='cajon-abierto';
  navCajonInerte(modo==='cajon-abierto');
  if(b){
    const extendido=modo==='expandida'||modo==='cajon-abierto';
    b.title=esPantallaChica()?(extendido?'Cerrar menú':'Abrir menú'):(extendido?'Contraer menú lateral':'Expandir menú lateral');
    b.setAttribute('aria-label',b.title);
    b.setAttribute('aria-expanded',String(extendido));
    if(!abrir&&(sb.contains?.(document.activeElement)||(antes==='cajon-abierto'&&$('scr-app')?.querySelector('.sb-nav')?.contains(document.activeElement))))b.focus();
  }
  navActualizarPermisos();
  if(modo==='cajon-abierto'&&antes!=='cajon-abierto')document.querySelector('[data-nav-tab][aria-selected="true"]')?.focus();
}
/* Cierra el cajón (pantallas chicas) o el panel flotante (modo compacto) después de elegir una herramienta. */
function navCerrarTemporal(){
  const modo=$('scr-app')?.dataset.lateral;
  if(modo==='cajon-abierto'||modo==='flotante')toggleSidebar(false);
}
function initSidebar(){
  if(!$('scr-app'))return;
  toggleSidebar(!esPantallaChica()&&navLateralPreferencia()==='expandida');
  navObservarModal();
  const mq=typeof window!=='undefined'&&window.matchMedia?.('(max-width:1024px)');
  if(mq&&!mq._platinumLateral){mq._platinumLateral=true;mq.addEventListener?.('change',()=>toggleSidebar(!esPantallaChica()&&navLateralPreferencia()==='expandida'));}
}
function cerrarCajonMovil(){if(esPantallaChica())toggleSidebar(false);}
let NAV_MENU_ACCION=null,NAV_MENU_MODAL=null,NAV_MODAL_OBSERVADO=null;
function navActualizarPermisos(){
  for(const boton of document.querySelectorAll('.sb-nav [data-nav-permiso],.toolbar [data-nav-permiso]')){
    boton.hidden=boton.dataset.navPermiso==='admin'?!esAdmin():!puedeEditarTrabajador();
  }
  // Las cuentas de consulta lo ven escrito en todas las pantallas, en vez de descubrirlo al intentar guardar.
  const franja=$('aviso-consulta');if(franja)franja.hidden=puedeEditarTrabajador();
}
/* Al volver al lugar donde se estaba (recarga o cambio de versión) el menú abre el módulo de esa pantalla, sin desplegar el cajón. */
function navModuloDeVista(){
  const modulo=document.querySelector('.sb-nav [aria-current]')?.closest?.('[data-nav-module]')?.dataset.navModule;
  if(modulo)navMarcarModulo(document.querySelector(`[data-nav-tab="${modulo}"]`));
}
function navSeleccionarModulo(tab){
  if(navMarcarModulo(tab))toggleSidebar(true);
}
function navMarcarModulo(tab){
  if(NAV_STEP!=='trabajadores'||!tab?.dataset.navTab)return false;
  for(const otro of document.querySelectorAll('[data-nav-tab]')){
    const activo=otro===tab,panel=$(otro.getAttribute('aria-controls'));
    otro.setAttribute('aria-selected',String(activo));
    otro.tabIndex=activo?0:-1;
    if(panel)panel.hidden=!activo;
  }
  return true;
}
function navTeclasModulo(e){
  const tab=e.target.closest?.('[data-nav-tab]');
  // Lista vertical de módulos (aria-orientation="vertical"): flechas arriba/abajo; izquierda/derecha se conservan.
  if(!tab||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  const tabs=[...tab.parentElement.querySelectorAll('[data-nav-tab]')];
  const i=tabs.indexOf(tab),adelante=e.key==='ArrowRight'||e.key==='ArrowDown';
  const siguiente=e.key==='Home'?tabs[0]:e.key==='End'?tabs.at(-1):tabs[(i+(adelante?1:-1)+tabs.length)%tabs.length];
  e.preventDefault();
  navSeleccionarModulo(siguiente);
  siguiente.focus();
}
function navPuedeCambiar(){
  if(NAV_BUSY)return false;
  if($('modals')?.querySelector('.overlay')||window.PLATINUM_CONCILIADOR?.estaCapturando?.()){
    toast('Termina o cierra la captura actual antes de cambiar de pantalla.');return false;
  }
  return true;
}
function navPaso(paso){if(navPuedeCambiar())showNavStep(paso);}
function navVista(vista){
  return sbGo(()=>{
    if(vista==='conciliador'&&window.PLATINUM_CONCILIADOR_SEMANAL)return window.PLATINUM_CONCILIADOR_SEMANAL.flujo();
    return setView(vista);
  },$('vb-'+vista),false);
}
function navGestionCheques(){
  return sbGo(()=>window.PLATINUM_CONCILIADOR_SEMANAL?.cheques(),$('vb-cheques'),false);
}
function navRutaActual(vista){
  const cheques=vista==='conciliador'&&window.PLATINUM_CONCILIADOR_SEMANAL?.pestana?.()==='cheques';
  const modal=$('modals')?.querySelector?.('.overlay:last-child');
  const expediente=modal?.querySelector('.worker-ficha');
  const boton=(modal?.querySelector('#ro-panel')?document.querySelector('[data-nav-label="Pendientes y aprobaciones"]'):
    modal?.querySelector('#rrhh-body')?document.querySelector('[data-nav-label="Operación RRHH"]'):
    modal?.querySelector('#worker-form-body')?document.querySelector('[data-nav-label="Nueva alta"]'):null)
    ||NAV_MENU_MODAL?.origen||$('vb-'+(cheques?'cheques':vista));
  const modulo=expediente?$('nav-panel-expediente'):boton?.closest?.('[data-nav-module]');
  if(!modulo)return null;
  const seccion=boton?.closest('[data-nav-section]');
  for(const item of document.querySelectorAll('.sb-nav [aria-current]')){
    if(item!==boton||expediente){item.removeAttribute('aria-current');item.classList.remove('on');}
  }
  for(const tab of document.querySelectorAll('[data-nav-tab]')){
    tab.toggleAttribute('data-tool-active',tab.dataset.navTab===modulo.dataset.navModule);
  }
  if(boton&&!expediente){
    boton.setAttribute('aria-current','location');
    boton.classList.add('on');
  }
  const titulo=modal?.querySelector('.m-head h2')?.textContent.trim();
  return {modulo:modulo.dataset.navTitle,seccion:expediente?'Ficha individual':seccion?.dataset.navSection,
    herramienta:titulo||boton?.dataset.navLabel};
}
function navObservarModal(){
  const contenedor=$('modals');
  if(!contenedor||NAV_MODAL_OBSERVADO===contenedor)return;
  NAV_MODAL_OBSERVADO=contenedor;
  new MutationObserver(()=>{
    navAnotar();
    if(NAV_MODAL_OBSERVADO!==contenedor||NAV_STEP!=='trabajadores')return;
    const modal=contenedor.querySelector('.overlay:last-child');
    if(!modal&&NAV_MENU_MODAL){
      const {origen,alcance}=NAV_MENU_MODAL;
      NAV_MENU_MODAL=null;
      if(OBRA?.id===alcance.obra&&USER?.id===alcance.usuario&&EMPRESA_ACTIVA===alcance.empresa){
        const panel=origen.closest('[data-nav-module]');
        const objetivo=sidebarVisible()&&panel&&!panel.hidden&&!origen.hidden&&!origen.classList.contains('hide')
          ?origen:esPantallaChica()&&!sidebarVisible()?$('burger'):document.querySelector('[data-nav-tab][aria-selected="true"]');
        const a=document.activeElement;if(!a?.isConnected||a===document.body)objetivo?.focus();
      }
    }
    renderCrumbs();
  }).observe(contenedor,{childList:true});
}
function navSeguirModal(origen,alcance){
  const modal=$('modals')?.querySelector('.overlay:last-child');
  if(!modal)return;
  NAV_MENU_MODAL={origen,alcance};
  const encabezado=modal.querySelector('.m-head h2');
  if(encabezado&&!modal.contains(document.activeElement)){
    encabezado.tabIndex=-1;
    encabezado.focus();
  }
  renderCrumbs();
}
/* ---------- BOTÓN ATRÁS ----------
   Cada pantalla y la ventana abierta tienen su lugar en el historial del navegador: Atrás cierra la ventana (con las mismas
   preguntas que Escape; si se está guardando no se cierra), regresa a la pantalla anterior y en la primera avisa antes de
   salir. El lugar viaja en history.state, así que sirve también después de recargar.
   sobra: ese paso muestra la misma pantalla que el de abajo (una ventana, abierta o ya cerrada con ×); lo ocupa la siguiente
   pantalla y Atrás lo salta, para que ninguna pulsación se quede sin hacer nada. */
const NAV_ATRAS={listo:false,n:0,lugar:null,ventana:false,sobra:false,enTope:false,moviendo:false,reloj:0};
const navHayVentana=()=>!!$('modals')?.querySelector('.overlay');
const navMismo=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function navLugar(){
  const en=NAV_STEP==='trabajadores';
  return {paso:NAV_STEP,empresa:EMPRESA_ACTIVA,obra:en?OBRA?.id||null:null,vista:en?VIEW:'',pestana:en&&VIEW==='conciliador'?window.PLATINUM_CONCILIADOR_SEMANAL?.pestana?.()||'':''};
}
function navPoner(modo,lugar,{ventana=false,sobra=false,tope=false}={}){
  const h=NAV_ATRAS;if(modo==='pushState')h.n++;
  Object.assign(h,{lugar,ventana,sobra,enTope:tope});
  try{history[modo]({platinum:1,u:USER?.id,n:h.n,lugar,ventana,sobra,tope},'');}catch(e){h.listo=false;}
}
/* Se llama cada vez que cambia la pantalla o se abre o cierra una ventana. Espera un instante: abrir una herramienta pasa
   por varios cambios seguidos y sólo cuenta donde termina. */
function navAnotar(){
  const h=NAV_ATRAS;if(!h.listo||h.reloj)return;
  h.reloj=setTimeout(()=>{h.reloj=0;navAnotarYa();},60);
}
function navAnotarYa(){
  const h=NAV_ATRAS;if(!h.listo||h.moviendo||NAV_BUSY||!USER)return;
  const lugar=navLugar(),ventana=navHayVentana(),misma=navMismo(lugar,h.lugar);
  if(misma&&ventana===h.ventana)return;
  navPoner(h.sobra||misma&&!ventana?'replaceState':'pushState',lugar,{ventana,sobra:misma&&(h.sobra||ventana)});
}
/* El historial empieza con el primer toque o tecla dentro de la plataforma: los navegadores se saltan los pasos agregados sin él.
   Después de recargar continúa el que ya había. */
function navHistorialListo(){
  if(typeof history==='undefined'||!history.pushState||NAV_ATRAS.escucha)return;
  NAV_ATRAS.escucha=true;try{history.scrollRestoration='manual';}catch(e){}
  const previo=history.state;
  if(previo?.platinum&&previo.u===USER?.id&&!previo.tope){
    Object.assign(NAV_ATRAS,{listo:true,n:previo.n});
    navPoner('replaceState',navLugar(),{ventana:navHayVentana(),sobra:!!previo.sobra&&navMismo(previo.lugar,navLugar())});
  }
  const gesto=()=>{
    if(!USER||NAV_ATRAS.moviendo||NAV_ATRAS.listo&&!NAV_ATRAS.enTope)return;
    if(!NAV_ATRAS.listo){NAV_ATRAS.listo=true;navPoner('replaceState',null,{tope:true});}
    if(NAV_ATRAS.listo)navPoner('pushState',navLugar(),{ventana:navHayVentana()});
  };
  for(const t of ['pointerdown','keydown'])document.addEventListener(t,gesto,true);
  window.addEventListener('popstate',()=>{if(NAV_ATRAS.listo&&!NAV_ATRAS.moviendo)navSeguirHistorial();});
}
/* Mueve el historial desde el código y espera a que el navegador lo confirme. */
function navMover(pasos){
  return new Promise(fin=>{
    let reloj;const listo=()=>{clearTimeout(reloj);window.removeEventListener('popstate',listo);fin();};
    reloj=setTimeout(listo,800);window.addEventListener('popstate',listo);history.go(pasos);
  });
}
/* Lleva la pantalla al lugar del historial donde quedó el navegador. Si no se puede salir de donde está, el historial regresa. */
async function navSeguirHistorial(){
  const h=NAV_ATRAS;h.moviendo=true;
  // Otra pulsación mientras se cargaba la pantalla ya movió el historial: ese paso no se reescribe, la vuelta siguiente lo atiende.
  const poner=(n,lugar,o)=>{if(history.state?.n===n)navPoner('replaceState',lugar,o);};
  try{
    for(let i=0;i<30;i++){
      const d=history.state;if(!d?.platinum||d.n===h.n)break;
      const quedarse=()=>navMover(h.n-d.n);let cerro=false;
      if(d.n<h.n&&esPantallaChica()&&sidebarVisible()&&!navHayVentana()){toggleSidebar(false);await quedarse();break;}// en el teléfono primero cierra el menú
      if(navHayVentana()){
        await cerrarVentana(true);
        // Una ventana abierta desde la ficha regresa a la ficha un instante después.
        await new Promise(r=>setTimeout(r,30));
        if(navHayVentana()){await quedarse();break;}
        if(d.n<h.n&&!h.sobra){await quedarse();poner(h.n,navLugar());break;}
        cerro=true;
      }
      // Una ventana ya cerrada no se vuelve a abrir con Adelante.
      if(d.n>h.n&&d.sobra&&navMismo(navLugar(),d.lugar)){await quedarse();break;}
      const estaba=h.n;Object.assign(h,{n:d.n,lugar:d.lugar,ventana:false,sobra:!!d.sobra,enTope:false});
      if(d.tope||d.u!==USER?.id){
        Object.assign(h,{lugar:navLugar(),sobra:false,enTope:true});// sin agregar otro paso: la siguiente pulsación sí sale
        if(!cerro&&USER)toast('Estás en la primera pantalla. Pulsa Atrás otra vez si quieres salir de la plataforma.');
        break;
      }
      if(navMismo(navLugar(),d.lugar)){
        if(d.n<estaba&&!cerro){await navMover(-1);continue;}// un paso que no cambia nada se salta
        if(d.ventana)poner(d.n,d.lugar,{sobra:!!d.sobra});
        break;
      }
      if(!navPuedeCambiar()){h.n=estaba;h.lugar=navLugar();await quedarse();break;}
      await navRestaurar(d.lugar);
      const aqui=navLugar();poner(d.n,aqui,{sobra:navMismo(aqui,d.lugar)?!!d.sobra:true});
    }
  }catch(e){toast('No se pudo regresar: '+textoError(e),'err');}
  finally{h.moviendo=false;navAnotar();}
}
async function navRestaurar(l){
  if(l.paso!=='trabajadores'){if(EMPRESAS[l.empresa])EMPRESA_ACTIVA=l.empresa;showNavStep(l.paso);return;}
  const o=OBRAS.find(x=>x.id===l.obra&&x.activa!==false);
  if(!o){toast('Ese centro ya no está disponible para tu usuario.');return;}
  if(OBRA?.id!==o.id){await selectObra(o.id);if(OBRA?.id!==o.id)return;}
  EMPRESA_ACTIVA=empresaDeObra(o);
  const c=window.PLATINUM_CONCILIADOR_SEMANAL;
  if(l.vista==='conciliador'&&c)await(l.pestana==='cheques'?c.cheques():c.flujo());
  else if(VIEW!==l.vista||NAV_STEP!=='trabajadores')await setView(l.vista);
}
/* Las entradas contextuales conservan el contrato sbGo(fn). */
function sbGo(fn,origen=null,completo=true){
  if(origen&&!navPuedeCambiar())return;
  if(origen&&(origen.hidden||origen.disabled||origen.classList.contains('hide')))return;
  if(NAV_STEP!=='trabajadores'||!OBRA){showNavStep('obra');return;}
  if(origen&&origen.closest?.('.sb-nav'))navCerrarTemporal();
  /* Lectura directa: herramientas que no usan las fuentes del centro. El tablero ejecutivo, el reporte de
     documentación y el respaldo de fichas leen la razón social por su cuenta (2026-12-05): esperar la lectura completa
     del centro sólo retrasaba su apertura. Para un envoltorio ()=>herramienta(…) cuenta el nombre de la herramienta. */
  const ligeras=['openResumen','openPapelera','openSolicitudEmpleo','openNuevaObra','openContratistas','openCorreos','openAltasSemana','openIA','iaAbrir','openDashboard','openReporteDocs','exportRespaldo'];
  const nombre=fn.name||(String(fn).match(/^\(\)\s*=>\s*([A-Za-z_$][\w$]*)\(/)?.[1])||'';
  // El hito «utilizable» se marca al resolverse la promesa que devuelve la herramienta (abrir() la propaga).
  const sinPaquete=!completo||origen?.dataset?.navLectura==='directa'||ligeras.includes(nombre);
  const alcance={obra:OBRA.id,usuario:USER?.id,empresa:EMPRESA_ACTIVA,origen};
  const med=window.PLATINUM_PERSONAL?.medir(sinPaquete?'herramienta-directa':'herramienta-completa',
    OBRA_CARGA_COMPLETA?'centro-completo':NAV_MENU_ACCION?'con-lectura-en-curso':'primer-clic');
  const vigente=()=>NAV_MENU_ACCION===alcance&&NAV_STEP==='trabajadores'&&OBRA?.id===alcance.obra&&USER?.id===alcance.usuario&&EMPRESA_ACTIVA===alcance.empresa;
  const abrir=()=>{if(vigente())return fn();};
  NAV_MENU_ACCION=alcance;
  origen?.setAttribute('aria-busy','true');
  med?.marca('navegable');
  return Promise.resolve().then(()=>{
    if(vigente())return sinPaquete?abrir():conCentroCompleto(abrir,med);
  }).then(()=>{
    if(vigente()){if(origen)navSeguirModal(origen,alcance);med?.marca('utilizable');med?.fin();}
    else med?.fin('descartada');
  }).catch(e=>{if(vigente())toast('No se pudo abrir: '+e.message,'err');}).finally(()=>{
    if(NAV_MENU_ACCION===alcance||NAV_MENU_ACCION?.origen!==origen)origen?.removeAttribute('aria-busy');
    if(NAV_MENU_ACCION===alcance)NAV_MENU_ACCION=null;
  });
}
document.addEventListener('click',e=>{
  const tab=e.target.closest?.('[data-nav-tab]');
  if(tab)navSeleccionarModulo(tab);
  const cuenta=$('nav-account');
  if(cuenta?.open&&!cuenta.contains(e.target))cuenta.open=false;
  // Fondo del cajón o clic fuera del panel flotante: se cierra y el foco vuelve al botón de menú.
  if(e.target.closest?.('[data-nav-cajon-fondo]')){toggleSidebar(false);$('burger')?.focus();return;}
  if($('scr-app')?.dataset.lateral==='flotante'&&!e.target.closest?.('.sb-nav,#burger'))toggleSidebar(false);
  const filtros=document.querySelector('#view-trab .worker-filters[open]');
  if(filtros&&!filtros.contains(e.target))filtros.open=false;
});
document.addEventListener('keydown',e=>{
  navTeclasModulo(e);
  if(e.key!=='Escape')return;
  if($('modals')?.querySelector('.overlay')){if(typeof cerrarVentana==='function')cerrarVentana(true);else closeModal2();return;}
  const cuenta=$('nav-account');
  if(cuenta?.open){cuenta.open=false;cuenta.querySelector('summary').focus();return;}
  const filtros=document.querySelector('#view-trab .worker-filters[open]');
  if(filtros&&filtros.contains(document.activeElement)){filtros.open=false;filtros.querySelector('summary')?.focus();return;}
  if(NAV_STEP!=='trabajadores'||!sidebarVisible())return;
  const modo=$('scr-app')?.dataset.lateral,enNav=$('scr-app')?.querySelector('.sb-nav')?.contains(document.activeElement);
  // Escape cierra el cajón o el panel flotante; en escritorio expandido sólo pliega si el foco está en la navegación.
  if(modo==='flotante'){const tab=document.querySelector('[data-nav-tab][aria-selected="true"]');toggleSidebar(false);if(enNav)tab?.focus();return;}
  if(modo==='cajon-abierto'||enNav||modo===undefined){toggleSidebar(false);$('burger')?.focus();}
});

/* ============================================================
   v36 · TEMA CLARO / OSCURO
   Se guarda la preferencia por navegador; si nunca se ha elegido,
   se respeta la del sistema operativo.
   ============================================================ */
/* Botón del menú con esa etiqueta, sólo si el usuario puede usarlo. */
function navBoton(etiqueta){
  const b=[...document.querySelectorAll('.sb-nav [data-nav-label]')].find(x=>x.dataset.navLabel===etiqueta);
  return b&&!b.hidden&&!b.disabled&&!b.classList.contains('hide')?b:null;
}
/* Abre una herramienta del menú desde otra ventana (la ventana de donde se llama se cierra; pregunta si hay captura). */
async function navIrA(etiqueta){
  const b=navBoton(etiqueta);
  if(!b){toast(`«${etiqueta}» no está disponible para tu usuario.`);return;}
  await cerrarVentana();
  if($('modals').querySelector('.overlay'))return;
  b.click();
}
/* ---------- IR A… (buscador del menú) ----------
   Encuentra una herramienta por su nombre o por como se le dice de costumbre, un centro o una persona. Sólo muestra lo que
   el usuario puede abrir. Ctrl+K desde cualquier pantalla; flechas y Enter para elegir. */
const NAV_SINONIMOS={
  'Centro de control':'tablero inicio resumen indicadores','Dashboard ejecutivo':'tablero direccion graficas costos indicadores','Alertas':'pendientes avisos campana falta notificaciones',
  'Pendientes y aprobaciones':'autorizar aprobar preparacion periodo flujo tareas','Operación RRHH':'recursos humanos corte semanal procesos expediente 360 tareas',
  'Padrón de trabajadores':'lista empleados personal ficha buscar trabajador directorio','Nueva alta':'agregar trabajador ingreso contratar registrar empleado','Altas por semana':'ingresos nuevos reporte','Personal por semana':'plantilla altas bajas activos semana conteo',
  'Control de cambios de salario':'sueldo aumento modificacion salarial','Ajuste de salarios':'aumento sueldo subir pesos minimo conasami masivo incremento noi idse modificacion','Transferir de obra':'traslado mover cambiar centro','Solicitud de empleo':'formato candidato vacante',
  'Exportar expedientes (filtro actual)':'descargar documentos zip','Reporte de documentación':'papeles faltantes documentos incompletos expediente','Documentos de Drive (sólo lectura)':'google archivos carpeta','Control de papeles':'recepcion entregas documentos firmas',
  'Actas':'acta administrativa falta sancion disciplina abandono','NOM-035':'cuestionario riesgo psicosocial evaluacion','Listas de asistencia + directorio':'asistencia firmas checar pase de lista telefonos','Movimientos de la semana':'altas bajas faltas incidencias semana',
  'Vacaciones y permisos':'dias descanso prima vacacional ausencia','Capturar incidencia':'falta retardo descuento incidencias semana horas extras tiempo extraordinario festivos descansos laborados trabajados bonos premio puntualidad comision percepcion','Proyección de nómina':'calcular nomina raya dispersion prenomina pago semana diferenciales','Dispersión a otros bancos':'transferencia spei interbancaria layout','ISR mensual quincenal':'impuesto retencion ajuste','Ajuste anual de ISR semanal':'impuesto anual retencion desglose noi ultima nomina del año',
  'Calendario de retenciones':'infonavit fonacot pension descuentos creditos prestamos','Papeles de prestaciones y finiquitos':'finiquito liquidacion renuncia carta','PTU / Aguinaldo':'utilidades reparto aguinaldo corrida gratificacion','Cierres y versiones · Conciliador':'cerrar semana autorizar version','Bitácora de nómina':'historial cambios auditoria',
  'Movimientos afiliatorios':'imss alta baja modificacion salario idse','Archivos para NOI, IDSE y SUA':'dispmag txt excel importar exportar contador aspel presentar imss altas bajas reingresos faltas incapacidades vacaciones prima modificacion salario lote exports contables','Incidentes, incapacidades y ST-7':'accidente trabajo riesgo certificado imss','Altas y bajas sin servicio':'no trabajo cancelar alta','Importar acuses IMSS':'subir pdf acuse idse alta baja',
  'Avisos INFONAVIT · por RP':'retencion credito vivienda suspension','Expediente de cumplimiento':'siroc repse opinion poliza vigencia','Conciliador General':'conciliar noi banco bbva timbrado timbrar timbres cuadre fotografias otras semanas periodo anterior','Verificar números vs NOI':'numero trabajador comparar','Importar recibos PDF y XML':'cfdi timbrado subir recibos nomina','Faltan recibos de nómina':'recibos pendientes faltantes',
  'Importar pagos bancarios':'bbva comprobante transferencia subir pago','Faltan comprobantes bancarios':'pagos sin comprobante','Gestión de Cheques':'cheque expedir entregar folio chequera','Revisión de pagos del sábado':'raya sabado confirmar','Conciliador de aguinaldo':'aguinaldo extraordinaria noi banco timbrado','Cargar respuesta del banco':'exp excel bbva tarjetas cuentas clabe alta importar',
  'Requisición de tarjetas':'solicitar tarjeta bancaria cuenta crear','Recepción de tarjetas (firmas)':'entregar tarjeta firma','Cuadrillas por contratista':'equipo grupo cabo','Contratistas / REPSE':'registro repse folio vigencia','Editar contratistas':'cambiar contratista asignar',
  'Proyección por contratista':'nomina contratista destajo','Resumen por contratista':'cuantos personas contratista','Concentrado por contratista':'percepciones isr imss neto','Plantilla a una fecha':'cuantos activos fecha historico','Personal histórico':'antiguos bajas anteriores','Comparador de salarios':'conasami minimo profesional tabulador aumento sueldo puestos porcentaje oficio','Correos creados':'correo electronico gmail',
  'Costo real de obra':'gasto presupuesto carga social','Nueva obra / centro':'agregar centro obra oficina','Editar centro seleccionado':'registro patronal siroc prima riesgo inicio','Valores fiscales':'uma salario minimo isr tarifa subsidio','Parámetros de nómina':'dias de pago fecha periodo cambio de año partir semana corte anual noi subsidio septimo dia','Contratos PLATINUM':'contrato renovar vencimiento',
  'Usuarios y permisos':'cuentas acceso rol quitar acceso desactivar','Historial de cambios':'quien cambio auditoria bitacora','Autorrellenar desde CURP':'fecha nacimiento sexo','Asistente e índice de IA':'inteligencia artificial preguntar','Respaldo en Excel':'copia seguridad descargar fichas nominas pagos cheques completo integral','Descargas':'quien bajo descargo archivo excel registro','Datos de la empresa':'rfc representante domicilio razon social jire platinum','Papelera':'eliminados restaurar borrados'
};
function navOpciones(){
  const ruta=b=>[b.closest('[data-nav-module]')?.dataset.navTitle,b.closest('[data-nav-section]')?.dataset.navSection].filter(Boolean).join(' › ');
  const lista=[...document.querySelectorAll('.sb-nav [data-nav-label]')].filter(b=>navBoton(b.dataset.navLabel)===b)
    .map(b=>({texto:b.dataset.navLabel,detalle:ruta(b),buscar:b.dataset.navLabel+' '+(NAV_SINONIMOS[b.dataset.navLabel]||'')+' '+ruta(b),ir:()=>b.click()}));
  // Las reuniones no tienen botón en el menú: se abren desde los cheques y sólo las usa quien captura.
  if(typeof openReunionesEntrega==='function'&&puedeEditarTrabajador()&&navBoton('Gestión de Cheques'))lista.push({texto:'Reuniones de entrega de cheques',detalle:ruta(navBoton('Gestión de Cheques')),buscar:'reuniones de entrega de cheques juntas programar firma recoger',ir:()=>sbGo(openReunionesEntrega)});
  for(const o of OBRAS.filter(o=>o.activa!==false&&o.id!==OBRA?.id))lista.push({texto:o.nombre,detalle:'Cambiar de centro · '+(EMPRESAS[empresaDeObra(o)]?.corto||''),buscar:'centro obra '+o.nombre,centro:true,ir:()=>selectObra(o.id,navPestanaAbierta())});
  return lista;
}
/* Todas las palabras deben aparecer (al inicio de alguna palabra). Primero lo que coincide en el nombre. */
function navFiltrar(lista,q){
  const t=padronTextoBusqueda(q).split(' ').filter(Boolean);
  if(!t.length)return lista.filter(x=>!x.centro);
  const tiene=(texto,p)=>(' '+padronTextoBusqueda(texto)).includes(' '+p);
  return lista.map(x=>{const todas=t.every(p=>tiene(x.buscar,p));return todas?{x,n:t.filter(p=>tiene(x.texto,p)).length+(padronTextoBusqueda(x.texto).startsWith(t.join(' '))?1:0)}:null;})
    .filter(Boolean).sort((a,b)=>b.n-a.n).map(r=>r.x);
}
/* Personas de cualquier centro que esta cuenta pueda ver: cuáles, lo decide la base. Por nombre (con o sin acentos), número,
   CURP, RFC o NSS; la papelera no cuenta. */
const NAV_PERSONAS=8;
async function navPersonas(texto){
  const palabras=padronTextoBusqueda(texto).split(' ').filter(Boolean),clave=palabras.join('');
  let q=sb.from('trabajadores').select('id,no_trab,primer_apellido,segundo_apellido,nombres,estatus,obra_id').eq('eliminado',false);
  if(clave.length>=10&&/\d{4}/.test(clave))q=q.or(['curp','rfc','nss'].map(c=>`${c}.ilike.${clave}*`).join(','));
  else for(const p of palabras){
    if(/^\d{1,6}$/.test(p)){q=q.eq('no_trab',Number(p));continue;}
    const letras=p.replace(/[AEIOUN]/g,x=>({A:'[AÁÀÄ]',E:'[EÉÈË]',I:'[IÍÌÏ]',O:'[OÓÒÖ]',U:'[UÚÙÜ]',N:'[NÑ]'})[x]);
    q=q.or(['primer_apellido','segundo_apellido','nombres'].map(c=>`${c}.imatch.${letras}`).join(','));
  }
  const {data,error}=await q.order('primer_apellido').order('id').limit(60);
  if(error)throw Error(error.message);
  // Primero a quien se le escribió el nombre desde el principio de la palabra; luego los activos.
  const inicia=w=>{const n=' '+padronTextoBusqueda(fullName(w));return palabras.every(p=>/^\d+$/.test(p)||n.includes(' '+p));};
  return (data||[]).map(w=>({w,o:OBRAS.find(o=>o.id===w.obra_id),n:(inicia(w)?2:0)+(w.estatus==='ACTIVO'?1:0)})).filter(x=>x.o).sort((a,b)=>b.n-a.n)
    .map(({w,o})=>({texto:fullName(w),detalle:`Abrir ficha · #${w.no_trab??'—'} · ${o.nombre} · ${textoEstado(w.estatus)}`,ir:()=>personaIr('abrir',w.id,w.obra_id)}));
}
function abrirIrA(inicial=''){
  if(NAV_STEP!=='trabajadores'||!navPuedeCambiar())return;
  const opciones=navOpciones();let visibles=[],activa=0,gente={texto:'',filas:[]},turno=0,reloj=0;
  modal(`<div class="m-head"><h2>Ir a…</h2><button class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
    <div class="m-body" data-sin-guardar><input id="ir-q" type="search" role="combobox" aria-expanded="true" aria-controls="ir-lista" aria-autocomplete="list" autocomplete="off" aria-label="Buscar herramienta, centro o persona" placeholder="Escribe qué necesitas: finiquito, IDSE, cheque, un centro o una persona…">
      <div id="ir-lista" role="listbox" aria-label="Resultados"></div><p id="ir-nota" role="status" style="margin:8px 12px 0;font-size:12px;color:var(--mut)"></p><p class="fhint">↑ ↓ para moverte · Enter para abrir · Esc para cerrar</p></div>`,'md ir-a');
  const q=$('ir-q'),caja=$('ir-lista');
  const marcar=()=>{caja.querySelectorAll('[role=option]').forEach((b,i)=>{b.setAttribute('aria-selected',String(i===activa));if(i===activa){q.setAttribute('aria-activedescendant',b.id);b.scrollIntoView?.({block:'nearest'});}});};
  const pintar=(seguir=false)=>{
    const texto=q.value.trim();visibles=navFiltrar(opciones,texto);if(!seguir)activa=0;
    if(texto)visibles.push({texto:`Buscar «${texto}» en la lista de trabajadores`,detalle:OBRA.nombre,ir:()=>navBuscarPersona(texto)});
    // Las personas van al final: al llegar no mueven la opción que ya estaba marcada ni vuelven a dibujar las demás (se perdería el clic a medio dar).
    const fijas=visibles.length;if(gente.texto===texto)visibles.push(...gente.filas.slice(0,NAV_PERSONAS));
    const filas=visibles.map((x,i)=>`<button type="button" role="option" tabindex="-1" id="ir-op-${i}" data-i="${i}"><b>${esc(x.texto)}</b><small>${esc(x.detalle)}</small></button>`);
    if(seguir){while(caja.children.length>fijas)caja.lastElementChild.remove();caja.insertAdjacentHTML('beforeend',filas.slice(fijas).join(''));}
    else caja.innerHTML=filas.join('');
    marcar();
  };
  /* Espera a que dejen de escribir. Una respuesta atrasada, o de otra búsqueda, no se pinta. */
  const nota=t=>{if($('ir-nota'))$('ir-nota').textContent=t;};
  const buscarGente=()=>{
    const texto=q.value.trim(),mio=++turno;clearTimeout(reloj);nota('');
    if(padronTextoBusqueda(texto).replace(/ /g,'').length<3)return;
    reloj=setTimeout(async()=>{
      nota('Buscando personas en todos tus centros…');
      let filas=[],aviso='';
      try{filas=await navPersonas(texto);aviso=filas.length>NAV_PERSONAS?`Hay más de ${NAV_PERSONAS} personas: escribe también el otro apellido o el nombre.`:filas.length?`${filas.length} persona${filas.length>1?'s':''} en tus centros.`:visibles.length>1?'':'Ninguna persona de tus centros coincide con lo que escribiste.';}
      catch(e){aviso='No se pudo buscar en los demás centros. '+textoError(e);}
      if(mio!==turno||$('ir-q')!==q)return;
      gente={texto,filas};pintar(true);nota(aviso);
    },250);
  };
  const abrir=i=>{const x=visibles[i];if(!x)return;closeModal(true);x.ir();};
  q.oninput=()=>{pintar();buscarGente();};caja.onclick=e=>{const b=e.target.closest('[data-i]');if(b)abrir(Number(b.dataset.i));};
  q.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();abrir(activa);return;}
    const d={ArrowDown:1,ArrowUp:-1,PageDown:6,PageUp:-6}[e.key];if(!d||!visibles.length)return;
    e.preventDefault();activa=Math.abs(d)===1?(activa+d+visibles.length)%visibles.length:Math.max(0,Math.min(visibles.length-1,activa+d));marcar();
  };
  q.value=typeof inicial==='string'?inicial.trim():'';pintar();if(q.value)buscarGente();q.focus();
}
function navBuscarPersona(texto){
  if(VIEW!=='trab')setView('trab');resetWorkerFilters();
  if($('q')){$('q').value=texto;$('q').dispatchEvent(new Event('input',{bubbles:true}));$('q').focus();}
}
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&String(e.key).toLowerCase()==='k'&&NAV_STEP==='trabajadores'){e.preventDefault();if(!$('ir-q'))abrirIrA();}
});
function temaGuardado(){try{return localStorage.getItem('platinum_tema')||'';}catch(e){return '';}}
function temaEfectivo(){
  const t=temaGuardado();
  if(t==='dark'||t==='light')return t;
  return (window.matchMedia&&window.matchMedia('(prefers-color-scheme:dark)').matches)?'dark':'light';
}
function aplicarTema(t){
  if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t);
  else document.documentElement.removeAttribute('data-theme');
  const b=$('theme-btn');
  if(b){const osc=temaEfectivo()==='dark';b.textContent=osc?'☀️':'🌙';
    b.title=osc?'Cambiar a tema claro':'Cambiar a tema oscuro';}
}
function toggleTema(){
  const nuevo=temaEfectivo()==='dark'?'light':'dark';
  try{localStorage.setItem('platinum_tema',nuevo);}catch(e){}
  aplicarTema(nuevo);
}
/* ---------- LOGO CORPORATIVO ----------
   Monograma PH + placa PLATINUM en SVG: fondo transparente, se funde con
   el panel en claro y en oscuro (sin recuadro gris pegado) y se ve nítido
   en cualquier pantalla. Si se prefiere el archivo original, pega su
   data-URI en LOGO_PLATINUM_IMG y se usará ese, mezclado con
   mix-blend-mode (multiply en claro / screen en oscuro) para integrarlo. */
const LOGO_PLATINUM_IMG='data:image/jpeg;base64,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6dGPpCP8aAJR8BvFZz/o0Y+riuN8ReH7zwxqklhfoqXEYBIU54NdaPjt4vUHN/GeO8I6/nXI+IfEV74p1N7/AFCRZbpgAzKu3gdKAM2iiigAooooAKKKKACiiigAooooARqKGooAWiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigArtvgx/yUrRvrJ/6LauJrtvgx/yUrRvrJ/6LagDjrr/AI+pv99v51FUt1/x9Tf77fzqKgAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooARqKGooAWiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigArtvgx/yUrRvrJ/6LauJrtvgx/yUrRvrJ/6LagDjrr/j6m/32/nUVS3X/H1N/vt/OoqACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigBGooaigBaKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACu2+DH/JStH+sn/otq4mui+H2vweF/F9hqlyGaCAuWC9eUI/rQBhXJ/wBJmz/fb+dRU+VxJNI4BAdiwB7ZNMoAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKAEaihqKAFooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKCM0UUAKST169aSiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooARqKKKAP//Z';
const LOGO_PLATINUM_SVG=`
<svg class="logo-mark" viewBox="0 0 454 280" role="img" aria-label="PLATINUM">
  <g class="ink">
    <!-- filete vertical que parte el monograma -->
    <rect x="224" y="10" width="5" height="260"/>
    <!-- P (serif tipo Didone: asta recta, ojal arriba, patines marcados) -->
    <rect x="100" y="26"  width="70" height="14"/>
    <rect x="94"  y="240" width="82" height="14"/>
    <rect x="120" y="26"  width="30" height="228"/>
    <path d="M150 40h26a45 45 0 0 1 0 90h-26z"/>
    <!-- H (el travesaño queda detrás de la placa, igual que en el logo original) -->
    <rect x="240" y="26"  width="68" height="14"/>
    <rect x="332" y="26"  width="68" height="14"/>
    <rect x="240" y="240" width="68" height="14"/>
    <rect x="332" y="240" width="68" height="14"/>
    <rect x="260" y="26"  width="28" height="228"/>
    <rect x="352" y="26"  width="28" height="228"/>
    <rect x="288" y="128" width="64" height="24"/>
  </g>
  <!-- placa PLATINUM cruzando el monograma, como en el logo original -->
  <rect class="bar" x="52" y="126" width="350" height="50"/>
  <text class="bar-txt" x="227" y="161" text-anchor="middle"
        font-family="Montserrat,Segoe UI,Arial,sans-serif" font-size="31" font-weight="600" letter-spacing="8">PLATINUM</text>
</svg>`;
function logoEmpresa(codigo=EMPRESA_ACTIVA){
  return codigo==='JIRE'?LOGO_JIRE:LOGO_PLATINUM_IMG;
}
function razonSocialEmpresa(codigo=EMPRESA_ACTIVA){
  const base=EMPRESAS[codigo]||EMPRESAS.PLATINUM;
  return (CFGEMP['empresa_'+codigo]||{}).razon||base.nombre;
}
function pintarLogo(codigo=EMPRESA_ACTIVA){
  const el=$('sb-logo'); if(!el)return;
  const jire=codigo==='JIRE';
  el.innerHTML=jire
    ? `<img class="logo-img" src="${LOGO_JIRE}" alt="Grupo Comercial JIRE">`
    : (LOGO_PLATINUM_IMG?`<img class="logo-img" src="${LOGO_PLATINUM_IMG}" alt="PLATINUM">`:LOGO_PLATINUM_SVG);
  const nombre=$('sb-company');if(nombre)nombre.textContent=razonSocialEmpresa(codigo);
}

/* ============================================================
   v36 · ESQUELETOS DE CARGA (en lugar de spinners genéricos)
   ============================================================ */
function skeletonRows(n=6,cols='26px 1.6fr 1.6fr .8fr',nota=''){
  const anchos=['70%','92%','55%','80%','64%','88%'];
  let h=nota?`<div class="skel-note"><span class="spin" style="border-color:rgba(127,127,127,.35);border-top-color:var(--navy)"></span>${esc(nota)}</div>`:'';
  for(let i=0;i<n;i++){
    h+=`<div class="skel-row" style="grid-template-columns:${cols}">`+
      cols.split(' ').map((_,c)=>`<div class="skel" style="width:${anchos[(i+c)%anchos.length]};height:${c===0?'13px':'12px'}"></div>`).join('')+
      `</div>`;
  }
  return h;
}
function skeletonTabla(el,filas=8,cols=9,nota='Cargando...'){
  const t=$(el); if(!t)return;
  t.innerHTML=`<tr><td colspan="${cols}" style="padding:0">${skeletonRows(filas,new Array(cols).fill('1fr').join(' '),nota)}</td></tr>`;
}

