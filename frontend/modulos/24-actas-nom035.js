/* ---------- ACTAS ADMINISTRATIVAS ---------- */
function renderActasView(){
  if(!$('actas-tbody'))return;
  const q=($('actas-q').value||'').trim().toUpperCase();
  const MEDIDAS=['AMONESTACION ESCRITA','LLAMADA DE ATENCION','SUSPENSION'],vivas=ACTAS.filter(a=>a.activo!==false),RH=window.PLATINUM_FORMATOS_RH;
  const escribe=typeof puedeEditarTrabajador!=='function'||puedeEditarTrabajador();
  let rows=[...vivas].sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  if(q)rows=rows.filter(a=>{const w=WORKERS.find(x=>x.id===a.trabajador_id);return (w?fullName(w):'').toUpperCase().includes(q)||a.tipo.includes(q)||String(a.detalle?.formato||'').includes(q)||String(a.motivo).toUpperCase().includes(q);});
  const mes=today().slice(0,7);
  $('actas-stats').innerHTML=`
    <div class="stat r"><div class="n">${vivas.filter(a=>a.tipo==='ACTA ADMINISTRATIVA').length}</div><div class="l">Actas administrativas</div></div>
    <div class="stat a"><div class="n">${vivas.filter(a=>MEDIDAS.includes(a.tipo)).length}</div><div class="l">Amonestaciones / llamadas</div></div>
    <div class="stat g"><div class="n">${vivas.filter(a=>a.tipo!=='ACTA ADMINISTRATIVA'&&!MEDIDAS.includes(a.tipo)).length}</div><div class="l">Documentos de rescisión</div></div>
    <div class="stat b"><div class="n">${vivas.filter(a=>String(a.fecha).slice(0,7)===mes).length}</div><div class="l">Este mes</div></div>`;
  $('actas-tbody').innerHTML=rows.map(a=>{
    const w=WORKERS.find(x=>x.id===a.trabajador_id),rh=!!RH?.es(a);
    return `<tr onclick="${rh&&escribe?'PLATINUM_FORMATOS_RH.corregir':'generarActaDoc'}('${a.id}')">
      <td>${fmtD(a.fecha)}</td><td><b>${esc(w?fullName(w):'—')}</b></td>
      <td><span class="badge ${a.tipo==='ACTA ADMINISTRATIVA'?'BAJA':(a.tipo==='SUSPENSION'?'PENDIENTE':'ENTREGADO')}">${esc(a.tipo)}</span>${rh&&a.detalle.formato!=='RH-ACTA'?` <small style="color:var(--mut)">${esc(a.detalle.formato)}</small>`:''}</td>
      <td>${esc(a.motivo)}</td><td>${esc(a.sancion)||'—'}</td><td>${esc(a.creado_por)}</td>
      <td style="white-space:nowrap"><button class="btn" style="padding:3px 10px;font-size:11.5px" title="Imprimir" aria-label="Imprimir" onclick="event.stopPropagation();generarActaDoc('${a.id}')">🖨</button>${rh?` <button class="btn" style="padding:3px 10px;font-size:11.5px" title="Bajar en Word" onclick="event.stopPropagation();PLATINUM_FORMATOS_RH.word('${a.id}')">Word</button>${escribe?` <button class="btn" style="padding:3px 10px;font-size:11.5px" title="Abrir para corregirlo" onclick="event.stopPropagation();PLATINUM_FORMATOS_RH.corregir('${a.id}')">Abrir</button>`:''}`:''}${escribe?` <button class="btn" style="padding:3px 10px;font-size:11.5px" title="Anular con motivo; no se borra" onclick="event.stopPropagation();registroAnular('ACTA','${a.id}')">Anular</button>`:''}</td>
    </tr>`;
  }).join('')||'<tr><td colspan="7"><div class="empty"><div class="big">📋</div>Sin actas registradas. Usa ＋ Nuevo documento.</div></td></tr>';
}
/* Testigos de actas (2026-12-11): uno fijo y otros a elegir, configurados en config.actas_testigos
   ({fijo:{id,nombre},opciones:[{id,nombre}]}): los nombres viven en la base, no en el código público. Los formatos de
   Recursos Humanos proponen al fijo y encabezan la lista con los demás; todo se puede cambiar o escribir a mano. */
