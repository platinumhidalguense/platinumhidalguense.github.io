/* ---------- MÓDULO ANUAL: PTU (arts. 117-131 LFT) Y AGUINALDO (art. 87 LFT) ---------- */
/* ---------- DÍAS TRABAJADOS EN EL AÑO (arts. 87 y 123 LFT) -------------
   BUG CORREGIDO (04/09/2026). Antes esto era un solo tramo y se cortaba en
   la fecha_baja:
       let fin = `${anio}-12-31`;
       if (w.fecha_baja && w.fecha_baja < fin) fin = w.fecha_baja;
   Como el REINGRESO conserva a propósito la fecha_baja anterior (es su
   historial; ver doReactivar), a un reingresado se le truncaba el año en
   una baja que ya no estaba vigente y se le borraban todos los días
   trabajados DESPUÉS de volver. A quien salió el 15 de junio y regresó el
   1 de julio se le contaba enero–junio y se le tiraba julio–diciembre.

   POR QUÉ SE SUMAN LOS DOS TRAMOS — la ley habla de TIEMPO TRABAJADO EN EL
   AÑO, no de antigüedad:

     Art. 87 LFT, 2º párrafo (aguinaldo):
       "...tendrán derecho a que se les pague la parte proporcional del
        mismo, CONFORME AL TIEMPO QUE HUBIEREN TRABAJADO, cualquiera que
        fuere éste."
     Art. 123 LFT (PTU):
       "...tomando en consideración el NÚMERO DE DÍAS TRABAJADOS por cada
        uno EN EL AÑO..."
     Art. 127 fr. VII LFT (PTU de eventuales):
       "...cuando hayan trabajado SESENTA DÍAS DURANTE EL AÑO, por lo menos."

   Ese último importa mucho: quien trabajó 40 días antes de la baja y 40
   después del reingreso lleva 80 en el año y SÍ participa del reparto. Con
   el error se le contaban 40 y se le negaba un derecho.

   LA DISTINCIÓN QUE HAY QUE RESPETAR: la ANTIGÜEDAD sí se reinicia con el
   reingreso —la relación laboral anterior terminó—, y por eso vacaciones y
   prima vacacional usan iniAntig(). Los DÍAS TRABAJADOS EN EL AÑO, no: son
   los que de verdad se trabajaron, vengan de uno o de dos tramos.

   `hasta` acota el corte (para una PROVISIÓN contable se corta hoy, no a
   fin de año). Si se omite, el año completo. */
function _diasEntre(a,b){
  return Math.round((new Date(b+'T12:00')-new Date(a+'T12:00'))/86400000)+1;
}
function tramosEnAnio(w,anio,hasta){
  const ene1=`${anio}-01-01`, dic31=`${anio}-12-31`;
  const tope=(hasta&&hasta<dic31)?hasta:dic31;
  const alta=w&&w.fecha_alta?String(w.fecha_alta):null;
  if(!alta||alta>dic31)return {dias:0,tramos:[],aviso:null};
  const baja=w.fecha_baja?String(w.fecha_baja):null;
  const rei =w.fecha_reingreso?String(w.fecha_reingreso):null;
  let crudos, aviso=null;
  if(rei&&baja&&baja<rei){
    // Caso normal de reingreso: la baja es la ANTERIOR. Dos tramos.
    crudos=[[alta,baja,'1er periodo'],[rei,tope,'tras el reingreso']];
  }else if(rei&&baja){
    /* Le volvieron a dar de baja DESPUÉS de reingresar. La primera baja se
       perdió: `fecha_baja` es una sola columna y doBaja la sobrescribe, así
       que no se sabe cuándo terminó el primer tramo. Se cuenta corrido y se
       avisa, porque inventar un hueco sería inventar días que no sabemos.
       Art. 18 LFT: en caso de duda, lo más favorable al trabajador. */
    crudos=[[alta,baja,'alta a baja']]; aviso='NO_SE_CONOCE_LA_BAJA_ANTERIOR';
  }else if(rei){
    crudos=[[alta,tope,'alta a la fecha']]; aviso='REINGRESO_SIN_BAJA_REGISTRADA';
  }else{
    crudos=[[alta,baja||tope,baja?'alta a baja':'alta a la fecha']];
  }
  const tramos=[];
  crudos.forEach(([a,b,etq])=>{
    const i=a>ene1?a:ene1, f=(b&&b<tope)?b:tope;   // recortado al año y al corte
    if(!f||f<i)return;
    const d=_diasEntre(i,f);
    if(d>0)tramos.push({ini:i,fin:f,dias:d,etiqueta:etq});
  });
  /* Tope: el año no puede dar más de 365 días de proporción. Se divide entre
     365 fijos, que es la convención de nómina en México y hace que un año
     completo dé exactamente los 15 días del art. 87. */
  const suma=tramos.reduce((s,t)=>s+t.dias,0);
  return {dias:Math.min(365,Math.max(0,suma)),tramos,aviso};
}
function diasEnAnio(w,anio,hasta){return tramosEnAnio(w,anio,hasta).dias;}
/* Aguinaldo: sólo cuenta el ciclo vigente. A quien reingresó, el tramo anterior ya se le liquidó en el finiquito de esa baja
   (docs/AGUINALDO_CICLO_VIGENTE.md), igual que en la corrida. `previo` se muestra para que se vea por qué no suma. */
function cicloAguinaldo(w,anio,hasta){
  const t=tramosEnAnio(w,anio,hasta),u=t.tramos.at(-1);
  return {dias:u?Math.min(365,u.dias):0,vigente:u||null,previo:t.tramos.length>1?t.tramos[0]:null,aviso:t.aviso};
}
function renderAnualView(){
  if(!$('anual-cards'))return;
  const anio=Number(today().slice(0,4));
  const act=WORKERS.filter(w=>w.estatus==='ACTIVO');
  /* La tarjeta dice "corte hoy" y ahora de verdad corta hoy. Antes pasaba
     el año completo, así que una provisión de septiembre ya traía dentro
     octubre, noviembre y diciembre: no era lo devengado, era el cierre
     proyectado. Una provisión contable es lo ACUMULADO a la fecha. */
  const prov=act.reduce((s,w)=>s+(Number(w.sd)||0)*15*(cicloAguinaldo(w,anio,today()).dias/365),0);
  const p=CFGEMP['ptu_ultimo']?.empresas?.[EMPRESA_ACTIVA]||null;
  $('anual-cards').innerHTML=`
    <div class="stat b"><div class="n">$${money(prov)}</div><div class="l">Provisión de aguinaldo ${anio} a hoy: activos de este centro, 15 días, antes de ISR</div></div>
    <div class="stat g"><div class="n">${p?'$'+money(p.repartido):'—'}</div><div class="l">${p?`PTU ${esc(p.anio)} de ${esc(razonSocialEmpresa(EMPRESA_ACTIVA))}, guardada el ${fmtD(p.fecha)}`:'PTU: sin reparto guardado de '+esc(razonSocialEmpresa(EMPRESA_ACTIVA))}</div></div>`;
  const el=$('anual-ag-estado'),obra=OBRA?.id||'',ca=window.PLATINUM_CONCILIADOR_AGUINALDO;
  if(el&&ca?.estadoCentro){if(el.dataset.obra!==obra)el.textContent='';el.dataset.obra=obra;ca.estadoCentro().then(t=>{if(t!=null&&el.dataset.obra===OBRA?.id)el.textContent=t;}).catch(()=>{});}
}
/* ===== PTU =====
   El 10% de la renta gravable es de TODA la razón social: siempre se carga la empresa completa y el centro sólo filtra lo que
   se ve o se imprime. El salario es el que había en el ejercicio (historial de salarios), no el de hoy. El resultado se guarda
   por empresa y año (control_ptu) y se recalcula en cuanto se toca un dato: pantalla, guardado y Excel llevan los mismos importes. */
