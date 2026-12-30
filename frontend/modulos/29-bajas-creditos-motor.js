/* --- NUEVA OBRA --- */
function openNuevaObra(){
  if(!esAdmin()){toast('Solo el administrador puede crear centros de trabajo.','err');return;}
  modal(`
    <div class="m-head"><h2>➕ Nueva obra / centro de trabajo</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="c2" style="grid-column:span 2"><label>Nombre *</label><input id="no-nombre" placeholder="OBRA BIENESTAR TIZAYUCA"></div>
        <div class="c2" style="grid-column:span 2"><label>Ubicación</label><input id="no-ubic"></div>
        <div><label>Empresa propietaria</label><select id="no-empresa">${Object.values(EMPRESAS).map(e=>`<option value="${e.codigo}" ${EMPRESA_ACTIVA===e.codigo?'selected':''}>${esc(e.nombre)}</option>`).join('')}</select></div>
        <div><label>Tipo</label><select id="no-tipo"><option>OBRA</option><option>OFICINA</option></select></div>
        <div><label>Registro patronal IMSS</label><input id="no-rp"></div>
        <div><label>Registro SIROC</label><input id="no-siroc"></div>
        <div><label>Prima de riesgo (%)</label><input id="no-prima" type="number" step="0.00001" placeholder="7.58875"></div>
      </div>
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cancelar</button>
    <button class="btn dark" onclick="unaVez(this,saveNuevaObra)">💾 Crear obra</button></div>`,'md');
}
async function saveNuevaObra(){
  if(!esAdmin()){toast('Solo el administrador puede crear centros de trabajo.','err');return;}
  const n=$('no-nombre').value.trim().toUpperCase();
  if(!n){toast('Ponle nombre a la obra.','err');return;}
  const empresa=$('no-empresa').value,campo=$('no-nombre'),op=campo._op||(campo._op=nuevaOperacion());
  markWrite();
  const {data:filas,error}=await guardarNuevo('obras',{nombre:n,ubicacion:$('no-ubic').value.trim().toUpperCase(),empresa_codigo:empresa,tipo:$('no-tipo').value,
    registro_patronal:$('no-rp').value.trim().toUpperCase(),registro_siroc:$('no-siroc').value.trim().toUpperCase(),
    prima_rt:$('no-prima').value?parseFloat($('no-prima').value):null,orden:OBRAS.length+1},op,{que:'el centro',ignorar:['orden']}),creada=filas?.[0];
  if(error){toast(error.code==='23505'?'No se creó: ya hay un centro con ese nombre.':motivoNoGuardado(error,'No se creó el centro: '),'err');return;}
  closeModal();toast('Obra creada.','ok');
  const {data}=await sb.from('obras').select('*').order('orden');
  OBRAS=data||OBRAS;EMPRESA_ACTIVA=empresa;
  if(creada)await selectObra(creada.id);else renderObraBar();
}
/* --- VERIFICADOR DE NÚMEROS VS REPORTE NOI (PDF) --- */
function openVerificadorNOI(){
  modal(`
    <div class="m-head"><h2>🔢 Verificar números vs reporte de nómina NOI</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);font-size:12.5px;margin-bottom:12px">Sube el PDF "Reporte de la nómina" de NOI (acepta <b>clásico</b>, <b>moderno semanal</b> y <b>moderno quincenal</b> de oficina). Leo cada trabajador (clave, NSS, RFC, CURP, <b>SD, SDI</b> y el neto <b>quincenal/semanal</b>) y lo cruzo contra la base: te muestro las diferencias y eliges cuáles aplicar. Nada se modifica sin tu confirmación. Hazlo <b>antes</b> de preparar la fotografía de la semana en el Conciliador General.</p>
      <input type="file" id="vn-file" accept=".pdf" onchange="verificarNOI(this)">
      <div id="vn-out" style="margin-top:14px;max-height:420px;overflow:auto"></div>
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
}
async function verificarNOI(inp){
  window._VN=[];
  const file=inp.files[0]; if(!file)return;
  $('vn-out').innerHTML=skeletonRows(8,'1.5fr 1fr 1fr 1fr','Leyendo el reporte de NOI y cruzando contra la base...');
  try{
    const buf=await file.arrayBuffer();
    const doc=await pdfjsLib.getDocument({data:buf}).promise;
    let txt='';
    for(let p=1;p<=doc.numPages;p++){const tc=await(await doc.getPage(p)).getTextContent();txt+=tc.items.map(i=>i.str).join(' ')+' \n';}
    // Acepta AMBOS formatos del reporte NOI y se queda con lo que encuentre cada uno:
    //  · CLÁSICO: clave 7.00 … NSS(11) RFC CURP SD (ese orden).
    //  · MODERNO: clave NOMBRE … RFC CURP … SD(diario) NSS(11) fecha_alta.
    // Se corren los dos y se unen por CURP (un PDF es de un solo formato, así que
    // no chocan). El clásico queda EXACTO como estaba: solo se AGREGA el moderno.
    // Se corren TRES lectores y se unen por CURP (cada PDF es de un solo formato):
    //  · CLÁSICO: clave 7.00 … NSS(11) RFC CURP SD.
    //  · MODERNO (semanal): clave NOMBRE … RFC CURP fecha NSS SD SDI.
    //  · MODERNO 2 (quincenal, oficina): clave días … NSS RFC CURP SD fecha …
    //    Completa … NOMBRE SDI 8. Trae SDI y el NETO (quincenal si la quincena
    //    está completa). pdf.js revuelve columnas: patrón deducido del texto real.
    const nnum=s=>parseFloat(String(s).replace(/,/g,''));
    const rxClasico=/(\d{1,4})\s+7\.00[\s\S]{0,220}?(\d{11})\s+([A-ZÑ&]{4}\d{6}[A-Z0-9]{2,3})\s+([A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d)\s+([\d,]+\.\d{2})/g;
    const rxModerno=/(\d{1,5})\s+[^\d\n]{3,60}?\s+([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3})\s+([A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d)\s+\d{2}\/\d{2}\/\d{4}\s+(\d{10,11})\s+([\d,]+\.\d{2})(?:\s+([\d,]+\.\d{2}))?/g;
    const rxModerno2=/(\d{1,5})\s+([\d.,]+)\s+[\d.,]+\s+[\d.,]+\s+([\d.,]+)\s+(?:[\d.,]+\s+){5}(\d{10,11})\s+([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{2,3})\s+([A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d)\s+([\d,]+\.\d{2})\s+\d{2}\/\d{2}\/\d{4}[\s\S]{0,40}?Completa\s+[\d.,]+\s+[\d.,]+\s+[A-ZÑÁÉÍÓÚ][A-ZÑÁÉÍÓÚ ]+?\s+([\d,]+(?:\.\d+)?)\s+[\d,]+(?:\.\d+)?\s+8\b/g;
    const porCurp=new Map();let m;
    while((m=rxClasico.exec(txt))!==null){const e={clave:parseInt(m[1]),nss:m[2],rfc:m[3],curp:m[4],sd:nnum(m[5]),sdi:null,quincenal:null};if(!porCurp.has(e.curp))porCurp.set(e.curp,e);}
    while((m=rxModerno.exec(txt))!==null){const e={clave:parseInt(m[1]),rfc:m[2],curp:m[3],nss:m[4],sd:nnum(m[5]),sdi:m[6]?nnum(m[6]):null,quincenal:null};if(!porCurp.has(e.curp))porCurp.set(e.curp,e);}
    while((m=rxModerno2.exec(txt))!==null){const dias=nnum(m[2]),neto=nnum(m[3]);const e={clave:parseInt(m[1]),nss:m[4],rfc:m[5],curp:m[6],sd:nnum(m[7]),sdi:nnum(m[8]),quincenal:(dias>=15?neto:null)};if(!porCurp.has(e.curp))porCurp.set(e.curp,e);}
    const encontrados=[...porCurp.values()],sinLeer=vnSinLeer(txt,encontrados);
    // De qué fechas es: un reporte viejo regresaría los sueldos de entonces, por eso no trae nada marcado.
    const de=contextoArchivoNOI({filas:txt,nombre:file.name}),viejo=!!de.hasta&&Date.parse(today())-Date.parse(de.hasta)>21*864e5;
    if(!encontrados.length){$('vn-out').innerHTML='<div class="empty">No pude extraer trabajadores del PDF (¿es el "Reporte de la nómina" de NOI, clásico o moderno?).</div>';return;}
    const {data:allW,error:padronError}=await leerPorEmpresa('trabajadores','id,obra_id,no_trab,nss,curp,rfc,sd,sdi,sal_semanal,periodo_pago,primer_apellido,segundo_apellido,nombres,estatus,fecha_baja,updated_at',q=>q.eq('eliminado',false));
    if(padronError){toast('No se pudo comparar NOI: '+padronError.message,'err');return;}
    const difs=[],centro=centroDeNOI(allW||[],encontrados);let ok=0;
    encontrados.forEach(e=>{
      const {w,otras}=vnFicha(allW||[],e,centro);
      if(!w){difs.push({e,tipo:'NO ESTÁ EN LA BASE',det:''});return;}
      const d=[];let numDif=false,sdDif=false,sdiDif=false,quinDif=false;
      if((w.no_trab??null)!==e.clave){d.push(`número: base #${w.no_trab??'—'} vs NOI #${e.clave}`);numDif=true;}
      if(w.nss!==e.nss)d.push(`NSS: base ${w.nss||'—'} vs NOI ${e.nss}`);
      if(Math.abs((Number(w.sd)||0)-e.sd)>0.01){d.push(`SD: base $${money(w.sd)} vs NOI $${money(e.sd)}`);sdDif=true;}
      if(e.sdi!=null&&Number(w.sdi)!==Number(e.sdi)
        &&((String(e.sdi).split('.')[1]||'').length>2||(String(w.sdi).split('.')[1]||'').length<=2||Math.abs(Number(w.sdi)-Number(e.sdi))>.01)){
        d.push(`SDI: base $${esc(w.sdi??'—')} vs NOI $${esc(e.sdi)}`);sdiDif=true;
      }
      if(e.quincenal!=null&&Math.abs((Number(w.sal_semanal)||0)-e.quincenal)>0.01){d.push(`${(w.periodo_pago==='QUINCENAL'?'quincenal':'sueldo')}: base $${money(w.sal_semanal)} vs NOI $${money(e.quincenal)}`);quinDif=true;}
      const neto=vnNeto(w,e,sdDif,sdiDif,quinDif);
      if(d.length)difs.push({e,w,otras,tipo:'DIFERENCIA',det:d.join(' · '),numDif,sdDif,sdiDif,quinDif,neto,viejo}); else ok++;
    });
    // números NOI no usados y duplicados en base
    const persona=r=>{const w=(allW||[]).find(x=>x.rfc===r||x.curp===r);return w?`${esc(fullName(w))} (${esc(r)})`:esc(r);};
    $('vn-out').innerHTML=`
      <div role="status" style="border:1px solid var(--${viejo?'red':de.hasta?'line':'amber'});border-radius:8px;padding:9px 12px;margin-bottom:10px;font-size:13px">${de.hasta?`<b>Reporte del ${fmtD(de.desde)} al ${fmtD(de.hasta)}.</b>${viejo?` Terminó hace ${Math.round((Date.parse(today())-Date.parse(de.hasta))/864e5)} días: sus sueldos pueden ser los de entonces. <b>No se marcó ningún cambio;</b> marca sólo lo que compruebes.`:''}`:'No se encontró en el archivo de qué fechas es el reporte. Comprueba que sea el más reciente antes de guardar.'}</div>
      ${sinLeer.length?`<div role="alert" style="border:1px solid var(--red);border-radius:8px;padding:9px 12px;margin-bottom:10px;font-size:13px"><b>${sinLeer.length===1?'1 persona del PDF no se pudo leer':sinLeer.length+' personas del PDF no se pudieron leer'}</b> y no se comparó: ${sinLeer.slice(0,20).map(persona).join(', ')}${sinLeer.length>20?` y ${sinLeer.length-20} más`:''}. Revisa en NOI su NSS, RFC, CURP y salario.</div>`:''}
      <div class="stats" style="margin-bottom:10px">
        <div class="stat g"><div class="n">${ok}</div><div class="l">Coinciden al 100%</div></div>
        <div class="stat r"><div class="n">${difs.length}</div><div class="l">Con diferencias</div></div>
        <div class="stat b"><div class="n">${encontrados.length}</div><div class="l">Leídos del NOI</div></div>
        ${sinLeer.length?`<div class="stat r"><div class="n">${sinLeer.length}</div><div class="l">Sin leer</div></div>`:''}
      </div>
      ${difs.map((d,i)=>`<div class="hist-item"><div class="hist-top"><span class="badge ${d.tipo==='DIFERENCIA'?'PENDIENTE':'BAJA'}">${d.tipo}</span>
        <span class="who">${esc(d.w?fullName(d.w):('CURP '+d.e.curp))} · NOI #${d.e.clave}${d.w&&(d.w.obra_id!==centro||d.w.estatus==='BAJA')?' · '+esc(OBRAS.find(o=>o.id===d.w.obra_id)?.nombre||'otro centro')+(d.w.estatus==='BAJA'?' (baja)':''):''}</span></div>
        <div style="font-size:12.5px;color:var(--txt)">${esc(d.det)||'Alta en NOI pero sin registro en la base'}</div>
        ${d.w?vnOpciones(d,i):''}</div>`).join('')||`<div class="empty">${sinLeer.length?'Las personas que sí se leyeron cuadran con NOI. Falta revisar a las que no se pudieron leer.':'✔ Todo cuadra con NOI.'}</div>`}
      ${puedeEditarTrabajador()&&difs.some(d=>d.w&&(d.numDif||d.sdDif||d.sdiDif||d.quinDif))?`<div style="margin-top:12px">
        <button class="btn dark" id="vn-aplicar" onclick="aplicarVN()">Guardar los cambios marcados</button>
        <div class="fhint" style="margin-top:6px">Los números se intercambian todos juntos: nadie se queda sin número. Si un número lo tiene alguien que no está en la lista o una ficha en la papelera, esa persona no cambia y se te dice por qué. El NSS nunca se cambia solo. Todo queda en el historial.</div>
      </div>`:''}`;
    window._VN=difs;
  }catch(e){$('vn-out').innerHTML='<div class="empty">Error al leer: '+esc(typeof textoError==='function'?textoError(e):e.message||e)+'</div>';}
}
/* Personas que el PDF menciona y ningún lector pudo sacar completas (un NSS o una CURP con un carácter de menos): se buscan por su RFC
   de persona física y por su CURP. Los RFC de empresa llevan tres letras y no cuentan. */
