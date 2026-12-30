/* ---------- PROYECCIÓN DE NÓMINA (descuentos + neto + finiquitos) ---------- */
function proyFiniquitosSemana(personal,d1,d2,historicos=[]){
  if(!d1||!d2||d1>d2)return [];
  return personal.flatMap(w=>{
    if(!w.fecha_baja||w.fecha_baja<d1||w.fecha_baja>d2)return [];
    if(w.estatus==='BAJA'&&Number(w.monto_finiquito)>0)return [w];
    // Un cero confirmado con desglose no es un finiquito ausente. Conserva
    // su costo/retención en ambas proyecciones, sin crear un cheque de $0.
    const cero=historicos.find(x=>x.trabajador_id===w.id&&x.obra_id===w.obra_id&&x.periodo===w.fecha_baja
      &&x.monto_aplicado!=null&&Number(x.monto_aplicado)===0&&x.resultado?.finiquito_cero_retencion_confirmada===true);
    if(w.estatus==='BAJA'&&w.monto_finiquito!=null&&w.monto_finiquito!==''&&Number(w.monto_finiquito)===0&&cero)return [w];
    // Reingreso posterior al corte: rescatar el finiquito de la baja anterior,
    // sin volver a colocarlo en la ficha vigente ni en la nómina del reingreso.
    if(w.estatus!=='ACTIVO'||!w.fecha_reingreso||w.fecha_reingreso<=d2)return [];
    const a=historicos.find(x=>x.trabajador_id===w.id&&x.obra_id===w.obra_id&&x.periodo===w.fecha_baja);
    return a&&(Number(a.monto_aplicado)>0||a===cero)?[{...w,monto_finiquito:Number(a.monto_aplicado)}]:[];
  });
}
async function proyCargarHistoricos(personal){
  return proyLeerFiniquitos(personal.filter(w=>w.fecha_baja&&(w.estatus==='ACTIVO'&&w.fecha_reingreso>w.fecha_baja
    ||w.estatus==='BAJA'&&w.monto_finiquito!=null&&w.monto_finiquito!==''&&Number(w.monto_finiquito)===0)));
}
async function proyLeerBajasHistoricas(personal,obraId){
  const r=await fetchAllRows(()=>sb.from('historial_laboral_efectivo')
    .select('id,obra_id,trabajador_id,fecha,baja:datos_despues->>fecha_baja,monto:datos_despues->>monto_finiquito,estado:datos_despues->>estatus')
    .eq('obra_id',obraId).eq('accion','BAJA').order('fecha',{ascending:false}));
  if(r.error||!Array.isArray(r.data))throw Error('No se pudieron verificar los ciclos de bajas históricos. '+(r.error?.message||'Respuesta incompleta.'));
  const workers=new Map(personal.map(w=>[w.id,w])),seen=new Set(),out=[];
  for(const h of r.data){
    const w=workers.get(h.trabajador_id),key=h.trabajador_id+'|'+h.baja;
    if(!w||h.obra_id!==obraId||h.estado!=='BAJA'||!/^\d{4}-\d{2}-\d{2}$/.test(h.baja||'')
      ||h.monto==null||h.monto===''||!Number.isFinite(Number(h.monto))||Number(h.monto)<0||seen.has(key))continue;
    seen.add(key);
    // Sólo un ciclo anterior que fue reemplazado por otra baja. El registro
    // vigente jamás se sobreescribe y no se inventa una fecha de reingreso.
    if(!w.fecha_baja||h.baja>=w.fecha_baja)continue;
    out.push({...w,estatus:'BAJA',fecha_baja:h.baja,fecha_reingreso:null,monto_finiquito:Number(h.monto),_baja_historial:h.id});
  }
  return out;
}
function pyCandidatos(d1,d2,periodo){
  // En una semana histórica, el estado actual no sustituye a las fechas de
  // alta, baja y reingreso. Una baja de esa semana va solo a finiquitos.
  // Quien tiene días propios en Parámetros de nómina entra y sale según esos días, no según los del centro.
  const sinServicio=asSinServicioSemana(d1);
  let act=WORKERS.filter(w=>{const [a,b]=rangoPropioDe(w,d1,d2);return asVigenteSemana(w,a,b)&&!sinServicio.has(w.id)
    &&(w.estatus==='ACTIVO'||(w.estatus==='BAJA'&&w.fecha_baja>b));});
  if(periodo!=='TODOS')act=act.filter(w=>(w.periodo_pago||'SEMANAL')===periodo);
  // También en la quincena: quien salió dentro de ella y reingresó después va sólo a finiquitos, como antes de reingresar.
  if(periodo==='QUINCENAL')act=act.filter(w=>!proyQuincenaDeOtroCiclo(w,{desde:d1,hasta:d2}));
  act.sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9));
  const actuales=new Map(WORKERS.map(w=>[w.id,w.obra_id]));
  const historicas=(globalThis._PY_BAJAS_HISTORICAS||[]).filter(w=>actuales.get(w.id)===w.obra_id);
  const candidatos=WORKERS.concat(historicas).filter(w=>!sinServicio.has(w.id));
  const fins=candidatos.flatMap(w=>proyFiniquitosSemana([w],...rangoPropioDe(w,d1,d2),globalThis._PY_FINIQUITOS_HISTORICOS||[]));
  if(new Set(fins.map(w=>w.id)).size!==fins.length)throw Error('Hay varias bajas de una persona en el periodo. Revisa sus ciclos antes de preparar la nómina.');
  fins.sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9));
  return {act,fins};
}
/* La proyección usa importes ya guardados, no vuelve a ejecutar nominaPeriodo.
   Antes de mostrarla o exportarla se leen de nuevo sus tres fuentes: de lo
   contrario una incidencia corregida por otra sesión puede quedar obsoleta en
   WORKERS/DESC/DIFS aunque la base ya tenga el valor correcto. */
