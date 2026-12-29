/* ---------- formulario alta / edición ----------
   04/12/2026: una sola captura continua. Los bloques son atajos opcionales (guía lateral; selector en celular): no hay
   pasos obligatorios, botón «Siguiente» ni revisión por sección. Mismos campos, asistencias, validaciones y guardado. */
const WF_BLOQUES=[
  {id:'identidad',titulo:'Identidad y datos fiscales',campos:['primer_apellido','segundo_apellido','nombres','curp','rfc','nss'],
   nota:'Nombre completo como en la solicitud de empleo. La CURP propone fecha de nacimiento, género, estado de nacimiento y los 10 primeros caracteres del RFC.'},
  {id:'personales',titulo:'Datos personales',campos:['fecha_nacimiento','genero','edo_nacimiento','nacionalidad','estado_civil','escolaridad'],
   nota:'Lo automático se toma de la CURP; si escribes otro valor se conserva y sólo se avisa la diferencia. El estado civil no se usa para decidir una contratación.'},
  {id:'contacto',titulo:'Contacto y domicilio',campos:['telefono','correo','direccion','cp']},
  {id:'puesto',titulo:'Puesto y adscripción',campos:['obra_id','contratista','siroc','id_cuadrilla','puesto','no_trab','turno','funciones'],
   nota:'Al elegir un puesto del tabulador se sugieren SD, SDI y salario del periodo, y con cualquier puesto que las tenga, sus funciones; lo escrito a mano no se reemplaza.'},
  {id:'contrato',titulo:'Contrato y fechas',campos:['fecha_alta','fecha_reingreso','fecha_baja','monto_finiquito','motivo_baja','semana_ingreso','tipo_contrato','fecha_fin_contrato']},
  {id:'salario',titulo:'Salario',campos:['periodo_pago','sd','sdi','sal_semanal']},
  {id:'pago',titulo:'Forma de pago y cuenta',campos:['cuenta-modo','cuenta','clabe','banco','forma_pago','observaciones']},
  {id:'beneficiario',titulo:'Beneficiario',campos:['beneficiario','benef_parentesco','benef_telefono','benef_porcentaje'],
   nota:'Opcional. Se registra para formalizar la relación laboral; no se usa para decidir una contratación.'},
  {id:'documentos',titulo:'Documentos y resumen',campos:['drive_link']}
];
/* Derivados: se proponen solos, siguen siendo editables y nunca reemplazan un valor escrito a mano. [etiqueta, explicación] */
const WF_DERIVADOS={rfc:['⚙ CURP (parcial)','Los 10 primeros caracteres se toman de la CURP; la homoclave se captura.'],
  fecha_nacimiento:['⚙ CURP','Se toma de la CURP; un valor escrito a mano se conserva y sólo se avisa la diferencia.'],
  genero:['⚙ CURP','Se toma de la CURP; un valor elegido a mano se conserva y sólo se avisa la diferencia.'],
  edo_nacimiento:['⚙ CURP','Reemplaza el valor predeterminado con el de la CURP; un valor escrito a mano se conserva.'],
  no_trab:['⚙ Sugerido','Siguiente número libre del centro.'],semana_ingreso:['⚙ Sugerido','Semana de nómina en curso.'],
  sd:['⚙ Tabulador','Se propone con el tabulador del puesto o con SM+10/20/30; un SD escrito a mano se conserva.'],
  sdi:['⚙ Calculado','Estimación de ley a partir del SD y la antigüedad. Se conserva el escrito a mano y, mientras no cambie el SD, el de la ficha.'],
  sal_semanal:['⚙ Calculado','Neto estimado del periodo con el motor de nómina; un importe escrito a mano se conserva.'],
  funciones:['⚙ Puesto','Se propone el texto registrado para el puesto; unas funciones escritas a mano o ya guardadas en la ficha se conservan.'],
  banco:['⚙ CLABE','Se detecta con la CLABE; un banco escrito a mano se conserva y sólo se avisa la diferencia.']};
const WF_ETIQUETAS={guardar:['wf-tag-g','Obligatorio'],activar:['wf-tag-a','Para ACTIVO'],opcional:['wf-tag-o','Opcional']};
function wfNivelCampo(id){
  if(['nombres','obra_id','siroc'].includes(id))return 'guardar';
  if(['cuenta-modo','cuenta','clabe'].includes(id)||CAMPOS_ALTA.some(([k])=>k===id))return 'activar';
  return 'opcional';
}
function wfBloqueDe(id){return (WF_BLOQUES.find(b=>b.campos.includes(id))||WF_BLOQUES.at(-1)).id;}
function fld(id,label,val='',opts={}){
  const{type='text',cls='',hint='',ph='',list=''}=opts;
  return `<div class="${cls}"><label>${label}</label><input id="f-${id}" type="${type}" value="${esc(val)}" placeholder="${ph}" ${list?`list="${list}"`:''} ${opts.extra||''}><div class="fhint" id="h-${id}">${hint}</div></div>`;
}
/* Llena el selector de cuadrilla con las del contratista que se escribió.
   Si ese contratista no tiene cuadrillas, el selector queda en "—" y no estorba. */
function cuadRefresca(idSel){
  const sel=$('f-id_cuadrilla'); if(!sel)return;
  const contr=($('f-contratista')?$('f-contratista').value:'').trim();
  const actual=idSel!==undefined?idSel:sel.value;
  // No ofrecer cuadrillas retiradas en nuevas asignaciones; conservar la actual
  // al editar un registro histórico para no desasignarlo accidentalmente.
  const otro=$('worker-form-body')?._cuadrillasDestino;
  const lista=(otro?otro.filter(c=>String(c.contratista||'').toUpperCase()===contr.toUpperCase()):cuadsDe(contr))
    .filter(c=>c.activa!==false||c.id===actual);
  sel.innerHTML='<option value="">— sin cuadrilla —</option>'+
    lista.map(c=>`<option value="${c.id}" ${c.id===actual?'selected':''}>${esc(c.nombre)}${c.lider_id?' · cabeza: '+esc(cuadLider(c)):''}</option>`).join('');
  const h=$('h-id_cuadrilla');
  if(h)h.textContent=lista.length?`${lista.length} cuadrilla(s) de ${contr.toUpperCase()}`
    :(contr?`${contr.toUpperCase()} no tiene cuadrillas — se administran en 👷 Cuadrillas`:'Escribe el contratista para ver sus cuadrillas');
}
function openForm(id,opciones){
  if(!puedeEditarTrabajador()||!OBRA||!id||!window.PLATINUM_PERSONAL)return dibujarFormularioTrabajador(id,opciones);
  if($('worker-form-body')){closeModal();if($('worker-form-body'))return;}
  const c=window.PLATINUM_PERSONAL.contexto(),origen=$('modals')?.firstElementChild;
  return window.PLATINUM_PERSONAL.trabajador(id,c).then(w=>{
    if(w&&window.PLATINUM_PERSONAL.vigente(c)&&$('modals')?.firstElementChild===origen)return dibujarFormularioTrabajador(id);
  }).catch(e=>{if(window.PLATINUM_PERSONAL.vigente(c))toast(e.message,'err');});
}
/* como: ficha de la que un alta nueva toma sólo los datos de trabajo (contratista, cuadrilla, puesto, ingreso, periodo y turno).
   Nunca su sueldo ni sus datos personales: el sueldo lo propone el tabulador, igual que al elegir el puesto a mano. */