const PTU_CLASES=[['TRABAJADOR','Trabajador'],['CONFIANZA','De confianza'],['GENERAL','Director o gerente general']];
const ptuCentavos=v=>Math.round((Number(v)||0)*100);
/* Reparte `total` centavos en proporción a `pesos` (enteros). Los centavos que sobran van a las fracciones mayores: la suma da exacto. */
function ptuProrratear(total,pesos){
  const T=BigInt(total),P=pesos.map(p=>BigInt(Math.max(0,Math.round(p)))),S=P.reduce((a,b)=>a+b,0n);
  if(S===0n)return null;
  const r=P.map((p,i)=>({i,q:T*p/S,m:T*p%S}));let falta=Number(T-r.reduce((a,x)=>a+x.q,0n));
  for(const x of [...r].sort((a,b)=>a.m===b.m?a.i-b.i:a.m>b.m?-1:1)){if(falta<=0)break;x.q+=1n;falta--;}
  return r.map(x=>Number(x.q));
}
/* Salario del ejercicio por tramos: el salario vigente de cada día trabajado según los cambios registrados. `cambios` va del 1 de
   enero del ejercicio a la fecha, en orden; el primero dice cuánto ganaba antes de cambiar. */
function ptuSalarioAnio(w,tramos,cambios){
  const cs=(cambios||[]).filter(c=>c&&c.f),inicial=cs.length?Number(cs[0].a):Number(w.sd)||0,en=f=>cs.reduce((s,c)=>c.f<=f?Number(c.d):s,inicial);
  const partes=[];
  for(const t of tramos||[]){
    const cortes=[t.ini,...cs.map(c=>c.f).filter(f=>f>t.ini&&f<=t.fin)].filter((f,i,xs)=>xs.indexOf(f)===i).sort();
    cortes.forEach((ini,i)=>{const sig=cortes[i+1];let fin=t.fin;if(sig){const d=new Date(sig+'T12:00');d.setDate(d.getDate()-1);fin=d.toISOString().slice(0,10);}
      const dias=_diasEntre(ini,fin),sd=en(ini),u=partes.at(-1);if(u&&u.sd===sd&&_diasEntre(u.fin,ini)===2){u.fin=fin;u.dias+=dias;}else partes.push({ini,fin,dias,sd});});
  }
  return {partes,sdFin:partes.length?partes.at(-1).sd:en('9999-12-31'),total:Math.round(partes.reduce((s,p)=>s+p.sd*p.dias,0)*100)/100,dias:partes.reduce((s,p)=>s+p.dias,0),cambio:cs.length>0};
}
const ptuEsEventual=w=>!/INDETERMINADO/i.test(String(w.tipo_contrato||(OBRAS.find(o=>o.id===w.obra_id)?.tipo==='OFICINA'?'TIEMPO INDETERMINADO':'OBRA DETERMINADA')));
function ptuFila(w,anio,cambios){
  const t=tramosEnAnio(w,anio),s=ptuSalarioAnio(w,t.tramos,cambios),puesto=String(w.puesto||'').toUpperCase();
  return {w,tramos:t.tramos,aviso:t.aviso,sal:s,dias:t.dias,diasFicha:t.dias,salario:null,tipo:ptuEsEventual(w)?'EVENTUAL':'PLANTA',
    clase:/\b(DIRECTOR|GERENTE|ADMINISTRADOR)\b.*\b(GENERAL|[UÚ]NICO)\b/.test(puesto)?'GENERAL':'TRABAJADOR',
    sugerida:/\b(DIRECTOR|GERENTE|ADMINISTRADOR|JEFE|RESIDENTE|SUPERINTENDENTE|SUPERVISOR|COORDINADOR|CONTADOR)\b/.test(puesto),prom:null,promDe:0,forzar:null};
}
function ptuMotivo(f){
  if(!(f.dias>0))return 'Sin días trabajados en el año';
  if(f.clase==='GENERAL')return 'Director, administrador o gerente general (art. 127 fr. I)';
  if(f.tipo==='EVENTUAL'&&f.dias<60)return 'Eventual con menos de 60 días en el año (art. 127 fr. VII)';
  return '';
}
const ptuIncluida=f=>f.dias>0&&(f.forzar==null?!ptuMotivo(f):f.forzar);
/* Salario del año antes del tope de confianza: el capturado a mano o el del historial, en proporción a los días de la fila. */
const ptuSalarioFila=f=>f.salario!=null?f.salario:f.sal.dias>0?Math.round(f.sal.total*f.dias/f.sal.dias*100)/100:Math.round((Number(f.w.sd)||0)*f.dias*100)/100;
/* Cálculo completo, en centavos enteros. Devuelve los totales y deja en cada fila sus importes. */
function ptuRepartir(filas,utilidad,noReclamada=0){
  const bolsa=Math.round(ptuCentavos(utilidad)/10)+ptuCentavos(noReclamada),xs=filas.filter(ptuIncluida);
  filas.forEach(f=>{f.r=null;});
  if(!(bolsa>0)||!xs.length)return null;
  // Art. 127 fr. II: el salario del personal de confianza se topa al del trabajador de planta mejor pagado (o, si no hay de planta, al mejor pagado que no sea de confianza) más 20%.
  const base=xs.filter(f=>f.clase==='TRABAJADOR'),planta=base.filter(f=>f.tipo==='PLANTA'),ref=planta.length?planta:base,mayor=ref.reduce((m,f)=>Math.max(m,f.sal.sdFin),0),topeSD=mayor>0?Math.round(mayor*120)/100:null;
  const sal=xs.map(f=>{const s=ptuSalarioFila(f);if(f.clase!=='CONFIANZA'||topeSD==null)return s;
    if(f.salario!=null||!f.sal.dias)return Math.min(s,Math.round(topeSD*f.dias*100)/100);
    return Math.round(f.sal.partes.reduce((t,p)=>t+Math.min(p.sd,topeSD)*p.dias,0)*f.dias/f.sal.dias*100)/100;});
  const mitad=Math.floor(bolsa/2),pd=ptuProrratear(mitad,xs.map(f=>f.dias)),ps=ptuProrratear(bolsa-mitad,sal.map(ptuCentavos));
  if(!pd||!ps)return null;
  let repartido=0,topados=0;
  xs.forEach((f,i)=>{
    // Art. 127 fr. VIII: tres meses de salario o el promedio de la PTU de los últimos tres años, lo que más favorezca.
    const meses=ptuCentavos(f.sal.sdFin*90),prom=ptuCentavos(f.prom),tope=Math.max(meses,prom),bruto=pd[i]+ps[i],final=Math.min(bruto,tope);
    f.r={dias:pd[i]/100,salarios:ps[i]/100,base:sal[i],limitado:sal[i]<ptuSalarioFila(f),bruto:bruto/100,tope:tope/100,topePor:prom>meses?'promedio de 3 años':'3 meses',final:final/100,topado:final<bruto};
    repartido+=final;if(final<bruto)topados++;
  });
  return {bolsa:bolsa/100,repartido:repartido/100,excedente:(bolsa-repartido)/100,participan:xs.length,topados,topeSD,topeDePlanta:planta.length>0,confianza:xs.filter(f=>f.clase==='CONFIANZA').length};
}
async function ptuServidor(accion,datos){const {data,error}=await sb.rpc('control_ptu',{p_accion:accion,p_datos:datos});if(error)throw Object.assign(Error(error.message||'No se pudo consultar el reparto'),{code:error.code});return data;}
async function openPTU(){
  const anio=Number(today().slice(0,4))-1;
  window._PTU=null;
  modal(`
    <div class="m-head"><h2>🪙 Reparto de utilidades (PTU)</h2><button class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div>
    <div class="m-body" id="ptu">
      <details style="background:var(--blue-bg);border-radius:8px;padding:10px 14px;font-size:12.5px;margin-bottom:12px;line-height:1.6"><summary><b>Cómo se reparte</b> (arts. 117 a 131 LFT)</summary>
        Se reparte el <b>10% de la renta gravable</b> de la declaración anual entre <b>toda la gente de la razón social</b>: la mitad por días trabajados y la mitad por salarios del año (art. 123), con la cuota diaria, sin tiempo extra (art. 124).
        <b>Límite por persona (art. 127 fr. VIII):</b> tres meses de salario o el promedio de su PTU de los últimos tres años, lo que más le favorezca.
        <b>Confianza (fr. II):</b> su salario cuenta hasta el del trabajador de planta mejor pagado más 20%.
        <b>No participan:</b> director, administrador y gerente general (fr. I) ni eventuales con menos de 60 días en el año (fr. VII). Quien ya se dio de baja sí participa.
        <b>Pago:</b> dentro de los 60 días siguientes a la fecha en que deba pagarse el impuesto anual (a más tardar el 30 de mayo).</details>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div><label for="ptu-anio">Año de la utilidad</label><input id="ptu-anio" type="number" value="${anio}"></div>
        <div><label for="ptu-utilidad">Renta gravable de la declaración anual ($)</label><input id="ptu-utilidad" type="number" min="0" step="0.01" placeholder="De toda la empresa"></div>
        <div><label for="ptu-noreclamada">PTU no cobrada del año anterior ($)</label><input id="ptu-noreclamada" type="number" min="0" step="0.01" placeholder="Opcional" title="Art. 122: lo que nadie reclamó el año pasado se suma al reparto de este año"></div>
      </div>
      <div id="ptu-avisos" role="status" style="margin-top:10px"></div>
      <div id="ptu-tot" style="margin-top:10px"></div>
      <div id="ptu-filtros"></div>
      <div id="ptu-tabla"></div>
    </div>
    <div class="m-foot" style="z-index:6">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn hide" id="ptu-guardar" onclick="ptuGuardar()">💾 Guardar reparto</button>
      <button class="btn dark hide" id="ptu-exp" onclick="ptuExportar()">⬇ Excel para firmas</button>
    </div>`,'lg');
  const el=$('ptu');
  el.addEventListener('input',e=>{if(e.target.id==='ptu-utilidad'||e.target.id==='ptu-noreclamada')ptuPintarImportes();else if(e.target.id==='ptu-buscar'){if(window._PTU){window._PTU.buscar=e.target.value;ptuPintarFilas();}}else if(e.target.dataset.ptu)ptuEditar(e.target);});
  el.addEventListener('change',e=>{if(e.target.id==='ptu-anio')ptuCargar();else if(['ptu-centro','ptu-ver'].includes(e.target.id)){if(window._PTU){window._PTU[e.target.id==='ptu-centro'?'centro':'ver']=e.target.value;ptuPintarFilas();}}});
  await ptuCargar();
}
async function ptuCargar(){
  const anio=parseInt($('ptu-anio')?.value,10),empresa=EMPRESA_ACTIVA,turno=window._PTUTURNO=(window._PTUTURNO||0)+1,vale=()=>turno===window._PTUTURNO&&!!$('ptu')&&empresa===EMPRESA_ACTIVA;
  const cambiosAntes=window._PTU;window._PTU=null;['ptu-tot','ptu-filtros','ptu-tabla'].forEach(k=>{$(k).innerHTML='';});['ptu-guardar','ptu-exp'].forEach(k=>$(k).classList.add('hide'));
  if(!(anio>=2000&&anio<=Number(today().slice(0,4)))){$('ptu-avisos').innerHTML='<p style="color:var(--red)">Escribe el año de la utilidad que se reparte.</p>';return;}
  if(cambiosAntes&&cambiosAntes.anio!==anio){$('ptu-utilidad').value='';$('ptu-noreclamada').value='';}
  $('ptu-avisos').innerHTML='<p class="fhint">Leyendo a las personas y sus salarios de '+anio+'…</p>';
  try{
    const [info,{data,error}]=await Promise.all([ptuServidor('ABRIR',{empresa_codigo:empresa,ejercicio:anio}),leerPorEmpresa('trabajadores','*',q=>q.eq('eliminado',false))]);
    if(!vale())return;
    if(error)throw Error(error.message);
    if(!info.completo){$('ptu-avisos').innerHTML=`<p style="color:var(--red)"><b>Tu usuario ve ${info.centros_visibles} de ${info.centros} centros de ${esc(razonSocialEmpresa(empresa))}.</b> La utilidad se reparte entre toda la empresa: pide que la calcule quien ve todos los centros.</p>`;return;}
    const filas=(data||[]).filter(w=>w.estatus!=='PENDIENTE').map(w=>ptuFila(w,anio,info.salarios?.[w.id])).filter(f=>f.dias>0||(info.guardado?.personas||[]).some(p=>p.id===f.w.id&&p.incluir));
    if(!filas.length){$('ptu-avisos').innerHTML=`<p>Nadie de ${esc(razonSocialEmpresa(empresa))} tiene días trabajados en ${anio}.</p>`;return;}
    const centro=w=>OBRAS.find(o=>o.id===w.obra_id)?.nombre||'';
    filas.sort((a,b)=>centro(a.w).localeCompare(centro(b.w),'es')||(a.w.no_trab||9e9)-(b.w.no_trab||9e9));
    // Promedio de PTU de los tres años anteriores, si esos repartos se guardaron aquí; si no, se captura.
    for(const f of filas){const v=Object.values(info.previos||{}).map(p=>p[f.w.id]).filter(x=>x!=null).map(Number);if(v.length){f.prom=Math.round(v.reduce((a,b)=>a+b,0)/v.length*100)/100;f.promDe=v.length;}}
    const g=info.guardado;
    if(g){
      $('ptu-utilidad').value=g.utilidad;$('ptu-noreclamada').value=Number(g.no_reclamada)||'';
      const de=new Map(g.personas.map(p=>[p.id,p]));
      for(const f of filas){const p=de.get(f.w.id);if(!p){f.nueva=true;continue;}
        f.tipo=p.tipo||f.tipo;f.clase=p.clase||f.clase;f.forzar=p.forzar??null;if(p.dias_manual){f.dias=Number(p.dias);f.diasManual=true;}if(p.salario_manual)f.salario=Number(p.salario);if(p.prom!=null)f.prom=Number(p.prom);}
    }
    window._PTU={empresa,anio,info,filas,centro:'',ver:'TODOS',buscar:'',calc:null};
    const centros=[...new Set(filas.map(f=>f.w.obra_id))].map(id=>OBRAS.find(o=>o.id===id)).filter(Boolean).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
    $('ptu-filtros').innerHTML=`<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin:10px 0"><div><label for="ptu-buscar">Buscar persona</label><input id="ptu-buscar" type="search" placeholder="Nombre o número"></div>
      <div><label for="ptu-centro">Ver e imprimir el centro</label><select id="ptu-centro"><option value="">Todos (${centros.length})</option>${centros.map(o=>`<option value="${esc(o.id)}">${esc(o.nombre)}</option>`).join('')}</select></div>
      <div><label for="ptu-ver">Mostrar</label><select id="ptu-ver"><option value="TODOS">Todas las personas</option><option value="SI">Las que participan</option><option value="NO">Las que no participan</option><option value="TOPE">Con límite aplicado</option><option value="REVISAR">Por revisar</option></select></div></div>`;
    ptuPintarFilas();
  }catch(e){if(vale())$('ptu-avisos').innerHTML=`<p style="color:var(--red)">No se pudo leer: ${esc(textoError(e))}</p><button class="btn" onclick="ptuCargar()">Reintentar</button>`;}
}
const ptuPorRevisar=f=>!!(f.aviso||f.nueva||(f.sugerida&&f.clase==='TRABAJADOR')||(ptuIncluida(f)&&!(ptuSalarioFila(f)>0)));
function ptuVisibles(){
  const s=window._PTU;if(!s)return [];const q=padronTextoBusqueda(s.buscar);
  return s.filas.filter(f=>(!s.centro||f.w.obra_id===s.centro)&&(!q||padronTextoBusqueda(fullName(f.w)).includes(q)||String(f.w.no_trab??'')===q)
    &&(s.ver==='TODOS'||(s.ver==='SI'?ptuIncluida(f):s.ver==='NO'?!ptuIncluida(f):s.ver==='TOPE'?!!f.r?.topado:ptuPorRevisar(f))));
}
function ptuNotas(f){
  const s=window._PTU,n=[],m=ptuMotivo(f);
  if(!ptuIncluida(f))n.push(['mut','No participa: '+(m||'se quitó a mano')]);else if(m)n.push(['amber','Se incluyó a mano: '+m]);
  if(f.nueva)n.push(['amber','No estaba en el reparto guardado']);
  if(f.sugerida&&f.clase==='TRABAJADOR')n.push(['amber','Revisa si es de confianza ('+f.w.puesto+')']);
  if(f.tramos.length>1)n.push(['mut',f.tramos.map(t=>t.etiqueta+': '+t.dias+' d').join(' + ')]);
  if(f.aviso)n.push(['amber',f.aviso==='NO_SE_CONOCE_LA_BAJA_ANTERIOR'?'Reingresó y volvió a causar baja: los días van corridos, revísalos':'Reingreso sin baja registrada: los días van corridos, revísalos']);
  if(f.diasManual)n.push(['mut','Días capturados a mano (la ficha da '+f.diasFicha+')']);
  if(f.salario!=null)n.push(['mut','Salario del año capturado a mano']);
  else if(f.sal.partes.length>1)n.push(['mut','Salario: '+f.sal.partes.map(p=>'$'+money(p.sd)+' × '+p.dias+' d').join(' + ')]);
  else if(f.sal.cambio)n.push(['mut','Salario de '+s.anio+': $'+money(f.sal.sdFin)+' diarios (hoy $'+money(f.w.sd)+')']);
  if(f.r?.limitado)n.push(['mut','Confianza: su salario cuenta hasta $'+money(s.calc.topeSD)+' diarios']);
  if(f.r?.topado)n.push(['amber','Límite de '+f.r.topePor+': $'+money(f.r.tope)+' (le tocaban $'+money(f.r.bruto)+')']);
  return n.map(([c,t])=>`<div style="font-size:11px;color:var(--${c})">${esc(t)}</div>`).join('');
}
function ptuPintarFilas(){
  const s=window._PTU;if(!s||!$('ptu-tabla'))return;ptuCalcular();const xs=ptuVisibles(),num='width:92px;text-align:right';
  $('ptu-tabla').innerHTML=ctrlTabla(['Participa','Persona','Contrato','Clasificación','Días','Salario del año','Promedio PTU 3 años','PTU que le toca'],xs.map(f=>{const i=s.filas.indexOf(f),n='de '+fullName(f.w);return `<tr data-ptu-fila="${i}">
    <td style="text-align:center"><input type="checkbox" style="width:auto" data-ptu="incluir" data-i="${i}" ${ptuIncluida(f)?'checked':''} aria-label="Participa ${esc(fullName(f.w))}"></td>
    <td style="min-width:220px"><b>${esc(f.w.no_trab!=null?'#'+f.w.no_trab+' ':'')}${esc(fullName(f.w))}</b>${f.w.estatus!=='ACTIVO'?` <span class="badge ${esc(f.w.estatus)}">${esc(f.w.estatus)}</span>`:''}<div style="font-size:11px;color:var(--mut)">${esc(OBRAS.find(o=>o.id===f.w.obra_id)?.nombre||'')} · ${esc(f.w.puesto||'Sin puesto')}</div><div data-ptu-notas="${i}">${ptuNotas(f)}</div></td>
    <td><select data-ptu="tipo" data-i="${i}" style="min-width:104px" aria-label="Contrato ${esc(n)}"><option value="PLANTA" ${f.tipo==='PLANTA'?'selected':''}>De planta</option><option value="EVENTUAL" ${f.tipo==='EVENTUAL'?'selected':''}>Eventual</option></select></td>
    <td><select data-ptu="clase" data-i="${i}" style="min-width:128px" aria-label="Clasificación ${esc(n)}">${PTU_CLASES.map(([k,t])=>`<option value="${k}" ${f.clase===k?'selected':''}>${t}</option>`).join('')}</select></td>
    <td><input type="number" min="0" max="366" step="1" style="width:70px;text-align:right" data-ptu="dias" data-i="${i}" value="${f.dias}" aria-label="Días ${esc(n)}"></td>
    <td><input type="number" min="0" step="0.01" style="${num};width:112px" data-ptu="salario" data-i="${i}" value="${ptuSalarioFila(f).toFixed(2)}" aria-label="Salario del año ${esc(n)}"></td>
    <td><input type="number" min="0" step="0.01" style="${num}" data-ptu="prom" data-i="${i}" value="${f.prom??''}" placeholder="—" aria-label="Promedio de PTU de tres años ${esc(n)}" title="${f.promDe?'Promedio de '+f.promDe+' año(s) guardado(s) aquí':'Lo que recibió en promedio los últimos tres años'}"></td>
    <td style="text-align:right;white-space:nowrap"><b data-ptu-final="${i}">${f.r?'$'+money(f.r.final):'—'}</b></td></tr>`;}),'Nadie con ese filtro.');
  ptuPintarTotales();
}
function ptuEditar(el){
  const s=window._PTU,f=s?.filas[Number(el.dataset.i)];if(!f)return;const k=el.dataset.ptu,v=el.value,n=v===''?null:Number(v);
  if(k==='incluir'){f.forzar=el.checked===!ptuMotivo(f)?null:el.checked;if(!(f.dias>0))el.checked=false;}
  else if(k==='tipo'||k==='clase'){f[k]=v;f.forzar=null;}
  else if(n!=null&&!(Number.isFinite(n)&&n>=0))return;
  else if(k==='dias'){f.dias=Math.min(366,Math.floor(n||0));f.diasManual=f.dias!==f.diasFicha;}
  else if(k==='salario')f.salario=n==null?null:Math.round(n*100)/100;
  else if(k==='prom'){f.prom=n;f.promDe=0;}
  const fila=el.closest('tr');
  ptuPintarImportes();
  if(fila){const c=fila.querySelector('[data-ptu="incluir"]');if(c)c.checked=ptuIncluida(f);if(k==='dias'&&f.salario==null){const x=fila.querySelector('[data-ptu="salario"]');if(x)x.value=ptuSalarioFila(f).toFixed(2);}}
}
/* Recalcula y actualiza importes y notas sin volver a dibujar los campos que se están escribiendo. */
function ptuPintarImportes(){
  const s=window._PTU;if(!s||!$('ptu-tabla'))return;ptuCalcular();
  $('ptu-tabla').querySelectorAll('[data-ptu-final]').forEach(b=>{const f=s.filas[Number(b.dataset.ptuFinal)];b.textContent=f.r?'$'+money(f.r.final):'—';});
  $('ptu-tabla').querySelectorAll('[data-ptu-notas]').forEach(b=>{b.innerHTML=ptuNotas(s.filas[Number(b.dataset.ptuNotas)]);});
  ptuPintarTotales();
}
function ptuCalcular(){
  const s=window._PTU;if(!s)return null;const u=parseFloat($('ptu-utilidad').value),nr=parseFloat($('ptu-noreclamada').value)||0;
  s.utilidad=u>0?ptuCentavos(u)/100:0;s.noReclamada=nr>0?ptuCentavos(nr)/100:0;
  return s.calc=s.utilidad?ptuRepartir(s.filas,s.utilidad,s.noReclamada):(s.filas.forEach(f=>{f.r=null;}),null);
}
function ptuDatos(){
  const s=window._PTU;return s.filas.map(f=>({id:f.w.id,incluir:ptuIncluida(f),forzar:f.forzar,motivo:ptuIncluida(f)?'':(ptuMotivo(f)||'Se quitó a mano'),tipo:f.tipo,clase:f.clase,dias:f.dias,dias_manual:!!f.diasManual,
    salario:ptuSalarioFila(f),salario_manual:f.salario!=null,base:f.r?.base??0,prom:f.prom,parte_dias:f.r?.dias??0,parte_salarios:f.r?.salarios??0,bruto:f.r?.bruto??0,tope:f.r?.tope??0,final:f.r?.final??0}));
}
/* Qué cambió contra lo guardado: sirve para no imprimir como guardado algo que ya no lo está. */
function ptuDiferencia(){
  const s=window._PTU,g=s?.info.guardado;if(!s?.calc)return null;if(!g)return {nuevo:true,n:0};
  const antes=new Map(g.personas.filter(p=>p.incluir).map(p=>[p.id,Number(p.final)])),ahora=new Map(s.filas.filter(f=>f.r).map(f=>[f.w.id,f.r.final]));
  const n=[...new Set([...antes.keys(),...ahora.keys()])].filter(k=>antes.get(k)!==ahora.get(k)).length;
  return {nuevo:false,n,antes:Number(g.repartido),cambio:n>0||Number(g.utilidad)!==s.utilidad||(Number(g.no_reclamada)||0)!==s.noReclamada||ptuFirma(ptuDatos())!==ptuFirma(g.personas)};
}
function ptuPintarTotales(){
  const s=window._PTU,c=s.calc,i=s.info,g=i.guardado,av=[],fuera=s.filas.filter(f=>!ptuIncluida(f)).length,rev=s.filas.filter(ptuPorRevisar).length,centros=new Set(s.filas.map(f=>f.w.obra_id)).size,d=ptuDiferencia();
  av.push(`<p><b>${esc(razonSocialEmpresa(s.empresa))}</b> · ${s.filas.length} persona(s) con días en ${s.anio}, de ${centros} centro(s): ${s.filas.length-fuera} participan y ${fuera} no.${rev?` <span style="color:var(--amber)">${rev} por revisar (filtro «Por revisar»).</span>`:''}</p>`);
  if(i.historial_desde&&i.historial_desde>s.anio+'-01-01')av.push(`<p style="color:var(--amber)">El historial de salarios empieza el ${fmtD(i.historial_desde)}: antes de esa fecha se usó el salario más antiguo conocido de cada persona. Compáralo con las nóminas de ${s.anio} y corrige «Salario del año» si hace falta.</p>`);
  if(i.cambio_empresa?.length)av.push(`<p style="color:var(--amber)">Cambiaron de razón social en ${s.anio}: ${i.cambio_empresa.map(x=>esc(x.nombre)+' ('+fmtD(x.fecha)+')').join(', ')}. Reparte a mano sus días de cada empresa.</p>`);
  if(g)av.push(d&&d.n?`<p style="color:var(--amber)">Guardado el ${fmtD(fechaMexico(g.created_at))} (revisión ${g.revision}) con $${money(g.repartido)}. Con los datos de ahora cambia el importe de ${d.n} persona(s): guarda una revisión nueva si es correcto.</p>`:`<p class="fhint">Guardado el ${fmtD(fechaMexico(g.created_at))} · revisión ${g.revision}.</p>`);
  if(!s.utilidad)av.push('<p><b>Escribe la renta gravable de la declaración anual</b> para ver cuánto le toca a cada persona.</p>');
  else if(!c)av.push('<p style="color:var(--red)">No hay personas con días y salario para repartir.</p>');
  $('ptu-avisos').innerHTML=av.join('');
  $('ptu-tot').innerHTML=c?`<div class="stats">
      <div class="stat b"><div class="n">$${money(c.bolsa)}</div><div class="l">Por repartir: 10% de $${money(s.utilidad)}${s.noReclamada?' + $'+money(s.noReclamada)+' no cobrados':''}</div></div>
      <div class="stat g"><div class="n">$${money(c.repartido)}</div><div class="l">Repartido entre ${c.participan} persona(s), antes de ISR</div></div>
      <div class="stat a"><div class="n">$${money(c.excedente)}</div><div class="l">${c.topados?`Sin repartir: ${c.topados} persona(s) llegaron a su límite`:'Sin repartir'}</div></div>
      ${c.confianza?`<div class="stat"><div class="n">$${money(c.topeSD||0)}</div><div class="l">Salario diario máximo de confianza${c.topeDePlanta?'':' (no hay personal de planta: se usó el eventual mejor pagado)'}</div></div>`:''}</div>`:'';
  $('ptu-exp').classList.toggle('hide',!c);$('ptu-guardar').classList.toggle('hide',!c||!i.puede_guardar||!(d.nuevo||d.cambio));
}
const ptuFirma=xs=>JSON.stringify(xs.map(p=>[p.id,!!p.incluir,p.tipo,p.clase,Number(p.dias),Number(p.salario),p.prom==null?null:Number(p.prom),Number(p.final)]).sort((a,b)=>a[0]<b[0]?-1:1));
async function ptuGuardar(){
  const s=window._PTU,b=$('ptu-guardar');if(!s?.calc||b.disabled)return false;
  let hecho=false;
  try{await ocupado(b,async()=>{
    const personas=ptuDatos(),envio={utilidad:s.utilidad,no_reclamada:s.noReclamada,personas},base=s.info.guardado?.revision||0; // lo enviado: lo que se edite mientras guarda queda pendiente
    let g;try{g=await ptuServidor('GUARDAR',{empresa_codigo:s.empresa,ejercicio:s.anio,revision:base,...envio});}
    catch(e){
      // Se perdió esta respuesta o la de un intento anterior: se lee lo guardado y, si es este mismo reparto, no se culpa a otra persona.
      if(!sinRespuesta(e)&&!s.dudosos)throw e;
      if(sinRespuesta(e))(s.dudosos??=[]).push(envio);
      let v;try{v=(await ptuServidor('ABRIR',{empresa_codigo:s.empresa,ejercicio:s.anio})).guardado;}catch(x){throw sinRespuesta(e)?{claro:avisoDudoso('el reparto')}:e;}
      const mio=v&&Number(v.revision)>base&&s.dudosos.some(d=>Number(v.utilidad)===d.utilidad&&(Number(v.no_reclamada)||0)===d.no_reclamada&&ptuFirma(v.personas)===ptuFirma(d.personas));
      // Quedó guardado un intento anterior y desde entonces se corrigió algo: se guarda encima, como revisión nueva.
      if(mio&&ptuFirma(v.personas)===ptuFirma(personas)&&Number(v.utilidad)===s.utilidad&&(Number(v.no_reclamada)||0)===s.noReclamada)g=v;
      else if(mio)g=await ptuServidor('GUARDAR',{empresa_codigo:s.empresa,ejercicio:s.anio,revision:Number(v.revision),...envio});
      else throw sinRespuesta(e)?{claro:'No se guardó porque se cortó la conexión. Vuelve a guardar.'}:e;
    }
    s.dudosos=null;s.info.guardado={...g,personas};s.filas.forEach(f=>{f.nueva=false;});
    CFGEMP.ptu_ultimo={...CFGEMP.ptu_ultimo,empresas:{...CFGEMP.ptu_ultimo?.empresas,[s.empresa]:{anio:s.anio,fecha:today(),repartido:Number(g.repartido),revision:g.revision}}};
    if(window._PTU===s&&$('ptu'))ptuPintarFilas();
    toast(`PTU ${s.anio} de ${razonSocialEmpresa(s.empresa)} guardada (revisión ${g.revision}).`,'ok');renderAnualView();hecho=true;
  });}catch(e){toast(e.claro||textoNoGuardado(e,'No se guardó: ','el reparto'),'err');}
  return hecho;
}
async function ptuExportar(){
  const s=window._PTU,c=s&&ptuCalcular();if(!c)return;
  const centro=s.centro?OBRAS.find(o=>o.id===s.centro):null,en=f=>!centro||f.w.obra_id===centro.id,xs=s.filas.filter(f=>f.r&&en(f)),fuera=s.filas.filter(f=>!f.r&&en(f)),r2=v=>Math.round(v*100)/100,suma=k=>r2(xs.reduce((t,f)=>t+f.r[k],0));
  if(!xs.length){toast('No hay participantes en ese centro.','err');return;}
  const d=ptuDiferencia(),sinGuardar=d.nuevo||d.cambio,guarda=sinGuardar&&s.info.puede_guardar;
  if(!confirm(`PTU ${s.anio} de ${razonSocialEmpresa(s.empresa)}:\n\n• ${c.participan} persona(s) de ${new Set(s.filas.filter(f=>f.r).map(f=>f.w.obra_id)).size} centro(s) participan; ${s.filas.length-c.participan} no.\n• Por repartir $${money(c.bolsa)}; repartido $${money(c.repartido)}; sin repartir por el límite $${money(c.excedente)}.\n• El Excel lleva ${centro?'sólo '+centro.nombre+': '+xs.length+' persona(s), $'+money(suma('final')):'todos los centros'}.\n• Los importes son antes de ISR.${guarda?'\n\nPrimero se guarda este reparto.':sinGuardar?'\n\nEste reparto no está guardado: el Excel lo dirá.':''}\n\n¿Continuar?`))return;
  if(guarda&&!await ptuGuardar())return;
  const nota=s.info.guardado&&!(sinGuardar&&!guarda)?`Reparto guardado · revisión ${s.info.guardado.revision}`:'BORRADOR SIN GUARDAR',fin=12,rows=[],styles=[],hs=[];
  const pon=(r,st,h)=>{rows.push(r);styles.push(st);hs.push({hpt:h});};
  pon([`REPARTO DE UTILIDADES (PTU) ${s.anio} · ${razonSocialEmpresa(s.empresa)}`],ST.title,26);
  pon([`Renta gravable $${money(s.utilidad)}   |   Por repartir $${money(c.bolsa)}   |   Repartido $${money(c.repartido)}   |   Sin repartir por el límite $${money(c.excedente)}   |   ${nota}`],ST.sub,20);
  pon([centro?`Sólo ${centro.nombre}. Los importes salen del reparto entre las ${c.participan} personas de toda la empresa.`:`${c.participan} personas de todos los centros de la empresa.`],ST.sub,18);
  pon(['NO.','TRABAJADOR','CENTRO','NSS','DÍAS','SALARIO DEL AÑO','PARTE POR DÍAS','PARTE POR SALARIO','PTU ANTES DEL LÍMITE','LÍMITE (ART. 127-VIII)','PTU ANTES DE ISR','LÍMITE APLICADO','FIRMA'],ST.head,30);
  const est=[ST.cellC,ST.cell,ST.cell,ST.cellC,ST.cellC,ST.money,ST.money,ST.money,ST.money,ST.money,ST.money,ST.cellC,ST.cell];
  for(const f of xs)pon([f.w.no_trab??'',fullName(f.w),OBRAS.find(o=>o.id===f.w.obra_id)?.nombre||'',String(f.w.nss||''),f.dias,f.r.base,f.r.dias,f.r.salarios,f.r.bruto,f.r.tope,f.r.final,f.r.topado?f.r.topePor:'',''],est,26);
  pon(['','TOTALES','','',xs.reduce((t,f)=>t+f.dias,0),suma('base'),suma('dias'),suma('salarios'),suma('bruto'),'',suma('final'),'',''],[ST.total,ST.total,ST.total,ST.total,ST.total,ST.totalMoney,ST.totalMoney,ST.totalMoney,ST.totalMoney,ST.total,ST.totalMoney,ST.total,ST.total],22);
  pon(['Importes antes de ISR: la retención se calcula al pagar. Límite por persona: tres meses de salario o el promedio de su PTU de los últimos tres años, lo que más le favorezca (art. 127 fr. VIII).'],ST.sub,18);
  const ws=buildSheet(rows,styles,[7,34,24,14,7,14,13,13,14,14,14,14,24],[0,1,2,rows.length-1].map(r=>({s:{r,c:0},e:{r,c:fin}})),hs),wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,'PTU '+s.anio);
  if(fuera.length)XLSX.utils.book_append_sheet(wb,buildSheet([['PERSONAS QUE NO PARTICIPAN Y SU MOTIVO'],['NO.','TRABAJADOR','CENTRO','DÍAS','MOTIVO'],...fuera.map(f=>[f.w.no_trab??'',fullName(f.w),OBRAS.find(o=>o.id===f.w.obra_id)?.nombre||'',f.dias,ptuMotivo(f)||'Se quitó a mano'])],[ST.title,ST.head,...fuera.map(()=>[ST.cellC,ST.cell,ST.cell,ST.cellC,ST.cell])],[7,34,24,8,56],[{s:{r:0,c:0},e:{r:0,c:4}}]),'NO PARTICIPAN');
  wb.__auditObraIds=[...new Set([...xs,...fuera].map(f=>f.w.obra_id))];
  dl(wb,`PTU_${s.anio}_${s.empresa}${centro?'_'+centro.nombre.replace(/[^A-Za-z0-9]+/g,'_').slice(0,20):''}.xlsx`);
  toast('Excel de PTU generado con los importes de la pantalla.','ok');
}
/* ===== AGUINALDO ===== */
/* La herramienta completa (selección, faltas, conciliación, ISR y aplicación a
   la nómina abierta) vive en el módulo 74. El cálculo simple queda como
   consulta rápida: no concilia pagos ni descuenta faltas, y no aplica nada. */
