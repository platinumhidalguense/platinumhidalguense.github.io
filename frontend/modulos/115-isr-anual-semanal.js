/* Ajuste anual de ISR en la última nómina semanal del año (LISR art. 97), 2026-12-29.
   La lleva sólo quien viene en el «Desglose de ISR» Anual de NOI que se importa aquí; los demás conservan la retención normal de la semana o
   llevan el ajuste del mes (módulo 117), que se guarda y se aplica igual que éste.
   De NOI se toman los acumulados del año (gravable, subsidio aplicado e ISR retenido). El impuesto se calcula con la tarifa anual oficial y con lo
   que la persona gana en esa nómina: si después se capturan faltas, el ajuste se recalcula solo. No cambia salarios, recibos ni pagos.
   Si NOI hizo la cuenta con otra tarifa anual (la del año anterior), se avisa y se aplica la oficial: nunca se retiene con una tarifa vencida. */
const ISRA_NOMBRE='Ajuste anual de ISR semanal';
/* Impuesto del año menos lo ya retenido; la misma cuenta que hace el servidor. e: acumulados sin esta nómina; actual: gravable de esta nómina. */
function isrACalcular(e,actual,fechaPago){
  if(isrMEs(e))return isrMCalcular(e,actual,fechaPago);
  const r=redondearCentavos,previo=isrQNumero(e.gravable_acumulado,'gravable acumulado del año'),act=isrQNumero(actual,'gravable de la nómina'),local=isrQNumero(e.impuesto_local??0,'impuesto local'),
    subsidio=isrQNumero(e.subsidio_acumulado,'subsidio aplicado en el año'),retenido=isrQNumero(e.isr_acumulado,'ISR retenido en el año');
  if(local>r((previo+act)*.05))throw Error('Revisa el impuesto local acumulado: no es válido.');
  const base=r(previo+act-local),t=isrQImpuesto(base,FISC(fechaPago,true).tarifa_anual,e.criterio_limite_inferior||'TARIFA_SAT','anual'),anual=Math.max(0,t.impuesto-subsidio),raw=anual-retenido;
  return {base_anual:base,limite_inferior:t.limite,cuota_fija:t.cuota,tasa:t.tasa,isr_anual:isrQCentavos(anual),isr_acumulado:retenido,subsidio_anual:subsidio,isr_periodo:isrQCentavos(Math.max(0,raw)),saldo_favor:isrQCentavos(Math.max(0,-raw))};
}
/* Periodo semanal de una persona, si puede ser el último que se paga en el año. Cuál es el último lo dice el servidor. */
function isrAPeriodo(w,sem){
  if(periodoPago(w)==='QUINCENAL')return null;
  let c=null;try{c=calendarioNominaDe(w,sem);}catch(e){return null;}
  return c?.fecha_pago?.slice(5,7)==='12'&&c.fecha_pago.slice(8)>='22'?c:null;
}
/* Los ajustes de ISR de una nómina: el de la quincena; en la última semana del año, el anual semanal, y en las del año siguiente, lo que se
   compensa del saldo a favor que dejó. */
async function isrAplicarAjustes(modelo,op={}){
  if(modelo.filas.some(f=>!f.fin&&f.w.periodo_pago==='QUINCENAL'))modelo=await isrQAplicarModelo(modelo,op);
  modelo=await isrSAplicarModelo(await isrAAplicarModelo(modelo,op),op);return op.vista?isrMRevisarCambios(modelo):modelo;
}
async function isrALeer(obra_id,ejercicio){
  const {data,error}=await sb.rpc('control_isr_anual_semanal',{p_accion:'LEER',p_datos:{obra_id,ejercicio}});
  if(error||!Array.isArray(data?.filas))throw Error('No se pudo comprobar el ajuste anual de ISR: '+(error?.message||'respuesta incompleta'));
  return data;
}
/* Gravable e ISR normal de la nómina con lo que de verdad se le paga. completo: su sueldo sin ausencias; pagado: el sueldo menos ausencias. */
function isrABase(w,c,completo,pagado){
  const r=redondearCentavos,op={faltas:0,dias:c.dias,fecha:c.fecha_pago,...(c.parametros?{parametros:c.parametros}:{})},N=nominaSemanal(w,op),menos=r(completo-pagado),notas=[];
  if(Math.abs(menos)<=.005)return {gravable:N.bruto,isr_ordinario:N.isr,notas};
  if(!(pagado>0))return {gravable:0,isr_ordinario:0,sin_pago:true,notas:['no cobra esta nómina: no hay de dónde hacer el ajuste']};
  if(menos>0)for(let n=1;n<=c.dias;n++)for(let k=n;k>=0;k--){
    const F=nominaSemanal(w,{...op,faltas:k,incapacidadIMSS:n-k});
    if(Math.abs(F.neto-pagado)<=.02||Math.abs(r(N.neto-F.neto)-menos)<=.02)return {gravable:F.bruto,isr_ordinario:F.isr,ausencias:true,dias:{faltas:k,incapacidadIMSS:n-k},notas};
  }
  // Descuento o percepción que no equivale a días completos: gravable que deja exactamente ese neto.
  const f=FISC(c.fecha_pago),imss=N.sd>0?N.obrDia/N.sd:0,isrDe=b=>isrOrdinarioSemanal(b,c.dias,f,{sinSubsidio:c.parametros?.subsidio==='NO',diasMes:perfilNominaSemanal(w,c.fecha_pago).dias_mes}).isr;
  let lo=0,hi=N.bruto+Math.max(0,-menos)*2;for(let i=0;i<60;i++){const m=(lo+hi)/2;if(m*(1-imss)-isrDe(m)>pagado)hi=m;else lo=m;}
  notas.push(`${menos>0?'descuento':'percepción'} de $${money(Math.abs(menos))} que no corresponde a días completos: gravable según lo pagado`);
  return {gravable:r(hi),isr_ordinario:isrDe(r(hi)),ausencias:true,notas};
}
/* Gravable de esa nómina con el salario que la persona tenía entonces y las ausencias capturadas hoy. La captura puede traer el importe de hoy
   o el de entonces; si no equivale a días completos con ninguno, vale el gravable que deja ese neto, como en isrABase. */