function dibujarFormularioTrabajador(id,{como=null}={}){
  if(!puedeEditarTrabajador()){toast('Tu usuario tiene acceso de consulta; no puede registrar ni modificar trabajadores.','err');return;}
  const w=id?WORKERS.find(x=>x.id===id):null;
  if(id&&!w){toast('No se encontró el trabajador. Actualiza el centro antes de editar.','err');return;}
  if(!OBRA){toast('Selecciona primero un centro de trabajo.','err');return;}
  const modelo=!w&&como?.obra_id===OBRA.id?como:null,base=w||modelo,ingreso=w?(w.fecha_alta||''):(modelo?.fecha_alta||today());
  const d=(w&&w.docs)||{};
  const contratoFormulario=camposContratoTrabajador(w||{},OBRA),contratoFijo=OBRA.empresa_codigo==='PLATINUM';
  const nextNo=Math.max(0,...WORKERS.map(x=>x.no_trab||0))+1;
  const cuentaCrear=w?String(w.cuenta).toUpperCase()==='CREAR':true;
  // El banco guardado se trata como derivado (se actualiza con la CLABE) si es el predeterminado o el que indica su CLABE.
  const bancoGuardado=String(w?.banco||'').trim().toUpperCase(),bancoDerivado=!bancoGuardado||(w?.clabe?bankFromClabe(w.clabe)===bancoGuardado:bancoGuardado==='BBVA');
  const obrasAlta=obrasEmpresa(empresaDeObra(OBRA));
  const personal=window.PLATINUM_PERSONAL,med=personal?.medir(id?'formulario-edicion':'formulario-alta',typeof OBRA_CARGA_COMPLETA!=='undefined'&&OBRA_CARGA_COMPLETA?'centro-completo':'padron-ligero');
  modal(`
    <div class="m-head"><img class="wf-logo" src="${logoEmpresa(empresaDeObra(OBRA))}" alt="${esc(EMPRESAS[empresaDeObra(OBRA)].corto)}"><div><h2>${w?'Modificar · '+esc(fullName(w)):'Nueva alta'}</h2><p class="wf-context">${esc(EMPRESAS[empresaDeObra(OBRA)].corto)} · ${esc(OBRA.nombre)}</p></div><button class="x" onclick="closeModal()" aria-label="Cerrar registro">×</button></div>
    <div class="wf-workspace">
    <nav class="wf-guia" aria-label="Atajos a los bloques del registro">
      <p class="wf-guia-titulo">Captura continua · atajos</p>
      ${WF_BLOQUES.map(b=>`<button type="button" id="wf-ir-${b.id}" onclick="wfIrABloque('${b.id}')" aria-controls="wf-b-${b.id}"><b>${esc(b.titulo)}</b><span class="wf-guia-estado" id="wf-g-${b.id}"></span></button>`).join('')}
    </nav>
    <label class="wf-seccion-selector">Ir a <select id="wf-seccion-select" onchange="wfIrABloque(this.value)">${WF_BLOQUES.map(b=>`<option value="${b.id}">${esc(b.titulo)}</option>`).join('')}</select></label>
    <div class="m-body" id="worker-form-body" data-worker-id="${w?w.id:''}" data-worker-version="${esc(w?.updated_at||'')}" data-worker-obra="${esc(w?.obra_id||'')}" data-user-id="${esc(USER.id)}">
      <div class="sect">Obra y puesto</div>
      <div class="grid">
        <div class="c2"><label>Centro de trabajo · ${esc(EMPRESAS[EMPRESA_ACTIVA].corto)}</label><select id="f-obra_id" onchange="sirocFormularioRefresca()">${(w?OBRAS.filter(o=>o.id===w.obra_id):obrasAlta).map(o=>`<option value="${o.id}" ${(w?w.obra_id:OBRA.id)===o.id?'selected':''}>${esc(o.nombre)}</option>`).join('')}</select><div class="fhint">${w?`El centro no se cambia aquí, para que no se pierdan su número, sus créditos ni sus capturas. <a href="#" onclick="event.preventDefault();personaIr('${w.estatus==='BAJA'?'traer':'mover'}','${w.id}','${w.obra_id}',null)">${w.estatus==='BAJA'?'Reingresar en otro centro':'Transferir a otro centro'}</a>`:'Si la persona ya trabajó aquí o en otro centro, captura su CURP y podrás abrir, reingresar o transferir su ficha.'}</div></div>
        ${fld('contratista','Contratista',base?base.contratista:'',{list:'dl-contr',extra:'oninput="cuadRefresca()"'})}
        <div id="f-siroc-wrap">${sirocCampoFormulario(w?w.obra_id:OBRA.id,base?.siroc)}</div>
        <div><label>Cuadrilla</label>
          <select id="f-id_cuadrilla"></select>
          <div class="fhint" id="h-id_cuadrilla"></div></div>
        ${fld('no_trab','No. trabajador',w?(w.no_trab??''):nextNo,{type:'number'})}
        <div class="c2"><label>Puesto (catálogo unificado)</label>
          <select id="f-puesto" onchange="tabAssist()">
            <option value=""></option>
            ${catalogoPuestos().map(pu=>`<option ${base?.puesto===pu?'selected':''}>${esc(pu)}</option>`).join('')}
            ${(w&&w.puesto&&!catalogoPuestos().includes(w.puesto))?`<option selected value="${esc(w.puesto)}">${esc(w.puesto)} (registro original conservado)</option>`:''}
          </select><div class="fhint" id="h-puesto">Catálogo cerrado para no fragmentar puestos. Al elegir uno del tabulador, el salario se llena solo.</div></div>
        <div><label>Turno</label><select id="f-turno">${['DIURNO','NOCTURNO','MIXTO'].map(t=>`<option ${(base?.turno||'DIURNO')===t?'selected':''}>${t}</option>`).join('')}</select></div>
        ${fld('funciones','Funciones',w?w.funciones:'',{cls:'c4',hint:typeof funcionesEnlaceTextos==='function'?funcionesEnlaceTextos():''})}
        ${fld('fecha_alta','Fecha alta',ingreso,{type:'date'})}
        ${w?fld('fecha_reingreso','Fecha de reingreso',w.fecha_reingreso||'',{type:'date',hint:'Solo si volvió a entrar tras una baja. La antigüedad se cuenta desde aquí; déjala vacía para quitarla.'}):''}
        ${(w&&w.estatus!=='BAJA'&&w.fecha_baja)?fld('fecha_baja','Fecha de baja anterior',w.fecha_baja||'',{type:'date',hint:'De una baja previa (fue reactivado). Déjala vacía para eliminarla.'}):''}
        ${fld('semana_ingreso','Semana ingreso',w?w.semana_ingreso:'NOMINA '+(modelo?isoWeek(new Date(ingreso+'T12:00')):isoWeek()))}
        <div><label>Periodo de pago</label><select id="f-periodo_pago" onchange="nominaFormularioPeriodo()">${['SEMANAL','QUINCENAL'].map(p=>`<option ${(base?.periodo_pago||'SEMANAL')===p?'selected':''}>${p}</option>`).join('')}</select></div>
        ${w&&w.estatus==='BAJA'?`
        <div class="c4" style="grid-column:span 4;background:var(--red-bg);border-radius:8px;padding:10px 12px">
          <p class="fhint">El importe del finiquito ya no se cambia aquí: usa «Ver baja y finiquito» → «Corregir importe», que guarda el motivo y el valor anterior.</p>
          <div style="display:grid;grid-template-columns:1fr 1fr 2fr;gap:12px">
            <div><label>Fecha de baja</label><input id="f-fecha_baja" type="date" value="${esc(w.fecha_baja||'')}"></div>
            <div><label>Monto finiquito ($)</label><input id="f-monto_finiquito" type="number" step="0.01" value="${w.monto_finiquito??''}" readonly></div>
            <div><label>Motivo de baja</label><select id="f-motivo_baja">${w.motivo_baja?(MOTIVOS_BAJA.includes(w.motivo_baja)?'':`<option selected>${esc(w.motivo_baja)}</option>`):'<option value="" selected>Selecciona…</option>'}${MOTIVOS_BAJA.map(m2=>`<option ${(w.motivo_baja||'')===m2?'selected':''}>${m2}</option>`).join('')}</select></div>
          </div>
        </div>`:''}
        <div class="c2"><label>Tipo de contrato</label><select id="f-tipo_contrato" ${contratoFijo?'disabled':''}>${['OBRA DETERMINADA','TIEMPO INDETERMINADO','TIEMPO DETERMINADO'].map(t2=>`<option ${contratoFormulario.tipo_contrato===t2?'selected':''}>${t2}</option>`).join('')}</select></div>
        ${fld('fecha_fin_contrato','Fin contrato (si es det.)',contratoFormulario.fecha_fin_contrato,{type:'date',extra:contratoFijo?'readonly':''})}
        <div><label>SD ($)</label><input id="f-sd" type="number" step="0.01" value="${esc(w?(w.sd??''):'')}">
          <div class="fhint" id="h-sd">SM: ${minimoVigente(w?.fecha_reingreso||w?.fecha_alta).texto} · 
          <a href="#" onclick="event.preventDefault();smAssist(10)">SM+10</a> · <a href="#" onclick="event.preventDefault();smAssist(20)">SM+20</a> · <a href="#" onclick="event.preventDefault();smAssist(30)">SM+30</a></div></div>
        ${fld('sdi','SDI ($)',w?(w.sdi??''):'',{type:'number',extra:'step="any"',hint:'Conserva los decimales completos del reporte NOI; no redondear al capturar.'})}
        ${fld('sal_semanal','Salario del periodo ($)',w?(w.sal_semanal??''):'',{type:'number',extra:'step="0.01"',hint:'Monto que cobra por semana o por quincena según su periodo.'})}
      </div>
      <div class="sect">Datos personales</div>
      <div id="wf-privacy" class="wf-note">Antes de capturar datos, entrega el <a href="privacidad.html" target="_blank" rel="noopener">aviso de privacidad</a> de la razón social y verifica el consentimiento exigible para datos financieros o sensibles. El estado civil y los datos del beneficiario no se usan para decidir una contratación.</div>
      <div class="grid">
        ${fld('primer_apellido','Primer apellido',w?w.primer_apellido:'')}
        ${fld('segundo_apellido','Segundo apellido',w?w.segundo_apellido:'')}
        ${fld('nombres','Nombre(s)',w?w.nombres:'',{cls:'c2',extra:'aria-required="true"'})}
        ${fld('curp','CURP',w?w.curp:'',{cls:'c2',hint:'18 caracteres. Llena fecha de nacimiento, género y estado de nacimiento automáticamente.',extra:'maxlength="18" oninput="curpAssist()"'})}
        ${fld('rfc','RFC',w?w.rfc:'',{hint:'13 caracteres con homoclave.',extra:'maxlength="13" oninput="rfcAssist()"'})}
        ${fld('nss','NSS',w?w.nss:'',{hint:'11 dígitos.',extra:'maxlength="11"'})}
        ${fld('fecha_nacimiento','Fecha nacimiento (DD/MM/AAAA)',w?isoADMY(w.fecha_nacimiento):'',{ph:'DD/MM/AAAA',hint:'Formato: día / mes / año',extra:'maxlength="10" inputmode="numeric" oninput="fechaDMYinput(this)"'})}
        <div><label>Género</label><select id="f-genero"><option value=""></option>${[...new Set(['MASCULINO','FEMENINO',w?.genero].filter(Boolean))].map(g=>`<option ${(w&&w.genero)===g?'selected':''}>${esc(g)}</option>`).join('')}</select><div class="fhint" id="h-genero"></div></div>
        <div><label>Estado civil</label><select id="f-estado_civil"><option value=""></option>${[...new Set(['SOLTERO','CASADO','UNION LIBRE','DIVORCIADO','VIUDO',w?.estado_civil].filter(Boolean))].map(x=>`<option ${(w&&w.estado_civil)===x?'selected':''}>${esc(x)}</option>`).join('')}</select></div>
        <div><label>Escolaridad</label><select id="f-escolaridad"><option value=""></option>${[...new Set(['SIN ESTUDIOS','PRIMARIA','SECUNDARIA','PREPA','CARRERA TECNICA','LICENCIATURA','POSGRADO',w?.escolaridad].filter(Boolean))].map(x=>`<option ${(w&&w.escolaridad)===x?'selected':''}>${esc(x)}</option>`).join('')}</select></div>
        ${fld('nacionalidad','Nacionalidad',w?w.nacionalidad:'MEXICANA')}
        <div><label>Edo. nacimiento</label>
          <input id="f-edo_nacimiento" value="${esc(w?w.edo_nacimiento:'HIDALGO')}" ${(w&&String(w.edo_nacimiento||'').trim())?'':'data-default="1"'} oninput="this.removeAttribute('data-default')">
          <div class="fhint" id="h-edo_nacimiento">Se llena solo con la CURP (posiciones 12-13, catálogo RENAPO).</div>
        </div>
        <div class="c3"><label>Dirección</label>
          <div style="display:flex;gap:8px">
            <input id="f-direccion" value="${esc(w?w.direccion:'')}" style="flex:1">
            <button type="button" class="btn" style="padding:8px 12px;white-space:nowrap" onclick="openDireccionAsistente()">🏠 FORMATO OFICIAL</button>
          </div>
          <div class="fhint" id="h-direccion">El asistente arma el domicilio en el orden oficial de Correos de México y normaliza las abreviaturas.</div>
        </div>
        ${fld('cp','C.P.',w?w.cp:'',{extra:'maxlength="5"'})}
        ${fld('telefono','Teléfono',w?w.telefono:'',{hint:'10 dígitos (puedes escribir guiones o espacios; se guardan sólo los dígitos).',extra:'maxlength="16" inputmode="tel"'})}
        <div class="c2"><label>Correo electrónico</label>
          <div style="display:flex;gap:8px">
            <input id="f-correo" value="${esc(w?w.correo:'')}" style="flex:1">
            <button type="button" class="btn" style="padding:8px 12px;white-space:nowrap" onclick="crearCorreo()">✉ CREAR CORREO</button>
          </div>
          <div class="fhint" id="h-correo">CREAR CORREO prepara la dirección y abre AtomicMail. Configura una contraseña única directamente con el proveedor.</div>
        </div>
        ${fld('beneficiario','Beneficiario',w?w.beneficiario:'')}
        ${fld('benef_parentesco','Parentesco del beneficiario',w?(w.benef_parentesco||''):'',{ph:'ej. ESPOSA, HIJO, MADRE'})}
        ${fld('benef_telefono','Teléfono del beneficiario',w?(w.benef_telefono||''):'')}
        ${fld('benef_porcentaje','Porcentaje asignado (%)',w?(w.benef_porcentaje??''):'',{type:'number',ph:'100'})}
      </div>
      <div class="sect">Datos bancarios</div>
      <div class="grid">
        <div class="c2"><label>Cuenta</label>
          <select id="f-cuenta-modo" onchange="cuentaModo()">
            <option value="CREAR" ${cuentaCrear?'selected':''}>CREAR — solicitar tarjeta BBVA (entra a la requisición)</option>
            <option value="NUM" ${!cuentaCrear?'selected':''}>El trabajador ya tiene cuenta</option>
          </select></div>
        ${fld('cuenta','Número de cuenta',w&&!cuentaCrear?w.cuenta:'',{cls:'c2',extra:'maxlength="20"'})}
        ${fld('clabe','CLABE interbancaria',w?w.clabe:'',{cls:'c2',hint:'18 dígitos. Detecta el banco automáticamente.',extra:'maxlength="18" oninput="clabeAssist()"'})}
        ${fld('banco','Banco',w?(w.banco||'BBVA'):'BBVA',{hint:'Se detecta por la CLABE.',extra:`${bancoDerivado?'data-default="1" ':''}oninput="this.removeAttribute('data-default')"`})}
        <div><label>Forma de pago</label><select id="f-forma_pago">${['TRANSFERENCIA','EFECTIVO','CHEQUE'].map(x=>`<option ${((w&&w.forma_pago)||'TRANSFERENCIA')===x?'selected':''}>${x}</option>`).join('')}</select></div>
        ${fld('observaciones','Observaciones',w?w.observaciones:'',{cls:'c3',hint:'Si el banco no es BBVA, aquí se anota qué banco es.'})}
      </div>
      <div class="sect">Documentación</div>
      <div id="wf-documentos">${DOCS.map(k=>{
        const clave=k.replace(/[^A-Z]/g,''),v=d[k]||'PENDIENTE';
        return `<div class="wf-doc" data-status="${esc(v)}"><div><b>${esc(k)}</b><span id="doc-status-${clave}" class="wf-doc-status">${v==='ENTREGADO'?'Entregado':v==='NO APLICA'?'No aplica':'Pendiente'}</span></div>
          <input type="hidden" id="doc-${clave}" value="${esc(v)}">
          <label><input type="checkbox" id="doc-ent-${clave}" ${v==='ENTREGADO'?'checked':''} onchange="formDocEstado('${clave}','ENTREGADO',this.checked)"> Entregado</label>
          <label><input type="checkbox" id="doc-na-${clave}" ${v==='NO APLICA'?'checked':''} onchange="formDocEstado('${clave}','NO APLICA',this.checked)"> No aplica</label></div>`;
      }).join('')}</div>
      <div id="wf-drive" style="margin-top:12px"><label>Carpeta Drive del trabajador</label><input id="f-drive_link" value="${esc(w?w.drive_link:'')}" placeholder="https://drive.google.com/..."></div>
      <datalist id="dl-contr">${[...new Set([...WORKERS.map(x=>x.contratista).filter(Boolean),...CONTRATISTAS.map(c=>c.nombre)])].sort().map(c=>`<option>${esc(c)}</option>`).join('')}</datalist>
    </div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <span id="wf-progress" class="wf-progress" role="status" aria-live="polite"></span>
      <button type="button" class="btn" id="wf-ir-faltante" onclick="wfIrAFaltante()" hidden>Ir al dato pendiente</button>
      <button class="btn dark" id="save-btn" onclick="saveWorker(${w?`'${w.id}'`:'null'})">💾 Guardar ${w?'cambios':'alta'}</button>
    </div>`,'worker-form');
  organizarFormularioTrabajador();
  cuentaModo();
  const form=$('worker-form-body');
  if(form){
    // La ficha tal como se abrió: permite guardar sólo lo que esta persona cambió si alguien más la edita a la vez.
    form._wfOriginal=w?JSON.parse(JSON.stringify(w)):null;
    // Lo que esta captura ya envió: si se pierde la respuesta, repetir el guardado no crea otra ficha ni se confunde con otra persona.
    form._wfOp=w?null:nuevaOperacion();form._wfEnviados=[];
    try{form._wfInicial=w?collectForm():null;}catch(e){form._wfInicial=null;}
    $('wf-b-'+wfBloqueDe('curp'))?.querySelector('.wf-grid')?.insertAdjacentHTML('beforebegin','<div id="wf-persona" role="status" aria-live="polite"></div>');
    const notaNss=()=>{const h=$('h-nss');if(!h)return;const aviso=avisoAnioNss({nss:$('f-nss').value,curp:$('f-curp').value});h.textContent=aviso||'11 dígitos.';h.style.color=aviso?'var(--amber)':'';};
    ['curp','nss'].forEach(k=>$('f-'+k)?.addEventListener('input',()=>{personaBuscar(id);notaNss();}));notaNss();
    if(!w)numeroSiguienteCentro(nextNo);
    if(modelo){
      tabAssist();
      $('wf-b-'+wfBloqueDe('primer_apellido'))?.querySelector('.wf-grid')?.insertAdjacentHTML('beforebegin',`<p class="wf-note" style="margin-bottom:12px" id="wf-copiado" role="status"><b>Mismos datos de trabajo que ${esc(fullName(modelo))}:</b> ${esc(datosTrabajoTexto(modelo))}. Cámbialos si esta persona es distinta. ${$('f-sd').value?'El sueldo es el del tabulador de ese puesto: revísalo.':'Falta capturar su sueldo: no se copia.'}</p>`);
      wfIrACampo('primer_apellido');
    }
  }
  actualizarResumenFormulario();
  med?.marca('navegable');med?.marca('utilizable');
  if(personal){
    const c=personal.contexto(),q=$('f-id_cuadrilla'),info=$('h-id_cuadrilla'),selector=$('f-obra_id');
    let turno=0;
    const confirmar=(inicial=false)=>{
      const revision=++turno,obra=selector.value,m=inicial?med:null;
      const vigente=()=>revision===turno&&$('worker-form-body')===form&&personal.vigente(c);
      q.disabled=true;info.textContent='Verificando cuadrillas…';form.dataset.cuadrillas='leyendo';
      return personal.cuadrillas(c,m,obra).then(filas=>{
        if(!vigente()){m?.fin('descartada');return;}
        form._cuadrillasDestino=obra===OBRA.id?null:filas;
        q.disabled=false;delete form.dataset.cuadrillas;cuadRefresca(base?.obra_id===obra?base.id_cuadrilla||'':'');
        actualizarResumenFormulario();m?.marca('secundarios');m?.fin();
      }).catch(e=>{
        if(!vigente())return;
        form.dataset.cuadrillas='error';info.textContent=(typeof textoError==='function'?textoError(e):e.message)+' ';
        const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Reintentar';b.onclick=()=>confirmar();info.appendChild(b);m?.fin('error');
      });
    };
    selector.addEventListener('change',()=>confirmar());
    confirmar(true);
  }else cuadRefresca(base?.id_cuadrilla||'');
}
function datosTrabajoTexto(w){
  const q=CUADS.find(x=>x.id===w.id_cuadrilla);
  return [w.contratista?'contratista '+w.contratista:'sin contratista',q?.nombre||(w.id_cuadrilla?'su misma cuadrilla':'sin cuadrilla'),w.puesto?'puesto '+w.puesto:'sin puesto',typeof sirocDe==='function'&&w.siroc&&sirocDe(w)?'SIROC '+sirocDe(w).nombre:'','ingreso '+fmtD(w.fecha_alta),'pago '+String(w.periodo_pago||'SEMANAL').toLowerCase(),'turno '+String(w.turno||'DIURNO').toLowerCase()].filter(Boolean).join(', ');
}
function organizarFormularioTrabajador(){
  const root=$('worker-form-body');if(!root)return;
  const grupos=new Map(),usados=new Set();
  root.querySelectorAll('.grid input,.grid select').forEach(el=>{
    if(!el.id)return;
    const campo=el.id.replace(/^f-/,''),bloque=['fecha_baja','monto_finiquito','motivo_baja'].includes(campo)&&el.closest('.grid > div')?.querySelectorAll('input,select').length>1?el.parentElement:el.closest('.grid > div');
    grupos.set(campo,bloque);
  });
  // El contenedor del SIROC se conserva aunque el centro inicial no tenga catálogo: al cambiar de centro puede aparecer.
  if($('f-siroc-wrap'))grupos.set('siroc',$('f-siroc-wrap'));
  grupos.get('fecha_nacimiento')?.insertAdjacentHTML('beforeend','<div class="fhint" id="wf-edad" aria-live="polite">Edad (calculada): —</div>');
  const datalists=Array.from(root.querySelectorAll('datalist')),privacy=$('wf-privacy');
  const secciones=WF_BLOQUES.map(b=>{
    const s=document.createElement('section');s.id='wf-b-'+b.id;s.className='wf-card wf-bloque';s.setAttribute('aria-labelledby','wf-h-'+b.id);
    s.innerHTML=`<h3 id="wf-h-${b.id}" tabindex="-1">${esc(b.titulo)}</h3>${b.nota?`<p class="wf-intro">${esc(b.nota)}</p>`:''}<div class="wf-grid"></div>`;
    const grid=s.querySelector('.wf-grid');
    b.campos.forEach(id=>{const g=grupos.get(id);if(g&&!usados.has(g)){if(id==='puesto')g.classList.remove('c2');usados.add(g);grid.appendChild(g);}});
    if(!grid.children.length)grid.remove();
    return s;
  });
  const cierre=secciones.at(-1);
  // Conserva cualquier campo legado/futuro que no esté en el mapeo explícito.
  const extras=[...grupos].filter(([,g])=>g&&!usados.has(g));
  if(extras.length){
    const otros=document.createElement('div');otros.className='wf-otros';otros.innerHTML='<h4 class="wf-subtitulo">Otros datos del expediente</h4><div class="wf-grid"></div>';
    extras.forEach(([,g])=>{if(!usados.has(g)){usados.add(g);otros.lastElementChild.appendChild(g);}});cierre.appendChild(otros);
  }
  const titulo=document.createElement('h4');titulo.className='wf-subtitulo';titulo.innerHTML='Recepción de documentos <span class="wf-tag wf-tag-o">Opcional</span> <span id="wf-doc-count"></span> <button type="button" class="btn" id="wf-docs-todos" onclick="formDocsTodos(this)">Marcar todos como entregados</button>';
  cierre.append(titulo,$('wf-documentos'),$('wf-drive'));
  const resumen=document.createElement('div');resumen.className='wf-resumen';
  resumen.innerHTML='<h4 class="wf-subtitulo">Resumen del registro <span class="wf-tag wf-tag-o">Informativo</span></h4><dl class="wf-review" id="wf-review"></dl><p class="wf-note">Gestiona el alta IMSS, sus acuses, el registro patronal propio y la prima de riesgo desde la ficha → IMSS.</p>';
  cierre.appendChild(resumen);
  const inicio=document.createElement('div');inicio.className='wf-inicio';
  if(privacy)inicio.appendChild(privacy);
  inicio.insertAdjacentHTML('beforeend','<p class="wf-leyenda" id="wf-leyenda"><b>Etiquetas:</b> <span class="wf-tag wf-tag-g">Obligatorio</span> sin este dato no se guarda · <span class="wf-tag wf-tag-a">Para ACTIVO</span> si falta, el alta se guarda como PENDIENTE · <span class="wf-tag wf-tag-o">Opcional</span> · <span class="wf-tag wf-tag-d">⚙ Automático</span> se propone solo, puedes corregirlo y nunca reemplaza lo que escribiste.</p>');
  root.replaceChildren(inicio,...secciones,...datalists);
  root.querySelectorAll('label').forEach(label=>{if(!label.htmlFor&&!label.querySelector('input')){const control=label.parentElement.querySelector('input:not([type="hidden"]),select');if(control&&control.id)label.htmlFor=control.id;}});
  wfEtiquetarCampos();
  let semanaSugerida=$('f-semana_ingreso')?.value;
  const cambio=ev=>{
    root.dataset.dirty='1';
    const m=$('wf-error-msg'),t=ev?.target;
    // En un alta, la semana sugerida sigue a la fecha de ingreso; una escrita a mano se conserva.
    if(ev?.type==='change'&&t?.id==='f-fecha_alta'&&!root.dataset.workerId&&/^\d{4}-\d{2}-\d{2}$/.test(t.value)){
      const s=$('f-semana_ingreso'),n=isoWeek(new Date(t.value+'T12:00'));if(s&&s.value===semanaSugerida&&n>0)semanaSugerida=s.value='NOMINA '+n;
    }
    if(m&&t&&t.id===m.dataset.campo){m.remove();t.removeAttribute('aria-invalid');t.removeAttribute('aria-describedby');}
    actualizarResumenFormulario();
  };
  root.addEventListener('input',cambio);root.addEventListener('change',cambio);
  // Al escribir el SD o cambiar la fecha de ingreso (antigüedad) o el periodo de pago, el SDI y el salario que aún son sugerencia se calculan
  // de nuevo; al volver al SD de la ficha regresan su SDI y su salario del periodo documentados.
  const recalcula=ev=>{
    const sd=Number($('f-sd').value),sdi=$('f-sdi'),sal=$('f-sal_semanal'),libre=el=>!!el.value&&el.dataset.sugerido===el.value,ficha=WORKERS.find(w=>w.id===root.dataset.workerId);
    if(!(sd>0)||!(libre(sdi)||libre(sal)))return;
    // Con el sueldo del tabulador, la nota del puesto se escribe otra vez con la antigüedad o el periodo nuevos.
    if(ev.target.id!=='f-sd'&&libre(sdi)&&sd===Number(CFGEMP['tabulador']?.[$('f-puesto').value.trim().toUpperCase()]))return tabAssist(false,true);
    if(libre(sdi)){if(Number(ficha?.sdi)>0&&sd===Number(ficha.sd))sdi.value=String(ficha.sdi);else sdi.dataset.sugerido=sdi.value=sdiInicialSugerido(sd,$('f-fecha_reingreso')?.value||$('f-fecha_alta')?.value);}
    try{const t=trabajadorNominaFormulario(),nn=sueldoNetoPeriodo(sd,sdi.value,t),doc=Number(ficha?.sal_semanal);
      if(libre(sal)){if(doc>0&&sd===Number(ficha.sd)&&t.periodo_pago===(ficha.periodo_pago||'SEMANAL'))sal.value=doc.toFixed(2);else sal.dataset.sugerido=sal.value=nn.neto.toFixed(2);
        if(ev.target.id==='f-periodo_pago')$('h-puesto').textContent=`Salario del periodo calculado para pago ${nn.periodo.toLowerCase()}: $${money(Number(sal.value))}.`;}}
    catch(e){$('h-puesto').textContent=e.message;}
  };
  ['f-sd','f-fecha_alta','f-fecha_reingreso','f-periodo_pago','f-obra_id'].forEach(id=>$(id)?.addEventListener('change',recalcula));
  wfSeguirBloque();
}
/* Etiqueta cada campo como obligatorio, requerido para ACTIVO u opcional, y marca los derivados. Idempotente: se vuelve
   a llamar cuando el selector de SIROC se redibuja al cambiar de centro. */
function wfEtiquetarCampos(){
  const root=$('worker-form-body');if(!root)return;
  WF_BLOQUES.flatMap(b=>b.campos).forEach(id=>{
    const control=$('f-'+id);if(!control)return;
    const grupo=id==='siroc'?$('f-siroc-wrap'):control.closest('.wf-grid > div')||control.parentElement,label=grupo?.querySelector('label');
    if(!label||label.querySelector('.wf-tag'))return;
    if(!label.htmlFor&&!label.querySelector('input'))label.htmlFor=control.id;
    const nivel=wfNivelCampo(id);
    const fijo=['tipo_contrato','fecha_fin_contrato'].includes(id)&&(control.hasAttribute('disabled')||control.hasAttribute('readonly'));
    const derivado=fijo?['⚙ Contrato','Fijado por el contrato vigente de la razón social; no se captura.']:WF_DERIVADOS[id];
    // Cuenta y CLABE son alternativas entre sí (o elegir CREAR); un campo fijado por el contrato sólo lleva su etiqueta de derivado.
    const [clase,texto,ayuda]=['cuenta','clabe'].includes(id)?['wf-tag-a','Para ACTIVO: cuenta o CLABE','Para quedar ACTIVO basta uno de los dos, o elegir CREAR tarjeta.']:WF_ETIQUETAS[nivel];
    if(nivel==='guardar')control.setAttribute('aria-required','true');
    control.dataset.nivel=nivel;
    label.insertAdjacentHTML('beforeend',`${fijo?'':` <span class="wf-tag ${clase}"${ayuda?` title="${esc(ayuda)}"`:''}>${texto}</span>`}${derivado?` <span class="wf-tag wf-tag-d" title="${esc(derivado[1])}">${esc(derivado[0])}</span>`:''}`);
  });
}
const wfMovimiento=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
/* Atajo opcional: lleva al bloque sin ocultar los demás. */
function wfIrABloque(id,enfocar=true){
  const root=$('worker-form-body'),s=$('wf-b-'+id);if(!root||!s)return;
  root._wfFijo={id,hasta:Date.now()+2500};wfMarcarBloqueActual(id);
  s.scrollIntoView?.({block:'start',behavior:wfMovimiento()});
  if(enfocar)$('wf-h-'+id)?.focus({preventScroll:true});
}
function wfIrACampo(campo){
  const root=$('worker-form-body'),el=$('f-'+campo);if(!root||!el)return;
  let p=el.parentElement;while(p&&p!==root){if(p.tagName==='DETAILS')p.open=true;p=p.parentElement;}
  root._wfFijo={id:wfBloqueDe(campo),hasta:Date.now()+300};wfMarcarBloqueActual(wfBloqueDe(campo));
  el.scrollIntoView?.({block:'center'});
  if(!el.disabled)el.focus({preventScroll:true});
}
function wfIrAFaltante(){wfEstadoGuardado();const k=$('worker-form-body')?._wfPrimerPendiente;if(k)wfIrACampo(k);}
/* Datos que faltan, en el orden visual: G = sin él no se guarda; A = sin él el alta queda PENDIENTE (mismo criterio que datosFaltantes). */
function wfFaltantes(){
  const v=k=>String($('f-'+k)?.value||'').trim(),orden=WF_BLOQUES.flatMap(b=>b.campos);
  const f=CAMPOS_ALTA.filter(([k])=>!v(k)).map(([k,l])=>({k,l,nivel:k==='nombres'?'guardar':'activar'}));
  if($('f-siroc')&&!v('siroc'))f.push({k:'siroc',l:'SIROC',nivel:'guardar'});
  if($('f-cuenta-modo')&&$('f-cuenta-modo').value!=='CREAR'&&!v('cuenta')&&!v('clabe'))f.push({k:'cuenta',l:'CUENTA/CLABE',nivel:'activar'});
  return f.sort((a,b)=>orden.indexOf(a.k)-orden.indexOf(b.k));
}
/* Estado del guardado en el pie: informa sin exigir revisión. Mismas reglas que saveWorker. */
function wfEstadoGuardado(){
  const out=$('wf-progress'),root=$('worker-form-body');if(!out||!root)return;
  const falt=wfFaltantes(),prev=WORKERS.find(w=>w.id===root.dataset.workerId);
  // Las mismas validaciones de saveWorker (formato, duplicados, SIROC), sin pintar campos mientras se captura.
  let val={errs:[],campos:[]};try{val=validateWorker(collectForm(),root.dataset.workerId||null,{marcar:false});}catch(e){}
  const errores=val.errs.map((m,i)=>({k:val.campos[i],m}));
  WF_BLOQUES.forEach(b=>{const el=$('wf-g-'+b.id);if(!el)return;
    const n=new Set([...falt.filter(x=>wfBloqueDe(x.k)===b.id),...errores.filter(x=>wfBloqueDe(x.k)===b.id)].map(x=>x.k)).size,mal=errores.some(x=>wfBloqueDe(x.k)===b.id);
    el.textContent=b.campos.length?(mal?'⚠ revisar':n?n+' por completar':'✓'):'';el.classList.toggle('ok',!n);el.classList.toggle('mal',mal);});
  const lista=x=>x.slice(0,3).map(y=>y.l).join(', ')+(x.length>3?'…':'');
  const fa=$('f-fecha_alta')?.value||'',futuro=!!fa&&fa>weekBounds()[1];
  let txt;
  if(errores.length)txt='No se podrá guardar todavía: '+errores[0].m+(errores.length>1?` (y ${errores.length-1} más)`:'');
  else if(prev&&prev.estatus!=='PENDIENTE')txt=falt.length?`Puedes guardar los cambios · faltan ${falt.length} dato(s) del expediente: ${lista(falt)}.`:'Expediente completo. Los cambios quedan en el historial.';
  else if(prev?.pendiente_manual)txt='Seguirá PENDIENTE: lo marcaron así manualmente.'+(falt.length?` Faltan: ${lista(falt)}.`:'');
  else if(falt.length)txt=`Se guardará como PENDIENTE · faltan ${falt.length}: ${lista(falt)}.`;
  else txt=futuro?`Completo · se guardará como PENDIENTE programado (ingresa el ${fmtD(fa)}).`:'Completo · se guardará como ACTIVO.';
  // Sólo se reescribe si cambia: el aviso (role=status) no se repite en cada tecla para lectores de pantalla.
  if(out.textContent!==txt){out.textContent=txt;out.title=txt;}out.dataset.estado=errores.length?'bloqueo':falt.length?'pendiente':'completo';
  root._wfPrimerPendiente=errores[0]?.k||falt[0]?.k||null;
  const ir=$('wf-ir-faltante');if(ir){ir.hidden=!root._wfPrimerPendiente;ir.textContent=errores.length?'Ir al dato por corregir':'Ir al dato pendiente';}
}
function wfSeguirBloque(){
  const root=$('worker-form-body');if(!root||root._wfSigue)return;
  root._wfSigue=true;let pendiente=false;
  const cuadro=typeof requestAnimationFrame==='function'?requestAnimationFrame:f=>setTimeout(f,16);
  root.addEventListener('scroll',()=>{if(pendiente)return;pendiente=true;cuadro(()=>{pendiente=false;wfMarcarBloqueActual();});},{passive:true});
  // Al terminar un salto (desplazamiento suave largo en celular) se libera el bloque fijado y se recalcula con la posición real.
  root.addEventListener('scrollend',()=>{if(root._wfFijo){root._wfFijo=null;wfMarcarBloqueActual();}});
  wfMarcarBloqueActual(WF_BLOQUES[0].id);
}
/* Marca en la guía el bloque visible (o el elegido con un atajo mientras termina el desplazamiento). */
function wfMarcarBloqueActual(fijo){
  const root=$('worker-form-body');if(!root)return;
  let actual=fijo;
  if(!actual&&root._wfFijo&&Date.now()<root._wfFijo.hasta)actual=root._wfFijo.id;
  if(!actual&&root.getBoundingClientRect){
    const tope=root.getBoundingClientRect().top+96;actual=WF_BLOQUES[0].id;
    WF_BLOQUES.forEach(b=>{const s=$('wf-b-'+b.id);if(s&&s.getBoundingClientRect().top<=tope)actual=b.id;});
  }
  WF_BLOQUES.forEach(b=>{const btn=$('wf-ir-'+b.id);if(!btn)return;if(b.id===actual)btn.setAttribute('aria-current','location');else btn.removeAttribute('aria-current');});
  const sel=$('wf-seccion-select');if(sel&&actual&&sel.value!==actual)sel.value=actual;
  // Compatibilidad con el monitor de actividad (módulo 43), que lee data-step: ahora es el bloque visible.
  const n=WF_BLOQUES.findIndex(b=>b.id===actual)+1;if(n>0)root.dataset.step=String(n);
}
/* Compatibilidad: antes cambiaba de paso; ahora sólo desplaza al bloque N de la captura continua (nada se oculta). */
function workerFormPaso(paso,enfocar=true){
  const n=Math.max(1,Math.min(WF_BLOQUES.length,Number(paso)||1));
  wfIrABloque(WF_BLOQUES[n-1].id,enfocar);
}
function formDocEstado(clave,estado,marcado){
  const valor=marcado?estado:'PENDIENTE';$('doc-'+clave).value=valor;
  $('doc-ent-'+clave).checked=valor==='ENTREGADO';$('doc-na-'+clave).checked=valor==='NO APLICA';
  const status=$('doc-status-'+clave);status.textContent=valor==='ENTREGADO'?'Entregado':valor==='NO APLICA'?'No aplica':'Pendiente';
  status.closest('.wf-doc').dataset.status=valor;
  $('worker-form-body').dataset.dirty='1';actualizarResumenFormulario();
}
/* Marca de una vez los documentos que siguen pendientes (los de «No aplica» no se tocan). El mismo botón lo deshace. */
function formDocsTodos(boton){
  const previos=boton._marcados,claves=DOCS.map(k=>k.replace(/[^A-Z]/g,''));
  boton._marcados=previos?null:claves.filter(k=>$('doc-'+k).value==='PENDIENTE');
  if(previos)previos.filter(k=>$('doc-'+k).value==='ENTREGADO').forEach(k=>formDocEstado(k,'ENTREGADO',false));
  else boton._marcados.forEach(k=>formDocEstado(k,'ENTREGADO',true));
  boton.textContent=previos?'Marcar todos como entregados':'Deshacer: volver a pendientes';
}
/* Neto que da el motor con el SD y el SDI escritos y los valores fiscales de hoy; null si falta un dato o no hay motor configurado.
   El salario registrado no se cambia solo (puede ser pactado), pero es lo que paga la nómina: si no coincide, se dice y se ofrece. */
