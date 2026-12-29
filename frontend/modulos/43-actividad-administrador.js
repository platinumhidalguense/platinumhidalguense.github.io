/* Ubicación efímera, no grabación. No escucha input/keydown ni lee valores.
   Las identidades y el permiso de ver otras sesiones se resuelven en la base. */
(function(root){
 'use strict';
 const fields=Object.freeze({'f-nombres':'NOMBRE','f-primer_apellido':'NOMBRE','f-segundo_apellido':'NOMBRE','f-contratista':'CONTRATISTA','f-id_cuadrilla':'CUADRILLA','f-no_trab':'NUMERO','f-puesto':'PUESTO','f-fecha_alta':'INGRESO','f-fecha_reingreso':'INGRESO','f-fecha_baja':'BAJA','f-periodo_pago':'PERIODO','f-sd':'SD','f-sdi':'SDI','f-sal_semanal':'SUELDO','f-curp':'CURP','f-rfc':'RFC','f-nss':'NSS','f-telefono':'TELEFONO','f-correo':'CORREO','f-direccion':'DOMICILIO','f-beneficiario':'BENEFICIARIO','f-cuenta':'CUENTA','f-clabe':'CUENTA','f-banco':'BANCO',q:'BUSQUEDA','vp-q':'BUSQUEDA','vp-sem':'SEMANA','f-estatus':'FILTRO','flt-contratista':'FILTRO','flt-puesto':'FILTRO','f-semana':'FILTRO','f-periodo':'FILTRO'});
 const columns=['NOMBRE','ESTATUS','CONTRATISTA','INGRESO','BAJA','ACUSES'];
 const extraFields=Object.freeze({'ds-monto':'IMPORTE','ds-mensual':'IMPORTE','ds-credito':'CREDITO','cn-numero':'CREDITO','ds-tipo':'TIPO','ds-mod':'TIPO','inc-sem':'SEMANA','inc-q':'BUSQUEDA','inc-ya-q':'BUSQUEDA','cr-sem':'SEMANA','cr-d1':'FECHA','cr-d2':'FECHA','c-nombre':'NOMBRE','c-estatus':'ESTATUS','c-tipo':'TIPO','c-importe':'IMPORTE','c-num_cheque':'NUMERO','c-consecutivo':'NUMERO','pr-fecha':'FECHA','pr-noi':'IMPORTE','pr-isr-noi':'ISR','pr-despido':'TIPO'});
 const names=Object.freeze({NINGUNO:'Sin campo seleccionado',NOMBRE:'Nombre completo',ESTATUS:'Estatus',CONTRATISTA:'Contratista',INGRESO:'Ingreso / reingreso',BAJA:'Fecha de baja',ACUSES:'Acuses IMSS',PUESTO:'Puesto',CUADRILLA:'Cuadrilla',NUMERO:'Número',PERIODO:'Periodo',SD:'Salario diario',SDI:'Salario integrado',SUELDO:'Sueldo',CURP:'CURP',RFC:'RFC',NSS:'NSS',TELEFONO:'Teléfono',CORREO:'Correo',DOMICILIO:'Domicilio',BENEFICIARIO:'Beneficiario',DOCUMENTOS:'Documentos',CUENTA:'Cuenta',BANCO:'Banco',BUSQUEDA:'Buscador',SEMANA:'Semana',FILTRO:'Filtro',INICIO:'Inicio',TRABAJADORES:'Trabajadores',CHEQUES:'Cheques',PAGOS:'Pagos',VACACIONES:'Vacaciones',ACTAS:'Actas',NOM035:'NOM-035',PAPELES:'Papeles',ANUALES:'Prestaciones anuales',CONTROL:'Centro de control',PROYECCION:'Proyección',MOVIMIENTOS:'Movimientos',INCIDENCIAS:'Incidencias',ASISTENCIA:'Asistencia',CUADRILLAS:'Cuadrillas',CFDI:'CFDI',CREDITOS:'Créditos',REPORTES:'Reportes',ADMINISTRACION:'Administración',OTRO:'Otra herramienta',LISTA:'Lista',FICHA:'Ficha',REGISTRO:'Registro / edición',MODULO:'Herramienta'});
 const views={trab:'TRABAJADORES',chq:'CHEQUES',pagos:'PAGOS',audit:'PAGOS',vac:'VACACIONES',actas:'ACTAS',nom:'NOM035',papeles:'PAPELES',anual:'ANUALES',conciliador:'PAGOS'};
 const routes={PLATINUM_RECIBOS_IA:'DOCUMENTOS',PLATINUM_PAGOS_SABADO:'PAGOS',PLATINUM_FLOWS:'CONTROL',PLATINUM_RRHH:'CONTROL',openDetail:'TRABAJADORES',openForm:'TRABAJADORES',openControlEmpresarial:'CONTROL',openProyeccion:'PROYECCION',openProyContratista:'PROYECCION',openMovimientos:'MOVIMIENTOS',openIncidencias:'INCIDENCIAS',openAsistencia:'ASISTENCIA',openCuadrillas:'CUADRILLAS',openImportPago:'PAGOS',openControlPagos:'PAGOS',openPdfImport:'DOCUMENTOS',openCfdiImport:'CFDI',openAvisosInfonavit:'CREDITOS',openCalendarioRet:'CREDITOS',openDashboard:'REPORTES',openPersonalHistorico:'REPORTES',openPlantillaFecha:'REPORTES',openContratistas:'ADMINISTRACION',openHistorial:'ADMINISTRACION',openBitacoraNomina:'ADMINISTRACION',openIA:'OTRO',
  // Herramienta sin entrada propia: se informa el módulo del menú donde está.
  'menu:inicio':'CONTROL','menu:empleados':'TRABAJADORES','menu:expediente':'DOCUMENTOS','menu:asistencia':'ASISTENCIA','menu:nomina':'PROYECCION','menu:seguridad':'MOVIMIENTOS','menu:pagos':'PAGOS','menu:contratistas':'CUADRILLAS','menu:reportes':'REPORTES','menu:sistema':'ADMINISTRACION'};
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)?x:null;
 function targetOf(target){
  if(!target||target.type==='password'||target.closest?.('[data-actividad-panel]'))return{campo:'NINGUNO',trabajador_id:null};
  const row=target.closest?.('.trab-table tbody tr'),cell=target.closest?.('td');
  if(row){const id=uuid(row.dataset?.padronTrabajador||(row.getAttribute('onclick')||'').match(/openDetail\('([^']+)'\)/)?.[1]);return{campo:cell?.dataset?.activityField||columns[cell?.cellIndex]||'NINGUNO',trabajador_id:id};}
  return{campo:fields[target.id]||extraFields[target.id]||(target.type==='checkbox'&&target.closest?.('#worker-form-body')?'DOCUMENTOS':'NINGUNO'),trabajador_id:null};
 }
 function snapshot(ctx,dom,point,lastInteraction,now,route){
  const main=ctx.nav==='trabajadores',form=main?dom.getElementById('worker-form-body'):null,detail=main?dom.getElementById('worker-overview'):null,dialogs=main?dom.getElementById('modals'):null;
  const modalOpen=!!dialogs?.childElementCount,target=point&&point.isConnected!==false?targetOf(point):{campo:'NINGUNO',trabajador_id:null};
  const obra=main?uuid(ctx.obra?.id):null;
  const worker=obra?uuid(form?.dataset?.workerId)||uuid(detail?.dataset?.activityWorker)||(!modalOpen?target.trabajador_id:null):null;
  const module=!main?'INICIO':form||detail?'TRABAJADORES':modalOpen?(routes[route]||'OTRO'):(views[ctx.view]||'OTRO');
  return{empresa:ctx.empresa||null,obra_id:obra,trabajador_id:worker,modulo:module,seccion:!main?'INICIO':form?'REGISTRO':detail?'FICHA':modalOpen?'MODULO':'LISTA',campo:target.campo,paso:form&&[1,2,3].includes(Number(form.dataset.step))?Number(form.dataset.step):null,estado:dom.visibilityState==='hidden'?'OTRA_PESTANA':now-lastInteraction>=120000?'INACTIVO':'ACTIVO'};
 }
 function createReporter(o){
  const later=o.setTimer||setTimeout,cancel=o.clearTimer||clearTimeout,now=o.now||Date.now;
  let timer=null,hora=0,running=null,dirty=false,closed=false,lastAttempt=-Infinity,lastSuccess=-Infinity,lastKey='';
  // Pasar el ratón por la lista puede esperar varios segundos; un clic o un cambio de campo adelanta el envío pendiente.
  function request(espera){if(closed)return;dirty=true;if(running)return;
   const cuando=Math.max(now(),lastAttempt+(typeof espera==='number'?espera:o.minInterval??900));
   if(timer!==null){if(cuando>=hora)return;cancel(timer);}
   hora=cuando;timer=later(drain,cuando-now());}
  async function drain(){timer=null;if(closed||running||!dirty)return;dirty=false;const data=o.sample(),key=JSON.stringify(data);if(key===lastKey&&now()-lastSuccess<20000)return;
   lastAttempt=now();running=(async()=>{try{await o.send(data);if(!closed){lastSuccess=now();lastKey=key;o.status?.(true);}}catch(e){if(!closed)o.status?.(false,e);}finally{running=null;if(dirty&&!closed)request();}})();await running;
  }
  return{request,async stop(){closed=true;dirty=false;if(timer!==null)cancel(timer);if(running)await running;},inspect:()=>({running:!!running,closed,dirty})};
 }
 let cfg=null,live=null,serial=0;
 const esc=x=>cfg.esc(x??''),label=x=>names[x]||({IMPORTE:'Importe',CREDITO:'Número de crédito',FECHA:'Fecha',TIPO:'Tipo de movimiento',ISR:'ISR'})[x]||'Sin dato',doc=()=>cfg.document;
 const button=(text,call)=>`<button type="button" class="btn" onclick="PLATINUM_ACTIVIDAD.${call}">${text}</button>`;
 async function rpc(action,data={}){const r=await cfg.context().sb.rpc('control_actividad',{p_accion:action,p_datos:data});if(r.error){const e=Error(typeof textoError==='function'?textoError(r.error):r.error.message);e.code=r.error.code;throw e;}if(!r.data)throw Error('Respuesta incompleta');return r.data;}
 function clearMarker(){doc().querySelectorAll('.act-live-target').forEach(e=>{e.classList.remove('act-live-target');e.removeAttribute('data-activity-user');});}
 function highlight(s){clearMarker();if(!s.open||s.failed||!s.connected||!s.follow)return;const r=s.rows.find(x=>x.sesion_id===s.follow);if(!r||r.estado!=='ACTIVO'||r.obra_id!==cfg.context().obra?.id||r.seccion!=='LISTA')return;
  if(!uuid(r.trabajador_id))return;
  const row=Array.from(doc().querySelectorAll('.trab-table tbody tr')).find(e=>e.dataset?.padronTrabajador===r.trabajador_id||(e.getAttribute('onclick')||'')===`openDetail('${r.trabajador_id}')`);
  const cell=row?.dataset?.padronTrabajador?Array.from(row.cells||[]).find(c=>c.dataset.activityField===r.campo):row?.cells?.[columns.indexOf(r.campo)];
  if(cell){cell.classList.add('act-live-target');cell.setAttribute('data-activity-user',r.usuario);}
 }
 function render(s){const box=doc().getElementById('act-live-body');if(!box||!s.open)return;
  const selected=s.rows.find(r=>r.sesion_id===s.follow),others=s.rows.filter(r=>r.sesion_id!==s.sid),users=new Set(others.map(r=>r.user_id)).size;
  box.innerHTML=`<p class="fhint">${users} usuario(s) · ${others.length} pestaña(s). ${s.connected?'Conectado en vivo.':'Conexión en vivo no confirmada; consulta periódica.'}</p>${s.failed?'<p role="alert">No se pudo verificar la actividad. Los datos anteriores no confirman que el usuario siga conectado.</p>':''}<div class="act-live-list">${others.length?others.map((r,i)=>`<button type="button" class="act-live-user ${r.sesion_id===s.follow?'act-selected':''}" onclick="PLATINUM_ACTIVIDAD.seguir('${r.sesion_id}')"><b>${esc(r.usuario)}</b><small>${esc(r.obra||r.empresa||'Selección de empresa')} · ${esc(label(r.modulo))}</small><small>${esc(r.estado==='ACTIVO'?'Activo':r.estado==='INACTIVO'?'Sin interacción reciente':'En otra pestaña')} · ${esc(label(r.campo))}</small></button>`).join(''):'<p>No hay otras sesiones recientes. Las otras computadoras deben cargar esta versión.</p>'}</div>${selected?`<section class="act-live-detail"><h3>Siguiendo a ${esc(selected.usuario)}</h3><p>${esc(selected.email)}</p><p><b>${esc(selected.obra||selected.empresa||'Inicio')}</b><br>${esc(label(selected.modulo))} → ${esc(label(selected.seccion))}${selected.paso?' · paso '+selected.paso:''}</p><p>${selected.trabajador?'#'+esc(selected.numero)+' '+esc(selected.trabajador)+'<br><small>'+esc(selected.puesto||'')+'</small>':'Sin trabajador seleccionado'}</p><div class="act-live-field"><small>Campo / celda señalada</small><strong>${esc(label(selected.campo))}</strong></div><div class="act-live-grid">${columns.map(k=>`<span class="${k===selected.campo?'act-active-cell':''}">${esc(label(k))}</span>`).join('')}</div><small>Última señal: ${esc(new Date(selected.actualizado_en).toLocaleTimeString('es-MX'))}. Indica ubicación, no prueba que haya guardado cambios.</small><div class="toolbar">${selected.obra_id?button('Ir a su centro / ficha','ir()'):''}${button('Dejar de seguir','dejar()')}</div></section>`:s.follow?'<p>La sesión dejó de estar disponible. No se sigue mostrando su última celda como si estuviera activa.</p>':'<p>Selecciona una pestaña para seguir su módulo y campo activo.</p>'}<details><summary>Privacidad y alcance</summary><p class="fhint">Sólo el administrador ve otras sesiones. No se transmiten valores de campos, contraseñas, teclas, documentos ni capturas de pantalla. La ubicación se elimina al salir o caduca; no es un historial de navegación. Este visor no controla equipos ni aplica cambios remotos.</p></details>`;
  highlight(s);
 }
 async function list(s){if(live!==s||!s.admin||!s.open)return;if(s.reading){s.readAgain=true;return;}s.reading=true;try{const r=await rpc('LISTAR');if(live!==s||!s.open)return;if(r.admin!==true||!Array.isArray(r.sesiones))throw Error('Respuesta de actividad incompleta');s.rows=r.sesiones;s.failed=false;render(s);}catch(e){if(live!==s)return;s.failed=true;if(e.code==='42501'){s.admin=false;s.rows=[];s.follow=null;s.open=false;const panel=doc().getElementById('act-live-panel');if(panel)panel.hidden=true;const body=doc().getElementById('act-live-body');if(body)body.innerHTML='';const btn=doc().getElementById('act-live-open');if(btn)btn.hidden=true;clearMarker();}else render(s);}finally{s.reading=false;if(s.readAgain){s.readAgain=false;refreshList(s);}}}
 function refreshList(s){if(!s.open||s.listTimer)return;s.listTimer=cfg.window.setTimeout(()=>{s.listTimer=null;list(s);},350);}
 function styles(){if(doc().getElementById('act-live-style'))return;const style=doc().createElement('style');style.id='act-live-style';style.textContent='.act-live-panel{position:fixed;right:12px;top:70px;bottom:12px;width:min(420px,calc(100vw - 24px));z-index:115;background:var(--card,#fff);color:var(--txt,#152238);border:1px solid var(--border,#b9c6d4);border-radius:14px;box-shadow:0 12px 48px #0004;display:flex;flex-direction:column}.act-live-panel[hidden]{display:none}.act-live-head{display:flex;align-items:center;gap:8px;padding:14px;border-bottom:1px solid var(--border,#b9c6d4)}.act-live-head h2{font-size:16px;flex:1;margin:0}.act-live-body{overflow:auto;padding:14px;font-size:13px}.act-live-list{max-height:30vh;overflow:auto;display:grid;gap:7px}.act-live-user{text-align:left;display:grid;gap:4px;background:var(--bg,#f4f7fa);color:inherit;border:1px solid var(--border,#b9c6d4);padding:10px;border-radius:9px;cursor:pointer}.act-live-user small{font-size:11px;color:var(--mut,#526377)}.act-selected{border:2px solid #8064d9}.act-live-detail{margin-top:14px;line-height:1.65}.act-live-field{border-left:4px solid #8064d9;padding:9px 12px;background:#8064d914;display:grid}.act-live-field strong{font-size:17px}.act-live-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:12px 0}.act-live-grid span{border:1px solid var(--border,#b9c6d4);padding:8px;font-size:10px}.act-live-grid .act-active-cell{box-shadow:inset 0 0 0 2px #8064d9;background:#8064d920}.act-live-target{box-shadow:inset 0 0 0 3px #8064d9!important;position:relative}.act-live-target:after{content:attr(data-activity-user);position:absolute;right:3px;bottom:1px;font-size:9px;background:#674bc2;color:white;padding:0 3px;max-width:90%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}';doc().head.appendChild(style);}
 async function start(){await stop();const id=++serial,c=cfg.context();if(!c.user?.id)return;const permission=await rpc('PERMISOS').catch(()=>null);if(id!==serial||!permission)return;
  const s={sid:cfg.window.crypto.randomUUID(),uid:c.user.id,admin:permission.admin===true,rows:[],follow:null,open:false,connected:false,failed:false,reading:false,point:null,route:null,lastInteraction:Date.now(),cleanups:[]};live=s;styles();
  const btn=doc().getElementById('act-live-open');if(btn)btn.hidden=!s.admin;const notice=doc().getElementById('act-live-notice');if(notice){notice.hidden=false;notice.title='Se comparte con administración el módulo y campo activo, nunca los valores escritos. Sólo actividad dentro de PLATINUM.';}
  s.reporter=createReporter({sample:()=>snapshot(cfg.context(),doc(),s.point,s.lastInteraction,Date.now(),s.route),send:data=>rpc('PULSO',{sesion_id:s.sid,...data}),status:ok=>{if(live===s&&notice)notice.title=ok?'Ubicación de módulo y campo compartida con administración. No se comparten valores.':'No se pudo actualizar la ubicación de esta pestaña.';}});
  const interaction=e=>{if(e.target?.closest?.('[data-actividad-panel]'))return;s.lastInteraction=Date.now();s.point=e.target;if(e.type==='click'){const code=e.target?.closest?.('[onclick]')?.getAttribute('onclick')||'',route=Object.keys(routes).find(k=>code.includes(k+'(')||code.includes('sbGo('+k)||code.includes(k+'.'));const menu=e.target?.closest?.('[data-nav-module] [data-nav-label]')?.closest('[data-nav-module]')?.dataset.navModule;if(route)s.route=route;else if(menu)s.route='menu:'+menu;else if(/open\w*\(|\.abrir\(/.test(code))s.route=null;}s.reporter.request(e.type==='pointerover'?5000:undefined);};
  for(const type of ['focusin','pointerover','click']){doc().addEventListener(type,interaction,true);s.cleanups.push(()=>doc().removeEventListener(type,interaction,true));}
  const visibility=()=>s.reporter.request();doc().addEventListener('visibilitychange',visibility);s.cleanups.push(()=>doc().removeEventListener('visibilitychange',visibility));
  const observer=new cfg.window.MutationObserver(records=>{if(records.some(r=>!r.target?.closest?.('[data-actividad-panel]')&&r.target?.id!=='rt-status')){s.reporter.request();if(s.open)highlight(s);}});observer.observe(doc().getElementById('scr-app'),{childList:true,subtree:true,attributes:true,attributeFilter:['data-nav','data-step','data-worker-id']});observer.observe(doc().getElementById('modals'),{childList:true,subtree:true,attributes:true,attributeFilter:['data-step']});s.cleanups.push(()=>observer.disconnect());
  s.heartbeat=cfg.window.setInterval(()=>{s.reporter.request();if(s.open)list(s);},20000);
  const leaving=()=>{stop();};cfg.window.addEventListener('pagehide',leaving);s.cleanups.push(()=>cfg.window.removeEventListener('pagehide',leaving));
  if(s.admin){s.channel=c.sb.channel('platinum-admin-actividad-'+s.sid).on('postgres_changes',{event:'*',schema:'public',table:'control_actividad_actual'},()=>refreshList(s)).subscribe(status=>{if(live!==s)return;s.connected=status==='SUBSCRIBED';if(s.open){render(s);refreshList(s);}});}
  s.reporter.request();
 }
 async function stop(){serial++;const s=live;live=null;const panel=doc().getElementById('act-live-panel'),body=doc().getElementById('act-live-body'),btn=doc().getElementById('act-live-open');if(panel)panel.hidden=true;if(body)body.innerHTML='';if(btn)btn.hidden=true;if(!s)return;s.cleanups.forEach(f=>f());cfg.window.clearInterval(s.heartbeat);if(s.listTimer)cfg.window.clearTimeout(s.listTimer);clearMarker();await s.reporter?.stop();if(s.channel)await cfg.context().sb.removeChannel(s.channel).catch(()=>{});await rpc('SALIR',{sesion_id:s.sid}).catch(()=>{});}
 async function abrir(){const s=live;if(!s?.admin){cfg.toast('Sólo el administrador puede ver otras sesiones.','err');return;}s.open=true;doc().getElementById('act-live-panel').hidden=false;render(s);await list(s);}
 function cerrar(){if(!live)return;live.open=false;doc().getElementById('act-live-panel').hidden=true;clearMarker();}
 function seguir(id){const s=live;if(!s?.admin||!s.rows.some(r=>r.sesion_id===id))return;s.follow=id;render(s);}
 function dejar(){if(live){live.follow=null;render(live);}}
 async function ir(){const s=live,r=s?.rows.find(x=>x.sesion_id===s.follow);if(!s?.admin||!r?.obra_id)return;if(doc().getElementById('modals')?.childElementCount){cfg.toast('Cierra tu ficha o captura antes de cambiar de centro.','err');return;}await cfg.navigate(r);highlight(s);}
 const guard=f=>(...a)=>{try{const r=f(...a);return r?.catch?r.catch(e=>cfg.toast(e.message,'err')):r;}catch(e){cfg.toast(e.message,'err');}};
 root.PLATINUM_ACTIVIDAD=Object.freeze({configure:x=>cfg=x,createReporter,snapshot,targetOf,fields,columns,...Object.fromEntries(Object.entries({start,stop,abrir,cerrar,seguir,dejar,ir}).map(([k,f])=>[k,guard(f)]))});
})(window);
window.PLATINUM_ACTIVIDAD.configure({document,window,esc,toast,context:()=>({sb,user:USER,obra:OBRA,view:VIEW,nav:NAV_STEP,empresa:NAV_STEP==='trabajadores'&&OBRA?empresaDeObra(OBRA):EMPRESA_ACTIVA}),navigate:async r=>{if(OBRA?.id!==r.obra_id)await selectObra(r.obra_id);else setView('trab');if(OBRA?.id===r.obra_id&&r.trabajador_id)openDetail(r.trabajador_id);}});
/* ---------- USUARIOS Y PERMISOS ----------
   El administrador ve quién puede entrar y decide qué puede hacer y en qué centros. La base aplica los permisos al
   momento y sólo acepta estos cambios de la cuenta administradora. La cuenta de acceso (correo y contraseña) se crea
   aparte, en el servidor; al crearse aparece aquí sin permisos hasta que se le asignan. */
(function(){
 'use strict';
 const ROLES={
  ADMIN:['Administrador','Ve y hace todo: usuarios, valores fiscales, centros y papelera.'],
  CONTADOR:['Contabilidad','Captura y revisa nómina, pagos e impuestos.'],
  CAPTURISTA:['Captura','Registra personal, asistencia, documentos y cheques de sus centros.'],
  CONSULTA:['Sólo consulta','Ve la información y descarga reportes. No guarda cambios.']};
 let filas=[],turno=0;
 const empresas=()=>Object.values(EMPRESAS),nombreCentro=id=>OBRAS.find(o=>o.id===id)?.nombre||'centro no disponible';
 function acceso(u){
  if(u.solo_contratos)return 'Sólo el portal de contratos';
  if(u.full_access)return 'Todos los centros, con sueldos internos';
  if(!u.empresas_permitidas?.length)return 'Sin centros asignados: no ve nada';
  const e=u.empresas_permitidas.map(c=>EMPRESAS[c]?.corto||c).join(' y ');
  return u.obras_permitidas?.length?`${u.obras_permitidas.length} centro(s) de ${e}: ${u.obras_permitidas.map(nombreCentro).join(', ')}`:`Todos los centros de ${e}`;
 }
 function permisos(u){
  if(u.solo_contratos)return 'Leer y descargar contratos';
  return u.full_access||u.puede_escribir?'Captura y guarda'+(u.full_access||u.puede_eliminar?'; puede eliminar':'; no puede eliminar'):'Sólo ve';
 }
 async function abrir(){
  if(!esAdmin()){toast('Sólo el administrador puede ver los usuarios.','err');return;}
  modal(`<div class="m-head"><h2>Usuarios y permisos</h2><button class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
   <div class="m-body"><p class="fhint" style="font-size:13px">Lo que cambies aquí se aplica de inmediato en el servidor. Si la persona tiene el sistema abierto, debe volver a entrar para ver su menú actualizado.</p>
   <div id="us-lista" role="status"><p>Leyendo usuarios…</p></div></div>
   <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  await leer();
 }
 async function leer(){
  const t=++turno,caja=$('us-lista');if(!caja)return;
  const [{data,error},bit]=await Promise.all([sb.from('app_usuarios').select('*').order('nombre'),
   sb.from('control_usuarios_bitacora').select('creado_en,actor_email,usuario_email,cambios').order('creado_en',{ascending:false}).limit(15)]);
  if(t!==turno||$('us-lista')!==caja)return;
  if(error){caja.innerHTML=`<div class="empty" role="alert">No se pudo leer la lista de usuarios: ${esc(typeof textoError==='function'?textoError(error):error.message)}<br><button class="btn" style="margin-top:10px" onclick="PLATINUM_USUARIOS.leer()">Reintentar</button></div>`;return;}
  filas=data||[];
  const orden=[...filas].sort((a,b)=>Number(b.activo)-Number(a.activo)||Object.keys(ROLES).indexOf(a.rol)-Object.keys(ROLES).indexOf(b.rol)||String(a.nombre).localeCompare(b.nombre));
  caja.innerHTML=orden.map(u=>`<section class="us-fila" data-usuario="${esc(u.user_id)}"><div><b>${esc(u.nombre||u.email.split('@')[0])}</b>${u.user_id===USER.id?' <small>(tú)</small>':''}<br><small>${esc(u.email)}</small></div>
    <div><span class="badge ${u.activo?'ACTIVO':'BAJA'}">${u.activo?'Puede entrar':'Sin acceso'}</span> <b>${esc(ROLES[u.rol]?.[0]||u.rol)}</b><br><small>${esc(acceso(u))}. ${esc(permisos(u))}.</small></div>
    <button class="btn" type="button" onclick="PLATINUM_USUARIOS.editar('${esc(u.user_id)}')" aria-label="Cambiar permisos de ${esc(u.nombre||u.email)}">Cambiar permisos</button></section>`).join('')
   +(bit?.data?.length?`<details class="us-bitacora"><summary>Últimos cambios de permisos</summary><ul>${bit.data.map(b=>`<li><b>${esc(new Date(b.creado_en).toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'short',timeStyle:'short'}))}</b> · ${esc(b.actor_email||'servidor')} cambió a ${esc(b.usuario_email)}: ${esc(textoCambios(b.cambios))}</li>`).join('')}</ul></details>`:'')
   +'<p class="fhint" style="font-size:13px;margin-top:12px">Para una persona nueva, primero se crea su cuenta de acceso en el servidor; después aparece en esta lista, sin centros, para asignarle permisos.</p>';
 }
 const CAMPO={nombre:'nombre',rol:'tipo de usuario',activo:'acceso',full_access:'acceso total',empresas_permitidas:'empresas',obras_permitidas:'centros',puede_escribir:'captura',puede_eliminar:'eliminar',solo_contratos:'sólo contratos'};
 function valorTexto(k,v){
  if(typeof v==='boolean')return k==='activo'?(v?'puede entrar':'sin acceso'):v?'sí':'no';
  if(k==='rol')return ROLES[v]?.[0]||v;
  if(Array.isArray(v))return v.length?v.map(x=>k==='obras_permitidas'?nombreCentro(x):EMPRESAS[x]?.corto||x).join(', '):k==='obras_permitidas'?'todos':'ninguna';
  return String(v??'—');
 }
 function textoCambios(c){return Object.entries(c||{}).map(([k,v])=>`${CAMPO[k]||k}: ${valorTexto(k,v?.antes)} → ${valorTexto(k,v?.despues)}`).join('; ');}
 function editar(id){
  const u=filas.find(x=>x.user_id===id);if(!u||!esAdmin())return;
  const yo=u.user_id===USER.id,marca=(k,v)=>(u[k]||[]).includes(v)?'checked':'';
  modal2(`<div class="m-head"><h2>Permisos de ${esc(u.nombre||u.email)}</h2><button class="x" onclick="closeModal2()" aria-label="Cerrar">×</button></div>
   <div class="m-body" id="us-form" data-id="${esc(id)}">
    <label for="us-nombre">Nombre</label><input id="us-nombre" value="${esc(u.nombre||'')}" maxlength="80">
    ${u.solo_contratos?`<p class="aviso-cuenta">Esta cuenta sólo entra al portal de contratos. Aquí puedes quitarle o devolverle el acceso.</p>`:''}
    <label class="us-op" style="margin-top:14px"><input type="checkbox" id="us-activo" ${u.activo?'checked':''} ${yo?'disabled':''}><span><b>Puede entrar al sistema</b><small>${yo?'No puedes quitarte el acceso a ti mismo.':'Al quitarlo deja de ver y guardar de inmediato. Lo que registró se conserva.'}</small></span></label>
    <div ${u.solo_contratos?'hidden':''}>
     <h3 class="sect">Tipo de usuario</h3>
     ${Object.entries(ROLES).map(([k,[n,d]])=>`<label class="us-op"><input type="radio" name="us-rol" value="${k}" ${u.rol===k?'checked':''} ${yo?'disabled':''}><span><b>${n}</b><small>${d}</small></span></label>`).join('')}
     ${yo?'<p class="fhint">Para cambiar tu propio tipo de usuario pídeselo a otra cuenta administradora.</p>':''}
     <h3 class="sect">Qué puede ver</h3>
     <label class="us-op" id="us-total-caja"><input type="checkbox" id="us-total" ${u.full_access?'checked':''} ${yo?'disabled':''}><span><b>Acceso total</b><small>Todos los centros, incluidos los sueldos internos, y puede guardar y eliminar.</small></span></label>
     <div id="us-centros">${empresas().map(e=>`<fieldset class="us-empresa"><legend><label class="us-op"><input type="checkbox" data-empresa="${e.codigo}" ${marca('empresas_permitidas',e.codigo)}><span><b>${esc(e.nombre)}</b></span></label></legend>
      <div class="us-obras">${OBRAS.filter(o=>empresaDeObra(o)===e.codigo).map(o=>`<label class="us-op"><input type="checkbox" data-obra="${o.id}" data-de="${e.codigo}" ${marca('obras_permitidas',o.id)}><span>${esc(o.nombre)}</span></label>`).join('')||'<small>Sin centros</small>'}</div></fieldset>`).join('')}
      <p class="fhint" style="font-size:13px">Marca la empresa para que entre a ella. Si no marcas ningún centro, ve todos los de esa empresa, también los que se agreguen después.</p></div>
     <div id="us-acciones"><h3 class="sect">Qué puede hacer</h3>
      <label class="us-op"><input type="checkbox" id="us-escribir" ${u.puede_escribir?'checked':''}><span><b>Capturar y guardar cambios</b></span></label>
      <label class="us-op"><input type="checkbox" id="us-eliminar" ${u.puede_eliminar?'checked':''}><span><b>Eliminar registros</b><small>Descuentos, incidencias y otras capturas. La papelera de trabajadores es sólo del administrador.</small></span></label></div>
    </div>
    <p id="us-error" role="alert" style="color:var(--red)"></p>
   </div>
   <div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" onclick="unaVez(this,PLATINUM_USUARIOS.guardar)">Guardar permisos</button></div>`,'md');
  $('us-form').addEventListener('change',ajustar);ajustar();
 }
 const rolElegido=u=>document.querySelector('input[name="us-rol"]:checked')?.value||u.rol;
 function ajustar(e){
  const u=filas.find(x=>x.user_id===$('us-form')?.dataset.id);if(!u)return;
  const rol=rolElegido(u),total=$('us-total'),t=e?.target;
  if(t?.name==='us-rol'){
   if(rol==='ADMIN')total.checked=true;else if(rol!=='CONTADOR')total.checked=false;
   $('us-escribir').checked=rol!=='CONSULTA';if(rol==='CONSULTA')$('us-eliminar').checked=false;
  }
  // Marcar un centro marca su empresa; quitar la empresa quita sus centros.
  if(t?.dataset.obra&&t.checked)document.querySelector(`[data-empresa="${t.dataset.de}"]`).checked=true;
  if(t?.dataset.empresa&&!t.checked)for(const o of document.querySelectorAll(`[data-de="${t.dataset.empresa}"]`))o.checked=false;
  total.disabled=u.user_id===USER.id||rol==='ADMIN';
  $('us-total-caja').hidden=!['ADMIN','CONTADOR'].includes(rol)&&!total.checked;
  $('us-centros').hidden=total.checked;$('us-acciones').hidden=total.checked||rol==='CONSULTA';
 }
 async function guardar(){
  const u=filas.find(x=>x.user_id===$('us-form')?.dataset.id),error=m=>{$('us-error').textContent=m;};if(!u)return;
  const yo=u.user_id===USER.id,nuevo={nombre:$('us-nombre').value.trim(),activo:yo?u.activo:$('us-activo').checked};
  if(!nuevo.nombre)return error('Escribe el nombre de la persona.');
  if(!u.solo_contratos){
   const rol=yo?u.rol:rolElegido(u),total=yo?u.full_access:$('us-total').checked;
   Object.assign(nuevo,{rol,full_access:total,puede_escribir:total||rol!=='CONSULTA'&&$('us-escribir').checked,puede_eliminar:total||rol!=='CONSULTA'&&$('us-eliminar').checked});
   if(!total){
    nuevo.empresas_permitidas=[...document.querySelectorAll('#us-centros [data-empresa]:checked')].map(x=>x.dataset.empresa);
    // Una empresa con algunos centros y otra «completa» no se puede expresar: la lista de centros vale para todas.
    const obras=[...document.querySelectorAll('#us-centros [data-obra]:checked')],con=new Set(obras.map(x=>x.dataset.de));
    if(con.size&&con.size<nuevo.empresas_permitidas.length)return error('Elegiste centros en una empresa y ninguno en la otra. Marca también los centros que verá de la otra empresa, o quítala.');
    nuevo.obras_permitidas=obras.map(x=>x.dataset.obra);
    if(nuevo.activo&&!nuevo.empresas_permitidas.length)return error('Marca al menos una empresa, o quítale el acceso.');
   }
  }
  const igual=(a,b)=>JSON.stringify(Array.isArray(a)?[...a].sort():a)===JSON.stringify(Array.isArray(b)?[...b].sort():b);
  const cambios=Object.fromEntries(Object.entries(nuevo).filter(([k,v])=>!igual(v,u[k])));
  if(!Object.keys(cambios).length)return error('No cambiaste nada.');
  const texto=textoCambios(Object.fromEntries(Object.entries(cambios).map(([k,v])=>[k,{antes:u[k],despues:v}]))).replaceAll('; ','\n');
  if(!confirm(`¿Guardar los permisos de ${u.nombre||u.email}?\n\n${texto}`))return;
  markWrite();
  const form=$('us-form'),enviados=form._enviados||(form._enviados=[]),guardarSobre=v=>sb.from('app_usuarios').update(cambios).eq('user_id',u.user_id).eq('updated_at',v).select('user_id');
  let r=await guardarSobre(u.updated_at),yaEstaba=false;
  enviados.push(cambios);
  // Sin respuesta, o si la cuenta ya cambió, se relee antes de decir que fue otra persona: pudo ser este mismo cambio, que sí se guardó.
  if(r.error?sinRespuesta(r.error):!r.data?.length){
   const l=await sb.from('app_usuarios').select('*').eq('user_id',u.user_id).maybeSingle();
   if(l.error)return error(avisoDudoso('el cambio de permisos'));
   yaEstaba=!!l.data&&mismoDato(l.data,cambios);
   if(!yaEstaba&&l.data&&enviados.some(x=>Object.keys(nuevo).every(k=>mismoValor(l.data[k],k in x?x[k]:u[k]))))r=await guardarSobre(l.data.updated_at);
   else if(!yaEstaba&&r.error&&l.data?.updated_at===u.updated_at)return error('No se guardó porque se cortó la conexión. Vuelve a guardar.');
  }
  if(!yaEstaba&&r.error)return error(sinRespuesta(r.error)?avisoDudoso('el cambio de permisos'):'No se guardó: '+(typeof textoError==='function'?textoError(r.error):r.error.message));
  if(!yaEstaba&&!r.data?.length)return error('No se guardó: alguien cambió estos permisos mientras los tenías abiertos. Cierra y vuelve a abrir.');
  closeModal2();toast(yaEstaba?'Tu cambio ya había quedado guardado.':'Permisos guardados.','ok');await leer();
 }
 window.PLATINUM_USUARIOS=Object.freeze({abrir,leer,editar,guardar});
})();