async function leerEntradasNominaRapidas(id,semana=null){
  const uid=USER?.id,{data,error}=await sb.rpc('control_entradas_nomina_rapidas',{p_obra:id,p_semana:semana});
  if(error||data?.obra_id!==id||USER?.id!==uid||OBRA?.id!==id||semana!=null&&!data.fuente||
    ['trabajadores','descuentos','diferenciales','casos','transferencias'].some(k=>!Array.isArray(data[k])))throw Error(error?.message||'No se confirmaron las fuentes de nómina del centro');
  return data;
}
async function pyDatosFrescos(entradas=null){
  globalThis._PY_FRESCOS=false;
  const id=OBRA&&OBRA.id,turno=globalThis._PY_TURNO=(globalThis._PY_TURNO||0)+1;
  if(!id)return false;
  const bases=[WORKERS,DESC,DIFS,ALTAS_CORTAS,FINTRANS];
  const [{data:tw,error:e1},{data:ds,error:e2},{data:df,error:e3},{data:ab,error:e4},{data:ft,error:e5}]=entradas?
    ['trabajadores','descuentos','diferenciales','casos','transferencias'].map(k=>({data:entradas[k]})):await Promise.all([
    fetchAllRows(()=>sb.from('trabajadores').select('*').eq('obra_id',id).eq('eliminado',false)),
    fetchAllRows(()=>sb.from('descuentos').select('*').eq('obra_id',id)),
    fetchAllRows(()=>sb.from('diferenciales').select('*').eq('obra_id',id).eq('activo',true)),
    fetchAllRows(()=>sb.from('control_altas_bajas_cortas').select('obra_id,trabajador_id,anio,semana,estado_servicio').eq('obra_id',id)),
    fetchAllRows(()=>sb.from('control_finiquitos_transferencia').select('*').eq('obra_id',id))
  ]);
  if(OBRA.id!==id)return false;
  if(e1||e2||e3||e4||e5||[tw,ds,df,ab,ft].some(x=>!Array.isArray(x))){
    const error=e1||e2||e3||e4||e5||{message:'Respuesta incompleta de nómina'};
    if(globalThis._PY_TURNO!==turno){toast('No se generó la proyección con datos obsoletos: '+error.message,'err');return false;}
    if($('py-prev'))$('py-prev').innerHTML='<div class="fhint" style="color:var(--red)">No se pudieron actualizar los datos de la proyección. Cierra y vuelve a abrir esta ventana antes de exportar.</div>';
    if($('py-btn'))$('py-btn').disabled=true;
    if($('py-ambas'))$('py-ambas').disabled=true;
    toast('No se generó la proyección con datos obsoletos: '+error.message,'err');
    return false;
  }
  try{
    // Los días y la fecha de pago de la nómina pudieron cambiar en otra sesión (Parámetros de nómina).
    await Promise.all([typeof window!=='undefined'&&window.PLATINUM_PERIODOS?.cargar?.(id,null,true),valoresFiscalesFrescos()]);
    if(OBRA.id!==id)return false;
    const bajas=await proyLeerBajasHistoricas(tw||[],id);
    const historicos=(await proyCargarHistoricos(tw||[])).concat(await proyLeerFiniquitos(bajas));
    // Aguinaldo aplicado del centro: misma lectura que alimenta la huella del cierre.
    const aguinaldos=entradas?(Array.isArray(entradas.aguinaldos)?entradas.aguinaldos:[]):await aguinaldoLeerLineas([id]);
    // Horas extra y descansos laborados confirmados en el calendario: misma lectura que la huella del cierre.
    const jornadas=entradas?(Array.isArray(entradas.jornadas)?entradas.jornadas:[]):await jornadaLeerEventos([id]);
    // Importes confirmados de quienes entraron a media quincena (sólo centros con personal quincenal).
    const ingresos=(tw||[]).some(w=>w.periodo_pago==='QUINCENAL')?await proyLeerIngresosParciales([id]):[];
    if(OBRA.id!==id)return false;
    globalThis._PY_INGRESOS_PARCIALES=ingresos;
    globalThis._PY_FINIQUITOS_HISTORICOS=historicos;
    globalThis._PY_AGUINALDOS=aguinaldos;
    globalThis._PY_JORNADAS=jornadas;
    globalThis._PY_BAJAS_HISTORICAS=bajas.map(w=>{
      const a=historicos.find(x=>x.trabajador_id===w.id&&x.obra_id===w.obra_id&&x.periodo===w.fecha_baja&&x.monto_aplicado!=null);
      return a?{...w,monto_finiquito:Number(a.monto_aplicado)}:w;
    });
  }catch(e){
    if(OBRA?.id!==id)return false;
    if(globalThis._PY_TURNO!==turno){toast(e.message,'err');return false;} // la ventana ya es de una apertura más reciente: no se borra
    if($('py-prev'))$('py-prev').innerHTML=`<div class="fhint" style="color:var(--red)">${e.fiscal?esc(e.message):'No se pudieron consultar los finiquitos históricos o el aguinaldo aplicado. Vuelve a abrir la proyección.'}</div>`;
    for(const bid of ['py-btn','py-ambas'])if($(bid))$(bid).disabled=true;
    toast(e.message,'err');return false;
  }
  if([WORKERS,DESC,DIFS,ALTAS_CORTAS,FINTRANS].some((a,i)=>a!==bases[i])){
    toast('Cambió una fuente mientras se preparaba la nómina. Vuelve a consultar.','err');return false;
  }
  WORKERS=tw||[];DESC=ds||[];DIFS=df||[];ALTAS_CORTAS=ab||[];FINTRANS=ft||[];
  globalThis._PY_FRESCOS=true;
  // La vista previa sigue en paralelo (exportar no la espera); quien abre la proyección puede esperarla.
  if($('py-prev')){const vista=Promise.resolve(pyPreview());vista.catch(e=>console.error(e));globalThis._PY_VISTA_PREVIA=vista;}
  return true;
}
function openProyeccion(contexto=null){
  const semana=Number(contexto?.semana);
  const seleccion=semanaValida(semana);
  const fechas=[contexto?.desde,contexto?.hasta];
  const [d1,d2]=seleccion&&fechas.every(f=>/^\d{4}-\d{2}-\d{2}$/.test(f))&&fechas[0]<=fechas[1]?fechas:weekBounds();
  // Donde todos cobran por quincena se abre en su quincena: en «Solo semanales» no hay nadie y todo sale en ceros.
  const quincenal=!seleccion&&centroSoloQuincenal();
  const periodo=seleccion?contexto.periodo:quincenal?'QUINCENAL':null;
  modal(`
    <div class="m-head"><h2>💰 Proyección de nómina</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:14px">Obra: <b>${esc(OBRA.nombre)}</b>. Incluye activos y bajas de la semana. Los finiquitos son por cheque salvo excepción de transferencia autorizada por el administrador. En dispersión, la nómina sin cuenta ni CLABE aparece al final con método POR DEFINIR. La proyección para contratistas conserva únicamente el total general. Los totales del Excel llevan fórmulas.</p>
      <div class="grid" style="grid-template-columns:1fr 1fr 1fr 1fr">
        ${window.PLATINUM_PERIODOS?window.PLATINUM_PERIODOS.campo('py',{obra:OBRA,clave:seleccion?semana:null,fecha:seleccion?contexto?.desde:null,periodo_id:contexto?.periodo_id||null,cb:'pyPreview',valorNumero:seleccion?semana:semObra()}):`<div><label>No. de semana</label><input id="py-sem" type="number" value="${seleccion?semana:semObra()}" oninput="semSincroniza('py-sem','py-d1','py-d2',pyPreview)"></div>`}
        <div><label>Del día</label><input id="py-d1" type="date" value="${d1}" oninput="pyPreview()"></div>
        <div><label>Al día</label><input id="py-d2" type="date" value="${d2}" oninput="pyPreview()"></div>
        <div><label>Periodo</label><select id="py-periodo" onchange="periodoSincroniza('py',pyPreview)">
          <option value="SEMANAL">Solo semanales</option><option value="QUINCENAL" ${periodo==='QUINCENAL'?'selected':''}>Solo quincenales</option><option value="TODOS" ${periodo==='TODOS'?'selected':''}>Todos</option>
        </select></div>
      </div>
      <div id="py-prev" style="margin-top:14px">Actualizando trabajadores y retenciones...</div>
      ${proySelector('py-destino')}
      ${proySirocSelector()}
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn" onclick="openProyContratista()">👷 Por contratista</button>
      ${puedeEditarTrabajador()?`<button class="btn" onclick="openDiferenciales()" title="Monto extra por trabajador para esta semana (opcional)">➕ Agregar diferencial</button>`:''}
      <button class="btn dark" id="py-btn" onclick="exportProyeccion()" disabled>⬇ Generar Excel</button>
      <button class="btn" id="py-ambas" onclick="exportProyeccion('AMBAS')" disabled>Generar ambas</button>
    </div>`,'md');
  // Centro con calendario documental: se resuelve el periodo (id, fechas, periodicidad y clave operativa) antes de calcular.
  // Devuelve la promesa de la carga interna (calendario + datos frescos + vista previa) para medir el punto utilizable.
  let montaje=window.PLATINUM_PERIODOS?.estricto(OBRA)?window.PLATINUM_PERIODOS.montar('py',{obra:OBRA,clave:seleccion?semana:null,fecha:seleccion?contexto?.desde:null,periodo_id:contexto?.periodo_id||null,cb:'pyPreview'}).catch(e=>{if($('py-prev'))$('py-prev').innerHTML=`<div class="fhint" style="color:var(--red)">${esc(e.message)}</div>`;}):null;
  const obra=OBRA.id;
  if(quincenal)montaje=Promise.resolve(window.PLATINUM_PERIODOS?.cargar(obra)).catch(()=>{}).then(()=>{if($('py-periodo')?.value==='QUINCENAL'&&OBRA?.id===obra)periodoSincroniza('py',pyPreview);});
  return Promise.all([montaje,pyDatosFrescos().then(ok=>ok?globalThis._PY_VISTA_PREVIA:null)]).then(()=>{},()=>{});
}
async function pyPreview(){
  const version=(window._PY_PREVIEW_VERSION||0)+1;window._PY_PREVIEW_VERSION=version;
  if(!$('py-prev'))return;
  for(const id of ['py-btn','py-ambas'])if($(id))$(id).disabled=true;
  if(globalThis._PY_FRESCOS===false)return;
  const destino=$('py-destino')?.value||'DISPERSION';
  let sem;try{sem='S'+pySemanaSel('py');}catch(e){$('py-prev').innerHTML=`<div class="fhint" style="color:var(--red)">${esc(e.message)}</div>`;return;}
  let {act,fins}=pyCandidatos($('py-d1').value,$('py-d2').value,$('py-periodo').value),avisoCero='',avisos='',sinSueldo='';
  try{
    const dd1=$('py-d1').value,dd2=$('py-d2').value,per=$('py-periodo').value;
    avisos=proyAvisoFechas(sem,dd1,dd2,per)+proyVistaParametros(sem,act,per)+proyVistaBajasSinFiniquito(dd1,dd2,per,fins);
    if(per==='TODOS'){const q=proyQuincenasDeLaSemana(act,sem,dd1,dd2);act=q.act;avisos+=proyVistaQuincenasFuera(q.fuera);}
    sinSueldo=proyVistaSinSueldo(act);
    avisos+=proyVistaDiferenciales(act,sem);
    const versiones=window.PLATINUM_FLOWS?await window.PLATINUM_FLOWS.obtenerVersiones([OBRA.id],sem):null;
    if(versiones)({act,fins}=window.PLATINUM_FLOWS.filtrarAbiertos(act,fins,versiones));
    avisos+=proyVistaFiscales(act,sem); // lo ya cerrado conserva sus importes: no se avisa
    // Créditos activos que este periodo retienen $0: se avisa aunque otro cálculo impida mostrar la proyección.
    if(typeof retAvisoEnCero==='function')avisoCero=retAvisoEnCero(act,sem);
    const audits=await proyLeerFiniquitos(fins);
    if(version!==window._PY_PREVIEW_VERSION||!$('py-prev'))return;
    let m=proyModelo(act,fins,sem,audits);
    m=await isrAplicarAjustes(m,{reunir:true,vista:true});
    m=aguinaldoAplicarModelo(m,globalThis._PY_AGUINALDOS);
    m=jornadaAplicarModelo(m,globalThis._PY_JORNADAS);
    if(window.__PLATINUM_REQUIERE_FLUJO&&!window.PLATINUM_FLOWS)throw Error('El módulo de coordinación no cargó. Recarga la plataforma.');
    if(window.PLATINUM_FLOWS)m=await window.PLATINUM_FLOWS.versionarModelo(m,{obras:[OBRA.id],sem,periodo:$('py-periodo').value,desde:$('py-d1').value,hasta:$('py-d2').value,versiones});
    if(version!==window._PY_PREVIEW_VERSION||!$('py-prev'))return;
    // Previsión sólo en dispersión (centros configurados): la vista del contratista no la muestra.
    if(destino==='CONTRATISTA')m=proySinPrevision(m);
    const sirocVista=proySirocResumen(m);
    const inc=m.filas.reduce((s,x)=>s+x.incidencias,0),creditos=m.filas.reduce((s,x)=>s+x.creditos,0),otras=redondearCentavos(m.filas.reduce((s,x)=>s+(Number(x.otras)||0),0));
    const ag=m.filas.filter(x=>x.aguinaldo),agBruto=redondearCentavos(ag.reduce((s,x)=>s+x.aguinaldo.bruto,0)),agIsr=redondearCentavos(ag.reduce((s,x)=>s+x.aguinaldo.isr,0));
    const agFaltan=aguinaldoSinFila(m,globalThis._PY_AGUINALDOS,{periodo:$('py-periodo').value}).concat(jornadaSinFila(m,globalThis._PY_JORNADAS,{periodo:$('py-periodo').value}));
    const jo=m.filas.filter(x=>x.jornada),joBruto=redondearCentavos(jo.reduce((s,x)=>s+x.jornada.bruto,0)),joIsr=redondearCentavos(jo.reduce((s,x)=>s+x.jornada.isr,0)),joExento=redondearCentavos(jo.reduce((s,x)=>s+x.jornada.exento,0));
    const tienePrevision=proyTienePrevision(m),previsionTotal=redondearCentavos(m.filas.reduce((s,x)=>s+proyTresImportes(x).prevision,0));
    $('py-prev').innerHTML=sinSueldo+`<div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
      <div class="stat g" style="flex:1"><div class="n">${m.filas.length}</div><div class="l">Trabajadores · incluye ${fins.length} finiquitos</div></div>
      ${tienePrevision?`<div class="stat a" style="flex:1"><div class="n">$${money(redondearCentavos(m.neto-previsionTotal))}</div><div class="l">Sueldo registrado menos retenciones</div></div>
      <div class="stat b" style="flex:1"><div class="n">$${money(previsionTotal)}</div><div class="l">Previsión social</div></div>`:`<div class="stat a" style="flex:1"><div class="n">$${money(inc)}</div><div class="l">Descuentos por incidencias</div></div>
      <div class="stat b" style="flex:1"><div class="n">$${money(creditos)}</div><div class="l">Créditos · no reducen importe del contratista</div></div>
      ${otras?`<div class="stat b" style="flex:1"><div class="n">$${money(otras)}</div><div class="l">Préstamos y otros descuentos · no reducen importe del contratista</div></div>`:''}`}
      <div class="stat b" style="flex:1"><div class="n">$${money(tienePrevision?m.neto:destino==='CONTRATISTA'?m.costo:m.neto)}</div><div class="l">${tienePrevision?'Neto total a pagar':destino==='CONTRATISTA'?'Total para contratista · sin previsión social':'Total para dispersión · incluye previsión social aparte'}</div></div>
      ${ag.length?`<div class="stat g" style="flex:1"><div class="n">$${money(agBruto)}</div><div class="l">Aguinaldo bruto · ${ag.length} trabajador(es) · ISR $${money(agIsr)} · ${destino==='CONTRATISTA'?'columna aparte, no suma al costo':'neto incluido en el total'}</div></div>`:''}
      ${jo.length?`<div class="stat g" style="flex:1" data-py-jornada><div class="n">$${money(joBruto)}</div><div class="l">Horas extra y descansos laborados · ${jo.length} trabajador(es) · exento $${money(joExento)} · ISR $${money(joIsr)} · ${destino==='CONTRATISTA'?'columna aparte, no suma al costo':'neto incluido en el total'}</div></div>`:''}
    </div>${avisos}${isrQVistaPendientes(m)}${isrAVistaPendientes(m)}${isrQVistaResumen(m)}${isrAVistaResumen(m)}${isrMVistaResumen(m)}${isrSVistaResumen(m)}${proyVistaIngresos(m)}${proyVistaNoAlcanzo(m)}${avisoCero}${sirocVista.html}${proyVistaTresImportes(m)}${aguinaldoVistaComponentes(m)}${agFaltan.length?`<div class="fhint" style="color:var(--red);margin-top:8px">${agFaltan.length} aplicación(es) de aguinaldo, horas extra o descansos laborados de este periodo no tienen fila de nómina. Corrige las horas o descansos en el calendario de la ficha; si es aguinaldo aplicado en una versión anterior, pide a administración que lo retire.</div>`:''}`;
    for(const id of ['py-btn','py-ambas'])if($(id))$(id).disabled=window._PROY_EXPORTANDO||!m.filas.length||agFaltan.length>0||!sirocVista.listo||!!m.isr_pendientes?.length||m.filas.some(f=>f.ingreso_por_confirmar);
  }catch(e){
    if(version!==window._PY_PREVIEW_VERSION||!$('py-prev'))return;
    $('py-prev').innerHTML=`<div class="fhint" style="color:var(--red)">${esc(typeof textoError==='function'?textoError(e):e.message)}</div>`+sinSueldo+avisos+avisoCero;
  }
}
/* Un activo sin sueldo en su ficha entra a la nómina con $0.00: se dice quién es antes de pagar, de exportar y de fotografiar. */
function proySinSueldo(act){return (act||[]).filter(w=>!(Number(w.sal_semanal)>0));}
function proyNombresSinSueldo(xs){return xs.slice(0,12).map(w=>`#${w.no_trab??'s/n'} ${fullName(w)}`).join(', ')+(xs.length>12?` y ${xs.length-12} más`:'');}
function proyVistaSinSueldo(act){
  const xs=proySinSueldo(act);if(!xs.length)return '';
  return `<div class="fhint" role="alert" data-py-sin-sueldo style="color:var(--red);background:var(--red-bg);border-radius:8px;padding:9px 11px;margin-bottom:10px"><b>Sin sueldo registrado: ${esc(proyNombresSinSueldo(xs))}.</b> ${xs.length===1?'Entra':'Entran'} en $0.00, así que el total sale más bajo. Captura el sueldo en su ficha antes de generar la nómina.</div>`;
}
/* Antes de fotografiar la semana. false = la persona prefirió corregir primero. */
async function proyConfirmaSinSueldo(act){
  const xs=proySinSueldo(act);
  return !xs.length||confirm(`Sin sueldo registrado: ${proyNombresSinSueldo(xs)}.\n\nLa fotografía ${xs.length===1?'lo':'los'} dejaría en $0.00 y el total de la nómina saldría más bajo.\n\n¿Tomarla de todos modos? Cancela para capturar primero el sueldo en la ficha.`);
}
/* Las personas salen de las fechas y sus descuentos del número de semana: si no corresponden, se avisa y se corrige con un botón. */
function proyAvisoFechas(sem,d1,d2,periodo){
  if(window.PLATINUM_PERIODOS?.estricto(OBRA))return '';
  const n=parseInt(String(sem).replace(/\D/g,''));
  let r;try{r=semRange(n,periodo==='QUINCENAL'?'QUINCENAL':undefined);}catch(e){
    if(periodo!=='QUINCENAL'||!d1||!d2)return '';
    // Número fuera del calendario: valen las fechas de su semana (como las guarda la fotografía, S39) o las de la quincena que paga; otras no son suyas.
    const suyas=lee=>{try{const [a,b]=lee();return a===d1&&b===d2;}catch(_){return false;}};
    if(suyas(()=>semRange(n))||suyas(()=>{const c=calendarioNominaDe({obra_id:OBRA?.id,periodo_pago:'QUINCENAL'},sem);return [c.desde,c.hasta];}))return '';
    const q=window.PLATINUM_PERIODOS?.porRango?.(OBRA?.id,d1,d2,'QUINCENAL');
    return `<div class="fhint" data-py-fechas style="color:var(--red);margin-top:8px">Las fechas elegidas ${q?`son las de la quincena ${esc(q.semana)}, no`:'no son'} las del número ${esc(n)}. Los descuentos se toman por el número.${q?` <button type="button" class="btn" style="padding:3px 9px" onclick="$('py-sem').value='${esc(q.semana)}';semSincroniza('py-sem','py-d1','py-d2',pyPreview)">Usar el número ${esc(q.semana)}</button>`:''}</div>`;}
  if(r[0]===d1&&r[1]===d2)return '';
  return `<div class="fhint" data-py-fechas style="color:var(--red);margin-top:8px">Las fechas elegidas no son las de la ${/^\d{4}$/.test(String(sem).slice(1))?'quincena':'semana'} ${esc(String(sem).slice(1))} (${fmtD(r[0])} al ${fmtD(r[1])}). Los descuentos y diferenciales se toman por el número y el personal por las fechas. <button type="button" class="btn" style="padding:3px 9px" onclick="semSincroniza('py-sem','py-d1','py-d2',pyPreview)">Usar las fechas del número</button></div>`;
}
/* Nómina con días propios (Parámetros de nómina): qué se está calculando, con qué fecha fiscal y qué falta revisar. */
function proyPeriodoParametros(sem){
  const p=typeof window!=='undefined'&&OBRA?window.PLATINUM_PERIODOS?.resolver?.(OBRA.id,{semana:parseInt(String(sem).replace(/\D/g,'')),periodicidad:'SEMANAL'}):null;
  return p?.parametros?p:null;
}
function proyVistaParametros(sem,act,periodo){
  if(periodo==='QUINCENAL')return '';
  return proyVistaParametrosCentro(sem,act.filter(w=>!periodoPropioDe(w,sem)))+proyVistaPropios(sem,act);
}
/* Quiénes llevan otros días, otro pago u otras reglas que su centro en esta nómina, agrupados por lo que llevan. */
function proyGruposPropios(sem,act){
  const g=new Map();
  for(const w of act){const q=periodoPropioDe(w,sem);if(!q)continue;const x=q.parametros||{},k=[q.desde,q.hasta,q.fecha_pago,x.subsidio,x.prestamos,x.dias_laborables].join('|');if(!g.has(k))g.set(k,{p:q,dias:Math.round((retFecha(q.hasta)-retFecha(q.desde))/86400000)+1,ws:[]});g.get(k).ws.push(w);}
  return [...g.values()].sort((a,b)=>b.ws.length-a.ws.length);
}
function proyVistaPropios(sem,act){
  const gs=proyGruposPropios(sem,act);if(!gs.length)return '';
  const de=ws=>{const m=new Map();for(const w of ws){const c=(w.contratista||'').trim()||'Sin contratista';m.set(c,(m.get(c)||0)+1);}return [...m].sort((a,b)=>b[1]-a[1]).map(([c,n])=>`${c} (${n})`).join(', ');};
  return `<div class="fhint" data-py-propios style="margin-top:8px;color:var(--txt)">${gs.map(({p,dias,ws})=>`<b>${ws.length} persona${ws.length===1?' lleva':'s llevan'} ${dias} días propios</b> (${fmtD(p.desde)} al ${fmtD(p.hasta)}), se paga el ${fmtD(p.fecha_pago)}${p.parametros?.subsidio==='NO'?', sin subsidio al empleo':''}: ${esc(de(ws))}.`).join('<br>')}${typeof PLATINUM_PARAMETROS==='undefined'?'':' <button type="button" class="btn" style="padding:3px 9px" onclick="PLATINUM_PARAMETROS.abrir()">Ver parámetros</button>'}</div>`;
}
function proyVistaParametrosCentro(sem,act){
  const p=proyPeriodoParametros(sem),abrir=t=>typeof PLATINUM_PARAMETROS==='undefined'?'':` <button type="button" class="btn" style="padding:3px 9px" onclick="PLATINUM_PARAMETROS.abrir()">${t}</button>`;
  if(!p){
    let r;try{r=semRange(parseInt(String(sem).replace(/\D/g,'')));}catch(e){return '';}
    return r[0].slice(0,4)===r[1].slice(0,4)?'':`<div class="fhint" data-py-cambio-anio role="alert" style="margin-top:8px;color:var(--amber)"><b>Esta semana cruza el cambio de año (${fmtD(r[0])} al ${fmtD(r[1])}) y se está calculando completa, de siete días.</b> Si se paga en dos nóminas, configúrala antes de generar.${abrir('Parámetros de nómina')}</div>`;
  }
  const ws=act.filter(w=>periodoPago(w)==='SEMANAL'),mano=ws.filter(w=>sueldoPeriodoDiferencia(w,calendarioConParametros(w,sem))!==0);
  return `<div class="fhint" data-py-parametros style="margin-top:8px;color:var(--txt)"><b>Nómina de ${p.parametros.dias_pago} días</b> (${fmtD(p.desde)} al ${fmtD(p.hasta)}), se paga el ${fmtD(p.fecha_pago)}. Sueldo, ISR, subsidio, IMSS y créditos van por esos días${p.parametros.subsidio==='NO'?', <b>sin subsidio al empleo</b>':''}.${mano.length?` ${mano.length} persona${mano.length===1?' tiene':'s tienen'} un neto capturado distinto al del cálculo: su diferencia se paga en proporción a los días.`:''}${abrir('Ver parámetros')}</div>`;
}
/* Valores fiscales del día de pago: cuáles faltan por capturar, quién quedó debajo del salario mínimo de ese día, a cuántos se les
   recalculó el neto con esos valores y quién tiene en su ficha un neto menor al de su salario. La ficha calcula el neto con los valores
   del día en que se cambia: por eso se dice desde cuándo actualizar un salario. Son avisos: no cambian importes ni detienen la nómina. */