function wfNetoCalculado(){
  const sd=Number($('f-sd')?.value),sdi=Number($('f-sdi')?.value);if(!(sd>0)||!(sdi>0))return null;
  try{const n=redondearCentavos(sueldoNetoPeriodo(sd,sdi,trabajadorNominaFormulario()).neto);return n>0?n:null;}catch(e){return null;}
}
function wfNetoAviso(){
  const sal=$('f-sal_semanal'),ayuda=$('h-sal_semanal');if(!sal||!ayuda)return;
  const n=wfNetoCalculado(),v=Number(sal.value)||0,previo=$('wf-neto');
  if(n==null||Math.abs(v-n)<1){previo?.remove();return;}
  // Un neto que calculó la plataforma con otros valores no hay que cambiarlo: la nómina lo recalcula en cada fecha de pago.
  const t=trabajadorNominaFormulario(),sola=netoSeRecalcula({...t,sd:Number($('f-sd').value),sdi:Number($('f-sdi').value),sal_semanal:v},today());
  const texto=`Con el salario diario escrito y los valores fiscales de hoy, el neto calculado es $${money(n)}; ${sola?'este importe se calculó con otros valores y la nómina lo recalcula sola en cada fecha de pago.':'la nómina paga el importe de este campo.'}`;
  if(previo?.dataset.texto===texto)return;
  previo?.remove();
  ayuda.insertAdjacentHTML('afterend',`<div class="fhint" id="wf-neto" aria-live="polite" style="color:var(--${sola?'mut':'amber'})">${esc(texto)} <a href="#" onclick="event.preventDefault();wfUsarNeto()">Usar ese neto</a></div>`);
  $('wf-neto').dataset.texto=texto;
}
function wfUsarNeto(){
  const sal=$('f-sal_semanal'),n=wfNetoCalculado();if(!sal||n==null)return;
  sal.value=n.toFixed(2);sal.dataset.sugerido=sal.value;$('worker-form-body').dataset.dirty='1';actualizarResumenFormulario();sal.focus?.();
}
function actualizarResumenFormulario(){
  actualizarEdadFormulario();wfNetoAviso();
  wfEstadoGuardado();
  const resumen=$('wf-review');if(!resumen)return;
  const valor=id=>($('f-'+id)?.value||'').trim();
  let entregados=0,noAplica=0;DOCS.forEach(k=>{const v=$('doc-'+k.replace(/[^A-Z]/g,''))?.value;entregados+=Number(v==='ENTREGADO');noAplica+=Number(v==='NO APLICA');});
  $('wf-doc-count').textContent=`· ${entregados} entregados · ${DOCS.length-entregados-noAplica} pendientes`;
  const todos=$('wf-docs-todos');if(todos)todos.hidden=!todos._marcados&&entregados+noAplica===DOCS.length;
  const obra=OBRAS.find(o=>o.id===valor('obra_id')),cuad=CUADS.find(q=>q.id===valor('id_cuadrilla'));
  const campos=[['Trabajador',[valor('primer_apellido'),valor('segundo_apellido'),valor('nombres')].filter(Boolean).join(' ')||'Nombre por capturar'],['Empresa y centro',`${EMPRESAS[empresaDeObra(obra||OBRA)].corto} · ${obra?.nombre||'—'}`],['Contratista y cuadrilla',[valor('contratista')||'Por capturar',cuad?.nombre||'Sin cuadrilla'].join(' · ')],['Ingreso / reingreso',fmtD(valor('fecha_reingreso')||valor('fecha_alta'))||'Por capturar'],['Salario del periodo',valor('sal_semanal')?'$'+money(valor('sal_semanal'))+' · '+valor('periodo_pago'):'Por capturar'],['Documentos',`${entregados} entregados · ${noAplica} no aplican · ${DOCS.length-entregados-noAplica} pendientes`]];
  resumen.innerHTML=campos.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
}
/* Lleva al campo con error (sin perder lo capturado) y deja el mensaje junto al campo. */
function formEnfocarError(campo,mensaje){
  const root=$('worker-form-body');if(!root)return;
  const el=(campo&&$('f-'+campo))||root.querySelector('.err');if(!el)return;
  $('wf-error-msg')?.remove();
  el.classList.add('err');el.setAttribute('aria-invalid','true');
  if(mensaje){
    const grupo=el.id==='f-siroc'?$('f-siroc-wrap'):el.closest('.wf-grid > div')||el.parentElement;
    const m=document.createElement('div');m.id='wf-error-msg';m.className='wf-error';m.setAttribute('role','alert');m.dataset.campo=el.id;m.textContent=mensaje;
    grupo.appendChild(m);el.setAttribute('aria-describedby','wf-error-msg');
  }
  wfIrACampo(el.id.replace(/^f-/,''));
}
function formGuardando(valor){
  const root=$('worker-form-body');if(root)root.dataset.busy=valor?'1':'0';
  const b=$('save-btn');if(!b)return;
  b.disabled=!!valor;b.setAttribute('aria-busy',valor?'true':'false');
  b.innerHTML=valor?'<span class="spin"></span> Guardando…':'💾 Guardar '+(root?.dataset.workerId?'cambios':'alta');
}
const IMSS_FECHA_NOTA='Captura la fecha correspondiente al alta, reingreso, modificación o baja que estás presentando.';
/* Al elegir alta o baja se propone la fecha que ya tiene la ficha. No pisa lo escrito a mano ni la fecha ya guardada de ese mismo movimiento;
   la de un movimiento anterior sí se quita. En modificaciones de salario no se propone nada: la ficha no sabe cuándo fue. */
function imssProponeFecha(id){
  const w=WORKERS.find(x=>x.id===id),campo=$('imss-fecha'),nota=$('imss-fecha-nota');if(!w||!campo)return;
  const guardada=String(w.fecha_mov_imss||'').slice(0,10),clase=v=>String(v||'').split(' ')[0],mov=clase($('imss-mov').value);
  if(campo.value&&campo.value!==guardada&&campo.value!==campo._propuesta)return;
  const reingreso=String(w.fecha_reingreso||'').slice(0,10),baja=String(w.fecha_baja||'').slice(0,10);
  const traslado=window._IMSS_WORKER_EDIT?.traslado||''; // sólo si se llegó desde un traslado: ahí la fecha de alta de la ficha es la del centro anterior
  const propuesta=/^(ALTA|BAJA)$/.test(mov)&&traslado?traslado:mov==='ALTA'?reingreso||String(w.fecha_alta||'').slice(0,10):mov==='BAJA'&&(w.estatus==='BAJA'||baja>reingreso)?baja:'';
  const deOtroIngreso=mov!=='MODIFICACION'&&traslado>guardada||mov!=='MODIFICACION'&&reingreso&&guardada<reingreso&&!(mov==='ALTA'&&baja&&baja<reingreso&&guardada>baja);
  const conserva=mov==='SIN'||guardada&&mov===clase(w.movimiento_imss)&&!deOtroIngreso;
  campo.value=conserva?guardada:propuesta;campo._propuesta=conserva?null:propuesta;
  nota.textContent=!conserva&&propuesta?`Tomada de la ${traslado?'fecha del traslado':(mov==='BAJA'?'fecha de baja':reingreso?'fecha de reingreso':'fecha de alta')+' de su ficha'}: compárala con el acuse.`:IMSS_FECHA_NOTA;
}
function openIMSSWorker(id){
  if(!puedeEditarTrabajador()){toast('Tu usuario solo puede consultar.','err');return;}
  const w=WORKERS.find(x=>x.id===id);if(!w)return;
  const estados=['SIN MOVIMIENTO','ALTA PRESENTADA','ALTA CON ACUSE','MODIFICACION PRESENTADA','MODIFICACION CON ACUSE','BAJA PRESENTADA','BAJA CON ACUSE'];
  const mov=w.movimiento_imss||'SIN MOVIMIENTO';if(!estados.includes(mov))estados.push(mov);
  // La baja anotada es de un ingreso anterior: no se propone para el actual. Sin elegir otro movimiento se conserva lo guardado.
  const ingreso=String(w.fecha_reingreso||w.fecha_alta||'').slice(0,10),anterior=w.estatus!=='BAJA'&&/^BAJA/.test(mov)&&!!w.fecha_mov_imss&&!!ingreso&&String(w.fecha_mov_imss).slice(0,10)<ingreso;
  window._IMSS_WORKER_EDIT={id,updated_at:w.updated_at,anterior:anterior?{mov,fecha:w.fecha_mov_imss}:null};
  modal2(`<div class="m-head"><h2>🏥 Control IMSS · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal2()">×</button></div>
    <div class="m-body"><p class="wf-note">Gestiona aquí la presentación del movimiento y las excepciones patronales. Marcar “ALTA PRESENTADA” no exige subir el acuse: su archivo se controla por separado. No cambies fechas para ocultar un aviso.</p>
      <article class="wf-card"><h3>Movimiento afiliatorio</h3><div class="wf-grid">
        <div><label for="imss-mov">Estado del movimiento</label><select id="imss-mov" onchange="imssProponeFecha('${w.id}')">${anterior?'<option value="" selected>Elige el movimiento de este ingreso</option>':''}${estados.map(s=>`<option value="${esc(s)}" ${s===mov&&!anterior?'selected':''}>${esc(s)}</option>`).join('')}</select></div>
        <div><label for="imss-fecha">Fecha del movimiento IMSS</label><input type="date" id="imss-fecha" value="${anterior?'':esc(w.fecha_mov_imss||'')}" aria-describedby="imss-fecha-nota"><div class="fhint" id="imss-fecha-nota" aria-live="polite">${anterior?`Lo último anotado es ${esc(mov)} del ${esc(fmtD(w.fecha_mov_imss))}, de su ingreso anterior.`:IMSS_FECHA_NOTA}</div></div>
      </div><div style="margin-top:14px">${marcadoresIMSS(w)}</div></article>
      <details class="wf-optional" ${tieneRPpropio(w)?'open':''}><summary>Registro patronal propio y prima de riesgo · excepciones</summary><div class="wf-grid">
        <div><label for="imss-rp">Registro patronal propio</label><input id="imss-rp" maxlength="11" value="${esc(w.registro_patronal||'')}"><div class="fhint">Vacío = registro patronal del centro: ${esc(rpDe({...w,registro_patronal:null}))}.</div></div>
        <div><label for="imss-prima">Prima RT propia (%)</label><input type="number" step="0.00001" min="0" max="100" id="imss-prima" value="${esc(w.prima_rt??'')}"><div class="fhint">Vacío = prima del centro. Solo modifica si corresponde a su registro patronal.</div></div>
      </div></details>
    </div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" id="imss-save" onclick="saveIMSSWorker('${w.id}')">Guardar control IMSS</button></div>`,'lg');
}
async function saveIMSSWorker(id){
  if(!puedeEditarTrabajador()){toast('Tu usuario solo puede consultar.','err');return;}
  const w=WORKERS.find(x=>x.id===id),btn=$('imss-save');
  if(!w||!btn||btn.disabled||window._IMSS_WORKER_EDIT?.id!==id)return;
  const rp=$('imss-rp').value.trim().toUpperCase(),prima=$('imss-prima').value.trim(),previo=$('imss-mov').value?null:window._IMSS_WORKER_EDIT.anterior,fecha=previo?previo.fecha:$('imss-fecha').value,mov=previo?previo.mov:$('imss-mov').value;
  if(previo&&$('imss-fecha').value){toast('Elige el movimiento al que corresponde esa fecha.','err');$('imss-mov').focus();return;}
  if(rp&&!/^[A-Z]\d{10}$/.test(rp)){toast('Registro patronal inválido: una letra y diez dígitos.','err');$('imss-rp').focus();return;}
  if(prima!==''&&(!Number.isFinite(Number(prima))||Number(prima)<0||Number(prima)>100)){toast('La prima debe ser un porcentaje válido entre 0 y 100.','err');return;}
  if(fecha&&!fechaAcuseISO(fecha)){toast('Fecha del movimiento inválida.','err');return;}
  if(mov!=='SIN MOVIMIENTO'&&!fecha){toast('Indica la fecha de este movimiento para distinguirlo de altas o reingresos anteriores.','err');$('imss-fecha').focus();return;}
  const cambios={movimiento_imss:mov,fecha_mov_imss:fecha||null,registro_patronal:rp||null,prima_rt:prima!==''?Number(prima):null,actualizado_por:USER.email};
  const edita=window._IMSS_WORKER_EDIT;
  return unaVez(btn,async()=>{
    markWrite();
    const {data,error,repetido,ajeno}=await guardarCaptura('trabajadores',id,cambios,edita.updated_at,edita.enviados||(edita.enviados=[]),{filtro:q=>q.eq('obra_id',w.obra_id)});
    if(error){toast(ajeno?'No se guardó: la ficha cambió mientras tenías abierta esta ventana. Ciérrala, revisa la ficha y vuelve a capturarlo.':motivoNoGuardado(error),'err');return;}
    Object.assign(w,cambios,{updated_at:data[0].updated_at});
    // Desde «Qué sigue» o la baja registrada se vuelve a esa ventana; desde lo demás, a su ficha.
    closeModal2();renderTable();if($('modals').lastElementChild?._sigue)window.PLATINUM_FICHA?.actualizar?.(w);else openDetail(id);toast(repetido?'El control IMSS ya había quedado guardado.':'Control IMSS actualizado; los datos generales se conservaron.','ok');
  });
}
function sdiDiasVacaciones(ingreso,fecha){
  // Vacaciones de ley por años cumplidos, como los integra NOI; sin fecha de ingreso o antes del segundo aniversario, 12 días.
  const f=String(ingreso||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(f))return 12;
  const h=fecha||today(),n=h.slice(0,4)-f.slice(0,4)-(h.slice(5)<f.slice(5)?1:0);return n>1?diasVacaciones(n):12;
}
function sdiInicialSugerido(sd,ingreso,fecha){
  // Prestaciones de ley: aguinaldo de 15 días y prima de 25% sobre las vacaciones que tocan por antigüedad.
  // Es una sugerencia; mientras no cambie el SD, el SDI documentado de NOI se conserva al editar.
  return (Number(sd)*(1+(15+sdiDiasVacaciones(ingreso,fecha)*.25)/365)).toFixed(4);
}
function tabAssist(forzar=false,porFecha=false){ // porFecha: sólo cambió la fecha de ingreso o el periodo de pago, no el puesto
  if(!porFecha&&typeof funcionesAssist==='function')funcionesAssist(); // antes del tabulador: hay puestos con funciones y sin sueldo sugerido
  const tab=CFGEMP['tabulador']||{};
  const p=$('f-puesto').value.trim().toUpperCase();
  const sd=tab[p];
  if(!sd){if($('h-puesto'))$('h-puesto').textContent='Al elegir un puesto del tabulador, el salario se llena solo.';return;}
  const versionOriginal=$('worker-form-body')?.dataset?.workerId,anterior=WORKERS.find(w=>w.id===versionOriginal);
  const sdEl=$('f-sd'),sdiEl=$('f-sdi'),semEl=$('f-sal_semanal'),actual=Number(sdiEl.value),sdAnterior=Number(anterior?.sd);
  // Un campo «automático» está vacío o conserva la última sugerencia de esta captura; lo escrito a mano no se pisa.
  // Un importe borrado se propone al elegir puesto, no al corregir una fecha.
  const automatico=el=>el.value?el.dataset?.sugerido!=null&&el.value===el.dataset.sugerido:!porFecha;
  const sugerir=(el,v)=>{el.value=String(v);(el.dataset||(el.dataset={})).sugerido=el.value;};
  // El SD documentado de la ficha sí cambia con el puesto (cambio de puesto); uno escrito a mano en esta captura se conserva.
  const sdDocumentado=!!versionOriginal&&sdEl.value!==''&&Number(sdEl.value)===sdAnterior;
  if(!forzar&&!automatico(sdEl)&&!sdDocumentado&&Number(sdEl.value)!==Number(sd)){
    $('h-puesto').innerHTML=`<span style="color:var(--amber)">Se conservó el SD capturado ($${money(Number(sdEl.value))}); el tabulador de ${esc(p)} sugiere $${esc(sd)}.</span> <a href="#" onclick="event.preventDefault();tabAssist(true)">Aplicar el tabulador</a>`;
    return;
  }
  if(!porFecha)sugerir(sdEl,sd);
  const ingreso=$('f-fecha_reingreso')?.value||$('f-fecha_alta')?.value||'',sdiLey=sdiInicialSugerido(sd,ingreso);
  const vuelveAlDocumentado=!!versionOriginal&&Number(sd)===sdAnterior;
  // Una sugerencia del tabulador no sustituye el SDI documentado al editar; volver al salario de la ficha lo restaura.
  // SDI: libre si está vacío, conserva la sugerencia anterior o (al editar) el SDI documentado de la ficha; uno escrito a mano se conserva.
  const sdiLibre=automatico(sdiEl)||(!!versionOriginal&&sdiEl.value!==''&&Number(sdiEl.value)===Number(anterior?.sdi));
  let sdiAviso='';
  if(vuelveAlDocumentado&&automatico(sdiEl)&&Number(anterior?.sdi)>0)sdiEl.value=String(anterior.sdi);
  else if(sdiLibre&&(!versionOriginal||!actual||Number(sd)!==sdAnterior||!(Number(anterior?.sdi)>0)))sugerir(sdiEl,sdiLey);
  else if(!sdiLibre&&Number(sdiEl.value)!==Number(sdiLey))sdiAviso=` <span style="color:var(--amber)">Se conservó el SDI capturado ($${esc(sdiEl.value)}); la estimación con prestaciones de ley sería $${sdiLey}.</span>`;
  let nn;try{nn=sueldoNetoPeriodo(sd,sdiEl.value,trabajadorNominaFormulario());}catch(e){$('h-puesto').textContent=e.message;return;}
  // Salario del periodo: alta nueva o cambio de puesto con otro SD toman el neto del motor; el importe de la ficha
  // se conserva si el SD no cambia y un importe escrito a mano nunca se sustituye (se avisa la diferencia). Al corregir sólo la fecha,
  // un salario igual al de la ficha es el que se volvió a escribir: también se conserva.
  const semDoc=anterior?.sal_semanal!=null&&anterior.sal_semanal!==''?Number(anterior.sal_semanal).toFixed(2):'',semPrevio=semEl.value;
  let semAviso='';
  const otroPeriodo=!!versionOriginal&&trabajadorNominaFormulario().periodo_pago!==(anterior?.periodo_pago||'SEMANAL');
  if(vuelveAlDocumentado){if(automatico(semEl)){if(otroPeriodo)sugerir(semEl,nn.neto.toFixed(2));else if(semDoc)semEl.value=semDoc;}}
  else if(automatico(semEl)||(!porFecha&&versionOriginal&&semDoc&&Number(semPrevio)===Number(semDoc)))sugerir(semEl,nn.neto.toFixed(2));
  else if(semPrevio&&Number(semPrevio)!==Number(nn.neto.toFixed(2)))semAviso=` <span style="color:var(--amber)">Se conservó el salario del periodo capturado ($${money(Number(semPrevio))}); el tabulador sugiere $${money(nn.neto)}.</span>`;
  if(versionOriginal&&semDoc&&Number(semEl.value)!==Number(semDoc)&&!semAviso)semAviso=` Salario del periodo: $${money(Number(semDoc))} → ${semEl.value?'$'+money(Number(semEl.value)):'vacío'}.`;
  $('h-puesto').innerHTML=`<b>Tabulador aplicado:</b> SD $${sd} · SDI $${esc($('f-sdi').value)} · <b>${nn.periodo.toLowerCase()} NETO estimado $${money(nn.neto)}</b> = bruto $${money(nn.bruto)} − ISR $${money(nn.isr)}${nn.sub?` (ya con subsidio $${money(nn.sub)})`:''} − IMSS $${money(nn.imss)}. ${sdiAviso||`${versionOriginal&&Number(anterior?.sdi)>0&&Number(sdiEl.value)!==Number(anterior.sdi)?` <b>SDI: $${esc(anterior.sdi)} → $${esc(sdiEl.value)}.</b>`:''} El SDI nuevo es una estimación con prestaciones de ley (15 días de aguinaldo, ${sdiDiasVacaciones(ingreso)} de vacaciones y prima 25%); valida antigüedad, prestaciones y valor de NOI.`}${semAviso}`;
}
function cuentaModo(){
  const crear=$('f-cuenta-modo').value==='CREAR';
  const el=$('f-cuenta');
  // Al volver de CREAR se recupera el número que tenía el campo al salir, aunque fuera vacío.
  if(crear&&!el.disabled)el.dataset.previa=el.value;
  else if(!crear&&el.disabled&&!el.value)el.value=el.dataset.previa||'';
  el.disabled=crear;
  if(crear){el.value='';$('h-cuenta').textContent='Se marcará CUENTA: CREAR y entrará a la próxima requisición de tarjetas.';}
  else $('h-cuenta').textContent='';
}
/* ---------- v32: autorrelleno desde CURP / RFC ----------
   Catálogo oficial de RENAPO: posiciones 12-13 de la CURP = entidad de
   nacimiento. Es una tabla fija publicada por el gobierno, así que esto
   funciona 100% sin internet y sin depender de ningún servicio externo. */