function vnSinLeer(txt,leidos){
  const unicos=rx=>[...new Set([...String(txt).matchAll(rx)].map(x=>x[1]))],rfc=new Set(leidos.map(e=>e.rfc)),curp=new Set(leidos.map(e=>e.curp)),raiz=new Set(leidos.map(e=>e.curp.slice(0,10)));
  const faltan=unicos(/(?<![A-ZÑ&\d])([A-ZÑ&]{4}\d{6}[A-Z\d]{3})(?![A-ZÑ&\d])/g).filter(r=>!rfc.has(r));
  // La misma persona no se cuenta dos veces por traer RFC y CURP.
  const con=new Set(faltan.map(r=>r.slice(0,10)));
  return [...faltan,...unicos(/(?<![A-ZÑ\d])([A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z\d]\d)(?![A-ZÑ\d])/g).filter(c=>!curp.has(c)&&!con.has(c.slice(0,10))&&!raiz.has(c.slice(0,10)))];
}
/* Sueldos que bajan o quedan abajo del mínimo: pueden ser correctos, pero nunca se marcan ni se guardan sin decirlo aparte. */
function vnRiesgos(d){
  const w=d.w,r=[],baja=(a,b)=>Number(a)>0&&Number(b)<Number(a)-.01,periodo=w.periodo_pago==='QUINCENAL'?'quincenal':'semanal';
  let sm=0;try{sm=Number(minimoVigente().sm)||0;}catch(_){/* Sin valores fiscales no se compara. */}
  if(d.sdDif){
    if(baja(w.sd,d.e.sd))r.push({k:'sdDif',t:`el salario diario baja de $${money(w.sd)} a $${money(d.e.sd)}`});
    if(sm&&d.e.sd<sm)r.push({k:'sdDif',t:`el salario diario de $${money(d.e.sd)} es menor al salario mínimo ($${money(sm)})`});
  }
  if(d.sdiDif&&baja(w.sdi,d.e.sdi))r.push({k:'sdiDif',t:`el SDI baja de $${w.sdi} a $${d.e.sdi}`});
  if(d.quinDif&&baja(w.sal_semanal,d.e.quincenal))r.push({k:'quinDif',t:`el neto ${periodo} baja de $${money(w.sal_semanal)} a $${money(d.e.quincenal)}`});
  if(d.neto&&baja(d.neto.actual,d.neto.nuevo))r.push({k:'neto',t:`el neto ${periodo} baja de $${money(d.neto.actual)} a $${money(d.neto.nuevo)}`});
  return r;
}
/* La ficha que se corrige es la del centro del reporte (ver fichaDeNOI); las demás de la misma persona se muestran y no se tocan. */
function vnFicha(todas,e,centro){
  const w=fichaDeNOI(todas,e,centro);
  return {w,otras:w?todas.filter(x=>x!==w&&(x.curp===e.curp||x.nss&&x.nss===e.nss)).sort((a,b)=>(b.estatus==='ACTIVO')-(a.estatus==='ACTIVO')):[]};
}
/* Al cambiar SD o SDI, el neto que paga la nómina también cambia: se calcula con el mismo motor y se guarda junto.
   Si hoy cobra algo distinto a lo que da su salario diario (con los valores de hoy o con los del año anterior), no se marca solo:
   puede ser un neto pactado. */
function vnNeto(w,e,sdDif,sdiDif,quinDif){
  if(!sdDif&&!sdiDif||quinDif||e.quincenal!=null)return null;
  try{
    const actual=Number(w.sal_semanal)||0,nuevo=Math.round(sueldoNetoPeriodo(e.sd,e.sdi??w.sdi,w).neto*100)/100;
    if(!(nuevo>0)||Math.abs(nuevo-actual)<=.01)return null;
    const antes=sueldoNetoPeriodo(w.sd,w.sdi,w).neto,bruto=(Number(w.sd)||0)*(w.periodo_pago==='QUINCENAL'?15:7);
    return {actual,nuevo,segunSalario:!actual||Math.abs(actual-antes)<=1||Math.abs(actual-bruto)<=1||netoDeValoresAnteriores(w)};
  }catch(_){return null;}
}
function vnOpciones(d,i){
  const w=d.w,activa=w.estatus==='ACTIVO',centro=x=>OBRAS.find(o=>o.id===x.obra_id)?.nombre||'otro centro',periodo=w.periodo_pago==='QUINCENAL'?'quincenal':'semanal';
  const riesgos=vnRiesgos(d),libre=k=>!d.viejo&&!riesgos.some(x=>x.k===k);
  const caja=(id,on,txt)=>`<label style="display:inline-flex;align-items:center;gap:6px;margin:0;text-transform:none;font-size:12.5px"><input type="checkbox" id="${id}" style="width:18px;height:18px;flex:none;margin:0" ${on&&activa?'checked':''}> <span>${txt}</span></label>`;
  return `<div style="font-size:12px;color:var(--mut);margin-top:3px">Ficha que se corrige: <b>${esc(centro(w))} · ${esc(w.estatus)}</b>${d.otras?.length?' · también tiene ficha en '+d.otras.map(x=>esc(centro(x)+' ('+x.estatus+')')).join(', ')+', que no se toca':''}</div>
    ${activa?'':`<div style="font-size:12px;color:var(--amber)">⚠ ${d.otras?.some(x=>x.estatus==='ACTIVO')?'La ficha de este centro está dada de baja; la activa está en otro centro':'No tiene una ficha activa'}: revisa antes de marcar.</div>`}
    <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:8px 16px">
      ${d.numDif?caja('vn-n-'+i,!d.viejo,`Número NOI <b>#${d.e.clave}</b>`):''}
      ${d.sdDif?caja('vn-s-'+i,libre('sdDif'),`SD NOI <b>$${money(d.e.sd)}</b>`):''}
      ${d.sdiDif?caja('vn-sdi-'+i,libre('sdiDif'),`SDI NOI <b>$${esc(d.e.sdi)}</b>`):''}
      ${d.quinDif?caja('vn-q-'+i,libre('quinDif'),`Neto ${periodo} NOI <b>$${money(d.e.quincenal)}</b>`):''}
      ${d.neto?caja('vn-ne-'+i,d.neto.segunSalario&&libre('neto')&&libre('sdDif'),`Neto ${periodo}: hoy <b>$${money(d.neto.actual)}</b> → quedará <b>$${money(d.neto.nuevo)}</b>`):''}
    </div>${riesgos.length?`<div style="font-size:12px;color:var(--red);margin-top:4px">⚠ ${esc(riesgos.map(x=>x.t).join('; ').replace(/^./,x=>x.toUpperCase()))}. Viene sin marcar: márcalo sólo si es correcto.</div>`:''}${d.neto&&!d.neto.segunSalario?'<div style="font-size:12px;color:var(--amber);margin-top:4px">⚠ Hoy cobra un neto distinto al que da su salario diario. Si es un sueldo pactado, déjalo sin marcar y ajústalo en su ficha.</div>':''}`;
}
/* --- ASISTENTE SALARIO MÍNIMO CONASAMI --- */
/* Mínimo general vigente hoy o, en un alta o reingreso programado, el del día en que entra. */
function minimoVigente(ingreso){
  const f=FISC([today(),String(ingreso||'')].sort().at(-1)),v=vigenciaFiscal('SM_GENERAL',f.fecha);
  return {sm:f.sm,texto:v?`mínimo general vigente $${money(f.sm)} (${esc(v.fuente)})`:`último mínimo registrado $${money(f.sm)} · <span style="color:var(--amber)">falta capturar el de ${f.anio} en Sistema → Valores fiscales</span>`};
}
function smAssist(extra){
  const f=minimoVigente($('f-fecha_reingreso')?.value||$('f-fecha_alta')?.value);
  const sd=Math.round((f.sm+extra)*100)/100;
  $('f-sd').value=sd;
  const sdiEl=$('f-sdi');sdiEl.value=sdiInicialSugerido(sd,$('f-fecha_reingreso')?.value||$('f-fecha_alta')?.value);(sdiEl.dataset||(sdiEl.dataset={})).sugerido=sdiEl.value;
  let nn;try{nn=sueldoNetoPeriodo(sd,$('f-sdi').value,trabajadorNominaFormulario());}catch(e){$('h-sd').textContent=e.message;return;}
  // Un salario que sigue siendo la sugerencia del puesto cambia con el SD; uno escrito a mano se conserva y se avisa.
  const sal=$('f-sal_semanal'),neto=nn.neto.toFixed(2);let salAviso='';
  if(!sal.value||(sal.dataset?.sugerido!=null&&sal.value===sal.dataset.sugerido)){sal.value=neto;(sal.dataset||(sal.dataset={})).sugerido=neto;}
  else if(Number(sal.value)!==Number(neto))salAviso=` <span style="color:var(--amber)">Se conservó el salario del periodo capturado ($${money(Number(sal.value))}).</span>`;
  $('h-sd').innerHTML=`<b>SD $${money(sd)} = $${money(f.sm)} + $${extra}</b> · ${f.texto} · <b>${nn.periodo.toLowerCase()} NETO estimado $${money(nn.neto)}</b> (bruto − ISR/subsidio − IMSS, con su motor correspondiente).${salAviso}`;
  if(typeof wfNetoAviso==='function')wfNetoAviso();
}

/* --- BAJAS CON MOTIVO LEGAL Y DOCUMENTO SEGÚN MOTIVO --- */
const MOTIVOS_BAJA=['RENUNCIA VOLUNTARIA','TERMINO DE CONTRATO U OBRA','MUTUO ACUERDO','ABANDONO DE TRABAJO','DESPIDO JUSTIFICADO (ART. 47 LFT)','DEFUNCION','OTRO'];
function altaBajaMismaSemana(w,fechaBaja){
  if(!w?.fecha_alta||!fechaBaja||fechaBaja<w.fecha_alta||!OBRA||w.obra_id!==OBRA.id)return false;
  const sem=semanaNominaDe(w,fechaBaja);
  if(!semanaValida(sem))return false;
  const [inicio,fin]=rangoRetencion(w,'S'+sem);
  return w.fecha_alta>=inicio&&w.fecha_alta<=fin;
}
function bajaCortaPreview(id){
  const w=WORKERS.find(x=>x.id===id),el=$('b-corta-alert');if(!el)return;
  const fecha=$('b-fecha')?.value||'';
  el.style.display=altaBajaMismaSemana(w,fecha)?'block':'none';
}
function openBaja(id,opciones={}){return window.PLATINUM_BAJA.abrir(id,opciones);}
async function doBaja(id){return window.PLATINUM_BAJA.confirmar(id);}
function generarBajaDoc(id){
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  const cat=w.motivo_baja||'RENUNCIA VOLUNTARIA';
  if(cat==='OTRO'&&/SEPARACION LFT \[(SI|ART50)\]/.test(w.observaciones||'')){
    toast('Separación con indemnización: prepara el convenio revisado jurídicamente. No se genera una renuncia ni un término de obra para este supuesto.','ok');return;
  }
  if(cat==='RENUNCIA VOLUNTARIA')return openRenuncia(id);
  if(cat==='DESPIDO JUSTIFICADO (ART. 47 LFT)')return openRescision(id);
  if(cat==='ABANDONO DE TRABAJO')return openActaAbandono(id);
  if(cat==='DEFUNCION')return openDefuncion(id);
  return openConvenio(id); // TERMINO DE CONTRATO U OBRA, MUTUO ACUERDO, OTRO
}
/* v.4: generar el DOCUMENTO de separación aunque el trabajador siga ACTIVO
   (renuncia + recibo, convenio, aviso de rescisión, acta de abandono, defunción)
   SIN darlo de baja ni tocar la base. Útil para imprimirlo y recabar firma antes
   de procesar la baja. Parchea los datos en memoria solo para armar el documento
   y los restaura enseguida. Si además se quiere registrar la baja, se usa "Dar de
   BAJA". */
function openSeparacionDoc(id){
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  modal(`
    <div class="m-head"><h2>📄 Documento de separación · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px">Genera el documento (renuncia + recibo de finiquito, convenio, aviso de rescisión, acta de abandono o pago a beneficiarios) <b>sin dar de baja</b> al trabajador — queda ACTIVO. Ideal para imprimirlo y recabar la firma antes de procesar la baja. Cuando ya vayas a formalizarla, usa <b>“Dar de BAJA”</b>.</p>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div><label>Fecha de separación *</label><input id="sd-fecha" type="date" value="${today()}"></div>
        <div><label>Motivo (define el documento) *</label><select id="sd-motivo">${MOTIVOS_BAJA.map(m=>`<option ${m===(w.motivo_baja||'')?'selected':''}>${m}</option>`).join('')}</select></div>
        <div><label>Monto finiquito ($)</label><input id="sd-fin" type="number" step="0.01" value="${w.monto_finiquito??''}" placeholder="usa 🧮 Prestaciones para calcularlo"></div>
        <div><label>Detalle / observación</label><input id="sd-det" placeholder="opcional"></div>
      </div>
      <p style="margin-top:10px;font-size:11.5px;color:var(--mut)">Renuncia → carta de renuncia + recibo · Término de contrato/obra o mutuo acuerdo → convenio de terminación (art. 53 LFT) + recibo · Despido justificado → aviso de rescisión (RH-RES-04) · Abandono → acta por inasistencias (RH-RES-02) · Defunción → pago a beneficiarios (art. 115). <b>No cambia el estatus del trabajador.</b></p>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn dark" onclick="generarSeparacionDoc('${id}')">📄 Generar documento</button>
    </div>`,'md');
}
function generarSeparacionDoc(id){
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  const f=$('sd-fecha').value||today();
  const cat=$('sd-motivo').value;
  const fin=$('sd-fin').value?parseFloat($('sd-fin').value):null;
  const det=$('sd-det').value.trim().toUpperCase();
  // parche EN MEMORIA (no se guarda; no cambia el estatus). Se restaura enseguida.
  const bak={fecha_baja:w.fecha_baja,monto_finiquito:w.monto_finiquito,motivo_baja:w.motivo_baja,observaciones:w.observaciones};
  w.fecha_baja=f; w.monto_finiquito=fin; w.motivo_baja=cat;
  if(det)w.observaciones=(w.observaciones?w.observaciones+' | ':'')+'SEPARACION (borrador): '+cat+' — '+det;
  closeModal();
  try{ generarBajaDoc(id); }         // los generadores leen w.* de forma síncrona
  finally{ Object.assign(w,bak); }   // restaura los valores originales de inmediato
  toast(cat==='RENUNCIA VOLUNTARIA'?'Revisa los datos y pulsa «Generar e imprimir». El trabajador sigue ACTIVO.':['DESPIDO JUSTIFICADO (ART. 47 LFT)','ABANDONO DE TRABAJO'].includes(cat)?'Revisa el documento y guárdalo para imprimirlo. El trabajador sigue ACTIVO.':'Documento generado (borrador, sin baja). El trabajador sigue ACTIVO.','ok');
}
function bajaDocBase(w){
  const codigo=empresaDeTrabajador(w),cc=cartaCfg(codigo),e=datosPatron(codigo);
  const fmtL=d=>{const x=new Date((d||today())+'T12:00');return `${x.getDate()} de ${MES[x.getMonth()].toLowerCase()} de ${x.getFullYear()}`;};
  return {cc,e,fmtL,codigo,EMP:`&ldquo;<b>${e.razon?esc(e.razon):'____________________'}</b>&rdquo;${cc.sufijo?' '+esc(cc.sufijo):''}`};
}
/* La persona sigue activa: el papel lo dice, para que no se confunda con una baja ya registrada. */
const DOC_BORRADOR='<div style="text-align:center;font:700 11px Arial,sans-serif;letter-spacing:1px;margin:0 0 14px">BORRADOR · LA BAJA NO ESTÁ REGISTRADA</div>';
function docWin(html,titulo,borrador=false){
  const win=window.open('','_blank');
  if(!win){toast('Permite ventanas emergentes.','err');return;}
  win.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
  <style>body{font-family:'Times New Roman',serif;font-size:13px;line-height:1.7;color:#111;max-width:700px;margin:40px auto;padding:0 34px;text-align:justify}
  h1{font-size:15px;text-align:center;letter-spacing:1px}
  .fecha{text-align:right;margin:18px 0}
  .firmas{display:flex;justify-content:space-between;gap:26px;margin-top:80px;text-align:center}
  .firmas div{flex:1;border-top:1px solid #111;padding-top:6px;font-size:11px}
  @media print{body{margin:10mm auto}}</style></head><body>${borrador?DOC_BORRADOR:''}${html}
  <script>window.onload=()=>window.print()<\/script></body></html>`);
  win.document.close();
}
/* Un solo texto para el documento individual, los legajos y las chequeras. */
/* Sin importe capturado queda el espacio para escribirlo: el documento no afirma un pago de $0.00. */
function importeDocumento(monto){return monto==null||monto===''?'$______________ (________________________________________)':`$${money(Number(monto)||0)} (${numLetras(Number(monto)||0)})`;}
function convenioHTML(w,{monto=w.monto_finiquito,fecha=w.fecha_baja,motivo=w.motivo_baja,baja=w.fecha_baja}={}){
  const {cc,e,fmtL,EMP,codigo}=bajaDocBase(w);
  // Con otro motivo la causa y su fundamento se escriben a mano: no se afirma una conclusión de obra que no ocurrió.
  const [causa,articulo]=motivo==='MUTUO ACUERDO'?['mutuo consentimiento','53 fracción I']:motivo==='TERMINO DE CONTRATO U OBRA'?['conclusión de la obra o etapa para la cual fue contratado','53 fracción III']:['_______________________________','________________'];
  return `${avisoPatronHTML(codigo,['razon','representante'],e)}
  <h1>CONVENIO DE TERMINACIÓN DE LA RELACIÓN DE TRABAJO</h1>
  <div class="fecha">${esc(cc.lugar)}, a ${fmtL(fecha)}</div>
  <p>Convenio que celebran ${EMP} ("EL PATRÓN") y <b>${esc(fullName(w))}</b> ("EL TRABAJADOR"), quien prestó servicios como <b>${esc(w.puesto||'TRABAJADOR')}</b> desde el ${fmtL(w.fecha_alta)}, para dar por <b>terminada la relación de trabajo por ${causa}</b>, con fundamento en el artículo ${articulo} de la Ley Federal del Trabajo, a partir del ${fmtL(baja)}.</p>
  <p>"EL TRABAJADOR" recibe en este acto la cantidad de <b>${importeDocumento(monto)}</b> por concepto de finiquito, que comprende las partes proporcionales de aguinaldo, vacaciones, prima vacacional y demás prestaciones devengadas, manifestando que no se le adeuda cantidad alguna por salario, tiempo extraordinario ni prestación legal o contractual, por lo que otorga a "EL PATRÓN" el más amplio finiquito que en derecho proceda, sin reservarse acción ni derecho alguno que ejercitar.</p>
  <p>Leído el presente y enteradas las partes de su contenido, lo firman por duplicado.</p>
  <div class="firmas"><div><b>"EL PATRÓN"</b><br><br>${esc(e.representante||'')}</div><div><b>"EL TRABAJADOR"</b><br><br>${esc(fullName(w))}<br>FIRMA Y HUELLA</div></div>
  <div class="firmas"><div><b>TESTIGO</b></div><div><b>TESTIGO</b></div></div>`;
}
function openConvenio(id){
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  docWin(convenioHTML(w),'Convenio '+fullName(w),w.estatus!=='BAJA');
}
/* Rescisión y abandono usan los formatos de Recursos Humanos: se abren llenos para revisarlos, guardarlos en Actas e
   imprimirlos. La fecha, el motivo y el monto se copian aquí mismo porque el borrador sin baja los restaura enseguida. */