function proyVistaFiscales(act,sem){
  const dias=new Map(),NETO=clavesDelNeto(),creditos=DESC.filter(x=>x.activo&&x.recurrente&&String(x.tipo||'').toUpperCase()==='INFONAVIT');
  for(const w of act){
    let c;try{c=calendarioNominaDe(w,sem);}catch(e){continue;}
    const d=c?.fecha_pago,sd=Number(w.sd)||0;if(!d)continue;
    let g=dias.get(d);
    if(!g){
      const f=FISC(d),sm=f.sm;void[f.uma,f.tarifa,f.subsidio_pct,f.subsidio_tope_mensual];
      const rige=['SM_GENERAL',...NETO].map(k=>vigenciaFiscal(k,d)?.desde||'').sort().at(-1);
      g={f,sm,rige,bajos:[],alDia:[],suma:0,cortos:[],menos:0};dias.set(d,g);
    }
    // La retención por días se calcula de nuevo con el seguro de daños y, si el crédito va en veces la UMI, con ella.
    if(c.parametros)for(const x of creditos)if(x.trabajador_id===w.id&&infonavitPeriodoParametros(x,w,c)!=null)void[g.f.seg,String(infonavitCreditoAFecha(x,c.hasta).modalidad||'').toUpperCase()==='VSM_UMI'&&g.f.umi];
    if(sd>0&&sd<g.sm){g.bajos.push(w);continue;}
    const neto=redondearCentavos(Number(w.sal_semanal)||0);if(periodoPago(w)==='QUINCENAL'||!(neto>0)||!(sd>0))continue;
    // Un neto calculado por la plataforma se paga con los valores de este día (el que va por días ya lo dice en su recuadro).
    if(netoSeRecalcula(w,d)){const mas=c.parametros?0:redondearCentavos(sueldoPeriodoSemanal(w,c)-neto);if(Math.abs(mas)>=1){g.alDia.push(w);g.suma=redondearCentavos(g.suma+mas);}continue;}
    // Los demás cobran el de su ficha; por días sólo cuenta la parte que el motor toma como capturada a mano.
    const porDias=c.parametros&&sueldoPeriodoSemanal(w,c)!==neto,dif=redondearCentavos(porDias?-sueldoPeriodoDiferencia(w,c):nominaSemanal(w,{faltas:0,fecha:d}).neto-neto);
    if(dif>=(porDias?.01:1)){g.cortos.push(w);g.menos=redondearCentavos(g.menos+dif);}
  }
  const gente=n=>n===1?'1 persona tiene':n+' personas tienen';
  const quienes=ws=>esc(ws.slice(0,12).map(w=>'#'+(w.no_trab??'—')).join(', '))+(ws.length>12?` y ${ws.length-12} más`:'');
  const aviso=(tipo,color,html)=>`<div class="fhint" data-py-fiscales="${tipo}" role="alert" style="margin-top:8px;color:var(--${color})">${html}</div>`;
  return [...dias].sort(([a],[b])=>a<b?-1:1).map(([d,g])=>{
    const nombres=ks=>esc(ks.map(k=>FISC.nombres[k]).join(', ')),faltan=g.f.provisional,delNeto=faltan.filter(k=>NETO.includes(k));
    const cuando=g.rige>today()?` y a partir del ${fmtD(g.rige)}, porque la ficha calcula el neto con los valores del día en que la cambias`:'';
    return (faltan.length?aviso('faltan','red',`<b>Falta capturar para el ${fmtD(d)}: ${nombres(faltan)}.</b> Se está usando el último valor registrado; el administrador los captura en Sistema → Valores fiscales.`):'')
    +(g.bajos.length?aviso('minimo','red',`<b>${gente(g.bajos.length)} un salario diario menor al mínimo de $${money(g.sm)} que rige el ${fmtD(d)}.</b> Actualiza en su ficha el salario diario, el SDI y el neto antes de generar ésta, cuando la nómina anterior ya esté autorizada${cuando}: ${quienes(g.bajos)}.`):'')
    +(g.cortos.length?aviso('menor','red',`<b>${gente(g.cortos.length)} en su ficha un neto menor al que da su salario diario: en este periodo se les pagarían $${money(g.menos)} menos entre todos, sin contar faltas.</b> Pasa cuando se sube el salario y no el neto. Revisa su ficha y elige «Usar ese neto»; si es un sueldo pactado, déjalo: ${quienes(g.cortos)}.`):'')
    +(g.alDia.length?aviso('neto','txt',`<b>${g.alDia.length===1?'El neto de 1 persona se recalculó':'El neto de '+g.alDia.length+' personas se recalculó'} con los valores ${delNeto.length?'capturados hasta hoy':'del '+fmtD(d)}: $${money(Math.abs(g.suma))} ${g.suma<0?'menos':'más'} entre todos por el periodo completo, sin faltas.</b> Ya está en estos importes; no hay que cambiar su ficha. Los netos pactados se pagan como están.${delNeto.length?` Puede volver a cambiar cuando se capture lo que falta (${nombres(delNeto)}).`:''}`):'');}).join('');
}
/* Sólo quien ve el control interno salarial puede saber que hay diferenciales sugeridos sin guardar, o guardados con otros días. No bloquea: son
   opcionales. En la segunda quincena el control interno ya puede entrar con el ajuste de ISR, así que no se avisa. */
