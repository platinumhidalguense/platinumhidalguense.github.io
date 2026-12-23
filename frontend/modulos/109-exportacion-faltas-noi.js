/* Faltas e incapacidades para NOI (2026-12-23): Excel con la plantilla oficial «Faltas» de Aspel NOI 11 (carpeta Ejemplos), que se
   importa en Nómina > Faltas > Importar faltas. Sustituye la captura día por día. Sólo lectura: no cambia incidencias, casos IMSS,
   descuentos, sueldos ni cierres.
   Fuentes: incidencias_empleados (AUSENCIA aplicada, con su fecha exacta), control_casos_imss (sólo con permiso de salud) y la ficha.
   NOI guarda una falta por trabajador y día (llave clave + fecha): con «Actualizar información» volver a importar no duplica, pero
   tampoco borra en NOI una falta que aquí se anuló. */
(function(root){
 'use strict';
 /* ---------------- Núcleo puro (sin DOM ni red) ---------------- */
 const HOJA='Faltas';
 // Encabezados y orden exactos de la plantilla: la asociación automática de NOI va por orden de columnas.
 const COLUMNAS=Object.freeze([['clave','Clave trabajador',11],['tipo','Tipo falta',9],['pct','% falta',9],['certificado','Certificado IMSS',14],['pct_imss','% pagado por IMSS',12],
  ['desde','Fecha inicio',12],['hasta','Fecha fin',12],['incapacidad','Clave tipo de incapacidad',14],['obs','Observaciones',24]].map(Object.freeze));
 const AUSENTISMO=Object.freeze([2,9]);// catálogo NOI: 2 con séptimo día, 9 sin séptimo día
 /* Ramo del certificado → tipo de falta, clave de incapacidad y porcentajes, como en los ejemplos de Aspel (tipo 1 sin porcentajes). */
 const RAMOS=Object.freeze({
  ENFERMEDAD_GENERAL:Object.freeze({tipo:1,incapacidad:2,pct:null,pct_imss:null,texto:'Incapacidad · enfermedad general'}),
  MATERNIDAD:Object.freeze({tipo:1,incapacidad:3,pct:null,pct_imss:null,texto:'Incapacidad · maternidad'}),
  RIESGO_TRABAJO:Object.freeze({tipo:17,incapacidad:1,pct:100,pct_imss:100,texto:'Incapacidad · riesgo de trabajo'})
 });
 const MOTIVOS=Object.freeze({
  SIN_FICHA:'No se encontró su ficha (papelera o sin acceso)',
  OTRO_CENTRO:'Ahora está en otro centro, con otro número. Captúrala a mano en el centro que le pagó esos días',
  DE_OTRO_CENTRO:'Se capturó en su centro anterior. Captúrala a mano sólo si este centro le paga esos días',
  SIN_NUMERO:'La ficha no tiene número de trabajador',
  PERIODICIDAD:'Su nómina no es de este tipo (semanal o quincenal). Elige la que le toca o captúrala a mano',
  AJUSTE:'Falta retroactiva. Si no la cubre un certificado, captúrala a mano en la nómina de NOI que la descuenta',
  NUMERO_REPETIDO:'Su número de trabajador lo tiene otra persona de este archivo',
  FUERA_DE_CONTRATO:'Fecha anterior a su ingreso o posterior a su baja',
  TIPO:'Tipo de falta sin equivalencia automática. Captúrala a mano',
  CUBIERTA:'Ese día ya va como incapacidad. Si ya estaba en NOI como falta, bórrala allá',
  ANULADA:'Se anuló en la plataforma. Si ya estaba en NOI, bórrala allá',
  SIN_CERTIFICADO:'Falta el certificado del IMSS o sus datos',
  FOLIO:'Folio de certificado vacío o no válido (dos letras y seis números)',
  ENCIMADA:'Se encima con otro certificado de la misma persona'
 });
 const FOLIO=/^[A-Z]{2}\d{6}$/;
 const iso=v=>v==null?'':String(v).slice(0,10);
 const dia=(f,n)=>{const d=new Date(f+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const esDomingo=f=>new Date(f+'T00:00:00Z').getUTCDay()===0;
 const ultima=(...xs)=>xs.flatMap(x=>[x?.created_at,x?.updated_at]).filter(Boolean).sort((a,b)=>Date.parse(a)-Date.parse(b)).pop()||null;
 const nombreDe=w=>w?[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' '):'';
 /* La persona estaba contratada ese día según su ficha (ciclo actual y, si reingresó, el anterior). */
 function contratado(w,f){
  const alta=iso(w.fecha_alta),re=iso(w.fecha_reingreso),baja=iso(w.fecha_baja),esBaja=w.estatus==='BAJA';
  if(re&&f>=re)return !esBaja||!baja||baja<re||f<=baja;
  if(alta&&f<alta)return false;
  return !(baja&&(esBaja||re&&baja<re)&&f>baja);
 }
 function construir({obraId,semana,faltas=[],casos=[],fichas=[]}){
  const ficha=new Map(fichas.map(w=>[w.id,w])),filas=[],excluidas=[],cubiertos=new Set();
  const persona=id=>{const w=ficha.get(id);return {trabajador_id:id,nombre:nombreDe(w)||'Sin ficha',no:w?.no_trab??null};};
  const impide=id=>{const w=ficha.get(id);
   return !w||w.eliminado?'SIN_FICHA':w.obra_id!==obraId?'OTRO_CENTRO':Number.isInteger(Number(w.no_trab))&&Number(w.no_trab)>0?(w.periodo_pago||'SEMANAL')!==(semana.periodicidad||'SEMANAL')?'PERIODICIDAD':null:'SIN_NUMERO';};
  const diasDe=s=>Array.isArray(s.detalle_dias)?s.detalle_dias:[];
  const ajeno=x=>!!x.obra_id&&x.obra_id!==obraId;
  const fuera=(base,motivo)=>excluidas.push({...base,motivo});
  for(const c of [...casos].sort((a,b)=>iso(a.certificado_desde).localeCompare(iso(b.certificado_desde))||String(a.id).localeCompare(String(b.id)))){
   if(c.estado==='DESCARTADO')continue;
   if(!c.certificado_desde||!c.certificado_hasta){
    // Caso abierto que aún espera su certificado: no hay fechas que exportar, pero se dice.
    const w=ficha.get(c.trabajador_id),f=iso(c.fecha_evento);
    if(c.estado!=='CERRADO'&&(f||iso(c.created_at))<=semana.hasta&&(!w||contratado(w,semana.desde)||contratado(w,semana.hasta)))fuera({...persona(c.trabajador_id),clase:'INCAPACIDAD',concepto:'Incapacidad',desde:f,hasta:f,creada:c.created_at||null,capturada:ultima(c),sinFechas:true},'SIN_CERTIFICADO');
    continue;
   }
   const dias=[];for(let f=iso(c.certificado_desde)>semana.desde?iso(c.certificado_desde):semana.desde;f<=iso(c.certificado_hasta)&&f<=semana.hasta;f=dia(f,1))dias.push(f);
   if(!dias.length)continue;
   const r=RAMOS[c.ramo_certificado],folio=String(c.folio_certificado||'').trim().toUpperCase(),w=ficha.get(c.trabajador_id);
   const base={...persona(c.trabajador_id),clase:'INCAPACIDAD',concepto:r?.texto||'Incapacidad',desde:dias[0],hasta:dias[dias.length-1],folio,creada:c.created_at||null,
    // Quién paga cada día se guarda por semana: también es un cambio del caso.
    capturada:ultima(c,...(c.semanas||[]).filter(s=>diasDe(s).some(d=>iso(d.fecha)>=semana.desde&&iso(d.fecha)<=semana.hasta)))};
   const no=impide(c.trabajador_id)||(ajeno(c)?'DE_OTRO_CENTRO':null);if(no){fuera(base,no);continue;}
   const vigentes=dias.filter(f=>contratado(w,f));
   if(!vigentes.length){fuera(base,'FUERA_DE_CONTRATO');continue;}
   base.desde=vigentes[0];base.hasta=vigentes[vigentes.length-1];
   if(!r||c.tipo_certificado==='SIN_CERTIFICADO'){fuera(base,'SIN_CERTIFICADO');continue;}
   if(!FOLIO.test(folio)){fuera(base,'FOLIO');continue;}
   if(vigentes.some(f=>cubiertos.has(c.trabajador_id+'|'+f))){fuera(base,'ENCIMADA');continue;}
   vigentes.forEach(f=>cubiertos.add(c.trabajador_id+'|'+f));
   const pagador=new Map((c.semanas||[]).flatMap(diasDe).map(d=>[iso(d.fecha),d.pagador]));
   filas.push({...base,clave:Number(w.no_trab),tipo:r.tipo,pct:r.pct,certificado:folio,pct_imss:r.pct_imss,incapacidad:r.incapacidad,obs:null,dias:vigentes.length,empresa:vigentes.filter(f=>pagador.get(f)==='EMPRESA'),
    // El certificado y la calificación del caso no coinciden: el tipo de falta cambia el pago y el timbrado.
    revisar:c.ramo_certificado==='RIESGO_TRABAJO'?['NO_APLICA','NO_TRABAJO'].includes(c.calificacion_rt):c.calificacion_rt==='SI_TRABAJO'});
  }
  const vistos=new Set();
  for(const i of [...faltas].sort((a,b)=>(a.estado==='ANULADO')-(b.estado==='ANULADO'))){
   const f=iso(i.fecha_aplicacion),llave=i.empleado_id+'|'+f,aplica=[iso(i.desde_aplicacion),iso(i.hasta_aplicacion)],enSemana=f>=semana.desde&&f<=semana.hasta;
   // Retroactiva: ocurrió en una fecha y se descuenta en otra nómina. Se muestra en las dos, sin exportarla en ninguna.
   const ajuste=!!i.retroactivo&&!!aplica[0]&&!!aplica[1]&&(f<aplica[0]||f>aplica[1]),anulada=i.estado==='ANULADO';
   if(!anulada&&i.estado!=='APLICADO'||i.clase!=='AUSENCIA'||!(enSemana||ajuste&&aplica[0]<=semana.hasta&&aplica[1]>=semana.desde)||vistos.has(llave))continue;
   const w=ficha.get(i.empleado_id),no=impide(i.empleado_id),tipo=Number(i.id_incidencia),base={...persona(i.empleado_id),clase:'FALTA',concepto:tipo===9?'Falta sin séptimo día':'Falta',desde:f,hasta:f,creada:i.created_at||null,capturada:(anulada?ultima(i):i.created_at)||null,aplica};
   if(anulada){
    // Sólo importa si pudo llegar a NOI con la clave de este centro, y si el archivo no la sobrescribe.
    if(no||ajeno(i)||ajuste||!contratado(w,f)||filas.some(x=>x.trabajador_id===i.empleado_id&&x.desde===f))continue;
    vistos.add(llave);fuera(base,'ANULADA');continue;
   }
   vistos.add(llave);
   const motivo=cubiertos.has(llave)?'CUBIERTA':!no&&!contratado(w,f)?'FUERA_DE_CONTRATO':ajuste?'AJUSTE':no||(ajeno(i)?'DE_OTRO_CENTRO':!AUSENTISMO.includes(tipo)?'TIPO':null);
   if(motivo){fuera(base,motivo);continue;}
   filas.push({...base,clave:Number(w.no_trab),tipo,pct:100,certificado:null,pct_imss:null,incapacidad:null,obs:null,dias:1});
  }
  // Dos personas con la misma clave se sobrescribirían en NOI: ninguna sale hasta corregirlo.
  const duenos=new Map();for(const x of filas){if(!duenos.has(x.clave))duenos.set(x.clave,new Set());duenos.get(x.clave).add(x.trabajador_id);}
  const orden=(a,b)=>(a.clave??a.no??0)-(b.clave??b.no??0)||a.nombre.localeCompare(b.nombre,'es')||a.desde.localeCompare(b.desde);
  const limpias=filas.filter(x=>duenos.get(x.clave).size===1||(fuera(x,'NUMERO_REPETIDO'),false));
  return {filas:limpias.sort(orden),excluidas:excluidas.sort(orden)};
 }
 function resumen(filas){
  const n=(xs,k)=>new Set(xs.map(x=>x[k])).size,faltas=filas.filter(x=>x.clase==='FALTA'),inc=filas.filter(x=>x.clase==='INCAPACIDAD');
  return {renglones:filas.length,personas:n(filas,'trabajador_id'),faltas:faltas.length,incapacidades:inc.length,domingos:faltas.filter(x=>esDomingo(x.desde)).length};
 }
 /* Regla de captura en NOI: la semana completa lleva también el domingo; el descanso obligatorio se deja libre.
    Personas que faltaron todos los días hábiles y no tienen el domingo: sin él, en semana con festivo se les pagaría parte.
    En quincena se revisan las semanas de lunes a domingo que caben completas en ella. */
 function sinDomingo({filas,excluidas=[]},fichas,semana,festivo=()=>false){
  const inicios=[],ficha=new Map(fichas.map(w=>[w.id,w])),faltas=new Map();
  if(dia(semana.desde,6)===semana.hasta)inicios.push(semana.desde);
  else for(let f=semana.desde;dia(f,6)<=semana.hasta;f=dia(f,1))if(esDomingo(dia(f,6)))inicios.push(f);
  for(const x of filas)if(x.clase==='FALTA'){if(!faltas.has(x.trabajador_id))faltas.set(x.trabajador_id,{clave:x.clave,nombre:x.nombre,dias:new Set()});faltas.get(x.trabajador_id).dias.add(x.desde);}
  return inicios.flatMap(ini=>{
   const dias=[0,1,2,3,4,5,6].map(n=>dia(ini,n)),domingo=dias.find(esDomingo),habiles=dias.filter(f=>f!==domingo&&!festivo(f));
   if(festivo(domingo))return [];
   const otra=id=>filas.some(x=>x.trabajador_id===id&&x.clase!=='FALTA'&&x.desde<=dias[6]&&x.hasta>=ini)||excluidas.some(x=>x.trabajador_id===id&&x.motivo!=='ANULADA'&&!x.sinFechas&&x.desde<=domingo&&x.hasta>=domingo);
   return [...faltas].filter(([id,p])=>!p.dias.has(domingo)&&habiles.every(f=>p.dias.has(f))&&contratado(ficha.get(id),domingo)&&!otra(id)).map(([,p])=>({clave:p.clave,nombre:p.nombre,fecha:domingo}));
  });
 }
 /* Qué cambió después de cargar el reporte de NOI de esa nómina. capturadas: no existían, así que NOI pudo pagar completo.
    editadas: casos que ya existían y alguien tocó. otras: cambios que no afectan lo que pagó esta nómina, o que aún no se sabe. */
 const AJENAS=['CUBIERTA','ANULADA','FUERA_DE_CONTRATO','PERIODICIDAD','DE_OTRO_CENTRO'];
 function posteriores({filas,excluidas=[]},semana,cargado){
  const t=Date.parse(cargado),tarde=f=>!!f&&Date.parse(f)>t,r={capturadas:new Map(),editadas:new Map()};let otras=false;
  for(const x of [...filas,...excluidas]){
   const nueva=tarde(x.creada);if(!nueva&&!tarde(x.capturada))continue;
   if(x.sinFechas||AJENAS.includes(x.motivo)||x.motivo==='AJUSTE'&&!(x.aplica[0]<=semana.hasta&&x.aplica[1]>=semana.desde)){otras=true;continue;}
   const m=nueva?r.capturadas:r.editadas;
   if(!m.has(x.trabajador_id))m.set(x.trabajador_id,{clave:x.clave??x.no??'—',nombre:x.nombre,dias:new Set()});
   for(let f=x.desde;f<=x.hasta;f=dia(f,1))m.get(x.trabajador_id).dias.add(f);
  }
  const lista=m=>[...m.values()].map(x=>({...x,dias:x.dias.size}));
  return {capturadas:lista(r.capturadas),editadas:lista(r.editadas),otras};
 }
 const serial=f=>{const [y,m,d]=f.split('-').map(Number);return (Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/86400000;};
 function libro(X,filas){
  const ws={},fuente={name:'Arial',sz:10};
  COLUMNAS.forEach(([,titulo],j)=>{ws[X.utils.encode_cell({r:0,c:j})]={t:'s',v:titulo,s:{font:{...fuente,bold:true},alignment:{wrapText:true,vertical:'center'}}};});
  filas.forEach((x,i)=>COLUMNAS.forEach(([k],j)=>{
   const v=x[k];if(v==null||v==='')return;
   const fecha=k==='desde'||k==='hasta',texto=k==='certificado'||k==='obs',z=fecha?'dd/mm/yyyy':texto?'@':'0';
   ws[X.utils.encode_cell({r:i+1,c:j})]={t:texto?'s':'n',v:fecha?serial(v):texto?String(v):Number(v),z,s:{font:fuente,numFmt:z}};
  }));
  ws['!ref']=X.utils.encode_range({s:{r:0,c:0},e:{r:filas.length,c:COLUMNAS.length-1}});
  ws['!cols']=COLUMNAS.map(c=>({wch:c[2]}));ws['!rows']=[{hpt:30}];
  const wb=X.utils.book_new();X.utils.book_append_sheet(wb,ws,HOJA);
  return wb;
 }

 /* ---------------- Lecturas (sólo lectura, contexto vigente) ---------------- */
 const LOTE=80;
 async function leerSemana(obra,semana,turno){
  const P=root.PLATINUM_PERSONAL,k='faltasnoi:'+obra.id+':'+turno,leer=(t,c,f)=>P.leer(t,k+':'+c,f).then(r=>r.filas);
  const permiso=typeof ctrlPermisoSalud==='function'?await ctrlPermisoSalud():{salud:false,error:'no cargó el control de incapacidades'};
  const {desde,hasta}=semana,cert=`and(certificado_desde.lte.${hasta},certificado_hasta.gte.${desde})`;
  const ausencias=(q,mas='')=>q.select('id,obra_id,empleado_id,fecha_aplicacion,id_incidencia,clase,estado,retroactivo,desde_aplicacion,hasta_aplicacion,created_at,updated_at'+mas).eq('clase','AUSENCIA').in('estado',['APLICADO','ANULADO'])
   .or(`and(fecha_aplicacion.gte.${desde},fecha_aplicacion.lte.${hasta}),and(retroactivo.is.true,desde_aplicacion.lte.${hasta},hasta_aplicacion.gte.${desde})`);
  const certificados=(q,mas='')=>q.select('id,obra_id,trabajador_id,fecha_evento,ramo_certificado,tipo_certificado,calificacion_rt,certificado_desde,certificado_hasta,folio_certificado,estado,created_at,updated_at,semanas:control_casos_imss_semanas(detalle_dias,created_at,updated_at)'+mas).is('eliminado_en',null)
   .or(cert+`,and(certificado_desde.is.null,or(fecha_evento.is.null,fecha_evento.lte.${hasta}))`);
  // Quien cambió de centro conserva sus capturas en el anterior: se leen aparte para avisarlo aquí.
  const PERSONA=',trabajadores!inner(obra_id)',llegaron=q=>q.eq('trabajadores.obra_id',obra.id).neq('obra_id',obra.id);
  const [faltasCentro,casosCentro,faltasPrevias,casosPrevios,cierres]=await Promise.all([
   leer('incidencias_empleados','faltas',q=>ausencias(q).eq('obra_id',obra.id)),
   permiso.salud?leer('control_casos_imss','casos',q=>certificados(q).eq('obra_id',obra.id)):[],
   leer('incidencias_empleados','faltasprevias',q=>llegaron(ausencias(q,PERSONA))),
   permiso.salud?leer('control_casos_imss','casosprevios',q=>llegaron(certificados(q,PERSONA))):[],
   // El aviso de «ya se cargó NOI» es un apoyo: si no se puede leer, el archivo se genera igual y se dice.
   leer('control_cierres_nomina','cierres',q=>q.select('id,archivo_noi,noi:control_conciliacion_noi(created_at)').eq('obra_id',obra.id).not('archivo_noi','is',null).eq('snapshot->>desde',semana.desde).eq('snapshot->>hasta',semana.hasta).limit(1,{referencedTable:'noi'})).catch(()=>null)
  ]);
  const faltas=[...faltasCentro,...faltasPrevias],casos=[...casosCentro,...casosPrevios];
  const ids=[...new Set([...faltas.map(x=>x.empleado_id),...casos.map(x=>x.trabajador_id)])].filter(Boolean).sort(),fichas=[];
  for(let i=0;i<ids.length;i+=LOTE)fichas.push(...await leer('trabajadores','fichas'+i,q=>q.select('id,obra_id,eliminado,estatus,no_trab,nombres,primer_apellido,segundo_apellido,fecha_alta,fecha_baja,fecha_reingreso,periodo_pago').in('id',ids.slice(i,i+LOTE))));
  const noi=(cierres||[]).map(c=>({archivo:c.archivo_noi,cargado:c.noi?.[0]?.created_at||null})).filter(c=>c.cargado).sort((a,b)=>b.cargado.localeCompare(a.cargado))[0]||null;
  return {faltas,casos,fichas,permiso,noi,sinCierres:!cierres};
 }

 /* ---------------- Vista ---------------- */
 const festivo=f=>{try{return root.PLATINUM_JORNADA.descansosObligatorios(f.slice(0,4)).some(d=>d.fecha===f);}catch(e){return false;}};
 const obraActual=()=>typeof OBRA!=='undefined'?OBRA:null;
 const aviso=(m,c)=>{if(typeof toast==='function')toast(m,c);};
 const st={turno:0,obra:null,semanas:[],semana:null,datos:null,resultado:null};
 const el=id=>document.getElementById(id);
 const escH=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ddmm=f=>f?f.slice(8,10)+'/'+f.slice(5,7)+'/'+f.slice(0,4):'';
 const momento=t=>t?new Date(t).toLocaleString('es-MX',{timeZone:'America/Mexico_City',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'';
 const plural=(n,uno,varios)=>n+' '+(n===1?uno:varios);
 function vigente(t,c,obra){
  const P=root.PLATINUM_PERSONAL;
  return t===st.turno&&el('fnoi-root')?.dataset.obra===String(obra.id)&&(!P||P.vigente(c))&&obraActual()?.id===obra.id;
 }
 function abrir(){
  const obra=obraActual(),I=root.PLATINUM_IDSE;
  if(!obra){aviso('Selecciona un centro de trabajo.','err');return;}
  if(!I){aviso('No cargó el calendario del centro. Recarga la plataforma.','err');return;}
  Object.assign(st,{obra,semanas:[],semana:st.obra?.id===obra.id?st.semana:null,datos:null,resultado:null});
  const empresa=typeof razonSocialEmpresa==='function'&&typeof empresaDeObra==='function'?razonSocialEmpresa(empresaDeObra(obra)):obra.empresa_codigo||'';
  modal(`<div class="m-head"><h2 id="fnoi-titulo">Faltas e incapacidades para NOI</h2><span class="idse-contexto">${escH(obra.nombre)}${empresa?' · '+escH(empresa):''}</span><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="fnoi-root" data-obra="${escH(obra.id)}">
    <p class="idse-nota">Excel con la plantilla oficial de NOI 11 para importar en un paso las faltas y certificados de la semana. No cambia nada en la plataforma.</p>
    <div class="idse-filtros">
     <div class="idse-filtro-semana"><label for="fnoi-semana">Nómina</label><select id="fnoi-semana" disabled><option>Consultando calendario…</option></select></div>
     <div class="idse-generar"><button type="button" class="btn dark" id="fnoi-excel" disabled>Generar Excel</button></div>
    </div>
    <p id="fnoi-estado" class="idse-estado" role="status" aria-live="polite">Consultando faltas del centro…</p>
    <div id="fnoi-avisos" class="idse-avisos"></div>
    <details id="fnoi-excluidas" class="idse-excepciones" hidden><summary></summary><div></div></details>
    <div class="tbl-card idse-tabla" id="fnoi-tabla" tabindex="0" aria-labelledby="fnoi-estado"></div>
    <details class="idse-excepciones"><summary>Cómo importarlo en NOI</summary><ol class="fhint">
     <li>Con la nómina de estas fechas abierta: <b>Nómina › Faltas › Importar faltas › Siguiente</b>.</li>
     <li>Tipo <b>Excel</b>, elige el archivo y la hoja <b>${HOJA}</b>. Actualización: <b>Actualizar información</b>. Asociación: <b>Automática</b>. Marca <b>La primera fila con nombres de campo</b>.</li>
     <li>Compara la vista preliminar con esta tabla y presiona <b>Iniciar</b>.</li>
     <li>Si después anulas una falta aquí, quítala también en NOI: importar de nuevo no la borra. Lo mismo si un certificado la sustituye.</li></ol></details>
   </div>
   <div class="m-foot"><button type="button" class="btn" id="fnoi-recargar" disabled>Actualizar</button><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg idse-modal');
  el('fnoi-semana').onchange=e=>{st.semana=st.semanas.find(s=>s.id===e.target.value)||null;return cargar(obra);};
  el('fnoi-excel').onclick=generar;
  el('fnoi-recargar').onclick=()=>cargar(obra);
  return cargar(obra);
 }
 async function cargar(obra){
  const t=++st.turno,c=root.PLATINUM_PERSONAL?.contexto(),I=root.PLATINUM_IDSE;
  st.datos=st.resultado=null;el('fnoi-excel').disabled=true;
  el('fnoi-estado').setAttribute('role','status');el('fnoi-estado').textContent='Consultando faltas del centro…';el('fnoi-avisos').innerHTML='';el('fnoi-tabla').innerHTML='';el('fnoi-excluidas').hidden=true;
  try{
   if(!st.semanas.length){
    const cal=await root.PLATINUM_PERIODOS.cargar(obra.id);if(!vigente(t,c,obra))return;
    const estricto=!!root.PLATINUM_PERIODOS.estricto(obra),base=typeof semanaBaseObra==='function'?semanaBaseObra(obra):(obra.semana_base||obra.fecha_inicio||'2026-03-30');
    const periodos=cal?.periodos||[];
    const hoy=root.PLATINUM_PERIODOS.fechaLocal?root.PLATINUM_PERIODOS.fechaLocal(new Date()):today();
    // La numeración semanal sigue corriendo (54, 55…): se ofrece hasta tres meses después de hoy, como en Altas y bajas para IDSE.
    st.semanas=I.semanasCentro({periodos,estricto,base:estricto?null:String(base).slice(0,10),hasta:dia(hoy,91)});
    // Un centro PLATINUM que paga por quincena (ADMON QUINCENAL) tiene documentadas sus quincenas: se ofrecen y abre en ellas.
    const quincenas=estricto?[]:I.semanasCentro({periodos:periodos.filter(p=>p?.periodicidad==='QUINCENAL'),estricto:true});
    st.semanas=[...st.semanas,...quincenas].sort((a,b)=>a.desde.localeCompare(b.desde)||a.hasta.localeCompare(b.hasta));
    if(!st.semanas.length)throw Error('El centro no tiene periodos NOI documentados. Incorpóralos en Recibos PDF y XML → Calendario NOI.');
    const deHoy=(quincenas.length?quincenas:st.semanas).filter(s=>s.desde<=hoy&&s.hasta>=hoy);
    st.sinQuincena=!!quincenas.length&&!deHoy.length;
    st.semana=st.semanas.find(s=>s.id===st.semana?.id)||deHoy.find(s=>s.periodicidad==='SEMANAL')||deHoy[0]||I.semanaInicial(quincenas.length?quincenas:st.semanas,hoy);
    const sel=el('fnoi-semana');
    sel.innerHTML=st.semanas.slice().reverse().map(s=>`<option value="${escH(s.id)}"${s.id===st.semana.id?' selected':''}>${escH(I.etiquetaSemana(s))}</option>`).join('');
    sel.disabled=false;
   }
   const datos=await leerSemana(obra,st.semana,t);
   if(!vigente(t,c,obra))return;
   st.datos=datos;el('fnoi-recargar').disabled=false;calcular();
  }catch(e){
   if(!vigente(t,c,obra))return;
   el('fnoi-estado').setAttribute('role','alert');el('fnoi-estado').textContent='No se pudieron consultar las faltas: '+(root.textoError?.(e)??e.message);el('fnoi-recargar').disabled=false;
  }
 }
 function calcular(){
  if(!st.datos||!st.semana)return;
  st.resultado=construir({obraId:st.obra.id,semana:st.semana,...st.datos});
  pintar();
 }
 function pintar(){
  const {filas,excluidas}=st.resultado,r=resumen(filas),d=st.datos,av=[];
  el('fnoi-estado').textContent=(r.renglones?plural(r.faltas,'día de falta','días de falta')+' y '+plural(r.incapacidades,'incapacidad','incapacidades')+' · '+plural(r.personas,'persona','personas'):'Sin faltas ni incapacidades para exportar')+' · '+root.PLATINUM_IDSE.etiquetaSemana(st.semana);
  el('fnoi-excel').disabled=!filas.length||!!d.permiso.error;
  if(d.noi){
   const p=posteriores(st.resultado,st.semana,d.noi.cargado),quienes=xs=>xs.map(x=>'#'+x.clave+' '+x.nombre+' ('+plural(x.dias,'día','días')+')').join(', ')+'.',que=[];
   if(p.capturadas.length)que.push('Después se capturaron faltas o incapacidades de '+plural(p.capturadas.length,'persona','personas')+', así que NOI pudo pagar completo: '+quienes(p.capturadas));
   if(p.editadas.length)que.push('Después se editaron casos del IMSS. Revisa si cambió el certificado o quién paga: '+quienes(p.editadas));
   if(p.otras)que.push('Hay cambios posteriores en «No van en el archivo».');
   if(!que.length)que.push(d.permiso.salud?'No hay nada capturado ni editado después.':'No hay faltas capturadas después.');
   if(!d.permiso.salud)que.push('Las incapacidades no se revisaron.');
   av.push('El '+momento(d.noi.cargado)+' ya se cargó el reporte de NOI de esta semana ('+d.noi.archivo+'). '+que.join(' '));
  }
  if(st.sinQuincena)av.push('La quincena vigente no está documentada. Incorpórala en Recibos PDF y XML → Calendario NOI.');
  if(d.sinCierres)av.push('No se pudo revisar si esta semana ya tiene reporte de NOI cargado.');
  if(!d.permiso.salud)av.push(d.permiso.error?'No se pudo comprobar tu permiso para ver incapacidades. Presiona «Actualizar» antes de generar.':'Tu usuario no ve incapacidades: alguna de estas faltas puede tener certificado. Pide a un ADMIN o CONTADOR que genere el archivo.');
  const lista=xs=>xs.map(x=>'#'+x.clave+' '+x.nombre+' ('+ddmm(x.fecha||x.desde)+')').join(', '),domingo=sinDomingo(st.resultado,d.fichas,st.semana,festivo),fe=filas.filter(x=>x.clase==='FALTA'&&festivo(x.desde));
  if(domingo.length)av.push('Faltaron todos los días hábiles y no tienen el domingo. Si fue semana completa, captúralo y presiona «Actualizar»: '+lista(domingo)+'.');
  if(fe.length)av.push('Hay faltas en descanso obligatorio, que se deja libre. Revisa si van: '+lista(fe)+'.');
  const rt=filas.filter(x=>x.revisar),folios=xs=>xs.map(x=>'#'+x.clave+' '+x.nombre+' ('+x.certificado+')').join(', '),como=rt.filter(x=>x.tipo===17),falta=rt.filter(x=>x.tipo!==17);
  if(como.length)av.push('Revisa antes de importar. Van como riesgo de trabajo por su certificado, pero el caso no está calificado así: '+folios(como)+'.');
  if(falta.length)av.push('Revisa antes de importar. Su certificado no es de riesgo de trabajo, pero el IMSS calificó el caso como tal: '+folios(falta)+'.');
  const emp=filas.filter(x=>x.empresa?.length);
  if(emp.length)av.push('Estos días de certificado los paga la empresa y el archivo los lleva como incapacidad. Revisa que NOI los pague: '+emp.map(x=>'#'+x.clave+' '+x.nombre+' ('+x.empresa.map(ddmm).join(', ')+')').join(', ')+'.');
  // La falta que inicia el mismo día que el certificado se sobrescribe al importar; las demás se quedan en NOI.
  const borrar=excluidas.filter(x=>x.motivo==='ANULADA'||x.motivo==='CUBIERTA'&&!filas.some(y=>y.trabajador_id===x.trabajador_id&&y.desde===x.desde));
  if(borrar.length)av.push('Estas faltas se anularon o las cubre un certificado. Si ya las habías importado, bórralas en NOI: '+lista(borrar.map(x=>({...x,clave:x.no})))+'.');
  el('fnoi-avisos').innerHTML=av.map(x=>'<p class="idse-aviso" role="note">'+escH(x)+'</p>').join('');
  el('fnoi-tabla').innerHTML='<table class="idse"><thead><tr>'+['Clave','Trabajador','Concepto','Tipo NOI','Inicio','Fin','Certificado','Capturada o editada'].map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'
   +(filas.length?filas.map(x=>'<tr><td class="idse-clave">'+x.clave+'</td><td>'+escH(x.nombre)+'</td><td>'+escH(x.concepto)+'</td><td>'+x.tipo+'</td><td class="idse-fecha">'+ddmm(x.desde)+'</td><td class="idse-fecha">'+ddmm(x.hasta)+'</td><td class="idse-clave">'+escH(x.certificado||'')+'</td><td class="idse-fecha">'+escH(momento(x.capturada))+'</td></tr>').join('')
    :'<tr><td colspan="8"><div class="empty">No hay nada que importar en NOI para esta semana.</div></td></tr>')+'</tbody></table>';
  const det=el('fnoi-excluidas'),g=new Map();
  for(const x of excluidas){const k=[x.trabajador_id,x.motivo,x.clase,x.motivo==='AJUSTE'?x.aplica.join():x.folio||''].join('|');if(!g.has(k))g.set(k,{...x,fechas:[]});g.get(k).fechas.push(!x.desde?'Sin fecha':x.desde===x.hasta?ddmm(x.desde):ddmm(x.desde)+' – '+ddmm(x.hasta));}
  det.hidden=!excluidas.length;
  det.querySelector('summary').textContent='No van en el archivo: '+excluidas.length;
  det.querySelector('div').innerHTML='<div class="tbl-card idse-tabla-exc"><table class="idse"><thead><tr><th scope="col">Clave</th><th scope="col">Trabajador</th><th scope="col">Concepto</th><th scope="col">Fechas</th><th scope="col">Motivo</th></tr></thead><tbody>'
   +[...g.values()].map(x=>'<tr><td class="idse-clave">'+escH(x.no??'—')+'</td><td>'+escH(x.nombre)+'</td><td>'+escH(x.concepto)+'</td><td>'+x.fechas.join(', ')+'</td><td>'+escH(MOTIVOS[x.motivo])+(x.motivo==='FOLIO'&&x.folio?': '+escH(x.folio):x.motivo==='AJUSTE'?': '+x.aplica.map(ddmm).join(' al '):'')+'</td></tr>').join('')+'</tbody></table></div>';
 }
 function generar(){
  if(!st.resultado?.filas.length||obraActual()?.id!==st.obra?.id)return;
  const X=root.XLSX;if(!X){aviso('No se cargó el generador de Excel. Recarga la página.','err');return;}
  try{
   const wb=libro(X,st.resultado.filas),nombre=root.PLATINUM_IDSE.nombreArchivo('FALTAS',st.obra,st.semana).replace(/^IDSE_/,'NOI_');
   X.writeFile(wb,nombre);wb.__auditObraIds=[st.obra.id];
   if(typeof registrarExportacion==='function')Promise.resolve(registrarExportacion(wb,nombre)).catch(()=>{});
   aviso('Excel generado: '+plural(st.resultado.filas.length,'renglón','renglones')+'. Impórtalo en NOI con «Actualizar información».','ok');
  }catch(e){aviso('No se pudo generar el Excel: '+(root.textoError?.(e)??e.message),'err');}
 }
 root.PLATINUM_FALTAS_NOI=Object.freeze({abrir,HOJA,COLUMNAS,MOTIVOS,contratado,construir,resumen,sinDomingo,posteriores,libro,_estado:()=>st});
})(typeof window!=='undefined'?window:globalThis);
