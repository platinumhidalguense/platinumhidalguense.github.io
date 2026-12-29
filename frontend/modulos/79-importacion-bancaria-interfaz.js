/* Entrada única para incorporar evidencia bancaria actual e histórica. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  periodoBreve=(n,o)=>globalThis.periodoBreve?.(n,o)??'S'+n;
 let vista=null,contador=0;
 const etiquetas={LISTO:'Listo para conciliar',YA_CONCILIADO:'Ya conciliado · reutilizar pago',VINCULACION_PENDIENTE:'Vinculación pendiente',IDENTIDAD_POR_REVISAR:'Revisar identidad / cuenta',CICLO_POR_REVISAR:'Revisar ciclo laboral',PERIODO_POR_REVISAR:'Resolver periodo',PAGO_PARCIAL:'Pago parcial',EXCEDENTE:'Excedente por revisar',CONFIRMACION_PENDIENTE:'Confirmación de cheque pendiente',CHEQUE_PROTEGIDO:'Cheque entregado / protegido',VARIOS_CHEQUES:'Varios cheques por revisar',CHEQUE_CANCELADO:'Cheque cancelado y pago conciliado',CONCILIADO:'Conciliado',CONCILIADO_REUTILIZADO:'Conciliado con pago existente',ERROR_RECUPERABLE:'Error recuperable',RECHAZADO_REGISTRADO:'Rechazo archivado',BANCO_PENDIENTE:'Estado bancario pendiente',AUTORIZACION_PENDIENTE:'Pendiente de conciliador autorizado',AGUINALDO_POR_CONCILIAR:'Es aguinaldo · súbelo en su folio',PREVISION_POR_AUTORIZAR:'Incluye previsión · se aplica después de autorizar',FUENTE_DOCUMENTAL_CAMBIADA:'Cambió su NOI o recibo · revisar'};
 const ETAPAS={ARCHIVADO:'Archivado',INCOMPLETO:'Lectura incompleta',LEIDO:'Leído · sin trabajador',ASOCIADO:'Trabajador identificado · sin registrar',REGISTRADO:'Pago registrado',VINCULO:'Pago registrado · vinculación pendiente',CONCILIADO:'Pago aplicado',
  RECHAZADO:'Rechazada por el banco · sin pago',BANCO_PENDIENTE:'Pendiente en el banco · sin pago'};
 // Avance real de un original (08/12/2026): «Leído» no es «registrado». Con el resumen del servidor se muestran las
 // operaciones registradas; sin él (servidor anterior) se conserva la etiqueta del estado del archivo.
 const avanceArchivo=a=>{if(!a)return '';if(a.estado==='ERROR')return 'Error de lectura'+(a.error?': '+String(a.error).slice(0,80):'');if(a.estado==='SUBIENDO')return 'Subiendo';
  if(a.operaciones==null)return a.estado==='ARCHIVADO'?'Archivado · sin lectura':etiquetas[a.estado]||String(a.estado||'Pendiente').replace(/_/g,' ');
  const n=Number(a.operaciones),r=Number(a.registradas||0);if(!n)return a.estado==='ARCHIVADO'?'Archivado · sin lectura':'Leído · sin operaciones reconocidas';
  const extra=[a.aplicadas?a.aplicadas+' aplicada(s)':'',a.vinculo_pendiente?a.vinculo_pendiente+' con vinculación pendiente':'',a.por_autorizar?a.por_autorizar+' por autorizar (conciliador autorizado)':'',a.exitosas!=null&&n-a.exitosas>0?(n-a.exitosas)+' rechazada(s) o pendiente(s) en el banco':''].filter(Boolean).join(' · ');
  if(r>=n||a.pendiente===false&&r>0)return 'Registrado · '+r+' de '+n+(extra?' · '+extra:'');return (r?'Parcial · ':'Leído · ')+r+' de '+n+' registradas'+(extra?' · '+extra:'');};
 const CAMPOS_EVIDENCIA={beneficiario:'Beneficiario',cuenta_destino:'Cuenta destino',ordenante:'Ordenante',cuenta_origen:'Cuenta origen',importe:'Importe',fecha:'Fecha',referencia:'Referencia',estado:'Estado'};
 let secResolver=0;
 const EXCLUIDAS={OTRO_PERIODO:'No parecen de la semana o quincena elegida: falta que lo confirmes en el aviso rojo',CHEQUE:'Requieren decisión de cheque (confírmalas con «Confirmar importación y conciliación»)',IMPORTE:'Importe por revisar (parcial o excedente)',PERIODO:'Periodo por resolver (sin obligación de esta semana: otra semana o falta su conciliación NOI)',AGUINALDO:'Son aguinaldo (se concilian en su folio del Conciliador de aguinaldo con el mismo PDF)',REVISION:'Por revisar (identidad, ciclo o vínculo)',BANCO:'Rechazadas o pendientes en el banco (no se registran como pago)',DUPLICADO:'Duplicadas en el archivo'},
  LOTE={CONFIRMADO:'Confirmada',YA_EXISTENTE:'Ya existente',FALLIDO:'Fallida',PENDIENTE:'Pendiente',PROCESANDO:'Procesando',POR_AUTORIZAR:'Por autorizar'};
 const FINAL_FILA=new Set(['CONCILIADO','CONCILIADO_REUTILIZADO','CHEQUE_CANCELADO','RECHAZADO_REGISTRADO']);
 // 09/12/2026 (R-9): un pago registrado que espera a un conciliador autorizado se cuenta aparte; no es fallida ni «sin registrar».
 const porAutorizar=t=>t?.POR_AUTORIZAR?` · registradas por autorizar ${t.POR_AUTORIZAR} (falta conciliador autorizado)`:'';
 // Se avisa ANTES de registrar: quien no concilia deja los pagos registrados «por autorizar» (regla vigente, banco_puede_conciliar).
 const avisoConciliador=s=>s&&s.puede_conciliar===false?'\nTu cuenta registra los pagos, pero no concilia: quedarán «por autorizar» hasta que un conciliador autorizado (administrador de cierre o permiso «conciliar transferencias») los retome con «Registrar lo listo».':'';
 const totalesTexto=t=>`Confirmadas ${t.CONFIRMADO} · ya existentes ${t.YA_EXISTENTE} · fallidas ${t.FALLIDO} · pendientes ${t.PENDIENTE}`+porAutorizar(t);
 const monto=n=>n==null?'Por determinar':'$'+money(n),etiqueta=s=>etiquetas[s]||String(s||'Pendiente').replace(/_/g,' '),etiquetaDe=p=>p?.estado==='AGUINALDO_POR_CONCILIAR'&&p.aguinaldo?.pagado?'Aguinaldo · ya conciliado en su folio':etiqueta(p?.estado);
 // 11/12/2026: conteo real de lo que el servidor registró (conciliado, registrado con vínculo pendiente, error o sin registrar).
 const conteoResultados=rs=>{const c={conciliadas:0,rechazadas:0,vinculo:0,por_autorizar:0,por_revisar:0,errores:0,sin_registrar:0,registradas:0};for(const x of rs||[]){if(!x)continue;
  if(x.estado==='RECHAZADO_REGISTRADO')c.rechazadas++;else if(FINAL_FILA.has(x.estado))c.conciliadas++;else if(x.pago_id&&['VINCULACION_PENDIENTE','PREVISION_POR_AUTORIZAR'].includes(x.estado))c.vinculo++;else if(x.pago_id&&x.estado==='AUTORIZACION_PENDIENTE')c.por_autorizar++;
  else if(x.estado==='ERROR_RECUPERABLE')c.errores++;else if(x.pago_id&&x.estado!=='BANCO_PENDIENTE')c.por_revisar++;else c.sin_registrar++;}c.registradas=c.conciliadas+c.vinculo+c.por_autorizar+c.por_revisar;return c;};
 const textoConteo=c=>[c.conciliadas+' conciliada(s)',c.rechazadas?c.rechazadas+' rechazada(s) por el banco: falta reponer el pago':'',c.vinculo?c.vinculo+' registrada(s) con vinculación pendiente':'',c.por_autorizar?c.por_autorizar+' por autorizar':'',c.por_revisar?c.por_revisar+' registrada(s) por revisar (mira su causa)':'',
  c.errores?c.errores+' con error recuperable (reintenta)':'',c.sin_registrar?c.sin_registrar+' sin registrar (revisa su causa)':''].filter(Boolean).join(' · ');
 // Un aviso por causa (no por archivo): los originales del mismo periodo sin nómina comparten el mismo texto.
 const avisosPeriodo=filas=>{const g=new Map();for(const f of filas||[])if(f.aviso_periodo)g.set(f.aviso_periodo,[...(g.get(f.aviso_periodo)||[]),f.nombre]);
  return [...g].map(([t,ns])=>`<p role="alert" data-bh-sin-nomina-carga style="color:var(--amber)"><b>${esc(ns.length>1?ns.length+' originales':ns[0])}:</b> ${esc(t)}</p>`).join('');};
 const obraEmpresa=o=>String(o?.empresa_codigo||empresaDeObra(o)||'');
 const temporizar=(fn,ms)=>typeof setTimeout==='function'?setTimeout(fn,ms):null,cancelar=id=>{if(id!=null&&typeof clearTimeout==='function')clearTimeout(id);};
 function actual(v){return vista===v&&v.host.isConnected&&USER?.id===v.usuario;}
 // 08/12/2026 (H2): abierto desde el menú, el contexto queda en «Varios periodos · resolver por operación»: la semana de
 // cada transferencia sale de su obligación (identidad + periodo NOI), no de la semana del día. Las entradas que conocen
 // la semana (Conciliador, visor, finiquito) la siguen pasando.
 const ultimaSemana=(o,sem)=>{let n=0;try{n=isoWeekDe(o,new Date());}catch(e){}return Math.min(semanaMaxima(),Math.max(53,(Number(n)||0)+4,semanaValida(sem)&&Number(sem)<=semanaMaxima()?Number(sem):0));};
 const opcionesSemana=(sem,o)=>'<option value="">Varios periodos · resolver por operación</option>'+Array.from({length:ultimaSemana(o,sem)},(_,i)=>`<option value="${i+1}" ${sem!=null&&sem!==''&&i+1===Number(sem)?'selected':''}>S${i+1}</option>`).join('');
 // Primer día de la quincena desde la que se abre: el de su fotografía si es la que está en pantalla; si no, el del calendario del centro.
 function inicioQuincena(obra,op){
  const n=Number(op.semana)||0;if(!n||op.quincena||op.periodicidad==='SEMANAL')return '';
  const c=window.PLATINUM_CONCILIADOR_SEMANAL?.estado?.().data?.detalle?.cierre;
  if(c?.obra_id===obra.id&&Number(c.semana)===n&&c.periodo==='QUINCENAL'&&op.periodicidad==='QUINCENAL'&&c.snapshot?.desde)return String(c.snapshot.desde);
  try{const p=window.PLATINUM_PERIODOS?.resolver?.(obra.id,{semana:n,...(op.periodicidad?{periodicidad:op.periodicidad}:{})});return p?.periodicidad==='QUINCENAL'?p.desde:'';}catch(e){return '';}
 }
 // 29/12/2026: fechas y números de la semana o quincena elegida, para compararlos con lo que trae el PDF. null = «Varios periodos» o
 // periodo sin calendario: no hay con qué comparar y no se avisa nada.
 const MES_L=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'],dd=n=>String(n).padStart(2,'0');
 const inicioSemana=(o,n)=>new Date(Date.parse(semanaBaseObra(o)+'T12:00:00Z')+(n-1)*6048e5).toISOString().slice(0,10),mas=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
 function periodoFijo(c,obraId){
  const o=OBRAS.find(x=>x.id===obraId);if(!o||!c)return null;
  if(c.periodicidad==='QUINCENAL'){if(!c.mes||!c.anio)return null;const m=c.anio+'-'+dd(c.mes),fin=new Date(Date.UTC(c.anio,c.mes,0)).getUTCDate();
   return{desde:m+(c.quincena===2?'-16':'-01'),hasta:m+'-'+(c.quincena===1?'15':dd(fin)),numeros:[],nombre:(c.quincena?'la '+(c.quincena===1?'primera':'segunda')+' quincena de ':'el mes de ')+MES_L[c.mes-1]+' de '+c.anio};}
  const n=Number(c.semana)||0;if(!n)return null;
  let p=null;try{p=window.PLATINUM_PERIODOS?.candidatos?.(o.id,{semana:n,periodicidad:'SEMANAL'})||[];p=p.length>1?p.find(x=>x.anio===Number(c.anio)):p[0];}catch(e){p=null;}
  if(p)return{desde:p.desde,hasta:p.hasta,numeros:[p.numero_noi,n,...(p.claves_compatibles||[])].map(Number).filter(Boolean),nombre:'la semana '+(p.numero_noi?'NOI '+p.numero_noi:n)};
  if(window.PLATINUM_PERIODOS?.estricto(o))return null;
  const desde=inicioSemana(o,n);return{desde,hasta:mas(desde,6),numeros:[n],nombre:'la semana '+n};
 }
 // De qué semana parece ser el archivo: la que dice su texto, si sus fechas lo permiten; si no, la de la fecha del pago.
 function sugerirPeriodo(c,obraId,{numero,fecha}={}){
  const o=OBRAS.find(x=>x.id===obraId),P=window.PLATINUM_PERIODOS;if(!o)return null;let otro=null;
  if(typeof today==='function'&&fecha>today())fecha=null; // una fecha futura es una lectura o un año equivocado: no propone semana
  if(c.periodicidad==='QUINCENAL'){if(fecha)otro={...c,anio:Number(fecha.slice(0,4)),mes:Number(fecha.slice(5,7)),quincena:c.quincena?Number(fecha.slice(8))>15?2:1:null};}
  else{const cerca=x=>x&&(!fecha||fecha>=mas(x.desde,-7)&&fecha<=mas(x.hasta,60)),sem=(n,anio)=>({...c,semana:Number(n),anio:Number(anio)||ejercicioSemana(o,n)});
   if(P?.estricto(o)){const xs=n=>P.candidatos(o.id,{...n,periodicidad:'SEMANAL'}),p=(numero?xs({numero_noi:numero}).filter(cerca):[])[0]||(fecha?xs({fecha}):[])[0];if(p)otro=sem(p.semana,p.anio);}
   else{if(numero&&cerca(periodoFijo(sem(numero),obraId)))otro=sem(numero);
    else if(fecha){const n=Math.floor((Date.parse(fecha+'T12:00:00Z')-Date.parse(semanaBaseObra(o)+'T12:00:00Z'))/6048e5)+1;if(semanaValida(n)&&n<=semanaMaxima())otro=sem(n);}}}
  const per=otro&&periodoFijo(otro,obraId),hoy=periodoFijo(c,obraId);
  return per&&hoy&&per.desde!==hoy.desde?{contexto:otro,nombre:per.nombre}:null;
 }
 // Antes de archivar un PDF que no parece del periodo elegido. Cerrar la ventana es no subirlo.
 function preguntarPeriodo({nombre,texto,actual,otro,varios}){return new Promise(listo=>{
  const id='bh-periodo-'+(++secResolver);let hecho=false;const fin=x=>{if(hecho)return;hecho=true;if($(id))closeModal2();listo(x);};
  modal2(`<div class="m-head"><h2>¿De qué periodo son estos pagos?</h2><button type="button" class="x" data-bp="NO" aria-label="Cerrar">×</button></div>
   <div class="m-body" id="${id}"><p style="overflow-wrap:anywhere"><b>${esc(nombre)}</b></p><p role="alert" style="color:var(--red)"><b>No parece de ${esc(actual)}, que es la que tienes elegida.</b><br>${esc(texto)}</p>
    <p class="fhint">Todavía no se ha subido ni registrado nada. Un pago atrasado o adelantado sí puede ser de ${esc(actual)}: si lo es, confírmalo. Si te equivocaste de periodo, ${otro?'elige el correcto aquí mismo':'no lo subas y elige primero el correcto'}.${varios?' Tu respuesta vale también para los demás archivos de esta carga que tengan este mismo motivo.':''}</p></div>
   <div class="m-foot" style="flex-wrap:wrap"><button type="button" class="btn" data-bp="NO">No subirlo</button><button type="button" class="btn" data-bp="SI">Sí, son pagos de ${esc(actual)}</button>${otro?`<button type="button" class="btn dark" data-bp="CAMBIAR">Son de ${esc(otro)}</button>`:''}</div>`,'md');
  const caja=$(id)?.closest?.('.overlay');if(!caja)return fin('NO');
  caja.addEventListener('click',e=>{const b=e.target.closest('[data-bp]');if(b)fin(b.dataset.bp);});caja.querySelector('.m-foot [data-bp]')?.focus?.();
  const mirar=()=>{if(hecho)return;if(!caja.isConnected)return fin('NO');temporizar(mirar,250);};temporizar(mirar,250);});}
 async function abrir(opciones={}){
  if(vista?.servicio.ocupado()){toast('Espera a que termine la importación actual.','err');return;}
  vista?.servicio.cerrar();const clave='banco-historico-'+(++contador),usuario=USER?.id;
  const obra=OBRAS.find(o=>o.id===opciones.obra_id)||OBRA||OBRAS[0];if(!obra)return;
  // Desde una quincena, el mes y la mitad salen de sus fechas. Antes siempre proponía «Primera» y el pago de la segunda se cotejaba contra la anterior.
  const inicioQ=inicioQuincena(obra,opciones);
  if(inicioQ)opciones={...opciones,periodicidad:'QUINCENAL',anio:Number(inicioQ.slice(0,4)),mes:Number(inicioQ.slice(5,7)),quincena:Number(inicioQ.slice(8,10))>15?2:1};
  modal(`<div id="${clave}" style="display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:hidden">
   <div class="m-head"><h2>Importar pagos bancarios</h2><button type="button" class="x" data-bh="cerrar" aria-label="Cerrar">×</button></div>
   <div class="m-body" style="min-height:0;overflow:auto"><p>Globales e individuales, también de periodos anteriores. Se registra y concilia evidencia; esta operación no envía dinero al banco.</p>${opciones.aviso?`<p role="note" data-bh-aviso style="background:var(--blue-bg);border-radius:8px;padding:8px 12px"><b>${esc(opciones.aviso)}</b></p>`:''}
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px" data-bh-contexto data-sin-guardar>
     <label>Razón social<select data-bh-empresa>${[...new Set(OBRAS.map(obraEmpresa))].map(e=>`<option value="${esc(e)}" ${e===obraEmpresa(obra)?'selected':''}>${esc(EMPRESAS[e]?.corto||e)}</option>`).join('')}</select></label>
     <label>Centro<select data-bh-obra></select></label><label>Año<input type="number" min="2020" max="2100" data-bh-anio value="${opciones.semana&&opciones.periodicidad!=='QUINCENAL'&&!window.PLATINUM_PERIODOS?.estricto(obra)?ejercicioSemana(obra,opciones.semana):Number(opciones.anio)||(opciones.semana&&opciones.periodicidad!=='QUINCENAL'?window.PLATINUM_PERIODOS?.resolver(obra.id,{semana:Number(opciones.semana),periodicidad:'SEMANAL'})?.anio:0)||new Date().getFullYear()}"></label>
     <label>Periodicidad<select data-bh-per><option value="SEMANAL">Semanal</option><option value="QUINCENAL" ${opciones.periodicidad==='QUINCENAL'?'selected':''}>Quincenal</option></select></label>
     <label data-bh-semana-label>Semana<select data-bh-semana>${opcionesSemana(opciones.semana,obra)}</select></label>
     <label data-bh-mes-label hidden>Mes<select data-bh-mes>${Array.from({length:12},(_,i)=>`<option value="${i+1}" ${i+1===Number(opciones.mes||new Date().getMonth()+1)?'selected':''}>${i+1}</option>`).join('')}</select></label>
     <label data-bh-quincena-label hidden>Quincena<select data-bh-quincena><option value="1" ${Number(opciones.quincena)===1?'selected':''}>Primera</option><option value="2" ${Number(opciones.quincena)===2?'selected':''}>Segunda</option><option value="" ${[1,2].includes(Number(opciones.quincena))?'':'selected'}>Varias · resolver por operación</option></select></label>
     <label>Concepto<select data-bh-concepto>${[['TODOS','Mixto · resolver por operación'],['NOMINA','Nómina'],['FINIQUITO','Finiquitos'],['PREVISION_SOCIAL','Previsión social']].map(([k,t])=>`<option value="${k}" ${opciones.concepto===k?'selected':''}>${t}</option>`).join('')}</select></label>
    </div><button type="button" class="btn" data-bh="contexto" style="margin:10px 0">Actualizar contexto y archivos</button>
    <p class="fhint">La fecha de transferencia se conserva separada del periodo laboral. Con la conciliación NOI guardada ya puedes subir los comprobantes: no hace falta autorizar el cierre ni timbrar antes. El timbrado y la autorización posteriores usan la misma obligación, sin duplicar pagos.</p>
    <div role="status" aria-live="polite" data-bh-mensaje>Preparando contexto…</div><div data-bh-archivos></div><div data-bh-lectura></div>
   </div><div class="m-foot"><button type="button" class="btn" data-bh="cerrar">Cerrar</button><button type="button" class="btn" data-bh="previa" disabled>Revisar obligación y cheque</button><button type="button" class="btn dark" data-bh="confirmar" disabled>Confirmar importación y conciliación</button></div></div>`,'lg');
  const host=$(clave),v={host,usuario,servicio:null,pagina:0,opciones,ocupado:false};vista=v;
  const q=s=>host.querySelector(s),mensaje=t=>{if(actual(v))q('[data-bh-mensaje]').textContent=textoError(t);};
  function centros(preferido){q('[data-bh-obra]').innerHTML=OBRAS.filter(o=>obraEmpresa(o)===q('[data-bh-empresa]').value).map(o=>`<option value="${o.id}" ${o.id===preferido?'selected':''}>${esc(o.nombre)}</option>`).join('');}
  centros(obra.id);
  const core=window.PLATINUM_CONCILIADOR_CORE;
  v.servicio=window.PLATINUM_BANCO_HISTORICO.crear({
   context:()=>({obra_id:q('[data-bh-obra]').value,usuario_id:USER?.id,firma:JSON.stringify(contexto())}),rpc:(...a)=>sb.rpc(...a),get storage(){return sb.storage;},core,
   legacy:{global:parsePagoGlobal,individual:parsePagoIndividual},hash:sha256Hex,file:(bytes,name)=>new File([bytes],name,{type:'application/pdf'}),
   paginas:async bytes=>{if(!window.pdfjsLib)throw Error('No cargó el lector PDF');const doc=await pdfjsLib.getDocument({data:new Uint8Array(bytes)}).promise;try{const pp=[];for(let i=1;i<=doc.numPages;i++){const p=await doc.getPage(i),t=await p.getTextContent();pp.push({numero:i,texto:t.items.map(x=>x.str).join(' ')});}return pp;}finally{await doc.destroy();}},
   fragmento:async(bytes,pagina)=>{if(!window.PDFLib)throw Error('No cargó el separador de páginas PDF');const src=await PDFLib.PDFDocument.load(bytes),out=await PDFLib.PDFDocument.create();const [pg]=await out.copyPages(src,[pagina-1]);out.addPage(pg);return(await out.save()).buffer;},
   periodo:periodoFijo,sugerirPeriodo,preguntarPeriodo,inhabil:f=>{try{return PLATINUM_JORNADA.descansosObligatorios(f.slice(0,4)).some(d=>d.fecha===f);}catch(e){return false;}},
   ia:id=>iaLlamar(IA_FN.extract,{tipo:'bbva_historico_fragmento',archivo_id:id},160000),
   onChange:(s,ocupado)=>{v.ocupado=ocupado;if(actual(v)){cancelar(v.tSesion);v.tSesion=null;pintar(s);return;}
    // 08/12/2026 (O1): con otra sesión en la pestaña no se pinta nada del servicio; terminado lo que estaba en curso,
    // «Cerrar» queda disponible y la vista se repinta sola (con el lote detenido) cuando vuelve la sesión original.
    if(vista!==v||!v.host.isConnected)return;if(!ocupado)for(const b of v.host.querySelectorAll('[data-bh="cerrar"]'))b.disabled=false;
    if(v.tSesion==null){const revisarSesion=()=>{if(vista!==v||!v.host.isConnected){v.tSesion=null;return;}
      if(actual(v)){v.tSesion=null;pintar(v.servicio.estado());const l=v.servicio.estado()?.lote;if(l?.detenido)mensaje('Lote detenido: '+l.detenido+' Lo enviado antes del cambio pudo guardarse; «Continuar archivo archivado» muestra el avance real y reanudar no duplica.');return;}
      v.tSesion=temporizar(revisarSesion,150);};v.tSesion=temporizar(revisarSesion,150);}},
   onConfirmed:async(r,s)=>{if(!actual(v))return;markWrite();if(OBRA?.id===s.obra_id){window._pendingRT=true;window._pendingRTManual=true;}if(r?.silencioso)return;if(r?.pendientes){if(!r.con_error)toast('Pagos registrados; ya aparecen en la ficha de cada trabajador.','ok');return;}
    // 11/12/2026: sin ningún pago registrado no se avisa en verde (antes «Resultado guardado» salía en verde aunque nada se registrara).
    const c=conteoResultados(r?.resultados);toast(c.registradas?'Resultado guardado: '+textoConteo(c):'No se registró ningún pago: '+textoConteo(c),c.registradas?'ok':'err');}
  });
  function contexto(){const per=q('[data-bh-per]').value,sem=q('[data-bh-semana]').value;return{empresa_codigo:q('[data-bh-empresa]').value,anio:Number(q('[data-bh-anio]').value),periodicidad:per,semana:per==='SEMANAL'&&sem?Number(sem):null,
   mes:per==='QUINCENAL'?Number(q('[data-bh-mes]').value):null,quincena:per==='QUINCENAL'&&q('[data-bh-quincena]').value?Number(q('[data-bh-quincena]').value):null,concepto:q('[data-bh-concepto]').value};}
  function periodos(){const quin=q('[data-bh-per]').value==='QUINCENAL';q('[data-bh-semana-label]').hidden=quin;q('[data-bh-mes-label]').hidden=!quin;q('[data-bh-quincena-label]').hidden=!quin;}
  periodos();
  let secCalendario=0;
  async function calendario(){
   const api=window.PLATINUM_PERIODOS;if(!api)return;const g=++secCalendario,o=OBRAS.find(o=>o.id===q('[data-bh-obra]').value),per=q('[data-bh-per]').value;let an=Number(q('[data-bh-anio]').value);
   const sel=q('[data-bh-semana]');
   if(!api.estricto(o)){if(sel.dataset.calendario||sel.dataset.semanas!==o.id){const v0=sel.value;sel.innerHTML=opcionesSemana(null,o);delete sel.dataset.calendario;sel.dataset.semanas=o.id;sel.value=[...sel.querySelectorAll('option')].some(x=>x.getAttribute('value')===v0)?v0:'';}return;}
   sel.dataset.calendario=o.id;q('[data-bh-semana]').innerHTML='<option value="">Varios periodos · resolver por fechas</option>';
   const d=await api.cargar(o.id);if(!actual(v)||g!==secCalendario)return;
   // Al abrir desde una semana, el año es el de esa semana en el calendario del centro (NOI 54 empieza el 28/12/2026 y es de 2027).
   if(!v.anioListo&&opciones.semana&&o.id===obra.id){const xs=d.periodos.filter(p=>p.periodicidad===per&&p.semana===Number(opciones.semana));if(xs.length&&!xs.some(p=>p.anio===an)){an=xs[xs.length-1].anio;q('[data-bh-anio]').value=an;}}
   v.anioListo=true;
   const ps=d.periodos.filter(p=>p.anio===an&&p.periodicidad===per),current=ps.find(p=>o.id===obra.id&&p.semana===Number(opciones.semana));
   q('[data-bh-semana]').innerHTML='<option value="">Varios periodos · resolver por fechas</option>'+ps.map(p=>`<option value="${p.semana}">${esc(api.etiqueta(o,p))}</option>`).join('');
   q('[data-bh-semana]').value=String(current?.semana||'');
   if(!ps.length)mensaje('No hay periodos NOI documentados para este centro, año y periodicidad. Incorpóralos en Recibos PDF y XML → Calendario NOI; puedes conservar aquí los originales bancarios con su fecha real.');
  }
  async function cargar(){cancelar(v.tContexto);v.contextoSucio=false;mensaje('Validando permisos y contexto…');await v.servicio.abrir(contexto());
   mensaje(v.servicio.estado()?.puede_importar===false?'Contexto autorizado. Tu cuenta es de consulta: puedes revisar lo archivado, no cargar comprobantes.':'Contexto autorizado. Puedes cargar comprobantes; archivos, personas y fuentes se consultan por sección y no bloquean el archivo del original.');}
  // Cambiar Razón social, Centro, Año, Periodicidad, Semana o Concepto aplica el contexto solo (08/12/2026). Antes el
  // selector de archivos quedaba deshabilitado sin aviso visible y «Continuar archivo archivado» fallaba en el navegador
  // hasta pulsar «Cargar contexto y archivos»: la persona elegía la semana de sus comprobantes y no podía cargar nada.
  function programarContexto(){cancelar(v.tContexto);v.tContexto=temporizar(async()=>{v.tContexto=null;if(!actual(v)||!v.contextoSucio)return;
   if(v.ocupado)return programarContexto();try{await cargar();}catch(e){mensaje('No se actualizó el contexto: '+e.message);}},350);}
  function estadoCarga(s){const fi=q('[data-bh-files]');if(!fi)return;
   const motivo=!s?'Preparando el contexto…':v.contextoSucio?'Actualizando el contexto elegido…':s.secciones?.contexto?.estado==='CARGANDO'?'Validando permisos y contexto…':s.secciones?.contexto?.estado==='ERROR'?'No se validó el contexto: '+(s.secciones.contexto.error||'reintenta con «Actualizar contexto y archivos»'):!s.puede_importar?'Tu cuenta sólo consulta en este centro; no puede cargar comprobantes.':v.ocupado?'Espera a que termine la operación en curso.':'';
   fi.disabled=!!motivo;fi.title=motivo;const h=q('[data-bh-files-estado]');if(h)h.textContent=motivo;
   for(const x of host.querySelectorAll('[data-bh-archivo],[data-bh-anterior]'))x.disabled=!s||v.ocupado||!!v.contextoSucio;}
  const SECCIONES={archivos:'Archivos del periodo',resumen:'Avance por original',personas:'Personas del centro',fuentes:'Fuentes de conciliación',anteriores:'Originales anteriores'};
  function secciones(s){return '<ul class="fhint" data-bh-secciones style="margin:4px 0 8px;padding-left:18px">'+Object.entries(SECCIONES).filter(([k])=>k!=='anteriores'||s.puede_importar).map(([k,t])=>{const x=s.secciones?.[k]||{};
    const txt=x.estado==='CARGANDO'?'Cargando…':x.estado==='ERROR'?'<span style="color:var(--red)">'+esc(x.error||'Error')+'</span> <button type="button" class="btn" data-bh="reintentar" data-sec="'+k+'">Reintentar</button>':x.estado==='LISTO'?'Listo'+(x.total!=null?' · '+x.total:''):(k==='fuentes'?'Se consultan con el periodo o las fechas del comprobante':'Pendiente');
    return '<li data-bh-sec="'+k+'" data-estado="'+esc(x.estado||'PENDIENTE')+'">'+t+': '+txt+(x.aviso?' <span>'+esc(x.aviso)+'</span>':'')+(x.mas?' <button type="button" class="btn" data-bh="mas" data-sec="'+k+'">Cargar más</button>':'')+'</li>';}).join('')+'</ul>';}
  // Los plegables conservan su estado entre repintados (H12): antes se cerraban en cada actualización.
  function pintar(s){const abiertos=new Set([...host.querySelectorAll('details[data-bh-det]')].filter(d=>d.open).map(d=>d.dataset.bhDet));
   try{pintarBase(s);}finally{for(const d of host.querySelectorAll('details[data-bh-det]'))if(abiertos.has(d.dataset.bhDet))d.open=true;}}
  function pintarBase(s){
   for(const b of host.querySelectorAll('button,[data-bh-contexto] input,[data-bh-contexto] select'))b.disabled=v.ocupado;
   const archivo=s?.archivo,filas=archivo?.propuesta?.records||[],pre=s?.previa?.filas||[];
   q('[data-bh="previa"]').disabled=v.ocupado||v.contextoSucio||!filas.length;
   q('[data-bh="confirmar"]').disabled=v.ocupado||v.contextoSucio||!s?.previa||!s?.puede_importar;
   if(!s){q('[data-bh-lectura]').innerHTML='';return;}
   pintarArchivos(s,archivo);
   if(!archivo){q('[data-bh-lectura]').innerHTML='<p class="fhint">Selecciona o carga un original para continuar.</p>';return;}
   const pages=archivo.propuesta?.paginas||[],totPag=Math.max(1,Math.ceil(filas.length/50));v.pagina=Math.min(v.pagina,totPag-1);
   const rl=v.servicio.resumenListas?.(),lote=s.lote?.archivo_id===archivo.id?s.lote:null,marcadas=filas.filter(r=>r.seleccionado).length,bloqueo=v.ocupado||!s.puede_importar;
   const global=filas.length?`<div data-bh-global class="card" style="margin:8px 0;padding:8px">
     <label><input type="checkbox" data-bh-todas ${marcadas===filas.length?'checked':''} ${bloqueo?'disabled':''}> Marcar o desmarcar todas (${marcadas} de ${filas.length})</label>
     <button type="button" class="btn dark" data-bh="lote" ${bloqueo||v.contextoSucio||(rl&&!rl.listas.length)?'disabled':''}>Confirmar todas las operaciones listas (${rl?rl.listas.length:'—'})</button>
     <span class="fhint">${rl?`${rl.listas.length} listas y marcadas · ${monto(rl.importe)} · ${rl.desmarcadas} desmarcadas · ${rl.conciliadas} ya conciliadas`:'Se actualizará la vista previa para contar las listas.'}</span>
     ${rl?Object.entries(EXCLUIDAS).map(([k,t])=>rl.excluidas[k]?.length?`<details data-bh-cat="${k}" data-bh-det="cat-${k}"><summary>${esc(t)}: ${rl.excluidas[k].length}</summary><ul>${rl.excluidas[k].map(x=>`<li>Operación ${x.fila} · ${esc(x.titular)} · ${esc(etiqueta(x.motivo))}</li>`).join('')}</ul></details>`:'').join(''):''}
     ${lote?`<div data-bh-lote-estado role="status" aria-live="polite"><progress max="${lote.totales.total||1}" value="${lote.totales.procesados}"></progress> ${lote.totales.procesados} de ${lote.totales.total} · ${esc(totalesTexto(lote.totales))}
      ${lote.detenido?`<p class="fhint" data-bh-detenido><b>Lote detenido:</b> ${esc(lote.detenido)}</p>`:''}
      ${lote.totales.FALLIDO&&!lote.en_curso?`<button type="button" class="btn" data-bh="reintentar-fallidas">Reintentar solo fallidas (${lote.totales.FALLIDO})</button>`:''}</div>`:''}
    </div>`:'';
   const sinNomina=v.servicio.periodoSinNomina?.(),op=v.servicio.otroPeriodo?.(),mover=op?.otro?v.servicio.paraMover(op.otro.contexto.semana):0;
   const avisoOtro=op?`<div role="alert" data-bh-otro-periodo class="card" style="margin:8px 0;padding:10px;border:1px solid var(--red)"><p style="color:var(--red);margin:0 0 6px"><b>Estos pagos no parecen de ${esc(op.per.nombre)}.</b> ${esc(op.texto)}</p>
     <p class="fhint" style="margin:0 0 8px">${op.filas.size===filas.length?'No se registra nada':op.filas.size+' de '+filas.length+' operación(es) no se registran'} hasta que confirmes de qué semana son. Un pago atrasado o adelantado sí puede ser de ${esc(op.per.nombre)}.</p>
     ${s.puede_importar?`<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-bh="periodo-si" ${v.ocupado?'disabled':''}>Sí, son pagos de ${esc(op.per.nombre)}</button>${mover?`<button type="button" class="btn dark" data-bh="periodo-mover" data-semana="${op.otro.contexto.semana}" ${v.ocupado?'disabled':''}>Son de ${esc(op.otro.nombre)}: pasar ${mover} operación(es)</button>`:''}</div>${!mover?'<p class="fhint" style="margin:8px 0 0">Si son de otra semana, abre «Resolver operación» y elige la obligación que les corresponde.</p>':''}`:''}</div>`:'';
   const filasHtml=filas.slice(v.pagina*50,v.pagina*50+50).map((r,j)=>{const i=v.pagina*50+j,p=pre.find(x=>x.fila===i+1),res=s.resultados.find(x=>x.fila===i+1),f=p?.fuente;
    const ch=p?.cheques.find(c=>c.estatus!=='CANCELADO'),accion=p?.accion_cheque==='CANCELAR_AUTOMATICO'?'Se cancelará automáticamente el pendiente sin folios':p?.accion_cheque==='CONFIRMAR_CANCELACION'?'Requiere confirmar el cheque físico':p?.accion_cheque==='REVISAR_PROCEDIMIENTO'?'Cheque protegido: se conserva':'Sin cambio automático del cheque';
    return `<tr><td><input type="checkbox" data-bh-sel="${i}" ${r.seleccionado?'checked':''} ${v.ocupado||!s.puede_importar?'disabled':''} aria-label="Incluir operación ${i+1}"></td>
     <td><b>${esc(r.titular||'Beneficiario pendiente')}</b><div class="fhint">Beneficiario · cuenta destino ${esc(r.mask?'…'+r.mask:(r.cuenta||'por leer'))} · página ${r.pagina||'—'}</div>${r.ordenante?`<div class="fhint" data-bh-ordenante>Ordenante: ${esc(r.ordenante)}${r.cuenta_origen?' · cuenta …'+esc(String(r.cuenta_origen).slice(-4)):''}</div>`:''}${r.asociacion?.aviso?`<div class="fhint" style="color:var(--amber)">${esc(r.asociacion.aviso)}</div>`:''}
      ${r.evidencia?`<details data-bh-evidencia data-bh-det="ev-${i}"><summary>Evidencia · página ${r.pagina||'—'}</summary><ul>${Object.entries(CAMPOS_EVIDENCIA).filter(([k])=>r.evidencia[k]).map(([k,t])=>`<li>${t}: <code>${esc(r.evidencia[k])}</code></li>`).join('')}</ul></details>`:''}
      <span class="badge" data-bh-etapa="${i}">${esc(ETAPAS[v.servicio.etapa?.(i)]||'Leído')}</span><button type="button" class="btn" data-bh="resolver" data-i="${i}" ${!s.puede_importar?'disabled':''}>Resolver operación</button></td>
     <td>${esc(fechaClara(r.fecha||'Pendiente'))}<br>${esc(r.estado||'Pendiente')}<div class="fhint">${esc(r.folio||'Referencia pendiente')}</div></td><td>${monto(r.importe)}</td>
     <td>${esc(f?.nombre||(p?'Sin obligación vinculada':res?.obligacion_id?'Vinculado a su obligación':'Obligación por revisar'))}<br>${esc(f?.concepto||r.concepto||s.contexto.concepto)}<div class="fhint">${f?`${periodoBreve(f.semana,s.obra_id)} · ${esc(fechaClara(f.desde))} al ${esc(fechaClara(f.hasta))} · ${esc(f.periodicidad)}`:p?'Periodo laboral por verificar':'Periodo y cheque: pulsa «Revisar obligación y cheque».'}</div>${p?.complemento_prevision?'<div class="fhint">Se aplica también '+monto(Number(r.importe)-Number(p.saldo_fiscal))+' a previsión autorizada, separada del neto fiscal.</div>':''}${f?.fecha_baja?'<div class="fhint">Ciclo '+esc(fechaClara(f.ciclo_desde||'por verificar'))+' · baja '+esc(fechaClara(f.fecha_baja))+'</div>':''}</td>
     <td><strong>${esc(res&&(FINAL_FILA.has(res.estado)||!p)?etiqueta(res.estado):p?.estado?etiquetaDe(p):etiqueta(res?.estado||'PENDIENTE_DE_VISTA_PREVIA'))}</strong>${op?.filas.has(i+1)&&!FINAL_FILA.has(res?.estado)?'<p class="fhint" style="color:var(--red);white-space:normal">No parece de '+esc(op.per.nombre)+'</p>':''}${res&&p&&!FINAL_FILA.has(res.estado)&&res.estado!==p.estado?'<p class="fhint">Resultado anterior: '+esc(etiqueta(res.estado))+'</p>':(globalThis.explicacionBanco?.(res)??res?.explicacion)?'<p class="fhint">'+esc(res.explicacion)+'</p>':''}${lote?.filas?.[i+1]?'<p class="fhint" data-bh-lote-fila="'+(i+1)+'">Lote: '+esc(LOTE[lote.filas[i+1].estado]||lote.filas[i+1].estado)+(lote.filas[i+1].motivo?' · '+esc(lote.filas[i+1].motivo):'')+'</p>':''}${p?'<div class="fhint">Saldo anterior: '+monto(p.saldo_antes)+'</div>':''}</td>
     <td>${ch?`Cheque ${esc(ch.num_cheque||'sin número')} · consecutivo ${esc(ch.consecutivo||'sin consecutivo')}<br>${monto(ch.importe)} · ${esc(ch.estatus)}`:p?'Sin cheque activo':''}${p?.pagos_similares?.some(pg=>String(pg.semana).replace(/\D/g,'')!==String(p.periodo.semana))?'<div class="fhint">El pago compatible se vinculará al periodo laboral mostrado si no tiene aplicaciones anteriores.</div>':''}${p?'<div class="fhint">'+esc(accion)+'</div>':''}${p?.pagos_similares?.length?'<div class="fhint">Se reutilizará el pago compatible existente, salvo operación distinta documentada.</div>':''}</td></tr>`;});
   q('[data-bh-lectura]').innerHTML=`<h3 style="overflow-wrap:anywhere">${esc(archivo.nombre)} · ${filas.length} operaciones</h3>
    ${avisoOtro}
    ${sinNomina?`<p role="alert" data-bh-sin-nomina style="color:var(--amber);font-weight:600">${esc(sinNomina.texto)}</p>`:''}
    ${archivo.aviso_lectura||v.servicio.desactualizada?.(archivo)?`<p data-bh-aviso-lector style="color:var(--amber)">${esc(archivo.aviso_lectura||'Lectura de una versión anterior del lector: reprocésala desde el original antes de confirmar.')}</p>`:''}
    <p class="fhint">Lector ${esc(archivo.propuesta?.lector_version||'anterior')}${(archivo.propuesta?.lecturas||[]).length?' · '+archivo.propuesta.lecturas.length+' lectura(s) anterior(es) conservada(s) con su revisión':''} · huella ${esc(String(archivo.sha256||'').slice(0,12))} ${s.puede_importar&&!archivo.padre_id?'<button type="button" class="btn" data-bh="reprocesar">Reprocesar lectura</button>':''}</p>
    ${s.previaCargando||s.previaProgreso?'<p role="status" data-bh-previa-estado="CARGANDO">Asociando beneficiarios y proponiendo obligaciones…'+(s.previaProgreso?.total?' <progress max="'+s.previaProgreso.total+'" value="'+s.previaProgreso.hechas+'"></progress> '+s.previaProgreso.hechas+' de '+s.previaProgreso.total+' operaciones':'')+'</p>':s.previaError?`<p role="alert" data-bh-previa-estado="ERROR" style="color:var(--red)">No se construyó la propuesta: ${esc(s.previaError)} <button type="button" class="btn" data-bh="previa">Reintentar</button></p>`:''}<p class="fhint">Contexto del original: ${esc(archivo.contexto.empresa_codigo)} · ${archivo.contexto.anio} · ${esc(archivo.contexto.periodicidad)} · ${archivo.contexto.semana?periodoBreve(archivo.contexto.semana,s.obra_id):'periodos por operación'}</p>${!pages.length&&s.puede_importar?'<button class="btn" data-bh="reanudar">Reintentar lectura del original</button>':''}
    ${(archivo.propuesta?.validacion?.errores||[]).map(e=>'<p data-bh-validacion role="alert" style="color:var(--amber);overflow-wrap:anywhere">'+esc(e)+'</p>').join('')}
    ${pages.some(p=>p.pendiente)?'<p style="color:var(--amber)">Hay fragmentos pendientes. Las lecturas correctas se conservan; puedes importar las operaciones revisadas y continuar las demás después.</p>':''}
    <details data-bh-det="paginas"><summary>Lectura por página y recuperación</summary>${pages.map(p=>`<p>Página ${p.numero} · ${p.records?.length||0} operaciones · ${esc(p.lector||'pendiente')} ${p.error?'<span style="color:var(--red)">'+esc(p.error)+'</span>':''} <button type="button" class="btn" data-bh="completar" data-pagina="${p.numero}" ${!s.puede_importar?'disabled title="Tu cuenta sólo consulta"':''}>Completar sólo esta página</button></p>`).join('')}</details>
    ${global}<div style="overflow:auto;max-height:48vh">${ctrlTabla(['Incluir','Trabajador leído','Transferencia / referencia','Importe','Obligación propuesta','Resultado','Acción sobre cheque'],filasHtml,'No se reconocieron operaciones. El original permanece archivado.')}</div>
    ${totPag>1?`<div style="display:flex;gap:8px"><button type="button" class="btn" data-bh="pagina" data-page="${v.pagina-1}" ${v.pagina===0?'disabled':''}>Anterior</button><span>${v.pagina+1} de ${totPag}</span><button type="button" class="btn" data-bh="pagina" data-page="${v.pagina+1}" ${v.pagina+1===totPag?'disabled':''}>Siguiente</button></div>`:''}`;   const todas=q('[data-bh-todas]');if(todas)todas.indeterminate=marcadas>0&&marcadas<filas.length;
  }
  // El selector de archivos y el de originales se crean una sola vez y sólo se actualizan: volver a escribirlos con
  // innerHTML en cada cambio de estado dejaba huérfano un diálogo de archivos abierto (la selección se perdía).
  function pintarArchivos(s,archivo){const cont=q('[data-bh-archivos]');
   if(!cont.querySelector('[data-bh-files]'))cont.innerHTML=`<div data-bh-secciones-host></div>
    <label>PDF globales o individuales (puedes elegir varios)<input data-bh-files type="file" accept=".pdf,application/pdf" multiple></label><p class="fhint" data-bh-files-estado role="status"></p>
    <label>Continuar archivo archivado<select data-bh-archivo><option value="">Selecciona un original</option></select></label><div data-bh-anteriores-host></div><div data-bh-subidos></div><div data-bh-pendientes></div>`;
   cont.querySelector('[data-bh-secciones-host]').innerHTML=secciones(s);
   const resumen=new Map((s.resumen?.filas||[]).map(a=>[a.id,a])),lista=s.archivos.map(a=>({...a,...(resumen.get(a.id)||{})}));
   const sel=cont.querySelector('[data-bh-archivo]'),firma=JSON.stringify([archivo?.id||'',lista.map(a=>[a.id,a.nombre,a.estado,a.operaciones,a.registradas])]);
   if(sel.dataset.firma!==firma){sel.innerHTML='<option value="">Selecciona un original</option>'+lista.map(a=>`<option value="${esc(a.id)}">${esc(a.nombre)} · ${esc(avanceArchivo(a))}</option>`).join('');sel.dataset.firma=firma;}
   sel.value=archivo?.id&&lista.some(a=>a.id===archivo.id)?archivo.id:'';
   const ant=cont.querySelector('[data-bh-anteriores-host]'),firmaAnt=JSON.stringify([!!s.puede_importar,(s.anteriores||[]).map(x=>x.id)]);
   if(ant.dataset.firma!==firmaAnt){ant.innerHTML=s.puede_importar&&(s.anteriores||[]).length?'<label>Recuperar originales del flujo anterior<select data-bh-anterior><option value="">Selecciona original archivado</option>'+(s.anteriores||[]).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.nombre)+'</option>').join('')+'</select></label>':'';ant.dataset.firma=firmaAnt;}
   estadoCarga(s);pintarSubidos(s);pintarPendientes(s);}
  const NUM=x=>x==null?'—':String(x);
  function pintarSubidos(s){const box=q('[data-bh-subidos]');if(!box)return;const u=s.subidos;if(!u){box.innerHTML='';return;}
   const ok=u.filas.filter(f=>f.id&&!f.error&&f.operaciones>0),bloqueo=v.ocupado||!s.puede_importar||!!v.contextoSucio;
   box.innerHTML=`<div class="card" data-bh-subidos-panel style="margin:8px 0;padding:8px"><b>${u.en_curso?'Cargando '+u.filas.length+' de '+u.total+' original(es)…':'Resultado de la carga: '+u.filas.length+' original(es)'}</b>
    <div style="overflow:auto">${ctrlTabla(['Archivo','Resultado','Operaciones','Con trabajador','Listas para registrar','Detalle'],u.filas.map(f=>`<tr data-bh-subido="${esc(f.id||'')}"><td>${esc(f.nombre||'')}</td>
     <td>${f.cancelado?'No se subió':f.error?'<b style="color:var(--red)">No se cargó</b>':f.repetido?'Ya estaba archivado · se reutiliza su lectura':'Archivado y leído'}${f.archivado_en?' · <b>está en '+esc(f.archivado_en)+'</b>':f.movido?' · <b>en '+esc(f.movido)+'</b>':''}${f.tipo?' · '+esc(f.tipo==='GLOBAL'?'global':'individual'):''}</td><td>${NUM(f.operaciones)}</td><td>${NUM(f.asociadas)}</td><td>${NUM(f.listas)}</td>
     <td>${f.otro_periodo?'<p style="color:var(--red);margin:0 0 4px"><b>No parece del periodo elegido.</b> '+esc(f.otro_periodo)+'</p><button type="button" class="btn" data-bh="abrir-original" data-id="'+esc(f.id)+'" '+(bloqueo?'disabled':'')+'>Abrir y confirmar</button> ':''}${f.error?esc(f.error):[f.sin_leer?f.sin_leer+' renglón(es) del PDF no se pudieron leer: revísalos en el original':'',f.incompletas?f.incompletas+' con lectura incompleta':'',f.paginas_pendientes?f.paginas_pendientes+' página(s) pendientes':'',f.sin_fuente?f.sin_fuente+' sin conciliación NOI guardada ni recibo timbrado de su periodo (vinculación pendiente)':'',f.previa_error?'Vista previa: '+f.previa_error:''].filter(Boolean).map(esc).join(' · ')||(f.otro_periodo?'':'—')}</td></tr>`),'Sin archivos.')}</div>
    ${avisosPeriodo(u.filas)}${!u.en_curso&&ok.length?`<button type="button" class="btn dark" data-bh="subidos-lote" ${bloqueo?'disabled':''}>Registrar lo listo en ${ok.length} original(es) cargado(s)</button>`:''}</div>`;}
  function pintarPendientes(s){const box=q('[data-bh-pendientes]');if(!box)return;
   const pend=v.servicio.pendientes?.()||[],ops=pend.reduce((t,a)=>t+(a.exitosas_sin_registrar!=null?a.exitosas_sin_registrar:a.operaciones!=null?Math.max(0,a.operaciones-(a.registradas||0)):0),0),sinLeer=pend.filter(a=>a.sin_lectura).length,l=s.lotePendientes,bloqueo=v.ocupado||!s.puede_importar||!!v.contextoSucio;
   // 09/12/2026 (R-9): pagos registrados que esperan conciliador autorizado. Quien puede conciliar los ve como pendientes (el
   // servidor los marca) y los concilia con el mismo recorrido; quien no puede sólo recibe el aviso.
   const vinc=pend.reduce((t,a)=>t+(Number(a.vinculables)||0),0),porAut=pend.reduce((t,a)=>t+(Number(a.por_autorizar)||0),0),espera=!s.puede_conciliar?Number(s.resumen?.totales?.por_autorizar)||0:0;
   // Mientras se recarga el contexto del mismo centro se conserva la lista (inhabilitada) para no cerrar lo abierto (H12).
   if(!pend.length&&!l&&!espera){if(box.innerHTML&&box.dataset.obra===String(s.obra_id||'')&&['contexto','archivos','resumen'].some(k=>['CARGANDO','PENDIENTE'].includes(s.secciones?.[k]?.estado))){for(const b of box.querySelectorAll('button'))b.disabled=true;return;}box.innerHTML='';return;}
   box.dataset.obra=String(s.obra_id||'');
   box.innerHTML=`<div class="card" data-bh-pendientes-panel style="margin:8px 0;padding:8px"><b>Originales con transferencias exitosas sin registrar: ${pend.length}${ops?' · '+ops+' operación(es)':''}${sinLeer?' · '+sinLeer+' sin lectura':''}${vinc?' · '+vinc+' pago(s) registrado(s) cuya obligación ya existe':''}${porAut?' · '+porAut+' pago(s) registrado(s) por autorizar':''}</b>
    ${vinc?'<p class="fhint" data-bh-vinculables>Incluye pagos registrados con vinculación pendiente cuya obligación ya existe (conciliación NOI guardada, cierre o recibo). «Registrar lo listo» concilia los que coinciden, con el mismo pago y sin duplicarlo; los que piden confirmar identidad o cheque se resuelven abriendo el original.</p>':''}
    ${porAut?'<p class="fhint" data-bh-por-autorizar="conciliar">Incluye pagos ya registrados que esperaban a un conciliador autorizado: «Registrar lo listo» con tu cuenta los concilia sin duplicar el pago.</p>':''}${espera?'<p class="fhint" data-bh-por-autorizar="esperar">'+espera+' pago(s) registrado(s) esperan a un conciliador autorizado (administrador de cierre o permiso «conciliar transferencias»). Quien lo tenga los concilia con «Registrar lo listo»; no se registran de nuevo.</p>':''}
    <p class="fhint">Leído no es pagado: el pago aparece en la ficha cuando su operación se registra. «Registrar lo listo» abre cada original, lo relee si cambió el lector, actualiza su vista previa y registra sólo las operaciones exitosas con trabajador, obligación e importe compatibles. Las que requieren decisión (cheque, pago parcial, identidad, periodo o duplicado) quedan sin cambios con su causa. No envía dinero al banco.</p>
    ${pend.length?`<details data-bh-det="pend-lista"><summary>Ver originales pendientes</summary><ul>${pend.slice(0,30).map(a=>`<li data-bh-pendiente="${esc(a.id)}">${esc(a.nombre)} · ${esc(avanceArchivo(a))} <button type="button" class="btn" data-bh="abrir-original" data-id="${esc(a.id)}" ${bloqueo?'disabled':''}>Abrir</button></li>`).join('')}${pend.length>30?'<li>y '+(pend.length-30)+' más</li>':''}</ul></details>
    <button type="button" class="btn dark" data-bh="pendientes-lote" ${bloqueo?'disabled':''}>Registrar lo listo en ${pend.length} original(es) pendiente(s)</button>`:''}
    ${l?`<div data-bh-pendientes-estado role="status" aria-live="polite"><progress max="${l.total||1}" value="${l.hechos}"></progress> ${l.hechos} de ${l.total} original(es)${l.en_curso?' · procesando…':''} · registradas ${l.totales.CONFIRMADO} · ya existentes ${l.totales.YA_EXISTENTE} · fallidas ${l.totales.FALLIDO} · pendientes ${l.totales.PENDIENTE}${esc(porAutorizar(l.totales))}
     ${Object.entries(EXCLUIDAS).filter(([k])=>l.excluidas[k]).map(([k,t])=>'<div class="fhint">'+esc(t)+': '+l.excluidas[k]+'</div>').join('')}${l.detenido?'<p class="fhint"><b>Recorrido detenido:</b> '+esc(l.detenido)+'</p>':''}
     <details data-bh-det="pend-detalle"><summary>Detalle por original</summary><ul>${l.archivos.map(f=>`<li data-bh-pendiente-resultado="${esc(f.id)}">${esc(f.nombre)} · ${esc(({PROCESANDO:'Procesando',TERMINADO:'Terminado',CON_FALLAS:'Con fallas',DETENIDO:'Detenido',ERROR:'Error',SIN_LISTAS:'Sin operaciones listas',SIN_PENDIENTES_LISTAS:'Sin operaciones listas pendientes',SIN_VISTA_PREVIA:'Sin vista previa',SIN_LECTURA:'Sin operaciones legibles',SIN_NOMINA:'Falta la conciliación NOI del periodo',OTRO_PERIODO:'No parece del periodo elegido'})[f.estado]||f.estado)} · registradas ${f.confirmadas} · ya existentes ${f.ya_existentes}${f.fallidas?' · fallidas '+f.fallidas:''}${f.por_autorizar?' · por autorizar '+f.por_autorizar:''}${f.motivo?' · '+esc(f.motivo):f.otro_periodo?' · una parte quedó sin registrar: '+esc(f.otro_periodo):''}${f.otro_periodo?` <button type="button" class="btn" data-bh="abrir-original" data-id="${esc(f.id)}" ${bloqueo?'disabled':''}>Abrir y confirmar</button>`:''}</li>`).join('')}${(l.con_error||[]).filter(f=>f.estado==='SIN_PROCESAR').map(f=>`<li data-bh-pendiente-resultado="${esc(f.id)}">${esc(f.nombre)} · Sin procesar</li>`).join('')}</ul></details>
     ${!l.en_curso&&l.con_error?.length?`<p role="alert" data-bh-con-error style="color:var(--red)"><b>${l.con_error.length} original(es) no se terminaron de registrar.</b> ${esc(causas(l.con_error))}</p><button type="button" class="btn dark" data-bh="reintentar-originales" ${bloqueo?'disabled':''}>Reintentar ${l.con_error.length===1?'ese original':'esos '+l.con_error.length+' originales'}</button>`:''}</div>`:''}</div>`;}
  // Una causa por motivo, con los archivos que la comparten.
  function causas(xs){const g=new Map();for(const f of xs){const m=f.motivo||f.falla||'Sin respuesta del servidor';g.set(m,[...(g.get(m)||[]),f.nombre]);}return [...g].map(([m,n])=>n.join(', ')+': '+m).join(' · ');}
  async function registrarPendientes(ids,origen){
   const pend=ids||v.servicio.pendientes().map(a=>a.id);if(!pend.length)throw Error('No hay originales con operaciones sin registrar');
   if(!confirm(`Se abrirán ${pend.length} original(es) ${origen==='subidos'?'recién cargado(s)':'con operaciones sin registrar'} y se registrarán sólo las operaciones listas: transferencia exitosa, trabajador identificado y obligación e importe compatibles.\nLas que requieren decisión (cheque, pago parcial, identidad, periodo o duplicado) quedan sin cambios con su causa.\nCada operación se revalida en el servidor y no se duplica si ya estaba registrada. No se envía dinero al banco.`+avisoConciliador(v.servicio.estado())+(origen==='subidos'?enOtroPeriodo(v.servicio.estado().subidos?.filas):'')+`\n¿Continuar?`))return;
   mensaje('Registrando lo listo en '+pend.length+' original(es)…');
   const r=await v.servicio.registrarPendientes(pend),mal=r.con_error||[],hechas=r.totales.CONFIRMADO+(r.totales.POR_AUTORIZAR||0),otro=r.archivos.filter(f=>f.otro_periodo).length;
   mensaje((r.detenido?'Recorrido detenido: '+r.detenido+' · ':'Recorrido terminado · ')+`${r.hechos} de ${r.total} original(es) · registradas ${r.totales.CONFIRMADO} · ya existentes ${r.totales.YA_EXISTENTE} · fallidas ${r.totales.FALLIDO} · pendientes ${r.totales.PENDIENTE}`+porAutorizar(r.totales)+(Object.values(r.excluidas).some(Boolean)?' · por revisar '+Object.values(r.excluidas).reduce((a,b)=>a+b,0):'')+(mal.length?' · '+mal.length+' original(es) SIN TERMINAR'+(r.detenido?'':': '+causas(mal)):'')+(otro?' · '+otro+' original(es) no parecen del periodo elegido: ábrelos y confírmalo':''));
   if(mal.length||otro){const d=q('[data-bh-det="pend-detalle"]');if(d)d.open=true;
    toast([mal.length?mal.length+' de '+r.total+' original(es) no se terminaron de registrar. Usa «Reintentar» en el resultado.':'',otro?otro+' original(es) no parecen del periodo elegido: confírmalos.':''].filter(Boolean).join(' ')+(hechas?' Las '+hechas+' que sí se registraron ya aparecen en la ficha.':''),'err');}
   return r;}
  // Resolver operación: el diálogo abre de inmediato con progreso; se validan fila y opciones antes de usarlas; un fallo queda
  // visible en el mismo diálogo con reintento; guardar persiste la corrección, recalcula la vista previa y actualiza la fila.
  // Las respuestas que llegan para otro original o después de cerrar el diálogo se descartan.
  async function resolver(i){
   const s0=v.servicio.estado(),archivoId=s0?.archivo?.id,id='bh-resolver-'+contador+'-'+i+'-'+(++secResolver);
   modal2(`<div class="m-head"><h2>Resolver operación ${i+1}</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body" id="${id}" data-br-estado="CARGANDO"><p role="status">Obteniendo la vista previa de obligaciones…</p></div><div class="m-foot" data-br-pie><button type="button" class="btn" onclick="closeModal2()">Cerrar</button></div>`,'md');
   const box=$(id);if(!box)throw Error('No se pudo abrir el diálogo de resolución.');
   const vigenteDialogo=()=>box.isConnected&&actual(v)&&v.servicio.estado()?.archivo?.id===archivoId;
   const fallo=msg=>{if(!box.isConnected)return;box.dataset.brEstado='ERROR';box.innerHTML=`<p role="alert" style="color:var(--red)">${esc(textoError(msg))}</p><button type="button" class="btn" data-br-reintentar>Reintentar</button>`;
    box.querySelector('[data-br-reintentar]').onclick=()=>{closeModal2();resolver(i).catch(e=>mensaje(e.message));};};
   try{const s=v.servicio.estado();if(!s?.archivo)throw Error('Selecciona un original antes de resolver.');if(!s.previa||s.previa.revision!==s.archivo.revision||!s.previa.filas.some(x=>x.fila===i+1))await v.servicio.previaFila(i);}
   catch(e){fallo('No se obtuvo la vista previa: '+e.message);return;}
   if(!vigenteDialogo())return;
   const s=v.servicio.estado(),r=s.archivo.propuesta?.records?.[i],p=s.previa?.filas?.find(x=>x.fila===i+1);
   if(!r){fallo('La operación ya no existe en la lectura vigente. Reprocesa la lectura o reintenta.');return;}
   if(!p){fallo('La vista previa no devolvió esta operación. Reintenta o reprocesa la lectura.');return;}
   const op=Array.isArray(p.opciones)?p.opciones:[],similares=Array.isArray(p.pagos_similares)?p.pagos_similares:[];
   const personas=[...(s.personas||[])].sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre))),actualW=r.trabajador_id||p.trabajador_id||'';
   // La obligación elegida antes puede haber cambiado de clave (NOI conciliada → obligación → recibo timbrado): se marca la vigente.
   // Un aguinaldo o un depósito con previsión abre sin obligación elegida: corregir otro dato no lo convierte en parcial de la nómina.
   const claveActual=op.some(f=>f.clave===r.fuente_clave)?r.fuente_clave:['AGUINALDO_POR_CONCILIAR','PREVISION_POR_AUTORIZAR'].includes(p.estado)?'':p.fuente?.clave;
   const opcionesObligacion=(xs,sel)=>xs.map(f=>`<option value="${esc(f.clave)}" ${sel===f.clave?'selected':''}>${esc(f.nombre)} · ${esc(periodoBreve(f.semana,s.obra_id))} · ${esc(f.concepto)} · ${monto(f.importe)} · ${esc(fechaClara(f.desde))} / ${esc(fechaClara(f.hasta))}</option>`).join('');
   // 23/12/2026: al elegir a la persona se ofrecen sus obligaciones ya consultadas del periodo (el banco escribió distinto su
   // nombre y la vista previa no las trae); si una sola coincide al centavo queda propuesta. Falta el cotejo de identidad.
   // De las fuentes del contexto abierto sólo cuentan las del periodo del original (el contexto puede ser otra semana), y una por
   // persona, periodo y concepto (la misma obligación cambia de clave al registrarse).
   const dia=x=>String(x||'').slice(0,10),semO=Number(s.archivo.contexto?.semana)||null,conO=s.archivo.contexto?.concepto,
    mesO=s.archivo.contexto?.periodicidad==='QUINCENAL'&&Number(s.archivo.contexto.mes)||0,quinO=Number(s.archivo.contexto?.quincena)||0,
    propia=f=>(semO?Number(f.semana)===semO:mesO?Number(dia(f.desde).slice(5,7))===mesO&&(!quinO||(Number(dia(f.desde).slice(8))<=15?1:2)===quinO):!!r.fecha&&dia(f.desde)<=r.fecha&&r.fecha<=dia(f.hasta))&&(!conO||['TODOS','MIXTO'].includes(conO)||f.concepto===conO),
    llave=f=>[f.trabajador_id,f.semana,dia(f.desde),f.concepto].join('|');
   const obligacionesDe=w=>{const vistas=new Set(),xs=[...op,...(s.fuentes||[]).filter(f=>f&&propia(f))].filter(f=>f&&f.clave&&(!w||!f.trabajador_id||f.trabajador_id===w)&&!vistas.has(llave(f))&&vistas.add(llave(f)));return w?xs:op;};let disponibles=op;
   box.dataset.brEstado='LISTO';
   box.innerHTML=`<p>Original: ${esc(s.archivo.nombre)} · página ${r.pagina||'—'} · ${esc(etiquetaDe(p))}${p.explicacion?' · '+esc(p.explicacion):''}. La obligación fija el centro, ciclo y periodo; la fecha bancaria se conserva.</p>
    <p class="fhint">Beneficiario leído: <b>${esc(r.titular||'pendiente')}</b>${r.ordenante?' · ordenante: '+esc(r.ordenante):''}${r.asociacion?.aviso?' · '+esc(r.asociacion.aviso):''}</p>
    <label>Trabajador (beneficiario)<select data-br-trabajador><option value="">Sin trabajador · conservar pendiente</option>${personas.map(w=>`<option value="${esc(w.id)}" ${w.id===actualW?'selected':''}>${esc(w.nombre)}${w.numero!=null?' · #'+esc(w.numero):''}${w.cuenta?' · cuenta …'+esc(String(w.cuenta).replace(/\D/g,'').slice(-4)):''}</option>`).join('')}</select></label>
    <label>Obligación histórica<select data-br-fuente><option value="">Sin obligación · conservar vínculo pendiente</option>${opcionesObligacion(op,claveActual)}</select></label>
    ${op.length?'':'<p class="fhint" data-br-sin-obligacion>No hay obligación compatible para este periodo. Si eliges a la persona, guarda para consultar las suyas; sin obligación, al confirmar el pago se registra con vinculación pendiente.</p>'}
    <div class="grid" style="grid-template-columns:1fr 1fr"><label>Titular (beneficiario)<input data-br-titular value="${esc(r.titular||'')}"></label><label>Cuenta destino / máscara<input data-br-cuenta value="${esc(r.cuenta||r.mask||'')}"></label>
     <label>Fecha real de transferencia<input type="date" data-br-fecha value="${esc(r.fecha||'')}"></label><label>Referencia bancaria<input data-br-folio value="${esc(r.folio||'')}"></label>
     <label>Importe de la operación<input type="number" min=".01" step=".01" data-br-importe value="${r.importe??''}"></label><label>Estado bancario<select data-br-estado>${['EXITOSO','RECHAZADO','PENDIENTE'].map(e=>`<option value="${e}" ${e===r.estado?'selected':''}>${e}</option>`).join('')}</select></label></div>
    <label><input type="checkbox" data-br-identidad ${r.confirmar_identidad?'checked':''}> He cotejado la identidad y la cuenta contra el original</label><label>Referencia del cotejo de identidad<input data-br-ref value="${esc(r.referencia_identidad||'')}"></label>
    ${similares.length?'<label>Pago compatible existente<select data-br-pago><option value="">Reutilizar automáticamente el compatible único</option>'+similares.map(x=>`<option value="${esc(x.id)}" ${r.pago_existente_id===x.id?'selected':''}>${esc(x.folio_lote||'sin referencia')} · ${monto(x.importe)} · ${esc(fechaClara(x.fecha_pago))}</option>`).join('')+'</select></label><label><input type="checkbox" data-br-distinto '+(r.confirmar_pago_distinto?'checked':'')+'> Es otra transferencia distinta, respaldada por referencia diferente</label><label>Referencia del soporte de la operación distinta<input data-br-distinto-ref value="'+esc(r.referencia_distinta||'')+'"></label>':''}
    <p data-br-mensaje role="status" class="fhint">Las correcciones se guardan como revisión de lectura. El archivo original no cambia.</p>`;
   const pie=box.parentElement.querySelector('[data-br-pie]');pie.innerHTML='<button type="button" class="btn" onclick="closeModal2()">Cancelar</button><button type="button" class="btn dark" data-br-guardar>Guardar y revisar</button>';
   const b=x=>box.querySelector(x),guardarBtn=pie.querySelector('[data-br-guardar]');
   b('[data-br-trabajador]').addEventListener('change',()=>{const w=b('[data-br-trabajador]').value,sel=b('[data-br-fuente]');disponibles=obligacionesDe(w);
    const exactas=w?disponibles.filter(f=>f.trabajador_id===w&&Math.round(Number(f.importe)*100)===Math.round(Number(b('[data-br-importe]').value)*100)):[];
    const elegida=disponibles.some(f=>f.clave===sel.value)?sel.value:exactas.length===1&&(semO||mesO&&quinO||op.includes(exactas[0]))?exactas[0].clave:'';
    sel.innerHTML='<option value="">Sin obligación · conservar vínculo pendiente</option>'+opcionesObligacion(disponibles,elegida);sel.value=elegida;
    const sin=b('[data-br-sin-obligacion]');if(sin)sin.hidden=disponibles.length>0;});
   guardarBtn.onclick=async()=>{const msg=b('[data-br-mensaje]');let guardada=false;
    try{const f=disponibles.find(f=>f.clave===b('[data-br-fuente]').value),w=b('[data-br-trabajador]').value||null;
     if(f&&w&&f.trabajador_id&&f.trabajador_id!==w)throw Error('La obligación elegida pertenece a otra persona.');
     const c={fuente_clave:f?.clave||null,trabajador_id:f?.trabajador_id||w,concepto:f?.concepto||(r.fuente_clave?s.archivo.contexto?.concepto:r.concepto),semana:f?.semana||(r.fuente_clave?null:r.semana),titular:b('[data-br-titular]').value.trim(),cuenta:b('[data-br-cuenta]').value.trim(),mask:b('[data-br-cuenta]').value.replace(/\D/g,'').slice(-4),
      fecha:b('[data-br-fecha]').value,folio:b('[data-br-folio]').value.trim(),importe:Number(b('[data-br-importe]').value),estado:b('[data-br-estado]').value,
      confirmar_identidad:b('[data-br-identidad]').checked,referencia_identidad:b('[data-br-ref]').value.trim(),pago_existente_id:b('[data-br-pago]')?.value||null,
      confirmar_pago_distinto:!!b('[data-br-distinto]')?.checked,referencia_distinta:b('[data-br-distinto-ref]')?.value||'',seleccionado:true,
      asociacion:w?{estado:'CONFIRMADA_MANUAL',trabajador_id:w,metodo:'RESOLVER_OPERACION'}:r.asociacion||null};
     if(p.estado==='DUPLICADO_EN_ARCHIVO'){if(!confirm('Hay otra fila idéntica en este archivo. ¿Confirmas que representa la misma operación y debe reutilizarse? Para dos operaciones distintas captura sus referencias diferentes.'))return;c.confirmar_duplicado=true;}
     core.centavos(c.importe);guardarBtn.disabled=true;msg.style.color='';msg.textContent='Guardando la corrección y recalculando la propuesta…';
     await v.servicio.editar(i,c);guardada=true;await v.servicio.revisar();if(!vigenteDialogo())return;
     const n=v.servicio.estado().previa?.filas?.find(x=>x.fila===i+1);closeModal2();mensaje('Operación '+(i+1)+' actualizada: '+etiqueta(n?.estado||'PENDIENTE_DE_VISTA_PREVIA')+'.');
    }catch(e){if(!box.isConnected)return;guardarBtn.disabled=false;msg.style.color='var(--red)';msg.textContent=guardada?'La corrección quedó guardada, pero no se recalculó la propuesta: '+textoError(e)+' Pulsa otra vez «Guardar y revisar».':e.claro?e.message:'No se guardó: '+textoError(e)+(/vuelve a/i.test(textoError(e))?'':' Corrige y vuelve a intentar.');}};
  }
  // Un PDF que ya estaba archivado conserva su semana aunque ahora se haya elegido otra: ahí se registran sus pagos.
  const enOtroPeriodo=filas=>{const xs=(filas||[]).filter(f=>f.archivado_en&&f.archivado_en!=='varios periodos');return xs.length?'\nOJO: '+xs.slice(0,5).map(f=>'«'+f.nombre+'» ya estaba archivado en '+f.archivado_en).join('; ')+(xs.length>5?' y '+(xs.length-5)+' más':'')+'. Sus pagos se registran ahí, no en el periodo que elegiste al subirlo.':'';};
  host.addEventListener('change',async e=>{if(!actual(v)||v.ocupado)return;const el=e.target;try{
   if(el.closest('[data-bh-contexto]')){if(el.matches('[data-bh-empresa]'))centros();if(el.matches('[data-bh-per]'))periodos();if(el.matches('[data-bh-semana]')){const o=OBRAS.find(o=>o.id===q('[data-bh-obra]').value);if(o&&el.value&&!window.PLATINUM_PERIODOS?.estricto(o))q('[data-bh-anio]').value=ejercicioSemana(o,el.value);}v.contextoSucio=true;mensaje('Actualizando el contexto elegido…');q('[data-bh="previa"]').disabled=true;q('[data-bh="confirmar"]').disabled=true;estadoCarga(v.servicio.estado());
    if(el.matches('[data-bh-empresa],[data-bh-obra],[data-bh-anio],[data-bh-per]')){try{await calendario();}catch(err){mensaje('No se cargó el calendario NOI del centro ('+err.message+'); se aplica el contexto con «Varios periodos».');}}
    programarContexto();return;}
   if(el.matches('[data-bh-files]')){const files=[...el.files];if(!files.length)return;el.value='';mensaje('Archivando y leyendo '+files.length+' original(es)…');const r=await v.servicio.subir(files);
    const mal=r.filter(x=>x.error&&!x.cancelado),no=r.filter(x=>x.cancelado).length,bien=r.length-mal.length-no;
    if(no&&!mal.length){mensaje((bien?bien+' original(es) archivado(s) y leído(s). ':'')+(no===1?'1 no se subió. Elige su semana o quincena y vuelve a subirlo.':no+' no se subieron. Elige su semana o quincena y vuelve a subirlos.'));return;}
    mensaje(mal.length?`${bien} original(es) archivado(s) y leído(s); ${mal.length} no se cargaron: `+mal.map(x=>x.nombre+' — '+x.error).join(' · ')+(no?` · ${no} no se ${no===1?'subió':'subieron'} porque así lo elegiste`:''):`${bien} original(es) archivado(s) y leído(s). Revisa el resultado y registra lo listo.`+enOtroPeriodo(r));
    if(mal.length)toast(mal.length+' archivo(s) no se cargaron; revisa el detalle.','err');return;}
   if(el.matches('[data-bh-anterior]')&&el.value)return await v.servicio.recuperar(el.value);
   if(el.matches('[data-bh-archivo]')&&el.value)return await v.servicio.seleccionar(el.value);
   if(el.matches('[data-bh-todas]')){mensaje(el.checked?'Marcando todas las operaciones…':'Desmarcando todas las operaciones…');await v.servicio.marcarTodas(el.checked);mensaje(el.checked?'Todas las operaciones quedaron marcadas.':'Todas las operaciones quedaron desmarcadas.');}
   if(el.matches('[data-bh-sel]')){await v.servicio.editar(Number(el.dataset.bhSel),{seleccionado:el.checked});mensaje('');}
  }catch(err){mensaje(err.message);toast(err.message,'err');}});
  host.addEventListener('click',async e=>{const b=e.target.closest('[data-bh]');if(!b||!actual(v)||v.ocupado)return;try{
   const a=b.dataset.bh;
   if(a==='cerrar'){v.servicio.cerrar();vista=null;closeModal();if(typeof opciones.volver==='function')await opciones.volver();return;}
   if(a==='reprocesar'){mensaje('Reprocesando la lectura desde el original archivado…');await v.servicio.reprocesar();mensaje('Lectura reprocesada con el lector vigente; asociación y propuesta actualizadas.');return;}
   if(a==='contexto')return await cargar();
   if(a==='pendientes-lote')return await registrarPendientes(null,'pendientes');
   if(a==='reintentar-originales')return await registrarPendientes((v.servicio.estado()?.lotePendientes?.con_error||[]).map(f=>f.id),'pendientes');
   if(a==='periodo-si'){const n=v.servicio.otroPeriodo()?.per.nombre;await v.servicio.confirmarPeriodo();mensaje('Confirmaste que son pagos de '+n+'. Ya puedes registrar lo que está listo.');return;}
   if(a==='periodo-mover'){const n=await v.servicio.moverPeriodo(Number(b.dataset.semana));mensaje(n+' operación(es) quedaron asignadas a su semana. Revisa la obligación propuesta y registra lo listo.');return;}
   if(a==='subidos-lote')return await registrarPendientes(v.servicio.estado().subidos.filas.filter(f=>f.id&&!f.error&&f.operaciones>0).map(f=>f.id),'subidos');
   if(a==='abrir-original'){mensaje('Abriendo el original…');await v.servicio.seleccionar(b.dataset.id);mensaje('Original abierto con su vista previa.');return;}if(a==='reintentar')return await v.servicio.reintentar(b.dataset.sec);if(a==='mas')return await v.servicio.mas(b.dataset.sec);if(a==='previa')return await v.servicio.revisar();if(a==='resolver')return await resolver(Number(b.dataset.i));
   if(a==='reanudar')return await v.servicio.reanudar();if(a==='completar')return await v.servicio.completar(Number(b.dataset.pagina));if(a==='pagina'){v.pagina=Number(b.dataset.page);return pintar(v.servicio.estado());}
   if(a==='lote'){
    let r=v.servicio.resumenListas();if(!r){mensaje('Actualizando la vista previa…');await v.servicio.revisar();r=v.servicio.resumenListas();}
    if(!r?.listas.length)throw Error('No hay operaciones listas y marcadas para confirmar. Revisa las excluidas y su motivo.');
    const fuera=Object.entries(EXCLUIDAS).map(([k,t])=>r.excluidas[k]?.length?`\n${t}: ${r.excluidas[k].length}`:'').join('');
    if(!confirm(`Se confirmarán ${r.listas.length} operación(es) listas por ${monto(r.importe)}, con la misma conciliación que «Confirmar importación y conciliación».`+(r.listas.some(x=>x.prevision)?`\nDe ellas, ${r.listas.filter(x=>x.prevision).length} incluyen previsión social: el pago queda registrado y se aplica completo después de autorizar el cierre; si la semana ya terminó, usa entonces «Registrar lo listo».`:'')+(r.listas.some(x=>x.vinculo_pendiente&&!x.prevision)?`\nDe ellas, ${r.listas.filter(x=>x.vinculo_pendiente&&!x.prevision).length} se registrarán con vinculación pendiente (persona identificada por nombre y cuenta, sin ninguna obligación suya en los periodos cercanos, o cuyo depósito suma su nómina y su finiquito de la semana); podrás vincularlas después.`:'')+(r.desmarcadas?`\nDesmarcadas por ti: ${r.desmarcadas}.`:'')+(fuera?`\nNo se incluyen:${fuera}`:'')+avisoConciliador(v.servicio.estado())+`\nCada operación conserva la revalidación de obligación, identidad, importe y cheque. Ningún cheque se cancela sin tu decisión individual.\n¿Continuar sin preguntar por cada operación?`))return;
    const l=await v.servicio.confirmarListas();mensaje((l.detenido?'Lote detenido: '+l.detenido+' · ':'Lote terminado · ')+totalesTexto(l.totales));return;
   }
   if(a==='reintentar-fallidas'){const l=await v.servicio.reintentarFallidas();mensaje((l.detenido?'Lote detenido: '+l.detenido+' · ':'Reintento terminado · ')+totalesTexto(l.totales));return;}
   if(a==='confirmar'){
    const s=v.servicio.estado(),cs=[],retenidas=[];let aguis=0;
    for(const p of s.previa.filas){if(!s.archivo.propuesta.records[p.fila-1].seleccionado)continue;const c={fila:p.fila,huella:p.huella};
     // 08/12/2026: misma regla que el lote; el periodo o la identidad dudosa se deciden en «Resolver operación».
     const b=v.servicio.bloqueoVinculo?.(p);if(b){if(b.categoria==='AGUINALDO')aguis++;retenidas.push('Fila '+p.fila+' · '+(s.archivo.propuesta.records[p.fila-1].titular||'Titular pendiente')+': '+b.motivo);continue;}
     if(p.accion_cheque==='CONFIRMAR_CANCELACION'){const q=p.cheques.find(q=>q.estatus!=='CANCELADO');c.cheque_id=q.id;c.cheque_huella=p.cheque_huella;
      c.decision=confirm(`Este finiquito tiene el cheque ${q.num_cheque||'sin número'}, consecutivo ${q.consecutivo||'sin consecutivo'}, por ${monto(q.importe)}, en estado ${q.estatus}. La transferencia ${s.archivo.propuesta.records[p.fila-1].folio||'sin referencia'} corresponde al mismo trabajador y periodo.\n\nAceptar: confirmar cancelación y conciliar.\nCancelar: conservar cheque y dejar por revisar.\nEsta cancelación interna no realiza gestiones ante el banco.`)?'CANCELAR':'CONSERVAR';
     }cs.push(c);
    }
    const aviso=retenidas.length?'\n\nQuedan sin registrar hasta resolverlas una por una:\n'+retenidas.slice(0,8).join('\n')+(retenidas.length>8?'\ny '+(retenidas.length-8)+' más':''):'';
    // N2: los parciales y excedentes se nombran antes de confirmar (el lote los excluye; aquí es decisión explícita).
    const parciales=cs.map(c=>s.previa.filas.find(p=>p.fila===c.fila)).filter(p=>p&&['PAGO_PARCIAL','EXCEDENTE'].includes(p.estado)).map(p=>'Fila '+p.fila+' · '+(s.archivo.propuesta.records[p.fila-1].titular||'Titular pendiente')+' · '+etiqueta(p.estado)+' · '+(p.fuente?.concepto||p.concepto||'concepto sin leer')+' · transferencia '+monto(s.archivo.propuesta.records[p.fila-1].importe)+(p.saldo_antes!=null?' · saldo de la obligación '+monto(p.saldo_antes):'')+(p.fuente?.semana?' ('+periodoBreve(p.fuente.semana,s.obra_id)+')':'')+(p.aguinaldo?' · OJO: es igual a su aguinaldo'+(p.aguinaldo.folio?' (folio '+p.aguinaldo.folio+')':''):''));
    const avisoParcial=parciales.length?'\n\nSe aplicarán con importe distinto al de su obligación ('+parciales.length+'):\n'+parciales.slice(0,8).join('\n')+(parciales.length>8?'\ny '+(parciales.length-8)+' más':'')+'\nSi alguna corresponde a otra semana, cancela y resuélvela en «Resolver operación».':'';
    const sinNom=v.servicio.periodoSinNomina?.();
    if(!cs.length)throw Error(sinNom&&!aguis?sinNom.texto:retenidas.length?'Ninguna operación marcada puede registrarse así. '+retenidas.slice(0,8).join(' · ')+(retenidas.length>8?' · y '+(retenidas.length-8)+' más':''):'Selecciona las operaciones a importar');
    if(!confirm(`¿Confirmas incorporar ${cs.length} operación(es) con las acciones mostradas? Las no conciliables conservarán su vínculo pendiente.${avisoParcial}${aviso}`))return;
    const rc=await v.servicio.confirmar(cs),c=conteoResultados(rc?.resultados);
    mensaje((c.registradas?'Resultado guardado: ':'No se registró ningún pago: ')+textoConteo(c)+'.'+(retenidas.length?' '+retenidas.length+' operación(es) quedaron sin registrar'+(aguis===retenidas.length?': son aguinaldo y se concilian en su folio.':(sinNom?' por falta de la conciliación NOI del periodo o':' por resolver')+' (la causa de cada una está en el original).'):''));
   }
  }catch(err){mensaje(err.message);toast(err.message,'err');}});
  try{await calendario();await cargar();if(opciones.archivo_id)await v.servicio.seleccionar(opciones.archivo_id);if(opciones.original){await v.servicio.subir([opciones.original]);}}catch(e){mensaje(e.message);}
 }
 window.PLATINUM_IMPORTACION_BANCARIA=Object.freeze({abrir,estaCapturando:()=>!!vista?.servicio.ocupado(),desmontar:()=>{vista?.servicio.cerrar();vista=null;}});
})();
