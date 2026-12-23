/* Acta por falta de asistencia injustificada del 14/12/2026: diseño anterior, sólo para reimprimir idénticas las actas
   que se guardaron con él (detalle.formato = FALTAS_INJUSTIFICADAS). Las nuevas usan el formato RH-RES-02. */
(function(){
 'use strict';
 const FORMATO='FALTAS_INJUSTIFICADAS';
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
 const es=a=>!!(a&&a.detalle&&typeof a.detalle==='object'&&a.detalle.formato===FORMATO);
 const lista=()=>Array.isArray(WORKERS)?WORKERS:[];
 const abrir=trabId=>window.PLATINUM_FORMATOS_RH.abrir(trabId,'RH-RES-02');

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
  const lugar=typeof cartaCfg==='function'?cartaCfg(codigo).lugar:'';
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
 window.PLATINUM_ACTA_FALTAS={abrir,es,documento,_pruebas:{html,larga}};
})();