function proyVistaDiferenciales(act,sem){
  if(!esVip())return '';
  const xs=act.filter(w=>!difDe(w.id,sem)&&difSugerido(w,sem)&&!((w.periodo_pago||'SEMANAL')==='QUINCENAL'&&String(calendarioNominaDe(w,sem)?.desde).endsWith('-16')));
  const mal=act.map(w=>({w,m:difDesfasado(w,sem)})).filter(x=>x.m),suma=f=>'$'+money(redondearCentavos(mal.reduce((s,x)=>s+f(x),0)));
  const otros=mal.length?`<div class="fhint" data-py-diferenciales-dias role="alert" style="margin-top:8px;color:var(--red)"><b>${mal.length===1?'1 diferencial se guardó':mal.length+' diferenciales se guardaron'} con otros días de pago: suma${mal.length===1?'':'n'} ${suma(x=>difDe(x.w.id,sem))} y por los días de hoy ${mal.length===1?'es':'son'} ${suma(x=>x.m)}.</b> Corrígelo${mal.length===1?'':'s'} antes de generar, salvo que ${mal.length===1?'lo hayas':'los hayas'} puesto así a mano: ${esc(mal.slice(0,12).map(x=>'#'+(x.w.no_trab??'—')).join(', '))}${mal.length>12?` y ${mal.length-12} más`:''}. <button type="button" class="btn" style="padding:3px 9px" onclick="openDiferenciales()">Revisar y guardar</button></div>`:'';
  if(!xs.length)return otros;
  return otros+`<div class="fhint" data-py-diferenciales style="margin-top:8px;color:var(--txt)">Hay <b>${xs.length} diferencial${xs.length===1?'':'es'} sugerido${xs.length===1?'':'s'} sin guardar</b> por $${money(redondearCentavos(xs.reduce((s,w)=>s+difSugerido(w,sem),0)))}; no se incluye${xs.length===1?'':'n'} en estos importes. <button type="button" class="btn" style="padding:3px 9px" onclick="openDiferenciales()">Revisar y guardar</button></div>`;
}
function proyVistaQuincenasFuera(todos){
  const fuera=todos.filter(x=>!x.otro_ciclo),otros=todos.filter(x=>x.otro_ciclo),fechas=xs=>[...new Set(xs.map(x=>`${fmtD(x.desde)} al ${fmtD(x.hasta)}`))].join(', ');
  return (fuera.length?`<div class="fhint" data-py-quincena-fuera style="margin-top:8px">${fuera.length} trabajador${fuera.length===1?'':'es'} de quincena no entra${fuera.length===1?'':'n'} en esta semana: su quincena (${fechas(fuera)}) se paga en la semana en que termina.</div>`:'')
    +(otros.length?`<div class="fhint" data-py-quincena-otro-ciclo style="margin-top:8px">${esc(otros.map(x=>`#${x.w.no_trab??'—'} ${fullName(x.w)}`).join(', '))} no entra${otros.length===1?'':'n'}: según su ficha ingresó después de terminar la quincena (${fechas(otros)}).</div>`:'');
}
/* ---------- v12: núcleo compartido de proyección (con fórmulas vivas) ---------- */
/* Dos presentaciones de la MISMA instantánea. No recalculan salario, ISR,
   incidencias ni créditos: usan los importes que ya guarda el motor. */
function proySelector(id){
  return `<div class="sect" style="margin-top:14px">Destino de la proyección</div>
    <select id="${id}" onchange="${id==='py-destino'?'pyPreview()':''}">
      <option value="CONTRATISTA">Para presentar al contratista</option>
      <option value="DISPERSION" selected>Para dispersión de nómina</option>
    </select>
    <div class="fhint">Cuando hay previsión social, ambas presentaciones muestran registrado menos retenciones, previsión y neto total a pagar. En las demás nóminas se conserva el formato por destino. La hoja RETENCIONES mantiene el desglose completo; no se descuentan impuestos ni créditos dos veces.</div>`;
}
/* Clave operativa del periodo de un selector. En centros con calendario documental exige un periodo NOI resuelto
   (identificador, fechas y clave del mismo intervalo); en los demás conserva «No. de semana». */
function pySemanaSel(x='py'){
  const p=window.PLATINUM_PERIODOS?.seleccionado(x);
  return p?String(p.semana):String($(x+'-sem')?.value||semObra());
}
/* Rótulo visible del periodo (NOI n en centros documentados; SEMANA n en los demás). */
function pyRotuloSel(x='py'){
  const p=window.PLATINUM_PERIODOS?.seleccionado(x);
  return p?window.PLATINUM_PERIODOS.rotulo(p)+(p.periodicidad==='QUINCENAL'?' QUINCENAL':''):'SEMANA '+String($(x+'-sem')?.value||semObra());
}
function proyRetenciones(w,sem){
  const P=perDePeriodo(w,sem), d=retencionesDePeriodo(w,sem);
  return d.ds.map(x=>{
    const ev=x.recurrente?retencionAplicadaPeriodo(x,w,sem,P):{monto:Number(x.monto)||0,estado:'NORMAL',extra:0};
    const tipo=String(x.tipo||'').toUpperCase();
    const clase=['INFONAVIT','FONACOT'].includes(tipo)?'CREDITO':['FALTA','INCIDENCIA'].includes(tipo)?'INCIDENCIA':'OTRA';
    return {w,tipo,clase,monto:redondearCentavos(ev.monto),estado:ev.estado,
      motivo:(x.motivo||tipo)+(ev.extra?` · Días extra: $${money(ev.extra)}`:''),origen:x.recurrente?'CRÉDITO / AJUSTE SEMANAL':'INCIDENCIA GUARDADA'};
  });
}
async function proyLeerFiniquitos(fins){
  if(!fins.length)return [];
  const out=[];
  // Consulta filtrada y paginada. No trae toda la bitácora ni calcula un
  // crédito semanal para un finiquito cuyo proporcional ya fue aplicado.
  for(let i=0;i<fins.length;i+=100){
    const {data,error}=await fetchAllRows(()=>sb.from('auditoria_calculos_vigentes')
      .select('id,obra_id,trabajador_id,periodo,entradas,resultado,monto_aplicado,created_at')
      .in('trabajador_id',fins.slice(i,i+100).map(w=>w.id)).eq('tipo_calculo','FINIQUITO_APLICADO').order('created_at',{ascending:false}));
    if(error)throw Error('No se pudo consultar el desglose de finiquitos: '+error.message);
    // Los primeros registros guardaban la fecha de captura en periodo. La baja real
    // ya está en entradas.fecha_calculo; no se recalcula ni se modifica la bitácora.
    out.push(...(data||[]).map(a=>({...a,periodo_captura:a.periodo,
      periodo:/^\d{4}-\d{2}-\d{2}$/.test(a.entradas?.fecha_calculo||'')?a.entradas.fecha_calculo:a.periodo})));
    const hr=await fetchAllRows(()=>sb.from('historial_laboral_efectivo')
      .select('id,obra_id,trabajador_id,datos_despues,fecha')
      .in('trabajador_id',fins.slice(i,i+100).map(w=>w.id)).eq('accion','AJUSTE_FINIQUITO_NOI')
      .order('fecha',{ascending:false}));
    if(hr.error)throw Error('No se pudieron consultar los ajustes de finiquitos NOI: '+hr.error.message);
    for(const h of hr.data||[]){
      const r=h.datos_despues||{};
      if(r.version!=='AJUSTE_NOI_CONCEPTOS_V1'||!r.periodo||!r.resultado||r.monto_aplicado==null)continue;
      out.push({id:'hist-'+h.id,obra_id:h.obra_id,trabajador_id:h.trabajador_id,
        periodo:r.periodo,monto_aplicado:r.monto_aplicado,resultado:r.resultado,created_at:h.fecha});
    }
  }
  return out.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))||String(b.id||'').localeCompare(String(a.id||'')));
}
function proyFiniquito(w,audits){
  const neto=redondearCentavos(Number(w.monto_finiquito)||0);
  const a=audits.find(x=>x.trabajador_id===w.id&&x.obra_id===w.obra_id&&x.periodo===w.fecha_baja&&
    x.monto_aplicado!=null&&redondearCentavos(Number(x.monto_aplicado))===neto);
  const creditos=DESC.filter(d=>d.trabajador_id===w.id&&['INFONAVIT','FONACOT'].includes(String(d.tipo||'').toUpperCase()));
  const r=a&&a.resultado||{}, items=[];
  for(const tipo of ['INFONAVIT','FONACOT']){
    const key=tipo.toLowerCase(), valor=r[key];
    if(valor==null&&creditos.some(d=>String(d.tipo||'').toUpperCase()===tipo)){
      throw Error(`Falta el desglose ${tipo} del finiquito #${w.no_trab} (${fullName(w)}). No se estimará ni duplicará una retención: valida y guarda el desglose del finiquito antes de exportarlo.`);
    }
    const monto=valor==null?0:Number(valor);
    if(!Number.isFinite(monto)||monto<0)throw Error(`Retención ${tipo} inválida en el finiquito #${w.no_trab}.`);
    if(monto>0)items.push({w,tipo,clase:'CREDITO',monto:redondearCentavos(monto),estado:'APLICADO',
      motivo:'Proporcional retenido en el finiquito registrado',origen:'FINIQUITO APLICADO'});
  }
  const credito=redondearCentavos(items.reduce((s,x)=>s+x.monto,0));
  return {w,fin:true,sueldo:redondearCentavos(neto+credito),incidencias:0,creditos:credito,otras:0,prevision:0,
    costo:redondearCentavos(neto+credito),neto,items,fuente:a?'FINIQUITO APLICADO':'NETO GUARDADO SIN CRÉDITO',
    pago:'CHEQUE'};
}
/* Ingreso (alta o reingreso) después del primer día del periodo (simulación semanal 09/12/2026, R-6): antes se pagaba
   la semana completa de la ficha aunque la relación laboral empezara a media semana. Ahora la semana paga sólo los días
   naturales de vigencia, del ingreso al fin del periodo, con el MISMO motor semanal y sin cambiar sus fórmulas: los días
   previos al ingreso entran como días sin pago dentro del periodo (sin séptimo y sin cotización, LSS art. 15), y la
   tarifa de ISR y el subsidio siguen siendo los del periodo semanal de pago, como en las incapacidades. El ajuste respeta
   un sueldo semanal capturado a mano (mismo contrato que descuentoFaltasSemanal: sueldo − (neto completo − neto
   con vigencia)). En la quincena no hay un caso NOI documentado que fije la regla: no se paga completa en silencio ni se
   recorta por cuenta propia. Se propone la parte de los días trabajados y una persona confirma el importe
   (proyIngresoParcial); mientras falte esa confirmación, la proyección no se exporta ni se fotografía. */
function proyInicioVigencia(w,desde,hasta){
  const alta=String(w.fecha_alta||'').slice(0,10),re=String(w.fecha_reingreso||'').slice(0,10);
  const ini=re&&re>=desde&&re<=hasta?re:(alta>=desde&&alta<=hasta?alta:'');
  return ini&&ini>desde?ini:'';
}
function proySueldoPeriodo(w,sw){
  const esp=sw?calendarioConParametros(w,sw):null,completo=esp?sueldoPeriodoSemanal(w,esp):sw?sueldoDelPeriodo(w,sw):redondearCentavos(Number(w.sal_semanal)||0);
  if(!sw||!(w.fecha_alta||w.fecha_reingreso))return {sueldo:completo};
  const p=esp||calendarioNominaDe(w,sw),ini=p&&proyInicioVigencia(w,p.desde,p.hasta);
  if(!ini)return {sueldo:completo};
  if(String(w.periodo_pago||'SEMANAL').toUpperCase()!=='SEMANAL')return proyIngresoParcial(w,p,ini,completo,sw);
  const sinVigencia=Math.round((retFecha(ini)-retFecha(p.desde))/86400000),dias=p.dias-sinVigencia;
  const op=esp?{faltas:0,dias:p.dias,parametros:p.parametros,fecha:p.fecha_pago}:{faltas:0,desde:p.desde};
  const N=nominaSemanal(w,op),V=nominaSemanal(w,{...op,incapacidadIMSS:sinVigencia});
  const base=completo||N.neto;
  return {sueldo:redondearCentavos(Math.max(0,base-(N.neto-V.neto))),vigencia:{desde:ini,hasta:p.hasta,dias,
    sueldo_semana_completa:completo,criterio:'DIAS_NATURALES_DESDE_INGRESO_PERIODO_SEMANAL'}};
}
/* Ingreso a media quincena: importe confirmado por una persona. La confirmación vale mientras no cambien la fecha de
   ingreso ni el sueldo registrado; si cambian, se vuelve a pedir. */
function proyIngresoParcial(w,p,ini,completo,sw){
  const dias=Math.round((retFecha(p.hasta)-retFecha(ini))/86400000)+1,total=Math.round((retFecha(p.hasta)-retFecha(p.desde))/86400000)+1;
  const base={desde:ini,hasta:p.hasta,dias,dias_periodo:total,sueldo_periodo_completo:completo},propuesto=redondearCentavos(completo*dias/total);
  const c=(globalThis._PY_INGRESOS_PARCIALES||[]).find(x=>x.trabajador_id===w.id&&x.desde===p.desde&&x.ingreso===ini
    &&redondearCentavos(Number(x.sueldo_registrado))===completo);
  if(!c)return {sueldo:completo,ingreso_por_confirmar:{...base,propuesto,periodo_desde:p.desde,semana:parseInt(String(sw).replace(/\D/g,''))}};
  return {sueldo:redondearCentavos(Number(c.importe)),vigencia:{...base,opcion:c.opcion,confirmacion:c.id,revision:c.revision,criterio:'IMPORTE_CONFIRMADO_INGRESO_EN_QUINCENA'}};
}
async function proyLeerIngresosParciales(obras){
  const {data,error}=await fetchAllRows(()=>sb.from('nomina_ingresos_parciales').select('*').in('obra_id',obras));
  if(error||!Array.isArray(data))throw Error('No se pudieron consultar los importes confirmados de quienes entraron a media quincena. '+(error?.message||''));
  return data;
}
function proyExigirIngresos(m){
  const faltan=m.filas.filter(f=>f.ingreso_por_confirmar);
  if(faltan.length)throw Error(`Falta confirmar cuánto se paga a quien entró a media quincena: ${faltan.map(f=>`#${f.w.no_trab??'—'} ${fullName(f.w)}`).join(', ')}. Hazlo en Proyección de nómina, en el recuadro «Entraron a media quincena».`);
  return m;
}
function proyVistaIngresos(m){
  const xs=m.filas.filter(f=>f.ingreso_por_confirmar||f.vigencia?.confirmacion);if(!xs.length)return '';
  const editar=puedeEditarTrabajador(),texto={DIAS_TRABAJADOS:'días trabajados',COMPLETA:'quincena completa',OTRO:'otro importe'};
  return `<div class="fhint" data-py-ingresos style="margin-top:10px;border:1px solid var(--amber);border-radius:8px;padding:10px 12px;color:var(--txt)"><b>Entraron a media quincena</b><p style="margin:4px 0 8px">Confirma cuánto se le paga a cada persona. La propuesta es el sueldo de la quincena entre sus días, por los días trabajados; si NOI marca otra cantidad, escríbela. Sin confirmar no se puede generar el archivo.</p>${xs.map(f=>{
    const v=f.ingreso_por_confirmar||f.vigencia,id=f.w.id,quien=`<b>#${esc(f.w.no_trab??'—')} ${esc(fullName(f.w))}</b> · ingresó el ${fmtD(v.desde)} · ${v.dias} de ${v.dias_periodo} días · sueldo de la quincena $${money(v.sueldo_periodo_completo)}`;
    if(!f.ingreso_por_confirmar)return `<div style="padding:6px 0;border-top:1px solid var(--line)">${quien}<br>Confirmado: <b>$${money(redondearCentavos(f.isr_mensual?.sueldo_sin_ajuste??f.sueldo))}</b> (${texto[v.opcion]||'otro importe'})${editar?` <button type="button" class="btn" style="padding:3px 9px" onclick="proyIngresoCambiar(${argJs(id)})">Cambiar</button><div id="py-ing-${esc(id)}" hidden>${proyIngresoCampos(f.w,v)}</div>`:''}</div>`;
    return `<div style="padding:6px 0;border-top:1px solid var(--line)">${quien}${editar?`<div id="py-ing-${esc(id)}">${proyIngresoCampos(f.w,v)}</div>`:'<br>Lo confirma una persona con permiso de captura.'}</div>`;}).join('')}</div>`;
}
function proyIngresoCampos(w,v){
  const id=argJs(w.id),prop=redondearCentavos(v.sueldo_periodo_completo*v.dias/v.dias_periodo);
  return `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px"><button type="button" class="btn dark" onclick="proyIngresoGuardar(this,${id},'DIAS_TRABAJADOS')">Pagar ${v.dias} días: $${money(prop)}</button><button type="button" class="btn" onclick="proyIngresoGuardar(this,${id},'COMPLETA')">Pagar completa: $${money(v.sueldo_periodo_completo)}</button><input type="number" min="0.01" step="0.01" id="py-ing-monto-${esc(w.id)}" aria-label="Otro importe" placeholder="Otro importe" style="width:130px"><button type="button" class="btn" onclick="proyIngresoGuardar(this,${id},'OTRO')">Pagar otro importe</button></div>`;
}
function proyIngresoCambiar(id){const e=$('py-ing-'+id);if(e)e.hidden=!e.hidden;}
async function proyIngresoGuardar(btn,id,opcion){
  return unaVez(btn,async()=>{
    const obra=OBRA?.id,w=WORKERS.find(x=>x.id===id);if(!w)return;
    const semana=Number(pySemanaSel('py')),monto=opcion==='OTRO'?redondearCentavos(Number($('py-ing-monto-'+id)?.value)):null;
    if(opcion==='OTRO'&&!(monto>0)){toast('Escribe el importe que se le va a pagar.','err');$('py-ing-monto-'+id)?.focus();return;}
    const {error}=await sb.rpc('control_ingreso_parcial',{p_datos:{obra_id:obra,trabajador_id:id,semana,opcion,importe:monto,sueldo_registrado:redondearCentavos(Number(w.sal_semanal)||0)}});
    if(error){toast('No se guardó: '+error.message,'err');return;}
    if(OBRA?.id!==obra)return;
    toast(`Importe de #${w.no_trab??'—'} confirmado.`,'ok');await pyDatosFrescos();
  });
}
/* ¿La quincena no es de su ciclo de hoy? Entró después de que terminó, o salió dentro o antes de ella (eso lo paga su
   finiquito) y reingresó cuando ya había terminado. */
function proyQuincenaDeOtroCiclo(w,p){
  const f=k=>String(w[k]||'').slice(0,10),baja=f('fecha_baja');
  return f('fecha_alta')>p.hasta||f('fecha_reingreso')>p.hasta&&!!baja&&baja<=p.hasta;
}
/* Con «Todos», una persona de quincena sale únicamente en la semana en que termina su quincena. Antes la misma quincena
   aparecía completa en dos semanas seguidas y podía pagarse dos veces. */
