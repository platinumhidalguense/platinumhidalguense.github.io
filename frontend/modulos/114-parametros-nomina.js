/* Parámetros de nómina (2026-12-29): lo que en Aspel NOI se captura en «Nómina › Parámetros de la nómina», por centro y por periodo.
   Sirve para la semana que se parte por cambio de año (NOI, tutorial N066): una nómina del 28 al 31 de diciembre y otra del 1 al 10 de
   enero, cada una con sus días, su fecha de pago y los valores fiscales de esa fecha.
   La unidad son dos semanas seguidas (catorce días) y el corte entre ellas: así no queda ningún día sin nómina ni en dos.
   Dentro de un centro puede haber personas con otros días, otro pago u otras reglas en esas mismas dos nóminas: se eligen por contratista o
   una por una y se guarda la lista de personas (quien entra después sigue al centro hasta que alguien lo agregue).
   Días, fecha de pago y reglas viven en el calendario del centro (servidor); de ahí los toman proyección, faltas, incapacidades, créditos,
   horas extra, aguinaldo, bajas, pagos y conciliación. Esta pantalla no cambia salarios, recibos ni pagos.
   Salario mínimo, UMA, tarifa de ISR y subsidio se muestran, no se capturan aquí: salen de Sistema → Valores fiscales por fecha de pago. */
