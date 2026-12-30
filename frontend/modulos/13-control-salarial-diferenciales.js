/* ---------- CONTROL INTERNO SALARIAL (2026-08-27) ---------------------
   Sueldo registrado ante el IMSS vs sueldo real. Solo VIP, y la tabla
   sueldos_internos tiene su propia política RLS: quien no es VIP no
   recibe las filas aunque pida la tabla directo a la API. */
async function openSueldoInterno(id){
  if(!esVip()){toast('Solo los usuarios con acceso total pueden ver el control interno salarial.','err');return;}
  const w=WORKERS.find(x=>x.id===id); if(!w)return;
  const leido=sueldoInternoDe(id),si=leido||{};
  window._SI={id,hay:!!leido,version:leido?.updated_at||null,enviados:[]};
  modal2(`
    <div class="m-head"><h2>🔒 Control interno salarial</h2><button class="x" onclick="closeModal2()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);font-size:12.5px;margin-bottom:12px"><b>${esc(fullName(w))}</b> · #${w.no_trab??'—'}<br>
      Referencia interna del sueldo pactado. Alimenta las sugerencias de diferencial y, cuando corresponda, la previsión base del ajuste quincenal confirmado. Guardarlo no sustituye el salario de la ficha ni sus tablas fiscales.</p>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div><label>Sueldo registrado (IMSS)</label><input id="si-imss" type="number" step="0.01" min="0" value="${si.sueldo_imss!=null?si.sueldo_imss:''}" placeholder="0.00"></div>
        <div><label>Sueldo real</label><input id="si-real" type="number" step="0.01" min="0" value="${si.sueldo_real!=null?si.sueldo_real:''}" placeholder="0.00"></div>
      </div>
      <div class="fld" style="margin-top:10px"><label>Notas (opcional)</label><input id="si-notas" value="${esc(si.notas||'')}" placeholder="Motivo o referencia"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal2()">Cancelar</button>
      ${(si.sueldo_imss!=null||si.sueldo_real!=null)?`<button class="btn danger" onclick="unaVez(this,()=>siBorrar('${id}'))">Quitar registro</button>`:''}
      <button class="btn dark" onclick="unaVez(this,()=>siGuardar('${id}'))">Guardar</button>
    </div>`,'sm');
  window._SI.campos=siCampos();
}
function siCampos(){return {'si-imss':$('si-imss').value,'si-real':$('si-real').value,'si-notas':$('si-notas').value};}
/* Se guarda contra lo que se leyó al abrir la ventana: escribir sólo una nota ya no regresa el sueldo que otra persona corrigió. */
async function siGuardar(id){
  const w=WORKERS.find(x=>x.id===id),st=window._SI; if(!w||st?.id!==id)return;
  const num=v=>{const s=String(v||'').trim(); if(!s)return null; const n=Number(s); return isNaN(n)?null:Math.round(n*100)/100;};
  const datos={sueldo_imss:num($('si-imss').value),sueldo_real:num($('si-real').value),notas:$('si-notas').value.trim()||null};
  if(datos.sueldo_imss<0||datos.sueldo_real<0){toast('El sueldo no puede ser negativo.','err');return;}
  const fila={...datos,obra_id:w.obra_id,actualizado_por:USER.email,updated_at:new Date().toISOString()};
  st.enviados.push(fila.updated_at);markWrite();
  const r=st.hay?await sb.from('sueldos_internos').update(fila).eq('trabajador_id',id).eq('updated_at',st.version).select()
    :await sb.from('sueldos_internos').insert({trabajador_id:id,...fila}).select();
  if(r.error&&r.error.code!=='23505'&&!sinRespuesta(r.error)){toast(textoNoGuardado(r.error,'No se pudo guardar: '),'err');return;}
  if(r.error||!r.data?.length){
    const q=await sb.from('sueldos_internos').select('*').eq('trabajador_id',id).maybeSingle(),hoy=q.data;
    if(q.error){toast(avisoDudoso('el control interno'),'err');return;}
    if(!hoy&&!st.hay||hoy&&st.hay&&mismoValor(hoy.updated_at,st.version)&&!mismoDato(hoy,datos)){toast(sinRespuesta(r.error)?'No se guardó porque se cortó la conexión. Vuelve a guardar.':'No se guardó: actualiza la pantalla y revisa tus permisos.','err');return;}
    if(!mismoDato(hoy,datos)){
      const mio=hoy&&st.enviados.some(v=>mismoValor(v,hoy.updated_at));
      st.hay=!!hoy;st.version=hoy?.updated_at||null;
      if(mio)return siGuardar(id); // quedó un intento propio anterior: se corrige con lo de ahora
      siPonerActual(st,hoy);
      toast(hoy?`Otra persona cambió este control mientras lo tenías abierto: registrado $${money(hoy.sueldo_imss)}, real $${money(hoy.sueldo_real)}${hoy.notas?`, nota «${hoy.notas}»`:''}. No se guardó lo tuyo; en la ventana ya está lo actual en lo que no habías tocado. Revisa y vuelve a guardar.`:'Otra persona quitó este control mientras lo tenías abierto. No se guardó lo tuyo; si todavía hace falta, vuelve a guardar.','err');
      return;
    }
  }
  // La llave de sueldos_internos es trabajador_id (no hay columna id): ordenar por ella evita el 42703 y el reintento sin orden.
  const {data}=await fetchAllRows(()=>sb.from('sueldos_internos').select('*').eq('obra_id',OBRA.id),'trabajador_id',undefined,{desempate:false});
  if(data)SUELDOSINT=data;
  closeModal2(); openDetail(id);
  toast('Control interno salarial guardado.','ok');
}
/* Lo que la persona no tocó toma el valor de ahora; lo que escribió se queda para que decida. */
function siPonerActual(st,hoy){
  const ahora={'si-imss':hoy?.sueldo_imss??'','si-real':hoy?.sueldo_real??'','si-notas':hoy?.notas??''};
  if(hoy)for(const k in ahora)if($(k).value===st.campos[k])$(k).value=st.campos[k]=String(ahora[k]);
  SUELDOSINT=(SUELDOSINT||[]).filter(x=>x.trabajador_id!==st.id).concat(hoy||[]);
}
async function siBorrar(id){
  const st=window._SI;if(st?.id!==id||!confirm('¿Quitar el control interno salarial de este trabajador?'))return;
  const {data,error}=await sb.from('sueldos_internos').delete().eq('trabajador_id',id).eq('updated_at',st.version).select('trabajador_id');
  if(error&&!sinRespuesta(error)){toast(textoNoGuardado(error,'No se pudo quitar: '),'err');return;}
  if(error||!data?.length){
    const q=await sb.from('sueldos_internos').select('*').eq('trabajador_id',id).maybeSingle();
    if(q.error){toast(avisoDudoso('el cambio'),'err');return;}
    if(q.data){
      const otro=!mismoValor(q.data.updated_at,st.version);if(otro){st.version=q.data.updated_at;siPonerActual(st,q.data);}
      toast(otro?`No se quitó: otra persona lo cambió mientras lo tenías abierto (registrado $${money(q.data.sueldo_imss)}, real $${money(q.data.sueldo_real)}). Revísalo antes de quitarlo.`:'No se quitó. Actualiza la pantalla y vuelve a intentarlo.','err');return;
    }
  }
  SUELDOSINT=(SUELDOSINT||[]).filter(x=>x.trabajador_id!==id);
  closeModal2(); openDetail(id);
  toast('Registro quitado.','ok');
}
/* ---------- DIFERENCIALES DE PROYECCIÓN (2026-08-27) ------------------
   Monto extra por trabajador para UNA semana. Opcional: si nadie captura
   nada, la proyección sale exactamente como antes. No toca el sueldo del
   tabulador ni el cálculo de impuestos — solo se suma al presentar. */