function isrAGravableDeEntonces(f,c,sem,sd){
  const r=redondearCentavos,w={...f.w,sd,sdi:r(Number(f.w.sdi)*sd/Number(f.w.sd))},op={faltas:0,dias:c.dias,fecha:c.fecha_pago,...(c.parametros?{parametros:c.parametros}:{})},N=nominaSemanal(w,op),completo=sueldoDelPeriodo(f.w,sem),pagado=r(f.sueldo-f.incidencias),menos=r(completo-pagado),hoy=isrABase(f.w,c,completo,pagado);
  if(hoy.sin_pago)return {gravable:0,ausencias:true};
  if(!hoy.ausencias)return {gravable:N.bruto};
  if(hoy.dias)return {gravable:nominaSemanal(w,{...op,...hoy.dias}).bruto,ausencias:true};
  for(const t of [N.neto,completo]){const b=isrABase(w,c,t,r(t-menos));if(b.dias)return {gravable:b.gravable,ausencias:true};}
  return {gravable:isrABase(w,c,N.neto,r(N.neto-menos)).gravable,ausencias:true};
}
/* Cambia el ISR normal que ya trae el sueldo por el del ajuste anual. s: renglón guardado (o la propuesta de un archivo). */
function isrAAplicarFila(f,s,c,sem){
  const r=redondearCentavos,b=isrABase(f.w,c,sueldoDelPeriodo(f.w,sem),r(f.sueldo-f.incidencias)),mes=isrMEs(s.entradas),comun={metodo:mes?'MES_SEMANAL':'ANUAL_SEMANAL',desde:c.desde,hasta:c.hasta,fecha_pago:c.fecha_pago,fuente_id:s.id??null,revision:s.revision??null,archivo_nombre:s.archivo_nombre??null,...(mes?{origen:s.entradas.origen}:{}),sueldo_sin_ajuste:f.sueldo,neto_sin_ajuste:f.neto};
  if(b.sin_pago)return {...f,isr_anual:{...comun,sin_pago:true,gravable_actual:0,isr_periodo:0,isr_ordinario:0,delta_isr:0,notas:b.notas}};
  const a=isrACalcular(s.entradas,b.gravable,c.fecha_pago),delta=r(a.isr_periodo-b.isr_ordinario),sueldo=r(f.sueldo-delta),notas=[...b.notas];
  if(r(sueldo-f.incidencias)<0)throw Error(`el ajuste ${mes?'del mes':'anual'} le retiene $${money(a.isr_periodo)} y en esta nómina no le alcanza: quítale el ajuste ${mes?'del mes':'anual'} o revísalo con contabilidad`);
  if(a.saldo_favor>0)notas.push(`ya se le retuvo de más en el año: ISR de esta nómina $0.00 y saldo a favor de $${money(a.saldo_favor)}, por compensar en las siguientes nóminas`);
  if(a.retenido_de_mas>0)notas.push(`en diciembre ya se le retuvieron $${money(a.retenido_de_mas)} de más: ISR de esta nómina $0.00`);
  if(s.id&&!(mes&&s.entradas.origen!=='NOI')&&Math.abs(r(s.entradas.gravable_total-s.entradas.gravable_acumulado)-b.gravable)>.005)notas.push('lo que gana en esta nómina cambió después de importar el archivo: si NOI ya traía ese cambio (por ejemplo, una falta), impórtalo otra vez');
  if(s.entradas.tabla_noi)notas.push(`NOI le calculó $${money(Math.max(0,s.entradas.isr_noi_raw))} con otra tarifa anual: corrígela en NOI antes de timbrar`);
  if(Number(s.entradas.sd)!==Number(f.w.sd))notas.push(`su salario diario cambió después de ${mes?'guardar el ajuste':'importarlo'} ($${money(s.entradas.sd)} ${mes?'entonces':'en el archivo'})`);
  return proyRepartirRetenciones({...f,sueldo,costo:r(Math.max(0,sueldo-f.incidencias)),neto:r(Math.max(0,sueldo+f.prevision-f.incidencias-f.creditos-f.otras)),
    isr_anual:{...comun,...a,gravable_actual:b.gravable,isr_ordinario:b.isr_ordinario,delta_isr:delta,...(b.ausencias?{ausencias:true}:{}),notas}});
}
/* Ajuste anual importado otra vez cuando esa nómina ya tenía fotografía: si con lo que ésta trae el ISR de la nómina sale igual, su renglón se
   puede conservar (el salario pudo subir después) y sólo cambia la referencia al ajuste vigente. Si no, nada. */
function isrAConservable(p,n){
  const a=p?.isr_anual,b=n?.isr_anual;if(!a?.fuente_id||!b?.fuente_id||isrMEs(a)||isrMEs(b)||a.sin_pago||b.sin_pago)return null;
  const z=['NOI_SUPERIOR_ANTERIOR','TARIFA_SAT'].map(criterio_limite_inferior=>isrACalcular({gravable_acumulado:redondearCentavos(b.base_anual-b.gravable_actual),subsidio_acumulado:b.subsidio_anual,isr_acumulado:b.isr_acumulado,criterio_limite_inferior},a.gravable_actual,a.fecha_pago)).find(z=>z.isr_periodo===a.isr_periodo);
  return z?{...a,...z,fuente_id:b.fuente_id,revision:b.revision,archivo_nombre:b.archivo_nombre,notas:z.saldo_favor>0?[`ya se le retuvo de más en el año: ISR de esta nómina $0.00 y saldo a favor de $${money(z.saldo_favor)}, por compensar en las siguientes nóminas`]:[]}:null;
}
/* Aplica al modelo los ajustes guardados. Sin op.reunir se detiene y nombra a quien no se pudo calcular: nunca sale un archivo con el ISR normal
   de quien lleva el anual. op.vista deja en el modelo el periodo, para el aviso de la proyección. */