(function(root){
 'use strict';
 const el=id=>document.getElementById(id),falla=e=>typeof textoError==='function'?textoError(e):String(e?.message??e??'');
 const dia=(f,n)=>{const d=new Date(f+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const lunesDe=f=>dia(f,-((new Date(f+'T12:00:00Z').getUTCDay()+6)%7)),entre=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000)+1;
 const fechaOk=f=>/^\d{4}-\d\d-\d\d$/.test(f||'')&&!Number.isNaN(Date.parse(f+'T12:00:00Z'));
 const SEMANA=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'],diaSemana=f=>SEMANA[new Date(f+'T12:00:00Z').getUTCDay()];
 const REGLAS={dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO'};

 /* ---------- Núcleo sin pantalla ---------- */
 /* Las dos nóminas que resultan de un corte. Con el corte en domingo y pago en viernes son dos semanas normales. */
 function repartir(lunes,corte){
  const fin=dia(lunes,13),d2=dia(corte,1);
  return {primera:{desde:lunes,hasta:corte,dias:entre(lunes,corte)},segunda:{desde:d2,hasta:fin,dias:entre(d2,fin)}};
 }
 const corteValido=(lunes,corte)=>fechaOk(corte)&&corte>=lunes&&corte<dia(lunes,13);
 /* Semana que cruza el año: la primera nómina termina el 31 de diciembre. null si el 31 cae en domingo o el cambio de año está lejos. */
 function cambioDeAnio(hoy){
  const a=Number(hoy.slice(0,4)),fin=`${hoy.slice(5)>='07-01'?a:a-1}-12-31`,lunes=lunesDe(fin);
  if(dia(lunes,6)===fin||hoy<dia(lunes,-14)||hoy>dia(lunes,13))return null;
  return {fecha:lunes,corte:fin,primera:{...REGLAS,fecha_pago:fin>lunes?dia(fin,-1):fin},segunda:{...REGLAS,fecha_pago:dia(lunes,11)}};
 }
 const contexto=(p,x)=>calendarioNominaSemanal(p.desde,p.hasta,{fecha_pago:x.fecha_pago,parametros:{dias_pago:p.dias,dias_laborables:x.dias_laborables,subsidio:x.subsidio,prestamos:x.prestamos}});
 /* Sueldo de cada persona en las dos nóminas con el mismo motor de la proyección. Sin faltas, créditos ni previsión. */
 function calcular(personas,f){
  const p=repartir(f.fecha,f.corte),c=['primera','segunda'].map(k=>contexto(p[k],f[k]));
  const filas=personas.map(w=>{
   const semana=redondearCentavos(Number(w.sal_semanal)||0),r=c.map(x=>sueldoPeriodoSemanal(w,x)),det=c.map(x=>nominaSemanal(w,{faltas:0,dias:x.dias,parametros:x.parametros,fecha:x.fecha_pago}));
   return {w,semana,primera:r[0],segunda:r[1],det,mano:c.map(x=>sueldoPeriodoDiferencia(w,x)),sinSueldo:!(semana>0)};
  });
  const suma=g=>redondearCentavos(filas.reduce((s,x)=>s+g(x),0));
  return {filas,total:{semana:suma(x=>x.semana),primera:suma(x=>x.primera),segunda:suma(x=>x.segunda),subsidio:[0,1].map(i=>suma(x=>x.det[i].subsidio)),isr:[0,1].map(i=>suma(x=>x.det[i].isr)),imss:[0,1].map(i=>suma(x=>x.det[i].imssObr))},
   mano:filas.filter(x=>x.mano.some(m=>m!==0)).length,sinSueldo:filas.filter(x=>x.sinSueldo).length};
 }
 /* Faltas ya capturadas en las nóminas que cambian: conservan su fecha y su importe se vuelve a calcular con los días que ahora le tocan
    a cada quien, con el mismo motor con que se capturan. El plan trae las fechas repartidas; `gente` son las fichas por id. */
 function recalcularFaltas(plan,gente){
  return (plan.faltas||[]).map(x=>{
   const ficha=gente.get(x.trabajador_id),quien='#'+(x.numero??'—');if(!ficha)throw Error(`No se pudo leer la ficha de ${quien} para volver a calcular sus faltas. Revisa otra vez.`);
   // Los salarios son los que revisó el servidor: la ficha pudo cambiar entre las dos lecturas.
   const w={...ficha};for(const c of ['sd','sdi','sal_semanal'])if(x[c]!==undefined)w[c]=x[c];
   if(!(Number(w.sal_semanal)>0))throw Error(`${quien} tiene faltas capturadas y su ficha no tiene sueldo semanal. Captúralo antes de guardar.`);
   const r={trabajador_id:x.trabajador_id,w,antes:x.antes,fechas:{primera:x.primera,segunda:x.segunda},primera:null,segunda:null};
   for(const k of ['primera','segunda']){
    const n=x[k].length,p=plan[k];if(!n)continue;
    const q=descuentoFaltasDesdeIngreso(w,n,0,undefined,0,{semana:p.semana,...(p.parametros?calendarioNominaSemanal(p.desde,p.hasta,p):{desde:p.desde,hasta:p.hasta})});
    if(!(q.monto>=0))throw Error(`El sueldo registrado de ${quien} es menor que el neto que le corresponde aun con sus faltas. Actualiza su ficha antes de guardar.`);
    r[k]=q.monto;
   }
   return r;
  });
 }
 /* Diferenciales ya guardados en las nóminas que cambian: el que salió del control interno con los días anteriores se vuelve a calcular
    con los nuevos; una cantidad puesta a mano se conserva. `gente` y `sueldos` van por id; `guardados` son los renglones de esas semanas. */
 function recalcularDiferenciales(plan,gente,sueldos,guardados){
  const cal=x=>x.parametros?calendarioNominaSemanal(x.desde,x.hasta,x):{fecha_pago:x.fecha_pago},igual=(a,b)=>a!=null&&Math.abs(a-b)<.005,r={cambian:[],quedan:[]};
  for(const k of ['primera','segunda']){
   const p=plan[k];if(!p?.cambia||!p.antes)continue;
   const antes=[cal(p.antes),{fecha_pago:p.antes.fecha_pago}],hoy=cal(p);
   for(const g of guardados){
    const w=gente.get(g.trabajador_id),ya=redondearCentavos(Number(g.monto)||0);if(!w||g.obra_id!==plan.obra_id||Number(g.semana)!==Number(p.semana)||!(ya>0))continue;
    const si=sueldos.get(w.id),nuevo=difDelControl(w,si,hoy),x={w,obra_id:g.obra_id,semana:Number(p.semana),antes:ya};if(igual(nuevo,ya))continue;
    if(nuevo!=null&&antes.some(c=>igual(difDelControl(w,si,c),ya)))r.cambian.push({...x,monto:nuevo});else r.quedan.push(x);
   }
  }
  return r;
 }
 /* Valores fiscales que usará una fecha de pago y cuáles faltan por capturar. */
 function fiscales(fecha,dias){
  const f=FISC(fecha),v={sm:f.sm,uma:f.uma,pct:f.subsidio_pct,tope:f.subsidio_tope_mensual,tarifa:f.tarifa};
  const exacto=isrSemanalExacto(fecha),r=redondearCentavos,porDia=exacto?r(f.subsidio_mensual*12/365):Math.floor(v.pct/100*v.uma*100)/100; // la misma cuenta del motor semanal
  return {...v,porDia,subsidio:exacto?r(f.subsidio_mensual*factorISR(dias)):r(porDia*dias),topePeriodo:r(exacto?v.tope*factorISR(dias):v.tope/30.4*dias),faltan:[...f.provisional]};
 }
 /* Pares ya configurados de un centro, por el lunes en que empiezan. */
 function pares(centro){
  const m=new Map();
  for(const p of centro.configurados||[]){
   const seg=String(p.parametros?.parte)==='2',l=seg?dia(p.hasta,-13):p.desde;
   if(!m.has(l))m.set(l,{centro,lunes:l,primera:null,segunda:null});m.get(l)[seg?'segunda':'primera']=p;
  }
  return [...m.values()].sort((a,b)=>b.lunes.localeCompare(a.lunes));
 }
 /* Personas con parámetros propios de un centro, juntas las que tienen lo mismo en las mismas dos nóminas. */
 function grupos(centro,hoy=''){
  const m=new Map();
  for(const x of centro.personas||[]){
   const k=[x.lunes,...['primera','segunda'].flatMap(p=>[x[p].desde,x[p].hasta,x[p].fecha_pago,x[p].parametros?.dias_laborables||6,x[p].parametros?.subsidio||'NORMAL',x[p].parametros?.prestamos||'COMPLETO'])].join('|');
   if(!m.has(k))m.set(k,{centro,clave:k,lunes:x.lunes,primera:x.primera,segunda:x.segunda,gente:[]});m.get(k).gente.push(x);
  }
  // Uno que ya sólo tiene bajas se sigue viendo mientras sus dos nóminas estén vigentes: todavía se puede quitar.
  return [...m.values()].filter(g=>g.gente.some(x=>x.estatus==='ACTIVO')||hoy&&dia(g.lunes,13)>=hoy).sort((a,b)=>b.lunes.localeCompare(a.lunes)||b.gente.length-a.gente.length);
 }
 const contratistaDe=x=>String(x?.contratista||'').trim();
 /* «PLATINUM (29), MG (2 de 178)»: cuántos de cada contratista entran, sobre los activos semanales que tiene. */
 function porContratista(gente,totales){
  const m=new Map();for(const x of gente){const c=contratistaDe(x);m.set(c,(m.get(c)||0)+1);}
  return [...m].sort((a,b)=>b[1]-a[1]).map(([c,n])=>{const t=totales?.get(c)??n;return {nombre:c||'Sin contratista',n,total:t,texto:`${c||'Sin contratista'} (${t>n?n+' de '+t:n})`};});
 }

 /* ---------- Pantalla ---------- */
 const st={turno:0,datos:null,f:null,previa:null,enviado:null,personas:null,faltas:new Map(),difs:null,guardando:false,hecho:null,tecleo:'',gente:new Map(),leyendo:'',buscar:''};
 const vigente=t=>t===st.turno&&el('pn-root')?.dataset.turno===String(t);
 const pesos=v=>'$'+money(v),dmy=f=>fmtD(f),plural=(n,a,b)=>n.toLocaleString('es-MX')+' '+(n===1?a:b);
 const escribe=()=>!!st.datos?.escritura&&typeof puedeEditarTrabajador==='function'&&puedeEditarTrabajador();
 const TABS=[['primera','Primera nómina'],['segunda','Nómina siguiente']];

 function abrir(){
  Object.assign(st,{datos:null,f:null,previa:null,enviado:null,personas:null,guardando:false,hecho:null,tecleo:'',gente:new Map(),leyendo:'',buscar:''});
  modal(`<style>.pn-t{width:100%;min-width:0;border-collapse:collapse}.pn-t th,.pn-t td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle;font-size:13px}.pn-t td{white-space:normal}.pn-t thead th{background:var(--head-bg);font-size:12.5px}.pn-t th[scope=row]{font-weight:600;width:32%}.pn-t tr.pn-g th{background:var(--head-bg);font-size:12px;color:var(--mut)}.pn-t :is(input,select){width:100%;max-width:230px;min-height:34px}.pn-c{display:flex;flex-wrap:wrap;gap:6px 14px}.pn-c label{display:inline-flex;align-items:center;gap:6px;margin:0;font-weight:500;text-transform:none;letter-spacing:0;font-size:13px;color:var(--txt)}.pn-c input{width:auto;margin:0}.pn-av{margin:6px 0 0;padding:8px 10px;border-radius:8px;font-size:12.5px;border:1px solid var(--amber);background:var(--amber-bg)}.pn-av.rojo{border-color:var(--red);background:var(--red-bg,#fde8e8)}#pn-root .sect{margin-top:14px}.pn-n{text-align:right!important;font-variant-numeric:tabular-nums;white-space:nowrap}.pn-caja{max-height:320px;overflow:auto;border:1px solid var(--border);border-radius:10px;margin-top:8px}.pn-caja thead th{position:sticky;top:0}.pn-lista{max-height:260px;overflow:auto;border:1px solid var(--border);border-radius:10px;margin-top:6px;padding:4px 10px}.pn-lista label{display:flex;gap:8px;align-items:center;padding:5px 0;margin:0;border-bottom:1px solid var(--line);font-weight:500;text-transform:none;letter-spacing:0;font-size:13px;color:var(--txt)}.pn-lista input{width:auto;margin:0}.pn-sem{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pn-sem input{width:auto}@media(max-width:640px){#pn-root .pn-t{min-width:0}#pn-root .pn-t :is(th,td){white-space:normal;padding:6px 4px}#pn-form .pn-t{table-layout:fixed}#pn-form .pn-t th[scope=row]{width:27%}#pn-form .pn-t :is(input,select){max-width:none;min-width:0;padding-left:4px;padding-right:2px;font-size:12px}#pn-root .pn-det{min-width:640px}}</style>
   <div class="m-head"><h2>Parámetros de nómina</h2><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="pn-root"><p class="fhint" id="pn-estado" role="status">Consultando los centros…</p><div id="pn-cuerpo"></div></div>
   <div class="m-foot"><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  const r=el('pn-root');r.onchange=cambio;r.oninput=e=>{if(e.target.id==='pn-buscar'){st.buscar=e.target.value;pintarLista();}};r.onclick=clic;r.onkeydown=tecla;r.onmousedown=e=>{if(e.target.closest?.('button[data-pn]'))e.preventDefault();}; // salir del campo puede mover el botón: se aplica dentro del clic
  r.addEventListener?.('focusout',e=>terminarTecleo(e.target));
  return cargar();
 }
 async function cargar(calendario=true){
  const t=++st.turno;el('pn-root').dataset.turno=String(t);
  let r;try{[r]=await Promise.all([sb.rpc('control_parametros_nomina',{p_accion:'LEER',p_datos:{}}),typeof cargarValoresFiscales==='function'?cargarValoresFiscales():null,calendario&&typeof OBRA!=='undefined'&&OBRA?root.PLATINUM_PERIODOS?.cargar?.(OBRA.id,null,true)?.catch?.(()=>null):null]);}catch(e){r={error:e};}
  if(!vigente(t))return;
  if(r.error||!Array.isArray(r.data?.centros)){
   const e=el('pn-estado');e.setAttribute('role','alert');e.innerHTML='No se pudieron leer los parámetros: '+esc(falla(r.error||'respuesta incompleta'))+' <button type="button" class="btn" data-pn="reintentar">Reintentar</button>';return;
  }
  st.datos=r.data;
  if(!st.f)st.f=inicial();else if(!st.f.tocado&&!st.f.restablecer&&!st.f.algunas)st.f=vigentes(st.f.fecha,st.f.obras);
  st.gente.clear();st.leyendo='';
  el('pn-estado').textContent='';pintar();if(st.f.algunas)await leerGente();
 }
 const centro=id=>st.datos.centros.find(c=>c.obra_id===id);
 const conGente=()=>st.datos.centros.filter(c=>c.activos>0);
 function normal(lunes,obras){return {obras:new Set(obras),fecha:lunes,corte:dia(lunes,6),primera:{...REGLAS,fecha_pago:dia(lunes,4)},segunda:{...REGLAS,fecha_pago:dia(lunes,11)},restablecer:false,algunas:false,quitar:false,elegidos:new Set()};}
 /* Lo que hoy tienen esos centros en las dos semanas que empiezan ese lunes. Cada mitad se busca por sus fechas: puede haberse
    guardado como parte de otro par, y mostrarla normal borraría sus parámetros al guardar. */
 function vigentes(lunes,obras){
  const n=normal(lunes,obras),cs=[...obras].map(centro).filter(Boolean),par=cs.flatMap(pares).find(p=>p.lunes===lunes);
  if(par?.primera)n.corte=par.primera.hasta;else if(par?.segunda)n.corte=dia(par.segunda.desde,-1);
  const p=repartir(lunes,n.corte),conf=[...(par?par.centro.configurados:[]),...cs.flatMap(c=>c.configurados||[])];
  for(const [k] of TABS){const q=conf.find(x=>x.desde===p[k].desde&&x.hasta===p[k].hasta);if(q)n[k]={dias_laborables:Number(q.parametros.dias_laborables)||6,subsidio:q.parametros.subsidio||'NORMAL',prestamos:q.parametros.prestamos||'COMPLETO',fecha_pago:q.fecha_pago};}
  return n;
 }
 const iguales=(a,b)=>a.corte===b.corte&&TABS.every(([k])=>['fecha_pago','dias_laborables','subsidio','prestamos'].every(x=>String(a[k][x])===String(b[k][x])));
 /* Par con el corte fuera del domingo: sus dos nóminas sólo se entienden juntas. */
 const partido=p=>!!(p.primera&&p.primera.hasta!==dia(p.lunes,6)||p.segunda&&p.segunda.desde!==dia(p.lunes,7));
 function inicial(){
  const hoy=st.datos.hoy,propio=typeof OBRA!=='undefined'&&OBRA&&centro(OBRA.id)?[OBRA.id]:conGente().slice(0,1).map(c=>c.obra_id);
  const par=propio[0]&&pares(centro(propio[0])).find(p=>partido(p)&&p.lunes<=hoy&&dia(p.lunes,13)>=hoy);
  return vigentes(par?par.lunes:lunesDe(hoy),propio);
 }
 /* Centros con personal semanal cuya semana de cambio de año todavía no termina el 31 de diciembre. */
 function sinPartir(c){return conGente().filter(x=>!pares(x).some(p=>p.lunes===c.fecha&&p.primera?.hasta===c.corte));}

 function pintar(){
  // Lo que se esté tecleando se aplica antes de sustituir los campos: al quitarlos, el navegador lo avisaría tarde.
  aplicarCampo();
  const c=cambioDeAnio(st.datos.hoy),faltan=c?sinPartir(c):[],lista=st.datos.centros.flatMap(pares),propios=st.datos.centros.flatMap(x=>grupos(x,st.datos.hoy));
  el('pn-cuerpo').innerHTML=(st.hecho?hechoHtml():'')+pendientesHtml()
   +(faltan.length?`<div class="pn-av" data-pn-anio><b>La semana del ${dmy(c.fecha)} cruza el cambio de año.</b> Se paga en dos nóminas: ${dmy(c.fecha)} al ${dmy(c.corte)} (${entre(c.fecha,c.corte)} días, con valores de ${c.corte.slice(0,4)}) y ${dmy(dia(c.corte,1))} al ${dmy(dia(c.fecha,13))} (${entre(dia(c.corte,1),dia(c.fecha,13))} días, con valores de ${Number(c.corte.slice(0,4))+1}). Sin partir: ${esc(faltan.map(x=>x.nombre).join(', '))}.${escribe()?' <button type="button" class="btn dark" data-pn="anio" style="margin-top:6px">Preparar las dos nóminas</button>':''}</div>`:'')
   +(lista.length?configuradosHtml(lista):'')+(propios.length?propiosHtml(propios):'')
   +`<div id="pn-form">${formHtml()}</div><div id="pn-previa"></div>`;
  pintarQuien();pintarPrevia();
 }
 /* Reglas distintas de las de siempre, en palabras. */
 const TXT={dias_laborables:x=>`${x} días a la semana`,subsidio:x=>x==='NO'?'sin subsidio':'con subsidio',prestamos:x=>x==='PROPORCIONAL'?'préstamos en proporción':'préstamos completos'};
 const reglasDe=x=>Object.keys(REGLAS).filter(k=>String(x?.[k]??REGLAS[k])!==String(REGLAS[k])).map(k=>TXT[k](x[k]));
 const reglasCambian=(a,b)=>Object.keys(REGLAS).filter(k=>String(a?.[k]??REGLAS[k])!==String(b?.[k]??REGLAS[k])).map(k=>`${TXT[k](a?.[k]??REGLAS[k])} → ${TXT[k](b?.[k]??REGLAS[k])}`);
 function configuradosHtml(lista){
  const celda=p=>p?`S${esc(p.semana)}${p.numero_noi?' · NOI '+esc(p.numero_noi):''}: ${dmy(p.desde)} al ${dmy(p.hasta)}<br><small>${esc(p.parametros.dias_pago)} días · se paga ${dmy(p.fecha_pago)}${reglasDe(p.parametros).map(t=>' · '+t).join('')}</small>`:'<small>Semana normal</small>';
  return `<div class="sect">Nóminas con días propios</div><div class="pn-caja"><table class="pn-t"><thead><tr><th>Centro</th><th>Primera nómina</th><th>Nómina siguiente</th></tr></thead><tbody>${lista.map(p=>`<tr><td>${esc(p.centro.nombre)}${escribe()?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button type="button" class="btn" data-pn="editar" data-o="${esc(p.centro.obra_id)}" data-l="${p.lunes}">Editar</button> <button type="button" class="btn" data-pn="restablecer" data-o="${esc(p.centro.obra_id)}" data-l="${p.lunes}">Volver a semanas normales</button></div>`:''}</td><td>${celda(p.primera)}</td><td>${celda(p.segunda)}</td></tr>`).join('')}</tbody></table></div>`;
 }
 /* Quiénes no siguen a su centro, qué llevan y cómo cambiarlo. */
 const totalesDe=c=>new Map((c.contratistas||[]).map(x=>[String(x.nombre||'').trim(),Number(x.activos)]));
 function propiosHtml(gs){
  const celda=p=>`S${esc(p.semana)}: ${dmy(p.desde)} al ${dmy(p.hasta)}<br><small>${entre(p.desde,p.hasta)} días · se paga ${dmy(p.fecha_pago)}${reglasDe(p.parametros).map(t=>' · '+t).join('')}</small>`;
  return `<div class="sect">Personas con días propios</div><div class="pn-caja" data-pn-propios><table class="pn-t"><thead><tr><th>Quiénes</th><th>Primera nómina</th><th>Nómina siguiente</th></tr></thead><tbody>${gs.map(g=>{
   const activos=g.gente.filter(x=>x.estatus==='ACTIVO'),bajas=g.gente.length-activos.length,cs=porContratista(activos,totalesDe(g.centro)),faltan=cs.filter(c=>c.total>c.n);
   return `<tr><td>${esc(g.centro.nombre)}<br>${activos.length?`<b>${plural(activos.length,'persona','personas')}</b>: ${esc(cs.map(c=>c.texto).join(', '))}`:''}${bajas?`${activos.length?'<br>':''}<small>${plural(bajas,'persona dada de baja','personas dadas de baja')}</small>`:''}${faltan.length?`<br><small style="color:var(--amber)">Sigue${faltan.reduce((s,c)=>s+c.total-c.n,0)===1?'':'n'} al centro: ${esc(faltan.map(c=>`${c.total-c.n} de ${c.nombre}`).join(', '))}.</small>`:''}${escribe()?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button type="button" class="btn" data-pn="editar-grupo" data-o="${esc(g.centro.obra_id)}" data-g="${esc(g.clave)}">Editar</button> <button type="button" class="btn" data-pn="quitar-grupo" data-o="${esc(g.centro.obra_id)}" data-g="${esc(g.clave)}">Que sigan al centro</button></div>`:''}</td><td>${celda(g.primera)}</td><td>${celda(g.segunda)}</td></tr>`;}).join('')}</tbody></table></div>`;
 }
 /* ---------- A quién aplica ---------- */
 const semanales=()=>[...st.f.obras].flatMap(o=>st.gente.get(o)||[]);
 // Al regresar gente al centro sólo se muestra la del grupo.
 const elegibles=()=>semanales().filter(w=>!st.f.quitar||!st.f.grupo||st.f.grupo.has(w.id));
 const elegidos=()=>elegibles().filter(w=>st.f.elegidos.has(w.id));
 function pintarQuien(){
  const caja=el('pn-quien');if(!caja||!st.f)return;const f=st.f,dis=escribe()&&!st.guardando?'':' disabled';
  if(!escribe()){caja.innerHTML='';return;}
  const radio=(v,t)=>`<label><input type="radio" name="pn-alcance" data-pn-alcance="${v}"${f.algunas===(v==='ALGUNAS')?' checked':''}${dis}> ${t}</label>`;
  let h=`<fieldset style="border:0;padding:0;margin:10px 0 0"><legend class="fhint" style="padding:0">¿A quién aplica?</legend><div class="pn-c">${radio('TODO','Todo el centro')}${radio('ALGUNAS','Sólo a quienes elija, por contratista o uno por uno')}</div></fieldset>`;
  if(f.algunas){
   const faltan=[...f.obras].filter(o=>!st.gente.has(o));
   if(!f.obras.size)h+='<p class="fhint">Elige primero el centro.</p>';
   else if(faltan.length){h+=st.leyendo==='ERROR'?'<div class="pn-av rojo" role="alert">No se pudo leer al personal. <button type="button" class="btn" data-pn="leer-gente">Reintentar</button></div>':'<p class="fhint" role="status"><span class="spin"></span> Leyendo al personal…</p>';}
   else{
    const xs=elegibles(),si=elegidos(),m=new Map();for(const w of xs){const c=contratistaDe(w);if(!m.has(c))m.set(c,[]);m.get(c).push(w);}
    h+=`<div data-pn-contratistas><p class="fhint" style="margin:8px 0 4px">Contratistas</p><div class="pn-c">${[...m].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0],'es')).map(([c,ws])=>{const n=ws.filter(w=>f.elegidos.has(w.id)).length;return `<label><input type="checkbox" data-pn-contratista="${esc(c)}"${n===ws.length?' checked':''}${n&&n<ws.length?' data-pn-parte="1"':''}${dis}> ${esc(c||'Sin contratista')} <span class="fhint" data-pn-cuenta>(${n&&n<ws.length?n+' de ':''}${ws.length})</span></label>`;}).join('')}</div></div>
     <div class="pn-sem" style="margin-top:8px"><label for="pn-buscar" style="margin:0">Buscar persona</label><input type="search" id="pn-buscar" value="${esc(st.buscar)}" placeholder="Número o nombre"${dis}><b data-pn-elegidos>${plural(si.length,'persona elegida','personas elegidas')}</b><button type="button" class="btn" data-pn="ninguno" style="padding:3px 9px"${si.length?'':' hidden'}${dis}>Quitar a todos</button></div>
     <div class="pn-lista" id="pn-lista"></div><div data-pn-fuera>${fueraHtml()}</div>`;
   }
  }
  const foco=document.activeElement?.id,arriba=el('pn-lista')?.scrollTop||0;caja.innerHTML=h;
  caja.querySelectorAll('[data-pn-parte]').forEach(x=>{x.indeterminate=true;});pintarLista();
  if(el('pn-lista'))el('pn-lista').scrollTop=arriba;if(foco==='pn-buscar'){const b=el('pn-buscar');b?.focus?.();b?.setSelectionRange?.(b.value.length,b.value.length);}
 }
 /* Quitarle la palomita a alguien del grupo que se está editando no le quita lo guardado: se dice y se ofrece regresarlo al centro. */
 const fueraDelGrupo=()=>st.f.grupo&&!st.f.quitar?elegibles().filter(w=>st.f.grupo.has(w.id)&&!st.f.elegidos.has(w.id)):[];
 function fueraHtml(){
  const xs=fueraDelGrupo();if(!xs.length)return '';const una=xs.length===1;
  return `<div class="pn-av" role="status"><b>${esc(xs.slice(0,6).map(w=>`#${w.no_trab??'—'} ${fullName(w)}`).join(', '))}${xs.length>6?` y ${xs.length-6} más`:''}</b> ${una?'conserva sus días propios':'conservan sus días propios'} aunque ${una?'le':'les'} quites la palomita. <button type="button" class="btn" data-pn="regresar" style="padding:3px 9px"${st.guardando?' disabled':''}>Que ${una?'siga':'sigan'} al centro</button></div>`;
 }
 /* Pone al día palomitas, cuentas y avisos en su lugar. No reordena ni sustituye la lista: con doble clic o con el teclado se marcaría a otra persona. */
 function actualizarQuien(){
  const caja=el('pn-quien'),f=st.f;if(!caja?.querySelector('[data-pn-elegidos]'))return pintarQuien();const m=new Map();
  for(const w of elegibles()){const c=contratistaDe(w),x=m.get(c)||[0,0];x[0]++;if(f.elegidos.has(w.id))x[1]++;m.set(c,x);}
  caja.querySelectorAll('[data-pn-persona]').forEach(x=>{x.checked=f.elegidos.has(x.dataset.pnPersona);});
  caja.querySelectorAll('[data-pn-contratista]').forEach(x=>{const [t,n]=m.get(x.dataset.pnContratista)||[0,0];x.checked=!!t&&n===t;x.indeterminate=n>0&&n<t;x.parentNode.querySelector('[data-pn-cuenta]').textContent=`(${n&&n<t?n+' de ':''}${t})`;});
  const n=elegidos().length;caja.querySelector('[data-pn-elegidos]').textContent=plural(n,'persona elegida','personas elegidas');
  const b=caja.querySelector('[data-pn="ninguno"]');if(b)b.hidden=!n;const h=caja.querySelector('[data-pn-fuera]');if(h)h.innerHTML=fueraHtml();
 }
 const plano=t=>String(t??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 function pintarLista(){
  const caja=el('pn-lista');if(!caja)return;const f=st.f,q=plano(st.buscar).trim().split(/\s+/).filter(Boolean),dis=st.guardando?' disabled':'';
  const xs=elegibles().filter(w=>{const t=plano(`${w.no_trab??''} ${fullName(w)} ${contratistaDe(w)}`);return q.every(p=>t.includes(p));})
   .sort((a,b)=>f.elegidos.has(b.id)-f.elegidos.has(a.id)||contratistaDe(a).localeCompare(contratistaDe(b),'es')||(a.no_trab||9e9)-(b.no_trab||9e9));
  caja.innerHTML=xs.map(w=>`<label><input type="checkbox" data-pn-persona="${esc(w.id)}"${f.elegidos.has(w.id)?' checked':''}${dis}> <span>#${esc(w.no_trab??'—')} ${esc(fullName(w))} <small class="fhint">${esc(contratistaDe(w)||'Sin contratista')}${f.obras.size>1?' · '+esc(centro(w.obra_id)?.nombre||''):''}</small></span></label>`).join('')||'<p class="fhint">Nadie coincide con esa búsqueda.</p>';
 }
 async function leerGente(){
  const t=st.turno,faltan=[...st.f.obras].filter(o=>!st.gente.has(o));if(!faltan.length)return true;
  st.leyendo='SI';pintarQuien();
  let r;try{r=await fetchAllRows(()=>sb.from('trabajadores').select('*').in('obra_id',faltan).eq('eliminado',false).eq('estatus','ACTIVO'),'id');}catch(e){r={error:e};}
  if(!vigente(t))return false;
  if(r.error||!Array.isArray(r.data)){st.leyendo='ERROR';pintarQuien();return false;}
  for(const o of faltan)st.gente.set(o,r.data.filter(w=>w.obra_id===o&&periodoPago(w)==='SEMANAL'));
  st.leyendo='';pintarQuien();return true;
 }
 /* Al pasar a «sólo a quienes elija» en un centro que partió la semana, se propone lo contrario: la semana completa, con los mismos pagos. */
 function proponerAlgunas(){
  const f=st.f,c=vigentes(f.fecha,f.obras);
  st.f={...c,obras:f.obras,elegidos:f.elegidos,algunas:true,quitar:false,restablecer:false,tocado:false,pagos:pagosDe(c),...(c.corte!==dia(f.fecha,6)?{corte:dia(f.fecha,6),propuesta:true}:{})};
 }
 const pagosDe=f=>Object.fromEntries(TABS.map(([k])=>[k,f[k].fecha_pago]));
 function alcance(v){
  const f=st.f;invalidar();
  if(v==='ALGUNAS'){proponerAlgunas();repintarForm();return leerGente();}
  st.f=vigentes(f.fecha,f.obras);repintarForm();
 }
 function elegir(ids,si){const f=st.f;for(const i of ids)if(si)f.elegidos.add(i);else f.elegidos.delete(i);invalidar();actualizarQuien();}
 /* Abre un grupo ya guardado con su gente y lo que lleva. */
 function abrirGrupo(o,clave,quitar){
  const g=grupos(centro(o),st.datos.hoy).find(x=>x.clave===clave);if(!g)return;const n=normal(g.lunes,[o]);n.corte=g.primera.hasta;
  for(const [k] of TABS)n[k]={dias_laborables:Number(g[k].parametros?.dias_laborables)||6,subsidio:g[k].parametros?.subsidio||'NORMAL',prestamos:g[k].parametros?.prestamos||'COMPLETO',fecha_pago:g[k].fecha_pago};
  const todos=g.gente.map(x=>x.trabajador_id);
  st.f={...n,algunas:true,quitar,tocado:!quitar,pagos:pagosDe(n),grupo:new Set(todos),elegidos:new Set(quitar?todos:g.gente.filter(x=>x.estatus==='ACTIVO').map(x=>x.trabajador_id))};st.buscar='';
  invalidar();repintarForm();el('pn-form').scrollIntoView?.({block:'start'});return leerGente().then(()=>quitar?prever():undefined);
 }
 function formHtml(){
  const f=st.f,p=repartir(f.fecha,f.corte),dis=escribe()&&!st.guardando?'':' disabled',b=x=>p[x],conZonas=!!escribe();
  const v=TABS.map(([k])=>fechaOk(f[k].fecha_pago)&&f[k].fecha_pago>='2020'?fiscales(f[k].fecha_pago,b(k).dias):null);
  const falta=(x,k)=>x?.faltan.includes(k)?' <b style="color:var(--red)">falta capturar</b>':'';
  const fila=(t,g)=>`<tr><th scope="row">${t}</th>${TABS.map(([k],i)=>`<td data-pn-z>${g(k,i)}</td>`).join('')}</tr>`;
  const sel=(k,c,ops,et)=>`<select data-pn-campo="${c}" data-k="${k}" aria-label="${et}: ${k==='primera'?'primera nómina':'nómina siguiente'}"${dis}>${ops.map(([val,txt])=>`<option value="${val}"${String(f[k][c])===String(val)?' selected':''}>${txt}</option>`).join('')}</select>`;
  return `<div class="sect">${escribe()?'Configurar':'Consultar'}</div>
   <fieldset style="border:0;padding:0;margin:0 0 8px"><legend class="fhint" style="padding:0">Centros</legend><div class="pn-c">${st.datos.centros.map(c=>`<label><input type="checkbox" data-pn-centro="${esc(c.obra_id)}"${f.obras.has(c.obra_id)?' checked':''}${dis}> ${esc(c.nombre)} <span class="fhint">(${c.activos})</span></label>`).join('')}${conZonas?`<button type="button" class="btn" data-pn="todos" style="padding:3px 9px"${dis}>Todos los que tienen personal</button>`:''}</div></fieldset>
   <div class="pn-sem"><button type="button" class="btn" data-pn="antes" aria-label="Semana anterior"${dis}>‹</button><label for="pn-fecha" style="margin:0">Semana que empieza el lunes</label><input type="date" id="pn-fecha" value="${f.fecha}"${dis}><button type="button" class="btn" data-pn="despues" aria-label="Semana siguiente"${dis}>›</button></div>
   <div id="pn-quien"></div>
   <div data-pn-z>${distintosHtml()}</div>
   <div style="overflow:auto;margin-top:8px"><table class="pn-t"><thead><tr><th>Parámetro</th>${TABS.map(([,t])=>`<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>
   <tr class="pn-g"><th colspan="3">Generales</th></tr>
   ${fila('Primer día',k=>`${dmy(b(k).desde)} <small>${diaSemana(b(k).desde)}</small>`)}
   ${fila('Último día',k=>k==='primera'?`<input type="date" id="pn-corte" min="${f.fecha}" max="${dia(f.fecha,12)}" value="${f.corte}" aria-label="Último día de la primera nómina"${dis}>`:`${dmy(b(k).hasta)} <small>${diaSemana(b(k).hasta)}</small>`)}
   ${fila('Días de pago',k=>k==='primera'?`<input type="number" id="pn-dias" min="1" max="13" step="1" value="${b(k).dias}" aria-label="Días de pago de la primera nómina"${dis}>`:`<b id="pn-dias2">${b(k).dias}</b>`)}
   ${fila('Fecha de pago',k=>`<input type="date" data-pn-campo="fecha_pago" data-k="${k}" value="${esc(f[k].fecha_pago)}" aria-label="Fecha de pago: ${k==='primera'?'primera nómina':'nómina siguiente'}"${dis}>`)}
   ${fila('Días de la semana <small>(séptimo día de cada falta)</small>',k=>sel(k,'dias_laborables',[[6,'6 (cada falta 7/6)'],[5,'5 (cada falta 7/5)'],[7,'7 (sin séptimo)']],'Días de la semana'))}
   ${fila('Préstamos y descuentos fijos',k=>sel(k,'prestamos',[['COMPLETO','Completos, como en NOI'],['PROPORCIONAL','En proporción a los días']],'Préstamos'))}
   <tr class="pn-g"><th colspan="3">Impuestos y cuotas · de <button type="button" class="btn" data-pn="valores" style="padding:1px 8px">Valores fiscales</button> según la fecha de pago</th></tr>
   ${fila('Cálculo del subsidio para el empleo',k=>sel(k,'subsidio',[['NORMAL','Aplicar'],['NO','No aplicar']],'Subsidio para el empleo'))}
   ${fila('Subsidio',(k,i)=>!v[i]?'—':f[k].subsidio==='NO'?'No se aplica':`${v[i].pct}% de la UMA${falta(v[i],'SUBSIDIO_PCT')}: ${pesos(v[i].porDia)} por día, <b>${pesos(v[i].subsidio)}</b> por ${b(k).dias} días<br><small>A quien gane hasta ${pesos(v[i].topePeriodo)} en la nómina (${pesos(v[i].tope)} al mes)${falta(v[i],'SUBSIDIO_TOPE')}</small>`)}
   ${fila('ISR',(k,i)=>!v[i]?'—':`Tarifa mensual × ${b(k).dias} × 12 ÷ 365${falta(v[i],'ISR_MENSUAL')}`)}
   ${fila('Salario mínimo general',(k,i)=>!v[i]?'—':pesos(v[i].sm)+falta(v[i],'SM_GENERAL'))}
   ${fila('UMA',(k,i)=>!v[i]?'—':pesos(v[i].uma)+falta(v[i],'UMA'))}
   </tbody></table></div>
   ${conZonas?`<div style="margin-top:10px"><button type="button" class="btn dark" data-pn="prever"${dis}>Ver cómo queda</button></div>`:''}`;
 }
 /* Centros elegidos que hoy tienen, en esas semanas, otros días o reglas que el formulario. */
 function distintosHtml(){
  const f=st.f;if(f.restablecer)return '';
  if(f.algunas)return f.propuesta?`<div class="pn-av" data-pn-propuesta>El centro tiene esta semana partida. A quienes elijas se les propone la <b>semana completa</b>, de lunes a domingo, con las mismas fechas de pago del centro. Cámbialo si llevan otra cosa.</div>`:'';
  const xs=[...f.obras].map(centro).filter(Boolean).map(c=>({c,v:vigentes(f.fecha,[c.obra_id])})).filter(x=>!iguales(x.v,f)&&!iguales(x.v,normal(f.fecha,[])));
  return xs.length?`<div class="pn-av" data-pn-distintos>${xs.map(({c,v})=>{const p=repartir(f.fecha,v.corte);return `<b>${esc(c.nombre)}</b> hoy tiene ${TABS.map(([k])=>`${p[k].dias} días con pago ${dmy(v[k].fecha_pago)}${reglasDe(v[k]).map(t=>', '+t).join('')}`).join(' y ')}.`;}).join('<br>')}<br>Al guardar quedarían con lo del formulario.</div>`:'';
 }
 const obrasOrden=()=>[...st.f.obras].sort();
 function datos(){
  const f=st.f,x=k=>({fecha_pago:f[k].fecha_pago,dias_laborables:Number(f[k].dias_laborables),subsidio:f[k].subsidio,prestamos:f[k].prestamos});
  if(f.algunas){
   const si=st.gente.size?elegidos():[],cs=porContratista(si,new Map([...new Set(semanales().map(contratistaDe))].map(c=>[c,semanales().filter(w=>contratistaDe(w)===c).length]))),ids=f.quitar?[...f.elegidos].sort():si.map(w=>w.id).sort();
   const suyo={obras:f.quitar?obrasOrden():obrasOrden().filter(o=>si.some(w=>w.obra_id===o)),fecha:f.fecha,personas:ids,filtro:cs.map(c=>c.texto).join(', ').slice(0,200)};
   return f.quitar?{...suyo,quitar:true}:{...suyo,corte:f.corte,primera:x('primera'),segunda:x('segunda')};
  }
  return f.restablecer?{obras:obrasOrden(),fecha:f.fecha,restablecer:true}:{obras:obrasOrden(),fecha:f.fecha,corte:f.corte,primera:x('primera'),segunda:x('segunda')};
 }
 function invalidar(){st.previa=st.enviado=st.personas=null;st.faltas=new Map();st.difs=null;if(el('pn-previa'))el('pn-previa').innerHTML='';olvidarHecho();}
 // «Guardado» habla de lo último que se guardó: deja de mostrarse en cuanto el formulario cambia o se revisa otra cosa.
 function olvidarHecho(){st.hecho=null;el('pn-cuerpo')?.querySelector('[data-pn-hecho]')?.remove();}
 /* Pone el formulario al día sin sustituir los campos ni los botones: reemplazarlos a media captura rompe la fecha que se está
    tecleando y se traga el clic de quien pasa directo a «Ver cómo queda». */
 function repintarForm(){
  const caja=el('pn-form');if(!caja||!st.f)return;const nuevo=document.createElement('div');nuevo.innerHTML=formHtml();
  const CONTROL='input,select,button',a=[...caja.querySelectorAll(CONTROL)].filter(x=>!x.closest?.('#pn-quien')),b=[...nuevo.querySelectorAll(CONTROL)],za=[...caja.querySelectorAll('[data-pn-z]')],zb=[...nuevo.querySelectorAll('[data-pn-z]')];
  if(!a.length||a.length!==b.length||za.length!==zb.length){caja.innerHTML=nuevo.innerHTML;return pintarQuien();}
  za.forEach((z,i)=>{if(!z.querySelector(CONTROL)&&z.innerHTML!==zb[i].innerHTML)z.innerHTML=zb[i].innerHTML;});
  a.forEach((x,i)=>{
   const y=b[i],si=y.hasAttribute('disabled');x.disabled=si;if(si)x.setAttribute('disabled','');else x.removeAttribute('disabled');
   if(x.type==='checkbox'){x.checked=y.hasAttribute('checked');return;}
   if(x.tagName==='BUTTON')return;
   for(const k of ['min','max'])if(y.hasAttribute(k))x.setAttribute(k,y.getAttribute(k));
   const v=x.tagName==='SELECT'?(y.querySelector('option[selected]')||y.querySelector('option')).getAttribute('value'):y.getAttribute('value');
   if(x.tagName!=='SELECT')x.setAttribute('value',v);if(x.value!==v)x.value=v;
  });
  pintarQuien();
 }
 /* Al mover el corte la fecha de pago sigue a los días sólo si quedó fuera de lo razonable; nunca se cambia en silencio una válida. */
 function moverCorte(corte){
  const f=st.f;if(!corteValido(f.fecha,corte)){toast('La primera nómina puede tener de 1 a 13 días.','err');return repintarForm();}
  f.corte=corte;
  if(f.algunas){ // las fechas de pago son las del centro, las del grupo o las que se escribieron: volver a siete días no las manda al viernes
   const p=f.pagos?.primera||f.primera.fecha_pago;f.primera.fecha_pago=p>corte?(corte>f.fecha?dia(corte,-1):corte):p;if(f.pagos)f.segunda.fecha_pago=f.pagos.segunda;
  }else if(corte===dia(f.fecha,6)){f.primera.fecha_pago=dia(f.fecha,4);f.segunda.fecha_pago=dia(f.fecha,11);}
  else if(f.primera.fecha_pago>corte)f.primera.fecha_pago=corte>f.fecha?dia(corte,-1):corte;
  repintarForm();
 }
 function moverSemana(lunes,avanza=false){
  // Las dos nóminas de una semana partida van juntas: desde ellas «›» pasa a las dos siguientes, y el lunes de en medio abre el par.
  const f=st.f,todos=[...f.obras].flatMap(o=>centro(o)?pares(centro(o)):[]),medio=todos.find(p=>partido(p)&&dia(p.lunes,7)===lunes);
  if(medio)lunes=f.fecha===medio.lunes&&avanza?dia(lunes,7):medio.lunes;
  const antes=f;st.f=vigentes(lunes,f.obras);if(antes.algunas){st.f.elegidos=antes.elegidos;proponerAlgunas();}repintarForm();
 }
 function cambio(e){
  const x=e.target,d=x.dataset,f=st.f;if(!st.datos||!f||st.guardando)return;
  if(x.id==='pn-ok'||x.id==='pn-ref')return botonGuardar();
  if(d.pnAlcance){if((d.pnAlcance==='ALGUNAS')!==f.algunas)alcance(d.pnAlcance);return;}
  if(d.pnContratista!==undefined)return elegir(elegibles().filter(w=>contratistaDe(w)===d.pnContratista).map(w=>w.id),x.checked);
  if(d.pnPersona)return elegir([d.pnPersona],x.checked);
  if(x.id==='pn-buscar')return;
  if(d.pnCentro){if(x.checked)f.obras.add(d.pnCentro);else f.obras.delete(d.pnCentro);return otrosCentros();}
  if((x.id==='pn-fecha'||x.id==='pn-corte')&&st.tecleo===x.id){invalidar();return;} // a medio teclear: se aplica al salir del campo o con Enter
  if(x.id==='pn-fecha'){invalidar();if(!fechaOk(x.value))return repintarForm();return moverSemana(lunesDe(x.value));}
  if(x.id==='pn-corte'){if(x.value===f.corte)return;invalidar();f.restablecer=f.quitar=f.propuesta=false;f.tocado=true;return moverCorte(x.value);}
  if(x.id==='pn-dias'){invalidar();f.restablecer=f.quitar=f.propuesta=false;f.tocado=true;const n=Number(x.value);return Number.isInteger(n)&&n>=1&&n<=13?moverCorte(dia(f.fecha,n-1)):moverCorte('');}
  if(d.pnCampo){f[d.k][d.pnCampo]=d.pnCampo==='dias_laborables'?Number(x.value):x.value;f.restablecer=f.quitar=false;f.tocado=true;if(d.pnCampo==='fecha_pago'&&f.pagos)f.pagos[d.k]=x.value;invalidar();return repintarForm();}
 }
 /* Otros centros: si nadie ha cambiado nada, el formulario muestra lo que ésos tienen; si ya hay una propuesta, se conserva. */
 function otrosCentros(){
  const f=st.f,antes=f.restablecer||f.quitar;f.restablecer=f.quitar=false;invalidar();
  if(antes||!f.tocado){st.f=vigentes(f.fecha,f.obras);if(f.algunas){st.f.elegidos=f.elegidos;proponerAlgunas();}}
  repintarForm();if(st.f.algunas)leerGente();
 }
 /* Chrome avisa un cambio por cada parte de la fecha que se teclea. */
 function tecla(e){
  const id=e.target?.id;
  if(e.key==='Escape'&&st.f){st.tecleo='';const v={'pn-fecha':st.f.fecha,'pn-corte':st.f.corte,'pn-dias':String(entre(st.f.fecha,st.f.corte))}[id];if(v&&e.target.value!==v)e.target.value=v;return;} // cancela lo que se estaba tecleando
  if(id!=='pn-fecha'&&id!=='pn-corte')return;if(e.key==='Enter')terminarTecleo(e.target);else if(!['Tab','Shift'].includes(e.key))st.tecleo=id;
 }
 function terminarTecleo(x){if(!x?.id||st.tecleo!==x.id)return;st.tecleo='';if(!st.guardando&&st.f&&x.value!==(x.id==='pn-fecha'?st.f.fecha:st.f.corte))cambio({target:x});}
 /* Sale del campo que se está editando, para que lo escrito cuente antes de seguir. */
 function aplicarCampo(){const a=document.activeElement;if(a&&/^(INPUT|SELECT)$/.test(a.tagName)&&el('pn-form')?.contains?.(a))a.blur?.();}
 function clic(e){
  const b=e.target.closest?.('button[data-pn]');if(!b)return;const a=b.dataset.pn;aplicarCampo();
  if(a==='reintentar')return cargar();
  if(a==='valores')return openValoresFiscales();
  if(a==='imss')return abrirImss(b.dataset.caso,Number(b.dataset.sem),b.dataset.o);
  if(a==='excel')return exportar();
  if(!st.datos||st.guardando)return;
  if(a==='anio'){const c=cambioDeAnio(st.datos.hoy);st.f={obras:new Set(sinPartir(c).map(x=>x.obra_id)),...c,primera:{...c.primera},segunda:{...c.segunda},restablecer:false,algunas:false,quitar:false,elegidos:new Set(),tocado:true};invalidar();repintarForm();el('pn-form').scrollIntoView?.({block:'start'});return prever();}
  if(a==='todos'){st.f.obras=new Set(conGente().map(c=>c.obra_id));return otrosCentros();}
  if(a==='antes'||a==='despues'){invalidar();return moverSemana(dia(st.f.fecha,a==='antes'?-7:7),a==='despues');}
  if(a==='editar'||a==='restablecer'){
   const p=pares(centro(b.dataset.o)).find(x=>x.lunes===b.dataset.l);if(!p)return;
   st.f=a==='editar'?vigentes(p.lunes,[b.dataset.o]):{...normal(p.lunes,[b.dataset.o]),restablecer:true};invalidar();repintarForm();el('pn-form').scrollIntoView?.({block:'start'});
   return a==='restablecer'?prever():undefined;
  }
  if(a==='editar-grupo'||a==='quitar-grupo')return abrirGrupo(b.dataset.o,b.dataset.g,a==='quitar-grupo');
  if(a==='leer-gente')return leerGente();
  if(a==='ninguno'){st.f.elegidos.clear();invalidar();return actualizarQuien();}
  if(a==='regresar'){const xs=fueraDelGrupo().map(w=>w.id);if(!xs.length)return;Object.assign(st.f,{quitar:true,grupo:new Set(xs),elegidos:new Set(xs)});invalidar();pintarQuien();return prever();}
  if(a==='prever')return prever();
  if(a==='guardar')return guardar();
 }
 async function prever(){
  if(!st.f.obras.size){toast('Elige al menos un centro.','err');return;}
  if(st.f.algunas&&!st.f.quitar){if([...st.f.obras].some(o=>!st.gente.has(o))){toast('Espera a que termine de leerse el personal.','err');return;}if(!elegidos().length){toast('Elige al menos un contratista o una persona.','err');return;}}
  if(st.f.quitar&&!st.f.elegidos.size){toast('Elige al menos a una persona.','err');return;}
  if(!st.f.restablecer&&!st.f.quitar&&TABS.some(([k])=>!fechaOk(st.f[k].fecha_pago))){toast('Escribe la fecha de pago de las dos nóminas.','err');return;}
  const t=st.turno,q=datos();let caja=el('pn-previa');invalidar();caja.innerHTML='<p class="fhint" role="status"><span class="spin"></span> Revisando el calendario y calculando…</p>';
  let r,g;
  try{[r,g]=await Promise.all([sb.rpc('control_parametros_nomina',{p_accion:'PREVER',p_datos:q}),fetchAllRows(()=>sb.from('trabajadores').select('*').in('obra_id',q.obras).eq('eliminado',false).eq('estatus','ACTIVO'),'id')]);}catch(e){r={error:e};}
  caja=el('pn-previa');if(!vigente(t)||!caja||JSON.stringify(datos())!==JSON.stringify(q))return;
  if(r.error||g?.error||!Array.isArray(r.data?.centros)){caja.innerHTML=`<div class="pn-av rojo" role="alert">No se pudo revisar: ${esc(falla(r.error||g?.error||'respuesta incompleta'))}</div>`;return;}
  const gente=new Map((g.data||[]).map(w=>[w.id,w])),sinFicha=[...new Set(r.data.centros.flatMap(c=>(c.faltas||[]).map(x=>x.trabajador_id)))].filter(i=>!gente.has(i));
  if(sinFicha.length){ // con faltas y ya dadas de baja: no vienen con los activos
   let b;try{b=await fetchAllRows(()=>sb.from('trabajadores').select('*').in('id',sinFicha),'id');}catch(e){b={error:e};}
   caja=el('pn-previa');if(!vigente(t)||!caja||JSON.stringify(datos())!==JSON.stringify(q))return;for(const w of b?.data||[])gente.set(w.id,w);
  }
  const faltas=new Map(r.data.centros.filter(c=>c.faltas?.length).map(c=>{try{return [c,{xs:recalcularFaltas(c,gente)}];}catch(e){return [c,{error:falla(e)}];}}));
  const suyas=q.personas?new Set(q.personas):null,personas=(g.data||[]).filter(w=>periodoPago(w)==='SEMANAL'&&(suyas?suyas.has(w.id):!conPropios(w))),difs=await leerDiferenciales(r.data.centros,personas);
  caja=el('pn-previa');if(!vigente(t)||!caja||JSON.stringify(datos())!==JSON.stringify(q))return;
  st.enviado=q;st.previa=r.data;st.personas=personas;st.faltas=faltas;st.difs=difs;
  pintarPrevia();caja.scrollIntoView?.({block:'nearest'});
 }
 /* Sólo quien ve el control interno salarial puede saber de dónde salió un diferencial: a los demás se les deja el aviso del servidor (null). */
 async function leerDiferenciales(centros,personas){
  if(typeof esVip!=='function'||!esVip())return null;
  const cs=centros.filter(c=>c.cambia&&(c.avisos||[]).some(a=>a.tipo==='DIFERENCIALES'));if(!cs.length)return null;
  try{
   const obras=[...new Set(cs.map(c=>c.obra_id))],semanas=[...new Set(cs.flatMap(c=>[c.primera?.semana,c.segunda?.semana]).map(Number))].filter(n=>n>0);
   const [d,s]=await Promise.all([fetchAllRows(()=>sb.from('diferenciales').select('id,obra_id,trabajador_id,semana,monto').in('obra_id',obras).in('semana',semanas).eq('activo',true),'id'),
    fetchAllRows(()=>sb.from('sueldos_internos').select('trabajador_id,obra_id,sueldo_real,sueldo_imss').in('obra_id',obras),'trabajador_id',undefined,{desempate:false})]);
   if(d.error||s.error||!Array.isArray(d.data)||!Array.isArray(s.data))throw d.error||s.error||Error('respuesta incompleta');
   const sueldos=new Map(s.data.map(x=>[x.trabajador_id,x]));
   return new Map(cs.map(c=>{const ids=c.personas?new Set(c.personas.map(x=>x.id)):null;return [c,recalcularDiferenciales(c,new Map(personas.filter(w=>w.obra_id===c.obra_id&&(!ids||ids.has(w.id))).map(w=>[w.id,w])),sueldos,d.data)];}));
  }catch(e){return null;}
 }
 /* Guarda los importes nuevos. Se releen antes: si alguien movió un renglón después de la revisión, ése no se toca. */
 async function guardarDiferenciales(xs){
  const q={guardados:0,faltan:[]};if(!xs.length)return q;
  try{
   const r=await fetchAllRows(()=>sb.from('diferenciales').select('id,trabajador_id,semana,monto').in('obra_id',[...new Set(xs.map(x=>x.obra_id))]).in('semana',[...new Set(xs.map(x=>x.semana))]).eq('activo',true),'id');
   if(r.error||!Array.isArray(r.data))throw r.error||Error('respuesta incompleta');
   const hay=new Map(r.data.map(d=>[d.trabajador_id+'|'+Number(d.semana),redondearCentavos(Number(d.monto)||0)])),van=xs.filter(x=>hay.get(x.w.id+'|'+x.semana)===x.antes);
   q.faltan=xs.filter(x=>!van.includes(x));
   if(van.length){const {error}=await sb.from('diferenciales').upsert(van.map(x=>({obra_id:x.obra_id,trabajador_id:x.w.id,semana:x.semana,monto:x.monto,activo:true,creado_por:USER.email,updated_at:new Date().toISOString()})),{onConflict:'trabajador_id,semana'});if(error)throw error;}
   q.guardados=van.length;
  }catch(e){q.faltan=xs;q.guardados=0;q.error=falla(e);}
  return q;
 }
 /* Con «Todo el centro», quien ya tiene días propios en esas dos nóminas conserva los suyos: no entra en el cálculo. */
 const conPropios=w=>(centro(w.obra_id)?.personas||[]).some(x=>x.trabajador_id===w.id&&x.lunes===st.f.fecha);
 function centroHtml(c){
  const x=(p,k)=>p?`<b>Semana ${esc(p.semana)}${p.numero_noi?' · NOI '+esc(p.numero_noi):''}</b><br>${dmy(p.desde)} al ${dmy(p.hasta)} · ${p.dias} días<br><small>Se paga ${dmy(p.fecha_pago)}${p.cambia?` · antes ${dmy(p.antes.desde)} al ${dmy(p.antes.hasta)}, pago ${dmy(p.antes.fecha_pago)}`:' · sin cambio'}</small>${reglasCambian(p.antes?.parametros,p.parametros).map(t=>`<br><b data-pn-regla>Cambia: ${t}</b>`).join('')}`:'—';
  const avisos=[...(c.bloqueos||[]).map(b=>`<div class="pn-av rojo">${esc(b.texto)}</div>`),...(c.avisos||[]).filter(b=>b.tipo!=='DIFERENCIALES'||!st.difs?.has(c)).map(b=>`<div class="pn-av">${esc(b.texto)}</div>`)];
  if(!c.cambia&&!c.bloqueos?.length)avisos.push(`<div class="fhint">${c.personas?'Ya están así.':'Ya tiene estos parámetros.'}</div>`);
  if(c.imss?.length)avisos.push(`<div class="pn-av">Incapacidad IMSS en estas fechas: ${esc(c.imss.map(i=>`#${i.numero??'—'} (${i.dias_primera} y ${i.dias_segunda} días)`).join(', '))}. ${c.mueve?'Sus días se reparten solos; después':'Después'} de guardar hay que volver a aplicar el importe.</div>`);
  const fs=st.faltas.get(c);if(fs)avisos.push(fs.error?`<div class="pn-av rojo" role="alert">${esc(fs.error)}</div>`:faltasHtml(c,fs.xs));
  const ds=st.difs?.get(c);if(ds)avisos.push(difsHtml(ds));
  const quienes=c.personas?`<br><b>${plural(c.personas.length,'persona','personas')}</b>: ${esc(porContratista(c.personas).map(q=>q.texto).join(', '))}<br><small>${c.propios?'Hoy tienen días propios':'Hoy siguen al centro'}</small>`:'';
  return `<tr><td>${esc(c.nombre)}${quienes}</td><td>${x(c.primera)}</td><td>${x(c.segunda)}</td></tr>${avisos.length?`<tr><td colspan="3">${avisos.join('')}</td></tr>`:''}`;
 }
 /* Antes y después de cada persona cuyas faltas se vuelven a calcular. */
 function faltasHtml(c,xs){
  const quedan=x=>['primera','segunda'].filter(k=>x[k]!==null).map(k=>`S${esc(c[k].semana)}: ${plural(x.fechas[k].length,'falta','faltas')}, <b>${pesos(x[k])}</b>`).join('<br>');
  return `<details data-pn-faltas style="margin:4px 0"><summary style="cursor:pointer;font-weight:700">Ver ${xs.length===1?'las faltas que se vuelven':`las faltas de ${xs.length} personas que se vuelven`} a calcular</summary><div class="pn-caja"><table class="pn-t"><thead><tr><th>Trabajador</th><th>Días</th><th>Descuento de hoy</th><th>Cómo queda</th></tr></thead><tbody>${xs.map(x=>`<tr><td>#${esc(x.w.no_trab??'—')} ${esc(fullName(x.w))}</td><td>${[...x.fechas.primera,...x.fechas.segunda].map(f=>dmy(f).slice(0,5)).join(', ')}</td><td>${x.antes.map(a=>`S${esc(a.semana)}: ${pesos(a.monto)}`).join('<br>')}</td><td>${quedan(x)}</td></tr>`).join('')}</tbody></table></div></details>`;
 }
 /* Diferenciales que se vuelven a calcular y los que se quedan como están por ser cantidades puestas a mano. */
 function difsHtml({cambian,quedan}){
  const suma=(xs,k)=>pesos(redondearCentavos(xs.reduce((s,x)=>s+x[k],0))),una=cambian.length===1;
  return (cambian.length?`<div class="pn-av" data-pn-difs>${una?'1 diferencial guardado se vuelve':cambian.length+' diferenciales guardados se vuelven'} a calcular con los días nuevos al guardar: de ${suma(cambian,'antes')} a <b>${suma(cambian,'monto')}</b>.</div><details style="margin:4px 0"><summary style="cursor:pointer;font-weight:700">Ver ${una?'el diferencial':'los diferenciales'}</summary><div class="pn-caja"><table class="pn-t"><thead><tr><th>Trabajador</th><th class="pn-n">Guardado</th><th class="pn-n">Cómo queda</th></tr></thead><tbody>${cambian.map(x=>`<tr><td>#${esc(x.w.no_trab??'—')} ${esc(fullName(x.w))} · S${esc(x.semana)}</td><td class="pn-n">${pesos(x.antes)}</td><td class="pn-n"><b>${pesos(x.monto)}</b></td></tr>`).join('')}</tbody></table></div></details>`:'')
   +(quedan.length?`<div class="pn-av" data-pn-difs-mano>${quedan.length===1?'1 diferencial no sale':quedan.length+' diferenciales no salen'} del control interno y ${quedan.length===1?'se conserva':'se conservan'} como ${quedan.length===1?'está':'están'}: ${esc(quedan.map(x=>`#${x.w.no_trab??'—'} (${pesos(x.antes)})`).join(', '))}. Revisa si ${quedan.length===1?'corresponde':'corresponden'} a los días nuevos.</div>`:'');
 }
 function pintarPrevia(){
  const caja=el('pn-previa');if(!caja||!st.previa)return;
  const cs=st.previa.centros,bloq=cs.filter(c=>c.bloqueos?.length||st.faltas.get(c)?.error),cambian=cs.filter(c=>c.cambia),f=st.f;
  let calculo='';
  if(!f.restablecer&&!f.quitar&&!cs.some(c=>c.error)){
   try{calculo=calculoHtml();}catch(e){calculo=`<div class="pn-av rojo" role="alert">No se pudo calcular la nómina: ${esc(falla(e))}</div>`;}
  }
  caja.innerHTML=`<div class="sect">Cómo queda</div>${f.restablecer?'<div class="pn-av">Las dos nóminas vuelven a ser semanas normales, de lunes a domingo y con pago en viernes.</div>':''}${f.quitar?'<div class="pn-av">Estas personas dejan de tener días propios: vuelven a llevar lo mismo que su centro.</div>':''}
   <div class="pn-caja"><table class="pn-t"><thead><tr><th>Centro</th><th>Primera nómina</th><th>Nómina siguiente</th></tr></thead><tbody>${cs.map(centroHtml).join('')}</tbody></table></div>${calculo}
   ${bloq.length?`<div class="pn-av rojo" role="alert"><b>No se puede guardar todavía.</b> Resuelve lo marcado en rojo o quita ${esc(bloq.map(c=>c.nombre).join(', '))} de la selección.</div>`
    :!cambian.length?`<p class="fhint">No hay nada que guardar: ${f.algunas?'esas personas ya están así':'estos centros ya tienen esos parámetros'}.</p>`
    :`<div class="sect">Guardar</div><label for="pn-ref">Motivo</label><input id="pn-ref" maxlength="300" value="${f.restablecer||f.algunas?'':esc(f.corte.endsWith('-12-31')?'Cambio de año: la semana se paga en dos nóminas':'')}" placeholder="${f.quitar?'Ejemplo: vuelven a la nómina del centro':f.algunas?'Ejemplo: se les paga la semana completa':'Ejemplo: cambio de año'}">
     <label style="display:flex;gap:8px;align-items:center;margin-top:8px;text-transform:none;letter-spacing:0;font-size:13px;color:var(--txt)"><input type="checkbox" id="pn-ok" style="width:auto;margin:0"> Revisé los días, las fechas de pago y los importes</label>
     <div style="margin-top:10px"><button type="button" class="btn dark" id="pn-guardar" data-pn="guardar" disabled>${f.restablecer?'Volver a semanas normales':f.quitar?'Que sigan al centro':f.algunas?'Guardar para '+plural(cambian.reduce((s,c)=>s+c.personas.length,0),'persona','personas'):'Guardar en '+plural(cambian.length,'centro','centros')}</button></div>`}`;
  const ref=el('pn-ref');if(ref)ref.oninput=botonGuardar;
 }
 function botonGuardar(){const b=el('pn-guardar');if(b)b.disabled=st.guardando||!el('pn-ok')?.checked||(el('pn-ref')?.value||'').trim().length<5;}
 function faltantes(){const f=st.f,p=repartir(f.fecha,f.corte);return TABS.map(([k])=>({k,fecha:f[k].fecha_pago,xs:fiscales(f[k].fecha_pago,p[k].dias).faltan})).filter(x=>x.xs.length);}
 function calculoHtml(){
  const f=st.f,p=repartir(f.fecha,f.corte),r=calcular(st.personas,f),T=r.total,ns=faltantes();
  const filas=r.filas.slice().sort((a,b)=>String(centro(a.w.obra_id)?.nombre||'').localeCompare(String(centro(b.w.obra_id)?.nombre||''),'es')||(a.w.no_trab||9e9)-(b.w.no_trab||9e9));
  return `${ns.map(x=>`<div class="pn-av rojo" role="alert" data-pn-faltan><b>Para el pago del ${dmy(x.fecha)} falta capturar: ${esc(x.xs.map(k=>FISC.nombres[k]).join(', '))}.</b> Los importes de esa nómina usan el último valor registrado y pueden cambiar.</div>`).join('')}
   <div class="stats" style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-top:10px"><div class="stat"><div class="n">${r.filas.length}</div><div class="l">${f.algunas?'Personas elegidas':'Trabajadores semanales activos'}</div></div><div class="stat g"><div class="n">${pesos(T.primera)}</div><div class="l">Sueldo neto · ${p.primera.dias} días</div></div><div class="stat b"><div class="n">${pesos(T.segunda)}</div><div class="l">Sueldo neto · ${p.segunda.dias} días, con los salarios de hoy</div></div><div class="stat"><div class="n">${pesos(T.semana)}</div><div class="l">Una semana normal</div></div></div>
   <p class="fhint">Antes de faltas, créditos y previsión social; ésos se ven en la proyección.${r.mano?` ${plural(r.mano,'persona tiene','personas tienen')} un neto capturado a mano (✎): su diferencia se paga en proporción a los días.`:''}${r.sinSueldo?` <b style="color:var(--red)">${plural(r.sinSueldo,'persona no tiene','personas no tienen')} sueldo semanal registrado.</b>`:''} <button type="button" class="btn" data-pn="excel" style="padding:3px 9px">⬇ Excel</button></p>
   <details><summary style="cursor:pointer;font-weight:700">Ver por trabajador</summary><div class="pn-caja"><table class="pn-t pn-det"><thead><tr><th>Trabajador</th><th class="pn-n">SD</th><th class="pn-n">Semana normal</th><th class="pn-n">${p.primera.dias} días</th><th class="pn-n">ISR / subsidio</th><th class="pn-n">${p.segunda.dias} días</th><th class="pn-n">ISR / subsidio</th></tr></thead><tbody>${filas.map(x=>`<tr><td>#${esc(x.w.no_trab??'—')} ${esc(fullName(x.w))}${st.f.obras.size>1?`<br><small>${esc(centro(x.w.obra_id)?.nombre||'')}</small>`:''}</td><td class="pn-n">${pesos(x.w.sd)}</td><td class="pn-n">${pesos(x.semana)}</td><td class="pn-n"><b>${pesos(x.primera)}</b>${x.mano[0]?' ✎':''}</td><td class="pn-n">${pesos(x.det[0].isr)} / ${pesos(x.det[0].subsidio)}</td><td class="pn-n"><b>${pesos(x.segunda)}</b>${x.mano[1]?' ✎':''}</td><td class="pn-n">${pesos(x.det[1].isr)} / ${pesos(x.det[1].subsidio)}</td></tr>`).join('')}</tbody></table></div></details>
   ${noiHtml(p,f)}`;
 }
 /* Lo que se captura en NOI para que ambos sistemas calculen con lo mismo (manuales N055 y N066). */
 function noiHtml(p,f){
  const anio=Number(p.segunda.desde.slice(0,4)),nuevo=anio!==Number(p.primera.desde.slice(0,4));
  const n=(k,t,extra)=>`<li><b>${t}:</b> Primer día ${dmy(p[k].desde)}, Días de pago ${p[k].dias}, Periodicidad Semanal, fecha de pago ${dmy(f[k].fecha_pago)}, Días por año 365, Días de la semana ${f[k].dias_laborables}.${extra}</li>`;
  return `<details style="margin-top:8px"${f.algunas?' open':''}><summary style="cursor:pointer;font-weight:700">Qué poner en Aspel NOI</summary>${f.algunas?`<p class="fhint" data-pn-noi-aparte style="margin:6px 0">En NOI estos parámetros valen para toda la nómina. ${st.personas.length===1?'Esta persona se calcula':'Estas '+st.personas.length+' personas se calculan'} en NOI con estos datos, aparte de quienes siguen al centro. Si NOI te da un reporte por grupo, en el Conciliador elige los dos archivos a la vez.</p>`:''}<ol style="margin:6px 0 0 18px;font-size:13px;display:grid;gap:6px">${n('primera','Primera nómina','')}
   ${nuevo?`<li>Crea la siguiente en Herramientas › Creación del siguiente periodo y, como es la primera de ${anio}, ejecuta Procesos de nómina › Generar corte anual.</li>`:''}${n('segunda','Nómina siguiente',nuevo?` Actualiza salario mínimo, tabla de ISR y tabla del subsidio de ${anio} antes de calcular.`:'')}</ol></details>`;
 }
 async function guardar(){
  const ref=(el('pn-ref')?.value||'').trim();if(st.guardando||!st.previa||!el('pn-ok')?.checked||ref.length<5)return;
  const t=st.turno,ids=st.enviado.obras,difs=[...(st.difs||new Map())].flatMap(([,x])=>x.cambian),b=el('pn-guardar'),texto=b.textContent;st.guardando=true;b.disabled=true;b.textContent='Guardando…';repintarForm();
  const faltas=st.previa.centros.flatMap(c=>c.cambia?(st.faltas.get(c)?.xs||[]).map(({trabajador_id,primera,segunda})=>({trabajador_id,primera,segunda})):[]);
  let r;try{if(typeof markWrite==='function')markWrite();r=await sb.rpc('control_parametros_nomina',{p_accion:'GUARDAR',p_datos:{...st.enviado,...(faltas.length?{faltas}:{}),firma:st.previa.firma,confirmado:true,referencia:ref}});}catch(e){r={error:e};}
  let dg=r.error?null:await guardarDiferenciales(difs);
  // Las fechas nuevas valen de inmediato en las demás pantallas. Con error también: pudo guardarse y perderse la respuesta.
  const P=root.PLATINUM_PERIODOS,enviado=st.enviado,cuantas=new Map(st.previa.centros.map(c=>[c.obra_id,c.personas?.length]));await Promise.all(ids.map(id=>P?.cargar?.(id,null,true)?.catch?.(()=>null)));
  // Los descuentos se releen con sus fechas: con el calendario nuevo y las faltas anteriores, una que cambió de nómina dejaría de restarse.
  const releer=async tablas=>{if(typeof OBRA!=='undefined'&&OBRA&&ids.includes(OBRA.id)&&typeof loadObraData==='function')await loadObraData(OBRA.id,{trasGuardar:tablas}).catch(()=>null);};
  await releer(difs.length?['descuentos','diferenciales']:['descuentos']);
  // El formulario sigue apagado hasta terminar de releer: lo que se vea será lo que se envíe.
  if(r.error){
   toast(falla(r.error),'err');if(!vigente(t)){st.guardando=false;return;}
   await cargar(false);
   const quedo=st.datos&&enviado.obras.every(o=>centro(o)&&(enviado.personas||igualQue(centro(o),enviado)))&&(!enviado.personas||igualPersonas(enviado));
   // Sí se guardó y sólo se perdió la respuesta: faltan los diferenciales que la vista previa prometió recalcular.
   if(quedo&&difs.length){dg=await guardarDiferenciales(difs);await releer(['diferenciales']);}
   st.guardando=false;if(!el('pn-form')){avisarFaltan(dg);return;}repintarForm();
   if(b.isConnected){b.textContent=texto;botonGuardar();}
   if(quedo){st.hecho={difs:dg,centros:enviado.obras.map(o=>({nombre:centro(o).nombre,imss:[],...(enviado.personas?{personas:cuantas.get(o),quitar:!!enviado.quitar}:{})}))};st.previa=st.enviado=st.personas=null;st.f=vigentes(st.f.fecha,st.f.obras);pintar();toast('Los parámetros sí quedaron guardados.','ok');avisarFaltan(dg);}
   return;
  }
  toast(enviado.personas?'Parámetros guardados para '+plural(enviado.personas.length,'persona','personas')+'.':'Parámetros guardados en '+plural(r.data.guardados,'centro','centros')+'.','ok');
  avisarFaltan(dg);
  if(!vigente(t)){st.guardando=false;return;}
  st.hecho={...r.data,difs:dg};st.previa=st.enviado=st.personas=st.difs=null;st.f=enviado.personas?vigentes(st.f.fecha,st.f.obras):st.f;st.f.tocado=st.f.restablecer=false;el('pn-previa').innerHTML='';await cargar(false);st.guardando=false;repintarForm();alInicio();
 }
 function avisarFaltan(dg){if(dg?.faltan.length)toast('Los parámetros sí se guardaron, pero faltó volver a calcular '+plural(dg.faltan.length,'diferencial','diferenciales')+'.','err');}
 function alInicio(){el('pn-root')?.closest('.overlay')?.scrollTo?.(0,0);el('pn-cuerpo')?.querySelector('[data-pn-hecho]')?.focus?.({preventScroll:true});}
 /* ¿El centro ya tiene exactamente lo que se envió? */
 function igualQue(c,q){
  const hay=vigentes(q.fecha,[c.obra_id]);return iguales(hay,q.restablecer?normal(q.fecha,[]):q);
 }
 /* ¿Todas esas personas ya tienen exactamente lo que se envió (o ya no tienen nada propio)? */
 function igualPersonas(q){
  const suyas=new Map(q.obras.flatMap(o=>centro(o).personas||[]).filter(x=>x.lunes===q.fecha).map(x=>[x.trabajador_id,x])),ids=q.personas;
  if(q.quitar)return !q.personas.some(i=>suyas.has(i));
  return ids.length>0&&ids.every(i=>{const x=suyas.get(i);return x&&x.primera.hasta===q.corte&&TABS.every(([k])=>x[k].fecha_pago===q[k].fecha_pago&&Object.keys(REGLAS).every(r=>String(x[k].parametros?.[r]??REGLAS[r])===String(q[k][r])));});
 }
 function hechoHtml(){
  const nf=st.hecho.centros.reduce((s,c)=>s+(c.faltas?.length||0),0),dg=st.hecho.difs,mal=dg?.faltan||[];
  const recalculo=(nf?` Las faltas de ${plural(nf,'persona','personas')} ya tienen su importe nuevo.`:'')
   +(dg?.guardados?` ${dg.guardados===1?'1 diferencial se volvió':dg.guardados+' diferenciales se volvieron'} a calcular con los días nuevos.`:'')
   +(mal.length?` <b style="color:var(--red)" data-pn-difs-faltan>Faltó volver a calcular ${plural(mal.length,'diferencial','diferenciales')} (${esc(mal.map(x=>'#'+(x.w.no_trab??'—')).join(', '))}): ${dg.error?esc(dg.error):'alguien los cambió después de la revisión'}. Revísalos en la proyección, en «Diferenciales».</b>`:'');
  const gs=st.hecho.centros.filter(c=>c.personas);
  if(gs.length){const n=gs.reduce((s,c)=>s+Number(c.personas),0);return `<div class="pn-av" role="status" tabindex="-1" style="border-color:var(--green);background:var(--green-bg,#e8f5ec)" data-pn-hecho><b>Guardado.</b> ${plural(n,'persona','personas')} de ${esc([...new Set(gs.map(c=>c.nombre))].join(', '))}: ${gs[0].quitar?'vuelven a llevar lo mismo que su centro':'la proyección, las faltas y los créditos ya usan sus propios días'}.${recalculo} Si ya habías generado la proyección o la conciliación de esta semana, vuelve a hacerlas.</div>`;}
  return `<div class="pn-av" role="status" tabindex="-1" style="border-color:var(--green);background:var(--green-bg,#e8f5ec)" data-pn-hecho><b>Guardado.</b> ${esc(st.hecho.centros.map(c=>c.nombre).join(', '))}: la proyección, las faltas y los créditos ya usan estos días.${recalculo}</div>`;
 }
 /* Incapacidades por aplicar, según el servidor: las que hay que recalcular detienen la nómina; las demás sólo faltan. */
 function pendientesHtml(){
  const m=new Map();for(const c of st.datos.centros)for(const p of c.imss_pendientes||[]){const k=c.obra_id+p.caso_id;if(!m.has(k))m.set(k,{o:c.obra_id,nombre:c.nombre,caso:p.caso_id,numero:p.numero,semanas:[]});m.get(k).semanas.push(p);}
  const im=[...m.values()];if(!im.length)return '';
  const movidas=im.some(i=>i.semanas.some(p=>p.movida!==false)),sueltas=im.some(i=>i.semanas.some(p=>p.movida===false));
  return `<div class="pn-av rojo" role="alert" data-pn-imss><b>Falta aplicar ${plural(im.length,'incapacidad','incapacidades')} en estas nóminas.</b> Abre cada una, revisa los días y guarda.${movidas?' Las marcadas «recalcular» detienen la proyección hasta que se guarden.':''}${sueltas?' Mientras falten las demás, esos días se pagarían completos.':''}${im.map(i=>`<div style="margin-top:6px">#${esc(i.numero??'—')} · ${esc(i.nombre)} ${i.semanas.sort((a,b)=>a.semana-b.semana).map(p=>`<button type="button" class="btn" data-pn="imss" data-o="${esc(i.o)}" data-caso="${esc(i.caso)}" data-sem="${Number(p.semana)}">S${Number(p.semana)} · ${plural(Number(p.dias),'día','días')}${p.movida===false?'':' · recalcular'}</button>`).join(' ')}</div>`).join('')}</div>`;
 }
 async function abrirImss(caso,sem,obra){
  if(OBRA?.id!==obra){toast(`Abre el centro ${centro(obra)?.nombre||''} para volver a aplicar esta incapacidad.`,'err');return;}
  if(typeof ctrlPermisoSalud==='function'&&!(await ctrlPermisoSalud()).salud){toast('Las incapacidades las aplica una cuenta de administración o contabilidad.','err');return;}
  await openCtrlCasosIMSS();
  if(!(window._CTRLIMSS||[]).some(c=>c.id===caso)){toast('No se encontró el certificado. Búscalo en Incidentes, incapacidades y ST-7.','err');return;}
  openCtrlSemanaIMSS(caso,sem);
 }
 async function exportar(){
  if(!st.personas)return;
  try{
   const f=st.f,p=repartir(f.fecha,f.corte),r=calcular(st.personas,f),X=XLSX,wb=X.utils.book_new(),M=ST.money,C=ST.cellC,L=ST.cell;
   const enc=['CENTRO','NO. TRAB.','NOMBRE COMPLETO','SD','SDI','SEMANA NORMAL',...TABS.flatMap(([k])=>['BRUTO','ISR ANTES DE SUBSIDIO','SUBSIDIO','ISR','IMSS','SUELDO NETO'].map(t=>`${t} ${p[k].dias} DÍAS`)),'NETO CAPTURADO A MANO'];
   const filas=r.filas.map(x=>[centro(x.w.obra_id)?.nombre||'',x.w.no_trab??'',fullName(x.w),Number(x.w.sd)||0,Number(x.w.sdi)||0,x.semana,...x.det.flatMap((d,i)=>[d.bruto,d.isrBruto,d.subsidio,d.isr,d.imssObr,i?x.segunda:x.primera]),x.mano.some(m=>m)?'SÍ':'']);
   const est=[L,C,L,...Array(15).fill(M),C],fin=enc.length-1;
   const rows=[['PARÁMETROS DE NÓMINA'],[TABS.map(([k])=>`${dmy(p[k].desde)} al ${dmy(p[k].hasta)}: ${p[k].dias} días, pago ${dmy(f[k].fecha_pago)}`).join(' · ')+' · Sueldo antes de faltas, créditos y previsión · Consultado '+fechaHoraMexico()],enc,...filas];
   const ws=buildSheet(rows,[ST.title,[ST.sub],ST.head,...filas.map(()=>est)],[28,10,38,11,11,13,...Array(12).fill(13),13],[{s:{r:0,c:0},e:{r:0,c:fin}},{s:{r:1,c:0},e:{r:1,c:fin}}],[{hpt:26},{hpt:16},{hpt:42}]);
   ws['!autofilter']={ref:X.utils.encode_range({s:{r:2,c:0},e:{r:2+filas.length,c:fin}})};X.utils.book_append_sheet(wb,ws,'Sueldos');
   wb.__auditObraIds=[...new Set(st.personas.map(w=>w.obra_id))];
   await dl(wb,`PARAMETROS_NOMINA_${p.primera.desde}_${p.segunda.hasta}.xlsx`);toast('Excel generado.','ok');
  }catch(e){toast(falla(e),'err');}
 }
 root.PLATINUM_PARAMETROS=Object.freeze({abrir,repartir,cambioDeAnio,calcular,recalcularFaltas,recalcularDiferenciales,fiscales,pares,grupos,porContratista,corteValido});
})(typeof window!=='undefined'?window:globalThis);