function actaTestigosCfg(){
  const c=(typeof CFGEMP==='object'&&CFGEMP)?CFGEMP.actas_testigos:null;
  const p=x=>x&&x.id&&String(x.nombre||'').trim()?{id:String(x.id),nombre:String(x.nombre).trim().toUpperCase()}:null;
  const fijo=p(c?.fijo),opciones=(Array.isArray(c?.opciones)?c.opciones:[]).map(p).filter(x=>x&&x.id!==fijo?.id);
  return fijo&&opciones.length?{fijo,opciones}:null;
}
/* Todas las actas nuevas salen de los formatos de Recursos Humanos (107 y 108): se elige trabajador y formato. */
function openActaForm(trabId=null,formato=null){return window.PLATINUM_FORMATOS_RH.abrir(trabId,formato);}
function saveActa(){return openActaForm();} // la captura y el guardado viven en 108-formatos-rh-captura.js
/* Reimprime un acta guardada con el formato con el que se levantó. El diseño general de abajo sólo sirve a las actas
   anteriores al 22/12/2026. */
function generarActaDoc(actaId){
  const a=ACTAS.find(x=>x.id===actaId); if(!a)return;
  if(window.PLATINUM_FORMATOS_RH?.es(a))return void PLATINUM_FORMATOS_RH.documento(a);
  if(window.PLATINUM_ACTA_FALTAS?.es(a))return void PLATINUM_ACTA_FALTAS.documento(a);
  const w=WORKERS.find(x=>x.id===a.trabajador_id);
  const empKey=empresaDeTrabajador(w||{obra_id:a.obra_id}),cc=cartaCfg(empKey);
  const e=datosPatron(empKey);
  const fmtL=d=>{const x=new Date(d+'T12:00');return `${x.getDate()} de ${MES[x.getMonth()].toLowerCase()} de ${x.getFullYear()}`;};
  const F=v=>v&&String(v).trim()?esc(String(v).trim()):'<span style="background:#fff3b0">____________</span>';
  const html=`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(a.tipo)} ${esc(w?fullName(w):'')}</title>
  <style>body{font-family:'Times New Roman',serif;font-size:13px;line-height:1.65;color:#111;max-width:700px;margin:40px auto;padding:0 34px;text-align:justify}
  h1{font-size:15px;text-align:center;letter-spacing:1px}
  .fecha{text-align:right;margin:18px 0}
  .firmas{display:flex;justify-content:space-between;gap:26px;margin-top:70px;text-align:center}
  .firmas div{flex:1;border-top:1px solid #111;padding-top:6px;font-size:11px}
  .firmas.uno{justify-content:center}.firmas.uno div{flex:0 0 46%}
  @media print{body{margin:10mm auto}}</style></head><body>${avisoPatronHTML(empKey,['razon'])}
  <h1>${esc(a.tipo)}</h1>
  <div class="fecha">${esc(cc.lugar)}, a ${fmtL(a.fecha)}</div>
  <p>En las instalaciones de la obra <b>${esc(OBRA.nombre)}</b>, de la empresa <b>${F(e.razon)}</b>, se levanta la presente <b>${esc(a.tipo)}</b> al trabajador <b>${esc(w?fullName(w):'')}</b>${w&&w.puesto?`, quien desempeña el puesto de <b>${esc(w.puesto)}</b>`:''}${w&&w.nss?`, con NSS ${esc(w.nss)}`:''}, por el siguiente motivo:</p>
  <p><b>MOTIVO:</b> ${F(a.motivo)}</p>
  <p><b>DESCRIPCIÓN DE LOS HECHOS:</b> ${a.descripcion?esc(a.descripcion):'<span style="background:#fff3b0">(describir los hechos)</span>'}</p>
  ${a.sancion?`<p><b>SANCIÓN APLICADA:</b> ${esc(a.sancion)}, con fundamento en el Reglamento Interior de Trabajo y los artículos 134 y 423 fracción X de la Ley Federal del Trabajo.</p>`:'<p>La presente se levanta como constancia de los hechos, exhortando al trabajador a cumplir con las obligaciones que le imponen el artículo 134 de la Ley Federal del Trabajo y el Reglamento Interior de Trabajo.</p>'}
  <p>Se hace constar que el trabajador fue escuchado en relación con los hechos y se le entrega copia de la presente. La reincidencia podrá dar lugar a sanciones mayores, incluida la rescisión de la relación laboral sin responsabilidad para el patrón (artículo 47 LFT), según la gravedad.</p>
  <div class="firmas uno">
    <div><b>EL TRABAJADOR</b><br><br><br>${esc(w?fullName(w):'')}</div>
  </div>
  <div class="firmas">
    <div><b>TESTIGO</b><br><br><br>${F(a.testigo1)}</div>
    <div><b>TESTIGO</b><br><br><br>${F(a.testigo2)}</div>
  </div>
  <script>window.onload=()=>window.print()<\/script></body></html>`;
  const win=window.open('','_blank');
  if(!win){toast('Permite ventanas emergentes.','err');return;}
  win.document.write(html);win.document.close();
}

