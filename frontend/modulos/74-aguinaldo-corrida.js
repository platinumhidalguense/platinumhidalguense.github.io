/* Nómina → PTU / Aguinaldo: corrida de aguinaldo en cuatro pasos.
   1. Parámetros  2. Personal y cálculo  3. Pagos anteriores  4. Proyección de pago.
   La corrida sólo lee. El aguinaldo se paga en una nómina EXTRAORDINARIA de NOI
   (timbrado aparte): no se agrega a la nómina ordinaria. El paso 4 genera la
   archivo de pago para dispersión (cuenta, CLABE, banco, causado, exento, gravado, ISR
   y neto a transferir) con los mismos importes que se firman, se timbran y se concilian,
   en un pago o en dos partes iguales con su fecha cada una.
   Sin descuentos por incidencias ni créditos. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??'');
 // Sin el módulo de continuidad (87) la corrida se comporta como antes: nada se reconoce.
 const SIN_CONTINUIDAD=Object.freeze({resumen:c=>({aplica:false,inicio:c?.inicio||null,incorporacion:c?.incorporacion||c?.inicio||null}),avisos:()=>[],cobertura:()=>undefined,eslabones:()=>[],abrirLote:()=>{throw Error('No cargó el módulo de continuidad laboral. Recarga la plataforma.');}});
 const A=()=>window.PLATINUM_AGUINALDO,C=()=>window.PLATINUM_CONTINUIDAD||SIN_CONTINUIDAD;
 const r2=v=>redondearCentavos(v);
 // Días con séptimo proporcional (7/6): se muestran con dos decimales y se exportan con cuatro.
 const dd=n=>n==null||n===''?'—':Number.isInteger(Number(n))?String(Number(n)):Number(n).toFixed(2),d4=n=>n==null||n===''?'':Math.round(Number(n)*1e4)/1e4;
 const PASOS=['Parámetros','Personal y cálculo','Pagos anteriores','Proyección de pago'];
 const MOTIVOS={EXCLUIDO_POR_FILTRO:'Excluido por filtro',SIN_SALDO:'Sin saldo por pagar',YA_APLICADO:'Ya aplicado o pagado',DATOS_PENDIENTES:'Datos pendientes',BAJA_FINIQUITO:'Baja: saldo por finiquito'};
 const REVISION={FISCAL_PENDIENTE:'Bruto calculado · fiscal pendiente',LISTA:'Lista para pagar',CONCILIACION_ANTERIOR:'Pendiente de conciliación anterior',DATOS_PENDIENTES:'Pendiente de datos',EXCLUIDO_POR_FILTRO:'Excluido por filtro',SIN_SALDO:'Sin saldo',YA_APLICADO:'Ya aplicado'};
 // Bloqueo de ISR que se resuelve eligiendo el art. 174 (la pantalla ofrece el cambio con un botón).
 const MOTIVO_174='Segunda quincena con ajuste mensual de ISR';
 const PENDIENTES=['CONCILIACION_ANTERIOR','DATOS_PENDIENTES','FISCAL_PENDIENTE'];
 let S=null,SECUENCIA=0;

 function parametrosIniciales(){
  const hoy=today(),ej=Number(hoy.slice(0,4));
  return {ejercicio:ej,centro:OBRA?.id||'',periodicidad:'TODOS',contratista:'',cuadrilla:'',siroc:'',rp:'',texto:'',
   modo:'VINCULO',desde:`${ej}-01-01`,hasta:hoy,estatus:'ACTIVOS_HOY',fecha_estatus:hoy,corte:`${ej}-12-31`,
   dias_pactados:15,respaldo_pactado:'',eg_computa:false,baja_inclusiva:true,exigir_cobertura:false,fecha_destino:hoy,metodo_isr:'ART96',componentes:'REGISTRADO'};
 }
 function abrir(){
  S?.abortLectura?.abort();
  if(!A()){toast('No cargó el núcleo de aguinaldo. Recarga la plataforma.','err');return;}
  const p1=fechaPagoSugerida(today());
  S={turno:0,paso:0,p:parametrosIniciales(),empresa:EMPRESA_ACTIVA,calculado:false,huboCalculo:false,parametrosCambiaron:false,filas:[],fuera:[],sel:new Set(),excluidos:new Set(),pagina:0,filtro:'TODAS',buscar:'',previos:null,coberturas:[],
   pago:{partes:1,fecha1:p1,fecha2:segundaFecha(p1),sirocs:['GLOBAL']}};
  modal(`<div id="agc">
   <div class="m-head"><h2>🎄 Aguinaldo · art. 87 LFT</h2><span class="fhint" style="margin-left:8px">${esc(razonSocialEmpresa())}</span><button class="x" onclick="closeModal()">×</button></div>
   <nav aria-label="Pasos de la corrida de aguinaldo" style="display:flex;gap:6px;flex-wrap:wrap;padding:10px 18px 0">${PASOS.map((n,i)=>`<button type="button" class="btn" data-agc-paso="${i}">${i+1}. ${n}</button>`).join('')}</nav>
   <div class="m-body" id="agc-cuerpo"></div><div class="m-foot" id="agc-pie" style="z-index:6"></div></div>`,'lg');
  $('agc').addEventListener('click',e=>{clic(e).catch(x=>toast(x.message,'err'));});
  $('agc').addEventListener('change',cambio);
  $('agc').addEventListener('input',e=>{if(e.target.id==='agc-buscar'&&S){S.buscar=e.target.value;S.pagina=0;pintarLista();}});
  pintar();
  const P=window.PLATINUM_PERIODOS;
  if(OBRA&&P?.estricto?.(OBRA)&&P.cargar)P.cargar(OBRA.id).then(()=>{if(activo()&&S.paso===0)actualizarReferencia();},()=>{if(activo()&&S.paso===0)actualizarReferencia();});
 }
 const activo=t=>!!S&&!!$('agc')&&(t==null||t===S.turno)&&S.empresa===EMPRESA_ACTIVA;
 function pintar(){
  if(!activo())return;
  // La corrida vive sólo en esta ventana: al cerrarla se pregunta si todavía no se descargó ni se envió.
  $('agc').dataset.captura=S.calculado&&!S.entregada?'La corrida de aguinaldo calculada no se guarda: si cierras, tendrás que calcularla otra vez. ¿Cerrar de todos modos?':'';
  $('agc').querySelectorAll('[data-agc-paso]').forEach(b=>{const i=Number(b.dataset.agcPaso);b.setAttribute('aria-current',String(i===S.paso));b.disabled=i>0&&(!S.calculado||S.parametrosCambiaron);b.classList.toggle('dark',i===S.paso);});
  // Un fallo al dibujar un paso se muestra; nunca deja la ventana en blanco.
  let html,pie;
  try{[html,pie]=[vistaParametros,vistaPersonal,vistaConciliacion,vistaProyeccion][S.paso]();}
  catch(e){html=`<p role="alert" style="color:var(--red)">No se pudo mostrar «${esc(PASOS[S.paso])}»: ${esc(textoError(e))}</p>`;pie=`<button class="btn" onclick="closeModal()">Cerrar</button>${S.paso?'<button class="btn" data-agc-acc="ir" data-paso="0">← Parámetros</button>':''}`;}
  $('agc-cuerpo').innerHTML=html;$('agc-pie').innerHTML=pie;
  if(S.paso===3)consultarPrevios().catch(()=>{});
 }
 function aviso(texto,error){if(activo())$('agc-cuerpo').innerHTML=`<p class="fhint" role="${error?'alert':'status'}" style="${error?'color:var(--red)':''}">${esc(error?textoError(texto):texto)}</p>`;}

 // SIROC (registros de obra) del centro: dividen la corrida y la proyección; la global es todo el centro.
 const catalogoSiroc=obra=>obra&&typeof sirocsObra==='function'?sirocsObra(obra):[];
 const sirocNombre=w=>{const x=typeof sirocDe==='function'?sirocDe(w):null;return x?x.nombre:'';};
 function porSiroc(fs){
  const obras=[...new Set(fs.map(f=>f.w.obra_id))].filter(o=>catalogoSiroc(o).length);if(!obras.length)return [];
  const grupos=new Map();
  for(const f of fs){if(!obras.includes(f.w.obra_id))continue;const k=f.w.siroc&&catalogoSiroc(f.w.obra_id).some(x=>x.clave===f.w.siroc)?f.w.siroc:'';if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(f);}
  return [...grupos.entries()].map(([k,xs])=>{const info=k?catalogoSiroc(xs[0].w.obra_id).find(x=>x.clave===k):null;return {clave:k,nombre:info?info.nombre:'Sin SIROC asignado',registro:info?.registro||'',filas:xs};}).sort((a,b)=>(a.clave?0:1)-(b.clave?0:1)||a.nombre.localeCompare(b.nombre,'es'));
 }
 /* ---------- Paso 1: parámetros ---------- */
 function campo(id,etiqueta,control,ayuda=''){return `<div><label for="agc-${id}">${etiqueta}</label>${control}${ayuda?`<div class="fhint">${ayuda}</div>`:''}</div>`;}
 function vistaParametros(){
  const p=S.p,sel=(id,ops,v)=>`<select id="agc-${id}">${ops.map(([k,n])=>`<option value="${esc(k)}" ${String(v)===String(k)?'selected':''}>${esc(n)}</option>`).join('')}</select>`;
  const centros=[['','Todos los centros de esta razón social'],...obrasEmpresa(S.empresa).map(o=>[o.id,o.nombre])];
  const cuads=p.centro&&p.centro===OBRA?.id?[['','Todas'],...(CUADS||[]).map(c=>[c.id,c.nombre])]:[['','Todas (elige el centro abierto para filtrar)']];
  // Lo de todos los días queda a la vista; lo que ya trae un valor inicial válido va plegado y se abre solo si se cambió.
  const ini=parametrosIniciales(),avanzado=['contratista','cuadrilla','rp','texto','modo','desde','hasta','corte','dias_pactados','respaldo_pactado','eg_computa','baja_inclusiva','exigir_cobertura'].some(k=>String(p[k]??'')!==String(ini[k]??''));
  return [`<div class="fhint" style="margin-bottom:10px">La simulación no modifica nada: incluye al personal activo hoy en el centro y se puede repetir las veces que haga falta. Normalmente basta con elegir el centro y calcular.</div>
   <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr))">
    ${campo('centro','Centro de trabajo',sel('centro',centros,p.centro))}
    ${campo('periodicidad','Periodicidad',sel('periodicidad',[['TODOS','Semanal y quincenal'],['SEMANAL','Solo semanal'],['QUINCENAL','Solo quincenal']],p.periodicidad))}
    ${catalogoSiroc(p.centro).length?campo('siroc','SIROC',sel('siroc',[['','Todos (global del centro)'],...catalogoSiroc(p.centro).map(x=>[x.clave,x.nombre+(x.registro?' · '+x.registro:'')])],p.siroc),'Calcula sólo el personal de ese registro de obra; en el paso 4 también se genera cada nómina por separado.'):''}
    ${campo('ejercicio','Ejercicio',`<input id="agc-ejercicio" type="number" min="2020" max="2100" value="${p.ejercicio}">`,'Al cambiarlo se ajustan el rango y el corte.')}
    ${campo('fecha_destino','Periodo de referencia: fecha dentro del periodo',`<input id="agc-fecha_destino" type="date" value="${p.fecha_destino}">`,`<span id="agc-ref-centro">${referenciaCentro(OBRA,p.fecha_destino)}</span>`+'Fija el ejercicio fiscal (exención) y el periodo ordinario del ISR art. 96, y confirma quién sigue activo. El pago sale en nómina extraordinaria; sus fechas se eligen en el paso 4.')}
    ${campo('componentes','Componentes',sel('componentes',[['REGISTRADO','Aguinaldo registrado'],...(typeof esVip==='function'&&esVip()?[['DIFERENCIAL','Aguinaldo diferencial'],['AMBOS','Registrado y diferencial']]:[])],p.componentes||'REGISTRADO'),'Diferencial: base habitual documentada; comparte exención e ISR con el registrado. Registrado y diferencial: aguinaldo causado con la base mayor (SD IMSS o sueldo real diario: semana ÷ 7, quincena ÷ 15) depositado completo por IMSS; el bruto NOI se eleva para que, menos el ISR a cargo de la empresa, quede exacto el causado.')}
    ${campo('metodo_isr','Retención de ISR',sel('metodo_isr',[['ART96','Art. 96 LISR: ISR incremental del periodo'],['ART174','Art. 174 RLISR: procedimiento opcional']],p.metodo_isr),'En la segunda quincena, quien tiene parte gravada necesita el art. 174 (o la primera quincena).')}
   </div>
   <details id="agc-avanzadas" style="margin-top:12px" ${avanzado?'open':''}><summary><b>Opciones avanzadas</b> · filtros de personal, rango, corte y días pactados</summary>
   <div class="sect" style="margin-top:10px">Filtrar personal</div>
   <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr))">
    ${campo('texto','Trabajador',`<input id="agc-texto" value="${esc(p.texto)}" placeholder="Número, nombre o CURP">`)}
    ${campo('contratista','Contratista',`<input id="agc-contratista" list="agc-contratistas" value="${esc(p.contratista)}" placeholder="Todos"><datalist id="agc-contratistas">${[...new Set((CONTRATISTAS||[]).map(c=>c.nombre).concat(WORKERS.map(w=>w.contratista)).filter(Boolean))].sort().map(c=>`<option value="${esc(c)}">`).join('')}</datalist>`)}
    ${campo('cuadrilla','Cuadrilla',sel('cuadrilla',cuads,p.cuadrilla))}
    ${campo('rp','Registro patronal',`<input id="agc-rp" value="${esc(p.rp)}" placeholder="Todos">`)}
    ${campo('modo','Seleccionar por',sel('modo',[['VINCULO','Vínculo dentro del rango'],['FECHA_ALTA','Ingreso reconocido (antigüedad) dentro del rango'],['INCORPORACION','Incorporación a esta razón social dentro del rango']],p.modo),'Un traspaso administrativo reconocido no cambia el ingreso reconocido; la incorporación es la fecha de la ficha actual.')}
    ${campo('desde','Rango: del',`<input id="agc-desde" type="date" value="${p.desde}">`,'Decide a quién se incluye; no cambia los días causados ni la fecha de pago.')}
    ${campo('hasta','al',`<input id="agc-hasta" type="date" value="${p.hasta}">`,'Límites inclusivos.')}
   </div>
   <div class="sect" style="margin-top:12px">Derecho (art. 87 LFT)</div>
   <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr))">
    ${campo('corte','Corte de devengo',`<input id="agc-corte" type="date" value="${p.corte}">`,'Los días posteriores a hoy se muestran como proyectados.')}
    ${campo('dias_pactados','Días pactados',`<input id="agc-dias_pactados" type="number" min="15" step="1" value="${p.dias_pactados}">`,'Mínimo legal 15.')}
    ${campo('respaldo_pactado','Respaldo de días superiores a 15',`<input id="agc-respaldo_pactado" value="${esc(p.respaldo_pactado)}" placeholder="Contrato, convenio o política">`)}
    <div><label>Criterios</label>
     <label style="display:block;font-weight:400"><input type="checkbox" id="agc-eg_computa" style="width:auto" ${p.eg_computa?'checked':''}> La enfermedad general computa (pacto más favorable)</label>
     <label style="display:block;font-weight:400"><input type="checkbox" id="agc-baja_inclusiva" style="width:auto" ${p.baja_inclusiva?'checked':''}> El día de la baja cuenta como laborado</label>
     <label style="display:block;font-weight:400"><input type="checkbox" id="agc-exigir_cobertura" style="width:auto" ${p.exigir_cobertura?'checked':''}> Bloquear periodos sin captura de faltas</label></div>
   </div></details>`,
   `<button class="btn" onclick="closeModal()">Cerrar</button><button class="btn" data-agc-acc="continuidad" title="Traspasos administrativos JIRE ↔ PLATINUM sin terminación ni finiquito">Continuidad entre razones sociales</button><button class="btn" onclick="agAbrirSimple()" title="Estimación rápida sin faltas, conciliación ni ISR. Cierra esta corrida y no sirve para pagar.">Estimación simple</button><button class="btn dark" data-agc-acc="calcular">🧮 Calcular simulación</button>`];
 }
 /* Periodo de referencia del centro abierto (ayuda del paso 1). Nunca impide mostrar los parámetros: en centros con
    calendario NOI (JIRE) sólo existen sus periodos documentados; ADMINISTRATIVOS JIRE, p. ej., sólo tiene quincenales,
    y leerlo como semana lanzaba «Calendario semanal inválido» y dejaba la ventana en blanco (12/12/2026). */
 function referenciaCentro(o,fecha){
  if(!o||!/^\d{4}-\d\d-\d\d$/.test(String(fecha||'')))return '';
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null,noi=!!P?.estricto?.(o),partes=[];
  for(const [per,cal] of [['SEMANAL',calendarioNominaSemanal],['QUINCENAL',calendarioNominaQuincenal]]){
   try{const r=semRangeCentro(o,fecha,noi?per:null),c=cal(r[0],r[1]);partes.push(`${per==='SEMANAL'?'semanal':'quincenal'} ${fmtD(c.desde)}–${fmtD(c.hasta)}`);}catch{}
  }
  if(partes.length)return `En ${esc(o.nombre)}: ${partes.join('; ')}. Cada centro usa su propio calendario. `;
  const e=noi&&typeof P.estado==='function'?P.estado(o.id):null;
  return noi?`En ${esc(o.nombre)}: ${e&&e.estado!=='LISTO'&&e.estado!=='ERROR'?'cargando su calendario NOI…':'sin periodo NOI documentado para esa fecha; cada persona usa el de su periodicidad al calcular.'} `:'';
 }
 function actualizarReferencia(){const x=$('agc-ref-centro');if(x&&S)x.innerHTML=referenciaCentro(OBRA,$('agc-fecha_destino')?.value||S.p.fecha_destino);}
 // En centros con calendario NOI (JIRE) el periodo se busca con la periodicidad de la persona: un centro puede documentar
 // sólo quincenales (ADMINISTRATIVOS JIRE) o ambas, y sin periodicidad la fecha sería ambigua o de otro motor.
 function semRangeCentro(o,fecha,periodicidad=null){
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null;
  const central=P?.de(o,{fecha,...(periodicidad&&P.estricto?.(o)?{periodicidad}:{})});if(central){const p=central;return[p.desde,p.hasta,p.semana];}
  const base=String(o&&(o.semana_base||o.fecha_inicio)||SEMANA1).slice(0,10),n=isoWeekDe(o,new Date(fecha+'T12:00:00'));
  const d=retSumarDias(base,(n-1)*7);return [d,retSumarDias(d,6),n];
 }
 function leerCrudo(){
  const v=id=>$('agc-'+id)?.value??'',c=id=>!!$('agc-'+id)?.checked;
  return {ejercicio:Number(v('ejercicio')),centro:v('centro'),periodicidad:v('periodicidad'),contratista:v('contratista').trim(),cuadrilla:v('cuadrilla'),siroc:v('siroc'),rp:v('rp').trim(),texto:v('texto').trim(),
   modo:v('modo'),desde:v('desde'),hasta:v('hasta'),estatus:'ACTIVOS_HOY',fecha_estatus:today(),corte:v('corte'),
   dias_pactados:Number(v('dias_pactados')),respaldo_pactado:v('respaldo_pactado').trim(),eg_computa:c('eg_computa'),baja_inclusiva:c('baja_inclusiva'),exigir_cobertura:c('exigir_cobertura'),
   fecha_destino:v('fecha_destino'),metodo_isr:v('metodo_isr'),componentes:v('componentes')||'REGISTRADO'};
 }
 function leerParametros(origen){
  const p={...(origen||leerCrudo())},iso=/^\d{4}-\d\d-\d\d$/;
  if(!(Number.isInteger(p.ejercicio)&&p.ejercicio>=2020&&p.ejercicio<=2100))throw Error('Ejercicio inválido.');
  for(const k of ['desde','hasta','fecha_estatus','corte','fecha_destino'])if(!iso.test(p[k]))throw Error('Revisa las fechas de los parámetros.');
  if(p.hasta<p.desde)throw Error('El rango de selección está invertido.');
  if(p.corte.slice(0,4)!==String(p.ejercicio))throw Error('El corte de devengo debe pertenecer al ejercicio.');
  if(!(Number.isInteger(p.dias_pactados)&&p.dias_pactados>=15))throw Error('Los días pactados no pueden ser menores a 15 (art. 87 LFT).');
  if(p.dias_pactados>15&&p.respaldo_pactado.length<5)throw Error('Registra el contrato, convenio o política que respalda más de 15 días.');
  if(!['REGISTRADO','DIFERENCIAL','AMBOS'].includes(p.componentes||'REGISTRADO'))throw Error('Selecciona los componentes.');
  if(p.componentes&&p.componentes!=='REGISTRADO'&&!(typeof esVip==='function'&&esVip()))throw Error('Control salarial reservado a usuarios VIP.');
  if(p.centro&&!obrasEmpresa(S.empresa).some(o=>o.id===p.centro))throw Error('El centro no pertenece a esta razón social.');
  p.siroc=p.siroc||'';if(p.siroc&&!catalogoSiroc(p.centro).some(x=>x.clave===p.siroc))throw Error('El SIROC no pertenece al centro elegido.');
  return p;
 }

 /* ---------- Cálculo ---------- */
 async function universo(p,id=null){
  const limitar=q=>{q=q.eq('estatus','ACTIVO');if(id)q=q.eq('id',id);if(p.periodicidad!=='TODOS')q=q.eq('periodo_pago',p.periodicidad);if(p.contratista&&typeof q.ilike==='function')q=q.ilike('contratista',p.contratista.replace(/[%_]/g,'\\$&'));if(p.cuadrilla)q=q.eq('id_cuadrilla',p.cuadrilla);return q;};
  const r=p.centro?await fetchAllRows(()=>limitar(sb.from('trabajadores').select('*').eq('obra_id',p.centro).eq('eliminado',false))):await leerPorEmpresa('trabajadores','*',q=>limitar(q.eq('eliminado',false)));
  if(r.error||!Array.isArray(r.data))throw Error('No se pudo leer el personal: '+(r.error?.message||'respuesta incompleta'));
  const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').trim().toUpperCase(),t=norm(p.texto),rp=norm(p.rp).replace(/[^A-Z0-9]/g,'');
  const rpDeW=w=>norm(w.registro_patronal||OBRAS.find(o=>o.id===w.obra_id)?.registro_patronal).replace(/[^A-Z0-9]/g,'');
  return r.data.filter(w=>w.estatus==='ACTIVO'&&(w.fecha_reingreso||w.fecha_alta||'9999')<=today()&&(p.periodicidad==='TODOS'||periodoPago(w)===p.periodicidad)
   &&(!p.contratista||norm(w.contratista)===norm(p.contratista))&&(!p.cuadrilla||w.id_cuadrilla===p.cuadrilla)&&(!p.siroc||w.siroc===p.siroc)&&(!rp||rpDeW(w)===rp)
   &&(!t||String(w.no_trab)===t||norm(fullName(w)).includes(t)||norm(w.curp)===t));
 }
 /* Lectura del ciclo vigente (CONTEXTO): UN solo pedido a la vez y lote adaptativo según los ms por persona medidos
    (objetivo ≤ 2.5 s por llamada, entre 1 y 48 personas). Ante un tiempo agotado (57014) se reintenta UNA vez con la
    mitad del lote; si vuelve a agotarse, la lectura se detiene y todo lo no leído queda pendiente con «Reintentar»
    (↻ Recalcular conserva lo confirmado). Nunca se marca como completa una lectura parcial. */
 const LOTE_CICLO=Object.freeze({inicial:12,max:48,objetivoMs:2500});
 const RITMO_CICLO={msPorPersona:null};
 const MOTIVO_TIEMPO='El servidor agotó el tiempo dos veces seguidas. Reintentar con «↻ Recalcular»: se conserva lo ya confirmado y sólo se leen las pendientes.';
 const esTiempoAgotado=e=>e?.code==='57014'||/statement timeout|canceling statement|timeout/i.test(e?.message||'');
 function tamanoLote(ritmo){const m=Number(ritmo?.msPorPersona);return m>0?Math.max(1,Math.min(LOTE_CICLO.max,Math.floor(LOTE_CICLO.objetivoMs/m))):LOTE_CICLO.inicial;}
 async function leerCicloPorLotes(ids,llamar,{vivo=()=>true,progreso=()=>{},ritmo=RITMO_CICLO,ahora=()=>Date.now()}={}){
  const personas=new Map(),coberturas=new Map(),pendientes=[],metricas=[];let salud=null,i=0;
  const intentar=async lote=>{const inicio=ahora();
   try{const data=await llamar(lote);const ms=Math.max(1,ahora()-inicio);metricas.push({trabajadores:lote.length,ms,error:null});
    const actual=ms/lote.length;ritmo.msPorPersona=ritmo.msPorPersona?(ritmo.msPorPersona+actual)/2:actual;return {data};}
   catch(error){metricas.push({trabajadores:lote.length,ms:ahora()-inicio,error:error?.code||null});return esTiempoAgotado(error)?{tiempo:true}:{error};}};
  while(i<ids.length){
   if(!vivo())return null;
   let lote=ids.slice(i,i+tamanoLote(ritmo)),r=await intentar(lote);if(!vivo())return null;
   if(r.tiempo){
    // Un solo reintento con la mitad; el resto del lote se lee después con el ritmo ya ajustado.
    lote=lote.slice(0,Math.max(1,Math.ceil(lote.length/2)));r=await intentar(lote);if(!vivo())return null;
    if(r.tiempo){for(const id of ids.slice(i))pendientes.push({id,motivo:MOTIVO_TIEMPO});return {personas,coberturas,salud,pendientes,metricas,agotado:true};}
    ritmo.msPorPersona=Math.max(Number(ritmo.msPorPersona)||0,LOTE_CICLO.objetivoMs/lote.length);
   }
   if(r.error)for(const id of lote)pendientes.push({id,motivo:textoError(r.error)||'Lectura no confirmada'});
   else{const data=r.data;
    for(const x of data.personas)if(lote.includes(x.trabajador_id))personas.set(x.trabajador_id,x);
    for(const c of data.coberturas||[])coberturas.set(c.obra_id,c);salud=!!data.salud;
    for(const id of lote)if(!personas.has(id))pendientes.push({id,motivo:'El servidor no devolvió esta persona.'});}
   i+=lote.length;progreso(personas.size,ids.length);
  }
  return {personas,coberturas,salud,pendientes,metricas,agotado:false};
 }
 // Sin control salarial interno ni diferenciales capturados (el servidor no ofrece ninguna fuente): la persona se calcula
 // sólo con su registrado. Con fuente capturada sin confirmar (o reservada) sigue pendiente: no se supone que no tiene.
 function sinDiferencial(f){
  if(f?.fuente?.estado!=='NO_DETERMINADO'||!Array.isArray(f.opciones)||f.opciones.length)return null;
  return {estado:'SIN_DIFERENCIAL',fuente:'SIN DIFERENCIAL REGISTRADO',motivo:'Sin diferencial registrado (sin control salarial interno ni diferenciales capturados): se calcula sólo el aguinaldo registrado.',motivo_servidor:f.fuente.motivo||null};
 }
 // Pedido de un lote al servidor (y fuentes diferenciales si se piden). Lanza el error del servidor tal cual.
 function llamarCiclo(ej,p,senal){
  return async lote=>{
   let req=sb.rpc('control_aguinaldo',{p_accion:'CONTEXTO',p_datos:{ejercicio:ej,trabajadores:lote,alcance:'CICLO_VIGENTE_V1',corte:p.corte,fecha_destino:p.fecha_destino}});
   if(senal&&typeof req.abortSignal==='function')req=req.abortSignal(senal);
   const {data,error}=await req;if(error)throw error;
   if(data?.contrato_version!=='AG_CICLO_V1'||!Array.isArray(data.personas)||data.personas.some(x=>x.contrato_version!=='AG_CICLO_V1'))throw Error('El servidor no confirmó el cálculo por ciclo vigente. Actualiza la plataforma o solicita completar su actualización.');
   if(p.componentes&&p.componentes!=='REGISTRADO'){
    let zq=sb.rpc('control_aguinaldo',{p_accion:'DIFERENCIALES',p_datos:{ejercicio:ej,corte:p.corte,trabajadores:lote}});
    if(senal&&typeof zq.abortSignal==='function')zq=zq.abortSignal(senal);
    const z=await zq;if(z.error)throw z.error;
    for(const x of data.personas){const f=z.data?.personas?.find(a=>a.trabajador_id===x.trabajador_id);x.fuente_diferencial=sinDiferencial(f)||f?.fuente;x.opciones_diferencial=f?.opciones||[];}
   }
   return data;
  };
 }
 /* Lo leído se conserva por persona mientras no cambie lo que decide el servidor (empresa, ejercicio, corte, periodo de
    referencia y componentes). Cambiar filtros, días pactados o método de ISR no obliga a leer otra vez; «↻ Recalcular» sobre
    una corrida completa y «Recalcular persona» siempre leen datos frescos (releer). */
 const LECTURA_VIGENTE_MS=10*60*1000;
 async function contexto(ids,ej,t,{releer=false}={}){
  const p=S.p,key=A().canonico({ej,empresa:S.empresa,corte:p.corte,fecha_destino:p.fecha_destino,componentes:p.componentes||'REGISTRADO'});
  if(!S.reanudacion||S.reanudacion.key!==key)S.reanudacion={key,personas:new Map(),horas:new Map(),coberturas:new Map(),metricas:[]};
  const sesion=S,r=S.reanudacion,limite=Date.now()-LECTURA_VIGENTE_MS;
  for(const id of ids)if(releer||!(r.horas.get(id)>=limite)){r.personas.delete(id);r.horas.delete(id);}
  S.abortLectura?.abort();const controlador=new AbortController();S.abortLectura=controlador;
  const vivo=()=>S===sesion&&activo(t)&&!controlador.signal.aborted;
  const faltan=ids.filter(id=>!r.personas.has(id));
  const res=await leerCicloPorLotes(faltan,llamarCiclo(ej,p,controlador.signal),{vivo,progreso:(k)=>aviso(`Leyendo ciclo vigente: ${r.personas.size+k} de ${ids.length} personas confirmadas…`)});
  if(!res||!vivo())return null;
  for(const [id,x] of res.personas){r.personas.set(id,x);r.horas.set(id,Date.now());}
  for(const [id,c] of res.coberturas)r.coberturas.set(id,c);if(res.salud!==null)r.salud=res.salud;
  r.metricas.push(...res.metricas);
  if(res.agotado)toast('Lectura incompleta: el servidor agotó el tiempo. Usa «↻ Recalcular» para reintentar las personas pendientes.','err');
  return {personas:ids.map(id=>r.personas.get(id)).filter(Boolean),coberturas:[...r.coberturas.values()],salud:r.salud,pendientes:res.pendientes,metricas:r.metricas,
   leido:Math.min(...ids.map(id=>r.horas.get(id)||Infinity)),completa:res.pendientes.length===0&&ids.every(id=>r.personas.has(id))};
 }
 function eventosDe(w,movs){
  return A().eventosCorregidos(w,movs);
 }
 /* Cantidad de faltas de una incidencia semanal: sólo del desglose del motor
    o de la firma exacta del generador antiguo; nunca de notas libres. Los días
    de incapacidad IMSS ya no se toman del descuento: su fuente es el caso IMSS
    (fecha y ramo exactos), así no se cuentan dos veces. */
 function cantidadFaltas(d){
  const k=d.calculo;
  if(k&&Number.isInteger(k.faltas)&&k.faltas>=0)return {faltas:k.faltas,incapacidad:0};
  const m=String(d.motivo||'').match(/^(\d+) FALTAS? · NETO NOI /);
  if(!k&&d.tipo==='FALTA'&&m)return {faltas:Number(m[1]),incapacidad:0};
  if(d.tipo==='FALTA')return null;
  // Incidencia sin desglose ni caso IMSS que la respalde: se informa; no se deduce de la nota ni del importe.
  return {faltas:0,incapacidad:0,sin_dias:!k&&Number(d.monto)>0&&/INCAPAC|AUSEN|FALTA|PERMISO|SUSPEN/i.test(String(d.motivo||''))};
 }
 /* Regla de faltas de la nómina de la persona (criterio NOI): factor de la falta
    del motor (semanal 7/6: la falta más su sexta parte del séptimo día; quincenal,
    el del perfil del centro) y su periodo de nómina, que es el tope de cada falta. */
 function reglaFaltas(w){
  if(!w)return {factor_falta:1,periodoDe:null,aviso:null};
  const quincenal=periodoPago(w)==='QUINCENAL';let factor=quincenal?1:7/6,aviso=null;
  try{if(typeof motorNominaConfiguracion==='function'){const m=motorNominaConfiguracion(w);if(Number(m?.factor_falta)>0)factor=Number(m.factor_falta);}}
  catch(e){factor=1;aviso={codigo:'FACTOR_FALTA_SIN_PERFIL',bloquea:false,texto:'Sin perfil de nómina quincenal del centro: cada falta cuenta 1 día. '+e.message};}
  const o=OBRAS.find(o=>o.id===w.obra_id)||{fecha_inicio:SEMANA1},memo=new Map();
  const periodoDe=f=>{
   if(memo.has(f))return memo.get(f);let p=null;
   if(quincenal){const c=calendarioNominaQuincenal(f,f);p={desde:c.desde,hasta:c.hasta};}
   else{const q=periodoPropioDe(w,'S'+semanaNominaDe(w,f)),r=q?[q.desde,q.hasta]:semRangeCentro(o,f,'SEMANAL');p={desde:r[0],hasta:r[1]};}
   memo.set(f,p);return p;
  };
  return {factor_falta:factor,periodoDe,aviso};
 }
 /* Centro administrativo (tipo OFICINA): por política de la empresa las faltas y ausencias sólo afectan el salario; el
    aguinaldo se causa con los días completos del vínculo (0 faltas). El servidor valida con el mismo criterio. */
 const esOficina=w=>(OBRAS.find(o=>o.id===w?.obra_id)||{}).tipo==='OFICINA';
 const AUSENCIAS_OFICINA=Object.freeze({digitales:[],rangos:[],historicas:[],factor_falta:1,periodoDe:null,
  avisos:[{codigo:'OFICINA_SIN_FALTAS',bloquea:false,texto:'Centro administrativo: las faltas sólo afectan el salario; el aguinaldo se calcula con los días completos (0 faltas).'}]});
 function ausenciasDe(x,w){
  if(esOficina(w))return AUSENCIAS_OFICINA;
  const regla=reglaFaltas(w),avisos=regla.aviso?[regla.aviso]:[],iso=/^\d{4}-\d\d-\d\d$/;
  const periodo=p=>p&&iso.test(String(p.desde||'').slice(0,10))&&iso.test(String(p.hasta||'').slice(0,10))?{desde:String(p.desde).slice(0,10),hasta:String(p.hasta).slice(0,10)}:null;
  const digitales=(x.calendario||[]).map(e=>({id:e.id,fecha:String(e.fecha).slice(0,10),fuente:'CALENDARIO',
   naturaleza:e.reservado?'SIN_CLASIFICAR':A().naturalezaCatalogo(e.id_incidencia,e.ramo,e.clase_catalogo),
   septimo:typeof e.afecta_septimo==='boolean'?e.afecta_septimo:[2,4,6,8].includes(Number(e.id_incidencia)),periodo:periodo(e.periodo)}));
  if((x.calendario||[]).some(e=>e.reservado)||(x.incapacidades||[]).some(e=>e.reservado))avisos.push({codigo:'SALUD_RESERVADA',bloquea:false,texto:'Hay incapacidades reservadas: sólo un usuario con permiso de salud puede clasificarlas y completar el cálculo.'});
  const rangos=[];
  // Total acreditado al corte vigente que abarca un periodo completo: ya incluye sus faltas (el núcleo lo usa en lugar de las capturas).
  const totales=(x.historicas||[]).filter(h=>h.modo==='TOTAL_AL_CORTE'&&h.estado==='VIGENTE'&&(h.naturaleza||'FALTA_INJUSTIFICADA')==='FALTA_INJUSTIFICADA'),dia=v=>String(v||'').slice(0,10);
  const totalQueCubre=p=>totales.find(h=>p.desde>=dia(h.rango_desde)&&p.hasta<=dia(h.fecha_corte));
  for(const d of x.faltas_semana||[]){
   if(d.conflicto_continuidad){avisos.push({codigo:'FALTAS_CONTINUIDAD_DISTINTAS',bloquea:true,texto:`La semana ${fmtD(d.periodo?.desde)} a ${fmtD(d.periodo?.hasta)} tiene faltas distintas en las fichas de JIRE y PLATINUM de la misma continuidad: corrige la que no corresponda.`});continue;}
   const q=cantidadFaltas(d),p=d.periodo||{};
   if(!iso.test(p.desde||'')||!iso.test(p.hasta||''))continue;
   if(!q){
    // Sin desglose pero dentro de un total verificado: el total ya la cuenta; no se infiere nada de la nota.
    const t=totalQueCubre(p);
    if(t){avisos.push({codigo:'FALTA_SIN_CANTIDAD_EN_TOTAL',bloquea:false,texto:`Falta de S${d.semana} (${fmtD(p.desde)} a ${fmtD(p.hasta)}) sin desglose de días: queda incluida en el total de faltas históricas (${Number(t.total_acreditado)} del ${fmtD(t.rango_desde)} al ${fmtD(t.fecha_corte)}).`});continue;}
    avisos.push({codigo:'FALTA_SIN_CANTIDAD',bloquea:true,texto:`Falta de S${d.semana} (${fmtD(p.desde)} a ${fmtD(p.hasta)}) sin desglose de días: no se infiere de la nota. Corrige la incidencia o registra en la ficha (Faltas históricas) el total acreditado al corte que abarque ese periodo.`});continue;}
   if(q.faltas>0)rangos.push({id:d.id,desde:p.desde,hasta:p.hasta,cantidad:q.faltas,naturaleza:'FALTA_INJUSTIFICADA',fuente:'DESCUENTO',septimo:true});
   if(q.sin_dias)avisos.push({codigo:'INCIDENCIA_SIN_DIAS',bloquea:false,texto:`Incidencia de S${d.semana} sin días ni caso IMSS («${String(d.motivo||'').slice(0,70)}»): no se descuenta del aguinaldo. Registra el caso IMSS o la falta para que cuente.`});
  }
  /* Incapacidades del expediente IMSS (cualquier ramo): cuenta cada día sin salario
     patronal (pagado por el IMSS o sin pago) de una semana ya aplicada a nómina; el
     ramo decide si computa (riesgo de trabajo y maternidad computan; enfermedad
     general según el parámetro de la corrida). Los días que paga la empresa computan. */
  const sinAplicar=new Map(),sinCert=[],sinFechas=[],enRango=f=>rangos.some(g=>f>=g.desde&&f<=g.hasta);
  for(const e of x.incapacidades||[]){
   if(e.sin_fechas){sinFechas.push(e);continue;}
   const f=String(e.fecha||'').slice(0,10);if(!iso.test(f))continue;
   if(e.estado_semana!=='APLICADO'){if(!enRango(f))sinAplicar.set(e.anio+' S'+e.semana,(sinAplicar.get(e.anio+' S'+e.semana)||0)+1);continue;}
   const nat=e.reservado?'SIN_CLASIFICAR':A().naturalezaRamo(e.ramo,e.calificacion_rt);
   if(!nat){sinCert.push(f);continue;}
   digitales.push({id:'IMSS:'+e.id,fecha:f,fuente:'IMSS',naturaleza:nat,septimo:false,caso_id:e.caso_id});
  }
  if(sinCert.length)avisos.push({codigo:'INCAPACIDAD_SIN_CERTIFICADO',bloquea:false,texto:`${sinCert.length} día(s) sin salario de una incapacidad sin certificado ni ramo (${fmtD(sinCert[0])}${sinCert.length>1?' a '+fmtD(sinCert[sinCert.length-1]):''}): no se descuentan hasta registrar el certificado.`});
  if(sinAplicar.size)avisos.push({codigo:'INCAPACIDAD_SIN_APLICAR',bloquea:false,texto:`Incapacidad registrada sin aplicar a nómina (${[...sinAplicar].map(([s,n])=>s+': '+n+' día(s)').join(', ')}): no se descuenta hasta aplicarla en el expediente IMSS.`});
  if(sinFechas.length)avisos.push({codigo:'INCAPACIDAD_SIN_FECHAS',bloquea:true,texto:`Incapacidad con ${sinFechas.reduce((s,e)=>s+(Number(e.dias)||0),0)} día(s) sin salario y sin calendario por día (${sinFechas.map(e=>e.anio+' S'+e.semana).join(', ')}): completa su calendario en el expediente IMSS.`});
  return {digitales,rangos,historicas:x.historicas||[],avisos,factor_falta:regla.factor_falta,periodoDe:regla.periodoDe};
 }
 /* Con continuidad reconocida cada tramo de la cadena usa la cobertura de captura de su propio centro. */
 function coberturaPersona(w,x,coberturas){
  const de=id=>coberturaDe((coberturas||[]).find(c=>c.obra_id===id)),cadena=C().cobertura(x?.ciclo,de,w.obra_id);
  return cadena===undefined?de(w.obra_id):cadena;
 }
 function coberturaDe(cob){
  if(!cob)return null;
  const fs=[cob.inicio_centro,cob.primera_captura_calendario].filter(f=>/^\d{4}-\d\d-\d\d/.test(f||'')).map(f=>String(f).slice(0,10));
  if(Number.isInteger(cob.primera_semana_descuentos)&&cob.inicio_centro)fs.push(retSumarDias(String(cob.inicio_centro).slice(0,10),(cob.primera_semana_descuentos-1)*7));
  return fs.length?{desde:fs.sort()[0]}:null;
 }
 /* Pagos anteriores. Las evidencias desglosadas van primero: por operación
    (una baja, una aplicación) cuenta la primera, así un finiquito y sus
    papeles validados no se suman dos veces. */
 function evidenciasDe(x,tramos,ej){
  if(!window.PLATINUM_AGUINALDO_EVIDENCIAS?.evidenciasDe)throw Error('No cargó la lectura de evidencias de aguinaldo.');
  return window.PLATINUM_AGUINALDO_EVIDENCIAS.evidenciasDe(x,tramos,ej);
 }
 function destinoDe(w,fecha){
  const suyo=periodoPago(w)==='QUINCENAL'?null:periodoPropioDe(w,'S'+semanaNominaDe(w,fecha));
  if(suyo){const c=calendarioNominaSemanal(suyo.desde,suyo.hasta,suyo);return {semana:suyo.semana,periodicidad:periodoPago(w),obra_id:w.obra_id,desde:c.desde,hasta:c.hasta,fecha_pago:c.fecha_pago,dias:c.dias};}
  const o=OBRAS.find(o=>o.id===w.obra_id)||{fecha_inicio:SEMANA1},[d,h,semana]=semRangeCentro(o,fecha,periodoPago(w));
  const c=periodoPago(w)==='QUINCENAL'?calendarioNominaQuincenal(d,h):calendarioSemanalFechas(w.obra_id,d,h);
  return {semana,periodicidad:periodoPago(w),obra_id:w.obra_id,desde:c.desde,hasta:c.hasta,fecha_pago:c.fecha_pago,dias:c.dias};
 }
 /* ISR incremental del periodo destino (art. 96): espejo del motor sobre el
    bruto ordinario del periodo sin incidencias. Los motores no se modifican.
    Sin parte gravada no hay impuesto que calcular: el ISR es cero en cualquier periodo y con cualquier método. */
 function isr96De(w,dest){
  const conGravado=isr96ConGravado(w,dest);
  return g=>{try{return conGravado(g);}catch(e){if(Number(g)>0)throw e;return {metodo:'ART96',periodicidad:dest.periodicidad,isr:0,sin_gravado:true};}};
 }
 function isr96ConGravado(w,dest){
  try{
   const f=FISC(dest.fecha_pago);
   if(dest.periodicidad==='SEMANAL'){
    const c=calendarioConParametros(w,null,{desde:dest.desde,hasta:dest.hasta}),x=c?.parametros,fis=x?.subsidio==='NO'?{...f,subsidio_pct:0}:f;
    const N=nominaSemanal(w,{faltas:0,fecha:dest.fecha_pago,...(x?{dias:c.dias,parametros:x}:{})});const diasMes=typeof perfilNominaSemanal==='function'?perfilNominaSemanal(w,f.fecha).dias_mes:null; // centro cuyo NOI usa el mes de 30.4 días
    return g=>A().isrArt96Semanal({bruto_ordinario:N.bruto,dias:c?.dias||7,gravado:g,...(diasMes?{motor:b=>isrOrdinarioSemanal(b,c?.dias||7,fis,{diasMes,sinSubsidio:x?.subsidio==='NO'})}:{})},fis,isrPeriodo);
   }
   if(dest.desde.endsWith('-16')&&dest.desde>='2026-10-16')throw Error(MOTIVO_174+': usa el art. 174 RLISR o aplica en la primera quincena.');
   const perfil=perfilNominaQuincenal(w),N=nominaQuincenal(w,{dias:dest.dias,desde:dest.desde,hasta:dest.hasta});
   const q=b=>isrOrdinarioQuincenal(b,perfil.dias_fiscales,perfil,{...f,mes:dest.desde.slice(0,7)});
   return g=>A().isrArt96Quincenal({bruto_ordinario:N.bruto,gravado:g},q);
  }catch(e){return ()=>{throw e;};}
 }
 function calcularPersona(w,x,p,extra){
  const o=extra||{};let eventos,tramos,avisos;
  try{if(x.contrato_version==='AG_CICLO_V1'){eventos=[];tramos=[{desde:x.ciclo.inicio,hasta:null}];
   avisos=[...(x.ciclo.activo||x.ciclo.motivo==='CONTINUIDAD_INVALIDA'?[]:[{codigo:x.ciclo.motivo||'CICLO_NO_ACTIVO',texto:'El ingreso efectivo no corresponde a un ciclo activo hoy.',bloquea:true}]),...C().avisos(x.ciclo)];}else{eventos=eventosDe(w,x.movimientos);({tramos,avisos}=A().tramosServicio(w,eventos));}}
  catch(error){
   return clasificar({w,x,sel:{incluido:true,detalle:'Fechas del vínculo por verificar'},dest:destinoDe(w,p.fecha_destino),
    fila:{estado:'BLOQUEADA',observaciones:[{codigo:'FECHAS_POR_VERIFICAR',bloquea:true,texto:'Revisa las fechas de alta, baja y reingreso. '+error.message}]},
    motivo:null,aplicadas:[],eventos:[],identidad:x.identidad,huella:x.huella_fuentes});
  }
  const sel=A().seleccionar(tramos,{modo:p.modo,desde:p.desde,hasta:p.hasta,estatus:p.estatus,fecha_estatus:p.fecha_estatus,incorporacion:x.ciclo?.incorporacion||x.ciclo?.inicio});
  const aus=ausenciasDe(x,w),dest=destinoDe(w,p.fecha_destino),av=[...avisos,...aus.avisos,...(o.avisos||[])];
  if(x.aplicaciones_pendientes?.length)av.push({codigo:'ALCANCE_APLICACION_PENDIENTE',bloquea:true,texto:'Aplicaciones anteriores sin ciclo identificado: '+x.aplicaciones_pendientes.map(a=>a.id).join(', ')});
  if(!semanaValida(dest.semana))av.push({codigo:'DESTINO_INVALIDO',bloquea:true,texto:'La fecha de la nómina destino no cae en una semana válida de su centro.'});
  const baja=!A().activoEnFecha(tramos,dest.hasta)||String(w.estatus||'').toUpperCase()!=='ACTIVO';
  if(baja)av.push({codigo:'BAJA_FINIQUITO',bloquea:true,texto:'No está activo en la nómina destino: su saldo se paga y concilia en el finiquito (flujo de bajas), no en la nómina ordinaria.'});
  else if((w.fecha_reingreso||w.fecha_alta||'')>dest.hasta)av.push({codigo:'INGRESO_PROGRAMADO',bloquea:true,texto:'Ingreso programado posterior a la nómina destino.'});
  const evidencias=evidenciasDe({...x,aplicaciones:(x.aplicaciones||[]).filter(a=>(a.componente||'REGISTRADO')==='REGISTRADO')},tramos,p.ejercicio);
  const fila=A().calcularComponentes({ejercicio:p.ejercicio,salario_base:Number(w.sd),dias_pactados:p.dias_pactados,respaldo_pactado:p.respaldo_pactado,
   corte:p.corte,hoy:o.hoy||today(),tramos,avisos:av,opciones:{bajaInclusiva:p.baja_inclusiva},politica:{computa:{ENFERMEDAD_GENERAL:p.eg_computa}},
   ausencias:{digitales:aus.digitales,rangos:aus.rangos,historicas:aus.historicas,factor_falta:aus.factor_falta,periodoDe:aus.periodoDe},cobertura:esOficina(w)?null:o.cobertura||null,exigir_cobertura:p.exigir_cobertura,
   fiscal_anual:x.contrato_version==='AG_CICLO_V1'?x.fiscal_anual:null,evidencias,fecha_pago:dest.fecha_pago,
   metodo_isr:p.metodo_isr,ingreso_mensual_ordinario:r2(Number(w.sd)*30.4),tarifa_mensual:FISC(dest.fecha_pago).tarifa,calcularIsr96:isr96De(w,dest)},x.fuente_diferencial,p.componentes||'REGISTRADO',x.aplicaciones);
  const aplicadas=(x.aplicaciones||[]).filter(a=>a.estado==='APLICADO');
  let motivo=null;
  const bloqueos=fila.observaciones.filter(o=>o.bloquea),soloBaja=bloqueos.length>0&&bloqueos.every(o=>o.codigo==='BAJA_FINIQUITO');
  if(!sel.incluido)motivo='EXCLUIDO_POR_FILTRO';
  else if(fila.estado==='SIN_SALDO'||soloBaja&&!(fila.saldo>0))motivo=fila.conciliacion&&(fila.conciliacion.acreditado+fila.conciliacion.reservado)>0?'YA_APLICADO':'SIN_SALDO';
  else if(bloqueos.some(x=>x.codigo==='BAJA_FINIQUITO'))motivo='BAJA_FINIQUITO';
  return clasificar({w,x,sel,dest,fila,motivo,aplicadas,eventos,identidad:x.identidad,huella:x.huella_fuentes});
 }
 function clasificar(f){
  const bloqueos=(f.fila.observaciones||[]).filter(o=>o.bloquea);
  let estado='DATOS_PENDIENTES';
  if(!f.sel.incluido)estado='EXCLUIDO_POR_FILTRO';
  else if(f.motivo==='YA_APLICADO'||f.motivo==='SIN_SALDO')estado=f.motivo;
  else if(f.fila.estado==='LISTA')estado='LISTA';
  else if(bloqueos.some(o=>o.codigo==='FISCAL_ANUAL_PENDIENTE'))estado='FISCAL_PENDIENTE';
  else if(bloqueos.some(o=>['EVIDENCIA_PENDIENTE','EXENCION_DESCONOCIDA'].includes(o.codigo)))estado='CONCILIACION_ANTERIOR';
  return {...f,estado_revision:estado,puede_revisar:!!f.sel.incluido,puede_aplicar:!!f.sel.incluido&&f.fila.estado==='LISTA'};
 }
 async function calcular(){
  // En el paso 1 se leen los campos; desde los demás pasos se recalcula con los parámetros vigentes.
  // Toda persona lista entra al pago, salvo la que se desmarcó a mano; las pendientes que se marcaron para revisar siguen marcadas.
  const seleccionPrevia=S.huboCalculo?new Set(S.sel):null,desdeParametros=!!$('agc-ejercicio'),releer=!desdeParametros&&S.calculado&&!S.reutilizar;S.reutilizar=false;
  const p=leerParametros(desdeParametros?leerCrudo():S.p),t=++SECUENCIA;S.turno=t;
  S.p=p;S.calculado=false;S.paso=1;pintar();aviso('Consultando personal y fuentes del ejercicio…');
  try{
   const lista=await universo(p);if(!activo(t))return;
   if(typeof window!=='undefined'&&window.PLATINUM_PERIODOS)for(const oid of new Set(lista.map(w=>w.obra_id))){await window.PLATINUM_PERIODOS.cargar(oid);if(!activo(t))return;}
   if(!lista.length)throw Error('Ningún trabajador coincide con la razón social, centro y filtros elegidos.');
   const ctx=await contexto(lista.map(w=>w.id),p.ejercicio,t,{releer});if(!ctx||!activo(t))return;
   const porId=new Map(ctx.personas.map(x=>[x.trabajador_id,x])),identidades=new Map();
   for(const x of ctx.personas)identidades.set(x.identidad,(identidades.get(x.identidad)||0)+1);
   const filas=[];
   for(const w of lista){
    const x=porId.get(w.id);
    if(!x){filas.push(clasificar({w,x:{},sel:{incluido:true},dest:destinoDe(w,p.fecha_destino),fila:{estado:'BLOQUEADA',observaciones:[{codigo:'FUENTE_AUSENTE',bloquea:true,texto:'Lectura pendiente: '+(ctx.pendientes?.find(e=>e.id===w.id)?.motivo||'fuente ausente')}]},aplicadas:[]}));continue;}
    const av=x.identidad_duplicada||identidades.get(x.identidad)>1?[{codigo:'IDENTIDAD_DUPLICADA',bloquea:true,texto:'La misma CURP tiene otro expediente en esta razón social: verifica sus tramos y aplica sobre un solo expediente (art. 41 LFT, sin duplicar el derecho).'}]:[];
    filas.push(calcularPersona(w,x,p,{avisos:av,cobertura:coberturaPersona(w,x,ctx.coberturas)}));
   }
   filas.sort((a,b)=>(Number(a.w.no_trab)||9e9)-(Number(b.w.no_trab)||9e9));
   S.filas=filas.filter(f=>f.sel.incluido);
   S.fuera=filas.filter(f=>!S.filas.includes(f));
   S.sel=new Set(S.filas.filter(f=>f.puede_revisar&&(f.puede_aplicar&&!S.excluidos.has(f.w.id)||!!seleccionPrevia?.has(f.w.id))).map(f=>f.w.id));
   S.pagina=0;S.leido=ctx.leido;S.previos=null;if(S.filtro!=='TODAS'&&!S.filas.some(FILTROS[S.filtro][1]))S.filtro='TODAS';
   S.salud=ctx.salud;S.pendientesLectura=ctx.pendientes||[];S.metricas=ctx.metricas;S.calculado=ctx.completa!==false;S.huboCalculo=true;S.parametrosCambiaron=false;pintar();
  }catch(e){if(activo(t)){S.paso=0;pintar();toast(e.message,'err');}}
 }
 async function recalcularTrabajador(id){
  if(!activo())return;
  if(S.parametrosCambiaron)throw Error('Los parámetros cambiaron. Recalcula la corrida antes de revisar otra vez esta persona.');
  const i=S.filas.findIndex(f=>f.w.id===id);if(i<0)return;
  const previa=S.filas[i],t=S.turno;
  S.lecturas=S.lecturas||new Map();const turno=(S.lecturas.get(id)||0)+1;S.lecturas.set(id,turno);
  const vigente=()=>activo(t)&&S.lecturas.get(id)===turno;
  S.filas[i]=clasificar({...previa,fila:{...previa.fila,estado:'BLOQUEADA',
   observaciones:[...previa.fila.observaciones,{codigo:'LECTURA_PENDIENTE',bloquea:true,texto:'Actualizando fuentes de esta persona…'}]}});
  pintar();
  try{
   const ws=await universo(S.p,id);if(!vigente())return;
   if(!ws.length){
    S.filas=S.filas.filter(f=>f.w.id!==id);S.sel.delete(id);
    S.fuera=S.fuera.filter(f=>f.w.id!==id).concat({...previa,motivo:'EXCLUIDO_POR_FILTRO',sel:{incluido:false,detalle:'La ficha actual dejó de coincidir con el centro, estatus o filtros de esta corrida.'}});
    lecturaResuelta(id);
    pintar();return;
   }
   const ctx=await contexto([id],S.p.ejercicio,t,{releer:true});if(!vigente()||!ctx)return;
   const x=ctx.personas.find(p=>p.trabajador_id===id);
   if(!x)throw Error(ctx.pendientes?.find(e=>e.id===id)?.motivo||'Información ausente: el servidor no devolvió el contexto de esta persona.');
   const duplicada=S.filas.concat(S.fuera).some(f=>f.w.id!==id&&f.identidad&&f.identidad===x.identidad);
   const avisos=x.identidad_duplicada||duplicada?[{codigo:'IDENTIDAD_DUPLICADA',bloquea:true,texto:'La identidad coincide con otra ficha de la corrida. Revisa sus ciclos antes de pagar.'}]:[];
   const nueva=calcularPersona(ws[0],x,S.p,{avisos,cobertura:coberturaPersona(ws[0],x,ctx.coberturas)});
   S.filas=S.filas.filter(f=>f.w.id!==id);S.fuera=S.fuera.filter(f=>f.w.id!==id);
   if(nueva.sel.incluido){S.filas.splice(Math.min(i,S.filas.length),0,nueva);S.filas.sort((a,b)=>(Number(a.w.no_trab)||9e9)-(Number(b.w.no_trab)||9e9));}
   else{S.fuera.push(nueva);S.sel.delete(id);}
   if(duplicada)S.filas=S.filas.map(f=>f.w.id!==id&&f.identidad===x.identidad&&!f.fila.observaciones.some(o=>o.codigo==='IDENTIDAD_DUPLICADA')?clasificar({...f,fila:{...f.fila,estado:'BLOQUEADA',observaciones:[...f.fila.observaciones,avisos[0]]}}):f);
   // Al quedar lista entra al pago (salvo que se haya desmarcado a mano).
   if(nueva.puede_aplicar&&!S.excluidos.has(id))S.sel.add(id);
   lecturaResuelta(id);S.previos=null;
   pintar();return nueva;
  }catch(error){
   if(!vigente())return;
   const pos=S.filas.findIndex(f=>f.w.id===id);
   if(pos>=0)S.filas[pos]=clasificar({...previa,fila:{...previa.fila,estado:'BLOQUEADA',
    observaciones:[...previa.fila.observaciones.filter(o=>!['LECTURA_PENDIENTE','LECTURA_FALLIDA'].includes(o.codigo)),{codigo:'LECTURA_FALLIDA',bloquea:true,texto:'Lectura fallida: '+textoError(error)}]}});
   pintar();throw error;
  }
 }
 // La persona ya se leyó (o ya no pertenece a la corrida): deja de faltar y, si era la última, la corrida queda completa.
 function lecturaResuelta(id){
  if(!S.pendientesLectura?.length)return;
  S.pendientesLectura=S.pendientesLectura.filter(e=>e.id!==id);
  if(!S.pendientesLectura.length)S.calculado=true;
 }
 async function revisarEvidencia(i){
  const f=S.filas[i];if(!f)return;
  const api=window.PLATINUM_AGUINALDO_EVIDENCIAS;
  if(!api?.abrir)throw Error('No cargó el visor de evidencia anterior. Actualiza la plataforma.');
  return api.abrir({trabajador:f.w,ejercicio:S.p.ejercicio,pendientes:f.fila.conciliacion?.pendiente||[],
   contexto:f.x,tramos:f.fila.derecho?.tramos||[],alResolver:()=>recalcularTrabajador(f.w.id)});
 }

 /* ---------- Paso 2: personal y cálculo ---------- */
 const sumar=(fs,fn)=>r2(fs.reduce((s,f)=>s+(Number(fn(f))||0),0));
 function totales(fs){
  return {n:fs.length,causado:sumar(fs,f=>f.fila.bruto_causado),acreditado:sumar(fs,f=>f.fila.conciliacion?f.fila.conciliacion.acreditado+f.fila.conciliacion.reservado:0),
   pagar:sumar(fs,f=>f.fila.bruto_a_pagar),exento:sumar(fs,f=>f.fila.fiscal?.exento),gravado:sumar(fs,f=>f.fila.fiscal?.gravado),isr:sumar(fs,f=>f.fila.fiscal?.isr),neto:sumar(fs,f=>f.fila.fiscal?.neto)};
 }
 function antiguedad(w,ciclo){
  const ini=String(C().resumen(ciclo).aplica?C().resumen(ciclo).inicio:w.fecha_reingreso&&(!w.fecha_baja||w.fecha_reingreso>w.fecha_baja)?w.fecha_reingreso:w.fecha_alta||'').slice(0,10);
  if(!ini)return '—';
  try{const d=A().util.dias(ini,today())-1;return d<0?'programado':d>=365?(d/365).toFixed(1)+' años':d+' días';}
  catch{return 'Por verificar';}
 }
 function seleccionadas(){return S.filas.filter(f=>S.sel.has(f.w.id)&&f.puede_revisar);}
 function listasSeleccionadas(){return seleccionadas().filter(f=>f.puede_aplicar);}
 function pendientesSeleccionadas(){return seleccionadas().filter(f=>PENDIENTES.includes(f.estado_revision));}
 // Toda la corrida (no sólo lo marcado): quién está listo y quedó sin marcar, quién sigue pendiente y a quién detiene el art. 96.
 const conSaldo=f=>Number(f.fila.bruto_a_pagar)>0;
 function listasFuera(){return S.filas.filter(f=>f.puede_aplicar&&conSaldo(f)&&!S.sel.has(f.w.id));}
 function pendientesCorrida(){return S.filas.filter(f=>PENDIENTES.includes(f.estado_revision));}
 function esperanArt174(){return S.filas.filter(f=>f.fila.observaciones.some(o=>o.bloquea&&String(o.texto).startsWith(MOTIVO_174)));}
 const personas=n=>n===1?'1 persona':n+' personas';
 function nombresDe(fs,max=12){return fs.slice(0,max).map(f=>'#'+(f.w.no_trab??'—')+' '+fullName(f.w)).join(', ')+(fs.length>max?' y '+(fs.length-max)+' más':'');}
 /* Aviso común de los pasos 2 y 4: nadie se queda sin aguinaldo sin que la pantalla lo diga. */
 function avisoAlcance(){
  const fuera=listasFuera(),pend=pendientesCorrida(),art=esperanArt174(),caja=(color,html)=>`<div role="status" style="padding:10px 12px;border:1px solid var(--${color});border-radius:8px;margin:8px 0">${html}</div>`;
  return (fuera.length?caja('red',`<b>${personas(fuera.length)} lista${fuera.length===1?'':'s'} para pagar sin incluir:</b> ${esc(nombresDe(fuera))}. No recibirá${fuera.length===1?'':'n'} su aguinaldo en este pago. <button type="button" class="btn" data-agc-acc="incluir-listas">Incluir ${fuera.length===1?'a esta persona':'a las '+fuera.length}</button>`):'')
   +(pend.length?caja('amber',`<b>${personas(pend.length)} con un pendiente por resolver:</b> ${esc(nombresDe(pend))}. Quedan fuera del pago hasta resolverlo. ${S.paso===1?'<button type="button" class="btn" data-agc-acc="filtro" data-filtro="PENDIENTES">Ver sólo pendientes</button>':'<button type="button" class="btn" data-agc-acc="ver-pendientes">Ver pendientes</button>'}${art.length?`<div style="margin-top:8px">${art.length===pend.length?(art.length===1?'Es':'Son'):art.length+' de ellas son'} de pago quincenal con parte gravada: en la segunda quincena su ISR no se calcula con el art. 96. <button type="button" class="btn" data-agc-acc="art174">Calcular con el art. 174</button></div>`:''}`):'');
 }
 /* Antes de generar un archivo o de enviar a conciliación se confirma a quién se deja fuera. */
 async function confirmarAlcance(que){
  if(!S.calculado||S.parametrosCambiaron||!listasSeleccionadas().length)return true;
  const fuera=listasFuera(),pend=pendientesCorrida();if(!fuera.length&&!pend.length)return true;
  return !!confirm(`${que} no incluye a todas las personas de la corrida:\n${fuera.length?`\n• ${personas(fuera.length)} lista${fuera.length===1?'':'s'} sin marcar: ${nombresDe(fuera)}.`:''}${pend.length?`\n• ${personas(pend.length)} con pendientes: ${nombresDe(pend)}.`:''}\n\n¿Continuar sin ${fuera.length+pend.length===1?'ella':'ellas'}?`);
 }
 function motivosDe(f){
  const pendientes=f.fila.conciliacion?.pendiente||[],bloqueos=(f.fila.observaciones||[]).filter(o=>o.bloquea);
  const detalles=pendientes.map(e=>{
   const fecha=e.fecha_baja||e.fecha_pago;
   const baja=fecha?'Baja del '+fmtD(fecha):'Evidencia anterior';
   let motivo=e.motivo||baja+' sin aguinaldo desglosado en las fuentes disponibles.';
   if(e.origen==='PAPEL_CALCULO'&&e.importe_bruto!=null)motivo=baja+' con aguinaldo de $'+money(e.importe_bruto)+' en un papel de cálculo. Revisa y vincula la operación correspondiente.';
   if(e.origen==='CONCILIACION_VERIFICADA')motivo=baja+' con conciliación pendiente de acreditar su operación.';
   return motivo+(e.lectura_estado?' Estado de la fuente '+String(e.lectura_estado).replace(/_/g,' ').toLowerCase()+'.':'');
  });
  return [...detalles,...bloqueos.filter(o=>o.codigo!=='EVIDENCIA_PENDIENTE').map(o=>o.texto)];
 }
 function importeFila(f,importe){return ['LISTA','SIN_SALDO'].includes(f.fila.estado)&&importe!=null?'$'+money(importe):'Por confirmar';}
 function accionEvidencia(f,i){
  return f.fila.conciliacion?.pendiente?.length?`<button type="button" class="btn" data-agc-acc="evidencia" data-i="${i}">Revisar aguinaldo de la baja anterior</button>`:'';
 }
 function vistaPersonal(){
  const grupos=Object.keys(MOTIVOS).map(k=>[k,S.fuera.filter(f=>f.motivo===k)]).filter(([,xs])=>xs.length);
  return [`<div id="agc-resumen">${resumenPersonal()}</div>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0"><button type="button" class="btn" data-agc-acc="sel-todo">Seleccionar todos para revisión</button><button type="button" class="btn" data-agc-acc="sel-ninguno">Quitar selección</button><button type="button" class="btn" data-agc-acc="calcular">↻ Recalcular</button><button type="button" class="btn" data-agc-acc="analisis">⬇ Excel de análisis</button>${Number.isFinite(S.leido)?`<span class="fhint" style="align-self:center">Datos leídos a las ${new Date(S.leido).toLocaleTimeString('es-MX',{timeZone:'America/Mexico_City',hour:'2-digit',minute:'2-digit',hour12:false})} h. «↻ Recalcular» los vuelve a leer.</span>`:''}</div>
   ${S.pendientesLectura?.length?`<p role="alert" style="color:var(--red)">Corrida incompleta: ${S.pendientesLectura.length} persona(s) sin lectura. Recalcular reintenta sólo las pendientes; conserva las respuestas confirmadas. No se puede generar el archivo de pago ni exportar para firmas.</p>`:''}
   <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0"><input id="agc-buscar" type="search" value="${esc(S.buscar)}" placeholder="Buscar por número o nombre" aria-label="Buscar persona en la corrida" style="flex:1 1 220px;max-width:320px"><span id="agc-filtros" style="display:flex;gap:6px;flex-wrap:wrap">${botonesFiltro()}</span></div>
   <div id="agc-lista">${listaPersonal()}</div>
   <div class="sect" style="margin-top:14px">Fuera de esta corrida por filtros</div>
   ${grupos.length?grupos.map(([k,xs])=>`<details style="margin:6px 0"><summary><b>${esc(MOTIVOS[k])}</b> · ${xs.length}</summary>
     <ul style="margin:6px 0 0 18px;font-size:12px">${xs.slice(0,300).map(f=>`<li>#${esc(f.w.no_trab??'—')} ${esc(fullName(f.w))} — ${esc(f.motivo==='EXCLUIDO_POR_FILTRO'?f.sel.detalle:(motivosDe(f).join(' ')||'Saldo $'+money(f.fila.saldo)))}</li>`).join('')}</ul>
     ${k==='EXCLUIDO_POR_FILTRO'?'<button type="button" class="btn" data-agc-acc="ir" data-paso="0">Revisar parámetros del filtro</button>':''}</details>`).join(''):'<p class="fhint">Todos los trabajadores del universo filtrado están en la corrida.</p>'}`,
   `<button class="btn" data-agc-acc="ir" data-paso="0">← Parámetros</button><button class="btn" data-agc-acc="excel">⬇ Excel para firmas</button><button class="btn dark" data-agc-acc="ir" data-paso="2">Pagos anteriores →</button>`];
 }
 /* Buscador y filtros por situación: sólo cambian lo que se ve en la lista, nunca lo que se paga. */
 const FILTROS={TODAS:['Todas',()=>true],LISTAS:['Listas',f=>f.puede_aplicar],FUERA:['Listas sin incluir',f=>f.puede_aplicar&&conSaldo(f)&&!S.sel.has(f.w.id)],PENDIENTES:['Pendientes',f=>PENDIENTES.includes(f.estado_revision)],SIN_SALDO:['Sin saldo',f=>['SIN_SALDO','YA_APLICADO'].includes(f.estado_revision)]};
 function botonesFiltro(){return Object.entries(FILTROS).map(([k,[n,fn]])=>`<button type="button" class="btn${S.filtro===k?' dark':''}" data-agc-acc="filtro" data-filtro="${k}" aria-pressed="${S.filtro===k}">${n} · ${S.filas.filter(fn).length}</button>`).join('');}
 function pintarLista(){
  if(!activo()||S.paso!==1||!$('agc-lista'))return;
  $('agc-lista').innerHTML=listaPersonal();$('agc-filtros').innerHTML=botonesFiltro();
 }
 function visibles(){
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase(),t=norm(S.buscar).replace(/^#/,''),pasa=(FILTROS[S.filtro]||FILTROS.TODAS)[1];
  return S.filas.map((f,i)=>[f,i]).filter(([f])=>pasa(f)&&(!t||String(f.w.no_trab)===t||norm(fullName(f.w)).includes(t)));
 }
 function listaPersonal(){
  const vs=visibles(),obra=id=>OBRAS.find(o=>o.id===id)?.nombre||'—';
  const paginas=Math.max(1,Math.ceil(vs.length/50));S.pagina=Math.min(S.pagina,paginas-1);
  const filas=vs.slice(S.pagina*50,(S.pagina+1)*50).map(([f,i])=>{
   const d=f.fila.derecho||{},c=f.fila.conciliacion||{},x=f.fila.fiscal||{},bloq=f.fila.observaciones.filter(o=>o.bloquea),av=f.fila.observaciones.filter(o=>!o.bloquea&&o.codigo!=='FUERA_DE_PLAZO'); // el aviso del plazo sale una vez, en el paso 4, con la fecha elegida
   const inicio=d.tramos?.length?d.tramos[d.tramos.length-1].desde:f.w.fecha_reingreso||f.w.fecha_alta;
   return `<tr class="${bloq.length?'agc-bloqueada':''}">
    <td><input type="checkbox" style="width:auto" data-agc-sel="${esc(f.w.id)}" ${S.sel.has(f.w.id)?'checked':''} ${f.puede_revisar?'':'disabled'} aria-label="Seleccionar para revisión #${esc(f.w.no_trab)}"></td>
    <td>#${esc(f.w.no_trab??'—')} <b>${esc(fullName(f.w))}</b><div class="fhint">${esc(periodoPago(f.w))}${f.sel.programado?' · programado':''}</div></td>
    <td>${esc(obra(f.w.obra_id))}${sirocNombre(f.w)?`<div class="fhint">${esc(sirocNombre(f.w))}</div>`:''}</td><td>${fmtD(inicio)}${d.tramos?.length>1?`<div class="fhint">${d.tramos.length} tramos</div>`:''}${C().resumen(f.x?.ciclo).aplica?`<div class="fhint">Reconocida desde ${fmtD(C().resumen(f.x.ciclo).inicio)} · incorporación ${fmtD(C().resumen(f.x.ciclo).incorporacion)} · origen ${esc(C().resumen(f.x.ciclo).origen_empresa)}, traspaso ${fmtD(C().resumen(f.x.ciclo).fecha_traspaso)}</div>`:''}</td><td>${antiguedad(f.w,f.x?.ciclo)}</td>
    <td>${d.dias_vinculo??'—'}${d.dias_proyectados?`<div class="fhint">${d.dias_proyectados} proyectados</div>`:''}</td><td>${dd(d.faltas_afectan)}</td><td>${dd(d.dias_computables)}</td>
    <td>$${money(f.w.sd)} / día${f.fila.integro?baseIntegroTexto(f):f.fila.componentes?.DIFERENCIAL?'<div class="fhint">Diferencial: '+(f.x.fuente_diferencial?.estado==='DETERMINADO'?'$'+money(f.x.fuente_diferencial.monto)+' '+esc(f.x.fuente_diferencial.periodicidad)+' ÷ '+f.x.fuente_diferencial.divisor:f.x.fuente_diferencial?.estado==='SIN_DIFERENCIAL'?'Sin diferencial registrado':'Diferencial no determinado')+'</div>':f.fila.sin_diferencial?'<div class="fhint">Sin diferencial: sólo registrado</div>':''}</td><td>${S.p.dias_pactados}</td><td>${f.fila.bruto_causado!=null?'$'+money(f.fila.bruto_causado):'Por calcular'}</td><td>${c.pendiente?.length?'Por confirmar':'$'+money(r2((c.acreditado||0)+(c.reservado||0)))}</td><td><b>${f.fila.bruto_a_pagar!=null?'$'+money(f.fila.bruto_a_pagar):'Por calcular'}</b></td>
    <td>${importeFila(f,x.exento)}</td><td>${importeFila(f,x.gravado)}</td><td>${importeFila(f,x.isr)}</td><td><b>${importeFila(f,x.neto)}</b>${f.fila.integro&&f.fila.estado==='LISTA'?`<div class="fhint">A dispersar por IMSS · diferencial $${money(f.fila.integro.diferencial||0)}</div>`:''}</td>
    <td><strong>${esc(REVISION[f.estado_revision])}</strong>${motivosDe(f).map(txt=>`<div style="color:var(--red);font-size:11px">${esc(txt)}</div>`).join('')}${av.map(o=>`<div style="color:var(--amber);font-size:11px">⚠ ${esc(o.texto)}</div>`).join('')}</td>
    <td>${f.fila.componentes?.DIFERENCIAL||f.fila.integro&&f.x?.opciones_diferencial?.length?`<button type="button" class="btn" data-agc-acc="base-diferencial" data-i="${i}">Fuente diferencial</button>`:''}<button type="button" class="btn" data-agc-acc="desglose" data-i="${i}">Desglose</button>${accionEvidencia(f,i)}
      ${f.estado_revision!=='DATOS_PENDIENTES'?'':f.w.obra_id===OBRA?.id?'<button type="button" class="btn" data-agc-acc="ficha" data-i="'+i+'">Revisar ficha</button>':'<div class="fhint">Cambia al centro '+esc(obra(f.w.obra_id))+' para abrir su ficha.</div>'}
      <button type="button" class="btn" data-agc-acc="recalcular-fila" data-i="${i}">Recalcular persona</button></td></tr>`;
  });
  return `${ctrlTabla(['','Trabajador','Centro','Ingreso / reingreso','Antigüedad','Días vínculo','Faltas que afectan','Días computables','Salario base','Días pactados','Bruto causado','Importe acreditado','Saldo a pagar','Exento','Gravado','ISR','Neto','Observaciones',''],filas,S.filas.length?'Nadie coincide con la búsqueda o el filtro.':'Nadie queda en esta corrida con los filtros elegidos.')}
   ${paginas>1?`<div style="display:flex;align-items:center;gap:10px;margin:8px 0"><button type="button" class="btn" data-agc-acc="pagina" data-pagina="${S.pagina-1}" ${S.pagina===0?'disabled':''}>Anterior</button><span>Página ${S.pagina+1} de ${paginas}</span><button type="button" class="btn" data-agc-acc="pagina" data-pagina="${S.pagina+1}" ${S.pagina+1===paginas?'disabled':''}>Siguiente</button></div>`:''}`;
 }
 function resumenPersonal(){
  const fs=S.filas,revisadas=seleccionadas(),listas=listasSeleccionadas(),pendientes=pendientesSeleccionadas(),t=totales(listas),todosPend=pendientesCorrida().length;
  return `<div class="stats">
    <div class="stat b"><div class="n">${revisadas.length}</div><div class="l">Seleccionados para revisión · ${fs.length} en la corrida</div></div>
    <div class="stat g"><div class="n">${listas.length}</div><div class="l">Seleccionados listos para pagar</div></div>
    <div class="stat a"><div class="n">${todosPend}</div><div class="l">Pendientes de resolver en la corrida · ${pendientes.length} seleccionados</div></div>
    ${revisadas.length>listas.length+pendientes.length?`<div class="stat"><div class="n">${revisadas.length-listas.length-pendientes.length}</div><div class="l">Seleccionados sin saldo por pagar</div></div>`:''}
    <div class="stat b"><div class="n">$${money(t.pagar)}</div><div class="l">Bruto a pagar · causado $${money(t.causado)} · acreditado $${money(t.acreditado)}</div></div>
    <div class="stat a"><div class="n">$${money(t.isr)}</div><div class="l">ISR · exento $${money(t.exento)} · gravado $${money(t.gravado)}</div></div>
    <div class="stat g"><div class="n">$${money(t.neto)}</div><div class="l">Neto confirmado de las filas listas</div></div></div>
   ${avisoAlcance()}
   ${(g=>g.length?`<div class="sect" style="margin-top:8px">Por SIROC · seleccionados listos</div>${ctrlTabla(['SIROC','Registro','Personas','Bruto a pagar','Exento','Gravado','ISR','Neto'],g.map(x=>{const y=totales(x.filas);return `<tr><td>${esc(x.nombre)}</td><td>${esc(x.registro)}</td><td>${y.n}</td><td>$${money(y.pagar)}</td><td>$${money(y.exento)}</td><td>$${money(y.gravado)}</td><td>$${money(y.isr)}</td><td><b>$${money(y.neto)}</b></td></tr>`;}),'')}`:'')(porSiroc(listas))}`;
 }
 function desglose(i){
  const f=S.filas[i];if(!f)return;
  const d=f.fila.derecho,c=f.fila.conciliacion,x=f.fila.fiscal,lst=(xs,fn)=>xs&&xs.length?`<ul style="margin:4px 0 8px 18px">${xs.map(fn).join('')}</ul>`:'<p class="fhint">Ninguno.</p>';
  const isr=x?.isr_detalle,dx=x?A().desgloseExencion(f.fila,f.x?.fiscal_anual,f.x?.aplicaciones):null;
  modal2(`<div class="m-head"><h2>Desglose · #${esc(f.w.no_trab??'—')} ${esc(fullName(f.w))}</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body" style="font-size:12.5px;line-height:1.6">
   ${C().resumen(f.x?.ciclo).aplica?vistaContinuidad(f):''}
   ${vistaComponentes(f)}${vistaIntegro(f)}
   ${d?`<div class="sect">Derecho (art. 87 LFT)</div>
   <p><b>Bruto = salario base × días pactados × días computables ÷ días del ejercicio</b><br>$${money(d.salario_base)} × ${d.dias_pactados} × ${dd(d.dias_computables)} ÷ ${d.denominador} = <b>$${money(d.bruto)}</b>
   ${d.dias_proyectados?`<br>Confirmados al día de hoy: ${d.dias_confirmados} · proyectados hasta el corte: ${d.dias_proyectados}`:''}<br>Al cierre del ejercicio (si no hay más faltas): $${money(d.bruto_cierre_proyectado)}</p>
   <p>Tramos del ejercicio:</p>${lst(d.tramos,t=>`<li>${fmtD(t.desde)} a ${fmtD(t.hasta)} · ${t.dias} días${t.verificar?' · por verificar (baja intermedia no registrada)':''}</li>`)}
   ${lst((f.eventos||[]).flatMap(e=>e.correcciones||[]),e=>`<li>Reingreso corregido de ${fmtD(e.fecha_anterior)} a ${fmtD(e.fecha_corregida)} · movimiento ${esc(e.id||'—')}${e.capturado_en?' · capturado '+esc(fechaClara(e.capturado_en)):''}</li>`)}
   <p>Días de vínculo ${d.dias_vinculo} − faltas que afectan ${dd(d.faltas_afectan)} (digitales ${d.faltas_digitales}, históricas ${d.faltas_historicas}${d.septimo_proporcional?`; ${dd(d.faltas_dias_naturales)} día(s) de ausencia ${d.septimo_proporcional>0?'+':'−'} ${dd(Math.abs(d.septimo_proporcional))} de séptimo día proporcional y tope por periodo, factor ${dd(d.factor_falta)} como en NOI`:''}) = ${dd(d.dias_computables)} computables.</p>
   ${lst(d.ausencias.detalle,a=>`<li>${esc(textoEstado(a.fuente))} · ${a.fecha?fmtD(a.fecha):fmtD(a.desde)+' a '+fmtD(a.hasta)} · ${esc(A().NATURALEZAS[a.naturaleza]?.etiqueta||a.naturaleza||'Falta')}${a.complemento!=null?` · total acreditado ${a.total_acreditado}, digitales ${a.digitales}, complemento ${a.complemento}`:` · ${a.dias} día(s)`}${a.consumido_por?' · incluida en el total al corte':''}</li>`)}
   ${d.ausencias.pendientes.length?`<p style="color:var(--red)">Pendientes:</p>${lst(d.ausencias.pendientes,a=>`<li>${esc(textoEstado(a.fuente))} · ${esc(textoEstado(a.motivo))} · ${a.dias||1} día(s)</li>`)}`:''}`:'<p>No se pudo calcular el derecho.</p>'}
   <div class="sect">Pagos anteriores</div>
   ${c?`<p>Causado $${money(c.causado)} − acreditado $${money(c.acreditado)} − reservado en borradores $${money(c.reservado)} = saldo <b>${c.pendiente.length?'pendiente de confirmar':'$'+money(c.saldo)}</b>${!c.pendiente.length&&c.excedente?` · pagado de más $${money(c.excedente)}`:''}</p>
   ${lst(c.detalle,e=>`<li>${esc(textoEstado(e.origen))} · ${esc(textoEstado(e.estado||''))} · $${money(e.importe_bruto)} · ${esc(textoEstado(e.clase))}${e.exento!=null?' · exento $'+money(e.exento):''}${e.duplicados?.length?' · '+e.duplicados.length+' evidencia(s) de la misma operación no se suman':''}</li>`)}`:''}
   <div class="sect">Fiscal · pago ${fmtD(f.dest.fecha_pago)} (${esc(f.dest.periodicidad.toLowerCase())} ${fmtD(f.dest.desde)}–${fmtD(f.dest.hasta)})</div>
   ${x&&f.puede_aplicar?`<div data-agc-exencion>${vistaExencion(dx,x)}</div>
   ${isr?isr.metodo==='ART174'?`<p>Art. 174 RLISR: I. $${money(isr.gravado)} ÷ 365 × 30.4 = $${money(isr.mensualizado)}; II. ISR de $${money(isr.ingreso_mensual_ordinario+isr.mensualizado)} = $${money(isr.isr_con)}; III. ISR del ordinario $${money(isr.isr_sin)}; diferencia $${money(isr.diferencia)}; V. tasa ${(isr.tasa*100).toFixed(4)}%; IV. ISR = $${money(isr.isr)}.</p>`
     :isr.sin_gravado?'<p>Sin parte gravada: el aguinaldo no causa ISR.</p>'
     :`<p>Art. 96 LISR (incremental): ISR con aguinaldo $${money(isr.isr_con_aguinaldo)} − ISR ordinario $${money(isr.isr_ordinario)} = <b>$${money(isr.isr)}</b>.</p>`:''}
   <p>Neto del aguinaldo: <b>$${money(x.neto)}</b>. El ajuste anual (art. 97 LISR) es un proceso aparte.</p>`:'<p class="fhint">Sin fiscal: revisa las observaciones.</p>'}
   <div class="sect">Observaciones</div>${lst(motivosDe(f),o=>`<li style="color:var(--red)">${esc(o)}</li>`)}${lst(f.fila.observaciones.filter(o=>!o.bloquea),o=>`<li style="color:var(--amber)">${esc(o.texto)}</li>`)}
   <p class="fhint">Reglas ${esc(A().VERSION)} · motor ${esc(MOTOR_NOMINA_VERSION)} · huella de fuentes ${esc(String(f.huella||'').slice(0,12))}</p></div>
   <div class="m-foot">${accionEvidencia(f,i)}<button class="btn" onclick="closeModal2()">Cerrar</button></div>`,'lg');
  const overlays=$('modals').querySelectorAll('.overlay');
  overlays[overlays.length-1].addEventListener('click',e=>{if(e.target.closest('[data-agc-acc]'))clic(e).catch(x=>toast(x.message,'err'));});
 }

 /* Continuidad reconocida entre razones sociales: origen, fechas reales y periodo de devengo. */
 function vistaContinuidad(f){
  const r=C().resumen(f.x.ciclo),d=f.fila.derecho,emp=f.x.empresa_codigo||S?.empresa||'';
  const ausOrigen=[...(f.x.faltas_semana||[]).filter(a=>a.trabajador_origen).map(a=>`${fmtD(a.periodo?.desde)} a ${fmtD(a.periodo?.hasta)}`),...(f.x.calendario||[]).filter(a=>a.trabajador_origen).map(a=>fmtD(a.fecha))];
  return `<div class="sect">Continuidad laboral reconocida</div>
   <p>Antigüedad reconocida desde <b>${fmtD(r.inicio)}</b> · incorporación a ${esc(emp)} <b>${fmtD(r.incorporacion)}</b> · origen <b>${esc(r.origen_empresa)}</b>${r.origen_obra?' ('+esc(r.origen_obra)+')':''}, traspaso ${fmtD(r.fecha_traspaso)}.<br>
   Cadena: ${C().eslabones(r.cadena).map(esc).join(' · ')}.<br>
   Periodo de devengo considerado: ${d?.tramos?.length?fmtD(d.tramos[0].desde)+' a '+fmtD(d.tramos[d.tramos.length-1].hasta):'—'} (la fecha posterior entre el 1 de enero y el ingreso reconocido). Cada día se cuenta una vez; una semana reflejada en ambas fichas se toma una vez.
   ${ausOrigen.length?`<br>Incidencias recuperadas de ${esc(r.origen_empresa)}: ${ausOrigen.join(', ')}.`:''}</p>
   <p class="fhint">Una sola línea de aguinaldo en ${esc(emp)}; lo ya aplicado o timbrado en ${esc(r.origen_empresa)} por esos días se acredita y no consume la exención de este RFC. Las fichas, altas y movimientos IMSS no cambian. Reconocimiento ${esc(r.version)} rev. ${r.revision} · referencia ${esc(r.referencia)}.</p>`;
 }
 /* Exención explicada (LISR 93-XIV): tope, consumido con referencias, reservado, disponible, exento, gravado e ISR atribuible. */
 function vistaExencion(dx,x){
  if(!dx)return '';
  const refs=dx.referencias.map(r=>`<li>${r.tipo==='CFDI'?'CFDI timbrado UUID '+esc(r.uuid||'sin UUID'):esc(String(r.tipo).replace(/_/g,' ').toLowerCase())+' '+esc(r.documento_id||'')} · aguinaldo exento (SAT 002) $${money(r.exento)}</li>`).join('');
  const isr=dx.isr==null?'':dx.cabe_completo?`<p data-agc-isr><b>El aguinaldo cabe completo en la exención disponible:</b> todo el bruto es exento y el ISR atribuible al aguinaldo es $0.00.</p>`
   :`<p data-agc-isr>ISR atribuible al aguinaldo <b>$${money(dx.isr)}</b>${dx.efecto_subsidio?` = ISR por tarifa sobre el gravado $${money(dx.isr_tarifa)} + subsidio al empleo que deja de aplicar en el periodo $${money(dx.efecto_subsidio)}`:''}.</p>`;
  return `<table class="fhint" style="width:auto"><tbody>
   <tr><td>Tope anual 30 UMA (${'$'+money(dx.uma)} × 30, ${esc(x.uma_fuente)})</td><td style="text-align:right">$${money(dx.tope)}</td></tr>
   <tr><td>− Exención ya consumida en el año con este patrón</td><td style="text-align:right">$${money(dx.consumido)}</td></tr>
   <tr><td>− Reservada en nóminas abiertas (aplicaciones de aguinaldo aún no autorizadas)</td><td style="text-align:right">$${money(dx.reservado)}</td></tr>
   <tr><td><b>= Disponible</b></td><td style="text-align:right"><b>$${money(dx.disponible)}</b></td></tr>
   <tr><td>Exento actual = mín(bruto $${money(dx.bruto)}, disponible)</td><td style="text-align:right"><b>$${money(dx.exento)}</b></td></tr>
   <tr><td>Gravado = bruto − exento</td><td style="text-align:right"><b>$${money(dx.gravado)}</b></td></tr></tbody></table>
   ${dx.consumido?`<p>Consumido, con referencias:</p><ul data-agc-referencias>${refs}${dx.aplicaciones_registradas?`<li>Aplicaciones de aguinaldo ya registradas · $${money(dx.aplicaciones_registradas)}</li>`:''}</ul>`:'<p>Sin exención consumida en el año: no hay CFDI timbrados con aguinaldo exento ni aplicaciones registradas.</p>'}
   <p class="fhint">Sólo consumen exención los CFDI timbrados (un registro por UUID, aunque existan PDF y XML) y las aplicaciones registradas. Los papeles de cálculo y documentos pendientes no consumen exención. El límite no se prorratea por días ni se reinicia con el reingreso (LISR art. 93, fr. XIV).</p>
   ${isr}${dx.isr_ordinario!=null?`<p class="fhint">ISR ordinario del periodo sin aguinaldo: $${money(dx.isr_ordinario)}. Se calcula y paga aparte; no forma parte del ISR del aguinaldo.</p>`:''}`;
 }

 /* ---------- Paso 3: conciliación ---------- */
 function vistaConciliacion(){
  const fs=seleccionadas().filter(f=>f.fila.conciliacion);
  const filas=fs.map(f=>{const c=f.fila.conciliacion;return `<tr><td>#${esc(f.w.no_trab??'—')} ${esc(fullName(f.w))}</td><td>$${money(c.causado)}</td><td>$${money(c.acreditado)}</td><td>$${money(c.reservado)}</td>
   <td>${c.pendiente.length?`<span style="color:var(--red)">${c.pendiente.length} sin desglose</span>`:'—'}</td><td><b>${c.pendiente.length?'Por confirmar':'$'+money(c.saldo)}</b>${!c.pendiente.length&&c.excedente?`<div style="color:var(--amber);font-size:11px">Pagado de más $${money(c.excedente)}</div>`:''}</td>
   <td>${c.exento_desconocido?'<span style="color:var(--red)">Contradictorio</span>':'$'+money(c.exento_usado)+(c.exento_sin_dato?'<div style="color:var(--amber);font-size:11px" data-agc-sin-dato>Sin dato verificado: tomado como $0</div>':'')}</td>
   <td style="font-size:11px">${c.detalle.map(e=>`${esc(e.origen.replace(/_/g,' ').toLowerCase())} · ${esc(String(e.estado||'').toLowerCase())} · $${money(e.importe_bruto)} → ${esc(e.clase.toLowerCase())}`).join('<br>')||'Sin pagos anteriores'}${accionEvidencia(f,S.filas.indexOf(f))}</td></tr>`;});
  return [`<p class="fhint"><b>Sólo consulta:</b> lo que ya se pagó o se reservó a cada persona. Los comprobantes del banco, los recibos timbrados y los cheques se registran después en el Conciliador de aguinaldo. Las evidencias vinculadas a una operación aplicada o a un pago respaldan lo acreditado. Las aplicaciones en borrador se muestran como reservado. El papel de consulta aporta datos que deben vincularse a su operación. Revisa el desglose, la fecha y las referencias de cada baja anterior.</p>
   ${ctrlTabla(['Trabajador','Causado','Acreditado','Reservado','Evidencia pendiente','Saldo','Exento usado en el año','Evidencias'],filas,'Sin personas en la corrida.')}`,
   `<button class="btn" data-agc-acc="ir" data-paso="1">← Personal y cálculo</button><button class="btn dark" data-agc-acc="ir" data-paso="3">Proyección de pago →</button>`];
 }

 /* ---------- Paso 4: archivo de pago (fiscal) y proyección interna aparte ----------
    La vista, el archivo de pago con cuentas, el Excel para firmas y lo que se envía a conciliación usan los mismos
    importes: los fiscales, que restan la exención ya usada en el año. La proyección interna es un presupuesto aparte
    con 30 UMA completas, sin restar el consumo anual; se rotula INTERNA y no sirve para pagar.
    Al dividir en dos pagos se reparte el cálculo una vez, con centavos exactos.
    El diferencial se entrega íntegro en su propia columna. Sin escrituras fiscales. */
 const ISO=/^\d{4}-\d\d-\d\d$/;
 const CONCEPTOS=['bruto','exento','gravado','isr','dif','transferir'];
 function sumarDias(iso,d){const f=new Date(iso+'T12:00:00Z');f.setUTCDate(f.getUTCDate()+d);return f.toISOString().slice(0,10);}
 function viernesDesde(iso){const f=new Date(iso+'T12:00:00Z');return sumarDias(iso,(5-f.getUTCDay()+7)%7);}
 /* Fechas propuestas: el viernes, o el día hábil anterior si es festivo o fin de semana; nunca de otro año (la exención es por
    año de pago) ni, mientras se pueda, después del 19 de diciembre (art. 87 LFT: antes del día veinte). Siempre se pueden cambiar. */
 function esHabil(iso){
  const d=new Date(iso+'T12:00:00Z').getUTCDay();if(d===0||d===6)return false;
  let xs=[];try{xs=(window.PLATINUM_JORNADA?.descansosObligatorios?.(iso.slice(0,4))||[]).map(x=>x.fecha);}catch{}
  return !xs.includes(iso)&&!['01-01','12-25'].includes(iso.slice(5));
 }
 function habilHacia(iso,paso,tope){for(let f=iso,n=0;n<15;n++,f=sumarDias(f,paso)){if(paso<0?f<tope:f>tope)return null;if(esHabil(f))return f;}return null;}
 const ultimoDiaLegal=anio=>`${anio}-12-19`;
 function ajustarPago(iso,desde){
  const anio=desde.slice(0,4),legal=ultimoDiaLegal(anio);let f=iso.slice(0,4)===anio?iso:`${anio}-12-31`;
  if(desde<=legal&&f>legal){const limite=habilHacia(legal,-1,desde);if(limite)return limite;}
  return habilHacia(f,-1,desde)||habilHacia(f,1,`${anio}-12-31`)||iso;
 }
 function fechaPagoSugerida(hoy){return ajustarPago(viernesDesde(hoy),hoy);}
 function segundaFecha(primera){return ajustarPago(sumarDias(primera,7),sumarDias(primera,1));}
 function avisoPlazo(fechas){
  const tarde=fechas.filter(f=>f>ultimoDiaLegal(f.slice(0,4))),inhabil=fechas.filter(f=>!esHabil(f)),caja=t=>`<p role="status" style="padding:10px 12px;border:1px solid var(--amber);border-radius:8px;margin:8px 0">${t}</p>`;
  return (tarde.length?caja(`<b>Pago fuera de plazo:</b> ${tarde.map(fmtD).join(' y ')} ${tarde.length===1?'es posterior':'son posteriores'} al 19 de diciembre, último día para pagar el aguinaldo (art. 87 LFT: antes del día veinte).`):'')
   +(inhabil.length?caja(`<b>Día inhábil:</b> ${inhabil.map(fmtD).join(' y ')} cae en fin de semana o descanso obligatorio. Confirma que el banco pueda dispersar ese día.`):'');
 }
 const textoFechasPago=()=>{try{const o=opcionesPago(S.pago);return o.partes===2?'PAGO EN DOS PARTES: '+o.fechas.map(fmtD).join(' Y '):'FECHA DE PAGO '+fmtD(o.fechas[0]);}catch{return 'FECHA DE PAGO POR DEFINIR';}};
 const fechaArchivo=iso=>String(iso).split('-').reverse().join('-');
 function mitades(v){const c=Math.round(Number(v)*100),a=Math.ceil(c/2);return [a/100,(c-a)/100];}
 // Partes de una persona: exento, gravado, ISR y diferencial se dividen; bruto, neto y transferencia se derivan
 // para que cada parte cuadre al centavo y la suma de las dos sea el total.
 function partesDe(t,partes){
  if(partes===1)return [{...t}];
  const [e1,e2]=mitades(t.exento),[g1,g2]=mitades(t.gravado),[i1,i2]=mitades(t.isr),[d1,d2]=mitades(t.dif);
  const p1={exento:e1,gravado:g1,isr:i1,dif:d1,bruto:r2(e1+g1)};p1.neto=r2(p1.bruto-i1);p1.transferir=r2(p1.neto+d1);
  const p2={exento:e2,gravado:g2,isr:i2,dif:d2,bruto:r2(t.bruto-p1.bruto)};p2.neto=r2(t.neto-p1.neto);p2.transferir=r2(t.transferir-p1.transferir);
  if(t.dif_real!=null){const [r1,r2_]=mitades(t.dif_real);Object.assign(p1,{dif_real:r1,imss:r2(p1.transferir-r1)});Object.assign(p2,{dif_real:r2_,imss:r2(t.imss-p1.imss)});}
  return [p1,p2];
 }
 function formaPagoDe(w){
  const digitos=v=>String(v??'').replace(/\D/g,''),cuenta=String(w.cuenta||'').trim(),clabe=digitos(w.clabe);
  const cta=cuenta.toUpperCase()!=='CREAR'&&digitos(cuenta).length>=6?cuenta:'',cl=clabe.length>=10?clabe:'';
  const pago=!(cta||cl)?'POR DEFINIR':(w.forma_pago||'TRANSFERENCIA')==='TRANSFERENCIA'?'TRANSFERENCIA':'CHEQUE';
  return {cuenta:cta,clabe:cl,banco:w.banco||'',pago};
 }
 function opcionesPago(o){
  const partes=Number(o?.partes)===2?2:1;o=o||{};
  if(!ISO.test(o.fecha1||''))throw Error('Captura la fecha de pago'+(partes===2?' de la primera parte.':'.'));
  if(partes===2){
   if(!ISO.test(o.fecha2||''))throw Error('Captura la fecha de pago de la segunda parte.');
   if(o.fecha2<=o.fecha1)throw Error('La segunda parte debe pagarse después de la primera.');
  }
  return {partes,fechas:partes===2?[o.fecha1,o.fecha2]:[o.fecha1]};
 }
 // Importes a pagar de una persona: el registrado (timbrado en NOI) y, si se eligió, el diferencial íntegro.
 function importesDe(f,modo=S?.p?.componentes||'REGISTRADO'){
  if(modo==='AMBOS')return importesIntegroDe(f);
  // Sólo registrado: el modelo de la pantalla. Con diferencial: el registrado con su propio fiscal + el diferencial íntegro.
  const cs=f.fila.componentes||{},reg=modo==='REGISTRADO'?f.fila:cs.REGISTRADO||f.fila,x=reg.fiscal||{};
  const pagaReg=modo!=='DIFERENCIAL'&&Number(reg.bruto_a_pagar)>0;
  const t=pagaReg?{bruto:r2(reg.bruto_a_pagar),exento:r2(x.exento),gravado:r2(x.gravado),isr:r2(x.isr),neto:r2(x.neto)}:{bruto:0,exento:0,gravado:0,isr:0,neto:0};
  t.dif=modo==='REGISTRADO'?0:r2(Number(cs.DIFERENCIAL?.bruto_a_pagar)||0);t.transferir=r2(t.neto+t.dif);
  if(Object.values(t).some(v=>!Number.isFinite(v)||v<0)||pagaReg&&!reg.fiscal||Math.abs(t.exento+t.gravado-t.bruto)>0.005||Math.abs(t.bruto-t.isr-t.neto)>0.005)
   throw Error(`El cálculo de #${f.w.no_trab} no cuadra (bruto = exento + gravado; neto = bruto − ISR). Recalcula esa persona antes de generar la proyección.`);
  return t;
 }
 // «Registrado y diferencial»: bruto NOI elevado, neto = causado real = a dispersar por IMSS (sin entrega aparte).
 // causado IMSS + diferencial (real − IMSS) = a dispersar; ambos son informativos (no se suman otra vez).
 function importesIntegroDe(f){
  const g=f.fila.integro,x=f.fila.fiscal||{};
  if(!g)throw Error(`#${f.w.no_trab} no tiene el cálculo «Registrado y diferencial» vigente: recalcula esa persona antes de generar la proyección.`);
  const t={bruto:r2(f.fila.bruto_a_pagar),exento:r2(x.exento),gravado:r2(x.gravado),isr:r2(x.isr),neto:r2(x.neto),dif:0};t.transferir=t.neto;
  t.imss=r2(g.causado_imss);t.dif_real=r2(g.diferencial);
  if(Object.values(t).some(v=>!Number.isFinite(v)||v<0)||!f.fila.fiscal||Math.abs(t.exento+t.gravado-t.bruto)>0.005||Math.abs(t.bruto-t.isr-t.neto)>0.005
   ||Math.abs(t.neto-Number(g.causado))>0.005||Math.abs(t.imss+t.dif_real-t.transferir)>0.005)
   throw Error(`El cálculo de #${f.w.no_trab} no cuadra (bruto = exento + gravado; bruto − ISR = causado; causado IMSS + diferencial = a dispersar). Recalcula esa persona antes de generar la proyección.`);
  return t;
 }
 /* Escenario de presupuesto interno: aplica el tope completo a la proyección,
    sin escribir exención, ISR, aplicaciones o fotografías fiscales. */
 function importesInternosDe(f,p){
  if(f.w.estatus&&f.w.estatus!=='ACTIVO')throw Error('La proyección interna corresponde sólo a trabajadores activos.');
  const referencia=importesDe(f,p.componentes||'REGISTRADO'),t={...referencia};
  const fecha=f.dest.fecha_pago,x=A().exencion(t.bruto,fecha,0);
  if((p.componentes||'REGISTRADO')==='AMBOS'&&t.bruto>0){
   const isrDe=v=>{const e=A().exencion(v,fecha,0),d=p.metodo_isr==='ART174'?A().isrArt174({gravado:e.gravado,ingreso_mensual_ordinario:Number(f.w.sd)*30.4},FISC(fecha).tarifa):isr96De(f.w,f.dest)(e.gravado);return {x:e,detalle:d,isr:r2(d.isr)};};
   const g=A().brutoIntegro(referencia.neto,isrDe),s=isrDe(referencia.neto);
   Object.assign(t,{bruto:g.bruto,exento:g.x.exento,gravado:g.x.gravado,isr:g.isr});
   return {total:t,referencia,sin_elevar:{bruto:referencia.neto,exento:r2(s.x.exento),gravado:r2(s.x.gravado),isr:s.isr,neto:r2(referencia.neto-s.isr)},criterio_interno:{clave:'30_UMA_COMPLETAS_INTERNO_V1',fecha_referencia:fecha,uma:g.x.uma,tope:g.x.tope,exento_anual_usado_referencia:Number(f.x?.fiscal_anual?.exento_usado??f.fila.fiscal?.exento_usado??0),diferencia_neto:r2(t.neto-referencia.neto)}};
  }
  if(t.bruto>0){
   const detalle=p.metodo_isr==='ART174'?A().isrArt174({gravado:x.gravado,ingreso_mensual_ordinario:Number(f.w.sd)*30.4},FISC(fecha).tarifa):isr96De(f.w,f.dest)(x.gravado);
   const isr=r2(detalle.isr);
   if(!Number.isFinite(isr)||isr<0||isr>t.bruto)throw Error('No se pudo determinar el ISR estimado de la proyección interna.');
   Object.assign(t,{exento:x.exento,gravado:x.gravado,isr,neto:r2(t.bruto-isr)});
   t.transferir=r2(t.neto+t.dif);
  }
  return {total:t,referencia,criterio_interno:{clave:'30_UMA_COMPLETAS_INTERNO_V1',fecha_referencia:fecha,uma:x.uma,tope:x.tope,exento_anual_usado_referencia:Number(f.x?.fiscal_anual?.exento_usado??f.fila.fiscal?.exento_usado??0),diferencia_neto:r2(t.neto-referencia.neto)}};
 }
 // Filas a pagar: seleccionadas, listas y con saldo. Cualquier incongruencia detiene la proyección completa.
 function filasProyeccion({interna=true}={}){
  if(!S.calculado)throw Error('Completa las lecturas pendientes antes de generar la proyección.');
  if(S.parametrosCambiaron)throw Error('Recalcula con los parámetros actuales antes de generar la proyección.');
  opcionesPago(S.pago);
  const fs=listasSeleccionadas().filter(f=>Number(f.fila.bruto_a_pagar)>0);
  if(!fs.length)throw Error('Selecciona en el paso 2 personas listas para pagar.');
  return armarProyeccion(fs,{p:S.p,empresa:S.empresa,pago:S.pago,interna});
 }
 /* Comparativo de ISR del íntegro: el mismo causado timbrado sin elevar (cálculo normal: retención y la persona recibe
    causado − ISR) contra el bruto NOI elevado (la persona recibe el causado completo y la empresa absorbe el ISR).
    Misma exención y mismo método de ISR que la proyección (interna: 30 UMA completas; fiscal: exención anual). */
 function comparativoIsr(f,t,s){
  const c={causado:r2(t.neto),exento:r2(s?.exento),gravado_sin:r2(s?.gravado),isr_sin:r2(s?.isr),neto_sin:r2(s?.neto),bruto:r2(t.bruto),exento_elevado:r2(t.exento),gravado:r2(t.gravado),isr:r2(t.isr)};
  c.diferencia=r2(c.isr-c.isr_sin);
  if(!s||Object.values(c).some(v=>!Number.isFinite(v)||v<0)||Math.abs(Number(s.bruto)-c.causado)>0.005||Math.abs(c.exento+c.gravado_sin-c.causado)>0.005||Math.abs(c.causado-c.isr_sin-c.neto_sin)>0.005)
   throw Error(`#${f.w.no_trab} no tiene el ISR del causado sin elevar vigente: recalcula esa persona antes de generar la proyección.`);
  return c;
 }
 // Núcleo de la proyección (sin estado de la corrida): personas calculadas + parámetros + opciones de pago.
 function armarProyeccion(fs,{p,empresa,pago,interna=false}){
  const op=opcionesPago(pago),modo=p.componentes||'REGISTRADO',obra=id=>OBRAS.find(o=>o.id===id)?.nombre||'';
  const filas=fs.map(f=>{
   const escenario=interna?importesInternosDe(f,p):{total:importesDe(f,modo)},t=escenario.total,anio=String(f.dest.fecha_pago).slice(0,4),fuera=op.fechas.find(d=>d.slice(0,4)!==anio);
   if(fuera)throw Error(`El pago del ${fmtD(fuera)} cae en otro ejercicio fiscal que el cálculo de #${f.w.no_trab} (${anio}): la exención de 30 UMA es por año de pago. Ajusta el periodo de referencia y recalcula.`);
   return {f,w:f.w,centro:obra(f.w.obra_id),siroc_nombre:sirocNombre(f.w),sin_diferencial:modo!=='REGISTRADO'&&!!f.fila.sin_diferencial,total:t,partes:partesDe(t,op.partes),
    ...(modo==='AMBOS'?{comparativo_isr:comparativoIsr(f,t,interna?escenario.sin_elevar:f.fila.integro?.sin_elevar)}:{}),...(interna?{referencia_fiscal:escenario.referencia,criterio_interno:escenario.criterio_interno}:{}),...formaPagoDe(f.w)};
  });
  filas.sort((a,b)=>a.centro.localeCompare(b.centro,'es')||(Number(a.w.no_trab)||9e9)-(Number(b.w.no_trab)||9e9));
  return {...op,filas,diferencial:modo==='DIFERENCIAL',integro:modo==='AMBOS',p,empresa,interna,criterio:interna?'30_UMA_COMPLETAS_INTERNO_V1':'FISCAL_ANUAL'};
 }
 const SECCIONES=[['AGUINALDO POR TRANSFERENCIA','TRANSFERENCIA','D8E4BC'],['AGUINALDO POR CHEQUE','CHEQUE','FFF3D6'],['SIN CUENTA · POR DEFINIR','POR DEFINIR','CCC0DA']];
 const sumaRangos=(col,rs)=>{if(!rs.length)return '0';const b=[];let a=rs[0],z=a;for(const r of rs.slice(1)){if(r===z+1)z=r;else{b.push(`${col}${a}:${col}${z}`);a=z=r;}}b.push(`${col}${a}:${col}${z}`);return `SUM(${b.join(',')})`;};
 const sumaParte=(xs,k,c)=>r2(xs.reduce((s,x)=>s+x.partes[k][c],0));
 // Columnas de importes de la proyección. Íntegro: causado IMSS y diferencial (real − IMSS) informativos antes de lo que se dispersa.
 function clavesProyeccion(pr){return pr.integro?['bruto','exento','gravado','isr','imss','dif_real','transferir']:CONCEPTOS.filter(c=>c!=='dif'||pr.diferencial);}
 function nombresProyeccion(pr){
  return {bruto:pr.integro?'BRUTO NOI\n(ELEVADO)':'AGUINALDO\nCAUSADO',exento:pr.interna?'BASE INTERNA\n30 UMA':'EXENTO',gravado:pr.interna?'EXCEDENTE\nINTERNO':'GRAVADO',
   isr:pr.interna?'ISR ESTIMADO\nINTERNO':pr.integro?'ISR A CARGO\nDE LA EMPRESA':'RETENCIÓN\nISR',dif:'AGUINALDO\nDIFERENCIAL',imss:'AGUINALDO\nCAUSADO IMSS',dif_real:'DIFERENCIAL\n(REAL − IMSS)',
   transferir:pr.integro?'A DISPERSAR\nPOR IMSS':pr.interna?'NETO DE\nPROYECCIÓN':'NETO A\nTRANSFERIR'};
 }
 function hojaParte(pr,k){
  const p=pr.p,fecha=pr.fechas[k],dos=pr.partes===2,claves=clavesProyeccion(pr);
  const nombres=nombresProyeccion(pr);
  const cols=['NO.','NOMBRE COMPLETO','CENTRO','CUENTA','CLABE','BANCO',...claves.map(c=>nombres[c]),'FORMA DE PAGO'],fin=cols.length-1;
  const din=claves.map((_,i)=>6+i),col=c=>XLSX.utils.encode_col(6+claves.indexOf(c));
  const rows=[[`PROYECCIÓN ${pr.interna?'INTERNA DE':'DE'} AGUINALDO ${p.ejercicio} · ${pr.interna?'CÁLCULO INTERNO':'NÓMINA EXTRAORDINARIA'}${pr.siroc?' · '+pr.siroc.nombre+(pr.siroc.registro?' · SIROC '+pr.siroc.registro:''):''}${dos?` · PARTE ${k+1} DE 2`:''} · PAGO ${fmtD(fecha)}`],
   [`${razonSocialEmpresa()} · ${p.centro?OBRAS.find(o=>o.id===p.centro)?.nombre||'':'Todos los centros'} · ISR ${p.metodo_isr==='ART174'?'art. 174 RLISR':'art. 96 LISR'} · simulación ${fmtD(today())}`],cols];
  const styles=[ST.title,ST.sub,ST.head],hs=[{hpt:34},{hpt:22},{hpt:40}],merges=[{s:{r:0,c:0},e:{r:0,c:fin}},{s:{r:1,c:0},e:{r:1,c:fin}}],datos=[],formulas=[];
  for(const [nombre,clave,color] of SECCIONES){
   const grupo=pr.filas.filter(x=>x.pago===clave);if(!grupo.length)continue;
   merges.push({s:{r:rows.length,c:0},e:{r:rows.length,c:fin}});rows.push([`${nombre} · ${grupo.length} trabajadores`]);
   styles.push({...ST.sect,fill:{patternType:'solid',fgColor:{rgb:color}}});hs.push({hpt:22});
   const rs=[];
   for(const x of grupo){
    const v=x.partes[k],otroBanco=clave==='TRANSFERENCIA'&&typeof proyTransferenciaOtroBanco==='function'&&proyTransferenciaOtroBanco(x.w);
    rows.push([x.w.no_trab??'',fullName(x.w),x.centro+(x.siroc_nombre?' · '+x.siroc_nombre:''),x.cuenta||'—',x.clabe?'/'+x.clabe:'—',x.banco||'—',...claves.map(c=>c==='dif'&&x.sin_diferencial?'':v[c]),clave]);
    const r=rows.length;rs.push(r);datos.push(r);hs.push({hpt:24});
    styles.push(cols.map((_,i)=>{const st=din.includes(i)?ST.money:i===0?ST.cellC:ST.cell;return otroBanco?{...st,fill:{patternType:'solid',fgColor:{rgb:'FFFF00'}}}:st;}));
    formulas.push([col('bruto')+r,`${col('exento')}${r}+${col('gravado')}${r}`],[col('transferir')+r,`${col('bruto')}${r}-${col('isr')}${r}${pr.diferencial&&!x.sin_diferencial?'+'+col('dif')+r:''}`]);
    if(pr.integro)formulas.push([col('dif_real')+r,`${col('transferir')}${r}-${col('imss')}${r}`]);
   }
   rows.push(['SUBTOTAL '+nombre,'','','','','',...claves.map(c=>sumaParte(grupo,k,c)),'']);
   styles.push(cols.map((_,i)=>din.includes(i)?ST.totalMoney:ST.total));hs.push({hpt:24});merges.push({s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:5}});
   for(const c of claves)formulas.push([col(c)+rows.length,sumaRangos(col(c),rs)]);
  }
  rows.push([`TOTAL · ${pr.filas.length} TRABAJADORES`,'','','','','',...claves.map(c=>sumaParte(pr.filas,k,c)),'']);
  styles.push(cols.map((_,i)=>din.includes(i)?ST.totalMoney:ST.total));hs.push({hpt:26});merges.push({s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:5}});
  for(const c of claves)formulas.push([col(c)+rows.length,sumaRangos(col(c),datos)]);
  rows.push([pr.interna?'Cálculo interno (presupuesto): no es el archivo para pagar en el banco; ése es «Archivo de pago (fiscal)» de la corrida. Usa 30 UMA completas por persona en esta proyección, sin restar la exención usada en finiquitos anteriores. No modifica la exención fiscal anual ni sustituye el CFDI/NOI. La referencia fiscal real se conserva en la hoja REFERENCIA FISCAL.':`Nómina extraordinaria de aguinaldo (art. 87 LFT), timbrado aparte en NOI. Sin descuentos por incidencias ni créditos. Exento: 30 UMA por patrón y año de pago (LISR 93-XIV). ISR calculado sobre el aguinaldo completo${dos?' y retenido en dos partes iguales; cada parte lleva la mitad del exento y del gravado':''}. ${pr.integro?'Registrado y diferencial: aguinaldo causado con la base mayor (SD IMSS o sueldo real); se dispersa completo por IMSS. El bruto NOI se eleva para que bruto − ISR = causado exacto (ISR a cargo de la empresa). Causado IMSS + diferencial (real − IMSS) = a dispersar; el diferencial ya va incluido':'Neto a transferir = aguinaldo causado − ISR'+(pr.diferencial?' + aguinaldo diferencial (entrega íntegra, fuera del timbrado)':'')}. Amarillo: transferencia a otro banco.`]);
  styles.push(ST.sub);hs.push({hpt:44});merges.push({s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:fin}});
  const ws=buildSheet(rows,styles,[8,36,24,16,22,14,...claves.map(()=>15),16],merges,hs);
  for(const r of datos)for(const c of ['D','E'])if(ws[c+r]){ws[c+r].t='s';ws[c+r].v=String(ws[c+r].v??'');ws[c+r].z='@';}
  for(const [a,f] of formulas)if(ws[a]){ws[a].t='n';ws[a].f=f;}
  ws['!autofilter']={ref:'A3:'+XLSX.utils.encode_col(fin)+(datos.length?Math.max(...datos):3)};
  return ws;
 }
 function hojaConcentrado(pr){
  const claves=clavesProyeccion(pr),nombres=Object.fromEntries(Object.entries(nombresProyeccion(pr)).map(([k,v])=>[k,v.replace(/\n/g,' ')]));
  const cols=['NO.','NOMBRE COMPLETO','CENTRO','FORMA DE PAGO',...claves.map(c=>nombres[c]),...pr.fechas.map((d,k)=>`PARTE ${k+1} · ${fmtD(d)}\n${pr.integro?'A DISPERSAR':'A TRANSFERIR'}`)],fin=cols.length-1;
  const rows=[[`AGUINALDO ${pr.p.ejercicio} · ${pr.interna?'PROYECCIÓN INTERNA · ':''}CONCENTRADO DEL PAGO EN DOS PARTES${pr.siroc?' · '+pr.siroc.nombre:''}`],[razonSocialEmpresa()+' · simulación '+fmtD(today())],cols];
  const styles=[ST.title,ST.sub,ST.head];
  for(const x of pr.filas){rows.push([x.w.no_trab??'',fullName(x.w),x.centro+(x.siroc_nombre?' · '+x.siroc_nombre:''),x.pago,...claves.map(c=>c==='dif'&&x.sin_diferencial?'':x.total[c]),...x.partes.map(v=>v.transferir)]);styles.push(cols.map((_,i)=>i>=4?ST.money:i===0?ST.cellC:ST.cell));}
  const u=rows.length;rows.push(['TOTAL','','','',...cols.slice(4).map((_,j)=>r2(rows.slice(3).reduce((s,r)=>s+Number(r[4+j]),0)))]);styles.push(cols.map((_,i)=>i>=4?ST.totalMoney:ST.total));
  const ws=buildSheet(rows,styles,[8,36,24,16,...cols.slice(4).map(()=>16)],[{s:{r:0,c:0},e:{r:0,c:fin}},{s:{r:1,c:0},e:{r:1,c:fin}},{s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:3}}],[{hpt:30},{hpt:20},{hpt:40}]);
  for(let i=4;i<=fin;i++){const c=XLSX.utils.encode_col(i);if(ws[c+(u+1)]){ws[c+(u+1)].t='n';ws[c+(u+1)].f=`SUM(${c}4:${c}${u})`;}}
  return ws;
 }
 function hojaReferenciaFiscal(pr){
  const cols=pr.integro?['NO.','NOMBRE COMPLETO','CENTRO','BRUTO NOI ELEVADO','EXENTO FISCAL CALCULADO','GRAVADO FISCAL','ISR FISCAL (A CARGO DE LA EMPRESA)','NETO = CAUSADO ÍNTEGRO','DIFERENCIAL (REAL − IMSS, INFORMATIVO)','A DISPERSAR POR IMSS','BASE INTERNA 30 UMA','ISR ESTIMADO INTERNO','A DISPERSAR (PROYECCIÓN)','DIFERENCIA INTERNA']
   :['NO.','NOMBRE COMPLETO','CENTRO','BRUTO REGISTRADO','EXENTO FISCAL CALCULADO','GRAVADO FISCAL','ISR FISCAL DE REFERENCIA','NETO FISCAL REGISTRADO','AGUINALDO DIFERENCIAL','NETO FISCAL + DIFERENCIAL','BASE INTERNA 30 UMA','ISR ESTIMADO INTERNO','NETO DE PROYECCIÓN','DIFERENCIA INTERNA'];
  const rows=[['REFERENCIA FISCAL ANUAL Y PROYECCIÓN INTERNA'],['La referencia conserva lo usado en el año. La proyección interna no se aplica a nómina ni timbrado.'],cols];
  const styles=[ST.title,ST.sub,ST.head];
  for(const x of pr.filas){const r=x.referencia_fiscal,t=x.total;rows.push([x.w.no_trab??'',fullName(x.w),x.centro,r.bruto,r.exento,r.gravado,r.isr,r.neto,pr.integro?r.dif_real:x.sin_diferencial?'':r.dif,r.transferir,t.exento,t.isr,t.transferir,x.criterio_interno.diferencia_neto]);styles.push(cols.map((_,i)=>i>=3?ST.money:i===0?ST.cellC:ST.cell));}
  const last=rows.length;rows.push(['TOTAL','','',...cols.slice(3).map((_,j)=>r2(rows.slice(3).reduce((s,r)=>s+Number(r[j+3]),0)))]);styles.push(cols.map((_,i)=>i>=3?ST.totalMoney:ST.total));
  const ws=buildSheet(rows,styles,[8,36,24,...cols.slice(3).map(()=>19)],[{s:{r:0,c:0},e:{r:0,c:13}},{s:{r:1,c:0},e:{r:1,c:13}},{s:{r:last,c:0},e:{r:last,c:2}}],[{hpt:30},{hpt:30},{hpt:45}]);
  for(let i=3;i<cols.length;i++){const c=XLSX.utils.encode_col(i);if(ws[c+(last+1)])ws[c+(last+1)].f=`SUM(${c}4:${c}${last})`;}
  return ws;
 }
 /* COMPARATIVO ISR («Registrado y diferencial»): por persona, el ISR que se calculaba sobre el causado sin elevar
    (retención: recibía causado − ISR) contra el ISR actual del bruto NOI elevado (recibe el causado completo y la
    empresa absorbe el ISR). La diferencia es el ISR adicional por elevar el bruto. */
 const COMPARATIVO_ISR=['causado','exento','gravado_sin','isr_sin','neto_sin','bruto','gravado','isr','diferencia'];
 const totalesComparativo=pr=>Object.fromEntries(COMPARATIVO_ISR.map(k=>[k,r2(pr.filas.reduce((s,x)=>s+x.comparativo_isr[k],0))]));
 function hojaComparativoIsr(pr){
  const p=pr.p,cols=['NO.','NOMBRE COMPLETO','CENTRO','AGUINALDO CAUSADO\n(A DISPERSAR)',pr.interna?'BASE INTERNA\n30 UMA':'EXENTO','GRAVADO\nSIN ELEVAR','ISR SIN ELEVAR\n(CÁLCULO NORMAL)','NETO CON RETENCIÓN\n(CAUSADO − ISR)','BRUTO NOI\n(ELEVADO)','GRAVADO\nELEVADO','ISR ELEVADO\n(ACTUAL · EMPRESA)','DIFERENCIA DE ISR\n(ELEVADO − SIN ELEVAR)','INCREMENTO\nDEL ISR'],fin=cols.length-1;
  const rows=[[`COMPARATIVO DE ISR${pr.interna?' · PROYECCIÓN INTERNA':''} · AGUINALDO ${p.ejercicio} · CAUSADO SIN ELEVAR VS BRUTO NOI ELEVADO${pr.siroc?' · '+pr.siroc.nombre+(pr.siroc.registro?' · SIROC '+pr.siroc.registro:''):''}`],
   [`${razonSocialEmpresa()} · ${p.centro?OBRAS.find(o=>o.id===p.centro)?.nombre||'':'Todos los centros'} · ISR ${p.metodo_isr==='ART174'?'art. 174 RLISR':'art. 96 LISR'} · ${pr.interna?'30 UMA completas por persona (interno)':'exención fiscal anual'} · simulación ${fmtD(today())}`],cols];
  const styles=[ST.title,ST.sub,ST.head],pct={...ST.money,numFmt:'0.00%'},pctT={...ST.totalMoney,numFmt:'0.00%'},inc=(d,b)=>b>0?Math.round(d/b*1e6)/1e6:0;
  for(const x of pr.filas){const c=x.comparativo_isr;rows.push([x.w.no_trab??'',fullName(x.w),x.centro+(x.siroc_nombre?' · '+x.siroc_nombre:''),...COMPARATIVO_ISR.map(k=>c[k]),inc(c.diferencia,c.isr_sin)]);styles.push(cols.map((_,i)=>i===fin?pct:i>=3?ST.money:i===0?ST.cellC:ST.cell));}
  const u=rows.length,tot=COMPARATIVO_ISR.map(k=>totalesComparativo(pr)[k]);
  rows.push([`TOTAL · ${pr.filas.length} TRABAJADORES`,'','',...tot,inc(tot[8],tot[3])]);styles.push(cols.map((_,i)=>i===fin?pctT:i>=3?ST.totalMoney:ST.total));
  rows.push([`ISR sin elevar: el cálculo normal sobre el aguinaldo causado tal cual (se retiene y la persona recibe causado − ISR). ISR elevado: el actual; el bruto NOI se eleva para que bruto − ISR = causado y la persona reciba el causado completo, con el ISR a cargo de la empresa. Diferencia de ISR = ISR elevado − ISR sin elevar: lo que sube el impuesto por elevar el bruto. Ambos usan la misma exención (${pr.interna?'30 UMA completas por persona':'30 UMA por patrón y año, menos lo ya usado'}) y el mismo método de ISR. Erogación de la empresa: sin elevar = causado; elevado = bruto NOI (causado + ISR elevado).${pr.partes===2?' En dos partes el ISR total no cambia: cada parte lleva la mitad.':''}`]);
  styles.push(ST.sub);
  const ws=buildSheet(rows,styles,[8,36,24,...cols.slice(3,fin).map(()=>17),12],[{s:{r:0,c:0},e:{r:0,c:fin}},{s:{r:1,c:0},e:{r:1,c:fin}},{s:{r:u,c:0},e:{r:u,c:2}},{s:{r:u+1,c:0},e:{r:u+1,c:fin}}],[{hpt:30},{hpt:22},{hpt:45},...pr.filas.map(()=>({hpt:20})),{hpt:24},{hpt:58}]);
  const f=(a,v)=>{if(ws[a]){ws[a].t='n';ws[a].f=v;}};
  for(let r=4;r<=u;r++){f('H'+r,`D${r}-G${r}`);f('L'+r,`K${r}-G${r}`);f('M'+r,`IF(G${r}>0,L${r}/G${r},0)`);}
  for(let i=3;i<fin;i++){const c=XLSX.utils.encode_col(i);f(c+(u+1),`SUM(${c}4:${c}${u})`);}
  f('M'+(u+1),`IF(G${u+1}>0,L${u+1}/G${u+1},0)`);
  ws['!autofilter']={ref:'A3:M'+u};
  return ws;
 }
 const centrosDe=fs=>[...new Set(fs.map(f=>f.w.obra_id))]; // para el registro de descargas
 function libroProyeccion(pr){
  const wb=XLSX.utils.book_new(),nombres=[];
  if(pr.partes===2){XLSX.utils.book_append_sheet(wb,hojaConcentrado(pr),'CONCENTRADO');nombres.push('CONCENTRADO');}
  pr.fechas.forEach((d,k)=>{const n=(pr.partes===2?`PARTE ${k+1} `:'PAGO ')+fechaArchivo(d);XLSX.utils.book_append_sheet(wb,hojaParte(pr,k),n);nombres.push(n);});
  if(pr.integro){XLSX.utils.book_append_sheet(wb,hojaComparativoIsr(pr),'COMPARATIVO ISR');nombres.push('COMPARATIVO ISR');}
  if(pr.interna){XLSX.utils.book_append_sheet(wb,hojaReferenciaFiscal(pr),'REFERENCIA FISCAL');nombres.push('REFERENCIA FISCAL');}
  wb.__empresaPorHoja=Object.fromEntries(nombres.map(n=>[n,pr.empresa]));
  return wb;
 }
 // Nóminas a generar: con SIROC, cada registro de obra por separado y/o la global (mismos importes: subconjuntos).
 function nominasProyeccion(pr,sel){
  const grupos=porSiroc(pr.filas);if(!grupos.length)return [{clave:'GLOBAL',pr}];
  const claves=(sel||['GLOBAL']).filter(c=>c==='GLOBAL'||grupos.some(g=>g.clave===c));
  if(!claves.length)throw Error('Selecciona al menos una nómina a generar (SIROC o global).');
  return claves.map(c=>{if(c==='GLOBAL')return {clave:c,pr:{...pr,siroc:{nombre:'GLOBAL',registro:''}}};
   const g=grupos.find(x=>x.clave===c),filas=pr.filas.filter(x=>x.w.siroc===c);if(!filas.length)throw Error(`${g.nombre}: sin personas listas para pagar.`);
   return {clave:c,pr:{...pr,filas,siroc:{nombre:g.nombre,registro:g.registro}}};});
 }
 async function generarProyeccion({interna=true}={}){
  const base=filasProyeccion({interna}),nominas=nominasProyeccion(base,S.pago.sirocs);
  for(const {clave,pr} of nominas){
   const nombre=`${pr.interna?'PROYECCION_INTERNA_AGUINALDO':'ARCHIVO_DE_PAGO_AGUINALDO'}_${pr.p.ejercicio}_${pr.empresa}_${nominas.length>1||clave!=='GLOBAL'||pr.siroc?clave+'_':''}${pr.partes===2?'2_PARTES_'+pr.fechas.join('_Y_'):'PAGO_'+pr.fechas[0]}.xlsx`;
   const wb=libroProyeccion(pr);wb.__auditObraIds=centrosDe(pr.filas);await dl(wb,nombre);
  }
  toast(`${interna?'Proyección interna generada':'Archivo de pago generado'}: ${nominas.map(x=>x.clave==='GLOBAL'?'global':x.pr.siroc.nombre).join(', ')} · ${base.filas.length} persona(s)${base.partes===2?' en dos partes':''}.`,'ok');
 }
 /* Pagos ya registrados en el Conciliador de aguinaldo (mismo ejercicio y razón social). La corrida sólo reconoce lo pagado
    cuando ya se timbró; hasta entonces trae otra vez el total. Por eso, antes de dar un archivo con cuentas, se consultan los
    expedientes vigentes de estas personas y, si alguna ya cobró, el archivo por el total no se descarga. */
 async function consultarPrevios(forzar=false){
  const fs=S.calculado&&!S.parametrosCambiaron?listasSeleccionadas().filter(conSaldo):[];if(!fs.length)return null;
  const clave=S.p.ejercicio+'|'+fs.map(f=>f.w.id).sort().join(',');
  if(!forzar&&S.previos?.clave===clave)return S.previos.promesa;
  const sesion=S,previos=S.previos={clave,estado:'LEYENDO',folios:[],pagado:new Map(),error:''};
  previos.promesa=(async()=>{
   try{
    const obras=new Map();for(const f of fs){if(!obras.has(f.w.obra_id))obras.set(f.w.obra_id,[]);obras.get(f.w.obra_id).push(f.w.id);}
    const c=await sb.rpc('control_conciliador_aguinaldo_conflictos',{p_datos:{empresa_codigo:S.empresa,ejercicio:S.p.ejercicio,fotografias:[...obras].map(([obra_id,trabajadores])=>({obra_id,trabajadores}))}});
    if(c.error)throw Error(c.error.message);
    const ids=new Set(fs.map(f=>f.w.id)),vistos=new Set();
    for(const x of c.data?.conflictos||[]){
     if(vistos.has(x.id)||!(Number(x.pagos)>0))continue;vistos.add(x.id);
     const d=await sb.rpc('control_conciliador_aguinaldo',{p_accion:'ABRIR',p_datos:{expediente_id:x.id}});if(d.error)throw Error(d.error.message);
     const anterior=new Set(d.data?.ciclo_anterior||[]),pagadas=(d.data?.resumen?.personas||[]).filter(p=>Number(p.pagado)>0&&ids.has(p.trabajador_id)&&!anterior.has(p.trabajador_id));
     if(!pagadas.length)continue;
     for(const p of pagadas)previos.pagado.set(p.trabajador_id,r2((previos.pagado.get(p.trabajador_id)||0)+Number(p.pagado)));
     previos.folios.push({id:x.id,obra_id:x.obra_id,centro:x.centro,folio:x.folio,estado:x.estado,personas:pagadas.length,importe:r2(pagadas.reduce((t,p)=>t+Number(p.pagado),0)),
      segunda:x.estado==='ABIERTO'&&x.obra_id===x.obra_pedida&&!Number(x.timbrados)&&!Number(x.cheques)});
    }
    previos.estado='LISTO';
   }catch(e){previos.estado='ERROR';previos.error=textoError(e);}
   if(S===sesion&&S.previos===previos&&activo()&&S.paso===3)pintar();
   return previos;
  })();
  return previos.promesa;
 }
 const textoPrevios=v=>v.folios.map(x=>`$${money(x.importe)} a ${personas(x.personas)} en el folio ${x.folio} de ${x.centro}`).join('; ');
 function avisoPrevios(){
  const v=S.previos;if(!v)return '';
  if(v.estado==='LEYENDO')return '<p class="fhint" role="status">Comprobando si estas personas ya tienen pagos de aguinaldo registrados…</p>';
  const caja=t=>`<div role="alert" style="padding:10px 12px;border:1px solid var(--red);border-radius:8px;margin:8px 0">${t}</div>`;
  if(v.estado==='ERROR')return caja(`<b>No se pudo comprobar si ya hay pagos registrados</b> (${esc(v.error)}). Si ya se pagó una parte, este archivo la pagaría otra vez. <button type="button" class="btn" data-agc-acc="previos">Volver a comprobar</button>`);
  if(!v.pagado.size)return '';
  const puede=puedeEditarTrabajador()&&!!window.PLATINUM_CONCILIADOR_AGUINALDO,aqui=v.folios.find(x=>x.obra_id===OBRA?.id),segunda=puede&&v.folios.every(x=>x.segunda);
  return caja(`<b>Ya se pagaron ${esc(textoPrevios(v))}.</b> Esta corrida trae el aguinaldo completo de esas personas, así que su archivo de pago las pagaría otra vez: no se descarga.
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${segunda&&S.pago.partes===1?'<button type="button" class="btn dark" data-agc-acc="conciliacion">Registrar la segunda parte y obtener su archivo</button>':''}${aqui&&window.PLATINUM_CONCILIADOR_AGUINALDO?`<button type="button" class="btn" data-agc-acc="abrir-folio" data-folio="${esc(aqui.id)}">Abrir el folio ${esc(aqui.folio)}</button>`:''}<button type="button" class="btn" data-agc-acc="quitar-pagados">Dejar sólo a quienes no han cobrado</button></div>
   ${segunda&&S.pago.partes===2?'<p class="fhint" style="margin-top:6px">Para registrar la segunda parte elige «Un solo pago» con la fecha en que se pagará el resto.</p>':''}`);
 }
 async function archivoDePago(){
  if(!await confirmarAlcance('El archivo de pago'))return;
  filasProyeccion({interna:false});
  const v=await consultarPrevios(true);
  if(v?.pagado.size)throw Error('Ya se pagaron '+textoPrevios(v)+'. El archivo traería otra vez su aguinaldo completo: registra la segunda parte o quita a esas personas.');
  if(v?.estado==='ERROR'&&!confirm(`No se pudo comprobar si estas personas ya tienen pagos registrados (${v.error}).\n\nSi ya se pagó una parte, este archivo la pagaría otra vez. ¿Descargarlo de todos modos?`))return;
  return generarProyeccion({interna:false});
 }
 async function presupuestoInterno(){
  if(!await confirmarAlcance('La proyección interna'))return;
  filasProyeccion();
  const v=await consultarPrevios();
  if(v?.pagado.size&&!confirm('Ya se pagaron '+textoPrevios(v)+'. La proyección interna trae el aguinaldo completo y no sirve para pagar. ¿Descargarla como presupuesto?'))return;
  return generarProyeccion();
 }
 function vistaProyeccion(){
  const revisadas=seleccionadas(),listas=listasSeleccionadas(),fuera=revisadas.filter(f=>!f.puede_aplicar),porResolver=pendientesSeleccionadas(),o=S.pago,dos=Number(o.partes)===2;
  let pr=null,error='',pi=null,errorInterno='';try{pr=filasProyeccion({interna:false});}catch(e){error=e.message;}
  if(pr)try{pi=filasProyeccion();}catch(e){errorInterno=e.message;}
  const interno=new Map((pi?.filas||[]).map(x=>[x.w.id,x])),distintas=pi?pr.filas.map(x=>({x,i:interno.get(x.w.id)})).filter(({x,i})=>i&&r2(i.total.transferir-x.total.transferir)!==0):[],diferencia=r2(distintas.reduce((t,{x,i})=>t+i.total.transferir-x.total.transferir,0));
  const pagadas=S.previos?.pagado?.size||0;
  const claves=pr?clavesProyeccion(pr):[],integro=!!pr?.integro,nombres={bruto:integro?'Bruto NOI (elevado)':'Aguinaldo causado',exento:'Exento',gravado:'Gravado',isr:integro?'ISR a cargo de la empresa':'Retención ISR',dif:'Aguinaldo diferencial',imss:'Aguinaldo causado IMSS',dif_real:'Diferencial (real − IMSS)',transferir:integro?'A dispersar por IMSS':'Neto a transferir'},etiquetaT=integro?'A dispersar por IMSS':'Neto a transferir';
  const resumen=pr?pr.fechas.map((d,k)=>`<tr><td>${dos?'Parte '+(k+1):'Pago único'}</td><td>${fmtD(d)}</td><td>${pr.filas.length}</td>${claves.map(c=>`<td>$${money(sumaParte(pr.filas,k,c))}</td>`).join('')}</tr>`):[];
  const formas=pr?SECCIONES.map(([n,clave])=>[n,pr.filas.filter(x=>x.pago===clave)]).filter(([,xs])=>xs.length).map(([n,xs])=>`<tr><td>${esc(n)}</td><td>${xs.length}</td>${pr.fechas.map((_,k)=>`<td>$${money(sumaParte(xs,k,'transferir'))}</td>`).join('')}</tr>`):[];
  return [`<p><b>${listas.length} persona(s) listas para pagar</b> de ${revisadas.length} seleccionadas · ${porResolver.length} pendiente(s) · ${fuera.length-porResolver.length} sin saldo por pagar.</p>
   ${avisoAlcance()}${avisoPrevios()}${pr?avisoPlazo(pr.fechas):''}
   ${fuera.length?`<details><summary>Personas seleccionadas que no entran al pago</summary><ul>${fuera.map(f=>`<li>#${esc(f.w.no_trab)} ${esc(fullName(f.w))} · ${esc(REVISION[f.estado_revision])} · ${esc(motivosDe(f).join(' '))}</li>`).join('')}</ul></details>`:''}
   <p class="fhint">El aguinaldo se paga en una nómina extraordinaria de NOI, con timbrado aparte: no se agrega a la nómina ordinaria ni lleva descuentos por incidencias o créditos. El ISR se calcula sobre el aguinaldo completo; al dividir el pago, cada parte lleva la mitad de cada concepto y ambas suman exactamente el total.</p>
   ${integro?'<p class="fhint" role="status"><b>Registrado y diferencial · depósito íntegro.</b> Cada persona recibe por IMSS su aguinaldo causado completo (calculado con la base mayor entre SD IMSS y sueldo real). En NOI se timbra el bruto elevado: bruto − ISR = causado exacto, y el ISR lo absorbe la empresa. Aguinaldo causado IMSS + diferencial (real − IMSS) = a dispersar por IMSS.</p>':''}
   <div class="sect">Forma de pago</div>
   <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr))">
    <div><label>Exhibiciones</label>
     <label style="display:block;font-weight:400"><input type="radio" name="agc-partes" id="agc-partes-1" value="1" style="width:auto" ${dos?'':'checked'}> Un solo pago</label>
     <label style="display:block;font-weight:400"><input type="radio" name="agc-partes" id="agc-partes-2" value="2" style="width:auto" ${dos?'checked':''}> Dos partes iguales</label></div>
    ${campo('pago1',dos?'Fecha de pago · parte 1':'Fecha de pago',`<input id="agc-pago1" type="date" value="${esc(o.fecha1)}">`)}
    ${dos?campo('pago2','Fecha de pago · parte 2',`<input id="agc-pago2" type="date" value="${esc(o.fecha2)}">`,'Por omisión, una semana después (o el día hábil anterior).'):''}
   </div>
   ${(g=>!g.length?'':`<div class="sect" style="margin-top:12px">Nóminas a generar</div><div id="agc-sirocs" style="display:flex;gap:8px 16px;flex-wrap:wrap;align-items:center">${g.filter(x=>x.clave).map(x=>`<label style="font-weight:400"><input type="checkbox" name="agc-siroc-proy" value="${esc(x.clave)}" style="width:auto" ${(S.pago.sirocs||['GLOBAL']).includes(x.clave)?'checked':''}> ${esc(x.nombre)}${x.registro?' · SIROC '+esc(x.registro):''}</label>`).join('')}<label style="font-weight:400"><input type="checkbox" name="agc-siroc-proy" value="GLOBAL" style="width:auto" ${(S.pago.sirocs||['GLOBAL']).includes('GLOBAL')?'checked':''}> Global (todo el centro)</label><button type="button" class="btn" data-agc-acc="sirocs-todas">Las ${g.filter(x=>x.clave).length+1} juntas</button></div>
   ${ctrlTabla(['Nómina','SIROC','Personas',...pr.fechas.map((d,k)=>(dos?'Parte '+(k+1):etiquetaT)+' · '+fmtD(d)),''],[...g.map(x=>`<tr><td>${esc(x.nombre)}</td><td>${esc(x.registro)}</td><td>${x.filas.length}</td>${pr.fechas.map((_,k)=>`<td>$${money(sumaParte(x.filas,k,'transferir'))}</td>`).join('')}<td>${(S.pago.sirocs||['GLOBAL']).includes(x.clave)?'✔ se genera':''}</td></tr>`),`<tr><td><b>GLOBAL</b></td><td></td><td>${pr.filas.length}</td>${pr.fechas.map((_,k)=>`<td><b>$${money(sumaParte(pr.filas,k,'transferir'))}</b></td>`).join('')}<td>${(S.pago.sirocs||['GLOBAL']).includes('GLOBAL')?'✔ se genera':''}</td></tr>`],'')}
   ${g.some(x=>!x.clave)?`<p class="fhint" style="color:var(--amber)">Quien no tiene SIROC asignado sólo aparece en la global.</p>`:''}`)(pr?porSiroc(pr.filas):[])}
   ${error?`<p role="alert" style="color:var(--red);margin-top:10px">${esc(error)}</p>`:`
   ${ctrlTabla(['Exhibición','Fecha de pago','Personas',...claves.map(c=>nombres[c])],resumen,'')}
   ${ctrlTabla(['Forma de pago','Personas',...pr.fechas.map((d,k)=>(dos?'Parte '+(k+1):etiquetaT)+' · '+fmtD(d))],formas,'')}
   ${integro?(t=>`<div class="sect" style="margin-top:12px">Comparativo de ISR · causado sin elevar vs bruto NOI elevado</div>
   ${ctrlTabla(['Personas','Aguinaldo causado','ISR sin elevar (cálculo normal)','Bruto NOI elevado','ISR elevado (actual)','Diferencia de ISR'],[`<tr><td>${pr.filas.length}</td><td>$${money(t.causado)}</td><td>$${money(t.isr_sin)}</td><td>$${money(t.bruto)}</td><td>$${money(t.isr)}</td><td><b>$${money(t.diferencia)}</b></td></tr>`],'')}
   <details><summary>Comparativo de ISR por persona</summary>${ctrlTabla(['Trabajador','Causado','ISR sin elevar','ISR elevado','Diferencia'],pr.filas.map(x=>{const c=x.comparativo_isr;return '<tr><td>#'+esc(x.w.no_trab)+' '+esc(fullName(x.w))+'</td><td>$'+money(c.causado)+'</td><td>$'+money(c.isr_sin)+'</td><td>$'+money(c.isr)+'</td><td>$'+money(c.diferencia)+'</td></tr>';}),'')}</details>
   <p class="fhint">El detalle va en la hoja «COMPARATIVO ISR» de la proyección. Sin elevar se retiene el ISR y la persona recibe causado − ISR; elevado, recibe el causado completo y la empresa absorbe el ISR.</p>`)(totalesComparativo(pr)):''}
   <p class="fhint">El archivo de pago, el Excel para firmas y la conciliación llevan estos mismos importes.</p>
   <div class="sect" style="margin-top:12px">Proyección interna (presupuesto)</div>
   ${errorInterno?`<p class="fhint" style="color:var(--amber)">No se pudo calcular la proyección interna: ${esc(errorInterno)}</p>`
     :distintas.length?`<p role="status" style="color:var(--red)"><b>La proyección interna difiere en ${personas(distintas.length)} por $${money(diferencia)}.</b> Supone 30 UMA completas sin restar la exención ya usada en el año. No la uses para pagar: el recibo y la conciliación llevan los importes fiscales de arriba.</p>
      ${ctrlTabla(['Trabajador','Neto fiscal (a pagar)','Neto de la proyección interna','Diferencia'],distintas.map(({x,i})=>'<tr><td>#'+esc(x.w.no_trab)+' '+esc(fullName(x.w))+'</td><td>$'+money(x.total.transferir)+'</td><td>$'+money(i.total.transferir)+'</td><td>$'+money(r2(i.total.transferir-x.total.transferir))+'</td></tr>'),'')}`
     :'<p class="fhint">Supone 30 UMA completas por persona, sin restar la exención ya usada en el año. En esta corrida da los mismos importes que el pago fiscal.</p>'}`}
   <div style="margin-top:8px"><button class="btn" data-agc-acc="proyeccion" ${pi?'':'disabled'} title="Presupuesto con 30 UMA completas por persona. No es el archivo del banco.">⬇ Generar proyección interna</button></div>`,
   `<button class="btn" data-agc-acc="ir" data-paso="2">← Pagos anteriores</button><button class="btn" data-agc-acc="excel">⬇ Excel para firmas</button>
    ${puedeEditarTrabajador()&&window.PLATINUM_CONCILIADOR_AGUINALDO?`<button class="btn" data-agc-acc="conciliacion" ${pr?'':'disabled'} title="Crea el expediente con estos mismos importes para cotejar NOI, pagos del banco, recibos y cheques">⚖️ Enviar cálculo fiscal a conciliación</button>`:''}
    <button class="btn dark" data-agc-acc="pago" ${pr&&!pagadas?'':'disabled'} ${pagadas?'title="Hay personas que ya cobraron: registra la segunda parte o quítalas de esta corrida"':'title="Cuenta, CLABE, banco e importe a transferir: los mismos importes del recibo y de la conciliación"'}>⬇ Archivo de pago (fiscal)</button>`];
 }

 /* ---------- Excel para firmas ---------- */
 function excel(){
  if(!S.calculado)throw Error('Completa las lecturas pendientes antes de exportar para firmas.');
  if(S.parametrosCambiaron)throw Error('Recalcula con los parámetros actuales antes de exportar para firmas.');
  const fs=listasSeleccionadas();if(!fs.length)throw Error('Selecciona personas listas para exportar.');
  if(S.p.componentes==='AMBOS')return exportarIntegro(fs,false);
  if(S.p.componentes&&S.p.componentes!=='REGISTRADO')return exportarComponentesColumnas(fs,false);
  const p=S.p,rows=[[`AGUINALDO ${p.ejercicio} — ART. 87 LFT — ${p.dias_pactados} DÍAS — CORTE ${fmtD(p.corte)} — ${textoFechasPago()}`],[`${razonSocialEmpresa()} · ${p.centro?OBRAS.find(o=>o.id===p.centro)?.nombre:'Todos los centros'} · simulación ${fmtD(today())}`],
   ['NO.','TRABAJADOR','NSS','CENTRO','SALARIO BASE','DÍAS VÍNCULO','FALTAS QUE AFECTAN','DÍAS COMPUTABLES','BRUTO CAUSADO','ACREDITADO','BRUTO A PAGAR','EXENTO','GRAVADO','ISR','NETO','FIRMA DE RECIBIDO']];
  const styles=[ST.title,ST.sub,ST.head],m=[4,8,9,10,11,12,13,14];
  for(const f of fs){const d=f.fila.derecho,c=f.fila.conciliacion,x=f.fila.fiscal;
   rows.push([f.w.no_trab??'',fullName(f.w),f.w.nss||'',(OBRAS.find(o=>o.id===f.w.obra_id)?.nombre||'')+(sirocNombre(f.w)?' · '+sirocNombre(f.w):''),Number(f.w.sd)||0,d.dias_vinculo,d4(d.faltas_afectan),d4(d.dias_computables),f.fila.bruto_causado,r2(c.acreditado+c.reservado),f.fila.bruto_a_pagar,x.exento,x.gravado,x.isr,x.neto,'']);
   styles.push(rows[2].map((_,i)=>m.includes(i)?ST.money:i===1||i===3||i===15?ST.cell:ST.cellC));}
  const t=rows.length+1,u=rows.length;
  rows.push(['','TOTAL','','','','','','',...[8,9,10,11,12,13,14].map(i=>r2(fs.reduce((s,_,j)=>s+Number(rows[3+j][i]),0))),'']);
  styles.push(rows[2].map((_,i)=>m.includes(i)?ST.totalMoney:ST.total));
  rows.push(['Bruto = salario base × días pactados × días computables ÷ días del ejercicio. Exento: 30 UMA por patrón y año de pago (LISR 93-XIV). ISR: '+(p.metodo_isr==='ART174'?'art. 174 RLISR.':'art. 96 LISR, incremental del periodo.')]);styles.push(ST.sub);
  const ws=buildSheet(rows,styles,[6,32,13,20,11,9,9,10,13,13,13,12,12,11,13,24],[{s:{r:0,c:0},e:{r:0,c:15}},{s:{r:1,c:0},e:{r:1,c:15}},{s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:15}}],[{hpt:28},{hpt:20},{hpt:34},...fs.map(()=>({hpt:28})),{hpt:22},{hpt:30}]);
  for(const c of ['I','J','K','L','M','N','O'])if(ws[c+t]){ws[c+t].t='n';ws[c+t].f=`SUM(${c}4:${c}${u})`;}
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,`AGUINALDO ${p.ejercicio}`);
  if(p.componentes&&p.componentes!=='REGISTRADO')anexarComponentesExcel(wb,fs);
  wb.__empresaPorHoja={[`AGUINALDO ${p.ejercicio}`]:S.empresa,COMPONENTES:S.empresa};wb.__auditObraIds=centrosDe(fs);
  return dl(wb,`AGUINALDO_${p.ejercicio}_${S.empresa}_${today()}.xlsx`);
 }
 function excelAnalisis(){
  const fs=seleccionadas();if(!fs.length)throw Error('Selecciona personas para revisar y exportar el análisis.');
  const p=S.p,rows=[[`ANÁLISIS DE AGUINALDO ${p.ejercicio} · CORTE ${fmtD(p.corte)}`],
   [razonSocialEmpresa()+' · '+fmtD(today())],
   ['NO.','TRABAJADOR','CENTRO','ESTADO','MOTIVO / DATO PENDIENTE','INGRESO / REINGRESO','TRAMOS DEL EJERCICIO','DÍAS COMPUTABLES','SALARIO BASE','BRUTO CALCULABLE','ACREDITADO','RESERVADO','SALDO CONFIRMADO','EXENTO','GRAVADO','ISR','NETO CONFIRMADO','REFERENCIAS','EJERCICIO','CORTE','DÍAS VÍNCULO','FALTAS QUE AFECTAN','DÍAS PROYECTADOS','HUELLA DE FUENTES','EXENCIÓN CONSUMIDA EN EL AÑO','EXENCIÓN RESERVADA','EXENCIÓN DISPONIBLE','ISR POR TARIFA','SUBSIDIO QUE DEJA DE APLICAR','REFERENCIAS FISCALES','ANTIGÜEDAD RECONOCIDA DESDE','INCORPORACIÓN A LA RAZÓN SOCIAL','ORIGEN Y TRASPASO']];
  const styles=[ST.title,ST.sub,ST.head],dinero=[8,9,10,11,12,13,14,15,16,24,25,26,27,28];
  for(const f of fs){
   const d=f.fila.derecho,c=f.fila.conciliacion,x=f.fila.fiscal,confirmado=['LISTA','SIN_SALDO'].includes(f.fila.estado),dx=confirmado&&x?A().desgloseExencion(f.fila,f.x?.fiscal_anual,f.x?.aplicaciones):null;
   rows.push([f.w.no_trab??'',fullName(f.w),OBRAS.find(o=>o.id===f.w.obra_id)?.nombre||'',REVISION[f.estado_revision],
    motivosDe(f).join(' '),f.x.ciclo?.inicio||f.w.fecha_reingreso||f.w.fecha_alta||'',(d?.tramos||[]).map(t=>t.desde+' a '+t.hasta).join(' | '),
    d4(d?.dias_computables),Number(f.w.sd)||'',d?.bruto??'',c?.acreditado??'',c?.reservado??'',
    confirmado?c?.saldo??'':'',confirmado?x?.exento??'':'',confirmado?x?.gravado??'':'',confirmado?x?.isr??'':'',confirmado?x?.neto??'':'',
    (c?.detalle||[]).map(e=>[e.id,e.origen,e.fecha_pago,e.clase].filter(Boolean).join(' · ')).join(' | '),p.ejercicio,p.corte,d?.dias_vinculo??'',d4(d?.faltas_afectan),d?.dias_proyectados??'',f.huella||'',
    dx?dx.consumido:'',dx?dx.reservado:'',dx?dx.disponible:'',dx?.isr_tarifa??'',dx?dx.efecto_subsidio:'',dx?dx.referencias.map(r=>(r.uuid||r.documento_id)+' exento '+r.exento.toFixed(2)).join(' | '):'',
    ...(rc=>rc.aplica?[rc.inicio,rc.incorporacion,`${rc.origen_empresa}${rc.origen_obra?' '+rc.origen_obra:''} · traspaso ${rc.fecha_traspaso} · ${C().eslabones(rc.cadena).join(' | ')}`]:[f.x.ciclo?.inicio||'',f.x.ciclo?.incorporacion||f.x.ciclo?.inicio||'',''])(C().resumen(f.x?.ciclo))]);
   styles.push(rows[2].map((_,i)=>dinero.includes(i)?ST.money:i===1||i===4||i===6||i===17||i===29||i===32?ST.cell:ST.cellC));
  }
  rows.push(['Los campos de saldo, ISR o neto pendientes de confirmación se muestran vacíos. Consulta el motivo y resuelve sus fuentes antes de aplicar.']);styles.push(ST.sub);
  const ws=buildSheet(rows,styles,[7,32,22,25,60,16,48,12,14,16,15,15,18,15,15,13,18,60,10,16,12,12,12,36,16,15,15,13,16,60,16,16,48],
   [{s:{r:0,c:0},e:{r:0,c:32}},{s:{r:1,c:0},e:{r:1,c:32}},{s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:32}}],
   [{hpt:28},{hpt:20},{hpt:38},...fs.map(()=>({hpt:46})),{hpt:32}]);
  const wb=XLSX.utils.book_new();
  if(p.componentes&&p.componentes!=='REGISTRADO'){XLSX.utils.book_append_sheet(wb,p.componentes==='AMBOS'?hojaIntegro(fs,p,true):hojaComponentesColumnas(fs,p,true),'ANÁLISIS');XLSX.utils.book_append_sheet(wb,ws,'REFERENCIA FISCAL');}
  else XLSX.utils.book_append_sheet(wb,ws,'ANÁLISIS');
  if(S.p.componentes==='DIFERENCIAL')anexarComponentesExcel(wb,fs);
  wb.__empresaPorHoja={'ANÁLISIS':S.empresa,'REFERENCIA FISCAL':S.empresa,COMPONENTES:S.empresa};wb.__auditObraIds=centrosDe(fs);
  return dl(wb,`AGUINALDO_ANALISIS_${p.ejercicio}_${S.empresa}_${today()}.xlsx`);
 }


 /* «Registrado y diferencial» (15/12/2026): aguinaldo causado con la base mayor entre SD IMSS y sueldo real, depositado
    completo por IMSS; el bruto NOI se eleva (ISR a cargo de la empresa). El diferencial (real − IMSS) es informativo. */
 function baseIntegroTexto(f){
  const g=f.fila.integro||{},fu=f.x?.fuente_diferencial;
  if(g.origen==='SUELDO_REAL')return `<div class="fhint">Base: sueldo real $${money(g.real_diario)} / día${g.sueldo_real!=null?` ($${money(g.sueldo_real)} ÷ ${dd(g.divisor)})`:` (SD + diferencial $${money(fu?.monto)} ÷ ${dd(g.divisor)})`}</div>`;
  if(g.origen==='REGISTRADO')return `<div class="fhint">Base: SD IMSS${g.real_diario!=null?` (sueldo real $${money(g.real_diario)} / día, menor)`:f.fila.sin_diferencial?' · sin diferencial':''}</div>`;
  return '<div class="fhint">Sueldo real no determinado</div>';
 }
 function vistaIntegro(f){
  const g=f.fila.integro;if(!g)return '';
  const imp=v=>v==null||!Number.isFinite(Number(v))?'Por determinar':'$'+money(v),x=f.fila.fiscal;
  return '<section class="bf-papel"><h3>Registrado y diferencial · depósito íntegro</h3>'+ctrlTabla(['Concepto','Importe'],[
   ['SD IMSS (registrado)',imp(g.sd_registrado)+' / día'],
   ['Sueldo real diario',g.real_diario==null?(f.fila.sin_diferencial?'Sin diferencial registrado':'Por determinar'):imp(g.real_diario)+' / día'+(g.sueldo_real!=null?' ('+imp(g.sueldo_real)+' ÷ '+dd(g.divisor)+')':'')],
   ['Base usada (la mayor)',g.base==null?'Por determinar':imp(g.base)+' / día · '+(g.origen==='SUELDO_REAL'?'sueldo real':'SD IMSS')],
   ['Aguinaldo causado IMSS (sobre SD)',imp(g.causado_imss)],
   ['Aguinaldo causado real (base mayor)',imp(g.causado)],
   ['Diferencial (real − IMSS, informativo)',imp(g.diferencial)],
   ['Bruto NOI elevado',imp(g.bruto_noi)],
   ['Exento · gravado',x&&g.bruto_noi!=null?imp(x.exento)+' · '+imp(x.gravado):'Por determinar'],
   ['ISR a cargo de la empresa',imp(g.isr_empresa)],
   ['A dispersar por IMSS (= causado real)',imp(g.dispersar_imss)]].map(([a,b])=>'<tr><td>'+esc(a)+'</td><td><b>'+b+'</b></td></tr>'),'')
   +'<p class="fhint">El trabajador recibe el aguinaldo causado completo por IMSS. En NOI se timbra el bruto elevado: bruto − ISR = causado exacto; el ISR lo absorbe la empresa. El diferencial ya va dentro del depósito.</p></section>';
 }
 function vistaComponentes(f){
  const cs=f.fila.componentes;if(!cs)return '';
  return '<section class="bf-papel"><h3>Aguinaldo por componente</h3>'+ctrlTabla(['Componente','Base diaria','Bruto causado','Pendiente bruto','Exento','Gravado','ISR atribuible','Neto'],Object.entries(cs).map(([k,c])=>{
   const x=c.fiscal,imp=v=>v==null||!Number.isFinite(Number(v))?'Por determinar':'$'+money(v);
   return '<tr><td>Aguinaldo '+(k==='REGISTRADO'?'registrado':'diferencial')+'</td><td>'+imp(k==='REGISTRADO'?f.w.sd:c.fuente_salarial?.monto/c.fuente_salarial?.divisor)+'</td><td>'+imp(c.bruto_causado)+'</td><td>'+imp(c.bruto_a_pagar)+'</td><td>'+imp(x?.exento)+'</td><td>'+imp(x?.gravado)+'</td><td>'+imp(x?.isr)+'</td><td>'+imp(x?.neto)+'</td></tr>';
  }))+'<p class="fhint">La separación administrativa no crea otra exención. La proyección no acredita el pago: lo acredita el CFDI timbrado.</p>'+(f.fila.sin_diferencial?'<p>Sin diferencial registrado: el aguinaldo es sólo el registrado.</p>':f.x.fuente_diferencial?'<p>Fuente diferencial: '+esc(textoEstado(f.x.fuente_diferencial.fuente||f.x.fuente_diferencial.motivo||'Diferencial no determinado'))+' · '+esc(textoEstado(f.x.fuente_diferencial.criterio||''))+' · vigencia '+esc(fechaClara(f.x.fuente_diferencial.vigente_desde||'por confirmar'))+'–'+esc(fechaClara(f.x.fuente_diferencial.vigente_hasta||'vigente al corte'))+'</p>':'')+'</section>';
 }

 /* Documento de entrega por componente. La entrega íntegra del diferencial es un
    importe separado: no se convierte en exento fiscal ni modifica la aplicación guardada.
    Los importes proceden de la misma simulación; el desfase con su neto vigente es visible. */
 function hojaComponentesColumnas(fs,p,analisis){
  const incluido=p.componentes==='AMBOS',ok=c=>c&&['LISTA','SIN_SALDO'].includes(c.estado),n=v=>v==null||v===''||!Number.isFinite(Number(v))?'':Number(v);
  const encabezados=['NO.','TRABAJADOR','NSS','CENTRO','PERIODICIDAD','DÍAS VÍNCULO','FALTAS QUE AFECTAN','DÍAS COMPUTABLES','DÍAS PACTADOS',
   'REGISTRADO: BASE DIARIA','REGISTRADO: AGUINALDO CAUSADO','REGISTRADO: ACREDITADO','REGISTRADO: RESERVADO','REGISTRADO: BRUTO PENDIENTE','REGISTRADO: EXENTO','REGISTRADO: GRAVADO','REGISTRADO: ISR','REGISTRADO: NETO'+(incluido?'':' (REFERENCIA)'),
   'DIFERENCIAL DEL PERIODO','DIFERENCIAL: DIVISOR','DIFERENCIAL: BASE DIARIA','DIFERENCIAL: AGUINALDO CAUSADO','DIFERENCIAL: ACREDITADO','DIFERENCIAL: RESERVADO','DIFERENCIAL: BRUTO PENDIENTE','DIFERENCIAL: RETENCIÓN EN ESTA ENTREGA','DIFERENCIAL: ENTREGA ÍNTEGRA',
   'TOTAL DE ENTREGA (PAGOS SEPARADOS)','NETO DEL MODELO ACTUAL','DIFERENCIA ENTRE ENTREGA Y MODELO', 'ESTADO',analisis?'MOTIVO / DATO PENDIENTE':'FIRMA DE RECIBIDO'];
  const rows=[[ (analisis?'ANÁLISIS':'AGUINALDO')+' '+p.ejercicio+' · REGISTRADO Y DIFERENCIAL POR COLUMNAS'],
   [razonSocialEmpresa()+' · corte '+fmtD(p.corte)+' · '+(incluido?'Ambos componentes':'Sólo diferencial; registrado como referencia')+(analisis||!S?.pago?'':' · '+textoFechasPago())],encabezados];
  const styles=[ST.title,ST.sub,encabezados.map((_,i)=>({...ST.head,fill:{fgColor:{rgb:i>=27&&i<=29?'704B00':i>=18&&i<=26?'176B5B':'203B60'}}}))],moneda=new Set([9,10,11,12,13,14,15,16,17,18,20,21,22,23,24,25,26,27,28,29]),sumables=[10,11,12,13,14,15,16,...(incluido?[17]:[]),21,22,23,24,25,26,27,28,29],formulas=[];
  const val=(c,k)=>n(c?.[k]),fiscal=(c,k)=>ok(c)?n(c.fiscal?.[k]):'',saldo=c=>ok(c)?n(c.bruto_a_pagar):'',soloRegistrado=new Set();
  for(const f of fs){
   const cs=f.fila.componentes||{},r=cs.REGISTRADO,d=cs.DIFERENCIAL,dr=r?.derecho,dd=d?.derecho,fu=d?.fuente_salarial||f.x?.fuente_diferencial;
   // Sin diferencial: sólo el registrado (columnas del diferencial vacías); su total de entrega es el neto registrado.
   const solo=!!f.fila.sin_diferencial&&!d;if(solo)soloRegistrado.add(rows.length);
   const netR=fiscal(r,'neto'),entD=saldo(d),netM=['LISTA','SIN_SALDO'].includes(f.fila.estado)?n(f.fila.fiscal?.neto):'';
   const entrega=solo?(incluido&&netR!==''?netR:''):entD!==''&&(!incluido||netR!=='')?r2((incluido?netR:0)+entD):'',diferencia=entrega!==''&&netM!==''?r2(entrega-netM):'';
   rows.push([f.w.no_trab??'',fullName(f.w),f.w.nss||'',OBRAS.find(o=>o.id===f.w.obra_id)?.nombre||'',periodoPago(f.w),dr?.dias_vinculo??'',d4(dr?.faltas_afectan),d4(dr?.dias_computables),p.dias_pactados,
    dr?.salario_base??'',val(r,'bruto_causado'),val(r?.conciliacion,'acreditado'),val(r?.conciliacion,'reservado'),saldo(r),fiscal(r,'exento'),fiscal(r,'gravado'),fiscal(r,'isr'),netR,
    fu?.estado==='DETERMINADO'?n(fu.monto):'',fu?.estado==='DETERMINADO'?n(fu.divisor):'',fu?.estado==='DETERMINADO'?n(Number(fu.monto)/Number(fu.divisor)):'',val(d,'bruto_causado'),val(d?.conciliacion,'acreditado'),val(d?.conciliacion,'reservado'),entD,entD===''?'':0,entD,entrega,netM,diferencia,(REVISION[f.estado_revision]||f.estado_revision||'')+(solo?' · SÓLO REGISTRADO (SIN DIFERENCIAL)':''),analisis?motivosDe(f).join(' '):'']);
   styles.push(encabezados.map((_,i)=>moneda.has(i)?ST.money:i===1||i===3||i===30||i===31?ST.cell:ST.cellC));
   const at=rows.length,cell=i=>XLSX.utils.encode_col(i)+at;
   if(netR!=='')formulas.push([cell(17),cell(13)+'-'+cell(16)]);
   if(entD!=='')formulas.push([cell(26),cell(24)]);
   if(entrega!=='')formulas.push([cell(27),solo?cell(17):incluido?cell(17)+'+'+cell(26):cell(26)]);
   if(diferencia!=='')formulas.push([cell(29),cell(27)+'-'+cell(28)]);
  }
  const ultima=rows.length,total=Array(encabezados.length).fill('');total[1]='TOTAL';
  // Total completo: toda persona aporta su número; las columnas del diferencial de quien no tiene se suman como vacías.
  const vaciaPermitida=(i,c)=>soloRegistrado.has(i)&&c>=18&&c<=26;
  for(const c of sumables){const vs=rows.slice(3).map((r,k)=>[r[c],k+3]),ns=vs.filter(([v])=>typeof v==='number').map(([v])=>v);total[c]=ns.length&&vs.every(([v,i])=>typeof v==='number'||vaciaPermitida(i,c))&&vs.length===fs.length?r2(ns.reduce((a,b)=>a+b,0)):'';}
  rows.push(total);const tr=rows.length;styles.push(encabezados.map((_,i)=>moneda.has(i)?ST.totalMoney:ST.total));
  for(const c of sumables)if(total[c]!=='')formulas.push([XLSX.utils.encode_col(c)+tr,'SUM('+XLSX.utils.encode_col(c)+'4:'+XLSX.utils.encode_col(c)+ultima+')']);
  rows.push(['El diferencial se presenta íntegro como entrega separada, sin retención al trabajador en este documento. Esto no lo clasifica como exento fiscal. El neto del modelo actual y su diferencia se conservan como referencia: exportar no aplica ajustes ni registra pagos. El registrado conserva su cálculo fiscal vigente.']);styles.push(ST.sub);
  rows.push(['Bruto causado = base diaria de cada componente × días pactados × días computables ÷ días del ejercicio. Acreditado y reservado son importes ya contemplados; entrega íntegra usa sólo el diferencial pendiente. Los campos por confirmar se dejan vacíos y el estado identifica el pendiente.']);styles.push(ST.sub);
  const widths=[7,32,14,23,14,11,12,12,12,14,16,16,16,16,15,15,15,16,17,13,16,16,16,16,16,17,18,20,18,20,22,32];
  const fin=encabezados.length-1,merges=[{s:{r:0,c:0},e:{r:0,c:fin}},{s:{r:1,c:0},e:{r:1,c:fin}},{s:{r:rows.length-2,c:0},e:{r:rows.length-2,c:fin}},{s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:fin}}];
  const ws=buildSheet(rows,styles,widths,merges,[{hpt:30},{hpt:28},{hpt:60},...fs.map(()=>({hpt:38})),{hpt:25},{hpt:42},{hpt:42}]);
  for(const[a,formula]of formulas)if(ws[a]){ws[a].t='n';ws[a].f=formula;}
  ws['!autofilter']={ref:'A3:'+XLSX.utils.encode_col(fin)+ultima};
  return ws;
 }
 /* «Registrado y diferencial» para firmas o análisis: base mayor, causado IMSS y real, diferencial informativo,
    bruto NOI elevado, ISR a cargo de la empresa y lo que se dispersa por IMSS (= causado real). */
 function hojaIntegro(fs,p,analisis){
  const n=v=>v==null||v===''||!Number.isFinite(Number(v))?'':r2(Number(v));
  const encabezados=['NO.','TRABAJADOR','NSS','CENTRO','PERIODICIDAD','DÍAS VÍNCULO','FALTAS QUE AFECTAN','DÍAS COMPUTABLES','DÍAS PACTADOS',
   'SD IMSS','SUELDO REAL DIARIO','FUENTE DEL SUELDO REAL','BASE USADA (LA MAYOR)','AGUINALDO CAUSADO IMSS','AGUINALDO CAUSADO REAL','DIFERENCIAL (REAL − IMSS)',
   'BRUTO NOI (ELEVADO)','EXENTO','GRAVADO','ISR A CARGO DE LA EMPRESA','A DISPERSAR POR IMSS','ESTADO',analisis?'MOTIVO / DATO PENDIENTE':'FIRMA DE RECIBIDO'];
  const rows=[[(analisis?'ANÁLISIS':'AGUINALDO')+' '+p.ejercicio+' · REGISTRADO Y DIFERENCIAL · DEPÓSITO ÍNTEGRO POR IMSS'],[razonSocialEmpresa()+' · corte '+fmtD(p.corte)+' · simulación '+fmtD(today())+(analisis||!S?.pago?'':' · '+textoFechasPago())],encabezados];
  const styles=[ST.title,ST.sub,ST.head],moneda=new Set([9,10,12,13,14,15,16,17,18,19,20]),sumables=[13,14,15,16,17,18,19,20],formulas=[];
  for(const f of fs){
   const g=f.fila.integro||{},d=f.fila.derecho,x=f.fila.fiscal,lista=f.fila.estado==='LISTA'&&!!x,fu=f.fila.fuente_salarial||f.x?.fuente_diferencial;
   const fuente=g.sueldo_real!=null?`${textoEstado(fu?.fuente||'SUELDO_INTERNO')} · $${money(g.sueldo_real)} ${fu?.periodicidad||''} ÷ ${dd(g.divisor)}`:g.real_diario!=null?`${textoEstado(fu?.fuente||'DIFERENCIAL')} · SD + $${money(fu?.monto)} ÷ ${dd(g.divisor)}`:f.fila.sin_diferencial?'Sin diferencial registrado':'Por determinar';
   rows.push([f.w.no_trab??'',fullName(f.w),f.w.nss||'',(OBRAS.find(o=>o.id===f.w.obra_id)?.nombre||'')+(sirocNombre(f.w)?' · '+sirocNombre(f.w):''),periodoPago(f.w),d?.dias_vinculo??'',d4(d?.faltas_afectan),d4(d?.dias_computables),p.dias_pactados,
    n(g.sd_registrado??f.w.sd),n(g.real_diario),fuente,n(g.base),n(g.causado_imss),lista?n(g.causado):'',lista?n(g.diferencial):'',
    lista?n(f.fila.bruto_a_pagar):'',lista?n(x.exento):'',lista?n(x.gravado):'',lista?n(x.isr):'',lista?n(g.dispersar_imss):'',
    (REVISION[f.estado_revision]||f.estado_revision||'')+(g.origen?' · base '+(g.origen==='SUELDO_REAL'?'sueldo real':'SD IMSS'):''),analisis?motivosDe(f).join(' '):'']);
   styles.push(encabezados.map((_,i)=>moneda.has(i)?ST.money:i===1||i===3||i===11||i===22?ST.cell:ST.cellC));
   const at=rows.length,cell=i=>XLSX.utils.encode_col(i)+at;
   if(lista)formulas.push([cell(15),cell(14)+'-'+cell(13)],[cell(16),cell(17)+'+'+cell(18)],[cell(20),cell(16)+'-'+cell(19)]);
  }
  const ultima=rows.length,total=Array(encabezados.length).fill('');total[1]='TOTAL';
  for(const c of sumables)total[c]=r2(rows.slice(3).reduce((a,r)=>a+(typeof r[c]==='number'?r[c]:0),0));
  rows.push(total);const tr=rows.length;styles.push(encabezados.map((_,i)=>moneda.has(i)?ST.totalMoney:ST.total));
  for(const c of sumables)formulas.push([XLSX.utils.encode_col(c)+tr,'SUM('+XLSX.utils.encode_col(c)+'4:'+XLSX.utils.encode_col(c)+ultima+')']);
  rows.push(['Aguinaldo causado = base diaria × días pactados × días computables ÷ días del ejercicio. Base = la mayor entre el SD IMSS y el sueldo real diario (sueldo real del periodo ÷ días que representa). Cuando el SD IMSS es mayor, sólo se toma el aguinaldo IMSS.']);styles.push(ST.sub);
  rows.push(['Se dispersa por IMSS el aguinaldo causado real completo. En NOI se timbra el bruto elevado: bruto − ISR = causado exacto; el ISR lo absorbe la empresa (exento: 30 UMA, LISR 93-XIV; ISR '+(p.metodo_isr==='ART174'?'art. 174 RLISR':'art. 96 LISR')+'). Diferencial = causado real − causado IMSS: informativo, ya incluido en lo que se dispersa. Los campos por confirmar quedan vacíos.']);styles.push(ST.sub);
  const fin=encabezados.length-1,merges=[{s:{r:0,c:0},e:{r:0,c:fin}},{s:{r:1,c:0},e:{r:1,c:fin}},{s:{r:rows.length-2,c:0},e:{r:rows.length-2,c:fin}},{s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:fin}}];
  const ws=buildSheet(rows,styles,[7,32,14,23,14,11,12,12,12,13,14,34,14,16,16,16,16,15,15,16,16,26,analisis?48:26],merges,[{hpt:30},{hpt:22},{hpt:48},...fs.map(()=>({hpt:30})),{hpt:25},{hpt:38},{hpt:42}]);
  for(const[a,formula]of formulas)if(ws[a]){ws[a].t='n';ws[a].f=formula;}
  ws['!autofilter']={ref:'A3:'+XLSX.utils.encode_col(fin)+ultima};
  return ws;
 }
 function exportarIntegro(fs,analisis){
  const p=S.p,wb=XLSX.utils.book_new(),hoja=analisis?'ANÁLISIS':('AGUINALDO '+p.ejercicio);
  XLSX.utils.book_append_sheet(wb,hojaIntegro(fs,p,analisis),hoja);wb.__empresaPorHoja={[hoja]:S.empresa};wb.__auditObraIds=centrosDe(fs);
  return dl(wb,'AGUINALDO_'+(analisis?'ANALISIS_':'')+p.ejercicio+'_'+S.empresa+'_'+today()+'.xlsx');
 }
 function exportarComponentesColumnas(fs,analisis){
  const p=S.p,wb=XLSX.utils.book_new(),hoja=analisis?'ANÁLISIS':('AGUINALDO '+p.ejercicio);
  XLSX.utils.book_append_sheet(wb,hojaComponentesColumnas(fs,p,analisis),hoja);
  anexarComponentesExcel(wb,fs);wb.__empresaPorHoja={[hoja]:S.empresa,COMPONENTES:S.empresa};wb.__auditObraIds=centrosDe(fs);
  return dl(wb,'AGUINALDO_'+(analisis?'ANALISIS_':'')+p.ejercicio+'_'+S.empresa+'_'+today()+'.xlsx');
 }

 function anexarComponentesExcel(wb,fs){
  const rows=[['REFERENCIA DEL CÁLCULO ACTUAL · COMPONENTES'],['NO.','TRABAJADOR','COMPONENTE','FUENTE','PERIODICIDAD','BASE PERIODO','DIVISOR','BASE DIARIA','DÍAS COMPUTABLES','DÍAS PACTADOS','CAUSADO','PENDIENTE BRUTO','EXENTO','GRAVADO','ISR DEL MODELO','NETO DEL MODELO','ESTADO']];
  for(const f of fs)for(const[k,c]of Object.entries(f.fila.componentes||{REGISTRADO:f.fila})){const s=c.fuente_salarial,x=c.fiscal;rows.push([f.w.no_trab,fullName(f.w),k==='REGISTRADO'?'Aguinaldo registrado':'Aguinaldo diferencial',s?.fuente||(k==='REGISTRADO'?'Ficha salarial':'Diferencial no determinado'),s?.periodicidad||periodoPago(f.w),s?.monto??'',s?.divisor??'',c.derecho?.salario_base??'',c.derecho?.dias_computables??'',S.p.dias_pactados,c.bruto_causado??'',c.bruto_a_pagar??'',x?.exento??'',x?.gravado??'',x?.isr??'',x?.neto??'',c.estado]);}
  XLSX.utils.book_append_sheet(wb,buildSheet(rows,[ST.title,ST.head,...rows.slice(2).map(()=>ST.cell)],[8,32,24,28,16,16,12,16,14,14,16,16,16,16,16,16,20],[{s:{r:0,c:0},e:{r:0,c:16}}]),'COMPONENTES');
 }
 async function fuenteDiferencial(i){
  const f=S.filas[i];if(!f||!(typeof esVip==='function'&&esVip()))throw Error('Control salarial reservado.');
  const opciones=f.x.opciones_diferencial||[];
  if(!opciones.length)throw Error('No hay control salarial ni diferencial capturado. Registra primero la fuente salarial.');
  modal2('<div class="m-head"><h2>Base habitual del diferencial · #'+esc(f.w.no_trab)+'</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body"><p>Confirma únicamente salario habitual, sin bonos extraordinarios ni retenciones. No se infiere un promedio.</p><label>Fuente<select id="agd-fuente">'+opciones.map((o,i)=>'<option value="'+i+'">'+esc(textoEstado(o.fuente))+(o.semana?' S'+o.semana:'')+' · $'+money(o.monto)+'</option>').join('')+'</select></label><label>Días que representa el importe<input id="agd-divisor" type="number" min="1" max="31" step=".000001" value="'+(f.x.fuente_diferencial?.divisor||'')+'"></label><label>Vigente desde<input id="agd-desde" type="date" value="'+S.p.corte+'"></label><label>Vigente hasta<input id="agd-hasta" type="date" value="'+S.p.ejercicio+'-12-31"></label><label>Referencia del criterio o soporte<input id="agd-ref" placeholder="Contrato, política o captura salarial validada"></label></div><div class="m-foot"><button class="btn" onclick="closeModal2()">Volver</button><button class="btn dark" id="agd-confirmar">Confirmar base salarial</button></div>','lg');
  const turno=S.turno,boton=$('agd-confirmar'),operacion_id=crypto.randomUUID();
  boton.addEventListener('click',async()=>{
   if(boton.disabled)return;const o=opciones[Number($('agd-fuente').value)];
   const j={operacion_id,trabajador_id:f.w.id,ejercicio:S.p.ejercicio,corte:S.p.corte,fuente:o.fuente,fuente_id:o.fuente_id,fuente_huella:o.huella,divisor:Number($('agd-divisor').value),vigente_desde:$('agd-desde').value,vigente_hasta:$('agd-hasta').value,referencia:$('agd-ref').value.trim(),confirmar_habitual:true};
   if(!(j.divisor>0&&j.divisor<=31)||j.referencia.length<5||!j.vigente_desde||!j.vigente_hasta||j.vigente_desde>S.p.corte||j.vigente_hasta<S.p.corte){toast('Revisa divisor, vigencia que cubra el corte y referencia.','err');return;}
   if(!confirm('¿Confirmas que este importe corresponde exclusivamente al diferencial salarial habitual y su unidad documentada?'))return;
   boton.disabled=true;
   try{const r=await sb.rpc('control_aguinaldo',{p_accion:'FUENTE_DIFERENCIAL',p_datos:j});if(r.error)throw r.error;if(!activo(turno))return;closeModal2();await recalcularTrabajador(f.w.id);toast('Fuente salarial guardada y cálculo actualizado.','ok');}
   catch(e){toast(e.message,'err');if(boton.isConnected)boton.disabled=false;}
  });
 }

 /* ---------- Eventos ---------- */
 async function clic(e){
  const paso=e.target.closest('[data-agc-paso]');
  if(paso&&!paso.disabled){S.paso=Number(paso.dataset.agcPaso);pintar();return;}
  const b=e.target.closest('[data-agc-acc]');if(!b||b.disabled)return;
  const acc=b.dataset.agcAcc;
  if(acc==='calcular'){S.entregada=false;return calcular();}
  if(['excel','pago','proyeccion','conciliacion'].includes(acc)){S.entregada=true;$('agc').dataset.captura='';}
  if(acc==='ir'){S.paso=Number(b.dataset.paso);pintar();return;}
  if(acc==='sel-todo'){S.sel=new Set(S.filas.filter(f=>f.puede_revisar).map(f=>f.w.id));S.excluidos=new Set();return pintar();}
  if(acc==='sel-ninguno'){S.excluidos=new Set(S.filas.map(f=>f.w.id));S.sel=new Set();return pintar();}
  if(acc==='incluir-listas'){for(const f of listasFuera()){S.sel.add(f.w.id);S.excluidos.delete(f.w.id);}return pintar();}
  if(acc==='filtro'){S.filtro=FILTROS[b.dataset.filtro]?b.dataset.filtro:'TODAS';S.pagina=0;return pintarLista();}
  if(acc==='ver-pendientes'){S.paso=1;S.filtro='PENDIENTES';S.buscar='';S.pagina=0;return pintar();}
  if(acc==='art174'){
   if(!confirm('El ISR se calculará con el procedimiento opcional del art. 174 del Reglamento de la LISR para todas las personas de esta corrida, también las semanales.\n\nPara no cambiar el método de las semanales, calcula por separado eligiendo la periodicidad en el paso 1. Si no se ha usado antes, confírmalo con contabilidad.\n\n¿Calcular con el art. 174?'))return;
   S.p={...S.p,metodo_isr:'ART174'};S.reutilizar=true;return calcular();
  }
  if(acc==='previos'){await consultarPrevios(true);return;}
  if(acc==='quitar-pagados'){for(const id of S.previos?.pagado?.keys()||[]){S.sel.delete(id);S.excluidos.add(id);}return pintar();}
  if(acc==='abrir-folio'){const id=b.dataset.folio;closeModal();return window.PLATINUM_CONCILIADOR_AGUINALDO.abrirExpediente(id);}
  if(acc==='pagina'){S.pagina=Math.max(0,Number(b.dataset.pagina)||0);return pintarLista();}
  if(acc==='base-diferencial')return fuenteDiferencial(Number(b.dataset.i));
  if(acc==='desglose')return desglose(Number(b.dataset.i));
  if(acc==='continuidad')return C().abrirLote(S.empresa);
  if(acc==='evidencia')return revisarEvidencia(Number(b.dataset.i));
  if(acc==='recalcular-fila')return recalcularTrabajador(S.filas[Number(b.dataset.i)]?.w.id);
  if(acc==='ficha'){
   const f=S.filas[Number(b.dataset.i)];if(!f)return;
   if(typeof openDetail!=='function')throw Error('No cargó la ficha del trabajador.');
   return openDetail(f.w.id,undefined,{seccion:'faltas'});
  }
  if(acc==='excel'){if(!await confirmarAlcance('El Excel para firmas'))return;return excel();}
  if(acc==='analisis')return excelAnalisis();
  if(acc==='pago')return archivoDePago();
  if(acc==='proyeccion')return presupuestoInterno();
  if(acc==='sirocs-todas'){S.pago.sirocs=[...porSiroc(filasProyeccion().filas).filter(x=>x.clave).map(x=>x.clave),'GLOBAL'];return pintar();}
  if(acc==='conciliacion'){if(!window.PLATINUM_CONCILIADOR_AGUINALDO)throw Error('No cargó el conciliador de aguinaldo. Recarga la plataforma.');if(!await confirmarAlcance('El envío a conciliación'))return;
   // Un segundo clic mientras responde el servidor intentaba crear otra vez el mismo expediente.
   const enviar=()=>window.PLATINUM_CONCILIADOR_AGUINALDO.enviar(filasProyeccion({interna:false}));return typeof ocupado==='function'?ocupado(b,enviar,'Enviando…'):enviar();}
 }
 function cambio(e){
  const s=e.target.closest('[data-agc-sel]');
  if(s){const id=s.dataset.agcSel;if(!S.filas.some(f=>f.w.id===id&&f.puede_revisar))return;if(s.checked){S.sel.add(id);S.excluidos.delete(id);}else{S.sel.delete(id);S.excluidos.add(id);}
   $('agc-resumen').innerHTML=resumenPersonal();$('agc-filtros').innerHTML=botonesFiltro();return;}
  // Paso 4: exhibiciones y fechas de pago. Al pasar a dos partes, la segunda se propone el viernes siguiente.
  if(e.target.name==='agc-siroc-proy'){S.pago.sirocs=[...$('agc').querySelectorAll('input[name="agc-siroc-proy"]')].filter(x=>x.checked).map(x=>x.value);pintar();return;}
  if(e.target.name==='agc-partes'){S.pago.partes=Number(e.target.value)===2?2:1;if(S.pago.partes===2&&!(ISO.test(S.pago.fecha2||'')&&S.pago.fecha2>S.pago.fecha1))S.pago.fecha2=ISO.test(S.pago.fecha1||'')?segundaFecha(S.pago.fecha1):'';pintar();return;}
  if(e.target.id==='agc-pago1'||e.target.id==='agc-pago2'){const k=e.target.id==='agc-pago1'?'fecha1':'fecha2',previa=S.pago.fecha1;S.pago[k]=e.target.value;
   if(k==='fecha1'&&ISO.test(previa)&&ISO.test(S.pago.fecha2||'')&&S.pago.fecha2===segundaFecha(previa)&&ISO.test(e.target.value))S.pago.fecha2=segundaFecha(e.target.value);pintar();return;}
  if(S.paso===0&&e.target.id==='agc-fecha_destino')actualizarReferencia();
  if(S.paso===0&&e.target.id?.startsWith('agc-')){
   S.abortLectura?.abort();S.turno=++SECUENCIA;S.parametrosCambiaron=true;
   $('agc').querySelectorAll('[data-agc-paso]').forEach(b=>{if(Number(b.dataset.agcPaso)>0)b.disabled=true;});
  }
  // El ejercicio mueve su rango y su corte: con el corte de otro año el cálculo se rechaza.
  if(e.target.id==='agc-ejercicio'){const p=leerCrudo(),ej=p.ejercicio;if(Number.isInteger(ej)&&ej>=2020&&ej<=2100&&p.corte.slice(0,4)!==String(ej)){const hoy=today();S.p={...p,desde:`${ej}-01-01`,hasta:hoy.slice(0,4)===String(ej)?hoy:`${ej}-12-31`,corte:`${ej}-12-31`};pintar();return;}}
  // El centro cambia las cuadrillas y la fecha destino su periodo: se repinta conservando lo capturado.
  if(e.target.id==='agc-centro'||e.target.id==='agc-fecha_destino'){S.p={...leerCrudo(),...(e.target.id==='agc-centro'?{cuadrilla:'',siroc:''}:{})};pintar();}
 }
 // Lectura común de fuentes: la ficha (faltas históricas) y el finiquito usan las mismas reglas.
 function antesCerrar(overlay){if(!S||overlay&&!overlay.querySelector('#agc'))return true;S.abortLectura?.abort();S.turno=++SECUENCIA;return true;}
 window.PLATINUM_AGUINALDO_UI=Object.freeze({abrir,antesCerrar,recalcularTrabajador,fuentes:Object.freeze({eventosDe,ausenciasDe,evidenciasDe,coberturaDe,coberturaPersona,cantidadFaltas}),_pruebas:{leerCicloPorLotes,llamarCiclo,tamanoLote,LOTE_CICLO,hojaComponentesColumnas,hojaIntegro,importesIntegroDe,vistaIntegro,baseIntegroTexto,excel,calcularPersona,vistaContinuidad,coberturaPersona,excelAnalisis,vistaExencion,evidenciasDe,ausenciasDe,cantidadFaltas,destinoDe,coberturaDe,filasProyeccion,libroProyeccion,hojaComparativoIsr,comparativoIsr,partesDe,mitades,viernesDesde,fechaPagoSugerida,segundaFecha,listasFuera,pendientesCorrida,consultarPrevios,archivoDePago,isr96De,importesDe,importesInternosDe,armarProyeccion,porSiroc,nominasProyeccion,seleccionadas,listasSeleccionadas,clasificar,estado:()=>S}});
})();
