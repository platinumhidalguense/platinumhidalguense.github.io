/* Documentos de Drive (17/12/2026). Consulta en PLATINUM lo que la función de servidor «drive-lectura» encontró y leyó
   en la carpeta autorizada de Google Drive, siempre en SÓLO LECTURA: Drive es la fuente original y no se modifica.
   - El navegador nunca toca Drive ni guarda tokens: sólo llama RPC con permisos (drive_panel, drive_elementos_listar,
     drive_elemento_detalle, drive_operar) y, para administradores, pide a la función verificar o sincronizar.
   - Nada se carga completo: la lista es paginada en el servidor (50 por página, por ruta).
   - Cada dato leído muestra su procedencia (archivo y versión, página/sección, fragmento, coordenadas, método, lector,
     confianza y validación). Los datos faltantes o distintos de PLATINUM son PROPUESTAS: no cambian salarios, pagos,
     cuentas, incidencias, cierres, créditos ni estados legales; se corrigen por el flujo autorizado de cada módulo.
   - Las acciones (reintentar, revisar/descartar propuestas, elegir la ficha en un vínculo ambiguo) sólo cambian
     registros de PLATINUM y requieren permiso de escritura; pausar, reanudar, verificar y sincronizar, administrador. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??'');
 const e=v=>esc(v);
 const ESTADO={SIN_AUTORIZACION:['Falta autorización de lectura','PENDIENTE'],SIN_ACCESO:['Sin acceso a la carpeta','BAJA'],LISTA:['Lista para inventariar','ENTREGADO'],
  INVENTARIANDO:['Inventariando','ENTREGADO'],SINCRONIZADA:['Sincronizada','ACTIVO'],ERROR:['Con error','BAJA']};
 const LECTURA={PENDIENTE:'Pendiente',EN_COLA:'En cola',LEIDO:'Leído',NO_REQUIERE:'No requiere lectura',NO_LEIBLE:'No legible',REQUIERE_VLM:'Requiere lectura visual',
  ERROR:'Error de lectura',FUERA_DE_ALCANCE:'Fuera de alcance'};
 const SITUACION={VIGENTE:'Vigente',FUERA_DE_ARBOL:'Fuera de la carpeta',EN_PAPELERA:'En papelera de Drive',SIN_ACCESO:'Sin acceso'};
 const TIPO={CARPETA:'Carpeta',ARCHIVO:'Archivo',WORKSPACE:'Google Workspace',ACCESO_DIRECTO:'Acceso directo'};
 const AREA={NOMINA_CFDI:'Nómina y CFDI',PAGOS_CONCILIACION:'Pagos y conciliación',OBLIGACIONES_PATRONALES:'Obligaciones patronales',MOVIMIENTOS_PERSONAL:'Movimientos de personal (IDSE)',
  EXPEDIENTES_CONTRATOS:'Expedientes y contratos',OBRA_ADMINISTRACION:'Obra y administración',PENDIENTES:'Pendientes',SIN_LEER:'Sin leer'};
 const NIVEL={TRABAJADOR:'Trabajador',CENTRO:'Centro',OBRA:'Obra',RAZON_SOCIAL:'Razón social',REGISTRO_PATRONAL:'Registro patronal',OBLIGACION:'Obligación',PERIODO:'Periodo'};
 const PROPUESTA={DATO_FALTANTE:'Dato faltante en PLATINUM',DISCREPANCIA:'Discrepancia con PLATINUM',ALTA_DOCUMENTO:'Alta al expediente',VINCULO_AMBIGUO:'Vínculo ambiguo',
  REVISION_CLASIFICACION:'Revisar clasificación'};
 // Propuestas por asunto (el mismo grupo que calcula el servidor).
 const GRUPO={PAGO_SIN_REGISTRAR:'Pagos del banco que no están en PLATINUM',PAGO_DISTINTO:'Pagos que no coinciden con el banco',CFDI_FALTANTES:'CFDI del SAT que no están en PLATINUM',
  CFDI_CANCELADO:'CFDI cancelados ante el SAT y activos en PLATINUM',REGISTRO_SIN_CENTRO:'Registro patronal, SIROC o razón social sin alta',...PROPUESTA};
 // Qué dato de PLATINUM está en juego, en palabras de la oficina.
 const DESTINO={'pagos.folio_lote':'Pagos','documentos.cfdi_uuid':'Recibos y CFDI','documentos.anulado':'CFDI activo','documentos.nomina_neto':'Neto del recibo','documentos.periodo':'Periodo del recibo',
  'obras.registro_patronal':'Registro patronal del centro','obras.registro_siroc':'SIROC del centro','drive_conexiones.empresas':'Razones sociales de la carpeta','drive_asociaciones':'Ficha del trabajador',
  'drive_elementos.categoria':'Clasificación del archivo','trabajadores.identidad':'Identidad de la ficha','trabajadores.rfc':'RFC de la ficha','trabajadores.curp':'CURP de la ficha','trabajadores.nss':'NSS de la ficha'};
 const ETAPAS=[['encontrado','Encontrado'],['leido','Leído'],['clasificado','Clasificado'],['identidad_validada','Identidad validada'],['periodo_validado','Periodo validado'],
  ['vinculado_ficha','Vinculado a ficha'],['vinculado_obligacion','Vinculado a obligación'],['pago_aplicado','Pago aplicado'],['cfdi_validado','CFDI validado']];
 const POR_PAGINA=50;
 const S={panel:null,con:null,filtros:{},filas:[],siguiente:null,cargando:false,error:null,pet:0,petD:0,vista:'resumen',detalle:null};
 const g=id=>document.getElementById(id);
 const num=v=>Number(v||0).toLocaleString('es-MX');
 const bytes=v=>{const n=Number(v||0);return n>=1e9?(n/1e9).toFixed(2)+' GB':n>=1e6?(n/1e6).toFixed(1)+' MB':n>=1e3?(n/1e3).toFixed(0)+' kB':n+' B';};
 const fecha=v=>{if(!v)return '—';const d=new Date(v);return isNaN(d)?'—':d.toLocaleString('es-MX',{dateStyle:'short',timeStyle:'short'});};
 const insignia=(t,c='')=>`<span class="badge ${c}">${e(t)}</span>`;
 const aviso=(m,t)=>{if(typeof toast==='function')toast(m,t);};
 async function rpc(fn,args){
  const {data,error}=await sb.rpc(fn,args);
  if(error){const x=Error(/permiso|42501/i.test(String(error.message||'')+error.code)?'No tienes permiso para esta consulta.':(textoError(error)||'Sin respuesta del servidor.'));x.code=error.code;throw x;}
  return data;
 }
 // La tabla global de PLATINUM tiene min-width de 1100px: aquí se ajusta para tablas de resumen dentro del modal,
 // sin encabezado fijo (con varias tablas en una ventana se encimaba al pie).
 const tabla=(cab,filas,ancho=0)=>`<div data-dd-t style="overflow:auto;max-width:100%"><table style="width:100%;min-width:${ancho}px;font-size:12px"><thead><tr>${cab.map(c=>`<th>${e(c)}</th>`).join('')}</tr></thead><tbody>${filas.join('')||`<tr><td colspan="${cab.length}" style="color:var(--mut)">Sin datos</td></tr>`}</tbody></table></div>`;
 // Valor de un campo o propuesta: las listas largas (p. ej. folios fiscales) se acortan con su total.
 function valor(v){
  if(v==null)return '—';
  const t=x=>x==null?'—':typeof x==='object'?JSON.stringify(x):String(x);
  if(Array.isArray(v))return v.length>3?v.slice(0,3).map(t).join(', ')+` … (${num(v.length)} en total)`:v.map(t).join(', ');
  if(typeof v==='object')return Object.entries(v).map(([k,x])=>`${k.replace(/_/g,' ')}: ${Array.isArray(x)?valor(x):t(x)}`).join(' · ');
  return String(v);
 }
 // Valor de una propuesta. Una lista de folios fiscales se muestra completa (desplegable, un folio por renglón para copiarla) con su total real:
 // el servidor guarda hasta 2,000.
 function valorPropuesta(v){
  if(!v||typeof v!=='object'||!Array.isArray(v.uuids))return e(valor(v));
  const {uuids,faltan,cancelados_activos,...otros}=v,total=Number(faltan??cancelados_activos??uuids.length),resto=Object.fromEntries(Object.entries(otros).filter(([,x])=>x!=null));
  return `${num(total)} folio(s) fiscal(es)${Object.keys(resto).length?' · '+e(valor(resto)):''}
   <details data-dd-folios><summary style="cursor:pointer">Ver folios${total>uuids.length?` (se muestran ${num(uuids.length)} de ${num(total)})`:''}</summary>
   <textarea readonly wrap="off" rows="${Math.min(10,Math.max(2,uuids.length))}" style="width:100%;min-width:275px;padding:6px 8px;white-space:pre;font-family:monospace;font-size:11px" aria-label="Folios fiscales">${uuids.map(u=>e(String(u))).join('\n')}</textarea></details>`;
 }
 const conteos=(obj,nombres={})=>Object.entries(obj||{}).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<tr><td>${e(nombres[k]||k)}</td><td style="text-align:right">${num(v)}</td></tr>`);

 // ── Acción de conexión mínima: nunca se piden permisos de escritura.
 function guiaAutorizacion(c,admin){
  if(!['SIN_AUTORIZACION','SIN_ACCESO'].includes(c.estado))return '';
  return `<div class="card" data-dd-guia style="border-left:4px solid var(--amber);padding:10px 12px;margin:10px 0;font-size:12.5px">
   <b>Falta autorización de lectura.</b> PLATINUM usa sólo el alcance <code>drive.readonly</code> y nunca sube, edita, mueve, renombra, elimina ni comparte archivos.
   ${admin?`<ol style="margin:6px 0 0 18px;padding:0">
    <li>En Google Cloud, crea una <b>cuenta de servicio</b> con la API de Google Drive habilitada y genera su llave JSON.</li>
    <li>El propietario comparte <b>cada carpeta</b> conectada (aquí: «${e(c.nombre)}») con el correo de esa cuenta de servicio como <b>Lector</b> (no Comentarista ni Editor).</li>
    <li>Guarda la llave (una sola sirve para todas las carpetas) como secreto <code>DRIVE_SA_JSON</code> de la función <code>drive-lectura</code> en Supabase (nunca en el navegador, el repositorio ni el chat).</li>
    <li>Pulsa «Verificar acceso» en cada carpeta.</li></ol>
    <div style="margin-top:4px;color:var(--mut)">Compartir la carpeta con tu usuario personal no autoriza al servidor: necesita su propia identidad de lector.</div>`:'<div style="margin-top:4px">Un administrador debe completar la autorización de sólo lectura.</div>'}
   ${c.ultimo_error?`<div style="margin-top:6px;color:var(--mut)">Último resultado: ${e(c.ultimo_error)}</div>`:''}</div>`;
 }

 function resumen(c,P){
  const [et,cl]=ESTADO[c.estado]||[c.estado,''],cob=c.cobertura||{},est=c.estados||{},cola=c.cola||{},admin=!!P.puede_administrar;
  const lat=c.latencia_actual_seg!=null?Math.round(c.latencia_actual_seg/60)+' min':'—';
  const botones=admin?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">
    <button class="btn" type="button" data-dd-op="VERIFICAR">Verificar acceso</button>
    <button class="btn dark" type="button" data-dd-op="SINCRONIZAR" ${['SIN_AUTORIZACION','SIN_ACCESO'].includes(c.estado)||c.pausada?'disabled':''} ${c.pausada?'title="Reanuda la lectura para sincronizar"':''}>Sincronizar ahora</button>
    <button class="btn" type="button" data-dd-op="${c.pausada?'REANUDAR':'PAUSAR'}">${c.pausada?'Reanudar':'Pausar'}</button></div>`:'';
  return `<div data-dd-resumen>
   <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>${e(c.nombre)}</b>${insignia(et,cl)}${c.pausada?insignia('En pausa','PENDIENTE'):''}
    ${insignia(c.unidad_tipo==='UNIDAD_COMPARTIDA'?'Unidad compartida':c.unidad_tipo==='MI_UNIDAD'?'Mi unidad':'Unidad sin verificar','SEMANAL')}
    ${(c.empresas||[]).map(x=>insignia(x,'SEMANAL')).join('')}
    ${insignia('Sólo lectura · '+(c.alcance||'drive.readonly').split('/').pop(),'ACTIVO')}</div>
   <div style="color:var(--mut);font-size:12px;margin-top:4px">Verificación: ${fecha(c.ultima_verificacion)} · Inventario completo: ${fecha(c.ultimo_inventario)} · Último cambio: ${fecha(c.ultimo_cambio)}
    · Conciliación: ${fecha(c.ultima_conciliacion)} · Latencia actual: ${lat} (objetivo ${Math.round((c.latencia_objetivo_seg||900)/60)} min)${c.inventario_en_curso?' · <b>Inventario en curso</b>':''}
    ${c.identidad?' · Identidad: '+e(c.identidad):''}</div>
   ${guiaAutorizacion(c,admin)}${botones}
   <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-top:8px">
    <div><h4 style="margin:4px 0">Cobertura</h4>${tabla(['Concepto','Total'],[
     ['Elementos',cob.total],['Carpetas',cob.carpetas],['Archivos',cob.archivos],['Google Workspace (exportación)',cob.requieren_exportacion],['Accesos directos',cob.accesos_directos],
     ['Vacíos (0 bytes)',cob.vacios],['No accesibles / fuera de la carpeta',cob.no_accesibles],['Duplicados por huella',cob.duplicados_huella],['Grupos duplicados',cob.grupos_duplicados],
     ['Posibles duplicados (nombre y tamaño)',cob.posibles_duplicados_nombre]].map(([k,v])=>`<tr><td>${e(k)}</td><td style="text-align:right">${num(v)}</td></tr>`)
     .concat([`<tr><td>Tamaño total</td><td style="text-align:right">${bytes(cob.bytes)}</td></tr>`]))}</div>
    <div><h4 style="margin:4px 0">Estados de lectura y vínculo</h4>${tabla(['Estado','Archivos'],ETAPAS.map(([k,t])=>`<tr><td>${e(t)}</td><td style="text-align:right">${num(est[k])}</td></tr>`))}</div>
    <div><h4 style="margin:4px 0">Cola y revisión</h4>${tabla(['Concepto','Total'],[
     ...Object.entries(cola).map(([k,v])=>`<tr><td>Cola: ${e(k.toLowerCase())}</td><td style="text-align:right">${num(v)}</td></tr>`),
     `<tr><td title="Se cuentan propuestas: un archivo puede tener varias">Propuestas por revisar</td><td style="text-align:right"><a href="#" data-dd-propuestas>${num(c.propuestas)}</a></td></tr>`,
     ...Object.entries(c.propuestas_por_grupo||{}).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<tr><td style="padding-left:14px">${e(GRUPO[k]||k)}</td><td style="text-align:right"><a href="#" data-dd-grupo="${e(k)}">${num(v)}</a></td></tr>`),
     ...Object.entries(c.vinculos||{}).map(([k,v])=>`<tr><td>Vínculos: ${e(k.toLowerCase().replace(/_/g,' '))}</td><td style="text-align:right">${num(v)}</td></tr>`),
     ...(c.llamadas_24h?[`<tr><td>Llamadas a Drive (24 h)</td><td style="text-align:right">${num(Object.values(c.llamadas_24h).reduce((a,b)=>a+Number(b),0))}</td></tr>`,
      `<tr><td>Operaciones de escritura en Drive (24 h)</td><td style="text-align:right"><b>${num(c.escrituras_24h)}</b></td></tr>`,
      `<tr><td title="Operaciones fuera de la lista de sólo lectura que el servidor detuvo antes de la red">Intentos bloqueados antes de Drive (24 h)</td><td style="text-align:right">${num(c.bloqueadas_24h)}</td></tr>`,
      `<tr><td>Emparejamientos fallidos (7 días)</td><td style="text-align:right">${num(c.emparejamientos_fallidos_7d)}</td></tr>`]:[])])}</div>
    <div><h4 style="margin:4px 0">Por área</h4>${tabla(['Área','Archivos'],conteos(cob.por_area,AREA))}</div>
    <div><h4 style="margin:4px 0">Por lectura</h4>${tabla(['Lectura','Elementos'],conteos(cob.por_lectura,LECTURA))}</div>
    <div><h4 style="margin:4px 0">Por formato</h4>${tabla(['Extensión','Archivos'],conteos(cob.por_extension))}</div>
   </div></div>`;
 }

 function matriz(P){
  const filas=(P.taxonomia||[]).map(t=>`<tr><td>${e(AREA[t.area]||t.area)}</td><td><b>${e(t.nombre)}</b><div style="color:var(--mut);font-size:11px">${e(textoEstado(t.categoria))}</div></td>
   <td>${(t.niveles||[]).map(n=>e(NIVEL[n]||n)).join(', ')}</td><td>${e(t.modulo)} ${insignia(t.modulo_estado==='NUEVO'?'Nuevo':'Existente',t.modulo_estado==='NUEVO'?'PENDIENTE':'ACTIVO')}</td>
   <td style="font-size:11.5px">${e(t.reglas)}</td><td style="font-size:11.5px">${(t.extraibles||[]).map(e).join(', ')}</td><td style="font-size:11.5px">${(t.validaciones||[]).map(e).join(' · ')}</td></tr>`);
  return `<p style="color:var(--mut);font-size:12px">La categoría se decide por el contenido; el nombre o la ruta sólo sugieren. Los documentos patronales se vinculan al registro patronal o la razón social, no a una persona.</p>`
   +tabla(['Área','Categoría','Nivel','Módulo de PLATINUM','Reglas de identificación','Datos extraíbles','Validaciones y vínculos'],filas,980);
 }

 function filtrosHtml(P){
  const f=S.filtros,opt=(obj,v)=>Object.entries(obj).map(([k,t])=>`<option value="${e(k)}" ${v===k?'selected':''}>${e(t)}</option>`).join('');
  const cats=Object.fromEntries((P.taxonomia||[]).map(t=>[t.categoria,t.nombre]));
  return `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:end;margin-bottom:8px" data-dd-filtros>
   <div><label for="dd-texto">Buscar (nombre o ruta)</label><input id="dd-texto" value="${e(f.texto||'')}" style="width:190px"></div>
   <div><label for="dd-area">Área</label><select id="dd-area"><option value="">Todas</option>${opt(AREA,f.area)}</select></div>
   <div><label for="dd-cat">Categoría</label><select id="dd-cat"><option value="">Todas</option>${opt(cats,f.categoria)}</select></div>
   <div><label for="dd-lect">Lectura</label><select id="dd-lect"><option value="">Todas</option>${opt(LECTURA,f.lectura)}</select></div>
   <div><label for="dd-sit">Situación</label><select id="dd-sit"><option value="">Todas</option>${opt(SITUACION,f.situacion)}</select></div>
   <div><label for="dd-tipo">Tipo</label><select id="dd-tipo"><option value="">Todos</option>${opt(TIPO,f.tipo)}</select></div>
   <div><label for="dd-grupo">Propuesta</label><select id="dd-grupo" style="max-width:230px"><option value="">Todas</option>${opt(GRUPO,f.propuesta)}</select></div>
   <label style="display:flex;gap:4px;align-items:center;font-size:12px"><input type="checkbox" id="dd-prop" ${f.con_propuestas?'checked':''}> Con propuestas</label>
   <button class="btn" type="button" data-dd-buscar>Filtrar</button></div>`;
 }
 function leerFiltros(){
  const v=id=>(g(id)?.value||'').trim(),f={};
  if(v('dd-texto'))f.texto=v('dd-texto').slice(0,80);
  for(const [k,id] of [['area','dd-area'],['categoria','dd-cat'],['lectura','dd-lect'],['situacion','dd-sit'],['tipo','dd-tipo'],['propuesta','dd-grupo']])if(v(id))f[k]=v(id);
  if(g('dd-prop')?.checked)f.con_propuestas=true;
  return f;
 }
 function filaHtml(x){
  const marcas=Object.entries(x.estados||{}).filter(([,v])=>v).map(([k])=>k).join(' · ');
  return `<tr data-dd-file="${e(x.file_id)}" style="cursor:pointer"><td>${e(x.ruta)}<div style="color:var(--mut);font-size:11px">${e(TIPO[x.tipo]||x.tipo)} · v${e(x.version)}${x.tamano!=null?' · '+bytes(x.tamano):''}</div></td>
   <td>${e(textoEstado(x.categoria||'—'))}</td><td>${insignia(LECTURA[x.lectura]||x.lectura,x.lectura==='LEIDO'?'ACTIVO':/ERROR|NO_LEIBLE/.test(x.lectura)?'BAJA':'PENDIENTE')}
   ${x.situacion!=='VIGENTE'?insignia(SITUACION[x.situacion]||x.situacion,'BAJA'):''}</td>
   <td style="font-size:11px">${e(marcas||'—')}</td><td style="text-align:right">${num(x.vinculos)}</td><td style="text-align:right">${x.propuestas?'<b>'+num(x.propuestas)+'</b>':'0'}</td></tr>`;
 }
 function listaHtml(){
  const filtrada=Object.keys(S.filtros||{}).length>0;
  if(!S.filas.length){
   if(S.cargando)return '<p data-dd-estado="cargando" style="color:var(--mut)">Cargando…</p>';
   if(S.error)return `<p data-dd-estado="error" style="color:var(--red)">No se pudo consultar la lista: ${e(S.error)} <button class="btn" type="button" data-dd-reintentar-lista>Reintentar</button></p>`;
   return filtrada?'<p data-dd-estado="vacio" style="color:var(--mut)">Ningún archivo con estos filtros. <button class="btn" type="button" data-dd-limpiar>Quitar filtros</button></p>'
    :'<p data-dd-estado="vacio" style="color:var(--mut)">La carpeta todavía no tiene archivos inventariados.</p>';
  }
  return tabla(['Ruta en la carpeta','Categoría','Lectura','Estados','Vínculos','Propuestas'],S.filas.map(filaHtml),720)
   +`<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:12px;color:var(--mut)"><span>${num(S.filas.length)} mostrados · paginado en el servidor</span>
    ${S.error?`<span style="color:var(--red)">No se pudo cargar más: ${e(S.error)}</span>`:''}${S.siguiente?`<button class="btn" type="button" data-dd-mas>${S.error?'Reintentar':'Cargar más'}</button>`:''}</div>`;
 }
 // Cada carga lleva un número: una respuesta que llega tarde (otra carpeta u otros filtros) se descarta. «Cargar más» no
 // se encima a una carga en curso; una carga nueva (filtros, carpeta) sí la reemplaza.
 async function cargarLista(reiniciar=true){
  if(!S.con||(!reiniciar&&S.cargando))return;
  const pet=++S.pet,conId=S.con.id,filtros=S.filtros,despues=reiniciar?null:S.siguiente;
  S.cargando=true;S.error=null;
  if(reiniciar){S.filas=[];S.siguiente=null;pintarLista();}
  try{
   const r=await rpc('drive_elementos_listar',{p_conexion:conId,p_filtros:filtros,p_limite:POR_PAGINA,p_despues:despues});
   if(pet!==S.pet||S.con?.id!==conId||S.filtros!==filtros)return;
   S.filas=S.filas.concat(r?.filas||[]);S.siguiente=r?.siguiente||null;
  }catch(err){if(pet===S.pet){S.error=err.message;aviso(err.message,'err');}}
  finally{if(pet===S.pet)S.cargando=false;}
  if(pet===S.pet)pintarLista();
 }
 function pintarLista(){const out=g('dd-lista');if(out){out.innerHTML=listaHtml();enlazarLista();}}
 function enlazarLista(){
  const out=g('dd-lista');if(!out)return;
  out.querySelectorAll('[data-dd-file]').forEach(tr=>tr.onclick=()=>abrirDetalle(tr.getAttribute('data-dd-file')));
  const mas=out.querySelector('[data-dd-mas]');if(mas)mas.onclick=()=>cargarLista(false);
  const re=out.querySelector('[data-dd-reintentar-lista]');if(re)re.onclick=()=>cargarLista(true);
  const li=out.querySelector('[data-dd-limpiar]');if(li)li.onclick=()=>{S.filtros={};pintar();cargarLista(true);};
 }

 // ── Detalle con procedencia, vínculos, propuestas y bitácora de reparaciones.
 function procedencia(x){
  const c=x.coordenadas,donde=[x.pagina?'pág. '+x.pagina:null,x.seccion,c?`(${c.x}, ${c.y})`:null].filter(Boolean).join(' · ');
  return `<tr><td><b>${e(x.campo)}</b></td><td style="max-width:260px;overflow-wrap:anywhere">${e(valor(x.valor))}</td><td style="font-size:11px">${e(donde||'—')}</td>
   <td style="font-size:11px;max-width:260px">${e(x.fragmento||'—')}</td><td style="font-size:11px">${e(x.metodo)} · ${e(x.lector)} · v${e(x.version)}</td>
   <td style="text-align:right">${Math.round(Number(x.confianza||0)*100)}%</td><td>${insignia(x.validacion,x.validacion==='VALIDADO'?'ACTIVO':x.validacion==='DISCREPANCIA'?'BAJA':'SEMANAL')}
   ${x.validacion_detalle?`<div style="font-size:11px;color:var(--mut)">${e(x.validacion_detalle)}</div>`:''}</td></tr>`;
 }
 function detalleHtml(D,P){
  const el=D.elemento||{},esc2=P.puede_escribir;
  const asoc=(D.asociaciones||[]).map(a=>`<tr><td>${e(NIVEL[a.nivel]||a.nivel)}</td><td>${e(a.relacion)}<div style="font-size:11px;color:var(--mut)">${e(a.criterio)} · ${Math.round(Number(a.confianza||0)*100)}%</div></td>
   <td>${a.trabajador?e(a.trabajador)+(a.no_trab!=null?' · #'+e(a.no_trab):''):a.registro_patronal?'RP '+e(a.registro_patronal):e(a.empresa||'—')}${a.obra?'<div style="font-size:11px;color:var(--mut)">'+e(a.obra)+'</div>':''}
    ${a.pagos?'<div style="font-size:11px">'+num(a.pagos)+' pago(s)</div>':''}${(a.centros||[]).length?'<div style="font-size:11px">Centros: '+a.centros.map(e).join(', ')+'</div>':''}
    ${a.nota?'<div data-dd-nota style="font-size:11px;color:var(--mut)">'+e(a.nota)+'</div>':''}</td>
   <td>${insignia(a.estado,a.estado==='VIGENTE'?'ACTIVO':a.estado==='PROPUESTA'?'PENDIENTE':'SEMANAL')}${a.motivo_cierre?'<div style="font-size:11px;color:var(--mut)">'+e(a.motivo_cierre)+'</div>':''}</td>
   <td>${a.estado==='PROPUESTA'&&esc2&&(a.fichas_candidatas||[]).length?`<select data-dd-cand="${e(a.id)}">${a.fichas_candidatas.map(w=>`<option value="${e(w.id)}">${e(w.nombre)} · #${e(w.no_trab)}${w.obra?' · '+e(w.obra):''}</option>`).join('')}</select>
    <button class="btn" type="button" data-dd-elegir="${e(a.id)}">Elegir ficha</button>`:''}</td></tr>`);
  const prop=(D.propuestas||[]).map(p=>`<tr><td>${e(GRUPO[p.grupo]||PROPUESTA[p.tipo]||p.tipo)}</td><td style="font-size:11.5px">${e(DESTINO[p.destino]||p.destino||'—')}</td>
   <td style="font-size:11.5px;max-width:320px;overflow-wrap:anywhere">PLATINUM: ${valorPropuesta(p.valor_platinum)}<br>Drive: ${valorPropuesta(p.valor_drive)}</td>
   <td style="font-size:11.5px;min-width:150px;max-width:210px">${e(p.detalle||'')}</td><td>${insignia(p.estado,p.estado==='PENDIENTE'?'PENDIENTE':'SEMANAL')}</td>
   <td style="max-width:170px">${p.estado==='PENDIENTE'&&esc2?`<button class="btn" type="button" data-dd-revisar="${e(p.id)}" style="margin:2px 0">Marcar revisada</button> <button class="btn" type="button" style="margin:2px 0" data-dd-descartar="${e(p.id)}">Descartar</button>`:''}</td></tr>`);
  const rep=(D.reparaciones||[]).map(r=>`<tr><td>${fecha(r.fecha)}</td><td>${e(textoEstado(r.fuente))}</td><td style="font-size:11px">${e(r.motivo||'')}</td>
   <td style="font-size:11px">${e(r.anterior?JSON.stringify(r.anterior).slice(0,160):'—')}</td><td style="font-size:11px">${e(r.nuevo?JSON.stringify(r.nuevo).slice(0,160):'—')}</td></tr>`);
  const cola=(D.cola||[]).slice(0,5).map(q=>`<tr><td>v${e(q.version)}</td><td>${e(textoEstado(q.estado))}</td><td style="text-align:right">${e(q.intentos)}</td><td style="font-size:11px">${e(q.error||'')}</td><td>${fecha(q.proximo)}</td></tr>`);
  const puedeReintentar=esc2&&el.situacion==='VIGENTE'&&['ARCHIVO','WORKSPACE'].includes(el.tipo)&&!['FUERA_DE_ALCANCE','NO_LEIBLE'].includes(el.lectura);
  const enlace=/^https:\/\/(drive|docs)\.google\.com\//.test(el.enlace||'')?`<a href="${e(el.enlace)}" target="_blank" rel="noopener noreferrer">Abrir en Drive (requiere tu acceso a la carpeta)</a>`:'';
  return `<div class="m-head"><h2>${e(el.nombre)}</h2><button class="x" type="button" data-dd-cerrar>×</button></div><div class="m-body" data-dd-detalle>
   <div style="font-size:12px;color:var(--mut)">${e(el.ruta)} · ${e(TIPO[el.tipo]||el.tipo)} · ${e(el.mime)} · versión ${e(el.version)}${el.version_leida!=null?' (leída v'+e(el.version_leida)+')':''}
    ${el.tamano!=null?' · '+bytes(el.tamano):''} · modificado ${fecha(el.modificado)}${el.sha256?' · SHA-256 '+e(String(el.sha256).slice(0,12))+'…':''}</div>
   <div style="margin:6px 0;display:flex;gap:6px;flex-wrap:wrap;align-items:center">${insignia(LECTURA[el.lectura]||el.lectura,'SEMANAL')}${insignia(SITUACION[el.situacion]||el.situacion,el.situacion==='VIGENTE'?'ACTIVO':'BAJA')}
    ${el.categoria?insignia((D.taxonomia?.nombre||el.categoria),'ENTREGADO'):''}${el.empresa_documento?insignia(el.empresa_documento,'SEMANAL'):''}${el.emisor_tercero?insignia('Documento de un tercero · RFC '+el.emisor_tercero,'PENDIENTE'):''}${enlace}
    ${puedeReintentar?'<button class="btn" type="button" data-dd-reintentar>Volver a leer</button>':''}</div>
   ${el.lectura_motivo?`<div style="font-size:12px;margin-bottom:6px">${e(el.lectura_motivo)}</div>`:''}
   ${el.clasificacion?`<div style="font-size:12px;margin-bottom:6px">Clasificación: ${Math.round(Number(el.clasificacion.confianza||0)*100)}% · ${e((el.clasificacion.senales||[]).join(' · '))}${el.clasificacion.sugerencia?' · sugerencia por nombre: '+e(el.clasificacion.sugerencia):''}</div>`:''}
   <h4 style="margin:10px 0 4px">Datos leídos y su procedencia</h4>${tabla(['Campo','Valor','Ubicación','Fragmento','Método · lector · versión','Confianza','Validación'],(D.extracciones||[]).map(procedencia),760)}
   <h4 style="margin:10px 0 4px">Vínculos con PLATINUM</h4>${tabla(['Nivel','Relación','Con','Estado',''],asoc)}
   <h4 style="margin:10px 0 4px">Propuestas (no cambian PLATINUM)</h4>${tabla(['Tipo','Destino','Valores','Detalle','Estado',''],prop)}
   <h4 style="margin:10px 0 4px">Bitácora de reparaciones</h4>${tabla(['Fecha','Fuente','Motivo','Vínculo anterior','Vínculo nuevo'],rep)}
   <h4 style="margin:10px 0 4px">Cola de lectura</h4>${tabla(['Versión','Estado','Intentos','Error','Próximo intento'],cola)}
  </div><div class="m-foot"><button class="btn" type="button" data-dd-cerrar>Cerrar</button></div>`;
 }
 async function abrirDetalle(file){
  if(!S.con)return;
  // El detalle es de la carpeta en la que se abrió, aunque después se cambie; dos clics seguidos o una respuesta tardía no abren dos ventanas.
  const pet=++S.petD,conId=S.con.id;
  let D;try{D=await rpc('drive_elemento_detalle',{p_conexion:conId,p_file:file});}catch(err){if(pet===S.petD)aviso(err.message,'err');return;}
  if(pet!==S.petD||S.con?.id!==conId||!g('dd-cuerpo'))return;
  S.detalle={file,D};
  const html=detalleHtml(D,S.panel);
  if(typeof modal2==='function'){modal2(html,'lg');}else modal(html,'lg');
  const raiz=[...document.querySelectorAll('[data-dd-detalle]')].pop()?.closest('.modal')||document;
  const cerrar=()=>{if(typeof closeModal2==='function'&&document.querySelectorAll('.overlay').length>1)closeModal2();else abrir();};
  raiz.querySelectorAll('[data-dd-cerrar]').forEach(b=>b.onclick=cerrar);
  const op=async(accion,datos,ok)=>{
   try{const r=await rpc('drive_operar',{p_conexion:conId,p_accion:accion,p_datos:datos});if(r&&r.ok===false){aviso(r.motivo||'No se pudo completar.','err');return;}aviso(ok,'ok');}
   catch(err){aviso(err.message,'err');return;}
   cerrar();if(S.con?.id!==conId)return;
   await Promise.all([abrirDetalle(file),refrescarPanel(),S.vista==='archivos'?cargarLista(true):null]);
  };
  const re=raiz.querySelector('[data-dd-reintentar]');if(re)re.onclick=()=>op('REINTENTAR',{file_id:file},'El archivo volverá a leerse en la próxima sincronización.');
  raiz.querySelectorAll('[data-dd-revisar]').forEach(b=>b.onclick=()=>op('REVISAR_PROPUESTA',{id:b.getAttribute('data-dd-revisar')},'Propuesta marcada como revisada.'));
  raiz.querySelectorAll('[data-dd-descartar]').forEach(b=>b.onclick=()=>op('DESCARTAR_PROPUESTA',{id:b.getAttribute('data-dd-descartar')},'Propuesta descartada.'));
  raiz.querySelectorAll('[data-dd-elegir]').forEach(b=>b.onclick=()=>{const id=b.getAttribute('data-dd-elegir'),sel=raiz.querySelector(`[data-dd-cand="${id}"]`);
   if(sel?.value&&confirm('¿Vincular este archivo de Drive con la ficha elegida? Sólo cambia el vínculo en PLATINUM.'))op('ELEGIR_CANDIDATO',{asociacion:id,trabajador_id:sel.value},'Ficha vinculada.');});
 }

 async function operarConexion(accion){
  const c=S.con;if(!c)return;
  try{
   if(accion==='PAUSAR'||accion==='REANUDAR'){await rpc('drive_operar',{p_conexion:c.id,p_accion:accion,p_datos:{}});aviso(accion==='PAUSAR'?'Lectura en pausa.':'Lectura reanudada.','ok');}
   else{
    const {error}=await sb.functions.invoke('drive-lectura',{body:{accion,conexion:c.id}});
    if(error){
     // El servidor explica el motivo (sin permiso, conexión en pausa); si no, un aviso genérico.
     let msg='No se pudo solicitar la operación.';
     try{const j=await error.context?.json?.();if(j&&typeof j.error==='string'&&j.error.length<200)msg=j.error;}catch{/* respuesta sin cuerpo */}
     throw Error(msg);
    }
    aviso(accion==='VERIFICAR'?'Verificación de acceso solicitada.':'Sincronización solicitada; avanza en segundo plano.','ok');
   }
  }catch(err){aviso(err.message,'err');}
  await cargarPanel();
 }

 function pintar(){
  const P=S.panel,host=g('dd-cuerpo');if(!host)return;
  if(!P?.conexiones?.length){host.innerHTML='<p style="color:var(--mut)">No hay una carpeta de Drive conectada que puedas consultar.</p>';return;}
  const c=S.con;
  const pest=[['resumen','Resumen e inventario'],['archivos','Archivos'],['matriz','Matriz de clasificación']];
  host.innerHTML=`${P.conexiones.length>1?`<div style="margin-bottom:6px"><label for="dd-con">Carpeta</label> <select id="dd-con">${P.conexiones.map(x=>`<option value="${e(x.id)}" ${x.id===c.id?'selected':''}>${e(x.nombre)}</option>`).join('')}</select></div>`:''}
   <div role="tablist" style="display:flex;gap:6px;margin-bottom:8px">${pest.map(([k,t])=>`<button class="btn ${S.vista===k?'dark':''}" type="button" role="tab" aria-selected="${S.vista===k}" data-dd-vista="${k}">${e(t)}</button>`).join('')}</div>
   <div data-dd-panel>${S.vista==='resumen'?resumen(c,P):S.vista==='matriz'?matriz(P):filtrosHtml(P)+'<div id="dd-lista" aria-live="polite">'+listaHtml()+'</div>'}</div>`;
  host.querySelectorAll('[data-dd-vista]').forEach(b=>b.onclick=()=>{S.vista=b.getAttribute('data-dd-vista');pintar();if(S.vista==='archivos'&&!S.filas.length)cargarLista(true);});
  const sel=g('dd-con');if(sel)sel.onchange=()=>{S.con=S.panel.conexiones.find(x=>x.id===sel.value)||S.con;
   // Otra carpeta: sin los filtros de la anterior.
   S.filtros={};S.filas=[];S.siguiente=null;S.error=null;S.pet++;S.petD++;S.cargando=false;pintar();
   if(S.vista==='archivos')cargarLista(true);};
  host.querySelectorAll('[data-dd-op]').forEach(b=>b.onclick=()=>operarConexion(b.getAttribute('data-dd-op')));
  host.querySelectorAll('[data-dd-grupo]').forEach(a=>a.onclick=ev=>{ev.preventDefault?.();S.filtros={propuesta:a.getAttribute('data-dd-grupo')};S.vista='archivos';pintar();cargarLista(true);});
  const pr=host.querySelector('[data-dd-propuestas]');if(pr)pr.onclick=ev=>{ev.preventDefault?.();S.filtros={con_propuestas:true};S.vista='archivos';pintar();cargarLista(true);};
  const bus=host.querySelector('[data-dd-buscar]');if(bus)bus.onclick=()=>{S.filtros=leerFiltros();cargarLista(true);};
  const txt=g('dd-texto');if(txt)txt.onkeydown=ev=>{if(ev.key==='Enter'){S.filtros=leerFiltros();cargarLista(true);}};
  enlazarLista();
 }
 // Después de una acción los contadores del resumen bajan; la pestaña que se está usando no se vuelve a dibujar.
 async function refrescarPanel(){
  let P;try{P=await rpc('drive_panel',{p_conexion:null});}catch{return;}
  const c=(P?.conexiones||[]).find(x=>x.id===S.con?.id);if(!c)return;
  S.panel=P;S.con=c;if(S.vista==='resumen')pintar();
 }
 async function cargarPanel(){
  const host=g('dd-cuerpo');
  try{S.panel=await rpc('drive_panel',{p_conexion:null});}
  catch(err){if(host)host.innerHTML=`<p style="color:var(--red)">${e(err.message)}</p>`;return;}
  const lista=S.panel?.conexiones||[];
  S.con=lista.find(x=>x.id===S.con?.id)||lista[0]||null;
  pintar();
 }
 // En PLATINUM las celdas no parten el texto y el encabezado queda fijo; aquí hay textos largos y varias tablas por ventana.
 function estilo(){
  if(g('dd-estilo'))return;
  const s=document.createElement('style');s.id='dd-estilo';
  s.textContent='[data-dd-t] thead th{position:static;cursor:default}[data-dd-t] tbody td{white-space:normal;vertical-align:top}[data-dd-t] tbody td[style*="right"]{white-space:nowrap}';
  (document.head||document.body).appendChild(s);
 }
 function abrir(){
  estilo();
  // Cada apertura empieza en el resumen, sin filtros ni páginas previas.
  Object.assign(S,{vista:'resumen',filtros:{},filas:[],siguiente:null,error:null,detalle:null});
  modal(`<div class="m-head"><h2>Documentos de Drive · sólo lectura</h2><button class="x" type="button" onclick="closeModal()">×</button></div>
   <div class="m-body"><p style="color:var(--mut);font-size:12.5px;margin:0 0 8px">PLATINUM consulta la carpeta autorizada sin modificarla: guarda referencias, datos leídos con su procedencia,
    clasificaciones y vínculos. Lo que falte o no coincida con PLATINUM queda como propuesta para su flujo autorizado.</p><div id="dd-cuerpo" aria-live="polite">Cargando…</div></div>
   <div class="m-foot"><button class="btn" type="button" onclick="closeModal()">Cerrar</button><button class="btn" type="button" id="dd-actualizar">↻ Actualizar</button></div>`,'lg');
  const act=g('dd-actualizar');if(act)act.onclick=()=>cargarPanel().then(()=>{if(S.vista==='archivos')cargarLista(true);});
  return cargarPanel();
 }
 window.PLATINUM_DRIVE_DOCUMENTAL=Object.freeze({abrir,_estado:()=>S});
})();