function openAguinaldo(){
  if(window.PLATINUM_AGUINALDO_UI)return window.PLATINUM_AGUINALDO_UI.abrir();
  return agAbrirSimple();
}
function agAbrirSimple(){
  const anio=Number(today().slice(0,4));
  modal(`
    <div class="m-head"><h2>🎄 Estimación simple de aguinaldo · no sirve para pagar</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div style="background:var(--blue-bg);border-radius:8px;padding:12px 14px;font-size:12.5px;margin-bottom:14px;line-height:1.7">
        <b>Base legal (art. 87 LFT):</b> mínimo <b>15 días de salario</b>, pagadero <b>antes del 20 de diciembre</b> (último día: 19).
        Quien no haya cumplido el año recibe la <b>parte proporcional</b> a los días trabajados. Se calcula con la cuota diaria (SD) <b>de hoy</b>, aunque elijas otro año.
        Las bajas del año normalmente ya recibieron su proporcional en el finiquito — por eso el cálculo considera solo activos (puedes incluir bajas si hace falta).
        <b>Es sólo una idea del costo:</b> no descuenta faltas, no resta pagos anteriores ni calcula ISR. Para pagar usa «Calcular corrida».
      </div>
      <div class="grid" style="grid-template-columns:1fr 1fr 1fr 1fr">
        <div><label>Año</label><input id="ag-anio" type="number" value="${anio}"></div>
        <div><label>Días de aguinaldo</label><input id="ag-dias" type="number" min="15" value="15"><div class="fhint">15 es el mínimo de ley.</div></div>
        <div><label>Incluir</label><select id="ag-alcance"><option value="ACTIVOS">Solo activos</option><option value="TODOS">Activos + bajas del año</option></select></div>
        <div style="display:flex;align-items:end"><button class="btn dark" style="width:100%" onclick="agCalcular()">🧮 Calcular</button></div>
      </div>
      <div id="ag-tabla" style="margin-top:14px;max-height:380px;overflow:auto"></div>
      <div id="ag-tot" style="margin-top:10px"></div>
    </div>
    <div class="m-foot" style="z-index:6">
      <button class="btn" onclick="closeModal()">Cerrar</button>
      <button class="btn dark hide" id="ag-exp" onclick="agExportar()">⬇ Exportar estimación</button>
    </div>`,'lg');
}
function agCalcular(){
  const anio=parseInt($('ag-anio').value)||new Date().getFullYear();
  const diasAg=Math.max(15,parseInt($('ag-dias').value)||15);
  let lista=WORKERS.filter(w=>w.estatus==='ACTIVO');
  if($('ag-alcance').value==='TODOS')lista=WORKERS.filter(w=>w.estatus!=='PENDIENTE');
  const rows=lista.map(w=>{
    const t=cicloAguinaldo(w,anio);
    const monto=Math.round((Number(w.sd)||0)*diasAg*(t.dias/365)*100)/100;
    return {w,dias:t.dias,previo:t.previo,vigente:t.vigente,aviso:t.aviso,monto};
  }).filter(r=>r.dias>0).sort((a,b)=>(a.w.no_trab||9e9)-(b.w.no_trab||9e9));
  if(!rows.length){toast('Nadie tiene días en '+anio+'.','err');return;}
  const total=rows.reduce((s,r)=>s+r.monto,0);
  window._AGC={anio,diasAg,rows,total};
  /* A quien reingresó en el año se le muestra que sólo cuenta desde su reingreso: el tramo anterior se liquidó en su finiquito. */
  const conTramos=rows.filter(r=>r.previo||r.aviso);
  $('ag-tabla').innerHTML=`
    <div class="imp-row head" style="grid-template-columns:.5fr 2fr .7fr .8fr .9fr"><span>No.</span><span>Trabajador</span><span>SD</span><span>Días ${anio}</span><span>Aguinaldo</span></div>
    ${rows.map(r=>`<div class="imp-row" style="grid-template-columns:.5fr 2fr .7fr .8fr .9fr">
      <span>${r.w.no_trab??''}</span><span><b>${esc(fullName(r.w))}</b> <span class="badge ${r.w.estatus}" style="font-size:9.5px">${r.w.estatus}</span>${
        r.previo?`<div style="font-size:10.5px;color:var(--mut)">Cuenta desde su reingreso (${fmtD(r.vigente.ini)}). Lo anterior, ${fmtD(r.previo.ini)} a ${fmtD(r.previo.fin)}, se liquidó en su finiquito.</div>`:''}${
        r.aviso?`<div style="font-size:10.5px;color:var(--amber)">⚠ ${r.aviso==='NO_SE_CONOCE_LA_BAJA_ANTERIOR'?'reingresó y volvió a causar baja: no se conserva la fecha de la baja anterior, así que los días van corridos. Verifícalos.':'tiene reingreso sin baja registrada: los días van corridos desde el alta. Verifícalos.'}</div>`:''}</span>
      <span>$${money(r.w.sd)}</span><span>${r.dias}</span><span><b>$${money(r.monto)}</b></span>
    </div>`).join('')}`;
  $('ag-tot').innerHTML=`<div class="stats">
    <div class="stat g"><div class="n">$${money(total)}</div><div class="l">Costo estimado ${anio} (${rows.length} trabajadores, ${diasAg} días, antes de ISR y sin faltas${anio!==Number(today().slice(0,4))?', con el sueldo de hoy':''})</div></div>
    <div class="stat a"><div class="n">19 DIC</div><div class="l">Último día para pagar (art. 87: antes del día 20)</div></div>
    ${conTramos.length?`<div class="stat b"><div class="n">${conTramos.length}</div><div class="l">Con reingreso en ${anio}: cuenta desde que volvió</div></div>`:''}</div>`;
  $('ag-exp').classList.remove('hide');
}
function agExportar(){
  const c=window._AGC; if(!c)return;
  const rows=[],styles=[];
  rows.push([`AGUINALDO ${c.anio} — ART. 87 LFT — ${c.diasAg} DÍAS DE SALARIO`]); styles.push(ST.title);
  rows.push(['ESTIMACIÓN DE COSTO: NO ES RECIBO NI ARCHIVO DE PAGO. Con el sueldo de hoy; sin faltas, pagos anteriores ni ISR. Para pagar usa la corrida de aguinaldo.']); styles.push(ST.sect);
  rows.push(['NO.','TRABAJADOR','NSS','SD','DÍAS QUE CUENTAN','PROPORCIÓN','AGUINALDO ESTIMADO']); styles.push(ST.head);
  const rs=[ST.cellC,ST.cell,ST.cellC,ST.money,ST.cellC,ST.cellC,ST.money];
  const hs=[{hpt:26},{hpt:20},{hpt:26}];
  c.rows.forEach(r=>{rows.push([r.w.no_trab??'',fullName(r.w),r.w.nss||'',Number(r.w.sd)||0,r.dias,(r.dias/365*100).toFixed(1)+'%',r.monto]);styles.push(rs);hs.push({hpt:20});});
  rows.push(['','TOTAL','','','','',Math.round(c.total*100)/100]);
  styles.push([ST.total,ST.total,ST.total,ST.total,ST.total,ST.total,ST.totalMoney]); hs.push({hpt:22});
  const ws=buildSheet(rows,styles,[6,34,13,10,13,11,16],[{s:{r:0,c:0},e:{r:0,c:6}},{s:{r:1,c:0},e:{r:1,c:6}}],hs);
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,`ESTIMACION ${c.anio}`);
  dl(wb,`ESTIMACION_AGUINALDO_${c.anio}_${OBRA.nombre.slice(0,14).replace(/\s+/g,'_')}.xlsx`);
  toast('Estimación exportada. No es un archivo de pago.','ok');
}


