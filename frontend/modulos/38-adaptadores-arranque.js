/* Adaptador de coordinación: conserva intacto proyModelo y sus fórmulas. */
async function proySnapshotIntegrado(sem,periodo){
  const obra=OBRA;if(!obra)throw Error('Selecciona un centro.');
  const entradas=typeof leerEntradasNominaRapidas==='function'?await leerEntradasNominaRapidas(obra.id,sem):null;
  const source=entradas||await window.PLATINUM_FLOWS.call('FUENTE',{obra_id:obra.id,semana:sem});
  if(!await pyDatosFrescos(entradas)||OBRA?.id!==obra.id)throw Error('No se pudo preparar con datos actuales.');
  const [desde,hasta]=semRange(sem);
  const entradasHistoricas={workers:WORKERS,desc:DESC};
  const historico=periodo==='SEMANAL'&&hasta<today()?await proyLeerContextoHistorico(WORKERS,DESC,obra.id,hasta):null;
  if(OBRA?.id!==obra.id||WORKERS!==entradasHistoricas.workers||DESC!==entradasHistoricas.desc)throw Error('Cambiaron el centro o las fuentes al recuperar el histórico. Vuelve a preparar.');
  let act,fins;
  const padron=WORKERS,ciclos=globalThis._PY_BAJAS_HISTORICAS;
  try{
    if(historico){
      WORKERS=historico.personal.map(w=>{
        const previo=(ciclos||[]).find(h=>h.id===w.id&&h.obra_id===w.obra_id&&h.fecha_baja===w.fecha_baja);
        return previo?{...w,monto_finiquito:previo.monto_finiquito}:w;
      });
      globalThis._PY_BAJAS_HISTORICAS=(ciclos||[]).filter(h=>!WORKERS.some(w=>w.id===h.id&&w.fecha_baja===h.fecha_baja));
    }
    ({act,fins}=pyCandidatos(desde,hasta,periodo));
    if(periodo==='TODOS')act=proyQuincenasDeLaSemana(act,'S'+sem,desde,hasta).act; // misma regla que la proyección
  }finally{WORKERS=padron;globalThis._PY_BAJAS_HISTORICAS=ciclos;}
  const sources={DESC,DIFS,FINTRANS},audits=await proyLeerFiniquitos(fins);
  if(OBRA?.id!==obra.id||DESC!==sources.DESC||DIFS!==sources.DIFS||FINTRANS!==sources.FINTRANS)throw Error('Cambió el contexto durante el cálculo. Intenta nuevamente.');
  let live,trazabilidad;
  // Modelo y referencias deben consumir la misma fuente, sin await entre ambos.
  // Restaurar DESC antes de documentar mezcla créditos actuales e históricos.
  try{
    if(historico)DESC=historico.descuentos;
    live=proyExigirIngresos(proyModelo(act,fins,'S'+sem,audits));
    trazabilidad=rrhhReferenciasModelo(live.filas,audits,'S'+sem,source.fuente);
  }
  finally{DESC=sources.DESC;}
  if(live.filas.some(f=>!f.fin&&f.w.periodo_pago==='QUINCENAL'))live=await isrQAplicarModelo(live);
  // Aguinaldo aplicado: neto incluido; sueldo y previsión sin cambio. Las mismas líneas entran a la huella de fuentes.
  live=aguinaldoExigirCompleto(aguinaldoAplicarModelo(live,globalThis._PY_AGUINALDOS),globalThis._PY_AGUINALDOS,{periodo});
  // Horas extra y descansos laborados: mismo post-proceso; su neto entra al monto de la obligación (una sola).
  live=jornadaExigirCompleto(jornadaAplicarModelo(live,globalThis._PY_JORNADAS),globalThis._PY_JORNADAS,{periodo});
  for(const f of live.filas)if(f.isr_mensual)trazabilidad.trabajadores[f.w.id].isr_mensual=f.isr_mensual;
  for(const f of live.filas)if(f.aguinaldo&&trazabilidad.trabajadores[f.w.id])trazabilidad.trabajadores[f.w.id].aguinaldo={lineas:f.aguinaldo.lineas,bruto:f.aguinaldo.bruto,isr:f.aguinaldo.isr,neto:f.aguinaldo.neto};
  for(const f of live.filas)if(f.jornada&&trazabilidad.trabajadores[f.w.id])trazabilidad.trabajadores[f.w.id].jornada={eventos:f.jornada.eventos,bruto:f.jornada.bruto,exento:f.jornada.exento,gravado:f.jornada.gravado,isr:f.jornada.isr,neto:f.jornada.neto,sbc_variable:f.jornada.sbc_variable};
  // Sólo los campos necesarios para reproducir las exportaciones, no el expediente personal.
  const fields=['id','obra_id','no_trab','nombres','primer_apellido','segundo_apellido','contratista','puesto','periodo_pago','cuenta','clabe','banco','forma_pago','fecha_baja'];
  const filas=live.filas.map(f=>{const w=Object.fromEntries(fields.map(k=>[k,f.w[k]??null]));return {...f,w,items:f.items.map(i=>({...i,w}))};});
  const modelo={...live,filas,items:filas.flatMap(f=>f.items),act:filas.filter(f=>!f.fin).map(f=>f.w),fins:filas.filter(f=>f.fin).map(f=>f.w)};
  const sum=fn=>redondearCentavos(filas.reduce((a,f)=>a+fn(f),0));
  const snapshot={obra_id:obra.id,empresa_codigo:empresaDeObra(obra),obra:obra.nombre,semana:sem,periodo,desde,hasta,formula_version:MOTOR_NOMINA_VERSION,
    total_nomina:sum(f=>f.fin?0:f.sueldo),total_prevision:sum(f=>f.prevision),total_retenciones:sum(f=>f.fin?0:f.incidencias+f.creditos+f.otras),
    total_finiquitos:sum(f=>f.fin?f.neto:0),total_neto:modelo.neto,total_trabajadores:filas.length,modelo,...aguinaldoCamposSnapshot(filas),...jornadaCamposSnapshot(filas),
    items:filas.map(f=>({trabajador_id:f.w.id,numero:f.w.no_trab,nombre:fullName(f.w),tipo:f.fin?'FINIQUITO':'NOMINA',metodo_pago:f.pago,
      sueldo_nomina:f.sueldo,prevision_social:f.prevision,retenciones:f.fin?0:redondearCentavos(f.incidencias+f.creditos+f.otras),monto:f.neto,...aguinaldoCamposItem(f),...jornadaCamposItem(f)}))};
  snapshot.trazabilidad=trazabilidad;
  if(historico)snapshot.contexto_historico=historico.trazabilidad;
  return {obra_id:obra.id,semana:sem,periodo,snapshot,fuente:source.fuente};
}
async function leerReciboArchivado(doc,bytesCapturados=null){
  let bytes;
  if(bytesCapturados)bytes=new Uint8Array(bytesCapturados);
  else{const r=await sb.storage.from('expedientes').download(doc.archivo);if(r.error||!r.data)throw Error('No se pudo descargar el recibo privado. '+(r.error?.message||''));bytes=new Uint8Array(await r.data.arrayBuffer());}
  if(doc.hash&&await sha256Hex(bytes)!==doc.hash)throw Error('El PDF almacenado no coincide con la huella registrada. Debe cotejarse el archivo original; usar Gemini no resuelve una huella distinta.');
  const lector=window.PLATINUM_RESPALDO_RECIBO;if(!lector)throw Error('No está disponible el lector tradicional de recibos. Actualiza la plataforma.');
  const copia=bytes.slice();let info=lector.parsear(await pdfBytesToText(bytes));
  // Si el texto corrido no alcanza, se lee por posición, igual que al importar: el mismo recibo da el mismo resultado.
  if(info.errores?.length&&window.PLATINUM_CAMPOS_RECIBO?.paginasPDF){
    const doc2=await pdfjsLib.getDocument({data:copia}).promise;
    try{const l=window.PLATINUM_CAMPOS_RECIBO.leer(await window.PLATINUM_CAMPOS_RECIBO.paginasPDF(doc2),lector);
      if(!l.errores.length&&!l.pendientes.length&&l.datos.recibos===1&&Number.isFinite(l.datos.neto))info={...info,neto:l.datos.neto,errores:[],datos:{...info.datos,...l.datos}};}
    finally{await doc2.destroy?.();}
  }
  if(info.errores?.length)throw Error(info.errores.join('; '));
  const faltan=[!Number.isFinite(info.neto)&&'neto',info.datos.recibos!==1&&'un único recibo',(!info.datos.periodo_inicio||!info.datos.periodo_fin)&&'fechas del periodo',!info.datos.identificadores.length&&'identificadores',info.datos.percepciones==null&&'percepciones',info.datos.deducciones==null&&'deducciones'].filter(Boolean);
  if(faltan.length)throw Error('Lectura tradicional incompleta: '+faltan.join(', ')+'. Revisa el original o usa Gemini y confirma la propuesta.');
  return info;
}
if(window.PLATINUM_FLOWS)window.PLATINUM_FLOWS.configure({
  context:()=>({sb,obra:OBRA,workers:WORKERS,empresaNombre:OBRA?razonSocialEmpresa(empresaDeObra(OBRA)):''}),
  $,esc,money,table:ctrlTabla,modal,toast,fullName,capture:proySnapshotIntegrado,
  reload:()=>loadObraData(OBRA.id),go:async id=>{await selectObra(id);if(OBRA?.id!==id)throw Error('No se pudo abrir el centro.');},
  openNoi:ctrlOpenConciliacion,openPayments:openControlPagos,openControl:openControlEmpresarial,
  exportRows:(title,headers,rows,name)=>ctrlExportar(title,headers,rows,name,'FLUJO_INTEGRADO'),
  readReceipt:leerReciboArchivado
});
init();