const CURP_EDOS={AS:'AGUASCALIENTES',BC:'BAJA CALIFORNIA',BS:'BAJA CALIFORNIA SUR',CC:'CAMPECHE',
  CL:'COAHUILA',CM:'COLIMA',CS:'CHIAPAS',CH:'CHIHUAHUA',DF:'CIUDAD DE MEXICO',DG:'DURANGO',
  GT:'GUANAJUATO',GR:'GUERRERO',HG:'HIDALGO',JC:'JALISCO',MC:'MEXICO',MN:'MICHOACAN',
  MS:'MORELOS',NT:'NAYARIT',NL:'NUEVO LEON',OC:'OAXACA',PL:'PUEBLA',QT:'QUERETARO',
  QR:'QUINTANA ROO',SP:'SAN LUIS POTOSI',SL:'SINALOA',SR:'SONORA',TC:'TABASCO',
  TS:'TAMAULIPAS',TL:'TLAXCALA',VZ:'VERACRUZ',YN:'YUCATAN',ZS:'ZACATECAS',NE:'NACIDO EN EL EXTRANJERO'};
/* Lee todo lo que la CURP contiene de forma determinista. No adivina nada:
   si un dato no está en la CURP, regresa vacío. */
function datosDeCurp(c){
  c=String(c||'').toUpperCase().replace(/\s/g,'');
  const out={fecha:'',genero:'',edo:'',rfcBase:''};
  if(!/^[A-Z]{4}\d{6}/.test(c))return out;
  const yy=+c.slice(4,6),mm=c.slice(6,8),dd=c.slice(8,10);
  // el siglo se decide por el carácter 17: dígito = 1900s, letra = 2000s (regla RENAPO)
  const c17=c[16]||'';
  const siglo=/[A-Z]/.test(c17)?2000:(c17?1900:(yy<=(new Date().getFullYear()%100)?2000:1900));
  const yyyy=siglo+yy;
  const f=`${yyyy}-${mm}-${dd}`;
  const d=new Date(f+'T12:00');
  if(!isNaN(d)&&d.getDate()===+dd&&d.getMonth()+1===+mm)out.fecha=f;
  if(c.length>=11)out.genero=c[10]==='H'?'MASCULINO':(c[10]==='M'?'FEMENINO':'');
  if(c.length>=13)out.edo=CURP_EDOS[c.slice(11,13)]||'';
  if(c.length>=10)out.rfcBase=c.slice(0,10); // los 10 primeros de la CURP = los 10 del RFC (persona física)
  return out;
}
function curpAssist(){
  const c=$('f-curp').value.toUpperCase().replace(/\s/g,'');$('f-curp').value=c;
  const d=datosDeCurp(c);
  const puestos=[];
  // Automático = vacío, valor predeterminado (data-default, p. ej. HIDALGO) o la última sugerencia tomada de la CURP.
  // Lo escrito o elegido a mano NUNCA se pisa: sólo se avisa la diferencia con un enlace para usar el de la CURP.
  const automatico=el=>!String(el.value||'').trim()||el.hasAttribute('data-default')||(el.dataset.sugerido!=null&&el.value===el.dataset.sugerido);
  const nd=v=>{v=String(v||'').trim().toUpperCase();return {HOMBRE:'MASCULINO',MUJER:'FEMENINO'}[v]||v;},igual=(a,b)=>nd(a)===nd(b);
  const derivar=(id,v,etiqueta)=>{
    const el=$('f-'+id),h=$('h-'+id);if(!el||!v)return;
    if(igual(el.value,v)&&!el.hasAttribute('data-default')){if(h)h.innerHTML='<span style="color:var(--green)">✔ Coincide con la CURP.</span>';return;}
    if(automatico(el)){
      el.value=v;el.dataset.sugerido=el.value;el.removeAttribute('data-default');puestos.push(etiqueta);
      if(h)h.innerHTML='<span style="color:var(--green)">✔ Tomado de la CURP.</span>';
    }else if(h)h.innerHTML=`<span class="bad">⚠ La CURP indica <b>${esc(v)}</b>. <a href="#" onclick="event.preventDefault();curpUsarDato('${id}')">Usar el de la CURP</a></span>`;
  };
  derivar('fecha_nacimiento',d.fecha?isoADMY(d.fecha):'','fecha de nacimiento');
  derivar('genero',d.genero,'género');
  derivar('edo_nacimiento',d.edo,'estado de nacimiento');
  const elRfc=$('f-rfc');
  if(d.rfcBase&&elRfc&&automatico(elRfc)&&elRfc.value!==d.rfcBase){
    elRfc.value=d.rfcBase;elRfc.dataset.sugerido=d.rfcBase;
    $('h-rfc').innerHTML='<span style="color:var(--amber)">Se llenaron los 10 primeros del RFC desde la CURP. <b>Falta la homoclave (3 caracteres)</b> — cópiala de la Constancia de Situación Fiscal.</span>';
    valMark('rfc',true);
  }else if(elRfc&&String(elRfc.value||'').trim()&&!(elRfc.dataset.sugerido!=null&&elRfc.value===elRfc.dataset.sugerido))rfcAssist();
  $('h-curp').innerHTML=puestos.length
    ?`<span style="color:var(--green)">✔ Se llenó solo: ${puestos.join(', ')}.</span>`
    :'18 caracteres. Llena fecha de nacimiento, género y estado de nacimiento automáticamente.';
  valMark('curp',c===''||RX.curp.test(c));
  actualizarEdadFormulario();
}
/* Acción explícita del usuario: reemplaza un dato con el que indica la CURP. */
function curpUsarDato(id){
  const d=datosDeCurp($('f-curp')?.value),v={fecha_nacimiento:d.fecha?isoADMY(d.fecha):'',genero:d.genero,edo_nacimiento:d.edo}[id],el=$('f-'+id);
  if(!el||!v)return;
  el.value=v;el.dataset.sugerido=v;el.removeAttribute('data-default');
  if($('h-'+id))$('h-'+id).innerHTML='<span style="color:var(--green)">✔ Corregido con la CURP.</span>';
  if($('worker-form-body'))$('worker-form-body').dataset.dirty='1';
  actualizarResumenFormulario();
}
function actualizarEdadFormulario(){
  const salida=$('wf-edad');
  if(salida){const e=edad(dmyAiso($('f-fecha_nacimiento').value));salida.textContent='Edad (calculada): '+(e===''?'—':e+' años');}
}
/* Cruza el RFC contra la CURP: la fecha de nacimiento debe coincidir. */
function rfcAssist(){
  const r=$('f-rfc').value.toUpperCase().replace(/\s/g,'');$('f-rfc').value=r;
  const c=String($('f-curp').value||'').toUpperCase();
  let msg='13 caracteres con homoclave.';
  const mR=r.match(/^[A-ZÑ&]{3,4}(\d{6})/);
  if(mR){
    const f=`${mR[1].slice(0,2)}-${mR[1].slice(2,4)}-${mR[1].slice(4,6)}`;
    const mC=c.match(/^[A-Z]{4}(\d{6})/);
    if(mC&&mC[1]!==mR[1])msg='<span class="bad">⚠ La fecha de nacimiento del RFC no coincide con la de la CURP. Revisa cuál está mal antes de guardar.</span>';
    else if(r.length<12)msg=`<span style="color:var(--amber)">Falta la homoclave: un RFC de persona física lleva 13 caracteres.</span>`;
    else msg=`<span style="color:var(--green)">✔ RFC consistente con la CURP (nac. ${f}).</span>`;
  }
  $('h-rfc').innerHTML=msg;
  valMark('rfc',r===''||RX.rfc.test(r));
}
/* ---------- v32: asistente de dirección en formato oficial SEPOMEX ----------
   Todo el procesamiento es local: normaliza abreviaturas y arma el domicilio
   en el orden que pide Correos de México. NO consulta ningún servicio externo. */
