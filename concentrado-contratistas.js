/* PLATINUM OS · Concentrado de nómina a demanda por contratista, de un centro o de todos los de la empresa.
   NOI es fuente fiscal; pagos/cheques y proyecciones se etiquetan sin inventar ISR/IMSS.
   Mandan las FECHAS: cada centro numera sus semanas desde su propio inicio (la misma semana es S39 en uno y S28 en otro),
   por eso los renglones se agrupan por el rango de fechas de su periodo y nunca por el número. */
const CC_CENT = v => Math.round(Number(v || 0) * 100) / 100;
const CC_TABLA = 'control_desglose_noi';
const CC_MESES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
let CC_REPORTE = null;
async function ccAuditar(obra, accion, detalle = {}) {
  if (!sb || !USER || !obra || !puedeEditarTrabajador()) return;
  try { await sb.from('control_bitacora').insert({obra_id:obra.id,modulo:'CONCENTRADO_CONTRATISTAS',accion,detalle,actor_email:USER.email||''}); }
  catch(e) { console.warn('Bitácora concentrado:',e); }
}
function ccObra() {
  const id = document.getElementById('cc-obra')?.value;
  return OBRAS.find(o => o.id === id && empresaDeObra(o) === EMPRESA_ACTIVA);
}
function ccCentros() { const o = ccObra(); return o ? [o] : obrasEmpresa(EMPRESA_ACTIVA); }
function ccRango(d, h) {
  const [a,m,x] = String(d).split('-').map(Number), [b,n,y] = String(h).split('-').map(Number);
  return a === b && m === n ? `${x}–${y} ${CC_MESES[m-1]} ${a}` : a === b ? `${x} ${CC_MESES[m-1]} – ${y} ${CC_MESES[n-1]} ${a}` : `${x} ${CC_MESES[m-1]} ${a} – ${y} ${CC_MESES[n-1]} ${b}`;
}
/* Calendario de un centro. JIRE y las quincenas: sólo los periodos documentados. Semanas de PLATINUM: corridas desde la
   semana 1 del centro (semanaBaseObra), sin reiniciar al cambiar de año. docs = PLATINUM_PERIODOS.lista(centro). */
