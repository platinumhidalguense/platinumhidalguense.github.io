/* Tabla operativa de cheques: lista paginada y filtrada en el servidor (control_cheques_listar), sin duplicar el lector
   fiscal ni el motor. Cada acción la autoriza el servidor (banderas `puede` con su motivo) y se ejecuta por RPC. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??''),
  periodoBreve=(n,o)=>globalThis.periodoBreve?.(n,o)??'S'+n,
  guardando=(b,f)=>globalThis.ocupado(b,f);// aquí «ocupado» es la verificación de netos
 const POR_PAGINA=100,ESTATUS=['PENDIENTE','EXPEDIDO','ENTREGADO','CANCELADO'];
 const ORIGENES={MANUAL:'Captura manual',OBLIGACION:'Obligación de pago',CREAR_MANUAL:'Alta controlada',LOTE_SABADO:'Lote del sábado',BAJA_FINIQUITO:'Baja con finiquito',NOI_FINIQUITO:'Finiquito NOI',CIERRE_NOI:'Cierre NOI',SIN_CUENTA:'Sin cuenta bancaria',FINIQUITO:'Finiquito'};
 const ACCIONES={capturar:'Capturar folios',expedir:'Expedir',entregar:'Marcar entregado',corregir_entrega:'Corregir entrega',cancelar:'Cancelar sin reponer',reponer:'Cancelar y reponer',eliminar:'Eliminar captura'};
 const base=()=>({q:'',ejercicio:'',semana:'',centro:'',contratista:'',trabajador:'',estatus:'',concepto:'',origen:'',respaldo:'',escaneado:'',consec_desde:'',consec_hasta:'',sin_folio:false,papelera:false});
 // 21/12/2026: marca de cheques escaneados (control_cheque_escaneo). Estado que calcula el servidor en cada fila:
 // ESCANEADO (marca con los folios vigentes), REVISAR (se escaneó con otros folios), POR_ESCANEAR (con folio) y NO_APLICA.
 const ESCANEO={ESCANEADO:['ok','✓ Escaneado'],REVISAR:['missing','⚠ Volver a escanear'],POR_ESCANEAR:['missing','⚠ Por escanear'],NO_APLICA:['na','— Sin folios']};
 const LOTE_ESCANEO=2000,escaneando=new Set();
 // Ajustes de esta pantalla: pestaña activa visible, nombre del trabajador en una o dos líneas y sin repetir el centro en
 // cada renglón cuando la lista es de uno solo (así caben más cheques a la vista).
 const ESTILO=`<style>#cs-tabs [aria-selected="true"]{background:var(--accent);color:#fff}
 #cs-gestion .gq-folios-aviso{all:unset;box-sizing:border-box;cursor:pointer;font-size:12px;font-weight:700;text-decoration:underline;text-underline-offset:2px}#cs-gestion .gq-folios-aviso[hidden]{display:none}#cs-gestion .gq-folios-aviso:focus-visible{outline:2px solid currentColor;outline-offset:2px}
 @media(min-width:761px){#cs-gestion .gq-superior>.gq-acciones{display:contents}#cs-gestion .gq-superior{gap:4px 6px}#cs-gestion .gq-tabla{min-width:1440px}#cs-gestion .gq-tabla .gq-nombre{width:196px}#cs-gestion .gq-un-centro .gq-centro{display:none}#cs-gestion .gq-un-centro.gq-tabla{min-width:1340px}#cs-gestion .gq-tabla .gq-trabajador{text-align:left}}
 @media(max-width:760px){#cs-gestion .gq-tabla th .gq-orden .gq-orden-texto{white-space:normal}#cs-gestion .gq-folios-aviso{min-height:44px;display:inline-flex;align-items:center}#cs-gestion .gq-folios-aviso[hidden]{display:none}#cs-gestion .gq-filtros:not(.gq-abiertos)>label:not(:has(#gq-q,#gq-semana,#gq-estatus,#gq-ordenar,#gq-sin_folio)){display:none}}
 @media(min-width:761px){#cs-gestion .gq-mas-filtros{display:none}}</style>`;
 let ctx=null,root=null,filtros=base(),pag=0,datos=null,fallo=null,revision=new Map(),token=0,ocupado=false,consulta=0,enVuelo=null,repetir=false,espera=null,esperaFolios=null,filtrosAbiertos=false;
 let menu=null, accesos={}, orden={col:'',dir:'asc'};
 const cents=v=>Number.isFinite(Number(v))?Math.round(Number(v)*100):null;
 const escape=val=>esc(String(val??'')),permiso=()=>puedeEditarTrabajador();
 const sinAcentos=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'');
 const fechaCorta=v=>v?String(v).length>10?fechaMx(v):String(v).split('-').reverse().join('/'):'';
 // Marca de tiempo del servidor (UTC) como fecha de la Ciudad de México.
 const fechaMx=v=>{const d=v?new Date(v):null;return d&&!Number.isNaN(d.getTime())?d.toLocaleDateString('es-MX',{timeZone:'America/Mexico_City',day:'2-digit',month:'2-digit',year:'numeric'}):'';};
 // Folio con el que se nombra un cheque en avisos: consecutivo, o número si no tiene consecutivo.
 const folioDe=q=>q?.consecutivo?'consecutivo '+q.consecutivo:q?.num_cheque?'núm. '+q.num_cheque:'sin folio';
 const periodoTexto=p=>p&&(p.desde||p.hasta)?fechaCorta(p.desde)+' al '+fechaCorta(p.hasta):'';
 const conceptoTexto=c=>c==='FINIQUITO'?'Finiquito':'Nómina';
 const servicio=()=>{const s=window.PLATINUM_CHEQUES_PRERREGISTRO?.servicio?.();if(!s)throw Error('El módulo de cheques no terminó de cargar. Recarga la página.');return s;};
 const vigente=c=>!!c&&ctx===c&&OBRA?.id===c.obra&&USER?.id===c.user&&VIEW==='conciliador';
 const fuente=()=>vigente(ctx)&&datos?datos.filas:[];
 const centros=()=>typeof obrasEmpresa==='function'?obrasEmpresa():[];
 const huellaFiscal=q=>JSON.stringify([typeof DOCSX==='undefined'?[]:DOCSX,typeof CTRLNOI==='undefined'?[]:CTRLNOI].map(rs=>rs.filter(d=>d.trabajador_id===q.trabajador_id&&normSem(d.semana)===normSem(q.semana)).map(d=>[d.id,d.hash,d.updated_at,d.nomina_neto,d.neto,d.monto_noi,d.cfdi_uuid,d.anulado])));
 const button=(label,a,id='',disabled=false)=>`<button type="button" class="btn" data-gq="${a}" ${id?`data-id="${escape(id)}"`:''} ${disabled?'disabled':''}>${label}</button>`;
 const etiquetasFiscal={COINCIDE:'Cuadra',DIFERENCIA:'Diferencia',REVISAR:'Revisar',SIN_VERIFICAR:'Sin verificar'};
 const sinVerificar={estado:'SIN_VERIFICAR',texto:'Aún no se ha verificado en esta consulta.'};
 function evidencia(q){
  const r=revision.get(q.id);
  return r&&r.importe===cents(q.importe)&&r.version===q.updated_at&&r.fuente===huellaFiscal(q)?r:sinVerificar;
 }
 function fiscal(q,movil=false){
  const {estado,texto}=evidencia(q);
  return `<span class="gq-fiscal-tag${movil?' gq-fiscal-movil':''}" data-fiscal="${estado}" title="${escape(texto)}">${etiquetasFiscal[estado]}</span>`;
 }
 const folio=(v,faltante)=>v?escape(v):`<span aria-hidden="true">—</span><span class="gq-sr">${faltante}</span>`;
 // [encabezado, clases, llave de orden]. El servidor ordena todas las páginas; «Recibo» se verifica en esta consulta y
 // por eso ordena la página visible.
 const cabeceras=[['Consecutivo','gq-sec gq-consec','consecutivo'],['Trabajador','gq-nombre','trabajador'],['Contratista','gq-sec gq-contratista','contratista'],['Centro','gq-sec gq-centro','centro'],['Semana','gq-sec gq-periodo','semana'],['Concepto','gq-sec gq-tipo','concepto'],['Importe','gq-importe','importe'],['Origen','gq-sec','origen'],['Respaldo','gq-sec','respaldo'],['Estado físico','gq-estatus','estado'],['Escaneo','gq-sec gq-escaneo','escaneo'],['Recibo','gq-sec gq-recibo','recibo'],['Acciones','gq-accion-fija','']];
 const AYUDA_ORDEN={trabajador:'nombre',contratista:'contratista',centro:'centro',semana:'ejercicio y semana',concepto:'concepto',importe:'importe',origen:'origen de la obligación',
  respaldo:'pagos bancarios exitosos y monto aplicado',consecutivo:'consecutivo y número de cheque',estado:'estatus y consecutivo',
  escaneo:'estado de escaneo (volver a escanear, por escanear, escaneado, sin folios) y consecutivo',recibo:'resultado de la verificación (sólo esta página)'};
 const RANGO_RECIBO={DIFERENCIA:0,REVISAR:1,SIN_VERIFICAR:2,COINCIDE:3};
 function cabecera([h,k,s]){
  if(!s)return `<th class="${k}" scope="col">${h}</th>`;
  return `<th class="${k}" scope="col" data-orden="${s}" aria-sort="none"><button type="button" class="gq-orden" data-gq="ordenar" data-col="${s}" title="${h} · ordenar por ${escape(AYUDA_ORDEN[s])}"><span class="gq-orden-texto">${h}</span></button></th>`;
 }
 function pintarOrden(){if(!root)return;for(const th of root.querySelectorAll('.gq-tabla th[data-orden]'))th.setAttribute('aria-sort',orden.col===th.dataset.orden?(orden.dir==='desc'?'descending':'ascending'):'none');
  const s=$('gq-ordenar');if(s&&document.activeElement!==s)s.value=orden.col?orden.col+':'+orden.dir:'';}
 // En el teléfono los encabezados secundarios se ocultan: el selector «Ordenar» ofrece las mismas columnas.
 function opcionesOrden(){return op('','Predeterminado',orden.col?orden.col+':'+orden.dir:'')+cabeceras.filter(c=>c[2]).flatMap(([h,,k])=>[op(k+':asc',h+' · ascendente',orden.col===k&&orden.dir==='asc'?k+':asc':''),op(k+':desc',h+' · descendente',orden.col===k&&orden.dir==='desc'?k+':desc':'')]).join('');}
 // Cada clic en el encabezado: ascendente, descendente y de vuelta al orden predeterminado. Vuelve a la página 1.
 function ordenar(col){
  if(!col||!cabeceras.some(c=>c[2]===col))return;
  orden=orden.col!==col?{col,dir:'asc'}:orden.dir==='asc'?{col,dir:'desc'}:{col:'',dir:'asc'};
  pag=0;const sc=$('gq-lista');if(sc)sc.scrollTop=0;pintarOrden();return cargar();
 }
 function ordenLocal(rs){
  if(orden.col!=='recibo')return rs;const s=orden.dir==='desc'?-1:1;
  return rs.map((q,i)=>[q,RANGO_RECIBO[evidencia(q).estado]??RANGO_RECIBO.SIN_VERIFICAR,i]).sort((a,b)=>s*(a[1]-b[1])||a[2]-b[2]).map(x=>x[0]);
 }
 function filas(){return fuente();}
 function rangoInvertido(){const d=String(filtros.consec_desde).trim(),h=String(filtros.consec_hasta).trim();return /^\d{1,18}$/.test(d)&&/^\d{1,18}$/.test(h)&&BigInt(d)>BigInt(h);}
 // Servidor anterior a la marca de escaneo: sin `escaneo_conteos` no hay filtros, orden ni marca por rango de escaneo.
 const sinSoporteEscaneo=()=>!!datos&&!(datos.escaneo_conteos&&typeof datos.escaneo_conteos==='object');
 function alcance(){const t=centros();if(filtros.centro==='TODOS')return t.length?t.map(o=>o.id):[OBRA.id];if(filtros.centro&&t.some(o=>o.id===filtros.centro))return [filtros.centro];return [OBRA.id];}
 function parametros(p,por=POR_PAGINA){
  const f=filtros,d={obra_ids:alcance(),pagina:p,por_pagina:por},q=sinAcentos(f.q.trim());
  if(f.ejercicio)d.ejercicio=Number(f.ejercicio);if(Number(f.semana)>0)d.semana=Number(f.semana);if(f.contratista)d.contratista=f.contratista;
  if(f.estatus)d.estatus=[f.estatus];if(f.trabajador)d.trabajador_id=f.trabajador;if(q)d.q=q;if(f.concepto)d.concepto=f.concepto;
  if(f.origen)d.origen=f.origen;if(f.respaldo)d.respaldo=f.respaldo;if(f.sin_folio)d.sin_folio=true;
  if(f.escaneado)d.escaneado=f.escaneado;if(String(f.consec_desde).trim())d.consecutivo_desde=String(f.consec_desde).trim();if(String(f.consec_hasta).trim())d.consecutivo_hasta=String(f.consec_hasta).trim();if(f.papelera&&typeof esAdmin==='function'&&esAdmin())d.incluir_papelera=true;
  if(orden.col&&orden.col!=='recibo')d.orden={columna:orden.col,direccion:orden.dir};
  return d;
 }
 async function consultar(){
  const c=ctx;if(!vigente(c))return;const t=++consulta,pedido=parametros(pag),firma=JSON.stringify(pedido);
  const p=$('gq-progreso');if(p&&!ocupado)p.textContent='Consultando cheques…';
  let d=null,error=null;try{d=await servicio().listar(pedido);}catch(e){error=e;}
  if(!vigente(c)||t!==consulta||firma!==JSON.stringify(parametros(pag)))return;
  if(error){fallo=textoError(error);}
  else if(!d.filas.length&&pag>0&&d.total>0){pag=Math.max(0,Math.ceil(d.total/d.por_pagina)-1);repetir=true;return;}
  else{datos=d;fallo=null;}
  if($('gq-progreso')&&!ocupado)$('gq-progreso').textContent='';
  opcionesDinamicas();pintar();pintarConteos();
 }
 function cargar(){
  if(enVuelo){repetir=true;return enVuelo;}
  const p=(async()=>{try{do{repetir=false;await consultar();}while(repetir&&vigente(ctx));}finally{if(enVuelo===p)enVuelo=null;}})();
  enVuelo=p;return p;
 }
 function op(v,n,actual){return `<option value="${escape(v)}" ${String(v)===String(actual)?'selected':''}>${escape(n)}</option>`;}
 function opcionesContratista(){
  const s=new Set([...(WORKERS||[]).map(w=>w.contratista),...fuente().map(q=>q.contratista),filtros.contratista].filter(Boolean));
  return op('','Todos',filtros.contratista)+[...s].sort((a,b)=>String(a).localeCompare(String(b),'es-MX')).map(v=>op(v,v,filtros.contratista)).join('');
 }
 function opcionesTrabajador(){
  const curp=c=>{const s=String(c||'');return s.length>=6?s.slice(0,4)+'••••••'+s.slice(-2):'';};
  return op('','Todos',filtros.trabajador)+(WORKERS||[]).slice().sort((a,b)=>(Number(a.no_trab)||9e9)-(Number(b.no_trab)||9e9))
   .map(w=>op(w.id,`#${w.no_trab??'—'} ${fullName(w)}${curp(w.curp)?' · '+curp(w.curp):''}`,filtros.trabajador)).join('');
 }
 function opcionesDinamicas(){const s=$('gq-contratista');if(s&&document.activeElement!==s)s.innerHTML=opcionesContratista();}
 function montar(host,herramientas={}){const c={obra:OBRA?.id,user:USER?.id};if(!c.obra||!c.user)return;if(ctx?.obra!==c.obra||ctx?.user!==c.user){salir();ctx=c;filtros=base();orden={col:'',dir:'asc'};pag=0;datos=null;fallo=null;revision.clear();}cerrarMenu(false);root=$(host);if(!root)return;
  accesos=herramientas;const anio=new Date().getFullYear(),varios=centros().length>1,admin=typeof esAdmin==='function'&&esAdmin();
  root.innerHTML=`${ESTILO}<div class="gq-superior"><div class="gq-acciones" aria-label="Acciones de cheques">${button('＋ Nuevo cheque','nuevo')}${button('Pendientes y prerregistro','pendientes')}${button('Expedir varios…','folios-lote')}${button('Entregar varios…','entrega-lote')}${button('Marcar escaneados…','escaneo-lote')}${button('Verificar recibos de la lista','verificar')}${button('Revisar fuentes','fuentes-lista')}${button('Detener','detener')}
   <button type="button" class="btn" data-gq="herramientas" aria-haspopup="menu" aria-expanded="false" aria-controls="gq-menu">Herramientas <span aria-hidden="true">▾</span></button>
   ${typeof iaDisponible==='function'&&iaDisponible()?button('Asistente','asistente'):''}</div>
   <div class="stats" id="gq-stats" aria-label="Resumen de cheques con los filtros actuales"></div><button type="button" class="gq-folios-aviso" id="gq-folios" data-gq="folios-aviso" hidden></button></div>
   <div class="gq-filtros${filtrosAbiertos||['ejercicio','centro','contratista','trabajador','concepto','origen','respaldo','escaneado','consec_desde','consec_hasta','papelera'].some(k=>filtros[k])?' gq-abiertos':''}"><label class="gq-buscar">Buscar<input type="search" id="gq-q" aria-label="Buscar cheques" placeholder="Número, nombre, CURP o folio" value="${escape(filtros.q)}"></label>
   <label>Ejercicio<select id="gq-ejercicio">${op('','Todos',filtros.ejercicio)}${[anio,anio-1,anio-2].map(y=>op(y,y,filtros.ejercicio)).join('')}</select></label>
   <label>Semana<input type="number" id="gq-semana" min="1" inputmode="numeric" placeholder="Todas" value="${escape(filtros.semana)}"></label>
   ${varios?`<label>Centro<select id="gq-centro">${op('','Este centro',filtros.centro)}${op('TODOS','Todos los visibles',filtros.centro)}${centros().filter(o=>o.id!==OBRA.id).map(o=>op(o.id,o.nombre,filtros.centro)).join('')}</select></label>`:''}
   <label>Contratista<select id="gq-contratista">${opcionesContratista()}</select></label>
   <label>Trabajador<select id="gq-trabajador">${opcionesTrabajador()}</select></label>
   <label>Estatus<select id="gq-estatus">${op('','Todos',filtros.estatus)}${ESTATUS.map(v=>op(v,v,filtros.estatus)).join('')}</select></label>
   <label>Concepto<select id="gq-concepto">${op('','Todos',filtros.concepto)}${op('NOMINA','Nómina',filtros.concepto)}${op('FINIQUITO','Finiquito',filtros.concepto)}</select></label>
   <label>Origen<select id="gq-origen">${op('','Todos',filtros.origen)}${Object.entries(ORIGENES).map(([v,n])=>op(v,n,filtros.origen)).join('')}</select></label>
   <label>Respaldo<select id="gq-respaldo">${op('','Todos',filtros.respaldo)}${op('SIN_PAGO','Sin pago bancario',filtros.respaldo)}${op('CON_PAGO','Con pago bancario',filtros.respaldo)}</select></label>
   <label>Escaneo<select id="gq-escaneado">${op('','Todos',filtros.escaneado)}${op('NO','Por escanear',filtros.escaneado)}${op('SI','Escaneados',filtros.escaneado)}</select></label>
   <label class="gq-consec-filtro">Consecutivo del<input type="text" id="gq-consec_desde" inputmode="numeric" maxlength="18" autocomplete="off" placeholder="Inicio" value="${escape(filtros.consec_desde)}"></label>
   <label class="gq-consec-filtro">al<input type="text" id="gq-consec_hasta" inputmode="numeric" maxlength="18" autocomplete="off" placeholder="Fin" aria-label="Consecutivo final" value="${escape(filtros.consec_hasta)}"></label>
   <label class="gq-orden-movil">Ordenar<select id="gq-ordenar">${opcionesOrden()}</select></label>
   <label><input type="checkbox" id="gq-sin_folio" style="width:auto" ${filtros.sin_folio?'checked':''}> Sin folio</label>
   ${admin?`<label><input type="checkbox" id="gq-papelera" style="width:auto" ${filtros.papelera?'checked':''}> Incluir papelera</label>`:''}
   <button type="button" class="btn gq-mas-filtros" data-gq="mas-filtros">Más o menos filtros</button>${button('Limpiar filtros','limpiar')}</div>
   <div id="gq-lista" class="gq-lista" tabindex="0" role="region" aria-label="Lista desplazable de cheques"><table class="gq-tabla"><thead><tr>${cabeceras.map(cabecera).join('')}</tr></thead><tbody id="gq-tbody"></tbody></table></div>
   <footer class="gq-pie"><span id="gq-resultados"></span><span id="gq-progreso" role="status" aria-live="polite"></span><div id="gq-pagina" class="lista-pagina" aria-label="Páginas de cheques" hidden></div></footer>`;
  root.onclick=e=>{const b=e.target.closest('[data-gq]');if(b)despachar(b);};
  root.onkeydown=e=>{
   const b=e.target.closest('[aria-haspopup="menu"]');
   if(b&&['ArrowDown','ArrowUp'].includes(e.key)&&!b.disabled){e.preventDefault();abrirMenu(b,e.key==='ArrowUp');}
  };
  for(const key of Object.keys(base())){const e=$('gq-'+key);if(!e)continue;
   const aplicar=()=>{const v=e.type==='checkbox'?e.checked:e.value;if(filtros[key]===v)return;filtros[key]=v;pag=0;$('gq-lista').scrollTop=0;cargar();};
   if(key==='q'){e.oninput=()=>{clearTimeout(espera);espera=setTimeout(aplicar,350);};e.onchange=()=>{clearTimeout(espera);aplicar();};e.onkeydown=ev=>{if(ev.key==='Enter'){clearTimeout(espera);aplicar();}};}
   else if(key==='semana'){e.onchange=()=>{if(e.value&&!semanaValida(e.value)){toast('Escribe el número de semana del centro (por ejemplo, 54).','err');return;}aplicar();};}
   else if(key==='consec_desde'||key==='consec_hasta'){e.onchange=()=>{e.value=e.value.trim();
    // Texto no numérico: se avisa y el cuadro vuelve al valor aplicado (lo que se ve es lo que filtra y exporta).
    if(!/^\d{0,18}$/.test(e.value)){toast('Escribe el consecutivo sólo con números (por ejemplo 0000701).','err');e.value=filtros[key];return;}
    aplicar();if(rangoInvertido())toast('El consecutivo inicial es mayor que el final: corrige el rango.','err');};}
   else e.onchange=aplicar;
  }
  const ordSel=$('gq-ordenar');if(ordSel)ordSel.onchange=()=>{const [col,dir]=String(ordSel.value||'').split(':');
   if((col&&!cabeceras.some(c=>c[2]===col))||(sinSoporteEscaneo()&&['consecutivo','escaneo'].includes(col))){ordSel.value=orden.col?orden.col+':'+orden.dir:'';return;}
   orden=col?{col,dir:dir==='desc'?'desc':'asc'}:{col:'',dir:'asc'};pag=0;$('gq-lista').scrollTop=0;pintarOrden();cargar();};
  pintar();pintarConteos();contadorFolios();return cargar();
 }
 // Saltos sin justificar del centro, siempre a la vista (no un aviso que se va). Se relee al montar y al cambiar folios.
 function contadorFolios(ms=0){if(typeof cfContador!=='function')return;clearTimeout(esperaFolios);if(!ms)return void cfContador();esperaFolios=setTimeout(cfContador,ms);}
 function estadoFisico(c){
  // Los folios se repiten aquí a propósito: quedan junto al marcador de Escaneo aunque la tabla se desplace a la derecha.
  const folios=c.num_cheque||c.consecutivo?`<small class="gq-folios" style="display:block">Núm. ${folio(c.num_cheque,'Sin número de cheque')} · Consec. ${folio(c.consecutivo,'Sin consecutivo')}</small>`:'<small class="gq-folios" style="display:block">Sin folios</small>';
  return `<span class="badge ${escape(c.estatus)}">${escape(c.estatus)}</span>${c.eliminado?' <small>En papelera</small>':''}${folios}`;
 }
 function consecutivoCelda(c){
  return `<b class="gq-consec-n">${folio(c.consecutivo,'Sin consecutivo')}</b><small style="display:block">Núm. ${folio(c.num_cheque,'Sin número de cheque')}</small>`;
 }
  const quien=v=>String(v||'').split('@')[0];
 // Estado de escaneo que calcula el servidor; sin `escaneo` (servidor anterior) no se ofrece marcar.
 function escaneoDe(c){const e=c?.escaneo;return e&&typeof e==='object'&&ESCANEO[e.estado]?e:null;}
 function escaneoTexto(c){
  const e=escaneoDe(c);if(!e)return 'Sin información de escaneo';
  const cuando=[fechaMx(e.en),quien(e.por)].filter(Boolean).join(' por ');
  if(e.estado==='ESCANEADO')return 'Escaneado'+(cuando?' el '+cuando:'')+(e.nota?' · '+e.nota:'');
  if(e.estado==='REVISAR')return `Se escaneó con Núm. ${e.num_cheque||'—'} · Consec. ${e.consecutivo||'—'}${cuando?' el '+cuando:''}; los folios cambiaron: vuelve a escanearlo`;
  if(e.estado==='POR_ESCANEAR')return 'Por escanear';
  return c.eliminado?'En papelera, sin marca de escaneo':'Sin folios: no hay cheque físico que escanear';
 }
 // Marcador al estilo del aviso IMSS del padrón: botón cuando el servidor permite marcar o quitar la marca.
 function escaneoCelda(c,movil=false){
  const e=escaneoDe(c);if(!e)return movil?'':'<span class="acuse-mark na">—</span>';
  // En el teléfono «Estado físico» ya dice «Sin folios»: no se repite.
  if(movil&&e.estado==='NO_APLICA')return '';
  const [cls,etq]=ESCANEO[e.estado],texto=escaneoTexto(c),ocupada=escaneando.has(c.id);
  const fecha=e.estado==='ESCANEADO'&&e.en?`<small class="gq-escaneo-fecha">${escape(fechaMx(e.en))}${e.por?' · '+escape(quien(e.por)):''}</small>`:'';
  const etiqueta=e.estado==='NO_APLICA'&&c.eliminado?'— En papelera':etq;
  const accion=permiso()&&(e.estado==='ESCANEADO'?e.puede_quitar===true:e.puede_marcar===true);
  const ayuda=accion?(e.estado==='ESCANEADO'?' · clic para quitar la marca':' · clic para marcarlo escaneado'):'';
  const chip=accion?`<button type="button" class="acuse-mark ${cls} gq-escaneo-chip" data-gq="${movil?'escaneo-movil':'escaneo'}" data-id="${escape(c.id)}" aria-pressed="${e.estado==='ESCANEADO'}" title="${escape(texto+ayuda)}" aria-label="${escape(etiqueta.replace(/^[✓⚠—]\s*/,'')+' · '+folioDe(c)+ayuda)}"${ocupada?' aria-disabled="true" aria-busy="true"':''}>${escape(etiqueta)}</button>`
   :`<span class="acuse-mark ${cls}" title="${escape(texto)}">${escape(etiqueta)}</span>`;
  return chip+fecha;
 }
 function origen(c){
  const o=c.obligacion;
  return `${escape(ORIGENES[c.origen]||c.origen||'Sin origen')}${o?.id?`<small style="display:block">Obligación ${escape(textoEstado(o.estado||''))} · saldo $${money(o.saldo)}</small>`:'<small style="display:block">Sin obligación vinculada</small>'}`;
 }
 function respaldo(c){
  const r=c.respaldo||{},n=Number(r.pagos_exitosos)||0,aplicado=typeof r.aplicado==='number'||/^\d/.test(String(r.aplicado??''))?Number(r.aplicado):r.aplicado?null:0;
  const nota=aplicado===0?'':`<small style="display:block">Aplicado a la obligación${aplicado?' $'+money(aplicado):''}</small>`;
  return (n?`${n} pago${n===1?'':'s'} bancario${n===1?'':'s'} exitoso${n===1?'':'s'}`:'Sin pago bancario')+nota;
 }
 function fila(c){
  const repo=c.reposicion||{},otro=id=>fuente().find(q=>q.id===id)||CHEQUES.find(q=>q.id===id);
  const nota=repo.original_id?`<small style="display:block">Reposición del cheque ${escape(otro(repo.original_id)?.num_cheque||String(repo.original_id).slice(0,8))}</small>`:repo.reemplazo_id?`<small style="display:block">Repuesto por otro cheque</small>`:'';
  const propio=c.obra_id===OBRA?.id&&!c.eliminado;
  return `<tr data-cheque="${escape(c.id)}"${c.eliminado?' data-papelera="1"':''}>
   <td class="gq-sec gq-consec">${consecutivoCelda(c)}</td>
   <td class="gq-nombre"><button type="button" class="gq-trabajador" data-gq="detalle" data-id="${escape(c.id)}" title="Ver detalle"><small>#${escape(c.no_trab??'—')}</small> <b>${escape(c.nombre)}</b></button>${nota}</td>
   <td class="gq-sec">${escape(c.contratista)}</td><td class="gq-sec gq-centro">${escape(c.obra||'')}</td>
   <td class="gq-sec"><b>${escape(periodoBreve(normSem(c.semana),c.obra_id))}</b> <span class="gq-fechas">${escape(periodoTexto(c.periodo))}${c.ejercicio?' · '+escape(c.ejercicio):''}</span></td>
   <td class="gq-sec">${conceptoTexto(c.concepto)}</td><td class="gq-importe">$${money(c.importe)}</td>
   <td class="gq-sec">${origen(c)}</td><td class="gq-sec">${respaldo(c)}</td>
   <td class="gq-estatus">${estadoFisico(c)}<span data-escaneo-movil>${escaneoCelda(c,true)}</span><span data-recibo-movil>${fiscal(c,true)}</span></td>
   <td class="gq-sec gq-escaneo" data-escaneo>${escaneoCelda(c)}</td>
   <td class="gq-sec" data-recibo>${fiscal(c)}</td>
   <td class="gq-accion-fija"><div class="gq-acciones-fila">${permiso()?`<button type="button" class="btn gq-captura" data-gq="captura" data-id="${escape(c.id)}" aria-label="Abrir captura de ${escape(c.nombre)}" title="${propio?'Abrir captura':'Abre su centro para operarlo'}" ${propio?'':'disabled'}><span class="gq-captura-icono" aria-hidden="true">✎</span><span class="gq-captura-texto">Abrir captura</span></button><button type="button" class="btn gq-mas" data-gq="fila-menu" data-id="${escape(c.id)}" aria-label="Acciones de ${escape(c.nombre)}" aria-haspopup="menu" aria-controls="gq-menu" aria-expanded="false">⋯</button>`:'<span aria-label="Sólo consulta">—</span>'}</div></td></tr>`;
 }
 const focus=n=>n?.focus({preventScroll:true});
 function actualizarControles(){
  if(!root)return;const puede=permiso();
  for(const b of root.querySelectorAll('[data-gq="verificar"],[data-gq="fuentes-lista"]'))b.setAttribute('aria-disabled',String(ocupado||!puede));
  for(const b of root.querySelectorAll('[data-gq="nuevo"],[data-gq="verificar"],[data-gq="pendientes"],[data-gq="folios-lote"],[data-gq="entrega-lote"],[data-gq="escaneo-lote"]'))b.hidden=!puede;
  const alta=root.querySelector('[data-gq="nuevo"]');if(alta&&typeof puedeCrearCheque==='function')alta.hidden=!puedeCrearCheque();
  const sinEsc=sinSoporteEscaneo(),lote=root.querySelector('[data-gq="escaneo-lote"]');if(lote&&sinEsc)lote.hidden=true;
  for(const id of ['gq-escaneado','gq-consec_desde','gq-consec_hasta']){const e=$(id);if(e)e.disabled=sinEsc;}
  for(const b of root.querySelectorAll('.gq-tabla [data-gq="ordenar"][data-col="consecutivo"],.gq-tabla [data-gq="ordenar"][data-col="escaneo"]'))b.disabled=sinEsc;
  const ordSel=$('gq-ordenar');if(ordSel)for(const o of ordSel.querySelectorAll('option'))o.disabled=sinEsc&&/^(consecutivo|escaneo):/.test(o.getAttribute('value')||'');
  const fuentes=root.querySelector('[data-gq="fuentes-lista"]');if(fuentes)fuentes.hidden=!puede||!window.PLATINUM_ARCHIVO_RECIBOS;
  const stop=root.querySelector('[data-gq="detener"]');
  if(stop){if(!ocupado&&document.activeElement===stop&&puede)focus(root.querySelector('[data-gq="verificar"]'));stop.hidden=!ocupado||!puede;}
 }
 function conteo(k){const c=datos?.conteos||{},s=c.por_estatus||c.estatus||c,v=s[k];if(v==null)return {n:0,importe:null};return typeof v==='number'?{n:v,importe:null}:{n:Number(v.n??v.total??v.cantidad)||0,importe:v.importe??null};}
 function pintarConteos(){
  const e=$('gq-stats');if(!e)return;if(!datos){e.innerHTML='';return;}
  const t=(cls,k,l)=>{const x=conteo(k);return `<div class="stat ${cls}" data-conteo="${k}"><div class="n">${x.n}</div><div class="l">${l}${x.importe!=null?' · $'+money(x.importe):''}</div></div>`;};
  const ec=datos.escaneo_conteos&&typeof datos.escaneo_conteos==='object'?datos.escaneo_conteos:null;
  const esc=ec?`<div class="stat g" data-conteo="ESCANEADOS" title="Cheques con folio marcados como escaneados (sin la papelera)"><div class="n">${Number(ec.escaneados)||0}</div><div class="l">Escaneados</div></div><div class="stat a" data-conteo="POR_ESCANEAR" title="Cheques con folio sin marca, o escaneados con otros folios"><div class="n">${Number(ec.por_escanear)||0}</div><div class="l">Por escanear</div></div>`:'';
  e.innerHTML=t('a','PENDIENTE','Pendientes')+t('g','EXPEDIDO','Expedidos')+t('b','ENTREGADO','Entregados')+t('r','CANCELADO','Cancelados')+(conteo('PAPELERA').n?t('','PAPELERA','En papelera'):'')+esc+`<div class="stat" data-conteo="TOTAL"><div class="n">${datos.total}</div><div class="l">Total con filtros</div></div>`;
 }
 function pintar(){
  const body=$('gq-tbody'),sc=$('gq-lista'),p=$('gq-pagina');
  if(!root||!vigente(ctx)||!body)return;
  const activo=document.activeElement,origen=menu?.origen,boton=activo&&body.contains(activo)?activo:origen&&body.contains(origen)?origen:null;
  const indice=activo&&p.contains(activo)?Array.from(p.querySelectorAll('button')).indexOf(activo):-1;
  const top=sc.scrollTop,left=sc.scrollLeft;
  if(menu&&origen!==root.querySelector('[data-gq="herramientas"]'))cerrarMenu(false);
  pintarOrden();sc.querySelector('.gq-tabla')?.classList.toggle('gq-un-centro',alcance().length===1);
  const rs=ordenLocal(fuente()),vacio=texto=>`<tr class="gq-vacio"><td colspan="${cabeceras.length}">${texto}</td></tr>`;
  body.innerHTML=fallo&&!datos?vacio(`${escape(fallo)} <button type="button" class="btn" data-gq="actualizar-lista">Reintentar</button>`):!datos?vacio('Consultando cheques…'):rs.length?rs.map(fila).join(''):vacio(rangoInvertido()?'El consecutivo inicial es mayor que el final: corrige el rango.':'No hay cheques con estos filtros.');
  const total=datos?.total||0,por=datos?.por_pagina||POR_PAGINA,paginas=Math.max(1,Math.ceil(total/por));
  $('gq-resultados').textContent=datos?`${total} resultado${total===1?'':'s'}${paginas>1?` · página ${pag+1} de ${paginas}`:''}${fallo?' · no se pudo actualizar: '+fallo:''}`:'';
  p.hidden=paginas<=1;p.innerHTML=paginas>1?`<button type="button" class="btn" data-gq="pagina" data-paso="-1" ${pag===0?'disabled':''}>Anterior</button><span aria-live="polite">${pag*por+1}–${Math.min(total,(pag+1)*por)} de ${total}</span><button type="button" class="btn" data-gq="pagina" data-paso="1" ${pag+1>=paginas?'disabled':''}>Siguiente</button>`:'';
  actualizarControles();
  if(boton){const restaurar=[...body.querySelectorAll('[data-gq]')].find(b=>b.dataset.id===boton.dataset.id&&b.dataset.gq===boton.dataset.gq);focus(restaurar||sc);}
  else if(indice>=0){const botones=[...p.querySelectorAll('button')];focus(botones[indice]?.disabled?botones.find(b=>!b.disabled):botones[indice]||sc);}
  sc.scrollTop=top;sc.scrollLeft=left;
 }
 function motivoOperar(q){return q.obra_id!==OBRA?.id?'Abre el centro '+(q.obra||'del cheque')+' para operarlo.':q.eliminado?'El cheque está en la papelera.':!permiso()?'Tu cuenta es de consulta.':'';}
 function opcionesMenu(b){
  if(b.dataset.gq==='herramientas'){
   const semana=accesos.semanaFlujo?' · '+periodoBreve(Number(accesos.semanaFlujo)):'';
   return [['Exportar Excel','exportar'],['Chequeras de 50','chequeras'],['Datos del centro','centro'],
    ...(accesos.importar?[['Importar recibos PDF y XML'+semana,'importar']]:[]),...(accesos.actualizar?[['Actualizar vista','actualizar']]:[]),
    ...(accesos.preparacion?[['Volver a preparación','preparacion']]:[]),
    ['Leer PDF archivados','tradicional',!permiso()],['Control de folios','folios'],['Reuniones de entrega','reuniones',!permiso()]];
  }
  const q=buscar(b.dataset.id),bloqueo=motivoOperar(q),otro=q.obra_id!==OBRA?.id;
  // Un cheque ya cancelado sin reposición sólo se repone; no se vuelve a cancelar.
  const etiqueta=flag=>flag==='reponer'&&q.estatus==='CANCELADO'?'Reponer':ACCIONES[flag];
  const accionDe=(flag,a)=>{const motivo=bloqueo||(q.puede?.[flag]?'':q.motivo?.[flag]||'No permitido por el servidor.');return [etiqueta(flag),a,!!motivo,motivo];};
  return [['Ver detalle','detalle'],accionDe('capturar','editar'),accionDe('expedir','expedir'),q.estatus==='ENTREGADO'?accionDe('corregir_entrega','corregir-entrega'):accionDe('entregar','entregar'),accionDe('cancelar','cancelar'),accionDe('reponer','cancelar-reponer'),accionDe('eliminar','eliminar'),
   ...(window.PLATINUM_ARCHIVO_RECIBOS?[['Revisar fuentes','fuentes',!permiso()||ocupado||otro]]:[]),
   ['Verificar neto','uno',!permiso()||ocupado||otro]];
 }
 function colocarMenu(){
  if(!menu)return;
  const {origen,panel}=menu;
  if(!origen.isConnected){cerrarMenu(false);return;}
  const a=origen.getBoundingClientRect(),vp=window.visualViewport;
  const izq=vp?.offsetLeft||0, arriba=vp?.offsetTop||0;
  const derecha=izq+(vp?.width||window.innerWidth||document.documentElement.clientWidth||1320);
  const abajo=arriba+(vp?.height||window.innerHeight||document.documentElement.clientHeight||625);
  const borde=8,distancia=4;
  const sc=origen.closest('.gq-lista')?.getBoundingClientRect();
  const centro=(a.top+a.bottom)/2;
  if(centro<Math.max(arriba,sc?.top??arriba)||centro>Math.min(abajo,sc?.bottom??abajo)){cerrarMenu();return;}
  panel.style.maxWidth=Math.max(0,derecha-izq-2*borde)+'px';
  panel.style.maxHeight=Math.max(0,abajo-arriba-2*borde)+'px';
  const p=panel.getBoundingClientRect();
  const x=Math.max(izq+borde,Math.min(a.right-p.width,derecha-p.width-borde));
  const y=a.bottom+distancia+p.height<=abajo-borde?a.bottom+distancia:a.top-p.height-distancia;
  panel.style.left=x+'px';
  panel.style.top=Math.max(arriba+borde,Math.min(y,abajo-p.height-borde))+'px';
 }
 function cerrarMenu(devolver=true){
  if(!menu)return;
  const {origen,panel}=menu;
  menu=null;
  document.removeEventListener('pointerdown',fueraMenu,true);
  document.removeEventListener('focusin',fueraMenu,true);
  window.removeEventListener('scroll',colocarMenu,true);
  window.removeEventListener('resize',colocarMenu);
  window.visualViewport?.removeEventListener('resize',colocarMenu);
  window.visualViewport?.removeEventListener('scroll',colocarMenu);
  origen.setAttribute('aria-expanded','false');panel.remove();
  if(devolver&&origen.isConnected)focus(origen);
 }
 function fueraMenu(e){if(menu&&!menu.panel.contains(e.target)&&!menu.origen.contains(e.target))cerrarMenu(false);}
 function abrirMenu(origen,ultimo=false){
  if(menu?.origen===origen){cerrarMenu();return;}
  cerrarMenu(false);
  const panel=document.createElement('div');
  panel.id='gq-menu';panel.className='gq-menu';panel.setAttribute('role','menu');
  panel.setAttribute('aria-label',origen.getAttribute('aria-label')||'Herramientas de cheques');
  panel.innerHTML=opcionesMenu(origen).map(([texto,accion,disabled,motivo])=>`<button type="button" role="menuitem" tabindex="-1" data-gq="${accion}" ${origen.dataset.id?`data-id="${escape(origen.dataset.id)}"`:''} ${disabled?'disabled':''} ${motivo?`title="${escape(motivo)}"`:''}>${texto}${motivo?`<small class="gq-motivo" style="display:block;font-weight:400">${escape(motivo)}</small>`:''}</button>`).join('');
  const opciones=[...panel.querySelectorAll('button:not(:disabled)')];
  if(!opciones.length)return;
  menu={origen,panel};origen.setAttribute('aria-expanded','true');document.body.appendChild(panel);
  panel.onclick=e=>{const b=e.target.closest('[data-gq]');if(b&&!b.disabled){cerrarMenu();despachar(b);}};
  panel.onkeydown=e=>{
   if(e.key==='Escape'||e.key==='Tab'){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();}cerrarMenu();return;}
   if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
   e.preventDefault();
   const i=opciones.indexOf(document.activeElement);
   const k=e.key==='Home'?0:e.key==='End'?opciones.length-1:(i+(e.key==='ArrowDown'?1:-1)+opciones.length)%opciones.length;
   focus(opciones[k]);
  };
  document.addEventListener('pointerdown',fueraMenu,true);
  document.addEventListener('focusin',fueraMenu,true);
  window.addEventListener('scroll',colocarMenu,true);
  window.addEventListener('resize',colocarMenu);
  window.visualViewport?.addEventListener('resize',colocarMenu);
  window.visualViewport?.addEventListener('scroll',colocarMenu);
  colocarMenu();
  if(menu)focus(ultimo?opciones.at(-1):opciones[0]);
 }
 function despachar(b){
  if(b.disabled||b.getAttribute('aria-disabled')==='true')return;
  Promise.resolve(accion(b)).catch(e=>toast(e.message,'err'));
 }
 function detalle(titulo,pares,extra=''){
  return modal(`<div class="m-head"><h2>${escape(titulo)}</h2><button type="button" class="x" onclick="closeModal()" aria-label="Cerrar detalle">×</button></div>
   <div class="m-body"><dl>${pares.map(([k,v])=>`<div class="kv"><dt>${escape(k)}</dt><dd>${escape(v===''?'—':v??'—')}</dd></div>`).join('')}</dl>${extra}</div>`,'md');
 }
 function detalleCheque(q){
  const r=evidencia(q),local=CHEQUES.find(x=>x.id===q.id)||{},h={...local,...q},o=q.obligacion||{},repo=q.reposicion||{},rs=q.respaldo||{};
  const otro=id=>{const x=fuente().find(c=>c.id===id)||CHEQUES.find(c=>c.id===id);return x?`${x.num_cheque||'sin número'} · consecutivo ${x.consecutivo||'—'} · ${x.estatus}`:String(id).slice(0,8);};
  const motivos=Object.entries(ACCIONES).filter(([k])=>q.puede&&!q.puede[k]&&q.motivo?.[k]).map(([k,n])=>`<li><b>${escape(k==='reponer'&&q.estatus==='CANCELADO'?'Reponer':n)}:</b> ${escape(q.motivo[k])}</li>`).join('');
  const historial=Array.isArray(q.historial)&&q.historial.length?q.historial.map(e=>`<li>${escape([fechaCorta(e.fecha||e.en),e.accion||e.evento,e.motivo,e.por||e.usuario].filter(Boolean).join(' · '))}</li>`).join(''):
   [h.created_at?`<li>Creado ${escape(fechaCorta(h.created_at))}${h.creado_por?' por '+escape(h.creado_por):''}</li>`:'',h.updated_at?`<li>Última actualización ${escape(fechaCorta(h.updated_at))}${h.actualizado_por?' por '+escape(h.actualizado_por):''}</li>`:'',
    h.observaciones?`<li>Observaciones: ${escape(h.observaciones)}</li>`:'',h.eliminado?`<li>Retirado ${escape(fechaCorta(h.eliminado_en))}${h.eliminado_por?' por '+escape(h.eliminado_por):''}: ${escape(h.motivo_eliminado||'sin motivo')}</li>`:''].join('');
  return detalle(q.nombre,[['Número de trabajador',q.no_trab],['Contratista',q.contratista],['Centro',q.obra],['Semana',periodoBreve(normSem(q.semana),q.obra_id)],['Ejercicio',q.ejercicio],['Periodo',periodoTexto(q.periodo)],['Concepto',conceptoTexto(q.concepto)],['Importe','$'+money(q.importe)],
   ['Estatus del cheque',q.estatus+(q.eliminado?' · en papelera':'')],['Número de cheque',q.num_cheque],['Consecutivo',q.consecutivo],['Escaneo',escaneoTexto(q)],['Origen',ORIGENES[q.origen]||q.origen],
   ['Obligación',o.id?`${conceptoTexto(o.tipo)} · ${textoEstado(o.estado||'')||'sin estado'} · importe $${money(o.importe)} · saldo $${money(o.saldo)}`:'Sin obligación vinculada'],
   ['Respaldo bancario',(Number(rs.pagos_exitosos)||0)+' pago(s) exitoso(s)'+(Number(rs.aplicado)>0?' · aplicado $'+money(rs.aplicado):rs.aplicado===true?' · aplicado':'')],
   ...(repo.original_id?[['Reposición del cheque',otro(repo.original_id)]]:[]),...(repo.reemplazo_id?[['Repuesto por',otro(repo.reemplazo_id)]]:[]),
   ['Recibo',etiquetasFiscal[r.estado]],['Resultado de verificación',r.texto],['Fuente',r.origen]],
   `${motivos?`<h3>Acciones no disponibles</h3><ul>${motivos}</ul>`:''}<h3>Historial</h3><ul>${historial||'<li>Sin movimientos registrados.</li>'}</ul>`);
 }
 function detener(){
  token++;ocupado=false;
  if($('gq-progreso'))$('gq-progreso').textContent='Verificación detenida.';
  actualizarControles();
 }
 async function verificar(qs,progreso){if(ocupado)return;if(!permiso())throw Error('Tu cuenta es de consulta');qs=qs.filter(q=>q.obra_id===OBRA?.id&&!q.eliminado);if(!qs.length)throw Error('No hay cheques de este centro en la selección');const c=ctx,t=++token;ocupado=true;actualizarControles();let n=0;try{for(const q of qs){if(!vigente(c)||t!==token||!permiso())return;const textoProgreso=`Verificando ${++n} de ${qs.length}…`,node=$('gq-progreso');if(node){node.textContent=textoProgreso;node.title=q.nombre;}progreso?.(textoProgreso);
   const origenFila={importe:cents(q.importe),version:q.updated_at,fuente:huellaFiscal(q)};
   const r=await chqResolverNeto({...(CHEQUES.find(x=>x.id===q.id)||{}),...q},{diagnostico:false});if(!vigente(c)||t!==token)return;
   const tieneFiscal=!!r.cfdi_prioritario||/PDF.*TIMBRADO|XML|CFDI/i.test(r.origen||'');let estado='REVISAR',texto=r.error||'Sin recibo fiscal verificable';
   if(!r.error&&tieneFiscal){estado=origenFila.importe===cents(r.neto)?'COINCIDE':'DIFERENCIA';texto=estado==='COINCIDE'?'✓ Cuadra al centavo':'Diferencia: recibo $'+money(r.neto);}
   else if(!r.error)texto='Sólo NOI disponible: falta CFDI verificable';
   revision.set(q.id,{estado,texto,origen:r.origen,...origenFila});
   const fila=[...$('gq-tbody').querySelectorAll('[data-cheque]')].find(x=>x.dataset.cheque===q.id);
   const actual=fila&&fuente().find(x=>x.id===q.id&&!x.eliminado);
   if(fila&&actual){fila.querySelector('[data-recibo]').innerHTML=fiscal(actual);fila.querySelector('[data-recibo-movil]').innerHTML=fiscal(actual,true);}
  }}finally{if(t===token)ocupado=false;if(t===token&&vigente(c)&&$('gq-progreso')){const p=$('gq-progreso');p.textContent=`Verificados: ${n}`;p.title='Los importes y folios se conservan.';actualizarControles();}
   // Ordenada por Recibo: se reacomoda una vez al terminar, no fila por fila durante la verificación.
   if(t===token&&vigente(c)&&orden.col==='recibo')pintar();}
 }
 function buscar(id){const q=fuente().find(x=>x.id===id);if(!q)throw Error('El cheque ya no está disponible en esta lista');return q;}
 function operable(id){const q=buscar(id),m=motivoOperar(q);if(m)throw Error(m);return q;}
 // Todas las páginas con los filtros vigentes (exportación y revisión global); el servidor limita cada página a 200.
 async function todas(){const c=ctx,out=[];for(let p=0;p<500;p++){const d=await servicio().listar(parametros(p,200));if(!vigente(c))throw Error('Cambió el centro durante la consulta.');out.push(...d.filas);if(out.length>=d.total||!d.filas.length)break;}return out;}
 async function exportar(){
  const rs=await todas();
  exportCheques(rs.map(q=>{const l=CHEQUES.find(x=>x.id===q.id)||{};return {...q,puesto:l.puesto??q.puesto??'',curp:l.curp??q.curp??'',periodo:periodoTexto(q.periodo)};}));
 }
 async function revisarFuentes(id,visible=()=>true,volver=null){
  if(ocupado||!permiso())return;
  const c=ctx,q=operable(id),lector=window.PLATINUM_ARCHIVO_RECIBOS;
  const datosFuente=await lector.cotejar({...(CHEQUES.find(x=>x.id===q.id)||{}),...q});
  if(vigente(c)&&permiso()&&visible())return lector.abrirCheque(q,datosFuente,async()=>{
   if(!vigente(c)||!visible()||!permiso())return;
   await verificar([buscar(id)]);
   volver?.();
  },!!volver);
 }
 async function revisarLista(){
  const c=ctx,lista=(await todas()).filter(q=>q.obra_id===OBRA?.id&&!q.eliminado);
  if(!vigente(c))return;if(!lista.length)throw Error('No hay cheques de este centro en la selección');
  modal(`<div class="m-head"><h2>Revisar fuentes de cheques</h2><button type="button" class="x" onclick="closeModal()" aria-label="Cerrar revisión">×</button></div>
   <div class="m-body" id="gq-fuentes-lista"><p class="fhint">${lista.length} cheque(s) según los filtros al abrir. Consulta el cotejo PDF, XML y NOI de cada cheque.</p>
   <div class="gq-revision-acciones"><button type="button" class="btn" data-revision="verificar">Verificar selección</button><button type="button" class="btn" data-revision="detener" hidden>Detener</button>
   <span data-revision-progreso role="status" aria-live="polite"></span></div>
   <p data-revision-totales></p><div class="gq-revision-tabla"><table aria-label="Fuentes de los cheques seleccionados"><thead><tr><th>Trabajador</th><th>Semana</th><th>Recibo</th><th>Fuente y resultado</th><th>Detalle</th></tr></thead><tbody></tbody></table></div>
   <div class="lista-pagina" data-revision-paginas aria-label="Páginas de la revisión" hidden></div></div>`,'xl');
  const panel=$('gq-fuentes-lista'),visible=()=>vigente(c)&&$('gq-fuentes-lista')===panel;
  const avance=panel.querySelector('[data-revision-progreso]'),ver=panel.querySelector('[data-revision="verificar"]'),stop=panel.querySelector('[data-revision="detener"]');
  const orden=['DIFERENCIA','REVISAR','SIN_VERIFICAR','COINCIDE'];
  let abriendo=false;
  function pintarRevision(){
   if(!visible())return;
   const grupos=Object.fromEntries(orden.map(estado=>[estado,[]]));
   for(const q of lista){const r=evidencia(q);grupos[r.estado].push({q,r});}
   panel.querySelector('[data-revision-totales]').textContent=orden.map(estado=>etiquetasFiscal[estado]+' '+grupos[estado].length).join(' · ');
   const filasRev=orden.flatMap(estado=>grupos[estado]),paginas=panel.querySelector('[data-revision-paginas]');
   const vista=window.PLATINUM_DATOS?.pagina('cheques-fuentes',filasRev,paginas,JSON.stringify(lista.map(q=>q.id)),pintarRevision,70)??filasRev;
   panel.querySelector('tbody').innerHTML=vista.map(({q,r})=>`<tr><td>#${escape(q.no_trab)} ${escape(q.nombre)}</td><td>${escape(periodoBreve(normSem(q.semana),q.obra_id))}</td><td>${fiscal(q)}</td><td>${escape([r.origen,r.texto].filter(Boolean).join(' · '))}</td><td><button type="button" class="btn" data-revision-id="${escape(q.id)}">Abrir fuentes</button></td></tr>`).join('');
  }
  panel.onclick=async e=>{
   const b=e.target.closest('button');
   if(!b||!visible()||!permiso())return;
   try{
    if(b===stop){detener();avance.textContent='Verificación detenida.';return;}
    if(ocupado||abriendo)return;
    if(b.dataset.revisionId){
     abriendo=true;b.disabled=true;
     try{await revisarFuentes(b.dataset.revisionId,visible,pintarRevision);}finally{abriendo=false;b.disabled=false;}
    }
    if(b===ver){
     ver.disabled=true;stop.hidden=false;
     try{await verificar(lista,texto=>{if(visible())avance.textContent=texto;});}
     finally{ver.disabled=false;stop.hidden=true;if(visible())avance.textContent=$('gq-progreso')?.textContent||'';pintarRevision();}
    }
   }catch(error){if(visible())avance.textContent=textoError(error);}
  };
  pintarRevision();
 }
 // Folios físicos: CAPTURAR_FOLIOS con versión del servidor. 15/12/2026: con número y consecutivo un cheque PENDIENTE queda
 // EXPEDIDO en la misma operación (si no procede, no se guarda nada); corregir folios de un EXPEDIDO conserva su estatus.
 async function guardarFolios(id,numero,consecutivo,version=null){
  if(!permiso())throw Error('Tu cuenta es de consulta');const c={obra:OBRA?.id,user:USER?.id};
  const q=fuente().find(x=>x.id===id&&x.obra_id===c.obra&&!x.eliminado)||CHEQUES.find(x=>x.id===id&&x.obra_id===c.obra&&!x.eliminado);if(!q)throw Error('Actualiza el cheque antes de capturar folios');
  markWrite();const out=await servicio().capturarFolios({id:q.id,version:version??q.version??q.updated_at,estatus:q.estatus},numero,consecutivo);
  if(out.obra_id!==q.obra_id||cents(out.importe)!==cents(q.importe)||out.trabajador_id!==q.trabajador_id)throw Error('Respuesta incompleta al capturar folios; actualiza la lista');
  if(OBRA?.id===c.obra&&USER?.id===c.user){
   // La respuesta es un resumen: se combina con la fila local completa.
   const i=CHEQUES.findIndex(x=>x.id===q.id);
   if(i>=0){const fila={...CHEQUES[i],num_cheque:out.num_cheque,consecutivo:out.consecutivo,estatus:out.estatus,updated_at:out.version??out.updated_at};window.PLATINUM_DATOS?.aplicar({table:'cheques',eventType:'UPDATE',new:fila});const j=CHEQUES.findIndex(x=>x.id===q.id);if(j>=0)CHEQUES[j]=fila;}
   const f=datos?.filas.find(x=>x.id===q.id);if(f)Object.assign(f,{num_cheque:out.num_cheque,consecutivo:out.consecutivo,estatus:out.estatus,updated_at:out.version??out.updated_at,version:out.version??out.updated_at});
   revision.delete(q.id);contadorFolios(700);
  }
  return out;
 }
 function editar(id){if(!permiso())throw Error('Tu cuenta es de consulta');if(ctx?.obra!==OBRA?.id||ctx?.user!==USER?.id){salir();ctx={obra:OBRA?.id,user:USER?.id};}
  const q=fuente().find(x=>x.id===id)||CHEQUES.find(x=>x.id===id&&x.obra_id===OBRA?.id&&!x.eliminado);if(!q)throw Error('El cheque ya no está disponible en esta lista');
  if(q.puede&&!q.puede.capturar)throw Error(q.motivo?.capturar||'El servidor no permite capturar folios en este cheque.');const c=ctx;
  modal(`<div class="m-head"><h2>Capturar folios · ${escape(q.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div><div class="m-body"><p>${escape(periodoBreve(normSem(q.semana),q.obra_id))} · $${money(q.importe)} · ${escape(q.estatus)}. ${q.estatus==='PENDIENTE'?'Al guardar número y consecutivo el cheque pasa a <b>EXPEDIDO</b> automáticamente: el servidor valida el importe contra NOI o recibo y que la obligación no esté pagada; si no procede, no se guarda nada.':`Corrección de folios: el cheque sigue ${escape(q.estatus)}.`} La entrega se confirma en la reunión o con «Marcar entregado».</p><label>Número de cheque<input id="gf-numero" value="${escape(q.num_cheque)}" maxlength="80"></label><label>Consecutivo<input id="gf-consecutivo" value="${escape(q.consecutivo)}" maxlength="80"></label><p id="gf-sugerido" class="fhint"></p><p id="gf-error" role="alert"></p></div><div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button><button class="btn dark" id="gf-guardar">${q.estatus==='PENDIENTE'?'Guardar y expedir':'Guardar folios'}</button></div>`,'md');
  if(!q.num_cheque&&!q.consecutivo&&typeof cfSugerirEn==='function')cfSugerirEn(q.obra_id,'gf-numero','gf-consecutivo','gf-sugerido');
  const form=$('gf-guardar');form.onclick=async()=>{if(OBRA?.id!==q.obra_id||!permiso()||form.disabled)return;const numero=$('gf-numero').value.trim(),consecutivo=$('gf-consecutivo').value.trim();
   if(!numero!==!consecutivo){$('gf-error').textContent='Captura número y consecutivo juntos.';return;}
   const version=q.version??q.updated_at;
   await guardando(form,async()=>{
    let m;try{const out=await guardarFolios(q.id,numero,consecutivo,version);
     m=out.expedido?(typeof chqMensajeExpedido==='function'?chqMensajeExpedido(out):{tipo:'ok',texto:'Cheque expedido.'}):{tipo:'ok',texto:`Folios corregidos; el cheque sigue ${out.estatus}.`};
     if(out.expedido)m={...m,texto:m.texto+' La entrega se marca por separado.'};
    }catch(e){const r=await chqTrasError(e,q.id,x=>String(x.num_cheque||'').trim()===numero&&String(x.consecutivo||'').trim()===consecutivo,'','los folios');
     if(!r.q){if($('gf-guardar')===form)$('gf-error').textContent=r.texto;else toast(q.nombre+': '+r.texto,'err');return;}
     chqIncorporar(r.q);m={tipo:'ok',texto:`Los folios ya estaban guardados; el cheque está ${String(r.q.estatus).toLowerCase()}.`};}
    if($('gf-guardar')===form)closeModal();toast(m.texto,m.tipo);if(vigente(c)){pintar();cargar();}
   });};
 }
 // Escaneo (21/12/2026). El servidor valida permisos, centro visible, folio y papelera; aquí sólo se refleja su respuesta.
 function reflejarEscaneo(r){
  if(!datos)return;const porId=new Map((r.resultados||[]).map(x=>[String(x.id).toLowerCase(),x]));
  for(const f of datos.filas){
   const x=porId.get(String(f.id).toLowerCase()),e=escaneoDe(f);if(!x||!e)continue;
   if(['MARCADO','YA_ESCANEADO'].includes(x.resultado)&&x.escaneo)f.escaneo={...e,...x.escaneo,estado:'ESCANEADO',puede_marcar:false,puede_quitar:true};
   else if(['QUITADO','SIN_MARCA'].includes(x.resultado))f.escaneo={estado:e.estado==='NO_APLICA'||f.eliminado?'NO_APLICA':'POR_ESCANEAR',en:null,por:null,num_cheque:null,consecutivo:null,nota:null,puede_marcar:!f.eliminado&&e.estado!=='NO_APLICA',puede_quitar:false};
  }
 }
 function resumenEscaneo(r){
  const partes=[];
  if(r.marcados)partes.push(`${r.marcados} marcado${r.marcados===1?'':'s'} como escaneado${r.marcados===1?'':'s'}`);
  if(r.quitados)partes.push(`${r.quitados} sin marca de escaneo`);
  if(r.sin_cambio)partes.push(`${r.sin_cambio} ya estaba${r.sin_cambio===1?'':'n'} así`);
  if(r.rechazados){const m={SIN_FOLIOS:'sin folios',EN_PAPELERA:'en la papelera',NO_ENCONTRADO:'no disponibles',FOLIO_CAMBIADO:'con folios que cambiaron desde la consulta: revísalos'},c={};for(const x of r.resultados||[])if(m[x.resultado])c[x.resultado]=(c[x.resultado]||0)+1;
   partes.push(`${r.rechazados} no se marcaron (${Object.entries(c).map(([k,n])=>n+' '+m[k]).join(', ')})`);}
  return partes.join(' · ')||'Sin cambios.';
 }
 // `qs`: filas tal como se ven (el servidor compara sus folios con los vigentes antes de marcar).
 async function aplicarEscaneo(qs,escaneado,nota='',progreso=null){
  if(!permiso())throw Error('Tu cuenta es de consulta');const c=ctx;
  const lista=[...new Map(qs.map(q=>[q.id,q])).values()].filter(q=>!escaneando.has(q.id));if(!lista.length)return null;
  for(const q of lista)escaneando.add(q.id);if(vigente(c))pintar();
  try{
   const r=await servicio().marcarEscaneo(lista.map(q=>({id:q.id,num_cheque:q.num_cheque??'',consecutivo:q.consecutivo??''})),escaneado,nota,progreso);
   if(vigente(c)){reflejarEscaneo(r);}
   return r;
  }catch(e){if(e.parcial&&vigente(c))reflejarEscaneo(e.parcial);throw e;}
  // Si mientras tanto se cambió de centro o se volvió a entrar, se repinta y recarga la lista vigente.
  finally{for(const q of lista)escaneando.delete(q.id);if(vigente(ctx)){pintar();cargar();}}
 }
 async function marcarUno(id){
  const q=buscar(id),e=escaneoDe(q);if(!e)throw Error('Actualiza la página: el servidor aún no informa el escaneo de este cheque.');
  const folio=folioDe(q),Folio=folio[0].toUpperCase()+folio.slice(1);
  if(e.estado==='ESCANEADO'){
   if(!e.puede_quitar)throw Error('El servidor no permite quitar esta marca.');
   if(!confirm(`¿Quitar la marca de escaneado del cheque con ${folio} (${q.nombre})?`))return;
   const r=await aplicarEscaneo([q],false);if(r)toast(`${Folio}: ${resumenEscaneo(r)}`,r.quitados?'ok':'err');return r;
  }
  if(!e.puede_marcar)throw Error(q.eliminado?'El cheque está en la papelera.':'El cheque no tiene folios: no hay cheque físico que escanear.');
  const r=await aplicarEscaneo([q],true);if(r)toast(`${Folio}: ${resumenEscaneo(r)}`,r.marcados||r.sin_cambio?'ok':'err');return r;
 }
 // Marcar por rango de consecutivo: vista previa con el centro elegido en los filtros (sin los demás filtros), faltantes del
 // rango y confirmación. Se marcan sólo los que el servidor permite (por escanear o con folio cambiado).
 function escaneoLote(){
  if(!permiso())throw Error('Tu cuenta es de consulta');if(sinSoporteEscaneo())throw Error('El servidor todavía no tiene la marca de escaneo. Actualiza la página más tarde.');
  const c=ctx,obras=alcance(),varios=obras.length>1,conCentro=varios||obras[0]!==OBRA?.id;
  const nombre=id=>centros().find(o=>o.id===id)?.nombre||(id===OBRA?.id?OBRA.nombre:'')||'centro sin nombre';
  const donde=varios?`todos los centros visibles (${obras.length})`:nombre(obras[0]);
  modal(`<div class="m-head"><h2>Marcar cheques escaneados · ${escape(donde)}</h2><button type="button" class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
   <div class="m-body" id="gq-escaneo-lote"><p class="fhint">Escribe el rango de consecutivos que ya escaneaste. Se consideran los cheques con folio de <b>${escape(varios?donde:'el centro '+donde)}</b>, según el filtro Centro de la lista; los demás filtros no se aplican. Revisa la vista previa antes de marcar.</p>
   <div class="gq-filtros"><label>Consecutivo del<input type="text" id="gq-el-desde" inputmode="numeric" maxlength="18" autocomplete="off" value="${escape(filtros.consec_desde)}"></label>
   <label>al<input type="text" id="gq-el-hasta" inputmode="numeric" maxlength="18" autocomplete="off" aria-label="Consecutivo final" value="${escape(filtros.consec_hasta)}"></label>
   <label>Nota (opcional)<input type="text" id="gq-el-nota" maxlength="200" autocomplete="off" placeholder="Ej. carpeta o lote del escáner"></label>
   <button type="button" class="btn" data-el="ver">Ver cheques del rango</button></div>
   <p data-el-resumen role="status" aria-live="polite"></p><div class="gq-revision-tabla" data-el-tabla></div></div>
   <div class="m-foot"><button type="button" class="btn" onclick="closeModal()">Cerrar</button><button type="button" class="btn" data-el="quitar" hidden>Quitar marcas del rango</button><button type="button" class="btn dark" data-el="marcar" disabled>Marcar escaneados</button></div>`,'lg');
  const panel=$('gq-escaneo-lote'),host=panel.closest('.modal,#modal')||panel.parentNode,visible=()=>vigente(c)&&$('gq-escaneo-lote')===panel;
  const q=sel=>host.querySelector(sel),resumen=q('[data-el-resumen]'),tabla=q('[data-el-tabla]'),btnVer=q('[data-el="ver"]'),btnMarcar=q('[data-el="marcar"]'),btnQuitar=q('[data-el="quitar"]');
  let previa=null,trabajando=false;
  const leer=()=>{const d=$('gq-el-desde').value.trim(),h=$('gq-el-hasta').value.trim();
   if(!/^\d{1,18}$/.test(d)||!/^\d{1,18}$/.test(h))throw Error('Escribe el consecutivo inicial y el final sólo con números.');
   if(BigInt(d)>BigInt(h))throw Error('El consecutivo inicial es mayor que el final.');
   return {d,h,nota:$('gq-el-nota').value.trim()};};
  const invalidar=()=>{previa=null;btnMarcar.disabled=true;btnMarcar.textContent='Marcar escaneados';btnQuitar.hidden=true;};
  for(const id of ['gq-el-desde','gq-el-hasta'])$(id).oninput=invalidar;
  async function ver(){
   const {d,h}=leer(),out=[];
   for(let p=0;p*200<LOTE_ESCANEO;p++){
    const r=await servicio().listar({obra_ids:obras,pagina:p,por_pagina:200,consecutivo_desde:d,consecutivo_hasta:h,orden:{columna:'consecutivo',direccion:'asc'}});
    if(!visible())return;if(!(r.escaneo_conteos&&typeof r.escaneo_conteos==='object'))throw Error('El servidor todavía no tiene la marca de escaneo. Actualiza la página más tarde.');out.push(...r.filas);
    if(r.total>LOTE_ESCANEO)throw Error(`El rango tiene ${r.total} cheques; marca como máximo ${LOTE_ESCANEO} a la vez (reduce el rango).`);
    if(out.length>=r.total||!r.filas.length)break;
   }
   const est=f=>escaneoDe(f)?.estado||'SIN_DATO',marcar=out.filter(f=>escaneoDe(f)?.puede_marcar),quitar=out.filter(f=>escaneoDe(f)?.puede_quitar);
   const cuenta=k=>out.filter(f=>est(f)===k).length;
   // Faltantes del rango: consecutivos numéricos que no están en la plataforma (sólo para rangos de hasta 5000 números).
   const ancho=Math.max(d.length,h.length,...out.map(f=>String(f.consecutivo||'').trim().length)),tam=BigInt(h)-BigInt(d)+BigInt(1);
   let faltan=null;if(tam<=BigInt(5000)){const hay=new Set(out.map(f=>String(f.consecutivo||'').trim()).filter(x=>/^\d+$/.test(x)).map(x=>BigInt(x).toString()));faltan=[];
    for(let i=BigInt(d);i<=BigInt(h);i++)if(!hay.has(i.toString()))faltan.push(i.toString().padStart(ancho,'0'));}
   previa={d,h,marcar,quitar:quitar.filter(f=>est(f)==='ESCANEADO')};
   resumen.textContent=`${out.length} cheque${out.length===1?'':'s'} con consecutivo del ${d} al ${h}: ${cuenta('POR_ESCANEAR')} por escanear, ${cuenta('REVISAR')} con folio cambiado, ${cuenta('ESCANEADO')} ya escaneado${cuenta('ESCANEADO')===1?'':'s'}`+
    (cuenta('NO_APLICA')?`, ${cuenta('NO_APLICA')} sin folio o en papelera`:'')+'.'+(faltan===null?' El rango es muy amplio para listar los consecutivos faltantes.':faltan.length?` Consecutivos del rango que no están en ${varios?'los centros visibles':'este centro'}, sin contar la papelera (${faltan.length}): ${faltan.slice(0,20).join(', ')}${faltan.length>20?'…':''}.`:' No falta ningún consecutivo del rango.');
   tabla.innerHTML=out.length?`<table aria-label="Cheques del rango"><thead><tr><th>Consecutivo</th><th>Núm. cheque</th><th>Trabajador</th>${conCentro?'<th>Centro</th>':''}<th>Estatus</th><th>Escaneo</th></tr></thead><tbody>${out.map(f=>`<tr data-el-id="${escape(f.id)}"><td><b>${escape(f.consecutivo)}</b></td><td>${escape(f.num_cheque)}</td><td>#${escape(f.no_trab??'—')} ${escape(f.nombre)}</td>${conCentro?`<td>${escape(f.obra||'')}</td>`:''}<td>${escape(f.estatus)}${f.eliminado?' · papelera':''}</td><td><span class="acuse-mark ${(ESCANEO[est(f)]||ESCANEO.NO_APLICA)[0]}" title="${escape(escaneoTexto(f))}">${escape((ESCANEO[est(f)]||ESCANEO.NO_APLICA)[1])}</span></td></tr>`).join('')}</tbody></table>`:'';
   btnMarcar.disabled=!previa.marcar.length;btnMarcar.textContent=previa.marcar.length?`Marcar ${previa.marcar.length} como escaneado${previa.marcar.length===1?'':'s'}`:'Nada por marcar';
   btnQuitar.hidden=!previa.quitar.length;btnQuitar.textContent=`Quitar marca a ${previa.quitar.length}`;
  }
  async function ejecutar(escaneado){
   if(!previa)return;const p=previa,qs=escaneado?p.marcar:p.quitar;if(!qs.length)return;
   if(!escaneado&&!confirm(`¿Quitar la marca de escaneado a ${qs.length} cheque(s) del consecutivo ${p.d} al ${p.h}?`))return;
   const {nota}=leer();let r=null,error=null;
   try{r=await guardando(escaneado?btnMarcar:btnQuitar,()=>aplicarEscaneo(qs,escaneado,escaneado?nota:'',t=>{if(visible())resumen.textContent=t;}));}catch(e){error=e;}
   // El aviso sale aunque la ventana se haya cerrado; un error a medio lote dice cuántos sí quedaron.
   const texto=error?(error.parcial?resumenEscaneo(error.parcial)+'. ':'')+'Se detuvo: '+textoError(error):r?resumenEscaneo(r):'Esos cheques ya se están procesando.';
   toast(texto,!error&&r&&(r.marcados||r.quitados||r.sin_cambio)?'ok':'err');
   if(!visible())return r;
   invalidar();resumen.textContent=texto;
   try{await ver();}catch(e){if(visible())resumen.textContent=texto+' — '+textoError(e);return r;}
   if(visible())resumen.textContent=texto+' — '+resumen.textContent;
   return r;
  }
  host.onclick=async e=>{
   const b=e.target.closest('[data-el]');if(!b||b.disabled||trabajando||!visible())return;
   trabajando=true;for(const x of [btnVer,btnMarcar,btnQuitar])x.setAttribute('aria-busy','true');
   try{if(b===btnVer){resumen.textContent='Consultando el rango…';await ver();}else if(b===btnMarcar)await ejecutar(true);else if(b===btnQuitar)await ejecutar(false);}
   catch(error){if(visible()){resumen.textContent=textoError(error);if(b===btnVer)invalidar();}}
   finally{trabajando=false;for(const x of [btnVer,btnMarcar,btnQuitar])x.removeAttribute('aria-busy');}
  };
  for(const id of ['gq-el-desde','gq-el-hasta'])$(id).onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();btnVer.click();}};
  focus($('gq-el-desde'));
 }
 /* Ventana común para operar varios cheques del centro: se elige semana, orden y cheques; la vista previa avisa antes de
    guardar; una sola confirmación, y cada cheque pasa por la misma operación del servidor que la acción individual. El
    resultado queda por renglón: un rechazo no detiene a los demás ni se pierde. */
 const ORDEN_LOTE={numero:['Número de trabajador',(a,b)=>(Number(a.no_trab)||9e9)-(Number(b.no_trab)||9e9)],nombre:['Nombre',(a,b)=>String(a.nombre).localeCompare(String(b.nombre),'es-MX')],contratista:['Contratista y nombre',(a,b)=>String(a.contratista||'').localeCompare(String(b.contratista||''),'es-MX')||String(a.nombre).localeCompare(String(b.nombre),'es-MX')],folio:['Consecutivo',(a,b)=>String(a.consecutivo).padStart(20,'0').localeCompare(String(b.consecutivo).padStart(20,'0'))]};
 // «S38: 5 · S39: 5 · 1 finiquito»: se dice siempre que lo elegido junta semanas, o nómina con finiquitos.
 function desglose(xs){
  const por=new Map();for(const q of xs){const s=periodoBreve(normSem(q.semana),q.obra_id);por.set(s,(por.get(s)||0)+1);}
  const f=xs.filter(q=>q.concepto==='FINIQUITO').length,semanas=[...por.keys()].sort((a,b)=>a.localeCompare(b,'es-MX',{numeric:true}));
  return {semanas,mezcla:semanas.length>1||f>0&&f<xs.length,solo:(f?'de finiquito ':'')+'de '+semanas[0]+' ',texto:[...semanas.map(s=>s+': '+por.get(s)),...(f?[f+(f===1?' finiquito':' finiquitos')]:[])].join(' · ')};
 }
 /* `marcados` {semana,trabajadores}: abre con los cheques de nómina recién creados de esas personas ya elegidos. La ventana no depende de
    la lista de Cheques: también se abre al terminar la revisión del sábado. */
 function lote(cfg,marcados={}){
  if(!permiso())throw Error('Tu cuenta es de consulta');const c={obra:OBRA.id,user:USER?.id},ordenes=cfg.ordenes.map(k=>[k,ORDEN_LOTE[k]]);
  const pedida=Number(marcados.semana)||(vigente(ctx)&&Number(filtros.semana))||0,inicial=pedida||window.PLATINUM_CONCILIADOR?.semanaPago?.()||'';
  let propuesta=!pedida&&!!inicial,porMarcar=marcados.trabajadores?new Set(marcados.trabajadores):null,aviso='',seguir=null;
  modal(`<div class="m-head"><h2>${cfg.titulo} · ${escape(OBRA.nombre)}</h2><button type="button" class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
   <div class="m-body" id="gq-lote"><p class="fhint">${cfg.ayuda}</p>
   <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));align-items:end"><label>Semana<input type="number" id="gl-semana" min="1" inputmode="numeric" placeholder="Todas" value="${escape(inicial)}"></label><button type="button" class="btn" data-gl-todas style="justify-self:start">Ver todas las semanas</button><label>Ordenar por<select id="gl-orden">${ordenes.map(([k,o])=>`<option value="${k}">${o[0]}</option>`).join('')}</select></label>${cfg.campos}</div>
   <p id="gl-resumen" role="status" aria-live="polite" style="margin:10px 0"></p><div class="tbl-card" style="overflow:auto;max-height:46vh;isolation:isolate"><table aria-label="${cfg.titulo}"><thead><tr><th style="width:34px"><input type="checkbox" id="gl-todos" style="width:auto" aria-label="Seleccionar todos"></th><th>Trabajador</th><th>Semana</th><th style="text-align:right">Importe</th>${cfg.columnas.map(x=>`<th>${x}</th>`).join('')}<th>Resultado</th></tr></thead><tbody id="gl-tb"><tr><td colspan="9">Consultando cheques…</td></tr></tbody></table></div></div>
   <div class="m-foot"><button type="button" class="btn" onclick="closeModal()">Cerrar</button><button type="button" class="btn dark" id="gl-guardar" disabled>${cfg.boton(0,0)}</button></div>`,'lg');
  const panel=$('gq-lote'),mismo=()=>OBRA?.id===c.obra&&USER?.id===c.user,visible=()=>mismo()&&$('gq-lote')===panel,btn=$('gl-guardar'),res=$('gl-resumen');
  let filasL=[],sel=new Set(),hechos=new Map(),fallas=new Map(),plan=null,trabajando=false,pedido=0;
  const elegidos=()=>filasL.filter(q=>sel.has(q.id)&&!hechos.has(q.id));
  function pintarLote(){
   if(!visible())return;const orden=ORDEN_LOTE[$('gl-orden').value][1];filasL.sort((a,b)=>orden(a,b)||String(a.semana).localeCompare(String(b.semana)));
   const xs=elegidos(),total=xs.reduce((a,q)=>a+cents(q.importe),0)/100,de=desglose(xs);plan=cfg.plan(xs);
   const notas=[...(de.mezcla?[`Revisa lo que elegiste: ${de.texto}.`]:[]),...(aviso?[aviso]:[]),...plan.notas];
   $('gl-tb').innerHTML=filasL.length?filasL.map(q=>{const h=hechos.get(q.id),e=fallas.get(q.id),p=plan.porId.get(q.id);return `<tr data-gl="${escape(q.id)}"><td>${h?'':`<input type="checkbox" class="gl-sel" style="width:auto" aria-label="Seleccionar a ${escape(q.nombre)}" ${sel.has(q.id)?'checked':''} ${trabajando?'disabled':''}>`}</td><td><b>#${escape(q.no_trab??'—')} ${escape(q.nombre)}</b><small style="display:block;color:var(--mut)">${escape(q.contratista||'')}</small></td><td>${escape(periodoBreve(normSem(q.semana),q.obra_id))}<small style="display:block;color:var(--mut)">${conceptoTexto(q.concepto)}</small></td><td style="text-align:right">$${money(q.importe)}</td>${cfg.celdas(q,h?.plan||p)}<td class="gl-res" style="white-space:normal;min-width:220px;overflow-wrap:anywhere">${h?`<b style="color:var(--green)">✓ ${escape(h.texto)}</b>`:e?`<span style="color:var(--red)">${escape(e)}</span>`:'—'}</td></tr>`;}).join(''):`<tr><td colspan="9"><div class="empty">No hay ${cfg.que}${$('gl-semana').value.trim()?' en esa semana':''}.</div></td></tr>`;
   const libres=filasL.filter(q=>!hechos.has(q.id)),todos=$('gl-todos');todos.disabled=trabajando||!libres.length;todos.checked=!!libres.length&&libres.every(q=>sel.has(q.id));
   if(!trabajando){btn.disabled=!xs.length||!!plan.error;btn.textContent=cfg.boton(xs.length,total);
    res.innerHTML=plan.error?`<b style="color:var(--red)">${escape(plan.error)}</b>`:xs.length?`${escape(plan.texto)}${notas.map(n=>`<br><span style="color:var(--amber)">${escape(n)}</span>`).join('')}`:hechos.size||fallas.size?res.innerHTML:`${aviso?`<span style="color:var(--amber)">${escape(aviso)}</span> `:''}${filasL.length} cheque(s) disponibles. Selecciona los que quieres operar.`;}
  }
  async function leer(){
   const sem=$('gl-semana').value.trim();if(sem&&!semanaValida(sem)){res.textContent='Escribe el número de semana del centro (por ejemplo, 54).';return;}
   const t=++pedido,out=[];
   try{for(let p=0;p<25;p++){const d=await servicio().listar({obra_ids:[c.obra],pagina:p,por_pagina:200,estatus:[cfg.estatus],...(sem?{semana:Number(sem)}:{})});if(!visible()||t!==pedido)return;out.push(...d.filas);if(out.length>=d.total||!d.filas.length)break;}
    if(cfg.preparar)await cfg.preparar(visible);if(!visible()||t!==pedido)return;
   }catch(e){if(visible()&&t===pedido){res.innerHTML='';$('gl-tb').innerHTML=`<tr><td colspan="9"><div class="empty" role="alert">No se pudieron consultar los cheques: ${escape(textoError(e))}</div></td></tr>`;btn.disabled=true;}return;}
   filasL=out.filter(q=>q.obra_id===c.obra&&!q.eliminado&&cfg.disponible(q));
   // Esa semana la propuso la plataforma: si no tiene ninguno, se muestran todas en vez de una lista vacía.
   if(propuesta&&!filasL.length){propuesta=false;aviso=`No hay ${cfg.que} en ${periodoBreve(sem,c.obra)}: se muestran todas las semanas.`;$('gl-semana').value='';return leer();}
   propuesta=false;if(!filasL.length)aviso='';
   if(porMarcar){
    for(const q of filasL)if(q.concepto!=='FINIQUITO'&&porMarcar.has(q.trabajador_id)){sel.add(q.id);porMarcar.delete(q.trabajador_id);}
    if(porMarcar.size)aviso=`${porMarcar.size} de los recién creados ya no ${porMarcar.size===1?'aparece pendiente':'aparecen pendientes'} de folio.`;porMarcar=null;
   }
   sel=new Set([...sel].filter(id=>filasL.some(q=>q.id===id)));hechos.clear();fallas.clear();res.textContent='';pintarLote();
  }
  panel.oninput=e=>{if(trabajando)return;if(e.target.id==='gl-semana'){propuesta=false;aviso='';clearTimeout(espera);espera=setTimeout(leer,400);}else if(e.target.matches('[data-gl-campo]'))pintarLote();};
  panel.onclick=e=>{if(trabajando||!visible())return;
   if(e.target.closest('[data-gl-todas]')){propuesta=false;aviso='';$('gl-semana').value='';return leer();}
   if(e.target.closest('[data-gl-seguir]'))return seguir?.hacer();};
  panel.onchange=e=>{if(trabajando)return;if(e.target.id==='gl-orden')return pintarLote();
   if(e.target.id==='gl-todos'){for(const q of filasL)if(!hechos.has(q.id))e.target.checked?sel.add(q.id):sel.delete(q.id);return pintarLote();}
   if(e.target.matches('.gl-sel')){const id=e.target.closest('tr').dataset.gl;e.target.checked?sel.add(id):sel.delete(id);pintarLote();panel.querySelector(`[data-gl="${id}"] .gl-sel`)?.focus({preventScroll:true});}};
  btn.onclick=async()=>{
   if(trabajando||btn.disabled||!visible())return;const xs=elegidos(),p=plan,total=xs.reduce((a,q)=>a+cents(q.importe),0)/100;if(!xs.length||p.error)return;
   const de=desglose(xs);if(!confirm(cfg.confirmar(xs,total,p,{semana:de.mezcla?'':de.solo,revisa:de.mezcla?`REVISA lo que elegiste: ${de.texto}.\n\n`:''})))return;
   trabajando=true;fallas.clear();const datosLote=cfg.leer?.();let n=0,bien=0,monto=0,dudosos=0,cambio=false;
   await guardando(btn,async()=>{
    pintarLote();
    for(const q of xs){
     if(!mismo()){cambio=true;return;}
     if(visible())btn.innerHTML=`<span class="spin"></span> Guardando ${++n} de ${xs.length}…`;
     const plan=p.porId.get(q.id),listo=texto=>{hechos.set(q.id,{texto,plan});bien++;monto+=cents(q.importe);};
     try{listo(await cfg.ejecutar(q,plan,datosLote));}
     catch(e){const r=await chqTrasError(e,q.id,x=>cfg.guardado(x,plan),'','este cheque');
      if(r.q){chqIncorporar(r.q);listo(cfg.yaGuardado);}else{if(r.dudoso)dudosos++;fallas.set(q.id,r.texto.replace(/^No se guardaron los folios:.*?no procede\.\s*/,''));}}
     pintarLote();
    }
    await cfg.trasGuardar?.(xs,p,q=>hechos.has(q.id),visible);
   });
   if(cambio){toast(`Se detuvo al cambiar de centro: ${bien} de ${xs.length} quedaron guardados.`,'err');return;}
   const malos=fallas.size-dudosos;
   trabajando=false;const texto=`${cfg.hecho(bien,monto/100)}${malos?` ${malos===1?'1 no se guardó: el motivo está en su renglón y conserva':malos+' no se guardaron: el motivo está en su renglón y conservan'} su estado anterior.`:''}${dudosos?` De ${dudosos} no sabemos si ${dudosos===1?'quedó guardado':'quedaron guardados'}: se cortó la conexión. Actualiza y revisa antes de ${dudosos===1?'repetirlo':'repetirlos'}.`:''}`;
   toast(texto,fallas.size?'err':'ok');sel.clear();aviso='';if(visible()){pintarLote();seguir=cfg.seguir?.(xs.filter(q=>hechos.has(q.id)))||null;
    res.innerHTML=`<b>${escape(texto)}</b>${seguir?` <button type="button" class="btn dark" data-gl-seguir>${escape(seguir.texto)}</button>`:''}`;res.querySelector?.('[data-gl-seguir]')?.focus();}
   if(mismo())refrescar();
  };
  return leer();
 }
 // Folios consecutivos para varios cheques PENDIENTES. Con número y consecutivo cada cheque queda EXPEDIDO.
 function foliosLote(marcados){
  let usados=null;const canon=v=>/^\d+$/.test(v)?v.replace(/^0+(?=\d)/,''):v.toUpperCase(),mas=(v,n)=>(BigInt(v)+BigInt(n)).toString().padStart(v.length,'0');
  return lote({titulo:'Expedir varios cheques',estatus:'PENDIENTE',ordenes:['numero','nombre','contratista'],columnas:['Número','Consecutivo'],
   ayuda:'Selecciona los cheques y escribe el primer número y el primer consecutivo: los folios se asignan de corrido en el orden de la lista. Al guardar, cada cheque queda <b>EXPEDIDO</b> si su importe y su obligación son correctos.',
   campos:'<label>Primer número de cheque<input type="text" id="gl-num" data-gl-campo inputmode="numeric" maxlength="18" autocomplete="off"></label><label>Primer consecutivo<input type="text" id="gl-con" data-gl-campo inputmode="numeric" maxlength="18" autocomplete="off"></label>',
   que:'cheques pendientes sin folio',boton:(n,t)=>n?`Expedir ${n} cheque${n===1?'':'s'} por $${money(t)}`:'Expedir seleccionados',
   disponible:q=>q.puede.capturar&&!q.num_cheque&&!q.consecutivo,
   async preparar(visible){
    const r=await cfCargar(OBRA.id);if(!visible())return;usados={numero:new Map(),consecutivo:new Map(),max:r.max};
    for(const f of r.folios){if(f.num_cheque)usados.numero.set(canon(String(f.num_cheque).trim()),f);if(f.consecutivo)usados.consecutivo.set(canon(String(f.consecutivo).trim()),f);}
    const s=cfSiguiente(r);if(!$('gl-num').value)$('gl-num').value=s.numero;if(!$('gl-con').value)$('gl-con').value=s.consecutivo;
   },
   plan(xs){
    const porId=new Map(),notas=[],num=$('gl-num').value.trim(),con=$('gl-con').value.trim();if(!xs.length||!usados)return {porId,notas,texto:''};
    if(!/^\d{1,18}$/.test(num)||!/^\d{1,18}$/.test(con))return {porId,notas,error:'Escribe el primer número de cheque y el primer consecutivo sólo con números.'};
    const de=f=>`${f.nombre||'otro cheque'}${f.semana?' ('+f.semana+')':''}`,saltados=[];let i=0;
    for(const q of xs){let a,b,o;for(;;i++){a=mas(num,i);b=mas(con,i);o=usados.numero.get(canon(a))||usados.consecutivo.get(canon(b));if(!o)break;if(!porId.size)return {porId,notas,error:`El folio ${usados.numero.has(canon(a))?a:b} ya lo usó ${de(o)}. Corrige el primer folio.`};saltados.push(`${b} (${de(o)})`);if(saltados.length>500)return {porId,notas,error:'Demasiados folios ocupados a partir de ese número. Corrige el primer folio.'};}
     porId.set(q.id,{numero:a,consecutivo:b});i++;}
    const v=[...porId.values()],ult=v[v.length-1],hueco=usados.max!=null?BigInt(con)-BigInt(usados.max)-BigInt(1):BigInt(0);
    if(saltados.length)notas.push(`Se saltan ${saltados.length} folio(s) ya usados: ${saltados.slice(0,5).join(', ')}${saltados.length>5?'…':''}.`);
    if(hueco>BigInt(0))notas.push(`Entre el último consecutivo usado (${usados.max}) y el ${con} quedarán ${hueco} folio(s) sin registrar.`);
    return {porId,notas,texto:`Cheques ${v[0].numero} al ${ult.numero} · consecutivos ${v[0].consecutivo} al ${ult.consecutivo}.`,primero:v[0],ultimo:ult};
   },
   celdas:(q,p)=>`<td>${p?`<b>${escape(p.numero)}</b>`:'—'}</td><td>${p?escape(p.consecutivo):'—'}</td>`,
   confirmar:(xs,t,p,de)=>`¿Expedir ${xs.length} cheque(s) ${de.semana}por $${money(t)}?\n\n${de.revisa}Cheques ${p.primero.numero} al ${p.ultimo.numero}, consecutivos ${p.primero.consecutivo} al ${p.ultimo.consecutivo}.\n\nCada cheque quedará EXPEDIDO y contará como pagado. Comprueba que los folios coincidan con los cheques físicos.`,
   async ejecutar(q,p){const out=await guardarFolios(q.id,p.numero,p.consecutivo,q.version);return out.aplicacion?.informada&&!out.aplicacion.id?'Expedido · falta vincular el pago al cierre':'Expedido';},
   guardado:(x,p)=>String(x.num_cheque||'').trim()===p.numero&&String(x.consecutivo||'').trim()===p.consecutivo,yaGuardado:'Expedido',
   // La tanda siguiente sigue donde quedó ésta: lo guardado ya no está libre y el primero que faltó conserva el folio que tenía asignado.
   async trasGuardar(xs,p,listo,visible){
    const falta=xs.find(q=>!listo(q));if(falta)try{await this.preparar(visible);}catch(e){/* Sin lectura nueva bastan los folios de esta tanda. */}
    if(!visible())return;
    for(const q of xs)if(listo(q)){const f=p.porId.get(q.id),v={nombre:q.nombre,semana:'S'+normSem(q.semana)};usados.numero.set(canon(f.numero),v);usados.consecutivo.set(canon(f.consecutivo),v);if(usados.max==null||BigInt(f.consecutivo)>BigInt(usados.max))usados.max=BigInt(f.consecutivo);}
    const libre=falta?p.porId.get(falta.id):p.ultimo;let i=falta?0:1;while(i<500&&(usados.numero.has(canon(mas(libre.numero,i)))||usados.consecutivo.has(canon(mas(libre.consecutivo,i)))))i++;
    $('gl-num').value=mas(libre.numero,i);$('gl-con').value=mas(libre.consecutivo,i);
   },
   // Sólo abre la reunión con esas semanas marcadas: crearla y registrar cada entrega se confirman ahí.
   seguir:xs=>xs.length&&typeof openNuevaReunionEntrega==='function'?{texto:'Programar la entrega de '+desglose(xs).semanas.join(' y '),hacer:()=>openNuevaReunionEntrega({semanas:[...new Set(xs.map(q=>Number(normSem(q.semana))))]})}:null,
   hecho:(n,t)=>`${n} cheque(s) expedidos por $${money(t)}.`},marcados);
 }
 // Entrega física de varios EXPEDIDOS con la misma fecha.
 function entregaLote(){
  const hoy=today();
  return lote({titulo:'Entregar varios cheques',estatus:'EXPEDIDO',ordenes:['numero','nombre','folio'],columnas:['Cheque'],
   ayuda:'Selecciona los cheques que ya se entregaron a su trabajador. Si se entregan en una reunión programada, regístralos ahí para conservar su acta.',
   campos:`<label>Fecha de entrega<input type="date" id="gl-fecha" value="${hoy}" max="${hoy}" data-gl-campo></label><label>Nota (opcional)<input type="text" id="gl-nota" maxlength="1000" autocomplete="off" placeholder="Ej. entregados en obra"></label>`,
   que:'cheques expedidos por entregar',boton:(n,t)=>n?`Marcar ${n} entregado${n===1?'':'s'} · $${money(t)}`:'Marcar entregados',
   disponible:q=>q.puede.entregar,
   plan(xs){const f=$('gl-fecha').value;return {porId:new Map(),notas:[],texto:`${xs.length} cheque(s) con fecha de entrega ${fechaCorta(f)}.`,error:!f?'Indica la fecha de entrega.':f>hoy?'La fecha de entrega no puede ser futura.':''};},
   leer:()=>({fecha_entrega:$('gl-fecha').value,nota:$('gl-nota').value}),
   celdas:q=>`<td><b>${escape(q.num_cheque)}</b><small style="display:block;color:var(--mut)">Consecutivo ${escape(q.consecutivo)}</small></td>`,
   confirmar:(xs,t,p,de)=>`¿Confirmar que se entregaron físicamente ${xs.length} cheque(s) ${de.semana}por $${money(t)}?\n\n${de.revisa}${xs.slice(0,12).map(q=>`${q.num_cheque} · ${q.nombre}`).join('\n')}${xs.length>12?`\n… y ${xs.length-12} más`:''}`,
   async ejecutar(q,p,d){markWrite();const out=await servicio().entregar({id:q.id,version:q.version},d);if(typeof chqIncorporar==='function')chqIncorporar(out);return 'Entregado';},
   guardado:x=>x.estatus==='ENTREGADO',yaGuardado:'Entregado',
   hecho:(n,t)=>`${n} entrega(s) registradas por $${money(t)}.`});
 }
 function limpiar(){filtros=base();orden={col:'',dir:'asc'};pag=0;if(root)montar(root.id,accesos);}
 function irPagina(paso){const por=datos?.por_pagina||POR_PAGINA,max=Math.max(0,Math.ceil((datos?.total||0)/por)-1),n=Math.min(max,Math.max(0,pag+paso));if(n===pag)return;pag=n;const sc=$('gq-lista');if(sc)sc.scrollTop=0;return cargar();}
 async function accion(b,preparada=false){if(!vigente(ctx))return;const a=b.dataset.gq;
  // Consulta, folios, ciclo de vida y alta usan RPC dirigidas; los lectores y
  // generaciones que dependen del expediente esperan la carga verificada.
  const directas=['herramientas','mas-filtros','fila-menu','detalle','centro','actualizar','actualizar-lista','exportar','detener','editar','expedir','entregar','corregir-entrega','cancelar','cancelar-reponer','eliminar','captura','nuevo','pendientes','limpiar','pagina','ordenar','escaneo','escaneo-movil','escaneo-lote','folios','folios-aviso','folios-lote','entrega-lote'];
  // En un centro quincenal, sin semana elegida se propone la última quincena con fotografía: hay que haber leído los cierres para saber cuál es.
  const porCierre=['nuevo','pendientes','folios-lote','entrega-lote'].includes(a)&&!Number(filtros.semana)&&window.PLATINUM_CONCILIADOR?.periodicidadCentro?.()==='QUINCENAL';
  if(!preparada&&(!directas.includes(a)||porCierre)&&typeof OBRA_CARGA_COMPLETA!=='undefined'&&!OBRA_CARGA_COMPLETA){
   const c=ctx;return conCentroCompleto(()=>vigente(c)?accion(b,true):undefined);
  }
  if(a==='herramientas'||a==='fila-menu')return abrirMenu(b);
  if(a==='detalle')return detalleCheque(buscar(b.dataset.id));
  if(a==='centro')return detalle(OBRA.nombre,[['Empresa',typeof razonSocialEmpresa==='function'?razonSocialEmpresa():null],['Centro',OBRA.nombre],['Tipo',OBRA.tipo],['Registro patronal',OBRA.registro_patronal],['SIROC',OBRA.tipo==='OFICINA'?'No aplica':OBRA.registro_siroc],['Ubicación',OBRA.ubicacion]]);
  if(a==='asistente')return typeof sbGo==='function'?sbGo(iaAbrir):iaAbrir();
  if(a==='importar'||a==='actualizar'||a==='preparacion')return accesos[a]?.();
  if(a==='mas-filtros'){filtrosAbiertos=b.closest('.gq-filtros').classList.toggle('gq-abiertos');return;}
  if(a==='actualizar-lista')return cargar();if(a==='limpiar')return limpiar();if(a==='pagina')return irPagina(Number(b.dataset.paso)||0);if(a==='ordenar')return ordenar(b.dataset.col);
  if(a==='exportar')return exportar();if(a==='chequeras')return openChequerasFisicas();if(a==='folios'||a==='folios-aviso')return openControlFolios();if(!permiso())throw Error('Tu cuenta es de consulta');if(a==='detener')return detener();
  if(a==='escaneo'||a==='escaneo-movil')return marcarUno(b.dataset.id);if(a==='escaneo-lote')return escaneoLote();if(a==='folios-lote')return foliosLote();if(a==='entrega-lote')return entregaLote();
  if(a==='cancelar'||a==='cancelar-reponer'){const q=operable(b.dataset.id);return window.PLATINUM_CHEQUES_REPOSICION.cancelar(q.id,{modo:a==='cancelar'?'SIN_REPOSICION':'REPOSICION',ejercicio:q.ejercicio});}
  if(a==='editar')return editar(operable(b.dataset.id).id);if(a==='expedir')return chqExpedir(operable(b.dataset.id).id);if(a==='entregar')return chqEntregar(operable(b.dataset.id).id);if(a==='corregir-entrega')return chqCorregirEntrega(operable(b.dataset.id));if(a==='eliminar')return eliminarChequeErroneo(operable(b.dataset.id).id);
  if(a==='uno')return verificar([buscar(b.dataset.id)]);if(a==='verificar')return verificar(await todas());if(a==='captura')return openChequeForm(buscar(b.dataset.id).id);
  if(a==='nuevo')return window.PLATINUM_CHEQUES_PRERREGISTRO.crear({obra_id:OBRA.id,semana:Number(filtros.semana)||undefined});
  if(a==='pendientes')return window.PLATINUM_CHEQUES_PRERREGISTRO.pendientes({semana:Number(filtros.semana)||undefined});
  if(a==='reuniones')return openReunionesEntrega();if(a==='tradicional')return PLATINUM_RECIBOS_VERIFICACION.abrir(Number(filtros.semana)||0);if(a==='fuentes')return revisarFuentes(b.dataset.id);if(a==='fuentes-lista')return revisarLista();
 }
 function refrescar(){if(!root||!vigente(ctx))return;if(!$('gq-tbody'))return montar(root.id,accesos);return cargar();}
 function salir(){cerrarMenu(false);clearTimeout(espera);clearTimeout(esperaFolios);filtrosAbiertos=false;token++;consulta++;ctx=null;root=null;ocupado=false;datos=null;fallo=null;enVuelo=null;repetir=false;revision.clear();accesos={};}
 window.PLATINUM_GESTION_CHEQUES=Object.freeze({montar,refrescar,salir,ocultar:()=>cerrarMenu(false),filas,editar,verificar,guardarFolios,foliosLote,parametros:()=>parametros(pag)});
})();