const DIR_ABREV=[[/\bC\.?\s+(?=[A-ZÑ])/g,'CALLE '],[/\bAV(?:DA|E)?\.?\s+/g,'AVENIDA '],
  [/\bBLVD?\.?\s+/g,'BOULEVARD '],[/\bCDA\.?\s+/g,'CERRADA '],[/\bPRIV\.?\s+/g,'PRIVADA '],
  [/\bAND\.?\s+/g,'ANDADOR '],[/\bCARR\.?\s+/g,'CARRETERA '],[/\bPROL\.?\s+/g,'PROLONGACION '],
  [/\bFRACC\.?\s+/g,'FRACCIONAMIENTO '],[/\bMZ(?:A|NA)?\.?\s*/g,'MANZANA '],[/\bLT(?:E)?\.?\s*/g,'LOTE '],
  [/\bNO\.?\s*(?=\d)/g,'NUM. '],[/\bNUM(?:ERO)?\.?\s*(?=\d)/g,'NUM. '],[/#\s*/g,'NUM. '],
  [/\bS\/N\b/g,'SIN NUMERO'],[/\bINT\.?\s*/g,'INTERIOR '],[/\bEXT\.?\s*/g,'EXTERIOR ']];
function normalizaDir(s){
  let t=String(s||'').toUpperCase()
    .replace(/[ÁÀÄÂ]/g,'A').replace(/[ÉÈËÊ]/g,'E').replace(/[ÍÌÏÎ]/g,'I')
    .replace(/[ÓÒÖÔ]/g,'O').replace(/[ÚÙÜÛ]/g,'U')
    .replace(/\s+/g,' ').trim();
  DIR_ABREV.forEach(([rx,rep])=>{t=t.replace(rx,rep);});
  return t.replace(/\s+/g,' ').replace(/\s+,/g,',').trim();
}
function openDireccionAsistente(){
  const actual=String($('f-direccion').value||'');
  // intento de separar lo que ya está capturado (best effort, el usuario corrige)
  const cpM=actual.match(/\b(\d{5})\b/);
  const colM=actual.match(/COL(?:ONIA)?\.?\s+([^,]+)/i);
  const partes=actual.split(',').map(s=>s.trim()).filter(Boolean);
  // El estado sale de la dirección guardada, nunca del estado de nacimiento.
  const edo=partes.slice(1).reverse().map(normalizaDir).find(p=>Object.values(CURP_EDOS).includes(p))||(actual.trim()?'':'HIDALGO');
  modal2(`
    <div class="m-head"><h2>🏠 Asistente de dirección · formato oficial</h2><button class="x" onclick="closeModal2()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px;font-size:12.5px">Captura por partes y la app arma el domicilio en el <b>orden oficial de Correos de México</b> (calle y número → colonia → C.P., municipio, estado), con las abreviaturas normalizadas (AV. → AVENIDA, COL. → COLONIA, etc.). Todo se procesa en tu computadora: <b>no se consulta ningún servicio externo</b>.</p>
      <div class="grid" style="grid-template-columns:2fr 1fr 1fr">
        <div><label>Calle / vialidad *</label><input id="da-calle" value="${esc(partes[0]||'')}" placeholder="CALLE HIDALGO"></div>
        <div><label>Número exterior</label><input id="da-ext" placeholder="45"></div>
        <div><label>Número interior</label><input id="da-int" placeholder="3-B"></div>
      </div>
      <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:8px">
        <div><label>Colonia / asentamiento *</label><input id="da-col" value="${esc(colM?colM[1]:'')}" placeholder="CENTRO"></div>
        <div><label>Localidad (opcional)</label><input id="da-loc" placeholder="solo si es distinta al municipio"></div>
      </div>
      <div class="grid" style="grid-template-columns:.6fr 1fr 1fr;margin-top:8px">
        <div><label>C.P. *</label><input id="da-cp" maxlength="5" value="${esc(cpM?cpM[1]:String($('f-cp').value||''))}"></div>
        <div><label>Municipio / alcaldía *</label><input id="da-mun" placeholder="PACHUCA DE SOTO"></div>
        <div><label>Estado *</label><input id="da-edo" value="${esc(edo)}"></div>
      </div>
      <div style="margin-top:14px"><label>Vista previa (formato oficial)</label>
        <div id="da-prev" style="background:var(--blue-bg);border-radius:8px;padding:12px 14px;font-family:Consolas,monospace;font-size:12.5px;white-space:pre-line;min-height:44px"></div></div>
      <div class="fhint" style="margin-top:8px">El C.P. no se puede deducir solo de la calle sin un servicio de mapas de paga; tómalo del recibo de luz/agua del trabajador o consúltalo en <a href="https://www.correosdemexico.gob.mx/SSLServicios/ConsultaCP/Descarga.aspx" target="_blank">el buscador oficial de Correos de México</a>.</div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal2()">Cancelar</button>
      <button class="btn dark" onclick="aplicarDireccion()">💾 Usar esta dirección</button>
    </div>`,'md');
  ['da-calle','da-ext','da-int','da-col','da-loc','da-cp','da-mun','da-edo'].forEach(id=>{
    if($(id))$(id).addEventListener('input',dirPreview);
  });
  dirPreview();
}
function dirTexto(){
  const g=id=>normalizaDir(($(id)&&$(id).value)||'');
  const calle=g('da-calle'),ext=g('da-ext'),int=g('da-int'),col=g('da-col'),
        loc=g('da-loc'),cp=(($('da-cp')&&$('da-cp').value)||'').replace(/\D/g,''),
        mun=g('da-mun'),edo=g('da-edo');
  const l1=[calle,ext?'NUM. '+ext:'',int?'INTERIOR '+int:''].filter(Boolean).join(' ');
  const l2=col?'COLONIA '+col.replace(/^COLONIA\s+/,''):'';
  const l3=[cp?'C.P. '+cp:'',loc,mun,edo].filter(Boolean).join(', ');
  return [l1,l2,l3].filter(Boolean).join(', ');
}
function dirPreview(){
  const t=dirTexto();
  $('da-prev').textContent=t||'(captura los datos y aquí verás el formato oficial)';
}
function aplicarDireccion(){
  const t=dirTexto();
  if(!t){toast('Captura al menos la calle.','err');return;}
  const cp=(($('da-cp')&&$('da-cp').value)||'').replace(/\D/g,'');
  if(cp&&cp.length!==5){toast('El C.P. lleva 5 dígitos. Complétalo o déjalo vacío.','err');$('da-cp').focus();return;}
  if($('f-direccion'))$('f-direccion').value=t;
  if($('f-cp'))$('f-cp').value=cp;
  if($('worker-form-body')){$('worker-form-body').dataset.dirty='1';actualizarResumenFormulario();}
  closeModal2();
  toast('Dirección aplicada en formato oficial.','ok');
}
/* ---------- v32: autorrelleno masivo de los trabajadores YA capturados ---------- */
/* El estado de nacimiento como lo escribe RENAPO: sin acentos y con los nombres equivalentes de uso común. */
function edoNacimientoComparable(v){
  const t=String(v||'').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f.]/g,'').replace(/\s+/g,' ').trim();
  return {CDMX:'CIUDAD DE MEXICO','DISTRITO FEDERAL':'CIUDAD DE MEXICO',DF:'CIUDAD DE MEXICO','ESTADO DE MEXICO':'MEXICO','EDO DE MEXICO':'MEXICO',EDOMEX:'MEXICO','COAHUILA DE ZARAGOZA':'COAHUILA',
    'MICHOACAN DE OCAMPO':'MICHOACAN','VERACRUZ DE IGNACIO DE LA LLAVE':'VERACRUZ','QUERETARO DE ARTEAGA':'QUERETARO',QROO:'QUINTANA ROO',NL:'NUEVO LEON',SLP:'SAN LUIS POTOSI'}[t]||t;
}
/* La CURP podría ser de otra persona: su fecha no coincide con la del RFC ni con el año del NSS. */
function curpSospechosa(w){
  const c=String(w.curp||'').toUpperCase(),rfc=String(w.rfc||'').toUpperCase(),nss=String(w.nss||'');
  if(RX.rfc.test(rfc)&&rfc.length===13&&rfc.slice(4,10)!==c.slice(4,10))return 'Su RFC tiene otra fecha de nacimiento: revisa que la CURP sea suya.';
  if(RX.nss.test(nss)&&!RX.rfc.test(rfc)&&nss.slice(4,6)!==c.slice(4,6))return 'Su NSS indica otro año de nacimiento: revisa que la CURP sea suya.';
  return '';
}
async function openAutorrellenar(){
  window._AUTOF={vacios:[],discrep:[]};
  toast('Revisando expedientes...');
  const {data:tw,error}=await leerPorEmpresa('trabajadores','*',q=>q.eq('eliminado',false));
  if(error){toast('Error: '+error.message,'err');return;}
  const vacios=[],discrep=[];
  (tw||[]).forEach(w=>{
    if(!w.curp||!RX.curp.test(String(w.curp).toUpperCase()))return;
    const d=datosDeCurp(w.curp),sospecha=curpSospechosa(w);
    const upd={},dif={};
    if(d.fecha&&!w.fecha_nacimiento)upd.fecha_nacimiento=d.fecha;
    else if(d.fecha&&w.fecha_nacimiento&&String(w.fecha_nacimiento).slice(0,10)!==d.fecha)dif.fecha_nacimiento=[String(w.fecha_nacimiento).slice(0,10),d.fecha];
    if(d.genero&&!String(w.genero||'').trim())upd.genero=d.genero;
    else if(d.genero&&({HOMBRE:'MASCULINO',MUJER:'FEMENINO'}[String(w.genero).trim().toUpperCase()]||String(w.genero).trim().toUpperCase())!==d.genero)dif.genero=[w.genero,d.genero];
    if(d.edo&&!String(w.edo_nacimiento||'').trim())upd.edo_nacimiento=d.edo;
    else if(d.edo&&edoNacimientoComparable(w.edo_nacimiento)!==d.edo)dif.edo_nacimiento=[w.edo_nacimiento,d.edo];
    if(Object.keys(upd).length)vacios.push({w,upd,sospecha});
    if(Object.keys(dif).length)discrep.push({w,dif,sospecha,upd:Object.fromEntries(Object.entries(dif).map(([k,v])=>[k,v[1]]))});
  });
  window._AUTOF={vacios,discrep};
  const sinCurp=(tw||[]).filter(w=>!w.curp||!RX.curp.test(String(w.curp).toUpperCase())).length;
  const etq={fecha_nacimiento:'Fecha nac.',genero:'Género',edo_nacimiento:'Edo. nacimiento'};
  const quien=(c,modo,i)=>`<label style="display:flex;gap:8px;align-items:flex-start;margin:0;text-transform:none"><input type="checkbox" id="af-${modo}-${i}" style="width:18px;height:18px;flex:none;margin:1px 0 0" ${c.sospecha||modo==='discrep'?'':'checked'}><span><b>${esc(fullName(c.w))}</b><br><span style="color:var(--mut);font-size:11px">${esc(c.w.curp)}</span>${c.sospecha?`<br><span style="color:var(--red);font-size:11px">⚠ ${esc(c.sospecha)}</span>`:''}</span></label>`;
  modal(`
    <div class="m-head"><h2>🪄 Autorrellenar desde CURP · todas las obras</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px;font-size:12.5px">Lee la CURP (dato oficial de RENAPO) de cada trabajador capturado. Los <b>campos vacíos</b> se llenan sin riesgo; las <b>discrepancias</b> se listan aparte porque implican <u>corregir</u> un dato ya guardado, y ahí decides tú.</p>
      ${sinCurp?`<div class="fhint" style="margin-bottom:10px">${sinCurp} trabajador(es) no tienen CURP válida capturada y no se pueden completar así.</div>`:''}

      <div class="sect">1 · Campos vacíos por llenar (${vacios.length})</div>
      ${vacios.length?`
        <div class="imp-row head" style="grid-template-columns:2fr 1fr 1fr 1.2fr"><span>Trabajador</span><span>Fecha nac.</span><span>Género</span><span>Edo. nacimiento</span></div>
        <div style="max-height:220px;overflow:auto">
        ${vacios.map((c,i)=>`<div class="imp-row" style="grid-template-columns:2fr 1fr 1fr 1.2fr">
          ${quien(c,'vacios',i)}
          <span style="color:var(--green)">${c.upd.fecha_nacimiento?fmtD(c.upd.fecha_nacimiento):'—'}</span>
          <span style="color:var(--green)">${esc(c.upd.genero||'—')}</span>
          <span style="color:var(--green)">${esc(c.upd.edo_nacimiento||'—')}</span>
        </div>`).join('')}
        </div>`:'<div class="empty">Nada pendiente por llenar.</div>'}

      <div class="sect">2 · Discrepancias con la CURP (${discrep.length})</div>
      ${discrep.length?`
        <div style="background:var(--amber-bg);border-radius:8px;padding:10px 13px;margin-bottom:10px;font-size:12.5px;line-height:1.6">
          Estos expedientes tienen un dato distinto al que dice su CURP. Ojo: hasta la versión anterior el campo
          <b>Edo. nacimiento venía precargado con "HIDALGO"</b> en las altas nuevas, así que es normal que aparezcan
          varios así aunque el trabajador haya nacido en otro estado. <b>Aplicar la corrección sobrescribe</b> el dato
          guardado con el de la CURP. <b>Marca sólo a quien ya revisaste.</b>
        </div>
        <div class="imp-row head" style="grid-template-columns:2fr 1.2fr 1.6fr"><span>Trabajador</span><span>Campo</span><span>Guardado → CURP</span></div>
        <div style="max-height:240px;overflow:auto">
        ${discrep.map((c,i)=>Object.entries(c.dif).map(([k,v],n)=>`<div class="imp-row" style="grid-template-columns:2fr 1.2fr 1.6fr">
          ${n?'<span></span>':quien(c,'discrep',i)}
          <span>${etq[k]||k}</span>
          <span><span style="color:var(--red)">${esc(k==='fecha_nacimiento'?fmtD(v[0]):v[0])||'(vacío)'}</span> → <b style="color:var(--green)">${esc(k==='fecha_nacimiento'?fmtD(v[1]):v[1])}</b></span>
        </div>`).join('')).join('')}
        </div>`:'<div class="empty">Ninguna discrepancia: todo coincide con las CURP.</div>'}
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      ${puedeEditarTrabajador()&&vacios.length?`<button class="btn dark" onclick="unaVez(this,()=>aplicarAutorrellenar('vacios'))">Llenar los marcados</button>`:''}
      ${puedeEditarTrabajador()&&discrep.length?`<button class="btn danger" onclick="unaVez(this,()=>aplicarAutorrellenar('discrep'))">Corregir los marcados con la CURP</button>`:''}
    </div>`,'lg');
}
async function aplicarAutorrellenar(modo){
  if(!exigeEdicion())return;
  const lote=((window._AUTOF||{})[modo]||[]).filter((c,i)=>$(`af-${modo}-${i}`)?.checked);
  if(!lote.length){toast('Marca al menos a una persona.','err');return;}
  const msg=modo==='discrep'
    ? `Se van a SOBRESCRIBIR datos ya guardados en ${lote.length} expediente(s) con lo que dice su CURP.\n\nEsta acción sí reemplaza información existente. ¿Continuar?`
    : `Se van a completar ${lote.length} expediente(s) con los datos de su CURP.\n\nSolo se llenan campos vacíos; nada se sobrescribe. ¿Continuar?`;
  if(!confirm(msg))return;
  markWrite();
  let ok=0,causa='';const fallas=[];
  for(const c of lote){
    // Sólo si la ficha sigue igual a como se revisó: no pisa lo que otra persona capturó mientras tanto.
    const fallo=await guardadoSinConfirmar(sb.from('trabajadores').update({...c.upd,actualizado_por:USER.email}).eq('id',c.w.id).eq('updated_at',c.w.updated_at));
    if(fallo){fallas.push(fullName(c.w));if(!/^no se guardó: el registro cambió/.test(fallo))causa=typeof textoError==='function'?textoError(fallo):fallo;}else ok++;
  }
  closeModal();
  toast(`${ok} expediente(s) ${modo==='discrep'?'corregidos':'completados'}.${fallas.length?` No se guardó: ${fallas.slice(0,5).join(', ')}${fallas.length>5?` y ${fallas.length-5} más`:''}. ${causa||'Su ficha cambió mientras la revisabas o tu usuario no puede modificarla.'}`:''}`,fallas.length?'err':'ok');
  await loadObraData(OBRA.id);
}
function clabeAssist(){
  const c=$('f-clabe').value.replace(/\D/g,'');$('f-clabe').value=c;
  if(RX.clabe.test(c)){
    const b=bankFromClabe(c),el=$('f-banco');
    // Automático = vacío, predeterminado (BBVA o el que indicaba la CLABE guardada) o la última detección; lo escrito a mano se conserva.
    const actual=String(el.value||'').trim().toUpperCase(),automatico=!actual||el.hasAttribute('data-default')||(el.dataset.sugerido!=null&&el.value===el.dataset.sugerido)||actual===b;
    if(b&&!automatico){$('h-banco').innerHTML=`<span class="bad">⚠ La CLABE corresponde a ${esc(b)}; se conservó el banco capturado (${esc(el.value)}). <a href="#" onclick="event.preventDefault();clabeUsarBanco()">Usar ${esc(b)}</a></span>`;}
    else if(b){el.value=b;el.dataset.sugerido=b;el.removeAttribute('data-default');
      // La nota «CUENTA <banco>» que agregó una detección anterior se retira si la CLABE cambia de banco; el resto del texto no se toca.
      const o=$('f-observaciones'),previa=o.dataset.notaBanco;
      if(previa&&previa!=='CUENTA '+b&&o.value.includes(previa)){o.value=o.value.replace(' | '+previa,'').replace(previa+' | ','').replace(previa,'').trim();delete o.dataset.notaBanco;}
      if(b!=='BBVA'){$('h-banco').innerHTML=`<span class="bad">Banco distinto a BBVA (${b}). Se anotará en observaciones.</span>`;
        if(!o.value.toUpperCase().includes(b)){o.value=(o.value?o.value+' | ':'')+'CUENTA '+b;o.dataset.notaBanco='CUENTA '+b;}
      } else $('h-banco').textContent='Detectado por la CLABE.';
    } else {$('h-banco').innerHTML='<span class="bad">CLABE de banco no identificado. Escribe el banco y anótalo en observaciones.</span>';}
  }
  valMark('clabe',c===''||RX.clabe.test(c));
}
/* Acción explícita del usuario: usar el banco que indica la CLABE. */
function clabeUsarBanco(){
  const el=$('f-banco');if(!el)return;
  el.value='';clabeAssist();
  if($('worker-form-body'))$('worker-form-body').dataset.dirty='1';
  actualizarResumenFormulario();
}
function valMark(id,ok){const el=$('f-'+id);if(el)el.classList.toggle('err',!ok);}
function collectForm(){
  const g=id=>($('f-'+id)?$('f-'+id).value.trim():'');
  const anterior=WORKERS.find(w=>w.id===$('worker-form-body')?.dataset.workerId);
  const docs={...(anterior?.docs||{})};DOCS.forEach(k=>docs[k]=$('doc-'+k.replace(/[^A-Z]/g,'')).value);
  const crear=$('f-cuenta-modo').value==='CREAR';
  const out={
    obra_id:$('f-obra_id').value, contratista:g('contratista').toUpperCase(),
    id_cuadrilla:($('f-id_cuadrilla')&&$('f-id_cuadrilla').value)||null,
    no_trab:g('no_trab')?parseInt(g('no_trab')):null,
    puesto:g('puesto').toUpperCase(), turno:$('f-turno').value,
    funciones:g('funciones').toUpperCase(), fecha_alta:g('fecha_alta')||null, semana_ingreso:g('semana_ingreso').toUpperCase(),
    periodo_pago:$('f-periodo_pago').value,
    tipo_contrato:$('f-tipo_contrato').value, fecha_fin_contrato:g('fecha_fin_contrato')||null,
    sd:g('sd')?parseFloat(g('sd')):null, sdi:g('sdi')?parseFloat(g('sdi')):null, sal_semanal:g('sal_semanal')?parseFloat(g('sal_semanal')):null,
    primer_apellido:g('primer_apellido').toUpperCase(), segundo_apellido:g('segundo_apellido').toUpperCase(), nombres:g('nombres').toUpperCase(),
    curp:g('curp').toUpperCase(), rfc:g('rfc').toUpperCase(), nss:g('nss'),
    fecha_nacimiento:(dmyAiso(g('fecha_nacimiento'))||(/^\d{4}-\d{2}-\d{2}/.test(g('fecha_nacimiento'))?g('fecha_nacimiento').slice(0,10):null)), genero:$('f-genero').value,
    estado_civil:$('f-estado_civil').value, escolaridad:$('f-escolaridad').value,
    nacionalidad:g('nacionalidad').toUpperCase(), edo_nacimiento:g('edo_nacimiento').toUpperCase(),
    direccion:g('direccion').toUpperCase(), cp:g('cp'), telefono:g('telefono').replace(/\D/g,''), correo:g('correo').toLowerCase(),
    beneficiario:g('beneficiario').toUpperCase(),
    cuenta:crear?'CREAR':g('cuenta'), clabe:g('clabe'), banco:g('banco').toUpperCase()||'BBVA',
    forma_pago:$('f-forma_pago').value, observaciones:g('observaciones').toUpperCase(),
    docs, drive_link:g('drive_link')
  };
  // SIROC sólo si el centro elegido tiene división por SIROC; en los demás se limpia.
  if($('f-siroc'))out.siroc=$('f-siroc').value||null;else if(anterior?.siroc)out.siroc=null;
  // IMSS se administra en la ficha. Editar datos generales no borra ni
  // sobrescribe movimientos/registro patronal existentes (ni concurrentes).
  if($('f-movimiento_imss'))out.movimiento_imss=$('f-movimiento_imss').value;
  else if(!anterior)out.movimiento_imss='SIN MOVIMIENTO';
  if($('f-fecha_mov_imss'))out.fecha_mov_imss=g('fecha_mov_imss')||null;
  // edición de baja (solo si el formulario los muestra)
  if($('f-fecha_baja'))out.fecha_baja=g('fecha_baja')||null;
  if($('f-monto_finiquito'))out.monto_finiquito=g('monto_finiquito')?parseFloat(g('monto_finiquito')):null;
  // Sin motivo registrado no se inventa uno: queda como estaba hasta que se elija.
  if($('f-motivo_baja')&&($('f-motivo_baja').value||!anterior?.motivo_baja))out.motivo_baja=$('f-motivo_baja').value||(anterior?.motivo_baja??null);
  // fecha de reingreso editable (solo al editar; vacío = quitarla)
  if($('f-fecha_reingreso'))out.fecha_reingreso=g('fecha_reingreso')||null;
  // registro patronal / prima RT PROPIOS del trabajador (override; vacío = usa el de la obra)
  if($('f-rp_trab'))out.registro_patronal=g('rp_trab').toUpperCase()||null;
  if($('f-prima_trab'))out.prima_rt=g('prima_trab')!==''?parseFloat(g('prima_trab')):null;
  // datos del beneficiario (solo si el formulario los muestra = nuevas altas)
  if($('f-benef_parentesco'))out.benef_parentesco=g('benef_parentesco').toUpperCase()||null;
  if($('f-benef_telefono'))out.benef_telefono=g('benef_telefono').replace(/\D/g,'')||null;
  if($('f-benef_porcentaje'))out.benef_porcentaje=g('benef_porcentaje')!==''?parseFloat(g('benef_porcentaje')):null;
  if(OBRA?.empresa_codigo==='PLATINUM')Object.assign(out,camposContratoTrabajador(out,OBRA));
  return out;
}
/* NSS del IMSS: 11 dígitos; el último es verificador (módulo 10, mismo algoritmo de Luhn). Posiciones 5–6 = año de
   nacimiento en la gran mayoría de los casos (hay excepciones reales: sólo se advierte). */
function nssDigitoOk(nss){
  if(!/^\d{11}$/.test(String(nss||'')))return false;
  let s=0;for(let i=0;i<10;i++){let d=Number(nss[i]);if(i%2===1){d*=2;if(d>9)d-=9;}s+=d;}
  return (10-s%10)%10===Number(nss[10]);
}
/* Otra persona (CURP distinta) con el mismo NSS en el padrón cargado. Registros sin CURP (históricos) no bloquean. */
function nssDeOtraPersona(w,editId,personal=WORKERS){
  const nss=String(w.nss||'').trim(),curp=String(w.curp||'').trim().toUpperCase();
  if(!nss||!curp)return null;
  return (personal||[]).find(x=>x.id!==editId&&!x.eliminado&&String(x.nss||'').trim()===nss&&x.curp&&String(x.curp).trim().toUpperCase()!==curp)||null;
}
/* R-2 (09/12/2026): la cuenta o CLABE con la que se dispersa no puede ser de OTRA persona (CURP distinta, ACTIVO o PENDIENTE,
   en cualquier centro). La RLS limita lo que ve un capturista, así que lo decide el servidor (trabajador_cuenta_duplicada):
   sólo devuelve conteos y, como mucho, el nombre de un centro visible. Devuelve {campo,mensaje} si NO se debe guardar,
   también cuando no se pudo comprobar (red o función no disponible): nunca se guarda sin la comprobación. */
