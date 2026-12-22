// Formatos conocidos por su estructura (22/12/2026): documentos patronales, contables, bancarios y de obra que las reglas por
// palabra clave no distinguen. Cada formato exige DOS señales propias del contenido (nunca el nombre ni la ruta) y, cuando el
// dato está impreso, extrae registro patronal, RFC de la empresa, periodo, folio e importe con su página y fragmento.
// - Los PDF de NOI y COI separan letras al dibujar («Núm ero de nóm ina», «P ó l i z a»): las señales se buscan sobre el
//   texto sin espacios (K) y los importes sobre el texto normal (N).
// - Nada aquí vincula ni decide personas: los documentos de estos formatos son de empresa, centro, obra o registro patronal.
// Funciones puras: sin red ni escrituras.

export const N=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ');
export const K=s=>N(s).replace(/\s/g,'');
const MES={ENE:1,FEB:2,MAR:3,ABR:4,MAY:5,JUN:6,JUL:7,AGO:8,SEP:9,SET:9,OCT:10,NOV:11,DIC:12};
const LETRA_MES='(ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|SET|OCT|NOV|DIC)[A-Z]*';
const IMP='([0-9]{1,3}(?:,[0-9]{3})*\\.[0-9]{2}|[0-9]+\\.[0-9]{2})';
const RFC_EMPRESA=/([A-ZÑ&]{3}-?\d{6}-?[A-Z0-9]{3})(?![A-Z0-9])/;
const CANTIDAD_CON_FECHA=new RegExp(IMP+'\\s+\\d{2}/\\d{2}/\\d{4}','g');
// Estados con los que el banco da por hecha una operación; con cualquier otro (rechazada, cancelada, pendiente, en proceso) no es un pago.
const BANCO_HECHO=/^(OPERAD|EXITOS|LIQUIDAD|APLICAD|AUTORIZAD|PROCESAD|COMPLETAD|ABONAD|PAGAD)[OA]S?$/;
const BANCO_ESTADO='((?:OPERAD|EXITOS|LIQUIDAD|APLICAD|AUTORIZAD|PROCESAD|COMPLETAD|ABONAD|PAGAD|RECHAZAD|CANCELAD|DEVUELT|ELIMINAD|FALLID|VENCID|EXPIRAD|PROGRAMAD|PENDIENTE|ENPROCESO|ENTRAMITE|PORAUTORIZAR|PORFIRMAR|NOAPLICAD|NOPROCESAD|NOAUTORIZAD)[A-Z]{0,24})';
const RP='([A-Z]\\d{2}-?\\d{5}-?\\d{2}-?\\d)';
const UUID=/^[A-F0-9]{8}(-[A-F0-9]{4}){3}-[A-F0-9]{12}$/;
const dos=n=>String(n).padStart(2,'0');
const fecha=(a,m,d)=>{a=+a;m=+m;d=+d;if(a<100)a+=2000;if(!(a>=2000&&a<2100&&m>=1&&m<=12&&d>=1&&d<=new Date(Date.UTC(a,m,0)).getUTCDate()))return null;return `${a}-${dos(m)}-${dos(d)}`;};
const finMes=(a,m)=>new Date(Date.UTC(+a,+m,0)).getUTCDate();
const numero=v=>Number(String(v).replace(/[$,\s]/g,''));
const limpio=v=>String(v).replace(/[^A-Z0-9Ñ&]/g,'');
// Total impreso por el propio documento: representa al archivo completo aunque sólo se hayan leído sus primeras y últimas páginas.
export const IMPRESO=Symbol('impreso');
const impreso=c=>{if(c)c[IMPRESO]=true;return c;};