function proyQuincenasDeLaSemana(act,sem,d1,d2){
  const fuera=[],dentro=act.filter(w=>{
    if(String(w.periodo_pago||'SEMANAL').toUpperCase()!=='QUINCENAL')return true;
    const p=calendarioNominaDe(w,sem);if(!p||p.desde<'2026-10-16')return true;
    const paga=p.hasta>=d1&&p.hasta<=d2,otro=paga&&proyQuincenaDeOtroCiclo(w,p);if(paga&&!otro)return true;
    fuera.push({w,desde:p.desde,hasta:p.hasta,...(otro?{otro_ciclo:true}:{})});return false;
  });
  return {act:dentro,fuera};
}
/* Cuando el sueldo no alcanza para todo lo que se debe descontar, sólo se retiene lo disponible. Cada concepto guarda lo
   solicitado, lo retenido y lo que no alcanzó, en este orden: tiempo no trabajado, pensión alimenticia, INFONAVIT,
   FONACOT, otros descuentos y préstamos de la empresa. Con sueldo suficiente la fila queda exactamente igual. */
function proyOrdenRetencion(i){
  if(i.clase==='INCIDENCIA')return 0;
  if(/PENSI[OÓ]N|ALIMENT/i.test(i.motivo||''))return 1;
  return {INFONAVIT:2,FONACOT:3,PRESTAMO:5}[i.tipo]??4;
}
function proyRepartirRetenciones(f){
  const r=redondearCentavos;if(f.fin)return f;
  let x=f;
  if(f.no_alcanzo){const items=f.items.map(({solicitado,no_alcanzo,...i})=>solicitado==null?i:{...i,monto:solicitado});
    const {no_alcanzo,...resto}=f;x=proySumarRetenciones({...resto,items});}
  if(r(x.sueldo+x.prevision-x.incidencias-x.creditos-x.otras)>=0||!x.items?.length)return x;
  let queda=r(x.sueldo+x.prevision+x.items.reduce((s,i)=>s+Math.max(0,-i.monto),0));
  const parte=new Map([...x.items].map((i,n)=>[i,n]).filter(([i])=>i.monto>0)
    .sort(([a,n],[b,k])=>proyOrdenRetencion(a)-proyOrdenRetencion(b)||n-k).map(([i])=>{const m=r(Math.min(i.monto,queda));queda=r(queda-m);return [i,m];}));
  const items=x.items.map(i=>parte.has(i)&&parte.get(i)<i.monto?{...i,monto:parte.get(i),solicitado:i.monto,no_alcanzo:r(i.monto-parte.get(i))}:i);
  return {...proySumarRetenciones({...x,items}),no_alcanzo:r(items.reduce((s,i)=>s+(i.no_alcanzo||0),0))};
}
function proySumarRetenciones(f){
  const r=redondearCentavos,suma=c=>r(f.items.filter(i=>i.clase===c).reduce((s,i)=>s+i.monto,0));
  const incidencias=suma('INCIDENCIA'),creditos=suma('CREDITO'),otras=suma('OTRA');
  return {...f,incidencias,creditos,otras,costo:r(Math.max(0,f.sueldo-incidencias)),neto:r(Math.max(0,f.sueldo+f.prevision-incidencias-creditos-otras))};
}
function proyVistaNoAlcanzo(m){
  const xs=m.filas.filter(f=>f.no_alcanzo>0);if(!xs.length)return '';
  const otros=xs.filter(f=>f.neto>0); // sus horas extra, descansos o aguinaldo se pagan aparte del sueldo
  const tipo={INFONAVIT:'INFONAVIT',FONACOT:'FONACOT',FALTA:'Falta',INCIDENCIA:'Incidencia',PRESTAMO:'Préstamo',OTRO:'Otro descuento'};
  return `<div class="fhint" data-py-no-alcanzo style="margin-top:10px;border:1px solid var(--red);border-radius:8px;padding:10px 12px;color:var(--txt)"><b style="color:var(--red)">A ${xs.length} trabajador${xs.length===1?'':'es'} no le${xs.length===1?'':'s'} alcanza el sueldo para todos sus descuentos</b><p style="margin:4px 0 8px">${otros.length?`Su sueldo queda en $0.00 y sólo se retiene lo que alcanza. ${otros.map(f=>`#${esc(f.w.no_trab??'—')} sí cobra $${money(f.neto)} de horas extra, descansos o aguinaldo`).join('; ')}.`:'Su neto queda en $0.00 y sólo se retiene lo que alcanza.'} Lo que falta no se cobró: acuerda cómo recuperarlo antes de pagarlo al instituto.</p><div style="overflow:auto"><table style="min-width:0"><thead><tr><th>Trabajador</th><th>Descuento</th><th style="text-align:right">Solicitado</th><th style="text-align:right">Retenido</th><th style="text-align:right">No alcanzó</th></tr></thead><tbody>${xs.flatMap(f=>f.items.filter(i=>i.no_alcanzo>0).map(i=>`<tr><td>#${esc(f.w.no_trab??'—')} ${esc(fullName(f.w))}</td><td>${esc(tipo[i.tipo]||i.tipo)}</td><td style="text-align:right">$${money(i.solicitado)}</td><td style="text-align:right">$${money(i.monto)}</td><td style="text-align:right">$${money(i.no_alcanzo)}</td></tr>`)).join('')}</tbody></table></div></div>`;
}
/* Bajas del periodo que todavía no tienen finiquito aplicado: no salen en nómina ni como finiquito. */
function proyVistaBajasSinFiniquito(d1,d2,periodo,fins){
  const ids=new Set(fins.map(w=>w.id)),sin=asSinServicioSemana(d1);
  const xs=WORKERS.filter(w=>w.estatus==='BAJA'&&(([a,b])=>w.fecha_baja>=a&&w.fecha_baja<=b)(rangoPropioDe(w,d1,d2))&&!ids.has(w.id)&&!sin.has(w.id)&&(periodo==='TODOS'||(w.periodo_pago||'SEMANAL')===periodo));
  return xs.length?`<div class="fhint" data-py-bajas style="color:var(--amber);margin-top:8px"><b>${xs.length} baja${xs.length===1?'':'s'} de este periodo no aparece${xs.length===1?'':'n'}</b> porque falta aplicar su finiquito, que incluye los días trabajados: ${esc(xs.map(w=>`#${w.no_trab??'—'} ${fullName(w)}`).join(', '))}.</div>`:'';
}
/* semDe (opcional): semana propia del centro de cada trabajador. Con varios centros («Por contratista») el mismo
   periodo tiene un número distinto en cada uno (p. ej. S35 en ADMON SEMANAL = S36 en INFONAVIT); diferenciales,
   incidencias y créditos se guardan con el número de su centro. */
function proyModelo(act,fins,sem,audits=[],semDe=null){
  const suma=xs=>redondearCentavos(xs.reduce((s,x)=>s+x.monto,0));
  const normales=act.map(w=>{
    const sw=(semDe&&semDe(w))||sem;
    const items=proyRetenciones(w,sw), {sueldo,vigencia,ingreso_por_confirmar}=proySueldoPeriodo(w,sw);
    const incidencias=suma(items.filter(x=>x.clase==='INCIDENCIA')),creditos=suma(items.filter(x=>x.clase==='CREDITO')),
      otras=suma(items.filter(x=>x.clase==='OTRA')),prevision=redondearCentavos(difDe(w.id,sw));
    const tieneCuenta=String(w.cuenta||'').toUpperCase()!=='CREAR'&&String(w.cuenta||'').replace(/\D/g,'').length>=6||String(w.clabe||'').replace(/\D/g,'').length>=10;
    const suyo=periodoPropioDe(w,sw); // días propios de esa persona: la fotografía y la conciliación los conservan
    return proyRepartirRetenciones({w,fin:false,sueldo,...(suyo?{periodo_propio:{desde:suyo.desde,hasta:suyo.hasta,dias:calendarioNominaDe(w,sw).dias,fecha_pago:suyo.fecha_pago}}:{}),...(vigencia?{vigencia}:{}),...(ingreso_por_confirmar?{ingreso_por_confirmar}:{}),incidencias,creditos,otras,prevision,motor_nomina:motorNominaDe(w),motor_config:motorNominaConfiguracion(w),
      costo:redondearCentavos(Math.max(0,sueldo-incidencias)),
      neto:redondearCentavos(Math.max(0,sueldo+prevision-incidencias-creditos-otras)),items,
      pago:!tieneCuenta?'POR DEFINIR':(w.forma_pago||'TRANSFERENCIA')==='TRANSFERENCIA'?'TRANSFERENCIA':'CHEQUE',sinCuenta:!tieneCuenta});
  });
  const bajas=fins.map(w=>({...proyFiniquito(w,audits),pago:finTransDe(w,(semDe&&semDe(w))||sem)?'TRANSFERENCIA':'CHEQUE'}));
  const filas=[...normales,...bajas],esp=act.filter(w=>!periodoPropioDe(w,(semDe&&semDe(w))||sem)).map(w=>calendarioConParametros(w,(semDe&&semDe(w))||sem)).find(Boolean);
  return {filas,items:filas.flatMap(x=>x.items),act,fins,sem,...(semDe?{semDe}:{}),motores_esquema:1,
    ...(esp?{periodo_nomina:{desde:esp.desde,hasta:esp.hasta,dias:esp.dias,fecha_pago:esp.fecha_pago}}:{}),
    costo:redondearCentavos(filas.reduce((s,x)=>s+x.costo,0)),neto:redondearCentavos(filas.reduce((s,x)=>s+x.neto,0))};
}
/* Dispersión compacta: el motor sigue siendo la única fuente de los importes.
   Las deducciones se consultan en RETENCIONES, no se vuelven a descontar aquí. */