async function cuentaDeOtraPersona(w,editId){
  const cuenta=/^\d{8,20}$/.test(String(w.cuenta||''))?String(w.cuenta):'',clabe=RX.clabe.test(String(w.clabe||''))?String(w.clabe):'';
  const prev=editId?WORKERS.find(x=>x.id===editId):null;
  if(w.forma_pago!=='TRANSFERENCIA'||(!cuenta&&!clabe)||prev?.estatus==='BAJA')return null;
  let r;
  try{
    const {data,error}=await sb.rpc('trabajador_cuenta_duplicada',{p_trabajador_id:editId||null,p_curp:w.curp||'',p_cuenta:cuenta,p_clabe:clabe});
    if(error)throw error;
    r=data||{};
  }catch(e){
    return {campo:clabe?'clabe':'cuenta',mensaje:`No se pudo comprobar que la ${clabe?'CLABE':'cuenta'} no pertenezca a otro trabajador (${typeof textoError==='function'?textoError(e):e?.message||e}). No se guardó; tu captura sigue abierta. Revisa la conexión e intenta guardar otra vez.`};
  }
  const donde=r.centro?` (centro ${r.centro})`:' (en un centro que no tienes asignado)';
  for(const [campo,dato,n] of [['clabe','La CLABE '+clabe,Number(r.clabe)],['cuenta','La cuenta '+cuenta,Number(r.cuenta)]])
    if(n>0)return {campo,mensaje:`${dato} ya está registrada a ${n>1?n+' trabajadores':'otro trabajador'} ACTIVO o PENDIENTE con otra CURP${donde}. Cada persona cobra en su propia cuenta: verifica la carátula o el estado de cuenta. No se guardó.`};
  return null;
}
/* Selector del SIROC en el alta/edición: sólo aparece si el centro elegido tiene catálogo de SIROC. */
function sirocCampoFormulario(obraId,actual){
  const cat=typeof sirocsObra==='function'?sirocsObra(obraId):[];if(!cat.length)return '';
  return `<label>SIROC</label><select id="f-siroc"><option value="">Selecciona…</option>${cat.map(s=>`<option value="${esc(s.clave)}" ${actual===s.clave?'selected':''}>${esc(s.nombre)}${s.registro?' · '+esc(s.registro):''}</option>`).join('')}</select><div class="fhint">Registro de obra IMSS (SIROC) al que pertenece; separa su nómina dentro del centro.</div>`;
}
function sirocFormularioRefresca(){
  const el=$('f-siroc-wrap');if(!el)return;
  const actual=$('f-siroc')?.value||'';el.innerHTML=sirocCampoFormulario($('f-obra_id')?.value,actual);
  wfEtiquetarCampos();actualizarResumenFormulario();
}
/* El año del NSS y el de la CURP suelen coincidir. Sólo es un aviso: hay excepciones reales. */
function avisoAnioNss(w){
  const nss=String(w?.nss||'').trim(),curp=String(w?.curp||'').trim().toUpperCase();
  return RX.nss.test(nss)&&RX.curp.test(curp)&&nss.slice(4,6)!==curp.slice(4,6)?`El NSS indica año de nacimiento ${nss.slice(4,6)} y la CURP ${curp.slice(4,6)}. Puede ser correcto (hay excepciones), pero verifica que el NSS sea de esta persona.`:'';
}
function validateWorker(w,editId,{marcar=true}={}){
  // errs = BLOQUEAN el guardado (datos con formato inválido, duplicados).
  // warns = solo ADVIERTEN; el usuario puede guardar de todos modos (casos
  // reales y válidos, como una CURP y un RFC con inicio distinto).
  const errs=[], warns=[], campos=[];
  // campos[i] = campo del error errs[i]: el formulario lleva el foco y el mensaje a ese campo.
  // marcar=false: sólo informa (estado del pie mientras se captura) sin pintar campos en rojo.
  const marca=(id,ok)=>{if(marcar)valMark(id,ok);};
  const chk=(id,ok,msg)=>{marca(id,ok);if(!ok){errs.push(msg);campos.push(id);}};
  const propia=typeof $==='function'?$('worker-form-body')?._wfOp?.id:null; // la que esta misma captura ya alcanzó a guardar
  chk('nombres',!!w.nombres,'El nombre es obligatorio.');
  chk('curp',!w.curp||RX.curp.test(w.curp),'CURP inválida (deben ser 18 caracteres con formato oficial).');
  chk('rfc',!w.rfc||RX.rfc.test(w.rfc),/^[A-ZÑ&]{4}\d{6}$/.test(w.rfc||'')?'Falta la homoclave del RFC (3 caracteres de la Constancia de Situación Fiscal). Captúrala, o deja el RFC vacío para guardar el alta como PENDIENTE.':'RFC inválido (12-13 caracteres).');
  chk('nss',!w.nss||RX.nss.test(w.nss),'NSS inválido (deben ser 11 dígitos).');
  if(w.nss&&RX.nss.test(w.nss)){
    if(!nssDigitoOk(w.nss)){marca('nss',false);errs.push('NSS inválido: el dígito verificador (último dígito) no corresponde. Revisa el número contra el acuse o la constancia del IMSS.');campos.push('nss');}
    const otro=nssDeOtraPersona(w,editId||propia);
    if(otro){marca('nss',false);errs.push(`El NSS ${w.nss} ya pertenece a otra persona: #${otro.no_trab??'—'} ${fullName(otro)} (CURP ${otro.curp}). Cada persona tiene un NSS único; revisa el acuse o la constancia del IMSS.`);campos.push('nss');}
    else{
      // Se pregunta al capturarlos o cambiarlos. En los demás guardados queda como nota junto al campo, para que los otros avisos sí se lean.
      const antes=editId?WORKERS.find(x=>x.id===editId):null,aviso=!antes||String(antes.nss||'')!==w.nss||String(antes.curp||'')!==w.curp?avisoAnioNss(w):'';
      if(aviso)warns.push(aviso);
    }
  }
  chk('clabe',!w.clabe||RX.clabe.test(w.clabe),'CLABE inválida (deben ser 18 dígitos).');
  chk('cp',!w.cp||RX.cp.test(w.cp),'C.P. inválido (5 dígitos).');
  chk('telefono',!w.telefono||RX.tel.test(w.telefono),'Teléfono inválido (10 dígitos).');
  chk('correo',!w.correo||RX.mail.test(w.correo),'Correo inválido.');
  chk('cuenta',w.cuenta==='CREAR'||!w.cuenta||/^\d{8,20}$/.test(w.cuenta),'Número de cuenta inválido.');
  sueldoIncongruente(w,editId?WORKERS.find(x=>x.id===editId):null,marcar).forEach(({k,m,avisa})=>{if(avisa){warns.push(m);return;}marca(k,false);errs.push(m);campos.push(k);});
  if(w.clabe&&RX.clabe.test(w.clabe)){
    const b=bankFromClabe(w.clabe);
    if(b&&b!=='BBVA'&&!w.observaciones.includes(b))
      warns.push(`La cuenta es de ${b}: conviene anotarlo en observaciones (ej. "CUENTA ${b}").`);
    if(!b&&!w.observaciones)warns.push('Banco no identificado por la CLABE: conviene especificar el banco en observaciones.');
  }
  // R-3 (09/12/2026): un ACTIVO por transferencia sin cuenta, sin CLABE y sin CREAR no se dispersa y sale de la requisición.
  const previo=editId?WORKERS.find(x=>x.id===editId):null;
  if(previo?.estatus==='ACTIVO'&&w.forma_pago==='TRANSFERENCIA'&&String(w.cuenta||'').toUpperCase()!=='CREAR'&&!/^\d{8,20}$/.test(String(w.cuenta||''))&&!RX.clabe.test(String(w.clabe||'')))
    warns.push(`${fullName(w)||'El trabajador'} quedará ACTIVO con forma de pago TRANSFERENCIA pero sin número de cuenta, sin CLABE y sin solicitar tarjeta (CREAR): NO podrá dispersarse y sale de la requisición de tarjetas. Su pago se hará con cheque o quedará POR DEFINIR hasta que captures la cuenta o la CLABE.`);
  if(Number(previo?.sdi)>0&&Number(w.sdi)>0&&Number(w.sd)>0){
    const el=typeof $==='function'?$('f-sdi'):null,form=typeof $==='function'?$('worker-form-body'):null;
    // Se compara con la ficha como se abrió: un cambio que hizo otra persona mientras tanto no es de esta captura.
    const sdAntes=(form?.dataset?.workerId===editId&&form._wfOriginal||previo).sd,ley=sdiInicialSugerido(w.sd,w.fecha_reingreso||w.fecha_alta);
    if(Number(w.sdi)===Number(previo.sdi)){if(Number(w.sd)!==Number(sdAntes)&&Math.abs(Number(w.sdi)-ley)>=.01)warns.push(`Cambió el salario diario (${sdAntes==null?'sin capturar':'$'+sdAntes} → $${w.sd}) pero el SDI sigue siendo el anterior ($${w.sdi}). Con prestaciones de ley sería $${ley}. Corrígelo o confírmalo con NOI.`);}
    else if(el?.dataset?.sugerido!=null&&el.dataset.sugerido===el.value)warns.push(`El SDI cambia de $${previo.sdi} a $${w.sdi}: es una estimación con prestaciones de ley, no el dato de NOI. Verifícalo antes de avisar al IMSS.`);
  }
  // El salario diario cambió y el neto no: la nómina seguiría pagando el anterior.
  if(Number(previo?.sal_semanal)>0&&Number(w.sd)>0&&Number(w.sdi)>0){
    const form=typeof $==='function'?$('worker-form-body'):null,antes=form?.dataset?.workerId===editId&&form._wfOriginal||previo;
    if((Number(w.sd)!==Number(antes.sd)||Number(w.sdi)!==Number(antes.sdi))&&Number(w.sal_semanal)===Number(antes.sal_semanal)){
      let n=0;try{n=redondearCentavos(sueldoNetoPeriodo(w.sd,w.sdi,{...previo,...w}).neto);}catch(e){}
      if(n>0&&Math.abs(n-Number(w.sal_semanal))>=1)warns.push(`Cambió el salario diario o el integrado, pero el neto sigue siendo el anterior ($${money(w.sal_semanal)}) y es lo que paga la nómina. Con los datos nuevos corresponde $${money(n)}: si no es un sueldo pactado, regresa y elige «Usar ese neto» en Salario del periodo.`);
    }
  }
  if(previo?.no_trab!=null&&w.no_trab==null)
    warns.push(`${fullName(w)||'El trabajador'} se quedará SIN NÚMERO (tenía el #${previo.no_trab}). Sin número no sale en los archivos para NOI.`);
  // CURP y RFC con inicio distinto: NO bloquea. Es un caso real y válido
  // (nombres compuestos, palabras que el SAT/RENAPO sustituyen, etc.); ambos
  // pueden ser correctos en sus instituciones. Solo se avisa para revisar.
  if(w.curp&&w.rfc&&RX.curp.test(w.curp)&&RX.rfc.test(w.rfc)&&w.curp.slice(0,4)!==w.rfc.slice(0,4))
    warns.push('El inicio de la CURP y el RFC no coincide. Puede ser correcto (hay casos válidos así en RENAPO y SAT); solo verifica que ambos estén bien capturados.');
  if(typeof sirocsObra==='function'&&sirocsObra(w.obra_id).length&&!w.siroc){marca('siroc',false);errs.push('Selecciona el SIROC del trabajador (este centro tiene varios registros SIROC).');campos.push('siroc');}
  // Fechas en desorden: bloquean lo que se captura hoy; en una ficha antigua que ya venía así sólo se avisa.
  const FECHAS=['fecha_nacimiento','fecha_alta','fecha_reingreso','fecha_baja'],cambioFecha=!previo||FECHAS.some(k=>k in w&&String(w[k]||'').slice(0,10)!==String(previo[k]||'').slice(0,10));
  fechasIncongruentes(w,previo).forEach(({k,m})=>{if(!cambioFecha){warns.push(m);return;}marca(k,false);errs.push(m);campos.push(k);});
  if(!w.fecha_nacimiento&&typeof $==='function'&&String($('f-fecha_nacimiento')?.value||'').trim()){marca('fecha_nacimiento',false);errs.push('La fecha de nacimiento no existe o está incompleta. Escríbela como día/mes/año, por ejemplo 05/02/1990, o borra el campo.');campos.push('fecha_nacimiento');}
  const dup=WORKERS.find(x=>x.curp&&w.curp&&x.curp===w.curp&&x.id!==editId&&(!propia||x.id!==propia));
  if(dup&&(!editId||w.curp!==previo?.curp)){marca('curp',false);errs.push(`Ya existe un trabajador con esa CURP en esta obra: ${fullName(dup)} (${dup.estatus}).`);campos.push('curp');}
  if(OBRA?.empresa_codigo==='PLATINUM'&&(w.fecha_reingreso||w.fecha_alta)>(w.fecha_fin_contrato||''))warns.push(w.fecha_fin_contrato?`Entra después del término configurado para los contratos de PLATINUM (${fmtD(w.fecha_fin_contrato)}). La ficha se puede guardar, pero su contrato no se generará hasta que el administrador actualice esa fecha en Sistema → Contratos PLATINUM.`:'Falta la fecha de término de los contratos de PLATINUM: el administrador la captura en Sistema → Contratos PLATINUM.');
  return {errs,warns,campos};
}
/* El sueldo entra tal cual a la nómina: un cero de más, un negativo o un campo vacío se pagaba así sin preguntar. Lo imposible
   se detiene; lo raro sólo se pregunta (hay sueldos pactados distintos al de NOI). Lo que ya venía así en la ficha y no se tocó no detiene
   otra corrección. comparar=false (mientras se captura) no calcula la nómina. */
function sueldoIncongruente(w,previo,comparar=true){
  const r=[],n=k=>w[k]==null||w[k]===''?null:Number(w[k]),igual=k=>previo&&previo[k]!=null&&Number(previo[k])===n(k),campo=k=>typeof $==='function'?$('f-'+k):null;
  const nombres={sd:'salario diario (SD)',sdi:'salario integrado (SDI)',sal_semanal:'salario del periodo'};
  for(const [k,t] of Object.entries(nombres)){
    const v=n(k);
    if(v==null&&campo(k)?.validity?.badInput)r.push({k,m:`El ${t} no es un número. Escríbelo sin letras ni signos, por ejemplo 2400.26.`});
    else if(v!=null&&!(Number.isFinite(v)&&v>0)){const m=`El ${t} debe ser mayor que cero${previo?.estatus==='ACTIVO'?'':'; si todavía no lo tienes, deja el campo vacío'}.`;if(!igual(k))r.push({k,m});else if(previo.estatus!=='BAJA')r.push({k,m,avisa:true});}
    else if(v==null&&k!=='sdi'&&previo?.estatus==='ACTIVO'&&Number(previo[k])>0)r.push({k,m:`${fullName(previo)||'Esta persona'} está ACTIVO: su ${t} no puede quedar vacío, porque su nómina saldría mal. Tenía $${money(previo[k])}.`});
  }
  const sd=n('sd'),sdi=n('sdi'),sal=n('sal_semanal'),cambio=!previo||['sd','sdi','sal_semanal'].some(k=>n(k)!=null&&!igual(k))||(w.periodo_pago||'SEMANAL')!==(previo.periodo_pago||'SEMANAL');
  if(!comparar||!cambio||r.length||!(sd>0))return r;
  if(sdi>0&&sdi<sd)r.push({k:'sdi',avisa:true,m:`El SDI ($${sdi}) es menor que el salario diario ($${money(sd)}). El integrado normalmente es igual o mayor: revísalo.`});
  try{const sm=Number(minimoVigente(w.fecha_reingreso||w.fecha_alta).sm);if(sd<sm)r.push({k:'sd',avisa:true,m:`El salario diario ($${money(sd)}) es menor que el salario mínimo ($${money(sm)}).`});}catch(e){/* Sin valores fiscales no se compara. */}
  if(sal>0)try{
    const c=sueldoNetoPeriodo(sd,sdi,{...(previo||{}),obra_id:w.obra_id,periodo_pago:w.periodo_pago||'SEMANAL'}),x=sal/c.neto;
    if(c.neto>0&&Math.abs(x-1)>.25)r.push({k:'sal_semanal',avisa:true,m:`El salario del periodo ($${money(sal)}) es ${x>=2?`${Math.round(x*10)/10} veces`:x>1?`${Math.round((x-1)*100)}% más que`:`${Math.round((1-x)*100)}% menos que`} lo que corresponde a su salario diario (unos $${money(c.neto)} ${c.periodo==='QUINCENAL'?'por quincena':'por semana'}). ¿Es correcto?`});
  }catch(e){/* Si no se puede calcular su nómina, no se compara. */}
  return r;
}
/* Orden lógico de las fechas laborales: de ellas salen la antigüedad, las vacaciones, el aguinaldo y el finiquito. */
function fechasIncongruentes(w,previo){
  const f=k=>String((k in w?w[k]:previo?.[k])||'').slice(0,10),mas=(iso,n)=>`${+iso.slice(0,4)+n}${iso.slice(4)}`,r=[];
  const nac=f('fecha_nacimiento'),alta=f('fecha_alta'),re=f('fecha_reingreso'),baja=f('fecha_baja'),tope=mas(today(),1),estatus=w.estatus||previo?.estatus||'';
  for(const [k,v,t] of [['fecha_alta',alta,'ingreso'],['fecha_reingreso',re,'reingreso'],['fecha_baja',baja,'baja']])
    if(v&&(v<'1960-01-01'||v>tope))r.push({k,m:`Revisa el año de la fecha de ${t}: ${fmtD(v)}.`});
  if(nac&&(nac>today()||nac<'1920-01-01'))r.push({k:'fecha_nacimiento',m:`Revisa la fecha de nacimiento: ${fmtD(nac)}.`});
  else if(nac&&alta&&mas(nac,15)>alta)r.push({k:'fecha_nacimiento',m:`Con esa fecha de nacimiento (${fmtD(nac)}) tendría menos de 15 años al ingresar el ${fmtD(alta)}. Revisa las dos fechas.`});
  if(re&&alta&&re<alta)r.push({k:'fecha_reingreso',m:`El reingreso (${fmtD(re)}) no puede ser anterior a su fecha de alta (${fmtD(alta)}).`});
  if(estatus==='BAJA'){
    if(!baja)r.push({k:'fecha_baja',m:'Una persona en BAJA necesita su fecha de baja.'});
    else if((re||alta)&&baja<(re||alta))r.push({k:'fecha_baja',m:`La baja (${fmtD(baja)}) no puede ser anterior a su ${re?'reingreso':'ingreso'} (${fmtD(re||alta)}).`});
  }else if(re&&baja&&re<=baja)r.push({k:'fecha_reingreso',m:`El reingreso (${fmtD(re)}) debe ser posterior a la baja anterior (${fmtD(baja)}).`});
  return r;
}
/* Campos que deben estar completos para que un alta quede ACTIVO. El correo no: se ve como pendiente, pero no detiene a la persona. */
const CAMPOS_ALTA=[['primer_apellido','PRIMER APELLIDO'],['nombres','NOMBRE(S)'],['contratista','CONTRATISTA'],['puesto','PUESTO'],['fecha_alta','FECHA ALTA'],['sal_semanal','SALARIO'],['curp','CURP'],['rfc','RFC'],['nss','NSS'],['telefono','TELÉFONO']];
function datosFaltantes(w){
  const f=CAMPOS_ALTA.filter(([k])=>w[k]==null||w[k]==='').map(([,l])=>l);
  if(String(w.cuenta||'').toUpperCase()!=='CREAR'&&!w.cuenta&&!w.clabe)f.push('CUENTA/CLABE');
  return f;
}
/* v19: activa solos a los PENDIENTES "programados" (fecha de alta futura, expediente
   completo) en cuanto llega su fecha — sin que nadie tenga que entrar a darles clic.
   No toca a quien esté PENDIENTE por documentación incompleta ni a quien se puso en
   PENDIENTE a mano (pendiente_manual). Se llama cada vez que se carga la obra. */
