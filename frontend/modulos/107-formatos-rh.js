/* Formatos de Recursos Humanos (22/12/2026): catálogo, hoja imprimible y archivo de Word.
   Reproduce el «Paquete de formatos de rescisión» entregado por la empresa (carátula, RH-RES-01 a RH-RES-06 y control
   del expediente) y le suma, con el mismo estilo, el acta o amonestación por otro motivo. Cada formato es una lista de
   bloques con textos fijos (se personalizan), campos (se llenan con la ficha) y tablas. De los mismos bloques salen la
   vista en pantalla, la impresión y el .docx, así que lo que se ve es lo que se firma.
   AJUSTES = lo que la empresa o el usuario cambió sobre el original: {t:textos, o:ocultos, x:agregados, n:renglones,
   v:valores fijos, filas:conceptos de tablas, logo, membrete}. El original de cada versión no se modifica: un cambio de
   redacción futuro lleva versión nueva, para que lo guardado se reimprima igual.
   Este archivo no toca el DOM de la plataforma ni la base; la captura vive en 108-formatos-rh-captura.js. */
(function(){
 'use strict';
 const FECHA='____ / ____ / ______',LINEA='________________________________';
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

 /* ---------- Bloques ---------- */
 const clave=x=>({id:'clave',tipo:'clave',t:'CLAVE: '+x});
 const titulo=t=>({id:'titulo',tipo:'titulo',t});
 const sub=t=>({id:'sub',tipo:'sub',t});
 const datos=(id,filas,mas={})=>({id,tipo:'datos',filas:filas.map(([fid,et,c,f])=>({id:id+'.'+fid,et,c:c||fid,f:f||'l'})),...mas});
 const parrafo=(id,t,mas={})=>({id,tipo:'parrafo',t,...mas});
 const apartado=(id,t,c,n=2,mas={})=>({id,tipo:'apartado',t,c,n,...mas});
 const casillas=(id,ops,otros=true)=>({id,tipo:'casillas',ops:ops.map(([k,et])=>({id:id+'.'+k,et})),otros});
 const firmas=(id,filas)=>({id,tipo:'firmas',filas:filas.map(f=>f.map(([k,et,c])=>({id:id+'.'+k,et,c})))});
 const pie=t=>({id:'pie',tipo:'pie',t});
 const tabla=(id,datosDe,cols,mas={})=>({id,tipo:'tabla',datos:datosDe,cols:cols.map(([c,et,a,f])=>({id:id+'.'+c,c,et,a,f:f||'l'})),...mas});

 /* ---------- Catálogo ----------
    tipo: valor de actas.tipo · panel: datos que pide la captura · guarda:false sólo se imprime. */
 const CATALOGO={
  'RH-RES-00':{v:1,grupo:'rescision',corto:'Carátula e instrucciones',para:'Portada del expediente con las instrucciones de uso.',guarda:false,panel:[],bloques:[
   titulo('PAQUETE DE FORMATOS\nRESCISIÓN DE LA RELACIÓN LABORAL'),
   parrafo('causa','Por faltas de asistencia injustificadas',{centro:true,fuerte:true}),
   parrafo('emp','{empresa}\nRECURSOS HUMANOS',{centro:true}),
   {id:'nota',tipo:'nota',t:'IMPORTANTE: Este paquete es una guía documental. La causal del artículo 47, fracción X, de la Ley Federal del Trabajo requiere más de tres faltas de asistencia (cuatro o más) en un período de treinta días, sin permiso del patrón o sin causa justificada. Antes de rescindir, verifique fechas, jornada, permisos, incapacidades y demás justificantes; revise también prescripción, contrato colectivo/individual y circunstancias particulares. La elaboración de actas no sustituye el aviso legal de rescisión ni la notificación correspondiente.'},
   {id:'h1',tipo:'encabezado',t:'Instrucciones de uso'},
   {id:'ins',tipo:'vinetas',items:[
    'Llene todos los campos y anexe evidencia legible de cada inasistencia.',
    'Use fechas exactas y un mismo período móvil de treinta días; no cuente retardos como faltas completas.',
    'Conserve controles de asistencia, reportes biométricos, listas, comunicaciones, permisos e incapacidades.',
    'El aviso de rescisión debe describir claramente la conducta y las fechas. Entréguelo personalmente al trabajador al momento del despido; si no es posible, comuníquelo al Tribunal Laboral competente dentro de los cinco días hábiles siguientes para que se notifique personalmente.',
    'No solicite al trabajador firmar una renuncia voluntaria si la terminación deriva de una decisión patronal.',
    'El cálculo de finiquito debe revisarse con nómina/asesoría laboral y pagarse conforme a los derechos devengados. La firma de un recibo no debe implicar renuncia de derechos.']},
   parrafo('fund','Fundamento principal: LFT, artículos 47, fracción X y párrafos relativos al aviso de rescisión; 517, fracción I; 76, 80, 87 y 162, según corresponda.')]},

  'RH-RES-01':{v:1,grupo:'rescision',tipo:'REPORTE DE FALTAS',corto:'Reporte de faltas de asistencia',para:'Concentra las faltas dentro de un período de treinta días.',panel:['faltas','medio','jornada','fecha','jefe','rh','reviso'],bloques:[
   clave('RH-RES-01'),titulo('REPORTE DE FALTAS DE ASISTENCIA'),sub('Concentrado de incidencias dentro de un período de treinta días'),
   datos('d',[['trabajador','Nombre del trabajador'],['numero','Número de empleado','','n'],['puesto','Puesto / área'],['jefe','Jefe inmediato'],['centro','Centro de trabajo'],['periodo','Período revisado (30 días)','','p'],['jornada','Jornada y horario asignado']]),
   tabla('t','faltas',[['fecha','Fecha de falta',14,'f'],['jornada','Horario/jornada',19],['medio','Medio de control',17],['aviso','¿Avisó o pidió permiso?',19],['justificante','Justificante / observaciones',25]],{numera:'No.',min:6,chica:true}),
   apartado('total','Total de faltas que se consideran injustificadas:','total'),
   apartado('anexos','Documentos anexos (marcar y describir):','anexos'),
   casillas('ca',[['biometrico','Reporte biométrico'],['lista','Lista de asistencia'],['bitacora','Bitácora de acceso'],['mensajes','Mensajes/correos']]),
   apartado('obs','Observaciones de Recursos Humanos:','observaciones'),
   firmas('f',[[['rh','Elaboró Recursos Humanos','rh'],['jefe','Jefe inmediato','jefe'],['reviso','Revisó','reviso']]]),
   pie('La clasificación como injustificada debe realizarse después de revisar permisos, incapacidades y cualquier explicación o comprobante presentado.')]},

  'RH-RES-02':{v:1,grupo:'rescision',tipo:'ACTA ADMINISTRATIVA',corto:'Acta administrativa por inasistencias',para:'Hace constar los hechos y lo que manifiestan las partes.',panel:['faltas','medio','jornada','fecha','hora','constato','jefe','rh','testigos'],bloques:[
   clave('RH-RES-02'),titulo('ACTA ADMINISTRATIVA POR INASISTENCIAS'),sub('Registro interno de hechos y manifestaciones'),
   datos('d',[['lugar','Lugar'],['fechahora','Fecha y hora de elaboración'],['trabajador','Trabajador'],['puesto','Puesto / área'],['jefe','Jefe inmediato'],['intervienen','Personas que intervienen']]),
   apartado('hechos','HECHOS: describir en orden cronológico las fechas de inasistencia, jornada programada, cómo se detectó y quién lo constató.','hechos'),
   apartado('pruebas','DOCUMENTOS O MEDIOS DE PRUEBA QUE SE AGREGAN:','anexos'),
   casillas('ca',[['registro','Registro de asistencia'],['biometrico','Reporte biométrico'],['lista','Lista/bitácora'],['comunica','Comunicaciones']]),
   apartado('mtrab','MANIFESTACIÓN DEL TRABAJADOR (si comparece; transcribir fielmente, sin coacción):','manifiesta_trabajador'),
   apartado('mjefe','MANIFESTACIÓN DEL JEFE INMEDIATO:','manifiesta_jefe'),
   apartado('obs','OBSERVACIONES / NEGATIVA A FIRMAR (si ocurre, describirlo; no sustituye la notificación legal):','observaciones'),
   firmas('f',[[['trabajador','Trabajador (si comparece)','trabajador'],['jefe','Jefe inmediato','jefe'],['rh','Representante de RH','rh']],[['t1','Testigo 1','testigo1'],['t2','Testigo 2','testigo2']]]),
   pie('La firma acredita, en su caso, la participación o recepción del documento, no necesariamente conformidad.')]},

  'RH-RES-03':{v:1,grupo:'rescision',tipo:'SOLICITUD DE ACLARACION',corto:'Solicitud de aclaración de inasistencias',para:'Pide al trabajador que explique o compruebe sus faltas.',panel:['faltas','jornada','fecha','limite','entrega','rh'],bloques:[
   clave('RH-RES-03'),titulo('SOLICITUD DE ACLARACIÓN DE INASISTENCIAS'),sub('Requerimiento de información y, en su caso, comprobantes'),
   datos('d',[['fecha','Fecha de emisión','','f'],['trabajador','Nombre del trabajador'],['puesto','Puesto / área'],['domicilio','Domicilio o medio de entrega']]),
   parrafo('intro','Por medio de la presente, Recursos Humanos de {empresa} solicita que informe por escrito las razones de las inasistencias que se indican a continuación:'),
   tabla('t','faltas',[['fecha','Fecha de inasistencia',28,'f'],['jornada','Jornada/horario',34],['observa','Observaciones',38]],{min:5}),
   parrafo('plazo','Se solicita presentar su explicación y, en su caso, los documentos justificativos disponibles ante Recursos Humanos a más tardar el {limite} a las {hora_limite} horas, en {lugar_limite}. La recepción de esta solicitud no prejuzga la calificación de las ausencias ni limita los derechos de las partes.'),
   apartado('resp','Respuesta del trabajador / documentos que presenta:','respuesta',4),
   firmas('f',[[['trabajador','Trabajador (acuse de recibo)','trabajador'],['recibio','Recibió por la empresa','rh']]])]},

  'RH-RES-04':{v:1,grupo:'rescision',tipo:'AVISO DE RESCISION',corto:'Aviso de rescisión de la relación laboral',para:'Aviso escrito del artículo 47, con constancia de entrega.',panel:['causa','faltas','medio','jornada','fecha','efectiva','representante','testigos','entrego'],bloques:[
   clave('RH-RES-04'),titulo('AVISO DE RESCISIÓN DE LA RELACIÓN LABORAL'),sub('Artículo 47, fracción {fraccion}, de la Ley Federal del Trabajo'),
   datos('d',[['lugarfecha','Lugar y fecha de emisión'],['trabajador','Nombre del trabajador'],['puesto','Puesto / área'],['ingreso','Fecha de ingreso','','f'],['centro','Centro de trabajo']]),
   parrafo('intro','Por medio del presente, {empresa}, por conducto de su representante, le comunica la rescisión de la relación de trabajo sin responsabilidad para el patrón, con fundamento en el artículo 47, fracción {fraccion}, de la Ley Federal del Trabajo, sujeto a la verificación de los hechos que se detallan:'),
   apartado('hechos','DESCRIPCIÓN CLARA Y CIRCUNSTANCIADA DE LOS HECHOS:','hechos'),
   parrafo('lapso','Las faltas de asistencia que se señalan ocurrieron en las siguientes fechas, dentro del período de treinta días comprendido del {desde} al {hasta}:',{soloX:true}),
   tabla('t','faltas',[['fecha','Fecha exacta de falta',28,'f'],['jornada','Jornada/horario programado',34],['medio','Soporte documental',38]],{min:5,soloX:true}),
   apartado('sinpermiso','Señalar por qué no existió permiso del patrón ni causa justificada, considerando la información y documentos revisados:','sinpermiso',2,{soloX:true}),
   parrafo('efecto','La fecha efectiva de terminación que la empresa comunica es {efectiva}. Se pone a su disposición el desglose de las cantidades devengadas que legalmente correspondan, sin perjuicio de los derechos que le reconoce la legislación aplicable.'),
   apartado('rep','Nombre y cargo de quien representa al patrón:','representante_cargo',1),
   firmas('f',[[['rep','Representante de {empresa}','representante'],['trabajador','Trabajador: acuse de recibo','trabajador']]]),
   parrafo('h2','CONSTANCIA DE ENTREGA / NOTIFICACIÓN',{junto:true}),
   apartado('entrega','Fecha, hora, lugar y forma de entrega personal:','entrega'),
   apartado('negativa','Si se negó a recibir o firmar, describir exactamente lo ocurrido y datos de quienes lo presenciaron:','negativa'),
   firmas('g',[[['entrego','Persona que realizó la entrega','entrego'],['t1','Testigo 1','testigo1'],['t2','Testigo 2','testigo2']]]),
   pie('AVISO LEGAL: Este formato debe completarse con fechas y hechos específicos. El patrón debe entregar el aviso personalmente al trabajador al momento del despido o comunicarlo al Tribunal Laboral competente dentro de los cinco días hábiles siguientes, proporcionando el último domicilio registrado para su notificación personal. La falta de aviso personal o por conducto del Tribunal genera la presunción legal de separación no justificada, salvo prueba en contrario.')]},

  'RH-RES-05':{v:1,grupo:'rescision',tipo:'CEDULA DE FINIQUITO',corto:'Cédula de cálculo y recibo de finiquito',para:'Desglosa las prestaciones devengadas y sirve de recibo.',panel:['terminacion','fecha','pago','rep','rh'],bloques:[
   clave('RH-RES-05'),titulo('CÉDULA DE CÁLCULO Y RECIBO DE FINIQUITO'),sub('Desglose de prestaciones devengadas'),
   datos('d',[['trabajador','Nombre del trabajador'],['puesto','Puesto / área'],['ingreso','Fecha de ingreso','','f'],['terminacion','Fecha de terminación','','f'],['salario','Salario diario / base utilizada','','m'],['nomina','Período de nómina pendiente']]),
   tabla('t','finiquito',[['concepto','Concepto',34],['base','Base / días',22],['per','Percepciones ($)',22,'m'],['ded','Deducciones ($)',22,'m']],{pegada:true,filas:[
    {k:'salarios',concepto:'Salarios devengados pendientes'},{k:'aguinaldo',concepto:'Aguinaldo proporcional'},{k:'vacaciones',concepto:'Vacaciones devengadas no disfrutadas'},{k:'prima',concepto:'Prima vacacional'},{k:'antiguedad',concepto:'Prima de antigüedad (si procede)'},{k:'otras',concepto:'Otras prestaciones devengadas'},{k:'otros',concepto:'Otros conceptos (especificar)'}]}),
   datos('s',[['totper','Total percepciones','total_per','m'],['totded','Total deducciones legales','total_ded','m'],['neto','NETO A PAGAR','neto','m'],['forma','Forma y fecha de pago','forma_pago']]),
   parrafo('recibo','RECIBO: Manifiesto que recibí la cantidad neta indicada, por los conceptos desglosados en esta cédula. La firma de este recibo acredita únicamente la recepción de las cantidades efectivamente pagadas y no implica renuncia a derechos laborales irrenunciables.'),
   firmas('f',[[['trabajador','Trabajador','trabajador'],['rep','Representante de la empresa','representante'],['rh','Elaboró nómina / RH','rh']]]),
   pie('La prima de antigüedad y cualquier otro concepto deben determinarse conforme a los supuestos legales aplicables. No incluir indemnización constitucional como concepto automático de un despido justificado. Validar salario base, proporciones, impuestos y deducciones con nómina/asesoría.')]},

  'RH-RES-06':{v:1,grupo:'rescision',tipo:'ENTREGA DE BIENES',corto:'Constancia de entrega de bienes y documentos',para:'Control de lo que el trabajador devuelve al salir.',panel:['separacion','fecha','jefe','rh'],bloques:[
   clave('RH-RES-06'),titulo('CONSTANCIA DE ENTREGA DE BIENES Y DOCUMENTOS'),sub('Control administrativo de salida'),
   datos('d',[['trabajador','Nombre del trabajador'],['puesto','Puesto / área'],['separacion','Fecha de separación','','f'],['jefe','Jefe inmediato']]),
   tabla('t','bienes',[['concepto','Bien / documento',29],['ident','Identificación o número',26],['estado','Estado / observaciones',28],['ok','Entregado (✓)',17]],{filas:[
    {k:'credencial',concepto:'Credencial / gafete'},{k:'llaves',concepto:'Llaves / tarjetas de acceso'},{k:'uniformes',concepto:'Uniformes / equipo de protección'},{k:'herramientas',concepto:'Herramientas / equipo'},{k:'telefono',concepto:'Teléfono / computadora'},{k:'documentos',concepto:'Documentos / expedientes'},{k:'vehiculo',concepto:'Vehículo / accesorios'},{k:'otros',concepto:'Otros'}]}),
   apartado('pend','Pendientes, faltantes o aclaraciones:','pendientes'),
   firmas('f',[[['trabajador','Trabajador (si comparece)','trabajador'],['jefe','Jefe inmediato','jefe'],['rh','Recursos Humanos','rh']]]),
   pie('Este control es administrativo. No autoriza descuentos automáticos al finiquito; cualquier descuento debe estar permitido por la LFT y debidamente sustentado.')]},

  'RH-RES-07':{v:1,grupo:'rescision',tipo:'CONTROL DE EXPEDIENTE',corto:'Referencias legales y control del expediente',para:'Lista de lo que ya está integrado en el expediente.',panel:['fecha'],bloques:[
   titulo('REFERENCIAS LEGALES Y CONTROL DEL EXPEDIENTE'),
   datos('d',[['trabajador','Nombre del trabajador'],['centro','Centro de trabajo'],['fecha','Fecha de revisión','','f']]),
   {id:'ref',tipo:'vinetas',items:[
    'LFT, artículo 47, fracción X: más de tres faltas de asistencia en un período de treinta días, sin permiso del patrón o sin causa justificada.',
    'LFT, artículo 47, párrafos relativos al aviso de rescisión: debe señalar claramente la conducta o conductas y las fechas en que se cometieron; entrega personal al momento del despido o comunicación al Tribunal dentro de cinco días hábiles para notificación personal.',
    'LFT, artículo 517, fracción I: prescripción de un mes para acciones del patrón para despedir justificadamente o disciplinar, en los términos legales.',
    'LFT, artículos 76, 80 y 87: vacaciones, prima vacacional y aguinaldo, para el cálculo de prestaciones que correspondan.',
    'LFT, artículo 162: prima de antigüedad, cuando se actualicen los supuestos legales.']},
   parrafo('liga','Texto legal oficial para consulta: https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf'),
   {id:'h1',tipo:'encabezado',t:'Control de integración del expediente'},
   {...casillas('ck',[['contrato','Contrato individual y modificaciones'],['puesto','Descripción de puesto / jornada asignada'],['r01','Reporte de faltas (RH-RES-01)'],['asistencia','Registros originales de asistencia'],['r02','Acta administrativa (RH-RES-02)'],['r03','Solicitud de aclaración y respuesta (RH-RES-03)'],['r04','Aviso de rescisión y constancia de entrega/notificación (RH-RES-04)'],['r05','Cálculo y comprobante de pago (RH-RES-05)'],['r06','Constancia de devolución de bienes (RH-RES-06)'],['acuses','Acuses y comunicaciones adicionales']],false),lista:true},
   pie('Formato modelo general para uso interno.')]},

  'RH-ACTA':{v:1,grupo:'otras',tipo:'ACTA ADMINISTRATIVA',corto:'Acta, amonestación o llamada de atención por otro motivo',para:'Para hechos distintos de una falta: indisciplina, retardos, suspensión…',panel:['tipoacta','fecha','hora','motivo','relato','sancion','testigos'],bloques:[
   titulo('{tipo_acta}'),sub('Registro interno de hechos'),
   datos('d',[['lugar','Lugar'],['fechahora','Fecha y hora de elaboración'],['trabajador','Trabajador'],['numero','Número de empleado','','n'],['puesto','Puesto / área'],['centro','Centro de trabajo'],['motivo','Motivo']]),
   apartado('hechos','DESCRIPCIÓN DE LOS HECHOS:','hechos',3),
   apartado('sancion','SANCIÓN APLICADA (si la hay; artículos 134 y 423, fracción X, de la Ley Federal del Trabajo):','sancion',1),
   parrafo('cierre','La presente se levanta como constancia de los hechos, exhortando al trabajador a cumplir con las obligaciones que le imponen el artículo 134 de la Ley Federal del Trabajo y el Reglamento Interior de Trabajo. La reincidencia podrá dar lugar a sanciones mayores, incluida la rescisión de la relación laboral sin responsabilidad para el patrón (artículo 47 de la Ley Federal del Trabajo), según la gravedad.'),
   apartado('mtrab','MANIFESTACIÓN DEL TRABAJADOR (si comparece; transcribir fielmente, sin coacción):','manifiesta_trabajador'),
   apartado('obs','OBSERVACIONES / NEGATIVA A FIRMAR O A RECIBIR COPIA (si ocurre, describirlo):','observaciones'),
   firmas('f',[[['trabajador','Trabajador','trabajador']],[['t1','Testigo 1','testigo1'],['t2','Testigo 2','testigo2']]])]}
 };
 const ORDEN=Object.keys(CATALOGO);
 /* Lo que se lee cuando un campo dentro de un párrafo está vacío. */
 const BLANCO={limite:FECHA,desde:FECHA,hasta:FECHA,efectiva:FECHA,hora_limite:'______',lugar_limite:LINEA,fraccion:'____',tipo_acta:'ACTA ADMINISTRATIVA',empresa:'____________________'};
 const COMUNES={enc:'RECURSOS HUMANOS',nyf:'Nombre y firma'};
 const PLANO=/\{([a-z_]+)\}/g;

 /* ---------- Ajustes ---------- */
 const texto=(v,max=60000)=>String(v??'').replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').slice(0,max);
 const objeto=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
 const EXTRAS=['parrafo','apartado','dato','firma'];
 /* Acepta sólo la forma conocida: lo que venga de la base o de un respaldo no puede meter otra cosa a la hoja. */
 function limpiar(a){
  a=objeto(a);const r={t:{},o:{},x:[],n:{},v:{},filas:{}};
  for(const [k,v] of Object.entries(objeto(a.t)))if(typeof v==='string')r.t[k]=texto(v);
  for(const [k,v] of Object.entries(objeto(a.o)))r.o[k]=v?1:0;
  for(const [k,v] of Object.entries(objeto(a.n))){const n=Math.round(Number(v));if(n>=0&&n<=40)r.n[k]=n;}
  for(const [k,v] of Object.entries(objeto(a.v)))if(typeof v==='string'&&v.trim())r.v[k]=texto(v);
  for(const [k,v] of Object.entries(objeto(a.filas)))if(Array.isArray(v))r.filas[k]=v.slice(0,40).map(f=>({k:texto(objeto(f).k,40),concepto:texto(objeto(f).concepto,300)}));
  for(const x of Array.isArray(a.x)?a.x.slice(0,40):[]){const o=objeto(x);
   if(EXTRAS.includes(o.tipo)&&/^x[a-z0-9]{1,20}$/.test(o.id||'')&&!r.x.some(y=>y.id===o.id))r.x.push({id:o.id,tipo:o.tipo,tras:texto(o.tras,40),t:texto(o.t)});}
  if(typeof a.logo==='boolean')r.logo=a.logo;if(typeof a.membrete==='boolean')r.membrete=a.membrete;
  return r;
 }
 function mezclar(...capas){
  const r=limpiar({});
  for(const c of capas.map(limpiar)){
   for(const k of ['t','o','n','v','filas'])Object.assign(r[k],c[k]);
   r.x=[...r.x.filter(y=>!c.x.some(x=>x.id===y.id)),...c.x];
   for(const k of ['logo','membrete'])if(k in c)r[k]=c[k];
  }
  return r;
 }
 /* Sólo lo que de verdad cambia respecto del original (lo restaurado a mano no se guarda). */
 function compactar(cl,a){
  a=limpiar(a);const m=originales(cl),r={};
  const t=Object.fromEntries(Object.entries(a.t).filter(([k,v])=>k in m?m[k]!==v:a.x.some(x=>x.id===k)));
  const o=Object.fromEntries(Object.entries(a.o).filter(([k,v])=>v&&!a.x.some(x=>x.id===k)));
  // Cada agregado queda anclado a lo que tiene justo arriba, sin contar los que se quitaron: se reimprime en el mismo lugar.
  const vivos=a.x.length&&CATALOGO[cl]?componer(cl,a).bloques.filter(b=>!(b.extra&&b.oculto)).map(b=>b.id):[];
  const x=a.x.filter(y=>!a.o[y.id]).map(y=>{const i=vivos.indexOf(y.id);return i>0?{...y,tras:vivos[i-1]}:{...y};});
  if(Object.keys(t).length)r.t=t;if(Object.keys(o).length)r.o=o;if(x.length)r.x=x;
  for(const k of ['n','v','filas'])if(Object.keys(a[k]).length)r[k]=a[k];
  if(a.logo)r.logo=true;if(a.membrete)r.membrete=true;
  return r;
 }
 /* Todos los textos fijos del formato original, por identificador. */
 function originales(cl){
  const r={...COMUNES};
  for(const b of CATALOGO[cl]?.bloques||[]){
   if(typeof b.t==='string')r[b.id]=b.t;
   (b.items||[]).forEach((t,i)=>{r[b.id+'.'+i]=t;});
   for(const f of b.tipo==='datos'?b.filas:[])r[f.id]=f.et;
   for(const c of b.cols||[])r[c.id]=c.et;
   for(const o of b.ops||[])r[o.id]=o.et;
   if(b.otros)r[b.id+'.otros']='Otros:';
   if(b.numera)r[b.id+'.no']=b.numera;
   if(b.tipo==='firmas')for(const f of b.filas.flat())r[f.id]=f.et;
  }
  return r;
 }
 /* Formato listo para pintarse: original + ajustes. Lo oculto conserva su lugar con oculto:true. */
 function componer(cl,ajustes,campos={}){
  const def=CATALOGO[cl];if(!def)throw Error('Formato desconocido: '+cl);
  const a=limpiar(ajustes),T=originales(cl),tx=(id,base)=>id in a.t?a.t[id]:(base??T[id]??''),oc=id=>!!a.o[id];
  const sinX=campos.fraccion!=null&&String(campos.fraccion).trim()!==''&&String(campos.fraccion).trim().toUpperCase()!=='X';
  const lista=def.bloques.map(b=>{
   const r={...b,oculto:oc(b.id),t:typeof b.t==='string'?tx(b.id):undefined};
   if(b.soloX&&sinX)r.omitido=true;
   if(b.items)r.items=b.items.map((_,i)=>({id:b.id+'.'+i,t:tx(b.id+'.'+i),oculto:oc(b.id+'.'+i)}));
   if(b.tipo==='datos')r.filas=b.filas.map(f=>({...f,et:tx(f.id),oculto:oc(f.id)}));
   if(b.cols)r.cols=b.cols.map(c=>({...c,et:tx(c.id),oculto:oc(c.id)}));
   if(b.tipo==='tabla'&&b.filas)r.filas=Array.isArray(a.filas[b.id])?a.filas[b.id]:b.filas;
   if(b.ops)r.ops=b.ops.map(o=>({...o,et:tx(o.id),oculto:oc(o.id)}));
   if(b.tipo==='firmas')r.filas=b.filas.map(f=>f.map(o=>({...o,et:tx(o.id),oculto:oc(o.id)})));
   if(b.tipo==='apartado'&&b.id in a.n)r.n=a.n[b.id];
   return r;
  });
  // Un agregado puede ir debajo de otro: se coloca primero el de arriba.
  const faltan=[...a.x];
  while(faltan.length){
   const j=faltan.findIndex(x=>!faltan.some(y=>y!==x&&y.id===x.tras)),x=faltan.splice(Math.max(j,0),1)[0];
   const oculto=oc(x.id),t=tx(x.id,x.t);
   if(x.tipo==='dato'){const d=lista.find(b=>b.tipo==='datos');if(d)d.filas.push({id:x.id,et:t,c:x.id,f:'l',oculto,extra:true});continue;}
   if(x.tipo==='firma'){const f=[...lista].reverse().find(b=>b.tipo==='firmas');if(f){const u=f.filas[f.filas.length-1];const o={id:x.id,et:t,c:x.id,oculto,extra:true};if(u.length<3)f.filas[f.filas.length-1]=[...u,o];else f.filas.push([o]);}continue;}
   const n={id:x.id,tipo:x.tipo,t,c:x.id,n:a.n[x.id]??2,oculto,extra:true};
   const i=lista.findIndex(b=>b.id===x.tras),fin=lista.findIndex(b=>b.tipo==='firmas'||b.tipo==='pie');
   lista.splice(i>=0?i+1:fin>=0?fin:lista.length,0,n);
  }
  return {clave:cl,version:def.v,bloques:lista,enc:tx('enc'),nyf:tx('nyf'),logo:!!a.logo,membrete:!!a.membrete};
 }

 /* ---------- Hoja (HTML) ----------
    modo: 'imprimir' · 'llenar' (se escriben los datos) · 'personalizar' (además textos, ocultar y agregar). */
 const CSS_HOJA=`.frh-doc{font-family:Arial,'Helvetica Neue',Helvetica,sans-serif;font-size:9pt;line-height:1.38;color:#111;background:#fff;text-align:left;-webkit-print-color-adjust:exact;print-color-adjust:exact;letter-spacing:0}
.frh-doc *{box-sizing:border-box}
.frh-doc table{width:100%;border-collapse:collapse;border-spacing:0;margin:0;background:none}
.frh-doc table.frh-marco>thead>tr>td,.frh-doc table.frh-marco>tbody>tr>td{padding:0;border:0;background:none}
.frh-doc .enc{text-align:center;padding-bottom:7px}
.frh-doc .enc img{display:block;height:15mm;max-width:50mm;object-fit:contain;margin:0 auto 4px}
.frh-doc .enc .em{font-weight:700;font-size:10pt;color:#1F4E79;line-height:1.25}
.frh-doc .enc .rh{font-weight:700;font-size:8pt;color:#111;line-height:1.25}
.frh-doc .enc .mb{font-size:7pt;color:#444;line-height:1.3}
.frh-doc .cl{text-align:right;font-weight:700;font-size:8pt;color:#5A5A5A;margin:0 0 5px}
.frh-doc .ti{font-family:Calibri,Carlito,'Segoe UI',Arial,sans-serif;font-weight:700;font-size:17pt;line-height:1.16;color:#1F4E79;text-align:center;border-bottom:1px solid #4F81BD;padding:0 0 5px;margin:0 0 11px;white-space:pre-line}
.frh-doc .su{text-align:center;font-style:italic;margin:0 0 6px}
.frh-doc .en{font-family:Calibri,Carlito,'Segoe UI',Arial,sans-serif;font-weight:700;font-size:13pt;color:#1F4E79;margin:14px 0 3px}
.frh-doc .pa{margin:0 0 6px;white-space:pre-line}.frh-doc .pa.ce{text-align:center}.frh-doc .pa.fu{font-weight:700}.frh-doc .pa.ju{break-after:avoid;page-break-after:avoid}
.frh-doc .no{border:1px solid #111;background:#EAF2F8;padding:5px 7px;margin:12px 0 14px;white-space:pre-line}
.frh-doc ul.vi{margin:0 0 6px;padding:0 0 0 18px;list-style:disc}.frh-doc ul.vi li{margin:0 0 2px;padding:0}
.frh-doc table.da{margin:0 0 11px}.frh-doc table.da.pg{margin-top:-1px}
.frh-doc table.da td,.frh-doc table.ta td,.frh-doc table.ta th{border:1px solid #111;font-size:8pt;line-height:1.3;padding:2.5px 5px;vertical-align:middle;text-align:left;text-transform:none;letter-spacing:0;color:#111;background:#fff;white-space:pre-line;position:static}
.frh-doc table.da td.k{width:41%;background:#D9EAF7;font-weight:700}
.frh-doc table.ta{margin:0 0 9px;table-layout:fixed}.frh-doc table.ta.pg{margin-bottom:0}
.frh-doc table.ta th{background:#1F4E79;color:#fff;font-weight:700}
.frh-doc table.ta.ch td,.frh-doc table.ta.ch th{font-size:7.4pt;padding:2.5px 4px}
.frh-doc table.ta td.nu{width:26px}
.frh-doc .ap{margin:0 0 7px}.frh-doc .ap .hd{font-weight:700;margin:0 0 2px;white-space:pre-line;break-after:avoid;page-break-after:avoid}.frh-doc tr{break-inside:avoid;page-break-inside:avoid}.frh-doc table.frh-marco>tbody>tr{break-inside:auto;page-break-inside:auto}
.frh-doc .ap.bl{break-inside:avoid;page-break-inside:avoid}.frh-doc .ap .cue{white-space:pre-line;text-align:justify}
.frh-doc .rl{border-bottom:1px solid #333;height:17px}
.frh-doc .cs{margin:0 0 7px}.frh-doc .cs .op{display:inline-block;margin:0 9px 0 0}.frh-doc .cs.li .op{display:block;margin:0 0 4px}
.frh-doc .cs .bx{font-family:'Segoe UI Symbol','DejaVu Sans','Arial Unicode MS',sans-serif;font-size:10pt;line-height:1}
.frh-doc .fs{display:flex;justify-content:space-around;gap:5mm;margin:0;padding:34px 0 0;break-inside:avoid;page-break-inside:avoid}
.frh-doc .fs .fi{flex:0 1 58mm;min-width:0;text-align:center;font-size:8pt;line-height:1.3}
.frh-doc .fs .fi .rn{border-top:1px solid #111;padding-top:2px}
.frh-doc .fs .fi .nm{font-weight:700}
.frh-doc .fz{margin-bottom:12px}
.frh-doc .pi{font-style:italic;font-size:7.8pt;color:#646464;margin:10px 0 0;white-space:pre-line}
.frh-doc .va.l:empty{display:inline-block;width:96%;border-bottom:1px solid #333;height:11px;vertical-align:baseline}
.frh-doc .va.n:empty{display:inline-block;width:42%;border-bottom:1px solid #333;height:11px;vertical-align:baseline}
.frh-doc .va.m:empty{display:inline-block;width:64%;border-bottom:1px solid #333;height:11px;vertical-align:baseline}
.frh-doc .ta .va.l:empty,.frh-doc .ta .va.m:empty{width:88%}
.frh-doc .va.f:empty::before{content:'${FECHA}';white-space:nowrap}.frh-doc .ta .va.f:empty::before{content:'___/___/_____'}
.frh-doc .va.p:empty::before{content:'Del ${FECHA} al ${FECHA}'}
.frh-doc .va.o:empty{display:inline-block;width:32mm;border-bottom:1px solid #333;height:11px;vertical-align:baseline}`;

 /* El signo de pesos lo pone el formato, aunque alguien lo haya escrito. */
 const sinPesos=v=>String(v??'').replace(/^\s*\$\s*/,'');
 const fraseCampo=(k,campos,emp)=>k==='empresa'?(emp.razon||''):String(campos[k]??'');
 function resolver(t,campos,emp){return String(t??'').replace(PLANO,(m,k)=>k==='empresa'||k in BLANCO?(fraseCampo(k,campos,emp).trim()||BLANCO[k]||''):m);}
 /* Datos que siempre salen de la ficha o de la captura: en el formato de la empresa no se pueden dejar fijos. */
 const AUTOMATICOS=new Set(['jornada','trabajador','numero','puesto','centro','ingreso','domicilio','salario','fecha','fechahora','lugarfecha','periodo','desde','hasta','total','hechos','sinpermiso','tipo_acta','motivo','terminacion','efectiva','separacion','limite','total_per','total_ded','neto','fraccion','intervienen','representante_cargo']);

 function hoja(doc,{modo='imprimir',logo=''}={}){
  const campos=objeto(doc.campos),marcas=objeto(doc.marcas),tablas=objeto(doc.tablas),emp=objeto(doc.empresa);
  const f=componer(doc.clave,doc.ajustes,campos),per=modo==='personalizar',edita=modo!=='imprimir',muestra=!!doc.muestra;
  const ver=x=>!x.oculto&&!x.omitido;
  // Texto fijo: en personalizar se escribe encima; los datos dentro del texto son fichas que no se rompen.
  const tx=(id,t)=>{
   const partes=[];let u=0;t=String(t??'');
   t.replace(PLANO,(m,k,i)=>{if(k!=='empresa'&&!(k in BLANCO))return m;partes.push(e(t.slice(u,i)));u=i+m.length;const v=fraseCampo(k,campos,emp).trim();
    partes.push(edita?`<span class="tk${v?'':' vacio'}" data-tk="${k}"${per?' contenteditable="false"':''}>${e(v||BLANCO[k]||'')}</span>`:e(v||BLANCO[k]||''));return m;});
   partes.push(e(t.slice(u)));
   return per?`<span class="tx" data-t="${e(id)}">${partes.join('')}</span>`:partes.join('');
  };
  const va=(c,fmt,v,extra='')=>{
   const s=String(v??''),fijo=muestra&&(extra?c!=='concepto':AUTOMATICOS.has(c));
   return `<span class="va ${fmt}"${edita?` data-c="${e(c)}"${extra}${fijo?` data-fijo="1"${extra?'':' data-ph=""'}`:''}`:''}>${e(s)}</span>`;
  };
  const cruz=(id,t='Ocultar')=>per?`<button type="button" class="fx" data-ocultar="${e(id)}" title="${t}" aria-label="${t}">✕</button>`:'';
  const caja=(b,html)=>per?`<div class="blq" data-b="${e(b.id)}"><div class="bh">${b.tipo==='apartado'?`<button type="button" class="fx" data-renglon="-1" data-id="${e(b.id)}" title="Un renglón menos">− renglón</button><button type="button" class="fx" data-renglon="1" data-id="${e(b.id)}" title="Un renglón más">＋ renglón</button>`:''}${b.extra?`<button type="button" class="fx" data-mover="-1" data-id="${e(b.id)}" title="Subir">↑</button><button type="button" class="fx" data-mover="1" data-id="${e(b.id)}" title="Bajar">↓</button>`:''}<button type="button" class="fx" data-ocultar="${e(b.id)}" title="${b.extra?'Quitar':'Ocultar'} esta parte">✕ ${b.extra?'Quitar':'Ocultar'}</button></div>${html}</div>`:html;
  const pinta={
   clave:b=>`<div class="cl">${tx(b.id,b.t)}</div>`,
   titulo:b=>`<div class="ti">${tx(b.id,b.t)}</div>`,
   sub:b=>`<div class="su">${tx(b.id,b.t)}</div>`,
   encabezado:b=>`<div class="en">${tx(b.id,b.t)}</div>`,
   parrafo:b=>`<div class="pa${b.centro?' ce':''}${b.fuerte?' fu':''}${b.junto?' ju':''}">${tx(b.id,b.t)}</div>`,
   nota:b=>`<div class="no">${tx(b.id,b.t)}</div>`,
   pie:b=>`<div class="pi">${tx(b.id,b.t)}</div>`,
   vinetas:b=>`<ul class="vi">${b.items.filter(ver).map(i=>`<li>${tx(i.id,i.t)}${cruz(i.id)}</li>`).join('')}</ul>`,
   datos:(b,i,lista)=>`<table class="da${lista[i-1]?.pegada?' pg':''}"><tbody>${b.filas.filter(ver).map(r=>`<tr><td class="k">${tx(r.id,r.et)}${cruz(r.id)}</td><td>${r.f==='m'?'$':''}${va(r.c,r.f,r.f==='m'?sinPesos(campos[r.c]):campos[r.c])}</td></tr>`).join('')}</tbody></table>`,
   apartado:b=>{const v=String(campos[b.c]??''),n=b.n??2;
    return `<div class="ap${!edita&&!v.trim()?' bl':''}"><div class="hd">${tx(b.id,b.t)}</div>${edita?`<div class="va ap cue" data-c="${e(b.c)}"${muestra&&AUTOMATICOS.has(b.c)?' data-fijo="1" data-ph=""':''} style="--n:${n}">${e(v)}</div>`:v.trim()?`<div class="cue">${e(v)}</div>`:'<div class="rl"></div>'.repeat(n)}</div>`;},
   casillas:b=>`<div class="cs${b.lista?' li':''}">${b.ops.filter(ver).map(o=>`<span class="op">${edita?`<span class="bx" role="checkbox" tabindex="0" aria-checked="${marcas[o.id]?'true':'false'}" data-marca="${e(o.id)}">${marcas[o.id]?'☒':'☐'}</span>`:`<span class="bx">${marcas[o.id]?'☒':'☐'}</span>`} ${tx(o.id,o.et)}${cruz(o.id)}</span>`).join(' ')}${b.otros&&!f_oculto(b.id+'.otros')?(()=>{const id=b.id+'.otros',v=campos['otros_'+b.id]??'';
     return ` <span class="op">${edita?`<span class="bx" role="checkbox" tabindex="0" aria-checked="${marcas[id]?'true':'false'}" data-marca="${e(id)}">${marcas[id]?'☒':'☐'}</span>`:`<span class="bx">${marcas[id]?'☒':'☐'}</span>`} ${tx(id,textoOtros(b.id))} ${va('otros_'+b.id,'o',v)}${cruz(id)}</span>`;})():''}</div>`,
   tabla:b=>{
    const cols=b.cols.filter(ver),filas=filasDe(b,tablas),total=cols.reduce((s,c)=>s+c.a,0)||1,fijas=!!b.filas;
    const cuerpo=filas.map((r,i)=>`<tr>${b.numera?`<td class="nu">${i+1}</td>`:''}${cols.map(c=>{const v=c.c==='concepto'&&fijas?(r.concepto??''):c.f==='m'?sinPesos(r[c.c]):(r[c.c]??'');
      return `<td>${c.f==='m'&&String(v).trim()?'$':''}${va(c.c,c.f,v,edita?` data-tabla="${b.datos}" data-i="${i}"`:'')}</td>`;}).join('')}</tr>`).join('');
    // En la muestra del formato, los renglones vacíos no se guardan: sólo se ofrecen donde sí quedan.
    const quitar=edita&&!(muestra&&!fijas)?`<div class="tb"><button type="button" class="fx" data-fila="1" data-tabla="${b.datos}">＋ renglón</button><button type="button" class="fx" data-fila="-1" data-tabla="${b.datos}">− último renglón</button></div>`:'';
    return `<table class="ta${b.chica?' ch':''}${b.pegada?' pg':''}"><thead><tr>${b.numera?`<th class="nu" style="width:6%">${tx(b.id+'.no',textoNo(b.id))}</th>`:''}${cols.map(c=>`<th style="width:${(c.a/total*(b.numera?94:100)).toFixed(2)}%">${tx(c.id,c.et)}${cruz(c.id)}</th>`).join('')}</tr></thead><tbody>${cuerpo}</tbody></table>${b.pegada?'':quitar}`;},
   firmas:b=>`<div class="fz">${b.filas.map(fila=>fila.filter(ver)).filter(x=>x.length).map(fila=>`<div class="fs">${fila.map(o=>`<div class="fi"><div class="rn"><div class="nm">${edita?`<span class="va s" data-c="${e(o.c)}"${muestra&&AUTOMATICOS.has(o.c)?' data-fijo="1" data-ph=""':''}>${e(campos[o.c]??'')}</span>`:e(campos[o.c]??'')}</div><div>${tx(o.id,o.et)}</div><div>${tx('nyf',f.nyf)}</div>${cruz(o.id)}</div></div>`).join('')}</div>`).join('')}</div>`
  };
  const aj=limpiar(doc.ajustes),T=originales(doc.clave);
  function f_oculto(id){return !!aj.o[id];}
  function textoOtros(id){return aj.t[id+'.otros']??T[id+'.otros'];}
  function textoNo(id){return aj.t[id+'.no']??T[id+'.no'];}
  const lista=f.bloques.filter(ver),cuerpo=lista.map((b,i)=>caja(b,pinta[b.tipo](b,i,lista))).join('');
  const enc=`<div class="enc">${f.logo&&logo?`<img src="${e(logo)}" alt="">`:''}<div class="em">${e(emp.razon||'')}</div><div class="rh">${tx('enc',f.enc)}</div>${f.membrete?`<div class="mb">${e([emp.rfc?'RFC '+emp.rfc:'',emp.domicilio,emp.rp?'Registro patronal IMSS '+emp.rp:''].filter(Boolean).join(' · '))}</div>`:''}</div>`;
  return `<div class="frh-doc${edita?' frh-ed':''}${per?' frh-per':''}"><table class="frh-marco"><thead><tr><td>${enc}</td></tr></thead><tbody><tr><td>${cuerpo}</td></tr></tbody></table></div>`;
 }
 /* Renglones de una tabla: los capturados, completados con renglones vacíos hasta el mínimo del formato original. */
 function filasDe(b,tablas){
  const t=Array.isArray(objeto(tablas)[b.datos])?tablas[b.datos].map(objeto):null;
  if(b.filas)return t||b.filas.map(f=>({...f}));
  const r=(t||[]).map(x=>({...x}));while(r.length<(b.min||0))r.push({});return r;
 }
 /* Al pie de las hojas que siguen a la primera: clave, trabajador y número, para que una hoja sólo con firmas se identifique.
    En el expediente completo van sin número: el navegador no puede volver a empezar la cuenta en cada documento. */
 const rotulo=d=>[CATALOGO[d.clave]?.guarda===false||d.clave==='RH-ACTA'?'':d.clave,objeto(d.campos).trabajador].filter(Boolean).join(' · ');
 function pieHoja(d,i,varios){
  const t=rotulo(d).replace(/[\\"'<>{}\n\r]/g,' ').slice(0,110);
  return `@page h${i}{@bottom-right{content:${varios?`"${t}"`:`"${t?t+' · ':''}hoja " counter(page)`};font:7pt Arial,sans-serif;color:#646464}}`+(varios?'':'@page h0:first{@bottom-right{content:none}}');
 }
 function paginas(docs,{titulo:tt='Formato',logo=()=>''}={}){
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${e(tt)}</title><style>@page{size:letter;margin:12mm 19mm 11mm}html,body{margin:0;background:#fff}${CSS_HOJA}
${docs.map((d,i)=>pieHoja(d,i,docs.length>1)).join('')}
.pagina+.pagina{break-before:page;page-break-before:always}@media screen{body{background:#eceff3;padding:18px 0}.pagina{width:216mm;max-width:100%;margin:0 auto 18px;padding:16mm 19mm;background:#fff;box-shadow:0 1px 8px rgba(0,0,0,.18)}}</style></head><body>${docs.map((d,i)=>`<div class="pagina" style="page:h${i}">${hoja(d,{modo:'imprimir',logo:logo(d)})}</div>`).join('')}<script>window.onload=()=>setTimeout(()=>window.print(),150)<\/script></body></html>`;
 }

 /* ---------- Word (.docx) ---------- */
 const X=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const ANCHO=9972; // carta menos márgenes de 1134 twips
 const run=(t,p={})=>{
  const rp=`<w:rPr>${p.fuente?`<w:rFonts w:ascii="${p.fuente}" w:hAnsi="${p.fuente}" w:cs="${p.fuente}"/>`:''}${p.b?'<w:b/>':''}${p.i?'<w:i/>':''}${p.color?`<w:color w:val="${p.color}"/>`:''}${p.sz?`<w:sz w:val="${p.sz}"/><w:szCs w:val="${p.sz}"/>`:''}</w:rPr>`;
  return String(t??'').split('\n').map((s,i)=>`<w:r>${rp}${i?'<w:br/>':''}<w:t xml:space="preserve">${X(s)}</w:t></w:r>`).join('');
 };
 const par=(c,p={})=>`<w:p><w:pPr>${p.junto?'<w:keepNext/>':''}${p.borde?`<w:pBdr><w:bottom w:val="single" w:sz="${p.borde.sz||6}" w:space="${p.borde.sp??1}" w:color="${p.borde.color||'333333'}"/>${p.borde.entre?`<w:between w:val="single" w:sz="${p.borde.sz||6}" w:space="${p.borde.sp??1}" w:color="333333"/>`:''}</w:pBdr>`:''}<w:spacing w:before="${p.antes||0}" w:after="${p.desp??80}"${p.alto?` w:line="${p.alto}" w:lineRule="exact"`:''}/>${p.sangria?`<w:ind w:left="${p.sangria}" w:hanging="${p.cuelga||0}"/>`:''}${p.al?`<w:jc w:val="${p.al}"/>`:''}</w:pPr>${c}</w:p>`;
 const BORDES=['top','left','bottom','right','insideH','insideV'];
 const tbl=(anchos,filas,{bordes=true,arriba=0}={})=>`<w:tbl><w:tblPr><w:tblW w:w="${anchos.reduce((a,b)=>a+b,0)}" w:type="dxa"/><w:tblBorders>${BORDES.map(b=>`<w:${b} w:val="${bordes?'single':'nil'}" w:sz="4" w:space="0" w:color="111111"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${anchos.map(a=>`<w:gridCol w:w="${a}"/>`).join('')}</w:tblGrid>${filas.join('')}</w:tbl>`;
 const celda=(w,c,p={})=>`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${p.fondo?`<w:shd w:val="clear" w:color="auto" w:fill="${p.fondo}"/>`:''}<w:vAlign w:val="${p.v||'center'}"/></w:tcPr>${c}</w:tc>`;
 const fila=(c,cab)=>`<w:tr><w:trPr><w:cantSplit/>${cab?'<w:tblHeader/>':''}</w:trPr>${c.join('')}</w:tr>`;
 const VACIO={l:'____________________________________________',n:'______________________',f:FECHA,p:`Del ${FECHA} al ${FECHA}`,m:'____________________',o:'__________________'};
 const repartir=(pesos,total=ANCHO)=>{const s=pesos.reduce((a,b)=>a+b,0)||1,r=pesos.map(p=>Math.floor(p/s*total));r[r.length-1]+=total-r.reduce((a,b)=>a+b,0);return r;};
 function cuerpoWord(doc){
  const campos=objeto(doc.campos),marcas=objeto(doc.marcas),tablas=objeto(doc.tablas),emp=objeto(doc.empresa),f=componer(doc.clave,doc.ajustes,campos);
  const aj=limpiar(doc.ajustes),T=originales(doc.clave),ver=x=>!x.oculto&&!x.omitido,R=t=>resolver(t,campos,emp),val=(v,fm)=>String(v??'').trim()?String(v):VACIO[fm]||VACIO.l;
  const lista=f.bloques.filter(ver),sal=[];
  lista.forEach((b,i)=>{
   if(b.tipo==='clave')sal.push(par(run(R(b.t),{b:1,sz:16,color:'5A5A5A'}),{al:'right',desp:60}));
   else if(b.tipo==='titulo')sal.push(par(run(R(b.t),{b:1,sz:34,color:'1F4E79',fuente:'Calibri'}),{al:'center',desp:160,borde:{sz:8,sp:4,color:'4F81BD'}}));
   else if(b.tipo==='sub')sal.push(par(run(R(b.t),{i:1}),{al:'center'}));
   else if(b.tipo==='encabezado')sal.push(par(run(R(b.t),{b:1,sz:26,color:'1F4E79',fuente:'Calibri'}),{antes:200,desp:40,junto:1}));
   else if(b.tipo==='parrafo')sal.push(par(run(R(b.t),{b:b.fuerte}),{al:b.centro?'center':'',junto:b.junto}));
   else if(b.tipo==='pie')sal.push(par(run(R(b.t),{i:1,sz:16,color:'646464'}),{antes:140}));
   else if(b.tipo==='nota')sal.push(par('',{desp:40}),tbl([ANCHO],[fila([celda(ANCHO,par(run(R(b.t)),{antes:40,desp:40}),{fondo:'EAF2F8'})])]),par('',{desp:40}));
   else if(b.tipo==='vinetas')for(const x of b.items.filter(ver))sal.push(par(run('•  '+R(x.t)),{sangria:300,cuelga:200,desp:40}));
   else if(b.tipo==='datos'){
    const w=repartir([41,59]);
    sal.push(tbl(w,b.filas.filter(ver).map(r=>fila([celda(w[0],par(run(R(r.et),{b:1,sz:16}),{desp:0}),{fondo:'D9EAF7'}),celda(w[1],par(run((r.f==='m'?'$':'')+val(r.f==='m'?sinPesos(campos[r.c]):campos[r.c],r.f),{sz:16}),{desp:0}))]))),par('',{desp:20}));
   }else if(b.tipo==='tabla'){
    const cols=b.cols.filter(ver),z=b.chica?15:16,w=repartir([...(b.numera?[6]:[]),...cols.map(c=>c.a)]),k=b.numera?1:0;
    const cab=fila([...(b.numera?[celda(w[0],par(run(aj.t[b.id+'.no']??T[b.id+'.no'],{b:1,sz:z,color:'FFFFFF'}),{desp:0}),{fondo:'1F4E79'})]:[]),...cols.map((c,j)=>celda(w[j+k],par(run(R(c.et),{b:1,sz:z,color:'FFFFFF'}),{desp:0}),{fondo:'1F4E79'}))],true);
    const filas=filasDe(b,tablas).map((r,n)=>fila([...(b.numera?[celda(w[0],par(run(String(n+1),{sz:z}),{desp:0}))]:[]),...cols.map((c,j)=>{const v=c.f==='m'?sinPesos(r[c.c]):r[c.c];
     return celda(w[j+k],par(run(String(v??'').trim()?(c.f==='m'?'$':'')+v:c.f==='f'?'___/___/_____':'______________',{sz:z}),{desp:0}));})]));
    sal.push(tbl(w,[cab,...filas]));if(!b.pegada)sal.push(par('',{desp:20}));else sal.push(par('',{desp:0,alto:20}));
   }else if(b.tipo==='apartado'){
    sal.push(par(run(R(b.t),{b:1}),{junto:1,desp:40}));
    const v=String(campos[b.c]??'');
    // Un párrafo por renglón: Word estira los renglones cortados a mano y junta los bordes iguales si no se le pide otra cosa.
    if(v.trim())v.split('\n').forEach((x,n,l)=>sal.push(par(run(x),{al:'both',desp:n<l.length-1?0:80})));else for(let n=0;n<(b.n??2);n++)sal.push(par('',{desp:40,borde:{sz:4,sp:1,entre:true}}));
   }else if(b.tipo==='casillas'){
    const ops=b.ops.filter(ver).map(o=>[marcas[o.id],R(o.et)]);
    if(b.otros&&!aj.o[b.id+'.otros'])ops.push([marcas[b.id+'.otros'],R(aj.t[b.id+'.otros']??T[b.id+'.otros'])+' '+val(campos['otros_'+b.id],'o')]);
    const c=([m,t])=>run(m?'☒':'☐',{fuente:'Segoe UI Symbol'})+run(' '+t);
    if(b.lista)for(const o of ops)sal.push(par(c(o)));else sal.push(par(ops.map((o,n)=>(n?run('   '):'')+c(o)).join('')));
   }else if(b.tipo==='firmas'){
    for(const g of b.filas.map(x=>x.filter(ver)).filter(x=>x.length)){
     const w=repartir(g.map(()=>1));
     sal.push(tbl(w,[fila(g.map((o,j)=>celda(w[j],par('',{desp:0,antes:360,junto:1})+par(run(LINEA,{sz:16}),{al:'center',desp:0,junto:1})+(String(campos[o.c]??'').trim()?par(run(campos[o.c],{b:1,sz:16}),{al:'center',desp:0,junto:1}):'')+par(run(R(o.et),{sz:16}),{al:'center',desp:0,junto:1})+par(run(R(f.nyf),{sz:16}),{al:'center',desp:0}),{v:'top'})))],{bordes:false}),par('',{desp:20}));
    }
   }
  });
  return sal.join('');
 }
 const imagen=u=>{const m=/^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=\s]+)$/.exec(u||'');return m?{ext:m[1]==='png'?'png':'jpeg',b64:m[2].replace(/\s/g,'')}:null;};
 /* Medida real de la imagen, para no deformar el logo en Word. */
 function medida(img){
  try{const s=atob(img.b64.slice(0,200000)),b=i=>s.charCodeAt(i);
   if(img.ext==='png')return [(b(16)<<24|b(17)<<16|b(18)<<8|b(19))>>>0,(b(20)<<24|b(21)<<16|b(22)<<8|b(23))>>>0];
   for(let i=2;i<s.length-9;){if(b(i)!==255){i++;continue;}const m=b(i+1);if(m>=0xC0&&m<=0xCF&&![0xC4,0xC8,0xCC].includes(m))return [b(i+7)<<8|b(i+8),b(i+5)<<8|b(i+6)];i+=2+(b(i+2)<<8|b(i+3));}
  }catch(x){}
  return [300,150];
 }
 const NS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
 const CAB='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
 function encabezadoWord(doc,img){
  const emp=objeto(doc.empresa),f=componer(doc.clave,doc.ajustes,objeto(doc.campos));let logo='';
  if(f.logo&&img){const [w,h]=medida(img),alto=540000,ancho=Math.min(1800000,Math.round(alto*w/(h||1)));
   logo=par(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${ancho}" cy="${alto}"/><wp:docPr id="1" name="Logo"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="Logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${ancho}" cy="${alto}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`,{al:'center',desp:40});}
  const mb=f.membrete?[emp.rfc?'RFC '+emp.rfc:'',emp.domicilio,emp.rp?'Registro patronal IMSS '+emp.rp:''].filter(Boolean).join(' · '):'';
  return {conLogo:!!logo,xml:`${CAB}<w:hdr ${NS}>${logo}${par(run(emp.razon||'',{b:1,sz:20,color:'1F4E79'}),{al:'center',desp:0})}${par(run(resolver(f.enc,objeto(doc.campos),emp),{b:1,sz:16}),{al:'center',desp:mb?0:80})}${mb?par(run(mb,{sz:14,color:'444444'}),{al:'center'}):''}</w:hdr>`};
 }
 function partesWord(docs,{logo=()=>''}={}){
  const partes={},rels=[],tipos=[],medios=new Set();let cuerpo='';
  docs.forEach((d,i)=>{
   const n=i+1,img=imagen(logo(d)),h=encabezadoWord(d,img);
   partes[`word/header${n}.xml`]=h.xml;rels.push(`<Relationship Id="rIdH${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header${n}.xml"/>`);
   tipos.push(`<Override PartName="/word/header${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`);
   if(h.conLogo){const a=`media/logo${n}.${img.ext}`;partes['word/'+a]={b64:img.b64};medios.add(img.ext);
    partes[`word/_rels/header${n}.xml.rels`]=`${CAB}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${a}"/></Relationships>`;}
   // El mismo pie que la impresión: una hoja que sólo trae firmas también dice de qué documento y de quién es.
   const pr='<w:rPr><w:color w:val="646464"/><w:sz w:val="14"/><w:szCs w:val="14"/></w:rPr>',pie=[rotulo(d),'hoja '].filter(Boolean).join(' · ');
   partes[`word/footer${n}.xml`]=`${CAB}<w:ftr ${NS}><w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="right"/></w:pPr><w:r>${pr}<w:t xml:space="preserve">${X(pie)}</w:t></w:r><w:fldSimple w:instr=" PAGE "><w:r>${pr}<w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`;
   rels.push(`<Relationship Id="rIdF${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer${n}.xml"/>`);
   tipos.push(`<Override PartName="/word/footer${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>`);
   const sec=`<w:sectPr><w:headerReference w:type="default" r:id="rIdH${n}"/><w:footerReference w:type="default" r:id="rIdF${n}"/><w:type w:val="nextPage"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1020" w:right="1134" w:bottom="900" w:left="1134" w:header="500" w:footer="400" w:gutter="0"/><w:pgNumType w:start="1"/></w:sectPr>`;
   cuerpo+=cuerpoWord(d)+(n<docs.length?`<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${sec}</w:pPr></w:p>`:sec);
  });
  partes['word/document.xml']=`${CAB}<w:document ${NS}><w:body>${cuerpo}</w:body></w:document>`;
  partes['word/styles.xml']=`${CAB}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="18"/><w:szCs w:val="18"/><w:lang w:val="es-MX"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`;
  partes['word/_rels/document.xml.rels']=`${CAB}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${rels.join('')}</Relationships>`;
  partes['_rels/.rels']=`${CAB}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  partes['[Content_Types].xml']=`${CAB}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[...medios].map(x=>`<Default Extension="${x}" ContentType="image/${x}"/>`).join('')}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>${tipos.join('')}</Types>`;
  return partes;
 }
 async function word(docs,{logo,Zip,tipo='blob'}={}){
  const Z=Zip||(typeof JSZip!=='undefined'?JSZip:null);if(!Z)throw Error('No está disponible el componente para Word. Recarga la plataforma.');
  const z=new Z(),p=partesWord(docs,{logo});
  for(const k of ['[Content_Types].xml',...Object.keys(p).filter(x=>x!=='[Content_Types].xml')])if(typeof p[k]==='string')z.file(k,p[k]);else z.file(k,p[k].b64,{base64:true});
  return z.generateAsync({type:tipo,mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE'});
 }

 window.PLATINUM_FORMATOS_RH_NUCLEO=Object.freeze({CATALOGO,ORDEN,CSS_HOJA,FECHA,BLANCO,AUTOMATICOS,limpiar,mezclar,compactar,originales,componer,resolver,filasDe,hoja,paginas,word,partesWord,texto});
})();
