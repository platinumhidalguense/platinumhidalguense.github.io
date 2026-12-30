/* ---------- VACACIONES Y PERMISOS ---------- */
/* Días LABORABLES de un periodo de vacaciones o permiso (art. 76 LFT: las vacaciones se otorgan en días laborables).
   No cuentan el descanso semanal (domingo por defecto, arts. 69 y 73) ni los días de descanso obligatorio del art. 74
   (1 ene, primer lunes de febrero, tercer lunes de marzo, 1 may, 16 sep, tercer lunes de noviembre, 25 dic, 1 oct de
   transmisión del Ejecutivo y jornadas electorales federales), tomados del calendario legal único de 94
   (PLATINUM_JORNADA.descansosObligatorios). Devuelve el conteo y cada día excluido con su fundamento. */
function detalleDiasVac(d1,d2,opciones){
  const o=opciones||{},ds=Number.isInteger(o.descanso_semanal)?o.descanso_semanal:0,J=window.PLATINUM_JORNADA;
  const valida=x=>/^\d{4}-\d\d-\d\d$/.test(x||''),a=new Date(d1+'T12:00:00Z'),b=new Date(d2+'T12:00:00Z');
  if(!valida(d1)||!valida(d2)||isNaN(a)||isNaN(b)||b<a)return {dias:0,excluidos:[],calendario:!!J};
  const oblig=new Map();
  if(J)for(let y=a.getUTCFullYear();y<=b.getUTCFullYear();y++)for(const x of J.descansosObligatorios(y,o.electorales))oblig.set(x.fecha,x);
  const DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'],excluidos=[];let dias=0;
  for(const d=new Date(a);d<=b;d.setUTCDate(d.getUTCDate()+1)){
   const f=d.toISOString().slice(0,10),dow=d.getUTCDay(),x=oblig.get(f);
   if(dow===ds){excluidos.push({fecha:f,motivo:'Descanso semanal ('+DIAS[dow]+')',fundamento:'Arts. 69 y 73 LFT'});continue;}
   if(x){excluidos.push({fecha:f,motivo:'Descanso obligatorio: '+x.motivo,fundamento:x.fundamento});continue;}
   dias++;
  }
  return {dias,excluidos,calendario:!!J};
}
function diasHabilesVac(d1,d2,opciones){return detalleDiasVac(d1,d2,opciones).dias;}
/* Vacaciones NO acumulativas: se toma el derecho del AÑO EN CURSO según la
   antigüedad (calculada por ANIVERSARIO exacto desde la fecha de alta, no por
   365.25 — así no falla en casos de frontera, que era la diferencia con las 3
   de JIRE). `aniv` = último aniversario (inicio del periodo vigente);
   `vigencia` = próximo aniversario (fecha límite para gozar esos días). */
function saldoVac(w){
  if(!iniAntig(w))return {anios:0,derecho:0,gozados:0,saldo:0,aniv:null,vigencia:null};
  const ini=new Date(iniAntig(w)+'T12:00'), hoy=new Date();
  let anios=hoy.getFullYear()-ini.getFullYear();
  if(hoy.getMonth()<ini.getMonth()||(hoy.getMonth()===ini.getMonth()&&hoy.getDate()<ini.getDate()))anios--;
  if(anios<0)anios=0;
  const derecho=anios<1?0:diasVacaciones(anios);
  const aniv=new Date(ini);aniv.setFullYear(ini.getFullYear()+anios);
  const anivISO=aniv.toISOString().slice(0,10);
  const vig=new Date(ini);vig.setFullYear(ini.getFullYear()+anios+1);
  const vigISO=vig.toISOString().slice(0,10);
  const tomadas=(desde,hasta)=>VAC.filter(v=>v.trabajador_id===w.id&&v.activo&&v.tipo==='VACACIONES'&&v.fecha_inicio>=desde&&v.fecha_inicio<hasta).reduce((s,v)=>s+(v.dias||0),0);
  // Lo tomado antes del aniversario por encima de lo ganado hasta entonces es anticipo de este año: también se descuenta, como en el finiquito.
  let ganadas=0;for(let k=1;k<anios;k++)ganadas+=diasVacaciones(k);
  // Lo que cae después del siguiente aniversario es del otro año de servicio: no resta del saldo de hoy (así lo cuenta también el finiquito).
  const gozados=tomadas(anivISO,vigISO)+(anios?Math.max(0,tomadas(iniAntig(w),anivISO)-ganadas):0);
  const pagados=finiquitoPrevio(w,anivISO).dias;
  return {anios,derecho,gozados,siguientes:tomadas(vigISO,'9999-12-31'),pagados,saldo:Math.round(Math.max(0,derecho-gozados-pagados)*100)/100,aniv:anivISO,vigencia:vigISO};
}
/* Días de vacaciones y de prima del periodo que empezó en `aniv` que ya pagó el finiquito de su ficha anterior
   (registro nuevo que conserva la antigüedad). */
function finiquitoPrevio(w,aniv){
  const filas=typeof leerPrestacionesTraslado==='function'&&leerPrestacionesTraslado.previo?.finiquitos.get(w.id)?.filas||[];
  const corre=k=>String(Number(String(aniv).slice(0,4))+k)+String(aniv).slice(4),antes=corre(-1),despues=corre(1),t={dias:0,prima:0,filas};
  for(const x of filas){
    if(!x.desglosado)continue;
    if(x.fecha_baja>=despues){t.prima+=Number(x.dias_anteriores)||0;continue;}// los de años anteriores que incluyó cubren primero el último que venció
    if(x.fecha_baja>=aniv){t.dias+=Number(x.dias_ganados)||0;t.prima+=Number(x.prima_ganada)||0;}
    else if(x.fecha_baja>=antes){t.dias+=Number(x.dias_proporcional)||0;t.prima+=Number(x.prima_proporcional)||0;}
  }
  return t;
}
/* Finiquitos de fichas anteriores de la misma antigüedad: qué pagaron, si no tienen desglose o si la persona siguió en otra ficha. */
function avisosFiniquitoPrevio(v){
  const f=x=>esc(fmtD(x)),n=x=>Math.round((Number(x)||0)*100)/100,de=x=>`en ${esc(x.centro)} (#${esc(x.numero??'s/n')})`;
  const out=(v?.finiquitos_previos||[]).map(x=>{
    const dias=n(Number(x.dias_ganados||0)+Number(x.dias_anteriores||0)+Number(x.dias_proporcional||0));
    if(x.desglosado)return `<b>Su finiquito del ${f(x.fecha_baja)} ${de(x)} ya le pagó ${dias} día(s) de vacaciones, $${money(x.prima)} de prima y $${money(x.aguinaldo)} de aguinaldo: ya están descontados.</b>`
      +(Number(x.separacion)>0?`<br><b style="color:var(--amber)">También le pagó $${money(x.separacion)} de prima de antigüedad o indemnización, que aquí NO se descuenta. Si la nueva baja también las genera, revisa que no se paguen dos veces por los mismos años.</b>`:'');
    return Number(x.importe)>0?`<b style="color:var(--amber)">Su baja del ${f(x.fecha_baja)} ${de(x)} tiene un finiquito de $${money(x.importe)} sin desglose en el sistema. Revisa qué pagó: aquí no se descuenta y puede repetirse.</b>`
      :`Su baja del ${f(x.fecha_baja)} ${de(x)} no tiene finiquito registrado: lo que quedó pendiente se incluye aquí. No lo calcules también en esa ficha.`;
  });
  const p=v?.ficha_posterior;
  if(p)out.push(`<b style="color:var(--amber)">Esta persona siguió ${de(p)} y conserva su antigüedad${Number(p.importe)>0?`; esa ficha ya tiene un finiquito de $${money(p.importe)} del ${f(p.fecha_baja)}`:''}. Revisa que lo mismo no se pague en las dos fichas.</b>`);
  return out.join('<br>');
}
/* Mismo tipo y fechas que se enciman (o el mismo ajuste de saldo dos veces): casi siempre es el mismo periodo capturado de nuevo y
   resta días de más. Dos certificados de incapacidad pueden tocarse: ésos sólo cuentan como repetidos con las mismas fechas. Sólo se
   señala; cuál sobra lo decide la persona. Devuelve id → registros con los que se repite. */
function vacRepetidos(filas){
  const grupos=new Map(),r=new Map(),une=(a,b)=>r.set(a.id,[...(r.get(a.id)||[]),b]);
  for(const v of filas){if(!v.activo)continue;const k=v.trabajador_id+'|'+v.tipo+'|'+vacEsAjuste(v);if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(v);}
  for(const g of grupos.values())for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++){
    const a=g[i],b=g[j],igual=vacEsAjuste(a)?a.fecha_inicio===b.fecha_inicio&&a.dias===b.dias&&(a.notas||'')===(b.notas||'')
      :a.tipo==='INCAPACIDAD'?a.fecha_inicio===b.fecha_inicio&&a.fecha_fin===b.fecha_fin:a.fecha_inicio<=b.fecha_fin&&b.fecha_inicio<=a.fecha_fin;
    if(igual){une(a,b);une(b,a);}
  }
  return r;
}
function vacCaptura(v){return v.created_at?`capturado el ${fechaClara(v.created_at)}${v.creado_por?' por '+v.creado_por:''}`:'sin fecha de captura';}
function fueraHoy(w){
  const hoy=today();
  const v=VAC.find(v=>v.trabajador_id===w.id&&v.activo&&v.fecha_inicio<=hoy&&v.fecha_fin>=hoy&&!vacEsAjuste(v));
  return v||null;
}
/* Días de VACACIONES gozados por un trabajador dentro de un AÑO calendario. */
function gozadosEnAnio(w,anio){
  return (VAC||[]).filter(v=>v.activo&&v.tipo==='VACACIONES'&&v.trabajador_id===w.id&&String(v.fecha_inicio).slice(0,4)===String(anio)).reduce((s,v)=>s+(v.dias||0),0);
}
/* PRIMA VACACIONAL (art. 80 LFT): 25% del salario de los días que le corresponden.
   total = 25% × derecho × salario diario. Fecha límite = vigencia (vencimiento de
   sus vacaciones = próximo aniversario). Los pagos viven en prima_pagos (Script 48),
   clasificados por el AÑO del vencimiento (periodo). */
