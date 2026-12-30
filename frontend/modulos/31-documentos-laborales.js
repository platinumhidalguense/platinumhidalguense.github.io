/* ---------- DATOS LEGALES DEL PATRÓN ----------
   Salen de la empresa del centro o de la ficha, nunca de la otra empresa: datos generales y, si uno está vacío, el del contrato.
   Lo que falta no se inventa: el documento dice qué dato es y dónde se captura (Sistema → Datos de la empresa). */
const PATRON_DATOS={razon:'razón social',rfc:'RFC',domicilio:'domicilio',representante:'representante legal',repCargo:'cargo del representante',
  instrumento:'número de la escritura',volumen:'volumen de la escritura',escritura_fecha:'fecha de la escritura',notario:'notario',notaria_num:'número de la notaría',notaria_ciudad:'ciudad de la notaría',
  rppc:'registro público donde se inscribió',folio_mercantil:'folio mercantil',inscripcion_fecha:'fecha de inscripción',
  poder_instrumento:'escritura del poder',poder_volumen:'volumen del poder',poder_fecha:'fecha del poder',poder_notario:'notario del poder',poder_notaria_num:'número de la notaría del poder',poder_notaria_ciudad:'ciudad de la notaría del poder',poder_rppc:'registro público del poder',poder_folio_mercantil:'folio mercantil del poder'};
function datosPatron(codigo){
  const g=CFGEMP['empresa_'+codigo]||{},c=CFGEMP['contrato_empresa_'+codigo]||g.contrato||{};
  const limpio=(o,k)=>String(o[k]??(k==='repCargo'?o.cargoRepresentante:'')??'').trim();
  return Object.fromEntries(Object.keys(PATRON_DATOS).map(k=>[k,limpio(g,k)||limpio(c,k)]));
}
function avisoPatron(codigo,claves,datos=datosPatron(codigo),mas=[]){
  const f=[...claves.filter(k=>!String(datos[k]??'').trim()).map(k=>PATRON_DATOS[k]),...mas];
  return f.length?`Falta capturar de ${codigo}: ${f.join(', ')}. ${typeof ES_ADMIN!=='undefined'&&ES_ADMIN?'Captúralo':'El administrador lo captura'} en Sistema → Datos de la empresa.`:'';
}
/* Aviso visible dentro del documento, también al imprimirlo. */
function avisoPatronHTML(codigo,claves,datos,mas){
  const t=avisoPatron(codigo,claves,datos,mas);
  return t?`<div class="falta-patron" style="border:2px solid #b3261e;color:#8c1d18;background:#fff4f2;font:700 11px/1.45 Arial,sans-serif;padding:7px 10px;margin:0 0 14px;text-align:left">DOCUMENTO INCOMPLETO · ${esc(t)}</div>`:'';
}
const avisoPatronModal=(codigo,claves,datos,mas)=>{const t=avisoPatron(codigo,claves,datos,mas);
  return t?`<p role="alert" class="falta-patron" style="background:var(--amber-bg);border:1px solid var(--amber);border-radius:8px;padding:9px 12px;font-size:12.5px;margin-bottom:12px"><b>${esc(t)}</b> El documento saldrá marcado como incompleto.</p>`:'';};