export function crearFormatos({campo,resultado,VERSION}){
 // Documento por líneas: texto normal, sin espacios y página de cada una.
 function doc(paginas,metodo){
  const L=[];
  for(const p of paginas){
   const crudas=Array.isArray(p.lineas)&&p.lineas.length?p.lineas.map(l=>l.texto):String(p.texto||'').split(/\r?\n/);
   for(const x of crudas){const t=String(x??'').replace(/\s+/g,' ').trim();if(t)L.push({p:p.numero,t,n:N(t),k:K(t)});}
  }
  const cab=(n=8)=>L.slice(0,n).map(x=>x.k).join('|'),todo=L.map(x=>x.k).join('|');
  const c=(k,v,l,{confianza=0.85,seccion='texto'}={})=>v==null||v===''||Number.isNaN(v)?null:campo(k,v,{pagina:l?.p??null,seccion,frag:l?l.t.slice(0,240):null,metodo,lector:VERSION,confianza});
  // Primer renglón cuyo texto sin espacios (o normal, con {n:true}) cumple el patrón.
  function halla(re,{n=false,desde=0,hasta=L.length}={}){for(let i=desde;i<Math.min(hasta,L.length);i++){const m=re.exec(n?L[i].n:L[i].k);if(m)return {m,l:L[i],i};}return null;}
  const da=(k,re,f=m=>m[1],o={})=>{const h=halla(re,o);if(!h)return null;const v=f(h.m);return c(k,v,h.l,o);};
  return {L,cab,todo,c,halla,da,metodo};
 }
 const lista=(...x)=>x.flat().filter(Boolean);
 const periodo=(D,l,a,b,confianza=0.85)=>a&&b&&a<=b?[D.c('periodo_inicio',a,l,{confianza}),D.c('periodo_fin',b,l,{confianza})]:[];
 const mensual=(D,l,anio,mes,confianza=0.85)=>mes>=1&&mes<=12?periodo(D,l,fecha(anio,mes,1),fecha(anio,mes,finMes(anio,mes)),confianza):[];
 const rp=(D,o={})=>D.da('registro_patronal',new RegExp('(?:REGISTROPATRONAL(?:IMSS)?|R\\.P\\.):?'+RP),m=>limpio(m[1]),{confianza:0.9,...o});
 // Con la etiqueta «RFC» delante el largo es fijo: lo que sigue pegado es la siguiente etiqueta del formato, no parte del RFC.
 // Un patrón persona física (contratista) tiene RFC de 4 letras: se acepta sólo con la etiqueta y donde el formato imprime los datos del patrón.
 const rfcEmpresa=(D,o={})=>{const h=D.halla(/(?:^|[^A-ZÑ&])(?:R\.?F\.?C\.?|REG\.FED\.):?([A-ZÑ&]{3}-?\d{6}-?[A-Z0-9]{3})(?!\d)/,o)||D.halla(new RegExp('^'+RFC_EMPRESA.source),{hasta:8})
   ||(o.fisica?D.halla(/(?:^|[^A-ZÑ&])(?:R\.?F\.?C\.?|REG\.FED\.):?([A-ZÑ&]{4}-?\d{6}-?[A-Z0-9]{3})(?!\d)/,{...o,hasta:o.fisica===true?20:o.fisica}):null);
  return h?D.c('rfc_emisor',limpio(h.m[1]),h.l,{confianza:0.9}):null;};
 // Último importe de un renglón (los renglones de totales traen patronal, obrera y suma: cuenta la última columna). Una cantidad seguida
 // de una fecha es el salario mínimo y su vigencia, que el SUA imprime a la derecha: no es el total.
 const ultimo=(D,k,re,o={})=>{const h=D.halla(re,o);if(!h)return null;const v=h.l.n.replace(CANTIDAD_CON_FECHA,' ').match(new RegExp(IMP,'g'));return v?D.c(k,numero(v[v.length-1]),h.l,o):null;};
 const hecho=(cat,D,senales,campos,confianza=0.9)=>resultado(cat,confianza,senales,campos,{metodo:D.metodo});
 const tipoDoc=(D,v,l)=>D.c('tipo_documento',v,l||D.L[0],{confianza:0.9});

 // ── Nómina ──
 function reporteNoi(D){
  if(!/REPORTEDELANOMINA/.test(D.cab(6))||!/REGISTROPATRONAL|PERIODICIDAD/.test(D.cab(16)))return null;
  const h=D.halla(new RegExp('(\\d{1,2})/'+LETRA_MES+'/(20\\d{2}|\\d{2})AL(\\d{1,2})/'+LETRA_MES+'/(20\\d{2}|\\d{2})'),{hasta:24});
  const per=h?periodo(D,h.l,fecha(h.m[3],MES[h.m[2]],h.m[1]),fecha(h.m[6],MES[h.m[5]],h.m[4]),0.95):[];
  const num=D.da('numero_nomina',/(?:NUMERODENOMINA|^NOMINA):(\d{1,3})(?!\d)/,m=>+m[1],{hasta:24});
  const pd=D.da('periodicidad',/PERIODICIDAD:(SEMANAL|DECENAL|CATORCENAL|QUINCENAL|MENSUAL|DIARIA)/,m=>m[1],{hasta:24});
  // Personas: total impreso; si no, NSS distintos del detalle.
  let per2=impreso(D.da('personas',/TOTALDEREGISTROSIMPRESOS:?(\d{1,4})/,m=>+m[1],{confianza:0.95}));
  if(!per2){const s=new Set();for(const x of D.L){const m=/^(\d{11})(?!\d)/.exec(x.n);if(m)s.add(m[1]);}if(s.size)per2=D.c('personas',s.size,D.L[0],{confianza:0.8});}
  let neto=null,percep=null,ded=null;
  for(let i=D.L.length-1;i>=0&&!neto;i--)if(/^NETOPAGADO[0-9]/.test(D.L[i].k)){const v=D.L[i].n.match(new RegExp(IMP));if(v)neto=impreso(D.c('total_neto',numero(v[1]),D.L[i],{confianza:0.95}));}
  for(let i=D.L.length-1;i>=0;i--){const k=D.L[i].k,v=D.L[i].n.match(new RegExp(IMP));if(!v)continue;
   if(!percep&&/^TOTALDEPERCEPCIONES/.test(k))percep=D.c('percepciones',numero(v[1]),D.L[i],{confianza:0.95});if(!ded&&/^TOTALDEDEDUCCIONES/.test(k))ded=D.c('deducciones',numero(v[1]),D.L[i],{confianza:0.95});if(percep&&ded)break;}
  return hecho('NOMINA_REPORTE',D,['Reporte de la nómina de NOI','Registro patronal y periodo impresos'],lista(tipoDoc(D,'REPORTE_NOI'),rp(D,{hasta:16}),rfcEmpresa(D,{hasta:16}),per,num,pd,per2,percep,ded,neto),0.95);
 }
 function recibosVarios(D){
  const n=(D.todo.match(/RECIBODENOMINA/g)||[]).length,u=new Set((D.todo.match(/[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}/g)||[]));
  if(n<2||u.size<2||!/SELLODIGITALDELSAT/.test(D.todo))return null;
  const h=D.halla(new RegExp('PERIODODEL:?(\\d{1,2})/'+LETRA_MES+'/(\\d{4})AL(\\d{1,2})/'+LETRA_MES+'/(\\d{4})'));
  return hecho('NOMINA_REPORTE',D,['Recibos timbrados de varias personas en un archivo',u.size+' folios fiscales distintos'],lista(tipoDoc(D,'RECIBOS_VARIOS'),rp(D),rfcEmpresa(D),
   D.c('personas',u.size,D.L[0],{confianza:0.85}),D.c('uuids',[...u],D.L[0],{confianza:0.85,seccion:'Folios fiscales'}),h?periodo(D,h.l,fecha(h.m[3],MES[h.m[2]],h.m[1]),fecha(h.m[6],MES[h.m[5]],h.m[4])):[]),0.9);
 }
 function diferencial(D){
  if(!/DIFERENCIALNOMINANOI/.test(D.cab(8))||!/CLABE/.test(D.cab(12)))return null;
  const h=D.halla(/PERIODO:(\d{2})\/(\d{2})\/(\d{4})-(\d{2})\/(\d{2})\/(\d{4})/);
  return hecho('NOMINA_REPORTE',D,['Relación de diferencial y nómina NOI','Cuentas e importes por persona'],lista(tipoDoc(D,'RELACION_DIFERENCIAL'),h?periodo(D,h.l,fecha(h.m[3],h.m[2],h.m[1]),fecha(h.m[6],h.m[5],h.m[4])):[]),0.85);
 }

 // ── Contabilidad ──
 function poliza(D){
  if(!/(^|\|)POLIZA(\||$)/.test(D.cab(6))||!/CUENTANOMBREDEBEHABER/.test(D.todo))return null;
  const h=D.halla(/(EG|DR|IG)(\d{1,6})$/,{hasta:8}),f=D.halla(/^FECHA:(\d{2})\/(\d{2})\/(\d{4})/,{hasta:14});
  const s=D.L.findIndex(x=>/^SUMASIGUALES/.test(x.k)),sumas=s>=0?[D.L[s],D.L[s-1]].find(x=>x&&new RegExp(IMP).test(x.n)):null,v=sumas?sumas.n.match(new RegExp(IMP,'g')):null;
  const iPol=D.L.findIndex(x=>x.k==='POLIZA'),desc=D.L[iPol+1];
  const doc2=D.da('folio_documento',/SERIE:([A-Z]{0,5})(?:FOLIO:)?.*?FOLIO:?(\d{1,10})/,m=>[m[1]==='FOLIO'?'':m[1],m[2]].filter(Boolean).join('-'),{hasta:10,confianza:0.7});
  return hecho('POLIZA_CONTABLE',D,['Póliza contable','Cuentas con debe y haber'],lista(h?tipoDoc(D,{EG:'POLIZA_EGRESOS',DR:'POLIZA_DIARIO',IG:'POLIZA_INGRESOS'}[h.m[1]],h.l):null,h?D.c('folio',h.m[1]+' '+h.m[2],h.l,{confianza:0.9}):null,
   f?D.c('fecha',fecha(f.m[3],f.m[2],f.m[1]),f.l,{confianza:0.95}):null,v?D.c('importe_total',numero(v[0]),sumas,{confianza:0.9}):null,desc?D.c('descripcion',desc.t.slice(0,180),desc,{confianza:0.8}):null,doc2),0.95);
 }
 function balanza(D){
  if(!/BALANZADECOMPROBACION/.test(D.cab(8))||!/SALDOINICIAL/.test(D.todo))return null;
  const h=D.halla(new RegExp('BALANZADECOMPROBACION(?:AL|DE)?(\\d{1,2})/'+LETRA_MES+'/(20\\d{2}|\\d{2})'),{hasta:8});
  return hecho('BALANZA_COMPROBACION',D,['Balanza de comprobación','Saldos inicial y final por cuenta'],lista(rfcEmpresa(D,{hasta:8}),h?mensual(D,h.l,+h.m[3]<100?2000+ +h.m[3]:h.m[3],MES[h.m[2]]):[]),0.95);
 }

 // ── Banca BBVA ──
 const fechaLarga=(D,re,k)=>{const h=D.halla(re);if(!h)return null;const m=new RegExp('(\\d{1,2})(?:DE)?'+LETRA_MES+'?(?:DE)?(20\\d{2})').exec(h.l.k)||new RegExp('(\\d{1,2})DE'+LETRA_MES+'DE(20\\d{2})').exec((D.L[h.i+1]||{}).k||'');
  return m&&MES[m[2]]?D.c(k,fecha(m[3],MES[m[2]],m[1]),h.l,{confianza:0.9}):null;};
 function bbvaGlobal(D){
  if(!/RESUMENGENERALDE(?:GRUPODEPAGODE)?NOMINA/.test(D.cab(6))||!/NUMERODEREGISTROS/.test(D.todo)||!/IMPORTETOTAL/.test(D.todo))return null;
  const lote=D.da('folio_lote',/FOLIODE(?:LOTE|CONFIRMACION):?([A-F0-9]{32})/,m=>m[1],{confianza:0.95}),ops=D.da('operaciones',/NUMERODEREGISTROS:?(\d{1,5})/,m=>+m[1],{confianza:0.95});
  // Un grupo de pago con un solo registro (p. ej. un finiquito) es el comprobante de una persona, no uno global.
  const uno=ops?.valor===1;
  return hecho(uno?'COMPROBANTE_BANCARIO_INDIVIDUAL':'COMPROBANTE_BANCARIO_GLOBAL',D,uno?['Grupo de pago de nómina BBVA con un solo registro','Número de registros impreso: 1']:['Resumen general de nómina BBVA','Importe total y número de registros'],lista(tipoDoc(D,'RESUMEN_NOMINA_BBVA'),lote,
   uno?null:ops,D.da('exitosas',/^EXITOS[OA]S:?(\d{1,5})/,m=>+m[1],{confianza:0.95}),D.da('rechazadas',/^RECHAZAD[OA]S:?(\d{1,5})/,m=>+m[1],{confianza:0.95}),
   D.da(uno?'importe':'importe_total',new RegExp('IMPORTETOTAL:?\\$?'+IMP),m=>numero(m[1]),{confianza:0.95}),
   fechaLarga(D,/FECHAYHORA(?:DECREACION)?:?\d{1,2}DE[A-Z]+DE20/,'fecha_operacion')||fechaLarga(D,/FECHAYHORADECONSULTA:?\d{1,2}/,'fecha_operacion'),
   D.da('descripcion',/(?:^DESCRIPCION|^NOMBREDELGRUPODEPAGO):?\s?(.{2,60}?)(?:CONTRATO:|$)/,m=>m[1],{confianza:0.8})),0.95);
 }
 // Importe con su moneda, sobre el texto CON espacios: la descripción que BBVA imprime antes puede terminar en número («NominaSem18 2,400.26 MXN»).
 const conMoneda=D=>D.halla(new RegExp('(?:^|[^0-9.,A-Z])'+IMP+' ?MXN'),{n:true});
 // Una dispersión o transferencia con un solo destinatario: comprobante individual, aunque el banco lo llame «dispersión».
 function bbvaUno(D){
  const red=/BBVANETCASH-(PAGOSMISMOBANCO|PAGOSINTERBANCARIOS|PAGOCONVENIOCIE)/.exec(D.cab(10));
  if(red&&/DATOSDELAOPERACION/.test(D.todo)){
   const cie=red[1]==='PAGOCONVENIOCIE',f=D.halla(/FECHADEAPLICACION:?(\d{2})\/(\d{2})\/(20\d{2})/);
   const imp=D.da('importe',new RegExp('IMPORTEDELAOPERACION:?\\$?'+IMP),m=>numero(m[1]),{confianza:0.95});
   if(!imp)return null;
   const cta=D.da('cuenta_ult4',/CUENTADEDEPOSITO:?[*•X\d]*?(\d{4})(?!\d)/,m=>m[1],{confianza:0.9}),desc=D.da('descripcion',/DESCRIPCION:?(.{2,40}?)(?:IMPORTEDELAOPERACION|$)/,m=>m[1],{confianza:0.8});
   const edo=D.da('estado_operacion',/(?:PORCENTAJEFIRMADO:?\d+%)ESTADO:?([A-Z]{4,24})/,m=>m[1],{confianza:0.85})||D.da('estado_operacion',new RegExp('(?:^|[^A-Z])ESTADO(?:DELAOPERACION)?:?'+BANCO_ESTADO),m=>m[1],{confianza:0.85});
   const pct=D.da('porcentaje_firmado',/PORCENTAJEFIRMADO:?(\d{1,3})%/,m=>+m[1],{confianza:0.85}),firme=(!edo||BANCO_HECHO.test(edo.valor))&&(!pct||pct.valor>=100);
   const comunes=lista(tipoDoc(D,{PAGOSMISMOBANCO:'PAGO_MISMO_BANCO',PAGOSINTERBANCARIOS:'PAGO_INTERBANCARIO',PAGOCONVENIOCIE:'PAGO_CONVENIO_CIE'}[red[1]]),
    f?D.c('fecha_operacion',fecha(f.m[3],f.m[2],f.m[1]),f.l,{confianza:0.95}):null,D.da('folio_unico',/FOLIOUNICO:?([A-Z0-9]{12,40})/,m=>m[1],{confianza:0.9}),
    edo,pct,desc);
   if(cie){
    // Pago referenciado a una institución: es de la empresa, no de una persona.
    const total=D.c('importe_total',imp.valor,D.halla(/IMPORTEDELAOPERACION/)?.l,{confianza:0.95}),ref=D.da('referencia',/REFERENCIA:?(\d{8,30})/,m=>m[1],{confianza:0.9});
    const fona=/FONACOT|FONDONACIONALPARAELCONSUMO/.test(D.todo),imss=/IMSS|INFONAVIT|SEGUROSOCIAL|SIPARE/.test(D.todo);
    return hecho(fona?'FONACOT_CEDULA':imss?'PAGO_CUOTAS':'PAGO_REFERENCIADO',D,['Pago de convenio CIE en BBVA Net Cash',fona?'Convenio de FONACOT':imss?'Convenio de IMSS/INFONAVIT':'Convenio referenciado'],lista(comunes,total,ref),0.9);
   }
   return hecho('COMPROBANTE_BANCARIO_INDIVIDUAL',D,['Pago BBVA Net Cash a una cuenta',!firme?'La operación no aparece concluida: '+(edo&&!BANCO_HECHO.test(edo.valor)?edo.valor:'firmada al '+pct.valor+'%'):edo?'Operación '+edo.valor.toLowerCase()+' con importe y fecha':'Importe y fecha de la operación'],lista(comunes,imp,cta,
    D.da('clave_rastreo',/CLAVEDERASTREO:?([A-Z0-9]{8,30})/,m=>/\d/.test(m[1])?m[1]:null,{confianza:0.95}),D.da('folio_banco',/FOLIOINTERBANCARIO:?(\d{6,12})/,m=>m[1],{confianza:0.9}),
    D.da('folio_firma',/FOLIODEFIRMA:?(\d{6,12})/,m=>m[1],{confianza:0.9})),0.95);
  }
  // Dispersión en tiempo real: cuando el reporte no imprime los destinos, decide el total de pagos (uno: individual; varios: global).
  if(/REPORTEDELAOPERACION/.test(D.cab(6))&&/DISPERS[A-ZÍ]{0,5}DENOMINA/.test(D.cab(6))&&!/DATOSDEDESTINO/.test(D.todo)){
   const tp=D.halla(/^TOTALDEPAGOS/),dig=tp&&D.L.slice(tp.i,tp.i+3).map(x=>/^(\d{1,5})(?: |$)/.exec(x.n)).find(Boolean),n=dig?+dig[1]:null,dd=conMoneda(D);
   if(!n||!dd)return null;
   const m=D.halla(new RegExp('(\\d{1,2})DE'+LETRA_MES+'DE(20\\d{2})')),comunes=lista(tipoDoc(D,n===1?'DISPERSION_INDIVIDUAL_BBVA':'DISPERSION_TIEMPO_REAL_BBVA'),D.da('folio_lote',/^([A-F0-9]{32})$/,x=>x[1],{confianza:0.95}),
    m?D.c('fecha_operacion',fecha(m.m[3],MES[m.m[2]],m.m[1]),m.l,{confianza:0.9}):null);
   if(n===1)return hecho('COMPROBANTE_BANCARIO_INDIVIDUAL',D,['Dispersión de nómina BBVA de un solo pago','Total de pagos impreso: 1'],lista(comunes,D.c('importe',numero(dd.m[1]),dd.l,{confianza:0.9})),0.9);
   return hecho('COMPROBANTE_BANCARIO_GLOBAL',D,['Dispersión de nómina BBVA en tiempo real','Total de pagos impreso: '+n],lista(comunes,impreso(D.c('operaciones',n,tp.l,{confianza:0.95})),D.c('importe_total',numero(dd.m[1]),dd.l,{confianza:0.95})),0.9);
  }
  if(/REPORTEDELAOPERACION/.test(D.cab(6))&&/DISPERS[A-ZÍ]{0,5}DENOMINA/.test(D.cab(6))&&/DATOSDEDESTINO/.test(D.todo)){
   const i=D.L.findIndex(x=>/^DATOSDEDESTINO/.test(x.k)),j=D.L.findIndex((x,q)=>q>i&&/^DETALLEDEFIRMAS/.test(x.k)),dest=D.L.slice(i+1,j<0?i+12:j).map(x=>/(\d{10,18})BBVA|(\d{10,18})[A-Z]/.exec(x.k)&&x).filter(Boolean);
   if(dest.length!==1)return null;
   const d=/(\d{10,18})/.exec(dest[0].k)[1],dd=conMoneda(D),m=dd&&new RegExp('(\\d{1,2})DE'+LETRA_MES+'DE(20\\d{2})').exec(dd.l.k);
   return hecho('COMPROBANTE_BANCARIO_INDIVIDUAL',D,['Dispersión de nómina BBVA con un solo destinatario','Operación con folio único'],lista(tipoDoc(D,'DISPERSION_INDIVIDUAL_BBVA'),dd?D.c('importe',numero(dd.m[1]),dd.l,{confianza:0.9}):null,
    D.c('cuenta_ult4',d.slice(-4),dest[0],{confianza:0.9}),m?D.c('fecha_operacion',fecha(m[3],MES[m[2]],m[1]),dd.l,{confianza:0.9}):null,D.da('folio_lote',/^([A-F0-9]{32})[A-F0-9]{32}$/,x=>x[1],{confianza:0.95})),0.9);
  }
  return null;
 }

 // ── Obligaciones patronales ──
 function sua(D){
  const c1=D.cab(14);if(!/SISTEMAUNICODEAUTODETERMINACION/.test(c1))return null;
  const mes=D.halla(new RegExp('(?:MES|PERIODO)DEPROCESO:?'+LETRA_MES+'-?(20\\d{2})'),{hasta:20}),bim=D.da('bimestre',/BIMESTREDEPROCESO:?(\d{2}-20\d{2}|[A-Z]{3,10}-20\d{2})/,m=>m[1],{hasta:20,confianza:0.9});
  const tipo=/RESUMENDELIQUIDACION/.test(c1)?'RESUMEN_LIQUIDACION':/CEDULADEDETERMINACION/.test(c1)?'CEDULA_SUA':/REGISTROSDEOBRA/.test(c1)?'REGISTROS_DE_OBRA_SUA':'REPORTE_SUA';
  let per=mes?mensual(D,mes.l,mes.m[2],MES[mes.m[1]],0.95):[];
  if(!per.length){const b=D.halla(/BIMESTREDEPROCESO:?0?(\d)-(20\d{2})/,{hasta:20});if(b&&+b.m[1]>=1&&+b.m[1]<=6)per=periodo(D,b.l,fecha(b.m[2],b.m[1]*2-1,1),fecha(b.m[2],b.m[1]*2,finMes(b.m[2],b.m[1]*2)),0.9);}
  // «Bimestre de Proceso: Junio-2026»: el SUA nombra el bimestre por su segundo mes.
  if(!per.length){const b=D.halla(new RegExp('BIMESTREDEPROCESO:?'+LETRA_MES+'-(20\\d{2})'),{hasta:20}),q=b?MES[b.m[1]]:0;if(q&&q%2===0)per=periodo(D,b.l,fecha(b.m[2],q-1,1),fecha(b.m[2],q,finMes(b.m[2],q)),0.95);}
  if(!per.length){const b=D.halla(/PERIODODEPROCESODEL:?(\d{2})\/(\d{2})\/(20\d{2})AL(\d{2})\/(\d{2})\/(20\d{2})/,{hasta:20});if(b)per=periodo(D,b.l,fecha(b.m[3],b.m[2],b.m[1]),fecha(b.m[6],b.m[5],b.m[4]),0.95);}
  return hecho('SUA_ARCHIVO',D,['Sistema Único de Autodeterminación',{RESUMEN_LIQUIDACION:'Resumen de liquidación',CEDULA_SUA:'Cédula de determinación',REPORTE_SUA:'Reporte del SUA',REGISTROS_DE_OBRA_SUA:'Reporte de registros de obra'}[tipo]],lista(tipoDoc(D,tipo),rp(D,{hasta:20}),rfcEmpresa(D,{hasta:20,fisica:true}),per,bim,
   D.da('folio_sua',/FOLIOSUA:?(\d{4,8})/,m=>m[1],{confianza:0.9}),ultimo(D,'importe_total',/TOTALAPAGAR:?\$?[0-9]/,{confianza:0.95}),impreso(D.da('personas',/TOTALDECOTIZANTES:?(\d{1,5})/,m=>+m[1],{confianza:0.95}))),0.95);
 }
 function pagoCuotas(D){
  const cab=D.cab(12);let tipo=null;
  if(/FORMATOPARAPAGODECUOTASOBREROPATRONALES/.test(cab))tipo='LINEA_DE_PAGO';
  else if(/COMPROBANTEDEAPLICACIONDELPAGODECUOTAS/.test(cab))tipo='COMPROBANTE_DE_PAGO';
  else if(/RECIBOBANCARIODEPAGOS\.?U\.?A/.test(cab))tipo='COMPROBANTE_DE_PAGO';
  else if(D.L.length<=12&&D.L.some(x=>/^[A-Z0-9]{50,60}$/.test(x.k)&&/\d/.test(x.k))&&/FOLIOSUA/.test(D.todo)&&/TOTAL/.test(D.todo))tipo='LINEA_DE_PAGO';
  if(!tipo)return null;
  const linea=()=>{const h=D.halla(/LINEADECAPTURA/),i=D.L.findIndex(x=>/^(?:CAPTURA:?)?[A-Z0-9]{8}(-?[A-Z0-9]){42,60}$/.test(x.k)&&/\d{4}/.test(x.k)&&!/^[A-Z]+$/.test(x.k));
   const en=h&&/LINEADECAPTURA:?([A-Z0-9]{50,60})$/.exec(h.l.k);if(en)return D.c('linea_captura',en[1],h.l,{confianza:0.95});
   if(i>=0){const v=D.L[i].k.replace(/^CAPTURA:?/,'').replace(/-/g,'');if(v.length>=50&&v.length<=60)return D.c('linea_captura',v,D.L[i],{confianza:0.95});}
   for(const x of D.L){const m=/(?:^| )([A-Z0-9]{4,8}(?:-[A-Z0-9]{1,8}){6,20})(?: |$)/.exec(x.n),v=m&&m[1].replace(/-/g,'');if(v&&v.length>=50&&v.length<=60&&/\d{4}/.test(v))return D.c('linea_captura',v,x,{confianza:0.9});}
   return null;};
  let rpat=rp(D);
  if(!rpat){const h=D.halla(new RegExp('^(?:PATRONAL:)?'+RP+'(?:\\d{6}|$)'));if(h)rpat=D.c('registro_patronal',limpio(h.m[1]),h.l,{confianza:0.9});}
  let per=[],m;
  const ym=D.halla(new RegExp('^'+RP+'(20\\d{2})(0[1-9]|1[0-2])'));
  if(ym)per=mensual(D,ym.l,ym.m[2],+ym.m[3],0.95);
  if(!per.length&&(m=D.halla(/MES(\d{2})ANO(20\d{2})/)))per=mensual(D,m.l,m.m[2],+m.m[1],0.95);
  if(!per.length&&tipo==='LINEA_DE_PAGO'&&(m=D.halla(/^(0[1-9]|1[0-2])-(20\d{2})/,{hasta:26})||D.halla(/(?:^|[^\d-])(0[1-9]|1[0-2])-(20\d{2})(?!\d)/,{hasta:26})))per=mensual(D,m.l,m.m[2],+m.m[1],0.9);
  const f=D.halla(/^(20\d{2})-(\d{2})-(\d{2})\s?\d{2}:\d{2}/)||D.halla(/FECHAYHORA:?(20\d{2})-(\d{2})-(\d{2})/);
  let total=ultimo(D,'importe_total',/TOTALAPAGAR/,{confianza:0.95})||ultimo(D,'importe_total',/^IMPORTETOTAL:?\$/,{confianza:0.95});
  if(!total&&f)total=ultimo(D,'importe_total',new RegExp('^20\\d{2}-\\d{2}-\\d{2}.*'+IMP),{confianza:0.95});
  if(!total)total=ultimo(D,'importe_total',/^TOTAL[;:]?\$?[0-9]/,{confianza:0.9});
  const pagado=tipo==='COMPROBANTE_DE_PAGO';
  return hecho('PAGO_CUOTAS',D,[pagado?'Comprobante bancario del pago de cuotas':'Formato SIPARE para pago de cuotas','Línea de captura'],lista(tipoDoc(D,tipo),rpat,rfcEmpresa(D,{hasta:20,fisica:true}),per,
   D.da('folio_sua',/FOLIOSUA:?(\d{4,8})/,x=>x[1],{confianza:0.9})||D.da('folio_sua',/^OBLIGADO REGISTRADOS (\d{4,8})(?: |$)/,x=>x[1],{n:true,confianza:0.8}),linea(),total,pagado&&f?D.c('fecha_operacion',fecha(f.m[1],f.m[2],f.m[3]),f.l,{confianza:0.95}):null,
   D.da('personas',/COTIZANTES:(\d{1,5})/,x=>+x[1],{confianza:0.9})),0.95);
 }
 function emision(D){
  const cab=D.cab(10),prop=/PROPUESTADECEDULADEDETERMINACION/.test(cab),res=/RESUMENEMISIONIMSS/.test(cab),mov=/MOVIMIENTOSPORASEGURADODEE([MB])A/.exec(cab);
  if(!prop&&!res&&!mov)return null;
  let per=[],m,rama=null;
  const eba=prop&&/APORTACIONESYAMORTIZACIONES/.test(cab),ren=prop?D.halla(/^(\d{2})-(20\d{2})IMSS(INFONAVIT)?/):null;
  if(ren&&(ren.m[3]||eba)&&+ren.m[1]>=1&&+ren.m[1]<=6){rama='EBA';per=periodo(D,ren.l,fecha(ren.m[2],ren.m[1]*2-1,1),fecha(ren.m[2],ren.m[1]*2,finMes(ren.m[2],ren.m[1]*2)),0.95);}
  else if(ren&&!ren.m[3]&&!eba){rama='EMA';per=mensual(D,ren.l,ren.m[2],+ren.m[1],0.95);}
  else if((m=D.halla(/PERIODOMENSUAL:?(\d{1,2})\/(20\d{2})/)))per=mensual(D,m.l,m.m[2],+m.m[1],0.95);
  else if(prop){
   if((m=D.halla(/PERIODO(?:DE(?:LA)?EMISION)?:?(\d{1,2})[-\/](20\d{2})/)))per=mensual(D,m.l,m.m[2],+m.m[1],0.9);
   else if((m=D.halla(/(?:ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)(?:DE)?20\d{2}/))){const z=new RegExp(LETRA_MES.replace('[A-Z]*','[A-Z]*?')+'(?:DE)?(20\\d{2})').exec(m.m[0]);if(z)per=mensual(D,m.l,z[2],MES[z[1]],0.8);}
  }
  const bim=/_EBA|MOVIMIENTOSPORASEGURADODEEBA|CEDULADEDETERMINACIONDECUOTASRCV|RETIRO,?CESANTIA/.test(cab);
  let r=rp(D);if(!r){const h=D.halla(new RegExp('(?:^|\\|)'+RP+'(?:RFC|$)'),{hasta:20});if(h)r=D.c('registro_patronal',limpio(h.m[1]),h.l,{confianza:0.9});}
  return hecho('CEDULA_CUOTAS_IMSS',D,['Emisión del IMSS para cotejo de cuotas',prop?'Propuesta de cédula de determinación':res?'Resumen de emisión':'Movimientos por asegurado'],lista(tipoDoc(D,prop?'PROPUESTA_CEDULA':res?'RESUMEN_EMISION':'MOVIMIENTOS_ASEGURADO'),
   r,rfcEmpresa(D,{hasta:20,fisica:true}),per,(rama?D.c('emision',rama,ren.l,{confianza:0.95}):null)||D.da('emision',/(EMA|EBA)/,x=>x[1],{hasta:3,confianza:0.8})||(bim?D.c('emision','EBA',D.L[0],{confianza:0.7}):null),ultimo(D,'importe_total',/^IMPORTETOTAL:?[0-9]/,{confianza:0.9}),
   D.da('personas',/TOTALCOTIZANTES(?:IMSS|RCV)(\d{1,5})/,x=>+x[1],{confianza:0.9})),0.95);
 }
 function fonacot(D){
  const ced=/DETALLEDEPAGODECEDULAPORCREDITO/.test(D.cab(6)),ficha=/FICHAREFERENCIADAPARAPAGO/.test(D.cab(6))&&/FONACOT|FONDONACIONALPARAELCONSUMO/.test(D.todo);
  if(/CONVENIODEAFILIACIONCOMO.{0,3}CENTRODETRABAJO/.test(D.cab(6))&&/FONACOT/.test(D.todo))
   return hecho('FONACOT_CEDULA',D,['Convenio de afiliación del centro de trabajo','Instituto FONACOT'],lista(tipoDoc(D,'CONVENIO_AFILIACION'),D.da('folio',/NUMERODECENTRODETRABAJO:?(\d{4,12})/,m=>m[1],{confianza:0.9})),0.9);
  if(!ced&&!ficha)return null;
  const f=D.halla(/FECHA(?:ESPERADADEPAGO|PROGRAM\.?):?(\d{2})\/(\d{2})\/(20\d{2})/);
  return hecho('FONACOT_CEDULA',D,[ced?'Detalle de pago de cédula FONACOT por crédito':'Ficha referenciada de FONACOT','Fecha esperada de pago'],lista(tipoDoc(D,ced?'CEDULA_FONACOT':'LINEA_DE_PAGO'),f?mensual(D,f.l,f.m[3],+f.m[2],0.9):[],
   D.da('importe_total',new RegExp('MONTOTOTAL:?\\$?([0-9]+(?:\\.[0-9]{1,2})?)$'),m=>numero(m[1]),{confianza:0.9})||D.da('importe_total',new RegExp('^IMPORTETOTAL:?\\$?'+IMP),m=>numero(m[1]),{confianza:0.95}),
   D.da('personas',/TOTALDECREDITOS:?(\d{1,4})/,m=>+m[1],{confianza:0.9}),D.da('referencia',/CODIGODE(\d{12,30})/,m=>m[1],{confianza:0.85})),0.95);
 }

 // ── Obra y cumplimiento ──
 function siroc(D){
  const cab=D.cab(6),reg=/ACUSEDERECIBOREGISTRODEOBRADECONSTRUCCION/.test(cab),bim=/ACUSEDERECIBOREPORTEBIMESTRALDELAOBRA/.test(cab),otro=/ACUSEDERECIBO.{0,60}OBRADECONSTRUCCION/.test(cab);
  if(!reg&&!bim&&!otro)return null;
  const h=D.halla(/(\d{15,30})(C\d{7})(\d{2})\/(\d{2})\/(20\d{2})/,{hasta:12}),b=D.halla(/BIMESTREYANOAPRESENTAR:?0?(\d)-(20\d{2})/),ini=D.halla(/FECHADEINICIO:?(\d{2})\/(\d{2})\/(20\d{2})(?:FECHADETERMINO:?(\d{2})\/(\d{2})\/(20\d{2}))?/);
  const per=b&&+b.m[1]>=1&&+b.m[1]<=6?periodo(D,b.l,fecha(b.m[2],b.m[1]*2-1,1),fecha(b.m[2],b.m[1]*2,finMes(b.m[2],b.m[1]*2)),0.9):[];
  const monto=D.halla(/MONTODEOBRAEJERCIDO/),mv=monto&&/\$?([0-9]{1,3}(?:,[0-9]{3})+(?:\.\d{2})?)MXN/.exec(D.L.slice(monto.i,monto.i+3).map(x=>x.k).join('|'));
  return hecho('SIROC_OBRA',D,['Acuse del IMSS de obra de construcción',bim?'Reporte bimestral de la obra':reg?'Registro de la obra':'Incidencia de la obra'],lista(tipoDoc(D,bim?'REPORTE_BIMESTRAL':reg?'REGISTRO_DE_OBRA':'INCIDENCIA_DE_OBRA'),
   h?D.c('registro_obra',h.m[2],h.l,{confianza:0.95}):D.da('registro_obra',/(?:REGISTRODEOBRA|OBRA):?(C\d{7})(?!\d)/,m=>m[1],{confianza:0.9}),h?D.c('folio',h.m[1],h.l,{confianza:0.95}):null,h?D.c('fecha',fecha(h.m[5],h.m[4],h.m[3]),h.l,{confianza:0.95}):null,rp(D),rfcEmpresa(D,{fisica:80}),per,
   ini?D.c('obra_inicio',fecha(ini.m[3],ini.m[2],ini.m[1]),ini.l,{confianza:0.9}):null,ini&&ini.m[4]?D.c('obra_termino',fecha(ini.m[6],ini.m[5],ini.m[4]),ini.l,{confianza:0.9}):null,mv?D.c('monto_ejercido',numero(mv[1]),monto.l,{confianza:0.85}):null),0.95);
 }
 function cumplimiento(D){
  const cab=D.cab(12);let tipo=null,nom=null;
  if(/OPINIONDELCUMPLIMIENTODEOBLIGACIONESFISCALES/.test(cab)){const s=/SEGURIDADSOCIAL/.test(cab);tipo=s?'OPINION_IMSS':'OPINION_SAT';nom='Opinión del cumplimiento de obligaciones fiscales';}
  else if(/CONSTANCIADESITUACIONFISCALENMATERIA/.test(cab)&&/APORTACIONESPATRONALES|INFONAVIT|FONDONACIONALDELAVIVIENDA/.test(D.todo)){tipo='OPINION_INFONAVIT';nom='Constancia de situación fiscal ante INFONAVIT';}
  else if(/DECLARACIONDEL\|?IMPUESTOSOBRENOMINAS/.test(cab)){tipo='DECLARACION_ISN';nom='Declaración del impuesto sobre nóminas';}
  else if(/INFORMATIVADECONTRATOSDESERVICIOS/.test(cab)){tipo='ACUSE_ICSOE';nom='Acuse ICSOE del IMSS';}
  else if(/SISUB/.test(cab)&&/ACUSEDERECIBOELECTRONICO/.test(D.todo)){tipo='ACUSE_SISUB';nom='Acuse SISUB del INFONAVIT';}
  if(!tipo)return null;
  const h=D.halla(/\bRFC ?:? ?([A-ZÑ&]{3}\d{6}[A-Z0-9]{3})(?![A-Z0-9])/,{n:true})||D.halla(/RFC:?([A-ZÑ&]{3}\d{6}[A-Z0-9]{3})(?![A-Z0-9])/)||D.halla(/^([A-ZÑ&]{3}\d{6}[A-Z0-9]{3})/,{hasta:14})
   ||D.halla(/\bRFC ?:? ?([A-ZÑ&]{4}\d{6}[A-Z0-9]{3})(?![A-Z0-9])/,{n:true,hasta:20})||D.halla(/RFC:?([A-ZÑ&]{4}\d{6}[A-Z0-9]{3})(?![A-Z0-9])/,{hasta:20});
  let per=[],m;
  if(tipo==='DECLARACION_ISN'&&(m=D.halla(new RegExp('PERIODO:'+LETRA_MES)))){const a=D.halla(/EJERCICIOFISCAL:?(20\d{2})/);if(a)per=mensual(D,m.l,a.m[1],MES[m.m[1]],0.9);}
  const f=D.halla(new RegExp('(\\d{1,2})(?:DE)?'+LETRA_MES.replace('[A-Z]*','[A-Z]*?')+'(?:DEL?)?(20\\d{2})'),{hasta:14});
  return hecho('CUMPLIMIENTO_FISCAL',D,[nom,'RFC de la empresa'],lista(tipoDoc(D,tipo),h?D.c('rfc_emisor',h.m[1],h.l,{confianza:0.95}):null,per,D.da('sentido',/(POSITIV[OA]|NEGATIV[OA])(?:\||$)/,x=>x[1],{hasta:20,confianza:0.9}),
   D.da('folio',/FOLIO(?: DEFINITIVO DE LA INFORMATIVA| DE ACUSE ART\. ?29 BIS)? ?:? ?([A-Z0-9_\/]*\d[A-Z0-9_\/]{6,40})(?: |$)/,x=>x[1],{n:true,confianza:0.85}),f&&!per.length?D.c('fecha',fecha(f.m[3],MES[f.m[2]],f.m[1]),f.l,{confianza:0.8}):null),0.95);
 }

 const ORDEN=[poliza,balanza,reporteNoi,recibosVarios,diferencial,bbvaGlobal,bbvaUno,sua,pagoCuotas,emision,fonacot,siroc,cumplimiento];
 function texto(paginas,metodo){
  const D=doc(paginas,metodo);if(!D.L.length)return null;
  for(const f of ORDEN){const r=f(D);if(r)return r;}
  return null;
 }

 // ── Hojas de cálculo ──
 const celda=v=>String(v??'').trim();
 function fechaCelda(v){const s=celda(v);let m;if((m=/^(20\d{2})-(\d{2})-(\d{2})/.exec(s)))return fecha(m[1],m[2],m[3]);if((m=/^(\d{2})\/(\d{2})\/(20\d{2})$/.exec(s)))return fecha(m[3],m[2],m[1]);return null;}
 function hojas(libro){
  const H=libro.slice(0,10).map(h=>({nombre:String(h.nombre||''),filas:(h.filas||[]).slice(0,2000)}));
  const c=(k,v,h,i,o={})=>v==null||v===''||Number.isNaN(v)?null:campo(k,v,{seccion:`Hoja «${h.nombre.slice(0,40)}», fila ${i+1}`,frag:o.frag||(h.filas[i]||[]).map(celda).filter(Boolean).join(' | ').slice(0,240),metodo:'HOJA',lector:VERSION,confianza:o.confianza??0.9});
  const fin=(cat,sen,campos,conf=0.95)=>resultado(cat,conf,sen,campos.flat().filter(Boolean),{metodo:'HOJA'});
  const enc=(h,...re)=>h.filas.slice(0,15).findIndex(f=>{const e=(f||[]).map(K);return re.every(r=>e.some(x=>r.test(x)));});
  // Relación de CFDI de nómina descargada del SAT: una fila por folio fiscal.
  // Sólo es de nómina si la hoja trae columnas propias de nómina o el tipo de comprobante de cada fila es «N» (las facturas no cuentan).
  const DE_NOMINA=/^(TOTALPERCEPCIONES|TOTALDEDUCCIONES|FECHA(INICIAL|FINAL)(DE)?PAGO|TIPO(DE)?NOMINA|NUMSEGURIDADSOCIAL|NUM(ERO)?(DE)?EMPLEADO|NUMDIASPAGADOS)$/,TIPO_CFDI=/^(EFECTO|TIPO)(DE|DEL)?(COMPROBANTE|CFDI)?$/;
  const rel=H.map(h=>({h,i:enc(h,/^(UUID|FOLIOFISCAL)$/,/^RFC(RECEPTOR)?$/)})).filter(x=>x.i>=0).map(x=>{const e=x.h.filas[x.i].map(K);return {...x,propia:e.some(y=>DE_NOMINA.test(y)),tipo:e.findIndex(y=>TIPO_CFDI.test(y))};}).filter(x=>x.propia||x.tipo>=0);
  if(rel.length){
   const uu=new Map(),cancel=new Set(),rps=new Set(),emi=new Set();let ini=null,fi=null,total=0,sinTotal=false,filasMal=0,sinEstado=false;
   for(const {h,i,propia,tipo} of rel){const e=h.filas[i].map(K),j=re=>e.findIndex(x=>re.test(x)),U=j(/^(UUID|FOLIOFISCAL)$/),R=j(/^REGISTROPATRONAL$/),E=j(/^RFCEMISOR$/),A=j(/^FECHAINICIAL(DE)?PAGO$/),B=j(/^FECHAFINAL(DE)?PAGO$/),T=j(/^TOTAL(PAGADO)?$/),X=j(/^(ESTADO|ESTATUS|STATUS)(DE|DEL)?(SAT|CFDI|COMPROBANTE)?$/),Y=j(/^FECHA(DE)?CANCELACION$/);
    let conEstado=0,filasCfdi=0;
    for(const f of h.filas.slice(i+1)){const u=celda(f?.[U]).toUpperCase();if(!u)continue;if(!UUID.test(u)){filasMal++;continue;}if(uu.has(u))continue;
     // Un folio cancelado ante el SAT no cuenta en el total ni en la lista de vigentes.
     if(tipo>=0&&(/^[IEPT](-|$|INGRESO|EGRESO|PAGO|TRASLADO)/.test(K(f[tipo]))||(!propia&&!/^N/.test(K(f[tipo])))))continue;
     filasCfdi++;if(X>=0&&celda(f[X]))conEstado++;
     if((X>=0&&/^(CANCELAD|0$)/.test(K(f[X])))||(Y>=0&&fechaCelda(f[Y]))){cancel.add(u);continue;}
     const v=T>=0?numero(celda(f[T])):NaN;uu.set(u,1);if(Number.isFinite(v))total+=v;else sinTotal=true;
     if(R>=0&&celda(f[R]))rps.add(limpio(N(celda(f[R]))));if(E>=0&&celda(f[E]))emi.add(limpio(N(celda(f[E]))));
     const a=A>=0?fechaCelda(f[A]):null,b=B>=0?fechaCelda(f[B]):null;if(a&&(!ini||a<ini))ini=a;if(b&&(!fi||b>fi))fi=b;}
    // Columna de estado vacía: no se sabe cuáles siguen vigentes.
    if(X>=0&&filasCfdi&&!conEstado)sinEstado=true;}
   if(uu.size){const {h,i}=rel[0];
    return fin('CFDI_RELACION',['Relación de CFDI de nómina del SAT',uu.size+' folios fiscales',...(sinEstado?['La columna de estado viene vacía: no se distinguen los cancelados']:[])],[c('tipo_documento','RELACION_CFDI_NOMINA',h,i),c('uuids',[...uu.keys()],h,i,{confianza:0.98}),c('operaciones',uu.size,h,i,{confianza:0.98}),cancel.size?c('uuids_cancelados',[...cancel],h,i,{confianza:0.98}):null,
     sinTotal?null:c('total_neto',Math.round(total*100)/100,h,i,{confianza:sinEstado?0.5:0.95}),rps.size===1?c('registro_patronal',[...rps][0],h,i,{confianza:0.95}):null,emi.size===1?c('rfc_emisor',[...emi][0],h,i,{confianza:0.95}):null,
     ini&&fi?[c('periodo_inicio',ini,h,i,{confianza:0.9}),c('periodo_fin',fi,h,i,{confianza:0.9})]:null,filasMal?c('filas_sin_folio',filasMal,h,i,{confianza:0.9}):null]);}
  }
  // SUMARIA del SUA (disco de pago): totales por rama con registro patronal y periodo AAAAMM.
  for(const h of H){const i=enc(h,/^REGISTROPATRONAL$/,/^PERIODO$/,/^TOTALIMSS$/,/^TOTALRCV$/);if(i<0)continue;
   const e=h.filas[i].map(K),f=h.filas[i+1]||[],v=re=>celda(f[e.findIndex(x=>re.test(x))]),p=/^(20\d{2})(\d{2})$/.exec(v(/^PERIODO$/)),imp=['TOTALIMSS','TOTALRCV','TOTALAPORTACION','TOTALAMORTIZACION'].map(k=>numero(v(new RegExp('^'+k+'$'))||0));
   const t=H.find(x=>/TRABAJADOR/.test(K(x.nombre))),n=t?t.filas.filter(q=>/^\d{11}$/.test(celda(q?.[0]))).length:null;
   return fin('SUA_ARCHIVO',['Sumaria del SUA','Totales IMSS, RCV e INFONAVIT'],[c('tipo_documento','SUMARIA_SUA',h,i+1),c('registro_patronal',limpio(N(v(/^REGISTROPATRONAL$/))),h,i+1,{confianza:0.95}),c('rfc_emisor',limpio(N(v(/^RFCPAT/))),h,i+1,{confianza:0.95}),
    p?[c('periodo_inicio',fecha(p[1],p[2],1),h,i+1,{confianza:0.95}),c('periodo_fin',fecha(p[1],p[2],finMes(p[1],p[2])),h,i+1,{confianza:0.95})]:null,c('folio_sua',v(/^FOLIO$/),h,i+1),
    imp.every(Number.isFinite)?c('importe_total',Math.round(imp.reduce((a,b)=>a+b,0)*100)/100,h,i+1,{confianza:0.95}):null,n?c('personas',n,t,0,{confianza:0.95}):null]);}
  // Emisión IDSE (EMA/EBA) en Excel y reportes del SUA exportados: el contenido de la hoja se lee como texto por renglones.
  const comoTexto=H.map((h,q)=>({numero:q+1,texto:h.filas.slice(0,400).map(f=>(f||[]).map(celda).filter(Boolean).join(' ')).join('\n')}));
  const cab=K(comoTexto[0]?.texto.slice(0,2500));
  if(/RESUMENEMISIONIMSS|SISTEMAUNICODEAUTODETERMINACION|MOVIMIENTOSPORASEGURADO/.test(cab)){const D=doc(comoTexto,'HOJA'),r=emision(D)||sua(D);if(r)return r;}
  // Relación de trabajadores por registro de obra (SIROC): encabezado con varios registros C####### y columna NSS.
  for(const h of H){const i=enc(h,/^NSS$/,/^NOMBRE/);if(i<0)continue;const reg=new Set(h.filas.slice(0,i+1).flat().map(K).filter(x=>/^C\d{7}$/.test(x)));if(!reg.size)continue;
   const n=h.filas.slice(i+1).filter(f=>(f||[]).some(x=>/^\d{11}$/.test(celda(x)))).length;
   return fin('SIROC_OBRA',['Trabajadores por registro de obra SIROC',reg.size+' registro(s) de obra'],[c('tipo_documento','VINCULACION_TRABAJADORES',h,i),reg.size===1?c('registro_obra',[...reg][0],h,0):c('registros_obra',[...reg],h,0),c('personas',n,h,i,{confianza:0.9})],0.9);}
  if(/PROGRAMADEAVANCEFINANCIERO|PROGRAMAFINANCIERO/.test(cab)&&/PROYECTO:|CONTRATO:|OBRA:/.test(cab))return fin('ADMIN_OBRA_OTRO',['Programa de avance financiero de obra','Datos del proyecto'],[c('tipo_documento','PROGRAMA_FINANCIERO',H[0],0)],0.9);
  if(/EXPLOSIONDEINSUMOS/.test(cab)&&/PARTIDA|MATERIAL|OBRA:/.test(cab))return fin('ADMIN_OBRA_OTRO',['Explosión de insumos de obra','Partidas y materiales'],[c('tipo_documento','EXPLOSION_INSUMOS',H[0],0)],0.9);
  return null;
 }

 // ── Archivos del SUA y del IDSE sin formato de documento (texto de ancho fijo, bitácoras y discos de pago) ──
 function plano(texto,seccion=null,nombre=null){
  const lin=String(texto||'').replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim()),a=lin[0]||'';if(!a)return null;
  const c=(k,v,o={})=>v==null||v===''?null:campo(k,v,{pagina:1,seccion:seccion||'renglón 1',frag:null,metodo:'TEXTO_EXPORTADO',lector:VERSION,confianza:o.confianza??0.95});
  const per=(an,me)=>+me>=1&&+me<=12?[c('periodo_inicio',fecha(an,me,1)),c('periodo_fin',fecha(an,me,finMes(an,me)))]:[];
  const fin=(cat,sen,campos)=>resultado(cat,0.95,sen,campos.flat().filter(Boolean),{metodo:'TEXTO_EXPORTADO'});
  let m;const rama=/CDEB[A-Z]{2}\d/i.test(nombre||'')?'EBA':/CDEM[A-Z]{2}\d/i.test(nombre||'')?'EMA':null;
  if((m=/^02([A-Z]\d{10})\s?([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3})(20\d{2})(\d{2})(\d{6})/.exec(a)))
   return fin('SUA_ARCHIVO',['Disco de pago del SUA','Registro 02 del patrón'],[c('tipo_documento','DISCO_SUA'),c('registro_patronal',m[1]),c('rfc_emisor',m[2]),per(m[3],m[4]),c('folio_sua',m[5]),c('personas',lin.filter(x=>/^03[A-Z]\d{10}/.test(x)).length||null,{confianza:0.8})]);
  if((m=/^[A-Z]\d{7}10\d{4}.{6,12}?P([A-Z]\d{10})\d([A-Z].{10,49}?)\s*C\d{9}(\d{2})(20\d{2})\d{2}\.\d{5}/.exec(a))){const r=/(?:^|[^A-ZÑ&])([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3})(?=\s|[^A-Z0-9])/.exec(a.slice(80));
   return fin('CEDULA_CUOTAS_IMSS',['Archivo de la emisión del IMSS (IDSE)','Datos del patrón y periodo'],[c('tipo_documento','EMISION_IDSE'),c('registro_patronal',m[1]),r?c('rfc_emisor',r[1],{confianza:0.85}):null,rama?c('emision',rama,{confianza:0.9}):null,
    // La emisión bimestral trae el segundo mes del bimestre; sin saber la rama, sólo se afirma el mes impreso.
    rama==='EBA'&&+m[3]%2===0&&+m[3]<=12?[c('periodo_inicio',fecha(m[4],+m[3]-1,1)),c('periodo_fin',fecha(m[4],m[3],finMes(m[4],m[3])))]:per(m[4],m[3])]);}
  if(/^[A-Z]\d{7}10\d{4}.{4,12}[A-Z]\d{11}/.test(a))
   return fin('CEDULA_CUOTAS_IMSS',['Archivo de la emisión del IMSS (IDSE)',/[A-ZÑ]+\$[A-ZÑ]/.test(a)?'Asegurados':'Movimientos por asegurado'],[c('tipo_documento','EMISION_IDSE_DETALLE'),c('personas',new Set(lin.map(x=>(/^[A-Z]\d{7}10\d{4}.{4,12}?[A-Z](\d{11})/.exec(x)||[])[1]).filter(Boolean)).size||null,{confianza:0.8}),rama?c('emision',rama,{confianza:0.9}):null]);
  if((m=/^([A-Z]\d{10})(\d{11})([A-ZÑ&]{4}\d{6}[A-Z0-9 ]{3}|\s{13})/.exec(a))&&/[A-ZÑ]\$[A-ZÑ]/.test(N(a)))
   return fin('SUA_ARCHIVO',['Archivo de asegurados para el SUA','Registro patronal y NSS por renglón'],[c('tipo_documento','ASEGURADOS_SUA'),c('registro_patronal',m[1]),c('personas',new Set(lin.map(x=>x.slice(11,22))).size)]);
  if((m=/^([A-Z]\d{10})(\d{11})\d{2}\d{8}[\s\d]{10,}$/.exec(a)))
   return fin('SUA_ARCHIVO',['Archivo de movimientos para el SUA','Registro patronal, NSS y fecha por renglón'],[c('tipo_documento','MOVIMIENTOS_SUA'),c('registro_patronal',m[1]),c('personas',new Set(lin.map(x=>x.slice(11,22))).size)]);
  if(lin.length<=20&&/LINEA DE CAPTURA/.test(N(a))&&/ERROR|NO PUDO SER GENERADA/.test(N(a)))return fin('SUA_ARCHIVO',['Bitácora del SUA','La línea de captura no se generó'],[c('tipo_documento','BITACORA_SUA')]);
  return null;
 }
 return Object.freeze({texto,hojas,plano});
}