async function activarProgramados(personal=WORKERS){
  if(!puedeEditarTrabajador())return;
  const hoy=today();
  const listos=personal.filter(w=>w.estatus==='PENDIENTE'&&!w.pendiente_manual&&w.fecha_alta&&w.fecha_alta<=hoy&&datosFaltantes(w).length===0);
  if(!listos.length)return;
  const resultados=await Promise.all(listos.map(async w=>{
    try{
      const {data,error}=await sb.from('trabajadores').update({estatus:'ACTIVO'})
        .eq('id',w.id).eq('obra_id',w.obra_id).eq('estatus','PENDIENTE')
        .or('pendiente_manual.is.null,pendiente_manual.eq.false').eq('fecha_alta',w.fecha_alta).eq('eliminado',false).select('*');
      if(error||!Array.isArray(data)||data.length!==1||data[0].id!==w.id||data[0].estatus!=='ACTIVO')return false;
      if(typeof window!=='undefined'&&window.PLATINUM_DATOS)window.PLATINUM_DATOS.aplicar({table:'trabajadores',eventType:'UPDATE',new:data[0]});else w.estatus='ACTIVO';return true;
    }catch(e){return false;}
  }));
  if(resultados.some(ok=>!ok))toast('No se confirmó la activación de algunas altas programadas; su estado no se cambió en pantalla. Actualiza y revisa sus fichas.','err');
}
function formPedirSesion(){
  // Sirve para cualquier ventana: si hay una ficha en captura, se comprueba además que siga siendo la misma.
  const root=$('worker-form-body')||null;if(!USER?.email)return;
  window._WF_RECONEXION={root,user_id:root?.dataset.userId||USER.id,email:USER.email};
  modal2(`<div class="m-head"><h2>Reconectar sesión</h2><button class="x" onclick="closeModal2()">×</button></div>
    <div class="m-body"><p class="fhint">Tu sesión se cerró (venció o se cerró desde otro equipo). Lo que estabas capturando sigue aquí: inicia sesión con la misma cuenta y después vuelve a presionar Guardar.</p>
      <label>Correo</label><input type="email" value="${esc(USER.email)}" readonly autocomplete="username">
      <label>Contraseña</label><input id="wf-sesion-pass" type="password" autocomplete="current-password" onkeydown="if(event.key==='Enter'){event.preventDefault();formReconectarSesion();}">
      <div id="wf-sesion-error" class="fhint" style="color:var(--red)" role="alert"></div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button id="wf-sesion-conectar" class="btn dark" onclick="formReconectarSesion()">Reconectar</button></div>`,'md');
  $('wf-sesion-pass')?.focus?.();
}
async function formReconectarSesion(){
  const ctx=window._WF_RECONEXION,btn=$('wf-sesion-conectar'),pass=$('wf-sesion-pass'),out=$('wf-sesion-error');
  if(!ctx||!btn||btn.disabled||($('worker-form-body')||null)!==ctx.root)return;
  if(!pass?.value){if(out)out.textContent='Captura tu contraseña.';return;}
  btn.disabled=true;if(out)out.textContent='';
  try{
    const {data,error}=await sb.auth.signInWithPassword({email:ctx.email,password:pass.value});
    if(error)throw error;
    if(!data?.session||data.user?.id!==ctx.user_id)throw Error('La sesión no corresponde a la cuenta que inició esta captura.');
    USER=data.user;await cargaPermisos();
    if(($('worker-form-body')||null)!==ctx.root)return;
    closeModal2();window._WF_RECONEXION=null;
    toast('Sesión reconectada. Tus datos siguen capturados; vuelve a presionar Guardar.');
  }catch(e){if(out)out.textContent=typeof textoErrorAcceso==='function'?textoErrorAcceso(e):'No se pudo reconectar. Verifica tu contraseña y conexión.';}
  finally{if(pass)pass.value='';if($('wf-sesion-conectar')===btn)btn.disabled=false;}
}
async function formValidarSesion(){
  const root=$('worker-form-body'),esperado=root?.dataset.userId||USER?.id;
  if(!root||!esperado){toast('Abre nuevamente la ficha antes de guardar.','err');return false;}
  try{
    const actual=await sb.auth.getSession();
    if(actual.error)throw actual.error;
    if(!actual.data?.session){formPedirSesion();return false;}
    let r=await sb.auth.getUser();
    if(r.error&&[401,403].includes(Number(r.error.status))){
      const refresco=await sb.auth.refreshSession();
      if(refresco.error||!refresco.data?.session){formPedirSesion();return false;}
      r=await sb.auth.getUser();
    }
    if(r.error)throw r.error;
    if(!r.data?.user){formPedirSesion();return false;}
    if(r.data.user.id!==esperado){toast('Cambió la cuenta de esta sesión. No se guardó; la captura sigue abierta.','err');return false;}
    USER=r.data.user;await cargaPermisos();
    if(!puedeEditarTrabajador()){toast('Tu usuario no tiene permiso para guardar trabajadores. La captura permanece abierta.','err');return false;}
    return true;
  }catch(e){
    if([401,403].includes(Number(e.status))||/AuthSessionMissing|session.*missing|refresh.*token/i.test(e.name+' '+e.message))formPedirSesion();
    else toast('No se pudo validar tu sesión. Revisa la conexión e intenta guardar otra vez; tu captura no se borró.','err');
    return false;
  }
}
async function saveWorker(id){
  if(!puedeEditarTrabajador()){toast('Tu usuario solo puede consultar.','err');return;}
  if($('save-btn')?.disabled)return;
  if($('worker-form-body')?.dataset.cuadrillas){
    wfIrACampo('id_cuadrilla');
    toast('Verifica el catálogo de cuadrillas antes de guardar.','err');return;
  }
  const w=collectForm();
  const {errs,warns,campos}=validateWorker(w,id);
  if(errs.length){formEnfocarError(campos[0],errs[0]);toast(errs[0],'err');if(errs.length>1)setTimeout(()=>toast(errs[1],'err'),350);return;}
  // advertencias: no bloquean, solo piden confirmar antes de guardar
  if(warns.length&&!confirm('⚠ Advertencia'+(warns.length>1?'s':'')+':\n\n• '+warns.join('\n\n• ')+'\n\n¿Guardar de todos modos?'))return;
  // candado de datos bancarios: avisa si se está CAMBIANDO una cuenta/CLABE que
  // ya existía (cambiar la cuenta de alguien que ya cobraba hace que rebote el pago)
  if(id){
    const pv=WORKERS.find(x=>x.id===id);
    if(pv){
      const ctaPrev=String(pv.cuenta||'').trim(), ctaNew=String(w.cuenta||'').trim();
      const claPrev=String(pv.clabe||'').trim(), claNew=String(w.clabe||'').trim();
      const chgCta=ctaPrev&&ctaPrev.toUpperCase()!=='CREAR'&&ctaPrev!==ctaNew;
      const chgCla=claPrev&&claPrev!==claNew;
      if(chgCta||chgCla){
        const det=[];
        if(chgCta)det.push('Cuenta:  '+ctaPrev+'  →  '+(ctaNew||'(vacío)'));
        if(chgCla)det.push('CLABE:  '+claPrev+'  →  '+(claNew||'(vacío)'));
        if(!confirm('⚠ ESTÁS CAMBIANDO LOS DATOS BANCARIOS de '+fullName(pv)+':\n\n'+det.join('\n')+'\n\nSi este trabajador ya cobraba con la cuenta anterior, cambiarla hará que le REBOTE el pago. El cambio queda registrado en el historial con tu usuario.\n\n¿Seguro que quieres cambiarla?'))return;
      }
    }
  }
  const formularioGuardando=$('worker-form-body');
  const personal=window.PLATINUM_PERSONAL,contexto=personal?.contexto();
  formGuardando(true);
  try{
  if(!await formValidarSesion())return;
  if($('worker-form-body')!==formularioGuardando)return;
  // R-2: la cuenta/CLABE de transferencia no puede ser de otra persona; se comprueba en el servidor antes de escribir.
  const envio=formularioGuardando?._wfOp,propia=id||(envio?.enviados.length?envio.id:null); // en un alta, la ficha que un intento anterior alcanzó a crear
  const otraCuenta=await cuentaDeOtraPersona(w,propia);
  if($('worker-form-body')!==formularioGuardando)return;
  if(otraCuenta){formEnfocarError(otraCuenta.campo,otraCuenta.mensaje);toast(otraCuenta.mensaje,'err');return;}
  const abierta=id?WORKERS.find(x=>x.id===id):null;
  if(!id||w.curp!==abierta?.curp||w.nss!==abierta?.nss){
    const otras=await personaFichas(w,propia);
    if($('worker-form-body')!==formularioGuardando)return;
    if(otras.fichas.length||otras.otros){
      personaPintar(otras);
      if(!confirm(`Esta persona ya tiene ficha:\n\n${personaTexto(otras)}\n\nLo normal es abrir, reingresar o transferir esa ficha (los botones están junto a la CURP). Dos fichas de la misma persona parten su antigüedad y detienen su aguinaldo.\n\n¿Guardar ${id?'este cambio':'otra ficha'} de todos modos?`))return;
    }
  }
  markWrite();
  const falt=datosFaltantes(w);
  // v19: corte semanal — si la fecha de alta cae DESPUÉS del domingo de la semana
  // en curso, el ingreso es de la próxima semana (o de otra futura) y no debe
  // activarse todavía, aunque el expediente esté completo.
  const finSemActual=weekBounds()[1];
  const esFuturo=w.fecha_alta&&w.fecha_alta>finSemActual;
  let error,data,msg,repetido;
  if(id){
    const prev=WORKERS.find(x=>x.id===id);
    if(prev&&prev.estatus==='PENDIENTE'&&!falt.length&&!prev.pendiente_manual&&!esFuturo)w.estatus='ACTIVO';
    ({error,data,repetido}=await guardarRegistroTrabajador(w,id));
    msg=w.estatus==='ACTIVO'&&prev&&prev.estatus==='PENDIENTE'
      ?'Expediente completo: el trabajador pasó automáticamente a ACTIVO.'
      :repetido?'Tu cambio ya había quedado guardado. Quedó registrado en el historial.':'Cambios guardados. Quedó registrado en el historial.';
  }else{
    w.creado_por=USER.email;
    w.estatus=(falt.length||esFuturo)?'PENDIENTE':'ACTIVO';
    if(esFuturo&&!falt.length)w.motivo_pendiente=`PROGRAMADO: ingresa el ${fmtD(w.fecha_alta)} (semana ${isoWeek(new Date(w.fecha_alta+'T12:00'))}). Pasa a ACTIVO solo automáticamente.`;
    ({error,data,repetido}=await guardarRegistroTrabajador(w,null));
    msg=esFuturo&&!falt.length
      ?`Alta guardada como PENDIENTE — su fecha de ingreso (${fmtD(w.fecha_alta)}) es de la próxima semana. No aparecerá en la dispersión de esta semana y pasará a ACTIVO solo cuando llegue su fecha.`
      :falt.length
        ?`Alta guardada como PENDIENTE — falta: ${falt.slice(0,4).join(', ')}${falt.length>4?'…':''}. Al completar sus datos pasará a ACTIVO.`
        :'Alta capturada correctamente como ACTIVO.';
    if(repetido)msg='Esta alta ya se había guardado en el intento anterior: no se duplicó. '+msg;
  }
  // v.4: si faltan las columnas del Script 42 (registro patronal/prima propios),
  // reintenta sin ellas para no bloquear el guardado y avisa que corran el script.
  if(error&&/registro_patronal|prima_rt|benef_parentesco|benef_telefono|benef_porcentaje|id_cuadrilla/i.test(error.message||'')&&/column|does not exist|schema cache|could not find/i.test(error.message||'')){
    /* 2026-08-28: se agregó id_cuadrilla a la lista. Si faltaba el Script 56, el
       alta con cuadrilla fallaba ENTERA y el trabajador no se creaba; ahora se
       guarda sin cuadrilla y se avisa qué script falta, en vez de perder el alta. */
    const w2={...w}; delete w2.registro_patronal; delete w2.prima_rt; delete w2.benef_parentesco; delete w2.benef_telefono; delete w2.benef_porcentaje;
    const perdioCuad=/id_cuadrilla/i.test(error.message||'')&&w2.id_cuadrilla;
    if(perdioCuad)delete w2.id_cuadrilla;
    ({error,data}=await guardarRegistroTrabajador(w2,id));
    if(!error)toast(perdioCuad
      ?'Guardado, pero SIN CUADRILLA: falta correr el Script 56 en Supabase. Vuelve a asignársela después de correrlo.'
      :'Guardado, pero algunos campos nuevos (registro patronal/prima o datos del beneficiario) NO se aplicaron: falta correr el Script 42 o 47 en Supabase.','err');
  }
  if(error?.conflicto&&await compararFichaCambiada(w,id,{msg,contexto}).catch(()=>false))return;
  if(error){
    const texto=await errorGuardarTrabajador(error,w,!id);
    if(esNumeroOcupado(error)&&$('worker-form-body')===formularioGuardando)formEnfocarError('no_trab',texto);
    const misma=!id&&error.titular;
    toast(texto,'err',misma?{texto:'Abrir su ficha',hacer:()=>personaIr('abrir',misma,w.obra_id)}:null);return;
  }
  await trasGuardarTrabajador(data?.[0],id,msg,contexto,fullName(w));
  }catch(e){toast(textoNoGuardado(e,'No se pudo guardar: ',id?'el cambio':'el alta'),'err');}
  finally{if($('worker-form-body')===formularioGuardando)formGuardando(false);}
}
/* Quién ocupa un número. El candado de la base (uq_trab_obra_num) cuenta también a las bajas y a la papelera, que no se ve en el padrón. */
function numeroTitular(o){return (o.nombre||fullName(o)||'otra ficha')+(o.eliminado?', que está en la papelera':o.estatus==='BAJA'?', dado de baja':'');}
const esNumeroOcupado=error=>error?.code==='23505'&&/uq_trab_obra_num/.test((error.message||'')+(error.details||''));
async function numeroOcupado(error,obraId,num,alta=false,persona=''){
  if(!esNumeroOcupado(error))return '';
  if(num==null)return 'Otra alta tomó en ese momento el número que se iba a asignar. No se guardó ningún cambio: vuelve a guardar.';
  let o=null,libre=null;
  // El servidor también ve a quien está en la papelera, que un usuario sin permiso de administrador no puede leer.
  try{const {data}=await sb.rpc('control_numero_centro',{p_obra:obraId,p_numero:num});if(data?.ocupado){o={nombre:data.nombre,eliminado:data.papelera,estatus:data.estatus};libre=data.siguiente;}}catch(e){/* Se busca abajo en el padrón. */}
  if(!o)try{
    if(alta)libre=Number((await sb.from('trabajadores').select('no_trab').eq('obra_id',obraId).gt('no_trab',0).order('no_trab',{ascending:false}).limit(1)).data?.[0]?.no_trab)+1||null;
    o=(await sb.from('trabajadores').select('estatus,eliminado,primer_apellido,segundo_apellido,nombres').eq('obra_id',obraId).eq('no_trab',num).limit(1)).data?.[0]||null;
  }catch(e){/* Sin el nombre también se explica el motivo. */}
  if(libre===num)libre++;
  // Quien ocupa el número se llama igual que la persona que se está dando de alta: casi siempre es la misma alta, ya guardada.
  const igual=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().split(/\s+/).filter(Boolean).sort().join(' ');
  if(alta&&igual(persona)&&igual(o?.nombre||(o&&fullName(o)))===igual(persona)){
    if(!o.eliminado)try{error.titular=(await sb.from('trabajadores').select('id').eq('obra_id',obraId).eq('no_trab',num).limit(1)).data?.[0]?.id||null;}catch(e){/* Sin su id sólo se explica. */}
    return `El número ${num} ya lo tiene ${numeroTitular(o)}, con el mismo nombre que estás capturando: parece que su alta ya quedó guardada. ${o.eliminado?'Pide al administrador que la revise en 🗑 Papelera.':'Abre esa ficha y compárala antes de usar otro número, para no duplicarla.'}`;
  }
  return `El número ${num} ya lo tiene ${o?numeroTitular(o):'otra ficha de este centro (puede estar en la papelera)'}. No se guardó ningún cambio. `+(libre?`El siguiente libre es el ${libre}. `:'')
    +(o?.eliminado?(esAdmin()?'Usa otro número o libéralo en 🗑 Papelera.':'Usa otro número o pide al administrador que lo libere en 🗑 Papelera.'):'Usa otro número o cambia primero el de esa persona.');
}
async function guardarRegistroTrabajador(valores,id){
  const form=$('worker-form-body');
  if(id&&(!form||form.dataset.workerId!==id||!form.dataset.workerVersion||!form.dataset.workerObra)){
    return {error:{message:'No se tiene la versión original de esta ficha. Vuelve a abrirla antes de guardar; tu captura no se ha enviado.'}};
  }
  // El contrato de PLATINUM lo fija el servidor y el número vacío lo asigna él: que difieran no significa que alguien más lo cambió.
  const ignorar=[...(OBRA?.empresa_codigo==='PLATINUM'?['tipo_contrato','fecha_fin_contrato']:[]),...(valores.no_trab==null?['no_trab']:[])];
  if(!id){
    // Sin número lo asigna el servidor. No se manda vacío: si un intento anterior sí se guardó, al corregirlo se lo quitaría.
    const {no_trab,...sinNumero}=valores;
    const r=await guardarNuevo('trabajadores',no_trab==null?sinNumero:valores,form?._wfOp||nuevaOperacion(),{que:'el alta',ignorar});
    if(r.error)return {error:r.error};
    return r.data?.length===1?{data:r.data,repetido:!!r.repetido,error:null}:{error:{message:'No se confirmó el registro. Verifica tus permisos y actualiza la ficha antes de reintentar.'}};
  }
  // La versión pertenece a la ficha abierta, no al caché que Realtime puede renovar.
  // Impide que una edición antigua borre un reingreso o restaure un finiquito previo.
  const r=await guardarCaptura('trabajadores',id,valores,form.dataset.workerVersion,form._wfEnviados||(form._wfEnviados=[]),{ignorar,filtro:q=>q.eq('obra_id',form.dataset.workerObra)});
  if(r.ajeno)
    return {error:{conflicto:true,message:'La ficha cambió desde que la abriste o ya no tienes acceso. No se sobrescribió ningún dato. Conserva tu captura y vuelve a abrir la ficha para revisar los cambios.'}};
  return r.error?{error:r.error}:{data:r.data,repetido:!!r.repetido,error:null};
}
async function trasGuardarTrabajador(guardado,id,msg,contexto,nombre){
  const personal=window.PLATINUM_PERSONAL;
  if(personal&&!personal.vigente(contexto))return;
  const papel=id?'':$('worker-form-body')?.dataset.papel||''; // renglón del control de papeles desde el que se abrió el alta
  const lista=id&&SIGUE?.w.id===id&&guardado?.obra_id===OBRA.id&&closeModal.ficha?.base===SIGUE.reabrir?SIGUE:null;
  closeModal(true);
  if(!personal||!guardado?.obra_id)await loadObraData(OBRA.id);
  else if(guardado.obra_id===OBRA.id)personal.aplicarFila(guardado,contexto);
  else if(id)window.PLATINUM_DATOS?.aplicar({table:'trabajadores',eventType:'UPDATE',new:guardado});
  refreshCounts();
  // Se abrió desde «Qué sigue»: closeModal() vuelve a esa lista y ahí se ve lo que falta.
  if(lista){lista.w=guardado;lista.datos=true;toast(msg,'ok');}
  else if(personal&&guardado?.obra_id===OBRA.id&&personal.vigente(contexto))siguientesPasos(guardado,{msg,alta:!id});
  else toast(msg,'ok');
  // Alta NUEVA: ¿esta persona ya venía en el control de papeles?
  if(!id)await cpAvisaAlta(nombre,guardado?.obra_id===OBRA.id?guardado.id:null,{papel,ficha:guardado?.id});
}
/* Una sola ventana al terminar un alta, un reingreso o una corrección: qué falta y a dónde ir. */
let SIGUE=null;
function siguientesPasos(w,{msg='',alta=false,reingreso=false}={}){
  if(typeof quitarErrores==='function')quitarErrores(); // ya se guardó: el error del intento anterior no debe seguir a la vista
  SIGUE={w,msg,alta,reingreso,vistos:new Set()};
  sigueAbrir(SIGUE);
}
/* La lista vuelve después de cada pendiente, con lo hecho en verde, hasta que la persona la cierre. Lo que la sustituye (ficha, contrato,
   descuento) regresa por _reabrir; lo que se abre encima (IMSS, expediente) la deja debajo y al quitarse se pone al día. */
function sigueAbrir(s,vuelve=false){
  const id=esc(s.w.id);
  modal(`<div class="m-head"><h2 id="sigue-titulo">${vuelve?'Qué sigue':'Registro confirmado'}</h2><button class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
    <div class="m-body"><p><b>${esc(fullName(s.w))}</b></p>${vuelve?'':`<p id="sigue-msg">${esc(s.msg)}</p>`}<div id="alta-papeles"></div>
      ${s.alta?`<div style="${SIGUE_FILA}"><span style="min-width:0"><b>¿Sigue otra persona igual?</b><br><span class="fhint">Se copian sus datos de trabajo: ${esc(datosTrabajoTexto(s.w))}. Sólo capturas los personales.</span></span><button class="btn" style="flex:none" onclick="sigueOtraIgual()">Otra alta igual</button></div>`:''}
      <div id="sigue-lista"></div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal.ficha=null;closeModal()">Volver al padrón</button>
      ${s.alta?`<button class="btn" onclick="closeModal();openForm(null)">Capturar otra alta</button>`:''}
      <button class="btn dark" onclick="closeModal();openDetail('${id}')">Abrir ficha</button></div>`,s.w.estatus!=='BAJA'&&(s.reingreso||s.alta||datosFaltantes(s.w).length)?'md':'sm');
  // El aviso del control de papeles se conserva tal como estaba (o llega después, si aún no respondía).
  if(s.papeles)$('alta-papeles').replaceWith(s.papeles);s.papeles=$('alta-papeles');
  const capa=$('modals').lastElementChild;
  capa._sigue=true;capa._reabrir=s.reabrir=()=>{if(SIGUE===s)sigueAbrir(s,true);};
  siguePintar(s,vuelve);
  alDestapar(capa,()=>siguePintar(s,true));
}
/* Avisa cada vez que se quita la ventana que estaba encima de ésta, para ponerla al día. */
function alDestapar(capa,hacer){
  if(typeof MutationObserver==='undefined'||capa._vigila)return;
  let tapada=false;
  capa._vigila=new MutationObserver(()=>{
    if(!capa.isConnected){capa._vigila.disconnect();return;}
    if($('modals').lastElementChild!==capa)tapada=true;
    else if(tapada){tapada=false;hacer();}
  });
  capa._vigila.observe($('modals'),{childList:true});
}
const SIGUE_FILA='display:flex;gap:10px;align-items:center;justify-content:space-between;border:1px solid var(--line);border-radius:8px;padding:9px 12px;margin-top:8px';
function siguePintar(s,vuelve){
  const sitio=$('sigue-lista');if(!sitio||SIGUE!==s)return;
  // Al volver se lee de nuevo su ficha, para no mostrar como pendiente lo que ya se hizo.
  s.w={...s.w,...WORKERS.find(x=>x.id===s.w.id)};
  const pinta=()=>{const filas=siguePasos(s);sitio.innerHTML=(filas.some(f=>/data-sigue="falta"/.test(f))?vuelve?'':'<h3 style="margin-top:14px">Qué sigue</h3>':filas.length?'<h3 style="margin-top:14px">Ya no falta nada de esta lista</h3>':'')+filas.join('');};
  pinta();
  if(!vuelve)return;
  $('sigue-titulo').textContent='Qué sigue';$('sigue-msg')?.remove();
  (sitio.querySelector('[data-sigue="falta"] button')||sitio.closest('.modal')?.querySelector('.m-foot .dark'))?.focus?.({preventScroll:true});
  const personal=window.PLATINUM_PERSONAL,c=personal?.contexto();
  personal?.trabajador(s.w.id,c).then(w=>{
    if(!w||SIGUE!==s||$('sigue-lista')!==sitio||w.updated_at===s.w.updated_at)return;
    const foco=sitio.contains(document.activeElement)?document.activeElement.getAttribute('onclick'):null;
    s.w=w;pinta();if(foco)[...sitio.querySelectorAll('button')].find(b=>b.getAttribute('onclick')===foco)?.focus?.({preventScroll:true});
  }).catch(()=>{}); // sin respuesta se queda lo último que se leyó
}
/* Cada renglón se ve si está pendiente, o en verde si lo estaba al abrir la lista y ya se hizo. */
function siguePasos(s){
  const {w,alta,reingreso}=s,id=esc(w.id),filas=[];
  const ir=(accion,texto,que,extra='')=>`<button class="btn" style="flex:none" aria-label="${esc(texto+': '+que)}" onclick="pasoSiguiente('${accion}','${id}'${extra?`,'${esc(extra)}'`:''})">${texto}</button>`;
  const fila=(titulo,detalle,boton,hecho)=>filas.push(`<div data-sigue="${hecho?'hecho':'falta'}" style="${SIGUE_FILA}${hecho?';background:var(--green-bg);border-color:var(--green)':''}"><span style="min-width:0"><b>${hecho?'✔ ':''}${titulo}</b><br><span class="fhint">${detalle}</span></span>${boton}</div>`);
  const paso=(clave,pendiente,titulo,detalle,boton,hecho,otra='')=>{
    if(pendiente){s.vistos.add(clave);fila(titulo,detalle,boton);}
    else if(s.vistos.has(clave))fila(titulo,hecho,otra,true);
  };
  if(w.estatus==='BAJA')return filas;
  const falta=datosFaltantes(w);
  paso('datos',falta.length>0,'Completar sus datos',`Falta: ${esc(falta.join(', '))}.${w.estatus==='PENDIENTE'?' Mientras tanto queda PENDIENTE.':''}`,ir('datos','Completar','sus datos'),`Ya están completos.${w.estatus==='PENDIENTE'?' Sigue PENDIENTE: revisa su ficha.':''}`);
  if(reingreso)paso('trabajo',!s.datos,'Confirmar sus datos de trabajo',`${esc(w.puesto||'sin puesto')} · ${esc(w.contratista||'sin contratista')} · SD $${money(w.sd)} · neto $${money(w.sal_semanal)} · ${esc(String(w.cuenta||'').toUpperCase()==='CREAR'?'tarjeta por crear':w.cuenta||w.clabe||'sin cuenta')} · ${esc(w.semana_ingreso||'sin semana de ingreso')}.`,ir('datos','Revisar','sus datos de trabajo'),'Revisados y guardados.');
  if(alta||reingreso){
    const imss=estadoAcuseIMSS(w,'ALTA'),conAcuse=imss.ok||w.movimiento_imss==='ALTA CON ACUSE';
    paso('imss',!imss.presentada,'Alta ante el IMSS',reingreso?'El reingreso necesita un alta nueva, con su propio acuse.':'Preséntala y sube el acuse.',ir('imss','Registrar','alta ante el IMSS'),
      `Anotada como ${conAcuse?'presentada, con acuse':'presentada'}${w.fecha_mov_imss?' el '+fmtD(w.fecha_mov_imss):''}.${imss.ok?'':' Falta guardar el PDF del acuse en su expediente.'}`,ir('imss','Corregir','alta ante el IMSS'));
    paso('contrato',!s.contrato,'Contrato',reingreso?'El reingreso necesita un contrato nuevo.':'Genera el contrato para firma.',ir('contrato','Generar','contrato'),'Generado para imprimir. Falta que lo firmen.',ir('contrato','Generar otra vez','contrato'));
    const docs=DOCS.filter(k=>!['ENTREGADO','NO APLICA'].includes((w.docs||{})[k]));
    paso('documentos',docs.length>0,'Documentos',`${docs.length} por recibir.`,ir('documentos','Abrir','documentos'),'Ya no queda ninguno por recibir.');
    paso('correo',!w.correo,'Correo','No tiene. Puedes agregarlo después: no detiene su alta ni su pago.',ir('datos','Agregar','correo'),esc(w.correo||''));
  }
  if(reingreso)DESC.filter(d=>d.trabajador_id===w.id&&d.recurrente&&d.activo).forEach(d=>
    fila(`${esc(d.tipo)}${d.numero_credito?' '+esc(d.numero_credito):''} · $${money(d.monto)}`,'Se volverá a descontar con la cuota que tenía al salir. Compárala con el aviso vigente antes de la primera nómina.',ir('cuota','Revisar cuota',d.tipo,d.id)));
  return filas;
}
function sigueOtraIgual(){
  const w=SIGUE?.w;if(!w)return;
  closeModal();openForm(null,{como:{...w,...WORKERS.find(x=>x.id===w.id)}});
}
/* La lista no se cierra antes: así se vuelve a ella al terminar o al cancelar. */
function pasoSiguiente(accion,id,credito){
  if(accion==='datos')return openForm(id);
  if(accion==='cuota')return openDescuento(id,credito);
  if(accion==='imss')return openIMSSWorker(id);
  if(accion!=='contrato')return openDetail(id,undefined,{seccion:'expediente'});
  openContrato(id);
  // Se da por generado sólo si la ventana del contrato se cerró por sí misma al terminar, no si se canceló.
  const b=$('ct-generar'),s=SIGUE;if(!b||s?.w.id!==id)return;
  b.onclick=async()=>{await generarContrato(id);if(!b.isConnected){s.contrato=true;siguePintar(s,true);}};
}
/* ---------- LA MISMA PERSONA EN OTRA FICHA (CURP o NSS, en todos los centros) ---------- */
async function personaFichas(w,id){
  const curp=RX.curp.test(String(w.curp||''))?w.curp:'',nss=RX.nss.test(String(w.nss||''))?w.nss:'',nada={fichas:[],otros:0};
  if(!curp&&!nss)return nada;
  try{const {data,error}=await sb.rpc('control_buscar_persona',{p:{curp,nss,excluir:id||null}});return error||!data?{...nada,fallo:!/^(PGRST202|42883)$/.test(error?.code||'')}:{fichas:data.fichas||[],otros:Number(data.otros)||0};}
  catch(e){return {...nada,fallo:true};}
}
const personaTexto=r=>[...r.fichas.map(f=>`• ${f.nombre} · #${f.no_trab??'—'} · ${f.obra} · ${f.papelera?'EN LA PAPELERA':f.estatus}${f.estatus==='BAJA'&&f.fecha_baja?' desde el '+fmtD(f.fecha_baja):''}`),
  ...(r.otros?[`• ${r.otros} ficha(s) activa(s) en centros que no tienes asignados: consúltalo con el administrador.`]:[])].join('\n');