function proyTransferenciaOtroBanco(w){
  const banco=String(w.banco||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
  const clabe=String(w.clabe||'').replace(/\D/g,'');
  if(/^\d{18}$/.test(clabe))return clabe.slice(0,3)!=='012';
  if(/BBVA|BANCOMER/.test(banco)||/^0?12$/.test(banco))return false;
  return !!banco&&!/^(?:—|-|N\/A|SIN BANCO|SIN ASIGNAR|POR DEFINIR|PENDIENTE|CREAR)$/.test(banco);
}
/* Importes de la misma fotografía. El neto registrado ya incluye los impuestos
   ordinarios y las retenciones del periodo: no se vuelven a calcular aquí. */
function proyTresImportes(x){
  const prevision=Number(x.prevision??0),neto=Number(x.neto);
  if(!Number.isFinite(prevision))throw Error('Previsión social inválida. Revisa el diferencial antes de exportar.');
  if(!Number.isFinite(neto))throw Error('Neto inválido. Revisa el modelo antes de exportar.');
  const p=redondearCentavos(prevision),n=redondearCentavos(neto);
  return {registrado:redondearCentavos(n-p),prevision:p,neto:n};
}
function proyTienePrevision(modelo){
  return modelo.filas.map(proyTresImportes).some(x=>x.prevision!==0);
}
function proyVistaTresImportes(modelo){
  if(!proyTienePrevision(modelo))return '';
  const total={registrado:0,prevision:0,neto:0};
  const grupo=x=>x.fin?(x.pago==='TRANSFERENCIA'?1:3):x.sinCuenta?4:x.pago==='TRANSFERENCIA'?0:2;
  const orden=[...modelo.filas].sort((a,b)=>grupo(a)-grupo(b)||(Number(a.w.no_trab)||0)-(Number(b.w.no_trab)||0));
  const filas=orden.map(x=>{const m=proyTresImportes(x);for(const k of Object.keys(total))total[k]+=m[k];return `<tr><td>${esc(x.w.no_trab??'')}</td><td>${esc(fullName(x.w))}</td><td>$${money(m.registrado)}</td><td>$${money(m.prevision)}</td><td>$${money(m.neto)}</td></tr>`;});
  return `<div style="overflow:auto;max-height:38vh;margin-top:12px"><table><thead><tr><th>No.</th><th>Nombre completo</th><th>Sueldo registrado menos retenciones</th><th>Previsión social</th><th>Neto total a pagar</th></tr></thead><tbody>${filas.join('')}</tbody><tfoot><tr><th colspan="2">TOTAL GENERAL</th><th>$${money(redondearCentavos(total.registrado))}</th><th>$${money(redondearCentavos(total.prevision))}</th><th>$${money(redondearCentavos(total.neto))}</th></tr></tfoot></table></div>`;
}
function proyColumnaPrevision(tabla,filas,totales,pos=tabla.rows[2].length-1){
  const importes=new Map(filas.map(({r,x})=>[r,proyTresImportes(x)]));
  if(![...importes.values()].some(x=>x.prevision!==0))return null;
  const pago=tabla.rows[2].length-1,formulas=[],encabezados=['SUELDO REGISTRADO MENOS RETENCIONES','PREVISIÓN SOCIAL','NETO TOTAL A PAGAR'];
  tabla.rows.forEach((row,i)=>{
    const m=importes.get(i+1);
    if(i===2)row.splice(6,pago-6,...encabezados);
    else if(row.length>6)row.splice(6,pago-6,...(m?[m.registrado,m.prevision,m.neto]:[0,0,0]));
    const st=tabla.styles[i];if(Array.isArray(st)){const base=st[6];st.splice(6,pago-6,...Array.from({length:3},()=>({...base,alignment:{...base?.alignment,indent:1}})));}
    if(m)formulas.push(['I'+(i+1),`G${i+1}+H${i+1}`]);
  });
  for(const {r,datos} of totales){
    for(const [c,k] of [[6,'registrado'],[7,'prevision'],[8,'neto']]){
      tabla.rows[r-1][c]=redondearCentavos(datos.reduce((s,n)=>s+(importes.get(n)?.[k]||0),0));
      const col=XLSX.utils.encode_col(c),ranges=[];let a=null,b=null;
      for(const n of datos){if(a==null)a=b=n;else if(n===b+1)b=n;else{ranges.push(`${col}${a}:${col}${b}`);a=b=n;}}
      if(a!=null)ranges.push(`${col}${a}:${col}${b}`);
      formulas.push([col+r,ranges.length?`SUM(${ranges.join(',')})`:'0']);
    }
  }
  tabla.widths.splice(6,pago-6,24,18,22);
  const recolocar=(c,final)=>c<6?c:c>=pago?c+9-pago:final?8:6;
  tabla.merges.forEach(m=>{m.s.c=recolocar(m.s.c,false);m.e.c=recolocar(m.e.c,true);});
  return {col:'H',formulas,compacto:true};
}
function buildProyDispersionWS({titulo,sub,pie,colB,modelo}){
  const cols=['NO.',colB==='OBRA'?'OBRA':'CONTRATISTA','NOMBRE COMPLETO','CLABE','CUENTA','BANCO','SUELDO REGISTRADO / FINIQUITO','NETO A PAGAR','FORMA DE PAGO'];
  const rows=[[titulo],[sub],cols],styles=[{...ST.title,font:{...ST.title.font,sz:12},alignment:{...ST.title.alignment,wrapText:true}},ST.sub,ST.head];
  const hs=[{hpt:42},{hpt:24},{hpt:44}],merges=[],dataRows=[],fx=[],previsionFilas=[],previsionTotales=[];
  const bVal=w=>colB==='OBRA'?(OBRAS.find(o=>o.id===w.obra_id)?.nombre||''):w.contratista||'';
  const orden=(a,b)=>(colB==='OBRA'?String(bVal(a.w)).localeCompare(String(bVal(b.w)),'es'):0)
    ||(Number(a.w.no_trab)||0)-(Number(b.w.no_trab)||0);
  const suma=(rs,col)=>{
    if(!rs.length)return '0';
    const bloques=[];let a=rs[0],b=a;
    for(const r of rs.slice(1)){if(r===b+1)b=r;else{bloques.push(`${col}${a}:${col}${b}`);a=b=r;}}
    bloques.push(`${col}${a}:${col}${b}`);return `SUM(${bloques.join(',')})`;
  };
  // 09/12/2026 (R-13): un neto en cero (p. ej. incapacidad toda la semana) no es un pago: no entra a transferencias ni
  // cheques. Queda en su propia sección «SIN PAGO», igual que el servidor trata la obligación de importe 0
  // (control_saldos_pago: SIN_OBLIGACION; conciliación semanal: SIN_IMPORTE). La fotografía y su método no cambian.
  const sinPago=x=>Number.isFinite(x.neto)&&x.neto<=0;
  const secciones=[
    ['NÓMINA POR TRANSFERENCIA',x=>!sinPago(x)&&!x.fin&&!x.sinCuenta&&x.pago==='TRANSFERENCIA'],
    ['FINIQUITOS POR TRANSFERENCIA',x=>!sinPago(x)&&x.fin&&x.pago==='TRANSFERENCIA'],
    ['NÓMINA POR CHEQUE',x=>!sinPago(x)&&!x.fin&&!x.sinCuenta&&x.pago==='CHEQUE'],
    ['FINIQUITOS POR CHEQUE',x=>!sinPago(x)&&x.fin&&x.pago==='CHEQUE'],
    ['NÓMINA SIN CUENTA · POR DEFINIR',x=>!sinPago(x)&&!x.fin&&x.sinCuenta],
    ['SIN PAGO · NETO EN CERO',sinPago]
  ];
  for(const [nombre,elegir] of secciones){
    const grupo=modelo.filas.filter(elegir).sort(orden);if(!grupo.length)continue;
    merges.push({s:{r:rows.length,c:0},e:{r:rows.length,c:8}});
    rows.push([`${nombre} · ${grupo.length} trabajadores`]);
    styles.push({...ST.sect,font:{...ST.sect.font,color:{rgb:'000000'}},
      fill:{patternType:'solid',fgColor:{rgb:nombre==='NÓMINA POR TRANSFERENCIA'?'D8E4BC':'FFF3D6'}}});hs.push({hpt:22});
    const rs=[];
    for(const x of grupo){
      if(!Number.isFinite(x.neto)||!Number.isFinite(x.sueldo)||x.sueldo<0)throw Error(`Sueldo registrado o neto inválido para el trabajador #${x.w.no_trab}. Revisa su cálculo antes de exportar.`);
      const w=x.w,clabe=String(w.clabe||'').replace(/\D/g,''),cuenta=String(w.cuenta||'').trim();
      rows.push([w.no_trab??'',bVal(w),fullName(w),clabe.length>=10?'/'+clabe:'—',
        cuenta.toUpperCase()!=='CREAR'&&cuenta.replace(/\D/g,'').length>=6?cuenta:'—',w.banco||'—',x.sueldo,x.neto,sinPago(x)?'SIN PAGO':x.pago]);
      dataRows.push(rows.length);rs.push(rows.length);previsionFilas.push({r:rows.length,x});
      const otroBanco=!sinPago(x)&&x.pago==='TRANSFERENCIA'&&proyTransferenciaOtroBanco(w);
      styles.push(cols.map((_,i)=>{
        const st=i===6||i===7?(x.fin?ST.finMoney:ST.money):x.fin?ST.fin:i===0?ST.cellC:ST.cell;
        return {...st,alignment:{...st.alignment,...(i===0?{horizontal:'center'}:i<6||i===8?{wrapText:true}:{})},
          fill:otroBanco?{patternType:'solid',fgColor:{rgb:'FFFF00'}}:st.fill||{patternType:'solid',fgColor:{rgb:'FFFFFF'}}};
      }));hs.push({hpt:28});
    }
    rows.push([`SUBTOTAL ${nombre}`,'','','','','',redondearCentavos(grupo.reduce((s,x)=>s+x.sueldo,0)),redondearCentavos(grupo.reduce((s,x)=>s+x.neto,0)),'']);
    previsionTotales.push({r:rows.length,datos:rs});
    styles.push(cols.map((_,i)=>i===6||i===7?ST.totalMoney:ST.total));hs.push({hpt:28});
    merges.push({s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:5}});fx.push(['G',rows.length,rs],['NETO',rows.length,rs]);
  }
  if(dataRows.length!==modelo.filas.length)throw Error('Hay trabajadores con método de pago sin clasificar. No se generó una dispersión incompleta.');
  rows.push([`TOTAL · ${modelo.filas.length} TRABAJADORES`,'','','','','',redondearCentavos(modelo.filas.reduce((s,x)=>s+x.sueldo,0)),modelo.neto,'']);
  previsionTotales.push({r:rows.length,datos:dataRows});
  styles.push(cols.map((_,i)=>i===6||i===7?ST.totalMoney:ST.total));hs.push({hpt:28});
  merges.push({s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:5}});fx.push(['G',rows.length,dataRows],['NETO',rows.length,dataRows]);
  rows.push([pie]);styles.push(ST.sub);hs.push({hpt:22});
  merges.push({s:{r:0,c:0},e:{r:0,c:7}},{s:{r:1,c:0},e:{r:1,c:8}},
    {s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:8}});
  const widths=[8,20,38,24,17,12,22,18,18],prevision=proyColumnaPrevision({rows,styles,widths,merges},previsionFilas,previsionTotales,7);
  // Aguinaldo bruto antes del neto: el neto a pagar ya incluye su neto (bruto − ISR).
  const aguinaldo=prevision?.compacto?null:proyColumnaConcepto({rows,styles,widths,merges},previsionFilas,previsionTotales,cols.indexOf('NETO A PAGAR'),'AGUINALDO BRUTO',x=>x.aguinaldo?.bruto);
  // Horas extra y descansos laborados: bruto informativo; su neto (bruto − ISR) ya está en el neto a pagar.
  const jornada=prevision?.compacto?null:proyColumnaConcepto({rows,styles,widths,merges},previsionFilas,previsionTotales,cols.indexOf('NETO A PAGAR'),'HORAS EXTRA Y DESCANSOS BRUTO',x=>x.jornada?.bruto);
  const ws=buildSheet(rows,styles,widths,merges,hs);
  ws[XLSX.utils.encode_col(widths.length-1)+'1']={t:'s',v:'',s:ST.title};
  for(const r of dataRows)for(const col of ['D','E']){
    const cell=ws[col+r];cell.t='s';cell.v=String(cell.v??'');cell.z='@';cell.s={...cell.s,numFmt:'@'};
  }
  if(!prevision?.compacto){const netoCol=XLSX.utils.encode_col(cols.indexOf('NETO A PAGAR'));
    for(const [tipo,r,datos] of fx){const col=tipo==='NETO'?netoCol:tipo;ws[col+r].t='n';ws[col+r].f=suma(datos,col);}}
  for(const [a,f] of [...prevision?.formulas||[],...aguinaldo?.formulas||[],...jornada?.formulas||[]]){ws[a].t='n';ws[a].f=f;}
  return ws;
}
/* Presentación del contratista: G conserva el costo después de incidencias.
   H e I son desgloses informativos; los créditos no se restan de ese costo.
   La previsión social se informa aparte; no reduce ni incrementa ese costo. */
