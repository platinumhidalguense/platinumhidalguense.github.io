/* Faltan comprobantes bancarios (11/12/2026). Igual que «Faltan recibos de nómina», pero con el comprobante del banco:
   por semana, quién debía cobrar por transferencia y todavía no tiene su comprobante bancario importado ni leído.
   Esperados: la misma regla de «Faltan recibos» (cierre/NOI de la semana; sin cierre, el personal vigente), sólo los que
   cobran por transferencia. Fuentes: pagos registrados de la lectura del centro (PAGOS) y operaciones de los originales
   bancarios leídos del centro (control_importaciones_bancarias; sólo sus operaciones, sin el texto de las páginas).
   «Leído» no es pagado: el pago aparece en la ficha cuando su operación se registra. Sin escrituras. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  periodoBreve=(n,o)=>globalThis.periodoBreve?.(n,o)??'S'+n;
 const porQuincena=()=>typeof centroPorQuincena==='function'&&centroPorQuincena();
 const st={sem:null,res:null,turno:0};
 const num=x=>{const n=String(x??'').replace(/\D/g,'');return n?parseInt(n,10):null;};
 const up=x=>String(x||'').toUpperCase();
 const ult4=x=>String(x||'').replace(/\D/g,'').slice(-4);
 const nombreDe=w=>typeof fullName==='function'?fullName(w):[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ');
 const ORDEN={REGISTRADO:4,LEIDO:3,BANCO_PENDIENTE:2,RECHAZADO:1,FALTA:0};
 const ETIQUETA={REGISTRADO:'Pago registrado',LEIDO:'Leído · sin registrar',BANCO_PENDIENTE:'Pendiente en el banco',RECHAZADO:'Rechazada por el banco',FALTA:'FALTA'};
 // Una quincena va del 1 al 15 o del 16 al último día del mes; una nómina semanal con parámetros puede tener hasta trece días y no lo es.
 const esQuincena=([d1,d2]=[])=>!!d1&&!!d2&&(Date.parse(d2)-Date.parse(d1))/864e5>7&&(/-01$/.test(d1)&&/-15$/.test(d2)||/-16$/.test(d1)&&new Date(Date.parse(d2)+864e5).getUTCDate()===1);
 // Sin cierre, la regla de «Faltan recibos» sólo trae al personal semanal: en una quincena se toma al quincenal vigente.
 function esperadosDe(sem,rango){
  const xs=ctrlEsperadosPagoSemana(sem);if(!esQuincena(rango)||xs.some(e=>e.cierre))return xs;const [d1,d2]=rango;
  return xs.filter(e=>up(e.w.periodo_pago)==='QUINCENAL').concat((WORKERS||[]).filter(w=>up(w.periodo_pago)==='QUINCENAL'&&asVigenteSemana(w,d1,d2)&&(w.estatus==='ACTIVO'||w.estatus==='BAJA'&&w.fecha_baja>d2))
   .map(w=>({w,tipo:'NOMINA',metodo:metodoPagoPredeterminado(w,'NOMINA'),...(typeof nominaEsperadaPersona==='function'?{...nominaEsperadaPersona(w,'S'+sem),prevision:typeof difDe==='function'?difDe(w.id,'S'+sem):0}:{})})));}
 // Operaciones de los originales que pertenecen a la semana: el original de la semana completo; el de «Varios periodos»
 // (sin semana) sólo con fecha bancaria dentro del periodo. Los fragmentos completan a su original y no cuentan aparte.
 function operacionesDeSemana(originales,sem,anio,rango){
  // Una semana que cruza de año (28 dic – 3 ene) pudo archivarse con cualquiera de los dos: el número de semana ya la identifica.
  // Una quincena se archiva con su mes y su mitad, sin número de semana.
  const [d1,d2]=rango||[],quin=esQuincena(rango||[]),anios=new Set([anio,...[d1,d2].filter(Boolean).map(d=>Number(String(d).slice(0,4)))]);const out=[];
  for(const a of originales||[]){if(a.padre_id||up(a.estado)==='ERROR')continue;const c=a.contexto||{},s=num(c.semana),recs=Array.isArray(a.records)?a.records:[];
   if(s!=null&&(s!==sem||anio&&Number(c.anio)&&!anios.has(Number(c.anio))))continue;
   if(s==null&&(up(c.periodicidad||'SEMANAL')==='QUINCENAL')!==quin)continue;
   const suya=s==null&&quin&&!!Number(c.quincena);if(suya&&[c.anio,c.mes,c.quincena].map(Number).join()!==[d1.slice(0,4),d1.slice(5,7),d1.slice(8,10)>15?2:1].map(Number).join())continue;
   recs.forEach((r,i)=>{if(!r)return;if(s==null&&!suya&&!(d1&&d2&&r.fecha>=d1&&r.fecha<=d2))return;out.push({...r,archivo_id:a.id,archivo:a.nombre||'',fila:i+1});});}
  return out;}
 // Núcleo puro: una fila por persona esperada por transferencia, con su mejor evidencia.
 function clasificar({esperados,pagos,originales,sem,anio,rango}){
  sem=num(sem);const porW=new Map();
  for(const e of esperados||[]){const w=e?.w;if(!w?.id)continue;const x=porW.get(w.id)||{w,metodos:new Set(),tipos:new Set(),cero:true};
   // Con todas las faltas del periodo el neto queda en cero. Un importe que no se pudo calcular no es cero: se sigue pidiendo.
   x.cero=x.cero&&e.monto!=null&&!e.revisar&&Number(e.monto)+(Number(e.prevision)||0)<=0;x.metodos.add(up(e.metodo||'POR DEFINIR'));x.tipos.add(up(e.tipo||'NOMINA'));porW.set(w.id,x);}
  const ops=operacionesDeSemana(originales,sem,anio,rango);
  const mejor=new Map(),evidencia=(id,estado,origen)=>{const a=mejor.get(id);if(!a||ORDEN[estado]>ORDEN[a.estado])mejor.set(id,{estado,origen});};
  for(const p of pagos||[]){if(!p?.trabajador_id||num(p.semana)!==sem||up(p.medio||'TRANSFERENCIA')==='CHEQUE')continue;
   const e=up(p.estado);evidencia(p.trabajador_id,e==='EXITOSO'?'REGISTRADO':e==='RECHAZADO'?'RECHAZADO':'BANCO_PENDIENTE',{tipo:'PAGO',id:p.id,fecha:p.fecha_pago||null});}
  const sinTrabajador=[];
  for(const r of ops){const e=up(r.estado);if(!r.trabajador_id){if(e!=='RECHAZADO')sinTrabajador.push({titular:r.titular||'Beneficiario sin leer',cuenta:ult4(r.cuenta||r.mask),importe:r.importe??null,fecha:r.fecha||null,archivo:r.archivo,archivo_id:r.archivo_id,fila:r.fila});continue;}
   evidencia(r.trabajador_id,e==='EXITOSO'?'LEIDO':e==='RECHAZADO'?'RECHAZADO':'BANCO_PENDIENTE',{tipo:'ORIGINAL',archivo:r.archivo,archivo_id:r.archivo_id,fila:r.fila,fecha:r.fecha||null});}
  const filas=[],otrosMedios=[],enCero=[];
  for(const x of porW.values()){const m=mejor.get(x.w.id);
   // Sin transferencia esperada (cheque, efectivo o sin cuenta) no se exige comprobante bancario, salvo que ya exista uno.
   if(!x.metodos.has('TRANSFERENCIA')&&!m){otrosMedios.push({w:x.w,metodo:[...x.metodos].join(' / ')});continue;}
   // Neto en cero (faltas o incapacidad de todo el periodo): no hubo transferencia, así que no existe un comprobante que pedir.
   if(x.cero&&!m){enCero.push({w:x.w});continue;}
   filas.push({w:x.w,estado:m?m.estado:'FALTA',origen:m?.origen||null,tipos:[...x.tipos],cuenta:ult4(x.w.cuenta)||ult4(x.w.clabe)});}
  filas.sort((a,b)=>ORDEN[a.estado]-ORDEN[b.estado]||(Number(a.w.no_trab)||9e9)-(Number(b.w.no_trab)||9e9)||nombreDe(a.w).localeCompare(nombreDe(b.w)));
  const t={esperados:filas.length,REGISTRADO:0,LEIDO:0,BANCO_PENDIENTE:0,RECHAZADO:0,FALTA:0};for(const f of filas)t[f.estado]++;
  return{filas,faltan:filas.filter(f=>f.estado!=='REGISTRADO'&&f.estado!=='LEIDO'),otrosMedios,enCero,sinTrabajador,totales:t,operaciones:ops.length};}
 // Ejercicio propio del periodo, no el año de su primer día (NOI 54, del 28/12/2026 al 03/01/2027, es de 2027 en su calendario).
 function anioPeriodo(sem,rango){
  try{const p=globalThis.PLATINUM_PERIODOS?.resolver?.(OBRA?.id,{semana:sem});if(p?.anio)return Number(p.anio);
   if(typeof ejercicioSemana==='function'&&!(typeof esClaveQuincenal==='function'&&esClaveQuincenal(sem)))return ejercicioSemana(OBRA,sem);}catch(e){}
  return Number(String(rango?.[0]||'').slice(0,4))||null;}
 // Originales del centro con sus operaciones (sin texto de páginas), creados desde el inicio del periodo.
 async function leerOriginales(obraId,d1){
  const q=()=>sb.from('control_importaciones_bancarias').select('id,nombre,estado,padre_id,contexto,created_at,records:propuesta->records').eq('obra_id',obraId).is('padre_id',null).gte('created_at',d1+'T00:00:00');
  const {data,error}=typeof fetchAllRows==='function'?await fetchAllRows(q,'id',null,{pagina:50}):await q();if(error)throw Error(error.message);return data||[];}
 /* Sin sueldo en la semana, pero con aguinaldo u horas extra que se pagan en esa nómina: sí se le deposita, así que se le pide
    comprobante sin comparar el importe. Si no se pudo consultar, también se pide: es preferible a dejar de avisar. */
 async function conPagoAparte(esperados,obra,sem){
  const cero=esperados.filter(e=>!e.cierre&&up(e.tipo)!=='FINIQUITO'&&e.monto!=null&&Number(e.monto)+(Number(e.prevision)||0)<=0);if(!cero.length)return esperados;
  let cobran=null;try{const [ag,he]=await Promise.all([aguinaldoLeerLineas([obra]),jornadaLeerEventos([obra])]);
   cobran=new Set(cero.filter(e=>ag.some(l=>l.estado==='APLICADO'&&aguinaldoEnPeriodo(l,e.w,'S'+sem))||he.some(x=>x.estado==='APLICADO'&&jornadaEnPeriodo(x,e.w,'S'+sem))));}catch(e){}
  return esperados.map(e=>cero.includes(e)&&(!cobran||cobran.has(e))?{...e,monto:null}:e);}
 async function revisar(){
  const sem=num($('fc-sem')?.value);if(!sem){toast('Indica una semana válida.','err');return;}
  const out=$('fc-out'),btn=$('fc-btn'),turno=++st.turno,obra=OBRA?.id;if(btn)btn.disabled=true;
  if(out)out.innerHTML=typeof skeletonRows==='function'?skeletonRows(6,'1.6fr .7fr .9fr','Verificando comprobantes bancarios...'):'<p>Verificando comprobantes bancarios...</p>';
  try{
   if(window.PLATINUM_CIERRES?.asegurarSemana)await window.PLATINUM_CIERRES.asegurarSemana(sem);
   const rango=semRange(sem),esperados=await conPagoAparte(esperadosDe(sem,rango),obra,sem),anio=anioPeriodo(sem,rango);
   const originales=await leerOriginales(obra,rango[0]);
   if(turno!==st.turno||OBRA?.id!==obra)return;
   const res=clasificar({esperados,pagos:PAGOS||[],originales,sem,anio,rango});st.sem=sem;st.res=res;pintar(res,sem,rango);
  }catch(e){if(turno===st.turno&&out)out.innerHTML=`<div class="empty" role="alert" style="color:var(--red)">No se pudo revisar: ${esc(textoError(e))}</div>`;}
  finally{if(turno===st.turno&&btn)btn.disabled=false;}}
 function pintar(res,sem,rango){
  const out=$('fc-out');if(!out)return;const t=res.totales,ex=$('fc-export');if(ex)ex.classList.toggle('hide',!res.faltan.length&&!res.sinTrabajador.length);
  const fila=f=>`<div class="imp-row" style="grid-template-columns:1.6fr .7fr .9fr" data-fc-estado="${f.estado}"><span><b>${esc(nombreDe(f.w))}</b><br><small>#${esc(f.w.no_trab??'—')} · ${esc(f.w.estatus||'')}${f.w.contratista?' · '+esc(f.w.contratista):''}</small></span><span>${f.cuenta?'…'+esc(f.cuenta):'—'}</span><span style="color:${f.estado==='FALTA'?'var(--red)':'var(--amber)'};font-weight:600">${esc(ETIQUETA[f.estado])}${f.origen?.archivo?'<br><small style="font-weight:400;color:var(--mut)">'+esc(f.origen.archivo)+'</small>':''}</span></div>`;
  const leidos=res.filas.filter(f=>f.estado==='LEIDO');
  const abrirOp=(o,quien)=>o?.archivo_id&&typeof puedeEditarTrabajador==='function'&&puedeEditarTrabajador()?` <button type="button" class="btn" style="padding:2px 10px;font-size:12px" data-fc-abrir="${esc(o.archivo_id)}" aria-label="Abrir la operación ${esc(o.fila)} de ${esc(quien)}">Abrir operación</button>`:'';
  out.innerHTML=`<div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap" data-fc-totales><span class="imp-tag imp-ASIGNAR">${t.esperados} por transferencia</span><span class="imp-tag imp-COINCIDE">${t.REGISTRADO} con pago registrado</span><span class="imp-tag imp-ASIGNAR">${t.LEIDO} leído(s) sin registrar</span><span class="imp-tag ${t.FALTA?'imp-CONFLICTO':'imp-COINCIDE'}">${t.FALTA} faltante(s)</span>${t.RECHAZADO+t.BANCO_PENDIENTE?`<span class="imp-tag imp-CONFLICTO">${t.RECHAZADO+t.BANCO_PENDIENTE} rechazada(s) o pendiente(s) en el banco</span>`:''}${res.sinTrabajador.length?`<span class="imp-tag imp-CONFLICTO">${res.sinTrabajador.length} operación(es) leída(s) sin trabajador</span>`:''}</div>
   <p class="fhint" style="margin:0 0 8px">${periodoBreve(sem)} · ${esc(fechaClara(rango[0]||''))} al ${esc(fechaClara(rango[1]||''))} · ${res.operaciones} operación(es) bancaria(s) leída(s) del periodo.</p>
   ${res.sinTrabajador.length?`<details data-fc-sin-trabajador style="margin:0 0 10px" open><summary><b>Operaciones leídas sin trabajador asociado (${res.sinTrabajador.length})</b> · pueden ser de las personas faltantes: asígnalas en «Resolver operación».</summary><ul>${res.sinTrabajador.map(x=>`<li>${esc(x.titular)} · cuenta …${esc(x.cuenta||'—')} · ${x.importe!=null&&typeof money==='function'?'$'+money(x.importe):esc(x.importe??'')} · ${esc(fechaClara(x.fecha||''))} · ${esc(x.archivo)} (operación ${x.fila})${abrirOp(x,x.titular)}</li>`).join('')}</ul></details>`:''}
   ${res.faltan.length?`<div class="imp-row head" style="grid-template-columns:1.6fr .7fr .9fr"><span>Trabajador</span><span>Cuenta</span><span>Comprobante ${periodoBreve(sem)}</span></div>${res.faltan.map(fila).join('')}`:t.esperados?`<div class="empty">✔ Los ${t.esperados} trabajadores por transferencia de ${periodoBreve(sem)} tienen su comprobante bancario importado y leído.</div>`:`<div class="empty">En ${periodoBreve(sem)} ${res.enCero.length?'nadie tiene una transferencia por comprobar':res.otrosMedios.length?'nadie de este centro cobra por transferencia: no hay comprobantes que revisar':'no hay personal vigente en este centro: revisa que el periodo sea el correcto'}.</div>`}
   ${leidos.length?`<details data-fc-leidos style="margin-top:8px"><summary>Leídos sin registrar (${leidos.length}) · el pago aparece en la ficha al registrarse con «Registrar lo listo»</summary><ul>${leidos.map(f=>`<li>${esc(nombreDe(f.w))} · ${esc(f.origen?.archivo||'')}${abrirOp(f.origen,nombreDe(f.w))}</li>`).join('')}</ul></details>`:''}
   ${res.otrosMedios.length?`<p class="fhint" data-fc-otros style="margin-top:8px">${res.otrosMedios.length} persona(s) del periodo no cobran por transferencia (cheque, efectivo o sin cuenta): no requieren comprobante bancario.</p>`:''}
   ${res.enCero.length?`<p class="fhint" data-fc-cero style="margin-top:8px">${res.enCero.length} persona(s) con neto en cero en este periodo, por sus faltas o descuentos: no hay pago que comprobar. ${res.enCero.map(x=>esc(nombreDe(x.w)+' #'+(x.w.no_trab??'—'))).join(', ')}.</p>`:''}`;}
 function exportar(){
  const r=st.res;if(!r||!(r.faltan.length||r.sinTrabajador.length))return;const sem=st.sem,rows=[],styles=[];
  rows.push([`COMPROBANTES BANCARIOS FALTANTES S${sem} — ${OBRA.nombre} — ${new Date().toLocaleDateString('es-MX')}`]);styles.push(ST.title);
  rows.push(['NO.','TRABAJADOR','ESTATUS','CONTRATISTA','CUENTA','SEMANA','COMPROBANTE']);styles.push(ST.head);
  const rs=[ST.cellC,ST.cell,ST.cellC,ST.cell,ST.cellC,ST.cellC,ST.cellC];
  for(const f of r.faltan){rows.push([f.w.no_trab??'',nombreDe(f.w),f.w.estatus||'',f.w.contratista||'',f.cuenta?'…'+f.cuenta:'','S'+sem,ETIQUETA[f.estado]]);styles.push(rs);}
  for(const x of r.sinTrabajador){rows.push(['',x.titular,'','',x.cuenta?'…'+x.cuenta:'','S'+sem,'LEÍDA SIN TRABAJADOR · '+x.archivo]);styles.push(rs);}
  const n=rows.length-2,ws=buildSheet(rows,styles,[8,34,12,18,10,10,30],[{s:{r:0,c:0},e:{r:0,c:6}}],[{hpt:24},{hpt:26}]);
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:1,c:0},e:{r:1+n,c:6}})};
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'FALTAN COMPROBANTES');
  dl(wb,`COMPROBANTES_FALTANTES_S${sem}_${OBRA.nombre.slice(0,16).replace(/\s+/g,'_')}_${today()}.xlsx`);toast('Excel de comprobantes bancarios faltantes generado.','ok');}
 function abrir(semana=null){
  const sem=num(semana)||num(typeof concSemanaDefault==='function'?concSemanaDefault():null)||'';
  modal(`<div class="m-head"><h2>Faltan comprobantes bancarios · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
   <div class="m-body">
    <p style="color:var(--mut);font-size:12.5px;margin-bottom:10px">Revisa ${porQuincena()?'un periodo':'una semana'}: toma a quienes cobran por <b>transferencia</b> en el cierre/NOI (sin cierre, el personal vigente) y confirma si su <b>comprobante bancario</b> ya se importó y leyó. «Leído» no es pagado: el pago aparece en la ficha cuando su operación se registra.</p>
    <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin-bottom:10px"><div><label for="fc-sem">${porQuincena()?'Periodo':'Semana'}</label><input id="fc-sem" style="width:90px" value="${sem?(porQuincena()?'':'S')+sem:''}"></div><button class="btn" type="button" id="fc-btn">↻ Revisar</button>${typeof puedeEditarTrabajador==='function'&&!puedeEditarTrabajador()?'':'<button class="btn dark" type="button" id="fc-importar">Importar comprobantes bancarios</button>'}</div>
    <div id="fc-out" aria-live="polite"></div>
   </div>
   <div class="m-foot"><button class="btn" type="button" onclick="closeModal()">Cerrar</button><button class="btn dark hide" type="button" id="fc-export">⬇ Exportar Excel</button></div>`,'lg');
  $('fc-btn').onclick=()=>revisar();$('fc-export').onclick=()=>exportar();
  $('fc-sem').onkeydown=e=>{if(e.key==='Enter')revisar();};
  // Al cerrar el importador se vuelve a esta lista, con la misma semana y ya actualizada.
  const importar=archivo=>{const s=num($('fc-sem').value),obra=OBRA?.id;closeModal();
   return openImportPago({...(s?{semana:s}:{}),...(archivo?{archivo_id:archivo}:{}),volver:async()=>{if(OBRA?.id!==obra)return;if(typeof loadObraData==='function')await loadObraData(obra);if(OBRA?.id===obra)return typeof conCentroCompleto==='function'?conCentroCompleto(()=>abrir(s)):abrir(s);}});};
  if($('fc-importar'))$('fc-importar').onclick=()=>importar();
  $('fc-out').onclick=e=>{const b=e.target.closest?.('[data-fc-abrir]');if(b)importar(b.dataset.fcAbrir);};
  return revisar();}
 window.PLATINUM_FALTAN_COMPROBANTES=Object.freeze({abrir,clasificar,operacionesDeSemana,_estado:st});
})();
