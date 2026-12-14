/* Acta administrativa de hechos por falta de asistencia injustificada (14/12/2026). Una acta por trabajador y por el
   día específico de la falta (no un recuento del historial), dentro del apartado de Actas de cualquier centro. El
   documento sale membretado con la razón social del centro del trabajador (logo, RFC, domicilio y registro patronal)
   y con el contenido que respalda la LFT y la LSS: lugar, fecha y hora; centro de trabajo; identificación del
   trabajador; hechos (día, jornada, sin permiso ni causa justificada acreditada); audiencia del trabajador;
   fundamento legal; efectos; cierre y firmas del trabajador y dos testigos (mismo criterio que las demás actas: sin
   firma de la empresa ni leyenda al pie). Se guarda en actas como ACTA ADMINISTRATIVA con los datos del formato en
   detalle, para reimprimirla idéntica desde la lista. El calendario de incidencias sólo se consulta para avisar si
   ese día ya está registrado como falta; no limita la captura. */
(function(){
 'use strict';
 const FORMATO='FALTAS_INJUSTIFICADAS',TIPO='ACTA ADMINISTRATIVA',FALTAS=[2,9];
 const DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
 const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
 const ORDINAL=['PRIMERO','SEGUNDO','TERCERO','CUARTO','QUINTO'];
 const g=id=>document.getElementById(id);
 const e=v=>esc(v);
 const valida=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))&&!isNaN(new Date(v+'T12:00').getTime());
 function larga(v,conDia=false){
  if(!valida(v))return '';
  const x=new Date(v+'T12:00'),t=`${x.getDate()} de ${MESES[x.getMonth()]} de ${x.getFullYear()}`;
  return conDia?`${DIAS[x.getDay()]} ${t}`:t;
 }
 const dias=(a,b)=>Math.round((new Date(b+'T12:00')-new Date(a+'T12:00'))/864e5);
 const es=a=>!!(a&&a.detalle&&typeof a.detalle==='object'&&a.detalle.formato===FORMATO);
 const lista=()=>Array.isArray(WORKERS)?WORKERS:[];
 const buscar=nom=>{const n=String(nom||'').trim().toUpperCase();return n?lista().find(x=>fullName(x).toUpperCase()===n)||null:null;};
 /* Testigos (14/12/2026): cualquier trabajador activo del centro, elegido de la lista, o un nombre escrito a mano. Si hay
    testigos configurados para las actas (config.actas_testigos), el fijo llega propuesto en el primero y los configurados
    encabezan la lista; todo se puede cambiar. Los configurados se actualizan con su ficha vigente y salen si ya no están activos. */
 const nombreTestigo=v=>String(v||'').replace(/\s+/g,' ').trim().toUpperCase();
 const activo=x=>!x.eliminado&&String(x.estatus||'').toUpperCase()==='ACTIVO';
 function testigosLista(T){
  const obra=typeof OBRA==='object'&&OBRA?OBRA.id:null,vistos=new Set(),r=[];
  const poner=(id,nombre)=>{const n=nombreTestigo(nombre);if(!n||vistos.has(id||n)||r.some(o=>o.nombre===n))return;vistos.add(id||n);r.push({id:id||'',nombre:n});};
  if(T)for(const o of [T.fijo,...T.opciones])poner(o.id,o.nombre);
  lista().filter(x=>activo(x)&&(!obra||!x.obra_id||x.obra_id===obra)).map(x=>({id:x.id,nombre:fullName(x)})).sort((a,b)=>nombreTestigo(a.nombre).localeCompare(nombreTestigo(b.nombre),'es')).forEach(o=>poner(o.id,o.nombre));
  return r;
 }
 async function refrescarTestigos(T){
  if(!T)return;
  try{
   const ids=[T.fijo.id,...T.opciones.map(o=>o.id)];
   const {data,error}=await sb.from('trabajadores').select('id,nombres,primer_apellido,segundo_apellido,estatus,eliminado').in('id',ids);
   const dl=g('dl-testigos-af'),t1=g('ac-t1');
   if(error||!Array.isArray(data)||!dl||!t1)return;
   for(const r of data){
    const op=[...dl.querySelectorAll('option')].find(o=>o.dataset.id===r.id);if(!op)continue;
    const antes=op.getAttribute('value'),nombre=nombreTestigo(fullName(r));
    if(!activo(r)){op.remove();if(r.id===T.fijo.id&&nombreTestigo(t1.value)===antes)t1.value='';continue;}
    if(nombre&&nombre!==antes){op.setAttribute('value',nombre);if(r.id===T.fijo.id&&nombreTestigo(t1.value)===antes)t1.value=nombre;}
   }
  }catch(x){}
 }
 const duplicada=(trabId,falta)=>(Array.isArray(ACTAS)?ACTAS:[]).some(a=>a.activo!==false&&a.trabajador_id===trabId&&es(a)&&a.detalle.falta?.fecha===falta);

 /* ---------- Formulario ---------- */
 let consulta=0,guardando=false;
 async function enCalendario(trabId,fecha){
  const {data,error}=await sb.from('incidencias_empleados').select('id').eq('empleado_id',trabId).eq('fecha_aplicacion',fecha)
   .eq('clase','AUSENCIA').in('id_incidencia',FALTAS).eq('estado','APLICADO').limit(1);
  if(error)throw Error(error.message||'sin respuesta');
  return Array.isArray(data)&&data.length>0;
 }
 function avisos(){
  const el=g('af-avisos');if(!el)return;
  const w=buscar(g('af-trab')?.value),falta=g('af-falta')?.value,fecha=g('af-fecha')?.value||today(),m=[];
  if(valida(falta)&&valida(fecha)){
   if(falta>fecha)m.push('La fecha de la falta no puede ser posterior a la del acta.');
   else if(dias(falta,fecha)>30)m.push('Pasó más de un mes desde la falta: el plazo del artículo 517 de la LFT para sancionar o rescindir por ella pudo haber vencido. El acta sirve como constancia.');
  }
  if(w&&valida(falta)&&duplicada(w.id,falta))m.push('Ya hay un acta por la falta de ese día para este trabajador; reimprímela desde la lista.');
  el.innerHTML=m.map(t=>`<div style="color:var(--red,#b42318)">⚠ ${e(t)}</div>`).join('');
 }
 async function revisar(){
  const s=++consulta,el=g('af-cal'),w=buscar(g('af-trab')?.value),falta=g('af-falta')?.value;
  avisos();
  if(!el)return null;
  if(!w||!valida(falta)){el.textContent='';return null;}
  el.textContent='Consultando el calendario…';
  let r=null;
  try{r=await enCalendario(w.id,falta);}
  catch(x){if(s===consulta&&g('af-cal'))g('af-cal').textContent='No se pudo consultar el calendario: '+x.message;return null;}
  if(s!==consulta||!g('af-cal'))return r;
  g('af-cal').innerHTML=r
   ?'<span style="color:var(--green,#067647)">✔ Ese día está registrado en el calendario como falta injustificada.</span>'
   :'<span style="color:var(--amber,#b54708)">⚠ Ese día no tiene falta injustificada registrada en el calendario. Verifica antes de levantar el acta (incapacidad, permiso, vacaciones).</span>';
  return r;
 }
 function abrir(trabId){
  const w=trabId?lista().find(x=>x.id===trabId):null;
  const T=typeof actaTestigosCfg==='function'?actaTestigosCfg():null;
  modal(`
    <div class="m-head"><h2>📋 Acta por falta injustificada</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div style="grid-column:span 2"><label for="af-trab">Trabajador *</label><input id="af-trab" list="dl-trab-af" value="${e(w?fullName(w):'')}">
          <datalist id="dl-trab-af">${lista().map(x=>`<option>${e(fullName(x))}</option>`).join('')}</datalist></div>
        <div><label for="af-falta">Día de la falta *</label><input id="af-falta" type="date" value="${today()}"></div>
        <div><label for="af-horario">Horario o turno que debía cubrir</label><input id="af-horario" maxlength="80" placeholder="08:00 A 18:00" value="${e(w?.turno||'')}"></div>
        <div style="grid-column:span 2;font-size:12.5px" id="af-cal"></div>
        <div><label for="af-fecha">Fecha del acta</label><input id="af-fecha" type="date" value="${today()}"></div>
        <div><label for="af-hora">Hora en que se levanta</label><input id="af-hora" type="time"></div>
        <div style="grid-column:span 2"><label for="af-notas">Hechos adicionales (opcional)</label><textarea id="af-notas" rows="2" maxlength="800" placeholder="Ej.: no dio aviso; se le llamó por teléfono sin respuesta..."></textarea></div>
        <div style="grid-column:span 2"><label><input type="checkbox" id="af-audiencia" checked> Incluir la audiencia del trabajador (lo que manifieste sobre su falta)</label></div>
        <div style="grid-column:span 2"><label for="af-manif">Manifestación del trabajador (opcional; si se deja vacía salen líneas para escribirla a mano)</label><textarea id="af-manif" rows="2" maxlength="800"></textarea></div>
        <div><label for="ac-t1">Testigo 1 *</label><input id="ac-t1" list="dl-testigos-af" maxlength="120" autocomplete="off" placeholder="Elige de la lista o escribe el nombre" value="${e(T?T.fijo.nombre:'')}"></div>
        <div><label for="ac-t2">Testigo 2 *</label><input id="ac-t2" list="dl-testigos-af" maxlength="120" autocomplete="off" placeholder="Elige de la lista o escribe el nombre"></div>
        <datalist id="dl-testigos-af">${testigosLista(T).map(o=>`<option value="${e(o.nombre)}" data-id="${e(o.id)}"></option>`).join('')}</datalist>
        <div style="grid-column:span 2;font-size:12px;color:var(--mut)">Testigos: cualquier trabajador activo del centro (lista) o una persona escrita a mano.</div>
        <div style="grid-column:span 2;font-size:12.5px" id="af-avisos"></div>
      </div>
      <p style="margin-top:10px;font-size:12px;color:var(--mut)">Documenta la falta de un solo día. Sale membretada con la razón social del centro del trabajador y se firma por el trabajador y 2 testigos; si se niega a firmar, los testigos lo hacen constar.</p>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark" id="af-guardar">💾 Guardar y generar</button>
    </div>`,'md');
  for(const id of ['af-trab','af-falta'])g(id)?.addEventListener('change',()=>{
   if(id==='af-trab'){const x=buscar(g('af-trab').value);if(x&&!g('af-horario').value.trim())g('af-horario').value=x.turno||'';}
   revisar();
  });
  g('af-fecha')?.addEventListener('change',avisos);
  g('af-guardar')?.addEventListener('click',()=>guardar());
  const espera=[revisar()];
  if(T)espera.push(refrescarTestigos(T));
  return Promise.all(espera).then(()=>undefined);
 }
 async function guardar(){
  if(guardando)return;
  const w=buscar(g('af-trab')?.value);
  if(!w){toast('Selecciona un trabajador válido de la lista.','err');return;}
  const falta=g('af-falta').value,fecha=g('af-fecha').value||today();
  if(!valida(falta)){toast('Indica el día de la falta.','err');return;}
  if(!valida(fecha)){toast('La fecha del acta no es válida.','err');return;}
  if(falta>fecha){toast('La fecha de la falta no puede ser posterior a la del acta.','err');return;}
  if(duplicada(w.id,falta)){toast('Ya hay un acta por la falta de ese día para este trabajador; reimprímela desde la lista.','err');return;}
  const testigo1=nombreTestigo(g('ac-t1')?.value),testigo2=nombreTestigo(g('ac-t2')?.value);
  if(!testigo1||!testigo2){toast('Elige de la lista o escribe el nombre de los dos testigos.','err');return;}
  if(testigo1===testigo2){toast('Los dos testigos deben ser personas distintas.','err');return;}
  if([testigo1,testigo2].includes(nombreTestigo(fullName(w)))){toast('El trabajador no puede ser testigo de su propia acta.','err');return;}
  const hora=g('af-hora').value||'',horario=g('af-horario').value.trim().toUpperCase(),notas=g('af-notas').value.trim();
  const audiencia=!!g('af-audiencia').checked,manifestacion=audiencia?g('af-manif').value.trim():'';
  guardando=true;
  try{
   let cal=null;try{cal=await enCalendario(w.id,falta);}catch(x){}
   markWrite();
   const detalle={formato:FORMATO,version:1,falta:{fecha:falta,en_calendario:cal===true},hora,horario,audiencia,manifestacion,notas};
   const descripcion=`El trabajador no se presentó a laborar el ${larga(falta,true)}${horario?` (horario ${horario})`:''}, sin permiso del patrón y sin acreditar causa justificada.${notas?' '+notas:''}`;
   const rec={trabajador_id:w.id,obra_id:w.obra_id,tipo:TIPO,fecha,motivo:`FALTA DE ASISTENCIA INJUSTIFICADA DEL ${fmtD(falta)}`,
    descripcion,sancion:'',testigo1,testigo2,creado_por:USER.email,detalle};
   const {data,error}=await sb.from('actas').insert(rec).select();
   if(error){toast('Error: '+error.message,'err');return;}
   closeModal();toast('Acta guardada. Generando documento...','ok');
   await loadObraData(OBRA.id);
   const fila=data&&data[0]?((Array.isArray(ACTAS)?ACTAS:[]).find(x=>x.id===data[0].id)||data[0]):null;
   if(fila)documento(fila);
  }finally{guardando=false;}
 }

 /* ---------- Documento ---------- */
 const BL='<span class="vacio">____________</span>';
 const F=v=>v&&String(v).trim()?e(String(v).trim()):BL;
 function html(a,w){
  const d=a.detalle||{},falta=d.falta?.fecha||a.fecha;
  const codigo=typeof empresaDeTrabajador==='function'?empresaDeTrabajador(w||{obra_id:a.obra_id}):'PLATINUM';
  const emp=(CFGEMP&&CFGEMP['empresa_'+codigo])||{};
  const razon=emp.razon||(typeof razonSocialEmpresa==='function'?razonSocialEmpresa(codigo):'');
  const logo=typeof logoEmpresa==='function'?logoEmpresa(codigo):'';
  const rp=typeof rpDe==='function'?rpDe(w||{}):'';
  const obra=(Array.isArray(OBRAS)?OBRAS:[]).find(o=>o.id===a.obra_id)||OBRA||{};
  const lugar=typeof cartaCfg==='function'?cartaCfg().lugar:'';
  const nombre=w?fullName(w):'';
  const puesto=w?(typeof puestoNombre==='function'?puestoNombre(w):w.puesto):'';
  const ingreso=w?(w.fecha_reingreso&&String(w.fecha_reingreso)>String(w.fecha_alta||'')?`${fmtD(w.fecha_alta)} (reingreso ${fmtD(w.fecha_reingreso)})`:fmtD(w.fecha_alta)):'';
  const fila=(k,v)=>`<tr><td class="k">${k}</td><td>${F(v)}</td></tr>`;
  const hechos=[
   `El ${e(larga(falta,true))}, el trabajador <b>${F(nombre)}</b> no se presentó a laborar en su jornada${d.horario?` (horario ${e(d.horario)})`:''} en el centro de trabajo <b>${F(obra.nombre)}</b>, sin contar con permiso del patrón.`,
   'A la fecha de la presente acta, el trabajador no ha acreditado causa justificada de su inasistencia, como una incapacidad temporal expedida por el Instituto Mexicano del Seguro Social u otra causa prevista en la ley.'];
  if(d.falta?.en_calendario)hechos.push('La inasistencia está asentada en el control de asistencia (calendario de incidencias) del centro de trabajo.');
  if(d.notas)hechos.push(e(d.notas));
  const audiencia=d.audiencia===false
   ?'<p>Se hizo saber al trabajador el contenido de la presente.</p>'
   :`<h3>AUDIENCIA DEL TRABAJADOR</h3>
  <p>Se hace saber al trabajador el contenido de la presente y se le concede el uso de la palabra para que manifieste lo que a su derecho convenga respecto de los hechos y, en su caso, exhiba los documentos que justifiquen su inasistencia. En uso de la palabra manifestó:</p>
  ${d.manifestacion?`<p class="manif">«${e(d.manifestacion)}»</p>`:'<div class="renglon"></div><div class="renglon"></div><div class="renglon"></div>'}`;
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>ACTA POR FALTA ${e(fmtD(falta))} ${e(nombre)}</title>
  <style>@page{size:letter;margin:14mm 16mm}
  body{font-family:'Times New Roman',serif;font-size:12.5px;line-height:1.55;color:#111;max-width:720px;margin:24px auto;padding:0 30px;text-align:justify}
  .membrete{display:flex;align-items:center;gap:6mm;border-bottom:2px solid #193659;padding-bottom:3mm;margin-bottom:4mm}
  .membrete img{width:29mm;height:17mm;object-fit:contain}
  .membrete .empresa{font-size:11px;line-height:1.4;text-align:left}.membrete .empresa b{font-size:13px}
  h1{font-size:14.5px;text-align:center;letter-spacing:.6px;margin:3mm 0 1mm}
  .sub{text-align:center;margin:0 0 4mm;font-size:12.5px}
  h3{font-size:12.5px;margin:4mm 0 1.5mm;letter-spacing:.4px}
  table.datos{width:100%;border-collapse:collapse;font-size:11.5px;margin:2mm 0}
  table.datos td{border:1px solid #9aa7b6;padding:2px 6px}table.datos td.k{width:30%;background:#eef2f6;font-weight:bold}
  ol.fund{margin:1mm 0 0;padding-left:18px;font-size:11.5px}ol.fund li{margin-bottom:1mm}
  .manif{font-style:italic}.renglon{border-bottom:1px solid #111;height:20px}
  .vacio{background:#fff3b0}
  .firmas{display:flex;justify-content:space-between;gap:26px;margin-top:56px;text-align:center;page-break-inside:avoid}
  .firmas div{flex:1;border-top:1px solid #111;padding-top:6px;font-size:11px}
  .firmas.uno{justify-content:center}.firmas.uno div{flex:0 0 46%}
  @media print{body{margin:0 auto;padding:0}}</style></head><body>
  <div class="membrete">${logo?`<img src="${logo}" alt="${e(codigo)}">`:''}<div class="empresa"><b>${F(razon)}</b><br>RFC ${F(emp.rfc)}<br>${F(emp.domicilio)}<br>Registro patronal IMSS ${F(rp)}</div></div>
  <h1>ACTA ADMINISTRATIVA DE HECHOS</h1>
  <div class="sub">Falta de asistencia injustificada del ${e(larga(falta,true))}</div>
  <p>En ${F(lugar)}, siendo las ${F(d.hora)} horas del día ${e(larga(a.fecha))}, en el centro de trabajo <b>${F(obra.nombre)}</b> de <b>${F(razon)}</b>, con registro patronal ante el Instituto Mexicano del Seguro Social ${F(rp)}, se levanta la presente acta administrativa para hacer constar los hechos que se describen, con la intervención del trabajador y de los testigos <b>${F(a.testigo1)}</b> y <b>${F(a.testigo2)}</b>, a quienes les constan.</p>
  <h3>DATOS DEL TRABAJADOR</h3>
  <table class="datos">${fila('Nombre',nombre)}${fila('Número de trabajador',w?.no_trab)}${fila('Puesto',puesto)}${fila('NSS',w?.nss)}${fila('CURP',w?.curp)}${fila('RFC',w?.rfc)}${fila('Fecha de ingreso',ingreso)}${fila('Periodo de pago',w?.periodo_pago)}${fila('Horario o turno',d.horario)}</table>
  <h3>HECHOS</h3>
  ${hechos.map((h,i)=>`<p><b>${ORDINAL[i]}.</b> ${h}</p>`).join('\n  ')}
  ${audiencia}
  <h3>FUNDAMENTO LEGAL</h3>
  <ol class="fund">
    <li>Ley Federal del Trabajo, artículo 134: obligación del trabajador de prestar el servicio en la forma, tiempo y lugar convenidos y de observar el Reglamento Interior de Trabajo.</li>
    <li>Ley Federal del Trabajo, artículo 135, fracción II: prohibición de faltar al trabajo sin causa justificada o sin permiso del patrón.</li>
    <li>Ley Federal del Trabajo, artículo 42, fracción II: la incapacidad temporal no derivada de riesgo de trabajo suspende la obligación de prestar el servicio; se acredita con la incapacidad expedida por el IMSS.</li>
    <li>Ley Federal del Trabajo, artículo 47, fracción X, y párrafos finales: es causa de rescisión sin responsabilidad para el patrón tener más de tres faltas de asistencia en un período de treinta días, sin permiso del patrón o sin causa justificada; la rescisión se comunica por aviso escrito que señale la conducta y la fecha.</li>
    <li>Ley Federal del Trabajo, artículo 72: cuando el trabajador no presta sus servicios todos los días de la semana, el día de descanso se paga en la parte proporcional.</li>
    <li>Ley Federal del Trabajo, artículo 423, fracción X: disposiciones disciplinarias del Reglamento Interior de Trabajo; la suspensión no puede exceder de ocho días y el trabajador tiene derecho a ser oído antes de aplicar la sanción.</li>
    <li>Ley Federal del Trabajo, artículo 517, fracción I: las acciones del patrón para despedir o disciplinar las faltas prescriben en un mes, desde el día siguiente a que se conoce la causa.</li>
    <li>Ley Federal del Trabajo, artículos 784, fracción III, y 804, fracción III: corresponde al patrón probar las faltas de asistencia y conservar los controles de asistencia.</li>
    <li>Ley del Seguro Social, artículo 31: tratamiento de las ausencias sin goce de salario para el pago de cuotas obrero-patronales.</li>
  </ol>
  <h3>EFECTOS</h3>
  <p><b>1.</b> El día no laborado no genera salario y el día de descanso semanal se cubre en la parte proporcional que corresponda (artículo 72 LFT); para el Seguro Social, la ausencia se trata conforme al artículo 31 de la Ley del Seguro Social.</p>
  <p><b>2.</b> La presente se integra al expediente laboral del trabajador como constancia de la falta. Si se acumulan más de tres faltas de asistencia en un período de treinta días, sin permiso del patrón o sin causa justificada, se actualiza la causa de rescisión del artículo 47, fracción X, de la LFT; la empresa se reserva esa acción y las medidas disciplinarias que procedan, dentro del plazo del artículo 517.</p>
  <p><b>3.</b> Esta acta no es aviso de rescisión. En su caso, ese aviso se entregará por escrito y por separado, en los términos del artículo 47 de la LFT.</p>
  <p>Leída la presente por quienes en ella intervienen y no habiendo más que hacer constar, se cierra a las ${BL} horas del mismo día, firmando al calce para constancia. Si el trabajador se niega a firmar o a recibir copia, los testigos hacen constar esa circunstancia. Se entrega copia al trabajador.</p>
  <div class="firmas uno">
    <div><b>EL TRABAJADOR</b><br><br><br>${F(nombre)}</div>
  </div>
  <div class="firmas">
    <div><b>TESTIGO</b><br><br><br>${F(a.testigo1)}</div>
    <div><b>TESTIGO</b><br><br><br>${F(a.testigo2)}</div>
  </div>
  <script>window.onload=()=>window.print()<\/script></body></html>`;
 }
 function documento(a){
  if(!es(a))return false;
  const w=lista().find(x=>x.id===a.trabajador_id)||null;
  const win=window.open('','_blank');
  if(!win){toast('Permite ventanas emergentes.','err');return true;}
  win.document.write(html(a,w));win.document.close();
  return true;
 }
 window.PLATINUM_ACTA_FALTAS={abrir,es,documento,_pruebas:{html,larga,guardar,revisar}};
})();