/* anterior: el año de servicio que terminó en su último aniversario, para registrar una prima que se pagó tarde. Un pago hecho antes de
   que empezara un año es del anterior, aunque se haya registrado después de cumplirlo; antes del primero no hay otro, así que cuenta en
   él (misma regla que el archivo para NOI, 110). */
function primaVac(w,anterior=false,filas=PRIMAS){
  const v=saldoVac(w),n=anterior?v.anios-1:v.anios,s=!anterior?v:n>0?{derecho:diasVacaciones(n),vigencia:v.aniv}:{derecho:0,vigencia:null};
  let inicio=iniAntig(w)||null,aniv=inicio;if(n>0){const d=new Date(inicio+'T12:00');d.setFullYear(d.getFullYear()+n);aniv=d.toISOString().slice(0,10);if(n>1)inicio=aniv;}
  const sd=Number(w.sd)||0;
  const total=Math.round(0.25*s.derecho*sd*100)/100;
  const periodo=s.vigencia?parseInt(String(s.vigencia).slice(0,4)):null;
  const suyo=p=>{const f=String(p.fecha_pago||'').slice(0,10),k=Number(p.periodo);return k===periodo?!f||f>=inicio:(k===periodo+1||n===1&&k===periodo-1)&&!!f&&f>=inicio&&f<s.vigencia;};
  const pagos=(filas||[]).filter(p=>p.activo!==false&&p.trabajador_id===w.id&&(periodo==null||suyo(p)));
  const pagado=Math.round(pagos.reduce((a,p)=>a+(Number(p.monto)||0),0)*100)/100;
  // Un pago cubre los días que pagó con el sueldo de ese día: un aumento posterior no lo deja incompleto.
  const sueldos=typeof leerPrestacionesTraslado==='function'?leerPrestacionesTraslado.previo?.sueldos:null;
  const cubierto=pagos.reduce((a,p)=>{const antes=Number(sueldos?.get(p.id));return a+(Number(p.monto)||0)*(antes>0&&sd>0?sd/antes:1);},0);
  const finiquito=s.vigencia?Math.round(finiquitoPrevio(w,aniv).prima*0.25*sd*100)/100:0;
  const falta=Math.max(0,Math.round((total-cubierto-finiquito)*100)/100);
  return {total,pagado,finiquito,falta,limite:s.vigencia,periodo,derecho:s.derecho,sd,pagos,inicio,primero:n<2};
}
/* Pagos de prima de una persona en todos los centros y en su ficha anterior: quien se trasladó los conserva, y el padrón ligero aún no
   trae ninguno. Sin esta lectura no se dice cuánto falta ni qué año se debe. Cada lectura guarda su propio resultado: una que llega
   tarde no toca la de la persona que está en pantalla, y nunca se reutiliza la de antes de registrar o quitar un pago. */
let PRIMAS_PERSONA=null,PRIMAS_LECTURA=0;
function leerPrimasPersona(id){
  const p=PRIMAS_PERSONA={id,filas:null,error:''};
  p.lectura=(async()=>{
    try{
      const obra=WORKERS.find(x=>x.id===id)?.obra_id,[propias,previas]=await Promise.all([
        window.PLATINUM_PERSONAL.leer('prima_pagos','persona:'+id+':'+(++PRIMAS_LECTURA),q=>q.select('id,trabajador_id,periodo,monto,fecha_pago,notas,activo,updated_at').eq('trabajador_id',id)),
        typeof leerPrestacionesTraslado==='function'?leerPrestacionesTraslado(obra,id):null]);
      const vistos=new Set(propias.filas.map(x=>x.id));
      p.filas=propias.filas.concat((previas?.prima_pagos||[]).filter(x=>x.trabajador_id===id&&!vistos.has(x.id)));
    }catch(e){p.error=(typeof textoError==='function'?textoError(e):e.message)||'sin respuesta';}
    if(p===PRIMAS_PERSONA)pintarPrimaVac(id);
  })();
  return p.lectura;
}
function pagosPersona(w){return PRIMAS_PERSONA&&PRIMAS_PERSONA.id===w.id?PRIMAS_PERSONA.filas:null;}
function pintarPrimaVac(id){
  const c=$('vc-prima'),w=WORKERS.find(x=>x.id===id);
  if(c&&w&&c.dataset.trabajador===id)c.innerHTML=bloquePrimaVac(w);
}
function vacAnioSel(){const e=$('vac-anio');return e&&e.value?parseInt(e.value):new Date().getFullYear();}
function renderVacViews(){
  if(!$('vac-tbody'))return;
  // Años del selector, del más nuevo al más viejo: hasta 2024 o hasta el primer año con vacaciones registradas. Se rehace sólo si ese límite cambia.
  const sel=$('vac-anio'),min=VAC.reduce((m,v)=>{const a=Number(String(v.fecha_inicio).slice(0,4));return v.activo&&v.tipo==='VACACIONES'&&a>=1990&&a<m?a:m;},2024);
  if(sel&&Number(sel.options[sel.options.length-1]?.value)!==min){
    const y=new Date().getFullYear(),previo=Number(sel.value),elegido=previo>=min?previo:y; let o='';
    for(let a=y+1;a>=min;a--)o+=`<option value="${a}" ${a===elegido?'selected':''}>${a}</option>`;
    sel.innerHTML=o;
  }
  const anio=vacAnioSel();
  if($('vac-anio-h'))$('vac-anio-h').textContent=anio;
  const hoy=today(), mes=hoy.slice(0,7);
  const act=WORKERS.filter(w=>w.estatus==='ACTIVO');
  const fuera=act.map(w=>({w,v:fueraHoy(w)})).filter(x=>x.v);
  const permMes=VAC.filter(v=>v.activo&&v.tipo.startsWith('PERMISO')&&String(v.fecha_inicio).slice(0,7)===mes).length;
  const incMes=VAC.filter(v=>v.activo&&v.tipo==='INCAPACIDAD'&&String(v.fecha_inicio).slice(0,7)===mes).length;
  const conSaldo=act.filter(w=>saldoVac(w).saldo>0).length;
  const vistos=vacRepetidos(VAC),repite=new Set(VAC.filter(v=>vistos.has(v.id)).map(v=>v.trabajador_id)),conRepetidos=act.filter(w=>repite.has(w.id)).length;
  if(!conRepetidos)window._VACREP=false;
  $('vac-stats').innerHTML=`
    <div class="stat b"><div class="n">${fuera.length}</div><div class="l">Fuera hoy</div></div>
    <div class="stat g"><div class="n">${conSaldo}</div><div class="l">Con saldo de vacaciones</div></div>
    <div class="stat a"><div class="n">${permMes}</div><div class="l">Permisos del mes</div></div>
    <div class="stat r"><div class="n">${incMes}</div><div class="l">Incapacidades del mes</div></div>
    ${conRepetidos?`<div role="status" style="grid-column:1/-1;background:var(--amber-bg);border:1px solid var(--amber);border-radius:8px;padding:10px 12px;font-size:13px"><b>${conRepetidos===1?'1 persona tiene':conRepetidos+' personas tienen'} el mismo periodo registrado más de una vez</b>, así que sus días pueden contarse dos veces. Abre a la persona, compara los registros y anula el que sobre. <button type="button" class="btn" style="padding:3px 10px;font-size:12px" aria-pressed="${!!window._VACREP}" onclick="window._VACREP=!window._VACREP;renderVacViews()">${window._VACREP?'Ver a todos':'Ver sólo esos casos'}</button></div>`:''}`;
  const q=($('vac-q').value||'').trim().toUpperCase();
  let rows=act.filter(w=>(!q||fullName(w).toUpperCase().includes(q))&&(!window._VACREP||repite.has(w.id)));
  rows.sort((a,b)=>saldoVac(b).saldo-saldoVac(a).saldo);
  $('vac-tbody').innerHTML=rows.map(w=>{
    const s=saldoVac(w), f=fueraHoy(w), gz=gozadosEnAnio(w,anio), pr=primaVac(w);
    const primaCell=pr.total>0
      ? `$${money(pr.falta)}<span style="color:var(--mut)"> / $${money(pr.total)}</span>${pr.falta<=0.005?' <span style="color:var(--green)">✔</span>':''}${pr.limite?`<br><span style="color:var(--mut);font-size:10px">límite ${fmtD(pr.limite)}</span>`:''}`
      : '—';
    return `<tr onclick="openVacForm('${w.id}')">
      <td>${w.no_trab??''}</td><td><button type="button" class="fila-nombre">${esc(fullName(w))}</button><br><span style="color:var(--mut);font-size:12px">${esc(w.contratista||'')}</span>${repite.has(w.id)?'<br><span class="badge PENDIENTE" style="font-size:10px">Registros repetidos</span>':''}</td>
      <td>${s.anios} año(s)</td><td>${s.derecho}</td>
      <td><b>${gz}</b></td>
      <td><b style="color:${s.saldo>0?'var(--green)':'var(--mut)'}">${s.saldo}</b>${s.vigencia?`<br><span style="color:var(--mut);font-size:10px">vig. ${fmtD(s.vigencia)}</span>`:''}</td>
      <td style="font-size:11.5px">${primaCell}</td>
      <td>${f?`<span class="badge ${f.tipo==='VACACIONES'?'ENTREGADO':'PENDIENTE'}">${esc(f.tipo)} hasta ${fmtD(f.fecha_fin)}</span>`:'—'}</td>
    </tr>`;
  }).join('')||'<tr><td colspan="8"><div class="empty">Sin trabajadores activos.</div></td></tr>';
}
/* Lo que quedó sin gozar o sin pagar antes del último aniversario: mismo cálculo del servidor que usa el finiquito.
   Sólo informa; si se reconoce o ya prescribió lo decide el asesor laboral. */