/* DIFERENCIAL SUGERIDO (2026-09-02) ------------------------------------
   Sale del control interno salarial: sueldo real − sueldo registrado ante
   el IMSS. Es lo que de hecho se le completa por fuera, así que sirve
   como valor de arranque para no capturarlo a mano uno por uno.

   DOS CUIDADOS:
   · LA UNIDAD. La proyección usa el sueldo completo del periodo DEL
     TRABAJADOR. El diferencial debe conservar la misma unidad: semanal
     para un semanal y quincenal para un quincenal. La semana es una clave
     de selección; no convierte la quincena en siete días.
   · LA PRIVACIDAD. sueldos_internos solo le llega a un VIP (lo decide la
     RLS de la base, no la app). A quien no lo es, SUELDOSINT viene vacío
     y esto devuelve null: el modal se comporta igual que antes y la cifra
     no se asoma por ningún lado.
   La misma fórmula está en diferencial_sugerido() del Script 64, para que
   la app y la base no den números distintos. */
function difSugerido(w,sem){
  if(!w||!esVip())return null;
  const S=sem?'S'+String(sem).replace(/\D/g,''):null;
  return difDelControl(w,sueldoInternoDe(w.id),S&&periodoPago(w)!=='QUINCENAL'?calendarioConParametros(w,S)||{fecha_pago:calendarioNominaDe(w,S).fecha_pago}:null);
}
/* La cuenta, con los días y la fecha de pago que se le indiquen (sin calendario: los sueldos del control interno tal cual).
   Periodo con parámetros propios: el sueldo real por sus días menos lo que se paga por nómina en esos mismos días.
   En una semana normal, lo que se paga por nómina es el neto con los valores de su fecha de pago: el total sigue siendo el sueldo real. */
function difDelControl(w,si,c){
  if(!si||si.sueldo_real==null||si.sueldo_imss==null)return null;
  const imss={...w,sal_semanal:si.sueldo_imss},real=Number(si.sueldo_real)*(c?.parametros?c.dias/7:1);
  const dif=real-(c?sueldoPeriodoSemanal(imss,c):Number(si.sueldo_imss));
  if(!(dif>0))return null;                       // sin diferencia, nada que sugerir
  return Math.round(dif*100)/100;
}
/* Diferencial guardado con otros días (2026-12-30): se guardó cuando esa persona llevaba otros días y después cambiaron en Parámetros de
   nómina. Se reconoce porque su importe es, al centavo, el que da el control interno con los días de su centro, con una semana normal o
   con otro corte de las mismas dos semanas. Devuelve el que corresponde a los de hoy; null si está bien o no sale de esa cuenta. Sólo
   avisa: alguien pudo escribir a mano ese mismo importe, así que nada lo cambia sin que lo pidan. */
