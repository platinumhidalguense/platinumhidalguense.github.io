/* Adaptador de coordinación: conserva intacto proyModelo y sus fórmulas. */
// Totales y renglones de una fotografía a partir de las filas del modelo.
function proyResumenFotografia(filas){
  const sum=fn=>redondearCentavos(filas.reduce((a,f)=>a+fn(f),0));
  return {total_nomina:sum(f=>f.fin?0:f.sueldo),total_prevision:sum(f=>f.prevision),total_retenciones:sum(f=>f.fin?0:f.incidencias+f.creditos+f.otras),
    total_finiquitos:sum(f=>f.fin?f.neto:0),total_neto:sum(f=>f.neto),total_trabajadores:filas.length,...aguinaldoCamposSnapshot(filas),...jornadaCamposSnapshot(filas),
    items:filas.map(f=>({trabajador_id:f.w.id,numero:f.w.no_trab,nombre:fullName(f.w),tipo:f.fin?'FINIQUITO':'NOMINA',metodo_pago:f.pago,
      sueldo_nomina:f.sueldo,prevision_social:f.prevision,retenciones:f.fin?0:redondearCentavos(f.incidencias+f.creditos+f.otras),monto:f.neto,...aguinaldoCamposItem(f),...jornadaCamposItem(f)}))};
}
// Lo ya aplicado a la semana (aguinaldo, horas extra, descansos) no puede quedar fuera sin que nadie lo note: nombra a quién le falta.
function proyExigirAplicado(modelo,periodo,pendientes){
  if(typeof jornadaSinFila!=='function')return;
  const faltan=[...aguinaldoSinFila(modelo,globalThis._PY_AGUINALDOS,{periodo}),...jornadaSinFila(modelo,globalThis._PY_JORNADAS,{periodo})];
  if(!faltan.length)return;
  const ids=[...new Set(faltan.map(e=>e.trabajador_id))],fijo=(pendientes||[]).find(x=>ids.includes(x.id));
  const quien=ids.map(id=>{const w=(WORKERS||[]).find(x=>x.id===id);return w?`#${w.no_trab} ${fullName(w)}`:'una persona que ya no está en este centro';});
  // Quien sólo puede conservar su renglón no resuelve esto eligiendo otro importe ni anulando lo que sí procede.
  throw Error('Quedarían fuera horas extra, descansos o aguinaldo ya aplicados a esta semana de '+quien.join('; ')+'. '+(!fijo?'Elige el importe que sí los trae o, si no se pagaron, anúlalos en su ficha y vuelve a preparar.'
    :fijo.reservada?'Su renglón incluye previsión que tu cuenta no puede ver: pide a administración que prepare esta corrección.':`El importe de hoy de ${fijo.quien} todavía no se puede usar: ${fijo.motivo}. Complétalo y vuelve a preparar.`));
}
/* Semana terminada: en los renglones elegidos y en los que no cambiaron se conserva lo que ya tenía la fotografía anterior (importe,
   retenciones, contratista y desglose); si la persona no figuraba, no entra. Número, nombre y cuenta son los de hoy.
   Los totales se suman otra vez; nada se recalcula. conservar e iguales: claves trabajador|TIPO. */