function proyColorCredito(items){
  const tipos=new Set((items||[]).filter(x=>Number(x.monto)>0).map(x=>String(x.tipo||'').toUpperCase()));
  const inf=tipos.has('INFONAVIT'),fon=tipos.has('FONACOT');
  if(inf&&fon)return {patternType:'darkDown',fgColor:{rgb:'FFFF00'},bgColor:{rgb:'92D050'}};
  return inf||fon?{patternType:'solid',fgColor:{rgb:inf?'FFFF00':'92D050'}}:null;
}
function buildProyContratistaWS({titulo,sub,pie,colB,modelo}){
  const cols=['NO.',colB==='OBRA'?'OBRA':'CONTRATISTA','NOMBRE COMPLETO','CLABE','CUENTA','BANCO',
    'SUELDO REGISTRADO / FINIQUITO','RETENCIÓN POR INCIDENCIAS','RETENCIÓN INFONAVIT / FONACOT','FORMA DE PAGO'];
  const rows=[[titulo],[sub],cols],styles=[{...ST.title,font:{...ST.title.font,sz:12},alignment:{...ST.title.alignment,wrapText:true}},ST.sub,ST.head];
  const hs=[{hpt:42},{hpt:24},{hpt:44}],merges=[],dataRows=[],previsionFilas=[];
  const bVal=w=>colB==='OBRA'?(OBRAS.find(o=>o.id===w.obra_id)?.nombre||''):w.contratista||'';
  const orden=(a,b)=>(colB==='OBRA'?String(bVal(a.w)).localeCompare(String(bVal(b.w)),'es'):0)
    ||(Number(a.w.no_trab)||0)-(Number(b.w.no_trab)||0);
  const secciones=[
    ['NÓMINA POR TRANSFERENCIA',x=>!x.fin&&!x.sinCuenta&&x.pago==='TRANSFERENCIA','C4D79B'],
    ['FINIQUITOS POR TRANSFERENCIA',x=>x.fin&&x.pago==='TRANSFERENCIA','FFF3D6'],
    ['NÓMINA POR CHEQUE',x=>!x.fin&&!x.sinCuenta&&x.pago==='CHEQUE','FFF3D6'],
    ['FINIQUITOS POR CHEQUE',x=>x.fin&&x.pago==='CHEQUE','FFF3D6'],
    ['NÓMINA SIN CUENTA · POR DEFINIR',x=>!x.fin&&x.sinCuenta,'CCC0DA']
  ];
  const itemsPorTrabajador=new Map();
  for(const item of modelo.items||[]){
    const clave=String(item.w.obra_id)+'|'+String(item.w.id);
    if(!itemsPorTrabajador.has(clave))itemsPorTrabajador.set(clave,[]);
    itemsPorTrabajador.get(clave).push(item);
  }
  for(const [nombre,elegir,color] of secciones){
    const grupo=modelo.filas.filter(elegir).sort(orden);if(!grupo.length)continue;
    merges.push({s:{r:rows.length,c:0},e:{r:rows.length,c:9}});
    rows.push([`${nombre} · ${grupo.length} trabajadores`]);
    styles.push({...ST.sect,font:{...ST.sect.font,color:{rgb:'000000'}},fill:{patternType:'solid',fgColor:{rgb:color}}});hs.push({hpt:22});
    for(const x of grupo){
      if(['sueldo','incidencias','creditos','costo'].some(k=>!Number.isFinite(x[k])||x[k]<0))
        throw Error(`Importe inválido para el trabajador #${x.w.no_trab}. Revisa su cálculo antes de exportar.`);
      const w=x.w,clabe=String(w.clabe||'').replace(/\D/g,''),cuenta=String(w.cuenta||'').trim();
      rows.push([w.no_trab??'',bVal(w),fullName(w),clabe.length>=10?'/'+clabe:'—',
        cuenta.toUpperCase()!=='CREAR'&&cuenta.replace(/\D/g,'').length>=6?cuenta:'—',w.banco||'—',
        x.costo,x.incidencias,x.creditos,x.sinCuenta&&!x.fin?'POR DEFINIR':x.pago]);
      dataRows.push(rows.length);previsionFilas.push({r:rows.length,x});
      const colorCredito=proyColorCredito(itemsPorTrabajador.get(String(w.obra_id)+'|'+String(w.id))||x.items);
      styles.push(cols.map((_,i)=>{
        const st=i>=6&&i<=8?(x.fin?ST.finMoney:ST.money):x.fin?ST.fin:i===0?ST.cellC:ST.cell;
        return {...st,alignment:{...st.alignment,...(i===0?{horizontal:'center'}:i<6||i===9?{wrapText:true}:{})},
          fill:i===8&&colorCredito?colorCredito:st.fill||{patternType:'solid',fgColor:{rgb:'FFFFFF'}}};
      }));hs.push({hpt:28});
    }
  }
  if(dataRows.length!==modelo.filas.length)throw Error('Hay trabajadores con método de pago sin clasificar. No se generó una proyección incompleta.');
  const suma=col=>{
    if(!dataRows.length)return '0';
    const rangos=[];let a=dataRows[0],b=a;
    for(const r of dataRows.slice(1)){if(r===b+1)b=r;else{rangos.push(`${col}${a}:${col}${b}`);a=b=r;}}
    rangos.push(`${col}${a}:${col}${b}`);return `SUM(${rangos.join(',')})`;
  };
  const total=rows.length+1;
  rows.push([`TOTAL · ${modelo.filas.length} TRABAJADORES`,'','','','','',modelo.costo,
    redondearCentavos(modelo.filas.reduce((s,x)=>s+x.incidencias,0)),redondearCentavos(modelo.filas.reduce((s,x)=>s+x.creditos,0)),'']);
  styles.push(cols.map((_,i)=>i>=6&&i<=8?ST.totalMoney:ST.total));hs.push({hpt:28});
  // Un solo total general. La etiqueta no invade las columnas de importes.
  merges.push({s:{r:total-1,c:0},e:{r:total-1,c:5}});
  rows.push([pie]);styles.push(ST.sub);hs.push({hpt:22});
  merges.push({s:{r:0,c:0},e:{r:0,c:8}},{s:{r:1,c:0},e:{r:1,c:9}},
    {s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:9}});
  const widths=[8,20,38,24,17,12,20,18,20,18],prevision=proyColumnaPrevision({rows,styles,widths,merges},previsionFilas,[{r:total,datos:dataRows}]);
  // Informativo: el aguinaldo bruto no se suma al costo del contratista (columna G).
  const aguinaldo=prevision?.compacto?null:proyColumnaConcepto({rows,styles,widths,merges},previsionFilas,[{r:total,datos:dataRows}],cols.indexOf('FORMA DE PAGO'),'AGUINALDO BRUTO',x=>x.aguinaldo?.bruto);
  const jornada=prevision?.compacto?null:proyColumnaConcepto({rows,styles,widths,merges},previsionFilas,[{r:total,datos:dataRows}],cols.indexOf('FORMA DE PAGO'),'HORAS EXTRA Y DESCANSOS BRUTO',x=>x.jornada?.bruto);
  const ws=buildSheet(rows,styles,widths,merges,hs);
  ws[XLSX.utils.encode_col(widths.length-1)+'1']={t:'s',v:'',s:ST.title};
  for(const r of dataRows)for(const col of ['D','E']){
    const cell=ws[col+r];cell.t='s';cell.v=String(cell.v??'');cell.z='@';cell.s={...cell.s,numFmt:'@'};
  }
  for(const col of ['G','H','I']){ws[col+total].t='n';ws[col+total].f=suma(col);}
  for(const [a,f] of [...prevision?.formulas||[],...aguinaldo?.formulas||[],...jornada?.formulas||[]]){ws[a].t='n';ws[a].f=f;}
  return ws;
}
function buildProyDestinoWS({titulo,sub,pie,colB,modelo,destino}){
  if(destino==='DISPERSION')return buildProyDispersionWS({titulo,sub,pie,colB,modelo});
  if(destino==='CONTRATISTA')return buildProyContratistaWS({titulo,sub,pie,colB,modelo});
  throw Error('Selecciona el destino de la proyección antes de exportar.');
}
function buildProyRetencionesWS(modelo,colB,destino){
  const rows=[[`DETALLE DE RETENCIONES · ${modelo.rotulo||modelo.sem}`],['NO.','NOMBRE COMPLETO',colB==='OBRA'?'OBRA':'CONTRATISTA','TIPO','CONCEPTO','ESTADO','MONTO RETENIDO','MOTIVO']],styles=[ST.title,ST.head];
  const items=modelo.items.slice().sort((a,b)=>(Number(a.w.no_trab)||0)-(Number(b.w.no_trab)||0)||String(a.tipo).localeCompare(String(b.tipo)));
  for(const x of items){rows.push([x.w.no_trab??'',fullName(x.w),colB==='OBRA'?(OBRAS.find(o=>o.id===x.w.obra_id)?.nombre||''):x.w.contratista||'',x.tipo,x.origen,x.estado,x.monto,movMotivo(x)||x.tipo]);styles.push([ST.cellC,ST.cell,ST.cell,ST.cell,ST.cell,ST.cellC,ST.money,ST.cell].map((st,i)=>({...st,alignment:{...st.alignment,...([1,2,4,7].includes(i)?{wrapText:true}:{})},fill:{patternType:'solid',fgColor:{rgb:'FFFFFF'}}})));}
  if(!items.length){rows.push(['Sin retenciones registradas en el personal seleccionado.']);styles.push(ST.sub);}
  const t=rows.length+1;rows.push(['TOTAL RETENCIONES','','','','','',redondearCentavos(items.reduce((s,x)=>s+x.monto,0)),'']);styles.push([ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.totalMoney,ST.total]);
  // «Monto retenido» es lo que de verdad se descontó. Si a alguien no le alcanzó, se agregan lo solicitado y lo que faltó.
  const corto=items.some(x=>x.no_alcanzo>0);
  if(corto){rows[1].push('SOLICITADO','NO ALCANZÓ');items.forEach((x,i)=>{rows[i+2].push(redondearCentavos(x.solicitado??x.monto),x.no_alcanzo||0);styles[i+2].push(styles[i+2][6],styles[i+2][6]);});
    rows[t-1].push(redondearCentavos(items.reduce((s,x)=>s+(x.solicitado??x.monto),0)),redondearCentavos(items.reduce((s,x)=>s+(x.no_alcanzo||0),0)));styles[t-1].push(ST.totalMoney,ST.totalMoney);}
  const ws=buildSheet(rows,styles,[8,38,23,16,27,17,18,54,...(corto?[16,16]:[])],[{s:{r:0,c:0},e:{r:0,c:6}}],[{hpt:32},{hpt:34},...items.map(x=>({hpt:Math.max(34,Math.ceil(String(x.motivo).length/50)*14)}))]);
  ws.H1={t:'s',v:'',s:ST.title};
  if(destino==='CONTRATISTA')items.forEach((x,i)=>{
    const fill=proyColorCredito([x]);if(fill)ws['D'+(i+3)].s={...ws['D'+(i+3)].s,fill};
  });
  for(const c of corto?['G','I','J']:['G'])if(ws[c+t]){ws[c+t].t='n';ws[c+t].f=items.length?`SUM(${c}3:${c}${2+items.length})`:'0';}
  return ws;
}
/* ---------- SIROC: nóminas por registro de obra dentro del mismo centro ----------
   Un centro con catálogo de SIROC (obras.sirocs) genera la proyección de cada SIROC, la global o varias a la vez.
   Cada nómina es un subconjunto de la MISMA fotografía (mismos importes): global = suma de los SIROC + quien no
   tenga SIROC asignado. */
function proySirocSelector(){
  const cat=typeof sirocsObra==='function'?sirocsObra(OBRA):[];if(!cat.length)return '';
  return `<div class="sect" style="margin-top:12px">Nóminas a generar</div><div id="py-sirocs" style="display:flex;gap:8px 16px;flex-wrap:wrap;align-items:center">${cat.map(s=>`<label><input type="checkbox" value="${esc(s.clave)}" onchange="pyPreview()"> ${esc(s.nombre)}${s.registro?' · SIROC '+esc(s.registro):''}</label>`).join('')}<label><input type="checkbox" value="GLOBAL" checked onchange="pyPreview()"> Global (todo el centro)</label><button type="button" class="btn" onclick="pySirocTodas()">Las ${cat.length+1} juntas</button></div><div class="fhint">Cada casilla genera su propio Excel (por destino). Los importes son los mismos de la global.</div>`;
}
function pySirocTodas(){const el=typeof $==='function'?$('py-sirocs'):null;if(el)el.querySelectorAll('input[type=checkbox]').forEach(x=>{x.checked=true;});pyPreview();}
function pySirocsSeleccion(){const el=typeof $==='function'?$('py-sirocs'):null;if(!el||typeof el.querySelectorAll!=='function')return ['GLOBAL'];return [...el.querySelectorAll('input[type=checkbox]')].filter(x=>x.checked).map(x=>x.value);}
function proySirocInfo(clave,obra=OBRA){return clave==='GLOBAL'?null:(typeof sirocsObra==='function'?sirocsObra(obra):[]).find(s=>s.clave===clave)||null;}
function proySubmodelo(m,clave){
  if(clave==='GLOBAL')return m;
  const filas=m.filas.filter(x=>x.w.siroc===clave);
  return {...m,filas,items:filas.flatMap(x=>x.items||[]),siroc:clave,
    costo:redondearCentavos(filas.reduce((s,x)=>s+x.costo,0)),neto:redondearCentavos(filas.reduce((s,x)=>s+x.neto,0))};
}
function proySirocResumen(m){
  const cat=typeof sirocsObra==='function'?sirocsObra(OBRA):[];if(!cat.length)return {html:'',listo:true};
  const sel=pySirocsSeleccion(),sinSiroc=m.filas.filter(x=>!x.w.siroc);
  const fila=c=>{const sm=proySubmodelo(m,c),info=proySirocInfo(c);return `<tr><td>${esc(info?info.nombre:'GLOBAL')}</td><td>${esc(info?.registro||'')}</td><td style="text-align:right">${sm.filas.length}</td><td style="text-align:right">$${money(sm.neto)}</td><td>${sel.includes(c)?'✔ se genera':''}</td></tr>`;};
  return {listo:sel.length>0&&sel.every(c=>proySubmodelo(m,c).filas.length>0),
    html:`<table style="margin-top:10px;min-width:0"><thead><tr><th>Nómina</th><th>SIROC</th><th style="text-align:right">Trabajadores</th><th style="text-align:right">Neto</th><th></th></tr></thead><tbody>${cat.map(s=>fila(s.clave)).join('')}${fila('GLOBAL')}</tbody></table>`
      +(sinSiroc.length?`<div class="fhint" style="color:var(--amber)">${sinSiroc.length} trabajador(es) sin SIROC asignado sólo aparecen en la global: ${esc(sinSiroc.map(x=>'#'+(x.w.no_trab??'—')).join(', '))}.</div>`:'')
      +(!sel.length?'<div class="fhint" style="color:var(--red)">Selecciona al menos una nómina para generar.</div>':sel.some(c=>!proySubmodelo(m,c).filas.length)?'<div class="fhint" style="color:var(--red)">Hay una nómina seleccionada sin trabajadores en este periodo.</div>':'')};
}
/* Previsión social sólo en la dispersión de los centros configurados (previsionSoloDispersion; hoy ninguno): en la
   presentación al contratista se omite (el neto excluye ese importe; el costo del contratista no cambia). */
