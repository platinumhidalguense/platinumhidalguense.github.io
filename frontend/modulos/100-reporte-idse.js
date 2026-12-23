/* Movimientos para IDSE (2026-12-04): reporte de APOYO para capturar altas (alta inicial y cada reingreso) y bajas en IDSE.
   Sólo lectura: no escribe fichas, historial, acuses ni estados IMSS, y no es el archivo oficial de carga de IDSE. Es
   independiente del layout de altas NOI (45), del SUA y de los TXT: no los reutiliza ni los sustituye.
   Fuentes: vista historial_laboral_efectivo (excluye bajas revertidas y restaura sus modificaciones intermedias), fichas de
   trabajadores (identidad y eventos sin historial) y el calendario del centro (PLATINUM_PERIODOS + semana_base/fecha_inicio).
   La semana se asigna por la FECHA EFECTIVA del movimiento, nunca por la fecha de captura, cierre o fotografía.
   Altas (2026-12-16): después de la CURP va el sueldo base de cotización (SDI) del ingreso; ver sdiIngreso. */
(function(root){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??'');
 /* ---------------- Núcleo puro (sin DOM ni red) ---------------- */
 const ISO=/^\d{4}-\d{2}-\d{2}$/;
 const MESES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
 const ACCIONES=['ALTA','BAJA','REACTIVACION','MODIFICACION','CORRECCION_REINGRESO','BAJA_REVERTIDA'];
 const TIPOS={ALTAS:'ALTA',BAJAS:'BAJA'};
 const COLUMNAS=Object.freeze({
  ALTAS:Object.freeze([['nss','NSS',15],['nombres','Nombre',26],['primer_apellido','Apellido paterno',22],['segundo_apellido','Apellido materno',22],['curp','CURP',23],['sdi','Sueldo base de cotización (SDI)',17],['fecha','Fecha de ingreso',17]]),
  BAJAS:Object.freeze([['nss','NSS',15],['nombres','Nombre',26],['primer_apellido','Apellido paterno',22],['segundo_apellido','Apellido materno',22],['fecha','Fecha de baja',17]])
 });
 function fechaValida(v){
  if(typeof v!=='string'||!ISO.test(v))return false;
  const d=new Date(v+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
 }
 /* Texto de fecha tal como viene de la fuente: se recorta la hora si la trae; un valor inválido se conserva para trazabilidad. */
 function normFecha(v){
  if(v==null)return null;
  const s=String(v).trim();
  if(!s)return null;
  return /^\d{4}-\d{2}-\d{2}(?:[T ].*)?$/.test(s)?s.slice(0,10):s;
 }
 function dia(iso,n){const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
 function fechaTexto(iso){return fechaValida(iso)?iso.slice(8,10)+'/'+iso.slice(5,7)+'/'+iso.slice(0,4):'';}
 function rango(d,h){
  const [a,m,x]=d.split('-').map(Number),[b,n,y]=h.split('-').map(Number);
  return a===b&&m===n?`${x}–${y} ${MESES[m-1]} ${a}`:a===b?`${x} ${MESES[m-1]} – ${y} ${MESES[n-1]} ${a}`:`${x} ${MESES[m-1]} ${a} – ${y} ${MESES[n-1]} ${b}`;
 }
 const perTexto=p=>p==='QUINCENAL'?'Quincenal':p==='MENSUAL'?'Mensual':'Semanal';

 /* Semanas del centro. Mismo criterio que periodo_semana_de_fecha / semRange / isoWeekDe:
    - JIRE (calendario estricto): sólo periodos NOI documentados ORDINARIOS (cualquier periodicidad); nunca aritmética.
    - PLATINUM: periodos SEMANALES documentados y, fuera de ellos, la numeración del centro: semana n = base + 7(n−1),
      base = semana_base, fecha_inicio o 30/03/2026 (semanaBaseObra). La numeración sigue corriendo al cambiar de año (53, 54,
      55…) y el ejercicio de cada semana es el de su jueves (ejercicio_semana en el servidor). `hasta` = última fecha que debe
      quedar numerada; siempre se numeran por lo menos 53 semanas. */
 function semanasCentro({periodos=[],estricto=false,base=null,hasta:limite=null}={}){
  const docs=(periodos||[]).filter(p=>p&&(p.clase||'ORDINARIO')==='ORDINARIO'&&p.es_principal!==false&&fechaValida(p.desde)&&fechaValida(p.hasta)&&p.desde<=p.hasta
   &&(estricto||(p.periodicidad||'SEMANAL')==='SEMANAL'));
  const semanas=docs.map(p=>({id:'p:'+p.periodo_id,documentado:true,clave:Number(p.semana),
   numero:estricto?(p.numero_noi==null?null:Number(p.numero_noi)):Number(p.semana),ejercicio:Number(p.anio??p.ejercicio),
   desde:p.desde,hasta:p.hasta,periodicidad:p.periodicidad||'SEMANAL',fuente:estricto?'NOI':'DOCUMENTADO'}));
  if(!estricto){
   if(!fechaValida(base))throw Error('El centro no tiene una semana 1 válida para numerar sus semanas.');
   const claves=new Set(docs.flatMap(p=>[Number(p.semana),...(p.claves_compatibles||[]).map(Number)]));
   const total=Math.max(53,fechaValida(limite)?Math.floor((Date.parse(limite+'T00:00:00Z')-Date.parse(base+'T00:00:00Z'))/604800000)+1:0);
   for(let n=1;n<=Math.min(total,520);n++){
    const desde=dia(base,(n-1)*7),hasta=dia(desde,6),ejercicio=Number(dia(desde,3).slice(0,4));
    if(claves.has(n)||docs.some(p=>p.desde<=hasta&&p.hasta>=desde))continue;
    semanas.push({id:'n:'+n,documentado:false,clave:n,numero:n,ejercicio,desde,hasta,periodicidad:'SEMANAL',fuente:'NUMERACION'});
   }
  }
  return semanas.sort((a,b)=>a.desde.localeCompare(b.desde)||a.hasta.localeCompare(b.hasta)||a.id.localeCompare(b.id));
 }
 function etiquetaSemana(s){
  if(!s)return '';
  if(s.fuente==='NOI')return (s.numero!=null?'NOI '+s.numero:'Clave histórica S'+s.clave+' · NOI sin documentar')+' · '+rango(s.desde,s.hasta)+' · '+perTexto(s.periodicidad)+' · Ejercicio '+s.ejercicio;
  return 'Semana '+s.numero+' · '+rango(s.desde,s.hasta)+' · Ejercicio '+s.ejercicio;
 }
 function rotuloArchivo(s){return s.fuente==='NOI'?(s.numero!=null?'NOI'+s.numero:'S'+s.clave):'S'+s.numero;}
 /* Semana que contiene la fecha efectiva. Sin coincidencia o con más de una: no se asigna (excepción visible). */
 function semanaDe(semanas,fecha){
  if(!fechaValida(fecha))return {motivo:'FECHA_INVALIDA'};
  const c=semanas.filter(s=>s.desde<=fecha&&s.hasta>=fecha);
  if(c.length===1)return {semana:c[0]};
  if(c.length)return {motivo:'AMBIGUA',candidatas:c};
  const desde=semanas.reduce((m,s)=>!m||s.desde<m?s.desde:m,null),hasta=semanas.reduce((m,s)=>!m||s.hasta>m?s.hasta:m,null);
  return {motivo:!desde?'SIN_PERIODO':fecha<desde?'ANTES_CALENDARIO':fecha>hasta?'DESPUES_CALENDARIO':'SIN_PERIODO'};
 }
 function semanaInicial(semanas,hoy){
  const r=semanaDe(semanas,hoy);if(r.semana)return r.semana;
  const previas=semanas.filter(s=>s.hasta<hoy);return previas[previas.length-1]||semanas[0]||null;
 }

 const ordenHist=(a,b)=>String(a.fecha||'').localeCompare(String(b.fecha||''))||compararId(a.id,b.id);
 function compararId(a,b){const x=Number(a),y=Number(b);return Number.isFinite(x)&&Number.isFinite(y)?x-y:String(a).localeCompare(String(b));}
 const estado=s=>s==null?null:String(s);
 function vista(h,lado){
  const p=lado==='antes'?'a_':'';
  return {alta:normFecha(h[p+'alta']),baja:normFecha(h[p+'baja']),re:normFecha(h[p+'re']),est:estado(h[p+'est']),obra:h[p+'obra']||null};
 }
 /* Reconstruye los eventos laborales de una persona desde su historial efectivo (orden de captura) y su ficha.
    Punteros por campo: el evento que hoy representa fecha_alta, fecha_reingreso y fecha_baja. Las transiciones de estatus
    crean eventos (alta, reingreso, baja); una modificación con el mismo estatus corrige el evento apuntado (la fecha
    anterior deja de existir). Centro del evento = centro de la fila que lo creó (historial.obra_id). */
 function reconstruir(tid,filas,ficha){
  const evs=[],ptr={alta:null,re:null,baja:null},cambios=[];
  let actual=null;
  const vivo=e=>e&&!e.anulado;
  const nuevo=(subtipo,fecha,obra,origen,h,extra={})=>{
   const e={id:origen,trabajador_id:tid,subtipo,tipo:subtipo==='BAJA'?'BAJA':'ALTA',fecha:normFecha(fecha),obra_id:obra||null,
    historial_id:h?.id??null,capturado:h?.fecha??null,anulado:false,...extra};
   evs.push(e);return e;
  };
  const ultimo=(subtipo,fecha)=>[...evs].reverse().find(e=>vivo(e)&&e.subtipo===subtipo&&(fecha===undefined||e.fecha===fecha))||null;
  function inicial(s,obra,origen,h){
   ptr.alta=s.alta||s.est?nuevo('ALTA',s.alta,obra,origen+':alta',h):null;
   const bajaPrevia=s.re&&s.baja&&fechaValida(s.baja)&&fechaValida(s.re)&&s.baja<s.re;
   if(bajaPrevia)ptr.baja=nuevo('BAJA',s.baja,obra,origen+':baja0',h);
   if(s.re)ptr.re=nuevo('REINGRESO',s.re,obra,origen+':re',h);
   // Activo con fecha de baja y sin reingreso: dato heredado sin transición; no se crea una baja (no hay evidencia del ciclo).
   if(s.est==='BAJA'&&!bajaPrevia)ptr.baja=nuevo('BAJA',s.baja,obra,origen+':baja',h);
  }
  function corregir(a,d,h,soloReingreso){
   const obra=h.obra_id,o='h'+h.id;
   if(!soloReingreso&&a.alta!==d.alta&&d.alta){
    if(vivo(ptr.alta)){
     // Reactivación anterior que escribió el reingreso en fecha_alta y una modificación que después restituye la fecha
     // de un ALTA previo: no es corrección del reingreso, que conserva su fecha; fecha_alta vuelve a representar ese
     // ALTA original (2026-12-15).
     const original=ptr.alta.heredado?evs.slice(0,evs.indexOf(ptr.alta)).find(e=>vivo(e)&&e.subtipo==='ALTA'&&e.fecha===d.alta):null;
     if(original)ptr.alta=original;else ptr.alta.fecha=d.alta;
    }
    else if(!ultimo('ALTA'))ptr.alta=nuevo('ALTA',d.alta,obra,o+':alta',h);
   }
   if(a.re!==d.re){
    if(d.re&&a.re){if(vivo(ptr.re))ptr.re.fecha=d.re;else ptr.re=nuevo('REINGRESO',d.re,obra,o+':re',h);}
    else if(d.re){
     const pendiente=[...evs].reverse().find(e=>vivo(e)&&e.subtipo==='REINGRESO'&&!fechaValida(e.fecha));
     if(pendiente){pendiente.fecha=d.re;delete pendiente.motivo;ptr.re=pendiente;}
     else{
      if(!soloReingreso&&d.baja&&fechaValida(d.baja)&&fechaValida(d.re)&&d.baja<d.re&&!ultimo('BAJA',d.baja))ptr.baja=nuevo('BAJA',d.baja,obra,o+':baja',h);
      ptr.re=nuevo('REINGRESO',d.re,obra,o+':re',h);
     }
    }else{if(vivo(ptr.re))ptr.re.anulado=true;ptr.re=null;}
   }
   if(!soloReingreso&&a.baja!==d.baja){
    if(d.baja&&a.baja){if(vivo(ptr.baja))ptr.baja.fecha=d.baja;else if(d.est==='BAJA')ptr.baja=nuevo('BAJA',d.baja,obra,o+':baja',h);}
    else if(d.baja){
     if(vivo(ptr.baja)&&!fechaValida(ptr.baja.fecha)){ptr.baja.fecha=d.baja;delete ptr.baja.motivo;}
     else if((d.est==='BAJA'||d.re&&fechaValida(d.re)&&d.baja<d.re)&&!ultimo('BAJA',d.baja))ptr.baja=nuevo('BAJA',d.baja,obra,o+':baja',h);
    }else{if(vivo(ptr.baja)&&d.est!=='BAJA')ptr.baja.anulado=true;ptr.baja=null;}
   }
  }
  function aplicar(h,a,d){
   const obra=h.obra_id,o='h'+h.id;
   switch(h.accion){
    case 'BAJA':{
     if(a.re&&!d.re){if(vivo(ptr.re))ptr.re.anulado=true;ptr.re=ultimo('REINGRESO');}
     if(d.baja&&d.baja===a.baja){
      if(a.re&&!d.re)break; // regresa a la baja anterior: se anuló el reingreso, no hay baja nueva
      if(vivo(ptr.baja)&&ptr.baja.fecha===d.baja){ptr.baja=nuevo('BAJA',null,obra,o,h,{motivo:'BAJA_SIN_FECHA_NUEVA',fecha_previa:d.baja});break;}
     }
     ptr.baja=nuevo('BAJA',d.baja,obra,o,h,d.baja?{}:{motivo:'BAJA_SIN_FECHA'});
     break;
    }
    case 'REACTIVACION':{
     if(a.baja&&d.baja&&a.baja!==d.baja&&vivo(ptr.baja))ptr.baja.fecha=d.baja;
     if(d.re&&d.re!==a.re)ptr.re=nuevo('REINGRESO',d.re,obra,o,h);
     else if(d.alta&&d.alta!==a.alta)ptr.alta=nuevo('REINGRESO',d.alta,obra,o,h,{heredado:true}); // reactivación anterior: la fecha de alta pasó a ser la del reingreso
     else ptr.re=nuevo('REINGRESO',null,obra,o,h,{motivo:'REACTIVACION_SIN_FECHA',baja_relacionada:a.baja||ptr.baja?.fecha||null});
     if(!d.baja)ptr.baja=null;
     break;
    }
    case 'BAJA_REVERTIDA':{
     const objetivo=evs.find(e=>vivo(e)&&e.subtipo==='BAJA'&&h.reversion!=null&&String(e.historial_id)===String(h.reversion))
      ||(a.baja&&vivo(ptr.baja)&&ptr.baja.fecha===a.baja&&a.baja!==d.baja?ptr.baja:null);
     if(objetivo){objetivo.anulado=true;objetivo.revertido=true;}
     ptr.baja=d.baja?ultimo('BAJA',d.baja):null;
     if(d.re!==a.re)ptr.re=d.re?ultimo('REINGRESO',d.re):null;
     break;
    }
    case 'CORRECCION_REINGRESO':corregir({re:a.re},{re:d.re},h,true);break;
    default:corregir(a,d,h,false);
   }
   if(h.accion!=='CORRECCION_REINGRESO'&&a.obra&&d.obra&&a.obra!==d.obra)cambios.push({historial_id:h.id,trabajador_id:tid,de:a.obra,a:d.obra,capturado:h.fecha});
  }
  filas.forEach((h,i)=>{
   const a=vista(h,'antes'),d=vista(h,'despues');
   if(h.accion==='ALTA'){if(!ultimo('ALTA'))inicial(d,h.obra_id,'h'+h.id,h);actual=d;return;}
   // Persona registrada antes del historial: su estado previo es el punto de partida.
   if(i===0&&h.accion!=='CORRECCION_REINGRESO'&&(a.alta||a.est))inicial(a,a.obra||h.obra_id,'p'+h.id,h);
   aplicar(h,a,d);
   actual=h.accion==='CORRECCION_REINGRESO'?{...(actual||{}),re:d.re}:d;
  });
  if(ficha){
   const f={alta:normFecha(ficha.fecha_alta),baja:normFecha(ficha.fecha_baja),re:normFecha(ficha.fecha_reingreso),est:estado(ficha.estatus),obra:ficha.obra_id||null};
   const h={id:'f-'+tid,obra_id:ficha.obra_id,fecha:null};
   if(!filas.length||!actual)inicial(f,ficha.obra_id,'f:'+tid,null);
   else{
    // Cambios de la ficha que no pasaron por el historial: se aplican con las mismas reglas.
    const a={...actual};
    const accion=a.est!=='BAJA'&&f.est==='BAJA'?'BAJA':a.est==='BAJA'&&f.est&&f.est!=='BAJA'?'REACTIVACION':'MODIFICACION';
    if(a.alta!==f.alta||a.baja!==f.baja||a.re!==f.re||accion!=='MODIFICACION')aplicar({...h,accion},a,{...f,obra:a.obra});
   }
  }
  return {eventos:evs.filter(vivo),cambios};
 }
 function identidadDe(ficha,filas){
  const ult=[...filas].reverse().find(h=>h.nombres!=null||h.primer_apellido!=null||h.nss!=null)||{};
  const src=ficha||ult,t=v=>v==null?'':String(v).trim();
  return {nss:t(src.nss),nombres:t(src.nombres),primer_apellido:t(src.primer_apellido),segundo_apellido:t(src.segundo_apellido),curp:t(src.curp).toUpperCase()};
 }
 /* SDI (sueldo base de cotización) de un alta o reingreso: el registrado con el ingreso, más las correcciones capturadas en
    los 7 días siguientes y antes de otro movimiento de la persona. Un cambio posterior (aumento, cambio de puesto, aniversario)
    es una modificación de salario, no parte del alta. Sin historial (o sin SDI en él) se usa la ficha sólo si es su ingreso
    vigente. Se presenta con 2 decimales redondeados, igual que el TXT de altas SUA (Math.round(sdi*100)). */
 const CORRECCION_SDI_MS=7*864e5;
 function importeSDI(v){const n=Number(v);return v!=null&&v!==''&&Number.isFinite(n)&&n>0?Math.round(n*100)/100:null;}
 function sdiIngreso(e,hs,ficha,eventos){
  const vigente=()=>eventos.filter(x=>x.tipo==='ALTA').pop()===e?importeSDI(ficha?.sdi):null;
  const i=hs.findIndex(h=>String(h.id)===String(e.historial_id));
  if(i<0)return vigente();
  const h=hs[i],previo=String(e.id).startsWith('p'); // estado anterior al historial: el SDI de ese momento
  let sdi=importeSDI(previo?h.a_sdi:h.sdi);
  if(!previo){
   const t0=Date.parse(h.fecha),otros=new Set(eventos.filter(x=>x!==e&&x.historial_id!=null).map(x=>String(x.historial_id)));
   for(const r of hs.slice(i+1)){
    if(r.accion==='BAJA'||r.accion==='REACTIVACION'||otros.has(String(r.id)))break;
    if(r.accion!=='MODIFICACION')continue;
    if(!(Date.parse(r.fecha)-t0<=CORRECCION_SDI_MS))break;
    sdi=importeSDI(r.sdi)??sdi;
   }
  }
  return sdi??vigente();
 }
 const MOTIVOS={
  FECHA_INVALIDA:'Fecha efectiva vacía o inválida',
  BAJA_SIN_FECHA:'Baja registrada sin fecha efectiva',
  BAJA_SIN_FECHA_NUEVA:'Baja registrada sin fecha nueva: conserva la fecha de la baja del ciclo anterior',
  REACTIVACION_SIN_FECHA:'Reactivación sin fecha de reingreso (la ficha no registra cuándo volvió)',
  ANTES_CALENDARIO:'Anterior a la primera semana del calendario del centro',
  DESPUES_CALENDARIO:'Posterior a la última semana del calendario del centro',
  SIN_PERIODO:'Sin periodo NOI documentado del centro para esa fecha',
  AMBIGUA:'La fecha cae en más de un periodo documentado del centro',
  CAMBIO_CENTRO_ENTRADA:'Ingreso por cambio directo de centro con registro patronal distinto: no hay fecha efectiva registrada como dato',
  CAMBIO_CENTRO_SALIDA:'Salida por cambio directo de centro con registro patronal distinto: no hay fecha efectiva registrada como dato',
  ALTA_CONSERVA_ANTIGUEDAD:'Alta por transferencia que conserva antigüedad: la fecha de alta de la ficha es la de antigüedad, no la del movimiento'
 };
 const MOTIVOS_CORTOS={FECHA_INVALIDA:'con fecha inválida',BAJA_SIN_FECHA:'sin fecha',BAJA_SIN_FECHA_NUEVA:'sin fecha nueva',REACTIVACION_SIN_FECHA:'reactivaciones sin fecha',
  ANTES_CALENDARIO:'anteriores a la semana 1',DESPUES_CALENDARIO:'posteriores al calendario',SIN_PERIODO:'sin periodo documentado',AMBIGUA:'ambiguas',
  CAMBIO_CENTRO_ENTRADA:'cambios de centro',CAMBIO_CENTRO_SALIDA:'cambios de centro',ALTA_CONSERVA_ANTIGUEDAD:'altas que conservan antigüedad'};
 /* Fecha indicada en observaciones por la pantalla de transferencia («TRANSFERIDO DE … EL aaaa-mm-dd»). Sólo informativa. */
 function fechaTransferencia(obsDespues,obsAntes){
  const d=String(obsDespues||''),a=String(obsAntes||''),tramo=a&&d.startsWith(a)?d.slice(a.length):d;
  const m=[...tramo.matchAll(/TRANSFERID[OA] DE .+? EL (\d{4}-\d{2}-\d{2})/g)].pop();
  return m&&fechaValida(m[1])?m[1]:null;
 }
 /* Movimientos de un centro. filas: historial efectivo de las personas involucradas (todos sus centros); fichas: fichas
    vigentes o de papelera de esas personas; obras: catálogo con registro patronal; observaciones: Map historial_id →
    {despues, antes} de los cambios directos de centro (opcional). */
 function construir({obraId,filas=[],fichas=[],obras=[],semanas=[],observaciones=new Map()}){
  const porTrab=new Map(),fichaDe=new Map(fichas.filter(w=>w&&w.id).map(w=>[w.id,w]));
  for(const h of filas){
   if(!h||!h.trabajador_id||!ACCIONES.includes(h.accion))continue;
   if(!porTrab.has(h.trabajador_id))porTrab.set(h.trabajador_id,[]);
   porTrab.get(h.trabajador_id).push(h);
  }
  const ids=new Set([...porTrab.keys(),...fichas.filter(w=>w&&w.obra_id===obraId).map(w=>w.id)]);
  const rp=id=>{const o=obras.find(x=>x.id===id);return o?String(o.registro_patronal||'').trim().toUpperCase():null;};
  const nombreObra=id=>obras.find(x=>x.id===id)?.nombre||'otro centro';
  const movimientos=[],excepciones=[],vistos=new Map();let papelera=0;
  for(const id of ids){
   const w=fichaDe.get(id);
   if(w?.eliminado){papelera++;continue;}
   const hs=(porTrab.get(id)||[]).slice().sort(ordenHist);
   if(!hs.some(h=>h.obra_id===obraId||h.a_obra===obraId)&&w?.obra_id!==obraId)continue;
   const persona=identidadDe(w,hs),r=reconstruir(id,hs,w);
   const conserva=w&&/REINGRESO POR TRANSFERENCIA/i.test(w.observaciones||'')&&/CONSERVA ANTIG/i.test(w.observaciones||'');
   for(const e of r.eventos){
    if(e.obra_id!==obraId)continue;
    const base={trabajador_id:id,tipo:e.tipo,subtipo:e.subtipo,fecha:e.fecha,evento:e.id,historial_id:e.historial_id,capturado:e.capturado,...persona,
     ...(e.tipo==='ALTA'?{sdi:sdiIngreso(e,hs,w,r.eventos)}:{})};
    if(conserva&&e.subtipo==='ALTA'&&String(e.id).startsWith('h')){excepciones.push({...base,motivo:'ALTA_CONSERVA_ANTIGUEDAD'});continue;}
    if(e.motivo||!fechaValida(e.fecha)){excepciones.push({...base,motivo:e.motivo||'FECHA_INVALIDA',fecha_previa:e.fecha_previa||null,baja_relacionada:e.baja_relacionada||null});continue;}
    const s=semanaDe(semanas,e.fecha);
    if(!s.semana){excepciones.push({...base,motivo:s.motivo});continue;}
    const llave=id+'|'+e.tipo+'|'+e.fecha;
    if(vistos.has(llave)){vistos.get(llave).duplicados++;continue;} // mismo evento (persona, tipo y fecha efectiva)
    const m={...base,semana_id:s.semana.id,duplicados:0};vistos.set(llave,m);movimientos.push(m);
   }
   for(const c of r.cambios){
    if(c.de!==obraId&&c.a!==obraId)continue;
    const rpDe=rp(c.de),rpA=rp(c.a);
    if(rpDe!==null&&rpA!==null&&rpDe===rpA)continue; // mismo registro patronal: no hay movimiento ante el IMSS
    const obs=observaciones.get(String(c.historial_id));
    excepciones.push({trabajador_id:id,...persona,tipo:c.a===obraId?'ALTA':'BAJA',subtipo:c.a===obraId?'ALTA':'BAJA',fecha:null,
     motivo:c.a===obraId?'CAMBIO_CENTRO_ENTRADA':'CAMBIO_CENTRO_SALIDA',historial_id:c.historial_id,capturado:c.capturado,
     centro_relacionado:nombreObra(c.a===obraId?c.de:c.a),fecha_indicada:obs?fechaTransferencia(obs.despues,obs.antes):null,rp_verificable:rpDe!==null&&rpA!==null});
   }
  }
  return {movimientos,excepciones,papelera};
 }
 const cmp=(a,b)=>String(a||'').localeCompare(String(b||''),'es',{sensitivity:'base'});
 function ordenar(xs){return xs.slice().sort((a,b)=>String(a.fecha||'').localeCompare(String(b.fecha||''))||cmp(a.primer_apellido,b.primer_apellido)||cmp(a.segundo_apellido,b.segundo_apellido)||cmp(a.nombres,b.nombres)||String(a.trabajador_id).localeCompare(String(b.trabajador_id)));}
 /* Filas exactas de la selección: una por evento de la semana y del tipo elegidos, en el orden del reporte. */
 function seleccion(resultado,semanaId,tipo){
  const t=TIPOS[tipo];if(!t)throw Error('Tipo de movimiento no válido.');
  return ordenar(resultado.movimientos.filter(m=>m.semana_id===semanaId&&m.tipo===t));
 }
 function faltantes(filas,tipo){
  const r={nss:0,nss_formato:0,nombres:0,primer_apellido:0,segundo_apellido:0,curp:0,curp_formato:0,sdi:0};
  for(const f of filas){
   if(!f.nss)r.nss++;else if(!/^\d{11}$/.test(f.nss))r.nss_formato++;
   if(!f.nombres)r.nombres++;if(!f.primer_apellido)r.primer_apellido++;if(!f.segundo_apellido)r.segundo_apellido++;
   if(tipo==='ALTAS'){if(!f.curp)r.curp++;else if(!/^[A-Z][AEIOUX][A-Z]{2}\d{6}[HMX][A-Z]{5}[A-Z0-9]\d$/.test(f.curp))r.curp_formato++;if(!importeSDI(f.sdi))r.sdi++;}
  }
  return r;
 }
 function serialExcel(iso){const [y,m,d]=iso.split('-').map(Number);return (Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/86400000;}
 /* Libro de una sola hoja: encabezados y filas en el orden de COLUMNAS[tipo]. NSS y CURP como texto; SDI como número con 2 decimales; fecha como fecha
    real de Excel con formato dd/mm/aaaa. Celdas sin dato quedan vacías. Sin fórmulas ni hojas adicionales. */
 function libro(X,tipo,filas){
  const cols=COLUMNAS[tipo];if(!cols)throw Error('Tipo de movimiento no válido.');
  const linea={style:'thin',color:{rgb:'C8CED8'}},borde={top:linea,bottom:linea,left:linea,right:linea};
  const ws={},enc={font:{bold:true,color:{rgb:'FFFFFF'},sz:11},fill:{patternType:'solid',fgColor:{rgb:'1F3A5F'}},alignment:{horizontal:'center',vertical:'center',wrapText:true},border:borde};
  cols.forEach(([,titulo],j)=>{ws[X.utils.encode_cell({r:0,c:j})]={t:'s',v:titulo,s:enc};});
  filas.forEach((f,i)=>cols.forEach(([k],j)=>{
   const ref=X.utils.encode_cell({r:i+1,c:j});
   if(k==='fecha'){ws[ref]={t:'n',v:serialExcel(f.fecha),z:'dd/mm/yyyy',s:{numFmt:'dd/mm/yyyy',alignment:{horizontal:'center'},border:borde}};return;}
   if(k==='sdi'){const sdi=importeSDI(f.sdi);ws[ref]=sdi?{t:'n',v:sdi,z:'0.00',s:{numFmt:'0.00',alignment:{horizontal:'right'},border:borde}}:{t:'z',s:{border:borde}};return;}
   const v=f[k]==null?'':String(f[k]);
   ws[ref]=v?{t:'s',v,z:'@',s:{numFmt:'@',border:borde}}:{t:'z',s:{border:borde}};
  }));
  ws['!ref']=X.utils.encode_range({s:{r:0,c:0},e:{r:filas.length,c:cols.length-1}});
  ws['!cols']=cols.map(c=>({wch:c[2]}));
  ws['!rows']=[{hpt:22}];
  const wb=X.utils.book_new();X.utils.book_append_sheet(wb,ws,tipo==='ALTAS'?'Altas':'Bajas');
  return wb;
 }
 function limpiar(s){return String(s||'').normalize('NFKD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'');}
 function nombreArchivo(tipo,obra,semana){
  return ['IDSE',tipo,limpiar(obra?.empresa_codigo),limpiar(obra?.nombre),String(semana.ejercicio),rotuloArchivo(semana)].filter(Boolean).join('_')+'.xlsx';
 }

 /* ---------------- Lecturas (sólo lectura, paginadas, contexto vigente) ---------------- */
 const COLS_FICHA='id,obra_id,eliminado,estatus,fecha_alta,fecha_baja,fecha_reingreso,nss,curp,nombres,primer_apellido,segundo_apellido,observaciones,sdi';
 const COLS_HIST='id,obra_id,trabajador_id,accion,fecha,alta:datos_despues->>fecha_alta,baja:datos_despues->>fecha_baja,re:datos_despues->>fecha_reingreso,est:datos_despues->>estatus,obra:datos_despues->>obra_id,'
  +'a_alta:datos_antes->>fecha_alta,a_baja:datos_antes->>fecha_baja,a_re:datos_antes->>fecha_reingreso,a_est:datos_antes->>estatus,a_obra:datos_antes->>obra_id,reversion:datos_despues->>reversion_historial_id,sdi:datos_despues->>sdi,a_sdi:datos_antes->>sdi';
 const LOTE=80,PARALELO=3;
 async function enLotes(ids,fn,avance){
  const lotes=[];for(let i=0;i<ids.length;i+=LOTE)lotes.push(ids.slice(i,i+LOTE));
  const out=[];let hechos=0,sig=0;
  async function trabajador(){while(sig<lotes.length){const i=sig++;out[i]=await fn(lotes[i],i);hechos++;avance?.(hechos,lotes.length);}}
  await Promise.all(Array.from({length:Math.min(PARALELO,lotes.length)},trabajador));
  return out.flat();
 }
 async function leerCentro(obra,c,turno,avance){
  const P=root.PLATINUM_PERSONAL,k='idse:'+obra.id+':'+turno,leer=(t,clave,f)=>P.leer(t,k+':'+clave,f).then(r=>r.filas);
  avance?.('Consultando calendario y personas del centro…');
  const [cal,fichasCentro,conMovimiento,salidas]=await Promise.all([
   root.PLATINUM_PERIODOS.cargar(obra.id),
   leer('trabajadores','fichas',q=>q.select(COLS_FICHA).eq('obra_id',obra.id).eq('eliminado',false)),
   leer('historial','personas',q=>q.select('id,trabajador_id').eq('obra_id',obra.id).in('accion',ACCIONES)),
   // Un cambio directo de centro se guarda en el destino: aquí se buscan las personas que salieron de este centro.
   leer('historial','salidas',q=>q.select('id,trabajador_id').eq('datos_antes->>obra_id',obra.id).neq('obra_id',obra.id).eq('accion','MODIFICACION'))
  ]);
  const enCentro=new Set(fichasCentro.map(w=>w.id));
  const ids=[...new Set([...fichasCentro.map(w=>w.id),...conMovimiento.map(h=>h.trabajador_id),...salidas.map(h=>h.trabajador_id)])].filter(Boolean).sort();
  const fuera=ids.filter(id=>!enCentro.has(id));
  const fichasFuera=fuera.length?await enLotes(fuera,(lote,i)=>leer('trabajadores','fuera'+i,q=>q.select(COLS_FICHA).in('id',lote))):[];
  const filas=await enLotes(ids,(lote,i)=>leer('historial_laboral_efectivo','lote'+i,q=>q.select(COLS_HIST).in('trabajador_id',lote).in('accion',ACCIONES)),
   (n,t)=>avance?.('Consultando historial laboral (lote '+n+' de '+t+')…'));
  // Observaciones sólo de los cambios directos de centro de este centro (fecha informativa en la excepción).
  const cambios=filas.filter(h=>h.accion==='MODIFICACION'&&h.a_obra&&h.obra&&h.a_obra!==h.obra&&(h.a_obra===obra.id||h.obra===obra.id)).map(h=>h.id);
  const obs=cambios.length?await enLotes(cambios,(lote,i)=>leer('historial','obs'+i,q=>q.select('id,despues:datos_despues->>observaciones,antes:datos_antes->>observaciones').in('id',lote))):[];
  return {periodos:cal?.periodos||[],fichas:[...fichasCentro,...fichasFuera],filas,observaciones:new Map(obs.map(o=>[String(o.id),o]))};
 }
 /* Historial efectivo de un conjunto de personas (columnas de reconstruir), en lotes; sólo lectura. Lo usa «Movimientos de
    la semana» (2026-12-15) para no perder las bajas y reingresos de ciclos anteriores que la ficha ya sobrescribió. */
 function leerHistorial(ids,clave,avance){
  const P=root.PLATINUM_PERSONAL;if(!P)throw Error('No cargó la lectura de personal. Recarga la plataforma.');
  const lista=[...new Set(ids)].filter(Boolean).sort();
  return enLotes(lista,(lote,i)=>P.leer('historial_laboral_efectivo',clave+':lote'+i,q=>q.select(COLS_HIST).in('trabajador_id',lote).in('accion',ACCIONES)).then(r=>r.filas),avance);
 }
 /* Eventos laborales con fecha válida de cada ficha (Map id → eventos en orden de creación), con la misma reconstrucción
    que el reporte IDSE: historial efectivo (bajas revertidas excluidas) + ficha vigente. Fichas sin historial: su ficha. */
 function eventosPersonas(filas=[],fichas=[]){
  const porTrab=new Map(),out=new Map();
  for(const h of filas){
   if(!h||!h.trabajador_id||!ACCIONES.includes(h.accion))continue;
   if(!porTrab.has(h.trabajador_id))porTrab.set(h.trabajador_id,[]);
   porTrab.get(h.trabajador_id).push(h);
  }
  for(const w of fichas){
   if(!w||!w.id)continue;
   const r=reconstruir(w.id,(porTrab.get(w.id)||[]).slice().sort(ordenHist),w);
   out.set(w.id,r.eventos.filter(e=>fechaValida(e.fecha)));
  }
  return out;
 }

 /* ---------------- Vista ---------------- */
 const POR_PAGINA=100;
 // Globales léxicos de la plataforma (let en 00): se leen por nombre, no como propiedades de window.
 const obraActual=()=>typeof OBRA!=='undefined'?OBRA:null;
 const catalogoObras=()=>typeof OBRAS!=='undefined'&&Array.isArray(OBRAS)?OBRAS:[];
 const aviso=(m,c)=>{if(typeof toast==='function')toast(m,c);};
 const st={turno:0,obra:null,datos:null,semanas:[],resultado:null,semana:null,tipo:'ALTAS',pagina:0,filas:[],error:null,memoria:new Map()};
 const el=id=>document.getElementById(id);
 const escH=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function vigente(t,c,obra){
  const P=root.PLATINUM_PERSONAL;
  return t===st.turno&&el('idse-root')?.dataset.turno===String(t)&&(!P||P.vigente(c))&&obraActual()?.id===obra.id;
 }
 function hoyCentro(){return root.PLATINUM_PERIODOS?.fechaLocal?root.PLATINUM_PERIODOS.fechaLocal(new Date()):today();}
 function abrir(){
  const obra=obraActual();if(!obra){aviso('Selecciona un centro de trabajo.','err');return;}
  const t=++st.turno,c=root.PLATINUM_PERSONAL?.contexto();
  const previo=st.memoria.get(obra.id);
  Object.assign(st,{obra,datos:null,semanas:[],resultado:null,semana:previo?.semana||null,tipo:previo?.tipo||'ALTAS',pagina:0,filas:[],error:null});
  const empresa=typeof razonSocialEmpresa==='function'&&typeof empresaDeObra==='function'?razonSocialEmpresa(empresaDeObra(obra)):obra.empresa_codigo||'';
  modal(`<div class="m-head"><h2 id="idse-titulo">Movimientos para IDSE</h2><span class="idse-contexto">${escH(obra.nombre)}${empresa?' · '+escH(empresa):''}</span><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="idse-root" data-turno="${t}">
    <p class="idse-nota">Reporte de apoyo para preparar la captura en IDSE. No es un archivo oficial de carga ni registra que el movimiento se presentó: no marca acuses ni cambia fichas, estados IMSS o historial.</p>
    <div class="idse-filtros">
     <div class="idse-filtro-semana"><label for="idse-semana">Semana</label><select id="idse-semana" disabled aria-describedby="idse-semana-ayuda"><option>Consultando calendario…</option></select><p class="fhint" id="idse-semana-ayuda"></p></div>
     <fieldset class="idse-filtro-tipo"><legend>Tipo de movimiento</legend>
      <label><input type="radio" name="idse-tipo" value="ALTAS" ${st.tipo==='ALTAS'?'checked':''}> Altas</label>
      <label><input type="radio" name="idse-tipo" value="BAJAS" ${st.tipo==='BAJAS'?'checked':''}> Bajas</label></fieldset>
     <div class="idse-generar"><button type="button" class="btn dark" id="idse-excel" disabled>Generar Excel</button></div>
    </div>
    <p id="idse-estado" class="idse-estado" role="status" aria-live="polite">Consultando movimientos del centro…</p>
    <div id="idse-avisos" class="idse-avisos"></div>
    <div class="tbl-card idse-tabla" id="idse-tabla" tabindex="0" aria-labelledby="idse-estado"></div>
    <nav id="idse-pagina" class="idse-pagina" aria-label="Páginas de movimientos" hidden></nav>
    <details id="idse-excepciones" class="idse-excepciones" hidden><summary></summary><div></div></details>
   </div>
   <div class="m-foot"><button type="button" class="btn" id="idse-recargar" disabled>Actualizar</button><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg idse-modal');
  el('idse-semana').onchange=e=>{st.semana=st.semanas.find(s=>s.id===e.target.value)||null;cambiar();};
  for(const r of document.querySelectorAll('input[name="idse-tipo"]'))r.onchange=e=>{if(e.target.checked){st.tipo=e.target.value;cambiar();}};
  el('idse-excel').onclick=generar;
  el('idse-recargar').onclick=()=>abrir();
  // Devuelve la carga interna: quien abre puede esperar a que la herramienta sea utilizable.
  return cargar(t,c,obra);
 }
 async function cargar(t,c,obra){
  try{
   const datos=await leerCentro(obra,c,t,txt=>{if(vigente(t,c,obra))el('idse-estado').textContent=txt;});
   if(!vigente(t,c,obra))return;
   const estricto=!!root.PLATINUM_PERIODOS?.estricto(obra);
   const base=typeof semanaBaseObra==='function'?semanaBaseObra(obra):(obra.semana_base||obra.fecha_inicio||'2026-03-30');
   st.semanas=semanasCentro({periodos:datos.periodos,estricto,base:estricto?null:String(base).slice(0,10),hasta:dia(hoyCentro(),91)});
   st.resultado=construir({obraId:obra.id,filas:datos.filas,fichas:datos.fichas,obras:catalogoObras().length?catalogoObras():[obra],semanas:st.semanas,observaciones:datos.observaciones});
   st.datos=datos;
   if(!st.semanas.length)throw Error(estricto?'El centro no tiene periodos NOI documentados. Incorpóralos en Recibos PDF y XML → Calendario NOI.':'No se pudo construir el calendario del centro.');
   st.semana=st.semanas.find(s=>s.id===st.semana?.id)||semanaInicial(st.semanas,hoyCentro());
   const sel=el('idse-semana');
   sel.innerHTML=st.semanas.slice().reverse().map(s=>`<option value="${escH(s.id)}"${s.id===st.semana.id?' selected':''}>${escH(etiquetaSemana(s))}</option>`).join('');
   sel.disabled=false;
   el('idse-semana-ayuda').textContent=estricto?'Periodos NOI documentados del centro (número, rango, periodicidad y ejercicio).'
    :'Numeración del centro: semana 1 = '+fechaTexto(String(base).slice(0,10))+'. La semana se asigna por la fecha efectiva del movimiento.';
   el('idse-recargar').disabled=false;
   cambiar();
  }catch(e){
   if(!vigente(t,c,obra))return;
   st.error=e.message;el('idse-estado').textContent='No se pudo consultar el reporte: '+textoError(e);el('idse-estado').setAttribute('role','alert');
   el('idse-recargar').disabled=false;el('idse-excel').disabled=true;
  }
 }
 function cambiar(){
  if(!st.resultado||!st.semana)return;
  st.memoria.set(st.obra.id,{semana:st.semana,tipo:st.tipo});
  st.filas=seleccion(st.resultado,st.semana.id,st.tipo);st.pagina=0;
  pintar();
 }
 function pintar(){
  const tipo=st.tipo,cols=COLUMNAS[tipo],filas=st.filas,n=filas.length,nombre=tipo==='ALTAS'?(n===1?'alta':'altas'):(n===1?'baja':'bajas');
  el('idse-estado').removeAttribute('role');el('idse-estado').setAttribute('role','status');
  el('idse-estado').textContent=n+' '+nombre+' · '+etiquetaSemana(st.semana);
  el('idse-excel').disabled=false;
  const f=faltantes(filas,tipo),av=[];
  if(f.nss)av.push(f.nss+' sin NSS');if(f.nss_formato)av.push(f.nss_formato+' con NSS que no tiene 11 dígitos');
  if(f.nombres)av.push(f.nombres+' sin nombre');if(f.primer_apellido)av.push(f.primer_apellido+' sin apellido paterno');
  if(f.segundo_apellido)av.push(f.segundo_apellido+' sin apellido materno (verifica si aplica)');
  if(tipo==='ALTAS'&&f.curp)av.push(f.curp+' sin CURP');if(tipo==='ALTAS'&&f.curp_formato)av.push(f.curp_formato+' con CURP de formato no válido');
  if(tipo==='ALTAS'&&f.sdi)av.push(f.sdi+' sin sueldo base de cotización (SDI)');
  el('idse-avisos').innerHTML=av.length?'<p class="idse-aviso" role="note"><strong>Datos faltantes en la ficha:</strong> '+escH(av.join(' · '))+'. Las celdas quedan vacías en la tabla y en el Excel; corrígelos en la ficha antes de capturar.</p>':'';
  const total=Math.max(1,Math.ceil(n/POR_PAGINA));st.pagina=Math.min(st.pagina,total-1);
  const pag=filas.slice(st.pagina*POR_PAGINA,(st.pagina+1)*POR_PAGINA);
  const celda=(k,v)=>k==='fecha'?'<td class="idse-fecha">'+escH(fechaTexto(v))+'</td>':k==='sdi'?(importeSDI(v)?'<td class="idse-num">'+escH(importeSDI(v).toFixed(2))+'</td>':'<td class="idse-falta"><span class="idse-oculto">Sin dato</span></td>'):v?'<td'+(k==='nss'||k==='curp'?' class="idse-clave"':'')+'>'+escH(v)+'</td>':'<td class="idse-falta"><span class="idse-oculto">Sin dato</span></td>';
  el('idse-tabla').innerHTML='<table class="idse"><caption class="idse-oculto">'+escH((tipo==='ALTAS'?'Altas':'Bajas')+' · '+etiquetaSemana(st.semana))+'</caption><thead><tr>'+cols.map(c=>'<th scope="col">'+escH(c[1])+'</th>').join('')+'</tr></thead><tbody>'
   +(pag.length?pag.map(r=>'<tr>'+cols.map(([k])=>celda(k,r[k])).join('')+'</tr>').join(''):'<tr><td colspan="'+cols.length+'"><div class="empty">No hay '+(tipo==='ALTAS'?'altas':'bajas')+' con fecha efectiva en esta semana. Puedes generar el Excel con los encabezados.</div></td></tr>')+'</tbody></table>';
  el('idse-tabla').scrollTop=0;
  const nav=el('idse-pagina');nav.hidden=total===1;
  if(total>1){
   const desde=st.pagina*POR_PAGINA+1,hasta=Math.min(n,(st.pagina+1)*POR_PAGINA);
   nav.innerHTML='<button type="button" class="btn" data-idse-pag="-1" '+(st.pagina?'':'disabled')+'>Anterior</button><span aria-live="polite">Filas '+desde+'–'+hasta+' de '+n+' · página '+(st.pagina+1)+' de '+total+'</span><button type="button" class="btn" data-idse-pag="1" '+(st.pagina<total-1?'':'disabled')+'>Siguiente</button>';
   nav.querySelectorAll('[data-idse-pag]').forEach(b=>b.onclick=()=>{st.pagina+=Number(b.dataset.idsePag);pintar();el('idse-tabla').focus();});
  }else nav.innerHTML='';
  pintarExcepciones();
 }
 function pintarExcepciones(){
  const t=TIPOS[st.tipo],xs=ordenar(st.resultado.excepciones.filter(x=>x.tipo===t)),det=el('idse-excepciones');
  det.hidden=!xs.length&&!st.resultado.papelera;
  const grupos=new Map();for(const x of xs)grupos.set(x.motivo,(grupos.get(x.motivo)||0)+1);
  det.querySelector('summary').textContent=(st.tipo==='ALTAS'?'Altas':'Bajas')+' que no se pueden asignar a una semana: '+xs.length
   +(grupos.size?' ('+[...grupos].map(([k,n])=>n+' '+(MOTIVOS_CORTOS[k]||k)).join(' · ')+')':'')+(st.resultado.papelera?' · '+st.resultado.papelera+' expediente(s) en papelera omitidos':'');
  const sem=x=>{const s=x.fecha_indicada?semanaDe(st.semanas,x.fecha_indicada).semana:null;return x.fecha_indicada?'Fecha en observaciones: '+fechaTexto(x.fecha_indicada)+(s?' ('+etiquetaSemana(s)+')':'')+'. ':'';};
  det.querySelector('div').innerHTML=xs.length?'<p class="fhint">No se incluyen en la tabla ni en el Excel: corrige el dato en la ficha o en el calendario del centro para que se asignen a su semana.</p><div class="tbl-card idse-tabla-exc"><table class="idse"><thead><tr><th scope="col">Persona</th><th scope="col">NSS</th><th scope="col">Movimiento</th><th scope="col">Fecha registrada</th><th scope="col">Motivo</th></tr></thead><tbody>'
   +xs.map(x=>'<tr><td>'+escH([x.primer_apellido,x.segundo_apellido,x.nombres].filter(Boolean).join(' ')||'Sin nombre')+'</td><td class="idse-clave">'+escH(x.nss||'—')+'</td><td>'+escH(x.subtipo==='REINGRESO'?'Reingreso':x.subtipo==='BAJA'?'Baja':'Alta')+'</td><td>'
    +escH(fechaTexto(x.fecha)||x.fecha||(x.fecha_previa?'Conserva '+fechaTexto(x.fecha_previa):'—'))+'</td><td>'+escH(MOTIVOS[x.motivo]||x.motivo)+(x.centro_relacionado?' ('+escH(x.centro_relacionado)+')':'')+'. '+escH(sem(x))
    +(x.baja_relacionada?'Baja previa: '+escH(fechaTexto(x.baja_relacionada)||x.baja_relacionada)+'. ':'')+(x.capturado?'<small>Captura: '+escH(fechaMexico(String(x.capturado)))+'</small>':'')+'</td></tr>').join('')+'</tbody></table></div>':'';
 }
 function generar(){
  if(!st.resultado||!st.semana)return;
  const X=root.XLSX;if(!X){aviso('No se cargó el generador de Excel. Recarga la página.','err');return;}
  // Se vuelve a calcular con los filtros vigentes: el archivo y la tabla salen de la misma selección.
  const filas=seleccion(st.resultado,st.semana.id,st.tipo);
  if(filas.length!==st.filas.length||filas.some((f,i)=>f.evento!==st.filas[i].evento)){st.filas=filas;pintar();}
  const wb=libro(X,st.tipo,filas),archivo=nombreArchivo(st.tipo,st.obra,st.semana),bajar=()=>{X.writeFile(wb,archivo);aviso('Excel generado: '+filas.length+' '+(st.tipo==='ALTAS'?'altas':'bajas')+'. Es un apoyo de captura; no marca nada como presentado.','ok');};
  try{
   if(typeof root.registrarExportacion!=='function')bajar();
   else root.registrarExportacion(wb,archivo,{centros:[st.obra?.id],renglones:filas.length}).then(bajar).catch(e=>aviso(e.message,'err'));
  }catch(e){aviso('No se pudo generar el Excel: '+e.message,'err');}
 }
 root.PLATINUM_IDSE=Object.freeze({abrir,ACCIONES,COLUMNAS,fechaValida,semanasCentro,etiquetaSemana,semanaDe,semanaInicial,reconstruir,construir,sdiIngreso,seleccion,faltantes,libro,nombreArchivo,serialExcel,fechaTransferencia,leerCentro,leerHistorial,eventosPersonas,_estado:()=>st});
})(typeof window!=='undefined'?window:globalThis);