function difDesfasado(w,sem){
  const ya=w?.id?difDe(w.id,sem):0;if(!(ya>0)||periodoPago(w)==='QUINCENAL')return null;
  const hoy=difSugerido(w,sem),igual=(a,b)=>Math.abs((a||0)-b)<.005;if(!hoy||igual(hoy,ya))return null;
  const S='S'+String(sem).replace(/\D/g,''),c=calendarioNominaDe(w,S),si=sueldoInternoDe(w.id),es=x=>x&&igual(difDelControl(w,si,x),ya);
  const lunes=[...new Set([c.desde,c.hasta].map(f=>retSumarDias(f,-((retFecha(f).getUTCDay()+6)%7))))];
  if([calendarioConParametros({...w,id:null},S),{fecha_pago:c.fecha_pago},...lunes.map(l=>({fecha_pago:retSumarDias(l,4)}))].some(es))return hoy;
  const corte=(desde,dias,fecha_pago)=>calendarioNominaSemanal(desde,retSumarDias(desde,dias-1),{fecha_pago,parametros:{dias_pago:dias,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO'}});
  // La semana pudo ser la primera de las dos (empieza en lunes) o la segunda (termina en domingo).
  for(const l of lunes)for(let n=1;n<=13;n++)
    if(es(corte(l,n,retSumarDias(l,2)))||es(corte(l,n,retSumarDias(l,4)))||es(corte(retSumarDias(l,7-n),n,retSumarDias(l,4))))return hoy;
  return null;
}
/* Antes de un archivo o una fotografía que ya no pasa por la vista de la proyección. `xs`: persona y semana de su nómina. */
function difConfirmaDias(xs,accion){
  const mal=xs.map(({w,sem})=>({w,ya:difDe(w.id,sem),m:difDesfasado(w,sem)})).filter(x=>x.m),suma=k=>'$'+money(redondearCentavos(mal.reduce((s,x)=>s+x[k],0)));
  return !mal.length||confirm(`${mal.length===1?'1 diferencial se guardó':mal.length+' diferenciales se guardaron'} con otros días de pago: ${mal.slice(0,12).map(x=>'#'+(x.w.no_trab??'—')).join(', ')}${mal.length>12?` y ${mal.length-12} más`:''}.\n\nSuma${mal.length===1?'':'n'} ${suma('ya')} y por los días de hoy ${mal.length===1?'es':'son'} ${suma('m')}.\n\n¿${accion} así? Cancela para corregirlo${mal.length===1?'':'s'} en Proyección de nómina › Diferenciales.`);
}
function openDiferenciales(){
  const sem=normSem($('py-sem')?pySemanaSel('py'):semObra())||String(semObra());
  const d1=$('py-d1')?$('py-d1').value:'', d2=$('py-d2')?$('py-d2').value:'';
  const per=$('py-periodo')?$('py-periodo').value:'TODOS';
  const {act}=pyCandidatos(d1,d2,per);
  // Las bajas no se capturan: su pago es el finiquito y un diferencial suyo se guardaba sin pagarse nunca.
  const gente=act.sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9));
  if(!gente.length){toast('No hay trabajadores en esa semana.','err');return;}
  /* `tocado` guarda a quién le movió el usuario el campo. Lo capturado a
     mano SIEMPRE gana sobre lo sugerido — incluso si lo dejó vacío. */
  window._DF={sem,obra:OBRA.id,gente,tocado:{},calculado:{},inicial:Object.fromEntries(gente.map(w=>[w.id,difDe(w.id,sem)]))};
  const nSug=gente.filter(w=>!difDe(w.id,sem)&&difSugerido(w,sem)).length,otros=gente.map(w=>({w,m:difDesfasado(w,sem)})).filter(x=>x.m),hay=gente.some(w=>difSugerido(w,sem));
  const pesosDe=f=>'$'+money(redondearCentavos(otros.reduce((s,x)=>s+f(x),0))),recalcular='<button class="btn" style="padding:2px 10px;font-size:11px;margin-left:8px" onclick="dfRecalcular()">↻ Volver a calcular todos</button>';
  modal2(`
    <div class="m-head"><h2>➕ Diferenciales · Semana ${esc(sem)}</h2><button class="x" onclick="closeModal2()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);font-size:12.5px;margin-bottom:10px">Monto <b>extra</b> que se le suma a un trabajador <b>solo en esta semana</b>. Déjalo vacío o en cero para quitarlo. No modifica su sueldo del tabulador ni el cálculo de impuestos: únicamente se suma al monto de la proyección.</p>
      ${nSug?`<div class="fhint" style="background:var(--blue-bg);border-radius:8px;padding:8px 12px;margin-bottom:10px;color:var(--txt)">
        🔒 <b>${nSug} se llenaron solos</b> con la diferencia del control interno (sueldo real − sueldo IMSS). Están marcados con <b style="color:var(--accent)">auto</b>. Puedes corregir o borrar cualquiera: lo que escribas manda.${recalcular}
      </div>`:''}
      ${otros.length?`<div class="fhint" data-df-desfasados role="alert" style="border:1px solid var(--amber);border-radius:8px;padding:8px 12px;margin-bottom:10px;color:var(--txt)">
        <b>${otros.length===1?'1 diferencial se guardó':otros.length+' diferenciales se guardaron'} con otros días de pago</b> (${pesosDe(x=>difDe(x.w.id,sem))}): ${esc(otros.slice(0,12).map(x=>'#'+(x.w.no_trab??'—')).join(', '))}${otros.length>12?` y ${otros.length-12} más`:''}. Por los días de hoy ${otros.length===1?'le toca':'les tocan'} ${pesosDe(x=>x.m)}.
        <button class="btn" style="padding:2px 10px;font-size:11px" onclick="dfUsarDias()">Poner ${otros.length===1?'el importe':'los importes'} de hoy</button> <span id="df-dias">Si ${otros.length===1?'lo pusiste':'alguno lo pusiste'} así a mano, déjalo.</span>
      </div>`:''}
      ${hay&&!nSug?`<div class="fhint" data-df-recalcular style="margin-bottom:10px">Del control interno (sueldo real − sueldo IMSS), con los días de esta semana:${recalcular}</div>`:''}
      <div id="df-choque" role="alert"></div>
      <input id="df-q" placeholder="Buscar por nombre o número..." oninput="dfPinta()" autocomplete="off" style="margin-bottom:10px">
      <div id="df-out" style="max-height:46vh;overflow:auto"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal2()">Cancelar</button>
      <span id="df-res" style="margin-right:auto;font-size:12px;color:var(--mut);align-self:center"></span>
      <button class="btn dark" id="df-btn" onclick="unaVez(this,dfGuardar)">Guardar diferenciales</button>
    </div>`,'md');
  dfPinta();
}
/* Qué valor le toca al campo de un trabajador, por orden de prioridad:
     1) lo que el usuario haya tecleado (aunque lo haya dejado vacío)
     2) lo que pidió volver a calcular con un botón
     3) lo que ya estaba guardado en la base para esa semana
     4) el sugerido por el control interno
     5) vacío */
function dfValor(w){
  const st=window._DF;
  const e=$('df-m-'+w.id);
  if(e)return e.value;                                  // se está repintando: se conserva
  if(st.tocado[w.id]!==undefined)return st.tocado[w.id];
  if(st.calculado?.[w.id]!==undefined)return st.calculado[w.id];
  const ya=difDe(w.id,st.sem);
  if(ya)return String(ya);
  const sug=difSugerido(w,st.sem);
  return sug?String(sug):'';
}
function dfMarcaTocado(id){
  const st=window._DF; if(!st)return;
  const e=$('df-m-'+id);
  st.tocado[id]=e?e.value:'';
  const tag=$('df-a-'+id); if(tag)tag.style.display='none';   // ya no es automático
  dfResumen();
}
/* Vuelve a poner el sugerido en TODOS, incluso donde el usuario ya había
   escrito. Es explícito: solo pasa si le dan al botón. Se recuerda en la
   ventana: buscar a alguien no lo pierde, ni en quien no está a la vista. */
function dfPonerSugerido(gente){
  const st=window._DF;let n=0;
  gente.forEach(w=>{
    const sug=difSugerido(w,st.sem); if(!sug)return;
    delete st.tocado[w.id]; (st.calculado||={})[w.id]=String(sug);
    const e=$('df-m-'+w.id); if(e)e.value=String(sug);
    n++;
  });
  dfPinta();
  return n;
}
/* Sólo los que se guardaron con otros días de pago. */
function dfUsarDias(){
  const st=window._DF; if(!st)return;
  dfPonerSugerido(st.gente.filter(w=>st.tocado[w.id]===undefined&&difDesfasado(w,st.sem)));
  if($('df-dias'))$('df-dias').innerHTML='<b>Listo. Falta darle a «Guardar diferenciales».</b>';
}
function dfRecalcular(){
  const st=window._DF; if(!st)return;
  const n=dfPonerSugerido(st.gente);
  toast(n?`${n} diferencial(es) recalculados desde el control interno.`:'No hay control interno capturado para calcular.',n?'ok':'err');
}
function dfPinta(){
  const st=window._DF; if(!st)return;
  const q=String(($('df-q')&&$('df-q').value)||'').toUpperCase().trim();
  const vis=st.gente.filter(w=>!q||fullName(w).toUpperCase().includes(q)||String(w.no_trab||'').includes(q));
  const cur={}; st.gente.forEach(w=>{const e=$('df-m-'+w.id); if(e)cur[w.id]=e.value;});
  const valor=w=>cur[w.id]!==undefined?cur[w.id]:dfValor(w);
  $('df-out').innerHTML = vis.length
    ? `<div class="imp-row head" style="grid-template-columns:52px 1.7fr 1fr 1fr"><span>No.</span><span>Trabajador</span><span>Sueldo del periodo</span><span>Diferencial</span></div>`+
      vis.map(w=>{
        const v=valor(w), sug=difSugerido(w,st.sem);
        // "auto" solo si el valor que se muestra ES el sugerido y nadie lo tocó
        const ya=difDe(w.id,st.sem),esAuto=!!sug&&(!ya||Math.abs(ya-sug)>=.005)&&st.tocado[w.id]===undefined&&String(v)===String(sug);
        return `<div class="imp-row" style="grid-template-columns:52px 1.7fr 1fr 1fr">
        <span>${w.no_trab??'—'}</span>
        <span><b>${esc(fullName(w))}</b>${w.estatus==='BAJA'?' <span class="badge BAJA" style="font-size:9.5px">BAJA</span>':''}</span>
        <span>$${money(periodoPago(w)==='QUINCENAL'?w.sal_semanal||0:sueldoDelPeriodo(w,'S'+st.sem))}</span>
        <span style="display:flex;align-items:center;gap:6px">
          <input type="number" step="0.01" min="0" id="df-m-${w.id}" value="${esc(String(v))}"
              placeholder="0.00" oninput="dfMarcaTocado('${w.id}')" style="padding:4px 8px;font-size:12.5px">
          <span id="df-a-${w.id}" title="Calculado del control interno: sueldo real − sueldo IMSS del mismo periodo de pago"
            style="display:${esAuto?'inline':'none'};font-size:10px;font-weight:700;color:var(--accent)">auto</span>
        </span>
      </div>`;}).join('')
    : '<div class="empty">Nadie coincide con esa búsqueda.</div>';
  dfResumen();
}
function dfResumen(){
  const st=window._DF; if(!st||!$('df-res'))return;
  let n=0,t=0,auto=0;
  st.gente.forEach(w=>{
    const e=$('df-m-'+w.id);
    const m=e?Number(e.value)||0:Number(dfValor(w))||0;
    if(m>0){n++;t+=m;}
    const tag=$('df-a-'+w.id);
    if(tag&&tag.style.display!=='none')auto++;
  });
  $('df-res').textContent=n?`${n} con diferencial · suman $${money(t)}${auto?` · ${auto} automático(s)`:''}`
                           :'Sin diferenciales capturados';
}
/* Guarda sólo lo que cambió esta persona y los sugeridos que se llenaron solos. Antes se reenviaba a toda la lista como
   estaba al abrir la ventana y se regresaba a su valor viejo lo que otra persona acababa de corregir. */
async function dfGuardar(){
  const st=window._DF; if(!st)return;
  const redondo=v=>Math.round((Number(v)||0)*100)/100,cambios=[];
  for(const w of st.gente){
    const m=redondo(dfValor(w)),antes=redondo(st.inicial[w.id]);
    if(m<0){toast(`#${w.no_trab??'—'} ${fullName(w)}: el diferencial no puede ser negativo.`,'err');return;}
    if(m!==antes)cambios.push({w,m,antes});
  }
  if(!cambios.length){closeModal2();toast('No había cambios por guardar.','ok');return;}
  // Un dígito de más se paga: se pregunta una sola vez por los que superan el sueldo del periodo y no salen del control interno.
  const altos=cambios.filter(({w,m})=>Number(w.sal_semanal)>0&&m>Number(w.sal_semanal)&&m!==difSugerido(w,st.sem));
  if(altos.length&&!confirm(`Este diferencial es mayor que el sueldo del periodo:\n${altos.slice(0,8).map(({w,m})=>`#${w.no_trab??'—'} ${fullName(w)}: $${money(m)} (su sueldo es $${money(w.sal_semanal)})`).join('\n')}${altos.length>8?`\n…y ${altos.length-8} más`:''}\n\nRevisa que no sobren dígitos. ¿Guardar así?`))return;
  const semana=Number(st.sem),choques=[],fallas=[];let guardados=0,quitados=0;
  try{
    // Se relee justo antes de guardar: si otra persona ya movió ese renglón, no se pisa y se muestran ambos importes.
    const {data:ahora,error}=await sb.from('diferenciales').select('trabajador_id,monto,activo,creado_por').eq('semana',semana).in('trabajador_id',cambios.map(c=>c.w.id));
    if(error||!Array.isArray(ahora))throw Error('No se pudo comprobar si alguien más los cambió. '+(error?.message||''));
    const actual=new Map(ahora.filter(d=>d.activo!==false).map(d=>[d.trabajador_id,redondo(d.monto)]));
    const alta=[],baja=[];
    for(const c of cambios){
      const hay=actual.get(c.w.id)||0;
      if(hay===c.m){st.inicial[c.w.id]=hay;continue;}
      if(hay!==c.antes){choques.push({...c,hay});continue;}
      if(c.m>0)alta.push(c);else baja.push(c);
    }
    if(alta.length){
      const {error:e}=await sb.from('diferenciales').upsert(alta.map(c=>({obra_id:st.obra,trabajador_id:c.w.id,semana,monto:c.m,activo:true,creado_por:USER.email,updated_at:new Date().toISOString()})),{onConflict:'trabajador_id,semana'});
      if(e)fallas.push(sinRespuesta(e)?`Se cortó la conexión y no sabemos si ${alta.length} importe(s) quedaron guardados. Vuelve a guardar: no se repiten.`:`No se guardó ninguno de los ${alta.length} importe(s) nuevos o corregidos: ${textoError(e)}`);
      else{guardados=alta.length;alta.forEach(c=>{st.inicial[c.w.id]=c.m;});}
    }
    for(const c of baja){
      const {data,error:e}=await sb.from('diferenciales').delete().eq('semana',semana).eq('trabajador_id',c.w.id).eq('monto',c.antes).select('trabajador_id');
      if(sinRespuesta(e))fallas.push(`#${c.w.no_trab??'—'} ${fullName(c.w)}: se cortó la conexión y no sabemos si se quitó su diferencial. Vuelve a guardar para confirmarlo.`);
      else if(e||!data?.length)fallas.push(`#${c.w.no_trab??'—'} ${fullName(c.w)}: no se quitó su diferencial${e?' ('+textoError(e)+')':'; otra persona lo cambió o no tienes permiso'}.`);
      else{quitados++;st.inicial[c.w.id]=0;}
    }
    const r=await fetchAllRows(()=>sb.from('diferenciales').select('*').eq('obra_id',st.obra).eq('activo',true));
    if(r.error||!Array.isArray(r.data))throw Error('Se guardó, pero no se pudo volver a leer la lista. Actualiza antes de exportar.');
    if(OBRA?.id===st.obra)DIFS=r.data;
  }catch(e){fallas.push(textoError(e));}
  try{ if(typeof pyPreview==='function'&&$('py-prev'))pyPreview(); }catch(e){}
  const hecho=`Diferenciales de la semana ${st.sem}: ${guardados} guardado(s)${quitados?`, ${quitados} quitado(s)`:''}.`;
  if(!choques.length&&!fallas.length){closeModal2();toast(hecho,'ok');return;}
  st.choques=Object.fromEntries(choques.map(c=>[c.w.id,c]));
  if($('df-choque'))$('df-choque').innerHTML=`<div class="fhint" style="border:1px solid var(--red);border-radius:8px;padding:10px 12px;margin-bottom:10px;color:var(--txt)"><b style="color:var(--red)">${esc(hecho)} Quedaron pendientes:</b>${choques.map(c=>`<div style="margin-top:6px">#${esc(c.w.no_trab??'—')} ${esc(fullName(c.w))}: otra persona lo cambió mientras esta ventana estaba abierta. Antes $${money(c.antes)}, ahora $${money(c.hay)}, tú escribiste $${money(c.m)}. <button type="button" class="btn" style="padding:3px 9px" onclick="unaVez($('df-btn'),()=>dfResolver(${argJs(c.w.id)},false))">Dejar $${money(c.hay)}</button> <button type="button" class="btn" style="padding:3px 9px" onclick="unaVez($('df-btn'),()=>dfResolver(${argJs(c.w.id)},true))">Usar $${money(c.m)}</button></div>`).join('')}${fallas.map(f=>`<div style="margin-top:6px">${esc(f)}</div>`).join('')}</div>`;
  toast('Hay diferenciales sin guardar; revisa el aviso.','err');
}
/* Elige cuál de los dos importes queda; el propio se guarda de inmediato contra el valor que ya se vio. */
async function dfResolver(id,usarMio){
  const st=window._DF,c=st?.choques?.[id];if(!c)return;
  st.inicial[id]=c.hay;st.tocado[id]=String(usarMio?c.m:c.hay);delete st.choques[id];
  const e=$('df-m-'+id);if(e)e.value=st.tocado[id];
  if($('df-choque')&&!Object.keys(st.choques).length)$('df-choque').innerHTML='';
  if(usarMio)await dfGuardar();else dfPinta();
}
async function exportProyeccion(eleccion){
  if(window._PROY_EXPORTANDO)return;
  window._PROY_EXPORTANDO=true;
  let semN,rot;try{semN=pySemanaSel('py');rot=pyRotuloSel('py');}catch(e){window._PROY_EXPORTANDO=false;toast(e.message,'err');return;}
  const sem='S'+semN,d1=$('py-d1').value,d2=$('py-d2').value,periodo=$('py-periodo').value;
  const destino=eleccion==='AMBAS'?'AMBAS':$('py-destino')?.value||'DISPERSION',obra=OBRA;
  for(const id of ['py-btn','py-ambas'])if($(id))$(id).disabled=true;
  try{
    if(!d1||!d2||d1>d2)throw Error('Revisa las fechas de la proyección.');
    if(!await pyDatosFrescos())return;
    if(OBRA.id!==obra.id)throw Error('Cambió la obra. Abre nuevamente la proyección.');
    let {act,fins}=pyCandidatos(d1,d2,periodo);
    if(periodo==='TODOS')act=proyQuincenasDeLaSemana(act,sem,d1,d2).act;
    const versiones=window.PLATINUM_FLOWS?await window.PLATINUM_FLOWS.obtenerVersiones([obra.id],sem):null;
    if(versiones)({act,fins}=window.PLATINUM_FLOWS.filtrarAbiertos(act,fins,versiones));
    const fuentes={DESC,DIFS,FINTRANS};
    const audits=await proyLeerFiniquitos(fins);
    if(OBRA.id!==obra.id)throw Error('Cambió la obra. Abre nuevamente la proyección.');
    const actual={DESC,DIFS,FINTRANS};let m;
    try{DESC=fuentes.DESC;DIFS=fuentes.DIFS;FINTRANS=fuentes.FINTRANS;m=proyModelo(act,fins,sem,audits);}
    finally{DESC=actual.DESC;DIFS=actual.DIFS;FINTRANS=actual.FINTRANS;}
    proyExigirIngresos(m);
    m=await isrAplicarAjustes(m,{guardar:true});
    m=jornadaAplicarModelo(aguinaldoAplicarModelo(m,globalThis._PY_AGUINALDOS),globalThis._PY_JORNADAS);
    if(window.__PLATINUM_REQUIERE_FLUJO&&!window.PLATINUM_FLOWS)throw Error('El módulo de coordinación no cargó. Recarga la plataforma.');
    if(window.PLATINUM_FLOWS)m=await window.PLATINUM_FLOWS.versionarModelo(m,{obras:[obra.id],sem,periodo,desde:d1,hasta:d2,versiones});
    aguinaldoExigirCompleto(m,globalThis._PY_AGUINALDOS,{periodo});jornadaExigirCompleto(m,globalThis._PY_JORNADAS,{periodo});
    if(!m.filas.length)throw Error('No hay trabajadores en el periodo seleccionado.');
    if(window.PLATINUM_PERIODOS?.estricto(obra))m.rotulo=rot.replace(/ QUINCENAL$/,'');
    const codigo=empresaDeObra(obra);
    const emp=CFGEMP['empresa_'+codigo]||{razon:EMPRESAS[codigo].nombre,rfc:''};
    const destinos=destino==='AMBAS'?['CONTRATISTA','DISPERSION']:[destino];
    const propias=proyFechasPropias(m.filas,d1,d2);
    const meta={codigo,colB:'CONTRATISTA',
      titulo:`PROYECCIÓN DE NÓMINA · ${rot.replace(/ QUINCENAL$/,'')} · ${rangoTexto(...propias.rango)}${periodo==='QUINCENAL'?' (QUINCENAL)':''}`,
      sub:`${emp.razon||''}${emp.rfc?' · RFC: '+emp.rfc:''} · ${obra.nombre}${propias.nota}`,
      pie:`${rot.replace(/ QUINCENAL$/,'').replace(/^SEMANA/,'Semana')} · ${propias.rango.map(fmtD).join(' – ')} · ${new Date().toLocaleDateString('es-MX')}`};
    // Centros con varios SIROC: un libro por nómina seleccionada (SIROC o global) y por destino.
    const sels=typeof pySirocsSeleccion==='function'?pySirocsSeleccion():['GLOBAL'],conSiroc=typeof sirocsObra==='function'&&sirocsObra(obra).length>0;
    if(!sels.length)throw Error('Selecciona qué nómina generar: un SIROC, la global o varias.');
    const libros=[];
    for(const sel of sels){
      const sm=proySubmodelo(m,sel),info=proySirocInfo(sel,obra);
      if(!sm.filas.length)throw Error(`No hay trabajadores de ${info?info.nombre:'la global'} en el periodo seleccionado.`);
      const metaS=info?{...meta,titulo:meta.titulo+' · '+info.nombre,sub:meta.sub+' · '+info.nombre+(info.registro?' · SIROC '+info.registro:'')}
        :conSiroc?{...meta,sub:meta.sub+' · GLOBAL (todos los SIROC)'}:meta;
      for(const d of destinos)libros.push({destino:d,wb:proyLibro(sm,d,metaS),sufijo:info?'_'+info.clave:conSiroc?'_GLOBAL':''});
    }
    await registrarBitacoraNomina(proyAuditoria(m,destinos),{silencioso:false});
    const archivoRot=rot.replace(/ QUINCENAL$/,'').replace(/\s+/g,'');
    for(const x of libros)await dl(x.wb,`PROYECCION_${x.destino}_${codigo}${x.sufijo}_${archivoRot}${periodo==='QUINCENAL'?'_QUINCENAL':''}.xlsx`);
    closeModal();toast(`${libros.length} archivo(s) de ${rot.replace(/ QUINCENAL$/,'')} generado(s), con detalle de retenciones.`,'ok');
  }catch(e){toast('No se generó la proyección: '+e.message,'err');}
  finally{window._PROY_EXPORTANDO=false;if($('py-prev')&&globalThis._PY_FRESCOS!==false)pyPreview();}
}
/* Los días y la fecha de pago de cada nómina salen del calendario de cada centro: se leen antes de calcular varios centros. */
async function calendariosDeCentros(ids){
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null;
  if(P?.cargar)await Promise.all([...new Set(ids)].map(id=>P.cargar(id,null,true)));
}
/* Fechas del título y nota de quienes llevan días propios: si todos llevan los mismos, el título dice los suyos. */
function proyFechasPropias(filas,d1,d2){
  const m=new Map();let centro=0;
  for(const f of filas){const p=f.periodo_propio;if(!p){if(!f.fin)centro++;continue;}const k=p.desde+'|'+p.hasta;if(!m.has(k))m.set(k,{...p,n:0});m.get(k).n++;}
  const xs=[...m.values()].sort((a,b)=>b.n-a.n);
  if(xs.length===1&&!centro)return {rango:[xs[0].desde,xs[0].hasta],nota:''};
  return {rango:[d1,d2],nota:xs.map(p=>` · ${p.n} persona${p.n===1?'':'s'} con ${p.dias} días, del ${fmtD(p.desde)} al ${fmtD(p.hasta)}`).join('')};
}
/* Un libro no mezcla nóminas de distintos días: si algún centro tiene parámetros para esas fechas, todos deben tener las mismas. */
function pcExigirMismasFechas(personal,desde,hasta){
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null;if(!P?.resolver)return;
  // Quien tiene días propios entra con los suyos: basta con que se haya elegido su nómina, por sus fechas o por las de su centro.
  const propias=personal.filter(w=>periodoPropioDe(w,pcSemanaTrabajador(w,null,desde))),ids=personal.filter(w=>!propias.includes(w)).map(w=>w.obra_id);
  for(const w of propias){
    const q=periodoPropioDe(w,pcSemanaTrabajador(w,null,desde)),c=P.resolver(w.obra_id,{fecha:desde,periodicidad:'SEMANAL'});
    const suyas=q.desde===desde&&q.hasta===hasta,centro=c?c.desde===desde&&c.hasta===hasta:retSumarDias(desde,6)===hasta;
    if(!suyas&&!centro)throw Error(`La nómina de #${w.no_trab} ${fullName(w)} es del ${fmtD(q.desde)} al ${fmtD(q.hasta)} (Parámetros de nómina). Usa esas fechas o las de su centro.`);
  }
  const xs=[...new Set(ids)].map(id=>{const o=OBRAS.find(x=>x.id===id),p=P.resolver(id,{fecha:desde,periodicidad:'SEMANAL'});return {o,p};});
  const esp=xs.filter(x=>x.p?.parametros);
  if(!esp.length){const n=propias.length&&retSumarDias(desde,6)!==hasta?xs[0]:null;if(n)throw Error(`En ${n.o?.nombre||'un centro'} hay personas con la semana completa. Elige del ${fmtD(desde)} al ${fmtD(retSumarDias(desde,6))} o genera aparte a quienes tienen otros días.`);return;}
  const mal=esp.find(x=>x.p.desde!==desde||x.p.hasta!==hasta);
  if(mal)throw Error(`En ${mal.o?.nombre||'un centro'} la nómina es del ${fmtD(mal.p.desde)} al ${fmtD(mal.p.hasta)} (Parámetros de nómina). Usa esas fechas.`);
  const sin=xs.find(x=>!x.p?.parametros);
  if(sin)throw Error(`${sin.o?.nombre||'Un centro'} no tiene parámetros de nómina para el ${fmtD(desde)} al ${fmtD(hasta)}. Regístralos o elige un solo centro.`);
}
/* Contratistas de una sola razón social, con filtro de obra opcional. */
async function pcDatosFrescos(codigo){
  const ids=obrasEmpresa(codigo).map(o=>o.id);
  if(!ids.length)throw Error('Esta empresa no tiene centros de trabajo disponibles.');
  await Promise.all([calendariosDeCentros(ids),valoresFiscalesFrescos()]);
  const rs=await Promise.all([
    fetchAllRows(()=>sb.from('trabajadores').select('*').in('obra_id',ids).eq('eliminado',false)),
    fetchAllRows(()=>sb.from('descuentos').select('*').in('obra_id',ids)),
    fetchAllRows(()=>sb.from('diferenciales').select('*').in('obra_id',ids).eq('activo',true)),
    fetchAllRows(()=>sb.from('control_altas_bajas_cortas').select('obra_id,trabajador_id,anio,semana,estado_servicio').in('obra_id',ids)),
    fetchAllRows(()=>sb.from('control_finiquitos_transferencia').select('*').in('obra_id',ids))
  ]);
  const error=rs.find(r=>r.error||!Array.isArray(r.data));if(error)throw Error('No se pudieron actualizar los datos: '+(error.error?.message||'respuesta incompleta'));
  if(codigo!==EMPRESA_ACTIVA)throw Error('Cambió la empresa. Abre nuevamente la proyección.');
  const historicos=await proyCargarHistoricos(rs[0].data||[]),aguinaldos=await aguinaldoLeerLineas(ids),jornadas=await jornadaLeerEventos(ids);
  if(codigo!==EMPRESA_ACTIVA)throw Error('Cambió la empresa. Abre nuevamente la proyección.');
  const ingresos=(rs[0].data||[]).some(w=>w.periodo_pago==='QUINCENAL')?await proyLeerIngresosParciales(ids):[];
  return {all:rs[0].data||[],desc:rs[1].data||[],difs:rs[2].data||[],altas:rs[3].data||[],fintrans:rs[4].data||[],historicos,aguinaldos,jornadas,ingresos};
}
/* Contratistas con gente en el centro elegido (o en toda la empresa) para esas fechas: la misma vigencia que usa el archivo,
   más las bajas del periodo por su finiquito. El catálogo no cuenta: quien no tiene personal ahí no genera nada. */
function pcConPresencia(all,oid,d1,d2){
  const esta=w=>{const [a,b]=rangoPropioDe(w,d1,d2);return asVigenteSemana(w,a,b)||(w.fecha_baja>=a&&w.fecha_baja<=b);};
  return [...new Set(all.filter(w=>(!oid||w.obra_id===oid)&&['ACTIVO','BAJA'].includes(w.estatus)&&String(w.contratista||'').trim()&&esta(w))
    .map(w=>String(w.contratista).trim()))].sort((a,b)=>a.localeCompare(b,'es'));
}
/* Contratistas que sólo están en una nómina ya autorizada de ese centro: su gente pudo cambiar después de centro o de contratista. */
function pcSellados(versiones,periodo){
  const filas=(versiones?.cierres||[]).filter(c=>['AUTORIZADO','TIMBRADO','PAGADO'].includes(c.estado)).flatMap(c=>c.snapshot?.modelo?.filas||[]);
  return [...new Set(filas.filter(f=>periodo==='TODOS'||f.fin||(f.w.periodo_pago||'SEMANAL')===periodo).map(f=>String(f.w.contratista||'').trim()).filter(Boolean))];
}
/* Pinta las casillas, siempre vacías al abrir o al cambiar de centro. Al mover las fechas se conserva lo ya marcado. Ningún botón
   de aquí dice «marcar»: CAPTURA lo tomaría por uno que guarda y preguntaría al cerrar. */
function pcContratistas(deCero=false){
  const caja=$('pc-cts');if(!caja)return;
  const marcados=window._PCSEL||(window._PCSEL=new Set());
  if(deCero===true)marcados.clear();
  else (window._PCCT||[]).forEach((c,i)=>{const x=$('pc-ct-'+i);if(x)x.checked?marcados.add(c):marcados.delete(c);});
  const d1=$('pc-d1').value,d2=$('pc-d2').value,oid=$('pc-obra').value,bien=d1&&d2&&d1<=d2;
  const mas=window._PCMAS?.clave===[oid,d1,d2].join('|')?window._PCMAS.cts:[];
  const cts=window._PCCT=bien?[...new Set([...pcConPresencia(window._PC||[],oid,d1,d2),...mas])].sort((a,b)=>a.localeCompare(b,'es')):[];
  const donde=oid?OBRAS.find(o=>o.id===oid)?.nombre||'este centro':'los centros de esta empresa';
  caja.innerHTML=!bien?'<p class="fhint" role="status">Revisa las fechas para ver a los contratistas.</p>'
    :!cts.length?`<p class="fhint" role="status">Ningún contratista tiene personal en ${esc(donde)} del ${fmtD(d1)} al ${fmtD(d2)}. Cambia el centro o las fechas.</p>`
    :`<p class="fhint">Con personal en ${esc(donde)} en estas fechas. Sólo se genera a quienes marques.${cts.length>1?' <button type="button" class="btn" onclick="pcMarcarTodos()">Seleccionar todos</button>':''}</p>`
      +cts.map((c,i)=>`<label style="display:inline-flex;gap:8px;align-items:center;min-width:220px;padding:5px 6px"><input type="checkbox" id="pc-ct-${i}"${marcados.has(c)?' checked':''} style="width:18px;height:18px;flex:none;margin:0"><span>${esc(c)}</span></label>`).join('');
}
function pcMarcarTodos(){(window._PCCT||[]).forEach((c,i)=>{const x=$('pc-ct-'+i);if(x)x.checked=true;});}
async function openProyContratista(){
  // Desde «Proyección de nómina» conserva la semana, las fechas y el tipo de periodo ya elegidos.
  let previo=null;if($('py-periodo')&&$('py-d1')?.value&&$('py-d2')?.value)try{previo={semana:Number(pySemanaSel('py')),d1:$('py-d1').value,d2:$('py-d2').value,periodo:$('py-periodo').value,destino:$('py-destino')?.value};}catch(e){}
  const [d1,d2]=previo?[previo.d1,previo.d2]:weekBounds(),codigo=EMPRESA_ACTIVA,semana=previo?.semana||isoWeek();
  try{
    const datos=await pcDatosFrescos(codigo);
    window._PCEMP=codigo;window._PC=datos.all;window._PCMAS=null;
    modal(`
      <div class="m-head"><h2>Proyección por contratista · ${esc(EMPRESAS[codigo].corto)}</h2><button class="x" onclick="closeModal()">×</button></div>
      <div class="m-body">
        <p class="fhint">Un libro por contratista y por destino seleccionado. Nunca mezcla razones sociales. Mandan las fechas: cada centro se calcula con su propio número de semana para esos días.</p>
        <div class="grid" style="grid-template-columns:1fr 1fr 1fr 1fr">
          ${window.PLATINUM_PERIODOS?window.PLATINUM_PERIODOS.campo('pc',{obra:OBRA,clave:previo?semana:null,fecha:previo?d1:null,valorNumero:semana,cb:'pcContratistas'}):`<div><label>No. de semana</label><input id="pc-sem" type="number" value="${semana}" oninput="semSincroniza('pc-sem','pc-d1','pc-d2',pcContratistas)"></div>`}
          <div><label>Del día</label><input id="pc-d1" type="date" value="${d1}" oninput="pcContratistas()"></div>
          <div><label>Al día</label><input id="pc-d2" type="date" value="${d2}" oninput="pcContratistas()"></div>
          <div><label>Periodo</label><select id="pc-periodo" onchange="periodoSincroniza('pc',pcContratistas)"><option value="SEMANAL">Solo semanales</option><option value="QUINCENAL">Solo quincenales</option><option value="TODOS">Todos</option></select></div>
        </div>
        <div style="margin-top:12px"><label>Centro de trabajo</label><select id="pc-obra" onchange="pcContratistas(true);if(window.PLATINUM_PERIODOS?.estricto(OBRAS.find(o=>o.id===(this.value||OBRA?.id))))window.PLATINUM_PERIODOS.montar('pc',{cb:'pcContratistas'}).catch(e=>toast(e.message,'err'))">
          <option value="">Todos los centros de esta empresa</option>
          ${obrasEmpresa(codigo).map(o=>`<option value="${o.id}" ${OBRA?.id===o.id?'selected':''}>${esc(o.nombre)}</option>`).join('')}
        </select></div>
        ${proySelector('pc-destino')}
        <div class="sect" style="margin-top:14px">Contratistas — selecciona los que necesites</div>
        <div id="pc-cts"></div>
      </div>
      <div class="m-foot">
        <button class="btn" onclick="closeModal()">Cancelar</button>
        <button class="btn dark" id="pc-btn" onclick="exportProyContratista()">Generar seleccionada</button>
        <button class="btn" id="pc-ambas" onclick="exportProyContratista('AMBAS')">Generar ambas</button>
      </div>`,'lg');
    if(previo){$('pc-periodo').value=previo.periodo;if(previo.destino)$('pc-destino').value=previo.destino;}
    // Un centro donde todos cobran por quincena abre en su quincena, no en una semana con 0 personas.
    const suyos=previo||!OBRA||window.PLATINUM_PERIODOS?.estricto(OBRA)?[]:datos.all.filter(w=>w.obra_id===OBRA.id&&w.estatus==='ACTIVO');
    if(suyos.length&&suyos.every(w=>w.periodo_pago==='QUINCENAL')){$('pc-periodo').value='QUINCENAL';periodoSincroniza('pc');}
    pcContratistas(true);
    if(window.PLATINUM_PERIODOS?.estricto(OBRA))window.PLATINUM_PERIODOS.montar('pc',{obra:OBRA,clave:previo?semana:null,fecha:previo?d1:null,cb:'pcContratistas'}).catch(e=>toast(e.message,'err'));
  }catch(e){toast(e.message,'err');}
}
/* «Por contratista» abarca varios centros y cada uno numera sus semanas desde su inicio. El periodo elegido se
   traduce a la semana del centro de cada trabajador semanal (isoWeekDe con la fecha inicial); quincenales y centros
   sin número resoluble conservan la clave elegida. */
function pcSemanaTrabajador(w,sem,desde){
  if(!/^\d{4}-\d\d-\d\d$/.test(String(desde||'')))return sem;
  const obra=(typeof OBRAS!=='undefined'&&Array.isArray(OBRAS)?OBRAS:[]).find(o=>o.id===w.obra_id);if(!obra)return sem;
  // Quincenales de un centro PLATINUM con nóminas quincenales documentadas: la nómina de su centro para esa fecha.
  if((w?.periodo_pago||'SEMANAL')==='QUINCENAL'){try{const q=typeof window!=='undefined'&&!window.PLATINUM_PERIODOS?.estricto(obra)&&window.PLATINUM_PERIODOS?.resolver(obra.id,{fecha:desde,periodicidad:'QUINCENAL'});return q?'S'+q.semana:sem;}catch(e){return sem;}}
  if((w?.periodo_pago||'SEMANAL')!=='SEMANAL')return sem;
  // Con días propios: la nómina que empieza ese día para esa persona; si no, la de su centro (de ahí se toman luego los suyos).
  const suya=w.id&&typeof window!=='undefined'?window.PLATINUM_PERIODOS?.personas?.(obra.id)?.find(x=>x.trabajador_id===w.id&&x.desde===desde):null;if(suya)return 'S'+suya.semana;
  try{const n=isoWeekDe(obra,new Date(desde+'T12:00'));return Number.isInteger(n)&&n>0?'S'+n:sem;}catch(e){return sem;}
}
/* Cierres sellados de cada centro con SU número de semana (o de quincena) para las fechas elegidas. Un cierre con el
   mismo número pero de otras fechas pertenece a otro periodo y no se toma. */
async function pcVersiones(obras,sem,desde,hasta,periodo,personal=[]){
  if(!window.PLATINUM_FLOWS)return null;
  const porClave=new Map();
  for(const o of obras)for(const per of ['SEMANAL','QUINCENAL']){
    if(periodo!=='TODOS'&&periodo!==per)continue;
    // La semana de quienes se exportan: con días propios, sus fechas pueden ser de otra nómina que las del centro.
    const suyas=new Set(personal.filter(w=>w.obra_id===o&&periodoPago(w)===per).map(w=>pcSemanaTrabajador(w,sem,desde)));
    for(const s of suyas.size?suyas:[pcSemanaTrabajador({obra_id:o,periodo_pago:per},sem,desde)]){if(!porClave.has(s))porClave.set(s,new Set());porClave.get(s).add(o);}
  }
  const cierres=new Map();
  for(const [s,ids] of porClave)for(const c of (await window.PLATINUM_FLOWS.obtenerVersiones([...ids],s))?.cierres||[]){
    const a=c.snapshot?.desde,b=c.snapshot?.hasta;
    if(a&&b&&desde&&hasta&&(b<desde||a>hasta))continue;
    cierres.set(c.id,c);
  }
  return {cierres:[...cierres.values()]};
}
/* Número de semana de cada centro incluido: el mismo periodo puede ser S39 en uno y S28 en otro. */
function pcSemanasCentros(filas,semDe){
  const m=new Map();
  for(const f of filas){const o=OBRAS.find(x=>x.id===f.w.obra_id);if(!o||(f.w.periodo_pago||'SEMANAL')==='QUINCENAL')continue;m.set(o.nombre,semDe(f.w));}
  return [...m].sort((a,b)=>a[0].localeCompare(b[0],'es'));
}
async function exportProyContratista(eleccion){
  if(window._PROY_EXPORTANDO)return;
  const cts=(window._PCCT||[]).filter((c,i)=>$('pc-ct-'+i)?.checked);
  if(!cts.length){const a=$('pc-d1').value,b=$('pc-d2').value;toast(!a||!b||a>b?'Revisa las fechas de la proyección.':'Selecciona al menos un contratista.','err');return;}
  const codigo=window._PCEMP;
  if(!codigo||codigo!==EMPRESA_ACTIVA){toast('Abre nuevamente la proyección de esta empresa.','err');return;}
  let semN,rot;try{const p=window.PLATINUM_PERIODOS?.seleccionado('pc');semN=p?String(p.semana):($('pc-sem').value||isoWeek());rot=p?window.PLATINUM_PERIODOS.rotulo(p):'SEMANA '+semN;}catch(e){toast(e.message,'err');return;}
  const sem='S'+semN,d1=$('pc-d1').value,d2=$('pc-d2').value,periodo=$('pc-periodo').value,oid=$('pc-obra').value;
  const destino=eleccion==='AMBAS'?'AMBAS':$('pc-destino').value;
  const destinos=destino==='AMBAS'?['CONTRATISTA','DISPERSION']:[destino];let previo=null;
  window._PROY_EXPORTANDO=true;for(const id of ['pc-btn','pc-ambas'])if($(id))$(id).disabled=true;
  try{
    if(!d1||!d2||d1>d2)throw Error('Revisa las fechas de la proyección.');
    const datos=await pcDatosFrescos(codigo),all=datos.all.filter(w=>!oid||w.obra_id===oid);
    // Control interno de todos los centros del archivo: sólo le llega a quien puede verlo. Sin él no se revisan los diferenciales.
    const internos=esVip()?await fetchAllRows(()=>sb.from('sueldos_internos').select('*').in('obra_id',oid?[oid]:obrasEmpresa(codigo).map(o=>o.id)),'trabajador_id',undefined,{desempate:false}).catch(()=>null):null;
    const candidatos=cts.map(ct=>{
      // «Sin servicio» se guarda con la semana del centro, también para quien lleva días propios.
      const inicioCentro=w=>{const s=pcSemanaTrabajador(w,sem,d1);return periodoPropioDe(w,s)?calendarioNominaDe({...w,id:null},s).desde:d1;};
      const personal=all.filter(w=>String(w.contratista||'').trim()===ct&&!asSinServicioSemana(inicioCentro(w),OBRAS.find(o=>o.id===w.obra_id),datos.altas).has(w.id));
      let act=personal.filter(w=>{const [a,b]=rangoPropioDe(w,d1,d2);return asVigenteSemana(w,a,b)&&(w.estatus==='ACTIVO'||(w.estatus==='BAJA'&&w.fecha_baja>b));});
      if(periodo!=='TODOS')act=act.filter(w=>(w.periodo_pago||'SEMANAL')===periodo&&(periodo!=='QUINCENAL'||!proyQuincenaDeOtroCiclo(w,{desde:d1,hasta:d2})));
      else act=act.filter(w=>proyQuincenasDeLaSemana([w],pcSemanaTrabajador(w,sem,d1),d1,d2).act.length>0);
      const fins=personal.flatMap(w=>proyFiniquitosSemana([w],...rangoPropioDe(w,d1,d2),datos.historicos));
      return {ct,act,fins,ids:new Set(personal.map(w=>w.id))};
    });
    if(!candidatos.length)throw Error('No hay personal para esos contratistas y fechas.');
    if(periodo!=='QUINCENAL')pcExigirMismasFechas(candidatos.flatMap(c=>c.act).filter(w=>periodoPago(w)==='SEMANAL'),d1,d2);
    const versiones=await pcVersiones(oid?[oid]:obrasEmpresa(codigo).map(o=>o.id),sem,d1,d2,periodo,candidatos.flatMap(c=>[...c.act,...c.fins]));
    // La lista se armó al abrir: si alguien más tiene nómina en este centro y no se ofreció, se agrega y se avisa antes de generar.
    const sellados=pcSellados(versiones,periodo),fuera=[...new Set([...pcConPresencia(datos.all,oid,d1,d2),...sellados])].filter(c=>!window._PCCT.includes(c));
    if(fuera.length){window._PC=datos.all;window._PCMAS={clave:[oid,d1,d2].join('|'),cts:sellados};pcContratistas();throw Error(`la lista no incluía a ${fuera.join(', ')}. ${fuera.length===1?'Ya aparece, sin marcar: márcalo si lo necesitas':'Ya aparecen, sin marcar: márcalos si los necesitas'} y vuelve a generar.`);}
    if(versiones)candidatos.forEach(c=>Object.assign(c,window.PLATINUM_FLOWS.filtrarAbiertos(c.act,c.fins,versiones)));
    const audits=await proyLeerFiniquitos(candidatos.flatMap(c=>c.fins));
    if(codigo!==EMPRESA_ACTIVA)throw Error('Cambió la empresa. Abre nuevamente la proyección.');
    previo={DESC,DIFS,FINTRANS,SUELDOSINT,INGRESOS:globalThis._PY_INGRESOS_PARCIALES};if(Array.isArray(internos?.data))SUELDOSINT=internos.data;DESC=datos.desc;DIFS=datos.difs;FINTRANS=datos.fintrans;globalThis._PY_INGRESOS_PARCIALES=datos.ingresos;
    const emp=CFGEMP['empresa_'+codigo]||{razon:EMPRESAS[codigo].nombre,rfc:''},libros=[],registros=[],otraFoto=[],sinGente=[];
    // Cada trabajador con la semana de SU centro para las fechas elegidas (diferenciales, incidencias y créditos).
    const semDe=w=>pcSemanaTrabajador(w,sem,d1);
    const modelos=candidatos.map(c=>({...c,modelo:proyModelo(c.act,c.fins,sem,audits,semDe)}));
    if(!difConfirmaDias(candidatos.flatMap(c=>c.act.map(w=>({w,sem:semDe(w)}))),'Generar los archivos'))return;
    DESC=previo.DESC;DIFS=previo.DIFS;SUELDOSINT=previo.SUELDOSINT;FINTRANS=previo.FINTRANS;globalThis._PY_INGRESOS_PARCIALES=previo.INGRESOS;previo=null;
    modelos.forEach(c=>proyExigirIngresos(c.modelo));
    // Primero validar y construir TODOS; un desglose incompleto no deja un lote parcial.
    for(const c of modelos){
      let m=c.modelo;
      m=await isrAplicarAjustes(m,{guardar:true});
      m=jornadaAplicarModelo(aguinaldoAplicarModelo(m,datos.aguinaldos),datos.jornadas);
      if(window.__PLATINUM_REQUIERE_FLUJO&&!window.PLATINUM_FLOWS)throw Error('El módulo de coordinación no cargó. Recarga la plataforma.');
      if(window.PLATINUM_FLOWS)m=await window.PLATINUM_FLOWS.versionarModelo(m,{obras:oid?[oid]:obrasEmpresa(codigo).map(o=>o.id),sem,periodo,contratista:c.ct,desde:d1,hasta:d2,versiones});
      aguinaldoExigirCompleto(m,datos.aguinaldos,{periodo,trabajadores:c.ids});jornadaExigirCompleto(m,datos.jornadas,{periodo,trabajadores:c.ids});
      if(!m.filas.length){sinGente.push(c.ct);continue;}
      // El libro se rotula con el número del centro cuando es uno solo; con numeraciones distintas mandan las fechas.
      const centros=rot.startsWith('NOI')?[]:pcSemanasCentros(m.filas,semDe),numeros=[...new Set(centros.map(x=>x[1]))];
      const rotulo=numeros.length>1?`DEL ${d1} AL ${d2}`:numeros.length===1?'SEMANA '+numeros[0].replace('S',''):rot;
      const detalle=numeros.length>1?' · '+centros.map(([n,s])=>`${n}: ${s}`).join(' · '):'';
      if(rot.startsWith('NOI'))m.rotulo=rot;else if(rotulo!==rot)m.rotulo=rotulo;
      const propias=proyFechasPropias(m.filas,d1,d2);
      const meta={codigo,colB:'OBRA',titulo:`PROYECCIÓN DE NÓMINA · ${c.ct} · ${numeros.length>1?'':rotulo+' · '}${rangoTexto(...propias.rango)}`,
        sub:`${emp.razon||''}${emp.rfc?' · RFC: '+emp.rfc:''} · ${oid?(OBRAS.find(o=>o.id===oid)?.nombre||''):'TODOS LOS CENTROS'} · ${c.ct}${detalle}${propias.nota}`,
        pie:`${numeros.length>1?'':rotulo.replace(/^SEMANA/,'Semana')+' · '}${propias.rango.map(fmtD).join(' – ')} · ${c.ct} · ${new Date().toLocaleDateString('es-MX')}`};
      for(const f of m.filas){const a=f.isr_compensacion;if(a?.con_datos_de_hoy!=null)otraFoto.push(`#${f.w.no_trab} ${fullName(f.w)}: $${money(a.importe)} en la fotografía, $${money(a.con_datos_de_hoy)} hoy`);}
      for(const d of destinos)libros.push({wb:proyLibro(m,d,meta),nombre:`PROYECCION_${d}_${codigo}_${c.ct.replace(/[^A-ZÑ0-9]+/gi,'_')}_${rotulo.replace(/\s+/g,'_').replace(/^SEMANA_/,'SEMANA').replace(/^NOI_/,'NOI')}${periodo==='QUINCENAL'?'_QUINCENAL':''}.xlsx`});
      registros.push(...proyAuditoria(m,destinos));
    }
    if(!libros.length)throw Error('No hay personal para esos contratistas y fechas.');
    if(otraFoto.length&&!confirm(`Con los datos de hoy cambia el saldo a favor de ISR que se compensa a:\n\n${otraFoto.slice(0,10).join('\n')}${otraFoto.length>10?`\n… y ${otraFoto.length-10} más`:''}\n\nEstos archivos llevan lo que trae la fotografía de la nómina. Para que lleven lo de hoy, prepárala otra vez en Conciliador General y genera los archivos después.\n\n¿Generarlos así?`))return;
    // Restaurar ANTES de las operaciones asíncronas de auditoría/descarga.
    await registrarBitacoraNomina(registros,{silencioso:false});
    for(const x of libros)await dl(x.wb,x.nombre);
    closeModal();toast(`${libros.length} archivo(s) generado(s) con detalle de retenciones.${sinGente.length?` Sin nadie que pagar en ese periodo: ${sinGente.join(', ')}.`:''}`,'ok');
  }catch(e){toast('No se generó la proyección: '+e.message,'err');}
  finally{if(previo){DESC=previo.DESC;DIFS=previo.DIFS;SUELDOSINT=previo.SUELDOSINT;FINTRANS=previo.FINTRANS;globalThis._PY_INGRESOS_PARCIALES=previo.INGRESOS;}window._PROY_EXPORTANDO=false;for(const id of ['pc-btn','pc-ambas'])if($(id))$(id).disabled=false;}
}