function proySinPrevision(modelo){
  if(typeof previsionSoloDispersion!=='function')return modelo;
  let cambio=false;
  const filas=modelo.filas.map(x=>{
    const p=redondearCentavos(Number(x.prevision)||0);
    if(!p||!previsionSoloDispersion(x.w.obra_id))return x;
    cambio=true;return {...x,prevision:0,neto:redondearCentavos(Math.max(0,Number(x.neto)-p)),prevision_omitida:p};
  });
  return cambio?{...modelo,filas,neto:redondearCentavos(filas.reduce((s,x)=>s+x.neto,0))}:modelo;
}
function proyLibro(modelo,destino,meta){
  if(destino==='CONTRATISTA')modelo=proySinPrevision(modelo);
  const wb=XLSX.utils.book_new(),label=destino==='CONTRATISTA'?'PARA CONTRATISTA':'PARA DISPERSIÓN';
  wb.__retencionesContratista=destino==='CONTRATISTA';
  XLSX.utils.book_append_sheet(wb,buildProyDestinoWS({...meta,modelo,destino,titulo:meta.titulo+' · '+label}),modelo.rotulo||`SEMANA ${String(modelo.sem).replace('S','')}`);
  XLSX.utils.book_append_sheet(wb,buildProyRetencionesWS(modelo,meta.colB,destino),'RETENCIONES');
  if(modelo.filas.some(f=>f.isr_mensual||f.isr_quincena))XLSX.utils.book_append_sheet(wb,isrQHoja(modelo),'ISR MENSUAL');
  if(modelo.filas.some(f=>f.isr_anual&&!isrMEs(f.isr_anual)))XLSX.utils.book_append_sheet(wb,isrAHoja(modelo),'ISR ANUAL');
  if(modelo.filas.some(f=>f.isr_anual&&isrMEs(f.isr_anual)))XLSX.utils.book_append_sheet(wb,isrMHoja(modelo),'ISR DEL MES');
  if(modelo.filas.some(f=>f.isr_compensacion))XLSX.utils.book_append_sheet(wb,isrSHoja(modelo),'ISR COMPENSADO');
  if(modelo.filas.some(f=>f.aguinaldo))XLSX.utils.book_append_sheet(wb,aguinaldoHojaProyeccion(modelo,meta.colB),'AGUINALDO');
  if(modelo.filas.some(f=>f.jornada))XLSX.utils.book_append_sheet(wb,jornadaHojaProyeccion(modelo,meta.colB),'HORAS EXTRA');
  wb.__empresaPorHoja={};wb.SheetNames.forEach(n=>wb.__empresaPorHoja[n]=meta.codigo);wb.__auditObraIds=[...new Set(modelo.filas.map(x=>x.w.obra_id))];
  return wb;
}
function proyAuditoria(modelo,destinos){
  return modelo.filas.map(x=>({obra_id:x.w.obra_id,empresa_codigo:empresaDeTrabajador(x.w),trabajador_id:x.w.id,trabajador_numero:x.w.no_trab,trabajador_nombre:fullName(x.w),
    tipo_calculo:x.fin?'FINIQUITO_EN_PROYECCION':'PROYECCION_NOMINA',periodo:modelo.semDe?.(x.w)||modelo.sem,
    entradas:{destinos,sueldo_registrado:x.sueldo,incidencias:x.incidencias,creditos:x.creditos,otras:x.otras,prevision_social:x.prevision,fuente_finiquito:x.fuente||null,
      ...(x.no_alcanzo?{descuentos_que_no_alcanzaron:x.items.filter(i=>i.no_alcanzo>0).map(i=>({tipo:i.tipo,solicitado:i.solicitado,retenido:i.monto,no_alcanzo:i.no_alcanzo}))}:{}),...(x.vigencia?{vigencia:x.vigencia}:{}),
      ...(x.aguinaldo?{aguinaldo:{lineas:x.aguinaldo.lineas,bruto:x.aguinaldo.bruto,exento:x.aguinaldo.exento,gravado:x.aguinaldo.gravado,isr:x.aguinaldo.isr,neto:x.aguinaldo.neto,metodo_isr:x.aguinaldo.metodo_isr,...(x.aguinaldo.componentes?{componentes:x.aguinaldo.componentes}:{})}}:{}),
      ...(x.jornada?{jornada:{eventos:x.jornada.eventos,bruto:x.jornada.bruto,exento:x.jornada.exento,gravado:x.jornada.gravado,isr:x.jornada.isr,neto:x.jornada.neto,sbc_variable:x.jornada.sbc_variable,isr_detalle:x.jornada.isr_detalle}}:{})},
    resultado:{importe_contratista:x.costo,neto:x.neto,forma_pago:x.pago,isr_mensual:x.isr_mensual||x.isr_quincena||null,...(x.isr_anual?{isr_anual:x.isr_anual}:{}),...(x.isr_compensacion?{isr_compensacion:x.isr_compensacion}:{})},monto_modelo:x.neto,monto_aplicado:x.neto,ajuste_noi:0}));
}
function buildProyWS({titulo,sub,pie,act,fins,sem,colB}){
  /* MONTO TOTAL = SUELDO NÓMINA + PREVISIÓN SOCIAL − RETENCIONES.
     El diferencial se muestra separado como PREVISIÓN SOCIAL para que Excel
     no lo oculte dentro del monto y contabilidad pueda conciliar ambos pagos. */
  const mostrarPrevision=act.some(w=>difDe(w.id,sem)!==0);
  const dsInfo=w=>{const d=retencionesDePeriodo(w,sem), dif=difDe(w.id,sem);
    return {ret:d.total, dif, neto:redondearCentavos(Math.max(0,(Number(w.sal_semanal)||0)+dif-d.total))};};
  const empCodigo=w=>typeof empresaDeTrabajador==='function'?empresaDeTrabajador(w):'PLATINUM';
  // v12.1: SOLO cuentan datos reales — cuenta con 6+ dígitos, CLABE con 10+ dígitos.
  const digitos=v=>String(v??'').replace(/\D/g,'');
  const ctaOk=w=>{const c=String(w.cuenta??'').trim();return (c&&c.toUpperCase()!=='CREAR'&&digitos(c).length>=6)?c:'';};
  const clOk=w=>{const c=String(w.clabe??'').trim();return digitos(c).length>=10?c:'';};
  const tieneCta=w=>!!(ctaOk(w)||clOk(w));
  const oIdx=id=>{const i=OBRAS.findIndex(o=>o.id===id);return i<0?99:i;};
  const bVal=w=>{if(colB!=='OBRA')return w.contratista;const o=OBRAS.find(x=>x.id===w.obra_id);return o?o.nombre.replace(/^OBRA /,''):'';};
  const cmp=(a,b)=>colB==='OBRA'?(oIdx(a.obra_id)-oIdx(b.obra_id)||((a.no_trab||9e9)-(b.no_trab||9e9))):((a.no_trab||9e9)-(b.no_trab||9e9));
  const transf=act.filter(w=>tieneCta(w)&&(w.forma_pago||'TRANSFERENCIA')==='TRANSFERENCIA').sort(cmp);
  const chqAct=act.filter(w=>tieneCta(w)&&w.forma_pago==='CHEQUE');
  const sinCta=act.filter(w=>!tieneCta(w)).sort(cmp);
  // dif viaja en cada renglón y tiene su propia columna en el Excel.
  const finTrans=fins.filter(w=>!!finTransDe(w,sem)).sort(cmp);
  const chequeRows=[...fins.filter(w=>!finTransDe(w,sem)).map(w=>({w,ret:0,dif:0,imp:Number(w.monto_finiquito)||0,fin:true})),...chqAct.map(w=>{const x=dsInfo(w);return {w,ret:x.ret,dif:x.dif,imp:x.neto,fin:false};})].sort((a,b)=>cmp(a.w,b.w));
  const rows=[],styles=[],hs=[],secRows=[],fx=[];
  rows.push([titulo]); styles.push(ST.title); hs.push({hpt:26});
  rows.push([sub]); styles.push(ST.sub); hs.push({hpt:18});
  rows.push(['NO. DE\nTRABAJADOR',colB==='OBRA'?'OBRA':'CONTRATISTA','NOMBRE COMPLETO','CLABE INTERBANCARIA','CUENTA','BANCO','SUELDO NÓMINA\n/ FINIQUITO','PREVISIÓN\nSOCIAL','RETENCIÓN\n(CRÉDITOS/FALTAS)','MONTO\nTOTAL','FORMA DE PAGO']); styles.push(ST.head); hs.push({hpt:32});
  const rowSt=[ST.cellC,ST.cellC,ST.cell,ST.cell,ST.cellC,ST.cellC,ST.money,ST.money,ST.money,ST.money,ST.cellC];
  const finSt=[ST.fin,ST.fin,ST.fin,ST.fin,ST.fin,ST.fin,ST.finMoney,ST.finMoney,ST.finMoney,ST.finMoney,ST.fin];
  const penSt=rowSt.map(x=>({...x,fill:{fgColor:{rgb:'FFF3D6'}}}));
  let tT=0,tC=0,tP=0,tR=0,tNom=0,tDif=0,trRange=null,finRange=null,chRange=null,pendRange=null;
  const xr=()=>rows.length+1;
  secRows.push(rows.length);
  rows.push([`◆  TRANSFERENCIA BANCARIA  —  ${transf.length} trabajadores`]); styles.push(ST.sect2); hs.push({hpt:18});
  if(transf.length){const a=xr();
    transf.forEach(w=>{const x=dsInfo(w), sueldo=Number(w.sal_semanal)||0;tT+=x.neto;tR+=x.ret;tNom+=sueldo;tDif+=x.dif;
      const r=xr();
      rows.push([w.no_trab??'',bVal(w),fullName(w),clOk(w)?'/'+clOk(w):'—',ctaOk(w)||'—',w.banco||'BBVA',sueldo,x.dif||'',x.ret||'',x.neto,'TRANSFERENCIA']);
      fx.push({r});
      styles.push(rowSt);hs.push(null);});
    trRange=[a,xr()-1];}
  if(finTrans.length){
    secRows.push(rows.length);
    rows.push([`◆  FINIQUITOS POR TRANSFERENCIA  —  ${finTrans.length} trabajadores`]);styles.push(ST.sect2);hs.push({hpt:18});
    const a=xr();
    finTrans.forEach(w=>{const imp=Number(w.monto_finiquito)||0;tT+=imp;tNom+=imp;
      rows.push([w.no_trab??'',bVal(w),fullName(w),clOk(w)?'/'+clOk(w):'—',ctaOk(w)||'—',w.banco||'—',imp,'','',imp,'TRANSFERENCIA']);
      styles.push(finSt);hs.push(null);
    });
    finRange=[a,xr()-1];
  }
  if(chequeRows.length){
    secRows.push(rows.length);
    rows.push([`◆  CHEQUE / FINIQUITO  —  ${chequeRows.length} trabajadores`]); styles.push({...ST.sect,fill:{fgColor:{rgb:'FCE4D6'}},font:{bold:true,sz:10.5,color:{rgb:'B3261E'},name:'Calibri'}}); hs.push({hpt:18});
    const a=xr();
    chequeRows.forEach(x=>{const sueldo=x.fin?x.imp:(Number(x.w.sal_semanal)||0);tC+=x.imp;tR+=x.ret;tNom+=sueldo;tDif+=x.dif||0;
      const r=xr();
      rows.push([x.w.no_trab??'',bVal(x.w),fullName(x.w),clOk(x.w)?'/'+clOk(x.w):'—',ctaOk(x.w)||'—',x.w.banco||'—',sueldo,x.dif||'',x.ret||'',x.imp||'','CHEQUE']);
      if(!x.fin)fx.push({r});
      styles.push(finSt);hs.push(null);});
    chRange=[a,xr()-1];}
  if(sinCta.length){
    secRows.push(rows.length);
    rows.push([`◆  SIN CUENTA NI CLABE — PENDIENTE  —  ${sinCta.length} trabajadores  (PAGO CON CHEQUE)`]); styles.push(ST.sect); hs.push({hpt:18});
    const a=xr();
    sinCta.forEach(w=>{const x=dsInfo(w), sueldo=Number(w.sal_semanal)||0;tP+=x.neto;tR+=x.ret;tNom+=sueldo;tDif+=x.dif;
      const r=xr();
      rows.push([w.no_trab??'',bVal(w),fullName(w),'—','—',w.banco||'—',sueldo,x.dif||'',x.ret||'',x.neto,'CHEQUE']);
      fx.push({r});
      styles.push(penSt);hs.push(null);});
    pendRange=[a,xr()-1];}
  tT=redondearCentavos(tT);tC=redondearCentavos(tC);tP=redondearCentavos(tP);
  tR=redondearCentavos(tR);tNom=redondearCentavos(tNom);tDif=redondearCentavos(tDif);
  const total=redondearCentavos(tT+tC+tP), nTot=transf.length+finTrans.length+chequeRows.length+sinCta.length;
  const firstData=5, lastData=rows.length, rTot=rows.length+1, rT2=rows.length+2, rT3=rows.length+3;
  rows.push([`TOTAL TRABAJADORES: ${nTot}`,'',`Transf. ${transf.length+finTrans.length}  |  Cheque ${chequeRows.length}  |  Pendientes ${sinCta.length} (pagan con cheque)`,'','','',tNom,tDif,tR,total,'']);
  styles.push([ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.totalMoney,ST.totalMoney,ST.totalMoney,ST.totalMoney,ST.total]); hs.push({hpt:20});
  rows.push(['TOTAL TRANSFERENCIA:','',tT,'TOTAL CHEQUE (INCLUYE PENDIENTES):','',Math.round((tC+tP)*100)/100,'TOTAL RETENCIONES:','',tR,'','']);
  styles.push([ST.total,ST.total,ST.totalMoney,ST.total,ST.total,ST.totalMoney,ST.total,ST.total,ST.totalMoney,ST.total,ST.total]); hs.push({hpt:20});
  rows.push(['TOTAL GENERAL A DISPERSAR:','','','','','','','','',total,'']);
  styles.push([{...ST.total,alignment:{horizontal:'right',vertical:'center'}},ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.totalMoney,ST.total]); hs.push({hpt:22});
  rows.push([pie]); styles.push(ST.sub); hs.push({hpt:15});
  const widths=[11,13,34,23,15,11,15,15,14,15,15];
  if(!mostrarPrevision){
    rows.forEach(row=>row.splice(7,1));
    styles.forEach((st,i)=>{if(Array.isArray(st))styles[i]=st.filter((_,c)=>c!==7);});
    widths.splice(7,1);
  }
  const lastCol=mostrarPrevision?10:9, retCol=mostrarPrevision?'I':'H', totalCol=mostrarPrevision?'J':'I';
  const merges=[{s:{r:0,c:0},e:{r:0,c:lastCol}},{s:{r:1,c:0},e:{r:1,c:lastCol}},...secRows.map(r=>({s:{r,c:0},e:{r,c:lastCol}})),
    {s:{r:rT2-1,c:0},e:{r:rT2-1,c:1}},{s:{r:rT2-1,c:3},e:{r:rT2-1,c:4}},
    ...(mostrarPrevision?[{s:{r:rT2-1,c:6},e:{r:rT2-1,c:7}}]:[]),
    {s:{r:rT3-1,c:0},e:{r:rT3-1,c:lastCol-2}},
    {s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:lastCol}}];
  const ws=buildSheet(rows,styles,widths,merges,hs);
  // FÓRMULAS VIVAS
  const F=(addr,f)=>{if(ws[addr]){ws[addr].t='n';ws[addr].f=f;}};
  // SUM ignora las celdas vacías que xlsx-js-style exporta como texto vacío.
  fx.forEach(x=>F(totalCol+x.r,`ROUND(SUM(G${x.r}${mostrarPrevision?`:H${x.r}`:''})-SUM(${retCol}${x.r}),2)`));
  F('G'+rTot,`SUM(G${firstData}:G${lastData})`);
  if(mostrarPrevision)F('H'+rTot,`SUM(H${firstData}:H${lastData})`);
  F(retCol+rTot,`SUM(${retCol}${firstData}:${retCol}${lastData})`);
  F(totalCol+rTot,`SUM(${totalCol}${firstData}:${totalCol}${lastData})`);
  const fTrans=[];
  if(trRange)fTrans.push(`SUM(${totalCol}${trRange[0]}:${totalCol}${trRange[1]})`);
  if(finRange)fTrans.push(`SUM(${totalCol}${finRange[0]}:${totalCol}${finRange[1]})`);
  if(fTrans.length)F('C'+rT2,fTrans.join('+'));
  const fCheq=[];
  if(chRange)fCheq.push(`SUM(${totalCol}${chRange[0]}:${totalCol}${chRange[1]})`);
  if(pendRange)fCheq.push(`SUM(${totalCol}${pendRange[0]}:${totalCol}${pendRange[1]})`);
  if(fCheq.length)F('F'+rT2,fCheq.join('+'));
  F(retCol+rT2,retCol+rTot);
  F(totalCol+rT3,totalCol+rTot);
  const auditoria=[
    ...act.map(w=>{const x=dsInfo(w),sueldo=redondearCentavos(Number(w.sal_semanal)||0);return {
      obra_id:w.obra_id,empresa_codigo:empCodigo(w),trabajador_id:w.id,trabajador_numero:w.no_trab,trabajador_nombre:fullName(w),
      tipo_calculo:'PROYECCION_NOMINA',periodo:sem,entradas:{sueldo_nomina:sueldo,prevision_social:x.dif,retenciones:x.ret,forma_pago:w.forma_pago||'TRANSFERENCIA'},
      resultado:{neto:x.neto},monto_modelo:x.neto,monto_aplicado:x.neto,ajuste_noi:0
    };}),
    ...fins.map(w=>({obra_id:w.obra_id,empresa_codigo:empCodigo(w),trabajador_id:w.id,trabajador_numero:w.no_trab,trabajador_nombre:fullName(w),
      tipo_calculo:'FINIQUITO_EN_PROYECCION',periodo:sem,entradas:{fecha_baja:w.fecha_baja||null,origen:'monto_finiquito_guardado'},
      resultado:{forma_pago:finTransDe(w,sem)?'TRANSFERENCIA':'CHEQUE',neto:redondearCentavos(Number(w.monto_finiquito)||0)},monto_modelo:null,monto_aplicado:redondearCentavos(Number(w.monto_finiquito)||0),ajuste_noi:null}))
  ];
  return {ws,tT,tC,tP,tR,tNom,tDif,total,nTot,auditoria};
}