/* Causa que se escribió al separar a la persona. Un reingresado conserva «BAJA: …» de su relación anterior: sólo describe esta
   separación si hoy está dado de baja. */
function bajaCausa(w){
  const partes=String(w.observaciones||'').split(w.estatus==='BAJA'?/BAJA:|SEPARACION \(borrador\):/:/SEPARACION \(borrador\):/);
  return partes.length>1?partes.pop().split(' | ')[0].replace(/^\s*(DESPIDO JUSTIFICADO \(ART\. 47 LFT\)|ABANDONO DE TRABAJO)\s*[—:-]*\s*/,'').trim():'';
}
function bajaFormatoRH(id,formato,mas={}){
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  const observacion=bajaCausa(w);
  return window.PLATINUM_FORMATOS_RH.abrir(id,formato,{fecha_baja:w.fecha_baja,observacion,...mas,
    ficha:{fecha_baja:w.fecha_baja,motivo_baja:w.motivo_baja,monto_finiquito:w.monto_finiquito}});
}
function openRescision(id){return bajaFormatoRH(id,'RH-RES-04',{otraCausa:true});}
function openActaAbandono(id){return bajaFormatoRH(id,'RH-RES-02',{todas:true});}
function openDefuncion(id){
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  const {cc,e,fmtL,EMP,codigo}=bajaDocBase(w);
  docWin(`${avisoPatronHTML(codigo,['razon'],e)}
  <h1>CONSTANCIA DE PRESTACIONES A FAVOR DE BENEFICIARIOS<br>(ARTÍCULO 115 DE LA LEY FEDERAL DEL TRABAJO)</h1>
  <div class="fecha">${esc(cc.lugar)}, a ${fmtL(w.fecha_baja)}</div>
  <p>${EMP} hace constar el sensible fallecimiento del trabajador <b>${esc(fullName(w))}</b> (${esc(w.puesto||'')}), con fecha ${fmtL(w.fecha_baja)}, y que las prestaciones devengadas y no cobradas ascienden a <b>${importeDocumento(w.monto_finiquito)}</b>.</p>
  <p>Conforme al artículo 115 de la LFT, dichas cantidades se entregarán a los beneficiarios designados${w.beneficiario?` — designación registrada: <b>${esc(w.beneficiario)}</b> —`:''} previa declaración del Tribunal competente. Documento informativo para el trámite correspondiente.</p>
  <div class="firmas"><div><b>POR LA EMPRESA</b></div><div><b>RECIBÍ (BENEFICIARIO)</b></div></div>`,'Defunción '+fullName(w),w.estatus!=='BAJA');
}
/* ---------- RECÁLCULO BIMESTRAL DEL INFONAVIT (2026-09-01) -------------
   El cálculo y la aplicación viven en la base (Script 63): un cron corre
   el día 1 de cada bimestre y actualiza las retenciones solo. Aquí NO se
   recalcula nada — solo se lee la bitácora para poder decir cuándo fue la
   última vez, que es lo único que Recursos Humanos necesita saber.
   Si se calculara también aquí habría dos verdades para el mismo número,
   y eso ya salió caro dos veces en este proyecto. */
let RECALCINF;                       // undefined = todavía no se consulta
const MESES_BIM=['ENE-FEB','MAR-ABR','MAY-JUN','JUL-AGO','SEP-OCT','NOV-DIC'];
function bimestreActual(d=new Date()){
  return MESES_BIM[Math.floor(d.getMonth()/2)]+' '+d.getFullYear();
}
/* Hay CUATRO estados distintos y confundirlos manda a buscar el problema donde no está:
     null         → no se pudo consultar.
     {nunca:true} → todavía no se ha aplicado ni una vez.
     PARCIAL      → se aplicó, pero algún crédito no se pudo ajustar (cada uno guarda su motivo).
     {…fila}      → ya corrió; la fila dice cuándo y de qué bimestre. */
async function cargarRecalcInfonavit(){
  try{
    const {data,error}=await sb.from('v_ultimo_recalculo_infonavit').select('*').maybeSingle();
    RECALCINF=error?null:(data||{nunca:true});
  }catch(e){ RECALCINF=null; }
  return RECALCINF;
}
/* Día de México en que corrió: de noche, la hora universal ya es el día siguiente. */
function recalcFecha(r){return fmtD(fechaMexico(r.created_at));}
/* Qué falta en el recálculo de este bimestre, en una frase; vacío si está al día. */
function recalcPendiente(){
  const r=RECALCINF,quien=esAdmin()?'Usa «Simular / repetir» en el menú «Calendario de retenciones».':'Pide al administrador que lo repita desde el menú «Calendario de retenciones».';
  if(r===undefined)return '';
  if(!r)return 'No se pudo consultar el recálculo de INFONAVIT. Actualiza la página.';
  if(r.nunca)return 'El recálculo bimestral todavía no se ha aplicado. '+quien;
  if(r.resultado==='ERROR')return `El último intento falló (${recalcFecha(r)}): ${String(r.mensaje||'').slice(0,90)}. ${quien}`;
  if(!r.es_bimestre_actual)return `El último fue del bimestre ${r.bimestre||'—'}; el de ${bimestreActual(new Date(today()+'T12:00:00'))} está pendiente. ${quien}`;
  if(r.resultado==='PARCIAL')return `${Number(r.fallidos)||'Algunos'} crédito(s) no se pudieron ajustar el ${recalcFecha(r)}. ${quien}`;
  return '';
}
/* La etiqueta que se ve en el módulo de retenciones. */
function recalcBadge(){
  const r=RECALCINF,boton=esAdmin()?' <button class="btn" type="button" style="padding:2px 10px;font-size:11.5px" onclick="openRecalcInfonavit()">Simular / repetir</button>':'';
  if(r===undefined)return '<span style="color:var(--mut);font-size:11.5px">Consultando el último recálculo…</span>';
  const falta=recalcPendiente();
  if(falta)return `<span style="color:var(--${r&&r.resultado==='ERROR'?'red':'amber'});font-size:11.5px;font-weight:600">⚠ Recálculo bimestral INFONAVIT: ${esc(falta)}</span>${boton}`;
  return `<span style="color:var(--green);font-size:11.5px;font-weight:600">✔ Último recálculo bimestral INFONAVIT: ${recalcFecha(r)} · bimestre ${esc(r.bimestre||'—')}
     ${r.afectados?` · ${r.afectados} crédito(s) ajustados`:' · sin cambios'}</span>${boton}`;
}
/* Simular / repetir (sólo administrador): primero se ve crédito por crédito qué cambiaría y cuál no se puede ajustar. */
async function openRecalcInfonavit(){
  if(!esAdmin())return;
  modal2(`<div class="m-head"><h2>Recálculo bimestral INFONAVIT · simular y repetir</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body">
    <p class="fhint">Actualiza la retención de todos los créditos con el factor de su aviso, los días del bimestre y el salario actual. Un crédito que no se pueda ajustar no detiene a los demás. No cambia nóminas autorizadas ni periodos anteriores al bimestre.</p>
    <div id="ri-out" role="status">Simulando, sin guardar nada…</div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Cerrar</button><button class="btn dark" id="ri-aplicar" disabled onclick="aplicarRecalcInfonavit()">Aplicar ahora</button></div>`,'lg');
  await recalcInfonavit('SIMULAR');
}
async function aplicarRecalcInfonavit(){
  const b=$('ri-aplicar');if(!b||b.disabled||!esAdmin())return;
  if(!confirm(`¿Aplicar el recálculo de INFONAVIT del bimestre ${window._RIBIM||''}? Cambia la retención de ${window._RIAFE||0} crédito(s) en todos los centros y queda en la bitácora.`))return;
  await recalcInfonavit('APLICAR');
}
async function recalcInfonavit(accion){
  const boton=$('ri-aplicar'),out=$('ri-out');if(!out)return;
  boton.disabled=true;if(accion==='APLICAR'){markWrite();out.textContent='Aplicando…';}
  const {data:r,error}=await sb.rpc('infonavit_recalculo_admin',{p_accion:accion});
  if($('ri-out')!==out)return;
  // Un error con código lo contestó el servidor y no guardó nada; sin código no hubo respuesta y pudo haberse aplicado.
  const fallo=error||(r?.resultado==='ERROR'?{code:'ERROR',message:r.mensaje||'el servidor no indicó el motivo'}:null);
  if(fallo||!r){const duda=accion==='APLICAR'&&!fallo?.code;out.innerHTML=`<b style="color:var(--red)">${duda?'No se confirmó el recálculo':'No se completó'}: ${esc(((fallo&&(typeof textoError==='function'?textoError(fallo):fallo.message))||'sin respuesta').replace(/\.$/,''))}. ${duda?'Pudo haberse aplicado: cierra esta ventana y vuelve a abrirla para ver cómo quedaron los créditos.':'No se cambió ningún crédito.'}</b>`;return;}
  out.innerHTML=recalcTabla(r);
  if(accion==='SIMULAR'){window._RIAFE=r.afectados;window._RIBIM=r.bimestre;boton.disabled=!r.afectados;return;}
  await cargarRecalcInfonavit();const e=$('cr-recalc');if(e)e.innerHTML=recalcBadge();
  toast(r.fallidos?`${r.afectados} crédito(s) ajustados y ${r.fallidos} pendientes: revisa el motivo de cada uno.`:`Recálculo aplicado: ${r.afectados} crédito(s) ajustados.`,r.fallidos?'err':'ok');
  if(OBRA)await loadObraData(OBRA.id);
}
function recalcTabla(r){
  const orden={FALLIDO:0,SIN_DATOS:1,POR_APLICAR:2,APLICADO:2},texto={FALLIDO:'No se pudo ajustar',SIN_DATOS:'Se queda igual',POR_APLICAR:'Cambiaría',APLICADO:'Ajustado'};
  const filas=(r.detalle||[]).slice().sort((a,b)=>orden[a.estado]-orden[b.estado]||String(a.centro).localeCompare(String(b.centro),'es'));
  return `<p style="margin:10px 0"><b>Bimestre ${esc(r.bimestre)}</b> · ${r.revisados} crédito(s) revisados · <b>${r.afectados}</b> ${r.simulacion?'cambiarían':'ajustados'}${r.fallidos?` · <b style="color:var(--red)">${r.fallidos} no se ${r.simulacion?'podrían':'pudieron'} ajustar</b>`:''}${r.sin_datos?` · ${r.sin_datos} sin factor o salario`:''}.</p>
    ${filas.length?`<div style="overflow:auto"><table class="rt" style="width:100%"><thead><tr><th>Trabajador</th><th>Centro</th><th class="num">Hoy</th><th class="num">Nuevo</th><th>Resultado</th></tr></thead><tbody>${filas.map(x=>`<tr><td>#${esc(x.no_trab??'—')} · ${esc(x.trabajador)}</td><td>${esc(x.centro)}</td><td class="num">$${money(x.antes)}</td><td class="num">${x.despues==null?'—':'$'+money(x.despues)}</td><td style="white-space:normal"><b style="color:var(--${x.estado==='FALLIDO'?'red':x.estado==='SIN_DATOS'?'amber':'green'})">${texto[x.estado]||''}</b>${x.motivo?'<br><small>'+esc(x.motivo)+'</small>':''}</td></tr>`).join('')}</tbody></table></div>`:'<p>Todos los créditos ya tienen el importe del bimestre.</p>'}`;
}
/* --- dsCalc bimestral (sustituye al mensual) --- */
/* La modalidad solo aplica al INFONAVIT: para lo demás se esconde y se
   captura el monto directo, como siempre. */
