/* ISR mensual ordinario: composición exclusiva de quincenas. No sustituye
   nominaPeriodo, tarifas semanales, créditos ni importes históricos sellados. */
function isrQNumero(v,nombre){
  if(v==null||v===''||typeof v==='boolean'||!Number.isFinite(Number(v))||Number(v)<0)throw Error('Falta o es inválido '+nombre+'.');
  return Number(v);
}
function isrQPeriodo(desde,hasta){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(desde||'')||!/^\d{4}-\d{2}-\d{2}$/.test(hasta||''))throw Error('Fechas fiscales inválidas.');
  const a=new Date(desde+'T12:00:00Z'),b=new Date(hasta+'T12:00:00Z');
  if(a.toISOString().slice(0,10)!==desde||b.toISOString().slice(0,10)!==hasta||desde.slice(0,7)!==hasta.slice(0,7)||a.getUTCDate()!==16||b.getUTCDate()!==new Date(Date.UTC(a.getUTCFullYear(),a.getUTCMonth()+1,0)).getUTCDate())throw Error('El ajuste corresponde únicamente a la segunda quincena completa del mes.');
  FISC(desde,true).tarifa; // se detiene desde aquí si falta capturar la tarifa de esa fecha
  return {desde,hasta,mes:desde.slice(0,7)};
}
function isrQCalcular(j){
  // Valores exactos del mes: sin tarifa, UMA o subsidio capturados para esa fecha el cálculo se detiene.
  const p=isrQPeriodo(j.desde,j.hasta),r=redondearCentavos,v=FISC(p.desde,true),tarifa=v.tarifa;
  const acumulado=isrQNumero(j.gravable_acumulado,'gravable acumulado'),actual=isrQNumero(j.gravable_actual,'gravable actual'),local=isrQNumero(j.impuesto_local,'impuesto local');
  const retenido=isrQNumero(j.isr_acumulado,'ISR retenido previo'),ordinario=isrQNumero(j.isr_ordinario,'ISR ordinario sin ajuste'),dias=isrQNumero(j.dias_subsidio,'días para subsidio');
  if(dias>30.4||local>acumulado+actual||local>r((acumulado+actual)*.05))throw Error('Revisa días de subsidio o impuesto local: no son válidos.');
  const base=r(acumulado+actual-local),tramo=tarifa.find(t=>base>=t[0]&&base<=t[1]);
  if(base>0&&!tramo)throw Error('Base fuera de la tarifa mensual.');
  const criterio=j.criterio_limite_inferior||'TARIFA_SAT';
  if(!['TARIFA_SAT','NOI_SUPERIOR_ANTERIOR'].includes(criterio))throw Error('Criterio de límite ISR no validado.');
  // Perfil documentado en el desglose NOI: resta el límite superior del
  // tramo anterior. Se guarda por fuente; no altera tarifas semanales ni
  // recalcula las fuentes históricas que emplean el otro criterio.
  const limite=tramo?(criterio==='NOI_SUPERIOR_ANTERIOR'&&tramo[0]>.01?r(tramo[0]-.01):tramo[0]):0;
  const impuestoRaw=tramo?tramo[2]+(base-limite)*tramo[3]/100:0;
  const cuota=v.subsidio_mensual;
  const subsidio=base>0&&base<=v.subsidio_tope_mensual?r(cuota*Math.min(1,dias/30.4)):0;
  const mensualRaw=Math.max(0,impuestoRaw-subsidio),mensual=r(mensualRaw),quincenalRaw=mensualRaw-retenido;
  const saldoFavor=r(Math.max(0,-quincenalRaw)),isr=r(Math.max(0,quincenalRaw));
  if(j.compensar_prevision===false&&j.confirmar_sin_compensacion!==true)throw Error('Confirma la excepción sin compensación de previsión.');
  return {version:'ISR_MENSUAL_QUINCENAL_2026_V1',...p,criterio_limite_inferior:criterio,compensar_prevision:j.compensar_prevision!==false,base_mensual:base,limite_inferior:limite,tasa:tramo?.[3]||0,cuota_fija:tramo?.[2]||0,
    impuesto_raw:impuestoRaw,subsidio_mensual:subsidio,isr_mensual_raw:mensualRaw,isr_mensual:mensual,isr_acumulado:retenido,isr_ordinario:ordinario,
    isr_quincenal_raw:quincenalRaw,isr_quincenal:isr,delta_isr:r(isr-ordinario),saldo_favor:saldoFavor};
}
function nominaQuincenalAjustada(w,opts,fuente){
  if(periodoPago(w)!=='QUINCENAL')return nominaSemanal(w,opts);
  return nominaQuincenal(w,{...opts,fuenteISR:fuente});
}
function isrQAplicarFila(f,s){
  if(f.fin||periodoPago(f.w)!=='QUINCENAL')return f;
  if(f.isr_mensual){if(f.isr_mensual.fuente_id!==s.id)throw Error('La fila ya tiene otro ajuste ISR.');return f;}
  const a=isrQCalcular(s),r=redondearCentavos;
  const previsionOrigen=s.prevision_referencia!=null?'CONTROL_INTERNO_QUINCENAL':'DIFERENCIAL_CAPTURADO';
  if(s.prevision_referencia!=null){
    const prevision=r(isrQNumero(s.prevision_referencia,'previsión del control interno'));
    f=proyRepartirRetenciones({...f,prevision,neto:r(Math.max(0,f.sueldo+prevision-f.incidencias-f.creditos-f.otras))});
  }
  if(a.saldo_favor>0)throw Error(`#${f.w.no_trab}: ISR acumulado mayor al mensual; revisar saldo a favor.`);
  if(s.resultado&&r(s.resultado.isr_quincenal)!==a.isr_quincenal)throw Error('El cálculo fiscal difiere del respaldo guardado.');
  const sueldo=r(f.sueldo-a.delta_isr),prevision=r(f.prevision+(a.compensar_prevision?a.delta_isr:0));
  if(sueldo-f.incidencias<0||prevision<0||(a.compensar_prevision&&a.delta_isr!==0&&f.prevision<=0))throw Error(`#${f.w.no_trab}: previsión o neto fiscal insuficiente para compensar ISR. Revisión requerida.`);
  const neto=r(Math.max(0,sueldo+prevision-f.incidencias-f.creditos-f.otras));
  if(a.compensar_prevision&&neto!==f.neto)throw Error('El ajuste ISR no conservó el neto previo.');
  return proyRepartirRetenciones({...f,sueldo,prevision,costo:r(f.costo-a.delta_isr),neto,
    isr_mensual:{...a,fuente_id:s.id,fuente_sha256:s.archivo_sha256,revision:s.revision,sueldo_sin_ajuste:f.sueldo,prevision_sin_ajuste:f.prevision,prevision_origen:previsionOrigen}});
}
/* op.reunir (vista previa): devuelve el modelo con los demás ya calculados y la lista de pendientes en isr_pendientes.
   Sin esa opción (exportar o fotografiar) se detiene y nombra a TODOS los pendientes, no sólo al primero. */