async function isrAAplicarModelo(modelo,op={}){
  const semF=w=>modelo.semDe?.(w)||modelo.sem,grupos=new Map();
  for(const f of modelo.filas){const c=f.fin?null:isrAPeriodo(f.w,semF(f.w)),k=c&&f.w.obra_id+'|'+c.fecha_pago.slice(0,4);if(c&&!grupos.has(k))grupos.set(k,{obra:f.w.obra_id,anio:Number(c.fecha_pago.slice(0,4))});}
  if(!grupos.size)return modelo;
  await Promise.all([...grupos.values()].map(async g=>{g.data=await isrALeer(g.obra,g.anio);}));
  const pendientes=[];let ultimo=null;
  const filas=modelo.filas.map(f=>{
    const c=f.fin?null:isrAPeriodo(f.w,semF(f.w)),d=c&&grupos.get(f.w.obra_id+'|'+c.fecha_pago.slice(0,4)).data;
    // Con días propios la última del año es la del mismo número; el ajuste se guarda con las fechas del centro.
    const suyo=c&&periodoPropioDe(f.w,semF(f.w));
    if(!d?.ultima||(suyo?Number(suyo.semana)!==Number(d.ultima.semana):d.ultima.desde!==c.desde||d.ultima.hasta!==c.hasta))return f;
    ultimo=ultimo||{desde:d.ultima.desde,hasta:d.ultima.hasta};const s=d.filas.find(x=>x.trabajador_id===f.w.id);if(!s||f.ingreso_por_confirmar)return f;
    try{
      if(s.vigente!==true)throw Error(`su ajuste ${isrMEs(s.entradas)?'del mes se guardó':'anual se importó'} para la nómina del ${isrQFecha(s.desde)} al ${isrQFecha(s.hasta)} y ahora la última del año es otra: ${isrMEs(s.entradas)?'calcúlalo':'impórtalo'} otra vez o quítalo`);
      return isrAAplicarFila(f,s,c,semF(f.w));
    }catch(e){pendientes.push({id:f.w.id,quien:`#${f.w.no_trab} ${fullName(f.w)}`,motivo:e.message.replace(/\.$/,''),anual:true,desde:c.desde});return f;}
  });
  if(pendientes.length&&!op.reunir)throw Error(`Falta resolver el ajuste de ISR de ${pendientes.map(p=>`${p.quien} (${p.motivo})`).join('; ')}. Revísalo en «${ISRA_NOMBRE}».`);
  const previos=modelo.isr_pendientes||[];
  return {...modelo,filas,items:filas.flatMap(f=>f.items),costo:redondearCentavos(filas.reduce((n,f)=>n+f.costo,0)),neto:redondearCentavos(filas.reduce((n,f)=>n+f.neto,0)),
    ...(previos.length||pendientes.length?{isr_pendientes:[...previos,...pendientes]}:{}),...(op.vista&&ultimo?{isr_anual_periodo:ultimo}:{})};
}

/* ---------- Avisos en la proyección y hoja del Excel ---------- */
function isrABoton(texto){return `<button type="button" class="btn" style="padding:3px 9px" onclick="isrADesdeProyeccion()">${texto}</button>`;}
function isrADesdeProyeccion(){
  let ctx=null;try{ctx={semana:Number(pySemanaSel('py')),periodo:$('py-periodo').value,desde:$('py-d1').value,hasta:$('py-d2').value};}catch(e){}
  return openISRAnualSemanal(ctx);
}
function isrAVistaPendientes(m){
  const xs=(m.isr_pendientes||[]).filter(p=>p.anual);if(!xs.length)return '';
  return `<div class="fhint" data-isra-pendientes style="margin-top:10px;border:1px solid var(--red);border-radius:8px;padding:10px 12px;color:var(--txt)"><b style="color:var(--red)">Falta resolver el ajuste de ISR de ${xs.length} persona${xs.length===1?'':'s'}</b><p style="margin:4px 0">No se puede generar el archivo hasta corregirlo.</p><ul style="margin:4px 0 8px 18px">${xs.map(p=>`<li>${esc(p.quien)}: ${esc(p.motivo)}</li>`).join('')}</ul>${isrABoton('Revisar el ajuste')}</div>`;
}
function isrAVistaResumen(m){
  const xs=m.filas.filter(f=>f.isr_anual&&!isrMEs(f.isr_anual)),r=redondearCentavos,suma=k=>r(xs.reduce((n,f)=>n+f.isr_anual[k],0));
  if(!xs.length)return m.isr_anual_periodo&&!m.filas.some(f=>f.isr_anual)&&puedeEditarTrabajador()?`<div class="fhint" data-isra-sin style="margin-top:10px;border:1px solid var(--border);border-radius:8px;padding:10px 12px;color:var(--txt)">Es la última nómina semanal del año. Si NOI le hace el ajuste anual de ISR a alguien, importa su «Desglose de ISR» Anual; mientras tanto todos llevan la retención normal. ${isrABoton('Importar el ajuste anual')}</div>`:'';
  const extra=xs.filter(f=>f.aguinaldo?.isr||f.jornada?.isr),notas=xs.filter(f=>f.isr_anual.notas?.length),tabla=notas.some(f=>f.isr_anual.notas.some(n=>n.startsWith('NOI le calculó')));
  return `<div class="fhint" data-isra-resumen style="margin-top:10px;border:1px solid var(--border);border-radius:8px;padding:10px 12px;color:var(--txt)"><b>Ajuste anual de ISR · ${xs.length} persona${xs.length===1?'':'s'}: $${money(suma('isr_periodo'))}</b>. Con la retención normal eran $${money(suma('isr_ordinario'))}; ${suma('delta_isr')<0?'el neto sube':'el neto baja'} $${money(Math.abs(suma('delta_isr')))} en total. ${isrABoton('Ver por persona')}
    ${tabla?'<div style="margin-top:8px;color:var(--amber)"><b>NOI hizo este ajuste con otra tarifa anual.</b> Estos importes usan la oficial; corrige la tabla en NOI antes de timbrar para que el recibo diga lo mismo.</div>':''}
    ${notas.length?`<ul style="margin:4px 0 0 18px">${notas.map(f=>[f,f.isr_anual.notas.filter(n=>!n.startsWith('NOI le calculó'))]).filter(([,n])=>n.length).map(([f,n])=>`<li>#${esc(f.w.no_trab)} ${esc(fullName(f.w))}: ${esc(n.join('; '))}</li>`).join('')}</ul>`:''}
    ${extra.length?`<div style="margin-top:8px;color:var(--amber)">${esc(extra.map(f=>'#'+f.w.no_trab).join(', '))}: su aguinaldo u horas extra llevan ISR aparte. Confirma con contabilidad que NOI no lo haya incluido ya en el gravable del año.</div>`:''}</div>`;
}
function isrAHoja(modelo){
  const filas=modelo.filas.filter(f=>f.isr_anual&&!isrMEs(f.isr_anual)),rows=[['AJUSTE ANUAL DE ISR · ÚLTIMA NÓMINA SEMANAL DEL AÑO'],['NO.','TRABAJADOR','PERIODO','GRAVABLE DEL AÑO','SUBSIDIO APLICADO EN EL AÑO','ISR DEL AÑO','ISR YA RETENIDO','ISR DE ESTA NÓMINA','ISR NORMAL','DIFERENCIA ISR','NETO SIN AJUSTE','NETO A PAGAR','NOTAS']];
  for(const f of filas){const a=f.isr_anual;rows.push([f.w.no_trab,fullName(f.w),a.desde+' / '+a.hasta,a.base_anual??'',a.subsidio_anual==null?'':redondearCentavos(a.subsidio_anual),a.isr_anual??'',a.isr_acumulado??'',a.isr_periodo,a.isr_ordinario,a.delta_isr,a.neto_sin_ajuste??'',f.neto,(a.notas||[]).join('; ')]);}
  return filas.length?buildSheet(rows,[ST.title,ST.head,...filas.map(()=>[ST.cellC,ST.cell,ST.cell,...Array(9).fill(ST.money),ST.cell])],[8,38,26,...Array(9).fill(18),60],[{s:{r:0,c:0},e:{r:0,c:12}}]):null;
}