function dsModalidad(){
  const tipo=($('ds-tipo')||{}).value,esInf=tipo==='INFONAVIT',esFon=tipo==='FONACOT';
  const wrap=$('ds-mod-wrap'); if(wrap)wrap.style.display=esInf?'':'none';
  const creditoWrap=$('ds-credito-wrap');if(creditoWrap)creditoWrap.style.display=esInf?'':'none';
  const fonWrap=$('ds-fonacot-wrap');if(fonWrap)fonWrap.style.display=esFon?'':'none';
  const preHint=$('ds-prestamo-hint');if(preHint)preHint.style.display=tipo==='PRESTAMO'?'':'none';
  const infHint=$('ds-inf-hint');if(infHint)infHint.style.display=esInf?'':'none';
  const mod=esInf?(($('ds-mod')||{}).value||'CUOTA_FIJA'):'CUOTA_FIJA';
  const lbl=$('ds-lbl-factor');
  if(lbl)lbl.textContent=esFon?'Cuota mensual de la cédula FONACOT ($)':!esInf?'Cuota mensual pactada, opcional ($)'
    :mod==='VSM_UMI'?'Factor: veces la UMI'
    :mod==='PORCENTAJE'?'Factor: % del salario'
    :'Cuota MENSUAL del aviso ($)';
  dsCalc();
}
/* Misma fórmula que infonavit_retencion() del Script 63. Aquí solo para
   que el capturista vea el número al momento; quien manda es la base. */
function dsMensualEquivalente(mod,factor,w){
  const f=FISC(), x=Number(factor)||0;
  if(x<=0)return 0;
  if(mod==='VSM_UMI')return x*f.umi;
  if(mod==='PORCENTAJE'){const sdi=Number(w&&(w.sdi||w.sd))||0;return sdi*30.4*x/100;}
  return x;
}
function dsCalc(){
  const P=window._DSPER||PERIODOS.SEMANAL;
  const w=window._DSW||null;
  const tipo=($('ds-tipo')||{}).value,esInf=tipo==='INFONAVIT',esFon=tipo==='FONACOT';
  const mod=esInf?(($('ds-mod')||{}).value||'CUOTA_FIJA'):'CUOTA_FIJA';
  const factor=parseFloat($('ds-mensual').value);
  if(!(factor>0)){
    $('ds-hint').textContent=esFon?'Captura la cuota mensual de la cédula FONACOT o cambia a importe fijo capturado.':esInf?'Captura el factor del aviso INFONAVIT.':'Puedes capturar directamente el monto por periodo.';
    return;
  }
  const men=dsMensualEquivalente(mod,factor,w);
  if(!(men>0)){
    if(mod==='PORCENTAJE')$('ds-hint').innerHTML='<b>Falta el SDI del trabajador</b> para poder calcular un crédito por porcentaje. Captúraselo en su ficha.';
    return;
  }
  if(esFon){
    const calendario=$('ds-fonacot-metodo').value==='DIAS_CALENDARIO';
    const [desde,hasta]=rangoRetencion(w,'S'+(w?.id?semanaNominaDe(w,today()):isoWeek()));
    const c=calendario?cuotaFonacotCalendario(men,desde,hasta):redondearCentavos(men/(P.cve==='QUINCENAL'?2:30/P.dias));
    $('ds-monto').value=c.toFixed(2);
    $('ds-hint').innerHTML=calendario
      ?`<b>Estimación para ${esc(desde)}–${esc(hasta)}: $${money(c)}</b>. En cada proyección se suma cuota mensual ÷ días reales del mes para cada fecha (sin seguro INFONAVIT). Coteja el total mensual con la cédula FONACOT y NOI.`
      :`<b>Importe fijo de referencia: $${money(c)}</b>. Puedes editarlo para que coincida con NOI; no variará automáticamente entre meses.`;
    return;
  }
  if(!esInf){
    const c=redondearCentavos(men/(P.cve==='QUINCENAL'?2:30/P.dias));
    $('ds-monto').value=c.toFixed(2);
    $('ds-hint').textContent='Estimación orientativa desde la cuota mensual. Para préstamos u otros conceptos, captura el importe pactado por periodo y verifica la autorización del trabajador.';
    return;
  }
  const c=mod==='PORCENTAJE'
    ?retencionInfonavitDesdeAviso({modalidad:mod,factor},w,P.dias,new Date())
    :cuotaPeriodoInfonavit(men,P.dias,new Date());
  $('ds-monto').value=c.toFixed(2);
  const comoSale=mod==='VSM_UMI'?`${factor} × UMI $${FISC().umi} = $${money(men)} mensuales, y de ahí `
    :mod==='PORCENTAJE'?`${factor}% × SDI × ${P.dias} días, más seguro proporcional = `:'';
  $('ds-hint').innerHTML=`<b>Por ${P.unidad.toLowerCase()}: $${c.toFixed(2)}</b> = ${comoSale}(mensual×2 + $${FISC().seg} seguro de daños) ÷ ${diasBimestreActual()} días del bimestre × ${P.dias}. <b>Cada bimestre se recalcula solo.</b>`;
}


/* Entrada compatible: selecciona el motor por la periodicidad del trabajador.
   No calcula impuestos, incidencias ni calendarios en este adaptador. */
function nominaPeriodo(w,opts){
  return periodoPago(w)==='QUINCENAL'?nominaQuincenal(w,opts):nominaSemanal(w,opts);
}
/* Diferencia de NETO entre semana normal y semana con faltas — esto es lo que se descuenta
   en la proyección para cuadrar AL CENTAVO con el neto de NOI. */
function descuentoFaltasNOI(w,faltas,premios,dias,incapacidadIMSS,contexto){
  return periodoPago(w)==='QUINCENAL'?descuentoFaltasQuincenal(w,faltas,premios,dias,incapacidadIMSS,contexto):descuentoFaltasDesdeIngreso(w,faltas,premios,dias,incapacidadIMSS,contextoSemanalExacto(w,contexto));
}