function proyMezclarFotografia(captura,anterior,conservar,iguales){
  const pedidas=new Set(conservar||[]),elegidas=new Set([...pedidas,...(iguales||[])]),nueva=captura.snapshot;
  const clave=f=>f.w.id+'|'+(f.fin?'FINIQUITO':'NOMINA'),previas=new Map((anterior?.modelo?.filas||[]).map(f=>[clave(f),f]));
  const falta=(captura.pendientes||[]).find(x=>!elegidas.has(x.id+'|NOMINA'));
  if(falta)throw Error('No se puede guardar el importe de hoy de '+falta.quien+': '+falta.motivo+'.');
  if(!elegidas.size){proyExigirAplicado(nueva.modelo,nueva.periodo,captura.pendientes);return captura;}
  const sinDesglose=(anterior?.items||[]).find(x=>elegidas.has(x.trabajador_id+'|'+(x.tipo||'NOMINA'))&&!previas.has(x.trabajador_id+'|'+(x.tipo||'NOMINA')));
  if(sinDesglose)throw Error('La fotografía anterior no guardó el desglose de '+sinDesglose.nombre+'; elige «El de hoy» para ese renglón.');
  const hoy=['no_trab','nombres','primer_apellido','segundo_apellido'],cuenta=['cuenta','clabe','banco'];
  // Un renglón que no cambió lleva la referencia vigente de su ajuste anual de ISR (pudo importarse otra vez con el mismo importe).
  const anual=(p,n,k)=>{if(!p.isr_anual&&!n.isr_anual)return {};if(!pedidas.has(k))return {isr_anual:n.isr_anual||undefined};const a=globalThis.isrAConservable?.(p,n);return a?{isr_anual:a}:{};};
  const conservada=(p,n,k)=>{
    if(!n)return p;const pago=n.pago===p.pago,w={...p.w,...Object.fromEntries([...hoy,...(pago?cuenta:[])].map(k=>[k,n.w[k]??null]))};
    return {...p,...anual(p,n,k),...(pago&&'sinCuenta' in n?{sinCuenta:n.sinCuenta}:{}),w,items:(p.items||[]).map(i=>({...i,w}))};
  };
  const usadas=new Set(),filas=nueva.modelo.filas.flatMap(f=>{const k=clave(f);if(!elegidas.has(k))return[f];usadas.add(k);return previas.has(k)?[conservada(previas.get(k),f,k)]:[];});
  for(const k of elegidas)if(!usadas.has(k)&&previas.has(k))filas.push(previas.get(k));
  if(!filas.length)throw Error('La fotografía quedaría vacía.');
  const suma=k=>redondearCentavos(filas.reduce((a,f)=>a+(Number(f[k])||0),0));
  const modelo={...nueva.modelo,filas,items:filas.flatMap(f=>f.items||[]),act:filas.filter(f=>!f.fin).map(f=>f.w),fins:filas.filter(f=>f.fin).map(f=>f.w),neto:suma('neto'),costo:suma('costo')};
  proyExigirAplicado(modelo,nueva.periodo,captura.pendientes);
  const trabajadores={...(nueva.trazabilidad?.trabajadores||{})};
  for(const k of elegidas){const id=k.split('|')[0],t=anterior?.trazabilidad?.trabajadores?.[id];if(t)trabajadores[id]=t;else if(!filas.some(f=>f.w.id===id))delete trabajadores[id];}
  const base=Object.fromEntries(Object.entries(nueva).filter(([k])=>!/^(total_|aguinaldo|jornada)/.test(k)));
  return {...captura,snapshot:{...base,...proyResumenFotografia(filas),modelo,trazabilidad:{...nueva.trazabilidad,trabajadores},...(pedidas.size?{renglones_conservados:[...pedidas].sort()}:{})}};
}
// op.revisar (semana terminada): quien no tenga su ISR mensual vigente queda en «pendientes» para conservar su renglón anterior, en vez de detener a todo el centro.
// op.guardar: conserva el ISR calculado; sólo lo piden crear y preparar (op.solo: el de esas personas). Consultar o comparar no escribe nada.
// op.consulta: los pendientes se devuelven, porque pueden ser de un cierre autorizado que responde con su versión sellada.
async function proySnapshotIntegrado(sem,periodo,op={}){
  const obra=OBRA;if(!obra)throw Error('Selecciona un centro.');
  const entradas=typeof leerEntradasNominaRapidas==='function'?await leerEntradasNominaRapidas(obra.id,sem):null;
  const source=entradas||await window.PLATINUM_FLOWS.call('FUENTE',{obra_id:obra.id,semana:sem});
  if(!await pyDatosFrescos(entradas)||OBRA?.id!==obra.id)throw Error('No se pudo preparar con datos actuales.');
  const [desde,hasta]=semRange(sem);
  const entradasHistoricas={workers:WORKERS,desc:DESC};
  const historico=periodo==='SEMANAL'&&hasta<today()?await proyLeerContextoHistorico(WORKERS,DESC,obra.id,hasta,w=>typeof rangoPropioDe==='function'?rangoPropioDe(w,desde,hasta)[1]:hasta):null;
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
  // Al crear o volver a tomar la fotografía: un activo sin sueldo quedaría en $0.00 sin que nadie lo notara.
  if(op.guardar===true&&!op.solo&&!(await proyConfirmaSinSueldo(act)))throw Error('No se tomó la fotografía. Captura el sueldo que falta en la ficha y vuelve a intentarlo.');
  if(op.guardar===true&&!op.solo&&!difConfirmaDias(act.map(w=>({w,sem:'S'+sem})),'Tomar la fotografía'))throw Error('No se tomó la fotografía. Corrige los diferenciales en Proyección de nómina y vuelve a intentarlo.');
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
  live=await isrAplicarAjustes(live,{fotografia:true,guardar:op.guardar===true,...(op.solo?{solo:op.solo}:{}),...(op.revisar?{reunir:true,reservada:true}:op.consulta?{reunir:true}:{})});
  const pendientes=live.isr_pendientes||[];if(pendientes.length){live={...live};delete live.isr_pendientes;}
  // Aguinaldo aplicado: neto incluido; sueldo y previsión sin cambio. Las mismas líneas entran a la huella de fuentes.
  // Semana terminada: una baja o un traslado capturado después no detiene a todo el centro; se revisa al guardar lo elegido (proyExigirAplicado).
  const aplicados=xs=>(xs||[]).filter(e=>!live.filas.some(f=>f.fin&&f.w.id===e.trabajador_id));
  live=op.revisar?aguinaldoAplicarModelo(live,aplicados(globalThis._PY_AGUINALDOS))
    :aguinaldoExigirCompleto(aguinaldoAplicarModelo(live,globalThis._PY_AGUINALDOS),globalThis._PY_AGUINALDOS,{periodo});
  // Horas extra y descansos laborados: mismo post-proceso; su neto entra al monto de la obligación (una sola).
  live=op.revisar?jornadaAplicarModelo(live,aplicados(globalThis._PY_JORNADAS))
    :jornadaExigirCompleto(jornadaAplicarModelo(live,globalThis._PY_JORNADAS),globalThis._PY_JORNADAS,{periodo});
  for(const f of live.filas)for(const k of ['isr_mensual','isr_anual','isr_compensacion'])if(f[k])trazabilidad.trabajadores[f.w.id][k]=f[k];
  for(const f of live.filas)if(f.aguinaldo&&trazabilidad.trabajadores[f.w.id])trazabilidad.trabajadores[f.w.id].aguinaldo={lineas:f.aguinaldo.lineas,bruto:f.aguinaldo.bruto,isr:f.aguinaldo.isr,neto:f.aguinaldo.neto};
  for(const f of live.filas)if(f.jornada&&trazabilidad.trabajadores[f.w.id])trazabilidad.trabajadores[f.w.id].jornada={eventos:f.jornada.eventos,bruto:f.jornada.bruto,exento:f.jornada.exento,gravado:f.jornada.gravado,isr:f.jornada.isr,neto:f.jornada.neto,sbc_variable:f.jornada.sbc_variable};
  // Sólo los campos necesarios para reproducir las exportaciones, no el expediente personal.
  const fields=['id','obra_id','no_trab','nombres','primer_apellido','segundo_apellido','contratista','puesto','periodo_pago','cuenta','clabe','banco','forma_pago','fecha_baja'];
  const filas=live.filas.map(f=>{const w=Object.fromEntries(fields.map(k=>[k,f.w[k]??null]));const fila={...f,w,items:f.items.map(i=>({...i,w}))};delete fila.isr_quincena;return fila;}); // el ISR de la primera quincena sólo informa: el sueldo ya lo trae
  const modelo={...live,filas,items:filas.flatMap(f=>f.items),act:filas.filter(f=>!f.fin).map(f=>f.w),fins:filas.filter(f=>f.fin).map(f=>f.w)};
  const snapshot={obra_id:obra.id,empresa_codigo:empresaDeObra(obra),obra:obra.nombre,semana:sem,periodo,desde,hasta,formula_version:MOTOR_NOMINA_VERSION,...proyResumenFotografia(filas),total_neto:modelo.neto,modelo};
  snapshot.trazabilidad=trazabilidad;
  if(historico)snapshot.contexto_historico=historico.trazabilidad;
  return {obra_id:obra.id,semana:sem,periodo,snapshot,fuente:source.fuente,...(pendientes.length?{pendientes:pendientes.map(x=>({id:x.id,quien:x.quien,delta:x.delta??null,...(x.reservada?{reservada:true}:{}),motivo:x.reservada?x.motivo:`falta su ajuste ${x.anual?'anual de ISR':'ISR mensual'} (${x.motivo})`}))}:{})};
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
  $,esc,money,table:ctrlTabla,modal,toast,fullName,capture:proySnapshotIntegrado,mezclar:proyMezclarFotografia,
  reload:()=>loadObraData(OBRA.id),go:async id=>{await selectObra(id);if(OBRA?.id!==id)throw Error('No se pudo abrir el centro.');},
  openNoi:ctrlOpenConciliacion,openPayments:openControlPagos,openControl:openControlEmpresarial,
  exportRows:(title,headers,rows,name)=>ctrlExportar(title,headers,rows,name,'FLUJO_INTEGRADO'),
  readReceipt:leerReciboArchivado
});
init();