/* ---------- NOM-035 ----------
   Niveles de la calificación final del cuestionario (NOM-035-STPS-2018): Guía de Referencia II (46 reactivos, máximo 184) y
   Guía de Referencia III (72 reactivos, máximo 288). La evaluación se repite al menos cada dos años (numeral 7.9). */
const NOM_NIVELES=['NULO','BAJO','MEDIO','ALTO','MUY ALTO'];
const NOM_GUIAS={
  'GUIA I (ACONTECIMIENTOS TRAUMATICOS)':{corto:'Guía I',cortes:null},
  'GUIA II (FACTORES DE RIESGO)':{corto:'Guía II',cortes:[20,45,70,90],max:184},
  'GUIA III (ENTORNO ORGANIZACIONAL)':{corto:'Guía III',cortes:[50,75,99,140],max:288}};
function nomGuia(guia){const g=String(guia||'').match(/^GUIA (I{1,3})\b/);return g?Object.entries(NOM_GUIAS).find(([k])=>k.startsWith('GUIA '+g[1]+' '))?.[1]||null:null;}
function nomNivel(guia,p){
  const g=nomGuia(guia);
  if(!g?.cortes||p==null||p===''||!Number.isFinite(Number(p)))return '';
  return NOM_NIVELES[g.cortes.filter(c=>Number(p)>=c).length];
}
const nomRangos=g=>NOM_NIVELES.map((n,i)=>n.charAt(0)+n.slice(1).toLowerCase()+' '+(i===0?'menos de '+g.cortes[0]:i===4?g.cortes[3]+' o más':g.cortes[i-1]+' a '+(g.cortes[i]-1))).join(' · ');
/* Guía que corresponde al tamaño del centro: hasta 15 personas la norma no pide cuestionario; de 16 a 50, Guía II a todos; más de 50, Guía III (a todos o a una muestra). */
const nomGuiaDelCentro=activos=>activos>50?'GUIA III (ENTORNO ORGANIZACIONAL)':activos>15?'GUIA II (FACTORES DE RIESGO)':null;
const nomProxima=fecha=>{const [a,m,d]=String(fecha||'').slice(0,10).split('-').map(Number);if(!a)return '';const x=new Date(Date.UTC(a+2,m-1,d,12));return x.toISOString().slice(0,10);};
const nomVigente=(n,hoy=today())=>!!nomGuia(n.guia)?.cortes&&nomProxima(n.fecha)>hoy;
/* Última evaluación de factores de riesgo del centro y fecha en que toca repetirla. */
function nomSituacion(){
  const act=WORKERS.filter(w=>w.estatus==='ACTIVO'),hoy=today(),riesgo=(NOM||[]).filter(n=>n.activo!==false&&nomGuia(n.guia)?.cortes);
  // Una evaluación suelta (un ingreso) no cubre al centro ni una vieja (un reingreso, un traslado) lo da por vencido. Cuenta la última de cada
  // activo y manda la de la mitad; a quien le falte se ve en el porcentaje de plantilla con evaluación vigente.
  const ids=new Set(act.map(w=>w.id)),porPersona=new Map();
  for(const n of riesgo){const f=String(n.fecha);if(ids.has(n.trabajador_id)&&f>(porPersona.get(n.trabajador_id)||''))porPersona.set(n.trabajador_id,f);}
  const fechas=[...porPersona.values()].sort(),manda=fechas[fechas.length>>1];
  const vigentes=riesgo.filter(n=>nomVigente(n,hoy)),ultima=manda||riesgo.map(n=>String(n.fecha)).sort().pop()||'',proxima=ultima?nomProxima(ultima):'';
  return {act,riesgo,vigentes,ultima,proxima,guia:nomGuiaDelCentro(act.length),vencida:!!proxima&&proxima<=hoy};
}
/* Para la campana: sólo avisa si el centro ya se evaluó y toca repetir (vencida o por vencer en 60 días). */
function nomAlerta(){
  const s=nomSituacion();if(!s.guia||!s.proxima)return [];
  const limite=new Date(today()+'T12:00');limite.setDate(limite.getDate()+60);
  return s.proxima<=limite.toISOString().slice(0,10)?[{nombre:`Evaluación del ${fmtD(s.ultima)}: ${s.vencida?'venció':'vence'} el ${fmtD(s.proxima)}`}]:[];
}
function renderNomView(){
  if(!$('nom-tbody'))return;
  const s=nomSituacion(),act=s.act,hoy=today();
  const regs=NOM.filter(n=>n.activo!==false);
  const evaluados=new Set(s.vigentes.map(n=>n.trabajador_id));
  const altos=regs.filter(n=>['ALTO','MUY ALTO'].includes(n.resultado)||n.requiere_atencion);
  const pct=act.length?Math.round(act.filter(w=>evaluados.has(w.id)).length/act.length*100):0;
  $('nom-stats').innerHTML=`
    <div class="stat b"><div class="n">${pct}%</div><div class="l">Plantilla con evaluación vigente (2 años)</div></div>
    <div class="stat g"><div class="n">${regs.length}</div><div class="l">Cuestionarios registrados</div></div>
    <div class="stat r"><div class="n">${altos.length}</div><div class="l">Riesgo alto / requieren atención</div></div>
    <div class="stat ${s.vencida?'r':'a'}"><div class="n" style="font-size:20px">${s.proxima?fmtD(s.proxima):'—'}</div><div class="l">${s.vencida?'Evaluación VENCIDA desde esa fecha':s.proxima?'Próxima evaluación del centro':'Centro sin evaluación registrada'}</div></div>`;
  const otra=s.guia?s.vigentes.filter(n=>n.guia!==s.guia).length:0;
  const aviso=$('nom-aviso')||$('nom-stats').insertAdjacentElement?.('afterend',Object.assign(document.createElement('p'),{id:'nom-aviso',className:'fhint'}));
  if(aviso){aviso.style.cssText='margin:0 0 12px;font-size:12.5px';aviso.innerHTML=(s.guia
    ?`Este centro tiene <b>${act.length}</b> activos: le corresponde la <b>${nomGuia(s.guia).corto}</b>, ${act.length>50?'a todos o a una muestra representativa':'a todo el personal'}, y se repite al menos cada dos años.`
    :`Este centro tiene <b>${act.length}</b> activos. Hasta 15 personas la norma no pide este cuestionario, pero sí la política de prevención y atender los acontecimientos traumáticos severos (Guía I).`)
    +(otra?` <b style="color:var(--amber)">${otra} evaluación(es) vigente(s) usaron otra guía: revísalas.</b>`:'');}
  const q=($('nom-q').value||'').trim().toUpperCase();
  let rows=regs.sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  if(q)rows=rows.filter(n=>{const w=WORKERS.find(x=>x.id===n.trabajador_id);return (w?fullName(w):'').toUpperCase().includes(q);});
  const BAD={'NULO':'ENTREGADO','BAJO':'ENTREGADO','MEDIO':'PENDIENTE','ALTO':'BAJA','MUY ALTO':'BAJA','REQUIERE VALORACION':'BAJA','NO REQUIERE':'ENTREGADO'};
  $('nom-tbody').innerHTML=rows.map(n=>{
    const w=WORKERS.find(x=>x.id===n.trabajador_id),vieja=nomGuia(n.guia)?.cortes&&!nomVigente(n,hoy);
    return `<tr>
      <td>${fmtD(n.fecha)}${vieja?'<br><small style="color:var(--mut)">más de 2 años</small>':''}</td><td><b>${esc(w?fullName(w):'—')}</b></td>
      <td>${esc(n.guia)}</td><td>${n.puntaje??'—'}</td>
      <td><span class="badge ${BAD[n.resultado]||'PENDIENTE'}">${esc(n.resultado)}</span></td>
      <td>${n.requiere_atencion?'⚠️ SÍ':'—'}</td><td>${esc(n.notas)}${typeof puedeEditarTrabajador!=='function'||puedeEditarTrabajador()?` <button class="btn" style="padding:3px 10px;font-size:11.5px" title="Anular con motivo; no se borra" onclick="registroAnular('NOM035','${n.id}')">Anular</button>`:''}</td>
    </tr>`;
  }).join('')||'<tr><td colspan="7" style="white-space:normal"><div class="empty"><div class="big">🧠</div>Sin evaluaciones registradas. La NOM-035 aplica a todos los centros: el cuestionario de factores de riesgo se pide desde 16 personas (Guía II) y, con más de 50, se usa la Guía III.</div></td></tr>';
}
let NOM_OP=null; // una por ventana: repetir el guardado tras un corte no crea otra evaluación
function openNomForm(){
  if(!exigeEdicion())return;
  NOM_OP=nuevaOperacion();
  const sugerida=nomGuiaDelCentro(WORKERS.filter(w=>w.estatus==='ACTIVO').length)||'GUIA I (ACONTECIMIENTOS TRAUMATICOS)';
  modal(`
    <div class="m-head"><h2>🧠 Registrar cuestionario NOM-035</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="c2" style="grid-column:span 2"><label>Trabajador *</label><input id="nm-trab" list="dl-trab-nom">
          <datalist id="dl-trab-nom">${WORKERS.filter(w=>w.estatus==='ACTIVO').map(x=>`<option value="${esc(nomPersona(x))}"></option>`).join('')}</datalist></div>
        <div class="c2" style="grid-column:span 2"><label>Guía aplicada</label><select id="nm-guia" onchange="nmCalc()">${Object.keys(NOM_GUIAS).map(g=>`<option ${g===sugerida?'selected':''}>${g}</option>`).join('')}</select></div>
        <div><label>Fecha de aplicación</label><input id="nm-fecha" type="date" value="${today()}" max="${today()}"></div>
        <div id="nm-punt-box"><label>Puntaje total *</label><input id="nm-punt" type="number" min="0" step="1" oninput="nmCalc()"></div>
        <div><label>Resultado</label><select id="nm-res"></select></div>
        <div><label>¿Requiere atención?</label><select id="nm-at"><option value="NO">No</option><option value="SI">Sí</option></select></div>
        <div class="c2" style="grid-column:span 2"><label>Notas</label><input id="nm-notas" placeholder="Dominio con mayor puntaje, seguimiento acordado..."></div>
      </div>
      <p id="nm-hint" style="margin-top:10px;font-size:12px;color:var(--mut)"></p>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark" id="nm-guardar" onclick="saveNom()">💾 Registrar</button>
    </div>`,'md');
  nmCalc();
}
/* Con Guía II o III el nivel sale del puntaje y no se elige a mano; la Guía I sólo dice si la persona requiere valoración. */
function nmCalc(){
  const g=nomGuia($('nm-guia').value),res=$('nm-res'),conPuntaje=!!g?.cortes,tipo=conPuntaje?'nivel':'valoracion';
  if(res.dataset.tipo!==tipo){res.dataset.tipo=tipo;
    res.innerHTML=(conPuntaje?['<option value="">Escribe el puntaje</option>',...NOM_NIVELES.map(r=>`<option>${r}</option>`)]:['<option value="">Elige el resultado</option>','<option>REQUIERE VALORACION</option>','<option>NO REQUIERE</option>']).join('');
    res.onchange=()=>{if(!nomGuia($('nm-guia').value)?.cortes)$('nm-at').value=res.value==='REQUIERE VALORACION'?'SI':'NO';};}
  res.disabled=conPuntaje;$('nm-punt-box').style.display=conPuntaje?'':'none';
  if(conPuntaje){res.value=nomNivel($('nm-guia').value,$('nm-punt').value);$('nm-at').value=['ALTO','MUY ALTO'].includes(res.value)?'SI':'NO';}
  $('nm-hint').textContent=conPuntaje?`${g.corto}: ${nomRangos(g)}. Con nivel alto o muy alto se marca que requiere atención; puedes cambiarlo.`:'La Guía I detecta acontecimientos traumáticos severos (accidente grave, asalto, muerte de un compañero). No lleva puntaje: indica si la persona requiere valoración clínica.';
}
function nomPersona(x){return `#${x.no_trab??'—'} · ${fullName(x)}`;}
async function saveNom(){
  const nom=$('nm-trab').value.trim().toUpperCase();
  // Dos personas pueden llamarse igual, o una tener otra ficha dada de baja: se guarda en la activa y, si hay duda, se pregunta.
  const hay=WORKERS.filter(x=>[nomPersona(x),fullName(x)].some(t=>t.toUpperCase()===nom)),activas=hay.filter(x=>x.estatus==='ACTIVO'),ms=activas.length?activas:hay,w=ms[0];
  if(!w){toast('Selecciona un trabajador válido.','err');return;}
  if(ms.length>1){toast(`Hay ${ms.length} personas con ese nombre: elígela de la lista con su número.`,'err');return;}
  const guia=$('nm-guia').value,g=nomGuia(guia),punt=$('nm-punt').value.trim(),fecha=$('nm-fecha').value,btn=$('nm-guardar');
  if(!fecha||fecha>today()){toast('Revisa la fecha de aplicación: no puede quedar vacía ni ser futura.','err');return;}
  if(g.cortes&&(punt===''||!Number.isInteger(Number(punt))||Number(punt)<0||Number(punt)>g.max)){toast(`Escribe el puntaje total de la ${g.corto}: un número entero de 0 a ${g.max}.`,'err');return;}
  const resultado=g.cortes?nomNivel(guia,punt):$('nm-res').value;
  if(!resultado){toast('Indica si la persona requiere valoración.','err');return;}
  const op=NOM_OP;
  await unaVez(btn,async()=>{
    markWrite();
    const {error}=await guardarNuevo('nom035',{trabajador_id:w.id,obra_id:w.obra_id,guia,
      fecha,puntaje:g.cortes?Number(punt):null,
      resultado,requiere_atencion:$('nm-at').value==='SI',notas:$('nm-notas').value.trim().toUpperCase(),creado_por:USER.email},op,{que:'el registro de la evaluación'});
    if(error){toast((error.code?'No se guardó: ':'')+textoError(error),'err');return;}// sin código, el texto ya viene completo
    if(btn.isConnected!==false)closeModal();toast('Evaluación NOM-035 registrada.','ok');
    await loadObraData(OBRA.id,{trasGuardar:['nom035']});
  });
}
function exportNom(){
  const regs=NOM.filter(n=>n.activo!==false);
  if(!regs.length){toast('Sin evaluaciones que exportar.','err');return;}
  const rows=[],styles=[];
  rows.push([`REGISTRO NOM-035-STPS — ${OBRA.nombre} — ${new Date().toLocaleDateString('es-MX')}`]); styles.push(ST.title);
  rows.push(['FECHA','TRABAJADOR','NSS','GUIA','PUNTAJE','RESULTADO','REQUIERE ATENCION','NOTAS','REPETIR A MAS TARDAR']); styles.push(ST.head);
  regs.forEach(n=>{const w=WORKERS.find(x=>x.id===n.trabajador_id);
    rows.push([fmtD(n.fecha),w?fullName(w):'',w?w.nss:'',n.guia,n.puntaje??'',n.resultado,n.requiere_atencion?'SI':'NO',n.notas,nomGuia(n.guia)?.cortes?fmtD(nomProxima(n.fecha)):'']);
    styles.push([ST.cellC,ST.cell,ST.cellC,ST.cell,ST.cellC,ST.cellC,ST.cellC,ST.cell,ST.cellC]);});
  const ws=buildSheet(rows,styles,[11,34,13,30,9,14,16,26,16],[{s:{r:0,c:0},e:{r:0,c:8}}],[{hpt:26},{hpt:24}]);
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,'NOM-035');
  dl(wb,`NOM035_${OBRA.nombre.slice(0,16).replace(/\s+/g,'_')}_${today()}.xlsx`);
  toast('Registro NOM-035 exportado (evidencia para inspección STPS).','ok');
}

