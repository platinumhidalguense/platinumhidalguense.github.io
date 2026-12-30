/* Faltas e incapacidades para NOI (2026-12-23): Excel con la plantilla oficial «Faltas» de Aspel NOI 11 (carpeta Ejemplos), que se
   importa en Nómina > Faltas > Importar faltas. Sustituye la captura día por día. Sólo lectura: no cambia incidencias, casos IMSS,
   descuentos, sueldos ni cierres. La misma ventana genera el de vacaciones y prima (110) y comprueba los números con los recibos.
   Fuentes: incidencias_empleados (AUSENCIA aplicada, con su fecha exacta), control_casos_imss (sólo con permiso de salud) y la ficha.
   NOI guarda una falta por trabajador y día (llave clave + fecha). «Agregar información» registra los días nuevos y «Actualizar
   información» es para los que ya tiene: el 23/12/2026 NOI dejó fuera los días nuevos de vacaciones como «registro no existente»,
   aunque la guía de Aspel dice que también los agrega. Ninguna borra en NOI lo que aquí se anuló. */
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
  NUMERO_REPETIDO:'Su número de trabajador lo tiene otra persona de esta nómina',
  FUERA_DE_CONTRATO:'Fecha anterior a su ingreso o posterior a su baja',
  TIPO:'Tipo de falta sin equivalencia automática. Captúrala a mano',
  CUBIERTA:'Ese día ya va como incapacidad. Si ya estaba en NOI como falta, bórrala allá',
  ANULADA:'Se anuló en la plataforma. Si ya estaba en NOI, bórrala allá',
  SIN_CERTIFICADO:'Falta el certificado del IMSS o sus datos',
  FOLIO:'Folio de certificado vacío o no válido (dos letras y seis números)',
  ENCIMADA:'Se encima con otro certificado de la misma persona',
  NUMERO_NOI:'En NOI tiene otro número en esta nómina. Corrige su ficha o, si cambió después, captúrala a mano',
  NUMERO_AJENO:'NOI usa ese número para otra persona. Corrige el de su ficha y presiona «Actualizar»'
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
 /* Lo que impide exportar cualquier movimiento de esa persona en este centro y nómina. */
 function impedimento(w,obraId,semana){
  return !w||w.eliminado?'SIN_FICHA':w.obra_id!==obraId?'OTRO_CENTRO':!(Number.isInteger(Number(w.no_trab))&&Number(w.no_trab)>0)?'SIN_NUMERO':(w.periodo_pago||'SEMANAL')!==(semana.periodicidad||'SEMANAL')?'PERIODICIDAD':null;
 }
 const orden=(a,b)=>(a.clave??a.no??0)-(b.clave??b.no??0)||a.nombre.localeCompare(b.nombre,'es')||a.desde.localeCompare(b.desde);
 /* Dos personas con la misma clave se sobrescribirían en NOI: ninguna sale hasta corregirlo. todas: lo que se compara, si es más que filas. */
 function separarRepetidas({filas,excluidas},todas=filas){
  const duenos=new Map();for(const x of todas){if(!duenos.has(x.clave))duenos.set(x.clave,new Set());duenos.get(x.clave).add(x.trabajador_id);}
  const unica=x=>duenos.get(x.clave).size===1;
  return {filas:filas.filter(unica).sort(orden),excluidas:[...excluidas,...filas.filter(x=>!unica(x)).map(x=>({...x,motivo:'NUMERO_REPETIDO'}))].sort(orden)};
 }
 /* La misma nómina con los días de cada quien, si los tiene propios en Parámetros de nómina. */
 function suya(w,semana){
  const q=w&&semana.clave!=null&&(semana.periodicidad||'SEMANAL')==='SEMANAL'&&typeof periodoPropioDe==='function'?periodoPropioDe(w,'S'+semana.clave):null;
  return q?{...semana,desde:q.desde,hasta:q.hasta}:semana;
 }
 /* Del primer al último día de esa nómina, contando a quienes tienen los suyos: es lo que hay que leer. */
 function abarca(obraId,semana){
  const xs=semana.clave!=null&&(semana.periodicidad||'SEMANAL')==='SEMANAL'&&root.PLATINUM_PERIODOS?.personas?.(obraId,semana.clave)||[];
  return {desde:[semana.desde,...xs.map(x=>x.desde)].sort()[0],hasta:[semana.hasta,...xs.map(x=>x.hasta)].sort().pop()};
 }
 function construir({obraId,semana:centro,faltas=[],casos=[],fichas=[]}){
  const ficha=new Map(fichas.map(w=>[w.id,w])),filas=[],excluidas=[],cubiertos=new Set();
  const persona=id=>{const w=ficha.get(id);return {trabajador_id:id,nombre:nombreDe(w)||'Sin ficha',no:w?.no_trab??null};};
  const impide=id=>impedimento(ficha.get(id),obraId,centro),de=id=>suya(ficha.get(id),centro);
  const diasDe=s=>Array.isArray(s.detalle_dias)?s.detalle_dias:[];
  const ajeno=x=>!!x.obra_id&&x.obra_id!==obraId;
  const fuera=(base,motivo)=>excluidas.push({...base,motivo}),descartado=c=>c.estado==='DESCARTADO'||!!c.eliminado_en;
  for(const c of [...casos].sort((a,b)=>iso(a.certificado_desde).localeCompare(iso(b.certificado_desde))||String(a.id).localeCompare(String(b.id)))){
   if(descartado(c))continue;const semana=de(c.trabajador_id);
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
   const semana=de(i.empleado_id),f=iso(i.fecha_aplicacion),llave=i.empleado_id+'|'+f,aplica=[iso(i.desde_aplicacion),iso(i.hasta_aplicacion)],enSemana=f>=semana.desde&&f<=semana.hasta;
   // Retroactiva: ocurrió en una fecha y se descuenta en otra nómina. Se muestra en las dos, sin exportarla en ninguna.
   const ajuste=!!i.retroactivo&&!!aplica[0]&&!!aplica[1]&&(f<aplica[0]||f>aplica[1]),anulada=i.estado==='ANULADO';
   if(!anulada&&i.estado!=='APLICADO'||i.clase!=='AUSENCIA'||!(enSemana||ajuste&&aplica[0]<=semana.hasta&&aplica[1]>=semana.desde)||vistos.has(llave))continue;
   const w=ficha.get(i.empleado_id),no=impide(i.empleado_id),tipo=Number(i.id_incidencia),base={...persona(i.empleado_id),clase:'FALTA',concepto:tipo===9?'Falta sin séptimo día':'Falta',desde:f,hasta:f,creada:i.created_at||null,capturada:(anulada?ultima(i):i.created_at)||null,aplica,...(semana!==centro?{aqui:aplica[0]<=semana.hasta&&aplica[1]>=semana.desde}:{})};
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
  // Certificado que se descartó o retiró: si ya se importó, NOI lo conserva (salvo que otro renglón inicie el mismo día y lo sobrescriba).
  for(const c of casos)if(descartado(c)&&RAMOS[c.ramo_certificado]&&c.tipo_certificado!=='SIN_CERTIFICADO'&&FOLIO.test(String(c.folio_certificado||'').trim().toUpperCase())&&!impide(c.trabajador_id)&&!ajeno(c)){
   const semana=de(c.trabajador_id),a=iso(c.certificado_desde),b=iso(c.certificado_hasta),desde=a>semana.desde?a:semana.desde,hasta=b<semana.hasta?b:semana.hasta;
   if(!a||!b||desde>hasta||[...filas,...excluidas.filter(x=>x.motivo==='ANULADA'&&x.clase==='INCAPACIDAD')].some(x=>x.trabajador_id===c.trabajador_id&&x.desde===desde))continue;
   fuera({...persona(c.trabajador_id),clase:'INCAPACIDAD',concepto:RAMOS[c.ramo_certificado].texto,desde,hasta,folio:String(c.folio_certificado).trim().toUpperCase(),creada:c.created_at||null,capturada:ultima(c,{updated_at:c.eliminado_en})},'ANULADA');
  }
  return separarRepetidas({filas,excluidas});
 }
 /* Días con falta o incapacidad vigente, para no exportarlos también como vacaciones: 'id|fecha' → 'FALTA' | 'INCAPACIDAD'. */
 function ocupados({filas,excluidas}){
  const m=new Map(),LIBRE=['ANULADA','CUBIERTA','FUERA_DE_CONTRATO'];
  for(const x of [...filas,...excluidas.filter(x=>!x.sinFechas&&!LIBRE.includes(x.motivo))])for(let f=x.desde;f<=x.hasta;f=dia(f,1))if(m.get(x.trabajador_id+'|'+f)!=='INCAPACIDAD')m.set(x.trabajador_id+'|'+f,x.clase);
  return m;
 }
 function resumen(filas){
  const n=(xs,k)=>new Set(xs.map(x=>x[k])).size,faltas=filas.filter(x=>x.clase==='FALTA'),inc=filas.filter(x=>x.clase==='INCAPACIDAD');
  return {renglones:filas.length,personas:n(filas,'trabajador_id'),faltas:faltas.length,incapacidades:inc.length,domingos:faltas.filter(x=>esDomingo(x.desde)).length};
 }
 /* Regla de captura en NOI: la semana completa lleva también el domingo; el descanso obligatorio se deja libre.
    Personas que faltaron todos los días hábiles y no tienen el domingo: sin él, en semana con festivo se les pagaría parte.
    En quincena se revisan las semanas de lunes a domingo que caben completas en ella. */
 function sinDomingo({filas,excluidas=[]},fichas,semana,festivo=()=>false){
  const ficha=new Map(fichas.map(w=>[w.id,w])),faltas=new Map(),completas=s=>{
   const xs=[];if(dia(s.desde,6)===s.hasta)xs.push(s.desde);
   else for(let f=s.desde;dia(f,6)<=s.hasta;f=dia(f,1))if(esDomingo(dia(f,6)))xs.push(f);
   return xs;
  };
  for(const x of filas)if(x.clase==='FALTA'){if(!faltas.has(x.trabajador_id))faltas.set(x.trabajador_id,{clave:x.clave,nombre:x.nombre,dias:new Set()});faltas.get(x.trabajador_id).dias.add(x.desde);}
  const suyas=new Map([...faltas.keys()].map(id=>[id,completas(suya(ficha.get(id),semana))]));
  return [...new Set([...suyas.values()].flat())].sort().flatMap(ini=>{
   const dias=[0,1,2,3,4,5,6].map(n=>dia(ini,n)),domingo=dias.find(esDomingo),habiles=dias.filter(f=>f!==domingo&&!festivo(f));
   if(festivo(domingo))return [];
   const otra=id=>filas.some(x=>x.trabajador_id===id&&x.clase!=='FALTA'&&x.desde<=dias[6]&&x.hasta>=ini)||excluidas.some(x=>x.trabajador_id===id&&x.motivo!=='ANULADA'&&!x.sinFechas&&x.desde<=domingo&&x.hasta>=domingo);
   return [...faltas].filter(([id,p])=>suyas.get(id).includes(ini)&&!p.dias.has(domingo)&&habiles.every(f=>p.dias.has(f))&&contratado(ficha.get(id),domingo)&&!otra(id)).map(([,p])=>({clave:p.clave,nombre:p.nombre,fecha:domingo}));
  });
 }
 /* Qué cambió después de cargar el reporte de NOI de esa nómina. capturadas: no existían, así que NOI pudo pagar completo.
    editadas: casos que ya existían y alguien tocó. otras: cambios que no afectan lo que pagó esta nómina, o que aún no se sabe. */
 const AJENAS=['CUBIERTA','ANULADA','FUERA_DE_CONTRATO','PERIODICIDAD','DE_OTRO_CENTRO'];
 function posteriores({filas,excluidas=[]},semana,cargado){
  const t=Date.parse(cargado),tarde=f=>!!f&&Date.parse(f)>t,r={capturadas:new Map(),editadas:new Map()};let otras=false;
  for(const x of [...filas,...excluidas]){
   const nueva=tarde(x.creada);if(!nueva&&!tarde(x.capturada))continue;
   if(x.sinFechas||AJENAS.includes(x.motivo)||x.motivo==='AJUSTE'&&!(x.aqui??(x.aplica[0]<=semana.hasta&&x.aplica[1]>=semana.desde))){otras=true;continue;}
   const m=nueva?r.capturadas:r.editadas;
   if(!m.has(x.trabajador_id))m.set(x.trabajador_id,{clave:x.clave??x.no??'—',nombre:x.nombre,dias:new Set()});
   for(let f=x.desde;f<=x.hasta;f=dia(f,1))m.get(x.trabajador_id).dias.add(f);
  }
  const lista=m=>[...m.values()].map(x=>({...x,dias:x.dias.size}));
  return {capturadas:lista(r.capturadas),editadas:lista(r.editadas),otras};
 }
 const serial=f=>{const [y,m,d]=f.split('-').map(Number);return (Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/86400000;};
 /* Libro de una hoja con los encabezados de la plantilla. formatos: columna → formato ('dd/mm/yyyy' fecha, '@' texto; si no, número). */
 function hoja(X,nombre,columnas,filas,formatos){
  const ws={},fuente={name:'Arial',sz:10};
  columnas.forEach(([,titulo],j)=>{ws[X.utils.encode_cell({r:0,c:j})]={t:'s',v:titulo,s:{font:{...fuente,bold:true},alignment:{wrapText:true,vertical:'center'}}};});
  filas.forEach((x,i)=>columnas.forEach(([k],j)=>{
   const v=x[k];if(v==null||v==='')return;
   const z=formatos[k]||'0',fecha=z==='dd/mm/yyyy',texto=z==='@';
   ws[X.utils.encode_cell({r:i+1,c:j})]={t:texto?'s':'n',v:fecha?serial(v):texto?String(v):Number(v),z,s:{font:fuente,numFmt:z}};
  }));
  ws['!ref']=X.utils.encode_range({s:{r:0,c:0},e:{r:filas.length,c:columnas.length-1}});
  ws['!cols']=columnas.map(c=>({wch:c[2]}));ws['!rows']=[{hpt:30}];
  const wb=X.utils.book_new();X.utils.book_append_sheet(wb,ws,nombre);
  return wb;
 }
 const libro=(X,filas)=>hoja(X,HOJA,COLUMNAS,filas,{desde:'dd/mm/yyyy',hasta:'dd/mm/yyyy',certificado:'@',obs:'@'});

 /* ---------------- Lecturas (sólo lectura, contexto vigente) ---------------- */
 const LOTE=80,FICHA='id,obra_id,eliminado,estatus,no_trab,nombres,primer_apellido,segundo_apellido,fecha_alta,fecha_baja,fecha_reingreso,periodo_pago';
 async function leerSemana(obra,semana,turno){
  const P=root.PLATINUM_PERSONAL,k='faltasnoi:'+obra.id+':'+turno,leer=(t,c,f)=>P.leer(t,k+':'+c,f).then(r=>r.filas);
  const permiso=typeof ctrlPermisoSalud==='function'?await ctrlPermisoSalud():{salud:false,error:'no cargó el control de incapacidades'};
  const {desde,hasta}=abarca(obra.id,semana),cert=`and(certificado_desde.lte.${hasta},certificado_hasta.gte.${desde})`;
  const ausencias=(q,mas='')=>q.select('id,obra_id,empleado_id,fecha_aplicacion,id_incidencia,clase,estado,retroactivo,desde_aplicacion,hasta_aplicacion,created_at,updated_at'+mas).eq('clase','AUSENCIA').in('estado',['APLICADO','ANULADO'])
   .or(`and(fecha_aplicacion.gte.${desde},fecha_aplicacion.lte.${hasta}),and(retroactivo.is.true,desde_aplicacion.lte.${hasta},hasta_aplicacion.gte.${desde})`);
  const certificados=(q,mas='')=>q.select('id,obra_id,trabajador_id,fecha_evento,ramo_certificado,tipo_certificado,calificacion_rt,certificado_desde,certificado_hasta,folio_certificado,estado,eliminado_en,created_at,updated_at,semanas:control_casos_imss_semanas(detalle_dias,created_at,updated_at)'+mas)
   .or(cert+`,and(certificado_desde.is.null,or(fecha_evento.is.null,fecha_evento.lte.${hasta}))`);
  // Quien cambió de centro conserva sus capturas en el anterior: se leen aparte para avisarlo aquí.
  const PERSONA=',trabajadores!inner(obra_id)',llegaron=q=>q.eq('trabajadores.obra_id',obra.id).neq('obra_id',obra.id);
  const [faltasCentro,casosCentro,faltasPrevias,casosPrevios,cierres,vac]=await Promise.all([
   leer('incidencias_empleados','faltas',q=>ausencias(q).eq('obra_id',obra.id)),
   permiso.salud?leer('control_casos_imss','casos',q=>certificados(q).eq('obra_id',obra.id)):[],
   leer('incidencias_empleados','faltasprevias',q=>llegaron(ausencias(q,PERSONA))),
   permiso.salud?leer('control_casos_imss','casosprevios',q=>llegaron(certificados(q,PERSONA))):[],
   // El aviso de «ya se cargó NOI» es un apoyo: si no se puede leer, el archivo se genera igual y se dice.
   leer('control_cierres_nomina','cierres',q=>q.select('id,archivo_noi,noi:control_conciliacion_noi(created_at)').eq('obra_id',obra.id).not('archivo_noi','is',null).eq('snapshot->>desde',semana.desde).eq('snapshot->>hasta',semana.hasta).limit(1,{referencedTable:'noi'})).catch(()=>null),
   // Si las vacaciones no se pueden leer, las faltas se generan igual y se dice.
   root.PLATINUM_VACACIONES_NOI.leer(leer,obra,semana,permiso.salud).catch(e=>({vacaciones:[],ids:[],pagos:[],veteranos:[],revisados:[],error:root.textoError?.(e)??e.message}))
  ]);
  const faltas=[...faltasCentro,...faltasPrevias],casos=[...casosCentro,...casosPrevios];
  const ids=[...new Set([...faltas.map(x=>x.empleado_id),...casos.map(x=>x.trabajador_id),...vac.ids])].filter(Boolean).sort(),fichas=[];
  for(let i=0;i<ids.length;i+=LOTE)fichas.push(...await leer('trabajadores','fichas'+i,q=>q.select(FICHA).in('id',ids.slice(i,i+LOTE))));
  const noi=(cierres||[]).map(c=>({archivo:c.archivo_noi,cargado:c.noi?.[0]?.created_at||null})).filter(c=>c.cargado).sort((a,b)=>b.cargado.localeCompare(a.cargado))[0]||null;
  return {faltas,casos,fichas,permiso,noi,sinCierres:!cierres,vac};
 }

 /* ---------------- Vista ---------------- */
 const festivo=f=>{try{return root.PLATINUM_JORNADA.descansosObligatorios(f.slice(0,4)).some(d=>d.fecha===f);}catch(e){return false;}};
 const obraActual=()=>typeof OBRA!=='undefined'?OBRA:null;
 const aviso=(m,c)=>{if(typeof toast==='function')toast(m,c);};
 const st={turno:0,obra:null,semanas:[],semana:null,datos:null,resultado:null,vacaciones:null,primas:[],recibos:null};
 const el=id=>document.getElementById(id);
 const escH=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ddmm=f=>f?f.slice(8,10)+'/'+f.slice(5,7)+'/'+f.slice(0,4):'';
 const rango=x=>x.desde===x.hasta?ddmm(x.desde):ddmm(x.desde)+' – '+ddmm(x.hasta);
 const momento=t=>t?new Date(t).toLocaleString('es-MX',{timeZone:'America/Mexico_City',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'';
 const plural=(n,uno,varios)=>n+' '+(n===1?uno:varios);
 function vigente(t,c,obra){
  const P=root.PLATINUM_PERSONAL;
  return t===st.turno&&el('fnoi-root')?.dataset.obra===String(obra.id)&&(!P||P.vigente(c))&&obraActual()?.id===obra.id;
 }
 /* desde: abre en la nómina de esa fecha (null = la de hoy). Sin él, al reabrir el mismo centro se conserva la elegida. */
 function abrir(desde){
  const obra=obraActual(),I=root.PLATINUM_IDSE,A=root.PLATINUM_ARCHIVOS;
  if(!obra){aviso('Selecciona un centro de trabajo.','err');return;}
  if(!I||!root.PLATINUM_VACACIONES_NOI){aviso('No cargó el calendario del centro. Recarga la plataforma.','err');return;}
  Object.assign(st,{obra,semanas:[],semana:desde===undefined&&st.obra?.id===obra.id?st.semana:null,desde,datos:null,resultado:null,vacaciones:null,recibos:null});
  const empresa=typeof razonSocialEmpresa==='function'&&typeof empresaDeObra==='function'?razonSocialEmpresa(empresaDeObra(obra)):obra.empresa_codigo||'';
  const modos='<li>Compara la vista preliminar con esta tabla y presiona <b>Iniciar</b>.</li>\n     <li>Si ya habías importado esta nómina, importa el archivo nuevo dos veces: primero con <b>Actualizar información</b>, que corrige los días que NOI ya tiene (los nuevos los marca «registro no existente»), y después con <b>Agregar información</b>, que sólo debe sumar los nuevos.</li>';
  modal(`<div class="m-head"><h2 id="fnoi-titulo">Faltas y vacaciones para NOI</h2><span class="idse-contexto">${escH(obra.nombre)}${empresa?' · '+escH(empresa):''}</span><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="fnoi-root" data-obra="${escH(obra.id)}">
    ${A?A.barra('NOI','FALTAS'):''}
    <p class="idse-nota">Archivos con las plantillas oficiales de NOI 11 para importar en un paso las faltas, incapacidades y vacaciones de la nómina. No cambia nada en la plataforma.</p>
    <div class="idse-filtros${A?' idse-filtros-dispmag':''}">${A?A.centro():''}
     <div class="idse-filtro-semana"><label for="fnoi-semana">Nómina</label><select id="fnoi-semana" disabled><option>Consultando calendario…</option></select></div>
     <div class="idse-generar"><button type="button" class="btn dark" id="fnoi-excel" disabled>Excel de faltas</button> <button type="button" class="btn dark" id="fnoi-excel-vac" disabled>Excel de vacaciones</button></div>
    </div>
    <p id="fnoi-estado" class="idse-estado" role="status" aria-live="polite">Consultando faltas y vacaciones del centro…</p>
    <div id="fnoi-avisos" class="idse-avisos"></div>
    <details id="fnoi-excluidas" class="idse-excepciones" hidden><summary></summary><div></div></details>
    <section id="fnoi-vac" class="tbl-card idse-vacaciones" tabindex="0" aria-label="Vacaciones y prima" hidden></section>
    <div class="tbl-card idse-tabla" id="fnoi-tabla" tabindex="0" aria-labelledby="fnoi-estado"></div>
    <details class="idse-excepciones"><summary>Cómo importar las faltas en NOI</summary><ol class="fhint">
     <li>Con la nómina de estas fechas abierta: <b>Nómina › Faltas › Importar faltas › Siguiente</b>.</li>
     <li>Si abriste el archivo en Excel, ciérralo antes. Tipo <b>Excel</b>, elige el archivo y la hoja <b>${HOJA}</b>. Actualización: <b>Agregar información</b>. Asociación: <b>Automática</b>. Marca <b>La primera fila con nombres de campo</b>.</li>
     ${modos}
     <li>Si después anulas una falta aquí, quítala también en NOI: importar de nuevo no la borra. Lo mismo si un certificado la sustituye, se descarta o cambia de fecha de inicio.</li></ol></details>
    <details class="idse-excepciones"><summary>Cómo importar las vacaciones en NOI</summary><ol class="fhint">
     <li>Una sola vez, en los parámetros generales de NOI: activa <b>Captura días de disfrute y Prima Vacacional (PV)</b>. Sin él, NOI paga de golpe todos los días del año.</li>
     <li>Con la nómina de estas fechas abierta: <b>Nómina › Vacaciones › Importar vacaciones</b>. Si abriste el archivo en Excel, ciérralo antes. Tipo <b>Excel</b>, hoja <b>${root.PLATINUM_VACACIONES_NOI.HOJA}</b>, <b>Agregar información</b>, asociación <b>Automática</b> y <b>La primera fila con nombres de campo</b>.</li>
     ${modos}
     <li>La prima va en 0 hasta que la persona llega al 80 % de los días de su año (10 de 12, 18 de 22). Ese día lleva la del año completo: el 25 % de todos sus días. Revísala en la prenómina.</li>
     <li>Si después quitas un día aquí, o le capturas baja, falta o incapacidad, bórralo también en NOI: importar de nuevo no lo borra.</li></ol></details>
   </div>
   <div class="m-foot"><button type="button" class="btn" id="fnoi-recargar" disabled>Actualizar</button><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg idse-modal');
  el('fnoi-semana').onchange=e=>{st.semana=st.semanas.find(s=>s.id===e.target.value)||null;st.sinFechas=false;return cargar(obra);};
  el('fnoi-excel').onclick=()=>generar('FALTAS');
  el('fnoi-excel-vac').onclick=()=>generar('VACACIONES');
  el('fnoi-recargar').onclick=()=>cargar(obra);
  return cargar(obra);
 }
 /* Nóminas del centro y la que contiene la fecha (hoy, si no se indica). semanales: sin las quincenas, que se enciman con ellas. */
 async function calendario(obra,fecha){
  const P=root.PLATINUM_PERIODOS,I=root.PLATINUM_IDSE,cal=await P.cargar(obra.id);
  const estricto=!!P.estricto(obra),base=typeof semanaBaseObra==='function'?semanaBaseObra(obra):(obra.semana_base||obra.fecha_inicio||'2026-03-30');
  const periodos=cal?.periodos||[],hoy=P.fechaLocal?P.fechaLocal(new Date()):today(),f=fecha||hoy;
  // La numeración semanal sigue corriendo (54, 55…): se ofrece hasta tres meses después de hoy, como en DISPMAG para IDSE.
  const semanales=I.semanasCentro({periodos,estricto,base:estricto?null:String(base).slice(0,10),hasta:dia(hoy,91)});
  // Un centro PLATINUM que paga por quincena (ADMON QUINCENAL) tiene documentadas sus quincenas: se ofrecen y abre en ellas.
  const quincenas=estricto?[]:I.semanasCentro({periodos:periodos.filter(p=>p?.periodicidad==='QUINCENAL'),estricto:true});
  const semanas=[...semanales,...quincenas].sort((a,b)=>a.desde.localeCompare(b.desde)||a.hasta.localeCompare(b.hasta));
  if(!semanas.length)throw Error('El centro no tiene periodos NOI documentados. Incorpóralos en Recibos PDF y XML → Calendario NOI.');
  const deFecha=(quincenas.length?quincenas:semanas).filter(s=>s.desde<=f&&s.hasta>=f);
  return {semanas,semanales,sinQuincena:!!quincenas.length&&!quincenas.some(s=>s.desde<=hoy&&s.hasta>=hoy),sinFechas:!!fecha&&!deFecha.length,actual:deFecha.find(s=>s.periodicidad==='SEMANAL')||deFecha[0]||I.semanaInicial(quincenas.length?quincenas:semanas,f)};
 }
 async function cargar(obra){
  const t=++st.turno,c=root.PLATINUM_PERSONAL?.contexto(),I=root.PLATINUM_IDSE;
  st.datos=st.resultado=st.vacaciones=st.recibos=null;el('fnoi-excel').disabled=el('fnoi-excel-vac').disabled=true;
  el('fnoi-estado').setAttribute('role','status');el('fnoi-estado').textContent='Consultando faltas y vacaciones del centro…';el('fnoi-avisos').innerHTML='';el('fnoi-tabla').innerHTML='';el('fnoi-vac').hidden=el('fnoi-excluidas').hidden=true;
  try{
   if(!st.semanas.length){
    const cal=await calendario(obra,st.desde);if(!vigente(t,c,obra))return;
    st.semanas=cal.semanas;st.sinQuincena=cal.sinQuincena;st.sinFechas=cal.sinFechas;st.semana=st.semanas.find(s=>s.id===st.semana?.id)||cal.actual;
    const sel=el('fnoi-semana');
    sel.innerHTML=st.semanas.slice().reverse().map(s=>`<option value="${escH(s.id)}"${s.id===st.semana.id?' selected':''}>${escH(I.etiquetaSemana(s))}</option>`).join('');
    sel.disabled=false;
   }
   const datos=await leerSemana(obra,st.semana,t);
   if(!vigente(t,c,obra))return;
   const calculo=calcular(obra,datos),ids=new Set([...calculo.faltas.filas,...calculo.vacaciones.filas].map(x=>x.trabajador_id));
   if(ids.size){
    // El Excel identifica por número: se compara con el que trae el último recibo timbrado de cada persona.
    el('fnoi-estado').textContent='Comprobando sus números en los recibos de NOI…';
    const V=root.PLATINUM_VACACIONES_NOI,r=await V.leerRecibos(obra,st.semanas,st.semana,datos.fichas.filter(w=>ids.has(w.id)),()=>vigente(t,c,obra)).catch(e=>({...V.evidencia([]),error:root.textoError?.(e)??e.message}));
    if(!r||!vigente(t,c,obra))return;
    st.recibos=r;calculo.faltas=V.cotejar(calculo.faltas,r);calculo.vacaciones=V.cotejar(calculo.vacaciones,r);
   }
   Object.assign(st,{datos,resultado:calculo.faltas,vacaciones:calculo.vacaciones,primas:calculo.primas});el('fnoi-recargar').disabled=false;pintar();
  }catch(e){
   if(!vigente(t,c,obra))return;
   el('fnoi-estado').setAttribute('role','alert');el('fnoi-estado').textContent='No se pudo consultar: '+(root.textoError?.(e)??e.message);el('fnoi-recargar').disabled=false;
  }
 }
 function calcular(obra,datos){
  const V=root.PLATINUM_VACACIONES_NOI,faltas=construir({obraId:obra.id,semana:st.semana,...datos}),anual={obraId:obra.id,semana:st.semana,vacaciones:datos.vac.vacaciones,pagos:datos.vac.pagos||[],finiquitos:datos.vac.finiquitos,siguen:datos.vac.siguen,propios:datos.vac.propios,festivo,ocupados:new Map([...datos.vac.ausentes||[],...ocupados(faltas)])};
  const vacaciones=V.construir({...anual,fichas:datos.fichas}),leidos=new Set(datos.vac.revisados);
  // Sin los pagos o sin sus vacaciones no se puede decir a quién le falta su prima.
  const primas=datos.vac.pagos===null?[]:V.primas({...anual,fichas:[...datos.fichas,...datos.vac.veteranos||[]].filter(w=>leidos.has(w.id))});
  // El número repetido también cuenta entre los dos archivos: la falta de una persona y las vacaciones de otra.
  const todas=[faltas,vacaciones].flatMap(r=>[...r.filas,...r.excluidas.filter(x=>x.motivo==='NUMERO_REPETIDO')]);
  return {faltas:separarRepetidas(faltas,todas),vacaciones:separarRepetidas(vacaciones,todas),primas};
 }
 function pintar(){
  const {filas,excluidas}=st.resultado,r=resumen(filas),d=st.datos,av=[],V=root.PLATINUM_VACACIONES_NOI,vac=st.vacaciones,rv=V.resumen(vac.filas),rec=st.recibos;
  el('fnoi-estado').textContent=(r.renglones?plural(r.faltas,'día de falta','días de falta')+' y '+plural(r.incapacidades,'incapacidad','incapacidades')+' · '+plural(r.personas,'persona','personas'):'Sin faltas ni incapacidades para exportar')
   +(rv.dias?' · '+plural(rv.dias,'día','días')+' de vacaciones de '+plural(rv.personas,'persona','personas'):'')+(rv.primas?' · prima del año de '+plural(rv.primas,'persona','personas'):'')+' · '+root.PLATINUM_IDSE.etiquetaSemana(st.semana);
  el('fnoi-excel').disabled=!filas.length||!!d.permiso.error;el('fnoi-excel-vac').disabled=!vac.filas.length||!!d.permiso.error||d.vac.pagos===null&&rv.primas>0;
  const quien=x=>((x.clave??x.no)==null?'Sin número':'#'+(x.clave??x.no))+' '+x.nombre,otros=new Map([...excluidas,...vac.excluidas].filter(x=>x.motivo==='NUMERO_NOI'||x.motivo==='NUMERO_AJENO').map(x=>[x.trabajador_id,quien(x)+(x.numeroNoi?' (en NOI es el #'+x.numeroNoi+')':' (en NOI es de otra persona)')]));
  if(otros.size)av.push('Su número no es el de NOI y el archivo se lo cargaría a otra persona. No van; corrige su ficha o, si el número cambió después de esta nómina, captúralas a mano: '+[...otros.values()].join(', ')+'. Si ya importaste algo con ese número, revísalo en NOI.');
  if(rec?.error&&!rec.periodos)av.push('No se pudo comprobar en los recibos que los números sean los de NOI ('+rec.error+'). Compáralos en NOI.');
  else if(rec){
   const sin=new Map([...st.resultado.sinRecibo||[],...vac.sinRecibo||[]].map(x=>[x.clave,quien(x)])),quienes=[...sin.values()].join(', ')+'.';
   if(sin.size)av.push(!rec.periodos?'No hay recibos recientes de este centro para comprobar los números. Compáralos en NOI.':rec.error?'No se pudieron leer todos los recibos ('+rec.error+'). Comprueba en NOI el número de: '+quienes:rec.desfase||otros.size?'Este centro tiene números distintos en NOI. Comprueba allá el de quien aún no tiene recibo: '+quienes:'Aún sin recibo para comprobar su número en NOI: '+quienes);
  }
  const quitadas=vac.excluidas.filter(x=>['ANULADA','BAJA','FALTA','INCAPACIDAD','PERMISO'].includes(x.motivo));
  if(d.noi){
   const p=posteriores(st.resultado,st.semana,d.noi.cargado),quienes=xs=>xs.map(x=>'#'+x.clave+' '+x.nombre+' ('+plural(x.dias,'día','días')+')').join(', ')+'.',que=[];
   if(p.capturadas.length)que.push('Después se capturaron faltas o incapacidades de '+plural(p.capturadas.length,'persona','personas')+', así que NOI pudo pagar completo: '+quienes(p.capturadas));
   if(p.editadas.length)que.push('Después se editaron casos del IMSS. Revisa si cambió el certificado o quién paga: '+quienes(p.editadas));
   const vacNuevas=new Map(vac.filas.filter(x=>x.creada&&Date.parse(x.creada)>Date.parse(d.noi.cargado)).map(x=>[x.trabajador_id,quien(x)]));
   if(vacNuevas.size)que.push('Después se registraron vacaciones. Revisa si NOI ya las tiene y, si les toca, su prima: '+[...vacNuevas.values()].join(', ')+'.');
   if(p.otras||vac.excluidas.some(x=>x.creada&&Date.parse(x.creada)>Date.parse(d.noi.cargado)))que.push('Hay cambios posteriores en «No van en el archivo».');
   if(quitadas.length)que.push('Revisa los días de vacaciones que ya no van.');
   if(d.vac.error)que.push('Las vacaciones no se revisaron.');
   if(!que.length)que.push(d.permiso.salud?'No hay nada capturado ni editado después.':'No hay faltas capturadas después.');
   if(!d.permiso.salud)que.push('Las incapacidades no se revisaron.');
   av.push('El '+momento(d.noi.cargado)+' ya se cargó el reporte de NOI de esta semana ('+d.noi.archivo+'). '+que.join(' '));
  }
  if(st.sinFechas)av.push('Este centro no tiene una nómina con las fechas que elegiste ('+ddmm(st.desde)+'): se muestra otra.');
  if(st.sinQuincena)av.push('La quincena vigente no está documentada. Incorpórala en Recibos PDF y XML → Calendario NOI.');
  if(d.sinCierres)av.push('No se pudo revisar si esta semana ya tiene reporte de NOI cargado.');
  if(!d.permiso.salud)av.push(d.permiso.error?'No se pudo comprobar tu permiso para ver incapacidades. Presiona «Actualizar» antes de generar.':'Tu usuario no ve incapacidades: alguna de estas faltas o vacaciones puede tener certificado. Pide a un ADMIN o CONTADOR que genere el archivo.');
  const lista=xs=>xs.map(x=>'#'+x.clave+' '+x.nombre+' ('+ddmm(x.fecha||x.desde)+')').join(', '),domingo=sinDomingo(st.resultado,d.fichas,st.semana,festivo),fe=filas.filter(x=>x.clase==='FALTA'&&festivo(x.desde));
  if(domingo.length)av.push('Faltaron todos los días hábiles y no tienen el domingo. Si fue semana completa, captúralo y presiona «Actualizar»: '+lista(domingo)+'.');
  if(fe.length)av.push('Hay faltas en descanso obligatorio, que se deja libre. Revisa si van: '+lista(fe)+'.');
  const rt=filas.filter(x=>x.revisar),folios=xs=>xs.map(x=>'#'+x.clave+' '+x.nombre+' ('+x.certificado+')').join(', '),como=rt.filter(x=>x.tipo===17),falta=rt.filter(x=>x.tipo!==17);
  if(como.length)av.push('Revisa antes de importar. Van como riesgo de trabajo por su certificado, pero el caso no está calificado así: '+folios(como)+'.');
  if(falta.length)av.push('Revisa antes de importar. Su certificado no es de riesgo de trabajo, pero el IMSS calificó el caso como tal: '+folios(falta)+'.');
  const emp=filas.filter(x=>x.empresa?.length);
  if(emp.length)av.push('Estos días de certificado los paga la empresa y el archivo los lleva como incapacidad. Revisa que NOI los pague: '+emp.map(x=>'#'+x.clave+' '+x.nombre+' ('+x.empresa.map(ddmm).join(', ')+')').join(', ')+'.');
  // La falta que inicia el mismo día que el certificado se sobrescribe con «Actualizar información»; las demás se quedan en NOI.
  const borrar=excluidas.filter(x=>x.motivo==='ANULADA'||x.motivo==='CUBIERTA'&&!filas.some(y=>y.trabajador_id===x.trabajador_id&&y.desde===x.desde));
  if(borrar.length)av.push('Estas faltas o incapacidades se anularon, o las cubre un certificado. Si ya las habías importado, bórralas en NOI: '+lista(borrar.map(x=>({...x,clave:x.no})))+'.');
  if(d.vac.error)av.push('No se pudieron leer las vacaciones ('+d.vac.error+'). Presiona «Actualizar».');
  const altas=rec?V.altasDistintas(vac.filas,d.fichas,rec):[],pagadas=V.primasPagadas(vac.filas,d.fichas,d.vac.pagos||[]);
  if(altas.length)av.push('NOI tiene otra fecha de alta y puede rechazar estas vacaciones. Revisa cuál es la correcta antes de importar: '+altas.map(x=>quien(x)+' (en NOI '+ddmm(x.noi)+', en su ficha '+ddmm(x.ficha)+')').join(', ')+'.');
  if(pagadas.length)av.push('Ya tienen registrado un pago de prima de ese año. Revisa que NOI no la pague otra vez: '+pagadas.map(x=>quien(x)+(x.fechas.length?' ('+x.fechas.map(ddmm).join(', ')+')':'')).join(', ')+'.');
  // Prima del año: lo que alguien tiene que resolver o registrar.
  const en='Vacaciones › Registrar pago',dp=x=>'prima de '+x.prima.toFixed(2)+' días',lleva=x=>'lleva '+x.usados+' de '+x.derecho,conFechas=x=>quien(x)+(x.fechas?.length?' ('+x.fechas.map(ddmm).join(', ')+')':'');
  const primas=e=>st.primas.filter(x=>x.estado===e),todos=(xs,f)=>xs.map(x=>quien(x)+' ('+f(x)+')').join(', ')+'.',va=x=>vac.filas.some(y=>y.trabajador_id===x.trabajador_id&&y.antiguedad===x.antiguedad&&y.prima>0);
  const toca=primas('TOCA'),llevan=toca.filter(va),aMano=toca.filter(x=>!va(x)&&!x.fechas.length),registrada=[...primas('PAGADA'),...toca.filter(x=>!va(x)&&x.fechas.length)],antes=primas('ANTES'),vence=primas('VENCE'),pronto=vence.filter(x=>x.vence>st.semana.hasta),ahora=vence.filter(x=>x.vence<=st.semana.hasta),vencio=primas('VENCIO'),bajas=primas('BAJA').filter(x=>x.vigente),vencidas=primas('BAJA').filter(x=>!x.vigente),seFueron=primas('SE_FUE'),incluidas=primas('INCLUIDA'),enFicha='su ficha › Incidencias y prestaciones › Vacaciones';
  const nuevas=llevan.filter(x=>!x.fechas.length&&!x.quitada),dudosas=llevan.filter(x=>x.quitada);
  if(nuevas.length)av.push('El archivo lleva la prima de su año. Cuando NOI la pague, regístrala en '+en+' para que no se vuelva a pagar: '+todos(nuevas,dp));
  if(dudosas.length)av.push('El archivo lleva su prima, pero con días que ya no cuentan (se quitaron, o tienen falta o incapacidad) habían llegado al 80 % en otra nómina. Revisa si NOI ya la pagó para que no salga dos veces, y regístrala en '+en+': '+todos(dudosas,dp));
  if(aMano.length)av.push('Llegaron al 80 % de sus días en esta nómina, pero el archivo no lleva su prima porque esos días no van. Si NOI no la ha pagado, corrige lo que los detuvo o captura su prima a mano, y regístrala en '+en+': '+todos(aMano,dp));
  if(registrada.length)av.push('El archivo no lleva su prima porque ya tiene un pago registrado de ese año. Si fue parcial, revisa en Vacaciones cuánto falta y págalo con un movimiento a la nómina: '+registrada.map(conFechas).join(', ')+'.');
  const conFiniquito=primas('FINIQUITO');
  if(conFiniquito.length)av.push('Llegaron al 80 % de sus días, pero el finiquito de su registro anterior ya pagó prima de ese año y el archivo no la lleva. Revisa en Vacaciones cuánto falta y, si falta, págalo con un movimiento a la nómina: '+todos(conFiniquito,dp));
  if(antes.length)av.push('Llegaron al 80 % de sus días antes de esta nómina y su prima no está registrada como pagada. Si NOI no la ha pagado, págala con un movimiento a la nómina. En los dos casos regístrala en '+en+': '+todos(antes,x=>lleva(x)+', '+dp(x)));
  if(pronto.length)av.push('Pronto cumplen otro año y no llegan al 80 % de sus días. Su prima se debe igual: si NOI no la ha pagado, programa sus vacaciones o págala con un movimiento a la nómina, y regístrala en '+en+'. '+todos(pronto,x=>ddmm(x.vence)+', '+lleva(x)+', '+dp(x)));
  if(ahora.length)av.push('Cumplen otro año en esta nómina sin llegar al 80 % de sus días. Si NOI no ha pagado su prima, págala con un movimiento a la nómina, y regístrala en '+en+': '+todos(ahora,x=>ddmm(x.vence)+', '+lleva(x)+', '+dp(x)));
  if(vencio.length)av.push('Ya cumplieron otro año y la prima del que terminó no está registrada como pagada. Si NOI no la ha pagado, págala con un movimiento a la nómina. En los dos casos regístrala en '+en+', en el año que venció: '+todos(vencio,x=>ddmm(x.vence)+', '+dp(x)));
  if(bajas.length)av.push('Causan baja en esta nómina y la prima de su año cumplido no está registrada como pagada. El finiquito de la plataforma la propone como pendiente: revisa que el de NOI también la incluya. Si NOI ya la pagó, regístrala antes de calcular el finiquito, en '+enFicha+': '+todos(bajas,dp));
  if(vencidas.length)av.push('Causan baja en esta nómina y tampoco está registrada como pagada la prima del año que venció. El finiquito no la suma sola: ahí se decide si se paga. Si NOI ya la pagó, regístrala en '+enFicha+': '+todos(vencidas,x=>ddmm(x.vence)+', '+dp(x)));
  if(incluidas.length)av.push('Su finiquito de la plataforma ya incluye esta prima: no la pagues aparte. Revisa que el de NOI también la lleve: '+todos(incluidas,x=>'baja '+ddmm(x.baja)+', '+dp(x)));
  if(seFueron.length)av.push('Causaron baja en una nómina anterior y la prima de su año cumplido no está registrada como pagada. Revisa si su finiquito la incluyó; si NOI tampoco la pagó, sigue pendiente. Si se pagó aparte, regístrala en '+enFicha+': '+todos(seFueron,x=>'baja '+ddmm(x.baja)+', '+dp(x)));
  if(d.vac.veteranos===null)av.push('No se pudo revisar a quién se le acaba el año sin su prima. Presiona «Actualizar».');
  if(d.vac.pagos===null)av.push('No se pudo revisar qué primas ya están pagadas. Presiona «Actualizar»'+(rv.primas?' antes de generar':'')+'.');
  // Una causa por aviso, y si la persona sí va con otros días se dice: que no parezca que quedó fuera.
  for(const [m,causa] of [['ANULADA','se quitaron en Vacaciones'],['BAJA','son posteriores a su baja'],['FALTA','tienen falta'],['INCAPACIDAD','tienen incapacidad'],['PERMISO','tienen permiso sin goce']]){
   const g=new Map();for(const x of quitadas)if(x.motivo===m){if(!g.has(x.trabajador_id))g.set(x.trabajador_id,[]);g.get(x.trabajador_id).push(x);}
   if(g.size)av.push('Estos días de vacaciones no van porque '+causa+'. Si ya los habías importado, bórralos en NOI: '+[...g].map(([id,xs])=>{const n=vac.filas.filter(y=>y.trabajador_id===id).length;return quien(xs[0])+' ('+xs.map(rango).join(', ')+(n?'; sí va con '+plural(n,'otro día','otros días'):'')+')';}).join(', ')+'.');
  }
  el('fnoi-avisos').innerHTML=av.map(x=>'<p class="idse-aviso" role="note">'+escH(x)+'</p>').join('');
  el('fnoi-tabla').innerHTML='<table class="idse"><thead><tr>'+['Clave','Trabajador','Concepto','Tipo NOI','Inicio','Fin','Certificado','Capturada o editada'].map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'
   +(filas.length?filas.map(x=>'<tr><td class="idse-clave">'+x.clave+'</td><td>'+escH(x.nombre)+'</td><td>'+escH(x.concepto)+'</td><td>'+x.tipo+'</td><td class="idse-fecha">'+ddmm(x.desde)+'</td><td class="idse-fecha">'+ddmm(x.hasta)+'</td><td class="idse-clave">'+escH(x.certificado||'')+'</td><td class="idse-fecha">'+escH(momento(x.capturada))+'</td></tr>').join('')
    :'<tr><td colspan="8"><div class="empty">No hay faltas ni incapacidades que importar en NOI.</div></td></tr>')+'</tbody></table>';
  el('fnoi-vac').hidden=!vac.filas.length;
  el('fnoi-vac').innerHTML=vac.filas.length?'<table class="idse"><thead><tr>'+['Clave','Trabajador','Vacaciones','Lleva','Años cumplidos','Días de prima','Se paga el'].map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'
   +vac.filas.map(x=>'<tr><td class="idse-clave">'+x.clave+'</td><td>'+escH(x.nombre)+'</td><td class="idse-fecha">'+ddmm(x.desde)+'</td><td>'+x.lleva+' de '+x.derecho+'</td><td>'+x.antiguedad+'</td><td>'+(x.prima?'<b>'+x.prima.toFixed(2)+'</b>':'0.00')+'</td><td class="idse-fecha">'+ddmm(x.pago)+'</td></tr>').join('')+'</tbody></table>':'';
  const det=el('fnoi-excluidas'),g=new Map(),todas=[...excluidas,...vac.excluidas].sort(orden);
  for(const x of todas){const k=[x.trabajador_id,x.motivo,x.clase,x.motivo==='AJUSTE'?x.aplica.join():x.folio||''].join('|');if(!g.has(k))g.set(k,{...x,fechas:[]});g.get(k).fechas.push(!x.desde?'Sin fecha':rango(x));}
  det.hidden=!todas.length;
  det.querySelector('summary').textContent='No van en el archivo: '+todas.length;
  det.querySelector('div').innerHTML='<div class="tbl-card idse-tabla-exc"><table class="idse"><thead><tr><th scope="col">Clave</th><th scope="col">Trabajador</th><th scope="col">Concepto</th><th scope="col">Fechas</th><th scope="col">Motivo</th></tr></thead><tbody>'
   +[...g.values()].map(x=>'<tr><td class="idse-clave">'+escH(x.no??'—')+'</td><td>'+escH(x.nombre)+'</td><td>'+escH(x.concepto)+'</td><td>'+x.fechas.join(', ')+'</td><td>'+escH((x.clase==='VACACIONES'?V.MOTIVOS:MOTIVOS)[x.motivo])+(x.numeroNoi?': en NOI es el #'+x.numeroNoi:x.motivo==='FOLIO'&&x.folio?': '+escH(x.folio):x.motivo==='AJUSTE'?': '+x.aplica.map(ddmm).join(' al '):'')+'</td></tr>').join('')+'</tbody></table></div>';
 }
 async function generar(cual){
  const V=root.PLATINUM_VACACIONES_NOI,vac=cual==='VACACIONES',filas=(vac?st.vacaciones:st.resultado)?.filas;
  if(!filas?.length||obraActual()?.id!==st.obra?.id)return;
  const X=root.XLSX;if(!X){aviso('No se cargó el generador de Excel. Recarga la página.','err');return;}
  try{
   const wb=(vac?V.libro:libro)(X,filas),nombre=root.PLATINUM_IDSE.nombreArchivo(cual,st.obra,st.semana).replace(/^IDSE_/,'NOI_').replace(/\.xlsx$/,'.xls');
   wb.__auditObraIds=[st.obra.id];
   // Primero queda el registro. Si falla, el módulo 07 avisa y el archivo no se entrega.
   if(typeof registrarExportacion==='function')try{await registrarExportacion(wb,nombre);}catch(_){return;}
   X.writeFile(wb,nombre,{bookType:'biff8'});// .xls (97-2003), como los ejemplos de Aspel: el 23/12/2026 NOI no pudo leer el .xlsx
   aviso('Excel generado: '+plural(filas.length,'renglón','renglones')+'. Impórtalo en NOI con «Agregar información»; si ya habías importado esta nómina, primero con «Actualizar información».','ok');
  }catch(e){aviso('No se pudo generar el Excel: '+(root.textoError?.(e)??e.message),'err');}
 }
 root.PLATINUM_FALTAS_NOI=Object.freeze({suya,abarca,abrir,calendario,HOJA,COLUMNAS,MOTIVOS,contratado,nombreDe,impedimento,FICHA,separarRepetidas,ocupados,hoja,construir,resumen,sinDomingo,posteriores,libro,_estado:()=>st});
})(typeof window!=='undefined'?window:globalThis);