/* ---------- Pantalla ---------- */
async function openISRAnualSemanal(volver){
  if(!OBRA)return;
  modal(ctrlNav('🧮 '+ISRA_NOMBRE)+`<div class="m-body">${volver?.semana?'<p><button type="button" class="btn" onclick="openProyeccion(window._ISRA?.volver)">← Volver a la proyección</button></p>':''}
    <p style="margin-bottom:12px">En la última nómina semanal del año se compara el impuesto de todo el año con lo ya retenido, sólo a las personas que vienen en el «Desglose de ISR» <b>Anual</b> de NOI. A quien no trabajó el año completo le toca el <b>ajuste del mes</b> de diciembre, que puedes calcular aquí. Los demás llevan su retención normal.</p>
    ${puedeEditarTrabajador()?'<div class="grid"><div><label for="ia-file">Importar «Desglose de ISR» de NOI (Anual o Ajustado)</label><input type="file" id="ia-file" accept=".xls,.xlsx,.pdf" onchange="isrALeerArchivo()"><div class="fhint">En Excel, o en PDF si es el «Ajustado» de una sola persona.</div></div></div>':''}<div id="ia-out"></div></div>`,'lg');
  window._ISRA={obra:OBRA.id,volver:volver?.semana?volver:null};await isrACargar();
}
function isrAEjercicio(hoy){const a=Number(hoy.slice(0,4));return hoy.slice(5)<'07-01'?a-1:a;}
/* Última nómina del año del centro con sus sueldos de hoy, antes del ajuste: las mismas personas e importes que la proyección. */
async function isrAPreparar(st){
  const data=await isrALeer(st.obra,isrAEjercicio(today()));if(!data.ultima)return {data};
  if(!await pyDatosFrescos()||OBRA?.id!==st.obra)throw Error('No se pudieron leer los datos actuales del centro. Vuelve a abrir esta ventana.');
  const u=data.ultima,sem='S'+u.semana,{act}=pyCandidatos(u.desde,u.hasta,'SEMANAL'),sin_calcular=[];
  try{return {data,modelo:{...proyModelo(act,[],sem,[]),sin_calcular}};}catch(e){}
  // Lo que impide calcular a una persona (una falta guardada con otro salario) no detiene a las demás.
  const listas=act.filter(w=>{try{proyModelo([w],[],sem,[]);return true;}catch(e){sin_calcular.push({w,motivo:e.message.replace(/\.$/,'')});return false;}});
  return {data,modelo:{...proyModelo(listas,[],sem,[]),sin_calcular}};
}
async function isrACargar(){
  const st=window._ISRA;if(!st||OBRA?.id!==st.obra||!$('ia-out'))return;
  delete st.propuesta;delete st.mes;const turno=st.turno=(st.turno||0)+1;$('ia-out').innerHTML='<div class="empty"><span class="spin"></span> Calculando…</div>';
  try{
    const [p,d]=await Promise.all([isrAPreparar(st).catch(error=>({error})),isrSLeerPantalla(st.obra,isrAEjercicio(today())).catch(error=>({error}))]),saldos=d.error?`<p class="fhint" style="color:var(--amber)">${esc(textoError(d.error))}</p>`:isrSVistaSaldos(d),m=p.modelo?isrSNotasFotografia(await isrMRevisarCambios(await isrAAplicarModelo(p.modelo,{reunir:true})),d):null;
    if(OBRA?.id!==st.obra||window._ISRA!==st||st.turno!==turno||!$('ia-out'))return;
    if(p.error){$('ia-out').innerHTML=`<p style="color:var(--red);margin-top:12px">${esc(textoError(p.error))}</p>`+saldos;return;}
    st.data=p.data;st.modelo=p.modelo;$('ia-out').innerHTML=isrATabla(p.data,m)+saldos;
  }catch(e){if(window._ISRA===st&&st.turno===turno&&$('ia-out'))$('ia-out').textContent=textoError(e);}
}
function isrATitulo(u){return `Nómina del ${isrQFecha(u.desde)} al ${isrQFecha(u.hasta)} · pago ${isrQFecha(u.fecha_pago)}${u.numero_noi?' · NOI '+u.numero_noi:''}`;}
function isrATabla(data,m){
  if(!data.ultima)return `<div class="empty">Este centro no tiene en su calendario la última nómina semanal de ${esc(data.ejercicio)}. Agrégala en Calendario NOI.</div>`;
  const sinCalcular=m.sin_calcular||[],todos=m.filas.length+sinCalcular.length;if(!todos)return '<div class="empty">Sin personal semanal en esa nómina.</div>';
  const editar=puedeEditarTrabajador(),r=redondearCentavos,pend=new Map((m.isr_pendientes||[]).map(p=>[p.id,p.motivo])),con=new Map(data.filas.map(x=>[x.trabajador_id,isrMEs(x.entradas)?'Del mes':'Anual'])),anuales=[...con.values()].filter(x=>x==='Anual').length,mes=con.size-anuales,tot={isr_periodo:0,isr_ordinario:0,delta_isr:0};
  const quitar=id=>editar?` <button type="button" class="btn" style="padding:3px 9px" onclick="isrAQuitar(this,${argJs(id)})">Quitar</button>`:'';
  const filas=[...m.filas].sort((x,y)=>Number(con.has(y.w.id))-Number(con.has(x.w.id))||(x.w.no_trab||9e9)-(y.w.no_trab||9e9)).map(f=>{
    const a=f.isr_anual,quien=`<td>${esc(f.w.no_trab)}</td><td>${esc(fullName(f.w))}</td>`;
    if(pend.has(f.w.id))return `<tr>${quien}<td>${con.get(f.w.id)||'Sí'}${quitar(f.w.id)}</td><td colspan="8" style="color:var(--red)">${esc(pend.get(f.w.id))}</td><td>$${money(f.neto)}</td><td></td></tr>`;
    if(!a)return `<tr>${quien}<td>No</td><td colspan="8" style="color:var(--mut)">Retención normal</td><td>$${money(f.neto)}</td><td></td></tr>`;
    for(const k in tot)tot[k]=r(tot[k]+a[k]);
    const n=v=>v==null?'—':'$'+money(v);
    return `<tr>${quien}<td>${isrMEs(a)?'Del mes':'Anual'}${quitar(f.w.id)}</td><td>${n(isrMEs(a)?a.base_mes:a.base_anual)}</td><td>${n(isrMEs(a)?a.isr_mes:a.isr_anual)}</td><td>${n(a.isr_acumulado)}</td><td><b>${n(a.isr_periodo)}</b></td><td>${n(a.isr_ordinario)}</td><td>${n(a.delta_isr)}</td><td></td><td>${n(a.neto_sin_ajuste)}</td><td><b>${n(f.neto)}</b></td><td style="white-space:normal;min-width:260px">${esc((a.notas||[]).join('; '))}</td></tr>`;
  });
  for(const {w,motivo} of sinCalcular)filas.push(`<tr><td>${esc(w.no_trab)}</td><td>${esc(fullName(w))}</td><td>${con.has(w.id)?con.get(w.id)+quitar(w.id):'No'}</td><td colspan="8" style="color:var(--red);white-space:normal">${esc(motivo)}</td><td>—</td><td></td></tr>`);
  return `<p style="margin-top:12px"><b>${esc(isrATitulo(data.ultima))}</b> · ${con.size?`${anuales} de ${todos} con ajuste anual${mes?` y ${mes} con ajuste del mes`:''}`:`${todos} personas, ninguna con ajuste anual todavía`}</p>`
    +isrATablaHtml([...filas,...(con.size?[`<tr><td></td><td><b>Total</b></td><td colspan="4"></td><td><b>$${money(tot.isr_periodo)}</b></td><td>$${money(tot.isr_ordinario)}</td><td>$${money(tot.delta_isr)}</td><td colspan="2"></td><td><b>$${money(m.neto)}</b></td><td></td></tr>`]:[])])
    +'<p class="fhint">El neto ya incluye faltas, créditos y previsión de esa nómina. Si capturas aquí una falta que NOI no traía al generar el archivo, el ajuste se recalcula solo; si ya la traía, importa el archivo otra vez. Al terminar, genera otra vez la proyección.</p>'
    +isrMVistaOpcion(data,m);
}
function isrATablaHtml(filas){return ctrlTabla(['No.','Trabajador','Ajuste','Gravable del año o del mes','ISR del año o del mes','Ya retenido','ISR de esta nómina','ISR normal','Diferencia','','Neto sin ajuste','Neto a pagar','Notas'],filas,'Ninguna persona se puede guardar.');}
async function isrAQuitar(btn,id){
  const st=window._ISRA,f=[...(st?.modelo?.filas||[]),...(st?.modelo?.sin_calcular||[])].find(x=>x.w.id===id);if(!f||OBRA?.id!==st.obra)return;
  const mes=isrMEs(st.data.filas.find(x=>x.trabajador_id===id)?.entradas),cual=mes?'del mes':'anual';
  if(!confirm(`¿Quitar el ajuste ${cual} de #${f.w.no_trab} ${fullName(f.w)}? Llevará la retención normal de la semana.`))return;
  return unaVez(btn,async()=>{
    const {error}=await sb.rpc('control_isr_anual_semanal',{p_accion:'QUITAR',p_datos:{obra_id:st.obra,ejercicio:st.data.ejercicio,trabajador_id:id,confirmado:true}});if(error)throw error;
    toast(`#${f.w.no_trab}: sin ajuste ${cual}.`,'ok');await isrACargar();
  });
}