/* ---------- SOLICITUD DE EMPLEO (FORMATO GENERAL, SIN GUARDAR DATOS) ---------- */
function solicitudEmpleoHTML(codigo,empresa){
  const logo=logoEmpresa(codigo),razon=empresa.razon||EMPRESAS[codigo]?.nombre||'',falta=avisoPatronHTML(codigo,['razon','rfc','domicilio'],empresa);
  const campo=(id,etiqueta,tipo='text')=>`<label class="campo" for="se-${id}"><span>${etiqueta}</span><input id="se-${id}" type="${tipo}" autocomplete="off" aria-label="${etiqueta}"></label>`;
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Solicitud de empleo · ${esc(razon)}</title><style>
    @page{size:letter;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#e9edf2;color:#172033;font-family:Arial,Helvetica,sans-serif}.hoja{width:215.9mm;height:279.4mm;margin:10mm auto;padding:13mm 15mm 12mm;background:#fff;display:flex;flex-direction:column;box-shadow:0 3px 20px #9da8b8}.head{display:flex;align-items:center;justify-content:space-between;gap:9mm;border-bottom:2px solid #193659;padding-bottom:4mm;min-height:26mm}.head img{width:42mm;height:19mm;object-fit:contain}.empresa{text-align:right;font-size:9pt;line-height:1.3;overflow-wrap:anywhere;max-width:118mm}.empresa b{font-size:10pt;color:#193659}.titulo{text-align:center;margin:7mm 0 7mm;font-size:17pt;letter-spacing:1px;color:#193659}.grupo{display:flex;flex-direction:column;flex:1;min-height:0}.grupo.beneficiario{flex:.55}.grupo h2{font-size:10pt;letter-spacing:.8px;text-transform:uppercase;color:#193659;background:#edf2f7;border-left:3px solid #193659;margin:0 0 4mm;padding:2.5mm 3mm}.fila{display:grid;grid-template-columns:1fr 1fr;gap:5mm;flex:1;min-height:0;margin-bottom:5mm}.fila.una{grid-template-columns:1fr}.campo{display:flex;flex-direction:column;justify-content:space-between;min-width:0;border:1px solid #cbd5df;border-radius:3px;padding:3.5mm 4mm 4mm;font-size:9.5pt;font-weight:700;color:#193659}.campo input{display:block;width:100%;height:12mm;border:0;border-bottom:1px solid #71839b;border-radius:0;background:transparent;outline:none;color:#172033;font:normal 12pt Arial,Helvetica,sans-serif;padding:1mm 0}.campo input:focus{border-bottom:2px solid #193659}.no-print{position:fixed;right:18px;top:18px;padding:11px 16px;border:0;border-radius:7px;background:#193659;color:#fff;font-weight:700;cursor:pointer}@media print{html,body{background:#fff}.hoja{margin:0;box-shadow:none}.no-print{display:none}}
    .aviso-solicitud{flex:0 0 auto;margin:0;padding:2.5mm 0 0;border-top:1px solid #a9b7c7;color:#46566a;font-size:7.5pt;line-height:1.3}
  </style></head><body><button class="no-print" onclick="window.print()">Imprimir / Guardar PDF</button><main class="hoja">
    ${falta}<header class="head"><img src="${logo}" alt="${esc(codigo)}"><div class="empresa"><b>${esc(razon)}</b>${empresa.rfc?'<br>RFC '+esc(empresa.rfc):''}${empresa.domicilio?'<br>'+esc(empresa.domicilio):''}</div></header>
    <h1 class="titulo">SOLICITUD DE EMPLEO</h1>
    <section class="grupo"><h2>Datos de la persona solicitante</h2>
      <div class="fila una">${campo('nombre','Nombre completo')}</div>
      <div class="fila">${campo('puesto','Puesto')}${campo('contratista','Contratista')}</div>
      <div class="fila">${campo('telefono','Número telefónico','tel')}${campo('correo','Correo electrónico','email')}</div>
      <div class="fila">${campo('estado-civil','Estado civil')}${campo('escolaridad','Escolaridad')}</div>
    </section>
    <section class="grupo beneficiario"><h2>Datos del beneficiario</h2>
      <div class="fila una">${campo('beneficiario-nombre','Nombre completo')}</div>
      <div class="fila">${campo('parentesco','Parentesco')}${campo('beneficiario-telefono','Número telefónico','tel')}</div>
    </section>
    <p class="aviso-solicitud"><b>Privacidad.</b> ${esc(razon)} tratará estos datos para evaluar la solicitud, contactar a la persona solicitante y, solo si procede la contratación, integrar su expediente. El estado civil y los datos del beneficiario no deben utilizarse para decidir la contratación; pueden proporcionarse al formalizar la relación. Antes de llenar o recibir este formato, entregue a la persona solicitante el aviso de privacidad integral impreso o permita consultarlo en la sección “Aviso de privacidad” de PLATINUM OS. Dudas y derechos ARCO: rh@platinumhidalguense.com.mx.</p>
  </main></body></html>`;
}
function openSolicitudEmpleo(){
  const codigo=OBRA?empresaDeObra(OBRA):EMPRESA_ACTIVA;
  const empresa=datosPatron(codigo);
  const win=window.open('','_blank');
  if(!win){toast('Permite ventanas emergentes para abrir la solicitud de empleo.','err');return;}
  win.document.write(solicitudEmpleoHTML(codigo,empresa));win.document.close();
}

/* ---------- CONSTANCIAS LABORALES (LFT ART. 132, VII Y VIII) ---------- */
function clFechaLarga(v){
  if(!v)return '—';
  const d=new Date(String(v).slice(0,10)+'T12:00:00');
  return `${d.getDate()} de ${MES[d.getMonth()].toLowerCase()} de ${d.getFullYear()}`;
}
function clError(e){
  const m=(e&&e.message)||String(e||'');
  if(/row-level security|permission denied/i.test(m))return 'Tu usuario no tiene permiso para emitir constancias en este centro.';
  if(/schema cache|does not exist|could not find/i.test(m))
    return 'Esta función todavía no está activada en el servidor. Avisa a quien administra el sistema.';
  return (typeof textoError==='function'?textoError(m):m);
}
function clSalarioSugerido(w,periodicidad){
  if(periodicidad==='DIARIO')return Number(w.sd)||0;
  if(periodicidad==='SEMANAL')return Number(w.sal_semanal)||0;
  if(periodicidad==='QUINCENAL'&&w.periodo_pago==='QUINCENAL')return Number(w.sal_semanal)||0;
  return 0;
}
let CL_OP=null; // una por ventana: repetir la emisión tras un corte no saca otro folio
function openConstanciaLaboral(id){
  const w=WORKERS.find(x=>x.id===id);if(!w)return;
  CL_OP=nuevaOperacion();
  const obra=OBRAS.find(o=>o.id===w.obra_id)||OBRA;
  const codigo=empresaDeTrabajador(w),e=datosPatron(codigo);
  const desde=iniAntig(w)||w.fecha_alta||today();
  const hasta=w.estatus==='BAJA'?(w.fecha_baja||today()):'';
  const cargo=e.repCargo;
  modal(`
    <div class="m-head"><h2>📜 Constancia laboral · ${esc(fullName(w))}</h2><span class="badge ${esc(codigo)}">${esc(codigo)}</span><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">${avisoPatronModal(codigo,['razon','rfc','domicilio'],e)}
      <div style="display:flex;align-items:center;gap:14px;border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:14px;background:var(--blue-bg)">
        <img src="${logoEmpresa(codigo)}" alt="${esc(codigo)}" style="width:92px;height:46px;object-fit:contain;background:#fff;border-radius:7px;padding:4px">
        <div><b>${esc(e.razon||razonSocialEmpresa(codigo))}</b><div style="font-size:11.5px;color:var(--mut)">${e.rfc?'RFC '+esc(e.rfc):'<b style="color:var(--red)">RFC sin capturar</b>'} · ${esc(obra.nombre)}</div><div style="font-size:11px;color:var(--mut)">La razón social se fija por el centro de trabajo y no puede cambiarse aquí.</div></div>
      </div>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="c2" style="grid-column:span 2"><label>Tipo de constancia</label><select id="cl-tipo" onchange="clTipoChange('${id}')"><option value="SERVICIOS">Constancia de servicios · LFT 132, fracción VIII</option><option value="DIAS_SALARIO">Constancia de días trabajados y salario · LFT 132, fracción VII</option></select></div>
        <div class="c2" style="grid-column:span 2"><label>Destinatario</label><input id="cl-dest" maxlength="180" value="A QUIEN CORRESPONDA"></div>
        <div><label>Lugar de expedición</label><input id="cl-lugar" maxlength="180" value="${esc(e.domicilio||obra.ubicacion||'PACHUCA DE SOTO, HIDALGO')}"></div>
        <div><label>Fecha de expedición</label><input id="cl-fecha" type="date" max="${today()}" value="${today()}"></div>
        <div><label>Periodo desde</label><input id="cl-desde" type="date" value="${desde}"></div>
        <div><label>Periodo hasta <span style="font-weight:400;color:var(--mut)">(vacío = relación vigente)</span></label><input id="cl-hasta" type="date" value="${hasta}"></div>
        <div id="cl-dias-box" style="display:none"><label>Días efectivamente trabajados en el periodo</label><input id="cl-dias" type="number" min="0" step="1" placeholder="Captura y confirma contra asistencia/nómina"></div>
        <div><label>Periodicidad del salario</label><select id="cl-periodicidad" onchange="clCambiarPeriodicidad('${id}')"><option>DIARIO</option><option>SEMANAL</option><option>QUINCENAL</option><option>MENSUAL</option></select></div>
        <div><label>Salario que aparecerá</label><input id="cl-salario" type="number" min="0" step="0.01" value="${Number(w.sd||0).toFixed(2)}"></div>
        <div class="c2" style="grid-column:span 2"><label>Finalidad informada por la persona trabajadora (opcional)</label><input id="cl-proposito" maxlength="300" placeholder="Ej. trámite de arrendamiento, crédito o expediente personal"></div>
        <div><label>Nombre de quien firma</label><input id="cl-firmante" maxlength="180" value="${esc(e.representante||'')}" placeholder="Nombre de la persona facultada"></div>
        <div><label>Cargo de quien firma</label><input id="cl-cargo" maxlength="180" value="${esc(cargo)}" placeholder="Ej. REPRESENTANTE LEGAL"></div>
      </div>
      <div style="margin-top:13px;border:1px solid var(--border);border-radius:9px;padding:10px 12px">
        <b style="font-size:12px">Datos que se incluirán</b>
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:8px;font-size:12px">
          <label style="display:flex;gap:6px;align-items:center"><input id="cl-inc-func" style="width:auto" type="checkbox" ${w.funciones?'checked':''}> Funciones</label>
          <label style="display:flex;gap:6px;align-items:center"><input id="cl-inc-sal" style="width:auto" type="checkbox"> Salario</label>
          <label style="display:flex;gap:6px;align-items:center"><input id="cl-inc-curp" style="width:auto" type="checkbox" ${w.curp?'':'disabled'}> CURP</label>
          <label style="display:flex;gap:6px;align-items:center"><input id="cl-inc-rfc" style="width:auto" type="checkbox" ${w.rfc?'':'disabled'}> RFC personal</label>
          <label style="display:flex;gap:6px;align-items:center"><input id="cl-inc-nss" style="width:auto" type="checkbox" ${w.nss?'':'disabled'}> NSS</label>
        </div>
        <div style="font-size:11px;color:var(--mut);margin-top:7px">Por privacidad, CURP, RFC, NSS y salario se omiten salvo que la finalidad de la solicitud los requiera. En la modalidad de días y salario, el salario es obligatorio.</div>
      </div>
      <label style="display:flex;align-items:flex-start;gap:8px;margin-top:12px;padding:10px;background:var(--amber-bg);border:1px solid #ecd9a0;border-radius:8px;font-size:12px"><input id="cl-confirma" type="checkbox" style="width:auto;margin-top:2px"> <span>Confirmo que la persona trabajadora solicitó la constancia, que los datos seleccionados son necesarios para la finalidad indicada y que días/salario fueron verificados contra los registros de nómina y asistencia.</span></label>
      <details style="margin-top:12px;font-size:11.5px;color:var(--mut)"><summary style="cursor:pointer;font-weight:700;color:var(--navy)">? Cómo usar esta función</summary><div style="padding:8px 2px">Elige la modalidad, verifica el periodo y la persona facultada para firmar. La emisión genera folio y código de verificación, guarda una copia inalterable y abre la impresión; selecciona “Guardar como PDF” o imprime para firma autógrafa. Si hubo un error, corrígelo emitiendo otra constancia: el historial no se borra.</div></details>
      <div class="sect">Historial de constancias emitidas</div>
      <div id="cl-hist"><span class="spin"></span> Consultando historial…</div>
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cancelar</button>${puedeEditarTrabajador()?`<button id="cl-emitir" class="btn dark" onclick="emitirConstanciaLaboral('${id}')">📜 Emitir, guardar e imprimir</button>`:'<span class="fhint">Tu cuenta es de consulta: puedes ver y reimprimir las constancias emitidas, no emitir una nueva.</span>'}</div>`,'lg');
  cargarHistConstancias(id,obra.id);
}
function clTipoChange(){
  const dias=$('cl-tipo').value==='DIAS_SALARIO';
  $('cl-dias-box').style.display=dias?'block':'none';
  $('cl-inc-sal').checked=dias;
  $('cl-inc-sal').disabled=dias;
  if(dias&&!$('cl-hasta').value)$('cl-hasta').value=today();
}
function clCambiarPeriodicidad(id){
  const w=WORKERS.find(x=>x.id===id);if(!w)return;
  const v=clSalarioSugerido(w,$('cl-periodicidad').value);
  $('cl-salario').value=v?v.toFixed(2):'';
}
async function cargarHistConstancias(tid,obraId){
  const box=$('cl-hist');if(!box)return;
  const {data,error}=await sb.from('constancias_laborales').select('id,folio,tipo_constancia,fecha_expedicion,destinatario,firmante_nombre,emitida_por_email,emitida_en,codigo_verificacion').eq('trabajador_id',tid).eq('obra_id',obraId).order('emitida_en',{ascending:false}).limit(50);
  if(!box)return;
  if(error){box.innerHTML=`<div style="color:var(--red);font-size:12px">${esc(clError(error))}</div>`;return;}
  box.innerHTML=(data||[]).length?`<div style="border:1px solid var(--border);border-radius:8px;max-height:210px;overflow:auto">${data.map(x=>`<div class="kv"><b>${esc(x.folio)}<br><span style="font-size:10px;color:var(--mut)">${fmtD(x.fecha_expedicion)} · ${x.tipo_constancia==='DIAS_SALARIO'?'DÍAS Y SALARIO':'SERVICIOS'}</span></b><span>${esc(x.destinatario)}<br><button class="btn" style="padding:2px 9px;font-size:10.5px;margin-top:4px" onclick="reimprimirConstanciaLaboral('${x.id}')">🖨 Reimprimir copia exacta</button></span></div>`).join('')}</div>`:'<div style="font-size:12px;color:var(--mut)">Aún no se han emitido constancias para esta persona.</div>';
}
async function emitirConstanciaLaboral(id){
  const w=WORKERS.find(x=>x.id===id);if(!w)return;
  const obra=OBRAS.find(o=>o.id===w.obra_id)||OBRA;
  const codigo=empresaDeTrabajador(w),e=datosPatron(codigo);
  const tipo=$('cl-tipo').value,dest=$('cl-dest').value.trim().toUpperCase(),lugar=$('cl-lugar').value.trim().toUpperCase(),fecha=$('cl-fecha').value;
  const desde=$('cl-desde').value,hasta=$('cl-hasta').value||null,proposito=$('cl-proposito').value.trim();
  const firmante=$('cl-firmante').value.trim().toUpperCase(),cargo=$('cl-cargo').value.trim().toUpperCase();
  const incSal=$('cl-inc-sal').checked,incCurp=$('cl-inc-curp').checked,incRfc=$('cl-inc-rfc').checked,incNss=$('cl-inc-nss').checked,incFunc=$('cl-inc-func').checked;
  const salario=incSal?Number($('cl-salario').value):null,periodicidad=incSal?$('cl-periodicidad').value:null;
  const dias=tipo==='DIAS_SALARIO'?Number($('cl-dias').value):null;
  if(!e.razon||!e.rfc){toast(avisoPatron(codigo,['razon','rfc'],e),'err');return;}
  if(!dest||!lugar||!fecha||!desde){toast('Completa destinatario, lugar, fecha y periodo inicial.','err');return;}
  if(fecha>today()){toast('La fecha de expedición no puede ser futura.','err');return;}
  if(hasta&&hasta<desde){toast('El fin del periodo no puede ser anterior al inicio.','err');return;}
  if(tipo==='DIAS_SALARIO'&&(!hasta||!Number.isInteger(dias)||dias<0)){toast('Captura el fin del periodo y los días efectivamente trabajados.','err');return;}
  if(incSal&&(!(salario>=0)||!periodicidad)){toast('Verifica el salario y su periodicidad.','err');return;}
  if(!firmante||!cargo){toast('Captura el nombre y cargo de la persona facultada para firmar.','err');return;}
  if((incCurp&&!w.curp)||(incRfc&&!w.rfc)||(incNss&&!w.nss)){toast('No puede incluirse un dato personal que no está capturado.','err');return;}
  if(!$('cl-confirma').checked){toast('Confirma la solicitud y la verificación de datos antes de emitir.','err');return;}

  const snapshot={
    version:'CONSTANCIA-LFT-2026.1',resolucion_puesto:puestoResolver(w),
    empresa:{codigo,razon:e.razon,rfc:e.rfc,domicilio:e.domicilio||'',representante:firmante,cargo,logo:codigo},
    centro:{id:obra.id,nombre:obra.nombre,ubicacion:obra.ubicacion||'',registro_patronal:rpDe(w),siroc:obra.registro_siroc||''},
    trabajador:{id:w.id,no_trab:w.no_trab,nombre:fullName(w),puesto:w.puesto||'',funciones:incFunc?(w.funciones||''):'',estatus:w.estatus,fecha_alta:w.fecha_alta||null,fecha_reingreso:w.fecha_reingreso||null,fecha_baja:w.fecha_baja||null,tipo_contrato:w.tipo_contrato||'',curp:incCurp?(w.curp||''):null,rfc:incRfc?(w.rfc||''):null,nss:incNss?(w.nss||''):null},
    documento:{tipo,destinatario:dest,proposito:proposito||null,fecha_expedicion:fecha,lugar_expedicion:lugar,periodo_desde:desde,periodo_hasta:hasta,dias_trabajados:dias,salario,periodicidad_salario:periodicidad,incluir_salario:incSal,incluir_curp:incCurp,incluir_rfc:incRfc,incluir_nss:incNss,incluir_funciones:incFunc,solicitud_confirmada:true},
    fundamento:tipo==='DIAS_SALARIO'?'Ley Federal del Trabajo, artículo 132, fracción VII':'Ley Federal del Trabajo, artículo 132, fracción VIII'
  };
  const btn=$('cl-emitir');if(btn?.disabled)return;
  const win=window.open('','_blank');
  if(!win){toast('El navegador bloqueó la ventana. Permite ventanas emergentes e inténtalo de nuevo.','err');return;}
  win.document.write('<!doctype html><html><body style="font-family:Arial;padding:40px">Preparando constancia y folio seguro…</body></html>');win.document.close();
  const fila={obra_id:obra.id,trabajador_id:w.id,empresa_codigo:codigo,tipo_constancia:tipo,destinatario:dest,proposito:proposito||null,fecha_expedicion:fecha,lugar_expedicion:lugar,periodo_desde:desde,periodo_hasta:hasta,dias_trabajados:dias,salario,periodicidad_salario:periodicidad,incluir_salario:incSal,incluir_curp:incCurp,incluir_rfc:incRfc,incluir_nss:incNss,incluir_funciones:incFunc,firmante_nombre:firmante,firmante_cargo:cargo,snapshot,emitida_por:USER.id,emitida_por_email:USER.email||''};
  const op=CL_OP,ignorar=['emitida_por_email'];let lista=false;
  await unaVez(btn,async()=>{
    markWrite();
    let r=null;
    if(op.enviados.length){
      /* Un intento anterior quedó sin respuesta y una constancia emitida no se modifica: si aquél sí se emitió con otros datos,
         se dice su folio y la de ahora se emite aparte, sólo si se vuelve a pedir. */
      const l=await sb.from('constancias_laborales').select('*').eq('id',op.id).maybeSingle();
      if(l.error)r={error:{message:avisoDudoso('el registro de la constancia')}};
      else if(l.data&&mismoDato(l.data,fila,ignorar))r={data:[l.data]};
      else if(l.data){
        CL_OP=nuevaOperacion();cargarHistConstancias(id,obra.id);
        toast(`Tu intento anterior sí se emitió, con el folio ${l.data.folio} y los datos de antes: está en el historial, abajo. Si necesitas otra con los datos de ahora, vuelve a pulsar «Emitir, guardar e imprimir».`,'err');return;
      }
    }
    r=r||await guardarNuevo('constancias_laborales',fila,op,{que:'el registro de la constancia',ignorar});
    if(r.error){toast(clError(r.error),'err');return;}
    const data=r.data[0];lista=true;
    win.document.open();win.document.write(constanciaLaboralHTML(data));win.document.close();
    await ctrlAuditar('CONSTANCIAS_LABORALES','EMITIR',{folio:data.folio,tipo:data.tipo_constancia,trabajador_id:w.id,empresa:codigo},'CONSTANCIA',data.id);
    if(btn.isConnected!==false)closeModal();toast('Constancia '+data.folio+' emitida y guardada sin posibilidad de alteración.','ok');
  });
  if(!lista)win.close();
}
async function reimprimirConstanciaLaboral(id){
  const win=window.open('','_blank');
  if(!win){toast('Permite ventanas emergentes para reimprimir.','err');return;}
  win.document.write('<!doctype html><html><body style="font-family:Arial;padding:40px">Recuperando copia exacta…</body></html>');win.document.close();
  const {data,error}=await sb.from('constancias_laborales').select('*').eq('id',id).eq('obra_id',OBRA.id).maybeSingle();
  if(error||!data){win.close();toast(error?clError(error):'No se encontró la constancia.','err');return;}
  win.document.open();win.document.write(constanciaLaboralHTML(data));win.document.close();
  ctrlAuditar('CONSTANCIAS_LABORALES','REIMPRIMIR',{folio:data.folio},'CONSTANCIA',data.id);
}
function constanciaLaboralHTML(reg){
  const s=reg.snapshot||{},e=s.empresa||{},c=s.centro||{},w=s.trabajador||{},d=s.documento||{};
  const codigo=e.codigo||reg.empresa_codigo||'PLATINUM',logo=logoEmpresa(codigo);
  const tipo=reg.tipo_constancia||d.tipo||'SERVICIOS',dias=reg.dias_trabajados??d.dias_trabajados;
  const salario=reg.salario??d.salario,periodicidad=reg.periodicidad_salario||d.periodicidad_salario;
  const vigente=!d.periodo_hasta&&String(w.estatus||'').toUpperCase()!=='BAJA';
  const ids=[d.incluir_curp&&w.curp?`CURP <b>${esc(w.curp)}</b>`:'',d.incluir_rfc&&w.rfc?`RFC <b>${esc(w.rfc)}</b>`:'',d.incluir_nss&&w.nss?`NSS <b>${esc(w.nss)}</b>`:''].filter(Boolean).join(' · ');
  const periodo=vigente?`desde el <b>${clFechaLarga(d.periodo_desde)}</b> y mantiene una relación laboral vigente a la fecha de expedición`:`del <b>${clFechaLarga(d.periodo_desde)}</b> al <b>${clFechaLarga(d.periodo_hasta)}</b>`;
  const detalle=tipo==='DIAS_SALARIO'
    ?`Durante el periodo comprendido del <b>${clFechaLarga(d.periodo_desde)}</b> al <b>${clFechaLarga(d.periodo_hasta)}</b>, constan <b>${esc(dias)} día(s) efectivamente trabajado(s)</b> y un salario <b>${esc(String(periodicidad||'').toLowerCase())} de $${money(salario)} M.N.</b>, según los registros de nómina y asistencia de la empresa.`
    :`La persona trabajadora presta${vigente?'':'ó'} sus servicios ${periodo}, desempeñando el puesto de <b>${esc(s.resolucion_puesto?.descripcion||w.puesto||'NO ESPECIFICADO')}</b> en el centro de trabajo <b>${esc(c.nombre||'')}</b>${c.ubicacion?', ubicado en '+esc(c.ubicacion):''}.`;
  const salarioExtra=tipo==='SERVICIOS'&&d.incluir_salario?`<p>Percibe un salario <b>${esc(String(periodicidad||'').toLowerCase())} de $${money(salario)} M.N.</b>.</p>`:'';
  const funciones=d.incluir_funciones&&w.funciones?`<p>Las funciones registradas para el puesto son: ${esc(w.funciones)}.</p>`:'';
  const finalidad=d.proposito?` para <b>${esc(d.proposito)}</b>`:' para los fines legales y administrativos que a su interés convengan';
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(reg.folio)} · ${esc(w.nombre||'Constancia laboral')}</title><style>
  @page{size:A4;margin:12mm 16mm 13mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#172033;font-size:9.5pt;line-height:1.34;margin:0;background:#fff}.page{max-width:178mm;margin:0 auto;position:relative}.head{display:flex;align-items:center;justify-content:space-between;gap:8mm;border-bottom:2px solid #193659;padding-bottom:3mm;margin-bottom:4mm}.head img{width:34mm;height:15mm;object-fit:contain}.empresa{text-align:right;font-size:8pt;line-height:1.25}.empresa b{font-size:9pt;color:#193659}.meta{display:flex;justify-content:space-between;gap:8mm;font-size:7.9pt;color:#5f6d80;margin-bottom:4mm}.folio{font-weight:700;color:#193659}h1{text-align:center;font-size:13pt;letter-spacing:.7px;margin:0 0 5mm;color:#193659}.dest{font-weight:700;margin-bottom:4mm}p{text-align:justify;margin:0 0 3mm}.firma{text-align:center;width:85mm;margin:13mm auto 0;border-top:1px solid #172033;padding-top:2mm;font-size:8.9pt;break-inside:avoid;page-break-inside:avoid}.firma b{font-size:9.4pt}.pie{border-top:1px solid #ccd5e1;margin-top:7mm;padding-top:2mm;font-size:7.1pt;line-height:1.25;color:#657387;display:grid;grid-template-columns:1fr auto;gap:4mm;break-inside:avoid;page-break-inside:avoid}.codigo{font-family:Consolas,monospace;font-weight:700;letter-spacing:.5px;color:#193659}.no-print{position:fixed;right:12px;top:12px}@media print{.no-print{display:none}}@media screen{body{padding:12mm}.page{box-shadow:0 2px 18px #bbc3ce;padding:15mm;max-width:210mm;min-height:270mm}}
  </style></head><body><button class="no-print" onclick="window.print()">Imprimir / Guardar PDF</button><main class="page">
  <header class="head"><img src="${logo}" alt="${esc(codigo)}"><div class="empresa"><b>${esc(e.razon||'')}</b><br>RFC ${esc(e.rfc||'')}<br>${esc(e.domicilio||'')}</div></header>
  <div class="meta"><span><span class="folio">Folio: ${esc(reg.folio||'')}</span><br>Fecha de emisión: ${clFechaLarga(reg.fecha_expedicion||d.fecha_expedicion)}</span><span style="text-align:right">${esc(reg.lugar_expedicion||d.lugar_expedicion||'')}<br>Código: <span class="codigo">${esc(reg.codigo_verificacion||'')}</span></span></div>
  <h1>${tipo==='DIAS_SALARIO'?'CONSTANCIA DE DÍAS TRABAJADOS Y SALARIO':'CONSTANCIA LABORAL'}</h1>
  <p class="dest">${esc(reg.destinatario||d.destinatario||'A QUIEN CORRESPONDA')}:</p>
  <p>Por medio de la presente, <b>${esc(e.razon||'')}</b>, con Registro Federal de Contribuyentes <b>${esc(e.rfc||'')}</b>, hace constar que <b>${esc(w.nombre||'')}</b>${w.no_trab!=null?', número de trabajador <b>'+esc(w.no_trab)+'</b>':''}${ids?', identificado(a) con '+ids:''}, se encuentra registrado(a) en sus archivos laborales.</p>
  <p>${detalle}</p>${salarioExtra}${funciones}
  <p>La presente se expide a solicitud de la persona trabajadora${finalidad}, con fundamento en la <b>${esc(s.fundamento||'Ley Federal del Trabajo, artículo 132')}</b>.</p>
  <p>Se extiende la presente en ${esc(reg.lugar_expedicion||d.lugar_expedicion||'')}, a ${clFechaLarga(reg.fecha_expedicion||d.fecha_expedicion)}.</p>
  <div class="firma"><b>${esc(reg.firmante_nombre||e.representante||'')}</b><br>${esc(reg.firmante_cargo||e.cargo||'')}<br>${esc(e.razon||'')}<br><span style="font-size:8pt;color:#657387">Firma de la persona facultada y, en su caso, sello</span></div>
  <footer class="pie"><span>Constancia patronal. El folio y código permiten verificar su integridad en el registro interno de la empresa; no sustituye documentos expedidos por una autoridad laboral.</span><span class="codigo">${esc(reg.folio||'')} · ${esc(reg.codigo_verificacion||'')}</span></footer>
  </main><script>window.onload=()=>setTimeout(()=>window.print(),450)<\/script></body></html>`;
}

/* ---------- CONTRATO INDIVIDUAL DE TRABAJO (LFT) ---------- */
function datosEmpresaContrato(codigo, base=CFGEMP['empresa_'+codigo]||{}){
  const contrato=base.contrato||CFGEMP['contrato_empresa_'+codigo]||{};
  return {base,contrato,empresa:{...base,...contrato}};
}
/* Datos patronales que imprime el contrato: los propios del contrato y, si no hay, los generales de la misma empresa. */
const CONTRATO_PATRON=['razon','rfc','domicilio','representante','repCargo','instrumento','volumen','escritura_fecha','notario','notaria_num','notaria_ciudad','rppc','folio_mercantil','inscripcion_fecha'];
function patronContrato(codigo,cfg){
  const {base,contrato}=datosEmpresaContrato(codigo,cfg),emp={...base,...contrato};
  for(const k of ['razon','rfc','domicilio','representante','repCargo']){const propio=String(contrato[k]??'').trim(),general=String(base[k]??'').trim();emp[k]=propio||(k==='repCargo'?general:general.toUpperCase());}
  const claves=[...CONTRATO_PATRON,...(contrato.poder_instrumento?Object.keys(PATRON_DATOS).filter(k=>k.startsWith('poder_')):[])];
  return {emp,contrato,claves};
}
function camposContratoTrabajador(w={},obra=OBRA){
  if((obra?.empresa_codigo||w.empresa_codigo)==='PLATINUM'){
    // Se conserva el término firmado de la ficha; las altas y los reingresos toman el configurado en Sistema → Contratos PLATINUM.
    const {contrato}=datosEmpresaContrato('PLATINUM'),firmado=String(w.fecha_fin_contrato||'');
    return {tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:firmado&&firmado>=(w.fecha_reingreso||w.fecha_alta||'')?firmado:contrato.fecha_fin_contrato||''};
  }
  return {tipo_contrato:w.tipo_contrato||(obra?.tipo==='OFICINA'?'TIEMPO INDETERMINADO':'OBRA DETERMINADA'),fecha_fin_contrato:w.fecha_fin_contrato||''};
}
function condicionesContrato(codigo,w,datos={},contrato={}){
  const platinum=codigo==='PLATINUM';
  const tipo=platinum?'TIEMPO DETERMINADO':(datos.tipo||w.tipo_contrato||'OBRA DETERMINADA');
  const ingreso=w.fecha_reingreso||w.fecha_alta||'',firmado=String(w.fecha_fin_contrato||'');
  const fin=platinum?(firmado&&firmado>=ingreso?firmado:contrato.fecha_fin_contrato||''):(datos.fin??firmado);
  const fecha=datos.fecha||ingreso||today(),dmy=f=>f.split('-').reverse().join('/'),quien=[w.no_trab!=null?'#'+w.no_trab:'',fullName(w)].filter(Boolean).join(' ');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||!Number.isFinite(new Date(fecha+'T12:00').getTime()))throw Error('Verifica la fecha de inicio contractual.');
  if(tipo==='TIEMPO DETERMINADO'&&!fin)throw Error(quien+': falta la fecha de término del contrato. '+(platinum?'El administrador la captura en Sistema → Contratos PLATINUM.':'Captúrala en su ficha.'));
  if(tipo==='TIEMPO DETERMINADO'&&fecha>fin)throw Error(quien+': el inicio del contrato ('+dmy(fecha)+') es posterior al término '+dmy(fin)+'. '+(platinum?'El administrador actualiza la fecha o renueva el contrato en Sistema → Contratos PLATINUM.':'Corrige las fechas antes de generar el contrato.'));
  return {tipo,fecha,fin,platinum};
}
function openContrato(id){
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  const empDefault=empresaDeTrabajador(w);
  const {emp:e,contrato,claves}=patronContrato(empDefault);
  let c;try{c=condicionesContrato(empDefault,w,{},contrato);}catch(e){toast(e.message,'err');return;}
  const falta='<b style="color:var(--red)">Sin capturar</b>',editar=typeof ES_ADMIN!=='undefined'&&ES_ADMIN;
  modal(`
    <div class="m-head"><h2>📄 Contrato individual · ${esc(fullName(w))}</h2><span class="badge ${esc(empDefault)}">${esc(empDefault)}</span><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">${avisoPatronModal(empDefault,claves,e)}
      <div id="ct-patron" style="border:1px solid var(--border);border-radius:10px;padding:10px 14px;margin-bottom:14px;background:var(--blue-bg)">
        <b>Empresa (patrón)</b>
        <div class="kv"><b>Razón social</b><span>${e.razon?esc(e.razon):falta}</span></div>
        <div class="kv"><b>RFC</b><span>${e.rfc?esc(e.rfc):falta}</span></div>
        <div class="kv"><b>Domicilio</b><span>${e.domicilio?esc(e.domicilio):falta}</span></div>
        <div class="kv"><b>Firma por la empresa</b><span>${e.representante?esc(e.representante):falta}${e.repCargo?' · '+esc(e.repCargo):''}</span></div>
        <div class="fhint" style="margin-top:6px">Son los datos de la empresa del centro. Imprimir no los cambia. ${editar?`<button type="button" class="btn" style="padding:3px 10px;font-size:11.5px" onclick="openDatosEmpresa('${esc(empDefault)}')">Editar datos de la empresa</button>`:'Si hay un error, el administrador lo corrige en Sistema → Datos de la empresa.'}</div>
      </div>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="c2" style="grid-column:span 2"><label>Tipo de contrato</label><select id="ct-tipo" ${c.platinum?'disabled':''}>${['TIEMPO INDETERMINADO','TIEMPO DETERMINADO','OBRA DETERMINADA','PERIODO A PRUEBA'].map(t=>`<option ${c.tipo===t?'selected':''}>${t}</option>`).join('')}</select></div>
        <div><label>Fecha del contrato</label><input id="ct-fecha" type="date" value="${c.fecha}"></div>
        <div><label>Fin (solo tiempo determinado)</label><input id="ct-fin" type="date" value="${c.fin}" ${c.platinum?'readonly':''}></div>
      </div>
      <p style="margin-top:12px;font-size:12px;color:var(--mut)">${c.platinum||!puedeEditarTrabajador()?'Generar el contrato no cambia la ficha.':'El tipo de contrato y la fecha de fin también quedan en la ficha del trabajador.'} Revisa el documento antes de firmarlo.</p>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark" id="ct-generar" onclick="generarContrato('${id}')">🖨 Generar e imprimir</button>
    </div>`,'md');
}
async function generarContrato(id,opciones={}){
  const soloLectura=opciones.soloLectura===true||SOLO_CONTRATOS||!puedeEditarTrabajador();
  const valor=k=>String(opciones.datos?opciones.datos[k]??'':$('ct-'+k)?.value??'');
  const w=opciones.trabajador||WORKERS.find(x=>x.id===id),obraContrato=opciones.obra||OBRA;
  if(!w){toast('No se encontró al trabajador (recarga la página).','err');return;}
  // La empresa es la del centro del trabajador: no se elige ni se escribe en la ventana, y generar el contrato no guarda sus datos.
  const empKey=opciones.datos?.emp||empresaDeTrabajador(w);
  const {emp,contrato,claves}=patronContrato(empKey,opciones.empresa);
  let condiciones;try{condiciones=condicionesContrato(empKey,w,{tipo:valor('tipo'),fecha:valor('fecha'),fin:opciones.datos?valor('fin')||undefined:valor('fin')},contrato);}catch(e){if(opciones.devolverHTML)throw e;toast(e.message,'err');return;}
  // El periodo a prueba es parte de un contrato por tiempo indeterminado: la ficha no lo maneja como tipo aparte.
  const {tipo,fecha,fin}=condiciones,tipoFicha=tipo==='PERIODO A PRUEBA'?'TIEMPO INDETERMINADO':tipo;
  const guardaFicha=!soloLectura&&empKey!=='PLATINUM'&&(tipoFicha!==(w.tipo_contrato||'')||(fin||'')!==(w.fecha_fin_contrato||''));
  const F=v=>v&&String(v).trim()?esc(String(v).trim()):'<span style="background:#fff3b0">____________</span>';
  const fmtL=d=>{if(!d)return '____';const x=new Date(d+'T12:00');return `${x.getDate()} de ${MES[x.getMonth()].toLowerCase()} de ${x.getFullYear()}`;};
  const tipoTit = tipo==='PERIODO A PRUEBA' ? 'TIEMPO INDETERMINADO (PERIODO A PRUEBA)' : tipo;
  const edad=(function(){if(!w.fecha_nacimiento)return null;const b=new Date(w.fecha_nacimiento+'T12:00'),n=new Date();let a=n.getFullYear()-b.getFullYear();if(n.getMonth()<b.getMonth()||(n.getMonth()===b.getMonth()&&n.getDate()<b.getDate()))a--;return a>=0?a:null;})();
  const pago=w.periodo_pago==='QUINCENAL'?'quincenal':(w.periodo_pago==='MENSUAL'?'mensual':'semanal');
  const BL=v=>(v!=null&&String(v).trim())?esc(String(v).trim()):'<span class="bl">________________</span>';
  const sdNum=Number(w.sd)||0;
  const sdLetra=(typeof numLetras==='function'&&sdNum)?numLetras(sdNum):'';
  const L={rep:emp.representante,cargo:emp.repCargo,rfc:emp.rfc,dom:emp.domicilio,
    instrumento:emp.instrumento,volumen:emp.volumen,esc_fecha:emp.escritura_fecha,notario:emp.notario,
    notaria:emp.notaria_num,ciudad:emp.notaria_ciudad,rppc:emp.rppc,folio:emp.folio_mercantil,inscr:emp.inscripcion_fecha};
  const poderEnConstitutiva=contrato.representante?contrato.poder_en_constitutiva===true:true;
  const poderSeparado=empKey==='PLATINUM'&&contrato.poder_instrumento;
  const parrafoPoder=poderSeparado?`<p>Las facultades de <b>${BL(L.rep)}</b>, como <b>${BL(L.cargo)}</b>, constan en el Instrumento N&uacute;mero <b>${BL(contrato.poder_instrumento)}</b>, Volumen N&uacute;mero ${BL(contrato.poder_volumen)}, de fecha ${BL(contrato.poder_fecha)}, ante la fe del notario titular Lic. ${BL(contrato.poder_notario)}, Notario P&uacute;blico N&uacute;mero ${BL(contrato.poder_notaria_num)}, de ${BL(contrato.poder_notaria_ciudad)}; inscrito en el Registro P&uacute;blico de la Propiedad de ${BL(contrato.poder_rppc)}, bajo el folio mercantil ${BL(contrato.poder_folio_mercantil)}. Este instrumento acredita el poder y es distinto del instrumento constitutivo antes descrito.</p>`:'';
  const referenciaPoder=poderSeparado?`, personalidad que acredita mediante el <b>instrumento ${BL(contrato.poder_instrumento)} descrito en el inciso a)</b>, cuyas facultades declara vigentes a la firma del presente contrato`:poderEnConstitutiva
    ? ', personalidad que acredita en t&eacute;rminos del Instrumento notarial de referencia en el inciso a) que precede, la cual no le ha sido modificada, ni revocada en forma alguna a la fecha de firma del presente contrato'
    : '';
  let tercera;
  if(empKey==='PLATINUM') tercera=`Este contrato se celebra por <b>TIEMPO DETERMINADO</b>, con inicio contractual el <b>${fmtL(fecha)}</b> y t&eacute;rmino el <b>${fmtL(fin)}</b>, extingui&eacute;ndose la relaci&oacute;n de trabajo al concluir la fecha del contrato firmado por "EL TRABAJADOR"`;
  else if(tipo==='TIEMPO DETERMINADO') tercera=`Este contrato se celebra por <b>tiempo determinado</b>, con vigencia del <b>${fmtL(fecha)}</b> al <b>${fmtL(fin)}</b>, conforme al art&iacute;culo 37 de la Ley Federal del Trabajo, por as&iacute; exigirlo la naturaleza del trabajo a desarrollar.`;
  else if(tipo==='OBRA DETERMINADA') tercera=`Este contrato se celebra por <b>obra determinada</b>, conforme al art&iacute;culo 36 de la Ley Federal del Trabajo; su duraci&oacute;n ser&aacute; la que exija la ejecuci&oacute;n de los trabajos de la obra denominada <b>${esc(obraContrato.nombre)}</b>${obraContrato.ubicacion?', ubicada en '+esc(obraContrato.ubicacion):''}, extingui&eacute;ndose la relaci&oacute;n de trabajo al concluir la obra o la etapa de la misma para la que fue contratado "EL TRABAJADOR".`;
  else if(tipo==='PERIODO A PRUEBA') tercera='La relaci&oacute;n de trabajo se pacta por <b>tiempo indeterminado</b> y se sujeta a un <b>periodo a prueba de treinta d&iacute;as</b>, conforme al art&iacute;culo 39-A de la Ley Federal del Trabajo, con el fin de verificar que "EL TRABAJADOR" cumple con los requisitos y conocimientos necesarios para desarrollar el trabajo. De no acreditarlos, a juicio de "EL PATR&Oacute;N" y tomando en cuenta la opini&oacute;n de la Comisi&oacute;n Mixta de Productividad, Capacitaci&oacute;n y Adiestramiento, se dar&aacute; por terminada la relaci&oacute;n de trabajo sin responsabilidad para "EL PATR&Oacute;N".';
  else tercera='Este contrato se celebra por <b>tiempo indeterminado</b>, conforme a lo se&ntilde;alado en el art&iacute;culo 35 de la Ley Federal del Trabajo.';
  // Jornada máxima semanal de la fecha de inicio (tabla por año del módulo de jornada); si el contrato alcanza otro año con máximo menor, se anota.
  const horasMax=f=>window.PLATINUM_JORNADA?window.PLATINUM_JORNADA.regla(f).ordinaria:48;let jornadaTexto=horasMax(fecha)+' horas a la semana';
  for(let a=Number(fecha.slice(0,4))+1;fin&&a<=Number(fin.slice(0,4));a++)if(horasMax(a+'-01-01')<horasMax(a-1+'-12-31'))jornadaTexto+=` y, a partir del 1 de enero de ${a}, de ${horasMax(a+'-01-01')} horas a la semana`;
  const headerHTML = empKey==='JIRE'
    ? `<div class="hdr"><img class="logo" src="${LOGO_JIRE}" alt="JIRE"></div>`
    : `<div class="hdr plat"><div class="pl1">${esc(emp.razon||'PLATINUM')}</div><div class="pl2">Grupo Platinum</div></div>`;
  const fd=new Date((fecha||today())+'T12:00');
  const fdia=fd.getDate(), fmes=MES[fd.getMonth()].toLowerCase(), fanio=fd.getFullYear();
  const html=`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Contrato ${esc(fullName(w))}</title>
  <style>
  body{font-family:'Times New Roman',serif;font-size:11.5pt;line-height:1.4;color:#000;max-width:720px;margin:0 auto;padding:0 26px;text-align:justify}
  .hdr{text-align:center;margin:8px 0 14px;padding-bottom:8px;border-bottom:2px solid #1b3a5b}
  .hdr .logo{height:64px}
  .hdr.plat .pl1{font-weight:bold;font-size:15pt;color:#1B2A4A;letter-spacing:.5px}
  .hdr.plat .pl2{font-size:10pt;color:#2E7D5B}
  h1{font-size:12.5pt;text-align:center;text-transform:uppercase;margin:6px 0 12px}
  h2{font-size:11.5pt;text-align:center;margin:14px 0 6px}
  p{margin:6px 0}.bl{letter-spacing:1px}
  .fecha{margin-top:18px}
  .firmas{display:flex;justify-content:space-between;gap:40px;margin-top:52px;text-align:center}
  .firmas div{flex:1;font-size:10.5pt}
  @media print{body{margin:0 auto}}
  </style></head><body>
  ${avisoPatronHTML(empKey,claves,emp)}${headerHTML}
  <h1>Contrato Individual de Trabajo por ${esc(tipoTit)}</h1>
  <p>CONTRATO INDIVIDUAL DE TRABAJO POR ${esc(tipoTit.toUpperCase())} QUE CELEBRAN POR UNA PARTE LA EMPRESA <b>${BL(emp.razon)}</b>, REPRESENTADA EN ESTE ACTO POR EL (LA) C. <b>${BL(L.rep)}</b> A QUIEN EN LO SUCESIVO SE LE DENOMINAR&Aacute; <b>"EL PATR&Oacute;N"</b>, Y POR LA OTRA PARTE, EL (LA) C. <b>${esc(fullName(w))}</b> A QUIEN EN LO SUCESIVO SE LE DENOMINAR&Aacute; COMO <b>"EL TRABAJADOR"</b>, Y A QUIENES EN SU CONJUNTO SE LES DENOMINAR&Aacute; <b>"LAS PARTES"</b>; QUE CONTIENE LAS CONDICIONES GENERALES DE TRABAJO BAJO LAS SIGUIENTES:</p>
  <h2>D E C L A R A C I O N E S:</h2>
  <p><b>I. DECLARA "EL PATR&Oacute;N"</b></p>
  <p><b>a)</b> Para los efectos de los art&iacute;culos 10, 11, 12, 13, 14, 16, 24 y 25 de la Ley Federal del Trabajo, que su representada denominada <b>${BL(emp.razon)}</b> est&aacute; legalmente constituida de conformidad con las leyes de la Rep&uacute;blica Mexicana, situaci&oacute;n que se corrobora en el Instrumento N&uacute;mero ${BL(L.instrumento)}, Volumen N&uacute;mero ${BL(L.volumen)}, de fecha ${BL(L.esc_fecha)}, pasado ante la fe del Licenciado ${BL(L.notario)}, Notario P&uacute;blico N&uacute;mero ${BL(L.notaria)} en la Ciudad ${BL(L.ciudad)}; el cual qued&oacute; inscrito en el Registro P&uacute;blico de la Propiedad y de Comercio de ${BL(L.rppc)}, bajo el folio mercantil ${BL(L.folio)} con fecha ${BL(L.inscr)}.</p>
  ${parrafoPoder?parrafoPoder+'\n  ':''}<p><b>b)</b> Que comparece a la celebraci&oacute;n del presente contrato en su car&aacute;cter de <b>${BL(L.cargo)}</b>${referenciaPoder}.</p>
  <p><b>c)</b> Que la empresa tiene su domicilio ubicado en ${BL(L.dom)}, y contar con Registro Federal de Contribuyentes ${BL(L.rfc)}.</p>
  <p><b>II. DECLARA "EL TRABAJADOR"</b></p>
  <p><b>a)</b> Para los efectos de los art&iacute;culos 8, 24 y 25 de la Ley Federal del Trabajo, "EL TRABAJADOR" declara llamarse <b>${esc(fullName(w))}</b>, sexo ${BL(w.genero)}, escolaridad ${BL(w.escolaridad)}, nacido en ${BL(w.edo_nacimiento)} que cuenta con ${edad!=null?edad:'<span class="bl">____</span>'} a&ntilde;os de edad, de nacionalidad ${BL(w.nacionalidad||'MEXICANA')} estado civil ${BL(w.estado_civil)}, con n&uacute;mero de seguridad social ${BL(w.nss)}.</p>
  <p><b>b)</b> Que cuenta con Clave &Uacute;nica de Registro de Poblaci&oacute;n <b>${BL(w.curp)}</b>.</p>
  <p><b>c)</b> Que se encuentra debidamente inscrito ante el Registro Federal de Contribuyentes con clave ${BL(w.rfc)}.</p>
  <p><b>d)</b> Que su domicilio se encuentra en ${BL(w.direccion)}${w.cp?', C.P. '+esc(w.cp):''}.</p>
  <p><b>III. Declaran "LAS PARTES"</b></p>
  <p><b>a)</b> Que es su voluntad celebrar el presente contrato individual de trabajo y estar de acuerdo con lo aqu&iacute; expresamente pactado quedando insubsistente cualquier acuerdo verbal que se haya dado entre ellos. Asimismo, est&aacute;n de acuerdo en sujetar el presente contrato al tenor de las siguientes:</p>
  <h2>C L &Aacute; U S U L A S:</h2>
  <p><b>PRIMERA. -</b> "EL TRABAJADOR" se obliga a prestar sus servicios personales a "EL PATR&Oacute;N", subordin&aacute;ndose jur&iacute;dicamente para ocupar el puesto de <b>${BL(puestoNombre(w))}</b>, conviniendo que este trabajo deber&aacute; ejecutarlo con cuidado, esmero, eficiencia y en la forma, tiempo y lugar convenido, por lo que queda expresamente pactado que acatar&aacute; en el desempe&ntilde;o de su trabajo todas las disposiciones del Reglamento Interior de Trabajo, todas las &oacute;rdenes, circulares y disposiciones que dicte "EL PATR&Oacute;N" y todos los ordenamientos legales que le sean aplicables, sobremanera lo se&ntilde;alado por el art&iacute;culo 27 de la Ley Federal del Trabajo, adem&aacute;s las actividades que ejecutar&aacute; son las de ${BL(w.funciones)}, se&ntilde;al&aacute;ndose de manera enunciativa y no limitativa.</p>
  <p>"EL TRABAJADOR" realizar&aacute; sus servicios personales bajo la direcci&oacute;n, dependencia y subordinaci&oacute;n de "EL PATR&Oacute;N" as&iacute; como de las personas que se encuentren bajo la direcci&oacute;n y subordinaci&oacute;n de &eacute;ste y que tengan facultades de mando en el centro de trabajo ejecutando todas las labores inherentes al puesto mencionado, todas aquellas que se le relacionen directa e indirectamente de acuerdo con el uso y la costumbre y/o aquellas actividades que se relacionen con otros puestos similares al suyo y las relativas a la ley, respetando los sistemas de trabajo y pol&iacute;ticas de "EL PATR&Oacute;N".</p>
  <p><b>SEGUNDA. -</b> "EL TRABAJADOR" deber&aacute; ejecutar su trabajo en el lugar donde "EL PATR&Oacute;N" ordene desempe&ntilde;ar las actividades. "EL TRABAJADOR" se obliga a desempe&ntilde;ar dentro de su jornada de trabajo, s&oacute;lo las actividades que correspondan con su puesto y dem&aacute;s relacionadas con el mismo, las cuales &uacute;nicamente ser&aacute;n asignadas por "EL PATR&Oacute;N".</p>
  <p><b>TERCERA. -</b> ${tercera}</p>
  <p><b>CUARTA. -</b> Por los servicios contratados, "EL PATR&Oacute;N" pagar&aacute; a "EL TRABAJADOR" un salario diario de <b>$${money(sdNum)}${sdLetra?' ('+esc(sdLetra)+')':' M.N.'}</b>; el cual, en ninguna circunstancia ser&aacute; inferior al salario m&iacute;nimo establecido para el &aacute;rea geogr&aacute;fica en donde "EL TRABAJADOR" preste sus servicios. Al salario convenido se aplicar&aacute; la parte proporcional correspondiente al descanso semanal conforme a lo dispuesto en el art&iacute;culo 69 de la Ley Federal del Trabajo. El salario se fijar&aacute; de manera <b>${pago}</b>, en moneda de curso legal y podr&aacute; efectuarse en efectivo, dep&oacute;sito en cuenta bancaria, tarjeta de d&eacute;bito, transferencias o cualquier otro medio electr&oacute;nico. Al efecto, "EL TRABAJADOR" a la firma del presente contrato, autoriza a "EL PATR&Oacute;N" para que este le efect&uacute;e el pago en las modalidades antes se&ntilde;aladas.</p>
  <p>"EL TRABAJADOR" expresa su conformidad y autoriza a "EL PATR&Oacute;N" para que deduzca de su salario, los impuestos que resulten a su cargo, las cuotas obreras al Instituto Mexicano del Seguro Social, as&iacute; como cualquier otra cantidad a cuyo pago pudiera estar obligado "EL TRABAJADOR" y en especial aqu&eacute;llas a que se refiere el art&iacute;culo 110 de la Ley Federal del Trabajo.</p>
  <p><b>QUINTA. -</b> "LAS PARTES" acuerdan que en atenci&oacute;n a la tendencia digital y el fomento del cuidado al medio ambiente; de conformidad con lo establecido en el art&iacute;culo 101 de la Ley Federal del Trabajo, "EL PATR&Oacute;N" se obliga a la entrega de los recibos de n&oacute;mina de "EL TRABAJADOR" al correo electr&oacute;nico <b>${BL(w.correo)}</b>, en los cuales se podr&aacute; apreciar la informaci&oacute;n detallada de los conceptos y deducciones de pago, convini&eacute;ndose en que la recepci&oacute;n del recibo v&iacute;a correo electr&oacute;nico implicar&aacute; el finiquito total de las obligaciones de "EL PATR&Oacute;N" por el periodo correspondiente.</p>
  <p>No obstante, previa solicitud por escrito, "EL TRABAJADOR" podr&aacute; requerir de forma impresa el recibo de n&oacute;mina a "EL PATR&Oacute;N", quedando obligado a firmar estas constancias de pago.</p>
  <p><b>SEXTA. -</b> La duraci&oacute;n de la jornada ser&aacute; de ${jornadaTexto}, repartidas conforme a las necesidades de "EL PATR&Oacute;N" en t&eacute;rminos del art&iacute;culo 59 de la Ley Federal del Trabajo. Dicha jornada de trabajo podr&aacute; ajustarla "EL PATR&Oacute;N" de acuerdo con la carga de trabajo dentro de los m&aacute;ximos permitidos por la ley, notific&aacute;ndole a "EL TRABAJADOR" con debida anticipaci&oacute;n, quien manifiesta su entera conformidad para ello. "EL PATR&Oacute;N" queda en libertad de adecuar los sistemas de trabajo, horarios y la organizaci&oacute;n de las labores; "EL TRABAJADOR" est&aacute; obligado a obedecer cualquier orden relacionada con los nuevos sistemas de trabajo u organizaci&oacute;n y acudir a los eventos extraordinarios requeridos por "EL PATR&Oacute;N".</p>
  <p><b>S&Eacute;PTIMA. -</b> Cuando por circunstancias extraordinarias se aumente la jornada de trabajo, los servicios prestados durante el tiempo excedente se considerar&aacute;n como extraordinarios y se pagar&aacute;n a raz&oacute;n de ciento por ciento m&aacute;s del salario establecido para las horas de trabajo normal. Queda prohibido a "EL TRABAJADOR" que labore tiempo extra, a menos que reciba solicitud para ello de forma expresa y por escrito de "EL PATR&Oacute;N" o de sus representantes. Tales servicios nunca podr&aacute;n exceder de tres horas diarias ni de tres veces en una semana.</p>
  <p>En caso de que "EL TRABAJADOR" manifieste su aceptaci&oacute;n por escrito a "EL PATR&Oacute;N" de la solicitud de tiempo extraordinario, es precisamente "EL TRABAJADOR" quien se obliga a conservar dichas constancias, sin cuyo requisito no deber&aacute; prestar sus servicios en jornada extraordinaria, por lo que se obliga a exhibirlas para el cobro del tiempo extraordinario correspondiente.</p>
  <p><b>OCTAVA. -</b> "EL TRABAJADOR" est&aacute; obligado a registrar su asistencia en la forma y t&eacute;rminos que establezca "EL PATR&Oacute;N", a la entrada y salida de sus labores, por lo que el incumplimiento de esta condici&oacute;n conducir&aacute; a considerarse como falta injustificada a sus labores, para todos los efectos legales.</p>
  <p><b>NOVENA. -</b> Por cada seis d&iacute;as de trabajo, tendr&aacute; "EL TRABAJADOR" derecho a un d&iacute;a de descanso semanal con goce del pago de salario &iacute;ntegro, convini&eacute;ndose en que dicho descanso lo disfrutar&aacute; seg&uacute;n las condiciones de trabajo y el centro de servicios o lugar de trabajo, por lo que dicho d&iacute;a de descanso podr&aacute; ser rotativo. Tambi&eacute;n disfrutar&aacute; de descanso con pago de salario &iacute;ntegro, los d&iacute;as se&ntilde;alados en el art&iacute;culo 74 de la Ley Federal del Trabajo. Se proh&iacute;be expresamente a "EL TRABAJADOR" que labore los d&iacute;as festivos o de descanso obligatorio, salvo solicitud expresa y por escrito de "EL PATR&Oacute;N" y aceptaci&oacute;n por escrito de "EL TRABAJADOR".</p>
  <p><b>D&Eacute;CIMA. -</b> "EL TRABAJADOR" despu&eacute;s de un a&ntilde;o de servicios continuos disfrutar&aacute; de un periodo anual de vacaciones pagadas, en t&eacute;rminos de la Ley Federal del Trabajo, mismas que aumentar&aacute;n peri&oacute;dicamente seg&uacute;n lo marque la misma Ley. Asimismo, se le cubrir&aacute; la prima vacacional conforme a lo dispuesto en la Ley Federal del Trabajo. Las vacaciones no podr&aacute;n compensarse con una remuneraci&oacute;n. Si la relaci&oacute;n de trabajo termina antes de que se cumpla el a&ntilde;o de servicios, "EL TRABAJADOR" tendr&aacute; derecho a una remuneraci&oacute;n proporcional por concepto de vacaciones al tiempo de servicios prestados.</p>
  <p><b>D&Eacute;CIMA PRIMERA. -</b> "EL TRABAJADOR" percibir&aacute; un aguinaldo anual, que deber&aacute; pag&aacute;rsele antes del d&iacute;a 20 de diciembre, equivalente a 15 d&iacute;as de salario, de acuerdo con lo establecido por el art&iacute;culo 87 de la Ley Federal del Trabajo. Cuando "EL TRABAJADOR" no haya cumplido el a&ntilde;o de servicios, tendr&aacute; derecho a que se le pague en proporci&oacute;n al tiempo trabajado, conforme al art&iacute;culo citado.</p>
  <p><b>D&Eacute;CIMA SEGUNDA. -</b> "EL TRABAJADOR" conviene en someterse a los reconocimientos m&eacute;dicos que peri&oacute;dicamente ordene "EL PATR&Oacute;N" en los t&eacute;rminos del art&iacute;culo 134 fracci&oacute;n X de la Ley Federal del Trabajo; en la inteligencia de que el m&eacute;dico que los practique ser&aacute; designado y retribuido por "EL PATR&Oacute;N".</p>
  <p><b>D&Eacute;CIMA TERCERA. -</b> "EL TRABAJADOR" ser&aacute; capacitado y adiestrado en los t&eacute;rminos de los planes y programas que establezca "EL PATR&Oacute;N" conforme a lo dispuesto a la Ley, por lo que "EL TRABAJADOR" se compromete a participar en todos y cada uno de los programas de capacitaci&oacute;n y adiestramiento a que se refiere la fracci&oacute;n XV del art&iacute;culo 132 de la Ley Federal del Trabajo.</p>
  <p><b>D&Eacute;CIMA CUARTA. -</b> "EL PATR&Oacute;N" podr&aacute; implementar el otorgamiento de beneficios adicionales en favor de "EL TRABAJADOR", con la finalidad de coadyuvar para la satisfacci&oacute;n de las necesidades presentes o futuras, tendientes a su superaci&oacute;n f&iacute;sica, social, econ&oacute;mica o cultural, que les permitan el mejoramiento en su calidad de vida y la de sus beneficiarios.</p>
  <p><b>D&Eacute;CIMA QUINTA. -</b> "EL TRABAJADOR", en t&eacute;rminos del art&iacute;culo 25 fracci&oacute;n X y del diverso 501 de la Ley Federal del Trabajo, designa como beneficiario(s) a <b>${BL(w.beneficiario)}</b> quien(es) se favorecer&aacute;(n) del pago de los salarios, prestaciones devengadas y no cobradas o las que se generen en el caso de fallecimiento o desaparici&oacute;n derivada de un acto delincuencial de "EL TRABAJADOR". Cualquier modificaci&oacute;n respecto a la designaci&oacute;n de beneficiarios s&oacute;lo podr&aacute; efectuarla "EL TRABAJADOR", haci&eacute;ndolo del conocimiento de "EL PATR&Oacute;N".</p>
  <p><b>D&Eacute;CIMA SEXTA. -</b> "EL TRABAJADOR" se obliga a guardar discreci&oacute;n y estricta confidencialidad de la informaci&oacute;n, datos o documentos confidenciales y reservados de "EL PATR&Oacute;N". En caso de que "EL TRABAJADOR" revele o divulgue la informaci&oacute;n, datos y documentaci&oacute;n, ser&aacute; una causa de rescisi&oacute;n de la relaci&oacute;n laboral sin consecuencia para "EL PATR&Oacute;N" conforme al art&iacute;culo 47, fracciones II y IX, de la Ley Federal del Trabajo. "EL TRABAJADOR" conviene expresamente en que no podr&aacute; aprovechar o utilizar, en ning&uacute;n caso, la informaci&oacute;n, datos o documentos confidenciales y reservados de "EL PATR&Oacute;N" para fines propios o de terceros; durante la vigencia del presente contrato y hasta por cinco a&ntilde;os contados a partir de la terminaci&oacute;n de este.</p>
  <p><b>D&Eacute;CIMA S&Eacute;PTIMA. -</b> El presente contrato anula y deja sin efectos cualquier otro contrato anterior o convenio que hubiere existido o se hubiera celebrado entre "LAS PARTES". Para todo lo relativo a la interpretaci&oacute;n, cumplimiento y ejecuci&oacute;n del presente contrato, "LAS PARTES" se someten expresamente a la jurisdicci&oacute;n y competencia de los Tribunales del estado de HIDALGO, renunciando a cualquier otra jurisdicci&oacute;n o tribunal que por raz&oacute;n de domicilio, presente o futuro, pudiese ser competente.</p>
  <p>Le&iacute;do que fue el presente contrato por "LAS PARTES", e impuestas de su contenido y fuerza legal, lo firmaron, quedando un tanto en poder de cada una de las mismas.</p>
  <p class="fecha">Pachuca de Soto, Hgo.; a ${fdia} de ${fmes} de ${fanio}.</p>
  <div class="firmas">
    <div><b>"EL PATR&Oacute;N"</b><br><br><br>________________________________<br>C. ${BL(L.rep)}${contrato.representante&&L.cargo?'<br>'+esc(L.cargo):''}<br>En representaci&oacute;n legal de ${BL(emp.razon)}.</div>
    <div><b>"EL TRABAJADOR"</b><br><br><br>________________________________<br>C. ${esc(fullName(w))}</div>
  </div>
  <script>window.onload=()=>window.print()<\/script></body></html>`;
  if(opciones.devolverHTML)return html;
  const win=window.open('','_blank');
  if(!win){toast('Tu navegador bloqueó la ventana. Permite ventanas emergentes para este archivo.','err');return;}
  if(guardaFicha){
    // Primero se guarda el tipo en la ficha: si no se puede, no se imprime un contrato distinto al de la ficha.
    win.document.write('<p style="font-family:Arial;padding:40px">Preparando el contrato…</p>');
    let fallo='no se confirmó el guardado.';
    await unaVez($('ct-generar'),async()=>{
      markWrite();
      const {error}=await guardarCambio('trabajadores',id,{tipo_contrato:tipoFicha,fecha_fin_contrato:fin||null,actualizado_por:USER.email},null,{que:'el tipo de contrato'});
      fallo=error?textoError(error):'';
    });
    if(fallo){win.close();toast('No se generó el contrato porque la ficha no quedó confirmada: '+fallo,'err');return;}
    win.document.open();
  }
  win.document.write(html);win.document.close();
  closeModal();toast('Contrato generado: usa "Guardar como PDF" en el diálogo de impresión.','ok');
  if(guardaFicha)await loadObraData(OBRA.id);
}
/* ---------- VARIOS CONTRATOS EN UN SOLO DOCUMENTO ----------
   Mismo formato que «Generar e imprimir» de la ficha y no guarda nada. Quien no puede salir se enumera con su motivo y no
   detiene a los demás. Va por grupos: con cientos de contratos juntos el navegador se traba al imprimir. */
const CONTRATOS_POR_LOTE=50;
const contratosTramo=(n,desde=0)=>n>CONTRATOS_POR_LOTE?`${desde+1} a ${Math.min(n,desde+CONTRATOS_POR_LOTE)} de `:'';
const contratosSiguiente=(n,desde)=>desde+CONTRATOS_POR_LOTE<n?desde+CONTRATOS_POR_LOTE:0;
function contratosOmitidosHTML(omitidos){
  return omitidos.length?`<div role="alert" style="border:1px solid var(--amber,#d9a400);border-radius:8px;padding:8px 14px;margin:8px 0"><b>${omitidos.length===1?'No salió 1':'No salieron '+omitidos.length}. Corrige lo que se indica e imprímelo después desde su ficha o en «Contratos firmados»:</b><ul style="margin:6px 0 0 18px">${omitidos.map(x=>`<li>#${esc(x.no??'—')} ${esc(x.nombre)}: ${esc(x.motivo)}</li>`).join('')}</ul></div>`:'';
}
/* personas: [{id,no,nombre}] en el orden en que deben salir. Se llama dentro del clic: la pestaña se abre antes de esperar al
   servidor o el navegador la bloquea. Las fichas se leen de nuevo: el centro renovado puede no ser el que está abierto. */
async function imprimirContratos(personas){
  const uid=USER?.id,win=window.open('','_blank');
  if(!win)throw Error('Tu navegador bloqueó la ventana. Permite ventanas emergentes para imprimir.');
  try{
    win.document.write(`<p style="font-family:Arial;padding:40px">Preparando ${personas.length} contrato(s)…</p>`);
    const r=await sb.from('trabajadores').select('*').in('id',personas.map(p=>p.id)).then(x=>x,e=>({error:e}));
    if(r.error)throw Error('No se pudieron leer las fichas: '+(typeof textoError==='function'?textoError(r.error):r.error.message));
    if(USER?.id!==uid)throw Error('Cambió la sesión. No se preparó ningún contrato.');
    if(win.closed)throw Error('Se cerró la ventana antes de que estuvieran listos. Vuelve a imprimir.');
    const fichas=new Map(r.data.map(w=>[w.id,w])),cuerpos=[],omitidos=[];let estilo='';
    for(const p of personas){
      const w=fichas.get(p.id),quien=w?[w.no_trab!=null?'#'+w.no_trab:'',fullName(w)].filter(Boolean).join(' ')+': ':'';
      try{
        if(!w||w.eliminado)throw Error('su ficha ya no está disponible: se eliminó o pasó a un centro que no puedes ver.');
        const obra=OBRAS.find(o=>o.id===w.obra_id);if(!obra)throw Error('no se encontró su centro.');
        if(!w.fecha_reingreso&&!w.fecha_alta)throw Error('falta su fecha de alta. Complétala en su ficha.');
        const h=await generarContrato(w.id,{soloLectura:true,devolverHTML:true,trabajador:w,obra,datos:{}});
        const cuerpo=h.match(/<body[^>]*>([\s\S]*?)<script>/i)?.[1];if(!cuerpo)throw Error('no se pudo preparar el documento.');
        estilo=h.match(/<style>([\s\S]*?)<\/style>/i)[1];cuerpos.push(cuerpo);
      }catch(e){omitidos.push({no:w?.no_trab??p.no,nombre:w?fullName(w):p.nombre,motivo:String(e.message||e).replace(quien,'')});}
    }
    if(!cuerpos.length){win.close();return {hechos:0,omitidos};}
    // El aviso de quién falta se ve en la pantalla y no sale en el papel.
    win.document.open();
    win.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Contratos (${cuerpos.length})</title><style>${estilo}
  .contrato-lote{break-after:page}.contrato-lote:last-of-type{break-after:auto}@media print{.solo-pantalla{display:none}}</style></head><body><div class="solo-pantalla" style="font-family:Arial;font-size:13px;text-align:left">${contratosOmitidosHTML(omitidos)}</div>${cuerpos.map(c=>`<section class="contrato-lote">${c}</section>`).join('')}
  <script>window.onload=()=>window.print()<\/script></body></html>`);
    win.document.close();
    return {hechos:cuerpos.length,omitidos};
  }catch(e){win.close();throw e;}
}
function avisarContratos({hechos,omitidos}){
  toast(hechos?`${hechos} contrato(s) en un solo documento.${omitidos.length?` Sin salir: ${omitidos.length}. Revisa el motivo en la lista.`:''}`:'No salió ningún contrato: revisa el motivo en la lista.',omitidos.length?'err':'ok');
}

/* ---------- Sistema → Datos de la empresa (sólo administrador) ----------
   Único lugar donde se cambian los datos legales de cada empresa. Pide confirmación y deja historial. */
const DE_GENERALES=['razon','rfc','domicilio','representante','repCargo'];
const DE_ESCRITURA=['instrumento','volumen','escritura_fecha','notario','notaria_num','notaria_ciudad','rppc','folio_mercantil','inscripcion_fecha'];
const DE_PODER=Object.keys(PATRON_DATOS).filter(k=>k.startsWith('poder_'));
let DE_DATOS=null;
const deEtiqueta=k=>{const t=PATRON_DATOS[k]||(k==='fecha_fin_contrato'?'término de los contratos':'otro dato');return k==='rfc'?'RFC':t.charAt(0).toUpperCase()+t.slice(1);};
async function openDatosEmpresa(empresa){
  modal(`<div class="m-head"><h2>🏢 Datos de la empresa</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body" id="de-cuerpo"><div class="empty"><span class="spin"></span> Consultando datos…</div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  const {data,error}=await sb.rpc('control_datos_empresa',{p_accion:'CONSULTAR',p:{}}).then(x=>x,e=>({error:e}));
  if(!$('de-cuerpo'))return;
  if(error||!Array.isArray(data)){$('de-cuerpo').innerHTML=`<div class="empty">${esc((typeof textoError==='function'?textoError(error):error?.message)||'No se pudieron leer los datos.')}</div>`;return;}
  DE_DATOS=data;dePintar(data.some(x=>x.empresa===empresa)?empresa:(OBRA?empresaDeObra(OBRA):EMPRESA_ACTIVA));
}
function dePintar(empresa){
  const d=DE_DATOS.find(x=>x.empresa===empresa)||DE_DATOS[0];if(!d)return;
  const campo=(b,k,v)=>`<div${['razon','domicilio'].includes(k)?' class="c2" style="grid-column:1/-1"':''}><label for="de-${b}-${k}">${esc(deEtiqueta(k))}</label><input id="de-${b}-${k}" maxlength="300" value="${esc(v?.[k]??'')}" ${v?.[k]?'':'style="border-color:var(--amber)" placeholder="Sin capturar"'} autocomplete="off"></div>`;
  const bloque=(b,titulo,nota,claves,v)=>`<div class="sect">${titulo}</div><p class="fhint" style="margin-bottom:10px">${nota}</p><div class="grid">${claves.map(k=>campo(b,k,v)).join('')}</div>
    <div style="margin:10px 0 4px;text-align:right"><button class="btn dark" id="de-guardar-${b}" onclick="deGuardar('${esc(d.empresa)}','${b}')">Guardar ${b==='G'?'datos de la empresa':'datos del contrato'}</button></div>`;
  const generales=d.contrato?DE_GENERALES:[...DE_GENERALES,...DE_ESCRITURA];
  $('de-cuerpo').innerHTML=`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">${DE_DATOS.map(x=>`<button class="btn${x===d?' dark':''}" aria-pressed="${x===d}" onclick="deCambiarEmpresa('${esc(x.empresa)}')">${esc(x.empresa)}</button>`).join('')}</div>
    ${bloque('G','Datos generales · '+esc(d.empresa),'Se usan en contratos, constancias, cartas, convenios, actas y reportes. Los documentos ya emitidos no cambian.',generales,d.generales)}
    ${d.contrato?bloque('C','Datos propios del contrato · '+esc(d.empresa),'Sólo salen en el contrato individual y ahí se usan en lugar de los generales. La fecha de término se cambia en Sistema → Contratos PLATINUM.',[...DE_GENERALES.filter(k=>k!=='rfc'),...DE_ESCRITURA,...DE_PODER],d.contrato):''}
    <div class="sect">Registro patronal de cada centro</div><p class="fhint">Se cambia en Sistema → Editar centro seleccionado.</p>
    ${ctrlTabla(['Centro','Registro patronal'],d.centros.map(c=>`<tr><td>${esc(c.nombre)}</td><td>${c.registro_patronal?esc(c.registro_patronal):'<b style="color:var(--red)">Sin capturar</b>'}</td></tr>`),'Sin centros')}
    <div class="sect">Últimos cambios</div>
    ${ctrlTabla(['Fecha','Quién','Qué cambió'],d.historial.map(h=>`<tr><td>${new Date(h.fecha).toLocaleString('es-MX',{dateStyle:'short',timeStyle:'short'})}</td><td>${esc(h.quien||'')}</td><td>${h.cambios.map(c=>`${esc(deEtiqueta(c.campo))}${h.contrato?' (contrato)':''}: ${esc(c.antes||'vacío')} → <b>${esc(c.despues||'vacío')}</b>`).join('<br>')||'Sin diferencias'}</td></tr>`),'Todavía no hay cambios registrados')}`;
}
function deCambios(empresa,b){
  const d=DE_DATOS.find(x=>x.empresa===empresa),v=(b==='G'?d.generales:d.contrato)||{},cambios={};
  document.querySelectorAll(`#de-cuerpo input[id^="de-${b}-"]`).forEach(i=>{const k=i.id.slice(5),antes=String(v[k]??''),despues=i.value.replace(/\s+/g,' ').trim();if(antes.trim()!==despues)cambios[k]={antes,despues:k==='rfc'?despues.toUpperCase().replace(/\s/g,''):despues};});
  return cambios;
}
function deCambiarEmpresa(empresa){
  const actual=document.querySelector('#de-cuerpo [aria-pressed="true"]')?.textContent;
  if(actual&&(Object.keys(deCambios(actual,'G')).length||Object.keys(deCambios(actual,'C')).length)&&!confirm('Hay cambios sin guardar. ¿Descartarlos?'))return;
  dePintar(empresa);
}
async function deGuardar(empresa,b){
  const cambios=deCambios(empresa,b),claves=Object.keys(cambios),btn=$('de-guardar-'+b);
  if(!claves.length){toast('No hay cambios por guardar.');return;}
  if(cambios.rfc&&!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(cambios.rfc.despues)){toast('El RFC de la empresa no tiene un formato válido. No se guardó nada.','err');$('de-G-rfc').focus();return;}
  if(cambios.razon&&cambios.razon.despues.length<3){toast('La razón social no puede quedar vacía.','err');return;}
  if(!confirm(`Vas a cambiar los datos de ${empresa}:\n\n${claves.map(k=>`${deEtiqueta(k)}: ${cambios[k].antes||'(vacío)'} → ${cambios[k].despues||'(vacío)'}`).join('\n')}\n\nSe usarán en todos los documentos que se hagan desde ahora.${cambios.rfc?' El RFC también se compara con los recibos de nómina y los comprobantes de esta empresa.':''} ¿Guardar?`))return;
  await unaVez(btn,async()=>{
    markWrite();
    const enviar=c=>sb.rpc('control_datos_empresa',{p_accion:'GUARDAR',p:{confirmar:true,empresa,bloque:b==='G'?'GENERALES':'CONTRATO',cambios:c}}).then(x=>x,e=>({error:e}));
    let {data,error}=await enviar(cambios);
    if(error){
      /* Antes de culpar a otra persona o al internet se compara con lo guardado: un intento propio pudo llegar aunque se
         perdiera la respuesta. Lo que ya está no se repite; lo que falta se manda sólo si nadie más lo tocó. */
      const l=await sb.rpc('control_datos_empresa',{p_accion:'CONSULTAR',p:{}}).then(x=>x,e=>({error:e})),d=Array.isArray(l.data)?l.data.find(x=>x.empresa===empresa):null,v=(b==='G'?d?.generales:d?.contrato)||{};
      const faltan=claves.filter(k=>String(v[k]??'').trim()!==cambios[k].despues);
      if(!d){toast(textoNoGuardado(error,'No se guardó: ','el cambio'),'err');return;}
      if(!faltan.length){data={clave:(b==='G'?'empresa_':'contrato_empresa_')+empresa,valor:{...CFGEMP[(b==='G'?'empresa_':'contrato_empresa_')+empresa],...v}};error=null;}
      else if(faltan.length<claves.length&&faltan.every(k=>String(v[k]??'')===cambios[k].antes))({data,error}=await enviar(Object.fromEntries(faltan.map(k=>[k,cambios[k]]))));
      else if(sinRespuesta(error))error={message:'se cortó la conexión. Vuelve a guardar.'};
    }
    if(error){toast(textoNoGuardado(error,'No se guardó: ','el cambio'),'err');return;}
    CFGEMP[data.clave]=data.valor;
    toast('Datos de '+empresa+' guardados. Quedó en el historial.','ok');
    if(btn.isConnected!==false)await openDatosEmpresa(empresa);
  });
}

/* ---------- Sistema → Contratos PLATINUM (sólo administrador) ----------
   Fecha de término común y renovación por centro. La fecha firmada de cada ficha sólo cambia con una renovación expresa. */
async function contratosPlatinumRpc(accion,p={}){const {data,error}=await sb.rpc('control_contratos_platinum',{p_accion:accion,p});if(error)throw error;return data;}
async function openContratosPlatinum(){
  modal(`<div class="m-head"><h2>📄 Contratos PLATINUM</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body" id="cfp-cuerpo"><div class="empty"><span class="spin"></span> Consultando contratos…</div></div>
    <div class="m-foot" id="cfp-pie"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  let d;try{d=await contratosPlatinumRpc('CONSULTAR');}catch(e){if($('cfp-cuerpo'))$('cfp-cuerpo').innerHTML=`<div class="empty">${esc(typeof textoError==='function'?textoError(e):e.message)}</div>`;return;}
  if(!$('cfp-cuerpo'))return;
  const vencida=!d.fecha_fin||d.fecha_fin<today();
  $('cfp-cuerpo').innerHTML=`<div id="cfp-impresion">${cfpImpresionHTML()}</div><div class="sect" style="margin-top:0">Fecha de término de los contratos</div>
    <p class="fhint">La toman las altas, los reingresos y las renovaciones. Los contratos ya firmados conservan su fecha hasta que los renueves abajo.</p>
    <div class="grid" style="align-items:end"><div><label>Término configurado</label><input type="date" id="cfp-fecha" value="${esc(d.fecha_fin||'')}" min="${today()}" ${d.administrador?'':'readonly'}></div>
      ${d.administrador?`<div><button class="btn dark" id="cfp-guardar" onclick="cfpGuardarFecha('${esc(d.fecha_fin||'')}')">Guardar fecha</button></div>`:''}</div>
    ${vencida?'<p class="fhint bad">La fecha configurada ya pasó: captura la nueva para poder generar contratos y renovar.</p>':''}
    <p class="fhint">El contrato por tiempo determinado necesita una causa real; confirma la nueva fecha y la renovación con tu abogado.</p>
    <div class="sect">Renovar por centro</div>
    ${ctrlTabla(['Centro','Activos','Por renovar','Ya vencidos',''],d.centros.map(c=>`<tr><td><b>${esc(c.nombre)}</b></td><td>${c.activos}</td><td>${c.por_renovar}</td><td>${c.vencidos?`<span style="color:var(--red)">${c.vencidos}</span>`:0}</td>
      <td>${d.administrador&&c.por_renovar?`<button class="btn" ${vencida?'disabled':''} onclick="cfpRenovar('${esc(c.obra_id)}')">Revisar y renovar</button>`:''}</td></tr>`),'No hay centros de PLATINUM con personal activo')}
    <p class="fhint">«Por renovar» son las personas activas cuyo contrato termina antes de la fecha configurada.</p>`;
}
async function cfpGuardarFecha(anterior){
  const fecha=$('cfp-fecha').value;
  if(!fecha||fecha<today()){toast('Captura una fecha de término de hoy en adelante.','err');return;}
  if(fecha===anterior){toast('Esa ya es la fecha configurada.');return;}
  if(!confirm(`Los contratos de PLATINUM que se hagan desde ahora terminarán el ${fmtD(fecha)}${anterior?` (antes ${fmtD(anterior)})`:''}. Los contratos ya firmados no cambian. ¿Guardar?`))return;
  await unaVez($('cfp-guardar'),async()=>{try{
    let d;
    try{d=await contratosPlatinumRpc('GUARDAR_FECHA',{confirmar:true,anterior:anterior||null,fecha});}
    catch(e){
      // Un intento propio pudo quedar guardado sin que llegara la respuesta: se compara antes de decir que falló.
      const ya=await contratosPlatinumRpc('CONSULTAR').catch(()=>null);
      if(ya?.fecha_fin!==fecha)throw ya&&sinRespuesta(e)?Error('No se guardó porque se cortó la conexión. Vuelve a guardar.'):e;
      d=ya;
    }
    CFGEMP.contrato_empresa_PLATINUM={...CFGEMP.contrato_empresa_PLATINUM,tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:d.fecha_fin};
    toast('Fecha guardada.'+(d.fichas_completadas?` ${d.fichas_completadas} ficha(s) que estaban sin fecha quedaron completas.`:''),'ok');
    if(OBRA)await loadObraData(OBRA.id);await openContratosPlatinum();
  }catch(e){toast(textoNoGuardado(e,'','el cambio de fecha'),'err');}});
}
let CFP_VISTA=null;
/* Renovados en esta sesión, por centro: el botón sigue aquí al renovar otro centro o al volver a abrir la ventana. */
let CFP_RENOVADOS=[];
function cfpImpresionHTML(){
  return CFP_RENOVADOS.filter(x=>x.uid===USER?.id).map(x=>{const n=x.personas.length;
    return `<div style="border:1px solid var(--border);border-radius:10px;padding:10px 14px;margin-bottom:14px;background:var(--blue-bg)"><b>${esc(x.centro)}: ${n} contrato(s) renovado(s) hasta el ${fmtD(x.fin)}.</b> Imprímelos y recaba la firma.
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn dark" onclick="cfpImprimir('${esc(x.obra)}',this)">🖨 Imprimir ${n===1?'el contrato renovado':`${contratosTramo(n,x.desde)}los ${n} renovados`}</button><span class="fhint">Cada contrato sale con la fecha de ingreso de la persona. Para otra fecha, imprímelo desde su ficha.</span></div>${contratosOmitidosHTML(x.omitidos)}</div>`;}).join('');
}
async function cfpImprimir(obra,b){
  const x=CFP_RENOVADOS.find(y=>y.obra===obra&&y.uid===USER?.id);if(!x||b.disabled)return;
  b.disabled=true;
  try{
    const r=await imprimirContratos(x.personas.slice(x.desde,x.desde+CONTRATOS_POR_LOTE));
    x.omitidos=[...(x.desde?x.omitidos:[]),...r.omitidos];x.desde=contratosSiguiente(x.personas.length,x.desde);avisarContratos(r);
  }catch(e){toast(e.message,'err');}
  if($('cfp-impresion'))$('cfp-impresion').innerHTML=cfpImpresionHTML();
}
async function cfpRenovar(obra){
  let d;try{d=await contratosPlatinumRpc('VISTA_RENOVACION',{obra_id:obra});}catch(e){toast(e.message,'err');return;}
  CFP_VISTA={obra,fecha:d.fecha_fin,filas:d.filas};
  const motivo={SIN_INGRESO:'Falta la fecha de alta: complétala en su ficha',INGRESO_POSTERIOR:'Ingresa después de la fecha de término configurada',AL_DIA:'Al día'};
  $('cfp-cuerpo').innerHTML=`<div class="sect" style="margin-top:0">Vista previa · ${esc(OBRAS.find(o=>o.id===obra)?.nombre||'Centro')}</div>
    <p class="fhint">Quita la marca a quien no se renueve. Al guardar sólo cambia la fecha de término de su ficha. Al terminar puedes imprimir los contratos nuevos en un solo documento para recabar la firma; el anterior se conserva en el expediente.</p>
    ${ctrlTabla(['','Número','Nombre','Puesto','Ingreso','Término actual','Término nuevo'],d.filas.map(f=>{const si=f.situacion==='POR_RENOVAR';
      return `<tr><td>${si?`<input type="checkbox" class="cfp-persona" value="${esc(f.id)}" aria-label="Renovar a ${esc(f.nombre)}" checked onchange="cfpContar()">`:''}</td><td>${esc(f.no_trab??'')}</td><td>${esc(f.nombre)}</td><td>${esc(f.puesto||'')}</td><td>${fmtD(f.ingreso)}</td><td>${fmtD(f.actual)||'Sin fecha'}</td><td>${si?`<b>${fmtD(d.fecha_fin)}</b>`:`<span class="fhint">${motivo[f.situacion]||''}</span>`}</td></tr>`;}),'Sin personal activo')}`;
  $('cfp-pie').innerHTML='<button class="btn" onclick="openContratosPlatinum()">Volver</button><button class="btn dark" id="cfp-renovar" onclick="cfpConfirmar()"></button>';cfpContar();
}
function cfpContar(){const n=document.querySelectorAll('.cfp-persona:checked').length,b=$('cfp-renovar');b.textContent=`Renovar ${n} contrato(s)`;b.disabled=!n;}
async function cfpConfirmar(){
  const ids=[...document.querySelectorAll('.cfp-persona:checked')].map(x=>x.value);if(!ids.length||!CFP_VISTA)return;
  if(!confirm(`¿Renovar ${ids.length} contrato(s) con término ${fmtD(CFP_VISTA.fecha)}? Después debes imprimirlos y recabar la firma.`))return;
  await unaVez($('cfp-renovar'),async()=>{try{
    let d;
    try{d=await contratosPlatinumRpc('RENOVAR',{confirmar:true,obra_id:CFP_VISTA.obra,fecha:CFP_VISTA.fecha,ids});}
    catch(e){
      // Si la respuesta se perdió, la renovación pudo quedar hecha: se revisa persona por persona antes de decir que falló.
      const ya=await contratosPlatinumRpc('VISTA_RENOVACION',{obra_id:CFP_VISTA.obra}).catch(()=>null),de=new Map((ya?.filas||[]).map(f=>[String(f.id),f]));
      if(!ids.every(id=>de.get(id)?.actual===CFP_VISTA.fecha))throw ya&&sinRespuesta(e)?Error('No se renovó porque se cortó la conexión. Vuelve a intentarlo.'):e;
      d={renovados:ids.length,fecha_fin:CFP_VISTA.fecha};
    }
    toast(`${d.renovados} contrato(s) renovados hasta el ${fmtD(d.fecha_fin)}. Falta imprimirlos y firmarlos.`,'ok');
    const {obra,filas}=CFP_VISTA,antes=CFP_RENOVADOS.find(x=>x.obra===obra&&x.uid===USER?.id&&x.fin===d.fecha_fin)?.personas||[];
    const personas=[...antes.filter(p=>!ids.includes(p.id)),...filas.filter(f=>ids.includes(f.id)).map(f=>({id:f.id,no:f.no_trab,nombre:f.nombre}))].sort((a,b)=>(Number(a.no)||1e9)-(Number(b.no)||1e9));
    CFP_RENOVADOS=[{obra,uid:USER?.id,centro:OBRAS.find(o=>o.id===obra)?.nombre||'Centro',fin:d.fecha_fin,personas,desde:0,omitidos:[]},...CFP_RENOVADOS.filter(x=>x.obra!==obra)];
    if(OBRA)await loadObraData(OBRA.id);await openContratosPlatinum();
  }catch(e){toast(textoNoGuardado(e,'','el cambio de los contratos'),'err');}});
  if($('cfp-renovar'))cfpContar();
}

/* ---------- CARTA DE RENUNCIA Y RECIBO DE FINIQUITO ---------- */
function numLetras(n){
  n=Math.round(Number(n)*100)/100;
  const ent=Math.floor(n), cent=Math.round((n-ent)*100);
  const U=['','un','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince','dieciséis','diecisiete','dieciocho','diecinueve','veinte'];
  const D=['','diez','veinte','treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'];
  const C=['','ciento','doscientos','trescientos','cuatrocientos','quinientos','seiscientos','setecientos','ochocientos','novecientos'];
  function tri(x){
    if(x===0)return'';
    if(x===100)return'cien';
    let s='';
    const c=Math.floor(x/100),r=x%100;
    if(c)s+=C[c]+' ';
    if(r===0){}
    else if(r<=20)s+=U[r];
    else if(r<30)s+={1:'veintiún',2:'veintidós',3:'veintitrés',6:'veintiséis'}[r%10]||'veinti'+U[r%10];
    else{s+=D[Math.floor(r/10)];if(r%10)s+=' y '+U[r%10];}
    return s.trim();
  }
  let L='';
  const mill=Math.floor(ent/1e6), miles=Math.floor((ent%1e6)/1000), resto=ent%1000;
  if(mill)L+=(mill===1?'un millón':tri(mill)+' millones')+' ';
  if(miles)L+=(miles===1?'un mil':tri(miles)+' mil')+' ';
  if(resto)L+=tri(resto);
  if(!L.trim())L='cero';
  L=L.trim()+(ent===1?' peso ':' pesos ')+String(cent).padStart(2,'0')+'/100 M.N.';
  return L.charAt(0).toUpperCase()+L.slice(1);
}
/* Destinatario, tipo de sociedad y lugar de las cartas: se guardan por empresa. Sin destinatario propio se usa el representante
   de esa empresa, nunca el de la otra. El tipo de sociedad no se repite si la razón social ya lo trae. */
const RAZON_CON_TIPO=/\bSOCIEDAD\b|\bS\.?\s*(A\.?|C\.?|A\.?\s*S\.?|DE\s*R\.?\s*L\.?)(\s*(DE|P\.?\s*I\.?)\b.*)?\s*$/i;
function cartaCfg(codigo='PLATINUM'){
  const c=CFGEMP['carta_finiquito']||{},propia=codigo==='PLATINUM'?c:(c.porEmpresa||{})[codigo]||{},patron=datosPatron(codigo);
  return {dest:String(propia.dest||'').trim()||patron.representante,
    sufijo:propia.sufijo!=null&&(propia.sufijo!==''||codigo!=='PLATINUM')?propia.sufijo:RAZON_CON_TIPO.test(patron.razon)?'':'Sociedad Anónima de Capital Variable',
    lugar:propia.lugar||c.lugar||'Pachuca de Soto, Hidalgo'};
}
/* Valor completo de la configuración con el cambio de una sola empresa. */
function cartaCfgCon(codigo,cambio){
  const c=CFGEMP['carta_finiquito']||{};
  return codigo==='PLATINUM'?{...c,...cambio}:{...c,porEmpresa:{...(c.porEmpresa||{}),[codigo]:{...((c.porEmpresa||{})[codigo]||{}),...cambio}}};
}
/* ---------- Texto oficial de renuncia + recibo de finiquito (fuente ÚNICA) ---- */
const RENUNCIA_CSS=`body{font-family:'Times New Roman',serif;font-size:13.5px;line-height:1.7;color:#111;margin:0}
.pg{max-width:700px;margin:0 auto;padding:60px 40px 40px;min-height:88vh;text-align:justify}
h1{font-size:15px;text-align:center;letter-spacing:1px;margin-bottom:26px}
.fecha{text-align:right;margin-bottom:26px}
.firma{margin-top:80px;text-align:center}
.firma .linea{border-top:1px solid #111;width:330px;margin:0 auto;padding-top:6px}
.testigos{display:flex;justify-content:space-between;gap:40px;margin-top:70px;text-align:center}
.testigos div{flex:1}
.testigos .linea{border-top:1px solid #111;padding-top:6px;font-size:12px}
@media print{.pg{page-break-after:always;min-height:auto}}`;
function renunciaPagesHTML(w,o){
  const fmtL=d=>{const x=new Date((d||today())+'T12:00');return `${x.getDate()} de ${MES[x.getMonth()].toLowerCase()} del ${x.getFullYear()}`;};
  const hueco='<span style="background:#fff3b0">____________________</span>',EMP=`&ldquo;<b>${o.razon?esc(o.razon):hueco}</b>&rdquo;${o.sufijo?' '+esc(o.sufijo):''}`;
  const nom=esc(fullName(w)), puesto=esc(puestoNombre(w)||'TRABAJADOR'), monto=Number(o.monto)||0;
  return `<div class="pg">${o.falta||''}
    <h1>CARTA DE RENUNCIA</h1>
    <div class="fecha">${esc(o.lugar)} a ${fmtL(o.f1)}</div>
    <p><b>${o.dest?esc(o.dest):hueco}</b><br>P R E S E N T E</p>
    <p>Por medio de este conducto presento mi renuncia con carácter de irrevocable a partir del día ${fmtL(o.f1)}, fecha en que dejo de prestar mis servicios como <b>${puesto}</b>, que venía desempeñando en la empresa ${EMP}, dando así por terminada de manera voluntaria la relación de trabajo que tenía celebrada con la presente empresa por convenir así a mis intereses.</p>
    <p>Asimismo, dejo asentado que no se me adeuda cantidad alguna, ya que mi sueldo y demás prestaciones me han sido totalmente liquidados, lo que hago plasmando mi firma, así como mi huella dactilar en el presente, ante 2 testigos.</p>
    <p>Agradezco a usted sus atenciones, sin más por el momento, quedo de usted.</p>
    <div class="firma"><b>ATENTAMENTE</b><br><br><br><br><div class="linea"><b>${nom}</b><br>FIRMA Y HUELLA</div></div>
    <div class="testigos"><div><br><br><div class="linea">TESTIGO</div></div><div><br><br><div class="linea">TESTIGO</div></div></div>
  </div>
  <div class="pg">${o.falta||''}
    <h1>RECIBO FINIQUITO</h1>
    <div class="fecha">${esc(o.lugar)} a ${fmtL(o.f2)}</div>
    <p>Recibí de la empresa ${EMP}, la cantidad de: <b>$${money(monto)} (${numLetras(monto)})</b> por motivo de renuncia voluntaria con la misma.</p>
    <p>Este recibo causa finiquito y hago constar que ${EMP}, me ha concedido todas y cada una de las prestaciones a las cuales tengo derecho; de igual manera confirmo que no se me adeuda cantidad alguna en dinero, especie o de ningún otro tipo por concepto derivado de la relación laboral conforme a la Ley Federal del Trabajo. Hago constar que en el tiempo que estuve prestando mis servicios en la empresa mencionada anteriormente no sufrí accidentes de trabajo ni enfermedad alguna.</p>
    <p>Deslindo a la empresa ${EMP} de cualquier responsabilidad o adeudo hacia mi persona, quedando totalmente de acuerdo con lo que se menciona en este recibo de finiquito.</p>
    <p><b>${nom}</b>, declaro que recibí esta cantidad como pago que cubre el más amplio finiquito al término de mi contrato como <b>${puesto}</b> de ${EMP}, y manifiesto expresamente que no se me adeuda cantidad alguna por ningún concepto en virtud de haber sido pagadas todas y cada una de las prestaciones contractuales a las que tengo derecho, como salarios devengados, vacaciones y prima vacacional, aguinaldo, días de descanso obligatorios, etc., así como gratificaciones especiales por algún concepto que involuntariamente se hubiese omitido pagarme. En el desempeño de mis labores, no fui objeto de maltrato por parte de mi jefe inmediato, compañeros y/o representante legal. Expreso que no me reservo acción ni derecho alguno en contra de quien sus intereses representa por ningún concepto, por lo que se me otorga la más amplia liquidación.</p>
    <div class="firma"><br><br><div class="linea"><b>${nom}</b><br>FIRMA Y HUELLA</div></div>
  </div>`;
}
function renunciaOpts(w,monto,fecha){
  const codigo=empresaDeTrabajador(w),cc=cartaCfg(codigo),e=datosPatron(codigo);
  const f=fecha||w.fecha_baja||today();   // MISMA fecha en carta y recibo (sin fechas distintas)
  return {razon:e.razon.toUpperCase(),sufijo:cc.sufijo,dest:cc.dest,f1:f,f2:f,monto,lugar:cc.lugar,falta:avisoPatronHTML(codigo,['razon'],e,cc.dest?[]:['a quién se dirige la carta (representante legal)'])};
}
/* Último día (domingo) de la semana de un cheque, según la fecha de inicio de la
   obra. Es la fecha con la que se llena el cheque y que DEBE salir igual en la
   carta de renuncia y el recibo de finiquito del legajo. */
function domingoDeSemana(sem,w){const W=parseInt(normSem(sem))||0;return W?(w&&periodoPropioDe(w,'S'+W)?.hasta)||semRange(W)[1]:null;}