let PERSONA_TURNO=0;
function personaBuscar(id){
  const root=$('worker-form-body');if(!root||!$('wf-persona'))return;
  const curp=String($('f-curp')?.value||'').trim().toUpperCase(),nss=String($('f-nss')?.value||'').trim(),clave=(RX.curp.test(curp)?curp:'')+'|'+(RX.nss.test(nss)?nss:'');
  if(root._wfPersona===clave)return;
  root._wfPersona=clave;$('wf-persona').innerHTML='';
  if(clave==='|')return;
  const turno=++PERSONA_TURNO;
  personaFichas({curp,nss},id).then(r=>{if(turno===PERSONA_TURNO&&$('worker-form-body')===root)personaPintar(r);});
}
function personaPintar(r){
  const out=$('wf-persona');if(!out)return;
  if(!r.fichas.length&&!r.otros){out.innerHTML='';return;}
  const boton=(a,f,t,fuerte)=>`<button type="button" class="btn${fuerte?' dark':''}" onclick="personaIr('${a}','${esc(f.id)}','${esc(f.obra_id)}')">${t}</button>`;
  out.innerHTML=`<div style="background:var(--amber-bg);border:1px solid var(--amber);border-radius:8px;padding:11px 13px;margin-bottom:12px"><b>Esta persona ya tiene ficha. No hace falta capturarla de nuevo.</b>
    ${r.fichas.map(f=>{const aqui=f.obra_id===OBRA.id;return `<div style="margin-top:9px"><span><b>${esc(f.nombre)}</b> · #${f.no_trab??'—'} · ${esc(f.obra)} · ${f.papelera?'en la papelera':esc(f.estatus)}${f.estatus==='BAJA'&&f.fecha_baja?' desde el '+fmtD(f.fecha_baja):''}${f.coincide==='NSS'?' · mismo NSS':''}</span>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:5px">${f.papelera?'<span class="fhint">Pide al administrador que la restaure.</span>':boton('abrir',f,'Abrir ficha')+(f.estatus==='BAJA'?(aqui?boton('reingresar',f,'Reingresar',1):boton('traer',f,'Reingresar en este centro',1)):aqui?'':boton('mover',f,'Transferir a este centro',1))}</div></div>`;}).join('')}
    ${r.otros?`<div style="margin-top:9px">Hay ${r.otros} ficha(s) activa(s) en centros que no tienes asignados: consúltalo con el administrador.</div>`:''}</div>`;
}
/* Sale de la captura hacia la ficha que ya existe. «mover» y «traer» abren el traslado con el centro de esta captura como destino. */
async function personaIr(accion,id,obraId,destino){
  if(destino===undefined)destino=$('f-obra_id')?.value||OBRA.id;
  if($('worker-form-body')?.dataset.dirty==='1'&&!confirm('Se cierra esta captura para seguir con la ficha que ya existe. ¿Continuar?'))return;
  closeModal(true);
  if(OBRA.id!==obraId){await selectObra(obraId);if(OBRA?.id!==obraId)return;}
  if(accion==='abrir')return openDetail(id);
  if(accion==='cuadrilla'){
    await openForm(id);
    for(let i=0;i<50&&$('f-id_cuadrilla')?.disabled;i++)await new Promise(r=>setTimeout(r,100)); // el campo se enciende al llegar las cuadrillas del centro
    return wfIrACampo('id_cuadrilla');
  }
  if(accion==='imss'){
    // La lista abre sin su registro patronal ni su prima: se lee la ficha completa antes de mostrarlos.
    const personal=window.PLATINUM_PERSONAL,c=personal?.contexto();
    try{if(personal&&!await personal.trabajador(id,c))return;}catch(e){toast(e.message,'err');return;}
    return openIMSSWorker(id);
  }
  if(accion==='reingresar')return doReactivar(id);
  return openTransferencia(id,{reingreso:accion==='traer',destino});
}
/* El número siguiente cuenta también las fichas en papelera: la base no permite repetirlos. */
async function numeroSiguienteCentro(propuesto){
  const campo=$('f-no_trab'),obra=OBRA.id;if(!campo)return;
  try{
    const {data}=await sb.rpc('control_numero_centro',{p_obra:obra});
    if($('f-no_trab')===campo&&OBRA?.id===obra&&campo.value===String(propuesto)&&data?.siguiente>propuesto)campo.value=data.siguiente;
  }catch(e){}
}
async function errorGuardarTrabajador(error,w,alta=false){
  return await numeroOcupado(error,w.obra_id,w.no_trab,alta,alta?fullName(w):'')||motivoNoGuardado(error);
}
/* ---------- DOS PERSONAS EDITANDO LA MISMA FICHA ----------
   Nunca se reintenta solo sobre otra versión: se comparan los cambios de cada quien y decide quien captura. Sólo se envían
   los datos que esta persona cambió. Devuelve false si no hay nada que comparar (la ficha ya no está en el centro). */
async function compararFichaCambiada(w,id,extra){
  const root=$('worker-form-body'),original=root?._wfOriginal,inicial=root?._wfInicial||{};if(!original)return false;
  const {data:hoy,error}=await sb.from('trabajadores').select('*').eq('id',id).maybeSingle();
  if(error||!hoy||hoy.obra_id!==original.obra_id||$('worker-form-body')!==root)return false;
  const mio={...w},docs=k=>Object.keys({...(original.docs||{}),...(k||{})});
  // Los documentos entregados se comparan uno por uno; si no chocan, se conservan los de ambos.
  const misDocs=docs(w.docs).filter(k=>!histIgual((w.docs||{})[k],(inicial.docs||original.docs||{})[k])),susDocs=docs(hoy.docs).filter(k=>!histIgual((hoy.docs||{})[k],(original.docs||{})[k]));
  if(misDocs.length&&!misDocs.some(k=>susDocs.includes(k)))mio.docs={...(hoy.docs||{}),...Object.fromEntries(misDocs.map(k=>[k,w.docs[k]]))};
  const mios=Object.keys(mio).filter(k=>!IGNORE_H.includes(k)&&(k==='docs'?misDocs.length>0:!(k in inicial&&histIgual(mio[k],inicial[k]))&&!histIgual(mio[k],original[k]))&&!histIgual(mio[k],hoy[k]));
  const suyos=Object.keys(hoy).filter(k=>!IGNORE_H.includes(k)&&!histIgual(hoy[k],original[k]));
  const choques=mios.filter(k=>suyos.includes(k)&&!(k==='docs'&&!misDocs.some(x=>susDocs.includes(x)))),libres=mios.filter(k=>!choques.includes(k));
  const quien={},autores=new Set();
  try{const h=await sb.from('historial').select('usuario,fecha,datos_antes,datos_despues').eq('trabajador_id',id).gte('fecha',original.updated_at).order('fecha',{ascending:true}).limit(50);
    (h.data||[]).forEach(x=>Object.keys(x.datos_despues||{}).forEach(k=>{if(!histIgual(x.datos_antes?.[k],x.datos_despues[k])){autores.add(x.usuario||'');quien[k]=`${x.usuario||'otra persona'}, ${new Date(x.fecha).toLocaleString('es-MX',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}`;}}));}catch(e){}
  if($('worker-form-body')!==root)return true;
  // Con tu propia cuenta no fue «otra persona»: fue otra ventana u otro equipo donde entraste.
  const yo=autores.size===1&&autores.has(USER?.email||'-');
  root._wfCompara={hoy,mio,libres,choques,id,extra,nombre:fullName(w),yo};
  const autor=k=>quien[k]?` <span class="fhint">(${esc(quien[k])})</span>`:'';
  modal2(`<div class="m-head"><h2>${yo?'Esta ficha ya había cambiado con tu cuenta':autores.size?'Otra persona cambió esta ficha':'Esta ficha cambió mientras la tenías abierta'}</h2><button class="x" onclick="closeModal2()" aria-label="Volver a la captura">×</button></div>
    <div class="m-body"><p style="margin-bottom:8px">Tu captura sigue abierta y no se ha guardado nada. Esto es lo que cambió mientras la tenías abierta:</p>
      ${suyos.filter(k=>!choques.includes(k)).length?`<p><b>${yo?'Ya estaba guardado':'Cambió la otra persona'}</b> (se conserva):</p><ul style="padding-left:20px">${suyos.filter(k=>!choques.includes(k)).map(k=>`<li>${esc(campoFicha(k))}: ahora dice <b>${esc(valorFicha(k,hoy[k]))}</b>${autor(k)}</li>`).join('')}</ul>`:''}
      ${libres.length?`<p style="margin-top:10px"><b>Tus cambios que se guardarán:</b></p><ul style="padding-left:20px">${libres.map(k=>`<li>${esc(campoFicha(k))}: <b>${esc(valorFicha(k,mio[k]))}</b></li>`).join('')}</ul>`:''}
      ${choques.length?`<p style="margin-top:10px"><b>${yo?'Ya se había guardado otro valor: elige cuál queda.':'Los dos cambiaron lo mismo: elige cuál queda.'}</b></p>${choques.map(k=>`<div style="border:1px solid var(--amber);border-radius:8px;padding:9px 12px;margin-top:8px"><b>${esc(campoFicha(k))}</b>
        <label style="display:flex;gap:8px;align-items:center;text-transform:none;margin-top:5px"><input type="radio" name="cf-${k}" value="suyo" checked style="width:18px;flex:none;margin:0"> <span>${esc(valorFicha(k,hoy[k]))}${autor(k)}</span></label>
        <label style="display:flex;gap:8px;align-items:center;text-transform:none;margin-top:5px"><input type="radio" name="cf-${k}" value="mio" style="width:18px;flex:none;margin:0"> <span>${esc(valorFicha(k,mio[k]))} <span class="fhint">(lo que capturaste)</span></span></label></div>`).join('')}`:''}
      ${mios.length?'':'<p style="margin-top:10px"><b>Tus datos ya son iguales a los de la ficha: no falta guardar nada.</b></p>'}</div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Volver a mi captura</button>${mios.length?'<button class="btn dark" id="cf-guardar" onclick="guardarSobreFichaNueva()">Guardar sobre la ficha actual</button>':''}</div>`,'md');
  return true;
}
async function guardarSobreFichaNueva(){
  const root=$('worker-form-body'),c=root?._wfCompara,btn=$('cf-guardar');if(!c||!btn||btn.disabled||!exigeEdicion())return;
  const elegidos=[...c.libres,...c.choques.filter(k=>document.querySelector(`input[name="cf-${k}"]:checked`)?.value==='mio')];
  if(!elegidos.length){closeModal2();closeModal(true);toast(c.yo?'Quedó la ficha como ya estaba guardada.':'Quedó la ficha como la dejó la otra persona.','ok');return;}
  const cambios=Object.fromEntries(elegidos.map(k=>[k,c.mio[k]??null]));
  const mal=fechasIncongruentes(cambios,c.hoy)[0];if(mal&&elegidos.includes(mal.k)){toast(mal.m,'err');return;}
  return unaVez(btn,async()=>{
    markWrite();
    const {data,error,ajeno}=await guardarCambio('trabajadores',c.id,{...cambios,actualizado_por:USER.email},c.hoy.updated_at);
    if(error&&!ajeno){toast(await errorGuardarTrabajador(error,{...c.hoy,...cambios}),'err');return;}
    if(!data?.length){closeModal2();if(!await compararFichaCambiada(c.mio,c.id,c.extra))toast('La ficha volvió a cambiar o ya no tienes acceso. No se guardó nada.','err');return;}
    closeModal2();
    await trasGuardarTrabajador(data[0],c.id,c.yo?'Cambios guardados. Quedó registrado en el historial.':'Se guardaron tus cambios junto con los de la otra persona. Quedó registrado en el historial.',c.extra?.contexto,c.nombre);
  });
}
/* ---------- ¿EL QUE ACABO DE DAR DE ALTA VENÍA EN PAPELES? -------------
   El control de papeles es la antesala del padrón, así que dar de alta a
   alguien es justo el momento en que su renglón deja de tener sentido.
   Antes nadie se acordaba de ir a cerrarlo y seguía sumando semanas.

   Se avisa DESPUÉS de guardar, no antes: el alta no se bloquea ni se
   condiciona a esto. Y no se cierra solo — un nombre parecido no es una
   prueba, así que se pregunta. */
async function cpAvisaAlta(nombre,trabajadorId=null,{papel='',ficha=trabajadorId}={}){
  if(!OBRA||!nombre||!ficha)return;
  // La persona puede pasar al siguiente pendiente antes de que llegue la respuesta: el aviso la espera en la lista.
  const sitio=$('alta-papeles'),enLista=()=>!!sitio&&SIGUE?.papeles===sitio;
  // Se dio de alta desde su renglón: ya se sabe quién es, se cierra sin preguntar.
  if(papel){await cpCerrarEnLista(papel,ficha,sitio);return;}
  const obra=OBRA.id,uid=USER?.id,origen=$('modals')?.firstElementChild;
  let r=null;
  try{
    const {data,error}=await sb.rpc('buscar_pendiente_parecido',{p_obra:OBRA.id,p_nombre:nombre});
    if(error)throw error;
    r=data;
  }catch(e){ return; }   // sin el Script 65 el alta sigue funcionando igual
  if(!r||!r.encontrado||!r.fila||OBRA?.id!==obra||USER?.id!==uid||!enLista()&&$('modals')?.firstElementChild!==origen)return;
  const f=r.fila, n=Number(f.semanas_adeudadas)||0;
  // Si sigue abierta la ventana de «qué sigue», se avisa ahí mismo: una sola ventana al terminar el alta.
  if(enLista()){
    sitio.innerHTML=`<div style="background:var(--amber-bg);border:1px solid var(--amber);border-radius:8px;padding:10px 12px;margin-top:10px"><b>Ya venía en el control de papeles:</b> ${esc(f.nombre_completo)}, ${n} semana(s) sin entregar documentación.${r.exacto?'':` Lo diste de alta como ${esc(nombre)}: confirma que sea la misma persona.`} Si no se cierra ese renglón, seguirá contando semanas.
      <div style="margin-top:7px"><button class="btn" onclick="unaVez(this,()=>cpCerrarEnLista('${esc(f.id)}','${esc(ficha)}',$('alta-papeles')))">Sí es la misma persona: cerrar su renglón</button></div></div>`;
    return;
  }
  modal(`
    <div class="m-head" style="background:var(--amber-bg)"><h2>📂 Ya venía en el control de papeles</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="font-size:15px;line-height:1.7"><b>${esc(f.nombre_completo)}</b> llevaba <b style="color:var(--red);font-size:20px">${n}</b> semana(s) asistiendo sin entregar documentación.</p>
      <p style="color:var(--mut);font-size:12.5px">Como ya quedó dado de alta, ese renglón deja de tener sentido: si no se cierra, va a seguir contando semanas en la lista de pendientes.</p>
      <div class="kv"><b>Ingresó en la semana</b><span><b>${esc(f.semana_ingreso||'—')}</b></span></div>
      <div class="kv"><b>Última vez registrado</b><span>${esc(f.ultima_semana_registrada||'—')}</span></div>
      ${r.exacto?'':`<div class="kv" style="background:var(--amber-bg)"><b>Ojo</b><span>En el control de papeles está como <b>${esc(f.nombre_completo)}</b> y lo diste de alta como <b>${esc(nombre)}</b>. Si son dos personas distintas, no lo cierres.</span></div>`}
    </div>
    <div class="m-foot">
      ${trabajadorId?`<button class="btn" onclick="closeModal();openDetail('${esc(trabajadorId)}')">Abrir ficha</button>`:''}
      <button class="btn" onclick="closeModal()">No es la misma persona</button>
      <button class="btn dark" onclick="unaVez(this,async()=>{if(await cpCerrarPorAlta('${f.id}','${esc(ficha)}'))closeModal();})">✔ Sí, cerrar su renglón</button>
    </div>`,'sm');
}
async function cpCerrarEnLista(id,trabajadorId,sitio){
  if(await cpCerrarPorAlta(id,trabajadorId)&&sitio)sitio.innerHTML='<p style="background:var(--green-bg);border-radius:8px;padding:9px 12px;margin-top:10px">✔ Su renglón del control de papeles quedó cerrado: ya está en el padrón.</p>';
}
async function cpCerrarPorAlta(id,trabajadorId){
  markWrite();
  const {error}=await sb.rpc('marcar_pendiente_en_padron',{p_id:id,p_trabajador:trabajadorId,p_usuario:USER.email});
  if(error){toast(motivoNoGuardado(error,'No se cerró su renglón del control de papeles: '),'err');return false;}
  toast('Cerrado en el control de papeles: ya está en el padrón.','ok');
  if(typeof PAPELES!=='undefined'&&VIEW==='papeles')await cpCargar();
  return true;
}
async function doActivar(id){
  const w=WORKERS.find(x=>x.id===id);
  const falt=datosFaltantes(w);
  const msg=falt.length
    ?`A este trabajador aún le falta: ${falt.join(', ')}.\n\n¿Marcarlo como ACTIVO de todos modos?`
    :'¿Marcar a este trabajador como ACTIVO?';
  if(!exigeEdicion()||!confirm(msg))return;
  markWrite();
  const {error,dudoso}=await guardarCambio('trabajadores',id,{estatus:'ACTIVO',pendiente_manual:false,motivo_pendiente:'',actualizado_por:USER.email},w.updated_at,{filtro:q=>q.eq('estatus','PENDIENTE')});
  if(error){toast(dudoso?error.message:motivoNoGuardado(error,'Sigue PENDIENTE: '),'err');return;}
  closeModal();toast('Trabajador marcado como ACTIVO.','ok');
  await loadObraData(OBRA.id,{trasGuardar:['trabajadores','control_altas_bajas_cortas']});refreshCounts();
}