/* ---------- v11: EXPORT ALTAS PARA CONTADORA (NOI + SUA + TXT) ---------- */
const EDO_CURP={AS:'01',BC:'02',BS:'03',CC:'04',CL:'05',CM:'06',CS:'07',CH:'08',DF:'09',DG:'10',GT:'11',GR:'12',HG:'13',JC:'14',MC:'15',MN:'16',MS:'17',NT:'18',NL:'19',OC:'20',PL:'21',QT:'22',QR:'23',SP:'24',SL:'25',SR:'26',TC:'27',TS:'28',TL:'29',VZ:'30',YN:'31',ZS:'32',NE:'88'};
function edoCurp(curp){const c=String(curp||'').toUpperCase();return EDO_CURP[c.slice(11,13)]||'13';}
function xlDate(f){if(!f)return '';const [y,m,d]=String(f).slice(0,10).split('-').map(Number);return Math.round((Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/86400000);}
function fechaDDMMAAAA(f){if(!f)return '';const [y,m,d]=String(f).slice(0,10).split('-');return d+m+y;}
function suaConcat(w){
  return (rpDe(w)||'')+String(w.nss||'')+String(w.rfc||'')+String(w.curp||'')+
    String(w.primer_apellido||'')+'$'+String(w.segundo_apellido||'')+'$'+String(w.nombres||'')+
    '30'+fechaDDMMAAAA(w.fecha_alta)+'00'+String(Math.round((Number(w.sdi)||0)*100));
}
function dlText(text,name){
  const out=new Blob([text],{type:'text/plain;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(out);a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
const NOI_HDR=['Clave trabajador','A. paterno','A. materno','Nombre (s)','Salario diario','Sexo','Fecha de nacimiento','Fecha de alta','IMSS','Lugar de Nacimiento','CURP','RFC','Calle','Colonia','Población','Código postal','Código postal Fiscal','Entidad federativa','Teléfono 1','Teléfono 2','Correo electrónico','Correo electrónico 2','Nivel de estudios','Profesión','Estado civil','Tipo de sangre','Nombre de Emergencia','Telefono de Emergencia','Forma de pago','Banco operador','Localidad / sucursal','Control de banco','','Tipo de empleado','Tipo de jornada','Turno','Unidad médica familiar','Descuenta pensión alimenticia','Registro patronal','Clasificación','Departamento','Puesto','Tipo de contrato','Clave de Régimen de contrato','País','Tipo ingreso','Base cotización','Clave de tipo contrato V12','Clave de tipo jornada','Clave de entidad federativa V12','Ruta plantilla','Clave Régimen','Clave de banco','Tabla de vacaciones','Tabla de sal. Diario','ModalidaTrabajo','SDI capturado','Dias contrato'];
/* sistema: NOI (Excel) o SUA (TXT). semana: fechas elegidas en otro archivo (118) y, entre NOI y SUA, a quién se marcó. */
function openAltasNOI(sistema='NOI',semana=null){
  const noi=sistema!=='SUA',A=PLATINUM_ARCHIVOS,[d1,d2]=semana?[semana.desde,semana.hasta]:weekBounds();window._NA_OBRA=OBRA.id;
  modal(`
    <div class="m-head"><h2>Altas para ${noi?'NOI':'SUA'}</h2><span class="idse-contexto">${esc(razonSocialEmpresa(empresaDeObra(OBRA)))} · Registro patronal ${esc(OBRA.registro_patronal)||'⚠ FALTA: agrégalo en la configuración del centro'}${OBRA.registro_siroc?' · SIROC '+esc(OBRA.registro_siroc):''}</span><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
    <div class="m-body">
      ${A.barra(noi?'NOI':'SUA','ALTAS')}
      <div class="idse-filtros arch-altas">${A.centro()}
        <div class="idse-filtro-semana"><label for="na-d1">Altas del día</label><input id="na-d1" type="date" value="${d1}" oninput="naLista()"></div>
        <div class="idse-filtro-semana"><label for="na-d2">al día</label><input id="na-d2" type="date" value="${d2}" oninput="naLista()"></div>
        <div class="idse-generar">${noi?'<button type="button" class="btn dark" id="na-excel" onclick="exportAltasNOIExcel()">Excel de altas</button>':'<button type="button" class="btn dark" id="na-txt" onclick="exportAltasSUATxt()">TXT de altas</button>'}</div>
      </div>
      ${noi?'<p class="idse-nota">Una hoja, <b>Trabajadores NUEVOS</b>, en el orden de columnas del formato de contabilidad: departamento según el SIROC de la persona (1 si el centro no maneja varios), contrato 3 y puesto con su clave NOI. <button type="button" class="btn" onclick="abrirCatalogoPuestos()">Catálogo y equivalencias</button></p>'
        :'<details class="idse-excepciones" open><summary>Bajas, salarios, reingresos y faltas para SUA</summary><p class="fhint">Los genera NOI con lo que ya tiene capturado: <b>Fiscales › Enlace SUA</b>. Elige el registro patronal, el periodo (<b>Mes actual</b> o <b>Mes anterior</b>) y los movimientos. Salen dos archivos para importar en SUA: TRAB.SUA y MOVS.SUA.</p></details>'}
      <div id="na-problemas"></div>
      <div id="na-lista"></div>
    </div>
    <div class="m-foot"><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg idse-modal');
  naLista();
  if(semana?.marcas)window._NA.forEach((w,i)=>{if(w.id in semana.marcas)$('na-'+i).checked=semana.marcas[w.id];});
}
function naLista(){
  const d1=$('na-d1').value,d2=$('na-d2').value;
  if(!noiFechaValida(d1)||!noiFechaValida(d2)||d1>d2){window._NA=[];$('na-lista').innerHTML='<p style="color:var(--red)">Revisa el rango de fechas.</p>';return;}
  const ws=WORKERS.filter(w=>w.fecha_alta&&w.fecha_alta>=d1&&w.fecha_alta<=d2&&w.estatus!=='BAJA').sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9));
  window._NA=ws;if($('na-problemas'))$('na-problemas').innerHTML='';
  // Quien reingresa ya existe en NOI: no va en «Trabajadores NUEVOS», pero aquí se dice para que no se quede sin avisar.
  const re=WORKERS.filter(w=>w.fecha_reingreso&&w.fecha_reingreso>=d1&&w.fecha_reingreso<=d2&&w.estatus!=='BAJA'&&!ws.includes(w));
  const reingresos=re.length?`<div style="background:var(--amber-bg);border-radius:8px;padding:10px 12px;margin-top:12px;font-size:12.5px"><b>${re.length} reingreso(s) en estas fechas que NO van en este archivo:</b> ${re.map(w=>`#${w.no_trab??'—'} ${esc(fullName(w))} (${fmtD(w.fecha_reingreso)}, SDI $${money(w.sdi||0)})`).join(' · ')}<div class="fhint">Ya existen en NOI: ahí se reactivan. Para el IMSS salen en IDSE › Altas y reingresos.</div></div>`:'';
  $('na-lista').innerHTML=(ws.length?`<div class="sect">${ws.length} alta(s) en el rango — desmarca las que no quieras incluir</div>`+
    ws.map((w,i)=>{
      const falta=['nss','rfc','curp'].filter(k=>!w[k]),sinSdi=!(Number(w.sdi)>0),resolucion=puestoResolver(w),clave=resolucion.clave;
      return `<div style="padding:8px 2px;border-bottom:1px solid var(--border)">
      <label style="display:block;font-size:12.5px${(falta.length||sinSdi)?';color:var(--red)':''}">
      <input type="checkbox" id="na-${i}" style="width:auto" ${falta.length?'':'checked'}> #${w.no_trab??'—'} ${esc(fullName(w))} · ${esc(w.puesto||'sin puesto')} · alta ${fmtD(w.fecha_alta)} · SDI $${money(w.sdi||0)}${falta.length?` ⚠ falta ${falta.join(', ').toUpperCase()}`:''}${sinSdi?' ⚠ SIN SDI':''}${w.estatus==='PENDIENTE'?' · PENDIENTE':''}</label>
      ${clave?`<div class="fhint">${esc(w.puesto)} → ${clave} · ${esc(resolucion.descripcion)}</div>`:
        `<div class="fhint" style="color:var(--amber)">${esc(w.puesto)} → Sin equivalencia respaldada. Configúrala una sola vez en el catálogo central.</div>`}
      </div>`;
    }).join('')
    :'<p style="color:var(--mut)">No hay altas en ese rango de fechas.</p>')+reingresos;
}
function naSel(){return (window._NA||[]).filter((w,i)=>$('na-'+i)&&$('na-'+i).checked);}
async function exportAltasNOIExcel(){
  const sel=noiPrepararAltas(true);if(!sel)return;
  noiEstadoExportacion(true);
  try{
    await dl(noiLibroAltas(sel),`ALTAS_CONTADORA_NOI_${$('na-d1').value}_a_${$('na-d2').value}.xlsx`);
    toast(`Excel generado con ${sel.length} alta(s), hoja Trabajadores NUEVOS y claves de puesto NOI.`,'ok');
  }catch(e){toast('No se pudo generar el Excel de altas: '+e.message,'err');}
  finally{noiEstadoExportacion(false);}
}
async function exportAltasSUATxt(){
  const sel=noiPrepararAltas(false);if(!sel)return;
  const archivo=`ALTAS_SUA_${$('na-d1').value}_a_${$('na-d2').value}.txt`,texto=sel.map(noiLineaSUA).join('\r\n')+'\r\n';
  if(typeof registrarDescarga==='function')try{await registrarDescarga(archivo,{tipo:'OTRO',centros:[window._NA_OBRA],renglones:sel.length,contiene:['NSS','CURP','RFC','SUELDOS']});}catch(_){return;}
  dlText(texto,archivo);
  toast(`TXT generado con ${sel.length} línea(s) de altas SUA.`,'ok');
}

/* ---------- v11: PENDIENTE MANUAL (pausar sin dar de baja) ---------- */
function openPendiente(id){
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  modal(`
    <div class="m-head"><h2>⏸ Pasar a PENDIENTE · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px">El trabajador se <b>pausa sin darlo de baja</b>: no saldrá en la <b>proyección / dispersión</b> ni en la requisición, no cuenta como baja y conserva todo su expediente e historial. <b>No se reactiva solo</b> — vuelve a ACTIVO únicamente con el botón "Marcar ACTIVO".</p>
      <div><label>Motivo *</label><select id="pd-motivo">
        <option>SIN RÉGIMEN DE SUELDOS Y SALARIOS (605) — EN TRÁMITE ANTE EL SAT</option>
        <option>DOCUMENTACIÓN INCOMPLETA / EN TRÁMITE</option>
        <option>NSS / IMSS EN ACLARACIÓN</option>
        <option>OTRO</option></select></div>
      <div style="margin-top:10px"><label>Detalle (opcional)</label><input id="pd-detalle" placeholder="EJ. RFC EN RÉGIMEN 626, CITA SAT 20/07..."></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark" onclick="unaVez(this,()=>doPendiente('${id}'))">⏸ Pausar (PENDIENTE)</button>
    </div>`,'md');
}
async function doPendiente(id){
  const mot=($('pd-motivo').value+($('pd-detalle').value?' — '+$('pd-detalle').value.trim().toUpperCase():''));
  if(!exigeEdicion())return;
  markWrite();
  const {error,dudoso,repetido}=await guardarCambio('trabajadores',id,{estatus:'PENDIENTE',pendiente_manual:true,motivo_pendiente:mot,actualizado_por:USER.email},null,{filtro:q=>q.eq('estatus','ACTIVO')});
  if(error){toast(dudoso?error.message:motivoNoGuardado(error,'Sigue como estaba: '),'err');return;}
  closeModal();toast(repetido?'Ya había quedado pausado como PENDIENTE: no saldrá en la proyección hasta reactivarlo.':'Trabajador pausado como PENDIENTE: no saldrá en la proyección hasta reactivarlo.','ok');
  await loadObraData(OBRA.id,{trasGuardar:['trabajadores','control_altas_bajas_cortas']});refreshCounts();
}

/* ---------- v11: EXCEPCIONES DE DESCUENTO POR PERIODO (suspender / doble) ----------
   excepciones = {S24:'SUSPENDER', _fechas:{S24:{desde,hasta}}}: las fechas del periodo elegido mandan (retencionCapturada);
   las capturas anteriores, sin fechas, se siguen aplicando por su número. */
function exLista(d){const ex=d.excepciones||{};return Object.keys(ex).filter(k=>k!=='_fechas').map(k=>({clave:k,accion:ex[k],periodo:ex._fechas?.[k]?retFechas(ex._fechas[k]):k}));}
function exResumen(d){const xs=exLista(d);return xs.length?' · '+xs.map(x=>x.periodo+(x.accion==='DOBLE'?' ×2':' ⏸')).join(' · '):'';}
function exCambiar(d,w,p,acc){
  const ex={...(d.excepciones||{})},fechas={...(ex._fechas||{})},sem='S'+p.semana,previa=retencionCapturada(d,w,sem);
  // Sustituye lo que ya tuviera ese periodo, aunque se haya guardado con otro número de semana.
  if(previa.ex){delete ex[previa.claveEx];delete fechas[previa.claveEx];}
  if(acc!=='NORMAL'){ex[sem]=acc;fechas[sem]={desde:p.desde,hasta:p.hasta};}
  if(Object.keys(fechas).length)ex._fechas=fechas;else delete ex._fechas;
  return ex;
}
function openAjusteRetencion(id,semN){
  const d=DESC.find(x=>x.id===id&&x.obra_id===OBRA.id&&x.recurrente);
  if(!d)return;
  const w=WORKERS.find(x=>x.id===d.trabajador_id);if(!w)return;
  const selector=retSelector('ar-sem',w,semN,`arCambiarSemana('${id}')`),unidad=perDe(w).unidad.toLowerCase();
  modal(`<div class="m-head"><h2>🧮 Ajuste de retención · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p class="fhint">${esc(d.tipo)} · Cuota de referencia $${money(d.monto)}. El cambio sólo aplica a la ${unidad} elegida; la cuota base y el historial permanecen intactos. Los días extra se valoran con el mes/bimestre de su <b>fecha de origen</b>, no con el mes de pago.</p>
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px;margin-top:12px">
        <div style="grid-column:1/-1"><label for="ar-sem">Periodo en que se descuenta</label>${selector}</div>
        <div style="grid-column:1/-1"><label>Importe base de esta ${unidad} ($) — opcional</label><input id="ar-base" type="number" min="0" step="0.01" placeholder="Usar cálculo automático" oninput="arVistaPrevia('${id}')"></div>
        <div><label>Primer día adicional de periodo anterior</label><input id="ar-desde" type="date" oninput="arVistaPrevia('${id}')"></div>
        <div><label>Número de días adicionales</label><input id="ar-dias" type="number" min="0" max="31" step="1" oninput="arVistaPrevia('${id}')"></div>
      </div>
      <div style="margin-top:10px"><label>Motivo y respaldo del ajuste *</label><input id="ar-motivo" maxlength="300" placeholder="Ej. 4 días pendientes del 01 al 04/oct según cédula y NOI"></div>
      <div id="ar-preview" class="fhint" style="margin-top:12px"></div>
      <p style="font-size:11.5px;color:var(--mut);margin-top:10px">FONACOT: cotejar cédula y límite de la LFT. INFONAVIT: conservar aviso y verificar retención/seguro del bimestre. No cambia nóminas ya timbradas ni comprobantes emitidos.</p>
    </div><div class="m-foot"><button class="btn" onclick="openExcepcion('${id}',Number($('ar-sem').value)||undefined)">⏸/×2 No descontar o descontar doble</button><button class="btn" onclick="closeModal()">Cancelar</button><button class="btn dark" onclick="unaVez(this,()=>saveAjusteRetencion('${id}'))">💾 Guardar ajuste</button></div>`,'md');
  arCambiarSemana(id);
}
function arCambiarSemana(id){
  const d=DESC.find(x=>x.id===id),w=d&&WORKERS.find(x=>x.id===d.trabajador_id);
  if(!w||!$('ar-sem')?.value)return;
  const sem='S'+$('ar-sem').value,aj=retencionCapturada(d,w,sem).aj||{};
  $('ar-base').value=aj.importe_base??'';$('ar-desde').value=aj.dias_extra_desde||'';
  $('ar-dias').value=aj.dias_extra||0;$('ar-motivo').value=aj.motivo||'';
  $('ar-desde').max=rangoRetencion(w,sem)[0];arVistaPrevia(id);
}
function arVistaPrevia(id){
  const d=DESC.find(x=>x.id===id),w=d&&WORKERS.find(x=>x.id===d.trabajador_id),out=$('ar-preview');
  if(!w||!out)return;
  let p;try{p=retSeleccion('ar-sem',w);}catch(e){out.textContent=e.message;return;}
  const sem='S'+p.semana,P=perDe(w);
  const base=$('ar-base').value!==''?Number($('ar-base').value):retencionAplicadaPeriodo(d,w,sem,P).base;
  const desde=$('ar-desde').value,dias=Number($('ar-dias').value)||0;
  const extra=desde&&dias>0?retencionDiasExtra(d,w,desde,dias):0;
  const tope=d.tipo==='FONACOT'?limiteFonacotPeriodo(w,sem):null;
  out.innerHTML=`<b>${esc(p.rotulo)} (${retFechas(p)}):</b> $${money(base)} base + $${money(extra)} ${dias>0?'('+dias+' día(s) '+esc(fmtD(desde))+' a '+esc(fmtD(retSumarDias(desde,dias-1)))+')':''} = <b>$${money(base+extra)}</b>.${tope?` Tope FONACOT ${tope.porcentaje}%: $${money(tope.monto)}${base+extra>tope.monto+.005?' <b style="color:var(--red)">— EXCEDIDO</b>':''}.`:''}`;
}
/* Días adicionales de un crédito capturados en el calendario de la ficha («Días de retención extra»). */
async function retDiasCalendario(id){
  const {data,error}=await sb.from('incidencias_empleados').select('fecha_aplicacion,detalle').eq('credito_id',id).eq('clase','RETENCION_EXTRA').eq('estado','APLICADO');
  if(error)throw Error('No se pudo revisar el calendario del trabajador. Intenta de nuevo.');
  return (data||[]).map(e=>({desde:e.fecha_aplicacion,dias:Number(e.detalle?.solicitud?.dias_extra)||1,donde:'el calendario de su ficha'}));
}
function retDiasAjustes(d,omitir){
  return Object.entries(d?.ajustes_semana||{}).filter(([s,o])=>s!==omitir&&o?.dias_extra_desde&&Number(o.dias_extra)>0)
    .map(([s,o])=>({desde:o.dias_extra_desde,dias:Number(o.dias_extra),donde:'«Días/importe» del '+(o.periodo?retFechas(o.periodo):s)}));
}
/* Los mismos días no se cobran dos veces, sin importar en cuál de las dos ventanas se capturaron. */
function retDiasEncimados(lista,desde,dias){
  const fin=retSumarDias(desde,dias-1),x=lista.find(o=>desde<=retSumarDias(o.desde,o.dias-1)&&o.desde<=fin);
  return x?`Esos días ya están capturados como adicionales en ${x.donde}.`:'';
}
async function saveAjusteRetencion(id){
  const d=DESC.find(x=>x.id===id&&x.obra_id===OBRA.id&&x.recurrente),w=d&&WORKERS.find(x=>x.id===d.trabajador_id);
  if(!w)return;
  let p;try{p=retSeleccion('ar-sem',w);}catch(e){toast(e.message,'err');return;}
  const sem='S'+p.semana,previo=retencionCapturada(d,w,sem),baseTxt=$('ar-base').value.trim();
  const desde=$('ar-desde').value,dias=Number($('ar-dias').value),motivo=$('ar-motivo').value.trim();
  if(!Number.isInteger(dias)||dias<0||dias>31||baseTxt!==''&&(!Number.isFinite(Number(baseTxt))||Number(baseTxt)<0)){
    toast('Revisa importe y días (0 a 31).','err');return;
  }
  if(retCierreDe(w,p)){toast(`La nómina del ${retFechas(p)} ya está autorizada: elige otro periodo o solicita su reapertura.`,'err');return;}
  if((dias>0&&!desde)||(desde&&dias===0)){toast('Captura fecha y número de días juntos.','err');return;}
  if(dias>0){
    const [inicio]=rangoRetencion(w,sem);
    if(!/^\d{4}-\d\d-\d\d$/.test(desde)||!Number.isFinite(retFecha(desde).getTime())||retISO(retFecha(desde))!==desde){toast('La fecha de los días adicionales no es válida.','err');return;}
    const fin=retSumarDias(desde,dias-1);
    if(fin>=inicio){toast('Los días adicionales deben ser anteriores al periodo que recibirá el descuento.','err');return;}
    try{
      const cruce=retDiasEncimados([...retDiasAjustes(d,previo.claveAj),...await retDiasCalendario(id)],desde,dias);
      if(cruce){toast(cruce,'err');return;}
    }catch(e){toast(e.message,'err');return;}
    if(!$('ar-sem'))return;
  }
  if((baseTxt!==''||dias>0)&&motivo.length<8){toast('Explica el motivo del ajuste (mínimo 8 caracteres).','err');return;}
  if((baseTxt!==''||dias>0)&&previo.ex==='SUSPENDER'){
    toast('Esa retención está suspendida en ese periodo. Quita la suspensión antes de capturar un ajuste.','err');return;
  }
  if(baseTxt!==''&&previo.ex==='DOBLE'){
    toast('Ese periodo ya tiene retención doble y el importe capturado la anularía. Quita primero la retención doble.','err');return;
  }
  if(d.tipo==='FONACOT'){
    const P=perDe(w),base=baseTxt!==''?Number(baseTxt):retencionAplicadaPeriodo(d,w,sem,P).base;
    const extra=dias?retencionDiasExtra(d,w,desde,dias):0,tope=limiteFonacotPeriodo(w,sem);
    if(tope&&base+extra+otrosFonacotPeriodo(w,sem,id)>tope.monto+.005){
      toast(`El total conjunto FONACOT ($${money(base+extra+otrosFonacotPeriodo(w,sem,id))}) supera el ${tope.porcentaje}% del salario del periodo ($${money(tope.monto)}). Distribuye los días pendientes en otra nómina.`, 'err');return;
    }
  }
  const ajustes={...(d.ajustes_semana||{})},campo=$('ar-sem'),envio=campo._envio||(campo._envio={lista:[],hora:new Date().toISOString()}); // la hora no cambia al repetir: así se reconoce el mismo ajuste
  if(previo.aj)delete ajustes[previo.claveAj];
  if(baseTxt!==''||dias>0)ajustes[sem]={periodo:{desde:p.desde,hasta:p.hasta},importe_base:baseTxt===''?null:redondearCentavos(Number(baseTxt)),dias_extra_desde:dias?desde:null,dias_extra:dias,motivo,editado_por:USER.email,editado_en:envio.hora};
  markWrite();
  const {error,ajeno,repetido}=await guardarCaptura('descuentos',id,{ajustes_semana:ajustes,actualizado_por:USER.email},d.updated_at,envio.lista,{que:'el ajuste',filtro:q=>q.eq('obra_id',OBRA.id)});
  if(ajeno){toast('Otra persona cambió esta retención mientras la tenías abierta. No se guardó tu ajuste, pero sigue escrito: ya se actualizó la ficha, revísala y vuelve a guardar.','err');await loadObraData(OBRA.id,{trasGuardar:['descuentos']});return;}
  if(error){toast(motivoNoGuardado(error,'No se guardó el ajuste: '),'err');return;}
  closeModal();toast(`${repetido?'El ajuste':'Ajuste'} del ${retFechas(p)} ${repetido?'ya había quedado guardado':'guardado con historial'}. Verifica la proyección antes de cerrar NOI.`,'ok');
  await loadObraData(OBRA.id,{trasGuardar:['descuentos']});
}
function openExcepcion(id,semN){
  const d=DESC.find(x=>x.id===id&&x.obra_id===OBRA.id&&x.recurrente); if(!d)return;
  const w=WORKERS.find(x=>x.id===d.trabajador_id); if(!w)return;
  const unidad=perDe(w).unidad.toLowerCase(),previas=exLista(d);
  modal(`
    <div class="m-head"><h2>⏸/×2 Suspender o retener doble · ${esc(d.tipo)} de ${esc(fullName(w))}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px">Cobra por <b>${unidad}</b>. <b>⏸ Suspender</b> = en ese periodo NO se retiene. <b>×2 Doble</b> calcula el doble de días desde el aviso y redondea una sola vez (p. ej. para compensar un periodo suspendido). Sólo afecta el periodo elegido; los demás siguen igual y la proyección lo refleja automáticamente.</p>
      <div class="grid" style="grid-template-columns:1fr;gap:10px">
        <div><label for="ex-sem">Periodo de pago</label>${retSelector('ex-sem',w,semN,`exVistaPrevia('${id}')`)}</div>
        <div><label for="ex-acc">Acción</label><select id="ex-acc" onchange="exVistaPrevia('${id}')"><option value="SUSPENDER">⏸ Suspender (no retener)</option><option value="DOBLE">×2 Retener doble</option><option value="NORMAL">Quitar excepción (retener normal)</option></select></div>
      </div>
      <div id="ex-preview" class="fhint" role="status" style="margin-top:10px"></div>
      ${previas.length?`<div class="fhint" style="margin-top:10px">Ya capturadas: ${previas.map(x=>`<b>${esc(x.periodo)}</b> ${x.accion==='DOBLE'?'×2 doble':'⏸ suspendida'}`).join(' · ')}</div>`:''}
    </div>
    <div class="m-foot">
      <button class="btn" onclick="openAjusteRetencion('${id}',Number($('ex-sem').value)||undefined)">🧮 Otro importe o días extra</button>
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark" onclick="unaVez(this,()=>saveExcepcion('${id}'))">💾 Aplicar</button>
    </div>`,'md');
  exVistaPrevia(id);
}
function exVistaPrevia(id){
  const out=$('ex-preview'),d=DESC.find(x=>x.id===id),w=d&&WORKERS.find(x=>x.id===d.trabajador_id);if(!out||!w)return;
  try{
    const p=retSeleccion('ex-sem',w),sem='S'+p.semana,P=perDe(w),nombre=`${esc(p.rotulo)} (${retFechas(p)})`;
    if(retCierreDe(w,p)){out.innerHTML=`<b>${nombre}</b>: su nómina ya está autorizada. Elige otro periodo o solicita su reapertura.`;return;}
    if(!descuentoVigenteSemana(d,sem,w)){out.innerHTML=`<b>${nombre}</b>: esta retención empieza en un periodo posterior, no hay nada que cambiar.`;return;}
    const antes=retencionAplicadaPeriodo(d,w,sem,P).monto,despues=retencionAplicadaPeriodo({...d,excepciones:exCambiar(d,w,p,$('ex-acc').value)},w,sem,P).monto;
    out.innerHTML=`<b>${nombre}</b>: hoy retiene $${money(antes)} y quedará en <b>$${money(despues)}</b>.`;
  }catch(e){out.textContent=e.message;}
}
async function saveExcepcion(id){
  const d=DESC.find(x=>x.id===id&&x.obra_id===OBRA.id&&x.recurrente),w=d&&WORKERS.find(x=>x.id===d.trabajador_id); if(!w)return;
  let p;try{p=retSeleccion('ex-sem',w);}catch(e){toast(e.message,'err');return;}
  const sem='S'+p.semana,acc=$('ex-acc').value,previa=retencionCapturada(d,w,sem);
  if(retCierreDe(w,p)){toast(`La nómina del ${retFechas(p)} ya está autorizada: elige otro periodo o solicita su reapertura.`,'err');return;}
  if(acc==='NORMAL'&&!previa.ex){toast(`El periodo del ${retFechas(p)} no tiene suspensión ni retención doble.`,'err');return;}
  if(acc!=='NORMAL'&&!descuentoVigenteSemana(d,sem,w)){toast('Esta retención empieza en un periodo posterior: no hay nada que suspender o duplicar.','err');return;}
  const ex=exCambiar(d,w,p,acc);
  if(acc==='SUSPENDER'&&previa.aj){
    toast('Ese periodo tiene un importe/días adicionales. Quita primero ese ajuste para suspender sin perderlo de vista.','err');return;
  }
  if(acc!=='NORMAL'&&retencionAplicadaPeriodo({...d,excepciones:ex},w,sem,perDe(w)).estado!==(acc==='DOBLE'?'DOBLE':'PAUSADO')){
    toast('Ese periodo tiene un importe ajustado, que manda sobre la retención doble. Quita primero ese ajuste.','err');return;
  }
  if(d.tipo==='FONACOT'&&acc==='DOBLE'){
    const tope=limiteFonacotPeriodo(w,sem);
    const previsto=retencionAplicadaPeriodo({...d,excepciones:ex},w,sem,perDe(w)).monto;
    if(tope&&previsto+otrosFonacotPeriodo(w,sem,id)>tope.monto+.005){
      toast(`La retención doble excedería el ${tope.porcentaje}% del salario del periodo. Usa un ajuste menor y justifícalo.`, 'err');return;
    }
  }
  markWrite();
  // Sólo se guarda sobre la misma versión que se leyó: si otra persona cambió la retención, no se borra lo suyo.
  const {error,ajeno}=await guardarCaptura('descuentos',id,{excepciones:ex,actualizado_por:USER.email},d.updated_at,$('ex-sem')._enviados||($('ex-sem')._enviados=[]),{filtro:q=>q.eq('obra_id',OBRA.id)});
  if(error&&!ajeno){toast(motivoNoGuardado(error),'err');return;}
  if(ajeno){
    toast('Otra persona cambió esta retención mientras la tenías abierta. Ya se actualizó: revisa lo capturado y vuelve a aplicar.','err');
    await loadObraData(OBRA.id,{trasGuardar:['descuentos']});if($('ex-sem'))openExcepcion(id,p.semana);return;
  }
  closeModal();
  toast(acc==='NORMAL'?`Del ${retFechas(p)} se retiene normal.`:acc==='SUSPENDER'?`Retención SUSPENDIDA del ${retFechas(p)}: no se descuenta en ese periodo.`:`Retención DOBLE del ${retFechas(p)}: $${money(montoDobleDescuento(d,w,perDe(w),sem))}.`,'ok');
  await loadObraData(OBRA.id,{trasGuardar:['descuentos']});
}

/* ---------- v17: semanal NETO sugerido (motor NOI) ---------- */
function semanalNeto(sd,sdi){
  const r=nominaSemanal({sd:Number(sd)||0,sdi:Number(sdi)||((Number(sd)||0)*1.0493)},{faltas:0});
  return {neto:r.neto,isr:r.isr,imss:r.imssObr,sub:r.subsidio,bruto:r.bruto};
}

/* ---------- v18: TRANSFERENCIA DE TRABAJADORES ENTRE OBRAS ---------- */
function isoWeekDe(obra,d=new Date()){
  if(typeof window!=='undefined'&&window.PLATINUM_PERIODOS?.resolver(obra?.id,{fecha:window.PLATINUM_PERIODOS.fechaLocal(d)}))return window.PLATINUM_PERIODOS.resolver(obra.id,{fecha:window.PLATINUM_PERIODOS.fechaLocal(d)}).semana;
  if(typeof window!=='undefined'&&window.PLATINUM_PERIODOS?.estricto(obra))return window.PLATINUM_PERIODOS.resolver(obra.id,{fecha:window.PLATINUM_PERIODOS.fechaLocal(d)})?.semana||0;
  const base=typeof semanaBaseObra==='function'?semanaBaseObra(obra):((obra&&obra.fecha_inicio)?String(obra.fecha_inicio).slice(0,10):SEMANA1);
  const a=new Date(base+'T12:00');const x=new Date(typeof fechaMexico==='function'?fechaMexico(d)+'T12:00':d);x.setHours(12,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));
  return Math.round((x-a)/604800000)+1;
}
/* 2026-12-22: cada persona se mueve completa o no se mueve. control_transferir_trabajador hace en una sola operación del
   servidor el centro, el número, los créditos con todos sus datos y, si aplica, la baja y el registro nuevo, y devuelve el
   resultado por persona. La pantalla primero revisa (sin guardar) y al final muestra a quién sí y a quién no, con su motivo. */
const TR_MODOS={A:'Cambio de centro',B:'Baja y reingreso desde cero',C:'Baja y reingreso con su antigüedad',R:'Reingreso desde cero',RC:'Reingreso con su antigüedad'};
function openTransferencia(preId,opciones={}){
  if(!exigeEdicion())return;
  const reingreso=!!opciones.reingreso;
  const cands=WORKERS.filter(w=>reingreso?w.id===preId&&w.estatus==='BAJA':w.estatus==='ACTIVO'||w.estatus==='PENDIENTE').sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9));
  if(!cands.length){toast(reingreso?'Primero registra su baja.':'No hay personas activas ni pendientes en este centro.','err');return;}
  const dests=OBRAS.filter(o=>o.id!==OBRA.id&&o.activa!==false);
  if(!dests.length){toast('No hay otro centro registrado. Crea el centro destino en Centros de trabajo.','err');return;}
  window._TR=cands;
  window._TRS={op:_uuid(),origen:OBRA.id,reingreso,resultados:[]};
  modal(`
    <div class="m-head"><h2>${reingreso?'Reingresar en otro centro':'🔁 Transferir trabajadores'} · desde ${esc(OBRA.nombre)}</h2><button class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
    <div class="m-body" id="tr-captura">
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
        <div><label for="tr-dest">Centro destino <span style="color:var(--red)">*</span></label><select id="tr-dest" style="border-color:var(--accent)" onchange="trModoUI()"><option value="">— Elige el centro destino —</option>${dests.map(o=>`<option value="${o.id}" ${opciones.destino===o.id?'selected':''}>${esc(EMPRESAS[empresaDeObra(o)].corto)} · ${esc(o.nombre)}${o.tipo==='OFICINA'?' · oficina':''}</option>`).join('')}</select></div>
        <div><label for="tr-modo">Tipo de traslado</label><select id="tr-modo" onchange="trModoUI()">${reingreso?`
          <option value="R">Reingreso — antigüedad DESDE CERO</option>
          <option value="RC">Reingreso — CONSERVA su antigüedad</option>`:`
          <option value="A">Cambio de centro — MISMA antigüedad y expediente (sin baja)</option>
          <option value="B">Baja con finiquito + reingreso — antigüedad DESDE CERO</option>
          <option value="C">Baja con finiquito + reingreso — CONSERVA antigüedad</option>`}
        </select></div>
        <div><label for="tr-fecha">Fecha del traslado</label><input id="tr-fecha" type="date" value="${today()}" max="${today()}"></div>
      </div>
      <div id="tr-hint" class="fhint" style="margin-top:8px"></div>
      <p id="tr-chq-wrap" class="hide fhint" style="margin-top:6px">El cheque de finiquito no se genera aquí: nace de su baja registrada y conciliada (Baja y finiquito o Cheques → Crear cheque), con el importe respaldado por NOI o recibo individual. Si todavía no está calculado, usa <b>Calcular primero</b>: registra su baja con su papel y después elige «Reingresar en otro centro» en su ficha.</p>
      ${reingreso?'':`<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin:12px 0 6px;font-size:12.5px">
        <input id="tr-q" aria-label="Buscar por nombre o número" placeholder="Buscar por nombre o número" style="width:240px;max-width:100%;padding:6px 9px" oninput="trFiltra()">
        <a href="#" onclick="trMarcar(true);return false">Marcar los que se ven</a>
        <a href="#" onclick="trMarcar(false);return false">Quitar marcas</a>
        <b id="tr-cuenta" aria-live="polite"></b>
      </div>`}
      <div style="max-height:340px;overflow:auto">
        ${cands.map((w,i)=>`<div id="tr-row-${i}" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 2px;font-size:13px;border-bottom:1px solid var(--border)">
          <label style="flex:1 1 260px;display:flex;gap:9px;align-items:center;margin:0;font-size:13px;font-weight:400;text-transform:none;letter-spacing:0;color:var(--txt);cursor:pointer"><input type="checkbox" id="tr-${i}" style="width:18px;height:18px;flex:none;margin:0" ${preId===w.id||reingreso?'checked':''} ${reingreso?'disabled':''} onchange="trCuenta()"><span><b>#${w.no_trab??'—'} ${esc(fullName(w))}</b> · ${esc(w.puesto||'sin puesto')} · ${w.estatus==='PENDIENTE'?'<b style="color:var(--amber)">PENDIENTE</b> · ':''}${reingreso?'baja '+fmtD(w.fecha_baja):'ingreso '+fmtD(iniAntig(w))}</span></label>
          <span class="tr-fin hide" style="display:flex;gap:6px;align-items:center">Finiquito $ <input id="tr-f-${i}" type="number" min="0" step="0.01" aria-label="Finiquito de ${esc(fullName(w))}" style="width:110px;padding:4px 6px">
            <button type="button" class="btn" style="padding:3px 9px;font-size:11.5px" onclick="trCalcularPrimero('${w.id}')">Calcular primero</button></span>
        </div>`).join('')}
      </div>
    </div>
    <div class="m-body hide" id="tr-revision" aria-live="polite"></div>
    <div class="m-foot" id="tr-pie"></div>`,'lg');
  trModoUI();trCuenta();trPie('captura');
}
function trPie(paso,datos={}){
  const pie=$('tr-pie');if(!pie)return;
  $('tr-captura').classList.toggle('hide',paso!=='captura');$('tr-revision').classList.toggle('hide',paso==='captura');
  pie.innerHTML=paso==='captura'?`<button class="btn" onclick="closeModal()">Cancelar</button><button class="btn dark" id="tr-ir" onclick="trRevisar()">Revisar antes de transferir</button>`
    :paso==='revision'?`<button class="btn" onclick="trPie('captura')">Volver</button><button class="btn dark" id="tr-ir" onclick="execTransferencia()" ${datos.listas?'':'disabled'}>${window._TRS.reingreso?'Reingresar':'Transferir'} a ${datos.listas} persona${datos.listas===1?'':'s'}</button>`
    :paso==='espera'?`<span class="fhint" role="status">${esc(datos.texto||'Trabajando…')}</span>`
    :`${datos.fallas?`<button class="btn dark" onclick="trRevisar(true)">Reintentar ${datos.fallas===1?'la que falló':'las '+datos.fallas+' que fallaron'}</button>`:''}<button class="btn" onclick="closeModal()">Cerrar</button>`;
}
function trMarcar(si){window._TR.forEach((w,i)=>{if(!si||$('tr-row-'+i).style.display!=='none')$('tr-'+i).checked=si;});trCuenta();}
function trCuenta(){const c=$('tr-cuenta');if(!c)return;const n=window._TR.filter((w,i)=>$('tr-'+i)?.checked).length;c.textContent=n?n+(n===1?' persona seleccionada':' personas seleccionadas'):'Nadie seleccionado';}
function trCalcularPrimero(id){
  const f=$('tr-fecha').value||today();closeModal();openBaja(id,{fecha:f});
  toast('Al confirmar su baja, abre su ficha → Contratación y elige «Reingresar en otro centro».','ok');
}
function trModoUI(){
  const dest=OBRAS.find(o=>o.id===($('tr-dest')&&$('tr-dest').value));
  const cambiaEmpresa=!!(dest&&empresaDeObra(dest)!==empresaDeObra(OBRA));
  const sel=$('tr-modo'),opDirecto=sel&&[...sel.options].find(o=>o.value==='A');if(opDirecto)opDirecto.disabled=cambiaEmpresa;
  if(cambiaEmpresa&&sel.value==='A')sel.value='B';
  const m=sel.value;
  const conBaja=m==='B'||m==='C';
  document.querySelectorAll('.tr-fin').forEach(x=>x.classList.toggle('hide',!conBaja));
  $('tr-chq-wrap').classList.toggle('hide',!conBaja);
  const creditos=' Sus créditos (INFONAVIT, FONACOT) y descuentos fijos pasan completos: número de crédito, modalidad, factor, cuota y excepciones.';
  const previo=' Lo que haya pagado el finiquito calculado de su ficha anterior (vacaciones, prima y aguinaldo) se descuenta en el registro nuevo.';
  $('tr-hint').innerHTML=(cambiaEmpresa?'<div style="color:var(--amber);margin-bottom:5px"><b>Cambio de razón social:</b> requiere baja y reingreso para proteger la separación laboral y documental.</div>':'')+(m==='A'
    ?'<b>Cambio de centro:</b> conserva su expediente, historial, antigüedad, vacaciones y primas; recibe el siguiente número libre del centro destino. Si ese centro tiene otro registro patronal, queda marcado para presentar el alta ante el IMSS.'+creditos
    :m==='B'?'<b>Baja + reingreso (desde cero):</b> causa BAJA en este centro por término de contrato u obra, con el finiquito que captures, y nace un registro nuevo en el centro destino con alta en la fecha del traslado.'+creditos
    :m==='C'?'<b>Baja + reingreso (conserva antigüedad):</b> igual que el anterior, pero el registro nuevo conserva la fecha en que empezó su antigüedad vigente: sus vacaciones gozadas y primas pagadas siguen contando.'+previo+creditos
    :m==='R'?'<b>Reingreso desde cero:</b> su baja y su finiquito quedan como están; nace un registro nuevo en el centro destino con alta en la fecha indicada.'+creditos
    :'<b>Reingreso que conserva antigüedad:</b> su baja queda como está y el registro nuevo conserva la fecha en que empezó su antigüedad.'+previo+creditos);
}
function trFiltra(){
  const q=($('tr-q').value||'').trim().toUpperCase();
  window._TR.forEach((w,i)=>{$('tr-row-'+i).style.display=(!q||fullName(w).toUpperCase().includes(q)||String(w.no_trab??'')===q)?'flex':'none';});
}
/* Envía por grupos pequeños. Una respuesta perdida se reenvía con la misma referencia: el servidor devuelve lo ya guardado. */
async function trEnviar(personas,simular){
  const s=window._TRS,salida=[];
  for(let i=0;i<personas.length;i+=5){
    const grupo=personas.slice(i,i+5);
    trPie('espera',{texto:(simular?'Revisando ':'Transfiriendo ')+Math.min(i+5,personas.length)+' de '+personas.length+'…'});
    const enviar=()=>Promise.resolve(sb.rpc('control_transferir_trabajador',{p:{origen:s.origen,destino:s.destino,modo:s.modo,fecha:s.fecha,operacion:s.op,simular,personas:grupo}})).catch(e=>({error:e}));
    let r=await enviar();
    if(r?.error&&!r.error.code)r=await enviar();
    if(r?.error||!Array.isArray(r?.data?.personas))for(const x of grupo)salida.push({trabajador_id:x.id,ok:false,motivo:r?.error?.code?(typeof textoError==='function'?textoError(r.error):r.error.message):'No hubo respuesta del servidor. Revisa tu conexión y reintenta: si ya se había guardado, no se repite.'});
    else salida.push(...r.data.personas);
  }
  return salida;
}
function trFila(p,revision){
  const w=window._TR.find(x=>x.id===p.trabajador_id),s=window._TRS;
  const creditos=(p.creditos||[]).map(c=>`${esc(c.tipo)}${c.numero?' '+esc(c.numero):''} $${money(c.monto)} ${c.periodicidad==='QUINCENAL'?'quincenal':'semanal'}`).join(' · ');
  return `<div style="padding:9px 10px;margin-bottom:7px;border:1px solid var(--border);border-left:4px solid var(--${p.ok?'green':'red'});border-radius:8px;font-size:13px;line-height:1.55">
    <b>${p.ok?(revision&&!p.repetido?'Se puede trasladar':'✔ Trasladada'):'✖ No se '+(revision?'puede trasladar':'trasladó')} · ${esc(w?fullName(w):p.nombre||'Trabajador')}</b>${p.ok&&p.no_trab&&(!revision||p.repetido)?` · número nuevo <b>#${esc(p.no_trab)}</b>`:''}
    ${p.ok?`<div>${creditos?'Créditos y descuentos que pasan: '+creditos:'Sin créditos ni descuentos fijos.'}${p.movidos?` · ${p.movidos} captura(s) de esta semana pasan al centro nuevo`:''}</div>`:`<div style="color:var(--red)">${esc(p.motivo||'Sin respuesta')}</div>`}
    ${p.ok&&!revision&&w&&p.nuevo_id?`<div>Su ficha anterior (#${esc(w.no_trab)}) está de baja en ${esc(OBRA?.nombre||'su centro de origen')}.</div>`:''}
    ${(p.avisos||[]).map(a=>`<div style="color:var(--amber)">⚠ ${esc(a)}</div>`).join('')}
    ${p.ok&&!revision&&w?`<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:7px">${[['abrir','Abrir su ficha en '+s.destinoNombre],['cuadrilla','Elegir cuadrilla'],['imss','Movimiento IMSS']].map(([a,t])=>`<button type="button" class="btn" style="padding:5px 11px;font-size:12.5px" aria-label="${esc(t+': '+fullName(w))}" onclick="trSeguir('${a}','${esc(p.nuevo_id||w.id)}')">${esc(t)}</button>`).join('')}</div>`:''}
  </div>`;
}
/* Lo que falta después de trasladar se hace en el centro nuevo: se abre directo ahí. Si eran varias personas, se avisa que esta lista se cierra.
   Con baja y reingreso la ficha del centro nuevo es otra (nuevo_id); la anterior se queda de baja en el centro de origen. */
async function trSeguir(accion,id){
  const s=window._TRS,otras=s.resultados.filter(p=>p.ok&&(p.nuevo_id||p.trabajador_id)!==id).length;
  if(otras&&!confirm(`Vas a pasar a ${s.destinoNombre} y esta lista se cierra. ${otras===1?'La otra persona ya quedó trasladada':'Las otras '+otras+' personas ya quedaron trasladadas'}: puedes buscarlas en ese centro. ¿Continuar?`))return;
  await personaIr(accion,id,s.destino);
  if(accion==='imss'&&window._IMSS_WORKER_EDIT?.id===id)window._IMSS_WORKER_EDIT.traslado=s.fecha;
}
async function trRevisar(reintento){
  if(!exigeEdicion())return;
  const s=window._TRS;
  if(!reintento){
    const dest=OBRAS.find(o=>o.id===$('tr-dest').value);
    if(!dest){toast('Elige el centro destino.','err');$('tr-dest').focus?.();return;}
    const f=$('tr-fecha').value;
    if(!f||f>today()){toast('Usa una fecha hasta hoy: el traslado se aplica en el momento de guardarlo.','err');return;}
    const sel=window._TR.map((w,i)=>({w,i})).filter(x=>$('tr-'+x.i)?.checked);
    if(!sel.length){toast('Marca al menos una persona.','err');return;}
    const firma=[dest.id,$('tr-modo').value,f].join('|');
    if(s.firma!==firma){s.firma=firma;s.op=_uuid();}
    Object.assign(s,{destino:dest.id,destinoNombre:dest.nombre,modo:$('tr-modo').value,fecha:f,
      personas:sel.map(x=>({id:x.w.id,finiquito:$('tr-f-'+x.i)?.value||null}))});
  }
  const personas=reintento?s.resultados.filter(r=>!r.ok).map(r=>s.personas.find(x=>x.id===r.trabajador_id)):s.personas;
  const previos=reintento?s.resultados.filter(r=>r.ok):[];
  $('tr-revision').innerHTML='<p class="fhint">Comprobando a cada persona…</p>';
  const revision=await trEnviar(personas,true);
  if(window._TRS!==s||!$('tr-revision'))return;
  s.revision=revision;s.previos=previos;
  // La versión que se revisó es la que se guarda: si alguien cambia la ficha entretanto, esa persona no se mueve.
  s.enviar=revision.filter(p=>p.ok&&!p.repetido).map(p=>({...personas.find(x=>x.id===p.trabajador_id),version:p.version}));
  const mal=revision.filter(p=>!p.ok).length;
  $('tr-revision').innerHTML=`<h3 style="font-size:15px;margin-bottom:4px">${esc(TR_MODOS[s.modo])} a ${esc(s.destinoNombre)} · ${fmtD(s.fecha)}</h3>
    <p class="fhint" style="margin-bottom:10px">Todavía no se guarda nada. ${mal?`<b style="color:var(--red)">${mal} no se ${mal===1?'puede':'pueden'} mover</b>${mal<revision.length?'; las demás sí':''}.`:'Revisa los nombres y lo que pasa al centro nuevo.'}</p>
    ${revision.map(p=>trFila(p,true)).join('')}`;
  trPie('revision',{listas:s.enviar.length});
}
async function execTransferencia(){
  const s=window._TRS;
  if(!s?.enviar?.length||s.ocupado||!exigeEdicion())return;
  s.ocupado=true;markWrite();
  try{
    const hechos=await trEnviar(s.enviar,false);
    s.resultados=(s.previos||[]).concat(s.revision.filter(p=>!p.ok||p.repetido),hechos);
  }finally{s.ocupado=false;}
  const bien=s.resultados.filter(p=>p.ok).length,mal=s.resultados.length-bien;
  if(window._TRS===s&&$('tr-revision')){
    $('tr-revision').innerHTML=`<h3 role="status" style="font-size:15px;margin-bottom:8px;color:var(--${mal?'red':'green'})">${mal?`${bien} de ${s.resultados.length} personas trasladadas a ${esc(s.destinoNombre)}; ${mal===1?'falta 1':'faltan '+mal}`:`${bien===1?'La persona quedó':'Las '+bien+' personas quedaron'} en ${esc(s.destinoNombre)}`}</h3>
      ${s.resultados.slice().sort((a,b)=>Number(a.ok)-Number(b.ok)).map(p=>trFila(p,false)).join('')}`;
    trPie('resultado',{fallas:mal});
  }else toast(mal?`Traslado: ${bien} sí y ${mal} no. Vuelve a abrir Transferir para revisar a quien falta.`:`Traslado guardado: ${bien}.`,mal?'err':'ok');
  await loadObraData(OBRA.id);refreshCounts();
}
/* Vacaciones, primas, actas y NOM-035 de la persona que se capturaron en otro centro o en su ficha anterior.
   También guarda en .previo lo que pagó el finiquito de la ficha anterior y el sueldo con que se pagó cada prima. */
async function leerPrestacionesTraslado(obra,trabajador=null){
  const claves=['vacaciones','actas','nom035','prima_pagos'],vacio=Object.fromEntries(claves.map(k=>[k,[]]));
  if(!obra||typeof sb?.rpc!=='function')return vacio;
  const r=await sb.rpc('control_prestaciones_traslado',{p_obra:obra,p_trabajador:trabajador});
  if(r?.error){if(/PGRST202|42883/.test(r.error.code||''))return vacio;throw Error(r.error.message);}
  if(!r?.data||r.data.obra_id!==obra)return vacio;
  if(!claves.every(k=>Array.isArray(r.data[k])))throw Error('Respuesta incompleta de prestaciones.');
  const previo=leerPrestacionesTraslado.previo||(leerPrestacionesTraslado.previo={finiquitos:new Map(),sueldos:new Map()});
  for(const [k,x] of previo.finiquitos)if(trabajador?k===trabajador:x.obra===obra)previo.finiquitos.delete(k);
  for(const x of r.data.finiquitos||[])previo.finiquitos.set(x.trabajador_id,{obra,filas:x.finiquitos||[]});
  for(const x of r.data.sueldos_prima||[])previo.sueldos.set(x.id,Number(x.sd)||0);
  return {...Object.fromEntries(claves.map(k=>[k,r.data[k].filter(x=>k!=='prima_pagos'||x.activo!==false)])),siguen:r.data.siguen||[]};
}
/* Guardas comunes de escritura: una cuenta de consulta no llega a la base, y un guardado sólo se anuncia si la base
   confirma la fila (con las reglas de acceso, una escritura sin permiso responde «sin error» y cero filas). */
function exigeEdicion(){
  if(puedeEditarTrabajador())return true;
  toast('Tu usuario es de consulta: no puede hacer cambios. Pídeselo a quien captura.','err');return false;
}
async function guardadoSinConfirmar(consulta){
  const r=await consulta.select('id');
  if(r?.error)return r.error.message;
  return Array.isArray(r?.data)&&r.data.length?'':'no se guardó: el registro cambió, se movió de centro o tu usuario no puede modificarlo. Actualiza la pantalla y revisa.';
}

/* Texto de un guardado que falló: lo que 114 ya explica completo no lleva otro «No se guardó». */
function motivoNoGuardado(e,prefijo='No se guardó: '){const m=textoError(e);return /^(No se guardó|Se cortó la conexión|Otra persona cambió|Ese registro ya no existe)/.test(m)?m:prefijo+m;}
/* Guardado de una ventana que se puede repetir. enviados: lo que esa misma ventana ya mandó. Si lo que «cambió» en la base es uno de
   esos intentos, que sí se guardó aunque no llegó la respuesta, no fue otra persona: se guarda sobre él. */
async function guardarCaptura(tabla,id,cambio,version,enviados,opciones={}){
  let r=await guardarCambio(tabla,id,cambio,version,opciones);
  if(r.ajeno&&r.actual?.updated_at&&enviados.some(x=>Object.keys(cambio).every(k=>k in x)&&mismoDato(r.actual,x,opciones.ignorar)))r=await guardarCambio(tabla,id,cambio,r.actual.updated_at,opciones);
  enviados.push(cambio);return r;
}
/* Guardado de quien puede editar: un segundo clic no lo repite y su ventana no se cierra a medias (ver 114). */
async function unaVez(boton,guardar){
  if(!boton||boton.disabled||!exigeEdicion())return;
  try{await ocupado(boton,guardar);}
  catch(e){toast(textoNoGuardado(e,'No se confirmó el guardado: ')+(sinRespuesta(e)?'':' Actualiza y revisa antes de repetirlo.'),'err');}
}

/* ---------- Editar contratistas por trabajador (2026-07-30) ----------
   Cada trabajador puede tener distinto contratista; esto permite corregirlos
   en bloque sin abrir ficha por ficha. Solo cambia trabajadores.contratista
   (los cheques/descuentos ya emitidos conservan el contratista de su momento). */
function openEditContratistas(){
  if(!exigeEdicion())return;
  const act=WORKERS.filter(w=>w.estatus==='ACTIVO').sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9));
  if(!act.length){toast('No hay activos en esta obra.','err');return;}
  window._EC=act.map(w=>({id:w.id,no:w.no_trab,name:fullName(w),orig:w.contratista||'',antes:w.contratista??null}));
  const contrs=[...new Set(WORKERS.map(w=>w.contratista).filter(Boolean))].sort();
  modal(`
    <div class="m-head"><h2>👷 Editar contratistas · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);font-size:12.5px;margin-bottom:8px">Cambia el contratista de cada trabajador. Solo se guardan los que modifiques. No afecta cheques ni descuentos ya emitidos (esos guardan el contratista de su momento).</p>
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:8px;flex-wrap:wrap">
        <input id="ec-q" placeholder="buscar trabajador..." style="flex:1;min-width:140px;padding:5px 9px" oninput="ecFiltra()">
        <span style="font-size:11.5px;color:var(--mut)">Aplicar a los filtrados: <input id="ec-bulk" list="ec-dl" style="width:150px;padding:4px 8px" placeholder="contratista"> <button class="btn" style="padding:3px 10px" onclick="ecAplicaBulk()">Aplicar</button></span>
      </div>
      <datalist id="ec-dl">${contrs.map(c=>`<option>${esc(c)}</option>`).join('')}</datalist>
      <div style="max-height:400px;overflow:auto">
        ${window._EC.map((r,i)=>`<div class="ec-row" id="ec-row-${i}" style="display:grid;grid-template-columns:40px 1fr 220px;gap:8px;align-items:center;padding:3px 2px;font-size:12.5px">
          <span style="color:var(--mut)">#${r.no??'—'}</span>
          <span>${esc(r.name)}</span>
          <input id="ec-${i}" list="ec-dl" value="${esc(r.orig)}" style="padding:4px 8px">
        </div>`).join('')}
      </div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark" onclick="unaVez(this,saveEditContratistas)">Guardar cambios</button>
    </div>`,'lg');
}
function ecFiltra(){const q=($('ec-q').value||'').toUpperCase();window._EC.forEach((r,i)=>{$('ec-row-'+i).style.display=(!q||r.name.toUpperCase().includes(q)||String(r.no).includes(q))?'grid':'none';});}
function ecAplicaBulk(){const v=($('ec-bulk').value||'').toUpperCase();if(!v){toast('Escribe el contratista a aplicar.','err');return;}let n=0;window._EC.forEach((r,i)=>{if($('ec-row-'+i).style.display!=='none'){$('ec-'+i).value=v;n++;}});toast(`Aplicado a ${n} visible(s). Revisa y guarda.`,'ok');}
async function saveEditContratistas(){
  if(!exigeEdicion())return;
  const cambios=window._EC.map((r,i)=>({id:r.id,name:r.name,antes:r.antes,orig:(r.orig||'').toUpperCase(),val:($('ec-'+i).value||'').trim().toUpperCase()})).filter(x=>x.val!==x.orig);
  if(!cambios.length){toast('No cambiaste ningún contratista.','ok');return;}
  if(!confirm(`¿Guardar ${cambios.length} cambio(s) de contratista?`))return;
  markWrite();let ok=0,causa='';const fallas=[];
  for(const c of cambios){
    // Sólo se cambia si sigue teniendo el contratista que se mostró: no pisa lo que otra persona corrigió mientras tanto.
    const q=sb.from('trabajadores').update({contratista:c.val,actualizado_por:USER.email}).eq('id',c.id).eq('obra_id',OBRA.id);
    const fallo=await guardadoSinConfirmar(c.antes===null?q.is('contratista',null):q.eq('contratista',c.antes));
    if(fallo){fallas.push(c.name);if(!/^no se guardó: el registro cambió/.test(fallo))causa=typeof textoError==='function'?textoError(fallo):fallo;}else ok++;
  }
  // Sin conexión o sin permiso no se guardó nada: la ventana y lo escrito se quedan para volver a intentar.
  if(!ok&&causa){toast('No se guardó ningún contratista: '+causa.replace(/^No se guardó: /,'').replace(/^./,x=>x.toLowerCase()),'err');return;}
  closeModal();
  toast(fallas.length?`${ok} contratista(s) guardados. No se guardó: ${fallas.slice(0,5).join(', ')}${fallas.length>5?` y ${fallas.length-5} más`:''}. ${causa||'Alguien los cambió mientras editabas o tu usuario no puede modificarlos: ábrelo de nuevo y revisa.'}`:`${ok} contratista(s) actualizados.`,fallas.length?'err':'ok');
  await loadObraData(OBRA.id,{trasGuardar:['trabajadores','control_altas_bajas_cortas']});
}
/* ---------- Números de trabajador del NOI ----------
   El candado uq_trab_obra_num cuenta todas las fichas del centro, también las de la papelera. El servidor (control_aplicar_noi)
   intercambia todos los números en una sola operación: quien no puede recibir el suyo conserva el que tenía y se dice quién lo ocupa. */
/* La persona puede tener fichas en varios centros de la empresa y cada centro lleva su propia numeración: se compara la del
   centro del reporte y, dentro de él, la vigente antes que la baja. El centro del reporte es donde está la mayoría: cada
   persona cuenta por la ficha que ya tiene ese número, por su única vigente o por su única ficha; con empate, el abierto. */
function centroDeNOI(fichas,encontrados){
  const veces=new Map();
  for(const e of encontrados){
    const xs=fichas.filter(x=>x.curp===e.curp),una=[xs.filter(x=>x.no_trab===e.clave),xs.filter(x=>x.estatus!=='BAJA'),xs].find(c=>c.length===1)?.[0];
    if(una)veces.set(una.obra_id,(veces.get(una.obra_id)||0)+1);
  }
  const mas=Math.max(0,...veces.values());
  return !mas||veces.get(OBRA?.id)===mas?OBRA?.id:[...veces].find(([,n])=>n===mas)[0];
}
function fichaDeNOI(fichas,e,centro){
  const elegir=todas=>{
    const aqui=todas.filter(x=>x.obra_id===centro),xs=aqui.length?aqui:todas,vigentes=xs.filter(x=>x.estatus!=='BAJA'),c=vigentes.length?vigentes:xs;
    return c.find(x=>x.no_trab===e.clave)||c.find(x=>x.estatus==='ACTIVO')||c[0];
  };
  return elegir(fichas.filter(x=>x.curp===e.curp))||(e.nss?elegir(fichas.filter(x=>x.nss===e.nss)):undefined);
}
/* ---------- v16: aplicar a la base los cambios del reporte NOI ---------- */
async function aplicarVN(){
  if(!exigeEdicion())return;
  const btn=$('vn-aplicar');if(btn?.disabled)return;
  const difs=window._VN||[],on=(d,k,i)=>d[k]&&$(({numDif:'vn-n-',sdDif:'vn-s-',sdiDif:'vn-sdi-',quinDif:'vn-q-',neto:'vn-ne-'})[k]+i)?.checked;
  const personas=[],nombres={},sinNeto=[],bajan=[];let nN=0,nS=0,nQ=0;
  difs.forEach((d,i)=>{
    if(!d.w)return;
    const x={};
    if(on(d,'numDif',i)){x.no_trab=d.e.clave;nN++;}
    if(on(d,'sdDif',i))x.sd=d.e.sd;
    if(on(d,'sdiDif',i))x.sdi=d.e.sdi;
    if('sd' in x||'sdi' in x)nS++;
    if(on(d,'quinDif',i)){x.sal_semanal=d.e.quincenal;nQ++;}
    else if(on(d,'neto',i)){x.sal_semanal=d.neto.nuevo;nQ++;}
    if(!Object.keys(x).length)return;
    if(d.neto&&('sd' in x||'sdi' in x)&&!('sal_semanal' in x))sinNeto.push(fullName(d.w));
    const r=vnRiesgos(d).filter(y=>on(d,y.k,i));if(r.length)bajan.push(`${fullName(d.w)}: ${r.map(y=>y.t).join('; ')}`);
    nombres[d.w.id]=fullName(d.w);personas.push({id:d.w.id,version:d.w.updated_at,...x});
  });
  if(!personas.length){toast('No hay cambios marcados.','err');return;}
  if(personas.length>400){toast(`Marcaste ${personas.length} personas y se guardan hasta 400 a la vez. Desmarca algunas y repite con el resto.`,'err');return;}
  if(bajan.length&&!confirm(`REVISA ESTOS SALARIOS antes de guardar. A ${bajan.length} persona(s) les baja el sueldo o queda abajo del mínimo:\n\n• ${bajan.slice(0,12).join('\n• ')}${bajan.length>12?`\n…y ${bajan.length-12} más`:''}\n\n¿Es correcto?`))return;
  if(!confirm(`¿Guardar los cambios de ${personas.length} persona(s): ${nN} número(s), ${nS} salario(s) y ${nQ} neto(s)?`+(sinNeto.length?`\n\nOJO: a ${sinNeto.length} persona(s) les cambia el salario diario, pero la nómina les seguirá pagando el neto de antes: ${sinNeto.slice(0,6).join(', ')}${sinNeto.length>6?'…':''}.`:'')))return;
  const guardar=async()=>{try{
    markWrite();
    const {data,error}=await sb.rpc('control_aplicar_noi',{p:{personas}});
    // Un error con código lo contestó el servidor y no guardó nada; sin código no hubo respuesta y pudo haberse guardado.
    if(error?.code){toast('No se guardó ningún cambio: '+textoError(error),'err');return;}
    if(error||!data)throw Error('no hubo respuesta del servidor');
    const mal=data.personas.filter(p=>!p.ok);
    window._VN=[];
    const lista=`<h3 role="status" style="color:var(--${mal.length?'red':'green'})">${mal.length?`${data.ok} de ${personas.length} personas quedaron completas; ${mal.length} no`:`Se guardaron los cambios de ${data.ok} persona(s)`}</h3>
      ${[...mal,...data.personas.filter(p=>p.ok)].map(p=>`<div class="hist-item"><b>${p.ok?'✔ Guardado':'✖ No quedó completo'} · ${esc(nombres[p.trabajador_id])}</b>${p.aplicado?`<div style="font-size:12.5px">Se guardó: ${esc(p.aplicado)}.</div>`:''}${p.motivo?`<div style="font-size:12.5px;color:var(--red)">${esc(p.motivo)}</div>`:''}</div>`).join('')}`;
    if($('vn-out'))$('vn-out').innerHTML=lista;
    else if(mal.length)modal2(`<div class="m-head"><h2>Resultado de los cambios de NOI</h2><button class="x" onclick="closeModal2()">×</button></div><div class="m-body">${lista}</div><div class="m-foot"><button class="btn" onclick="closeModal2()">Cerrar</button></div>`);
    toast(mal.length?`${mal.length} persona(s) no quedaron completas: revisa la lista.`:'Cambios de NOI guardados.',mal.length?'err':'ok');
    await loadObraData(OBRA.id);refreshCounts();
  }catch(e){toast('No se confirmó el guardado: '+(e?.message||e)+'. Vuelve a cargar el reporte para revisar.','err');}
  };
  return btn?ocupado(btn,guardar):guardar();
}

/* ---------- v13.1: RECEPCIÓN DE TARJETAS INDEPENDIENTE ---------- */
function openRecepcionTarjetas(){
  const dig=v=>String(v??'').replace(/\D/g,'');
  const cands=WORKERS.filter(w=>w.estatus==='ACTIVO'&&String(w.cuenta||'').toUpperCase()!=='CREAR'&&dig(w.cuenta).length>=6)
    .sort((a,b)=>fullName(a).localeCompare(fullName(b)));
  if(!cands.length){toast('No hay activos con cuenta asignada en esta obra.','err');return;}
  window._RT=cands;
  const semAct=isoWeek();
  modal(`
    <div class="m-head"><h2>✍ Recepción de tarjetas · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px">Genera el <b>acuse de recibo para firmas</b> de la semana que elijas (hoja carta horizontal, ocupa toda la hoja). Marca a quienes se les entregará tarjeta. Los que importaste del banco con 🏦 ya traen su cuenta y su resolución. Por default se marcan los ingresos de la semana elegida.<br><b>El Excel sale con una hoja por contratista</b> (más una hoja RESUMEN), para entregar y firmar por cuadrilla.</p>
      <div class="grid" style="grid-template-columns:160px 1fr;align-items:end">
        <div><label>No. de semana</label><input id="rt-sem" type="number" value="${semAct}" oninput="rtMarcaSemana()"></div>
        <div style="font-size:12px;color:var(--mut)">
          <a href="#" onclick="window._RT.forEach((w,i)=>$('rt-'+i).checked=true);return false">marcar todos</a> ·
          <a href="#" onclick="window._RT.forEach((w,i)=>$('rt-'+i).checked=false);return false">ninguno</a> ·
          <input id="rt-q" placeholder="buscar..." style="width:160px;padding:3px 8px" oninput="rtFiltra()">
        </div>
      </div>
      <div id="rt-lista" style="margin-top:10px;max-height:380px;overflow:auto">
        ${cands.map((w,i)=>`<label id="rt-row-${i}" style="display:flex;gap:8px;align-items:center;padding:3px 2px;font-size:12.5px;text-transform:none">
          <input type="checkbox" id="rt-${i}" style="width:18px;height:18px;flex:none;margin:0"><span>#${w.no_trab??'—'} ${esc(fullName(w))} · cta ${esc(w.cuenta)} · <span style="color:var(--mut)">${esc(w.contratista||'SIN CONTRATISTA')}</span>${(w.observaciones||'').includes('EXISTENTE')?' · <span class="badge PENDIENTE">YA TENÍA CUENTA</span>':''}</span></label>`).join('')}
      </div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn dark" onclick="exportRecepcionTarjetas()">⬇ Generar acuse para firmas</button>
    </div>`,'lg');
  rtMarcaSemana();
}
function rtMarcaSemana(){
  const sem=String($('rt-sem').value||isoWeek());
  window._RT.forEach((w,i)=>{$('rt-'+i).checked=String(w.semana_ingreso||'').replace(/\D/g,'')===sem;});
}
function rtFiltra(){
  const q=($('rt-q').value||'').toUpperCase();
  window._RT.forEach((w,i)=>{$('rt-row-'+i).style.display=(!q||fullName(w).toUpperCase().includes(q))?'flex':'none';});
}
function exportRecepcionTarjetas(){
  const sem=$('rt-sem').value||isoWeek();
  const sel=window._RT.filter((w,i)=>$('rt-'+i)&&$('rt-'+i).checked);
  if(!sel.length){toast('Marca al menos un trabajador.','err');return;}
  const lista=sel.map(w=>({nombre:fullName(w),cuenta:w.cuenta,contratista:w.contratista||'',
    res:(w.observaciones||'').includes('EXISTENTE')?'YA TENÍA CUENTA/TARJETA':'TARJETA NUEVA'}));
  closeModal();
  exportAcuseTarjetas(lista,sem);
}