async function vacAnteriores(w){
  const el=$('vc-anteriores');if(!el)return;
  try{
    const v=(await window.PLATINUM_PRESTACIONES_FUENTES.cargar(w,today(),{actualizar:true}))?.vacaciones;if(!el.isConnected||!v)return;
    const dias=Number(v.anteriores_dias)||0,prima=Number(v.anteriores_prima)||0,previos=avisosFiniquitoPrevio(v);
    if(previos)el.innerHTML='<br>'+previos;
    if(dias||prima)el.innerHTML+=`<br><b style="color:var(--amber)">Pendientes de años anteriores según el registro: ${dias} día(s) de vacaciones y $${money(prima)} de prima.</b> Revisa si ya se gozaron o pagaron y falta registrarlos; en una baja habrá que decidir si se pagan.`;
  }catch(e){if(el.isConnected)el.innerHTML='<br>No se pudieron consultar los pendientes de años anteriores: '+esc(typeof textoError==='function'?textoError(e):e.message);}
}
/* Un ajuste de saldo (lo que se trae del Excel de control) suma días gozados, pero su fecha es la del periodo: no quiere
   decir que la persona haya faltado ese día. */
function vacEsAjuste(v){return v.origen==='IMPORTACION'||/^IMPORTADO CONTROL VACACIONES/.test(v.notas||'');}
function vacRenglon(v,trabId,edita,repetido){
  return `<div class="kv"><b>${esc(vacEsAjuste(v)?'AJUSTE DE SALDO':v.tipo)}${repetido?' <span class="badge PENDIENTE" style="font-size:10px">Repetido</span>':''}</b><span>${vacEsAjuste(v)?'periodo '+fmtD(v.fecha_inicio):`${fmtD(v.fecha_inicio)} – ${fmtD(v.fecha_fin)}`} · ${v.dias} día(s) ${v.notas?'· '+esc(v.notas):''}${repetido?` · <span style="color:var(--amber)">${esc(vacCaptura(v))}</span>`:''}${edita?` <button class="btn" style="padding:2px 8px;font-size:11px;margin-left:6px" onclick="vacEditar('${v.id}')">Editar</button> <button class="btn danger" style="padding:2px 8px;font-size:11px" onclick="unaVez(this,()=>quitarVac('${v.id}','${trabId}'))">Anular</button>`:''}</span></div>`;
}
/* Todos los registros, por año. El más reciente queda abierto; los demás se abren con un toque. */
function vacPorAnio(regs,trabId,edita){
  const repetidos=vacRepetidos(regs);
  const anios=[...new Set(regs.map(v=>String(v.fecha_inicio).slice(0,4)))];
  return anios.map((a,i)=>{const r=regs.filter(v=>String(v.fecha_inicio).slice(0,4)===a),g=r.filter(v=>v.tipo==='VACACIONES').reduce((s,v)=>s+(v.dias||0),0);
    return `<details ${i&&!r.some(v=>repetidos.has(v.id))?'':'open'} style="margin-bottom:6px"><summary style="cursor:pointer;font-size:12.5px"><b>${esc(a)}</b> · ${r.length} registro(s)${g?` · ${g} día(s) de vacaciones`:''}</summary>${r.map(v=>vacRenglon(v,trabId,edita,repetidos.has(v.id))).join('')}</details>`;}).join('')||'<div class="kv"><b>—</b><span>Sin registros.</span></div>';
}
function vacPrimaRenglon(p,trabId,edita,conPeriodo){
  return `<div class="kv"><b>$${money(p.monto)}</b><span>${conPeriodo?`periodo ${esc(p.periodo??'sin año')} · `:''}${fmtD(p.fecha_pago)}${p.vencido?' · año que venció el '+fmtD(p.vencido):''}${p.notas?' · '+esc(p.notas):''}${edita?` <button class="btn" style="padding:2px 8px;font-size:11px;margin-left:6px" onclick="openPrimaPago('${trabId}','${p.id}')">Editar</button> <button class="btn danger" style="padding:2px 8px;font-size:11px" onclick="unaVez(this,()=>quitarPrimaPago('${p.id}','${trabId}'))">Anular</button>`:''}</span></div>`;
}
function openVacForm(trabId,op={}){
  const w=WORKERS.find(x=>x.id===trabId); if(!w)return;
  const s=saldoVac(w),edita=puedeEditarTrabajador(),lectura=leerPrimasPersona(trabId);
  window._VACOP=nuevaOperacion(); // una por ventana: repetir el mismo guardado no crea otro registro
  window._VACED=null;window._VACW=trabId;
  const regs=VAC.filter(v=>v.trabajador_id===trabId&&v.activo).sort((a,b)=>String(b.fecha_inicio).localeCompare(String(a.fecha_inicio)));
  const repetidos=[...vacRepetidos(regs).keys()].length;
  if(s.anios>0)setTimeout(()=>vacAnteriores(w));
  modal(`
    <div class="m-head"><h2>🌴 Vacaciones y permisos · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      ${op.sinGoce?`<div role="status" style="background:var(--amber-bg);border:1px solid var(--amber);border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:13px"><b>El permiso sin goce quedó registrado, pero todavía no descuenta en la nómina.</b> Aplícalo en la semana que corresponde con el importe que validó nóminas.<br><button class="btn dark" style="margin-top:8px" onclick="PLATINUM_CALENDARIO.faltasSemana({desde:'${esc(op.sinGoce)}'})">Aplicar en Faltas de la semana</button></div>`:''}
      <div class="stats" style="margin-bottom:8px">
        <div class="stat"><div class="n">${s.anios}</div><div class="l">Años de antigüedad</div></div>
        <div class="stat b"><div class="n">${s.derecho}</div><div class="l">Días por ley (art. 76)</div></div>
        <div class="stat a"><div class="n">${s.gozados}</div><div class="l">Gozados este periodo${s.pagados?` · ${Math.round(s.pagados*100)/100} pagados en su finiquito anterior`:''}</div></div>
        <div class="stat g"><div class="n">${s.saldo}</div><div class="l">Saldo disponible</div></div>
      </div>
      <div style="background:var(--blue-bg,#eef3fb);border-radius:8px;padding:8px 12px;font-size:12px;margin-bottom:14px;line-height:1.6">
        Alta: <b>${fmtD(iniAntig(w))}</b> · Periodo vigente desde <b>${fmtD(s.aniv)}</b> · <b style="color:var(--accent,#c0392b)">vigencia para gozarlos: antes del ${fmtD(s.vigencia)}</b> (al cumplir el siguiente año se renuevan; estos días no se acumulan).${s.siguientes?` Tiene <b>${s.siguientes} día(s)</b> registrados para después de esa fecha: contarán en su siguiente año de servicio.`:''}
        <span id="vc-anteriores" role="status">${s.anios>0?'':avisosFiniquitoPrevio({finiquitos_previos:finiquitoPrevio(w,'').filas})}</span>
      </div>
      <div class="sect">Prima vacacional (art. 80 LFT · 25%)</div>
      <div id="vc-prima" data-trabajador="${trabId}" aria-live="polite">${bloquePrimaVac(w,edita)}</div>
      ${edita?`<div class="sect" id="vc-titulo">Registrar periodo</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">
        <div><label for="vc-tipo">Tipo</label><select id="vc-tipo" onchange="vcDias()">${['VACACIONES','PERMISO CON GOCE','PERMISO SIN GOCE','INCAPACIDAD'].map(t=>`<option>${t}</option>`).join('')}</select></div>
        <div><label for="vc-d1">Del</label><input id="vc-d1" type="date" value="${today()}" onchange="vcDias()"></div>
        <div><label for="vc-d2">Al</label><input id="vc-d2" type="date" value="${today()}" onchange="vcDias()"></div>
        <div><label for="vc-dias">Días</label><input id="vc-dias" type="number" min="1" value="1"></div>
      </div>
      <p id="vc-detalle" class="fhint" role="status" aria-live="polite"></p>
      <div id="vc-nomina" class="fhint" role="status"></div>
      <div style="margin-top:10px"><label for="vc-notas">Notas</label><input id="vc-notas" placeholder="Motivo o referencia"></div>
      <div id="vc-guardar" style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="btn hide" id="vc-cancelar" onclick="openVacForm('${trabId}')">Cancelar edición</button><button class="btn dark" id="vc-btn" onclick="unaVez(this,()=>saveVac('${trabId}'))">Registrar</button></div>`:''}
      <div class="sect" style="margin-top:18px">Historial (${regs.length})</div>
      ${repetidos?`<div role="status" style="background:var(--amber-bg);border:1px solid var(--amber);border-radius:8px;padding:10px 12px;margin-bottom:10px;font-size:12.5px"><b>Hay ${repetidos} registros repetidos o encimados.</b> Si son el mismo periodo capturado dos veces, ${edita?'anula el que sobre':'pide que anulen el que sobra'}: cada uno cuenta sus días. Abajo están marcados como «Repetido», con la fecha en que se capturó cada uno.</div>`:''}
      ${vacPorAnio(regs,trabId,edita)}
      <details id="vc-anulados" ontoggle="if(this.open)vacAnulados('${trabId}')" style="margin-top:8px"><summary style="cursor:pointer;font-size:12.5px;color:var(--mut)">Ver anulados</summary><div role="status"></div></details>
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'md');
  return lectura;
}
/* Prima de la persona en su ventana de vacaciones. Se pinta otra vez al terminar de leer sus pagos. */
function bloquePrimaVac(w,edita=puedeEditarTrabajador()){
  const filas=pagosPersona(w),error=PRIMAS_PERSONA&&PRIMAS_PERSONA.id===w.id?PRIMAS_PERSONA.error:'',pr=primaVac(w,false,filas||[]),previa=primaVac(w,true,filas||[]);
  const fecha=(a,b)=>String(b.fecha_pago||'').localeCompare(String(a.fecha_pago||'')),anteriores=previa.limite?previa.pagos:[];
  const suyos=[...pr.pagos,...anteriores.map(p=>({...p,vencido:previa.limite}))].sort(fecha),vistos=new Set(suyos.map(p=>p.id)),otras=(filas||[]).filter(p=>p.activo!==false&&!vistos.has(p.id)).sort(fecha);
  return `<div style="background:var(--green-bg,#e8f5ee);border-radius:8px;padding:10px 12px;font-size:12.5px;margin-bottom:8px;line-height:1.8">${w.estatus==='BAJA'&&Number(w.monto_finiquito)>0?`<b style="color:var(--amber)">Su baja ya tiene un finiquito de $${money(w.monto_finiquito)}. Revisa si incluyó esta prima antes de registrar otro pago.</b><br>`:''}${filas&&pr.finiquito?`Su finiquito anterior ya le pagó <b>$${money(pr.finiquito)}</b> de esta prima.<br>`:''}
        Corresponde: <b>$${money(pr.total)}</b> <span style="color:var(--mut)">(25% × ${pr.derecho} días × $${money(pr.sd)} SD)</span> · ${filas?`Pagado: <b>$${money(pr.pagado)}</b> · <b style="color:${pr.falta>0.005?'var(--accent,#c0392b)':'var(--green)'}">Falta: $${money(pr.falta)}</b>`:error?`<b style="color:var(--accent,#c0392b)">No se pudieron leer sus pagos (${esc(error)}). Cierra y vuelve a abrir.</b>`:'Consultando sus pagos…'}${pr.limite?` · fecha límite: <b>${fmtD(pr.limite)}</b>`:''}
        ${edita?`<button class="btn dark" style="padding:3px 10px;font-size:11px;margin-left:8px" onclick="openPrimaPago('${w.id}')">💵 Registrar pago</button>`:''}
      </div>
      ${primaAnteriorPendiente(w)?`<p class="fhint" style="margin-bottom:8px">La prima del año que venció el <b>${fmtD(previa.limite)}</b> no está registrada como pagada ($${money(previa.falta)}). Si ya se pagó, regístrala.</p>`:''}
      <div style="margin-bottom:14px">${suyos.map(p=>vacPrimaRenglon(p,w.id,edita)).join('')}
      ${otras.length?`<details><summary style="cursor:pointer;font-size:12.5px">Pagos de prima de otros periodos (${otras.length})</summary>${otras.map(p=>vacPrimaRenglon(p,w.id,edita,true)).join('')}</details>`:''}</div>`;
}
/* Lo anulado no cuenta para nada, pero se conserva a la vista con su motivo. Recuperarlo es de administrador. */
async function vacAnulados(trabId){
  const host=$('vc-anulados')?.querySelector('div');if(!host)return;host.textContent='Consultando…';
  const [v,p]=await Promise.all([sb.from('vacaciones').select('*').eq('trabajador_id',trabId).eq('activo',false).order('fecha_inicio',{ascending:false}),sb.from('prima_pagos').select('*').eq('trabajador_id',trabId).eq('activo',false).order('fecha_pago',{ascending:false})]);
  if(!host.isConnected)return;
  if(v.error||p.error){host.textContent='No se pudieron consultar los anulados: '+(v.error||p.error).message;return;}
  // Al cambiar fechas queda la versión anterior: es historial y no se recupera, para no volver a las fechas equivocadas.
  const previa=x=>/^SE EDITÓ/.test(x.motivo_anulacion||'');
  const fila=(x,t,tabla)=>`<div class="kv"><b>${t}</b><span>${previa(x)?'Versión anterior: '+esc(x.motivo_anulacion.toLowerCase()):x.motivo_anulacion?'Motivo: '+esc(x.motivo_anulacion):'Sin motivo registrado'}${x.actualizado_por?' · '+esc(x.actualizado_por):''}${esAdmin()&&!previa(x)?` <button class="btn" style="padding:2px 8px;font-size:11px;margin-left:6px" onclick="unaVez(this,()=>vacRecuperar('${tabla}','${x.id}','${trabId}'))">Recuperar</button>`:''}</span></div>`;
  host.innerHTML=[...v.data.map(x=>fila(x,`${esc(vacEsAjuste(x)?'AJUSTE DE SALDO':x.tipo)} · ${fmtD(x.fecha_inicio)} – ${fmtD(x.fecha_fin)} · ${x.dias} día(s)`,'vacaciones')),...p.data.map(x=>fila(x,`PRIMA · $${money(x.monto)} · ${fmtD(x.fecha_pago)}`,'prima_pagos'))].join('')||'<p class="fhint">No hay registros anulados.</p>';
}
/* guardarNuevo y guardarCambio ya devuelven frases completas; el prefijo es para lo que contesta la base. */
function vacFallo(e,prefijo){return e.code?textoNoGuardado(e,prefijo):e.message;}
/* Días laborables del periodo con falta ya descontada en la nómina; null si no se pudo leer. */
async function vacDiasConFalta(trabId,d1,d2){
  const f=await sb.from('incidencias_empleados').select('fecha_aplicacion').eq('empleado_id',trabId).eq('clase','AUSENCIA').eq('estado','APLICADO').gte('fecha_aplicacion',d1).lte('fecha_aplicacion',d2);
  if(f.error||!Array.isArray(f.data))return null;
  const no=new Set(detalleDiasVac(d1,d2).excluidos.map(x=>x.fecha));
  return [...new Set(f.data.map(x=>x.fecha_aplicacion))].filter(x=>!no.has(x)).sort();
}
async function vacRecuperar(tabla,id,trabId){
  if(!esAdmin()||!confirm('¿Recuperar este registro? Volverá a contar en el saldo o en la prima.'))return;
  if(tabla==='vacaciones'){
    const v=await sb.from('vacaciones').select('*').eq('id',id).maybeSingle(),x=v.data;
    if(v.error||!x){toast('Sigue anulado: no se pudo leer el registro. Intenta de nuevo.','err');return;}
    if(['VACACIONES','PERMISO CON GOCE'].includes(x.tipo)&&!vacEsAjuste(x)){
      const caen=await vacDiasConFalta(trabId,String(x.fecha_inicio).slice(0,10),String(x.fecha_fin).slice(0,10));
      if(!caen||caen.length){toast(caen?`Sigue anulado. Ya tiene falta descontada el ${caen.map(fmtD).join(', ')}. Anúlala primero en el calendario de su ficha.`:'Sigue anulado: no se pudo revisar si esos días ya tienen falta. Intenta de nuevo.','err');return;}
    }
  }
  markWrite();
  const r=await guardarCambio(tabla,id,{activo:true,motivo_anulacion:null,actualizado_por:USER.email},null,{filtro:q=>q.eq('activo',false)});
  if(r.error){toast(vacFallo(r.error,'Sigue anulado: '),'err');return;}
  toast('Registro recuperado.','ok');await loadObraData(OBRA.id);openVacForm(trabId);
}
function vacEditar(id){
  const v=VAC.find(x=>x.id===id);if(!v||!$('vc-tipo'))return;
  window._VACED={id:v.id,updated_at:v.updated_at,ajuste:vacEsAjuste(v),d1:String(v.fecha_inicio).slice(0,10),d2:String(v.fecha_fin).slice(0,10),dias:v.dias,tipo:v.tipo};
  $('vc-tipo').value=v.tipo;$('vc-tipo').disabled=vacEsAjuste(v);$('vc-d1').value=String(v.fecha_inicio).slice(0,10);$('vc-d2').value=String(v.fecha_fin).slice(0,10);vcDias();
  $('vc-dias').value=v.dias;$('vc-notas').value=v.notas||'';
  $('vc-titulo').textContent=`Editar ${vacEsAjuste(v)?'ajuste de saldo':v.tipo} del ${fmtD(v.fecha_inicio)}`;$('vc-btn').textContent='Guardar cambios';$('vc-cancelar').classList.remove('hide');
  $('vc-titulo').scrollIntoView({block:'center'});$('vc-dias').focus();
}
function vcDias(){
  const d1=$('vc-d1').value,d2=$('vc-d2').value,tipo=$('vc-tipo')?$('vc-tipo').value:'',det=$('vc-detalle'),nom=$('vc-nomina');
  if(det)det.textContent='';
  if(nom)nom.innerHTML=tipo==='PERMISO SIN GOCE'?'<b>Esto no descuenta en la nómina.</b> Al registrarlo podrás aplicarlo en «Faltas de la semana».'
    :tipo==='INCAPACIDAD'?`<b>Aquí sólo queda anotada.</b> Los días y quién los paga se capturan con el certificado. <button type="button" class="btn" style="padding:3px 10px;font-size:11.5px" onclick="openFichaIncidentes('${esc(window._VACW||'')}')">Abrir expediente IMSS</button>`:'';
  if(d1&&d2&&d2>=d1){
    // Incapacidad: días naturales (IMSS). Vacaciones y permisos: días laborables, sin descanso semanal ni art. 74.
    if(tipo==='INCAPACIDAD'){$('vc-dias').value=Math.round((new Date(d2+'T12:00')-new Date(d1+'T12:00'))/86400000)+1;return;}
    let r;try{r=detalleDiasVac(d1,d2);}catch(e){$('vc-dias').value='';if(det)det.textContent='Revisa el año de las fechas.';return;} // año a medio teclear
    $('vc-dias').value=r.dias;
    if(det)det.innerHTML=`<b>${r.dias} día(s) laborable(s)</b> (art. 76 LFT).`+(r.excluidos.length?' No cuentan: '+r.excluidos.map(x=>esc(fmtD(x.fecha)+' — '+x.motivo+' ('+x.fundamento+')')).join(' · ')+'.':'')
      +(r.calendario?'':' <b>Sin calendario de descansos obligatorios: revisa días festivos.</b>');
  }
}
async function saveVac(trabId){
  const w=WORKERS.find(x=>x.id===trabId),ed=window._VACED||null;
  const tipo=$('vc-tipo').value, d1=$('vc-d1').value, d2=$('vc-d2').value, dias=Number($('vc-dias').value);
  if(!d1||!d2||d2<d1){toast('Revisa las fechas.','err');return;}
  if(!dias||dias<1||!Number.isInteger(dias)){toast('Indica los días completos: el sistema no guarda medios días.','err');return;}
  if(!ed?.ajuste&&(!ed||d1!==ed.d1||d2!==ed.d2)){
    const ingreso=String(iniAntig(w)||'').slice(0,10),tope=new Date(today()+'T12:00:00Z');tope.setUTCFullYear(tope.getUTCFullYear()+1);
    if(ingreso&&d1<ingreso){toast(`La fecha del ${fmtD(d1)} es anterior a su ingreso (${fmtD(ingreso)}). Revisa el año.`,'err');return;}
    if(d2>tope.toISOString().slice(0,10)){toast(`La fecha del ${fmtD(d2)} es a más de un año de hoy. Revisa el año.`,'err');return;}
  }
  if(tipo!=='INCAPACIDAD'&&!ed?.ajuste&&!(ed&&d1===ed.d1&&d2===ed.d2&&dias===ed.dias)){
    let r;try{r=detalleDiasVac(d1,d2);}catch(e){toast('Revisa el año de las fechas.','err');return;}
    if(dias!==r.dias&&!confirm(`El periodo tiene ${r.dias} día(s) laborable(s) (sin descanso semanal ni descansos obligatorios del art. 74 LFT) y vas a registrar ${dias}. ¿Registrar ${dias} de todos modos?`))return;
  }
  // Se compara con lo que hay ahora en la base: otra persona pudo registrar lo mismo con esta ventana abierta. El propio registro no cuenta contra sí mismo.
  const op=window._VACOP=window._VACOP||nuevaOperacion(),lectura=await sb.from('vacaciones').select('*').eq('trabajador_id',trabId).eq('activo',true);
  if(lectura.error||!Array.isArray(lectura.data)){toast('No se guardó: no se pudo revisar lo que esta persona ya tiene registrado. Intenta de nuevo.','err');return;}
  VAC=VAC.filter(v=>v.trabajador_id!==trabId).concat(lectura.data.filter(v=>v.id!==op.id));
  const otros=VAC.filter(v=>v.trabajador_id===trabId&&v.activo&&v.id!==ed?.id),encima=v=>v.fecha_inicio<=d2&&v.fecha_fin>=d1&&!vacEsAjuste(v);
  if(['VACACIONES','PERMISO CON GOCE'].includes(tipo)&&!ed?.ajuste&&!(ed&&d1===ed.d1&&d2===ed.d2&&tipo===ed.tipo)){
    const caen=await vacDiasConFalta(trabId,d1,d2);
    if(!caen){toast('No se guardó: no se pudo revisar si esos días ya tienen falta. Intenta de nuevo.','err');return;}
    if(caen.length){toast(`No se guardó. Ya tiene falta descontada el ${caen.map(fmtD).join(', ')}. Anúlala primero en el calendario de su ficha; si no, perdería la falta y el día de ${tipo==='VACACIONES'?'vacaciones':'permiso'}.`,'err');return;}
  }
  if(tipo==='VACACIONES'){
    const s=saldoVac(w),propio=ed?VAC.find(v=>v.id===ed.id&&v.activo&&v.tipo==='VACACIONES'&&v.fecha_inicio>=s.aniv&&v.fecha_inicio<s.vigencia):null,saldo=s.saldo+(propio?.dias||0);
    if(s.vigencia&&d1>=s.vigencia){
      if(!(ed&&d1===ed.d1)&&!confirm(`El ${fmtD(s.vigencia)} cumple otro año de servicio y estas vacaciones son posteriores: contarán en ese año, no en su saldo de hoy (${s.saldo} día(s)). ¿Registrarlas?`))return;
    }else if(dias>saldo&&!confirm(`Está pidiendo ${dias} días y su saldo es ${saldo}. ¿Registrar de todos modos?`))return;
  }
  const igual=ed?.ajuste?null:otros.find(v=>v.tipo===tipo&&encima(v)),cruce=ed?.ajuste?null:otros.find(v=>v.tipo!==tipo&&encima(v));
  // Dos vacaciones en las mismas fechas descuentan el saldo dos veces: se corrige el registro que ya existe.
  // Un permiso tampoco se registra dos veces el mismo día; dos certificados de incapacidad sí pueden tocarse, y ahí sólo se pregunta.
  if(igual&&tipo!=='INCAPACIDAD'){toast(`No se guardó. Ya tiene ${tipo.toLowerCase()} del ${fmtD(igual.fecha_inicio)} al ${fmtD(igual.fecha_fin)}, y esas fechas se enciman con las que capturaste. Edita ese registro en lugar de capturar otro.`,'err');return;}
  if(igual&&!confirm(`Ya hay ${tipo} registradas del ${fmtD(igual.fecha_inicio)} al ${fmtD(igual.fecha_fin)}, y esas fechas se enciman con las que capturaste. ¿Registrar de todos modos?`))return;
  if(cruce&&!confirm(`En esas fechas ya tiene ${cruce.tipo} del ${fmtD(cruce.fecha_inicio)} al ${fmtD(cruce.fecha_fin)}. ¿Guardar de todos modos?`))return;
  markWrite();
  const datos={tipo,fecha_inicio:d1,fecha_fin:d2,dias,notas:$('vc-notas').value.trim().toUpperCase()};
  if(ed){
    const r=await guardarCambio('vacaciones',ed.id,{...datos,actualizado_por:USER.email},ed.updated_at,{filtro:q=>q.eq('activo',true)});
    if(r.error){toast(vacFallo(r.error,'Sigue como estaba: '),'err');return;}
  }else{
    const r=await guardarNuevo('vacaciones',{trabajador_id:trabId,obra_id:w.obra_id,...datos,creado_por:USER.email},op,{que:'el registro'});
    if(r.error){toast(vacFallo(r.error,'No se guardó: '),'err');return;}
  }
  toast(ed?`Cambios guardados: ${dias} día(s).`:`${tipo} registrado: ${dias} día(s).`,'ok');
  await loadObraData(OBRA.id,{trasGuardar:['vacaciones']});
  openVacForm(trabId,tipo==='PERMISO SIN GOCE'?{sinGoce:vacLunes(d1)}:{});
    const repetido=$('vc-btn');if(repetido){repetido.disabled=true;setTimeout(()=>{repetido.disabled=false;},700);} // el segundo clic de un doble clic no captura otra vez
}
function vacLunes(f){const d=new Date(f+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);}
async function vacMotivo(que){
  const m=prompt(`¿Por qué se anula ${que}? El motivo queda en el historial.`,'');
  if(m===null)return null;
  if(m.trim().length<4){toast('Escribe el motivo para anularlo.','err');return null;}
  return m.trim().toUpperCase().slice(0,200);
}
async function quitarVac(id,trabId){
  const v=VAC.find(x=>x.id===id),motivo=await vacMotivo(v?`el registro de ${v.tipo.toLowerCase()} del ${fmtD(v.fecha_inicio)} al ${fmtD(v.fecha_fin)}`:'este registro');if(!motivo)return;
  markWrite();
  const r=await guardarCambio('vacaciones',id,{activo:false,motivo_anulacion:motivo,actualizado_por:USER.email},v?.updated_at,{filtro:q=>q.eq('activo',true)});
  if(r.error){toast(vacFallo(r.error,'El registro sigue igual: '),'err');return;}
  toast('Registro anulado. Está en «Ver anulados».','ok');
  await loadObraData(OBRA.id,{trasGuardar:['vacaciones']});openVacForm(trabId);
}
/* ---------- PRIMA VACACIONAL: registrar pagos (Script 48) ---------- */
/* Si cumplió otro año hace poco y la prima del que terminó no está registrada, se propone ésa: el pago se guarda en su año, no en el de hoy. */
function primaAnteriorPendiente(w){
  const filas=pagosPersona(w),p=primaVac(w,true,filas||[]);
  return !!filas&&!!p.limite&&!p.pagos.length&&!(p.finiquito>0&&p.falta<=0.005)&&(new Date(today()+'T12:00')-new Date(p.limite+'T12:00'))/86400000<=60;
}
function detallePrimaPago(pr){
  return `Corresponde <b>$${money(pr.total)}</b> (25% × ${pr.derecho} días × $${money(pr.sd)} SD) · pagado <b>$${money(pr.pagado)}</b> · falta <b style="color:var(--accent,#c0392b)">$${money(pr.falta)}</b>. Fecha límite <b>${fmtD(pr.limite)}</b>${pr.periodo?` (periodo ${pr.periodo})`:''}.`;
}
async function openPrimaPago(trabId,pagoId=null){
  const w=WORKERS.find(x=>x.id===trabId); if(!w)return;
  if(!pagosPersona(w)){
    const p=PRIMAS_PERSONA&&PRIMAS_PERSONA.id===trabId&&!PRIMAS_PERSONA.error?PRIMAS_PERSONA:null;
    await(p?p.lectura:leerPrimasPersona(trabId));
  }
  // Mientras leía pudo cerrar la ventana, o dar dos clics.
  if($('pp-monto')||!$('vc-prima')||$('vc-prima').dataset.trabajador!==trabId)return;
  const filas=pagosPersona(w);
  if(!filas){toast('No se pudieron leer sus pagos de prima: '+(PRIMAS_PERSONA?.error||'intenta de nuevo'),'err');return;}
  const p=pagoId?filas.find(x=>x.id===pagoId&&x.activo!==false):null;window._PRIMAOP=nuevaOperacion();window._PRIMAED=p?{id:p.id,updated_at:p.updated_at}:null;
  if(pagoId&&!p){toast('Ese pago ya no está. Actualiza la pantalla.','err');return;}
  const anterior=p?primaVac(w,true,filas).pagos.some(x=>x.id===p.id):primaAnteriorPendiente(w),pr=primaVac(w,anterior,filas),propuesto=p?Number(p.monto).toFixed(2):pr.falta>0?pr.falta.toFixed(2):'';
  const opciones=p?[]:[[false,primaVac(w,false,filas),'Vence'],[true,primaVac(w,true,filas),'Venció']].filter(o=>o[1].limite);
  modal2(`
    <div class="m-head"><h2>💵 ${p?'Editar pago':'Pago'} de prima vacacional · ${esc(fullName(w))}</h2><button class="x" onclick="closeModal2()">×</button></div>
    <div class="m-body">
      <p id="pp-detalle" aria-live="polite" style="color:var(--mut);font-size:12.5px;margin-bottom:10px">${detallePrimaPago(pr)}</p>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        ${opciones.length?`<div class="c2" style="grid-column:span 2"><label for="pp-anio">Año de servicio que se paga</label><select id="pp-anio" onchange="cambiarAnioPrima('${trabId}')">${opciones.map(([x,o,t])=>`<option value="${x?1:0}"${x===anterior?' selected':''}>${t} el ${fmtD(o.limite)} · ${o.derecho} días de vacaciones</option>`).join('')}</select></div>`:''}
        <div><label for="pp-monto">Monto del pago</label><input id="pp-monto" type="number" step="0.01" value="${propuesto}" data-propuesto="${propuesto}"></div>
        <div><label for="pp-fecha">Fecha del pago</label><input id="pp-fecha" type="date" value="${p?esc(String(p.fecha_pago||'').slice(0,10)):today()}"></div>
        ${p?`<div class="c2" style="grid-column:span 2"><label for="pp-periodo">Periodo (año en que vence)</label><input id="pp-periodo" type="number" min="2000" max="2100" value="${esc(p.periodo??pr.periodo??'')}"></div>`:''}
        <div class="c2" style="grid-column:span 2"><label for="pp-notas">Notas</label><input id="pp-notas" value="${p?esc(p.notas||''):''}" placeholder="Ej. pagado con nómina S18, transferencia, efectivo..."></div>
      </div>
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal2()">Cancelar</button><button class="btn dark" onclick="unaVez(this,()=>savePrimaPago('${trabId}'${p?`,'${p.id}'`:''}))">💾 ${p?'Guardar cambios':'Registrar pago'}</button></div>`,'md');
}
/* Cambia de año en la misma ventana: conserva fecha, notas y el monto si ya se corrigió a mano. */
function cambiarAnioPrima(trabId){
  const w=WORKERS.find(x=>x.id===trabId),m=$('pp-monto'),filas=w&&pagosPersona(w); if(!m)return;
  if(!filas){closeModal2();return;}
  const pr=primaVac(w,$('pp-anio').value==='1',filas),propuesto=pr.falta>0?pr.falta.toFixed(2):'';
  $('pp-detalle').innerHTML=detallePrimaPago(pr);
  if(m.value===m.dataset.propuesto)m.value=propuesto;
  m.dataset.propuesto=propuesto;
}
async function savePrimaPago(trabId,pagoId=null){
  const w=WORKERS.find(x=>x.id===trabId); if(!w)return;
  const monto=redondearCentavos(parseFloat($('pp-monto').value)), fecha=$('pp-fecha').value;
  if(!(monto>0)){toast('Indica un monto válido.','err');return;}
  if(!fecha){toast('Indica la fecha del pago.','err');return;}
  // Sus pagos se leen otra vez justo antes de guardar: otra persona pudo registrar esta misma prima con la ventana abierta.
  await leerPrimasPersona(trabId);
  const op=window._PRIMAOP=window._PRIMAOP||nuevaOperacion(),filas=pagosPersona(w)?.filter(x=>x.id!==op.id),p=pagoId?filas?.find(x=>x.id===pagoId&&x.activo!==false):null;
  if(!filas){toast('No se guardó: no se pudieron comprobar sus pagos de prima. Intenta de nuevo.','err');return;}
  if(pagoId&&!p){toast('No se guardó: ese pago ya no está activo; otra persona pudo anularlo. Cierra y vuelve a abrir.','err');return;}
  const notas=($('pp-notas').value||'').trim().toUpperCase(),anios=[primaVac(w,false,filas),primaVac(w,true,filas)].filter(o=>o.limite);
  const elegido=p?null:primaVac(w,$('pp-anio')?.value==='1',filas),periodo=p?Number($('pp-periodo').value):elegido.periodo;
  if(p&&!(Number.isInteger(periodo)&&periodo>=2000&&periodo<=2100)){toast('Indica el año del periodo.','err');return;}
  const pr=elegido||anios.find(o=>o.periodo===periodo),movido=!p||fecha!==String(p.fecha_pago||'').slice(0,10)||periodo!==Number(p.periodo);
  if(movido&&pr?.inicio&&fecha<pr.inicio){toast(`El pago es anterior ${pr.primero?'a su ingreso':'al inicio de ese año de servicio'} (${fmtD(pr.inicio)}). Revisa la fecha o el año.`,'err');return;}
  if(elegido&&$('pp-detalle'))$('pp-detalle').innerHTML=detallePrimaPago(elegido);
  // Lo que ya cubre este mismo pago no cuenta como excedente al corregirlo.
  const falta=pr?pr.falta+(p&&pr.pagos.some(x=>x.id===p.id)?Number(p.monto)||0:0):null;
  if(falta!==null&&monto>falta+.01&&!confirm(`A ${fullName(w)} le ${falta>0?'faltan $'+money(falta):'falta $0.00'} de prima en este periodo${pr.pagado>0?` (ya tiene $${money(pr.pagado)} registrados)`:''} y vas a registrar $${money(monto)}. ¿Registrarlo de todos modos?`))return;
  markWrite();
  if(p){
    // La versión es la de cuando se abrió la ventana, no la recién leída: si alguien lo corrigió mientras tanto, no se pisa.
    const r=await guardarCambio('prima_pagos',p.id,{monto,fecha_pago:fecha,periodo,notas,actualizado_por:USER.email},window._PRIMAED?.id===p.id?window._PRIMAED.updated_at:p.updated_at,{filtro:q=>q.eq('activo',true)});
    if(r.error){toast(vacFallo(r.error,'Sigue como estaba: '),'err');return;}
  }else{
    const r=await guardarNuevo('prima_pagos',{trabajador_id:trabId,obra_id:w.obra_id,periodo,monto,fecha_pago:fecha,notas,creado_por:USER.email},op,{que:'el pago de prima'});
    if(r.error){toast(vacFallo(r.error,'No se guardó: '),'err');return;}
  }
  toast(p?'Pago de prima corregido.':'Pago de prima registrado.','ok');
  closeModal2();leerPrimasPersona(trabId);pintarPrimaVac(trabId);
  await loadObraData(OBRA.id,{trasGuardar:['prima_pagos']});
  openVacForm(trabId);
}
async function quitarPrimaPago(id,trabId){
  const p=(PRIMAS||[]).find(x=>x.id===id),motivo=await vacMotivo(p?`el pago de prima de $${money(p.monto)} del ${fmtD(p.fecha_pago)}`:'este pago de prima');if(!motivo)return;
  markWrite();
  const r=await guardarCambio('prima_pagos',id,{activo:false,motivo_anulacion:motivo,actualizado_por:USER.email},p?.updated_at,{filtro:q=>q.eq('activo',true)});
  if(r.error){toast(vacFallo(r.error,'El pago sigue igual: '),'err');return;}
  toast('Pago anulado. Está en «Ver anulados».','ok');leerPrimasPersona(trabId);pintarPrimaVac(trabId);
  await loadObraData(OBRA.id,{trasGuardar:['prima_pagos']});
  openVacForm(trabId);
}
/* ---------- Visualizador de vacaciones + prima POR AÑO (Excel) ---------- */
function exportVacAnio(){
  const anio=vacAnioSel();
  const act=WORKERS.filter(w=>w.estatus==='ACTIVO').slice().sort((a,b)=>(a.no_trab||9e9)-(b.no_trab||9e9));
  if(!act.length){toast('No hay trabajadores activos.','err');return;}
  const rows=[],styles=[];
  rows.push([`VACACIONES GOZADAS EN ${anio} · SALDO Y PRIMA VIGENTES AL ${new Date().toLocaleDateString('es-MX')} — ${OBRA.nombre}`]);styles.push(ST.title);
  rows.push(['NO.','TRABAJADOR','ANTIGÜEDAD','DERECHO VIGENTE','GOZADOS EN '+anio,'SALDO VIGENTE','VIGENCIA','PRIMA VIGENTE','PAGADO DE ESA PRIMA','FALTA DE ESA PRIMA','LÍMITE PAGO']);styles.push(ST.head);
  const rs=[ST.cellC,ST.cell,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cellC];
  act.forEach(w=>{
    const s=saldoVac(w),gz=gozadosEnAnio(w,anio),pr=primaVac(w);
    rows.push([w.no_trab??'',fullName(w),s.anios+' años',s.derecho,gz,s.saldo,fmtD(s.vigencia),pr.total,pr.pagado,pr.falta,fmtD(pr.limite)]);styles.push(rs);
  });
  const ws=buildSheet(rows,styles,[6,28,11,8,12,7,12,13,11,11,12],[{s:{r:0,c:0},e:{r:0,c:10}}],[{hpt:24},{hpt:26}]);
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:1,c:0},e:{r:1+act.length,c:10}})};
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'VACACIONES '+anio);
  dl(wb,`VACACIONES_PRIMA_${anio}_${OBRA.nombre.slice(0,14).replace(/\s+/g,'_')}_${today()}.xlsx`);
  toast(`Excel generado: gozados de ${anio}; saldo y prima del periodo vigente.`,'ok');
}
/* ---------- IMPORTAR VACACIONES DESDE EXCEL (control de vacaciones) ----------
   Lee todas las hojas del "CONTROL DE VACACIONES", ubica a cada quien por RFC y compara, por periodo de aniversario, los
   días gozados del Excel contra los que ya tiene el sistema. Sólo registra la DIFERENCIA, como ajuste de saldo: ni repite
   lo capturado a mano ni ignora una corrección del mismo periodo. Lo que no se pudo leer se enlista con su renglón y su
   motivo. Nada se guarda sin confirmar. */