/* ---------- Importación ---------- */
/* «Desglose de ISR» Anual: 3 gravable del año con esta nómina, 4 impuesto local, 9 límite inferior, 11 porcentaje, 13 cuota fija, 19 subsidio
   aplicado, 23 ISR retenido y 24 ISR del periodo. */
function isrALeerLibro(wb){
  const solo=isrMLeerIndividual(wb.SheetNames.map(n=>isrMCeldas(wb.Sheets[n]))),out=[];if(solo)return solo;
  for(const nombre of wb.SheetNames){
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[nombre],{header:1,defval:''}),linea=t=>String(rows.find(x=>isrQNormalizar(x[0]).startsWith(t))?.[0]||''),tipo=isrQNormalizar(linea('TIPODECALCULODEISR')).replace('TIPODECALCULODEISR','');
    if(!tipo)continue;
    if(!['ANUAL','AJUSTADO'].includes(tipo))throw Error('Este desglose es de cálculo «'+tipo.toLowerCase()+'». En NOI genera el «Desglose de ISR» con tipo de cálculo Anual o, para quien no lleva el anual, Ajustado.');
    const fechas=isrQFechasNOI(linea('PERIODODEPAGO'));if(fechas.length!==2)throw Error('El desglose no dice de qué nómina es.');
    let q=null;try{q=isrQQuincena(fechas[0],fechas[1]);}catch(e){}
    if(q)throw Error('Este desglose es de una quincena: impórtalo en «ISR mensual quincenal».');
    if(tipo==='AJUSTADO'){out.push(isrMLeerHoja(rows,fechas));continue;}
    const h=rows.findIndex(x=>isrQNormalizar(x[0])==='TRABAJADOR'&&isrQNormalizar(x[3]).startsWith('GRAVABLEACUMULADO')&&/^LIMITEINFERIOR/.test(isrQNormalizar(x[9]))&&/^CUOTAFIJA/.test(isrQNormalizar(x[13]))&&/SUBSIDIOEMPLEOAPLICADO/.test(isrQNormalizar(x[19]))&&/^ISRACUMULADO/.test(isrQNormalizar(x[23]))&&/^ISRDELPERIODO/.test(isrQNormalizar(x[24])));
    if(h<0)throw Error('No se encontraron las columnas del desglose anual.');
    const m=linea('FACTORANUAL').match(/:\s*([\d.]+)\s*$/);if(!m||Number(m[1])!==1)throw Error('El archivo usa otro factor anual ('+(m?.[1]||'sin dato')+'). Debe revisarse antes de aplicar el ajuste.');
    const filas=[];
    for(let i=h+1;i<rows.length;i++){
      const x=rows[i],n=(c,t)=>isrQNumero(x[c],t+' en la fila '+(i+1));if(!/^\d+$/.test(String(x[0]).trim()))continue; // totales y leyendas al pie
      if(x[24]===''||!Number.isFinite(Number(x[24])))throw Error('Falta o es inválido el ISR del periodo en la fila '+(i+1)+'.');
      filas.push({fila:i+1,no_trab:Number(x[0]),nombre:String(x[1]).trim(),sd:n(2,'el salario diario'),gravable_total:redondearCentavos(n(3,'el gravable acumulado')),impuesto_local:n(4,'el impuesto local'),subsidio_acumulado:n(19,'el subsidio aplicado'),isr_acumulado:n(23,'el ISR acumulado'),isr_noi_raw:Number(x[24]),
        tabla:{limite:n(9,'el límite inferior'),tasa:n(11,'el porcentaje'),cuota:n(13,'la cuota fija')}});
    }
    if(!filas.length)throw Error('El desglose no trae trabajadores.');
    if(new Set(filas.map(f=>f.no_trab)).size!==filas.length)throw Error('El desglose trae trabajadores repetidos.');
    out.push({desde:fechas[0],hasta:fechas[1],filas});
  }
  if(!out.length)throw Error('El archivo no es un «Desglose de ISR» de NOI.');
  if(out.length>1)throw Error('El archivo trae más de un desglose. Impórtalos por separado.');
  return out[0];
}
/* ISR del periodo con la tarifa que trae el propio renglón: si reproduce el de NOI, la diferencia es la tarifa y no los datos. */
function isrACuentaNOI(x){return isrQCentavos(Math.max(0,Math.max(0,x.tabla.cuota+(x.gravable_total-x.impuesto_local-x.tabla.limite)*x.tabla.tasa-x.subsidio_acumulado)-x.isr_acumulado));}
function isrAProponer(d,data,modelo){
  const u=data.ultima,r=redondearCentavos,filas=[],omitidas=[],vienen=new Set();
  if(!u)throw Error(`Este centro no tiene en su calendario la última nómina semanal de ${data.ejercicio}.`);
  const oficial=FISC(u.fecha_pago,true).tarifa_anual,sem='S'+u.semana;
  // Quien lleva días propios en esta nómina (Parámetros de nómina) viene en el desglose de su grupo, con sus fechas.
  const suya=c=>!!c&&d.desde===c.desde&&d.hasta===c.hasta;
  if(!suya(u)&&!modelo.filas.some(f=>!f.fin&&suya(periodoPropioDe(f.w,sem))))throw Error(`El archivo es de la nómina del ${isrQFecha(d.desde)} al ${isrQFecha(d.hasta)}; la última del año en este centro es del ${isrQFecha(u.desde)} al ${isrQFecha(u.hasta)}.`);
  for(const x of d.filas){
    const quien=`#${x.no_trab} ${x.nombre}`,fuera=motivo=>omitidas.push({quien,motivo});
    const f=modelo.filas.find(f=>Number(f.w.no_trab)===x.no_trab&&isrQPalabras(fullName(f.w))===isrQPalabras(x.nombre));
    if(!f){fuera((modelo.sin_calcular||[]).find(s=>Number(s.w.no_trab)===x.no_trab&&isrQPalabras(fullName(s.w))===isrQPalabras(x.nombre))?.motivo||'su número y nombre no corresponden a una persona semanal de esta nómina en este centro');continue;}
    // Desglose corregido después de un aumento: vale el salario que ya tenía guardado para esta nómina, con el gravable de entonces.
    vienen.add(f.w.id);const antes=Number(f.w.sd)===x.sd||u.fecha_pago>today()?null:data.filas.find(q=>q.trabajador_id===f.w.id&&q.vigente===true&&Number(q.entradas.sd)===x.sd);if(Number(f.w.sd)!==x.sd&&!antes){fuera(`su salario diario es $${money(x.sd)} en NOI y $${money(f.w.sd)} en PLATINUM`);continue;}
    try{
      const c=isrAPeriodo(f.w,sem);if(!c||c.fecha_pago.slice(0,4)!==u.fecha_pago.slice(0,4)||!periodoPropioDe(f.w,sem)&&(c.desde!==u.desde||c.hasta!==u.hasta||c.fecha_pago!==u.fecha_pago))throw Error('los días de esta nómina no están cargados: recarga la plataforma');
      if(!suya(c)){fuera(`el archivo es del ${isrQFecha(d.desde)} al ${isrQFecha(d.hasta)} y su nómina es del ${isrQFecha(c.desde)} al ${isrQFecha(c.hasta)}`);continue;}
      const b=antes?isrAGravableDeEntonces(f,c,sem,x.sd):isrABase(f.w,c,sueldoDelPeriodo(f.w,sem),r(f.sueldo-f.incidencias)),previo=r(x.gravable_total-b.gravable);if(previo<0){fuera('su gravable del año es menor que el de esta nómina');continue;}
      const e={no_trab:x.no_trab,nombre:x.nombre,sd:x.sd,gravable_total:x.gravable_total,gravable_acumulado:previo,impuesto_local:x.impuesto_local,subsidio_acumulado:x.subsidio_acumulado,isr_acumulado:x.isr_acumulado,isr_noi_raw:x.isr_noi_raw},noi=r(Math.max(0,x.isr_noi_raw));
      let a=null;for(const criterio of ['NOI_SUPERIOR_ANTERIOR','TARIFA_SAT']){const z=isrACalcular({...e,criterio_limite_inferior:criterio},b.gravable,u.fecha_pago);if(!a||Math.abs(z.isr_periodo-noi)<=.0101){a=z;e.criterio_limite_inferior=criterio;if(Math.abs(z.isr_periodo-noi)<=.0101)break;}}
      if(Math.abs(a.isr_periodo-noi)>.0101){
        const esOficial=oficial.some(t=>Math.abs(t[0]-x.tabla.limite)<=.011&&Math.abs(t[2]-x.tabla.cuota)<=.001);
        if(esOficial||Math.abs(isrACuentaNOI(x)-noi)>.0101){fuera(`NOI retiene $${money(noi)} y con la tarifa oficial salen $${money(a.isr_periodo)}`);continue;}
        e.criterio_limite_inferior='NOI_SUPERIOR_ANTERIOR';e.tabla_noi=x.tabla;
      }
      if(antes){filas.push({entrada:{trabajador_id:f.w.id,...e},noi,fila:{...f,neto:null,isr_anual:{...a,isr_ordinario:null,neto_sin_ajuste:null}},notas:[`su salario diario subió después de esta nómina: se corrige con el de entonces ($${money(x.sd)})`,...(b.ausencias?['tiene faltas u otros ajustes capturados en esta nómina: confirma que NOI ya los traía al generar el archivo']:[])]});continue;}
      const listo=isrAAplicarFila(f,{entradas:e},c,sem),notas=(listo.isr_anual.notas||[]).filter(n=>!n.startsWith('NOI le calculó'));
      if(b.ausencias||b.sin_pago)notas.push('tiene faltas u otros ajustes capturados en esta nómina: confirma que NOI ya los traía al generar el archivo');
      filas.push({entrada:{trabajador_id:f.w.id,...e},noi,fila:listo,notas});
    }catch(err){fuera(err.message.replace(/\.$/,''));}
  }
  return {filas,omitidas,faltan:modelo.filas.filter(f=>!vienen.has(f.w.id)),tabla:filas.some(x=>x.entrada.tabla_noi),ultima:u,previos:data.filas.filter(x=>!filas.some(y=>y.entrada.trabajador_id===x.trabajador_id))};
}
function isrAAbrirLibro(bytes){
  try{return XLSX.read(bytes,{type:'array'});}catch(e){throw Error('No se pudo abrir el archivo de Excel. Usa el que genera NOI, sin modificarlo.');}
}
async function isrALeerArchivo(){
  const st=window._ISRA,file=$('ia-file')?.files?.[0];if(!st||!file||!puedeEditarTrabajador())return;
  const turno=st.turno=(st.turno||0)+1;delete st.propuesta;delete st.mes;$('ia-out').innerHTML='<div class="empty"><span class="spin"></span> Leyendo…</div>';
  try{
    const bytes=await file.arrayBuffer(),hash=await sha256Hex(new Uint8Array(bytes)),d=isrMEsPDF(bytes)?await isrMLeerPDF(bytes):isrALeerLibro(isrAAbrirLibro(bytes)),p=await isrAPreparar(st);
    if(OBRA?.id!==st.obra||window._ISRA!==st||st.turno!==turno||!$('ia-out'))return;
    st.data=p.data;st.modelo=p.modelo;
    if(d.tipo==='AJUSTADO'){if(!p.modelo)throw Error('Este centro no tiene en su calendario la última nómina semanal del año.');st.mes={...isrMProponerNOI(d,p.data,p.modelo),archivo_nombre:file.name,archivo_sha256:hash};$('ia-out').innerHTML=isrMVistaPropuesta(st.mes);return;}
    st.propuesta={...isrAProponer(d,p.data,p.modelo),archivo_nombre:file.name,archivo_sha256:hash};$('ia-out').innerHTML=isrAVistaPropuesta(st.propuesta);
  }catch(e){if(window._ISRA===st&&st.turno===turno&&$('ia-out'))$('ia-out').innerHTML=`<p style="color:var(--red);margin-top:12px">${esc(textoError(e))}</p><p><button type="button" class="btn" onclick="isrACargar()">Volver</button></p>`;}
  finally{if($('ia-file'))$('ia-file').value='';}
}
function isrAVistaPropuesta(p){
  const anio=p.ultima.fecha_pago.slice(0,4),r=redondearCentavos,n=v=>v==null?'—':'$'+money(v),dif=r(p.filas.reduce((s,x)=>s+x.noi-x.fila.isr_anual.isr_periodo,0)),t=p.filas.find(x=>x.entrada.tabla_noi&&!x.fila.isr_anual.sin_pago);
  return `<section data-isra-propuesta style="margin-top:12px"><b>${esc(isrATitulo(p.ultima))}</b> <span class="fhint">${esc(p.archivo_nombre)}</span>
    ${p.tabla?`<div role="alert" data-isra-tabla style="background:var(--amber-bg);border-radius:10px;padding:10px 12px;margin-top:10px"><b>NOI calculó este ajuste con una tarifa anual que no es la de ${esc(anio)}.</b> ${t?`Por ejemplo, en #${esc(t.entrada.no_trab)} usó el límite ${n(t.entrada.tabla_noi.limite)} y la cuota ${n(t.entrada.tabla_noi.cuota)}; en la oficial de ${esc(anio)} son ${n(t.fila.isr_anual.limite_inferior)} y ${n(t.fila.isr_anual.cuota_fija)}. `:''}Con la suya retiene ${n(Math.abs(dif))} ${dif<0?'de menos':'de más'} en total. Aquí se aplica la oficial. Actualiza la tabla de impuesto anual en NOI y vuelve a calcular su nómina antes de timbrar: así los dos dan lo mismo.</div>`
      :`<p class="fhint">${p.filas.length} persona${p.filas.length===1?'':'s'} con el mismo ISR en NOI y en la tarifa oficial.</p>`}
    ${ctrlTabla(['No.','Trabajador','Gravable del año','ISR del año','Ya retenido','ISR en NOI',`ISR con la tarifa ${esc(anio)}`,'ISR normal','Neto sin ajuste','Neto a pagar','Notas'],p.filas.map(({entrada:e,noi,fila:f,notas})=>{const a=f.isr_anual;return `<tr><td>${esc(e.no_trab)}</td><td>${esc(e.nombre)}</td><td>${n(e.gravable_total)}</td><td>${a.isr_anual==null?'—':n(a.isr_anual)}</td><td>${n(e.isr_acumulado)}</td><td>${n(noi)}</td><td><b>${n(a.isr_periodo)}</b></td><td>${n(a.isr_ordinario)}</td><td>${n(a.neto_sin_ajuste)}</td><td><b>${n(f.neto)}</b></td><td style="white-space:normal;min-width:180px">${esc(notas.join('; '))}</td></tr>`;}),'Ninguna persona se puede guardar.')}
    ${p.omitidas.length?`<p style="color:var(--red)">No se guardarán: ${esc(p.omitidas.map(o=>`${o.quien} (${o.motivo})`).join('; '))}.</p>`:''}
    ${p.faltan.length?`<p class="fhint">No vienen en el archivo y llevan la retención normal: ${esc(p.faltan.filter(f=>!p.previos.some(x=>x.trabajador_id===f.w.id)).map(f=>`#${f.w.no_trab} ${fullName(f.w)}`).join(', ')||'ninguna')}.</p>`:''}
    ${p.previos.length?`<p class="fhint">Conservan el ajuste guardado antes: ${esc(p.previos.map(x=>'#'+x.no_trab+(isrMEs(x.entradas)?' (del mes)':'')).join(', '))}. Si ya no les toca, quítaselo en la lista.</p>`:''}
    <div style="display:flex;gap:8px;margin-top:12px">${p.filas.length?`<button type="button" class="btn primary" id="ia-confirmar" onclick="isrAConfirmar(this)">Guardar el ajuste de ${p.filas.length} persona${p.filas.length===1?'':'s'}${p.tabla?' con la tarifa de '+esc(anio):''}</button>`:''}<button type="button" class="btn" onclick="isrACargar()">Cancelar</button></div></section>`;
}
async function isrAConfirmar(btn){
  const st=window._ISRA,p=st?.propuesta;if(!p?.filas.length)return;
  return unaVez(btn,async()=>{
    if(OBRA?.id!==st.obra)throw Error('Cambió el centro. Vuelve a importar.');
    const {data,error}=await sb.rpc('control_isr_anual_semanal',{p_accion:'GUARDAR',p_datos:{obra_id:st.obra,ejercicio:st.data.ejercicio,desde:p.ultima.desde,hasta:p.ultima.hasta,archivo_nombre:p.archivo_nombre,archivo_sha256:p.archivo_sha256,filas:p.filas.map(x=>x.entrada),...(p.tabla?{tarifa_oficial:true}:{}),confirmado:true}});
    if(error)throw error;if(!(data?.guardados===p.filas.length))throw Error('respuesta incompleta');
    toast(`Ajuste anual guardado para ${data.guardados} persona${data.guardados===1?'':'s'}. Genera otra vez la proyección de esa nómina.`,'ok');await isrACargar();
  });
}