function ccCalendarioDe(obra, docs, estricto) {
  const ord = (docs || []).filter(p => p.clase === 'ORDINARIO'), base = estricto ? null : semanaBaseObra(obra);
  const claves = p => [...new Set([p.semana,...(p.claves_compatibles || [])].map(Number))];
  const doc = p => ({clave:Number(p.semana),claves:claves(p),periodicidad:p.periodicidad,desde:p.desde,hasta:p.hasta,anio:Number(p.anio),
    rotulo:p.periodicidad === 'QUINCENAL' ? `Quincena ${p.numero_noi ?? Number(p.semana) % 100}` : estricto ? (p.numero_noi ? `NOI ${p.numero_noi}` : `S${p.semana}`) : `S${p.semana}`});
  const semana = n => { const desde = retSumarDias(base,(n-1)*7); return {clave:n,claves:[n],periodicidad:'SEMANAL',desde,hasta:retSumarDias(desde,6),anio:ejercicioSemana(obra,n),rotulo:`S${n}`}; };
  const hayQ = ord.some(p => p.periodicidad === 'QUINCENAL');
  return {
    /* Periodo de una clave guardada. Sin fechas documentadas devuelve null: ese renglón se informa aparte, no se adivina. */
    de(valor, {periodicidad, anio} = {}) {
      const n = Number(String(valor ?? '').replace(/\D/g,'')); if (!n) return null;
      const per = esClaveQuincenal(n) ? 'QUINCENAL' : periodicidad || (estricto ? null : 'SEMANAL');
      const hits = ord.filter(p => (!per || p.periodicidad === per) && claves(p).includes(n));
      const exactos = hits.length > 1 && anio ? hits.filter(p => Number(p.anio) === Number(anio)) : hits;
      if (exactos.length === 1) return doc(exactos[0]);
      if (hits.length || estricto || per === 'QUINCENAL' && (hayQ || esClaveQuincenal(n)) || !semanaValida(n)) return null;
      return semana(n);
    },
    /* Periodos que TERMINAN entre las dos fechas (los que se pagan en ese rango). */
    lista(desde, hasta) {
      const out = ord.filter(p => (estricto || p.periodicidad === 'QUINCENAL') && p.hasta >= desde && p.hasta <= hasta).map(doc);
      if (!estricto) for (let n = Math.max(1,Math.floor((retFecha(desde)-retFecha(base))/604800000)); n <= semanaMaxima(); n++) {
        const s = semana(n); if (s.hasta > hasta) break; if (s.hasta >= desde) out.push(s);
      }
      return out.sort((a,b) => a.desde.localeCompare(b.desde) || a.hasta.localeCompare(b.hasta));
    }
  };
}
async function ccCalendario(obra) {
  const P = window.PLATINUM_PERIODOS; if (P) await P.cargar(obra.id);
  return ccCalendarioDe(obra, P?.lista(obra.id) || [], !!P?.estricto(obra));
}
function ccParametros() {
  const obra = ccObra(), desde = $('cc-d1')?.value, hasta = $('cc-d2')?.value, ok = v => /^\d{4}-\d\d-\d\d$/.test(v || '');
  if (!ok(desde) || !ok(hasta) || desde > hasta) throw new Error('Revisa las fechas: «Del» no puede ser posterior a «Al».');
  if ((retFecha(hasta)-retFecha(desde))/86400000 > 750) throw new Error('El rango es demasiado largo. Consulta hasta dos años a la vez.');
  return {obra:obra || null, centros:ccCentros(), desde, hasta, contratista: $('cc-contratista')?.value || ''};
}
function openCtrlConcentradoContratistas() {
  if (!OBRA) return toast('Selecciona un centro de trabajo.', 'err');
  const centros = obrasEmpresa(EMPRESA_ACTIVA);
  modal(ctrlNav('📒 Concentrado por contratista') + `<div class="m-body">
    <p class="fhint">Mandan las fechas: se suman los periodos que terminan entre «Del» y «Al», cada centro con su propio número de semana. NOI aporta los impuestos; un pago o proyección sin NOI sólo aporta el neto y queda identificado.</p>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">
      <div><label for="cc-obra">Centro de trabajo</label><select id="cc-obra" onchange="ccCambiarObra()"><option value="">Todos los centros de ${esc(EMPRESAS[EMPRESA_ACTIVA]?.corto || EMPRESA_ACTIVA)}</option>${centros.map(o => `<option value="${o.id}" ${o.id === OBRA.id ? 'selected' : ''}>${esc(o.nombre)}</option>`).join('')}</select></div>
      <div><label for="cc-periodo">Semana del centro</label><select id="cc-periodo" onchange="ccElegirPeriodo()"><option value="">Rango de fechas</option></select></div>
      <div><label for="cc-d1">Del</label><input id="cc-d1" type="date" onchange="ccFechasPropias()"></div>
      <div><label for="cc-d2">Al</label><input id="cc-d2" type="date" onchange="ccFechasPropias()"></div>
      <div><label for="cc-contratista">Contratista</label><select id="cc-contratista"><option value="">Todos</option></select></div>
    </div>
    <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin-top:10px">
      <button id="cc-generar" class="btn dark" onclick="ccGenerar()">Generar</button>
      <button id="cc-exportar" class="btn" onclick="ccExportar()" disabled>⬇ Excel</button>
      <button class="btn" onclick="ccAyuda()">? Guía</button>
    </div>
    ${puedeEditarTrabajador() ? `<details id="cc-importar" style="border:1px solid var(--line);border-radius:8px;padding:10px;margin-top:12px">
      <summary style="cursor:pointer;font-weight:700">Importar desglose global NOI (.xlsx o .xls)</summary>
      <div class="fhint" style="margin:6px 0">Elige la semana del reporte y el archivo. Se reparte entre los contratistas de este centro según quién era el contratista de cada persona al cerrar esa semana. Si la semana ya tiene otros importes, te enseña qué cambia y pide el motivo antes de reemplazarlos.</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px">
        <div><label for="cc-imp-periodo">Semana del reporte</label><select id="cc-imp-periodo"></select></div>
        <div><label for="cc-archivo">Archivo NOI</label><input id="cc-archivo" type="file" accept=".xlsx,.xls" onchange="ccImportar(this)"></div>
      </div></details>` : ''}
    <div id="cc-resultado" style="margin-top:12px"></div></div>`, 'lg');
  ccCambiarObra(); ccAuditar(OBRA,'ABRIR');
}
function ccFechasPropias() { if ($('cc-periodo')) $('cc-periodo').value = ''; }
function ccElegirPeriodo() { const [d,h] = String($('cc-periodo').value).split('|'); if (d && h) { $('cc-d1').value = d; $('cc-d2').value = h; } }
/* Periodos ofrecidos para un centro: desde su primera semana hasta la que está en curso, la más reciente primero. */
function ccOpcionesPeriodo(cal, obra) {
  const hoy = today(), tope = retSumarDias(hoy,16);
  return cal.lista('2020-01-01',tope).filter(p => p.desde <= hoy).reverse();
}
async function ccCambiarObra() {
  CC_REPORTE = null;
  const obra = ccObra(), sel = $('cc-contratista'), turno = window._CCTURNO = (window._CCTURNO || 0) + 1; if (!sel) return;
  const centros = ccCentros(), ids = centros.map(o => o.id), hoy = today();
  $('cc-exportar').disabled = true; $('cc-resultado').innerHTML = '';
  $('cc-periodo').disabled = !obra; if ($('cc-importar')) $('cc-importar').hidden = !obra;
  try {
    if (obra) {
      const cal = await ccCalendario(obra); if (turno !== window._CCTURNO || !$('cc-periodo')) return;
      const lista = ccOpcionesPeriodo(cal,obra), op = p => `<option value="${p.desde}|${p.hasta}">${esc(p.rotulo)} · ${esc(ccRango(p.desde,p.hasta))}</option>`;
      $('cc-periodo').innerHTML = '<option value="">Rango de fechas</option>' + lista.map(op).join('');
      $('cc-d1').value = lista.length ? lista[lista.length-1].desde : hoy.slice(0,4)+'-01-01';
      $('cc-d2').value = lista.length ? lista.reduce((m,p) => p.hasta > m ? p.hasta : m,'') : hoy;
      if ($('cc-imp-periodo')) {
        $('cc-imp-periodo').innerHTML = lista.map(p => `<option value="${p.clave}|${p.periodicidad}|${p.anio}|${p.desde}|${p.hasta}">${esc(p.rotulo)} · ${esc(ccRango(p.desde,p.hasta))}</option>`).join('');
        const ult = lista.findIndex(p => p.hasta < hoy); if (ult >= 0) $('cc-imp-periodo').selectedIndex = ult;
      }
    } else {
      $('cc-periodo').innerHTML = '<option value="">Rango de fechas</option>';
      $('cc-d1').value = hoy.slice(0,8)+'01'; $('cc-d2').value = weekBounds()[1];
    }
    const [actuales,historicos] = await Promise.all([
      fetchAllRows(() => sb.from('trabajadores').select('id,contratista').in('obra_id',ids)),
      fetchAllRows(() => sb.from(CC_TABLA).select('id,contratista').in('obra_id',ids))
    ]);
    if (turno !== window._CCTURNO || !$('cc-contratista')) return;
    if (actuales.error || historicos.error) throw actuales.error || historicos.error;
    const nombres = [...new Set([...actuales.data,...historicos.data].map(w => String(w.contratista || '').trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b,'es'));
    if (!nombres.includes('SIN VINCULAR')) nombres.push('SIN VINCULAR');
    window._CCNOMBRES = nombres.filter(n => n !== 'SIN VINCULAR');
    sel.innerHTML = '<option value="">Todos</option>' + nombres.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  } catch (e) { toast(e.message,'err'); }
}
function ccNombre(w) { return [w.primer_apellido, w.segundo_apellido, w.nombres].filter(Boolean).join(' '); }
/* Evidencia de pago de un renglón: sólo pagos y cheques del mismo periodo y concepto (la nómina no se compara con el
   cheque de un finiquito). */
function ccEvidencia(pagos, cheques, neto) {
  const cobrado = cheques.filter(x => ['EXPEDIDO','ENTREGADO'].includes(x.estatus));
  const pagado = CC_CENT([...pagos, ...cobrado].reduce((s,x) => s + Number(x.importe || 0), 0));
  const forma = cheques.length ? (pagos.length ? 'MIXTO' : 'CHEQUE') : (pagos.length ? 'TRANSFERENCIA' : 'SIN PAGO');
  const estado = pagado ? (Math.abs(CC_CENT(pagado - neto)) <= .01 ? 'COINCIDE' : `DIF. $${money(CC_CENT(pagado - neto))}`) : (cheques.some(x => x.estatus === 'PENDIENTE') ? 'CHEQUE PENDIENTE' : 'SIN PAGO REGISTRADO');
  return {forma, estado, pagado};
}
/* Contratista de la persona en una fecha: el que tenía antes del primer cambio posterior a esa fecha; sin cambios, el actual. */
function ccContratistaAl(w, cambios, fecha) {
  const corte = Date.parse(retSumarDias(fecha,1)+'T00:00:00-06:00'); let primero = null;
  for (const h of cambios || []) {
    if (!h.antes || h.antes === h.despues || Date.parse(h.fecha) < corte) continue;
    if (!primero || Date.parse(h.fecha) < Date.parse(primero.fecha)) primero = h;
  }
  return primero ? primero.antes : w?.contratista || '';
}
async function ccCambiosContratista(ids, desde) {
  const out = new Map(), unicos = [...new Set(ids)].filter(Boolean);
  for (let i = 0; i < unicos.length; i += 80) {
    const {data,error} = await fetchAllRows(() => sb.from('historial').select('id,trabajador_id,fecha,antes:datos_antes->>contratista,despues:datos_despues->>contratista').in('trabajador_id',unicos.slice(i,i+80)).gte('fecha',desde+'T00:00:00-06:00'));
    if (error) throw error;
    for (const h of data) if (h.antes && h.antes !== h.despues) { if (!out.has(h.trabajador_id)) out.set(h.trabajador_id,[]); out.get(h.trabajador_id).push(h); }
  }
  return out;
}
/* Lectura de un centro para el rango. Los pagos y cheques se buscan por la clave de SUS periodos, no por el año en que se
   pagaron (una semana de diciembre pagada el 2 de enero sigue siendo de diciembre). */
async function ccLeerCentro(obra, desde, hasta) {
  const cal = await ccCalendario(obra), periodos = cal.lista(desde,hasta), nums = [...new Set(periodos.flatMap(p => p.claves))];
  if (!nums.length) return {obra,cal,periodos,noi:[],pagos:[],cheques:[],proyecciones:[],fin:[],workers:new Map(),referidos:new Set()};
  const claves = nums.flatMap(n => ['S'+n,String(n)]), hoy = today(), vigentes = periodos.filter(p => p.desde <= hoy && p.hasta >= hoy);
  const [wr,nr,pr,cr,ar,fr,rr] = await Promise.all([
    fetchAllRows(() => sb.from('trabajadores').select('id,no_trab,contratista,nombres,primer_apellido,segundo_apellido,periodo_pago').eq('obra_id',obra.id)),
    fetchAllRows(() => sb.from(CC_TABLA).select('*').eq('obra_id',obra.id).in('semana',nums)),
    fetchAllRows(() => sb.from('pagos').select('id,obra_id,trabajador_id,semana,importe,medio,banco,folio_lote,fecha_pago,created_at').eq('obra_id',obra.id).eq('estado','EXITOSO').in('semana',claves)),
    fetchAllRows(() => sb.from('cheques').select('id,trabajador_id,no_trab,nombre,contratista,semana,importe,estatus,tipo_pago').eq('obra_id',obra.id).eq('eliminado',false).neq('estatus','CANCELADO').in('semana',claves)),
    vigentes.length ? fetchAllRows(() => sb.from('auditoria_calculos_nomina').select('id,trabajador_id,periodo,monto_aplicado,neto:resultado->>neto,created_at').eq('obra_id',obra.id).eq('tipo_calculo','PROYECCION_NOMINA').in('periodo',vigentes.flatMap(p => p.claves).map(n => 'S'+n)).gte('created_at',retSumarDias(vigentes[0].desde,-10)+'T00:00:00-06:00')) : {data:[]},
    fetchAllRows(() => sb.from('control_finiquitos_transferencia').select('id,pago_id').eq('obra_id',obra.id).not('pago_id','is',null)),
    fetchAllRows(() => sb.from(CC_TABLA).select('id,cheque_referencia_id').eq('obra_id',obra.id).not('cheque_referencia_id','is',null))
  ]);
  const error = [wr,nr,pr,cr,ar,fr,rr].find(x => x.error)?.error; if (error) throw error;
  const workers = new Map(wr.data.map(w => [w.id,w])), faltan = [...new Set([...pr.data,...cr.data,...nr.data].map(x => x.trabajador_id))].filter(id => id && !workers.has(id));
  // Personas que hoy están en otro centro: su pago de este centro no se pierde.
  for (let i = 0; i < faltan.length; i += 80) {
    const r = await fetchAllRows(() => sb.from('trabajadores').select('id,no_trab,contratista,nombres,primer_apellido,segundo_apellido,periodo_pago').in('id',faltan.slice(i,i+80)));
    if (r.error) throw r.error; for (const w of r.data) workers.set(w.id,w);
  }
  const unicos = window.PLATINUM_FLOWS ? window.PLATINUM_FLOWS.pagosUnicos(pr.data) : pr.data;
  // Cheque citado por un renglón NOI de otra semana: se trae aunque su propia semana quede fuera del rango.
  const refs = nr.data.map(x => x.cheque_referencia_id).filter(id => id && !cr.data.some(c => c.id === id)), extra = [];
  for (let i = 0; i < refs.length; i += 80) { const r = await fetchAllRows(() => sb.from('cheques').select('id,trabajador_id,no_trab,nombre,contratista,semana,importe,estatus,tipo_pago').in('id',refs.slice(i,i+80))); if (r.error) throw r.error; extra.push(...r.data); }
  return {obra,cal,periodos,noi:nr.data,pagos:unicos,repetidos:pr.data.length-unicos.length,cheques:cr.data,chequesRef:new Map([...cr.data,...extra].map(c => [c.id,c])),proyecciones:ar.data,fin:new Set(fr.data.map(x => x.pago_id)),workers,referidos:new Set(rr.data.map(x => x.cheque_referencia_id))};
}
/* Renglones de un centro: uno por persona, periodo y concepto (nómina o finiquito), con el rango de fechas de su periodo. */
function ccFilasCentro(L, desde, hasta, cambios = new Map()) {
  const {obra,cal,workers} = L, filas = [], sinFecha = [], vistos = new Set();
  const enRango = p => p && p.hasta >= desde && p.hasta <= hasta, llave = (p,t,c) => `${p.desde}|${p.hasta}|${t}|${c}`;
  const periodoDe = (sem,w,anio) => cal.de(sem,{periodicidad:w?.periodo_pago === 'QUINCENAL' ? 'QUINCENAL' : w ? 'SEMANAL' : undefined,anio}) || (w ? cal.de(sem,{anio}) : null);
  const mov = new Map(), agrega = (x,tipo,concepto) => {
    const w = workers.get(x.trabajador_id), p = periodoDe(x.semana,w);
    if (!p) { sinFecha.push({obra,semana:x.semana,importe:Number(x.importe) || 0}); return; } if (!enRango(p)) return;
    const k = llave(p,x.trabajador_id,concepto), v = mov.get(k) || {p,w,concepto,trabajador_id:x.trabajador_id,x,pagos:[],cheques:[]}; v[tipo].push(x); mov.set(k,v);
  };
  for (const x of L.pagos) agrega(x,'pagos',L.fin.has(x.id) ? 'FINIQUITO' : 'NOMINA');
  for (const x of L.cheques) if (!L.referidos.has(x.id)) agrega(x,'cheques',x.tipo_pago === 'FINIQUITO' ? 'FINIQUITO' : 'NOMINA');
  const base = p => ({obra_id:obra.id,obra:obra.nombre,desde:p.desde,hasta:p.hasta,semana:p.clave,rotulo:p.rotulo});
  for (const x of L.noi) {
    const w = workers.get(x.trabajador_id), p = periodoDe(x.semana,w,x.anio), concepto = x.tipo_calculo === 'FINIQUITO' ? 'FINIQUITO' : 'NOMINA';
    if (!p) { sinFecha.push({obra,semana:'S'+x.semana,importe:Number(x.neto) || 0}); continue; } if (!enRango(p)) continue;
    const k = x.trabajador_id ? llave(p,x.trabajador_id,concepto) : ''; if (k) vistos.add(k);
    const m = k && mov.get(k), ref = x.cheque_referencia_id ? L.chequesRef.get(x.cheque_referencia_id) : null, ch = [...(m?.cheques || [])]; if (ref && !ch.some(c => c.id === ref.id)) ch.push(ref);
    const ev = ccEvidencia(m?.pagos || [],ch,Number(x.neto));
    filas.push({...x,...base(p),concepto,fuente:x.fuente_documental === 'HISTORICO_MANUAL' ? 'HISTÓRICO MANUAL' : 'NOI',forma:ev.pagado ? ev.forma : (x.metodo_pago_origen || ev.forma),estado_pago:ev.estado,pagado:ev.pagado});
  }
  const contratista = (w,p,x) => ccContratistaAl(w,cambios.get(w?.id),p.hasta) || x?.contratista || 'SIN CONTRATISTA', ultimas = new Map();
  for (const x of L.proyecciones) {
    const w = workers.get(x.trabajador_id), p = w && periodoDe(x.periodo,w); if (!p || !enRango(p)) continue;
    const k = llave(p,x.trabajador_id,'NOMINA'); if (vistos.has(k)) continue; const old = ultimas.get(k); if (!old || x.created_at > old.x.created_at) ultimas.set(k,{x,w,p});
  }
  for (const [k,{x,w,p}] of ultimas) {
    const neto = Number(x.monto_aplicado ?? x.neto); if (!Number.isFinite(neto)) continue; vistos.add(k);
    const ev = ccEvidencia(mov.get(k)?.pagos || [],mov.get(k)?.cheques || [],neto);
    filas.push({...base(p),concepto:'NOMINA',trabajador_id:w.id,trabajador_numero:w.no_trab,trabajador_nombre:ccNombre(w),contratista:contratista(w,p),percepciones:null,isr:null,imss:null,neto:CC_CENT(neto),fuente:'PROYECCIÓN',forma:ev.pagado ? ev.forma : 'POR DEFINIR',estado_pago:ev.pagado ? ev.estado : 'NO TIMBRADO',pagado:ev.pagado});
  }
  for (const [k,v] of mov) {
    if (vistos.has(k)) continue; const cobrados = v.cheques.filter(c => ['EXPEDIDO','ENTREGADO'].includes(c.estatus)), xs = [...v.pagos,...cobrados]; if (!xs.length) continue;
    const neto = CC_CENT(xs.reduce((s,x) => s + Number(x.importe || 0),0)), formas = [v.pagos.length && 'TRANSFERENCIA',cobrados.length && 'CHEQUE'].filter(Boolean);
    filas.push({...base(v.p),concepto:v.concepto,trabajador_id:v.trabajador_id,trabajador_numero:v.w?.no_trab ?? v.x.no_trab ?? null,trabajador_nombre:v.w ? ccNombre(v.w) : v.x.nombre || 'Persona fuera de tus centros',contratista:contratista(v.w,v.p,cobrados[0]),percepciones:null,isr:null,imss:null,neto,fuente:v.concepto === 'FINIQUITO' ? 'FINIQUITO PAGADO' : 'PAGO SIN NOI',forma:formas.join(' + '),estado_pago:v.concepto === 'FINIQUITO' ? 'PAGADO' : 'NOI PENDIENTE',pagado:neto});
  }
  return {filas,sinFecha};
}
const ccFiscal = x => x.fuente === 'NOI' || x.fuente === 'HISTÓRICO MANUAL';
/* Grupo = mismas fechas + mismo contratista, aunque cada centro use otro número de semana. */
function ccAgrupar(filas) {
  const grupos = new Map();
  for (const x of filas) {
    const k = `${x.desde}|${x.hasta}|${x.contratista}`, g = grupos.get(k) || {clave:k,desde:x.desde,hasta:x.hasta,contr:x.contratista,filas:[],personas:new Set(),centros:new Map(),conNoi:0,bruto:0,isr:0,imss:0,nomina:0,finiquito:0,neto:0,pagado:0,proy:0,dif:0,fiscal:false};
    g.filas.push(x);g.personas.add(x.trabajador_id || `${x.obra_id}#${x.trabajador_numero}`);g.centros.set(x.obra,x.rotulo);
    g.neto = CC_CENT(g.neto+Number(x.neto));g[x.concepto === 'FINIQUITO' ? 'finiquito' : 'nomina'] = CC_CENT(g[x.concepto === 'FINIQUITO' ? 'finiquito' : 'nomina']+Number(x.neto));g.pagado = CC_CENT(g.pagado+Number(x.pagado));
    if (ccFiscal(x)) { g.fiscal = true;for (const [a,b] of [['bruto','percepciones'],['isr','isr'],['imss','imss']]) g[a] = CC_CENT(g[a]+Number(x[b])); }
    if (x.fuente === 'NOI') { g.conNoi++;if (x.estado_pago !== 'COINCIDE') g.dif++; } if (x.fuente === 'PROYECCIÓN') g.proy++;
    grupos.set(k,g);
  }
  return [...grupos.values()].sort((a,b) => a.desde.localeCompare(b.desde) || a.hasta.localeCompare(b.hasta) || a.contr.localeCompare(b.contr,'es'));
}
function ccEtiquetaCentros(g, varios) { const xs = [...g.centros]; return varios ? xs.map(([o,r]) => `${o}: ${r}`).join(' · ') : [...new Set(xs.map(x => x[1]))].join(' · '); }
async function ccGenerar() {
  let p; try { p = ccParametros(); } catch (e) { return toast(e.message, 'err'); }
  const btn = $('cc-generar'); btn.disabled = true; $('cc-resultado').innerHTML = '<div class="empty"><span class="spin"></span> Consultando fuentes...</div>';
  try {
    let filas = [], sinFecha = [], repetidos = 0;
    for (const obra of p.centros) {
      const L = await ccLeerCentro(obra,p.desde,p.hasta), conNoi = new Set(L.noi.map(x => x.trabajador_id+'|'+x.semana));
      const solos = [...L.pagos,...L.cheques].filter(x => !conNoi.has(x.trabajador_id+'|'+String(x.semana).replace(/\D/g,''))).map(x => x.trabajador_id);
      const r = ccFilasCentro(L,p.desde,p.hasta,await ccCambiosContratista([...solos,...L.proyecciones.map(x => x.trabajador_id)],p.desde));
      filas.push(...r.filas); sinFecha.push(...r.sinFecha); repetidos += L.repetidos || 0;
    }
    if (!$('cc-resultado')) return;
    const lista = filas.filter(x => !p.contratista || x.contratista === p.contratista).sort((a,b) => a.desde.localeCompare(b.desde) || a.contratista.localeCompare(b.contratista,'es') || a.obra.localeCompare(b.obra,'es') || (a.trabajador_numero || 0)-(b.trabajador_numero || 0));
    CC_REPORTE = {...p,filas:lista,generado:new Date()}; $('cc-exportar').disabled = !lista.length;
    ccPintar({sinFecha,repetidos});
    await ccAuditar(p.obra || OBRA,'GENERAR',{desde:p.desde,hasta:p.hasta,centros:p.centros.length,contratista:p.contratista,filas:lista.length});
  } catch (e) { if ($('cc-resultado')) $('cc-resultado').innerHTML = `<div class="empty">⚠️ ${esc(ctrlFaltaScript(e))}</div>`; } finally { btn.disabled = false; }
}
function ccPintar({sinFecha = [], repetidos = 0} = {}) {
  const r = CC_REPORTE, lista = r.filas, varios = r.centros.length > 1, grupos = window._CCGRUPOS = ccAgrupar(lista);
  const suma = k => CC_CENT(grupos.reduce((s,g) => s + g[k],0)), nomina = lista.filter(x => x.concepto !== 'FINIQUITO'), conNOI = nomina.filter(x => x.fuente === 'NOI').length, m = v => '$'+money(v);
  const total = new Map(); for (const g of grupos) { const t = total.get(g.contr) || {nomina:0,finiquito:0,neto:0}; for (const k of ['nomina','finiquito','neto']) t[k] = CC_CENT(t[k]+g[k]); total.set(g.contr,t); }
  const avisos = [sinFecha.length && `${sinFecha.length} registro(s) por ${m(CC_CENT(sinFecha.reduce((s,x) => s+x.importe,0)))} tienen una semana sin fechas documentadas y no se sumaron: ${[...new Set(sinFecha.map(x => x.obra.nombre+' '+x.semana))].slice(0,8).join(', ')}.`,
    repetidos && `${repetidos} comprobante(s) repetido(s) de la misma operación se contaron una sola vez.`].filter(Boolean);
  $('cc-resultado').innerHTML = `<div class="stats"><div class="stat b"><div class="n">${m(suma('nomina'))}</div><div class="l">Nómina neta${nomina.some(x => x.fuente === 'PROYECCIÓN') ? ' · incluye proyección' : ''}</div></div><div class="stat"><div class="n">${m(suma('finiquito'))}</div><div class="l">Finiquitos</div></div><div class="stat g"><div class="n">${conNOI}/${nomina.length}</div><div class="l">Con desglose NOI</div></div><div class="stat a"><div class="n">${nomina.filter(x => x.fuente === 'PROYECCIÓN').length}</div><div class="l">Proyección sin timbrar</div></div></div>
    <p class="fhint" style="margin-top:8px">${esc(varios ? 'Todos los centros' : r.centros[0]?.nombre || '')} · periodos que terminan del ${esc(fmtD(r.desde))} al ${esc(fmtD(r.hasta))} · consultado el ${esc(fechaHoraMexico(r.generado))}. ISR e IMSS salen de NOI o del histórico manual; “Pagado reg.” es transferencia exitosa o cheque expedido. Los finiquitos van aparte de la nómina. Abre un renglón para ver a las personas.</p>
    ${avisos.map(t => `<div class="fhint" role="status" style="background:var(--amber-bg);color:var(--txt);border-radius:8px;padding:8px 10px;margin-top:8px">⚠ ${esc(t)}</div>`).join('')}
    ${ctrlTabla(['PERIODO','CONTRATISTA','PERSONAS','CON NOI','PERCEPCIONES','ISR','IMSS','NÓMINA NETA','FINIQUITOS','PAGADO REG.','PROY.','DIFERENCIAS'],grupos.map((g,i) => `<tr onclick="ccPersonas(${i})" style="cursor:pointer"><td><button class="btn" style="padding:3px 8px" aria-label="Ver personas de ${esc(g.contr)}, ${esc(ccRango(g.desde,g.hasta))}">${esc(ccRango(g.desde,g.hasta))}</button><small style="color:var(--mut);display:block;white-space:normal;min-width:150px;max-width:260px;margin-top:3px">${esc(ccEtiquetaCentros(g,varios))}</small></td><td>${esc(g.contr)}</td><td>${g.personas.size}</td><td>${g.conNoi}/${g.filas.filter(x => x.concepto !== 'FINIQUITO').length}</td><td>${g.fiscal ? m(g.bruto) : '—'}</td><td>${g.fiscal ? m(g.isr) : '—'}</td><td>${g.fiscal ? m(g.imss) : '—'}</td><td><b>${m(g.nomina)}</b></td><td>${g.finiquito ? m(g.finiquito) : '—'}</td><td>${m(g.pagado)}</td><td>${g.proy}</td><td>${g.dif}</td></tr>`),'Sin NOI, pagos ni proyección en las fechas elegidas.')}
    ${grupos.length > total.size && total.size ? `<div class="sect" style="margin-top:14px">Total del rango por contratista</div>${ctrlTabla(['CONTRATISTA','NÓMINA NETA','FINIQUITOS','TOTAL'],[...total].sort((a,b) => a[0].localeCompare(b[0],'es')).map(([c,t]) => `<tr><td>${esc(c)}</td><td>${m(t.nomina)}</td><td>${t.finiquito ? m(t.finiquito) : '—'}</td><td><b>${m(t.neto)}</b></td></tr>`))}` : ''}`;
}
/* Personas de un renglón. Quien puede editar corrige aquí el contratista de lo importado de NOI, con motivo. */
function ccPersonas(i) {
  const g = window._CCGRUPOS?.[i]; if (!g) return; window._CCG = i;
  const edita = puedeEditarTrabajador(), m = v => v == null || v === '' ? '—' : '$'+money(v);
  modal2(`<div class="m-head"><h2>${esc(g.contr)} · ${esc(ccRango(g.desde,g.hasta))}</h2><button class="x" aria-label="Cerrar" onclick="closeModal2()">×</button></div><div class="m-body">
    ${ctrlTabla(['NO.','NOMBRE','CENTRO','CONCEPTO','PERCEPCIONES','ISR','IMSS','NETO','FUENTE','PAGO',''],g.filas.map((x,j) => `<tr><td>${x.trabajador_numero ?? '—'}</td><td>${esc(x.trabajador_nombre)}</td><td>${esc(x.obra)} · ${esc(x.rotulo)}</td><td>${x.concepto === 'FINIQUITO' ? 'Finiquito' : 'Nómina'}</td><td>${ccFiscal(x) ? m(x.percepciones) : '—'}</td><td>${ccFiscal(x) ? m(x.isr) : '—'}</td><td>${ccFiscal(x) ? m(x.imss) : '—'}</td><td><b>${m(x.neto)}</b></td><td>${esc(x.fuente)}${x.nota_origen ? `<br><small style="color:var(--mut);display:block;white-space:normal;max-width:150px">${esc(x.nota_origen)}</small>` : ''}</td><td>${esc(x.forma)}<br><small>${esc(x.estado_pago)}</small></td><td>${edita && x.id && ccFiscal(x) ? `<button class="btn" style="padding:3px 8px" onclick="ccCorregir(${i},${j})">Corregir contratista</button>` : ''}</td></tr>`))}
    <p class="fhint">El contratista de un renglón de NOI es el que se guardó al importar. En pagos sin NOI y en la proyección es el que la persona tenía al terminar el periodo, según su historial.</p></div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Cerrar</button></div>`,'xl');
}
async function ccCorregir(i, j) {
  const x = window._CCGRUPOS?.[i]?.filas[j]; if (!x || !exigeEdicion()) return;
  const iguales = CC_REPORTE.filas.filter(f => f.id && ccFiscal(f) && f.obra_id === x.obra_id && (x.trabajador_id ? f.trabajador_id === x.trabajador_id : f.id === x.id)), obra = OBRAS.find(o => o.id === x.obra_id);
  let candidatos = [];
  if (!x.trabajador_id) { const r = await fetchAllRows(() => sb.from('trabajadores').select('id,no_trab,contratista,nombres,primer_apellido,segundo_apellido').eq('obra_id',x.obra_id).eq('eliminado',false)); if (r.error) return toast(r.error.message,'err'); candidatos = r.data.sort((a,b) => (Number(b.no_trab) === Number(x.trabajador_numero))-(Number(a.no_trab) === Number(x.trabajador_numero)) || ccNombre(a).localeCompare(ccNombre(b),'es')); }
  window._CCCORR = {i,x,iguales,candidatos};
  modal2(`<div class="m-head"><h2>Corregir contratista</h2><button class="x" aria-label="Cerrar" onclick="closeModal2()">×</button></div><div class="m-body">
    <p><b>#${x.trabajador_numero} ${esc(x.trabajador_nombre)}</b> · ${esc(obra?.nombre || '')}<br><span class="fhint">Hoy está a nombre de <b>${esc(x.contratista)}</b>. Los importes de NOI no cambian; sólo a quién se le atribuyen.</span></p>
    ${candidatos.length ? `<label for="cc-c-persona">Persona del padrón</label><select id="cc-c-persona" onchange="ccCorregirPersona()"><option value="">Elige a la persona…</option>${candidatos.map(w => `<option value="${w.id}">#${w.no_trab ?? 's/n'} ${esc(ccNombre(w))} · ${esc(w.contratista || 'sin contratista')}</option>`).join('')}</select>` : ''}
    <label for="cc-c-contratista" style="margin-top:8px">Contratista correcto</label><select id="cc-c-contratista"><option value="">Elige…</option>${(window._CCNOMBRES || []).filter(n => n !== x.contratista).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select>
    ${iguales.length > 1 ? `<div style="margin-top:8px"><label>Periodos que se corrigen</label>${iguales.map(f => `<label style="display:flex;gap:8px;align-items:center;text-transform:none;color:var(--txt)"><input type="checkbox" style="width:18px;height:18px" data-cc-fila="${f.id}" ${f.contratista === x.contratista ? 'checked' : ''}><span>${esc(f.rotulo)} · ${esc(ccRango(f.desde,f.hasta))} · ${esc(f.contratista)} · $${money(f.neto)}</span></label>`).join('')}</div>` : ''}
    <label for="cc-c-motivo" style="margin-top:8px">Motivo</label><textarea id="cc-c-motivo" rows="2" placeholder="Por qué estaba a nombre de otro contratista"></textarea>
    <p class="fhint">Queda en la bitácora con tu usuario, el valor anterior y el motivo.</p></div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="cc-c-guardar" onclick="unaVez(this,ccGuardarCorreccion)">Guardar corrección</button></div>`,'md');
}
function ccCorregirPersona() {
  const w = window._CCCORR?.candidatos.find(c => c.id === $('cc-c-persona').value), s = $('cc-c-contratista');
  if (w?.contratista && [...s.options].some(o => o.value === w.contratista)) s.value = w.contratista;
}
async function ccGuardarCorreccion() {
  const {x,iguales} = window._CCCORR, marcas = [...document.querySelectorAll('[data-cc-fila]')], ids = iguales.length > 1 ? marcas.filter(c => c.checked).map(c => c.dataset.ccFila) : [x.id];
  const contratista = $('cc-c-contratista').value, motivo = $('cc-c-motivo').value.trim(), trabajador = $('cc-c-persona')?.value || null;
  if (!contratista) return toast('Elige el contratista correcto.','err'); if (!ids.length) return toast('Marca al menos un periodo.','err');
  if (!x.trabajador_id && !trabajador) return toast('Elige a la persona del padrón.','err'); if (motivo.length < 10) return toast('Escribe el motivo (al menos 10 letras).','err');
  markWrite(); const {data,error} = await sb.rpc('concentrado_corregir_contratista',{p_ids:ids,p_contratista:contratista,p_motivo:motivo,p_trabajador:trabajador});
  if (error) { toast(sinRespuesta(error) ? avisoDudoso('la corrección') : 'No se corrigió: '+ctrlFaltaScript(error),'err'); return; }
  toast(`${data?.corregidas ?? 0} renglón(es) corregido(s).`,'ok'); closeModal2(); closeModal2(); await ccGenerar();
}
/* Vincula cada fila de NOI con una persona del centro. La clave de NOI es una referencia del archivo, no una identidad:
   se reconoce por RFC, CURP, NSS o nombre (misma regla que el conciliador). Lo que no se reconoce queda SIN VINCULAR. */
function ccVincular(leidas, trab, obraId, cambios, hasta) {
  const cruces = new Map(ctrlCruzarIdentidadNOI(leidas,[],trab,obraId).map(c => [c.n,c])), porNo = new Map(trab.filter(w => !w.eliminado).map(w => [Number(w.no_trab),w]));
  return leidas.map(n => {
    const w = cruces.get(n)?.w || null, mismo = porNo.get(n.no), contratista = w ? ccContratistaAl(w,cambios.get(w.id),hasta) : '';
    const nota = !w ? (mismo ? `La clave NOI ${n.no} es de ${ccNombre(mismo)} en el padrón, pero el nombre no coincide` : 'Clave NOI sin persona en el padrón del centro')
      : !contratista ? 'Persona sin contratista en su ficha' : 'Contratista según historial al cierre de semana'+(Number(w.no_trab) !== n.no ? ` · clave NOI ${n.no}` : '');
    return {n,w,contratista:contratista || (w ? 'SIN CONTRATISTA' : 'SIN VINCULAR'),nota,numero:w ? Number(w.no_trab) : n.no};
  });
}
/* Una clave de NOI que ya se ligó a mano a una persona en esa semana sigue siendo ella: si no, al cargar otra vez el archivo
   salía repetida o volvía a quedar SIN VINCULAR. */
function ccLigadasAMano(cruces, guardadas, trab) {
  for (const x of guardadas) {
    const a = x.trabajador_id && /^Contratista corregido el .*?(?: · clave NOI (\d+))?$/.exec(x.nota_origen || ''), w = a && trab.find(t => t.id === x.trabajador_id); if (!w) continue;
    const c = cruces.find(c => !c.w && c.n.no === Number(a[1] || x.trabajador_numero));
    if (c && !cruces.some(o => o.w?.id === w.id)) Object.assign(c,{w,contratista:x.contratista,nota:x.nota_origen,numero:Number(x.trabajador_numero)});
  }
  return cruces;
}
/* Lo que hay que saber antes de guardar: de dónde parece ser el archivo, qué no se leyó y qué venía en blanco. */
function ccAvisosImportacion({avisos,sinLeer,vacios}) {
  const x = [];
  if (avisos.length) x.push({rojo:true,titulo:'Este archivo parece de otro periodo o de otro centro.',lista:avisos});
  if (sinLeer.length) x.push({titulo:`${sinLeer.length === 1 ? '1 renglón no se pudo leer y no se importa' : sinLeer.length+' renglones no se pudieron leer y no se importan'}:`,lista:[...sinLeer.slice(0,10).map(d => `${d.hoja}, fila ${d.fila}: ${d.texto}`),...(sinLeer.length > 10 ? [`y ${sinLeer.length-10} más`] : [])]});
  if (vacios.length) x.push({titulo:'ISR o IMSS en blanco (se guardan como $0.00):',lista:[vacios.slice(0,15).map(n => '#'+n).join(', ')+(vacios.length > 15 ? ` y ${vacios.length-15} más` : '')]});
  return x;
}
/* La semana ya tiene renglones de NOI: se enseña qué cambia, se pide el motivo y lo anterior queda completo en la bitácora. */
function ccReemplazo(st) {
  const {obra,periodo,distintas,nuevas,sobran,otras,iguales,avisos} = window._CCREEMP = st, m = v => '$'+money(v),
    cambios = (a,b) => [['Neto','neto'],['Percepciones','percepciones'],['ISR','isr'],['IMSS','imss'],['Subsidio','subsidio'],['Deducciones','total_deducciones']].filter(([,k]) => Math.abs(CC_CENT(Number(a[k])-Number(b[k]))) > .01).map(([t,k]) => `${t} ${m(a[k])} → <strong>${m(b[k])}</strong>`).join('<br>');
  modal2(`<div class="m-head"><h2>${distintas.length ? 'Reemplazar la carga de esta semana' : 'Esta semana ya tiene otro archivo'}</h2><button class="x" aria-label="Cerrar" onclick="closeModal2()">×</button></div><div class="m-body">
    <p><b>${esc(obra.nombre)}</b> · ${esc(periodo)} · archivo nuevo <b>${esc(st.archivo)}</b></p>
    ${avisos.map(a => `<div role="alert" style="background:var(--${a.rojo ? 'red' : 'amber'}-bg);border:1px solid var(--${a.rojo ? 'red' : 'amber'});border-radius:8px;padding:9px 11px;margin-top:8px"><b>${esc(a.titulo)}</b><ul style="margin:4px 0 0 18px">${a.lista.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('')}
    ${distintas.length ? `<div class="sect" style="margin-top:12px">${distintas.length === 1 ? 'Cambia 1 persona' : 'Cambian '+distintas.length+' personas'}</div><div style="max-height:240px;overflow:auto">${distintas.map(({x,old}) => `<div class="kv"><b>#${x.trabajador_numero} ${esc(x.trabajador_nombre)}</b><span>${cambios(old,x)}</span></div>`).join('')}</div>` : ''}
    <p class="fhint" style="margin-top:8px">${[nuevas.length && `Se agregan ${nuevas.length} que no estaban${nuevas.length <= 12 ? ': '+esc(nuevas.map(x => '#'+x.trabajador_numero+' '+x.trabajador_nombre).join(', ')) : ''}.`,iguales && (iguales === 1 ? '1 ya estaba con los mismos importes y no cambia.' : `${iguales} ya estaban con los mismos importes y no cambian.`),otras && (otras === 1 ? '1 de otro archivo se conserva.' : `${otras} de otro archivo se conservan.`),st.sueltas.length && `Quedan SIN VINCULAR ${st.sueltas.length}: podrás asignarlas después.`].filter(Boolean).join(' ')}</p>
    ${sobran.length ? `<label style="display:flex;gap:8px;align-items:flex-start;text-transform:none;color:var(--txt);margin-top:8px"><input type="checkbox" id="cc-r-retirar" style="width:18px;height:18px;flex:none" ${distintas.length ? 'checked' : ''}><span>Quitar también ${sobran.length === 1 ? 'a 1 persona guardada que no viene' : 'a '+sobran.length+' personas guardadas que no vienen'} en este archivo: ${esc(sobran.slice(0,12).map(o => `#${o.trabajador_numero} ${o.trabajador_nombre} (${m(o.neto)})`).join(', '))}${sobran.length > 12 ? '…' : ''}</span></label>` : ''}
    <label for="cc-r-motivo" style="margin-top:10px">Motivo${distintas.length ? '' : ' (sólo si quitas personas)'}</label><textarea id="cc-r-motivo" rows="2" maxlength="400" placeholder="Ej. Se había cargado el archivo de la semana anterior"></textarea>
    <p class="fhint">Lo que se reemplaza o se quita queda completo en la bitácora con tu usuario y el motivo. No cambia pagos, cheques ni recibos.</p></div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="cc-r-guardar" onclick="unaVez(this,ccGuardarReemplazo)">${distintas.length ? 'Reemplazar la carga' : 'Guardar'}</button></div>`,'lg');
}
async function ccGuardarReemplazo() {
  const st = window._CCREEMP, retirar = !!$('cc-r-retirar')?.checked, motivo = $('cc-r-motivo').value.trim(), ids = [...st.distintas.map(d => d.old.id),...(retirar ? st.sobran.map(o => o.id) : [])];
  if (ids.length && motivo.length < 10) { toast('Escribe el motivo (al menos 10 letras).','err'); $('cc-r-motivo').focus(); return; }
  if (!ids.length) { if (await st.insertar()) { closeModal2(); await st.terminar(); } return; }
  markWrite(); const {data,error} = await sb.rpc('concentrado_reemplazar_noi',{p_obra:st.obra.id,p_anio:st.anio,p_semana:st.sem,p_filas:[...st.distintas.map(d => d.x),...st.nuevas],p_retirar:ids,p_motivo:motivo});
  if (error) { toast(sinRespuesta(error) ? 'Se cortó la conexión y no sabemos si se reemplazó. Vuelve a pulsar el botón: si ya quedó, no se repite.' : /duplicate|23505/i.test(error.message+' '+error.code) ? 'Alguien importó otro renglón de esa semana mientras lo revisabas. Vuelve a elegir el archivo.' : 'No se reemplazó: '+ctrlFaltaScript(error),'err'); return; }
  closeModal2(); toast(`Carga reemplazada: ${data?.reemplazadas ?? 0} persona(s) del archivo nuevo. Lo anterior quedó en la bitácora.`,'ok'); await st.terminar();
}
async function ccImportar(input) {
  const file = input.files?.[0]; if (!file || !exigeEdicion()) return;
  try {
    const obra = ccObra(); if (!obra) throw new Error('Elige un centro para importar su reporte.');
    const [clave,per,anioTxt,desde,hasta] = String($('cc-imp-periodo')?.value || '').split('|'), sem = Number(clave), anio = Number(anioTxt);
    if (!semanaValida(sem) || !anio || !desde || !hasta) throw new Error('Elige la semana del reporte.');
    const periodoNoi = typeof periodoBreve === 'function' ? periodoBreve(sem,obra.id) : 'S'+sem, elPeriodo = periodoNoi.startsWith('NOI') ? 'el periodo '+periodoNoi : 'la semana '+sem;
    const buf = await file.arrayBuffer(), book = XLSX.read(buf,{type:'array'}), hojas = [];
    const alias = {no:['CLAVE','NUMEROTRABAJADOR','NUMERO'],nombre:['NOMBREDELTRABAJADOR','NOMBRECOMPLETO','NOMBRE'],per:['TOTALPERCEPCIONES'],isr:['TOTALISR'],imss:['TOTALIMSS'],sub:['SUBSIDIOEMPLEO'],ded:['TOTALDEDUCCIONES'],net:['NETOPAGADO','TOTALNETO'],rfc:['RFC','RFCTRABAJADOR','RFCEMPLEADO'],curp:['CURP','CURPTRABAJADOR'],nss:['NSS','NUMEROSEGURIDADSOCIAL','NUMERODESEGURIDADSOCIAL','REGISTROIMSS']};
    for (const hoja of book.SheetNames) {
      const matriz = XLSX.utils.sheet_to_json(book.Sheets[hoja],{header:1,defval:'',raw:true,blankrows:true});
      for (let i=0;i<Math.min(matriz.length,120);i++) {
        const headers = (matriz[i] || []).map(ctrlNormHdr), pos = {};
        for (const [k,alts] of Object.entries(alias)) pos[k] = headers.findIndex(h => alts.includes(h));
        if (['no','per','isr','imss','ded','net'].every(k => pos[k] >= 0)) {hojas.push({hoja,matriz,i,pos});break;}
      }
    }
    if (!hojas.length) throw new Error('Faltan encabezados fiscales de NOI: clave, percepciones, ISR, IMSS, deducciones y neto.');
    const hash = await ctrlSha(buf), [aR,tR,hR] = await Promise.all([
      fetchAllRows(() => sb.from(CC_TABLA).select('id,anio,trabajador_id,contratista,nota_origen,trabajador_numero,trabajador_nombre,archivo_nombre,archivo_sha256,fuente_documental,percepciones,isr,imss,subsidio,total_deducciones,neto').eq('obra_id',obra.id).eq('semana',sem).eq('tipo_calculo','NOMINA')),
      fetchAllRows(() => sb.from('trabajadores').select('id,obra_id,no_trab,contratista,nombres,primer_apellido,segundo_apellido,rfc,curp,nss,eliminado').eq('obra_id',obra.id)),
      fetchAllRows(() => sb.from(CC_TABLA).select('id,obra_id,anio,semana').eq('archivo_sha256',hash))
    ]);
    if (aR.error || tR.error || hR.error) throw aR.error || tR.error || hR.error;
    // Las semanas corridas no se repiten entre años; el calendario de JIRE sí puede repetir clave.
    const ant = window.PLATINUM_PERIODOS?.estricto(obra) ? aR.data.filter(x => Number(x.anio) === anio) : aR.data;
    const leidas = [], vistos = new Map(), duplicados = [], vacios = [], sinLeer = [];
    for (const {hoja,matriz,i:enc,pos} of hojas) {
      const celda = (r,k) => pos[k] >= 0 ? r[pos[k]] : '';
      sinLeer.push(...ctrlExtraerFilasNOI(matriz,{fila:enc,no:pos.no,neto:pos.net,nombre:pos.nombre,tipo:-1},hoja).descartadas);
      for (let i=enc+1;i<matriz.length;i++) {
        const r = matriz[i] || [], no = Number(String(celda(r,'no') ?? '').trim()); if (!Number.isInteger(no) || no <= 0) continue;
        if (['per','ded','net'].some(k => r[pos[k]] === '' || r[pos[k]] == null)) throw new Error(`Falta importe fiscal en ${hojas.length > 1 ? hoja+', ' : ''}fila ${i+1}, trabajador #${no}.`);
        // ISR o IMSS en blanco se toma como cero, pero se dice; percepciones, deducciones y neto ilegibles detienen la carga.
        const valor = key => { const n = ctrlNumero(celda(r,key)); return n == null && !['isr','imss'].includes(key) ? NaN : CC_CENT(n); }, v = {per:valor('per'),isr:valor('isr'),imss:valor('imss'),ded:valor('ded'),net:valor('net'),sub:pos.sub>=0?valor('sub'):0};
        if (Object.values(v).some(x => !Number.isFinite(x)) || Math.abs(CC_CENT(v.per+v.sub-v.ded-v.net))>.01) throw new Error(`No cuadra ${hojas.length > 1 ? hoja+', ' : ''}fila ${i+1}, trabajador #${no}: percepciones más subsidio menos deducciones no da el neto.`);
        const otra = vistos.get(no); if (otra) {if (otra.hoja === hoja || JSON.stringify(otra.v) !== JSON.stringify(v)) duplicados.push(no);continue;} vistos.set(no,{hoja,v}); // la misma persona repetida igual en otra hoja (un resumen) cuenta una vez
        if (['isr','imss'].some(k => ctrlNumero(celda(r,k)) == null || String(celda(r,k) ?? '').trim() === '')) vacios.push(no);
        leidas.push({no,m:v.net,nombre:String(celda(r,'nombre') || '').trim(),rfc:celda(r,'rfc'),curp:celda(r,'curp'),nss:celda(r,'nss'),tipo:'NOMINA',hoja,fila:i+1,v});
      }
    }
    if (duplicados.length) throw new Error(`Números duplicados en NOI: ${[...new Set(duplicados)].join(', ')}. No se importó nada.`);
    if (!leidas.length) throw new Error('No hay filas de trabajadores válidas.'+(sinLeer.length ? ` No se pudo leer, por ejemplo, la fila ${sinLeer[0].fila}: ${sinLeer[0].texto}.` : ''));
    // ¿El mismo archivo ya se usó en otro periodo, o el propio archivo dice otra cosa?
    const usado = [...new Map(hR.data.filter(x => x.obra_id !== obra.id || Number(x.semana) !== sem || Number(x.anio) !== anio).map(x => [`${x.obra_id}|${x.anio}|${x.semana}`,x])).values()];
    const avisos = [...usado.slice(0,4).map(x => `este mismo archivo ya está guardado en ${typeof periodoBreve === 'function' ? periodoBreve(x.semana,x.obra_id) : 'S'+x.semana}${x.obra_id !== obra.id ? ' de '+(OBRAS.find(o => o.id === x.obra_id)?.nombre || 'otro centro') : ''}`),
      ...contradiccionesNOI(contextoArchivoNOI({filas:hojas.flatMap(h => h.matriz.slice(0,h.i)),nombre:file.name,obras:OBRAS}),ctrlPeriodoEsperadoNOI({semana:sem,periodo:per,snapshot:{desde,hasta}},obra))];
    const cambios = await ccCambiosContratista(tR.data.map(w => w.id),retSumarDias(hasta,1)), cruces = ccLigadasAMano(ccVincular(leidas,tR.data,obra.id,cambios,hasta),ant,tR.data);
    const repetidas = cruces.map(c => c.numero).filter((n,i,a) => a.indexOf(n) !== i); if (repetidas.length) throw new Error(`Dos filas del reporte quedarían con el mismo número de trabajador (${[...new Set(repetidas)].join(', ')}). Corrige la clave en NOI o en la ficha.`);
    const filas = cruces.map(({n,w,contratista,nota,numero}) => ({obra_id:obra.id,anio,semana:sem,trabajador_id:w?.id||null,trabajador_numero:numero,trabajador_nombre:n.nombre || (w ? ccNombre(w) : `TRABAJADOR ${n.no}`),contratista,tipo_calculo:'NOMINA',percepciones:n.v.per,isr:n.v.isr,imss:n.v.imss,subsidio:n.v.sub,total_deducciones:n.v.ded,neto:n.v.net,archivo_nombre:file.name,archivo_sha256:hash,fila_origen:n.fila,nota_origen:nota}));
    // Sólo cuentan los importes: el mismo renglón en un archivo corregido no es un dato distinto.
    const existentes = new Map(ant.map(x => [Number(x.trabajador_numero),x])), distintas = [];
    for (const x of filas) {const old = existentes.get(x.trabajador_numero);if (!old || ['percepciones','isr','imss','subsidio','total_deducciones','neto'].every(k => Math.abs(CC_CENT(Number(old[k])-Number(x[k])))<=.01)) continue;
      if (old.fuente_documental !== 'NOI') throw new Error(`${periodoNoi} ya tiene capturado a mano un importe distinto para #${x.trabajador_numero}. No se sobrescribió; requiere revisión del origen.`);
      distintas.push({x,old});
    }
    const nuevas = filas.filter(x => !existentes.has(x.trabajador_numero)), sueltas = nuevas.filter(x => !x.trabajador_id), iguales = filas.length-nuevas.length-distintas.length;
    const notas = ccAvisosImportacion({avisos,sinLeer,vacios});
    if (!nuevas.length && !distintas.length) return toast('Todos los trabajadores de ese reporte ya estaban importados.'+(sinLeer.length ? ` Ojo: ${sinLeer.length} renglón(es) no se pudieron leer: ${sinLeer.slice(0,3).map(d => d.texto).join('; ')}.` : ''),sinLeer.length ? 'err' : 'ok');
    const terminar = async () => { if (!$('cc-d1')) return; $('cc-d1').value = desde; $('cc-d2').value = hasta; $('cc-periodo').value = `${desde}|${hasta}`; await ccGenerar(); };
    const insertar = async () => {
      markWrite(); const {error} = await sb.from(CC_TABLA).insert(nuevas);
      if (error) { toast(sinRespuesta(error) ? avisoDudoso('el desglose')+' Elige otra vez el mismo archivo: lo que ya esté guardado no se repite.' : /duplicate|23505/i.test(error.message+' '+error.code) ? 'Alguien importó ese reporte mientras lo revisabas. Vuelve a elegir el archivo.' : 'No se importó NOI: '+ctrlFaltaScript(error),'err'); return false; }
      await ccAuditar(obra,'IMPORTAR_NOI',{anio,semana:sem,desde,hasta,filas:nuevas.length,ya_existentes:filas.length-nuevas.length,sin_vincular:sueltas.map(x => x.trabajador_numero),archivo:file.name,sha256:hash,...(notas.length ? {advertencias:notas.map(n => n.titulo+' '+n.lista.join('; '))} : {})});
      toast(`${nuevas.length === 1 ? '1 fila NOI importada' : nuevas.length+' filas NOI importadas'} para ${elPeriodo}.`,'ok'); return true;
    };
    const enArchivo = new Set(filas.map(x => x.trabajador_numero)), resto = ant.filter(o => o.fuente_documental === 'NOI' && !enArchivo.has(Number(o.trabajador_numero))), cargas = new Set(distintas.map(d => d.old.archivo_sha256));
    const sobran = distintas.length ? resto.filter(o => cargas.has(o.archivo_sha256)) : resto; // de la carga que se reemplaza; si no se reemplaza nada, se pregunta por todas
    if (distintas.length || sobran.length) return ccReemplazo({obra,sem,anio,periodo:`${elPeriodo} (${ccRango(desde,hasta)})`,archivo:file.name,distintas,nuevas,sueltas,sobran,otras:resto.length-sobran.length,iguales,avisos:notas,insertar,terminar});
    const porC = new Map(); for (const x of nuevas) porC.set(x.contratista,(porC.get(x.contratista) || 0)+1);
    if (!confirm(`${notas.map(n => `${n.rojo ? 'ATENCIÓN: ' : ''}${n.titulo}\n${n.lista.map(t => '· '+t).join('\n')}\n\n`).join('')}¿Importar ${nuevas.length === 1 ? '1 fila' : nuevas.length+' filas'} de NOI ${periodoNoi.startsWith('NOI')?'del periodo '+periodoNoi:'de la semana '+sem} (${ccRango(desde,hasta)}) de ${obra.nombre}?${iguales ? ` ${iguales} ya estaban con los mismos importes.` : ''}\n\n${[...porC].map(([c,n]) => `${c}: ${n}`).join('\n')}${sueltas.length ? `\n\nQuedan SIN VINCULAR (podrás asignarlas después):\n${sueltas.slice(0,12).map(x => `#${x.trabajador_numero} ${x.trabajador_nombre} — ${x.nota_origen}`).join('\n')}${sueltas.length > 12 ? '\n…' : ''}` : ''}`)) return;
    if (await ocupado(input,insertar)) await terminar();
  } catch (e) { toast('No se importó NOI: '+ctrlFaltaScript(e),'err'); } finally { input.disabled=false;input.value=''; }
}
async function ccExportar() {
  const r = CC_REPORTE; if (!r?.filas.length) return toast('Genera primero el concentrado.','err');
  const obra=r.obra,empresa=empresaDeObra(r.centros[0]),varios=r.centros.length>1,cols=['NO.','NOMBRE COMPLETO','CENTRO · PERIODO','CONCEPTO','PERCEPCIONES','IMPUESTO ISR','IMPUESTO IMSS','MONTO NETO','FORMA DE PAGO','NOTAS / FUENTE'],N=cols.length-1;
  const celda={...ST.cell,font:{...ST.cell.font,color:{rgb:'14213D'}},fill:{patternType:'solid',fgColor:{rgb:'FFFFFF'}}};
  const moneda={...ST.money,font:{...ST.money.font,color:{rgb:'14213D'}},fill:{patternType:'solid',fgColor:{rgb:'FFFFFF'}}};
  const todo=(f,fila)=>({s:{r:fila,c:0},e:{r:fila,c:f}}),rows=[[`CONCENTRADO DE NÓMINA · PERIODOS DEL ${fmtD(r.desde)} AL ${fmtD(r.hasta)}`],[`${razonSocialEmpresa(empresa)} · ${obra?obra.nombre:'TODOS LOS CENTROS'} · ${r.contratista||'TODOS LOS CONTRATISTAS'}`],[`Consultado el ${fechaHoraMexico(r.generado)} · Fuentes: desglose NOI, transferencias exitosas, cheques expedidos y proyección de la semana en curso`],[]],styles=[ST.title,ST.sub,ST.sub,ST.cell],merges=[todo(N,0),todo(N,1),todo(N,2)],heights=[{hpt:29},{hpt:22},{hpt:18},{hpt:8}];
  const grupos=ccAgrupar(r.filas);
  for(const g of grupos){const nom=ccRango(g.desde,g.hasta).toUpperCase(),et=ccEtiquetaCentros(g,varios);
    merges.push(todo(N,rows.length));rows.push([`${nom} · CONTRATISTA ${g.contr} · ${g.personas.size} TRABAJADOR(ES) · ${et}`]);styles.push(ST.title);heights.push({hpt:23});
    rows.push(cols);styles.push(ST.head);heights.push({hpt:27});
    for(const x of g.filas){const fiscal=ccFiscal(x);
      const nota=[x.fuente,x.estado_pago,x.nota_origen||'',x.ajuste_origen&&Number(x.ajuste_origen)!==0?`AJUSTE DE ORIGEN ${money(x.ajuste_origen)}`:''].filter(Boolean).join(' · ');
      rows.push([x.trabajador_numero??'',x.trabajador_nombre,`${x.obra} · ${x.rotulo}`,x.concepto==='FINIQUITO'?'FINIQUITO':'NÓMINA',fiscal?Number(x.percepciones):'',fiscal?Number(x.isr):'',fiscal?Number(x.imss):'',Number(x.neto),x.forma,nota]);
      styles.push(cols.map((_,i)=>i>=4&&i<=7?moneda:celda));heights.push({hpt:nota.length>80?37:22});
    }
    const fila=(txt,neto,f)=>{merges.push({s:{r:rows.length,c:0},e:{r:rows.length,c:3}});rows.push([txt,'','','',f?g.bruto:'',f?g.isr:'',f?g.imss:'',neto,'','']);styles.push([ST.total,ST.total,ST.total,ST.total,ST.totalMoney,ST.totalMoney,ST.totalMoney,ST.totalMoney,ST.total,ST.total]);heights.push({hpt:24});};
    fila(`TOTAL NÓMINA ${nom} · ${g.contr}`,g.nomina,g.fiscal);if(g.finiquito)fila(`FINIQUITOS ${nom} · ${g.contr}`,g.finiquito,false);
    rows.push([]);styles.push(ST.cell);heights.push({hpt:9});
  }
  merges.push(todo(N,rows.length));rows.push(['RESUMEN POR PERIODO Y CONTRATISTA']);styles.push(ST.title);heights.push({hpt:24});
  rows.push(['PERIODO','','CONTRATISTA','SEMANA','NÓMINA NETA','FINIQUITOS','','TOTAL','','']);styles.push(ST.head);heights.push({hpt:24});
  for(const g of grupos){merges.push({s:{r:rows.length,c:0},e:{r:rows.length,c:1}});rows.push([ccRango(g.desde,g.hasta),'',g.contr,varios?'Varios centros':ccEtiquetaCentros(g,false),g.nomina,g.finiquito,'',g.neto,'','']);styles.push([celda,celda,celda,celda,moneda,moneda,celda,moneda,celda,celda]);heights.push({hpt:21});}
  const s=k=>CC_CENT(grupos.reduce((a,g)=>a+g[k],0));merges.push({s:{r:rows.length,c:0},e:{r:rows.length,c:3}});rows.push([`TOTAL GENERAL${r.filas.some(x=>x.fuente==='PROYECCIÓN')?' · INCLUYE PROYECCIONES':''}`,'','','',s('nomina'),s('finiquito'),'',s('neto'),'','']);styles.push([ST.total,ST.total,ST.total,ST.total,ST.totalMoney,ST.totalMoney,ST.total,ST.totalMoney,ST.total,ST.total]);heights.push({hpt:27});
  const ws=buildSheet(rows,styles,[10,38,32,15,18,16,16,18,24,70],merges,heights);
  for(let i=0;i<rows.length;i++){const cell=ws[`J${i+1}`];if(cell&&cell.v)cell.s={...(cell.s||{}),alignment:{vertical:'center',wrapText:true}};}
  const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,ws,'CONCENTRADO');book.__empresaPorHoja={CONCENTRADO:empresa};book.__auditObraIds=r.centros.map(o=>o.id);
  await dl(book,`CONCENTRADO_${(obra?obra.nombre:'TODOS_'+empresa).replace(/[^A-ZÑ0-9]+/gi,'_')}_${r.desde}_AL_${r.hasta}.xlsx`);
  toast('Excel generado con razón social, logotipo y fuentes identificadas.','ok');
}
function ccAyuda() {
  modal(ctrlNav('❔ Guía · Concentrado por contratista','openCtrlConcentradoContratistas')+`<div class="m-body" style="line-height:1.55">
    <p><b>1.</b> Elige un centro o todos, y las fechas. «Semana del centro» llena las fechas por ti. Se suman los periodos que terminan entre esas fechas: así la semana del 21 al 27 de diciembre se junta aunque en un centro sea la S39 y en otro la S28.</p>
    <p><b>2.</b> Para impuestos oficiales, abre «Importar desglose global NOI», elige la semana del reporte y el archivo. Cada persona se reconoce por RFC, CURP, NSS o nombre; la clave de NOI sola no basta. Se valida el cuadre percepciones + subsidio − deducciones = neto. Si el archivo parece de otra semana, si trae renglones que no se pueden leer o si cambia cifras ya guardadas, se avisa antes de guardar. Para corregir una carga equivocada elige el archivo correcto en la misma semana y usa «Reemplazar la carga»: pide un motivo y lo anterior queda en la bitácora.</p>
    <p><b>3.</b> La fuente NOI prevalece. Si falta, un pago o proyección aporta únicamente neto, sin ISR/IMSS. El histórico manual sí muestra sus cifras fiscales, pero no se presume timbrado. Los finiquitos se muestran aparte de la nómina.</p>
    <p><b>4.</b> Si una persona quedó con el contratista equivocado o SIN VINCULAR, abre el renglón y usa «Corregir contratista»: pide un motivo y queda en la bitácora. Los importes no cambian.</p>
    <p><b>5.</b> El Excel incluye fuente, estado de pago, razón social y logo. Este control no sustituye CFDI, reporte final NOI ni comprobante bancario.</p></div>`,'md');
}