let VACIMP={personas:[],noLeidos:[]};
function openImportVac(){
  if(!exigeEdicion())return;
  modal(`
    <div class="m-head"><h2>⬆ Importar vacaciones (Excel)</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px;font-size:12.5px">Sube el <b>Control de Vacaciones</b>. Se busca a cada quien por <b>RFC</b> y se comparan sus <b>días gozados</b> de cada periodo con los que ya están en el sistema. Sólo se registra lo que falta, y lo verás <b>antes de guardar</b>.</p>
      <div><input type="file" data-sin-guardar id="vi-file" accept=".xlsx,.xls" aria-label="Archivo del control de vacaciones" onchange="parseImportVac(this)"></div>
      <div id="vi-prev" style="margin-top:14px;max-height:56vh;overflow:auto"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn dark hide" id="vi-btn" onclick="unaVez(this,applyImportVac)">Registrar</button>
    </div>`,'lg');
}
/* convierte una celda a ISO (Date de xlsx con cellDates, número de serie de Excel, dd/mm/aaaa, aaaa-mm-dd o «5 ENERO 2026») */
function celdaAiso(v){
  const real=(y,m,d)=>{const x=new Date(Date.UTC(y,m-1,d));return y>=1950&&y<=2100&&x.getUTCFullYear()===y&&x.getUTCMonth()===m-1&&x.getUTCDate()===d?x.toISOString().slice(0,10):null;};
  if(v instanceof Date && !isNaN(v)) return real(v.getFullYear(),v.getMonth()+1,v.getDate());
  if(typeof v==='number')return v>18000&&v<74000?new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000).toISOString().slice(0,10):null;
  const s=String(v||'').trim();
  let m=s.match(/^(\d{4})-(\d{2})-(\d{2})(?!\d)/); if(m)return real(+m[1],+m[2],+m[3]);
  m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})$/);
  if(m)return real(+m[3]+(m[3].length===2?2000:0),+m[2],+m[1]);
  m=s.toUpperCase().match(/^(\d{1,2})[\s\/\-]+(?:DE\s+)?([A-Z]{3,10})\.?[\s\/\-]+(?:DE(?:L)?\s+)?(\d{4})$/);
  if(m){const i=['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'].indexOf(m[2].slice(0,3));return i<0?null:real(+m[3],i+1,+m[1]);}
  return null;
}
/* Días gozados de una celda: número completo, vacío, o el motivo por el que no se puede usar. Nunca se redondea. */
function vacDiasCelda(v){
  const s=String(v??'').trim();if(!s||/^[-–—.]+$/.test(s))return {dias:0};
  const m=s.replace(',','.').match(/^(-?\d+(?:\.\d+)?)\s*(?:D[IÍ]AS?)?\.?$/i);
  if(!m)return {motivo:`«${s.slice(0,30)}» no es un número de días`};
  const n=Number(m[1]);
  if(n<0)return {motivo:`trae ${n} días`};
  if(!Number.isInteger(n))return {motivo:`trae ${n} días y el sistema sólo guarda días completos`};
  return n>60?{motivo:`trae ${n} días en un solo periodo`}:{dias:n};
}
/* Lectura del archivo, sin tocar la base: renglones utilizables y todo lo que se quedó fuera, con hoja, fila y motivo. */
function vacLeerHojas(hojas){
  const norm=r=>String(r||'').toUpperCase().replace(/[^A-ZÑ&0-9]/g,''),filas=[],noLeidos=[];let conEncabezado=0;
  for(const h of hojas){
    // la fila de encabezados REAL es la que contiene "DÍAS GOZADOS" (así no se confunde con el "RFC: XXX" del membrete)
    const hIdx=h.filas.findIndex(r=>r.some(c=>/D[IÍ]AS\s*GOZADOS/i.test(String(c))));
    if(hIdx<0){if(h.filas.some(r=>r.some(c=>String(c).trim())))noLeidos.push({hoja:h.nombre,fila:'',quien:'Toda la hoja',motivo:'no tiene la columna «DÍAS GOZADOS»'});continue;}
    const H=h.filas[hIdx].map(c=>String(c).toUpperCase().replace(/\s+/g,' ').trim());
    const iRfc=H.findIndex(x=>/^R\.?\s*F\.?\s*C\.?$/.test(x)),iNom=H.findIndex(x=>x.includes('NOMBRE'));
    // cada bloque de vacaciones: columna DÍAS GOZADOS; su periodo (fecha) está 2 columnas antes
    const cols=H.map((x,i)=>/D[IÍ]AS GOZADOS/.test(x)?i:-1).filter(i=>i>=0);
    if(iRfc<0){noLeidos.push({hoja:h.nombre,fila:hIdx+1,quien:'Toda la hoja',motivo:'no tiene la columna R.F.C.'});continue;}
    conEncabezado++;
    for(let i=hIdx+1;i<h.filas.length;i++){
      const r=h.filas[i],rfc=norm(r[iRfc]),nombre=String(iNom>=0?r[iNom]||'':'').trim().toUpperCase(),quien=nombre||rfc||'(sin nombre)',fuera=motivo=>noLeidos.push({hoja:h.nombre,fila:i+1,quien,motivo});
      const periodos=[];
      for(const gc of cols){
        const d=vacDiasCelda(r[gc]);if(!d.motivo&&!d.dias)continue;
        if(rfc.length<10&&!nombre)continue; // renglón de totales
        if(d.motivo){fuera(d.motivo);continue;}
        const iso=celdaAiso(r[gc-2]);
        if(!iso){fuera(`${d.dias} día(s) con periodo «${String(r[gc-2]??'').trim().slice(0,30)||'vacío'}», que no es una fecha`);continue;}
        periodos.push({iso,dias:d.dias});
      }
      if(!periodos.length)continue;
      if(rfc.length<10){fuera(rfc?`el RFC «${rfc}» está incompleto`:'no trae RFC');continue;}
      filas.push({hoja:h.nombre,fila:i+1,rfc,nombre,periodos});
    }
  }
  return {filas,noLeidos,conEncabezado};
}
/* Periodo de aniversario al que pertenece una fecha del Excel. El control suele traer la fecha del aniversario; una diferencia
   de pocos días (capturaron la víspera) se toma como ese mismo aniversario. */
