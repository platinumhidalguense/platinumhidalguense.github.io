/* Formatos de Recursos Humanos (22/12/2026): elegir trabajador y formato, prellenar, corregir, personalizar y guardar.
   La hoja y el Word salen de 107-formatos-rh.js. Aquí sólo se LEE la ficha, el calendario de faltas, los permisos, las
   incapacidades y el papel de prestaciones; lo único que se escribe es el acta (tabla actas, con los datos en detalle)
   y, si alguien lo pide, el formato personalizado de la razón social (config formatos_rh_<EMPRESA>). No cambia el
   estatus del trabajador, ni faltas, ni finiquitos, ni pagos.
   Lo que no está registrado sale en blanco con su renglón: el sistema no inventa jefes, testigos ni manifestaciones. */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??'');
 const N=window.PLATINUM_FORMATOS_RH_NUCLEO,{CATALOGO,ORDEN,AUTOMATICOS}=N;
 const FALTAS=[2,9],CFG='formatos_rh_',DIA=864e5,LARGO=60000; // LARGO: una declaración se transcribe completa
 const DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
 const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
 const MEDIOS=[['','Elige cómo se detectó…'],['lista','Lista de asistencia'],['biometrico','Reporte biométrico'],['bitacora','Bitácora de acceso'],['mensajes','Mensajes o correos'],['otro','Otro (se escribe en la hoja)']];
 const TIPOS_ACTA=['ACTA ADMINISTRATIVA','AMONESTACION ESCRITA','LLAMADA DE ATENCION','SUSPENSION'];
 const TITULO_ACTA={'AMONESTACION ESCRITA':'AMONESTACIÓN ESCRITA','LLAMADA DE ATENCION':'LLAMADA DE ATENCIÓN','SUSPENSION':'SUSPENSIÓN DISCIPLINARIA'};
 const FRACCIONES=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XIV BIS','XV'];
 const e=v=>esc(v),mayus=v=>String(v??'').replace(/\s+/g,' ').trim().toUpperCase();
 /* Quien no puede editar trabajadores prepara, imprime y baja el Word; no guarda en Actas ni cambia los formatos. */
 const escribe=()=>typeof puedeEditarTrabajador!=='function'||puedeEditarTrabajador();
 const raiz=()=>document.getElementById('frh-raiz'),g=s=>raiz()?.querySelector(s)||null,gg=s=>[...(raiz()?.querySelectorAll(s)||[])];

 /* ---------- Fechas ---------- */
 const valida=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))&&(x=>!isNaN(x)&&x.toISOString().slice(0,10)===v)(new Date(v+'T12:00:00Z'));
 const mas=(v,n)=>new Date(Date.parse(v+'T12:00:00Z')+n*DIA).toISOString().slice(0,10);
 const entre=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/DIA);
 const dSem=v=>new Date(v+'T12:00:00Z').getUTCDay();
 const corta=v=>valida(v)?fmtD(v):'';
 function larga(v,conDia=false){if(!valida(v))return '';const x=new Date(v+'T12:00:00Z'),t=`${x.getUTCDate()} de ${MESES[x.getUTCMonth()]} de ${x.getUTCFullYear()}`;return conDia?`${DIAS[x.getUTCDay()]} ${t}`:t;}
 /* Fecha y hora del centro de México: today() usa UTC y por la tarde ya marca el día siguiente. */
 function ahora(){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date()).map(x=>[x.type,x.value]));
  return {fecha:`${p.year}-${p.month}-${p.day}`,hora:`${p.hour==='24'?'00':p.hour}:${p.minute}`};}
 /* Descansos obligatorios del artículo 74 de la LFT, del mismo catálogo que usan las listas de asistencia. */
 function descanso(f){try{return (window.PLATINUM_JORNADA?.descansosObligatorios(f.slice(0,4))||[]).some(d=>d.fecha===f);}catch(x){return false;}}
 function habiles(v,n){let f=v;while(n>0){f=mas(f,1);if(![0,6].includes(dSem(f))&&!descanso(f))n--;}return f;}
 const dmyIso=t=>{const m=/^\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4}|\d{2})\s*$/.exec(String(t||''));if(!m)return null;const v=`${m[3].length===2?'20'+m[3]:m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return valida(v)?v:null;};
 /* Fechas escritas en la hoja: dd/mm/aaaa o «22 de diciembre de 2026». */
 const FECHA_TXT='(\\d{1,2})\\s*[\\/\\-.]\\s*(\\d{1,2})\\s*[\\/\\-.]\\s*(\\d{4}|\\d{2})(?!\\d)|(\\d{1,2})\\s+de\\s+([a-záéíóúñ]+)\\s+(?:del?\\s+)?(\\d{4})';
 const fechasEn=t=>[...String(t||'').matchAll(new RegExp(FECHA_TXT,'gi'))].map(m=>m[1]?dmyIso(`${m[1]}/${m[2]}/${m[3]}`):(i=>i<0?null:dmyIso(`${m[4]}/${i+1}/${m[6]}`))(MESES.indexOf(m[5].toLowerCase()))).filter(Boolean);
 const soloFecha=t=>new RegExp('^\\s*(?:'+FECHA_TXT+')\\s*\\.?\\s*$','i').test(String(t||''))?fechasEn(t)[0]||null:null;
 /* El mismo día del mes siguiente (o el último, si ese mes es más corto): plazo de un mes del artículo 517. */
 const masMes=v=>{const [y,m,d]=v.split('-').map(Number),u=new Date(Date.UTC(y,m+1,0)).getUTCDate();return new Date(Date.UTC(y,m,Math.min(d,u),12)).toISOString().slice(0,10);};
 const unir=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' y '+l[l.length-1];
 const numero=t=>{const s=String(t??'').replace(/[$,\s]/g,'');return /^-?\d+(\.\d+)?$/.test(s)?Number(s):null;};
 /* Un total puede llevar la cantidad con letra o «M.N.» después de la cifra. */
 const cifra=t=>numero(t)??numero(/^\s*\$?\s*(\d[\d,]*(?:\.\d+)?)(?=\s*(?:\(|M\.?\s?N|MXN|PESOS))/i.exec(String(t??''))?.[1]);
 const centavos=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;

 /* ---------- Empresa y formato personalizado ---------- */
 function empresa(codigo,w){
  const c=(typeof CFGEMP==='object'&&CFGEMP&&CFGEMP['empresa_'+codigo])||{};
  let razon=String(c.razon||(typeof razonSocialEmpresa==='function'?razonSocialEmpresa(codigo):'')||'').trim();
  // Algunas razones sociales están guardadas sin el tipo de sociedad, que las cartas agregan aparte.
  const sufijo=typeof cartaCfg==='function'?String(cartaCfg(codigo).sufijo||''):'';
  if(razon&&!/\bS\.?\s*A\.?/i.test(razon)&&/an[oó]nima de capital variable/i.test(sufijo))razon+=', S.A. DE C.V.';
  return {codigo,razon:razon.toUpperCase(),rfc:String(c.rfc||''),domicilio:String(c.domicilio||''),rp:w&&typeof rpDe==='function'?String(rpDe(w)||''):'',representante:mayus(c.representante),cargo:mayus(c.repCargo||c.cargoRepresentante)};
 }
 const logoDe=d=>typeof logoEmpresa==='function'?logoEmpresa(d.empresa?.codigo||'PLATINUM')||'':'';
 /* Cada formato de cada razón social vive en su propia fila de config, con número de revisión: dos personas que cambian
    formatos distintos no se tocan, y quien guarda sobre una revisión vieja recibe el aviso en vez de borrar lo ajeno. */
 const claveCfg=(codigo,cl)=>CFG+codigo+'_'+cl,config=()=>typeof CFGEMP==='object'&&CFGEMP?CFGEMP:{};
 const plantilla=(codigo,cl)=>N.limpiar(obj(config()[claveCfg(codigo,cl)]).ajustes);
 const revisionDe=(codigo,cl)=>Number(obj(config()[claveCfg(codigo,cl)]).v)||0;
 async function leerPlantillas(){
  try{const {data,error}=await sb.from('config').select('clave,valor').like('clave',CFG+'%');
   if(error||!Array.isArray(data)||typeof CFGEMP!=='object'||!CFGEMP)return false;
   for(const k of Object.keys(CFGEMP))if(k.startsWith(CFG)&&!data.some(r=>r.clave===k))delete CFGEMP[k];
   for(const r of data)if(String(r.clave).startsWith(CFG))CFGEMP[r.clave]=r.valor;return true;
  }catch(x){return false;}
 }
 const ENVIADO={};
 async function guardarPlantilla(codigo,cl,ajustes,rev){
  const clave=claveCfg(codigo,cl),valor={v:rev+1,ajustes:ajustes||{}},previos=ENVIADO[clave]||[];ENVIADO[clave]=[...previos,valor];
  const r=rev?await sb.from('config').update({valor,actualizado_por:USER.email}).eq('clave',clave).eq('valor->>v',String(rev)).select('clave')
   :await sb.from('config').insert({clave,valor,actualizado_por:USER.email}).select('clave');
  // La respuesta se pudo perder después de escribir: si ya está guardado justo esto, está hecho.
  if(r.error||!r.data?.length){const q=await sb.from('config').select('valor').eq('clave',clave).maybeSingle();
   if(q.error&&(!r.error?.code||r.error.code==='23505'))throw Object.assign(Error('No se pudo confirmar si se guardó el formato. Revisa tu conexión y vuelve a guardar.'),{dudoso:true});
   if(q.data&&igual(q.data.valor,valor)){delete ENVIADO[clave];config()[clave]=valor;return;}
   // Lo que hay es un envío propio cuya respuesta se perdió: se guarda encima.
   if(q.data&&(!r.error||r.error.code==='23505')&&previos.some(x=>igual(x,q.data.valor)))return guardarPlantilla(codigo,cl,ajustes,Number(q.data.valor.v));}
  if(r.error&&r.error.code!=='23505')throw Error(r.error.message);
  if(r.error||!r.data?.length)throw Error('otra persona cambió este formato mientras lo tenías abierto. Vuelve a abrirlo para no borrar sus cambios.');
  delete ENVIADO[clave];if(typeof CFGEMP==='object'&&CFGEMP)CFGEMP[clave]=valor;
 }
 const orden=v=>Array.isArray(v)?v.map(orden):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,orden(v[k])])):v;
 const igual=(a,b)=>JSON.stringify(orden(a))===JSON.stringify(orden(b));

 /* ---------- Documentos guardados ---------- */
 const es=a=>!!(a&&a.detalle&&typeof a.detalle==='object'&&CATALOGO[a.detalle.formato]);
 const actas=()=>(Array.isArray(ACTAS)?ACTAS:[]).filter(a=>a.activo!==false);
 const lista=()=>Array.isArray(WORKERS)?WORKERS:[];
 const reciente=(a,b)=>String(b.fecha).localeCompare(String(a.fecha))||String(b.created_at||'').localeCompare(String(a.created_at||''));
 const deTrabajador=id=>actas().filter(a=>a.trabajador_id===id&&es(a)).sort(reciente);
 /* Todos los documentos de la relación de trabajo vigente: el botón dice cuántos son y ésos son los que salen. */
 function delExpediente(id){const w=lista().find(x=>x.id===id),ing=w?String(ingresoDe(w)||'').slice(0,10):'';return deTrabajador(id).filter(a=>!valida(ing)||a.fecha>=ing);}
 const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
 function docDe(a){const d=obj(a.detalle);return {clave:d.formato,empresa:obj(d.empresa),campos:obj(d.campos),tablas:obj(d.tablas),marcas:obj(d.marcas),ajustes:d.ajustes};}
 const nombreArchivo=(cl,nombre,fecha)=>[CATALOGO[cl]?.guarda===false?'CARATULA':cl,nombre,fecha].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim();
 function abrirVentana(){const win=window.open('','_blank');if(!win){toast('Permite ventanas emergentes.','err');return null;}win.document.write('<!DOCTYPE html><meta charset="utf-8"><title>Preparando…</title><p style="font-family:Arial;padding:30px;color:#555">Preparando el documento…</p>');return win;}
 function escribir(win,docs,titulo){win.document.open?.();win.document.write(N.paginas(docs,{titulo,logo:logoDe}));win.document.close();}
 async function bajarWord(docs,nombre){
  const blob=await N.word(docs,{logo:logoDe}),u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download=nombre+'.docx';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);
 }
 const nombreDe=a=>a.detalle?.campos?.trabajador||(w=>w?fullName(w):'')(lista().find(x=>x.id===a.trabajador_id));
 function documento(a){if(!es(a))return false;const win=abrirVentana();if(win)escribir(win,[docDe(a)],nombreArchivo(a.detalle.formato,nombreDe(a),a.fecha));return true;}
 function documentoWord(id){const a=actas().find(x=>x.id===id);if(!es(a))return false;bajarWord([docDe(a)],nombreArchivo(a.detalle.formato,nombreDe(a),a.fecha)).catch(x=>toast(x.message,'err'));return true;}

 /* ---------- Estado de la captura ---------- */
 let E=null,turno=0;
 const vivo=t=>t===turno&&!!raiz();
 /* Horario que imprimen las listas de asistencia; se propone sólo a quien trabaja de día y se corrige aquí. */
 const HORARIO={lv:'8:00 a 17:00 h',sab:'9:00 a 13:00 h'};
 const jornadaDia=f=>{const d=valida(f)?dSem(f):-1;return d<0||d===0?'':d===6?E.op.sab:E.op.lv;};
 const jornadaTexto=()=>[E.op.lv?'Lunes a viernes de '+E.op.lv:'',E.op.sab?'sábado de '+E.op.sab:''].filter(Boolean).join('; ');
 const filasFaltas=()=>E.tablas.faltas||(E.tablas.faltas=[]);
 const elegidas=()=>[...new Set(filasFaltas().filter(r=>valida(r.f)).map(r=>r.f))].sort();
 const usaFaltas=()=>CATALOGO[E.clave].panel.includes('faltas')&&!(E.clave==='RH-RES-04'&&E.op.fraccion!=='X');
 const medioTexto=()=>['','otro'].includes(E.op.medio||'')?'':MEDIOS.find(m=>m[0]===E.op.medio)?.[1]||'';
 const esManual=k=>!!E.manual[k];
 /* Lo escrito a mano manda. Se recuerda qué proponía el sistema en ese momento, para avisar si después cambian los datos. */
 const aMano=k=>{E.manual[k]=true;E.manualDe[k]=E.autos[k];};

 /* Qué se pudo revisar: 2 = permisos, vacaciones e incapacidades del IMSS · 1 = sin las del IMSS · 0 = nada.
    El documento sólo afirma que «no hay» algo cuando de verdad se consultó. */
 const nivel=()=>E.leido.vac?(E.leido.imss?2:1):0;
 const plano=t=>mayus(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const NIEGA=/^(NO|NINGUN[OA]?|N\/?A|-+|SIN (AVISO|PERMISO|JUSTIFICANTE|JUSTIFICACION|CAUSA|RESPUESTA|COMPROBANTE|OBSERVACIONES)( JUSTIFICADA)?( (NI|O|Y) (AVISO|PERMISO|JUSTIFICANTE|JUSTIFICACION|COMPROBANTE))*( REGISTRAD[OA]S?)?|NO (AVISO|RESPONDIO|CONTESTO|JUSTIFICO|(PRESENTO|ENTREGO) (NADA|JUSTIFICANTE|COMPROBANTE|AVISO)|(HAY|TIENE) (AVISO|PERMISO|JUSTIFICANTE)))\.?$/;
 /* «No avisó ni pidió permiso», «No respondió en el plazo», «Se negó a firmar»: no son un justificante. Se acepta como negativa
    sólo si TODAS las oraciones niegan y no traen ninguna palabra fuera de esta lista («no se presentó por incapacidad» sí se señala). */
 const NEG={abre:new Set('NO NI SIN NINGUN NINGUNO NINGUNA NADA NADIE'.split(' ')),aux:new Set('SE LE LES LO LA LOS LAS ME NOS HA HAN'.split(' ')),
  verbo:new Set('DIO DA PIDIO SOLICITO AVISA AVISADO PRESENTO PRESENTA PRESENTADO ENTREGO ENTREGA ENTREGADO TRAJO HUBO HAY TIENE TUVO EXISTE COMUNICO COMUNICADO RESPONDIO RESPONDE RESPONDIDO CONTESTO CONTESTA CONTESTADO JUSTIFICO JUSTIFICA LLAMO MANIFESTO DESEA DESEO QUISO ACUDIO ASISTIO COMPARECIO APLICA'.split(' ')),
  cosa:new Set('AVISO PERMISO JUSTIFICANTE JUSTIFICANTES JUSTIFICACION COMPROBANTE COMPROBANTES DOCUMENTO DOCUMENTOS RESPUESTA CAUSA PLAZO COMENTARIOS OBSERVACIONES LLAMADAS TELEFONO MENSAJES CITA JEFE RESIDENTE EMPRESA OBRA TRABAJADOR TRABAJADORA'.split(' ')),
  otra:new Set('EL UN UNA SU SUS DE DEL AL A EN O Y ALGUN ALGUNO ALGUNA PREVIO PREVIA MEDICO MEDICA INMEDIATO REGISTRADO REGISTRADA JUSTIFICADA MANIFESTAR CONTESTAR RESPONDER FIRMAR RECIBIR RECIBIRLO RECIBIRLA AVISAR JUSTIFICAR DECLARAR'.split(' '))};
 /* Quien no avisó, no contestó o no recibió el papel es la empresa o su gente: no es una negativa del trabajador y se revisa.
    En lo que él declaró, «no me avisó» o «nadie contestó» también hablan de la empresa. */
 const AJENA=/\bNO SE LES?\b|\bNADIE (ME|NOS|LES?)\b|\bRECIB\w*( \w+){0,3} (JUSTIFICANTE|COMPROBANTE)S?\b|\b(EL|LA|SU|RESPUESTA DEL|HUBO|HAY) (JEFE|RESIDENTE|EMPRESA|OBRA)\b/;
 const ajena=t=>AJENA.test(t.replace(/\b(?:RESPUESTA DE|(A|DE|CON|EN)) (EL|LA|SU) (JEFE|RESIDENTE|EMPRESA|OBRA)\b/g,(m,p)=>p?' ':m));
 function niega(t,propia=false){
  if(NIEGA.test(t))return true;
  if(ajena(t)||propia&&/\b(ME|NOS|HAN|NADIE)\b/.test(t))return false;
  const l=t.replace(/POR ESCRITO/g,'').split(/[,.;:]+/).map(x=>x.replace(/^\s*(?:(?:EL|LA) )?TRABAJADORA? /,'').trim()).filter(Boolean);
  return l.length>0&&l.every(x=>{const p=x.replace(/^SE (NEGO|REHUSO) A /,'NO ').split(/\s+/);if(!NEG.abre.has(p[0]))return false;
   return p.every((w,i)=>{const antes=p[i-1]||'';
    if(NEG.verbo.has(w)||w==='AVISO'&&antes==='NO'){let j=i-1;while(j>=0&&NEG.aux.has(p[j]))j--;return ['NO','NI'].includes(p[j]);}
    if(/^(FALTAS?|INASISTENCIAS?)$/.test(w))return /\bJUSTIFIC(O|A)\b/.test(x);
    if(NEG.cosa.has(w))return !NEG.cosa.has(antes);
    return NEG.abre.has(w)||NEG.aux.has(w)||NEG.otra.has(w);});});
 }
 const dice=(v,propia=false)=>{const t=String(v??'').trim();return t&&!niega(plano(t),propia)?t:'';};
 const recorta=(t,n=90)=>t.length>n?t.slice(0,n-1).trimEnd()+'…':t;
 /* Motivo por el que una fecha no puede darse por injustificada sin más: permiso, vacaciones o incapacidad registrados, lo que
    alguien capturó en su renglón (también en otro formato) o la respuesta del trabajador a la solicitud de aclaración. */
 function citada(f,n=90){
  // Todos los motivos, no sólo el primero: la decisión de contarla vale únicamente para lo que se vio al tomarla.
  const r=filasFaltas().find(x=>x.f===f)||{},m=obj(r._m),l=E.alertas[f]?[E.alertas[f]]:[];
  for(const k of ['justificante','aviso','observa'])if(m[k]&&dice(r[k]))l.push(`«${recorta(dice(r[k]),n)}»`);
  if(E.respuestas[f])l.push(`una respuesta del trabajador en RH-RES-03: «${recorta(E.respuestas[f],n)}»`);
  if(E.manifiesta[f])l.push(`una manifestación del trabajador en ${E.manifiesta[f].en}: «${recorta(E.manifiesta[f].t,n)}»`);
  return [...new Set(l)].join('; además, ');
 }
 /* Quien revisa puede decidir que lo capturado no justifica la falta. La decisión vale para ese texto: si cambia, se vuelve a
    preguntar. Un permiso, unas vacaciones o una incapacidad registrados no se descartan aquí. */
 const DEBIL=/(certificado pendiente|caso descartado|incapacidad sin fechas)$/,firme=f=>!!E.alertas[f]&&!DEBIL.test(E.alertas[f]);
 const decidida=f=>{const t=citada(f,3000);return !!t&&!firme(f)&&filasFaltas().find(x=>x.f===f)?._n===t;};
 const observada=f=>decidida(f)?'':citada(f);
 /* Una falta con certificado pendiente se propone sólo si alguien ya decidió contarla en otro documento. */
 const propone=f=>!E.alertas[f]||!firme(f)&&String(obj(E.previas[f])._n||'').startsWith(E.alertas[f]);
 /* Solicitud de aclaración que cubre estas fechas, sin respuesta y con el plazo todavía abierto. */
 const abierto=()=>{const i=E.iso,corte=valida(i.efectiva)&&i.efectiva<i.fecha?i.efectiva:i.fecha;return E.res03.find(a=>!a.contesto&&valida(a.limite)&&a.limite>=corte&&a.fs.some(f=>elegidas().includes(f)));};
 const injustificadas=()=>elegidas().filter(f=>!observada(f));

 function completarFila(r,solo=null){
  const m=obj(r._m),alerta=E.alertas[r.f],resp=E.respuestas[r.f]?'Ver respuesta en RH-RES-03':E.manifiesta[r.f]?'Ver manifestación en '+E.manifiesta[r.f].en:'',n=nivel(),pone=(k,v)=>{if(!m[k]&&(!solo||solo.includes(k)))r[k]=v;};
  if(!valida(r.f))return r;
  pone('fecha',corta(r.f));pone('jornada',jornadaDia(r.f));pone('medio',medioTexto());
  pone('aviso',alerta?'Revisar: '+alerta:n?'Sin aviso registrado':'');
  pone('justificante',alerta||resp||(n===2?'Sin justificante registrado':''));
  pone('observa',alerta||resp||(n===2?'Sin aviso ni justificante registrado':n?'Sin permiso ni vacaciones registrados':''));
  return r;
 }
 function ordenar(){const t=filasFaltas();t.sort((a,b)=>(valida(a.f)?a.f:'9999').localeCompare(valida(b.f)?b.f:'9999'));}
 function poner(f){
  E.desmarcadas.delete(f);E.fuera.delete(f);
  if(!filasFaltas().some(r=>r.f===f)){const p=obj(E.previas[f]);filasFaltas().push(completarFila({...p,_m:{...obj(p._m)},f,_c:E.leido.faltas?E.oficial.has(f):!!p._c}));ordenar();}
 }
 /* Lo que se escribió en el renglón se guarda por si la fecha vuelve a entrar. */
 function quitar(f,porPersona=true){
  const r=filasFaltas().find(x=>x.f===f);if(r)E.previas[f]={...r,_m:{...obj(r._m)}};
  E.tablas.faltas=filasFaltas().filter(x=>x.f!==f);(porPersona?E.desmarcadas:E.fuera).add(f);
 }
 /* Faltas del período de treinta días: entran las del calendario, salvo las que alguien desmarcó o las que tienen amparo. */
 function enVentana(){
  const {desde,hasta}=E.iso;
  for(const f of elegidas())if(f<desde||f>hasta)quitar(f,false);
  for(const f of E.calendario)if(f>=desde&&f<=hasta&&(E.fuera.has(f)||(E.oficial.has(f)||E.previas[f])&&propone(f)&&!E.desmarcadas.has(f)))poner(f);
 }
 function enCalendario(f){if(!E.calendario.includes(f))E.calendario=[...E.calendario,f].sort();E.alertas[f]=amparo(f,E.amparos);}

 /* Textos propuestos con lo que está registrado. Cualquier dato escrito a mano se respeta. */
 function automaticos(){
  const w=E.w,c={},i=E.iso,fs=elegidas(),n=fs.length,inj=injustificadas(),obra=E.obra||{},p=E.pers,niv=nivel();
  const lugar=typeof cartaCfg==='function'?cartaCfg(E.empresa?.codigo).lugar||'':'',centro=mayus(obra.nombre),con=inj.length<n||E.clave==='RH-RES-04'&&!!abierto();
  c.trabajador=w?mayus(fullName(w)):'';c.numero=w?String(w.no_trab??''):'';
  c.puesto=w?[mayus(typeof puestoNombre==='function'?puestoNombre(w):w.puesto),mayus(w.area)].filter(Boolean).join(' / '):'';
  c.centro=centro+(obra.ubicacion&&mayus(obra.ubicacion)!==centro?' · '+mayus(obra.ubicacion):'');
  c.ingreso=w?corta(String(ingresoDe(w)||'').slice(0,10)):'';c.jornada=jornadaTexto();
  c.fecha=corta(i.fecha);c.fechahora=valida(i.fecha)?larga(i.fecha)+(i.hora?', '+i.hora+' horas':''):'';
  // Con la ubicación del centro no se antepone la ciudad de las oficinas: puede ser otra.
  c.lugar=c.centro!==centro?c.centro:[lugar,centro].filter(Boolean).join(' · ');c.lugarfecha=lugar&&valida(i.fecha)?`${lugar}, ${larga(i.fecha)}`:'';
  c.desde=corta(i.desde);c.hasta=corta(i.hasta);c.periodo=c.desde&&c.hasta?`Del ${c.desde} al ${c.hasta}`:'';
  for(const k of ['jefe','rh','reviso','testigo1','testigo2','entrego','representante'])c[k]=mayus(p[k]);
  c.representante_cargo=[c.representante,mayus(p.cargo)].filter(Boolean).join(', ');
  c.intervienen=[c.jefe&&c.jefe+' (jefe inmediato)',c.rh&&c.rh+' (Recursos Humanos)',c.testigo1&&c.testigo1+' (testigo)',c.testigo2&&c.testigo2+' (testigo)'].filter(Boolean).join('; ');
  c.total=inj.length?`${inj.length} ${inj.length===1?'falta':'faltas'}: ${unir(inj.map(corta))}.`:'';
  c.anexos=n&&medioTexto()?`${medioTexto()} de ${n===1?'la fecha señalada':'las fechas señaladas'}.`:'';
  // Un nombre o un centro corregido en la hoja es el que se usa en los hechos.
  const quien=`El trabajador ${esManual('trabajador')&&String(E.campos.trabajador||'').trim()||c.trabajador||'____________________'}`,donde=`en el centro de trabajo ${esManual('centro')&&String(E.campos.centro||'').trim()||centro||'____________________'}`,esas=n===1?'esa fecha':'esas fechas';
  if(E.clave==='RH-RES-02'){
   const dia=f=>`${larga(f,true)}${jornadaDia(f)?`, jornada de ${jornadaDia(f)}`:''}`;
   c.hechos=!n?'':(n===1?`${quien} no se presentó a laborar ${donde} el ${dia(fs[0])}.`:`${quien} no se presentó a laborar ${donde} en las fechas siguientes: ${fs.map((f,k)=>`${k+1}) ${dia(f)}`).join('; ')}.`)
    +(medioTexto()?` La inasistencia se detectó en la revisión de: ${medioTexto().toLowerCase()}${mayus(p.constato)?`, y la constató ${mayus(p.constato)}`:''}.`:mayus(p.constato)?` La inasistencia la constató ${mayus(p.constato)}.`:'')
    +(con||!niv?'':` A la fecha de esta acta no hay ${niv===2?'permiso, vacaciones ni incapacidad registrados':'permiso ni vacaciones registrados'} que amparen ${esas}.`);
  }
  if(E.clave==='RH-RES-04'){
   c.fraccion=E.op.fraccion;c.efectiva=corta(i.efectiva);const X=E.op.fraccion==='X';
   c.hechos=X?(n?`Durante el período de treinta días comprendido del ${c.desde} al ${c.hasta}, el trabajador faltó a sus labores ${donde} en ${n} ${n===1?'ocasión':'ocasiones'}: ${unir(fs.map(f=>larga(f,true)))}${con||!niv?'.':niv===2?', sin permiso del patrón y sin causa justificada acreditada.':', sin permiso del patrón registrado.'}`:''):E.op.observacion||'';
   const r3=E.res03.find(a=>fs.every(f=>a.fs.includes(f)));
   c.sinpermiso=X&&n&&!con&&niv?`Se revisaron ${E.leido.faltas&&fs.every(f=>E.oficial.has(f))?'el calendario de asistencia, ':''}los permisos${niv===2?', las vacaciones y las incapacidades registrados':' y las vacaciones registrados'} en la plataforma y no se encontró ninguno que ampare las fechas señaladas.${r3?` Obra en el expediente la solicitud de aclaración de inasistencias (RH-RES-03) de fecha ${larga(r3.fecha)}.`:''}`:'';
  }
  if(E.clave==='RH-RES-03'){c.limite=corta(i.limite);c.hora_limite=i.hora_limite||'';c.lugar_limite=E.op.lugar_limite||'';c.domicilio=E.op.domicilio||'';}
  if(E.clave==='RH-RES-05'){
   // La base y el ingreso son los que usó el cálculo: si la ficha cambió después, los importes no saldrían de ella.
   const sd=Number(E.fin?.sd)>0?E.fin.sd:w?.sd;c.terminacion=corta(i.terminacion);c.salario=Number(sd)>0?money(sd):'';if(valida(E.fin?.alta))c.ingreso=corta(E.fin.alta);
   c.nomina='';c.forma_pago=[String(E.op.forma_pago||'').trim(),corta(i.pago)].filter(Boolean).join(', ');Object.assign(c,totales());}
  if(E.clave==='RH-RES-06')c.separacion=corta(i.separacion);
  if(E.clave==='RH-ACTA'){c.tipo_acta=TITULO_ACTA[E.op.tipo_acta]||E.op.tipo_acta;c.motivo=mayus(E.op.motivo);c.hechos=E.op.relato||'';c.sancion=mayus(E.op.sancion);}
  return c;
 }
 const ingresoDe=w=>typeof iniAntig==='function'?iniAntig(w):(w.fecha_reingreso||w.fecha_alta);
 function totales(){
  const f=E.tablas.finiquito||[],per=f.map(r=>numero(r.per)),ded=f.map(r=>numero(r.ded));
  if(!per.some(x=>x!==null)&&!ded.some(x=>x!==null))return {total_per:'',total_ded:'',neto:''};
  const s=l=>centavos(l.reduce((a,b)=>a+(b||0),0)),p=s(per),d=s(ded);return {total_per:money(p),total_ded:money(d),neto:money(Math.max(0,centavos(p-d)))};
 }
 function recalcular(){
  if(E.plantilla)return;
  const c=E.autos=automaticos();
  for(const [k,v] of Object.entries(c))if(!esManual(k))E.campos[k]=v;
  // El medio de control queda marcado como anexo; se puede desmarcar en la hoja.
  const caja={'RH-RES-01':{lista:'ca.lista',biometrico:'ca.biometrico',bitacora:'ca.bitacora',mensajes:'ca.mensajes'},'RH-RES-02':{lista:'ca.lista',biometrico:'ca.biometrico',bitacora:'ca.lista',mensajes:'ca.comunica'}}[E.clave];
  if(caja){for(const id of new Set(Object.values(caja)))if(!E.manual['m:'+id])E.marcas[id]=!!elegidas().length&&caja[E.op.medio]===id;}
 }
 const seGuarda=()=>CATALOGO[E.clave].guarda!==false&&escribe();
 const ajustes=()=>N.mezclar(E.plantilla?{}:E.base,E.aj);
 const doc=()=>({clave:E.clave,empresa:E.empresa,campos:E.campos,tablas:E.tablas,marcas:E.marcas,ajustes:ajustes(),muestra:E.plantilla});

 /* ---------- Lecturas ---------- */
 async function leerFaltas(id){
  const hoy=ahora().fecha;
  const {data,error}=await sb.from('incidencias_empleados').select('fecha_aplicacion,id_incidencia').eq('empleado_id',id).eq('clase','AUSENCIA').in('id_incidencia',FALTAS).eq('estado','APLICADO').gte('fecha_aplicacion',mas(hoy,-400)).order('fecha_aplicacion',{ascending:true}).limit(500);
  if(error)throw Error(error.message);return [...new Set((data||[]).map(r=>String(r.fecha_aplicacion).slice(0,10)).filter(valida))];
 }
 /* Días cubiertos por permiso, vacaciones o incapacidad. Se leen de la base en ese momento y se dice qué se pudo revisar: las
    incapacidades del IMSS sólo las ve quien tiene permiso de salud, y sin él la consulta regresa vacía, no con error. */
 async function leerAmparos(id){
  const l=[],leido={vac:false,imss:false,permiso:true},dia=v=>String(v||'').slice(0,10),pide=async q=>{try{return await q();}catch(x){return {error:x};}};
  const [v,s,q]=await Promise.all([pide(()=>sb.from('vacaciones').select('fecha_inicio,fecha_fin,tipo,activo').eq('trabajador_id',id).limit(1000)),
   pide(async()=>{const p=typeof ctrlPermisoSalud==='function'?await ctrlPermisoSalud():{salud:false,error:'sin consulta'};if(!p.salud){leido.permiso=!!p.error;return {error:p};}
    return sb.from('control_casos_imss').select('certificado_desde,certificado_hasta,fecha_evento,estado').eq('trabajador_id',id).is('eliminado_en',null).limit(1000);}),
   pide(()=>sb.from('control_incidentes_laborales').select('tipo,fecha_hora,incapacidad_desde,incapacidad_hasta,dias_incapacidad,estado').eq('trabajador_id',id).limit(1000))]);
  if(!v.error&&Array.isArray(v.data)){leido.vac=true;for(const x of v.data)if(x.activo!==false&&valida(dia(x.fecha_inicio))){const t=String(x.tipo||'ausencia').toLowerCase();
   l.push([dia(x.fecha_inicio),dia(x.fecha_fin||x.fecha_inicio),t+(/^vacaciones/.test(t)?' registradas':/^(incapacidad|ausencia)/.test(t)?' registrada':' registrado')]);}}
  if(!s.error&&Array.isArray(s.data)){leido.imss=true;for(const x of s.data){const ev=dia(x.fecha_evento);
   if(valida(dia(x.certificado_desde)))l.push([dia(x.certificado_desde),dia(x.certificado_hasta||x.certificado_desde),x.estado==='DESCARTADO'?'una incapacidad del IMSS de un caso descartado':'incapacidad del IMSS registrada']);
   // Un caso abierto sin certificado no ampara todavía, pero tampoco se puede decir que no hay nada.
   else if(valida(ev)&&!['CERRADO','DESCARTADO'].includes(x.estado))l.push([ev,'9999-12-31',`un caso del IMSS del ${corta(ev)} con certificado pendiente`]);}}
  // Los incidentes de la obra guardan sus propias incapacidades. Si no se pudieron leer, el documento no afirma que no las haya.
  if(!q.error&&Array.isArray(q.data)){for(const x of q.data){if(x.estado==='CANCELADO')continue;const d=dia(x.incapacidad_desde),n=Number(x.dias_incapacidad)||0;if(valida(d))l.push([d,valida(dia(x.incapacidad_hasta))?dia(x.incapacidad_hasta):n>1?mas(d,n-1):d,'incapacidad registrada en Incidentes']);
   // La pantalla de Incidentes deja guardar los días sin «Desde / Hasta»: se señala a partir del día del incidente.
   else if(x.fecha_hora&&(n>0||x.tipo==='INCAPACIDAD')){const h=new Date(Date.parse(x.fecha_hora)-6*36e5).toISOString().slice(0,10);l.push([h,mas(h,Math.max(n,1)-1),`un incidente del ${corta(h)} con incapacidad sin fechas`]);}}}
  else leido.imss=false;
  // Lo firme se revisa antes que lo pendiente.
  l.sort((a,b)=>DEBIL.test(a[2])-DEBIL.test(b[2]));
  return {lista:l,leido};
 }
 const amparo=(f,l)=>l.find(([a,b])=>f>=a&&f<=b)?.[2]||'';
 /* Lo que ya consta en otros documentos de esta relación de trabajo: solicitudes de aclaración (fechas, plazo y respuesta), lo que
    el trabajador manifestó en un acta y las observaciones de Recursos Humanos. */
 function aclaraciones(previos,todas=[]){
  const l=previos.filter(a=>a.detalle.formato==='RH-RES-03').map(a=>({fecha:a.fecha,fs:(Array.isArray(obj(a.detalle.tablas).faltas)?a.detalle.tablas.faltas:[]).map(r=>r?.f).filter(valida),dijo:dice(obj(a.detalle.campos).respuesta,true),contesto:!!String(obj(a.detalle.campos).respuesta||'').trim(),limite:String(obj(a.detalle.iso).limite||'')})),r={},mt={},notas=[];
  for(const a of [...l].reverse())if(a.dijo)for(const f of a.fs)r[f]=a.dijo;
  // Actas por falta levantadas con el formato anterior (105-acta-faltas.js).
  for(const a of [...todas].reverse()){const d=obj(a.detalle),f=obj(d.falta).fecha,t=d.formato==='FALTAS_INJUSTIFICADAS'?dice(d.manifestacion,true):'';if(t&&valida(f))mt[f]={t,en:'el acta del '+corta(a.fecha)};}
  for(const a of [...previos].reverse()){const c=obj(a.detalle.campos),fs=(Array.isArray(obj(a.detalle.tablas).faltas)?a.detalle.tablas.faltas:[]).map(x=>x?.f).filter(valida);
   if(a.detalle.formato==='RH-RES-02'){const t=dice(c.manifiesta_trabajador,true);if(t)for(const f of fs)mt[f]={t,en:'RH-RES-02'};}
   if(a.detalle.formato==='RH-RES-01'){const t=dice(c.observaciones);if(t)notas.push({t,fs});}}
  return {res03:l,respuestas:r,manifiesta:mt,notas};
 }
 /* Finiquito: primero el papel guardado de esa baja; si no hay, el mismo cálculo del papel, sin guardarlo. */
 async function leerFiniquito(w,fecha){
  const {data,error}=await sb.from('prestaciones_papeles_vigentes').select('entradas,resultado,revision,fecha_baja').eq('obra_id',w.obra_id).eq('trabajador_id',w.id).eq('fecha_baja',fecha).neq('origen','HISTORICO').order('revision',{ascending:false}).limit(1).maybeSingle();
  if(error)throw Error(error.message);
  const P=window.PLATINUM_PRESTACIONES_FUENTES;
  if(data){
   const r=armarFiniquito(data.entradas||{},data.resultado||{},`Tomado del papel de prestaciones guardado (revisión ${data.revision}).`,true);
   // Con la baja ya registrada manda lo que se aplicó; antes, el papel puede no traer el aguinaldo que se pagó o reservó después.
   if(P&&!(w.estatus==='BAJA'&&String(w.fecha_baja||'').slice(0,10)===fecha)){
    let hoy=null;try{hoy=await P.cargar(w,fecha,{actualizar:true});}catch(y){r.pendiente='No se pudo revisar si ya se pagó aguinaldo después de guardar el papel: '+y.message;}
    if(hoy){const pagado=Number(hoy.aguinaldo_acreditado)||0,antes=Number(data.resultado?.aguinaldo_acreditado??data.entradas?.aguinaldo_acreditado)||0;
     if(Math.abs(pagado-antes)>=0.01)r.pendiente=`El papel guardado toma $${money(antes)} de aguinaldo ya pagado y hoy constan $${money(pagado)}. Guarda una revisión nueva del papel antes de usar este recibo.`;
     else try{P.decision?.(hoy);}catch(y){r.pendiente=y.message;}}
   }
   return r;
  }
  if(typeof ppfEntradas!=='function'||typeof ppfModelo!=='function'||!P)throw Error('No hay papel de prestaciones para esa fecha.');
  const fuente=await P.cargar(w,fecha),x=ppfEntradas(w,fecha),r=armarFiniquito(x,ppfModelo(x),'Calculado ahora con el papel de prestaciones; aún no hay un papel guardado para esta baja.',false);
  // La baja se detiene con estos pendientes (aguinaldo reservado, exención por verificar): el recibo también lo dice.
  try{P.decision?.(fuente);}catch(y){r.pendiente=y.message;}
  return r;
 }
 function armarFiniquito(x,r,origen,guardado){
  const d=n=>{const v=Number(n);return Number.isFinite(v)?String(Math.round(v*100)/100):'';},m=n=>Number(n)>0?money(centavos(n)):'';
  const acr=Number(r.aguinaldo_acreditado)||0,dv=Number(x.tabla_vacaciones)*Number(x.dias_vacaciones)/365;
  const filas=[{k:'salarios',concepto:'Salarios devengados pendientes',base:Number(x.dias_pendientes)>0?d(x.dias_pendientes)+' días':'',per:m(r.salarios)},
   {k:'aguinaldo',concepto:'Aguinaldo proporcional',base:`${d(x.dias_aguinaldo)} días${acr>0?`; ya pagado $${money(acr)}`:''}`,per:m(r.aguinaldo)},
   {k:'vacaciones',concepto:'Vacaciones devengadas no disfrutadas',base:Number.isFinite(dv)?d(dv)+' días':'',per:m(r.vacaciones)},
   {k:'prima',concepto:'Prima vacacional',base:'25%',per:m(r.prima)},{k:'antiguedad',concepto:'Prima de antigüedad (si procede)'},{k:'otras',concepto:'Otras prestaciones devengadas'},
   Number(r.d001)>0?{k:'isr',concepto:'Otros conceptos: ISR retenido',ded:m(r.d001)}:{k:'otros',concepto:'Otros conceptos (especificar)'}];
  if(Number(r.credito)>0)filas.push({k:'credito',concepto:'Otros conceptos: retención de crédito'+(x.numero_credito?' '+x.numero_credito:''),ded:m(r.credito)});
  return {filas,origen,guardado,pago:guardado&&valida(x.fecha_pago)?x.fecha_pago:'',sd:Number(x.sd)>0?Number(x.sd):null,alta:valida(x.fecha_alta)?x.fecha_alta:'',nota:String(x.aviso_antiguedad||''),pendiente:''};
 }
 /* LFT 162, fracción III: se debe al separar aunque el despido sea justificado. Se sugiere; no se suma sola. El salario se topa al
    doble del mínimo (485 y 486); sin mínimo validado para ese año no se propone. Usa el salario y el ingreso del cálculo. */
 function primaAntiguedad(){
  // Primero el cálculo; si no lo hay, lo que imprime el documento, y al final la ficha.
  const w=E?.w,fecha=E?.iso.terminacion,sd=Number(E?.fin?.sd)||numero(E?.campos.salario)||Number(w?.sd),alta=String(E?.fin?.alta||soloFecha(E?.campos.ingreso)||(w?ingresoDe(w):'')||'').slice(0,10);
  try{if(!w||!valida(fecha)||!valida(alta)||typeof prAntiguedadLegal!=='function'||!(sd>0))return null;
   const sm=window.PLATINUM_JORNADA.smVigente(fecha).general,a=prAntiguedadLegal(alta,fecha),base=Math.max(sm,Math.min(sd,2*sm));
   return {importe:centavos(12*base*a.anios),dias:Math.round(12*a.anios*100)/100,noProcede:/RENUNCIA/.test(E.motivo)&&a.completos<15};}catch(x){return null;}
 }

 /* ---------- Abrir ---------- */
 const PH={trabajador:'Nombre del trabajador',numero:'Número',puesto:'Puesto / área',centro:'Centro de trabajo',ingreso:'Fecha de ingreso',domicilio:'Domicilio de la ficha',salario:'Salario diario'};
 /* Mientras hay un botón del ratón o un dedo abajo no se repinta: el clic caería en otro lugar. */
 let PULSO=false,PENDIENTE=false,TAB=false;
 document.addEventListener('keydown',ev=>{TAB=ev.key==='Tab';},true);document.addEventListener('pointerdown',()=>{TAB=false;},true);
 const pinta=()=>{if(!E)return;
  // Si los renglones de las faltas se recorren, el cursor sigue a la fecha en la que se hizo clic.
  const a=document.activeElement,d=a?.dataset||{},f=d.tabla==='faltas'&&a!==TOCADO?soloFecha(g(`#frh-hoja [data-tabla=faltas][data-i="${d.i}"][data-c=fecha]`)?.textContent):'',p=f?cursor(a):null;
  pintarHoja();
  if(f&&filasFaltas()[d.i]?.f!==f){const i=filasFaltas().findIndex(r=>r.f===f),el=i<0?null:g(`#frh-hoja [data-tabla=faltas][data-i="${i}"][data-c="${d.c}"]`);if(el){el.focus();if(p)cursor(el,p);}else document.activeElement?.blur?.();}
  sincronizarPanel();};
 /* PINTANDO: se está rehaciendo la hoja; al quitar el campo activo el navegador avisa que se salió de él y no hay que atenderlo.
    TOCADO: campo en el que ya se tecleó desde que se entró; sólo a ése no se le cambia el texto. */
 let PINTANDO=false,TOCADO=null,ULTIMO=null;
 /* Al salir de un campo se pinta después de que el cursor llegó al siguiente: si no, lo que se teclea ahí se pierde. */
 const despues=()=>{if(PULSO)PENDIENTE=true;else setTimeout(()=>{if(E&&raiz())pinta();},0);};
 function soltar(){PULSO=false;if(PENDIENTE){PENDIENTE=false;setTimeout(()=>{if(E&&raiz())pinta();},0);}}
 document.addEventListener('pointerup',soltar,true);document.addEventListener('pointercancel',soltar,true);
 function montar(clase='xl'){
  if(raiz())return;
  const html='<div id="frh-raiz" class="frh"></div>',hay=!!document.querySelector('#modals .overlay');
  estilos();(hay?modal2:modal)(html,clase+' frh-modal');E_ANIDADO=hay;
  raiz().addEventListener('click',alClic);raiz().addEventListener('input',alEscribir);raiz().addEventListener('change',alCambiar);raiz().addEventListener('keydown',alTeclear);raiz().addEventListener('paste',alPegar);raiz().addEventListener('focusout',alSalir);raiz().addEventListener('focusin',alEntrar);
  raiz().addEventListener('pointerdown',()=>{PULSO=true;},true);
 }
 let E_ANIDADO=false,SEL={wid:null,clave:null,q:''};
 function cerrar(){if(E_ANIDADO)closeModal2();else closeModal();}
 /* Mientras se guarda no se cambia de documento ni se cierra: lo impreso y el aviso deben ser del que se guardó. */
 let GUARDANDO=0,GUARDA=null;
 function ocupado(){if(!GUARDANDO||Date.now()-GUARDANDO>20000)return false;toast('Espera a que termine de guardar.');return true;}
 /* Lo llama closeModal/closeModal2: no se pierde lo escrito por tocar fuera de la ventana. */
 function antesCerrar(contenedor=null){
  if(!raiz()||(contenedor&&!contenedor.contains(raiz())))return true;
  if(ocupado())return false;
  // Con Escape el campo del panel todavía no avisa su cambio: se suelta para no perderlo sin preguntar.
  const a=document.activeElement;if(E&&a&&raiz().contains(a)&&/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName))a.blur?.();
  if(E?.sucio&&!confirm('Hay cambios sin guardar en el formato. ¿Cerrar y descartarlos?'))return false;
  E=null;turno++;SEL.opciones={};return true;
 }
 /* El padrón se abre con una carga ligera, sin permisos, descuentos ni actas: antes de llenar un documento se completa. */
 const incompleto=()=>!!OBRA&&(typeof NAV_STEP==='undefined'||NAV_STEP==='trabajadores')&&typeof OBRA_CARGA_COMPLETA!=='undefined'&&!(OBRA_CARGA_COMPLETA&&(typeof OBRA_DATOS_ID==='undefined'||OBRA_DATOS_ID===OBRA?.id))&&typeof conCentroCompleto==='function';
 /* abrir(trabajador, formato, opciones): sin trabajador pide elegirlo; sin formato muestra la lista.
    opciones: {fecha_baja, observacion, todas, otraCausa, ficha} para los flujos de baja. */
 async function abrir(wid=null,cl=null,opciones={}){
  if(ocupado())return;
  if(incompleto()&&!opciones.completo){toast('Leyendo permisos, descuentos y actas del centro para llenar el documento…');return conCentroCompleto(()=>abrir(wid,cl,{...opciones,completo:true}));}
  const w=wid?lista().find(x=>x.id===wid)||null:null,foto=w?{...w,...obj(opciones.ficha)}:null;
  montar();SEL={wid:w?.id||null,clave:CATALOGO[cl]?cl:null,q:'',opciones};
  if(foto&&SEL.clave)return editar(foto,SEL.clave,opciones);
  E=null;pintarLista();
 }
 const nuevoEstado=x=>({campos:{},tablas:{},marcas:{},manual:{},manualDe:{},autos:{},alertas:{},previas:{},respuestas:{},manifiesta:{},notas:[],res03:[],actas:[],motivo:'',separaDe:'',testigos:null,amparos:[],leido:{vac:false,imss:false,faltas:false,permiso:true},deducido:new Set(),desmarcadas:new Set(),fuera:new Set(),oficial:new Set(),calendario:[],
  aviso:'',ing:'',personalizar:false,plantilla:false,sucio:false,guardado:null,fin:null,base:{},aj:{},op:{},pers:{},iso:{},...x});
 const preparando=t=>{raiz().innerHTML=cabeza(t)+'<div class="m-body"><p class="frh-esp">Preparando el formato con los datos del trabajador…</p></div>';};
 /* Testigos configurados, con su ficha de hoy: quien ya no está activo no se propone y un nombre corregido se actualiza. */
 async function leerTestigos(){
  const T=typeof actaTestigosCfg==='function'?actaTestigosCfg():null;if(!T)return null;
  try{const {data,error}=await sb.from('trabajadores').select('id,nombres,primer_apellido,segundo_apellido,estatus,eliminado').in('id',[T.fijo,...T.opciones].map(o=>o.id));if(error||!Array.isArray(data))return {...T,bajas:[]};
   const f=new Map(data.map(w=>[String(w.id),w])),pasa=o=>{const w=f.get(o.id);return w?w.estatus==='ACTIVO'&&!w.eliminado?{...o,nombre:mayus(fullName(w))}:null:o;};
   return {fijo:pasa(T.fijo),opciones:T.opciones.map(pasa).filter(Boolean),bajas:data.filter(w=>w.estatus!=='ACTIVO'||w.eliminado).map(w=>mayus(fullName(w)))};
  }catch(x){return {...T,bajas:[]};}
 }
 async function lecturas(id,def){
  const conFaltas=def.panel.includes('faltas');let aviso='';
  const [pl,r,f,m,pr,testigos]=await Promise.all([leerPlantillas(),id?sb.from('trabajadores').select('*').eq('id',id).maybeSingle().then(x=>x,()=>null):null,
   id&&conFaltas?leerFaltas(id).catch(x=>{aviso='No se pudo leer el calendario de faltas ('+textoError(x)+'). Agrega las fechas a mano.';return null;}):[],
   id&&conFaltas?leerAmparos(id):{lista:[],leido:{vac:false,imss:false,permiso:true}},
   // Sus documentos en cualquier centro: tras un traslado, lo que contestó en el anterior sigue contando.
   id?sb.from('actas').select('*').eq('trabajador_id',id).limit(1000).then(x=>!x.error&&Array.isArray(x.data)?x.data:null,()=>null):[],
   def.panel.includes('testigos')?leerTestigos():null]);
  if(!pr)aviso+=(aviso?' ':'')+'No se pudieron leer los documentos de esta persona en otros centros: confírmalos antes de imprimir.';
  if(!pl)aviso+=(aviso?' ':'')+'No se pudo leer el formato personalizado de la empresa: revisa que los textos sean los suyos.';
  const suyas=[...new Map([...actas().filter(a=>a.trabajador_id===id),...(pr||[])].map(a=>[a.id,a])).values()].filter(a=>a.activo!==false).sort(reciente);
  return {ficha:r?.data||null,faltas:f||[],amparos:m.lista,leido:{...m.leido,faltas:!!f},aviso,actas:id?suyas:[],testigos};
 }
 async function editar(w,cl,op={}){
  const t=++turno,def=CATALOGO[cl],a=ahora(),codigo=w&&typeof empresaDeTrabajador==='function'?empresaDeTrabajador(w):(typeof EMPRESA_ACTIVA==='string'?EMPRESA_ACTIVA:'PLATINUM'),conFaltas=def.panel.includes('faltas');
  E=null;preparando(def.corto);
  const L=await lecturas(w&&def.panel.length?w.id:null,def);if(!vivo(t))return;
  // La ficha completa trae domicilio y área; lo que manda el flujo de baja (fecha, motivo) prevalece.
  const ficha=L.ficha?{...L.ficha,...obj(op.ficha)}:w,ing=ficha?String(ingresoDe(ficha)||'').slice(0,10):'',deAhora=x=>!valida(ing)||String(x)>=ing;
  // Un reingreso conserva el expediente: las faltas y los documentos de la relación anterior no cuentan en ésta.
  const calendario=L.faltas.filter(deAhora),todos=L.actas.filter(es),previos=todos.filter(x=>deAhora(x.fecha));
  // Aunque no se venga del botón de la baja, la causa que se capturó ahí se toma en cuenta.
  if(!op.observacion&&!op.ficha&&ficha?.estatus==='BAJA'&&/DESPIDO|ABANDONO/.test(plano(ficha.motivo_baja)))op={...op,otraCausa:op.otraCausa||/DESPIDO/.test(plano(ficha.motivo_baja)),observacion:typeof bajaCausa==='function'?bajaCausa(ficha):''};
  const obra=(Array.isArray(OBRAS)?OBRAS:[]).find(o=>o.id===ficha?.obra_id)||OBRA||{},ult=todos[0]?.detalle||{},mio=actas().filter(x=>es(x)&&x.creado_por===USER?.email).sort(reciente)[0]?.detalle||{};
  const T=L.testigos,up=obj(ult.pers),emp=empresa(codigo,ficha);
  const base=plantilla(codigo,cl),fijo=N.limpiar(base).v,dia=v=>String(v||'').slice(0,10);
  // Fecha de separación: la baja registrada; si no hay, la del aviso de rescisión ya guardado y después la del borrador.
  const registrada=ficha?.estatus==='BAJA'&&valida(dia(ficha.fecha_baja))?dia(ficha.fecha_baja):'',borrador=valida(dia(op.fecha_baja))?dia(op.fecha_baja):'';
  const avisoR=cl==='RH-RES-04'?'':dia(obj(previos.find(x=>x.detalle.formato==='RH-RES-04')?.detalle.iso).efectiva),enBaja=registrada||borrador,separa=registrada||(valida(avisoR)?avisoR:'')||borrador||a.fecha;
  const deDia=['','DIURNO'].includes(mayus(ficha?.turno)),uo=obj(ult.op);
  E=nuevoEstado({clave:cl,w:ficha,obra,empresa:emp,base,revision:revisionDe(codigo,cl),amparos:L.amparos.filter(x=>x[1]!=='9999-12-31'||deAhora(x[0])),leido:L.leido,aviso:L.aviso,calendario,oficial:new Set(calendario),ing,...aclaraciones(previos,L.actas.filter(x=>deAhora(x.fecha))),actas:L.actas,testigos:T,
   // Un reingresado conserva en su ficha el motivo de la baja anterior: sólo cuenta si describe esta separación.
   motivo:ficha?.estatus==='BAJA'||obj(op.ficha).motivo_baja?plano(ficha?.motivo_baja):'',separaDe:!registrada&&valida(avisoR)?avisoR:'',
   op:{medio:uo.medio??obj(mio.op).medio??'',lv:uo.lv??(deDia?HORARIO.lv:''),sab:uo.sab??(deDia?HORARIO.sab:''),fraccion:'X',tipo_acta:'ACTA ADMINISTRATIVA',motivo:'',relato:'',sancion:'',observacion:String(op.observacion||''),domicilio:mayus([ficha?.direccion,ficha?.cp?'C.P. '+ficha.cp:''].filter(Boolean).join(', ')),lugar_limite:mayus(obra.ubicacion||obra.nombre),forma_pago:ficha?.forma_pago||''},
   pers:{jefe:up.jefe||'',rh:up.rh||obj(mio.pers).rh||'',reviso:up.reviso||'',testigo1:up.testigo1||T?.fijo?.nombre||'',testigo2:up.testigo2||'',entrego:up.entrego||'',constato:'',representante:emp.representante,cargo:emp.cargo},
   iso:{fecha:a.fecha,hora:a.hora,limite:habiles(a.fecha,3),hora_limite:'17:00',efectiva:separa,terminacion:separa,separacion:separa,pago:'',desde:'',hasta:''}});
  if(conFaltas){
   // Una fecha que se corrigió en la hoja no vuelve a entrar sola: contaría dos veces la misma falta.
   // Manda lo último que se corrigió, aunque sea en un documento de fecha anterior.
   const alCambio=[...previos].reverse().sort((x,y)=>String(x.updated_at||'').localeCompare(String(y.updated_at||''))),cambiadas=new Set();for(const p of alCambio){const l=Array.isArray(obj(p.detalle.tablas).faltas)?p.detalle.tablas.faltas:[];for(const r of l)if(valida(r?._o)&&r._o!==r.f)cambiadas.add(r._o);for(const r of l)cambiadas.delete(r?.f);}
   // Renglones ya capturados en otro formato de este trabajador: se aprovecha lo que se escribió para cada fecha.
   for(const p of alCambio)for(const r of Array.isArray(obj(p.detalle.tablas).faltas)?p.detalle.tablas.faltas:[])if(valida(r?.f)&&deAhora(r.f)){
     // Una falta que salió del calendario y ya no está ahí se anuló: no se vuelve a proponer.
     if(r._c&&E.leido.faltas&&!E.oficial.has(r.f))continue;
     // Celda por celda: un documento posterior no borra el justificante que se escribió en otro.
     const q=obj(E.previas[r.f]),m={...r,_m:{...obj(r._m)}};for(const k of Object.keys(obj(q._m)))if(q._m[k]&&(!m._m[k]||dice(q[k])&&!dice(r[k]))){m[k]=q[k];m._m[k]=true;}if(String(q._k||'')>String(m._k||'')){m._n=q._n;m._k=q._k;}
     E.previas[r.f]=m;if(!E.calendario.includes(r.f))E.calendario=[...E.calendario,r.f].sort();}
   for(const f of E.calendario)E.alertas[f]=amparo(f,E.amparos);
   // Los treinta días terminan en la última falta, si es reciente; una falta vieja no se propone sola.
   const tope=enBaja||a.fecha,ultima=E.calendario.filter(f=>f<=tope).pop();
   // Pedida desde el calendario: el acta se levanta por esa fecha.
   const pedida=cl==='RH-RES-02'&&valida(op.falta)&&E.calendario.includes(op.falta)?op.falta:'';
   ventana(pedida||(ultima&&entre(ultima,tope)<=30?ultima:tope));
   const dentro=E.calendario.filter(f=>f>=E.iso.desde&&f<=E.iso.hasta&&propone(f)&&!cambiadas.has(f)),sinActa=dentro.filter(f=>!conActa(f));for(const f of cambiadas)E.desmarcadas.add(f);
   // El acta parte de la falta más reciente que aún no tiene acta (una fecha específica); los demás formatos concentran el período.
   (pedida?[pedida]:cl==='RH-RES-02'&&!op.todas?(sinActa.length?sinActa:dentro).slice(-1):dentro).forEach(poner);
   // Un despido por otra causa no se presenta como inasistencias si las faltas no alcanzan la causal.
   if(cl==='RH-RES-04'&&op.otraCausa&&injustificadas().length<4)E.op.fraccion='';
  }
  recalcular();
  // Datos fijos del formato de la empresa: entran como valor inicial y lo que se capture después manda.
  for(const [k,v] of Object.entries(fijo)){if(AUTOMATICOS.has(k))continue;const o=dueno(k);
   if(o)E.op[o]=v;else if(k in E.pers)E.pers[k]=v;else if(k==='hora_limite'&&/^\d\d:\d\d$/.test(v))E.iso[k]=v;else{E.campos[k]=v;aMano(k);}}
  if(cl==='RH-RES-07')marcarControl(previos);
  recalcular();pintarEditor();
  if(cl==='RH-RES-05')await cargarFiniquito(t);
 }
 const ventana=hasta=>{E.iso.hasta=hasta;E.iso.desde=mas(hasta,-29);};
 /* Se marca sólo lo que consta: la respuesta del trabajador, la constancia de entrega y el comprobante de pago no se suponen. */
 function marcarControl(previos){
  const de=k=>previos.filter(a=>a.detalle.formato===k).map(a=>obj(a.detalle.campos)),lleno=v=>!!String(v||'').trim();
  Object.assign(E.marcas,{'ck.r01':de('RH-RES-01').length>0,'ck.r02':de('RH-RES-02').length>0,'ck.r03':de('RH-RES-03').some(c=>dice(c.respuesta)&&!/^(NO|NI|SIN|NADA|NADIE|NINGUN\w*|PENDIENTE|SE (NEGO|NIEGA|REHUSO|ABSTUVO|ABSTIENE)|GUARDO SILENCIO|((EL|LA) )?TRABAJADORA? (NO|SE (NEGO|NIEGA)))\b/.test(plano(c.respuesta))),'ck.r04':de('RH-RES-04').some(c=>lleno(c.entrega)||lleno(c.negativa)),'ck.r06':de('RH-RES-06').length>0,'ck.contrato':obj(E.w?.docs)['CONTRATO FIRMADO']==='ENTREGADO'});
 }
 async function cargarFiniquito(t){
  E.fin={cargando:true};sincronizarPanel();let r;
  try{r=await leerFiniquito(E.w,E.iso.terminacion);}catch(x){r={error:textoError(x),filas:[]};}
  if(!vivo(t)||E?.clave!=='RH-RES-05')return;
  // En un documento guardado, la base y el ingreso sólo se conservan si alguien los escribió.
  if(!r.error)for(const k of ['salario','ingreso'])if(E.deducido.has(k)){delete E.manual[k];E.deducido.delete(k);}
  E.fin=r;ponerFiniquito(r.filas);recalcular();pinta();
 }
 function pedirFiniquito(){const t=++turno;E.fin={cargando:true};setTimeout(()=>{if(vivo(t)&&E)cargarFiniquito(t);},400);}
 /* Respeta los nombres y el orden de los conceptos del formato de la empresa; ISR y crédito ocupan «Otros conceptos». */
 function conceptos(filas){
  const base=N.filasDe(N.componer(E.clave,ajustes()).bloques.find(b=>b.datos==='finiquito'),{}),extra=filas.filter(r=>['isr','credito'].includes(r.k)),de=k=>k?filas.find(r=>r.k===k):null;
  return [...base.filter(b=>!(b.k==='otros'&&extra.length)).map(b=>({...obj(de(b.k)),...b})),...extra];
 }
 /* Pone los importes del cálculo sin tocar las celdas que alguien escribió; la prima sumada con el botón se calcula de nuevo. */
 function ponerFiniquito(filas){
  const viejas=E.tablas.finiquito||[],t=conceptos(filas);let conPrima=null;
  for(const r of viejas){
   if(r._p){conPrima=r;continue;}
   const ks=Object.keys(obj(r._m)).filter(k=>r._m[k]);if(!ks.length)continue;
   let n=t.find(x=>x.k&&x.k===r.k);if(!n){n={k:r.k||'',concepto:r.concepto||''};t.push(n);}
   for(const k of ks)n[k]=r[k];n._m={...r._m};n._t=r._t;
  }
  E.tablas.finiquito=t;
  // El importe de la prima se calcula otra vez; el concepto o la base que alguien retocó se respetan.
  if(conPrima&&sumarPrima()){const n=t.find(x=>x.k==='antiguedad'),m=obj(conPrima._m);for(const k of ['concepto','base'])if(m[k]){n[k]=conPrima[k];n._m={...obj(n._m),[k]:true};n._t=conPrima._t;}}
 }
 function sumarPrima(){
  const p=primaAntiguedad();if(!p||p.noProcede)return false;const t=E.tablas.finiquito||(E.tablas.finiquito=conceptos([]));
  let r=t.find(x=>x.k==='antiguedad');if(!r){r={k:'antiguedad'};t.push(r);}Object.assign(r,{concepto:'Prima de antigüedad',base:p.dias+' días',per:money(p.importe),_p:true});delete r._m;delete r._t;return true;
 }
 /* Corregir un documento guardado: se abre tal como se guardó y se actualiza el mismo registro. */
 function corregir(id){const a=actas().find(x=>x.id===id);if(!es(a))return false;if(ocupado())return true;abrirGuardado(a);return true;}
 async function abrirGuardado(a){
  montar();let d=structuredClone(obj(a.detalle));const t=++turno,def=CATALOGO[d.formato],w0=lista().find(x=>x.id===a.trabajador_id)||null;
  SEL={wid:a.trabajador_id,clave:d.formato,q:'',opciones:SEL.wid===a.trabajador_id?obj(SEL.opciones):{}};E=null;preparando(def.corto);
  const L=await lecturas(a.trabajador_id,def);if(!vivo(t))return;
  // La lista del centro puede ir atrasada: se abre lo último que tiene la base.
  const hoy=L.actas.find(x=>x.id===a.id);if(hoy&&hoy.updated_at!==a.updated_at&&es(hoy)){a=hoy;d=structuredClone(obj(a.detalle));}
  const w=L.ficha||w0||{id:a.trabajador_id,obra_id:a.obra_id},filas=Array.isArray(obj(d.tablas).faltas)?d.tablas.faltas:[],ing=String(ingresoDe(w)||'').slice(0,10),deAhora=x=>!valida(ing)||String(x)>=ing||a.fecha<ing;
  const calendario=L.faltas.filter(deAhora);
  E=nuevoEstado({clave:d.formato,w,obra:(Array.isArray(OBRAS)?OBRAS:[]).find(o=>o.id===a.obra_id)||{},empresa:obj(d.empresa),base:N.limpiar(d.ajustes),campos:obj(d.campos),tablas:obj(d.tablas),marcas:obj(d.marcas),manual:obj(d.manual),op:{...obj(d.op)},pers:{...obj(d.pers)},iso:{...obj(d.iso)},
   amparos:L.amparos.filter(x=>x[1]!=='9999-12-31'||deAhora(x[0])),leido:L.leido,aviso:L.aviso,ing:a.fecha<ing?'':ing,oficial:new Set(L.leido.faltas?calendario:filas.filter(r=>r._c).map(r=>r.f)),calendario:[...new Set([...calendario,...filas.map(r=>r.f).filter(valida)])].sort(),guardado:{id:a.id,updated_at:a.updated_at,fs:filas.map(r=>r.f).filter(valida)},
   actas:L.actas,testigos:L.testigos,motivo:w.estatus==='BAJA'?plano(w.motivo_baja):'',...aclaraciones(L.actas.filter(x=>es(x)&&x.id!==a.id&&deAhora(x.fecha)),L.actas.filter(x=>deAhora(x.fecha)))});
  E.revision=revisionDe(E.empresa.codigo,E.clave);
  // Las faltas del período que no están en el documento se quitaron a propósito: no regresan al mover la fecha.
  for(const f of E.calendario){E.alertas[f]=amparo(f,E.amparos);if(!E.alertas[f]&&f>=E.iso.desde&&f<=E.iso.hasta&&!filas.some(r=>r.f===f))E.desmarcadas.add(f);}
  // Al corregir, lo guardado es la base: ningún texto propuesto se reescribe solo.
  try{E.autos=automaticos();}catch(x){}
  for(const k of Object.keys(E.campos))if(E.manual[k]||E.campos[k]!==E.autos[k]){if(!E.manual[k])E.deducido.add(k);aMano(k);}
  pintarEditor();
  if(E.clave==='RH-RES-05')await revisarPagado(t);
 }
 /* Un recibo preparado antes de la baja se compara con el aguinaldo que hoy conste pagado o reservado; sus importes no cambian. */
 async function revisarPagado(t){
  const P=window.PLATINUM_PRESTACIONES_FUENTES,w=E.w,f=E.iso.terminacion,r=(E.tablas.finiquito||[]).find(x=>x.k==='aguinaldo')||{};
  if(!P||!valida(f)||f<String(ingresoDe(w)||'').slice(0,10)||!(numero(r.per)>0)||w.estatus==='BAJA'&&String(w.fecha_baja||'').slice(0,10)===f)return;
  const antes=numero(/ya pagado \$([\d,.]+)/.exec(String(r.base||''))?.[1])||0;let nota='';
  try{const hoy=await P.cargar(w,f,{actualizar:true}),ya=Number(hoy.aguinaldo_acreditado)||0;
   if(ya-antes>=0.01)nota=`Este recibo se guardó con $${money(antes)} de aguinaldo ya pagado y hoy constan $${money(ya)}: revisa el aguinaldo antes de usarlo, para no pagarlo dos veces.`;else P.decision?.(hoy);
  }catch(x){nota='No se confirmó el aguinaldo de este recibo guardado: '+textoError(x);}
  if(nota&&vivo(t)&&E&&!E.fin){E.fin={pendiente:nota};sincronizarPanel();}
 }

 /* ---------- Avisos ---------- */
 const FECHA_HOJA={fecha:'Fecha del documento',desde:'Inicio del período',hasta:'Fin del período',limite:'Plazo para responder',efectiva:'Fecha efectiva',terminacion:'Fecha de terminación',separacion:'Fecha de separación'};
 const COMPUESTOS={intervienen:'Personas que intervienen',anexos:'Documentos anexos',jornada:'Jornada y horario',representante_cargo:'Nombre y cargo de quien representa al patrón',total:'Total de faltas',sinpermiso:'Por qué no hubo permiso ni causa justificada'};
 /* Horas que dice un horario, esté como esté redactado: «8 a 17 h» = «8:00 a.m. a 5:00 p.m.». */
 const horas=t=>(String(t||'').match(/\d{1,2}(?:[:.]\d\d)?(?:\s*[ap]\.?\s*m\b)?/gi)||[]).map(x=>{const [,h,m='00',z='']=/(\d+)(?:[:.](\d\d))?\s*([ap])?/i.exec(x);return (z?h%12+(/p/i.test(z)?12:0):+h)+':'+m;});
 const mismoHorario=(todo,suyo)=>{const h=horas(suyo);return h.length?(' '+horas(todo).join(' ')+' ').includes(' '+h.join(' ')+' '):plano(todo).includes(plano(suyo));};
 const desfasado=k=>esManual(k)&&E.manualDe[k]!==undefined&&E.autos[k]!==undefined&&E.manualDe[k]!==E.autos[k];
 /* Acta ya levantada por esa falta, con este formato o con el anterior. */
 const conActa=f=>E.actas.find(a=>{const d=obj(a.detalle);return a.id!==E.guardado?.id&&(d.formato==='RH-RES-02'&&Array.isArray(obj(d.tablas).faltas)&&d.tablas.faltas.some(r=>r?.f===f)||d.formato==='FALTAS_INJUSTIFICADAS'&&obj(d.falta).fecha===f);});
 function avisos(){
  const r=[],i=E.iso,fs=elegidas(),n=fs.length,p=E.pers,hoy=i.fecha,c=E.campos,cl=E.clave,def=CATALOGO[cl];
  if(E.plantilla)return r;
  if(E.aviso)r.push(['ambar',E.aviso]);
  for(const [k,et] of Object.entries(FECHA_HOJA))if(esManual(k)&&String(c[k]||'').trim()&&!soloFecha(c[k]))r.push(['rojo',`${et}: «${recorta(String(c[k]).trim(),40)}» no se reconoce como fecha. Escríbela dd/mm/aaaa.`]);
  for(const [k,et] of [['fechahora','Fecha y hora de elaboración'],['lugarfecha','Lugar y fecha de emisión']])if(esManual(k)&&valida(i.fecha)&&String(c[k]||'').trim()&&!fechasEn(c[k]).includes(i.fecha))r.push(['rojo',`${et}: no se reconoce ahí la fecha del documento (${corta(i.fecha)}). Escríbela dd/mm/aaaa o como «${larga(i.fecha)}».`]);
  if(usaFaltas()){
   const inj=injustificadas(),filas=filasFaltas(),pesa=['RH-RES-02','RH-RES-04'].includes(cl)?'rojo':'ambar';
   if(['RH-RES-02','RH-RES-04'].includes(cl)&&desfasado('hechos'))r.push(['rojo','Cambiaste fechas o datos después de redactar los hechos: revisa que el texto diga lo mismo.',...(E.autos.hechos?['redactar']:['dejar:hechos','El texto es correcto'])]);
   if(esManual('periodo')&&c.periodo!==E.autos.periodo)r.push(['rojo',`El período escrito en la hoja no es el de los treinta días que se cuentan (${corta(i.desde)} al ${corta(i.hasta)}).`]);
   if(!n){const am=E.calendario.filter(f=>f>=i.desde&&f<=i.hasta&&E.alertas[f]);r.push(['ambar','Elige o agrega la fecha de la falta.'+(am.length?` ${unir(am.map(corta))} no se ${am.length===1?'propuso':'propusieron'}: hay ${unir([...new Set(am.map(f=>E.alertas[f]))])}.`:'')]);}
   const ilegibles=filas.filter(x=>!valida(x.f)&&String(x.fecha||'').trim());
   if(ilegibles.length)r.push(['rojo',`No se reconoce como fecha: ${unir(ilegibles.map(x=>'«'+recorta(String(x.fecha).trim(),30)+'»'))}. Escríbela dd/mm/aaaa para que se cuente.`]);
   const rep=fs.filter(f=>filas.filter(x=>x.f===f).length>1);if(rep.length)r.push(['rojo',`Fecha repetida en la tabla: ${unir(rep.map(corta))}. Se cuenta una sola vez.`]);
   const antes=valida(E.ing)?fs.filter(f=>f<E.ing):[];if(antes.length)r.push(['rojo',`${unir(antes.map(corta))}: ${antes.length===1?'es anterior':'son anteriores'} al ingreso vigente (${corta(E.ing)}). No cuentan para esta relación de trabajo.`]);
   for(const f of fs)if(firme(f))r.push(['rojo',`El ${corta(f)} tiene ${E.alertas[f]}: revisa antes de señalarlo como falta injustificada.`]);
   // Un aviso por cada texto, con todas sus fechas y el control para decidir si se cuentan.
   const grupo=l=>{const g=new Map();for(const f of l)g.set(citada(f),[...(g.get(citada(f))||[]),f]);return [...g];};
   for(const [t,l] of grupo(fs.filter(f=>!firme(f)&&observada(f))))r.push([pesa,`${l.some(f=>E.alertas[f])?`Del ${unir(l.map(corta))} hay`:`Del ${unir(l.map(corta))} se capturó`} ${t}: revisa si ${l.length===1?'la justifica. No se cuenta':'las justifica. No se cuentan'} como ${l.length===1?'injustificada':'injustificadas'}.`,'contar:'+l.join(','),l.length===1?'No la justifica: contarla':'No las justifica: contarlas']);
   for(const [t,l] of grupo(fs.filter(decidida)))r.push(['ambar',`Del ${unir(l.map(corta))} consta ${t}. ${l.length===1?'Se cuenta como injustificada':'Se cuentan como injustificadas'} porque así se indicó.`,'nocontar:'+l.join(','),l.length===1?'No contarla':'No contarlas']);
   if(cl!=='RH-RES-01')for(const x of E.notas)if(x.fs.some(f=>fs.includes(f)))r.push(['ambar',`En el reporte de faltas (RH-RES-01) se observó: «${recorta(x.t,160)}». Revisa si justifica alguna fecha.`]);
   // Fechas agregadas a mano: ni constan en el calendario ni alcanzan para dar por cumplida la causal.
   const sinCal=E.leido.faltas?fs.filter(f=>!E.oficial.has(f)&&f>=mas(ahora().fecha,-399)&&!(valida(E.ing)&&f<E.ing)&&!filas.some(x=>x.f===f&&(x._c||x._o&&!fs.includes(x._o)))):[];
   if(sinCal.length)r.push([cl==='RH-RES-04'?'rojo':'ambar',`${unir(sinCal.map(corta))}: no ${sinCal.length===1?'está registrada':'están registradas'} como falta en el calendario. Regístrala ahí o verifica la fecha antes de señalarla.`]);
   const sinFecha=filas.filter(x=>!valida(x.f)&&!String(x.fecha||'').trim()&&Object.keys(x).some(k=>k[0]!=='_'&&k!=='f'&&String(x[k]??'').trim()));if(sinFecha.length)r.push(['ambar','Hay un renglón de la tabla sin fecha: escríbela o borra lo demás.']);
   // Cada acta es un registro: cambiar la falta después de guardar reemplaza la que ya se levantó.
   const de=E.guardado?.fs||[];if(cl==='RH-RES-02'&&n&&de.length&&!de.some(f=>fs.includes(f)))r.push(['rojo',`Este documento ya está guardado como el acta de la falta del ${unir(de.map(corta))}. Si guardas, esa acta se reemplaza por la del ${unir(fs.map(corta))}. Para levantar otra, vuelve a «← Formatos» y abre un acta nueva.`]);
   if(cl==='RH-RES-02')for(const f of fs){const y=conActa(f);if(y)r.push(['rojo',`Ya hay un acta por la falta del ${corta(f)} (documento del ${corta(y.fecha)}). Ábrela o reimprímela desde la lista de Actas.`]);}
   for(const x of filas)if(x._c&&valida(x.f)&&E.leido.faltas&&!E.oficial.has(x.f)&&x.f>=mas(ahora().fecha,-399))r.push(['ambar',`El ${corta(x.f)} ya no está en el calendario de faltas: revisa si se corrigió.`]);
   for(const x of filas)if(x._o&&x._o!==x.f&&E.oficial.has(x._o))r.push(['ambar',`Cambiaste en la hoja el ${corta(x._o)}${valida(x.f)?' por el '+corta(x.f):''}; el calendario de faltas no cambia. Corrígelo ahí para que no se vuelva a proponer.`]);
   for(const f of fs)if(dSem(f)===0||descanso(f))r.push(['ambar',`El ${corta(f)} fue ${descanso(f)?'día de descanso obligatorio':'domingo'}: confirma que debía laborar.`]);
   if(fs.some(f=>f>hoy))r.push(['rojo','Hay una falta con fecha posterior al documento.']);
   if(cl!=='RH-RES-02'&&fs.some(f=>f<i.desde||f>i.hasta))r.push(['rojo',`Hay faltas fuera del período de treinta días (${corta(i.desde)} al ${corta(i.hasta)}).`]);
   if(!E.leido.vac)r.push(['ambar','No se pudieron leer los permisos ni las vacaciones: confírmalos antes de imprimir. El documento no afirma que no existan.']);
   else if(!E.leido.imss)r.push(['ambar',`${E.leido.permiso?'No se pudieron leer las incapacidades del IMSS':'Tu usuario no puede ver las incapacidades del IMSS'}: confírmalas antes de imprimir. El documento no dice que no existan.`]);
   const enMes=l=>l.length?Math.max(...l.map(f=>l.filter(x=>x<=f&&x>mas(f,-30)&&(!valida(E.ing)||x>=E.ing)).length)):0,t=enMes(inj),ciertas=enMes(inj.filter(f=>!E.leido.faltas||E.oficial.has(f)||f<mas(ahora().fecha,-399))),cuantas=`${t} ${t===1?'falta':'faltas'}${inj.length<n?' sin permiso ni justificante':''}`;
   if(cl==='RH-RES-04'&&n&&t<4)r.push(['rojo',`Van ${cuantas} en treinta días. La causal pide más de tres (cuatro o más).`]);
   else if(['RH-RES-01','RH-RES-04'].includes(cl)&&t>=4)r.push(ciertas>=4?['ok',`${cuantas} dentro de treinta días: se rebasan las tres que marca el artículo 47, fracción X.`]:[cl==='RH-RES-04'&&!sinCal.length?'rojo':'ambar',`Van ${cuantas} en treinta días, pero sólo ${ciertas} ${ciertas===1?'está':'están'} en el calendario. La causal pide más de tres.`]);
   else if(cl==='RH-RES-01'&&n)r.push(['info',`${cuantas} en treinta días. Para rescindir se requieren más de tres.`]);
   if(n&&valida(hoy)&&hoy>masMes(fs[n-1]))r.push(['ambar','Pasó más de un mes desde la última falta: el plazo del artículo 517 de la LFT pudo haber vencido.']);
   if(def.panel.includes('jornada')&&!E.op.lv&&!E.op.sab)r.push(['ambar',`Escribe el horario asignado${mayus(E.w?.turno)&&mayus(E.w?.turno)!=='DIURNO'?` (la ficha dice turno ${mayus(E.w.turno).toLowerCase()})`:''}.`]);
  }else if(cl==='RH-RES-04'&&desfasado('hechos'))r.push(['rojo','Cambiaste la causal o los datos después de redactar los hechos: revisa que el texto diga lo mismo.',...(E.autos.hechos?['redactar']:['dejar:hechos','El texto es correcto'])]);
  // La jornada de la hoja y la de los renglones deben ser la misma.
  const jor=usaFaltas()&&esManual('jornada')&&String(c.jornada||'').trim()&&filasFaltas().some(x=>valida(x.f)&&String(x.jornada||'').trim()&&!obj(x._m).jornada&&!mismoHorario(c.jornada,x.jornada));
  if(jor)r.push(['rojo',`El horario escrito en la hoja («${recorta(String(c.jornada).trim(),60)}») no es el de los renglones de las faltas («${E.autos.jornada||'sin horario'}»). Captúralo en Datos para que salga igual en todo.`,'soltar:jornada','Usar el de Datos']);
  for(const [k,et] of Object.entries(COMPUESTOS))if(!(jor&&k==='jornada')&&desfasado(k)&&!(k==='sinpermiso'&&!usaFaltas()))r.push(['ambar',`«${et}» está escrito a mano o fijo en el formato y no se actualizó con el último cambio: revisa que coincida.`,'soltar:'+k,'Actualizar']);
  if(cl==='RH-RES-03'&&valida(i.limite)&&valida(hoy)&&i.limite<hoy)r.push(['rojo','El plazo para responder es anterior a la fecha del documento.']);
  if(cl==='RH-RES-02'&&E.op.observacion)r.push(['ambar',`En la separación se capturó: «${recorta(E.op.observacion,160)}». Revisa que el acta no lo contradiga.`]);
  if(['RH-RES-05','RH-RES-06'].includes(cl)&&E.separaDe&&(cl==='RH-RES-05'?i.terminacion:i.separacion)===E.separaDe)r.push(['ambar',`No hay baja registrada: la fecha se tomó del aviso de rescisión (${corta(E.separaDe)}). Confírmala.`]);
  if(cl==='RH-RES-04'){
   const ab=usaFaltas()&&abierto();if(ab)r.push(['rojo',`El plazo que se dio al trabajador para aclarar (RH-RES-03) vence el ${corta(ab.limite)} y no hay respuesta capturada.`]);
   if(E.w?.estatus==='BAJA'&&E.motivo&&!/DESPIDO|ABANDONO/.test(E.motivo))r.push(['rojo',`La baja está registrada como ${E.motivo}: revisa si corresponde un aviso de rescisión.`]);
   if(E.op.observacion&&E.op.fraccion==='X')r.push(['ambar',`En la baja se capturó esta causa: «${recorta(E.op.observacion,160)}». Si no son las faltas, cambia la fracción y se usará como hechos.`]);
   if(E.op.fraccion!=='X')r.push(['ambar','Otra causal del artículo 47: indica la fracción y describe la conducta y la fecha exactas.']);
   if(valida(i.efectiva)){
    if(usaFaltas()&&fs.some(f=>f>i.efectiva))r.push(['rojo',`Hay faltas posteriores a la fecha efectiva de terminación (${corta(i.efectiva)}).`]);
    const lim=habiles(i.efectiva,5);
    if(valida(hoy)&&lim<hoy)r.push(['rojo',`Los cinco días hábiles para comunicar el aviso al Tribunal Laboral terminaron el ${corta(lim)}. Consúltalo con el área legal antes de usarlo.`]);
    else r.push(['info',`Entrégalo en persona el día del despido. Si no se puede, comunícalo al Tribunal Laboral a más tardar el ${corta(lim)} (cinco días hábiles).`]);
   }else r.push(['ambar','Falta la fecha efectiva de terminación.']);
  }
  if(cl==='RH-RES-05'){
   const f=E.fin||{},w=E.w||{},filas=E.tablas.finiquito||[],neto=cifra(c.neto);
   if(f.cargando)r.push(['info','Leyendo el cálculo de prestaciones…']);
   if(f.error)r.push(['ambar',f.error+' Puedes escribir los importes en la hoja.']);
   if(f.origen)r.push(['info',f.origen]);
   if(f.pendiente)r.push(['rojo',f.pendiente]);
   if(f.nota)r.push(['ambar',f.nota]);
   const dif=[f.sd&&Number(w.sd)>0&&Math.abs(f.sd-Number(w.sd))>=0.005?`salario $${money(f.sd)} (la ficha dice $${money(w.sd)})`:'',f.alta&&f.alta!==String(ingresoDe(w)||'').slice(0,10)?`ingreso ${corta(f.alta)} (la ficha dice ${corta(String(ingresoDe(w)||'').slice(0,10))})`:''].filter(Boolean);
   if(dif.length)r.push(['ambar','El cálculo se hizo con '+unir(dif)+'. Se imprime lo que usó el cálculo.']);
   const sdH=esManual('salario')?numero(c.salario):null,altaH=esManual('ingreso')?soloFecha(c.ingreso):null;
   if(f.sd&&sdH!==null&&Math.abs(sdH-f.sd)>=0.005)r.push(['rojo',`La base salarial escrita en la hoja es $${money(sdH)}, pero los importes se calcularon con $${money(f.sd)}.`,'soltar:salario','Usar la del cálculo']);
   if(f.alta&&altaH&&altaH!==f.alta)r.push(['rojo',`El ingreso escrito en la hoja es ${corta(altaH)}, pero los importes se calcularon con ${corta(f.alta)}.`,'soltar:ingreso','Usar el del cálculo']);
   const tex=[...new Set(filas.flatMap(x=>['per','ded'].map(k=>String(x[k]??'').trim())).filter(v=>v&&numero(v)===null))];
   if(tex.length)r.push(['rojo',`No se suma: ${unir(tex.map(v=>'«'+recorta(v,30)+'»'))}. Escribe sólo el número.`]);
   const T=f.cargando?{}:totales();
   for(const [k,et] of [['total_per','El total de percepciones'],['total_ded','El total de deducciones'],['neto','El neto']])if(esManual(k)&&T[k]){const v=String(c[k]||'').trim();
    if(!v)r.push(['ambar',`${et} está en blanco; los renglones suman $${T[k]}.`,'soltar:'+k,'Usar la suma']);
    else if(cifra(v)!==numero(T[k]))r.push(['rojo',`${et} está escrito a mano ($${v.replace(/^\$\s*/,'')}) y los renglones dan $${T[k]}.`,'soltar:'+k,'Usar la suma']);}
   if(!f.cargando&&filas.some(x=>x._t&&x._t!==i.terminacion&&['per','ded','base'].some(k=>obj(x._m)[k])))r.push(['rojo','Hay importes escritos a mano para otra fecha de terminación.','recalcular','Usar los del cálculo']);
   if(!f.cargando&&neto!==null&&w.estatus==='BAJA'&&w.monto_finiquito!=null&&String(w.fecha_baja).slice(0,10)===i.terminacion&&Math.abs(Number(w.monto_finiquito)-neto)>=0.01)r.push(['rojo',`El finiquito registrado en la baja es de $${money(w.monto_finiquito)} y este documento da $${money(neto)}. Revisa cuál se paga antes de imprimir.`]);
   if(f.pago&&!i.pago)r.push(['info',`Fecha prevista de pago en el papel: ${corta(f.pago)}. Escríbela cuando se pague.`]);
   r.push(['info','Este recibo no registra ningún pago ni cambia la baja.']);
  }
  if(cl==='RH-RES-06')r.push(['info','Escribe en la hoja lo que entrega; lo que dejes vacío sale con renglón para llenarlo a mano.']);
  if(cl==='RH-RES-07'){const fuera=E.actas.filter(a=>es(a)&&a.id!==E.guardado?.id&&(!valida(E.ing)||a.fecha>=E.ing)&&!actas().some(x=>x.id===a.id));if(fuera.length)r.push(['ambar',`Hay documentos guardados en otro centro (${unir([...new Set(fuera.map(a=>a.detalle.formato))].sort())}) que no salen en «Imprimir sus documentos»: imprímelos en la lista de Actas de ese centro.`]);}
  if(cl==='RH-RES-07')r.push(['info','Se marcó lo guardado en PLATINUM: confirma que esté firmado. La respuesta del trabajador, la constancia de entrega y el comprobante de pago márcalos cuando los tengas.']);
  if(['RH-RES-02','RH-RES-04'].includes(cl)&&c.hechos&&!esManual('hechos'))r.push(['info','Los hechos son una propuesta con lo registrado. Léelos y corrígelos en la hoja antes de imprimir.']);
  const t1=mayus(p.testigo1),t2=mayus(p.testigo2),nom=c.trabajador;
  if(def.panel.includes('testigos')){if(t1&&t1===t2)r.push(['rojo','Los dos testigos deben ser personas distintas.']);
   for(const n of new Set([t1,t2]))if(n){const l=lista().filter(w=>!w.eliminado&&mayus(fullName(w))===n);if(l.length?l.every(w=>w.estatus==='BAJA'):E.testigos?.bajas?.includes(n))r.push(['ambar',`${n} está dado de baja: confirma que puede firmar como testigo o elige a otra persona.`]);}
   if(nom&&[t1,t2].includes(nom))r.push(['rojo','El trabajador no puede ser testigo de su propio documento.']);}
  if(cl==='RH-ACTA'&&(E.op.tipo_acta==='SUSPENSION'||/SUSPENSI/.test(plano(c.sancion))))r.push(['ambar','Este documento no descuenta los días de suspensión en la nómina. Captúralos también en el calendario del trabajador o en «Faltas de la semana».']);
  // Un acta por cada falta es lo normal: ahí se avisa por la fecha de la falta, no por la del documento.
  const ya=E.actas.find(a=>es(a)&&a.detalle.formato===cl&&a.fecha===hoy&&a.id!==E.guardado?.id);
  if(ya&&!['RH-ACTA','RH-RES-02'].includes(cl))r.push(['ambar',`Ya hay un ${cl} de esta persona con fecha ${corta(hoy)}. Para corregirlo, ábrelo desde la lista de Actas.`]);
  const vacios=[['jefe','jefe inmediato'],['rh','Recursos Humanos'],['reviso','quien revisó'],['representante','representante'],['rep','representante'],['entrego','quien entrega'],['testigos','testigos']].filter(([k])=>def.panel.includes(k)).filter(([k])=>k==='testigos'?!t1||!t2:!mayus(p[k==='rep'?'representante':k])).map(x=>x[1]);
  if(usaFaltas()&&def.panel.includes('medio')&&!E.op.medio)vacios.unshift('cómo se detectó la falta');
  if(cl==='RH-RES-05'){if(!String(c.nomina||'').trim())vacios.push('período de nómina pendiente');if(!i.pago)vacios.push('fecha de pago');}
  if(vacios.length)r.push(['info','Saldrá en blanco para llenarse a mano: '+unir(vacios)+'.']);
  return r;
 }
 function bloqueo(){
  const i=E.iso,fs=elegidas();
  if(!valida(i.fecha))return 'La fecha del documento no es válida.';
  if(usaFaltas()&&!fs.length)return 'Elige o agrega al menos una fecha de falta.';
  if(usaFaltas()&&fs.some(f=>f>i.fecha))return 'Hay una falta con fecha posterior al documento.';
  if(CATALOGO[E.clave].panel.includes('testigos')){const a=mayus(E.campos.testigo1),b=mayus(E.campos.testigo2);if(a&&a===b)return 'Los dos testigos deben ser personas distintas.';if(E.campos.trabajador&&[a,b].includes(mayus(E.campos.trabajador)))return 'El trabajador no puede ser testigo de su propio documento.';}
  if(E.clave==='RH-RES-04'&&!mayus(E.campos.fraccion))return 'Indica la fracción del artículo 47.';
  if(E.clave==='RH-RES-04'&&!String(E.campos.hechos||'').trim())return 'Describe los hechos: el aviso debe señalar la conducta y las fechas.';
  if(E.clave==='RH-ACTA'&&!mayus(E.campos.motivo))return 'Indica el motivo del acta.';
  return '';
 }

 /* ---------- Lista de formatos ---------- */
 const cabeza=(t,volver=false)=>`<div class="m-head">${volver?'<button type="button" class="btn frh-volver" data-a="lista">← Formatos</button>':''}<h2>${e(t)}</h2><button type="button" class="x" data-a="cerrar" aria-label="Cerrar">×</button></div>`;
 function coincidencias(q){
  const p=mayus(q).normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(' ').filter(Boolean);if(!p.length)return [];
  return lista().filter(w=>!w.eliminado).map(w=>[w,(mayus(fullName(w))+' '+(w.no_trab??'')).normalize('NFD').replace(/[\u0300-\u036f]/g,'')]).filter(([,t])=>p.every(x=>t.includes(x))).map(x=>x[0]).sort((a,b)=>(a.estatus==='BAJA')-(b.estatus==='BAJA')||fullName(a).localeCompare(fullName(b),'es')).slice(0,12);
 }
 function pintarLista(){
  const w=SEL.wid?lista().find(x=>x.id===SEL.wid):null,docs=w?deTrabajador(w.id):[],exp=w?delExpediente(w.id).length:0,pedido=SEL.clave;
  const tarjeta=cl=>{const c=CATALOGO[cl],h=docs.filter(a=>a.detalle.formato===cl),ult=h[0],libre=cl==='RH-RES-00';
   return `<div class="frh-tar${ult?' hecho':''}"><button type="button" class="frh-ir" data-a="formato" data-k="${cl}" ${w||libre?'':'disabled'}><span class="frh-k">${cl==='RH-RES-00'?'PORTADA':cl==='RH-RES-07'?'CONTROL':cl==='RH-ACTA'?'OTRO MOTIVO':cl}</span><b>${e(c.corto)}</b><small>${e(c.para)}</small></button>
    ${ult?`<div class="frh-hecho"><span>✔ Guardado ${corta(ult.fecha)}${h.length>1?` · ${h.length} en total`:''}</span><button type="button" class="btn" data-a="corregir" data-id="${e(ult.id)}">Abrir</button><button type="button" class="btn" data-a="imprimir" data-id="${e(ult.id)}">🖨 Imprimir</button></div>`:''}</div>`;};
  const grupo=k=>ORDEN.filter(c=>CATALOGO[c].grupo===k).map(tarjeta).join('');
  raiz().innerHTML=cabeza(pedido&&!w?`${CATALOGO[pedido].corto}: elige al trabajador`:'Formatos de Recursos Humanos')+`<div class="m-body">
   ${w?`<div class="frh-quien"><div><b>${e(fullName(w))}</b><span>No. ${e(w.no_trab??'—')} · ${e(typeof puestoNombre==='function'?puestoNombre(w):w.puesto||'')} · ${e(w.estatus||'')}</span></div><button type="button" class="btn" data-a="otro">Cambiar trabajador</button></div>`
    :`<div class="frh-busca"><label for="frh-q">1. ¿De qué trabajador es el documento?</label><input id="frh-q" type="search" autocomplete="off" placeholder="Escribe nombre o número" value="${e(SEL.q)}"><div id="frh-res"></div></div>`}
   ${pedido&&!w?'':`<h3 class="frh-h">${w?'Elige el formato: sale lleno con sus datos':'2. Elige el formato'}</h3><div class="frh-tars">${grupo('rescision')}</div><h3 class="frh-h">Otras actas</h3><div class="frh-tars">${grupo('otras')}</div>`}
  </div><div class="m-foot">${escribe()?'<button type="button" class="btn frh-izq" data-a="plantillas">⚙ Personalizar formatos</button>':''}${exp?`<button type="button" class="btn" data-a="paquete-word">⬇ Word de sus ${exp} documento(s) de este centro</button><button type="button" class="btn dark" data-a="paquete">🖨 Imprimir sus ${exp} documento(s) de este centro</button>`:'<button type="button" class="btn" data-a="cerrar">Cerrar</button>'}</div>`;
  pintarResultados();if(!w)g('#frh-q')?.focus();
 }
 function pintarResultados(){
  const c=g('#frh-res');if(!c)return;const r=coincidencias(SEL.q);
  c.innerHTML=r.map(w=>`<button type="button" class="frh-op" data-a="trabajador" data-id="${e(w.id)}"><b>${e(fullName(w))}</b><span>No. ${e(w.no_trab??'—')} · ${e(typeof puestoNombre==='function'?puestoNombre(w):w.puesto||'')}${w.estatus==='BAJA'?` · BAJA ${corta(String(w.fecha_baja||'').slice(0,10))}`:''}</span></button>`).join('')||(mayus(SEL.q)?'<p class="frh-esp">No hay nadie con ese nombre en este centro.</p>':'');
 }
 function pintarPlantillas(){
  const cod=SEL.codigo||(SEL.codigo=typeof EMPRESA_ACTIVA==='string'?EMPRESA_ACTIVA:'PLATINUM');
  raiz().innerHTML=cabeza('Personalizar formatos',true)+`<div class="m-body"><p class="frh-esp">Elige la razón social y el formato. Lo que cambies aquí saldrá en todos los documentos nuevos de esa razón social; los ya guardados no cambian.</p>
   <div class="frh-seg" role="group" aria-label="Razón social">${['JIRE','PLATINUM'].map(c=>`<button type="button" class="${c===cod?'on':''}" data-a="codigo" data-k="${c}" aria-pressed="${c===cod}">${e(empresa(c).razon)}</button>`).join('')}</div>
   <div class="frh-tars">${ORDEN.map(cl=>{const p=Object.keys(N.compactar(cl,plantilla(cod,cl))).length>0;return `<div class="frh-tar${p?' hecho':''}"><button type="button" class="frh-ir" data-a="plantilla" data-k="${cl}"><span class="frh-k">${cl}</span><b>${e(CATALOGO[cl].corto)}</b><small>${p?'Personalizado':'Como el original'}</small></button></div>`;}).join('')}</div></div><div class="m-foot"><button type="button" class="btn" data-a="lista">Volver</button></div>`;
 }
 async function verPlantillas(){
  const t=++turno;E=null;pintarPlantillas();const bien=await leerPlantillas();if(!vivo(t)||E)return;
  if(!bien)toast('No se pudieron leer los formatos guardados. Revisa tu conexión.','err');pintarPlantillas();
 }
 /* Se relee antes de editar: así se parte de lo último que guardó cualquiera. */
 async function editarPlantilla(cl){
  const t=++turno,cod=SEL.codigo,emp=empresa(cod);preparando('Personalizar formatos');const bien=await leerPlantillas();if(!vivo(t))return;
  if(!bien){toast('No se pudo leer el formato guardado; no se abre para no borrar cambios de otra persona. Intenta de nuevo.','err');return pintarPlantillas();}
  const aj=structuredClone(plantilla(cod,cl));
  E=nuevoEstado({clave:cl,w:null,obra:{},empresa:{...emp,rp:'(del centro)'},aj,campos:{...aj.v,fraccion:'X'},personalizar:true,plantilla:true,op:{fraccion:'X'},revisiones:{JIRE:revisionDe('JIRE',cl),PLATINUM:revisionDe('PLATINUM',cl)}});
  pintarEditor();
 }

 /* ---------- Editor ---------- */
 const entrada=(id,et,v,mas='')=>`<div><label for="frh-${id}">${et}</label><input id="frh-${id}" data-p="${id}" value="${e(v??'')}" ${mas}></div>`;
 const persona=(k,et)=>entrada(k,et,E.pers[k],'list="frh-gente" maxlength="120" autocomplete="off" placeholder="Elige o escribe"');
 const PANEL={
  causa:()=>`<div><label for="frh-fraccion">Causal del artículo 47</label><select id="frh-fraccion" data-p="fraccion">${E.op.fraccion?'':'<option value="" selected>Elige la fracción…</option>'}${FRACCIONES.map(f=>`<option value="${f}" ${f===E.op.fraccion?'selected':''}>Fracción ${f}${f==='X'?' · más de tres faltas en 30 días':''}</option>`).join('')}</select></div>`,
  faltas:()=>usaFaltas()?`<fieldset><legend>Faltas que van en el documento</legend><div id="frh-faltas"></div>
    <div class="frh-dos"><div><label for="frh-nueva">Agregar otra fecha</label><input id="frh-nueva" type="date" max="${e(E.iso.fecha)}"></div><button type="button" class="btn" data-a="agregar-falta">＋ Agregar</button></div>
    ${E.clave==='RH-RES-02'?'':entrada('hasta','Los treinta días terminan el',E.iso.hasta,'type="date"')}</fieldset>`:'',
  medio:()=>usaFaltas()?`<div><label for="frh-medio">¿Cómo se detectó la falta?</label><select id="frh-medio" data-p="medio">${MEDIOS.map(m=>`<option value="${m[0]}" ${m[0]===E.op.medio?'selected':''}>${m[1]}</option>`).join('')}</select><small>Anexa la copia que se menciona.</small></div>`:'',
  jornada:()=>usaFaltas()?`<div class="frh-par">${entrada('lv','Horario lunes a viernes',E.op.lv,'maxlength="60"')}${entrada('sab','Horario sábado',E.op.sab,'maxlength="60" placeholder="No labora"')}</div>`:'',
  fecha:()=>entrada('fecha','Fecha del documento',E.iso.fecha,'type="date"'),
  hora:()=>entrada('hora','Hora',E.iso.hora,'type="time"'),
  limite:()=>`<div class="frh-par">${entrada('limite','Plazo para responder',E.iso.limite,'type="date"')}${entrada('hora_limite','Hasta las',E.iso.hora_limite,'type="time"')}</div>${entrada('lugar_limite','Dónde se presenta',E.op.lugar_limite,'maxlength="200"')}`,
  entrega:()=>entrada('domicilio','Domicilio o medio de entrega',E.op.domicilio,'maxlength="250"'),
  efectiva:()=>entrada('efectiva','Fecha efectiva de terminación',E.iso.efectiva,'type="date"'),
  terminacion:()=>entrada('terminacion','Fecha de terminación',E.iso.terminacion,'type="date"')+'<div id="frh-prima"></div>',
  pago:()=>`<div class="frh-par">${entrada('forma_pago','Forma de pago',E.op.forma_pago,'maxlength="80"')}${entrada('pago','Fecha de pago',E.iso.pago,'type="date"')}</div>`,
  separacion:()=>entrada('separacion','Fecha de separación',E.iso.separacion,'type="date"'),
  jefe:()=>persona('jefe','Jefe inmediato'),rh:()=>persona('rh','Quien elabora o recibe por Recursos Humanos'),reviso:()=>persona('reviso','Revisó'),constato:()=>persona('constato','¿Quién constató la falta? (opcional)'),entrego:()=>persona('entrego','Quién entrega el aviso'),
  representante:()=>entrada('representante','Representante del patrón',E.pers.representante,'list="frh-gente" maxlength="120"')+entrada('cargo','Cargo',E.pers.cargo,'maxlength="80"'),
  rep:()=>entrada('representante','Representante de la empresa',E.pers.representante,'list="frh-gente" maxlength="120"'),
  testigos:()=>`<div class="frh-par">${persona('testigo1','Testigo 1')}${persona('testigo2','Testigo 2')}</div>`,
  tipoacta:()=>`<div><label for="frh-tipo_acta">Tipo de documento</label><select id="frh-tipo_acta" data-p="tipo_acta">${TIPOS_ACTA.map(t=>`<option value="${t}" ${t===E.op.tipo_acta?'selected':''}>${TITULO_ACTA[t]||t}</option>`).join('')}</select></div>`,
  motivo:()=>entrada('motivo','Motivo (breve)',E.op.motivo,'maxlength="200" placeholder="Retardos, indisciplina, abandono de área…"'),
  relato:()=>`<div><label for="frh-relato">Qué pasó, dónde, cuándo y quién lo vio</label><textarea id="frh-relato" data-p="relato" rows="4" maxlength="${LARGO}">${e(E.op.relato||'')}</textarea></div>`,
  sancion:()=>entrada('sancion','Sanción aplicada (si la hay)',E.op.sancion,'maxlength="200"')
 };
 function genteLista(){
  const T=E.testigos||(typeof actaTestigosCfg==='function'?actaTestigosCfg():null),s=new Set();
  if(T)for(const o of [T.fijo,...T.opciones])if(o)s.add(mayus(o.nombre));
  for(const a of actas())if(es(a))for(const k of ['jefe','rh','reviso','entrego'])if(obj(a.detalle.pers)[k])s.add(mayus(a.detalle.pers[k]));
  lista().filter(w=>!w.eliminado&&w.estatus==='ACTIVO'&&w.id!==E.w?.id).map(w=>mayus(fullName(w))).sort((a,b)=>a.localeCompare(b,'es')).forEach(n=>s.add(n));
  return [...s].filter(Boolean);
 }
 function panelPersonalizar(){
  const a=ajustes(),T=N.originales(E.clave),ex=new Set(a.x.map(x=>x.id)),oc=Object.entries(a.o).filter(([k,v])=>v&&!ex.has(k)).map(([k])=>k),nom=k=>{const t=(a.t[k]??T[k]??({ref:'Referencias legales',ins:'Instrucciones',d:'Tabla de datos',s:'Totales',t:'Tabla',f:'Firmas',g:'Firmas de entrega',ca:'Casillas',ck:'Lista de control'})[k]??k).replace(/\{[a-z_]+\}/g,'…').replace(/\s+/g,' ');return t.length>38?t.slice(0,36)+'…':t;};
  const cambia=Object.keys(N.compactar(E.clave,E.aj)).length>0;
  return `<fieldset class="frh-pz"><legend>Personalizar</legend><p>Escribe encima de cualquier texto de la hoja. Con ✕ ocultas lo que no uses.</p>
   <label class="frh-si"><input type="checkbox" data-op="logo" ${a.logo?'checked':''}> Logo de la empresa</label>
   <label class="frh-si"><input type="checkbox" data-op="membrete" ${a.membrete?'checked':''}> RFC, domicilio y registro patronal</label>
   <div class="frh-bts"><button type="button" class="btn" data-a="mas" data-k="parrafo">＋ Párrafo</button><button type="button" class="btn" data-a="mas" data-k="apartado">＋ Apartado con renglones</button><button type="button" class="btn" data-a="mas" data-k="dato">＋ Dato</button><button type="button" class="btn" data-a="mas" data-k="firma">＋ Firma</button></div>
   ${oc.length?`<div class="frh-oc"><b>Oculto</b>${oc.map(k=>`<button type="button" data-mostrar="${e(k)}" title="Volver a mostrar">${e(nom(k))} ↩</button>`).join('')}</div>`:''}
   ${E.plantilla?'':`<div class="frh-bts">${escribe()?`<button type="button" class="btn dark" data-a="siempre">Usar siempre así en ${E.empresa.codigo==='JIRE'?'JIRE':'PLATINUM'}</button>`:''}${cambia?'<button type="button" class="btn" data-a="descartar">Quitar mis cambios</button>':''}</div>`}</fieldset>`;
 }
 function pintarPanel(){
  const c=g('#frh-panel');if(!c||!E)return;const def=CATALOGO[E.clave],abierto=document.activeElement?.id;
  c.innerHTML='<div id="frh-avisos"></div>'+(E.personalizar?panelPersonalizar():'')+(E.plantilla?'<p class="frh-esp">Los datos del trabajador se llenan solos en cada documento. Si escribes un dato aquí (por ejemplo quién firma por Recursos Humanos), saldrá siempre ese.</p>':def.panel.map(k=>PANEL[k]()).join(''))
   +`<datalist id="frh-gente">${genteLista().map(n=>`<option value="${e(n)}"></option>`).join('')}</datalist>`;
  pintarAvisos();pintarFaltas();pintarPrima();
  if(abierto&&abierto.startsWith('frh-'))document.getElementById(abierto)?.focus();
 }
 /* Cada parte que cambia sola tiene su contenedor y sólo se rehace si su contenido cambió. */
 const poneHtml=(c,html)=>{if(!c||c._html===html)return false;c.innerHTML=html;c._html=html;return true;};
 function pintarAvisos(){
  const av=E?avisos():[];
  poneHtml(g('#frh-avisos'),av.length?`<div class="frh-avs">${av.map(([k,t,a,et])=>`<div class="frh-av ${k}">${e(t)}${a?`<button type="button" class="btn" data-a="${e(a)}">${e(et||'Volver a redactar')}</button>`:''}</div>`).join('')}</div>`:'');
 }
 function pintarFaltas(){
  const c=g('#frh-faltas');if(!c||!usaFaltas())return;const i=E.iso,s=new Set(elegidas()),en=E.calendario.filter(f=>f>=i.desde&&f<=i.hasta),fu=E.calendario.filter(f=>!en.includes(f)).reverse();
  const chip=f=>`<label class="frh-chip${s.has(f)?' on':''}${E.alertas[f]?' mal':''}"><input type="checkbox" data-falta="${f}" ${s.has(f)?'checked':''}><span>${DIAS[dSem(f)].slice(0,3)} ${corta(f)}${E.alertas[f]?`<em>${e(E.alertas[f])}</em>`:''}</span></label>`;
  const foco=document.activeElement?.dataset?.falta,abierto=c.querySelector('details')?.hasAttribute('open');
  if(!poneHtml(c,`<div class="frh-chips">${en.map(chip).join('')||'<p class="frh-esp">No hay faltas registradas en el calendario en ese período.</p>'}</div>
    ${fu.length?`<details ${fu.some(f=>s.has(f))?'open':''}><summary>Otras fechas registradas (${fu.length})</summary><div class="frh-chips">${fu.slice(0,60).map(chip).join('')}</div></details>`:''}`))return;
  if(abierto)c.querySelector('details')?.setAttribute('open','');if(foco)c.querySelector(`[data-falta="${foco}"]`)?.focus();
 }
 function pintarPrima(){
  const c=g('#frh-prima');if(!c)return;const p=E.fin?.cargando?null:primaAntiguedad(),ya=(E.tablas.finiquito||[]).some(r=>r.k==='antiguedad'&&numero(r.per));
  poneHtml(c,!p||ya?'':p.noProcede?'<div class="frh-sug"><b>Prima de antigüedad</b><span>En la renuncia voluntaria sólo se debe con quince años de servicios o más (artículo 162, fracción III).</span></div>'
   :`<div class="frh-sug"><b>Prima de antigüedad sin sumar</b><span>Si es trabajador de planta, el artículo 162, fracción III, la pide aunque el despido sea justificado (en renuncia, sólo con quince años o más): 12 días por año, ${p.dias} días = $${money(p.importe)}.</span><button type="button" class="btn" data-a="prima">Sumarla al documento</button></div>`);
 }
 /* Pone al día avisos y casillas sin volver a crear los campos: quien ya tocó otro campo no pierde el cursor. */
 function sincronizarPanel(){
  if(!E)return;pintarAvisos();pintarFaltas();pintarPrima();const n=g('#frh-nueva');if(n)n.max=E.iso.fecha||'';
  for(const el of gg('#frh-panel [data-p]')){const k=el.dataset.p,v=k in E.pers?E.pers[k]:k in E.iso?E.iso[k]:E.op[k];if((el!==document.activeElement||el!==TOCADO)&&v!==undefined&&el.value!==v)el.value=v;}
 }
 const llave=el=>{const d=el?.dataset;if(!d||!el.closest?.('#frh-hoja'))return '';return d.t?`[data-t="${d.t}"]`:d.tk?`[data-tk="${d.tk}"]`:d.c?`[data-c="${d.c}"]`+(d.tabla?`[data-tabla="${d.tabla}"][data-i="${d.i}"]`:':not([data-tabla])'):'';};
 /* Lee la posición del cursor en un campo de texto corrido o, con pos, lo vuelve a poner ahí. */
 function cursor(el,pos=null){
  try{const s=window.getSelection();
   // [inicio, fin] de lo seleccionado, contado sobre todo el campo: un párrafo con datos tiene varios nodos.
   if(pos===null){if(!s.rangeCount||!el.contains(s.anchorNode)||!el.contains(s.focusNode))return null;return [[s.anchorNode,s.anchorOffset],[s.focusNode,s.focusOffset]].map(([n,o])=>{const r=document.createRange();r.selectNodeContents(el);r.setEnd(n,o);return r.toString().length;});}
   const de=p=>{const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n,u=null;while((n=w.nextNode())){const l=n.nodeValue.length;if(!n.parentElement.closest('[contenteditable=false]')){u=n;if(p<=l)return [n,Math.max(0,p)];}p-=l;}return u?[u,u.nodeValue.length]:[el,0];};
   s.setBaseAndExtent(...de(pos[0]),...de(pos[1]));}catch(x){}return null;
 }
 function pintarHoja(){
  const c=g('#frh-hoja');if(!c||!E)return;if(!c.firstChild)ULTIMO=null;
  const html=N.hoja(doc(),{modo:E.personalizar?'personalizar':'llenar',logo:logoDe({empresa:E.empresa})}),armazon=html.replace(/(<(?:span|div) class="(?:va|tk|bx)[^>]*>)[^<]*/g,'$1').replace(/ vacio"/g,'"').replace(/ aria-checked="\w+"/g,'');
  // Si sólo cambiaron datos se corrigen en su lugar: quien está escribiendo en la hoja no pierde el cursor.
  if(c.firstChild&&c._armazon===armazon){
   const nuevo=document.createElement('div');nuevo.innerHTML=html;const de=x=>[...x.querySelectorAll('.va,.tk,.bx')],a=de(c),b=de(nuevo);
   if(a.length===b.length){a.forEach((el,i)=>{const t=b[i].textContent,act=el===document.activeElement;
     // El campo con cursor también se pone al día si aún no se teclea en él; el cursor se queda donde estaba, contado desde el final.
     if((!act||el!==TOCADO&&(el.textContent||!el.dataset.tk))&&(el.textContent!==t||el.children.length)){const v=el.textContent,p=act?cursor(el)||[v.length,v.length]:null;el.textContent=t;
      // Si estaba vacío y se llenó solo, queda seleccionado: lo que se teclee lo reemplaza.
      if(act)cursor(el,v?p.map(q=>{const cola=v.slice(q);return t.endsWith(cola)?t.length-cola.length:q;}):[0,t.length]);}
     el.classList.toggle('vacio',b[i].classList.contains('vacio'));if(b[i].dataset.marca)el.setAttribute('aria-checked',b[i].getAttribute('aria-checked'));});return;}
  }
  const act=document.activeElement,foco=llave(act),cual=foco?[...c.querySelectorAll(foco)].indexOf(act):0,pos=foco?cursor(act):null,tocado=act===TOCADO,vacio=!act?.textContent;PINTANDO=true;try{c.innerHTML=html;}finally{PINTANDO=false;}c._armazon=armazon;
  for(const el of c.querySelectorAll('.va,.tx,.tk')){
   if(el.classList.contains('va')&&el.dataset.fijo||el.classList.contains('tk')&&(E.personalizar||el.dataset.tk==='empresa')){if(el.dataset.ph==='')el.dataset.ph=PH[el.dataset.c]||'Se llena solo';continue;}
   if(['fraccion','tipo_acta'].includes(el.dataset.tk)){el.dataset.ir=el.dataset.tk;el.title='Se cambia en Datos';continue;}
   try{el.contentEditable='plaintext-only';}catch(x){el.contentEditable='true';}
   el.setAttribute('role','textbox');el.spellcheck=false;
  }
  if(foco){const el=c.querySelectorAll(foco)[cual]||c.querySelector(foco);el?.focus();if(tocado)TOCADO=el;if(el&&pos!==null)cursor(el,!tocado&&vacio?[0,el.textContent.length]:pos);}
  // Se salió con Enter: el siguiente Tab sigue desde ese campo y no desde el primero de la hoja.
  else if(ULTIMO&&act===document.body){const el=c.querySelectorAll(ULTIMO[0])[ULTIMO[1]];if(el?.isContentEditable){PINTANDO=true;try{el.focus({preventScroll:true});el.blur();}finally{PINTANDO=false;}}}
 }
 function pintarEditor(conserva=false){
  const def=CATALOGO[E.clave],sinGuardar=!seGuarda(),y=conserva?g('.frh-lienzo')?.scrollTop:0,yp=conserva?g('#frh-panel')?.scrollTop:0,vista=conserva?raiz().dataset.vista:'';
  raiz().innerHTML=cabeza(`${E.clave==='RH-RES-00'||E.clave==='RH-ACTA'?'':E.clave+' · '}${def.corto}${E.plantilla?' · '+E.empresa.razon:E.w?' · '+(E.campos.trabajador||fullName(E.w)):''}`,true)+`
   <div class="frh-tabs"><button type="button" data-a="vista" data-k="datos">Datos</button><button type="button" data-a="vista" data-k="hoja">Documento</button></div>
   <div class="m-body frh-cuerpo"><div id="frh-panel" class="frh-panel"></div><div class="frh-lienzo"><div class="frh-papel" id="frh-hoja"></div></div></div>
   <div id="frh-conf" class="frh-conf" role="alertdialog" aria-label="Revisa antes de guardar" hidden></div>
   <div class="m-foot">${E.plantilla?`<button type="button" class="btn frh-izq" data-a="original">Volver al original</button><label class="frh-si"><input type="checkbox" id="frh-ambas"> También en la otra razón social</label><button type="button" class="btn dark" data-a="guardar-plantilla">💾 Guardar formato</button>`
    :`<button type="button" class="btn frh-izq${E.personalizar?' on':''}" data-a="personalizar" aria-pressed="${E.personalizar}">✎ Personalizar</button><span id="frh-est" class="frh-est" role="status"></span>${sinGuardar?'<button type="button" class="btn" data-a="salida" data-k="word">⬇ Word</button><button type="button" class="btn dark" data-a="salida" data-k="imprimir">🖨 Imprimir</button>'
     :'<button type="button" class="btn" data-a="salida" data-k="word">⬇ Guardar y bajar Word</button><button type="button" class="btn dark" data-a="salida" data-k="imprimir">🖨 Guardar e imprimir</button>'}`}</div>`;
  raiz().dataset.vista=vista||(E.plantilla||!def.panel.length?'hoja':'datos');
  pintarPanel();pintarHoja();estado();
  if(conserva){const l=g('.frh-lienzo'),p=g('#frh-panel');if(l)l.scrollTop=y||0;if(p)p.scrollTop=yp||0;}
 }
 function estado(){const c=g('#frh-est');if(!c||!E)return;const i=ORDEN.indexOf(E.clave),sig=CATALOGO[E.clave].grupo==='rescision'?ORDEN[i+1]:null;
  c.innerHTML=E.guardado&&!E.sucio?`✔ Guardado en Actas${sig&&CATALOGO[sig]?.grupo==='rescision'?` <button type="button" class="btn" data-a="formato" data-k="${sig}">Siguiente: ${sig} →</button>`:''}`:E.guardado?'Cambios sin guardar':'';}
 const ensuciar=()=>{if(!E)return;confirmar(null);if(!E.sucio){E.sucio=true;estado();}};
 function refrescar(){recalcular();pintarHoja();pintarPanel();}

 /* ---------- Escribir en la hoja ---------- */
 /* Dato del panel que es dueño de un campo de la hoja: lo escrito en la hoja cambia ese mismo dato, no una copia. */
 const dueno=k=>(E.clave==='RH-ACTA'&&{hechos:'relato',motivo:'motivo',sancion:'sancion'}[k])||{lugar_limite:'lugar_limite',domicilio:'domicilio',forma_pago:'forma_pago'}[k]||'';
 /* Texto de un elemento editable; las fichas de datos dentro de un texto fijo vuelven a su marcador. */
 function leer(el){
  let s='';for(const n of el.childNodes){
   if(n.nodeType===3){s+=n.nodeValue;continue;}if(n.nodeType!==1)continue;
   if(n.dataset?.tk){s+='{'+n.dataset.tk+'}';continue;}
   const t=n.tagName;if(t==='BR'){s+='\n';continue;}
   if((t==='DIV'||t==='P')&&s&&!s.endsWith('\n'))s+='\n';s+=leer(n);
  }
  return N.texto(s,LARGO);
 }
 const sinCola=t=>t.replace(/\n+$/,'');
 function espejo(k,v,origen){for(const el of gg(`#frh-hoja [data-c="${k}"]`))if(el!==origen&&!el.dataset.tabla&&el.textContent!==v)el.textContent=v;
  for(const el of gg(`#frh-hoja [data-tk="${k}"]`))if(el!==origen)el.textContent=v.trim()||N.BLANCO[k]||'';}
 function alEscribir(ev){
  const el=ev.target,d=el.dataset||{};TOCADO=el;if(!E&&el.id==='frh-q'){SEL.q=el.value;return pintarResultados();}
  if(!E)return;
  if(d.p&&el.tagName==='TEXTAREA'){E.op[d.p]=el.value;ensuciar();recalcular();espejo('hechos',E.campos.hechos||'',null);return;}
  if(!el.isContentEditable&&!d.c&&!d.t&&!d.tk)return;
  if(d.c||d.t||d.tk)ensuciar();
  if(d.tabla){
   const t=E.tablas[d.tabla]||(E.tablas[d.tabla]=d.tabla==='faltas'?[]:N.filasDe(N.componer(E.clave,ajustes()).bloques.find(b=>b.datos===d.tabla),{}).map(x=>({...x}))),i=Number(d.i);while(t.length<=i)t.push({});
   const v=sinCola(leer(el));
   if(E.plantilla){if(d.c==='concepto'){const id=N.componer(E.clave,ajustes()).bloques.find(b=>b.datos===d.tabla).id;t[i].concepto=v;E.aj.filas={...obj(E.aj.filas),[id]:t.map(r=>({k:r.k||'',concepto:r.concepto||''}))};}return;}
   const r=t[i];r[d.c]=v;r._m={...obj(r._m),[d.c]:true};
   if(d.tabla==='faltas'&&d.c==='fecha'){const f=soloFecha(v);if(r._c&&valida(r.f)&&!r._o)r._o=r.f;if(f)r.f=f;else delete r.f;r._c=E.oficial.has(f);if(r._o===f)delete r._o;}
   if(d.tabla==='finiquito'){if(d.c!=='concepto')r._t=E.iso.terminacion;if(['per','ded'].includes(d.c))delete r._p;for(const [k,x] of Object.entries(totales()))if(!esManual(k)){E.campos[k]=x;espejo(k,x,null);}}
   return;
  }
  if(d.t){E.aj.t={...obj(E.aj.t),[d.t]:sinCola(leer(el))};if(['nyf','enc'].includes(d.t))for(const o of gg(`#frh-hoja [data-t="${d.t}"]`))if(o!==el)o.textContent=E.aj.t[d.t];return;}
  const k=d.c||d.tk;if(!k)return;const v=sinCola(leer(el));E.campos[k]=v;
  if(E.plantilla){const f={...obj(E.aj.v)};if(v.trim())f[k]=v;else delete f[k];E.aj.v=f;}
  else if(dueno(k)){E.op[dueno(k)]=v;if(k==='forma_pago')E.iso.pago='';}
  else if(k in E.pers)E.pers[k]=v;
  else aMano(k);
  espejo(k,v,el);
 }
 /* Una fecha corregida en la hoja cambia la fecha del documento, igual que en el panel. */
 function desdeHoja(k){
  const t=String(E.campos[k]||'');
  if(k==='forma_pago'){const m=/^(.*?)[,\s]*(\d{1,2}\/\d{1,2}\/\d{4})\s*$/.exec(t),f=m&&soloFecha(m[2]);if(f){E.op.forma_pago=m[1].trim();E.iso.pago=f;}return;}
  if(!esManual(k))return;
  // «Lunes a viernes de … ; sábado de …»: es el mismo horario de Datos y llega a los renglones y a los hechos.
  if(k==='jornada'){const m=/^\s*lunes a viernes de (.+?)(?:\s*(?:[;,]|\sy)\s*s[áa]bados? de (.+?))?\s*\.?\s*$/i.exec(t);if(m&&!/s[áa]bado/i.test(m[1])){delete E.manual.jornada;aplicar('lv',m[1].trim());aplicar('sab',(m[2]||'').trim());}return;}
  if(k==='hora_limite'){const m=/^\s*(\d{1,2})[:.](\d\d)\s*$/.exec(t);if(m&&+m[1]<24&&+m[2]<60)aplicar(k,m[1].padStart(2,'0')+':'+m[2]);return;}
  if(k in FECHA_HOJA){const f=soloFecha(t),q=k==='desde'?'hasta':k,v=f&&k==='desde'?mas(f,29):f;if(!f)return;if(E.iso[q]!==v)aplicar(q,v);else delete E.manual[k];return;}
  if(k==='fechahora'||k==='lugarfecha'){const l=fechasEn(t);if(l.length===1)E.iso.fecha=l[0];return;}
  if(k==='periodo'){const l=fechasEn(t);if(l.length===2&&entre(l[0],l[1])===29){if(l[1]!==E.iso.hasta)aplicar('hasta',l[1]);else delete E.manual.periodo;}}
 }
 function alSalir(ev){
  if(PINTANDO)return;TOCADO=null;const el=ev.target,d=el.dataset||{},ll=llave(el);ULTIMO=ll?[ll,gg('#frh-hoja '+ll).indexOf(el)]:null;
  // Año tecleado con dos dígitos (05/01/27): el navegador lo entrega como 0027.
  if(E&&el.type==='date'&&el.value&&el.value<'2000'){const y=Number(el.value.slice(0,4));
   if(y>=10&&y<100){el.value=2000+y+el.value.slice(4);if(d.p){ensuciar();aplicar(d.p,el.value);despues();}}
   else{el.value=d.p?E.iso[d.p]||'':'';toast('Revisa el año de la fecha: escríbelo con cuatro dígitos.','err');}return;}
  if(!E||!(d.c||d.t||d.tk))return;
  // Un campo vaciado queda sin nodos para que vuelva a pintarse su renglón.
  if(d.tk&&!el.textContent.trim())el.textContent=N.BLANCO[d.tk]||'';
  if(d.c&&!el.textContent.trim()&&el.childNodes.length)el.textContent='';
  if(d.t||E.plantilla)return;
  const r=d.tabla?E.tablas[d.tabla]?.[Number(d.i)]:null;
  if(d.tabla==='faltas'&&d.c==='fecha'){if(valida(r?.f)){if(r._m)delete r._m.fecha;enCalendario(r.f);E.desmarcadas.delete(r.f);if(valida(r._o)&&r._o!==r.f)E.desmarcadas.add(r._o);completarFila(r);}
   // Sin fecha, los textos que puso el sistema ya no hablan de ningún día; sólo queda lo que alguien escribió.
   else if(r&&!String(r.fecha||'').trim()){if(valida(r._o))E.desmarcadas.add(r._o);const m=obj(r._m);for(const k of ['jornada','medio','aviso','justificante','observa'])if(!m[k])delete r[k];if(!['jornada','medio','aviso','justificante','observa'].some(k=>String(r[k]||'').trim()))for(const k of Object.keys(r))delete r[k];}}
  else if(d.tabla==='finiquito'&&['per','ded'].includes(d.c)){const n=numero(r?.[d.c]);if(n!==null)r[d.c]=money(n);}
  else if(!d.tabla){const k=d.c||d.tk,n=['total_per','total_ded','neto','salario'].includes(k)?numero(E.campos[k]):null;
   // Escribir el mismo total que ya salía no lo deja fijo.
   if(n!==null){E.campos[k]=money(n);if(totales()[k]===E.campos[k])delete E.manual[k];}desdeHoja(k);}
  recalcular();despues();
 }
 /* Al entrar a un dato vacío dentro de un párrafo se quitan sus rayas para escribir encima. */
 function alEntrar(ev){if(PINTANDO)return;const el=ev.target,k=el.dataset?.tk;
  // Con Tab se reemplaza el dato, como en cualquier campo; con ratón o dedo el cursor queda donde se tocó.
  if(E&&TAB&&el.isContentEditable&&(el.dataset.c||k)&&!el.classList.contains('ap')&&el.textContent)window.getSelection().selectAllChildren(el);
  if(E&&k&&el.textContent===N.BLANCO[k]&&el.isContentEditable){el.textContent='';setTimeout(()=>{const s=window.getSelection?.();if(s&&document.activeElement===el&&!el.contains(s.focusNode))s.collapse(el,0);},0);}}
 function alTeclear(ev){
  const el=ev.target,d=el.dataset||{};
  if(ev.key==='Enter'&&el.id==='frh-q'){ev.preventDefault();g('#frh-res .frh-op')?.click();return;}
  if(ev.key==='Enter'&&(d.c||d.tk)&&!el.classList.contains('ap')){ev.preventDefault();el.blur();}
  if((ev.key===' '||ev.key==='Enter')&&d.marca){ev.preventDefault();marcar(el);}
 }
 function alPegar(ev){
  const el=ev.target.closest?.('[contenteditable]');if(!el||el.contentEditable==='plaintext-only'||!raiz()?.contains(el)||el.closest('input,textarea'))return;
  ev.preventDefault();const t=N.texto((ev.clipboardData||window.clipboardData)?.getData('text/plain')||'',LARGO);document.execCommand('insertText',false,t);
 }
 function marcar(el){const k=el.dataset.marca;E.marcas[k]=!E.marcas[k];E.manual['m:'+k]=true;el.textContent=E.marcas[k]?'☒':'☐';el.setAttribute('aria-checked',String(!!E.marcas[k]));ensuciar();}

 /* ---------- Panel de datos ---------- */
 /* Al cambiar un dato en el panel, el campo que sale directamente de él deja de estar «a mano». Los textos que juntan varios datos
    (hechos, anexos, personas que intervienen) se respetan y se avisa si quedaron desfasados. */
 const DESMANUAL={lv:[],sab:[],fecha:['fecha','fechahora','lugarfecha'],hora:['fechahora'],cargo:[],constato:[],medio:[],pago:[],fraccion:['fraccion'],hasta:['periodo','desde','hasta']};
 function aplicar(k,v){
  for(const c of DESMANUAL[k]||[k]){
   // La ciudad o el texto escritos junto a la fecha se conservan: sólo cambia la fecha.
   if(k==='fecha'&&c!=='fecha'&&esManual(c)){if(valida(v)&&fechasEn(E.campos[c]).length===1)E.campos[c]=E.campos[c].replace(new RegExp(FECHA_TXT,'i'),larga(v));continue;}
   delete E.manual[c];}
  if(k in E.iso){
   E.iso[k]=v;
   if(k==='limite')E.manual['i:limite']=true;
   if(k==='fecha'&&valida(v)&&!E.manual['i:limite'])E.iso.limite=habiles(v,3);
   if(k==='hasta'&&valida(v)){ventana(v);if(E.clave!=='RH-RES-02')enVentana();}
   if(k==='terminacion'&&valida(v)&&E.clave==='RH-RES-05')pedirFiniquito();
  }else if(k in E.pers)E.pers[k]=v;
  else E.op[k]=v;
  const solo={medio:['medio'],lv:['jornada'],sab:['jornada']}[k];if(solo)for(const r of filasFaltas())completarFila(r,solo);
  recalcular();
 }
 function alCambiar(ev){
  const el=ev.target,d=el.dataset||{};if(!E)return;
  if(d.op){E.aj[d.op]=!!el.checked;ensuciar();return pintarHoja();}
  if(d.falta){if(el.checked)poner(d.falta);else quitar(d.falta);ensuciar();recalcular();return pinta();}
  if(!d.p)return;const k=d.p,v=el.value;
  // Chrome avisa con cada dígito de una fecha (0002, 0020, 0202…): hasta que el año está completo no cambia nada.
  if(el.type==='date'&&v&&(!valida(v)||v<'2000'))return;
  ensuciar();aplicar(k,v);if(k==='fraccion')return refrescar();despues();
 }

 /* ---------- Botones ---------- */
 const nuevoId=()=>'x'+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36);
 /* Sube o baja un párrafo agregado un lugar entre lo que se ve; cada agregado queda anclado a lo que tiene justo arriba. */
 function mover(id,paso){
  const a=ajustes(),v=N.componer(E.clave,a,E.campos).bloques.filter(b=>!b.oculto&&!b.omitido).map(b=>b.id),i=v.indexOf(id),j=i+paso;if(i<0||j<1||j>=v.length)return;
  [v[i],v[j]]=[v[j],v[i]];const de=new Map(a.x.map(x=>[x.id,x])),puestos=v.map((k,n)=>de.has(k)?{...de.get(k),tras:v[n-1]||''}:null).filter(Boolean),ya=new Set(puestos.map(x=>x.id));
  E.aj.x=[...a.x.filter(x=>!ya.has(x.id)),...puestos];
 }
 async function alClic(ev){
  const b=ev.target.closest?.('button,[data-marca],[data-ir]');if(!b||!raiz()?.contains(b))return;const d=b.dataset;
  if(d.ir){if(E&&!E.personalizar){raiz().dataset.vista='datos';g('#frh-'+d.ir)?.focus();}return;}
  if(d.marca){if(E&&!E.plantilla)marcar(b);return;}
  if(d.a!=='vista'&&d.a!=='revisar'&&ocupado())return;
  if(E&&(d.ocultar||d.mostrar)){const k=d.ocultar||d.mostrar;E.aj.o={...obj(E.aj.o),[k]:d.ocultar?1:0};ensuciar();pintarHoja();return pintarPanel();}
  if(E&&d.renglon){const c=N.componer(E.clave,ajustes()).bloques.find(x=>x.id===d.id);E.aj.n={...obj(E.aj.n),[d.id]:Math.max(0,Math.min(40,(c?.n??2)+Number(d.renglon)))};ensuciar();return pintarHoja();}
  if(E&&d.mover){mover(d.id,Number(d.mover));ensuciar();return pintarHoja();}
  if(E&&d.fila){
   const blo=N.componer(E.clave,ajustes()).bloques.find(x=>x.datos===d.tabla),t=E.tablas[d.tabla]||(E.tablas[d.tabla]=N.filasDe(blo,E.tablas).map(x=>({...x})));
   if(d.fila==='1'){if(d.tabla==='faltas')while(t.length<(blo.min||0))t.push({});t.push(blo.filas?{k:'',concepto:''}:{});}
   else{
    // Los renglones vacíos que completan la tabla no son datos: quitar «el último» no debe llevarse una falta real.
    if(!blo.filas&&t.length<=(blo.min||0)){const u=t[t.length-1];if(t.length<(blo.min||0)||!u||!Object.keys(u).some(k=>k[0]!=='_'&&String(u[k]??'').trim()))return toast('Los renglones vacíos son parte del formato. Para quitar una falta, desmárcala en Datos.');}
    const u=t[t.length-1];if(!u)return;
    if(['fecha','jornada','aviso','justificante','observa','ident','estado','ok','base','per','ded'].some(k=>String(u[k]??'').trim())&&!confirm(`¿Quitar el último renglón${valida(u.f)?` (${corta(u.f)})`:u.concepto?` (${u.concepto})`:''}?`))return;
    if(d.tabla==='faltas'&&valida(u.f)&&t.filter(x=>x.f===u.f).length===1)quitar(u.f);else t.pop();
   }
   if(E.plantilla&&blo.filas)E.aj.filas={...obj(E.aj.filas),[blo.id]:t.map(r=>({k:r.k||'',concepto:r.concepto||''}))};
   ensuciar();return refrescar();}
  const A={
   cerrar,lista:()=>{if(E?.sucio&&!confirm('Hay cambios sin guardar en el formato. ¿Volver y descartarlos?'))return;const eraPlantilla=E?.plantilla;E=null;turno++;if(eraPlantilla)return verPlantillas();SEL.clave=null;pintarLista();},
   trabajador:()=>{SEL.wid=d.id;const w=lista().find(x=>x.id===d.id);if(SEL.clave)return editar({...w},SEL.clave,SEL.opciones);pintarLista();},
   otro:()=>{SEL.wid=null;SEL.q='';SEL.opciones={};pintarLista();},
   // «Siguiente» sigue con la misma persona aunque ya no esté en la lista del centro, y con la fecha y la causa de la baja.
   formato:()=>{const w=lista().find(x=>x.id===(E?.w?.id||SEL.wid))||E?.w||null,op=obj(SEL.opciones);SEL.clave=d.k;return editar(w?{...w,...obj(op.ficha)}:null,d.k,op);},
   corregir:()=>corregir(d.id),imprimir:()=>documento(actas().find(a=>a.id===d.id)),
   paquete:()=>paquete(SEL.wid,'imprimir'),'paquete-word':()=>paquete(SEL.wid,'word'),
   plantillas:()=>verPlantillas(),codigo:()=>{SEL.codigo=d.k;pintarPlantillas();},plantilla:()=>editarPlantilla(d.k),
   vista:()=>{raiz().dataset.vista=d.k;},
   personalizar:()=>{E.personalizar=!E.personalizar;if(E.personalizar)raiz().dataset.vista='hoja';pintarEditor(true);},
   'agregar-falta':()=>{const c=g('#frh-nueva'),f=c?.value;if(!valida(f)||f<'2000')return toast('Indica la fecha de la falta.','err');if(f>E.iso.fecha)return toast('La falta no puede ser posterior al documento.','err');
    enCalendario(f);poner(f);if(!valida(E.iso.hasta)||f>E.iso.hasta)ventana(f);c.value='';ensuciar();recalcular();pinta();},
   redactar:()=>{delete E.manual.hechos;ensuciar();recalcular();pinta();},
   recalcular:()=>{for(const r of E.tablas.finiquito||[]){delete r._m;delete r._t;}for(const k of ['total_per','total_ded','neto'])delete E.manual[k];ensuciar();pedirFiniquito();sincronizarPanel();},
   prima:()=>{if(E.fin?.cargando||!sumarPrima())return;ensuciar();recalcular();pinta();},
   revisar:()=>confirmar(null),
   mas:()=>{const id=nuevoId(),antes=E.aj.x,vis=N.componer(E.clave,ajustes(),E.campos).bloques.filter(x=>!x.oculto&&!x.omitido),fi=vis.findIndex(x=>['firmas','pie'].includes(x.tipo)),tras=vis[(fi<0?vis.length:fi)-1]?.id||'';
    E.aj.x=[...ajustes().x,{id,tipo:d.k,tras,t:{parrafo:'Escribe aquí el texto.',apartado:'TÍTULO DEL APARTADO:',dato:'Nuevo dato',firma:'Cargo o calidad'}[d.k]}];pintarHoja();
    const el=g(`#frh-hoja [data-t="${id}"]`);if(!el){if(antes)E.aj.x=antes;else delete E.aj.x;pintarHoja();return toast(`Este formato no tiene a la vista ${d.k==='firma'?'el bloque de firmas':'la tabla de datos'}. Agrega un párrafo o un apartado.`,'err');}
    ensuciar();pintarPanel();raiz().dataset.vista='hoja';if(el){el.scrollIntoView?.({block:'center'});el.focus();}},
   descartar:()=>{if(!confirm(`¿Quitar los cambios de texto y diseño ${E.guardado?'que hiciste desde que abriste este documento':'de este documento'}? Los datos se conservan.`))return;E.aj={};ensuciar();pintarEditor(true);},
   original:()=>{if(!confirm('¿Volver este formato al original? Se guarda al tocar «Guardar formato».'))return;E.aj={};E.campos={fraccion:'X'};E.tablas={};ensuciar();pintarEditor(true);},
   siempre:()=>usarSiempre(),'guardar-plantilla':()=>guardarFormato(),
   salida:()=>salida(d.k,!!d.si)};
  if(/^(no)?contar:/.test(d.a||'')){const l=d.a.split(':')[1].split(','),si=d.a[0]==='c';for(const r of filasFaltas())if(l.includes(r.f)){r._n=si?citada(r.f,3000):'';r._k=new Date().toISOString();}ensuciar();recalcular();return pinta();}
  if(String(d.a).startsWith('dejar:')){aMano(d.a.slice(6));ensuciar();return pinta();}
  if(String(d.a).startsWith('soltar:')){const k=d.a.slice(7);delete E.manual[k];ensuciar();recalcular();return pinta();}
  if(A[d.a]){ev.preventDefault();return A[d.a]();}
 }
 async function paquete(wid,k){
  const sel=delExpediente(wid).sort((a,b)=>ORDEN.indexOf(a.detalle.formato)-ORDEN.indexOf(b.detalle.formato)||reciente(b,a));
  if(!sel.length)return;const nombre='EXPEDIENTE '+nombreDe(sel[0]),hojas=sel.map(docDe);
  if(k==='word')return bajarWord(hojas,nombre).catch(x=>toast(x.message,'err'));
  const win=abrirVentana();if(win)escribir(win,hojas,nombre);
 }
 /* Ningún dato del trabajador se queda en el formato de la empresa, aunque se haya escrito con acentos o en otro orden. */
 function paraEmpresa(aj){
  const w=E.w||{},r=structuredClone(N.compactar(E.clave,aj)),palabras=t=>plano(t).replace(/[^A-Z0-9Ñ]+/g,' ').split(' ').filter(p=>p.length>2);
  const ap=[w.primer_apellido,w.segundo_apellido].map(palabras).filter(l=>l.length),nom=palabras(w.nombres),claves=[w.curp,w.nss,w.rfc].map(x=>plano(x).replace(/[^A-Z0-9]/g,'')).filter(x=>x.length>9);
  const textos=[...Object.values(obj(r.t)),...(r.x||[]).map(x=>x.t),...Object.values(obj(r.filas)).flat().map(f=>f.concepto)];
  for(const t of textos){const s=new Set(palabras(t)),junto=plano(t).replace(/[^A-Z0-9]/g,'');
   if(ap.some(l=>l.every(p=>s.has(p)))&&nom.some(p=>s.has(p))||claves.some(k=>junto.includes(k))||mayus(E.campos.trabajador)&&mayus(t).includes(mayus(E.campos.trabajador)))throw Error(`Este texto lleva el nombre o un dato del trabajador: «${recorta(String(t),70)}». Quítalo antes de usarlo siempre.`);}
  delete r.v;return r;
 }
 const NOMBRE_EMP=c=>c==='JIRE'?'JIRE':'PLATINUM';
 async function usarSiempre(){
  if(GUARDANDO)return;let r;try{r=paraEmpresa(ajustes());}catch(x){return toast(x.message,'err');}
  const e0=E,cod=E.empresa.codigo,cl=E.clave,v=N.compactar(cl,plantilla(cod,cl)).v;if(v)r.v=v;
  // Un documento guardado lleva el formato de su fecha: si el de la empresa cambió después, se dice antes de reemplazarlo.
  const sinV=a=>{const x=N.compactar(cl,a);delete x.v;return x;},distinto=!!E.guardado&&!igual(sinV(plantilla(cod,cl)),sinV(E.base));
  const nombres=l=>(l||[]).map(x=>String(x.concepto||'').trim()).filter(Boolean),fijas=N.componer(cl,ajustes()).bloques.find(b=>b.datos==='bienes'),fuera=!!fijas&&!!E.tablas.bienes&&!igual(nombres(E.tablas.bienes),nombres(N.filasDe(fijas,{})))||(E.tablas.finiquito||[]).some(x=>obj(x._m).concepto);
  if(!confirm((distinto?`El formato vigente de ${cl} en ${E.empresa.razon} es distinto del que lleva este documento. Si continúas, se reemplaza completo con el diseño y los textos de este documento. ¿Reemplazarlo?`:`¿Usar siempre este diseño y estos textos de ${cl} en ${E.empresa.razon}?`)+' Los documentos ya guardados no cambian.'+(fuera?' Los renglones que agregaste, quitaste o renombraste en la tabla no se incluyen: hazlo en ⚙ Personalizar formatos.':'')))return;
  GUARDANDO=Date.now();try{await guardarPlantilla(cod,cl,r,E.revision);toast('Listo: así saldrán los próximos documentos.','ok');if(E===e0){E.revision=revisionDe(cod,cl);E.base=N.limpiar(r);E.aj={};pintarEditor(true);}}
  catch(x){toast(x.dudoso?x.message:'No se guardó el formato: '+x.message,'err');}finally{GUARDANDO=0;}
 }
 async function guardarFormato(){
  if(GUARDANDO||!E?.plantilla)return;const e0=E,r=N.compactar(E.clave,E.aj),cl=E.clave,cod=SEL.codigo,otra=cod==='JIRE'?'PLATINUM':'JIRE',ambas=!!g('#frh-ambas')?.checked,ya=[];
  if(ambas&&Object.keys(N.compactar(cl,plantilla(otra,cl))).length&&!confirm(`${NOMBRE_EMP(otra)} ya tiene su propio diseño de ${cl} y se va a reemplazar. ¿Continuar?`))return;
  GUARDANDO=Date.now();
  try{for(const c of ambas?[cod,otra]:[cod]){await guardarPlantilla(c,cl,r,e0.revisiones[c]);e0.revisiones[c]=revisionDe(c,cl);ya.push(NOMBRE_EMP(c));}
   toast('Formato guardado'+(ambas?' en las dos razones sociales.':'.'),'ok');if(E===e0){E=null;turno++;pintarPlantillas();}}
  catch(x){toast(ya.length?`Se guardó en ${ya.join(' y ')}; en ${NOMBRE_EMP(otra)}${x.dudoso?'':' no'}: ${x.message}`:x.dudoso?x.message:'No se guardó el formato: '+x.message,'err');}finally{GUARDANDO=0;}
 }

 /* ---------- Guardar ---------- */
 function registro(){
  const lleva=CATALOGO[E.clave].panel.includes('testigos'),c=E.campos,fs=elegidas(),lf=unir(fs.map(corta)),X=E.clave==='RH-RES-04'&&c.fraccion==='X';
  const motivo={'RH-RES-01':`${fs.length} FALTA(S) DE ASISTENCIA: ${lf}`,'RH-RES-02':`INASISTENCIA: ${lf}`,'RH-RES-03':`ACLARACIÓN DE INASISTENCIAS: ${lf}`,'RH-RES-04':`RESCISIÓN ART. 47, FRACCIÓN ${c.fraccion||'—'}${X?': '+lf:''} · EFECTIVA ${c.efectiva||'—'}`,
   'RH-RES-05':`FINIQUITO · NETO ${c.neto?'$'+c.neto:'EN BLANCO'}`,'RH-RES-06':'ENTREGA DE BIENES Y DOCUMENTOS','RH-RES-07':'CONTROL DEL EXPEDIENTE','RH-ACTA':mayus(c.motivo)}[E.clave];
  const desc=E.clave==='RH-RES-05'?`Percepciones $${c.total_per||'—'}, deducciones $${c.total_ded||'—'}, neto $${c.neto||'—'}. Terminación ${c.terminacion||'—'}.`:String(c.hechos||c.total||c.pendientes||'').trim();
  const detalle={formato:E.clave,version:CATALOGO[E.clave].v,empresa:{codigo:E.empresa.codigo,razon:E.empresa.razon,rfc:E.empresa.rfc,domicilio:E.empresa.domicilio,rp:E.empresa.rp},campos:E.campos,tablas:E.tablas,marcas:E.marcas,ajustes:N.compactar(E.clave,ajustes()),op:E.op,pers:E.pers,iso:E.iso,manual:E.manual};
  return {tipo:E.clave==='RH-ACTA'?E.op.tipo_acta:CATALOGO[E.clave].tipo,fecha:E.iso.fecha,motivo:motivo.slice(0,500),descripcion:desc,sancion:E.clave==='RH-ACTA'?mayus(c.sancion):'',testigo1:lleva?mayus(c.testigo1):'',testigo2:lleva?mayus(c.testigo2):'',detalle:structuredClone(detalle)};
 }
 async function guardar(){
  if(E.guardado&&!E.sucio)return;
  const e0=E,rec=registro();markWrite();let r;
  const cambia=v=>sb.from('actas').update({...rec,actualizado_por:USER.email}).eq('id',id).eq('updated_at',v).select();
  // El documento lleva su id desde el primer intento: si la respuesta se pierde, volver a guardar no lo duplica.
  const id=e0.guardado?.id||(e0.nuevoId||=typeof _uuid==='function'?_uuid():globalThis.crypto?.randomUUID?.()),intentos=e0.intentos||(e0.intentos=[]);let ajeno=false;intentos.push(rec.detalle);
  if(e0.guardado)r=await cambia(e0.guardado.updated_at);
  else r=await sb.from('actas').insert({...(id?{id}:{}),trabajador_id:e0.w.id,obra_id:e0.w.obra_id,...rec,creado_por:USER.email}).select();
  // Sin respuesta clara se relee el registro antes de decir que no se guardó o que lo cambió otra persona.
  if(id&&(r.error?!r.error.code||r.error.code==='23505':!r.data?.length)){
   const q=await sb.from('actas').select('*').eq('id',id).maybeSingle(),f=q.data;
   if(q.error)throw Object.assign(Error('No se pudo confirmar si se guardó. Revisa tu conexión y vuelve a guardar: no se va a duplicar.'),{dudoso:true});
   if(f&&igual(f.detalle,rec.detalle))r={data:[f]};
   // Sólo se escribe encima de un intento propio que sí llegó; si un documento nuevo ya tiene otra cosa, alguien más lo corrigió.
   else if(f&&intentos.some(x=>igual(f.detalle,x)))r=await cambia(f.updated_at);
   else if(f&&!e0.guardado){ajeno=true;r={data:[]};if(OBRA?.id===f.obra_id&&Array.isArray(ACTAS)&&!ACTAS.some(x=>x.id===f.id))ACTAS.push(f);}
  }
  if(r.error)throw Error(r.error.message);
  const f=r.data?.[0];if(!f)throw Error(e0.guardado||ajeno?'Otra persona cambió este documento mientras lo tenías abierto. Ciérralo y ábrelo de nuevo desde la lista.':'La base no devolvió el documento guardado.');
  e0.intentos=null;
  if(OBRA?.id===f.obra_id&&Array.isArray(ACTAS)){const i=ACTAS.findIndex(x=>x.id===f.id);if(i>=0)ACTAS[i]=f;else ACTAS.push(f);}
  if(E===e0){E.guardado={id:f.id,updated_at:f.updated_at,fs:(rec.detalle.tablas.faltas||[]).map(r=>r.f).filter(valida)};E.sucio=JSON.stringify(orden(registro().detalle))!==JSON.stringify(orden(rec.detalle));estado();}
  if(typeof renderActasView==='function')renderActasView();
 }
 /* Pregunta dentro de la misma ventana. El confirm() del navegador no sirve aquí: Chrome lo contesta solo que «no» cuando la
    pestaña de impresión ya está al frente, y bloquea esa pestaña si se abre después de preguntar. */
 let PREGUNTA='';
 function confirmar(k,rojos=[]){
  const c=g('#frh-conf');PREGUNTA=k?rojos.join('\n'):'';if(!c)return;c.hidden=!k;
  c.innerHTML=k?`<b>Revisa antes de ${seGuarda()?'guardar':'imprimir'}</b><ul>${rojos.map(t=>`<li>${e(t)}</li>`).join('')}</ul><div><button type="button" class="btn" data-a="revisar">Volver a revisar</button><button type="button" class="btn dark" data-a="salida" data-k="${e(k)}" data-si="1">${seGuarda()?'Guardar':k==='word'?'Bajar':'Imprimir'} de todos modos</button></div>`:'';
  if(k)c.querySelector('[data-a=revisar]')?.focus?.();
 }
 async function salida(k,aceptado=false){
  if(!E||ocupado())return;if(GUARDANDO&&GUARDA===E)return toast('Este documento todavía se está guardando.');const libre=!seGuarda(),pendiente=libre||!E.guardado||E.sucio;
  if(E.clave==='RH-RES-05'&&E.fin?.cargando)return toast('Espera a que termine de leerse el cálculo de prestaciones.','err');
  if(pendiente){
   const falta=libre?'':bloqueo();if(falta){confirmar(null);return toast(falta,'err');}
   const rojos=avisos().filter(a=>a[0]==='rojo').map(a=>a[1]);
   if(rojos.length&&!(aceptado&&PREGUNTA===rojos.join('\n')))return confirmar(k,rojos);
  }
  confirmar(null);
  // La ventana se abre dentro del clic; si el guardado falla, se cierra. Se imprime la copia que se guarda, no lo que haya después.
  const win=k==='imprimir'?abrirVentana():null;if(k==='imprimir'&&!win)return;
  const d=structuredClone(doc()),nombre=nombreArchivo(E.clave,E.campos.trabajador,libre?'':E.iso.fecha);let guardado=false;
  const sello=GUARDANDO=Date.now();GUARDA=E;gg('.m-foot .btn').forEach(b=>{b.disabled=true;});
  try{
   if(!libre){await guardar();guardado=true;}
   if(win)escribir(win,[d],nombre);else await bajarWord([d],nombre);
   if(!libre)toast('Guardado en Actas.','ok');
  }catch(x){win?.close();toast(guardado?`Se guardó en Actas, pero no se pudo ${win?'imprimir':'bajar el Word'}: ${x.message}`:libre?'No se pudo preparar el documento: '+x.message:x.dudoso?x.message:'No se guardó: '+x.message,'err');}
  finally{if(GUARDANDO===sello){GUARDANDO=0;GUARDA=null;gg('.m-foot .btn').forEach(b=>{b.disabled=false;});}}
 }

 /* ---------- Estilos ---------- */
 function estilos(){
  if(document.getElementById('frh-css'))return;const s=document.createElement('style');s.id='frh-css';s.textContent=N.CSS_HOJA+`
.modal.frh-modal{height:94dvh;max-height:94dvh;display:flex;flex-direction:column;overflow:hidden;margin-bottom:0}
.frh{display:flex;flex-direction:column;flex:1;min-height:0}
.frh .m-head,.frh .m-foot{position:static;flex:0 0 auto}.frh .m-head{flex-wrap:nowrap}.frh .m-head h2{min-width:0;flex:1;overflow-wrap:anywhere;line-height:1.3}.frh .m-body{flex:1;min-height:0;overflow:auto}
.frh .m-foot{align-items:center}.frh .frh-izq{margin-right:auto}.frh .btn.on{background:var(--navy);color:#fff;border-color:var(--navy)}
.frh-volver{padding:6px 11px}.frh-esp{color:var(--mut);font-size:12.5px;margin:0 0 10px}.frh small{color:var(--mut);font-size:11.5px}
.frh-h{font-size:13.5px;margin:18px 0 9px}.frh-busca{max-width:620px}.frh-busca input{font-size:15px;padding:11px 12px}
.frh-op{display:flex;flex-direction:column;gap:1px;width:100%;text-align:left;background:var(--card);color:var(--txt);border:0;border-bottom:1px solid var(--line);padding:9px 8px;min-height:44px}.frh-op:hover,.frh-op:focus-visible{background:var(--hover)}.frh-op b{font-size:13.5px}.frh-op span{font-size:12px;color:var(--mut)}
.frh-quien{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between;border:1px solid var(--border);border-radius:9px;padding:11px 14px;background:var(--head-bg)}.frh-quien b{display:block;font-size:15px}.frh-quien span{font-size:12.5px;color:var(--mut)}
.frh-tars{display:grid;grid-template-columns:repeat(auto-fill,minmax(262px,1fr));gap:10px}
.frh-tar{border:1px solid var(--border);border-radius:9px;background:var(--card);display:flex;flex-direction:column;overflow:hidden}.frh-tar.hecho{border-color:var(--green)}
.frh-ir{flex:1;text-align:left;background:none;border:0;color:var(--txt);padding:12px 13px;display:flex;flex-direction:column;gap:4px;min-height:44px}.frh-ir:hover:not(:disabled),.frh-ir:focus-visible{background:var(--hover)}.frh-ir:disabled{opacity:.55;cursor:not-allowed}.frh-ir b{font-size:13.5px;line-height:1.3}
.frh-k{font-size:10.5px;font-weight:700;letter-spacing:.5px;color:var(--mut)}
.frh-hecho{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:7px 11px;border-top:1px solid var(--line);font-size:11.5px}.frh-hecho span{margin-right:auto;color:var(--green);font-weight:600}.frh-hecho .btn{padding:4px 9px;font-size:11.5px}
.frh-seg{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}.frh-seg button{border:1px solid var(--border);background:var(--card);color:var(--txt);border-radius:8px;padding:10px 14px;font-weight:600;font-size:12.5px;min-height:44px}.frh-seg button.on{background:var(--navy);color:#fff;border-color:var(--navy)}
.frh .frh-cuerpo{display:grid;grid-template-columns:332px minmax(0,1fr);padding:0;overflow:hidden}
.frh-panel{overflow:auto;padding:14px 15px 22px;border-right:1px solid var(--border);display:flex;flex-direction:column;gap:12px}
.frh-panel fieldset{border:1px solid var(--border);border-radius:9px;padding:10px 11px;margin:0;min-width:0;display:flex;flex-direction:column;gap:9px}.frh-panel legend{font-size:12.5px;font-weight:700;padding:0 5px}
.frh-panel label{text-transform:none;letter-spacing:0;font-size:12px}.frh-par{display:grid;grid-template-columns:1fr 1fr;gap:9px;align-items:end}.frh-dos{display:flex;gap:8px;align-items:end}.frh-dos>div{flex:1;min-width:0}
.frh-chips{display:flex;flex-direction:column;gap:5px}.frh-panel .frh-chip{display:flex;gap:9px;align-items:center;margin:0;border:1px solid var(--border);border-radius:7px;padding:7px 9px;font-size:13px;color:var(--txt);cursor:pointer;font-weight:500}.frh-chip.on{border-color:var(--navy);background:var(--hover)}.frh-chip input,.frh-si input{width:17px;height:17px;flex:0 0 auto;margin:0}.frh-chip em{display:block;font-style:normal;font-size:11px;color:var(--red)}.frh-chip.mal{border-color:var(--red-br)}
.frh-panel details summary{cursor:pointer;font-size:12px;color:var(--mut);margin-bottom:6px}
.frh .frh-si{display:flex;gap:8px;align-items:center;margin:0;font-size:12.5px;color:var(--txt);text-transform:none;letter-spacing:0;font-weight:500}
.frh-avs{display:flex;flex-direction:column;gap:6px}.frh-av{font-size:12.3px;line-height:1.4;border-radius:7px;padding:8px 10px;background:var(--head-bg);color:var(--txt)}.frh-av .btn{display:block;margin-top:7px}.frh-av.rojo{background:var(--red-bg);color:var(--red)}.frh-av.ambar{background:var(--amber-bg);color:var(--amber)}.frh-av.ok{background:var(--green-bg);color:var(--green)}
.frh-sug{margin-top:9px;border:1px solid var(--border);border-radius:8px;padding:9px 10px;font-size:12px;display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.frh-pz p{font-size:12px;color:var(--mut);margin:0}.frh-bts{display:flex;flex-wrap:wrap;gap:6px}.frh-bts .btn{padding:7px 10px;font-size:12px}.frh-oc{display:flex;flex-wrap:wrap;gap:5px;align-items:center;font-size:12px}.frh-oc button{border:1px dashed var(--border);background:none;color:var(--txt);border-radius:14px;padding:4px 10px;font-size:11.5px}
.frh-conf{flex:0 0 auto;max-height:42%;overflow:auto;border-top:2px solid var(--red-br);background:var(--red-bg);color:var(--red);padding:12px 18px;font-size:13px;line-height:1.45}.frh-conf ul{margin:6px 0 10px;padding-left:19px}.frh-conf li{margin:2px 0}.frh-conf>div{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.frh-conf .btn{min-height:40px}
.frh-ed .tk[data-ir]{cursor:pointer;border-bottom:1px dashed #1F4E79}.frh-est{font-size:12.5px;color:var(--green);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.frh-lienzo{overflow:auto;background:var(--bg);padding:20px}.frh-papel{background:#fff;width:216mm;max-width:100%;min-width:640px;min-height:279mm;margin:0 auto;padding:15mm 17mm;box-shadow:0 2px 14px rgba(0,0,0,.16)}
.frh-doc table{min-width:0}.frh-doc table.frh-marco>*>tr>td{white-space:normal}.frh-doc tbody tr,.frh-doc tbody tr:hover{background:none;cursor:auto}.frh-doc th{cursor:auto}
.frh-ed .va,.frh-ed .tk{border-radius:2px;outline:0;cursor:text;white-space:pre-wrap;transition:background .12s}.frh-ed .va:hover,.frh-ed .tk:hover{background:#FFF6D6}.frh-ed .va:focus,.frh-ed .tk:focus,.frh-ed .tx:focus{background:#FFF1BF;box-shadow:0 0 0 2px #E0A800}
.frh-ed .va:not(:empty),.frh-ed .tk:not(.vacio){background:#FFFBEC}.frh-ed .da td .va,.frh-ed .ta td .va{display:inline-block;min-width:60%;min-height:12px}.frh-ed .va.s:empty{display:inline-block;width:80%;height:13px;background:#FFFBEC}
.frh-ed .va.ap{min-height:17px}.frh-ed .va.ap:empty{height:calc(var(--n)*17px + 2px);background:repeating-linear-gradient(transparent 0 16px,#333 16px 17px)}
.frh-ed .bx{cursor:pointer;padding:3px 2px;margin:-3px 0}.frh-ed .bx:hover{background:#FFF1BF}
.frh-ed .va[data-fijo]{cursor:default;background:none}.frh-ed .va[data-fijo]:empty{border:0;width:auto;height:auto}.frh-ed .va[data-ph]:empty::before{content:'‹' attr(data-ph) '›';color:#7a8794;font-weight:400}
.frh-ed .fx{font:600 10px/1 Arial,sans-serif;color:#1F4E79;background:#fff;border:1px solid #9db4c9;border-radius:10px;padding:3px 7px;margin-left:5px;vertical-align:middle;min-height:0}.frh-ed .fx:hover{background:#EAF2F8}.frh-ed th .fx{padding:2px 5px;margin-left:3px}
.frh-ed .tb{margin:-5px 0 8px;text-align:right}.frh-per .tx{outline:1px dashed #a9bccd;outline-offset:1px;cursor:text;border-radius:2px;white-space:pre-wrap}.frh-per .tk{background:#E3ECF5;border-radius:3px;padding:0 3px;cursor:default}
.frh-per th .tx{outline-color:#7ea2c4}.frh-per .tx:focus{color:#111}.frh-per .blq{position:relative;border-radius:4px}.frh-per .blq:hover{box-shadow:0 0 0 3px #F1F6FA}.frh-per .bh{text-align:right;height:0;overflow:visible;position:relative;z-index:3}.frh-per .bh .fx{opacity:0;transform:translateY(-8px)}.frh-per .blq:hover .bh .fx,.frh-per .bh .fx:focus-visible{opacity:1}
.frh-tabs{display:none}
@media (hover:none){.frh-per .bh{height:auto;margin-bottom:3px}.frh-per .bh .fx{opacity:1;transform:none;padding:6px 10px}}
@media(max-width:860px){.modal.frh-modal{height:100dvh;max-height:100dvh;min-height:0}.frh .frh-cuerpo{display:block;overflow:auto}.frh-panel{border-right:0}.frh-lienzo{padding:10px}.frh-papel{padding:9mm 8mm;min-width:600px;min-height:0}
 .frh-tabs{display:flex;border-bottom:1px solid var(--border)}.frh-tabs button{flex:1;border:0;background:none;color:var(--mut);font-weight:700;font-size:13px;padding:12px;border-bottom:3px solid transparent;min-height:44px}
 .frh[data-vista=datos] .frh-lienzo,.frh[data-vista=hoja] .frh-panel{display:none}.frh[data-vista=datos] .frh-tabs button[data-k=datos],.frh[data-vista=hoja] .frh-tabs button[data-k=hoja]{color:var(--txt);border-color:var(--navy)}
 .frh .m-foot .btn{flex:1 1 auto}.frh .frh-izq{margin-right:0}.frh input,.frh select,.frh textarea{font-size:16px}}`;
  document.head.appendChild(s);
 }

 window.PLATINUM_FORMATOS_RH=Object.freeze({abrir,corregir,documento,word:documentoWord,es,antesCerrar,plantillas:()=>{if(!escribe())return toast('Tu usuario no puede cambiar los formatos.','err');if(ocupado())return;montar();verPlantillas();},_pruebas:{estado:()=>E,ahora,habiles,larga,leer,registro:()=>registro(),avisos:()=>avisos(),salida,armarFiniquito}});
})();