async function isrQAplicarModelo(modelo,op={}){
  const candidatas=modelo.filas.filter(f=>!f.fin&&periodoPago(f.w)==='QUINCENAL');
  if(!candidatas.length)return modelo;
  const grupos=new Map(),semF=w=>modelo.semDe?.(w)||modelo.sem; // con varios centros, el periodo del centro de cada quien
  for(const f of candidatas){
    const [desde,hasta]=rangoRetencion(f.w,semF(f.w));
    if(desde<'2026-10-16'||desde.slice(-2)!=='16')continue;
    const k=f.w.obra_id+'|'+desde; if(!grupos.has(k))grupos.set(k,{obra_id:f.w.obra_id,desde,hasta,semana:semF(f.w)});
  }
  if(!grupos.size)return modelo;
  const lecturas=await Promise.all([...grupos.values()].map(async g=>{
    const {data,error}=await sb.rpc('control_isr_quincenal',{p_accion:'LEER',p_datos:g});
    if(error||!Array.isArray(data?.filas))throw Error('No se verificó el ajuste mensual ISR: '+(error?.message||'respuesta incompleta'));
    return [g.obra_id+'|'+g.desde,data.filas];
  }));
  const fuentes=new Map(lecturas),pendientes=[];
  const filas=modelo.filas.map(f=>{
    if(f.fin||periodoPago(f.w)!=='QUINCENAL')return f;
    const [desde]=rangoRetencion(f.w,semF(f.w)),g=fuentes.get(f.w.obra_id+'|'+desde);
    if(!g)return f;
    const matches=g.filter(s=>s.trabajador_id===f.w.id);
    const delta=matches.length===1?matches[0].resultado?.delta_isr??null:null;
    if(matches.length!==1||matches[0].vigente!==true){pendientes.push({id:f.w.id,delta,quien:`#${f.w.no_trab} ${fullName(f.w)}`,motivo:matches.length?'sus datos cambiaron; hay que revisarlo otra vez':'sin capturar',desde});return f;}
    // Semana terminada: sin permiso para ver la previsión del control interno no se propone un importe sin ella.
    if(op.reservada&&matches[0].prevision_reservada){pendientes.push({id:f.w.id,delta,quien:`#${f.w.no_trab} ${fullName(f.w)}`,motivo:'incluye previsión que tu cuenta no puede ver',reservada:true,desde});return f;}
    try{return isrQAplicarFila(f,matches[0]);}
    catch(e){if(!op.reunir)throw e;pendientes.push({id:f.w.id,delta,quien:`#${f.w.no_trab} ${fullName(f.w)}`,motivo:e.message.replace(/^#\S+: /,''),desde});return f;}
  });
  if(pendientes.length&&!op.reunir)throw Error(`${pendientes.length===1?'A 1 persona le':'A '+pendientes.length+' personas les'} falta un ajuste ISR mensual vigente para ${pendientes[0].desde.slice(0,7)}: ${pendientes.map(p=>`${p.quien} (${p.motivo})`).join('; ')}. Complétalo en «ISR mensual quincenal».`);
  return {...modelo,...(pendientes.length?{isr_pendientes:pendientes}:{}),filas,items:filas.flatMap(f=>f.items),costo:redondearCentavos(filas.reduce((n,f)=>n+f.costo,0)),neto:redondearCentavos(filas.reduce((n,f)=>n+f.neto,0))};
}
function isrQVistaPendientes(m){
  const xs=m.isr_pendientes||[];if(!xs.length)return '';
  return `<div class="fhint" data-isrq-pendientes style="margin-top:10px;border:1px solid var(--red);border-radius:8px;padding:10px 12px;color:var(--txt)"><b style="color:var(--red)">Falta el ISR mensual de ${xs.length} persona${xs.length===1?'':'s'}</b><p style="margin:4px 0">No se puede generar el archivo hasta completarlo. ${xs.length===1?'El importe de esta persona aún no está ajustado':'Los importes de estas personas aún no están ajustados'}${m.filas.length>xs.length?'; los demás ya están calculados':''}.</p><ul style="margin:4px 0 8px 18px">${xs.map(p=>`<li>${esc(p.quien)}: ${esc(p.motivo)}</li>`).join('')}</ul>${puedeEditarTrabajador()?`<button type="button" class="btn dark" onclick="isrQDesdeProyeccion('${esc(xs[0].desde)}')">Completar en ISR mensual quincenal</button>`:'Lo completa una persona con permiso de captura.'}</div>`;
}
/* Abre la ventana en la misma quincena y conserva la proyección para volver a ella. */
function isrQDesdeProyeccion(desde){
  let ctx=null;try{ctx={semana:Number(pySemanaSel('py')),periodo:$('py-periodo').value,desde:$('py-d1').value,hasta:$('py-d2').value};}catch(e){}
  return openISRQuincenal(desde,ctx);
}
function isrQHoja(modelo){
  const filas=modelo.filas.filter(f=>f.isr_mensual),rows=[['AJUSTE MENSUAL ISR · SEGUNDA QUINCENA'],['NO.','TRABAJADOR','PERIODO','BASE MENSUAL','ISR MENSUAL','ISR PREVIO','ISR ORDINARIO Q2','ISR AJUSTADO Q2','DIFERENCIA ISR','PREVISIÓN ANTERIOR','PREVISIÓN AJUSTADA','NETO A PAGAR','FUENTE / REVISIÓN']];
  for(const f of filas){const a=f.isr_mensual;rows.push([f.w.no_trab,fullName(f.w),a.desde+' / '+a.hasta,a.base_mensual,a.isr_mensual,a.isr_acumulado,a.isr_ordinario,a.isr_quincenal,a.delta_isr,a.prevision_sin_ajuste,f.prevision,f.neto,a.fuente_id+' · '+a.revision]);}
  return filas.length?buildSheet(rows,[ST.title,ST.head,...filas.map(()=>[ST.cellC,ST.cell,ST.cell,...Array(9).fill(ST.money),ST.cell])],[8,38,26,18,18,18,20,20,20,20,20,20,42],[{s:{r:0,c:0},e:{r:0,c:12}}]):null;
}
async function openISRQuincenal(desde,volver){
  if(!OBRA)return;
  const obra=OBRA.id,fecha=/^\d{4}-\d{2}-16$/.test(desde||'')?desde:today().slice(0,7)+'-16',hasta=retISO(new Date(Date.UTC(+fecha.slice(0,4),+fecha.slice(5,7),0,12)));
  modal(ctrlNav('🧮 ISR mensual quincenal')+`<div class="m-body">${volver?'<p><button type="button" class="btn" onclick="openProyeccion(window._ISRQ?.volver)">← Volver a la proyección</button></p>':''}<p>Segunda quincena: acumula ingresos gravados e ISR previamente retenido. Compensa únicamente el cambio de ISR en el diferencial existente; conserva su clasificación fiscal. Faltas y créditos se mantienen.</p><div class="grid"><div><label>Desde</label><input type="date" id="iq-desde" value="${fecha}"></div><div><label>Hasta</label><input type="date" id="iq-hasta" value="${hasta}"></div></div><button class="btn" onclick="isrQCargar()">Consultar periodo</button>${puedeEditarTrabajador()?'<input type="file" id="iq-file" accept=".xls,.xlsx" onchange="isrQLeerArchivo()"><p class="fhint">Importa el «Desglose de ISR Ajustado» de NOI. Verifica la propuesta antes de confirmar. Si hay incidencias o cambia el sueldo, captura el ISR ordinario respaldado por NOI.</p>':''}<div id="iq-out"></div></div>`,'lg');
  window._ISRQ={obra,volver:volver||null};await isrQCargar();
}
async function isrQCargar(){
  const st=window._ISRQ;if(!st||OBRA?.id!==st.obra)return;
  try{const desde=$('iq-desde').value,hasta=$('iq-hasta').value;isrQPeriodo(desde,hasta);
    const {data,error}=await sb.rpc('control_isr_quincenal',{p_accion:'LEER',p_datos:{obra_id:st.obra,desde,hasta}});if(error)throw error;
    if(OBRA?.id!==st.obra||!$('iq-out')||desde!==$('iq-desde').value||hasta!==$('iq-hasta').value)return;
    if(!Array.isArray(data?.filas))throw Error('Respuesta ISR incompleta.');
    $('iq-out').innerHTML=ctrlTabla(['No.','Trabajador','ISR mensual','ISR Q2','Diferencia ISR','Estado'],data.filas.map(s=>`<tr><td>${esc(s.no_trab)}</td><td>${esc(s.nombre)}</td><td>$${money(s.resultado.isr_mensual)}</td><td>$${money(s.resultado.isr_quincenal)}</td><td>$${money(s.resultado.delta_isr)}</td><td>${s.vigente?'Vigente':'Revalidar fuentes'} · revisión ${s.revision}</td></tr>`),'Sin acumulados confirmados para el periodo.');
  }catch(e){if($('iq-out'))$('iq-out').textContent=textoError(e);}
}
function isrQNormalizar(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');}
/* Fechas «Del 01/Nov/26 al 15/Nov/26» del encabezado NOI. */
function isrQFechasNOI(texto){
  return [...String(texto||'').matchAll(/(\d{1,2})\/([A-Za-zÁÉÍÓÚáéíóú]+)\/(\d{2,4})/g)].map(m=>{const mes=['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'].indexOf(isrQNormalizar(m[2]).slice(0,3))+1;
    if(mes<1)throw Error('Mes no reconocido en el periodo del archivo: '+m[2]);return (m[3].length===2?'20':'')+m[3]+'-'+String(mes).padStart(2,'0')+'-'+m[1].padStart(2,'0');});
}
function isrQIdentificar(personal,x,fila){
  const personas=personal.filter(w=>periodoPago(w)==='QUINCENAL'&&Number(w.no_trab)===Number(x[0])&&isrQNormalizar([w.nombres,w.primer_apellido,w.segundo_apellido].join(' '))===isrQNormalizar(x[1]));
  if(personas.length!==1)throw Error(`Fila ${fila}: número y nombre no identifican inequívocamente al trabajador de este centro.`);
  const w=personas[0];if(Number(w.sd)!==Number(x[2]))throw Error(`Fila ${fila}: SD distinto de la ficha; verifica el periodo.`);
  return w;
}
/* Dos fuentes NOI válidas para el ajuste de la segunda quincena (Q2) del mes:
   · «Desglose de ISR Ajustado» de Q2 (16–fin de mes, factor 1): trae acumulados de Q1, base de Q2 e ISR ajustado de NOI.
   · «Desglose de ISR» Mensual de Q1 (01–15 del mismo mes): trae el gravable y el ISR retenido de Q1. La base de Q2 y el
     ajuste los calcula la plataforma con su motor quincenal (isrQCompletarDesdeQ1), con el mismo procedimiento de NOI. */
function isrQParsearLibro(wb,personal,desde,hasta){
  isrQPeriodo(desde,hasta);
  const resultados=[],q1desde=desde.slice(0,8)+'01',q1hasta=desde.slice(0,8)+'15';
  let reconocidas=0;
  for(const nombre of wb.SheetNames){
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[nombre],{header:1,defval:''});
    const tipo=isrQNormalizar(rows.find(r=>isrQNormalizar(r[0]).startsWith('TIPODECALCULODEISR'))?.[0]||'').replace('TIPODECALCULODEISR','');
    if(tipo!=='AJUSTADO'&&tipo!=='MENSUAL')continue;
    reconocidas++;
    const factorTxt=String(rows.find(r=>String(r[0]).includes('Factor Mensual'))?.[0]||'').match(/:\s*([\d.]+)\s*$/);
    const fechas=isrQFechasNOI(rows.find(r=>String(r[0]).includes('Periodo de Pago:'))?.[0]);
    if(tipo==='AJUSTADO'){
      const h=rows.findIndex(r=>isrQNormalizar(r[0])==='TRABAJADOR'&&isrQNormalizar(r[3])==='GRAVABLEACUMULADO');
      if(h<0)throw Error('No se encontraron las columnas del desglose ajustado.');
      if(!factorTxt||Number(factorTxt[1])!==1)throw Error('El archivo usa otro factor mensual. Debe revisarse antes de aplicar el ajuste.');
      if(fechas.length!==2||fechas[0]!==desde||fechas[1]!==hasta)throw Error('El periodo del archivo no corresponde al seleccionado.');
      for(let i=h+1;i<rows.length;i++){
        const x=rows[i];if(!String(x[0]).trim()&&!x[1])continue;
        const w=isrQIdentificar(personal,x,i+1);
        const j={trabajador_id:w.id,no_trab:w.no_trab,nombre:String(x[1]),sd:Number(x[2]),desde,hasta,gravable_acumulado:isrQNumero(x[3],'gravable acumulado'),gravable_actual:isrQNumero(x[4],'gravable actual'),impuesto_local:isrQNumero(x[5],'impuesto local'),isr_acumulado:isrQNumero(x[21],'ISR previo'),isr_ordinario:null,dias_subsidio:30.4,isr_noi_raw:isrQNumero(x[22],'ISR ajustado NOI'),fila:i+1};
        // No inferir el ISR ordinario de Q2 a partir de Q1: puede haber cambios
        // de salario, premios, incidencias o subsidio aun con una base similar.
        resultados.push(j);
      }
      continue;
    }
    // Desglose Mensual de Q1: columnas 3 = gravable del periodo, 4 = impuesto local, 20 = ISR mensual, 21 = factor, 22 = ISR del periodo.
    const h=rows.findIndex(r=>isrQNormalizar(r[0])==='TRABAJADOR'&&isrQNormalizar(r[3])==='GRAVABLEDELPERIODO'&&/^ISRDEL(PERIODO|ANOMINA)/.test(isrQNormalizar(r[22])));
    if(h<0)throw Error('No se encontraron las columnas del desglose mensual (Gravable del Periodo / ISR del Periodo).');
    if(fechas.length!==2||fechas[0]!==q1desde||fechas[1]!==q1hasta)
      throw Error(`El desglose mensual debe ser de la primera quincena del mismo mes (${q1desde.slice(8)}–${q1hasta.slice(8)}/${desde.slice(5,7)}) para ajustar la segunda; el archivo es del ${fechas.map(x=>(typeof fechaClara==='function'?fechaClara(x):x)).join(' al ')}.`);
    if(!factorTxt||!(Number(factorTxt[1])>1))throw Error('El desglose mensual no trae un factor mensual válido.');
    for(let i=h+1;i<rows.length;i++){
      const x=rows[i];if(!String(x[0]).trim()&&!x[1])continue;
      const w=isrQIdentificar(personal,x,i+1);
      const factor=isrQNumero(x[6],'factor mensual'),mensual=isrQNumero(x[20],'ISR mensual'),nomina=isrQNumero(x[22],'ISR de la nómina');
      if(Math.abs(mensual/factor-nomina)>0.01)throw Error(`Fila ${i+1}: el ISR de la nómina no corresponde al ISR mensual entre el factor.`);
      resultados.push({trabajador_id:w.id,no_trab:w.no_trab,nombre:String(x[1]),sd:Number(x[2]),desde,hasta,fuente_tipo:'NOI_Q1_MENSUAL',
        q1_desde:q1desde,q1_hasta:q1hasta,q1_factor_mensual:factor,q1_isr_mensual_noi:mensual,q1_isr_noi_raw:nomina,
        gravable_acumulado:isrQNumero(x[3],'gravable del periodo'),impuesto_local:isrQNumero(x[4],'impuesto local'),isr_acumulado:redondearCentavos(nomina),
        gravable_actual:null,isr_ordinario:null,dias_subsidio:30.4,isr_noi_raw:null,fila:i+1});
    }
  }
  if(!reconocidas)throw Error('El archivo no es un «Desglose de ISR» de NOI (Tipo de cálculo Ajustado o Mensual).');
  if(!resultados.length||new Set(resultados.map(x=>x.trabajador_id)).size!==resultados.length)throw Error('Archivo vacío o con trabajadores repetidos.');
  return resultados;
}
/* Desglose Mensual de Q1 → ajuste de Q2 con el motor quincenal de la plataforma (mismo perfil NOI del centro):
   1) el ISR de Q1 del archivo debe coincidir al centavo con el motor (valida fuente, perfil y tarifa);
   2) base de Q2 = sueldo ordinario de la quincena (sin incidencias; si la nómina tiene faltas, la aplicación lo detecta
      y pide el desglose ajustado); 3) ISR Q2 = ISR mensual (Q1 + Q2) − ISR retenido en Q1 (art. 96 LISR). */
function isrQCompletarDesdeQ1(filas,personal,desde,hasta){
  const dias=Math.round((new Date(hasta+'T12:00:00Z')-new Date(desde+'T12:00:00Z'))/86400000)+1;
  return filas.map(f=>{
    if(f.fuente_tipo!=='NOI_Q1_MENSUAL')return f;
    const w=personal.find(x=>x.id===f.trabajador_id);if(!w)throw Error(`#${f.no_trab}: no está en el centro.`);
    const perfil=perfilNominaQuincenal(w),fiscal={mes:desde.slice(0,7)};
    const q1=isrOrdinarioQuincenal(f.gravable_acumulado,perfil.dias_fiscales,perfil,fiscal);
    if(redondearCentavos(q1.isr)!==f.isr_acumulado)throw Error(`#${f.no_trab}: el ISR de la primera quincena del archivo ($${f.isr_acumulado}) no coincide con el motor quincenal ($${redondearCentavos(q1.isr)}). Revisa el perfil del centro o el archivo.`);
    const q2=nominaQuincenal(w,{dias,desde,hasta});
    const j={...f,gravable_actual:q2.bruto,isr_ordinario:q2.isr,criterio_limite_inferior:perfil.criterio_limite_inferior,perfil:perfil.codigo};
    const a=isrQCalcular(j);
    return {...j,isr_noi_raw:a.isr_quincenal_raw<0?0:a.isr_quincenal};
  });
}
async function isrQLeerArchivo(){
  const st=window._ISRQ,file=$('iq-file')?.files?.[0];if(!st||!file||!puedeEditarTrabajador())return;
  try{const desde=$('iq-desde').value,hasta=$('iq-hasta').value,bytes=await file.arrayBuffer(),hash=await sha256Hex(new Uint8Array(bytes));
    const r=await fetchAllRows(()=>sb.from('trabajadores').select('id,obra_id,no_trab,nombres,primer_apellido,segundo_apellido,sd,sdi,registro_patronal,periodo_pago').eq('obra_id',st.obra).eq('eliminado',false));if(r.error)throw r.error;
    if(OBRA?.id!==st.obra||!$('iq-out')||desde!==$('iq-desde').value||hasta!==$('iq-hasta').value)return;
    const filas=isrQCompletarDesdeQ1(isrQParsearLibro(XLSX.read(bytes,{type:'array'}),r.data,desde,hasta),r.data,desde,hasta);
    st.propuesta={obra_id:st.obra,desde,hasta,archivo_nombre:file.name,archivo_sha256:hash,filas};
    const q1=filas.some(f=>f.fuente_tipo==='NOI_Q1_MENSUAL');
    $('iq-out').innerHTML=(q1?'<p><b>Fuente: desglose Mensual de NOI de la primera quincena.</b> Gravable e ISR retenido de Q1 vienen del archivo (cuadran al centavo con el motor quincenal); la base de Q2 es el sueldo ordinario de la quincena. ISR Q2 = ISR mensual de Q1 + Q2 − ISR retenido en Q1 (art. 96 LISR). Si alguien tiene faltas o incidencias en Q2, la nómina pedirá el desglose ajustado de NOI.</p>'
      +ctrlTabla(['No.','Trabajador','Gravable Q1 (NOI)','ISR retenido Q1 (NOI)','Gravable Q2','ISR ordinario Q2','ISR Q2 ajustado','Diferencia'],filas.map((s,i)=>{const a=isrQCalcular(s);return `<tr><td>${s.no_trab}</td><td>${esc(s.nombre)}</td><td>$${money(s.gravable_acumulado)}</td><td>$${money(s.isr_acumulado)}</td><td>$${money(s.gravable_actual)}</td><td><input type="number" min="0" step="0.01" id="iq-normal-${i}" value="${s.isr_ordinario}"></td><td>$${money(a.isr_quincenal)}</td><td>$${money(a.delta_isr)}</td></tr>`;}))
      :'<p>ISR Q2 = ISR mensual − ISR retenido Q1. Para compensar sólo su variación, captura también el ISR ordinario Q2 que ya contemplaba el sueldo registrado, respaldado por NOI.</p>'+ctrlTabla(['No.','Trabajador','ISR previo','ISR ordinario Q2','ISR Q2 ajustado NOI'],filas.map((s,i)=>`<tr><td>${s.no_trab}</td><td>${esc(s.nombre)}</td><td>$${money(s.isr_acumulado)}</td><td><input type="number" min="0" step="0.0001" id="iq-normal-${i}" value="${s.isr_ordinario??''}"></td><td>$${money(s.isr_noi_raw)}</td></tr>`)))+'<button class="btn primary" id="iq-confirmar" onclick="isrQConfirmar()">Confirmar acumulados e ISR ordinario</button>';
  }catch(e){if($('iq-out'))$('iq-out').textContent=typeof textoError==='function'?textoError(e):e.message;}
}
async function isrQConfirmar(){
  const st=window._ISRQ,p=st?.propuesta,btn=$('iq-confirmar');if(!p||!btn||btn.disabled)return;
  btn.disabled=true;
  try{if(OBRA?.id!==st.obra||$('iq-desde').value!==p.desde||$('iq-hasta').value!==p.hasta)throw Error('Cambió el centro o periodo. Vuelve a importar.');
    const filas=p.filas.map((x,i)=>({...x,isr_ordinario:isrQNumero($('iq-normal-'+i).value,'ISR ordinario Q2')}));
    for(const f of filas)if(redondearCentavos(isrQCalcular(f).isr_quincenal)!==redondearCentavos(f.isr_noi_raw))throw Error(`#${f.no_trab}: el ISR mensual no coincide con NOI. Revisa subsidio y acumulados.`);
    const {error}=await sb.rpc('control_isr_quincenal',{p_accion:'GUARDAR',p_datos:{...p,filas,confirmado:true}});if(error)throw error;
    delete st.propuesta;toast('Ajuste mensual guardado con trazabilidad. Prepara nuevamente las fotografías abiertas.','ok');await isrQCargar();
  }catch(e){toast(e.message,'err');}finally{if($('iq-confirmar'))$('iq-confirmar').disabled=false;}
}