function vacPeriodoDe(inicio,iso){
  if(!/^\d{4}-\d\d-\d\d$/.test(inicio||''))return null;
  const [y,m,d]=inicio.split('-').map(Number),aniv=n=>new Date(Date.UTC(y+n,m-1,d)).toISOString().slice(0,10),dias=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
  let n=Number(iso.slice(0,4))-y;if(aniv(n)>iso)n--;
  if(dias(iso,aniv(n+1))<=15)n++;
  return n<0?null:{n,desde:aniv(n),hasta:aniv(n+1)};
}
/* Por persona y periodo: Excel, sistema y diferencia. Las vacaciones de todas sus fichas (otro centro o ficha anterior) cuentan. */
function vacComparar(leido,fichas,vacaciones,obraActual){
  const norm=r=>String(r||'').toUpperCase().replace(/[^A-ZÑ&0-9]/g,''),noLeidos=[...leido.noLeidos],porRfc=new Map(),personas=[];
  for(const f of leido.filas){if(!porRfc.has(f.rfc))porRfc.set(f.rfc,[]);porRfc.get(f.rfc).push(f);}
  const orden=w=>(w.estatus==='ACTIVO'?0:w.estatus==='BAJA'?2:1)*2+(w.obra_id===obraActual?0:1);
  for(const [rfc,filas] of porRfc){
    const candidatos=fichas.filter(w=>norm(w.rfc)===rfc).sort((a,b)=>orden(a)-orden(b)||String(iniAntig(b)||'').localeCompare(String(iniAntig(a)||'')));
    if(!candidatos.length){for(const f of filas)noLeidos.push({hoja:f.hoja,fila:f.fila,quien:f.nombre||rfc,motivo:`el RFC ${rfc} no está en el sistema`});continue;}
    const p={rfc,filas,candidatos,w:candidatos[0],periodos:[],sel:false};vacArmarPersona(p,vacaciones,noLeidos);if(p.periodos.length)personas.push(p);
  }
  return {personas,noLeidos};
}
function vacArmarPersona(p,vacaciones,noLeidos=[]){
  const ids=new Set(p.candidatos.map(w=>w.id)),mapa=new Map(),inicio=String(iniAntig(p.w)||'').slice(0,10);
  for(const f of p.filas)for(const x of f.periodos){
    const per=vacPeriodoDe(inicio,x.iso);
    if(!per){noLeidos.push({hoja:f.hoja,fila:f.fila,quien:fullName(p.w),motivo:`el periodo ${fmtD(x.iso)} es anterior a su fecha de ingreso (${fmtD(inicio)||'sin fecha'})`});continue;}
    if(per.desde>today()){noLeidos.push({hoja:f.hoja,fila:f.fila,quien:fullName(p.w),motivo:`el periodo del ${fmtD(x.iso)} todavía no empieza; revisa el año`});continue;}
    const y=mapa.get(per.desde);
    // El mismo periodo dos veces (otra hoja u otro renglón) no se suma: podría ser la misma captura.
    if(y&&y.fila!==f){noLeidos.push({hoja:f.hoja,fila:f.fila,quien:fullName(p.w),motivo:`el periodo ${fmtD(per.desde)} ya venía en ${y.fila.hoja}, fila ${y.fila.fila}; se usó el primero`});continue;}
    if(y)y.excel+=x.dias;else mapa.set(per.desde,{...per,excel:x.dias,fila:f});
  }
  p.periodos=[...mapa.values()].sort((a,b)=>b.desde.localeCompare(a.desde)).map(x=>{
    const sistema=vacaciones.filter(v=>ids.has(v.trabajador_id)&&v.activo!==false&&v.tipo==='VACACIONES'&&String(v.fecha_inicio).slice(0,10)>=x.desde&&String(v.fecha_inicio).slice(0,10)<x.hasta).reduce((s,v)=>s+(Number(v.dias)||0),0);
    const corresponden=diasVacaciones(Math.max(1,x.n));
    return {...x,sistema,diferencia:x.excel-sistema,revisar:x.excel>corresponden?`el Excel trae ${x.excel} días y por ley le corresponden ${corresponden}`:''};
  });
  // Lo que no cuadra se enseña con su motivo y no se registra si nadie lo marca.
  const otro=typeof simNombre==='function'?p.filas.find(f=>f.nombre&&simNombre(f.nombre,fullName(p.w))<.6):null;
  p.revisar=[otro?`el Excel dice «${otro.nombre}» y ese RFC es de ${fullName(p.w)}`:'',...p.periodos.filter(x=>x.revisar&&x.diferencia>0).map(x=>`periodo ${fmtD(x.desde)}: ${x.revisar}`)].filter(Boolean);
  p.sel=!p.revisar.length&&p.periodos.some(x=>x.diferencia>0);return p;
}
async function parseImportVac(inp){
  const file=inp.files[0]; if(!file)return;
  $('vi-btn').classList.add('hide');VACIMP={personas:[],noLeidos:[]};
  $('vi-prev').innerHTML=skeletonRows(6,'1.5fr 1fr 1fr 1fr','Leyendo el control de vacaciones...');
  let hojas; try{const wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:true});hojas=wb.SheetNames.map(nombre=>({nombre,filas:XLSX.utils.sheet_to_json(wb.Sheets[nombre],{header:1,raw:true,defval:'',blankrows:true})}));}catch(e){$('vi-prev').innerHTML='<div class="empty">No pude leer el archivo. ¿Es un Excel válido?</div>';return;}
  const leido=vacLeerHojas(hojas);
  if(!leido.conEncabezado){$('vi-prev').innerHTML='<div class="empty">No encontré una hoja con las columnas «R.F.C.» y «DÍAS GOZADOS».</div>';return;}
  const [fichas,vac]=await Promise.all([leerPorEmpresa('trabajadores','*',q=>q.eq('eliminado',false)),leerPorEmpresa('vacaciones','id,trabajador_id,fecha_inicio,dias,tipo,activo',q=>q.eq('activo',true))]);
  const fallo=fichas.error||vac.error;if(fallo){$('vi-prev').innerHTML=`<div class="empty">No se pudo comparar con el sistema: ${esc(typeof textoError==='function'?textoError(fallo):fallo.message)}. No se registró nada.</div>`;return;}
  VACIMP={...vacComparar(leido,fichas.data,vac.data,OBRA?.id),vac:vac.data};
  renderImportVac();
}
function vacElegirFicha(i,id){
  const p=VACIMP.personas[i];p.w=p.candidatos.find(w=>w.id===id)||p.w;vacArmarPersona(p,VACIMP.vac);renderImportVac();
}
function renderImportVac(){
  const P=VACIMP.personas,N=VACIMP.noLeidos,centro=w=>OBRAS.find(o=>o.id===w.obra_id)?.nombre||'otro centro';
  const van=P.filter(p=>p.sel),dias=van.reduce((s,p)=>s+p.periodos.reduce((a,x)=>a+Math.max(0,x.diferencia),0),0),iguales=P.filter(p=>p.periodos.every(x=>!x.diferencia)).length,arriba=$('vi-prev').scrollTop;
  $('vi-prev').innerHTML=`
    <div style="margin-bottom:8px;font-size:12.5px"><b>${P.length}</b> persona(s) encontradas · <b>${iguales}</b> ya coinciden · <b>${P.filter(p=>p.periodos.some(x=>x.diferencia>0)).length}</b> con días por registrar${P.some(p=>p.revisar.length)?` · <b style="color:var(--amber)">${P.filter(p=>p.revisar.length).length} por revisar, sin marcar</b>`:''}${N.length?` · <b style="color:var(--amber)">${N.length} renglón(es) que no se pudieron leer</b>`:''}.</div>
    ${N.length?`<details open style="background:var(--amber-bg);border:1px solid var(--amber);border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:12.5px"><summary style="cursor:pointer"><b>No se pudo leer (${N.length})</b>: corrígelo en el Excel y vuelve a subirlo, o captúralo a mano</summary>${N.map(x=>`<div style="margin-top:4px">${esc(x.hoja)}${x.fila?`, fila ${x.fila}`:''} · <b>${esc(x.quien)}</b>: ${esc(x.motivo)}.</div>`).join('')}</details>`:''}
    ${P.map((p,i)=>{const nuevos=p.periodos.some(x=>x.diferencia>0);return `<div class="imp-row" style="grid-template-columns:26px minmax(0,1.4fr) minmax(0,2fr);align-items:start">
      <span>${nuevos?`<input type="checkbox" style="width:auto" aria-label="Registrar a ${esc(fullName(p.w))}" ${p.sel?'checked':''} onchange="VACIMP.personas[${i}].sel=this.checked;renderImportVac()">`:''}</span>
      <span><b>${esc(fullName(p.w))}</b><br><span style="color:var(--mut);font-size:11px">${esc(p.rfc)} · ${esc(centro(p.w))} · ${esc(p.w.estatus)}</span>${p.candidatos.length>1?`<br><select aria-label="Ficha en la que se registra" style="font-size:11.5px;padding:4px 6px" onchange="vacElegirFicha(${i},this.value)">${p.candidatos.map(w=>`<option value="${esc(w.id)}" ${w.id===p.w.id?'selected':''}>#${esc(w.no_trab??'—')} · ${esc(centro(w))} · ${esc(w.estatus)}</option>`).join('')}</select>`:''}</span>
      <span style="font-size:11.5px">${p.periodos.map(x=>`Periodo ${fmtD(x.desde)}: Excel <b>${x.excel}</b> · sistema <b>${x.sistema}</b> · ${x.diferencia>0?`<b style="color:var(--green)">faltan ${x.diferencia}</b>`:x.diferencia<0?`<b style="color:var(--amber)">el sistema tiene ${-x.diferencia} de más: revísalo en su ficha</b>`:'<span style="color:var(--mut)">igual</span>'}`).join('<br>')}${p.revisar.length?`<br><b style="color:var(--amber)">Por revisar:</b> ${esc(p.revisar.join('; '))}. Márcalo sólo si es correcto.`:''}</span>
    </div>`;}).join('')||'<div class="empty">No encontré días gozados que se puedan comparar.</div>'}`;
  $('vi-prev').scrollTop=arriba;
  $('vi-btn').classList.toggle('hide',!P.length);$('vi-btn').disabled=!dias;$('vi-btn').textContent=dias?`Registrar ${dias} día(s) de ${van.length} persona(s)`:P.some(p=>p.periodos.some(x=>x.diferencia>0))?'Marca a quién registrar':'No hay días por registrar';
}
async function applyImportVac(){
  const dudosos=VACIMP.personas.filter(p=>p.sel&&p.revisar.length);
  const filas=VACIMP.personas.filter(p=>p.sel).flatMap(p=>p.periodos.filter(x=>x.diferencia>0).map(x=>({quien:fullName(p.w)+' · periodo '+fmtD(x.desde),dato:{id:_uuid(),trabajador_id:p.w.id,obra_id:p.w.obra_id,tipo:'VACACIONES',origen:'IMPORTACION',
    fecha_inicio:x.desde,fecha_fin:x.desde,dias:x.diferencia,notas:`AJUSTE DE SALDO · CONTROL DE VACACIONES · EXCEL ${x.excel}, SISTEMA ${x.sistema}`,creado_por:USER.email}})));
  if(!filas.length){toast('No hay días por registrar.','err');return;}
  if(!confirm(`${dudosos.length?`REVISA: marcaste ${dudosos.length} que estaba(n) por revisar: ${dudosos.map(p=>fullName(p.w)+' ('+p.revisar.join('; ')+')').join(', ')}.\n\n`:''}¿Registrar ${filas.length} ajuste(s) de saldo por ${filas.reduce((s,f)=>s+f.dato.dias,0)} día(s) de vacaciones gozadas?`))return;
  // Entre la vista previa y el guardado alguien pudo capturar: se compara otra vez y no se registra lo que cambió.
  const hoy=await leerPorEmpresa('vacaciones','id,trabajador_id,fecha_inicio,dias,tipo,activo',q=>q.eq('activo',true));
  if(hoy.error)throw Error(hoy.error.message);
  const firma=v=>JSON.stringify(v.map(x=>[x.id,x.fecha_inicio,x.dias,x.tipo]).sort());
  if(firma(hoy.data)!==firma(VACIMP.vac)){VACIMP.vac=hoy.data;for(const p of VACIMP.personas){const sel=p.sel;vacArmarPersona(p,hoy.data);p.sel=p.sel&&sel;}renderImportVac();toast('Cambiaron las vacaciones registradas mientras revisabas. La comparación ya se actualizó: revísala y vuelve a registrar.','err');return;}
  markWrite();
  const mal=[];let ok=0;const insertar=async l=>{const {error}=await sb.from('vacaciones').insert(l.map(f=>f.dato));return error&&error.code!=='23505'?textoNoGuardado(error,'','este renglón'):'';};
  for(let k=0;k<filas.length;k+=50){
    const lote=filas.slice(k,k+50);
    if(!await insertar(lote)){ok+=lote.length;continue;}
    // Un renglón con problema no tira a los demás: se intenta de uno en uno para decir exactamente cuál falló.
    for(const f of lote){const e=await insertar([f]);if(e)mal.push(f.quien+': '+e);else ok++;}
  }
  await loadObraData(OBRA.id,{trasGuardar:['vacaciones']});
  if(!mal.length){closeModal();toast(`Vacaciones importadas: ${ok} ajuste(s) de saldo.`,'ok');return;}
  VACIMP={personas:[],noLeidos:[]};if($('vi-btn'))$('vi-btn').classList.add('hide');
  if($('vi-prev'))$('vi-prev').innerHTML=`<p><b>Se registraron ${ok} de ${filas.length}.</b> Estos no se confirmaron:</p>${mal.map(x=>`<div class="kv"><span>${esc(x)}</span></div>`).join('')}<p class="fhint">Vuelve a subir el archivo: sólo se propondrá lo que sigue faltando.</p>`;
  toast(`${mal.length} registro(s) no se confirmaron. Revisa la lista.`,'err');
}
